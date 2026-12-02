// Burrow Worms — the simulation: worms (you, rivals, the boss) digging through the earth, leaping out of it into the
// sky and diving back in, food, elixirs, critters, the stage goal and the hazards. Plain data and fixed steps; the
// renderer and the session read it, nothing here draws. A worm in soil digs (slower; munching soil grows it a
// little), in a tunnel or cave it slides fast, rock turns it aside, lava burns it. Breaking out of the ground
// throws it into the air on an arc — hold BOOST while you dig up for a big leap. Body segments follow the head as a
// chain; collisions use a uniform grid rebuilt every step: a head that hits another worm's body crashes.
import { thinkBoss, thinkRival, type Brain } from "./ai";
import { Rng, angDiff, clamp, hash, lerp } from "./core";
import { HEROES, RIVAL_NAMES, SKINS, type Hero } from "./heroes";
import { LANDS, type Land } from "./lands";
import type { Elixir } from "./sprites";
import type { StageDef } from "./stages";
import { AIR, LAVA, ROCK, SKY, SKYC, SOIL, Terrain } from "./terrain";

export const MAXSEG = 320;
const START_LEN = 14;
const CELL = 32;
export const ELIXIR_TIME: Record<Elixir, number> = { magnet: 10, feast: 9, radar: 12, speed: 6, agile: 10, zoom: 10, drill: 8, shield: 14 };
const ELIXIRS: Elixir[] = ["magnet", "feast", "radar", "speed", "agile", "zoom", "drill", "shield"];
/** pixels per metre on the depth gauge */
export const PX_PER_M = 8;

export interface BossState { tier: 1 | 2; hp: number; max: number; stun: number; dashT: number; dash: number; hurt: number; name: string }

export class Worm {
  id: number; hero: Hero; name: string; player: boolean;
  alive = true; deadT = 0;
  x = 0; y = 0; ang = 0; want = 0;
  /** in the air (out of the ground): a ballistic arc */
  air = false; vx = 0; vy = 0; airT = 0;
  len = START_LEN; grow = 0; r = 4; spacing = 2;
  seg = new Float32Array(MAXSEG * 2); n = 0;
  boosting = false; speedK = 1; dropT = 0; speed = 0;
  power: Record<Elixir, number> = { magnet: 0, feast: 0, radar: 0, speed: 0, agile: 0, zoom: 0, drill: 0, shield: 0 };
  invuln = 0; chill = 0;
  /** pressed against rock (for the bump sound) */
  walled = false;
  eatT = 0; blinkT = 2; digging = 0;
  kills = 0;
  brain: Brain | null = null;
  boss: BossState | null = null;
  private cx = 0; private cy = 0;
  constructor(id: number, hero: Hero, name: string, player: boolean) { this.id = id; this.hero = hero; this.name = name; this.player = player; }
  place(x: number, y: number, ang: number, len: number) {
    this.x = x; this.y = y; this.ang = this.want = ang; this.len = len; this.grow = 0;
    this.radius();
    this.n = Math.min(MAXSEG, Math.max(3, Math.round(len)));
    const dx = -Math.cos(ang) * this.spacing, dy = -Math.sin(ang) * this.spacing;
    for (let i = 0; i < this.n; i++) { this.seg[i * 2] = x + dx * i; this.seg[i * 2 + 1] = y + dy * i; }
    this.alive = true; this.deadT = 0; this.boosting = false; this.air = false; this.vx = this.vy = 0;
    this.cx = x; this.cy = y;
  }
  radius() {
    if (this.boss) { this.r = this.boss.tier === 2 ? 12 : 10; this.spacing = this.r * 0.5; return; }
    this.r = 3.6 + Math.min(6.5, Math.sqrt(Math.max(0, this.len - 10)) * 0.5);
    this.spacing = this.r * 0.5;
  }
  get size() { return Math.round(this.len); }
  /** the last spot this worm cut a hole at */
  carvedFar(d: number) { const dx = this.x - this.cx, dy = this.y - this.cy; return dx * dx + dy * dy > d * d; }
  carvedAt(x: number, y: number) { this.cx = x; this.cy = y; }
}

export interface Food { x: number; y: number; v: number; kind: 0 | 1 | 2; col: string; t: number; vx: number; vy: number }
export interface Pick { kind: "gem" | "coin" | "elixir"; x: number; y: number; ex?: Elixir; col: string; t: number }
export interface Critter { x: number; y: number; vx: number; vy: number; t: number; alive: boolean; hx: number; hy: number }
export interface Baby { x: number; y: number; ang: number; caged: boolean; following: boolean; saved: boolean; t: number }
export interface Drip { x: number; y: number; vy: number; t: number; state: 0 | 1 | 2; prop: number }
export type WorldEvent =
  | { t: "eat"; x: number; y: number; big: boolean; player: boolean }
  | { t: "pickup"; kind: "gem" | "coin" | "elixir" | "chest" | "core" | "baby" | "beacon"; x: number; y: number; ex?: Elixir; n?: number }
  | { t: "kill"; x: number; y: number; victim: Worm; by: Worm | null; player: boolean }
  | { t: "dead"; x: number; y: number; cause: string }
  | { t: "breach"; x: number; y: number; big: boolean; player: boolean }
  | { t: "dive"; x: number; y: number; player: boolean }
  | { t: "snatch"; x: number; y: number; n: number }
  | { t: "beaconsReset" } | { t: "deliver"; n: number; x: number; y: number }
  | { t: "crown"; mine: boolean }
  | { t: "bossHit"; x: number; y: number; hp: number } | { t: "bossDown"; x: number; y: number }
  | { t: "dripWarn"; x: number; y: number } | { t: "drip"; x: number; y: number }
  | { t: "goal" } | { t: "near" } | { t: "bonk"; x: number; y: number };

