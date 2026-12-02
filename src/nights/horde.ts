// Last Block Standing — the horde. A pool of zombies, each drawn by its look's instanced rig, walking the arena's
// flow field toward whatever they want (you, the van you're guarding, a survivor you're walking out, Pip's dummy),
// shoving each other apart (a spatial hash), clawing when they reach it — and each kind with its own trick: runners
// sprint, crawlers drag themselves along the floor, brutes and tanks hit like trucks and slam the ground, spitters
// lob acid, boomers burst, riot ones shrug off body shots, screamers rile up the crowd and leapers pounce. Fire burns
// them, frost slows then freezes them solid, lightning stuns them. They rise out of the ground or pour in through the
// gates. Elites glow and have names. The boss is here too: a giant of the same kit with a handful of moves.
// Nothing is allocated per frame.
import * as THREE from "three";
import { RigBatch, newPose, poseReset, poseShamble, poseSprint, poseCrawl, poseClaw, poseFlinch, poseDie, poseRise, type Pose, type Blobs } from "./rig";
import { bossParts, zombieLook, zombieParts } from "./models";
import { BOSSES, ZOMBIES, eliteName, type ZDef, type ZType, type BossDef } from "./zombies";
import { sfxAt } from "./sound";
import type { World } from "./worlds";
import type { StagePlan } from "./stages";
import type { Arena } from "./arena";
import type { Fx } from "./fx";
import { angleTo, clamp, damp } from "./util";

export type ZState = "rise" | "walk" | "attack" | "leap" | "spit" | "dead";
export interface Zombie {
  alive: boolean; dead: boolean; id: number; type: ZType; def: ZDef; batch: RigBatch;
  x: number; y: number; z: number; vx: number; vz: number; vy: number; yaw: number; s: number; r: number;
  hp: number; maxHp: number; state: ZState; t: number; cd: number; ph: number; seed: number; speed: number; dmg: number;
  hit: number; burn: number; burnDps: number; chill: number; frozen: number; stun: number; buff: number; flinch: number;
  elite: string | null; noHead: boolean; dieDir: number; gib: boolean; lx: number; lz: number;
  skin: string; cloth: string; coins: number; objPref: number; wander: number;
}
export interface Boss {
  on: boolean; def: BossDef; name: string; batch: RigBatch; x: number; z: number; y: number; yaw: number; hp: number; maxHp: number;
  move: string; t: number; cd: number; ph: number; hit: number; tx: number; tz: number; dead: number; summonT: number; skin: string;
}
export interface Ctx {
  arena: Arena; fx: Fx; plan: StagePlan; attract: boolean; slow: number; now: number;
  hero: { x: number; y: number; z: number; hp: number; down: boolean };
  hurtHero(dmg: number, fx: number, fz: number, big: boolean): void;
  /** the thing being defended this phase (null when none) */
  obj: { x: number; z: number; r: number; hp: number } | null; hurtObj(dmg: number): void;
  /** a survivor near (x, z) within r, if any */
  survivorNear(x: number, z: number, r: number): { x: number; z: number } | null; hurtSurvivor(x: number, z: number, dmg: number): void;
  decoy: { x: number; z: number } | null;
  enemyShot(kind: "acid" | "boulder", x: number, y: number, z: number, tx: number, tz: number, dmg: number): void;
  killed(z: Zombie, how: "shot" | "head" | "blast" | "burn" | "melee"): void;
  bossDown(): void; bossMinion(type: ZType, x: number, z: number): void;
}

const _p: Pose = newPose();
const _dir = { x: 0, z: 0 };
const HASH = 2.5, HN = 44; // spatial hash: 2.5 m cells over ±55 m
const TMPC = new THREE.Color();

