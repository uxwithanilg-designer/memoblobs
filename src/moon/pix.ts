// Moonblade Ninja — a tiny pixel rasteriser. Every sprite in the game (fighters, bosses, props, tiles, the sword
// smears) is drawn here pixel by pixel at load time: discs, ellipses, thick round-capped segments and polygons on a
// 32-bit buffer, then a moonlit rim along the top edges and a dark outline round the whole shape, so everything reads
// as crisp hand-made pixel art with no blur at any size.
import { abgr, canvas, ctx2d } from "./util";

export class Pix {
  readonly data: Uint32Array;
  constructor(readonly w: number, readonly h: number) { this.data = new Uint32Array(w * h); }
  set(x: number, y: number, c: number) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  }
  get(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[y * this.w + x]; }
  clear() { this.data.fill(0); }
  rect(x: number, y: number, w: number, h: number, c: number) {
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.data[j * this.w + i] = c;
  }
  ell(cx: number, cy: number, rx: number, ry: number, c: number) {
    const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx), y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.set(x, y, c);
    }
  }
  disc(cx: number, cy: number, r: number, c: number) { this.ell(cx, cy, r, r, c); }
  /** a thick segment with round caps (radius r) */
  seg(x0: number, y0: number, x1: number, y1: number, r: number, c: number) {
    const bx0 = Math.floor(Math.min(x0, x1) - r), bx1 = Math.ceil(Math.max(x0, x1) + r);
    const by0 = Math.floor(Math.min(y0, y1) - r), by1 = Math.ceil(Math.max(y0, y1) + r);
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6, rr = r * r;
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0;
      let t = (px * dx + py * dy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - dx * t, ey = py - dy * t;
      if (ex * ex + ey * ey <= rr) this.set(x, y, c);
    }
  }
  /** a tapered segment: radius r0 at the start, r1 at the end */
  taper(x0: number, y0: number, x1: number, y1: number, r0: number, r1: number, c: number) {
    const r = Math.max(r0, r1);
    const bx0 = Math.floor(Math.min(x0, x1) - r), bx1 = Math.ceil(Math.max(x0, x1) + r);
    const by0 = Math.floor(Math.min(y0, y1) - r), by1 = Math.ceil(Math.max(y0, y1) + r);
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6;
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0;
      let t = (px * dx + py * dy) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - dx * t, ey = py - dy * t, rt = r0 + (r1 - r0) * t;
      if (ex * ex + ey * ey <= rt * rt) this.set(x, y, c);
    }
  }
  /** a filled polygon (flat list x0,y0,x1,y1,…), even-odd */
  poly(p: number[], c: number) {
    let y0 = Infinity, y1 = -Infinity;
    for (let i = 1; i < p.length; i += 2) { y0 = Math.min(y0, p[i]); y1 = Math.max(y1, p[i]); }
    const n = p.length / 2, xs: number[] = [];
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const sy = y + 0.5; xs.length = 0;
      for (let i = 0; i < n; i++) {
        const ax = p[i * 2], ay = p[i * 2 + 1], bx = p[((i + 1) % n) * 2], by = p[((i + 1) % n) * 2 + 1];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, c);
    }
  }
  /** lighten the top-facing edge pixels (a cool rim from the moon above) */
  rim(light: number, k = 0.45, side = 0) {
    const w = this.w, d = this.data, out = d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < w; x++) {
      const c = d[y * w + x]; if (!(c >>> 24)) continue;
      const up = !(this.get(x, y - 1) >>> 24), sd = side !== 0 && !(this.get(x - side, y) >>> 24);
      if (up || sd) out[y * w + x] = blend(c, light, up ? k : k * 0.6);
    }
    d.set(out);
  }
  /** darken the bottom-facing edge pixels */
  shadow(dark: number, k = 0.35) {
    const w = this.w, d = this.data, out = d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < w; x++) {
      const c = d[y * w + x]; if (!(c >>> 24)) continue;
      if (!(this.get(x, y + 1) >>> 24)) out[y * w + x] = blend(c, dark, k);
    }
    d.set(out);
  }
  /** a 1-pixel outline round every shape (4-neighbourhood) */
  outline(c: number) {
    const w = this.w, h = this.h, d = this.data, out = d.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[y * w + x] >>> 24) continue;
      if (this.get(x - 1, y) >>> 24 || this.get(x + 1, y) >>> 24 || this.get(x, y - 1) >>> 24 || this.get(x, y + 1) >>> 24) out[y * w + x] = c;
    }
    d.set(out);
  }
  /** every opaque pixel turned one colour (hit flashes, silhouettes) */
  flat(c: number) { const d = this.data; for (let i = 0; i < d.length; i++) if (d[i] >>> 24) d[i] = c; }
  /** copy into a canvas at (dx, dy) */
  blit(cx: CanvasRenderingContext2D, dx: number, dy: number) {
    const img = cx.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data);
    const tmp = canvas(this.w, this.h); tmp.getContext("2d")!.putImageData(img, 0, 0);
    cx.drawImage(tmp, dx, dy);
  }
  toCanvas() { const c = canvas(this.w, this.h); const x = ctx2d(c); const img = x.createImageData(this.w, this.h); new Uint32Array(img.data.buffer).set(this.data); x.putImageData(img, 0, 0); return c; }
}

/** mix two ABGR colours (alpha from a) */
export function blend(a: number, b: number, t: number) {
  const ar = a & 255, ag = (a >>> 8) & 255, ab = (a >>> 16) & 255, aa = a >>> 24;
  const br = b & 255, bg = (b >>> 8) & 255, bb = (b >>> 16) & 255;
  return ((aa << 24) | (Math.round(ab + (bb - ab) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ar + (br - ar) * t)) >>> 0;
}
export const C = (hex: string, a = 255) => abgr(hex, a);

/** a sprite sheet: frames of one size in a row, plus a white copy for hit flashes */
export interface Sheet { img: HTMLCanvasElement; white: HTMLCanvasElement; w: number; h: number; ox: number; oy: number; n: number }
export function sheetOf(frames: Pix[], ox: number, oy: number): Sheet {
  const w = frames[0].w, h = frames[0].h, n = frames.length;
  const img = canvas(w * n, h), white = canvas(w * n, h);
  const a = ctx2d(img), b = ctx2d(white);
  const ia = a.createImageData(w * n, h), ib = b.createImageData(w * n, h);
  const da = new Uint32Array(ia.data.buffer), db = new Uint32Array(ib.data.buffer);
  const W = 0xffffffff >>> 0;
  frames.forEach((f, i) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = f.data[y * w + x];
      da[y * w * n + i * w + x] = c;
      if (c >>> 24) db[y * w * n + i * w + x] = W;
    }
  });
  a.putImageData(ia, 0, 0); b.putImageData(ib, 0, 0);
  return { img, white, w, h, ox, oy, n };
}
