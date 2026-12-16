// Flarepoint Heroes — the arena maps. Every stage builds a fresh map from its seed: a walled town square, the same for
// both teams (each half is the other turned round, so neither side has the better ground). The half is cut into city
// blocks with streets between them (a few splits at random), and each block becomes something: a house (a flat roof
// you can climb by its outside stairs or a jump pad, or a pitched roof), a lookout tower with stairs and a parapet, a
// yard of crates, walls, barrels and sandbags to fight round, a stack of shipping containers, or a little plaza with
// trees and a statue. Buildings and walls ring the edge. The spawn yards, the middle (the Flare Point or the relic
// altar) and the cart's road stay clear. Then the whole thing becomes a height field — one height per metre square —
// which is what everything moves on, sees through and shoots across: a step up of half a metre is a stair, a metre is
// a jump, anything taller is a wall.
import { ARENAS, type Prop } from "./arenas";
import { Rng, clamp, hash } from "./core";
import type { StageDef } from "./stages";

export const STEP = 0.55;
export const JUMP_UP = 1.15;

export type BlockKind = "perim" | "house" | "roof" | "tower" | "parapet" | "step" | "crate" | "stack" | "low" | "sandbag" | "barrel" | "container" | "pedestal" | "trunk" | "rock" | "crystal" | "fill" | "pillar" | "altar";
export interface Block { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; kind: BlockKind; v: number; flat: boolean; pitch?: "x" | "z"; roofH?: number }
export interface Spot { x: number; z: number; yaw: number }
export interface Pad { x: number; z: number; tx: number; ty: number; tz: number }
export interface Decor { kind: Prop | "tree"; x: number; y: number; z: number; s: number; ry: number }
interface Rect { x0: number; z0: number; x1: number; z1: number }

export class ArenaMap {
  readonly N: number;
  readonly half: number;
  readonly h: Float32Array;
  readonly blocks: Block[] = [];
  readonly decor: Decor[] = [];
  readonly pads: Pad[] = [];
  readonly spawns: [Spot[], Spot[]] = [[], []];
  readonly ffa: Spot[] = [];
  readonly hot: { x: number; z: number }[] = [];
  zone = { x: 0, z: 0, r: 4.6 };
  altar = { x: 0, z: 0, r: 2.6 };
  /** the cart's road, from your gate to theirs, as points every metre or so */
  cart: { x: number; z: number }[] = [];
  checkpoints: number[] = [];
  private padAt = new Int32Array(0);

  constructor(def: StageDef) {
    const N = (this.N = def.size);
    this.half = N / 2;
    this.h = new Float32Array(N * N);
    this.padAt = new Int32Array(N * N).fill(-1);
    build(this, def);
  }

  // ---------------------------------------------------------------- cells
  idx(x: number, z: number) { return Math.floor(z + this.half) * this.N + Math.floor(x + this.half); }
  inside(x: number, z: number) { return x >= -this.half && z >= -this.half && x < this.half && z < this.half; }
  /** the height of the ground (or the top of whatever stands) at a point; outside the map is a tall wall */
  top(x: number, z: number) {
    if (!this.inside(x, z)) return 99;
    return this.h[this.idx(x, z)];
  }
  cellTop(i: number, j: number) { return i < 0 || j < 0 || i >= this.N || j >= this.N ? 99 : this.h[j * this.N + i]; }
  /** the highest top under a round body (radius r) */
  groundAt(x: number, z: number, r: number) {
    const a = this.top(x - r, z - r), b = this.top(x + r, z - r), c = this.top(x - r, z + r), d = this.top(x + r, z + r), e = this.top(x, z);
    return Math.max(a, b, c, d, e);
  }
  /** does a round body standing (feet) at y bump into anything here */
  blocked(x: number, z: number, y: number, r: number) {
    const lim = y + STEP;
    return this.top(x - r, z - r) > lim || this.top(x + r, z - r) > lim || this.top(x - r, z + r) > lim || this.top(x + r, z + r) > lim || this.top(x, z) > lim;
  }
  padIndex(x: number, z: number) { return this.inside(x, z) ? this.padAt[this.idx(x, z)] : -1; }
  setPad(i: number) { const p = this.pads[i]; this.padAt[this.idx(p.x, p.z)] = i; }

