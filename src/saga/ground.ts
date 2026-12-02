// Pixel Snake Saga — the ground. The world is painted in 128 px chunks, pixel by pixel, once (and cached): the land's
// tiled floor with soft noise and dithering, little decorations stamped in, a shore band at the arena's edge and the
// land's border scenery beyond it (lake, sea, lava, neon void, clouds far below, deep space …).
import { LANDS, type Deco, type Edge, type Land, type Tile } from "./lands";
import { canvas, mix, rgb, rimSprite, shade, type Px } from "./pixel";
import { Rng, hash } from "./rng";

export const CHUNK = 128;

// ---------------------------------------------------------------- value noise
function lattice(ix: number, iy: number, seed: number) { return (hash(ix, iy, seed) & 0xffff) / 0xffff; }
function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, seed), b = lattice(ix + 1, iy, seed), c = lattice(ix, iy + 1, seed), d = lattice(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (x: number, y: number, seed: number) => noise(x, y, seed) * 0.65 + noise(x * 2.3, y * 2.3, seed + 7) * 0.35;
/** 4×4 ordered dither threshold */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

export interface GroundSpec { land: Land; land2: Land; arena: number; seed: number }

interface Pal { g: number[][]; e: number[][]; deco: number[][]; shoreIn: number[]; shoreOut: number[] }
function palette(s: GroundSpec): Pal {
  const L = s.land, B = s.land2, blend = L !== B;
  const g = L.ground.map((c, i) => rgb(blend && i % 2 ? mix(c, B.ground[i], 0.45) : c));
  return {
    g, e: L.edgeColors.map((c) => rgb(c)),
    deco: (blend ? [...L.decoColors.slice(0, 2), ...B.decoColors.slice(0, 2)] : L.decoColors).map((c) => rgb(c)),
    shoreIn: rgb(shade(L.ground[2], -0.25)), shoreOut: rgb(shoreColor(L.edge, L)),
  };
}
function shoreColor(e: Edge, L: Land): string {
  switch (e) {
    case "water": case "sea": return "#f3e2b0";
    case "lava": return "#2a1416";
    case "ice": return "#ffffff";
    case "candy": return "#fff0f6";
    case "clouds": return shade(L.ground[2], -0.45);
    case "space": case "void": case "neon": return shade(L.ground[2], -0.5);
    case "pit": return shade(L.ground[2], -0.4);
    case "dunes": return shade(L.ground[0], -0.2);
    default: return shade(L.ground[2], -0.35);
  }
}

/** paint one chunk (cx, cy are chunk indices; the arena centre is at 0,0) */
export function paintChunk(spec: GroundSpec, cx: number, cy: number): Px {
  const g = chunkJob(spec, cx, cy);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
/** a chunk painted a few rows at a time (so a new chunk never costs one long frame) */
export function* chunkJob(spec: GroundSpec, cx: number, cy: number): Generator<void, Px, void> {
  const c = canvas(CHUNK, CHUNK), ctx = c.getContext("2d")!;
  const img = ctx.createImageData(CHUNK, CHUNK), d = img.data;
  const P = palette(spec), L = spec.land, R = spec.arena, seed = spec.seed;
  const x0 = cx * CHUNK, y0 = cy * CHUNK;
  // the soft noise fields on a 4 px grid, blended in between
  const G = CHUNK / 4 + 1, nA = new Float32Array(G * G), nB = new Float32Array(G * G), nE = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const wx = x0 + i * 4, wy = y0 + j * 4;
    nA[j * G + i] = fbm(wx / 46, wy / 46, seed); nB[j * G + i] = fbm(wx / 17 + 9, wy / 17 - 4, seed + 3); nE[j * G + i] = fbm(wx / 30, wy / 30, seed + 11);
  }
  const bl = (a: Float32Array, x: number, y: number) => {
    const i = x >> 2, j = y >> 2, fx = (x & 3) / 4, fy = (y & 3) / 4, k = j * G + i;
    const top = a[k] + (a[k + 1] - a[k]) * fx, bot = a[k + G] + (a[k + G + 1] - a[k + G]) * fx;
    return top + (bot - top) * fy;
  };
  for (let y = 0; y < CHUNK; y++) for (let x = 0; x < CHUNK; x++) {
    const wx = x0 + x, wy = y0 + y, dist = Math.hypot(wx, wy);
    let col: number[];
    if (dist < R - 6) col = floorPixel(L.tile, wx, wy, seed, P, R - dist, bl(nA, x, y), bl(nB, x, y));
    else if (dist < R + 2) col = (dist < R - 2) ? P.shoreIn : P.shoreOut;
    else col = edgePixel(L.edge, wx, wy, dist - R, seed, P, bl(nE, x, y));
    const i = (y * CHUNK + x) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    if (x === CHUNK - 1 && (y & 15) === 15) yield;
  }
  ctx.putImageData(img, 0, 0);
  yield;
  // decorations, stamped on the floor (deterministic per chunk)
  const r = new Rng(hash(cx, cy, seed, 31));
  const n = 7 + r.int(0, 6);
  const decos = spec.land === spec.land2 ? L.deco : [...L.deco.slice(0, 2), ...spec.land2.deco.slice(0, 2)];
  for (let i = 0; i < n; i++) {
    const lx = r.int(3, CHUNK - 4), ly = r.int(3, CHUNK - 4), wx = x0 + lx, wy = y0 + ly;
    if (Math.hypot(wx, wy) > R - 14) continue;
    stamp(ctx, r.pick(decos), lx, ly, r, P);
  }
  // landmarks: a little pond of the land's border element (lake water, lava, goo, ice …) with its shore
  if (r.chance(0.16)) {
    const px = r.int(26, CHUNK - 26), py = r.int(26, CHUNK - 26), pr = 9 + r.int(0, 11);
    if (Math.hypot(x0 + px, y0 + py) < R - pr - 40) {
      const id = ctx.getImageData(0, 0, CHUNK, CHUNK), dd = id.data;
      for (let y = py - pr - 3; y <= py + pr + 3; y++) for (let x = px - pr - 4; x <= px + pr + 4; x++) {
        if (x < 0 || y < 0 || x >= CHUNK || y >= CHUNK) continue;
        const dx = (x - px) / (pr * 1.25), dy = (y - py) / pr, dist = Math.sqrt(dx * dx + dy * dy) * pr + Math.sin(Math.atan2(dy, dx) * 5 + px) * 1.4;
        let col: number[] | null = null;
        if (dist < pr - 1) col = edgePixel(L.edge, x0 + x, y0 + y, 40 + (pr - dist) * 6, seed, P);
        else if (dist < pr + 1.5) col = P.shoreOut;
        else if (dist < pr + 2.6 && ((x + y) & 1)) col = P.g[2];
        if (!col) continue;
        const i = (y * CHUNK + x) * 4; dd[i] = col[0]; dd[i + 1] = col[1]; dd[i + 2] = col[2];
      }
      ctx.putImageData(id, 0, 0);
    }
  }
  if (r.chance(0.24)) {
    // a little grove of the land's rim props (trees, mushrooms, cacti, coral, crystals …), baked into the ground
    const L2 = spec.land2 !== spec.land && r.chance(0.5) ? spec.land2 : L;
    const cnt = 1 + r.int(0, 2), gx = r.int(20, CHUNK - 20), gy = r.int(30, CHUNK - 8);
    for (let k = 0; k < cnt; k++) {
      const x = gx + (k - 1) * 13 + r.int(-3, 3), y = gy + r.int(-6, 6);
      if (Math.hypot(x0 + x, y0 + y) > R - 60) continue;
      const sp = rimSprite(L2.rim, L2.rimColors, r.int(0, 2));
      ctx.fillStyle = "rgba(0,0,0,0.22)"; ctx.fillRect(x - 8, y - 1, 16, 3);
      ctx.drawImage(sp, Math.round(x - 12), Math.round(y - 28));
    }
  }
  // a patch now and then: a flower bed, a moss patch, a ring of pebbles — clusters read as places, not noise
  const patches = r.chance(0.55) ? 1 + (r.chance(0.3) ? 1 : 0) : 0;
  for (let k = 0; k < patches; k++) {
    const px = r.int(18, CHUNK - 18), py = r.int(18, CHUNK - 18);
    if (Math.hypot(x0 + px, y0 + py) > R - 34) continue;
    const kind = r.pick(decos), rr = 6 + r.int(0, 8), cnt = 10 + r.int(0, 14);
    // a darker earthy bed under it
    for (let j = 0; j < rr * rr * 1.4; j++) {
      const a = r.next() * Math.PI * 2, d = Math.sqrt(r.next()) * rr;
      const x = Math.round(px + Math.cos(a) * d), y = Math.round(py + Math.sin(a) * d * 0.7);
      if (((x + y) & 1) === 0) { const c = P.g[2]; ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x, y, 1, 1); }
    }
    for (let j = 0; j < cnt; j++) {
      const a = r.next() * Math.PI * 2, d = Math.sqrt(r.next()) * rr;
      stamp(ctx, kind, Math.round(px + Math.cos(a) * d), Math.round(py + Math.sin(a) * d * 0.7), r, P);
    }
  }
  return c;
}

