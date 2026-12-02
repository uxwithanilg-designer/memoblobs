// Blockshot Rivals — the other fighters in the arena: your squadmates and the rival crews. Every bot sees (field of view
// and line of sight, checked a few times a second), remembers where it last saw you, reacts after a moment (quicker on
// harder nights), swings its aim onto its target with a little lag and wobble, and fires its own gun with that gun's
// rate, magazine, reload and bursts — a shot lands by chance (its skill, the gun's spread, the range, how fast the
// target is moving, smoke and flashbangs all count), and the tracer flies either way. They strafe while they shoot,
// keep to their gun's favourite range, jump and slide, back off to cover to heal when they're hurt, throw grenades at
// groups and through doors, slash with blades up close, play the round's objective (the game decides where each one
// should go), and come back at their base after a few seconds. Champions bring their own kit: a jetpack and rockets, a
// front shield, blink-teleports, a minigun, decoy clones, a perched sniper with a laser sight, a katana dash, grenade
// storms, a healing aura or a titan's ground slam. Bodies are drawn with the instanced rig (one batch per look), guns
// in their hands are instanced too, and nothing is allocated per frame.
import * as THREE from "three";
import { RigBatch, newPose, poseAim, poseDie, poseFlinch, poseJump, poseReset, poseRun, poseSlide, poseSwing, poseThrow, poseCheer, poseDance, Blobs } from "./rig";
import { fighterParts, gunGeo } from "./models";
import { BLADES, GUNS, type BladeId, type GunId, type Look } from "./gear";
import type { ArenaField, Perch } from "./arena";
import type { Fx } from "./fx";
import type { ChampKit } from "./crews";
import { sfxAt, type RivalsSfx } from "./sound";
import { angleTo, clamp, damp } from "./util";

export interface Body { id: number; x: number; y: number; z: number; team: number; alive: boolean; invis: number; vx: number; vz: number }
export interface Bot extends Body {
  name: string; tag: string; color: string; look: string; batch: RigBatch | null; s: number;
  vy: number; yaw: number; aimYaw: number; aimPitch: number; ground: boolean;
  hp: number; maxHp: number; armor: number; dmgK: number; lastHit: number;
  gun: GunId; mag: number; reloadT: number; shotT: number; burstLeft: number; blade: BladeId; slashT: number; nadeT: number; throwT: number;
  dead: boolean; deadT: number; respawn: number; spawnT: number;
  target: Body | null; seenT: number; lostT: number; lastX: number; lastZ: number; react: number; thinkT: number;
  goalX: number; goalZ: number; hasGoal: boolean; strafe: number; strafeT: number; jumpT: number; slideT: number; coverT: number;
  skill: number; kills: number; deaths: number; streak: number; score: number;
  champ: boolean; kit: ChampKit | null; kitT: number; kitA: number; shieldUp: boolean;
  bounty: boolean; vip: boolean; clone: boolean; flag: number; perch: Perch | null; melee: boolean;
  ph: number; run: number; hit: number; flinch: number; stun: number; blind: number; dieDir: number; gunHide: number;
  stuck: number; chkX: number; chkZ: number; chkT: number; dance: number;
}
export interface BotCtx {
  field: ArenaField; fx: Fx; now: number; d: number; only: "blades" | "snipers" | null; ffa: boolean; bighead: boolean;
  /** the player (team 0) — a body like the others */
  me: Body;
  /** where a bot should go for the round's objective (true if it set out) */
  goal: (b: Bot, out: { x: number; z: number }) => boolean;
  /** a shot / slash / blast landed on someone */
  damage: (victim: Body, dmg: number, by: Bot, head: boolean, how: "shot" | "blade" | "blast") => void;
  /** a projectile from a bot (bow, splat, rockets, stars, grenades) */
  launch: (by: Bot, kind: "arrow" | "paint" | "rocket" | "star" | "frag" | "popper", x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number) => void;
  /** smoke near a point blocks sight (0..1 how much) */
  smokeAt: (x: number, z: number) => number;
  /** the round lets fallen fighters come back */
  respawns: boolean;
  spawnFor: (b: Bot, out: { x: number; z: number }) => void;
  slow: number;
}

const _pose = newPose();
const _dir = { x: 0, z: 0 }, _goal = { x: 0, z: 0 }, _sp = { x: 0, z: 0 };
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const EYE = 1.55;
const GUN_SND: Partial<Record<GunId, RivalsSfx>> = { ar: "ar", burst: "burst", kilo: "kilo", zip: "smg", boom: "shotgun", bolt: "sniper", dmr: "dmr", hammer: "lmg", pulse: "pulse", bow: "bow", splat: "paint", pistol: "pistol", cannon: "cannon", stars: "star", twins: "smg", drum: "shotgun", minigun: "minigun", rocket: "rocket", popper: "popper", laser: "laser" };

