// Pixel Snake Saga — the simulation: snakes (the player, rivals, the boss, minions), food, pickups, the stage goal,
// hazards and weather. Plain data and fixed steps; the renderer and the session read it, nothing here draws.
// Body segments follow each other as a chain (a smooth slither); collisions use a uniform grid rebuilt every step.
import { HEROES, RIVAL_NAMES, type Hero } from "./heroes";
import { LANDS, type Mod } from "./lands";
import type { PowerKind } from "./pixel";
import { Rng, angDiff, clamp, hash } from "./rng";
import type { StageDef } from "./stages";
import { thinkBoss, thinkRival, type Brain } from "./ai";

export const MAXSEG = 420;
const START_LEN = 12;
const CELL = 32;
export const POWER_TIME: Record<PowerKind, number> = { magnet: 9, boost: 6, shield: 14, ghost: 6, double: 10, freeze: 6 };

export interface BossState { tier: 1 | 2; hp: number; max: number; stun: number; dashT: number; dash: number; minionT: number; name: string; hurt: number }
export interface Baby { x: number; y: number; ang: number; col: string; following: boolean; t: number; saved: boolean }

export class Snake {
  id: number; hero: Hero; heroI: number; name: string; player: boolean;
  alive = true; deadT = 0;
  x = 0; y = 0; ang = 0; want = 0; moveAng = 0;
  boosting = false; energy = 1; speedK = 1;
  seg = new Float32Array(MAXSEG * 2); n = 0; len = START_LEN; grow = 0;
  r = 5; spacing = 3;
  shield = 0; ghost = 0; magnet = 0; double = 0; chill = 0; boostFree = 0; invuln = 0;
  eatT = 0; blinkT = 2; gulp = 0;
  kills = 0;
  brain: Brain | null = null;
  boss: BossState | null = null;
  /** minions vanish when their boss is down */
  minion = false;
  constructor(id: number, heroI: number, name: string, player: boolean) {
    this.id = id; this.heroI = heroI; this.hero = HEROES[heroI]; this.name = name; this.player = player;
  }
  place(x: number, y: number, ang: number, len: number) {
    this.x = x; this.y = y; this.ang = this.want = this.moveAng = ang; this.len = len; this.grow = 0;
    this.radius();
    this.n = Math.min(MAXSEG, Math.max(3, Math.round(len)));
    const dx = -Math.cos(ang) * this.spacing, dy = -Math.sin(ang) * this.spacing;
    for (let i = 0; i < this.n; i++) { this.seg[i * 2] = x + dx * i; this.seg[i * 2 + 1] = y + dy * i; }
    this.alive = true; this.deadT = 0; this.boosting = false; this.energy = 1;
  }
  radius() {
    if (this.boss) { this.r = this.boss.tier === 2 ? 17 : 14; this.spacing = this.r * 0.5; return; }
    this.r = 5 + Math.min(9, Math.sqrt(Math.max(0, this.len - 10)) * 0.55) + (this.len > MAXSEG ? Math.min(4, (this.len - MAXSEG) / 250) : 0);
    this.spacing = this.r * 0.56;
  }
  get size() { return Math.round(this.len); }
}

export interface Food { x: number; y: number; v: number; kind: 0 | 1 | 2; col: string; t: number; vx: number; vy: number; /** the renderer's cached sprites */ spr?: unknown; glow?: unknown }
export interface Pick { kind: "gem" | "coin" | "power" | "orb"; x: number; y: number; power?: PowerKind; col: string; t: number; vx: number; vy: number }
export interface Pool { x: number; y: number; r: number; kind: "lava" | "mud" | "pad"; ang: number }
export interface Spike { x: number; y: number; phase: number }
export interface Meteor { x: number; y: number; t: number; r: number }

export type WorldEvent =
  | { t: "eat"; x: number; y: number; big: boolean; player: boolean }
  | { t: "pickup"; kind: Pick["kind"]; x: number; y: number; power?: PowerKind }
  | { t: "kill"; x: number; y: number; victim: Snake; by: Snake | null; player: boolean }
  | { t: "dead"; x: number; y: number; cause: string }
  | { t: "respawn" } | { t: "restart" } | { t: "boost" }
  | { t: "ring"; x: number; y: number; n: number } | { t: "ringsReset" }
  | { t: "baby"; x: number; y: number } | { t: "deliver"; n: number; x: number; y: number }
  | { t: "lasso"; x: number; y: number } | { t: "crownMove" }
  | { t: "bossHit"; x: number; y: number; hp: number } | { t: "bossDown"; x: number; y: number }
  | { t: "meteorWarn"; x: number; y: number } | { t: "meteor"; x: number; y: number }
  | { t: "goal" } | { t: "near"; dist: number };

export class World {
  def: StageDef; rng: Rng;
  R: number;
  snakes: Snake[] = [];
  player: Snake;
  boss: Snake | null = null;
  food: Food[] = [];
  picks: Pick[] = [];
  pools: Pool[] = [];
  spikes: Spike[] = [];
  meteors: Meteor[] = [];
  babies: Baby[] = [];
  rings: { x: number; y: number }[] = [];
  ringI = 0; ringT = 0;
  nest = { x: 0, y: 0 };
  crown = { x: 0, y: 0, r: 76, t: 0, contested: false };
  storm = { r: 0, from: 0, to: 0 };
  wind = { x: 0, y: 0, a: 0 };
  mods: Set<Mod>;
  t = 0;
  progress = 0;
  done = false;
  hearts = 3; maxHearts = 3;
  stormOut = 0;
  events: WorldEvent[] = [];
  coinsGot = 0;
  /** autopilot: the player's snake drives itself (title screen, preview clips) */
  auto = false;
  /** preview clips only: the player can't crash (rivals still crash into it) */
  immortal = false;
  private nextId = 1;
  private powerT = 6;
  private meteorT = 4;
  private kingT = 0;
  leader: Snake | null = null;
  // collision grid
  private gw: number; private g0: number;
  private gHead: Int32Array; private gNext: Int32Array; private gSnake: Int16Array; private gSeg: Int16Array;
  private fHead: Int32Array; private fNext: Int32Array;

