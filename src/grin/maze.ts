// Grinjack: builds one floor of the backrooms. A grid of 4 m cells whose edges are open, solid walls, doorways or the
// exit: first a perfect maze (every cell reachable), then loops knocked through it (so you can run circles around
// Grinjack), then open rooms and pillar halls carved in, doorways cut into the walls, lamps hung on a lattice (some dead,
// some flickering), props set against the walls and in the rooms, the floor's pickups, its objectives (fragments, fuses,
// cages), checkpoints, the things that live there and Grinjack's lair. Everything is seeded, so a floor is the same
// every time you come back to it.
import { rng, pick, shuffle, wpick } from "./rng";
import type { EntityKind, Level, PropKind } from "./levels";

export const CELL = 4;
export const E_OPEN = 0, E_WALL = 1, E_DOOR = 2, E_EXIT = 3;
export const pass = (t: number) => t === E_OPEN || t === E_DOOR;
export const solid = (t: number) => t === E_WALL || t === E_EXIT;

export type MissionKind = "fragments" | "blackout" | "purge" | "rescue" | "chase" | "boss";
export interface FloorSpec { seed: number; w: number; h: number; level: Level; kind: MissionKind; diff: number; need: number; enemies: number; braid: number; rooms: number }
export type SpotKind = "coin" | "battery" | "water" | "heart" | "power" | "crate" | "fragment" | "fuse" | "cage";
export interface Spot { kind: SpotKind; x: number; z: number }
export interface Prop { kind: PropKind; x: number; z: number; ry: number; s: number; r: number }
export interface Spawn { kind: EntityKind; x: number; z: number }
export interface Floor {
  spec: FloorSpec; w: number; h: number;
  /** vertical edges: vE[z*(w+1)+x] is the edge on the west side of cell (x, z); x = w is the east border */
  vE: Uint8Array;
  /** horizontal edges: hE[z*w+x] is the edge on the north side of cell (x, z); z = h is the south border */
  hE: Uint8Array;
  room: Int16Array; pillars: number[]; lamps: number[]; lampOn: Uint8Array; lampFlick: Uint8Array;
  start: { x: number; z: number; yaw: number }; exit: { cx: number; cz: number; dir: number; x: number; z: number; yaw: number };
  spots: Spot[]; props: Prop[]; spawns: Spawn[]; lair: { x: number; z: number }; checkpoints: { x: number; z: number }[];
  dist: Int16Array; arena: boolean; maxDist: number;
}

export interface PropInfo { r: number; wall: boolean; d: number; room?: boolean; scale?: [number, number] }
/** collision radius, whether it stands against a wall, its depth from the wall, whether it prefers open rooms */
export const PROP_INFO: Record<PropKind, PropInfo> = {
  chair: { r: 0.35, wall: false, d: 0.5 }, desk: { r: 0.7, wall: true, d: 0.7 }, cone: { r: 0.2, wall: false, d: 0.3 }, cooler: { r: 0.3, wall: true, d: 0.35 },
  locker: { r: 0.45, wall: true, d: 0.3 }, box: { r: 0.45, wall: false, d: 0.5 }, cabinet: { r: 0.45, wall: true, d: 0.35 }, plant: { r: 0.3, wall: true, d: 0.35 },
  wetsign: { r: 0, wall: false, d: 0.2 }, vending: { r: 0.55, wall: true, d: 0.45 }, sofa: { r: 0.8, wall: true, d: 0.5 }, tv: { r: 0.45, wall: true, d: 0.35 },
  car: { r: 1.2, wall: false, d: 1.1, room: true }, barrier: { r: 0.4, wall: false, d: 0.3 }, drum: { r: 0.35, wall: true, d: 0.35 }, ladder: { r: 0, wall: true, d: 0.12 },
  float: { r: 0, wall: false, d: 0.5 }, lounger: { r: 0.6, wall: true, d: 0.6 }, ballpit: { r: 1.3, wall: false, d: 1.4, room: true }, slide: { r: 1.0, wall: true, d: 0.9, room: true },
  blocks: { r: 0.45, wall: false, d: 0.5 }, cubicle: { r: 1.0, wall: false, d: 1.0, room: true }, printer: { r: 0.4, wall: true, d: 0.4 }, balloons: { r: 0, wall: false, d: 0.3 },
  cake: { r: 0.6, wall: false, d: 0.6, room: true }, gift: { r: 0.35, wall: false, d: 0.4 }, pipe: { r: 0, wall: true, d: 0.25 }, grate: { r: 0, wall: false, d: 0.5 },
  door: { r: 0, wall: true, d: 0.08 }, luggage: { r: 0.35, wall: false, d: 0.4 }, lamp: { r: 0.25, wall: true, d: 0.3 }, arcade: { r: 0.5, wall: true, d: 0.45 },
  claw: { r: 0.6, wall: true, d: 0.55 }, prize: { r: 0.4, wall: true, d: 0.4 }, cart: { r: 0.5, wall: false, d: 0.5 }, bench: { r: 0.6, wall: true, d: 0.4 },
  planter: { r: 0.7, wall: false, d: 0.7, room: true }, bed: { r: 0.8, wall: true, d: 1.0 }, curtain: { r: 0, wall: true, d: 0.35 }, drip: { r: 0, wall: false, d: 0.2 },
  monolith: { r: 0.6, wall: false, d: 0.6, room: true }, crystal: { r: 0.5, wall: false, d: 0.5 },
};