export class Horde {
  readonly list: Zombie[] = [];
  readonly cap: number;
  boss: Boss | null = null;
  private batches = new Map<string, RigBatch>();
  private world: World | null = null;
  private hashHead = new Int32Array(HN * HN); private hashNext: Int32Array;
  private ids = 0;
  alive = 0;
  constructor(private scene: THREE.Scene, private mat: THREE.Material, phone: boolean, private shadows: boolean) {
    this.cap = phone ? 40 : 64;
    this.hashNext = new Int32Array(this.cap);
    for (let i = 0; i < this.cap; i++) this.list.push(this.blank());
  }
  private blank(): Zombie {
    return { alive: false, dead: false, id: 0, type: "walker", def: ZOMBIES.walker, batch: null as unknown as RigBatch, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, s: 1, r: 0.4,
      hp: 0, maxHp: 1, state: "walk", t: 0, cd: 0, ph: 0, seed: 0, speed: 1, dmg: 1, hit: 0, burn: 0, burnDps: 0, chill: 0, frozen: 0, stun: 0, buff: 0, flinch: 0,
      elite: null, noHead: false, dieDir: -1, gib: false, lx: 0, lz: 0, skin: "#8FCB6A", cloth: "#3A6FD0", coins: 1, objPref: 0, wander: 0 };
  }
  /** a new stage's horde: dress them for this world */
  setWorld(w: World, plan: StagePlan) {
    this.clear();
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    this.world = plan.skin === w.id ? w : w; // the look's world is picked per spawn (remix stages use another world's horde)
    void plan;
  }
  private batchFor(type: ZType, variant: number, w: World): RigBatch {
    const key = `${type}:${variant}:${w.id}`;
    let b = this.batches.get(key);
    if (!b) {
      const def = ZOMBIES[type];
      b = new RigBatch(zombieParts(zombieLook(type, w, variant, def.build)), type === "tank" || type === "brute" ? 8 : this.cap, this.mat, this.shadows);
      b.addTo(this.scene); this.batches.set(key, b);
    }
    return b;
  }
  clear() { for (const z of this.list) { z.alive = false; z.dead = false; } this.alive = 0; if (this.boss) { this.boss.batch.dispose(); this.boss = null; } }
  dispose() { this.clear(); for (const b of this.batches.values()) b.dispose(); this.batches.clear(); }

  spawn(type: ZType, x: number, z: number, plan: StagePlan, skin: World, o: { rise?: boolean; elite?: boolean; hpK?: number } = {}): Zombie | null {
    let slot: Zombie | null = null;
    for (const c of this.list) if (!c.alive && !c.dead) { slot = c; break; }
    if (!slot) for (const c of this.list) if (c.dead && c.t > 0.8) { slot = c; break; }
    if (!slot) return null;
    const def = ZOMBIES[type], seed = Math.random();
    const variant = type === "walker" || type === "runner" ? (seed < 0.5 ? 0 : 1) : 0;
    const zz = slot;
    zz.alive = true; zz.dead = false; zz.id = ++this.ids; zz.type = type; zz.def = def; zz.batch = this.batchFor(type, variant, skin);
    const elite = !!o.elite;
    zz.x = x; zz.z = z; zz.y = 0; zz.vx = 0; zz.vz = 0; zz.vy = 0; zz.yaw = Math.atan2(-x, -z); zz.seed = seed; zz.ph = seed * 10;
    zz.s = def.scale * (elite ? 1.35 : 1) * (plan.mods.includes("giants") ? 1.25 : 1) * (0.94 + seed * 0.12);
    zz.r = def.radius * (zz.s / def.scale);
    zz.maxHp = Math.round(def.hp * plan.hpK * (o.hpK ?? 1) * (elite ? 7 : 1)); zz.hp = zz.maxHp;
    zz.speed = def.speed * plan.speedK * (0.88 + seed * 0.24) * (elite ? 1.1 : 1);
    zz.dmg = def.dmg * plan.dmgK * (elite ? 1.6 : 1);
    zz.state = o.rise ? "rise" : "walk"; zz.t = 0; zz.cd = 0.6 + seed; zz.hit = 0; zz.burn = 0; zz.burnDps = 0; zz.chill = 0; zz.frozen = 0; zz.stun = 0; zz.buff = 0; zz.flinch = 0;
    zz.elite = elite ? eliteName(Math.floor(Math.random() * 320)) : null; zz.noHead = false; zz.dieDir = -1; zz.gib = false;
    zz.skin = skin.zombie.skin[0]; zz.cloth = skin.zombie.cloth[(variant + type.length) % skin.zombie.cloth.length];
    zz.coins = def.coins * (elite ? 25 : 1); zz.objPref = Math.random(); zz.wander = 0;
    this.alive++;
    if (o.rise) { this.ctxFx?.chunks(x, 0.1, z, 8, skin.ground[0], 3, 0.18); sfxAt("crawl", x, 0.5, z); }
    return zz;
  }
  private ctxFx: Fx | null = null;

  // ---------------------------------------------------------------- the boss
  spawnBoss(w: World, plan: StagePlan, x: number, z: number) {
    if (this.boss) this.boss.batch.dispose();
    const def = BOSSES[w.boss.kind];
    const batch = new RigBatch(bossParts(def.kind, w), 1, this.mat, this.shadows); batch.addTo(this.scene);
    const hp = Math.round(def.hp * (0.8 + plan.d * 3.4) * (plan.remix ? 1.3 : 1));
    this.boss = { on: true, def, name: w.boss.name, batch, x, z, y: 0, yaw: Math.atan2(-x, -z), hp, maxHp: hp, move: "intro", t: 0, cd: 3, ph: 0, hit: 0, tx: 0, tz: 0, dead: 0, summonT: 8, skin: w.boss.color };
    return this.boss;
  }

