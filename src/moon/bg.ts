// Moonblade Ninja — the backdrops, painted pixel by pixel when a stage loads. The sky is a dithered three-colour
// gradient with its moon (craters and a stepped halo), blood moon, low sun, eclipse corona, stars and aurora. Each
// parallax layer is a silhouette world of its own — ridged mountains with snow caps, bamboo with nodes and leaves,
// pines, cherry and maple trees, pagodas, villages, castles on stone bases, cliffs with waterfalls, a neon Edo skyline,
// rooftops, rows of torii, caverns, crystals, a stormy harbour with ships, floating spirit islands, cloud seas, smoke
// and a fortress in the sky — with a moonlit rim on every top edge, glowing windows, lanterns and signs, and mist
// dithered in toward the bottom so the far layers melt into the air. A dark foreground passes in front of the camera.
import { Pix, C, blend } from "./pix";
import type { Layer, World } from "./worlds";
import { TAU, dither, hash2, mix, rng, shade, type Rng } from "./util";

export const LW = 640, LH = 300;
export interface BgLayer { img: HTMLCanvasElement; f: number; y: number; bottom: string }
export interface Backdrop { layers: BgLayer[]; fore: HTMLCanvasElement; foreF: number }

const ridge = (t: number) => 1 - Math.abs(Math.sin(t));
/** a periodic value along the layer (wraps seamlessly at LW) */
const wave = (x: number, k: number, p: number) => Math.sin((x / LW) * TAU * k + p);

function fogify(px: Pix, fog: string, amount: number) {
  const fc = C(fog), w = px.w, h = px.h, d = px.data;
  for (let y = 0; y < h; y++) {
    const t = amount * (0.22 + 0.78 * Math.pow(y / h, 1.4));
    for (let x = 0; x < w; x++) {
      const c = d[y * w + x]; if (!(c >>> 24)) continue;
      const m = t * 4, lv = Math.floor(m) + (dither(x, y) < m - Math.floor(m) ? 1 : 0);
      if (lv > 0) d[y * w + x] = blend(c, fc, Math.min(1, lv / 4) * 0.92);
    }
  }
}
function overlay(px: Pix, g: Pix) { const a = px.data, b = g.data; for (let i = 0; i < a.length; i++) if (b[i] >>> 24) a[i] = b[i]; }
/** call f at x and at its wrapped copies so a shape crossing the seam shows on both sides */
const wrap = (x: number, f: (x: number) => void) => { f(x); f(x - LW); f(x + LW); };

type Paint = (px: Pix, g: Pix, L: Layer, H: number, r: Rng, w: World) => void;

