// Pixel Snake Saga — pixel art, drawn in code. Every sprite is painted pixel by pixel into a small canvas once and
// cached: snake bodies with outline, three-tone shading and a highlight; heads rotated to 16 directions (rotated in
// the head's own pixel grid, so they stay crisp), with eyes, a mouth and each hero's crest / horns / crown …; fruit,
// gems, coins, power-ups, snakelings and the props that ring each land.
import type { Hero } from "./heroes";
import type { Rim } from "./lands";

export type Px = HTMLCanvasElement;
export function canvas(w: number, h: number): Px {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

// ---------------------------------------------------------------- colour helpers
const rgbCache = new Map<string, [number, number, number]>();
export function rgb(c: string): [number, number, number] {
  let v = rgbCache.get(c);
  if (v) return v;
  const h = c.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(c, v);
  return v;
}
const hx = (r: number, g: number, b: number) => "#" + ((1 << 24) | (Math.max(0, Math.min(255, Math.round(r))) << 16) | (Math.max(0, Math.min(255, Math.round(g))) << 8) | Math.max(0, Math.min(255, Math.round(b)))).toString(16).slice(1);
/** k > 0 lightens toward white, k < 0 darkens (with a slight hue shift toward blue in shadows, like hand-made pixel art) */
export function shade(c: string, k: number): string {
  const [r, g, b] = rgb(c);
  if (k >= 0) return hx(r + (255 - r) * k, g + (255 - g) * k, b + (240 - b) * k * 0.9);
  const m = 1 + k;
  return hx(r * m * 0.94, g * m * 0.97, b * m + 18 * -k);
}
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a), y = rgb(b);
  return hx(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

/** a tiny pixel painter on ImageData */
class Paint {
  readonly w: number; readonly h: number;
  readonly img: ImageData; private d: Uint8ClampedArray;
  readonly c: Px;
  constructor(w: number, h: number) {
    this.w = Math.max(1, Math.ceil(w)); this.h = Math.max(1, Math.ceil(h));
    this.c = canvas(this.w, this.h);
    this.img = this.c.getContext("2d")!.createImageData(this.w, this.h);
    this.d = this.img.data;
  }
  set(x: number, y: number, col: string, a = 255) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const [r, g, b] = rgb(col), i = (y * this.w + x) * 4;
    this.d[i] = r; this.d[i + 1] = g; this.d[i + 2] = b; this.d[i + 3] = a;
  }
  get(x: number, y: number) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.d[(y * this.w + x) * 4 + 3]; }
  rect(x: number, y: number, w: number, h: number, col: string) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, col); }
  disc(cx: number, cy: number, r: number, col: string) {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) this.set(x, y, col);
    }
  }
  /** a lit ball: outline, three tones and a highlight (light from the top-left) */
  ball(cx: number, cy: number, r: number, base: string, outline: string, hi = 0.55) {
    this.disc(cx, cy, r + 1, outline);
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const v = (-dx * 0.6 - dy * 0.8) / Math.max(1, r);
      const col = v > hi ? shade(base, 0.55) : v > 0.18 ? shade(base, 0.18) : v < -0.45 ? shade(base, -0.32) : v < -0.1 ? shade(base, -0.12) : base;
      this.set(x, y, col);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, col: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, col);
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, col: string) {
    const minX = Math.floor(Math.min(ax, bx, cx)), maxX = Math.ceil(Math.max(ax, bx, cx)), minY = Math.floor(Math.min(ay, by, cy)), maxY = Math.ceil(Math.max(ay, by, cy));
    const s = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5, py = y + 0.5;
      const d1 = s(px, py, ax, ay, bx, by), d2 = s(px, py, bx, by, cx, cy), d3 = s(px, py, cx, cy, ax, ay);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(neg && pos)) this.set(x, y, col);
    }
  }
  /** a dark outline around everything painted so far */
  outline(col: string) {
    const w = this.w, h = this.h, a = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = this.get(x, y) > 0 ? 1 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (a[y * w + x]) continue;
      if ((x > 0 && a[y * w + x - 1]) || (x < w - 1 && a[y * w + x + 1]) || (y > 0 && a[(y - 1) * w + x]) || (y < h - 1 && a[(y + 1) * w + x])) this.set(x, y, col);
    }
  }
  done(): Px { this.c.getContext("2d")!.putImageData(this.img, 0, 0); return this.c; }
}

