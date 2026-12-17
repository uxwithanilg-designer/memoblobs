// Everything on and around a Ribbon Rush track that isn't your car: the rival crew racing you (they bump, block and
// can be shot off the road), hover drones and trackside turrets that shoot at you, spike mines, laser gates and
// pop-up blocks on the road, coin lines (through loops and arcing over the jumps), breakable crates and power-ups,
// your roof gun's shots and beams, your bombs, the boss of each world with its attacks (cannon shells with warning
// rings, homing missiles, plasma orbs, laser fences with one gap) and every explosion that goes with them.
import * as THREE from "three";
import type { Game } from "./game";
import { barModel, beamModel, blockModel, bombModel, bossModel, crateModel, droneModel, gatePostModel, mineModel, missileModel, pickModel, ringModel, turretHeadModel, turretTowerModel, type PickKind } from "./models";
import { Pool } from "./pool";
import { frameAt, pointAt, frame, F_HELIX, F_LAND, F_LIP, F_LOOP, F_SURF, F_WALLRIDE, type Frame } from "./track";
import { BOMBS, CARS, bombOf, type BombId, type CarStyle, type PowerId } from "./gear";
import type { BossKind } from "./themes";
import { clamp, lerp, rng } from "./rng";

const HW = 1.05;
interface Drone { on: boolean; st: 0 | 1 | 2 | 3; s0: number; ds: number; w: number; h: number; hp: number; max: number; cd: number; t: number; idx: number; x: number; y: number; z: number; flash: number; vy: number }
interface Turret { on: boolean; s: number; side: number; hp: number; max: number; cd: number; tower: number; head: number; x: number; y: number; z: number; yaw: number; off: number; flash: number; base: number }
interface Mine { on: boolean; s: number; w: number; idx: number; x: number; y: number; z: number; hp: number }
interface Gate { on: boolean; s: number; hp: [number, number]; posts: [number, number]; beam: number; ph: number; open: number; x: number[]; y: number[]; z: number[] }
interface Block { on: boolean; s: number; w: number; idx: number; ph: number; up: number }
interface Crate { on: boolean; s: number; w: number; idx: number; x: number; y: number; z: number; hp: number }
interface Pick { on: boolean; kind: PickKind; s: number; w: number; h: number; idx: number; ring: number; x: number; y: number; z: number; pull: number }
interface Coin { on: boolean; s: number; w: number; h: number; idx: number; x: number; y: number; z: number; pull: number }
export interface Rival {
  on: boolean; out: boolean; name: string; color: string; trim: string; style: CarStyle; idx: number; wheels: number[]; s: number; w: number; v: number; skill: number; lane: number;
  hp: number; max: number; place: number; x: number; y: number; z: number; wreck: number; done: boolean; doneT: number; frost: number; bumpT: number; spin: number; steer: number; flash: number; wheel: number; outT: number;
}
interface Shot { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; splash: number; home: number; slow: number; tk: number; ti: number; size: number }
interface EShot { on: boolean; kind: 0 | 1 | 2 | 3; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; dmg: number; ring: number; tx: number; ty: number; tz: number; r: number; idx: number }
interface Fence { on: boolean; s: number; gap: number; gw: number; t: number; bars: number[]; hit: boolean }
interface Beam { on: boolean; idx: number; t: number; life: number; w: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number }
interface Road { on: boolean; kind: BombId; s: number; w: number; idx: number; t: number; x: number; y: number; z: number }
interface Lob { on: boolean; kind: BombId; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; idx: number; target: number }
interface Boss { on: boolean; kind: BossKind; name: string; s: number; w: number; h: number; hp: number; max: number; phase: number; t: number; cd: [number, number, number]; flash: number; dead: number; x: number; y: number; z: number; idx: number; drop: number; pool: Pool | null; spawned: boolean }

const NAMES = ["Blaze", "Vex", "Nova", "Rook", "Jinx", "Kade", "Zara", "Moxie", "Dash", "Ryder", "Echo", "Pike", "Sable", "Juno", "Rex", "Talon", "Indigo", "Volt", "Kira", "Ash", "Milo", "Skye", "Bolt", "Onyx"];
const PICKS: PickKind[] = ["heart", "nitro", "shield", "magnet", "slowmo", "ghost", "double", "overdrive", "repair"];
const PICK_COL: Record<string, string> = { heart: "#ff3a5a", nitro: "#2a7bff", shield: "#5ad8ff", magnet: "#c07aff", slowmo: "#ffd23a", ghost: "#e8f0ff", double: "#ffb02a", overdrive: "#ff5a6a", repair: "#3aff8a", coin: "#ffd23a", ammo: "#ffd23a" };
const tM = new THREE.Matrix4(), tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tV3 = new THREE.Vector3(), tQ = new THREE.Quaternion(), tE = new THREE.Euler();

