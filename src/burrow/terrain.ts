// Burrow Worms — the earth. The world is a side view: sky on top, then the ground, layer after layer, down to the
// bedrock. What is where lives in a grid of 2×2 px cells (sky, air, soil, rock, lava). Air is everything that has
// been dug: caverns, old tunnels and every tunnel a worm carves while playing. Soil can be dug; rock and the bedrock
// walls can't; lava burns. The picture of the earth is painted in 128 px chunks on demand (a few a frame), each
// pixel from its cell and depth: grass on top, four soil layers with speckles, clods and strata, darker rims round
// every tunnel, rocks in the land's style (stone, bricks, candy stripes, crystal, toy studs), glowing lava, then
// buried things (roots, bones, fossils, gems of rock…). When a worm digs, the cells turn to air at once and the chunk
// gets a stamp (a dark rim, then a hole) the next time it is drawn. A small overview picture stands in when the
// camera pulls far out.
import { Rng, canvas, clamp, disc, h2, hash, mix, rgb, ring, shade, word, type Px } from "./core";
import type { CaveProp, Deco, Land } from "./lands";

export const CS = 2;
export const CH = 128;
export const SKY = 320;
export const AIR = 0, SOIL = 1, ROCK = 2, LAVA = 3, SKYC = 4;

export interface CavePropAt { x: number; y: number; kind: CaveProp; up: boolean; v: number }
export interface TopProp { x: number; y: number; k: number; s: number }

