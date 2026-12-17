// Grinjack: everything on a floor besides you and the halls. Grinjack himself (asleep in his box at first, then roaming,
// hunting you by sight and sound, searching where he last saw you, stunned by light, lured by a music box; on the boss
// floor a giant who slams the floor, throws spring-fists and calls his friends), the creatures (hounds that chase,
// moths drawn to your light, balloons that drift at you and pop, smilers that only live in the dark, crawlers that drop
// off the ceiling, mannequins that only move when you aren't looking), the pickups and objectives, the checkpoints and
// the exit door, your light bolts, flares and sun balls, every bomb, and the bursts of light, sparks and confetti.
import * as THREE from "three";
import type { Game } from "./game";
import { CELL, DX, DZ, bfs, blocked, cellOf, cellX, edgeOf, pass, rayDist, type Floor } from "./maze";
import { bombModel, entityModel, exitFrame, exitLeaf, grinParts, jackModel, pickupModel, wingModel, type PickupKind } from "./models";
import { Pool } from "./pool";
import { charMat, charU, type CharU } from "./mat";
import { BOMBS, POWERS, bombOf, type BombId, type PowerId } from "./gear";
import type { EntityKind } from "./levels";
import { clamp, rng } from "./rng";

export interface Ent {
  kind: EntityKind; on: boolean; x: number; y: number; z: number; yaw: number; hp: number; max: number; t: number; flash: number; frozen: number; stun: number;
  cd: number; idx: number; idx2: number; awake: boolean; ceil: boolean; seen: boolean; moved: number; speed: number; dmg: number; r: number; tint: string; pz: number; px: number;
}
export interface Pick { kind: PickupKind; on: boolean; x: number; y: number; z: number; idx: number; t: number; prog: number; power: PowerId; got: boolean }
interface Proj { on: boolean; kind: "flare" | "sun" | "bomb" | "jack"; bomb: BombId; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; idx: number; bounces: number; dmg: number; r: number }
interface Mine { on: boolean; kind: "ward" | "decoy"; x: number; z: number; t: number; idx: number }

const ENT_INFO: Record<EntityKind, { hp: number; speed: number; dmg: number; r: number; tint: string[] }> = {
  hound: { hp: 34, speed: 4.9, dmg: 12, r: 0.42, tint: ["#5a4a44", "#4a4a52", "#6a5a4a"] },
  moth: { hp: 10, speed: 3.6, dmg: 6, r: 0.4, tint: ["#8a7a5a", "#7a6a8a", "#9a8a6a"] },
  balloon: { hp: 8, speed: 1.9, dmg: 10, r: 0.45, tint: ["#ff3a5a", "#ffd23a", "#3a8aff", "#4ad86a", "#ff8a3a", "#b06aff"] },
  smiler: { hp: 40, speed: 4.3, dmg: 18, r: 0.5, tint: ["#ffffff"] },
  crawler: { hp: 46, speed: 5.4, dmg: 14, r: 0.5, tint: ["#ffffff"] },
  mannequin: { hp: 60, speed: 6.4, dmg: 20, r: 0.4, tint: ["#ffffff"] },
};
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3();

export class Actors {
  ents: Ent[] = []; picks: Pick[] = []; projs: Proj[] = []; mines: Mine[] = [];
  private entPools = new Map<EntityKind, Pool>(); private wingPool: Pool; private pickPools = new Map<PickupKind, Pool>(); private bombPools = new Map<BombId, Pool>(); private jackPool: Pool;
  private exitF: Pool; private exitL: Pool; private exitI = -1; private leafA = -1; private leafB = -1;
  // flow fields (cell distances) toward you and toward a music box
  flowP = new Int16Array(0); flowD = new Int16Array(0); private flowCell = -1; private decoyCell = -1;
  // Grinjack
  grin = { on: false, state: "away" as "away" | "rise" | "roam" | "hunt" | "search" | "stunned" | "decoy" | "boss", x: 0, z: 0, y: 0, yaw: 0, t: 0, wake: 30, hop: 0, stunM: 0, stunT: 0, lastX: 0, lastZ: 0, lostT: 0, roamX: 0, roamZ: 0, speed: 4.8, spotCd: 0, jingleT: 0, hp: 1, max: 1, phase: 0, slamT: 6, throwT: 4, summonT: 12, airT: 0, ax: 0, az: 0, bx: 0, bz: 0, anger: 0, lidT: 0 };
  readonly grinG = new THREE.Group(); private gU: CharU; private gParts: { box: THREE.Mesh; lid: THREE.Mesh; crank: THREE.Mesh; spring: THREE.Mesh; upper: THREE.Group; head: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh; torso: THREE.Mesh };
  private ring: THREE.Mesh; private ringMat: THREE.MeshBasicMaterial; private exitLight: THREE.Mesh; private exitLightMat: THREE.MeshBasicMaterial;
  got = 0; need = 0; kills = 0; exitOpen = false; exitT = 0; cpOn: boolean[] = []; danger = 0; hunting = false; bossDownT = -1; decoyT = 0;
  private R = rng(1);

