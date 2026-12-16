// Coilfeast — the simulation: snakes (you, rivals, teammates, the Glutton boss and its minions), food, golden dishes,
// pickups, the match rules of every stage kind, the closing zone, the golden plate and the table hazards. Plain data
// and fixed steps: the renderer and the session read it, nothing here draws (it also runs in node for the sweeps).
// Bodies are chains of segments that follow the head (a smooth slither); collisions use a grid rebuilt every step.
import { RIVAL_NAMES, SKINS, PLAYER_SKINS, type Skin } from "./skins";
import { FOOD_KINDS, WORLDS, type Mod } from "./worlds";
import { Rng, angDiff, clamp, hash } from "./rng";
import type { StageDef } from "./stages";
import { thinkBoss, thinkRival, type Brain } from "./ai";

export const MAXSEG = 420;
export const START_LEN = 12;
const CELL = 32;
/** up to this stage your snake bumps off the plate's rim instead of losing a heart */
const SOFT_RIM = 40;
export type PowerKind = "magnet" | "turbo" | "shield" | "ghost" | "double";
export const POWER_TIME: Record<PowerKind, number> = { magnet: 9, turbo: 5, shield: 12, ghost: 6, double: 10 };
export const POWER_COLORS: Record<PowerKind, string> = { magnet: "#ff5a6a", turbo: "#ff8a1a", shield: "#5ad8ff", ghost: "#c8b4ff", double: "#ffd84a" };

export interface BossState { tier: 1 | 2; hp: number; max: number; stun: number; dashT: number; dash: number; minionT: number; name: string; hurt: number }

export class Snake {
  id: number; skin: Skin; skinI: number; name: string; player: boolean;
  /** 0 = free for all, 1 = blue (your team), 2 = red */
  team = 0;
  alive = true; deadT = 0;
  x = 0; y = 0; ang = 0; want = 0; moveAng = 0;
  boosting = false; energy = 1; speedK = 1;
  seg = new Float32Array(MAXSEG * 2); n = 0; len = START_LEN; grow = 0;
  r = 5; spacing = 3;
  shield = 0; ghost = 0; magnet = 0; double = 0; turbo = 0; invuln = 0; sneeze = -2;
  eatT = 0; blinkT = 2; gulp = 0;
  kills = 0;
  /** seconds spent outside the royale zone (it shrinks you) */
  out = 0;
  brain: Brain | null = null;
  boss: BossState | null = null;
  minion = false;
  /** the renderer's smoothed body height / roll (not used by the sim) */
  bob = Math.random() * 6;
  constructor(id: number, skinI: number, name: string, player: boolean) {
    this.id = id; this.skinI = skinI; this.skin = SKINS[skinI]; this.name = name; this.player = player;
  }
  place(x: number, y: number, ang: number, len: number) {
    this.x = x; this.y = y; this.ang = this.want = this.moveAng = ang; this.len = len; this.grow = 0;
    this.radius();
    this.n = Math.min(MAXSEG, Math.max(3, Math.round(len)));
    const dx = -Math.cos(ang) * this.spacing, dy = -Math.sin(ang) * this.spacing;
    for (let i = 0; i < this.n; i++) { this.seg[i * 2] = x + dx * i; this.seg[i * 2 + 1] = y + dy * i; }
    this.alive = true; this.deadT = 0; this.boosting = false; this.energy = 1; this.out = 0;
  }
  radius() {
    if (this.boss) { this.r = this.boss.tier === 2 ? 17 : 14; this.spacing = this.r * 0.52; return; }
    this.r = 5 + Math.min(9, Math.sqrt(Math.max(0, this.len - 10)) * 0.55) + (this.len > MAXSEG ? Math.min(4, (this.len - MAXSEG) / 250) : 0);
    this.spacing = this.r * 0.56;
  }
  get size() { return Math.round(this.len); }
}

/** food: kind 0 a bite of the world's food, 1 a golden dish, 2 leftovers of a snake (glowing orbs in its colours) */
export interface Food { x: number; y: number; v: number; kind: 0 | 1 | 2; m: number; col: string; t: number; vx: number; vy: number; spin: number }
export interface Pick { kind: "coin" | "power" | "heart"; x: number; y: number; power?: PowerKind; t: number }
/** table hazards on the floor: syrup (slow), pads (speed), grills (burn when hot), pepper clouds (sneeze) */
export interface Pool { x: number; y: number; r: number; kind: "syrup" | "pad" | "grill" | "pepper"; ang: number; phase: number }
export interface Stab { x: number; y: number; t: number; r: number }

export type WorldEvent =
  | { t: "eat"; x: number; y: number; big: boolean; player: boolean; golden: boolean }
  | { t: "pickup"; kind: Pick["kind"]; x: number; y: number; power?: PowerKind }
  | { t: "kill"; x: number; y: number; victim: Snake; by: Snake | null; player: boolean; cause: string }
  | { t: "dead"; x: number; y: number; cause: string }
  | { t: "respawn" }
  | { t: "bossHit"; x: number; y: number; hp: number } | { t: "bossDown"; x: number; y: number }
  | { t: "stabWarn"; x: number; y: number } | { t: "stab"; x: number; y: number }
  | { t: "zone"; phase: number } | { t: "plateMove" } | { t: "sneeze"; x: number; y: number } | { t: "pad"; x: number; y: number }
  | { t: "timeup"; won: boolean } | { t: "out"; left: number }
  | { t: "goal" } | { t: "near"; dist: number } | { t: "bump"; x: number; y: number };

export interface WorldOpts { salt?: number; assist?: number; hearts?: number }

