// Sunfang Run: the course. The path is a chain of straight segments, 6 m wide with three lanes, joined at corners where
// it turns 90° left or right (or splits both ways at a T-junction). Each segment is cut into 6 m tiles that hold the
// traps (gaps, low bars, high gates, blades, fire jets, statues, boulders, crumbling floor, narrow ledges), the foes
// (guardians, totems, flyers, raiders), coins and gems, power orbs, hearts and bomb crates, and the props along the
// edges. Set pieces change the segment kind: mine-cart rails, a zip-line over the drop, a river slide, rope bridges, a
// glide canyon. Legs end at a shrine (a checkpoint) and the stage at the sun gate. An occupancy grid keeps the path from
// running into itself, and nothing here touches three.js: it is plain data the game builds meshes from.
import type { LegKind, PowerId } from "./data";
import type { StagePlan } from "./stages";

export const W = 6, LANE = 2, TILE = 6, HALF = 3;
/** forward x/z for direction d (0 +z, 1 -x, 2 -z, 3 +x); right of d is d+1 */
export const FX = [0, -1, 0, 1], FZ = [1, 0, -1, 0];
export const yawOf = (d: number) => -d * Math.PI / 2;
export type SegKind = "path" | "cart" | "zip" | "river" | "bridge" | "glide";
export type End = "L" | "R" | "T" | "S";
export type ItemKind = "bar" | "gate" | "blade" | "fire" | "block" | "boulder" | "crumble" | "guardian" | "totem" | "flyer" | "raider" | "power" | "heart" | "bombs" | "ring";
export interface Item {
  kind: ItemKind; u: number; len: number; lanes: number; side: number; high: boolean; tall: boolean; v: number;
  hp: number; alive: boolean; t: number; phase: number; power?: PowerId; style: number; hit: boolean; du: number; dv: number;
}
export interface Coin { u: number; v: number; y: number; gem: boolean; taken: boolean }
export interface DecorSlot { u: number; side: number; off: number; kind: number; s: number; r: number }
export interface Seg {
  id: number; x: number; z: number; y: number; dir: number; len: number; slope: number; kind: SegKind; end: End; turn: number;
  holes: Uint8Array; items: Item[]; coins: Coin[]; decor: DecorSlot[];
  stage: number; leg: number; legKind: LegKind; legU: number; shrine: 0 | 1 | 2; start: boolean;
  next: Seg | null; alt: Seg | null; parent: Seg | null; gen: GenState | null; depth: number;
}
interface GenState { stage: number; plan: StagePlan; leg: number; legU: number; same: number; lastTurn: number; rs: number; bossOpen: boolean; sinceHeart: number; sincePower: number; sinceGem: number }

export const tilesOf = (s: Seg) => Math.max(0, s.len / TILE - 1);
/** the path is flat on the corner squares and slopes in between, so a segment ends at y + slope × (len − 6) */
export const segEndY = (s: Seg) => s.y + s.slope * Math.max(0, s.len - 6);
/** the path's height at u along a segment */
export const segY = (s: Seg, u: number) => s.y + s.slope * (Math.max(3, Math.min(s.len - 3, u)) - 3);
/** lane bit for a lateral offset */
export const laneBit = (v: number) => (v < -1 ? 1 : v > 1 ? 4 : 2);
export const autoTurn = (k: SegKind) => k === "cart" || k === "river" || k === "glide" || k === "zip";
const cell = (x: number, z: number) => `${Math.floor((x + 3) / 6)},${Math.floor((z + 3) / 6)}`;

function step(s: number) { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; s ^= s >>> 13; return s >>> 0; }

export class Course {
  private occ = new Map<string, number>();
  private nextId = 1;
  private rs = 1;
  /** the plan for stages after this one (the game hands them over as the course reaches them) */
  planFor: (n: number) => StagePlan;
  /** the game says when the boss is down so the boss leg can end */
  bossDown = false;
  constructor(planFor: (n: number) => StagePlan) { this.planFor = planFor; }

