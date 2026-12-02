// Cubecake Merge — the shop's board as pure logic (no drawing). A grid of cells holds candies of twelve tiers, gift
// boxes (1–3 ribbons; each merge next to a box cuts a ribbon, the last one opens it and shows what's inside: nothing,
// a candy or a gold star), frozen candies (can't be moved or merged until a merge next to them thaws them) and sour
// blobs the boss throws (two merges next to one clear it). Tapping the gumball machine drops a tier-1 candy (now and
// then a tier-2) into a free cell and uses one sugar from the stage's budget; moving and merging are free. Two equal
// candies merge into the next tier. Customers at the counter order candies; handing over a candy of the right tier
// fills that part of the order, and a full order pays and brings two sugar back. Rush-hour customers only wait a
// number of drops. The boss takes damage from every merge and throws sour blobs every few drops.
//
// Everything is seeded, so the planner can replay a stage with the auto-player (bestAction) to size its sugar budget.

export const EMPTY = 0, CANDY = 1, BOX = 2, ICE = 3, SOUR = 4;
export const MAX_TIER = 12;
export const MAX_W = 7, MAX_H = 8;

export class Rand {
  s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 0x9e3779b9; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number) { return Math.floor(this.next() * n) % n; }
}

export type GoalKind = "orders" | "make" | "unwrap" | "stars" | "thaw" | "rush" | "boss";
export interface Goal { kind: GoalKind; need: number; tier: number }
export interface OrderDef { items: number[]; patience: number; who: number }
export interface StageDef {
  w: number; h: number; seed: number; sugar: number; p2: number; slots: number;
  /** per cell: kind, tier (candy / frozen candy), hp (box ribbons / sour), hide (box content: 0 nothing, -1 star, n candy tier) */
  kind: number[]; tier: number[]; hp: number[]; hide: number[];
  orders: OrderDef[]; goals: Goal[]; boss: { hp: number; every: number; count: number } | null; lostAllowed: number;
}
export interface Order { id: number; items: number[]; got: boolean[]; patience: number; left: number; who: number }
export type Ev =
  | { e: "spawn"; i: number; id: number; t: number }
  | { e: "move"; a: number; b: number; id: number }
  | { e: "merge"; a: number; b: number; idA: number; id: number; t: number; first: boolean }
  | { e: "royal"; a: number; b: number; idA: number; idB: number }
  | { e: "box"; i: number; hp: number; reveal: "" | "star" | "candy" | "none"; t: number; id: number }
  | { e: "thaw"; i: number; id: number }
  | { e: "sour"; i: number; hp: number }
  | { e: "sourDrop"; i: number }
  | { e: "serve"; i: number; id: number; order: number; item: number; done: boolean }
  | { e: "orderIn"; id: number }
  | { e: "orderOut"; id: number; happy: boolean }
  | { e: "star"; i: number }
  | { e: "boss"; dmg: number; hp: number };

export class Board {
  w = 0; h = 0; n = 0;
  kind = new Uint8Array(MAX_W * MAX_H);
  tier = new Uint8Array(MAX_W * MAX_H);
  hp = new Uint8Array(MAX_W * MAX_H);
  hide = new Int8Array(MAX_W * MAX_H);
  id = new Int32Array(MAX_W * MAX_H);
  rand = new Rand(1);
  nextId = 1;
  sugar = 0; p2 = 0.15; slots = 1;
  orders: Order[] = []; private queue: OrderDef[] = []; private orderId = 1;
  goals: Goal[] = [];
  boss: { hp: number; max: number; every: number; count: number } | null = null;
  // progress
  spawns = 0; merges = 0; served = 0; lost = 0; lostAllowed = 99; stars = 0; maxTier = 0; boxesOpened = 0; thawed = 0; coins = 0;
  discovered = 0;

