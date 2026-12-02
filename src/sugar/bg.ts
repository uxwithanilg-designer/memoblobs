// Sugarfall — the backdrops, painted pixel by pixel when a stage loads. The sky is a dithered three-colour gradient
// with its sun (stepped halo), moon (craters), ringed planet, stars, an aurora, sunbeams under the sea or a cave
// ceiling of rock-candy stalactites. Then four parallax layers, each a candy world of its own — mint hills with
// flowers, gumdrop cottages, lollipop orchards, a candy windmill, butterscotch mesas, candy-cane cacti, peppermint
// peaks, snowy pines, a willow bayou, glowing toadstool huts, a neon skyline with lit windows and signs, coral reefs
// and kelp, a licorice castle and spires, a sea of marshmallow clouds, floating islands, hot-air balloons, a toffee
// volcano and lava falls, crystal clusters, a cavern floor, pagodas with lanterns, blossom trees, donut planets and a
// waterfall — each with a rim light on its top edges and mist dithered in toward the bottom, so the far layers melt
// into the air. Lit windows, lanterns and crystals are remembered so the game can make them twinkle. Every land
// comes in four times of day (day, sunset, night, dawn), so a land seen again never looks the same.
import { Pix, C, blend } from "./pix";
import type { Layer, World } from "./worlds";
import { TAU, dither, hash2, mix, rng, shade, canvas, ctx2d, type Rng } from "./util";

export const LW = 640, LH = 400;
export interface Glow { x: number; y: number; c: string; r: number }
export interface Fall { x: number; y: number; w: number; h: number }
export interface BgLayer { img: HTMLCanvasElement; f: number; glows: Glow[]; falls: Fall[]; float: boolean }
export interface Backdrop { layers: BgLayer[]; tint: string; tintA: number; night: boolean; ground: string }

const VARIANT_SKY: [string, string, string][] = [["", "", ""], ["#ff6a59", "#ffab6b", "#ffe1a0"], ["#03061a", "#0c1640", "#2a2860"], ["#3a2a7a", "#ff8fb8", "#ffd8a8"]];
const VARIANT_TINT: [string, number][] = [["#ffffff", 0], ["#ff9a5a", 0.16], ["#0a0c2a", 0.5], ["#c86ab0", 0.14]];

const wave = (x: number, k: number, p: number) => Math.sin((x / LW) * TAU * k + p);
const wrap = (x: number, f: (x: number) => void) => { f(x); f(x - LW); f(x + LW); };

type Paint = (p: Pix, L: Layer, H: number, r: Rng, g: Glow[], falls: Fall[], tc: (h: string) => string) => void;

