// Afterhum — builds a stretch of the halls from a stage's seed. The floor is a grid of 1 m tiles: thick walls
// and rooms carved out of them by splitting the floor again and again (the big early splits sometimes leave a long
// hallway between the halves). Neighbouring rooms get a door through the wall between them; a random tree of doors
// links every room, and a few extra doors make loops (a way round when something is chasing you). You start in a room
// at one end and the way out is an old door in an outer wall at the far end, sealed until you've done what the stage
// asks. On a Key Hunt some doors on the way are locked, and each key lies in the part of the floor you can already
// reach, deep in a side room. The Chase boards up every side door so only the run is left. Then every room is
// furnished for what it is (beds and wardrobes in a bedroom, shelves in a library, barrels in a cellar, pews in a
// chapel...) along its walls, never blocking a door or cutting the room in two; lamps are lit in some rooms; windows,
// paintings, mirrors, sconces, rugs and cobwebs dress the walls; and the keys, notes, fuses, masks, batteries, hearts
// and moon shards are laid out (some inside drawers and chests). Everything here is plain data the game and the
// renderer share; doors, lamps and items change as you play.
import { Rng, clamp } from "./core";
import { DIRS, bfs } from "./path";
import type { StageDef } from "./stages";
import { WORLDS, type RoomKind } from "./worlds";

export const WALL = 0, FLOOR = 1, DOOR = 2;

export interface Room { id: number; x: number; y: number; w: number; h: number; kind: RoomKind | "hall"; region: number; lit: boolean; power: boolean; dist: number; deg: number }
export interface Door {
  id: number; x: number; y: number;
  /** 0: you go through it along x (it sits in a north–south wall); 1: along y */
  ax: 0 | 1;
  a: number; b: number;
  /** -1 none, else the key (index) that opens it */
  lock: number;
  exit: boolean; barred: boolean;
  /** 0 closed → 1 wide open, and where it's heading; which way it swings */
  open: number; want: number; swing: 1 | -1;
  /** a creature is working the handle (s left) */
  busy: number;
}
export type PropKind = "bed" | "cot" | "wardrobe" | "cabinet" | "chest" | "bookshelf" | "table" | "desk" | "chair" | "piano" | "clock" | "fireplace" | "sofa" | "barrel" | "crate"
  | "plant" | "bust" | "dollshelf" | "pew" | "organ" | "coffin" | "stove" | "tub" | "easel" | "candelabra" | "altar" | "car" | "rack" | "arcade";
export interface Prop {
  id: number; kind: PropKind;
  /** the tiles it covers start here and run `len` tiles along its wall */
  x: number; y: number; len: number;
  /** the side it faces (0 north, 1 east, 2 south, 3 west) */
  face: number;
  room: number;
  hide: boolean; search: boolean;
  /** what's inside (an item id), and whether you've looked */
  item: number; searched: boolean;
  lamp: number;
  v: number;
}
export type DecoKind = "painting" | "window" | "sconce" | "mirror" | "rug" | "web" | "chandelier" | "fusebox" | "keypad" | "panel";
export interface Deco { kind: DecoKind; x: number; y: number; face: number; v: number; w: number; h: number; lamp: number }
export interface Lamp { id: number; x: number; y: number; z: number; room: number; on: boolean; ritual: boolean; kind: "candle" | "sconce" | "chandelier" | "fire" | "candelabra" | "window" | "panel" | "vend"; k: number }
export type ItemKind = "key" | "note" | "fuse" | "mask" | "musicbox" | "battery" | "heart" | "shard";
export interface Item { id: number; kind: ItemKind; x: number; y: number; z: number; idx: number; taken: boolean; prop: number; face: number; room: number }

export interface House {
  def: StageDef; W: number; H: number;
  t: Uint8Array; room: Int16Array;
  /** prop id + 1 on the tiles a prop blocks, 0 where it's free */
  block: Int16Array;
  /** door id + 1 on door tiles */
  doorAt: Int16Array;
  rooms: Room[]; doors: Door[]; props: Prop[]; decos: Deco[]; lamps: Lamp[]; items: Item[];
  start: { x: number; y: number; yaw: number }; startRoom: number; exitRoom: number; exitDoor: number;
  /** the tile in front of the way out (inside) and the direction out */
  exitIn: { x: number; y: number; dir: number };
  /** what breaks the seal: the fuse box, the cipher lock or the altar (props / decos) */
  seal: { kind: "fusebox" | "keypad" | "altar" | "none"; x: number; y: number };
  code: { sym: number[]; dig: number[] };
  keys: number;
  spawns: { x: number; y: number }[];
  /** the Chase: the rooms of the run in order */
  run: number[];
  /** windows on the outer walls flash when lightning strikes */
  windows: number;
}

