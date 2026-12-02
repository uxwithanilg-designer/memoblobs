// Chomp Reef — the simulation, on the plane of the reef (x across, y up: the surface is y = 0, the floor is below).
// You eat fish smaller than you and grow through eight sizes; fish bigger than you eat you. Around you the sea is
// kept alive: schools of tiny fish, prey that flee when you come close, and hunters bigger than you that chase you.
// Every stage has a goal (pearls in clams, chests, rings, babies to lead home, a boss…) and its sea's hazards.
// Plain data and fixed steps; the 3D renderer and the session read it, nothing here draws.
import { Rng, angDiff, clamp, hash, lerp } from "./core";
import { LANDS, type Land } from "./lands";
import { HEROES, SPECIES, type Ability, type Hero } from "./species";
import { TIERS, type StageDef } from "./stages";

export const MAX_FISH = 96;
const XP_NEED = (t: number) => Math.round(22 * Math.pow(t, 1.55));

export interface Fish {
  id: number; sp: string; size: number;
  x: number; y: number; vx: number; vy: number;
  face: number; yaw: number; pitch: number; phase: number;
  role: "school" | "prey" | "peer" | "hunter";
  mode: "wander" | "flee" | "chase" | "follow";
  tx: number; ty: number; t: number;
  stun: number; frozen: number; caught: number;
  leader: Fish | null; ox: number; oy: number;
  alive: boolean; chomp: number; lure: number;
}
export interface Player {
  hero: Hero; x: number; y: number; vx: number; vy: number;
  size: number; tier: number; xp: number;
  face: number; yaw: number; pitch: number; phase: number;
  alive: boolean; deadT: number; invuln: number; chomp: number;
  cd: number; active: number; ability: Ability;
  /** dash / charge speed burst */
  burst: number;
}
export interface Boss { f: Fish; hp: number; max: number; state: "roam" | "aim" | "charge" | "stunned" | "tired"; t: number; dx: number; dy: number; name: string; hurt: number }
export type WorldEvent =
  | { t: "eat"; x: number; y: number; size: number; player: boolean; combo: number }
  | { t: "tierUp"; tier: number } | { t: "hurt"; x: number; y: number; cause: string } | { t: "dead"; x: number; y: number; cause: string }
  | { t: "pearl"; x: number; y: number } | { t: "clam"; x: number; y: number } | { t: "chest"; x: number; y: number } | { t: "coin"; x: number; y: number }
  | { t: "ring"; x: number; y: number; n: number } | { t: "ringsReset" } | { t: "baby"; x: number; y: number } | { t: "deliver"; n: number; x: number; y: number }
  | { t: "wave"; n: number } | { t: "frenzyReset" } | { t: "ability"; k: Ability; x: number; y: number }
  | { t: "bossAim"; x: number; y: number } | { t: "bossCharge"; x: number; y: number } | { t: "bossStun"; x: number; y: number } | { t: "bossHit"; x: number; y: number; hp: number } | { t: "bossDown"; x: number; y: number }
  | { t: "sting"; x: number; y: number } | { t: "boom"; x: number; y: number } | { t: "hooked"; x: number; y: number } | { t: "near" } | { t: "goal" };

export class World {
  def: StageDef; land: Land; sea: Land; rng: Rng;
  W: number; H: number;
  player: Player;
  fish: Fish[] = [];
  boss: Boss | null = null;
  pearls: { x: number; y: number; vy: number; t: number }[] = [];
  coins: { x: number; y: number; t: number }[] = [];
  clams: { x: number; y: number; open: boolean; t: number }[] = [];
  chests: { x: number; y: number; open: boolean }[] = [];
  babies: { x: number; y: number; following: boolean; saved: boolean; t: number }[] = [];
  train: { x: number; y: number; following: boolean; saved: boolean; t: number }[] = [];
  home = { x: 0, y: 0 };
  rings: { x: number; y: number; done: boolean }[] = []; ringI = 0; ringT = 0;
  beacon = { x: 0, y: 0 };
  jellies: { x: number; y: number; vy: number; t: number; hy: number }[] = [];
  urchins: { x: number; y: number }[] = [];
  mines: { x: number; y: number; ay: number; t: number; gone: number }[] = [];
  hooks: { x: number; y: number; top: number; t: number; state: 0 | 1 | 2; caught: Fish | null; cd: number }[] = [];
  currents: { x0: number; x1: number; y0: number; y1: number; v: number }[] = [];
  vents: { x: number; y: number }[] = [];
  net = { x: -100, dir: 1, t: 8, on: false, y0: 0, y1: 0 };
  pillars: { x: number; w: number; h: number }[] = [];
  t = 0; progress = 0; done = false;
  hearts = 3; maxHearts = 3;
  combo = 0; comboT = 0; bestCombo = 0;
  frenzyT = 0; waveT = 12; waveN = 0;
  maxDepth = 0;
  coinsGot = 0;
  events: WorldEvent[] = [];
  auto = false; immortal = false;
  private nextId = 1;
  private spawnT = 0; private floorA: number; private floorB: number; private floorC: number;

  constructor(def: StageDef, heroI: number, salt = 0) {
    this.def = def; this.land = LANDS[def.land]; this.sea = LANDS[def.land2];
    this.rng = new Rng(hash(def.n, 0xf15, salt));
    this.W = def.W; this.H = def.H;
    const r = this.rng;
    this.floorA = r.next() * 6; this.floorB = r.next() * 6; this.floorC = r.next() * 6;
    const hero = HEROES[heroI];
    const startTier = def.goal === "boss" ? 3 : 1;
    this.player = { hero, x: def.W / 2, y: -def.H * 0.35, vx: 0, vy: 0, size: TIERS[startTier - 1], tier: startTier, xp: 0, face: 1, yaw: 0, pitch: 0, phase: 0, alive: true, deadT: 0, invuln: 2, chomp: 0, cd: 0, active: 0, ability: hero.ability, burst: 0 };
    if (hero.ability === "shell") this.maxHearts = this.hearts = 4;
    this.setup();
  }