const PAINT: Record<Layer["kind"], Paint> = {
  hills(p, L, H, r, _g, _f, tc) {
    const ph = [r() * 6, r() * 6, r() * 6], col = C(tc(L.color)), top = C(tc(L.alt ?? shade(L.color, 0.2)));
    const flowers = ["#ff6fa8", "#ffd21f", "#ffffff", "#a04bff"].map((c) => C(tc(c)));
    for (let x = 0; x < LW; x++) {
      const hg = H * (0.55 + 0.22 * wave(x, 2, ph[0]) + 0.12 * wave(x, 5, ph[1]) + 0.05 * wave(x, 11, ph[2]));
      const t = Math.round(LH - hg);
      for (let y = t; y < LH; y++) p.set(x, y, y < t + 6 && dither(x, y) < 0.7 - (y - t) * 0.1 ? top : col);
      if (hash2(x, 7) < 0.12) { const fy = t + 3 + Math.floor(hash2(x, 9) * 20); p.set(x, fy, flowers[Math.floor(hash2(x, 3) * 4)]); p.set(x, fy - 1, C(tc("#2fae6a"))); }
    }
  },
  gumdrops(p, L, H, r, g, _f, tc) {
    const ground = C(tc(L.color));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.22 + 3 * wave(x, 3, 1)); y < LH; y++) p.set(x, y, ground);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const x0 = (i + r() * 0.6) * (LW / n), rr = 14 + r() * 16, base = LH - H * 0.18;
      const body = tc(r() < 0.5 ? (L.alt ?? "#ff8fc0") : shade(L.color, 0.25 + r() * 0.2));
      wrap(x0, (bx) => {
        p.ell(bx, base, rr, rr * 0.95, C(body)); p.rect(bx - rr, base, rr * 2, rr * 0.6, C(body));
        for (let k = 0; k < 9; k++) { const a = r() * Math.PI, d = r() * rr * 0.8; p.set(bx + Math.cos(a) * d, base - Math.sin(a) * d * 0.9, C(tc("#ffffff"))); }
        // a round window and a door
        p.disc(bx - rr * 0.35, base - rr * 0.25, 2.6, C(tc("#5a2a3a"))); p.disc(bx - rr * 0.35, base - rr * 0.25, 1.6, C("#ffe08a"));
        p.rrect(bx + rr * 0.15, base + rr * 0.05, 6, 9, 2, C(tc("#7a3a2a")));
      });
      g.push({ x: x0 - rr * 0.35, y: base - rr * 0.25, c: "#ffe08a", r: 5 });
    }
  },
  lollipops(p, L, H, r, _g, _f, tc) {
    const n = 11, stick = C(tc("#fff4f8")), stickD = C(tc("#e0c8d8"));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.16 + 4 * wave(x, 4, 2)); y < LH; y++) p.set(x, y, C(tc(L.color)));
    for (let i = 0; i < n; i++) {
      const x0 = (i + r() * 0.7) * (LW / n), top = LH - H * (0.55 + r() * 0.45), rr = 9 + r() * 8;
      const a = tc(i % 2 ? (L.alt ?? "#ff6fa8") : ["#ffd21f", "#5ec8ff", "#a04bff"][i % 3]);
      wrap(x0, (bx) => {
        p.rect(bx - 1, top, 3, LH - top, stick); p.rect(bx + 1, top, 1, LH - top, stickD);
        p.disc(bx, top, rr, C(a));
        for (let yy = -rr; yy <= rr; yy++) for (let xx = -rr; xx <= rr; xx++) {
          const d = Math.hypot(xx, yy); if (d > rr) continue;
          const ang = Math.atan2(yy, xx) + d * 0.45;
          if (Math.sin(ang * 2) > 0.35) p.set(bx + xx, top + yy, C(tc("#ffffff")));
        }
      });
    }
  },
  windmill(p, L, H, r, g, _f, tc) {
    PAINT.hills(p, { ...L, color: shade(L.color, -0.05) }, H * 0.5, r, g, _f, tc);
    for (const x0 of [LW * 0.28, LW * 0.78]) {
      const base = LH - H * 0.3, top = base - H * 0.55, tw = 14;
      p.poly([x0 - tw, base, x0 - tw * 0.55, top, x0 + tw * 0.55, top, x0 + tw, base], C(tc(L.alt ?? "#ffffff")));
      for (let y = Math.floor(top); y < base; y += 8) for (let x = -tw; x <= tw; x++) { const k = (y - top) / (base - top), hw = tw * (0.55 + 0.45 * k); if (Math.abs(x) < hw) p.set(x0 + x, y, C(tc(L.color))); }
      p.poly([x0 - tw * 0.8, top + 1, x0, top - 13, x0 + tw * 0.8, top + 1], C(tc("#ff5d8f")));
      for (let b = 0; b < 4; b++) { const a = b * (Math.PI / 2) + 0.4; p.seg(x0, top + 2, x0 + Math.cos(a) * 30, top + 2 + Math.sin(a) * 30, 2.2, C(tc("#fff4f8"))); }
      p.disc(x0, top + 2, 3, C(tc("#ff5d8f")));
      p.rrect(x0 - 3, base - 12, 6, 10, 2, C(tc("#7a3a2a")));
      g.push({ x: x0, y: base - 20, c: "#ffe08a", r: 4 });
      p.disc(x0, base - 20, 2, C("#ffe08a"));
    }
  },
  mesas(p, L, H, r, _g, _f, tc) {
    const col = C(tc(L.color)), stripe = C(tc(L.alt ?? shade(L.color, 0.15))), n = 4;
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.12); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < n; i++) {
      const cx = (i + r() * 0.5) * (LW / n), tw = 40 + r() * 70, hh = H * (0.45 + r() * 0.55), sl = 10 + r() * 16;
      wrap(cx, (bx) => {
        p.poly([bx - tw - sl, LH, bx - tw, LH - hh, bx + tw, LH - hh, bx + tw + sl, LH], col);
        for (let y = Math.floor(LH - hh) + 4; y < LH; y += 7 + Math.floor(hash2(i, y) * 5)) for (let x = Math.floor(bx - tw - sl); x < bx + tw + sl; x++) if (p.get(x, y) === col && dither(x, y) < 0.75) p.set(x, y, stripe);
      });
    }
  },
  canes(p, L, H, r, _g, _f, tc) {
    const ground = C(tc(L.color)), red = C(tc(L.alt ?? "#ff4d6d")), wh = C(tc("#ffffff"));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.14 + 3 * wave(x, 5, 1)); y < LH; y++) p.set(x, y, ground);
    for (let i = 0; i < 10; i++) {
      const x0 = (i + r() * 0.6) * (LW / 10), hh = H * (0.4 + r() * 0.6), top = LH - hh, dir = r() < 0.5 ? -1 : 1;
      wrap(x0, (bx) => {
        for (let y = Math.floor(top); y < LH; y++) for (let k = -2; k <= 2; k++) p.set(bx + k, y, ((y + k * 2) & 7) < 4 ? red : wh);
        for (let a = 0; a <= Math.PI; a += 0.05) { const hx = bx + dir * (6 - Math.cos(a) * 6), hy = top - Math.sin(a) * 7; for (let k = -2; k <= 2; k++) p.set(hx, hy + k * 0.5, (Math.floor(a * 6) & 1) ? red : wh); }
      });
    }
  },
  peaks(p, L, H, r, _g, _f, tc) {
    const ph = [r() * 6, r() * 6], col = C(tc(L.color)), snow = C(tc(L.alt ?? "#ffffff")), lit = C(tc(shade(L.color, 0.18)));
    let prev = 0;
    for (let x = 0; x < LW; x++) {
      const t1 = 1 - Math.abs(Math.sin((x / LW) * Math.PI * 3 + ph[0])), t2 = 1 - Math.abs(Math.sin((x / LW) * Math.PI * 7 + ph[1]));
      const hg = H * (0.4 + 0.42 * t1 + 0.14 * t2);
      const t = Math.round(LH - hg);
      for (let y = t; y < LH; y++) p.set(x, y, col);
      if (hg > prev) for (let y = t; y < t + Math.min(12, (hg - prev) * 5 + 3); y++) if (dither(x, y) < 0.6) p.set(x, y, lit);
      if (hg > H * 0.62) { const dep = (hg - H * 0.62) * 0.6 + hash2(x, 3) * 3; for (let y = t; y < t + dep; y++) p.set(x, y, (L.alt && L.alt !== "#ffffff" && ((y + x) & 7) < 3) ? C(tc(L.alt)) : snow); }
      prev = hg;
    }
  },
  pines(p, L, H, r, _g, _f, tc) {
    const col = C(tc(L.color)), tip = C(tc(L.alt ?? "#ffffff")), dk = C(tc(shade(L.color, -0.2)));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.18); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < 26; i++) {
      const x0 = r() * LW, hh = H * (0.45 + r() * 0.55), base = LH - H * 0.14, w0 = hh * 0.32;
      wrap(x0, (bx) => {
        p.rect(bx - 1, base - 6, 3, 8, dk);
        for (let t = 0; t < 4; t++) { const ty = base - hh + t * hh * 0.22, tw = w0 * (0.45 + t * 0.2); p.poly([bx - tw, ty + hh * 0.3, bx, ty, bx + tw, ty + hh * 0.3], col); for (let k = -Math.floor(tw * 0.5); k <= tw * 0.5; k++) if (dither(bx + k, ty) < 0.6) p.set(bx + k, ty + hh * 0.3 - 1, tip); }
        p.set(bx, base - hh, tip);
      });
    }
  },
  swamp(p, L, H, r, _g, _f, tc) {
    const col = C(tc(L.color)), moss = C(tc(L.alt ?? shade(L.color, 0.12)));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.2 + 2 * wave(x, 6, 0)); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < 6; i++) {
      const x0 = (i + r() * 0.5) * (LW / 6), hh = H * (0.6 + r() * 0.4), base = LH - H * 0.16, rr = 20 + r() * 14;
      wrap(x0, (bx) => {
        p.poly([bx - 4, base, bx - 2, base - hh * 0.7, bx + 2, base - hh * 0.7, bx + 5, base], col);
        p.ell(bx, base - hh * 0.75, rr, rr * 0.55, col);
        for (let k = -rr; k < rr; k += 3) { const len = 10 + hash2(i, k) * 22; p.seg(bx + k, base - hh * 0.72, bx + k + 1, base - hh * 0.72 + len, 0.6, moss); }
      });
    }
    for (let i = 0; i < 40; i++) { const x0 = r() * LW, hh = 6 + r() * 12; p.seg(x0, LH - H * 0.18, x0 + (r() - 0.5) * 3, LH - H * 0.18 - hh, 0.5, moss); }
  },
  mushrooms(p, L, H, r, g, _f, tc) {
    const ground = C(tc(L.color)), stem = C(tc(L.light ?? "#ffd0a0")), cap = tc(L.alt ?? "#d9534f");
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.16 + 2 * wave(x, 4, 1)); y < LH; y++) p.set(x, y, ground);
    for (let i = 0; i < 8; i++) {
      const x0 = (i + r() * 0.6) * (LW / 8), hh = H * (0.4 + r() * 0.6), base = LH - H * 0.12, cw = 14 + r() * 14;
      wrap(x0, (bx) => {
        p.rect(bx - cw * 0.28, base - hh * 0.7, cw * 0.56, hh * 0.7, stem);
        p.ell(bx, base - hh * 0.7, cw, cw * 0.55, C(cap)); p.rect(bx - cw, base - hh * 0.7, cw * 2, 2, C(shade(cap, -0.3)));
        for (let k = 0; k < 5; k++) p.disc(bx - cw * 0.6 + k * cw * 0.3, base - hh * 0.7 - cw * 0.25 - (k % 2) * 3, 1.8, C(tc("#fff4e8")));
        p.rrect(bx - 3, base - 10, 6, 9, 3, C("#ffe08a"));
        p.disc(bx, base - hh * 0.45, 2, C("#ffe08a"));
      });
      g.push({ x: x0, y: base - 6, c: L.glow ?? "#ffe08a", r: 6 }, { x: x0, y: base - hh * 0.45, c: L.glow ?? "#ffe08a", r: 4 });
    }
  },
  skyline(p, L, H, r, g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.1)));
    let x = 0;
    while (x < LW) {
      const bw = 18 + Math.floor(r() * 30), hh = H * (0.35 + r() * 0.65), top = Math.round(LH - hh), c = r() < 0.5 ? col : alt;
      p.rect(x, top, bw, LH - top, c);
      if (r() < 0.4) p.rect(x + bw / 2 - 1, top - 10, 2, 10, c);
      if (r() < 0.3) p.rect(x + 3, top - 5, 8, 5, c);
      for (let wy = top + 5; wy < LH - 6; wy += 6) for (let wx = x + 3; wx < x + bw - 3; wx += 5) if (hash2(wx, wy) < 0.32) {
        const lc = hash2(wy, wx) < 0.5 ? (L.glow ?? "#ffe45f") : (L.light ?? "#ff7ad0");
        p.rect(wx, wy, 2, 3, C(lc));
        if (hash2(wx * 3, wy) < 0.05) g.push({ x: wx + 1, y: wy + 1, c: lc, r: 4 });
      }
      x += bw + Math.floor(r() * 4);
    }
  },
  neon(p, L, H, r, g, _f, tc) {
    PAINT.skyline(p, L, H, r, g, _f, tc);
    const signs = ["#ff5fb0", "#7af6ff", "#ffe45f", "#7aff8a"];
    for (let i = 0; i < 7; i++) {
      const x0 = (i + r() * 0.5) * (LW / 7), y0 = LH - H * (0.3 + r() * 0.4), w = 16 + r() * 20, h = 8 + r() * 8, c = signs[i % 4];
      for (let x = x0; x < x0 + w; x++) { p.set(x, y0, C(c)); p.set(x, y0 + h, C(c)); }
      for (let y = y0; y <= y0 + h; y++) { p.set(x0, y, C(c)); p.set(x0 + w, y, C(c)); }
      // a soda cup or a heart inside
      if (i % 2) p.poly([x0 + w / 2 - 3, y0 + 2, x0 + w / 2 + 3, y0 + 2, x0 + w / 2 + 2, y0 + h - 2, x0 + w / 2 - 2, y0 + h - 2], C(c));
      else { p.disc(x0 + w / 2 - 2, y0 + h / 2 - 1, 2, C(c)); p.disc(x0 + w / 2 + 2, y0 + h / 2 - 1, 2, C(c)); p.poly([x0 + w / 2 - 4, y0 + h / 2, x0 + w / 2 + 4, y0 + h / 2, x0 + w / 2, y0 + h - 2], C(c)); }
      g.push({ x: x0 + w / 2, y: y0 + h / 2, c, r: Math.max(w, h) * 0.7 });
    }
  },
  coral(p, L, H, r, g, _f, tc) {
    const col = tc(L.color), alt = tc(L.alt ?? shade(L.color, 0.2));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.18 + 3 * wave(x, 5, 2)); y < LH; y++) p.set(x, y, C(shade(col, -0.25)));
    const branch = (x: number, y: number, a: number, len: number, w: number, c: number, d: number) => {
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      p.seg(x, y, x2, y2, w, c);
      if (d > 0) { branch(x2, y2, a - 0.45 - r() * 0.3, len * 0.72, w * 0.75, c, d - 1); branch(x2, y2, a + 0.45 + r() * 0.3, len * 0.72, w * 0.75, c, d - 1); }
      else p.disc(x2, y2, w + 0.8, C(shade(alt, 0.3)));
    };
    for (let i = 0; i < 9; i++) {
      const x0 = (i + r() * 0.6) * (LW / 9), c = C(i % 2 ? col : alt), base = LH - H * 0.14;
      if (i % 3 === 2) { p.ell(x0, base, 14 + r() * 8, 14 + r() * 10, c); for (let k = -12; k < 12; k += 3) p.seg(x0, base, x0 + k, base - 14, 0.5, C(shade(i % 2 ? col : alt, 0.25))); }
      else branch(x0, base, -Math.PI / 2 + (r() - 0.5) * 0.3, H * (0.18 + r() * 0.16), 2.6, c, 3);
      if (L.glow && i % 3 === 0) g.push({ x: x0, y: base - H * 0.3, c: L.glow, r: 5 });
    }
  },
  kelp(p, L, H, r, _g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.2)));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.1); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < 22; i++) {
      const x0 = r() * LW, hh = H * (0.4 + r() * 0.6), ph = r() * 6, c = i % 3 ? col : alt;
      for (let y = 0; y < hh; y++) { const x = x0 + Math.sin(y * 0.07 + ph) * 5; wrap(x, (bx) => { p.rect(bx - 1, LH - y, 3, 1, c); if (y % 14 === 7) p.ell(bx + (y % 28 === 7 ? 4 : -4), LH - y, 4, 1.8, c); }); }
    }
  },
  castle(p, L, H, r, g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.1))), base = LH - H * 0.05;
    const cx = LW * (0.3 + r() * 0.4);
    p.rect(cx - 110, base - H * 0.36, 220, H * 0.36 + 10, col);
    for (let x = cx - 110; x < cx + 110; x += 10) p.rect(x, base - H * 0.36 - 5, 5, 5, col);
    for (const [dx, th, tw] of [[-110, 0.6, 16], [-60, 0.78, 14], [0, 1, 22], [60, 0.74, 14], [110, 0.6, 16]] as const) {
      const x = cx + dx, top = base - H * th;
      p.rect(x - tw / 2, top, tw, base - top, dx === 0 ? alt : col);
      p.poly([x - tw / 2 - 3, top, x, top - tw * 1.3, x + tw / 2 + 3, top], dx === 0 ? col : alt);
      for (let wy = top + 8; wy < base - 14; wy += 16) { p.rrect(x - 2, wy, 4, 7, 2, C(L.glow ?? "#ffcf6b")); g.push({ x, y: wy + 3, c: L.glow ?? "#ffcf6b", r: 5 }); }
      p.rect(x, top - tw * 1.3 - 6, 1, 6, alt); p.poly([x + 1, top - tw * 1.3 - 6, x + 7, top - tw * 1.3 - 4, x + 1, top - tw * 1.3 - 2], C(tc("#ff5d8f")));
    }
    for (let x = 0; x < LW; x++) for (let y = Math.round(base); y < LH; y++) p.set(x, y, col);
  },
  spires(p, L, H, r, g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.1)));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.12); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < 12; i++) {
      const x0 = (i + r() * 0.6) * (LW / 12), hh = H * (0.4 + r() * 0.6), w = 6 + r() * 6, c = i % 2 ? col : alt;
      wrap(x0, (bx) => {
        p.rect(bx - w / 2, LH - hh * 0.75, w, hh, c);
        p.poly([bx - w / 2 - 1, LH - hh * 0.75, bx, LH - hh, bx + w / 2 + 1, LH - hh * 0.75], c);
        if (hash2(i, 5) < 0.6) { p.rect(bx - 1, LH - hh * 0.6, 2, 4, C(L.glow ?? "#ffcf6b")); }
      });
      if (hash2(i, 5) < 0.6) g.push({ x: x0, y: LH - hh * 0.6 + 2, c: L.glow ?? "#ffcf6b", r: 4 });
    }
  },
  cloudsea(p, L, H, r, _g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? "#ffffff")), sh = C(tc(shade(L.color, -0.08)));
    for (let i = 0; i < 46; i++) {
      const x0 = r() * LW, y0 = LH - H * (0.35 + r() * 0.65) * 0.8, rr = 10 + r() * 22;
      wrap(x0, (bx) => { p.disc(bx, y0, rr, col); p.disc(bx - rr * 0.3, y0 - rr * 0.25, rr * 0.6, alt); });
    }
    for (let x = 0; x < LW; x++) { let top = LH; for (let y = 0; y < LH; y++) if (p.has(x, y)) { top = y; break; } for (let y = top; y < LH; y++) if (!p.has(x, y) || y > top + 30) p.set(x, y, y > LH - 14 ? sh : col); }
  },
  isles(p, L, H, r, _g, falls, tc) {
    const grass = C(tc(L.color)), rock = C(tc(L.alt ?? "#ffb38a")), rockD = C(tc(shade(L.alt ?? "#ffb38a", -0.3)));
    for (let i = 0; i < 4; i++) {
      const x0 = (i + 0.2 + r() * 0.5) * (LW / 4), y0 = LH - H * (0.45 + r() * 0.5), w = 22 + r() * 30;
      wrap(x0, (bx) => {
        p.poly([bx - w, y0, bx + w, y0, bx + w * 0.3, y0 + w * 0.9, bx - w * 0.1, y0 + w * 1.2], rock);
        for (let k = 0; k < 6; k++) p.seg(bx - w * 0.8 + k * w * 0.3, y0 + 3, bx - w * 0.6 + k * w * 0.25, y0 + w * 0.5, 0.6, rockD);
        p.ell(bx, y0, w + 2, 5, grass);
        for (let t = 0; t < 2; t++) { const tx = bx - w * 0.5 + t * w * 0.9; p.rect(tx, y0 - 12, 2, 10, rockD); p.disc(tx + 1, y0 - 15, 6, C(tc(shade(L.color, 0.15)))); }
      });
      if (i % 2 === 0) falls.push({ x: x0 + w * 0.2, y: y0 + 2, w: 3, h: 40 });
    }
  },
  volcano(p, L, H, r, g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.1))), lava = C(L.glow ?? "#ffb347"), lit = C(L.light ?? "#ff7a3a");
    const cx = LW * (0.35 + r() * 0.3), top = LH - H, tw = 34;
    p.poly([cx - LW * 0.45, LH, cx - tw, top, cx + tw, top, cx + LW * 0.45, LH], col);
    for (let y = Math.floor(top); y < LH; y += 9) for (let x = 0; x < LW; x++) if (p.get(x, y) === col && dither(x, y) < 0.4) p.set(x, y, alt);
    p.ell(cx, top + 1, tw - 4, 4, lava);
    for (let k = 0; k < 5; k++) { let x = cx - 20 + k * 10; for (let y = top + 3; y < top + 40 + k * 14; y++) { x += (hash2(k, y) - 0.5) * 1.6; p.set(x, y, lit); p.set(x + 1, y, lava); } }
    g.push({ x: cx, y: top, c: "#ffb347", r: 26 });
    for (let x = 0; x < LW; x++) for (let y = LH - 8; y < LH; y++) p.set(x, y, col);
  },
  lavafalls(p, L, H, r, g, falls, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.1)));
    for (let x = 0; x < LW; x++) { const hg = H * (0.55 + 0.3 * Math.abs(wave(x, 3, 1)) + 0.1 * wave(x, 9, 2)); for (let y = Math.round(LH - hg); y < LH; y++) p.set(x, y, (y & 15) < 2 ? alt : col); }
    for (let i = 0; i < 4; i++) {
      const x0 = (i + 0.3 + r() * 0.4) * (LW / 4), top = LH - H * 0.8;
      let t = top; for (let y = 0; y < LH; y++) if (p.has(Math.round(x0), y)) { t = y; break; }
      for (let y = t; y < LH; y++) for (let k = -2; k <= 2; k++) p.set(x0 + k, y, C(Math.abs(k) < 2 ? (L.glow ?? "#ffd36b") : (L.light ?? "#ff6a2a")));
      falls.push({ x: x0 - 2, y: t, w: 5, h: LH - t });
      g.push({ x: x0, y: LH - 10, c: L.light ?? "#ff6a2a", r: 14 });
    }
  },
  crystals(p, L, H, r, g, _f, tc) {
    const ground = C(tc(L.color));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.16 + 3 * wave(x, 5, 1)); y < LH; y++) p.set(x, y, ground);
    for (let i = 0; i < 12; i++) {
      const x0 = (i + r() * 0.6) * (LW / 12), base = LH - H * 0.12, c = tc(i % 2 ? (L.alt ?? "#7af0ff") : shade(L.alt ?? "#7af0ff", -0.25));
      for (let k = 0; k < 3; k++) {
        const hh = H * (0.25 + r() * 0.75) * (k === 1 ? 1 : 0.65), w = 5 + r() * 5, a = (k - 1) * 0.35;
        const tx = x0 + Math.sin(a) * hh, ty = base - Math.cos(a) * hh;
        wrap(0, (o) => {
          p.poly([x0 + o - w, base, tx + o - w * 0.5, ty + 6, tx + o, ty, tx + o + w * 0.5, ty + 6, x0 + o + w, base], C(c));
          p.seg(x0 + o - w * 0.3, base - 2, tx + o - w * 0.1, ty + 6, 0.6, C(tc(L.light ?? "#d8fbff")));
        });
      }
      if (L.glow) g.push({ x: x0, y: base - H * 0.25, c: L.glow, r: 10 });
    }
  },
  cavern(p, L, H, r, _g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? shade(L.color, 0.1)));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.18 + 4 * wave(x, 4, 2)); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < 18; i++) { const x0 = r() * LW, hh = H * (0.2 + r() * 0.8) * 0.6, w = 4 + r() * 8; wrap(x0, (bx) => p.poly([bx - w, LH - H * 0.14, bx, LH - H * 0.14 - hh, bx + w, LH - H * 0.14], i % 2 ? col : alt)); }
  },
  pagodas(p, L, H, r, g, _f, tc) {
    const col = C(tc(L.color)), alt = C(tc(L.alt ?? "#ffd0a8"));
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.12); y < LH; y++) p.set(x, y, col);
    for (let i = 0; i < 3; i++) {
      const x0 = (i + 0.2 + r() * 0.5) * (LW / 3), base = LH - H * 0.1, tiers = 3 + Math.floor(r() * 2), tw = 26 + r() * 10, th = (H * 0.8) / tiers;
      for (let t = 0; t < tiers; t++) {
        const y = base - t * th, w = tw * (1 - t * 0.16);
        p.rect(x0 - w * 0.55, y - th, w * 1.1, th, alt);
        p.poly([x0 - w - 6, y - th + 3, x0 - w * 0.4, y - th - 5, x0 + w * 0.4, y - th - 5, x0 + w + 6, y - th + 3], col);
        for (let k = -1; k <= 1; k += 2) { p.disc(x0 + k * w * 0.9, y - th + 6, 2.4, C(L.glow ?? "#ffd36b")); g.push({ x: x0 + k * w * 0.9, y: y - th + 6, c: L.glow ?? "#ffd36b", r: 5 }); }
      }
      p.rect(x0 - 1, base - tiers * th - 14, 2, 10, col);
    }
  },
  blossoms(p, L, H, r, _g, _f, tc) {
    const bark = C(tc(L.color)), pink = tc(L.alt ?? "#ffb3c8");
    for (let x = 0; x < LW; x++) for (let y = LH - Math.round(H * 0.1); y < LH; y++) p.set(x, y, bark);
    for (let i = 0; i < 7; i++) {
      const x0 = (i + r() * 0.6) * (LW / 7), hh = H * (0.55 + r() * 0.45), base = LH - H * 0.08;
      wrap(x0, (bx) => {
        p.seg(bx, base, bx + 3, base - hh * 0.6, 2.6, bark); p.seg(bx + 3, base - hh * 0.6, bx - 12, base - hh * 0.85, 1.4, bark); p.seg(bx + 3, base - hh * 0.6, bx + 16, base - hh * 0.8, 1.4, bark);
        for (let k = 0; k < 16; k++) { const a = r() * TAU, d = r() * 22; p.disc(bx + Math.cos(a) * d * 1.3, base - hh * 0.82 + Math.sin(a) * d * 0.6, 5 + r() * 4, C(k % 3 ? pink : shade(pink, 0.3))); }
      });
    }
  },
  planets(p, L, H, r, _g, _f, tc) {
    for (let i = 0; i < 3; i++) {
      const x0 = (i + 0.3 + r() * 0.4) * (LW / 3), y0 = LH - H * (0.55 + r() * 0.4), rr = 10 + r() * 18, c = tc([L.color, L.alt ?? "#7ad0ff", "#ffd36f"][i]);
      p.disc(x0, y0, rr, C(c));
      for (let y = -rr; y <= rr; y++) if ((Math.floor(y / 4) & 1) === 0) for (let x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr) p.set(x0 + x, y0 + y, C(shade(c, -0.15)));
      if (i === 1) { for (let a = 0; a < TAU; a += 0.01) { const x = x0 + Math.cos(a) * rr * 1.8, y = y0 + Math.sin(a) * rr * 0.4; if (Math.sin(a) > 0 || Math.hypot(x - x0, y - y0) > rr) p.set(x, y, C(tc(L.light ?? "#ffffff"))); } }
    }
  },
  donutring(p, L, H, r, _g, _f, tc) {
    const x0 = LW * (0.3 + r() * 0.4), y0 = LH - H * 0.75, R = 34, rr = 14;
    for (let y = -R - rr; y <= R + rr; y++) for (let x = -R - rr; x <= R + rr; x++) {
      const d = Math.hypot(x, y * 1.6); if (Math.abs(d - R) > rr) continue;
      const icing = y < (Math.sin(x * 0.4) * 2);
      p.set(x0 + x, y0 + y, C(tc(icing ? (L.alt ?? "#ff7ad0") : L.color)));
      if (icing && hash2(x + 99, y + 99) < 0.08) p.set(x0 + x, y0 + y, C(["#ffffff", "#7ad0ff", "#ffd36f"][Math.floor(hash2(x, y) * 3)]));
    }
  },
  waterfall(p, L, H, r, _g, falls, tc) {
    const col = C(tc(L.color)), water = C(tc(L.alt ?? "#ffc06a")), foam = C(tc(L.light ?? "#fff0c0"));
    const x0 = LW * (0.3 + r() * 0.3), tw = 60;
    for (let x = 0; x < LW; x++) { const near = Math.abs(x - x0) < tw * 1.6, hg = near ? H : H * (0.5 + 0.2 * wave(x, 3, 2)); for (let y = Math.round(LH - hg); y < LH; y++) p.set(x, y, col); }
    for (let y = Math.round(LH - H) + 2; y < LH; y++) for (let x = x0 - 10; x < x0 + 10; x++) p.set(x, y, (x + y * 2) % 7 < 2 ? foam : water);
    p.ell(x0, LH - 6, 30, 6, foam);
    falls.push({ x: x0 - 10, y: LH - H + 2, w: 20, h: H - 8 });
  },
  cottages(p, L, H, r, g, _f, tc) { PAINT.gumdrops(p, L, H, r, g, _f, tc); },
  balloons(p, L, H, r, _g, _f, tc) {
    for (let i = 0; i < 5; i++) {
      const x0 = (i + 0.2 + r() * 0.6) * (LW / 5), y0 = LH - H * (0.3 + r() * 0.7), rr = 7 + r() * 6;
      const a = tc(i % 2 ? (L.color) : (L.alt ?? "#ffd36f")), b = tc(L.light ?? "#ffffff");
      for (let y = -rr * 1.2; y <= rr; y++) for (let x = -rr; x <= rr; x++) { const k = (x / rr) ** 2 + (y / (y < 0 ? rr * 1.2 : rr)) ** 2; if (k <= 1) p.set(x0 + x, y0 + y, C(Math.floor((x + rr) / (rr / 2)) % 2 ? a : b)); }
      p.seg(x0 - rr * 0.6, y0 + rr * 0.6, x0 - 2, y0 + rr + 6, 0.4, C(tc("#5a3a2a"))); p.seg(x0 + rr * 0.6, y0 + rr * 0.6, x0 + 2, y0 + rr + 6, 0.4, C(tc("#5a3a2a")));
      p.rect(x0 - 3, y0 + rr + 6, 6, 4, C(tc("#a0603a")));
    }
  },
};

