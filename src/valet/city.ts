// Valet Vendetta: a district laid out for one stage — a grid of city blocks between two-lane roads, each block a
// parking lot, a garage court, houses with driveways, towers and shops, a park or plaza, or the district's own yard
// (container stacks at the docks, freight wagons at the railyard, a hangar and a cargo jet at the jetport, crushers and
// furnaces at the works, a motel court on the strip, a lantern market…). Curbside lay-bys line the streets, lamps and
// trees stand between them, traffic loops around the blocks, and coins, crates, hearts and nitro cans are scattered on
// the roads and in the lots. Seeded, so a stage is the same every time you come back to it. Pure data (no three.js):
// the view draws it, the game drives on it.
import { World } from "./world";
import { PAINTS, type Body, type Land, type Style } from "./data";
import { rng } from "./stages";

export const P = 52, R = 12, BLK = 40, WALK = 3, LANE = 3;
export type BlockKind = "lot" | "bld" | "garage" | "park" | "houses" | "yard";
export type BayKind = "lot" | "curb" | "garage" | "drive" | "boss";
export interface Block { i: number; j: number; x0: number; z0: number; x1: number; z1: number; cx: number; cz: number; kind: BlockKind; rot: 0 | 1; outer: boolean }
export interface Bay { id: number; x: number; z: number; a: number; hw: number; hl: number; kind: BayKind; block: number; car: number; nearRoad: [number, number] }
export interface Parked { x: number; z: number; a: number; body: Body; paint: string; bay: number; solid: number; on: boolean }
export type BKind = "tower" | "office" | "brick" | "house" | "cabin" | "shophouse" | "warehouse" | "motel" | "hangar" | "casino" | "beachshop" | "hut" | "garage";
export interface Building { x: number; z: number; hw: number; hl: number; a: number; h: number; kind: BKind; wall: string; roof: string; front: number; sign: string | null; seed: number; outer: boolean; door?: [number, number] }
export type PropKind = "lamp" | "tree" | "pine" | "palm" | "bush" | "hydrant" | "bench" | "bin" | "cone" | "bollard" | "tlight" | "container" | "wagon" | "barrel" | "crate" | "cactus" | "snowbank" | "fountain" | "statue" | "vending" | "mailbox" | "phone" | "billboard" | "crane" | "chimney" | "plane" | "wheel" | "stall" | "umbrella" | "snowman" | "rock" | "tank" | "furnace" | "press" | "helipad" | "tower" | "gate" | "rails" | "pool" | "swing" | "kiosk" | "lanterns" | "vent" | "sign";
export interface Prop { kind: PropKind; x: number; z: number; a: number; s: number; c: string; h: number }
export interface Fence { x0: number; z0: number; x1: number; z1: number; kind: "hedge" | "fence" | "wall" | "rail" | "glass" | "snow" | "chain" }
export interface Garage { x: number; z: number; a: number; n: number; w: number; d: number; wall: string; roof: string }
export interface Surface { x: number; z: number; hw: number; hl: number; a: number; kind: "lot" | "grass" | "plaza" | "sand" | "dirt" | "snow" | "deck" | "court" }
export interface Loop { x0: number; z0: number; x1: number; z1: number }
export interface Pickup { kind: "coin" | "crate" | "heart" | "nitro" | "wrench"; x: number; z: number; on: boolean }

export interface CityMap {
  land: Land; nx: number; nz: number;
  /** the drivable area (inside the outer buildings) and the whole drawn area */
  x0: number; z0: number; x1: number; z1: number; ox0: number; oz0: number; ox1: number; oz1: number;
  blocks: Block[]; bays: Bay[]; parked: Parked[]; buildings: Building[]; props: Prop[]; fences: Fence[]; garages: Garage[];
  surfaces: Surface[]; loops: Loop[]; pickups: Pickup[]; world: World;
  /** side of the map that opens to the sea / the drop off the roof (-1 none, 0 north, 1 east, 2 south, 3 west) */
  openSide: number;
}

const KINDS: Record<Style, [BlockKind, number][]> = {
  suburb: [["houses", 0.42], ["lot", 0.2], ["park", 0.2], ["garage", 0.18]],
  downtown: [["bld", 0.46], ["lot", 0.24], ["garage", 0.16], ["park", 0.14]],
  lantern: [["bld", 0.4], ["lot", 0.2], ["yard", 0.24], ["garage", 0.16]],
  docks: [["yard", 0.4], ["lot", 0.24], ["bld", 0.2], ["garage", 0.16]],
  motel: [["yard", 0.34], ["lot", 0.24], ["park", 0.2], ["bld", 0.22]],
  snow: [["houses", 0.38], ["lot", 0.24], ["park", 0.22], ["garage", 0.16]],
  beach: [["bld", 0.3], ["lot", 0.24], ["park", 0.3], ["garage", 0.16]],
  rail: [["yard", 0.36], ["bld", 0.28], ["lot", 0.2], ["garage", 0.16]],
  roof: [["lot", 0.46], ["garage", 0.2], ["park", 0.16], ["bld", 0.18]],
  jet: [["yard", 0.34], ["lot", 0.3], ["bld", 0.2], ["garage", 0.16]],
  casino: [["bld", 0.36], ["lot", 0.24], ["park", 0.24], ["garage", 0.16]],
  works: [["yard", 0.36], ["bld", 0.24], ["lot", 0.24], ["garage", 0.16]],
};
const TREE: Record<Style, PropKind> = { suburb: "tree", downtown: "tree", lantern: "tree", docks: "bush", motel: "palm", snow: "pine", beach: "palm", rail: "tree", roof: "bush", jet: "bush", casino: "palm", works: "bush" };
const BODIES: Body[] = ["hatch", "sedan", "sedan", "muscle", "taxi", "pickup", "coupe", "suv", "suv", "van", "retro", "jeep", "wagon", "ev", "sedan", "hatch"];

