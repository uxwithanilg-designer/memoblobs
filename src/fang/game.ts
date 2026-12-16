// Sunfang Run: the game. A runner sprints along a cliff path over the void with the Sunfang colossus at their heels:
// swipe (or arrow keys) left and right to change lanes and to turn at the corners, up to jump, down to slide. The wrist
// gun fires by itself at foes ahead; bombs blast traps and foes out of the path; powers (magnet, shield, boost, wings,
// double coins, slow time) come from orbs on the path or the POWER button. Hitting a trap costs a heart and lets the
// colossus close in; out of hearts and it catches you, and the leg starts again. Each stage is a chain of legs (cliff
// runs, trap gauntlets, mine-cart descents, zip-lines, river rapids, rope bridges, ambushes, crumbling halls, glide
// canyons) that ends with a boss chase; then the sun gate, and the next stage starts by itself. The game saves at every
// shrine. The camera swoops, circles and cranes for the big moments.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import {
  BOMBS, LEG, POWERS, STAGES_PER_WORLD, bombOf, gunOf, heartsMax, powerOf, runnerOf,
  type BombId, type BossDef, type GunId, type LegKind, type PowerId, type RunnerId, type UpgradeId, type WorldDef,
} from "./data";
import { TWIST_NAME, stagePlan, type StagePlan } from "./stages";
import { Course, HALF, LANE, TILE, autoTurn, segY, type Item, type Seg } from "./track";
import { Pool, Shared, WorldKit, buildSeg, disposeSeg, rideOff, segWorld, type ItemView, type SegView } from "./builder";
import { buildScenery, type Scenery } from "./scenery";
import { ColossusRig, FoeRig, RunnerRig, type Move } from "./rigs";
import { BossRig } from "./bosses";
import { Debris, FLOOR, Fx, POINT_SCALE, Rings, Streaks, WeatherFx, weatherTextures } from "./fx";
import { forgetWorldTextures, glowTex, markTex, puffTex, ringTex, sparkTex } from "./kit";
import { RunSound, resetSfx, sfx, type Ride } from "./sound";
import type { Totals } from "./save";

export type Mode = "attract" | "intro" | "run" | "caught" | "clear";
export type CamMode = "classic" | "close" | "high";
export interface Hud {
  mode: Mode; hearts: number; heartCap: number; coins: number; gems: number; stage: number; label: string; world: string; codename: string; twist: string;
  legI: number; legN: number; legKind: LegKind; legName: string; legT: number; boss: { name: string; hp: number; max: number } | null;
  chase: number; powers: { id: PowerId; t: number; dur: number }[]; bombs: number; bomb: BombId; gun: GunId; dist: number; combo: number; speed: number; ride: Ride;
}
export type GameEvent =
  | { type: "stage"; n: number; label: string; world: string; codename: string; twist: string; resumed: boolean; leg: number }
  | { type: "leg"; i: number; n: number; kind: LegKind; name: string; hint: string; col: string }
  | { type: "stageClear"; n: number; label: string; coins: number; gems: number; heart: boolean }
  | { type: "world"; name: string; blurb: string }
  | { type: "boss"; name: string; title: string }
  | { type: "bossDown"; name: string; coins: number }
  | { type: "hit"; hearts: number; why: string }
  | { type: "caught" }
  | { type: "power"; id: PowerId; free: boolean }
  | { type: "pickup"; what: "heart" | "bombs" | "gem" | "full"; n: number }
  | { type: "combo"; n: number; coins: number }
  | { type: "toast"; text: string; tone?: "good" | "bad" | "" }
  | { type: "flash"; color: string };
