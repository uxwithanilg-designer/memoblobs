// Builds a dig site from its plan (seeded, so stage n is the same for everyone).
//
// The ground has layers you dig through: turf, soft soil (or sand, clay, gravel), then stone, then hard granite or
// obsidian, and bedrock at the bottom; old mine tunnels wind through it. The site is split into named zones, and each
// zone is built as its kind of place: a village of houses, a farm with a barn and haystacks, a pyramid with a burial
// chamber, a stepped temple, crumbling ruins, a statue garden, a quarry pit, a mine shaft going down, a walled fort,
// a graveyard with crypts, a manor, a market of stalls, docks and a shipwreck, an orchard, a pagoda, a saloon street,
// a longhouse, an oasis, an excavation camp. Every building, crate, barrel, pot, tree, rock and statue is blocks, and
// as it is built every spot where something could be hidden is noted: walls, containers, roofs, tree trunks and rocks,
// little iron safes, the ground itself and the hard rock deep below.
//
// Then the hoard is hidden (see `hide`): each piece of gold, each diamond and the three torn map pieces gets a zone
// (spread evenly), a kind of hiding place (gold leans to crates, walls and shallow ground; diamonds to deep rock,
// safes and stone; harder sites hide more of it deep and in iron), and a spot of that kind no closer than two blocks
// to another treasure. Many more crates and pots stay empty than hold anything. The Grand Diamond Chest goes into a
// buried vault of gold-steel and iron under a landmark in the zone furthest from camp. Guardians, cursed urns, ammo,
// dynamite, health and power boxes are scattered through the zones, and the camp gets a supply crate that refills.
import { B } from "./blocks";
import { Voxels } from "./voxels";
import type { GuardKind, StagePlan } from "./stages";
import { WORLDS, type Prop, type Site, type World } from "./worlds";
import { chance, clamp, fbm, irange, makeRng, noise2, pick, range, shuffle, type Rng } from "./util";

export type PickupKind = "coin" | "gold" | "diamond" | "map" | "bullets" | "shells" | "rockets" | "cells" | "dynamite" | "health" | "power";
export type TreasureKind = "gold" | "diamond" | "map";
export type Hide = "wall" | "box" | "roof" | "nature" | "safe" | "ground" | "deep";
export interface Treasure { kind: TreasureKind; x: number; y: number; z: number; zone: number; hide: Hide; found: boolean }
export interface ZoneArea { name: string; site: Site; x0: number; z0: number; x1: number; z1: number; cx: number; cz: number }
export interface DigSite {
  vox: Voxels; size: number;
  spawn: { x: number; y: number; z: number; yaw: number };
  supply: { x: number; y: number; z: number };
  liquidY: number;
  zones: ZoneArea[];
  treasures: Treasure[];
  /** voxel index → treasure index */
  cell: Map<number, number>;
  chest: { x: number; y: number; z: number; zone: number; mark: { x: number; y: number; z: number } };
  guards: { kind: GuardKind; x: number; z: number; zone: number }[];
  urns: { x: number; y: number; z: number; zone: number; alive: boolean }[];
  pickups: { kind: PickupKind; x: number; y: number; z: number }[];
  center: { x: number; z: number };
  ground: Int16Array;
}

export const HEIGHT = 46;
const GROUND = 13;