class VNoise {
  private v: Float32Array; private gw: number; private gh: number;
  constructor(seed: number, w: number, h: number, private step: number) {
    this.gw = Math.ceil(w / step) + 3; this.gh = Math.ceil(h / step) + 3;
    this.v = new Float32Array(this.gw * this.gh);
    const r = new Rng(seed);
    for (let i = 0; i < this.v.length; i++) this.v[i] = r.next();
  }
  at(x: number, y: number): number {
    const fx = x / this.step, fy = y / this.step;
    let ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    if (ix < 0) { ix = 0; tx = 0; } if (iy < 0) { iy = 0; ty = 0; }
    if (ix > this.gw - 2) { ix = this.gw - 2; tx = 1; } if (iy > this.gh - 2) { iy = this.gh - 2; ty = 1; }
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i = iy * this.gw + ix, v = this.v;
    const a = v[i], b = v[i + 1], c = v[i + this.gw], d = v[i + this.gw + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
}

interface Chunk { c: Px; x: CanvasRenderingContext2D; pend: number[]; used: number }
interface Pal { base: number; dark: number; light: number; tone: number; strata: number; rim1: number; rim2: number; rimC1: string; rimC2: string }

export class Terrain {
  readonly W: number; readonly H: number;
  readonly cw: number; readonly ch: number;
  readonly m: Uint8Array;
  /** the ground's top (world y) for every cell column */
  readonly surf: Float32Array;
  surfMin = 0; surfMax = 0;
  readonly land: Land;
  readonly caveProps: CavePropAt[] = [];
  readonly topProps: TopProp[] = [];
  /** the grass fringe that sticks up above the ground (one long strip) */
  readonly strip: Px; readonly stripY: number;
  private stripX: CanvasRenderingContext2D;
  /** a 1:4 picture of the whole world for wide shots */
  readonly overview: Px; private ovX: CanvasRenderingContext2D;
  private chunks = new Map<number, Chunk>();
  private tick = 0;
  private pals: Pal[];
  private grassW: number[];
  private rockW: { base: number; dark: number; light: number; hi: number; lo: number; bed: number };
  private wob: Float32Array; private wob2: Float32Array;
  private clod: VNoise;
  private decoSprites = new Map<string, Px>();
  readonly spawn = { x: 0, y: 0 };
  private seed: number;

  constructor(o: { W: number; H: number; land: Land; seed: number; rocks: boolean; lava: boolean; caves: number; d: number }) {
    this.W = o.W; this.H = o.H; this.land = o.land; this.seed = o.seed;
    this.cw = Math.ceil(o.W / CS);
    this.ch = Math.ceil((SKY + o.H + 24) / CS);
    this.m = new Uint8Array(this.cw * this.ch);
    this.surf = new Float32Array(this.cw);
    const r = new Rng(o.seed);
    // the ground's top: gentle hills
    const a = r.next() * 6, b = r.next() * 6, c = r.next() * 6;
    let mn = 1e9, mx = -1e9;
    for (let cx = 0; cx < this.cw; cx++) {
      const x = cx * CS;
      const s = Math.sin(x * 0.011 + a) * 9 + Math.sin(x * 0.027 + b) * 4 + Math.sin(x * 0.07 + c) * 1.4;
      this.surf[cx] = Math.round(s);
      mn = Math.min(mn, s); mx = Math.max(mx, s);
    }
    this.surfMin = Math.floor(mn); this.surfMax = Math.ceil(mx);
    // palettes as packed words
    this.pals = o.land.soil.map(([base, dark, light]) => ({
      base: word(base), dark: word(dark), light: word(light), tone: word(mix(base, dark, 0.3)), strata: word(mix(base, dark, 0.55)),
      rim1: word(shade(base, -0.3)), rim2: word(shade(base, -0.52)), rimC1: shade(base, -0.3), rimC2: shade(base, -0.52),
    }));
    this.grassW = o.land.grass.map((g) => word(g));
    const [rb, rd, rl] = o.land.rock;
    this.rockW = { base: word(rb), dark: word(rd), light: word(rl), hi: word(shade(rl, 0.3)), lo: word(shade(rd, -0.3)), bed: word(shade(rd, -0.45)) };
    this.wob = new Float32Array(this.W + 2); this.wob2 = new Float32Array(this.W + 2);
    const wn = new VNoise(hash(o.seed, 3), this.W + 4, 8, 40), wn2 = new VNoise(hash(o.seed, 4), this.W + 4, 8, 17);
    for (let x = 0; x <= this.W + 1; x++) { this.wob[x] = (wn.at(x, 0) - 0.5) * 70 + (wn2.at(x, 0) - 0.5) * 12; this.wob2[x] = (wn2.at(x, 3) - 0.5) * 8; }
    this.clod = new VNoise(hash(o.seed, 5), this.W + 8, SKY + this.H + 40, 7);
    this.build(o, r);
    // the grass fringe
    this.stripY = this.surfMin - 12;
    this.strip = canvas(this.W, this.surfMax - this.stripY + 4);
    this.stripX = this.strip.getContext("2d")!;
    this.paintStrip();
    // the overview
    this.overview = canvas(Math.ceil(this.cw / 2), Math.ceil(this.ch / 2));
    this.ovX = this.overview.getContext("2d")!;
    this.paintOverview();
  }

  // ---------------------------------------------------------------- building
  private build(o: { rocks: boolean; lava: boolean; caves: number; d: number }, r: Rng) {
    const { cw, ch, m, W, H } = this;
    const Yh = SKY + H + 24;
    const caveA = new VNoise(hash(this.seed, 11), W + 8, Yh, 36), caveB = new VNoise(hash(this.seed, 12), W + 8, Yh, 13);
    const rockA = new VNoise(hash(this.seed, 13), W + 8, Yh, 44), rockB = new VNoise(hash(this.seed, 14), W + 8, Yh, 15);
    const rockT = o.rocks ? 0.64 : 0.7;
    this.spawn.x = Math.round(W / 2 + (r.next() - 0.5) * W * 0.3);
    this.spawn.y = this.surfAt(this.spawn.x) + 22;
    for (let cy = 0; cy < ch; cy++) {
      const y = cy * CS - SKY + 1;
      const row = cy * cw;
      for (let cx = 0; cx < cw; cx++) {
        const x = cx * CS + 1;
        const s = this.surf[cx];
        if (y < s) { m[row + cx] = SKYC; continue; }
        if (y > H || cx < 2 || cx >= cw - 2) { m[row + cx] = ROCK; continue; }
        const dd = y - s, f = y / H;
        // caves: stretched sideways, more of them deeper down
        if (dd > 30) {
          const cv = caveA.at(x * 0.7, y + SKY) * 0.65 + caveB.at(x, y + SKY) * 0.35;
          if (cv > 0.7 - f * 0.07 - o.caves * 0.03) { m[row + cx] = AIR; continue; }
        }
        if (dd > 18) {
          const rv = rockA.at(x, y + SKY) * 0.6 + rockB.at(x, y + SKY) * 0.4;
          if (rv > rockT - f * 0.02) { m[row + cx] = ROCK; continue; }
        }
        m[row + cx] = SOIL;
      }
    }
    // big caverns
    const nCav = 2 + Math.floor(H / 560);
    for (let i = 0; i < nCav; i++) {
      const cx = r.range(70, W - 70), cy = r.range(H * 0.18, H * 0.92), rx = r.range(40, 105), ry = r.range(22, 46);
      const wob = r.next() * 6;
      this.fillShape(cx - rx - 4, cy - ry - 4, cx + rx + 4, cy + ry + 4, (x, y, v) => {
        const dx = (x - cx) / rx, dy = (y - cy) / ry;
        const k = dx * dx + dy * dy + Math.sin(x * 0.09 + wob) * 0.12 + Math.sin(y * 0.2 + wob) * 0.08;
        return k < 1 && v !== SKYC && y < H - 4 ? AIR : v;
      });
    }
    // old tunnels (worm trails from long ago)
    const nT = 4 + Math.floor((W * H) / 110000);
    for (let i = 0; i < nT; i++) {
      let x = r.range(30, W - 30), y = i < 2 ? this.surfAt(x) + r.range(30, 80) : r.range(40, H - 40), ang = r.range(0, Math.PI * 2);
      const steps = r.int(30, 90), rad = r.range(3, 5);
      for (let k = 0; k < steps; k++) {
        ang += r.range(-0.5, 0.5);
        x = clamp(x + Math.cos(ang) * 5, 12, W - 12); y = clamp(y + Math.sin(ang) * 5, this.surfAt(x) + 14, H - 12);
        this.carve(x, y, rad, false, true);
      }
    }
    // lava: pools on cavern floors and pockets in the deep soil
    if (o.lava) {
      const lv = new VNoise(hash(this.seed, 21), W + 8, Yh, 26);
      for (let cy = 1; cy < ch - 1; cy++) {
        const y = cy * CS - SKY;
        if (y < H * 0.38) continue;
        for (let cx = 2; cx < cw - 2; cx++) {
          const i = cy * cw + cx;
          if (m[i] !== AIR || (m[i + cw] !== SOIL && m[i + cw] !== ROCK)) continue;
          if (lv.at(cx * CS, cy * CS) < 0.55) continue;
          for (let k = 0; k < 4; k++) { const j = i - k * cw; if (m[j] !== AIR) break; m[j] = LAVA; }
        }
      }
      const nP = 3 + Math.round(o.d * 9 + H / 900);
      for (let i = 0; i < nP; i++) {
        const px = r.range(30, W - 30), py = r.range(H * 0.4, H - 30), pr = r.range(5, 12);
        this.fillShape(px - pr, py - pr, px + pr, py + pr, (x, y, v) => ((x - px) ** 2 + (y - py) ** 2 < pr * pr && v !== SKYC ? LAVA : v));
      }
    }
    // the start: soft soil round the spawn, a small chamber to start in
    const sx = this.spawn.x, sy = this.spawn.y;
    this.fillShape(sx - 40, sy - 30, sx + 40, sy + 60, (x, y, v) => (v === ROCK || v === LAVA) && Math.hypot(x - sx, y - sy) < 40 ? SOIL : v);
    this.carve(sx, sy, 9, false, true);
    // cave props and surface props
    this.placeProps(r);
    // what glows in the dark: lava and glowing cave props
    for (let cy = 0; cy < ch; cy += 5) for (let cx = 2; cx < cw - 2; cx += 5) if (m[cy * cw + cx] === LAVA) this.glows.push({ x: cx * CS, y: cy * CS - SKY, r: 30 });
    for (const p of this.caveProps) if (p.kind === "glowshroom" || p.kind === "crystal") this.glows.push({ x: p.x, y: p.y + (p.up ? -8 : 8), r: 26 });
  }
  /** lights in the earth (lava, glowing mushrooms and crystals) */
  readonly glows: { x: number; y: number; r: number }[] = [];
  /** set cells inside a box with a rule (x, y in world px at cell centres) */
  fillShape(x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number, v: number) => number) {
    const c0 = Math.max(0, Math.floor(x0 / CS)), c1 = Math.min(this.cw - 1, Math.floor(x1 / CS));
    const r0 = Math.max(0, Math.floor((y0 + SKY) / CS)), r1 = Math.min(this.ch - 1, Math.floor((y1 + SKY) / CS));
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      if (cx < 2 || cx >= this.cw - 2) continue;
      const i = cy * this.cw + cx, v = this.m[i];
      const nv = f(cx * CS + 1, cy * CS - SKY + 1, v);
      if (nv !== v) { this.m[i] = nv; this.dirtyCell(cx, cy); }
    }
  }
  private placeProps(r: Rng) {
    const L = this.land;
    // things growing in caves: on floors (up) and from ceilings (down)
    const tries = Math.round((this.W * this.H) / 1600);
    for (let i = 0; i < tries && this.caveProps.length < 260; i++) {
      const x = r.range(10, this.W - 10), y = r.range(40, this.H - 10);
      if (this.at(x, y) !== AIR) continue;
      const kind = r.pick(L.cave);
      const hangs = kind === "stalactite" || kind === "hangroot" || (kind === "crystal" && r.chance(0.4));
      let yy = y;
      for (let k = 0; k < 40; k++) { yy += hangs ? -2 : 2; const v = this.at(x, yy); if (v !== AIR) { if (v === SOIL || v === ROCK) this.caveProps.push({ x: Math.round(x), y: Math.round(hangs ? yy + 2 : yy - 1), kind, up: !hangs, v: r.int(0, 3) }); break; } }
    }
    // surface props
    let x = r.range(8, 30);
    while (x < this.W - 8) {
      if (Math.abs(x - this.spawn.x) > 22) this.topProps.push({ x: Math.round(x), y: this.surfAt(x), k: r.int(0, L.props.length - 1), s: r.int(0, 3) });
      x += r.range(26, 64);
    }
  }

