// Cubeland Commando — the Legion. A pool of mobs, each drawn by its look's instanced rig, walking the valley's flow
// field toward whatever they want (you, the house they've picked, a villager you're walking home, the minecart,
// Mara's keg), shoving each other apart (a spatial hash), clawing when they reach it — and each kind with its own
// trick: Bonepickers loose arrows, Skitterlings pounce, Boomcaps waddle up and blow a crater, Gloopcubes hop and split
// in two, Cragbacks hit like boulders, Emberwings fly over the field spitting fireballs, Hexers shield their friends
// and spread the Blight fast, Burrowmoles tunnel under the ground and burst up beneath you, Shellbacks shrug off body
// shots, Blinkwraiths teleport next to you and Riftmites swarm. Everything they walk on turns to Blight, and on the
// Blight they're faster. Fire burns them, frost slows then freezes them, lightning stuns them. Champions glow and have
// names. The boss is here too: a giant of the same kit with a handful of moves. Nothing is allocated per frame.
import * as THREE from "three";
import { RigBatch, newPose, poseReset, poseShamble, poseSprint, poseClaw, poseFlinch, poseDie, poseRise, poseScuttle, poseHop, poseFlap, poseWaddle, poseCast, type Pose, type Blobs } from "./rig";
import { bossParts, mobLook, mobParts } from "./models";
import { BOSSES, MOBS, champName, type MobDef, type MobType, type BossDef, type Body } from "./mobs";
import { sfxAt } from "./sound";
import type { World } from "./worlds";
import type { StagePlan } from "./stages";
import type { Field } from "./field";
import type { Fx } from "./fx";
import { angleTo, clamp, damp } from "./util";

export type MState = "rise" | "walk" | "attack" | "leap" | "shoot" | "cast" | "burrow" | "dead";
export interface Mob {
  alive: boolean; dead: boolean; id: number; type: MobType; def: MobDef; batch: RigBatch;
  x: number; y: number; z: number; vx: number; vz: number; vy: number; yaw: number; s: number; r: number;
  hp: number; maxHp: number; state: MState; t: number; cd: number; ph: number; seed: number; speed: number; dmg: number;
  hit: number; burn: number; burnDps: number; chill: number; frozen: number; stun: number; hexed: number; flinch: number; fuse: number;
  champ: string | null; noHead: boolean; dieDir: number; pop: boolean; lx: number; lz: number; under: boolean; blinkT: number;
  colA: string; colB: string; gems: number; objPref: number;
  /** stuck guard: where it was at the last check and how long it hasn't got closer */
  chkT: number; chkD: number; stuck: number;
}
export interface Boss {
  on: boolean; def: BossDef; body: Body; name: string; batch: RigBatch; x: number; z: number; y: number; yaw: number; hp: number; maxHp: number;
  move: string; t: number; cd: number; ph: number; hit: number; tx: number; tz: number; dead: number; summonT: number; color: string;
}
export interface Ctx {
  field: Field; fx: Fx; plan: StagePlan; attract: boolean; slow: number; now: number;
  hero: { x: number; y: number; z: number; hp: number; down: boolean };
  hurtHero(dmg: number, fx: number, fz: number, big: boolean): void;
  /** the things being defended (houses, the cart) */
  objs: { x: number; z: number; r: number; hp: number }[]; hurtObj(i: number, dmg: number): void;
  survivorNear(x: number, z: number, r: number): { x: number; z: number } | null; hurtSurvivor(x: number, z: number, dmg: number): void;
  decoy: { x: number; z: number } | null;
  enemyShot(kind: "arrow" | "fireball" | "boulder" | "web", x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number): void;
  killed(m: Mob, how: "shot" | "head" | "blast" | "burn" | "melee"): void;
  boom(x: number, z: number, r: number, dmg: number, dig: boolean): void;
  bossDown(): void; bossMinion(type: MobType, x: number, z: number): void;
}

/** where a body is hittable: body sphere (y, r), head sphere (y, r, forward), legs sphere */
const HIT: Record<Body, { by: number; br: number; hy: number; hr: number; hz: number; ly: number; lr: number }> = {
  biped: { by: 1.15, br: 0.52, hy: 1.82, hr: 0.34, hz: 0, ly: 0.5, lr: 0.4 },
  tall: { by: 1.42, br: 0.5, hy: 2.25, hr: 0.32, hz: 0, ly: 0.6, lr: 0.38 },
  short: { by: 0.62, br: 0.5, hy: 1.2, hr: 0.62, hz: 0, ly: 0.25, lr: 0.3 },
  big: { by: 1.25, br: 0.68, hy: 2.0, hr: 0.38, hz: 0, ly: 0.5, lr: 0.5 },
  spider: { by: 0.62, br: 0.72, hy: 0.55, hr: 0.36, hz: 0.62, ly: 0.3, lr: 0.5 },
  cube: { by: 0.6, br: 0.72, hy: 0.55, hr: 0.3, hz: 0.6, ly: 0.2, lr: 0.5 },
  flyer: { by: 0.7, br: 0.5, hy: 1.15, hr: 0.28, hz: 0.05, ly: 0.35, lr: 0.3 },
  mole: { by: 0.9, br: 0.55, hy: 1.48, hr: 0.32, hz: 0.08, ly: 0.35, lr: 0.4 },
  beetle: { by: 1.15, br: 0.58, hy: 1.76, hr: 0.3, hz: 0.05, ly: 0.5, lr: 0.4 },
  small: { by: 1.1, br: 0.52, hy: 1.75, hr: 0.36, hz: 0, ly: 0.5, lr: 0.4 },
};
export const hitOf = (b: Body) => HIT[b];

const _p: Pose = newPose();
const _dir = { x: 0, z: 0 };
const HASH = 2.5, HN = 44;
const TMPC = new THREE.Color();