/** mist toward the bottom of a layer (more for the far ones) */
function fogify(px: Pix, fog: string, amount: number) {
  const fc = C(fog), w = px.w, h = px.h, d = px.data;
  for (let y = 0; y < h; y++) {
    const t = amount * (0.25 + 0.75 * Math.pow(y / h, 1.6));
    for (let x = 0; x < w; x++) {
      const c = d[y * w + x]; if (!(c >>> 24)) continue;
      const m = t * 4, lv = Math.floor(m) + (dither(x, y) < m - Math.floor(m) ? 1 : 0);
      if (lv > 0) d[y * w + x] = blend(c, fc, Math.min(1, lv / 4) * 0.85);
    }
  }
}

/** paints a land's layers one at a time (so the next land can be prepared in quiet moments) */
export class BackdropPainter {
  private i = 0; private layers: BgLayer[] = []; private ground: string; private tc: (h: string) => string; private fog: string;
  constructor(readonly w: World, readonly variant: number, readonly seed: number) {
    const [tint, ta] = VARIANT_TINT[variant];
    this.tc = (h: string) => (ta > 0 ? mix(h, tint, ta) : h);
    this.fog = this.tc(w.fog);
    this.ground = this.tc(w.layers[w.layers.length - 1].color);
  }
  get done() { return this.i >= this.w.layers.length; }
  step() {
    if (this.done) return;
    const L = this.w.layers[this.i], tc = this.tc;
    const p = new Pix(LW, LH), glows: Glow[] = [], falls: Fall[] = [];
    const r = rng(this.seed * 31 + this.i * 977 + 3);
    PAINT[L.kind](p, L, L.h * LH, r, glows, falls, tc);
    p.rim(C(tc(L.light ?? shade(L.color, 0.4))), 0.5);
    fogify(p, this.fog, 0.62 - L.f * 0.9);
    // the colour of the nearest solid ground (fills the screen below the layers on tall phones)
    const g0 = p.get(LW >> 1, LH - 1);
    if (g0 >>> 24) this.ground = "#" + [g0 & 255, (g0 >>> 8) & 255, (g0 >>> 16) & 255].map((v) => v.toString(16).padStart(2, "0")).join("");
    this.layers.push({ img: p.toCanvas(), f: L.f, glows, falls, float: L.kind === "isles" || L.kind === "planets" || L.kind === "donutring" || L.kind === "balloons" });
    this.i++;
  }
  result(): Backdrop {
    while (!this.done) this.step();
    const [tint, ta] = VARIANT_TINT[this.variant];
    return { layers: this.layers, tint, tintA: ta, night: this.variant === 2 || this.w.orbKind === "moon", ground: this.ground };
  }
}
export function backdrop(w: World, variant: number, seed: number): Backdrop { return new BackdropPainter(w, variant, seed).result(); }