  private r() { this.rs = step(this.rs); return this.rs / 4294967296; }
  private pick<T>(a: T[]) { return a[Math.floor(this.r() * a.length) % a.length]; }
  private item(kind: ItemKind, u: number, lanes = 7, o: Partial<Item> = {}): Item {
    return { kind, u, len: 1.2, lanes, side: 0, high: false, tall: false, v: 0, hp: 0, alive: true, t: 0, phase: this.r() * 6.28, style: Math.floor(this.r() * 4), hit: false, du: 0, dv: 0, ...o };
  }

  /** the first segment of a stage (or of a leg you resume): a start platform with the shrine behind you */
  begin(stage: number, leg: number, x = 0, z = 0, y = 0, dir = 0): Seg {
    const plan = this.planFor(stage);
    this.rs = (plan.legs[leg]?.seed ?? plan.seed) >>> 0 || 7;
    const st: GenState = { stage, plan, leg, legU: 0, same: 0, lastTurn: 0, rs: this.rs, bossOpen: false, sinceHeart: 0, sincePower: 200, sinceGem: 0 };
    const s = this.makeSeg(st, x, z, y, dir, 42, "path", null);
    s.start = true;
    this.fill(s, st, true);
    this.chooseEnd(s, st);
    s.gen = st;
    return s;
  }

