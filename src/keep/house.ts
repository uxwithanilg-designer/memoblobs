// Ashkeep — builds a stretch of the castle from a stage's seed. The floor is a grid of 1 m tiles: thick stone walls
// and rooms carved out of them by splitting the floor again and again (the big early splits sometimes leave a long
// passage between the halves). Neighbouring rooms get a doorway through the wall between them — a plank door with iron
// straps, or an open stone arch — and a random tree of doorways links every room, with a few extra ones for loops (a
// way round when something is chasing you). You start in a cell at one end and the way out is the Great Gate in an
// outer wall at the far end, shut until you've done what the stage asks. On a Key Hunt some doors on the way are
// locked, and each key lies in the part of the floor you can already reach, deep in a side room. The Chase bars every
// side door so only the run is left. Then every room is furnished for what it is (bunks in a cell, racks in an armory,
// tomes in a library, barrels in a cellar, pews in a chapel, tombs in a crypt...) along its walls, never blocking a
// door or cutting the room in two; torches burn in some rooms; tapestries, shields, arrow slits, chains and cobwebs
// dress the walls; the keys, rune scrolls, cogs, relics, oil, potions and gold are laid out (some inside chests); and
// the traps are set: spike floors, swinging blades, dart plates and falling gates, never in the first room, never in a
// doorway, never two side by side. Everything here is plain data the game and the renderer share; doors, lamps, traps
// and items change as you play.
import { Rng, clamp } from "./core";
import { DIRS, bfs } from "./path";
import type { StageDef, TrapKind } from "./stages";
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
  /** an open stone arch: no door leaf, always open (a falling gate may hang in it) */
  arch: boolean;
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
/** painting: a tapestry banner; window: an arrow slit; sconce: a wall torch; mirror: a shield crest; chandelier: an iron candle ring;
 * fusebox: the gate winch; keypad: the rune lock; rug v 0-3 a rug, 4 straw, 5 a puddle; chain: chains hanging from the vault */
export type DecoKind = "painting" | "window" | "sconce" | "mirror" | "rug" | "web" | "chandelier" | "fusebox" | "keypad" | "chain";
export interface Deco { kind: DecoKind; x: number; y: number; face: number; v: number; w: number; h: number; lamp: number }
export interface Lamp { id: number; x: number; y: number; z: number; room: number; on: boolean; ritual: boolean; kind: "candle" | "torch" | "ring" | "fire" | "brazier"; k: number }
export type ItemKind = "key" | "note" | "fuse" | "mask" | "musicbox" | "battery" | "heart" | "shard";
export interface Item { id: number; kind: ItemKind; x: number; y: number; z: number; idx: number; taken: boolean; prop: number; face: number; room: number }

export interface Trap {
  id: number; kind: TrapKind; x: number; y: number;
  /** the way you cross it: 0 along x, 1 along y (a blade swings across that way, darts fly across it) */
  ax: 0 | 1;
  /** its timing: one cycle (s) and where in it the stage starts */
  per: number; ph: number;
  /** plates: the dart line across the plate runs from a to b (tile coordinates on the cross axis, a at the emitter's wall);
   *  gates: the doorway (door id) it hangs in */
  a: number; b: number; door: number;
  /** live: the clock, the stage of its cycle (spike 0 down 1 warn 2 up; blade: the swing angle; plate 0 set 1 clicked 2 firing 3 resetting;
   *  gate 0 up 1 rattling 2 down 3 rising), how far along (darts: the volley's front; gate: 0 up → 1 down) */
  t: number; st: number; v: number;
}