export class World {
  def: StageDef; rng: Rng; land: Land; sky: Land;
  T: Terrain;
  W: number; H: number;
  worms: Worm[] = [];
  player: Worm;
  boss: Worm | null = null;
  food: Food[] = [];
  picks: Pick[] = [];
  critters: Critter[] = [];
  babies: Baby[] = [];
  train: Baby[] = [];
  drips: Drip[] = [];
  chests: { x: number; y: number; open: boolean }[] = [];
  beacons: { x: number; y: number; lit: boolean }[] = [];
  beaconI = 0; beaconT = 0;
  core = { x: 0, y: 0 };
  nest = { x: 0, y: 0 };
  crownId = 0;
  floodY = 1e9; floodOn = false;
  flood0 = 0;
  t = 0;
  progress = 0;
  maxDepth = 0;
  done = false;
  hearts = 3; maxHearts = 3;
  events: WorldEvent[] = [];
  coinsGot = 0;
  /** autopilot: the player's worm drives itself (title screen, preview clips) */
  auto = false;
  /** preview clips only: the player can't crash */
  immortal = false;
  grav: number;
  private nextId = 1;
  private elixT = 6; private coinT = 4; private dripT = 5; private foodT = 0; private rivalT = 3; private leadT = 0; private critT = 0;
  // collision grid
  private gw: number; private gh: number;
  private gHead: Int32Array; private gNext: Int32Array; private gWorm: Int16Array; private gSeg: Int16Array;
  private fHead: Int32Array; private fNext: Int32Array;

  constructor(def: StageDef, heroI: number, seedSalt = 0) {
    this.def = def;
    this.rng = new Rng(hash(def.n, 0x5eed, seedSalt));
    this.land = LANDS[def.land]; this.sky = LANDS[def.land2];
    this.W = def.W; this.H = def.H;
    this.T = new Terrain({ W: def.W, H: def.H, land: this.land, seed: hash(def.n, 0x7e44, seedSalt), rocks: def.mods.includes("rocks"), lava: def.mods.includes("lava"), caves: def.goal === "hunt" || def.goal === "crown" ? 2 : 0, d: def.d });
    this.grav = def.mods.includes("lowgrav") ? 125 : 300;
    this.gw = Math.ceil(this.W / CELL) + 1; this.gh = Math.ceil((SKY + this.H + 60) / CELL) + 1;
    this.gHead = new Int32Array(this.gw * this.gh); this.fHead = new Int32Array(this.gw * this.gh);
    const cap = 30 * MAXSEG;
    this.gNext = new Int32Array(cap); this.gWorm = new Int16Array(cap); this.gSeg = new Int16Array(cap);
    this.fNext = new Int32Array(2400);
    this.gHead.fill(-1); this.fHead.fill(-1);
    const H = HEROES[heroI];
    this.maxHearts = this.hearts = H.perk === "tough" || H.perk === "royal" ? 4 : 3;
    this.player = new Worm(this.nextId++, H, "You", true);
    this.worms.push(this.player);
    this.setup(heroI);
  }