  constructor(def: StageDef, heroI: number, seedSalt = 0) {
    this.def = def;
    this.rng = new Rng(hash(def.n, 0x5eed, seedSalt));
    this.R = def.arena;
    this.mods = new Set(def.mods);
    this.g0 = -this.R - 160;
    this.gw = Math.ceil((this.R * 2 + 320) / CELL);
    const cells = this.gw * this.gw;
    this.gHead = new Int32Array(cells); this.fHead = new Int32Array(cells);
    const cap = 24 * MAXSEG;
    this.gNext = new Int32Array(cap); this.gSnake = new Int16Array(cap); this.gSeg = new Int16Array(cap);
    this.fNext = new Int32Array(2400);
    const H = HEROES[heroI];
    this.maxHearts = this.hearts = H.perk === "tough" || H.perk === "royal" ? 4 : 3;
    this.player = new Snake(this.nextId++, heroI, "You", true);
    this.snakes.push(this.player);
    this.setup();
  }

  // ---------------------------------------------------------------- building the stage
  private setup() {
    const r = this.rng, R = this.R, d = this.def;
    this.player.place(0, R * 0.25, -Math.PI / 2, START_LEN);
    this.player.invuln = 2;
    if (this.player.hero.perk === "shield" || this.player.hero.perk === "royal") this.player.shield = POWER_TIME.shield;
    // hazards first (food and rivals avoid them)
    if (this.mods.has("lava")) for (let i = 0; i < 4 + Math.round(d.d * 6); i++) this.addPool("lava", 30 + r.next() * 40);
    if (this.mods.has("quicksand")) for (let i = 0; i < 4 + Math.round(d.d * 5); i++) this.addPool("mud", 46 + r.next() * 56);
    if (this.mods.has("boostpads")) for (let i = 0; i < 6 + Math.round(d.d * 6); i++) this.addPool("pad", 22);
    if (this.mods.has("spikes")) for (let i = 0; i < 6 + Math.round(d.d * 10); i++) { const p = this.freeSpot(R * 0.9, 40); this.spikes.push({ x: p.x, y: p.y, phase: r.next() * 5 }); }
    if (this.mods.has("wind")) { this.wind.a = r.next() * Math.PI * 2; }
    if (this.mods.has("storm") || d.goal === "survive") this.storm = { r: R, from: R, to: d.goal === "survive" ? R * 0.34 : R * 0.6 };
    // food
    const target = this.foodTarget();
    for (let i = 0; i < target; i++) this.spawnFood();
    // rivals
    for (let i = 0; i < d.rivals; i++) this.spawnRival(false);
    if (d.boss) this.spawnBoss();
    // the goal's own things
    switch (d.goal) {
      case "feast": for (let i = 0; i < 8; i++) this.spawnFeast(); break;
      case "gems": for (let i = 0; i < 14; i++) this.spawnPick("gem"); break;
      case "coins": for (let i = 0; i < 5; i++) this.coinTrail(); break;
      case "lasso": for (let i = 0; i < 6; i++) this.spawnPick("orb"); break;
      case "rings": this.layRings(); break;
      case "crown": this.moveCrown(); break;
      case "rescue": {
        const p = this.freeSpot(R * 0.55, 60); this.nest = { x: p.x, y: p.y };
        for (let i = 0; i < d.target + 3; i++) this.spawnBaby();
        break;
      }
    }
    // a couple of coin trails in every stage (coins pay for nothing here, but they feel good)
    if (d.goal !== "coins") for (let i = 0; i < 2; i++) this.coinTrail(6);
  }
  private foodTarget() { return Math.round(Math.min(700, (Math.PI * this.R * this.R) / 5200)); }
  freeSpot(maxR: number, clear: number, avoidPlayer = 0): { x: number; y: number } {
    for (let k = 0; k < 40; k++) {
      const a = this.rng.next() * Math.PI * 2, rr = Math.sqrt(this.rng.next()) * maxR;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (this.pools.some((p) => p.kind === "lava" && Math.hypot(p.x - x, p.y - y) < p.r + clear)) continue;
      if (avoidPlayer && this.player.alive && Math.hypot(this.player.x - x, this.player.y - y) < avoidPlayer) continue;
      return { x, y };
    }
    return { x: 0, y: 0 };
  }
  private addPool(kind: Pool["kind"], r: number) {
    const p = this.freeSpot(this.R * 0.82, r + 30);
    if (Math.hypot(p.x, p.y - this.R * 0.25) < r + 120) return; // never on the start
    this.pools.push({ x: p.x, y: p.y, r, kind, ang: this.rng.next() * Math.PI * 2 });
  }
  private foodColors(): string[] {
    const L = LANDS[this.def.land], B = LANDS[this.def.land2];
    return [L.fruit.colors[0], "#ff4a6a", "#ffd84a", "#4ae0ff", "#7aff6a", "#ff8a2a", "#c47aff", "#ff7ad0", B.fruit.colors[0], L.rimColors[0]];
  }
  spawnFood(x?: number, y?: number, v = 1, kind: Food["kind"] = 0, col?: string) {
    if (this.food.length >= 2000) return;
    let px = x, py = y;
    if (px === undefined || py === undefined) { const p = this.freeSpot(this.R - 24, 6); px = p.x; py = p.y; }
    this.food.push({ x: px, y: py, v, kind, col: col ?? this.rng.pick(this.foodColors()), t: 0, vx: 0, vy: 0 });
  }
  private spawnFeast() { this.spawnFood(undefined, undefined, 3, 1, LANDS[this.def.land].fruit.colors[0]); }
  spawnPick(kind: Pick["kind"], power?: PowerKind, at?: { x: number; y: number }) {
    const p = at ?? this.freeSpot(this.R - 40, 20, kind === "orb" ? 120 : 0);
    const gemCols = ["#7af0ff", "#ff6af0", "#7aff7a", "#ffd23f", "#ff6a5a"];
    this.picks.push({ kind, x: p.x, y: p.y, power, col: kind === "gem" ? this.rng.pick(gemCols) : kind === "orb" ? this.rng.pick(["#b48aff", "#7af0ff", "#ffd23f"]) : "#ffd23f", t: 0, vx: 0, vy: 0 });
  }
  private coinTrail(count?: number) {
    const p = this.freeSpot(this.R - 120, 40), a = this.rng.next() * Math.PI * 2, bend = (this.rng.next() - 0.5) * 0.12;
    const k = count ?? 10 + this.rng.int(0, 8);
    let x = p.x, y = p.y, ang = a;
    for (let i = 0; i < k; i++) {
      if (Math.hypot(x, y) > this.R - 30) break;
      this.picks.push({ kind: "coin", x, y, col: "#ffd23f", t: i * 0.07, vx: 0, vy: 0 });
      x += Math.cos(ang) * 22; y += Math.sin(ang) * 22; ang += bend;
    }
  }
  private layRings() {
    this.rings = [];
    const n = this.def.target, r = this.rng;
    let a = r.next() * Math.PI * 2;
    let x = this.player.x, y = this.player.y - 160;
    for (let i = 0; i < n; i++) {
      a += (r.next() - 0.5) * 1.6;
      const step = 190 + r.next() * 120;
      let nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step;
      const d = Math.hypot(nx, ny);
      if (d > this.R * 0.82) { a += Math.PI * 0.9; nx = x + Math.cos(a) * step; ny = y + Math.sin(a) * step; }
      const d2 = Math.hypot(nx, ny);
      if (d2 > this.R * 0.82) { nx *= (this.R * 0.82) / d2; ny *= (this.R * 0.82) / d2; }
      x = nx; y = ny;
      this.rings.push({ x, y });
    }
    this.ringI = 0; this.ringT = this.def.limit;
  }
  private moveCrown() {
    const p = this.freeSpot(this.R * 0.62, 90);
    this.crown.x = p.x; this.crown.y = p.y; this.crown.t = 24;
  }
  private spawnBaby() {
    const p = this.freeSpot(this.R - 60, 30, 160);
    const cols = ["#ffd84a", "#ff8ac4", "#8ad8ff", "#7ad65a", "#ffb07a", "#c9b4ff"];
    this.babies.push({ x: p.x, y: p.y, ang: this.rng.next() * 6.28, col: this.rng.pick(cols), following: false, t: this.rng.next() * 3, saved: false });
  }
  spawnRival(minion: boolean, near?: Snake) {
    // never the player's own hero (two identical snakes would be confusing)
    let hi = this.rng.int(0, HEROES.length - 2); if (hi >= this.player.heroI) hi++;
    const s = new Snake(this.nextId++, hi, this.rng.pick(RIVAL_NAMES), false);
    const p = near ? { x: near.x + (this.rng.next() - 0.5) * 120, y: near.y + (this.rng.next() - 0.5) * 120 } : this.freeSpot(this.R - 120, 50, 380);
    const d = this.def;
    const len = minion ? 10 + this.rng.int(0, 6) : Math.round(10 + this.rng.next() * (20 + 110 * d.d));
    s.place(p.x, p.y, this.rng.next() * Math.PI * 2, len);
    s.brain = { t: this.rng.next() * 0.3, aim: s.ang, mode: "food", tx: 0, ty: 0, skill: clamp(d.skill + (this.rng.next() - 0.5) * 0.25, 0.05, 1), wobble: this.rng.next() * 6 };
    s.minion = minion;
    s.invuln = 1;
    this.snakes.push(s);
    return s;
  }
  private spawnBoss() {
    const b = this.def.boss!;
    const s = new Snake(this.nextId++, b.hero === this.player.heroI ? (b.hero + 5) % HEROES.length : b.hero, b.name, false);
    s.boss = { tier: b.tier, hp: b.hp, max: b.hp, stun: 0, dashT: 5, dash: 0, minionT: 14, name: b.name, hurt: 0 };
    const len = b.tier === 2 ? 150 : 100;
    s.place(0, -this.R * 0.45, Math.PI / 2, len);
    s.brain = { t: 0, aim: s.ang, mode: "hunt", tx: 0, ty: 0, skill: 0.6 + this.def.d * 0.4, wobble: 0 };
    s.invuln = 2;
    this.boss = s;
    this.snakes.push(s);
  }