export class Bots {
  readonly list: Bot[] = [];
  private batches = new Map<string, RigBatch>();
  private guns = new Map<GunId, THREE.InstancedMesh>(); private gunN = new Map<GunId, number>();
  private nextId = 1;
  constructor(private scene: THREE.Scene, private mat: THREE.Material, private shadows: boolean) {}

  // ---------------------------------------------------------------- roster
  private batchFor(key: string, look: Look): RigBatch {
    let b = this.batches.get(key);
    if (!b) { b = new RigBatch(fighterParts(look), 14, this.mat, this.shadows); b.addTo(this.scene); this.batches.set(key, b); }
    return b;
  }
  add(o: { name: string; tag: string; color: string; team: number; look: Look; lookKey: string; gun: GunId; blade: BladeId; skill: number; hp: number; dmgK: number; x: number; z: number; champ?: ChampKit | null; s?: number; armor?: number }): Bot {
    const b: Bot = {
      id: this.nextId++, x: o.x, y: 0, z: o.z, vx: 0, vz: 0, team: o.team, alive: true, invis: 0,
      name: o.name, tag: o.tag, color: o.color, look: o.lookKey, batch: this.batchFor(o.lookKey, o.look), s: o.s ?? 1,
      vy: 0, yaw: o.z > 0 ? Math.PI : 0, aimYaw: o.z > 0 ? Math.PI : 0, aimPitch: 0, ground: true,
      hp: o.hp, maxHp: o.hp, armor: o.armor ?? 0, dmgK: o.dmgK, lastHit: -99,
      gun: o.gun, mag: GUNS[o.gun].mag || 999, reloadT: 0, shotT: 0.5 + Math.random(), burstLeft: 0, blade: o.blade, slashT: 0, nadeT: 6 + Math.random() * 8, throwT: 0,
      dead: false, deadT: 0, respawn: 0, spawnT: 1.5,
      target: null, seenT: 0, lostT: 99, lastX: 0, lastZ: 0, react: 0, thinkT: Math.random() * 0.25,
      goalX: 0, goalZ: 0, hasGoal: false, strafe: Math.random() < 0.5 ? -1 : 1, strafeT: 1, jumpT: 2 + Math.random() * 4, slideT: 0, coverT: 0,
      skill: o.skill, kills: 0, deaths: 0, streak: 0, score: 0,
      champ: !!o.champ, kit: o.champ ?? null, kitT: 4, kitA: 0, shieldUp: o.champ === "shield",
      bounty: false, vip: false, clone: false, flag: -1, perch: null, melee: false,
      ph: Math.random() * 6, run: 0, hit: 0, flinch: 0, stun: 0, blind: 0, dieDir: 1, gunHide: 0,
      stuck: 0, chkX: o.x, chkZ: o.z, chkT: 1, dance: Math.floor(Math.random() * 4),
    };
    this.list.push(b);
    return b;
  }
  clear() { this.list.length = 0; }
  dispose() {
    for (const b of this.batches.values()) b.dispose();
    for (const g of this.guns.values()) { g.geometry.dispose(); g.dispose(); g.removeFromParent(); }
    this.batches.clear(); this.guns.clear();
  }
  get alive() { let n = 0; for (const b of this.list) if (b.alive) n++; return n; }
  teamAlive(t: number) { let n = 0; for (const b of this.list) if (b.alive && b.team === t && !b.clone) n++; return n; }