export class Legion {
  readonly list: Mob[] = [];
  readonly cap: number;
  boss: Boss | null = null;
  private batches = new Map<string, RigBatch>();
  private hashHead = new Int32Array(HN * HN); private hashNext: Int32Array;
  private ids = 0;
  alive = 0;
  private fx: Fx | null = null;
  constructor(private scene: THREE.Scene, private mat: THREE.Material, phone: boolean, private shadows: boolean) {
    this.cap = phone ? 42 : 66;
    this.hashNext = new Int32Array(this.cap);
    for (let i = 0; i < this.cap; i++) this.list.push(this.blank());
  }
  private blank(): Mob {
    return { alive: false, dead: false, id: 0, type: "moss", def: MOBS.moss, batch: null as unknown as RigBatch, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, s: 1, r: 0.4,
      hp: 0, maxHp: 1, state: "walk", t: 0, cd: 0, ph: 0, seed: 0, speed: 1, dmg: 1, hit: 0, burn: 0, burnDps: 0, chill: 0, frozen: 0, stun: 0, hexed: 0, flinch: 0, fuse: 0,
      champ: null, noHead: false, dieDir: -1, pop: false, lx: 0, lz: 0, under: false, blinkT: 0, colA: "#6AC84A", colB: "#3A7A2A", gems: 1, objPref: 0, chkT: 0, chkD: 1e9, stuck: 0 };
  }
  /** a new stage: the old looks go */
  reset() { this.clear(); for (const b of this.batches.values()) b.dispose(); this.batches.clear(); }
  private batchFor(type: MobType, w: World): RigBatch {
    const key = `${type}:${w.id}`;
    let b = this.batches.get(key);
    if (!b) {
      const def = MOBS[type];
      b = new RigBatch(mobParts(mobLook(type, def.body, w)), type === "crag" ? 10 : this.cap, this.mat, this.shadows);
      b.addTo(this.scene); this.batches.set(key, b);
    }
    return b;
  }
  clear() { for (const m of this.list) { m.alive = false; m.dead = false; } this.alive = 0; if (this.boss) { this.boss.batch.dispose(); this.boss = null; } }
  dispose() { this.clear(); for (const b of this.batches.values()) b.dispose(); this.batches.clear(); }

  spawn(type: MobType, x: number, z: number, plan: StagePlan, skin: World, o: { rise?: boolean; champ?: boolean; hpK?: number; scale?: number } = {}): Mob | null {
    let slot: Mob | null = null;
    for (const c of this.list) if (!c.alive && !c.dead) { slot = c; break; }
    if (!slot) for (const c of this.list) if (c.dead && c.t > 0.8) { slot = c; break; }
    if (!slot) return null;
    const def = MOBS[type], seed = Math.random();
    const m = slot, champ = !!o.champ;
    m.alive = true; m.dead = false; m.id = ++this.ids; m.type = type; m.def = def; m.batch = this.batchFor(type, skin);
    m.x = x; m.z = z; m.y = def.fly ?? 0; m.vx = 0; m.vz = 0; m.vy = 0; m.yaw = Math.atan2(-x, -z); m.seed = seed; m.ph = seed * 10;
    m.s = def.scale * (champ ? 1.35 : 1) * (plan.mods.includes("giants") ? 1.25 : 1) * (0.94 + seed * 0.12) * (o.scale ?? 1);
    m.r = def.radius * (m.s / def.scale);
    m.maxHp = Math.round(def.hp * plan.hpK * (o.hpK ?? 1) * (champ ? 7 : 1)); m.hp = m.maxHp;
    m.speed = def.speed * plan.speedK * (0.88 + seed * 0.24) * (champ ? 1.1 : 1);
    m.dmg = def.dmg * plan.dmgK * (champ ? 1.6 : 1);
    m.state = o.rise ? "rise" : def.burrow ? "burrow" : "walk"; m.under = !!def.burrow && !o.rise;
    m.t = 0; m.cd = 0.6 + seed; m.hit = 0; m.burn = 0; m.burnDps = 0; m.chill = 0; m.frozen = 0; m.stun = 0; m.hexed = 0; m.flinch = 0; m.fuse = 0; m.blinkT = 4 + seed * 4;
    m.champ = champ ? champName(Math.floor(Math.random() * 320)) : null; m.noHead = false; m.dieDir = -1; m.pop = false;
    const L = mobLook(type, def.body, skin);
    m.colA = type === "moss" ? "#5E9A3A" : type === "bone" ? "#E8E2D0" : type === "boomcap" ? "#D8342E" : type === "gloop" ? "#3AC8E8" : type === "crag" ? "#4A4A54" : type === "ember" ? "#FF8A2A" : type === "hexer" ? "#3A2A5A" : type === "mole" ? "#6A4A36" : type === "shell" ? "#2E6A8A" : type === "blink" ? "#24304A" : type === "mite" ? "#5A2A7A" : "#2A2A34";
    m.colA = mixC(m.colA, L.tint, L.k * 0.6); m.colB = L.eye;
    m.gems = def.gems * (champ ? 25 : 1); m.objPref = Math.random(); m.chkT = 1; m.chkD = 1e9; m.stuck = 0;
    this.alive++;
    if (o.rise) { this.fx?.chunks(x, 0.1, z, 8, skin.dirt, 3, 0.18); sfxAt("dig", x, 0.5, z); }
    return m;
  }

  // ---------------------------------------------------------------- the boss
  spawnBoss(w: World, plan: StagePlan, x: number, z: number) {
    if (this.boss) this.boss.batch.dispose();
    const def = BOSSES[w.boss.kind];
    const bp = bossParts(def.kind, w);
    const batch = new RigBatch(bp.parts, 1, this.mat, this.shadows); batch.addTo(this.scene);
    const hp = Math.round(def.hp * (1.3 + plan.d * 3.4) * (plan.remix ? 1.3 : 1));
    this.boss = { on: true, def, body: bp.body, name: w.boss.name, batch, x, z, y: 0, yaw: Math.atan2(-x, -z), hp, maxHp: hp, move: "intro", t: 0, cd: 3, ph: 0, hit: 0, tx: 0, tz: 0, dead: 0, summonT: 8, color: w.boss.color };
    return this.boss;
  }

