// Ribbon Rush — the game. A stunt racer on ribbons of track hung high over twelve worlds: full loops, wall rides,
// helixes, ramps over open chasms, banked sweepers and neon tunnels. Every stage is a cup of heats on freshly laid
// tracks (time trials against the gold ghost, rival races, coin rushes, stunt shows, gauntlets of drones, turrets,
// mines and laser gates, eliminations) and ends with a boss duel; the next heat and the next stage start by themselves.
// The car is simulated in the track's own frame (grip, banking, crests that throw you into the air, walls, falling off
// the edge) and flies freely when it leaves the surface. The camera chases you through every loop and cuts to wide
// cinematic shots for the intro crane, big jumps, loops, the bosses and the finish.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { audio } from "@/lib/audio";
import { World } from "./world";
import { buildTrack, frame, frameAt, nearestS, sAtTime, speedProfile, F_BOOST, F_HELIX, F_LAND, F_LIP, F_LOOP, F_SURF, F_TUNNEL, F_WALLRIDE, F_WALL_L, F_WALL_R, G, G_AIR, type Frame, type Track } from "./track";
import { carModel, gunModel, wheelModel, type CarModel } from "./models";
import { ghostMat, instMat, shared, type Shared } from "./mat";
import { Pool } from "./pool";
import { Sprites } from "./fx";
import { chipTex, glowTex, puffTex, sparkTex } from "./kit";
import { HEAT_INFO, stageLabel, stageMinutes, stagePlan, type HeatKind, type HeatPlan, type StagePlan } from "./stages";
import { lightFor, MOOD_NAME, type Light, type Mood } from "./themes";
import { POWERS, POWER_COLOR, POWER_NAME, POWER_SECS, bombMax, carOf, gunOf, type BombId, type Car, type CarId, type CarStyle, type GunId, type PowerId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES, type Medal } from "./save";
import { sfx, type RibbonSfx } from "./sound";
import { RibbonMusic } from "./music";
import { clamp, lerp, rng } from "./rng";
import { Actors } from "./actors";

export type Mode = "attract" | "intro" | "play" | "finish" | "fail";
export interface Hud {
  stage: number; label: string; cup: string; world: string; track: string; mood: string; heat: number; heats: number; kind: HeatKind; title: string; color: string;
  time: number; medalNext: { medal: Medal; t: number } | null; best: number; pos: number; field: number; cp: number; cps: number; speed: number; nitro: number; nitroOn: boolean;
  coins: number; lives: number; maxLives: number; hp: number; powers: { id: PowerId; left: number; secs: number }[];
  bomb: BombId; bombN: number; bombMax: number; bombCharge: number; bombKinds: BombId[]; gun: string;
  boss: { name: string; hp: number } | null; stunt: number; mode: Mode; cine: boolean; combo: number; remix: boolean; count: number; air: boolean; danger: boolean; progress: number;
}
export type GameEvent =
  | { k: "stage"; n: number; label: string; name: string; world: string; cup: string; heats: number; fresh: boolean; minutes: number; remix: boolean }
  | { k: "heat"; no: number; of: number; kind: HeatKind; title: string; hint: string; color: string; track: string; mood: string; retry: number }
  | { k: "count"; n: number } | { k: "cp"; no: number; of: number; split: number | null }
  | { k: "heatDone"; no: number; of: number; medal: Medal; time: number; pos: number; coins: number; record: boolean; kind: HeatKind }
  | { k: "heatFail"; text: string } | { k: "stageDone"; n: number; coins: number; label: string } | { k: "warp" }
  | { k: "boss"; name: string } | { k: "bossDown"; name: string } | { k: "stunt"; text: string; pts: number } | { k: "takedown"; text: string; combo: number }
  | { k: "pickup"; what: string; color: string } | { k: "heart"; lives: number } | { k: "toast"; text: string; color: string } | { k: "warn"; text: string }
  | { k: "fall" } | { k: "elim"; who: string; you: boolean };
export interface GameOptions {
  stage: number; heat: number; lives: number; coins: number; autoFire: boolean; autoGas: boolean;
  car: CarId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; records: Record<string, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, heat: number) => void; onHeat?: (key: string, time: number, medal: Medal, idx: number) => boolean;
  onTotals?: (km: number, bosses: number, secs: number, stunts: number) => void;
}
export interface CarState {
  s: number; w: number; v: number; vw: number; air: boolean; airT: number; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  hp: number; max: number; inv: number; nitro: number; nitroOn: boolean; boostT: number; slide: number; steer: number; spin: number;
  lastSafe: number; fallS: number; falls: number; wheel: number; flash: number; pitchV: number; rollV: number; wallT: number; frost: number; lastV: number;
}
export interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
type CineKind = "intro" | "jump" | "loop" | "finish" | "boss" | "bossDown" | "attract" | "takedown";
interface Cine { kind: CineKind; t: number; dur: number; x: number; y: number; z: number; a: number; r: number; shot: number }