function floorPixel(t: Tile, x: number, y: number, seed: number, P: Pal, inner: number, nIn?: number, mIn?: number): number[] {
  const n = nIn ?? fbm(x / 46, y / 46, seed);
  const th = dither(x, y);
  // two-tone organic patches, then a shade / light band by the noise
  let base = n + (th - 0.5) * 0.16 > 0.52 ? P.g[1] : P.g[0];
  const m = mIn ?? fbm(x / 17 + 9, y / 17 - 4, seed + 3);
  if (m + (th - 0.5) * 0.2 > 0.78) base = P.g[3];
  else if (m + (th - 0.5) * 0.2 < 0.2) base = P.g[2];
  switch (t) {
    case "checker": if (((Math.floor(x / 16) + Math.floor(y / 16)) & 1) === 0) base = P.g[1]; else base = P.g[0]; if (m > 0.8 && th > 0.5) base = P.g[3]; break;
    case "grid": if (((x % 32) + 32) % 32 === 0 || ((y % 32) + 32) % 32 === 0) base = P.deco[0]; else if (((x % 32) + 32) % 32 === 1 || ((y % 32) + 32) % 32 === 1) base = P.g[3]; break;
    case "plates": { const px = ((x % 32) + 32) % 32, py = ((y % 32) + 32) % 32; if (px === 0 || py === 0) base = P.g[2]; else if (px === 1 || py === 1) base = P.g[3]; else if ((px === 4 || px === 28) && (py === 4 || py === 28)) base = P.g[3]; break; }
    case "bricks": { const row = Math.floor(y / 12), off = row & 1 ? 12 : 0, bx = (((x + off) % 24) + 24) % 24, by = ((y % 12) + 12) % 12; if (bx === 0 || by === 0) base = P.g[2]; else if (by === 1) base = P.g[3]; break; }
    case "hexes": { const hx = x / 20, hy = y / 17.3; const qx = hx - Math.floor(hx), qy = hy - Math.floor(hy); if (qx < 0.06 || qy < 0.07 || Math.abs(qx + qy - 1) < 0.05) base = P.g[2]; break; }
    case "scales": { const row = Math.floor(y / 10), off = row & 1 ? 10 : 0, sx = (((x + off) % 20) + 20) % 20 - 10, sy = ((y % 10) + 10) % 10; if (Math.abs(Math.hypot(sx, sy - 10) - 10) < 0.9) base = P.g[2]; else if (Math.abs(Math.hypot(sx, sy - 10) - 8.6) < 0.6) base = P.g[3]; break; }
    case "waves": { const w = Math.sin(x / 9 + Math.sin(y / 23) * 2.2) + Math.sin(y / 5.5); if (w > 1.55) base = P.g[3]; else if (w < -1.6) base = P.g[2]; break; }
    default: break;
  }
  // a soft darker ring just inside the shore
  if (inner < 16 && th > inner / 16) return mixN(base, P.g[2], 0.5);
  return base;
}
const mixN = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function edgePixel(e: Edge, x: number, y: number, out: number, seed: number, P: Pal, nIn?: number): number[] {
  const [a, b, c] = P.e, th = dither(x, y), n = nIn ?? fbm(x / 30, y / 30, seed + 11);
  switch (e) {
    case "water": case "sea": {
      if (out < 7) return out < 3 + th * 3 ? c : b;
      const deep = Math.min(1, out / (e === "sea" ? 90 : 140));
      let col = deep + (th - 0.5) * 0.25 > 0.45 ? a : b;
      const w = Math.sin(x / 13 + n * 6) + Math.sin(y / 9 - n * 4);
      if (w > 1.72) col = mixN(col, c, 0.55);
      return col;
    }
    case "toxic": { let col = n + (th - 0.5) * 0.2 > 0.5 ? b : a; if (out < 5) col = c; if (fbm(x / 7, y / 7, seed + 5) > 0.83 && th > 0.4) col = c; return col; }
    case "dunes": { const w = Math.sin(x / 22 + n * 4) * 0.5 + 0.5; return w + (th - 0.5) * 0.3 > 0.62 ? c : w > 0.3 ? b : a; }
    case "ice": { if (out < 6) return c; let col = n + (th - 0.5) * 0.2 > 0.5 ? b : a; if (Math.abs(Math.sin(x / 31 + y / 47) * Math.cos(y / 29 - x / 53)) < 0.025) col = c; return col; }
    case "lava": {
      if (out < 4) return [42, 20, 22];
      const v = fbm(x / 18, y / 18, seed + 21) + Math.sin(x / 11 + y / 17) * 0.08;
      return v + (th - 0.5) * 0.18 > 0.66 ? c : v > 0.42 ? b : a;
    }
    case "neon": {
      const gx = ((x % 40) + 40) % 40, gy = ((y % 40) + 40) % 40;
      const fade = Math.max(0, 1 - out / 220);
      if ((gx === 0 || gy === 0) && th < fade) return c;
      return n > 0.55 && th > 0.6 ? b : a;
    }
    case "candy": { const w = Math.sin(x / 16 + Math.sin(y / 14) * 1.5); let col = w + (th - 0.5) * 0.3 > 0.45 ? b : a; if (out < 5) col = c; if (w > 0.94 && th > 0.5) col = shade3(c, 0.2); return col; }
    case "fog": { const v = n + fbm(x / 11, y / 11, seed + 9) * 0.3; return v + (th - 0.5) * 0.3 > 0.8 ? c : v > 0.55 ? b : a; }
    case "void": { if (lattice(x, y, seed + 1) > 0.9975) return c; return out < 30 && th < 1 - out / 30 ? b : a; }
    case "pit": { const fall = Math.min(1, out / 60); if (out < 3) return c; return th > fall ? b : a; }
    case "clouds": {
      const v = fbm(x / 34, y / 34, seed + 17) + fbm(x / 9, y / 9, seed + 19) * 0.18;
      if (out < 4) return shade3(P.g[2], -0.45);
      if (out < 10) return th > (out - 4) / 6 ? shade3(P.g[2], -0.6) : a;
      return v + (th - 0.5) * 0.15 > 0.66 ? c : v > 0.5 ? b : a;
    }
    case "space": {
      if (lattice(x, y, seed + 2) > 0.996) return c;
      const neb = fbm(x / 70, y / 70, seed + 23);
      if (neb + (th - 0.5) * 0.12 > 0.68) return [72, 40, 120];
      if (neb + (th - 0.5) * 0.12 > 0.6) return b;
      return a;
    }
  }
}
const shade3 = (c: number[], k: number) => { const h = "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""); return rgb(shade(h, k)) as unknown as number[]; };

function stamp(ctx: CanvasRenderingContext2D, k: Deco, x: number, y: number, r: Rng, P: Pal) {
  const col = (i: number) => { const c = P.deco[i % P.deco.length]; return `rgb(${c[0]},${c[1]},${c[2]})`; };
  const dot = (dx: number, dy: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x + dx, y + dy, 1, 1); };
  const dk = `rgb(${P.g[2][0]},${P.g[2][1]},${P.g[2][2]})`, lt = `rgb(${P.g[3][0]},${P.g[3][1]},${P.g[3][2]})`;
  switch (k) {
    case "grass": { const g = `rgb(${P.g[3][0]},${P.g[3][1]},${P.g[3][2]})`; dot(0, 0, g); dot(0, -1, g); dot(-1, -1, dk); dot(2, 0, g); dot(2, -1, g); dot(1, -2, g); dot(-2, 0, dk); break; }
    case "flower": { const c = col(r.int(0, 3)); dot(0, -1, c); dot(-1, 0, c); dot(1, 0, c); dot(0, 1, c); dot(0, 0, "#ffe25c"); dot(0, 2, dk); break; }
    case "pebble": dot(0, 0, lt); dot(1, 0, lt); dot(0, 1, dk); dot(1, 1, dk); dot(2, 1, dk); break;
    case "shell": { const c = col(0); dot(0, 0, c); dot(1, 0, c); dot(2, 0, c); dot(0, -1, c); dot(1, -1, "#ffffff"); dot(1, 1, dk); break; }
    case "star": { const c = col(1); dot(0, -1, c); dot(-1, 0, c); dot(0, 0, c); dot(1, 0, c); dot(-1, 1, c); dot(1, 1, c); break; }
    case "crack": { const c = col(0); let cx = 0, cy = 0; for (let i = 0; i < 7; i++) { dot(cx, cy, i % 3 ? dk : c); cx += r.int(-1, 1) || 1; cy += 1; } break; }
    case "ember": dot(0, 0, col(1)); dot(1, 0, col(0)); dot(0, 1, col(0)); break;
    case "rune": { const c = col(1); dot(0, 0, c); dot(0, 1, c); dot(0, 2, c); dot(1, 0, c); dot(-1, 2, c); dot(1, 2, c); break; }
    case "gear": { const c = col(0); for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) dot(dx, dy, c); dot(0, 0, dk); break; }
    case "bolt": { const c = col(1); dot(1, -2, c); dot(0, -1, c); dot(1, -1, c); dot(0, 0, c); dot(-1, 1, c); dot(0, 1, c); break; }
    case "sprinkle": { const c = col(r.int(0, 3)); if (r.chance(0.5)) { dot(0, 0, c); dot(1, 0, c); dot(2, 0, c); } else { dot(0, 0, c); dot(1, 1, c); dot(2, 2, c); } break; }
    case "bone": { const c = col(1); dot(-1, -1, c); dot(-1, 1, c); dot(0, 0, c); dot(1, 0, c); dot(2, 0, c); dot(3, -1, c); dot(3, 1, c); break; }
    case "crystal": { const c = col(0); dot(0, -2, "#ffffff"); dot(0, -1, c); dot(-1, 0, c); dot(0, 0, c); dot(1, 0, c); dot(0, 1, shadeCss(c)); break; }
    case "leaf": { const c = col(0); dot(0, 0, c); dot(1, 0, c); dot(1, -1, c); dot(2, -1, c); dot(0, 1, dk); break; }
    case "petal": { const c = col(r.int(0, 2)); dot(0, 0, c); dot(1, 0, c); dot(1, 1, c); break; }
    case "snow": { dot(0, 0, "#ffffff"); dot(1, 0, "#ffffff"); dot(0, 1, lt); if (r.chance(0.4)) dot(-1, -1, "#cfe8ff"); break; }
    case "moss": { const c = col(0); for (let i = 0; i < 6; i++) dot(r.int(-2, 2), r.int(-1, 1), i % 2 ? c : dk); break; }
    case "spot": { const c = col(1); dot(0, 0, c); dot(1, 0, c); dot(0, 1, c); dot(1, 1, c); dot(0, -1, lt); break; }
    case "glow": { const c = col(r.int(0, 2)); dot(0, 0, c); dot(-1, 0, dk); dot(1, 0, dk); break; }
  }
}
const shadeCss = (c: string) => c.replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, r, g, b) => `rgb(${Math.round(+r * 0.7)},${Math.round(+g * 0.7)},${Math.round(+b * 0.75)})`);