// ---------------------------------------------------------------- snake bodies and heads
const cache = new Map<string, Px>();
const memo = (k: string, f: () => Px) => { let v = cache.get(k); if (!v) { v = f(); cache.set(k, v); } return v; };
export const clearSprites = () => cache.clear();

/** one body segment: stripe A or B, with scale dots and a belly glint */
export function bodySprite(h: Hero, r: number, alt: boolean, tint = ""): Px {
  r = Math.max(2, Math.round(r));
  return memo(`b:${h.id}:${r}:${alt ? 1 : 0}:${tint}`, () => {
    const s = r * 2 + 4, p = new Paint(s, s), c = s / 2;
    const base = tint ? mix(alt ? h.body2 : h.body, tint, 0.55) : alt ? h.body2 : h.body;
    p.ball(c, c, r, base, h.outline, 0.5);
    // scale texture: a few darker pixels in a diagonal lattice
    if (r >= 4) for (let y = -r; y <= r; y += 3) for (let x = -r + ((y / 3) & 1 ? 1 : 0); x <= r; x += 3) {
      if (x * x + y * y < (r - 1.5) * (r - 1.5) && (x + y) % 2 === 0) p.set(c + x, c + y, shade(base, -0.16));
    }
    // a belly glint in the belly colour
    p.set(c - r * 0.35, c - r * 0.45, h.belly); if (r >= 5) p.set(c - r * 0.35 + 1, c - r * 0.45, h.belly);
    return p.done();
  });
}

/** a soft round shadow */
export function shadowSprite(r: number): Px {
  r = Math.max(2, Math.round(r));
  return memo(`sh:${r}`, () => {
    const s = r * 2 + 2, p = new Paint(s, s), c = s / 2;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = (x + 0.5 - c) / r, dy = (y + 0.5 - c) / (r * 0.8), d = dx * dx + dy * dy;
      if (d < 1 && ((x + y) % 2 === 0 || d < 0.55)) p.set(x, y, "#000000", 70);
    }
    return p.done();
  });
}

export const HEAD_DIRS = 16;
/**
 * A head facing direction k (of 16). Painted in the head's own frame (u = forward, v = sideways), so every angle is
 * crisp. look: 0 open eyes, 1 mouth open (eating), 2 blink.
 */
