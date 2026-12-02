// Sugarfall — a tiny pixel rasteriser. Every sprite in the game (candies, specials, blockers, treats, the cast, the
// bosses, the board frame and every backdrop) is painted here pixel by pixel when the game loads: discs, ellipses,
// thick round-capped segments and polygons on a 32-bit buffer, then a glossy rim light along the top edges, a soft
// shade underneath and a dark outline round the whole shape, so everything reads as crisp hand-made pixel art.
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
  has(x: number, y: number) { return (this.get(x, y) >>> 24) !== 0; }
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
  /** a ring between radius r0 and r1 */
  ring(cx: number, cy: number, r0: number, r1: number, c: number) {
    const x0 = Math.floor(cx - r1), x1 = Math.ceil(cx + r1), y0 = Math.floor(cy - r1), y1 = Math.ceil(cy + r1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d >= r0 && d <= r1) this.set(x, y, c);
    }
  }
  /** a rounded rectangle */
  rrect(x: number, y: number, w: number, h: number, r: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = i < r ? r - i - 0.5 : i >= w - r ? i - (w - r) + 0.5 : 0;
      const dy = j < r ? r - j - 0.5 : j >= h - r ? j - (h - r) + 0.5 : 0;
      if (dx * dx + dy * dy <= r * r) this.set(x + i, y + j, c);
    }
  }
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
  /** a star with n points */
  star(cx: number, cy: number, r0: number, r1: number, n: number, rot: number, c: number) {
    const p: number[] = [];
    for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, r = i % 2 ? r0 : r1; p.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    this.poly(p, c);
  }
  /** lighten the top-facing edge pixels (a glossy rim) */
  rim(light: number, k = 0.45) {
    const w = this.w, d = this.data, out = d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < w; x++) {
      const c = d[y * w + x]; if (!(c >>> 24)) continue;
      if (!(this.get(x, y - 1) >>> 24)) out[y * w + x] = blend(c, light, k);
      else if (!(this.get(x - 1, y) >>> 24)) out[y * w + x] = blend(c, light, k * 0.45);
    }
    d.set(out);
  }
  /** darken the bottom-facing edge pixels */
  shadow(dark: number, k = 0.35) {
    const w = this.w, d = this.data, out = d.slice();
    for (let y = 0; y < this.h; y++) for (let x = 0; x < w; x++) {
      const c = d[y * w + x]; if (!(c >>> 24)) continue;
      if (!(this.get(x, y + 1) >>> 24)) out[y * w + x] = blend(c, dark, k);
      else if (!(this.get(x + 1, y) >>> 24)) out[y * w + x] = blend(c, dark, k * 0.5);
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
  /** every opaque pixel turned one colour (flashes, silhouettes) */
  flat(c: number) { const d = this.data; for (let i = 0; i < d.length; i++) if (d[i] >>> 24) d[i] = c; }
  /** paste another buffer on top at (dx, dy) */
  paste(o: Pix, dx: number, dy: number) {
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = o.data[y * o.w + x]; if (c >>> 24) this.set(x + dx, y + dy, c); }
  }
  toCanvas() {
    const c = canvas(this.w, this.h); const x = ctx2d(c);
    const img = x.createImageData(this.w, this.h); new Uint32Array(img.data.buffer).set(this.data); x.putImageData(img, 0, 0);
    return c;
  }
}

/** mix two ABGR colours (alpha from a) */
export function blend(a: number, b: number, t: number) {
  const ar = a & 255, ag = (a >>> 8) & 255, ab = (a >>> 16) & 255, aa = a >>> 24;
  const br = b & 255, bg = (b >>> 8) & 255, bb = (b >>> 16) & 255;
  return ((aa << 24) | (Math.round(ab + (bb - ab) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ar + (br - ar) * t)) >>> 0;
}
export const C = (hex: string, a = 255) => abgr(hex, a);

/** pack many small buffers into one atlas canvas; returns the canvas and each frame's rectangle */
export interface Frame { x: number; y: number; w: number; h: number }
export function atlas(list: Pix[], cols = 16): { img: HTMLCanvasElement; frames: Frame[] } {
  const cw = Math.max(...list.map((p) => p.w)), ch = Math.max(...list.map((p) => p.h));
  const rows = Math.ceil(list.length / cols);
  const img = canvas(cw * Math.min(cols, list.length), ch * rows);
  const x = ctx2d(img);
  const id = x.createImageData(img.width, img.height), d = new Uint32Array(id.data.buffer);
  const frames: Frame[] = [];
  list.forEach((p, i) => {
    const ox = (i % cols) * cw, oy = Math.floor(i / cols) * ch;
    for (let y = 0; y < p.h; y++) for (let xx = 0; xx < p.w; xx++) { const c = p.data[y * p.w + xx]; if (c >>> 24) d[(oy + y) * img.width + ox + xx] = c; }
    frames.push({ x: ox, y: oy, w: p.w, h: p.h });
  });
  x.putImageData(id, 0, 0);
  return { img, frames };
}