const PAINT: Record<Layer["kind"], Paint> = {
  mountains(px, _g, L, H, r) {
    const p = [r() * 6, r() * 6, r() * 6], col = C(L.color), lite = C(shade(L.color, 0.16)), snow = L.snow ? C(L.snow) : 0;
    let prev = 0;
    for (let x = 0; x < LW; x++) {
      const hg = H * (0.46 + 0.3 * ridge((x / LW) * Math.PI * 3 + p[0]) + 0.16 * ridge((x / LW) * Math.PI * 7 + p[1]) + 0.06 * ridge((x / LW) * Math.PI * 17 + p[2]));
      const top = Math.round(LH - hg);
      for (let y = top; y < LH; y++) px.set(x, y, col);
      if (hg > prev) for (let y = top; y < top + Math.min(14, (hg - prev) * 6 + 3); y++) if (dither(x, y) < 0.6) px.set(x, y, lite);
      if (snow && hg > H * 0.62) { const depth = (hg - H * 0.62) * 0.55 + hash2(x, 7) * 3; for (let y = top; y < top + depth; y++) px.set(x, y, snow); }
      prev = hg;
    }
  },
  hills(px, _g, L, H, r) {
    const p = [r() * 6, r() * 6], col = C(L.color), dk = C(shade(L.color, -0.12));
    for (let x = 0; x < LW; x++) {
      const hg = H * (0.55 + 0.25 * wave(x, 2, p[0]) + 0.12 * wave(x, 5, p[1]));
      const top = Math.round(LH - hg);
      for (let y = top; y < LH; y++) px.set(x, y, col);
      if (hash2(x, 3) < 0.25) px.disc(x, top + 1, 2 + hash2(x, 5) * 3, dk);
    }
  },
  bamboo(px, _g, L, H, r) {
    const near = L.f > 0.5, sp = near ? 17 : L.f > 0.3 ? 12 : 8, n = Math.floor(LW / sp);
    const leaf = C(L.alt ?? shade(L.color, 0.12)), leafD = C(shade(L.alt ?? L.color, -0.15));
    for (let i = 0; i < n; i++) {
      const x0 = i * sp + r() * sp * 0.7, w = (near ? 4 : L.f > 0.3 ? 3 : 2) + (r() < 0.3 ? 1 : 0), slant = (r() - 0.5) * 0.06;
      const col = C(shade(L.color, (r() - 0.5) * 0.12)), hi = C(shade(L.color, 0.22)), node = C(shade(L.color, 0.3)), nd = C(shade(L.color, -0.3));
      const top = LH - H * (0.7 + r() * 0.3) - 40, step = 14 + Math.floor(r() * 9), off = Math.floor(r() * step);
      wrap(x0, (bx) => {
        for (let y = Math.max(0, Math.floor(top)); y < LH; y++) {
          const x = Math.round(bx + (y - LH) * slant);
          for (let k = 0; k < w; k++) px.set(x + k, y, k === 0 ? hi : col);
          if ((y + off) % step === 0) { for (let k = -1; k <= w; k++) px.set(x + k, y, node); for (let k = 0; k < w; k++) px.set(x + k, y + 1, nd); }
        }
      });
      // leaves: sprays hanging from the nodes in the upper part
      const sprays = 2 + Math.floor(r() * 3);
      for (let s = 0; s < sprays; s++) {
        const y = Math.max(4, top + 10 + r() * (LH - top) * 0.55), side = r() < 0.5 ? -1 : 1, x = x0 + (y - LH) * slant + (side > 0 ? w : 0);
        for (let l = 0; l < 4 + Math.floor(r() * 3); l++) {
          const a = (0.25 + r() * 0.6) * side, len = (near ? 9 : 6) + r() * 5;
          wrap(x, (bx) => px.taper(bx, y + l * 1.5, bx + Math.cos(a) * len * side * side, y + l * 1.5 + Math.abs(Math.sin(a)) * len * 0.9, 1.1, 0.2, l % 2 ? leaf : leafD));
        }
      }
    }
  },
  pines(px, _g, L, H, r) {
    const col = C(L.color), lite = C(shade(L.color, 0.12)), snow = L.snow ? C(L.snow) : 0;
    for (let y = LH - 12; y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, col);
    let x = r() * 10;
    while (x < LW) {
      const th = H * (0.45 + r() * 0.55), w = th * (0.32 + r() * 0.1), tiers = 4 + Math.floor(r() * 3), base = LH - 8;
      wrap(x, (bx) => {
        px.rect(bx - 1, base - th * 0.25, 3, th * 0.25 + 8, col);
        for (let t = 0; t < tiers; t++) {
          const k = t / tiers, ty = base - th * 0.18 - t * (th * 0.78) / tiers, tw = w * (1 - k * 0.78);
          px.poly([bx - tw, ty, bx, ty - th * 0.34, bx + tw, ty], col);
          px.poly([bx - tw * 0.2, ty - th * 0.3, bx, ty - th * 0.34, bx - tw * 0.85, ty - 1], lite);
          if (snow) for (let i = -tw; i < tw; i += 1) if (hash2(Math.round(bx + i), t) < 0.7) px.set(bx + i, ty - 1 - (1 - Math.abs(i) / tw) * th * 0.2 * 0.3, snow);
        }
        px.poly([bx - 2, base - th - 2, bx, base - th - th * 0.12, bx + 2, base - th - 2], col);
      });
      x += 10 + r() * (L.f > 0.5 ? 34 : 22);
    }
  },
  blossom(px, _g, L, H, r) {
    const trunk = C(L.color), can = L.alt ?? "#e88ab8", c0 = C(can), c1 = C(shade(can, -0.22)), c2 = C(shade(can, 0.25)), c3 = C(shade(can, -0.4));
    for (let y = LH - 10; y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, trunk);
    let x = r() * 30;
    while (x < LW) {
      const th = H * (0.5 + r() * 0.45), cx = x, cy = LH - th, rad = 14 + r() * 16;
      wrap(cx, (bx) => {
        px.taper(bx, LH - 6, bx + (r() - 0.5) * 8, cy + rad * 0.3, 3.5, 1.6, trunk);
        for (let b = 0; b < 3; b++) { const a = -Math.PI / 2 + (b - 1) * 0.8; px.taper(bx, cy + rad * 0.5, bx + Math.cos(a) * rad * 0.9, cy + Math.sin(a) * rad * 0.6, 1.5, 0.5, trunk); }
      });
      const blobs = 7 + Math.floor(r() * 5);
      for (let i = 0; i < blobs; i++) {
        const bx = cx + (r() - 0.5) * rad * 1.9, by = cy + (r() - 0.5) * rad * 0.9, br = rad * (0.35 + r() * 0.3);
        wrap(bx, (q) => {
          px.disc(q, by, br, c3);
          px.disc(q - 1, by - 1, br * 0.92, c1);
          px.disc(q - br * 0.18, by - br * 0.2, br * 0.72, c0);
          for (let k = 0; k < br * 2; k++) { const a = r() * TAU, d = r() * br * 0.6; px.set(q - br * 0.3 + Math.cos(a) * d, by - br * 0.35 + Math.sin(a) * d * 0.7, c2); }
        });
      }
      x += rad * 1.6 + r() * 40;
    }
  },
  pagodas(px, g, L, H, r, w) { buildings(px, g, L, H, r, w, "pagoda"); },
  village(px, g, L, H, r, w) { buildings(px, g, L, H, r, w, "house"); },
  castle(px, g, L, H, r, w) { buildings(px, g, L, H, r, w, "castle"); },
  roofs(px, g, L, H, r, w) { buildings(px, g, L, H, r, w, "roof"); },
  cliffs(px, g, L, H, r) {
    const col = C(L.color), dk = C(shade(L.color, -0.18)), lt = C(shade(L.color, 0.14)), water = L.detail ?? "#e8f8ff";
    const p = [r() * 6, r() * 6, r() * 6];
    // tall rock faces: broad peaks with jagged shoulders and vertical cracks, mossy ledges, falls pouring down the gaps
    const hAt = (x: number) => H * (0.42 + 0.3 * ridge((x / LW) * Math.PI * 4 + p[0]) + 0.14 * ridge((x / LW) * Math.PI * 11 + p[1]) + 0.05 * Math.round(wave(x, 23, p[2]) * 2) / 2);
    for (let x = 0; x < LW; x++) {
      const hx = hAt(x), top = Math.round(LH - hx), slope = hx - hAt(x - 1);
      for (let y = top; y < LH; y++) px.set(x, y, hash2(x >> 1, y >> 3) < 0.08 || (x * 7 + (y >> 4) * 3) % 19 === 0 ? dk : slope > 0.3 && y < top + 24 ? lt : col);
      for (let y = top; y < top + 2; y++) px.set(x, y, C(shade(L.color, 0.3)));
      if ((x & 7) === 3 && hash2(x, 5) < 0.4) for (let y = top + 10; y < top + 10 + hash2(x, 7) * 30; y++) px.set(x, y, dk);
    }
    const falls = 3 + Math.floor(r() * 2);
    for (let i = 0; i < falls; i++) {
      let fx = Math.floor(r() * LW); for (let k = 0; k < 30; k++) { if (hAt(fx + 1) < hAt(fx) - 0.2) break; fx = (fx + 3) % LW; }
      const top = Math.round(LH - hAt(fx)) + 2, fw = 3 + Math.floor(r() * 3);
      for (let y = top; y < LH; y++) for (let k = 0; k < fw; k++) { const t = hash2(fx + k, (y + k * 3) >> 1); g.set(fx + k, y, C(t < 0.5 ? water : t < 0.8 ? shade(water, -0.15) : "#ffffff")); }
      for (let k = 0; k < 10; k++) g.disc(fx + fw / 2 + (r() - 0.5) * fw * 4, LH - 3 - r() * 10, 2 + r() * 3, C(shade(water, -0.08)));
    }
    for (let i = 0; i < 26; i++) { const tx = Math.floor(r() * LW), ty = Math.round(LH - hAt(tx)); px.poly([tx - 3, ty + 1, tx, ty - 6 - r() * 6, tx + 3, ty + 1], dk); }
  },
  skyline(px, g, L, H, r) {
    const col = C(L.color), lt = C(shade(L.color, 0.12)), d1 = L.detail ?? "#3af0ff", d2 = L.alt ?? "#ff4ad8";
    let x = 0;
    while (x < LW) {
      const w = 12 + Math.floor(r() * 26), h = H * (0.35 + r() * 0.65), top = Math.round(LH - h);
      px.rect(x, top, w, h, col); px.rect(x, top, 1, h, lt);
      const kind = r();
      if (kind < 0.3) { px.seg(x + w / 2, top, x + w / 2, top - 8 - r() * 10, 0.5, col); g.set(x + w / 2, top - 10, C(d2)); }
      else if (kind < 0.55) { px.poly([x - 3, top + 2, x + w / 2, top - 6, x + w + 3, top + 2], col); px.poly([x - 5, top + 2, x - 3, top - 1, x + 2, top + 2], col); px.poly([x + w + 5, top + 2, x + w + 3, top - 1, x + w - 2, top + 2], col); }
      for (let wy = top + 4; wy < LH - 4; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3) if (hash2(wx * 7, wy) < 0.18) g.set(wx, wy, C(hash2(wx, wy * 3) < 0.6 ? "#ffd890" : d1));
      if (r() < 0.55) {
        const sx = x + 2 + Math.floor(r() * (w - 6)), sy = top + 4 + r() * 16, sh = 10 + r() * 16, c = r() < 0.5 ? d1 : d2;
        g.rect(sx, sy, 4, sh, C(c)); for (let k = 0; k < sh - 2; k += 3) g.rect(sx + 1, sy + 1 + k, 2, 1, C(shade(c, -0.55)));
      }
      x += w + Math.floor(r() * 4);
    }
  },
  torii(px, g, L, H, r) {
    const col = C(L.color), dk = C(shade(L.color, -0.25)), lamp = L.detail ?? "#ffcf6a";
    for (let y = LH - 8; y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, dk);
    let x = r() * 20;
    while (x < LW) {
      const group = 4 + Math.floor(r() * 5), sz = H * (0.55 + r() * 0.35), gap = 10 + r() * 6;
      for (let i = 0; i < group; i++) {
        const gx = x + i * gap, s = sz * (1 - i * 0.03), w = s * 0.6, top = LH - 8 - s;
        wrap(gx, (bx) => {
          px.rect(bx - w / 2, top + s * 0.12, 3, s * 0.88, col); px.rect(bx + w / 2 - 3, top + s * 0.12, 3, s * 0.88, col);
          px.poly([bx - w / 2 - 6, top + 1, bx + w / 2 + 6, top + 1, bx + w / 2 + 4, top + 5, bx - w / 2 - 4, top + 5], col);
          px.poly([bx - w / 2 - 6, top + 1, bx - w / 2 - 8, top - 2, bx - w / 2 - 3, top + 1], col);
          px.poly([bx + w / 2 + 6, top + 1, bx + w / 2 + 8, top - 2, bx + w / 2 + 3, top + 1], col);
          px.rect(bx - w / 2 - 2, top + s * 0.22, w + 4, 2, col);
        });
      }
      const lx = x - 8; wrap(lx, (bx) => { px.rect(bx - 2, LH - 22, 4, 14, dk); px.rect(bx - 4, LH - 26, 8, 4, dk); g.rect(bx - 1, LH - 21, 2, 3, C(lamp)); });
      x += group * gap + 30 + r() * 60;
    }
  },
  stalactites(px, g, L, H, r) {
    const col = C(L.color), lt = C(shade(L.color, 0.14)), glow = L.detail ?? "#5af0e0";
    for (let x = 0; x < LW; x++) {
      const t = 14 + 8 * wave(x, 4, 1) + 6 * hash2(x >> 2, 1);
      for (let y = 0; y < t; y++) px.set(x, y, col);
      const b = (L.f > 0.5 ? 10 : 18) + 10 * wave(x, 3, 2) + 5 * hash2(x >> 3, 2);
      for (let y = LH - b; y < LH; y++) px.set(x, y, col);
    }
    for (let i = 0; i < 22; i++) { const x = r() * LW, len = 10 + r() * H * 0.4; wrap(x, (bx) => { px.taper(bx, 10, bx, 10 + len, 3 + r() * 3, 0.3, col); px.seg(bx - 1, 12, bx - 1, 10 + len * 0.7, 0.4, lt); }); }
    for (let i = 0; i < 14; i++) { const x = r() * LW, len = 8 + r() * H * 0.3; wrap(x, (bx) => px.taper(bx, LH - 10, bx, LH - 10 - len, 4 + r() * 3, 0.4, col)); }
    for (let i = 0; i < 9; i++) { const x = r() * LW, y = r() < 0.5 ? 18 + r() * 10 : LH - 20 - r() * 14; wrap(x, (bx) => crystal(g, bx, y, 3 + r() * 4, glow, r)); }
  },
  crystals(px, g, L, H, r) {
    const col = C(L.color);
    for (let x = 0; x < LW; x++) { const b = H * 0.18 + H * 0.12 * wave(x, 4, 3) + 4 * hash2(x >> 2, 4); for (let y = LH - b; y < LH; y++) px.set(x, y, col); }
    for (let i = 0; i < 16; i++) {
      const x = r() * LW, y = LH - H * 0.2 - r() * 8, s = 5 + r() * H * 0.12, c = r() < 0.5 ? L.detail ?? "#3ae8d8" : L.alt ?? "#c84aff";
      wrap(x, (bx) => { for (let k = 0; k < 4; k++) { const a = -Math.PI / 2 + (k - 1.5) * 0.35, len = s * (0.6 + r() * 0.6); const p = [bx + Math.cos(a) * len, y + Math.sin(a) * len]; px.taper(bx, y, p[0], p[1], 2.6, 0.4, C(shade(c, -0.45))); g.seg(bx + Math.cos(a) * len * 0.3, y + Math.sin(a) * len * 0.3, p[0], p[1], 0.7, C(c)); } });
    }
  },
  sea(px, g, L, H, r) {
    const col = C(L.color), hi = C(L.alt ?? shade(L.color, 0.3)), top = Math.round(LH - H * 0.45);
    for (let y = top; y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, col);
    for (let i = 0; i < 160; i++) { const x = Math.floor(r() * LW), y = top + 2 + Math.floor(r() * (LH - top - 2)), l = 2 + Math.floor(r() * 6); for (let k = 0; k < l; k++) px.set(x + k, y, hi); }
    for (let s = 0; s < 3; s++) {
      const sx = r() * LW, sw = 30 + r() * 30, sy = top + 2, mast = 26 + r() * 30;
      wrap(sx, (bx) => {
        px.poly([bx - sw / 2, sy - 6, bx + sw / 2 + 6, sy - 8, bx + sw / 2 - 2, sy + 2, bx - sw / 2 + 4, sy + 2], col);
        for (let m = 0; m < 2; m++) { const mx = bx - sw / 4 + m * sw / 2; px.seg(mx, sy - 6, mx, sy - 6 - mast * (1 - m * 0.2), 0.6, col); px.rect(mx - 7, sy - 4 - mast * 0.8 * (1 - m * 0.2), 14, mast * 0.4, C(shade(L.color, 0.08))); }
        g.disc(bx + sw / 2, sy - 10, 1, C(L.detail ?? "#ffcf6a"));
      });
    }
    const lh = r() * LW; wrap(lh, (bx) => { px.rect(bx - 3, top - 34, 6, 34, col); px.rect(bx - 5, top - 40, 10, 6, col); g.rect(bx - 2, top - 39, 4, 3, C(L.detail ?? "#ffcf6a")); });
  },
  islands(px, g, L, H, r) {
    const col = C(L.color), lt = C(shade(L.color, 0.16)), dk = C(shade(L.color, -0.2));
    for (let i = 0; i < 5; i++) {
      const cx = (i + r() * 0.6) * (LW / 5), cy = LH - H * (0.4 + r() * 0.55), w = 20 + r() * 34, d = 14 + r() * 28;
      wrap(cx, (bx) => {
        px.poly([bx - w, cy, bx + w, cy, bx + w * 0.4, cy + d * 0.6, bx, cy + d, bx - w * 0.5, cy + d * 0.5], col);
        px.rect(bx - w, cy - 2, w * 2, 3, lt);
        for (let k = 0; k < 4; k++) px.seg(bx - w * 0.6 + k * w * 0.4, cy + 2, bx - w * 0.6 + k * w * 0.4 + (r() - 0.5) * 4, cy + d * (0.5 + r() * 0.5), 0.5, dk);
        if (r() < 0.6) { px.rect(bx - 1, cy - 12, 2, 12, col); px.disc(bx, cy - 14, 5, col); }
        else { px.rect(bx - 6, cy - 10, 2, 10, col); px.rect(bx + 4, cy - 10, 2, 10, col); px.rect(bx - 8, cy - 12, 16, 2, col); }
        g.disc(bx + w * 0.5, cy - 4, 1, C(L.detail ?? "#5af0ff"));
      });
    }
  },
  clouds(px, _g, L, H, r) {
    // banks of cumulus with flat, shadowed bases and sunlit tops
    const col = C(L.color), lt = C(shade(L.color, 0.16)), lt2 = C(shade(L.color, 0.3)), dk = C(shade(L.color, -0.12));
    const base = LH - H * 0.3;
    for (let y = Math.round(base); y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, dk);
    for (let b = 0; b < 7; b++) {
      const cx = r() * LW, w = 40 + r() * 70, by = base - r() * H * 0.25;
      for (let k = 0; k < 9; k++) {
        const t = k / 8, x = cx - w / 2 + t * w, rad = (6 + Math.sin(t * Math.PI) * (10 + r() * 10)) * (0.8 + r() * 0.4);
        wrap(x, (bx) => { px.ell(bx, by - rad * 0.35, rad, rad * 0.75, col); px.ell(bx - rad * 0.25, by - rad * 0.6, rad * 0.55, rad * 0.4, lt); px.ell(bx - rad * 0.35, by - rad * 0.75, rad * 0.25, rad * 0.18, lt2); });
      }
      wrap(cx, (bx) => px.rect(bx - w / 2 - 6, by - 2, w + 12, base - by + 4, dk));
    }
  },
  smoke(px, g, L, H, r) {
    // a far ridge with burning plumes of smoke leaning in the wind
    const col = C(L.color), lt = C(shade(L.color, 0.1)), dk = C(shade(L.color, -0.15)), fire = L.detail ?? "#ff6a2a";
    for (let x = 0; x < LW; x++) { const top = Math.round(LH - H * 0.28 - H * 0.12 * wave(x, 3, 1) - 4 * hash2(x >> 3, 3)); for (let y = top; y < LH; y++) px.set(x, y, dk); }
    for (let p = 0; p < 6; p++) {
      const bx0 = r() * LW, base = LH - H * 0.3, lean = 0.35 + r() * 0.4, tall = H * (0.6 + r() * 0.5);
      for (let k = 0; k < 16; k++) {
        const t = k / 15, x = bx0 + t * tall * lean + Math.sin(t * 5 + p) * 4, y = base - t * tall, rad = 3 + t * 9 + r() * 2;
        wrap(x, (bx) => { px.disc(bx, y, rad, col); px.disc(bx - rad * 0.25, y - rad * 0.3, rad * 0.55, lt); });
      }
      wrap(bx0, (bx) => { g.ell(bx, base + 2, 6 + r() * 6, 3, C(shade(fire, -0.15))); g.ell(bx, base + 3, 3 + r() * 3, 2, C(fire)); });
    }
  },
  fortress(px, g, L, H, r, w) {
    const col = C(L.color), dk = C(shade(L.color, -0.2));
    const cx = LW * (0.3 + r() * 0.4), cy = LH - H * 0.55, wd = 70 + r() * 40;
    px.poly([cx - wd, cy, cx + wd, cy, cx + wd * 0.5, cy + 30, cx, cy + 52, cx - wd * 0.6, cy + 26], col);
    for (let k = 0; k < 4; k++) { const chx = cx - wd * 0.8 + k * wd * 0.5; for (let y = cy + 10; y < LH; y += 3) px.set(chx + ((y >> 2) & 1), y, dk); }
    buildingAt(px, g, cx - wd * 0.4, cy, 26, H * 0.3, "castle", L, r, w);
    buildingAt(px, g, cx + wd * 0.35, cy, 18, H * 0.22, "pagoda", L, r, w);
  },
  scaffold(px, g, L, H, r) {
    const col = C(L.color), lamp = L.detail ?? "#ffa04a";
    for (let y = LH - 8; y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, col);
    let x = r() * 30;
    while (x < LW) {
      const w = 30 + r() * 40, h = H * (0.4 + r() * 0.5);
      wrap(x, (bx) => {
        px.rect(bx, LH - h, 3, h, col); px.rect(bx + w, LH - h * 0.9, 3, h * 0.9, col);
        for (let k = 0; k < 3; k++) { const yy = LH - h * (0.25 + k * 0.28); px.rect(bx, yy, w + 3, 2, col); px.seg(bx, yy, bx + w, yy + h * 0.26, 0.6, col); }
        px.seg(bx + w * 0.5, LH - h * 0.9, bx + w * 0.5, LH - h * 0.6, 0.4, col);
        g.disc(bx + w * 0.5, LH - h * 0.58, 1.5, C(lamp));
      });
      x += w + 20 + r() * 50;
    }
  },
};