  load(d: StageDef) {
    this.w = d.w; this.h = d.h; this.n = d.w * d.h;
    this.rand = new Rand(d.seed);
    this.kind.fill(0); this.tier.fill(0); this.hp.fill(0); this.hide.fill(0); this.id.fill(0);
    for (let i = 0; i < this.n; i++) {
      this.kind[i] = d.kind[i] ?? EMPTY; this.tier[i] = d.tier[i] ?? 0; this.hp[i] = d.hp[i] ?? 0; this.hide[i] = d.hide[i] ?? 0;
      if (this.kind[i] === CANDY || this.kind[i] === ICE) this.id[i] = this.nextId++;
      if (this.kind[i] === CANDY) this.maxTier = Math.max(this.maxTier, this.tier[i]);
    }
    this.sugar = d.sugar; this.p2 = d.p2; this.slots = d.slots;
    this.queue = d.orders.slice(); this.orders = []; this.orderId = 1;
    this.goals = d.goals.map((g) => ({ ...g }));
    this.boss = d.boss ? { hp: d.boss.hp, max: d.boss.hp, every: d.boss.every, count: d.boss.count } : null;
    this.spawns = 0; this.merges = 0; this.served = 0; this.lost = 0; this.lostAllowed = d.lostAllowed; this.stars = 0; this.maxTier = 0;
    this.boxesOpened = 0; this.thawed = 0; this.coins = 0; this.discovered = 0;
    for (let i = 0; i < this.n; i++) if (this.kind[i] === CANDY) this.maxTier = Math.max(this.maxTier, this.tier[i]);
    this.fillOrders([]);
  }
  copyFrom(o: Board) {
    this.w = o.w; this.h = o.h; this.n = o.n;
    this.kind.set(o.kind); this.tier.set(o.tier); this.hp.set(o.hp); this.hide.set(o.hide); this.id.set(o.id);
    this.rand.s = o.rand.s; this.nextId = o.nextId; this.sugar = o.sugar; this.p2 = o.p2; this.slots = o.slots;
    this.orders = o.orders.map((x) => ({ ...x, items: x.items.slice(), got: x.got.slice() }));
    this.queue = o.queue.slice(); this.orderId = o.orderId; this.goals = o.goals.map((g) => ({ ...g }));
    this.boss = o.boss ? { ...o.boss } : null;
    this.spawns = o.spawns; this.merges = o.merges; this.served = o.served; this.lost = o.lost; this.lostAllowed = o.lostAllowed;
    this.stars = o.stars; this.maxTier = o.maxTier; this.boxesOpened = o.boxesOpened; this.thawed = o.thawed; this.coins = o.coins; this.discovered = o.discovered;
  }
  /** what the save keeps mid-stage */
  snapshot() {
    return {
      kind: Array.from(this.kind.subarray(0, this.n)), tier: Array.from(this.tier.subarray(0, this.n)), hp: Array.from(this.hp.subarray(0, this.n)), hide: Array.from(this.hide.subarray(0, this.n)),
      rand: this.rand.s, sugar: this.sugar, orders: this.orders.map((o) => ({ ...o, items: o.items.slice(), got: o.got.slice() })), queue: this.queue.slice(),
      boss: this.boss ? { ...this.boss } : null, spawns: this.spawns, merges: this.merges, served: this.served, lost: this.lost, stars: this.stars, maxTier: this.maxTier,
      boxesOpened: this.boxesOpened, thawed: this.thawed, coins: this.coins,
    };
  }
  restore(s: ReturnType<Board["snapshot"]>) {
    for (let i = 0; i < this.n; i++) {
      this.kind[i] = s.kind[i] ?? 0; this.tier[i] = s.tier[i] ?? 0; this.hp[i] = s.hp[i] ?? 0; this.hide[i] = s.hide[i] ?? 0;
      this.id[i] = this.kind[i] === CANDY || this.kind[i] === ICE ? this.nextId++ : 0;
    }
    this.rand.s = s.rand; this.sugar = s.sugar; this.orders = s.orders.map((o) => ({ ...o, items: o.items.slice(), got: o.got.slice() })); this.queue = s.queue.slice();
    this.orderId = Math.max(1, ...this.orders.map((o) => o.id + 1));
    this.boss = s.boss ? { ...s.boss } : null;
    this.spawns = s.spawns; this.merges = s.merges; this.served = s.served; this.lost = s.lost; this.stars = s.stars; this.maxTier = s.maxTier;
    this.boxesOpened = s.boxesOpened; this.thawed = s.thawed; this.coins = s.coins;
  }