export function headSprite(h: Hero, r: number, k: number, look: 0 | 1 | 2, flame = 0): Px {
  r = Math.max(3, Math.round(r));
  return memo(`h:${h.id}:${r}:${k}:${look}:${flame}`, () => {
    const R = r * 1.3, ext = h.accessory === "hood" ? 2.0 : h.accessory === "whiskers" || h.accessory === "antenna" || h.accessory === "flame" ? 2.1 : 1.7;
    const s = Math.ceil(R * ext * 2 + 6), p = new Paint(s, s), c = s / 2;
    const ang = (k / HEAD_DIRS) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
    const body = h.body, dark = shade(body, -0.3), light = shade(body, 0.3);
    // painters in head space
    const inHead = (u: number, v: number) => {
      // a rounded snout: an ellipse, a little longer forward than back
      const a = u > 0 ? R * 1.18 : R * 0.95, b = R * 0.92 * (u > R * 0.5 ? 1 - (u - R * 0.5) / (R * 2.2) : 1);
      return (u * u) / (a * a) + (v * v) / (b * b) <= 1;
    };
    const eyeU = R * 0.28, eyeV = R * 0.5, eyeR = Math.max(1.6, R * 0.3);
    const inEye = (u: number, v: number) => (u - eyeU) ** 2 + (Math.abs(v) - eyeV) ** 2 <= eyeR * eyeR;
    const hood = h.accessory === "hood";
    const inHood = (u: number, v: number) => hood && u < R * 0.1 && u > -R * 1.1 && Math.abs(v) < R * (1.55 - Math.abs(u + R * 0.45) / R);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c;
      const u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
      let col = "";
      if (inHood(u, v) && !inHead(u, v)) col = Math.abs(v) > R * 0.95 ? h.body2 : (Math.round(u + v) & 3) === 0 ? shade(h.body2, 0.3) : h.body2;
      if (inHead(u, v)) {
        // light from the top-left of the screen
        const lv = (-dx * 0.6 - dy * 0.8) / R;
        col = lv > 0.55 ? light : lv < -0.5 ? dark : lv < -0.15 ? shade(body, -0.12) : body;
        if (look !== 1 && Math.abs(u - R * 0.86) < 0.7 && Math.abs(Math.abs(v) - R * 0.22) < 0.7) col = shade(body, -0.45); // nostrils
        if (look === 1 && u > R * 0.55 && Math.abs(v) < (u - R * 0.55) * 0.9) col = (u > R * 0.75 && Math.abs(v) < R * 0.12) ? "#ff6a8a" : "#3a0a14"; // open mouth + tongue
        if (inEye(u, v)) {
          if (h.accessory === "visor") col = h.outline;
          else if (look === 2) col = Math.abs(u - eyeU) < 0.8 ? h.outline : body;
          else {
            const pu = u - (eyeU + eyeR * 0.35), pv = Math.abs(v) - eyeV;
            col = pu * pu + pv * pv <= (eyeR * 0.55) ** 2 ? h.pupil : h.eye;
            if (pu * pu + pv * pv <= (eyeR * 0.55) ** 2 && (pu < -eyeR * 0.2 && pv < 0)) col = "#ffffff";
          }
        }
        // visor: a dark band with a glowing slit across the eyes
        if (h.accessory === "visor" && Math.abs(u - eyeU) < eyeR * 0.9 && Math.abs(v) < eyeV + eyeR) col = Math.abs(u - eyeU) < 0.9 ? h.pupil : h.outline;
        if (h.accessory === "sprinkles" && ((Math.floor(u) * 7 + Math.floor(v) * 13) & 15) === 0 && u < R * 0.1) col = ["#5fd3ff", "#ffe25f", "#8f6bff", "#ffffff"][(Math.floor(u * 3 + v) & 3)];
        if (h.accessory === "crest" && u < R * 0.05 && Math.abs(v) <= Math.max(0.6, 1.5 - ((((-u) % 4) + 4) % 4) * 0.45)) col = (((-u) % 4) + 4) % 4 < 1.2 ? shade(h.acc, 0.35) : h.acc;
        if (h.accessory === "crown") { const cu = u + R * 0.42; if (cu > -R * 0.36 && cu < R * 0.16 && Math.abs(v) < R * 0.6) { const tooth = (((Math.floor((v + R) / Math.max(1.4, R * 0.28))) % 2) + 2) % 2 === 0; if (cu < -R * 0.02 || tooth) col = Math.abs(v) < R * 0.16 && Math.abs(cu + R * 0.12) < R * 0.13 ? h.acc : cu < -R * 0.2 ? "#c48a1a" : "#ffd84a"; } }
        if (h.accessory === "leaf") { const lu = u + R * 0.55, lv = v - R * 0.25; if ((lu * lu) / (R * R * 0.3) + (lv * lv) / (R * R * 0.1) < 1) col = Math.abs(lv) < 0.7 ? "#2f8a2a" : "#5fd34a"; if ((u + R * 0.2) ** 2 + (v + R * 0.3) ** 2 < (R * 0.22) ** 2) col = h.acc; }
        if (h.accessory === "runes" && u < 0 && u > -R * 0.8 && (Math.abs(Math.abs(v) - R * 0.35) < 0.7 || Math.abs(u + R * 0.4) < 0.6 && Math.abs(v) < R * 0.4)) col = h.acc;
      }
      // accessories outside the head shape
      if (!col) {
        const acc = h.acc;
        switch (h.accessory) {
          case "horns": { const hu = u + R * 0.35, hv = Math.abs(v) - R * 0.7; if (hu < 0 && hu > -R * 1.0 && hv > -1 && hv < (-hu) * 0.45 + 1 && hv > (-hu) * 0.45 - 1.5) col = hu < -R * 0.6 ? "#ffffff" : acc; break; }
          case "fins": { const fu = u + R * 0.2, fv = Math.abs(v) - R * 0.85; if (fv > 0 && fv < R * 0.7 && fu < R * 0.25 && fu > -R * 0.65 + fv * 0.6) col = fv > R * 0.45 ? shade(acc, 0.3) : acc; break; }
          case "antenna": { for (const sd of [-1, 1]) { const au = u + R * 0.6, av = v - sd * R * 0.45; if (Math.abs(av - au * -0.35 * sd) < 0.7 && au < 0 && au > -R * 0.9) col = "#c4ccdc"; if ((au + R * 0.9) ** 2 + (av + R * 0.3 * sd) ** 2 < 2.4) col = acc; } break; }
          case "whiskers": { for (const sd of [-1, 1]) { const wu = u - R * 0.7, wv = v - sd * R * 0.5; if (wu < 0 && wu > -R * 1.6 && Math.abs(wv - sd * (-wu) * 0.25 - sd * Math.sin(-wu * 0.5) * 1.2) < 0.6) col = acc; } const hu = u + R * 0.45, hv = Math.abs(v) - R * 0.55; if (hu < 0 && hu > -R * 0.7 && Math.abs(hv - (-hu) * 0.3) < 0.9) col = "#fff6d0"; break; }
          case "flame": { const fu = u + R * 0.4; const hgt = R * (0.9 + 0.35 * Math.sin((v + flame * 3) * 1.7)); if (Math.abs(v) < R * 0.55 && fu < 0 && fu > -hgt) col = fu > -hgt * 0.35 ? "#ffe07a" : fu > -hgt * 0.7 ? "#ff8a2a" : "#e2341a"; break; }
        }
      }
      if (col) p.set(x, y, col);
    }
    p.outline(h.outline);
    return p.done();
  });
}