  /**
   * how far a ray goes before it meets something (walls, roofs, crates — the height field), up to max. It walks the
   * squares the ray crosses on the ground plan and checks the ray's height on the way in and out of each.
   */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    const N = this.N, H = this.half;
    let i = Math.floor(ox + H), j = Math.floor(oz + H);
    if (i < 0 || j < 0 || i >= N || j >= N) return 0;
    if (oy < this.h[j * N + i]) return 0;
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : 1e9, tdz = dz !== 0 ? Math.abs(1 / dz) : 1e9;
    const fx = ox + H - i, fz = oz + H - j;
    let tx = dx !== 0 ? (dx > 0 ? 1 - fx : fx) * tdx : 1e9;
    let tz = dz !== 0 ? (dz > 0 ? 1 - fz : fz) * tdz : 1e9;
    let t = 0;
    for (let guard = 0; guard < 400; guard++) {
      const tNext = Math.min(tx, tz, max);
      // inside this square from t to tNext: the ray's lowest point there
      const top = this.h[j * N + i];
      const yIn = oy + dy * t, yOut = oy + dy * tNext;
      if (Math.min(yIn, yOut) < top) {
        if (yIn < top) return t;
        return dy < 0 ? clamp((top - oy) / dy, t, tNext) : t;
      }
      if (tNext >= max) return max;
      t = tNext;
      if (tx < tz) { i += si; tx += tdx; } else { j += sj; tz += tdz; }
      if (i < 0 || j < 0 || i >= N || j >= N) return t;
    }
    return max;
  }
  /** can these two points see each other */
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    return this.ray(ax, ay, az, dx / L, dy / L, dz / L, L) >= L - 0.05;
  }

  // ---------------------------------------------------------------- moving between squares (for the bots' routes)
  /** the cost of stepping from one square to a neighbour, or -1: up half a metre walks, up a metre jumps, any drop is fine */
  stepCost(a: number, b: number, diag: boolean) {
    const ha = this.h[a], hb = this.h[b];
    const dh = hb - ha;
    if (hb > 40) return -1;
    let c = diag ? 1.41 : 1;
    if (dh > JUMP_UP) return -1;
    if (dh > STEP) c += 2.5;
    else if (dh < -2.5) c += 1;
    return c;
  }
}