  constructor(private g: Game) {
    const low = g.low, mat = g.world.pmat, root = g.world.root;
    const mk = (geo: THREE.BufferGeometry, cap: number) => { const p = new Pool(geo, mat, cap, false); root.add(p.mesh); return p; };
    for (const k of ["hound", "moth", "balloon", "smiler", "crawler", "mannequin"] as EntityKind[]) this.entPools.set(k, mk(entityModel(k, low), 70));
    this.wingPool = mk(wingModel(), 140);
    for (const k of ["coin", "battery", "water", "heart", "power", "crate", "fragment", "fuse", "cage", "checkpoint"] as PickupKind[]) this.pickPools.set(k, mk(pickupModel(k), k === "coin" ? 320 : 40));
    for (const b of BOMBS) this.bombPools.set(b.id, mk(bombModel(b.id), 12));
    this.jackPool = mk(jackModel(), 24);
    this.exitF = mk(exitFrame(), 1); this.exitL = mk(exitLeaf(), 2);
    // Grinjack, part by part
    this.gU = charU("#6a2ab0", "#ffcf3a", "#ffe14a");
    const cm = charMat(g.world.L, this.gU), P = grinParts(low);
    const M = (geo: THREE.BufferGeometry) => { const m = new THREE.Mesh(geo, cm); m.castShadow = false; return m; };
    const box = M(P.box), lid = M(P.lid), crank = M(P.crank), spring = M(P.spring), torso = M(P.torso), head = M(P.head), armL = M(P.arm), armR = M(P.arm);
    const upper = new THREE.Group();
    lid.position.set(0, 0.92, 0.51); crank.position.set(0.5, 0.45, 0); spring.position.set(0, 0.88, 0);
    upper.add(torso, head, armL, armR); head.position.set(0, 0.6, 0.02); armL.position.set(-0.36, 0.55, 0); armR.position.set(0.36, 0.55, 0);
    this.grinG.add(box, lid, crank, spring, upper); this.grinG.visible = false;
    this.gParts = { box, lid, crank, spring, upper, head, armL, armR, torso };
    root.add(this.grinG);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.5, 40).rotateX(-Math.PI / 2), this.ringMat); this.ring.visible = false; this.ring.renderOrder = 6; root.add(this.ring);
    // the light beyond the exit door
    this.exitLightMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc, fog: false });
    this.exitLight = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.5), this.exitLightMat); root.add(this.exitLight);
  }
  get f(): Floor { return this.g.floor; }

  // ---------------------------------------------------------------- a fresh floor
  setup() {
    const g = this.g, f = this.f, fp = g.fp;
    this.R = rng(f.spec.seed + 71 + g.retries * 13);
    for (const p of this.entPools.values()) p.clear(); this.wingPool.clear(); for (const p of this.pickPools.values()) p.clear(); for (const p of this.bombPools.values()) p.clear(); this.jackPool.clear(); this.exitF.clear(); this.exitL.clear();
    this.ents = []; this.picks = []; this.projs = []; this.mines = [];
    this.got = 0; this.kills = 0; this.exitOpen = false; this.exitT = 0; this.danger = 0; this.hunting = false; this.bossDownT = -1; this.decoyT = 0;
    this.need = f.spec.kind === "purge" ? f.spec.need : f.spec.kind === "fragments" || f.spec.kind === "blackout" || f.spec.kind === "rescue" ? f.spots.filter((s) => s.kind === (f.spec.kind === "fragments" ? "fragment" : f.spec.kind === "blackout" ? "fuse" : "cage")).length : 0;
    const d = f.spec.diff;
    for (const s of f.spawns) {
      const I = ENT_INFO[s.kind], pool = this.entPools.get(s.kind)!;
      const e: Ent = { kind: s.kind, on: true, x: s.x, y: 0, z: s.z, yaw: this.R() * 6.28, hp: I.hp * (1 + d * 0.08), max: I.hp * (1 + d * 0.08), t: this.R() * 10, flash: 0, frozen: 0, stun: 0, cd: 0, idx: pool.take(), idx2: -1, awake: false, ceil: s.kind === "crawler", seen: false, moved: 0, speed: I.speed * (1 + d * 0.025), dmg: I.dmg * (1 + d * 0.05), r: I.r, tint: I.tint[Math.floor(this.R() * I.tint.length)], px: s.x, pz: s.z };
      pool.paint(e.idx, e.tint, e.kind === "smiler" ? "#f4f0e8" : e.kind === "hound" ? "#ffe14a" : "#ffd23a");
      if (s.kind === "moth") { e.idx2 = this.wingPool.take(); this.wingPool.take(); this.wingPool.paint(e.idx2, e.tint, "#ffe14a"); this.wingPool.paint(e.idx2 + 1, e.tint, "#ffe14a"); }
      this.ents.push(e);
    }
    for (const s of f.spots) this.addPick(s.kind, s.x, s.z);
    this.cpOn = f.checkpoints.map((_, i) => i === 0);
    f.checkpoints.forEach((c, i) => { if (i > 0) this.addPick("checkpoint", c.x + 1.2, c.z + 1.2); });
    // the exit door in the outer wall
    this.exitI = this.exitF.take(); this.leafA = this.exitL.take(); this.leafB = this.exitL.take();
    this.exitF.paint(this.exitI, "#5a5a62", "#ff3a3a"); this.exitL.paint(this.leafA, "#8a8e98", "#ff3a3a"); this.exitL.paint(this.leafB, "#8a8e98", "#ff3a3a");
    this.placeExit(0);
    // Grinjack sleeps in his box until his time comes
    const G = this.grin, boss = fp.kind === "boss";
    Object.assign(G, { on: false, state: boss ? "boss" : "away", x: f.lair.x, z: f.lair.z, y: 0, yaw: 0, t: 0, wake: fp.grinDelay, hop: 0, stunM: 0, stunT: 0, lostT: 0, spotCd: 0, jingleT: 0, phase: 0, slamT: 7, throwT: 4.5, summonT: 14, airT: 0, anger: 0, lidT: 0 });
    G.speed = clamp(4.05 + d * 0.22, 4.1, 6.1) * (fp.kind === "chase" ? 1.08 : 1);
    G.max = G.hp = boss ? 1400 + d * 260 : 1;
    this.gU.uBody.value.set(boss ? "#4a1a8a" : "#6a2ab0"); this.gU.uGlowC.value.set(boss ? "#ff3a4a" : "#ffe14a");
    this.grinG.scale.setScalar(boss ? 1.6 : 1);
    if (boss) { G.on = true; this.grinG.visible = true; G.lidT = 0; }
    else this.grinG.visible = false;
    this.ring.visible = false;
    this.flowP = new Int16Array(f.w * f.h); this.flowD = new Int16Array(f.w * f.h); this.flowCell = -1; this.decoyCell = -1;
    this.commit();
  }
  private addPick(kind: PickupKind, x: number, z: number) {
    const pool = this.pickPools.get(kind)!, i = pool.take(); if (i < 0) return;
    const y = kind === "cage" || kind === "checkpoint" ? 0 : kind === "crate" ? 0.24 : kind === "fragment" ? 1.2 : 0.85;
    const power = POWERS[Math.floor(this.R() * POWERS.length)];
    const p: Pick = { kind, on: true, x, y, z, idx: i, t: this.R() * 6, prog: 0, power, got: false };
    const col = kind === "fragment" ? this.f.spec.level.gem : kind === "power" ? this.g.powerColor(power) : kind === "fuse" ? "#7ad8ff" : kind === "battery" ? "#ffe14a" : kind === "water" ? "#9ae8ff" : kind === "heart" ? "#ff3a5a" : kind === "checkpoint" ? "#3aff8a" : "#ffd23a";
    pool.paint(i, kind === "cage" ? "#d84a3a" : "#ffffff", col);
    this.picks.push(p);
  }
  /** drop a pickup where a creature popped */
  drop(kind: PickupKind, x: number, z: number) { this.addPick(kind, x, z); }

  private placeExit(open: number) {
    const e = this.f.exit, fy = e.yaw + Math.PI, ix = -Math.sin(e.yaw), iz = -Math.cos(e.yaw);
    const fx = e.x + ix * 0.1, fz = e.z + iz * 0.1, c = Math.cos(fy), s = Math.sin(fy), a = open * 1.75;
    this.exitF.place(this.exitI, fx, 0, fz, fy);
    // each leaf hangs on a hinge at the side of the doorway and swings into the floor
    this.exitL.place(this.leafA, fx - 0.92 * c, 0, fz + 0.92 * s, fy - a);
    this.exitL.place(this.leafB, fx + 0.92 * c, 0, fz - 0.92 * s, fy + Math.PI + a);
    this.exitF.effects(this.exitI, 0, 1.2, 0, this.exitOpen ? 1.4 : 0.5);
    this.exitL.effects(this.leafA, 0, 1, 0, 0.4); this.exitL.effects(this.leafB, 0, 1, 0, 0.4);
    this.exitLight.position.set(e.x - ix * 0.35, 1.2, e.z - iz * 0.35); this.exitLight.rotation.set(0, fy, 0);
    this.exitLightMat.color.setRGB(1, 0.96, 0.86).multiplyScalar(0.6 + open * 0.8);
  }
  openExit() {
    if (this.exitOpen) return;
    this.exitOpen = true; this.exitT = 0;
    this.exitF.paint(this.exitI, "#5a5a62", "#3aff8a"); this.exitL.paint(this.leafA, "#8a8e98", "#3aff8a"); this.exitL.paint(this.leafB, "#8a8e98", "#3aff8a");
    this.g.exitOpened();
  }

  // ---------------------------------------------------------------- flow fields
  private flows() {
    const g = this.g, f = this.f, cx = clamp(cellOf(g.px), 0, f.w - 1), cz = clamp(cellOf(g.pz), 0, f.h - 1), c = cz * f.w + cx;
    if (c !== this.flowCell) { this.flowCell = c; bfs(f, cx, cz, this.flowP); }
    const dm = this.mines.find((m) => m.on && m.kind === "decoy");
    if (dm) { const dc = clamp(cellOf(dm.z), 0, f.h - 1) * f.w + clamp(cellOf(dm.x), 0, f.w - 1); if (dc !== this.decoyCell) { this.decoyCell = dc; bfs(f, dc % f.w, (dc / f.w) | 0, this.flowD); } }
  }
  /** move a walker one step along a flow field toward (tx, tz), lining up with doorways on the way */
  private walk(o: { x: number; z: number; yaw: number }, flow: Int16Array, tx: number, tz: number, speed: number, dt: number, r: number) {
    const f = this.f, cx = clamp(cellOf(o.x), 0, f.w - 1), cz = clamp(cellOf(o.z), 0, f.h - 1), here = flow[cz * f.w + cx];
    let gx = tx, gz = tz;
    if (here > 0) {
      let best = here, bk = -1;
      for (let k = 0; k < 4; k++) {
        if (!pass(edgeOf(f, cx, cz, k))) continue;
        const nx = cx + DX[k], nz = cz + DZ[k]; if (nx < 0 || nz < 0 || nx >= f.w || nz >= f.h) continue;
        const nd = flow[nz * f.w + nx]; if (nd >= 0 && nd < best) { best = nd; bk = k; }
      }
      if (bk >= 0) {
        const ex = cellX(cx) + DX[bk] * CELL * 0.5, ez = cellX(cz) + DZ[bk] * CELL * 0.5;
        const off = DX[bk] !== 0 ? o.z - ez : o.x - ex;
        if (Math.abs(off) > 0.45) { gx = ex - DX[bk] * 0.9; gz = ez - DZ[bk] * 0.9; if (DX[bk] !== 0) gz = ez; else gx = ex; }
        else { gx = cellX(cx + DX[bk]); gz = cellX(cz + DZ[bk]); }
      }
    }
    const dx = gx - o.x, dz = gz - o.z, L = Math.hypot(dx, dz);
    if (L > 0.05) {
      const s = Math.min(L, speed * dt);
      o.x += (dx / L) * s; o.z += (dz / L) * s;
      const want = Math.atan2(dx, dz); let dy = want - o.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      o.yaw += dy * Math.min(1, dt * 10);
    }
    this.g.world.collide(o, r, false);
  }

  // ---------------------------------------------------------------- the frame
  update(dt: number) {
    const g = this.g; if (!this.f) return;
    this.flows();
    const frozenAll = g.powers.stop > 0 || g.mode === "intro" || (!!g.cine && (g.cine.kind === "intro" || g.cine.kind === "boss"));
    this.updateGrin(dt, frozenAll);
    this.updateEnts(dt, frozenAll);
    this.updatePicks(dt);
    this.updateProjs(dt);
    this.updateMines(dt);
    if (this.exitOpen) this.exitT += dt;
    this.placeExit(this.exitOpen ? Math.min(1, this.exitT / 1.2) : 0);
    if (this.decoyT > 0) this.decoyT -= dt;
    this.commit();
  }
  commit() { for (const p of this.entPools.values()) p.commit(); this.wingPool.commit(); for (const p of this.pickPools.values()) p.commit(); for (const p of this.bombPools.values()) p.commit(); this.jackPool.commit(); this.exitF.commit(); this.exitL.commit(); }

  // ---------------------------------------------------------------- Grinjack
  private updateGrin(dt: number, frozen: boolean) {
    const g = this.g, G = this.grin, f = this.f, boss = g.fp.kind === "boss";
    G.t += dt;
    if (G.state === "away") {
      if (g.mode !== "play" && g.mode !== "attract") return;
      G.wake -= dt;
      if (G.wake <= 6 && G.wake + dt > 6) g.grinWarn();
      if (G.wake > 0) return;
      // he springs out of his box somewhere far from you
      G.on = true; G.state = "rise"; G.t = 0; G.lidT = 0; this.grinG.visible = true;
      g.snd("laugh", G.x, 1.5, G.z, 1.2); g.grinAwake();
    }
    if (!G.on) return;
    const px = g.px, pz = g.pz, dx = px - G.x, dz = pz - G.z, dist = Math.hypot(dx, dz);
    G.spotCd -= dt;
    const stunned = G.stunT > 0;
    if (stunned) G.stunT -= dt;
    const slow = frozen ? 0 : g.powers.stop > 0 ? 0 : 1;
    // can he see or hear you?
    const ghost = g.powers.ghost > 0 || g.mode !== "play";
    const los = dist < 26 && !blocked(f, G.x, G.z, px, pz);
    const facing = Math.cos(Math.atan2(dx, dz) - G.yaw) > -0.2;
    const sees = !ghost && los && (dist < 7 || (facing && dist < 22 + (g.flashOn ? 4 : 0)));
    const hears = !ghost && ((g.sprinting && dist < 13) || (g.firedT > 0 && dist < 17));
    let speed = 0;
    if (G.state === "rise") {
      G.lidT += dt; if (G.lidT > 1.6) { G.state = boss ? "boss" : "roam"; G.roamX = px; G.roamZ = pz; }
    } else if (stunned) {
      G.state = "stunned"; G.yaw += dt * 5;
    } else if (boss) {
      if (G.hp > 0) G.state = "boss";
      if (slow) this.bossBrain(dt, dist);
      speed = G.airT > 0 ? 0 : G.speed * (1 + G.phase * 0.12);
      if (G.airT <= 0 && slow && dist > 3.4) this.walk(G, this.flowP, px, pz, speed * slow, dt, 0.9);
      else if (G.airT <= 0) { let dy = Math.atan2(dx, dz) - G.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; G.yaw += dy * Math.min(1, dt * 6); }
    } else {
      if (G.state === "stunned") { G.state = "search"; G.lastX = px; G.lastZ = pz; }
      const decoy = this.mines.find((m) => m.on && m.kind === "decoy");
      if (decoy) G.state = "decoy";
      else if (G.state === "decoy") G.state = "search";
      if (G.state !== "decoy") {
        if (sees || hears) {
          if (G.state !== "hunt" && G.spotCd <= 0) { G.spotCd = 14; if (sees) g.spotted(); }
          G.state = "hunt"; G.lastX = px; G.lastZ = pz; G.lostT = 0;
        } else if (G.state === "hunt") { G.lostT += dt; if (G.lostT > 3.5) G.state = "search"; }
      }
      if (G.state === "hunt") { speed = G.speed + G.anger * 0.6; this.walk(G, this.flowP, px, pz, speed * slow, dt, 0.42); }
      else if (G.state === "decoy" && decoy) { speed = G.speed * 0.9; this.walk(G, this.flowD, decoy.x, decoy.z, speed * slow, dt, 0.42); }
      else if (G.state === "search") {
        speed = G.speed * 0.75;
        const tmp = { x: G.x, z: G.z, yaw: G.yaw };
        this.moveTo(tmp, G.lastX, G.lastZ, speed * slow, dt);
        G.x = tmp.x; G.z = tmp.z; G.yaw = tmp.yaw;
        if (Math.hypot(G.lastX - G.x, G.lastZ - G.z) < 1.2) { G.state = "roam"; this.pickRoam(); }
      } else {
        // roam: drift between rooms, slowly closing in on where you are
        speed = G.speed * 0.62;
        if (Math.hypot(G.roamX - G.x, G.roamZ - G.z) < 1.5 || G.t % 14 < dt) this.pickRoam();
        const tmp = { x: G.x, z: G.z, yaw: G.yaw };
        this.moveTo(tmp, G.roamX, G.roamZ, speed * slow, dt);
        G.x = tmp.x; G.z = tmp.z; G.yaw = tmp.yaw;
      }
      if (G.anger > 0) G.anger = Math.max(0, G.anger - dt * 0.1);
      // the catch
      if (dist < 1.05 && g.mode === "play" && g.inv <= 0 && slow) g.caught();
    }
    this.hunting = G.state === "hunt" || (boss && G.state === "boss");
    this.danger = G.on && G.state !== "stunned" ? clamp(1 - dist / 18, 0, 1) * (this.hunting ? 1 : 0.5) : 0;
    // his music box tune when he's near; his spring when he hops
    G.jingleT -= dt;
    if (G.jingleT <= 0 && dist < 16 && G.state !== "stunned") { G.jingleT = 4 + this.R() * 4; g.snd("jingle", G.x, 1.8, G.z, 1); }
    this.poseGrin(dt, speed, stunned);
  }
  private pickRoam() {
    const f = this.f, g = this.g, G = this.grin;
    // mostly toward the room you're in, sometimes anywhere
    const near = this.R() < 0.6;
    const x = near ? g.px + (this.R() - 0.5) * 16 : this.R() * f.w * CELL, z = near ? g.pz + (this.R() - 0.5) * 16 : this.R() * f.h * CELL;
    G.roamX = cellX(clamp(cellOf(x), 0, f.w - 1)); G.roamZ = cellX(clamp(cellOf(z), 0, f.h - 1));
  }
  /** walk to any point (a one-off flow field when it's far) */
  private tmpFlow = new Int16Array(0); private tmpCell = -1;
  private moveTo(o: { x: number; z: number; yaw: number }, tx: number, tz: number, speed: number, dt: number) {
    const f = this.f, c = clamp(cellOf(tz), 0, f.h - 1) * f.w + clamp(cellOf(tx), 0, f.w - 1);
    if (this.tmpFlow.length !== f.w * f.h) this.tmpFlow = new Int16Array(f.w * f.h);
    if (c !== this.tmpCell) { this.tmpCell = c; bfs(f, c % f.w, (c / f.w) | 0, this.tmpFlow); }
    this.walk(o, this.tmpFlow, tx, tz, speed, dt, 0.42);
  }
  private bossBrain(dt: number, dist: number) {
    const g = this.g, G = this.grin;
    if (g.mode !== "play" || G.hp <= 0) return;
    if (g.powers.stop > 0) return;
    // slam: a leap onto where you stand, with a red ring to warn you
    if (G.airT > 0) {
      G.airT -= dt; const k = 1 - G.airT / 1.25;
      G.x = G.ax + (G.bx - G.ax) * k; G.z = G.az + (G.bz - G.az) * k; G.y = Math.sin(k * Math.PI) * 2.4;
      this.ring.visible = true; this.ring.position.set(G.bx, 0.04, G.bz); this.ringMat.opacity = 0.35 + 0.35 * Math.sin(G.t * 20);
      if (G.airT <= 0) {
        G.y = 0; this.ring.visible = false;
        g.snd("boss_slam", G.x, 0.5, G.z, 1); g.shake = Math.max(g.shake, 0.9); g.ringBurst(G.x, G.z, 4.5, 0xff4a5a);
        if (Math.hypot(g.px - G.x, g.pz - G.z) < 4.4) { g.hurt(18, G.x, G.z); g.knock(G.x, G.z, 5); }
        this.world().collide(G, 0.9, false);
      }
      return;
    }
    G.slamT -= dt; G.throwT -= dt; G.summonT -= dt;
    if (G.slamT <= 0 && dist < 22) {
      G.slamT = 6.5 - G.phase * 1.2 + this.R() * 2; G.airT = 1.25; G.ax = G.x; G.az = G.z; G.bx = g.px; G.bz = g.pz; g.snd("boing", G.x, 1, G.z, 1.3);
      return;
    }
    if (G.throwT <= 0 && dist > 3) { G.throwT = 3.2 - G.phase * 0.6 + this.R(); this.throwJack(G.phase + 1); }
    if (G.summonT <= 0) { G.summonT = 15 - G.phase * 2; this.summon(3 + G.phase); }
    // touching him hurts (he never "catches" you on the boss floor)
    if (dist < 2.2 && g.inv <= 0) { g.hurt(14, G.x, G.z); g.knock(G.x, G.z, 4.5); }
  }
  private world() { return this.g.world; }
  private throwJack(n: number) {
    const g = this.g, G = this.grin;
    for (let k = 0; k < n; k++) {
      const p = this.proj("jack"); if (!p) return;
      const tx = g.px + (this.R() - 0.5) * 3 * k, tz = g.pz + (this.R() - 0.5) * 3 * k, dx = tx - G.x, dz = tz - G.z, L = Math.max(1, Math.hypot(dx, dz)), T = clamp(L / 11, 0.7, 1.6);
      Object.assign(p, { x: G.x, y: 3.2, z: G.z, vx: dx / T, vz: dz / T, vy: (0.4 - 3.2) / T + 0.5 * 18 * T, t: 0, dmg: 8, r: 1.5 });
    }
    g.snd("boss_throw", G.x, 2, G.z, 1);
  }
  private summon(n: number) {
    const g = this.g, G = this.grin, f = this.f, kinds = f.spec.level.entities;
    for (let k = 0; k < n; k++) {
      const kind = k % 2 ? "balloon" : kinds[k % kinds.length], pool = this.entPools.get(kind)!, I = ENT_INFO[kind], idx = pool.take(); if (idx < 0) continue;
      const a = this.R() * 6.28, x = clamp(G.x + Math.cos(a) * 3, 1, f.w * CELL - 1), z = clamp(G.z + Math.sin(a) * 3, 1, f.h * CELL - 1);
      const e: Ent = { kind, on: true, x, y: 0, z, yaw: a, hp: I.hp, max: I.hp, t: 0, flash: 1, frozen: 0, stun: 0, cd: 0.5, idx, idx2: -1, awake: true, ceil: false, seen: false, moved: 0, speed: I.speed, dmg: I.dmg, r: I.r, tint: I.tint[k % I.tint.length], px: x, pz: z };
      pool.paint(idx, e.tint, "#ffd23a");
      if (kind === "moth") { e.idx2 = this.wingPool.take(); this.wingPool.take(); }
      this.ents.push(e); g.burst(x, 1, z, 0xb06aff, 10);
    }
    g.snd("crank", G.x, 2, G.z, 1);
  }
  /** a light hit on Grinjack: stuns him on normal floors, hurts him on the boss floor */
  hitGrin(dmg: number, stun: number) {
    const G = this.grin, g = this.g;
    if (!G.on || G.state === "rise") return;
    if (g.fp.kind === "boss") {
      if (G.hp <= 0) return;
      G.hp -= dmg; this.gU.uFlash.value = 0.8;
      if (G.hp <= 0) { G.hp = 0; this.bossDown(); return; }
      const ph = G.hp < G.max / 3 ? 2 : G.hp < (G.max * 2) / 3 ? 1 : 0;
      if (ph > G.phase) { G.phase = ph; g.bossPhase(ph); this.summon(4 + ph); G.stunT = 1.4; }
      return;
    }
    this.gU.uFlash.value = Math.max(this.gU.uFlash.value, Math.min(0.5, stun / 40));
    G.stunM += stun;
    if (G.stunM >= 100 && G.stunT <= 0) { G.stunM = 0; this.stunGrin(2.8); }
  }
  stunGrin(secs: number) {
    const G = this.grin; if (!G.on) return;
    G.stunT = Math.max(G.stunT, secs); G.anger = Math.min(1, G.anger + 0.35);
    this.g.snd("stun", G.x, 2, G.z, 1); this.g.ev({ k: "toast", text: "Grinjack is stunned!", color: "#FFE14A" });
  }
  private bossDown() {
    const g = this.g, G = this.grin;
    G.state = "stunned"; G.stunT = 99; this.bossDownT = 0; this.ring.visible = false; G.y = 0;
    for (const e of this.ents) if (e.on) this.pop(e, false);
    g.bossDefeated(G.x, G.z);
  }
  /** Grinjack's pose: hopping on his spring, arms reaching when he hunts, the head lagging behind, the crank turning */
  private poseGrin(dt: number, speed: number, stunned: boolean) {
    const G = this.grin, P = this.gParts, gg = this.grinG, boss = this.g.fp.kind === "boss";
    const rise = G.state === "rise" ? clamp(G.lidT / 1.2, 0, 1) : 1;
    if (this.bossDownT >= 0) this.bossDownT += dt;
    const down = this.bossDownT >= 0 ? clamp(this.bossDownT / 2.4, 0, 1) : 0;
    const moving = speed > 0.2 && !stunned;
    const rate = moving ? (this.hunting ? 2.6 : 1.8) : 1.1;
    G.hop += dt * rate * Math.PI * 2;
    const ph = G.hop, hop = moving ? Math.max(0, Math.sin(ph)) : 0, squash = moving ? Math.max(0, -Math.sin(ph)) : 0.15 + 0.1 * Math.sin(ph);
    gg.position.set(G.x, G.y + hop * 0.2, G.z);
    gg.rotation.set(0, G.yaw, moving ? Math.sin(ph * 0.5) * 0.05 : 0);
    // the spring stretches to throw him up and squashes on landing; it pulls back into the box when he goes down
    const sl = (0.3 + 0.7 * rise) * (1 - down * 0.92) * (1 + hop * 0.22 - squash * 0.25);
    P.spring.scale.set(1, sl * 0.42, 1);
    P.upper.position.set(0, 0.88 + sl * 0.42, 0);
    P.upper.rotation.set(moving ? 0.25 : stunned ? -0.3 : 0.05, stunned ? Math.sin(G.t * 12) * 0.6 : 0, 0);
    P.head.rotation.set(Math.sin(G.t * 1.7) * 0.12 - hop * 0.15, Math.sin(G.t * 0.9) * 0.3, Math.sin(G.t * 2.3) * 0.2 + (stunned ? Math.sin(G.t * 9) * 0.5 : 0));
    const reach = this.hunting && !stunned ? 1 : 0;
    P.armL.rotation.set(-reach * 1.35 + Math.sin(G.t * 3) * 0.25, 0, -0.25 - (stunned ? 1.8 : 0));
    P.armR.rotation.set(-reach * 1.35 - Math.sin(G.t * 3) * 0.25, 0, 0.25 + (stunned ? 1.8 : 0));
    P.crank.rotation.x += dt * (moving ? 8 : 2);
    P.lid.rotation.x = -Math.PI * 0.62 * Math.min(1, rise * 1.4 + (boss ? 0 : 0)) * (1 - down) - 0.05;
    this.gU.uFlash.value = Math.max(0, this.gU.uFlash.value - dt * 4);
    this.gU.uLit.value = this.g.world.lightAt(G.x, G.z) * 0.9 + 0.25;
    this.gU.uGlow.value = 1.4 + Math.sin(G.t * 6) * 0.3;
  }

  // ---------------------------------------------------------------- the creatures
  private updateEnts(dt: number, frozenAll: boolean) {
    const g = this.g, f = this.f, px = g.px, pz = g.pz, H = g.world.H;
    const cos = Math.cos(g.yaw), sin = Math.sin(g.yaw);
    for (const e of this.ents) {
      if (!e.on) continue;
      const pool = this.entPools.get(e.kind)!;
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 5); e.cd -= dt;
      if (e.frozen > 0) e.frozen -= dt;
      if (e.stun > 0) e.stun -= dt;
      const dx = px - e.x, dz = pz - e.z, dist = Math.hypot(dx, dz);
      const still = frozenAll || e.frozen > 0 || e.stun > 0 || g.mode !== "play";
      const ghost = g.powers.ghost > 0;
      const speed = e.speed;
      const wake = dist < (e.kind === "mannequin" ? 26 : e.kind === "moth" ? 18 : 15) && !ghost && (e.awake || !blocked(f, e.x, e.z, px, pz));
      if (wake && !e.awake) { e.awake = true; if (e.kind === "hound") g.snd("hound", e.x, 0.6, e.z, 1); }
      if (ghost && e.kind !== "balloon") e.awake = false;
      let y = 0, tilt = 0, sx = 1, sy = 1, sz = 1;
      switch (e.kind) {
        case "hound": {
          if (!still && e.awake) { const lure = this.mines.find((m) => m.on && m.kind === "decoy"); this.walk(e, lure ? this.flowD : this.flowP, lure ? lure.x : px, lure ? lure.z : pz, speed, dt, e.r); }
          else if (!still) this.idle(e, dt, 1.2);
          const run = e.awake && !still ? 1 : 0.3; y = Math.abs(Math.sin(e.t * 9)) * 0.12 * run; tilt = Math.sin(e.t * 9) * 0.12 * run;
          break;
        }
        case "moth": {
          if (!still) {
            const tx = e.awake ? px + Math.sin(e.t * 2.1) * 1.4 : e.px + Math.sin(e.t * 0.7) * 2, tz = e.awake ? pz + Math.cos(e.t * 1.7) * 1.4 : e.pz + Math.cos(e.t * 0.6) * 2;
            if (e.awake) this.walk(e, this.flowP, tx, tz, speed, dt, 0.3); else { const o = { x: e.x, z: e.z, yaw: e.yaw }; const ddx = tx - e.x, ddz = tz - e.z, L = Math.hypot(ddx, ddz); if (L > 0.1) { o.x += (ddx / L) * speed * 0.4 * dt; o.z += (ddz / L) * speed * 0.4 * dt; o.yaw = Math.atan2(ddx, ddz); } g.world.collide(o, 0.3, false); e.x = o.x; e.z = o.z; e.yaw = o.yaw; }
          }
          y = 1.6 + Math.sin(e.t * 3.1) * 0.5 + (e.awake ? 0 : 0.5);
          // the wings
          const flap = Math.sin(e.t * 26) * 0.9;
          if (e.idx2 >= 0) {
            this.wingPool.place(e.idx2, e.x, y, e.z, e.yaw, 0, flap, 1, 1, 1);
            this.wingPool.place(e.idx2 + 1, e.x, y, e.z, e.yaw, 0, -flap, -1, 1, 1);
            const lit = g.world.lightAt(e.x, e.z) * 0.8 + 0.2; this.wingPool.effects(e.idx2, e.flash, lit, e.frozen > 0 ? 1 : 0, 0); this.wingPool.effects(e.idx2 + 1, e.flash, lit, e.frozen > 0 ? 1 : 0, 0);
          }
          break;
        }
        case "balloon": {
          if (!still && e.awake) this.walk(e, this.flowP, px, pz, speed, dt, 0.4); else if (!still) this.idle(e, dt, 0.4);
          y = 1.45 + Math.sin(e.t * 1.6) * 0.18; tilt = Math.sin(e.t * 1.2) * 0.15;
          break;
        }
        case "smiler": {
          // it lives in the dark: light on it pushes it back
          const inBeam = g.flashOn && dist < 15 && Math.acos(clamp((dx * sin + dz * cos) / Math.max(0.01, dist), -1, 1)) < 0.35;
          const dark = g.world.lightAt(e.x, e.z) < 0.35 || g.world.power < 0.5;
          if (!still && e.awake) {
            if (inBeam) { const o = { x: e.x - (dx / dist) * speed * 0.6 * dt, z: e.z - (dz / dist) * speed * 0.6 * dt }; g.world.collide(o, e.r, false); e.x = o.x; e.z = o.z; }
            else this.walk(e, this.flowP, px, pz, speed * (dark ? 1 : 0.55), dt, e.r);
          }
          y = 1.45 + Math.sin(e.t * 2.2) * 0.12; sx = sy = sz = 1 + Math.sin(e.t * 4) * 0.04;
          break;
        }
        case "crawler": {
          if (e.ceil) {
            y = H - 0.25; tilt = Math.PI;
            if (!still && dist < 4.5 && !ghost) { e.ceil = false; e.awake = true; e.cd = 0.6; g.snd("crawler", e.x, H - 0.3, e.z, 1.2); }
          } else {
            if (!still && e.awake && e.cd < 0.2) this.walk(e, this.flowP, px, pz, speed, dt, e.r);
            y = e.cd > 0 ? (H - 0.25) * Math.max(0, e.cd / 0.6) : Math.abs(Math.sin(e.t * 14)) * 0.05;
          }
          break;
        }
        case "mannequin": {
          // it only moves while you aren't looking
          const ang = Math.acos(clamp((dx * -sin + dz * -cos) / Math.max(0.01, dist), -1, 1));
          const seen = ang > Math.PI - 0.95 && !blocked(f, px, pz, e.x, e.z) && dist < 30;
          if (!still && e.awake && !seen) { this.walk(e, this.flowP, px, pz, speed, dt, e.r); e.moved += dt; }
          if (seen && !e.seen && e.moved > 0.4) { g.snd("mannequin", e.x, 1.6, e.z, 1); e.moved = 0; }
          e.seen = seen;
          break;
        }
      }
      // contact
      if (!still && dist < e.r + 0.45 && e.cd <= 0 && g.inv <= 0 && g.mode === "play" && (e.kind !== "crawler" || !e.ceil)) {
        e.cd = 1.1;
        if (e.kind === "balloon") { g.hurt(e.dmg, e.x, e.z); g.slowT = 1.6; this.pop(e, false); continue; }
        g.hurt(e.dmg, e.x, e.z); g.knock(e.x, e.z, 2.2);
        if (e.kind === "hound") g.snd("bite", e.x, 0.6, e.z, 1);
        if (e.kind === "smiler") g.snd("smiler", e.x, 1.4, e.z, 1);
      }
      const ry = e.kind === "mannequin" && !e.awake ? e.yaw : e.yaw;
      pool.place(e.idx, e.x, y, e.z, ry, e.kind === "crawler" && e.ceil ? 0 : tilt * 0.6, e.kind === "crawler" && e.ceil ? Math.PI : e.kind === "balloon" ? tilt : 0, sx, sy, sz);
      const lit = e.kind === "smiler" ? 0.05 : g.world.lightAt(e.x, e.z) * 0.85 + 0.12;
      pool.effects(e.idx, e.flash, lit, e.frozen > 0 ? 1 : 0, e.kind === "smiler" ? 1.6 : 0);
    }
  }
  private idle(e: Ent, dt: number, sp: number) {
    e.yaw += Math.sin(e.t * 0.4) * dt * 0.8;
    const o = { x: e.x + Math.sin(e.yaw) * sp * dt, z: e.z + Math.cos(e.yaw) * sp * dt };
    if (this.g.world.collide(o, e.r, false)) e.yaw += 1.6;
    e.x = o.x; e.z = o.z;
  }
  /** a light hit on a creature */
  hitEnt(e: Ent, dmg: number) {
    if (!e.on) return;
    const g = this.g;
    if (e.kind === "smiler" && g.flashOn) dmg *= 1.5;
    e.hp -= dmg; e.flash = 1; e.awake = true; e.stun = Math.max(e.stun, 0.12);
    if (e.kind === "crawler" && e.ceil) { e.ceil = false; e.cd = 0.6; }
    if (e.hp <= 0) this.pop(e, true);
  }
  pop(e: Ent, byYou: boolean) {
    if (!e.on) return;
    const g = this.g; e.on = false;
    this.entPools.get(e.kind)!.put(e.idx); if (e.idx2 >= 0) { this.wingPool.put(e.idx2); this.wingPool.put(e.idx2 + 1); }
    const y = e.kind === "moth" ? 1.8 : e.kind === "balloon" ? 1.5 : e.kind === "smiler" ? 1.4 : 0.6;
    g.burst(e.x, y, e.z, e.kind === "balloon" ? 0xffd23a : e.kind === "smiler" ? 0xffffff : 0xfff3b0, 18);
    if (e.kind === "balloon") g.confetti(e.x, y, e.z, 26);
    g.snd(e.kind === "balloon" ? "balloon_pop" : "pop", e.x, y, e.z, 1);
    if (!byYou) return;
    this.kills++; g.onKill(e);
    const luck = g.up("luck");
    if (this.R() < 0.35 + luck * 0.03) this.drop("coin", e.x, e.z);
    if (this.R() < 0.1 + luck * 0.01) this.drop("battery", e.x + 0.4, e.z);
    if (this.R() < 0.04 + luck * 0.006) this.drop("water", e.x - 0.4, e.z);
    if (g.fp.kind === "purge" && this.kills >= this.need && !this.exitOpen) this.openExit();
  }
  /** the nearest awake creature (or Grinjack) under your crosshair, for aim assist and auto-fire */
  aimTarget(cx: number, cy: number, cz: number, fx: number, fy: number, fz: number, maxD: number, cone: number) {
    let best: { x: number; y: number; z: number; d: number; e: Ent | null } | null = null;
    const test = (x: number, y: number, z: number, e: Ent | null) => {
      const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz); if (d > maxD || d < 0.3) return;
      const dot = (dx * fx + dy * fy + dz * fz) / d; if (dot < Math.cos(cone)) return;
      if (rayDist(this.f, cx, cz, dx / Math.max(0.01, Math.hypot(dx, dz)), dz / Math.max(0.01, Math.hypot(dx, dz)), Math.hypot(dx, dz)) < Math.hypot(dx, dz) - 0.3) return;
      const sc = d * (1.2 - dot); if (!best || sc < best.d) best = { x, y, z, d: sc, e };
    };
    for (const e of this.ents) if (e.on && (e.awake || e.kind === "mannequin")) test(e.x, this.entY(e), e.z, e);
    const G = this.grin; if (G.on && G.state !== "rise" && !(this.g.fp.kind === "boss" && G.hp <= 0)) test(G.x, G.y + (this.g.fp.kind === "boss" ? 3.0 : 1.9), G.z, null);
    return best as { x: number; y: number; z: number; d: number; e: Ent | null } | null;
  }
  entY(e: Ent) { return e.kind === "moth" ? 1.8 : e.kind === "balloon" ? 1.5 : e.kind === "smiler" ? 1.45 : e.kind === "crawler" ? (e.ceil ? this.g.world.H - 0.3 : 0.4) : e.kind === "mannequin" ? 1.2 : 0.6; }
  /** the first thing a ray from the camera hits: a creature, Grinjack, or nothing (then the wall distance) */
  rayHit(cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, max: number, skip?: Set<Ent>) {
    const hl = Math.max(0.001, Math.hypot(dx, dz)), wall = rayDist(this.f, cx, cz, dx / hl, dz / hl, max * hl) / hl;
    let bt = Math.min(max, wall), be: Ent | null = null, grin = false;
    for (const e of this.ents) {
      if (!e.on || (skip && skip.has(e))) continue;
      const ey = this.entY(e), ox = e.x - cx, oy = ey - cy, oz = e.z - cz, t = ox * dx + oy * dy + oz * dz;
      if (t < 0 || t > bt) continue;
      const qx = ox - dx * t, qy = oy - dy * t, qz = oz - dz * t, r = e.r + 0.18;
      if (qx * qx + qy * qy + qz * qz < r * r) { bt = t; be = e; }
    }
    const G = this.grin;
    if (G.on && G.state !== "rise") {
      const s = this.g.fp.kind === "boss" ? 1.6 : 1;
      for (const hy of [0.55 * s, 1.5 * s, 2.3 * s]) {
        const ox = G.x - cx, oy = G.y + hy - cy, oz = G.z - cz, t = ox * dx + oy * dy + oz * dz;
        if (t < 0 || t > bt) continue;
        const qx = ox - dx * t, qy = oy - dy * t, qz = oz - dz * t, r = 0.55 * s;
        if (qx * qx + qy * qy + qz * qz < r * r) { bt = t; be = null; grin = true; }
      }
    }
    return { t: bt, e: be, grin, wall: bt >= wall - 0.01 && !be && !grin };
  }
  /** everything in a blast */
  blast(x: number, z: number, r: number, dmg: number, stun: number, grinStun: number) {
    for (const e of this.ents) if (e.on && Math.hypot(e.x - x, e.z - z) < r) { this.hitEnt(e, dmg); if (stun > 0) e.stun = Math.max(e.stun, stun); }
    const G = this.grin;
    if (G.on && Math.hypot(G.x - x, G.z - z) < r) { if (this.g.fp.kind === "boss") this.hitGrin(dmg, 0); if (grinStun > 0) this.stunGrin(this.g.fp.kind === "boss" ? grinStun * 0.4 : grinStun); }
  }
  freeze(x: number, z: number, r: number, secs: number) {
    for (const e of this.ents) if (e.on && Math.hypot(e.x - x, e.z - z) < r) e.frozen = secs;
    const G = this.grin; if (G.on && Math.hypot(G.x - x, G.z - z) < r) this.stunGrin(secs * 0.6);
  }

  // ---------------------------------------------------------------- pickups, objectives and checkpoints
  private updatePicks(dt: number) {
    const g = this.g, px = g.px, pz = g.pz, mag = (g.powers.magnet > 0 ? 9 : 0) + g.up("magnet") * 0.35 + 1.1;
    let cpI = 0;
    for (const p of this.picks) {
      const pool = this.pickPools.get(p.kind)!;
      if (p.kind === "checkpoint") cpI++;
      if (!p.on) continue;
      p.t += dt;
      const dx = px - p.x, dz = pz - p.z, d = Math.hypot(dx, dz);
      const pullable = p.kind === "coin" || p.kind === "battery" || p.kind === "water";
      if (pullable && d < mag && d > 0.2 && g.mode === "play") { const k = Math.min(1, (dt * 9) / d); p.x += dx * k; p.z += dz * k; }
      let y = p.y, ry = p.t * 2, s = 1;
      switch (p.kind) {
        case "coin": y = 0.9 + Math.sin(p.t * 3) * 0.08; ry = p.t * 3.2; break;
        case "fragment": y = 1.25 + Math.sin(p.t * 1.6) * 0.15; ry = p.t * 1.2; s = 1 + Math.sin(p.t * 4) * 0.06; if (Math.random() < dt * 6) g.glowAt(p.x, y, p.z, this.f.spec.level.gem); break;
        case "fuse": y = 1.0 + Math.sin(p.t * 2) * 0.1; break;
        case "power": y = 1.0 + Math.sin(p.t * 2.4) * 0.12; ry = p.t * 2.5; break;
        case "heart": y = 1.0 + Math.sin(p.t * 2) * 0.1; ry = p.t * 1.8; s = 1 + Math.max(0, Math.sin(p.t * 6)) * 0.12; break;
        case "cage": ry = 0; s = 1; break;
        case "checkpoint": ry = 0; break;
        case "crate": ry = p.t * 0.6; break;
        default: y = p.y + Math.sin(p.t * 2.2) * 0.08;
      }
      pool.place(p.idx, p.x, y, p.z, ry, 0, 0, s);
      const lit = g.world.lightAt(p.x, p.z) * 0.8 + 0.3;
      pool.effects(p.idx, 0, lit, 0, p.kind === "checkpoint" ? (this.cpOn[cpI] ? 1.6 : 0.1) : p.kind === "fragment" || p.kind === "power" ? 1.2 + Math.sin(p.t * 5) * 0.4 : 0.5);
      if (g.mode !== "play") continue;
      if (p.kind === "cage") {
        if (d < 1.7) { p.prog += dt / 1.3; if (p.prog >= 1) { p.on = false; pool.put(p.idx); this.got++; g.freed(p.x, p.z); this.checkGoal(); } }
        else p.prog = Math.max(0, p.prog - dt);
        continue;
      }
      if (p.kind === "checkpoint") {
        if (d < 1.8 && !this.cpOn[cpI]) { this.cpOn[cpI] = true; g.checkpointAt(p.x, p.z); }
        continue;
      }
      if (d < (p.kind === "fragment" || p.kind === "fuse" ? 1.3 : 0.95)) {
        p.on = false; pool.put(p.idx);
        g.collect(p);
        if (p.kind === "fragment" || p.kind === "fuse") { this.got++; this.checkGoal(); }
      }
    }
  }
  private checkGoal() {
    const k = this.g.fp.kind;
    if ((k === "fragments" || k === "blackout" || k === "rescue") && this.got >= this.need && !this.exitOpen) this.openExit();
  }
  cageProgress() { let m = 0; for (const p of this.picks) if (p.on && p.kind === "cage") m = Math.max(m, p.prog); return m; }

  // ---------------------------------------------------------------- flares, sun balls, thrown bombs and spring-fists
  private proj(kind: Proj["kind"], bomb: BombId = "flashbang") {
    let p = this.projs.find((q) => !q.on);
    if (!p) { if (this.projs.length > 40) return null; p = { on: false, kind, bomb, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, idx: -1, bounces: 0, dmg: 0, r: 0 }; this.projs.push(p); }
    p.on = true; p.kind = kind; p.bomb = bomb; p.t = 0; p.bounces = 0;
    p.idx = kind === "bomb" ? this.bombPools.get(bomb)!.take() : kind === "jack" ? this.jackPool.take() : -1;
    return p;
  }
  fireBall(kind: "flare" | "sun", x: number, y: number, z: number, dx: number, dy: number, dz: number, dmg: number, r: number) {
    const p = this.proj(kind); if (!p) return;
    const sp = kind === "sun" ? 18 : 24;
    Object.assign(p, { x, y, z, vx: dx * sp, vy: dy * sp + (kind === "flare" ? 2 : 0), vz: dz * sp, dmg, r });
  }
  throwBomb(id: BombId, x: number, y: number, z: number, dx: number, dy: number, dz: number) {
    if (id === "ward") { const m = this.mines.find((q) => !q.on) ?? (this.mines.push({ on: false, kind: "ward", x: 0, z: 0, t: 0, idx: -1 }), this.mines[this.mines.length - 1]); Object.assign(m, { on: true, kind: "ward", x: x + dx * 1.5, z: z + dz * 1.5, t: 0, idx: this.bombPools.get("ward")!.take() }); this.g.world.collide(m, 0.3, false); return; }
    const p = this.proj("bomb", id); if (!p) return;
    Object.assign(p, { x, y: y - 0.2, z, vx: dx * 11, vy: dy * 11 + 3.6, vz: dz * 11, dmg: 0, r: bombOf(id).radius });
  }
  private updateProjs(dt: number) {
    const g = this.g, H = g.world.H;
    for (const p of this.projs) {
      if (!p.on) continue;
      p.t += dt;
      const grav = p.kind === "bomb" ? 15 : p.kind === "jack" ? 18 : p.kind === "flare" ? 5 : 0;
      p.vy -= grav * dt;
      const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt; let ny = p.y + p.vy * dt;
      const o = { x: nx, z: nz }; const hitWall = g.world.collide(o, 0.12, false);
      if (hitWall) { if (p.kind === "bomb") { p.vx *= -0.4; p.vz *= -0.4; } else if (p.kind !== "jack") { p.x = o.x; p.z = o.z; this.explode(p); continue; } }
      if (ny > H - 0.1) { ny = H - 0.1; p.vy = -Math.abs(p.vy) * 0.4; }
      if (ny < 0.1) {
        if (p.kind === "bomb") { ny = 0.1; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.55; p.vz *= 0.55; p.bounces++; if (p.bounces === 1) g.snd("tick", p.x, 0.1, p.z, 0.8); }
        else { p.x = o.x; p.z = o.z; p.y = 0.2; this.explode(p); continue; }
      }
      p.x = o.x; p.z = o.z; p.y = ny;
      if (p.kind === "flare" || p.kind === "sun") {
        g.trail(p.x, p.y, p.z, p.kind === "sun" ? 0xffd23a : 0xff8a3a, p.kind === "sun" ? 1.4 : 0.8);
        for (const e of this.ents) if (e.on && Math.hypot(e.x - p.x, this.entY(e) - p.y, e.z - p.z) < e.r + 0.4) { this.explode(p); break; }
        const G = this.grin; if (p.on && G.on && Math.hypot(G.x - p.x, G.z - p.z) < 0.9 * (g.fp.kind === "boss" ? 1.6 : 1) && p.y < 2.9 * (g.fp.kind === "boss" ? 1.6 : 1)) this.explode(p);
        if (p.on && p.t > 3) this.explode(p);
      } else if (p.kind === "bomb") {
        this.bombPools.get(p.bomb)!.place(p.idx, p.x, p.y, p.z, p.t * 8, p.t * 5, 0);
        this.bombPools.get(p.bomb)!.effects(p.idx, 0, 1, 0, 1 + Math.sin(p.t * 20));
        if (p.t > (p.bomb === "decoy" ? 0.9 : 1.15)) this.explode(p);
      } else if (p.kind === "jack") {
        this.jackPool.place(p.idx, p.x, p.y, p.z, p.t * 6, p.t * 4, 0, 1.2);
        if (Math.hypot(g.px - p.x, g.pz - p.z) < 1.0 && p.y < 2.2) { g.hurt(p.dmg, p.x, p.z); this.explode(p); }
      }
    }
  }
  private explode(p: Proj) {
    const g = this.g; p.on = false;
    if (p.kind === "bomb") this.bombPools.get(p.bomb)!.put(p.idx); else if (p.kind === "jack") this.jackPool.put(p.idx);
    if (p.kind === "flare" || p.kind === "sun") {
      g.boom(p.x, p.y, p.z, p.kind === "sun" ? 0xffd23a : 0xff8a3a, p.r, p.kind === "sun");
      this.blast(p.x, p.z, p.r, p.dmg, 0.6, p.kind === "sun" ? 2.4 : 1);
      return;
    }
    if (p.kind === "jack") { g.boom(p.x, Math.max(0.4, p.y), p.z, 0xb06aff, 1.6, false); if (Math.hypot(g.px - p.x, g.pz - p.z) < p.r) g.hurt(p.dmg, p.x, p.z); return; }
    const id = p.bomb, r = bombOf(id).radius, x = p.x, z = p.z;
    switch (id) {
      case "flashbang": g.flashbang(x, p.y, z, r); this.blast(x, z, r, 14, 4, 4.5); break;
      case "glow": g.boom(x, 0.4, z, 0x7cff8a, r, false); this.blast(x, z, r, 65, 0.5, 1.5); g.glowPool(x, z); break;
      case "decoy": { const m = this.mines.find((q) => !q.on) ?? (this.mines.push({ on: false, kind: "decoy", x: 0, z: 0, t: 0, idx: -1 }), this.mines[this.mines.length - 1]); Object.assign(m, { on: true, kind: "decoy", x, z, t: 0, idx: this.bombPools.get("decoy")!.take() }); g.snd("decoy", x, 0.3, z, 1); this.decoyT = 12; this.decoyCell = -1; break; }
      case "freeze": g.boom(x, 0.4, z, 0x7ad8ff, r, false); this.freeze(x, z, r, 5.5); g.snd("freeze", x, 0.5, z, 1); break;
      case "nova": g.boom(x, 1, z, 0xffe14a, r, true); g.flashbang(x, 1, z, r); this.blast(x, z, r, 160, 1.5, 6); break;
      default: break;
    }
  }
  private updateMines(dt: number) {
    const g = this.g;
    for (const m of this.mines) {
      if (!m.on) continue;
      m.t += dt;
      const pool = this.bombPools.get(m.kind)!;
      pool.place(m.idx, m.x, m.kind === "decoy" ? 0.08 : 0.04, m.z, m.kind === "decoy" ? m.t * 1.5 : 0);
      pool.effects(m.idx, 0, 1, 0, 1 + Math.sin(m.t * 6) * 0.6);
      if (m.kind === "decoy") {
        if (m.t > 12) { m.on = false; pool.put(m.idx); g.burst(m.x, 0.3, m.z, 0xff9ae6, 10); this.decoyCell = -1; }
        else if (Math.random() < dt * 3) g.glowAt(m.x, 0.5, m.z, "#ff9ae6");
        continue;
      }
      if (m.t < 0.8) continue;
      let trig = false;
      for (const e of this.ents) if (e.on && Math.hypot(e.x - m.x, e.z - m.z) < 1.6) { trig = true; break; }
      const G = this.grin; if (G.on && Math.hypot(G.x - m.x, G.z - m.z) < 1.8 && G.state !== "rise") trig = true;
      if (trig || m.t > 90) { m.on = false; pool.put(m.idx); g.boom(m.x, 0.4, m.z, 0xb06aff, 4.5, false); this.blast(m.x, m.z, 4.5, 90, 1, 3); g.snd("ward", m.x, 0.3, m.z, 1); }
    }
  }

  dispose() {
    for (const p of this.entPools.values()) p.dispose(); this.wingPool.dispose(); for (const p of this.pickPools.values()) p.dispose(); for (const p of this.bombPools.values()) p.dispose(); this.jackPool.dispose(); this.exitF.dispose(); this.exitL.dispose();
    this.grinG.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    (this.gParts.box.material as THREE.Material).dispose(); this.ring.geometry.dispose(); this.ringMat.dispose(); this.exitLight.geometry.dispose(); this.exitLightMat.dispose();
    this.grinG.removeFromParent();
  }
}
export { tV, tV2 };
