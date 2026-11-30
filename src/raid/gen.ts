// Builds a raid map from its plan (seeded, so stage n is the same for everyone).
//
// The map is a walled compound: the camp at the front, then a chain of zones laid out like a snake (left to right, then
// back), each a walled arena of fortified ramparts, and across the back the widest zone of all, where the rift (or the
// boss) waits. Each zone is sealed from the next by an energy gate that opens when the zone's target is done. Inside,
// every zone is built as its kind of place from blocks — a village of houses, a farm, a fort, ruins, a pyramid, a
// temple, a quarry, a mine, a graveyard, a market, docks and a shipwreck, an orchard, a pagoda, a saloon street, a
// longhouse — with crates, barrels and pots to blast open for coins, ammo, grenades and medkits, boom barrels, and
// cover everywhere (all of it breakable). Then the zone's target is placed: monster nests on open ground, the beacon
// core on a platform in the middle, iron cages with captives, power cells (some out in the open, some inside the
// buildings — blast your way in), the capture ring, or the rift itself: a towering frame of obsidian around a swirl of
// light, held open by anchors. Weapon crates with power weapons, grenades and medkits are scattered on the way.
import { B } from "./blocks";
import { Voxels } from "./voxels";
import type { StagePlan, Objective } from "./stages";
import { WORLDS, type Prop, type Site, type World } from "./worlds";
import type { PowerGun } from "./gear";
import { chance, clamp, fbm, irange, makeRng, noise2, pick, range } from "./util";

export type PickupKind = "coin" | "gem" | "ammo" | "grenade" | "health" | "cell" | "crate" | "power";
type Hide = "wall" | "box" | "roof" | "nature" | "safe" | "ground" | "deep";
export interface Gate { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; from: number; to: number; open: boolean }
export interface ZoneArea {
  name: string; site: Site; obj: Objective; x0: number; z0: number; x1: number; z1: number; cx: number; cz: number;
  /** where you come in (just inside the gate from the zone before) */
  entry: { x: number; z: number };
  /** monster spawn spots, spread around the zone */
  spawns: { x: number; z: number }[];
}
export interface Nest { x: number; y: number; z: number; zone: number; hp: number; maxHp: number; cells: number[]; alive: boolean; anchor: boolean; t: number }
export interface Cage { x: number; y: number; z: number; zone: number; freed: boolean }
export interface PowerCell { x: number; y: number; z: number; zone: number; taken: boolean }
export interface RaidMap {
  vox: Voxels; size: number;
  spawn: { x: number; y: number; z: number; yaw: number };
  supply: { x: number; y: number; z: number };
  liquidY: number;
  zones: ZoneArea[];
  gates: Gate[];
  nests: Nest[]; cages: Cage[]; cells: PowerCell[];
  cores: { x: number; y: number; z: number; zone: number }[];
  rings: { x: number; y: number; z: number; zone: number; r: number }[];
  rift: { x: number; y: number; z: number; cells: number[] };
  /** weapon crates: a power weapon inside */
  crates: { x: number; y: number; z: number; zone: number; gun: PowerGun; taken: boolean }[];
  pickups: { kind: PickupKind; x: number; y: number; z: number }[];
  /** where the light beam points (the next target), for the renderer */
  beacon: { x: number; y: number; z: number };
  center: { x: number; z: number };
  ground: Int16Array;
}

export const HEIGHT = 46;
const GROUND = 13;
const WALL = 4;