const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
export function vi(f: { w: number }, x: number, z: number) { return z * (f.w + 1) + x; }
export function hi(f: { w: number }, x: number, z: number) { return z * f.w + x; }
/** the edge leaving cell (x, z) toward dir (0 north, 1 east, 2 south, 3 west) */
export function edgeOf(f: Floor | { w: number; h: number; vE: Uint8Array; hE: Uint8Array }, x: number, z: number, dir: number) {
  switch (dir) {
    case 0: return f.hE[hi(f, x, z)];
    case 1: return f.vE[vi(f, x + 1, z)];
    case 2: return f.hE[hi(f, x, z + 1)];
    default: return f.vE[vi(f, x, z)];
  }
}
function setEdge(f: { w: number; vE: Uint8Array; hE: Uint8Array }, x: number, z: number, dir: number, t: number) {
  switch (dir) {
    case 0: f.hE[hi(f, x, z)] = t; break;
    case 1: f.vE[vi(f, x + 1, z)] = t; break;
    case 2: f.hE[hi(f, x, z + 1)] = t; break;
    default: f.vE[vi(f, x, z)] = t;
  }
}
export const cellX = (cx: number) => (cx + 0.5) * CELL;
export const cellOf = (v: number) => Math.floor(v / CELL);

/** breadth-first distance (in cells) from a cell over every passable edge */
export function bfs(f: Floor | { w: number; h: number; vE: Uint8Array; hE: Uint8Array }, sx: number, sz: number, out?: Int16Array) {
  const n = f.w * f.h, d = out ?? new Int16Array(n);
  d.fill(-1);
  const q = new Int32Array(n); let qh = 0, qt = 0;
  if (sx < 0 || sz < 0 || sx >= f.w || sz >= f.h) return d;
  d[sz * f.w + sx] = 0; q[qt++] = sz * f.w + sx;
  while (qh < qt) {
    const c = q[qh++], x = c % f.w, z = (c / f.w) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k], nz = z + DZ[k];
      if (nx < 0 || nz < 0 || nx >= f.w || nz >= f.h) continue;
      const ni = nz * f.w + nx; if (d[ni] >= 0) continue;
      if (!pass(edgeOf(f, x, z, k))) continue;
      d[ni] = d[c] + 1; q[qt++] = ni;
    }
  }
  return d;
}