  // ---------------------------------------------------------------- the step
  step(dt: number, input: { ang: number | null; boost: boolean }) {
    this.t += dt;
    const P = this.player;
    // input
    if (P.alive && !this.auto) {
      if (input.ang !== null) P.want = input.ang;
      P.boosting = input.boost;
    }
    if (this.mods.has("wind")) { this.wind.a += dt * 0.05; const k = 22; this.wind.x = Math.cos(this.wind.a) * k; this.wind.y = Math.sin(this.wind.a) * k; }
    if (this.storm.from) {
      const k = this.def.goal === "survive" ? clamp(this.progress / Math.max(1, this.def.target) * 1.05, 0, 1) : clamp(this.t / 90, 0, 1);
      this.storm.r = this.storm.from + (this.storm.to - this.storm.from) * k;
    }
    this.buildGrid();
    for (const s of this.snakes) {
      if (!s.alive) continue;
      if (s.brain) { if (s.boss) thinkBoss(this, s, dt); else thinkRival(this, s, dt); }
      else if (s.player && this.auto) thinkRival(this, s, dt, true);
      this.move(s, dt);
    }
    this.collide();
    this.eat(dt);
    this.updatePicks(dt);
    this.updateGoal(dt);
    this.updateHazards(dt);
    this.respawns(dt);
    // keep the arena fed
    const want = this.foodTarget();
    let small = 0; for (const f of this.food) if (f.kind === 0) small++;
    for (let i = small; i < want && i < small + 6; i++) this.spawnFood();
    // power-ups now and then
    this.powerT -= dt;
    if (this.powerT <= 0) {
      this.powerT = 8 + this.rng.next() * 7;
      if (this.picks.filter((p) => p.kind === "power").length < 3) {
        const kinds: PowerKind[] = ["magnet", "boost", "shield", "ghost", "double", "freeze"];
        this.spawnPick("power", this.rng.pick(kinds));
      }
    }
  }

