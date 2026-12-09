// Mossblade — building a stage. A stage is a long side-scrolling strip of tiles: a start, a string of rooms and the
// glowing door. Each room comes from one of eighteen hand-tuned room makers (a pit, stairs, a spike field under
// one-way ledges, a chain of spirit lamps or bomb flowers over thorns, a wall-jump chimney, a drop, a crusher hall,
// moving platforms, a spring up a cliff, an enemy arena, drones over a gap, a crumbling bridge, a corridor under
// ceiling spikes, a mine field, turret alley…), sized for what the hero can do — a run jump clears about four tiles,
// a dash three more, every lamp gives the dash back — so every room can always be crossed. Rooms unlock and grow
// harder with the stage's difficulty; checkpoint flags sit every few rooms. Boss stages end in a walled arena.
import { Rng, clamp } from "./core";
import type { Foe, Land } from "./lands";
import type { StageDef } from "./stages";

export const TS = 16;          // pixels per tile
export const ROWS = 30;
export const E = 0, SOLID = 1, PLAT = 2, SPIKE_U = 3, SPIKE_D = 4, SPIKE_L = 5, SPIKE_R = 6, CRUMBLE = 7;
export const isSolid = (t: number) => t === SOLID || t === CRUMBLE;
export const isSpike = (t: number) => t >= SPIKE_U && t <= SPIKE_R;

export type EntKind = "start" | "door" | "flag" | "lamp" | "bomb" | "spring" | "crusher" | "mover" | "seed" | "cage" | "gate" | "boss" | Foe;
export interface Ent { k: EntKind; x: number; y: number; a?: number; b?: number }
export interface Level { w: number; h: number; t: Uint8Array; ents: Ent[]; startX: number; startY: number; doorX: number; doorY: number; arena: [number, number] | null }

const GROUND_FOES: Foe[] = ["goblin", "frog", "knight", "turret", "slime", "hedgehog", "archer", "gunner", "golem"];
const AIR_FOES: Foe[] = ["drone", "bat", "wisp", "mine", "hornet"];
/** when each enemy may start turning up (by difficulty) */
const UNLOCK: Record<Foe, number> = { goblin: 0, frog: 0, drone: 0, bat: 0, slime: 0, mine: 0.02, turret: 0.03, hedgehog: 0.04, archer: 0.06, wisp: 0.06, knight: 0.08, hornet: 0.1, gunner: 0.16, golem: 0.24, minislime: 9 };
/** this stage's cast: the district's own enemies plus a different mix of others every stage */
function roster(land: Land, d: number, r: Rng): Foe[] {
  const extra = r.shuffle((Object.keys(UNLOCK) as Foe[]).filter((f) => UNLOCK[f] <= d + 0.02 && !land.foes.includes(f)));
  const set = [...land.foes, ...extra.slice(0, 2 + Math.round(d * 3))];
  if (!set.some((f) => AIR_FOES.includes(f))) set.push(r.pick(["drone", "bat"] as Foe[]));
  return set;
}

class G {
  t: Uint8Array; ents: Ent[] = []; air: [number, number][] = []; ground: [number, number][] = [];
  cast: Foe[];
  constructor(public w: number, public r: Rng, public d: number, public land: Land) { this.t = new Uint8Array(w * ROWS); this.cast = roster(land, d, r); }
  set(x: number, y: number, v: number) { if (x >= 0 && y >= 0 && x < this.w && y < ROWS) this.t[y * this.w + x] = v; }
  get(x: number, y: number) { return x < 0 || y < 0 || x >= this.w || y >= ROWS ? SOLID : this.t[y * this.w + x]; }
  /** solid ground from row y down */
  col(x: number, y: number, v = SOLID) { for (let yy = Math.max(0, y); yy < ROWS; yy++) this.set(x, yy, v); }
  floor(x0: number, x1: number, y: number) { for (let x = x0; x < x1; x++) this.col(x, y); }
  /** a pit with thorns at the bottom */
  pit(x0: number, x1: number, fy: number) { for (let x = x0; x < x1; x++) { this.col(x, Math.min(ROWS - 2, fy + 4)); this.set(x, Math.min(ROWS - 3, fy + 3), SPIKE_U); } }
  add(k: EntKind, x: number, y: number, a?: number, b?: number) { this.ents.push({ k, x, y, a, b }); }
  foe(ground: boolean, x: number, y: number) {
    const pool = this.cast.filter((f) => (ground ? GROUND_FOES : AIR_FOES).includes(f));
    if (!pool.length) return false;
    this.add(this.r.pick(pool), x, y);
    return true;
  }
  /** how many enemies a room of this size gets at this difficulty */
  foes(base: number) { return Math.max(0, Math.round(base * (0.7 + this.d * 1.6) + this.r.range(-0.4, 0.4))); }
}