export function buildFloor(spec: FloorSpec): Floor {
  const R = rng(spec.seed), { w, h, level } = spec, arena = spec.kind === "boss";
  const vE = new Uint8Array((w + 1) * h).fill(E_WALL), hE = new Uint8Array(w * (h + 1)).fill(E_WALL);
  const g = { w, h, vE, hE };
  const room = new Int16Array(w * h).fill(-1);
  const inner = (x: number, z: number, dir: number) => { const nx = x + DX[dir], nz = z + DZ[dir]; return nx >= 0 && nz >= 0 && nx < w && nz < h; };
  if (arena) {
    // the boss hall: one open room with a ring of pillars and a few broken walls to hide behind
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { room[z * w + x] = 0; for (let k = 0; k < 4; k++) if (inner(x, z, k)) setEdge(g, x, z, k, E_OPEN); }
    const cx = w / 2, cz = h / 2;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.5, x = Math.floor(cx + Math.cos(a) * w * 0.3), z = Math.floor(cz + Math.sin(a) * h * 0.3);
      if (x > 0 && z > 0 && x < w - 1 && z < h - 1) setEdge(g, x, z, R() < 0.5 ? 1 : 2, E_WALL);
    }
  } else {
    // 1. a perfect maze (iterative depth-first carving)
    const seen = new Uint8Array(w * h), stack: number[] = [0]; seen[0] = 1;
    const dirs = [0, 1, 2, 3];
    while (stack.length) {
      const c = stack[stack.length - 1], x = c % w, z = (c / w) | 0;
      shuffle(R, dirs); let moved = false;
      for (const k of dirs) {
        const nx = x + DX[k], nz = z + DZ[k];
        if (nx < 0 || nz < 0 || nx >= w || nz >= h || seen[nz * w + nx]) continue;
        setEdge(g, x, z, k, E_OPEN); seen[nz * w + nx] = 1; stack.push(nz * w + nx); moved = true; break;
      }
      if (!moved) stack.pop();
    }
    // 2. knock loops through it
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) for (const k of [1, 2]) {
      if (!inner(x, z, k) || edgeOf(g, x, z, k) !== E_WALL) continue;
      if (R() < spec.braid) setEdge(g, x, z, k, R() < 0.35 ? E_DOOR : E_OPEN);
    }
    // 3. open rooms and pillar halls
    for (let r = 0; r < spec.rooms; r++) {
      const rw = 2 + Math.floor(R() * Math.min(5, w / 3)), rh = 2 + Math.floor(R() * Math.min(4, h / 3));
      const x0 = 1 + Math.floor(R() * Math.max(1, w - rw - 1)), z0 = 1 + Math.floor(R() * Math.max(1, h - rh - 1));
      for (let z = z0; z < Math.min(h, z0 + rh); z++) for (let x = x0; x < Math.min(w, x0 + rw); x++) {
        room[z * w + x] = r;
        if (x + 1 < x0 + rw && x + 1 < w) setEdge(g, x, z, 1, E_OPEN);
        if (z + 1 < z0 + rh && z + 1 < h) setEdge(g, x, z, 2, E_OPEN);
      }
    }
    // 4. doorways cut into some of the walls that are left
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) for (const k of [1, 2]) if (inner(x, z, k) && edgeOf(g, x, z, k) === E_WALL && R() < 0.08) setEdge(g, x, z, k, E_DOOR);
  }
  // pillars stand on corners in the middle of rooms (never where a wall meets them)
  const pillars: number[] = [];
  for (let z = 1; z < h; z++) for (let x = 1; x < w; x++) {
    const a = room[(z - 1) * w + x - 1], b = room[(z - 1) * w + x], c = room[z * w + x - 1], d = room[z * w + x];
    if (a < 0 || a !== b || a !== c || a !== d) continue;
    if (R() < (arena ? 0.22 : level.id === "pool" || level.id === "garage" || level.id === "void" ? 0.6 : 0.35)) pillars.push(x * CELL, z * CELL);
  }
  // the start (a corner) and the exit (the farthest cell on the outer wall)
  const sx = arena ? Math.floor(w / 2) : 0, sz = arena ? h - 1 : 0;
  const dist = bfs(g, sx, sz);
  let best = -1, ex = w - 1, ez = h - 1, edir = 1;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const onB = x === 0 || z === 0 || x === w - 1 || z === h - 1; if (!onB) continue;
    const d = dist[z * w + x] + R() * 2;
    if (arena ? z === 0 && Math.abs(x - w / 2) < 1 : d > best) { best = d; ex = x; ez = z; edir = z === 0 ? 0 : x === w - 1 ? 1 : z === h - 1 ? 2 : 3; }
  }
  if (arena) { ex = Math.floor(w / 2); ez = 0; edir = 0; }
  setEdge(g, ex, ez, edir, E_EXIT);
  let maxDist = 1; for (let i = 0; i < w * h; i++) maxDist = Math.max(maxDist, dist[i]);
  const exitYaw = Math.atan2(DX[edir], DZ[edir]); // facing out through the door
  const exit = { cx: ex, cz: ez, dir: edir, x: cellX(ex) + DX[edir] * CELL * 0.5, z: cellX(ez) + DZ[edir] * CELL * 0.5, yaw: exitYaw };
  // the start faces the most open direction
  let syaw = 0; for (const k of [2, 1, 3, 0]) if (pass(edgeOf(g, sx, sz, k))) { syaw = Math.atan2(-DX[k], -DZ[k]); break; } // the camera looks down -z
  const start = { x: cellX(sx), z: cellX(sz), yaw: arena ? 0 : syaw };

  // lamps on a lattice, plus one over every room cell on the lattice's half steps
  const L = level.lampEvery, lamps: number[] = [], on: number[] = [], fl: number[] = [];
  const lampAt = new Int16Array(w * h).fill(-1);
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const lat = (x % L === 0 && z % L === 0) || (room[z * w + x] >= 0 && (x + z) % 2 === 0 && L <= 2) || (x === sx && z === sz) || (x === ex && z === ez);
    if (!lat) continue;
    lampAt[z * w + x] = lamps.length / 2;
    lamps.push(cellX(x), cellX(z));
    const isOn = R() < level.lampOn || (x === sx && z === sz) || (x === ex && z === ez);
    on.push(isOn ? 1 : 0); fl.push(isOn && R() < level.flicker ? 1 : 0);
  }
  // checkpoints: the start, then junctions spread along the way to the exit
  const checkpoints: { x: number; z: number }[] = [{ x: start.x, z: start.z }];
  const used = new Uint8Array(w * h); used[sz * w + sx] = 1; used[ez * w + ex] = 1;
  if (!arena) for (const frac of [0.38, 0.7]) {
    let bi = -1, bd = 1e9;
    for (let i = 0; i < w * h; i++) {
      if (used[i] || dist[i] < 0) continue;
      const x = i % w, z = (i / w) | 0; let open = 0; for (let k = 0; k < 4; k++) if (pass(edgeOf(g, x, z, k))) open++;
      const dd = Math.abs(dist[i] - maxDist * frac) + (open >= 3 ? 0 : 3) + R() * 2;
      if (dd < bd) { bd = dd; bi = i; }
    }
    if (bi >= 0) { used[bi] = 1; checkpoints.push({ x: cellX(bi % w), z: cellX((bi / w) | 0) }); }
  }
  // objectives, spread far apart (farthest-point picking over the floor)
  const spots: Spot[] = [];
  const spread = (n: number, kind: SpotKind, minD: number) => {
    const picked: number[] = [];
    for (let k = 0; k < n; k++) {
      let bi = -1, bs = -1;
      for (let t = 0; t < 90; t++) {
        const i = Math.floor(R() * w * h); if (used[i] || dist[i] < minD) continue;
        const x = i % w, z = (i / w) | 0;
        let m = Math.hypot(x - sx, z - sz) * 0.7;
        for (const j of picked) m = Math.min(m, Math.hypot(x - (j % w), z - ((j / w) | 0)));
        const sc = m + R() * 1.5; if (sc > bs) { bs = sc; bi = i; }
      }
      if (bi < 0) continue;
      used[bi] = 1; picked.push(bi); spots.push({ kind, x: cellX(bi % w) + (R() - 0.5) * 1.2, z: cellX((bi / w) | 0) + (R() - 0.5) * 1.2 });
    }
  };
  if (spec.kind === "fragments") spread(spec.need, "fragment", 3);
  if (spec.kind === "blackout") spread(spec.need, "fuse", 3);
  if (spec.kind === "rescue") spread(spec.need, "cage", 3);
  if (spec.kind === "chase") spread(Math.max(2, Math.floor(spec.need / 2)), "fragment", 4);
  const cells = w * h;
  spread(arena ? 3 : Math.max(2, Math.floor(cells / 26)), "battery", 2);
  spread(arena ? 2 : Math.max(1, Math.floor(cells / 48)), "water", 2);
  spread(arena ? 3 : 2 + Math.floor(cells / 90), "power", 3);
  spread(arena ? 2 : 1 + Math.floor(cells / 110), "crate", 3);
  if (R() < 0.55 || arena) spread(1, "heart", 4);
  // coin trails along open runs
  const trails = arena ? 6 : Math.floor(cells / 7);
  for (let t = 0; t < trails; t++) {
    const i = Math.floor(R() * cells); if (used[i] && !arena) continue;
    const x = i % w, z = (i / w) | 0, k = Math.floor(R() * 4);
    if (!pass(edgeOf(g, x, z, k))) continue;
    const n = 3 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) spots.push({ kind: "coin", x: cellX(x) + DX[k] * (j - 1) * 1.1, z: cellX(z) + DZ[k] * (j - 1) * 1.1 });
  }
  // props: against walls in corridors, and the big ones out in the rooms
  const props: Prop[] = [];
  const kinds = level.props;
  for (let i = 0; i < cells; i++) {
    if (used[i] || (i === sz * w + sx)) continue;
    const x = i % w, z = (i / w) | 0;
    if (R() > (arena ? 0.12 : room[i] >= 0 ? 0.42 : 0.3)) continue;
    const kind = pick(R, kinds), info = PROP_INFO[kind];
    if (info.room && room[i] < 0) continue;
    const walls: number[] = []; for (let k = 0; k < 4; k++) if (solid(edgeOf(g, x, z, k))) walls.push(k);
    if (info.wall && walls.length) {
      const k = pick(R, walls), along = (R() - 0.5) * (CELL - 1.6 - info.r);
      const px = cellX(x) + DX[k] * (CELL / 2 - 0.12 - info.d / 2) + (DZ[k] !== 0 ? along : 0), pz = cellX(z) + DZ[k] * (CELL / 2 - 0.12 - info.d / 2) + (DX[k] !== 0 ? along : 0);
      props.push({ kind, x: px, z: pz, ry: Math.atan2(-DX[k], -DZ[k]), s: 0.9 + R() * 0.2, r: info.r });
    } else if (!info.wall) {
      props.push({ kind, x: cellX(x) + (R() - 0.5) * 1.6, z: cellX(z) + (R() - 0.5) * 1.6, ry: R() * Math.PI * 2, s: 0.88 + R() * 0.25, r: info.r });
    }
  }
  // what lives here (never near the start)
  const spawns: Spawn[] = [];
  const darkish = (i: number) => { const x = i % w, z = (i / w) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const j = (z + dz) * w + x + dx; if (x + dx >= 0 && z + dz >= 0 && x + dx < w && z + dz < h && lampAt[j] >= 0 && on[lampAt[j]]) return false; } return true; };
  const weights = level.entities.map((k, j) => [k, j === 0 ? 3 : 2] as const);
  for (let t = 0, made = 0; made < spec.enemies && t < spec.enemies * 12; t++) {
    const i = Math.floor(R() * cells); if (dist[i] < (arena ? 0 : 4)) continue;
    let kind = wpick(R, weights);
    if (kind === "smiler" && !darkish(i) && R() < 0.7) continue;
    if (kind === "mannequin" && room[i] < 0 && R() < 0.5) kind = pick(R, level.entities);
    spawns.push({ kind, x: cellX(i % w) + (R() - 0.5) * 2, z: cellX((i / w) | 0) + (R() - 0.5) * 2 }); made++;
  }
  // Grinjack's lair: far from the start, away from the exit
  let lb = -1, li = 0;
  for (let t = 0; t < 200; t++) { const i = Math.floor(R() * cells); const s = dist[i] - Math.hypot((i % w) - ex, ((i / w) | 0) - ez) * 0.4 + R() * 3; if (s > lb) { lb = s; li = i; } }
  const lair = arena ? { x: w * CELL * 0.5, z: h * CELL * 0.42 } : { x: cellX(li % w), z: cellX((li / w) | 0) };
  return {
    spec, w, h, vE, hE, room, pillars, lamps, lampOn: Uint8Array.from(on), lampFlick: Uint8Array.from(fl),
    start, exit, spots, props, spawns, lair, checkpoints, dist, arena, maxDist,
  };
}