  // ---------------------------------------------------------------- the sea floor
  /** the floor's height at x (y, negative) */
  floor(x: number): number {
    let y = -this.H + 2.5 + Math.sin(x * 0.045 + this.floorA) * 3 + Math.sin(x * 0.13 + this.floorB) * 1.2 + Math.sin(x * 0.31 + this.floorC) * 0.4;
    for (const p of this.pillars) { const d = Math.abs(x - p.x); if (d < p.w) y = Math.max(y, -this.H + p.h * (1 - (d / p.w) ** 4)); }
    return y;
  }

  private setup() {
    const r = this.rng, d = this.def, P = this.player;
    if (d.goal === "boss") for (let i = 0; i < 5; i++) this.pillars.push({ x: (d.W * (i + 0.5)) / 5 + r.range(-6, 6), w: r.range(3, 5), h: r.range(d.H * 0.45, d.H * 0.75) });
    // the goal's things
    switch (d.goal) {
      case "pearls": for (let i = 0; i < d.target + 4; i++) { const x = r.range(12, d.W - 12); this.clams.push({ x, y: this.floor(x) + 0.5, open: false, t: 0 }); } break;
      case "treasure": for (let i = 0; i < d.target + 1; i++) { const x = ((i + r.range(0.2, 0.8)) / (d.target + 1)) * (d.W - 30) + 15; this.chests.push({ x, y: this.floor(x) + 0.8, open: false }); } break;
      case "rescue": {
        this.home = { x: r.chance(0.5) ? 14 : d.W - 14, y: 0 }; this.home.y = this.floor(this.home.x) + 1.5;
        for (let i = 0; i < d.target + 1; i++) { const x = r.range(20, d.W - 20); this.babies.push({ x, y: r.range(this.floor(x) + 3, -6), following: false, saved: false, t: r.next() * 5 }); }
        break;
      }
      case "rings": {
        let x = P.x, y = P.y;
        for (let i = 0; i < d.target; i++) {
          x = clamp(x + (r.chance(0.5) ? -1 : 1) * r.range(18, 34), 10, d.W - 10);
          y = clamp(y + r.range(-14, 14), this.floor(x) + 5, -5);
          this.rings.push({ x, y, done: false });
        }
        this.ringT = d.time + 6;
        break;
      }
      case "deep": { this.beacon.x = r.range(d.W * 0.3, d.W * 0.7); this.beacon.y = this.floor(this.beacon.x) + 2; P.y = -4; break; }
      case "boss": this.spawnBoss(); break;
    }
    // hazards
    const m = new Set(d.mods);
    if (m.has("jelly")) for (let i = 0; i < Math.round(d.W / 26 + d.d * 6); i++) { const x = r.range(10, d.W - 10), y = r.range(this.floor(x) + 4, -4); this.jellies.push({ x, y, vy: 0, t: r.next() * 6, hy: y }); }
    if (m.has("urchin")) for (let i = 0; i < Math.round(d.W / 14); i++) { const x = r.range(6, d.W - 6); this.urchins.push({ x, y: this.floor(x) + 0.4 }); }
    if (m.has("mines")) for (let i = 0; i < Math.round(d.W / 34 + d.d * 4); i++) { const x = r.range(10, d.W - 10); this.mines.push({ x, y: r.range(this.floor(x) + 6, -8), ay: this.floor(x), t: r.next() * 6, gone: 0 }); }
    if (m.has("hooks")) for (let i = 0; i < 3 + Math.round(d.d * 3); i++) this.hooks.push({ x: r.range(10, d.W - 10), y: -2, top: 0, t: r.next() * 4, state: 0, caught: null, cd: r.range(1, 6) });
    if (m.has("current")) for (let i = 0; i < 2 + Math.round(d.W / 120); i++) { const y0 = r.range(-d.H + 8, -10), h = r.range(4, 7), x0 = r.range(0, d.W - 60); this.currents.push({ x0, x1: x0 + r.range(40, 90), y0, y1: y0 + h, v: (r.chance(0.5) ? -1 : 1) * r.range(5, 9) }); }
    if (m.has("vents")) for (let i = 0; i < Math.round(d.W / 30); i++) { const x = r.range(8, d.W - 8); this.vents.push({ x, y: this.floor(x) }); }
    if (m.has("nets")) { this.net.on = true; this.net.t = 14; }
    // the first crowd
    for (let i = 0; i < 40; i++) this.spawn(true);
    this.coinTrail();
  }
  private spawnBoss() {
    const d = this.def, b = d.boss!;
    const size = b.tier === 2 ? 11 : 9;
    const f = this.makeFish(b.species, size, this.W / 2 + 30, -this.H * 0.5, "hunter");
    this.fish.push(f);
    this.boss = { f, hp: b.hp, max: b.hp, state: "roam", t: 3, dx: 0, dy: 0, name: b.name, hurt: 0 };
  }
  private makeFish(sp: string, size: number, x: number, y: number, role: Fish["role"]): Fish {
    const r = this.rng;
    return { id: this.nextId++, sp, size, x, y, vx: 0, vy: 0, face: r.chance(0.5) ? 1 : -1, yaw: 0, pitch: 0, phase: r.next() * 6, role, mode: "wander", tx: x, ty: y, t: r.next() * 3, stun: 0, frozen: 0, caught: 0, leader: null, ox: 0, oy: 0, alive: true, chomp: 0, lure: 0 };
  }
  /** a species of this sea that suits a size (falls back to the closest) */
  private speciesFor(size: number, wantSchool: boolean): string {
    const list = this.land.species.filter((s) => SPECIES[s] && !!SPECIES[s].school === wantSchool);
    const pool = list.length ? list : this.land.species;
    let best = pool[0], bd = 1e9;
    for (const s of pool) { const sp = SPECIES[s]; const mid = (sp.size[0] + sp.size[1]) / 2; const dd = Math.abs(Math.log(mid / size)) + this.rng.next() * 0.35; if (dd < bd) { bd = dd; best = s; } }
    return best;
  }
  /** keep the sea round you alive: schools, prey, peers and hunters */
  private spawn(initial = false) {
    const P = this.player, r = this.rng, d = this.def;
    if (this.fish.filter((f) => f.alive).length >= MAX_FISH - 10) return;
    const counts = { school: 0, prey: 0, peer: 0, hunter: 0 };
    for (const f of this.fish) if (f.alive && f !== this.boss?.f) counts[f.role]++;
    const want = { school: 4, prey: 22 + Math.round(d.d * 6), peer: 4, hunter: d.hunters + (d.goal === "survive" ? 2 : 0) };
    let role: Fish["role"] = "prey";
    if (counts.school < want.school) role = "school"; else if (counts.hunter < want.hunter && !initial) role = "hunter"; else if (counts.prey < want.prey) role = "prey"; else if (counts.peer < want.peer) role = "peer"; else if (counts.hunter < want.hunter) role = "hunter"; else return;
    // where: off screen, in the water
    const side = r.chance(0.5) ? -1 : 1;
    const x = clamp(P.x + side * (initial ? r.range(4, 34) : r.range(16, 34)), 3, this.W - 3);
    const fl = this.floor(x);
    const y = clamp(P.y + r.range(-20, 20), fl + 1.5, -1.5);
    const ps = P.size;
    if (role === "school") {
      const size = Math.min(ps * 0.6, r.range(0.36, 0.6));
      const sp = this.speciesFor(size, true);
      const lead = this.makeFish(sp, size, x, y, "school");
      this.fish.push(lead);
      for (let i = 0; i < r.int(6, 10); i++) { const f = this.makeFish(sp, size * r.range(0.85, 1.1), x + r.range(-2, 2), y + r.range(-1.5, 1.5), "school"); f.leader = lead; f.ox = r.range(-2.4, 2.4); f.oy = r.range(-1.4, 1.4); this.fish.push(f); }
      return;
    }
    let size = role === "prey" ? ps * r.range(0.35, 0.82) : role === "peer" ? ps * r.range(0.95, 1.15) : ps * r.range(1.3, 2.3);
    size = clamp(size, 0.3, role === "hunter" ? 8 : 6.5);
    let sp = this.speciesFor(size, false);
    if (this.def.goal === "hunt" && role === "prey" && r.chance(0.35)) { sp = this.def.prey; size = Math.min(size, ps * 0.8); }
    this.fish.push(this.makeFish(sp, size, x, y, role));
  }
  private coinTrail() {
    const P = this.player, r = this.rng;
    const x0 = clamp(P.x + r.range(-30, 30), 10, this.W - 10), y0 = clamp(P.y + r.range(-10, 10), this.floor(x0) + 4, -3), a = r.range(0, Math.PI * 2);
    for (let i = 0; i < 6; i++) this.coins.push({ x: x0 + Math.cos(a) * i * 1.6, y: clamp(y0 + Math.sin(a) * i * 1.6, this.floor(x0) + 2, -2), t: i * 0.3 });
  }

