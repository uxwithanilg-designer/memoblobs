// Umbra Legion's two armies: the realm's soldiers and your shadow legion, in one pool. Every soldier walks, picks a
// target (the knight, a shadow, the relic cart, a war totem or the boss), keeps its distance from its neighbours on a
// spatial grid, swings, thrusts, shoots or casts, flinches, freezes, burns, dies and fades. A slain enemy leaves its
// soul for a while: touch it (or call ARISE) and it rises out of the ground as a violet shadow soldier of the same
// kind that marches in formation behind you and fights for you. All soldiers of one kind and look are drawn by one
// instanced rig (both armies: a shadow is the same mesh, sunk to violet-black with a glowing rim).
import * as THREE from "three";
import type { Game } from "./game";
import { Batch, RigBatch, newPose, poseBow, poseCast, poseDie, poseFlinch, poseQuad, poseReset, poseRise, poseSwing, poseThrust, poseWalk, rigMaterial } from "./rig";
import { unitModel, type Look } from "./models";
import { UNIT, type UnitKind } from "./realms";
import { angDiff, clamp } from "./rng";

export const LOOK: Record<string, Look> = { vale: "beast", frost: "bone", dunes: "beast", marsh: "robed", bloom: "armored", forge: "armored", coast: "bone", crystal: "armored", jungle: "beast", storm: "armored", bone: "bone", citadel: "armored" };
export const FOE = 0, SHADE = 1;
export const T_KNIGHT = -1, T_CART = -2, T_BOSS = -3, T_NONE = -9;
export const tTotem = (i: number) => -10 - i;

export interface Unit {
  on: boolean; id: number; side: number; kind: UnitKind; bk: number;
  x: number; z: number; y: number; yaw: number; vx: number; vz: number; kx: number; kz: number;
  hp: number; max: number; dmg: number; speed: number; reach: number; r: number; scale: number; ranged: boolean; rate: number;
  cd: number; atk: number; atkDur: number; hitDone: boolean; tgt: number; retgt: number; state: number; t: number; ph: number;
  frozen: number; burn: number; stun: number; flash: number; elite: boolean; slot: number; sw: number; leg: number; idle: number;
  a: THREE.Color; b: THREE.Color; eye: string; look: Look;
}
export interface Soul { on: boolean; x: number; z: number; y: number; t: number; kind: UnitKind; look: Look; eye: string; a: string; b: string; touch: number }
interface Kind { key: string; batch: RigBatch; kind: UnitKind; look: Look }

const GC = 4, GW = 96; // grid cell (m), grid width (cells)
const P = newPose();
const SH_A = new THREE.Color("#140a22"), SH_B = new THREE.Color("#3a1a60");