  // ---------------------------------------------------------------- queries
  surfAt(x: number) { return this.surf[clamp(Math.floor(x / CS), 0, this.cw - 1)]; }
  at(x: number, y: number): number {
    const cx = Math.floor(x / CS), cy = Math.floor((y + SKY) / CS);
    if (cx < 0 || cx >= this.cw || cy >= this.ch) return ROCK;
    if (cy < 0) return SKYC;
    return this.m[cy * this.cw + cx];
  }
  /** the layer (0..3) at a depth */
  layer(x: number, y: number) { const f = (y + this.wob[clamp(Math.round(x), 0, this.W)]) / this.H; return f < 0.25 ? 0 : f < 0.5 ? 1 : f < 0.75 ? 2 : 3; }
  /** a random cell of a kind in a band of depth (null after many misses) */
  find(kind: number, r: Rng, y0: number, y1: number, x0 = 12, x1 = this.W - 12, tries = 80): { x: number; y: number } | null {
    for (let i = 0; i < tries; i++) {
      const x = r.range(x0, x1), y = r.range(Math.max(-SKY + 4, y0), Math.min(this.H - 6, y1));
      if (this.at(x, y) === kind) return { x, y };
    }
    return null;
  }
  /** is there lava within d of a point */
  lavaNear(x: number, y: number, d: number) {
    for (let a = 0; a < 8; a++) if (this.at(x + Math.cos(a * 0.785) * d, y + Math.sin(a * 0.785) * d) === LAVA) return true;
    return this.at(x, y) === LAVA;
  }