/** is the straight line between two points blocked by a solid wall? (walks the grid in small steps) */
export function blocked(f: Floor, x0: number, z0: number, x1: number, z1: number) {
  const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), n = Math.ceil(L / 0.45);
  let ax = cellOf(x0), az = cellOf(z0);
  for (let i = 1; i <= n; i++) {
    const t = i / n, bx = cellOf(x0 + dx * t), bz = cellOf(z0 + dz * t);
    if (bx === ax && bz === az) continue;
    if (bx < 0 || bz < 0 || bx >= f.w || bz >= f.h) return true;
    if (bx !== ax && bz !== az) {
      const p1 = solid(edgeOf(f, ax, az, bx > ax ? 1 : 3)) || solid(edgeOf(f, bx, az, bz > az ? 2 : 0));
      const p2 = solid(edgeOf(f, ax, az, bz > az ? 2 : 0)) || solid(edgeOf(f, ax, bz, bx > ax ? 1 : 3));
      if (p1 && p2) return true;
    } else if (bx !== ax) { if (solid(edgeOf(f, ax, az, bx > ax ? 1 : 3))) return true; }
    else if (solid(edgeOf(f, ax, az, bz > az ? 2 : 0))) return true;
    ax = bx; az = bz;
  }
  return false;
}
export { DX, DZ };