export interface House {
  def: StageDef; W: number; H: number;
  t: Uint8Array; room: Int16Array;
  /** prop id + 1 on the tiles a prop blocks, 0 where it's free */
  block: Int16Array;
  /** door id + 1 on door tiles */
  doorAt: Int16Array;
  rooms: Room[]; doors: Door[]; props: Prop[]; decos: Deco[]; lamps: Lamp[]; items: Item[]; traps: Trap[];
  /** trap id + 1 on trap tiles (gates: on their doorway) */
  trapAt: Int16Array;
  start: { x: number; y: number; yaw: number }; startRoom: number; exitRoom: number; exitDoor: number;
  /** the tile in front of the way out (inside) and the direction out */
  exitIn: { x: number; y: number; dir: number };
  /** what breaks the seal: the gate winch, the rune lock or the relic altar (props / decos) */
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
// what each room holds: [furniture, weight, most of it]. The PropKinds are shared with the renderer, which dresses them
// for the castle: cot a prison bunk, bed a straw bunk, wardrobe an iron-banded armoire, cabinet drawers, chest an iron-bound
// chest, piano a weapon rack, clock a stone pillar, fireplace a hearth, sofa a bench, plant grain sacks, bust a gargoyle,
// dollshelf a potion shelf, coffin a stone tomb, stove a cauldron, tub a water trough, easel a lectern, candelabra a brazier,
// car a hay cart, rack an iron cage, arcade a king's statue
const FURN: Record<RoomKind, F[]> = {
  cell: [["cot", 6, 2], ["crate", 2, 1], ["chest", 2, 1], ["barrel", 1, 1], ["plant", 1, 1], ["rack", 1, 1]],
  guard: [["table", 3, 1], ["chair", 3, 4], ["piano", 3, 2], ["wardrobe", 3, 2], ["chest", 3, 2], ["barrel", 2, 2], ["fireplace", 1, 1], ["crate", 1, 2]],
  armory: [["piano", 6, 5], ["chest", 3, 3], ["wardrobe", 3, 2], ["crate", 2, 3], ["bust", 1, 2], ["barrel", 1, 2], ["rack", 1, 1]],
  storeroom: [["crate", 6, 6], ["barrel", 5, 5], ["plant", 3, 4], ["chest", 3, 2], ["wardrobe", 2, 1], ["cabinet", 1, 1], ["car", 1, 1]],
  kitchen: [["stove", 4, 2], ["table", 3, 1], ["barrel", 3, 3], ["cabinet", 4, 3], ["crate", 2, 3], ["plant", 2, 2], ["wardrobe", 1, 1], ["tub", 1, 1]],
  cellar: [["barrel", 7, 8], ["crate", 4, 4], ["chest", 2, 2], ["plant", 2, 2], ["wardrobe", 1, 1], ["coffin", 1, 1]],
  library: [["bookshelf", 8, 9], ["desk", 2, 2], ["table", 2, 1], ["chair", 1, 3], ["easel", 1, 2], ["cabinet", 2, 2], ["wardrobe", 1, 1]],
  chapel: [["candelabra", 3, 2], ["bust", 2, 2], ["organ", 2, 1], ["chest", 1, 1], ["easel", 1, 1], ["coffin", 1, 1], ["wardrobe", 1, 1]],
  crypt: [["coffin", 6, 5], ["candelabra", 2, 2], ["bust", 2, 2], ["chest", 2, 1], ["clock", 1, 2], ["rack", 1, 1]],
  throne: [["clock", 3, 4], ["arcade", 2, 2], ["bust", 2, 2], ["candelabra", 2, 2], ["chest", 2, 1], ["wardrobe", 1, 1], ["sofa", 1, 2]],
  alchemy: [["dollshelf", 4, 4], ["desk", 3, 2], ["stove", 3, 1], ["cabinet", 3, 2], ["bookshelf", 2, 2], ["chest", 2, 1], ["wardrobe", 1, 1], ["barrel", 1, 1]],
  forge: [["stove", 3, 2], ["fireplace", 2, 1], ["barrel", 3, 3], ["crate", 2, 2], ["piano", 2, 2], ["chest", 2, 1], ["rack", 1, 1], ["wardrobe", 1, 1], ["car", 1, 1]],
  barracks: [["bed", 7, 4], ["chest", 3, 3], ["wardrobe", 3, 2], ["table", 1, 1], ["chair", 1, 2], ["barrel", 1, 1], ["piano", 1, 1]],
  dining: [["cabinet", 3, 2], ["chair", 2, 4], ["fireplace", 2, 1], ["clock", 1, 2], ["table", 2, 1], ["chest", 1, 1], ["wardrobe", 1, 1], ["sofa", 1, 2]],
  treasury: [["chest", 7, 6], ["cabinet", 3, 2], ["arcade", 1, 1], ["clock", 1, 2], ["bust", 1, 1], ["wardrobe", 1, 1], ["rack", 1, 1]],
  cistern: [["tub", 4, 2], ["barrel", 3, 3], ["crate", 2, 2], ["clock", 2, 3], ["coffin", 1, 1], ["chest", 1, 1], ["wardrobe", 1, 1]],
  bedchamber: [["bed", 7, 1], ["wardrobe", 4, 2], ["cabinet", 3, 2], ["chest", 2, 1], ["table", 1, 1], ["chair", 1, 2], ["fireplace", 1, 1], ["easel", 1, 1]],
  gallery: [["bust", 3, 3], ["arcade", 2, 2], ["clock", 2, 2], ["sofa", 2, 1], ["chest", 1, 1], ["wardrobe", 1, 1], ["candelabra", 1, 1]],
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
const BIG: RoomKind[] = ["throne", "chapel", "library", "dining", "gallery", "armory", "barracks", "cistern", "treasury"];
const SMALL: RoomKind[] = ["cell", "storeroom", "cellar", "alchemy", "bedchamber", "guard"];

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
    doors.push({ id, x: m.x, y: m.y, ax: m.ax, a: Math.floor(k / 4096), b: k % 4096, lock: -1, exit: false, barred: false, open: 0, want: 0, swing: r.chance(0.5) ? 1 : -1, busy: 0, arch: false });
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
  doors.push({ id: exitDoor, x: eo.x, y: eo.y, ax: eo.dir === 1 || eo.dir === 3 ? 0 : 1, a: exitRoom, b: -1, lock: wantKeys > 0 ? locks : -1, exit: true, barred: false, open: 0, want: 0, swing: 1, busy: 0, arch: false });
  t[I(eo.x, eo.y)] = DOOR; doorAt[I(eo.x, eo.y)] = exitDoor + 1;
  // some doorways are open stone arches (no leaf to shut: nothing slows a creature there, and you can't close it behind you)
  const archP = def.type === "chase" ? 0.12 : 0.22 + Math.min(1, def.d) * 0.12;
  for (const d of doors) if (!d.exit && !d.barred && d.lock < 0 && (rooms[d.a].kind === "hall" || rooms[d.b].kind === "hall" ? r.chance(archP * 1.5) : r.chance(archP))) { d.arch = true; d.open = 1; d.want = 1; }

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
      // passages: a gargoyle, a barrel, a crate or grain sacks now and then
      if (r.chance(0.45)) place(rm.id, r.pick(["bust", "barrel", "crate", "plant"] as PropKind[]));
      continue;
    }
    const table = FURN[rm.kind];
    const area = rm.w * rm.h;
    let budget = Math.round((rm.w + rm.h) * 0.8 + area * 0.04);
    if (rm.kind === "dining" && rm.w >= 5 && rm.h >= 5) { const tb = place(rm.id, "table", { center: true }); if (tb && r.chance(0.7)) tb.lamp = addLamp(tb.x + 0.5, tb.y + 0.5, 1.05, rm.id, "candle"); }
    if (rm.kind === "chapel" && rm.w >= 5 && rm.h >= 6) for (let k = 0; k < 4; k++) place(rm.id, "pew", { center: true });
    if (rm.kind === "library" && area >= 36) for (let k = 0; k < 2; k++) place(rm.id, "bookshelf", { center: true });
    if (rm.kind === "throne" && rm.w >= 5 && rm.h >= 5) place(rm.id, "arcade", { center: true });
    if (rm.kind === "crypt" && area >= 30 && r.chance(0.6)) place(rm.id, "coffin", { center: true });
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
      if (kind === "fireplace" || (kind === "stove" && r.chance(0.7))) { const [fx, fy] = DIRS[p.face]; const two = kind === "fireplace"; p.lamp = addLamp(p.x + (two && p.face % 2 === 0 ? 1 : 0.5) + fx * 0.45, p.y + (two && p.face % 2 === 1 ? 1 : 0.5) + fy * 0.45, kind === "fireplace" ? 0.7 : 0.6, rm.id, "fire", 0.9); }
      if (kind === "candelabra") p.lamp = addLamp(p.x + 0.5, p.y + 0.5, 1.25, rm.id, "brazier");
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
  const Wd = WORLDS[def.w];
  const noWindow: (RoomKind | "hall")[] = ["cellar", "crypt", "cistern", "treasury"];
  const crest: (RoomKind | "hall")[] = ["guard", "armory", "barracks", "throne", "gallery", "dining", "hall"];
  const chained: (RoomKind | "hall")[] = ["cell", "crypt", "forge", "guard", "cistern", "storeroom"];
  const strawy: (RoomKind | "hall")[] = ["cell", "barracks", "storeroom", "kitchen"];
  const wet: (RoomKind | "hall")[] = ["cistern", "cellar"];
  const free = (c: { x: number; y: number; f: number }) => !tallAt(c.x, c.y) && !wallUsed.has(wallFace(c.x, c.y, c.f));
  const torch = (c: { x: number; y: number; f: number }, rid: number, k = 0.85) => {
    const [dx, dy] = DIRS[c.f];
    deco("sconce", c.x, c.y, c.f, r.int(0, 3), 1, 1, addLamp(c.x + 0.5 + dx * 0.36, c.y + 0.5 + dy * 0.36, 2.0, rid, "torch", k));
  };
  for (const rm of rooms) {
    const F = faces(rm);
    // arrow slits in the outer walls (they flash when lightning strikes)
    if (!noWindow.includes(rm.kind)) for (const c of F) {
      const [dx, dy] = DIRS[c.f], ox = c.x + dx, oy = c.y + dy;
      if (!(ox === 0 || oy === 0 || ox === W - 1 || oy === H - 1)) continue;
      if (tallAt(c.x, c.y) || near[I(c.x, c.y)] || wallUsed.has(wallFace(c.x, c.y, c.f))) continue;
      const along = c.f % 2 === 0 ? [1, 0] : [0, 1];
      if (wallUsed.has(wallFace(c.x - along[0], c.y - along[1], c.f)) || wallUsed.has(wallFace(c.x + along[0], c.y + along[1], c.f))) continue;
      if (r.chance(Wd.weather !== "none" ? 0.3 : 0.16)) { deco("window", c.x, c.y, c.f, r.int(0, 2)); windows++; }
    }
    // wall torches: along a passage every few metres, round a room's walls; an iron candle ring over a big room
    const spots = r.shuffle(F.filter((c) => free(c) && !near[I(c.x, c.y)]));
    const want = rm.kind === "hall" ? Math.max(1, Math.round(Math.max(rm.w, rm.h) / 3.6)) : Math.max(1, Math.round((rm.w + rm.h) / 6));
    const placed: { x: number; y: number }[] = [];
    for (const c of spots) {
      if (placed.length >= want) break;
      if (placed.some((q) => Math.abs(q.x - c.x) + Math.abs(q.y - c.y) < (rm.kind === "hall" ? 3 : 2.5))) continue;
      torch(c, rm.id, rm.kind === "hall" ? 0.75 : 0.85); placed.push(c);
    }
    if (rm.kind !== "hall" && rm.w * rm.h >= 30 && r.chance(0.75)) {
      const lamp = addLamp(rm.x + rm.w / 2, rm.y + rm.h / 2, 2.45, rm.id, "ring", 1);
      decos.push({ kind: "chandelier", x: rm.x + rm.w / 2, y: rm.y + rm.h / 2, face: 0, v: r.int(0, 2), w: 1, h: 1, lamp });
    }
    // tapestries, a shield crest
    const pn = rm.kind === "gallery" || rm.kind === "throne" ? 5 : rm.kind === "hall" ? r.int(0, 2) : r.int(1, 3);
    const pf = r.shuffle(F.filter(free));
    for (let k = 0; k < Math.min(pn, pf.length); k++) deco("painting", pf[k].x, pf[k].y, pf[k].f, r.int(0, 11));
    if (crest.includes(rm.kind) && r.chance(0.55)) {
      const mf = F.filter(free);
      for (let k = 0; k < (rm.kind === "armory" || rm.kind === "throne" ? 2 : 1) && mf.length; k++) { const c = mf.splice(r.int(0, mf.length - 1), 1)[0]; deco("mirror", c.x, c.y, c.f, r.int(0, 5)); }
    }
    // straw, a rug or a puddle on the floor; chains from the vault; cobwebs in the corners
    if (rm.kind !== "hall" && rm.w >= 3 && rm.h >= 3 && r.chance(0.6)) {
      const v = wet.includes(rm.kind) ? 5 : strawy.includes(rm.kind) ? 4 : r.int(0, 3);
      decos.push({ kind: "rug", x: rm.x + rm.w / 2, y: rm.y + rm.h / 2, face: rm.w >= rm.h ? 1 : 0, v, w: Math.max(2, rm.w - 2), h: Math.max(2, rm.h - 2), lamp: -1 });
    }
    if (rm.kind === "hall" && Wd.motes === "drips" && r.chance(0.5)) decos.push({ kind: "rug", x: rm.x + rm.w / 2, y: rm.y + rm.h / 2, face: rm.w >= rm.h ? 1 : 0, v: 5, w: Math.max(1.5, rm.w - 1), h: Math.max(1.5, rm.h - 1), lamp: -1 });
    if (chained.includes(rm.kind)) for (let k = r.int(0, 2); k > 0; k--) {
      const x = rm.x + r.int(0, rm.w - 1), y = rm.y + r.int(0, rm.h - 1);
      if (!block[I(x, y)] && !near[I(x, y)]) decos.push({ kind: "chain", x: x + 0.5, y: y + 0.5, face: r.int(0, 3), v: r.int(0, 2), w: 1, h: 1, lamp: -1 });
    }
    for (let c = 0; c < 4; c++) if (r.chance(0.2)) decos.push({ kind: "web", x: c === 0 || c === 3 ? rm.x : rm.x + rm.w, y: c < 2 ? rm.y : rm.y + rm.h, face: c, v: 0, w: 1, h: 1, lamp: -1 });
    if (!lamps.some((l) => l.room === rm.id)) {
      const c = F.find((cc) => !wallUsed.has(wallFace(cc.x, cc.y, cc.f)));
      if (c) torch(c, rm.id, 0.75);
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
      p.lamp = addLamp(p.x + 0.5, p.y + 0.5, 1.25, rm.id, "brazier", 1.1, true);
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

  // ---------------------------------------------------------------- the traps
  const traps: Trap[] = [];
  const trapAt = new Int16Array(N);
  const tk = def.trapK;
  const passT = (i: number) => (t[i] === FLOOR && !block[i]) || (t[i] === DOOR && !doors[doorAt[i] - 1].barred);
  const pass1 = (x: number, y: number) => inb(x, y) && passT(I(x, y));
  const freeF = (x: number, y: number) => inb(x, y) && t[I(x, y)] === FLOOR && !block[I(x, y)];
  // the way from the start to the gate: traps like to sit on it
  const route = new Uint8Array(N);
  {
    const s0 = I(Math.floor(st.x), Math.floor(st.y));
    bfs(W, H, passT, I(eo.ix, eo.iy), dist, q);
    let c = s0;
    for (let n = 0; n < N && dist[c] > 0; n++) {
      route[c] = 1;
      const x = c % W, y = (c / W) | 0;
      let nx = -1;
      for (const [dx, dy] of DIRS) { if (!inb(x + dx, y + dy)) continue; const j = I(x + dx, y + dy); if (dist[j] >= 0 && dist[j] < dist[c]) { nx = j; break; } }
      if (nx < 0) break;
      c = nx;
    }
  }
  const itemTile = new Uint8Array(N);
  for (const it of items) if (it.prop < 0) { const ix = Math.floor(it.x), iy = Math.floor(it.y); if (inb(ix, iy)) itemTile[I(ix, iy)] = 1; }
  const okTrap = (x: number, y: number) => {
    if (!inb(x, y)) return false;
    const i = I(x, y);
    if (t[i] !== FLOOR || block[i] || near[i] || keep[i] || itemTile[i] || room[i] === startRoom) return false;
    if (Math.abs(x - eo.ix) + Math.abs(y - eo.iy) <= 2 || Math.abs(x - seal.x) + Math.abs(y - seal.y) <= 1) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inb(x + dx, y + dy) && trapAt[I(x + dx, y + dy)]) return false;
    let n = 0;
    for (const [dx, dy] of DIRS) if (pass1(x + dx, y + dy)) n++;
    return n >= 2;
  };
  /** the way you'd walk across this tile (0 along x, 1 along y) */
  const axisAt = (x: number, y: number): 0 | 1 => {
    const h = pass1(x - 1, y) && pass1(x + 1, y), v = pass1(x, y - 1) && pass1(x, y + 1);
    if (h && !v) return 0;
    if (v && !h) return 1;
    const rm = rooms[room[I(x, y)]];
    if (rm.kind === "hall") return rm.w >= rm.h ? 0 : 1;
    if (route[I(x, y)]) { if (route[I(x - 1, y)] || route[I(x + 1, y)]) return 0; if (route[I(x, y - 1)] || route[I(x, y + 1)]) return 1; }
    return r.chance(0.5) ? 0 : 1;
  };
  const choke = (x: number, y: number) => {
    const h = pass1(x - 1, y) && pass1(x + 1, y), v = pass1(x, y - 1) && pass1(x, y + 1);
    return h !== v || rooms[room[I(x, y)]].kind === "hall";
  };
  const mk = (kind: TrapKind, x: number, y: number, ax: 0 | 1, per: number): Trap => {
    const id = traps.length;
    const tr: Trap = { id, kind, x, y, ax, per, ph: r.range(0, per), a: 0, b: 0, door: -1, t: 0, st: 0, v: 0 };
    traps.push(tr); trapAt[I(x, y)] = id + 1;
    return tr;
  };
  const tiles: { x: number; y: number; on: boolean }[] = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (t[I(x, y)] === FLOOR && room[I(x, y)] !== startRoom) tiles.push({ x, y, on: !!route[I(x, y)] });
  const pickTiles = (onRoute: number, ok: (x: number, y: number) => boolean) => {
    const a = r.shuffle(tiles.filter((c) => ok(c.x, c.y)));
    const on = a.filter((c) => c.on), off = a.filter((c) => !c.on);
    return r.chance(onRoute) ? [...on, ...off] : [...off, ...on];
  };
  // falling gates hang in open arches (a side way first: the main way only when there's no other)
  if (def.traps.gate > 0) {
    const onPath = new Set(pathK.map((k) => doorOfK.get(k)));
    const arches = r.shuffle(doors.filter((d) => d.arch && !d.exit && !d.barred && d.a !== startRoom && d.b !== startRoom));
    arches.sort((p2, q2) => (onPath.has(p2.id) ? 1 : 0) - (onPath.has(q2.id) ? 1 : 0));
    for (const d of arches.slice(0, def.traps.gate)) {
      const tr = mk("gate", d.x, d.y, d.ax, 12.5 - 2.5 * tk + r.range(-1, 1.5));
      tr.door = d.id;
    }
  }
  // swinging blades: in passages and narrow ways, swinging across them
  for (let k = 0, list = pickTiles(0.5, (x, y) => okTrap(x, y) && choke(x, y)); k < list.length && traps.filter((x) => x.kind === "blade").length < def.traps.blade; k++) {
    const c = list[k]; if (!okTrap(c.x, c.y)) continue;
    mk("blade", c.x, c.y, axisAt(c.x, c.y), 2.7 - 0.9 * tk + r.range(-0.15, 0.15));
  }
  // spike floors
  for (let k = 0, list = pickTiles(0.6, okTrap); k < list.length && traps.filter((x) => x.kind === "spike").length < def.traps.spike; k++) {
    const c = list[k]; if (!okTrap(c.x, c.y)) continue;
    mk("spike", c.x, c.y, axisAt(c.x, c.y), 4.6 - 1.5 * tk + r.range(-0.3, 0.3));
  }
  // dart plates: step on one and darts fly across it from a slot in the wall (per: the delay before they fly)
  for (let k = 0, list = pickTiles(0.55, okTrap); k < list.length && traps.filter((x) => x.kind === "plate").length < def.traps.plate; k++) {
    const c = list[k]; if (!okTrap(c.x, c.y)) continue;
    const ax = axisAt(c.x, c.y), cx = ax === 0 ? 0 : 1, cy = 1 - cx;
    // walk across both ways to the first thing in the way
    let lo = 0, hi = 0;
    while (lo < 5 && freeF(c.x - cx * (lo + 1), c.y - cy * (lo + 1))) lo++;
    while (hi < 5 && freeF(c.x + cx * (hi + 1), c.y + cy * (hi + 1))) hi++;
    const wallLo = inb(c.x - cx * (lo + 1), c.y - cy * (lo + 1)) && t[I(c.x - cx * (lo + 1), c.y - cy * (lo + 1))] === WALL && lo < 5;
    const wallHi = inb(c.x + cx * (hi + 1), c.y + cy * (hi + 1)) && t[I(c.x + cx * (hi + 1), c.y + cy * (hi + 1))] === WALL && hi < 5;
    if (!wallLo && !wallHi) continue;
    const at = cx ? c.x : c.y;
    const loE = at - lo, hiE = at + hi + 1;
    const tr = mk("plate", c.x, c.y, ax, 0.62 - 0.22 * tk);
    const fromLo = wallLo && (!wallHi || r.chance(0.5));
    tr.a = fromLo ? loE : hiE; tr.b = fromLo ? hiE : loE;
  }

  return {
    def, W, H, t, room, block, doorAt, rooms, doors, props, decos, lamps, items, traps, trapAt,
    start: { x: st.x, y: st.y, yaw }, startRoom, exitRoom, exitDoor, exitIn: { x: eo.ix, y: eo.iy, dir: eo.dir }, seal, code, keys,
    spawns, run, windows,
  };
}

/** the world position (centre) of a tile */
export const tileC = (i: number, W: number) => ({ x: (i % W) + 0.5, y: ((i / W) | 0) + 0.5 });