  // ---------------------------------------------------------------- per frame
  update(dt: number, c: Ctx) {
    this.fx = c.fx;
    const mdt = dt * c.slow, F = c.field, blightK = c.plan.blightK;
    this.hashHead.fill(-1);
    for (let i = 0; i < this.list.length; i++) {
      const m = this.list[i]; if (!m.alive) continue;
      const hi = clamp(Math.floor(m.x / HASH + HN / 2), 0, HN - 1), hj = clamp(Math.floor(m.z / HASH + HN / 2), 0, HN - 1), h = hj * HN + hi;
      this.hashNext[i] = this.hashHead[h]; this.hashHead[h] = i;
    }
    const hero = c.hero;
    const heroFlow = F.flow(0, hero.x, hero.z, c.now);
    const decoy = c.decoy, decoyFlow = decoy ? F.flow(2, decoy.x, decoy.z, c.now) : null;
    let alive = 0;
    for (let i = 0; i < this.list.length; i++) {
      const m = this.list[i];
      if (m.dead) { m.t += dt; if (m.def.fly && m.y > 0) { m.vy -= 18 * dt; m.y = Math.max(0, m.y + m.vy * dt); } continue; }
      if (!m.alive) continue;
      alive++;
      m.t += mdt; m.hit = Math.max(0, m.hit - dt * 6); m.flinch = Math.max(0, m.flinch - dt * 5); m.hexed = Math.max(0, m.hexed - mdt);
      if (m.burn > 0) { m.burn -= dt; m.hp -= m.burnDps * dt; if (Math.random() < dt * 10) c.fx.flame(m.x, m.y + HIT[m.def.body].by * m.s, m.z, 0.35 * m.s); if (m.hp <= 0) { this.kill(m, c, "burn", 0, 0); continue; } }
      if (m.chill > 0) m.chill -= dt;
      if (m.frozen > 0) { m.frozen -= dt; continue; }
      if (m.stun > 0) { m.stun -= dt; if (Math.random() < dt * 8) c.fx.spark(m.x, m.y + 1.4 * m.s, m.z, 2, "#9AE8FF", 3); continue; }
      const def = m.def;
      // the Blight under its feet: it spreads it, and runs faster on it
      const onB = F.blightAt(m.x, m.z);
      if (def.blight > 0 && !c.attract && !m.under) F.addBlight(m.x, m.z, 1.1, def.blight * mdt * 0.12 * blightK);
      // what does it want?
      let tx = hero.x, tz = hero.z, tr = 0.45, f = heroFlow, kind = 0, oi = -1;
      if (decoy && decoyFlow) { tx = decoy.x; tz = decoy.z; tr = 0.5; f = decoyFlow; kind = 3; }
      else if (c.objs.length && m.objPref < 0.45) { oi = Math.floor((m.objPref / 0.45) * c.objs.length) % c.objs.length; const o = c.objs[oi]; if (o.hp > 0) { tx = o.x; tz = o.z; tr = o.r; f = F.flow(4 + oi, o.x, o.z, c.now); kind = 1; } }
      if (kind === 0) { const s = c.survivorNear(m.x, m.z, 7); if (s) { tx = s.x; tz = s.z; tr = 0.4; kind = 2; } }
      if (c.attract) { tx = 0; tz = 0; tr = 1.5; kind = 0; }
      const dx = tx - m.x, dz = tz - m.z, dist = Math.hypot(dx, dz);
      const reach = def.reach * (m.s / def.scale) + tr;
      if (m.state === "rise") { if (m.t > 1.1) { m.state = "walk"; m.t = 0; m.under = false; } continue; }
      // the mole: under the ground until it's close, then up it comes
      if (m.state === "burrow") {
        m.under = true;
        const sp = m.speed * 1.5;
        if (F.steer(f, m.x, m.z, _dir) && dist > 4) { m.x += _dir.x * sp * mdt; m.z += _dir.z * sp * mdt; } else if (dist > 0.1) { m.x += dx / dist * sp * mdt; m.z += dz / dist * sp * mdt; }
        if (Math.random() < mdt * 14) c.fx.chunks(m.x, 0.1, m.z, 1, F.w.dirt, 1.6, 0.14);
        if (Math.random() < mdt * 0.8) sfxAt("dig", m.x, 0, m.z, { gain: 0.6 });
        if (dist < Math.max(2.6, reach + 0.6) || c.attract) { m.state = "rise"; m.t = 0; c.fx.chunks(m.x, 0.2, m.z, 14, F.w.dirt, 4, 0.2); sfxAt("burst", m.x, 0.5, m.z); if (!c.attract && kind === 0 && dist < 1.8) c.hurtHero(m.dmg * 1.2, m.x, m.z, true); }
        continue;
      }
      if (m.state === "attack") {
        m.yaw += angleTo(m.yaw, Math.atan2(dx, dz)) * Math.min(1, mdt * 8);
        const wind = 0.38 / Math.max(0.6, def.atk);
        if (m.t >= wind && m.cd > -1) {
          m.cd = -2;
          if (dist <= reach + 0.5 && !c.attract) {
            if (kind === 0 && !hero.down) c.hurtHero(m.dmg, m.x, m.z, m.type === "crag");
            else if (kind === 1 && oi >= 0) c.hurtObj(oi, m.dmg * 0.9);
            else if (kind === 2) c.hurtSurvivor(tx, tz, m.dmg);
            sfxAt(m.type === "crag" ? "smash" : "claw", m.x, 1, m.z, { gain: 0.9 });
            if (m.type === "crag") { c.fx.ring(m.x, m.z, 4, "#C8B890", 0.4); c.fx.chunks(m.x, 0.2, m.z, 8, F.w.dirt, 5); }
          }
        }
        if (m.t >= wind + 0.35 / Math.max(0.6, def.atk)) { m.state = "walk"; m.t = 0; m.cd = 1 / def.atk * (0.7 + Math.random() * 0.5); }
        continue;
      }
      if (m.state === "leap") {
        const k = Math.min(1, m.t / 0.6);
        m.x = m.lx + (m.vx - m.lx) * k; m.z = m.lz + (m.vz - m.lz) * k; m.y = Math.sin(k * Math.PI) * 2.4;
        if (k >= 1) {
          m.y = 0; m.state = "walk"; m.t = 0; m.cd = 1.2;
          c.fx.ring(m.x, m.z, 2.4, "#C8C8B0", 0.3); sfxAt("land", m.x, 0, m.z);
          if (!c.attract && Math.hypot(hero.x - m.x, hero.z - m.z) < 1.8) c.hurtHero(m.dmg * 1.3, m.x, m.z, true);
        }
        continue;
      }
      if (m.state === "shoot") {
        m.yaw += angleTo(m.yaw, Math.atan2(dx, dz)) * Math.min(1, mdt * 8);
        if (m.t > 0.5 && m.cd > -1) {
          m.cd = -2;
          const sh = def.shoot!;
          if (!c.attract) c.enemyShot(sh.kind, m.x + Math.sin(m.yaw) * 0.5, m.y + (def.fly ? 0.7 : 1.5) * m.s, m.z + Math.cos(m.yaw) * 0.5, hero.x, hero.y + 1.2, hero.z, sh.dmg * c.plan.dmgK);
          sfxAt(sh.kind === "arrow" ? "bow" : "spit", m.x, 1.4, m.z);
        }
        if (m.t > 0.85) { m.state = "walk"; m.t = 0; m.cd = def.shoot!.cd * (0.8 + Math.random() * 0.4); }
        continue;
      }
      if (m.state === "cast") {
        if (m.t > 0.7 && m.cd > -1) {
          m.cd = -2; sfxAt("hex", m.x, 1.6, m.z);
          c.fx.ring(m.x, m.z, 7, "#C84AFF", 0.6);
          for (const o of this.list) if (o.alive && o !== m && Math.hypot(o.x - m.x, o.z - m.z) < 7) { o.hexed = 6; }
          if (!c.attract) F.addBlight(m.x, m.z, 4.5, 0.6 * blightK);
        }
        if (m.t > 1.1) { m.state = "walk"; m.t = 0; m.cd = 6 + Math.random() * 3; }
        continue;
      }
      // the Boomcap: when it's close it starts to fizz, then blows
      if (def.boom && !c.attract && (m.fuse > 0 || (kind !== 2 && dist < 2.2))) {
        if (m.fuse === 0) { m.fuse = 0.001; sfxAt("fuse", m.x, 1, m.z); }
        m.fuse += mdt;
        if (Math.random() < mdt * 20) c.fx.spark(m.x, m.y + 1.5 * m.s, m.z, 1, "#FFD23F", 2);
        if (m.fuse > 0.9) { this.kill(m, c, "blast", dx / (dist || 1), dz / (dist || 1)); continue; }
      }
      // teleport next to you
      if (def.blink && !c.attract) {
        m.blinkT -= mdt;
        if (m.blinkT <= 0 && dist > 5) {
          m.blinkT = 5 + Math.random() * 4;
          c.fx.burst(m.x, 1.5, m.z, 12, "#1E1A2A", "#E08AFF", 3, 0, 0, false);
          const a = Math.random() * Math.PI * 2, R = 3 + Math.random() * 2;
          m.x = tx + Math.cos(a) * R; m.z = tz + Math.sin(a) * R; F.collide(m, m.r, false);
          c.fx.burst(m.x, 1.5, m.z, 12, "#1E1A2A", "#E08AFF", 3, 0, 0, false); sfxAt("blink", m.x, 1.5, m.z, { gain: 1.1 });
          m.cd = 0.4;
        }
      }
      // walking
      m.cd -= mdt;
      if (dist <= reach && !def.fly) { if (m.cd <= 0) { m.state = "attack"; m.t = 0; m.cd = 0; } }
      else if (def.shoot && dist < def.shoot.range && dist > 4 && m.cd <= 0 && !c.attract) { m.state = "shoot"; m.t = 0; m.cd = 0; }
      else if (def.leap && dist < def.leap && dist > 3.2 && m.cd <= 0 && !c.attract) { m.state = "leap"; m.t = 0; m.lx = m.x; m.lz = m.z; m.vx = tx - dx / dist * 0.8; m.vz = tz - dz / dist * 0.8; sfxAt("hiss", m.x, 1, m.z); }
      else if (def.hex && m.cd <= 0 && dist < 26 && !c.attract) { m.state = "cast"; m.t = 0; m.cd = 0; }
      if (def.fly && dist < reach + 0.6 && m.cd <= 0 && !c.attract) { m.cd = 1.4; if (kind === 0) c.hurtHero(m.dmg, m.x, m.z, false); sfxAt("claw", m.x, 2, m.z); }
      if (m.state !== "walk") continue;
      // the stuck guard: no closer to what it wants for 12 s (pinned behind cover) — it goes back out of a portal
      if ((m.chkT -= mdt) <= 0 && !c.attract) {
        m.chkT = 1;
        if (dist < m.chkD - 0.6 || dist < reach + 2) { m.chkD = dist; m.stuck = 0; } else if ((m.stuck += 1) >= 12) {
          const pt = F.portals[Math.floor(Math.random() * F.portals.length)];
          m.x = pt.x + pt.nx * 2.5; m.z = pt.z + pt.nz * 2.5; m.vx = 0; m.vz = 0; m.stuck = 0; m.chkD = 1e9;
          c.fx.burst(m.x, 1.5, m.z, 6, "#2A2038", F.w.rift, 2.5, 0, 0, false);
          continue;
        }
      }
      let sx = 0, sz = 0;
      if (def.fly) {
        // flyers circle you at range, drifting in and out
        const want = dist > 9 ? 1 : dist < 6 ? -0.6 : 0, ang = Math.atan2(dx, dz) + 1.2;
        sx = dx / (dist || 1) * want + Math.sin(ang) * 0.7; sz = dz / (dist || 1) * want + Math.cos(ang) * 0.7;
      } else if (dist < 5 || kind === 2 || c.attract) { sx = dx / (dist || 1); sz = dz / (dist || 1); }
      else if (F.steer(f, m.x, m.z, _dir)) { sx = _dir.x; sz = _dir.z; }
      else { sx = dx / (dist || 1); sz = dz / (dist || 1); }
      const hi = clamp(Math.floor(m.x / HASH + HN / 2), 0, HN - 1), hj = clamp(Math.floor(m.z / HASH + HN / 2), 0, HN - 1);
      let px = 0, pz = 0;
      for (let oj = -1; oj <= 1; oj++) for (let oi2 = -1; oi2 <= 1; oi2++) {
        const ci = hi + oi2, cj = hj + oj; if (ci < 0 || cj < 0 || ci >= HN || cj >= HN) continue;
        for (let k = this.hashHead[cj * HN + ci]; k !== -1; k = this.hashNext[k]) {
          if (k === i) continue;
          const o = this.list[k]; if (!!o.def.fly !== !!def.fly) continue;
          const ox = m.x - o.x, oz = m.z - o.z, d2 = ox * ox + oz * oz, rr = m.r + o.r + 0.12;
          if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), push = (rr - d) / rr; px += ox / d * push; pz += oz / d * push; }
        }
      }
      let sp = m.speed * (m.chill > 0 ? 0.45 : 1) * (m.flinch > 0 ? 0.3 : 1) * (onB > 0.5 ? 1.25 : 1) * (m.fuse > 0 ? 1.3 : 1);
      if (c.attract) sp *= 0.7;
      const wantX = sx * sp + px * 2.2, wantZ = sz * sp + pz * 2.2;
      m.vx = damp(m.vx, wantX, 0.12, mdt); m.vz = damp(m.vz, wantZ, 0.12, mdt);
      m.x += m.vx * mdt; m.z += m.vz * mdt;
      if (!def.fly) F.collide(m, m.r, false);
      else { m.x = clamp(m.x, -48, 48); m.z = clamp(m.z, -48, 48); m.y = damp(m.y, def.fly + Math.sin(m.t * 1.3 + m.seed * 9) * 0.8, 0.4, mdt); }
      if (!def.fly) m.y = F.groundAt(m.x, m.z) * 0.9;
      const mv = Math.hypot(m.vx, m.vz);
      if (mv > 0.1) m.yaw += angleTo(m.yaw, def.fly ? Math.atan2(dx, dz) : Math.atan2(m.vx, m.vz)) * Math.min(1, mdt * 6);
      m.ph += mdt * (m.type === "skitter" || m.type === "mite" ? 9 : m.type === "gloop" ? 5 : 3.6) * Math.min(1.6, mv / Math.max(0.5, def.speed * 0.6));
      if (Math.random() < mdt * 0.07) sfxAt(m.type === "bone" ? "rattle" : m.type === "skitter" || m.type === "mite" ? "hiss" : m.type === "gloop" ? "squish" : m.type === "ember" ? "flap" : m.type === "crag" ? "rumble" : (["grunt", "growl", "moan"] as const)[Math.floor(Math.random() * 3)], m.x, 1.5, m.z, { rate: 0.85 + m.seed * 0.3 + (m.type === "mite" ? 0.5 : 0) - (m.s > 1.4 ? 0.3 : 0), gain: 0.8 });
      if (m.champ && Math.random() < mdt * 4) c.fx.spark(m.x + (Math.random() - 0.5) * m.r * 2, m.y + Math.random() * 2 * m.s, m.z + (Math.random() - 0.5) * m.r * 2, 1, F.w.accent, 1.5);
      if (m.hexed > 0 && Math.random() < mdt * 6) c.fx.spark(m.x + (Math.random() - 0.5) * m.r * 2, m.y + Math.random() * 2 * m.s, m.z + (Math.random() - 0.5) * m.r * 2, 1, "#C84AFF", 1);
    }
    this.alive = alive;
    if (this.boss) this.updateBoss(dt, c);
  }

  // ---------------------------------------------------------------- damage
  damage(m: Mob, dmg: number, c: Ctx, how: "shot" | "head" | "blast" | "burn" | "melee", dx: number, dz: number) {
    if (!m.alive || m.under) return false;
    if (m.hexed > 0) dmg *= 0.5;
    m.hp -= dmg; m.hit = 1;
    if (how !== "burn") m.flinch = Math.min(1, m.flinch + dmg / Math.max(60, m.maxHp * 0.25));
    if (m.state === "rise" && m.t < 0.5) m.t = 0.5;
    if (m.hp <= 0) { this.kill(m, c, how, dx, dz); return true; }
    return false;
  }
  kill(m: Mob, c: Ctx, how: "shot" | "head" | "blast" | "burn" | "melee", dx: number, dz: number) {
    if (!m.alive) return;
    m.alive = false; m.dead = true; m.t = 0; m.state = "dead"; m.hp = 0; m.under = false;
    m.dieDir = Math.random() < 0.7 ? -1 : 1;
    m.noHead = how === "head" && m.def.body !== "cube" && m.def.body !== "spider";
    m.pop = (how === "blast" && Math.random() < 0.55) || m.def.body === "cube" || m.type === "mite";
    const H = HIT[m.def.body], y = m.y + H.by * m.s;
    if (m.noHead) c.fx.chunks(m.x, m.y + H.hy * m.s, m.z, 10, m.colA, 5, 0.12);
    c.fx.burst(m.x, y, m.z, m.pop ? 24 : 10, m.colA, m.colB, m.pop ? 6 : 3.5, dx, dz);
    sfxAt(m.pop ? "pop" : "poof", m.x, 1, m.z, { rate: 0.9 + Math.random() * 0.2 });
    if (m.def.boom) {
      const r = m.def.boom.r;
      c.boom(m.x, m.z, r, m.def.boom.dmg * c.plan.dmgK, true);
      for (const o of this.list) if (o.alive && o !== m && Math.hypot(o.x - m.x, o.z - m.z) < r) this.damage(o, 260, c, "blast", o.x - m.x, o.z - m.z);
    }
    if (m.def.split && m.s > 0.9 && !c.attract) {
      // a Gloopcube splits in two little ones
      for (const sx of [-1, 1]) { const k = this.spawn(m.type, m.x + sx * 0.8, m.z + (Math.random() - 0.5), c.plan, c.field.w, { hpK: 0.4, scale: 0.6 }); if (k) { k.vx = sx * 4; k.cd = 0.8; } }
    }
    if (m.champ) c.fx.blast(m.x, 1.5, m.z, 1.2, c.field.w.accent);
    if (m.s > 1.4) c.fx.ring(m.x, m.z, 2 + m.s, "#A89A7A", 0.4);
    c.killed(m, how);
  }

  // ---------------------------------------------------------------- the boss's brain
  private updateBoss(dt: number, c: Ctx) {
    const b = this.boss!; const hero = c.hero;
    b.t += dt * c.slow; b.hit = Math.max(0, b.hit - dt * 5);
    if (b.dead > 0) { b.dead += dt; if (b.dead > 3.2) { b.batch.dispose(); this.boss = null; } return; }
    const dx = hero.x - b.x, dz = hero.z - b.z, dist = Math.hypot(dx, dz) || 1;
    const S = b.def.scale, step = c.slow * dt;
    if (b.move === "intro") { b.y = b.body === "cube" ? Math.abs(Math.sin(b.t * 3)) * 2 : 0; if (b.t > 3.2) { b.move = "walk"; b.t = 0; b.y = 0; } return; }
    if (!c.attract) c.field.addBlight(b.x, b.z, 3, 0.4 * step);
    b.summonT -= step;
    if (b.summonT <= 0 && (b.def.moves.includes("summon") || b.def.moves.includes("brood"))) { b.summonT = 14 - c.plan.d * 5; for (let k = 0; k < 4 + Math.floor(c.plan.d * 4); k++) { const a = Math.random() * Math.PI * 2; c.bossMinion(b.def.kind === "queen" ? "skitter" : b.def.kind === "monarch" ? "gloop" : Math.random() < 0.5 ? "mite" : "moss", b.x + Math.cos(a) * 5, b.z + Math.sin(a) * 5); } sfxAt("bossRoar", b.x, 3, b.z, { gain: 0.8 }); }
    switch (b.move) {
      case "walk": {
        b.cd -= step;
        b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * Math.min(1, step * 2.5);
        const sp = b.def.speed * (1 + c.plan.d * 0.3);
        if (dist > S * 0.9) { b.x += Math.sin(b.yaw) * sp * step; b.z += Math.cos(b.yaw) * sp * step; c.field.collide(b, S * 0.5, true); }
        b.ph += step * 2.4;
        if (b.body === "cube") b.y = Math.max(0, Math.sin(b.ph * 1.2)) * 1.4;
        if (Math.sin(b.ph) > 0.98 && Math.random() < 0.5) sfxAt("bossStep", b.x, 0, b.z);
        if (dist < S * 0.95 + 0.5 && b.cd < 1.5) { b.move = "swipe"; b.t = 0; }
        else if (b.cd <= 0) {
          const opts = b.def.moves.filter((m) => m !== "summon" && m !== "brood");
          b.move = opts[Math.floor(Math.random() * opts.length)] ?? "walk"; b.t = 0; b.tx = hero.x; b.tz = hero.z;
          if (b.move === "charge") sfxAt("bossCharge", b.x, 3, b.z);
        }
        break;
      }
      case "swipe":
        if (b.t > 0.55 && b.cd > -50) { b.cd = -99; if (dist < S * 1.1 + 0.8) c.hurtHero(b.def.dmg * c.plan.dmgK, b.x, b.z, true); sfxAt("smash", b.x, 2, b.z, { rate: 0.6, gain: 1.4 }); }
        if (b.t > 1.1) { b.move = "walk"; b.t = 0; b.cd = 2.5; }
        break;
      case "charge": {
        if (b.t < 0.8) { b.yaw += angleTo(b.yaw, Math.atan2(b.tx - b.x, b.tz - b.z)) * Math.min(1, step * 6); break; }
        const sp = 15;
        b.x += Math.sin(b.yaw) * sp * step; b.z += Math.cos(b.yaw) * sp * step; b.ph += step * 8;
        const ox = b.x, oz = b.z; c.field.collide(b, S * 0.5, true);
        if (Math.random() < step * 20) c.fx.chunks(b.x, 0.2, b.z, 2, c.field.w.dirt, 3, 0.2);
        if (Math.hypot(hero.x - b.x, hero.z - b.z) < S * 0.7 + 0.6 && b.cd > -50) { b.cd = -99; c.hurtHero(b.def.dmg * 1.4 * c.plan.dmgK, b.x, b.z, true); }
        if (b.t > 2.2 || Math.abs(ox - b.x) + Math.abs(oz - b.z) > 0.01) { b.move = "walk"; b.t = 0; b.cd = 2.5; c.fx.ring(b.x, b.z, 6, "#E8C890", 0.5); sfxAt("bossSlam", b.x, 0, b.z, { gain: 0.8 }); }
        break;
      }
      case "slam": case "stomp": case "hop": case "blinkstrike":
        if (b.move === "hop" && b.t < 0.9) { const k = b.t / 0.9; b.y = Math.sin(k * Math.PI) * 9; b.x += (b.tx - b.x) * Math.min(1, step * 2.2); b.z += (b.tz - b.z) * Math.min(1, step * 2.2); }
        if (b.move === "blinkstrike" && b.t < 0.3 && b.cd > -40) { b.cd = -40; c.fx.burst(b.x, 3, b.z, 20, "#1E1A2A", "#E08AFF", 5, 0, 0, false); const a = Math.random() * Math.PI * 2; b.x = hero.x + Math.cos(a) * 6; b.z = hero.z + Math.sin(a) * 6; c.field.collide(b, S * 0.5, true); c.fx.burst(b.x, 3, b.z, 20, "#1E1A2A", "#E08AFF", 5, 0, 0, false); sfxAt("blink", b.x, 3, b.z, { gain: 1.4 }); }
        if (b.t > 0.9 && b.cd > -50) {
          b.cd = -99; b.y = 0;
          const R = b.move === "slam" ? 7.5 : b.move === "hop" ? 9 : 10;
          c.fx.ring(b.x, b.z, R, "#FFB060", 0.6); c.fx.chunks(b.x, 0.3, b.z, 26, c.field.w.dirt, 8, 0.25); c.fx.blast(b.x + Math.sin(b.yaw) * 2, 0.5, b.z + Math.cos(b.yaw) * 2, 1.4);
          sfxAt("bossSlam", b.x, 0, b.z, { gain: 1.3 });
          c.boom(b.x, b.z, 3.5, 0, true);
          if (dist < R) c.hurtHero(b.def.dmg * 1.2 * c.plan.dmgK * (1 - dist / R * 0.5), b.x, b.z, true);
        }
        if (b.t > 1.6) { b.move = "walk"; b.t = 0; b.cd = 3; }
        break;
      case "boulder":
        if (b.t > 0.8 && b.cd > -50) { b.cd = -99; c.enemyShot("boulder", b.x, S * 2.2, b.z, hero.x, 0, hero.z, b.def.dmg * c.plan.dmgK); }
        if (b.t > 1.4) { b.move = "walk"; b.t = 0; b.cd = 2.6; }
        break;
      case "fireballs":
        if (b.t > 0.6 && b.cd > -50) { b.cd = -99; for (let k = 0; k < 5; k++) c.enemyShot("fireball", b.x, S * 1.8, b.z, hero.x + (Math.random() - 0.5) * 8, 0.5, hero.z + (Math.random() - 0.5) * 8, b.def.dmg * 0.5 * c.plan.dmgK); sfxAt("spit", b.x, 3, b.z, { rate: 0.6 }); }
        if (b.t > 1.3) { b.move = "walk"; b.t = 0; b.cd = 2.8; }
        break;
      case "web": case "pools":
        if (b.t > 0.6 && b.cd > -50) { b.cd = -99; for (let k = 0; k < 4; k++) c.enemyShot("web", b.x, S * 1.4, b.z, hero.x + (Math.random() - 0.5) * 7, 0, hero.z + (Math.random() - 0.5) * 7, b.def.dmg * 0.35 * c.plan.dmgK); sfxAt("spit", b.x, 3, b.z, { rate: 0.7 }); if (b.move === "pools") c.field.addBlight(hero.x, hero.z, 5, 0.6); }
        if (b.t > 1.3) { b.move = "walk"; b.t = 0; b.cd = 2.8; }
        break;
      default: b.move = "walk";
    }
  }
  damageBoss(dmg: number, c: Ctx) {
    const b = this.boss; if (!b || b.dead > 0 || b.move === "intro") return false;
    b.hp -= dmg; b.hit = 1;
    if (b.hp <= 0) {
      b.hp = 0; b.dead = 0.001; b.y = 0;
      c.fx.blast(b.x, 3, b.z, 3, c.field.w.accent); c.fx.burst(b.x, 3, b.z, 50, b.color, c.field.w.accent, 10, 0, 0);
      sfxAt("boomHuge", b.x, 2, b.z); sfxAt("bossRoar", b.x, 3, b.z, { rate: 0.7 });
      c.bossDown();
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- hit tests
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number, skip: Mob | null, out: { m: Mob | null; t: number; head: boolean }) {
    out.m = null; out.t = maxD; out.head = false;
    for (const m of this.list) {
      if (!m.alive || m === skip || m.under) continue;
      const H = HIT[m.def.body], S = m.s, fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
      const bz = m.def.body === "spider" ? -0.25 * S : 0;
      let t = rayS(ox, oy, oz, dx, dy, dz, m.x + fx * bz, m.y + H.by * S, m.z + fz * bz, H.br * S);
      if (t > 0 && t < out.t) { out.m = m; out.t = t; out.head = false; }
      t = rayS(ox, oy, oz, dx, dy, dz, m.x, m.y + H.ly * S, m.z, H.lr * S); if (t > 0 && t < out.t) { out.m = m; out.t = t; out.head = false; }
      if (!m.noHead) {
        t = rayS(ox, oy, oz, dx, dy, dz, m.x + fx * H.hz * S, m.y + H.hy * S, m.z + fz * H.hz * S, H.hr * S);
        if (t > 0 && t <= out.t + 0.25) { out.m = m; out.t = Math.min(t, out.t); out.head = true; }
      }
    }
    return out.m;
  }
  rayBoss(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number) {
    const b = this.boss; if (!b || b.dead > 0) return -1;
    const S = b.def.scale, H = HIT[b.body];
    let t = rayS(ox, oy, oz, dx, dy, dz, b.x, b.y + H.by * S, b.z, Math.max(0.7, H.br * 1.2) * S);
    const t2 = rayS(ox, oy, oz, dx, dy, dz, b.x, b.y + H.hy * S, b.z, H.hr * 1.3 * S);
    if (t2 > 0 && (t < 0 || t2 < t)) t = t2;
    return t > 0 && t < maxD ? t : -1;
  }

  // ---------------------------------------------------------------- drawing
  draw(blobs: Blobs, accent: string) {
    for (const b of this.batches.values()) b.begin();
    TMPC.set(accent);
    for (const m of this.list) {
      if (!m.alive && !m.dead) continue;
      if (m.dead && m.t > (m.pop ? 0.22 : 2.2)) { m.dead = false; continue; }
      const p = _p; poseReset(p);
      p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.s = m.s;
      const body = m.def.body;
      if (m.dead) {
        if (m.pop) continue;
        if (body === "spider") { poseScuttle(p, m.ph, 0); p.roll = Math.min(Math.PI, m.t * 6); p.y += 0.3 - (m.t > 1.2 ? (m.t - 1.2) * 0.6 : 0); }
        else if (body === "flyer") { poseFlap(p, m.t, 0); p.pitch = 1.2; p.aLz = 1; p.aRz = 1; }
        else { poseDie(p, m.t, m.dieDir); p.noHead = m.noHead; }
      } else if (m.state === "rise") { poseShamble(p, m.ph, 0.3, m.seed); poseRise(p, m.t / 1.1); }
      else if (m.state === "burrow") { p.y = -2.4; }
      else {
        switch (body) {
          case "spider": poseScuttle(p, m.ph, 1); if (m.state === "attack") { const k = Math.sin(Math.min(1, m.t * 2.2) * Math.PI); p.aLx = -0.9 * k; p.aRx = -0.9 * k; p.pitch = -0.25 * k; } if (m.state === "leap") { p.aLx = -0.8; p.aRx = -0.8; p.lLx = 0.6; p.lRx = 0.6; } break;
          case "cube": poseHop(p, m.ph, 1); if (m.state === "attack") p.pitch = 0.3; break;
          case "flyer": poseFlap(p, m.t, m.state === "shoot" ? 1 : 0); if (m.state === "shoot") p.headPitch = -0.4; break;
          case "short": poseWaddle(p, m.ph, 1); if (m.fuse > 0) { p.s *= 1 + Math.sin(m.fuse * 40) * 0.06; } break;
          default:
            if (m.type === "mite" || m.type === "skitter") poseSprint(p, m.ph); else poseShamble(p, m.ph, m.type === "bone" ? 0.7 : 1, m.seed);
            if (m.type === "bone" || m.type === "shell") { p.aLx = -0.4 + Math.sin(m.ph) * 0.2; p.aRx = -0.4 - Math.sin(m.ph) * 0.2; p.lean = 0.05; }
            if (m.state === "attack") poseClaw(p, m.t * 2.2 * Math.max(0.6, m.def.atk), false);
            if (m.state === "leap") { p.aLx = -2.6; p.aRx = -2.6; p.lLx = -0.8; p.lRx = 0.6; p.lean = 0.6; }
            if (m.state === "shoot") { p.aLx = -Math.PI / 2; p.aLz = -0.1; p.aRx = -Math.PI / 2 + Math.min(1, m.t * 2) * 0.6; p.aRz = 0.5; p.headPitch = -0.1; }
            if (m.state === "cast") poseCast(p, m.t / 0.9);
        }
      }
      if (m.flinch > 0 && !m.dead && body !== "cube" && body !== "spider") poseFlinch(p, m.flinch);
      // the wraith floats, robe swaying, legs still
      if (m.type === "blink" && !m.dead) { p.y += 0.35 + Math.sin(m.t * 2.2 + m.seed * 6) * 0.08; p.lLx = 0; p.lRx = 0; p.roll = Math.sin(m.t * 1.3) * 0.05; }
      let r = 1, g = 1, bb = 1;
      if (m.frozen > 0) { r = 0.75; g = 1.15; bb = 1.6; } else if (m.chill > 0) { r = 0.85; g = 1; bb = 1.3; }
      if (m.burn > 0) { r *= 1.35; g *= 0.85; bb *= 0.7; }
      if (m.hexed > 0) { r *= 1.15; g *= 0.8; bb *= 1.35; }
      if (m.champ) { r = r * 0.7 + TMPC.r * 0.6; g = g * 0.7 + TMPC.g * 0.6; bb = bb * 0.7 + TMPC.b * 0.6; }
      if (m.fuse > 0 && Math.floor(m.fuse * 12) % 2 === 0) { r += 1.2; g += 1.2; bb += 1.2; }
      const h = m.hit * 1.4; p.r = r + h; p.g = g + h; p.b = bb + h;
      m.batch.add(p);
      if ((!m.dead || m.t < 1) && m.state !== "burrow") blobs.add(m.x, m.z, m.r * 1.4 * (m.y > 0.4 ? 0.6 : 1), m.def.fly ? 0.03 : 0.02);
    }
    for (const b of this.batches.values()) b.end();
    const B = this.boss;
    if (B) {
      B.batch.begin();
      const p = _p; poseReset(p);
      p.x = B.x; p.y = B.y; p.z = B.z; p.yaw = B.yaw; p.s = B.def.scale;
      if (B.dead > 0) { if (B.body === "spider") { p.roll = Math.min(Math.PI, B.dead * 3); p.y = 0.5 - B.dead * 0.3; } else if (B.body === "cube") { p.s *= Math.max(0.01, 1 - B.dead * 0.4); } else poseDie(p, B.dead * 0.6, -1); }
      else if (B.body === "spider") { poseScuttle(p, B.ph, B.move === "walk" || B.move === "charge" ? 1 : 0.2); if (B.move === "intro" || B.move === "web") { p.aLx = -1; p.aRx = -1; p.pitch = -0.3; } if (B.move === "swipe") { const k = Math.sin(Math.min(1, B.t * 1.6) * Math.PI); p.aLx = -1.1 * k; p.aRx = -1.1 * k; } }
      else if (B.body === "cube") { poseHop(p, B.ph, 0.4); if (B.move === "intro") p.pitch = Math.sin(B.t * 6) * 0.15; }
      else {
        poseShamble(p, B.ph, B.move === "walk" || B.move === "charge" ? 1 : 0.2, 0.3);
        if (B.move === "intro") { p.aLx = -2.8 + Math.sin(B.t * 8) * 0.3; p.aRx = -2.8 - Math.sin(B.t * 8) * 0.3; p.aLz = 0.6; p.aRz = 0.6; p.headPitch = -0.6; p.lean = -0.2; }
        if (B.move === "swipe") poseClaw(p, B.t * 1.6, false);
        if (B.move === "charge") { p.lean = 0.7; p.headPitch = -0.4; }
        if (B.move === "slam" || B.move === "stomp" || B.move === "blinkstrike") { const k = Math.min(1, B.t / 0.9); p.aLx = -3 + k * 2.6; p.aRx = -3 + k * 2.6; p.lean = -0.3 + k * 0.9; if (B.move === "stomp") p.lRx = -1.2 * Math.sin(k * Math.PI); }
        if (B.move === "boulder" || B.move === "fireballs") { const k = Math.min(1, B.t / 0.8); p.aRx = -3.0 + k * 1.6; p.lean = -0.2 + k * 0.4; }
      }
      if (B.def.kind === "herald" && B.dead <= 0) p.y += 0.6 + Math.sin(B.t * 1.6) * 0.15;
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
const TMPC2 = new THREE.Color();
function mixC(a: string, b: string, t: number) { TMPC.set(a).lerp(TMPC2.set(b), t); return `#${TMPC.getHexString()}`; }