  private move(s: Snake, dt: number) {
    const H = s.hero;
    // turning: bigger snakes turn a little slower; Zippa turns faster; ice makes the body slide
    let turn = 3.9 / (1 + s.r / 22) * (H.perk === "swift" ? 1.28 : 1) * (s.boss ? 0.85 : 1);
    if (s.boss && s.boss.stun > 0) turn *= 0.3;
    const d = angDiff(s.ang, s.want);
    s.ang += clamp(d, -turn * dt, turn * dt);
    if (this.mods.has("ice")) s.moveAng += angDiff(s.moveAng, s.ang) * Math.min(1, dt * 2.4);
    else s.moveAng = s.ang;
    // speed
    let v = 108 + s.r * 0.6;
    if (s.boss) v = 104 + (s.boss.tier === 2 ? 8 : 0) + this.def.d * 18;
    if (s.minion) v = 120;
    const free = s.boostFree > 0;
    if ((s.boosting || free) && (s.energy > 0.02 || free)) {
      v *= 1.85;
      if (!free) s.energy -= dt / (H.perk === "dash" || H.perk === "royal" ? 3.1 : 2.2);
    } else {
      s.boosting = false;
      s.energy = Math.min(1, s.energy + dt / (H.perk === "spark" ? 2.4 : 4.2));
    }
    if (s.boss?.dash) v *= 2.1;
    if (s.boss && s.boss.stun > 0) v *= 0.35;
    // slowing: mud, freeze, Frost's chill
    for (const p of this.pools) if (Math.abs(s.x - p.x) < p.r && Math.abs(s.y - p.y) < p.r && Math.hypot(s.x - p.x, s.y - p.y) < p.r) {
      if (p.kind === "mud") v *= 0.52;
      else if (p.kind === "pad") { v *= 1.75; s.energy = Math.min(1, s.energy + dt * 0.8); }
    }
    if (!s.player && this.frozen > 0) v *= 0.5;
    if (s.chill > 0) { v *= 0.7; s.chill -= dt; }
    v *= s.speedK;
    let vx = Math.cos(s.moveAng) * v, vy = Math.sin(s.moveAng) * v;
    if (this.mods.has("wind")) { vx += this.wind.x; vy += this.wind.y; }
    s.x += vx * dt; s.y += vy * dt;
    // timers
    s.shield = Math.max(0, s.shield - dt); s.ghost = Math.max(0, s.ghost - dt); s.magnet = Math.max(0, s.magnet - dt);
    s.double = Math.max(0, s.double - dt); s.boostFree = Math.max(0, s.boostFree - dt); s.invuln = Math.max(0, s.invuln - dt);
    s.eatT = Math.max(0, s.eatT - dt); s.blinkT -= dt; if (s.blinkT < -0.14) s.blinkT = 1.6 + Math.random() * 3;
    if (s.gulp > 0) s.gulp += dt * 34;
    if (s.boss) {
      const b = s.boss;
      b.stun = Math.max(0, b.stun - dt); b.hurt = Math.max(0, b.hurt - dt);
      if (b.dash > 0) { b.dash -= dt; if (b.dash <= 0) b.dash = 0; }
    }
    // growth
    if (s.grow > 0) { const g = Math.min(s.grow, dt * 9); s.grow -= g; s.len += g; s.radius(); }
    const want = Math.min(MAXSEG, Math.max(3, Math.round(s.len)));
    while (s.n < want) { s.seg[s.n * 2] = s.seg[(s.n - 1) * 2]; s.seg[s.n * 2 + 1] = s.seg[(s.n - 1) * 2 + 1]; s.n++; }
    while (s.n > want) s.n--;
    // the chain follows the head
    const seg = s.seg, sp = s.spacing;
    seg[0] = s.x; seg[1] = s.y;
    for (let i = 1; i < s.n; i++) {
      const ax = seg[(i - 1) * 2], ay = seg[(i - 1) * 2 + 1];
      let bx = seg[i * 2], by = seg[i * 2 + 1];
      const dx = bx - ax, dy = by - ay, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd > sp) { const k = sp / dd; bx = ax + dx * k; by = ay + dy * k; seg[i * 2] = bx; seg[i * 2 + 1] = by; }
    }
  }
  frozen = 0;

  private buildGrid() {
    this.gHead.fill(-1);
    let k = 0;
    for (let si = 0; si < this.snakes.length; si++) {
      const s = this.snakes[si];
      if (!s.alive) continue;
      for (let i = 0; i < s.n; i += 1) {
        if (k >= this.gNext.length) break;
        const c = this.cell(s.seg[i * 2], s.seg[i * 2 + 1]);
        if (c < 0) continue;
        this.gSnake[k] = si; this.gSeg[k] = i; this.gNext[k] = this.gHead[c]; this.gHead[c] = k; k++;
      }
    }
    this.fHead.fill(-1);
    const fn = Math.min(this.food.length, this.fNext.length);
    for (let i = 0; i < fn; i++) {
      const c = this.cell(this.food[i].x, this.food[i].y);
      if (c < 0) continue;
      this.fNext[i] = this.fHead[c]; this.fHead[c] = i;
    }
  }
  private cell(x: number, y: number) {
    const cx = Math.floor((x - this.g0) / CELL), cy = Math.floor((y - this.g0) / CELL);
    if (cx < 0 || cy < 0 || cx >= this.gw || cy >= this.gw) return -1;
    return cy * this.gw + cx;
  }
  /** the nearest body segment of another snake to a point (for the AI's eyes); -1 if none within r */
  bodyNear(x: number, y: number, r: number, self: Snake): number {
    let best = r;
    const c0x = Math.floor((x - r - this.g0) / CELL), c1x = Math.floor((x + r - this.g0) / CELL);
    const c0y = Math.floor((y - r - this.g0) / CELL), c1y = Math.floor((y + r - this.g0) / CELL);
    for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y); cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x); cx++) {
      for (let k = this.gHead[cy * this.gw + cx]; k >= 0; k = this.gNext[k]) {
        const s = this.snakes[this.gSnake[k]];
        if (s === self) continue;
        const i = this.gSeg[k], dx = s.seg[i * 2] - x, dy = s.seg[i * 2 + 1] - y, d = Math.sqrt(dx * dx + dy * dy) - s.r;
        if (d < best) best = d;
      }
    }
    return best < r ? best : -1;
  }
  /** food near a point: the index of the best piece within r (value / distance), or -1 */
  foodNear(x: number, y: number, r: number): number {
    let best = -1, bv = 0;
    const c0x = Math.floor((x - r - this.g0) / CELL), c1x = Math.floor((x + r - this.g0) / CELL);
    const c0y = Math.floor((y - r - this.g0) / CELL), c1y = Math.floor((y + r - this.g0) / CELL);
    for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y); cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x); cx++) {
      for (let i = this.fHead[cy * this.gw + cx]; i >= 0; i = this.fNext[i]) {
        const f = this.food[i]; if (!f) continue;
        const d = Math.hypot(f.x - x, f.y - y);
        if (d > r) continue;
        const v = (f.v + 0.4) / (d + 30);
        if (v > bv) { bv = v; best = i; }
      }
    }
    return best;
  }

  private collide() {
    for (let si = 0; si < this.snakes.length; si++) {
      const a = this.snakes[si];
      if (!a.alive) continue;
      // the arena wall
      const dc = Math.hypot(a.x, a.y);
      if (dc > this.R - a.r * 0.6) {
        if (a.boss) { a.x *= (this.R - a.r) / dc; a.y *= (this.R - a.r) / dc; a.want = Math.atan2(-a.y, -a.x); a.ang = a.want; }
        else { this.kill(a, null, "wall"); continue; }
      }
      if (a.player && dc > this.R - 90) this.events.push({ t: "near", dist: this.R - dc });
      if (a.ghost > 0 || a.invuln > 0) continue;
      const hr = a.r * 0.92;
      const c0x = Math.floor((a.x - hr - 20 - this.g0) / CELL), c1x = Math.floor((a.x + hr + 20 - this.g0) / CELL);
      const c0y = Math.floor((a.y - hr - 20 - this.g0) / CELL), c1y = Math.floor((a.y + hr + 20 - this.g0) / CELL);
      let hit: Snake | null = null, hitSeg = 0;
      for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y) && !hit; cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x) && !hit; cx++) {
        for (let k = this.gHead[cy * this.gw + cx]; k >= 0; k = this.gNext[k]) {
          const b = this.snakes[this.gSnake[k]];
          if (b === a || !b.alive) continue;
          if (b.ghost > 0 && b.player) continue;
          const i = this.gSeg[k], dx = b.seg[i * 2] - a.x, dy = b.seg[i * 2 + 1] - a.y;
          const rr = hr + b.r * 0.86;
          if (dx * dx + dy * dy < rr * rr) { hit = b; hitSeg = i; break; }
        }
      }
      if (!hit) continue;
      const headOn = hitSeg < 3;
      // the boss: its head into your body hurts it; your head into it ends you
      if (a.boss) {
        if (hit.player && a.boss.stun <= 0) this.hurtBoss(a, hit);
        else if (!hit.player && !hit.boss) this.kill(hit, a, "boss");
        continue;
      }
      if (hit.boss && headOn && !a.player) continue;
      if (a.shield > 0) { a.shield = 0; a.invuln = 1.2; a.want = a.ang + Math.PI * 0.85; a.ang = a.want; continue; }
      if (headOn && !hit.boss) {
        // head to head: the smaller snake loses (both if they're the same size)
        if (a.len < hit.len * 0.92) this.kill(a, hit, "head");
        else if (hit.len < a.len * 0.92) { if (hit.shield <= 0 && hit.invuln <= 0) this.kill(hit, a, "head"); }
        else { this.kill(a, hit, "head"); if (hit.shield <= 0 && hit.invuln <= 0) this.kill(hit, a, "head"); }
      } else this.kill(a, hit, "body");
    }
  }
  private hurtBoss(b: Snake, by: Snake) {
    const B = b.boss!;
    B.hp -= 1; B.stun = 1.5; B.hurt = 0.5; B.dash = 0;
    b.want = b.ang + Math.PI; b.ang = b.want;
    this.events.push({ t: "bossHit", x: b.x, y: b.y, hp: B.hp });
    for (let i = 0; i < 8; i++) this.spawnFood(b.x + (this.rng.next() - 0.5) * 70, b.y + (this.rng.next() - 0.5) * 70, 2, 2, b.hero.body);
    if (B.hp <= 0) {
      this.kill(b, by, "boss");
      this.events.push({ t: "bossDown", x: b.x, y: b.y });
      for (const s of this.snakes) if (s.minion && s.alive) this.kill(s, null, "boss");
    }
  }
  kill(s: Snake, by: Snake | null, cause: string) {
    if (!s.alive) return;
    if (s.player && this.immortal) return;
    s.alive = false; s.deadT = 0;
    // the body bursts into glowing food
    const step = s.n > 120 ? 3 : 2, v = Math.max(1, (s.len * 0.55) / Math.max(1, s.n / step));
    for (let i = 0; i < s.n; i += step) {
      const x = s.seg[i * 2] + (this.rng.next() - 0.5) * s.r, y = s.seg[i * 2 + 1] + (this.rng.next() - 0.5) * s.r;
      if (Math.hypot(x, y) < this.R - 12) this.spawnFood(x, y, Math.min(4, v), 2, i % 4 < 2 ? s.hero.body : s.hero.body2);
    }
    if (s.player) {
      this.hearts--;
      this.events.push({ t: "dead", x: s.x, y: s.y, cause });
      for (const b of this.train) b.following = false;
      this.train = [];
    } else {
      const credit = by?.player ?? false;
      if (credit) this.player.kills++;
      this.events.push({ t: "kill", x: s.x, y: s.y, victim: s, by, player: credit });
    }
  }

  private eat(dt: number) {
    const fl = this.food;
    for (const s of this.snakes) {
      if (!s.alive) continue;
      const mag = s.magnet > 0 ? 120 : s.hero.perk === "magnet" ? 46 : s.hero.perk === "royal" ? 34 : 22;
      const reach = s.r + mag;
      const c0x = Math.floor((s.x - reach - this.g0) / CELL), c1x = Math.floor((s.x + reach - this.g0) / CELL);
      const c0y = Math.floor((s.y - reach - this.g0) / CELL), c1y = Math.floor((s.y + reach - this.g0) / CELL);
      for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y); cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x); cx++) {
        for (let i = this.fHead[cy * this.gw + cx]; i >= 0; i = this.fNext[i]) {
          const f = fl[i]; if (!f || f.v <= 0) continue;
          const dx = s.x - f.x, dy = s.y - f.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < s.r + 5) {
            const mul = (s.double > 0 ? 2 : 1) * (s.hero.perk === "feast" ? 1.3 : s.hero.perk === "royal" ? 1.1 : 1);
            s.grow += f.v * 0.9 * mul;
            s.eatT = 0.22; if (f.v >= 2) s.gulp = 0.01;
            if (s.player && f.kind === 1 && this.def.goal === "feast") { this.progress++; this.spawnFeast(); }
            if (s.player || Math.hypot(s.x - this.player.x, s.y - this.player.y) < 400) this.events.push({ t: "eat", x: f.x, y: f.y, big: f.v >= 2, player: s.player });
            f.v = 0;
          } else if (d < reach) {
            // the magnet pulls food in
            const k = Math.min(1, (dt * 260) / Math.max(1, d));
            f.x += dx * k * (s.magnet > 0 || s.player ? 1 : 0.6); f.y += dy * k * (s.magnet > 0 || s.player ? 1 : 0.6);
          }
        }
      }
    }
    // drop eaten food, settle flying food
    let w = 0;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (f.v <= 0) continue;
      f.t += dt;
      if (f.vx || f.vy) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.9; f.vy *= 0.9; if (Math.abs(f.vx) + Math.abs(f.vy) < 2) { f.vx = 0; f.vy = 0; } }
      fl[w++] = f;
    }
    fl.length = w;
  }

  private updatePicks(dt: number) {
    const P = this.player;
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const p = this.picks[i];
      p.t += dt;
      for (const s of this.snakes) {
        if (!s.alive) continue;
        if (p.kind === "orb") continue;
        const reach = s.r + (p.kind === "power" ? 12 : 9) + (s.player && s.magnet > 0 ? 60 : 0);
        const dx = s.x - p.x, dy = s.y - p.y, d = Math.hypot(dx, dy);
        if (s.player && s.magnet > 0 && d < reach + 60 && p.kind !== "power") { p.x += (dx / Math.max(1, d)) * dt * 240; p.y += (dy / Math.max(1, d)) * dt * 240; }
        if (d > reach) continue;
        if (!s.player && p.kind === "coin") continue;
        this.picks.splice(i, 1);
        if (s.player) {
          this.events.push({ t: "pickup", kind: p.kind, x: p.x, y: p.y, power: p.power });
          if (p.kind === "gem") { if (this.def.goal === "gems") this.progress++; s.grow += 1.5; }
          if (p.kind === "coin") { this.coinsGot++; if (this.def.goal === "coins") this.progress++; }
          if (p.kind === "power" && p.power) this.givePower(s, p.power);
        } else if (p.kind === "power" && p.power && p.power !== "freeze") this.givePower(s, p.power);
        if (p.kind === "gem") this.spawnPick("gem");
        if (p.kind === "power" && this.def.goal === "gems") { /* no refill */ }
        break;
      }
    }
    if (this.def.goal === "coins" && this.picks.filter((p) => p.kind === "coin").length < 30) this.coinTrail();
    if (this.frozen > 0) this.frozen -= dt;
    // Frost's chill: rivals right next to you slow down
    if ((P.hero.perk === "chill" || P.hero.perk === "royal") && P.alive) for (const s of this.snakes) if (!s.player && s.alive && Math.hypot(s.x - P.x, s.y - P.y) < 110) s.chill = 0.3;
  }
  givePower(s: Snake, k: PowerKind) {
    switch (k) {
      case "magnet": s.magnet = POWER_TIME.magnet; break;
      case "boost": s.boostFree = POWER_TIME.boost; s.energy = 1; break;
      case "shield": s.shield = POWER_TIME.shield; break;
      case "ghost": s.ghost = POWER_TIME.ghost; break;
      case "double": s.double = POWER_TIME.double; break;
      case "freeze": if (s.player) this.frozen = POWER_TIME.freeze; break;
    }
  }

  private updateGoal(dt: number) {
    const d = this.def, P = this.player;
    if (this.done) return;
    switch (d.goal) {
      case "grow": this.progress = Math.max(this.progress, Math.floor(P.alive ? P.len : 0)); break;
      case "hunt": this.progress = P.kills; break;
      case "rings": {
        if (!P.alive) break;
        this.ringT -= dt;
        const r = this.rings[this.ringI];
        if (r && Math.hypot(P.x - r.x, P.y - r.y) < 30 + P.r) {
          this.ringI++; this.progress = this.ringI; this.ringT += 2.5;
          this.events.push({ t: "ring", x: r.x, y: r.y, n: this.ringI });
        }
        if (this.ringT <= 0 && this.ringI < this.rings.length) { this.layRings(); this.progress = 0; this.events.push({ t: "ringsReset" }); }
        break;
      }
      case "crown": {
        this.crown.t -= dt;
        if (this.crown.t <= 0) { this.moveCrown(); this.events.push({ t: "crownMove" }); }
        const inside = P.alive && Math.hypot(P.x - this.crown.x, P.y - this.crown.y) < this.crown.r;
        this.crown.contested = this.snakes.some((s) => !s.player && s.alive && Math.hypot(s.x - this.crown.x, s.y - this.crown.y) < this.crown.r);
        if (inside && !this.crown.contested) this.progress += dt;
        break;
      }
      case "survive": if (P.alive) this.progress += dt; break;
      case "king": {
        this.kingT -= dt;
        if (this.kingT <= 0) {
          this.kingT = 0.25;
          let top: Snake | null = null;
          for (const s of this.snakes) if (s.alive && !s.minion && (!top || s.len > top.len)) top = s;
          this.leader = top;
        }
        if (P.alive && this.leader === P) this.progress += dt;
        break;
      }
      case "lasso": if (P.alive) this.checkLasso(); break;
      case "rescue": this.updateBabies(dt); break;
      case "boss": if (this.boss && !this.boss.alive) this.progress = 1; break;
    }
    if (d.goal !== "rescue") this.wanderBabies(dt);
    if (this.progress >= d.target && !this.done) { this.done = true; this.events.push({ t: "goal" }); }
  }
  private checkLasso() {
    const P = this.player;
    if (P.n < 24 || (Math.floor(this.t * 10) % 2)) return;
    // the loop is closed when the head comes back near its own body
    let j = -1;
    for (let i = 14; i < P.n; i++) { const dx = P.seg[i * 2] - P.x, dy = P.seg[i * 2 + 1] - P.y; if (dx * dx + dy * dy < (P.r * 2.6) ** 2) { j = i; break; } }
    if (j < 0) return;
    for (let k = this.picks.length - 1; k >= 0; k--) {
      const o = this.picks[k];
      if (o.kind !== "orb") continue;
      if (this.inside(o.x, o.y, P, j)) {
        this.picks.splice(k, 1);
        this.progress++;
        this.events.push({ t: "lasso", x: o.x, y: o.y });
        this.spawnPick("orb");
      }
    }
  }
  /** is a point inside the loop made by segments 0..j of this snake */
  private inside(x: number, y: number, s: Snake, j: number) {
    let c = false;
    for (let i = 0, k = j; i <= j; k = i++) {
      const xi = s.seg[i * 2], yi = s.seg[i * 2 + 1], xk = s.seg[k * 2], yk = s.seg[k * 2 + 1];
      if (yi > y !== yk > y && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) c = !c;
    }
    return c;
  }
  private wanderBabies(dt: number) { for (const b of this.babies) if (!b.following && !b.saved) this.wander(b, dt); }
  private wander(b: Baby, dt: number) {
    b.t += dt;
    b.ang += Math.sin(b.t * 1.3) * dt * 1.5;
    const nx = b.x + Math.cos(b.ang) * 34 * dt, ny = b.y + Math.sin(b.ang) * 34 * dt;
    if (Math.hypot(nx, ny) > this.R - 50) b.ang += Math.PI; else { b.x = nx; b.y = ny; }
  }
  /** the snakelings that follow the player, in order (the first one trails the tail) */
  train: Baby[] = [];
  private updateBabies(dt: number) {
    const P = this.player;
    // the train: each baby keeps 12 px behind the one in front, the first behind the tail
    for (let i = 0; i < this.train.length; i++) {
      const b = this.train[i];
      const lead = i === 0 ? { x: P.seg[(P.n - 1) * 2], y: P.seg[(P.n - 1) * 2 + 1] } : this.train[i - 1];
      const dx = lead.x - b.x, dy = lead.y - b.y, d = Math.hypot(dx, dy);
      if (d > 12) { b.x += (dx / d) * (d - 12); b.y += (dy / d) * (d - 12); b.ang = Math.atan2(dy, dx); }
      b.t += dt;
    }
    for (const b of this.babies) {
      if (b.saved || b.following) continue;
      this.wander(b, dt);
      if (P.alive && Math.hypot(P.x - b.x, P.y - b.y) < P.r + 14) { b.following = true; this.train.push(b); this.events.push({ t: "baby", x: b.x, y: b.y }); }
    }
    if (P.alive && this.train.length && Math.hypot(P.x - this.nest.x, P.y - this.nest.y) < 46) {
      const n = this.train.length;
      for (const b of this.train) { b.following = false; b.saved = true; b.x = this.nest.x + (this.rng.next() - 0.5) * 24; b.y = this.nest.y + (this.rng.next() - 0.5) * 14; }
      this.train = [];
      this.progress += n;
      this.events.push({ t: "deliver", n, x: this.nest.x, y: this.nest.y });
      const left = this.babies.filter((b) => !b.saved).length;
      for (let i = left; i < this.def.target - this.progress + 2; i++) this.spawnBaby();
    }
  }

  private updateHazards(dt: number) {
    const P = this.player;
    // lava pools
    for (const p of this.pools) {
      if (p.kind !== "lava") continue;
      for (const s of this.snakes) if (s.alive && !s.boss && s.ghost <= 0 && s.invuln <= 0 && Math.hypot(s.x - p.x, s.y - p.y) < p.r - 4) {
        if (s.shield > 0) { s.shield = 0; s.invuln = 1.2; s.want = Math.atan2(s.y - p.y, s.x - p.x); s.ang = s.want; }
        else this.kill(s, null, "lava");
      }
    }
    // spike traps: warn, up, down
    for (const sp of this.spikes) {
      if (spikeState(sp, this.t) !== 2) continue;
      for (const s of this.snakes) if (s.alive && !s.boss && s.invuln <= 0 && s.ghost <= 0 && Math.hypot(s.x - sp.x, s.y - sp.y) < 15 + s.r * 0.5) {
        if (s.shield > 0) { s.shield = 0; s.invuln = 1.2; } else this.kill(s, null, "spikes");
      }
    }
    // the storm
    if (this.storm.from && P.alive) {
      const out = Math.hypot(P.x, P.y) > this.storm.r;
      this.stormOut = out ? this.stormOut + dt : 0;
      if (this.stormOut > 3) this.kill(P, null, "storm");
      for (const s of this.snakes) if (!s.player && s.alive && !s.boss && Math.hypot(s.x, s.y) > this.storm.r + 60) this.kill(s, null, "storm");
    }
    // meteors
    if (this.mods.has("meteors") && P.alive) {
      this.meteorT -= dt;
      if (this.meteorT <= 0) {
        this.meteorT = 2.2 + this.rng.next() * (2.4 - this.def.d);
        const a = this.rng.next() * Math.PI * 2, d = 60 + this.rng.next() * 260;
        const x = P.x + Math.cos(P.ang) * 120 + Math.cos(a) * d, y = P.y + Math.sin(P.ang) * 120 + Math.sin(a) * d;
        if (Math.hypot(x, y) < this.R - 20) { this.meteors.push({ x, y, t: 1.4, r: 30 }); this.events.push({ t: "meteorWarn", x, y }); }
      }
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.t -= dt;
      if (m.t <= 0) {
        this.meteors.splice(i, 1);
        this.events.push({ t: "meteor", x: m.x, y: m.y });
        for (const s of this.snakes) if (s.alive && !s.boss && s.invuln <= 0 && Math.hypot(s.x - m.x, s.y - m.y) < m.r + s.r * 0.5) {
          if (s.shield > 0) { s.shield = 0; s.invuln = 1.2; } else this.kill(s, null, "meteor");
        }
        for (let k = 0; k < 4; k++) this.spawnFood(m.x + (this.rng.next() - 0.5) * 40, m.y + (this.rng.next() - 0.5) * 40, 1, 0);
      }
    }
  }

  private respawns(dt: number) {
    const d = this.def;
    for (let i = this.snakes.length - 1; i >= 0; i--) {
      const s = this.snakes[i];
      if (s.alive) continue;
      s.deadT += dt;
      if (s.player) continue;
      if (s.boss) continue;
      if (s.deadT > 2.5) {
        this.snakes.splice(i, 1);
        if (!s.minion) this.spawnRival(false);
      }
    }
    // the boss calls minions now and then
    const b = this.boss;
    if (b && b.alive && b.boss) {
      b.boss.minionT -= dt;
      if (b.boss.minionT <= 0) {
        b.boss.minionT = b.boss.tier === 2 ? 12 : 16;
        const alive = this.snakes.filter((s) => s.minion && s.alive).length;
        for (let k = alive; k < (b.boss.hp <= b.boss.max / 2 ? 3 : 2); k++) this.spawnRival(true, b);
      }
    }
    void d;
  }

  /** the player comes back (a heart lost) or the stage starts over (no hearts left) */
  respawnPlayer(): "respawn" | "restart" {
    const P = this.player;
    if (this.hearts <= 0) return "restart";
    const p = this.freeSpot(this.R * 0.6, 60);
    let x = p.x, y = p.y;
    for (let k = 0; k < 20; k++) { if (this.bodyNear(x, y, 140, P) < 0) break; const q = this.freeSpot(this.R * 0.6, 60); x = q.x; y = q.y; }
    if (this.storm.from) { const k = Math.min(1, (this.storm.r * 0.5) / Math.max(1, Math.hypot(x, y))); x *= k; y *= k; }
    const keep = this.def.goal === "grow" ? Math.max(START_LEN, Math.round(P.len * 0.55)) : Math.max(START_LEN, Math.round(P.len * 0.4));
    P.place(x, y, Math.atan2(-y, -x), keep);
    P.invuln = 2.6; P.kills = this.def.goal === "hunt" ? P.kills : 0;
    if (P.hero.perk === "shield" || P.hero.perk === "royal") P.shield = POWER_TIME.shield;
    this.stormOut = 0;
    this.events.push({ t: "respawn" });
    return "respawn";
  }
}

/** spike trap state at time t: 0 down, 1 warning, 2 up */
export function spikeState(sp: Spike, t: number): 0 | 1 | 2 {
  const c = (t + sp.phase) % 4.2;
  return c < 2.2 ? 0 : c < 3.0 ? 1 : 2;
}