  // ---------------------------------------------------------------- the step
  step(dt: number, input: { x: number; y: number; on: boolean; ability: boolean }) {
    this.t += dt;
    const P = this.player;
    if (P.alive) { if (this.auto) this.autopilot(input); this.movePlayer(dt, input); }
    this.fishAI(dt);
    this.eat();
    this.goal(dt);
    this.hazards(dt);
    // top up the sea
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnT = 0.25; this.spawn(); }
    // forget fish far away
    for (const f of this.fish) if (f.alive && f !== this.boss?.f && Math.abs(f.x - P.x) > 62) f.alive = false;
    if (this.t % 1 < dt) this.fish = this.fish.filter((f) => f.alive);
    if (this.coins.length < 4 && this.rng.chance(dt * 0.08)) this.coinTrail();
    for (const c of this.coins) c.t += dt;
  }

  private autopilot(input: { x: number; y: number; on: boolean; ability: boolean }) {
    const P = this.player;
    // with nothing to chase, cruise along just above the reef
    let tx = P.x + P.face * 10, ty = this.floor(P.x + P.face * 10) + 5 + P.size;
    const g = this.goalPoint();
    // the nearest smaller fish, away from bigger ones
    let best: Fish | null = null, bd = 1e9, danger: Fish | null = null, dd = 1e9;
    for (const f of this.fish) {
      if (!f.alive) continue;
      const d = Math.hypot(f.x - P.x, f.y - P.y);
      if (f.size < P.size * 1.05 && d < bd) { bd = d; best = f; }
      if (f.size > P.size * 1.1 && d < dd) { dd = d; danger = f; }
    }
    if (best && bd < 16) { tx = best.x; ty = best.y; }
    else if (g) { tx = g.x; ty = g.y; }
    if (danger && dd < 7) { tx = P.x - (danger.x - P.x) * 3; ty = P.y - (danger.y - P.y) * 3; }
    const dx = tx - P.x, dy = ty - P.y, l = Math.hypot(dx, dy) || 1;
    input.x = dx / l; input.y = dy / l; input.on = true;
    input.ability = !!danger && dd < 5 && P.cd <= 0;
  }
  goalPoint(): { x: number; y: number } | null {
    const P = this.player;
    const near = <T extends { x: number; y: number }>(a: T[], ok: (o: T) => boolean): T | null => { let b: T | null = null, bd = 1e9; for (const o of a) if (ok(o)) { const d = Math.abs(o.x - P.x) + Math.abs(o.y - P.y); if (d < bd) { bd = d; b = o; } } return b; };
    switch (this.def.goal) {
      case "pearls": return near(this.pearls, () => true) ?? near(this.clams, (c) => !c.open);
      case "treasure": return near(this.chests, (c) => !c.open);
      case "rescue": return this.train.length ? this.home : near(this.babies, (b) => !b.saved && !b.following);
      case "rings": return this.rings[this.ringI] ?? null;
      case "deep": return this.beacon;
      case "boss": return this.boss && this.boss.f.alive ? this.boss.f : null;
      case "hunt": return near(this.fish, (f) => f.alive && f.sp === this.def.prey && f.size < P.size);
      default: return null;
    }
  }

  private movePlayer(dt: number, input: { x: number; y: number; on: boolean; ability: boolean }) {
    const P = this.player;
    // the special move
    P.cd = Math.max(0, P.cd - dt); P.active = Math.max(0, P.active - dt); P.burst = Math.max(0, P.burst - dt);
    P.invuln = Math.max(0, P.invuln - dt); P.chomp = Math.max(0, P.chomp - dt * 4);
    if (input.ability && P.cd <= 0) this.useAbility();
    // swim
    const maxV = (7 + P.size * 1.4) * (P.burst > 0 ? (P.ability === "charge" ? 3 : 2.3) : 1) * (P.ability === "frenzy" && P.active > 0 ? 1.2 : 1) * (P.ability === "shell" && P.active > 0 ? 0.6 : 1);
    const acc = 26 + P.size * 3;
    if (input.on) { P.vx += input.x * acc * dt; P.vy += input.y * acc * dt; }
    if (P.burst > 0) { P.vx += P.face * acc * 2 * dt; }
    const sp = Math.hypot(P.vx, P.vy);
    if (sp > maxV) { P.vx *= maxV / sp; P.vy *= maxV / sp; }
    const drag = Math.pow(input.on ? 0.5 : 0.18, dt);
    P.vx *= drag; P.vy *= drag;
    this.push(P, dt);
    P.x += P.vx * dt; P.y += P.vy * dt;
    this.keepIn(P, P.size);
    if (Math.abs(P.vx) > 0.4) P.face = P.vx > 0 ? 1 : -1;
    P.yaw += angDiff(P.yaw, P.face > 0 ? 0 : Math.PI) * Math.min(1, dt * 7);
    P.pitch += (clamp(Math.atan2(P.vy, Math.abs(P.vx) + 0.5) * 0.8, -0.7, 0.7) - P.pitch) * Math.min(1, dt * 6);
    P.phase += dt * (4 + Math.hypot(P.vx, P.vy) * 0.8);
    // grow smoothly toward the tier's size
    P.size += (TIERS[P.tier - 1] - P.size) * Math.min(1, dt * 3);
    this.maxDepth = Math.max(this.maxDepth, -P.y);
  }
  private useAbility() {
    const P = this.player, H = P.hero;
    P.cd = H.cooldown;
    this.events.push({ t: "ability", k: P.ability, x: P.x, y: P.y });
    switch (P.ability) {
      case "dash": P.burst = 0.7; break;
      case "charge": P.burst = 0.8; P.active = 0.8; break;
      case "puff": P.active = 4; break;
      case "ink": P.active = 4; for (const f of this.fish) if (f.role === "hunter") { f.mode = "wander"; f.t = 4; } break;
      case "zap": for (const f of this.fish) if (f.alive && Math.hypot(f.x - P.x, f.y - P.y) < 7 + P.size) f.stun = 2.5; if (this.boss && Math.hypot(this.boss.f.x - P.x, this.boss.f.y - P.y) < 9 + P.size) this.stunBoss(1.6); break;
      case "freeze": for (const f of this.fish) if (f.alive && Math.hypot(f.x - P.x, f.y - P.y) < 8 + P.size) f.frozen = 3; break;
      case "lure": case "whirl": case "shell": case "sonar": case "golden": case "frenzy": P.active = P.ability === "golden" ? 6 : P.ability === "frenzy" || P.ability === "sonar" ? 5 : P.ability === "lure" ? 3.5 : 4; break;
    }
  }
  /** currents, vents */
  private push(o: { x: number; y: number; vx: number; vy: number }, dt: number) {
    for (const c of this.currents) if (o.x > c.x0 && o.x < c.x1 && o.y > c.y0 && o.y < c.y1) o.vx += c.v * dt * 2.2;
    for (const v of this.vents) if (Math.abs(o.x - v.x) < 1.6 && o.y < v.y + 14) o.vy += 22 * dt;
  }
  private keepIn(o: { x: number; y: number; vx: number; vy: number }, size: number) {
    const fl = this.floor(o.x) + size * 0.35 + 0.3;
    if (o.y < fl) { o.y = fl; if (o.vy < 0) o.vy *= -0.3; }
    if (o.y > -0.4 - size * 0.2) { o.y = -0.4 - size * 0.2; if (o.vy > 0) o.vy *= -0.3; }
    if (o.x < 1 + size * 0.5) { o.x = 1 + size * 0.5; o.vx = Math.abs(o.vx) * 0.5; }
    if (o.x > this.W - 1 - size * 0.5) { o.x = this.W - 1 - size * 0.5; o.vx = -Math.abs(o.vx) * 0.5; }
  }

  // ---------------------------------------------------------------- the other fish
  private fishAI(dt: number) {
    const P = this.player, r = this.rng;
    const pAlive = P.alive;
    const scary = pAlive && !(P.ability === "ink" && P.active > 0);
    for (const f of this.fish) {
      if (!f.alive) continue;
      f.chomp = Math.max(0, f.chomp - dt * 4);
      if (this.boss && f === this.boss.f) { this.bossAI(dt); continue; }
      if (f.caught > 0) continue;
      if (f.frozen > 0) { f.frozen -= dt; f.vx *= 0.9; f.vy *= 0.9; continue; }
      if (f.stun > 0) { f.stun -= dt; f.vx *= 0.92; f.vy = f.vy * 0.92 - 0.6 * dt; f.x += f.vx * dt; f.y += f.vy * dt; this.keepIn(f, f.size); continue; }
      f.t -= dt;
      const dx = P.x - f.x, dy = P.y - f.y, dist = Math.hypot(dx, dy);
      const bigger = f.size > P.size * 1.12, smaller = P.size > f.size * 1.12;
      let ax = 0, ay = 0, speed = 3 + f.size * 0.9;
      // pulled in by a lure / whirlpool
      const pull = pAlive && (P.ability === "lure" || P.ability === "whirl") && P.active > 0 && f.size < P.size && dist < 9 + P.size;
      if (pull) { ax = dx / dist; ay = dy / dist; speed *= P.ability === "whirl" ? 1.8 : 1.3; if (P.ability === "whirl") { ax += -dy / dist * 0.8; ay += dx / dist * 0.8; } }
      else if (f.role === "school" && f.leader && f.leader.alive) {
        // follow the leader in formation
        const lx = f.leader.x + f.ox * Math.max(1, f.size * 2), ly = f.leader.y + f.oy * Math.max(1, f.size * 2);
        ax = lx - f.x; ay = ly - f.y; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; speed *= Math.min(1.6, l * 0.6);
        if (scary && smaller && dist < 6) { ax -= dx / dist * 1.5; ay -= dy / dist * 1.5; speed *= 1.4; }
      } else if (scary && bigger && f.role === "hunter" && dist < 13 + f.size && f.t <= 0) {
        // hunt you: aim a little ahead of you
        f.mode = "chase";
        const lead = 0.35;
        ax = dx + P.vx * lead; ay = dy + P.vy * lead; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
        speed *= (P.ability === "sonar" && P.active > 0 ? 0.55 : 1.05) * (dist < 4 + f.size ? 1.25 : 1);
        if (dist < 4) this.events.push({ t: "near" });
      } else if (scary && smaller && dist < 6 + P.size) {
        f.mode = "flee";
        ax = -dx / dist; ay = -dy / dist; speed *= 1.35;
      } else {
        f.mode = "wander";
        if (f.t <= 0 || Math.hypot(f.tx - f.x, f.ty - f.y) < 1) {
          f.t = r.range(2, 5);
          f.tx = clamp(f.x + r.range(-16, 16), 3, this.W - 3);
          f.ty = clamp(f.y + r.range(-6, 6), this.floor(f.tx) + 1.5, -1.5);
        }
        ax = f.tx - f.x; ay = f.ty - f.y; const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l; speed *= 0.55;
      }
      // keep off the floor and surface
      if (f.y < this.floor(f.x) + 1.5 + f.size * 0.3) ay += 1;
      if (f.y > -1.2) ay -= 1;
      const acc = 8 + f.size;
      f.vx += ax * acc * dt; f.vy += ay * acc * dt;
      const sp = Math.hypot(f.vx, f.vy);
      if (sp > speed) { f.vx *= speed / sp; f.vy *= speed / sp; }
      this.push(f, dt);
      f.x += f.vx * dt; f.y += f.vy * dt;
      this.keepIn(f, f.size);
      if (Math.abs(f.vx) > 0.3) f.face = f.vx > 0 ? 1 : -1;
      f.yaw += angDiff(f.yaw, f.face > 0 ? 0 : Math.PI) * Math.min(1, dt * 5);
      f.pitch += (clamp(Math.atan2(f.vy, Math.abs(f.vx) + 0.4) * 0.7, -0.6, 0.6) - f.pitch) * Math.min(1, dt * 5);
      f.phase += dt * (4 + sp * 1.2);
    }
  }
  private bossAI(dt: number) {
    const B = this.boss!, f = B.f, P = this.player;
    B.t -= dt; B.hurt = Math.max(0, B.hurt - dt);
    const dx = P.x - f.x, dy = P.y - f.y, dist = Math.hypot(dx, dy) || 1;
    let speed = 5, ax = 0, ay = 0;
    switch (B.state) {
      case "roam": ax = dx / dist; ay = dy / dist; speed = 4.5 + this.def.d * 2; if (B.t <= 0 && dist < 30) { B.state = "aim"; B.t = 0.9; this.events.push({ t: "bossAim", x: f.x, y: f.y }); } break;
      case "aim": ax = dx / dist * 0.2; ay = dy / dist * 0.2; speed = 1; B.dx = dx / dist; B.dy = dy / dist; if (B.t <= 0) { B.state = "charge"; B.t = 1.4; this.events.push({ t: "bossCharge", x: f.x, y: f.y }); } break;
      case "charge": {
        f.vx = B.dx * (22 + this.def.d * 6); f.vy = B.dy * (22 + this.def.d * 6);
        // crashing into the floor, a pillar, the surface or the sea's edge stuns it
        const fl = this.floor(f.x + B.dx * f.size * 0.5);
        if (f.y - f.size * 0.25 < fl + 0.5 || f.y > -1.5 || f.x < f.size * 0.5 + 1.5 || f.x > this.W - f.size * 0.5 - 1.5) { this.stunBoss(3.2); break; }
        if (B.t <= 0) { B.state = "tired"; B.t = 1.2; }
        break;
      }
      case "stunned": f.vx *= 0.9; f.vy = f.vy * 0.9 - 0.4 * dt; if (B.t <= 0) { B.state = "roam"; B.t = 2.5; } break;
      case "tired": f.vx *= 0.94; f.vy *= 0.94; if (B.t <= 0) { B.state = "roam"; B.t = 2; } break;
    }
    if (B.state === "roam" || B.state === "aim") {
      f.vx += ax * 10 * dt; f.vy += ay * 10 * dt;
      const sp = Math.hypot(f.vx, f.vy); if (sp > speed) { f.vx *= speed / sp; f.vy *= speed / sp; }
    }
    f.x += f.vx * dt; f.y += f.vy * dt;
    this.keepIn(f, f.size * 0.6);
    if (Math.abs(f.vx) > 0.3 && B.state !== "stunned") f.face = f.vx > 0 ? 1 : -1;
    f.yaw += angDiff(f.yaw, f.face > 0 ? 0 : Math.PI) * Math.min(1, dt * (B.state === "charge" ? 1 : 3));
    f.pitch += (clamp(Math.atan2(f.vy, Math.abs(f.vx) + 0.4) * 0.6, -0.5, 0.5) - f.pitch) * Math.min(1, dt * 4);
    f.phase += dt * (B.state === "charge" ? 14 : B.state === "stunned" ? 1 : 5);
  }
  private stunBoss(sec: number) {
    const B = this.boss!; if (B.state === "stunned") return;
    B.state = "stunned"; B.t = sec; B.f.vx *= 0.2; B.f.vy *= 0.2;
    this.events.push({ t: "bossStun", x: B.f.x, y: B.f.y });
  }

  // ---------------------------------------------------------------- eating
  private eat() {
    const P = this.player;
    if (!P.alive) return;
    const mx = P.x + Math.cos(P.yaw) * P.size * 0.42, my = P.y + Math.sin(P.pitch) * P.size * 0.3;
    const frenzy = P.ability === "frenzy" && P.active > 0;
    const safe = P.invuln > 0 || (P.ability === "puff" && P.active > 0) || (P.ability === "shell" && P.active > 0) || this.immortal;
    for (const f of this.fish) {
      if (!f.alive || f.caught > 0) continue;
      const B = this.boss && f === this.boss.f ? this.boss : null;
      const dx = f.x - P.x, dy = f.y - P.y;
      const reach = f.size * 0.45 + P.size * 0.35;
      if (Math.abs(dx) > reach + f.size || Math.abs(dy) > reach + f.size) continue;
      if (B) { this.bossContact(B, P); continue; }
      // can I eat it?
      const edible = P.size > f.size * (frenzy ? 0.78 : 1.12) || (f.frozen > 0 && P.size > f.size * 0.85) || (P.ability === "charge" && P.active > 0 && P.size * 1.3 > f.size);
      const md = Math.hypot(f.x - mx, f.y - my);
      if (edible && md < f.size * 0.4 + P.size * 0.3) { this.gulp(f); continue; }
      // can it eat me?
      if (f.size > P.size * 1.12 && !edible && f.stun <= 0 && f.frozen <= 0) {
        const fmx = f.x + Math.cos(f.yaw) * f.size * 0.42, fmy = f.y;
        if (Math.hypot(P.x - fmx, P.y - fmy) < f.size * 0.32 + P.size * 0.3) {
          if (P.ability === "puff" && P.active > 0) { f.stun = 2; f.vx = -Math.cos(f.yaw) * 8; this.events.push({ t: "sting", x: f.x, y: f.y }); continue; }
          if (!safe) { f.chomp = 1; this.hurt("eaten"); }
        }
      }
    }
    // pearls, coins
    for (let i = this.pearls.length - 1; i >= 0; i--) { const p = this.pearls[i]; if (Math.hypot(p.x - P.x, p.y - P.y) < P.size * 0.6 + 0.8) { this.pearls.splice(i, 1); this.events.push({ t: "pearl", x: p.x, y: p.y }); if (this.def.goal === "pearls") this.addProgress(1); else this.coinsGot += 2; } }
    for (let i = this.coins.length - 1; i >= 0; i--) { const c = this.coins[i]; if (Math.hypot(c.x - P.x, c.y - P.y) < P.size * 0.6 + 0.7) { this.coins.splice(i, 1); this.coinsGot += P.ability === "golden" && P.active > 0 ? 2 : 1; this.events.push({ t: "coin", x: c.x, y: c.y }); } }
  }
  private gulp(f: Fish) {
    const P = this.player;
    f.alive = false;
    P.chomp = 1;
    const k = P.ability === "golden" && P.active > 0 ? 2 : 1;
    P.xp += Math.max(1, f.size * f.size * 10) * k;
    // combo
    this.combo = this.t - this.comboT < 1.8 ? this.combo + 1 : 1; this.comboT = this.t;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.events.push({ t: "eat", x: f.x, y: f.y, size: f.size, player: true, combo: this.combo });
    // grow a size
    while (P.tier < TIERS.length && P.xp >= XP_NEED(P.tier)) { P.xp -= XP_NEED(P.tier); P.tier++; this.events.push({ t: "tierUp", tier: P.tier }); }
    if (P.tier >= TIERS.length) P.xp = Math.min(P.xp, XP_NEED(P.tier));
    const g = this.def.goal;
    if (g === "feast") this.addProgress(1);
    else if (g === "hunt" && f.sp === this.def.prey) this.addProgress(1);
    else if (g === "combo") { this.progress = Math.max(this.progress, this.combo); if (this.progress >= this.def.target) this.finish(); }
    else if (g === "frenzy") this.addProgress(1);
    else if (g === "grow") { this.progress = P.tier; if (P.tier >= this.def.target) this.finish(); }
  }
  /** growth to the next size, 0..1 */
  growth() { const P = this.player; return P.tier >= TIERS.length ? 1 : clamp(P.xp / XP_NEED(P.tier), 0, 1); }
  private bossContact(B: Boss, P: Player) {
    const f = B.f;
    // its tail: the back third of its body
    const tx = f.x - Math.cos(f.yaw) * f.size * 0.36, ty = f.y;
    const mx = f.x + Math.cos(f.yaw) * f.size * 0.4, my = f.y;
    if (B.state === "stunned" && B.hurt <= 0 && Math.hypot(P.x - tx, P.y - ty) < f.size * 0.22 + P.size * 0.5) {
      B.hp--; B.hurt = 0.9; P.chomp = 1;
      this.events.push({ t: "bossHit", x: tx, y: ty, hp: B.hp });
      this.progress = B.max - B.hp;
      B.state = "roam"; B.t = 2.5; f.vx = Math.cos(f.yaw) * 10;
      if (B.hp <= 0) { f.alive = false; this.events.push({ t: "bossDown", x: f.x, y: f.y }); this.finish(); }
      return;
    }
    if (B.state !== "stunned" && Math.hypot(P.x - mx, P.y - my) < f.size * 0.3 + P.size * 0.35) {
      const safe = P.invuln > 0 || (P.ability === "shell" && P.active > 0) || this.immortal;
      if (P.ability === "puff" && P.active > 0) { this.stunBoss(1.5); return; }
      if (!safe) { f.chomp = 1; this.hurt("boss"); }
    }
  }
  private hurt(cause: string) {
    const P = this.player;
    // one hit at a time: two hunters biting in the same moment cost one heart
    if (this.immortal || P.invuln > 0 || !P.alive) return;
    this.hearts--;
    P.alive = false; P.deadT = 0;
    this.combo = 0;
    for (const b of this.train) b.following = false;
    this.train = [];
    this.events.push({ t: "dead", x: P.x, y: P.y, cause });
  }
  respawnPlayer(): "respawn" | "restart" {
    if (this.hearts <= 0) return "restart";
    const P = this.player;
    // a quiet spot nearby: away from the closest hunter
    let hx = 0, hy = 0, n = 0;
    for (const f of this.fish) if (f.alive && f.size > P.size && Math.hypot(f.x - P.x, f.y - P.y) < 14) { hx += f.x; hy += f.y; n++; }
    if (n) { const ax = P.x - hx / n, ay = P.y - hy / n, l = Math.hypot(ax, ay) || 1; P.x += (ax / l) * 8; P.y += (ay / l) * 6; }
    this.keepIn(P, P.size);
    P.alive = true; P.invuln = 2.6; P.vx = P.vy = 0;
    return "respawn";
  }
  private addProgress(n: number) { this.progress += n; if (this.progress >= this.def.target) this.finish(); }
  finish() { if (!this.done) { this.done = true; this.events.push({ t: "goal" }); } }

  // ---------------------------------------------------------------- the goal's things
  private goal(dt: number) {
    const P = this.player, d = this.def;
    if (!P.alive) return;
    const near = (x: number, y: number, r: number) => Math.abs(x - P.x) < r && Math.abs(y - P.y) < r && Math.hypot(x - P.x, y - P.y) < r;
    for (const c of this.clams) { c.t += dt; if (!c.open && near(c.x, c.y, P.size * 0.6 + 1.6)) { c.open = true; this.pearls.push({ x: c.x, y: c.y + 0.8, vy: 1.2, t: 0 }); this.events.push({ t: "clam", x: c.x, y: c.y }); } }
    for (const p of this.pearls) { p.t += dt; if (p.t < 2) p.y += p.vy * dt; }
    for (const c of this.chests) if (!c.open && near(c.x, c.y, P.size * 0.6 + 2)) {
      c.open = true; this.coinsGot += 5;
      for (let i = 0; i < 6; i++) this.coins.push({ x: c.x + this.rng.range(-2, 2), y: c.y + 1 + this.rng.range(0, 3), t: i * 0.2 });
      this.events.push({ t: "chest", x: c.x, y: c.y });
      if (d.goal === "treasure") this.addProgress(1);
    }
    // babies follow you in a line
    for (const b of this.babies) { b.t += dt; if (!b.saved && !b.following && near(b.x, b.y, P.size * 0.6 + 1.4)) { b.following = true; this.train.push(b); this.events.push({ t: "baby", x: b.x, y: b.y }); } }
    let lx = P.x - Math.cos(P.yaw) * P.size * 0.6, ly = P.y;
    for (const b of this.train) { const dx = b.x - lx, dy = b.y - ly, dd = Math.hypot(dx, dy); if (dd > 1.1) { b.x = lx + (dx / dd) * 1.1; b.y = ly + (dy / dd) * 1.1; } lx = b.x; ly = b.y; }
    if (this.train.length && near(this.home.x, this.home.y, 4 + P.size * 0.5)) {
      const n = this.train.length;
      for (const b of this.train) { b.saved = true; b.following = false; }
      this.train = [];
      this.events.push({ t: "deliver", n, x: this.home.x, y: this.home.y });
      if (d.goal === "rescue") this.addProgress(n);
    }
    switch (d.goal) {
      case "rings": {
        const ring = this.rings[this.ringI];
        if (ring && near(ring.x, ring.y, 2.4 + P.size * 0.3)) { ring.done = true; this.ringI++; this.ringT = d.time; this.events.push({ t: "ring", x: ring.x, y: ring.y, n: this.ringI }); this.progress = this.ringI; if (this.ringI >= this.rings.length) this.finish(); }
        else if (this.t > 4) { this.ringT -= dt; if (this.ringT <= 0) { for (const r of this.rings) r.done = false; this.ringI = 0; this.progress = 0; this.ringT = d.time + 4; this.events.push({ t: "ringsReset" }); } }
        break;
      }
      case "deep": this.progress = Math.max(this.progress, Math.min(d.target, Math.floor(this.maxDepth))); if (near(this.beacon.x, this.beacon.y, 3 + P.size * 0.5) || this.progress >= d.target) { this.progress = d.target; this.finish(); } break;
      case "survive": {
        this.progress = Math.min(d.target, this.progress + dt);
        if (this.progress >= d.target) this.finish();
        this.waveT -= dt;
        if (this.waveT <= 0) { this.waveT = 13 - d.d * 4; this.waveN++; this.events.push({ t: "wave", n: this.waveN }); for (let i = 0; i < 2 + Math.round(d.d * 2); i++) { const side = i % 2 ? 1 : -1; const f = this.makeFish(this.speciesFor(P.size * 1.7, false), P.size * this.rng.range(1.35, 1.9), clamp(P.x + side * this.rng.range(16, 22), 3, this.W - 3), clamp(P.y + this.rng.range(-6, 6), this.floor(P.x) + 2, -2), "hunter"); this.fish.push(f); } }
        break;
      }
      case "frenzy": {
        this.frenzyT += dt;
        if (this.frenzyT > d.time && !this.done) { this.frenzyT = 0; this.progress = 0; this.events.push({ t: "frenzyReset" }); }
        break;
      }
    }
  }

  // ---------------------------------------------------------------- hazards
  private hazards(dt: number) {
    const P = this.player;
    const safe = !P.alive || P.invuln > 0 || (P.ability === "shell" && P.active > 0) || this.immortal;
    const touch = (x: number, y: number, r: number) => P.alive && Math.abs(x - P.x) < r + P.size && Math.abs(y - P.y) < r + P.size && Math.hypot(x - P.x, y - P.y) < r + P.size * 0.35;
    for (const j of this.jellies) {
      j.t += dt; j.y = j.hy + Math.sin(j.t * 0.6) * 2.5; j.x += Math.sin(j.t * 0.3) * dt * 0.4;
      if (!safe && touch(j.x, j.y, 0.9) && !(P.ability === "puff" && P.active > 0)) { this.events.push({ t: "sting", x: j.x, y: j.y }); this.hurt("jelly"); }
    }
    for (const u of this.urchins) if (!safe && touch(u.x, u.y, 0.8) && !(P.ability === "puff" && P.active > 0)) { this.events.push({ t: "sting", x: u.x, y: u.y }); this.hurt("urchin"); }
    for (const m of this.mines) {
      m.t += dt; if (m.gone > 0) { m.gone -= dt; continue; }
      if (touch(m.x, m.y + Math.sin(m.t) * 0.3, 1)) { m.gone = 12; this.events.push({ t: "boom", x: m.x, y: m.y }); if (!safe) this.hurt("mine"); }
    }
    for (const h of this.hooks) {
      h.t += dt;
      if (h.state === 0) { h.cd -= dt; if (h.cd <= 0) { h.state = 1; h.x = clamp(P.x + this.rng.range(-14, 14), 6, this.W - 6); h.y = -2; h.t = 0; } }
      else if (h.state === 1) {
        h.y = Math.max(this.floor(h.x) + 3, -2 - h.t * 6);
        if (h.t > 7) { h.state = 2; h.t = 0; }
        if (!safe && touch(h.x, h.y - 0.6, 0.5)) { this.events.push({ t: "hooked", x: h.x, y: h.y }); this.hurt("hook"); h.state = 2; h.t = 0; }
        for (const f of this.fish) if (f.alive && !h.caught && f.size < 2 && Math.abs(f.x - h.x) < 0.7 && Math.abs(f.y - h.y) < 0.7) { h.caught = f; f.caught = 1; h.state = 2; h.t = 0; }
      } else {
        h.y += dt * 12;
        if (h.caught) { h.caught.x = h.x; h.caught.y = h.y - 0.6; }
        if (h.y > 0) { if (h.caught) h.caught.alive = false; h.caught = null; h.state = 0; h.cd = this.rng.range(3, 8); }
      }
    }
    if (this.net.on) {
      const n = this.net;
      n.t -= dt;
      if (n.t <= 0 && n.x < -50) { n.dir = this.rng.chance(0.5) ? 1 : -1; n.x = P.x - n.dir * 40; n.y0 = clamp(P.y - 7, this.floor(P.x) + 1, -1); n.y1 = Math.min(-0.5, n.y0 + 14); n.t = 0; }
      if (n.x > -50) {
        n.x += n.dir * 9 * dt;
        if (!safe && P.size < 3 && Math.abs(n.x - P.x) < 0.8 && P.y > n.y0 && P.y < n.y1) { this.events.push({ t: "hooked", x: P.x, y: P.y }); this.hurt("net"); }
        for (const f of this.fish) if (f.alive && f.size < 2.5 && Math.abs(n.x - f.x) < 0.6 && f.y > n.y0 && f.y < n.y1) f.alive = false;
        if (Math.abs(n.x - P.x) > 60) { n.x = -100; n.t = 12 + this.rng.range(0, 8); }
      }
    }
  }
}

export { lerp };