export interface GameOptions {
  stage: number; leg: number; coins: number; gems: number; hearts: number; runner: RunnerId; gun: GunId; bomb: BombId;
  bombs: Record<BombId, number>; powers: Record<PowerId, number>; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onGems: (n: number) => void; onHearts: (n: number) => void;
  onBombs: (b: Record<BombId, number>) => void; onPowers: (p: Record<PowerId, number>) => void; onCheckpoint: (stage: number, leg: number) => void;
  onTotals: (t: Partial<Totals>) => void; onBestRun: (m: number) => void;
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const GRAV = 27, TRAIL = 200, TRAIL_STEP = 0.45;
const COL = { white: new THREE.Color("#FFFFFF"), gold: new THREE.Color("#FFD23A"), dust: new THREE.Color("#D8C8A8"), smoke: new THREE.Color("#8A8A96"), red: new THREE.Color("#FF4A5A"), fire: new THREE.Color("#FF7A2A"), ice: new THREE.Color("#9AE8FF"), bolt: new THREE.Color("#BFD8FF"), gem: new THREE.Color("#5AF2FF"), heart: new THREE.Color("#FF4A6A"), green: new THREE.Color("#5AF29A") };
const tmpC = new THREE.Color();

interface Hazard { on: boolean; kind: "rock" | "slam" | "wave" | "beam" | "fire" | "bolt" | "bomb"; at: number; lanes: number; warn: number; live: number; t: number; mesh: THREE.Object3D | null; hit: boolean }
interface Dart { on: boolean; at: number; v: number; y: number; mesh: THREE.Mesh }
interface Minion { rig: FoeRig; at: number; v: number; hp: number; alive: boolean; t: number }
interface Flyer { on: boolean; pool: 0 | 1; slot: number; x: number; y: number; z: number; t: number }
interface Thrown { on: boolean; kind: BombId; t: number; dur: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; at: number; boss: boolean; mesh: THREE.Mesh }

export class Game {
  private host: HTMLElement; private opts: GameOptions; private quality: Quality; private pr: number; private gov: FrameGovernor; private lite: boolean; private phone: boolean;
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera: THREE.PerspectiveCamera;
  private hemi: THREE.HemisphereLight; private key: THREE.DirectionalLight; private fog: THREE.Fog;
  private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D; private w = 1; private h2 = 1; private dpr = 1;
  private running = false; private raf = 0; private last = 0; t = 0; private ts = 1; private slowT = 0; private slowK = 1;
  // effects
  private puffs: Fx; private glows: Fx; private sparks: Fx; private rings: Rings; private debris: Debris; private streaks: Streaks; private weather: WeatherFx;
  private shared: Shared; private coinPool: Pool; private gemPool: Pool;
  private marks: THREE.Mesh[] = []; private rocks: THREE.Mesh[] = []; private fronts: THREE.Mesh[] = []; private beamMesh: THREE.Mesh;
  private dartMat: THREE.MeshStandardMaterial; private dartGeo: THREE.BufferGeometry; private bombGeo: THREE.BufferGeometry; private bombMat: THREE.MeshStandardMaterial;
  private shieldBubble: THREE.Mesh; private rockGeo: THREE.BufferGeometry; private rockMat: THREE.Material;
  // world
  private world: WorldDef | null = null; private scen: Scenery | null = null; private kits = new Map<string, WorldKit>();
  private course!: Course; private views = new Map<number, SegView>(); private frontier: Seg[] = []; private behind: Seg[] = [];
  private cur!: Seg; plan!: StagePlan;
  // runner
  private rig: RunnerRig; private runnerId: RunnerId;
  private u = 0; private v = 0; private h = 0; private vy = 0; private lane = 0; private ride = 0; private slideT = 0; private air = false; private airT = 0;
  private speed = 0; private odo = 0; private runDist = 0; private queued = 0; private turnLock = 0;
  private yaw = 0; private visYaw = 0; private camYaw = 0; private phase = 0; private stepPhase = 0; private shootT = 0; private throwT = 0;
  private stumbleT = 0; private inv = 0; private fallT = 0; private falling = false; private lean = 0;
  hearts = 3; private coins = 0; private gems = 0; private coinFrac = 0; private combo = 0;
  private gunT = 0; private pw: Record<PowerId, number>; private pwDur: Record<PowerId, number>;
  // chase
  private colossus: ColossusRig; private chaseD = 26; private chaseT = 26; private trail = new Float32Array(TRAIL * 4); private trailN = 0; private trailHead = 0; private trailAcc = 0; private gait = 0; private roar = 0; private beatT = 0;
  // boss
  private boss: { rig: BossRig; def: BossDef; hp: number; max: number; d: number; atkT: number; stage: number; intro: number; dead: boolean } | null = null; private bossDone = -1;
  private hazards: Hazard[] = []; private darts: Dart[] = []; private minions: Minion[] = []; private flying: Flyer[] = []; private thrown: Thrown[] = [];
  // flow
  mode: Mode = "attract"; stage = 1; legI = 0; private lastStage = 0; private lastLeg = -1; private modeT = 0; private resumed = false; private quiet = false; private held: GameEvent[] = [];
  private hudT = 0; private totals: Partial<Totals> = {}; private totalsT = 0;
  // camera
  camMode: CamMode = "classic"; private cam = new THREE.Vector3(0, 6, -10); private look = new THREE.Vector3(); private shake = 0; private fovBase = 60; private fovKick = 0;
  private reveal = 0; private revealAt = new THREE.Vector3();
  // dev / clips
  bot = false; god = false; camHold = false;
  private sound = new RunSound();
  private pops: { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }[] = [];
  private font = "system-ui, sans-serif";
  // scratch
  private P = { x: 0, y: 0, z: 0 }; private P2 = { x: 0, y: 0, z: 0 }; private V = new THREE.Vector3(); private V2 = new THREE.Vector3(); private V3 = new THREE.Vector3();
  private ahead = { seg: null as Seg | null, u: 0 };

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.lite = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "sf-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "sf-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((s) => { this.renderer.setPixelRatio(this.pr * s); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 3400);
    this.fog = new THREE.Fog("#C8D8F0", 60, 340); this.scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight("#DDE8FF", "#7A6A5A", 1); this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight("#FFFFFF", 2); this.scene.add(this.key, this.key.target);
    if (this.renderer.shadowMap.enabled) {
      this.key.castShadow = true; const s = this.key.shadow, n = this.quality === "high" ? 2048 : 1024; s.mapSize.set(n, n);
      s.camera.near = 1; s.camera.far = 140; s.camera.left = -30; s.camera.right = 30; s.camera.top = 30; s.camera.bottom = -30; s.bias = -0.0005; s.normalBias = 0.04;
    }
    const tex = weatherTextures({ puff: puffTex(), glow: glowTex(), spark: sparkTex() });
    this.puffs = new Fx(this.scene, puffTex(), this.lite ? 380 : 760, false);
    this.glows = new Fx(this.scene, glowTex(), this.lite ? 380 : 760, true);
    this.sparks = new Fx(this.scene, sparkTex(), this.lite ? 200 : 400, true);
    this.rings = new Rings(this.scene, ringTex(), 28);
    this.debris = new Debris(this.scene, this.lite ? 60 : 120, this.lite);
    this.streaks = new Streaks(this.scene, 600);
    this.weather = new WeatherFx(this.scene, tex, this.lite ? 140 : 280);
    this.shared = new Shared(this.lite);
    this.coinPool = new Pool(this.shared.coinGeo, this.shared.coinMat, this.lite ? 700 : 1100); this.scene.add(this.coinPool.mesh);
    this.gemPool = new Pool(this.shared.gemGeo, this.shared.gemMat, 80); this.scene.add(this.gemPool.mesh);
    // hazard visuals: warning marks, falling rocks, shock fronts, the beam
    const markMat = new THREE.MeshBasicMaterial({ map: markTex(), color: "#FF3A3A", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mg = new THREE.PlaneGeometry(1.9, 1.9); mg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(mg, markMat); m.visible = false; m.renderOrder = 4; this.scene.add(m); this.marks.push(m); }
    this.rockGeo = new THREE.IcosahedronGeometry(0.9, 0); this.rockMat = this.lite ? new THREE.MeshLambertMaterial({ color: "#7A6A5A" }) : new THREE.MeshStandardMaterial({ color: "#7A6A5A", roughness: 0.9, flatShading: true });
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(this.rockGeo, this.rockMat); m.visible = false; m.castShadow = true; this.scene.add(m); this.rocks.push(m); }
    const fg = new THREE.BoxGeometry(6.6, 0.5, 0.5);
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: "#FFD23A", toneMapped: false, transparent: true, opacity: 0.9 })); m.visible = false; this.scene.add(m); this.fronts.push(m); }
    const bg = new THREE.PlaneGeometry(1.7, 34); bg.rotateX(-Math.PI / 2); bg.translate(0, 0, 17);
    this.beamMesh = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: "#FF3A5A", transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.beamMesh.visible = false; this.scene.add(this.beamMesh);
    this.dartGeo = new THREE.ConeGeometry(0.08, 0.7, 5); this.dartGeo.rotateX(Math.PI / 2);
    this.dartMat = new THREE.MeshStandardMaterial({ color: "#E8D2A2", emissive: "#5A3A1A", roughness: 0.5 });
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(this.dartGeo, this.dartMat); m.visible = false; this.scene.add(m); this.darts.push({ on: false, at: 0, v: 0, y: 0, mesh: m }); }
    this.bombGeo = new THREE.SphereGeometry(0.26, 10, 8); this.bombMat = new THREE.MeshStandardMaterial({ color: "#2A2A30", emissive: "#FF5A1A", emissiveIntensity: 0.4, roughness: 0.4 });
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(this.bombGeo, this.bombMat); m.visible = false; this.scene.add(m); this.thrown.push({ on: false, kind: "clay", t: 0, dur: 0.6, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, at: 0, boss: false, mesh: m }); }
    for (let i = 0; i < 12; i++) this.hazards.push({ on: false, kind: "rock", at: 0, lanes: 0, warn: 0, live: 0, t: 0, mesh: null, hit: false });
    for (let i = 0; i < 60; i++) this.flying.push({ on: false, pool: 0, slot: -1, x: 0, y: 0, z: 0, t: 0 });
    for (let i = 0; i < 30; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    this.shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), new THREE.MeshBasicMaterial({ color: "#5AB8FF", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.shieldBubble.visible = false; this.scene.add(this.shieldBubble);
    // runner and the colossus
    this.runnerId = opts.runner;
    this.rig = new RunnerRig(runnerOf(opts.runner), this.lite); this.scene.add(this.rig.group);
    this.colossus = new ColossusRig(this.lite); this.scene.add(this.colossus.group);
    this.pw = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
    this.pwDur = Object.fromEntries(POWERS.map((p) => [p.id, p.dur])) as Record<PowerId, number>;
    this.coins = opts.coins; this.gems = opts.gems; this.hearts = clamp(opts.hearts, 1, this.heartCap);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    const lf = getComputedStyle(host).getPropertyValue("--font-lilita").trim(); if (lf) this.font = lf + ", system-ui, sans-serif";
    if (process.env.NODE_ENV !== "production") (window as unknown as { __fang: Game }).__fang = this;
  }

  // ---------------------------------------------------------------- setup helpers
  private up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get heartCap() { return heartsMax(this.up("hearts"), this.runnerId); }
  private emit(e: GameEvent) {
    if (this.quiet && (e.type === "stage" || e.type === "leg" || e.type === "boss")) { if (e.type === "stage") this.held = []; this.held.push(e); return; }
    this.opts.onEvent(e);
  }
  setLoadout(o: { runner: RunnerId; gun: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>; upgrades: Record<UpgradeId, number> }) {
    this.opts.gun = o.gun; this.opts.bomb = o.bomb; this.opts.bombs = o.bombs; this.opts.powers = o.powers; this.opts.upgrades = o.upgrades;
    if (o.runner !== this.runnerId) { this.runnerId = o.runner; this.rig.dispose(); this.rig = new RunnerRig(runnerOf(o.runner), this.lite); this.scene.add(this.rig.group); }
    this.hearts = Math.min(this.hearts, this.heartCap);
  }
  setCoins(n: number) { this.coins = n; }
  setGems(n: number) { this.gems = n; }
  setHearts(n: number) { this.hearts = clamp(n, 1, this.heartCap); }
  private addCoins(n: number) {
    const mult = (this.pw.double > 0 ? 2 : 1) * (1 + 0.1 * this.up("coins")) * (this.runnerId === "rhea" ? 1.25 : 1);
    this.coinFrac += n * mult; const whole = Math.floor(this.coinFrac); if (whole <= 0) return; this.coinFrac -= whole;
    this.coins += whole; this.opts.onCoins(this.coins); this.tally("coins", whole);
  }
  private tally(k: keyof Totals, n = 1) { this.totals[k] = (this.totals[k] ?? 0) + n; }
  private flushTotals() { if (Object.keys(this.totals).length) { this.opts.onTotals(this.totals); this.totals = {}; } }
  private pop(x: number, y: number, z: number, text: string, color: string, big = false) { for (const p of this.pops) if (!p.on) { p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; return; } }
  private slow(k: number, dur: number) { this.slowK = Math.min(this.slowK, k); this.slowT = Math.max(this.slowT, dur); }

  // ---------------------------------------------------------------- world, kits, course
  private kitFor(w: WorldDef) { let k = this.kits.get(w.id); if (!k) { k = new WorldKit(w, this.lite); this.kits.set(w.id, k); } return k; }
  private setWorld(w: WorldDef, plan: StagePlan) {
    const changed = this.world?.id !== w.id;
    if (changed) {
      this.scen?.dispose(); this.scen = buildScenery(w, this.course, this.lite, () => sfx("thunder", { gain: 0.6 + Math.random() * 0.4, pan: Math.random() * 2 - 1 }));
      this.scene.add(this.scen.group); this.world = w;
      // drop kits of worlds no segment uses any more
      for (const [id, k] of this.kits) if (id !== w.id && k.users <= 0) { k.dispose(); this.kits.delete(id); forgetWorldTextures(id); }
    }
    this.applyLight(plan);
  }
  private applyLight(plan: StagePlan) {
    const w = plan.world, night = plan.night ? 1 : 0, fogT = plan.twist === "fog" ? 0.45 : 1;
    this.fog.color.set(w.fog); if (night) this.fog.color.lerp(tmpC.set("#1A2040"), 0.75);
    this.fog.near = w.fogNear * fogT; this.fog.far = w.fogFar * fogT;
    this.hemi.color.set(w.hemi[0]); this.hemi.groundColor.set(w.hemi[1]); this.hemi.intensity = w.hemi[2] * (night ? 0.55 : 1);
    this.key.color.set(w.key[0]); this.key.intensity = w.key[1] * (night ? 0.35 : 1);
    this.renderer.toneMappingExposure = w.exposure * (night ? 1.15 : 1);
    this.scen?.setNight(night);
    if (this.scen) this.key.position.copy(this.scen.keyDir).multiplyScalar(60);
    this.weather.set(plan.weather, this.cam.x, this.cam.y, this.cam.z);
  }
  private disposeCourse() {
    for (const v of this.views.values()) this.dropView(v);
    this.views.clear(); this.frontier = []; this.behind = [];
    for (const m of this.minions) m.rig.dispose(); this.minions = [];
    for (const hz of this.hazards) this.endHazard(hz);
    for (const d of this.darts) { d.on = false; d.mesh.visible = false; }
    for (const f of this.flying) if (f.on) { f.on = false; (f.pool ? this.gemPool : this.coinPool).release(f.slot); }
    for (const tb of this.thrown) { tb.on = false; tb.mesh.visible = false; }
    if (this.boss) { this.boss.rig.dispose(); this.boss = null; }
  }
  private dropView(v: SegView) { disposeSeg(v, this.coinPool, this.gemPool); v.kit.users--; }
  private build(s: Seg) {
    const plan = stagePlan(s.stage), kit = this.kitFor(plan.world);
    const v = buildSeg(s, kit, this.shared, this.coinPool, this.gemPool); kit.users++;
    this.scene.add(v.group); this.views.set(s.id, v);
    if (s.gen) this.frontier.push(s);
  }
  /** a fresh course from the start of a leg (new stage, resume, or after being caught) */
  private newCourse(stage: number, leg: number) {
    this.disposeCourse();
    this.course = new Course((n) => stagePlan(n));
    this.stage = stage; this.legI = leg; this.plan = stagePlan(stage);
    const s = this.course.begin(stage, leg, 0, 0, 0, 0);
    this.cur = s; this.build(s);
    this.setWorld(this.plan.world, this.plan);
    for (let i = 0; i < 6; i++) this.growAhead(true);
    this.u = 4; this.v = 0; this.h = 0; this.vy = 0; this.lane = 0; this.ride = 0; this.slideT = 0; this.air = false; this.queued = 0;
    this.yaw = 0; this.visYaw = 0; this.camYaw = 0; this.odo = 0; this.trailN = 0; this.trailHead = 0; this.trailAcc = 0;
    this.chaseD = 9; this.chaseT = 26; this.stumbleT = 0; this.inv = 0; this.falling = false; this.speed = 0;
    for (const k of Object.keys(this.pw) as PowerId[]) this.pw[k] = 0;
    this.course.bossDown = false; this.bossDone = -1;
    this.lastStage = stage; this.lastLeg = leg;
    this.weather.set(this.plan.weather, 0, 0, 0);
    this.placeRunner(0);
    this.placeCamera(true);
  }
  /** grow one frontier segment that is close enough ahead (one per frame keeps frames smooth) */
  private growAhead(force = false) {
    let best: Seg | null = null, bestD = 1e9;
    for (let i = this.frontier.length - 1; i >= 0; i--) {
      const f = this.frontier[i];
      if (!f.gen || !this.views.has(f.id)) { this.frontier.splice(i, 1); continue; }
      let d = f.len, tees = 0, s: Seg | null = f.parent;
      if (f === this.cur) d = f.len - this.u;
      else {
        while (s && s !== this.cur) { d += s.len; if (s.end === "T") tees++; s = s.parent; }
        if (!s) { this.frontier.splice(i, 1); continue; }
        d += this.cur.len - this.u; if (this.cur.end === "T") tees++;
      }
      const lim = tees === 0 ? 190 : tees === 1 ? 95 : 0;
      if (d < lim && d < bestD) { best = f; bestD = d; }
    }
    if (!best) return false;
    const idx = this.frontier.indexOf(best); if (idx >= 0) this.frontier.splice(idx, 1);
    for (const ns of this.course.grow(best)) this.build(ns);
    void force;
    return true;
  }
  /** dispose a segment and everything that grows from it */
  private dropTree(s: Seg | null) {
    if (!s) return;
    const st: Seg[] = [s];
    while (st.length) { const x = st.pop()!; const v = this.views.get(x.id); if (v) { this.dropView(v); this.views.delete(x.id); } if (x.next) st.push(x.next); if (x.alt) st.push(x.alt); }
  }
  /** move on to the next segment (straight on, or turned) */
  private enter(next: Seg, turn: number) {
    const prev = this.cur, other = prev.next === next ? prev.alt : prev.next;
    if (other && other !== next) this.dropTree(other);
    prev.next = next; prev.alt = null;
    this.behind.push(prev);
    while (this.behind.length > 2) { const old = this.behind.shift()!; const v = this.views.get(old.id); if (v) { this.dropView(v); this.views.delete(old.id); } this.course.forget(old.id); }
    this.cur = next;
    if (turn !== 0) { this.yaw += turn > 0 ? -Math.PI / 2 : Math.PI / 2; sfx("turn", { pan: turn * 0.4 }); this.turnLock = 0.15; }
    this.queued = 0;
    this.onSegment();
  }
  /** a new segment: a new leg or a new stage? */
  private onSegment() {
    const s = this.cur;
    if (s.stage !== this.lastStage) {
      const prevN = this.lastStage;
      this.lastStage = s.stage; this.lastLeg = s.leg;
      this.stageClear(prevN);
      this.stage = s.stage; this.legI = s.leg; this.plan = stagePlan(s.stage);
      const newWorld = this.plan.world.id !== this.world?.id;
      if (newWorld) { this.emit({ type: "world", name: this.plan.world.name, blurb: this.plan.world.blurb }); this.emit({ type: "flash", color: "#FFF6D2" }); sfx("world"); }
      this.setWorld(this.plan.world, this.plan);
      this.course.bossDown = false;
      this.opts.onCheckpoint(this.stage, 0);
      this.announceStage(false);
      this.announceLeg();
    } else if (s.leg !== this.lastLeg) {
      this.lastLeg = s.leg; this.legI = s.leg;
      this.opts.onCheckpoint(this.stage, this.legI);
      sfx("shrine"); this.announceLeg();
    }
  }
  private announceStage(resumed: boolean) {
    const p = this.plan;
    this.emit({ type: "stage", n: p.n, label: p.label, world: p.world.name, codename: p.codename, twist: TWIST_NAME[p.twist], resumed, leg: this.legI });
  }
  private announceLeg() {
    const p = this.plan, l = p.legs[this.legI]; if (!l) return;
    this.emit({ type: "leg", i: this.legI, n: p.legs.length, kind: l.kind, name: l.name, hint: LEG[l.kind].hint, col: LEG[l.kind].col });
  }
  private stageClear(n: number) {
    const coins = 150 + n * 6, gems = n % 5 === 0 ? 1 : 0, heart = this.hearts < this.heartCap;
    this.addCoins(coins / ((this.pw.double > 0 ? 2 : 1) * (1 + 0.1 * this.up("coins")) * (this.runnerId === "rhea" ? 1.25 : 1)));
    if (gems) { this.gems += gems; this.opts.onGems(this.gems); this.tally("gems", gems); }
    if (heart) { this.hearts++; this.opts.onHearts(this.hearts); }
    this.tally("stages");
    this.emit({ type: "stageClear", n, label: stagePlan(n).label, coins, gems, heart });
    sfx("stage_clear");
    this.mode = "clear"; this.modeT = 0; this.slow(0.6, 1.2);
    if (this.boss) { this.boss.rig.dispose(); this.boss = null; }
    for (const m of this.minions) m.rig.dispose(); this.minions = [];
    this.chaseD = Math.max(this.chaseD, 30);
  }

  // ---------------------------------------------------------------- public flow
  /** the home screen: the runner waits at the start of the saved leg, the camera circles */
  attract(stage: number, leg: number) {
    this.quiet = true; this.held = [];
    this.newCourse(stage, leg);
    this.mode = "attract"; this.modeT = 0; this.resumed = leg > 0 || stage > 1;
    this.sound.off();
  }
  play() {
    this.quiet = false; this.held = [];
    this.mode = "intro"; this.modeT = 0; this.runDist = 0; this.combo = 0;
    this.announceStage(this.resumed); this.announceLeg();
    this.opts.onCheckpoint(this.stage, this.legI);
    sfx("roar", { delay: 0.3 }); this.roar = 1;
  }
  restartLeg() { const s = this.stage, l = this.legI; this.newCourse(s, l); this.resumed = true; this.play(); }
  /** swipe / key input */
  input(dir: "left" | "right" | "up" | "down") {
    if (this.mode !== "run" && this.mode !== "clear") { if (this.mode === "intro" && this.modeT > 1.2) this.mode = "run"; else return; }
    if (dir === "up") this.jump();
    else if (dir === "down") this.slide();
    else this.side(dir === "left" ? -1 : 1);
  }
  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    if (!this.running) return;
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") { this.input("left"); e.preventDefault(); }
    else if (k === "arrowright" || k === "d") { this.input("right"); e.preventDefault(); }
    else if (k === "arrowup" || k === "w" || k === " ") { this.input("up"); e.preventDefault(); }
    else if (k === "arrowdown" || k === "s" || k === "shift") { this.input("down"); e.preventDefault(); }
    else if (k === "b" || k === "e") this.throwBomb();
    else if (k === "q" || k === "f") this.useStored();
    else if (k === "c") this.cycleCam();
  };
  cycleCam() { this.camMode = this.camMode === "classic" ? "close" : this.camMode === "close" ? "high" : "classic"; sfx("tap"); return this.camMode; }
  private riding() { return this.cur.kind === "zip" || this.cur.kind === "glide"; }
  private jump() {
    if (this.riding() || this.falling) return;
    if (this.air && this.h > 0.05) return;
    const hi = this.runnerId === "tiko" ? 10.6 : 9.6;
    this.vy = hi; this.air = true; this.airT = 0; this.slideT = 0;
    sfx("jump", { rate: 0.95 + Math.random() * 0.1 });
    this.puffs.burst(this.P.x, this.P.y + 0.1, this.P.z, 5, 1.6, 0.5, 0.8, COL.dust, { grav: -0.5, drag: 2, grow: 1.2, alpha: 0.5 });
  }
  private slide() {
    if (this.riding() || this.falling) return;
    if (this.air) { this.vy = Math.min(this.vy, -14); }
    this.slideT = 0.72; sfx("slide");
  }
  private side(d: number) {
    // near a corner a swipe turns; otherwise it changes lanes
    const c = this.cur, win = c.len - HALF - 10 - this.speed * 0.22;
    if (c.end !== "S" && !autoTurn(c.kind) && this.u > win && (c.end === "T" || c.turn === d)) {
      this.queued = d;
      if (this.u >= c.len - 2.2) this.doTurn(d);
      return;
    }
    const nl = clamp(this.lane + d, -1, 1);
    if (nl !== this.lane) { this.lane = nl; sfx("swish", { pan: d * 0.5, rate: 0.95 + Math.random() * 0.1 }); }
    else { this.shake = Math.max(this.shake, 0.15); }
  }
  private doTurn(d: number) {
    const c = this.cur; let next: Seg | null = null;
    if (c.end === "T") next = d < 0 ? c.next : c.alt; else next = c.next;
    if (!next) return false;
    const a = this.u - c.len, u2 = d > 0 ? this.v : -this.v, v2 = d > 0 ? -a : a;
    this.u = u2; this.v = v2; this.lane = Math.abs(v2) > 1.4 ? Math.sign(v2) : 0;
    this.enter(next, d);
    return true;
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.sound.off(); }
  private tick = (now: number) => {
    if (!this.running) return; this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.frame(dt);
    this.renderer.render(this.scene, this.camera);
  };
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h2 = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h2, false);
    const a = this.w / this.h2; this.camera.aspect = a; this.fovBase = a < 1 ? 64 + clamp((1 - a) / 0.5, 0, 1) * 10 : 58; this.camera.fov = this.fovBase; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(2, pixelRatioFor(this.quality) * 1.1);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h2 * this.dpr);
    POINT_SCALE.value = (this.h2 * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  }

  frame(dt0: number) {
    if (this.slowT > 0) { this.slowT -= dt0; if (this.slowT <= 0) this.slowK = 1; }
    const tsTarget = this.slowK * (this.pw.slowmo > 0 ? 0.68 : 1) * (this.boss && this.boss.intro > 0 ? 0.45 : 1);
    this.ts = damp(this.ts, tsTarget, 10, dt0);
    const dt = dt0 * this.ts;
    this.t += dt; this.modeT += dt0;
    this.shared.uTime.value = this.t;
    switch (this.mode) {
      case "attract": this.attractFrame(dt); break;
      case "intro": this.runFrame(dt, true); if (this.modeT > 2.3) this.mode = "run"; break;
      case "run": this.runFrame(dt, false); break;
      case "clear": this.runFrame(dt, false); if (this.modeT > 2.8) this.mode = "run"; break;
      case "caught": this.caughtFrame(dt, dt0); break;
    }
    // powers tick in real time
    for (const k of Object.keys(this.pw) as PowerId[]) if (this.pw[k] > 0) { this.pw[k] = Math.max(0, this.pw[k] - dt0); if (this.pw[k] === 0) this.powerOff(k); }
    this.updateFx(dt, dt0);
    this.updateCamera(dt0);
    this.scen?.update(dt, this.t, this.camera, this.P.y);
    this.weather.update(dt, this.t, this.cam.x, this.cam.y, this.cam.z);
    if (this.scen && this.scen.flash > 0) { this.hemi.intensity = this.plan.world.hemi[2] * (this.plan.night ? 0.55 : 1) + this.scen.flash * 1.6; }
    this.drawOverlay(dt0);
    this.hudT -= dt0; if (this.hudT <= 0) { this.hudT = 0.1; this.opts.onHud(this.hud()); }
    this.totalsT -= dt0; if (this.totalsT <= 0) { this.totalsT = 4; this.flushTotals(); }
  }
  private attractFrame(dt: number) {
    this.speed = 0; this.phase += dt;
    this.placeRunner(dt);
    this.rig.pose({ move: "idle", phase: 0, air: 0, lean: 0, shoot: 0, throwT: 0, speed: 0, t: this.t }, dt);
    this.chaseD = damp(this.chaseD, 9, 2, dt);
    this.placeColossus(dt, 0);
    this.sound.off();
  }
  private caughtFrame(dt: number, dt0: number) {
    this.speed = damp(this.speed, 0, 4, dt);
    this.chaseD = damp(this.chaseD, 1.2, 3, dt);
    this.roar = Math.max(this.roar, 0.8);
    this.placeRunner(dt);
    this.rig.pose({ move: "caught", phase: this.phase, air: 0, lean: 0, shoot: 0, throwT: 0, speed: 0, t: this.t }, dt);
    this.placeColossus(dt, 6);
    this.sound.update(false, 0, "off", this.t);
    if (this.modeT > 2.4) {
      // back to the start of this leg, hearts refilled
      this.hearts = this.heartCap; this.opts.onHearts(this.hearts);
      this.newCourse(this.stage, this.legI); this.resumed = true;
      this.mode = "intro"; this.modeT = 0; this.announceLeg(); sfx("revive");
    }
    void dt0;
  }

  // ---------------------------------------------------------------- the run
  private runFrame(dt: number, intro: boolean) {
    const c0 = this.cur, plan = stagePlan(c0.stage);
    // speed: ramps over the stage, a breath after the sun gate, boosts, stumbles
    const legIdx = c0.leg, legs = plan.legs; let done = 0, total = 0;
    for (let i = 0; i < legs.length; i++) { total += legs[i].len; if (i < legIdx) done += legs[i].len; }
    const prog = clamp((done + c0.legU + this.u) / Math.max(1, total), 0, 1);
    let target = plan.speed0 + (plan.speedMax - plan.speed0) * prog;
    if (c0.kind === "cart") target *= 1.12; else if (c0.kind === "zip") target *= 1.25; else if (c0.kind === "glide") target *= 1.15; else if (c0.kind === "river") target *= 1.05;
    if (this.pw.boost > 0) target *= 1.6;
    if (this.stumbleT > 0) target *= 0.7;
    if (intro) target = this.modeT < 0.9 ? 0 : target * clamp((this.modeT - 0.9) / 0.8, 0, 1);
    this.speed = damp(this.speed, target, intro ? 3 : 1.6, dt);
    if (this.bot) this.botThink();
    const du = this.speed * dt;
    this.u += du; this.odo += du; this.runDist += du; this.tally("metres", du);
    // lanes
    const lspd = this.cur.kind === "cart" ? 10 : this.runnerId === "tiko" ? 17 : 14;
    const tv = this.lane * LANE, dv = clamp(tv - this.v, -lspd * dt, lspd * dt);
    this.lean = damp(this.lean, dv / Math.max(0.001, dt) / lspd, 10, dt);
    this.v += dv;
    // corners
    this.turnLock = Math.max(0, this.turnLock - dt);
    const c = this.cur;
    if (c.end === "S") { if (this.u >= c.len && c.next) { this.u -= c.len; this.enter(c.next, 0); } }
    else if (this.u >= c.len - 1.8) {
      const auto = autoTurn(c.kind) || this.pw.boost > 0 || this.pw.wings > 0 || this.god && this.bot;
      if (this.queued && this.u >= c.len - 1.8) this.doTurn(this.queued);
      else if (auto) this.doTurn(c.end === "T" ? (Math.random() < 0.5 ? -1 : 1) : c.turn);
      else if (this.u >= c.len + 1.3) { this.damage("You missed the turn!", null); this.doTurn(c.end === "T" ? -1 : c.turn); }
    }
    // vertical: jumping, sliding, riding the zip-line or gliding, falling into a gap
    const ridingNow = this.riding() && this.u > 1 && this.u < this.cur.len - 4;
    this.ride = damp(this.ride, ridingNow ? rideOff(this.cur) : 0, ridingNow ? 6 : 9, dt);
    const winged = this.pw.wings > 0 && !this.riding();
    const solid = this.solidUnder();
    if (this.air || this.falling || winged) {
      if (winged) { this.h = damp(this.h, 3.6, 4, dt); this.vy = 0; this.air = this.h > 0.1; }
      else { this.vy -= GRAV * dt; this.h += this.vy * dt; this.airT += dt; }
      if (!winged && this.h <= 0 && this.vy <= 0) {
        if (solid || this.falling === false && this.pw.boost > 0) { if (this.air) { sfx("land", { gain: 0.8 }); this.puffs.burst(this.P.x, this.P.y + 0.05, this.P.z, 6, 2, 0.5, 0.8, COL.dust, { grav: -0.4, drag: 2.5, grow: 1.4, alpha: 0.45 }); } this.h = 0; this.vy = 0; this.air = false; this.falling = false; }
        else { this.falling = true; this.air = true; }
      }
    } else if (!solid && !ridingNow && this.ride < 0.3 && this.pw.boost <= 0) { this.falling = true; this.air = true; this.vy = 0; }
    if (this.falling && this.h < -2.6) this.fell();
    this.slideT = Math.max(0, this.slideT - dt);
    this.stumbleT = Math.max(0, this.stumbleT - dt); this.inv = Math.max(0, this.inv - dt);
    // the world ahead
    this.updateItems(dt);
    this.updateCoins(dt);
    this.updateHazards(dt);
    this.updateBoss(dt);
    this.updateGun(dt);
    this.growAhead();
    // the chase
    this.chaseT = this.boss || this.riding() ? 70 : 26;
    const back = 1.1 + 0.25 * this.up("chase");
    this.chaseD = this.chaseD < this.chaseT ? Math.min(this.chaseT, this.chaseD + back * dt) : damp(this.chaseD, this.chaseT, 1, dt);
    if (this.chaseD < 7) { this.beatT -= dt; if (this.beatT <= 0) { this.beatT = 0.75; sfx("heartbeat", { gain: clamp((7 - this.chaseD) / 5, 0.3, 1) }); } }
    this.placeRunner(dt);
    this.poseRunner(dt);
    this.placeColossus(dt, this.speed);
    const ride: Ride = this.cur.kind === "cart" ? "cart" : this.cur.kind === "river" ? "river" : this.cur.kind === "zip" ? "zip" : this.cur.kind === "glide" || winged ? "glide" : "run";
    this.sound.update(true, this.speed, ride, this.t);
  }
  /** is there floor under the runner (a slab in this lane, a corner, or the trap's crumbling tile still up)? */
  private solidUnder() {
    const s = this.cur, u = this.u;
    if (s.kind === "zip" || s.kind === "glide") return u < 2.5 || u > s.len - 3.5;
    if (u < HALF || u >= s.len - HALF) return true;
    const t = Math.floor((u - HALF) / TILE); if (t < 0 || t >= s.holes.length) return true;
    const m = s.holes[t]; if (!m) return true;
    // the runner needs the floor under their middle
    const bit = this.v < -1 ? 1 : this.v > 1 ? 4 : 2;
    if (s.kind === "river") return true;
    return !(m & bit);
  }
  private runnerMask() { let m = 0; const a = this.v - 0.32, b = this.v + 0.32; if (a < -1) m |= 1; if (b > -1 && a < 1) m |= 2; if (b > 1) m |= 4; return m; }
  private fell() {
    this.falling = false; this.air = false; this.h = 0; this.vy = 0;
    sfx("fall"); this.tally("falls");
    // put the runner back on the next solid floor ahead
    const s = this.cur; let u = this.u;
    for (let k = 0; k < 6; k++) { u += 2; const t = Math.floor((u - HALF) / TILE); if (u >= s.len - HALF || t < 0 || t >= s.holes.length || !(s.holes[t] & (this.v < -1 ? 1 : this.v > 1 ? 4 : 2))) break; }
    this.u = Math.min(u + 1, s.len - 0.5);
    this.damage("You fell!", null, true);
  }
  /** a hit: a heart gone (unless shielded), a stumble, the colossus closes in */
  private damage(why: string, iv: ItemView | null, fall = false) {
    if (iv) this.breakItem(iv, true);
    if (this.god) return;
    if (!fall && (this.inv > 0 || this.pw.boost > 0 || this.pw.wings > 0)) return;
    if (!fall && this.pw.shield > 0) { this.pw.shield = Math.max(0, this.pw.shield - 4); sfx("shield_hit"); this.rings.add(this.P.x, this.P.y + 1, this.P.z, 0.6, 2.4, 0.3, COL.ice); return; }
    this.hearts--; this.opts.onHearts(this.hearts > 0 ? this.hearts : this.heartCap); this.combo = 0;
    this.stumbleT = 0.7; this.inv = 1.4; this.shake = 0.6; this.chaseD = Math.min(this.chaseD, 3.2); this.roar = 1;
    sfx("ouch"); sfx("stumble"); sfx("heart_lost", { delay: 0.1 }); sfx("roar", { delay: 0.15, gain: 0.7 });
    this.emit({ type: "hit", hearts: Math.max(0, this.hearts), why });
    this.emit({ type: "flash", color: "#FF3A4A" });
    if (this.hearts <= 0) { this.mode = "caught"; this.modeT = 0; this.emit({ type: "caught" }); sfx("caught"); this.slow(0.5, 1.2); this.opts.onBestRun(this.runDist); }
  }
  private breakItem(iv: ItemView, hit: boolean) {
    const it = iv.item; if (!it.alive) return;
    it.alive = false; it.hit = hit;
    this.itemWorld(iv, this.P2);
    const kit = this.views.get(this.cur.id)?.kit, base = kit ? tmpC.set(kit.w.path.trim) : COL.dust;
    const k = it.kind === "fire" ? 0 : it.kind === "bar" && it.style % 2 ? 1 : 2;
    this.debris.burst(k, this.P2.x, this.P2.y + 0.8, this.P2.z, it.kind === "fire" ? 0 : 10, 7, base, 0.8);
    this.puffs.burst(this.P2.x, this.P2.y + 0.6, this.P2.z, 8, 3, 0.8, 1.6, COL.dust, { grav: -0.3, drag: 2, grow: 1.6, alpha: 0.6 });
    iv.obj.visible = false;
    sfx(it.kind === "guardian" || it.kind === "totem" || it.kind === "block" ? "shatter" : it.kind === "flyer" ? "squawk" : "hit", { pan: this.panOf(this.P2.x, this.P2.z) });
  }
  private itemWorld(iv: ItemView, out: { x: number; y: number; z: number }) { iv.obj.getWorldPosition(this.V3); out.x = this.V3.x; out.y = this.V3.y; out.z = this.V3.z; return out; }
  private panOf(x: number, z: number) { const yx = Math.sin(this.camYaw), yz = Math.cos(this.camYaw), dx = x - this.cam.x, dz = z - this.cam.z; return clamp((dx * -yz + dz * yx) / 14, -1, 1); }

  // ---------------------------------------------------------------- traps, foes, pickups
  private updateItems(dt: number) {
    const s = this.cur, mask = this.runnerMask(), sliding = this.slideT > 0, hEff = this.h;
    const views = [this.views.get(s.id), s.next ? this.views.get(s.next.id) : undefined, s.alt ? this.views.get(s.alt.id) : undefined];
    for (let vi = 0; vi < views.length; vi++) {
      const view = views[vi]; if (!view) continue;
      const here = vi === 0, off = here ? 0 : s.len - this.u + 0;
      for (const iv of view.items) {
        const it = iv.item;
        // distance ahead of the runner along the path
        const d = here ? it.u - this.u : off + it.u;
        if (d > 70 || d < -12) { if (it.kind === "raider" && it.du !== 0 && here === false) continue; if (d < -12) continue; continue; }
        this.animItem(iv, d, dt, here);
        if (!it.alive || !here) continue;
        const near = Math.abs(d) < it.len / 2 + 0.45;
        switch (it.kind) {
          case "bar": if (near && hEff < 0.78) this.damage("Tripped on a beam!", iv); else this.passed(iv, d, hEff > 0.7 && hEff < 1.25); break;
          case "gate": if (near && !sliding && hEff < 2.6) this.damage("Slide under the gates!", iv); else this.passed(iv, d, sliding); break;
          case "blade": if (near && (it.high ? !sliding : hEff < 0.75)) this.damage(it.high ? "Slide under the blades!" : "Jump the saws!", iv); else this.passed(iv, d, false); break;
          case "fire": if (near && (it.lanes & mask) && hEff < 2.4) this.damage("Burned!", iv); else this.passed(iv, d, false); break;
          case "block": if (near && (it.lanes & mask) && (it.tall || hEff < 1.05)) this.damage("Crashed into stone!", iv); else this.passed(iv, d, false); break;
          case "boulder": if (Math.abs(d) < 1.6 && Math.abs(it.v - this.v) < 1.3 && hEff < 1.8) this.damage("Flattened by a boulder!", iv); break;
          case "guardian": if (Math.abs(d) < 1.0 && Math.abs(it.v - this.v) < 1.1 && hEff < 2.0) this.damage(`${this.world?.foes.guardian ?? "A guardian"} got you!`, iv); break;
          case "flyer": if (Math.abs(d) < 0.9 && Math.abs(it.v - this.v) < 1.0 && !sliding) this.damage(`${this.world?.foes.flyer ?? "A flyer"} hit you!`, iv); break;
          case "raider": if (it.du > 0 && Math.abs(d) < 1.0 && Math.abs(it.v - this.v) < 1.0 && hEff < 1.8) this.damage(`${this.world?.foes.raider ?? "A raider"} knocked you!`, iv); break;
          case "power": if (Math.abs(d) < 1.1 && Math.abs(it.v - this.v) < 1.3 && hEff < 2.6) { this.collect(iv); this.powerOn(it.power ?? "magnet", true); } break;
          case "heart": if (Math.abs(d) < 1.1 && Math.abs(it.v - this.v) < 1.3 && hEff < 2.6) { this.collect(iv); this.getHeart(); } break;
          case "bombs": if (Math.abs(d) < 1.1 && Math.abs(it.v - this.v) < 1.3 && hEff < 2.0) { this.collect(iv); this.getBombs(); } break;
          case "ring": if (Math.abs(d) < 0.9 && Math.abs(it.v - this.v) < 1.5) { this.collect(iv); sfx("ring"); this.addCoins(10); this.combo++; this.rings.add(this.P.x, this.P.y + 1.2, this.P.z, 0.8, 3, 0.35, COL.gold); this.speed += 1.5; } break;
          default: break;
        }
      }
    }
  }
  /** an obstacle went by without a hit: combos (and the odd near-miss slow-motion) */
  private passed(iv: ItemView, d: number, close: boolean) {
    const it = iv.item; if (it.hit || d > -0.8) return;
    it.hit = true;
    if (!(it.lanes & this.runnerMask()) && it.kind !== "gate" && it.kind !== "bar" && it.kind !== "blade") return;
    this.combo++;
    if (close && this.slowT <= 0 && Math.random() < 0.3 && this.mode === "run") { this.slow(0.45, 0.35); this.fovKick = 6; sfx("near"); }
    if (this.combo > 0 && this.combo % 10 === 0) { const bonus = 10 + this.combo; this.addCoins(bonus); this.emit({ type: "combo", n: this.combo, coins: bonus }); sfx("combo"); }
  }
  private collect(iv: ItemView) {
    iv.item.alive = false; iv.obj.visible = false;
    this.itemWorld(iv, this.P2);
    this.glows.burst(this.P2.x, this.P2.y, this.P2.z, 14, 4, 0.5, 0.5, COL.white, { drag: 3 });
    this.rings.add(this.P2.x, this.P2.y, this.P2.z, 0.4, 2, 0.3, COL.white);
  }
  private getHeart() {
    if (this.hearts < this.heartCap) { this.hearts++; this.opts.onHearts(this.hearts); sfx("heart"); this.emit({ type: "pickup", what: "heart", n: this.hearts }); }
    else { this.addCoins(50); sfx("coins"); this.emit({ type: "pickup", what: "full", n: 50 }); }
  }
  private getBombs() {
    const pool: BombId[] = ["clay", "clay", "fire", "frost", "thunder", "cluster", "smoke"], id = pool[Math.floor(Math.random() * pool.length)];
    this.opts.bombs = { ...this.opts.bombs, [id]: (this.opts.bombs[id] ?? 0) + 1 };
    if ((this.opts.bombs[this.opts.bomb] ?? 0) <= 0) this.opts.bomb = id;
    this.opts.onBombs(this.opts.bombs); sfx("crate");
    this.emit({ type: "pickup", what: "bombs", n: 1 });
    this.emit({ type: "toast", text: `+1 ${bombOf(id).name}`, tone: "good" });
  }
  private animItem(iv: ItemView, d: number, dt: number, here: boolean) {
    const it = iv.item, t = this.t; it.t += dt;
    switch (it.kind) {
      case "blade": if (it.high) iv.parts[0].rotation.z = Math.sin(t * 2.6 + it.phase) * 1.05; else for (const p of iv.parts) p.rotation.x += dt * 16; if (here && Math.abs(d) < 14 && it.alive && Math.random() < dt * 2) sfx(it.high ? "blade" : "saw", { gap: 0.6 }); break;
      case "fire": for (let k = 0; k < iv.parts.length; k++) { const p = iv.parts[k]; p.scale.set(1 + Math.sin(t * 17 + k) * 0.08, 0.85 + Math.sin(t * 23 + k * 2) * 0.18, 1); }
        if (it.alive && d < 40 && Math.random() < dt * 14) { this.itemWorld(iv, this.P2); const lv = [-2, 0, 2].filter((_, i) => it.lanes & (1 << i)); const l = lv[Math.floor(Math.random() * lv.length)] ?? 0; this.V.set(-l, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yawSeg(iv)); this.glows.spawn(this.P2.x + this.V.x, this.P2.y + 1, this.P2.z + this.V.z, (Math.random() - 0.5), 3 + Math.random() * 2, (Math.random() - 0.5), 0.5, 0.9, COL.fire, { grow: -0.8, drag: 1 }); }
        if (here && Math.abs(d) < 12 && it.alive) sfx("fire", { gap: 0.9 }); break;
      case "boulder": if (it.alive && here && d < 55) { it.u -= 10 * dt; iv.obj.position.z = it.u; iv.parts[0].rotation.x -= dt * 10; if (Math.random() < dt * 2) sfx("boulder", { gap: 1.2 }); if (it.u < 2) { it.alive = false; iv.obj.visible = false; } } break;
      case "crumble": if (it.alive && here && d < 15 && it.t > 0 && it.du === 0) { it.du = 1; it.t = 0; sfx("crumble"); }
        if (it.du === 1) {
          if (it.t < 0.45) { for (const l of iv.lanes) l.position.y = -0.25 + Math.sin(t * 60) * 0.04; }
          else {
            if (it.alive) { it.alive = false; const tt = Math.floor((it.u - HALF) / TILE); const seg = iv.obj.parent ? this.segOfView(iv) : null; if (seg && tt >= 0 && tt < seg.holes.length) seg.holes[tt] |= it.lanes; this.itemWorld(iv, this.P2); this.debris.burst(2, this.P2.x, this.P2.y, this.P2.z, 8, 4, tmpC.set(this.world?.path.trim ?? "#8A7A6A"), 0.9); }
            it.dv += GRAV * dt * 0.6; for (const l of iv.lanes) { l.position.y -= it.dv * dt; l.rotation.x += dt * 0.6; }
            if (it.t > 3) iv.obj.visible = false;
          }
        }
        break;
      case "guardian": if (it.alive && iv.rig) { const act = d < 30 && d > -2; if (act && here) { it.u -= 1.5 * dt; iv.obj.position.z = it.u; } iv.rig.animate(t, it.phase, d < 4 && d > 0 ? Math.min(1, (4 - d) / 3) : 0); } break;
      case "flyer": if (it.alive && iv.rig) { iv.rig.animate(t, it.phase, 0); iv.obj.position.y = segY(this.segOfView(iv) ?? this.cur, it.u) - (this.segOfView(iv)?.y ?? 0) + rideOff(this.segOfView(iv) ?? this.cur) + 1.55 + Math.sin(t * 3 + it.phase) * 0.25; if (here && d < 26 && d > 0) { it.u -= 4 * dt; iv.obj.position.z = it.u; } } break;
      case "totem": if (it.alive && iv.rig) { it.dv -= dt; iv.rig.animate(t, it.phase, it.dv < 0.4 ? 1 : 0); if (here && d > 8 && d < 38 && it.dv <= 0) { it.dv = 1.8; this.fireDart(d); } } break;
      case "raider": this.raider(iv, d, dt, here); break;
      case "power": case "heart": { const o = iv.parts[0]; o.rotation.y += dt * 2.4; iv.obj.position.y += Math.sin(t * 3 + it.phase) * 0.004; if (iv.parts[1]) iv.parts[1].rotation.z += dt * 1.5; if (it.alive && Math.random() < dt * 4) { this.itemWorld(iv, this.P2); this.sparks.spawn(this.P2.x + (Math.random() - 0.5), this.P2.y + (Math.random() - 0.5), this.P2.z + (Math.random() - 0.5), 0, 0.6, 0, 0.6, 0.35, it.kind === "heart" ? COL.heart : COL.white); } break; }
      default: break;
    }
  }
  private segOfView(iv: ItemView): Seg | null { for (const v of [this.views.get(this.cur.id), this.cur.next && this.views.get(this.cur.next.id), this.cur.alt && this.views.get(this.cur.alt.id)]) if (v && v.items.includes(iv)) return v.seg; return null; }
  private yawSeg(iv: ItemView) { return iv.obj.parent ? iv.obj.parent.rotation.y : 0; }
  private raider(iv: ItemView, d: number, dt: number, here: boolean) {
    const it = iv.item; if (!it.alive || !iv.rig) return;
    // a raider leaps onto the path ahead, runs backwards in front of you throwing bombs, then leaps off
    if (it.du === 0 && here && d < 34) { it.du = 1; it.t = 0; iv.obj.visible = true; it.v = it.side * LANE; sfx("whoosh"); }
    if (it.du > 0) {
      if (!here) { iv.obj.visible = false; it.alive = false; return; }
      it.u = Math.min(this.cur.len - 4, this.u + 12 - Math.min(1, it.t) * 1.5);
      const jump = Math.max(0, 1 - it.t * 2);
      iv.obj.position.set(-it.v + -it.side * jump * 3, segY(this.cur, it.u) - this.cur.y + Math.sin(Math.min(1, it.t * 2) * Math.PI) * 1.5, it.u);
      iv.rig.animate(this.t, it.phase, it.dv > 1.6 ? 1 : 0);
      it.dv += dt;
      if (it.dv > 2.1 && it.t > 0.8) { it.dv = 0; const lane = this.lane; this.addHazard("bomb", this.odo + 7 + Math.random() * 3, 1 << (lane + 1), 1.0, 0.2); sfx("throw", { pan: this.panOf(iv.obj.position.x, iv.obj.position.z) }); }
      if (it.t > 9) { it.alive = false; iv.obj.visible = false; }
    }
    void d;
  }
  private fireDart(d: number) {
    const dart = this.darts.find((x) => !x.on); if (!dart) return;
    dart.on = true; dart.at = this.odo + d; dart.v = this.lane * LANE; dart.y = 1.0; dart.mesh.visible = true;
    sfx("dart", { gain: 0.8 });
  }

  // ---------------------------------------------------------------- coins
  private updateCoins(dt: number) {
    const s = this.cur, view = this.views.get(s.id); if (!view) return;
    const magnet = this.pw.magnet > 0 || this.pw.wings > 0 || this.pw.boost > 0;
    const mr = 1 + 0.15 * this.up("magnet");
    const ro = rideOff(s), hc = this.h + 0.9 - (this.riding() ? 0 : 0);
    for (let i = 0; i < s.coins.length; i++) {
      const c = s.coins[i]; if (c.taken) continue;
      const du = c.u - this.u; if (du > 12 || du < -2) continue;
      const dv = c.v - this.v, dy = c.y - hc + (ro - this.ride);
      const grab = Math.abs(du) < 0.9 && Math.abs(dv) < 0.9 && Math.abs(dy) < 1.3;
      const pull = magnet && Math.abs(du) < 9 * mr && Math.abs(dv) < 6;
      if (!grab && !pull) continue;
      c.taken = true;
      const pool: 0 | 1 = c.gem ? 1 : 0, slot = c.gem ? view.gemSlot[i] : view.coinSlot[i];
      if (c.gem) view.gemSlot[i] = -1; else view.coinSlot[i] = -1;
      if (grab) { (pool ? this.gemPool : this.coinPool).release(slot); this.gotCoin(c.gem); }
      else { const f = this.flying.find((x) => !x.on); segWorld(s, c.u, c.v, this.P2); if (f) { f.on = true; f.pool = pool; f.slot = slot; f.x = this.P2.x; f.y = this.P2.y + ro + c.y; f.z = this.P2.z; f.t = 0; } else { (pool ? this.gemPool : this.coinPool).release(slot); this.gotCoin(c.gem); } }
    }
    for (const f of this.flying) {
      if (!f.on) continue;
      f.t += dt; const k = Math.min(1, f.t * 5);
      f.x += (this.P.x - f.x) * k; f.y += (this.P.y + 1 - f.y) * k; f.z += (this.P.z - f.z) * k;
      (f.pool ? this.gemPool : this.coinPool).set(f.slot, f.x, f.y, f.z, 1 - f.t * 2);
      if (f.t > 0.28) { f.on = false; (f.pool ? this.gemPool : this.coinPool).release(f.slot); this.gotCoin(f.pool === 1); }
    }
  }
  private gotCoin(gem: boolean) {
    if (gem) { this.gems++; this.opts.onGems(this.gems); this.tally("gems"); sfx("gem"); this.emit({ type: "pickup", what: "gem", n: this.gems }); this.sparks.burst(this.P.x, this.P.y + 1.2, this.P.z, 10, 3, 0.5, 0.5, COL.gem); return; }
    this.addCoins(1); sfx("coin", { rate: 0.95 + Math.random() * 0.15, gap: 0.04 });
    if (Math.random() < 0.5) this.sparks.spawn(this.P.x, this.P.y + 1.1, this.P.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, 0.35, 0.4, COL.gold);
  }

  // ---------------------------------------------------------------- powers
  private durOf(id: PowerId) {
    const base = powerOf(id).dur, r = this.runnerId;
    const up = id === "magnet" ? this.up("magnet") : id === "shield" ? this.up("shield") : id === "boost" ? this.up("boost") : id === "wings" ? this.up("wings") : 0;
    const perk = (r === "lumi" && (id === "magnet" || id === "wings")) || (r === "finn" && (id === "shield" || id === "boost")) ? 1.3 : 1;
    return base * (1 + 0.15 * up) * perk;
  }
  private powerOn(id: PowerId, free: boolean) {
    const d = this.durOf(id); this.pw[id] = d; this.pwDur[id] = d;
    sfx(id === "magnet" ? "magnet" : id === "shield" ? "shield" : id === "boost" ? "boost" : id === "wings" ? "wings" : id === "double" ? "double" : "slowmo");
    this.emit({ type: "power", id, free });
    if (id === "boost") { this.fovKick = 10; this.rig.setGlow("#FFB03A"); }
    if (id === "wings") { this.air = true; }
    this.rings.add(this.P.x, this.P.y + 1, this.P.z, 0.6, 3.2, 0.4, tmpC.set(powerOf(id).col));
  }
  private powerOff(id: PowerId) { if (id === "boost") this.rig.setGlow("#7AF2FF"); if (id === "wings") { this.air = true; this.vy = 0; } }
  /** the POWER button: use a stored power (the one given, or the first you have) */
  useStored(id?: PowerId): PowerId | null {
    if (this.mode !== "run" && this.mode !== "clear") return null;
    const order: PowerId[] = id ? [id] : ["shield", "boost", "magnet", "wings", "double", "slowmo"];
    for (const p of order) {
      if ((this.opts.powers[p] ?? 0) > 0 && this.pw[p] <= 0) {
        if (p === "wings" && this.riding()) continue;
        this.opts.powers = { ...this.opts.powers, [p]: this.opts.powers[p] - 1 }; this.opts.onPowers(this.opts.powers);
        this.powerOn(p, false); return p;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- the wrist gun
  private updateGun(dt: number) {
    this.shootT = Math.max(0, this.shootT - dt * 2.5);
    this.throwT = Math.max(0, this.throwT - dt * 2.2);
    const g = gunOf(this.opts.gun), rate = g.rate * (this.runnerId === "jax" ? 1.25 : 1);
    this.gunT -= dt; if (this.gunT > 0) return;
    const dmg = g.dmg * (1 + 0.12 * this.up("gun"));
    // targets: foes ahead in range (this segment and the next), minions, the boss
    let best: ItemView | null = null, bestD = g.range, bestM: Minion | null = null;
    const s = this.cur;
    const views = [this.views.get(s.id), s.next ? this.views.get(s.next.id) : undefined];
    for (let vi = 0; vi < views.length; vi++) {
      const view = views[vi]; if (!view) continue;
      for (const iv of view.items) {
        const it = iv.item; if (!it.alive) continue;
        if (it.kind !== "guardian" && it.kind !== "totem" && it.kind !== "flyer" && !(it.kind === "raider" && it.du > 0)) continue;
        const d = vi === 0 ? it.u - this.u : s.len - this.u + it.u;
        if (d > 1.2 && d < bestD) { best = iv; bestD = d; }
      }
    }
    for (const m of this.minions) { const d = m.at - this.odo; if (m.alive && d > 1.2 && d < bestD) { bestM = m; best = null; bestD = d; } }
    const bossOk = this.boss && !this.boss.dead && this.boss.intro <= 0 && this.boss.d < g.range + 10;
    if (!best && !bestM && !bossOk) { this.gunT = 0.05; return; }
    this.gunT = 1 / rate;
    this.shootT = 1;
    this.rig.muzzle.getWorldPosition(this.V);
    if (best) this.itemWorld(best, this.P2); else if (bestM) { bestM.rig.group.getWorldPosition(this.V2); this.P2.x = this.V2.x; this.P2.y = this.V2.y; this.P2.z = this.V2.z; }
    else if (this.boss) { this.boss.rig.core.getWorldPosition(this.V2); this.P2.x = this.V2.x; this.P2.y = this.V2.y; this.P2.z = this.V2.z; }
    const ty = best ? (best.item.kind === "flyer" ? 0 : best.item.kind === "totem" ? 1.8 : 1.3) : bestM ? 0 : 0;
    const col = tmpC.set(g.col), tx = this.P2.x, tY = this.P2.y + ty, tz = this.P2.z;
    switch (g.kind) {
      case "bullet": this.streaks.line(this.V.x, this.V.y, this.V.z, tx, tY, tz, col, 0.07); if (g.id === "twin") this.streaks.line(this.V.x, this.V.y + 0.12, this.V.z, tx, tY + 0.1, tz, col, 0.07); break;
      case "spread": for (let k = -2; k <= 2; k++) this.streaks.line(this.V.x, this.V.y, this.V.z, tx + k * 0.5, tY + Math.abs(k) * 0.1, tz + k * 0.3, col, 0.08); break;
      case "chain": this.streaks.bolt(this.V.x, this.V.y, this.V.z, tx, tY, tz, col, 0.18); break;
      case "rocket": this.streaks.line(this.V.x, this.V.y, this.V.z, tx, tY, tz, col, 0.16); this.boomAt(tx, tY, tz, 1.4, COL.fire); break;
      case "flame": for (let k = 0; k < 4; k++) { this.V2.set(tx - this.V.x, tY - this.V.y, tz - this.V.z).multiplyScalar(0.12 + Math.random() * 0.08); this.glows.spawn(this.V.x, this.V.y, this.V.z, this.V2.x * 9, this.V2.y * 9 + 1, this.V2.z * 9, 0.4, 0.7, COL.fire, { grow: 2, drag: 1.5 }); } break;
    }
    this.glows.spawn(this.V.x, this.V.y, this.V.z, 0, 0, 0, 0.06, 0.6, col);
    this.sparks.burst(tx, tY, tz, 4, 3, 0.25, 0.35, col);
    sfx(g.id === "spark" ? "spark" : g.id === "twin" ? "twin" : g.id === "scatter" ? "scatter" : g.id === "rifle" ? "rifle" : g.id === "arc" ? "arc" : g.id === "rocket" ? "rocket" : g.id === "flame" ? "flame" : "minigun", { gap: 0.05 });
    const total = g.kind === "spread" ? dmg * 3.5 : dmg;
    if (best) this.hurtItem(best, total); else if (bestM) this.hurtMinion(bestM, total);
    else if (this.boss) this.hurtBoss(total);
    // chain lightning and rockets reach more than one
    if (g.kind === "chain" || g.splash > 0) {
      let left = g.kind === "chain" ? 2 : 6;
      for (const view of views) { if (!view || left <= 0) continue; for (const iv of view.items) { if (iv === best || !iv.item.alive || left <= 0) continue; const k = iv.item.kind; if (k !== "guardian" && k !== "flyer" && k !== "totem" && k !== "raider") continue; this.itemWorld(iv, this.P); if (Math.hypot(this.P.x - tx, this.P.z - tz) < (g.kind === "chain" ? 9 : g.splash)) { if (g.kind === "chain") this.streaks.bolt(tx, tY, tz, this.P.x, this.P.y + 1.2, this.P.z, col, 0.18); this.hurtItem(iv, dmg * 0.7); left--; } } }
      this.placeRunner(0);
    }
  }
  private hurtItem(iv: ItemView, dmg: number) {
    const it = iv.item; it.hp -= dmg;
    if (it.hp <= 0) {
      this.breakItem(iv, false);
      this.tally("foes");
      const n = it.kind === "flyer" ? 3 : 8; this.addCoins(n);
      this.itemWorld(iv, this.P2); this.pop(this.P2.x, this.P2.y + 2, this.P2.z, `+${n}`, "#FFD23A");
      this.glows.burst(this.P2.x, this.P2.y + 1.2, this.P2.z, 10, 5, 0.4, 0.6, COL.gold, { drag: 3 });
    } else if (iv.rig) { iv.obj.scale.setScalar(1.08); window.setTimeout(() => iv.obj.scale.setScalar(1), 60); }
  }
  private hurtMinion(m: Minion, dmg: number) {
    m.hp -= dmg; if (m.hp > 0) return;
    m.alive = false; m.rig.group.getWorldPosition(this.V2);
    this.debris.burst(2, this.V2.x, this.V2.y, this.V2.z, 6, 5, COL.dust, 0.6); this.glows.burst(this.V2.x, this.V2.y, this.V2.z, 8, 4, 0.4, 0.6, COL.gold);
    m.rig.group.visible = false; sfx("squawk"); this.addCoins(3); this.tally("foes");
  }

  // ---------------------------------------------------------------- bombs
  throwBomb(): boolean {
    if (this.mode !== "run" && this.mode !== "clear") return false;
    let id = this.opts.bomb;
    if ((this.opts.bombs[id] ?? 0) <= 0) { const any = BOMBS.find((b) => (this.opts.bombs[b.id] ?? 0) > 0); if (!any) { this.emit({ type: "toast", text: "No bombs left · grab crates or buy more", tone: "bad" }); sfx("tap", { rate: 0.7 }); return false; } id = any.id; this.opts.bomb = id; }
    const tb = this.thrown.find((x) => !x.on); if (!tb) return false;
    this.opts.bombs = { ...this.opts.bombs, [id]: this.opts.bombs[id] - 1 }; this.opts.onBombs(this.opts.bombs);
    this.throwT = 1; sfx("throw");
    this.rig.hand.getWorldPosition(this.V);
    const boss = !!(this.boss && !this.boss.dead && this.boss.d < 40);
    const at = boss ? this.odo + this.boss!.d : this.odo + 15;
    if (boss) this.boss!.rig.core.getWorldPosition(this.V2); else { this.aheadPoint(15, this.lane * LANE, this.P2); this.V2.set(this.P2.x, this.P2.y, this.P2.z); }
    tb.on = true; tb.kind = id; tb.t = 0; tb.dur = boss ? 0.75 : 0.62; tb.x0 = this.V.x; tb.y0 = this.V.y; tb.z0 = this.V.z; tb.x1 = this.V2.x; tb.y1 = this.V2.y; tb.z1 = this.V2.z; tb.at = at; tb.boss = boss; tb.mesh.visible = true;
    return true;
  }
  private explode(tb: Thrown) {
    const b = bombOf(tb.kind), r = b.radius * (1 + 0.15 * this.up("bombs")) * (this.runnerId === "mara" ? 1.3 : 1), dmg = b.dmg * (1 + 0.15 * this.up("bombs"));
    const x = tb.x1, y = tb.y1, z = tb.z1, col = tmpC.set(b.col);
    if (tb.kind === "smoke") {
      this.chaseD = Math.max(this.chaseD, 40); this.inv = Math.max(this.inv, 3);
      for (let k = 0; k < 24; k++) this.puffs.spawn(x + (Math.random() - 0.5) * 6, y + Math.random() * 2, z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 2.5, 3, COL.smoke, { grow: 2, drag: 1, alpha: 0.7 });
      sfx("smoke"); this.emit({ type: "toast", text: "Smoke! The Sunfang lost your trail", tone: "good" }); return;
    }
    const blasts = tb.kind === "cluster" ? 5 : 1;
    for (let k = 0; k < blasts; k++) {
      const dd = k * 3.5; this.aheadPoint(tb.at - this.odo + dd, (k % 2 ? -1 : 1) * (k ? 2 : 0), this.P2);
      const bx = k ? this.P2.x : x, by = k ? this.P2.y : y, bz = k ? this.P2.z : z;
      this.boomAt(bx, by, bz, tb.kind === "cluster" ? 2.2 : 3.2, col);
      if (tb.kind === "frost") { this.debris.burst(0, bx, by + 0.5, bz, 14, 8, COL.ice, 0.7); }
      if (tb.kind === "thunder") this.streaks.bolt(bx, by + 24, bz, bx, by, bz, COL.bolt, 0.35);
    }
    sfx(tb.kind === "frost" ? "frost" : tb.kind === "thunder" ? "thunder" : tb.kind === "cluster" ? "cluster" : tb.kind === "fire" ? "boom_big" : "boom");
    this.shake = Math.max(this.shake, 0.4);
    // clear traps and hurt foes along the path near the blast
    const s = this.cur, views = [this.views.get(s.id), s.next ? this.views.get(s.next.id) : undefined];
    const atD = tb.at - this.odo, reach = r + (tb.kind === "cluster" ? 14 : 0);
    for (let vi = 0; vi < views.length; vi++) {
      const view = views[vi]; if (!view) continue;
      for (const iv of view.items) {
        const it = iv.item; if (!it.alive) continue;
        const d = vi === 0 ? it.u - this.u : s.len - this.u + it.u;
        if (Math.abs(d - atD) > reach && !(tb.kind === "thunder" && d > 0 && d < 40 && (it.kind === "guardian" || it.kind === "flyer" || it.kind === "totem" || it.kind === "raider"))) continue;
        if (it.kind === "power" || it.kind === "heart" || it.kind === "bombs" || it.kind === "ring" || it.kind === "crumble") continue;
        if (it.kind === "guardian" || it.kind === "flyer" || it.kind === "totem" || it.kind === "raider") { if (tb.kind === "thunder") { this.itemWorld(iv, this.P); this.streaks.bolt(this.P.x, this.P.y + 20, this.P.z, this.P.x, this.P.y + 1, this.P.z, COL.bolt, 0.3); } this.hurtItem(iv, dmg); }
        else { this.breakItem(iv, false); this.addCoins(2); }
      }
    }
    for (const m of this.minions) if (m.alive && Math.abs(m.at - tb.at) < reach + 4) this.hurtMinion(m, dmg);
    if (this.boss && !this.boss.dead && (tb.boss || Math.abs(this.boss.d - atD) < reach + 6)) this.hurtBoss(dmg * 1.4);
  }
  private boomAt(x: number, y: number, z: number, s: number, col: THREE.Color) {
    this.glows.burst(x, y + 0.6, z, 16, 7 * s * 0.4, 0.5, 1.4 * s * 0.5, col, { grow: 2, drag: 3 });
    this.glows.spawn(x, y + 0.8, z, 0, 0, 0, 0.25, 4 * s, COL.white, { grow: 3 });
    this.puffs.burst(x, y + 0.5, z, 12, 3.5, 1.4, 1.6 * s * 0.5, COL.smoke, { grav: -1, drag: 1.5, grow: 2, alpha: 0.75 });
    this.rings.add(x, y + 0.15, z, 0.5, 3 * s, 0.4, col, true);
    this.debris.burst(2, x, y + 0.4, z, 6, 7, COL.dust, 0.6);
  }

  // ---------------------------------------------------------------- hazards (boss attacks, raider bombs, darts)
  private addHazard(kind: Hazard["kind"], at: number, lanes: number, warn: number, live: number) {
    const hz = this.hazards.find((x) => !x.on); if (!hz) return;
    hz.on = true; hz.kind = kind; hz.at = at; hz.lanes = lanes; hz.warn = warn; hz.live = live; hz.t = 0; hz.hit = false; hz.mesh = null;
    if (kind === "slam" || kind === "wave") { const f = this.fronts.find((m) => !m.visible); if (f) { f.visible = true; (f.material as THREE.MeshBasicMaterial).color.set(kind === "slam" ? "#FFB03A" : "#7AE2FF"); hz.mesh = f; } }
    else if (kind === "beam") { hz.mesh = this.beamMesh; }
    else { const m = this.marks.find((x) => !x.visible); if (m) { m.visible = true; hz.mesh = m; } }
  }
  private endHazard(hz: Hazard) {
    if (hz.mesh) { hz.mesh.visible = false; if (hz.mesh === this.beamMesh) this.beamMesh.visible = false; }
    for (const r of this.rocks) if (r.userData.hz === hz) { r.visible = false; r.userData.hz = null; }
    hz.on = false; hz.mesh = null;
  }
  private updateHazards(dt: number) {
    const mask = this.runnerMask();
    for (const hz of this.hazards) {
      if (!hz.on) continue;
      hz.t += dt;
      const d = hz.at - this.odo;
      if (hz.kind === "slam" || hz.kind === "wave") {
        // a front that rushes toward the runner
        hz.at -= 22 * dt;
        if (hz.mesh) { this.aheadPoint(Math.max(0.5, d), 0, this.P2); hz.mesh.position.set(this.P2.x, this.P2.y + (hz.kind === "slam" ? 0.3 : 1.55) + this.ride, this.P2.z); hz.mesh.rotation.y = this.aheadYaw(); }
        if (!hz.hit && d < 0.6 && d > -0.8) { hz.hit = true; if (hz.kind === "slam" ? this.h < 0.45 : this.slideT <= 0) this.damage(hz.kind === "slam" ? "Jump the shockwave!" : "Slide under the wave!", null); }
        if (d < -3) this.endHazard(hz);
        continue;
      }
      if (hz.kind === "beam") {
        const on = hz.t > hz.warn;
        this.beamMesh.visible = true; this.aheadPoint(2, 0, this.P2);
        const lv = hz.lanes & 1 ? -2 : hz.lanes & 4 ? 2 : 0; this.V.set(-lv, 0, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.yaw);
        this.beamMesh.position.set(this.P2.x + this.V.x, this.P2.y + 0.06 + this.ride, this.P2.z + this.V.z); this.beamMesh.rotation.y = this.yaw;
        (this.beamMesh.material as THREE.MeshBasicMaterial).opacity = on ? 0.75 + Math.sin(this.t * 40) * 0.2 : 0.18 + Math.sin(this.t * 12) * 0.12;
        if (on && (hz.lanes & mask) && !hz.hit) { hz.hit = true; this.damage("Caught in the beam!", null); }
        if (on && Math.random() < dt * 30) this.glows.spawn(this.beamMesh.position.x, this.beamMesh.position.y + 0.3, this.beamMesh.position.z, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, 0.3, 0.6, COL.red);
        if (hz.t > hz.warn + hz.live) this.endHazard(hz);
        continue;
      }
      // marked spots: rocks, bolts, fire, raider bombs
      const lv = hz.lanes & 1 ? -2 : hz.lanes & 4 ? 2 : 0;
      if (hz.mesh && hz.t < hz.warn + hz.live) { this.aheadPoint(Math.max(-2, d), lv, this.P2); hz.mesh.position.set(this.P2.x, this.P2.y + 0.05, this.P2.z); const pulse = 1 + Math.sin(this.t * 18) * 0.12; hz.mesh.scale.set(pulse, 1, pulse); }
      if (hz.kind === "rock") {
        let rock = this.rocks.find((r) => r.userData.hz === hz);
        if (!rock && hz.t > hz.warn - 0.55) { rock = this.rocks.find((r) => !r.visible); if (rock) { rock.visible = true; rock.userData.hz = hz; } }
        if (rock) { const k = clamp((hz.t - (hz.warn - 0.55)) / 0.55, 0, 1); rock.position.set(this.P2.x, this.P2.y + 0.9 + (1 - k) * 18, this.P2.z); rock.rotation.x += dt * 5; }
      }
      if (hz.t >= hz.warn && !hz.hit) {
        hz.hit = true;
        this.aheadPoint(d, lv, this.P2);
        if (hz.kind === "bolt") { this.streaks.bolt(this.P2.x, this.P2.y + 26, this.P2.z, this.P2.x, this.P2.y, this.P2.z, COL.bolt, 0.3); sfx("bolt", { pan: this.panOf(this.P2.x, this.P2.z) }); this.boomAt(this.P2.x, this.P2.y, this.P2.z, 1.2, COL.bolt); }
        else if (hz.kind === "fire") { sfx("fire"); }
        else { this.boomAt(this.P2.x, this.P2.y, this.P2.z, hz.kind === "rock" ? 1.8 : 1.4, hz.kind === "rock" ? COL.dust : COL.fire); sfx(hz.kind === "rock" ? "rocks" : "boom", { pan: this.panOf(this.P2.x, this.P2.z), gain: 0.8 }); this.shake = Math.max(this.shake, 0.25); }
        if (Math.abs(d) < 1.6 && (hz.lanes & mask) && this.h < 1.6 && hz.kind !== "fire") this.damage(hz.kind === "rock" ? "Crushed by a rock!" : hz.kind === "bolt" ? "Struck by lightning!" : "Blown up!", null);
        for (const r of this.rocks) if (r.userData.hz === hz) { r.visible = false; r.userData.hz = null; }
        if (hz.mesh) { hz.mesh.visible = false; hz.mesh = null; }
      }
      if (hz.kind === "fire" && hz.t >= hz.warn && hz.t < hz.warn + hz.live) {
        this.aheadPoint(d, lv, this.P2);
        if (Math.random() < dt * 30) this.glows.spawn(this.P2.x + (Math.random() - 0.5) * 1.6, this.P2.y + 0.3, this.P2.z + (Math.random() - 0.5) * 3, 0, 2 + Math.random() * 2, 0, 0.5, 1.1, COL.fire, { grow: -1 });
        if (Math.abs(d) < 2.2 && (hz.lanes & mask) && this.h < 1.2 && this.inv <= 0) this.damage("Burned!", null);
      }
      if (hz.t > hz.warn + hz.live + 0.2) this.endHazard(hz);
    }
    // darts from totems fly down the path toward you
    for (const dr of this.darts) {
      if (!dr.on) continue;
      dr.at -= 22 * dt; const d = dr.at - this.odo;
      this.aheadPoint(d, dr.v, this.P2); dr.mesh.position.set(this.P2.x, this.P2.y + dr.y + this.ride, this.P2.z); dr.mesh.rotation.y = this.aheadYaw() + Math.PI;
      if (Math.abs(d) < 0.7 && Math.abs(dr.v - this.v) < 0.8 && this.h < 0.55 && this.slideT <= 0) { dr.on = false; dr.mesh.visible = false; this.damage("Hit by a dart!", null); }
      if (d < -4) { dr.on = false; dr.mesh.visible = false; }
    }
    // bombs you threw
    for (const tb of this.thrown) {
      if (!tb.on) continue;
      tb.t += dt; const k = Math.min(1, tb.t / tb.dur);
      if (!tb.boss) { this.aheadPoint(tb.at - this.odo, this.lane * LANE, this.P2); tb.x1 = this.P2.x; tb.y1 = this.P2.y; tb.z1 = this.P2.z; }
      else if (this.boss) { this.boss.rig.core.getWorldPosition(this.V2); tb.x1 = this.V2.x; tb.y1 = this.V2.y; tb.z1 = this.V2.z; tb.at = this.odo + this.boss.d; }
      tb.mesh.position.set(tb.x0 + (tb.x1 - tb.x0) * k, tb.y0 + (tb.y1 - tb.y0) * k + Math.sin(k * Math.PI) * 3.5, tb.z0 + (tb.z1 - tb.z0) * k);
      tb.mesh.rotation.x += dt * 12;
      if (Math.random() < 0.6) this.glows.spawn(tb.mesh.position.x, tb.mesh.position.y + 0.25, tb.mesh.position.z, 0, 0.5, 0, 0.2, 0.3, COL.fire);
      if (k >= 1) { tb.on = false; tb.mesh.visible = false; this.explode(tb); }
    }
  }

  // ---------------------------------------------------------------- the boss
  private updateBoss(dt: number) {
    const s = this.cur;
    if (!this.boss && s.legKind === "boss" && this.bossDone !== s.stage && this.mode !== "caught") this.spawnBoss();
    const b = this.boss; if (!b) return;
    // minions it summoned
    for (const m of this.minions) {
      if (!m.alive) continue;
      m.t += dt; m.at -= 5 * dt; const d = m.at - this.odo;
      this.aheadPoint(d, m.v, this.P2); m.rig.group.position.set(this.P2.x, this.P2.y + 1.5 + this.ride + Math.sin(this.t * 3 + m.t) * 0.3, this.P2.z); m.rig.group.rotation.y = this.aheadYaw() + Math.PI; m.rig.animate(this.t, m.t, 0);
      if (Math.abs(d) < 0.9 && Math.abs(m.v - this.v) < 1 && this.slideT <= 0) { m.alive = false; m.rig.group.visible = false; this.damage("A minion hit you!", null); }
      if (d < -6) { m.alive = false; m.rig.group.visible = false; }
    }
    if (b.dead) {
      b.intro -= dt;
      b.rig.group.position.y -= dt * 6; b.rig.group.rotation.z += dt * 0.8;
      if (Math.random() < dt * 20) { b.rig.core.getWorldPosition(this.V2); this.boomAt(this.V2.x + (Math.random() - 0.5) * 5, this.V2.y + (Math.random() - 0.5) * 4, this.V2.z + (Math.random() - 0.5) * 5, 1.4, COL.fire); }
      if (b.intro < -2.5) { b.rig.dispose(); this.boss = null; }
      return;
    }
    b.intro = Math.max(0, b.intro - dt / Math.max(0.3, this.ts));
    b.d = 22 + Math.sin(this.t * 0.6) * 6;
    this.aheadPoint(b.d, Math.sin(this.t * 0.8) * 1.5, this.P2);
    const y = this.P2.y + b.rig.hover + (b.def.kind === "flyer" ? Math.sin(this.t * 1.5) * 0.6 : 0);
    b.rig.group.position.set(this.P2.x, y, this.P2.z);
    b.rig.group.rotation.y = damp(b.rig.group.rotation.y, this.aheadYaw() + Math.PI, 6, dt);
    const atk = clamp(1 - b.atkT / 0.6, 0, 1);
    b.rig.animate(this.t, b.def.kind === "walker" ? atk * 0.8 : atk, this.t * this.speed * 0.35, dt);
    if (b.intro > 0) return;
    b.atkT -= dt;
    if (b.atkT <= 0) {
      const tier = this.plan.world ? Math.floor((this.stage - 1) / STAGES_PER_WORLD) : 0;
      b.atkT = Math.max(1.5, 2.8 - tier * 0.09 - (1 - b.hp / b.max) * 0.6);
      const a = b.def.attacks[Math.floor(Math.random() * b.def.attacks.length)];
      const lb = (l: number) => 1 << (l + 1);
      switch (a) {
        case "rocks": { const n = 2 + Math.floor(Math.random() * 2); const ls = [-1, 0, 1].sort(() => Math.random() - 0.5).slice(0, n); ls.forEach((l, i) => this.addHazard("rock", this.odo + 11 + i * 2.5 + Math.random() * 2, lb(l), 1.0 + i * 0.12, 0.1)); sfx("rocks", { gain: 0.6 }); break; }
        case "bolts": { for (let i = 0; i < 3; i++) this.addHazard("bolt", this.odo + 9 + i * 3, lb(i === 1 ? this.lane : [-1, 0, 1][Math.floor(Math.random() * 3)]), 0.8 + i * 0.15, 0.1); break; }
        case "slam": this.addHazard("slam", this.odo + b.d - 2, 7, 0, 3); sfx("slam"); this.shake = 0.5; break;
        case "wave": this.addHazard("wave", this.odo + b.d - 2, 7, 0, 3); sfx("wave"); break;
        case "beam": this.addHazard("beam", this.odo, lb(this.lane), 0.9, 1.3); sfx("beam"); break;
        case "fire": { const keep = [-1, 0, 1][Math.floor(Math.random() * 3)]; for (const l of [-1, 0, 1]) if (l !== keep) this.addHazard("fire", this.odo + 12, lb(l), 0.9, 2.2); sfx("fire"); break; }
        case "summon": { const kit = this.kitFor(this.plan.world); for (let i = 0; i < 3; i++) { const rig = new FoeRig("flyer", kit.foes); this.scene.add(rig.group); this.minions.push({ rig, at: this.odo + b.d - 2 + i * 2, v: (i - 1) * LANE, hp: 30 + this.stage * 0.2, alive: true, t: i }); } sfx("summon"); break; }
      }
      sfx("screech", { gain: 0.5, gap: 2 });
      // drop dead minions
      for (let i = this.minions.length - 1; i >= 0; i--) if (!this.minions[i].alive && !this.minions[i].rig.group.visible) { this.minions[i].rig.dispose(); this.minions.splice(i, 1); }
    }
  }
  private spawnBoss() {
    const def = this.plan.boss, k = (this.stage - 1) % STAGES_PER_WORLD, tier = this.plan.remix ? 12 : Math.floor((this.stage - 1) / STAGES_PER_WORLD);
    const max = Math.round(def.hp * 1.8 * (1 + k * 0.02 + tier * 0.04) * (this.plan.remix ? 1.5 : 1));
    const rig = new BossRig(def, this.lite); this.scene.add(rig.group);
    this.boss = { rig, def, hp: max, max, d: 40, atkT: 2.5, stage: this.stage, intro: 2.2, dead: false };
    this.reveal = 2.2;
    this.emit({ type: "boss", name: def.name, title: def.title });
    sfx("boss"); this.chaseD = Math.max(this.chaseD, 40);
  }
  private hurtBoss(dmg: number) {
    const b = this.boss; if (!b || b.dead) return;
    b.hp -= dmg; b.rig.hurt(); sfx("boss_hit", { gap: 0.12, gain: 0.7 });
    if (b.hp <= 0) {
      b.hp = 0; b.dead = true; b.intro = 0;
      this.bossDone = b.stage; this.course.bossDown = true;
      const coins = 200 + this.stage * 8; this.addCoins(coins); this.tally("bosses");
      this.emit({ type: "bossDown", name: b.def.name, coins });
      sfx("boss_down"); this.slow(0.35, 1.6); this.reveal = 1.8; this.shake = 0.8;
      b.rig.core.getWorldPosition(this.V2); this.boomAt(this.V2.x, this.V2.y, this.V2.z, 4, COL.gold);
      for (let k = 0; k < 30; k++) this.sparks.spawn(this.V2.x, this.V2.y, this.V2.z, (Math.random() - 0.5) * 16, Math.random() * 12, (Math.random() - 0.5) * 16, 1.2, 0.6, COL.gold, { grav: 12 });
      for (const m of this.minions) { m.alive = false; m.rig.group.visible = false; }
      for (const hz of this.hazards) if (hz.on) this.endHazard(hz);
      // the boss leg now ends: segments not yet grown will lead to the sun gate
    }
  }

  // ---------------------------------------------------------------- the path ahead
  /** world point `dist` metres ahead of the runner along the path (following the queued turn, else straight/next) */
  private aheadPoint(dist: number, v: number, out: { x: number; y: number; z: number }) {
    let s: Seg = this.cur, u = this.u + dist;
    if (u < 0) { segWorld(s, u, v, out); out.y = segY(s, 0); this.ahead.seg = s; this.ahead.u = u; return out; }
    let guard = 0;
    while (u > s.len && guard++ < 6) {
      const nx = s.end === "T" ? (this.queued > 0 && s === this.cur ? s.alt : s.next) ?? s.next : s.next;
      if (!nx) break;
      u -= s.len; s = nx;
    }
    segWorld(s, u, v, out); out.y += rideOff(s) * (u > 1 && u < s.len - 4 ? 1 : 0);
    this.ahead.seg = s; this.ahead.u = u;
    return out;
  }
  private aheadYaw() { const s = this.ahead.seg ?? this.cur; const dd = (s.dir - this.cur.dir + 4) % 4; return this.yaw + (dd === 1 ? -Math.PI / 2 : dd === 3 ? Math.PI / 2 : dd === 2 ? Math.PI : 0); }

  // ---------------------------------------------------------------- placing things
  private placeRunner(dt: number) {
    segWorld(this.cur, this.u, this.v, this.P);
    this.P.y += this.ride;
    FLOOR.y = this.P.y;
    this.visYaw = dt > 0 ? damp(this.visYaw, this.yaw, 14, dt) : this.yaw;
    this.rig.group.position.set(this.P.x, this.P.y + this.h, this.P.z);
    this.rig.group.rotation.y = this.visYaw + this.lean * 0.25;
    this.rig.group.visible = !(this.inv > 0 && this.mode === "run" && Math.floor(this.t * 14) % 2 === 0 && this.inv < 1.3);
    this.shieldBubble.visible = this.pw.shield > 0; if (this.shieldBubble.visible) { this.shieldBubble.position.set(this.P.x, this.P.y + this.h + 0.95, this.P.z); this.shieldBubble.scale.setScalar(1 + Math.sin(this.t * 6) * 0.04); }
    // the trail the colossus follows
    if (dt > 0 && this.mode !== "attract") {
      this.trailAcc += this.speed * dt;
      while (this.trailAcc >= TRAIL_STEP) {
        this.trailAcc -= TRAIL_STEP;
        segWorld(this.cur, this.u, this.v * 0.4, this.P2);
        const i = this.trailHead * 4; this.trail[i] = this.P2.x; this.trail[i + 1] = this.P2.y + this.ride * 0; this.trail[i + 2] = this.P2.z; this.trail[i + 3] = this.yaw;
        this.trailHead = (this.trailHead + 1) % TRAIL; this.trailN = Math.min(TRAIL, this.trailN + 1);
      }
    }
    // the key light and its shadow follow the runner
    if (this.scen) { this.key.position.set(this.P.x + this.scen.keyDir.x * 60, this.P.y + this.scen.keyDir.y * 60, this.P.z + this.scen.keyDir.z * 60); this.key.target.position.set(this.P.x, this.P.y, this.P.z); }
  }
  private poseRunner(dt: number) {
    const k = this.cur.kind, ride = this.riding() && this.ride > 0.5;
    let move: Move = "run";
    if (this.mode === "caught") move = "caught";
    else if (this.falling) move = "fall";
    else if (ride && k === "zip") move = "zip";
    else if ((ride && k === "glide") || this.pw.wings > 0) move = "glide";
    else if (k === "cart") move = "cart";
    else if (k === "river") move = "surf";
    else if (this.stumbleT > 0.35) move = "stumble";
    else if (this.slideT > 0) move = "slide";
    else if (this.air) move = "jump";
    else if (this.mode === "clear" && this.modeT < 1.6) move = "run";
    const stride = this.speed * dt * (k === "path" || k === "bridge" ? 0.62 : 0.3);
    this.phase += stride;
    if (move === "run" && Math.floor(this.phase / Math.PI) !== this.stepPhase) { this.stepPhase = Math.floor(this.phase / Math.PI); sfx(k === "bridge" ? "creak" : "step", { gain: k === "bridge" ? 0.4 : 1, rate: 0.9 + Math.random() * 0.2, gap: 0.08 }); if (Math.random() < 0.4) this.puffs.spawn(this.P.x, this.P.y + 0.05, this.P.z, 0, 0.4, 0, 0.5, 0.5, COL.dust, { grow: 1.2, alpha: 0.35 }); }
    if (k === "cart" && Math.random() < dt * 8) this.sparks.spawn(this.P.x, this.P.y + 0.2, this.P.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0.3, 0.3, COL.gold);
    if (k === "river" && Math.random() < dt * 20) this.puffs.spawn(this.P.x + (Math.random() - 0.5), this.P.y - 0.1, this.P.z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 1.2, (Math.random() - 0.5) * 2, 0.5, 0.6, COL.white, { grav: 4, alpha: 0.6 });
    this.rig.pose({ move, phase: this.phase, air: this.air ? clamp(this.airT / 0.7, 0, 1) : 0, lean: this.lean, shoot: this.shootT, throwT: this.throwT, speed: this.speed, t: this.t }, dt);
    // the cart rides on the rails
    if (move === "cart") this.rig.cart.position.y = -0.1;
  }
  private placeColossus(dt: number, speed: number) {
    const g = this.colossus.group, show = this.chaseD < 40 && (!this.riding() || this.mode === "caught");
    g.visible = show; if (!show) return;
    const back = Math.round(this.chaseD / TRAIL_STEP);
    if (this.trailN > back + 1) {
      const i = ((this.trailHead - 1 - back) % TRAIL + TRAIL) % TRAIL * 4;
      const x = this.trail[i], y = this.trail[i + 1], z = this.trail[i + 2], yw = this.trail[i + 3];
      g.position.set(damp(g.position.x, x, 18, dt || 0.016), damp(g.position.y, y, 10, dt || 0.016), damp(g.position.z, z, 18, dt || 0.016));
      g.rotation.y = damp(g.rotation.y, yw, 8, dt || 0.016);
    } else {
      // before there's a trail: straight behind the runner
      const d = this.chaseD, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      g.position.set(this.P.x - sy * d, segY(this.cur, 0), this.P.z - cy * d); g.rotation.y = this.yaw;
    }
    this.gait += dt * (speed > 0.5 ? speed * 0.38 : 1.4);
    this.roar = Math.max(0, this.roar - dt * 0.8);
    this.colossus.animate(this.t, speed > 0.5 ? this.gait : Math.sin(this.t) * 0.1, this.roar);
    if (speed > 2 && Math.floor(this.gait / Math.PI) % 2 === 0 && Math.random() < dt * 3 && this.chaseD < 16) { sfx("stomp", { gain: clamp((18 - this.chaseD) / 14, 0.2, 0.9), gap: 0.4 }); this.shake = Math.max(this.shake, clamp((12 - this.chaseD) / 30, 0, 0.2)); }
  }

  // ---------------------------------------------------------------- camera
  private placeCamera(snap: boolean) { this.updateCamera(snap ? 10 : 0.016); }
  private updateCamera(dt: number) {
    const P = this.P, yaw = this.camYaw = damp(this.camYaw, this.yaw, 6.5, dt);
    const sy = Math.sin(yaw), cy = Math.cos(yaw), rx = -cy, rz = sy; // forward (sy, cy); right (−cy, sy)
    let back = 6.4, upY = 3.4, aheadD = 7, lookY = 1.3, side = 0, fov = this.fovBase;
    if (this.camMode === "close") { back = 4.6; upY = 2.3; aheadD = 9; lookY = 1.5; fov += 6; }
    else if (this.camMode === "high") { back = 8.6; upY = 5.8; aheadD = 6; lookY = 0.6; }
    const k = this.cur.kind;
    if (this.mode !== "attract" && this.mode !== "caught") {
      if (k === "cart") { back = 4.8; upY = 2.2; fov += 6; }
      else if (k === "zip" && this.ride > 1) { back = 3; upY = 0.8; side = 6.5; aheadD = 5; lookY = 1.6; fov += 4; }
      else if ((k === "glide" && this.ride > 1) || this.pw.wings > 0) { back = 8.5; upY = 3.6; lookY = 0.5; fov += 6; }
      else if (k === "river") { back = 5.6; upY = 2.6; }
    }
    fov += Math.min(10, this.speed * 0.25) - 3;
    // cinematic moments
    const bx = P.x + this.v * 0.0, by = P.y, bz = P.z;
    let cx = bx - sy * back + rx * (side - this.v * 0.35), cyy = by + upY + this.h * 0.4, cz = bz - cy * back + rz * (side - this.v * 0.35);
    let lx = bx + sy * aheadD - rx * this.v * 0.25, ly = by + lookY + this.h * 0.5, lz = bz + cy * aheadD - rz * this.v * 0.25;
    let rate = 8;
    if (this.mode === "attract") {
      const a = this.t * 0.22, R = 7.5; cx = bx + Math.sin(a) * R; cyy = by + 2.6 + Math.sin(this.t * 0.3) * 0.6; cz = bz + Math.cos(a) * R; lx = bx; ly = by + 1.6; lz = bz; rate = 3; fov = this.fovBase - 6;
    } else if (this.mode === "intro") {
      // a swoop from in front of the runner (the colossus roaring behind) round to the chase view
      const e = clamp(this.modeT / 2.2, 0, 1), s = e * e * (3 - 2 * e), a = Math.PI * (1 - s), R = 5.5 + s * 1.2;
      const ox = Math.sin(a) * -R * 1, oz = Math.cos(a) * -R;
      cx = bx + (sy * -oz + rx * ox) * 1; cz = bz + (cy * -oz + rz * ox); cyy = by + 1.4 + s * 2.2;
      cx = bx - (sy * Math.cos(a) + rx * Math.sin(a)) * R; cz = bz - (cy * Math.cos(a) + rz * Math.sin(a)) * R;
      lx = bx + sy * (1 - s) * -3 + sy * s * aheadD; ly = by + 1.5; lz = bz + cy * (1 - s) * -3 + cy * s * aheadD; rate = 7;
    } else if (this.mode === "caught") {
      cx = bx + sy * 5 + rx * 2; cyy = by + 1.6; cz = bz + cy * 5 + rz * 2; lx = bx - sy * 2; ly = by + 2.2; lz = bz - cy * 2; rate = 3; fov = this.fovBase - 4;
    } else if (this.mode === "clear" && this.modeT < 2.6) {
      // a crane up and to the side as the runner passes the sun gate
      const e = Math.sin(clamp(this.modeT / 2.6, 0, 1) * Math.PI);
      cx += rx * e * 5; cyy += e * 5; cz += rz * e * 5; rate = 4;
    }
    if (this.reveal > 0 && this.boss) {
      // look at the boss as it arrives (and as it falls)
      this.reveal -= dt;
      this.boss.rig.core.getWorldPosition(this.revealAt);
      const e = Math.sin(clamp(this.reveal / 2.2, 0, 1) * Math.PI);
      lx += (this.revealAt.x - lx) * e; ly += (this.revealAt.y - ly) * e; lz += (this.revealAt.z - lz) * e;
      cyy += e * 1.5; fov -= e * 4;
    }
    if (this.camHold) return;
    this.cam.set(damp(this.cam.x, cx, rate, dt), damp(this.cam.y, cyy, rate, dt), damp(this.cam.z, cz, rate, dt));
    this.look.set(damp(this.look.x, lx, rate * 1.5, dt), damp(this.look.y, ly, rate * 1.5, dt), damp(this.look.z, lz, rate * 1.5, dt));
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sk = this.shake * this.shake * 0.5;
    this.camera.position.set(this.cam.x + (Math.random() - 0.5) * sk, this.cam.y + (Math.random() - 0.5) * sk, this.cam.z + (Math.random() - 0.5) * sk);
    this.camera.lookAt(this.look);
    this.fovKick = Math.max(0, this.fovKick - dt * 12);
    fov += this.fovKick;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = damp(this.camera.fov, fov, 5, dt); this.camera.updateProjectionMatrix(); POINT_SCALE.value = (this.h2 * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)); }
  }

  // ---------------------------------------------------------------- effects, overlay, hud
  private updateFx(dt: number, dt0: number) {
    this.puffs.update(dt); this.glows.update(dt); this.sparks.update(dt); this.rings.update(dt, this.camera); this.debris.update(dt); this.streaks.update(dt);
    for (const v of this.views.values()) if (v.water) { const m = v.kit.water as THREE.MeshStandardMaterial; if (m.map) m.map.offset.y = -this.t * 0.9; }
    if (this.pw.boost > 0 && Math.random() < dt0 * 30) this.glows.spawn(this.P.x + (Math.random() - 0.5), this.P.y + 0.5 + Math.random(), this.P.z + (Math.random() - 0.5), -Math.sin(this.yaw) * 6, 0.5, -Math.cos(this.yaw) * 6, 0.3, 0.6, COL.fire);
    if (this.pw.magnet > 0 && Math.random() < dt0 * 10) this.sparks.spawn(this.P.x + (Math.random() - 0.5) * 2, this.P.y + 1 + Math.random(), this.P.z + (Math.random() - 0.5) * 2, 0, 0, 0, 0.4, 0.3, COL.red);
  }
  private drawOverlay(dt: number) {
    const g = this.ctx2, d = this.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.overlay.width, this.overlay.height);
    g.setTransform(d, 0, 0, d, 0, 0);
    for (const p of this.pops) {
      if (!p.on) continue;
      p.t += dt; if (p.t > 1) { p.on = false; continue; }
      this.V.set(p.x, p.y + p.t * 1.4, p.z).project(this.camera); if (this.V.z > 1) continue;
      const x = (this.V.x * 0.5 + 0.5) * this.w, y = (-this.V.y * 0.5 + 0.5) * this.h2;
      g.globalAlpha = 1 - p.t; g.font = `${p.big ? 30 : 20}px ${this.font}`; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "rgba(20,10,30,.8)"; g.strokeText(p.text, x, y); g.fillStyle = p.color; g.fillText(p.text, x, y);
    }
    g.globalAlpha = 1;
  }
  private hud(): Hud {
    const p = this.plan, l = p.legs[this.legI];
    const powers: Hud["powers"] = [];
    for (const k of Object.keys(this.pw) as PowerId[]) if (this.pw[k] > 0) powers.push({ id: k, t: this.pw[k], dur: this.pwDur[k] });
    const ride: Ride = this.cur.kind === "cart" ? "cart" : this.cur.kind === "river" ? "river" : this.cur.kind === "zip" ? "zip" : this.cur.kind === "glide" ? "glide" : "run";
    return {
      mode: this.mode, hearts: Math.max(0, this.hearts), heartCap: this.heartCap, coins: this.coins, gems: this.gems, stage: this.stage, label: p.label, world: p.world.name, codename: p.codename, twist: TWIST_NAME[p.twist],
      legI: this.legI, legN: p.legs.length, legKind: l?.kind ?? "run", legName: l?.name ?? "", legT: l ? (l.kind === "boss" ? (this.boss ? 1 - this.boss.hp / this.boss.max : 0) : clamp((this.cur.legU + this.u) / l.len, 0, 1)) : 0,
      boss: this.boss && !this.boss.dead ? { name: this.boss.def.name, hp: this.boss.hp, max: this.boss.max } : null,
      chase: clamp(1 - (this.chaseD - 2) / 22, 0, 1), powers, bombs: this.opts.bombs[this.opts.bomb] ?? 0, bomb: this.opts.bomb, gun: this.opts.gun, dist: Math.floor(this.runDist), combo: this.combo, speed: this.speed, ride,
    };
  }

  // ---------------------------------------------------------------- the clip bot
  /** plays by itself for the hover clip: turns at corners, jumps gaps and bars, slides under gates, steers round blocks */
  private botThink() {
    const s = this.cur, look = 4 + this.speed * 0.55;
    if (s.end !== "S" && !autoTurn(s.kind) && this.u > s.len - HALF - 9 && !this.queued) this.side(s.end === "T" ? (s.id % 2 ? 1 : -1) : s.turn);
    const danger = [0, 0, 0], jumpAt = [99, 99, 99], slideAt = [99, 99, 99];
    for (let t = 0; t < s.holes.length; t++) {
      const u0 = HALF + t * TILE, d = u0 - this.u; if (d < -TILE || d > look) continue;
      for (let i = 0; i < 3; i++) if (s.holes[t] & (1 << i)) { jumpAt[i] = Math.min(jumpAt[i], d); if (s.holes[t] === 7 || d > 0) danger[i] += d < TILE * 2 ? 0.5 : 0.2; }
    }
    const view = this.views.get(s.id);
    if (view) for (const iv of view.items) {
      const it = iv.item; if (!it.alive) continue; const d = it.u - this.u; if (d < -1 || d > look) continue;
      for (let i = 0; i < 3; i++) {
        const lv = (i - 1) * LANE, inLane = it.lanes ? !!(it.lanes & (1 << i)) : Math.abs(it.v - lv) < 1.2;
        if (!inLane) continue;
        switch (it.kind) {
          case "bar": jumpAt[i] = Math.min(jumpAt[i], d); break;
          case "gate": slideAt[i] = Math.min(slideAt[i], d); break;
          case "blade": if (it.high) slideAt[i] = Math.min(slideAt[i], d); else jumpAt[i] = Math.min(jumpAt[i], d); break;
          case "block": if (it.tall) danger[i] += 3; else jumpAt[i] = Math.min(jumpAt[i], d); break;
          case "fire": case "guardian": case "boulder": case "raider": danger[i] += 3; break;
          case "flyer": slideAt[i] = Math.min(slideAt[i], d); break;
          case "power": case "heart": case "bombs": case "ring": danger[i] -= 0.4; break;
          case "crumble": danger[i] += 1.5; break;
        }
      }
    }
    for (const c of s.coins) if (!c.taken && c.u - this.u > 0 && c.u - this.u < look) danger[Math.round(c.v / LANE) + 1] -= 0.05;
    const li = this.lane + 1;
    if (danger[li] >= 1) {
      let best = li, bv = danger[li];
      for (const i of [li - 1, li + 1]) if (i >= 0 && i < 3 && danger[i] < bv - 0.3) { best = i; bv = danger[i]; }
      if (best !== li) this.side(best > li ? 1 : -1);
    } else if (danger[li] > -0.1) {
      for (const i of [li - 1, li + 1]) if (i >= 0 && i < 3 && danger[i] < danger[li] - 0.25 && danger[i] < 0.2) { this.side(i > li ? 1 : -1); break; }
    }
    const lane = this.lane + 1;
    if (!this.air && jumpAt[lane] < this.speed * 0.3 + 0.9 && jumpAt[lane] > -0.5) this.jump();
    if (slideAt[lane] < this.speed * 0.22 + 0.9 && slideAt[lane] > -0.5 && this.slideT <= 0.1) this.slide();
    if (this.boss && Math.random() < 0.004) this.throwBomb();
  }
  /** for the art scripts: where things are */
  probe() { return { u: this.u, v: this.v, seg: this.cur.id, kind: this.cur.kind, stage: this.stage, leg: this.legI, mode: this.mode, x: this.P.x, y: this.P.y, z: this.P.z, yaw: this.yaw, speed: this.speed }; }

  dispose() {
    this.stop(); this.gov.dispose(); this.flushTotals(); resetSfx();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey);
    this.disposeCourse();
    for (const k of this.kits.values()) k.dispose(); this.kits.clear();
    this.scen?.dispose(); this.rig.dispose(); this.colossus.dispose();
    this.puffs.dispose(this.scene); this.glows.dispose(this.scene); this.sparks.dispose(this.scene); this.rings.dispose(this.scene); this.debris.dispose(this.scene); this.streaks.dispose(this.scene); this.weather.dispose(this.scene);
    this.coinPool.dispose(); this.gemPool.dispose(); this.shared.dispose();
    this.rockGeo.dispose(); this.rockMat.dispose(); this.dartGeo.dispose(); this.dartMat.dispose(); this.bombGeo.dispose(); this.bombMat.dispose();
    for (const f of this.fronts) { f.geometry.dispose(); (f.material as THREE.Material).dispose(); }
    this.beamMesh.geometry.dispose(); (this.beamMesh.material as THREE.Material).dispose();
    if (this.marks[0]) { this.marks[0].geometry.dispose(); (this.marks[0].material as THREE.Material).dispose(); }
    this.shieldBubble.geometry.dispose(); (this.shieldBubble.material as THREE.Material).dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}
export type { Item };