type Room = (g: G, x0: number, fy: number) => { w: number; fy: number };
const minFy = 9, maxFy = 24;

const ROOMS: { id: string; from: number; weight: number; make: Room }[] = [
  { id: "meadow", from: 0, weight: 1, make: (g, x0, fy) => {
    const w = g.r.int(8, 12); g.floor(x0, x0 + w, fy);
    for (let x = x0 + 2; x < x0 + w - 1; x += 3) g.air.push([x, fy - 3]);
    g.ground.push([x0 + Math.floor(w / 2), fy - 1]);
    for (let i = 0; i < g.foes(1.2); i++) g.foe(true, x0 + g.r.int(3, w - 2), fy - 1);
    return { w, fy };
  } },
  { id: "gap", from: 0, weight: 1.4, make: (g, x0, fy) => {
    const gap = clamp(2 + Math.round(g.d * 4.5 + g.r.range(-0.6, 0.8)), 2, 7), w = gap + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + gap, fy);
    const fy2 = clamp(fy + (gap >= 4 ? g.r.int(0, 1) : g.r.int(-1, 1)), minFy, maxFy); g.floor(x0 + 3 + gap, x0 + w, fy2);
    if (gap >= 6) g.add("lamp", x0 + 3 + gap / 2, fy - 2.6);
    if (g.d > 0.15 && g.r.chance(0.3 + g.d * 0.4)) g.foe(false, x0 + 3 + gap / 2, fy - 4);
    g.air.push([x0 + 3 + gap / 2, fy - 3]);
    return { w, fy: fy2 };
  } },
  { id: "stairs", from: 0, weight: 1, make: (g, x0, fy) => {
    const up = fy > 14 ? true : fy < 12 ? false : g.r.chance(0.5), n = g.r.int(2, 4);
    let x = x0, y = fy;
    for (let i = 0; i < n; i++) { const sw = g.r.int(2, 3); g.floor(x, x + sw, y); g.air.push([x + 1, y - 3]); x += sw; y = clamp(y + (up ? -g.r.int(1, 2) : g.r.int(1, 2)), minFy, maxFy); }
    g.floor(x, x + 3, y); g.ground.push([x + 1, y - 1]);
    if (g.r.chance(g.d)) g.foe(true, x + 1, y - 1);
    return { w: x + 3 - x0, fy: y };
  } },
  { id: "spikefield", from: 0.06, weight: 1, make: (g, x0, fy) => {
    const n = g.r.int(6, 8 + Math.round(g.d * 4)), w = n + 4;
    g.floor(x0, x0 + w, fy);
    for (let x = x0 + 2; x < x0 + 2 + n; x++) g.set(x, fy - 1, SPIKE_U);
    for (let x = x0 + 2; x < x0 + 2 + n; x += 3) { g.set(x, fy - 2, PLAT); g.set(x + 1, fy - 2, PLAT); g.air.push([x + 1, fy - 4]); }
    if (g.d > 0.3) g.foe(false, x0 + 2 + n / 2, fy - 7);
    return { w, fy };
  } },
  { id: "lamps", from: 0.04, weight: 1.3, make: (g, x0, fy) => {
    const n = clamp(1 + Math.round(g.d * 4.5 + g.r.range(-0.4, 0.4)), 1, 7), span = 2.4 + (n - 1) * 3.2 + 3, w = Math.ceil(span) + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + Math.ceil(span), fy);
    for (let i = 0; i < n; i++) { const lx = x0 + 3 + 2.4 + i * 3.2, ly = fy - 2.6 - (i % 2) * 0.6; g.add("lamp", lx, ly); g.air.push([lx + 1.6, ly - 1]); }
    const fy2 = clamp(fy + g.r.int(0, 1), minFy, maxFy); g.floor(x0 + 3 + Math.ceil(span), x0 + w, fy2);
    return { w, fy: fy2 };
  } },
  { id: "bombs", from: 0.12, weight: 1, make: (g, x0, fy) => {
    const n = clamp(2 + Math.round(g.d * 2), 2, 4), span = 2 + n * 3.6, w = Math.ceil(span) + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + Math.ceil(span), fy);
    for (let i = 0; i < n; i++) { const bx = x0 + 3 + 2 + i * 3.6; g.add("bomb", bx, fy - 1.5 + (i % 2) * 0.5); g.air.push([bx + 1.8, fy - 5]); }
    const fy2 = clamp(fy - g.r.int(1, 3), minFy, maxFy); g.floor(x0 + 3 + Math.ceil(span), x0 + w, fy2);
    return { w, fy: fy2 };
  } },
  { id: "chimney", from: 0.1, weight: 1, make: (g, x0, fy) => {
    // no room above for a proper chimney: just a stretch of ground
    if (fy - minFy < 5) { g.floor(x0, x0 + 6, fy); g.air.push([x0 + 3, fy - 3]); return { w: 6, fy }; }
    const h = clamp(g.r.int(5, 6 + Math.round(g.d * 3)), 5, 9), fy2 = Math.max(minFy, fy - h), w = 10;
    g.floor(x0, x0 + 4, fy);
    // a hanging rock on the left (walk in under it) and the cliff face on the right: wall-jump up between them
    for (let y = fy2 + 1; y < fy - 2; y++) g.set(x0 + 1, y, SOLID);
    g.floor(x0 + 4, x0 + w, fy2);
    if (g.d < 0.45) for (let y = fy - 2; y > fy2; y -= 2) g.set(x0 + 2 + ((fy - y) / 2) % 2, y, PLAT);
    g.air.push([x0 + 2.5, fy2 - 1]); g.ground.push([x0 + 7, fy2 - 1]);
    return { w, fy: fy2 };
  } },
  { id: "drop", from: 0.05, weight: 1, make: (g, x0, fy) => {
    const h = g.r.int(3, 6), fy2 = Math.min(maxFy, fy + h), w = 11;
    g.floor(x0, x0 + 4, fy); g.floor(x0 + 4, x0 + w, fy2);
    if (g.d > 0.25) for (let x = x0 + 4; x < x0 + 6; x++) g.set(x, fy2 - 1, SPIKE_U);
    g.air.push([x0 + 6, fy - 2]); g.ground.push([x0 + 8, fy2 - 1]);
    for (let i = 0; i < g.foes(1); i++) g.foe(true, x0 + 8 + i, fy2 - 1);
    return { w, fy: fy2 };
  } },
  { id: "crushers", from: 0.2, weight: 0.9, make: (g, x0, fy) => {
    const n = clamp(2 + Math.round(g.d * 2), 2, 4), w = n * 4 + 4;
    g.floor(x0, x0 + w, fy);
    for (let x = x0; x < x0 + w; x++) for (let y = fy - 7; y >= Math.max(0, fy - 11); y--) g.set(x, y, SOLID);
    for (let i = 0; i < n; i++) g.add("crusher", x0 + 3 + i * 4, fy - 6, 1.9 - g.d * 0.5, i * 0.7);
    g.air.push([x0 + w / 2, fy - 2]);
    return { w, fy };
  } },
  { id: "movers", from: 0.14, weight: 0.9, make: (g, x0, fy) => {
    const span = g.r.int(8, 11 + Math.round(g.d * 3)), w = span + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + span, fy);
    g.add("mover", x0 + 3.5, fy - 0.5, span - 3, 1.4 + g.d * 0.8);
    g.air.push([x0 + 3 + span / 2, fy - 3]);
    g.floor(x0 + 3 + span, x0 + w, fy);
    return { w, fy };
  } },
  { id: "spring", from: 0.08, weight: 0.8, make: (g, x0, fy) => {
    const h = g.r.int(5, 7), fy2 = Math.max(minFy, fy - h), w = 9;
    g.floor(x0, x0 + 4, fy); g.add("spring", x0 + 2.5, fy - 0.5);
    g.floor(x0 + 4, x0 + w, fy2); g.air.push([x0 + 3, fy2 - 3]);
    if (g.d > 0.35) g.foe(true, x0 + 7, fy2 - 1);
    return { w, fy: fy2 };
  } },
  { id: "arena", from: 0.1, weight: 1, make: (g, x0, fy) => {
    const w = g.r.int(13, 17); g.floor(x0, x0 + w, fy);
    g.set(x0 + 5, fy - 4, PLAT); g.set(x0 + 6, fy - 4, PLAT); g.set(x0 + w - 6, fy - 4, PLAT); g.set(x0 + w - 7, fy - 4, PLAT);
    const n = Math.max(1, g.foes(2.6));
    for (let i = 0; i < n; i++) { if (i % 2) g.foe(false, x0 + 3 + g.r.range(0, w - 6), fy - g.r.int(4, 6)); else g.foe(true, x0 + 3 + g.r.range(0, w - 6), fy - 1); }
    g.add("lamp", x0 + w / 2, fy - 5);
    g.ground.push([x0 + w - 3, fy - 1]); g.air.push([x0 + w / 2, fy - 7]);
    return { w, fy };
  } },
  { id: "flyers", from: 0.16, weight: 0.9, make: (g, x0, fy) => {
    const gap = g.r.int(5, 7), w = gap + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + gap, fy); g.floor(x0 + 3 + gap, x0 + w, fy);
    const n = Math.max(1, g.foes(1.6));
    for (let i = 0; i < n; i++) g.foe(false, x0 + 4 + (i + 0.5) * (gap / n), fy - 2.5 - (i % 2));
    g.air.push([x0 + 3 + gap / 2, fy - 5]);
    return { w, fy };
  } },
  { id: "crumble", from: 0.18, weight: 0.8, make: (g, x0, fy) => {
    const span = g.r.int(6, 9 + Math.round(g.d * 3)), w = span + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + span, fy);
    for (let x = x0 + 3; x < x0 + 3 + span; x++) g.set(x, fy, CRUMBLE);
    g.floor(x0 + 3 + span, x0 + w, fy); g.air.push([x0 + 3 + span / 2, fy - 3]);
    return { w, fy };
  } },
  { id: "ceiling", from: 0.24, weight: 0.8, make: (g, x0, fy) => {
    const w = g.r.int(10, 14); g.floor(x0, x0 + w, fy);
    for (let x = x0; x < x0 + w; x++) { for (let y = fy - 6; y >= Math.max(0, fy - 10); y--) g.set(x, y, SOLID); if (x > x0 && x < x0 + w - 1) g.set(x, fy - 5, SPIKE_D); }
    if (g.d > 0.4) { g.set(x0 + Math.floor(w / 2), fy - 1, SPIKE_U); g.foe(true, x0 + w - 3, fy - 1); }
    g.air.push([x0 + w / 2, fy - 2]);
    return { w, fy };
  } },
  { id: "mines", from: 0.22, weight: 0.8, make: (g, x0, fy) => {
    const n = clamp(2 + Math.round(g.d * 2), 2, 4), span = 2 + n * 3.4, w = Math.ceil(span) + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + Math.ceil(span), fy);
    for (let i = 0; i < n; i++) g.add("mine", x0 + 3 + 2.2 + i * 3.4, fy - 2.6 - (i % 2) * 1.3);
    g.floor(x0 + 3 + Math.ceil(span), x0 + w, fy); g.air.push([x0 + 3 + span / 2, fy - 6]);
    return { w, fy };
  } },
  { id: "turrets", from: 0.2, weight: 0.8, make: (g, x0, fy) => {
    const w = g.r.int(12, 15); g.floor(x0, x0 + w, fy);
    const n = Math.min(Math.max(1, Math.round(1 + g.d * 1.5)), Math.floor((w - 6) / 5) + 1);
    for (let i = 0; i < n; i++) { const x = x0 + 4 + i * 5; g.set(x, fy - 1, SOLID); g.set(x + 1, fy - 1, SOLID); g.add("turret", x + 1, fy - 2); }
    g.air.push([x0 + w / 2, fy - 4]); g.ground.push([x0 + 2, fy - 1]);
    return { w, fy };
  } },
  { id: "ledges", from: 0.08, weight: 1, make: (g, x0, fy) => {
    const span = g.r.int(9, 13), w = span + 6;
    g.floor(x0, x0 + 3, fy); g.pit(x0 + 3, x0 + 3 + span, fy);
    let y = fy - 2;
    for (let x = x0 + 5; x < x0 + 3 + span - 1; x += g.r.int(3, 4)) { g.set(x, y, SOLID); g.set(x + 1, y, SOLID); g.air.push([x + 1, y - 2]); y = clamp(y + g.r.int(-1, 1), fy - 4, fy - 1); }
    if (g.d > 0.3) g.foe(false, x0 + 3 + span / 2, fy - 6);
    g.floor(x0 + 3 + span, x0 + w, fy);
    return { w, fy };
  } },
];