  // ---------------------------------------------------------------- queries
  empties(out: number[]) { out.length = 0; for (let i = 0; i < this.n; i++) if (this.kind[i] === EMPTY) out.push(i); return out; }
  private tmp: number[] = [];
  freeCells() { return this.empties(this.tmp).length; }
  canMerge(a: number, b: number) {
    return a !== b && this.kind[a] === CANDY && this.kind[b] === CANDY && this.tier[a] === this.tier[b];
  }
  countKind(k: number) { let c = 0; for (let i = 0; i < this.n; i++) if (this.kind[i] === k) c++; return c; }
  /** which open order item (order index, item index) this tier can fill, or null */
  orderFor(t: number): [number, number] | null {
    for (let o = 0; o < this.orders.length; o++) {
      const od = this.orders[o];
      for (let k = 0; k < od.items.length; k++) if (!od.got[k] && od.items[k] === t) return [o, k];
    }
    return null;
  }
  goalLeft(g: Goal) {
    switch (g.kind) {
      case "orders": case "rush": return Math.max(0, g.need - this.served);
      case "make": return this.maxTier >= g.tier ? 0 : 1;
      case "unwrap": return this.countKind(BOX);
      case "stars": return Math.max(0, g.need - this.stars);
      case "thaw": return this.countKind(ICE);
      case "boss": return this.boss ? Math.max(0, this.boss.hp) : 0;
    }
  }
  done() { return this.goals.every((g) => this.goalLeft(g) === 0); }
  failed() {
    if (this.lost > this.lostAllowed) return "lost";
    if (this.hasPlay()) return "";
    return this.sugar <= 0 ? "sugar" : "jam";
  }
  /** is there anything useful left to do? */
  hasPlay() {
    if (this.sugar > 0 && this.freeCells() > 0) return true;
    for (let i = 0; i < this.n; i++) {
      if (this.kind[i] !== CANDY) continue;
      if (this.orderFor(this.tier[i])) return true;
      for (let j = i + 1; j < this.n; j++) if (this.kind[j] === CANDY && this.tier[j] === this.tier[i]) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- actions
  spawn(): Ev[] {
    const ev: Ev[] = [];
    if (this.sugar <= 0) return ev;
    const free = this.empties(this.tmp);
    if (!free.length) return ev;
    const i = free[this.rand.int(free.length)];
    const t = this.rand.next() < this.p2 ? 2 : 1;
    this.kind[i] = CANDY; this.tier[i] = t; this.id[i] = this.nextId++;
    this.sugar--; this.spawns++;
    this.maxTier = Math.max(this.maxTier, t);
    ev.push({ e: "spawn", i, id: this.id[i], t });
    // rush-hour customers lose patience with every drop
    for (let o = this.orders.length - 1; o >= 0; o--) {
      const od = this.orders[o];
      if (!od.patience) continue;
      od.left--;
      if (od.left <= 0) { this.orders.splice(o, 1); this.lost++; ev.push({ e: "orderOut", id: od.id, happy: false }); }
    }
    this.fillOrders(ev);
    // the boss throws sour blobs every few drops
    if (this.boss && this.boss.hp > 0 && this.spawns % this.boss.every === 0) this.sourRain(this.boss.count, ev);
    return ev;
  }
  private sourRain(count: number, ev: Ev[]) {
    const cand: number[] = [];
    for (let i = 0; i < this.n; i++) if (this.kind[i] === EMPTY) cand.push(i);
    // never fill the last free cells
    const room = Math.max(0, cand.length - 2);
    for (let k = 0; k < Math.min(count, room); k++) {
      const p = this.rand.int(cand.length), i = cand[p]; cand.splice(p, 1);
      this.kind[i] = SOUR; this.hp[i] = 2; this.id[i] = 0;
      ev.push({ e: "sourDrop", i });
    }
  }
  move(a: number, b: number): Ev[] {
    if (a === b || this.kind[a] !== CANDY || this.kind[b] !== EMPTY) return [];
    this.kind[b] = CANDY; this.tier[b] = this.tier[a]; this.id[b] = this.id[a];
    this.kind[a] = EMPTY; this.tier[a] = 0; this.id[a] = 0;
    return [{ e: "move", a, b, id: this.id[b] }];
  }
  merge(a: number, b: number): Ev[] {
    if (!this.canMerge(a, b)) return [];
    const ev: Ev[] = [];
    const t = this.tier[b];
    if (t >= MAX_TIER) {
      // two crown cakes: a royal feast — both go, the shop earns big
      ev.push({ e: "royal", a, b, idA: this.id[a], idB: this.id[b] });
      this.clear(a); this.clear(b); this.coins += 200;
      this.merges++;
      this.hits(b, ev); this.bossHit(MAX_TIER + 2, ev);
      return ev;
    }
    const idA = this.id[a];
    this.clear(a);
    this.tier[b] = t + 1; this.id[b] = this.nextId++;
    const first = t + 1 > this.maxTier;
    this.maxTier = Math.max(this.maxTier, t + 1);
    this.merges++; this.coins += t;
    ev.push({ e: "merge", a, b, idA, id: this.id[b], t: t + 1, first });
    this.hits(b, ev);
    this.bossHit(t + 1, ev);
    return ev;
  }
  private clear(i: number) { this.kind[i] = EMPTY; this.tier[i] = 0; this.hp[i] = 0; this.id[i] = 0; this.hide[i] = 0; }
  /** a merge next to boxes, ice and sour blobs works on them */
  private hits(i: number, ev: Ev[]) {
    const w = this.w, x = i % w, y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < this.h - 1 ? i + w : -1];
    for (const j of nb) {
      if (j < 0) continue;
      const k = this.kind[j];
      if (k === BOX) {
        this.hp[j] = Math.max(0, this.hp[j] - 1);
        if (this.hp[j] > 0) { ev.push({ e: "box", i: j, hp: this.hp[j], reveal: "", t: 0, id: 0 }); continue; }
        this.openBox(j, ev);
      } else if (k === ICE) {
        this.hp[j] = Math.max(0, this.hp[j] - 1);
        if (this.hp[j] > 0) { ev.push({ e: "box", i: j, hp: this.hp[j], reveal: "", t: -1, id: 0 }); continue; }
        this.kind[j] = CANDY; this.thawed++;
        ev.push({ e: "thaw", i: j, id: this.id[j] });
      } else if (k === SOUR) {
        this.hp[j] = Math.max(0, this.hp[j] - 1);
        if (this.hp[j] === 0) this.clear(j);
        ev.push({ e: "sour", i: j, hp: this.hp[j] });
      }
    }
  }
  private openBox(j: number, ev: Ev[]) {
    const hide = this.hide[j];
    this.boxesOpened++;
    if (hide === -1) { this.clear(j); this.stars++; ev.push({ e: "box", i: j, hp: 0, reveal: "star", t: 0, id: 0 }); ev.push({ e: "star", i: j }); }
    else if (hide > 0) { this.kind[j] = CANDY; this.tier[j] = hide; this.hp[j] = 0; this.hide[j] = 0; this.id[j] = this.nextId++; this.maxTier = Math.max(this.maxTier, hide); ev.push({ e: "box", i: j, hp: 0, reveal: "candy", t: hide, id: this.id[j] }); }
    else { this.clear(j); ev.push({ e: "box", i: j, hp: 0, reveal: "none", t: 0, id: 0 }); }
  }
  private bossHit(t: number, ev: Ev[]) {
    if (!this.boss || this.boss.hp <= 0) return;
    const dmg = t + (t >= 5 ? t : 0);
    this.boss.hp = Math.max(0, this.boss.hp - dmg);
    ev.push({ e: "boss", dmg, hp: this.boss.hp });
  }
  /** hand the candy at i to an order (any open item of its tier, or the given order) */
  serve(i: number, prefer = -1): Ev[] {
    if (this.kind[i] !== CANDY) return [];
    const t = this.tier[i];
    let slot: [number, number] | null = null;
    if (prefer >= 0 && prefer < this.orders.length) { const od = this.orders[prefer]; const k = od.items.findIndex((x, q) => x === t && !od.got[q]); if (k >= 0) slot = [prefer, k]; }
    if (!slot) slot = this.orderFor(t);
    if (!slot) return [];
    const [o, k] = slot, od = this.orders[o];
    od.got[k] = true;
    const ev: Ev[] = [];
    const id = this.id[i];
    this.clear(i);
    const done = od.got.every(Boolean);
    ev.push({ e: "serve", i, id, order: od.id, item: k, done });
    if (done) {
      this.orders.splice(o, 1); this.served++;
      this.sugar += 2; this.coins += 5 + od.items.reduce((s, x) => s + x, 0) * 2;
      ev.push({ e: "orderOut", id: od.id, happy: true });
      this.fillOrders(ev);
    }
    return ev;
  }
  private fillOrders(ev: Ev[]) {
    while (this.orders.length < this.slots && this.queue.length) {
      const d = this.queue.shift()!;
      const od: Order = { id: this.orderId++, items: d.items.slice(), got: d.items.map(() => false), patience: d.patience, left: d.patience, who: d.who };
      this.orders.push(od);
      ev.push({ e: "orderIn", id: od.id });
    }
  }
  /** a booster: one candy goes up a tier (the magic whisk) */
  upgrade(i: number): Ev[] {
    if (this.kind[i] !== CANDY || this.tier[i] >= MAX_TIER) return [];
    const t = this.tier[i] + 1;
    this.tier[i] = t; this.id[i] = this.nextId++;
    const first = t > this.maxTier;
    this.maxTier = Math.max(this.maxTier, t);
    return [{ e: "merge", a: i, b: i, idA: 0, id: this.id[i], t, first }];
  }
  /** a booster: scoop away one candy, sour blob or box ribbon (the spoon) */
  scoop(i: number): Ev[] {
    const k = this.kind[i];
    if (k === CANDY || k === SOUR) { this.clear(i); return [{ e: "sour", i, hp: 0 }]; }
    if (k === ICE) { this.kind[i] = CANDY; this.hp[i] = 0; this.thawed++; return [{ e: "thaw", i, id: this.id[i] }]; }
    if (k === BOX) { const ev: Ev[] = []; this.hp[i] = 0; this.openBox(i, ev); return ev; }
    return [];
  }
}

// ---------------------------------------------------------------- the auto-player
export type Action = { k: "serve"; i: number } | { k: "merge"; a: number; b: number } | { k: "spawn" } | { k: "move"; a: number; b: number };
function near(b: Board, i: number, kinds: number) {
  const w = b.w, x = i % w, y = (i / w) | 0;
  let c = 0;
  const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < b.h - 1 ? i + w : -1];
  for (const j of nb) if (j >= 0 && ((kinds & 1 && b.kind[j] === BOX) || (kinds & 2 && b.kind[j] === ICE) || (kinds & 4 && b.kind[j] === SOUR))) c++;
  return c;
}
/** a sensible next action: serve what's wanted, merge low tiers first (next to obstacles when they matter), keep what
 *  open orders need, drop a candy when there's nothing better, and slide a candy next to an obstacle now and then. */
