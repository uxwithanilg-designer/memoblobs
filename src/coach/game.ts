// Cliffhanger Coach — the game. You drive an open-top coach along an endless cliffside road: pick riders up at the
// stops, carry them round hairpins, over bridges and through storms without throwing them overboard, and drop each one
// at their own stop for a fare (and a tip if the ride was smooth). Traffic comes both ways, animals cross, rocks fall,
// and the Road Rascals chase you to snatch riders — your roof turret fires by itself and bombs drop behind. Every stage
// is a named route of legs through one of twelve regions and ends with a boss chase into the Grand Terminal; the next
// leg and the next stage start by themselves. The camera chases you, swings round at the stops, slows down to watch a
// rider fly, sweeps past bridges, circles the boss and the terminal.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { audio } from "@/lib/audio";
import { World } from "./world";
import { EDGE, LANE, Road, roadPt, type RoadPt, type StopInfo } from "./road";
import { Riders, riderSpring, SEAT_DROP } from "./riders";
import { coachModel, turretModel, carModel, raiderModel, bossModel, pickModel, riderGeometry, type CoachModel } from "./models";
import { propModel, farModel, animalModel } from "./props";
import { instMat, shared, staticMat, type Shared } from "./mat";
import { Sprites } from "./fx";
import { glowTex, puffTex, sparkTex, chipTex } from "./kit";
import { stagePlan, stageLabel, LEG_INFO, BOSS_NAME, type LegKind, type LegPlan, type StagePlan } from "./stages";
import { lightFor, MOOD_NAME, REGIONS, RIDER_TYPES, type Light, type Mood } from "./regions";
import { POWERS, POWER_NAME, POWER_SECS, bombMax, bombOf, coachOf, gunOf, type BombId, type Coach, type CoachId, type GunId, type PowerId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type CoachSfx } from "./sound";
import { CoachMusic } from "./music";
import { clamp, hash2, lerp, pick, rng } from "./rng";
import type { Beam, BossState, Pop, Rider, Stop, Warn } from "./types";
import { Actors } from "./actors";

export type Mode = "attract" | "intro" | "play" | "stageEnd" | "fail";
export interface Hud {
  stage: number; label: string; route: string; region: string; mood: string; leg: number; legs: number; legTitle: string; legKind: LegKind; legColor: string;
  nextStop: number; stopDist: number; stopsLeft: number; stopDots: { done: boolean; leg: boolean }[]; aboard: number; seats: number; getOff: number;
  coins: number; lives: number; maxLives: number; hp: number; drops: number; speed: number; reverse: boolean; docking: boolean;
  bomb: BombId; bombN: number; bombMax: number; bombCharge: number; bombKinds: BombId[]; gun: string; powers: { id: PowerId; left: number; secs: number }[];
  boss: { name: string; hp: number } | null; timer: number; mode: Mode; cine: boolean; combo: number; remix: boolean; stress: number; raiders: number;
}
export type GameEvent =
  | { k: "stage"; n: number; label: string; route: string; region: string; mood: string; legs: number; fresh: boolean; minutes: number }
  | { k: "leg"; no: number; of: number; kind: LegKind; title: string; hint: string; color: string }
  | { k: "legDone"; no: number; coins: number; stars: number } | { k: "stageDone"; n: number; route: string; coins: number }
  | { k: "stop"; label: number; off: number; on: number; coins: number } | { k: "dropped"; who: string; splash: boolean } | { k: "stolen"; who: string }
  | { k: "missed"; label: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string } | { k: "heart"; lives: number } | { k: "fail" }
  | { k: "warn"; text: string } | { k: "pickup"; what: string; color: string } | { k: "takedown"; text: string; combo: number } | { k: "toast"; text: string; color: string } | { k: "back"; who: string };
export interface GameOptions {
  stage: number; leg: number; lives: number; coins: number; autoFire: boolean; autoGas: boolean;
  coach: CoachId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, leg: number) => void; onTotals?: (delivered: number, dropped: number, km: number, bosses: number, secs: number) => void;
}
export interface CoachState {
  s: number; u: number; th: number; v: number; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; lift: number; vy: number; air: boolean;
  aSide: number; aFwd: number; aUp: number; jSide: number; jFwd: number; jUp: number; hp: number; max: number; inv: number; steer: number; dock: number; revT: number; scrapeT: number; slip: number; lastS: number; wheel: number; flash: number;
}
type CineKind = "crane" | "stop" | "fling" | "bridge" | "boss" | "bossDown" | "terminal" | "attract";
interface Cine { kind: CineKind; t: number; dur: number; x: number; y: number; z: number; a: number; target: number }

