// Sugarfall — every piece on the board, painted pixel by pixel when the game loads. Six candies with six shapes as well
// as six colours (so they read without colour too): a strawberry heart, an orange gummy square, a lemon star, a mint
// gumdrop, a blueberry drop and a grape gem — each shaded from a light top-left to a deep bottom-right, with a glossy
// highlight, a sugar sparkle, a rim light and a dark outline. Then the specials (rockets striped along their line,
// bombs in a twisted wrapper, winged pixies, the rainbow prism), the cherry treat, and the obstacles: jelly (two
// shades), frosting with one to three layers of icing and cracks, toffee crates, chocolate squares and licorice locks.
import { Pix, C, atlas, blend, type Frame } from "./pix";
import { NORMAL, ROCKET_H, ROCKET_V, BOMB, PIXIE } from "./board";
import { shade, mix } from "./util";

export const CELL = 24;
export const CS = 22; // candy sprite size
export const CANDY = ["#ff3b5c", "#ff8a1f", "#ffd21f", "#2fd27a", "#2f9bff", "#a04bff"];
export const CANDY_LIGHT = CANDY.map((c) => shade(c, 0.55));

type ShapeFn = (p: Pix, s: number, c: number) => void;
const S2 = CS / 2;
const SHAPES: ShapeFn[] = [
  // strawberry heart
  (p, s, c) => {
    const k = s / CS, o = (CS - s) / 2;
    p.disc(o + 6.6 * k, o + 8 * k, 5.6 * k, c); p.disc(o + 15.4 * k, o + 8 * k, 5.6 * k, c);
    p.poly([o + 1.4 * k, o + 9.6 * k, o + 20.6 * k, o + 9.6 * k, o + 11 * k, o + 20.5 * k], c);
  },
  // orange gummy square
  (p, s, c) => { const o = Math.round((CS - s) / 2) + 1; p.rrect(o, o, s - 2, s - 2, Math.max(3, Math.round(s * 0.22)), c); },
  // lemon star
  (p, s, c) => p.star(S2, S2 + 0.8, s * 0.24, s * 0.52, 5, -Math.PI / 2, c),
  // mint gumdrop
  (p, s, c) => {
    const k = s / CS, o = (CS - s) / 2;
    p.ell(S2, o + 13 * k, 9.6 * k, 7.6 * k, c);
    p.poly([o + 1.6 * k, o + 14 * k, S2, o + 1.2 * k, o + 20.4 * k, o + 14 * k], c);
    p.rect(o + 2.4 * k, o + 13 * k, 17.2 * k, 6.5 * k, c);
  },
  // blueberry drop
  (p, s, c) => {
    const k = s / CS, o = (CS - s) / 2;
    p.disc(S2, o + 13 * k, 8.4 * k, c);
    p.poly([o + 3.2 * k, o + 11.5 * k, S2, o + 0.6 * k, o + 18.8 * k, o + 11.5 * k], c);
  },
  // grape gem
  (p, s, c) => {
    const k = s / CS, o = (CS - s) / 2;
    p.poly([S2, o + 0.5 * k, o + 21.5 * k, S2, S2, o + 21.5 * k, o + 0.5 * k, S2], c);
  },
];

/** shade a flat shape: light from the top-left, deep at the bottom-right, a highlight and sparkles */
function finish(p: Pix, hex: string, opts: { gloss?: boolean; dark?: string } = {}) {
  const w = p.w, h = p.h;
  const base = hex, lite = shade(hex, 0.38), deep = shade(hex, -0.32), deeper = shade(hex, -0.5);
  const cl = C(lite), cb = C(base), cd = C(deep), cdd = C(deeper);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p.has(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!p.has(x, y)) continue;
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
    const l = -nx * 0.55 - ny * 0.8; // light from top-left
    // distance to the edge, for a soft inner shade
    let e = 0; for (let k = 1; k <= 3; k++) if (p.has(x + k, y + k)) e++;
    let c = cb;
    if (l > 0.5) c = cl; else if (l > 0.05) c = blend(cb, cl, 0.45);
    else if (l < -0.75) c = cdd; else if (l < -0.3) c = cd;
    if (e < 2 && l < 0) c = blend(c, cdd, 0.5);
    p.data[y * w + x] = c;
  }
  if (opts.gloss !== false) {
    // glossy highlight: a short white arc near the top-left
    const hx = cx - rx * 0.42, hy = cy - ry * 0.48;
    const wh = C("#ffffff");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!p.has(x, y)) continue;
      const dx = (x + 0.5 - hx) / (rx * 0.42), dy = (y + 0.5 - hy) / (ry * 0.24);
      const dd = dx * dx + dy * dy;
      if (dd < 1) p.data[y * w + x] = dd < 0.45 ? wh : blend(p.data[y * w + x], wh, 0.55);
    }
    p.set(Math.round(cx + rx * 0.45), Math.round(cy + ry * 0.38), blend(cb, C("#ffffff"), 0.75));
  }
  p.rim(C("#ffffff"), 0.35);
  p.outline(C(opts.dark ?? mix(deeper, "#1a0a1e", 0.55)));
}