export function bestAction(b: Board): Action | null {
  // 1. serve
  for (let i = 0; i < b.n; i++) if (b.kind[i] === CANDY && b.orderFor(b.tier[i])) return { k: "serve", i };
  // what the open orders still need, per tier
  const need = new Int8Array(MAX_TIER + 2);
  for (const od of b.orders) od.items.forEach((t, k) => { if (!od.got[k]) need[t]++; });
  const have = new Int8Array(MAX_TIER + 2);
  for (let i = 0; i < b.n; i++) if (b.kind[i] === CANDY) have[b.tier[i]]++;
  const wantObst = b.goals.some((g) => g.kind === "unwrap" || g.kind === "stars" || g.kind === "thaw") ? 7 : 4;
  // 2. merge
  let best: Action | null = null, bv = -1e9;
  for (let a = 0; a < b.n; a++) {
    if (b.kind[a] !== CANDY) continue;
    const t = b.tier[a];
    if (need[t] > 0 && have[t] <= need[t]) continue; // keep it for an order
    for (let c = a + 1; c < b.n; c++) {
      if (b.kind[c] !== CANDY || b.tier[c] !== t) continue;
      for (const [x, y] of [[a, c], [c, a]] as [number, number][]) {
        let v = 20 - t * 1.5 + near(b, y, wantObst) * 6 + (need[t + 1] > have[t + 1] ? 10 : 0);
        if (t >= MAX_TIER) v -= 30;
        if (v > bv) { bv = v; best = { k: "merge", a: x, b: y }; }
      }
    }
  }
  if (best) return best;
  // 3. drop a candy
  if (b.sugar > 0 && b.freeCells() > 0) return { k: "spawn" };
  return null;
}
export function apply(b: Board, a: Action): Ev[] {
  switch (a.k) {
    case "serve": return b.serve(a.i);
    case "merge": return b.merge(a.a, a.b);
    case "spawn": return b.spawn();
    case "move": return b.move(a.a, a.b);
  }
}