export class World {
  def: StageDef; rng: Rng;
  R: number;
  snakes: Snake[] = [];
  player: Snake;
  boss: Snake | null = null;
  food: Food[] = [];
  picks: Pick[] = [];
  pools: Pool[] = [];
  stabs: Stab[] = [];
  mods: Set<Mod>;
  t = 0;
  progress = 0;
  /** the stage's goal number (the assist can ease the places to finish in) */
  target: number;
  done = false;
  failed = false;
  hearts = 3; maxHearts = 5;
  events: WorldEvent[] = [];
  coinsGot = 0;
  /** the match clock (arena, team) */
  clock = 0;
  /** the royale zone */
  zone = { r: 0, from: 0, to: 0, phase: 0, t: 0, on: false };
  /** king of the plate */
  plate = { x: 0, y: 0, r: 78, t: 0, contested: false, inside: false };
  /** team clash totals */
  teamLen = [0, 0, 0];
  /** your place on the leaderboard (1 = top) */
  rank = 1;
  ranked: Snake[] = [];
  wind = { x: 0, y: 0, a: 0 };
  /** autopilot: your snake drives itself (title screen, preview clips, sweeps) */
  auto = false;
  /** how well the autopilot plays (sweeps) */
  autoSkill = 0.95;
  /** preview clips only: you can't crash (rivals still crash into you) */
  immortal = false;
  assist: number;
  private nextId = 1;
  private powerT = 5;
  private stabT = 4;
  private rankT = 0;
  private heartT = 30;
  private rimT = 0;
  /** false while the intro and the 3-2-1 play: rivals drift, but no clock, zone, crash or bite counts yet */
  live = true;
  /** until this time your snake slides off the rim on any stage (the first seconds after GO) */
  private graceT = 6;
  private names: string[];
  // collision grid
  private gw: number; private g0: number;
  private gHead: Int32Array; private gNext: Int32Array; private gSnake: Int16Array; private gSeg: Int16Array;
  private fHead: Int32Array; private fNext: Int32Array;
  private foodsA: number[]; private foodsB: number[];

  constructor(def: StageDef, skinI: number, o: WorldOpts = {}) {
    this.def = def;
    this.rng = new Rng(hash(def.n, 0x5eed, o.salt ?? 0));
    this.assist = o.assist ?? 0;
    this.R = def.arena;
    this.mods = new Set(def.mods);
    this.target = def.target;
    if ((def.kind === "arena" || def.kind === "royale") && this.assist >= 0.6) this.target = Math.min(5, def.target + (this.assist >= 1.2 ? 2 : 1));
    // after many tries in a row the goal itself eases a little too
    if (this.assist >= 1.2) {
      if (def.kind === "takedown") this.target = Math.max(2, def.target - 1);
      if (def.kind === "feast") this.target = Math.max(3, def.target - 1);
      if (def.kind === "plate" || def.kind === "grow") this.target = Math.round(def.target * 0.85);
    }
    this.g0 = -this.R - 160;
    this.gw = Math.ceil((this.R * 2 + 320) / CELL);
    const cells = this.gw * this.gw;
    this.gHead = new Int32Array(cells); this.fHead = new Int32Array(cells);
    const cap = 44 * MAXSEG;
    this.gNext = new Int32Array(cap); this.gSnake = new Int16Array(cap); this.gSeg = new Int16Array(cap);
    this.fNext = new Int32Array(2400);
    this.hearts = clamp(o.hearts ?? 3, 1, this.maxHearts);
    this.names = this.rng.shuffle([...RIVAL_NAMES]);
    const W1 = WORLDS[def.world], W2 = WORLDS[def.world2];
    this.foodsA = W1.foods.map((f) => FOOD_KINDS.indexOf(f));
    this.foodsB = W2.foods.map((f) => FOOD_KINDS.indexOf(f));
    this.player = new Snake(this.nextId++, skinI, "You", true);
    this.snakes.push(this.player);
    this.setup();
  }