  // ---------------------------------------------------------------- hits
  /** a ray against every fighter (body cylinder + head box); returns the nearest hit or null */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, skipTeam: number, out: { b: Bot | null; t: number; head: boolean }, bighead: boolean) {
    out.b = null; out.t = maxT; out.head = false;
    for (const b of this.list) {
      if (!b.alive || b.team === skipTeam && skipTeam >= 0) continue;
      const cx = b.x - ox, cz = b.z - oz, along = cx * dx + cz * dz;
      const L2 = dx * dx + dz * dz;
      if (along < 0 && cx * cx + cz * cz > 1) continue;
      const S = b.s;
      // head first (a box round the head)
      const hy = b.y + (1.72 + (bighead ? 0.12 : 0)) * S, hr = (bighead ? 0.48 : 0.32) * S;
      const th = rayBox(ox, oy, oz, dx, dy, dz, b.x - hr, hy - hr, b.z - hr, b.x + hr, hy + hr, b.z + hr);
      if (th > 0 && th < out.t) { out.t = th; out.b = b; out.head = true; }
      // the body
      const r = 0.42 * S;
      const tb = rayBox(ox, oy, oz, dx, dy, dz, b.x - r, b.y, b.z - r, b.x + r, b.y + 1.45 * S, b.z + r);
      if (tb > 0 && tb < out.t) { out.t = tb; out.b = b; out.head = false; }
      void L2;
    }
    return out.b;
  }
  /** damage a bot; returns true if this killed it */
  hurt(b: Bot, dmg: number, head: boolean, fromX: number, fromZ: number, now: number, how: "shot" | "blade" | "blast"): boolean {
    if (!b.alive || b.spawnT > 0) return false;
    let d = dmg;
    if (b.armor && !head && how !== "blade") d *= 1 - b.armor;
    if (b.kit === "shield" && b.shieldUp && how === "shot") {
      const a = Math.atan2(fromX - b.x, fromZ - b.z);
      if (Math.abs(angleTo(b.yaw, a)) < 0.9) { d *= 0.08; }
    }
    b.hp -= d; b.hit = 1; b.flinch = Math.min(1, b.flinch + (head ? 0.8 : 0.35)); b.lastHit = now;
    // turn toward whoever shot (if we don't already have someone)
    if (!b.target || b.lostT > 1) { b.lastX = fromX; b.lastZ = fromZ; b.lostT = 0.5; }
    if (b.hp <= 0) { b.hp = 0; this.down(b, fromX, fromZ); return true; }
    return false;
  }
  down(b: Bot, fx: number, fz: number) {
    b.alive = false; b.dead = true; b.deadT = 0; b.deaths++; b.streak = 0;
    b.dieDir = Math.cos(Math.atan2(b.x - fx, b.z - fz) - b.yaw) > 0 ? 1 : -1;
    b.target = null; b.flag = -1;
  }
  revive(b: Bot, x: number, z: number) {
    Object.assign(b, { alive: true, dead: false, deadT: 0, hp: b.maxHp, x, z, y: 0, vx: 0, vz: 0, vy: 0, spawnT: 1.6, target: null, lostT: 99, reloadT: 0, mag: GUNS[b.gun].mag || 999, flag: -1, stun: 0, blind: 0, coverT: 0 });
    b.yaw = b.aimYaw = z > 0 ? Math.PI : 0;
  }

  // ---------------------------------------------------------------- thinking and moving
  update(dt: number, c: BotCtx) {
    const F = c.field, me = c.me;
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i];
      b.hit = Math.max(0, b.hit - dt * 5); b.flinch = Math.max(0, b.flinch - dt * 3);
      if (!b.alive) {
        b.deadT += dt;
        if (b.clone) continue;
        if (c.respawns && b.deadT > b.respawn) { c.spawnFor(b, _sp); this.revive(b, _sp.x, _sp.z); }
        continue;
      }
      if (b.spawnT > 0) b.spawnT -= dt;
      if (b.stun > 0) { b.stun -= dt; continue; }
      if (b.blind > 0) b.blind -= dt;
      // health comes back after a few quiet seconds
      if (c.now - b.lastHit > 5 && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.1 * dt);
      const g = GUNS[b.gun];
      b.shotT -= dt; b.slashT = Math.max(0, b.slashT - dt); b.gunHide = Math.max(0, b.gunHide - dt); b.nadeT -= dt; b.throwT = Math.max(0, b.throwT - dt); b.kitT -= dt;
      if (b.reloadT > 0) { b.reloadT -= dt; if (b.reloadT <= 0) b.mag = g.mag; }
      // ---- seeing (a few times a second, staggered)
      b.thinkT -= dt;
      if (b.thinkT <= 0) {
        b.thinkT = 0.18 + Math.random() * 0.1;
        let best: Body | null = null, bd = (c.only === "snipers" ? 110 : 72) * (b.blind > 0 ? 0 : 1);
        const ex = b.x, ey = b.y + EYE * b.s, ez = b.z;
        const consider = (t: Body) => {
          if (!t.alive || t === b || (t.team === b.team && !c.ffa) || t.invis > 0) return;
          const dx = t.x - ex, dz = t.z - ez, dd = Math.hypot(dx, dz);
          if (dd > bd) return;
          const ang = Math.abs(angleTo(b.yaw, Math.atan2(dx, dz)));
          if (ang > 1.75 && dd > 9 && t !== b.target) return;
          if (c.smokeAt((t.x + ex) / 2, (t.z + ez) / 2) > 0.5) return;
          if (!F.sees(ex, ey, ez, t.x, t.y + 1.2, t.z)) return;
          const pri = b.team === 0 ? ((t as Bot).champ || (t as Bot).bounty ? 0.5 : 1) : (t as Bot).vip ? 0.4 : 1;
          best = t; bd = dd * (t === b.target ? 0.75 : 1) * pri;
        };
        if (me.team !== b.team || c.ffa) consider(me);
        for (const o of this.list) if (o !== b) consider(o);
        if (best) {
          const t: Body = best;
          if (b.target !== t) { b.react = (0.55 - b.skill * 0.42) * (0.7 + Math.random() * 0.6); b.seenT = 0; }
          b.target = t; b.lostT = 0; b.lastX = t.x; b.lastZ = t.z;
        } else if (b.target) { b.lostT += 0.25; if (b.lostT > 3.5 || !b.target.alive) b.target = null; }
        else b.lostT += 0.25;
        b.hasGoal = c.goal(b, _goal); if (b.hasGoal) { b.goalX = _goal.x; b.goalZ = _goal.z; }
      }
      const t = b.target, sees = !!t && b.lostT === 0;
      if (sees) { b.seenT += dt; b.react -= dt; }
      // ---- where to go
      let mx = 0, mz = 0, spd = 6.1 * (b.champ && b.kit === "titan" ? 0.8 : 1) * (b.kit === "minigun" && b.kitA > 0 ? 0.45 : 1);
      const dist = t ? Math.hypot(t.x - b.x, t.z - b.z) : 99;
      const melee = c.only === "blades" || b.melee || (b.kit === "berserk" && dist < 14);
      const pref = melee ? 1.2 : c.only === "snipers" ? 34 : g.pref;
      if (b.perch) {
        // perched: hold the roof, step about a little
        const P = b.perch; if (b.strafeT <= 0) { b.strafeT = 1 + Math.random() * 2; b.strafe = -b.strafe; }
        b.strafeT -= dt; const ax = Math.sin(b.yaw + Math.PI / 2), az = Math.cos(b.yaw + Math.PI / 2);
        mx = ax * b.strafe * 0.4; mz = az * b.strafe * 0.4;
        b.x = clamp(b.x, P.x0, P.x1); b.z = clamp(b.z, P.z0, P.z1);
      } else if (b.coverT > 0) {
        b.coverT -= dt; mx = b.goalX - b.x; mz = b.goalZ - b.z; spd *= 1.1;
        if (Math.hypot(mx, mz) < 0.8) { mx = 0; mz = 0; }
      } else if (sees && t && !(b.flag >= 0) && !b.vip) {
        // fighting: hold the gun's range, strafe, sometimes jump or slide in
        const ux = (t.x - b.x) / (dist || 1), uz = (t.z - b.z) / (dist || 1);
        b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = 0.6 + Math.random() * 1.4; b.strafe = Math.random() < 0.5 ? -1 : 1; }
        let fwd = dist > pref * 1.35 ? 1 : dist < pref * 0.6 ? -0.8 : 0;
        if (melee) fwd = 1.2;
        // objective holders keep to the objective even when shooting
        if (b.hasGoal && Math.hypot(b.goalX - b.x, b.goalZ - b.z) > 3.5 && !melee) { const gx = b.goalX - b.x, gz = b.goalZ - b.z, gl = Math.hypot(gx, gz); mx = gx / gl * 0.7; mz = gz / gl * 0.7; }
        mx += ux * fwd + (-uz) * b.strafe * 0.85; mz += uz * fwd + ux * b.strafe * 0.85;
        spd *= melee ? 1.15 : 0.82;
        // hurt? back off to cover for a breather
        if (b.hp < b.maxHp * 0.32 && !b.champ && Math.random() < dt * 0.8 && F.covers.length) {
          let bc = F.covers[0], bs = 1e9;
          for (const cv of F.covers) { const d1 = Math.hypot(cv.x - b.x, cv.z - b.z), d2 = Math.hypot(cv.x - t.x, cv.z - t.z); const sc = d1 - d2 * 0.6; if (d1 < 22 && sc < bs) { bs = sc; bc = cv; } }
          b.goalX = bc.x; b.goalZ = bc.z; b.coverT = 3.2;
        }
      } else {
        // travelling: to the objective, to where the target was last seen, or roaming
        let gx: number, gz: number;
        if (b.hasGoal) { gx = b.goalX; gz = b.goalZ; }
        else if (t || b.lostT < 6) { gx = b.lastX; gz = b.lastZ; }
        else { if (b.strafeT <= 0 || !b.hasGoal) { b.strafeT = 5 + Math.random() * 5; b.goalX = (Math.random() - 0.5) * 60; b.goalZ = (Math.random() - 0.5) * 60; } b.strafeT -= dt; gx = b.goalX; gz = b.goalZ; }
        const gd = Math.hypot(gx - b.x, gz - b.z);
        if (gd > 1.2) {
          if (gd > 4 && F.walkable(b.x, b.z)) { const f = F.flowTo(gx, gz, c.now); if (F.steer(f, b.x, b.z, _dir)) { mx = _dir.x; mz = _dir.z; } else { mx = (gx - b.x) / gd; mz = (gz - b.z) / gd; } }
          else { mx = (gx - b.x) / gd; mz = (gz - b.z) / gd; }
        } else if (b.hasGoal) { b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = 0.8 + Math.random(); b.strafe = -b.strafe; } mx = Math.sin(c.now + b.id) * 0.35; mz = Math.cos(c.now * 0.8 + b.id) * 0.35; }
        if (b.flag >= 0 || b.vip) spd *= b.vip ? 0.62 : 0.92;
      }
      // ---- champion kits
      if (b.champ && b.kit) this.kit(b, dt, c, t, sees, dist);
      // ---- move
      const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
      const slow = c.slow * (b.flinch > 0.5 ? 0.6 : 1);
      // separation from other fighters
      let px = 0, pz = 0;
      for (const o of this.list) { if (o === b || !o.alive) continue; const dx = b.x - o.x, dz = b.z - o.z, d2 = dx * dx + dz * dz; if (d2 < 1.1 && d2 > 1e-4) { const d = Math.sqrt(d2); px += dx / d * (1.05 - d); pz += dz / d * (1.05 - d); } }
      if (b.slideT > 0) { b.slideT -= dt; spd *= 1.5; }
      b.vx = damp(b.vx, mx * spd * slow + px * 3, 0.1, dt); b.vz = damp(b.vz, mz * spd * slow + pz * 3, 0.1, dt);
      b.x += b.vx * dt; b.z += b.vz * dt;
      F.collide(b, 0.4 * b.s, b.y);
      // jumping, gravity, floors
      b.jumpT -= dt;
      if (b.ground && b.jumpT <= 0 && !b.perch) { b.jumpT = 2.5 + Math.random() * 5; if (sees && Math.random() < 0.5 + b.skill * 0.3) { b.vy = 8.2; b.ground = false; } else if (sees && Math.random() < 0.4) { b.slideT = 0.6; sfxAt("slide", b.x, 0.2, b.z, { gain: 0.5 }); } }
      const gy = F.floorAt(b.x, b.z, b.y);
      if (!b.ground || b.y > gy + 0.05) { b.ground = false; b.vy -= 24 * F.gravity * dt; b.y += b.vy * dt; const ce = F.ceilAt(b.x, b.z, b.y); if (b.y + 1.8 > ce) { b.y = ce - 1.8; b.vy = Math.min(0, b.vy); } if (b.y <= gy) { b.y = gy; b.vy = 0; b.ground = true; } }
      else b.y = gy;
      // stuck? pick a new way
      b.chkT -= dt; if (b.chkT <= 0) { b.chkT = 1.2; if (Math.hypot(b.x - b.chkX, b.z - b.chkZ) < 0.6 && ml > 0.3 && !sees) { b.stuck++; if (b.stuck > 2) { b.goalX = (Math.random() - 0.5) * 50; b.goalZ = (Math.random() - 0.5) * 50; b.hasGoal = false; b.lostT = 99; b.target = null; b.stuck = 0; b.strafeT = 4; } } else b.stuck = 0; b.chkX = b.x; b.chkZ = b.z; }
      // ---- aim
      const mv = Math.hypot(b.vx, b.vz);
      if (sees && t) {
        const ay = Math.atan2(t.x - b.x, t.z - b.z), ap = Math.atan2(t.y + 1.25 - (b.y + EYE * b.s), dist);
        const turn = (2.2 + b.skill * 7) * dt;
        b.aimYaw += clamp(angleTo(b.aimYaw, ay), -turn, turn); b.aimPitch = damp(b.aimPitch, ap, 0.08, dt);
        b.yaw += angleTo(b.yaw, b.aimYaw) * Math.min(1, dt * 12);
      } else if (mv > 0.5) { const ay = Math.atan2(b.vx, b.vz); b.yaw += angleTo(b.yaw, ay) * Math.min(1, dt * 8); b.aimYaw = b.yaw; b.aimPitch = damp(b.aimPitch, 0, 0.2, dt); }
      // ---- attack
      if (sees && t && b.react <= 0 && b.spawnT <= 0.6 && b.flag < 0 && !b.vip) {
        if (melee || dist < BLADES[b.blade].reach * 0.85 + 0.6) { if (dist < BLADES[b.blade].reach + 0.4 && b.slashT <= 0) this.slash(b, t, c); }
        else this.fire(b, t, dist, mv, c);
        if (b.nadeT <= 0 && !melee && c.only !== "snipers" && dist > 9 && dist < 26 && Math.random() < dt * (0.12 + b.skill * 0.25)) { b.nadeT = 9 + Math.random() * 9; b.throwT = 0.5; c.launch(b, "frag", b.x, b.y + 1.6, b.z, t.x + t.vx * 0.8, t.y, t.z + t.vz * 0.8, 95 * b.dmgK); sfxAt("throw", b.x, 1.5, b.z, { gain: 0.6 }); }
      }
      if (b.mag <= 0 && b.reloadT <= 0 && g.mag > 0) { b.reloadT = g.reload * 1.15; sfxAt("magOut", b.x, 1.4, b.z, { gain: 0.4 }); }
      // ---- animation phase
      b.run = damp(b.run, Math.min(1, mv / 6), 0.08, dt);
      b.ph += dt * (4 + mv * 1.2);
    }
  }

  private fire(b: Bot, t: Body, dist: number, mv: number, c: BotCtx) {
    const g = GUNS[b.gun];
    if (b.shotT > 0 || b.reloadT > 0 || b.mag <= 0) return;
    const err = Math.abs(angleTo(b.aimYaw, Math.atan2(t.x - b.x, t.z - b.z)));
    if (err > 0.16) return;
    if (dist > g.range * 1.05) return;
    // the gun's rhythm (bursts for burst guns, a pause between shots for bolts, a little hesitation for slow bots)
    if (g.burst) { if (b.burstLeft <= 0) b.burstLeft = g.burst; b.burstLeft--; b.shotT = b.burstLeft > 0 ? 1 / g.rate : 0.42 + (1 - b.skill) * 0.4; }
    else if (g.rate > 12) { if (b.burstLeft <= 0) b.burstLeft = 7 + Math.floor(b.skill * 6); b.burstLeft--; b.shotT = b.burstLeft > 0 ? 1 / g.rate : 0.7 + (1 - b.skill) * 0.6; }
    else b.shotT = (1 / g.rate) * (g.rate > 6 ? 1.15 + (1 - b.skill) * 0.4 : 1.3 + (1 - b.skill) * 0.9);
    if (g.mag) b.mag--;
    const ex = b.x + Math.sin(b.aimYaw) * 0.5, ey = b.y + 1.42 * b.s, ez = b.z + Math.cos(b.aimYaw) * 0.5;
    sfxAt(GUN_SND[b.gun] ?? "ar", ex, ey, ez, { gain: 0.85, rate: 0.95 + Math.random() * 0.1, far: g.kind === "sniper" ? 90 : 55 });
    c.fx.muzzle(ex + Math.sin(b.aimYaw) * 0.5, ey, ez + Math.cos(b.aimYaw) * 0.5, g.color, 0.22);
    // projectile guns: a real projectile with a lead
    if (g.proj > 0) {
      const lead = dist / g.proj;
      const kind = g.kind === "bow" ? "arrow" : g.kind === "paint" ? "paint" : g.kind === "throw" ? "star" : g.id === "popper" ? "popper" : "rocket";
      const miss = (1 - this.acc(b, g.spread, dist, t, c)) * 2.2;
      c.launch(b, kind, ex, ey, ez, t.x + t.vx * lead + (Math.random() - 0.5) * miss, t.y + 1.1 + (Math.random() - 0.5) * miss * 0.5, t.z + t.vz * lead + (Math.random() - 0.5) * miss, g.dmg * b.dmgK);
      return;
    }
    // hitscan: one roll per pellet
    const p = this.acc(b, g.spread, dist, t, c);
    let landed = 0, head = false;
    for (let k = 0; k < g.pellets; k++) if (Math.random() < p) { landed++; if (Math.random() < 0.08 + b.skill * 0.18) head = true; }
    const hx = t.x, hy = t.y + (head ? 1.7 : 1.0 + Math.random() * 0.5), hz = t.z;
    if (landed) {
      c.fx.tracer(ex, ey, ez, hx, hy, hz, g.color, g.kind === "sniper" ? 0.06 : 0.035, g.kind === "sniper" ? 0.2 : 0.06);
      c.damage(t, g.dmg * landed * b.dmgK * (head ? (g.kind === "sniper" ? 2.4 : 1.8) : 1), b, head, "shot");
    } else {
      // a miss: the tracer cracks past (and you hear it whiz by if it's you)
      const off = 0.8 + Math.random() * 1.6, side = Math.random() < 0.5 ? -1 : 1;
      const mxp = hx + Math.cos(b.aimYaw) * off * side, myp = hy + (Math.random() - 0.3) * 1.2, mzp = hz - Math.sin(b.aimYaw) * off * side;
      const dx = mxp - ex, dy = myp - ey, dz = mzp - ez, L = Math.hypot(dx, dy, dz) || 1;
      const end = c.field.rayBlock(ex, ey, ez, dx / L, dy / L, dz / L, Math.min(g.range, L + 8));
      c.fx.tracer(ex, ey, ez, ex + dx / L * end, ey + dy / L * end, ez + dz / L * end, g.color, 0.03, 0.06);
      if (t === c.me && Math.random() < 0.45) sfxAt("whiz", t.x + (Math.random() - 0.5) * 2, t.y + 1.6, t.z + (Math.random() - 0.5) * 2, { gain: 0.6, rate: 0.9 + Math.random() * 0.3 });
      else if (end < L + 7) c.fx.spark(ex + dx / L * end, ey + dy / L * end, ez + dz / L * end, 2, "#FFD27A", 3);
    }
  }
  /** chance one bullet from this bot lands */
  private acc(b: Bot, spread: number, dist: number, t: Body, c: BotCtx) {
    const tv = Math.hypot(t.vx, t.vz);
    let p = (0.22 + b.skill * 0.55) * (1 - Math.min(0.6, spread * 6)) * clamp(1.25 - dist / 70, 0.25, 1.1) * (1 - Math.min(0.45, tv * 0.045));
    if (b.seenT < 0.6) p *= 0.6;
    if (b.blind > 0) p *= 0.1;
    if (c.smokeAt(t.x, t.z) > 0.3) p *= 0.3;
    if (b.flinch > 0.4) p *= 0.6;
    if (t === c.me) p *= 0.92;
    return clamp(p, 0.03, 0.92);
  }
  private slash(b: Bot, t: Body, c: BotCtx) {
    const bl = BLADES[b.blade];
    b.slashT = bl.time * 2.2; b.gunHide = bl.time;
    sfxAt(b.blade === "katana" ? "katana" : b.blade === "axe" || b.blade === "scythe" ? "swing" : "slash", b.x, 1.3, b.z, { gain: 0.8 });
    if (Math.random() < 0.45 + b.skill * 0.45) { c.damage(t, bl.dmg * b.dmgK * (b.champ ? 1.5 : 1), b, false, "blade"); sfxAt("slashHit", t.x, 1.2, t.z, { gain: 0.8 }); }
  }
  private kit(b: Bot, dt: number, c: BotCtx, t: Body | null, sees: boolean, dist: number) {
    const F = c.field;
    switch (b.kit) {
      case "jetpack":
        if (b.kitT <= 0) { b.kitT = 3 + Math.random() * 2; b.vy = 11; b.ground = false; sfxAt("jet", b.x, b.y + 1, b.z); }
        if (!b.ground && b.vy < 2 && b.y > 3) { b.vy += 20 * F.gravity * dt; if (Math.random() < dt * 20) c.fx.flame(b.x, b.y + 0.4, b.z, 0.25); }
        if (sees && t && b.kitA <= 0 && Math.random() < dt * 0.9) { b.kitA = 1.6; c.launch(b, "rocket", b.x, b.y + 1.4, b.z, t.x, t.y + 1, t.z, 120 * b.dmgK); }
        b.kitA -= dt; break;
      case "shield":
        if (b.kitT <= 0) { b.kitT = b.shieldUp ? 2.2 : 5.5; b.shieldUp = !b.shieldUp; }
        if (b.shieldUp && Math.random() < dt * 6) c.fx.spark(b.x + Math.sin(b.yaw) * 0.9, b.y + 1 + Math.random(), b.z + Math.cos(b.yaw) * 0.9, 1, "#3AF0FF", 1);
        if (b.shieldUp) b.shotT = Math.max(b.shotT, 0.3);
        break;
      case "blink":
        if (b.kitT <= 0 && t) { b.kitT = 5 + Math.random() * 3; const a = Math.random() * Math.PI * 2, R = 5 + Math.random() * 3; const nx = clamp(t.x + Math.cos(a) * R, -38, 38), nz = clamp(t.z + Math.sin(a) * R, -38, 38); if (!F.hitsBox(nx, nz, 0.6)) { c.fx.burst(b.x, 1.4, b.z, 12, "#1E1A2A", b.color, 3, 0, 0, false); b.x = nx; b.z = nz; b.y = F.floorAt(nx, nz, 3); c.fx.burst(b.x, 1.4, b.z, 12, "#1E1A2A", b.color, 3, 0, 0, false); sfxAt("blink", b.x, 1.4, b.z, { gain: 1.1 }); b.react = 0.25; } }
        break;
      case "minigun":
        if (sees) b.kitA = 1; else b.kitA = Math.max(0, b.kitA - dt);
        break;
      case "clones":
        if (b.kitT <= 0) { b.kitT = 12; b.kitA = 2; }
        break;
      case "sniper":
        if (b.kitT <= 0 && t && dist < 14) { b.kitT = 9; c.launch(b, "frag", b.x, b.y + 1.6, b.z, b.x, 0, b.z, 0); }
        break;
      case "berserk":
        if (b.kitT <= 0 && t && sees && dist < 16 && dist > 3) { b.kitT = 4 + Math.random() * 2; b.vx = (t.x - b.x) / dist * 26; b.vz = (t.z - b.z) / dist * 26; b.slideT = 0.3; sfxAt("dash", b.x, 1.2, b.z); }
        break;
      case "bomber":
        if (b.kitT <= 0 && t && sees && dist < 28) { b.kitT = 4.5; b.throwT = 0.5; for (let k = 0; k < 3; k++) c.launch(b, "frag", b.x, b.y + 1.7, b.z, t.x + (Math.random() - 0.5) * 5, 0, t.z + (Math.random() - 0.5) * 5, 85 * b.dmgK); sfxAt("throw", b.x, 1.5, b.z); }
        break;
      case "medic":
        if (b.kitT <= 0) { b.kitT = 6; for (const o of this.list) if (o.alive && o.team === b.team && Math.hypot(o.x - b.x, o.z - b.z) < 12) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.25); c.fx.spark(o.x, o.y + 1.8, o.z, 6, "#3EE08F", 3); } c.fx.ring(b.x, b.z, 12, "#3EE08F", 0.6); sfxAt("heal", b.x, 1.5, b.z); }
        break;
      case "titan":
        if (b.kitT <= 0 && t && dist < 10) { b.kitT = 5; b.vy = 9; b.ground = false; b.kitA = 1; sfxAt("jump", b.x, 1, b.z); }
        if (b.kitA > 0 && b.ground) { b.kitA = 0; c.fx.ring(b.x, b.z, 7, "#FFB060", 0.6); c.fx.chunks(b.x, 0.2, b.z, 24, "#8A6A4A", 7, 0.2); sfxAt("boomBig", b.x, 0.5, b.z); const slam = (o: Body) => { if (!o.alive || o.team === b.team) return; const d = Math.hypot(o.x - b.x, o.z - b.z); if (d < 7) c.damage(o, 70 * b.dmgK * (1 - d / 10), b, false, "blast"); }; slam(c.me); for (const o of this.list) slam(o); }
        break;
    }
  }

  // ---------------------------------------------------------------- drawing
  private gunMesh(id: GunId) {
    let m = this.guns.get(id);
    if (!m) { m = new THREE.InstancedMesh(gunGeo(id, GUNS[id].color), this.mat, 24); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = this.shadows; this.scene.add(m); this.guns.set(id, m); }
    return m;
  }
  draw(blobs: Blobs, t: number, hideId: number, celebrate: number) {
    for (const b of this.batches.values()) b.begin();
    for (const k of this.gunN.keys()) this.gunN.set(k, 0);
    for (const b of this.list) {
      if (!b.batch || b.id === hideId) continue;
      if (!b.alive && (b.clone || b.deadT > 3.2)) continue;
      if (b.invis > 0) continue;
      const p = _pose; poseReset(p);
      p.x = b.x; p.y = b.y; p.z = b.z; p.yaw = b.yaw; p.s = b.s;
      if (!b.alive) poseDie(p, b.deadT, b.dieDir);
      else if (celebrate >= 0 && b.team === celebrate) { poseDance(p, t + b.id, b.dance); }
      else {
        if (b.slideT > 0) poseSlide(p, 1 - b.slideT / 0.6); else poseRun(p, b.ph, b.run);
        if (!b.ground) poseJump(p, b.vy);
        if (b.gunHide > 0) poseSwing(p, 1 - b.gunHide / 0.5);
        else if (b.throwT > 0) poseThrow(p, 1 - b.throwT / 0.5);
        else if (b.vip) poseCheer(p, t * 0.3);
        else poseAim(p, b.aimPitch, !!GUNS[b.gun].dual, 0);
        if (b.flinch > 0) poseFlinch(p, b.flinch);
      }
      if (b.hit > 0) { p.r = 1 + b.hit * 1.4; p.g = 1 + b.hit * 0.4; p.b = 1 + b.hit * 0.4; }
      if (b.spawnT > 0) { const k = 0.5 + Math.sin(t * 20) * 0.5; p.r = 1 + k * 0.5; p.g = 1 + k; p.b = 1 + k * 1.3; }
      b.batch.add(p);
      blobs.add(b.x, b.z, 0.5 * b.s, b.y + 0.02);
      // the gun in the right hand
      if (b.alive && b.gunHide <= 0 && b.throwT <= 0 && !b.vip && (celebrate < 0 || b.team !== celebrate)) {
        const m = this.gunMesh(b.gun), n = this.gunN.get(b.gun) ?? 0;
        if (n < 24) {
          _e.set(Math.PI / 2, 0, 0); _q.setFromEuler(_e); _m.compose(_v1.set(0, -0.6, 0.06), _q, _v2.set(1.9, 1.9, 1.9));
          _m2.multiplyMatrices(b.batch.armR, _m); m.setMatrixAt(n, _m2); this.gunN.set(b.gun, n + 1);
        }
      }
    }
    for (const b of this.batches.values()) b.end();
    for (const [k, m] of this.guns) { m.count = this.gunN.get(k) ?? 0; m.instanceMatrix.needsUpdate = true; }
  }
}

/** ray against an axis-aligned box: the entry distance, or -1 */
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let t0 = 0, t1 = 1e9;
  if (Math.abs(dx) < 1e-6) { if (ox < x0 || ox > x1) return -1; } else { let a = (x0 - ox) / dx, c = (x1 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dy) < 1e-6) { if (oy < y0 || oy > y1) return -1; } else { let a = (y0 - oy) / dy, c = (y1 - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  if (Math.abs(dz) < 1e-6) { if (oz < z0 || oz > z1) return -1; } else { let a = (z0 - oz) / dz, c = (z1 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0 > 0 ? t0 : -1;
}