type F = [PropKind, number, number];
const FURN: Record<RoomKind, F[]> = {
  parlor: [["sofa", 3, 1], ["table", 3, 2], ["chair", 2, 3], ["clock", 1, 1], ["fireplace", 2, 1], ["plant", 2, 2], ["bookshelf", 1, 2], ["cabinet", 2, 2], ["bust", 1, 1], ["piano", 0.6, 1]],
  bedroom: [["bed", 7, 1], ["wardrobe", 4, 2], ["cabinet", 3, 2], ["chest", 2, 1], ["table", 1, 1], ["chair", 1, 2], ["plant", 1, 1]],
  library: [["bookshelf", 7, 9], ["table", 2, 2], ["chair", 1, 3], ["cabinet", 2, 2], ["clock", 1, 1], ["bust", 1, 2]],
  study: [["desk", 4, 1], ["bookshelf", 3, 4], ["cabinet", 3, 2], ["chest", 2, 1], ["chair", 1, 2], ["clock", 1, 1], ["easel", 1, 1]],
  dining: [["cabinet", 3, 2], ["chair", 2, 4], ["clock", 1, 1], ["fireplace", 2, 1], ["plant", 1, 2], ["table", 2, 1]],
  kitchen: [["stove", 4, 2], ["cabinet", 5, 4], ["barrel", 2, 3], ["crate", 2, 3], ["table", 2, 1]],
  cellar: [["barrel", 6, 8], ["crate", 4, 5], ["chest", 2, 2], ["cabinet", 1, 1]],
  gallery: [["bust", 3, 3], ["plant", 2, 3], ["sofa", 2, 1], ["cabinet", 1, 1]],
  chapel: [["candelabra", 3, 3], ["bust", 2, 2], ["organ", 2, 1], ["chest", 1, 1]],
  ward: [["cot", 6, 4], ["cabinet", 3, 3], ["chair", 2, 2], ["wardrobe", 1, 1]],
  attic: [["crate", 5, 5], ["chest", 3, 2], ["wardrobe", 2, 2], ["dollshelf", 2, 2], ["easel", 1, 1], ["barrel", 1, 2]],
  music: [["piano", 4, 1], ["organ", 1, 1], ["chair", 2, 3], ["bookshelf", 1, 2], ["clock", 1, 1], ["cabinet", 1, 1]],
  workshop: [["desk", 3, 2], ["dollshelf", 4, 3], ["easel", 2, 1], ["crate", 2, 3], ["cabinet", 2, 2], ["chest", 2, 1]],
  crypt: [["coffin", 5, 4], ["candelabra", 3, 2], ["bust", 2, 2], ["chest", 2, 1]],
  greenhouse: [["plant", 8, 9], ["table", 2, 2], ["barrel", 1, 2], ["tub", 1, 1], ["crate", 1, 2]],
  ballroom: [["plant", 3, 4], ["bust", 2, 2], ["sofa", 2, 2], ["piano", 1, 1], ["clock", 1, 1]],
  bath: [["tub", 5, 1], ["cabinet", 3, 2], ["plant", 1, 1], ["wardrobe", 1, 1]],
  // the halls: mostly empty rooms, a few boxes, a locker, filing cabinets
  empty: [["crate", 3, 3], ["chest", 3, 2], ["cabinet", 2, 1], ["wardrobe", 2, 2], ["chair", 1, 2], ["bust", 1, 1], ["barrel", 1, 1]],
  office: [["desk", 5, 3], ["cabinet", 4, 3], ["chair", 2, 3], ["piano", 1, 1], ["clock", 1, 1], ["plant", 2, 2], ["wardrobe", 2, 2], ["easel", 1, 1], ["coffin", 1, 1]],
  storage: [["bookshelf", 5, 6], ["crate", 5, 5], ["chest", 3, 3], ["wardrobe", 2, 2], ["coffin", 2, 1], ["barrel", 2, 2]],
  breakroom: [["fireplace", 3, 1], ["table", 2, 1], ["chair", 2, 4], ["stove", 3, 1], ["cabinet", 3, 2], ["barrel", 1, 1], ["clock", 1, 1], ["wardrobe", 2, 1], ["sofa", 1, 1]],
  poolroom: [["tub", 3, 2], ["cot", 3, 2], ["plant", 2, 2], ["bust", 1, 1], ["chest", 1, 1], ["wardrobe", 2, 1]],
  garage: [["car", 6, 3], ["barrel", 3, 3], ["crate", 3, 3], ["bust", 2, 2], ["coffin", 1, 1], ["cabinet", 2, 1], ["wardrobe", 1, 1]],
  shop: [["bookshelf", 4, 4], ["dollshelf", 2, 2], ["sofa", 2, 1], ["crate", 2, 2], ["cabinet", 2, 2], ["wardrobe", 2, 1], ["plant", 1, 1], ["chest", 1, 1]],
  arcade: [["arcade", 6, 5], ["chair", 1, 2], ["fireplace", 2, 1], ["sofa", 1, 1], ["cabinet", 1, 1], ["wardrobe", 2, 1], ["crate", 1, 2]],
  servers: [["rack", 7, 7], ["desk", 2, 1], ["cabinet", 2, 2], ["crate", 2, 2], ["wardrobe", 2, 1], ["chest", 1, 1]],
  classroom: [["desk", 3, 2], ["table", 3, 3], ["chair", 2, 4], ["easel", 2, 1], ["bookshelf", 1, 2], ["cabinet", 2, 2], ["wardrobe", 2, 2], ["clock", 1, 1]],
  waiting: [["pew", 3, 2], ["sofa", 2, 2], ["plant", 2, 2], ["table", 1, 1], ["clock", 1, 1], ["dollshelf", 1, 1], ["cabinet", 2, 1], ["wardrobe", 1, 1]],
  clinic: [["cot", 5, 3], ["cabinet", 3, 3], ["chair", 1, 2], ["wardrobe", 2, 2], ["stove", 1, 1], ["easel", 1, 1], ["chest", 1, 1]],
  motel: [["bed", 7, 1], ["wardrobe", 3, 1], ["cabinet", 3, 2], ["chest", 1, 1], ["table", 1, 1], ["chair", 1, 1], ["dollshelf", 1, 1], ["plant", 1, 1]],
  pipes: [["barrel", 5, 5], ["crate", 4, 4], ["coffin", 2, 1], ["cabinet", 2, 2], ["wardrobe", 1, 1], ["chest", 2, 2]],
  theater: [["pew", 5, 3], ["sofa", 2, 1], ["dollshelf", 1, 1], ["crate", 2, 2], ["wardrobe", 2, 2], ["chest", 2, 1], ["candelabra", 1, 1]],
  archive: [["bookshelf", 7, 8], ["desk", 2, 1], ["cabinet", 4, 3], ["chest", 2, 2], ["wardrobe", 1, 1], ["chair", 1, 1]],
};
export const PROP: Record<PropKind, { len: number; tall: boolean; hide?: boolean; search?: boolean }> = {
  bed: { len: 2, tall: false, hide: true }, cot: { len: 2, tall: false, hide: true }, wardrobe: { len: 1, tall: true, hide: true },
  cabinet: { len: 1, tall: false, search: true }, chest: { len: 1, tall: false, search: true }, bookshelf: { len: 1, tall: true },
  table: { len: 1, tall: false }, desk: { len: 2, tall: false, search: true }, chair: { len: 1, tall: false }, piano: { len: 2, tall: false },
  clock: { len: 1, tall: true }, fireplace: { len: 2, tall: true }, sofa: { len: 2, tall: false }, barrel: { len: 1, tall: false },
  crate: { len: 1, tall: false, search: true }, plant: { len: 1, tall: false }, bust: { len: 1, tall: false }, dollshelf: { len: 1, tall: true },
  pew: { len: 3, tall: false }, organ: { len: 2, tall: true }, coffin: { len: 2, tall: false, hide: true }, stove: { len: 1, tall: false },
  tub: { len: 2, tall: false }, easel: { len: 1, tall: false }, candelabra: { len: 1, tall: false }, altar: { len: 1, tall: false },
  car: { len: 2, tall: false }, rack: { len: 1, tall: true }, arcade: { len: 1, tall: true },
};
const BIG: RoomKind[] = ["ballroom", "dining", "chapel", "library", "greenhouse", "gallery", "garage", "poolroom", "storage", "archive", "arcade", "theater", "servers"];
const SMALL: RoomKind[] = ["bath", "study", "bedroom", "cellar", "attic", "motel", "clinic", "breakroom"];