function candy(col: number, size = CS): Pix {
  const p = new Pix(CS, CS);
  SHAPES[col](p, size, C(CANDY[col]));
  finish(p, CANDY[col]);
  return p;
}

/** white stripes across a candy (rockets) and two arrow tips */
function rocket(col: number, horizontal: boolean): Pix {
  const p = candy(col);
  const wh = C("#ffffff"), cr = C(shade(CANDY[col], -0.45));
  for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) {
    const c = p.data[y * CS + x];
    if (!(c >>> 24) || c === C(mix(shade(CANDY[col], -0.5), "#1a0a1e", 0.55))) continue;
    const t = horizontal ? y : x;
    if (t % 6 === 2 || t % 6 === 3) p.data[y * CS + x] = blend(c, wh, 0.82);
  }
  // arrow tips
  if (horizontal) { p.poly([0, S2, 3.5, S2 - 3.5, 3.5, S2 + 3.5], cr); p.poly([CS, S2, CS - 3.5, S2 - 3.5, CS - 3.5, S2 + 3.5], cr); }
  else { p.poly([S2, 0, S2 - 3.5, 3.5, S2 + 3.5, 3.5], cr); p.poly([S2, CS, S2 - 3.5, CS - 3.5, S2 + 3.5, CS - 3.5], cr); }
  return p;
}

/** the candy inside a twisted wrapper with two bows */
function bomb(col: number): Pix {
  const p = new Pix(CS, CS);
  const c = C(CANDY[col]), lt = C(shade(CANDY[col], 0.5));
  // bows
  p.poly([1, 5, 7, 9, 7, 13, 1, 17], lt); p.poly([CS - 1, 5, CS - 7, 9, CS - 7, 13, CS - 1, 17], lt);
  p.disc(S2, S2, 7.6, c);
  finish(p, CANDY[col]);
  // the wrapper's twist lines and a sparkle cross
  const wh = C("#ffffff"), dk = C(shade(CANDY[col], -0.45));
  p.set(3, 9, dk); p.set(3, 13, dk); p.set(CS - 4, 9, dk); p.set(CS - 4, 13, dk);
  for (let k = -2; k <= 2; k++) { p.set(S2 + k, S2 + 4, blend(c, wh, 0.7)); }
  p.set(S2 - 3, S2 - 4, wh); p.set(S2 - 2, S2 - 3, wh);
  return p;
}

/** a small candy with white wings */
function pixie(col: number): Pix {
  const p = new Pix(CS, CS);
  const wing = C("#f4fbff"), wingD = C("#bcd8ff");
  p.ell(4.5, 7.5, 4.2, 3.2, wing); p.ell(CS - 4.5, 7.5, 4.2, 3.2, wing);
  p.ell(5.5, 11.5, 3.2, 2.2, wingD); p.ell(CS - 5.5, 11.5, 3.2, 2.2, wingD);
  const body = new Pix(CS, CS);
  SHAPES[col](body, 15, C(CANDY[col]));
  finish(body, CANDY[col]);
  p.paste(body, 0, 1);
  p.outline(C("#20142e"));
  return p;
}

/** the rainbow prism: a faceted orb with every flavour in it */
function prism(): Pix {
  const p = new Pix(CS, CS);
  p.disc(S2, S2, 9.6, C("#ffffff"));
  for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) {
    if (!p.has(x, y)) continue;
    const a = Math.atan2(y + 0.5 - S2, x + 0.5 - S2), seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 6 + 0.5) % 6;
    const r = Math.hypot(x + 0.5 - S2, y + 0.5 - S2);
    p.data[y * CS + x] = C(r < 3.2 ? "#ffffff" : r < 6 ? shade(CANDY[seg], 0.35) : CANDY[seg]);
  }
  p.disc(S2 - 3, S2 - 3.5, 2.2, C("#ffffff"));
  p.rim(C("#ffffff"), 0.4);
  p.outline(C("#1a0a2a"));
  return p;
}