/** how far a ray on the floor plan travels before it hits a solid wall (up to max) */
export function rayDist(f: Floor, x0: number, z0: number, dx: number, dz: number, max: number) {
  const step = 0.2; let ax = cellOf(x0), az = cellOf(z0);
  for (let d = step; d <= max; d += step) {
    const x = x0 + dx * d, z = z0 + dz * d, bx = cellOf(x), bz = cellOf(z);
    if (bx === ax && bz === az) continue;
    if (bx < 0 || bz < 0 || bx >= f.w || bz >= f.h) return d;
    if (bx !== ax && bz !== az) {
      const p1 = solid(edgeOf(f, ax, az, bx > ax ? 1 : 3)) || solid(edgeOf(f, bx, az, bz > az ? 2 : 0));
      const p2 = solid(edgeOf(f, ax, az, bz > az ? 2 : 0)) || solid(edgeOf(f, ax, bz, bx > ax ? 1 : 3));
      if (p1 && p2) return d;
    } else if (bx !== ax) { if (solid(edgeOf(f, ax, az, bx > ax ? 1 : 3))) return d; }
    else if (solid(edgeOf(f, ax, az, bz > az ? 2 : 0))) return d;
    // a doorway only lets you through its middle
    const t = bx !== ax ? edgeOf(f, ax, az, bx > ax ? 1 : 3) : bz !== az ? edgeOf(f, ax, az, bz > az ? 2 : 0) : 0;
    if (t === E_DOOR) { const along = bx !== ax ? z - (az + 0.5) * CELL : x - (ax + 0.5) * CELL; if (Math.abs(along) > 0.85) return d; }
    ax = bx; az = bz;
  }
  return max;
}