// ==================================================================== building a map
function build(m: ArenaMap, def: StageDef) {
  const rng = new Rng(hash(def.seed, 0x3a9));
  const A = ARENAS[def.a];
  const N = m.N, H = m.half;
  const I = H - 2; // the playable square is [-I, I)
  const boss = def.mode === "boss";
  const cartMode = def.mode === "cart" || def.mode === "hold";
  const centerR = def.mode === "point" ? 6.5 : def.mode === "relic" ? 5 : boss ? 9 : 3.5;
  m.zone.r = def.mode === "point" ? 4.6 : 0;
  // the cart's road: from your gate (south) to theirs (north), with a jog either side of the middle (turned-round symmetric)
  const sx = cartMode ? rng.pick([-6, -5, 5, 6]) : 0, kz = Math.round(I * 0.45);
  const road: [number, number][] = cartMode ? [[sx, I - 4], [sx, kz], [0, 0], [-sx, -kz], [-sx, -(I - 4)]] : [];
  const segDist = (x: number, z: number) => {
    let best = 1e9;
    for (let k = 0; k + 1 < road.length; k++) {
      const [ax, az] = road[k], [bx, bz] = road[k + 1];
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / L2, 0, 1);
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
    return best;
  };
  /** squares that must stay open: the spawn yards, the middle, the cart road */
  const reserved = (x: number, z: number) => {
    const cx = x + 0.5, cz = z + 0.5;
    if (Math.abs(cz) > I - 7 && Math.abs(cx) < 8) return true;
    if (Math.hypot(cx, cz) < centerR) return true;
    if (boss && Math.abs(cx) < 10.5 && Math.abs(cz) < I - 5) return true;
    if (cartMode && segDist(cx, cz) < 2.6) return true;
    return false;
  };
  // what's already built in the north half (so cover never lands on a roof, a stair or right against a wall)
  const occ = new Uint8Array(N * N);
  const occAt = (x: number, z: number) => x < -H || z < -H || x >= H || z >= H ? 1 : occ[(z + H) * N + (x + H)];
  const rectFree = (x0: number, z0: number, x1: number, z1: number) => {
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (reserved(x, z) || occAt(x, z) || Math.abs(z + 0.5) < 2 || z < -I || x < -I || x >= I) return false;
    return true;
  };
  const half: Block[] = [];
  const decor: Decor[] = [];
  const pads: Pad[] = [];
  const add = (b: Block) => {
    half.push(b);
    for (let z = Math.max(-H, b.z0); z < Math.min(H, b.z1); z++) for (let x = Math.max(-H, b.x0); x < Math.min(H, b.x1); x++) occ[(z + H) * N + (x + H)] = 1;
    return b;
  };
  const blk = (x0: number, z0: number, x1: number, z1: number, y1: number, kind: BlockKind, flat = true, v = 0): Block => ({ x0, z0, x1, z1, y0: 0, y1, kind, v, flat });

  // ---- the ring of buildings and walls round the edge (north half and the two sides' north halves)
  {
    let x = -H;
    while (x < H) {
      const len = Math.min(H - x, rng.int(4, 8));
      const hgt = rng.pick([6, 6.5, 7, 8, 9]);
      add({ ...blk(x, -H, x + len, -H + 2, hgt, "perim", false, rng.int(0, 9)), pitch: rng.chance(0.5) ? "x" : undefined, roofH: rng.chance(0.6) ? 1.6 : 0 });
      x += len;
    }
    for (const side of [-1, 1]) {
      let z = -H + 2;
      while (z < 0) {
        const len = Math.min(0 - z, rng.int(4, 8));
        const hgt = rng.pick([6, 6.5, 7, 8]);
        const x0 = side < 0 ? -H : H - 2;
        add({ ...blk(x0, z, x0 + 2, z + len, hgt, "perim", false, rng.int(0, 9)), pitch: rng.chance(0.5) ? "z" : undefined, roofH: rng.chance(0.6) ? 1.6 : 0 });
        z += len;
      }
    }
  }

  // ---- city blocks: split the north half with streets
  const leaves: Rect[] = [];
  const split = (r: Rect, depth: number) => {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    if ((w <= 8 && d <= 8) || depth > 8) { leaves.push(r); return; }
    const street = rng.int(2, 3);
    const byX = w > d * 1.2 ? true : d > w * 1.2 ? false : rng.chance(0.5);
    if (byX && w >= 9 + street) {
      const cut = rng.int(r.x0 + 4, r.x1 - 4 - street);
      split({ ...r, x1: cut }, depth + 1); split({ ...r, x0: cut + street }, depth + 1);
    } else if (!byX && d >= 9 + street) {
      const cut = rng.int(r.z0 + 4, r.z1 - 4 - street);
      split({ ...r, z1: cut }, depth + 1); split({ ...r, z0: cut + street }, depth + 1);
    } else leaves.push(r);
  };
  split({ x0: -I + 1, z0: -I + 1, x1: I - 1, z1: -3 }, 0);

  const coverPiece = (x0: number, z0: number, x1: number, z1: number) => {
    // a few pieces of cover scattered in a yard
    const area = (x1 - x0) * (z1 - z0);
    const n = Math.max(1, Math.round(area / (boss ? 12 : 6.5)));
    const used: [number, number][] = [];
    for (let k = 0; k < n * 3 && used.length < n; k++) {
      const kind = rng.pick(boss ? ["low", "low", "pillar", "sandbag", "stack"] as const : ["crate", "crate", "stack", "low", "low", "barrel", "sandbag", "crate2"] as const);
      const along = rng.chance(0.5);
      const w = kind === "low" ? (along ? 3 : 1) : kind === "sandbag" ? (along ? 2 : 1) : kind === "crate2" ? 2 : 1;
      const d = kind === "low" ? (along ? 1 : 3) : kind === "sandbag" ? (along ? 1 : 2) : kind === "crate2" ? 2 : 1;
      const x = rng.int(x0, x1 - w), z = rng.int(z0, z1 - d);
      if (!rectFree(x - 1, z - 1, x + w + 1, z + d + 1)) continue;
      if (used.some(([ux, uz]) => Math.abs(ux - x) < 2.5 && Math.abs(uz - z) < 2.5)) continue;
      used.push([x, z]);
      const v = rng.int(0, 9);
      if (kind === "crate") add(blk(x, z, x + 1, z + 1, 1, "crate", true, v));
      else if (kind === "crate2") { add(blk(x, z, x + 2, z + 2, 1, "crate", true, v)); if (rng.chance(0.5)) add({ ...blk(x, z, x + 1, z + 1, 2, "crate", true, v + 1) }); }
      else if (kind === "stack") add(blk(x, z, x + 1, z + 1, 2, "stack", true, v));
      else if (kind === "low") add(blk(x, z, x + w, z + d, 1.1, "low", true, v));
      else if (kind === "barrel") add(blk(x, z, x + 1, z + 1, 1.2, "barrel", true, v));
      else if (kind === "sandbag") add(blk(x, z, x + w, z + d, 0.9, "sandbag", true, v));
      else if (kind === "pillar") add(blk(x, z, x + 1, z + 1, 4, "pillar", false, v));
    }
  };
  /** n steps going (dx, dz) from (x, z), each half a metre higher (or lower, going down from a tower) */
  const stairs = (x: number, z: number, dx: number, dz: number, n: number, rise: number, down = false) => {
    for (let k = 0; k < n; k++) add(blk(x + dx * k, z + dz * k, x + dx * k + 1, z + dz * k + 1, rise * (down ? n - k : k + 1), "step", true, 0));
  };
  const treeKinds = A.props.filter((p) => ["palm", "cactus", "pine", "snowpine", "blossom", "maple", "crystal", "mushroom"].includes(p));
  const smallKinds = A.props.filter((p) => ["bush", "flowers", "lamp", "lantern", "umbrella", "banner", "antenna", "pylon", "tent"].includes(p));

  const isClear = (r: Rect) => { for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) if (reserved(x, z)) return false; return true; };
  for (const L0 of leaves) {
    // a block the spawn yard, the middle or the cart road cuts into keeps its biggest clear part for a building
    let L = L0;
    if (!isClear(L0)) {
      const cuts: Rect[] = [
        { ...L0, x1: Math.min(L0.x1, -8) }, { ...L0, x0: Math.max(L0.x0, 8) },
        { ...L0, z1: Math.min(L0.z1, Math.floor(-centerR) - 1) }, { ...L0, z0: Math.max(L0.z0, -I + 8) },
        { ...L0, x1: Math.min(L0.x1, sx - 4) }, { ...L0, x0: Math.max(L0.x0, sx + 4) },
      ].filter((r) => r.x1 - r.x0 >= 4 && r.z1 - r.z0 >= 4 && isClear(r));
      cuts.sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
      if (cuts.length) { L = cuts[0]; coverPiece(L0.x0, L0.z0, L0.x1, L0.z1); }
    }
    const w = L.x1 - L.x0, d = L.z1 - L.z0;
    if (w < 3 || d < 3) continue;
    const clear = isClear(L);
    const roll = rng.next();
    const big = w >= 4 && d >= 4;
    if (!clear || boss) { coverPiece(L.x0, L.z0, L.x1, L.z1); continue; }
    if (big && roll < 0.46) {
      // a house; a flat roof gets stairs up its side (or a jump pad), a pitched one doesn't
      const hgt = rng.pick([3.5, 4, 4, 4.5, 5]);
      const flat = rng.chance(0.62);
      const stairX = w >= d; // stairs run along the longer side
      const need = Math.round(hgt / 0.5) - 1;
      const run = stairX ? w - 1 : d - 1;
      if (flat && run >= need && (stairX ? d : w) >= 5) {
        // footprint leaves a 1-wide strip for the stairs on the street side nearest the middle (z1 side) or the x0 side
        if (stairX) {
          add(blk(L.x0, L.z0, L.x1, L.z1 - 1, hgt, "house", true, rng.int(0, 9)));
          const fromLeft = rng.chance(0.5);
          if (fromLeft) stairs(L.x0, L.z1 - 1, 1, 0, need, 0.5); else stairs(L.x1 - 1, L.z1 - 1, -1, 0, need, 0.5);
        } else {
          add(blk(L.x0 + 1, L.z0, L.x1, L.z1, hgt, "house", true, rng.int(0, 9)));
          const fromTop = rng.chance(0.5);
          if (fromTop) stairs(L.x0, L.z0, 0, 1, need, 0.5); else stairs(L.x0, L.z1 - 1, 0, -1, need, 0.5);
        }
        // a low parapet on the roof's far edge
        if (rng.chance(0.6)) add(blk(L.x0 + (stairX ? 1 : 2), L.z0, L.x1 - 1, L.z0 + 1, hgt + 1, "parapet", true, 0));
      } else if (flat) {
        add(blk(L.x0, L.z0, L.x1, L.z1 - 1, hgt, "house", true, rng.int(0, 9)));
        // a jump pad in the street in front, up onto the roof
        const px = Math.floor((L.x0 + L.x1) / 2), pz = L.z1;
        if (!reserved(px, pz) && pz < -2) pads.push({ x: px + 0.5, z: pz + 0.5, tx: px + 0.5, ty: hgt, tz: L.z0 + (L.z1 - 1 - L.z0) / 2 });
      } else {
        add({ ...blk(L.x0, L.z0, L.x1, L.z1, hgt, "house", false, rng.int(0, 9)), pitch: w >= d ? "x" : "z", roofH: Math.min(w, d) * 0.4 + 0.6 });
      }
      // a lamp or a plant by the door
      if (smallKinds.length && rng.chance(0.7)) decor.push({ kind: rng.pick(smallKinds), x: L.x0 + rng.range(0.4, w - 0.4), y: 0, z: L.z1 + 0.4, s: 1, ry: rng.range(0, 6.28) });
    } else if (big && roll < 0.66) {
      // a lookout tower: a platform with stairs and a parapet
      const p = rng.int(3, 4), hgt = rng.pick([2.5, 3]);
      const x0 = L.x0 + rng.int(0, Math.max(0, w - p - 1)), z0 = L.z0 + rng.int(0, Math.max(0, d - p - 1));
      add(blk(x0, z0, x0 + p, z0 + p, hgt, "tower", true, rng.int(0, 9)));
      const need = Math.round(hgt / 0.5) - 1;
      // stairs down towards the street side with room
      // the step next to the tower is the highest
      if (x0 + p + need <= L.x1) stairs(x0 + p, z0 + p - 1, 1, 0, need, 0.5, true);
      else if (x0 - need >= L.x0) stairs(x0 - 1, z0 + p - 1, -1, 0, need, 0.5, true);
      else if (z0 + p + need <= L.z1) stairs(x0, z0 + p, 0, 1, need, 0.5, true);
      else pads.push({ x: x0 + p / 2, z: Math.min(L.z1 - 0.5, z0 + p + 0.5), tx: x0 + p / 2, ty: hgt, tz: z0 + p / 2 });
      add(blk(x0, z0, x0 + p, z0 + 1, hgt + 1, "parapet", true, 0));
      coverPiece(L.x0, L.z0, L.x1, L.z1);
    } else if (big && roll < 0.78) {
      // shipping containers
      const along = w >= d;
      const cw = along ? Math.min(6, w - 1) : 2, cd = along ? 2 : Math.min(6, d - 1);
      const x0 = L.x0 + (along ? 0 : rng.int(0, w - 2)), z0 = L.z0 + (along ? rng.int(0, d - 2) : 0);
      add(blk(x0, z0, x0 + cw, z0 + cd, 2.6, "container", false, rng.int(0, 9)));
      if (rng.chance(0.4)) add({ ...blk(x0 + (along ? 1 : 0), z0 + (along ? 0 : 1), x0 + (along ? cw - 1 : cw), z0 + (along ? cd : cd - 1), 5.2, "container", false, rng.int(0, 9)), y0: 2.6 });
      coverPiece(L.x0, L.z0, L.x1, L.z1);
    } else if (roll < 0.9) {
      coverPiece(L.x0, L.z0, L.x1, L.z1);
      if (treeKinds.length && rng.chance(0.6)) {
        const tx = rng.int(L.x0, L.x1 - 1), tz = rng.int(L.z0, L.z1 - 1);
        if (rectFree(tx - 1, tz - 1, tx + 2, tz + 2)) { add(blk(tx, tz, tx + 1, tz + 1, 4, "trunk", false, 0)); decor.push({ kind: rng.pick(treeKinds), x: tx + 0.5, y: 0, z: tz + 0.5, s: rng.range(0.9, 1.2), ry: rng.range(0, 6.28) }); }
      }
    } else {
      // a small plaza: a statue on a pedestal, trees, planters
      const cx = Math.floor((L.x0 + L.x1) / 2), cz = Math.floor((L.z0 + L.z1) / 2);
      if (rectFree(cx - 1, cz - 1, cx + 1, cz + 1)) {
        add(blk(cx - 1, cz - 1, cx + 1, cz + 1, 1.2, "pedestal", true, 0));
        decor.push({ kind: A.props.includes("statue") ? "statue" : treeKinds.length ? rng.pick(treeKinds) : "statue", x: cx, y: 1.2, z: cz, s: 1, ry: rng.range(0, 6.28) });
      }
      for (let k = 0; k < 3; k++) {
        const tx = rng.int(L.x0, L.x1 - 1), tz = rng.int(L.z0, L.z1 - 1);
        if (Math.abs(tx - cx) < 2 && Math.abs(tz - cz) < 2) continue;
        if (!rectFree(tx, tz, tx + 1, tz + 1)) continue;
        if (treeKinds.length && rng.chance(0.6)) { add(blk(tx, tz, tx + 1, tz + 1, 4, "trunk", false, 0)); decor.push({ kind: rng.pick(treeKinds), x: tx + 0.5, y: 0, z: tz + 0.5, s: rng.range(0.9, 1.25), ry: rng.range(0, 6.28) }); }
        else if (smallKinds.length) decor.push({ kind: rng.pick(smallKinds), x: tx + 0.5, y: 0, z: tz + 0.5, s: 1, ry: rng.range(0, 6.28) });
      }
    }
  }

  // ---- the middle street: cover either side, a ring of cover round the Flare Point
  {
    const n = boss ? 4 : rng.int(3, 5);
    for (let k = 0; k < n; k++) {
      const x = rng.int(Math.ceil(centerR) + 1, I - 3) * (rng.chance(0.5) ? 1 : -1);
      if (!reserved(x, -2) && !reserved(x + 2, -1)) add(blk(x, -2, x + rng.int(1, 3), -1, rng.chance(0.5) ? 1.1 : 1, rng.chance(0.5) ? "low" : "crate", true, rng.int(0, 9)));
    }
    if (def.mode === "point" || boss) {
      const ring = boss ? 11 : 7.6;
      for (let k = 0; k < (boss ? 5 : 3); k++) {
        const a = Math.PI + (k + 0.5) * (Math.PI / (boss ? 5 : 3)) + rng.range(-0.15, 0.15);
        const x = Math.round(Math.cos(a) * ring), z = Math.round(Math.sin(a) * ring);
        if (z < -1 && !reserved(x, z)) add(blk(x, z, x + 1, z + 1, boss ? 2 : 1.1, boss ? "pillar" : "low", !boss, 0));
      }
    }
    if (def.mode === "relic") {
      // pillars round the altar
      for (const [x, z] of [[-4, -4], [3, -4]] as [number, number][]) add(blk(x, z, x + 1, z + 1, 3.2, "pillar", false, 0));
    }
  }

  // ---- mirror the north half into the south half (turned round the middle)
  const all: Block[] = [];
  for (const b of half) {
    all.push(b);
    all.push({ ...b, x0: -b.x1, x1: -b.x0, z0: -b.z1, z1: -b.z0 });
  }
  // the two sides of the ring between the halves meet in the middle
  for (const b of all) m.blocks.push(b);
  for (const d of decor) { m.decor.push(d); m.decor.push({ ...d, x: -d.x, z: -d.z, ry: d.ry + Math.PI }); }
  for (const p of pads) { m.pads.push(p); m.pads.push({ x: -p.x, z: -p.z, tx: -p.tx, ty: p.ty, tz: -p.tz }); }
  if (def.mode === "relic") m.blocks.push({ ...blk(-1, -1, 1, 1, 0.3, "altar", true, 0) });

  // ---- the height field
  const N2 = N * N;
  for (const b of m.blocks) {
    for (let z = Math.max(-H, b.z0); z < Math.min(H, b.z1); z++) for (let x = Math.max(-H, b.x0); x < Math.min(H, b.x1); x++) {
      const i = (z + H) * N + (x + H);
      const top = b.y1 + (b.flat ? 0 : (b.roofH ?? 0));
      if (top > m.h[i]) m.h[i] = top;
    }
  }
  // corners of the ring the edge strips didn't reach
  for (let i = 0; i < N2; i++) {
    const x = (i % N) - H, z = Math.floor(i / N) - H;
    if ((x < -I || x >= I || z < -I || z >= I) && m.h[i] < 5) m.h[i] = 6;
  }
  m.pads.forEach((_, i) => m.setPad(i));

  // ---- spawns: their yard in the north, yours in the south, facing each other
  for (let k = 0; k < 6; k++) {
    const x = -4 + (k % 3) * 4 + 0.5 + (k >= 3 ? 1.5 : -0.5), z = -(I - 2.5) + (k >= 3 ? 2 : 0);
    m.spawns[1].push({ x, z, yaw: Math.PI });
    m.spawns[0].push({ x: -x, z: -z, yaw: 0 });
  }
  // the cart road as points along the way, with two checkpoints
  if (cartMode) {
    const pts: { x: number; z: number }[] = [];
    for (let k = 0; k + 1 < road.length; k++) {
      const [ax, az] = road[k], [bx, bz] = road[k + 1];
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L));
      for (let s = 0; s < n; s++) pts.push({ x: ax + ((bx - ax) * s) / n, z: az + ((bz - az) * s) / n });
    }
    pts.push({ x: road[road.length - 1][0], z: road[road.length - 1][1] });
    m.cart = pts;
    m.checkpoints = [Math.round(pts.length / 3), Math.round((pts.length * 2) / 3)];
  }

  // ---- fill pockets no one can walk into (ground squares cut off by cover)
  const reach = reachFrom(m, m.idx(m.spawns[0][0].x, m.spawns[0][0].z));
  for (let i = 0; i < N2; i++) {
    if (!reach[i] && m.h[i] < 1.3) {
      const x = (i % N) - H, z = Math.floor(i / N) - H;
      m.h[i] = 2.2;
      m.blocks.push({ x0: x, z0: z, x1: x + 1, z1: z + 1, y0: 0, y1: 2.2, kind: "fill", v: 0, flat: false });
    }
  }

  // ---- free-for-all spawns: open squares spread round the map
  const open: { x: number; z: number }[] = [];
  for (let z = -I + 2; z < I - 2; z += 2) for (let x = -I + 2; x < I - 2; x += 2) {
    let ok = true;
    for (let dz = -1; dz <= 1 && ok; dz++) for (let dx = -1; dx <= 1 && ok; dx++) if (m.top(x + dx + 0.5, z + dz + 0.5) > 0.01 || !reach[m.idx(x + dx + 0.5, z + dz + 0.5)]) ok = false;
    if (ok) open.push({ x: x + 0.5, z: z + 0.5 });
  }
  const rr = new Rng(hash(def.seed, 0xff));
  rr.shuffle(open);
  for (const p of open) {
    if (m.ffa.length >= 14) break;
    if (m.ffa.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 9)) m.ffa.push({ x: p.x, z: p.z, yaw: Math.atan2(p.x, p.z) });
  }
  if (m.ffa.length < 4) for (const s of [...m.spawns[0], ...m.spawns[1]]) m.ffa.push(s);
  // places worth walking to when there's nothing better to do
  m.hot.push({ x: 0, z: 0 });
  for (const p of open) { if (m.hot.length >= 12) break; if (m.hot.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 10)) m.hot.push(p); }
}

/** every square you can walk to from a start square */
export function reachFrom(m: ArenaMap, start: number): Uint8Array {
  const N = m.N, seen = new Uint8Array(N * N), q = new Int32Array(N * N);
  let a = 0, b = 0;
  seen[start] = 1; q[b++] = start;
  while (a < b) {
    const c = q[a++], i = c % N, j = (c - i) / N;
    for (let d = 0; d < 4; d++) {
      const ni = i + (d === 0 ? 1 : d === 1 ? -1 : 0), nj = j + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const n = nj * N + ni;
      if (seen[n] || m.stepCost(c, n, false) < 0) continue;
      seen[n] = 1; q[b++] = n;
    }
    const p = m.padIndex(i - m.half + 0.5, j - m.half + 0.5);
    if (p >= 0) { const P = m.pads[p], n = m.idx(P.tx, P.tz); if (!seen[n]) { seen[n] = 1; q[b++] = n; } }
  }
  return seen;
}