function crystal(g: Pix, x: number, y: number, s: number, c: string, r: Rng) {
  for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + (k - 1) * 0.45, len = s * (0.8 + r() * 0.6); g.taper(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len, 1.6, 0.3, C(k === 1 ? shade(c, 0.3) : c)); }
}

type BKind = "pagoda" | "house" | "castle" | "roof";
function buildings(px: Pix, g: Pix, L: Layer, H: number, r: Rng, w: World, kind: BKind) {
  const col = C(L.color);
  for (let y = LH - 10; y < LH; y++) for (let x = 0; x < LW; x++) px.set(x, y, col);
  let x = r() * 20;
  while (x < LW) {
    const k: BKind = kind === "pagoda" ? (r() < 0.45 ? "pagoda" : "house") : kind === "castle" ? (r() < 0.35 ? "castle" : "house") : kind;
    const bw = k === "castle" ? 30 + r() * 20 : k === "pagoda" ? 14 + r() * 10 : 16 + r() * 24;
    const bh = (k === "castle" ? H * (0.6 + r() * 0.4) : k === "pagoda" ? H * (0.55 + r() * 0.45) : H * (0.2 + r() * 0.3));
    wrap(x + bw / 2, (bx) => buildingAt(px, g, bx, LH - 8, bw, bh, k, L, r, w));
    x += bw + (k === "house" || k === "roof" ? 2 + r() * 10 : 14 + r() * 40);
  }
}
function buildingAt(px: Pix, g: Pix, cx: number, base: number, bw: number, bh: number, k: BKind, L: Layer, r: Rng, w: World) {
  const col = C(L.color), roof = C(shade(L.color, -0.15)), lt = C(shade(L.color, 0.14)), lamp = C(L.detail ?? "#ffd08a"), snow = L.snow ? C(L.snow) : 0;
  const eaves = (y: number, half: number, h: number) => {
    px.poly([cx - half - 5, y, cx + half + 5, y, cx + half, y - h, cx - half, y - h], roof);
    px.poly([cx - half - 5, y, cx - half - 8, y - 3, cx - half - 2, y - 1], roof);
    px.poly([cx + half + 5, y, cx + half + 8, y - 3, cx + half + 2, y - 1], roof);
    px.rect(cx - half - 4, y - 1, half * 2 + 8, 1, lt);
    if (snow) px.rect(cx - half, y - h, half * 2, 2, snow);
  };
  if (k === "pagoda") {
    const tiers = 3 + Math.floor(r() * 3), th = bh / (tiers + 0.6);
    for (let t = 0; t < tiers; t++) {
      const half = (bw / 2) * (1 - t * 0.14), y = base - t * th;
      px.rect(cx - half * 0.75, y - th * 0.7, half * 1.5, th * 0.7, col);
      if (r() < 0.7) g.rect(cx - 1, y - th * 0.5, 2, Math.max(2, th * 0.25), lamp);
      eaves(y - th * 0.7, half, th * 0.3);
    }
    px.seg(cx, base - tiers * th, cx, base - tiers * th - th * 0.9, 0.7, col);
    for (let i = 0; i < 4; i++) px.rect(cx - 2, base - tiers * th - i * 3 - 2, 4, 1, col);
  } else if (k === "castle") {
    px.poly([cx - bw * 0.75, base, cx + bw * 0.75, base, cx + bw * 0.55, base - bh * 0.3, cx - bw * 0.55, base - bh * 0.3], col);
    for (let y = base - 3; y > base - bh * 0.3; y -= 4) for (let x = cx - bw * 0.7; x < cx + bw * 0.7; x += 6) px.set(x + ((y >> 2) & 1) * 3, y, roof);
    const tiers = 3 + Math.floor(r() * 2), th = (bh * 0.7) / (tiers + 0.4);
    for (let t = 0; t < tiers; t++) {
      const half = (bw / 2) * (0.85 - t * 0.16), y = base - bh * 0.3 - t * th;
      px.rect(cx - half, y - th * 0.68, half * 2, th * 0.68, col);
      for (let wx = cx - half + 3; wx < cx + half - 3; wx += 5) if (r() < 0.55) g.rect(wx, y - th * 0.5, 2, 2, lamp);
      eaves(y - th * 0.68, half, th * 0.32);
    }
    const ty = base - bh * 0.3 - tiers * th;
    g.set(cx - bw * 0.2, ty - 2, C("#ffd04a")); g.set(cx + bw * 0.2, ty - 2, C("#ffd04a"));
  } else {
    const wallH = bh * 0.55;
    px.rect(cx - bw / 2, base - wallH, bw, wallH, col);
    if (k === "roof") eaves(base - wallH, bw / 2, bh * 0.4); else px.poly([cx - bw / 2 - 4, base - wallH, cx + bw / 2 + 4, base - wallH, cx + bw / 4, base - wallH - bh * 0.45, cx - bw / 4, base - wallH - bh * 0.45], roof);
    px.rect(cx - bw / 2 - 4, base - wallH, bw + 8, 1, lt);
    if (snow) px.rect(cx - bw / 4, base - wallH - bh * 0.45, bw / 2, 2, snow);
    for (let wx = cx - bw / 2 + 3; wx < cx + bw / 2 - 3; wx += 6) if (r() < 0.45) g.rect(wx, base - wallH * 0.65, 3, 2, lamp);
    if (w.id === "ember" && r() < 0.5) for (let f = 0; f < 3; f++) { const fx = cx - bw / 3 + f * bw / 3; g.taper(fx, base - wallH - 2, fx + (r() - 0.5) * 3, base - wallH - 6 - r() * 8, 2.2, 0.3, C(r() < 0.5 ? "#ff8a2a" : "#ffd04a")); }
    if (r() < 0.35) { const lx = cx + bw / 2 + 2; px.seg(cx, base - wallH - 1, lx + 10, base - wallH - 4, 0.3, roof); for (let i = 0; i < 4; i++) g.disc(cx + i * 4, base - wallH + 1 + i * -0.6, 0.9, C(i % 2 ? "#ff6a3a" : "#ffd08a")); }
  }
}