export function buildSite(plan: StagePlan, tools: { rocket: boolean; laser: boolean; shotgun: boolean; smg: boolean }): DigSite {
  const w = WORLDS.find((x) => x.id === plan.world)!;
  const w2 = plan.blend ? WORLDS.find((x) => x.id === plan.blend)! : null;
  const r = makeRng(plan.seed);
  const S = plan.size, d = plan.difficulty;
  const V = new Voxels(S, HEIGHT, S);
  const n = noise2(plan.seed ^ 0x5bd1e995), n2 = noise2(plan.seed ^ 0x27d4eb2f);
  const used = new Uint8Array(S * S); // footprints already taken
  const H = new Int16Array(S * S); // ground height per column (the first air above the turf)
  const liquid = w.liquid !== "void";
  const sea = GROUND - 3;
  const idOf = (k: string) => ({ soil: B.SOIL, sand: B.SAND, clay: B.CLAY, gravel: B.GRAVEL, stone: B.STONE, sandstone: B.SANDSTONE, cobble: B.COBBLE, granite: B.GRANITE, obsidian: B.OBSIDIAN } as Record<string, number>)[k];
  const softId = idOf(w.under.soft), midId = idOf(w.under.mid), deepId = idOf(w.under.deep);

  // ---------------------------------------------------------------- ground
  const camp = { x: Math.floor(S / 2), z: 5 };
  const hill = 2.5 + d * 2;
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const e = Math.min(x, z, S - 1 - x, S - 1 - z);
    let h = GROUND + Math.round((fbm(n, x * 0.045, z * 0.045, 3) - 0.4) * hill * 2);
    // the shore: the last few blocks slope down to the sea (or the island's edge)
    if (e < 5) h -= Math.round((5 - e) * (liquid ? 1.1 : 0.6));
    if (Math.hypot(x - camp.x, z - camp.z) < 7) h = GROUND;
    h = clamp(h, liquid ? sea - 3 : 4, HEIGHT - 20);
    H[z * S + x] = h;
    const deepTop = 3 + Math.round(n2(x * 0.08, z * 0.08) * 3 + d * 2);
    V.data[V.idx(x, 0, z)] = B.BEDROCK;
    for (let y = 1; y < h; y++) {
      let id = y < deepTop ? deepId : y < h - 4 ? midId : softId;
      if (id === midId && n2(x * 0.15 + y * 0.3, z * 0.15 - y * 0.2) > 0.78) id = B.GRAVEL;
      if (id === midId && n(x * 0.2 + y, z * 0.2) > 0.82) id = deepId;
      V.data[V.idx(x, y, z)] = id;
    }
    if (h > 1) V.data[V.idx(x, h - 1, z)] = liquid && h <= sea + 1 ? (w.under.soft === "soil" ? B.SAND : softId) : B.TOP;
  }
  // ponds inside the site (the sea shows in them)
  if (liquid) {
    const ponds = irange(r, 1, 3);
    for (let p = 0; p < ponds; p++) {
      const px = range(r, 14, S - 14), pz = range(r, 20, S - 14), pr = range(r, 3, 6);
      for (let z = Math.floor(pz - pr - 2); z <= pz + pr + 2; z++) for (let x = Math.floor(px - pr - 2); x <= px + pr + 2; x++) {
        if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) continue;
        const dd = Math.hypot(x - px, z - pz) - n(x * 0.4, z * 0.4) * 1.5;
        if (dd > pr) continue;
        const h = sea - 1 - (dd < pr - 2 ? 1 : 0);
        for (let y = h; y < HEIGHT; y++) V.data[V.idx(x, y, z)] = 0;
        V.data[V.idx(x, h - 1, z)] = w.under.soft === "soil" ? B.SAND : softId;
        H[z * S + x] = h; used[z * S + x] = 1;
      }
    }
  }
  // old mine tunnels winding through the stone
  const tunnels = 2 + Math.round(d * 3) + (plan.zones.some((zz) => zz.site === "mine") ? 2 : 0);
  for (let t = 0; t < tunnels; t++) {
    let x = range(r, 8, S - 8), y = range(r, 5, GROUND - 4), z = range(r, 14, S - 8);
    let a = r() * Math.PI * 2, b = 0;
    const len = irange(r, 30, 70);
    for (let s = 0; s < len; s++) {
      a += (r() - 0.5) * 0.5; b = clamp(b + (r() - 0.5) * 0.3, -0.3, 0.3);
      x += Math.cos(a); z += Math.sin(a); y = clamp(y + b, 4, GROUND - 4);
      if (x < 3 || z < 10 || x > S - 4 || z > S - 4) break;
      const rad = 1.3;
      for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy * 1.2, dz) > rad) continue;
        const bx = Math.floor(x + dx), by = Math.floor(y + dy), bz = Math.floor(z + dz);
        if (by >= 2 && V.inside(bx, by, bz) && by < H[bz * S + bx] - 2) V.data[V.idx(bx, by, bz)] = 0;
      }
      if (s % 9 === 4) { const lx = Math.floor(x), lz = Math.floor(z), ly = Math.floor(y) + 2; if (V.inside(lx, ly, lz) && V.get(lx, ly + 1, lz)) V.data[V.idx(lx, ly, lz)] = B.LAMP; }
    }
  }

  // ---------------------------------------------------------------- helpers
  const put = (x: number, y: number, z: number, id: number) => { if (x >= 0 && z >= 0 && x < S && z < S && y > 0 && y < HEIGHT) V.data[V.idx(x, y, z)] = id; };
  const get = (x: number, y: number, z: number) => V.get(x, y, z);
  const groundAt = (x: number, z: number) => H[clamp(z, 0, S - 1) * S + clamp(x, 0, S - 1)];
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
  // hiding spots, per zone and kind: flat lists of x, y, z
  const spots: Record<Hide, number[]>[] = [];
  let zoneNow = 0;
  const mark = (k: Hide, x: number, y: number, z: number) => { if (x >= 0 && z >= 0 && x < S && z < S && y > 0 && y < HEIGHT) spots[zoneNow][k].push(x, y, z); };
  /** level a footprint to one height (a foundation) and return it */
  const level = (x0: number, z0: number, wd: number, dp: number, h0?: number) => {
    let s = 0, c = 0;
    for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) { s += groundAt(x, z); c++; }
    const h = h0 ?? Math.max(liquid ? sea + 1 : 6, Math.round(s / c));
    for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) {
      if (x < 0 || z < 0 || x >= S || z >= S) continue;
      for (let y = 1; y < HEIGHT; y++) {
        if (y < h) { if (!get(x, y, z)) put(x, y, z, y === h - 1 ? B.TOP : y < h - 4 ? midId : softId); }
        else put(x, y, z, 0);
      }
      H[z * S + x] = h;
    }
    return h;
  };
  /** a free footprint inside a rectangle (with a one-block margin); marks it used and returns its corner */
  const plot = (zx0: number, zz0: number, zx1: number, zz1: number, wd: number, dp: number, tries = 30): [number, number] | null => {
    for (let t = 0; t < tries; t++) {
      if (zx1 - zx0 - wd < 2 || zz1 - zz0 - dp < 2) return null;
      const x0 = irange(r, zx0 + 1, zx1 - wd - 1), z0 = irange(r, zz0 + 1, zz1 - dp - 1);
      let ok = true;
      for (let z = z0 - 1; z <= z0 + dp && ok; z++) for (let x = x0 - 1; x <= x0 + wd && ok; x++) if (used[clamp(z, 0, S - 1) * S + clamp(x, 0, S - 1)] || (liquid && groundAt(x, z) <= sea)) ok = false;
      if (!ok) continue;
      for (let z = z0 - 1; z <= z0 + dp; z++) for (let x = x0 - 1; x <= x0 + wd; x++) if (x >= 0 && z >= 0 && x < S && z < S) used[z * S + x] = 1;
      return [x0, z0];
    }
    return null;
  };
  const style = (ww: World) => ({
    wall: ({ sands: B.SANDSTONE, bay: B.PLANK, frost: B.LOG, jungle: B.COBBLE, volcano: B.BRICK, grotto: B.PLANK, haunt: B.BRICK, crystal: B.COBBLE, sakura: B.PLANK, canyon: B.PLANK, fjord: B.LOG, atlantis: B.MARBLE, candy: B.BRICK, clock: B.BRICK, moon: B.METAL, sky: B.MARBLE, dragon: B.PLANK, neon: B.BRICK, citadel: B.SANDSTONE } as Record<string, number>)[ww.id] ?? B.BRICK,
    stone: ({ sands: B.SANDSTONE, atlantis: B.MARBLE, sky: B.MARBLE, citadel: B.MARBLE, canyon: B.SANDSTONE, jungle: B.COBBLE } as Record<string, number>)[ww.id] ?? B.COBBLE,
    pillar: ({ sands: B.SANDSTONE, atlantis: B.MARBLE, sky: B.MARBLE, citadel: B.MARBLE, sakura: B.LOG, dragon: B.LOG, fjord: B.LOG, frost: B.LOG, bay: B.LOG } as Record<string, number>)[ww.id] ?? B.STONE,
  });

  // ---------------------------------------------------------------- props
  const tree = (kind: Prop, x: number, y: number, z: number) => {
    const ww = w;
    void ww;
    switch (kind) {
      case "oak": case "cherry": case "jungleTree": {
        const tall = kind === "jungleTree" ? irange(r, 6, 9) : irange(r, 4, 6);
        for (let k = 0; k < tall; k++) { put(x, y + k, z, B.LOG); if (k > 0) mark("nature", x, y + k, z); }
        const R = kind === "jungleTree" ? 3 : 2;
        for (let dy = -1; dy <= 2; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
          if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy) * 1.2 > R + 1 || (dy === 2 && Math.abs(dx) + Math.abs(dz) > 1)) continue;
          if (!get(x + dx, y + tall + dy - 1, z + dz)) put(x + dx, y + tall + dy - 1, z + dz, (dx + dz + dy) % 3 === 0 ? B.LEAVES2 : B.LEAVES);
        }
        return;
      }
      case "pine": {
        const tall = irange(r, 5, 8);
        for (let k = 0; k < tall; k++) { put(x, y + k, z, B.LOG); if (k > 0) mark("nature", x, y + k, z); }
        for (let k = 2; k <= tall; k++) { const R = Math.max(0, Math.floor((tall - k) / 2)); for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if ((dx || dz) && Math.abs(dx) + Math.abs(dz) <= R + 1) put(x + dx, y + k, z + dz, B.LEAVES); }
        put(x, y + tall, z, B.LEAVES);
        return;
      }
      case "palm": {
        const tall = irange(r, 5, 7), lean = r() < 0.5 ? 1 : -1;
        let px = x;
        for (let k = 0; k < tall; k++) { if (k === 3) px += lean; put(px, y + k, z, B.LOG); if (k > 0) mark("nature", px, y + k, z); }
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) put(px + dx, y + tall - (Math.abs(dx) + Math.abs(dz) > 1 ? 1 : 0), z + dz, B.LEAVES);
        put(px, y + tall, z, B.LEAVES2);
        return;
      }
      case "bamboo": { const tall = irange(r, 4, 7); for (let k = 0; k < tall; k++) put(x, y + k, z, B.LEAVES2); put(x + 1, y + tall - 1, z, B.LEAVES); return; }
      case "deadTree": { const tall = irange(r, 3, 5); for (let k = 0; k < tall; k++) { put(x, y + k, z, B.LOG); mark("nature", x, y + k, z); } put(x + 1, y + tall - 1, z, B.LOG); put(x - 1, y + tall - 2, z, B.LOG); return; }
      case "shroom": { const tall = irange(r, 3, 6); for (let k = 0; k < tall; k++) { put(x, y + k, z, B.MARBLE); mark("nature", x, y + k, z); } for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dz) <= 3) put(x + dx, y + tall, z + dz, (dx * dz) % 2 ? B.ACCENT2 : B.LEAVES); return; }
      case "cactus": { const tall = irange(r, 2, 4); for (let k = 0; k < tall; k++) { put(x, y + k, z, B.CACTUS); mark("nature", x, y + k, z); } if (tall > 2) { put(x + 1, y + 1, z, B.CACTUS); put(x + 1, y + 2, z, B.CACTUS); } return; }
      case "lolly": { const tall = irange(r, 3, 5); for (let k = 0; k < tall; k++) put(x, y + k, z, B.MARBLE); for (let dy = 0; dy < 3; dy++) for (let dx = -1; dx <= 1; dx++) put(x + dx, y + tall + dy, z, (dx + dy) % 2 ? B.ACCENT : B.ACCENT2); mark("nature", x, y + tall + 1, z); return; }
      case "boulder": { const R = range(r, 1, 2.2); const id = r() < 0.3 + d * 0.4 ? B.GRANITE : B.STONE; for (let dy = 0; dy <= R; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dy * 1.3, dz) <= R) { put(x + dx, y + dy, z + dz, id); mark("nature", x + dx, y + dy, z + dz); } return; }
      case "crystal": { const tall = irange(r, 2, 4); for (let k = 0; k < tall; k++) put(x, y + k, z, B.CRYSTAL); put(x + 1, y, z, B.CRYSTAL); put(x, y, z + 1, B.CRYSTAL); return; }
      case "lamp": { for (let k = 0; k < 3; k++) put(x, y + k, z, B.METAL); put(x, y + 3, z, B.LAMP); return; }
      case "grave": { put(x, y, z, B.COBBLE); put(x, y + 1, z, B.COBBLE); put(x - 1, y + 1, z, B.COBBLE); put(x + 1, y + 1, z, B.COBBLE); put(x, y + 2, z, B.COBBLE); mark("wall", x, y, z); for (let k = 1; k <= 2; k++) mark("ground", x, y - 1, z + k); return; }
      case "column": case "statue": { statue(x, y, z, kind === "statue"); return; }
      case "iceSpike": { const tall = irange(r, 3, 6); for (let k = 0; k < tall; k++) { put(x, y + k, z, B.ICE); if (k < 2) put(x + 1, y + k, z, B.ICE); } return; }
      case "pipe": { for (let k = 0; k < 4; k++) put(x, y + k, z, B.METAL); put(x + 1, y + 3, z, B.METAL); put(x + 2, y + 3, z, B.METAL); put(x + 2, y + 2, z, B.METAL); return; }
      case "neonSign": { for (let k = 0; k < 3; k++) put(x, y + k, z, B.METAL); put(x - 1, y + 3, z, B.LAMP); put(x, y + 3, z, B.ACCENT); put(x + 1, y + 3, z, B.LAMP); return; }
      case "totem": { const tall = irange(r, 3, 5); for (let k = 0; k < tall; k++) { put(x, y + k, z, k % 2 ? B.ACCENT : B.LOG); mark("nature", x, y + k, z); } put(x - 1, y + tall - 1, z, B.LOG); put(x + 1, y + tall - 1, z, B.LOG); return; }
    }
  };
  /** a marble column, or a blocky statue on a plinth (its body can hide something) */
  const statue = (x: number, y: number, z: number, figure: boolean) => {
    const st = style(w);
    put(x - 1, y, z, st.stone); put(x + 1, y, z, st.stone); put(x, y, z - 1, st.stone); put(x, y, z + 1, st.stone); put(x, y, z, st.stone);
    if (!figure) { const tall = irange(r, 3, 6); for (let k = 1; k <= tall; k++) { put(x, y + k, z, st.pillar); mark("wall", x, y + k, z); } put(x - 1, y + tall + 1, z, st.pillar); put(x + 1, y + tall + 1, z, st.pillar); put(x, y + tall + 1, z, st.pillar); return; }
    const m = B.MARBLE;
    put(x, y + 1, z, m); put(x + 1, y + 1, z, m); put(x, y + 2, z, m); put(x + 1, y + 2, z, m);
    for (let k = 3; k <= 4; k++) for (let dx = -1; dx <= 2; dx++) put(x + dx, y + k, z, m);
    put(x, y + 5, z, m); put(x + 1, y + 5, z, m); put(x, y + 6, z, m); put(x + 1, y + 6, z, m);
    put(x - 1, y + 5, z, chance(r, 0.4) ? B.GILDED : m);
    for (let k = 2; k <= 5; k++) mark("wall", x + (k % 2), y + k, z);
  };

  // ---------------------------------------------------------------- buildings
  const fill = (x0: number, y: number, z0: number, wd: number, dp: number, nItems: number) => {
    // crates, barrels, pots and hay along the walls inside: most are empty, every one can hide something
    for (let i = 0; i < nItems; i++) {
      const side = irange(r, 0, 3);
      const x = side === 0 ? x0 + 1 : side === 1 ? x0 + wd - 2 : irange(r, x0 + 1, x0 + wd - 2);
      const z = side === 2 ? z0 + 1 : side === 3 ? z0 + dp - 2 : irange(r, z0 + 1, z0 + dp - 2);
      if (get(x, y, z)) continue;
      const id = pick(r, [B.CRATE, B.CRATE, B.BARREL, B.POT, B.POT, B.HAY]);
      put(x, y, z, id); mark("box", x, y, z);
      if (id === B.CRATE && chance(r, 0.35)) { put(x, y + 1, z, B.CRATE); mark("box", x, y + 1, z); }
    }
  };
  /** an iron safe (2×2×2): only rockets, the laser or bombs get in */
  const safe = (x: number, y: number, z: number) => {
    box(x, y, z, x + 1, y + 1, z + 1, B.METAL);
    for (let k = 0; k < 8; k++) mark("safe", x + (k & 1), y + ((k >> 1) & 1), z + ((k >> 2) & 1));
  };
  const house = (x0: number, z0: number, wd: number, dp: number, h: number, ww: World, floors = 1) => {
    const st = style(ww), wall = st.wall;
    const hh = 4 * floors;
    box(x0, h - 1, z0, x0 + wd - 1, h - 1, z0 + dp - 1, B.PLANK);
    for (let y = h; y < h + hh; y++) for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) {
      const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
      if (!edge) { put(x, y, z, (y - h) % 4 === 3 && floors > 1 ? B.PLANK : 0); continue; }
      const corner = (x === x0 || x === x0 + wd - 1) && (z === z0 || z === z0 + dp - 1);
      const win = !corner && (y - h) % 4 === 1 && (x + z) % 3 === 0;
      const door = z === z0 && x === x0 + Math.floor(wd / 2) && y < h + 2;
      put(x, y, z, door ? 0 : win ? B.WINDOW : corner ? B.LOG : wall);
      if (!door && !win && !corner) mark("wall", x, y, z);
    }
    // a stepped roof
    const ry = h + hh;
    for (let k = 0; k <= Math.ceil(dp / 2); k++) for (let x = x0 - 1; x <= x0 + wd; x++) {
      put(x, ry + k, z0 - 1 + k, B.ROOF); put(x, ry + k, z0 + dp - k, B.ROOF);
      if (k > 0) { mark("roof", x, ry + k, z0 - 1 + k); }
      for (let z = z0 + k; z < z0 + dp - k; z++) if (x > x0 - 1 && x < x0 + wd && k === 0) put(x, ry, z, 0);
    }
    fill(x0, h, z0, wd, dp, irange(r, 2, 4 + floors));
    if (floors > 1) fill(x0, h + 4, z0, wd, dp, irange(r, 2, 4));
  };
  const barn = (x0: number, z0: number, h: number) => {
    const wd = 9, dp = 7;
    for (let y = h; y < h + 5; y++) for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) {
      const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
      if (!edge) { put(x, y, z, 0); continue; }
      const door = z === z0 && Math.abs(x - (x0 + 4)) <= 1 && y < h + 3;
      put(x, y, z, door ? 0 : (y + x) % 5 === 0 ? B.PLANK : B.ACCENT);
      if (!door) mark("wall", x, y, z);
    }
    for (let k = 0; k <= 4; k++) for (let z = z0 - 1; z <= z0 + dp; z++) { put(x0 - 1 + k, h + 5 + k, z, B.ROOF); put(x0 + wd - k, h + 5 + k, z, B.ROOF); mark("roof", x0 - 1 + k, h + 5 + k, z); }
    for (let i = 0; i < 6; i++) { const x = irange(r, x0 + 1, x0 + wd - 2), z = irange(r, z0 + 2, z0 + dp - 2); for (let y = h; y < h + irange(r, 1, 3); y++) { put(x, y, z, B.HAY); mark("box", x, y, z); } }
  };
  const hut = (x0: number, z0: number, h: number) => {
    for (let y = h; y < h + 3; y++) for (let z = z0; z < z0 + 5; z++) for (let x = x0; x < x0 + 5; x++) {
      const edge = x === x0 || x === x0 + 4 || z === z0 || z === z0 + 4;
      put(x, y, z, edge ? (z === z0 && x === x0 + 2 && y < h + 2 ? 0 : B.LOG) : 0);
      if (edge) mark("wall", x, y, z);
    }
    for (let k = 0; k < 3; k++) for (let z = z0 - 1 + k; z <= z0 + 5 - k; z++) for (let x = x0 - 1 + k; x <= x0 + 5 - k; x++) { put(x, h + 3 + k, z, B.HAY); mark("roof", x, h + 3 + k, z); }
    fill(x0, h, z0, 5, 5, 2);
  };
  const ruins = (x0: number, z0: number, wd: number, dp: number, h: number) => {
    const st = style(w);
    for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) {
      const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
      if (!edge) { if (chance(r, 0.12)) { put(x, h, z, B.GRAVEL); mark("ground", x, h - 1, z); } continue; }
      const tall = Math.max(0, Math.round(1 + n(x * 0.5, z * 0.5) * 4 - (chance(r, 0.2) ? 3 : 0)));
      for (let y = h; y < h + tall; y++) { put(x, y, z, chance(r, 0.18) ? B.GRAVEL : st.stone); mark("wall", x, y, z); }
    }
    // a fallen column across the floor
    if (chance(r, 0.7)) { const zz = z0 + Math.floor(dp / 2); for (let x = x0 + 1; x < x0 + wd - 1; x++) { put(x, h, zz, st.pillar); mark("wall", x, h, zz); } }
    fill(x0, h, z0, wd, dp, 2);
  };
  const pyramid = (x0: number, z0: number, sz: number, h: number) => {
    const mat = w.id === "jungle" || w.id === "citadel" ? style(w).stone : B.SANDSTONE;
    const levels = Math.floor(sz / 2);
    for (let k = 0; k < levels; k++) for (let z = z0 + k; z < z0 + sz - k; z++) for (let x = x0 + k; x < x0 + sz - k; x++) {
      const y = h + k;
      put(x, y, z, k % 3 === 2 && (x === x0 + k || z === z0 + k) ? B.GILDED : mat);
      const inner = x > x0 + k && x < x0 + sz - k - 1 && z > z0 + k && z < z0 + sz - k - 1;
      if (!inner) mark("wall", x, y, z);
    }
    // the burial chamber: hollow, reached by a corridor from the front; pots and a sarcophagus inside
    const cx = x0 + Math.floor(sz / 2), cz = z0 + Math.floor(sz / 2), ch = h + 1;
    for (let y = ch; y < ch + 3; y++) for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 2; x <= cx + 2; x++) put(x, y, z, 0);
    for (let z = z0; z < cz - 2; z++) for (let y = ch; y < ch + 2; y++) put(cx, y, z, 0);
    box(cx - 1, ch, cz + 1, cx + 1, ch, cz + 2, B.GILDED);
    for (let i = 0; i < 5; i++) { const x = cx + irange(r, -2, 2), z = cz + irange(r, -2, 0); if (!get(x, ch, z)) { put(x, ch, z, B.POT); mark("box", x, ch, z); } }
    put(cx - 2, ch + 2, cz - 2, B.LAMP); put(cx + 2, ch + 2, cz - 2, B.LAMP);
  };
  const temple = (x0: number, z0: number, sz: number, h: number) => {
    const st = style(w);
    // stepped platform, columns around a shrine on top, an idol and offering pots
    for (let k = 0; k < 3; k++) for (let z = z0 + k; z < z0 + sz - k; z++) for (let x = x0 + k; x < x0 + sz - k; x++) { put(x, h + k, z, st.stone); if (k === 2) mark("wall", x, h + k - 1, z); }
    const top = h + 3, a = x0 + 3, b = x0 + sz - 4, c = z0 + 3, e = z0 + sz - 4;
    for (const [x, z] of [[a, c], [b, c], [a, e], [b, e], [(a + b) >> 1, c], [(a + b) >> 1, e]]) for (let y = top; y < top + 4; y++) { put(x, y, z, st.pillar); mark("wall", x, y, z); }
    for (let z = c; z <= e; z++) for (let x = a; x <= b; x++) { put(x, top + 4, z, st.stone); mark("roof", x, top + 4, z); }
    const ix = (a + b) >> 1, iz = (c + e) >> 1;
    put(ix, top, iz, B.GILDED); put(ix, top + 1, iz, B.GILDED); put(ix, top + 2, iz, B.LAMP);
    for (let i = 0; i < 4; i++) { const x = irange(r, a + 1, b - 1), z = irange(r, c + 1, e - 1); if (!get(x, top, z)) { put(x, top, z, B.POT); mark("box", x, top, z); } }
    safe(a + 1, top, e - 2);
  };
  const fort = (x0: number, z0: number, sz: number, h: number) => {
    const st = style(w);
    for (let y = h; y < h + 4; y++) for (let z = z0; z < z0 + sz; z++) for (let x = x0; x < x0 + sz; x++) {
      const edge = x === x0 || x === x0 + sz - 1 || z === z0 || z === z0 + sz - 1;
      if (!edge) continue;
      const gate = z === z0 && Math.abs(x - (x0 + (sz >> 1))) <= 1 && y < h + 3;
      if (gate) continue;
      put(x, y, z, st.stone); mark("wall", x, y, z);
    }
    for (let x = x0; x < x0 + sz; x += 2) { put(x, h + 4, z0, st.stone); put(x, h + 4, z0 + sz - 1, st.stone); }
    for (const [tx, tz] of [[x0, z0], [x0 + sz - 3, z0], [x0, z0 + sz - 3], [x0 + sz - 3, z0 + sz - 3]]) {
      for (let y = h; y < h + 7; y++) for (let z = tz; z < tz + 3; z++) for (let x = tx; x < tx + 3; x++) { const edge = x === tx || x === tx + 2 || z === tz || z === tz + 2; if (edge) { put(x, y, z, st.stone); mark("wall", x, y, z); } }
      put(tx + 1, h + 7, tz + 1, B.LAMP);
    }
    fill(x0 + 3, h, z0 + 3, sz - 6, sz - 6, irange(r, 4, 7));
    safe(x0 + sz - 5, h, z0 + sz - 5);
    if (chance(r, 0.6)) { put(x0 + 4, h, z0 + sz - 4, B.BOOM); put(x0 + 5, h, z0 + sz - 4, B.BOOM); }
  };
  const graveyard = (x0: number, z0: number, wd: number, dp: number, h: number) => {
    for (let z = z0 + 1; z < z0 + dp - 1; z += 3) for (let x = x0 + 1; x < x0 + wd - 1; x += 3) if (chance(r, 0.75)) tree("grave", x, h, z);
    // a crypt: a stone hut with an iron door and coffins
    const cx = x0 + wd - 7, cz = z0 + dp - 6;
    if (cx > x0 && cz > z0) {
      for (let y = h; y < h + 4; y++) for (let z = cz; z < cz + 5; z++) for (let x = cx; x < cx + 6; x++) {
        const edge = x === cx || x === cx + 5 || z === cz || z === cz + 4;
        if (!edge) { put(x, y, z, 0); continue; }
        const door = z === cz && (x === cx + 2 || x === cx + 3) && y < h + 2;
        put(x, y, z, door ? B.METAL : B.COBBLE); if (!door) mark("wall", x, y, z);
      }
      box(cx, h + 4, cz, cx + 5, h + 4, cz + 4, B.COBBLE);
      for (let k = 0; k < 2; k++) { box(cx + 1 + k * 3, h, cz + 2, cx + 2 + k * 3, h, cz + 3, B.PLANK); mark("box", cx + 1 + k * 3, h, cz + 2); mark("box", cx + 2 + k * 3, h, cz + 3); }
      safe(cx + 2, h, cz + 1 + 0);
    }
  };
  const market = (x0: number, z0: number, wd: number, dp: number, h: number) => {
    for (let z = z0 + 1; z + 4 < z0 + dp; z += 6) for (let x = x0 + 1; x + 4 < x0 + wd; x += 6) {
      if (chance(r, 0.15)) continue;
      // a stall: counter, posts, striped awning, goods
      box(x, h, z, x + 3, h, z, B.PLANK); mark("box", x, h, z); mark("box", x + 3, h, z);
      for (const [px, pz] of [[x, z], [x + 3, z], [x, z + 2], [x + 3, z + 2]]) for (let y = h; y < h + 3; y++) put(px, y, pz, B.LOG);
      for (let ax = x - 1; ax <= x + 4; ax++) for (let az = z - 1; az <= z + 2; az++) { put(ax, h + 3, az, (ax + az) % 2 ? B.ACCENT : B.ACCENT2); mark("roof", ax, h + 3, az); }
      for (let i = 0; i < 3; i++) { const gx = x + irange(r, 0, 3), gz = z + irange(r, 1, 2); if (!get(gx, h, gz)) { put(gx, h, gz, pick(r, [B.POT, B.CRATE, B.BARREL])); mark("box", gx, h, gz); } }
    }
  };
  const harbor = (x0: number, z0: number, wd: number, dp: number, h: number) => {
    // a pier of planks on log posts, barrels and crates stacked on it, a little shed
    const px = x0 + (wd >> 1);
    for (let z = z0; z < z0 + dp; z++) for (let x = px - 1; x <= px + 1; x++) { put(x, h, z, B.PLANK); if ((z - z0) % 4 === 0) for (let y = h - 3; y < h; y++) put(x, y, z, B.LOG); }
    for (let i = 0; i < 6; i++) { const x = px + (chance(r, 0.5) ? -1 : 1), z = irange(r, z0, z0 + dp - 1); put(x, h + 1, z, pick(r, [B.BARREL, B.CRATE])); mark("box", x, h + 1, z); }
    const sx = x0 + 1, sz = z0 + 1;
    if (sx + 5 < px - 2) house(sx, sz, 5, 5, h + 1, w);
  };
  const wreck = (x0: number, z0: number, h: number) => {
    // a ship lying on its side in the sand: a hull of planks, a broken mast, cargo inside
    const L = 13, Wd = 5;
    for (let z = 0; z < L; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < Wd; x++) {
      const taper = z < 2 || z > L - 3 ? 1 : 0;
      const hull = (x === 0 || x === Wd - 1 || y === 0) && x >= taper && x <= Wd - 1 - taper;
      const tilt = Math.floor(x * 0.4);
      if (hull && !(y === 3 && chance(r, 0.3))) { put(x0 + x, h + y + tilt - 1, z0 + z, z % 3 ? B.PLANK : B.LOG); mark("wall", x0 + x, h + y + tilt - 1, z0 + z); }
    }
    for (let y = 0; y < 6; y++) put(x0 + 2 + Math.floor(y * 0.5), h + 2 + y, z0 + 6, B.LOG);
    for (let i = 0; i < 6; i++) { const x = x0 + irange(r, 1, Wd - 2), z = z0 + irange(r, 2, L - 3); put(x, h, z, pick(r, [B.CRATE, B.BARREL, B.CRATE])); mark("box", x, h, z); }
    safe(x0 + 1, h, z0 + L - 4);
  };
  const mine = (x0: number, z0: number, h: number) => {
    // a timber frame in a mound, a shaft sloping down into the rock, rails, lamps, carts and side pockets
    for (let y = h; y < h + 4; y++) { put(x0, y, z0, B.LOG); put(x0 + 4, y, z0, B.LOG); }
    box(x0, h + 4, z0, x0 + 4, h + 4, z0, B.LOG);
    let y = h, z = z0;
    for (let s = 0; s < 18 && y > 4; s++) {
      for (let dy = 0; dy < 3; dy++) for (let dx = 1; dx <= 3; dx++) put(x0 + dx, y + dy, z, 0);
      put(x0 + 2, y - 1, z, B.PLANK);
      if (s % 4 === 1) { put(x0 + 1, y + 2, z, B.LAMP); }
      for (let dy = 0; dy < 3; dy++) { mark("deep", x0, y + dy, z); mark("deep", x0 + 4, y + dy, z); }
      if (s % 5 === 3) { put(x0 + 3, y, z, B.CRATE); mark("box", x0 + 3, y, z); }
      z++; if (s % 2 === 1) y--;
    }
    // a gallery at the bottom
    for (let gz = z; gz < z + 6; gz++) for (let gx = x0 - 3; gx <= x0 + 7; gx++) for (let dy = 0; dy < 3; dy++) if (V.inside(gx, y + dy, gz)) put(gx, y + dy, gz, 0);
    for (let i = 0; i < 4; i++) { const gx = irange(r, x0 - 3, x0 + 7), gz = irange(r, z, z + 5); put(gx, y, gz, pick(r, [B.CRATE, B.BARREL, B.BOOM])); mark("box", gx, y, gz); }
    for (let gx = x0 - 4; gx <= x0 + 8; gx++) for (let dy = 0; dy < 3; dy++) { mark("deep", gx, y + dy, z - 1); mark("deep", gx, y + dy, z + 6); }
    put(x0 + 2, y + 2, z + 3, B.LAMP);
  };
  const quarry = (x0: number, z0: number, wd: number, dp: number, h: number) => {
    // a stepped pit cut into the stone, a crane of logs, blocks of cut stone and boom barrels
    for (let k = 0; k < 4; k++) for (let z = z0 + k; z < z0 + dp - k; z++) for (let x = x0 + k; x < x0 + wd - k; x++) for (let y = h - 1 - k; y < HEIGHT; y++) put(x, y, z, 0);
    for (let z = z0 + 4; z < z0 + dp - 4; z++) for (let x = x0 + 4; x < x0 + wd - 4; x++) mark("deep", x, h - 6, z);
    for (let i = 0; i < 6; i++) { const x = irange(r, x0 + 1, x0 + wd - 2), z = irange(r, z0 + 1, z0 + dp - 2), y = V.top(x, z); put(x, y, z, pick(r, [B.STONE, B.GRANITE, B.CRATE])); mark("nature", x, y, z); }
    for (let y = h; y < h + 6; y++) put(x0 - 1, y, z0 - 1, B.LOG);
    for (let x = x0 - 1; x < x0 + 4; x++) put(x, h + 6, z0 - 1, B.LOG);
    put(x0 + 3, h + 5, z0 - 1, B.METAL);
    if (chance(r, 0.6)) { const x = x0 + (wd >> 1), z = z0 + (dp >> 1); put(x, V.top(x, z), z, B.BOOM); }
  };
  const pagoda = (x0: number, z0: number, h: number) => {
    let sz = 9, y = h;
    for (let tier = 0; tier < 3; tier++) {
      const o = tier;
      for (let yy = y; yy < y + 3; yy++) for (let z = z0 + o; z < z0 + sz - o; z++) for (let x = x0 + o; x < x0 + sz - o; x++) {
        const edge = x === x0 + o || x === x0 + sz - 1 - o || z === z0 + o || z === z0 + sz - 1 - o;
        if (!edge) { put(x, yy, z, 0); continue; }
        const win = (x + z) % 3 === 0 && yy === y + 1;
        put(x, yy, z, win ? B.WINDOW : (x === x0 + o || x === x0 + sz - 1 - o) && (z === z0 + o || z === z0 + sz - 1 - o) ? B.LOG : B.PLANK); if (!win) mark("wall", x, yy, z);
      }
      for (let z = z0 + o - 1; z <= z0 + sz - o; z++) for (let x = x0 + o - 1; x <= x0 + sz - o; x++) { put(x, y + 3, z, B.ROOF); mark("roof", x, y + 3, z); }
      fill(x0 + o, y, z0 + o, sz - 2 * o, sz - 2 * o, 2);
      y += 4;
    }
    put(x0 + 4, y, z0 + 4, B.GILDED); put(x0 + 4, y + 1, z0 + 4, B.LAMP);
    sz = 0; void sz;
  };
  const saloon = (x0: number, z0: number, h: number) => {
    house(x0, z0, 8, 7, h, w, 2);
    for (let x = x0 - 1; x <= x0 + 8; x++) for (let y = h + 8; y < h + 10; y++) { put(x, y, z0, B.PLANK); mark("wall", x, y, z0); }
    safe(x0 + 5, h, z0 + 4);
  };
  const longhouse = (x0: number, z0: number, h: number) => {
    const wd = 7, dp = 13;
    for (let y = h; y < h + 3; y++) for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) {
      const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
      if (!edge) { put(x, y, z, 0); continue; }
      const door = z === z0 && x === x0 + 3 && y < h + 2;
      put(x, y, z, door ? 0 : B.LOG); if (!door) mark("wall", x, y, z);
    }
    for (let k = 0; k < 4; k++) for (let z = z0 - 1; z <= z0 + dp; z++) { put(x0 - 1 + k, h + 3 + k, z, B.ROOF); put(x0 + wd - k, h + 3 + k, z, B.ROOF); mark("roof", x0 + k, h + 3 + k, z); }
    for (let z = z0 - 1; z <= z0 + dp; z++) put(x0 + 3, h + 6, z, B.ROOF);
    fill(x0, h, z0, wd, dp, 6);
    for (let k = 0; k < 2; k++) { const rx = x0 - 3, rz = z0 + 3 + k * 6; for (let y = h; y < h + 3; y++) { put(rx, y, rz, B.STONE); mark("wall", rx, y, rz); } }
  };
  const tents = (x0: number, z0: number, h: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const tx = x0 + i * 6, tz = z0;
      for (let k = 0; k < 3; k++) for (let z = tz; z < tz + 4; z++) { put(tx + k, h + k, z, B.ACCENT); put(tx + 4 - k, h + k, z, B.ACCENT); }
      for (let z = tz; z < tz + 4; z++) put(tx + 2, h + 3, z, B.ACCENT2);
      put(tx + 2, h, tz + 2, B.CRATE); mark("box", tx + 2, h, tz + 2);
    }
  };
  const farmField = (x0: number, z0: number, wd: number, dp: number, h: number) => {
    for (let z = z0; z < z0 + dp; z++) for (let x = x0; x < x0 + wd; x++) {
      if (x === x0 || z === z0 || x === x0 + wd - 1 || z === z0 + dp - 1) { if ((x + z) % 2 === 0) put(x, h, z, B.PLANK); continue; }
      put(x, h - 1, z, B.SOIL); if (z % 2 === 0) { put(x, h, z, B.LEAVES2); } mark("ground", x, h - 2, z);
    }
  };

  // ---------------------------------------------------------------- the zones
  const zN = plan.zones.length;
  const cols = zN === 4 ? 2 : 3, rows = Math.ceil(zN / cols);
  const top0 = 14; // the camp strip at the front stays free
  const zones: ZoneArea[] = [];
  for (let i = 0; i < zN; i++) {
    const cx = i % cols, cz = Math.floor(i / cols);
    const x0 = Math.floor(4 + (cx * (S - 8)) / cols), x1 = Math.floor(4 + ((cx + 1) * (S - 8)) / cols);
    const z0 = Math.floor(top0 + (cz * (S - top0 - 4)) / rows), z1 = Math.floor(top0 + ((cz + 1) * (S - top0 - 4)) / rows);
    zones.push({ name: plan.zones[i].name, site: plan.zones[i].site, x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 });
    spots.push({ wall: [], box: [], roof: [], nature: [], safe: [], ground: [], deep: [] });
  }
  for (let z = 0; z < 12; z++) for (let x = camp.x - 9; x <= camp.x + 9; x++) if (x >= 0 && x < S) used[z * S + x] = 1;
  // the grand vault's zone: the one furthest from camp; its middle is kept for the landmark
  let vz = 0;
  for (let i = 1; i < zN; i++) if (Math.hypot(zones[i].cx - camp.x, zones[i].cz - camp.z) > Math.hypot(zones[vz].cx - camp.x, zones[vz].cz - camp.z) + (r() - 0.5) * 6) vz = i;
  const VZ = zones[vz];
  const vaultX = Math.floor(VZ.cx) - 4, vaultZ = Math.floor(VZ.cz) - 4;
  for (let z = vaultZ - 2; z < vaultZ + 11; z++) for (let x = vaultX - 2; x < vaultX + 11; x++) if (x >= 0 && z >= 0 && x < S && z < S) used[z * S + x] = 1;

  for (let i = 0; i < zN; i++) {
    zoneNow = i;
    const Z = zones[i], ww = w2 && i % 2 === 1 ? w2 : w;
    const zw = Z.x1 - Z.x0, zd = Z.z1 - Z.z0;
    const place = (wd: number, dp: number) => plot(Z.x0, Z.z0, Z.x1, Z.z1, wd, dp, 40);
    switch (Z.site) {
      case "village": case "longhouse": case "saloon": case "manor": {
        const count = Z.site === "manor" ? 1 : irange(r, 3, 5);
        for (let k = 0; k < count; k++) {
          const big = Z.site === "manor", wd = big ? 11 : irange(r, 6, 8), dp = big ? 9 : irange(r, 5, 7);
          const p = Z.site === "longhouse" ? place(9, 15) : Z.site === "saloon" ? place(10, 9) : place(wd + 2, dp + 2); if (!p) continue;
          if (Z.site === "longhouse") longhouse(p[0] + 1, p[1] + 1, level(p[0], p[1], 9, 15));
          else if (Z.site === "saloon") saloon(p[0] + 1, p[1] + 1, level(p[0], p[1], 10, 9));
          else { const h = level(p[0], p[1], wd + 2, dp + 2); house(p[0] + 1, p[1] + 1, wd, dp, h, ww, big ? 2 : chance(r, 0.25) ? 2 : 1); if (big) { safe(p[0] + 3, h, p[1] + 3); fill(p[0] + 1, h, p[1] + 1, wd, dp, 4); } }
        }
        if (Z.site === "manor") { const p = place(9, 9); if (p) graveyard(p[0], p[1], 9, 9, level(p[0], p[1], 9, 9)); }
        // a well in the square
        const p = place(3, 3); if (p) { const h = level(p[0], p[1], 3, 3); for (const [dx, dz] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]]) { put(p[0] + dx, h, p[1] + dz, B.COBBLE); mark("wall", p[0] + dx, h, p[1] + dz); } for (let y = h - 4; y <= h; y++) put(p[0] + 1, y, p[1] + 1, 0); mark("deep", p[0] + 1, h - 5, p[1] + 1); }
        break;
      }
      case "farm": { const p = place(11, 9); if (p) barn(p[0] + 1, p[1] + 1, level(p[0], p[1], 11, 9)); const f = place(10, 8); if (f) farmField(f[0], f[1], 10, 8, level(f[0], f[1], 10, 8)); const g = place(5, 5); if (g) hut(g[0], g[1], level(g[0], g[1], 5, 5)); break; }
      case "orchard": { for (let k = 0; k < 10; k++) { const p = place(3, 3); if (p) tree(pick(r, ww.props.filter((pp) => ["oak", "cherry", "palm", "jungleTree", "pine"].includes(pp)).concat(["oak"])), p[0] + 1, groundAt(p[0] + 1, p[1] + 1), p[1] + 1); } const g = place(5, 5); if (g) hut(g[0], g[1], level(g[0], g[1], 5, 5)); break; }
      case "ruins": { for (let k = 0; k < 3; k++) { const wd = irange(r, 6, 10), dp = irange(r, 6, 9); const p = place(wd, dp); if (p) ruins(p[0], p[1], wd, dp, level(p[0], p[1], wd, dp)); } for (let k = 0; k < 3; k++) { const p = place(3, 3); if (p) statue(p[0] + 1, level(p[0], p[1], 3, 3), p[1] + 1, chance(r, 0.4)); } break; }
      case "statues": { for (let k = 0; k < 6; k++) { const p = place(4, 3); if (p) statue(p[0] + 1, level(p[0], p[1], 4, 3), p[1] + 1, chance(r, 0.6)); } const p = place(9, 9); if (p) ruins(p[0], p[1], 9, 9, level(p[0], p[1], 9, 9)); break; }
      case "pyramid": { const sz = Math.min(19, Math.min(zw, zd) - 4) | 1; const p = place(sz, sz); if (p) pyramid(p[0], p[1], sz, level(p[0], p[1], sz, sz)); for (let k = 0; k < 2; k++) { const q = place(3, 3); if (q) statue(q[0] + 1, level(q[0], q[1], 3, 3), q[1] + 1, true); } break; }
      case "temple": case "pagoda": { if (Z.site === "pagoda") { const p = place(11, 11); if (p) pagoda(p[0] + 1, p[1] + 1, level(p[0], p[1], 11, 11)); } else { const sz = Math.min(15, Math.min(zw, zd) - 4); const p = place(sz, sz); if (p) temple(p[0], p[1], sz, level(p[0], p[1], sz, sz)); } const q = place(8, 7); if (q) ruins(q[0], q[1], 8, 7, level(q[0], q[1], 8, 7)); break; }
      case "oasis": { const p = place(9, 9); if (p) { const h = level(p[0], p[1], 9, 9); for (let z = p[1] + 2; z < p[1] + 7; z++) for (let x = p[0] + 2; x < p[0] + 7; x++) { put(x, h - 1, z, 0); put(x, h - 2, z, B.SAND); mark("ground", x, h - 3, z); } } for (let k = 0; k < 5; k++) { const q = place(3, 3); if (q) tree("palm", q[0] + 1, groundAt(q[0] + 1, q[1] + 1), q[1] + 1); } const t = place(14, 6); if (t) tents(t[0], t[1] + 1, level(t[0], t[1], 14, 6), 2); break; }
      case "market": { const wd = Math.min(20, zw - 4), dp = Math.min(16, zd - 4); const p = place(wd, dp); if (p) market(p[0], p[1], wd, dp, level(p[0], p[1], wd, dp)); break; }
      case "harbor": { const p = place(12, Math.min(18, zd - 4)); if (p) harbor(p[0], p[1], 12, Math.min(18, zd - 4), level(p[0], p[1], 12, Math.min(18, zd - 4))); const q = place(7, 6); if (q) house(q[0] + 1, q[1] + 1, 5, 4, level(q[0], q[1], 7, 6), ww); break; }
      case "wreck": { const p = place(7, 15); if (p) wreck(p[0] + 1, p[1] + 1, level(p[0], p[1], 7, 15)); const q = place(7, 15); if (q && chance(r, 0.5)) wreck(q[0] + 1, q[1] + 1, level(q[0], q[1], 7, 15)); break; }
      case "mine": { const p = place(6, 24); if (p) mine(p[0] + 1, p[1] + 1, level(p[0], p[1], 6, 4)); const q = place(10, 10); if (q) quarry(q[0], q[1], 10, 10, groundAt(q[0] + 5, q[1] + 5)); break; }
      case "quarry": { const wd = Math.min(16, zw - 4), dp = Math.min(14, zd - 4); const p = place(wd, dp); if (p) quarry(p[0], p[1], wd, dp, groundAt(p[0] + (wd >> 1), p[1] + (dp >> 1))); const q = place(6, 24); if (q && chance(r, 0.5)) mine(q[0] + 1, q[1] + 1, level(q[0], q[1], 6, 4)); break; }
      case "fort": { const sz = Math.min(17, Math.min(zw, zd) - 4); const p = place(sz, sz); if (p) fort(p[0], p[1], sz, level(p[0], p[1], sz, sz)); break; }
      case "graveyard": { const wd = Math.min(18, zw - 4), dp = Math.min(16, zd - 4); const p = place(wd, dp); if (p) graveyard(p[0], p[1], wd, dp, level(p[0], p[1], wd, dp)); break; }
      case "camp": { const t = place(20, 6); if (t) tents(t[0] + 1, t[1] + 1, level(t[0], t[1], 20, 6), 3); for (let k = 0; k < 3; k++) { const wd = irange(r, 4, 7); const p = place(wd, wd); if (p) quarry(p[0], p[1], wd, wd, groundAt(p[0] + 2, p[1] + 2)); } break; }
    }
    // props across the zone
    const nP = Math.round(zw * zd * 0.01);
    for (let k = 0; k < nP; k++) {
      const x = irange(r, Z.x0 + 1, Z.x1 - 2), z = irange(r, Z.z0 + 1, Z.z1 - 2);
      if (used[z * S + x]) continue;
      const h = groundAt(x, z);
      if (liquid && h <= sea + 1) continue;
      tree(pick(r, ww.props), x, h, z);
      used[z * S + x] = 1;
    }
    // loose crates and pots: hiding places (mostly empty)
    for (let k = 0; k < Math.round(4 + zw * zd * 0.004); k++) {
      const x = irange(r, Z.x0 + 1, Z.x1 - 2), z = irange(r, Z.z0 + 1, Z.z1 - 2);
      if (used[z * S + x]) continue;
      const h = V.top(x, z);
      if (h <= 1 || h >= HEIGHT - 2 || (liquid && h <= sea + 1)) continue;
      const id = pick(r, [B.CRATE, B.POT, B.BARREL, B.CRATE, B.HAY]);
      put(x, h, z, id); mark("box", x, h, z);
      if (chance(r, 0.25)) { put(x, h + 1, z, id); mark("box", x, h + 1, z); }
      used[z * S + x] = 1;
    }
    // the ground and the rock below: any column in the zone
    for (let k = 0; k < 60; k++) {
      const x = irange(r, Z.x0 + 1, Z.x1 - 2), z = irange(r, Z.z0 + 1, Z.z1 - 2);
      const top = V.top(x, z);
      if (top < 5 || (liquid && groundAt(x, z) <= sea)) continue;
      const deep = 1 + irange(r, 0, Math.round(2 + d * 4 + (plan.mods.includes("deep") ? 3 : 0)));
      mark("ground", x, Math.min(top - 1 - deep, groundAt(x, z) - 1 - deep), z);
      mark("deep", x, irange(r, 2, 6), z);
    }
  }

  // ---------------------------------------------------------------- the grand vault
  // a buried room of iron lined with gold-steel, the Grand Diamond Chest inside, under a landmark (a tall statue)
  const vh = level(vaultX - 1, vaultZ - 1, 11, 11);
  const thick = d > 0.6 ? 2 : 1;
  const vy0 = Math.max(3, vh - 10);
  for (let y = vy0; y < vy0 + 6 + thick; y++) for (let z = vaultZ - thick; z < vaultZ + 9 + thick; z++) for (let x = vaultX - thick; x < vaultX + 9 + thick; x++) {
    const inner = x >= vaultX && x < vaultX + 9 && z >= vaultZ && z < vaultZ + 9 && y > vy0 && y < vy0 + 5;
    const shell = x === vaultX - thick || x === vaultX + 8 + thick || z === vaultZ - thick || z === vaultZ + 8 + thick || y === vy0 || y === vy0 + 5 + thick - 1;
    put(x, y, z, inner ? 0 : shell ? B.VAULT : B.METAL);
  }
  for (let y = vy0 + 6 + thick; y < vh; y++) for (let z = vaultZ - thick; z < vaultZ + 9 + thick; z++) for (let x = vaultX - thick; x < vaultX + 9 + thick; x++) if (get(x, y, z) === 0 && y < vh - 1) put(x, y, z, midId);
  const chest = { x: vaultX + 3, y: vy0 + 1, z: vaultZ + 3, zone: vz, mark: { x: vaultX + 4.5, y: vh + 9, z: vaultZ + 4.5 } };
  box(chest.x, chest.y, chest.z, chest.x + 2, chest.y + 1, chest.z + 2, B.GRAND);
  for (const [lx, lz] of [[vaultX, vaultZ], [vaultX + 8, vaultZ], [vaultX, vaultZ + 8], [vaultX + 8, vaultZ + 8]]) { put(lx, vy0 + 1, lz, B.CRYSTAL); put(lx, vy0 + 4, lz, B.LAMP); }
  // the landmark above: a tall gilded statue on a plinth
  box(vaultX + 2, vh, vaultZ + 2, vaultX + 6, vh, vaultZ + 6, style(w).stone);
  for (let y = vh + 1; y < vh + 8; y++) for (let z = vaultZ + 3; z <= vaultZ + 5; z++) for (let x = vaultX + 3; x <= vaultX + 5; x++) if (y < vh + 3 || (x === vaultX + 4 || z === vaultZ + 4)) put(x, y, z, y > vh + 5 ? B.GILDED : B.MARBLE);
  put(vaultX + 4, vh + 8, vaultZ + 4, B.LAMP);

  // ---------------------------------------------------------------- the camp
  const ch = level(camp.x - 6, 1, 13, 9, GROUND);
  for (let z = 1; z < 10; z++) for (let x = camp.x - 6; x <= camp.x + 6; x++) put(x, ch - 1, z, (x + z) % 2 ? B.PATH : B.COBBLE);
  zoneNow = 0;
  tents(camp.x - 6, 6, ch, 1); tents(camp.x + 2, 6, ch, 1);
  const supply = { x: camp.x - 3, y: ch, z: 3 };
  box(supply.x, ch, supply.z, supply.x + 1, ch, supply.z, B.METAL);
  put(supply.x, ch + 1, supply.z, B.LAMP); put(supply.x + 1, ch + 1, supply.z, B.ACCENT2);
  for (let y = ch; y < ch + 6; y++) put(camp.x + 4, y, 2, B.LOG);
  put(camp.x + 5, ch + 5, 2, B.ACCENT); put(camp.x + 6, ch + 5, 2, B.ACCENT); put(camp.x + 5, ch + 4, 2, B.ACCENT2); put(camp.x + 6, ch + 4, 2, B.ACCENT2);
  const spawn = { x: camp.x + 0.5, y: ch, z: 4.5, yaw: 0 };

  // ---------------------------------------------------------------- hiding the hoard
  const treasures: Treasure[] = [];
  const cell = new Map<number, number>();
  hide(r, plan, zones, spots, V, cell, treasures, chest, d, tools);

  // ---------------------------------------------------------------- guardians, urns, pickups
  const guards: DigSite["guards"] = [];
  const pickGuard = () => { const list = plan.guards; let s = 0; for (const g of list) s += g.w; let x = r() * s; for (const g of list) { x -= g.w; if (x <= 0) return g.kind; } return list[0].kind; };
  for (let i = 0; i < plan.guardCount; i++) {
    const zi = i % zN, Z = zones[zi];
    const x = range(r, Z.x0 + 2, Z.x1 - 2), z = range(r, Z.z0 + 2, Z.z1 - 2);
    guards.push({ kind: pickGuard(), x, z, zone: zi });
  }
  const urns: DigSite["urns"] = [];
  for (let i = 0; i < plan.urns; i++) {
    const zi = (i * 3 + 1) % zN, Z = zones[zi];
    for (let t = 0; t < 12; t++) {
      const x = irange(r, Z.x0 + 2, Z.x1 - 3), z = irange(r, Z.z0 + 2, Z.z1 - 3), y = V.top(x, z);
      if (y <= 2 || y >= HEIGHT - 2 || (liquid && y <= sea + 1) || cell.has(V.idx(x, y - 1, z))) continue;
      put(x, y, z, B.URN); urns.push({ x, y, z, zone: zi, alive: true }); break;
    }
  }
  const pickups: DigSite["pickups"] = [];
  const add = (kind: PickupKind, x: number, z: number) => {
    const ix = clamp(Math.floor(x), 1, S - 2), iz = clamp(Math.floor(z), 1, S - 2);
    const y = V.top(ix, iz);
    if (y >= HEIGHT - 2 || (liquid && y <= sea + 1)) return;
    pickups.push({ kind, x: ix + 0.5, y: y + 0.6, z: iz + 0.5 });
  };
  for (const Z of zones) {
    const ra = () => [range(r, Z.x0 + 1, Z.x1 - 1), range(r, Z.z0 + 1, Z.z1 - 1)] as const;
    for (let k = 0; k < 3; k++) { let [x, z] = ra(); const a = r() * Math.PI * 2; for (let c = 0; c < 5; c++) { add("coin", x, z); x += Math.cos(a) * 1.4; z += Math.sin(a) * 1.4; } }
    { const [x, z] = ra(); add("bullets", x, z); }
    if (tools.shotgun && chance(r, 0.7)) { const [x, z] = ra(); add("shells", x, z); }
    if (tools.rocket && chance(r, 0.5)) { const [x, z] = ra(); add("rockets", x, z); }
    if (tools.laser && chance(r, 0.4)) { const [x, z] = ra(); add("cells", x, z); }
    if (chance(r, 0.6)) { const [x, z] = ra(); add("dynamite", x, z); }
    if (chance(r, 0.6)) { const [x, z] = ra(); add("health", x, z); }
    if (chance(r, 0.45)) { const [x, z] = ra(); add("power", x, z); }
  }

  V.dirty.clear();
  for (let i = 0; i < V.cx * V.cz; i++) V.dirty.add(i);
  return { vox: V, size: S, spawn, supply, liquidY: liquid ? sea + 0.62 : -1, zones, treasures, cell, chest, guards, urns, pickups, center: { x: S / 2, z: S / 2 }, ground: H };
}