export class Actors {
  g: Game;
  rivals: Rival[] = []; private drones: Drone[] = []; private turrets: Turret[] = []; private mines: Mine[] = []; private gates: Gate[] = []; private blocks: Block[] = [];
  private crates: Crate[] = []; private picks: Pick[] = []; private coins: Coin[] = []; private shots: Shot[] = []; private eshots: EShot[] = []; private fences: Fence[] = [];
  private beams: Beam[] = []; private road: Road[] = []; private lobs: Lob[] = [];
  boss: Boss;
  // pools
  private pDrone: Pool; private pTower: Pool; private pHead: Pool; private pMine: Pool; private pPost: Pool; private pGateBeam: Pool; private pBlock: Pool; private pCrate: Pool;
  private pCoin: Pool; private pPick = new Map<PickKind, Pool>(); private pRing: Pool; private pWarn: Pool; private pMissile: Pool; private pBar: Pool; private pRoad = new Map<BombId, Pool>(); private pBoss = new Map<BossKind, Pool>();
  // the gun
  aim = { on: false, x: 0, y: 0, z: 0 }; gunYaw = 0; wantFire = false; private fireCd = 0; private tk = -1; private ti = -1; private aimCd = 0;
  danger = false; private F: Frame = frame(); private F2: Frame = frame(); private R = rng(1); private coinI = 0; private placeT = 0; private dronesActive = 0;
  constructor(g: Game) {
    this.g = g;
    const root = g.world.root, mat = g.vmat, add = (p: Pool) => { root.add(p.mesh); return p; };
    this.pDrone = add(new Pool(droneModel(), mat, 14, g.shadows));
    this.pTower = add(new Pool(turretTowerModel(), mat, 16)); this.pHead = add(new Pool(turretHeadModel(), mat, 16));
    this.pMine = add(new Pool(mineModel(), mat, 80)); this.pPost = add(new Pool(gatePostModel(), mat, 24)); this.pGateBeam = add(new Pool(beamModel(), mat, 12));
    this.pBlock = add(new Pool(blockModel(), mat, 24)); this.pCrate = add(new Pool(crateModel(), mat, 30));
    this.pCoin = add(new Pool(pickModel("coin"), mat, 900));
    for (const k of PICKS) this.pPick.set(k, add(new Pool(pickModel(k), mat, 14)));
    this.pRing = add(new Pool(ringModel(), mat, 60)); this.pWarn = add(new Pool(ringModel(), mat, 30));
    this.pMissile = add(new Pool(missileModel(), mat, 30)); this.pBar = add(new Pool(barModel(), mat, 90));
    for (const b of BOMBS) this.pRoad.set(b.id, add(new Pool(bombModel(b.id), mat, 12)));
    for (let i = 0; i < 40; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 0, splash: 0, home: 0, slow: 0, tk: -1, ti: -1, size: 0.4 });
    for (let i = 0; i < 70; i++) this.eshots.push({ on: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, dmg: 0, ring: -1, tx: 0, ty: 0, tz: 0, r: 0, idx: -1 });
    for (let i = 0; i < 36; i++) this.beams.push({ on: false, idx: -1, t: 0, life: 0, w: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0 });
    for (let i = 0; i < 8; i++) this.fences.push({ on: false, s: 0, gap: 0, gw: 3, t: 0, bars: [-1, -1, -1, -1], hit: false });
    for (let i = 0; i < 24; i++) this.road.push({ on: false, kind: "spike", s: 0, w: 0, idx: -1, t: 0, x: 0, y: 0, z: 0 });
    for (let i = 0; i < 16; i++) this.lobs.push({ on: false, kind: "cluster", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, idx: -1, target: -1 });
    this.boss = { on: false, kind: "tank", name: "", s: 0, w: 0, h: 0, hp: 1, max: 1, phase: 0, t: 0, cd: [3, 5, 7], flash: 0, dead: 0, x: 0, y: 0, z: 0, idx: -1, drop: 0, pool: null, spawned: false };
  }
  bombRecharge(k: BombId) { return bombOf(k).recharge; }
  private get diff() { return this.g.plan.diff; }
  private dmgK() { return 1 + this.diff * 0.6 + (this.g.plan.remix ? 0.2 : 0); }

  // ---------------------------------------------------------------- a new heat
  clear() {
    for (const r of this.rivals) this.freeRival(r);
    this.rivals = []; this.drones = []; this.turrets = []; this.mines = []; this.gates = []; this.blocks = []; this.crates = []; this.picks = []; this.coins = [];
    for (const p of [this.pDrone, this.pTower, this.pHead, this.pMine, this.pPost, this.pGateBeam, this.pBlock, this.pCrate, this.pCoin, this.pRing, this.pWarn, this.pMissile, this.pBar]) p.clear();
    for (const p of this.pPick.values()) p.clear(); for (const p of this.pRoad.values()) p.clear(); for (const p of this.pBoss.values()) p.clear();
    for (const s of this.shots) s.on = false; for (const s of this.eshots) { s.on = false; s.ring = -1; s.idx = -1; } for (const b of this.beams) { b.on = false; b.idx = -1; } for (const f of this.fences) { f.on = false; f.bars = [-1, -1, -1, -1]; } for (const r of this.road) r.on = false; for (const l of this.lobs) l.on = false;
    this.boss.on = false; this.boss.spawned = false; this.boss.pool = null; this.aim.on = false; this.tk = -1; this.coinI = 0; this.dronesActive = 0;
  }
  private freeRival(r: Rival) { this.g.carPool(r.style).put(r.idx); for (const w of r.wheels) this.g.wheelPool.put(w); }
  /** spots on calm, upright road for things that sit on it */
  private calm(s: number) {
    const tr = this.g.tr, bad = F_LOOP | F_WALLRIDE | F_HELIX | F_LIP | F_LAND;
    for (let j = s - 6; j <= s + 6; j++) { const f = tr.flags[j]; if (!(f & F_SURF) || f & bad || tr.N[j * 3 + 1] < 0.86) return false; }
    for (const c of tr.cps) if (Math.abs(c - s) < 24) return false;
    return true;
  }
  private spots(n: number, lo: number, hi: number, R: () => number, gap = 40) {
    const out: number[] = [];
    for (let t = 0; t < n * 30 && out.length < n; t++) {
      const s = Math.round(lo + R() * (hi - lo));
      if (!this.calm(s)) continue;
      if (out.some((q) => Math.abs(q - s) < gap)) continue;
      out.push(s);
    }
    return out.sort((a, b) => a - b);
  }
  setup() {
    this.clear();
    const g = this.g, tr = g.tr, h = g.heat, R = rng(h.seed + 99 + g.retries * 13), half = tr.half;
    this.R = R;
    const lo = tr.startS + 220, hi = tr.finishS - 120;
    const f = h.foes, attract = g.mode === "attract";
    // rivals on the grid: two rows ahead and behind
    if (h.rivals > 0 && !attract) {
      const th = g.plan.theme, slots = [[9, -2.6], [9, 2.6], [0, 2.6], [-9, -2.6], [-9, 2.6]];
      const base = 0.8 + this.diff * 0.13 - Math.min(4, g.retries) * 0.035, spread = [0.05, 0.02, 0, -0.03, -0.05];
      const names = [...NAMES].sort(() => R() - 0.5);
      for (let k = 0; k < Math.min(h.rivals, slots.length); k++) {
        const car = CARS[(Math.floor(R() * CARS.length) + k) % CARS.length], col = th.crewColors[k % th.crewColors.length];
        const pool = g.carPool(car.style), idx = pool.take(); pool.paint(idx, col, k % 2 ? "#ffffff" : "#16181e");
        const wheels: number[] = [], cm = g.carModelOf(car.style);
        for (let q = 0; q < Math.min(4, cm.wheels.length); q++) { const wi = g.wheelPool.take(); g.wheelPool.paint(wi, "#1c1f26", col); wheels.push(wi); }
        this.rivals.push({ on: true, out: false, name: names[k], color: col, trim: "#fff", style: car.style, idx, wheels, s: tr.gridS + slots[k][0], w: slots[k][1], v: 0, skill: base + spread[k] + (R() - 0.5) * 0.02, lane: slots[k][1],
          hp: 160, max: 160, place: 1, x: 0, y: 0, z: 0, wreck: 0, done: false, doneT: 0, frost: 0, bumpT: 0, spin: 0, steer: 0, flash: 0, wheel: 0, outT: 0 });
      }
    }
    // enemies
    for (const s of this.spots(f.drones, lo, hi, R, 120)) this.drones.push({ on: true, st: 0, s0: s, ds: 0, w: 0, h: 7, hp: 40 + this.diff * 40, max: 40 + this.diff * 40, cd: 1.5, t: 0, idx: -1, x: 0, y: 0, z: 0, flash: 0, vy: 0 });
    for (const s of this.spots(f.turrets, lo, hi, R, 160)) {
      const side = R() < 0.5 ? -1 : 1, P = pointAt(tr, s, side * (half + 3.2), 0, this.F);
      const gy = g.world.landAt(P.x, P.z), deck = P.y;
      if (deck - gy > 46) continue;
      const tower = this.pTower.take(), head = this.pHead.take();
      const sy = clamp((deck + 2.2 - gy) / 6.1, 0.4, 8);
      this.pTower.place(tower, P.x, gy, P.z, 0, 0, 0, 1, sy, 1); this.pTower.paint(tower, "#3a4058", "#ff4d6d");
      this.pHead.paint(head, "#3a4058", "#ff4d6d");
      this.turrets.push({ on: true, s, side, hp: 90 + this.diff * 60, max: 90 + this.diff * 60, cd: 1 + R(), tower, head, x: P.x, y: gy + sy * 6.1 + 0.9, z: P.z, yaw: 0, off: 0, flash: 0, base: gy });
    }
    for (const s of this.spots(f.mines, lo, hi, R, 26)) { const w = (R() * 2 - 1) * (half - 2); const P = pointAt(tr, s, w, 0, this.F); const idx = this.pMine.take(); this.orient(this.pMine, idx, s, w, 0, 0); this.pMine.paint(idx, "#2a2c34", "#ff3a3a"); this.mines.push({ on: true, s, w, idx, x: P.x, y: P.y, z: P.z, hp: 10 }); }
    for (const s of this.spots(f.gates, lo, hi, R, 200)) {
      const posts: [number, number] = [this.pPost.take(), this.pPost.take()], beam = this.pGateBeam.take(), xs: number[] = [], ys: number[] = [], zs: number[] = [];
      for (let k = 0; k < 2; k++) { const u = (k ? 1 : -1) * (half + 0.5); this.orient(this.pPost, posts[k], s, u, 0, 0); this.pPost.paint(posts[k], "#2a2e3a", "#ff3a5a"); const P = pointAt(tr, s, u, 2, this.F); xs.push(P.x); ys.push(P.y); zs.push(P.z); }
      this.orient(this.pGateBeam, beam, s, 0, 0, 0, tr.width + 1, 1, 1); this.pGateBeam.paint(beam, "#ff3a5a", "#ff3a5a");
      this.gates.push({ on: true, s, hp: [60, 60], posts, beam, ph: R(), open: 0, x: xs, y: ys, z: zs });
    }
    for (const s of this.spots(f.blocks, lo, hi, R, 70)) { const w = (R() * 2 - 1) * (half - 2.5); const idx = this.pBlock.take(); this.pBlock.paint(idx, "#ffb02a", "#16181e"); this.blocks.push({ on: true, s, w, idx, ph: R(), up: 0 }); }
    for (const s of this.spots(h.crates, lo - 120, hi, R, 60)) { const w = (R() * 2 - 1) * (half - 2.5); const P = pointAt(tr, s, w, 0, this.F); const idx = this.pCrate.take(); this.orient(this.pCrate, idx, s, w, 0, R() * 3); this.pCrate.paint(idx, "#c8843a", "#ffd23a"); this.crates.push({ on: true, s, w, idx, x: P.x, y: P.y, z: P.z, hp: 20 }); }
    // power-ups and a heart floating over the road
    const nPick = 3 + Math.round(this.diff * 3);
    for (const s of this.spots(nPick, lo - 100, hi, R, 160)) {
      const luck = g.up("luck"), r = R();
      const kind: PickKind = r < 0.14 + luck * 0.01 ? "heart" : r < 0.3 ? "nitro" : r < 0.4 ? "repair" : (["shield", "magnet", "slowmo", "ghost", "double", "overdrive"] as const)[Math.floor(R() * 6)];
      this.addPick(kind, s, (R() * 2 - 1) * (half - 3), 1.4);
    }
    this.layCoins(R);
    // the boss arrives a little way in
    if (h.kind === "boss") { const b = this.boss; b.on = false; b.spawned = false; b.kind = g.plan.boss; b.name = g.plan.bossName; }
    this.placeT = 0;
  }
  private addPick(kind: PickKind, s: number, w: number, h: number) {
    const pool = this.pPick.get(kind); if (!pool) return;
    const P = pointAt(this.g.tr, s, w, h, this.F), idx = pool.take(), ring = this.pRing.take();
    pool.paint(idx, "#ffffff", PICK_COL[kind]); this.pRing.paint(ring, "#ffffff", PICK_COL[kind]);
    this.picks.push({ on: true, kind, s, w, h, idx, ring, x: P.x, y: P.y, z: P.z, pull: 0 });
  }
  /** coin lines: straight runs, slaloms, diagonals, through every loop and arcing over every jump */
  private layCoins(R: () => number) {
    const tr = this.g.tr, half = tr.half, list: Coin[] = [], k = this.g.heat;
    const put = (s: number, w: number, h: number) => { if (s < tr.startS + 30 || s > tr.finishS - 10) return; list.push({ on: true, s, w, h, idx: -1, x: 0, y: 0, z: 0, pull: 0 }); };
    for (const sg of tr.segs) {
      if (sg.kind === "loop") for (let s = sg.s0 + 4; s < sg.s1 - 2; s += 5) put(s, 0, 1.1);
      if (sg.kind === "jump") {
        let lip = sg.s0; while (lip < sg.s1 && tr.flags[lip] & F_SURF) lip++;
        let land = lip; while (land < sg.s1 && !(tr.flags[land] & F_SURF)) land++;
        const L = land - lip + 40;
        for (let j = 0; j <= 10; j++) { const t = j / 10; put(lip - 6 + L * t, 0, 2 + Math.sin(Math.PI * t) * (3 + (land - lip) * 0.08)); }
      }
      if (sg.kind === "wallride") for (let s = sg.s0 + 10; s < sg.s1 - 10; s += 6) put(s, 0, 1.1);
    }
    for (let n = 0; n < k.coinLines; n++) {
      const s0 = Math.round(tr.startS + 120 + R() * (tr.finishS - tr.startS - 240)), cnt = 9 + Math.floor(R() * 7), pat = Math.floor(R() * 4), w0 = (R() * 2 - 1) * (half - 3);
      let ok = true; for (let j = 0; j < cnt * 6; j++) if (!(tr.flags[s0 + j] & F_SURF)) { ok = false; break; }
      if (!ok) continue;
      for (let j = 0; j < cnt; j++) {
        const t = j / (cnt - 1);
        const w = pat === 0 ? w0 : pat === 1 ? Math.sin(t * Math.PI * 2) * (half - 3) : pat === 2 ? lerp(-(half - 3), half - 3, t) * (w0 > 0 ? 1 : -1) : w0 + Math.sin(t * Math.PI) * 2.5;
        put(s0 + j * 6, w, 1.1);
      }
    }
    list.sort((a, b) => a.s - b.s);
    const cap = this.pCoin.cap;
    for (const c of list.slice(0, cap)) { c.idx = this.pCoin.take(); this.pCoin.paint(c.idx, "#ffc61a", "#ffe46a"); const P = pointAt(tr, c.s, c.w, c.h, this.F); c.x = P.x; c.y = P.y; c.z = P.z; this.coinMatrix(c, 0); this.coins.push(c); }
  }
  private coinMatrix(c: Coin, a: number) {
    const F = frameAt(this.g.tr, c.s, this.F2), ca = Math.cos(a), sa = Math.sin(a);
    tV3.set(F.tx * ca + F.bx * sa, F.ty * ca + F.by * sa, F.tz * ca + F.bz * sa); tV2.set(F.nx, F.ny, F.nz); tV.crossVectors(tV2, tV3);
    tM.makeBasis(tV, tV2, tV3); tM.setPosition(c.x, c.y, c.z); this.pCoin.placeM(c.idx, tM);
  }
  /** a pool copy sitting on the road at (s, w), turned by `yaw` about the road's up, scaled */
  private orient(p: Pool, i: number, s: number, w: number, h: number, yaw: number, sx = 1, sy = 1, sz = 1) {
    const F = pointAt(this.g.tr, s, w, h, this.F), c = Math.cos(yaw), sn = Math.sin(yaw);
    tV3.set(F.tx * c + F.bx * sn, F.ty * c + F.by * sn, F.tz * c + F.bz * sn); tV2.set(F.nx, F.ny, F.nz); tV.crossVectors(tV2, tV3);
    tM.makeBasis(tV.multiplyScalar(sx), tV2.multiplyScalar(sy), tV3.multiplyScalar(sz)); tM.setPosition(F.x, F.y, F.z); p.placeM(i, tM);
  }
  lap() { const b = this.boss; if (b.on) { b.s = this.g.cs.s + 90; } for (const r of this.rivals) r.s = Math.max(r.s, this.g.cs.s - 20); }

  // ---------------------------------------------------------------- the frame
  update(dt: number) {
    const g = this.g, live = g.mode === "play" || g.mode === "attract";
    const sdt = g.powers.slowmo > 0 ? dt * 0.55 : dt;
    this.danger = false;
    this.rivalsStep(dt, sdt);
    if (live) { this.dronesStep(sdt); this.turretsStep(sdt); }
    this.hazards(dt);
    this.pickups(dt);
    if (live || g.mode === "intro") this.bossStep(sdt);
    if (live && g.mode === "play") this.gun(dt);
    this.shotsStep(dt); this.eshotsStep(sdt); this.fencesStep(sdt); this.beamsStep(dt); this.roadStep(dt); this.lobsStep(dt);
    // drift the animated bits
    this.placeT += dt;
    for (const p of [this.pDrone, this.pTower, this.pHead, this.pMine, this.pPost, this.pGateBeam, this.pBlock, this.pCrate, this.pCoin, this.pRing, this.pWarn, this.pMissile, this.pBar]) p.commit();
    for (const p of this.pPick.values()) p.commit(); for (const p of this.pRoad.values()) p.commit(); for (const p of this.pBoss.values()) p.commit();
  }

  // ---------------------------------------------------------------- rivals
  private rivalsStep(dt: number, sdt: number) {
    const g = this.g, c = g.cs, tr = g.tr, half = tr.half, racing = g.mode === "play" || g.mode === "finish";
    for (const r of this.rivals) {
      if (!r.on) continue;
      if (r.out) { r.outT += dt; r.v = Math.max(0, r.v - 30 * dt); if (r.outT > 2.5) { r.on = false; this.freeRival(r); continue; } }
      else if (racing) {
        if (r.wreck > 0) { r.wreck -= dt; r.v = Math.max(8, r.v - 40 * dt); r.spin += dt * 9; if (r.wreck <= 0) { r.hp = r.max; r.spin = 0; } }
        else {
          // their pace: the reference line, their skill, and a little rubber band to keep the pack close
          const ref = tr.vRef[clamp(Math.round(r.s), 0, tr.n - 1)];
          const d = r.s - c.s, band = r.done ? 0.4 : d > 80 ? 0.9 : d > 40 ? 0.96 : d < -120 ? 1.12 : d < -50 ? 1.06 : 1;
          const want = Math.max(10, ref * r.skill * band * (r.frost > 0 ? 0.7 : 1));
          r.v += clamp(want - r.v, -26 * sdt, 13 * sdt);
          if (r.frost > 0) r.frost -= sdt;
        }
        if (!r.done && r.s >= tr.finishS) { r.done = true; r.doneT = g.time; }
        // lanes: keep off each other's bumpers
        let lane = r.lane;
        for (const o of this.rivals) if (o !== r && o.on && !o.out && o.s > r.s && o.s - r.s < 12 && Math.abs(o.w - r.w) < 2.4) lane = o.w > 0 ? o.w - 3.2 : o.w + 3.2;
        if (c.s > r.s && c.s - r.s < 12 && Math.abs(c.w - r.w) < 2.4 && !c.air) lane = c.w > 0 ? c.w - 3.2 : c.w + 3.2;
        lane = clamp(lane, -half + 2, half - 2);
        const prevW = r.w; r.w += clamp(lane - r.w, -4 * sdt, 4 * sdt); r.steer = lerp(r.steer, clamp((r.w - prevW) / Math.max(1e-3, sdt) * 0.25, -1, 1), 0.2);
        if (Math.abs(r.lane - lane) < 0.1 && this.R() < sdt * 0.15) r.lane = clamp((this.R() * 2 - 1) * (half - 3), -half + 2, half - 2);
      }
      r.s = Math.min(tr.n - 6, r.s + r.v * (racing ? sdt : 0));
      if (r.s > tr.n - 8) r.v = 0;
      r.wheel += r.v * sdt / 0.4;
      if (r.bumpT > 0) r.bumpT -= dt; if (r.flash > 0) r.flash = Math.max(0, r.flash - dt * 3);
      // bumping into you
      if (!r.out && !c.air && g.powers.ghost <= 0 && g.mode === "play") {
        const ds = r.s - c.s, dw = r.w - c.w;
        if (Math.abs(ds) < 4.3 && Math.abs(dw) < 2 * HW + 0.15) {
          const over = 2 * HW + 0.15 - Math.abs(dw), sg = dw >= 0 ? 1 : -1;
          c.vw -= sg * (over * 9 + 1.5); r.w += sg * over * 0.6;
          if (ds > 0 && c.v > r.v) { const dv = c.v - r.v; c.v -= dv * 0.45; r.v += dv * 0.35; } else if (ds < 0 && r.v > c.v) { const dv = r.v - c.v; c.v += dv * 0.3; r.v -= dv * 0.4; }
          if (r.bumpT <= 0) { r.bumpT = 0.6; g.snd("bump", r.x, r.y, r.z); g.damage(3, false); this.hurtRival(r, 6, false); g.sparkBurst((r.x + g.cp.x) / 2, (r.y + g.cp.y) / 2 + 0.5, (r.z + g.cp.z) / 2, 0xffd88a, 8); }
        }
      }
      // pose
      const F = frameAt(tr, r.s, this.F), sp = r.spin, cs2 = Math.cos(sp + r.steer * 0.08), sn = Math.sin(sp + r.steer * 0.08);
      r.x = F.x + F.bx * r.w; r.y = F.y + F.by * r.w; r.z = F.z + F.bz * r.w;
      tV3.set(F.tx * cs2 + F.bx * sn, F.ty * cs2 + F.by * sn, F.tz * cs2 + F.bz * sn); tV2.set(F.nx, F.ny, F.nz); tV.crossVectors(tV2, tV3);
      tM.makeBasis(tV, tV2, tV3); tM.setPosition(r.x, r.y, r.z);
      const pool = g.carPool(r.style); pool.placeM(r.idx, tM); pool.effects(r.idx, r.flash, 1);
      g.drawWheels(g.carModelOf(r.style), tM, r.wheels, r.steer, r.wheel);
      if (r.wreck > 0 && Math.random() < 0.4) g.smoke.spawn(r.x, r.y + 1, r.z, 0, 2, 0, 1, 1, 3, 0x2a2a30, 0.6, -0.5, 1);
    }
    // places
    for (const r of this.rivals) if (r.on && !r.out) { let p = 1; const me = r.done ? 1e6 - r.doneT : r.s; if (c.s > me) p++; for (const o of this.rivals) if (o !== r && o.on && !o.out && (o.done ? 1e6 - o.doneT : o.s) > me) p++; r.place = p; }
  }
  rank() { const c = this.g.cs; let p = 1; for (const r of this.rivals) if (r.on && !r.out && (r.done || r.s > c.s)) p++; return p; }
  field() { let n = 1; for (const r of this.rivals) if (r.on && !r.out) n++; return n; }
  /** elimination: the last car at a checkpoint goes out */
  eliminate(): "you" | null {
    const c = this.g.cs, act = this.rivals.filter((r) => r.on && !r.out);
    if (!act.length) return null;
    let last = act[0]; for (const r of act) if (r.s < last.s) last = r;
    if (c.s < last.s) return "you";
    last.out = true; last.outT = 0; this.g.burst(last.x, last.y + 1, last.z, 0xb06aff, 14); this.g.snd("eliminated", last.x, last.y, last.z);
    this.g.ev({ k: "elim", who: last.name, you: false });
    return null;
  }
  private hurtRival(r: Rival, dmg: number, shot: boolean) {
    if (r.out || r.wreck > 0) return;
    r.hp -= dmg; r.flash = 1;
    if (r.hp <= 0) {
      r.wreck = 2.4; r.v *= 0.45; this.g.burst(r.x, r.y + 0.8, r.z, 0xff7a2a, 22); this.g.snd("boom", r.x, r.y, r.z);
      if (shot || dmg > 30) this.takedown("TAKEDOWN!", r.x, r.y, r.z, 60);
      this.g.takedownCam(r.x, r.y, r.z);
    }
  }
  private takedown(text: string, x: number, y: number, z: number, coins: number) {
    const g = this.g; if (g.mode !== "play") return;
    g.combo++; g.comboT = 4;
    const n = coins * Math.min(5, g.combo) * (g.powers.double > 0 ? 2 : 1);
    g.addCoins(n); g.addNitro(0.1);
    const t = g.combo >= 3 ? `${text} x${g.combo}` : g.combo === 2 ? `DOUBLE ${text}` : text;
    g.ev({ k: "takedown", text: t, combo: g.combo }); g.popAt(x, y + 2.5, z, `+${n}`, "#ffd23a", true);
    if (g.combo >= 2) sfx2(g, "combo");
  }

  // ---------------------------------------------------------------- drones and turrets
  private dronesStep(dt: number) {
    const g = this.g, c = g.cs, tr = g.tr, half = tr.half;
    this.dronesActive = 0; for (const d of this.drones) if (d.st === 1) this.dronesActive++;
    for (const d of this.drones) {
      if (!d.on) continue;
      if (d.st === 0) {
        if (c.s > d.s0 - 230 && c.s < d.s0 && this.dronesActive < 3 + Math.floor(this.diff * 2)) {
          d.st = 1; d.t = 0; d.ds = 70 + this.R() * 30; d.w = (this.R() * 2 - 1) * (half - 2); d.h = 14; d.idx = this.pDrone.take(); this.pDrone.paint(d.idx, "#2a2e3a", "#ff4d6d"); this.dronesActive++; g.snd("drone", c.x, c.y, c.z);
        } else continue;
      }
      d.t += dt;
      if (d.st === 1) {
        // hold a spot ahead of the car and weave
        const want = 34 + Math.sin(d.t * 0.7 + d.s0) * 10;
        d.ds += clamp(want - d.ds, -14 * dt, 14 * dt);
        d.w += clamp(Math.sin(d.t * 0.9 + d.s0) * (half - 3) - d.w, -5 * dt, 5 * dt);
        d.h = lerp(d.h, 6.5 + Math.sin(d.t * 1.3) * 1.5, 1 - Math.exp(-dt * 2));
        d.cd -= dt;
        if (d.cd <= 0 && d.ds < 60) { d.cd = 2.4 - this.diff * 0.9 + this.R() * 0.6; this.bolt(d.x, d.y - 0.4, d.z, 7, 0xff4d6d); g.snd("zap_enemy", d.x, d.y, d.z, 0.7); }
        if (d.t > 22) { d.st = 2; d.t = 0; }
      } else if (d.st === 2) { d.h += dt * 14; d.ds += dt * 30; if (d.t > 2) { d.on = false; this.pDrone.put(d.idx); continue; } }
      else if (d.st === 3) { d.vy -= 20 * dt; d.h += d.vy * dt; if (Math.random() < 0.5) g.smoke.spawn(d.x, d.y, d.z, 0, 1, 0, 0.8, 0.8, 2.4, 0x2a2a30, 0.6); if (d.t > 1.4) { g.burst(d.x, d.y, d.z, 0xff8a3a, 10); d.on = false; this.pDrone.put(d.idx); continue; } }
      const s = clamp((d.st === 3 ? d.s0 : c.s + d.ds), 0, tr.n - 2); if (d.st !== 3) d.s0 = s;
      const P = pointAt(tr, s, d.w, d.h, this.F); d.x = P.x; d.y = P.y; d.z = P.z;
      const yaw = Math.atan2(c.x - d.x, c.z - d.z);
      this.pDrone.place(d.idx, d.x, d.y, d.z, yaw, Math.sin(d.t * 2) * 0.1, Math.sin(d.t * 1.6) * 0.15);
      if (d.flash > 0) d.flash = Math.max(0, d.flash - dt * 4); this.pDrone.effects(d.idx, d.flash, 1.5);
    }
  }
  private turretsStep(dt: number) {
    const g = this.g, c = g.cs;
    for (const t of this.turrets) {
      if (!t.on) continue;
      const d = t.s - c.s;
      if (t.off > 0) t.off -= dt;
      const aimYaw = Math.atan2(c.x - t.x, c.z - t.z);
      let dy = aimYaw - t.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      t.yaw += clamp(dy, -3 * dt, 3 * dt);
      this.pHead.place(t.head, t.x, t.y, t.z, t.yaw);
      if (t.flash > 0) t.flash = Math.max(0, t.flash - dt * 4); this.pHead.effects(t.head, t.flash, t.off > 0 ? 0.1 : 1.5);
      if (d < 150 && d > -25 && t.off <= 0) {
        t.cd -= dt;
        if (t.cd <= 0) { t.cd = 2.0 - this.diff * 0.7 + this.R() * 0.4; this.bolt(t.x + Math.sin(t.yaw) * 1.6, t.y + 0.2, t.z + Math.cos(t.yaw) * 1.6, 10, 0xffb02a); g.snd("turret", t.x, t.y, t.z); }
      }
    }
  }
  /** an enemy bolt aimed where the car is going to be */
  private bolt(x: number, y: number, z: number, dmg: number, col: number) {
    const e = this.eshots.find((q) => !q.on); if (!e) return;
    const c = this.g.cs, sp = 70, d = Math.hypot(c.x - x, c.y - y, c.z - z), tof = d / sp;
    const tx = c.x + c.vx * tof * 0.85 + (this.R() - 0.5) * 2.5, ty = c.y + 0.7 + c.vy * tof * 0.85, tz = c.z + c.vz * tof * 0.85 + (this.R() - 0.5) * 2.5;
    const l = Math.hypot(tx - x, ty - y, tz - z) || 1;
    Object.assign(e, { on: true, kind: 0, x, y, z, vx: ((tx - x) / l) * sp, vy: ((ty - y) / l) * sp, vz: ((tz - z) / l) * sp, t: 0, life: 2.4, dmg: dmg * this.dmgK(), ring: col, r: 1.7, idx: -1 });
  }

  // ---------------------------------------------------------------- hazards on the road
  private hazards(dt: number) {
    const g = this.g, c = g.cs, tr = g.tr, ghost = g.powers.ghost > 0, play = g.mode === "play";
    for (const m of this.mines) {
      if (!m.on) continue;
      if (Math.abs(m.s - c.s) < 200) this.pMine.effects(m.idx, 0, Math.sin(this.placeT * 8 + m.s) > 0 ? 2.2 : 0.4);
      if (play && !c.air && !ghost && Math.abs(m.s - c.s) < 1.8 && Math.abs(m.w - c.w) < HW + 0.9) { this.blowMine(m); g.damage(22 * this.dmgK(), false); c.v *= 0.7; c.vw += (c.w > m.w ? 1 : -1) * 5; }
      for (const r of this.rivals) if (r.on && !r.out && Math.abs(m.s - r.s) < 1.8 && Math.abs(m.w - r.w) < HW + 0.9) { this.blowMine(m); this.hurtRival(r, 50, false); r.wreck = Math.max(r.wreck, 1.2); }
    }
    for (const gt of this.gates) {
      if (!gt.on) continue;
      const d = gt.s - c.s;
      gt.ph += dt * 0.42;
      const on = gt.ph % 1 < 0.6 && gt.hp[0] > 0 && gt.hp[1] > 0;
      gt.open = lerp(gt.open, on ? 1 : 0, 1 - Math.exp(-dt * 10));
      if (Math.abs(d) < 250) { this.orient(this.pGateBeam, gt.beam, gt.s, 0, 0, 0, gt.open > 0.05 ? tr.width + 1 : 0.001, gt.open, 1); this.pGateBeam.effects(gt.beam, 0, 1.5 + Math.sin(this.placeT * 20) * 0.3); }
      if (on && Math.abs(d) < 120 && d > 0) this.danger = true;
      if (play && on && !ghost && Math.abs(d) < 1.2 && (!c.air || c.y < pointAt(tr, gt.s, c.w, 0, this.F).y + 3.4)) { if (gt.open > 0.5) { g.damage(15 * this.dmgK(), false); c.v *= 0.82; g.snd("laser_gate", c.x, c.y, c.z); gt.ph = 0.65; g.sparkBurst(c.x, c.y + 1, c.z, 0xff3a5a, 12); } }
    }
    for (const b of this.blocks) {
      if (!b.on) continue;
      const d = b.s - c.s; if (d > 260 || d < -40) continue;
      b.ph += dt * 0.5;
      const p = b.ph % 1, want = p < 0.55 ? 1 : 0;
      const was = b.up; b.up = lerp(b.up, want, 1 - Math.exp(-dt * 9));
      if (was < 0.5 && b.up >= 0.5 && Math.abs(d) < 90) g.snd("block", c.x, c.y, c.z, 0.6);
      this.orient(this.pBlock, b.idx, b.s, b.w, (b.up - 1) * 1.7, 0);
      if (b.up > 0.6 && d > 0 && d < 100 && Math.abs(b.w - c.w) < 3) this.danger = true;
      if (play && b.up > 0.5 && !ghost && !c.air && Math.abs(d) < 1.4 && Math.abs(b.w - c.w) < 1.5 + HW) { g.damage(18 * this.dmgK(), false); c.v *= 0.42; c.s = b.s - 1.6; c.vw += (c.w > b.w ? 1 : -1) * 6; g.snd("crash", c.x, c.y, c.z); g.sparkBurst(c.x, c.y + 0.8, c.z, 0xffd88a, 16); g.shake = 0.8; }
    }
    for (const cr of this.crates) {
      if (!cr.on) continue;
      if (play && Math.abs(cr.s - c.s) < 2 && Math.abs(cr.w - c.w) < 1 + HW && (!c.air || Math.abs(c.y - cr.y) < 2.5)) this.breakCrate(cr);
    }
  }
  private blowMine(m: Mine) { m.on = false; this.pMine.put(m.idx); this.g.burst(m.x, m.y + 0.6, m.z, 0xff8a3a, 18); this.g.snd("mine", m.x, m.y, m.z); this.g.shake = Math.max(this.g.shake, 0.6); }
  private breakCrate(cr: Crate) {
    const g = this.g; cr.on = false; this.pCrate.put(cr.idx);
    g.snd("crate", cr.x, cr.y, cr.z); for (let i = 0; i < 12; i++) g.chips.spawn(cr.x, cr.y + 0.9, cr.z, (Math.random() - 0.5) * 10 + g.cs.vx * 0.4, 3 + Math.random() * 6, (Math.random() - 0.5) * 10 + g.cs.vz * 0.4, 1.4, 0.4, 0.4, 0xc8843a, 1, 16, 0.3);
    const r = this.R(), luck = g.up("luck");
    if (r < 0.4) { const n = (30 + Math.floor(this.R() * 40)) * (1 + luck * 0.08); this.coinsGot(Math.round(n), cr.x, cr.y, cr.z); }
    else if (r < 0.58) { g.addNitro(0.35); g.ev({ k: "pickup", what: "Nitro", color: "#2a7bff" }); sfx2(g, "power"); }
    else if (r < 0.66 + luck * 0.01) this.collect("heart");
    else if (r < 0.76) this.collect("repair");
    else this.collect((["shield", "magnet", "slowmo", "ghost", "double", "overdrive"] as const)[Math.floor(this.R() * 6)]);
  }
  private coinsGot(n: number, x: number, y: number, z: number) { const g = this.g; const v = n * (g.powers.double > 0 ? 2 : 1); g.addCoins(v); g.popAt(x, y + 2, z, `+${v}`, "#ffd23a"); sfx2(g, "coin"); }
  private collect(kind: PickKind) {
    const g = this.g, c = g.cs;
    switch (kind) {
      case "heart": if (g.lives < 6) { g.lives++; g.opts.onLives(g.lives); } else g.addCoins(150); g.ev({ k: "heart", lives: g.lives }); sfx2(g, "heart"); break;
      case "nitro": g.addNitro(0.45); g.ev({ k: "pickup", what: "Nitro", color: "#2a7bff" }); sfx2(g, "power"); break;
      case "repair": c.hp = Math.min(c.max, c.hp + c.max * 0.5); g.ev({ k: "pickup", what: "Repair", color: "#3aff8a" }); sfx2(g, "repair"); break;
      case "coin": case "ammo": break;
      default: g.power(kind as PowerId);
    }
  }

  // ---------------------------------------------------------------- coins and pickups
  private pickups(dt: number) {
    const g = this.g, c = g.cs, play = g.mode === "play";
    const mag = (g.powers.magnet > 0 ? 16 : 3 + g.up("magnet") * 0.9), rr = 2.2;
    while (this.coinI < this.coins.length && this.coins[this.coinI].s < c.s - 30) this.coinI++;
    const a = this.placeT * 3;
    for (let i = Math.max(0, this.coinI - 4); i < this.coins.length; i++) {
      const k = this.coins[i]; if (k.s > c.s + 240) break;
      if (!k.on) continue;
      const dx = g.cp.x - k.x, dy = g.cp.y + 0.6 - k.y, dz = g.cp.z - k.z, d2 = dx * dx + dy * dy + dz * dz;
      if (play && (d2 < mag * mag || k.pull > 0)) {
        k.pull += dt; const kk = Math.min(1, dt * (8 + k.pull * 20)); k.x += dx * kk; k.y += dy * kk; k.z += dz * kk;
        tM.makeRotationY(a); tM.setPosition(k.x, k.y, k.z); this.pCoin.placeM(k.idx, tM);
      } else this.coinMatrix(k, a + k.s * 0.3);
      if (play && d2 < rr * rr) {
        k.on = false; this.pCoin.put(k.idx);
        const v = 5 * (g.powers.double > 0 ? 2 : 1); g.addCoins(v);
        sfx2(g, "coin"); g.glow.spawn(k.x, k.y, k.z, c.vx * 0.8, c.vy * 0.8 + 2, c.vz * 0.8, 0.3, 1.2, 0.2, 0xffd23a, 0.9);
      }
    }
    for (const p of this.picks) {
      if (!p.on) continue;
      const near = Math.abs(p.s - c.s) < 260;
      if (!near) continue;
      const pool = this.pPick.get(p.kind)!, bob = Math.sin(this.placeT * 2 + p.s) * 0.25;
      const dx = g.cp.x - p.x, dy = g.cp.y + 0.6 - p.y, dz = g.cp.z - p.z, d2 = dx * dx + dy * dy + dz * dz;
      if (play && d2 < (g.powers.magnet > 0 ? 12 : 4) ** 2) { const kk = Math.min(1, dt * 10); p.x += dx * kk; p.y += dy * kk; p.z += dz * kk; }
      pool.place(p.idx, p.x, p.y + bob, p.z, this.placeT * 2 + p.s, 0, 0, 1.2);
      this.pRing.place(p.ring, p.x, p.y + bob, p.z, this.placeT * 1.2, 0, 0, 1.7);
      this.pRing.effects(p.ring, 0, 1.6); pool.effects(p.idx, 0, 1.4);
      if (play && d2 < 2.8 * 2.8) { p.on = false; pool.put(p.idx); this.pRing.put(p.ring); this.collect(p.kind); g.glow.spawn(p.x, p.y, p.z, c.vx, c.vy, c.vz, 0.4, 2, 5, 0xffffff, 0.7); }
    }
  }
  /** where the autopilot should steer: the next coins or pickup ahead */
  lineW(s: number): number | null {
    for (let i = this.coinI; i < this.coins.length; i++) { const k = this.coins[i]; if (k.s > s + 70) break; if (k.on && k.s > s + 6 && k.h < 2) return k.w; }
    for (const p of this.picks) if (p.on && p.s > s + 6 && p.s < s + 70) return p.w;
    return null;
  }
  /** and away from what's in the way */
  dodgeW(s: number, target: number) {
    const half = this.g.tr.half;
    const block = (bs: number, bw: number, r: number) => { if (bs > s + 3 && bs < s + 55 && Math.abs(bw - target) < r) target = bw > 0 ? bw - r - 0.6 : bw + r + 0.6; };
    for (const m of this.mines) if (m.on) block(m.s, m.w, 2.6);
    for (const b of this.blocks) if (b.on) block(b.s, b.w, 3.4);
    for (const r of this.rivals) if (r.on && !r.out && r.v < this.g.cs.v) block(r.s, r.w, 2.8);
    for (const f of this.fences) if (f.on && f.s > s && f.s < s + 90) target = f.gap;
    return clamp(target, -half + 2, half - 2);
  }

  // ---------------------------------------------------------------- the roof gun
  private gun(dt: number) {
    const g = this.g, gn = g.gun, c = g.cs;
    this.aimCd -= dt;
    if (this.aimCd <= 0) { this.aimCd = 0.12; this.pickTarget(); }
    const has = this.tk >= 0 && this.targetPos(this.tk, this.ti, tV2);
    this.aim.on = has; if (has) { this.aim.x = tV2.x; this.aim.y = tV2.y; this.aim.z = tV2.z; }
    // turn the gun (in the car's own frame)
    let yaw = 0;
    if (has) { tV.copy(tV2).sub(g.cp); const lx = tV.dot(g.cl), lz = tV.dot(g.cf); yaw = Math.atan2(lx, lz); }
    this.gunYaw += clamp(yaw - this.gunYaw, -dt * 8, dt * 8);
    this.fireCd -= dt;
    const fire = has && (g.autoFire || this.wantFire);
    if (!fire || this.fireCd > 0) return;
    const od = g.powers.overdrive > 0, rate = gn.rate * (od ? 2 : 1);
    this.fireCd = 1 / rate;
    const dmg = gn.dmg * (1 + g.up("power") * 0.1) * (od ? 1.5 : 1);
    const ox = g.gunPos.x, oy = g.gunPos.y, oz = g.gunPos.z;
    g.snd(gn.sfx as "blaster", ox, oy, oz, 0.9);
    g.glow.spawn(ox, oy, oz, c.vx, c.vy, c.vz, 0.08, 1.2, 0.4, parseInt(gn.color.slice(1), 16), 1);
    if (gn.beam) {
      const col = gn.color;
      if (gn.id === "rail") {
        tV.copy(tV2).sub(g.gunPos).normalize();
        const ex = ox + tV.x * gn.range, ey = oy + tV.y * gn.range, ez = oz + tV.z * gn.range;
        this.beam(ox, oy, oz, ex, ey, ez, 0.35, col, 0.16);
        this.lineHits(ox, oy, oz, ex, ey, ez, dmg);
      } else {
        // the arc zapper leaps from target to target
        let px = ox, py = oy, pz = oz, k = this.tk, i = this.ti, d = dmg;
        const hit = new Set<number>();
        for (let n = 0; n <= gn.chain && k >= 0; n++) {
          if (!this.targetPos(k, i, tV3)) break;
          this.zig(px, py, pz, tV3.x, tV3.y, tV3.z, col);
          this.hit(k, i, d, tV3.x, tV3.y, tV3.z, 0); hit.add(k * 1000 + i);
          px = tV3.x; py = tV3.y; pz = tV3.z; d *= 0.8;
          const nx = this.nearestTarget(px, py, pz, 24, hit); if (!nx) break; k = nx[0]; i = nx[1];
        }
      }
      return;
    }
    for (let p = 0; p < gn.pellets; p++) {
      const s = this.shots.find((q) => !q.on); if (!s) break;
      tV.copy(tV2).sub(g.gunPos); const d = tV.length() || 1; tV.multiplyScalar(1 / d);
      const spread = gn.pellets > 2 ? 0.12 : gn.pellets === 2 ? 0.05 : 0.01;
      tV.x += (Math.random() - 0.5) * spread; tV.y += (Math.random() - 0.5) * spread * 0.5; tV.z += (Math.random() - 0.5) * spread; tV.normalize();
      const off = gn.id === "twin" ? (this.fireCd > 0 && Math.random() < 0.5 ? 0.15 : -0.15) : 0;
      Object.assign(s, { on: true, x: ox + g.cl.x * off, y: oy, z: oz + g.cl.z * off, vx: c.vx + tV.x * gn.speed, vy: c.vy + tV.y * gn.speed, vz: c.vz + tV.z * gn.speed, t: 0, dmg, splash: gn.splash, home: gn.home, slow: gn.slow, tk: this.tk, ti: this.ti, size: gn.size });
    }
  }
  /** target kinds: 0 drone, 1 turret, 2 rival, 3 boss, 4 gate post (i = gate*2+side), 5 crate, 6 mine */
  private targetPos(k: number, i: number, o: THREE.Vector3) {
    switch (k) {
      case 0: { const d = this.drones[i]; if (!d || !d.on || d.st !== 1) return false; o.set(d.x, d.y, d.z); return true; }
      case 1: { const t = this.turrets[i]; if (!t || !t.on) return false; o.set(t.x, t.y, t.z); return true; }
      case 2: { const r = this.rivals[i]; if (!r || !r.on || r.out || r.wreck > 0) return false; o.set(r.x, r.y + 0.8, r.z); return true; }
      case 3: { const b = this.boss; if (!b.on || b.dead > 0) return false; this.bossPos(o); return true; }
      case 4: { const gt = this.gates[i >> 1]; if (!gt || !gt.on || gt.hp[i & 1] <= 0) return false; o.set(gt.x[i & 1], gt.y[i & 1], gt.z[i & 1]); return true; }
      case 5: { const c = this.crates[i]; if (!c || !c.on) return false; o.set(c.x, c.y + 0.9, c.z); return true; }
      case 6: { const m = this.mines[i]; if (!m || !m.on) return false; o.set(m.x, m.y + 0.4, m.z); return true; }
    }
    return false;
  }
  private pickTarget() {
    const g = this.g, range = g.gun.range, kind = g.heat.kind, shootRivals = kind === "race" || kind === "elim" || kind === "gauntlet";
    let best = 1e9; this.tk = -1; this.ti = -1;
    const consider = (k: number, i: number, x: number, y: number, z: number, pri: number) => {
      const dx = x - g.gunPos.x, dy = y - g.gunPos.y, dz = z - g.gunPos.z, d = Math.hypot(dx, dy, dz);
      if (d > range || d < 2) return;
      const cos = (dx * g.cf.x + dy * g.cf.y + dz * g.cf.z) / d; if (cos < 0.45) return;
      const sc = d * pri - cos * 8; if (sc < best) { best = sc; this.tk = k; this.ti = i; }
    };
    this.drones.forEach((d, i) => { if (d.on && d.st === 1) consider(0, i, d.x, d.y, d.z, 0.7); });
    this.turrets.forEach((t, i) => { if (t.on) consider(1, i, t.x, t.y, t.z, 0.8); });
    if (this.boss.on && this.boss.dead <= 0) { this.bossPos(tV3); consider(3, 0, tV3.x, tV3.y, tV3.z, 0.6); }
    if (shootRivals) this.rivals.forEach((r, i) => { if (r.on && !r.out && r.wreck <= 0) consider(2, i, r.x, r.y + 0.8, r.z, 1.0); });
    this.gates.forEach((gt, i) => { if (gt.on) for (let k = 0; k < 2; k++) if (gt.hp[k] > 0) consider(4, i * 2 + k, gt.x[k], gt.y[k], gt.z[k], 1.1); });
    const c = g.cs;
    this.crates.forEach((cr, i) => { if (cr.on && cr.s > c.s && cr.s < c.s + 60) consider(5, i, cr.x, cr.y + 0.9, cr.z, 1.6); });
    this.mines.forEach((m, i) => { if (m.on && m.s > c.s + 8 && m.s < c.s + 55) consider(6, i, m.x, m.y + 0.4, m.z, 1.3); });
  }
  private nearestTarget(x: number, y: number, z: number, r: number, skip: Set<number>): [number, number] | null {
    let best = r * r, out: [number, number] | null = null;
    const look = (k: number, i: number) => { if (skip.has(k * 1000 + i) || !this.targetPos(k, i, tV)) return; const d = (tV.x - x) ** 2 + (tV.y - y) ** 2 + (tV.z - z) ** 2; if (d < best) { best = d; out = [k, i]; } };
    this.drones.forEach((_, i) => look(0, i)); this.turrets.forEach((_, i) => look(1, i)); this.rivals.forEach((_, i) => look(2, i)); look(3, 0);
    return out;
  }
  /** damage a target */
  private hit(k: number, i: number, dmg: number, x: number, y: number, z: number, slow: number) {
    const g = this.g;
    g.sparkBurst(x, y, z, 0xffe8a0, 4);
    switch (k) {
      case 0: { const d = this.drones[i]; d.hp -= dmg; d.flash = 1; if (slow) d.ds += 6; if (d.hp <= 0) { d.st = 3; d.t = 0; d.vy = 2; d.s0 = g.cs.s + d.ds; g.snd("boom", d.x, d.y, d.z); this.takedown("DRONE DOWN", d.x, d.y, d.z, 40); } else g.snd("hit_metal", x, y, z, 0.6); break; }
      case 1: { const t = this.turrets[i]; t.hp -= dmg; t.flash = 1; if (t.hp <= 0) { t.on = false; this.pHead.put(t.head); this.pTower.paint(t.tower, "#1a1c22", "#3a3a40"); g.burst(t.x, t.y, t.z, 0xff8a3a, 22); g.snd("boom", t.x, t.y, t.z); this.takedown("TURRET DOWN", t.x, t.y, t.z, 50); } else g.snd("hit_metal", x, y, z, 0.6); break; }
      case 2: { const r = this.rivals[i]; this.hurtRival(r, dmg, true); if (slow) r.frost = 2; g.snd("hit", x, y, z, 0.6); break; }
      case 3: this.hurtBoss(dmg, x, y, z); break;
      case 4: { const gt = this.gates[i >> 1]; gt.hp[i & 1] -= dmg; if (gt.hp[i & 1] <= 0) { this.pPost.paint(gt.posts[i & 1], "#1a1c22", "#3a3a40"); g.burst(gt.x[i & 1], gt.y[i & 1], gt.z[i & 1], 0xff3a5a, 14); g.snd("boom", x, y, z); this.takedown("GATE DOWN", x, y, z, 30); } break; }
      case 5: { const c = this.crates[i]; c.hp -= dmg; if (c.hp <= 0) this.breakCrate(c); break; }
      case 6: { const m = this.mines[i]; m.hp -= dmg; if (m.hp <= 0) this.blowMine(m); break; }
    }
  }
  private splash(x: number, y: number, z: number, r: number, dmg: number) {
    for (let k = 0; k <= 6; k++) {
      const n = k === 0 ? this.drones.length : k === 1 ? this.turrets.length : k === 2 ? this.rivals.length : k === 3 ? 1 : k === 4 ? this.gates.length * 2 : k === 5 ? this.crates.length : this.mines.length;
      for (let i = 0; i < n; i++) {
        if (k === 2 && !(this.g.heat.kind === "race" || this.g.heat.kind === "elim" || this.g.heat.kind === "gauntlet")) continue;
        if (!this.targetPos(k, i, tV)) continue;
        const d = Math.hypot(tV.x - x, tV.y - y, tV.z - z), rr = k === 3 ? r + 6 : r;
        if (d < rr) this.hit(k, i, dmg * (1 - (d / rr) * 0.5), tV.x, tV.y, tV.z, 0);
      }
    }
  }
  private lineHits(ax: number, ay: number, az: number, bx: number, by: number, bz: number, dmg: number) {
    const lx = bx - ax, ly = by - ay, lz = bz - az, L2 = lx * lx + ly * ly + lz * lz;
    for (let k = 0; k <= 6; k++) {
      const n = k === 0 ? this.drones.length : k === 1 ? this.turrets.length : k === 2 ? this.rivals.length : k === 3 ? 1 : k === 4 ? this.gates.length * 2 : k === 5 ? this.crates.length : this.mines.length;
      for (let i = 0; i < n; i++) {
        if (!this.targetPos(k, i, tV)) continue;
        const t = clamp(((tV.x - ax) * lx + (tV.y - ay) * ly + (tV.z - az) * lz) / L2, 0, 1);
        const d = Math.hypot(ax + lx * t - tV.x, ay + ly * t - tV.y, az + lz * t - tV.z);
        if (d < (k === 3 ? 6 : 1.8)) this.hit(k, i, dmg, tV.x, tV.y, tV.z, 0);
      }
    }
  }
  private shotsStep(dt: number) {
    const g = this.g, col = parseInt(g.gun.color.slice(1), 16);
    for (const s of this.shots) {
      if (!s.on) continue;
      s.t += dt;
      if (s.home > 0 && s.tk >= 0 && this.targetPos(s.tk, s.ti, tV)) {
        const sp = Math.hypot(s.vx, s.vy, s.vz); tV.x -= s.x; tV.y -= s.y; tV.z -= s.z; tV.normalize().multiplyScalar(sp);
        const k = Math.min(1, s.home * dt); s.vx += (tV.x - s.vx) * k; s.vy += (tV.y - s.vy) * k; s.vz += (tV.z - s.vz) * k;
      }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      g.glow.spawn(s.x, s.y, s.z, 0, 0, 0, dt * 1.5 + 0.002, s.size * 2.2, s.size * 2.2, col, 1);
      if (Math.random() < 0.5) g.sparks.spawn(s.x, s.y, s.z, s.vx * 0.05, s.vy * 0.05, s.vz * 0.05, 0.12, s.size, 0.05, col, 0.8, 0, 0, 3);
      // what did it hit
      let hitAny = false;
      for (let k = 0; k <= 6 && !hitAny; k++) {
        const n = k === 0 ? this.drones.length : k === 1 ? this.turrets.length : k === 2 ? this.rivals.length : k === 3 ? 1 : k === 4 ? this.gates.length * 2 : k === 5 ? this.crates.length : this.mines.length;
        if (k === 2 && !(g.heat.kind === "race" || g.heat.kind === "elim" || g.heat.kind === "gauntlet")) continue;
        for (let i = 0; i < n; i++) {
          if (!this.targetPos(k, i, tV)) continue;
          const r = k === 3 ? 6.5 : k === 1 ? 2.2 : 1.8 + s.size;
          if ((tV.x - s.x) ** 2 + (tV.y - s.y) ** 2 + (tV.z - s.z) ** 2 < r * r) {
            if (s.splash > 0) { this.splash(s.x, s.y, s.z, s.splash, s.dmg); g.burst(s.x, s.y, s.z, col, 6); g.snd("boom", s.x, s.y, s.z, 0.5); }
            else this.hit(k, i, s.dmg, s.x, s.y, s.z, s.slow);
            hitAny = true; break;
          }
        }
      }
      if (hitAny || s.t > 1.6) s.on = false;
    }
  }
  private beam(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, col: string, life: number) {
    const b = this.beams.find((q) => !q.on); if (!b) return;
    if (b.idx < 0) b.idx = this.pBar.take();
    Object.assign(b, { on: true, t: 0, life, w, ax, ay, az, bx, by, bz }); this.pBar.paint(b.idx, col, col);
  }
  private zig(ax: number, ay: number, az: number, bx: number, by: number, bz: number, col: string) {
    const mx = (ax + bx) / 2 + (Math.random() - 0.5) * 2, my = (ay + by) / 2 + (Math.random() - 0.5) * 2, mz = (az + bz) / 2 + (Math.random() - 0.5) * 2;
    this.beam(ax, ay, az, mx, my, mz, 0.18, col, 0.12); this.beam(mx, my, mz, bx, by, bz, 0.18, col, 0.12);
  }
  private beamsStep(dt: number) {
    for (const b of this.beams) {
      if (!b.on || b.idx < 0) continue;
      b.t += dt;
      if (b.t >= b.life) { b.on = false; this.pBar.place(b.idx, 0, -9999, 0, 0, 0, 0, 0.001); continue; }
      const k = 1 - b.t / b.life;
      this.bar(b.idx, b.ax, b.ay, b.az, b.bx, b.by, b.bz, b.w * k);
      this.pBar.effects(b.idx, 0, 2.5);
    }
  }
  /** a bar from a to b, w thick */
  private bar(idx: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number) {
    tV3.set(bx - ax, by - ay, bz - az); const L = tV3.length() || 1e-3; tV3.multiplyScalar(1 / L);
    tV2.set(0, 1, 0); if (Math.abs(tV3.y) > 0.95) tV2.set(1, 0, 0);
    tV.crossVectors(tV2, tV3).normalize(); tV2.crossVectors(tV3, tV);
    tM.makeBasis(tV.multiplyScalar(w), tV2.multiplyScalar(w), tV3.multiplyScalar(L)); tM.setPosition(ax, ay, az); this.pBar.placeM(idx, tM);
  }

  // ---------------------------------------------------------------- enemy shots and boss attacks
  private eshotsStep(dt: number) {
    const g = this.g, c = g.cs;
    for (const e of this.eshots) {
      if (!e.on) continue;
      e.t += dt;
      if (e.kind === 2 || e.kind === 3) {
        // missiles and orbs home in a little
        tV.set(c.x - e.x, c.y + 0.6 - e.y, c.z - e.z); const sp = Math.hypot(e.vx, e.vy, e.vz); tV.normalize().multiplyScalar(sp);
        const k = Math.min(1, dt * (e.kind === 2 ? 1.6 : 0.8)); e.vx += (tV.x - e.vx) * k; e.vy += (tV.y - e.vy) * k; e.vz += (tV.z - e.vz) * k;
      }
      if (e.kind === 1) e.vy -= 22 * dt;
      e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
      const col = e.kind === 0 ? e.ring : e.kind === 3 ? 0xb06aff : 0xff7a2a;
      if (e.kind === 0) { g.glow.spawn(e.x, e.y, e.z, 0, 0, 0, dt * 1.5 + 0.002, 1.1, 1.1, col, 1); g.sparks.spawn(e.x, e.y, e.z, -e.vx * 0.04, -e.vy * 0.04, -e.vz * 0.04, 0.1, 0.5, 0.05, col, 0.9, 0, 0, 4); }
      else if (e.kind === 3) { g.glow.spawn(e.x, e.y, e.z, 0, 0, 0, dt * 1.5 + 0.002, 2.6, 2.6, col, 1); if (Math.random() < 0.5) g.fire.spawn(e.x, e.y, e.z, 0, 0, 0, 0.3, 1.2, 0.2, col, 0.6); }
      else if (e.kind === 2) { if (e.idx >= 0) { tV.set(e.vx, e.vy, e.vz).normalize(); tQ.setFromUnitVectors(tV2.set(0, 0, 1), tV); tE.setFromQuaternion(tQ, "YXZ"); this.pMissile.place(e.idx, e.x, e.y, e.z, tE.y, tE.x, tE.z); } g.smoke.spawn(e.x, e.y, e.z, 0, 0.5, 0, 0.6, 0.4, 1.4, 0xd8d8e0, 0.5); }
      else { g.glow.spawn(e.x, e.y, e.z, 0, 0, 0, dt * 1.5 + 0.002, 1.6, 1.6, 0xff7a2a, 1); this.danger = true; if (e.ring >= 0) this.pWarn.effects(e.ring, 0.3 + Math.sin(e.t * 18) * 0.3, 2); }
      const d2 = (c.x - e.x) ** 2 + (c.y + 0.6 - e.y) ** 2 + (c.z - e.z) ** 2;
      if (e.kind === 1) {
        // a shell lands on its ring
        if (e.y <= e.ty) {
          g.burst(e.tx, e.ty + 0.5, e.tz, 0xff8a3a, 20); g.snd("boom", e.tx, e.ty, e.tz);
          if ((c.x - e.tx) ** 2 + (c.z - e.tz) ** 2 < (e.r + 1) ** 2 && Math.abs(c.y - e.ty) < 5) g.damage(e.dmg, true);
          for (const r of this.rivals) if (r.on && !r.out && (r.x - e.tx) ** 2 + (r.z - e.tz) ** 2 < e.r * e.r) this.hurtRival(r, 40, false);
          this.endE(e); continue;
        }
      } else if (d2 < e.r * e.r && g.mode === "play") {
        g.damage(e.dmg, true); g.burst(e.x, e.y, e.z, col, e.kind === 0 ? 6 : 14); g.snd(e.kind === 0 ? "hit" : "boom", e.x, e.y, e.z); this.endE(e); continue;
      }
      if (e.t > e.life) { if (e.kind === 2) g.burst(e.x, e.y, e.z, col, 8); this.endE(e); }
    }
  }
  private endE(e: EShot) { e.on = false; if (e.kind === 1 && e.ring >= 0) { this.pWarn.put(e.ring); e.ring = -1; } if (e.kind === 2 && e.idx >= 0) { this.pMissile.put(e.idx); e.idx = -1; } }
  /** a cannon shell lobbed onto the road ahead of the car, its landing marked by a ring */
  private shell(x: number, y: number, z: number, ahead: number, w: number, dmg: number) {
    const e = this.eshots.find((q) => !q.on); if (!e) return;
    const g = this.g, tr = g.tr, s = clamp(g.cs.s + ahead, 0, tr.n - 2), P = pointAt(tr, s, w, 0.1, this.F), T = 1.5, r = 4.5;
    const ring = this.pWarn.take();
    if (ring >= 0) { tM.makeBasis(tV.set(P.bx * r, P.by * r, P.bz * r), tV2.set(P.tx * r, P.ty * r, P.tz * r), tV3.set(P.nx, P.ny, P.nz)); tM.setPosition(P.x, P.y + 0.15, P.z); this.pWarn.placeM(ring, tM); this.pWarn.paint(ring, "#ff3a3a", "#ff3a3a"); }
    Object.assign(e, { on: true, kind: 1, x, y, z, vx: (P.x - x) / T, vy: (P.y - y) / T + 0.5 * 22 * T, vz: (P.z - z) / T, t: 0, life: T + 0.5, dmg: dmg * this.dmgK(), ring, tx: P.x, ty: P.y, tz: P.z, r, idx: -1 });
  }
  private missile(x: number, y: number, z: number, dmg: number) {
    const e = this.eshots.find((q) => !q.on); if (!e) return;
    const c = this.g.cs; tV.set(c.x - x, c.y - y + 4, c.z - z).normalize().multiplyScalar(46);
    Object.assign(e, { on: true, kind: 2, x, y, z, vx: tV.x + (this.R() - 0.5) * 14, vy: tV.y + 8, vz: tV.z + (this.R() - 0.5) * 14, t: 0, life: 4, dmg: dmg * this.dmgK(), ring: -1, r: 2.2, idx: this.pMissile.take() });
    if (e.idx >= 0) this.pMissile.paint(e.idx, "#e8ecf4", "#ff3a3a");
  }
  private orb(x: number, y: number, z: number, dmg: number) {
    const e = this.eshots.find((q) => !q.on); if (!e) return;
    const c = this.g.cs; tV.set(c.x - x, c.y - y, c.z - z).normalize().multiplyScalar(30);
    Object.assign(e, { on: true, kind: 3, x, y, z, vx: tV.x, vy: tV.y, vz: tV.z, t: 0, life: 4.5, dmg: dmg * this.dmgK(), ring: -1, r: 2.6, idx: -1 });
  }
  /** a laser fence across the road ahead with one gap to slip through */
  private fence(ahead: number) {
    const f = this.fences.find((q) => !q.on); if (!f) return;
    const tr = this.g.tr, half = tr.half;
    f.on = true; f.s = Math.min(tr.finishS - 10, this.g.cs.s + ahead); f.gw = 3.2; f.gap = (this.R() * 2 - 1) * (half - f.gw - 1); f.t = 0; f.hit = false;
    for (let k = 0; k < 4; k++) { if (f.bars[k] < 0) f.bars[k] = this.pBar.take(); this.pBar.paint(f.bars[k], "#ff2a6a", "#ff2a6a"); }
    this.g.snd("laser_big", this.g.cs.x, this.g.cs.y, this.g.cs.z, 0.7);
  }
  private fencesStep(dt: number) {
    const g = this.g, c = g.cs, tr = g.tr, half = tr.half;
    for (const f of this.fences) {
      if (!f.on) continue;
      f.t += dt;
      const grow = clamp(f.t / 0.6, 0, 1);
      const segs: [number, number][] = [[-half, f.gap - f.gw], [f.gap + f.gw, half]];
      for (let k = 0; k < 4; k++) {
        const [u0, u1] = segs[k >> 1], hgt = (k & 1) ? 1.9 : 0.8;
        const a = pointAt(tr, f.s, u0, hgt, this.F), ax = a.x, ay = a.y, az = a.z, b = pointAt(tr, f.s, u0 + (u1 - u0) * grow, hgt, this.F);
        this.bar(f.bars[k], ax, ay, az, b.x, b.y, b.z, 0.22); this.pBar.effects(f.bars[k], 0, 2.2 + Math.sin(f.t * 30) * 0.4);
      }
      const d = f.s - c.s;
      if (d > 0 && d < 100) this.danger = true;
      if (!f.hit && Math.abs(d) < 1.2 && g.mode === "play" && g.powers.ghost <= 0) {
        f.hit = true;
        if (Math.abs(c.w - f.gap) > f.gw - HW * 0.6) { g.damage(16 * this.dmgK(), true); c.v *= 0.8; g.sparkBurst(c.x, c.y + 1, c.z, 0xff2a6a, 14); g.snd("laser_gate", c.x, c.y, c.z); }
        else { g.popAt(c.x, c.y + 2.5, c.z, "THREADED!", "#2af0ff"); g.addNitro(0.06); }
      }
      if (d < -12 || f.t > 12) { f.on = false; for (let k = 0; k < 4; k++) this.pBar.place(f.bars[k], 0, -9999, 0, 0, 0, 0, 0.001); }
    }
  }

  // ---------------------------------------------------------------- the boss
  bossOn() { return this.boss.on && this.boss.dead <= 0; }
  bossAlive() { return this.g.heat.kind === "boss" && (!this.boss.spawned || this.boss.hp > 0); }
  bossHud() { const b = this.boss; return b.on && b.dead <= 0 ? { name: b.name, hp: clamp(b.hp / b.max, 0, 1) } : null; }
  bossPos(o: THREE.Vector3) { const b = this.boss, up = b.kind === "tank" ? 4 : b.kind === "gunship" ? 0 : 8; return o.set(b.x, b.y + up, b.z); }
  private bossStep(dt: number) {
    const g = this.g, b = this.boss, c = g.cs, tr = g.tr, half = tr.half;
    if (g.heat.kind !== "boss") return;
    if (!b.spawned) {
      if (g.mode !== "play" || c.s < tr.startS + 260) return;
      b.spawned = true; b.on = true;
      let pool = this.pBoss.get(b.kind); if (!pool) { pool = new Pool(bossModel(b.kind), g.vmat, 1, g.shadows); g.world.root.add(pool.mesh); this.pBoss.set(b.kind, pool); }
      b.pool = pool; b.idx = pool.take(); const th = g.plan.theme; pool.paint(b.idx, th.id === "neon" ? "#2a3048" : "#3a4058", th.kerbA);
      b.max = Math.round((1700 + Math.min(240, g.stage) * 70 + (g.plan.remix ? 3000 : 0)) * (1 - Math.min(4, g.retries) * 0.06)); b.hp = b.max;
      b.s = c.s + 80; b.w = 0; b.h = b.kind === "gunship" ? 34 : b.kind === "mech" ? 30 : 0; b.drop = b.kind === "tank" || b.kind === "walker" ? 1 : 0; b.phase = 0; b.t = 0; b.cd = [2.5, 4.5, 7]; b.dead = 0; b.flash = 0;
      g.ev({ k: "boss", name: b.name }); sfx2(g, "boss"); g.startBossCine(b.x, b.y, b.z); g.playMusic();
    }
    if (!b.on) return;
    b.t += dt;
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 4);
    if (b.dead > 0) {
      b.dead -= dt;
      if (Math.random() < 0.35) g.burst(b.x + (Math.random() - 0.5) * 10, b.y + Math.random() * 8, b.z + (Math.random() - 0.5) * 10, 0xff8a3a, 10);
      if (b.dead <= 0) { b.on = false; b.pool?.put(b.idx); g.burst(b.x, b.y + 4, b.z, 0xffd23a, 40); g.snd("boom_big", b.x, b.y, b.z); }
      else this.placeBoss(dt);
      return;
    }
    // ride ahead of the car, weaving across the road
    const gap = 44 + Math.sin(b.t * 0.45) * 12;
    const want = Math.min(tr.finishS - 30, c.s + gap);
    b.s += clamp(want - b.s, -60 * dt, 80 * dt);
    b.w = Math.sin(b.t * 0.5) * (half - (b.kind === "tank" ? 5 : 3));
    const hWant = b.kind === "gunship" ? 12 + Math.sin(b.t * 0.8) * 2 : b.kind === "mech" ? 5 + Math.sin(b.t) * 1.2 : 0;
    b.h = lerp(b.h, hWant, 1 - Math.exp(-dt * 1.5));
    if (b.drop > 0) b.drop = Math.max(0, b.drop - dt * 0.8);
    const ph = b.hp < b.max * 0.33 ? 2 : b.hp < b.max * 0.66 ? 1 : 0;
    if (ph > b.phase) { b.phase = ph; g.ev({ k: "warn", text: ph === 2 ? `${b.name} is furious!` : `${b.name} powers up!` }); sfx2(g, "alarm"); }
    this.placeBoss(dt);
    if (g.mode !== "play" || g.cine) return;
    // attacks
    for (let k = 0; k < 3; k++) b.cd[k] -= dt;
    const fx = b.x, fy = b.y + (b.kind === "tank" ? 6 : b.kind === "gunship" ? -1 : 8), fz = b.z, ph1 = b.phase;
    switch (b.kind) {
      case "tank":
        if (b.cd[0] <= 0) { b.cd[0] = 2.4 - ph1 * 0.5; for (let n = 0; n < 1 + ph1; n++) this.shell(fx, fy, fz, 26 + n * 14 + this.R() * 10, c.w + (this.R() - 0.5) * 6, 18); g.snd("cannon", fx, fy, fz); g.shake = Math.max(g.shake, 0.3); }
        if (b.cd[1] <= 0) { b.cd[1] = 3.2 - ph1 * 0.6; this.dropMine(b.s - 6, b.w); }
        if (ph1 >= 1 && b.cd[2] <= 0) { b.cd[2] = 1.3; this.bolt(fx, fy, fz, 9, 0xffb02a); g.snd("turret", fx, fy, fz); }
        break;
      case "gunship":
        if (b.cd[0] <= 0) { b.cd[0] = 3.4 - ph1 * 0.7; for (let n = 0; n < 2 + ph1; n++) this.missile(fx + (n - 1) * 3, fy, fz, 14); g.snd("missile", fx, fy, fz); }
        if (b.cd[1] <= 0) { b.cd[1] = 0.9 - ph1 * 0.15; this.bolt(fx, fy - 1, fz, 8, 0xff4d6d); g.snd("zap_enemy", fx, fy, fz, 0.6); }
        if (ph1 >= 1 && b.cd[2] <= 0) { b.cd[2] = 5.5 - ph1; this.fence(70 + this.R() * 20); }
        break;
      case "walker":
        if (b.cd[0] <= 0) { b.cd[0] = 4.6 - ph1 * 0.9; this.fence(60 + this.R() * 25); g.snd("stomp", fx, fy, fz); g.shake = Math.max(g.shake, 0.5); }
        if (b.cd[1] <= 0) { b.cd[1] = 1.4 - ph1 * 0.25; this.bolt(fx, fy, fz, 9, 0x7cff4f); g.snd("zap_enemy", fx, fy, fz, 0.6); }
        if (ph1 >= 1 && b.cd[2] <= 0) { b.cd[2] = 3.6; this.shell(fx, fy, fz, 30 + this.R() * 12, (this.R() - 0.5) * half * 1.4, 18); }
        break;
      case "mech":
        if (b.cd[0] <= 0) { b.cd[0] = 2.8 - ph1 * 0.5; for (let n = 0; n < 1 + ph1; n++) this.orb(fx + (n - 0.5) * 4, fy, fz, 18); g.snd("laser_big", fx, fy, fz, 0.6); }
        if (b.cd[1] <= 0) { b.cd[1] = 5 - ph1 * 0.8; this.fence(65 + this.R() * 20); }
        if (b.cd[2] <= 0) { b.cd[2] = 1.1; this.bolt(fx, fy, fz, 8, 0x2af0ff); g.snd("zap_enemy", fx, fy, fz, 0.6); }
        break;
    }
  }
  private placeBoss(dt: number) {
    const b = this.boss, g = this.g, tr = g.tr; if (!b.pool) return;
    const F = frameAt(tr, b.s, this.F), lift = b.drop * 40;
    b.x = F.x + F.bx * b.w + F.nx * (b.h + lift); b.y = F.y + F.by * b.w + F.ny * (b.h + lift); b.z = F.z + F.bz * b.w + F.nz * (b.h + lift);
    const back = b.kind !== "tank";
    const sn = back ? -1 : 1, tilt = b.kind === "gunship" ? Math.sin(b.t * 0.9) * 0.12 : 0, bob = b.kind === "walker" ? Math.abs(Math.sin(b.t * 3)) * 0.8 : 0;
    tV3.set(F.tx * sn, F.ty * sn, F.tz * sn); tV2.set(F.nx, F.ny, F.nz); tV.crossVectors(tV2, tV3);
    tV2.addScaledVector(tV, tilt).normalize(); tV.crossVectors(tV2, tV3).normalize();
    tM.makeBasis(tV, tV2, tV3); tM.setPosition(b.x, b.y + bob, b.z); b.pool.placeM(b.idx, tM);
    b.pool.effects(b.idx, b.flash * 0.7, 1.5 + (b.phase * 0.5));
    if (b.kind === "gunship" && Math.random() < 0.3) g.smoke.spawn(b.x, b.y - 2, b.z, 0, -3, 0, 0.6, 1, 3, 0xe8e8ec, 0.25);
    if (b.kind === "walker" && Math.floor(b.t * 3 / Math.PI) !== Math.floor((b.t - dt) * 3 / Math.PI)) g.dust(b.x, F.y, b.z, 4);
  }
  private dropMine(s: number, w: number) {
    const tr = this.g.tr; if (!(tr.flags[clamp(Math.round(s), 0, tr.n - 1)] & F_SURF)) return;
    const idx = this.pMine.take(); if (idx < 0) return;
    const P = pointAt(tr, s, w, 0, this.F); this.orient(this.pMine, idx, s, w, 0, 0); this.pMine.paint(idx, "#2a2c34", "#ff3a3a");
    this.mines.push({ on: true, s, w, idx, x: P.x, y: P.y, z: P.z, hp: 10 });
  }
  private hurtBoss(dmg: number, x: number, y: number, z: number) {
    const b = this.boss, g = this.g; if (!b.on || b.dead > 0) return;
    b.hp -= dmg; b.flash = 1;
    if (Math.random() < 0.3) g.popAt(x, y + 1, z, `${Math.round(dmg)}`, "#ffe8a0");
    if (Math.random() < 0.25) g.snd("boss_hit", x, y, z, 0.7);
    if (b.hp <= 0) {
      b.hp = 0; b.dead = 2.4;
      const coins = 1200 + Math.min(240, g.stage) * 20; g.addCoins(coins);
      g.ev({ k: "bossDown", name: b.name }); sfx2(g, "boss_down"); g.startBossDownCine(b.x, b.y, b.z); g.music.setHeat(1);
      g.popAt(b.x, b.y + 8, b.z, `+${coins}`, "#ffd23a", true);
      for (const e of this.eshots) if (e.on) this.endE(e);
      for (const f of this.fences) if (f.on) { f.on = false; for (let k = 0; k < 4; k++) this.pBar.place(f.bars[k], 0, -9999, 0, 0, 0, 0, 0.001); }
    }
  }

  // ---------------------------------------------------------------- your bombs
  dropBomb() {
    const g = this.g, c = g.cs; if (g.mode !== "play") return;
    const k = g.bombSel, n = g.bombN.get(k) ?? 0; if (n <= 0) { sfx2(g, "tap"); return; }
    g.bombN.set(k, n - 1);
    const bd = bombOf(k);
    switch (k) {
      case "spike": case "oil": {
        const r = this.road.find((q) => !q.on); if (!r) break;
        const s = c.s - 5, w = c.w, P = pointAt(g.tr, s, w, 0, this.F);
        r.on = true; r.kind = k; r.s = s; r.w = w; r.t = 0; r.x = P.x; r.y = P.y; r.z = P.z; r.idx = this.pRoad.get(k)!.take();
        this.orient(this.pRoad.get(k)!, r.idx, s, w, 0.02, 0, k === "oil" ? 1.6 : 1, 1, k === "oil" ? 1.6 : 1); this.pRoad.get(k)!.paint(r.idx, bd.color, bd.color);
        g.snd(k, c.x, c.y, c.z);
        break;
      }
      case "emp": {
        g.snd("emp", c.x, c.y, c.z); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.glow.spawn(c.x, c.y + 1, c.z, Math.cos(a) * 30, 0, Math.sin(a) * 30, 0.6, 1.5, 3, 0x5ad8ff, 0.8); }
        this.drones.forEach((d, i) => { if (d.on && d.st === 1 && Math.hypot(d.x - c.x, d.z - c.z) < bd.radius + 20) this.hit(0, i, 999, d.x, d.y, d.z, 0); });
        for (const t of this.turrets) if (t.on && Math.abs(t.s - c.s) < 120) { t.off = 6; this.pHead.effects(t.head, 0, 0.1); }
        for (const gt of this.gates) if (gt.on && Math.abs(gt.s - c.s) < 150) gt.ph = 0.62;
        if (this.boss.on && Math.hypot(this.boss.x - c.x, this.boss.z - c.z) < 90) this.hurtBoss(bd.dmg, this.boss.x, this.boss.y, this.boss.z);
        for (const e of this.eshots) if (e.on && e.kind !== 1 && Math.hypot(e.x - c.x, e.z - c.z) < 40) this.endE(e);
        break;
      }
      case "shock": {
        g.snd("shock", c.x, c.y, c.z); g.shake = 0.8; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; g.fire.spawn(c.x, c.y + 0.6, c.z, Math.cos(a) * 26, 1, Math.sin(a) * 26, 0.6, 1.6, 2.6, 0xb06aff, 0.9); }
        this.splash(c.x, c.y, c.z, bd.radius, bd.dmg);
        for (const r of this.rivals) if (r.on && !r.out && Math.abs(r.s - c.s) < bd.radius) { r.w += (r.w > c.w ? 1 : -1) * 4; r.v *= 0.6; }
        for (const m of this.mines) if (m.on && Math.abs(m.s - c.s) < bd.radius) this.blowMine(m);
        break;
      }
      case "cluster": case "strike": {
        const n2 = k === "strike" ? 6 : 1;
        for (let q = 0; q < n2; q++) {
          const l = this.lobs.find((o) => !o.on); if (!l) break;
          const ahead = k === "strike" ? 30 + q * 16 : 34;
          let tx: number, ty: number, tz: number;
          if (k === "strike" && this.boss.on && q % 2 === 0) { this.bossPos(tV); tx = tV.x; ty = tV.y - 3; tz = tV.z; }
          else { const P = pointAt(g.tr, Math.min(g.tr.n - 2, c.s + ahead), (this.R() - 0.5) * g.tr.width * 0.6, 0, this.F); tx = P.x; ty = P.y; tz = P.z; }
          const T = k === "strike" ? 1.1 + q * 0.12 : 1.0, sx = k === "strike" ? tx - c.vx * 0.5 : g.gunPos.x, sy = k === "strike" ? ty + 60 : g.gunPos.y, sz = k === "strike" ? tz - c.vz * 0.5 : g.gunPos.z;
          const grav = k === "strike" ? 0 : 22;
          Object.assign(l, { on: true, kind: k, x: sx, y: sy, z: sz, vx: (tx - sx) / T, vy: (ty - sy) / T + 0.5 * grav * T, vz: (tz - sz) / T, t: 0, target: T, idx: this.pRoad.get(k)!.take() });
          this.pRoad.get(k)!.paint(l.idx, bd.color, bd.color);
        }
        g.snd(k === "strike" ? "jet" : "cluster", c.x, c.y, c.z); if (k === "strike") g.snd("whistle", c.x, c.y + 30, c.z, 0.8);
        break;
      }
    }
  }
  private roadStep(dt: number) {
    const g = this.g;
    for (const r of this.road) {
      if (!r.on) continue;
      r.t += dt;
      const rad = r.kind === "oil" ? 4 : 2.2;
      for (const v of this.rivals) if (v.on && !v.out && Math.abs(v.s - r.s) < rad * 0.6 && Math.abs(v.w - r.w) < rad) {
        if (r.kind === "spike") { this.hurtRival(v, bombOf("spike").dmg, true); v.wreck = Math.max(v.wreck, 1.4); g.burst(r.x, r.y + 0.4, r.z, 0xc8ccd4, 8); r.t = 99; }
        else { v.v *= 0.92; v.spin += dt * 6; v.w += (Math.random() - 0.5) * 0.6; }
      }
      if (this.boss.on && this.boss.kind === "tank" && Math.abs(this.boss.s - r.s) < 6 && r.kind === "spike") { this.hurtBoss(bombOf("spike").dmg, r.x, r.y, r.z); r.t = 99; }
      if (r.t > 18 || r.s < g.cs.s - 300) { r.on = false; this.pRoad.get(r.kind)!.put(r.idx); }
    }
  }
  private lobsStep(dt: number) {
    const g = this.g;
    for (const l of this.lobs) {
      if (!l.on) continue;
      l.t += dt; if (l.kind === "cluster") l.vy -= 22 * dt;
      l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
      this.pRoad.get(l.kind)!.place(l.idx, l.x, l.y, l.z, Math.atan2(l.vx, l.vz), l.kind === "strike" ? Math.PI / 2 : l.t * 6, 0);
      if (l.kind === "strike") g.smoke.spawn(l.x, l.y + 1, l.z, 0, 0, 0, 0.5, 0.5, 1.4, 0xe8e8ec, 0.4);
      if (l.t >= l.target) {
        l.on = false; this.pRoad.get(l.kind)!.put(l.idx);
        const bd = bombOf(l.kind);
        if (l.kind === "cluster") { for (let q = 0; q < 6; q++) { const a = (q / 6) * Math.PI * 2, x = l.x + Math.cos(a) * 5, z = l.z + Math.sin(a) * 5; g.burst(x, l.y + 0.5, z, 0xff8a3a, 8); this.splash(x, l.y, z, bd.radius * 0.6, bd.dmg * 0.5); } g.snd("boom_big", l.x, l.y, l.z); }
        else { g.burst(l.x, l.y + 0.5, l.z, 0xffd23a, 22); this.splash(l.x, l.y, l.z, bd.radius, bd.dmg); g.snd("boom", l.x, l.y, l.z); }
        g.shake = Math.max(g.shake, 0.6);
      }
    }
  }
  dispose() {
    this.clear();
    for (const p of [this.pDrone, this.pTower, this.pHead, this.pMine, this.pPost, this.pGateBeam, this.pBlock, this.pCrate, this.pCoin, this.pRing, this.pWarn, this.pMissile, this.pBar]) p.dispose();
    for (const p of this.pPick.values()) p.dispose(); for (const p of this.pRoad.values()) p.dispose(); for (const p of this.pBoss.values()) p.dispose();
  }
}
/** a sound at the car */
function sfx2(g: Game, k: Parameters<Game["snd"]>[0], rate?: number) { g.snd(k, g.cp.x, g.cp.y, g.cp.z, 1, rate); }