  // ---------------------------------------------------------------- building the stage
  private setup(heroI: number) {
    const r = this.rng, d = this.def, T = this.T, P = this.player;
    const sp = T.spawn;
    if (d.goal === "flood") {
      // start deep, in a chamber; the lava comes from below
      const x = this.W / 2 + r.range(-80, 80), y = this.H * 0.84;
      T.fillShape(x - 30, y - 30, x + 30, y + 30, (px, py, v) => (Math.hypot(px - x, py - y) < 30 && v !== SKYC ? SOIL : v));
      T.carve(x, y, 11, false, true);
      P.place(x, y, -Math.PI / 2, START_LEN + 6);
      this.floodY = this.H + 30; this.flood0 = y;
    } else P.place(sp.x, sp.y, Math.PI / 2, START_LEN);
    P.invuln = 2.5;
    if (P.hero.perk === "royal") P.power.shield = ELIXIR_TIME.shield;
    // the goal's things
    switch (d.goal) {
      case "deep": {
        const y = d.target * PX_PER_M + T.surfAt(this.W / 2), x = r.range(60, this.W - 60);
        T.fillShape(x - 26, y - 26, x + 26, y + 26, (px, py, v) => { const dd = Math.hypot(px - x, py - y); return dd < 16 ? AIR : dd < 24 && v === LAVA ? ROCK : v; });
        this.core = { x, y };
        break;
      }
      case "gems": {
        const n = d.target + 3;
        for (let i = 0; i < n; i++) {
          const y0 = this.H * (0.08 + (0.86 * i) / n), y1 = y0 + this.H * (0.86 / n);
          const p = T.find(SOIL, r, y0, y1) ?? T.find(AIR, r, y0, y1) ?? { x: r.range(30, this.W - 30), y: (y0 + y1) / 2 };
          this.picks.push({ kind: "gem", x: p.x, y: p.y, col: r.pick(["#5af0ff", "#ff7af0", "#7aff9a", "#ffe04a"]), t: r.next() * 6 });
        }
        break;
      }
      case "rescue": {
        const n = d.target + 1;
        for (let i = 0; i < n; i++) {
          const y = this.H * (0.25 + (0.68 * (i + r.next() * 0.6)) / n), x = r.range(50, this.W - 50);
          T.vault(x, y, 9, -Math.PI / 2 + r.range(-1.2, 1.2));
          this.babies.push({ x, y, ang: 0, caged: true, following: false, saved: false, t: r.next() * 5 });
        }
        const nx = clamp(sp.x + (r.chance(0.5) ? -1 : 1) * r.range(80, 160), 40, this.W - 40);
        this.nest = { x: nx, y: T.surfAt(nx) };
        break;
      }
      case "treasure": {
        const n = d.target + 1;
        for (let i = 0; i < n; i++) {
          const y = this.H * (0.35 + (0.58 * (i + r.next() * 0.6)) / n), x = r.range(50, this.W - 50);
          T.vault(x, y, 11, r.range(0, Math.PI * 2));
          this.chests.push({ x, y, open: false });
        }
        break;
      }
      case "beacons": {
        let x = sp.x, y = sp.y + 60;
        for (let i = 0; i < d.target; i++) {
          const a = r.range(0.3, Math.PI - 0.3), dist = r.range(140, 260);
          x = clamp(x + Math.cos(a) * dist * (r.chance(0.5) ? -1 : 1), 40, this.W - 40);
          y = clamp(y + Math.sin(a) * dist * 0.8, 70, this.H - 40);
          T.fillShape(x - 14, y - 14, x + 14, y + 14, (px, py, v) => (Math.hypot(px - x, py - y) < 11 && v !== SKYC ? AIR : v === LAVA ? ROCK : v));
          this.beacons.push({ x, y, lit: false });
        }
        this.beaconT = d.timeEach + 6;
        break;
      }
      case "boss": this.spawnBoss(); break;
    }
    // rivals
    for (let i = 0; i < d.rivals; i++) this.spawnRival(heroI);
    // food: crumbs in tunnels and caves, grubs in the soil
    for (let i = 0; i < this.foodTarget(); i++) this.spawnCrumb(false);
    const grubs = Math.round((this.W * this.H) / 14000);
    for (let i = 0; i < grubs; i++) { const p = T.find(SOIL, r, 30, this.H - 10); if (p) this.food.push({ x: p.x, y: p.y, v: 3, kind: 1, col: "#fff0c8", t: r.next() * 6, vx: 0, vy: 0 }); }
    // critters in the sky
    const nc = d.goal === "breach" ? 9 + Math.round(d.d * 4) : 4;
    for (let i = 0; i < nc; i++) this.spawnCritter();
    // a coin trail and an elixir near the start
    this.coinTrail();
  }
  private foodTarget() { return Math.round(Math.min(520, 120 + (this.W * this.H) / 9000)); }
  private rivalHero(heroI: number): Hero {
    const r = this.rng;
    if (r.chance(0.45)) { let k = r.int(0, HEROES.length - 1); if (k === heroI) k = (k + 1) % HEROES.length; return HEROES[k]; }
    return r.pick(SKINS);
  }
  spawnRival(heroI = HEROES.indexOf(this.player.hero)) {
    const r = this.rng, P = this.player;
    for (let k = 0; k < 30; k++) {
      const x = r.range(30, this.W - 30), y = r.range(40, this.H - 30);
      if (Math.hypot(x - P.x, y - P.y) < 240) continue;
      const v = this.T.at(x, y);
      if (v !== SOIL && v !== AIR) continue;
      if (this.T.lavaNear(x, y, 20) || y > this.floodY - 60) continue;
      const s = new Worm(this.nextId++, this.rivalHero(heroI), r.pick(RIVAL_NAMES), false);
      const len = START_LEN + Math.round(r.range(0, 10 + this.def.d * 50) * (r.chance(0.2) ? 2 : 1));
      s.place(x, y, r.range(0, Math.PI * 2), len);
      s.brain = { t: r.next() * 0.2, tx: x, ty: y, mode: "wander", boostT: 0, wanderT: 0, aggro: 0.25 + this.def.d * 0.6 + r.next() * 0.2 };
      this.worms.push(s);
      return s;
    }
    return null;
  }
  private spawnBoss() {
    const d = this.def, L = this.land, b = d.boss!;
    const look: Hero = { id: `boss-${L.id}-${b.tier}`, name: b.name, title: "", body: L.bossCol[0], body2: L.bossCol[1], band: L.bossCol[1], outline: L.bossCol[2], eye: "#fff6d0", pupil: "#ff2a2a", hatCol: b.tier === 2 ? "#ffd23f" : "#fff6d0", hat: b.tier === 2 ? "crown" : "horns", pattern: "stripes", perk: "none", perkText: "", unlock: 1e9 };
    const s = new Worm(this.nextId++, look, b.name, false);
    s.boss = { tier: b.tier, hp: b.hp, max: b.hp, stun: 0, dashT: 3, dash: 0, hurt: 0, name: b.name };
    const x = this.W / 2, y = this.H * 0.45;
    s.place(x, y, Math.PI, b.tier === 2 ? 110 : 85);
    s.brain = { t: 0, tx: x, ty: y, mode: "hunt", boostT: 0, wanderT: 0, aggro: 1 };
    this.boss = s;
    this.worms.push(s);
  }
  spawnCrumb(near: boolean, x?: number, y?: number, v = 1, kind: Food["kind"] = 0, col?: string) {
    const r = this.rng;
    if (x === undefined || y === undefined) {
      const P = this.player;
      const p = near ? this.T.find(AIR, r, P.y - 420, P.y + 420, 10, this.W - 10, 12) : this.T.find(AIR, r, 20, this.H - 8, 10, this.W - 10, 30);
      if (!p || p.y > this.floodY - 10) return;
      x = p.x; y = p.y;
    }
    this.food.push({ x, y, v, kind, col: col ?? r.pick(this.land.crumbs), t: r.next() * 6, vx: 0, vy: 0 });
  }
  private spawnCritter() {
    const r = this.rng;
    const x = r.range(20, this.W - 20), y = r.range(-175, -30);
    this.critters.push({ x, y, vx: r.range(-24, 24), vy: 0, t: r.next() * 10, alive: true, hx: x, hy: y });
  }
  private coinTrail() {
    const r = this.rng, P = this.player;
    const p = this.T.find(AIR, r, P.y - 250, P.y + 300, 20, this.W - 20, 20);
    if (!p) return;
    const a = r.range(0, Math.PI * 2);
    for (let i = 0; i < 6; i++) { const x = p.x + Math.cos(a) * i * 12, y = p.y + Math.sin(a) * i * 12; if (this.T.at(x, y) === AIR) this.picks.push({ kind: "coin", x, y, col: "#ffd23f", t: i * 0.3 }); }
  }

  // ---------------------------------------------------------------- the step
  step(dt: number, input: { ang: number | null; boost: boolean }) {
    this.t += dt;
    // drop the dead (rivals) after a moment; the grid is rebuilt below
    if (this.worms.length > 40 || this.t % 2 < dt) this.worms = this.worms.filter((s) => s.alive || s.player || s.deadT < 1);
    const P = this.player;
    if (P.alive) {
      if (this.auto) this.autopilot();
      else { if (input.ang !== null) P.want = input.ang; P.boosting = input.boost; }
    }
    for (const s of this.worms) {
      if (!s.alive) { s.deadT += dt; continue; }
      if (!s.player) { if (s.boss) thinkBoss(this, s, dt); else thinkRival(this, s, dt); }
      this.move(s, dt);
    }
    this.buildGrid();
    this.collide();
    this.eat(dt);
    this.updatePicks(dt);
    this.updateCritters(dt);
    this.updateGoal(dt);
    this.updateHazards(dt);
    this.respawns(dt);
  }