/** the sky for the current screen size */
export function paintSky(w: World, variant: number, VW: number, VH: number, seed: number): HTMLCanvasElement {
  const vs = VARIANT_SKY[variant];
  const top = vs[0] ? mix(w.sky[0], vs[0], 0.6) : w.sky[0], mid = vs[1] ? mix(w.sky[1], vs[1], 0.6) : w.sky[1], bot = vs[2] ? mix(w.sky[2], vs[2], 0.6) : w.sky[2];
  const W = Math.ceil(VW), Hh = Math.ceil(VH);
  const p = new Pix(W, Hh);
  const steps = 12;
  for (let y = 0; y < Hh; y++) {
    const t = y / Hh;
    const k = t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45;
    const a = t < 0.55 ? top : mid, b = t < 0.55 ? mid : bot;
    for (let x = 0; x < W; x++) {
      const q = Math.floor(k * steps + dither(x, y)) / steps;
      p.data[y * W + x] = C(mix(a, b, Math.min(1, q)));
    }
  }
  const r = rng(seed + 11);
  const dark = variant === 2 || ["peaks", "neon", "keep", "caverns", "cosmos"].includes(w.id);
  if (dark) for (let i = 0; i < (W * Hh) / 260; i++) { const x = r() * W, y = r() * Hh * 0.7, b = r(); p.set(x, y, C(b > 0.9 ? "#ffffff" : b > 0.6 ? "#d8e8ff" : "#8a9ad0")); if (b > 0.97) { p.set(x + 1, y, C("#ffffff")); p.set(x - 1, y, C("#ffffff")); p.set(x, y + 1, C("#ffffff")); p.set(x, y - 1, C("#ffffff")); } }
  // aurora over the peaks
  if (w.id === "peaks" || (variant === 2 && w.id === "clouds")) for (let x = 0; x < W; x++) { const y0 = Hh * 0.12 + Math.sin(x * 0.02) * 14 + Math.sin(x * 0.051) * 8; for (let y = 0; y < 26; y++) if (dither(x, y) < 0.5 - y * 0.018) p.set(x, y0 + y, C(mix("#7affc0", "#7a8aff", (x % 97) / 97))); }
  // the sun, moon or planet
  const ox = W * (0.72 + (seed % 7) * 0.02), oy = Hh * 0.16;
  if (w.orbKind !== "none" && w.id !== "caverns") {
    const orb = variant === 2 ? "#fff4d8" : w.orb;
    for (let k = 4; k >= 1; k--) { const rr = 10 + k * 7; for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr && dither(ox + x, oy + y) < 0.22 - k * 0.04) p.set(ox + x, oy + y, C(orb)); }
    p.disc(ox, oy, 12, C(orb));
    if (w.orbKind === "moon" || variant === 2) { p.disc(ox - 4, oy - 2, 2.4, C(shade(orb, -0.12))); p.disc(ox + 4, oy + 4, 1.8, C(shade(orb, -0.12))); p.disc(ox + 2, oy - 5, 1.2, C(shade(orb, -0.1))); }
    if (w.orbKind === "planet") for (let a = 0; a < TAU; a += 0.01) { const x = ox + Math.cos(a) * 22, y = oy + Math.sin(a) * 5; if (Math.sin(a) > 0 || Math.hypot(x - ox, y - oy) > 12) { p.set(x, y, C("#ffd36f")); p.set(x, y + 1, C("#ff9ad0")); } }
  }
  // sunbeams under the sea
  if (w.id === "reef") for (let b = 0; b < 6; b++) { const bx = W * (0.1 + b * 0.17); for (let y = 0; y < Hh * 0.8; y++) for (let x = 0; x < 10; x++) if (dither(bx + x + y * 0.3, y) < 0.16 - y / (Hh * 8)) p.set(bx + x + y * 0.3, y, C("#bff8ff")); }
  // the cave ceiling
  if (w.id === "caverns") for (let i = 0; i < W / 9; i++) { const x = i * 9 + r() * 5, hh = 10 + r() * 40, c = r() < 0.3 ? "#7af0ff" : "#1a1638"; p.poly([x - 5, 0, x, hh, x + 5, 0], C(c)); }
  const cv = canvas(W, Hh); const x = ctx2d(cv); const img = x.createImageData(W, Hh); new Uint32Array(img.data.buffer).set(p.data); x.putImageData(img, 0, 0);
  return cv;
}

/** a few soft cloud sprites that drift across the day skies */
export function cloudSprites(): HTMLCanvasElement[] {
  const out: HTMLCanvasElement[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new Pix(70, 28), r = rng(77 + i * 13);
    for (let k = 0; k < 7; k++) p.disc(12 + k * 7 + r() * 4, 16 + r() * 4 - Math.sin((k / 6) * Math.PI) * 6, 7 + r() * 5, C("#ffffff", 235));
    p.shadow(C("#e0e8ff", 235), 0.5);
    out.push(p.toCanvas());
  }
  return out;
}