  // ---------------------------------------------------------------- building the stage
  private setup() {
    const r = this.rng, R = this.R, d = this.def;
    const team = d.kind === "team";
    if (team) this.player.team = 1;
    this.player.place(0, R * (team ? 0.45 : 0.25), -Math.PI / 2, START_LEN + (team ? 6 : 0));
    this.player.invuln = 4;
    // hazards first (food and rivals keep off the bad ones)
    const k = d.d;
    if (this.mods.has("syrup")) for (let i = 0; i < 3 + Math.round(k * 5); i++) this.addPool("syrup", 44 + r.next() * 50);
    if (this.mods.has("pads")) for (let i = 0; i < 6 + Math.round(k * 6); i++) this.addPool("pad", 24);
    if (this.mods.has("grill")) for (let i = 0; i < 3 + Math.round(k * 6); i++) this.addPool("grill", 30 + r.next() * 22);
    if (this.mods.has("pepper")) for (let i = 0; i < 3 + Math.round(k * 4); i++) this.addPool("pepper", 40 + r.next() * 26);
    if (this.mods.has("breeze")) this.wind.a = r.next() * Math.PI * 2;
    if (d.kind === "royale") this.zone = { r: R, from: R, to: R, phase: 0, t: 0, on: true };
    if (d.kind === "plate") this.movePlate(true);
    if (d.limit) this.clock = d.limit;
    const want = this.foodTarget();
    for (let i = 0; i < want; i++) this.spawnFood();
    // rivals (and teammates)
    const n = Math.max(1, d.rivals - Math.round(this.assist * 2));
    for (let i = 0; i < n; i++) {
      const s = this.spawnRival(false);
      if (team) {
        s.team = i < d.team - 1 ? 1 : 2;
        const p = this.teamSpot(s.team);
        s.place(p.x, p.y, s.team === 1 ? -Math.PI / 2 : Math.PI / 2, s.len);
      }
    }
    if (d.boss) this.spawnBoss();
    if (d.kind === "feast") for (let i = 0; i < 3; i++) this.spawnGolden();
    // a few coin trails in every stage
    for (let i = 0; i < 3; i++) this.coinTrail();
    this.rankUpdate();
  }
  private teamSpot(team: number) {
    for (let k = 0; k < 30; k++) {
      const p = this.freeSpot(this.R * 0.85, 30, 220);
      if ((team === 1 ? p.y > this.R * 0.1 : p.y < -this.R * 0.1)) return p;
    }
    return { x: (this.rng.next() - 0.5) * this.R, y: team === 1 ? this.R * 0.5 : -this.R * 0.5 };
  }
  private foodTarget() { return Math.round(Math.min(720, (Math.PI * this.R * this.R) / 5000)); }
  freeSpot(maxR: number, clear: number, avoidPlayer = 0): { x: number; y: number } {
    for (let k = 0; k < 40; k++) {
      const a = this.rng.next() * Math.PI * 2, rr = Math.sqrt(this.rng.next()) * maxR;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (this.pools.some((p) => p.kind === "grill" && Math.hypot(p.x - x, p.y - y) < p.r + clear)) continue;
      if (avoidPlayer && this.player && this.player.alive && Math.hypot(this.player.x - x, this.player.y - y) < avoidPlayer) continue;
      if (this.zone.on && Math.hypot(x, y) > this.zone.r - 30) continue;
      return { x, y };
    }
    return { x: 0, y: 0 };
  }
  private addPool(kind: Pool["kind"], r: number) {
    const p = this.freeSpot(this.R * 0.82, r + 30);
    if (Math.hypot(p.x - this.player.x, p.y - this.player.y) < r + 130) return; // never on the start
    if (this.pools.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r + r + 20)) return;
    this.pools.push({ x: p.x, y: p.y, r, kind, ang: this.rng.next() * Math.PI * 2, phase: this.rng.next() * 6 });
  }
  /** a bite of food: one of the world's foods (remix stages mix both worlds' foods) */
  spawnFood(x?: number, y?: number, v = 1, kind: Food["kind"] = 0, col = "#ffffff") {
    if (this.food.length >= 2000) return;
    let px = x, py = y;
    if (px === undefined || py === undefined) { const p = this.freeSpot(this.R - 24, 6); px = p.x; py = p.y; }
    const list = this.def.remix && this.rng.chance(0.5) ? this.foodsB : this.foodsA;
    const m = kind === 2 ? 0 : list[this.rng.int(0, list.length - 1)];
    const big = kind === 0 && this.rng.chance(0.08);
    this.food.push({ x: px, y: py, v: big ? 2 : v, kind, m, col, t: 0, vx: 0, vy: 0, spin: this.rng.next() * 6.28 });
  }
  private spawnGolden() {
    const p = this.freeSpot(this.R * 0.85, 40, 200);
    this.food.push({ x: p.x, y: p.y, v: 7, kind: 1, m: FOOD_KINDS.indexOf(WORLDS[this.def.world].golden), col: "#ffd84a", t: 0, vx: 0, vy: 0, spin: 0 });
  }
  spawnPick(kind: Pick["kind"], power?: PowerKind, at?: { x: number; y: number }) {
    const p = at ?? this.freeSpot(this.R - 40, 20);
    this.picks.push({ kind, x: p.x, y: p.y, power, t: 0 });
  }
  private coinTrail(count?: number) {
    const p = this.freeSpot(this.R - 120, 40), a = this.rng.next() * Math.PI * 2, bend = (this.rng.next() - 0.5) * 0.12;
    const k = count ?? 8 + this.rng.int(0, 6);
    let x = p.x, y = p.y, ang = a;
    for (let i = 0; i < k; i++) {
      if (Math.hypot(x, y) > this.R - 30) break;
      this.picks.push({ kind: "coin", x, y, t: i * 0.07 });
      x += Math.cos(ang) * 22; y += Math.sin(ang) * 22; ang += bend;
    }
  }
  private movePlate(first = false) {
    const p = first ? { x: (this.rng.next() - 0.5) * this.R * 0.3, y: -this.R * 0.2 } : this.freeSpot(this.R * 0.6, 90, 0);
    this.plate.x = p.x; this.plate.y = p.y; this.plate.t = 22 - this.def.d * 6;
    this.plate.r = 96 - this.def.d * 16;
  }
  private rivalSkin(): number {
    let si = this.rng.int(0, PLAYER_SKINS - 2); if (si >= this.player.skinI) si++;
    return si;
  }
  spawnRival(minion: boolean, near?: Snake, team = 0): Snake {
    const s = new Snake(this.nextId++, this.rivalSkin(), this.names[(this.nextId * 7) % this.names.length], false);
    s.team = team;
    const p = near ? { x: near.x + (this.rng.next() - 0.5) * 120, y: near.y + (this.rng.next() - 0.5) * 120 } : team ? this.teamSpot(team) : this.freeSpot(this.R - 120, 50, 380);
    const d = this.def;
    const big = d.kind === "royale" ? 0.6 : 1;
    const len = minion ? 12 + this.rng.int(0, 6) : Math.round(12 + this.rng.next() * (18 + 80 * d.d * big) * (1 - this.assist * 0.3));
    s.place(p.x, p.y, this.rng.next() * Math.PI * 2, len);
    // your teammates are a little sharper than the red team (they have no you)
    const skill = clamp(d.skill - this.assist * 0.25 + (this.rng.next() - 0.5) * 0.24 + (team === 1 ? 0.12 : team === 2 ? -0.05 : 0), 0.04, 1);
    s.brain = { t: this.rng.next() * 0.3, aim: s.ang, mode: "food", tx: 0, ty: 0, skill, wobble: this.rng.next() * 6 };
    s.minion = minion;
    s.invuln = 1;
    this.snakes.push(s);
    return s;
  }
  private spawnBoss() {
    const b = this.def.boss!;
    const s = new Snake(this.nextId++, b.skin, b.name, false);
    const hp = Math.max(2, b.hp - (this.assist >= 1.2 ? 1 : 0));
    s.boss = { tier: b.tier, hp, max: hp, stun: 0, dashT: 5, dash: 0, minionT: 14, name: b.name, hurt: 0 };
    const len = b.tier === 2 ? 150 : 100;
    s.place(0, -this.R * 0.45, Math.PI / 2, len);
    s.brain = { t: 0, aim: s.ang, mode: "hunt", tx: 0, ty: 0, skill: clamp(0.55 + this.def.d * 0.4 - this.assist * 0.2, 0.3, 1), wobble: 0 };
    s.invuln = 2;
    this.boss = s;
    this.snakes.push(s);
  }

  // ---------------------------------------------------------------- the step
  step(dt: number, input: { ang: number | null; boost: boolean }) {
    this.t += dt; this.rimT -= dt;
    const P = this.player;
    if (P.alive && !this.auto) {
      if (input.ang !== null) P.want = input.ang;
      P.boosting = input.boost;
    }
    if (!this.live) {
      this.buildGrid();
      for (const s of this.snakes) {
        if (!s.alive || s.player) continue;
        if (s.boss) thinkBoss(this, s, dt); else if (s.brain) thinkRival(this, s, dt);
        this.move(s, dt);
      }
      return;
    }
    if (this.mods.has("breeze")) { this.wind.a += dt * 0.06; const k = 20; this.wind.x = Math.cos(this.wind.a) * k; this.wind.y = Math.sin(this.wind.a) * k; }
    this.updateZone(dt);
    this.buildGrid();
    for (const s of this.snakes) {
      if (!s.alive) continue;
      if (s.player) { if (this.auto) thinkRival(this, s, dt, true); }
      else if (s.boss) thinkBoss(this, s, dt);
      else if (s.brain) thinkRival(this, s, dt);
      this.move(s, dt);
    }
    this.collide();
    this.eat(dt);
    this.updatePicks(dt);
    this.updateHazards(dt);
    this.respawns(dt);
    this.rankT -= dt;
    if (this.rankT <= 0) { this.rankT = 0.2; this.rankUpdate(); }
    this.updateGoal(dt);
    // keep the table fed
    const want = this.foodTarget() * (this.zone.on ? clamp(this.zone.r / this.R, 0.3, 1) : 1);
    let small = 0; for (const f of this.food) if (f.kind === 0) small++;
    for (let i = small; i < want && i < small + 6; i++) this.spawnFood();
    // power-ups now and then, a heart once in a while
    this.powerT -= dt;
    if (this.powerT <= 0) {
      this.powerT = 7 + this.rng.next() * 6;
      if (this.picks.filter((p) => p.kind === "power").length < 3) {
        const kinds: PowerKind[] = ["magnet", "turbo", "shield", "ghost", "double"];
        this.spawnPick("power", this.rng.pick(kinds));
      }
    }
    this.heartT -= dt;
    if (this.heartT <= 0) {
      this.heartT = 34 + this.rng.next() * 20;
      if (this.hearts < 3 && !this.picks.some((p) => p.kind === "heart")) this.spawnPick("heart", undefined, this.freeSpot(this.R * 0.7, 40, 160));
    }
  }

  private updateZone(dt: number) {
    const z = this.zone;
    if (!z.on) return;
    // phases: wait, shrink, wait, shrink … to a tiny final circle; a tougher stage closes faster
    const fast = 1.25 - this.def.d * 0.5 + this.assist * 0.3;
    const plan = [0.7, 0.48, 0.3, 0.18, 0.1];
    z.t += dt;
    const hold = (z.phase === 0 ? 12 : 9) * fast, shrink = 13 * fast;
    if (z.phase < plan.length) {
      if (z.t > hold) {
        const k = clamp((z.t - hold) / shrink, 0, 1);
        if (k === 0 || z.from === z.to) { z.from = z.r; z.to = Math.max(90, this.R * plan[z.phase]); this.events.push({ t: "zone", phase: z.phase + 1 }); }
        z.r = z.from + (z.to - z.from) * k;
        if (k >= 1) { z.phase++; z.t = 0; z.from = z.r; z.to = z.r; }
      }
    }
  }

  private move(s: Snake, dt: number) {
    let turn = 3.9 / (1 + s.r / 22) * (s.boss ? 0.85 : s.player ? 1.3 : 1);
    if (s.boss && s.boss.stun > 0) turn *= 0.3;
    if (s.sneeze > 0) { s.sneeze -= dt; s.want += Math.sin(this.t * 31 + s.id) * 0.25; }
    const d = angDiff(s.ang, s.want);
    s.ang += clamp(d, -turn * dt, turn * dt);
    if (this.mods.has("butter")) s.moveAng += angDiff(s.moveAng, s.ang) * Math.min(1, dt * 2.4);
    else s.moveAng = s.ang;
    let v = 108 + s.r * 0.6;
    if (s.boss) v = 104 + (s.boss.tier === 2 ? 8 : 0) + this.def.d * 18;
    if (s.minion) v = 118;
    const free = s.turbo > 0;
    if ((s.boosting || free) && (s.energy > 0.02 || free)) {
      v *= 1.85;
      if (!free) {
        s.energy -= dt / 2.3;
        // boosting burns a little length (dropped as crumbs behind you), once you're big enough
        if (s.len > 30 && !s.boss) { s.len -= dt * 2.2; if (this.rng.chance(dt * 6)) { const i = Math.max(0, s.n - 1); this.spawnFood(s.seg[i * 2], s.seg[i * 2 + 1], 1, 2, s.skin.cols[0]); } }
      }
    } else {
      s.boosting = false;
      s.energy = Math.min(1, s.energy + dt / 4.2);
    }
    if (s.boss?.dash) v *= 2.1;
    if (s.boss && s.boss.stun > 0) v *= 0.35;
    if (s.sneeze > 0) v *= 1.25;
    for (const p of this.pools) {
      if (p.kind === "grill") continue;
      if (Math.abs(s.x - p.x) > p.r || Math.abs(s.y - p.y) > p.r || Math.hypot(s.x - p.x, s.y - p.y) > p.r) continue;
      if (p.kind === "syrup") v *= 0.55;
      else if (p.kind === "pad") { v *= 1.8; s.energy = Math.min(1, s.energy + dt * 0.8); if (s.player && this.rng.chance(dt * 4)) this.events.push({ t: "pad", x: p.x, y: p.y }); }
      else if (p.kind === "pepper" && s.sneeze <= -1.2) { s.sneeze = 0.7; if (s.player) this.events.push({ t: "sneeze", x: s.x, y: s.y }); }
    }
    if (s.sneeze < 0 && s.sneeze > -2) s.sneeze -= dt;
    v *= s.speedK;
    let vx = Math.cos(s.moveAng) * v, vy = Math.sin(s.moveAng) * v;
    if (this.mods.has("breeze")) { vx += this.wind.x; vy += this.wind.y; }
    s.x += vx * dt; s.y += vy * dt;
    s.shield = Math.max(0, s.shield - dt); s.ghost = Math.max(0, s.ghost - dt); s.magnet = Math.max(0, s.magnet - dt);
    s.double = Math.max(0, s.double - dt); s.turbo = Math.max(0, s.turbo - dt); s.invuln = Math.max(0, s.invuln - dt);
    s.eatT = Math.max(0, s.eatT - dt); s.blinkT -= dt; if (s.blinkT < -0.14) s.blinkT = 1.6 + this.rng.next() * 3;
    if (s.gulp > 0) { s.gulp += dt * 30; if (s.gulp > s.n) s.gulp = 0; }
    if (s.boss) {
      const b = s.boss;
      b.stun = Math.max(0, b.stun - dt); b.hurt = Math.max(0, b.hurt - dt);
      if (b.dash > 0) { b.dash -= dt; if (b.dash <= 0) b.dash = 0; }
    }
    if (s.grow > 0) { const g = Math.min(s.grow, dt * 9); s.grow -= g; s.len += g; s.radius(); }
    else if (s.boosting) s.radius();
    const want = Math.min(MAXSEG, Math.max(3, Math.round(s.len)));
    while (s.n < want) { s.seg[s.n * 2] = s.seg[(s.n - 1) * 2]; s.seg[s.n * 2 + 1] = s.seg[(s.n - 1) * 2 + 1]; s.n++; }
    while (s.n > want) s.n--;
    const seg = s.seg, sp = s.spacing;
    seg[0] = s.x; seg[1] = s.y;
    for (let i = 1; i < s.n; i++) {
      const ax = seg[(i - 1) * 2], ay = seg[(i - 1) * 2 + 1];
      const bx = seg[i * 2], by = seg[i * 2 + 1];
      const dx = bx - ax, dy = by - ay, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd > sp) { const k = sp / dd; seg[i * 2] = ax + dx * k; seg[i * 2 + 1] = ay + dy * k; }
    }
  }

  private buildGrid() {
    this.gHead.fill(-1);
    let k = 0;
    for (let si = 0; si < this.snakes.length; si++) {
      const s = this.snakes[si];
      if (!s.alive) continue;
      for (let i = 0; i < s.n; i++) {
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
  /** teammates pass through each other */
  friends(a: Snake, b: Snake) { return a.team !== 0 && a.team === b.team; }
  /** the distance to the nearest body of another (non-friendly) snake near a point; -1 if none within r */
  bodyNear(x: number, y: number, r: number, self: Snake, skipPlayer = false): number {
    let best = r;
    const c0x = Math.floor((x - r - this.g0) / CELL), c1x = Math.floor((x + r - this.g0) / CELL);
    const c0y = Math.floor((y - r - this.g0) / CELL), c1y = Math.floor((y + r - this.g0) / CELL);
    for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y); cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x); cx++) {
      for (let k = this.gHead[cy * this.gw + cx]; k >= 0; k = this.gNext[k]) {
        const s = this.snakes[this.gSnake[k]];
        if (s === self || this.friends(s, self) || (skipPlayer && s.player)) continue;
        const i = this.gSeg[k], dx = s.seg[i * 2] - x, dy = s.seg[i * 2 + 1] - y, d = Math.sqrt(dx * dx + dy * dy) - s.r;
        if (d < best) best = d;
      }
    }
    return best < r ? best : -1;
  }
  /** the best food near a point (value / distance), -1 if none within r */
  foodNear(x: number, y: number, r: number): number {
    let best = -1, bv = 0;
    const c0x = Math.floor((x - r - this.g0) / CELL), c1x = Math.floor((x + r - this.g0) / CELL);
    const c0y = Math.floor((y - r - this.g0) / CELL), c1y = Math.floor((y + r - this.g0) / CELL);
    for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y); cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x); cx++) {
      for (let i = this.fHead[cy * this.gw + cx]; i >= 0; i = this.fNext[i]) {
        const f = this.food[i]; if (!f || f.v <= 0) continue;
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
      // the plate's rim
      const dc = Math.hypot(a.x, a.y);
      if (dc > this.R - a.r * 0.6) {
        if (a.boss) { a.x *= (this.R - a.r) / dc; a.y *= (this.R - a.r) / dc; a.want = Math.atan2(-a.y, -a.x); a.ang = a.want; }
        else if (a.player && (this.def.n <= SOFT_RIM || this.t < this.graceT || this.assist >= 1)) {
          // a soft rim: early on (and in the first seconds of any stage) your snake bumps off and slides along it
          const k = (this.R - a.r * 0.6 - 1) / dc;
          a.x *= k; a.y *= k;
          const th = Math.atan2(a.y, a.x), side = Math.sin(a.ang - th) >= 0 ? 1 : -1;
          a.ang = th + side * (Math.PI / 2 + 0.35);
          if (this.rimT <= 0) { this.events.push({ t: "bump", x: a.x, y: a.y }); this.rimT = 0.5; }
        }
        else { this.kill(a, null, "rim"); continue; }
      }
      if (a.player && dc > this.R - 90) this.events.push({ t: "near", dist: this.R - dc });
      if (a.ghost > 0 || a.invuln > 0) continue;
      // your snake's head has a forgiving hitbox; a rival's head is easier to catch on your body
      const hr = a.r * (a.player ? 0.7 : 0.92);
      const c0x = Math.floor((a.x - hr - 20 - this.g0) / CELL), c1x = Math.floor((a.x + hr + 20 - this.g0) / CELL);
      const c0y = Math.floor((a.y - hr - 20 - this.g0) / CELL), c1y = Math.floor((a.y + hr + 20 - this.g0) / CELL);
      let hit: Snake | null = null, hitSeg = 0;
      for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y) && !hit; cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x) && !hit; cx++) {
        for (let k = this.gHead[cy * this.gw + cx]; k >= 0; k = this.gNext[k]) {
          const b = this.snakes[this.gSnake[k]];
          if (b === a || !b.alive || this.friends(a, b)) continue;
          if (b.ghost > 0) continue;
          const i = this.gSeg[k], dx = b.seg[i * 2] - a.x, dy = b.seg[i * 2 + 1] - a.y;
          const rr = hr + b.r * (a.player ? 0.7 : b.player ? 1 : 0.86);
          if (dx * dx + dy * dy < rr * rr) { hit = b; hitSeg = i; break; }
        }
      }
      if (!hit) continue;
      const headOn = hitSeg < 3;
      if (a.boss) {
        if (hit.player && a.boss.stun <= 0) this.hurtBoss(a, hit);
        else if (!hit.player && !hit.boss && !hit.minion) this.kill(hit, a, "boss");
        continue;
      }
      if (hit.boss && headOn && !a.player) continue;
      if (a.shield > 0) { a.shield = 0; a.invuln = 1.2; a.want = a.ang + Math.PI * 0.85; a.ang = a.want; continue; }
      if (headOn && !hit.boss) {
        // head to head: the smaller snake loses (both when they're the same size)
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
    for (let i = 0; i < 8; i++) this.spawnFood(b.x + (this.rng.next() - 0.5) * 70, b.y + (this.rng.next() - 0.5) * 70, 2, 2, b.skin.cols[i % b.skin.cols.length]);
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
    // the body bursts into glowing leftovers in its colours
    const step = s.n > 120 ? 3 : 2, v = Math.max(1, (s.len * 0.55) / Math.max(1, s.n / step));
    const cols = s.skin.cols;
    for (let i = 0; i < s.n; i += step) {
      const x = s.seg[i * 2] + (this.rng.next() - 0.5) * s.r, y = s.seg[i * 2 + 1] + (this.rng.next() - 0.5) * s.r;
      if (Math.hypot(x, y) < this.R - 12) this.spawnFood(x, y, Math.min(4, v), 2, cols[Math.floor(i / 4) % cols.length]);
    }
    if (s.player) {
      this.hearts--;
      this.events.push({ t: "dead", x: s.x, y: s.y, cause });
    } else {
      // the head that hit your body is your takedown (and so is anything it hit head-first into you)
      const credit = by?.player ?? false;
      if (credit) this.player.kills++;
      this.events.push({ t: "kill", x: s.x, y: s.y, victim: s, by, player: credit, cause });
      if (this.zone.on && !s.minion && !s.boss) this.events.push({ t: "out", left: this.aliveRivals() });
    }
  }
  aliveRivals() { let n = 0; for (const s of this.snakes) if (!s.player && s.alive && !s.minion && !s.boss) n++; return n; }

  private eat(dt: number) {
    const fl = this.food;
    for (const s of this.snakes) {
      if (!s.alive) continue;
      const mag = s.magnet > 0 ? 120 : 22;
      const reach = s.r + mag;
      const c0x = Math.floor((s.x - reach - this.g0) / CELL), c1x = Math.floor((s.x + reach - this.g0) / CELL);
      const c0y = Math.floor((s.y - reach - this.g0) / CELL), c1y = Math.floor((s.y + reach - this.g0) / CELL);
      for (let cy = Math.max(0, c0y); cy <= Math.min(this.gw - 1, c1y); cy++) for (let cx = Math.max(0, c0x); cx <= Math.min(this.gw - 1, c1x); cx++) {
        for (let i = this.fHead[cy * this.gw + cx]; i >= 0; i = this.fNext[i]) {
          const f = fl[i]; if (!f || f.v <= 0) continue;
          const dx = s.x - f.x, dy = s.y - f.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < s.r + (f.kind === 1 ? 12 : 5)) {
            const mul = s.double > 0 ? 2 : 1;
            s.grow += f.v * 0.9 * mul;
            s.eatT = 0.22; if (f.v >= 2) s.gulp = 0.01;
            if (f.kind === 1) {
              if (s.player && this.def.kind === "feast") this.progress++;
              if (this.def.kind === "feast") this.spawnGolden();
            }
            if (s.player || Math.hypot(s.x - this.player.x, s.y - this.player.y) < 420) this.events.push({ t: "eat", x: f.x, y: f.y, big: f.v >= 2, player: s.player, golden: f.kind === 1 });
            f.v = 0;
          } else if (d < reach && f.kind !== 1) {
            const k = Math.min(1, (dt * 260) / Math.max(1, d)) * (s.magnet > 0 || s.player ? 1 : 0.6);
            f.x += dx * k; f.y += dy * k;
          }
        }
      }
    }
    let w = 0;
    for (let i = 0; i < fl.length; i++) {
      const f = fl[i];
      if (f.v <= 0) continue;
      f.t += dt;
      if (f.vx || f.vy) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.9; f.vy *= 0.9; if (Math.abs(f.vx) + Math.abs(f.vy) < 2) { f.vx = 0; f.vy = 0; } }
      // leftovers fade after a while (so the table doesn't fill up)
      if (f.kind === 2 && f.t > 40) continue;
      fl[w++] = f;
    }
    fl.length = w;
  }

  private updatePicks(dt: number) {
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const p = this.picks[i];
      p.t += dt;
      for (const s of this.snakes) {
        if (!s.alive) continue;
        const reach = s.r + (p.kind === "power" ? 13 : 10);
        const dx = s.x - p.x, dy = s.y - p.y;
        if (s.player && s.magnet > 0 && p.kind === "coin") { const d = Math.hypot(dx, dy); if (d < reach + 70) { p.x += (dx / Math.max(1, d)) * dt * 240; p.y += (dy / Math.max(1, d)) * dt * 240; } }
        if (dx * dx + dy * dy > reach * reach) continue;
        if (!s.player && p.kind !== "power") continue;
        this.picks.splice(i, 1);
        if (s.player) {
          this.events.push({ t: "pickup", kind: p.kind, x: p.x, y: p.y, power: p.power });
          if (p.kind === "coin") this.coinsGot++;
          if (p.kind === "heart") this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        }
        if (p.kind === "power" && p.power) this.givePower(s, p.power);
        break;
      }
    }
    if (this.picks.filter((p) => p.kind === "coin").length < 10) this.coinTrail();
  }
  givePower(s: Snake, k: PowerKind) {
    switch (k) {
      case "magnet": s.magnet = POWER_TIME.magnet; break;
      case "turbo": s.turbo = POWER_TIME.turbo; s.energy = 1; break;
      case "shield": s.shield = POWER_TIME.shield; break;
      case "ghost": s.ghost = POWER_TIME.ghost; break;
      case "double": s.double = POWER_TIME.double; break;
    }
  }

  rankUpdate() {
    const list = this.snakes.filter((s) => (s.alive || s.player) && !s.minion && !s.boss);
    list.sort((a, b) => (b.alive ? b.len : -1) - (a.alive ? a.len : -1));
    this.ranked = list;
    this.rank = Math.max(1, list.indexOf(this.player) + 1);
    if (this.def.kind === "team") {
      this.teamLen = [0, 0, 0];
      for (const s of this.snakes) if (s.alive && s.team) this.teamLen[s.team] += s.len;
    }
  }

  private updateGoal(dt: number) {
    const d = this.def, P = this.player;
    if (this.done || this.failed) return;
    switch (d.kind) {
      case "grow": this.progress = Math.max(this.progress, Math.floor(P.alive ? P.len : 0)); break;
      case "takedown": this.progress = P.kills; break;
      case "arena": {
        this.clock -= dt;
        this.progress = this.rank;
        if (this.clock <= 0) { this.clock = 0; const won = P.alive && this.rank <= this.target; this.events.push({ t: "timeup", won }); if (won) this.finish(); else this.failed = true; }
        return;
      }
      case "team": {
        this.clock -= dt;
        if (this.clock <= 0) { this.clock = 0; const won = this.teamLen[1] > this.teamLen[2]; this.events.push({ t: "timeup", won }); if (won) this.finish(); else this.failed = true; }
        return;
      }
      case "royale": {
        const left = this.aliveRivals();
        this.progress = left + (P.alive ? 1 : 0);
        if (P.alive && left + 1 <= this.target) this.finish();
        return;
      }
      case "plate": {
        const pl = this.plate;
        pl.t -= dt;
        if (pl.t <= 0) { this.movePlate(); this.events.push({ t: "plateMove" }); }
        pl.inside = P.alive && Math.hypot(P.x - pl.x, P.y - pl.y) < pl.r;
        pl.contested = this.snakes.some((s) => !s.player && s.alive && Math.hypot(s.x - pl.x, s.y - pl.y) < pl.r);
        // a rival on the plate slows your claim (early on) and stops it (later)
        if (pl.inside) this.progress += dt * (pl.contested ? clamp(0.6 - this.def.d * 1.2 + this.assist * 0.3, 0, 0.8) : 1);
        break;
      }
      case "boss": if (this.boss && !this.boss.alive) this.progress = 1; break;
      case "feast": break;
    }
    if (this.progress >= this.target) this.finish();
  }
  private finish() { if (this.done) return; this.done = true; this.events.push({ t: "goal" }); }

  private updateHazards(dt: number) {
    // grills: cool, glowing (a warning), then hot — a snake's head on a hot grill is cooked
    for (const p of this.pools) {
      if (p.kind !== "grill" || grillState(p, this.t) !== 2) continue;
      for (const s of this.snakes) if (s.alive && !s.boss && s.ghost <= 0 && s.invuln <= 0 && Math.hypot(s.x - p.x, s.y - p.y) < p.r - 4) {
        if (s.shield > 0) { s.shield = 0; s.invuln = 1.2; s.want = Math.atan2(s.y - p.y, s.x - p.x); s.ang = s.want; }
        else this.kill(s, null, "grill");
      }
    }
    // giant forks stab down where a red ring warns first
    if (this.mods.has("forks")) {
      const P = this.player;
      this.stabT -= dt;
      if (this.stabT <= 0) {
        this.stabT = 2.4 + this.rng.next() * (2.6 - this.def.d * 1.2);
        const a = this.rng.next() * Math.PI * 2, dd = 60 + this.rng.next() * 260;
        const cx = P.alive ? P.x + Math.cos(P.ang) * 120 : 0, cy = P.alive ? P.y + Math.sin(P.ang) * 120 : 0;
        const x = cx + Math.cos(a) * dd, y = cy + Math.sin(a) * dd;
        if (Math.hypot(x, y) < this.R - 30) { this.stabs.push({ x, y, t: 1.5, r: 30 }); this.events.push({ t: "stabWarn", x, y }); }
      }
    }
    for (let i = this.stabs.length - 1; i >= 0; i--) {
      const m = this.stabs[i];
      m.t -= dt;
      if (m.t <= 0) {
        this.stabs.splice(i, 1);
        this.events.push({ t: "stab", x: m.x, y: m.y });
        for (const s of this.snakes) if (s.alive && !s.boss && s.invuln <= 0 && s.ghost <= 0 && Math.hypot(s.x - m.x, s.y - m.y) < m.r + s.r * 0.5) {
          if (s.shield > 0) { s.shield = 0; s.invuln = 1.2; } else this.kill(s, null, "fork");
        }
        for (let k = 0; k < 4; k++) this.spawnFood(m.x + (this.rng.next() - 0.5) * 40, m.y + (this.rng.next() - 0.5) * 40, 1, 0);
      }
    }
    // the royale zone: outside it you shrink; too small and you're out
    if (this.zone.on) {
      for (const s of this.snakes) {
        if (!s.alive || s.boss) continue;
        const out = Math.hypot(s.x, s.y) > this.zone.r;
        if (!out) { s.out = 0; continue; }
        s.out += dt;
        s.len -= dt * (s.player ? 9 : 14) * (1 + s.out * 0.4);
        s.radius();
        if (s.len < 8) this.kill(s, null, "zone");
      }
    }
  }

  private respawns(dt: number) {
    const k = this.def.kind;
    for (let i = this.snakes.length - 1; i >= 0; i--) {
      const s = this.snakes[i];
      if (s.alive) continue;
      s.deadT += dt;
      if (s.player || s.boss) continue;
      if (s.deadT > 2.5) {
        this.snakes.splice(i, 1);
        // in the royale nobody comes back; minions only come with their boss
        if (!s.minion && k !== "royale") this.spawnRival(false, undefined, s.team);
      }
    }
    const b = this.boss;
    if (b && b.alive && b.boss) {
      b.boss.minionT -= dt;
      if (b.boss.minionT <= 0) {
        b.boss.minionT = b.boss.tier === 2 ? 12 : 16;
        const alive = this.snakes.filter((s) => s.minion && s.alive).length;
        for (let n = alive; n < (b.boss.hp <= b.boss.max / 2 ? 3 : 2); n++) this.spawnRival(true, b);
      }
    }
  }

  /** GO! the match starts now: a short spawn shield and a soft rim for the first seconds */
  go() {
    this.live = true;
    this.graceT = this.t + 6;
    this.player.invuln = Math.max(this.player.invuln, 4);
  }

  /** you come back (a heart lost) or the stage starts over (no hearts left) */
  respawnPlayer(): "respawn" | "restart" {
    const P = this.player;
    if (this.hearts <= 0) return "restart";
    const maxR = this.zone.on ? this.zone.r * 0.6 : this.R * 0.6;
    let p = this.freeSpot(maxR, 60);
    for (let k = 0; k < 20; k++) { if (this.bodyNear(p.x, p.y, 140, P) < 0) break; p = this.freeSpot(maxR, 60); }
    const keep = this.def.kind === "grow" ? Math.max(START_LEN, Math.round(P.len * 0.55)) : Math.max(START_LEN, Math.round(P.len * 0.45));
    P.place(p.x, p.y, Math.atan2(-p.y, -p.x), keep);
    P.invuln = 2.6; P.sneeze = -2;
    if (this.def.kind !== "takedown") P.kills = 0;
    this.events.push({ t: "respawn" });
    return "respawn";
  }
}

/** grill state at time t: 0 cool, 1 glowing (warning), 2 hot */
export function grillState(p: Pool, t: number): 0 | 1 | 2 {
  const c = (t + p.phase) % 5.4;
  return c < 2.8 ? 0 : c < 3.8 ? 1 : 2;
}