  // ---------------------------------------------------------------- per frame
  update(dt: number, c: Ctx) {
    this.ctxFx = c.fx;
    const zdt = dt * c.slow;
    // spatial hash of the living
    this.hashHead.fill(-1);
    for (let i = 0; i < this.list.length; i++) {
      const z = this.list[i]; if (!z.alive) continue;
      const hi = clamp(Math.floor(z.x / HASH + HN / 2), 0, HN - 1), hj = clamp(Math.floor(z.z / HASH + HN / 2), 0, HN - 1), h = hj * HN + hi;
      this.hashNext[i] = this.hashHead[h]; this.hashHead[h] = i;
    }
    const hero = c.hero;
    const heroField = c.arena.field(0, hero.x, hero.z, c.now);
    const obj = c.obj, objField = obj ? c.arena.field(1, obj.x, obj.z, c.now) : null;
    const decoy = c.decoy, decoyField = decoy ? c.arena.field(2, decoy.x, decoy.z, c.now) : null;
    let alive = 0;
    for (let i = 0; i < this.list.length; i++) {
      const z = this.list[i];
      if (z.dead) { z.t += dt; continue; }
      if (!z.alive) continue;
      alive++;
      z.t += zdt; z.hit = Math.max(0, z.hit - dt * 6); z.flinch = Math.max(0, z.flinch - dt * 5); z.buff = Math.max(0, z.buff - zdt);
      // burning, freezing, stunned
      if (z.burn > 0) { z.burn -= dt; z.hp -= z.burnDps * dt; if (Math.random() < dt * 10) c.fx.flame(z.x, z.y + 1.2 * z.s, z.z, 0.35 * z.s); if (z.hp <= 0) { this.kill(z, c, "burn", 0, 0); continue; } }
      if (z.chill > 0) z.chill -= dt;
      if (z.frozen > 0) { z.frozen -= dt; continue; }
      if (z.stun > 0) { z.stun -= dt; if (Math.random() < dt * 8) c.fx.spark(z.x, z.y + 1.4 * z.s, z.z, 2, "#9AE8FF", 3); continue; }
      const def = z.def;
      // what does it want?
      let tx = hero.x, tz = hero.z, tr = 0.45, f = heroField, kind = 0;
      if (decoy && decoyField) { tx = decoy.x; tz = decoy.z; tr = 0.5; f = decoyField; kind = 3; }
      else if (obj && objField && z.objPref < 0.55) { tx = obj.x; tz = obj.z; tr = obj.r; f = objField; kind = 1; }
      else { const s = c.survivorNear(z.x, z.z, 7); if (s) { tx = s.x; tz = s.z; tr = 0.4; kind = 2; } }
      if (c.attract) { tx = 0; tz = 0; tr = 1.5; kind = 0; }
      const dx = tx - z.x, dz = tz - z.z, dist = Math.hypot(dx, dz);
      const reach = def.reach * (z.s / def.scale) + tr;
      if (z.state === "rise") { if (z.t > 1.1) { z.state = "walk"; z.t = 0; } continue; }
      if (z.state === "attack") {
        z.yaw += angleTo(z.yaw, Math.atan2(dx, dz)) * Math.min(1, zdt * 8);
        const wind = 0.38 / Math.max(0.6, def.atk);
        if (z.t >= wind && z.cd > -1) {
          z.cd = -2; // struck
          if (dist <= reach + 0.5 && !c.attract) {
            if (kind === 0 && !hero.down) c.hurtHero(z.dmg, z.x, z.z, z.type === "tank" || z.type === "brute");
            else if (kind === 1) c.hurtObj(z.dmg * 1.6);
            else if (kind === 2) c.hurtSurvivor(tx, tz, z.dmg);
            sfxAt("claw", z.x, 1, z.z, { gain: 0.9 });
            if (z.type === "tank" && !c.attract) { c.fx.ring(z.x, z.z, 5, "#E8C890", 0.4); c.fx.chunks(z.x, 0.2, z.z, 10, "#8A7A6A", 5); }
          }
        }
        if (z.t >= wind + 0.35 / Math.max(0.6, def.atk)) { z.state = "walk"; z.t = 0; z.cd = 1 / def.atk * (0.7 + Math.random() * 0.5); }
        continue;
      }
      if (z.state === "leap") {
        const k = Math.min(1, z.t / 0.7);
        z.x = z.lx + (z.vx - z.lx) * k; z.z = z.lz + (z.vz - z.lz) * k; z.y = Math.sin(k * Math.PI) * 2.6;
        if (k >= 1) {
          z.y = 0; z.state = "walk"; z.t = 0; z.cd = 1.2;
          c.fx.ring(z.x, z.z, 2.5, "#C8C8B0", 0.3); sfxAt("land", z.x, 0, z.z);
          if (!c.attract && Math.hypot(hero.x - z.x, hero.z - z.z) < 1.8) c.hurtHero(z.dmg * 1.3, z.x, z.z, true);
        }
        continue;
      }
      if (z.state === "spit") {
        z.yaw += angleTo(z.yaw, Math.atan2(dx, dz)) * Math.min(1, zdt * 8);
        if (z.t > 0.45 && z.cd > -1) { z.cd = -2; if (!c.attract) c.enemyShot("acid", z.x, 1.6 * z.s, z.z, tx, tz, def.spit!.dmg * c.plan.dmgK); sfxAt("spit", z.x, 1.4, z.z); }
        if (z.t > 0.8) { z.state = "walk"; z.t = 0; z.cd = def.spit!.cd * (0.8 + Math.random() * 0.4); }
        continue;
      }
      // walking
      z.cd -= zdt;
      if (z.type === "boomer" && kind === 0 && dist < 1.8 && !c.attract) { this.kill(z, c, "blast", dx / (dist || 1), dz / (dist || 1)); continue; }
      if (dist <= reach) { if (z.cd <= 0) { z.state = "attack"; z.t = 0; z.cd = 0; } }
      else if (def.spit && dist < def.spit.range && dist > 5 && z.cd <= 0 && !c.attract) { z.state = "spit"; z.t = 0; z.cd = 0; }
      else if (def.leap && dist < def.leap && dist > 3.5 && z.cd <= 0 && !c.attract) { z.state = "leap"; z.t = 0; z.lx = z.x; z.lz = z.z; z.vx = tx - dx / dist * 0.8; z.vz = tz - dz / dist * 0.8; sfxAt("leap", z.x, 1, z.z); }
      if (def.scream && z.cd <= 0 && dist < 22 && Math.random() < zdt * 0.12) { this.scream(z, c); z.cd = 3; }
      if (z.state !== "walk") continue;
      // steer: straight at it when close, else follow the field
      let sx = 0, sz = 0;
      if (dist < 5 || kind === 2 || c.attract) { sx = dx / (dist || 1); sz = dz / (dist || 1); }
      else if (c.arena.steer(f, z.x, z.z, _dir)) { sx = _dir.x; sz = _dir.z; }
      else { sx = dx / (dist || 1); sz = dz / (dist || 1); }
      // shove the neighbours
      const hi = clamp(Math.floor(z.x / HASH + HN / 2), 0, HN - 1), hj = clamp(Math.floor(z.z / HASH + HN / 2), 0, HN - 1);
      let px = 0, pz = 0;
      for (let oj = -1; oj <= 1; oj++) for (let oi = -1; oi <= 1; oi++) {
        const ci = hi + oi, cj = hj + oj; if (ci < 0 || cj < 0 || ci >= HN || cj >= HN) continue;
        for (let k = this.hashHead[cj * HN + ci]; k !== -1; k = this.hashNext[k]) {
          if (k === i) continue;
          const o = this.list[k]; const ox = z.x - o.x, oz = z.z - o.z, d2 = ox * ox + oz * oz, rr = z.r + o.r + 0.12;
          if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), push = (rr - d) / rr; px += ox / d * push; pz += oz / d * push; }
        }
      }
      let sp = z.speed * (z.chill > 0 ? 0.45 : 1) * (z.buff > 0 ? 1.4 : 1) * (z.flinch > 0 ? 0.3 : 1);
      if (z.type === "crawler") sp *= 1;
      if (c.attract) sp *= 0.7;
      const wantX = sx * sp + px * 2.2, wantZ = sz * sp + pz * 2.2;
      z.vx = damp(z.vx, wantX, 0.12, zdt); z.vz = damp(z.vz, wantZ, 0.12, zdt);
      z.x += z.vx * zdt; z.z += z.vz * zdt;
      c.arena.collide(z, z.r, false);
      const mv = Math.hypot(z.vx, z.vz);
      if (mv > 0.1) z.yaw += angleTo(z.yaw, Math.atan2(z.vx, z.vz)) * Math.min(1, zdt * 6);
      z.ph += zdt * (z.type === "runner" || z.type === "mini" ? 9 : z.type === "crawler" ? 5 : 3.6) * Math.min(1.6, mv / Math.max(0.5, z.def.speed * 0.6));
      if (Math.random() < zdt * 0.08) sfxAt((["groanA", "groanB", "groanC"] as const)[Math.floor(Math.random() * 3)], z.x, 1.5, z.z, { rate: 0.85 + z.seed * 0.3 + (z.type === "mini" ? 0.5 : 0) - (z.s > 1.4 ? 0.3 : 0), gain: 0.8 });
      if (z.elite && Math.random() < zdt * 4) c.fx.spark(z.x + (Math.random() - 0.5) * z.r * 2, z.y + Math.random() * 2 * z.s, z.z + (Math.random() - 0.5) * z.r * 2, 1, c.arena.w.accent, 1.5);
    }
    this.alive = alive;
    if (this.boss) this.updateBoss(dt, c);
  }
  private scream(z: Zombie, c: Ctx) {
    sfxAt("scream", z.x, 1.6, z.z, { gain: 1.2 });
    c.fx.ring(z.x, z.z, 9, "#FF6A8A", 0.6);
    for (const o of this.list) if (o.alive && Math.hypot(o.x - z.x, o.z - z.z) < 9) o.buff = 4;
  }

  // ---------------------------------------------------------------- damage
  /** returns true if it died */
  damage(z: Zombie, dmg: number, c: Ctx, how: "shot" | "head" | "blast" | "burn" | "melee", dx: number, dz: number) {
    if (!z.alive) return false;
    z.hp -= dmg; z.hit = 1;
    if (how !== "burn") z.flinch = Math.min(1, z.flinch + dmg / Math.max(60, z.maxHp * 0.25));
    if (z.state === "rise" && z.t < 0.5) z.t = 0.5;
    if (z.hp <= 0) { this.kill(z, c, how, dx, dz); return true; }
    return false;
  }
  kill(z: Zombie, c: Ctx, how: "shot" | "head" | "blast" | "burn" | "melee", dx: number, dz: number) {
    if (!z.alive) return;
    z.alive = false; z.dead = true; z.t = 0; z.state = "dead"; z.hp = 0;
    z.dieDir = Math.random() < 0.7 ? -1 : 1;
    z.noHead = how === "head"; z.gib = how === "blast" && Math.random() < 0.55;
    const big = z.s;
    if (z.noHead) { c.fx.chunks(z.x, z.y + 1.9 * z.s, z.z, 10, z.skin, 5, 0.12); c.fx.chunks(z.x, z.y + 1.9 * z.s, z.z, 6, "#C83A3A", 4, 0.08); }
    c.fx.goo(z.x, z.y + 1.1 * z.s, z.z, z.gib ? 26 : 9, z.skin, z.cloth, z.gib ? 7 : 3.5, dx, dz);
    if (z.gib) { sfxAt("gib", z.x, 1, z.z); } else sfxAt("splat", z.x, 1, z.z, { rate: 0.9 + Math.random() * 0.2 });
    if (z.def.boom) {
      c.fx.blast(z.x, 1, z.z, 1.3, "#9AFF3A"); sfxAt("pop", z.x, 1, z.z, { gain: 1.2 });
      const r = z.def.boom.r;
      if (!c.attract && Math.hypot(c.hero.x - z.x, c.hero.z - z.z) < r) c.hurtHero(z.def.boom.dmg * c.plan.dmgK, z.x, z.z, true);
      for (const o of this.list) if (o.alive && o !== z && Math.hypot(o.x - z.x, o.z - z.z) < r) this.damage(o, 260, c, "blast", o.x - z.x, o.z - z.z);
    }
    if (z.elite) { c.fx.blast(z.x, 1.5, z.z, 1.2, c.arena.w.accent); }
    if (big > 1.3) c.fx.ring(z.x, z.z, 2 + big, "#A89A7A", 0.4);
    c.killed(z, how);
  }

  // ---------------------------------------------------------------- the boss's brain
  private updateBoss(dt: number, c: Ctx) {
    const b = this.boss!; const hero = c.hero;
    b.t += dt * c.slow; b.hit = Math.max(0, b.hit - dt * 5);
    if (b.dead > 0) { b.dead += dt; if (b.dead > 3.2) { b.batch.dispose(); this.boss = null; } return; }
    const dx = hero.x - b.x, dz = hero.z - b.z, dist = Math.hypot(dx, dz) || 1;
    const S = b.def.scale, step = c.slow * dt;
    if (b.move === "intro") { if (b.t > 3.2) { b.move = "walk"; b.t = 0; } return; }
    b.summonT -= step;
    if (b.summonT <= 0 && b.def.moves.includes("summon")) { b.summonT = 14 - c.plan.d * 5; for (let k = 0; k < 4 + Math.floor(c.plan.d * 4); k++) { const a = Math.random() * Math.PI * 2; c.bossMinion(Math.random() < 0.5 ? "runner" : "walker", b.x + Math.cos(a) * 5, b.z + Math.sin(a) * 5); } sfxAt("bossRoar", b.x, 3, b.z, { gain: 0.8 }); }
    switch (b.move) {
      case "walk": {
        b.cd -= step;
        b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * Math.min(1, step * 2.5);
        const sp = b.def.speed * (1 + c.plan.d * 0.3);
        if (dist > S * 0.9) { b.x += Math.sin(b.yaw) * sp * step; b.z += Math.cos(b.yaw) * sp * step; c.arena.collide(b, S * 0.5, true); }
        b.ph += step * 2.4;
        if (Math.sin(b.ph) > 0.98 && Math.random() < 0.5) { sfxAt("bossStep", b.x, 0, b.z); }
        if (dist < S * 0.95 + 0.5 && b.cd < 1.5) { b.move = "swipe"; b.t = 0; }
        else if (b.cd <= 0) {
          const opts = b.def.moves.filter((m) => m !== "summon");
          b.move = opts[Math.floor(Math.random() * opts.length)]; b.t = 0; b.tx = hero.x; b.tz = hero.z;
          if (b.move === "charge") sfxAt("bossCharge", b.x, 3, b.z);
        }
        break;
      }
      case "swipe":
        if (b.t > 0.55 && b.cd > -50) { b.cd = -99; if (dist < S * 1.1 + 0.8) c.hurtHero(b.def.dmg * c.plan.dmgK, b.x, b.z, true); sfxAt("claw", b.x, 2, b.z, { rate: 0.6, gain: 1.4 }); }
        if (b.t > 1.1) { b.move = "walk"; b.t = 0; b.cd = 2.5; }
        break;
      case "charge": {
        if (b.t < 0.8) { b.yaw += angleTo(b.yaw, Math.atan2(b.tx - b.x, b.tz - b.z)) * Math.min(1, step * 6); break; }
        const sp = 15;
        b.x += Math.sin(b.yaw) * sp * step; b.z += Math.cos(b.yaw) * sp * step; b.ph += step * 8;
        const ox = b.x, oz = b.z; c.arena.collide(b, S * 0.5, true);
        if (Math.random() < step * 20) c.fx.chunks(b.x, 0.2, b.z, 2, "#8A7A6A", 3, 0.2);
        if (Math.hypot(hero.x - b.x, hero.z - b.z) < S * 0.7 + 0.6 && b.cd > -50) { b.cd = -99; c.hurtHero(b.def.dmg * 1.4 * c.plan.dmgK, b.x, b.z, true); }
        if (b.t > 2.2 || Math.abs(ox - b.x) + Math.abs(oz - b.z) > 0.01) { b.move = "walk"; b.t = 0; b.cd = 2.5; c.fx.ring(b.x, b.z, 6, "#E8C890", 0.5); sfxAt("bossSlam", b.x, 0, b.z, { gain: 0.8 }); }
        break;
      }
      case "slam": case "stomp":
        if (b.t > 0.9 && b.cd > -50) {
          b.cd = -99;
          const R = b.move === "slam" ? 7.5 : 10;
          c.fx.ring(b.x, b.z, R, "#FFB060", 0.6); c.fx.chunks(b.x, 0.3, b.z, 26, "#8A7A6A", 8, 0.25); c.fx.blast(b.x + Math.sin(b.yaw) * 2, 0.5, b.z + Math.cos(b.yaw) * 2, 1.4);
          sfxAt("bossSlam", b.x, 0, b.z, { gain: 1.3 });
          if (dist < R) c.hurtHero(b.def.dmg * 1.2 * c.plan.dmgK * (1 - dist / R * 0.5), b.x, b.z, true);
        }
        if (b.t > 1.6) { b.move = "walk"; b.t = 0; b.cd = 3; }
        break;
      case "boulder":
        if (b.t > 0.8 && b.cd > -50) { b.cd = -99; c.enemyShot("boulder", b.x, S * 2.2, b.z, hero.x, hero.z, b.def.dmg * c.plan.dmgK); }
        if (b.t > 1.4) { b.move = "walk"; b.t = 0; b.cd = 2.6; }
        break;
      case "acid": case "brood": case "pools": case "sweep":
        if (b.t > 0.6 && b.cd > -50) {
          b.cd = -99;
          if (b.move === "acid" || b.move === "pools") for (let k = 0; k < 5; k++) c.enemyShot("acid", b.x, S * 2, b.z, hero.x + (Math.random() - 0.5) * 9, hero.z + (Math.random() - 0.5) * 9, b.def.dmg * 0.5 * c.plan.dmgK);
          else if (b.move === "brood") { for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; c.bossMinion("mini", b.x + Math.cos(a) * 3, b.z + Math.sin(a) * 3); } sfxAt("scream", b.x, 3, b.z, { rate: 0.6 }); }
          else { c.fx.ring(b.x, b.z, 8, "#C84AFF", 0.5); if (dist < 8) c.hurtHero(b.def.dmg * c.plan.dmgK, b.x, b.z, true); sfxAt("bossSlam", b.x, 0, b.z); }
        }
        if (b.t > 1.3) { b.move = "walk"; b.t = 0; b.cd = 2.8; }
        break;
      default: b.move = "walk";
    }
  }
  damageBoss(dmg: number, c: Ctx) {
    const b = this.boss; if (!b || b.dead > 0 || b.move === "intro") return false;
    b.hp -= dmg; b.hit = 1;
    if (b.hp <= 0) {
      b.hp = 0; b.dead = 0.001;
      c.fx.blast(b.x, 3, b.z, 3, c.arena.w.accent); c.fx.goo(b.x, 3, b.z, 50, b.skin, "#3A2A2A", 10, 0, 0);
      sfxAt("boomHuge", b.x, 2, b.z); sfxAt("bossRoar", b.x, 3, b.z, { rate: 0.7 });
      c.bossDown();
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- hit tests (a ray against heads and bodies)
  /** nearest zombie hit by a ray from (ox,oy,oz) along unit (dx,dy,dz) within maxD; skips `skip`; head = true on a headshot */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number, skip: Zombie | null, out: { z: Zombie | null; t: number; head: boolean }) {
    out.z = null; out.t = maxD; out.head = false;
    for (const z of this.list) {
      if (!z.alive || z === skip) continue;
      const crawl = z.type === "crawler", S = z.s;
      // body: a sphere round the chest (lower for crawlers), legs: one lower, head: a small one on top
      const by = z.y + (crawl ? 0.5 : 1.15) * S, br = (crawl ? 0.55 : 0.52) * S;
      let t = rayS(ox, oy, oz, dx, dy, dz, z.x, by, z.z, br);
      if (t > 0 && t < out.t) { out.z = z; out.t = t; out.head = false; }
      if (!crawl) { t = rayS(ox, oy, oz, dx, dy, dz, z.x, z.y + 0.5 * S, z.z, 0.4 * S); if (t > 0 && t < out.t) { out.z = z; out.t = t; out.head = false; } }
      if (!z.noHead) {
        const hy = z.y + (crawl ? 0.65 : 1.82) * S, hz = crawl ? 0.55 * S : 0;
        t = rayS(ox, oy, oz, dx, dy, dz, z.x + Math.sin(z.yaw) * hz, hy, z.z + Math.cos(z.yaw) * hz, 0.33 * S);
        if (t > 0 && t <= out.t + 0.25) { out.z = z; out.t = Math.min(t, out.t); out.head = true; }
      }
    }
    return out.z;
  }
  rayBoss(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number) {
    const b = this.boss; if (!b || b.dead > 0) return -1;
    const S = b.def.scale;
    let t = rayS(ox, oy, oz, dx, dy, dz, b.x, 1.2 * S, b.z, 0.62 * S);
    const t2 = rayS(ox, oy, oz, dx, dy, dz, b.x, 0.45 * S, b.z, 0.5 * S);
    if (t2 > 0 && (t < 0 || t2 < t)) t = t2;
    return t > 0 && t < maxD ? t : -1;
  }

  // ---------------------------------------------------------------- drawing
  draw(blobs: Blobs, accent: string) {
    for (const b of this.batches.values()) b.begin();
    TMPC.set(accent);
    for (const z of this.list) {
      if (!z.alive && !z.dead) continue;
      if (z.dead && z.t > (z.gib ? 0.25 : 2.4)) { z.dead = false; continue; }
      const p = _p; poseReset(p);
      p.x = z.x; p.y = z.y; p.z = z.z; p.yaw = z.yaw; p.s = z.s;
      if (z.dead) {
        if (z.gib) continue;
        poseDie(p, z.t, z.dieDir); p.noHead = z.noHead;
        if (z.type === "crawler") { p.pitch = 1.5; p.y += 0.1 - (z.t > 1.4 ? (z.t - 1.4) * 0.6 : 0); }
      } else if (z.state === "rise") { poseShamble(p, z.ph, 0.3, z.seed); poseRise(p, z.t / 1.1); }
      else if (z.type === "crawler") { poseCrawl(p, z.ph); if (z.state === "attack") poseClaw(p, z.t * 2.2, true); }
      else {
        if (z.type === "runner" || z.type === "mini" || z.type === "leaper" || z.buff > 0) poseSprint(p, z.ph); else poseShamble(p, z.ph, 1, z.seed);
        if (z.state === "attack") poseClaw(p, z.t * 2.2 * Math.max(0.6, z.def.atk), false);
        if (z.state === "leap") { p.aLx = -2.6; p.aRx = -2.6; p.lLx = -0.8; p.lRx = 0.6; p.lean = 0.6; }
        if (z.state === "spit") { p.headPitch = -0.5 + Math.sin(z.t * 20) * 0.1; p.lean = -0.2; }
      }
      if (z.flinch > 0 && !z.dead) poseFlinch(p, z.flinch);
      // tints: hit flash, burning orange, chilled blue, frozen ice, elites glow
      let r = 1, g = 1, bb = 1;
      if (z.frozen > 0) { r = 0.75; g = 1.15; bb = 1.6; } else if (z.chill > 0) { r = 0.85; g = 1; bb = 1.3; }
      if (z.burn > 0) { r *= 1.35; g *= 0.85; bb *= 0.7; }
      if (z.elite) { r = r * 0.7 + TMPC.r * 0.6; g = g * 0.7 + TMPC.g * 0.6; bb = bb * 0.7 + TMPC.b * 0.6; }
      const h = z.hit * 1.4; p.r = r + h; p.g = g + h; p.b = bb + h;
      z.batch.add(p);
      if (!z.dead || z.t < 1) blobs.add(z.x, z.z, z.r * 1.4 * (z.y > 0.2 ? 0.7 : 1));
    }
    for (const b of this.batches.values()) b.end();
    const B = this.boss;
    if (B) {
      B.batch.begin();
      const p = _p; poseReset(p);
      p.x = B.x; p.y = 0; p.z = B.z; p.yaw = B.yaw; p.s = B.def.scale;
      if (B.dead > 0) { poseDie(p, B.dead * 0.6, -1); }
      else {
        poseShamble(p, B.ph, B.move === "walk" || B.move === "charge" ? 1 : 0.2, 0.3);
        if (B.move === "intro") { p.aLx = -2.8 + Math.sin(B.t * 8) * 0.3; p.aRx = -2.8 - Math.sin(B.t * 8) * 0.3; p.aLz = 0.6; p.aRz = 0.6; p.headPitch = -0.6; p.lean = -0.2; }
        if (B.move === "swipe") poseClaw(p, B.t * 1.6, false);
        if (B.move === "charge") { p.lean = 0.7; p.headPitch = -0.4; }
        if (B.move === "slam" || B.move === "stomp") { const k = Math.min(1, B.t / 0.9); p.aLx = -3 + k * 2.6; p.aRx = -3 + k * 2.6; p.lean = -0.3 + k * 0.9; if (B.move === "stomp") p.lRx = -1.2 * Math.sin(k * Math.PI); }
        if (B.move === "boulder") { const k = Math.min(1, B.t / 0.8); p.aRx = -3.0 + k * 1.6; p.lean = -0.2 + k * 0.4; }
        if (B.move === "acid" || B.move === "pools" || B.move === "brood") { p.headPitch = -0.7; p.lean = -0.3; }
      }
      const h = B.hit * 0.9; p.r = 1 + h; p.g = 1 + h; p.b = 1 + h;
      B.batch.add(p); B.batch.end();
      blobs.add(B.x, B.z, B.def.scale * 0.9);
    }
  }
}

/** ray-sphere: distance along the ray to the sphere, or −1 */
export function rayS(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tc = lx * dx + ly * dy + lz * dz;
  if (tc < 0) return -1;
  const d2 = lx * lx + ly * ly + lz * lz - tc * tc;
  if (d2 > r * r) return -1;
  return tc - Math.sqrt(r * r - d2);
}