export function buildHouse(def: StageDef): House {
  for (let k = 0; k < 40; k++) {
    const h = tryBuild(def, new Rng((def.seed + k * 7919) >>> 0));
    if (h) return h;
  }
  // a fall-back that can't fail: a smaller, simpler floor
  return tryBuild({ ...def, W: 20, H: 18, keys: Math.min(def.keys, 2) }, new Rng(def.seed ^ 0xabcdef), true)!;
}

function tryBuild(def: StageDef, r: Rng, simple = false): House | null {
  const W = def.W, H = def.H, N = W * H;
  const t = new Uint8Array(N); // all wall
  const room = new Int16Array(N).fill(-1);
  const rooms: Room[] = [];
  const I = (x: number, y: number) => y * W + x;
  const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
  const kindsFrom = WORLDS[def.remix ? def.w2 : def.w].rooms;

  // ---------------------------------------------------------------- split the floor into rooms
  const hallP = simple ? 0 : def.type === "chase" ? 0.25 : 0.55;
  const leaves: { x: number; y: number; w: number; h: number; hall: boolean }[] = [];
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    const minR = 3, maxR = 7 + r.int(0, 2);
    const canV = w >= minR * 2 + 1, canH = h >= minR * 2 + 1;
    const big = w > maxR || h > maxR;
    if ((!canV && !canH) || (!big && (w * h <= 30 || r.chance(0.4)))) { leaves.push({ x, y, w, h, hall: false }); return; }
    let vert = w > h * 1.15 ? true : h > w * 1.15 ? false : r.chance(0.5);
    if (vert && !canV) vert = false;
    if (!vert && !canH) vert = true;
    const dim = vert ? w : h;
    if (depth <= 1 && dim >= minR * 2 + 4 && r.chance(hallP)) {
      const p = r.int(minR, dim - minR - 4);
      if (vert) { split(x, y, p, h, depth + 1); leaves.push({ x: x + p + 1, y, w: 2, h, hall: true }); split(x + p + 4, y, w - p - 4, h, depth + 1); }
      else { split(x, y, w, p, depth + 1); leaves.push({ x, y: y + p + 1, w, h: 2, hall: true }); split(x, y + p + 4, w, h - p - 4, depth + 1); }
      return;
    }
    const p = r.int(minR, dim - minR - 1);
    if (vert) { split(x, y, p, h, depth + 1); split(x + p + 1, y, w - p - 1, h, depth + 1); }
    else { split(x, y, w, p, depth + 1); split(x, y + p + 1, w, h - p - 1, depth + 1); }
  };
  split(1, 1, W - 2, H - 2, 0);
  for (const L of leaves) {
    const id = rooms.length;
    const area = L.w * L.h;
    let kind: RoomKind | "hall" = L.hall ? "hall" : r.pick(kindsFrom);
    if (!L.hall && area >= 40) { const b = kindsFrom.filter((k) => BIG.includes(k)); if (b.length) kind = r.pick(b); }
    else if (!L.hall && area <= 15) { const s = kindsFrom.filter((k) => SMALL.includes(k)); if (s.length && r.chance(0.7)) kind = r.pick(s); }
    if (!L.hall && Math.min(L.w, L.h) < 3) kind = "hall";
    rooms.push({ id, x: L.x, y: L.y, w: L.w, h: L.h, kind, region: 0, lit: false, power: false, dist: 0, deg: 0 });
    for (let yy = L.y; yy < L.y + L.h; yy++) for (let xx = L.x; xx < L.x + L.w; xx++) { t[I(xx, yy)] = FLOOR; room[I(xx, yy)] = id; }
  }
  if (rooms.length < 3) return null;

  // ---------------------------------------------------------------- where doors can go
  const cand = new Map<number, { x: number; y: number; ax: 0 | 1 }[]>();
  const key = (a: number, b: number) => (a < b ? a * 4096 + b : b * 4096 + a);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (t[I(x, y)] !== WALL) continue;
    const L = room[I(x - 1, y)], R = room[I(x + 1, y)], U = room[I(x, y - 1)], D = room[I(x, y + 1)];
    if (L >= 0 && R >= 0 && L !== R && t[I(x, y - 1)] === WALL && t[I(x, y + 1)] === WALL) { const k = key(L, R); if (!cand.has(k)) cand.set(k, []); cand.get(k)!.push({ x, y, ax: 0 }); }
    if (U >= 0 && D >= 0 && U !== D && t[I(x - 1, y)] === WALL && t[I(x + 1, y)] === WALL) { const k = key(U, D); if (!cand.has(k)) cand.set(k, []); cand.get(k)!.push({ x, y, ax: 1 }); }
  }
  const pairs = [...cand.keys()].map((k) => ({ a: Math.floor(k / 4096), b: k % 4096, w: 0, k }));
  for (const p of pairs) p.w = r.next() - (rooms[p.a].kind === "hall" || rooms[p.b].kind === "hall" ? 0.35 : 0);
  // a random spanning tree (Prim)
  const inTree = new Uint8Array(rooms.length); inTree[0] = 1;
  const treeK = new Set<number>();
  let count = 1;
  while (count < rooms.length) {
    let best: (typeof pairs)[number] | null = null;
    for (const p of pairs) if (inTree[p.a] !== inTree[p.b] && (!best || p.w < best.w)) best = p;
    if (!best) return null;
    inTree[best.a] = 1; inTree[best.b] = 1; treeK.add(best.k); count++;
  }
  const adj: { to: number; k: number }[][] = rooms.map(() => []);
  for (const p of pairs) if (treeK.has(p.k)) { adj[p.a].push({ to: p.b, k: p.k }); adj[p.b].push({ to: p.a, k: p.k }); }
  const treeDist = (from: number) => {
    const d = new Int32Array(rooms.length).fill(-1), par = new Int32Array(rooms.length).fill(-1), via = new Int32Array(rooms.length).fill(-1);
    d[from] = 0; const q = [from];
    while (q.length) { const a = q.shift()!; for (const e of adj[a]) if (d[e.to] < 0) { d[e.to] = d[a] + 1; par[e.to] = a; via[e.to] = e.k; q.push(e.to); } }
    return { d, par, via };
  };
  const far = (d: Int32Array, ok: (i: number) => boolean) => { let b = -1; for (let i = 0; i < d.length; i++) if (ok(i) && (b < 0 || d[i] > d[b] || (d[i] === d[b] && r.chance(0.5)))) b = i; return b; };
  const A = far(treeDist(r.int(0, rooms.length - 1)).d, () => true);
  let startRoom = A;
  if (rooms[A].kind === "hall") { const nb = adj[A].find((e) => rooms[e.to].kind !== "hall"); if (nb) startRoom = nb.to; }
  const fromStart = treeDist(startRoom);
  const touches = (rm: Room) => rm.x === 1 || rm.y === 1 || rm.x + rm.w === W - 1 || rm.y + rm.h === H - 1;
  let exitRoom = far(fromStart.d, (i) => i !== startRoom && rooms[i].kind !== "hall" && touches(rooms[i]));
  if (exitRoom < 0) exitRoom = far(fromStart.d, (i) => i !== startRoom && touches(rooms[i]));
  if (exitRoom < 0 || fromStart.d[exitRoom] < Math.min(2, rooms.length - 1)) return null;
  for (const rm of rooms) { rm.dist = fromStart.d[rm.id]; rm.deg = adj[rm.id].length; }

  // the main path (doors from start to the way out)
  const pathK: number[] = [], pathRooms: number[] = [exitRoom];
  for (let c = exitRoom; c !== startRoom; c = fromStart.par[c]) { pathK.unshift(fromStart.via[c]); pathRooms.unshift(fromStart.par[c]); }

  // ---------------------------------------------------------------- make the doors
  const doors: Door[] = [];
  const doorAt = new Int16Array(N);
  const doorOfK = new Map<number, number>();
  const makeDoor = (k: number) => {
    const c = cand.get(k)!;
    const s = c.slice().sort((p, q) => (p.ax === 0 ? p.y - q.y : p.x - q.x));
    const m = s[clamp(Math.floor(s.length / 2 + r.range(-0.3, 0.3) * s.length), 0, s.length - 1)];
    const id = doors.length;
    doors.push({ id, x: m.x, y: m.y, ax: m.ax, a: Math.floor(k / 4096), b: k % 4096, lock: -1, exit: false, barred: false, open: 0, want: 0, swing: r.chance(0.5) ? 1 : -1, busy: 0 });
    t[I(m.x, m.y)] = DOOR; doorAt[I(m.x, m.y)] = id + 1; doorOfK.set(k, id);
    return id;
  };
  for (const k of treeK) makeDoor(k);
  // locks along the main path (Key Hunt, Masquerade): the last key opens the way out itself
  const wantKeys = def.type === "keys" || def.type === "boss" ? Math.max(1, def.keys) : 0;
  const locks = Math.max(0, Math.min(wantKeys - 1, pathK.length - 1));
  const lockAt: number[] = [];
  for (let i = 0; i < locks; i++) {
    let pi = Math.round(((i + 1) / (locks + 1)) * pathK.length);
    pi = clamp(pi, 1, pathK.length - 1);
    while (lockAt.includes(pi) && pi < pathK.length - 1) pi++;
    if (lockAt.includes(pi)) continue;
    lockAt.push(pi);
  }
  lockAt.sort((a, b) => a - b);
  lockAt.forEach((pi, i) => { doors[doorOfK.get(pathK[pi])!].lock = i; });
  // regions: how many locked doors lie between a room and the start
  const region = new Int32Array(rooms.length).fill(-1); region[startRoom] = 0;
  { const q = [startRoom]; while (q.length) { const a = q.shift()!; for (const e of adj[a]) if (region[e.to] < 0) { region[e.to] = region[a] + (doors[doorOfK.get(e.k)!].lock >= 0 ? 1 : 0); q.push(e.to); } } }
  for (const rm of rooms) rm.region = region[rm.id];
  // the Chase: board up every side door; otherwise a few loops (never across a lock)
  const run: number[] = [];
  if (def.type === "chase") {
    const onPath = new Set(pathK);
    for (const d of doors) if (!onPath.has(key(d.a, d.b))) d.barred = true;
    run.push(...pathRooms);
  } else {
    const loopP = simple ? 0.2 : 0.38;
    for (const p of pairs) if (!treeK.has(p.k) && region[p.a] === region[p.b] && r.chance(loopP)) { makeDoor(p.k); rooms[p.a].deg++; rooms[p.b].deg++; }
  }

  // ---------------------------------------------------------------- the way out: an old door in an outer wall of the last room
  const ex = rooms[exitRoom];
  const exits: { x: number; y: number; dir: number; ix: number; iy: number }[] = [];
  for (let x = ex.x + 1; x < ex.x + ex.w - 1; x++) {
    if (ex.y === 1) exits.push({ x, y: 0, dir: 0, ix: x, iy: 1 });
    if (ex.y + ex.h === H - 1) exits.push({ x, y: H - 1, dir: 2, ix: x, iy: H - 2 });
  }
  for (let y = ex.y + 1; y < ex.y + ex.h - 1; y++) {
    if (ex.x === 1) exits.push({ x: 0, y, dir: 3, ix: 1, iy: y });
    if (ex.x + ex.w === W - 1) exits.push({ x: W - 1, y, dir: 1, ix: W - 2, iy: y });
  }
  if (!exits.length) return null;
  const eo = exits[Math.floor(exits.length / 2 + r.range(-0.25, 0.25) * exits.length) % exits.length];
  const exitDoor = doors.length;
  doors.push({ id: exitDoor, x: eo.x, y: eo.y, ax: eo.dir === 1 || eo.dir === 3 ? 0 : 1, a: exitRoom, b: -1, lock: wantKeys > 0 ? locks : -1, exit: true, barred: false, open: 0, want: 0, swing: 1, busy: 0 });
  t[I(eo.x, eo.y)] = DOOR; doorAt[I(eo.x, eo.y)] = exitDoor + 1;

  // ---------------------------------------------------------------- furnish the rooms
  const block = new Int16Array(N);
  const near = new Uint8Array(N); // keep clear: around doors
  const keep = new Uint8Array(N); // keep clear: in front of a wardrobe, a bed, a chest
  for (const d of doors) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = d.x + dx, y = d.y + dy; if (inb(x, y)) near[I(x, y)] = 1; }
  for (const d of doors) {
    // and the tile two steps in from the doorway, on both sides
    const v = d.ax === 0 ? [[2, 0], [-2, 0]] : [[0, 2], [0, -2]];
    for (const [dx, dy] of v) { const x = d.x + dx, y = d.y + dy; if (inb(x, y)) near[I(x, y)] = 1; }
  }
  const props: Prop[] = [];
  const decos: Deco[] = [];
  const lamps: Lamp[] = [];
  const wallUsed = new Set<number>();
  const isWall = (x: number, y: number) => !inb(x, y) || t[I(x, y)] === WALL;
  const freeT = (x: number, y: number, rid: number) => inb(x, y) && room[I(x, y)] === rid && t[I(x, y)] === FLOOR && !block[I(x, y)] && !near[I(x, y)] && !keep[I(x, y)];
  const roomDoors = (rid: number) => doors.filter((d) => (d.a === rid || d.b === rid) && !d.barred);
  const inward = (d: Door, rid: number) => {
    const rm = rooms[rid];
    const cands = d.ax === 0 ? [[d.x - 1, d.y], [d.x + 1, d.y]] : [[d.x, d.y - 1], [d.x, d.y + 1]];
    for (const [x, y] of cands) if (inb(x, y) && room[I(x, y)] === rm.id) return I(x, y);
    return -1;
  };
  const dist = new Int32Array(N), q = new Int32Array(N);
  const roomOk = (rid: number) => {
    const rm = rooms[rid];
    const starts = roomDoors(rid).map((d) => inward(d, rid)).filter((i) => i >= 0);
    if (!starts.length) return true;
    bfs(W, H, (i) => room[i] === rid && !block[i], starts[0], dist, q);
    for (const s of starts) if (dist[s] < 0) return false;
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) { const i = I(x, y); if (!block[i] && dist[i] < 0) return false; }
    return true;
  };
  const addLamp = (x: number, y: number, z: number, rid: number, kind: Lamp["kind"], k = 1, ritual = false) => {
    const id = lamps.length; lamps.push({ id, x, y, z, room: rid, on: false, ritual, kind, k }); return id;
  };
  const place = (rid: number, kind: PropKind, opts: { center?: boolean } = {}): Prop | null => {
    const rm = rooms[rid], P = PROP[kind];
    const tries: { x: number; y: number; f: number }[] = [];
    if (opts.center) {
      for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++) for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++) tries.push({ x, y, f: r.chance(0.5) ? 0 : 2 });
    } else {
      for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++)
        for (let f = 0; f < 4; f++) { const [dx, dy] = DIRS[f]; if (isWall(x + dx, y + dy) && t[I(x + dx, y + dy)] !== DOOR) tries.push({ x, y, f }); }
    }
    r.shuffle(tries);
    for (const c of tries.slice(0, 14)) {
      const ax = c.f === 0 || c.f === 2 ? 1 : 0, ay = 1 - ax;
      const tiles: number[] = [];
      let ok = true;
      for (let k = 0; k < P.len; k++) {
        const x = c.x + ax * k, y = c.y + ay * k;
        if (!freeT(x, y, rid)) { ok = false; break; }
        if (!opts.center) { const [dx, dy] = DIRS[c.f]; if (!isWall(x + dx, y + dy) || t[I(x + dx, y + dy)] === DOOR) { ok = false; break; } }
        tiles.push(I(x, y));
      }
      if (!ok) continue;
      const face = (c.f + 2) % 4;
      const id = props.length;
      // the tiles in front must stay open for anything you hide in or search
      const front = tiles.map((i) => { const x = i % W, y = (i / W) | 0, [dx, dy] = DIRS[face]; return inb(x + dx, y + dy) ? I(x + dx, y + dy) : -1; });
      if ((P.hide || P.search) && front.some((f) => f < 0 || room[f] !== rid || block[f])) continue;
      for (const i of tiles) block[i] = id + 1;
      if (!roomOk(rid)) { for (const i of tiles) block[i] = 0; continue; }
      if (P.hide || P.search) for (const f of front) keep[f] = 1;
      const p: Prop = { id, kind, x: c.x, y: c.y, len: P.len, face, room: rid, hide: !!P.hide && r.chance(def.hide), search: !!P.search, item: -1, searched: false, lamp: -1, v: r.int(0, 3) };
      props.push(p);
      return p;
    }
    return null;
  };
  for (const rm of rooms) {
    if (rm.kind === "hall") {
      // halls: a wet-floor sign, a chair or a box now and then
      if (r.chance(0.45)) place(rm.id, r.pick(["bust", "chair", "crate", "plant"] as PropKind[]));
      continue;
    }
    const table = FURN[rm.kind];
    const area = rm.w * rm.h;
    let budget = Math.round((rm.w + rm.h) * 0.8 + area * 0.04);
    if (rm.kind === "dining" && rm.w >= 5 && rm.h >= 5) { const tb = place(rm.id, "table", { center: true }); if (tb && r.chance(0.7)) tb.lamp = addLamp(tb.x + 0.5, tb.y + 0.5, 1.05, rm.id, "candle"); }
    if (rm.kind === "chapel" && rm.w >= 5 && rm.h >= 6) for (let k = 0; k < 4; k++) place(rm.id, "pew", { center: true });
    if (rm.kind === "library" && area >= 36) for (let k = 0; k < 2; k++) place(rm.id, "bookshelf", { center: true });
    const counts = new Map<PropKind, number>();
    let guard = 0;
    while (budget > 0 && guard++ < 40) {
      const tot = table.reduce((s, f) => s + ((counts.get(f[0]) ?? 0) < f[2] ? f[1] : 0), 0);
      if (tot <= 0) break;
      let pick = r.next() * tot, kind: PropKind = table[0][0];
      for (const f of table) { if ((counts.get(f[0]) ?? 0) >= f[2]) continue; pick -= f[1]; if (pick <= 0) { kind = f[0]; break; } }
      const p = place(rm.id, kind);
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      budget -= p ? PROP[kind].len : 1;
      if (!p) continue;
      if (kind === "fireplace") { const [fx, fy] = DIRS[p.face]; p.lamp = addLamp(p.x + (p.face % 2 === 0 ? 1 : 0.5) + fx * 0.45, p.y + (p.face % 2 === 1 ? 1 : 0.5) + fy * 0.45, 1.1, rm.id, "vend", 0.9); }
      if (kind === "candelabra") p.lamp = addLamp(p.x + 0.5, p.y + 0.5, 1.5, rm.id, "candelabra");
      if ((kind === "table" || kind === "desk") && r.chance(0.55)) p.lamp = addLamp(p.x + 0.5, p.y + 0.5, 1.0, rm.id, "candle", 0.8);
    }
  }

  // ---------------------------------------------------------------- lamps, windows and wall dressing
  const wallFace = (x: number, y: number, f: number) => I(x, y) * 4 + f;
  const tallAt = (x: number, y: number) => { const b = block[I(x, y)]; return b > 0 && PROP[props[b - 1].kind].tall; };
  const faces = (rm: Room) => {
    const out: { x: number; y: number; f: number }[] = [];
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++)
      for (let f = 0; f < 4; f++) { const [dx, dy] = DIRS[f]; if (isWall(x + dx, y + dy) && (!inb(x + dx, y + dy) || t[I(x + dx, y + dy)] === WALL)) out.push({ x, y, f }); }
    return out;
  };
  const deco = (kind: DecoKind, x: number, y: number, face: number, v = 0, w = 1, h = 1, lamp = -1) => { decos.push({ kind, x, y, face, v, w, h, lamp }); wallUsed.add(wallFace(x, y, face)); };
  let windows = 0;
  const noWindow: (RoomKind | "hall")[] = ["cellar", "crypt"];
  const Wd = WORLDS[def.w];
  for (const rm of rooms) {
    const F = faces(rm);
    // windows on the outer walls (the halls have none: only a level with weather gets them)
    if (Wd.weather !== "none" && !noWindow.includes(rm.kind)) for (const c of F) {
      const [dx, dy] = DIRS[c.f], ox = c.x + dx, oy = c.y + dy;
      if (!(ox === 0 || oy === 0 || ox === W - 1 || oy === H - 1)) continue;
      if (tallAt(c.x, c.y) || near[I(c.x, c.y)] || wallUsed.has(wallFace(c.x, c.y, c.f))) continue;
      const along = c.f % 2 === 0 ? [1, 0] : [0, 1];
      if (wallUsed.has(wallFace(c.x - along[0], c.y - along[1], c.f)) || wallUsed.has(wallFace(c.x + along[0], c.y + along[1], c.f))) continue;
      if (r.chance(0.3)) { deco("window", c.x, c.y, c.f, r.int(0, 2)); windows++; }
    }
    // fluorescent panels in the ceiling: down the middle of a hall every three metres, a grid in a room
    const panel = (x: number, y: number, k = 0.8) => { const lamp = addLamp(x, y, 2.92, rm.id, "panel", k); decos.push({ kind: "panel", x, y, face: rm.w >= rm.h ? 1 : 0, v: r.int(0, 3), w: 1, h: 1, lamp }); };
    if (rm.kind === "hall") {
      const horiz = rm.w >= rm.h, n = Math.max(1, Math.round((horiz ? rm.w : rm.h) / 3));
      for (let k = 0; k < n; k++) {
        const along2 = ((k + 0.5) / n) * (horiz ? rm.w : rm.h);
        panel(horiz ? rm.x + along2 : rm.x + rm.w / 2, horiz ? rm.y + rm.h / 2 : rm.y + along2, 0.75);
      }
    } else {
      const nx = Math.max(1, Math.round(rm.w / 3.2)), ny = Math.max(1, Math.round(rm.h / 3.2));
      for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
        if (nx * ny > 4 && r.chance(0.12)) continue; // a dead tube here and there
        panel(rm.x + ((k + 0.5) / nx) * rm.w, rm.y + ((j + 0.5) / ny) * rm.h, nx * ny > 2 ? 0.8 : 1);
      }
    }
    // paintings, a mirror
    const pn = rm.kind === "gallery" ? 5 : rm.kind === "hall" ? r.int(1, 3) : r.int(1, 3);
    const pf = r.shuffle(F.filter((c) => !tallAt(c.x, c.y) && !wallUsed.has(wallFace(c.x, c.y, c.f))));
    for (let k = 0; k < Math.min(pn, pf.length); k++) deco("painting", pf[k].x, pf[k].y, pf[k].f, r.int(0, 11));
    if ((rm.kind === "bedroom" || rm.kind === "bath") && r.chance(0.6)) {
      const mf = F.filter((c) => !tallAt(c.x, c.y) && !wallUsed.has(wallFace(c.x, c.y, c.f)));
      if (mf.length) { const c = r.pick(mf); deco("mirror", c.x, c.y, c.f, 0); }
    }
    // a rug, cobwebs in the corners
    if (rm.kind !== "hall" && rm.w >= 4 && rm.h >= 4 && r.chance(0.55)) decos.push({ kind: "rug", x: rm.x + rm.w / 2, y: rm.y + rm.h / 2, face: rm.w >= rm.h ? 1 : 0, v: r.int(0, 3), w: Math.max(2, rm.w - 2), h: Math.max(2, rm.h - 2), lamp: -1 });
    for (let c = 0; c < 4; c++) if (r.chance(0.06)) decos.push({ kind: "web", x: c === 0 || c === 3 ? rm.x : rm.x + rm.w, y: c < 2 ? rm.y : rm.y + rm.h, face: c, v: 0, w: 1, h: 1, lamp: -1 });
    if (!lamps.some((l) => l.room === rm.id)) {
      const c = F.find((cc) => !wallUsed.has(wallFace(cc.x, cc.y, cc.f)));
      if (c) { const [dx, dy] = DIRS[c.f]; deco("sconce", c.x, c.y, c.f, 0, 1, 1, addLamp(c.x + 0.5 + dx * 0.4, c.y + 0.5 + dy * 0.4, 2.05, rm.id, "sconce", 0.75)); }
    }
  }
  // which rooms burn a lamp (the first room always, unless the power is out)
  for (const rm of rooms) {
    rm.lit = def.lit > 0 && (rm.id === startRoom || r.chance(def.lit));
    rm.power = rm.lit || r.chance(0.55);
  }
  for (const l of lamps) l.on = rooms[l.room].lit;

  // ---------------------------------------------------------------- what breaks the seal
  const seal: House["seal"] = { kind: "none", x: eo.ix, y: eo.iy };
  const along = eo.dir % 2 === 0 ? [1, 0] : [0, 1];
  const sealTile = (needFree: boolean) => {
    for (const s of [2, -2, 3, -3, 1, -1]) {
      const x = eo.ix + along[0] * s, y = eo.iy + along[1] * s;
      if (!inb(x, y) || room[I(x, y)] !== exitRoom || t[I(x, y)] !== FLOOR) continue;
      if (needFree && block[I(x, y)]) continue;
      return { x, y };
    }
    return { x: eo.ix, y: eo.iy };
  };
  if (def.type === "fuses" || def.type === "code" || def.type === "boss") {
    const s = sealTile(false);
    seal.kind = def.type === "fuses" ? "fusebox" : "keypad"; seal.x = s.x; seal.y = s.y;
    decos.push({ kind: seal.kind === "fusebox" ? "fusebox" : "keypad", x: s.x, y: s.y, face: eo.dir, v: 0, w: 1, h: 1, lamp: -1 });
  } else if (def.type === "masks") {
    // the altar stands a step into the room beside the way out
    let done = false;
    // beside the way out first, else anywhere in the exit's room (nearest first)
    const spots: [number, number][] = [2, -2, 3, -3, 4, -4].map((k) => [eo.ix + along[0] * k, eo.iy + along[1] * k]);
    const er = rooms[exitRoom];
    const rest: [number, number][] = [];
    for (let y = er.y; y < er.y + er.h; y++) for (let x = er.x; x < er.x + er.w; x++) rest.push([x, y]);
    rest.sort((p, q) => Math.hypot(p[0] - eo.ix, p[1] - eo.iy) - Math.hypot(q[0] - eo.ix, q[1] - eo.iy));
    for (const [x, y] of [...spots, ...rest]) {
      // never in a doorway's way (it would shut the exit's room off), nor where you'd stand to open furniture
      if (!inb(x, y) || room[I(x, y)] !== exitRoom || block[I(x, y)] || near[I(x, y)] || t[I(x, y)] !== FLOOR) continue;
      if (props.some((pr) => { const [fx, fy] = DIRS[pr.face]; for (let k = 0; k < pr.len; k++) { const px = pr.x + (pr.face % 2 === 0 ? k : 0), py = pr.y + (pr.face % 2 === 1 ? k : 0); if (px + fx === x && py + fy === y) return true; } return false; })) continue;
      const id = props.length;
      block[I(x, y)] = id + 1;
      if (!roomOk(exitRoom)) { block[I(x, y)] = 0; continue; }
      props.push({ id, kind: "altar", x, y, len: 1, face: (eo.dir + 2) % 4, room: exitRoom, hide: false, search: false, item: -1, searched: false, lamp: addLamp(x + 0.5, y + 0.5, 1.2, exitRoom, "candle", 0.7), v: 0 });
      seal.kind = "altar"; seal.x = x; seal.y = y; done = true; break;
    }
    if (!done) return null;
    lamps[lamps.length - 1].on = true;
  }

  // ---------------------------------------------------------------- items
  const items: Item[] = [];
  const used = new Uint8Array(N);
  const st = { x: 0, y: 0 };
  const floorTile = (rid: number, avoidWall = false): number => {
    const rm = rooms[rid], cands: number[] = [];
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) {
      const i = I(x, y);
      if (block[i] || near[i] || used[i] || t[i] !== FLOOR) continue;
      if (avoidWall && (x === rm.x || y === rm.y || x === rm.x + rm.w - 1 || y === rm.y + rm.h - 1) && rm.w > 2 && rm.h > 2) continue;
      cands.push(i);
    }
    return cands.length ? r.pick(cands) : -1;
  };
  const addItem = (kind: ItemKind, idx: number, rid: number, inside: boolean): Item | null => {
    const id = items.length;
    if (inside) {
      const box = r.shuffle(props.filter((p) => p.room === rid && p.search && p.item < 0));
      if (box.length) {
        const p = box[0]; p.item = id;
        const [fx, fy] = DIRS[p.face];
        const it: Item = { id, kind, x: p.x + 0.5 + fx * 0.3, y: p.y + 0.5 + fy * 0.3, z: 0.7, idx, taken: false, prop: p.id, face: -1, room: rid };
        items.push(it); return it;
      }
    }
    if (kind === "note" && r.chance(0.7)) {
      // pinned to a wall
      const F = faces(rooms[rid]).filter((c) => !tallAt(c.x, c.y) && !wallUsed.has(wallFace(c.x, c.y, c.f)) && !near[I(c.x, c.y)] && !block[I(c.x, c.y)]);
      if (F.length) {
        const c = r.pick(F); wallUsed.add(wallFace(c.x, c.y, c.f));
        const [dx, dy] = DIRS[c.f];
        const it: Item = { id, kind, x: c.x + 0.5 + dx * 0.47, y: c.y + 0.5 + dy * 0.47, z: 1.45, idx, taken: false, prop: -1, face: c.f, room: rid };
        items.push(it); return it;
      }
    }
    const i = floorTile(rid, kind === "shard");
    if (i < 0) return null;
    used[i] = 1;
    const it: Item = { id, kind, x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5, z: kind === "shard" ? 0.55 : 0.85, idx, taken: false, prop: -1, face: -1, room: rid };
    items.push(it); return it;
  };
  // rooms by how far they are from the start, the far ones first
  const byFar = (ok: (rm: Room) => boolean) => r.shuffle(rooms.filter(ok)).sort((a, b) => b.dist - a.dist + r.range(-1.5, 1.5));
  const notStart = (rm: Room) => rm.id !== startRoom;
  const spread = (kind: ItemKind, n: number, inside: number, ok: (rm: Room) => boolean = notStart) => {
    const list = byFar(ok);
    let got = 0;
    for (let k = 0; got < n && k < list.length * 3; k++) {
      const rm = list[k % list.length];
      if (k < list.length && items.some((it) => it.kind === kind && it.room === rm.id)) continue;
      if (addItem(kind, got, rm.id, r.chance(inside))) got++;
    }
    return got;
  };
  let keys = 0;
  if (wantKeys > 0) {
    // key i opens lock i: it lies in region i (reachable once the earlier locks are open), as far from its entrance as possible
    for (let i = 0; i <= locks; i++) {
      const rs = byFar((rm) => rm.region === i && rm.id !== exitRoom && (i > 0 || rm.id !== startRoom || rooms.filter((x) => x.region === 0).length === 1));
      const pool = rs.length ? rs : byFar((rm) => rm.region === i);
      let it: Item | null = null;
      for (const rm of pool) { it = addItem("key", i, rm.id, r.chance(def.inside)); if (it) break; }
      if (!it) return null;
      keys++;
    }
  }
  const code = { sym: [] as number[], dig: [] as number[] };
  if (def.digits > 0) {
    code.sym = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, def.digits);
    code.dig = code.sym.map(() => r.int(0, 9));
    // notes go where you can reach them: on a Masquerade, before the last lock
    if (spread("note", def.digits, def.inside * 0.7, (rm) => notStart(rm) || def.n <= 3) < def.digits) return null;
  }
  if (def.fuses > 0 && spread("fuse", def.fuses, def.inside) < def.fuses) return null;
  if (def.masks > 0 && spread("mask", def.masks, def.inside) < def.masks) return null;
  if (def.type === "echo") {
    const rs = byFar((rm) => rm.dist >= Math.max(2, rooms[exitRoom].dist * 0.5) && rm.id !== exitRoom);
    let ok = false;
    for (const rm of rs) if (addItem("musicbox", 0, rm.id, r.chance(def.inside))) { ok = true; break; }
    if (!ok) return null;
  }
  // ritual candelabras (Candle Rite): unlit, in different rooms, spread out
  if (def.candles > 0) {
    const list = byFar(notStart);
    let got = 0;
    for (let k = 0; got < def.candles && k < list.length * 2; k++) {
      const rm = list[k % list.length];
      if (k < list.length && props.some((p) => p.kind === "candelabra" && p.room === rm.id && lamps[p.lamp]?.ritual)) continue;
      const p = place(rm.id, "candelabra", { center: rm.w >= 4 && rm.h >= 4 && r.chance(0.5) }) ?? place(rm.id, "candelabra");
      if (!p) continue;
      p.lamp = addLamp(p.x + 0.5, p.y + 0.5, 1.5, rm.id, "candelabra", 1.1, true);
      got++;
    }
    if (got < def.candles) return null;
  }
  if (def.type !== "chase") {
    spread("battery", def.batteries, 0.3, () => true);
    if (def.hearts > 0) spread("heart", def.hearts, 0.4);
    spread("shard", def.shards, 0.25, (rm) => notStart(rm) && (rm.deg <= 1 || r.chance(0.4)));
  } else {
    // the Chase: a few shards on the run itself
    for (let k = 1; k < run.length - 1; k += 3) addItem("shard", k, run[k], false);
  }

  // ---------------------------------------------------------------- where you start and where they wait
  const sr = rooms[startRoom];
  {
    let best = -1, bd = 1e9;
    for (let y = sr.y; y < sr.y + sr.h; y++) for (let x = sr.x; x < sr.x + sr.w; x++) {
      const i = I(x, y); if (block[i] || used[i] || t[i] !== FLOOR) continue;
      const dd = Math.abs(x + 0.5 - (sr.x + sr.w / 2)) + Math.abs(y + 0.5 - (sr.y + sr.h / 2));
      if (dd < bd) { bd = dd; best = i; }
    }
    if (best < 0) return null;
    st.x = (best % W) + 0.5; st.y = ((best / W) | 0) + 0.5;
  }
  const firstDoor = pathK.length ? doors[doorOfK.get(pathK[0])!] : doors[exitDoor];
  const yaw = Math.atan2(-(firstDoor.x + 0.5 - st.x), -(firstDoor.y + 0.5 - st.y));
  const spawns: { x: number; y: number }[] = [];
  const maxD = Math.max(1, ...rooms.map((rm) => rm.dist));
  const far3 = r.shuffle(rooms.filter((rm) => rm.dist >= Math.max(2, maxD * 0.5) && rm.id !== startRoom));
  for (const rm of far3.length ? far3 : rooms.filter((x) => x.id !== startRoom)) {
    const i = floorTile(rm.id);
    if (i >= 0) spawns.push({ x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5 });
    if (spawns.length >= 8) break;
  }
  if (!spawns.length) return null;

  return {
    def, W, H, t, room, block, doorAt, rooms, doors, props, decos, lamps, items,
    start: { x: st.x, y: st.y, yaw }, startRoom, exitRoom, exitDoor, exitIn: { x: eo.ix, y: eo.iy, dir: eo.dir }, seal, code, keys,
    spawns, run, windows,
  };
}

/** the world position (centre) of a tile */
export const tileC = (i: number, W: number) => ({ x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5 });