  /** the player's worm driving itself (title, previews): the goal first, else food */
  private autopilot() {
    const P = this.player;
    const fake: Brain = (P.brain ??= { t: 0, tx: P.x, ty: P.y, mode: "wander", boostT: 0, wanderT: 0, aggro: 0.6 });
    const g = this.goalPoint();
    if (g) { fake.tx = g.x; fake.ty = g.y; fake.mode = "goal"; }
    thinkRival(this, P, 1 / 60);
    if (this.def.goal === "breach" && !P.air && P.y < this.T.surfAt(P.x) + 70) { P.want = -Math.PI / 2 + Math.sin(this.t) * 0.3; P.boosting = true; }
  }
  /** where the goal wants you to go next (the edge arrow, the autopilot) */
  goalPoint(): { x: number; y: number } | null {
    const P = this.player;
    switch (this.def.goal) {
      case "deep": return this.core;
      case "gems": { let best: Pick | null = null, bd = 1e9; for (const p of this.picks) if (p.kind === "gem") { const dd = Math.hypot(p.x - P.x, p.y - P.y); if (dd < bd) { bd = dd; best = p; } } return best; }
      case "rescue": if (this.train.length) return this.nest; { let best: Baby | null = null, bd = 1e9; for (const b of this.babies) if (!b.saved && !b.following) { const dd = Math.hypot(b.x - P.x, b.y - P.y); if (dd < bd) { bd = dd; best = b; } } return best; }
      case "treasure": { let best = null, bd = 1e9; for (const c of this.chests) if (!c.open) { const dd = Math.hypot(c.x - P.x, c.y - P.y); if (dd < bd) { bd = dd; best = c; } } return best; }
      case "beacons": return this.beacons[this.beaconI] ?? null;
      case "flood": return { x: P.x, y: this.T.surfAt(P.x) - 30 };
      case "boss": return this.boss && this.boss.alive ? this.boss : null;
      case "breach": { let best: Critter | null = null, bd = 1e9; for (const c of this.critters) if (c.alive) { const dd = Math.abs(c.x - P.x); if (dd < bd) { bd = dd; best = c; } } return best; }
      default: return null;
    }
  }