export const CAR_HW = 1.05;
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tV3 = new THREE.Vector3(), tQ = new THREE.Quaternion(), tQ2 = new THREE.Quaternion();
const tM = new THREE.Matrix4(), tA = new THREE.Matrix4(), tB = new THREE.Matrix4(), tS = new THREE.Vector3();
const WUP = new THREE.Vector3(0, 1, 0);
export const MEDAL_K = [0, 1.32, 1.18, 1.08, 1.0];
export const MEDAL_NAME = ["", "Bronze", "Silver", "Gold", "Apex"];

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer; readonly S: Shared;
  private host: HTMLElement; opts: GameOptions; overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  quality: Quality; private pr: number; gov: FrameGovernor; phone: boolean; low: boolean; shadows: boolean;
  w = 1; h = 1; private raf = 0; private last = 0; private running = false;
  // the world
  world: World; tr!: Track; plan!: StagePlan; heat!: HeatPlan; light!: Light; mood: Mood = "day";
  act: Actors; music = new RibbonMusic();
  def: Car; vmat: THREE.Material;
  private carPools = new Map<CarStyle, Pool>(); private carInfo = new Map<CarStyle, CarModel>(); wheelPool: Pool; private gunPools = new Map<GunId, Pool>();
  private pIdx = -1; private pStyle: CarStyle = "formula"; private pWheels = [-1, -1, -1, -1]; private gunIdx = -1; private ghost: THREE.Mesh | null = null; private ghostMat = ghostMat();
  readonly carM = new THREE.Matrix4(); readonly cp = new THREE.Vector3(); readonly cf = new THREE.Vector3(0, 0, 1); readonly cu = new THREE.Vector3(0, 1, 0); readonly cl = new THREE.Vector3(1, 0, 0);
  gunPos = new THREE.Vector3(); private qAir = new THREE.Quaternion();
  smoke: Sprites; fire: Sprites; sparks: Sprites; chips: Sprites; streaks: Sprites; glow: Sprites;
  // state
  mode: Mode = "attract"; stage = 1; heatI = 0; time = 0; real = 0; slow = 1; cine: Cine | null = null; private modeT = 0; private countN = 4; retries = 0; private pending = -1; private pendingT = 0;
  cs: CarState = { s: 0, w: 0, v: 0, vw: 0, air: false, airT: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hp: 100, max: 100, inv: 0, nitro: 0.5, nitroOn: false, boostT: 0, slide: 0, steer: 0, spin: 0, lastSafe: 0, fallS: -1e9, falls: 0, wheel: 0, flash: 0, pitchV: 0, rollV: 0, wallT: 0, frost: 0, lastV: 0 };
  lives = START_LIVES; coins = 0; powers: Record<PowerId, number> = { shield: 0, magnet: 0, slowmo: 0, ghost: 0, double: 0, overdrive: 0 };
  bombN = new Map<BombId, number>(); bombT = new Map<BombId, number>(); bombSel: BombId = "spike"; bombKinds: BombId[] = ["spike", "oil"];
  medalT = [0, 0, 0, 0, 0]; cpI = 0; private cpRef: number[] = []; heatCoins = 0; private stageCoins = 0; stunt = 0; private stuntsN = 0; private bossesN = 0; private secs = 0; private kmAcc = 0;
  combo = 0; comboT = 0; private hudT = 0; shake = 0; private loopCamT = 0; private jumpCamT = 0; private takeCamT = 0; private scrapeT = 0; private skidT = 0; private wasLoop = false; private wallRideT = 0; private loopDone = -1;
  pops: Pop[] = []; private capArr = new Float32Array(1);
  // input
  keys = new Set<string>(); steerIn = 0; gasHeld = false; brakeHeld = false; nitroHeld = false; fireHeld = false; autoGas = false; autoFire = true; autopilot = false; bot = false;
  // camera
  camPos = new THREE.Vector3(0, 40, 40); private camLook = new THREE.Vector3(); private camOff = new THREE.Vector3(0, 3, -8); private camUp = new THREE.Vector3(0, 1, 0); fov = 64; noOverlay = false; moodOverride: Mood | null = null; camYaw = 0;
  private engine: { osc: OscillatorNode; osc2: OscillatorNode; g: GainNode; f: BiquadFilterNode; wind: AudioBufferSourceNode; wg: GainNode } | null = null;
  F: Frame = frame(); F2: Frame = frame(); private F3: Frame = frame();
  R = rng(1);

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.shadows = shadowsFor(this.quality);
    this.renderer.shadowMap.enabled = this.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "rr-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "rr-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.4, 7600);
    this.S = shared();
    this.world = new World(this.S, this.low, this.shadows, this.quality === "high" ? 2048 : 1024);
    this.scene.add(this.world.root); this.world.attachSky(this.scene);
    this.vmat = instMat(this.S);
    this.wheelPool = new Pool(wheelModel(this.low), this.vmat, 4 * 10, false); this.world.root.add(this.wheelPool.mesh);
    this.smoke = new Sprites(this.world.root, puffTex(), this.low ? 260 : 560, false);
    this.fire = new Sprites(this.world.root, glowTex(), this.low ? 300 : 700, true);
    this.sparks = new Sprites(this.world.root, sparkTex(), this.low ? 200 : 420, true);
    this.chips = new Sprites(this.world.root, chipTex(), this.low ? 200 : 460, false);
    this.streaks = new Sprites(this.world.root, sparkTex(), this.low ? 60 : 140, true);
    this.glow = new Sprites(this.world.root, glowTex(), this.low ? 160 : 320, true);
    for (let i = 0; i < 28; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    this.def = carOf(opts.car);
    this.act = new Actors(this);
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.autoFire = opts.autoFire; this.autoGas = opts.autoGas;
    this.setLoadout({ car: opts.car, gun: opts.gun, bomb: opts.bomb, bombKinds: opts.bombKinds, upgrades: opts.upgrades, autoFire: opts.autoFire, autoGas: opts.autoGas }, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __ribbon: this });
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get gun() { return gunOf(this.opts.gun); }
  get bombCap() { return bombMax(this.up("recharge")); }
  topSpeed() { return this.def.top * (1 + this.up("engine") * 0.018) + (this.cs.boostT > 0 ? 16 * Math.min(1, this.cs.boostT) : 0) + (this.cs.nitroOn ? 13 * this.def.nitro * (1 + this.up("nitro") * 0.03) : 0); }
  accel() { return this.def.accel * (1 + this.up("engine") * 0.035) + (this.cs.nitroOn ? 15 * this.def.nitro : 0) + (this.cs.boostT > 0 ? 10 : 0); }
  grip() { return this.def.grip * (1 + this.up("grip") * 0.035); }
  armor() { return this.def.armor * (1 + this.up("armor") * 0.1); }
  setLoadout(o: { car: CarId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; autoFire: boolean; autoGas: boolean }, first = false) {
    const changed = first || o.car !== this.opts.car || o.gun !== this.opts.gun;
    Object.assign(this.opts, { car: o.car, gun: o.gun, bomb: o.bomb, bombKinds: o.bombKinds, upgrades: o.upgrades, autoFire: o.autoFire, autoGas: o.autoGas });
    this.autoFire = o.autoFire; this.autoGas = o.autoGas;
    this.def = carOf(o.car);
    if (changed) this.buildCar();
    this.cs.max = Math.round(100 * this.armor()); if (first) this.cs.hp = this.cs.max; else this.cs.hp = Math.min(this.cs.hp, this.cs.max);
    this.bombKinds = [...o.bombKinds]; this.bombSel = o.bombKinds.includes(o.bomb) ? o.bomb : o.bombKinds[0];
    const mx = this.bombCap;
    for (const k of this.bombKinds) { if (!this.bombN.has(k)) this.bombN.set(k, mx); this.bombN.set(k, Math.min(mx, this.bombN.get(k)!)); if (!this.bombT.has(k)) this.bombT.set(k, 0); }
    if (this.tr) this.buildCap();
  }
  cycleBomb() { const i = this.bombKinds.indexOf(this.bombSel); this.bombSel = this.bombKinds[(i + 1) % this.bombKinds.length]; sfx("equip"); }
  /** a pool of one car style (the player and the rivals share them) */
  carPool(style: CarStyle) {
    let p = this.carPools.get(style);
    if (!p) { const m = carModel(style, this.low); this.carInfo.set(style, m); p = new Pool(m.geo, this.vmat, 8, this.shadows); this.world.root.add(p.mesh); this.carPools.set(style, p); }
    return p;
  }
  carModelOf(style: CarStyle) { this.carPool(style); return this.carInfo.get(style)!; }
  private buildCar() {
    if (this.pIdx >= 0) this.carPools.get(this.pStyle)?.put(this.pIdx);
    for (let k = 0; k < 4; k++) { this.wheelPool.put(this.pWheels[k]); this.pWheels[k] = -1; }
    if (this.gunIdx >= 0) for (const p of this.gunPools.values()) p.clear();
    this.pStyle = this.def.style;
    const p = this.carPool(this.pStyle); this.pIdx = p.take(); p.paint(this.pIdx, this.def.body, this.def.trim);
    const cm = this.carInfo.get(this.pStyle)!;
    for (let k = 0; k < Math.min(4, cm.wheels.length); k++) { this.pWheels[k] = this.wheelPool.take(); this.wheelPool.paint(this.pWheels[k], "#1c1f26", this.def.trim); }
    let gp = this.gunPools.get(this.opts.gun);
    if (!gp) { gp = new Pool(gunModel(this.opts.gun), this.vmat, 1, false); this.world.root.add(gp.mesh); this.gunPools.set(this.opts.gun, gp); }
    for (const [id, q] of this.gunPools) q.mesh.visible = id === this.opts.gun;
    this.gunIdx = gp.take(); gp.paint(this.gunIdx, this.def.body, this.gun.color);
    if (this.ghost) { this.ghost.geometry.dispose(); this.ghost.removeFromParent(); }
    this.ghost = new THREE.Mesh(carModel(this.pStyle, true).geo, this.ghostMat); this.ghost.matrixAutoUpdate = false; this.ghost.visible = false; this.ghost.renderOrder = 3; this.world.root.add(this.ghost);
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.steerIn = 0; this.gasHeld = false; this.brakeHeld = false; this.nitroHeld = false; this.fireHeld = false; this.engineOff(); }
  // a frame's timestamp can be a little older than the clock read in start(): never step backwards
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); if (dt <= 0.001) return; this.last = now; this.frame(dt); this.render(); };
  render() { this.renderer.render(this.scene, this.camera); if (!this.noOverlay) this.drawOverlay(); }
  play() { this.load(this.stage, this.heatI, "intro"); }
  restartHeat() { if (this.mode === "attract") return; this.load(this.stage, this.heatI, "intro"); }

  // ---------------------------------------------------------------- stages and heats
  load(n: number, heat: number, mode: "attract" | "intro") {
    const sameHeat = n === this.stage && heat === this.heatI && this.tr && mode !== "attract" && this.mode !== "attract";
    if (!sameHeat) this.retries = 0;
    const freshStage = n !== this.stage || !this.plan || this.mode === "attract";
    this.stage = n; this.plan = stagePlan(n); this.heatI = clamp(heat, 0, this.plan.heats.length - 1); this.heat = this.plan.heats[this.heatI];
    this.R = rng(this.heat.seed + 5 + this.retries * 77);
    this.tr = buildTrack(this.heat.spec);
    const d = this.plan.diff;
    // the medal times come from a reference car (gets quicker in later stages), eased a little after each retry
    speedProfile(this.tr, 50 + d * 17, 13 + d * 6, 19 + d * 6, 76 + d * 10);
    const ease = 1 + Math.min(4, this.retries) * 0.05;
    for (let k = 1; k <= 4; k++) this.medalT[k] = this.tr.ideal * MEDAL_K[k] * ease;
    this.cpRef = this.tr.cps.map((s) => (this.tr.tRef[s] - this.tr.tRef[this.tr.startS]) * MEDAL_K[3] * ease);
    this.world.build(this.tr, this.plan.theme);
    this.mood = this.moodOverride ?? this.heat.mood;
    this.applyLight();
    this.buildCap();
    this.mode = mode === "attract" ? "attract" : "intro"; this.modeT = 0; this.countN = 4;
    this.autopilot = mode === "attract" || this.bot;
    for (const p of this.pops) p.on = false;
    this.smoke.clear(); this.fire.clear(); this.sparks.clear(); this.chips.clear(); this.streaks.clear(); this.glow.clear();
    for (const k of POWERS) this.powers[k] = 0;
    this.time = 0; this.slow = 1; this.cine = null; this.combo = 0; this.comboT = 0; this.shake = 0; this.cpI = 0; this.heatCoins = 0; this.stunt = 0;
    this.loopCamT = 0; this.jumpCamT = 0; this.takeCamT = 0; this.wasLoop = false; this.wallRideT = 0; this.loopDone = -1; this.pending = -1;
    const c = this.cs;
    Object.assign(c, { s: this.tr.gridS, w: this.heat.rivals > 0 ? -2.6 : 0, v: 0, vw: 0, air: false, airT: 0, inv: 2, steer: 0, slide: 0, boostT: 0, nitroOn: false, spin: 0, lastSafe: this.tr.gridS, fallS: -1e9, falls: 0, flash: 0, wallT: 0, frost: 0, lastV: 0 });
    c.hp = c.max; c.nitro = Math.max(c.nitro, 0.35);
    this.act.setup();
    this.placeCar(0);
    this.lives = Math.max(1, this.lives);
    this.snapCamera();
    if (mode === "attract") { this.cine = { kind: "attract", t: 0, dur: 1e9, x: 0, y: 0, z: 0, a: 0, r: 0, shot: 0 }; this.mode = "attract"; c.v = 30; this.music.menu(this.plan.theme.band); return; }
    this.opts.onCheckpoint(this.stage, this.heatI);
    const first = freshStage || this.heatI === 0;
    this.cine = { kind: "intro", t: 0, dur: first ? 6.2 : 4.6, x: c.x, y: c.y, z: c.z, a: this.R() * 6.28, r: 0, shot: 0 };
    if (first && !sameHeat) this.ev({ k: "stage", n, label: stageLabel(n), name: this.plan.name, world: this.plan.theme.name, cup: this.plan.cup, heats: this.plan.heats.length, fresh: this.heatI === 0, minutes: stageMinutes(this.plan), remix: this.plan.remix });
    const info = HEAT_INFO[this.heat.kind];
    this.ev({ k: "heat", no: this.heatI + 1, of: this.plan.heats.length, kind: this.heat.kind, title: info.title, hint: info.hint, color: info.color, track: this.heat.name, mood: MOOD_NAME[this.mood], retry: this.retries });
    sfx(first ? "world" : "heat_start");
    this.playMusic();
  }
  private applyLight() {
    const L = lightFor(this.plan.theme, this.mood); this.light = L;
    this.world.setLight(L);
    this.renderer.setClearColor(L.fog); this.renderer.toneMappingExposure = L.exposure;
  }
  playMusic() {
    const th = this.plan.theme, h: 0 | 1 | 2 = this.mode === "attract" ? 0 : this.act.bossOn() ? 2 : 1;
    this.music.play({ band: th.band, bpm: th.bpm + (this.heat.kind === "stunt" ? 4 : 0), root: th.root + ((this.stage * 5 + this.heatI * 2) % 7) - 3, seed: this.heat.seed % 100000, heat: h });
  }
  /** the corner speeds this car can carry (with braking ahead of them), for auto-gas and the autopilot */
  private buildCap() {
    const tr = this.tr, n = tr.n, cap = new Float32Array(n), grip = this.grip(), top = this.def.top * (1 + this.up("engine") * 0.018);
    for (let i = 0; i < n; i++) {
      let c = top + 14;
      const a = Math.abs(tr.kLat[i]);
      if (a > 1e-4 && !(tr.flags[i] & F_WALLRIDE)) { const help = -G * tr.B[i * 3 + 1] * Math.sign(tr.kLat[i]); c = Math.min(c, Math.sqrt(Math.max(4, grip * 0.92 + help) / a) * (tr.flags[i] & (tr.kLat[i] > 0 ? F_WALL_L : F_WALL_R) ? 1.12 : 1)); }
      if (tr.kNor[i] < -2e-4 && tr.flags[i] & F_SURF && !(tr.flags[i] & (F_LIP | F_LAND))) c = Math.min(c, Math.sqrt((G * Math.max(0.2, tr.N[i * 3 + 1])) / -tr.kNor[i]) * 1.2);
      cap[i] = Math.max(16, c);
    }
    for (let i = n - 2; i >= 0; i--) cap[i] = Math.min(cap[i], Math.sqrt(cap[i + 1] * cap[i + 1] + 2 * 20));
    this.capArr = cap;
  }

  // ---------------------------------------------------------------- the frame
  frame(rdt: number) {
    this.real += rdt;
    const dt = rdt * this.slow;
    this.S.uTime.value += rdt;
    this.time += this.mode === "play" ? dt : 0;
    this.modeT += rdt;
    if (this.pending >= 0) { this.pendingT -= rdt; if (this.pendingT <= 0) { const p = this.pending; this.pending = -1; this.load(Math.floor(p / 100), p % 100, "intro"); return; } }
    // slow-mo powers and cinematic slow-downs ease back to normal
    const want = this.cine && (this.cine.kind === "jump" || this.cine.kind === "takedown") && this.cine.t < 0.8 ? 0.42 : this.cine && (this.cine.kind === "boss" || this.cine.kind === "bossDown") ? 0.32 : this.mode === "finish" && this.modeT < 1 ? 0.55 : 1;
    this.slow = lerp(this.slow, want, 1 - Math.exp(-rdt * 10));
    if (this.mode === "intro") this.intro();
    this.input(rdt);
    this.physics(dt);
    this.placeCar(dt);
    this.act.update(dt);
    this.timers(dt);
    if (this.mode === "play") this.rules();
    else if (this.mode === "finish" && this.modeT > 3.6 && this.pending < 0) this.advance();
    else if (this.mode === "fail" && this.modeT > 2.6 && this.pending < 0) { this.retries++; this.queue(this.stage, this.heatI); }
    this.effects();
    this.updateCamera(rdt);
    this.world.follow(this.camPos, this.cp.x, this.cp.y, this.cp.z);
    this.world.update(dt, this.camPos, this.cs.vx, this.cs.vy, this.cs.vz);
    for (const s of [this.smoke, this.fire, this.sparks, this.chips, this.streaks, this.glow]) s.update(dt);
    this.wheelPool.commit(); for (const p of this.carPools.values()) p.commit(); for (const p of this.gunPools.values()) p.commit();
    this.engineSound();
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    if (this.mode === "play") { this.secs += rdt; this.kmAcc += Math.max(0, this.cs.v) * dt; }
  }
  private intro() {
    const c = this.cine; if (!c || c.kind !== "intro") { this.go(); return; }
    const left = c.dur - c.t, n = Math.ceil(left);
    if (n <= 3 && n < this.countN && n > 0) { this.countN = n; this.ev({ k: "count", n }); sfx("light"); }
    if (left <= 0) this.go();
  }
  private go() {
    if (this.mode !== "intro") return;
    this.mode = "play"; this.modeT = 0; this.time = 0; this.cine = null; this.countN = 0;
    this.ev({ k: "count", n: 0 }); sfx("go"); sfx("crowd", { delay: 0.2, gain: 0.6 });
    this.cs.v = Math.max(this.cs.v, 6); this.cs.boostT = 0.6;
    this.camOff.copy(this.camPos).sub(this.cp);
  }
  private queue(stage: number, heat: number) { this.pending = stage * 100 + heat; this.pendingT = 0.22; this.ev({ k: "warp" }); sfx("whoosh"); }
  /** the next heat, or the next stage, starts by itself */
  private advance() {
    if (this.heatI + 1 < this.plan.heats.length) { this.queue(this.stage, this.heatI + 1); return; }
    const bonus = 800 + Math.min(1500, this.stage * 25);
    this.addCoins(bonus);
    this.ev({ k: "stageDone", n: this.stage, coins: this.stageCoins + bonus, label: stageLabel(this.stage) });
    this.stageCoins = 0;
    sfx("stage_clear");
    this.opts.onTotals?.(this.kmAcc / 1000, this.bossesN, this.secs, this.stuntsN); this.kmAcc = 0; this.bossesN = 0; this.secs = 0; this.stuntsN = 0;
    this.pending = (this.stage + 1) * 100; this.pendingT = 1.6;
  }

  // ---------------------------------------------------------------- input
  private input(dt: number) {
    const c = this.cs, k = this.keys;
    let steer = this.steerIn;
    if (k.has("ArrowLeft") || k.has("a")) steer -= 1;
    if (k.has("ArrowRight") || k.has("d")) steer += 1;
    steer = clamp(steer, -1, 1);
    if (this.autopilot || this.mode === "finish" || this.mode === "attract") steer = this.autoSteer();
    if (this.mode === "intro") steer = 0;
    const rate = Math.abs(steer) > Math.abs(c.steer) ? 7 : 9;
    c.steer += clamp(steer - c.steer, -rate * dt, rate * dt);
    const wantNitro = this.mode === "play" && c.nitro > 0.02 && (this.autopilot ? this.autoNitro() : this.nitroHeld || k.has("Shift") || k.has("n"));
    if (wantNitro && !c.nitroOn) sfx("nitro");
    c.nitroOn = wantNitro;
    if (this.mode === "play" && (this.fireHeld || k.has(" ")) && !this.autoFire) this.act.wantFire = true; else this.act.wantFire = false;
  }
  gasIn() {
    if (this.mode === "intro") return 0;
    if (this.mode === "finish") return 0;
    const c = this.cs;
    const assist = this.autopilot || this.mode === "attract" || (this.autoGas && !this.brakeHeld);
    if (!assist) return this.gasHeld || this.keys.has("ArrowUp") || this.keys.has("w") ? 1 : 0;
    if (c.air) return 1;
    const look = clamp(Math.round(c.s + Math.max(4, c.v * 0.3)), 0, this.tr.n - 1), t = this.capArr[look];
    if (c.v > t * 1.03) return 0;
    return 1;
  }
  brakeIn() {
    if (this.mode === "finish") return 1;
    if (this.mode === "intro") return 0;
    const c = this.cs;
    if (this.brakeHeld || this.keys.has("ArrowDown") || this.keys.has("s")) return 1;
    const assist = this.autopilot || this.mode === "attract" || this.autoGas;
    if (assist && !c.air) { const look = clamp(Math.round(c.s + Math.max(4, c.v * 0.3)), 0, this.tr.n - 1); if (c.v > this.capArr[look] * 1.1) return 0.7; }
    return 0;
  }
  private autoSteer() {
    const c = this.cs;
    let target = this.act.lineW(c.s) ?? 0;
    target = this.act.dodgeW(c.s, target);
    target = clamp(target, -this.tr.half + 2, this.tr.half - 2);
    return clamp((target - c.w) * 0.32 - c.vw * 0.1, -1, 1);
  }
  private autoNitro() {
    const c = this.cs; if (c.air || c.nitro < 0.25) return false;
    const a = clamp(Math.round(c.s + 30), 0, this.tr.n - 1), b = clamp(Math.round(c.s + 110), 0, this.tr.n - 1);
    return this.capArr[a] > this.topSpeed() + 2 && this.capArr[b] > this.topSpeed();
  }

  // ---------------------------------------------------------------- the car
  private physics(dt: number) {
    const c = this.cs;
    if (c.inv > 0) c.inv -= dt;
    if (c.boostT > 0) c.boostT -= dt;
    if (c.frost > 0) c.frost -= dt;
    if (c.nitroOn) { c.nitro = Math.max(0, c.nitro - dt * 0.24 / (1 + this.up("nitro") * 0.06)); if (c.nitro <= 0) c.nitroOn = false; }
    c.lastV = c.v;
    if (c.air) this.flight(dt); else this.drive(dt);
  }
  private drive(dt: number) {
    const c = this.cs, tr = this.tr, F = frameAt(tr, c.s, this.F), i = F.i, fl = tr.flags[i], half = tr.half;
    if (c.s >= tr.n - 3) { c.s = tr.n - 3; c.v = 0; }
    if (!(fl & F_SURF)) { this.takeoff(false); return; }
    const kN = tr.kNor[i], kL = tr.kLat[i];
    const stick = fl & (F_LOOP | F_WALLRIDE | F_HELIX) ? G * 0.75 : 0;
    const Fn = c.v * c.v * kN + G * F.ny + stick;
    if (Fn < -0.5 && c.v > 8) { this.takeoff(false); return; }
    const top = this.topSpeed() * (c.frost > 0 ? 0.8 : 1), acc = this.accel();
    const gas = this.gasIn(), brake = this.brakeIn();
    let a = 0;
    if (gas > 0) a += gas * (acc * Math.max(0, 1 - c.v / top) + 0.5);
    if (c.v > top) a -= (c.v - top) * 0.9;
    if (brake > 0) a -= brake * (c.v > 0.5 ? (this.mode === "finish" ? 34 : 26) : 7);
    if (gas === 0 && brake === 0) a -= 1.5 + Math.abs(c.v) * 0.012;
    a -= G * F.ty;
    // lateral: the tyres hold the line you ask for, up to their grip (helped by the banking and by the load)
    const grip = this.grip() * clamp(0.55 + (0.45 * Fn) / G, 0.25, 1.9);
    const p = -G * F.by - c.v * c.v * kL;
    const vwMax = 8.4 * this.def.handling * clamp(0.32 + Math.abs(c.v) / 34, 0.32, 1.3);
    let tyre = (c.steer * vwMax - c.vw) * 7 - p;
    let slide = 0;
    if (Math.abs(tyre) > grip) { slide = Math.abs(tyre) - grip; tyre = Math.sign(tyre) * grip; }
    c.vw += (p + tyre) * dt;
    c.slide = lerp(c.slide, clamp(slide / 10, 0, 1), 1 - Math.exp(-dt * 8));
    a -= c.slide * 5;
    c.v = Math.max(-7, c.v + a * dt);
    const den = clamp(1 - kL * c.w, 0.5, 1.6);
    c.s += (c.v / den) * dt;
    c.w += c.vw * dt;
    c.wheel += (c.v / 0.4) * dt;
    // boost pads
    if (fl & F_BOOST && c.boostT < 1.1) { c.v = Math.max(c.v, Math.min(top + 26, c.v + 18)); c.boostT = 1.5; sfx("boost"); this.shake = Math.max(this.shake, 0.25); this.addNitro(0.04); }
    // walls and the edge
    const hw = CAR_HW;
    if (c.w < -half + hw) { if (fl & F_WALL_L) this.wallHit(-1, -half + hw); else if (c.w < -half - 0.7) { this.takeoff(true); return; } }
    if (c.w > half - hw) { if (fl & F_WALL_R) this.wallHit(1, half - hw); else if (c.w > half + 0.7) { this.takeoff(true); return; } }
    if (c.wallT > 0) c.wallT -= dt;
    // a safe place to come back to
    if (!(fl & (F_LOOP | F_WALLRIDE | F_LIP | F_LAND | F_HELIX)) && F.ny > 0.75 && Math.abs(c.w) < half - 1.5 && c.s > tr.startS) c.lastSafe = c.s;
    // stunts on the surface
    if (fl & F_LOOP) { if (!this.wasLoop) { this.wasLoop = true; this.loopEnter(i); } } else if (this.wasLoop) { this.wasLoop = false; if (this.loopDone !== i) { this.loopDone = i; this.stuntPts("LOOP!", 300); } }
    if (fl & F_WALLRIDE) { this.wallRideT += dt; } else if (this.wallRideT > 0) { if (this.wallRideT > 0.8) this.stuntPts("WALL RIDE", 250); this.wallRideT = 0; }
    if (c.slide > 0.35 && Math.abs(c.v) > 20) { this.addNitro(dt * 0.05); this.skidT -= dt; if (this.skidT <= 0) { this.skidT = 0.5; sfx("skid", { gain: c.slide }); } }
  }
  private wallHit(side: number, at: number) {
    const c = this.cs, imp = Math.abs(c.vw);
    c.w = at; c.vw = -side * Math.max(0.6, imp * 0.3);
    c.v *= 1 - Math.min(0.22, imp * 0.012);
    const fx = this.cp.x + this.cl.x * -side * 1.1, fy = this.cp.y + 0.6, fz = this.cp.z + this.cl.z * -side * 1.1;
    if (imp > 6 && c.wallT <= 0) {
      c.wallT = 0.4; sfx(imp > 12 ? "crash" : "bump"); this.shake = Math.max(this.shake, Math.min(1, imp * 0.05));
      if (imp > 11) this.damage((imp - 11) * 1.6, false);
      for (let k = 0; k < 10; k++) this.sparks.spawn(fx, fy, fz, (Math.random() - 0.5) * 8 + this.cs.vx * 0.5, Math.random() * 5, (Math.random() - 0.5) * 8 + this.cs.vz * 0.5, 0.4, 0.5, 0.08, 0xffd88a, 1, 12, 0.5);
    } else {
      this.scrapeT -= 0.016; if (this.scrapeT <= 0) { this.scrapeT = 0.35; sfx("scrape", { gain: 0.6 }); }
      if (Math.random() < 0.6) this.sparks.spawn(fx, fy, fz, this.cs.vx * 0.6 + (Math.random() - 0.5) * 4, Math.random() * 3, this.cs.vz * 0.6 + (Math.random() - 0.5) * 4, 0.3, 0.4, 0.06, 0xffc86a, 1, 10, 0.4);
    }
  }
  /** off the surface: a crest, a ramp lip, a gap, or over the edge */
  private takeoff(edge: boolean) {
    const c = this.cs, F = frameAt(this.tr, c.s, this.F);
    c.x = F.x + F.bx * c.w; c.y = F.y + F.by * c.w; c.z = F.z + F.bz * c.w;
    c.vx = F.tx * c.v + F.bx * c.vw; c.vy = F.ty * c.v + F.by * c.vw; c.vz = F.tz * c.v + F.bz * c.vw;
    tM.makeBasis(tV.set(-F.bx, -F.by, -F.bz), tV2.set(F.nx, F.ny, F.nz), tV3.set(F.tx, F.ty, F.tz)); this.qAir.setFromRotationMatrix(tM);
    c.air = true; c.airT = 0; c.spin = 0; c.nitroOn = c.nitroOn && !edge;
    this.wasLoop = false;
    const lip = this.tr.flags[Math.max(0, F.i - 2)] & F_LIP || this.tr.flags[F.i] & F_LIP;
    if (lip) { sfx("jump"); if (this.mode === "play" && this.jumpCamT <= 0 && c.v > 28 && (this.mode === "play")) this.jumpCam(); }
  }
  private flight(dt: number) {
    const c = this.cs, tr = this.tr;
    c.airT += dt;
    c.vy -= G_AIR * dt;
    const drag = 1 - dt * 0.03; c.vx *= drag; c.vz *= drag;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    c.wheel += (c.v / 0.4) * dt * 0.98;
    // where we are over the track
    const sN = nearestS(tr, c.x, c.y, c.z, c.s, 140), F = frameAt(tr, sN, this.F2);
    const dx = c.x - F.x, dy = c.y - F.y, dz = c.z - F.z;
    const h = dx * F.nx + dy * F.ny + dz * F.nz, u = dx * F.bx + dy * F.by + dz * F.bz;
    if (Math.abs(h) < 40) c.s = Math.max(c.s - 2, sN);
    const sp = Math.hypot(c.vx, c.vy, c.vz); c.v = sp;
    // turn in the air: spin with the stick, or let the car level itself for the landing
    const steer = this.mode === "play" && !this.autopilot ? c.steer : 0;
    if (Math.abs(steer) > 0.3) {
      const r = -steer * 3.4 * this.def.air * dt; c.spin += r;
      tQ.setFromAxisAngle(tV.set(0, 1, 0).applyQuaternion(this.qAir), r); this.qAir.premultiply(tQ);
    } else {
      // the landing frame: the track's up, facing along the flight
      const vn = c.vx * F.nx + c.vy * F.ny + c.vz * F.nz;
      tV3.set(c.vx - F.nx * vn, c.vy - F.ny * vn, c.vz - F.nz * vn); if (tV3.lengthSq() < 1) tV3.set(F.tx, F.ty, F.tz); tV3.normalize();
      tV2.set(F.nx, F.ny, F.nz); tV.crossVectors(tV2, tV3).normalize(); tV3.crossVectors(tV, tV2);
      tM.makeBasis(tV, tV2, tV3); tQ2.setFromRotationMatrix(tM);
      this.qAir.slerp(tQ2, 1 - Math.exp(-dt * 3.2 * this.def.air));
    }
    // land
    const vN = c.vx * F.nx + c.vy * F.ny + c.vz * F.nz;
    if (tr.flags[F.i] & F_SURF && Math.abs(u) < tr.half + 0.4 && h < 0.3 && h > -3.2 && vN < 0.5) { this.land(sN, u, F, vN); return; }
    // hit the land below, or fell into the sea, the lava or the void
    const gy = this.world.groundAt(c.x, c.z);
    if (c.y < gy + 0.6 || c.y < tr.minY - 70 || c.airT > 8) this.fall(c.y < gy + 0.6);
  }
  private land(s: number, u: number, F: Frame, vN: number) {
    const c = this.cs, imp = -vN;
    const vT = c.vx * F.tx + c.vy * F.ty + c.vz * F.tz, vB = c.vx * F.bx + c.vy * F.by + c.vz * F.bz;
    tV.set(0, 1, 0).applyQuaternion(this.qAir);
    const upDot = tV.x * F.nx + tV.y * F.ny + tV.z * F.nz;
    c.air = false; c.s = s; c.w = clamp(u, -this.tr.half + CAR_HW, this.tr.half - CAR_HW); c.v = Math.max(4, vT); c.vw = clamp(vB, -10, 10);
    c.pitchV = -Math.min(1.2, imp * 0.05);
    const air = c.airT, spun = Math.abs(c.spin);
    if (upDot < 0.25) { this.damage(22, false); c.v *= 0.55; sfx("crash"); this.shake = 0.9; this.burst(c.x, c.y, c.z, 0xffb070, 16); }
    else if (imp > 13) { sfx("land_big"); this.shake = Math.max(this.shake, Math.min(1, imp * 0.04)); if (imp > 22) this.damage((imp - 22) * 1.1, false); this.dust(this.cp.x, this.cp.y, this.cp.z, 10); }
    else if (air > 0.25) { sfx("land", { gain: Math.min(1, 0.4 + imp * 0.05) }); this.dust(this.cp.x, this.cp.y, this.cp.z, 5); }
    if (this.mode === "play" && upDot >= 0.25) {
      if (spun > 5.6) this.stuntPts(spun > 11.5 ? "720 SPIN!" : "360 SPIN!", spun > 11.5 ? 900 : 450);
      if (air > 1.3) this.stuntPts(air > 2.4 ? "HUGE AIR!" : "BIG AIR", Math.round(air * 120));
      if (air > 0.7 && upDot > 0.96) { this.stuntPts("PERFECT LANDING", 150); this.addNitro(0.12); }
    }
    if (this.cine?.kind === "jump") this.cine.dur = Math.min(this.cine.dur, this.cine.t + 0.45);
  }
  /** off the track: back to the last safe stretch with a push (after three falls in one place, past the hazard) */
  fall(crash: boolean) {
    const c = this.cs, tr = this.tr;
    if (crash) { this.burst(c.x, c.y + 0.5, c.z, 0xff8a3a, 24); sfx("crash"); } else sfx("fall");
    let s = c.lastSafe;
    if (Math.abs(s - c.fallS) < 90) c.falls++; else c.falls = 1;
    c.fallS = s;
    if (c.falls >= 3) { s = this.safeAfter(Math.max(c.s, s)); c.falls = 0; this.ev({ k: "toast", text: "Skip ahead — keep going!", color: "#2af0ff" }); }
    c.s = clamp(s - 8, tr.startS, tr.finishS - 20); c.w = 0; c.vw = 0; c.air = false; c.inv = 2; c.flash = 1; c.spin = 0;
    c.v = Math.max(30, Math.min(this.capArr[Math.round(c.s)] * 0.9, this.topSpeed()));
    c.boostT = 1;
    this.ev({ k: "fall" }); sfx("respawn", { delay: 0.12 });
    if (this.cine && this.cine.kind !== "boss" && this.cine.kind !== "bossDown") this.cine = null;
    this.placeCar(0); this.snapCamera();
  }
  private safeAfter(s: number) {
    const tr = this.tr, bad = F_LOOP | F_WALLRIDE | F_LIP | F_LAND | F_HELIX;
    let i = Math.round(s) + 10;
    for (; i < tr.finishS - 40; i++) {
      let ok = true;
      for (let j = i; j < i + 30; j++) if (!(tr.flags[j] & F_SURF) || tr.flags[j] & bad || tr.N[j * 3 + 1] < 0.8) { ok = false; break; }
      if (ok) return i + 10;
    }
    return Math.min(tr.finishS - 30, Math.round(s) + 60);
  }
  damage(n: number, shot: boolean) {
    const c = this.cs;
    if (this.mode !== "play" || c.inv > 0) return;
    if (this.powers.shield > 0) { sfx("shield_hit"); this.burst(this.cp.x, this.cp.y + 1, this.cp.z, 0x5ad8ff, 6); return; }
    c.hp -= n / this.armor(); c.flash = 1; this.shake = Math.max(this.shake, shot ? 0.35 : 0.5);
    if (c.hp <= 0) this.wreck();
  }
  private wreck() {
    const c = this.cs;
    this.burst(this.cp.x, this.cp.y + 0.8, this.cp.z, 0xff7a2a, 30); sfx("boom_big");
    this.lives--; this.opts.onLives(Math.max(1, this.lives));
    if (this.lives <= 0) {
      this.lives = START_LIVES; this.opts.onLives(this.lives);
      this.ev({ k: "heatFail", text: "Out of hearts — the heat starts again" }); this.mode = "fail"; this.modeT = 0; sfx("out"); return;
    }
    this.ev({ k: "heart", lives: this.lives });
    c.hp = c.max;
    this.fall(false);
  }
  addNitro(k: number) { this.cs.nitro = Math.min(1, this.cs.nitro + k); }
  addCoins(n: number) { this.coins += n; this.heatCoins += n; this.stageCoins += n; this.opts.onCoins(this.coins); }
  stuntPts(text: string, pts: number) {
    if (this.mode !== "play") return;
    this.stunt += pts; this.stuntsN++; this.addNitro(0.06);
    this.addCoins(Math.round(pts / 25) * (this.heat.kind === "stunt" ? 2 : 1));
    this.ev({ k: "stunt", text, pts }); sfx("stunt", { gain: 0.7 });
    this.popAt(this.cp.x, this.cp.y + 3.2, this.cp.z, text, "#ff7ad8", true);
  }
  private loopEnter(i: number) {
    if (this.mode !== "play" || this.loopCamT > 0) return;
    if (!this.tr.segs.some((g) => g.kind === "loop" && i >= g.s0 - 2 && i <= g.s1)) return;
    // loops ride on the chase camera, which rolls with the track (a loop's walls hide the car from any side angle)
    this.loopCamT = 14; sfx("loop");
  }
  private jumpCam() {
    if (this.cine) return;
    this.jumpCamT = 9;
    const c = this.cs, side = this.R() < 0.5 ? -1 : 1, sp = Math.hypot(c.vx, c.vz) || 1, fx = c.vx / sp, fz = c.vz / sp;
    this.cine = { kind: "jump", t: 0, dur: 2.4, x: c.x + fx * sp * 0.55 - fz * side * 17, y: c.y + 3.5, z: c.z + fz * sp * 0.55 + fx * side * 17, a: 0, r: 0, shot: 0 };
  }
  takedownCam(x: number, y: number, z: number) {
    if (this.cine || this.takeCamT > 0 || this.mode !== "play") return;
    this.takeCamT = 16;
    const side = this.R() < 0.5 ? -1 : 1;
    this.cine = { kind: "takedown", t: 0, dur: 1.4, x: x - this.cl.x * side * 9 + this.cf.x * 6, y: y + 2.4, z: z - this.cl.z * side * 9 + this.cf.z * 6, a: 0, r: 0, shot: 0 };
  }
  startBossCine(x: number, y: number, z: number) { this.cine = { kind: "boss", t: 0, dur: 2.8, x, y, z, a: Math.atan2(this.cf.x, this.cf.z) + 2.3, r: 26, shot: 0 }; }
  startBossDownCine(x: number, y: number, z: number) { this.bossesN++; this.cine = { kind: "bossDown", t: 0, dur: 2.7, x, y, z, a: Math.atan2(this.cf.x, this.cf.z) - 2, r: 22, shot: 0 }; }

  // ---------------------------------------------------------------- rules: checkpoints, the finish
  private rules() {
    const c = this.cs, tr = this.tr;
    while (this.cpI < tr.cps.length && c.s >= tr.cps[this.cpI]) {
      const k = this.cpI++, ref = this.cpRef[k];
      const split = this.heat.kind === "trial" || this.heat.kind === "coins" ? this.time - ref : null;
      this.world.passGate(k); sfx("checkpoint"); if (split !== null && split < 0) sfx("split_good", { delay: 0.15 });
      this.fov += 6; this.addNitro(0.08);
      this.ev({ k: "cp", no: k + 1, of: tr.cps.length, split });
      if (this.heat.kind === "elim") { const out = this.act.eliminate(); if (out === "you") { this.failHeat("Eliminated! Stay out of last place"); return; } }
    }
    if (c.s >= tr.finishS && !c.air) this.finishLine();
  }
  private finishLine() {
    const kind = this.heat.kind;
    if (kind === "boss" && this.act.bossAlive()) {
      // the boss still stands: round again from the start
      const c = this.cs; c.s = this.tr.startS + 30; c.lastSafe = c.s; c.flash = 1; this.cpI = 0;
      this.ev({ k: "warn", text: "The boss still stands — another lap!" }); sfx("alarm"); this.placeCar(0); this.snapCamera(); this.act.lap();
      return;
    }
    const t = this.time, pos = this.act.rank();
    let medal: Medal = 0; for (let k = 4; k >= 1; k--) if (t <= this.medalT[k]) { medal = k as Medal; break; }
    if ((kind === "race" || kind === "elim") && pos > 3) { this.failHeat(`You finished ${ordinal(pos)} — top 3 to go through`); return; }
    if (kind === "trial" && medal === 0) { this.failHeat("No medal — beat the bronze time"); return; }
    const reward = Math.round(120 + Math.sqrt(this.stage) * 30 + [0, 80, 160, 320, 600][medal] + (kind === "race" || kind === "elim" ? [0, 400, 250, 150][pos] ?? 0 : 0) + this.stunt / 10);
    this.addCoins(reward);
    const key = `${this.stage}-${this.heatI}`;
    const record = this.opts.onHeat?.(key, t, medal, this.heatI) ?? false;
    this.ev({ k: "heatDone", no: this.heatI + 1, of: this.plan.heats.length, medal, time: t, pos, coins: this.heatCoins, record, kind });
    sfx("finish"); if (medal >= 3) sfx("medal_gold", { delay: 0.5 }); else if (medal === 2) sfx("medal_silver", { delay: 0.5 }); else if (medal === 1) sfx("medal_bronze", { delay: 0.5 });
    if (record) sfx("record", { delay: 1.1 });
    this.mode = "finish"; this.modeT = 0;
    this.cine = { kind: "finish", t: 0, dur: 1e9, x: 0, y: 0, z: 0, a: Math.atan2(this.cf.x, this.cf.z) + 0.6, r: 11, shot: 0 };
    this.fireworks();
    this.music.setHeat(1);
  }
  failHeat(text: string) { if (this.mode !== "play") return; this.mode = "fail"; this.modeT = 0; this.ev({ k: "heatFail", text }); sfx("eliminated"); }

  // ---------------------------------------------------------------- timers, powers, bombs
  private timers(dt: number) {
    for (const k of POWERS) if (this.powers[k] > 0) { this.powers[k] -= dt; if (this.powers[k] <= 0) this.powers[k] = 0; }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.loopCamT -= dt; this.jumpCamT -= dt; this.takeCamT -= dt;
    this.shake = Math.max(0, this.shake - dt * 1.8);
    if (this.cs.flash > 0) this.cs.flash = Math.max(0, this.cs.flash - dt * 3);
    const rate = 1 + this.up("recharge") * 0.08, mx = this.bombCap;
    for (const k of this.bombKinds) {
      const n = this.bombN.get(k) ?? 0; if (n >= mx) continue;
      const t = (this.bombT.get(k) ?? 0) + dt * rate, need = this.act.bombRecharge(k);
      if (t >= need) { this.bombN.set(k, n + 1); this.bombT.set(k, 0); } else this.bombT.set(k, t);
    }
  }
  power(id: PowerId) {
    this.powers[id] = POWER_SECS[id] * (1 + this.up("luck") * 0.05);
    this.ev({ k: "pickup", what: POWER_NAME[id], color: POWER_COLOR[id] });
    sfx(id as RibbonSfx);
  }

  // ---------------------------------------------------------------- placing the car
  placeCar(dt: number) {
    const c = this.cs, tr = this.tr;
    if (!c.air) {
      const F = frameAt(tr, c.s, this.F);
      c.x = F.x + F.bx * c.w; c.y = F.y + F.by * c.w; c.z = F.z + F.bz * c.w;
      c.vx = F.tx * c.v + F.bx * c.vw; c.vy = F.ty * c.v + F.by * c.vw; c.vz = F.tz * c.v + F.bz * c.vw;
      // the car's attitude: the track's frame, the nose turned a little into a slide, pitch and roll from the forces
      const beta = Math.atan2(c.vw, Math.max(6, Math.abs(c.v))) * 0.6 + c.steer * c.slide * 0.35;
      const cb = Math.cos(beta), sb = Math.sin(beta);
      this.cf.set(F.tx * cb + F.bx * sb, F.ty * cb + F.by * sb, F.tz * cb + F.bz * sb);
      this.cu.set(F.nx, F.ny, F.nz);
      if (dt > 0) {
        const along = (c.v - c.lastV) / dt, lat = c.steer * Math.abs(c.v) * 0.1;
        c.pitchV = lerp(c.pitchV, clamp(-along * 0.006, -0.06, 0.06), 1 - Math.exp(-dt * 6));
        c.rollV = lerp(c.rollV, clamp(lat * 0.012, -0.07, 0.07), 1 - Math.exp(-dt * 6));
      }
      this.cl.crossVectors(this.cu, this.cf).normalize();
      this.cu.addScaledVector(this.cf, c.pitchV).addScaledVector(this.cl, c.rollV).normalize();
      this.cf.addScaledVector(this.cu, -this.cf.dot(this.cu)).normalize();
      this.cl.crossVectors(this.cu, this.cf).normalize();
      this.cp.set(c.x, c.y, c.z);
    } else {
      tM.makeRotationFromQuaternion(this.qAir);
      this.cl.setFromMatrixColumn(tM, 0); this.cu.setFromMatrixColumn(tM, 1); this.cf.setFromMatrixColumn(tM, 2);
      this.cp.set(c.x, c.y, c.z);
    }
    this.carM.makeBasis(this.cl, this.cu, this.cf); this.carM.setPosition(this.cp);
    const pool = this.carPools.get(this.pStyle)!; pool.placeM(this.pIdx, this.carM);
    pool.effects(this.pIdx, c.flash * 0.6 + (c.inv > 0 && Math.floor(this.real * 12) % 2 === 0 ? 0.25 : 0), 1 + (c.nitroOn ? 1.2 : 0));
    const cm = this.carInfo.get(this.pStyle)!;
    this.drawWheels(cm, this.carM, this.pWheels, c.steer, c.wheel);
    // the roof gun turns to its target
    const gp = this.gunPools.get(this.opts.gun)!;
    const [gx, gy, gz] = cm.gun;
    tA.makeRotationY(this.act.gunYaw); tA.setPosition(gx, gy, gz); tB.multiplyMatrices(this.carM, tA); gp.placeM(this.gunIdx, tB);
    this.gunPos.set(0, 0.3, 0.8).applyMatrix4(tB);
    // the gold ghost
    if (this.ghost) {
      const show = (this.heat.kind === "trial" || this.heat.kind === "coins") && this.mode === "play";
      this.ghost.visible = show;
      if (show) {
        const sg = sAtTime(tr, this.time, MEDAL_K[3] * (1 + Math.min(4, this.retries) * 0.05)), G2 = frameAt(tr, sg, this.F3);
        tM.makeBasis(tV.set(-G2.bx, -G2.by, -G2.bz), tV2.set(G2.nx, G2.ny, G2.nz), tV3.set(G2.tx, G2.ty, G2.tz)); tM.setPosition(G2.x, G2.y + 0.02, G2.z);
        this.ghost.matrix.copy(tM); this.ghost.matrixWorldNeedsUpdate = true;
      }
    }
  }
  /** a car's four wheels: placed on the body's matrix, the front pair steering, all spinning */
  drawWheels(cm: CarModel, M: THREE.Matrix4, idx: number[], steer: number, spin: number) {
    for (let k = 0; k < idx.length && k < cm.wheels.length; k++) {
      if (idx[k] < 0) continue;
      const [x, y, z] = cm.wheels[k];
      tA.makeRotationX(spin);
      if (z > 0) { tB.makeRotationY(-steer * 0.38); tA.premultiply(tB); }
      tA.scale(tS.set(cm.wheelW, cm.wheelR, cm.wheelR)); tA.setPosition(x, y, z);
      tB.multiplyMatrices(M, tA); this.wheelPool.placeM(idx[k], tB);
    }
  }

  // ---------------------------------------------------------------- effects
  private effects() {
    const c = this.cs, cm = this.carInfo.get(this.pStyle)!;
    if (this.mode === "attract" && !this.cine) return;
    // nitro and boost flames out of the exhausts
    if ((c.nitroOn || c.boostT > 0.4) && Math.random() < 0.9) {
      for (const [ex, ey, ez] of cm.exhaust) {
        tV.set(ex, ey, ez).applyMatrix4(this.carM);
        const sp = 6 + Math.random() * 4;
        this.fire.spawn(tV.x, tV.y, tV.z, c.vx * 0.85 - this.cf.x * sp, c.vy * 0.85 - this.cf.y * sp, c.vz * 0.85 - this.cf.z * sp, 0.22, 0.7, 0.15, c.nitroOn ? 0x4ab0ff : 0xff8a3a, 1, 0, 2);
      }
    }
    // tyre smoke in slides
    if (!c.air && c.slide > 0.45 && Math.abs(c.v) > 14 && Math.random() < c.slide * 0.7) {
      const k = Math.floor(Math.random() * Math.min(4, cm.wheels.length)), wv = cm.wheels[k] ?? [0, 0, -1.4];
      tV.set(wv[0], 0.1, wv[2]).applyMatrix4(this.carM);
      this.smoke.spawn(tV.x, tV.y, tV.z, c.vx * 0.55 + (Math.random() - 0.5) * 2, 0.6 + Math.random() * 0.6, c.vz * 0.55 + (Math.random() - 0.5) * 2, 0.75, 0.5, 2.0, 0xe8e8ec, 0.26, -0.4, 1.4);
    }
    // speed streaks rushing past the camera
    const fast = Math.abs(c.v) > 46 || c.nitroOn || c.boostT > 0;
    if (fast && !this.cine && Math.random() < (c.nitroOn ? 0.9 : 0.5)) {
      const a = Math.random() * 6.28, r = 3 + Math.random() * 5;
      tV.copy(this.camPos).addScaledVector(this.cf, 14 + Math.random() * 10).addScaledVector(this.cl, Math.cos(a) * r).addScaledVector(this.cu, Math.sin(a) * r * 0.7);
      this.streaks.spawn(tV.x, tV.y, tV.z, c.vx * 0.2, c.vy * 0.2, c.vz * 0.2, 0.25, 0.08, 0.05, c.nitroOn ? 0x8ad8ff : 0xffffff, 0.5, 0, 0, 6);
    }
    // a soft glow under the car at night and through tunnels
    if (this.tr.flags[Math.round(c.s)] & F_TUNNEL && Math.random() < 0.3) this.glow.spawn(this.cp.x, this.cp.y + 0.1, this.cp.z, c.vx, c.vy, c.vz, 0.12, 4, 4, 0x2af0ff, 0.25);
  }
  burst(x: number, y: number, z: number, col: number, n: number) {
    for (let i = 0; i < n; i++) this.fire.spawn(x, y, z, (Math.random() - 0.5) * 14, Math.random() * 9, (Math.random() - 0.5) * 14, 0.5 + Math.random() * 0.4, 1.4, 0.3, col, 1, 6, 1.5);
    for (let i = 0; i < n / 2; i++) this.smoke.spawn(x, y, z, (Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6, 1.6, 1.5, 5, 0x3a3a40, 0.5, -0.5, 1);
    for (let i = 0; i < n / 2; i++) this.chips.spawn(x, y, z, (Math.random() - 0.5) * 16, 4 + Math.random() * 8, (Math.random() - 0.5) * 16, 1.6, 0.35, 0.35, 0x2a2c34, 1, 18, 0.3);
  }
  sparkBurst(x: number, y: number, z: number, col: number, n: number) { for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * 12, Math.random() * 7, (Math.random() - 0.5) * 12, 0.35 + Math.random() * 0.2, 0.5, 0.08, col, 1, 12, 0.5); }
  dust(x: number, y: number, z: number, n: number) { for (let i = 0; i < n; i++) this.smoke.spawn(x + (Math.random() - 0.5) * 3, y + 0.3, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 1.1, 1, 3.2, 0xd8d0c8, 0.4, -0.4, 1.6); }
  fireworks() {
    const cols = [0xff4d6d, 0x2af0ff, 0xffd23a, 0x7cff4f, 0xff7a2a, 0xb06aff];
    for (let b = 0; b < 7; b++) {
      const x = this.cp.x + (Math.random() - 0.5) * 60, y = this.cp.y + 22 + Math.random() * 20, z = this.cp.z + (Math.random() - 0.5) * 60, col = cols[b % cols.length];
      for (let k = 0; k < 24; k++) { const a = Math.random() * 6.28, e = Math.random() * 3.14, s = 9 + Math.random() * 6; this.fire.spawn(x, y, z, Math.cos(a) * Math.sin(e) * s, Math.cos(e) * s, Math.sin(a) * Math.sin(e) * s, 1.3 + Math.random(), 1.3, 0.3, col, 1, 4, 0.7); }
    }
  }
  popAt(x: number, y: number, z: number, text: string, color = "#ffffff", big = false) { const p = this.pops.find((q) => !q.on) ?? this.pops[0]; p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; }
  ev(e: GameEvent) { if (this.mode === "attract") return; this.opts.onEvent(e); }
  snd(k: RibbonSfx, x: number, y: number, z: number, gain = 1, rate?: number) {
    if (this.mode === "attract") return;
    const dx = x - this.camPos.x, dy = y - this.camPos.y, dz = z - this.camPos.z, d = Math.hypot(dx, dy, dz);
    if (d > 300) return;
    tV.set(dx, dy, dz); this.camera.getWorldDirection(tV2); tV3.crossVectors(tV2, this.camera.up).normalize();
    const pan = clamp((tV.dot(tV3) / (d + 6)) * 1.3, -0.9, 0.9);
    sfx(k, { pan, gain: gain * clamp(1.15 - d / 260, 0.1, 1), rate });
  }

  // ---------------------------------------------------------------- cameras
  snapCamera() {
    this.camUp.copy(this.cu);
    this.camOff.copy(this.cf).multiplyScalar(-8).addScaledVector(this.cu, 2.8);
    this.camPos.copy(this.cp).add(this.camOff);
    this.camLook.copy(this.cp).addScaledVector(this.cf, 6);
    this.camera.position.copy(this.camPos); this.camera.up.copy(this.camUp); this.camera.lookAt(this.camLook);
  }
  private updateCamera(rdt: number) {
    const c = this.cs, cam = this.camera;
    const cn = this.cine;
    if (cn) {
      cn.t += rdt;
      if (cn.t >= cn.dur || (cn.kind === "loop" && c.s > cn.r + 8) || (cn.kind === "jump" && !c.air && cn.t > 1.2)) { this.cine = null; this.camOff.copy(this.camPos).sub(this.cp); }
      else { this.cineCam(cn, rdt); this.applyFov(rdt, cn.kind === "jump" || cn.kind === "loop" ? 52 : cn.kind === "intro" ? 58 : 56); return; }
    }
    // the chase camera: behind and above, rolling with the track through loops and wall rides
    const sp = Math.abs(c.v);
    const F = frameAt(this.tr, c.s + 4, this.F3);
    if (!c.air) tV.set(F.tx, F.ty, F.tz); else { tV.set(c.vx, c.vy * 0.5, c.vz); if (tV.lengthSq() < 1) tV.copy(this.cf); tV.normalize(); }
    if (!c.air) tV2.set(F.nx, F.ny, F.nz); else tV2.copy(this.camUp).lerp(WUP, 0.04).normalize();
    this.camUp.lerp(tV2, 1 - Math.exp(-rdt * 5)).normalize();
    const dist = 6.4 + sp * 0.055 + (c.nitroOn ? 0.8 : 0), hgt = 2.0 + sp * 0.014;
    tV3.copy(tV).multiplyScalar(-dist).addScaledVector(this.camUp, hgt);
    this.camOff.lerp(tV3, 1 - Math.exp(-rdt * 6.5));
    this.camPos.copy(this.cp).add(this.camOff);
    // never under the land
    if (this.camUp.y > 0.6) { const gy = this.world.groundAt(this.camPos.x, this.camPos.z) + 1.2; if (this.camPos.y < gy) this.camPos.y = gy; }
    if (this.shake > 0) this.camPos.addScaledVector(this.cl, (Math.random() - 0.5) * this.shake * 0.5).addScaledVector(this.camUp, (Math.random() - 0.5) * this.shake * 0.4);
    this.camLook.copy(this.cp).addScaledVector(tV, 7).addScaledVector(this.camUp, 1.1);
    cam.position.copy(this.camPos); cam.up.copy(this.camUp); cam.lookAt(this.camLook);
    this.camYaw = Math.atan2(tV.x, tV.z);
    this.applyFov(rdt, 64 + clamp(sp / 70, 0, 1) * 12 + (c.nitroOn ? 8 : 0) + (c.boostT > 0 ? 5 : 0));
  }
  private applyFov(rdt: number, want: number) { this.fov = lerp(this.fov, want, 1 - Math.exp(-rdt * 4)); if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); } }
  private cineCam(cn: Cine, rdt: number) {
    const cam = this.camera, c = this.cs, p = this.cp;
    let lx = p.x, ly = p.y + 0.8, lz = p.z;
    switch (cn.kind) {
      case "intro": {
        // a crane swoop over the start: wide and high, circling down to sit behind the car as the lights count down
        const k = clamp(cn.t / cn.dur, 0, 1), e = k * k * (3 - 2 * k);
        const a = cn.a + (1 - e) * 2.2, r = lerp(70, 8, e), hh = lerp(38, 2.8, e);
        tV.set(Math.sin(a) * r, hh, Math.cos(a) * r);
        tV2.copy(this.cf).multiplyScalar(-8).addScaledVector(this.cu, 2.8);
        tV.lerp(tV2, clamp((k - 0.62) / 0.38, 0, 1));
        this.camPos.copy(p).add(tV);
        tV3.copy(p).addScaledVector(this.cf, 6 * e); lx = tV3.x; ly = tV3.y + 1; lz = tV3.z;
        cam.up.copy(WUP).lerp(this.cu, e).normalize();
        break;
      }
      case "jump": case "loop": case "takedown": {
        // a fixed camera beside the action, tracking the car
        this.camPos.set(cn.x, cn.y, cn.z); cam.up.copy(WUP);
        break;
      }
      case "finish": {
        cn.a += rdt * 0.5;
        this.camPos.set(p.x + Math.sin(cn.a) * cn.r, p.y + 3.4 + Math.sin(cn.t * 0.6) * 0.6, p.z + Math.cos(cn.a) * cn.r); cam.up.copy(WUP);
        break;
      }
      case "boss": case "bossDown": {
        cn.a += rdt * 0.6;
        const b = this.act.bossPos(tV3);
        this.camPos.set(b.x + Math.sin(cn.a) * cn.r, b.y + 8, b.z + Math.cos(cn.a) * cn.r); lx = b.x; ly = b.y + 3; lz = b.z; cam.up.copy(WUP);
        break;
      }
      case "attract": {
        // the home screen: a rotating set of shots of the car
        if (cn.t > 5.5) { cn.t = 0; cn.shot = (cn.shot + 1) % 5; cn.a = this.R() * 6.28; cn.x = p.x; cn.y = p.y; cn.z = p.z; }
        const sp = Math.max(10, Math.abs(c.v));
        switch (cn.shot) {
          case 0: tV.copy(this.cf).multiplyScalar(-7).addScaledVector(this.cu, 2.2).addScaledVector(this.cl, Math.sin(cn.t * 0.4) * 3); this.camPos.copy(p).add(tV); cam.up.copy(this.cu); break;
          case 1: tV.copy(this.cl).multiplyScalar(9).addScaledVector(this.cu, 1.6).addScaledVector(this.cf, 3 - cn.t * 1.2); this.camPos.copy(p).add(tV); cam.up.copy(this.cu); break;
          case 2: tV.copy(this.cf).multiplyScalar(10 - cn.t * 0.6).addScaledVector(this.cu, 1.4).addScaledVector(this.cl, -2.5); this.camPos.copy(p).add(tV); cam.up.copy(this.cu); break;
          case 3: tV.set(Math.sin(cn.a + cn.t * 0.25) * 34, 24, Math.cos(cn.a + cn.t * 0.25) * 34); this.camPos.copy(p).add(tV); cam.up.copy(WUP); break;
          default: { if (cn.t < 0.05) { cn.x = p.x + c.vx * 2.2 + this.cl.x * 11; cn.y = p.y + 3; cn.z = p.z + c.vz * 2.2 + this.cl.z * 11; } this.camPos.set(cn.x, cn.y, cn.z); cam.up.copy(WUP); if (cn.t > 4.4 || Math.hypot(p.x - cn.x, p.z - cn.z) > sp * 2.6 + 30) cn.t = 99; break; }
        }
        break;
      }
    }
    const gy = this.world.groundAt(this.camPos.x, this.camPos.z) + 1.4; if (this.camPos.y < gy && cn.kind !== "attract") this.camPos.y = gy;
    cam.position.copy(this.camPos); this.camLook.set(lx, ly, lz); cam.lookAt(this.camLook);
    this.camUp.copy(cam.up);
    this.camYaw = Math.atan2(lx - this.camPos.x, lz - this.camPos.z);
  }

  // ---------------------------------------------------------------- the overlay: rival tags, target lock, pops
  private pj = { x: 0, y: 0, ok: false };
  private proj(x: number, y: number, z: number) {
    tV.set(x, y, z).project(this.camera); if (tV.z >= 1 || tV.z <= -1) return null;
    const P = this.pj; P.x = (tV.x * 0.5 + 0.5) * this.w; P.y = (-tV.y * 0.5 + 0.5) * this.h; P.ok = Math.abs(tV.x) < 1.1 && Math.abs(tV.y) < 1.1; return P;
  }
  drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, dpr = W / Math.max(1, this.w);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const font = (px: number) => `900 ${px}px system-ui, -apple-system, sans-serif`;
    const cine = !!this.cine && this.cine.kind !== "loop" && this.cine.kind !== "jump";
    if (!cine) {
      // rivals: their place and name
      for (const r of this.act.rivals) {
        if (!r.on || r.out) continue;
        const d = Math.hypot(r.x - this.cp.x, r.z - this.cp.z); if (d > 130 || d < 3) continue;
        const p = this.proj(r.x, r.y + 2.4, r.z); if (!p || !p.ok) continue;
        c.globalAlpha = clamp(1.4 - d / 110, 0.3, 1);
        c.font = font(11); c.textAlign = "center"; c.textBaseline = "middle";
        const lab = `${r.place}  ${r.name}`, tw = c.measureText(lab).width + 14;
        c.fillStyle = "rgba(8,10,24,.72)"; c.beginPath(); c.roundRect(p.x - tw / 2, p.y - 9, tw, 18, 9); c.fill();
        c.fillStyle = r.color; c.beginPath(); c.arc(p.x - tw / 2 + 9, p.y, 3.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#fff"; c.fillText(lab, p.x + 3, p.y + 0.5);
        if (r.hp < r.max) { c.fillStyle = "rgba(8,10,24,.7)"; c.fillRect(p.x - 16, p.y + 11, 32, 4); c.fillStyle = "#ff5a6a"; c.fillRect(p.x - 16, p.y + 11, (32 * r.hp) / r.max, 4); }
        c.globalAlpha = 1;
      }
      // the gun's lock-on
      const t = this.act.aim;
      if (t.on) {
        const p = this.proj(t.x, t.y, t.z);
        if (p && p.ok) {
          const s = 13 + Math.sin(this.real * 10) * 2;
          c.strokeStyle = this.gun.color; c.lineWidth = 2.4; c.beginPath();
          for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { c.moveTo(p.x + ax * s, p.y + ay * (s - 6)); c.lineTo(p.x + ax * s, p.y + ay * s); c.lineTo(p.x + ax * (s - 6), p.y + ay * s); }
          c.stroke();
        }
      }
    }
    c.textBaseline = "alphabetic";
    for (const p of this.pops) {
      if (!p.on) continue;
      p.t += 1 / 60; if (p.t > 1.3) { p.on = false; continue; }
      const q = this.proj(p.x, p.y + p.t * 2.4, p.z); if (!q) continue;
      c.globalAlpha = Math.min(1, (1.3 - p.t) * 3); c.font = font(p.big ? 19 : 13); c.textAlign = "center"; c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(p.text, q.x, q.y); c.fillStyle = p.color; c.fillText(p.text, q.x, q.y); c.globalAlpha = 1;
    }
  }
  emitHud() {
    const c = this.cs, tr = this.tr, k = this.heat.kind;
    const powers: Hud["powers"] = []; for (const id of POWERS) if (this.powers[id] > 0) powers.push({ id, left: this.powers[id], secs: POWER_SECS[id] });
    let next: Hud["medalNext"] = null;
    for (let m = 4; m >= 1; m--) if (this.time <= this.medalT[m]) { next = { medal: m as Medal, t: this.medalT[m] }; break; }
    const info = HEAT_INFO[k], boss = this.act.bossHud();
    this.opts.onHud({
      stage: this.stage, label: stageLabel(this.stage), cup: this.plan.cup, world: this.plan.theme.name, track: this.heat.name, mood: MOOD_NAME[this.mood], heat: this.heatI + 1, heats: this.plan.heats.length,
      kind: k, title: info.title, color: info.color, time: this.time, medalNext: next, best: this.opts.records[`${this.stage}-${this.heatI}`] ?? 0,
      pos: this.act.rank(), field: this.act.field(), cp: this.cpI, cps: tr.cps.length, speed: Math.round(Math.abs(c.v) * 3.6), nitro: c.nitro, nitroOn: c.nitroOn,
      coins: this.coins, lives: this.lives, maxLives: MAX_LIVES, hp: clamp(c.hp / c.max, 0, 1), powers,
      bomb: this.bombSel, bombN: this.bombN.get(this.bombSel) ?? 0, bombMax: this.bombCap, bombCharge: (this.bombT.get(this.bombSel) ?? 0) / this.act.bombRecharge(this.bombSel), bombKinds: this.bombKinds,
      gun: this.gun.name, boss, stunt: this.stunt, mode: this.mode, cine: !!this.cine && this.cine.kind !== "loop" && this.cine.kind !== "jump", combo: this.combo, remix: this.plan.remix,
      count: this.mode === "intro" ? this.countN : 0, air: c.air, danger: this.act.danger, progress: clamp((c.s - tr.startS) / (tr.finishS - tr.startS), 0, 1),
    });
  }

  // ---------------------------------------------------------------- the engine and the wind
  private engineSound() {
    const ac = audio.ensure(), out = audio.sfxOut;
    const on = (this.mode === "play" || this.mode === "intro" || this.mode === "finish") && !audio.isMuted && this.running;
    if (!on || !ac || !out) { this.engineOff(); return; }
    if (!this.engine) {
      try {
        const osc = ac.createOscillator(), osc2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
        osc.type = "sawtooth"; osc2.type = "square"; f.type = "lowpass"; f.frequency.value = 500; f.Q.value = 3; g.gain.value = 0;
        osc.connect(f); osc2.connect(f); f.connect(g); g.connect(out); osc.start(); osc2.start();
        const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const wind = ac.createBufferSource(); wind.buffer = nb; wind.loop = true; const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
        const wg = ac.createGain(); wg.gain.value = 0; wind.connect(bp); bp.connect(wg); wg.connect(out); wind.start();
        this.engine = { osc, osc2, g, f, wind, wg };
      } catch { return; }
    }
    const c = this.cs, sp = Math.abs(c.v), top = this.def.top, gear = Math.min(5, Math.floor((sp / top) * 6)), rpm = ((sp / top) * 6 - gear) * 0.7 + 0.3 + gear * 0.04;
    const hover = this.def.style === "hover", gas = this.gasIn(), t = ac.currentTime;
    const f0 = (hover ? 90 : 48) + rpm * 70 + gas * 10 + (c.nitroOn ? 30 : 0) + (c.air ? 25 : 0);
    this.engine.osc.frequency.setTargetAtTime(f0, t, 0.05); this.engine.osc2.frequency.setTargetAtTime(f0 * (hover ? 2.01 : 0.5), t, 0.05);
    this.engine.f.frequency.setTargetAtTime(380 + rpm * 900 + gas * 300, t, 0.06);
    this.engine.g.gain.setTargetAtTime(this.mode === "play" ? 0.028 + Math.min(1, sp / top) * 0.026 : 0.015, t, 0.1);
    this.engine.wg.gain.setTargetAtTime(Math.min(0.05, (sp / 70) * (sp / 70) * 0.045) * (this.cine ? 0.5 : 1), t, 0.2);
  }
  private engineOff() {
    if (!this.engine) return; const e = this.engine; this.engine = null;
    try { const ac = audio.ensure(); e.g.gain.setTargetAtTime(0, ac ? ac.currentTime : 0, 0.05); e.wg.gain.setTargetAtTime(0, ac ? ac.currentTime : 0, 0.05); window.setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); e.wind.stop(); e.g.disconnect(); e.wg.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ }
  }

  // ---------------------------------------------------------------- input from the page
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    const d = Math.min(2, window.devicePixelRatio || 1); this.overlay.width = Math.round(this.w * d); this.overlay.height = Math.round(this.h * d);
  }
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (this.mode === "attract") return;
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(k)) e.preventDefault();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down && !e.repeat) {
      if (k === "q" || k === "e" || k === "b") this.act.dropBomb();
      else if (k === "x" || k === "Tab") this.cycleBomb();
      else if (k === "r" && this.mode === "play") this.fall(false);
    }
  };
  setSteer(x: number) { this.steerIn = clamp(x, -1, 1); }
  respawnNow() { if (this.mode === "play") this.fall(false); }

  dispose() {
    this.stop(); this.gov.dispose(); this.music.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.world.clear(); this.act.dispose();
    for (const s of [this.smoke, this.fire, this.sparks, this.chips, this.streaks, this.glow]) s.dispose();
    for (const p of this.carPools.values()) p.dispose(); for (const p of this.gunPools.values()) p.dispose(); this.wheelPool.dispose();
    if (this.ghost) this.ghost.geometry.dispose();
    this.vmat.dispose(); this.ghostMat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") { const w = window as unknown as Record<string, unknown>; delete w.__ribbon; }
  }
}
export function ordinal(n: number) { const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"); return `${n}${s}`; }