/** a pair of cherries on a stem (the treat) */
function cherry(): Pix {
  const p = new Pix(CS, CS);
  const stem = C("#3a8a3a"), leaf = C("#5fd06a");
  p.seg(7, 13, 12, 3, 0.8, stem); p.seg(16, 13, 12, 3, 0.8, stem);
  p.ell(15, 4, 3.6, 1.8, leaf);
  const b = new Pix(CS, CS);
  b.disc(7, 15, 5.6, C("#e8203c")); b.disc(16, 15.5, 5.6, C("#e8203c"));
  finish(b, "#e8203c");
  p.paste(b, 0, 0);
  p.outline(C("#2a0810"));
  return p;
}

function jellyTile(layers: number): Pix {
  const p = new Pix(CELL, CELL);
  const base = layers > 1 ? "#d63a9c" : "#ff7ac8";
  p.rrect(1, 1, CELL - 2, CELL - 2, 5, C(base, 200));
  const lt = C(shade(base, 0.5), 220);
  for (let x = 4; x < CELL - 6; x++) p.set(x, 3, lt);
  p.set(3, 4, lt); p.set(3, 5, lt);
  for (let k = 0; k < 4; k++) p.set(6 + k * 4, CELL - 4, C(shade(base, -0.25), 220));
  return p;
}

function frostTile(hp: number): Pix {
  const p = new Pix(CELL, CELL);
  const body = hp >= 3 ? "#78b4f0" : hp === 2 ? "#a4d0fa" : "#cfe8ff";
  const lite = C(shade(body, 0.45)), deep = C(shade(body, -0.25)), wh = C("#ffffff");
  p.rrect(0, 1, CELL, CELL - 1, 4, C(body));
  // a diagonal shine, icing on top with drips, and crystals
  for (let y = 2; y < CELL - 1; y++) for (let x = 0; x < CELL; x++) { const d = x + y; if (p.has(x, y) && (d === 12 || d === 13 || d === 18)) p.set(x, y, lite); }
  for (let x = 1; x < CELL - 1; x++) { p.set(x, 1, wh); p.set(x, 2, wh); p.set(x, 3, wh); if ((x * 5) % 7 < 2) { p.set(x, 4, wh); p.set(x, 5, wh); if ((x * 3) % 5 === 0) p.set(x, 6, wh); } }
  for (let l = 1; l < hp; l++) for (let x = 2; x < CELL - 2; x++) if ((x + l * 2) % 4) p.set(x, 9 + l * 5, deep);
  for (let k = 0; k < 6; k++) { const x = 3 + ((k * 7) % 17), y = 9 + ((k * 5) % 11); p.set(x, y, wh); p.set(x + 1, y, lite); p.set(x, y + 1, lite); }
  for (let x = 1; x < CELL - 1; x++) p.set(x, CELL - 1, deep);
  p.outline(C("#2a4a7a"));
  return p;
}
function crateTile(hp: number): Pix {
  const p = new Pix(CELL, CELL);
  const wood = hp >= 2 ? "#a8642a" : "#c88a48", dk = C(shade(wood, -0.35)), lt = C(shade(wood, 0.3));
  p.rrect(0, 0, CELL, CELL, 3, C(wood));
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) if (y === 7 || y === 15) p.set(x, y, dk);
  for (let x = 1; x < CELL - 1; x++) p.set(x, 1, lt);
  // nuts and caramel glints
  const nut = C("#f4d9a0");
  [[5, 4], [16, 11], [9, 19], [19, 3], [3, 12]].forEach(([x, y]) => { p.set(x, y, nut); p.set(x + 1, y, nut); });
  if (hp >= 2) { p.seg(3, 3, CELL - 4, CELL - 4, 0.9, dk); p.seg(CELL - 4, 3, 3, CELL - 4, 0.9, dk); }
  p.outline(C("#3a1a08"));
  return p;
}
function chocoTile(): Pix {
  const p = new Pix(CELL, CELL);
  const base = "#6a3a1e", dk = C("#3e200e"), lt = C("#9a5a30"), gl = C("#c88a5a");
  p.rrect(0, 0, CELL, CELL, 3, C(base));
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    if (x === 11 || x === 12 || y === 11 || y === 12) p.set(x, y, dk);
    else if (x % 12 === 1 || y % 12 === 1) p.set(x, y, lt);
  }
  p.set(3, 3, gl); p.set(4, 3, gl); p.set(15, 3, gl); p.set(16, 3, gl); p.set(3, 15, gl); p.set(15, 15, gl);
  p.outline(C("#2a1206"));
  return p;
}
function lockTile(): Pix {
  const p = new Pix(CELL, CELL);
  const red = C("#ff2a4a"), blk = C("#2a1420"), hl = C("#ff9aa8");
  p.seg(1, 5, CELL - 2, CELL - 6, 1.8, blk); p.seg(1, CELL - 6, CELL - 2, 5, 1.8, red);
  for (let k = 0; k < CELL; k += 4) { p.set(k + 1, 5 + Math.round((k / (CELL - 3)) * (CELL - 11)), hl); }
  p.disc(S2 + 1, S2 + 1, 3.2, C("#5a2a3a"));
  p.disc(S2 + 1, S2 + 1, 1.6, C("#ff9aa8"));
  p.outline(C("#140008"));
  return p;
}