// fast numeric caches for the per-frame draws (no string keys, nothing allocated once warm)
const BODY: (Px | undefined)[][] = [];
/** body sprite by hero index, radius, stripe and tint (0 none, 1 white flash, 2 frozen blue) */
export function bodyFast(heroI: number, h: Hero, r: number, alt: boolean, tint: 0 | 1 | 2): Px {
  const ri = Math.max(2, Math.min(40, Math.round(r)));
  const row = BODY[heroI * 3 + tint] ?? (BODY[heroI * 3 + tint] = []);
  const i = ri * 2 + (alt ? 1 : 0);
  return row[i] ?? (row[i] = bodySprite(h, ri, alt, tint === 1 ? "#ffffff" : tint === 2 ? "#9fe8ff" : ""));
}
const SHADOW: (Px | undefined)[] = [];
export function shadowFast(r: number): Px { const ri = Math.max(2, Math.min(40, Math.round(r))); return SHADOW[ri] ?? (SHADOW[ri] = shadowSprite(ri)); }
const HEAD = new Map<number, Px>();
export function headFast(heroI: number, h: Hero, r: number, k: number, look: 0 | 1 | 2, flame: number): Px {
  const ri = Math.max(3, Math.min(40, Math.round(r)));
  const key = ((((heroI * 41 + ri) * HEAD_DIRS + k) * 3 + look) * 2) + (flame & 1);
  let v = HEAD.get(key);
  if (!v) { v = headSprite(h, ri, k, look, flame & 1); HEAD.set(key, v); }
  return v;
}

