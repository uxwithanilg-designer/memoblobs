// Burrow Worms — the pixel art, all drawn in code and cached: worm segments (outlined, shaded from the sky above,
// with the hero's pattern), heads, googly eyes and hats; crumbs, grubs, gems, coins, elixirs, chests, beacons, the
// Glow Stone, wormlings and their nest; the critters that fly in each sky; and the props that grow in caves and on
// the surface. Nothing here is drawn per frame — the renderer only stamps these canvases.
import { canvas, clamp, disc, mix, ring, shade, type Px } from "./core";
import type { Hero, Pattern } from "./heroes";
import type { CaveProp, Critter, Land, Prop } from "./lands";

const cache = new Map<string, Px>();
const get = (key: string, make: () => Px): Px => { let c = cache.get(key); if (!c) { c = make(); if (cache.size > 2400) cache.clear(); cache.set(key, c); } return c; };
type G = CanvasRenderingContext2D;
const ctx = (w: number, h: number): [Px, G] => { const c = canvas(w, h); const g = c.getContext("2d")!; g.imageSmoothingEnabled = false; return [c, g]; };
const px = (g: G, x: number, y: number, col: string, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
const blit = (g: G, s: Px, x: number, y: number) => g.drawImage(s, Math.round(x), Math.round(y));
/** a shaded ball: outline, a darker lower-right, a bright upper-left */
function ball(g: G, cx: number, cy: number, r: number, col: string, out: string) {
  blit(g, disc(r + 1, out), cx - r - 1, cy - r - 1);
  blit(g, disc(r, shade(col, -0.22)), cx - r, cy - r);
  const r2 = Math.max(0.6, r - Math.max(1, r * 0.22));
  blit(g, disc(r2, col), cx - r2 - Math.max(0.5, r * 0.12), cy - r2 - Math.max(0.5, r * 0.14));
  const r3 = Math.max(0.5, r * 0.3);
  blit(g, disc(r3, shade(col, 0.45)), cx - r * 0.42 - r3, cy - r * 0.46 - r3);
}

// ---------------------------------------------------------------- worms
/** segment variants: 0 body · 1 body2 · 2 saddle band · 3 dotted · 4 starry · 5 split · 6,7,8 blends body→body2 */
export function segVariant(p: Pattern, i: number, f: number): number {
  if (f > 0.16 && f < 0.24) return 2;
  switch (p) {
    case "plain": return 0;
    case "stripes": return (i >> 1) & 1 ? 1 : 0;
    case "dots": return i % 3 === 0 ? 3 : 0;
    case "zigzag": return [0, 0, 6, 1, 1, 6][i % 6];
    case "rainbow": return [0, 6, 7, 8, 1, 8, 7, 6][i % 8];
    case "galaxy": return i % 3 === 1 ? 4 : i % 7 === 0 ? 1 : 0;
    case "flame": return f < 0.3 ? 0 : f < 0.5 ? 6 : f < 0.7 ? 7 : f < 0.85 ? 8 : 1;
    case "checker": return i % 2 ? 5 : 0;
  }
}
export function segSprite(H: Hero, r: number, v: number): Px {
  r = Math.max(1, Math.round(r * 2) / 2);
  return get(`s|${H.id}|${H.body}|${r}|${v}`, () => {
    const s = Math.ceil(r * 2) + 4;
    const [c, g] = ctx(s, s);
    const col = v === 1 ? H.body2 : v === 2 ? H.band : v === 6 ? mix(H.body, H.body2, 0.25) : v === 7 ? mix(H.body, H.body2, 0.5) : v === 8 ? mix(H.body, H.body2, 0.75) : H.body;
    ball(g, s / 2, s / 2, r, col, H.outline);
    if (v === 3 && r >= 2.5) { px(g, s / 2 - r * 0.3, s / 2 - r * 0.1, H.body2, 2, 2); px(g, s / 2 + r * 0.25, s / 2 + r * 0.25, H.body2, 2, 1); }
    if (v === 4) { px(g, s / 2 - r * 0.2, s / 2, "#ffffff"); px(g, s / 2 + r * 0.35, s / 2 - r * 0.3, "#ff9af0"); }
    if (v === 5 && r >= 2) { g.globalCompositeOperation = "source-atop"; px(g, s / 2, 0, shade(H.body2, -0.05), s, s); g.globalCompositeOperation = "source-over"; blit(g, disc(Math.max(0.5, r * 0.3), shade(H.body, 0.45)), s / 2 - r * 0.6, s / 2 - r * 0.6); }
    if (v === 2 && r >= 3) { px(g, s / 2 - r * 0.6, s / 2 - 1, shade(H.band, 0.3), Math.round(r * 1.2), 1); }
    return c;
  });
}
export function headSprite(H: Hero, R: number): Px {
  R = Math.max(2, Math.round(R * 2) / 2);
  return get(`h|${H.id}|${H.body}|${R}`, () => {
    const s = Math.ceil(R * 2) + 4;
    const [c, g] = ctx(s, s);
    ball(g, s / 2, s / 2, R, H.body, H.outline);
    // rosy cheeks
    if (R >= 4) { const ck = mix(H.body, "#ff5a7a", 0.45); px(g, s / 2 - R * 0.75, s / 2 + R * 0.25, ck, 2, 1); px(g, s / 2 + R * 0.5, s / 2 + R * 0.25, ck, 2, 1); }
    return c;
  });
}
export function eyeSprite(H: Hero, re: number): Px {
  re = Math.max(1.5, Math.round(re * 2) / 2);
  return get(`e|${H.eye}|${H.outline}|${re}`, () => {
    const s = Math.ceil(re * 2) + 2;
    const [c, g] = ctx(s, s);
    blit(g, disc(re + 1, H.outline), 0, 0);
    blit(g, disc(re, H.eye), 1, 1);
    return c;
  });
}
export function pupilSprite(H: Hero, rp: number): Px {
  rp = Math.max(1, Math.round(rp * 2) / 2);
  return get(`p|${H.pupil}|${rp}`, () => {
    const s = Math.ceil(rp * 2);
    const [c, g] = ctx(s, s);
    blit(g, disc(rp, H.pupil), 0, 0);
    if (rp >= 1.5) px(g, s * 0.25, s * 0.2, "#ffffff");
    return c;
  });
}
/** the hat, upright, facing right (flip it for facing left). Anchored at its bottom centre */
export function hatSprite(H: Hero, R: number): Px | null {
  if (H.hat === "none" || H.hat === "drill" || H.hat === "bubble") return null;
  R = Math.max(3, Math.round(R));
  return get(`hat|${H.hat}|${H.hatCol}|${R}`, () => {
    const w = R * 3 + 6, h = R * 2 + 6;
    const [c, g] = ctx(w, h);
    const cx = w / 2, by = h - 1, col = H.hatCol, od = shade(col, -0.55), hi = shade(col, 0.45);
    const dome = (rr: number, oy = 0) => { for (let y = 0; y < rr; y++) { const ww = Math.round(Math.sqrt(rr * rr - (rr - y) ** 2) * 2); px(g, cx - ww / 2 - 1, by - rr + y - oy, od, ww + 2, 1); px(g, cx - ww / 2, by - rr + y - oy, y < 2 ? hi : col, ww, 1); } };
    switch (H.hat) {
      case "helmet": { dome(R * 0.9); px(g, cx - R * 1.1, by - 2, od, R * 2.2 + 1, 3); px(g, cx - R * 1.1 + 1, by - 2, col, R * 2.2 - 1, 1); blit(g, disc(R * 0.32 + 1, od), cx + R * 0.15, by - R * 0.85); blit(g, disc(R * 0.32, "#fffbe0"), cx + R * 0.15 + 1, by - R * 0.85 + 1); break; }
      case "hardhat": { dome(R * 0.85); px(g, cx - R * 1.2, by - 2, od, R * 2.4 + 1, 3); px(g, cx - R * 1.2 + 1, by - 2, col, R * 2.4 - 1, 2); px(g, cx - 1, by - R * 0.85, hi, 2, R * 0.7); break; }
      case "bow": { const s = R * 0.7; for (let i = 0; i < s; i++) { px(g, cx - 1 - i - 1, by - s + i * 0.5 - 1, od, 1, s - i + 2); px(g, cx + 1 + i, by - s + i * 0.5 - 1, od, 1, s - i + 2); px(g, cx - 1 - i - 1, by - s + i * 0.5, col, 1, s - i); px(g, cx + 1 + i, by - s + i * 0.5, col, 1, s - i); } blit(g, disc(1.6, od), cx - 1.6, by - s * 0.7); px(g, cx - 1, by - s * 0.6, hi, 2, 1); break; }
      case "goggles": { px(g, cx - R, by - 3, od, R * 2, 2); for (const dx of [-R * 0.45, R * 0.45]) { blit(g, disc(R * 0.38 + 1, od), cx + dx - R * 0.38 - 1, by - R * 0.8 - 1); blit(g, disc(R * 0.38, "#9ae8ff"), cx + dx - R * 0.38, by - R * 0.8); px(g, cx + dx - 1, by - R * 0.75, "#ffffff"); } break; }
      case "sprout": { px(g, cx, by - R * 0.9, shade(col, -0.3), 1, R * 0.9); for (const s of [-1, 1]) { const lx = cx + s * R * 0.45; blit(g, disc(R * 0.36 + 1, od), lx - R * 0.36 - 1, by - R * 1.1 - 1); blit(g, disc(R * 0.36, col), lx - R * 0.36, by - R * 1.1); px(g, lx - 1, by - R * 1.05, hi); } break; }
      case "cap": { dome(R * 0.75); px(g, cx, by - 2, od, R * 1.5, 3); px(g, cx, by - 2, col, R * 1.5 - 1, 2); px(g, cx - 1, by - R * 0.75 - 1, "#ffffff", 2, 2); break; }
      case "bubble": { const rr = R + 2; blit(g, ring(rr - 1, rr, "#bfe8ff"), cx - rr, by - rr * 1.7); px(g, cx - rr * 0.5, by - rr * 1.55, "#ffffff", 2, 1); px(g, cx, by - rr * 1.7 - 4, "#9aa4b4", 1, 4); blit(g, disc(1.5, "#ff5a7a"), cx - 1.5, by - rr * 1.7 - 6); break; }
      case "bandana": { px(g, cx - R, by - R * 0.55, od, R * 2, 4); px(g, cx - R + 1, by - R * 0.55 + 1, col, R * 2 - 2, 2); px(g, cx - R - 4, by - R * 0.55 + 1, col, 4, 1); px(g, cx - R - 5, by - R * 0.55 + 3, col, 4, 1); for (let i = 0; i < 3; i++) px(g, cx - R * 0.6 + i * R * 0.5, by - R * 0.55 + 1, "#ffffff"); break; }
      case "beanie": { dome(R * 0.95); px(g, cx - R, by - 3, od, R * 2, 3); px(g, cx - R + 1, by - 3, shade(col, 0.25), R * 2 - 2, 2); blit(g, disc(R * 0.3 + 1, od), cx - R * 0.3 - 1, by - R * 0.95 - R * 0.5); blit(g, disc(R * 0.3, "#ffffff"), cx - R * 0.3, by - R * 0.95 - R * 0.45); break; }
      case "mask": { px(g, cx - R * 1.05, by - R * 0.2, od, R * 2.1, 3); px(g, cx - R * 1.05 + 1, by - R * 0.2 + 1, shade(col, -0.7), R * 2.1 - 2, 1); px(g, cx - R - 5, by - R * 0.2, col, 5, 1); px(g, cx - R - 4, by - R * 0.2 + 2, col, 4, 1); break; }
      case "crown": { const cw = R * 1.6, ch = R * 0.75; px(g, cx - cw / 2 - 1, by - ch - 1, od, cw + 2, ch + 2); px(g, cx - cw / 2, by - ch, col, cw, ch); for (let i = 0; i < 3; i++) { const tx = cx - cw / 2 + (i * (cw - 3)) / 2; px(g, tx, by - ch - 3, od, 3, 3); px(g, tx + 1, by - ch - 3, hi, 1, 3); } px(g, cx - 1, by - ch * 0.6, "#ff3a5a", 2, 2); px(g, cx - cw / 2, by - ch, hi, cw, 1); break; }
      case "horns": { for (const s of [-1, 1]) for (let i = 0; i < R * 0.9; i++) { const x = cx + s * (R * 0.55 + i * 0.35), y = by - R * 0.3 - i; px(g, x - 1, y, od, 3, 2); px(g, x, y, i > R * 0.5 ? "#fff6d0" : col, 1, 1); } break; }
      default: break;
    }
    return c;
  });
}

// ---------------------------------------------------------------- food and pickups
export function crumbSprite(col: string, big: boolean): Px {
  return get(`c|${col}|${big}`, () => {
    const r = big ? 2.5 : 1.6, s = Math.ceil(r * 2) + 2;
    const [c, g] = ctx(s, s);
    blit(g, disc(r + 1, shade(col, -0.55)), 0, 0); blit(g, disc(r, col), 1, 1); px(g, s / 2 - 1, s / 2 - 1, shade(col, 0.7));
    return c;
  });
}
export function grubSprite(frame: number): Px {
  return get(`g|${frame}`, () => {
    const [c, g] = ctx(12, 8);
    const col = "#fff0c8", od = "#8a6a3a";
    for (let i = 0; i < 4; i++) { const y = 3 + Math.round(Math.sin(i * 1.4 + frame * 1.6) * 1); blit(g, disc(2.4, od), 1 + i * 2.3 - 0.4, y - 2.4); blit(g, disc(1.9, col), 1 + i * 2.3, y - 1.9); }
    px(g, 9, 2, "#2a1a0a"); px(g, 1, 3, "#ffb47a");
    return c;
  });
}
export function gemSprite(col: string): Px {
  return get(`gem|${col}`, () => {
    const [c, g] = ctx(11, 12);
    const od = shade(col, -0.6), hi = shade(col, 0.6), mid = shade(col, -0.2);
    const rows = [[3, 5], [2, 7], [1, 9], [1, 9], [2, 7], [3, 5], [4, 3], [5, 1]];
    rows.forEach(([x, w], y) => { px(g, x, y + 2, od, w, 1); if (w > 2) px(g, x + 1, y + 2, y < 3 ? hi : y < 5 ? col : mid, w - 2, 1); });
    px(g, 3, 1, od, 5, 1); px(g, 3, 3, "#ffffff", 2, 1); px(g, 6, 4, hi);
    return c;
  });
}
export function coinSprite(f: number): Px {
  return get(`coin|${f}`, () => {
    const w = [4, 3, 1.5, 3][f % 4];
    const [c, g] = ctx(10, 10);
    for (let y = 0; y < 9; y++) { const ww = Math.round(Math.sqrt(Math.max(0, 16 - (y - 4) ** 2)) * (w / 4) * 2); if (ww > 0) { px(g, 5 - ww / 2 - 1, y, "#8a5a0a", ww + 2, 1); px(g, 5 - ww / 2, y, y < 3 ? "#fff2a0" : "#ffd23f", ww, 1); } }
    return c;
  });
}
export type Elixir = "magnet" | "feast" | "radar" | "speed" | "agile" | "zoom" | "drill" | "shield";
export const ELIXIR_COLORS: Record<Elixir, string> = { magnet: "#ff5a7a", feast: "#3a8aff", radar: "#b45aff", speed: "#4ae07a", agile: "#7affd0", zoom: "#ffd23f", drill: "#ff9a3a", shield: "#7af0ff" };
export const ELIXIR_NAMES: Record<Elixir, string> = { magnet: "Magnet", feast: "Feast ×5", radar: "Radar", speed: "Speed", agile: "Agile", zoom: "Far sight", drill: "Rock drill", shield: "Shield" };
export function elixirSprite(k: Elixir): Px {
  return get(`ex|${k}`, () => {
    const [c, g] = ctx(11, 14);
    const col = ELIXIR_COLORS[k], od = "#140c24", glass = "#e8f4ff";
    px(g, 4, 0, "#8a5a3a", 3, 2); px(g, 3, 2, od, 5, 2); px(g, 4, 2, glass, 3, 2);
    blit(g, disc(5, od), 0.5, 3.5); blit(g, disc(4, glass), 1.5, 4.5); blit(g, disc(3.4, col), 2.1, 5.6);
    px(g, 3, 6, "#ffffff", 1, 2); px(g, 6, 8, shade(col, 0.5));
    return c;
  });
}
export function chestSprite(open: boolean): Px {
  return get(`chest|${open}`, () => {
    const [c, g] = ctx(18, 16);
    const wood = "#a8642a", dark = "#5a2a0e", gold = "#ffd23f";
    px(g, 1, 7, dark, 16, 9); px(g, 2, 8, wood, 14, 7); px(g, 2, 11, shade(wood, -0.2), 14, 1);
    px(g, 1, 7, gold, 16, 1); px(g, 8, 9, gold, 2, 3); px(g, 8, 10, dark);
    if (open) { px(g, 1, 1, dark, 16, 5); px(g, 2, 2, shade(wood, 0.15), 14, 3); px(g, 3, 6, "#ffe86a", 12, 2); px(g, 5, 5, "#ffffff", 2, 1); }
    else { px(g, 1, 3, dark, 16, 5); px(g, 2, 4, wood, 14, 3); px(g, 2, 4, shade(wood, 0.25), 14, 1); px(g, 1, 6, gold, 16, 1); }
    return c;
  });
}
/** a beacon: 0 dark, 1 the next one (pulsing), 2 lit */
export function beaconSprite(st: number, glow: string): Px {
  return get(`bc|${st}|${glow}`, () => {
    const [c, g] = ctx(14, 22);
    const stone = "#6a6a7a", od = "#1e1e2a";
    px(g, 3, 16, od, 8, 6); px(g, 4, 17, stone, 6, 4); px(g, 4, 17, shade(stone, 0.3), 6, 1);
    const col = st === 0 ? "#4a4a5a" : st === 1 ? shade(glow, 0.1) : "#ffffff";
    for (let y = 0; y < 14; y++) { const w = Math.max(1, Math.round(5 - Math.abs(y - 7) * 0.6)); px(g, 7 - w / 2 - 1, y + 2, od, w + 2, 1); px(g, 7 - w / 2, y + 2, y < 6 && st > 0 ? shade(col, 0.5) : col, w, 1); }
    if (st > 0) px(g, 6, 5, "#ffffff", 1, 4);
    return c;
  });
}
export function coreSprite(f: number, glow: string): Px {
  return get(`core|${f}|${glow}`, () => {
    const [c, g] = ctx(30, 30);
    const col = glow, hi = shade(col, 0.7), od = shade(col, -0.65);
    for (let a = 0; a < 8; a++) { const ang = a * 0.785 + f * 0.2; for (let k = 11; k < 14; k++) px(g, 15 + Math.cos(ang) * k, 15 + Math.sin(ang) * k, k === 11 ? hi : col); }
    for (let y = 0; y < 18; y++) { const w = Math.round(9 - Math.abs(y - 8) * 0.95); if (w <= 0) continue; px(g, 15 - w - 1, y + 6, od, w * 2 + 2, 1); px(g, 15 - w, y + 6, y < 5 ? hi : y < 11 ? col : shade(col, -0.25), w * 2, 1); }
    px(g, 11, 9, "#ffffff", 3, 2); px(g, 17, 12, "#ffffff", 1, 3);
    return c;
  });
}
export function babySprite(frame: number): Px {
  return get(`baby|${frame}`, () => {
    const [c, g] = ctx(16, 10);
    const col = "#ffb4c8", od = "#6a1a3a";
    for (let i = 3; i >= 0; i--) { const y = 5 + Math.round(Math.sin(i * 1.3 + frame * 1.7) * 1); const r = i === 0 ? 3 : 2.3; blit(g, disc(r + 1, od), 3 + i * 3 - r - 1, y - r - 1); blit(g, disc(r, col), 3 + i * 3 - r, y - r); }
    px(g, 2, 3, "#ffffff", 2, 2); px(g, 3, 4, "#1a1020"); px(g, 1, 6, "#ff6a8a");
    return c;
  });
}
export function nestSprite(): Px {
  return get("nest", () => {
    const [c, g] = ctx(34, 26);
    const dirt = "#8a5a3a", od = "#3a1e0e";
    for (let y = 0; y < 10; y++) { const w = Math.round(Math.sqrt(Math.max(0, 1 - ((9 - y) / 10) ** 2)) * 15); px(g, 17 - w - 1, 16 + y, od, w * 2 + 2, 1); px(g, 17 - w, 16 + y, y < 2 ? shade(dirt, 0.3) : dirt, w * 2, 1); }
    blit(g, disc(4, "#1a0e08"), 13, 18);
    px(g, 22, 1, "#5a3a1a", 1, 17); px(g, 23, 1, "#ff4a6a", 8, 5); px(g, 23, 1, "#ff8aa0", 8, 1); px(g, 25, 3, "#ffffff", 3, 1);
    return c;
  });
}
export function rockDrop(): Px {
  return get("drip", () => {
    const [c, g] = ctx(8, 14);
    for (let y = 0; y < 13; y++) { const w = Math.max(1, Math.round(6 - y * 0.42)); px(g, 4 - w / 2 - 1, y, "#2a2230", w + 2, 1); px(g, 4 - w / 2, y, y < 3 ? "#b4b4c4" : "#8a8a9a", w, 1); }
    return c;
  });
}

// ---------------------------------------------------------------- critters (2 frames)
export function critterSprite(k: Critter, cols: [string, string], f: number): Px {
  return get(`cr|${k}|${cols[0]}|${f}`, () => {
    const [a, b] = cols;
    const od = "#140c24";
    const up = f === 0;
    switch (k) {
      case "butterfly": case "moth": case "leaf": {
        const [c, g] = ctx(17, 14);
        if (k === "leaf") { for (let x = 0; x < 12; x++) { const h = Math.round(Math.sin((x / 11) * Math.PI) * (up ? 3.5 : 2.5)); px(g, x + 2, 7 - h - 1, od, 1, h * 2 + 3); px(g, x + 2, 7 - h, x % 4 === 0 ? b : a, 1, h * 2 + 1); } px(g, 2, 7, od, 12, 1); return c; }
        const sq = up ? 1 : 0.55;
        for (const s of [-1, 1]) {
          const wx = 8.5 + s * 4.2;
          const top = disc(3.6, od), topIn = disc(2.8, a), bot = disc(2.6, od), botIn = disc(1.9, shade(a, -0.15));
          g.drawImage(top, Math.round(wx - 3.6), Math.round(5.5 - 3.6 * sq), 7, Math.max(2, Math.round(7.2 * sq)));
          g.drawImage(topIn, Math.round(wx - 2.8), Math.round(5.5 - 2.8 * sq), 6, Math.max(1, Math.round(5.6 * sq)));
          g.drawImage(bot, Math.round(wx - 2.6 + s * 0.5), 8, 5, Math.max(2, Math.round(5 * sq)));
          g.drawImage(botIn, Math.round(wx - 1.9 + s * 0.5), 9, 4, Math.max(1, Math.round(3.8 * sq)));
          px(g, wx - 0.5, 5 - sq, b, 2, 1);
        }
        px(g, 8, 3, od, 1, 9); px(g, 7, 1, od); px(g, 9, 1, od); px(g, 6, 0, od); px(g, 10, 0, od);
        return c;
      }
      case "bee": case "firefly": {
        const [c, g] = ctx(14, 12);
        g.drawImage(disc(3.2, "#5a7a9a"), 3, up ? 0 : 2); g.drawImage(disc(2.5, "#e8f4ff"), 3.7, up ? 0.7 : 2.7);
        g.drawImage(disc(4.2, od), 2.3, 3.3); g.drawImage(disc(3.4, a), 3.1, 4.1);
        px(g, 5, 5, b, 1, 6); px(g, 8, 5, b, 1, 6); px(g, 10, 6, "#ffffff"); px(g, 11, 7, od);
        px(g, 1, 8, od, 2, 1); if (k === "firefly") { g.drawImage(disc(1.8, "#e8ff7a"), 0, 6); }
        return c;
      }
      case "bird": case "gull": case "ptero": {
        const big = k === "ptero";
        const [c, g] = ctx(big ? 22 : 18, 14);
        g.drawImage(disc(4, od), 4, 3.5); g.drawImage(disc(3.2, a), 4.8, 4.3);
        g.drawImage(disc(3, od), 10, 2); g.drawImage(disc(2.3, a), 10.7, 2.7);
        px(g, 12, 3, "#ffffff", 2, 2); px(g, 13, 4, od); px(g, 15, 5, b, big ? 5 : 3, 1); px(g, 15, 4, od, big ? 5 : 3, 1);
        px(g, 1, 6, od, 4, 2); px(g, 2, 6, shade(a, -0.2), 2, 1);
        for (let i = 0; i < (big ? 9 : 6); i++) { const yy = up ? 4 - i * 0.55 : 8 + i * 0.4; px(g, 5 + i * 0.6, yy - 1, od, 3, 3); px(g, 6 + i * 0.6, yy, shade(a, -0.12), 1, 1); }
        return c;
      }
      case "bat": {
        const [c, g] = ctx(15, 9);
        px(g, 6, 3, od, 3, 4); px(g, 6, 2, od); px(g, 8, 2, od);
        for (const s of [-1, 1]) { const x0 = s < 0 ? 0 : 9; px(g, x0, up ? 1 : 4, od, 6, 3); px(g, x0 + 1, up ? 2 : 5, a, 4, 1); }
        px(g, 6, 4, b); px(g, 8, 4, b);
        return c;
      }
      case "fish": {
        const [c, g] = ctx(14, 9);
        blit(g, disc(4, od), 3, 0.5); blit(g, disc(3, a), 4, 1.5); px(g, 5, 3, b, 1, 3); px(g, 8, 3, b, 1, 3);
        px(g, 0, up ? 1 : 3, od, 3, 5); px(g, 1, up ? 2 : 4, a, 1, 3); px(g, 9, 3, "#ffffff"); px(g, 10, 3, od);
        return c;
      }
      case "ghost": {
        const [c, g] = ctx(12, 13);
        blit(g, disc(5, od), 1, 0); blit(g, disc(4, a), 2, 1); px(g, 1, 5, od, 10, 6); px(g, 2, 5, a, 8, 5);
        for (let i = 0; i < 4; i++) px(g, 2 + i * 2, 10 + ((i + f) % 2), a, 1, 1);
        px(g, 4, 4, b, 1, 2); px(g, 7, 4, b, 1, 2);
        return c;
      }
      case "plane": {
        const [c, g] = ctx(14, 8);
        px(g, 1, 3, od, 12, 3); px(g, 2, 4, a, 10, 1); px(g, 5, up ? 0 : 1, od, 4, 7); px(g, 6, up ? 1 : 2, b, 2, 5); px(g, 12, 3, b);
        return c;
      }
      case "ufo": {
        const [c, g] = ctx(14, 9);
        blit(g, disc(3, od), 4, 0); blit(g, disc(2.2, "#bff0ff"), 4.8, 0.8);
        px(g, 0, 4, od, 14, 3); px(g, 1, 4, a, 12, 2); px(g, 2, 7, od, 10, 1);
        for (let i = 0; i < 3; i++) px(g, 3 + i * 3, 5, (i + f) % 2 ? b : "#ffffff");
        return c;
      }
    }
  });
}

// ---------------------------------------------------------------- props in caves
export function caveSprite(k: CaveProp, v: number, L: Land): Px {
  return get(`cp|${L.id}|${k}|${v}`, () => {
    const od = "#140c18";
    switch (k) {
      case "glowshroom": {
        const h = 6 + v * 3, cw = 5 + v * 2;
        const [c, g] = ctx(cw * 2 + 4, h + cw + 2);
        const stem = "#e8e0d0", cap = L.glow;
        px(g, cw + 1, cw, od, 3, h + 1); px(g, cw + 2, cw, stem, 1, h);
        for (let y = 0; y < cw; y++) { const w = Math.round(Math.sqrt(Math.max(0, cw * cw - (cw - y) ** 2))); px(g, cw + 2 - w - 1, y + 1, od, w * 2 + 2, 1); px(g, cw + 2 - w, y + 1, y < 2 ? shade(cap, 0.5) : cap, w * 2, 1); }
        px(g, cw - 1, cw * 0.5, "#ffffff"); px(g, cw + 4, cw * 0.7, "#ffffff");
        return c;
      }
      case "crystal": {
        const [c, g] = ctx(16, 20);
        const col = L.rock[0] === "#ffd24a" ? "#fff09a" : L.glow;
        for (let i = 0; i < 3; i++) { const x = 3 + i * 4, h = 8 + ((v + i) % 3) * 4 - (i === 1 ? 0 : 3); for (let y = 0; y < h; y++) { const w = y > h - 3 ? 1 : 2; px(g, x - 1, 19 - y, od, w + 2, 1); px(g, x, 19 - y, y > h - 4 ? shade(col, 0.6) : col, w, 1); } }
        px(g, 7, 9, "#ffffff", 1, 3);
        return c;
      }
      case "stalactite": case "stalagmite": {
        const h = 9 + v * 4;
        const [c, g] = ctx(10, h + 1);
        const col = L.rock[0], hi = L.rock[2];
        for (let y = 0; y < h; y++) { const w = Math.max(1, Math.round(4 - y * (4 / h))); const yy = k === "stalactite" ? y : h - y; px(g, 5 - w - 1, yy, od, w * 2 + 2, 1); px(g, 5 - w, yy, col, w * 2, 1); px(g, 5 - w, yy, hi, 1, 1); }
        return c;
      }
      case "hangroot": {
        const h = 10 + v * 5;
        const [c, g] = ctx(12, h + 2);
        const col = mix(L.soil[0][2], "#e8c898", 0.45);
        for (let s = 0; s < 3; s++) { let x = 3 + s * 3; for (let y = 0; y < h - s * 3; y++) { px(g, x, y, col); if (y % 4 === 3) x += (s + y) % 2 ? 1 : -1; x = clamp(x, 0, 11); } }
        return c;
      }
      case "coral": {
        const [c, g] = ctx(16, 18);
        const col = ["#ff6a8a", "#ffb43a", "#b45aff", "#5ad0ff"][v % 4];
        const br = (x: number, y: number, len: number, dx: number) => { for (let i = 0; i < len; i++) { px(g, x + dx * i * 0.5 - 1, y - i - 1, od, 3, 2); px(g, x + dx * i * 0.5, y - i, col, 1, 1); } blit(g, disc(1.5, shade(col, 0.4)), x + dx * len * 0.5 - 1.5, y - len - 1.5); };
        br(8, 17, 12, 0); br(8, 12, 7, -1); br(8, 10, 6, 1); br(8, 15, 5, 1.4);
        return c;
      }
      case "bones": {
        const [c, g] = ctx(14, 10);
        blit(g, disc(4.5, od), 2.5, 0.5); blit(g, disc(3.6, "#f0e8d0"), 3.4, 1.4); px(g, 4, 3, od, 2, 2); px(g, 7, 3, od, 2, 2); px(g, 5, 7, od, 4, 3); px(g, 6, 7, "#f0e8d0", 2, 2);
        px(g, 9, 8, od, 5, 2); px(g, 9, 8, "#f0e8d0", 4, 1);
        return c;
      }
      case "pillar": {
        const h = 16 + v * 4;
        const [c, g] = ctx(12, h);
        const col = L.rock[0], hi = L.rock[2], dk = L.rock[1];
        px(g, 1, 0, od, 10, h); px(g, 2, 1, col, 8, h - 2); px(g, 3, 1, hi, 1, h - 2); px(g, 8, 1, dk, 1, h - 2); px(g, 0, 0, od, 12, 3); px(g, 1, 1, hi, 10, 1); px(g, 0, h - 3, od, 12, 3); px(g, 1, h - 2, col, 10, 1);
        return c;
      }
    }
  });
}

// ---------------------------------------------------------------- props on the surface (anchored at the bottom centre)
export function topSprite(k: Prop, v: number, L: Land): Px {
  return get(`tp|${L.id}|${k}|${v}`, () => {
    const od = "#140c18";
    const [far, mid, near] = L.hills;
    void far; void mid;
    switch (k) {
      case "tree": case "deadtree": {
        const h = 26 + v * 6, r = 9 + v * 2;
        const [c, g] = ctx(r * 2 + 6, h + r);
        const trunk = "#6a3e22", leaf = k === "deadtree" ? "#3a2a4a" : L.id === "autumn" ? ["#ff8a2a", "#e05a1a", "#ffb43a"][v % 3] : L.id === "sky" ? "#ffb4d8" : shade(L.grass[1], -0.05);
        px(g, r + 1, r, od, 5, h); px(g, r + 2, r, trunk, 3, h); px(g, r + 2, r, shade(trunk, 0.25), 1, h);
        if (k === "deadtree") { for (const [dx, dy, l] of [[-1, 0.4, 7], [1, 0.25, 8], [-1, 0.15, 5]] as const) for (let i = 0; i < l; i++) px(g, r + 3 + dx * i, r + h * dy - i * 0.6, trunk, 1, 2); return c; }
        for (const [dx, dy, rr] of [[0, 0, r], [-r * 0.6, r * 0.45, r * 0.7], [r * 0.6, r * 0.45, r * 0.7]] as const) { blit(g, disc(rr + 1, od), r + 3 + dx - rr - 1, r + dy - rr - 1); }
        for (const [dx, dy, rr] of [[0, 0, r], [-r * 0.6, r * 0.45, r * 0.7], [r * 0.6, r * 0.45, r * 0.7]] as const) { blit(g, disc(rr, leaf), r + 3 + dx - rr, r + dy - rr); blit(g, disc(rr * 0.5, shade(leaf, 0.25)), r + 3 + dx - rr * 0.75, r + dy - rr * 0.75); }
        if (L.id === "orchard") for (let i = 0; i < 4; i++) blit(g, disc(1.6, "#ff3a3a"), r + 3 + Math.cos(i * 1.7 + v) * r * 0.6 - 1.6, r + Math.sin(i * 2.1 + v) * r * 0.5 - 1.6);
        return c;
      }
      case "pine": {
        const h = 30 + v * 7;
        const [c, g] = ctx(24, h);
        const leaf = L.id === "tundra" ? "#3a7a6a" : shade(L.grass[1], -0.2);
        px(g, 11, h - 6, "#5a3a1a", 2, 6);
        for (let y = 0; y < h - 6; y++) { const w = Math.round(((y % 9) + 2 + y * 0.28) * 0.95); px(g, 12 - w - 1, y, od, w * 2 + 2, 1); px(g, 12 - w, y, (y % 9) < 2 && L.id === "tundra" ? "#ffffff" : leaf, w * 2, 1); }
        return c;
      }
      case "palm": {
        const h = 34 + v * 6;
        const [c, g] = ctx(30, h + 4);
        for (let y = 6; y < h + 4; y++) { const x = 15 + Math.round(Math.sin(y * 0.08 + v) * 2); px(g, x - 1, y, od, 4, 1); px(g, x, y, y % 4 === 0 ? "#8a5a2a" : "#b07a3a", 2, 1); }
        const leaf = L.id === "pirate" || L.id === "temple" ? "#3ab04a" : shade(L.grass[1], -0.1);
        for (const [dx, dy] of [[-1, 0.3], [1, 0.3], [-1, -0.4], [1, -0.4], [0, -1]] as const) for (let i = 0; i < 11; i++) { const x = 15 + dx * i, y = 7 + dy * i + (i * i) / 18; px(g, x - 1, y - 1, od, 3, 3); px(g, x, y, leaf, 1, 1); }
        blit(g, disc(2, "#6a4a1a"), 13, 6);
        return c;
      }
      case "cactus": {
        const h = 18 + v * 5;
        const [c, g] = ctx(18, h);
        const col = "#4ab04a";
        px(g, 6, 0, od, 6, h); px(g, 7, 1, col, 4, h - 1); px(g, 7, 1, shade(col, 0.3), 1, h - 1);
        px(g, 1, h * 0.35, od, 6, 3); px(g, 1, h * 0.2, od, 3, h * 0.2); px(g, 2, h * 0.2, col, 1, h * 0.22);
        px(g, 12, h * 0.5, od, 5, 3); px(g, 14, h * 0.32, od, 3, h * 0.2); px(g, 15, h * 0.32, col, 1, h * 0.22);
        if (v % 2) px(g, 8, 0, "#ff6a8a", 2, 1);
        return c;
      }
      case "shroom": {
        const h = 16 + v * 6, r = 9 + v * 3;
        const [c, g] = ctx(r * 2 + 4, h + 4);
        const cap = L.id === "autumn" ? "#e04a2a" : L.glow, stem = "#f0e8d8";
        px(g, r, r * 0.6, od, 5, h - r * 0.6 + 4); px(g, r + 1, r * 0.6, stem, 3, h - r * 0.6 + 3);
        for (let y = 0; y < r * 0.9; y++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - (r - y) ** 2))); px(g, r + 2 - w - 1, y, od, w * 2 + 2, 1); px(g, r + 2 - w, y, y < 2 ? shade(cap, 0.4) : cap, w * 2, 1); }
        for (let i = 0; i < 3; i++) px(g, r - r * 0.5 + i * r * 0.5, r * 0.35 + (i % 2) * 2, "#ffffff", 2, 2);
        return c;
      }
      case "crystal": {
        const h = 16 + v * 6;
        const [c, g] = ctx(16, h);
        const col = L.id === "tundra" ? "#bfe8ff" : L.glow;
        for (let i = 0; i < 2; i++) { const x = 5 + i * 5, hh = h - i * 5; for (let y = 0; y < hh; y++) { const w = y > hh - 4 ? 1 : 2; px(g, x - 1, h - 1 - y, od, w + 2, 1); px(g, x, h - 1 - y, y > hh - 5 ? shade(col, 0.6) : col, w, 1); } }
        return c;
      }
      case "lolly": {
        const h = 22 + v * 5;
        const [c, g] = ctx(18, h);
        px(g, 8, 8, "#f0f0f0", 2, h - 8); px(g, 7, 8, od, 1, h - 8);
        blit(g, disc(7.5, od), 1.5, 0); blit(g, disc(6.5, ["#ff4a8a", "#5ad0ff", "#ffe04a"][v % 3]), 2.5, 1);
        blit(g, ring(2.5, 4, "#ffffff"), 5, 3.5);
        return c;
      }
      case "grave": {
        const [c, g] = ctx(14, 16);
        const col = "#8a8aa0";
        px(g, 2, 4, od, 10, 12); blit(g, disc(5, od), 2, 0); blit(g, disc(4, col), 3, 1); px(g, 3, 5, col, 8, 10); px(g, 6, 5, shade(col, -0.35), 2, 6); px(g, 5, 7, shade(col, -0.35), 4, 2);
        return c;
      }
      case "lamp": {
        const h = 26 + v * 4;
        const [c, g] = ctx(14, h);
        px(g, 6, 4, od, 3, h - 4); px(g, 7, 4, "#5a5a7a", 1, h - 4); px(g, 3, 0, od, 9, 5); px(g, 4, 1, L.glow, 7, 3); px(g, 5, 1, "#ffffff", 3, 1);
        return c;
      }
      case "coral": case "kelp": {
        const h = 20 + v * 6;
        const [c, g] = ctx(16, h);
        const col = k === "kelp" ? "#3a9a5a" : ["#ff6a8a", "#ffb43a", "#b45aff"][v % 3];
        for (let s = 0; s < (k === "kelp" ? 2 : 3); s++) { let x = 4 + s * 4; for (let y = 0; y < h - s * 4; y++) { px(g, x - 1, h - 1 - y, od, 3, 1); px(g, x, h - 1 - y, col); if (y % 5 === 4) x += (s + y) % 2 ? 1 : -1; } }
        return c;
      }
      case "blocks": {
        const [c, g] = ctx(22, 24);
        const cols = ["#ff4a4a", "#4a8aff", "#ffd23f", "#4ae07a"];
        const box = (x: number, y: number, s: number, col: string, ch: string) => { px(g, x, y, od, s, s); px(g, x + 1, y + 1, col, s - 2, s - 2); px(g, x + 1, y + 1, shade(col, 0.35), s - 2, 1); px(g, x + s / 2 - 1, y + s / 2 - 2, ch, 2, 4); };
        box(1, 12, 11, cols[v % 4], "#ffffff"); box(10, 13, 10, cols[(v + 1) % 4], "#ffffff"); box(5, 2, 11, cols[(v + 2) % 4], "#ffffff");
        return c;
      }
      case "fern": {
        const [c, g] = ctx(22, 16);
        const col = shade(L.grass[1], -0.15);
        for (const [dx, dy] of [[-1, -0.6], [1, -0.6], [-1, -1.1], [1, -1.1], [0, -1.4]] as const) for (let i = 0; i < 9; i++) px(g, 11 + dx * i, 15 + dy * i + (i * i) / 14, col, 1, 2);
        return c;
      }
      case "pillar": {
        const h = 24 + v * 6;
        const [c, g] = ctx(14, h);
        const col = L.rock[0], hi = L.rock[2], dk = L.rock[1];
        px(g, 2, 0, od, 10, h); px(g, 3, 1, col, 8, h - 1); px(g, 4, 1, hi, 1, h - 1); px(g, 9, 1, dk, 1, h - 1); px(g, 1, 0, od, 12, 3); px(g, 2, 1, hi, 10, 1);
        if (v % 2) { px(g, 1, h * 0.4, od, 3, 3); }
        return c;
      }
      case "flower": {
        const [c, g] = ctx(12, 16);
        const col = ["#ff6a8a", "#ffd23f", "#b48aff", "#ffffff"][v % 4];
        px(g, 6, 6, "#3a8a3a", 1, 10); px(g, 3, 11, "#4ab04a", 3, 1);
        for (let a = 0; a < 5; a++) blit(g, disc(1.8, col), 6 + Math.cos(a * 1.26) * 2.6 - 1.8, 5 + Math.sin(a * 1.26) * 2.6 - 1.8);
        blit(g, disc(1.4, "#ffe04a"), 4.6, 3.6);
        return c;
      }
      case "bush": {
        const [c, g] = ctx(22, 12);
        const col = L.id === "autumn" ? "#e07a2a" : L.id === "candy" ? "#ff9ac8" : shade(L.grass[1], -0.1);
        for (const [x, r] of [[6, 5], [11, 6.5], [16, 5]] as const) blit(g, disc(r + 1, od), x - r - 1, 12 - r - 1);
        for (const [x, r] of [[6, 5], [11, 6.5], [16, 5]] as const) { blit(g, disc(r, col), x - r, 12 - r); px(g, x - 2, 12 - r + 1, shade(col, 0.35), 2, 1); }
        return c;
      }
      case "bones": {
        const [c, g] = ctx(22, 12);
        for (let i = 0; i < 4; i++) { px(g, 3 + i * 4, 2 + i, od, 3, 10 - i); px(g, 4 + i * 4, 3 + i, "#f0e8d0", 1, 9 - i); }
        px(g, 2, 10, od, 18, 2); px(g, 3, 10, "#f0e8d0", 16, 1);
        return c;
      }
    }
    void near;
    return ctx(1, 1)[0];
  });
}