function paintLayer(L: Layer, w: World, seed: number, VH: number): BgLayer {
  const px = new Pix(LW, LH), g = new Pix(LW, LH), r = rng(seed);
  PAINT[L.kind](px, g, L, L.h * VH, r, w);
  px.rim(C(mix(L.color, w.sky[2], 0.6)), 0.55);
  fogify(px, mix(w.fog, w.sky[2], 0.3), L.fog);
  overlay(px, g);
  return { img: px.toCanvas(), f: L.f, y: L.y, bottom: mix(L.color, w.fog, L.fog * 0.85) };
}

function paintFore(w: World, seed: number, VH: number) {
  const H = VH + 40, px = new Pix(LW, H), r = rng(seed);
  const near = w.layers[w.layers.length - 1];
  const col = C(mix("#05040a", near.color, 0.55)), lt = C(mix("#05040a", near.color, 0.85)), leaf = C(mix("#05040a", near.alt ?? near.color, 0.5));
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const x = (i + r() * 0.7) * (LW / n);
    switch (w.fore) {
      case "bamboo": if (r() < 0.45) wrap(x, (bx) => { px.rect(bx, 0, 4, H, col); px.rect(bx, 0, 1, H, lt); for (let y = 10 + r() * 20; y < H; y += 26) px.rect(bx - 1, y, 6, 1, lt); }); break;
      case "branches": case "chains": case "icicles": {
        const len = 24 + r() * 40;
        wrap(x, (bx) => {
          if (w.fore === "branches") {
            const ex = bx + 26 + r() * 20, ey = len * 0.45;
            px.taper(bx - 20, -2, ex, ey, 2.6, 0.6, col);
            for (let k = 0; k < 3; k++) { const t = 0.35 + k * 0.22, sx = bx - 20 + (ex - bx + 20) * t, sy = -2 + (ey + 2) * t; px.taper(sx, sy, sx + 6 + r() * 8, sy + 6 + r() * 8, 1.2, 0.3, col); for (let q = 0; q < 5; q++) px.disc(sx + 4 + r() * 10, sy + 4 + r() * 10, 1.5 + r() * 1.5, leaf); }
          }
          else if (w.fore === "chains") { for (let y = 0; y < len; y += 4) px.ell(bx + ((y >> 2) & 1), y, 1.4, 2.2, col); }
          else for (let k = 0; k < 4; k++) px.taper(bx + k * 6, 0, bx + k * 6, 6 + r() * len * 0.4, 2.4, 0.3, lt);
        });
        break;
      }
      default: {
        wrap(x, (bx) => {
          if (w.fore === "rocks") { px.ell(bx, H, 18 + r() * 14, 10 + r() * 8, col); }
          for (let k = 0; k < 12; k++) { const gx = bx + (r() - 0.5) * 40, gh = 8 + r() * (w.fore === "reeds" ? 34 : 18); px.taper(gx, H, gx + (r() - 0.5) * 8, H - gh, 1.6, 0.3, col); }
        });
      }
    }
  }
  return px.toCanvas();
}