export function buildCity(land: Land, nx: number, nz: number, seed: number): CityMap {
  const r = rng(seed), st = land.id;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];
  const world = new World();
  const x0 = -R / 2, z0 = -R / 2, x1 = nx * P + R / 2, z1 = nz * P + R / 2;
  const openSide = st === "beach" || st === "docks" ? 2 : st === "roof" ? 4 : -1;
  const m: CityMap = { land, nx, nz, x0, z0, x1, z1, ox0: x0 - BLK - 4, oz0: z0 - BLK - 4, ox1: x1 + BLK + 4, oz1: z1 + BLK + 4, blocks: [], bays: [], parked: [], buildings: [], props: [], fences: [], garages: [], surfaces: [], loops: [], pickups: [], world, openSide };
  const prop = (kind: PropKind, x: number, z: number, a = 0, s = 1, c = "", h = 0, solid: 0 | 1 | 2 = 1, rad = 0.3) => {
    m.props.push({ kind, x, z, a, s, c, h });
    if (solid) world.addCircle(x, z, rad * s, solid === 2, 2, m.props.length - 1);
  };
  const fence = (ax: number, az: number, bx: number, bz: number, kind: Fence["kind"], tall = false) => {
    m.fences.push({ x0: ax, z0: az, x1: bx, z1: bz, kind });
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.2) return;
    world.addBox((ax + bx) / 2, (az + bz) / 2, kind === "hedge" || kind === "snow" ? 0.45 : 0.18, len / 2, Math.atan2(bx - ax, bz - az), tall, 3);
  };
  const building = (b: Omit<Building, "seed" | "outer">, outer = false) => {
    m.buildings.push({ ...b, seed: Math.floor(r() * 1e6), outer });
    world.addBox(b.x, b.z, b.hw, b.hl, b.a, true, 0);
  };
  const bay = (x: number, z: number, a: number, hw: number, hl: number, kind: BayKind, block: number): number => {
    // the nearest road point (for the AI and the route arrow)
    const ri = Math.round(x / P), rj = Math.round(z / P);
    const nr: [number, number] = Math.abs(x - ri * P) < Math.abs(z - rj * P) ? [ri * P, z] : [x, rj * P];
    m.bays.push({ id: m.bays.length, x, z, a, hw, hl, kind, block, car: -1, nearRoad: nr });
    return m.bays.length - 1;
  };
  const parkIn = (bi: number, body?: Body) => {
    const b = m.bays[bi]; if (b.car >= 0) return;
    const bd = body ?? pick(BODIES), flip = r() < 0.5 && b.kind !== "garage" && b.kind !== "drive" ? Math.PI : 0;
    const L = bd === "van" || bd === "pickup" ? 2.65 : bd === "hatch" ? 1.95 : 2.35, W = bd === "van" || bd === "suv" || bd === "pickup" ? 1.05 : 0.95;
    const a = b.a + flip, j = (r() - 0.5) * 0.12;
    const solid = world.addBox(b.x + (r() - 0.5) * 0.2, b.z + (r() - 0.5) * 0.2, W, L, a + j, false, 1, m.parked.length);
    m.parked.push({ x: world.solids[solid].x, z: world.solids[solid].z, a: a + j, body: bd, paint: pick(PAINTS), bay: bi, solid, on: true });
    b.car = m.parked.length - 1;
  };

  // ---------------------------------------------------------------- the blocks (with an outer ring of buildings)
  const weights = KINDS[st];
  const kinds: BlockKind[] = [];
  for (let k = 0; k < nx * nz; k++) { const x = r(); let w = 0, kk: BlockKind = "lot"; for (const [bk, p] of weights) { w += p; if (x <= w) { kk = bk; break; } } kinds.push(kk); }
  // every district has at least two lots and a garage court
  const ensure = (nk: BlockKind, want: number) => {
    for (let guard = 0; kinds.filter((q) => q === nk).length < want && guard < 50; guard++) {
      const at = Math.floor(r() * kinds.length); if (kinds[at] !== "lot" && kinds[at] !== "garage") kinds[at] = nk;
    }
  };
  ensure("lot", 2); ensure("garage", 1);
  /** places on the sidewalk kept free of lay-bys and props: lot entrances, driveways, court gates */
  const clear: [number, number, number][] = [];
  for (let j = -1; j <= nz; j++) for (let i = -1; i <= nx; i++) {
    const outer = i < 0 || j < 0 || i >= nx || j >= nz;
    if (outer && (i < 0 || i >= nx) && (j < 0 || j >= nz)) continue; // no corner blocks
    const bx0 = i * P + R / 2, bz0 = j * P + R / 2;
    const b: Block = { i, j, x0: bx0, z0: bz0, x1: bx0 + BLK, z1: bz0 + BLK, cx: bx0 + BLK / 2, cz: bz0 + BLK / 2, kind: outer ? "bld" : kinds[j * nx + i], rot: r() < 0.5 ? 0 : 1, outer };
    m.blocks.push(b);
  }
  m.blocks.forEach((b, bi) => {
    if (b.outer) { outerBlock(b); return; }
    m.loops.push({ x0: b.x0 - LANE, z0: b.z0 - LANE, x1: b.x1 + LANE, z1: b.z1 + LANE });
    switch (b.kind) {
      case "lot": lot(b, bi); break;
      case "garage": garage(b, bi); break;
      case "houses": houses(b, bi); break;
      case "park": park(b, bi); break;
      case "yard": yard(b, bi); break;
      default: bld(b); break;
    }
    sidewalk(b, bi);
  });
  // traffic lights at the inner crossings
  for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) if (r() < 0.6) { const c = i * P, d = j * P, o = R / 2 + 0.7; prop("tlight", c - o, d - o, Math.PI * 0.25, 1, "", 0, 1, 0.25); prop("tlight", c + o, d + o, Math.PI * 1.25, 1, "", 0, 1, 0.25); }
  // pickups: coin lines down the lanes, crates, hearts, nitro cans and wrenches
  for (let k = 0; k < (nx + nz) * 3; k++) {
    const vert = r() < 0.5, ri = Math.floor(r() * ((vert ? nx : nz) + 1)), seg = Math.floor(r() * (vert ? nz : nx)), lane = r() < 0.5 ? -LANE : LANE;
    const base = seg * P + R / 2 + 6, n = 5 + Math.floor(r() * 5);
    for (let q = 0; q < n; q++) { const t = base + q * 3.2; m.pickups.push({ kind: "coin", x: vert ? ri * P + lane : t, z: vert ? t : ri * P + lane, on: true }); }
  }
  for (let k = 0; k < nx * nz * 1.6; k++) {
    const x = x0 + 4 + r() * (x1 - x0 - 8), z = z0 + 4 + r() * (z1 - z0 - 8);
    if (world.blocked(x, z, 1.2)) continue;
    const q = r(); m.pickups.push({ kind: q < 0.45 ? "crate" : q < 0.6 ? "heart" : q < 0.82 ? "nitro" : "wrench", x, z, on: true });
  }
  // the edge of the map: tall walls behind the outer buildings (and the railings by the sea / at the roof's edge)
  // (a box's hw runs across its angle: at angle 0 that is x, so the north and south walls take angle 0)
  const W2 = 2;
  world.addBox((x0 + x1) / 2, z0 - BLK - W2, (x1 - x0) / 2 + BLK, W2, 0, true, 0);
  world.addBox((x0 + x1) / 2, z1 + BLK + W2, (x1 - x0) / 2 + BLK, W2, 0, true, 0);
  world.addBox(x0 - BLK - W2, (z0 + z1) / 2, W2, (z1 - z0) / 2 + BLK, 0, true, 0);
  world.addBox(x1 + BLK + W2, (z0 + z1) / 2, W2, (z1 - z0) / 2 + BLK, 0, true, 0);
  world.build(m.ox0 - 10, m.oz0 - 10, m.ox1 + 10, m.oz1 + 10);
  return m;

  // ---------------------------------------------------------------- block builders
  /** local (u along, v across) → world, for blocks laid out turned or not */
  function T(b: Block, u: number, v: number): [number, number] { return b.rot ? [b.cx + v, b.cz - u] : [b.cx + u, b.cz + v]; }
  function A(b: Block, a: number) { return b.rot ? a + Math.PI / 2 : a; }

  function sidewalk(b: Block, bi: number) {
    // lay-bys along each side facing a road, lamps and trees in the gaps between them
    const sides: [number, number, number, number, number][] = [
      // start x, start z, dir x, dir z, inward normal angle (the lay-by's road side faces out)
      [b.x0, b.z0, 1, 0, 0], [b.x1, b.z0, 0, 1, 1], [b.x1, b.z1, -1, 0, 2], [b.x0, b.z1, 0, -1, 3],
    ];
    const tree = TREE[st];
    for (const [sx, sz, dx, dz, side] of sides) {
      // inward direction (into the block)
      const ix = side === 0 ? 0 : side === 1 ? -1 : side === 2 ? 0 : 1, iz = side === 0 ? 1 : side === 1 ? 0 : side === 2 ? -1 : 0;
      // traffic on this side runs along (dx, dz): parked cars face the same way
      const a = Math.atan2(dx, dz);
      const curb = b.kind === "houses" ? 0.25 : b.kind === "park" ? 0.3 : 0.62;
      let t = 7;
      while (t < BLK - 7) {
        const cx = sx + dx * t, cz = sz + dz * t;
        const free = (q: number) => { const px = sx + dx * q + ix * 1.5, pz = sz + dz * q + iz * 1.5; return clear.every(([qx, qz, qr]) => (qx - px) ** 2 + (qz - pz) ** 2 > qr * qr); };
        if (!free(t) || !free(t + 3) || !free(t + 6.2)) { t += 1.5; continue; }
        if (r() < curb && t + 6.4 < BLK - 5) {
          const mx = cx + dx * 3.1 + ix * 1.25, mz = cz + dz * 3.1 + iz * 1.25;
          const bi2 = bay(mx, mz, a, 1.2, 3.1, "curb", bi);
          if (r() < 0.62) parkIn(bi2);
          t += 6.2;
          prop("lamp", sx + dx * t + ix * 0.4, sz + dz * t + iz * 0.4, a, 1, "", 0, 1, 0.18);
          t += 0.8;
        } else {
          if (r() < 0.55) prop(r() < 0.75 ? tree : "bush", cx + dx * 2 + ix * 1.4, cz + dz * 2 + iz * 1.4, r() * 6, 0.85 + r() * 0.35, "", 0, 1, tree === "palm" ? 0.3 : 0.45);
          else if (r() < 0.5) prop(pick(["hydrant", "bin", "bench", "mailbox", "phone", "vending", "bollard"] as PropKind[]), cx + dx * 2 + ix * 0.9, cz + dz * 2 + iz * 0.9, a, 1, "", 0, 1, 0.3);
          if (r() < 0.6) prop("lamp", cx + dx * 4 + ix * 0.4, cz + dz * 4 + iz * 0.4, a, 1, "", 0, 1, 0.18);
          t += 5;
        }
      }
    }
  }

  function lot(b: Block, bi: number) {
    const ins = BLK / 2 - WALK, s: Surface["kind"] = st === "roof" ? "deck" : "lot";
    m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: s });
    // rows along u: A (nose to the back edge), aisle, B|C back to back, aisle, then a planted strip
    const depth = 6, wid = 3, n = 10, u0 = -n * wid / 2 + wid / 2;
    const vA = -ins + 0.3 + depth / 2, aisle1 = -ins + 0.3 + depth + 3.2, vB = -ins + 0.3 + depth + 6.4 + depth / 2, vC = vB + depth, aisle2 = vC + depth / 2 + 3.2;
    const rows: [number, number][] = [[vA, Math.PI], [vB, 0], [vC, Math.PI]];
    for (const [v, a] of rows) for (let k = 0; k < n; k++) {
      const [x, z] = T(b, u0 + k * wid, v);
      const id = bay(x, z, A(b, a), wid / 2, depth / 2, "lot", bi);
      if (r() < 0.55) parkIn(id);
    }
    // planted strip with trees at the far side, wheel lamps between rows
    const vS = aisle2 + 3.2 + 1.2;
    if (vS < ins - 0.5) for (let k = 0; k < 5; k++) { const [x, z] = T(b, -ins + 4 + k * 6.6, vS); prop(TREE[st], x, z, r() * 6, 0.8 + r() * 0.3, "", 0, 1, 0.45); }
    for (const v of [aisle1, aisle2]) for (const u of [-ins + 1.2, ins - 1.2]) { const [x, z] = T(b, u, v + (u < 0 ? 3.6 : -3.6)); prop("lamp", x, z, 0, 1.2, "", 0, 1, 0.2); }
    // border with gaps where the aisles reach the side roads
    const edge = st === "roof" ? "glass" : st === "suburb" || st === "snow" ? "hedge" : st === "docks" || st === "works" || st === "jet" ? "chain" : "wall";
    for (const side of [-1, 1]) {
      // the u ends: open at both aisles
      const gaps = [aisle1, aisle2].sort((p, q) => p - q);
      let from = -ins;
      for (const g of gaps) { const to = g - 3.4; if (to > from + 0.5) { const [ax, az] = T(b, side * ins, from), [bx2, bz2] = T(b, side * ins, to); fence(ax, az, bx2, bz2, edge); } from = g + 3.4; }
      if (ins > from + 0.5) { const [ax, az] = T(b, side * ins, from), [bx2, bz2] = T(b, side * ins, ins); fence(ax, az, bx2, bz2, edge); }
    }
    for (const v of [-ins, ins]) { const [ax, az] = T(b, -ins, v), [bx2, bz2] = T(b, ins, v); fence(ax, az, bx2, bz2, edge); }
    if (r() < 0.5) { const [x, z] = T(b, (r() - 0.5) * 20, aisle1); prop("kiosk", x, z, A(b, 0), 1, "", 0, 1, 0.9); }
    for (const v of [aisle1, aisle2]) for (const u of [-ins - 1.5, ins + 1.5]) { const [x, z] = T(b, u, v); clear.push([x, z, 5.5]); }
  }

  function garage(b: Block, bi: number) {
    const ins = BLK / 2 - WALK, wall = pick(land.walls), roof = pick(land.roofs);
    m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: st === "roof" ? "deck" : "court" });
    const n = 9, w = 3.5, d = 7, u0 = -n * w / 2 + w / 2;
    for (const side of [-1, 1]) {
      const vBack = side * ins, vMid = side * (ins - d / 2);
      const [gx, gz] = T(b, 0, vMid);
      m.garages.push({ x: gx, z: gz, a: A(b, side < 0 ? Math.PI : 0), n, w, d, wall, roof });
      // back wall and the walls between the stalls
      const [ax, az] = T(b, -n * w / 2, vBack), [bx2, bz2] = T(b, n * w / 2, vBack); fence(ax, az, bx2, bz2, "wall", true);
      for (let k = 0; k <= n; k++) {
        const u = -n * w / 2 + k * w, [px, pz] = T(b, u, vMid);
        world.addBox(px, pz, 0.14, d / 2, A(b, 0), k === 0 || k === n, 0);
      }
      for (let k = 0; k < n; k++) {
        const [x, z] = T(b, u0 + k * w, vMid);
        const id = bay(x, z, A(b, side < 0 ? Math.PI : 0), w / 2 - 0.2, d / 2 - 0.2, "garage", bi);
        if (r() < 0.45) parkIn(id);
      }
    }
    // the court's u ends: walls with a wide opening in the middle
    for (const side of [-1, 1]) {
      const [ax, az] = T(b, side * ins, -ins + d), [bx2, bz2] = T(b, side * ins, -5); fence(ax, az, bx2, bz2, "wall");
      const [cx, cz] = T(b, side * ins, 5), [dx, dz] = T(b, side * ins, ins - d); fence(cx, cz, dx, dz, "wall");
    }
    const [lx, lz] = T(b, 0, 0); prop("lamp", lx, lz, 0, 1.3, "", 0, 1, 0.2);
    for (const u of [-ins - 1.5, ins + 1.5]) { const [x, z] = T(b, u, 0); clear.push([x, z, 7]); }
  }

  function houses(b: Block, bi: number) {
    // four homes, two facing each road on the v sides: a lawn, a driveway up to the garage door, a fence between
    const ins = BLK / 2 - WALK, snow = st === "snow";
    m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: snow ? "snow" : "grass" });
    for (const side of [-1, 1]) {
      for (const hu of [-1, 1]) {
        const face = side < 0 ? Math.PI : 0, hw = 5.6, hl = 3.8, cu = hu * 8.6, vH = side * 4.8;
        const [x, z] = T(b, cu, vH), du = hu * 4.6, [gdx, gdz] = T(b, du, side * (4.8 + hl));
        building({ x, z, hw: b.rot ? hl : hw, hl: b.rot ? hw : hl, a: 0, h: land.tall[0] + r() * (land.tall[1] - land.tall[0]) * 0.5, kind: snow ? "cabin" : "house", wall: pick(land.walls), roof: pick(land.roofs), front: A(b, face), sign: null, door: [gdx, gdz] });
        const dv = side * (ins - 4.2), [dx, dz] = T(b, du, dv);
        // nose in from the street toward the garage door
        const id = bay(dx, dz, A(b, side < 0 ? 0 : Math.PI), 1.45, 3.6, "drive", bi);
        if (r() < 0.4) parkIn(id);
        const [ex, ez] = T(b, du, side * (ins + 1.5)); clear.push([ex, ez, 3.2]);
        const [tx, tz] = T(b, hu * 13.5, side * (ins - 2.6)); prop(TREE[st], tx, tz, r() * 6, 0.9 + r() * 0.3, "", 0, 1, 0.45);
        const [mx, mz] = T(b, du + hu * 3.0, side * (ins - 0.6)); prop("mailbox", mx, mz, A(b, face), 1, "", 0, 1, 0.15);
        if (snow && r() < 0.6) { const [sx, sz] = T(b, hu * 11, side * (ins - 5.5)); prop("snowman", sx, sz, r() * 6, 1, "", 0, 1, 0.4); }
      }
      // a fence between the two homes on this side
      const [fx, fz] = T(b, 0, side * 1.0), [gx, gz] = T(b, 0, side * (ins - 0.4)); fence(fx, fz, gx, gz, snow ? "snow" : r() < 0.5 ? "hedge" : "fence");
    }
    const [ax, az] = T(b, -ins, 0), [bx2, bz2] = T(b, ins, 0); fence(ax, az, bx2, bz2, snow ? "snow" : "fence");
  }

  function park(b: Block, bi: number) {
    const ins = BLK / 2 - WALK;
    const kind: Surface["kind"] = st === "beach" || st === "motel" ? "sand" : st === "snow" ? "snow" : st === "roof" ? "deck" : st === "casino" || st === "downtown" || st === "lantern" ? "plaza" : "grass";
    m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind });
    const tree = TREE[st];
    if (st === "roof") { prop("helipad", b.cx, b.cz, 0, 1, "", 0, 0); for (let k = 0; k < 4; k++) { const [x, z] = T(b, (k % 2 ? 1 : -1) * 12, (k < 2 ? 1 : -1) * 12); prop("vent", x, z, 0, 1, "", 0, 1, 1.4); } }
    else if (st === "casino" || st === "downtown") { prop("fountain", b.cx, b.cz, 0, st === "casino" ? 1.4 : 1, "", 0, 1, 4.2); }
    else if (st === "beach") { prop("wheel", b.cx, b.cz + (b.rot ? 0 : 6), b.rot ? Math.PI / 2 : 0, 1, "", 0, 0); world.addBox(b.cx, b.cz + (b.rot ? 0 : 6), 1, 5, b.rot ? Math.PI / 2 : 0, true, 2); for (let k = 0; k < 6; k++) prop("umbrella", b.cx - 12 + r() * 24, b.cz - 14 + r() * 8, 0, 1, pick(land.neon), 0, 1, 0.25); }
    else if (st === "suburb") { prop("swing", b.cx, b.cz, A(b, 0), 1, "", 0, 1, 1.6); prop("statue", b.cx + 9, b.cz - 9, 0, 1, "", 0, 1, 0.8); }
    else if (st === "snow") { for (let k = 0; k < 4; k++) prop("snowman", b.cx - 10 + r() * 20, b.cz - 10 + r() * 20, r() * 6, 1, "", 0, 1, 0.45); }
    else if (st === "motel") { for (let k = 0; k < 8; k++) prop(r() < 0.6 ? "cactus" : "rock", b.cx - 14 + r() * 28, b.cz - 14 + r() * 28, r() * 6, 0.8 + r() * 0.6, "", 0, 1, 0.5); }
    else prop("statue", b.cx, b.cz, 0, 1.2, "", 0, 1, 1);
    // trees around, benches facing in
    for (let k = 0; k < 14; k++) {
      const ang = (k / 14) * Math.PI * 2, rad = 10 + r() * 6, x = b.cx + Math.cos(ang) * rad, z = b.cz + Math.sin(ang) * rad;
      if (world.blocked(x, z, 1.5)) continue;
      if (k % 3 === 0) prop("bench", x, z, Math.atan2(b.cx - x, b.cz - z), 1, "", 0, 1, 0.5);
      else prop(tree, x, z, r() * 6, 0.9 + r() * 0.4, "", 0, 1, tree === "palm" ? 0.32 : 0.5);
    }
    // a low fence with four gaps
    const kindF: Fence["kind"] = st === "snow" ? "snow" : st === "roof" ? "glass" : st === "casino" ? "rail" : "hedge";
    for (const [ux, uz, vx, vz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) {
      const ax = b.cx + ux * ins, az = b.cz + uz * ins, bx2 = b.cx + vx * ins, bz2 = b.cz + vz * ins;
      const mx = (ax + bx2) / 2, mz = (az + bz2) / 2, len = Math.hypot(bx2 - ax, bz2 - az), dx = (bx2 - ax) / len, dz = (bz2 - az) / len;
      fence(ax, az, mx - dx * 3.5, mz - dz * 3.5, kindF); fence(mx + dx * 3.5, mz + dz * 3.5, bx2, bz2, kindF);
      clear.push([mx + (mx - b.cx) * 0.09, mz + (mz - b.cz) * 0.09, 5]);
    }
    void bi;
  }

  function yard(b: Block, bi: number) {
    const ins = BLK / 2 - WALK;
    if (st === "docks") {
      m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: "dirt" });
      for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) {
        if (r() < 0.2) continue;
        const [x, z] = T(b, -12 + k * 8, -11 + row * 11), stack = 1 + Math.floor(r() * 3);
        prop("container", x, z, A(b, 0), 1, pick(["#C83A2A", "#3A7AC8", "#E8A83A", "#3AA85A", "#8A3AA8", "#E8E8E8", "#5A6A7A"]), stack, 0);
        world.addBox(x, z, 1.3, 3.1, A(b, 0), true, 0);
      }
      const [cx, cz] = T(b, 0, 0); prop("crane", cx, cz, A(b, 0), 1, "#FFB03A", 0, 0);
      for (const [u, v] of [[-14, -16], [14, -16], [-14, 16], [14, 16]]) { const [x, z] = T(b, u, v); world.addCircle(x, z, 0.6, true, 2); }
    } else if (st === "rail") {
      m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: "dirt" });
      for (let row = 0; row < 3; row++) {
        const v = -10 + row * 10; const [rx, rz] = T(b, 0, v); prop("rails", rx, rz, A(b, Math.PI / 2), 1, "", 0, 0);
        let u = -16; while (u < 14) { const len = 6 + Math.floor(r() * 2) * 4; if (r() < 0.75) { const [x, z] = T(b, u + len / 2, v); prop("wagon", x, z, A(b, Math.PI / 2), 1, pick(["#8A3A2A", "#3A5A7A", "#5A5A5A", "#C88A3A", "#3A6A4A"]), len, 0); world.addBox(x, z, 1.5, len / 2, A(b, Math.PI / 2), true, 0); } u += len + 2.5; }
      }
      const [cx, cz] = T(b, 13, 14); prop("chimney", cx, cz, 0, 1, "", 0, 1, 1.6);
    } else if (st === "jet") {
      m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: "lot" });
      const [hx, hz] = T(b, 0, -9); building({ x: hx, z: hz, hw: b.rot ? 7 : 15, hl: b.rot ? 15 : 7, a: 0, h: 12, kind: "hangar", wall: pick(land.walls), roof: pick(land.roofs), front: A(b, 0), sign: pick(land.neon) });
      const [px, pz] = T(b, 0, 9); prop("plane", px, pz, A(b, Math.PI / 2), 1, "#E8E8F0", 0, 0);
      world.addBox(px, pz, 1.6, 12, A(b, Math.PI / 2), true, 0); world.addBox(px, pz + 0, 13, 1.2, A(b, Math.PI / 2), false, 0);
      for (let k = 0; k < 4; k++) { const [x, z] = T(b, -14 + k * 9, 3); prop(k % 2 ? "barrel" : "crate", x, z, 0, 1.2, "", 0, 1, 0.7); }
    } else if (st === "works") {
      m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: "dirt" });
      for (let k = 0; k < 3; k++) { const [x, z] = T(b, -11 + k * 11, -9); prop("furnace", x, z, 0, 1, "", 0, 1, 2.6); }
      for (let k = 0; k < 2; k++) { const [x, z] = T(b, -8 + k * 16, 9); prop("press", x, z, A(b, 0), 1, "", 0, 0); world.addBox(x, z, 3, 3, A(b, 0), true, 0); }
      const [cx, cz] = T(b, 15, 15); prop("chimney", cx, cz, 0, 1.2, "", 0, 1, 1.8);
      for (let k = 0; k < 6; k++) prop("barrel", b.cx - 15 + r() * 30, b.cz + 2 + r() * 3, 0, 1, "", 0, 1, 0.45);
    } else if (st === "motel") {
      // an L of motel rooms with parking bays in front of the doors and a pool in the corner
      m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: "lot" });
      const [mx, mz] = T(b, 0, ins - 4); building({ x: mx, z: mz, hw: b.rot ? 4 : ins - 1, hl: b.rot ? ins - 1 : 4, a: 0, h: 6.5, kind: "motel", wall: pick(land.walls), roof: pick(land.roofs), front: A(b, Math.PI), sign: pick(land.neon) });
      for (let k = 0; k < 9; k++) { const [x, z] = T(b, -13.5 + k * 3.2, ins - 8 - 3); const id = bay(x, z, A(b, 0), 1.5, 3, "lot", bi); if (r() < 0.5) parkIn(id); }
      const [px, pz] = T(b, -8, -6); prop("pool", px, pz, A(b, 0), 1.4, "", 0, 0);
      const [sx, sz] = T(b, ins - 1.5, -ins + 1.5); prop("sign", sx, sz, A(b, Math.PI * 0.75), 1.4, pick(land.neon), 0, 1, 0.4);
      for (let k = 0; k < 4; k++) { const [x, z] = T(b, 6 + k * 3, -10); prop("palm", x, z, r() * 6, 1, "", 0, 1, 0.3); }
    } else if (st === "lantern") {
      m.surfaces.push({ x: b.cx, z: b.cz, hw: ins, hl: ins, a: 0, kind: "plaza" });
      const [gx, gz] = T(b, 0, -ins + 0.6); prop("gate", gx, gz, A(b, 0), 1, "#C82A2A", 0, 0); { const [ax, az] = T(b, -5.5, -ins + 0.6), [bx2, bz2] = T(b, 5.5, -ins + 0.6); world.addCircle(ax, az, 0.6, true, 2); world.addCircle(bx2, bz2, 0.6, true, 2); }
      for (let row = 0; row < 3; row++) for (let k = 0; k < 5; k++) { if ((row === 1 && k === 2)) continue; const [x, z] = T(b, -12 + k * 6, -8 + row * 9); prop("stall", x, z, A(b, 0), 1, pick(land.neon), 0, 1, 1.5); }
      for (let row = 0; row < 3; row++) { const [ax, az] = T(b, -ins, -4 + row * 9); prop("lanterns", ax, az, A(b, Math.PI / 2), 1, pick(land.neon), BLK - 6, 0); }
    } else if (st === "beach" || st === "casino" || st === "suburb" || st === "snow" || st === "roof") {
      park(b, bi);
    } else {
      bld(b);
    }
  }

  function bld(b: Block) {
    const ins = BLK / 2 - WALK, [h0, h1] = land.tall;
    const kindFor = (): BKind => st === "lantern" ? "shophouse" : st === "docks" || st === "rail" || st === "works" ? "warehouse" : st === "beach" ? "beachshop" : st === "casino" ? (r() < 0.6 ? "casino" : "tower") : st === "downtown" ? (r() < 0.6 ? "tower" : "office") : st === "roof" ? "hut" : st === "jet" ? "hangar" : st === "snow" ? "cabin" : st === "motel" ? "motel" : r() < 0.5 ? "brick" : "office";
    // split the block into one, two or four buildings with alleys between them
    const split = r(), cells: [number, number, number, number][] = [];
    if (split < 0.25) cells.push([-ins + 1, -ins + 1, ins - 1, ins - 1]);
    else if (split < 0.6) { cells.push([-ins + 1, -ins + 1, -2.5, ins - 1]); cells.push([2.5, -ins + 1, ins - 1, ins - 1]); }
    else { for (const [a0, a1] of [[-ins + 1, -2.5], [2.5, ins - 1]]) for (const [c0, c1] of [[-ins + 1, -2.5], [2.5, ins - 1]]) cells.push([a0, c0, a1, c1]); }
    for (const [ua, va, ub, vb] of cells) {
      const k = kindFor(), sh = k === "hut" ? 0.3 : k === "tower" || k === "casino" ? 1 : 0.6;
      const [x, z] = T(b, (ua + ub) / 2, (va + vb) / 2), hu = (ub - ua) / 2 - (k === "hut" ? 4 : 0), hv = (vb - va) / 2 - (k === "hut" ? 4 : 0);
      building({ x, z, hw: b.rot ? hv : hu, hl: b.rot ? hu : hv, a: 0, h: h0 + r() * (h1 - h0) * sh, kind: k, wall: pick(land.walls), roof: pick(land.roofs), front: 0, sign: r() < 0.7 ? pick(land.neon) : null });
    }
    if (cells.length > 1) for (const [u, v] of [[0, -ins - 1.5], [0, ins + 1.5], [-ins - 1.5, 0], [ins + 1.5, 0]]) { const [x, z] = T(b, u, v); clear.push([x, z, 3.5]); }
    if (cells.length > 1) for (let k = 0; k < 3; k++) { const [x, z] = T(b, 0, -ins + 6 + k * 10); prop(r() < 0.5 ? "bin" : "crate", x, z, r() * 6, 1, "", 0, 1, 0.5); }
  }

  function outerBlock(b: Block) {
    // the city carries on beyond the playable streets: solid buildings (or the sea / the edge of the roof)
    const side = b.j < 0 ? 0 : b.i >= nx ? 1 : b.j >= nz ? 2 : 3;
    if (side === openSide || openSide === 4) {
      // a railing at the road's outer edge
      const e = side === 0 ? [b.x0 - R / 2, b.z1, b.x1 + R / 2, b.z1] : side === 2 ? [b.x0 - R / 2, b.z0, b.x1 + R / 2, b.z0] : side === 1 ? [b.x0, b.z0 - R / 2, b.x0, b.z1 + R / 2] : [b.x1, b.z0 - R / 2, b.x1, b.z1 + R / 2];
      fence(e[0], e[1], e[2], e[3], openSide === 4 ? "glass" : "rail", true);
      return;
    }
    const [h0, h1] = land.tall;
    const n = 2 + Math.floor(r() * 2), along = side === 0 || side === 2, len = BLK / n;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) * len - BLK / 2, x = along ? b.cx + u : b.cx, z = along ? b.cz : b.cz + u;
      const k2: BKind = st === "suburb" ? "house" : st === "snow" ? "cabin" : st === "lantern" ? "shophouse" : st === "docks" || st === "rail" || st === "works" ? "warehouse" : st === "beach" ? "beachshop" : st === "casino" ? "casino" : st === "jet" ? "hangar" : st === "motel" ? "motel" : "tower";
      building({ x, z, hw: along ? len / 2 - 0.6 : BLK / 2 - 1, hl: along ? BLK / 2 - 1 : len / 2 - 0.6, a: 0, h: (h0 + r() * (h1 - h0)) * (k2 === "house" || k2 === "cabin" ? 1 : 1.2), kind: k2, wall: pick(land.walls), roof: pick(land.roofs), front: side === 0 ? 0 : side === 1 ? -Math.PI / 2 : side === 2 ? Math.PI : Math.PI / 2, sign: r() < 0.5 ? pick(land.neon) : null }, true);
    }
  }
}

/** the four corners of the drivable streets' intersections nearest a point (for the AI) */
export function nearestNode(x: number, z: number, nx: number, nz: number): [number, number] {
  return [Math.max(0, Math.min(nx, Math.round(x / P))), Math.max(0, Math.min(nz, Math.round(z / P)))];
}
/** a point on a traffic loop at distance s along it, clockwise; returns x, z and heading */
export function loopPoint(l: Loop, s: number, out: { x: number; z: number; a: number }) {
  const w = l.x1 - l.x0, h = l.z1 - l.z0, per = 2 * (w + h);
  let t = ((s % per) + per) % per;
  // the lane on the block side: east along the top, south down the right, west along the bottom, north up the left
  if (t < w) { out.x = l.x0 + t; out.z = l.z0; out.a = Math.PI / 2; return; } t -= w;
  if (t < h) { out.x = l.x1; out.z = l.z0 + t; out.a = 0; return; } t -= h;
  if (t < w) { out.x = l.x1 - t; out.z = l.z1; out.a = -Math.PI / 2; return; } t -= w;
  out.x = l.x0; out.z = l.z1 - t; out.a = Math.PI;
}
export const loopLength = (l: Loop) => 2 * (l.x1 - l.x0 + l.z1 - l.z0);