const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tV3 = new THREE.Vector3(), tV4 = new THREE.Vector3(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tS = new THREE.Vector3(1, 1, 1), tC = new THREE.Color();
const COACH_HW = 1.35;

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer; readonly S: Shared;
  private host: HTMLElement; opts: GameOptions; overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  quality: Quality; private pr: number; gov: FrameGovernor; phone: boolean; low: boolean;
  w = 1; h = 1; private raf = 0; private last = 0; private running = false;
  readonly origin = new THREE.Vector3();
  // the world
  world: World; road!: Road; plan!: StagePlan; leg!: LegPlan; light!: Light; mood: Mood = "day";
  riders: Riders; act: Actors; music = new CoachMusic();
  coachDef: Coach; cm!: CoachModel; coachG = new THREE.Group(); private coachBody: THREE.Mesh | null = null; private coachGlow: THREE.Mesh | null = null; private wheels: THREE.Mesh[] = []; turret: THREE.Mesh | null = null;
  readonly coachM = new THREE.Matrix4(); private bodyMat: THREE.Material; private glowMat: THREE.MeshBasicMaterial; private coachGlowC = { value: new THREE.Color("#ffd890") };
  vmat: THREE.Material;
  smoke: Sprites; fire: Sprites; sparks: Sprites; chips: Sprites;
  // state
  mode: Mode = "attract"; stage = 1; legI = 0; time = 0; slow = 1; cine: Cine | null = null; private endT = 0;
  cs: CoachState = { s: 0, u: LANE, th: 0, v: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, lift: 0, vy: 0, air: false, aSide: 0, aFwd: 0, aUp: 0, jSide: 0, jFwd: 0, jUp: 0, hp: 100, max: 100, inv: 0, steer: 0, dock: -1, revT: 0, scrapeT: 0, slip: 0, lastS: 0, wheel: 0, flash: 0 };
  stops: Stop[] = []; seatOf: Int16Array = new Int16Array(16).fill(-1);
  lives = START_LIVES; coins = 0; drops = 0; powers: Record<PowerId, number> = { belt: 0, magnet: 0, shield: 0, slowmo: 0, double: 0, rapid: 0 };
  bombN = new Map<BombId, number>(); bombT = new Map<BombId, number>(); bombSel: BombId = "banana"; bombKinds: BombId[] = ["banana", "boom"];
  legCoins = 0; private stageCoins = 0; legDrops = 0; legDelivered = 0; private delivered = 0; private dropped = 0; private bossesN = 0; private secs = 0; private kmAcc = 0;
  combo = 0; comboT = 0; private hudT = 0; shake = 0; timer = 0; private flingCineT = 0; private bridgeCineT = 0; private gustT = 6; private whoaT = 0; private failT = 0;
  pops: Pop[] = []; warns: Warn[] = []; beams: Beam[] = [];
  boss: BossState;
  // input
  keys = new Set<string>(); steerIn = 0; gasHeld = false; brakeHeld = false; fireHeld = false; autoGas = false; autoFire = true; autopilot = false; bot = false;
  // camera
  camPos = new THREE.Vector3(0, 40, 40); private camLook = new THREE.Vector3(); camYaw = 0; fov = 60; noOverlay = false; moodOverride: Mood | null = null;
  private engine: { osc: OscillatorNode; osc2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  private rp: RoadPt = roadPt(); private rp2: RoadPt = roadPt(); private pt = { x: 0, y: 0, z: 0 };
  R = rng(1);

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    const shadows = shadowsFor(this.quality);
    this.renderer.shadowMap.enabled = shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "cc-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "cc-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.5, 6000);
    this.S = shared();
    this.world = new World(this.S, this.low, this.quality === "high" ? 1 : this.quality === "medium" ? 0.75 : 0.5, shadows, this.quality === "high" ? 2048 : 1024);
    this.scene.add(this.world.root); this.world.attachSky(this.scene);
    this.bodyMat = staticMat(this.S, this.coachGlowC);
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.coachG.matrixAutoUpdate = false; this.world.root.add(this.coachG);
    this.vmat = instMat(this.S);
    this.riders = new Riders(this.world.root, this.S, this.low);
    this.smoke = new Sprites(this.world.root, puffTex(), this.low ? 260 : 600, false);
    this.fire = new Sprites(this.world.root, glowTex(), this.low ? 300 : 700, true);
    this.sparks = new Sprites(this.world.root, sparkTex(), this.low ? 160 : 360, true);
    this.chips = new Sprites(this.world.root, chipTex(), this.low ? 200 : 500, false);
    for (let i = 0; i < 28; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    for (let i = 0; i < 40; i++) this.warns.push({ on: false, s: 0, u: 0, r: 1, t: 0, max: 1, dmg: 0, kind: 0 });
    for (let i = 0; i < 24; i++) this.beams.push({ on: false, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, t: 0, c: new THREE.Color(), w: 0.3 });
    this.boss = { on: false, kind: "rig", name: "", s: 0, u: 0, v: 0, y: 0, hp: 1, max: 1, phase: 0, t: 0, cd: 0, flash: 0, dead: 0, x: 0, z: 0, yaw: 0, spin: 0, tu: 0, ramT: 0, hook: 0, intro: false, wy: 0 };
    this.act = new Actors(this);
    this.coachDef = coachOf(opts.coach);
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.autoFire = opts.autoFire; this.autoGas = opts.autoGas;
    this.setLoadout({ coach: opts.coach, gun: opts.gun, bomb: opts.bomb, bombKinds: opts.bombKinds, upgrades: opts.upgrades, autoFire: opts.autoFire, autoGas: opts.autoGas }, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __coach: this, __coachKit: { stagePlan, REGIONS, propModel, farModel, animalModel, carModel, raiderModel, bossModel, pickModel, riderGeometry, coachModel } });
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get gun() { return gunOf(this.opts.gun); }
  get seats() { return this.coachDef.rows * 2; }
  get bombCap() { return bombMax(this.up("power")); }
  setLoadout(o: { coach: CoachId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; autoFire: boolean; autoGas: boolean }, first = false) {
    const changed = o.coach !== this.opts.coach || first || o.gun !== this.opts.gun;
    Object.assign(this.opts, { coach: o.coach, gun: o.gun, bomb: o.bomb, bombKinds: o.bombKinds, upgrades: o.upgrades, autoFire: o.autoFire, autoGas: o.autoGas });
    this.autoFire = o.autoFire; this.autoGas = o.autoGas;
    const def = coachOf(o.coach);
    if (changed) { const seatsBefore = this.seats; this.coachDef = def; this.buildCoach(); if (!first && this.seats < seatsBefore) this.reseat(); }
    this.cs.max = Math.round(100 * def.armor * (1 + this.up("armor") * 0.1)); if (first) this.cs.hp = this.cs.max; else this.cs.hp = Math.min(this.cs.hp, this.cs.max);
    this.bombKinds = [...o.bombKinds]; this.bombSel = o.bombKinds.includes(o.bomb) ? o.bomb : o.bombKinds[0];
    const mx = this.bombCap;
    for (const k of this.bombKinds) { if (!this.bombN.has(k)) this.bombN.set(k, mx); this.bombN.set(k, Math.min(mx, this.bombN.get(k)!)); if (!this.bombT.has(k)) this.bombT.set(k, 0); }
  }
  cycleBomb() { const i = this.bombKinds.indexOf(this.bombSel); this.bombSel = this.bombKinds[(i + 1) % this.bombKinds.length]; sfx("equip"); }
  private buildCoach() {
    for (const m of [this.coachBody, this.coachGlow, this.turret, ...this.wheels]) if (m) { m.geometry.dispose(); m.removeFromParent(); }
    this.wheels = [];
    this.cm = coachModel(this.coachDef, this.low);
    this.coachBody = new THREE.Mesh(this.cm.body, this.bodyMat); this.coachBody.castShadow = this.renderer.shadowMap.enabled; this.coachBody.receiveShadow = true;
    this.coachGlow = new THREE.Mesh(this.cm.glow, this.glowMat);
    this.coachG.add(this.coachBody, this.coachGlow);
    for (const [x, y, z] of this.cm.wheels) { const w = new THREE.Mesh(this.cm.wheel, this.bodyMat); w.position.set(x, y, z); w.castShadow = false; this.wheels.push(w); this.coachG.add(w); }
    const gn = this.gun;
    this.turret = new THREE.Mesh(turretModel(gn.color, gn.id), this.bodyMat); this.turret.position.set(this.cm.turret.x, this.cm.turret.y, this.cm.turret.z); this.turret.scale.setScalar(this.coachDef.style === "armor" ? 1.25 : 1);
    this.coachG.add(this.turret);
    this.seatOf = new Int16Array(this.cm.seats.length).fill(-1);
    for (const r of this.riders.list) if (r.on && (r.st === "seat" || r.st === "board")) { if (r.seat >= 0 && r.seat < this.seatOf.length && this.seatOf[r.seat] < 0) this.seatOf[r.seat] = r.id; else r.seat = -1; }
  }
  /** a smaller coach: riders without a seat are seated again or step off politely */
  private reseat() {
    for (const r of this.riders.list) if (r.on && (r.st === "seat" || r.st === "board") && r.seat < 0) { const s = this.freeSeat(); if (s >= 0) { r.seat = s; this.seatOf[s] = r.id; } else this.riders.remove(r); }
  }
  freeSeat() { for (let i = 0; i < this.seatOf.length; i++) if (this.seatOf[i] < 0) return i; return -1; }
  /** riders already aboard (the home screen's coach isn't empty) */
  private seatGuests(n: number) {
    const types = this.plan.region.riders;
    for (let i = 0; i < n; i++) {
      const seat = this.freeSeat(); if (seat < 0) return;
      const r = this.riders.spawn(types[Math.floor(this.R() * types.length)], this.cs.x, this.cs.y, this.cs.z, 0, this.R); if (!r) return;
      r.st = "seat"; r.seat = seat; this.seatOf[seat] = r.id; r.dest = -1;
    }
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.steerIn = 0; this.gasHeld = false; this.brakeHeld = false; this.fireHeld = false; this.engineOff(); }
  // a frame's timestamp can be a little older than the clock read in start(): never step backwards (it would fling every rider)
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); if (dt <= 0.001) return; this.last = now; this.frame(dt); this.render(); };
  render() { this.renderer.render(this.scene, this.camera); if (!this.noOverlay) this.drawOverlay(); }
  play() { this.load(this.stage, this.legI, "intro"); }
  restartLeg() { if (this.mode === "attract") return; this.load(this.stage, this.legI, "intro"); }

  // ---------------------------------------------------------------- stages, legs and stops
  load(n: number, leg: number, mode: "attract" | "intro") {
    this.stage = n; this.plan = stagePlan(n); this.legI = clamp(leg, 0, this.plan.legs.length - 1); this.leg = this.plan.legs[this.legI];
    this.R = rng(this.plan.seed + this.legI * 31 + 5);
    this.road = new Road(this.plan, this.legI);
    this.world.reset(this.road);
    this.mood = this.moodOverride ?? this.leg.mood ?? this.plan.mood;
    this.applyLight();
    this.mode = mode === "attract" ? "attract" : "intro";
    this.autopilot = mode === "attract" || this.bot;
    // clear everything that moves
    this.riders.clear(); this.act.clear();
    for (const p of this.pops) p.on = false; for (const w of this.warns) w.on = false; for (const b of this.beams) b.on = false;
    this.boss.on = false; this.act.hideBoss();
    this.smoke.clear(); this.fire.clear(); this.sparks.clear(); this.chips.clear();
    for (const k of POWERS) this.powers[k] = 0;
    this.seatOf.fill(-1);
    this.time = 0; this.slow = 1; this.cine = null; this.legWait = 0; this.gustPh = -99; this.gustA = 0; this.combo = 0; this.comboT = 0; this.shake = 0; this.drops = 0; this.legDrops = 0; this.legDelivered = 0; this.legCoins = 0; this.failT = 0;
    // the coach at the departure stop
    const c = this.cs, s0 = this.road.stops[0].s;
    Object.assign(c, { s: s0 - 2, u: LANE, th: 0, v: 0, lift: 0, vy: 0, air: false, aSide: 0, aFwd: 0, aUp: 0, jSide: 0, jFwd: 0, jUp: 0, inv: 2, steer: 0, dock: -1, revT: 0, scrapeT: 0, slip: 0, lastS: s0, flash: 0 });
    c.hp = c.max;
    this.placeCoach(0);
    this.origin.set(Math.round(c.x / 64) * 64, 0, Math.round(c.z / 64) * 64); this.world.root.position.set(-this.origin.x, 0, -this.origin.z);
    this.stops = this.road.stops.map((info) => ({ on: true, info, waiting: [], slot: -1, sign: -1, state: "ahead" as const, t: 0, spawned: false, boardN: 0, offN: 0, coins: 0 }));
    this.world.warm(c.s);
    if (mode === "attract") this.seatGuests(Math.min(this.seats, 6));
    this.lives = Math.max(1, this.lives);
    this.snapCamera();
    this.beginLeg(true, mode === "attract");
  }
  private applyLight() {
    const L = lightFor(this.plan.region, this.mood); this.light = L;
    this.world.setLight(L, this.plan.region.id === "fjord" && L.night > 0.6 ? 1 : this.plan.region.id === "clouds" && L.night > 0.6 ? 0.4 : 0);
    this.renderer.setClearColor(L.fog); this.renderer.toneMappingExposure = L.exposure;
    this.coachGlowC.value.set(L.night > 0.5 ? "#ffe2a0" : "#ffd890");
  }
  /** a leg begins: its banner, its save point and its music */
  beginLeg(first: boolean, attract = false) {
    this.leg = this.plan.legs[this.legI];
    this.legDrops = 0; this.legDelivered = 0; this.legCoins = 0; this.drops = 0;
    this.timer = this.leg.timer;
    const want = this.moodOverride ?? this.leg.mood ?? this.plan.mood;
    if (want !== this.mood) { this.mood = want; this.applyLight(); }
    this.act.onLeg();
    if (attract) { this.cine = { kind: "attract", t: 0, dur: 1e9, x: 0, y: 0, z: 0, a: 0, target: -1 }; this.playMusic(); return; }
    this.opts.onCheckpoint(this.stage, this.legI);
    if (first) {
      this.cine = { kind: "crane", t: 0, dur: 4.4, x: this.cs.x, y: this.cs.y, z: this.cs.z, a: this.cs.yaw, target: -1 };
      this.mode = "intro";
      this.ev({ k: "stage", n: this.stage, label: stageLabel(this.stage), route: this.plan.name, region: this.plan.region.name, mood: MOOD_NAME[this.mood], legs: this.plan.legs.length, fresh: this.legI === 0, minutes: Math.round(this.plan.totalLen / 13 / 60) });
      sfx("start"); sfx("region", { delay: 0.4 });
    } else sfx("leg");
    this.ev({ k: "leg", no: this.legI + 1, of: this.plan.legs.length, kind: this.leg.kind, title: this.leg.title, hint: this.leg.hint, color: LEG_INFO[this.leg.kind].color });
    this.playMusic();
  }
  playMusic() {
    const rg = this.plan.region, heat: 0 | 1 | 2 = this.mode === "attract" ? 0 : this.boss.on || this.act.raidersNear > 2 ? 2 : this.cs.dock >= 0 ? 0 : 1;
    this.music.play({ band: rg.band, bpm: rg.bpm, root: rg.root + ((this.stage * 5) % 7) - 3, seed: this.plan.seed + this.legI * 13, heat });
  }
  /** the stop's people: spawned when the coach is near */
  private spawnStop(st: Stop, k: number) {
    st.spawned = true;
    if (st.info.terminal && !st.info.depart && this.boss.on) return;
    const road = this.road, rp = this.rp, R = this.R;
    road.at(st.info.s, rp);
    const rx = -Math.cos(rp.psi), rz = Math.sin(rp.psi), fx = Math.sin(rp.psi), fz = Math.cos(rp.psi);
    st.slot = this.act.shelter(rp.x + rx * (EDGE + 3.4), rp.y, rp.z + rz * (EDGE + 3.4), rp.psi + Math.PI / 2, st.info.terminal || st.info.depart ? 1.5 : 1, this.plan.region);
    st.sign = this.act.zone(rp.x + rx * LANE, rp.y + 0.06, rp.z + rz * LANE, rp.psi);
    const ahead = this.stops.slice(k + 1).filter((q) => q.state === "ahead");
    if (!ahead.length) return;
    const aboardStay = this.riders.list.filter((r) => r.on && (r.st === "seat" || r.st === "board") && r.dest !== st.info.id).length;
    const room = Math.max(0, this.seats - aboardStay);
    let n = st.info.depart ? Math.min(room, 3 + Math.floor(R() * 3)) : Math.min(room, 1 + Math.floor(R() * 4) + (this.leg.party ? 2 : 0));
    if (st.info.terminal) n = 0;
    const types = this.plan.region.riders;
    for (let i = 0; i < n; i++) {
      const vip = R() < this.leg.vip * 0.3;
      const type = vip ? 14 : types[Math.floor(R() * types.length)];
      const off = (i - (n - 1) / 2) * 1.05, back = EDGE + 4.6 + (i % 2) * 0.8;
      const r = this.riders.spawn(type, rp.x + rx * back + fx * off, rp.y, rp.z + rz * back + fz * off, rp.psi + Math.PI / 2 + Math.PI, R);
      if (!r) break;
      r.stop = st.info.id; r.face = rp.psi - Math.PI / 2;
      const dk = Math.min(ahead.length - 1, Math.floor(R() * Math.min(3, ahead.length)));
      r.dest = ahead[dk].info.id;
      if (vip) r.fare *= 1.2;
      st.waiting.push(r.id);
    }
  }
  private updateStops(dt: number) {
    const c = this.cs;
    for (let k = 0; k < this.stops.length; k++) {
      const st = this.stops[k];
      if (st.state === "done" || st.state === "missed") { if (st.slot >= 0 && c.s - st.info.s > 160) { this.act.freeShelter(st.slot); st.slot = -1; } if (st.sign >= 0) { this.act.freeZone(st.sign); st.sign = -1; } continue; }
      const d = st.info.s - c.s;
      const locked = st.info.terminal && !this.act.bossCleared;
      if (!st.spawned && d < 650 && !locked) this.spawnStop(st, k);
      if (locked) continue;
      if (st.state === "ahead") {
        // docking: slow and in the bay
        if (Math.abs(d) < 8 && Math.abs(c.v) < 1.4 && c.u > -0.5 && this.mode === "play" && c.dock < 0 && !c.air) this.dock(st);
        else if (d < -30 || (d < -14 && c.v > 6)) this.missStop(st, k);
      } else if (st.state === "dock") this.docking(st, k, dt);
    }
  }
  private dock(st: Stop) {
    st.state = "dock"; st.t = 0; this.cs.dock = st.info.id; st.boardN = 0; st.offN = 0; st.coins = 0;
    sfx("hiss"); sfx("bell", { delay: 0.15 });
    let delay = 0.25;
    for (const r of this.riders.list) if (r.on && r.st === "seat" && r.dest === st.info.id) { r.st = "alight"; r.t = 0; r.delay = delay; delay += 0.22; st.offN++; this.startPath(r, true); }
    let bd = delay + 0.2;
    for (const id of st.waiting) { const r = this.riders.list[id]; if (r.on && r.st === "wait") { const seat = this.freeSeatFor(); if (seat < 0) break; r.seat = seat; this.seatOf[seat] = r.id; r.st = "board"; r.t = 0; r.delay = bd; bd += 0.24; st.boardN++; this.startPath(r, false); } }
    if (!this.cine || this.cine.kind === "attract") { const rp = this.road.at(st.info.s, this.rp); this.cine = { kind: "stop", t: 0, dur: Math.max(2.6, bd + 1.4), x: rp.x, y: rp.y, z: rp.z, a: rp.psi, target: st.info.id }; }
    this.playMusic();
  }
  private freeSeatFor() { return this.freeSeat(); }
  private docking(st: Stop, k: number, dt: number) {
    st.t += dt;
    const c = this.cs; c.v = 0;
    let busy = false;
    for (const r of this.riders.list) if (r.on && ((r.st === "alight" && r.t < 1.25) || (r.st === "board" && r.stop === st.info.id))) { busy = true; break; }
    if (!busy && st.t > 1.3) {
      st.state = "done"; c.dock = -1;
      sfx("bell", { rate: 1.2 });
      for (const id of st.waiting) { const r = this.riders.list[id]; if (r.on && r.st === "wait") { r.st = "away"; r.t = 0; r.mood = -1; } }
      st.waiting.length = 0;
      if (!st.info.depart || st.offN || st.boardN) this.ev({ k: "stop", label: st.info.label, off: st.offN, on: st.boardN, coins: st.coins });
      if (this.cine?.kind === "stop") this.cine = null;
      this.afterStop(st, k);
      this.playMusic();
    }
  }
  private missStop(st: Stop, k: number) {
    st.state = "missed";
    if (st.info.depart) { st.state = "done"; return; }
    sfx("missed");
    const next = this.stops.slice(k + 1).find((q) => q.state === "ahead");
    for (const r of this.riders.list) if (r.on && r.st === "seat" && r.dest === st.info.id) { if (next) { r.dest = next.info.id; r.fare *= 0.5; r.mood = -1; } }
    for (const id of st.waiting) { const r = this.riders.list[id]; if (r.on && r.st === "wait") { r.st = "away"; r.t = 0; r.mood = -1; } }
    st.waiting.length = 0;
    this.ev({ k: "missed", label: st.info.label });
    this.afterStop(st, k);
  }
  /** the leg's last stop ends the leg; the terminal ends the stage */
  private afterStop(st: Stop, k: number) {
    const info = st.info;
    if (info.depart) return;
    if (info.terminal) { this.stageWon(); return; }
    const lastOfLeg = info.leg === this.legI && Math.abs(info.s - this.road.legE[this.legI]) < 3;
    if (!lastOfLeg) return;
    const stars = this.legDrops === 0 ? 3 : this.legDrops <= 2 ? 2 : 1;
    const bonus = Math.round((140 + Math.min(this.stage, 800) * 0.8) * (stars === 3 ? 1.5 : 1) * (1 + this.up("luck") * 0.06));
    this.addCoins(bonus);
    this.ev({ k: "legDone", no: this.legI + 1, coins: this.legCoins, stars });
    sfx("leg_clear");
    this.opts.onTotals?.(this.legDelivered, this.legDrops, this.kmAcc, 0, Math.round(this.secs)); this.kmAcc = 0; this.secs = 0;
    this.legI = Math.min(this.plan.legs.length - 1, this.legI + 1);
    void k;
    this.legWait = 0.9; // the next leg rolls on by itself, in game time (pauses stop it too)
  }
  /** the boss is down: the Grand Terminal opens ahead */
  openTerminal() {
    const st = this.stops.find((q) => q.info.terminal && q.state === "ahead");
    if (!st) return;
    if (st.info.s - this.cs.s < 320) st.info.s = this.road.slotAfter(this.cs.s, 320);
    st.spawned = false;
    this.ev({ k: "toast", text: "The Grand Terminal is open ahead!", color: "#3aff8a" });
  }
  private stageWon() {
    if (this.mode !== "play") return;
    const sb = Math.round((600 + Math.min(this.stage, 900) * 2.2) * (1 + this.up("luck") * 0.06));
    this.addCoins(sb); this.stageCoins += sb;
    this.mode = "stageEnd"; this.endT = 0;
    this.cine = { kind: "terminal", t: 0, dur: 4.6, x: this.cs.x, y: this.cs.y, z: this.cs.z, a: this.cs.yaw + 1.8, target: -1 };
    this.ev({ k: "stageDone", n: this.stage, route: this.plan.name, coins: this.stageCoins });
    sfx("stage_clear"); this.bossesN++;
    this.opts.onTotals?.(this.legDelivered, this.legDrops, this.kmAcc, this.bossesN, Math.round(this.secs)); this.kmAcc = 0; this.secs = 0; this.bossesN = 0;
    this.fireworks();
    for (const r of this.act.raiders) if (r.on && r.wreck <= 0) this.act.wreckRaider(r, false);
  }
  private nextStage() {
    this.stageCoins = 0;
    const n = this.stage + 1;
    this.opts.onCheckpoint(n, 0);
    this.load(n, 0, "intro");
  }
  /** out of hearts: the leg starts again from its first stop */
  private outOfHearts() {
    if (this.mode !== "play") return;
    this.mode = "fail"; this.failT = 0; this.slow = 0.35;
    this.ev({ k: "fail" }); sfx("fail");
  }
  loseHeart() {
    this.lives--; this.opts.onLives(Math.max(1, this.lives)); this.ev({ k: "heart", lives: this.lives }); sfx("slam");
    this.cs.inv = 2.5; this.cs.hp = this.cs.max; this.shake = 1;
    if (this.lives <= 0) this.outOfHearts();
  }
  hurt(dmg: number, x?: number, z?: number) {
    const c = this.cs; if (c.inv > 0 || this.mode !== "play" || dmg <= 0) return;
    if (this.time - this.hurtAt < 0.45) return; // one hit at a time: a boss leaning on you doesn't hurt every frame
    this.hurtAt = this.time;
    if (this.powers.shield > 0) { sfx("shield", { gain: 0.6 }); this.sparkBurst(x ?? c.x, c.y + 2, z ?? c.z, 0x7ae0ff, 10); return; }
    c.hp -= dmg / (this.coachDef.armor * (1 + this.up("armor") * 0.1)); c.flash = 1; this.shake = Math.max(this.shake, Math.min(1, dmg / 30));
    if (c.hp <= 0) this.loseHeart();
  }

  // ---------------------------------------------------------------- the frame
  frame(dtReal: number) {
    const dt = dtReal * this.slow * (this.powers.slowmo > 0 && this.mode === "play" ? 0.6 : 1);
    this.time += dt; this.S.uTime.value += dtReal;
    if (this.mode !== "attract") this.secs += dtReal;
    const c = this.cs;
    // cinematics drive the time and the camera
    if (this.cine) {
      this.cine.t += dtReal;
      if (this.cine.kind === "fling" || this.cine.kind === "bossDown") this.slow = this.cine.t < this.cine.dur * 0.75 ? 0.28 : lerp(0.28, 1, (this.cine.t - this.cine.dur * 0.75) / (this.cine.dur * 0.25));
      else if (this.cine.kind === "boss") this.slow = 0.5;
      if (this.cine.t >= this.cine.dur) {
        const k = this.cine.kind; this.cine = null; this.slow = 1;
        if (k === "crane") { this.mode = "play"; }
      }
    } else if (this.mode !== "fail") this.slow = 1;
    if (this.mode === "fail") {
      this.failT += dtReal;
      if (this.failT > 2.2) { this.lives = START_LIVES; this.opts.onLives(this.lives); this.load(this.stage, this.legI, "intro"); return; }
    }
    if (this.mode === "stageEnd") { this.endT += dtReal; if (this.endT > 4.8) { this.nextStage(); return; } }
    if (this.legWait > 0) { this.legWait -= dtReal; if (this.legWait <= 0 && (this.mode === "play" || this.mode === "intro")) this.beginLeg(false); }
    // input → controls
    this.controls(dt);
    if (this.mode === "play" || this.mode === "intro" || this.mode === "attract" || this.mode === "stageEnd") this.drive(dt);
    this.placeCoach(dt);
    // the world around the coach
    this.world.update(c.s, this.phone ? 3 : 5);
    if (Math.abs(c.x - this.origin.x) > 1200 || Math.abs(c.z - this.origin.z) > 1200) this.rebase();
    this.updateStops(dt);
    this.updateRiders(dt);
    this.act.update(dt);
    this.updatePowers(dt);
    this.events(dt);
    this.updateCamera(dtReal);
    this.world.weather(dt, this.camPos, Math.sin(c.yaw), Math.cos(c.yaw), c.v);
    this.smoke.update(dt); this.fire.update(dt); this.sparks.update(dt); this.chips.update(dt);
    this.riders.commit();
    this.engineSound();
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
  }
  /** keep the numbers small for the GPU: the world group slides so the coach stays near the scene's centre */
  private rebase() {
    this.origin.set(Math.round(this.cs.x / 64) * 64, 0, Math.round(this.cs.z / 64) * 64);
    this.world.root.position.set(-this.origin.x, 0, -this.origin.z);
  }
  private controls(dt: number) {
    const k = this.keys, c = this.cs;
    let steer = this.steerIn;
    if (k.has("ArrowLeft") || k.has("a")) steer = -1; else if (k.has("ArrowRight") || k.has("d")) steer = 1;
    let gas = this.gasHeld || k.has("ArrowUp") || k.has("w") ? 1 : 0, brake = this.brakeHeld || k.has("ArrowDown") || k.has("s") || k.has(" ") ? 1 : 0;
    if (this.autopilot || this.cineDrives()) { const a = this.act.botDrive(); steer = a.steer; gas = a.gas; brake = a.brake; }
    else if (this.autoGas && !brake && gas === 0) gas = c.v < this.coachTop() * 0.72 ? 0.75 : 0;
    if (this.mode !== "play" && this.mode !== "attract") { gas = 0; brake = this.mode === "stageEnd" ? 1 : brake; if (this.mode === "intro") { brake = 1; steer = 0; } }
    if (c.dock >= 0) { gas = 0; brake = 1; steer = 0; }
    c.steer += (steer - c.steer) * Math.min(1, dt * (Math.abs(steer) > Math.abs(c.steer) ? 6 : 9));
    this.ctl.gas = gas; this.ctl.brake = brake;
    if (this.mode === "play" && !this.autopilot && (this.fireHeld || k.has("f") || k.has("j"))) this.act.fireHeld = true; else this.act.fireHeld = false;
  }
  ctl = { gas: 0, brake: 0 };
  private legWait = 0;
  private cineDrives() { const k = this.cine?.kind; return k === "bridge" || k === "boss" || k === "bossDown" || k === "terminal"; }
  coachTop() { return this.coachDef.top * (1 + this.up("engine") * 0.04); }
  /** the coach on the road: speed, steering (the coach follows the road and holds its line), edges, jumps and the pushes the riders feel */
  private drive(dt: number) {
    const c = this.cs, road = this.road, def = this.coachDef, rp = this.rp;
    road.at(c.s, rp);
    const top = this.coachTop(), acc = def.accel * (1 + this.up("engine") * 0.05), brakeK = 6.5 * (1 + this.up("brakes") * 0.06);
    const vBefore = c.v;
    const { brake } = this.ctl; let { gas } = this.ctl;
    if (c.slip > 0) { c.slip -= dt; gas *= 0.4; }
    // reverse: hold the brake when stopped
    if (brake > 0 && Math.abs(c.v) < 0.4 && c.dock < 0 && this.mode === "play") c.revT += dt; else if (brake === 0) c.revT = 0;
    const reversing = c.revT > 0.45;
    if (reversing) c.v = Math.max(-4, c.v - 3.5 * dt);
    else {
      if (c.v < 0) c.v = Math.min(0, c.v + (brake + gas) * 8 * dt + 2 * dt);
      else {
        c.v += gas * acc * (1 - c.v / top) * dt;
        c.v -= brake * brakeK * dt * (c.v > 0.1 ? 1 : 0);
        c.v -= (0.012 * c.v * c.v + 0.25) * dt * (gas > 0 ? 0.5 : 1);
        c.v -= 9.8 * Math.sin(this.grade(c.s)) * dt * 0.6;
        if (c.v < 0 && !reversing) c.v = 0;
      }
    }
    // steering: the wheel sets how far the coach turns off the road's line
    const vk = clamp(Math.abs(c.v) / top, 0, 1), thMax = lerp(0.38, 0.12, vk) * def.handling;
    const thT = c.steer * thMax * (c.v < 0 ? -1 : 1);
    const thPrev = c.th;
    c.th += (thT - c.th) * Math.min(1, dt * 3.2);
    if (Math.abs(c.v) < 0.3) c.th *= 1 - Math.min(1, dt * 2);
    const ds = (c.v * Math.cos(c.th)) / (1 + c.u * rp.k);
    c.s += ds * dt; c.u += c.v * Math.sin(c.th) * dt;
    this.kmAcc += Math.abs(ds * dt) / 1000;
    // the road's edges: rails, rock walls and kerbs push back
    const lim = EDGE - COACH_HW - 0.05;
    if (Math.abs(c.u) > lim) {
      const side = Math.sign(c.u), into = Math.abs(c.v * Math.sin(c.th));
      c.u = side * lim;
      if (c.th * side > 0) c.th *= -0.25;
      const hit = into + Math.abs(c.v) * 0.05;
      c.v *= 1 - Math.min(0.5, 0.03 + into * 0.04);
      c.scrapeT -= dt;
      if (c.scrapeT <= 0 && Math.abs(c.v) > 2) {
        c.scrapeT = 0.18;
        const wall = road.wall(c.s, side) > 0.5, rail = road.rail(c.s, side);
        this.snd(rail ? "rail" : "scrape", c.x, c.z, clamp(hit / 6, 0.3, 1));
        this.sparkBurst(c.x - Math.cos(c.yaw) * side * 1.4, c.y + 0.8, c.z + Math.sin(c.yaw) * side * 1.4, rail ? 0xffe08a : 0xffb060, 6);
        if (into > 4) { c.jSide += -side * into * 1.6; this.hurt(into * (wall ? 3 : 2)); if (into > 7) this.snd("crash", c.x, c.z); }
      }
    }
    // felt pushes: sideways (outside of the turn), forward (braking), up (bumps and landings)
    // the road's bends are felt in full; a lane change less (the coach's springs take some of it); speeding up pushes back gently
    const dtA = Math.max(dt, 1 / 240); // knocks are felt through jolt(); this is the steady push, the same at any frame rate
    const yawRate = rp.k * ds - 0.6 * (c.th - thPrev) / dtA;
    const aSide = clamp(c.v * yawRate, -14, 14); let aFwd = clamp(-(c.v - vBefore) / dtA, -12, 12); if (aFwd < 0) aFwd *= 0.5;
    c.aSide += (aSide - c.aSide) * Math.min(1, dt * 10); c.aFwd += (clamp(aFwd, -14, 14) - c.aFwd) * Math.min(1, dt * 10);
    // jumps
    if (c.air) {
      c.vy -= 22 * dt; c.lift += c.vy * dt;
      if (c.lift <= 0) {
        c.lift = 0; c.air = false;
        const imp = Math.abs(c.vy);
        c.jUp += Math.max(0, imp - 4) * 0.9 * (1 - this.up("springs") * 0.06); c.jFwd += imp * 0.08; // small hops are fun, big ones hurl
        this.snd("land", c.x, c.z, clamp(imp / 8, 0.4, 1)); this.shake = Math.max(this.shake, Math.min(0.8, imp / 14));
        this.dust(c.x, c.y, c.z, 10);
        c.vy = 0;
      }
    }
    c.inv = Math.max(0, c.inv - dt); c.flash = Math.max(0, c.flash - dt * 3);
    if (Math.abs(c.v) > 1) c.lastS = c.s;
    // rush hour clock
    if (this.timer > 0 && this.mode === "play" && c.dock < 0) { this.timer -= dt; if (this.timer <= 0) { this.timer = 0; this.ev({ k: "warn", text: "Out of time! The riders grumble" }); for (const r of this.riders.list) if (r.on && r.st === "seat") { r.fare *= 0.6; r.mood = -1; } sfx("grumble"); } }
  }
  grade(s: number) { this.road.at(s + 2, this.rp2); const y2 = this.rp2.y; this.road.at(s - 2, this.rp2); return Math.atan2(y2 - this.rp2.y, 4); }
  /** launch the coach (ramps) */
  jump(vy: number) { const c = this.cs; if (c.air) return; c.air = true; c.vy = vy; c.jUp += vy * 1.4; this.snd("jump", c.x, c.z); for (const r of this.riders.list) if (r.on && r.st === "seat") { r.vy += vy * 0.35; } }
  /** a hard knock (crash, ram, landing): pushes in coach terms (side: right-positive, fwd, up) */
  // knocks that land together (two rings, a ram and a ring) don't stack: a second one within half a second is a quarter as hard
  jolt(side: number, fwd: number, up: number) { const c = this.cs, k = this.time - this.joltAt < 0.5 ? 0.25 : 1; this.joltAt = this.time; c.jSide += side * k; c.jFwd += fwd * k; c.jUp += up * k; }
  private joltAt = -9; private hurtAt = -9;
  /** a gust: its side, phase (negative while it's coming), strength and the push it gives now (m/s², right-positive) */
  gustDir = 1; gustPh = -99; gustK = 0; gustA = 0;
  private placeCoach(dt: number) {
    const c = this.cs, rp = this.road.at(c.s, this.rp);
    const rx = -Math.cos(rp.psi), rz = Math.sin(rp.psi);
    c.x = rp.x + rx * c.u; c.z = rp.z + rz * c.u;
    const yRoad = rp.y + c.u * rp.bank;
    c.y = yRoad + c.lift;
    c.yaw = rp.psi - c.th;
    const g = this.grade(c.s);
    const rollT = clamp(-c.aSide * 0.006, -0.06, 0.06) - rp.bank, pitchT = -g + clamp(c.aFwd * 0.004, -0.04, 0.04);
    c.roll += (rollT - c.roll) * Math.min(1, dt * 6 + 0.001); c.pitch += (pitchT - c.pitch) * Math.min(1, dt * 6 + 0.001);
    const bob = Math.sin(this.time * 9 + c.s * 0.4) * Math.min(0.02, Math.abs(c.v) * 0.001) + (this.cm.hover ? 0.25 + Math.sin(this.time * 2.4) * 0.08 : 0);
    tQ.setFromEuler(tE.set(c.pitch, c.yaw, c.roll, "YXZ"));
    this.coachM.compose(tV.set(c.x, c.y + bob, c.z), tQ, tS);
    this.coachG.matrix.copy(this.coachM); this.coachG.matrixWorldNeedsUpdate = true;
    c.wheel += (c.v * dt) / this.cm.wheelR;
    for (const w of this.wheels) w.rotation.x = c.wheel;
    if (this.coachBody) (this.coachBody.material as THREE.Material).needsUpdate = false;
  }

  // ---------------------------------------------------------------- riders
  /** world position of the coach's door (ground level) */
  private door(out: THREE.Vector3) { return out.set(-this.cm.door.x, 0, this.cm.door.z).applyMatrix4(this.coachM).setY(this.cs.y - this.cs.lift); }
  private startPath(r: Rider, off: boolean) {
    const d = this.door(tV);
    if (off) { r.sx = r.x; r.sy = r.y; r.sz = r.z; r.ex = d.x; r.ey = d.y; r.ez = d.z; }
    else { r.sx = r.x; r.sy = r.y; r.sz = r.z; r.ex = d.x; r.ey = d.y; r.ez = d.z; }
  }
  private updateRiders(dt: number) {
    const c = this.cs, list = this.riders.list, cm = this.cm, R = this.riders;
    const grip = (1 + this.up("grip") * 0.08) * (this.powers.belt > 0 ? 3 : 1) * (this.leg.party ? 0.75 : 1) * this.coachDef.grip;
    const soft = 1 - this.up("springs") * 0.06;
    // the pushes this frame: the steady felt ones plus knocks (decaying)
    const kick = Math.min(1, dt * 7);
    const side = c.aSide + c.jSide * 4 + this.gustA, fwd = c.aFwd + c.jFwd * 4, upA = c.jUp * 30 * soft;
    c.jSide -= c.jSide * kick; c.jFwd -= c.jFwd * kick; c.jUp -= c.jUp * Math.min(1, dt * 12);
    let worst = 0;
    for (const r of list) {
      if (!r.on) continue;
      r.t += dt; r.whoaT -= dt;
      switch (r.st) {
        case "seat": {
          if (r.seat < 0 || r.seat >= cm.seats.length) { r.st = "fly"; r.wx = 0; r.wy = 3; r.wz = 0; break; }
          const sp = cm.seats[r.seat];
          // local x points left on the model, so a push to the right moves riders to -x
          const st = c.air ? riderSpring(r, dt, 0, 0, 0, grip) : riderSpring(r, dt, -side, fwd, upA, grip);
          if (st > worst) worst = st;
          if (st > 0.72 && r.whoaT <= 0 && this.mode === "play") { r.whoaT = 2.5; if (this.whoaT <= 0) { this.whoaT = 0.5; this.snd(r.grip < 0.9 ? "yelp" : "whoa", r.x, r.z, 0.8, 0.9 + this.R() * 0.3); } }
          if (st >= 1 && this.mode === "play") { this.fling(r); break; }
          const stand = st > 0.6, k = Math.min(1, st);
          R.drawSeated(r, this.coachM, sp.x + r.ox * 0.55, sp.y - SEAT_DROP + Math.max(0, r.oy) + (stand ? 0.32 * (k - 0.6) / 0.4 : 0), sp.z + r.oz * 0.5, r.ox * 0.9, r.oz * 0.8);
          const wave = Math.sin(this.time * 14 + r.id) * 0.6;
          if (stand) R.pose(r, -1.0 + wave, 1.8 + wave, -1.0 - wave, 1.8 - wave, -0.3, -0.5, -r.ox * 0.6, 0, 1, 2);
          else if (this.leg.party && this.mode === "play") R.pose(r, -0.4, 2.4 + Math.sin(this.time * 8 + r.id) * 0.4, -0.4, 2.4 + Math.cos(this.time * 8 + r.id) * 0.4, -1.45, -1.45, Math.sin(this.time * 4 + r.id) * 0.2, 0, 3, 1);
          else R.pose(r, -0.65, 0.15, -0.65, 0.15, -1.45, -1.45, -r.ox * 0.4, Math.sin(this.time * 0.7 + r.id * 2) * 0.5, st > 0.4 ? 1 : 0, st > 0.4 ? 2 : 0);
          break;
        }
        case "wait": {
          // idle at the stop; wave when the coach comes near
          const dx = c.x - r.x, dz = c.z - r.z, near = dx * dx + dz * dz < 900;
          const face = near ? Math.atan2(dx, dz) : r.face;
          r.yaw += (face - r.yaw) * Math.min(1, dt * 3);
          R.drawWorld(r, r.yaw, 0, 0, Math.abs(Math.sin(r.t * 3)) * (near ? 0.08 : 0));
          const w = near ? Math.sin(r.t * 9) * 0.5 : 0;
          R.pose(r, 0, near ? 2.4 + w : 0.1, 0, 0.1 + Math.sin(r.t) * 0.05, 0, 0, 0, Math.sin(r.t * 0.6) * 0.4, 0, near ? 1 : 0);
          break;
        }
        case "board": {
          if (r.t < r.delay) { R.drawWorld(r, r.yaw); R.pose(r, 0, 0.1, 0, 0.1, 0, 0, 0, 0, 0, 1); break; }
          const tt = r.t - r.delay, door = this.door(tV);
          if (tt < 0.8) {
            const k = tt / 0.8, x = lerp(r.sx, door.x, k), z = lerp(r.sz, door.z, k);
            r.x = x; r.z = z; r.y = lerp(r.sy, door.y, k);
            r.yaw = Math.atan2(door.x - r.sx, door.z - r.sz);
            R.drawWorld(r, r.yaw, 0, 0, Math.abs(Math.sin(tt * 14)) * 0.12);
            const sw = Math.sin(tt * 14) * 0.7; R.pose(r, sw, 0.1, -sw, 0.1, -sw, sw, 0, 0, 0, 1);
          } else if (tt < 1.25 && r.seat >= 0) {
            const k = (tt - 0.8) / 0.45, sp = cm.seats[r.seat];
            tV2.set(sp.x, sp.y - SEAT_DROP, sp.z).applyMatrix4(this.coachM);
            r.x = lerp(door.x, tV2.x, k); r.z = lerp(door.z, tV2.z, k); r.y = lerp(door.y, tV2.y, k) + Math.sin(k * Math.PI) * 2.2;
            R.drawWorld(r, c.yaw, -0.3, 0); R.pose(r, -0.5, 2.6, -0.5, 2.6, -0.6, -0.6, 0, 0, 3, 1);
          } else {
            r.st = "seat"; r.ox = r.oz = r.oy = r.vx = r.vz = r.vy = 0; r.worst = 0; r.stop = -1;
            this.snd("hop", r.x, r.z, 0.7, 0.9 + this.R() * 0.3);
          }
          break;
        }
        case "alight": {
          if (r.t < r.delay) { R.drawSeated(r, this.coachM, cm.seats[Math.max(0, r.seat)].x, cm.seats[Math.max(0, r.seat)].y - SEAT_DROP, cm.seats[Math.max(0, r.seat)].z, 0, 0); R.pose(r, -0.65, 0.15, -0.65, 0.15, -1.45, -1.45, 0, 0, 3, 0); break; }
          const tt = r.t - r.delay;
          if (r.seat >= 0) { this.seatOf[r.seat] = -1; r.seat = -1; r.sx = r.x; r.sy = r.y; r.sz = r.z; this.pay(r); }
          const door = tV.set(r.ex, r.ey, r.ez);
          if (tt < 0.45) {
            const k = tt / 0.45; r.x = lerp(r.sx, door.x, k); r.z = lerp(r.sz, door.z, k); r.y = lerp(r.sy, door.y, k) + Math.sin(k * Math.PI) * 2;
            R.drawWorld(r, c.yaw + Math.PI / 2, 0.2, 0); R.pose(r, -0.5, 2.6, -0.5, 2.6, -0.4, -0.4, 0, 0, 3, 1);
          } else {
            // walk away from the road, cheering
            const away = c.yaw - Math.PI / 2, sp = 1.6;
            r.x += Math.sin(away) * sp * dt; r.z += Math.cos(away) * sp * dt; r.y = door.y;
            R.drawWorld(r, away, 0, 0, Math.abs(Math.sin(tt * 10)) * 0.14);
            const a = Math.sin(tt * 10) * 0.4; R.pose(r, 0, 2.5 + a, 0, 2.5 - a, Math.sin(tt * 12) * 0.5, -Math.sin(tt * 12) * 0.5, 0, 0, 3, 1);
            if (tt > 3.2) R.remove(r);
          }
          break;
        }
        case "fly": {
          r.wy -= 18 * dt; r.x += r.wx * dt; r.y += r.wy * dt; r.z += r.wz * dt; r.yaw += r.spin * dt; r.roll += r.spin * 0.7 * dt;
          const gnd = this.groundUnder(r);
          R.drawWorld(r, r.yaw, r.roll, r.roll * 0.5); R.pose(r, -0.8, 2.6 + Math.sin(r.t * 20) * 0.5, -0.8, 2.6 - Math.sin(r.t * 20) * 0.5, Math.sin(r.t * 16), -Math.sin(r.t * 16), 0, 0, 1, 2);
          if (r.y <= gnd.h && r.wy < 0) this.land(r, gnd.water, gnd.h, gnd.road);
          else if (r.t > 9) R.remove(r);
          break;
        }
        case "down": {
          // sprawled on the road, dizzy; climbs back aboard if the coach stops next to them
          R.drawWorld(r, r.yaw, -Math.PI / 2 + 0.1, 0, 0.18); R.pose(r, 0, 1.5, 0, 1.5, 0, 0, Math.sin(r.t * 3) * 0.3, 0, 2, 2);
          const dx = c.x - r.x, dz = c.z - r.z;
          if (r.t > 0.8 && dx * dx + dz * dz < 64 && Math.abs(c.v) < 2.5 && this.mode === "play") {
            const seat = this.freeSeat();
            if (seat >= 0) { r.st = "board"; r.seat = seat; this.seatOf[seat] = r.id; r.t = 0; r.delay = 0; r.sx = r.x; r.sy = r.y; r.sz = r.z; r.stop = -2; this.drops = Math.max(0, this.drops - 1); this.legDrops = Math.max(0, this.legDrops - 1); this.ev({ k: "back", who: RIDER_TYPES[r.type].name }); sfx("yay"); }
          }
          if (r.t > 7) { r.st = "away"; r.t = 0; r.mood = -1; }
          break;
        }
        case "away": {
          const away = r.face + Math.PI; r.x += Math.sin(away) * 1.3 * dt; r.z += Math.cos(away) * 1.3 * dt;
          R.drawWorld(r, away, 0, 0, Math.abs(Math.sin(r.t * 9)) * 0.1);
          const a = Math.sin(r.t * 9) * 0.5; R.pose(r, r.mood < 0 ? -1.2 + a : a, r.mood < 0 ? 0.4 : 0.1, -a, 0.1, -a, a, 0, 0, r.mood < 0 ? 0 : 3, r.mood < 0 ? 2 : 0);
          if (r.t > 3) R.remove(r);
          break;
        }
      }
    }
    this.stressNow = worst;
  }
  stressNow = 0;
  private groundQ = { h: 0, water: false, road: false };
  private gq = { s: 0, u: 0 };
  /** what's under a flying rider: the road, the land, or water */
  private groundUnder(r: Rider) {
    const q = this.groundQ, p = this.road.project(r.x, r.z, this.cs.s, this.gq);
    if (Math.abs(p.u) < EDGE + 0.2) { this.road.at(p.s, this.rp2); q.h = this.rp2.y + p.u * this.rp2.bank + (this.rp2.br > 0.5 ? 0 : 0); q.road = true; q.water = false; return q; }
    const h = this.world.groundAt(r.x, r.z), fl = this.plan.region.floor;
    q.road = false;
    if (fl !== "dry" && h < (fl === "cloud" ? -5 : 0.2)) { q.h = fl === "cloud" ? -6 : 0; q.water = true; }
    else { q.h = h; q.water = false; }
    return q;
  }
  private land(r: Rider, water: boolean, h: number, onRoad: boolean) {
    const fl = this.plan.region.floor;
    if (water) {
      const col = fl === "lava" ? 0xff7a2a : fl === "cloud" ? 0xffffff : 0xd8f4ff;
      for (let i = 0; i < 18; i++) this.smoke.spawn(r.x, h + 0.3, r.z, (Math.random() - 0.5) * 6, 4 + Math.random() * 7, (Math.random() - 0.5) * 6, 1.3, 0.6, 2.2, col, 0.8, 9, 0.4);
      this.snd("splash", r.x, r.z, 1);
      this.riders.remove(r);
      return;
    }
    r.y = h; this.snd("bonk", r.x, r.z, 0.9, 0.9 + this.R() * 0.3);
    this.dust(r.x, h, r.z, 6);
    if (onRoad) { r.st = "down"; r.t = 0; r.road = true; }
    else { r.st = "away"; r.t = 0; r.mood = -1; r.face = Math.atan2(r.x - this.cs.x, r.z - this.cs.z) + Math.PI; }
  }
  /** a rider is thrown off: lost fare, a drop on the meter, maybe a slow-motion shot */
  fling(r: Rider, stolen = false, vx = 0, vz = 0) {
    const c = this.cs;
    if (r.seat >= 0) { this.seatOf[r.seat] = -1; r.seat = -1; }
    r.st = "fly"; r.t = 0;
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -Math.cos(c.yaw), rz = Math.sin(c.yaw);
    if (stolen) { r.wx = vx; r.wz = vz; r.wy = 6; }
    else {
      const sideK = clamp(-r.ox * 8, -9, 9), fwdK = clamp(r.oz * 6, -6, 9), push = 3 + Math.abs(c.aSide) * 0.25;
      const lat = Math.sign(-r.ox || 1) * push + sideK * 0.3;
      r.wx = fx * c.v + rx * lat + fx * fwdK; r.wz = fz * c.v + rz * lat + fz * fwdK; r.wy = 4.5 + Math.random() * 3 + Math.max(0, r.oy) * 8;
    }
    r.y += 0.5; r.spin = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6); r.roll = 0;
    const who = RIDER_TYPES[r.type].name;
    this.drops++; this.legDrops++; this.dropped++;
    this.combo = 0;
    if (stolen) { this.ev({ k: "stolen", who }); this.snd("hook", r.x, r.z); }
    else { this.ev({ k: "dropped", who, splash: false }); this.snd("wee", r.x, r.z, 1, 0.9 + this.R() * 0.3); }
    this.popAt(r.x, r.y + 1.5, r.z, stolen ? "Snatched!" : "Overboard!", "#ff5a6a", true);
    if (this.drops >= 3) { this.drops = 0; this.loseHeart(); }
    // a slow-motion look at the flight, now and then
    if (!this.cine && this.flingCineT <= 0 && !this.autopilot && this.mode === "play") { this.flingCineT = 25; this.cine = { kind: "fling", t: 0, dur: 1.5, x: r.x, y: r.y, z: r.z, a: c.yaw, target: r.id }; }
  }
  private pay(r: Rider) {
    const stars = r.worst < 0.45 ? 3 : r.worst < 0.75 ? 2 : 1;
    const base = 30 + Math.min(this.stage, 900) * 0.45;
    const coins = Math.round(base * r.fare * (stars === 3 ? 1.5 : stars === 2 ? 1.2 : 1) * (this.leg.party ? 1.5 : 1) * (this.powers.double > 0 ? 2 : 1) * (1 + this.up("luck") * 0.06) * (r.mood < 0 ? 0.5 : 1));
    this.addCoins(coins);
    const st = this.stops.find((q) => q.info.id === this.cs.dock); if (st) st.coins += coins;
    this.legDelivered++; this.delivered++;
    this.popAt(r.x, r.y + 2.2, r.z, `+${coins}${stars === 3 ? " ★★★" : stars === 2 ? " ★★" : " ★"}`, stars === 3 ? "#ffd23a" : "#ffffff", stars === 3);
    sfx("fare", { delay: 0.05 }); if (stars === 3) sfx("star", { delay: 0.15 });
    this.combo++; this.comboT = 6;
  }
  addCoins(n: number) { this.coins += n; this.legCoins += n; this.opts.onCoins(this.coins); }

  // ---------------------------------------------------------------- powers, gusts, cinematic triggers
  private updatePowers(dt: number) {
    for (const k of POWERS) if (this.powers[k] > 0) { this.powers[k] = Math.max(0, this.powers[k] - dt); }
    for (const k of this.bombKinds) {
      const n = this.bombN.get(k) ?? 0;
      if (n < this.bombCap) { const t = (this.bombT.get(k) ?? 0) + dt; const need = bombOf(k).recharge; if (t >= need) { this.bombN.set(k, n + 1); this.bombT.set(k, 0); } else this.bombT.set(k, t); }
    }
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    this.flingCineT -= dt; this.bridgeCineT -= dt; this.whoaT -= dt;
  }
  givePower(p: PowerId) { this.powers[p] = POWER_SECS[p] * (1 + this.up("luck") * 0.05); this.ev({ k: "pickup", what: POWER_NAME[p], color: "#fff" }); sfx(p === "belt" ? "belt" : p === "shield" ? "shield" : p === "magnet" ? "magnet" : p === "slowmo" ? "slowmo" : "power"); }
  private events(dt: number) {
    if (this.mode !== "play") return;
    const c = this.cs;
    // wind gusts on stormy legs and high bridges
    const wind = this.leg.wind + (this.road.at(c.s, this.rp).br > 0.5 ? 0.25 : 0);
    if (wind > 0.05) {
      this.gustT -= dt;
      if (this.gustT <= 0) {
        this.gustT = 7 + this.R() * 7 / wind;
        const dir = this.R() < 0.5 ? -1 : 1;
        this.gustDir = dir; this.gustPh = -1.6; this.gustK = 2.2 + wind * 2.6;
        this.ev({ k: "warn", text: dir > 0 ? "Gust from the left! Ease off" : "Gust from the right! Ease off" }); sfx("warn", { gain: 0.5 });
      }
    }
    if (this.gustPh > -9) {
      const was = this.gustPh; this.gustPh += dt;
      const dir = this.gustDir, P = 1.8;
      if (was < 0 && this.gustPh >= 0) {
        this.snd("gust", c.x, c.z, 0.9);
        for (let i = 0; i < 14; i++) this.smoke.spawn(c.x - Math.cos(c.yaw) * dir * -14 + (Math.random() - 0.5) * 10, c.y + 2 + Math.random() * 3, c.z + Math.sin(c.yaw) * dir * -14 + (Math.random() - 0.5) * 10, -Math.cos(c.yaw) * dir * 14, 0, Math.sin(c.yaw) * dir * 14, 1.2, 1.2, 2.5, 0xffffff, 0.35);
      }
      if (this.gustPh >= 0 && this.gustPh < P) {
        this.gustA = dir * this.gustK * Math.sin((Math.PI * this.gustPh) / P) * (0.55 + 0.45 * clamp(Math.abs(c.v) / this.coachTop(), 0, 1));
        c.u += this.gustA * dt * 0.1;
      } else this.gustA = 0;
      if (this.gustPh >= P) { this.gustPh = -99; this.gustA = 0; }
    }
    // a sweeping look at long bridges
    if (!this.cine && this.bridgeCineT <= 0 && !this.autopilot && this.boss.on === false && this.act.raidersNear === 0) {
      const ahead = this.road.at(c.s + 30, this.rp2);
      if (ahead.br > 0.95 && Math.abs(ahead.k) < 0.008) { this.bridgeCineT = 70; this.cine = { kind: "bridge", t: 0, dur: 3.2, x: ahead.x, y: ahead.y, z: ahead.z, a: ahead.psi, target: -1 }; }
    }
  }

  // ---------------------------------------------------------------- camera
  private snapCamera() {
    const c = this.cs;
    this.camYaw = c.yaw;
    this.camPos.set(c.x - Math.sin(c.yaw) * 14, c.y + 9, c.z - Math.cos(c.yaw) * 14);
    this.camLook.set(c.x, c.y + 2, c.z);
  }
  private updateCamera(dt: number) {
    const c = this.cs, portrait = this.h > this.w * 1.05;
    // close enough to see every rider's face, high enough to read the road ahead
    const dist = (portrait ? 14 : 11) + Math.abs(c.v) * 0.1, height = (portrait ? 9.2 : 6.6) + Math.abs(c.v) * 0.04;
    // the chase: behind the coach, leaning into the bend ahead
    const ahead = this.road.at(c.s + 10 + Math.abs(c.v) * 0.8, this.rp2);
    let yawT = c.yaw * 0.65 + ahead.psi * 0.35;
    if (c.v < -0.5) yawT = c.yaw;
    let d = yawT - this.camYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.camYaw += d * Math.min(1, dt * 3.2);
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    const want = tV.set(c.x - fx * dist, c.y + height, c.z - fz * dist);
    const look = tV2.set(c.x + fx * 8, c.y + 2.2, c.z + fz * 8);
    let fov = (portrait ? 66 : 56) + Math.min(9, Math.abs(c.v) * 0.26), lerpK = Math.min(1, dt * 6);
    const ci = this.cine;
    if (ci) {
      const k = clamp(ci.t / ci.dur, 0, 1), e = k * k * (3 - 2 * k);
      switch (ci.kind) {
        case "crane": {
          // high above the departure town, swinging down behind the coach
          const a = ci.a + Math.PI * 0.9 - e * Math.PI * 0.9, r = lerp(70, dist, e), hgt = lerp(52, height, e);
          want.set(ci.x - Math.sin(a) * r, ci.y + hgt, ci.z - Math.cos(a) * r);
          look.set(lerp(ci.x + Math.sin(ci.a) * 30, c.x + fx * 8, e), lerp(ci.y + 4, c.y + 2.2, e), lerp(ci.z + Math.cos(ci.a) * 30, c.z + fz * 8, e));
          lerpK = 1; fov = lerp(55, fov, e);
          break;
        }
        case "stop": {
          // swing round to the kerb to watch the riders hop on and off
          const inK = Math.min(1, ci.t / 0.8), outK = Math.max(0, (ci.t - (ci.dur - 0.7)) / 0.7), m = inK * (1 - outK), mm = m * m * (3 - 2 * m);
          const sx = -Math.cos(ci.a), sz = Math.sin(ci.a), fx2 = Math.sin(ci.a), fz2 = Math.cos(ci.a);
          const side = tV3.set(c.x + sx * 13 + fx2 * 6, c.y + 4.5, c.z + sz * 13 + fz2 * 6);
          const lk = tV4.set(c.x + sx * 2.5 + fx2 * 1.5, c.y + 2.2, c.z + sz * 2.5 + fz2 * 1.5);
          want.lerp(side, mm); look.lerp(lk, mm); lerpK = 1;
          break;
        }
        case "fling": {
          const r = this.riders.list[ci.target];
          if (r && r.on) { ci.x = lerp(ci.x, r.x, Math.min(1, dt * 8)); ci.y = lerp(ci.y, r.y, Math.min(1, dt * 8)); ci.z = lerp(ci.z, r.z, Math.min(1, dt * 8)); }
          const a = ci.a + Math.PI / 2 + 0.5;
          want.set(ci.x - Math.sin(a) * 9, ci.y + 3, ci.z - Math.cos(a) * 9); look.set(ci.x, ci.y + 0.5, ci.z); lerpK = Math.min(1, dt * 10); fov = 52;
          break;
        }
        case "bridge": {
          const sx = -Math.cos(ci.a), sz = Math.sin(ci.a), fx2 = Math.sin(ci.a), fz2 = Math.cos(ci.a);
          want.set(ci.x + sx * 34 - fx2 * lerp(-20, 30, e), ci.y - 6 + e * 8, ci.z + sz * 34 - fz2 * lerp(-20, 30, e)); look.set(c.x, c.y + 1, c.z); lerpK = Math.min(1, dt * 4); fov = 50;
          break;
        }
        case "boss": case "bossDown": {
          const b = this.boss, bx = b.on || ci.kind === "bossDown" ? b.x : c.x, bz = b.on || ci.kind === "bossDown" ? b.z : c.z, by = b.on || ci.kind === "bossDown" ? b.wy : c.y;
          const a = ci.a + e * 1.6;
          want.set(bx - Math.sin(a) * 18, by + 7, bz - Math.cos(a) * 18); look.set(bx, by + 3, bz); lerpK = Math.min(1, dt * 5); fov = 54;
          break;
        }
        case "terminal": {
          const a = ci.a + e * 2.4;
          want.set(c.x - Math.sin(a) * 18, c.y + 7 + e * 6, c.z - Math.cos(a) * 18); look.set(c.x, c.y + 2.5, c.z); lerpK = Math.min(1, dt * 4); fov = 56;
          break;
        }
        case "attract": {
          const a = this.time * 0.12;
          want.set(c.x - Math.sin(c.yaw + Math.sin(a) * 1.1) * 18, c.y + 9 + Math.sin(a * 0.7) * 3, c.z - Math.cos(c.yaw + Math.sin(a) * 1.1) * 18); look.set(c.x + fx * 6, c.y + 2, c.z + fz * 6); lerpK = Math.min(1, dt * 2);
          break;
        }
      }
    }
    // stay above the land
    const gy = this.world.groundAt(want.x, want.z) + 2.5; if (want.y < gy) want.y = gy;
    this.camPos.lerp(want, lerpK); this.camLook.lerp(look, Math.min(1, lerpK * 1.3));
    this.fov += (fov - this.fov) * Math.min(1, dt * 3);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sh = this.shake * this.shake * 0.6;
    this.camera.position.set(this.camPos.x - this.origin.x + (Math.random() - 0.5) * sh, this.camPos.y + (Math.random() - 0.5) * sh, this.camPos.z - this.origin.z + (Math.random() - 0.5) * sh);
    this.camera.lookAt(this.camLook.x - this.origin.x, this.camLook.y, this.camLook.z - this.origin.z);
    this.world.follow(this.camPos, c.x, c.y, c.z, this.origin);
  }

  // ---------------------------------------------------------------- effects and sounds
  snd(k: CoachSfx, x: number, z: number, gain = 1, rate?: number) {
    if (this.mode === "attract") return;
    const dx = x - this.camPos.x, dz = z - this.camPos.z, d = Math.hypot(dx, dz);
    if (d > 260) return;
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    const pan = clamp(((dx * rx + dz * rz) / (d + 8)) * 1.3, -0.9, 0.9);
    sfx(k, { pan: -pan, gain: gain * clamp(1.15 - d / 220, 0.12, 1), rate });
  }
  popAt(x: number, y: number, z: number, text: string, color = "#ffffff", big = false) { const p = this.pops.find((q) => !q.on) ?? this.pops[0]; p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; }
  ev(e: GameEvent) { if (this.mode === "attract") return; this.opts.onEvent(e); }
  sparkBurst(x: number, y: number, z: number, col: number, n: number) { for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * 10, Math.random() * 6, (Math.random() - 0.5) * 10, 0.4 + Math.random() * 0.3, 0.5, 0.1, col, 1, 14, 0.5, 0, y - 1.5); }
  dust(x: number, y: number, z: number, n: number) { const col = new THREE.Color(this.plan.region.dirt).lerp(tC.set("#ffffff"), 0.4).getHex(); for (let i = 0; i < n; i++) this.smoke.spawn(x + (Math.random() - 0.5) * 3, y + 0.3, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 0.6 + Math.random(), (Math.random() - 0.5) * 3, 1 + Math.random() * 0.6, 1, 3, col, 0.5, 0, 0.8); }
  fireworks() {
    const c = this.cs, cols = [0xff3ab0, 0x2af0ff, 0xffd23a, 0x7aff6a, 0xff7a2a, 0xb06aff];
    for (let b = 0; b < 8; b++) {
      const x = c.x + (Math.random() - 0.5) * 50, y = c.y + 20 + Math.random() * 22, z = c.z + (Math.random() - 0.5) * 50, col = cols[b % cols.length];
      for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, e = Math.random() * 3.14, s = 9 + Math.random() * 6; this.fire.spawn(x, y, z, Math.cos(a) * Math.sin(e) * s, Math.cos(e) * s, Math.sin(a) * Math.sin(e) * s, 1.4 + Math.random(), 1.4, 0.3, col, 1, 6, 1.2); }
      for (let k = 0; k < 14; k++) this.chips.spawn(x, y, z, (Math.random() - 0.5) * 14, Math.random() * 8, (Math.random() - 0.5) * 14, 3, 0.5, 0.5, cols[k % cols.length], 1, 4, 0.6, 0, c.y);
    }
    sfx("firework", { delay: 0.2 }); sfx("cheer", { delay: 0.5 });
  }

  // ---------------------------------------------------------------- overlay (badges, stop signs, pops)
  private pj = { x: 0, y: 0, ok: false };
  drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, dpr = W / Math.max(1, this.w);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cam = this.camera, w = this.w, hh = this.h, o = this.origin;
    const PJ = this.pj, proj = (x: number, y: number, z: number) => { tV.set(x - o.x, y, z - o.z).project(cam); if (tV.z >= 1) return null; PJ.x = (tV.x * 0.5 + 0.5) * w; PJ.y = (-tV.y * 0.5 + 0.5) * hh; PJ.ok = Math.abs(tV.x) < 1.1 && Math.abs(tV.y) < 1.1; return PJ; };
    const cine = !!this.cine && this.cine.kind !== "stop";
    const font = (px: number) => `900 ${px}px system-ui, -apple-system, sans-serif`;
    // the next stop's sign floating over the bay
    if (!cine) {
      const nx = this.nextStop();
      if (nx) {
        const rp = this.road.at(nx.info.s, this.rp2), rx = -Math.cos(rp.psi), rz = Math.sin(rp.psi);
        const p = proj(rp.x + rx * (EDGE + 3.4), rp.y + 6.5, rp.z + rz * (EDGE + 3.4));
        if (p && p.ok) {
          const d = Math.max(0, Math.round(nx.info.s - this.cs.s)), term = nx.info.terminal, lab = term ? "T" : String(nx.info.label);
          c.save(); c.translate(p.x, p.y);
          c.fillStyle = term ? "#ffd23a" : "#3aff8a"; c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = 3;
          c.beginPath(); c.arc(0, 0, 15, 0, Math.PI * 2); c.fill(); c.stroke();
          c.fillStyle = "#0b1a24"; c.font = font(15); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(lab, 0, 1);
          c.font = font(12); c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(`${d} m`, 0, 27); c.fillStyle = "#fff"; c.fillText(`${d} m`, 0, 27);
          c.restore();
        }
      }
    }
    // riders: who gets off next, and who's about to fly
    if (!cine || this.cine?.kind === "stop") {
      const nx = this.nextStop();
      for (const r of this.riders.list) {
        if (!r.on || r.st !== "seat") continue;
        const off = nx && r.dest === nx.info.id;
        if (!off && r.stress < 0.5) continue;
        const p = proj(r.x, r.y + 2.1, r.z); if (!p || !p.ok) continue;
        if (r.stress >= 0.5) {
          const shake = (Math.random() - 0.5) * r.stress * 4;
          c.font = font(18); c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.7)";
          c.strokeText("!", p.x + shake, p.y); c.fillStyle = r.stress > 0.8 ? "#ff3a4a" : "#ffb02a"; c.fillText("!", p.x + shake, p.y);
        } else if (off) {
          c.fillStyle = "#3aff8a"; c.beginPath(); c.arc(p.x, p.y, 6.5, 0, Math.PI * 2); c.fill();
          c.fillStyle = "#0b1a24"; c.font = font(9); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(nx!.info.terminal ? "T" : String(nx!.info.label), p.x, p.y + 0.5);
        }
      }
    }
    // health over Rascals
    if (!cine) for (const r of this.act.raiders) {
      if (!r.on || r.wreck > 0 || r.hp >= r.max) continue;
      const p = proj(r.x, r.wy + 3, r.z); if (!p || !p.ok) continue;
      c.fillStyle = "rgba(10,12,24,.75)"; c.fillRect(p.x - 18, p.y - 1, 36, 6); c.fillStyle = "#ff5a5a"; c.fillRect(p.x - 17, p.y, (34 * r.hp) / r.max, 4);
    }
    // pops
    c.textBaseline = "alphabetic";
    for (const p of this.pops) {
      if (!p.on) continue;
      p.t += 1 / 60; if (p.t > 1.4) { p.on = false; continue; }
      const q = proj(p.x, p.y + p.t * 2.5, p.z); if (!q) continue;
      c.globalAlpha = Math.min(1, (1.4 - p.t) * 3); c.font = font(p.big ? 20 : 14); c.textAlign = "center"; c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.75)"; c.strokeText(p.text, q.x, q.y); c.fillStyle = p.color; c.fillText(p.text, q.x, q.y); c.globalAlpha = 1;
    }
  }
  nextStop() { for (const st of this.stops) if (st.state === "ahead" && !st.info.depart && !(st.info.terminal && !this.act.bossCleared)) return st; return null; }
  emitHud() {
    const c = this.cs, nx = this.nextStop();
    const powers: Hud["powers"] = []; for (const k of POWERS) if (this.powers[k] > 0) powers.push({ id: k, left: this.powers[k], secs: POWER_SECS[k] });
    let aboard = 0, getOff = 0;
    for (const r of this.riders.list) if (r.on && (r.st === "seat" || r.st === "board")) { aboard++; if (nx && r.dest === nx.info.id) getOff++; }
    const legStops = this.stops.filter((s) => !s.info.depart && s.info.leg === this.legI);
    this.opts.onHud({
      stage: this.stage, label: stageLabel(this.stage), route: this.plan.name, region: this.plan.region.name, mood: MOOD_NAME[this.mood], leg: this.legI + 1, legs: this.plan.legs.length,
      legTitle: this.leg.title, legKind: this.leg.kind, legColor: LEG_INFO[this.leg.kind].color,
      nextStop: nx ? (nx.info.terminal ? 0 : nx.info.label) : -1, stopDist: nx ? Math.max(0, Math.round(nx.info.s - c.s)) : -1, stopsLeft: legStops.filter((s) => s.state === "ahead").length,
      stopDots: legStops.map((s) => ({ done: s.state !== "ahead" && s.state !== "dock", leg: true })), aboard, seats: this.seats, getOff,
      coins: this.coins, lives: this.lives, maxLives: MAX_LIVES, hp: clamp(c.hp / c.max, 0, 1), drops: this.drops, speed: Math.round(Math.abs(c.v) * 3.6), reverse: c.v < -0.3, docking: c.dock >= 0,
      bomb: this.bombSel, bombN: this.bombN.get(this.bombSel) ?? 0, bombMax: this.bombCap, bombCharge: (this.bombT.get(this.bombSel) ?? 0) / bombOf(this.bombSel).recharge, bombKinds: this.bombKinds,
      gun: this.gun.name, powers, boss: this.boss.on ? { name: this.boss.name, hp: clamp(this.boss.hp / this.boss.max, 0, 1) } : null,
      timer: this.timer, mode: this.mode, cine: !!this.cine && this.cine.kind !== "attract" && this.cine.kind !== "stop", combo: this.combo, remix: this.plan.remix, stress: this.stressNow, raiders: this.act.raidersNear,
    });
  }
  startBossCine() { const b = this.boss; this.cine = { kind: "boss", t: 0, dur: 2.8, x: b.x, y: b.y, z: b.z, a: this.cs.yaw + 2.4, target: -1 }; }
  startBossDownCine() { const b = this.boss; this.cine = { kind: "bossDown", t: 0, dur: 2.6, x: b.x, y: b.y, z: b.z, a: this.cs.yaw - 2, target: -1 }; }

  // ---------------------------------------------------------------- the engine's hum
  private engineSound() {
    const ac = audio.ensure(); const out = audio.sfxOut;
    const on = (this.mode === "play" || this.mode === "intro" || this.mode === "stageEnd") && !audio.isMuted && this.running;
    if (!on || !ac || !out) { this.engineOff(); return; }
    if (!this.engine) {
      try {
        const osc = ac.createOscillator(), osc2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
        osc.type = "sawtooth"; osc2.type = "square"; f.type = "lowpass"; f.frequency.value = 380; f.Q.value = 4; g.gain.value = 0;
        osc.connect(f); osc2.connect(f); f.connect(g); g.connect(out); osc.start(); osc2.start();
        this.engine = { osc, osc2, g, f };
      } catch { return; }
    }
    const sp = Math.abs(this.cs.v), top = this.coachTop(), gear = Math.min(3, Math.floor((sp / top) * 4)), rpm = ((sp / top) * 4 - gear) * 0.6 + 0.35 + gear * 0.05;
    const f0 = (this.cm.hover ? 70 : 30) + rpm * 46 + this.ctl.gas * 6, t = ac.currentTime;
    this.engine.osc.frequency.setTargetAtTime(f0, t, 0.06); this.engine.osc2.frequency.setTargetAtTime(f0 * (this.cm.hover ? 2.01 : 0.5), t, 0.06);
    this.engine.f.frequency.setTargetAtTime(260 + rpm * 620 + this.ctl.gas * 120, t, 0.08);
    this.engine.g.gain.setTargetAtTime(this.mode === "play" ? 0.03 + Math.min(1, sp / top) * 0.026 : 0.016, t, 0.12);
  }
  private engineOff() { if (!this.engine) return; const e = this.engine; this.engine = null; try { const ac = audio.ensure(); e.g.gain.setTargetAtTime(0, ac ? ac.currentTime : 0, 0.05); window.setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); e.g.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ } }

  // ---------------------------------------------------------------- input
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    const d = Math.min(2, window.devicePixelRatio || 1); this.overlay.width = Math.round(this.w * d); this.overlay.height = Math.round(this.h * d);
  }
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (this.mode === "attract") return;
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(k)) e.preventDefault();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down && !e.repeat) {
      if (k === "q" || k === "e") this.act.dropBomb();
      else if (k === "x" || k === "Tab") this.cycleBomb();
      else if (k === "h") this.horn();
    }
  };
  horn() { if (this.mode !== "play") return; sfx("horn"); this.act.honk(); }
  setSteer(x: number) { this.steerIn = clamp(x, -1, 1); }

  dispose() {
    this.stop(); this.gov.dispose(); this.music.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.world.dispose(); this.riders.dispose(); this.act.dispose();
    for (const s of [this.smoke, this.fire, this.sparks, this.chips]) s.dispose();
    for (const m of [this.coachBody, this.coachGlow, this.turret, ...this.wheels]) if (m) m.geometry.dispose();
    this.bodyMat.dispose(); this.glowMat.dispose(); this.vmat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") { const w = window as unknown as Record<string, unknown>; delete w.__coach; delete w.__coachKit; }
  }
  // used by the art and clip scripts
  get stopsInfo(): StopInfo[] { return this.stops.map((s) => s.info); }
  bossName() { return BOSS_NAME[this.plan.region.boss]; }
  static regionCount = REGIONS.length;
  static rnd = (a: number, b: number) => hash2(a, b);
  static pickOf = pick;
}