export function backdrop(w: World, seed: number, VH: number): Backdrop {
  return { layers: w.layers.map((L, i) => paintLayer(L, w, seed * 31 + i * 977, VH)), fore: paintFore(w, seed + 5, VH), foreF: 1.3 };
}

/** the sky behind everything, sized to the screen */
export function paintSky(w: World, W: number, H: number, tint = 0): HTMLCanvasElement {
  const px = new Pix(W, H), [a, b, c] = w.sky;
  const cs = [a, b, c].map((h) => (tint ? shade(h, tint) : h));
  const ox = w.orbX * W, oy = w.orbY * H, or = Math.max(10, H * 0.085);
  const halo = w.orb === "blood" ? "#ff5a4a" : w.orb === "sun" ? "#fff0b0" : w.orb === "eclipse" ? "#c8a0ff" : "#dfefff";
  for (let y = 0; y < H; y++) {
    const t = y / H, m = t < 0.55 ? (t / 0.55) * 2 : 2 + ((t - 0.55) / 0.45) * 2;
    for (let x = 0; x < W; x++) {
      const lv = Math.floor(m * 3) + (dither(x, y) < m * 3 - Math.floor(m * 3) ? 1 : 0), k = lv / 12;
      let col = k < 0.5 ? mix(cs[0], cs[1], k * 2) : mix(cs[1], cs[2], (k - 0.5) * 2);
      if (w.orb !== "none") {
        const d = Math.hypot(x - ox, y - oy) / or;
        if (d < 5) { const hl = Math.max(0, 1 - (d - 1) / 4), q = Math.floor(hl * 5 + dither(x, y)) / 5; if (q > 0) col = mix(col, halo, q * (w.orb === "sun" ? 0.55 : 0.38)); }
      }
      px.set(x, y, C(col));
    }
  }
  if (w.aurora) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) {
    const y0 = H * (0.12 + k * 0.06) + Math.sin(x * 0.03 + k * 2) * H * 0.05 + Math.sin(x * 0.011 + k) * H * 0.04;
    for (let y = y0; y < y0 + H * 0.09; y++) if (dither(x, Math.round(y)) < 0.35 * (1 - (y - y0) / (H * 0.09))) px.set(x, y, C(mix(w.aurora, cs[1], k * 0.3)));
  }
  if (w.stars) { const r = rng(77); for (let i = 0; i < W * H * 0.0016; i++) { const sx = r() * W, sy = r() * H * 0.6; px.set(sx, sy, C(r() < 0.2 ? "#ffffff" : mix("#ffffff", cs[1], 0.5))); } }
  if (w.orb === "moon" || w.orb === "blood") {
    const mc = w.orb === "blood" ? "#ff7a5a" : "#f2f6ff", md = w.orb === "blood" ? "#c8402a" : "#c8d4e8";
    px.disc(ox, oy, or, C(mc));
    px.disc(ox - or * 0.3, oy - or * 0.2, or * 0.22, C(md)); px.disc(ox + or * 0.35, oy + or * 0.25, or * 0.16, C(md)); px.disc(ox + or * 0.1, oy - or * 0.45, or * 0.1, C(md)); px.disc(ox - or * 0.15, oy + or * 0.45, or * 0.12, C(md));
  } else if (w.orb === "sun") { px.disc(ox, oy, or * 1.1, C("#fff4d0")); px.disc(ox, oy, or * 0.85, C("#ffffff")); }
  else if (w.orb === "eclipse") { px.disc(ox, oy, or * 1.15, C("#ffd8ff")); px.disc(ox, oy, or, C("#0a0618")); }
  return px.toCanvas();
}