// ---------------------------------------------------------------- pickups
export function fruitSprite(colors: [string, string, string], kind = 0): Px {
  return memo(`fr:${colors.join()}:${kind}`, () => {
    const p = new Paint(12, 12);
    if (kind === 1) { // a bunch of berries
      p.ball(4.5, 7, 2.4, colors[0], colors[1]); p.ball(7.5, 7, 2.4, colors[0], colors[1]); p.ball(6, 4.6, 2.4, colors[0], colors[1]);
    } else p.ball(6, 6.6, 4, colors[0], colors[1], 0.45);
    p.line(6, 2, 6, 3, "#6a3a1a");
    p.set(7, 1, colors[2]); p.set(8, 1, colors[2]); p.set(8, 2, colors[2]); p.set(9, 1, colors[2]);
    return p.done();
  });
}
export function dotSprite(col: string, r: number): Px {
  return memo(`dot:${col}:${r}`, () => {
    const s = Math.ceil(r * 2 + 3), p = new Paint(s, s), c = s / 2;
    p.ball(c, c, r, col, shade(col, -0.45), 0.35);
    return p.done();
  });
}
export function glowSprite(col: string, r: number): Px {
  return memo(`glow:${col}:${r}`, () => {
    const s = r * 2 + 2, p = new Paint(s, s), c = s / 2;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / r;
      if (d < 1) { const a = (1 - d) * (1 - d); if (((x + y) & 1) === 0 || a > 0.35) p.set(x, y, col, Math.round(a * 200)); }
    }
    return p.done();
  });
}
export function gemSprite(col: string, frame: number): Px {
  return memo(`gem:${col}:${frame}`, () => {
    const p = new Paint(13, 13);
    const o = shade(col, -0.55);
    p.tri(6.5, 1, 12, 5, 1, 5, shade(col, 0.25)); p.tri(1, 5, 12, 5, 6.5, 12, col);
    p.tri(4, 5, 9, 5, 6.5, 12, shade(col, -0.15));
    p.outline(o);
    p.set(4, 3, "#ffffff"); p.set(5, 3, "#ffffff");
    const sp = [[2, 1], [11, 2], [11, 10], [1, 9]][frame & 3];
    p.set(sp[0], sp[1], "#ffffff"); p.set(sp[0] - 1, sp[1], "#fffbe0"); p.set(sp[0] + 1, sp[1], "#fffbe0");
    return p.done();
  });
}
export function coinSprite(frame: number): Px {
  return memo(`coin:${frame}`, () => {
    const p = new Paint(11, 11), w = [4.5, 3.4, 1.6, 3.4][frame & 3];
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
      const dx = (x + 0.5 - 5.5) / w, dy = (y + 0.5 - 5.5) / 4.5;
      const d = dx * dx + dy * dy;
      if (d <= 1) p.set(x, y, d > 0.62 ? "#e8a21a" : dx < -0.2 && dy < -0.1 ? "#fff2a0" : "#ffd23f");
    }
    if (frame % 2 === 0) { p.rect(5, 3, 1, 5, "#c47a10"); p.set(4, 4, "#c47a10"); }
    p.outline("#6a3a08");
    return p.done();
  });
}
export type PowerKind = "magnet" | "boost" | "shield" | "ghost" | "double" | "freeze";
export const POWER_COLORS: Record<PowerKind, string> = { magnet: "#ff4a6a", boost: "#ffd23f", shield: "#4ad6ff", ghost: "#c9b4ff", double: "#7aff7a", freeze: "#9fe8ff" };
export function powerSprite(k: PowerKind): Px {
  return memo(`pw:${k}`, () => {
    const p = new Paint(17, 17), col = POWER_COLORS[k];
    p.ball(8.5, 8.5, 7, shade(col, -0.15), shade(col, -0.6), 0.4);
    const w = "#ffffff";
    switch (k) {
      case "magnet": p.rect(5, 5, 2, 6, w); p.rect(10, 5, 2, 6, w); p.rect(5, 10, 7, 2, w); p.rect(5, 5, 2, 1, "#ff9aa8"); p.rect(10, 5, 2, 1, "#ff9aa8"); break;
      case "boost": p.tri(9, 3, 5, 9, 9, 9, w); p.tri(8, 8, 12, 8, 8, 14, w); break;
      case "shield": p.tri(4, 5, 13, 5, 8.5, 14, w); p.rect(4, 4, 10, 2, w); p.tri(6, 6, 11, 6, 8.5, 11.5, col); break;
      case "ghost": p.disc(8.5, 7.5, 4, w); p.rect(4.5, 7.5, 8, 4, w); p.set(6, 7, "#2a1a4a"); p.set(10, 7, "#2a1a4a"); p.set(5, 12, w); p.set(8, 12, w); p.set(11, 12, w); break;
      case "double": p.rect(4, 6, 1, 5, w); p.line(4, 6, 7, 11, w); p.line(7, 6, 4, 11, w); p.rect(9, 6, 4, 1, w); p.rect(12, 7, 1, 2, w); p.rect(9, 8, 4, 1, w); p.rect(9, 9, 1, 2, w); p.rect(9, 10, 4, 1, w); break;
      case "freeze": p.line(8, 3, 8, 13, w); p.line(3, 8, 13, 8, w); p.line(4, 4, 12, 12, w); p.line(12, 4, 4, 12, w); break;
    }
    return p.done();
  });
}
export function heartSprite(full: boolean): Px {
  return memo(`hrt:${full}`, () => {
    const p = new Paint(11, 10), col = full ? "#ff3a5a" : "#4a3a5a";
    p.disc(3.3, 3.5, 2.8, col); p.disc(7.7, 3.5, 2.8, col); p.tri(0.6, 4.2, 10.4, 4.2, 5.5, 9.4, col);
    if (full) { p.set(2, 2, "#ffb4c4"); p.set(3, 2, "#ffffff"); }
    p.outline("#2a0a14");
    return p.done();
  });
}
/** the landmark sprites of a stage: the rescue nest, the lasso orb, a ring gate */
export function nestSprite(): Px {
  return memo("nest", () => {
    const p = new Paint(40, 30);
    for (let i = 0; i < 160; i++) { const a = (i / 160) * Math.PI * 2, rr = 16 + Math.sin(i * 1.7) * 2; p.set(20 + Math.cos(a) * rr, 15 + Math.sin(a) * rr * 0.62, i % 3 ? "#8a5a2a" : "#c48a4a"); p.set(20 + Math.cos(a) * (rr - 2), 15 + Math.sin(a) * (rr - 2) * 0.62, i % 2 ? "#6a3a1a" : "#a86a3a"); }
    for (let i = 0; i < 3; i++) p.ball(14 + i * 6, 15 + (i % 2), 2.6, "#fff6e8", "#a8906a", 0.3);
    return p.done();
  });
}
export function orbSprite(col: string, frame: number): Px {
  return memo(`orb:${col}:${frame}`, () => {
    const p = new Paint(15, 15);
    p.ball(7.5, 7.5, 4.5 + (frame % 2) * 0.5, col, shade(col, -0.5), 0.3);
    p.set(6, 5, "#ffffff"); p.set(5, 6, "#ffffff");
    const a = (frame / 4) * Math.PI * 2;
    for (let i = 0; i < 3; i++) { const b = a + (i * Math.PI * 2) / 3; p.set(7.5 + Math.cos(b) * 7, 7.5 + Math.sin(b) * 7, shade(col, 0.5)); }
    return p.done();
  });
}