/** the whole arena at 1/8 scale (no decorations): the stage flyover and a stand-in for chunks not painted yet */
export function paintOverview(spec: GroundSpec): { c: Px; x0: number; size: number; scale: number } {
  const ext = spec.arena + 360, scale = Math.max(3, Math.ceil((ext * 2) / 560)), size = Math.ceil((ext * 2) / scale);
  const c = canvas(size, size), ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size), d = img.data;
  const P = palette(spec), L = spec.land, R = spec.arena, seed = spec.seed;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const wx = -ext + x * scale + scale / 2, wy = -ext + y * scale + scale / 2, dist = Math.hypot(wx, wy);
    const col = dist < R - 6 ? floorPixel(L.tile === "grid" || L.tile === "plates" || L.tile === "bricks" ? "noise" : L.tile, wx, wy, seed, P, R - dist) : dist < R + 4 ? P.shoreOut : edgePixel(L.edge, wx, wy, dist - R, seed, P);
    const i = (y * size + x) * 4;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { c, x0: -ext, size, scale };
}

/** chunks paint on demand (a few per frame), oldest dropped when too many are kept */
export class Ground {
  readonly spec: GroundSpec;
  private chunks = new Map<number, Px>();
  private order: number[] = [];
  private wanted: number[] = [];
  private readonly max: number;
  readonly overview: ReturnType<typeof paintOverview>;
  constructor(spec: GroundSpec, max = 90) { this.spec = spec; this.max = max; this.overview = paintOverview(spec); }
  private key(cx: number, cy: number) { return (cx + 512) * 1024 + (cy + 512); }
  get(cx: number, cy: number): Px | null {
    const k = this.key(cx, cy), c = this.chunks.get(k);
    if (c) return c;
    if (!this.wanted.includes(k)) this.wanted.push(k);
    return null;
  }
  /** paint up to `budget` waiting chunks (ms) */
  private job: { k: number; g: Generator<void, Px, void> } | null = null;
  work(budgetMs: number) {
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
      if (!this.job) {
        let k = -1;
        while (this.wanted.length) { const q = this.wanted.shift()!; if (!this.chunks.has(q)) { k = q; break; } }
        if (k < 0) return;
        this.job = { k, g: chunkJob(this.spec, Math.floor(k / 1024) - 512, (k % 1024) - 512) };
      }
      const r = this.job.g.next();
      if (r.done) {
        this.chunks.set(this.job.k, r.value);
        this.order.push(this.job.k);
        this.job = null;
        while (this.order.length > this.max) { const old = this.order.shift()!; this.chunks.delete(old); }
      }
    }
  }
  /** paint every chunk in a rectangle now (stage start) */
  prefill(x0: number, y0: number, x1: number, y1: number) {
    for (let cy = Math.floor(y0 / CHUNK); cy <= Math.floor(y1 / CHUNK); cy++) for (let cx = Math.floor(x0 / CHUNK); cx <= Math.floor(x1 / CHUNK); cx++) {
      const k = this.key(cx, cy);
      if (!this.chunks.has(k)) { this.chunks.set(k, paintChunk(this.spec, cx, cy)); this.order.push(k); }
    }
  }
  get pending() { return this.wanted.length; }
}

export const landPair = (a: number, b: number) => ({ land: LANDS[a], land2: LANDS[b] });