export class Army {
  readonly units: Unit[] = []; readonly souls: Soul[] = [];
  readonly cap: number;
  private kinds: Kind[] = []; private mat = rigMaterial("umbra-army");
  private head = new Int32Array(GW * GW).fill(-1); private next: Int32Array; private gx0 = 0; private gz0 = 0;
  private blobs: Batch; private soulB: Batch;
  foes = 0; shades = 0; private nextId = 1;
  constructor(private g: Game, parent: THREE.Object3D, cap: number) {
    this.cap = cap; this.next = new Int32Array(cap).fill(-1);
    for (let i = 0; i < cap; i++) this.units.push({
      on: false, id: 0, side: 0, kind: "grunt", bk: 0, x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, hp: 1, max: 1, dmg: 1, speed: 1, reach: 1, r: 0.4, scale: 1, ranged: false, rate: 1,
      cd: 0, atk: -1, atkDur: 0.6, hitDone: false, tgt: T_NONE, retgt: 0, state: 0, t: 0, ph: 0, frozen: 0, burn: 0, stun: 0, flash: 0, elite: false, slot: 0, sw: 1, leg: 0, idle: 0,
      a: new THREE.Color(), b: new THREE.Color(), eye: "#fff", look: "beast",
    });
    for (let i = 0; i < 90; i++) this.souls.push({ on: false, x: 0, z: 0, y: 0, t: 0, kind: "grunt", look: "beast", eye: "#fff", a: "#fff", b: "#fff", touch: 0 });
    const blob = new THREE.CircleGeometry(0.5, 12); blob.rotateX(-Math.PI / 2);
    this.blobs = new Batch(blob, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false }), cap + 8, parent); this.blobs.mesh.renderOrder = 2;
    const sg = new THREE.IcosahedronGeometry(0.22, 1);
    this.soulB = new Batch(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }), 90, parent); this.soulB.mesh.renderOrder = 7;
    this.parent = parent;
  }
  private parent: THREE.Object3D;
  /** the instanced rig for one kind and look (made once, kept for the session) */
  kindOf(kind: UnitKind, look: Look, eye: string) {
    const key = `${kind}|${look}|${eye}`;
    let i = this.kinds.findIndex((k) => k.key === key);
    if (i < 0) { const b = unitModel(kind, look, eye); this.kinds.push({ key, kind, look, batch: new RigBatch(b, kind === "giant" ? 40 : 120, this.mat, this.parent) }); i = this.kinds.length - 1; }
    return i;
  }
  clear() { for (const u of this.units) u.on = false; for (const s of this.souls) s.on = false; this.foes = 0; this.shades = 0; this.head.fill(-1); }
  clearFoes() { for (const u of this.units) if (u.on && u.side === FOE) u.on = false; }
  private take(): Unit | null { for (const u of this.units) if (!u.on) return u; return null; }

  /** a new soldier: side FOE or SHADE, at (x, z) */
  spawn(side: number, kind: UnitKind, look: Look, eye: string, a: string, b: string, x: number, z: number, elite = false, leg = 0): Unit | null {
    const u = this.take(); if (!u) return null;
    const I = UNIT[kind], g = this.g, d = g.diff;
    u.on = true; u.id = this.nextId++; u.side = side; u.kind = kind; u.look = look; u.eye = eye; u.bk = this.kindOf(kind, look, eye);
    u.x = x; u.z = z; u.y = g.world.height(x, z); u.yaw = side === FOE ? Math.PI : 0; u.vx = u.vz = u.kx = u.kz = 0;
    if (side === FOE) {
      u.max = I.hp * (1 + d * 0.22) * (elite ? 2.6 : 1); u.dmg = I.dmg * (1 + d * 0.11) * (elite ? 1.35 : 1);
    } else {
      const c = 1 + g.up("command") * 0.12;
      u.max = I.hp * (1 + d * 0.16) * c * 1.1; u.dmg = I.dmg * (1 + d * 0.12) * c * 1.25;
    }
    u.hp = u.max; u.speed = I.speed * (0.92 + Math.random() * 0.16); u.reach = I.reach; u.r = I.r; u.scale = I.scale * (elite ? 1.25 : 1); u.ranged = I.ranged; u.rate = I.rate;
    u.cd = 0.4 + Math.random() * 0.8; u.atk = -1; u.atkDur = kind === "giant" ? 1.1 : kind === "brute" ? 0.8 : I.ranged ? 0.7 : 0.55; u.hitDone = false;
    u.tgt = T_NONE; u.retgt = Math.random() * 0.3; u.state = 0; u.t = 0; u.ph = Math.random() * 6; u.frozen = 0; u.burn = 0; u.stun = 0; u.flash = 0; u.elite = elite; u.sw = 1; u.leg = leg; u.idle = 0;
    u.a.set(a); u.b.set(elite ? "#ffd23a" : b);
    if (side === SHADE) { u.slot = this.freeSlot(); u.state = 2; u.t = 0; this.shades++; } else this.foes++;
    return u;
  }
  private freeSlot() { const used = new Set<number>(); for (const u of this.units) if (u.on && u.side === SHADE) used.add(u.slot); let s = 0; while (used.has(s)) s++; return s; }
  /** a soul left where an enemy fell */
  dropSoul(u: Unit) {
    const s = this.souls.find((x) => !x.on); if (!s) return;
    s.on = true; s.x = u.x; s.z = u.z; s.y = u.y + 0.9; s.t = 0; s.kind = u.kind; s.look = u.look; s.eye = u.eye; s.a = "#" + u.a.getHexString(); s.b = "#" + u.b.getHexString(); s.touch = 0;
  }
  soulCount() { let n = 0; for (const s of this.souls) if (s.on) n++; return n; }
  soulsNear(x: number, z: number, r: number) { let n = 0; for (const s of this.souls) if (s.on && Math.hypot(s.x - x, s.z - z) < r) n++; return n; }
  /** raise every soul within r of (x, z) while the legion has room; returns how many rose */
  arise(x: number, z: number, r: number, max: number) {
    let n = 0;
    for (const s of this.souls) {
      if (!s.on || this.shades >= max) continue;
      if (Math.hypot(s.x - x, s.z - z) > r) continue;
      this.raise(s); n++;
    }
    return n;
  }
  raise(s: Soul) {
    s.on = false;
    const u = this.spawn(SHADE, s.kind, s.look, s.eye, s.a, s.b, s.x, s.z);
    if (!u) return;
    const g = this.g;
    g.glow.spawn(s.x, u.y + 0.3, s.z, 0, 2.5, 0, 0.9, 2.6, 0.4, 0x9a5aff, 0.9);
    for (let k = 0; k < 6; k++) { const a = k * 1.05; g.puffs.spawn(s.x + Math.cos(a) * 0.6, u.y + 0.1, s.z + Math.sin(a) * 0.6, Math.cos(a) * 1.4, 0.6, Math.sin(a) * 1.4, 0.9, 0.6, 1.4, 0x3a1a5a, 0.7); }
    g.sfxAt("rise", s.x, s.z, 0.8);
  }

  // ---------------------------------------------------------------- grid
  private gridBuild() {
    this.head.fill(-1);
    const g = this.g; this.gx0 = Math.floor(g.kx / GC) - GW / 2; this.gz0 = Math.floor(g.kz / GC) - GW / 2;
    for (let i = 0; i < this.cap; i++) {
      const u = this.units[i]; if (!u.on || u.state === 1) continue;
      const c = this.cell(u.x, u.z); this.next[i] = this.head[c]; this.head[c] = i;
    }
  }
  private cell(x: number, z: number) { const cx = clamp(Math.floor(x / GC) - this.gx0, 0, GW - 1), cz = clamp(Math.floor(z / GC) - this.gz0, 0, GW - 1); return cz * GW + cx; }
  /** the nearest living soldier of `side` within r of (x, z), or -1 */
  nearest(side: number, x: number, z: number, r: number, skip = -1) {
    const c0x = clamp(Math.floor((x - r) / GC) - this.gx0, 0, GW - 1), c1x = clamp(Math.floor((x + r) / GC) - this.gx0, 0, GW - 1);
    const c0z = clamp(Math.floor((z - r) / GC) - this.gz0, 0, GW - 1), c1z = clamp(Math.floor((z + r) / GC) - this.gz0, 0, GW - 1);
    let best = -1, bd = r * r;
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      for (let i = this.head[cz * GW + cx]; i >= 0; i = this.next[i]) {
        const u = this.units[i]; if (!u.on || u.side !== side || u.state !== 0 || i === skip) continue;
        const dx = u.x - x, dz = u.z - z, d2 = dx * dx + dz * dz;
        if (d2 < bd) { bd = d2; best = i; }
      }
    }
    return best;
  }
  /** calls fn for every living soldier of `side` within r of (x, z) (closures are made only by attacks, not every frame) */
  each(side: number, x: number, z: number, r: number, fn: (u: Unit, d: number) => void) {
    const c0x = clamp(Math.floor((x - r) / GC) - this.gx0, 0, GW - 1), c1x = clamp(Math.floor((x + r) / GC) - this.gx0, 0, GW - 1);
    const c0z = clamp(Math.floor((z - r) / GC) - this.gz0, 0, GW - 1), c1z = clamp(Math.floor((z + r) / GC) - this.gz0, 0, GW - 1);
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      for (let i = this.head[cz * GW + cx]; i >= 0; i = this.next[i]) {
        const u = this.units[i]; if (!u.on || u.side !== side || u.state !== 0) continue;
        const d = Math.hypot(u.x - x, u.z - z); if (d < r + u.r) fn(u, d);
      }
    }
  }
  countNear(side: number, x: number, z: number, r: number) { let n = 0; this.each(side, x, z, r, () => { n++; }); return n; }

  // ---------------------------------------------------------------- damage
  /** hurts a soldier; src 0 = the knight's blade, 1 = a shadow, 2 = a bomb or a shot; returns true when it fell */
  hit(u: Unit, dmg: number, fx: number, fz: number, knock: number, src: number) {
    if (!u.on || u.state !== 0) return false;
    u.hp -= dmg; u.flash = 1; if (u.kind !== "giant") u.stun = Math.max(u.stun, 0.12);
    const dx = u.x - fx, dz = u.z - fz, d = Math.hypot(dx, dz) || 1, kb = knock * (u.kind === "giant" ? 0.25 : u.kind === "brute" ? 0.55 : 1);
    u.kx += (dx / d) * kb; u.kz += (dz / d) * kb;
    if (u.hp > 0) return false;
    u.state = 1; u.t = 0; u.atk = -1;
    if (u.side === FOE) { this.foes--; this.g.foeDown(u, src); } else { this.shades--; this.g.shadeDown(u); }
    return true;
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number) {
    const g = this.g, W = g.world;
    this.gridBuild();
    const cap = g.armyCap;
    const surge = g.powers.surge > 0 ? 2 : 1;
    for (let i = 0; i < this.cap; i++) {
      const u = this.units[i]; if (!u.on) continue;
      u.flash = Math.max(0, u.flash - dt * 5);
      if (u.state === 1) { u.t += dt; if (u.t > 1.7) u.on = false; continue; }
      if (u.state === 2) { u.t += dt; if (u.t > 0.85) { u.state = 0; } continue; }
      if (u.burn > 0) { u.burn -= dt; if (Math.floor((u.burn + dt) * 2) !== Math.floor(u.burn * 2)) { this.hit(u, 8 + g.diff * 3, u.x, u.z, 0, 2); if (!u.on || u.state !== 0) continue; } }
      if (u.frozen > 0) { u.frozen -= dt; u.kx *= 0.8; u.kz *= 0.8; continue; }
      if (u.stun > 0) u.stun -= dt;
      u.cd -= dt;
      // pick a target now and then
      u.retgt -= dt;
      if (u.retgt <= 0 || !this.alive(u.tgt)) { u.retgt = 0.3 + Math.random() * 0.25; u.tgt = this.pick(u, i); }
      let tx = u.x, tz = u.z, tr = 0, haveT = false;
      if (u.tgt !== T_NONE && this.tpos(u.tgt)) { tx = this.tx; tz = this.tz; tr = this.tr; haveT = true; }
      let dx = tx - u.x, dz = tz - u.z, dist = Math.hypot(dx, dz);
      let goX = 0, goZ = 0, want = 0;
      // shadows with nothing to fight walk to their place in the formation
      if (!haveT && u.side === SHADE) {
        const row = Math.floor(u.slot / 7), col = u.slot % 7, yaw = g.kYawMove;
        const ox = (col - 3) * 1.7 + (row % 2) * 0.85, oz = -(2.6 + row * 1.7);
        tx = g.kx + Math.cos(yaw) * ox + Math.sin(yaw) * oz; tz = g.kz - Math.sin(yaw) * ox + Math.cos(yaw) * oz;
        dx = tx - u.x; dz = tz - u.z; dist = Math.hypot(dx, dz);
        if (dist > 0.5) { goX = dx / dist; goZ = dz / dist; want = Math.min(1.6, dist / 2.2); }
        if (dist > 30) { u.x = tx - goX * 4; u.z = tz - goZ * 4; }
      } else if (!haveT && u.side === FOE) {
        u.idle += dt;
      }
      const reach = u.reach + tr + u.r * 0.6;
      if (u.atk >= 0) {
        u.atk += dt;
        const impact = u.ranged ? 0.42 : u.kind === "giant" ? 0.62 : 0.38;
        if (!u.hitDone && u.atk >= impact) {
          u.hitDone = true;
          if (haveT) {
            if (u.ranged) g.shots.fromUnit(u, tx, tz, u.dmg * (u.side === SHADE ? surge : 1));
            else if (dist <= reach * 1.35) this.strike(u, u.dmg * (u.side === SHADE ? surge : 1));
          }
        }
        if (u.atk >= u.atkDur) { u.atk = -1; u.cd = u.rate * (0.85 + Math.random() * 0.3); }
      } else if (haveT && dist <= (u.ranged ? u.reach : reach)) {
        if (u.stun <= 0 && u.cd <= 0) { u.atk = 0; u.hitDone = false; u.sw = -u.sw; if (u.kind === "giant" || u.kind === "brute") g.sfxAt(u.kind === "giant" ? "giant_stomp" : "war_cry", u.x, u.z, 0.5); else if (u.ranged) g.sfxAt(u.kind === "mage" ? "mage_cast" : "arrow", u.x, u.z, 0.45); }
      } else if (haveT) { goX = dx / (dist || 1); goZ = dz / (dist || 1); want = 1; }
      if (haveT && dist > 0.01) u.yaw += angDiff(u.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 9);
      else if (want > 0) u.yaw += angDiff(u.yaw, Math.atan2(goX, goZ)) * Math.min(1, dt * 7);
      // keep apart from neighbours
      let sx = 0, sz = 0;
      const c = this.cell(u.x, u.z), cxi = c % GW, czi = (c - cxi) / GW;
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        const qx = cxi + ox, qz = czi + oz; if (qx < 0 || qz < 0 || qx >= GW || qz >= GW) continue;
        for (let j = this.head[qz * GW + qx]; j >= 0; j = this.next[j]) {
          if (j === i) continue;
          const v = this.units[j], ddx = u.x - v.x, ddz = u.z - v.z, rr = u.r + v.r, d2 = ddx * ddx + ddz * ddz;
          if (d2 < rr * rr && d2 > 1e-5) { const d = Math.sqrt(d2), k = (rr - d) / rr; sx += (ddx / d) * k; sz += (ddz / d) * k; }
        }
      }
      // the knight is solid too
      { const ddx = u.x - g.kx, ddz = u.z - g.kz, rr = u.r + 0.5, d2 = ddx * ddx + ddz * ddz; if (d2 < rr * rr && d2 > 1e-5) { const d = Math.sqrt(d2), k = (rr - d) / rr; sx += (ddx / d) * k * 1.5; sz += (ddz / d) * k * 1.5; } }
      const sp = u.speed * (u.stun > 0 || u.atk >= 0 ? 0.15 : 1) * (u.side === SHADE ? (g.powers.haste > 0 ? 1.35 : 1.12) : 1) * (g.slowFoes > 0 && u.side === FOE ? 0.5 : 1);
      const tvx = goX * sp * want + sx * 4, tvz = goZ * sp * want + sz * 4;
      u.vx += (tvx - u.vx) * Math.min(1, dt * 8); u.vz += (tvz - u.vz) * Math.min(1, dt * 8);
      u.x += (u.vx + u.kx) * dt; u.z += (u.vz + u.kz) * dt;
      u.kx *= Math.max(0, 1 - dt * 6); u.kz *= Math.max(0, 1 - dt * 6);
      if (W.solid(u.x, u.z, u.r * 0.8, this.out)) { u.x = this.out.x; u.z = this.out.z; }
      u.y = W.height(u.x, u.z);
      const spd = Math.hypot(u.vx, u.vz); u.ph += dt * (2.2 + spd * 2.4) * (u.kind === "rider" ? 1.4 : 1);
      if (u.side === FOE && spd > 0.5) u.idle = 0;
    }
    // shadows beyond the legion's size crumble (an upgrade was undone, or a stage began)
    if (this.shades > cap) for (const u of this.units) { if (this.shades <= cap) break; if (u.on && u.side === SHADE && u.state === 0) { u.hp = 0; this.hit(u, 1, u.x, u.z, 0, 2); } }
    this.updateSouls(dt);
  }
  private out = { x: 0, z: 0 };
  private tx = 0; private tz = 0; private tr = 0;
  private alive(t: number) {
    const g = this.g;
    if (t >= 0) { const v = this.units[t]; return v.on && v.state === 0; }
    if (t === T_KNIGHT) return g.kAlive;
    if (t === T_CART) return g.items.cartOn;
    if (t === T_BOSS) return g.boss.on && g.boss.hp > 0;
    if (t <= -10) return g.items.totemAlive(-10 - t);
    return false;
  }
  private tpos(t: number) {
    const g = this.g;
    if (t >= 0) { const v = this.units[t]; if (!v.on || v.state !== 0) return false; this.tx = v.x; this.tz = v.z; this.tr = v.r; return true; }
    if (t === T_KNIGHT) { if (!g.kAlive) return false; this.tx = g.kx; this.tz = g.kz; this.tr = 0.45; return true; }
    if (t === T_CART) { if (!g.items.cartOn) return false; this.tx = g.items.cartX; this.tz = g.items.cartZ; this.tr = 1.4; return true; }
    if (t === T_BOSS) { if (!g.boss.on) return false; this.tx = g.boss.x; this.tz = g.boss.z; this.tr = g.boss.r; return true; }
    if (t <= -10) { const k = -10 - t; if (!g.items.totemAlive(k)) return false; const T = g.items.totems[k]; this.tx = T.x; this.tz = T.z; this.tr = 1.3; return true; }
    return false;
  }
  private pick(u: Unit, i: number) {
    const g = this.g;
    if (u.side === FOE) {
      const dk = g.kAlive ? Math.hypot(g.kx - u.x, g.kz - u.z) : 1e9;
      const s = this.nearest(SHADE, u.x, u.z, 16);
      const ds = s >= 0 ? Math.hypot(this.units[s].x - u.x, this.units[s].z - u.z) : 1e9;
      if (g.items.cartOn && i % 5 < 2) { const dc = Math.hypot(g.items.cartX - u.x, g.items.cartZ - u.z); if (dc < 40) return T_CART; }
      if (ds < dk * 0.9) return s;
      if (dk < 1e8 && (u.leg === g.legI || dk < 30)) return T_KNIGHT;
      return s >= 0 ? s : T_NONE;
    }
    // a shadow: the nearest enemy near it (and not too far from you), the boss, a war totem
    if (Math.hypot(g.kx - u.x, g.kz - u.z) > 34) return T_NONE;
    const f = this.nearest(FOE, u.x, u.z, 15);
    if (f >= 0) return f;
    if (g.boss.on && g.boss.hp > 0 && Math.hypot(g.boss.x - u.x, g.boss.z - u.z) < 24) return T_BOSS;
    const tt = g.items.nearestTotem(u.x, u.z, 16);
    if (tt >= 0) return tTotem(tt);
    return T_NONE;
  }
  /** a melee blow landing on the unit's target */
  private strike(u: Unit, dmg: number) {
    const g = this.g, t = u.tgt;
    if (t >= 0) { const v = this.units[t]; this.hit(v, dmg, u.x, u.z, u.kind === "giant" ? 7 : u.kind === "brute" ? 4 : 1.6, u.side === SHADE ? 1 : 2); if (u.side === SHADE) g.sparkAt(v.x, v.y + 1, v.z, 0xb48aff, 3); else g.sparkAt(v.x, v.y + 1, v.z, 0xffd27a, 2); if (Math.random() < 0.3) g.sfxAt(u.side === SHADE ? "shadow_hit" : "slash_hit", v.x, v.z, 0.5); }
    else if (t === T_KNIGHT) g.hurtKnight(dmg, u.x, u.z, u.kind === "giant" ? 8 : u.kind === "brute" ? 4 : 1);
    else if (t === T_CART) g.items.hurtCart(dmg);
    else if (t === T_BOSS) g.boss.hit(dmg, u.x, u.z, 1);
    else if (t <= -10) g.items.hurtTotem(-10 - t, dmg);
  }

  // ---------------------------------------------------------------- souls
  private updateSouls(dt: number) {
    const g = this.g, auto = g.autoArise, touchR = 2.4 + g.up("reach") * 0.6;
    this.soulB.begin();
    for (const s of this.souls) {
      if (!s.on) continue;
      s.t += dt;
      if (s.t > 14) { s.on = false; continue; }
      const bob = Math.sin(s.t * 3 + s.x) * 0.15;
      // drift toward the knight when close (and with a magnet)
      const dx = g.kx - s.x, dz = g.kz - s.z, d = Math.hypot(dx, dz);
      const pull = g.powers.magnet > 0 ? 9 : g.up("reach") >= 4 ? 6 : 0;
      if (d < pull && d > 0.4) { s.x += (dx / d) * dt * 4; s.z += (dz / d) * dt * 4; }
      if (auto && d < touchR && s.t > 0.35 && this.shades < g.armyCap && g.kAlive) { this.raise(s); g.onRise(1); continue; }
      const k = s.t > 11 ? (14 - s.t) / 3 : 1;
      this.soulB.add(s.x, s.y + bob, s.z, 0.8 + Math.sin(s.t * 6) * 0.12, s.t, 0, 0.62 * k, 0.32 * k, 1.0 * k);
      if (Math.random() < dt * 6) g.glow.spawn(s.x + (Math.random() - 0.5) * 0.3, s.y + bob, s.z + (Math.random() - 0.5) * 0.3, 0, 0.8, 0, 0.7, 0.5, 0.05, 0x9a5aff, 0.7);
    }
    this.soulB.end();
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    const g = this.g;
    for (const k of this.kinds) k.batch.begin();
    this.blobs.begin();
    for (const u of this.units) {
      if (!u.on) continue;
      poseReset(P);
      P.x = u.x; P.y = u.y; P.z = u.z; P.yaw = u.yaw; P.s = u.scale;
      const quad = u.kind === "rider", spd = Math.hypot(u.vx, u.vz), k = clamp(spd / (u.speed || 1), 0, 1.2);
      if (u.state === 1) { poseDie(P, u.t); if (u.t > 1.0) P.y -= (u.t - 1.0) * 0.9; }
      else if (u.state === 2) poseRise(P, u.t / 0.85);
      else if (u.frozen > 0) { /* frozen mid-step */ if (quad) poseQuad(P, u.ph, 0.3); else poseWalk(P, u.ph, 0.3); }
      else {
        if (quad) poseQuad(P, u.ph, k); else poseWalk(P, u.ph, k);
        if (u.atk >= 0) {
          const a = clamp(u.atk / u.atkDur, 0, 1);
          if (u.kind === "spear") poseThrust(P, a);
          else if (u.kind === "archer") poseBow(P, a < 0.6 ? a / 0.6 : 1 - (a - 0.6) / 0.4);
          else if (u.kind === "mage") poseCast(P, u.atk * 3);
          else if (quad) { P.lean = -0.3 + Math.sin(a * Math.PI) * 0.6; P.ex = 0.6; }
          else poseSwing(P, a, u.sw, u.kind === "brute" || u.kind === "giant");
        }
        if (u.flash > 0) poseFlinch(P, u.flash * 0.5);
      }
      // tints: hit flash, frost, burn; the dying fade to dark
      if (u.flash > 0) { P.r = P.g = P.b = 1 + u.flash * 1.6; }
      else if (u.frozen > 0) { P.r = 0.6; P.g = 0.85; P.b = 1.3; }
      else if (u.burn > 0) { P.r = 1.5; P.g = 0.75; P.b = 0.5; }
      if (u.state === 1 && u.t > 0.8) { const f = Math.max(0.15, 1 - (u.t - 0.8)); P.r *= f; P.g *= f; P.b *= f; }
      const K = this.kinds[u.bk];
      if (u.side === SHADE) K.batch.add(P, SH_A, SH_B, 1); else K.batch.add(P, u.a, u.b, 0);
      if (u.state !== 1) this.blobs.add(u.x, u.y + 0.04, u.z, u.r * 2.4 * u.scale);
    }
    // the knight's and the boss's shadow blobs are drawn here too
    if (g.kAlive) this.blobs.add(g.kx, g.kY + 0.04, g.kz, 1.2);
    if (g.boss.on) this.blobs.add(g.boss.x, g.boss.y + 0.05, g.boss.z, g.boss.r * 2.6);
    for (const k of this.kinds) k.batch.end();
    this.blobs.end();
  }
  dispose() { for (const k of this.kinds) k.batch.dispose(); this.blobs.dispose(); this.soulB.dispose(); this.mat.dispose(); }
}