export function buildLevel(def: StageDef, land: Land, salt = 0): Level {
  const r = new Rng(def.seed + salt * 7919);
  const d = def.d;
  const maxW = 60 + def.rooms * 32 + (def.boss ? 60 : 0);
  const g = new G(maxW, r, d, land);
  let x = 0, fy = 20;
  g.floor(0, 8, fy);
  g.add("start", 2.5, fy - 1);
  x = 8;
  const pool = ROOMS.filter((q) => d + 0.12 >= q.from || def.n > 1000);
  let last = "";
  for (let i = 0; i < def.rooms; i++) {
    if (i > 0 && i % 4 === 0) g.add("flag", x + 1, fy - 1);
    g.d = Math.min(1.3, d + 0.22 * (i / def.rooms));
    // most rooms also get a wandering enemy overhead once the forest wakes up
    const patrol = def.n > 2 && r.chance(0.35 + d * 0.45);
    let q = pool[0];
    for (let k = 0; k < 6; k++) {
      const tot = pool.reduce((s, p) => s + p.weight, 0);
      let v = r.next() * tot;
      for (const p of pool) { v -= p.weight; if (v <= 0) { q = p; break; } }
      if (q.id !== last) break;
    }
    // stages 1 and 2 stay gentle
    if (def.n <= 2 && !["meadow", "gap", "stairs", "drop", "arena", "spring", "ledges", "spikefield"].includes(q.id)) q = ROOMS[[0, 1, 2, 1][i % 4]];
    last = q.id;
    const res = q.make(g, x, fy);
    if (patrol) g.foe(false, x + res.w * r.range(0.3, 0.7), Math.min(fy, res.fy) - r.range(4, 6));
    x += res.w; fy = res.fy;
  }
  let arena: [number, number] | null = null;
  if (def.boss) {
    // a walled arena: the gate on the right opens when the boss falls
    // the way in: step down (or up) to the arena's floor
    while (fy > 20) { g.floor(x, x + 3, fy); x += 3; fy = Math.max(20, fy - 2); }
    if (fy < 20) { g.floor(x, x + 3, fy); x += 3; fy = 20; }
    g.floor(x, x + 4, fy);
    const ax0 = x + 4, aw = 26;
    fy = 20;
    g.floor(ax0, ax0 + aw, fy);
    // walls and a roof all the way up, so nobody walks over the top
    for (let y = 0; y < fy; y++) g.set(ax0 - 1, y, y < fy - 6 ? SOLID : E);
    for (let xx = ax0 - 1; xx <= ax0 + aw; xx++) for (let y = 0; y <= 2; y++) g.set(xx, y, SOLID);
    g.add("lamp", ax0 + 6, fy - 5); g.add("lamp", ax0 + aw - 6, fy - 5); g.add("lamp", ax0 + aw / 2, fy - 8);
    g.set(ax0 + 4, fy - 4, PLAT); g.set(ax0 + 5, fy - 4, PLAT); g.set(ax0 + aw - 5, fy - 4, PLAT); g.set(ax0 + aw - 6, fy - 4, PLAT);
    g.add("boss", ax0 + aw * 0.7, fy - 1, def.boss.tier);
    g.add("gate", ax0 + aw, fy - 1);
    for (let y = 3; y < fy; y++) g.set(ax0 + aw, y, SOLID);
    arena = [ax0, ax0 + aw];
    x = ax0 + aw;
  }
  // a combo stage ends with a lamp ladder over safe ground, to practise on
  if (def.goal === "combo") {
    const n = def.target + 1, cw = 6 + n * 3;
    g.floor(x, x + cw, fy);
    for (let i = 0; i < n; i++) g.add("lamp", x + 4 + i * 3, fy - 3 - (i % 2) * 1.5);
    x += cw;
  }
  // a hunt stage needs enough enemies: add more along the way if the rooms were quiet
  if (def.goal === "hunt") {
    let have = g.ents.filter((e) => ["goblin", "frog", "drone", "mine", "turret", "bat", "knight", "wisp"].includes(e.k)).length;
    for (const s of r.shuffle(g.air.slice())) { if (have >= def.target + 3) break; if (g.foe(false, s[0], s[1])) have++; }
    for (const s of r.shuffle(g.ground.slice())) { if (have >= def.target + 3) break; if (g.foe(true, s[0], s[1])) have++; }
  }
  // the door at the end
  g.floor(x, x + 10, fy);
  g.add("door", x + 6, fy - 1);
  const W = x + 10;
  // seeds and cages along the way
  if (def.goal === "seeds") { const spots = r.shuffle(g.air.filter((p) => p[0] > 6)); for (let i = 0; i < Math.min(spots.length, def.target + 3 + Math.round(def.target * 0.3)); i++) g.add("seed", spots[i][0], spots[i][1]); }
  else for (const s of r.shuffle(g.air.slice()).slice(0, 4 + Math.round(def.rooms / 3))) g.add("seed", s[0], s[1]);
  if (def.goal === "rescue") {
    const spots = r.shuffle(g.ground.filter((p) => p[0] > 8)).slice(0, def.target);
    for (const s of spots) g.add("cage", s[0], s[1]);
    // not enough ground spots: hang the rest in the air
    for (let i = spots.length; i < def.target; i++) { const s = g.air[(i * 7) % Math.max(1, g.air.length)]; if (s) g.add("cage", s[0], s[1] + 1); }
  }
  // trim to the real width
  const t = new Uint8Array(W * ROWS);
  for (let y = 0; y < ROWS; y++) for (let xx = 0; xx < W; xx++) t[y * W + xx] = g.t[y * maxW + xx];
  const st = g.ents.find((e) => e.k === "start")!, dr = g.ents.find((e) => e.k === "door")!;
  return { w: W, h: ROWS, t, ents: g.ents.filter((e) => e.x < W), startX: st.x, startY: st.y, doorX: dr.x, doorY: dr.y, arena };
}