  // ---------------------------------------------------------------- digging
  /** dig a disc: soil → air. Returns how many soil cells were eaten. stamp = also cut the picture */
  carve(x: number, y: number, rad: number, stamp = true, force = false): number {
    const { cw, ch, m } = this;
    const c0 = Math.max(2, Math.floor((x - rad) / CS)), c1 = Math.min(cw - 3, Math.floor((x + rad) / CS));
    const r0 = Math.max(0, Math.floor((y - rad + SKY) / CS)), r1 = Math.min(ch - 1, Math.floor((y + rad + SKY) / CS));
    let n = 0;
    const rr = rad * rad;
    for (let cy = r0; cy <= r1; cy++) {
      const py = cy * CS - SKY + 1 - y;
      for (let cx = c0; cx <= c1; cx++) {
        const px = cx * CS + 1 - x;
        if (px * px + py * py > rr) continue;
        const i = cy * cw + cx;
        if (m[i] === SOIL || (force && m[i] === ROCK && cy * CS - SKY < this.H)) { m[i] = AIR; n++; if (stamp) this.ovDot(cx, cy); }
      }
    }
    if (n > 0 && stamp) {
      const ix0 = Math.floor((x - rad - 4) / CH), ix1 = Math.floor((x + rad + 4) / CH);
      const iy0 = Math.floor((y - rad - 4 + SKY) / CH), iy1 = Math.floor((y + rad + 4 + SKY) / CH);
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
        const c = this.chunks.get(iy * 4096 + ix);
        if (!c) continue;
        if (c.pend.length > 900) { this.chunks.delete(iy * 4096 + ix); continue; }
        c.pend.push(x, y, rad);
      }
      if (y - rad < this.surfMax + 6) this.stripX.clearRect(Math.round(x - rad - 1), 0, Math.round(rad * 2 + 2), Math.round(y - this.stripY + rad));
    }
    return n;
  }
  /** a rock shell (vaults round treasure, cages round wormlings) with a soft way in */
  vault(x: number, y: number, r: number, gapAng: number) {
    this.fillShape(x - r - 6, y - r - 6, x + r + 6, y + r + 6, (px, py, v) => {
      const d = Math.hypot(px - x, py - y);
      if (d < r - 1) return AIR;
      if (d < r + 5) {
        const a = Math.atan2(py - y, px - x);
        let da = Math.abs(a - gapAng) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da;
        return da < 0.55 ? SOIL : ROCK;
      }
      return v;
    });
  }
  private dirtyCell(cx: number, cy: number) {
    const k = Math.floor((cy * CS) / CH) * 4096 + Math.floor((cx * CS) / CH);
    if (this.chunks.has(k)) this.chunks.delete(k);
  }

  // ---------------------------------------------------------------- painting
  /** the picture of a chunk, painted now if `paint`; pending dig stamps are applied */
  chunk(ix: number, iy: number, paint: boolean): Px | null {
    const k = iy * 4096 + ix;
    let c = this.chunks.get(k);
    if (!c) {
      if (!paint) return null;
      c = this.paint(ix, iy);
      this.chunks.set(k, c);
      if (this.chunks.size > 110) this.evict();
    }
    c.used = ++this.tick;
    if (c.pend.length) this.flush(c, ix, iy);
    return c.c;
  }
  has(ix: number, iy: number) { return this.chunks.has(iy * 4096 + ix); }
  private evict() {
    let oldK = -1, oldT = Infinity;
    for (const [k, c] of this.chunks) if (c.used < oldT) { oldT = c.used; oldK = k; }
    if (oldK >= 0) this.chunks.delete(oldK);
  }
  private flush(c: Chunk, ix: number, iy: number) {
    const x = c.x, p = c.pend, ox = ix * CH, oy = iy * CH - SKY;
    x.globalCompositeOperation = "source-atop";
    for (let i = 0; i < p.length; i += 3) {
      const L = this.pals[this.layer(p[i], p[i + 1])], r = p[i + 2];
      const a = disc(r + 3.5, L.rimC1), b = disc(r + 1.8, L.rimC2);
      x.drawImage(a, Math.round(p[i] - ox - a.width / 2), Math.round(p[i + 1] - oy - a.height / 2));
      x.drawImage(b, Math.round(p[i] - ox - b.width / 2), Math.round(p[i + 1] - oy - b.height / 2));
    }
    x.globalCompositeOperation = "destination-out";
    for (let i = 0; i < p.length; i += 3) {
      const h = disc(p[i + 2], "#000");
      x.drawImage(h, Math.round(p[i] - ox - h.width / 2), Math.round(p[i + 1] - oy - h.height / 2));
    }
    x.globalCompositeOperation = "source-over";
    p.length = 0;
  }

  private paint(ix: number, iy: number): Chunk {
    const c = canvas(CH, CH), x = c.getContext("2d")!;
    const img = x.createImageData(CH, CH);
    const u = new Uint32Array(img.data.buffer);
    const { cw, ch, m, H } = this;
    const R = this.rockW, G = this.grassW, P = this.pals;
    const style = this.land.rockStyle;
    const lavaA = word("#ff7a1a"), lavaB = word("#ffd04a"), lavaC = word("#c0301a"), lavaT = word("#fff0a0");
    const X0 = ix * CH, Y0 = iy * CH;
    for (let py = 0; py < CH; py++) {
      const Y = Y0 + py, y = Y - SKY, cy = Y >> 1;
      if (cy >= ch) { for (let px = 0; px < CH; px++) u[py * CH + px] = R.bed; continue; }
      const row = cy * cw;
      for (let px = 0; px < CH; px++) {
        const X = X0 + px, cx = X >> 1, o = py * CH + px;
        if (cx >= cw) { u[o] = 0; continue; }
        const v = m[row + cx];
        if (v === AIR || v === SKYC) { u[o] = 0; continue; }
        const sp = h2(X, Y);
        if (v === SOIL) {
          const dd = y - this.surf[cx];
          if (dd < 9) {
            const jag = (h2(X, 7) & 3);
            if (dd < 2 + (jag >> 1)) { u[o] = G[0]; continue; }
            if (dd < 5 + jag) { u[o] = sp < 30 ? G[0] : G[1]; continue; }
            if (dd < 7 + jag) { u[o] = G[2]; continue; }
          }
          const L = P[this.layer(X, y)];
          // rims round tunnels and caves
          const up = cy > 0 ? m[row - cw + cx] : SOIL, dn = cy < ch - 1 ? m[row + cw + cx] : SOIL;
          const lf = cx > 0 ? m[row + cx - 1] : SOIL, rt = cx < cw - 1 ? m[row + cx + 1] : SOIL;
          if (up === AIR || dn === AIR || lf === AIR || rt === AIR) { u[o] = L.rim2; continue; }
          const up2 = cy > 1 ? m[row - 2 * cw + cx] : SOIL, dn2 = cy < ch - 2 ? m[row + 2 * cw + cx] : SOIL;
          const lf2 = cx > 1 ? m[row + cx - 2] : SOIL, rt2 = cx < cw - 2 ? m[row + cx + 2] : SOIL;
          if (up2 === AIR || dn2 === AIR || lf2 === AIR || rt2 === AIR) { u[o] = L.rim1; continue; }
          if (sp < 9) { u[o] = L.dark; continue; }
          if (sp < 17) { u[o] = L.light; continue; }
          if (((Y + (this.wob2[X] | 0)) % 13) === 0 && sp < 170) { u[o] = L.strata; continue; }
          u[o] = this.clod.at(X, Y) > 0.6 ? L.tone : L.base;
          continue;
        }
        if (v === ROCK) {
          if (cx < 2 || cx >= cw - 2 || y > H) { u[o] = sp < 20 ? R.lo : R.bed; continue; }
          const upR = cy > 0 && m[row - cw + cx] === ROCK, dnR = cy < ch - 1 && m[row + cw + cx] === ROCK;
          const lfR = cx > 0 && m[row + cx - 1] === ROCK, rtR = cx < cw - 1 && m[row + cx + 1] === ROCK;
          if (!upR) { u[o] = (py & 1) || (Y & 1) ? R.hi : R.light; continue; }
          if (!dnR || !rtR) { u[o] = R.lo; continue; }
          if (!lfR) { u[o] = R.light; continue; }
          if (style === "bricks") {
            const br = Math.floor(Y / 6), off = (br & 1) * 6;
            u[o] = Y % 6 === 0 || (X + off) % 12 === 0 ? R.dark : sp < 14 ? R.light : R.base;
          } else if (style === "stripes") u[o] = ((X + Y) >> 2) & 1 ? R.light : R.base;
          else if (style === "crystal") u[o] = (X * 2 + Y) % 11 < 2 ? R.light : sp < 10 ? R.hi : (X - Y * 2) % 13 === 0 ? R.dark : R.base;
          else if (style === "studs") { const sx = X & 7, sy = Y & 7; u[o] = sx > 1 && sx < 6 && sy > 1 && sy < 6 ? (sx === 2 && sy === 2 ? R.hi : sx === 5 || sy === 5 ? R.dark : R.light) : R.base; }
          else u[o] = sp < 16 ? R.dark : sp < 26 ? R.light : this.clod.at(X + 31, Y) > 0.62 ? R.dark : R.base;
          continue;
        }
        // lava
        const upL = cy > 0 && m[row - cw + cx] === LAVA;
        u[o] = !upL ? lavaT : sp < 50 ? lavaB : (Y % 5 === 0 && sp > 200) ? lavaC : lavaA;
      }
    }
    x.putImageData(img, 0, 0);
    // buried things (only drawn on soil and rock)
    const r = new Rng(hash(this.seed, ix, iy, 77));
    const n = r.int(3, 7);
    x.globalCompositeOperation = "source-atop";
    for (let i = 0; i < n; i++) {
      const lx = r.int(6, CH - 6), ly = r.int(6, CH - 6);
      const wx = X0 + lx, wy = Y0 + ly - SKY;
      if (this.at(wx, wy) !== SOIL || wy - this.surfAt(wx) < 16) continue;
      const kind = r.pick(this.land.deco);
      const sp = this.deco(kind, r.int(0, 3), this.layer(wx, wy));
      x.drawImage(sp, lx - (sp.width >> 1), ly - (sp.height >> 1));
    }
    x.globalCompositeOperation = "source-over";
    return { c, x, pend: [], used: 0 };
  }

  private deco(kind: Deco, v: number, layer: number): Px {
    const key = `${kind}|${v}|${layer}`;
    let c = this.decoSprites.get(key);
    if (c) return c;
    const L = this.land, base = L.soil[layer][0];
    const dark = shade(base, -0.45);
    const P = (w: number, h: number) => { c = canvas(w, h); return c.getContext("2d")!; };
    const dot = (g: CanvasRenderingContext2D, px: number, py: number, col: string, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(px, py, w, h); };
    switch (kind) {
      case "pebbles": {
        const g = P(12, 8);
        const cols = [L.rock[0], L.rock[2], shade(base, 0.2)];
        for (let i = 0; i < 2 + (v % 2); i++) { const rr = 1.5 + ((v + i) % 3) * 0.7, px = 2 + i * 4, py = 2 + ((i * 3 + v) % 3); g.drawImage(disc(rr + 0.8, dark), px - 0.8, py - 0.8); g.drawImage(disc(rr, cols[(i + v) % 3]), px, py); dot(g, px + 1, py, shade(cols[(i + v) % 3], 0.5)); }
        break;
      }
      case "roots": {
        const g = P(16, 22), col = mix(L.soil[0][2], "#e8c898", 0.45), od = shade(col, -0.45);
        let x = 8, y = 0;
        for (let i = 0; i < 20; i++) { dot(g, x - 1, y, od, 3, 1); dot(g, x, y, col); if (i % 6 === 3) { const s = (i + v) % 2 ? 1 : -1; for (let k = 1; k < 5; k++) { dot(g, x + s * k, y + k, col); } } y++; if ((i + v) % 3 === 0) x += ((i >> 1) + v) % 2 ? 1 : -1; x = clamp(x, 2, 13); }
        break;
      }
      case "bones": {
        const g = P(12, 6), col = "#f0e8d0", od = "#8a7a5a";
        dot(g, 2, 2, od, 8, 3); dot(g, 2, 2, col, 8, 2);
        for (const ex of [1, 9]) { g.drawImage(disc(1.8, od), ex - 1, 0); g.drawImage(disc(1.8, od), ex - 1, 3); g.drawImage(disc(1.3, col), ex - 0.5, 0.5); g.drawImage(disc(1.3, col), ex - 0.5, 3); }
        break;
      }
      case "fossils": {
        const g = P(12, 12), col = mix(base, "#f0e0c0", 0.55), od = shade(col, -0.4);
        g.drawImage(disc(5.5, od), 0.5, 0.5); g.drawImage(disc(4.6, col), 1.4, 1.4);
        g.drawImage(ring(2.2, 3.2, od), 3, 3); dot(g, 6, 5, od, 1, 2);
        break;
      }
      case "shells": {
        const g = P(10, 8), col = v % 2 ? "#ffd0c0" : "#fff0d8", od = shade(col, -0.45);
        for (let y = 0; y < 6; y++) { const w = Math.round(8 - Math.abs(y - 2) * 1.6); dot(g, 5 - (w >> 1), y + 1, y === 5 ? od : col, w, 1); }
        for (let i = 0; i < 3; i++) dot(g, 3 + i * 2, 2, od, 1, 4);
        break;
      }
      case "crystals": {
        const g = P(12, 12), col = L.glow, hi = shade(col, 0.6), od = shade(col, -0.5);
        for (let i = 0; i < 2 + (v % 2); i++) { const px = 3 + i * 3, h = 5 + ((v + i) % 3) * 2; for (let y = 0; y < h; y++) { const w = y < 2 ? 1 : 2; dot(g, px, 11 - y, y === h - 1 ? hi : col, w, 1); } dot(g, px - 1, 11 - h + 2, od, 1, h - 2); dot(g, px, 11 - h + 1, hi); }
        break;
      }
      case "candy": {
        const g = P(10, 8), cols = ["#ff4a8a", "#5ad0ff", "#ffe04a", "#8aff6a", "#ffffff"];
        for (let i = 0; i < 4; i++) dot(g, (i * 3 + v) % 8, (i * 5 + v * 2) % 7, cols[(i + v) % 5], 2, 1);
        break;
      }
      case "bricks": {
        const g = P(10, 6), col = L.rock[0], od = shade(col, -0.45);
        dot(g, 0, 0, od, 9, 5); dot(g, 1, 1, col, 7, 3); dot(g, 1, 1, shade(col, 0.3), 7, 1);
        break;
      }
      case "gears": {
        const g = P(12, 12), col = "#9aa4b4", od = "#3a4250";
        for (let a = 0; a < 8; a++) { const px = 6 + Math.cos(a * 0.785) * 5, py = 6 + Math.sin(a * 0.785) * 5; dot(g, Math.round(px) - 1, Math.round(py) - 1, od, 2, 2); }
        g.drawImage(disc(4.2, od), 1.8, 1.8); g.drawImage(disc(3.4, col), 2.6, 2.6); g.drawImage(disc(1.3, od), 4.7, 4.7);
        break;
      }
      case "coins": {
        const g = P(8, 8);
        g.drawImage(disc(3.6, "#8a5a0a"), 0.4, 0.4); g.drawImage(disc(2.8, "#ffd23f"), 1.2, 1.2); dot(g, 3, 2, "#fff2a0", 1, 2);
        break;
      }
      case "leaves": {
        const g = P(9, 6), col = ["#ff8a2a", "#c0401a", "#ffc43a"][v % 3], od = shade(col, -0.4);
        for (let x = 0; x < 8; x++) { const h = Math.round(Math.sin((x / 7) * Math.PI) * 2.4); dot(g, x, 3 - h, col, 1, h * 2 + 1); }
        dot(g, 0, 3, od, 8, 1);
        break;
      }
      case "ice": {
        const g = P(8, 12), col = "#bfe8ff", od = "#5ab0e8";
        for (let y = 0; y < 11; y++) { const w = Math.max(1, Math.round(3 - Math.abs(y - 5) * 0.5)); dot(g, 4 - (w >> 1), y, y % 4 === 0 ? "#ffffff" : col, w, 1); }
        dot(g, 2, 4, od, 1, 3);
        break;
      }
    }
    this.decoSprites.set(key, c!);
    return c!;
  }

  private paintStrip() {
    const g = this.stripX, L = this.land;
    const [hi, top] = L.grass;
    const tall = L.id === "candy" || L.id === "tundra" || L.id === "moon" || L.id === "dunes" || L.id === "pirate" || L.id === "temple" || L.id === "coral" || L.id === "neon" ? 0 : 1;
    for (let x = 0; x < this.W; x++) {
      const s = this.surfAt(x) - this.stripY;
      const h = tall ? 1 + (h2(x, 91) % 5) : (h2(x, 91) & 7) === 0 ? 1 : 0;
      for (let k = 0; k < h; k++) { g.fillStyle = k === h - 1 ? hi : top; g.fillRect(x, s - 1 - k, 1, 1); }
      if (tall && (h2(x, 13) & 63) === 0) { g.fillStyle = ["#ffffff", "#ffd23f", "#ff6a8a", "#9a8aff"][h2(x, 5) & 3]; g.fillRect(x - 1, s - h - 2, 3, 1); g.fillRect(x, s - h - 3, 1, 3); }
    }
  }
  private paintOverview() {
    const g = this.ovX, w = this.overview.width, h = this.overview.height;
    const img = g.createImageData(w, h), u = new Uint32Array(img.data.buffer);
    const back = word(this.land.back[0]), rock = word(this.land.rock[0]), lava = word("#ff8a2a"), grass = word(this.land.grass[1]);
    const soils = this.pals.map((p) => p.base);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = this.m[Math.min(this.ch - 1, y * 2) * this.cw + Math.min(this.cw - 1, x * 2)];
      const wy = y * 4 - SKY;
      u[y * w + x] = v === SKYC ? 0 : v === AIR ? back : v === ROCK ? rock : v === LAVA ? lava : wy - this.surf[Math.min(this.cw - 1, x * 2)] < 6 ? grass : soils[this.layer(x * 4, wy)];
    }
    g.putImageData(img, 0, 0);
  }
  private ovDot(cx: number, cy: number) {
    if ((cx & 1) || (cy & 1)) return;
    this.ovX.fillStyle = this.land.back[0];
    this.ovX.fillRect(cx >> 1, cy >> 1, 1, 1);
  }
}

/** the colour of a land's back wall, as rgb (for the renderer's light) */
export const backRGB = (L: Land) => rgb(L.back[0]);