export interface CandyArt {
  img: HTMLCanvasElement; frames: Frame[];
  /** frame index for a piece: kind and colour */
  piece(kind: number, col: number): number;
  jelly: [number, number]; frost: [number, number, number]; crate: [number, number]; choco: number; lock: number; treat: number; prism: number;
  /** white silhouettes of every candy (spawn flashes) */
  white: number[];
}

export function buildCandies(): CandyArt {
  const list: Pix[] = [];
  const idx: Record<string, number> = {};
  const put = (k: string, p: Pix) => { idx[k] = list.length; list.push(p); };
  for (let c = 0; c < 6; c++) {
    put(`n${c}`, candy(c));
    put(`h${c}`, rocket(c, true));
    put(`v${c}`, rocket(c, false));
    put(`b${c}`, bomb(c));
    put(`p${c}`, pixie(c));
    const wcp = candy(c); wcp.flat(C("#ffffff")); put(`w${c}`, wcp);
  }
  put("prism", prism()); put("treat", cherry());
  put("j1", jellyTile(1)); put("j2", jellyTile(2));
  put("f1", frostTile(1)); put("f2", frostTile(2)); put("f3", frostTile(3));
  put("c1", crateTile(1)); put("c2", crateTile(2)); put("choco", chocoTile()); put("lock", lockTile());
  const { img, frames } = atlas(list, 12);
  return {
    img, frames,
    piece(kind, col) {
      const c = col < 0 ? 0 : col;
      if (kind === NORMAL) return idx[`n${c}`];
      if (kind === ROCKET_H) return idx[`h${c}`];
      if (kind === ROCKET_V) return idx[`v${c}`];
      if (kind === BOMB) return idx[`b${c}`];
      if (kind === PIXIE) return idx[`p${c}`];
      if (kind === 6) return idx.prism;
      if (kind === 7) return idx.treat;
      return idx[`n${c}`];
    },
    jelly: [idx.j1, idx.j2], frost: [idx.f1, idx.f2, idx.f3], crate: [idx.c1, idx.c2], choco: idx.choco, lock: idx.lock, treat: idx.treat, prism: idx.prism,
    white: [0, 1, 2, 3, 4, 5].map((c) => idx[`w${c}`]),
  };
}

/** a single candy as a data URL (for the HTML goal chips) */
const urlCache = new Map<string, string>();
export function candyUrl(kind: string, col = 0): string {
  const key = `${kind}${col}`;
  const hit = urlCache.get(key); if (hit) return hit;
  const p = kind === "treat" ? cherry() : kind === "prism" ? prism() : kind === "jelly" ? jellyTile(1) : kind === "frost" ? frostTile(2) : kind === "crate" ? crateTile(2) : kind === "choco" ? chocoTile() : kind === "lock" ? lockTile() : kind === "make" ? rocket(col, true) : candy(col);
  const url = p.toCanvas().toDataURL();
  urlCache.set(key, url);
  return url;
}