  private makeSeg(st: GenState, x: number, z: number, y: number, dir: number, len: number, kind: SegKind, parent: Seg | null): Seg {
    const leg = st.plan.legs[st.leg];
    const s: Seg = {
      id: this.nextId++, x, z, y, dir, len, slope: 0, kind, end: "S", turn: 0, holes: new Uint8Array(Math.max(1, len / TILE - 1)), items: [], coins: [], decor: [],
      stage: st.stage, leg: st.leg, legKind: leg?.kind ?? "run", legU: st.legU, shrine: 0, start: false, next: null, alt: null, parent, gen: null, depth: parent ? parent.depth + 1 : 0,
    };
    for (let u = 0; u <= len; u += 6) this.occ.set(cell(x + FX[dir] * u, z + FZ[dir] * u), s.id);
    return s;
  }
  /** cells along a would-be segment that already hold an older path */
  private blocked(x: number, z: number, dir: number, n: number, mine: number) {
    for (let k = 1; k <= n; k++) { const id = this.occ.get(cell(x + FX[dir] * k * 6, z + FZ[dir] * k * 6)); if (id !== undefined && id < mine - 2) return true; }
    return false;
  }
  /** forget cells of segments far behind (keeps the map small); scenery reservations (id 0) stay */
  forget(beforeId: number) { for (const [k, id] of this.occ) if (id > 0 && id < beforeId) this.occ.delete(k); }
  /** is any path within r metres of (x, z)? (the scenery asks before it puts a rock spire there) */
  nearPath(x: number, z: number, r: number) {
    const n = Math.ceil(r / 6);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const id = this.occ.get(cell(x + i * 6, z + j * 6)); if (id !== undefined && id > 0) return true; }
    return false;
  }
  /** keep the path away from a spire the scenery placed (the path treats it like an old piece of path) */
  reserve(x: number, z: number, r: number) {
    const n = Math.ceil(r / 6);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const k = cell(x + i * 6, z + j * 6); if (!this.occ.has(k)) this.occ.set(k, 0); }
  }

  /** generate what comes after `s` (both branches at a T); returns the new segments */
  grow(s: Seg): Seg[] {
    const st0 = s.gen; if (!st0) return [];
    const ex = s.x + FX[s.dir] * s.len, ez = s.z + FZ[s.dir] * s.len, ey = segEndY(s);
    const dirs = s.end === "T" ? [(s.dir + 3) % 4, (s.dir + 1) % 4] : s.end === "L" ? [(s.dir + 3) % 4] : s.end === "R" ? [(s.dir + 1) % 4] : [s.dir];
    const out: Seg[] = [];
    for (let b = 0; b < dirs.length; b++) {
      const st: GenState = { ...st0 };
      this.rs = step(st0.rs + b * 977 + 1);
      const turn = s.end === "S" ? 0 : dirs[b] === (s.dir + 1) % 4 ? 1 : -1;
      st.same = turn === 0 ? st.same : turn === st.lastTurn ? st.same + 1 : 1; if (turn) st.lastTurn = turn;
      // a shrine at the end of `s` opened the next leg (or the next stage after the sun gate)
      if (s.shrine === 1) { st.leg++; st.legU = 0; }
      if (s.shrine === 2) { st.stage++; st.plan = this.planFor(st.stage); st.leg = 0; st.legU = 0; st.bossOpen = false; }
      const leg = st.plan.legs[st.leg];
      const kind: SegKind = !leg ? "path" : leg.kind === "cart" ? "cart" : leg.kind === "zip" ? "zip" : leg.kind === "river" ? "river" : leg.kind === "bridges" ? "bridge" : leg.kind === "glide" ? "glide" : "path";
      // a zip-line or glide is one long straight; carts and rivers are long; bridges short and twisty
      const n = kind === "zip" ? 22 + Math.floor(this.r() * 8) : kind === "glide" ? 18 + Math.floor(this.r() * 8) : kind === "bridge" ? 5 + Math.floor(this.r() * 5) : kind === "cart" || kind === "river" ? 8 + Math.floor(this.r() * 8) : 6 + Math.floor(this.r() * 10);
      const len = (n + 1) * TILE;
      const ns = this.makeSeg(st, ex, ez, ey, dirs[b], len, kind, s);
      // slopes: stairs on paths, steady descents on zip-lines, rivers and carts; the path stays in a band of heights
      if (kind === "zip") ns.slope = -0.1;
      else if (kind === "river") ns.slope = -0.05 - this.r() * 0.05;
      else if (kind === "cart") ns.slope = (this.r() - 0.62) * 0.12;
      else if (kind === "path" && this.r() < 0.3) ns.slope = (this.r() < 0.5 ? -1 : 1) * (0.06 + this.r() * 0.06);
      if (ey + ns.slope * (len - 6) > 18 || ey + ns.slope * (len - 6) < -16) ns.slope = -ns.slope * 0.5;
      this.fill(ns, st, false);
      st.legU += len;
      this.chooseEnd(ns, st);
      st.rs = this.rs; ns.gen = st;
      if (b === 0) s.next = ns; else s.alt = ns;
      out.push(ns);
    }
    s.gen = null;
    return out;
  }

  /** decide how a segment ends: a shrine when its leg is done, then a corner (or straight on for set pieces) */
  private chooseEnd(s: Seg, st: GenState) {
    const leg = st.plan.legs[st.leg];
    const legDone = leg && (leg.kind === "boss" ? this.bossDown && s.stage === st.stage && st.bossOpen : st.legU + s.len >= leg.len);
    if (leg && leg.kind === "boss") st.bossOpen = true;
    if (legDone) s.shrine = st.leg >= st.plan.legs.length - 1 ? 2 : 1;
    const nextLeg = s.shrine === 1 ? st.plan.legs[st.leg + 1] : leg;
    // straight joins into and out of zip-lines and glides
    if (s.kind === "zip" || s.kind === "glide" || (s.shrine === 1 && nextLeg && (nextLeg.kind === "zip" || nextLeg.kind === "glide"))) { s.end = "S"; return; }
    const ex = s.x + FX[s.dir] * s.len, ez = s.z + FZ[s.dir] * s.len;
    const L = (s.dir + 3) % 4, R = (s.dir + 1) % 4;
    const okL = !this.blocked(ex, ez, L, 7, s.id) && !(st.same >= 2 && st.lastTurn === -1);
    const okR = !this.blocked(ex, ez, R, 7, s.id) && !(st.same >= 2 && st.lastTurn === 1);
    const tee = s.kind === "path" && !s.shrine && leg?.kind !== "boss" && this.r() < 0.22 && okL && okR;
    if (tee) { s.end = "T"; return; }
    if (okL && okR) s.end = this.r() < 0.5 ? "L" : "R";
    else if (okL) s.end = "L"; else if (okR) s.end = "R";
    else s.end = this.r() < 0.5 ? "L" : "R";
    s.turn = s.end === "L" ? -1 : 1;
  }

  // ---------------------------------------------------------------- filling a segment
  private fill(s: Seg, st: GenState, first: boolean) {
    const n = tilesOf(s), plan = st.plan, leg = plan.legs[st.leg], kind = leg?.kind ?? "run";
    const legT = leg ? Math.min(1, st.legU / Math.max(1, leg.len)) : 0;
    const speed = plan.speed0 + (plan.speedMax - plan.speed0) * legT * 0.7;
    const traps = plan.traps * (kind === "gauntlet" ? 1.25 : kind === "boss" ? 0.55 : 1);
    const gapT = Math.max(2, Math.ceil(speed * (1.05 - traps * 0.25) / TILE));
    const uOf = (t: number) => HALF + t * TILE + TILE / 2;
    // the first tiles after a corner and the last before the next one stay clear (time to turn)
    let t = first ? 6 : s.kind === "zip" || s.kind === "glide" ? 2 : 1;
    const end = n - (s.kind === "zip" || s.kind === "glide" ? 2 : 1);
    if (s.kind === "zip" || s.kind === "glide") { this.fillSky(s, st, t, end); this.decorate(s, plan); return; }
    while (t < end) {
      const u = uOf(t);
      const p = this.r();
      let used = 1;
      if (p > 0.15 + traps * 0.55) { this.coinRun(s, t, Math.min(end - t, 2 + Math.floor(this.r() * 3))); used = 2; }
      else used = this.pattern(s, st, kind, t, end, u);
      // pickups between patterns
      st.sincePower += TILE * used; st.sinceHeart += TILE * used; st.sinceGem += TILE * used;
      if (t + used < end) {
        const uu = uOf(t + used), lane = [-LANE, 0, LANE][Math.floor(this.r() * 3)];
        if (st.sincePower > 520 + this.r() * 380) { st.sincePower = 0; const pw: PowerId[] = ["magnet", "shield", "boost", "double", "slowmo", "magnet", "wings"]; s.items.push(this.item("power", uu, laneBit(lane), { v: lane, power: this.pick(pw) })); }
        else if (st.sinceHeart > 1500 + this.r() * 900) { st.sinceHeart = 0; s.items.push(this.item("heart", uu, laneBit(lane), { v: lane })); }
        else if (st.sinceGem > 700 + this.r() * 500) { st.sinceGem = 0; s.coins.push({ u: uu, v: lane, y: 1.1, gem: true, taken: false }); }
        else if (this.r() < 0.07) s.items.push(this.item("bombs", uu, laneBit(lane), { v: lane }));
      }
      t += used + gapT - 1 + (this.r() < 0.3 ? 1 : 0);
    }
    this.decorate(s, plan);
  }
  private coinRun(s: Seg, t: number, tiles: number, lane?: number, y = 1) {
    const v = lane ?? [-LANE, 0, LANE][Math.floor(this.r() * 3)], zig = this.r() < 0.25 && lane === undefined;
    for (let k = 0; k < tiles * 3; k++) {
      const u = HALF + t * TILE + 1 + k * 2, vv = zig ? Math.max(-LANE, Math.min(LANE, v + Math.round(Math.sin(k * 0.6) * 1) * LANE)) : v;
      if (u > s.len - HALF - 1) break;
      s.coins.push({ u, v: vv, y, gem: false, taken: false });
    }
  }
  /** a coin arc over a jump (or a line under a slide) */
  private coinArc(s: Seg, u: number, v: number, high: boolean) {
    for (let k = -3; k <= 3; k++) s.coins.push({ u: u + k * 1.6, v, y: high ? 0.9 : 1.1 + (9 - k * k) * 0.22, gem: false, taken: false });
  }
  /** one trap or foe pattern at tile t; returns how many tiles it took */
  private pattern(s: Seg, st: GenState, kind: LegKind, t: number, end: number, u: number): number {
    const r = this.r(), foes = st.plan.foes, lanes3 = [1, 2, 4], free = (m: number) => [-LANE, 0, LANE].filter((_, i) => !(m & (1 << i)));
    const oneLane = () => lanes3[Math.floor(this.r() * 3)];
    const twoLanes = () => 7 ^ oneLane();
    const hole = (tt: number, m: number) => { if (tt >= 0 && tt < s.holes.length) s.holes[tt] |= m; };
    const k = s.kind;
    // weights per leg kind
    type P = "gap" | "gapLane" | "bar" | "gate" | "block" | "narrow" | "boulder" | "blade" | "fire" | "crumble" | "guardian" | "totem" | "flyer" | "raider";
    let w: Partial<Record<P, number>>;
    if (k === "cart") w = { gap: 0.2, gapLane: 0.35, gate: 0.25, block: 0.2 };
    else if (k === "river") w = { block: 0.4, bar: 0.3, gate: 0.2, gapLane: 0.1 };
    else if (k === "bridge") w = { gap: 0.25, narrow: 0.3, bar: 0.12, gate: 0.12, flyer: 0.11 * foes, block: 0.1 };
    else if (kind === "gauntlet") w = { blade: 0.24, fire: 0.2, gate: 0.12, bar: 0.1, gap: 0.1, block: 0.1, boulder: 0.08, guardian: 0.06 * foes };
    else if (kind === "ambush") w = { guardian: 0.28 * foes, raider: 0.14 * foes, totem: 0.14 * foes, flyer: 0.14 * foes, block: 0.1, bar: 0.08, gap: 0.06, gate: 0.06 };
    else if (kind === "crumble") w = { crumble: 0.42, gap: 0.16, bar: 0.1, gate: 0.1, block: 0.12, narrow: 0.05, guardian: 0.05 * foes };
    else if (kind === "boss") w = { bar: 0.2, gate: 0.2, block: 0.25, gap: 0.12, gapLane: 0.1, fire: 0.06 };
    else w = { gap: 0.15, gapLane: 0.08, bar: 0.15, gate: 0.15, block: 0.15, narrow: 0.05, boulder: 0.05, guardian: 0.08 * foes, flyer: 0.06 * foes, totem: 0.04 * foes, raider: 0.03 * foes, blade: 0.04, fire: 0.03 };
    let sum = 0; for (const v of Object.values(w)) sum += v ?? 0;
    let x = r * sum, p: P = "bar";
    for (const [key, v] of Object.entries(w) as [P, number][]) { x -= v; if (x <= 0) { p = key; break; } }
    switch (p) {
      case "gap": { hole(t, 7); this.coinArc(s, u, [-LANE, 0, LANE][Math.floor(this.r() * 3)], false); return 1; }
      case "gapLane": { const m = this.r() < 0.5 ? twoLanes() : oneLane(); hole(t, m); if (t + 1 < end) hole(t + 1, m); const f = free(m); this.coinRun(s, t, 2, f[Math.floor(this.r() * f.length)]); return 2; }
      case "bar": { s.items.push(this.item("bar", u, 7)); this.coinArc(s, u, [-LANE, 0, LANE][Math.floor(this.r() * 3)], false); return 1; }
      case "gate": { s.items.push(this.item("gate", u, 7, { high: true })); for (let q = -2; q <= 2; q++) s.coins.push({ u: u + q * 1.8, v: [-LANE, 0, LANE][t % 3], y: 0.55, gem: false, taken: false }); return 1; }
      case "block": {
        const m = this.r() < 0.55 ? twoLanes() : oneLane(), tall = this.r() < 0.7;
        s.items.push(this.item("block", u, m, { tall, len: 2.4 }));
        const f = free(m); this.coinRun(s, t, 1, f[Math.floor(this.r() * f.length)]);
        return 1;
      }
      case "narrow": {
        const len = Math.min(end - t, 3 + Math.floor(this.r() * 3)), keep = oneLane();
        for (let q = 0; q < len; q++) hole(t + q, 7 ^ keep);
        this.coinRun(s, t, len, [-LANE, 0, LANE][lanes3.indexOf(keep)]);
        return len;
      }
      case "boulder": { const lane = oneLane(); s.items.push(this.item("boulder", u + 40, lane, { v: [-LANE, 0, LANE][lanes3.indexOf(lane)], tall: true, len: 2.2, hp: 9999 })); return 1; }
      case "blade": { const high = this.r() < 0.45; s.items.push(this.item("blade", u, 7, { high, len: 1 })); return 1; }
      case "fire": { const m = this.r() < 0.5 ? twoLanes() : oneLane(); s.items.push(this.item("fire", u, m, { len: 2.4, tall: true })); return 1; }
      case "crumble": {
        const len = Math.min(end - t, 2 + Math.floor(this.r() * 3));
        for (let q = 0; q < len; q++) { const m = q % 2 === 0 ? twoLanes() : 7; if (m === 7 && q === len - 1) continue; s.items.push(this.item("crumble", HALF + (t + q) * TILE + TILE / 2, m, { len: TILE })); }
        return len;
      }
      case "guardian": {
        const n = 1 + Math.floor(this.r() * Math.min(3, 1 + foes));
        for (let q = 0; q < n; q++) { const lane = oneLane(); s.items.push(this.item("guardian", u + q * 3.5, lane, { v: [-LANE, 0, LANE][lanes3.indexOf(lane)], hp: 60 + st.plan.n * 0.12 + foes * 30, tall: true, len: 1.6 })); }
        return 1 + Math.floor(n / 2);
      }
      case "totem": { const side = this.r() < 0.5 ? -1 : 1; s.items.push(this.item("totem", u, 0, { side, v: side * 4.2, hp: 80 + st.plan.n * 0.1 })); return 1; }
      case "flyer": {
        const n = 2 + Math.floor(this.r() * (2 + foes));
        for (let q = 0; q < n; q++) s.items.push(this.item("flyer", u + q * 2.5, 7, { v: (this.r() * 2 - 1) * LANE, hp: 20 + st.plan.n * 0.03, high: true, len: 1 }));
        return 1;
      }
      case "raider": { const side = this.r() < 0.5 ? -1 : 1; s.items.push(this.item("raider", u + 6, 0, { side, v: side * 5, hp: 60 + st.plan.n * 0.1 })); return 1; }
    }
    return 1;
  }
  /** zip-lines and glides: coins hanging in the sky, flyers to dodge, rings to fly through */
  private fillSky(s: Seg, st: GenState, t0: number, end: number) {
    const glide = s.kind === "glide";
    let lane = 0;
    for (let t = t0; t < end; t++) {
      const u = HALF + t * TILE + TILE / 2;
      if (this.r() < 0.35) lane = Math.max(-1, Math.min(1, lane + (this.r() < 0.5 ? -1 : 1)));
      const y = glide ? 1.2 + Math.sin(t * 0.7) * 0.8 : 1;
      for (let k = 0; k < 3; k++) s.coins.push({ u: u - 2 + k * 2, v: lane * LANE, y, gem: false, taken: false });
      if (glide && t % 4 === 2) s.items.push(this.item("ring", u, laneBit(lane * LANE), { v: lane * LANE, len: 1.4 }));
      if (t % 5 === 3 && this.r() < 0.5 + st.plan.foes * 0.15) { const fl = [-LANE, 0, LANE].filter((v) => v !== lane * LANE); s.items.push(this.item("flyer", u + 3, 7, { v: this.pick(fl), hp: 20, high: true, len: 1 })); }
    }
    if (this.r() < 0.6) s.coins.push({ u: HALF + Math.floor((t0 + end) / 2) * TILE, v: 0, y: 1.6, gem: true, taken: false });
  }
  /** props along the edges and out over the drop (kind = index into the world's decor list) */
  private decorate(s: Seg, plan: StagePlan) {
    const nd = plan.world.decor.length;
    for (let u = 6; u < s.len - 4; u += 7 + this.r() * 7) {
      for (const side of [-1, 1]) {
        if (this.r() < 0.42) continue;
        const off = 4.4 + this.r() * (s.kind === "zip" || s.kind === "glide" ? 18 : 9);
        const wx = s.x + FX[s.dir] * u + FX[(s.dir + 1) % 4] * side * off, wz = s.z + FZ[s.dir] * u + FZ[(s.dir + 1) % 4] * side * off;
        const id = this.occ.get(cell(wx, wz)); if (id !== undefined && id !== s.id) continue;
        s.decor.push({ u, side, off, kind: Math.floor(this.r() * nd), s: 0.8 + this.r() * 0.6, r: this.r() });
      }
    }
  }
}

/** world position on segment s at (u along, v right, h up from the path) */
export function segPos(s: Seg, u: number, v: number, out: { x: number; y: number; z: number }) {
  const d = s.dir, r = (d + 1) % 4;
  out.x = s.x + FX[d] * u + FX[r] * v; out.z = s.z + FZ[d] * u + FZ[r] * v; out.y = segY(s, u);
  return out;
}