// ---------------------------------------------------------------- rim props (each land's border ring)
export function rimSprite(kind: Rim, cols: [string, string, string], v: number): Px {
  return memo(`rim:${kind}:${v}`, () => {
    const [a, b, c] = cols;
    const p = new Paint(24, 30), cx = 12;
    switch (kind) {
      case "fence": p.rect(4, 12, 3, 16, a); p.rect(17, 12, 3, 16, a); p.rect(0, 15, 24, 3, b); p.rect(0, 22, 24, 3, b); p.tri(4, 12, 7, 12, 5.5, 9, a); p.tri(17, 12, 20, 12, 18.5, 9, a); break;
      case "mushrooms": p.rect(cx - 2, 16, 4, 12, b); p.disc(cx, 14, 9, a); p.rect(3, 14, 18, 3, a); [[8, 10], [14, 9], [11, 13], [17, 13], [6, 14]].forEach(([x, y]) => p.disc(x, y, 1.3, b)); if (v) { p.rect(19, 22, 3, 6, b); p.disc(20.5, 21, 3.5, a); } break;
      case "cacti": p.rect(cx - 3, 6, 6, 22, a); p.rect(cx - 9, 12, 4, 3, a); p.rect(cx - 9, 8, 3, 6, a); p.rect(cx + 4, 15, 5, 3, a); p.rect(cx + 6, 10, 3, 7, a); p.rect(cx - 1, 7, 1, 20, b); if (v) p.disc(cx, 6, 2, "#ff7ab0"); break;
      case "coral": for (let i = 0; i < 5; i++) { const x0 = 5 + i * 3.5, h = 10 + ((i * 7 + v * 3) % 9); p.rect(x0, 28 - h, 3, h, i % 2 ? a : b); p.disc(x0 + 1.5, 28 - h, 2, i % 2 ? b : a); } break;
      case "pines": p.rect(cx - 2, 22, 4, 7, "#6a3a1a"); p.tri(cx, 1, 2, 14, 22, 14, a); p.tri(cx, 6, 1, 20, 23, 20, a); p.tri(cx, 11, 0, 25, 24, 25, b); p.tri(cx, 1, cx - 3, 5, cx + 3, 5, c); p.rect(3, 13, 6, 1, c); p.rect(14, 19, 7, 1, c); break;
      case "lavarocks": p.disc(cx, 20, 9, a); p.disc(cx - 4, 16, 6, b); p.line(cx - 6, 22, cx + 4, 15, c); p.line(cx + 2, 25, cx + 7, 19, c); break;
      case "neonposts": p.rect(cx - 1, 4, 3, 25, c); p.rect(cx - 4, 3, 9, 3, v ? a : b); p.rect(cx - 4, 2, 9, 1, "#ffffff"); p.disc(cx + 0.5, 4.5, 6, v ? a : b); p.disc(cx + 0.5, 4.5, 3, "#ffffff"); break;
      case "canes": for (let y = 8; y < 29; y++) p.rect(cx - 2, y, 4, 1, (y >> 1) % 2 ? a : b); for (let t = 0; t < 14; t++) { const ang = Math.PI + (t / 13) * Math.PI; p.disc(cx + 4 + Math.cos(ang) * 5, 8 + Math.sin(ang) * 5, 2, t % 3 ? a : b); } break;
      case "graves": p.rect(cx - 6, 10, 12, 18, a); p.disc(cx, 10, 6, a); p.rect(cx - 6, 10, 2, 18, b); p.rect(cx - 1, 9, 2, 8, c); p.rect(cx - 3, 11, 6, 2, c); p.rect(cx - 8, 27, 16, 2, "#3a3448"); break;
      case "lanterns": p.rect(cx - 1, 14, 2, 15, "#4a2a1a"); p.rect(cx - 7, 2, 14, 2, c); p.disc(cx, 10, 6, a); p.rect(cx - 5, 6, 10, 9, a); p.rect(cx - 5, 9, 10, 1, b); p.rect(cx - 5, 12, 10, 1, b); p.rect(cx - 1, 15, 2, 3, b); break;
      case "crystals": p.tri(cx, 0, cx - 5, 26, cx + 5, 26, a); p.tri(cx - 6, 8, cx - 11, 28, cx - 1, 28, b); p.tri(cx + 6, 10, cx + 1, 28, cx + 11, 28, a); p.line(cx - 1, 4, cx - 3, 20, "#ffffff"); break;
      case "gears": for (let t = 0; t < 10; t++) { const g = (t / 10) * Math.PI * 2; p.rect(cx + Math.cos(g) * 9 - 1.5, 16 + Math.sin(g) * 9 - 1.5, 3, 3, a); } p.disc(cx, 16, 8, a); p.disc(cx, 16, 5, b); p.disc(cx, 16, 2, c); break;
      case "puffs": p.disc(cx - 5, 20, 6, a); p.disc(cx + 4, 19, 7, a); p.disc(cx, 14, 7, a); p.disc(cx + 2, 22, 6, b); p.rect(cx - 10, 26, 20, 2, c); break;
      case "glowshrooms": p.rect(cx - 1, 14, 3, 14, "#2a5a6a"); p.disc(cx, 13, 6, a); p.rect(cx - 6, 13, 13, 2, a); p.rect(6, 20, 2, 8, "#2a5a6a"); p.disc(7, 19, 3.5, b); p.set(cx - 2, 10, "#ffffff"); break;
      case "pillars": p.rect(cx - 5, 4, 10, 24, a); p.rect(cx - 7, 2, 14, 3, b); p.rect(cx - 7, 26, 14, 3, b); p.rect(cx - 3, 4, 1, 22, b); p.rect(cx + 2, 4, 1, 22, b); p.rect(cx - 2, 12, 4, 4, c); break;
      case "blossoms": p.rect(cx - 2, 16, 4, 13, c); p.line(cx, 18, cx - 7, 12, c); p.disc(cx, 10, 8, a); p.disc(cx - 7, 12, 5, b); p.disc(cx + 6, 13, 5, a); [[cx - 3, 7], [cx + 3, 9], [cx - 8, 13], [cx + 7, 12]].forEach(([x, y]) => p.set(x, y, "#ffffff")); break;
      case "rocks": p.disc(cx, 21, 8, a); p.disc(cx - 5, 18, 5, b); p.disc(cx + 4, 17, 4, a); p.set(cx - 6, 15, c); p.set(cx + 3, 14, c); break;
      case "blocks": p.rect(3, 16, 9, 9, a); p.rect(12, 16, 9, 9, b); p.rect(7, 7, 9, 9, c); p.rect(5, 18, 5, 5, "#ffffff"); p.rect(14, 18, 2, 5, "#ffffff"); p.rect(10, 9, 3, 1, "#ffffff"); break;
      case "antennas": p.rect(cx - 1, 6, 2, 22, a); p.line(cx, 10, cx - 7, 4, a); p.line(cx, 10, cx + 7, 4, a); p.disc(cx, 5, 2, b); p.rect(cx - 5, 26, 10, 3, c); break;
      case "spires": p.tri(cx, 0, cx - 6, 28, cx + 6, 28, a); p.tri(cx, 6, cx - 3, 26, cx + 3, 26, c); p.tri(cx - 8, 14, cx - 12, 28, cx - 4, 28, a); p.disc(cx, 10, 1.5, b); break;
    }
    p.outline(shade(a, -0.7));
    return p.done();
  });
}

/** a tiny snakeling (the rescue babies) */
export function babySprite(col: string): Px {
  return memo(`baby:${col}`, () => {
    const p = new Paint(10, 10);
    p.ball(5, 5, 3.4, col, shade(col, -0.6), 0.4);
    p.set(4, 4, "#ffffff"); p.set(6, 4, "#ffffff"); p.set(4, 5, "#1a1a2e"); p.set(6, 5, "#1a1a2e");
    return p.done();
  });
}