export function buildRaid(plan: StagePlan): RaidMap {
  const w = WORLDS.find((x) => x.id === plan.world)!;
  const w2 = plan.blend ? WORLDS.find((x) => x.id === plan.blend)! : null;
  const r = makeRng(plan.seed);
  const S = plan.size, d = plan.difficulty;
  const V = new Voxels(S, HEIGHT, S);
  const n = noise2(plan.seed ^ 0x5bd1e995), n2 = noise2(plan.seed ^ 0x27d4eb2f);
  const used = new Uint8Array(S * S); // footprints already taken
  const H = new Int16Array(S * S); // ground height per column (the first air above the turf)
  const liquid = false; // the compound is walled: the sea (or lava) lies outside it
  const sea = GROUND - 3;
  const idOf = (k: string) => ({ soil: B.SOIL, sand: B.SAND, clay: B.CLAY, gravel: B.GRAVEL, stone: B.STONE, sandstone: B.SANDSTONE, cobble: B.COBBLE, granite: B.GRANITE, obsidian: B.OBSIDIAN } as Record<string, number>)[k];
  const softId = idOf(w.under.soft), midId = idOf(w.under.mid), deepId = idOf(w.under.deep);
  void n2;

  // ---------------------------------------------------------------- ground
  const camp = { x: Math.floor(S / 2), z: 6 };
  const hill = 1.8 + d * 1.6;
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    let h = GROUND + Math.round((fbm(n, x * 0.05, z * 0.05, 3) - 0.4) * hill * 2);
    if (z < 16) h = GROUND;
    h = clamp(h, 8, HEIGHT - 22);
    H[z * S + x] = h;
    V.data[V.idx(x, 0, z)] = B.BEDROCK;
    for (let y = 1; y < h; y++) {
      let id = y < 4 ? deepId : y < h - 4 ? midId : softId;
      if (id === midId && n(x * 0.2 + y, z * 0.2) > 0.82) id = deepId;
      V.data[V.idx(x, y, z)] = id;
    }
    if (h > 1) V.data[V.idx(x, h - 1, z)] = B.TOP;
  }

  // ---------------------------------------------------------------- helpers
  const put = (x: number, y: number, z: number, id: number) => { if (x >= 0 && z >= 0 && x < S && z < S && y > 0 && y < HEIGHT) V.data[V.idx(x, y, z)] = id; };
  const get = (x: number, y: number, z: number) => V.get(x, y, z);
  const groundAt = (x: number, z: number) => H[clamp(z, 0, S - 1) * S + clamp(x, 0, S - 1)];
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
  // spots by kind, per zone (walls, crates, safes...): power cells are tucked next to them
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
    wall: ({ dunes: B.SANDSTONE, harbor: B.PLANK, glacier: B.LOG, wildwood: B.COBBLE, magma: B.BRICK, fungal: B.PLANK, nightfall: B.BRICK, prism: B.COBBLE, blossom: B.PLANK, redrock: B.PLANK, frostfang: B.LOG, abyss: B.MARBLE, sugar: B.BRICK, gearworks: B.BRICK, lunar: B.METAL, skyhold: B.MARBLE, dragonspine: B.PLANK, neonpunk: B.BRICK, throne: B.BRICK } as Record<string, number>)[ww.id] ?? B.BRICK,
    stone: ({ dunes: B.SANDSTONE, abyss: B.MARBLE, skyhold: B.MARBLE, redrock: B.SANDSTONE, wildwood: B.COBBLE, throne: B.COBBLE } as Record<string, number>)[ww.id] ?? B.COBBLE,
    pillar: ({ dunes: B.SANDSTONE, abyss: B.MARBLE, skyhold: B.MARBLE, throne: B.OBSIDIAN, blossom: B.LOG, dragonspine: B.LOG, frostfang: B.LOG, glacier: B.LOG, harbor: B.LOG } as Record<string, number>)[ww.id] ?? B.STONE,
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
  /** a marble column, or a blocky statue on a plinth */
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
    // crates, barrels, pots and hay along the walls inside: cover, and loot when blasted open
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
  /** an iron safe (2×2×2): only blasts get in */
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
    const mat = w.id === "wildwood" || w.id === "throne" ? style(w).stone : B.SANDSTONE;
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


  // ---------------------------------------------------------------- the zones: a snake of walled arenas, the rift across the back
  const zN = plan.zones.length, reg = zN - 1;
  const campD = 16;
  const finalD = Math.max(34, Math.round(S * 0.3));
  const rowsN = Math.ceil(reg / 3);
  const rowD = Math.floor((S - 1 - campD - finalD) / rowsN);
  const zones: ZoneArea[] = [];
  const mk = (i: number, x0: number, z0: number, x1: number, z1: number): ZoneArea => ({
    name: plan.zones[i].name, site: plan.zones[i].site, obj: plan.zones[i].obj, x0, z0, x1, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, entry: { x: (x0 + x1) / 2, z: z0 + 3 }, spawns: [],
  });
  {
    let k = 0;
    for (let row = 0; row < rowsN; row++) {
      const inRow = Math.min(3, reg - k);
      const z0 = campD + row * rowD, z1 = row === rowsN - 1 ? S - 1 - finalD : z0 + rowD;
      for (let c = 0; c < inRow; c++, k++) {
        const col = row % 2 === 0 ? c : inRow - 1 - c;
        const x0 = Math.floor((col * (S - 1)) / inRow), x1 = Math.floor(((col + 1) * (S - 1)) / inRow);
        zones.push(mk(k, x0, z0, x1, z1));
      }
    }
    zones.push(mk(reg, 0, S - 1 - finalD, S - 1, S - 1));
  }
  for (let i = 0; i < zN; i++) spots.push({ wall: [], box: [], roof: [], nature: [], safe: [], ground: [], deep: [] });
  const groundTop = (x: number, z: number) => H[clamp(z, 0, S - 1) * S + clamp(x, 0, S - 1)];
  /** a rampart line along a zone's border, down to the floor layer so nothing can topple it, with crenellations on top */
  const rampart = (x: number, z: number) => {
    const h = groundTop(x, z), top = h + WALL + ((x + z) % 2 === 0 ? 1 : 0);
    for (let y = 1; y < top; y++) V.data[V.idx(x, y, z)] = B.RAMPART;
    for (let y = top; y < HEIGHT; y++) V.data[V.idx(x, y, z)] = 0;
    used[z * S + x] = 1;
  };
  const border = (x0: number, z0: number, x1: number, z1: number) => {
    for (let x = x0; x <= x1; x++) { rampart(x, z0); rampart(x, z1); }
    for (let z = z0; z <= z1; z++) { rampart(x0, z); rampart(x1, z); }
  };
  border(0, 0, S - 1, campD);
  for (const Z of zones) border(Z.x0, Z.z0, Z.x1, Z.z1);
  // a gate (or an opening) through a wall: flat ground on both sides, three blocks wide, four tall
  const gates: Gate[] = [];
  const opening = (gx: number, gz: number, alongX: boolean, from: number, to: number, sealed: boolean) => {
    const xs = alongX ? [gx - 1, gx, gx + 1] : [gx], zs = alongX ? [gz] : [gz - 1, gz, gz + 1];
    let h = 0; for (const x of xs) for (const z of zs) h = Math.max(h, groundTop(x, z));
    h = clamp(h, 8, HEIGHT - 12);
    // level an approach on both sides
    for (let a = -3; a <= 3; a++) for (let b = -2; b <= 2; b++) {
      const x = alongX ? gx + b : gx + a, z = alongX ? gz + a : gz + b;
      if (x <= 0 || z <= 0 || x >= S - 1 || z >= S - 1 || (a === 0 && Math.abs(b) <= 1)) continue;
      if (V.get(x, 1, z) === B.RAMPART) continue;
      for (let y = 1; y < HEIGHT; y++) V.data[V.idx(x, y, z)] = y < h - 1 ? midId : y === h - 1 ? B.PATH : 0;
      H[z * S + x] = h; used[z * S + x] = 1;
    }
    for (const x of xs) for (const z of zs) {
      for (let y = h; y < h + 4; y++) V.data[V.idx(x, y, z)] = sealed ? B.GATE : 0;
      V.data[V.idx(x, h - 1, z)] = B.PATH;
    }
    const g: Gate = { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), y0: h, y1: h + 3, from, to, open: !sealed };
    if (sealed) gates.push(g);
    return g;
  };
  // the camp opens into the first zone
  {
    const Z = zones[0], gx = Math.round(Z.cx);
    opening(gx, Z.z0, true, -1, 0, false);
    Z.entry = { x: gx + 0.5, z: Z.z0 + 3.5 };
  }
  for (let i = 0; i < reg; i++) {
    const A = zones[i], Bz = zones[i + 1];
    if (A.z0 === Bz.z0 && i + 1 < reg) {
      // side by side in a row: through the shared upright wall
      const wx = A.x1 === Bz.x0 ? A.x1 : A.x0, gz = Math.round((A.z0 + A.z1) / 2);
      opening(wx, gz, false, i, i + 1, true);
      Bz.entry = { x: wx + (Bz.cx > wx ? 3.5 : -2.5), z: gz + 0.5 };
    } else {
      // the next row (or the rift's zone): through the shared wall behind
      const wz = A.z1, lo = Math.max(A.x0, Bz.x0) + 3, hi = Math.min(A.x1, Bz.x1) - 3;
      const gx = Math.round((lo + hi) / 2);
      opening(gx, wz, true, i, i + 1, true);
      Bz.entry = { x: gx + 0.5, z: wz + 3.5 };
    }
  }

  // ---------------------------------------------------------------- what's kept clear in each zone: the way in, the middle (for the targets)
  const reserve = (cx: number, cz: number, rad: number) => { for (let z = Math.floor(cz - rad); z <= cz + rad; z++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) if (x > 0 && z > 0 && x < S - 1 && z < S - 1) used[z * S + x] = 1; };
  for (const Z of zones) reserve(Z.entry.x, Z.entry.z, 3);
  // the targets' footprints, chosen before the buildings go up
  const targetSpots: { x: number; z: number }[][] = zones.map(() => []);
  const freeSpot = (Z: ZoneArea, rad: number, awayFrom: { x: number; z: number }[], minGap: number) => {
    for (let t = 0; t < 60; t++) {
      const x = irange(r, Z.x0 + 3 + rad, Z.x1 - 3 - rad), z = irange(r, Z.z0 + 3 + rad, Z.z1 - 3 - rad);
      if (Math.hypot(x - Z.entry.x, z - Z.entry.z) < 8) continue;
      if (awayFrom.some((p) => Math.hypot(p.x - x, p.z - z) < minGap)) continue;
      let ok = true;
      for (let dz = -rad; dz <= rad && ok; dz++) for (let dx = -rad; dx <= rad && ok; dx++) if (used[(z + dz) * S + x + dx]) ok = false;
      if (!ok) continue;
      reserve(x, z, rad);
      return { x, z };
    }
    return null;
  };
  // the rift: a towering frame across the back of the last zone, held open by anchors in an arc before it
  const FZ = zones[reg];
  const riftX = Math.round(FZ.cx), riftZ = FZ.z1 - 5;
  for (let z = riftZ - 8; z < FZ.z1; z++) for (let x = riftX - 9; x <= riftX + 9; x++) if (x > 0 && z > 0 && x < S - 1 && z < S - 1) used[z * S + x] = 1;
  for (let i = 0; i < zN; i++) {
    const Z = zones[i], zp = plan.zones[i];
    const list = targetSpots[i];
    const need = zp.obj === "nests" ? zp.count : zp.obj === "rescue" ? zp.count : zp.obj === "defend" || zp.obj === "hold" || zp.obj === "elite" ? 1 : 0;
    const rad = zp.obj === "defend" ? 5 : zp.obj === "hold" ? 5 : zp.obj === "elite" ? 4 : 3;
    if (need === 1) { const c = { x: Math.round(Z.cx), z: Math.round(Z.cz) }; reserve(c.x, c.z, rad); list.push(c); }
    else for (let k = 0; k < need; k++) { const p = freeSpot(Z, rad, list, 9) ?? freeSpot(Z, rad, list, 5) ?? freeSpot(Z, Math.max(2, rad - 1), list, 4); if (p) list.push(p); }
  }

  // ---------------------------------------------------------------- the zones' places (cover, buildings, props)
  for (let i = 0; i < zN; i++) {
    zoneNow = i;
    const Z = zones[i], ww = w2 && i % 2 === 1 ? w2 : w;
    const zw = Z.x1 - Z.x0, zd = Z.z1 - Z.z0;
    const place = (wd: number, dp: number) => plot(Z.x0 + 2, Z.z0 + 2, Z.x1 - 2, Z.z1 - 2, wd, dp, 40);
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
    const nP = Math.round(zw * zd * 0.008);
    for (let k = 0; k < nP; k++) {
      const x = irange(r, Z.x0 + 2, Z.x1 - 3), z = irange(r, Z.z0 + 2, Z.z1 - 3);
      if (used[z * S + x]) continue;
      tree(pick(r, ww.props), x, groundAt(x, z), z);
      used[z * S + x] = 1;
    }
    // cover: low walls and sandbag lines, crates and barrels (most hold a few coins; some ammo, grenades or a medkit)
    const st = style(ww);
    for (let k = 0; k < Math.round(3 + zw * zd * 0.003); k++) {
      const x = irange(r, Z.x0 + 3, Z.x1 - 4), z = irange(r, Z.z0 + 3, Z.z1 - 4);
      const along = chance(r, 0.5), len = irange(r, 3, 5);
      let ok = true;
      for (let k2 = 0; k2 < len && ok; k2++) if (used[(z + (along ? 0 : k2)) * S + x + (along ? k2 : 0)]) ok = false;
      if (!ok) continue;
      for (let k2 = 0; k2 < len; k2++) {
        const cx = x + (along ? k2 : 0), cz = z + (along ? 0 : k2), h = groundAt(cx, cz);
        put(cx, h, cz, chance(r, 0.25) ? B.HAY : st.stone);
        if (k2 % 2 === 0 && chance(r, 0.4)) put(cx, h + 1, cz, st.stone);
        used[cz * S + cx] = 1;
      }
    }
    for (let k = 0; k < Math.round(4 + zw * zd * 0.004); k++) {
      const x = irange(r, Z.x0 + 2, Z.x1 - 3), z = irange(r, Z.z0 + 2, Z.z1 - 3);
      if (used[z * S + x]) continue;
      const h = V.top(x, z);
      if (h <= 1 || h >= HEIGHT - 2) continue;
      const id = chance(r, 0.14) ? B.BOOM : pick(r, [B.CRATE, B.BARREL, B.CRATE, B.POT]);
      put(x, h, z, id); mark("box", x, h, z);
      if (id !== B.BOOM && chance(r, 0.25)) { put(x, h + 1, z, B.CRATE); mark("box", x, h + 1, z); }
      used[z * S + x] = 1;
    }
    // monster spawn spots: open ground, spread around the zone, away from the way in
    for (let t = 0; t < 80 && Z.spawns.length < 12; t++) {
      const x = irange(r, Z.x0 + 2, Z.x1 - 3), z = irange(r, Z.z0 + 2, Z.z1 - 3);
      if (Math.hypot(x - Z.entry.x, z - Z.entry.z) < 9) continue;
      const top = V.top(x, z);
      if (top >= HEIGHT - 3 || V.get(x, top, z) || V.get(x, top + 1, z)) continue;
      if (Z.spawns.some((p) => Math.hypot(p.x - x, p.z - z) < 5)) continue;
      Z.spawns.push({ x: x + 0.5, z: z + 0.5 });
    }
    if (!Z.spawns.length) Z.spawns.push({ x: Z.cx, z: Z.cz });
  }

  // ---------------------------------------------------------------- the targets
  const nests: Nest[] = [], cages: Cage[] = [], cells: PowerCell[] = [], cores: RaidMap["cores"] = [], rings: RaidMap["rings"] = [];
  const flat = (cx: number, cz: number, rad: number, id: number) => { const h = level(cx - rad, cz - rad, rad * 2 + 1, rad * 2 + 1); for (let z = cz - rad; z <= cz + rad; z++) for (let x = cx - rad; x <= cx + rad; x++) put(x, h - 1, z, id); return h; };
  const nestAt = (x: number, z: number, zone: number, anchor: boolean) => {
    const h = flat(x, z, 2, B.GRAVEL);
    const cellsOut: number[] = [];
    const tall = anchor ? 5 : 3;
    for (let y = h; y < h + tall; y++) for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) { put(x + dx, y, z + dz, B.NEST); cellsOut.push(x + dx, y, z + dz); }
    for (const [ox, oz] of [[-1, 0], [2, 1], [1, -1], [0, 2]]) { put(x + ox, h, z + oz, B.NEST); cellsOut.push(x + ox, h, z + oz); }
    if (anchor) { put(x, h + tall, z, B.CRYSTAL); put(x + 1, h + tall, z + 1, B.CRYSTAL); }
    const hp = Math.round((anchor ? 1100 : 520) * (1 + d * 2.2));
    nests.push({ x: x + 1, y: h, z: z + 1, zone, hp, maxHp: hp, cells: cellsOut, alive: true, anchor, t: r() * 4 });
  };
  for (let i = 0; i < zN; i++) {
    const Z = zones[i], zp = plan.zones[i], list = targetSpots[i];
    const st = style(w2 && i % 2 === 1 ? w2 : w);
    switch (zp.obj) {
      case "nests": for (const p of list) nestAt(p.x, p.z, i, false); break;
      case "rescue": for (const p of list) {
        // an iron cage on a little plinth, a captive inside
        const h = flat(p.x, p.z, 2, st.stone);
        for (let y = h; y < h + 3; y++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (Math.abs(dx) === 1 || Math.abs(dz) === 1) put(p.x + dx, y, p.z + dz, B.CAGE);
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(p.x + dx, h + 3, p.z + dz, B.CAGE);
        cages.push({ x: p.x + 0.5, y: h, z: p.z + 0.5, zone: i, freed: false });
      } break;
      case "defend": { const p = list[0]; if (!p) break;
        // the beacon: a pillar of power cells on a plated platform, low walls around it with gaps
        const h = flat(p.x, p.z, 4, B.METAL);
        for (let y = h; y < h + 3; y++) put(p.x, y, p.z, B.CORE);
        put(p.x, h + 3, p.z, B.LAMP);
        for (let k = -4; k <= 4; k++) for (const [x, z] of [[p.x + k, p.z - 4], [p.x + k, p.z + 4], [p.x - 4, p.z + k], [p.x + 4, p.z + k]]) if (Math.abs(k) > 1 && (Math.abs(k) + i) % 3 !== 0) put(x, h, z, st.stone);
        cores.push({ x: p.x + 0.5, y: h, z: p.z + 0.5, zone: i });
      } break;
      case "hold": { const p = list[0]; if (!p) break;
        // the capture ring: a circle of path stones with lamp posts
        const h = level(p.x - 5, p.z - 5, 11, 11);
        for (let z = p.z - 5; z <= p.z + 5; z++) for (let x = p.x - 5; x <= p.x + 5; x++) { const dd = Math.hypot(x - p.x, z - p.z); if (dd <= 4.6) put(x, h - 1, z, dd > 3.6 ? B.ACCENT2 : B.PATH); }
        for (const [ox, oz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) { put(p.x + ox, h, p.z + oz, B.METAL); put(p.x + ox, h + 1, p.z + oz, B.METAL); put(p.x + ox, h + 2, p.z + oz, B.LAMP); }
        rings.push({ x: p.x + 0.5, y: h, z: p.z + 0.5, zone: i, r: 4.4 });
      } break;
      case "elite": { const p = list[0]; if (p) flat(p.x, p.z, 3, B.PATH); } break;
      case "relics": {
        // power cells: some out in the open, most tucked by walls and crates, a few inside buildings or safes
        const sp = spots[i];
        for (let k = 0; k < zp.count; k++) {
          let x = 0, y = 0, z = 0, ok = false;
          const tryList = (lst: number[]) => {
            for (let t = 0; t < 12 && lst.length; t++) {
              const q = Math.floor(r() * (lst.length / 3)) * 3;
              const px = lst[q], py = lst[q + 1], pz = lst[q + 2];
              // the air next to the spot: a cell sits on the floor beside it
              for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const ax = px + ox, az = pz + oz;
                if (ax <= Z.x0 || az <= Z.z0 || ax >= Z.x1 || az >= Z.z1) continue;
                const fy = V.floorBelow(ax + 0.5, py + 0.5, az + 0.5);
                if (fy < 1 || V.get(ax, fy, az) || V.get(ax, fy + 1, az)) continue;
                if (cells.some((c) => Math.hypot(c.x - ax, c.z - az) < 4)) continue;
                x = ax; y = fy; z = az; return true;
              }
            }
            return false;
          };
          ok = tryList(k % 3 === 0 ? sp.box : k % 3 === 1 ? sp.wall : sp.safe.length ? sp.safe : sp.box) || tryList(sp.box) || tryList(sp.wall);
          if (!ok) { const p = Z.spawns[k % Z.spawns.length]; x = Math.floor(p.x); z = Math.floor(p.z); y = V.top(x, z); }
          cells.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, zone: i, taken: false });
        }
      } break;
      default: break;
    }
  }
  // the rift itself
  const riftCells: number[] = [];
  {
    const h = level(riftX - 7, riftZ - 4, 15, 8);
    // stepped dais
    for (let k = 0; k < 2; k++) for (let z = riftZ - 3 + k; z <= riftZ + 2; z++) for (let x = riftX - 6 + k; x <= riftX + 6 - k; x++) put(x, h + k, z, B.OBSIDIAN);
    const base = h + 2;
    for (let y = base; y < base + 11; y++) for (let x = riftX - 4; x <= riftX + 4; x++) {
      const edge = x === riftX - 4 || x === riftX + 4 || y === base || y === base + 10;
      for (const z of [riftZ, riftZ + 1]) {
        if (edge) put(x, y, z, (y + x) % 4 === 0 ? B.CRYSTAL : B.OBSIDIAN);
        else if (z === riftZ) { put(x, y, z, B.RIFT); riftCells.push(x, y, z); }
      }
    }
    for (const sx of [-6, 6]) for (let y = h; y < h + 7; y++) put(riftX + sx, y, riftZ + 1, B.OBSIDIAN);
    put(riftX - 6, h + 7, riftZ + 1, B.LAMP); put(riftX + 6, h + 7, riftZ + 1, B.LAMP);
    // anchors in an arc before it (the rift's target), none on boss stages (the boss comes out of it)
    if (plan.zones[reg].obj === "rift") {
      const k = plan.zones[reg].count;
      for (let a = 0; a < k; a++) {
        const ang = Math.PI * (0.18 + 0.64 * (k === 1 ? 0.5 : a / (k - 1)));
        const ax = Math.round(riftX - Math.cos(ang) * 14), az = Math.round(riftZ - 4 - Math.sin(ang) * 11);
        nestAt(clamp(ax, FZ.x0 + 4, FZ.x1 - 5), clamp(az, FZ.z0 + 5, FZ.z1 - 6), reg, true);
      }
    }
  }

  // ---------------------------------------------------------------- the camp
  const ch = level(camp.x - 8, 2, 17, 10, GROUND);
  for (let z = 2; z < 12; z++) for (let x = camp.x - 8; x <= camp.x + 8; x++) put(x, ch - 1, z, (x + z) % 2 ? B.PATH : B.COBBLE);
  zoneNow = 0;
  tents(camp.x - 8, 8, ch, 1); tents(camp.x + 4, 8, ch, 1);
  const supply = { x: camp.x - 3, y: ch, z: 4 };
  box(supply.x, ch, supply.z, supply.x + 1, ch, supply.z, B.METAL);
  put(supply.x, ch + 1, supply.z, B.LAMP); put(supply.x + 1, ch + 1, supply.z, B.ACCENT2);
  for (let y = ch; y < ch + 7; y++) put(camp.x + 3, y, 3, B.LOG);
  for (let k = 0; k < 3; k++) { put(camp.x + 4 + k, ch + 6, 3, B.ACCENT); put(camp.x + 4 + k, ch + 5, 3, B.ACCENT); put(camp.x + 4 + k, ch + 4, 3, B.ACCENT2); }
  const spawn = { x: camp.x + 0.5, y: ch, z: 6.5, yaw: 0 };

  // ---------------------------------------------------------------- weapon crates and pickups
  const crates: RaidMap["crates"] = [];
  const GUNS: PowerGun[] = ["shotgun", "rocket", "arc", "rail"];
  const pickups: RaidMap["pickups"] = [];
  const add = (kind: PickupKind, x: number, z: number) => {
    const ix = clamp(Math.floor(x), 1, S - 2), iz = clamp(Math.floor(z), 1, S - 2);
    const y = V.top(ix, iz);
    if (y >= HEIGHT - 2 || V.get(ix, y, iz)) return;
    pickups.push({ kind, x: ix + 0.5, y: y + 0.6, z: iz + 0.5 });
  };
  for (let i = 0; i < reg; i++) {
    const Z = zones[i];
    const ra = () => { const p = Z.spawns[Math.floor(r() * Z.spawns.length)]; return [p.x + range(r, -2, 2), p.z + range(r, -2, 2)] as const; };
    for (let k = 0; k < 2; k++) { let [x, z] = ra(); const a = r() * Math.PI * 2; for (let c = 0; c < 5; c++) { add("coin", x, z); x += Math.cos(a) * 1.4; z += Math.sin(a) * 1.4; } }
    if (chance(r, 0.7)) { const [x, z] = ra(); add("grenade", x, z); }
    if (chance(r, 0.7)) { const [x, z] = ra(); add("health", x, z); }
    if (chance(r, 0.25)) { const [x, z] = ra(); add("gem", x, z); }
    if (i % 2 === 1 || chance(r, 0.3)) {
      const [x, z] = ra(); const ix = Math.floor(x), iz = Math.floor(z), y = V.top(ix, iz);
      if (y < HEIGHT - 2 && !V.get(ix, y, iz)) crates.push({ x: ix + 0.5, y: y + 0.4, z: iz + 0.5, zone: i, gun: GUNS[(i + plan.n) % GUNS.length], taken: false });
    }
  }

  V.dirty.clear();
  for (let i = 0; i < V.cx * V.cz; i++) V.dirty.add(i);
  const beacon = { x: zones[0].entry.x, y: GROUND, z: zones[0].z0 };
  return {
    vox: V, size: S, spawn, supply, liquidY: sea + 0.62, zones, gates, nests, cages, cells, cores, rings,
    rift: { x: riftX + 0.5, y: V.top(riftX, riftZ - 3), z: riftZ + 0.5, cells: riftCells }, crates, pickups, beacon, center: { x: S / 2, z: S / 2 }, ground: H,
  };
}