  private blocked(v: number, s: Worm) { return v === ROCK && !(s.power.drill > 0) ? true : v === LAVA && !s.boss && !s.player ? true : false; }
  /** rock (or lava, for rivals) right ahead in a direction: looks close, mid and a little beyond the head */
  private wallAhead(s: Worm, a: number) {
    const ca = Math.cos(a), sa = Math.sin(a), T = this.T;
    for (const d of [1.6, s.r * 0.6 + 1, s.r + 2.5]) if (this.blocked(T.at(s.x + ca * d, s.y + sa * d), s)) return true;
    return false;
  }
  private move(s: Worm, dt: number) {
    const T = this.T, H = s.hero, P = this.player;
    // timers
    for (const k of ELIXIRS) if (s.power[k] > 0) s.power[k] = Math.max(0, s.power[k] - dt);
    s.invuln = Math.max(0, s.invuln - dt); s.eatT = Math.max(0, s.eatT - dt);
    s.blinkT -= dt; if (s.blinkT < -0.14) s.blinkT = 1.6 + Math.random() * 3;
    if (s.boss) { const b = s.boss; b.stun = Math.max(0, b.stun - dt); b.hurt = Math.max(0, b.hurt - dt); if (b.dash > 0) b.dash = Math.max(0, b.dash - dt); }
    if (s.chill > 0) s.chill -= dt;
    // growth
    if (s.grow > 0) { const g = Math.min(s.grow, dt * 10); s.grow -= g; s.len += g; s.radius(); }
    if (s.air) this.fly(s, dt);
    else {
      // turning
      let turn = 3.8 / (1 + s.r / 22) * (H.perk === "agile" || s.power.agile > 0 ? 1.4 : 1) * (s.boss ? 0.75 : 1);
      if (s.boss && s.boss.stun > 0) turn *= 0.3;
      if (this.def.mods.includes("ice") && s.digging < 0.5) turn *= 0.75;
      s.ang += clamp(angDiff(s.ang, s.want), -turn * dt, turn * dt);
      // rock ahead: slide along it (move the free way closest to where you want to go; the head eases round)
      let mv = s.ang;
      if (this.wallAhead(s, s.ang)) {
        let best: number | null = null, bd = 9;
        for (const k of [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5, 2.9]) {
          for (const sg of [1, -1]) {
            const a = s.ang + k * sg;
            if (this.wallAhead(s, a)) continue;
            const dd = Math.abs(angDiff(a, s.want));
            if (dd < bd) { bd = dd; best = a; }
          }
          if (best !== null) break;
        }
        mv = best ?? s.ang + Math.PI;
        s.ang += angDiff(s.ang, mv) * Math.min(1, dt * 6);
        if (s.player && !s.walled && s.speed > 30) this.events.push({ t: "bonk", x: s.x, y: s.y });
        s.walled = true;
      } else s.walled = false;
      // speed: dig in soil, slide in tunnels
      const fx = s.x + Math.cos(s.ang) * s.r * 0.9, fy = s.y + Math.sin(s.ang) * s.r * 0.9;
      const inSoil = T.at(fx, fy) === SOIL;
      s.digging += ((inSoil ? 1 : 0) - s.digging) * Math.min(1, dt * 9);
      const vT = (this.def.mods.includes("ice") ? 90 : 78) + s.r * 0.6;
      const vS = (46 + s.r * 0.4) * (H.perk === "digger" || H.perk === "royal" ? 1.28 : 1) * (this.def.mods.includes("clay") ? 0.82 : 1) * (s.power.drill > 0 ? 1.25 : 1);
      let v = lerp(vT, vS, s.digging);
      if (s.boss) v = (s.boss.tier === 2 ? 84 : 76) + this.def.d * 16;
      const free = s.power.speed > 0;
      const canBoost = s.len > START_LEN + 1 || free || s.boss;
      if ((s.boosting && canBoost) || free) {
        v *= H.perk === "dash" ? 1.95 : 1.75;
        if (!free && !s.boss) {
          s.len = Math.max(START_LEN, s.len - dt * (H.perk === "spark" || H.perk === "royal" ? 0.8 : 1.25));
          s.dropT -= dt;
          if (s.dropT <= 0) { s.dropT = 0.16; const t = s.n - 1; this.spawnCrumb(false, s.seg[t * 2], s.seg[t * 2 + 1], 0.5, 0, H.body); }
          s.radius();
        }
      } else s.boosting = false;
      if (s.boss?.dash) v *= 2;
      if (s.boss && s.boss.stun > 0) v *= 0.35;
      if (s.chill > 0) v *= 0.7;
      if (!s.player && P.alive && (P.hero.perk === "chill" || P.hero.perk === "royal") && Math.abs(s.x - P.x) < 90 && Math.abs(s.y - P.y) < 90) v *= 0.8;
      v *= s.speedK;
      s.speed = v;
      const nx = s.x + Math.cos(mv) * v * dt, ny = s.y + Math.sin(mv) * v * dt;
      const c = T.at(nx, ny);
      if (!this.blocked(c, s) || s.boss) { s.x = nx; s.y = ny; }
      s.x = clamp(s.x, 6, this.W - 6);
      if (s.y > this.H - 4) s.y = this.H - 4;
      // dig
      if (s.carvedFar(s.r * 0.45)) {
        const eaten = T.carve(s.x, s.y, s.r + (s.boss ? 1.5 : 0.8), true, s.power.drill > 0 || !!s.boss);
        s.carvedAt(s.x, s.y);
        if (eaten > 0 && !s.boss) s.grow += eaten * 0.0032 * (s.power.feast > 0 ? 3 : 1);
      }
      const here = T.at(s.x, s.y);
      if (here === LAVA && !s.boss) { this.kill(s, null, "lava"); return; }
      // out of the ground: leap
      if (here === SKYC) {
        s.air = true; s.airT = 0;
        // the leap: a hop when you just pop out, a big arc when you boost up out of the ground
        const up = Math.max(0, -Math.sin(s.ang));
        const boosted = (s.boosting && (s.len > START_LEN + 1 || !!s.boss)) || s.power.speed > 0;
        s.vx = Math.cos(s.ang) * Math.max(v, 70) * 1.15;
        s.vy = -Math.max(50, up * (boosted ? 335 : 215));
        const big = boosted && up > 0.5;
        this.events.push({ t: "breach", x: s.x, y: s.y, big, player: s.player });
      }
    }
    // the chain follows the head
    const want = Math.min(MAXSEG, Math.max(3, Math.round(s.len)));
    while (s.n < want) { s.seg[s.n * 2] = s.seg[(s.n - 1) * 2]; s.seg[s.n * 2 + 1] = s.seg[(s.n - 1) * 2 + 1]; s.n++; }
    while (s.n > want) s.n--;
    const seg = s.seg, sp = s.spacing;
    seg[0] = s.x; seg[1] = s.y;
    for (let i = 1; i < s.n; i++) {
      const ax = seg[(i - 1) * 2], ay = seg[(i - 1) * 2 + 1];
      const dx = seg[i * 2] - ax, dy = seg[i * 2 + 1] - ay, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd > sp) { const k = sp / dd; seg[i * 2] = ax + dx * k; seg[i * 2 + 1] = ay + dy * k; }
    }
  }
  private fly(s: Worm, dt: number) {
    const T = this.T;
    s.airT += dt;
    s.vy += this.grav * dt;
    // a little steering in the air
    const ax = Math.cos(s.want) * (s.player ? 90 : 50) * dt;
    s.vx = clamp(s.vx + ax, -220, 220);
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 8) { s.x = 8; s.vx = Math.abs(s.vx) * 0.5; } if (s.x > this.W - 8) { s.x = this.W - 8; s.vx = -Math.abs(s.vx) * 0.5; }
    if (s.y < -SKY + 16) { s.y = -SKY + 16; s.vy = Math.max(0, s.vy); }
    s.ang = Math.atan2(s.vy, s.vx);
    s.speed = Math.hypot(s.vx, s.vy);
    const c = T.at(s.x, s.y);
    if (c !== SKYC) {
      if (c === ROCK && !s.boss) { s.vy = -Math.abs(s.vy) * 0.35; s.y -= 3; if (Math.abs(s.vy) < 25) { s.air = false; s.ang = s.want = s.vx >= 0 ? 0.3 : Math.PI - 0.3; } return; }
      s.air = false;
      s.want = s.ang;
      this.events.push({ t: "dive", x: s.x, y: s.y, player: s.player });
      T.carve(s.x, s.y, s.r + 2, true, !!s.boss);
      s.carvedAt(s.x, s.y);
    }
  }

  // ---------------------------------------------------------------- collisions
  private buildGrid() {
    this.gHead.fill(-1);
    let k = 0;
    for (let si = 0; si < this.worms.length; si++) {
      const s = this.worms[si];
      if (!s.alive) continue;
      for (let i = 0; i < s.n; i++) {
        if (k >= this.gNext.length) break;
        const c = this.cell(s.seg[i * 2], s.seg[i * 2 + 1]);
        if (c < 0) continue;
        this.gWorm[k] = si; this.gSeg[k] = i; this.gNext[k] = this.gHead[c]; this.gHead[c] = k; k++;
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
    const cx = Math.floor(x / CELL), cy = Math.floor((y + SKY) / CELL);
    if (cx < 0 || cy < 0 || cx >= this.gw || cy >= this.gh) return -1;
    return cy * this.gw + cx;
  }
  /** distance to the nearest body of another worm (the AI's eyes); -1 if none within r */
  bodyNear(x: number, y: number, r: number, self: Worm): number {
    let best = r;
    const c0x = Math.max(0, Math.floor((x - r) / CELL)), c1x = Math.min(this.gw - 1, Math.floor((x + r) / CELL));
    const c0y = Math.max(0, Math.floor((y - r + SKY) / CELL)), c1y = Math.min(this.gh - 1, Math.floor((y + r + SKY) / CELL));
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      for (let k = this.gHead[cy * this.gw + cx]; k >= 0; k = this.gNext[k]) {
        const s = this.worms[this.gWorm[k]];
        if (!s || s === self) continue;
        const i = this.gSeg[k], dx = s.seg[i * 2] - x, dy = s.seg[i * 2 + 1] - y, d = Math.sqrt(dx * dx + dy * dy) - s.r;
        if (d < best) best = d;
      }
    }
    return best < r ? best : -1;
  }
  /** the best food near a point (value / distance), or -1 */
  foodNear(x: number, y: number, r: number): number {
    let best = -1, bv = 0;
    const c0x = Math.max(0, Math.floor((x - r) / CELL)), c1x = Math.min(this.gw - 1, Math.floor((x + r) / CELL));
    const c0y = Math.max(0, Math.floor((y - r + SKY) / CELL)), c1y = Math.min(this.gh - 1, Math.floor((y + r + SKY) / CELL));
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      for (let i = this.fHead[cy * this.gw + cx]; i >= 0; i = this.fNext[i]) {
        const f = this.food[i]; if (!f) continue;
        const d = Math.hypot(f.x - x, f.y - y);
        if (d > r) continue;
        const v = (f.v + 0.4) / (d + 30) * (f.kind === 1 ? 0.6 : 1);
        if (v > bv) { bv = v; best = i; }
      }
    }
    return best;
  }
  private collide() {
    for (let si = 0; si < this.worms.length; si++) {
      const a = this.worms[si];
      if (!a.alive || a.invuln > 0) continue;
      const hr = a.r * 0.9;
      const c0x = Math.max(0, Math.floor((a.x - hr - 16) / CELL)), c1x = Math.min(this.gw - 1, Math.floor((a.x + hr + 16) / CELL));
      const c0y = Math.max(0, Math.floor((a.y - hr - 16 + SKY) / CELL)), c1y = Math.min(this.gh - 1, Math.floor((a.y + hr + 16 + SKY) / CELL));
      let hit: Worm | null = null, hitSeg = 0;
      for (let cy = c0y; cy <= c1y && !hit; cy++) for (let cx = c0x; cx <= c1x && !hit; cx++) {
        for (let k = this.gHead[cy * this.gw + cx]; k >= 0; k = this.gNext[k]) {
          const b = this.worms[this.gWorm[k]];
          if (b === a || !b.alive) continue;
          const i = this.gSeg[k], dx = b.seg[i * 2] - a.x, dy = b.seg[i * 2 + 1] - a.y;
          const rr = hr + b.r * 0.84;
          if (dx * dx + dy * dy < rr * rr) { hit = b; hitSeg = i; break; }
        }
      }
      if (!hit) { if (a === this.player) this.nearCheck(a); continue; }
      const headOn = hitSeg < 3;
      if (a.boss) {
        if (hit.player && a.boss.stun <= 0 && !headOn) this.hurtBoss(a, hit);
        else if (hit.player && headOn && hit.invuln <= 0 && hit.power.shield <= 0) this.kill(hit, a, "boss");
        else if (!hit.player && !hit.boss) this.kill(hit, a, "boss");
        continue;
      }
      if (hit.boss && !a.player && headOn) continue;
      if (a.power.shield > 0) { a.power.shield = 0; a.invuln = 1.2; a.want = a.ang + Math.PI * 0.85; a.ang = a.want; continue; }
      if (headOn && !hit.boss) {
        if (a.len < hit.len * 0.92) this.kill(a, hit, "head");
        else if (hit.len < a.len * 0.92) { if (hit.power.shield <= 0 && hit.invuln <= 0) this.kill(hit, a, "head"); }
        else { this.kill(a, hit, "head"); if (hit.power.shield <= 0 && hit.invuln <= 0) this.kill(hit, a, "head"); }
      } else this.kill(a, hit, "body");
    }
  }
  private nearT = 0;
  private nearCheck(P: Worm) {
    if (this.t < this.nearT) return;
    if (this.bodyNear(P.x + Math.cos(P.ang) * 14, P.y + Math.sin(P.ang) * 14, 8, P) >= 0) { this.nearT = this.t + 1.2; this.events.push({ t: "near" }); }
  }
  private hurtBoss(b: Worm, by: Worm) {
    const B = b.boss!;
    B.hp -= 1; B.stun = 1.6; B.hurt = 0.5; B.dash = 0;
    b.want = b.ang + Math.PI; b.ang = b.want;
    this.events.push({ t: "bossHit", x: b.x, y: b.y, hp: B.hp });
    for (let i = 0; i < 10; i++) this.spawnCrumb(false, b.x + (this.rng.next() - 0.5) * 50, b.y + (this.rng.next() - 0.5) * 50, 2.5, 2, b.hero.body);
    if (B.hp <= 0) { this.kill(b, by, "boss"); this.events.push({ t: "bossDown", x: b.x, y: b.y }); }
    if (by.player) this.progressBoss();
  }
  private progressBoss() { if (this.def.goal === "boss" && this.boss) { this.progress = this.boss.boss!.max - Math.max(0, this.boss.boss!.hp); if (this.progress >= this.def.target) this.finish(); } }
  kill(s: Worm, by: Worm | null, cause: string) {
    if (!s.alive) return;
    if (s.player && this.immortal) return;
    s.alive = false; s.deadT = 0;
    const step = s.n > 120 ? 3 : 2, v = Math.max(1, (s.len * 0.6) / Math.max(1, s.n / step));
    for (let i = 0; i < s.n; i += step) {
      const x = s.seg[i * 2] + (this.rng.next() - 0.5) * s.r, y = s.seg[i * 2 + 1] + (this.rng.next() - 0.5) * s.r;
      if (y < this.floodY - 6) this.spawnCrumb(false, x, y, Math.min(4, v), 2, i % 4 < 2 ? s.hero.body : s.hero.body2);
    }
    if (s.player) {
      this.hearts--;
      this.events.push({ t: "dead", x: s.x, y: s.y, cause });
      for (const b of this.train) b.following = false;
      this.train = [];
    } else {
      const credit = by?.player ?? false;
      if (credit) { this.player.kills++; if (this.def.goal === "hunt") { this.progress++; if (this.progress >= this.def.target) this.finish(); } }
      this.events.push({ t: "kill", x: s.x, y: s.y, victim: s, by, player: credit });
    }
  }

  // ---------------------------------------------------------------- eating and picking up
  private eat(dt: number) {
    const P = this.player;
    for (const s of this.worms) {
      if (!s.alive || s.boss) continue;
      const mag = s.power.magnet > 0 ? 70 : s.hero.perk === "magnet" || s.hero.perk === "royal" ? 34 : 0;
      const reach = s.r + 5 + mag;
      const c0x = Math.max(0, Math.floor((s.x - reach) / CELL)), c1x = Math.min(this.gw - 1, Math.floor((s.x + reach) / CELL));
      const c0y = Math.max(0, Math.floor((s.y - reach + SKY) / CELL)), c1y = Math.min(this.gh - 1, Math.floor((s.y + reach + SKY) / CELL));
      for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
        for (let i = this.fHead[cy * this.gw + cx]; i >= 0; i = this.fNext[i]) {
          const f = this.food[i]; if (!f || f.v <= 0) continue;
          const dx = f.x - s.x, dy = f.y - s.y, d = Math.sqrt(dx * dx + dy * dy);
          if (d < s.r + 4) {
            const k = (s.power.feast > 0 ? 5 : 1) * (s.hero.perk === "feast" || s.hero.perk === "royal" ? 1.35 : 1);
            s.grow += f.v * 0.8 * k;
            s.eatT = 0.18;
            if (s.player) { this.events.push({ t: "eat", x: f.x, y: f.y, big: f.v >= 2.5, player: true }); if (this.def.goal === "feast") { this.progress++; if (this.progress >= this.def.target) this.finish(); } }
            else if (Math.abs(s.x - P.x) < 200 && Math.abs(s.y - P.y) < 300) this.events.push({ t: "eat", x: f.x, y: f.y, big: false, player: false });
            f.v = 0;
          } else if (d < reach && (mag > 0 || d < s.r + 10)) {
            const pull = (mag > 0 ? 160 : 60) * dt;
            f.x -= (dx / d) * pull; f.y -= (dy / d) * pull;
          }
        }
      }
    }
    // remove eaten (swap-pop)
    for (let i = this.food.length - 1; i >= 0; i--) if (this.food[i].v <= 0) { this.food[i] = this.food[this.food.length - 1]; this.food.pop(); }
    for (const f of this.food) f.t += dt;
  }
  private updatePicks(dt: number) {
    const P = this.player;
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const p = this.picks[i];
      p.t += dt;
      if (!P.alive) continue;
      const reach = P.r + (p.kind === "gem" ? 8 : 6) + (P.power.magnet > 0 && p.kind === "coin" ? 40 : 0);
      if (Math.abs(p.x - P.x) > reach || Math.abs(p.y - P.y) > reach || Math.hypot(p.x - P.x, p.y - P.y) > reach) continue;
      this.picks.splice(i, 1);
      if (p.kind === "coin") { this.coinsGot += P.hero.perk === "lucky" || P.hero.perk === "royal" ? 2 : 1; this.events.push({ t: "pickup", kind: "coin", x: p.x, y: p.y }); }
      else if (p.kind === "elixir" && p.ex) { this.givePower(P, p.ex); this.events.push({ t: "pickup", kind: "elixir", x: p.x, y: p.y, ex: p.ex }); }
      else if (p.kind === "gem") { this.events.push({ t: "pickup", kind: "gem", x: p.x, y: p.y }); if (this.def.goal === "gems") { this.progress++; if (this.progress >= this.def.target) this.finish(); } else this.coinsGot += 3; }
    }
    // the goal's things
    if (!P.alive) return;
    const near = (x: number, y: number, d: number) => Math.abs(x - P.x) < d && Math.abs(y - P.y) < d && Math.hypot(x - P.x, y - P.y) < d;
    for (const c of this.chests) if (!c.open && near(c.x, c.y, P.r + 12)) {
      c.open = true; this.coinsGot += 5;
      this.events.push({ t: "pickup", kind: "chest", x: c.x, y: c.y });
      for (let k = 0; k < 8; k++) this.picks.push({ kind: "coin", x: c.x + (this.rng.next() - 0.5) * 30, y: c.y + (this.rng.next() - 0.5) * 20, col: "#ffd23f", t: k * 0.2 });
      if (this.def.goal === "treasure") { this.progress++; if (this.progress >= this.def.target) this.finish(); }
    }
    for (const b of this.babies) if (!b.saved && !b.following && near(b.x, b.y, P.r + 10)) {
      b.following = true; b.caged = false; this.train.push(b);
      this.events.push({ t: "pickup", kind: "baby", x: b.x, y: b.y });
    }
    if (this.def.goal === "beacons") {
      const bc = this.beacons[this.beaconI];
      if (bc && near(bc.x, bc.y, P.r + 12)) {
        bc.lit = true; this.beaconI++; this.beaconT = this.def.timeEach;
        this.progress = this.beaconI;
        this.events.push({ t: "pickup", kind: "beacon", x: bc.x, y: bc.y, n: this.beaconI });
        if (this.progress >= this.def.target) this.finish();
      }
    }
  }
  givePower(s: Worm, k: Elixir) { s.power[k] = ELIXIR_TIME[k]; if (k === "shield") s.invuln = Math.max(s.invuln, 0.3); }
  private updateCritters(dt: number) {
    const P = this.player;
    for (const c of this.critters) {
      if (!c.alive) continue;
      c.t += dt;
      // flutter round a home spot, drifting
      c.hx += c.vx * dt;
      if (c.hx < 20 || c.hx > this.W - 20) c.vx = -c.vx;
      c.x = c.hx + Math.sin(c.t * 1.3) * 18;
      c.y = c.hy + Math.sin(c.t * 2.1) * 10;
      for (const s of this.worms) {
        if (!s.alive || !s.air) continue;
        if (Math.abs(c.x - s.x) < s.r + 7 && Math.abs(c.y - s.y) < s.r + 7) {
          c.alive = false;
          s.grow += 4; s.eatT = 0.3;
          if (s === P) { if (this.def.goal === "breach") { this.progress++; if (this.progress >= this.def.target) this.finish(); } else this.coinsGot += 2; this.events.push({ t: "snatch", x: c.x, y: c.y, n: this.progress }); }
          break;
        }
      }
    }
    this.critT -= dt;
    if (this.critT <= 0) {
      this.critT = 1.5;
      const want = this.def.goal === "breach" ? 9 + Math.round(this.def.d * 4) : 4;
      this.critters = this.critters.filter((c) => c.alive);
      if (this.critters.length < want) this.spawnCritter();
    }
  }

  // ---------------------------------------------------------------- the goal
  finish() { if (!this.done) { this.done = true; this.events.push({ t: "goal" }); } }
  private updateGoal(dt: number) {
    const d = this.def, P = this.player, T = this.T;
    if (P.alive) this.maxDepth = Math.max(this.maxDepth, (P.y - T.surfAt(P.x)) / PX_PER_M);
    // wormlings follow in a line behind your tail
    if (this.train.length) {
      let lx = P.seg[(P.n - 1) * 2], ly = P.seg[(P.n - 1) * 2 + 1];
      for (const b of this.train) {
        const dx = b.x - lx, dy = b.y - ly, dd = Math.hypot(dx, dy);
        if (dd > 9) { b.x = lx + (dx / dd) * 9; b.y = ly + (dy / dd) * 9; }
        b.ang = Math.atan2(-dy, -dx);
        lx = b.x; ly = b.y;
      }
      if (P.alive && Math.abs(P.x - this.nest.x) < 34 && P.y < this.nest.y + 36) {
        const n = this.train.length;
        for (const b of this.train) { b.saved = true; b.following = false; }
        this.train = [];
        this.progress += n;
        this.events.push({ t: "deliver", n, x: this.nest.x, y: this.nest.y });
        if (this.progress >= d.target) this.finish();
      }
    }
    for (const b of this.babies) b.t += dt;
    switch (d.goal) {
      case "grow": this.progress = P.size; if (P.size >= d.target) this.finish(); break;
      case "deep": this.progress = Math.max(0, Math.floor(this.maxDepth)); if (this.progress >= d.target || (P.alive && Math.hypot(P.x - this.core.x, P.y - this.core.y) < 24)) { this.progress = d.target; this.finish(); } break;
      case "crown": {
        this.leadT -= dt;
        if (this.leadT <= 0) {
          this.leadT = 0.4;
          let best: Worm | null = null;
          for (const s of this.worms) if (s.alive && !s.boss && (!best || s.len > best.len)) best = s;
          const id = best?.id ?? 0;
          if (id !== this.crownId) { this.crownId = id; this.events.push({ t: "crown", mine: id === P.id }); }
        }
        if (P.alive && this.crownId === P.id) { this.progress += dt; if (this.progress >= d.target) this.finish(); }
        break;
      }
      case "beacons":
        if (this.beaconI < this.beacons.length && this.t > 4) {
          this.beaconT -= dt;
          if (this.beaconT <= 0) {
            for (const b of this.beacons) b.lit = false;
            this.beaconI = 0; this.progress = 0; this.beaconT = d.timeEach + 4;
            this.events.push({ t: "beaconsReset" });
          }
        }
        break;
      case "flood": {
        if (this.t > 3) { this.floodOn = true; this.floodY -= d.flood * dt * (P.alive ? 1 : 0.2); }
        const top = T.surfAt(P.x) + 30;
        this.floodY = Math.max(this.floodY, top);
        const span = Math.max(1, this.flood0 - T.surfAt(P.x));
        if (P.alive) this.progress = Math.max(this.progress, Math.round(clamp((this.flood0 - P.y) / span, 0, 1) * 100));
        if (P.alive && (P.air || P.y < T.surfAt(P.x) + 2)) { this.progress = 100; this.finish(); }
        break;
      }
      default: break;
    }
  }

  // ---------------------------------------------------------------- hazards
  private updateHazards(dt: number) {
    const P = this.player, T = this.T;
    // the rising lava
    if (this.floodOn) for (const s of this.worms) if (s.alive && !s.boss && s.y > this.floodY + 2) this.kill(s, null, "lava");
    // falling stalactites
    if (this.def.mods.includes("drips") && P.alive) {
      this.dripT -= dt;
      if (this.dripT <= 0) {
        this.dripT = 2.6 - Math.min(1.4, this.def.d * 1.4) + this.rng.next() * 1.5;
        let pick = -1, bd = 1e9;
        T.caveProps.forEach((p, i) => { if (p.kind !== "stalactite" || p.v < 0) return; const dd = Math.abs(p.x - P.x) + Math.abs(p.y - P.y) * 0.7; if (dd < 220 && dd < bd) { bd = dd; pick = i; } });
        let x: number, y: number;
        if (pick >= 0) { x = T.caveProps[pick].x; y = T.caveProps[pick].y + 4; }
        else {
          x = P.x + this.rng.range(-90, 90); y = P.y - 30;
          let ok = false;
          for (let k = 0; k < 50; k++) { y -= 3; if (T.at(x, y) !== AIR) { ok = T.at(x, y + 3) === AIR && P.y - y > 30; break; } }
          if (!ok) { x = -1; }
          y += 5;
        }
        if (x >= 0) { this.drips.push({ x, y, vy: 0, t: 0, state: 0, prop: pick }); this.events.push({ t: "dripWarn", x, y }); }
      }
    }
    for (let i = this.drips.length - 1; i >= 0; i--) {
      const d = this.drips[i];
      d.t += dt;
      if (d.state === 0) { if (d.t > 1.1) { d.state = 1; if (d.prop >= 0) T.caveProps[d.prop].v = -1; } continue; }
      d.vy += 420 * dt; d.y += d.vy * dt;
      for (const s of this.worms) if (s.alive && !s.boss && Math.abs(s.x - d.x) < s.r + 3 && Math.abs(s.y - d.y) < s.r + 5) { if (s.power.shield > 0 || s.invuln > 0) continue; this.kill(s, null, "rock"); }
      const v = T.at(d.x, d.y + 6);
      if (v !== AIR && v !== SKYC) { this.events.push({ t: "drip", x: d.x, y: d.y }); this.drips.splice(i, 1); }
      else if (d.y > this.H) this.drips.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- top-ups
  private respawns(dt: number) {
    const P = this.player;
    this.foodT -= dt;
    if (this.foodT <= 0) { this.foodT = 0.2; if (this.food.length < this.foodTarget()) { this.spawnCrumb(true); this.spawnCrumb(true); } }
    this.elixT -= dt;
    if (this.elixT <= 0) {
      this.elixT = 8 + this.rng.next() * 6;
      if (this.picks.filter((p) => p.kind === "elixir").length < 3) {
        const p = this.T.find(AIR, this.rng, P.y - 260, P.y + 260, 20, this.W - 20, 20);
        if (p) { const ex = this.rng.pick(ELIXIRS); this.picks.push({ kind: "elixir", x: p.x, y: p.y, ex, col: "#fff", t: 0 }); }
      }
    }
    this.coinT -= dt;
    if (this.coinT <= 0) { this.coinT = 11 + this.rng.next() * 6; if (this.picks.filter((p) => p.kind === "coin").length < 14) this.coinTrail(); }
    this.rivalT -= dt;
    if (this.rivalT <= 0) {
      this.rivalT = 2.5 + this.rng.next() * 3;
      const alive = this.worms.filter((s) => s.alive && !s.player && !s.boss).length;
      if (alive < this.def.rivals) this.spawnRival();
    }
  }

  /** after the player's crash: a safe spot close by, or a restart when out of hearts */
  respawnPlayer(): "respawn" | "restart" {
    if (this.hearts <= 0) return "restart";
    const P = this.player, T = this.T, r = this.rng;
    let x = P.x, y = Math.min(P.y, this.floodY - 80);
    let found = false;
    for (let k = 0; k < 60 && !found; k++) {
      const tx = clamp(x + r.range(-60, 60), 20, this.W - 20), ty = clamp(y - k * 4 + r.range(-20, 20), T.surfAt(tx) + 14, this.H - 20);
      if (T.at(tx, ty) !== SOIL && T.at(tx, ty) !== AIR) continue;
      if (T.lavaNear(tx, ty, 26) || this.bodyNear(tx, ty, 34, P) >= 0) continue;
      x = tx; y = ty; found = true;
    }
    if (!found) { x = T.spawn.x; y = T.spawn.y; }
    T.carve(x, y, 9, true, true);
    P.place(x, y, -Math.PI / 2, Math.max(START_LEN, P.len * 0.5));
    P.invuln = 2.6;
    if (P.hero.perk === "royal") P.power.shield = 6;
    return "respawn";
  }
}

export { AIR, LAVA, ROCK, SKY, SKYC, SOIL };