/**
 * The hiding algorithm: spread the hoard over the zones, pick each piece's kind of hiding place by what it is and how
 * hard the site is, and take a free spot of that kind at least two blocks from any other treasure. A spot must still
 * be a breakable block when we get to it (bedrock, air and the grand chest are skipped). If a zone has no spot of the
 * wanted kind left, it falls back through the other kinds, ending with plain ground (always plenty).
 */
function hide(r: Rng, plan: StagePlan, zones: ZoneArea[], spots: Record<Hide, number[]>[], V: Voxels, cell: Map<number, number>, out: Treasure[], chest: { x: number; y: number; z: number }, d: number, tools: { rocket: boolean; laser: boolean }) {
  const kinds: TreasureKind[] = [...Array(plan.gold).fill("gold"), ...Array(plan.diamonds).fill("diamond"), ...Array(plan.maps).fill("map")];
  shuffle(r, kinds);
  const zN = zones.length;
  const order = shuffle(r, Array.from({ length: zN }, (_, i) => i));
  const deep = plan.mods.includes("deep") ? 0.12 : 0;
  // iron safes need a rocket, the laser or dynamite: dynamite is always around (pickups, crates, the camp), so they're fair game
  void tools;
  const weights = (k: TreasureKind): [Hide, number][] => k === "gold"
    ? [["box", 0.3], ["wall", 0.2], ["ground", 0.24 + deep], ["nature", 0.1], ["roof", 0.06], ["deep", 0.04 + d * 0.1 + deep], ["safe", 0.02 + d * 0.06]]
    : k === "diamond"
      ? [["deep", 0.26 + deep], ["safe", 0.12 + d * 0.12], ["wall", 0.16], ["ground", 0.14 + deep], ["box", 0.12], ["nature", 0.08], ["roof", 0.06]]
      : [["box", 0.4], ["wall", 0.3], ["roof", 0.15], ["ground", 0.15]];
  const taken: number[] = [];
  const near = (x: number, y: number, z: number) => { for (let i = 0; i < taken.length; i += 3) if (Math.abs(taken[i] - x) < 2 && Math.abs(taken[i + 1] - y) < 2 && Math.abs(taken[i + 2] - z) < 2) return true; return false; };
  const inChest = (x: number, y: number, z: number) => x >= chest.x - 3 && x <= chest.x + 5 && z >= chest.z - 3 && z <= chest.z + 5 && y >= chest.y - 3 && y <= chest.y + 6;
  const ok = (x: number, y: number, z: number) => {
    const id = V.get(x, y, z);
    return id !== 0 && id !== B.BEDROCK && id !== B.GRAND && id !== B.URN && id !== B.BOOM && id !== B.LAMP && !inChest(x, y, z) && !near(x, y, z) && !cell.has(V.idx(x, y, z));
  };
  const FALLBACK: Hide[] = ["box", "wall", "nature", "roof", "deep", "safe", "ground"];
  kinds.forEach((kind, i) => {
    const zi = order[i % zN];
    const S = spots[zi];
    // the kind of hiding place, by weight
    const ws = weights(kind);
    let total = 0; for (const [, w] of ws) total += w;
    let x = r() * total, want: Hide = ws[0][0];
    for (const [h, w] of ws) { x -= w; if (x <= 0) { want = h; break; } }
    const tryKind = (h: Hide) => {
      const list = S[h];
      const n = list.length / 3;
      if (!n) return false;
      for (let t = 0; t < 14; t++) {
        const k = Math.floor(r() * n);
        const px = list[k * 3], py = list[k * 3 + 1], pz = list[k * 3 + 2];
        if (!ok(px, py, pz)) continue;
        out.push({ kind, x: px, y: py, z: pz, zone: zi, hide: h, found: false });
        cell.set(V.idx(px, py, pz), out.length - 1);
        taken.push(px, py, pz);
        return true;
      }
      return false;
    };
    if (tryKind(want)) return;
    for (const h of FALLBACK) if (h !== want && tryKind(h)) return;
    // last resort: any column of the zone, a block or two under the turf
    const Z = zones[zi];
    for (let t = 0; t < 40; t++) {
      const px = irange(r, Z.x0 + 1, Z.x1 - 2), pz = irange(r, Z.z0 + 1, Z.z1 - 2), py = V.top(px, pz) - 2;
      if (py > 1 && ok(px, py, pz)) { out.push({ kind, x: px, y: py, z: pz, zone: zi, hide: "ground", found: false }); cell.set(V.idx(px, py, pz), out.length - 1); taken.push(px, py, pz); return; }
    }
  });
}
