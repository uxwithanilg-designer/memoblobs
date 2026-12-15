// Featherbolt Wars: the game. A stage is a march along one valley of a land, fort after fort, the boss machine last.
// At each fort you pull the launcher back (drag anywhere: left and down to aim right and up), let go, and the bird flies
// in an arc into the fort; tap while it flies for its trick (dash, split, explode, freeze, drill, boomerang, egg drop,
// chain lightning, grow-and-slam). The forts are real physics: blocks topple, crack and break by material, Snatchers get
// knocked out by hits and falls, TNT goes off. Each fort has a mission (siege, crown topple, egg rescue, cannon duel,
// airship raid, gold vault, bridge breaker, boss) and is a checkpoint; clearing it flies the flock straight on to the
// next fort with a banner, no pages, and the last fort of a stage rolls on into the next stage the same way.
// Coins come from everything you break, hearts from heart balloons (a failed fort costs one), power crates give free
// power-ups, and the cinematic camera frames the aim, chases the bird, slows time for the final blow and swoops between
// forts. Phone first: drag and tap anywhere, portrait or landscape (the camera turns to an over-the-shoulder view in
// portrait).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { World, DYNAMIC, KINEMATIC, type Body } from "./physics";
import { BIRDS, FOES, MATS, MISSION, birdOf, gunOf, bombOf, flockBonus, heartsMax, birdsAt, POWERS, type BirdId, type BombId, type GunId, type PowerId, type UpgradeId, type Mat, type BirdDef, type BombDef, type Mission, type GunDef } from "./data";
import { stagePlan, type StagePlan } from "./stages";
import { buildFort, makeGround, spawnPieces, ROLE_ID, MAT_OF, type Blueprint, type Piece } from "./forts";
import { Scenery, SPAN } from "./scenery";
import { Fx, Rings, Debris, Bolts, WeatherFx } from "./fx";
import { makeMats, BirdRig, FoeRig, GunRig, BossRig, POUCH_Y, makeBlockSet, blockKindOf, BLOCK_KINDS, eggGeo, crownGeo, balloonGeo, gondolaGeo, coinBalloonGeo, bombGeo, shellGeo, seedGeo, coinGeo, ledgeGeo, type BlockSet, type BlockKind, type Mats } from "./models";
import { puffTex, glowTex, sparkTex, featherTex, leafTex, petalTex, flakeTex, ringTex } from "./kit";
import { sfx } from "./sound";

export type Mode = "attract" | "intro" | "aim" | "fly" | "settle" | "cleared" | "failed" | "travel" | "stageclear";
export interface Hud {
  mode: Mode; stage: number; label: string; name: string; land: string; fortI: number; forts: number; fortName: string; mission: Mission;
  queue: BirdId[]; loaded: BirdId | null; bomb: boolean; score: number; goalDone: number; goalTotal: number; goalText: string;
  bossHp: number; bossName: string; trick: string; canTrick: boolean; armed: PowerId[]; shield: boolean; magnet: boolean; double: boolean; aimShots: number; hearts: number;
  /** birds flung at this fort so far; peek: the whole-fort view is on */
  shots: number; peek: boolean;
}
export type GameEvent =
  | { type: "stage"; n: number; label: string; name: string; land: string; blurb: string; forts: number; remix: boolean; night: boolean }
  | { type: "fort"; i: number; n: number; name: string; mission: Mission; feature: string; boss: string }
  | { type: "fortClear"; i: number; n: number; bonus: number; coins: number }
  | { type: "fortFail"; hearts: number }
  | { type: "outOfHearts" }
  | { type: "stageClear"; n: number; label: string; coins: number; heart: boolean }
  | { type: "toast"; text: string; tone: "good" | "bad" | "info" }
  | { type: "power"; id: PowerId; free: boolean }
  | { type: "newBird"; id: BirdId }
  | { type: "boss"; name: string }
  | { type: "bossDown"; name: string }
  | { type: "finalBlow" };
export interface Totals { foes: number; forts: number; birds: number; eggs: number; bosses: number }
export interface GameOptions {
  stage: number; fort: number; coins: number; hearts: number; gun: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>; upgrades: Record<UpgradeId, number>;
  onEvent: (e: GameEvent) => void; onHud: (h: Hud) => void; onCheckpoint: (stage: number, fort: number) => void; onCoins: (n: number) => void; onHearts: (n: number) => void;
  onBombs: (b: Record<BombId, number>) => void; onPowers: (p: Record<PowerId, number>) => void; onTotals?: (t: Totals) => void;
}

const DT = 1 / 120, MAX_PULL = 2.6, VMAX = 24;
const BIRD_GROUP = 7, BIRD_ROLE = 40, BIRD_DRAG = 0.04; // a bird's air drag per second (the autopilot aims with it)
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = new THREE.Vector3(), tE = new THREE.Euler(), tC = new THREE.Color();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const C = (h: string) => new THREE.Color(h);
const COL = { white: C("#FFFFFF"), dust: C("#E8D8B8"), smoke: C("#9A9098"), dark: C("#4A4048"), fire: C("#FF8A3A"), gold: C("#FFD23A"), ice: C("#BFF0FF"), zap: C("#C8B8FF"), heart: C("#FF5A7A"), green: C("#7AFF9A"), red: C("#FF4A3A"), splash: C("#BFF6FF"), feather: C("#FFFFFF"), warn: C("#FFB03A") };
const MAT_COL: Record<Mat, string> = { wood: "#B87A42", glass: "#BFE8FF", ice: "#D8F4FF", stone: "#8A8A90", metal: "#9AA2AE", tnt: "#C8281A", gold: "#FFD23A" };
const MAT_SFX: Record<Mat, ["wood_hit" | "stone_hit" | "metal_hit" | "thud", "wood_break" | "glass_break" | "ice_break" | "stone_break" | "metal_break" | "boom"]> = {
  wood: ["wood_hit", "wood_break"], glass: ["thud", "glass_break"], ice: ["thud", "ice_break"], stone: ["stone_hit", "stone_break"], metal: ["metal_hit", "metal_break"], tnt: ["wood_hit", "boom"], gold: ["metal_hit", "metal_break"],
};
const DEBRIS_KIND: Record<Mat, number> = { wood: 0, glass: 1, ice: 1, stone: 2, metal: 3, tnt: 0, gold: 2 };
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

type PKind = "block" | "foe" | "egg" | "crown" | "balloon" | "gondola" | "coinb" | "heartb" | "boss" | "weak" | "ledge";
interface PS {
  p: Piece; b: Body | null; alive: boolean; kind: PKind; set: BlockKind | null; slot: number; obj: THREE.Object3D | null; foe: FoeRig | null;
  hurt: number; laugh: number; ph: number; frozen: number; burn: number; seed: number; flash: number; tilt: number; x0: number; y0: number; look: number;
  /** an airship crewman rides his deck (the airship's tag) until he is hit or the balloon goes; rdx: where on the deck */
  ride: number; rdx: number;
  /** a cage bar knocked away from its egg (counted once) */
  loose: boolean;
}
interface Fort {
  i: number; ox: number; world: World; bp: Blueprint; ps: PS[]; objs: THREE.Object3D[]; slots: { k: BlockKind; i: number }[];
  pieceOf: Int16Array; foes: number; gunners: number; balloons: number; gold: number; cagesFreed: number; crownDown: boolean;
  boss: BossRig | null; bossHp: number; bossMax: number; bossT: number; bossHurt: number; bossCD: number; arena: number; hull: PS | null; weak: PS | null; gunT: number; t0: number; riders: number;
}
type FKind = "bird" | "bomb" | "pellet" | "egg" | "mini" | "spark";
interface Flyer {
  on: boolean; kind: FKind; b: Body | null; bird: BirdDef | null; bomb: BombDef | null; rig: BirdRig | null; mesh: THREE.Mesh | null;
  t: number; used: boolean; hits: number; firstHitT: number; still: number; giant: boolean; fire: boolean; pierce: number; drill: number; fuse: number; trailT: number; dmg: number; boostT: number; lastVx: number; lastVy: number; done: boolean; volleyT: number; volley: number; spin: number;
}
interface Shell { on: boolean; mesh: THREE.Mesh; x0: number; y0: number; x1: number; y1: number; t: number; dur: number; kind: "shell" | "rock" | "beam" | "bomb" }
interface Coin { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; v: number; heart: boolean }
interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
interface Queue { id: BirdId; rig: BirdRig; x: number; hop: number; ph: number }

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  private quality: Quality; private pr: number; private gov: FrameGovernor; readonly phone: boolean; readonly lite: boolean;
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private amb: THREE.AmbientLight;
  private w = 1; private h = 1; private dpr = 1; private raf = 0; private last = 0; private running = false;
  private envTex: THREE.Texture | null = null;
  // world
  scenery: Scenery; mats: Mats; private sets = new Map<BlockKind, BlockSet>(); private free = new Map<BlockKind, number[]>(); private top = new Map<BlockKind, number>();
  private fx: Fx; private glow: Fx; private spark: Fx; private feath: Fx; private rings: Rings; private debris: Debris; private bolts: Bolts; private weather: WeatherFx;
  private gunRig: GunRig | null = null; private gunDef: GunDef;
  private dots: THREE.InstancedMesh; private coinMesh: THREE.InstancedMesh; private heartMesh: THREE.InstancedMesh;
  private worlds: [World, World]; private wi = 0;
  fort: Fort | null = null; private old: Fort | null = null;
  plan!: StagePlan;
  // state
  mode: Mode = "attract"; stage = 1; fortI = 0; time = 0; modeT = 0; private acc = 0; private scale = 1; private slowT = 0; private slowK = 1;
  coins = 0; hearts = 3; score = 0; stageCoins = 0; private queue: Queue[] = []; private loaded: { id: BirdId; rig: BirdRig } | null = null; private loadT = 0; private bombLoaded = false; private bombMesh: THREE.Mesh | null = null;
  private flyers: Flyer[] = []; private shells: Shell[] = []; private coinsFly: Coin[] = []; private pops: Pop[] = [];
  private birdPool = new Map<BirdId, BirdRig[]>(); private bombPool = new Map<BombId, THREE.Mesh[]>(); private seedPool: THREE.Mesh[] = [];
  armed = new Set<PowerId>(); shield = false; magnet = false; double = false; aimShots = 0;
  private settleT = 0; private calmT = 0; private lastKill = { x: 0, y: 0 }; private finalBlow = false; private cleared = false; private flightKills = 0; private shotsThisFort = 0;
  private tot: Totals = { foes: 0, forts: 0, birds: 0, eggs: 0, bosses: 0 };
  private shakeK = 0; private hudT = 0; private seen = new Set<BirdId>();
  // input
  private drag: { on: boolean; sx: number; sy: number; x: number; y: number; id: number } = { on: false, sx: 0, sy: 0, x: 0, y: 0, id: -1 };
  pullX = 0; pullY = 0; peek = false;
  /** tests and clips: the autopilot plays */ bot = false; private botT = 0; private botTrickAt = -1; private botTried: Body[] = []; private botFort: Fort | null = null;
  // camera
  private camLook = new THREE.Vector3(0, 3, 0); private camPos = new THREE.Vector3(-10, 8, 30); private tLook = new THREE.Vector3(); private tPos = new THREE.Vector3();
  private fitPts: THREE.Vector3[] = []; private fitN = 0; private camYaw = -0.25; private camPitch = 0.14;
  private travel = { from: 0, to: 0, t: 0, dur: 3.2 };
  noOverlay = false;
  /** the home screen: hold the stage / fort banners and their sounds until play() */
  private quiet = false; private held: GameEvent[] = []; private font = "system-ui, sans-serif";
  /** key art and clip captures: hold the camera here */ camHold: { x: number; y: number; z: number; lx: number; ly: number; lz: number } | null = null;
  speed = 1;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.lite = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "fb-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "fb-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.3, 3200);
    if (!this.lite) { const pm = new THREE.PMREMGenerator(this.renderer); this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); this.scene.environment = this.envTex; }
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x446644, 1.1); this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.18); this.scene.add(this.amb);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2); this.scene.add(this.sun); this.scene.add(this.sun.target);
    if (this.renderer.shadowMap.enabled) {
      this.sun.castShadow = true; const s = this.sun.shadow, n = this.quality === "high" ? 2048 : 1024; s.mapSize.set(n, n);
      s.camera.near = 1; s.camera.far = 140; s.camera.left = -34; s.camera.right = 34; s.camera.top = 24; s.camera.bottom = -14; s.bias = -0.0005; s.normalBias = 0.04;
    }
    this.mats = makeMats(this.lite);
    this.scenery = new Scenery(this.scene, this.lite);
    for (const k of BLOCK_KINDS) { const s = makeBlockSet(k, k === "gold" || k === "tnt" || k === "crate" || k === "cage" ? 48 : 220, this.lite); this.sets.set(k, s); this.free.set(k, []); this.top.set(k, 0); this.scene.add(s.mesh); }
    this.fx = new Fx(this.scene, puffTex(), this.lite ? 500 : 900, false);
    this.glow = new Fx(this.scene, glowTex(), this.lite ? 500 : 1000, true);
    this.spark = new Fx(this.scene, sparkTex(), this.lite ? 200 : 400, true);
    this.feath = new Fx(this.scene, featherTex(), this.lite ? 120 : 240, false);
    this.rings = new Rings(this.scene, ringTex(), 32);
    this.debris = new Debris(this.scene, this.lite ? 70 : 140, this.lite);
    this.bolts = new Bolts(this.scene, 24);
    this.weather = new WeatherFx(this.scene, { puff: puffTex(), glow: glowTex(), spark: sparkTex(), leaf: leafTex(), petal: petalTex(), flake: flakeTex() }, this.lite ? 140 : 280);
    // the aiming dots, flying coins and hearts
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), 60);
    this.dots.frustumCulled = false; this.dots.renderOrder = 9; this.dots.count = 60; for (let i = 0; i < 60; i++) { this.dots.setMatrixAt(i, HIDE); this.dots.setColorAt(i, COL.white); } this.scene.add(this.dots);
    this.coinMesh = new THREE.InstancedMesh(coinGeo(), this.mats.metal, 90); this.coinMesh.frustumCulled = false; this.coinMesh.count = 90; for (let i = 0; i < 90; i++) this.coinMesh.setMatrixAt(i, HIDE); this.scene.add(this.coinMesh);
    this.heartMesh = new THREE.InstancedMesh(coinBalloonGeo(true), this.mats.gloss, 8); this.heartMesh.frustumCulled = false; this.heartMesh.count = 8; for (let i = 0; i < 8; i++) this.heartMesh.setMatrixAt(i, HIDE); this.scene.add(this.heartMesh);
    for (let i = 0; i < 90; i++) this.coinsFly.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, v: 0, heart: false });
    for (let i = 0; i < 48; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    for (let i = 0; i < 28; i++) this.flyers.push(this.blankFlyer());
    const sg = shellGeo();
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(sg, this.mats.toon); m.visible = false; this.scene.add(m); this.shells.push({ on: false, mesh: m, x0: 0, y0: 0, x1: 0, y1: 0, t: 0, dur: 1, kind: "shell" }); }
    const sd = seedGeo(); for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(sd, this.mats.toon); m.visible = false; this.scene.add(m); this.seedPool.push(m); }
    for (let i = 0; i < 64; i++) this.fitPts.push(new THREE.Vector3());
    this.worlds = [new World(), new World()];
    this.coins = opts.coins; this.hearts = Math.min(opts.hearts, heartsMax(this.up("hearts"))); this.gunDef = gunOf(opts.gun);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey);
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onDown); window.addEventListener("pointermove", this.onMove); window.addEventListener("pointerup", this.onUp); window.addEventListener("pointercancel", this.onUp);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    const lf = getComputedStyle(host).getPropertyValue("--font-lilita").trim(); if (lf) this.font = lf + ", system-ui, sans-serif";
    if (process.env.NODE_ENV !== "production") (window as unknown as { __bolt: Game }).__bolt = this;
  }
  private blankFlyer(): Flyer { return { on: false, kind: "bird", b: null, bird: null, bomb: null, rig: null, mesh: null, t: 0, used: false, hits: 0, firstHitT: -1, still: 0, giant: false, fire: false, pierce: 0, drill: 0, fuse: -1, trailT: 0, dmg: 1, boostT: -1, lastVx: 0, lastVy: 0, done: false, volleyT: -1, volley: 0, spin: 0 }; }
  private up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  private emit(e: GameEvent) {
    if (this.quiet && (e.type === "stage" || e.type === "fort" || e.type === "boss" || e.type === "newBird")) { if (e.type === "stage") this.held = []; this.held.push(e); return; }
    this.opts.onEvent(e);
  }
  get heartCap() { return heartsMax(this.up("hearts")); }
  setLoadout(o: { gun: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>; upgrades: Record<UpgradeId, number> }) {
    const gunChanged = o.gun !== this.opts.gun;
    this.opts.gun = o.gun; this.opts.bomb = o.bomb; this.opts.bombs = o.bombs; this.opts.powers = o.powers; this.opts.upgrades = o.upgrades;
    this.gunDef = gunOf(o.gun);
    if (gunChanged && this.fort) this.placeGun();
  }
  setCoins(n: number) { this.coins = n; }
  setHearts(n: number) { this.hearts = n; }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.drag.on = false; }
  private tick = (now: number) => {
    if (!this.running) return; this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    for (let k = 0; k < this.speed; k++) this.frame(dt);
    this.renderer.render(this.scene, this.camera);
  };
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    const a = this.w / this.h; this.camera.aspect = a; this.camera.fov = a < 1 ? 46 + clamp((1 - a) / 0.55, 0, 1) * 8 : 33; this.camera.updateProjectionMatrix(); // a longer lens: the far fort keeps its size
    this.dpr = Math.min(1.75, pixelRatioFor(this.quality) * 1.1);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
  }
  get portrait() { return this.h > this.w * 1.05; }

  // ---------------------------------------------------------------- input
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
    if (e.code === "Space") { this.trick(); e.preventDefault(); }
    if (e.code === "KeyB") this.toggleBomb();
    if (e.code === "KeyV") this.peek = !this.peek;
  };
  private onDown = (e: PointerEvent) => {
    if (this.bot) return;
    if (this.mode === "fly") { this.trick(); return; }
    if (this.mode === "intro") { this.modeT = 99; return; }
    if (this.mode !== "aim" || this.loadT < 1) return;
    this.drag = { on: true, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, id: e.pointerId };
    this.peek = false;
    sfx("stretch", { gain: 0.6 });
  };
  private onMove = (e: PointerEvent) => {
    if (!this.drag.on || e.pointerId !== this.drag.id) return;
    this.drag.x = e.clientX; this.drag.y = e.clientY; this.dragToPull();
  };
  private onUp = (e: PointerEvent) => {
    if (!this.drag.on || e.pointerId !== this.drag.id) return;
    this.drag.on = false; this.dragToPull();
    if (Math.hypot(this.pullX, this.pullY) > 0.45) this.release(); else { this.pullX = 0; this.pullY = 0; }
  };
  /** screen drag → pull (in metres): drag left and down to aim right and up */
  private dragToPull() {
    const s = Math.min(this.w, this.h) * 0.3, dx = (this.drag.x - this.drag.sx) / s, dy = -(this.drag.y - this.drag.sy) / s;
    let px = dx * MAX_PULL, py = dy * MAX_PULL; const l = Math.hypot(px, py);
    if (l > MAX_PULL) { px *= MAX_PULL / l; py *= MAX_PULL / l; }
    // never pull forward past the fork
    if (px > 0.4) px = 0.4;
    this.pullX = px; this.pullY = py;
  }
  get pullPower() { return Math.hypot(this.pullX, this.pullY) / MAX_PULL; }

  // ---------------------------------------------------------------- stages and forts
  /** start (or resume) a stage at a fort */
  loadStage(n: number, fortI = 0, intro = true) {
    this.stage = Math.max(1, n); this.plan = stagePlan(this.stage);
    const p = this.plan;
    this.scenery.setLand(p.land, p.night, p.seed);
    this.applyLook();
    this.weather.set(p.land.weather, 0, 6);
    this.score = 0; this.stageCoins = 0;
    this.clearFort(this.old); this.old = null; this.clearFort(this.fort); this.fort = null;
    this.emit({ type: "stage", n: this.stage, label: p.label, name: p.name, land: p.land.name, blurb: p.land.blurb, forts: p.forts.length, remix: p.remix > 0, night: p.night });
    const nb = BIRDS.find((b) => b.unlock === this.stage); if (nb && !this.seen.has(nb.id) && fortI === 0) { this.seen.add(nb.id); this.emit({ type: "newBird", id: nb.id }); if (!this.quiet) sfx("new_bird", { delay: 0.6 }); }
    this.startFort(clamp(fortI, 0, p.forts.length - 1), intro);
  }
  private applyLook() {
    const L = this.scenery.look;
    this.hemi.color.copy(L.hemiSky); this.hemi.groundColor.copy(L.hemiGround); this.hemi.intensity = L.hemiI;
    this.sun.color.copy(L.light); this.sun.intensity = L.sunI; this.amb.intensity = L.night > 0.5 ? 0.3 : 0.15; this.amb.color.copy(L.hemiSky);
    this.renderer.toneMappingExposure = L.exp;
  }
  private makeFort(i: number): Fort {
    const fp = this.plan.forts[i], ox = i * SPAN;
    const bp = buildFort(fp, this.plan.landI, this.stage, flockBonus(this.up("flock")), this.up("luck"));
    this.wi = 1 - this.wi; const world = this.worlds[this.wi]; world.clear();
    world.onImpact = this.onImpact;
    makeGround(world, bp);
    const bodies = spawnPieces(world, bp, fp.d);
    const f: Fort = { i, ox, world, bp, ps: [], objs: [], slots: [], pieceOf: new Int16Array(700).fill(-1), foes: 0, gunners: 0, balloons: 0, gold: 0, cagesFreed: 0, crownDown: false, boss: null, bossHp: 0, bossMax: 0, bossT: 0, bossHurt: 0, bossCD: 6, arena: 33.5, hull: null, weak: null, gunT: 5, t0: -1, riders: 0 };
    const L = this.plan.land;
    bp.pieces.forEach((p, k) => {
      const b = bodies[k]; f.pieceOf[b.id] = k;
      const kind: PKind = p.role === "foe" ? "foe" : p.role === "egg" ? "egg" : p.role === "crown" ? "crown" : p.role === "balloon" ? "balloon" : p.role === "gondola" ? "gondola" : p.role === "coinballoon" ? "coinb" : p.role === "heartballoon" ? "heartb" : p.role === "boss" ? "boss" : p.role === "weak" ? "weak" : p.role === "ledge" ? "ledge" : "block";
      const ps: PS = { p, b, alive: true, kind, set: null, slot: -1, obj: null, foe: null, hurt: 0, laugh: 0, ph: Math.random() * 6.28, frozen: 0, burn: 0, seed: Math.random(), flash: 0, tilt: 0, x0: p.x, y0: p.y, look: 0, ride: -1, rdx: 0, loose: false };
      if (kind === "block") { const bk = blockKindOf(p.mat, p.role); ps.set = bk; ps.slot = this.alloc(bk); f.slots.push({ k: bk, i: ps.slot }); if (p.mat === "gold") f.gold++; }
      else if (kind === "foe") { const rig = new FoeRig(FOES[p.foe!], this.mats); ps.foe = rig; ps.obj = rig.root; f.foes++; if (p.foe === "gunner") f.gunners++; }
      else if (kind === "egg") { const m = new THREE.Mesh(eggGeo(), this.mats.gloss); m.scale.setScalar(p.r * 1.05); ps.obj = m; }
      else if (kind === "crown") { const m = new THREE.Mesh(crownGeo(), this.mats.metal); m.scale.setScalar(0.62); ps.obj = m; }
      else if (kind === "balloon") { const m = new THREE.Mesh(balloonGeo(["#E83A4A", "#3AA8FF", "#FFC83A", "#7A5AE8"][p.tag % 4], "#FFFFFF"), this.mats.toon); m.scale.setScalar(p.r); ps.obj = m; f.balloons++; }
      else if (kind === "gondola") { const g = gondolaGeo(p.mat === "metal"); const grp = new THREE.Group(); const hull = new THREE.Mesh(g.hull, this.mats.toon); hull.scale.x = p.hw; hull.castShadow = true; grp.add(hull); const ropes = new THREE.Mesh(g.ropes, this.mats.toon); ropes.scale.x = p.hw; ropes.name = "ropes"; grp.add(ropes); const pr = new THREE.Mesh(g.prop, this.mats.toon); pr.position.set(-p.hw - 0.55, 0.05, 0); pr.name = "prop"; grp.add(pr); ps.obj = grp; }
      else if (kind === "coinb" || kind === "heartb") { const m = new THREE.Mesh(coinBalloonGeo(kind === "heartb"), this.mats.gloss); m.scale.setScalar(kind === "heartb" ? 1.1 : 1); ps.obj = m; }
      else if (kind === "ledge") { const m = new THREE.Mesh(ledgeGeo(p.hw, p.hh, p.depth, L.rock, L.grass, k, L.soil), this.mats.toon); m.receiveShadow = true; m.castShadow = true; ps.obj = m; }
      else if (kind === "boss") { f.hull = ps; }
      else if (kind === "weak") { f.weak = ps; }
      if (ps.obj) { this.scene.add(ps.obj); f.objs.push(ps.obj); }
      f.ps.push(ps);
    });
    if (bp.boss && f.hull) {
      const rig = new BossRig(bp.boss, this.mats, FOES.chief); f.boss = rig; this.scene.add(rig.root); f.objs.push(rig.root);
      // the first bosses are a gentle first meeting; they toughen up along the journey
      f.bossMax = f.bossHp = Math.round(bp.boss.hp * (0.4 + fp.d * 0.9) * (this.stage <= 2 ? 0.8 : 1)); f.arena = f.hull.p.x;
    }
    // airship crews: who stands on which deck
    for (const a of bp.airships) for (const q of f.ps) if (q.kind === "foe" && q.b && Math.abs(q.b.x - a.x) < a.w + 0.1 && Math.abs(q.b.y - q.b.r - (a.y + 0.18)) < 0.25) { q.ride = a.tag; q.rdx = q.b.x - a.x; }
    return f;
  }
  private alloc(k: BlockKind): number {
    const fr = this.free.get(k)!; if (fr.length) return fr.pop()!;
    const s = this.sets.get(k)!, t = this.top.get(k)!;
    if (t >= s.cap) return -1;
    this.top.set(k, t + 1); s.mesh.count = t + 1; return t;
  }
  private freeSlot(k: BlockKind, i: number) {
    if (i < 0) return; const s = this.sets.get(k)!; s.mesh.setMatrixAt(i, HIDE); s.mesh.instanceMatrix.needsUpdate = true; this.free.get(k)!.push(i);
  }
  private clearFort(f: Fort | null) {
    if (!f) return;
    for (const o of f.objs) { this.scene.remove(o); o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { const m = c as THREE.Mesh; if (!(m.geometry as THREE.BufferGeometry & { shared?: boolean }).shared && (f.ps.some((p) => p.obj === m) || m.parent?.type === "Group")) { /* model geometries are cached or tiny */ } } }); }
    for (const p of f.ps) if (p.obj && (p.kind === "egg" || p.kind === "crown" || p.kind === "balloon" || p.kind === "coinb" || p.kind === "heartb" || p.kind === "ledge")) (p.obj as THREE.Mesh).geometry?.dispose();
    for (const s of f.slots) this.freeSlot(s.k, s.i);
    f.boss?.dispose();
    f.world.clear();
  }
  /** set up fort i of the stage (intro: the camera shows it off first) */
  private startFort(i: number, intro: boolean) {
    this.fortI = i;
    // birds still flying belong to the fort we're leaving: take them out of its world first
    this.resetFlyers();
    const f = this.makeFort(i); this.fort = f;
    const sc = this.scenery; sc.ensure(i - 1, i > 0 ? this.gorgeOf(i - 1) : null); sc.ensure(i, f.bp.gorge); if (i + 1 < this.plan.forts.length) sc.ensure(i + 1, this.gorgeOf(i + 1)); sc.keep(i - 1, i + 1);
    this.placeGun();
    // the flock lines up behind the launcher
    for (const q of this.queue) this.putRig(q.rig, q.id); this.queue = [];
    if (this.loaded) { this.putRig(this.loaded.rig, this.loaded.id); this.loaded = null; }
    f.bp.flock.forEach((id, k) => { const rig = this.getRig(id); this.queue.push({ id, rig, x: -1.6 - k * 1.05, hop: 0, ph: Math.random() * 6 }); });
    this.armed.clear(); this.shield = false; this.magnet = false; this.double = false; this.bombLoaded = false; this.hideBomb();
    this.cleared = false; this.finalBlow = false; this.shotsThisFort = 0; this.settleT = 0;
    for (const s of this.shells) { s.on = false; s.mesh.visible = false; }
    const fp = this.plan.forts[i];
    this.emit({ type: "fort", i, n: this.plan.forts.length, name: fp.name, mission: fp.mission, feature: f.bp.feature, boss: f.bp.boss?.name ?? "" });
    this.opts.onCheckpoint(this.stage, i);
    if (f.boss) { this.emit({ type: "boss", name: f.bp.boss!.name }); if (!this.quiet) sfx("boss", { delay: 0.8 }); }
    else if (!this.quiet) sfx("fort_start", { delay: 0.2 });
    this.mode = intro ? "intro" : "aim"; this.modeT = 0;
    this.nextBird();
    this.syncAll();
    if (!intro) this.snapCamera();
  }
  private gorgeOf(i: number) { const fp = this.plan.forts[i]; if (fp.mission !== "bridge") return null; return buildFort(fp, this.plan.landI, this.stage).gorge; }
  private placeGun() {
    if (this.gunRig) { this.scene.remove(this.gunRig.root); }
    this.gunRig = new GunRig(this.gunDef, this.mats); this.scene.add(this.gunRig.root);
    this.gunRig.root.position.set(this.fort ? this.fort.ox : 0, 0, 0);
  }
  private getRig(id: BirdId): BirdRig { const p = this.birdPool.get(id); const r = p && p.length ? p.pop()! : new BirdRig(birdOf(id), this.mats); r.root.visible = true; if (!r.root.parent) this.scene.add(r.root); return r; }
  private putRig(r: BirdRig, id: BirdId) { r.root.visible = false; let p = this.birdPool.get(id); if (!p) { p = []; this.birdPool.set(id, p); } p.push(r); }
  private resetFlyers() {
    for (const fl of this.flyers) this.endFlyer(fl, false);
    for (const c of this.coinsFly) c.on = false;
  }
  /** the next bird hops into the launcher */
  private nextBird() {
    if (this.loaded || !this.queue.length) return;
    const q = this.queue.shift()!; this.loaded = { id: q.id, rig: q.rig }; this.loadT = 0;
    this.queue.forEach((qq, k) => (qq.x = -1.6 - k * 1.05));
  }
  /** swap the loaded bird for a bomb (or back) */
  toggleBomb() {
    if (this.mode !== "aim") return;
    if (this.bombLoaded) { this.bombLoaded = false; this.hideBomb(); sfx("tap"); return; }
    const id = this.opts.bomb, have = this.opts.bombs[id] ?? 0;
    if (have <= 0) { this.emit({ type: "toast", text: "No bombs of that kind: get more in the shop", tone: "bad" }); sfx("tap", { rate: 0.7 }); return; }
    this.bombLoaded = true; sfx("fuse");
    const m = this.getBombMesh(id); this.bombMesh = m; m.visible = true;
  }
  private getBombMesh(id: BombId) { const p = this.bombPool.get(id); if (p && p.length) return p.pop()!; const d = bombOf(id); const m = new THREE.Mesh(bombGeo(d), this.mats.gloss); m.scale.setScalar(d.r); m.castShadow = true; this.scene.add(m); m.userData.bomb = id; return m; }
  private putBombMesh(m: THREE.Mesh) { m.visible = false; const id = m.userData.bomb as BombId; let p = this.bombPool.get(id); if (!p) { p = []; this.bombPool.set(id, p); } p.push(m); }
  private hideBomb() { if (this.bombMesh) { this.putBombMesh(this.bombMesh); this.bombMesh = null; } }
  /** arm a power-up for the next shot (or this fort) */
  usePower(id: PowerId): boolean {
    if (this.mode !== "aim" && this.mode !== "intro") return false;
    if ((this.opts.powers[id] ?? 0) <= 0) return false;
    if (id === "shield") { if (this.shield) return false; this.shield = true; }
    else if (id === "magnet") { if (this.magnet) return false; this.magnet = true; this.popCoinBalloons(); }
    else if (id === "double") { if (this.double) return false; this.double = true; }
    else if (id === "aim") this.aimShots += 3;
    else { if (this.armed.has(id)) return false; this.armed.add(id); }
    this.opts.powers = { ...this.opts.powers, [id]: this.opts.powers[id] - 1 }; this.opts.onPowers(this.opts.powers);
    sfx("power"); const P = POWERS.find((p) => p.id === id)!; tC.set(P.col);
    this.spark.burst(this.fort!.ox, POUCH_Y + 0.6, 0.4, 16, 5, 0.7, 0.6, tC); this.rings.add(this.fort!.ox, POUCH_Y, 0.5, 0.3, 2.4, 0.5, tC);
    this.emit({ type: "power", id, free: false });
    return true;
  }
  private popCoinBalloons() { const f = this.fort; if (!f) return; for (const p of f.ps) if (p.alive && p.kind === "coinb") this.popBalloon(p); }

  // ---------------------------------------------------------------- firing
  /** let go of the launcher with the current pull */
  release() {
    const f = this.fort; if (!f || this.mode !== "aim" || (!this.loaded && !this.bombLoaded)) return;
    const len = Math.hypot(this.pullX, this.pullY); if (len < 0.3) return;
    const pw = this.gunDef.power * (1 + this.up("pull") * 0.03);
    const speed = VMAX * pw * (len / MAX_PULL), dx = -this.pullX / len, dy = -this.pullY / len;
    const x = this.pullX * 0.9, y = POUCH_Y + this.pullY * 0.9;
    const dmg = this.gunDef.dmg * (1 + this.up("might") * 0.08);
    const flat = this.gunDef.extra === "flat" ? 0.82 : 1;
    if (this.bombLoaded) {
      const id = this.opts.bomb, d = bombOf(id);
      this.opts.bombs = { ...this.opts.bombs, [id]: Math.max(0, (this.opts.bombs[id] ?? 0) - 1) }; this.opts.onBombs(this.opts.bombs);
      const fl = this.spawnFlyer("bomb", x, y, dx * speed, dy * speed, d.r, 2.4, flat);
      if (fl) { fl.bomb = d; fl.mesh = this.bombMesh; this.bombMesh = null; fl.dmg = dmg; fl.fuse = -1; }
      this.bombLoaded = false;
    } else if (this.loaded) {
      const L = this.loaded; this.loaded = null;
      const def = birdOf(L.id), giant = this.armed.has("giant"), fire = this.armed.has("fire") || this.gunDef.extra === "fire";
      const r = def.r * (giant ? 1.7 : 1);
      const fl = this.spawnFlyer("bird", x, y, dx * speed, dy * speed, r, def.density * (giant ? 1.4 : 1), flat);
      if (fl) {
        fl.bird = def; fl.rig = L.rig; fl.giant = giant; fl.fire = fire; fl.dmg = dmg * (giant ? 1.35 : 1) * (fire ? 1.15 : 1); fl.pierce = this.gunDef.extra === "pierce" ? 1 : 0;
        if (this.gunDef.extra === "boost") fl.boostT = 0.32;
        if (this.gunDef.extra === "volley") { fl.volleyT = 0.18; fl.volley = 4; }
        if (this.armed.has("triple")) { for (const a of [0.09, -0.09]) { const c = Math.cos(a), s = Math.sin(a); const tw = this.spawnFlyer("bird", x, y, (dx * c - dy * s) * speed, (dx * s + dy * c) * speed, r, def.density, flat); if (tw) { tw.bird = def; tw.rig = this.getRig(def.id); tw.used = true; tw.dmg = fl.dmg; tw.fire = fire; } } }
        if (this.gunDef.extra === "pellets2") for (const a of [0.07, -0.07]) { const c = Math.cos(a), s = Math.sin(a); const pl = this.spawnFlyer("pellet", x, y, (dx * c - dy * s) * speed * 1.04, (dx * s + dy * c) * speed * 1.04, 0.16, 3, flat); if (pl) { pl.dmg = dmg * 0.7; pl.mesh = this.seed(); } }
      }
      this.tot.birds++;
      sfx(Math.random() < 0.5 ? "cry" : "cry2", { rate: 1.25 - def.r * 0.6 + Math.random() * 0.1, pan: -0.5 });
    }
    if (this.armed.has("slowmo")) { this.slowK = 0.45; this.slowT = 3.2; }
    this.armed.delete("giant"); this.armed.delete("fire"); this.armed.delete("triple"); this.armed.delete("slowmo");
    if (this.aimShots > 0) this.aimShots--;
    this.shotsThisFort++; this.flightKills = 0;
    sfx("launch", { pan: -0.6, rate: 0.9 + this.pullPower * 0.25 }); sfx("whoosh", { delay: 0.05, pan: -0.3 });
    if (this.gunDef.extra === "blast") { this.fx.burst(f.ox + 0.4, POUCH_Y, 0, 14, 4, 0.8, 1.2, COL.smoke, { grow: 1.5, drag: 2 }); sfx("cannon", { gain: 0.6 }); }
    this.gunFire = 1;
    this.pullX = 0; this.pullY = 0;
    this.mode = "fly"; this.modeT = 0; this.botTrickAt = -1;
    this.emit({ type: "toast", text: "", tone: "info" });
  }
  private gunFire = 0;
  private seed(): THREE.Mesh | null { for (const m of this.seedPool) if (!m.visible) { m.visible = true; return m; } return null; }
  private spawnFlyer(kind: FKind, x: number, y: number, vx: number, vy: number, r: number, dens: number, grav = 1): Flyer | null {
    const f = this.fort!; const fl = this.flyers.find((q) => !q.on); if (!fl) return null;
    Object.assign(fl, this.blankFlyer());
    const b = f.world.add(); f.world.circle(b, r, dens); f.world.place(b, x, y); b.vx = vx; b.vy = vy; b.w = -vx * 0.2;
    b.fric = 0.55; b.rest = kind === "pellet" ? 0.3 : 0.22; b.adamp = 0.9; b.ldamp = BIRD_DRAG; b.group = BIRD_GROUP; b.role = BIRD_ROLE; b.mat = 50; b.hp = b.maxHp = 1e9; b.grav = grav;
    fl.on = true; fl.kind = kind; fl.b = b; fl.lastVx = vx; fl.lastVy = vy;
    return fl;
  }
  private endFlyer(fl: Flyer, poof: boolean) {
    if (!fl.on) return;
    const f = this.fort;
    if (fl.b && f) { if (poof) this.poofBird(fl); f.world.remove(fl.b); }
    if (fl.rig && fl.bird) this.putRig(fl.rig, fl.bird.id);
    if (fl.mesh) { if (fl.kind === "bomb" || fl.kind === "mini") this.putBombMesh(fl.mesh); else fl.mesh.visible = false; }
    fl.on = false; fl.b = null; fl.rig = null; fl.mesh = null;
  }
  private poofBird(fl: Flyer) {
    const f = this.fort!, b = fl.b!; const x = b.x + f.ox, y = b.y;
    if (fl.kind === "bird" && fl.bird) { tC.set(fl.bird.col[0]); this.feath.burst(x, y, 0, 10, 3.5, 1.4, 0.45, tC, { grav: 1.2, drag: 1.5, spin: 3, up: 0.6 }); this.fx.burst(x, y, 0, 6, 1.5, 0.6, 0.9, COL.white, { grow: 1, drag: 2 }); sfx("pop", { pan: this.panOf(x), gain: 0.5 }); }
  }
  /** the bird's trick (tap while it flies) */
  trick() {
    if (this.mode !== "fly") return;
    const fl = this.flyers.find((q) => q.on && (q.kind === "bird" || q.kind === "bomb") && !q.used && !q.done);
    if (!fl || !fl.b) return;
    const f = this.fort!, b = fl.b, x = b.x, y = b.y, ox = f.ox;
    fl.used = true;
    if (fl.kind === "bomb") { this.bombBlast(fl); return; }
    const id = fl.bird!.id, sp = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / sp, dy = b.vy / sp;
    switch (id) {
      case "pip": { b.vx *= 1.18; b.vy *= 1.18; this.rings.add(x + ox, y, 0, 0.3, 1.6, 0.35, COL.white); sfx("cry", { rate: 1.3 }); break; }
      case "zing": { const v = Math.max(sp * 1.35, 30); b.vx = dx * v; b.vy = dy * v; b.grav = 0.25; fl.boostT = -2; this.rings.add(x + ox, y, 0, 0.2, 1.8, 0.3, tC.set("#8AF2E0")); sfx("dash", { pan: this.panOf(x + ox) }); setTimeoutSafe(() => { if (fl.b === b) b.grav = 1; }, 450); break; }
      case "trio": { for (const a of [0.16, -0.16]) { const c = Math.cos(a), s = Math.sin(a); const tw = this.spawnFlyer("bird", x, y, (dx * c - dy * s) * sp, (dx * s + dy * c) * sp, b.r, fl.bird!.density, b.grav); if (tw) { tw.bird = fl.bird; tw.rig = this.getRig(id); tw.used = true; tw.dmg = fl.dmg; tw.fire = fl.fire; } } this.spark.burst(x + ox, y, 0, 10, 4, 0.4, 0.5, tC.set("#FFC81A")); sfx("split", { pan: this.panOf(x + ox) }); break; }
      case "boomba": this.boombaBlast(fl); break;
      case "frostie": { this.freezeAt(x, y, 3.4); this.endFlyer(fl, false); sfx("freeze", { pan: this.panOf(x + ox) }); break; }
      case "drillo": { const v = Math.max(sp * 1.5, 26); b.vx = dx * v; b.vy = dy * v; b.grav = 0.3; fl.drill = 0.7; fl.pierce = Math.max(fl.pierce, 3); sfx("drill", { pan: this.panOf(x + ox) }); break; }
      case "rang": { b.vx = -Math.abs(b.vx) * 1.05 - 8; b.vy = Math.max(b.vy, 3) + 4; this.rings.add(x + ox, y, 0, 0.2, 1.4, 0.3, tC.set("#FF9AC8")); sfx("boomerang", { pan: this.panOf(x + ox) }); break; }
      case "gulp": {
        const eg = this.spawnFlyer("egg", x, y - 0.6, b.vx * 0.2, -14, 0.4, 3.2); if (eg) { eg.dmg = fl.dmg; eg.mesh = this.getBombMesh("egg"); eg.bomb = bombOf("egg"); }
        b.vy = Math.max(b.vy, 0) + 9; b.vx *= 1.25; sfx("drop", { pan: this.panOf(x + ox) }); break;
      }
      case "volt": { this.chain(x, y, 5, 8 * fl.dmg, fl.b.id); this.endFlyer(fl, true); sfx("zap", { pan: this.panOf(x + ox) }); break; }
      case "titan": { f.world.circle(b, fl.bird!.r * 1.9, fl.bird!.density * 1.6); b.vy = -28; b.vx *= 0.25; fl.giant = true; fl.dmg *= 1.6; this.rings.add(x + ox, y, 0, 0.4, 3, 0.4, COL.gold); sfx("grow", { pan: this.panOf(x + ox) }); break; }
    }
  }
  private boombaBlast(fl: Flyer) {
    const b = fl.b!; this.blast(b.x, b.y, 3.3, 15, 24 * fl.dmg, -1, COL.fire, true); this.endFlyer(fl, false);
  }
  private bombBlast(fl: Flyer) {
    const b = fl.b!, d = fl.bomb!, f = this.fort!, x = b.x, y = b.y;
    const k = fl.dmg;
    switch (d.id) {
      case "egg": case "melon": this.blast(x, y, d.radius, d.push, d.dmg * k, -1, tC.set(d.glow).clone(), d.id === "melon"); break;
      case "pepper": this.blast(x, y, d.radius, d.push, d.dmg * k, -1, COL.fire, false); this.burnAt(x, y, d.radius + 0.6); break;
      case "frost": this.freezeAt(x, y, d.radius); this.blast(x, y, d.radius * 0.7, d.push, d.dmg * k, -1, COL.ice, false); sfx("freeze"); break;
      case "thunder": this.blast(x, y, d.radius, d.push, d.dmg * k, -1, COL.zap, false); this.chain(x, y, 6, 10 * k, -1); break;
      case "cluster": { this.blast(x, y, d.radius, d.push, d.dmg * k, -1, COL.fire, false); for (let i = 0; i < 5; i++) { const a = 0.5 + i * 0.55; const m = this.spawnFlyer("mini", x, y + 0.3, Math.cos(a) * 7, Math.sin(a) * 9 + 2, 0.22, 2.6); if (m) { m.dmg = k; m.bomb = d; m.mesh = this.getBombMesh("cluster"); m.mesh.scale.setScalar(0.22); m.used = true; } } break; }
      case "gust": { f.world.explode(x, y, d.radius, d.push, d.dmg * k, -1); this.rings.add(x + f.ox, y, 0, 0.5, d.radius * 1.4, 0.6, COL.white); this.fx.burst(x + f.ox, y, 0, 26, 9, 0.9, 1.4, COL.white, { grow: 1.2, drag: 2.5, alpha: 0.6 }); sfx("whoosh", { gain: 1.4, rate: 0.6 }); this.shake(0.4); break; }
      case "star": { this.blast(x, y, d.radius, d.push, d.dmg * k, -1, tC.set(d.glow).clone(), false); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const m = this.spawnFlyer("spark", x, y, Math.cos(a) * 16, Math.sin(a) * 16 + 2, 0.16, 3); if (m) { m.dmg = k; m.used = true; m.mesh = this.seed(); } } break; }
    }
    this.endFlyer(fl, false);
  }
  /** an explosion: push and hurt everything around, fire, smoke, a ring, a shake */
  private blast(x: number, y: number, radius: number, push: number, dmg: number, by: number, c: THREE.Color, big: boolean) {
    const f = this.fort!, ox = f.ox;
    f.world.explode(x, y, radius, push, dmg, by);
    // the boss takes blast damage too
    if (f.boss && f.bossHp > 0 && f.hull?.b) { const hb = f.hull.b, wb = f.weak?.b; const dw = wb ? Math.hypot(wb.x - x, wb.y - y) : 99, dh = Math.hypot(hb.x - x, hb.y - y) - Math.max(hb.hw, hb.hh); if (dw < radius + 0.6) this.hurtBoss(dmg * 1.4 * (1 - dw / (radius + 0.6)), x, y); else if (dh < radius) this.hurtBoss(dmg * 0.3, x, y); }
    this.glow.burst(x + ox, y, 0, big ? 34 : 22, radius * 2.6, 0.5, radius * 0.9, c, { drag: 3, grow: 0.6 });
    this.glow.burst(x + ox, y, 0, 10, 2, 0.3, radius * 1.6, COL.white, { drag: 4 });
    this.fx.burst(x + ox, y, 0, big ? 22 : 14, radius * 1.8, 1.6, radius * 1.1, COL.smoke, { grow: 1.8, drag: 2.2, up: 0.7, alpha: 0.75 });
    this.spark.burst(x + ox, y, 0, 18, radius * 4, 0.6, 0.35, COL.gold, { grav: 9, drag: 1 });
    this.rings.add(x + ox, y, 0.6, 0.4, radius * 1.5, 0.5, c);
    this.rings.add(x + ox, 0.08, 0, 0.4, radius * 1.3, 0.6, c, true);
    sfx(big ? "boom_big" : "boom", { pan: this.panOf(x + ox), rate: 0.9 + Math.random() * 0.2 });
    this.shake(big ? 0.9 : 0.55);
  }
  /** freeze blocks and Snatchers around (frozen blocks take far more damage) */
  private freezeAt(x: number, y: number, r: number) {
    const f = this.fort!;
    for (const p of f.ps) { if (!p.alive || !p.b || (p.kind !== "block" && p.kind !== "foe")) continue; const d = Math.hypot(p.b.x - x, p.b.y - y); if (d < r) { p.frozen = 6; p.flash = 1; } }
    this.glow.burst(x + f.ox, y, 0, 30, r * 2.2, 0.8, 1.2, COL.ice, { drag: 3 });
    this.spark.burst(x + f.ox, y, 0, 20, r * 2.5, 1, 0.4, COL.white, { drag: 2 });
    this.rings.add(x + f.ox, y, 0.5, 0.4, r * 1.3, 0.6, COL.ice);
  }
  private burnAt(x: number, y: number, r: number) {
    const f = this.fort!;
    for (const p of f.ps) { if (!p.alive || !p.b || p.kind !== "block" || (p.p.mat !== "wood" && p.p.mat !== "tnt")) continue; if (Math.hypot(p.b.x - x, p.b.y - y) < r) p.burn = 2.6; }
    for (const p of f.ps) { if (!p.alive || !p.b || p.kind !== "foe") continue; if (Math.hypot(p.b.x - x, p.b.y - y) < r) p.burn = 1.5; }
    sfx("fire", { pan: this.panOf(x + f.ox) });
  }
  /** chain lightning from (x, y) through up to n Snatchers (and metal) nearby */
  private chain(x: number, y: number, n: number, dmg: number, by: number) {
    const f = this.fort!; let cx = x, cy = y; const hit = new Set<number>();
    for (let k = 0; k < n; k++) {
      let best: PS | null = null, bd = k === 0 ? 8 : 6;
      for (const p of f.ps) { if (!p.alive || !p.b || hit.has(p.b.id)) continue; if (p.kind !== "foe" && !(p.kind === "block" && p.p.mat === "metal") && p.kind !== "weak") continue; const d = Math.hypot(p.b.x - cx, p.b.y - cy); if (d < bd) { bd = d; best = p; } }
      if (!best || !best.b) break;
      hit.add(best.b.id);
      this.bolts.add(cx + f.ox, cy, best.b.x + f.ox, best.b.y, COL.zap, 0.45);
      this.spark.burst(best.b.x + f.ox, best.b.y, 0, 8, 4, 0.4, 0.4, COL.zap);
      // note where it is first: a knock-out takes the body away
      const bx = best.b.x, bby = best.b.y;
      if (best.kind === "weak") this.hurtBoss(dmg * 1.6, bx, bby); else this.damage(best, dmg, by, bx, bby);
      cx = bx; cy = bby;
    }
    sfx("zap", { pan: this.panOf(x + f.ox) });
  }

  // ---------------------------------------------------------------- physics hooks and damage
  private onImpact = (a: Body, b: Body, imp: number, x: number, y: number, speed: number) => {
    const f = this.fort; if (!f || imp < 1.2) return;
    const big = imp > 8;
    // dust where things hit
    if (speed > 4) this.fx.burst(x + f.ox, y, 0.3, big ? 6 : 3, 1.2 + speed * 0.08, 0.7, big ? 0.9 : 0.6, COL.dust, { grow: 1.2, drag: 2.5, alpha: 0.6 });
    const pa = f.pieceOf[a.id], pb = f.pieceOf[b.id];
    const p = pa >= 0 ? f.ps[pa] : pb >= 0 ? f.ps[pb] : null;
    if (p && p.kind === "block" && imp > 2.5) { const s = MAT_SFX[p.p.mat][0]; sfx(s, { pan: this.panOf(x + f.ox), gain: Math.min(1, 0.3 + imp * 0.04), rate: 0.85 + Math.random() * 0.3, gap: 0.05 }); }
    if (a.role === BIRD_ROLE || b.role === BIRD_ROLE) { if (imp > 4) this.shake(Math.min(0.35, imp * 0.012)); }
  };
  /** after each physics step: turn impacts into damage */
  private processHits() {
    const f = this.fort!, w = f.world, B = w.bodies;
    for (const id of w.list) {
      const b = B[id]; if (b.hit <= 0) continue;
      const h = b.hit, by = b.hitBy; b.hit = 0;
      if (b.role === BIRD_ROLE) { this.flyerHit(b, h, by); continue; }
      const k = f.pieceOf[id]; if (k < 0) continue;
      const p = f.ps[k]; if (!p.alive) continue;
      // who hit it: a bird (its damage against this material), or a block / the ground
      let mult = 1;
      const hb = by >= 0 ? B[by] : null;
      // a crewman stops riding his deck the moment anything but the deck bumps him
      if (p.ride >= 0 && (!hb || hb.type !== KINEMATIC) && b.hitV > 0.8) p.ride = -1;
      if (hb && hb.role === BIRD_ROLE) { const fl = this.flyerOfBody(hb); if (fl) mult = this.flyerMult(fl, p); }
      if (p.kind === "weak") { if (hb && hb.role === BIRD_ROLE) this.hurtBoss(clamp((b.hitV - 2) * 0.6, 3, 10) * mult, b.x, b.y); continue; } // the glowing dome: a fast, clean hit counts most
      if (p.kind === "boss") { if (hb && hb.role === BIRD_ROLE) this.hurtBoss(h * mult * 0.25, b.x, b.y); continue; }
      if (p.kind === "balloon" || p.kind === "coinb" || p.kind === "heartb") { if (h > ((hb && hb.role === BIRD_ROLE) || by < 0 ? 0.15 : 0.9)) this.popBalloon(p); continue; } // a crewman's bump is not a pop
      if (p.kind === "ledge" || p.kind === "gondola" || p.kind === "egg" || p.kind === "crown") continue;
      this.damage(p, h * mult, by, b.x, b.y);
    }
    // birds touching balloons pop them
    for (const p of f.ps) if (p.alive && p.b && p.b.touched && (p.kind === "balloon" || p.kind === "coinb" || p.kind === "heartb") && this.flyerNear(p.b.x, p.b.y, p.b.r + 0.6)) this.popBalloon(p);
  }
  private flyerNear(x: number, y: number, d: number) { for (const fl of this.flyers) if (fl.on && fl.b && Math.hypot(fl.b.x - x, fl.b.y - y) < d + fl.b.r) return true; return false; }
  private flyerOfBody(b: Body): Flyer | null { for (const fl of this.flyers) if (fl.on && fl.b === b) return fl; return null; }
  private flyerMult(fl: Flyer, p: PS): number {
    let m = fl.dmg;
    if (fl.bird && p.kind === "block") m *= fl.bird.vs[p.p.mat] ?? 1;
    if (fl.bird && p.kind === "foe") m *= 1.3;
    if (fl.fire && p.kind === "block" && p.p.mat === "wood") { m *= 1.8; p.burn = Math.max(p.burn, 1.2); }
    if (fl.drill > 0) m *= 2.2;
    if (fl.kind === "pellet" || fl.kind === "spark") m *= 0.7;
    return m;
  }
  /** hurt a block or a Snatcher */
  private damage(p: PS, amount: number, by: number, x: number, y: number) {
    const b = p.b; if (!b || !p.alive) return;
    // Snatchers are soft: a fast knock hurts however light the thing that hit them
    if (p.kind === "foe") amount = Math.max(amount, (b.hitV - 2.2) * 0.85 * (by >= 0 && this.fort!.world.bodies[by].role === BIRD_ROLE ? 1.4 : 1));
    if (p.frozen > 0) amount *= p.kind === "block" ? 2.6 : 1.8;
    if (amount < 0.35) return;
    b.hp -= amount; p.flash = Math.min(1, p.flash + 0.3 + amount * 0.05);
    if (p.kind === "foe") {
      p.hurt = 1;
      if (b.hp <= 0) this.knockOut(p);
      else if (amount > 0.6) sfx("foe_hurt", { pan: this.panOf(x + this.fort!.ox), rate: 0.9 + Math.random() * 0.3, gap: 0.08 });
      return;
    }
    if (b.hp <= 0) this.breakBlock(p, by);
    void y;
  }
  private knockOut(p: PS) {
    const f = this.fort!, b = p.b!, x = b.x + f.ox, y = b.y, def = FOES[p.p.foe!];
    p.alive = false; f.world.remove(b); p.b = null; f.foes--; if (p.p.foe === "gunner") f.gunners--;
    if (p.obj) p.obj.visible = false;
    this.fx.burst(x, y, 0, 14, 3, 0.9, 1.0, COL.white, { grow: 1.4, drag: 2.4 });
    this.spark.burst(x, y + 0.3, 0, 10, 4, 0.7, 0.45, COL.gold, { grav: 4 });
    tC.set(def.fur); this.debris.burst(2, b.x + f.ox, y, def.r * 0.5, def.r * 0.5, 0.6, 5, 5, tC, 0);
    this.rings.add(x, y, 0.4, 0.2, 1.6, 0.4, COL.white);
    const sc = def.score; this.addScore(sc, x, y + 0.8, "#FFFFFF", true);
    this.dropCoins(x, y, Math.round(def.coin * (1 + this.up("coins") * 0.1)));
    sfx("foe_ko", { pan: this.panOf(x), rate: 1.1 - def.r * 0.4 + Math.random() * 0.15 });
    this.tot.foes++; this.flightKills++;
    this.lastKill.x = b.x; this.lastKill.y = b.y;
    // the others look worried
    for (const q of f.ps) if (q.alive && q.kind === "foe" && q.b && Math.abs(q.b.x - b.x) < 6) q.hurt = Math.max(q.hurt, 0.3);
    this.checkWinNow();
  }
  private breakBlock(p: PS, by: number) {
    const f = this.fort!, b = p.b!, x = b.x, y = b.y, ox = f.ox, mat = p.p.mat;
    p.alive = false; f.world.remove(b); p.b = null;
    if (p.set) { this.freeSlot(p.set, p.slot); p.slot = -1; }
    tC.set(MAT_COL[mat]);
    const big = p.p.hw * p.p.hh > 0.15;
    this.debris.burst(DEBRIS_KIND[mat], x + ox, y, p.p.hw, p.p.hh, p.p.depth, big ? 9 : 5, 4.5, tC, f.bp.gorge && x > f.bp.gorge.x0 && x < f.bp.gorge.x1 ? f.bp.gorge.floor : 0);
    if (mat === "glass" || mat === "ice") this.spark.burst(x + ox, y, 0, 8, 3, 0.5, 0.3, COL.white);
    this.fx.burst(x + ox, y, 0, big ? 6 : 3, 1.4, 0.8, 0.9, mat === "wood" ? COL.dust : COL.smoke, { grow: 1.2, drag: 2.2, alpha: 0.6 });
    sfx(MAT_SFX[mat][1], { pan: this.panOf(x + ox), rate: 0.85 + Math.random() * 0.3, gap: 0.06 });
    const md = MATS[mat]; this.addScore(md.score, x + ox, y + 0.4, "#FFE07A", false);
    if (Math.random() < 0.35 + md.coin * 0.15) this.dropCoins(x + ox, y, md.coin);
    if (p.p.role === "gold") { f.gold--; this.dropCoins(x + ox, y, 14); this.glow.burst(x + ox, y, 0, 14, 3, 0.6, 0.8, COL.gold); }
    if (p.p.role === "crate") this.crateLoot(x + ox, y);
    if (p.p.role === "cage") this.checkCages();
    if (mat === "tnt") this.blast(x, y, 2.7, 13, 16, by, COL.fire, false);
    this.checkWinNow();
  }
  private crateLoot(x: number, y: number) {
    const pool: PowerId[] = ["triple", "giant", "fire", "aim", "slowmo", "shield", "magnet", "double"];
    const id = pool[Math.floor(Math.random() * pool.length)];
    this.opts.powers = { ...this.opts.powers, [id]: (this.opts.powers[id] ?? 0) + 1 }; this.opts.onPowers(this.opts.powers);
    const P = POWERS.find((q) => q.id === id)!; tC.set(P.col);
    this.spark.burst(x, y, 0, 20, 5, 0.8, 0.6, tC); this.rings.add(x, y, 0.4, 0.3, 2.2, 0.5, tC);
    this.pop(x, y + 1.2, `+1 ${P.name}`, P.col, true);
    sfx("crate", { pan: this.panOf(x) }); sfx("power", { delay: 0.15 });
    this.emit({ type: "power", id, free: true });
  }
  private popBalloon(p: PS) {
    const f = this.fort!, b = p.b; if (!b || !p.alive) return;
    const x = b.x + f.ox, y = b.y;
    p.alive = false; f.world.remove(b); p.b = null; if (p.obj) p.obj.visible = false;
    sfx("pop", { pan: this.panOf(x) });
    if (p.kind === "coinb") { this.dropCoins(x, y, 12 + this.up("luck") * 2); this.spark.burst(x, y, 0, 12, 4, 0.6, 0.5, COL.gold); this.addScore(2000, x, y + 0.6, "#FFE07A", false); }
    else if (p.kind === "heartb") { this.flyHeart(x, y); this.spark.burst(x, y, 0, 14, 4, 0.7, 0.5, COL.heart); }
    else {
      // an airship's balloon: the gondola drops
      tC.set("#FFFFFF"); this.fx.burst(x, y, 0, 10, 4, 0.6, 1, tC, { grow: 1, drag: 3 });
      f.balloons--;
      const g = f.ps.find((q) => q.kind === "gondola" && q.p.tag === p.p.tag && q.alive);
      if (g && g.b) { f.world.setType(g.b, DYNAMIC); g.b.vx = 0; g.b.vy = 0; const rp = g.obj?.getObjectByName("ropes"); if (rp) rp.visible = false; }
      this.addScore(3000, x, y + 0.6, "#9AD8FF", true);
      this.checkWinNow();
    }
  }
  private checkCages() {
    const f = this.fort!; let freed = 0;
    for (let t = 0; t < f.bp.cages; t++) {
      // a bar counts as gone when it broke or was knocked well away from the egg
      const parts = f.ps.filter((q) => q.p.role === "cage" && q.p.tag === t), broken = parts.filter((q) => !q.alive || q.loose).length;
      const egg = f.ps.find((q) => q.kind === "egg" && q.p.tag === t);
      const moved = egg && egg.b ? Math.hypot(egg.b.x - egg.x0, egg.b.y - egg.y0) > 0.8 : false;
      if (broken >= 2 || moved || (egg && !egg.alive)) { freed++; if (egg && egg.alive) this.freeEgg(egg); }
    }
    f.cagesFreed = freed;
    this.checkWinNow();
  }
  private freeEgg(p: PS) {
    const f = this.fort!, b = p.b; p.alive = false;
    if (b) { const x = b.x + f.ox, y = b.y; f.world.remove(b); p.b = null; this.glow.burst(x, y, 0, 18, 3, 1, 0.8, tC.set("#8AF2FF")); this.spark.burst(x, y, 0, 16, 4, 1, 0.5, COL.gold); this.rings.add(x, y, 0.4, 0.3, 2.4, 0.6, COL.gold); this.pop(x, y + 1, "Sky Egg freed!", "#8AF2FF", true); this.dropCoins(x, y, 20); this.addScore(10000, x, y + 1.6, "#8AF2FF", false); }
    if (p.obj) p.obj.userData.rise = 1.6;
    sfx("egg_free"); this.tot.eggs++;
  }
  private hurtBoss(dmg: number, x: number, y: number) {
    const f = this.fort!; if (!f.boss || f.bossHp <= 0 || dmg < 0.5) return;
    f.bossHp = Math.max(0, f.bossHp - dmg); f.bossHurt = 1;
    this.pop(x + f.ox, y + 1.2, `-${Math.round(dmg)}`, "#FF8A8A", false);
    sfx("boss_hit", { pan: this.panOf(x + f.ox), gap: 0.1 });
    this.spark.burst(x + f.ox, y, 0.8, 12, 5, 0.5, 0.4, COL.gold, { grav: 6 });
    if (f.bossHp <= 0) this.bossDown();
  }
  private bossDown() {
    const f = this.fort!; if (!f.boss || !f.hull?.b) return;
    const hb = f.hull.b, x = hb.x, y = hb.y;
    for (let i = 0; i < 4; i++) setTimeoutSafe(() => { if (this.fort === f) this.blast(x + (Math.random() - 0.5) * 3, y + (Math.random() - 0.3) * 2, 2.6, 6, 6, -1, COL.fire, i === 3); }, i * 260);
    f.world.remove(hb); f.hull.b = null; f.hull.alive = false; if (f.weak?.b) { f.world.remove(f.weak.b); f.weak.b = null; f.weak.alive = false; }
    setTimeoutSafe(() => { if (this.fort === f && f.boss) f.boss.root.visible = false; }, 900);
    tC.set(f.bp.boss!.col); this.debris.burst(3, x + f.ox, y, 1.6, 1.2, 1.6, 22, 9, tC, 0);
    this.dropCoins(x + f.ox, y, 60); this.addScore(50000, x + f.ox, y + 2, "#FF8A8A", true);
    this.emit({ type: "bossDown", name: f.bp.boss!.name }); sfx("boss_down"); this.tot.bosses++;
    this.checkWinNow();
  }

  // ---------------------------------------------------------------- the mission
  goal(): { done: number; total: number; text: string } {
    const f = this.fort; if (!f) return { done: 0, total: 1, text: "" };
    const m = f.bp.mission, all = f.ps.filter((p) => p.kind === "foe").length;
    switch (m) {
      case "siege": case "bridge": return { done: all - f.foes, total: all, text: "Snatchers" };
      case "topple": return { done: f.crownDown ? 1 : 0, total: 1, text: "Crown down" };
      case "rescue": return { done: f.cagesFreed, total: f.bp.cages, text: "Eggs freed" };
      case "duel": { const g = f.ps.filter((p) => p.p.foe === "gunner").length; return { done: g - f.gunners, total: g, text: "Gunners" }; }
      case "airship": { const n = f.ps.filter((p) => p.kind === "balloon").length; return { done: n - f.balloons, total: n, text: "Airships" }; }
      case "vault": { const g = f.ps.filter((p) => p.p.role === "gold").length; return { done: g - f.gold, total: g, text: "Gold grabbed" }; }
      case "boss": return { done: f.bossMax - f.bossHp, total: Math.max(1, f.bossMax), text: f.bp.boss?.name ?? "Boss" };
    }
  }
  get won() { const g = this.goal(); return g.done >= g.total; }
  /** the moment the mission is done: slow time for the final blow */
  private checkWinNow() {
    if (this.cleared || !this.won) return;
    this.cleared = true; this.finalBlow = true;
    this.slowK = 0.28; this.slowT = 1.1;
    this.emit({ type: "finalBlow" });
    if (this.mode === "aim") { this.mode = "settle"; this.modeT = 0; }
  }

  // ---------------------------------------------------------------- per frame
  private frame(rdt: number) {
    if (this.slowT > 0) { this.slowT -= rdt; if (this.slowT <= 0) this.slowK = 1; }
    const dt = rdt * this.slowK;
    this.time += dt; this.modeT += rdt;
    const f = this.fort;
    if (f && this.mode !== "travel" && this.mode !== "attract") {
      this.acc += dt; let n = 0;
      while (this.acc >= DT && n < 6) { this.stepOnce(); this.acc -= DT; n++; }
      if (n >= 6) this.acc = 0;
    } else if (f && this.mode === "attract") { this.acc += dt; let n = 0; while (this.acc >= DT && n < 4) { this.stepOnce(); this.acc -= DT; n++; } }
    this.logic(rdt, dt);
    this.syncAll();
    this.animate(rdt, dt);
    this.updateCamera(rdt);
    this.fx.update(dt); this.glow.update(dt); this.spark.update(dt); this.feath.update(dt); this.rings.update(dt, this.camera); this.debris.update(dt); this.bolts.update(rdt);
    this.weather.update(rdt, this.time, this.camLook.x, this.camLook.y);
    this.scenery.update(rdt, this.time, this.camera, this.plan?.land.id === "citadel" || (this.plan?.night && this.plan.land.id === "crater"));
    if (this.scenery.flash > 0.4) this.hemi.intensity = this.scenery.look.hemiI + this.scenery.flash * 0.8; else this.hemi.intensity = this.scenery.look?.hemiI ?? 1;
    this.drawOverlay(rdt);
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.12; this.pushHud(); }
  }
  private stepOnce() {
    // movers count time from when their fort was built, so every sway starts where the piece was put (no jump that
    // flings a crew off its deck); f.t0 is set the first time this fort steps
    const f = this.fort!; if (f.t0 < 0) f.t0 = this.time; const t = this.time - f.t0, ez = t < 2 ? (t / 2) * (t / 2) * (3 - t) : 1; // sways fade in over 2 s
    // airships drift, balloons bob, the boss moves
    f.riders = 0;
    for (const a of f.bp.airships) {
      const g = f.ps.find((q) => q.kind === "gondola" && q.p.tag === a.tag); const bl = f.ps.find((q) => q.kind === "balloon" && q.p.tag === a.tag);
      const x = a.x + Math.sin(t * a.sp + a.ph) * a.ax * ez, y = a.y + Math.sin(t * a.sp * 1.3 + a.ph) * a.ay * ez;
      if (bl && bl.alive && bl.b) {
        bl.b.kx = x; bl.b.ky = y + 2.0;
        if (g && g.b && g.b.type === KINEMATIC) {
          const gx = g.b.x, vx = (x - gx) / DT; g.b.kx = x; g.b.ky = y;
          // the crew rides along: kept on its spot and moving with the deck through this step, not rolling
          for (const q of f.ps) if (q.ride === a.tag && q.alive && q.b) { if (q.hurt > 0 || Math.abs(q.b.vy) > 3) { q.ride = -1; continue; } q.b.x = gx + q.rdx; q.b.vx = vx; q.b.w = 0; f.riders++; }
        }
      } else for (const q of f.ps) if (q.ride === a.tag) q.ride = -1;
    }
    for (const p of f.ps) if ((p.kind === "coinb" || p.kind === "heartb") && p.alive && p.b) { p.b.ky = p.y0 + Math.sin(t * 1.4 + p.ph) * 0.35 * ez; p.b.kx = p.x0 + Math.sin(t * 0.6 + p.ph) * 0.25 * ez; }
    if (f.boss && f.bossHp > 0 && f.hull?.b) {
      const bd = f.bp.boss!, hb = f.hull.b, wb = f.weak?.b;
      const bx = f.arena + Math.sin(t * 0.42) * 2.0 * ez, by = bd.move === "hover" ? 5.5 + Math.sin(t * 1.1) * 0.8 * ez : bd.move === "swim" ? bd.h / 2 + Math.sin(t * 1.6) * 0.15 * ez : bd.h / 2;
      hb.kx = bx; hb.ky = by; if (wb) { wb.kx = bx - bd.w / 2 + 0.35; wb.ky = by + bd.h / 2 - 0.1; }
    }
    f.world.step(DT);
    this.processHits();
    // flyers
    for (const fl of this.flyers) {
      if (!fl.on || !fl.b) continue;
      const b = fl.b; fl.t += DT;
      if (fl.boostT > 0) { fl.boostT -= DT; if (fl.boostT <= 0) { const sp = Math.hypot(b.vx, b.vy) || 1; b.vx *= 1.28; b.vy *= 1.28; this.glow.burst(b.x + f.ox, b.y, 0, 10, 3, 0.4, 0.7, COL.fire); sfx("whoosh", { rate: 1.4 }); void sp; } }
      if (fl.volleyT > 0) { fl.volleyT -= DT; if (fl.volleyT <= 0 && fl.volley > 0) { fl.volley--; fl.volleyT = 0.09; const s = this.spawnFlyer("pellet", 0.2, POUCH_Y, fl.lastVx * 0.97 + (Math.random() - 0.5), fl.lastVy * 0.97 + (Math.random() - 0.5), 0.15, 3); if (s) { s.dmg = fl.dmg * 0.6; s.mesh = this.seed(); s.used = true; } sfx("launch", { rate: 1.6, gain: 0.4 }); } }
      if (fl.drill > 0) fl.drill -= DT;
      // pierce: if it just broke what it hit, it keeps its speed
      if (fl.pierce > 0 && fl.hits > 0 && Math.hypot(b.vx, b.vy) < Math.hypot(fl.lastVx, fl.lastVy) * 0.6) {
        // checked in flyerHit
      }
      if (fl.drill <= 0 && fl.kind !== "egg") { fl.lastVx = b.vx; fl.lastVy = b.vy; }
      if (fl.fuse > 0) { fl.fuse -= DT; if (fl.fuse <= 0) { if (fl.kind === "bird" && fl.bird?.id === "boomba") this.boombaBlast(fl); continue; } }
      // done when it stops, leaves the valley or has flown long enough
      const sp = Math.hypot(b.vx, b.vy);
      // a bird that has done its work and only rolls about is done too
      if (sp < 0.7 || (fl.firstHitT >= 0 && sp < 2.2 && fl.t - fl.firstHitT > 1.5)) fl.still += DT; else fl.still = 0;
      if (fl.still > 1.0 || b.x > 75 || b.x < -25 || b.y < -14 || fl.t > 10 || (fl.firstHitT >= 0 && fl.t - fl.firstHitT > 3.5) || (fl.kind !== "bird" && fl.kind !== "bomb" && fl.t > 4)) {
        if (fl.kind === "bomb" && !fl.used) { fl.used = true; this.bombBlast(fl); continue; }
        if (fl.kind === "bird" && fl.bird?.id === "boomba" && !fl.used && b.y > -5) { fl.used = true; this.boombaBlast(fl); continue; }
        this.endFlyer(fl, true);
      }
    }
    // Snatchers that fall into the gorge or off the world are out; the crown down; eggs knocked loose
    for (const p of f.ps) {
      if (!p.alive || !p.b) continue;
      const b = p.b;
      if (p.kind === "foe" && (b.y < (f.bp.gorge ? -1.2 : -3))) { if (f.bp.gorge) { this.fx.burst(b.x + f.ox, f.bp.gorge.floor + 1, 0, 10, 3, 0.8, 0.8, COL.splash, { grav: 4 }); sfx("splash", { pan: this.panOf(b.x + f.ox) }); } this.knockOut(p); continue; }
      if (b.y < -20) { if (p.kind === "block") this.breakBlock(p, -1); else { f.world.remove(b); p.b = null; p.alive = false; if (p.obj) p.obj.visible = false; } continue; }
      if (p.kind === "crown" && !f.crownDown && b.y - p.p.hh < 0.4 && !b.asleep) { if (Math.abs(b.vy) < 6) { f.crownDown = true; this.glow.burst(b.x + f.ox, b.y, 0, 20, 3, 1, 0.8, COL.gold); this.pop(b.x + f.ox, b.y + 1.2, "Crown down!", "#FFD23A", true); sfx("crown"); this.addScore(20000, b.x + f.ox, b.y + 2, "#FFD23A", false); this.checkWinNow(); } }
      if (p.kind === "egg" && Math.hypot(b.x - p.x0, b.y - p.y0) > 0.8) this.checkCages();
      else if (p.p.role === "gold" && Math.hypot(b.x - p.x0, b.y - p.y0) > 0.7) { this.breakBlock(p, -1); continue; } // knocked out of the vault: grabbed
      else if (!p.loose && p.p.role === "cage" && (Math.hypot(b.x - p.x0, b.y - p.y0) > 0.6 || Math.abs(Math.sin(b.a)) > 0.5)) { p.loose = true; this.checkCages(); } // knocked off or tipped over
      if (p.burn > 0 && (p.kind === "block" || p.kind === "foe")) { p.burn -= DT; this.damage(p, (p.kind === "block" ? b.maxHp * 0.42 : 1.4) * DT, -1, b.x, b.y); }
      if (p.frozen > 0) p.frozen -= DT;
    }
  }
  private flyerHit(b: Body, h: number, by: number) {
    const fl = this.flyerOfBody(b); if (!fl) return;
    fl.hits++;
    if (fl.firstHitT < 0) {
      fl.firstHitT = fl.t;
      if (fl.kind === "bird" && fl.bird?.id === "boomba" && !fl.used) fl.fuse = 1.4;
      if (this.gunDef.extra === "shock" && fl.kind === "bird") this.chain(b.x, b.y, 1, 4 * fl.dmg, b.id);
      if (this.gunDef.extra === "blast" && fl.kind === "bird") { const f = this.fort!; f.world.explode(b.x, b.y, 1.3, 5, 4 * fl.dmg, b.id); this.fx.burst(b.x + f.ox, b.y, 0, 8, 2, 0.6, 0.8, COL.dust, { grow: 1.2, drag: 2 }); }
      if (fl.kind === "bird" && fl.bird) sfx("thud", { pan: this.panOf(b.x + this.fort!.ox), gain: Math.min(1, h * 0.05) });
    }
    if (fl.kind === "bomb" || fl.kind === "egg" || fl.kind === "mini") { if (!fl.used || fl.kind !== "bomb") { fl.used = true; if (fl.kind === "bomb") this.bombBlast(fl); else { const d = fl.bomb ?? bombOf("egg"); const sc = fl.kind === "mini" ? 0.6 : 1; this.blast(b.x, b.y, d.radius * sc, d.push * sc, d.dmg * fl.dmg * sc, -1, COL.fire, false); this.endFlyer(fl, false); } } return; }
    if (fl.kind === "spark") { const f = this.fort!; f.world.explode(b.x, b.y, 1.4, 6, 8 * fl.dmg, -1); this.glow.burst(b.x + f.ox, b.y, 0, 10, 3, 0.4, 0.6, tC.set("#FF5AC8")); sfx("pop", { pan: this.panOf(b.x + f.ox), gap: 0.05 }); this.endFlyer(fl, false); return; }
    // pierce / drill: punch through what it hit if that broke
    if ((fl.pierce > 0 || fl.drill > 0) && by >= 0) {
      const f = this.fort!, k = f.pieceOf[by];
      if (k >= 0 && !f.ps[k].alive) { b.vx = fl.lastVx * 0.85; b.vy = fl.lastVy * 0.85; fl.pierce--; this.spark.burst(b.x + f.ox, b.y, 0, 8, 4, 0.3, 0.4, COL.white); }
    }
    void h;
  }

  private logic(rdt: number, dt: number) {
    const f = this.fort;
    switch (this.mode) {
      case "attract": break;
      case "intro": if (this.modeT > 3.0) { this.mode = "aim"; this.modeT = 0; } break;
      case "aim": {
        if (!this.loaded && !this.bombLoaded && this.loadT >= 1) this.nextBird();
        // gunners and the boss shoot at the nest while you aim
        if (f) this.enemyFire(rdt);
        if (this.bot && this.loadT >= 1) this.botAim(rdt);
        if (!this.loaded && !this.bombLoaded && !this.queue.length && !this.cleared && !this.flyers.some((q) => q.on)) this.failFort();
        break;
      }
      case "fly": {
        const active = this.flyers.some((q) => q.on);
        if (this.bot) this.botTrick();
        if (!active) { this.mode = "settle"; this.modeT = 0; this.calmT = 0; }
        break;
      }
      case "settle": {
        if (!f) break;
        if (f.world.awake - f.riders <= 2) this.calmT += rdt; else this.calmT = 0; // crews riding their decks always move
        const fast = this.cleared ? 1.1 : 0.7;
        if ((this.calmT > fast || this.modeT > (this.cleared ? 3 : 5.5)) && !this.flyers.some((q) => q.on)) {
          if (this.cleared || this.won) this.clearFortNow();
          else if (!this.loaded && !this.queue.length && !this.bombLoaded) { if (this.calmT > fast || this.modeT > 8) this.failFort(); } // never call it lost while things still tumble
          else {
            if (this.flightKills === 0 && f.foes > 0) this.taunt();
            this.mode = "aim"; this.modeT = 0; this.nextBird();
          }
        }
        break;
      }
      case "cleared": {
        // the birds left over each pop for a bonus, then on to the next fort
        if (this.queue.length && this.modeT > 0.6 + this.bonusN * 0.35) this.bonusBird();
        if (this.loaded && this.modeT > 0.4 && this.bonusN === 0) { this.queue.unshift({ id: this.loaded.id, rig: this.loaded.rig, x: 0, hop: 0, ph: 0 }); this.loaded = null; }
        if (this.modeT > 2.4 + this.bonusN * 0.35 && !this.queue.length) this.goNext();
        break;
      }
      case "failed": if (this.cleared || this.won) { this.hearts = Math.min(this.heartCap, this.hearts + 1); this.opts.onHearts(this.hearts); this.emit({ type: "toast", text: "Last-second save!", tone: "good" }); this.clearFortNow(); break; }
        if (this.modeT > 2.4) { if (this.hearts <= 0) { this.hearts = this.heartCap; this.opts.onHearts(this.hearts); this.loadStage(this.stage, 0, true); } else this.startFort(this.fortI, false); } break;
      case "travel": {
        this.travel.t += rdt;
        if (this.travel.t >= this.travel.dur) { this.clearFort(this.old); this.old = null; this.mode = "aim"; this.modeT = 0; this.scenery.keep(this.fortI - 1, this.fortI + 1); }
        break;
      }
      case "stageclear": if (this.modeT > 3.4) this.loadStage(this.stage + 1, 0, true); break;
    }
    // loading the next bird into the launcher
    if (this.loadT < 1) this.loadT = Math.min(1, this.loadT + rdt / 0.45);
    void dt;
  }
  private bonusN = 0;
  private bonusBird() {
    const q = this.queue.shift(); if (!q || !this.fort) return;
    const f = this.fort, x = f.ox + q.x, y = 0.8;
    this.bonusN++;
    tC.set(birdOf(q.id).col[0]); this.feath.burst(x, y, 0.5, 10, 4, 1.3, 0.45, tC, { grav: 1.4, drag: 1.4, spin: 3, up: 0.8 }); this.spark.burst(x, y, 0.5, 12, 4, 0.6, 0.45, COL.gold);
    this.addScore(10000, x, y + 1, "#FFE07A", true); this.dropCoins(x, y, 5);
    sfx("bonus", { rate: 1 + this.bonusN * 0.06 });
    this.putRig(q.rig, q.id);
  }
  private clearFortNow() {
    const f = this.fort!; this.mode = "cleared"; this.modeT = 0; this.bonusN = 0;
    const bonus = 5 + Math.round(f.bp.flock.length * 1.5);
    this.addCoins(bonus);
    this.tot.forts++;
    this.emit({ type: "fortClear", i: this.fortI, n: this.plan.forts.length, bonus, coins: this.stageCoins });
    sfx("fort_clear");
    for (const s of this.shells) { s.on = false; s.mesh.visible = false; }
    this.flushTotals();
  }
  private failFort() {
    if (this.mode === "failed") return;
    this.hearts = Math.max(0, this.hearts - 1); this.opts.onHearts(this.hearts);
    this.mode = "failed"; this.modeT = 0;
    if (this.hearts <= 0) this.emit({ type: "outOfHearts" }); else this.emit({ type: "fortFail", hearts: this.hearts });
    sfx("fail"); this.taunt();
  }
  private taunt() {
    const f = this.fort; if (!f) return;
    for (const p of f.ps) if (p.alive && p.kind === "foe") p.laugh = 1.6 + Math.random() * 0.6;
    sfx("laugh", { delay: 0.1, rate: 0.95 + Math.random() * 0.15 });
  }
  /** on to the next fort (or the next stage after the last) */
  private goNext() {
    const p = this.plan;
    if (this.fortI + 1 >= p.forts.length) {
      // stage clear: a heart for the road, then the next stage starts by itself
      const heart = this.hearts < this.heartCap; if (heart) { this.hearts++; this.opts.onHearts(this.hearts); }
      const bonus = 40 + Math.round(p.d * 160); this.addCoins(bonus);
      this.mode = "stageclear"; this.modeT = 0;
      this.emit({ type: "stageClear", n: this.stage, label: p.label, coins: this.stageCoins, heart });
      this.opts.onCheckpoint(this.stage + 1, 0);
      sfx("stage_clear");
      for (let i = 0; i < 6; i++) setTimeoutSafe(() => { const f = this.fort; if (!f) return; const x = f.ox + 20 + Math.random() * 20, y = 8 + Math.random() * 6; tC.setHSL(Math.random(), 0.9, 0.6); this.spark.burst(x, y, -2, 30, 7, 1.2, 0.5, tC, { grav: 3, drag: 1 }); this.rings.add(x, y, -2, 0.3, 3.5, 0.7, tC); sfx("star", { pan: this.panOf(x), rate: 0.8 + Math.random() * 0.4 }); }, 300 + i * 380);
      return;
    }
    // travel: the next fort is built now, the camera swoops to it, the old fort stays behind as ruins
    this.old = this.fort; const from = this.fortI;
    this.startFort(from + 1, false);
    this.mode = "travel"; this.modeT = 0; this.travel = { from: from * SPAN, to: (from + 1) * SPAN, t: 0, dur: 3.0 };
    sfx("travel");
    for (const q of this.queue) q.hop = 1.2 + Math.random() * 0.4;
  }
  /** cannons and the boss fire at the nest; each hit scares off a waiting bird (unless the nest shield is up) */
  private enemyFire(rdt: number) {
    const f = this.fort!;
    if (this.cleared) return;
    if (f.gunners > 0) {
      f.gunT -= rdt;
      if (f.gunT <= 0) {
        const gs = f.ps.filter((p) => p.alive && p.p.foe === "gunner" && p.b); const g = gs[Math.floor(Math.random() * gs.length)];
        if (g?.b) { this.fireShell(g.b.x, g.b.y + 0.4, "shell"); g.laugh = 0.6; }
        f.gunT = 6.5 + Math.random() * 2.5 - this.plan.d * 2;
      }
    }
    if (f.boss && f.bossHp > 0 && f.hull?.b) {
      f.bossCD -= rdt;
      if (f.bossCD <= 0) { const bd = f.bp.boss!; this.fireShell(f.hull.b.x - bd.w / 2, f.hull.b.y + 0.2, bd.attack); f.bossCD = 7.5 + Math.random() * 2 - this.plan.d * 2.5; sfx("boss", { gain: 0.6, rate: 1.2 }); }
    }
  }
  private fireShell(x: number, y: number, kind: Shell["kind"]) {
    const s = this.shells.find((q) => !q.on); if (!s) return;
    s.on = true; s.x0 = x; s.y0 = y; s.x1 = 0.2; s.y1 = POUCH_Y - 0.6; s.t = 0; s.dur = kind === "beam" ? 0.5 : 1.7; s.kind = kind; s.mesh.visible = kind !== "beam";
    s.mesh.scale.setScalar(kind === "rock" ? 2 : kind === "bomb" ? 1.6 : 1.2);
    const f = this.fort!; this.fx.burst(x + f.ox, y, 0, 8, 2.5, 0.6, 0.9, COL.smoke, { grow: 1.4, drag: 2 }); this.glow.burst(x + f.ox, y, 0, 6, 2, 0.2, 0.8, COL.fire);
    sfx("cannon", { pan: this.panOf(x + f.ox) });
  }
  private shellLand(s: Shell) {
    const f = this.fort!, x = f.ox + s.x1, y = s.y1;
    s.on = false; s.mesh.visible = false;
    if (this.shield) { this.rings.add(x, POUCH_Y, 0.6, 0.5, 3, 0.5, tC.set("#5AC8FF")); this.glow.burst(x, POUCH_Y + 0.5, 0.5, 14, 3, 0.4, 0.8, tC); sfx("shield"); return; }
    this.glow.burst(x, y, 0.4, 16, 4, 0.5, 1.2, COL.fire, { drag: 3 }); this.fx.burst(x, y, 0.4, 12, 3, 1.2, 1.2, COL.smoke, { grow: 1.6, drag: 2 }); this.rings.add(x, 0.1, 0, 0.3, 2.6, 0.5, COL.fire, true);
    sfx("shell"); this.shake(0.6);
    // a waiting bird is scared off (never the one in the launcher)
    const q = this.queue.pop();
    if (q) { const bx = f.ox + q.x; tC.set(birdOf(q.id).col[0]); this.feath.burst(bx, 0.6, 0.5, 12, 4, 1.4, 0.45, tC, { grav: 1.4, drag: 1.4, spin: 3, up: 0.9 }); this.putRig(q.rig, q.id); this.emit({ type: "toast", text: `${birdOf(q.id).name} was scared out of the nest!`, tone: "bad" }); }
  }

  // ---------------------------------------------------------------- coins, hearts, score
  private addCoins(n: number) { if (n <= 0) return; this.coins += n; this.stageCoins += n; this.opts.onCoins(this.coins); }
  private dropCoins(x: number, y: number, n: number) {
    n = Math.round(n * (this.double ? 2 : 1)); if (n <= 0) return;
    this.addCoins(n);
    const vis = Math.min(8, Math.ceil(n / 3));
    for (let k = 0; k < vis; k++) { const c = this.coinsFly.find((q) => !q.on); if (!c) break; c.on = true; c.heart = false; c.x = x; c.y = y; c.z = 0.4; c.vx = (Math.random() - 0.5) * 4; c.vy = 4 + Math.random() * 3; c.vz = (Math.random() - 0.2) * 2; c.t = 0; c.v = 0; }
    sfx(n > 6 ? "coins" : "coin", { pan: this.panOf(x), gap: 0.06 });
  }
  private flyHeart(x: number, y: number) {
    const c = this.coinsFly.find((q) => !q.on); if (c) { c.on = true; c.heart = true; c.x = x; c.y = y; c.z = 0.4; c.vx = 0; c.vy = 3; c.vz = 0; c.t = 0; c.v = 0; }
    if (this.hearts < this.heartCap) { this.hearts++; this.opts.onHearts(this.hearts); this.pop(x, y + 1, "+1 heart", "#FF7A9A", true); } else { this.addCoins(25); this.pop(x, y + 1, "+25", "#FFE07A", true); }
    sfx("heart");
  }
  private addScore(n: number, x: number, y: number, col: string, big: boolean) { this.score += n; this.pop(x, y, String(n), col, big); }
  private pop(x: number, y: number, text: string, color: string, big: boolean) { const p = this.pops.find((q) => !q.on) ?? this.pops[0]; p.on = true; p.x = x; p.y = y; p.z = 0.5; p.t = 0; p.text = text; p.color = color; p.big = big; }
  private panOf(x: number) { tV.set(x, 2, 0).project(this.camera); return clamp(tV.x, -1, 1) * 0.8; }
  private shake(k: number) { this.shakeK = Math.min(1.2, Math.max(this.shakeK, k)); }

  // ---------------------------------------------------------------- the autopilot (tests and clips)
  private botAim(rdt: number) {
    this.botT += rdt; if (this.botT < 0.9 || this.mode !== "aim") return;
    this.botT = 0;
    const f = this.fort!; const m = f.bp.mission;
    const targets = f.ps.filter((p) => p.alive && p.b && (m === "topple" ? p.kind === "crown" : m === "rescue" ? p.p.role === "cage" && f.ps.some((e) => e.kind === "egg" && e.alive && e.p.tag === p.p.tag) : m === "duel" ? p.p.foe === "gunner" : m === "airship" ? p.kind === "balloon" : m === "vault" ? p.p.role === "gold" : m === "boss" ? p.kind === "weak" : p.kind === "foe"));
    const pool = targets.length ? targets : f.ps.filter((p) => p.alive && p.b && p.kind === "foe");
    if (!pool.length) { this.pullX = -2.2; this.pullY = -1.2; this.release(); return; }
    pool.sort((a, b) => a.b!.x - b.b!.x);
    // try the nearest targets first (a little shuffled), every power and both arcs; take the first clear shot
    const order = pool.slice(0, 4); if (order.length > 1 && Math.random() < 0.35) order.push(order.shift()!);
    // what it already shot at (and what did not do the job) waits at the back
    if (this.botFort !== f) { this.botFort = f; this.botTried.length = 0; }
    const tried = (q: PS) => this.botTried.reduce((n, b) => n + (b === q.b ? 1 : 0), 0);
    // no clear line to a target? then knock whatever covers it (the nearest blocks just above or in front of it)
    for (const tp of pool.slice(0, 3)) {
      const tb = tp.b!;
      const covers = f.ps.filter((q) => q.alive && q.b && q.kind === "block" && q.b.x < tb.x + 1.2 && q.b.x > tb.x - 2.6 && q.b.y > tb.y - 0.6 && q.b.y < tb.y + 3)
        .sort((a, b) => Math.hypot(a.b!.x - tb.x, a.b!.y - tb.y) - Math.hypot(b.b!.x - tb.x, b.b!.y - tb.y));
      order.push(...covers.slice(0, 3));
    }
    order.sort((a, b) => tried(a) - tried(b));
    const pw = VMAX * this.gunDef.power * (1 + this.up("pull") * 0.03), g = 10 * (this.gunDef.extra === "flat" ? 0.82 : 1);
    let shot: [number, number, Body] | null = null, lob: [number, number, Body] | null = null;
    const solve = (dx: number, dy: number, v: number, sgn: number) => { const disc = v ** 4 - g * (g * dx * dx + 2 * dy * v * v); return disc < 0 ? NaN : Math.atan((v * v + sgn * Math.sqrt(disc)) / (g * dx)); };
    // where a piece will be T seconds from now: airship balloons and their crews follow their airship's sway
    // (kinematic bodies carry no velocity between steps), anything else goes on as it moves
    const t0 = this.time - Math.max(0, f.t0);
    const ahead = (tp: PS, T: number, out: [number, number]) => {
      const b = tp.b!, tag = tp.kind === "balloon" ? tp.p.tag : tp.ride;
      const a = tag >= 0 ? f.bp.airships.find((q) => q.tag === tag) : undefined;
      if (a) { const t1 = t0 + T; out[0] = a.x + Math.sin(t1 * a.sp + a.ph) * a.ax + (tp.kind === "balloon" ? 0 : tp.rdx); out[1] = a.y + Math.sin(t1 * a.sp * 1.3 + a.ph) * a.ay + (b.y - (a.y + Math.sin(t0 * a.sp * 1.3 + a.ph) * a.ay)); return; }
      out[0] = b.x + b.vx * T; out[1] = b.y + b.vy * T;
    };
    const at: [number, number] = [0, 0];
    // height of a dragged arc where it reaches x = tx (linear drag k, as the birds have)
    const dragY = (th: number, v: number, sx: number, sy: number, tx: number) => {
      const vx = v * Math.cos(th), vy = v * Math.sin(th), q = 1 - ((tx - sx) * BIRD_DRAG) / vx; if (q <= 0) return NaN;
      const t = -Math.log(q) / BIRD_DRAG, e = 1 - q; return sy + ((vy + g / BIRD_DRAG) * e) / BIRD_DRAG - (g * t) / BIRD_DRAG;
    };
    for (const tp of order) {
      const t = tp.b!;
      for (const frac of [0.9, 1, 0.82, 0.75, 0.68]) {
        const v = pw * frac, len = MAX_PULL * frac;
        for (const sgn of [-1, 1]) {
          // the bird leaves from where it was pulled back to, not from the pouch; and a moving target (the boss walks,
          // airships sway) is led: aim where it will be when the bird gets there
          let tx = t.x, ty = t.y, sx = 0.2, sy = POUCH_Y, th = solve(tx - sx, ty - sy, v, sgn);
          for (let k = 0; k < 3 && !isNaN(th); k++) {
            sx = 0.2 - Math.cos(th) * len; sy = POUCH_Y + 0.1 - Math.sin(th) * len;
            const q = 1 - ((tx - sx) * BIRD_DRAG) / Math.max(1, v * Math.cos(th)), T = q > 0 ? -Math.log(q) / BIRD_DRAG : 4; ahead(tp, T, at); tx = at[0]; ty = at[1];
            th = solve(tx - sx, ty - sy, v, sgn);
            // birds feel a little air drag: nudge the angle until the dragged arc meets the target
            for (let j = 0; j < 2 && !isNaN(th); j++) { const e = dragY(th, v, sx, sy, tx) - ty, e2 = dragY(th + 0.01, v, sx, sy, tx) - ty; if (isNaN(e) || isNaN(e2) || Math.abs(e2 - e) < 1e-4) break; th -= (e * 0.01) / (e2 - e); }
          }
          if (isNaN(th) || th > 1.35 || th < -0.4) continue;
          if (this.pathClear(v * Math.cos(th), v * Math.sin(th), g, t, tx, ty, 0.2 - Math.cos(th) * len, POUCH_Y + 0.1 - Math.sin(th) * len)) { shot = [th, frac, t]; break; }
          if (!lob && sgn === 1) lob = [th, frac, t];
        }
        if (shot) break;
      }
      if (shot) break;
    }
    const [th, frac, t] = shot ?? lob ?? [0.7, 1, pool[0].b!];
    this.botTried.push(t);
    const len = MAX_PULL * frac;
    this.pullX = -Math.cos(th) * len; this.pullY = -Math.sin(th) * len;
    this.release();
    this.botTrickAt = t.x - 2.5;
  }
  private pathClear(vx: number, vy: number, g: number, target: Body, tx = target.x, ty = target.y, sx = 0.2, sy = POUCH_Y) {
    const f = this.fort!, near = target.bound + 0.3, dt = 0.3 / Math.max(8, Math.hypot(vx, vy)); // a sample every 0.3 units: thin planks count
    for (let tt = 0.05; tt < 4; tt += dt) {
      const e = (1 - Math.exp(-BIRD_DRAG * tt)) / BIRD_DRAG, x = sx + vx * e, y = sy + (vy + g / BIRD_DRAG) * e - (g * tt) / BIRD_DRAG;
      if (y < 0 || x > 60) return false;
      // the bird is fat: test its middle and its edges against everything, ledges included, before calling it a hit
      // (a plank lying on the target blocks a lob); airship decks sway slowly and block like walls; only the boss's
      // hull moves on too fast to count
      for (let k = 0; k < 3; k++) { const b = f.world.at(x, y + (k - 1) * 0.3); if (b && b !== target && b !== f.hull?.b) return false; }
      if (Math.hypot(x - tx, y - ty) < near) return true;
    }
    return false;
  }
  private botTrick() {
    const fl = this.flyers.find((q) => q.on && (q.kind === "bird" || q.kind === "bomb") && !q.used); if (!fl || !fl.b) return;
    const id = fl.bird?.id;
    if (id === "pip" || id === "boomba") { if (id === "boomba" && fl.firstHitT >= 0 && fl.t - fl.firstHitT > 0.15) this.trick(); return; }
    if (this.botTrickAt > -99 && fl.b.x > this.botTrickAt - (id === "gulp" ? 1.5 : id === "rang" ? -4 : 0)) { this.trick(); this.botTrickAt = -999; }
  }

  // ---------------------------------------------------------------- visuals
  /** copy every body into its mesh */
  private syncAll() {
    for (const f of [this.old, this.fort]) {
      if (!f) continue;
      const ox = f.ox;
      for (const p of f.ps) {
        const b = p.b;
        if (p.kind === "block") {
          if (!p.alive || !b || p.slot < 0 || !p.set) continue;
          const s = this.sets.get(p.set)!;
          tM.compose(tV.set(b.x + ox, b.y, 0), tQ.setFromEuler(tE.set(0, 0, b.a)), tS.set(p.p.hw * 2, p.p.hh * 2, p.p.depth));
          s.mesh.setMatrixAt(p.slot, tM);
          const crack = b.maxHp > 0 ? clamp(1 - b.hp / b.maxHp, 0, 1) : 0;
          s.fx.setXYZW(p.slot, crack, p.flash, p.frozen > 0 ? Math.min(1, p.frozen) : 0, p.seed);
          continue;
        }
        if (!p.obj || !b) continue;
        p.obj.position.set(b.x + ox, b.y, 0);
        if (p.kind === "foe") {
          // upright, wobbling with the physics spin; a tumble spins it
          const spin = b.w; p.tilt = clamp(p.tilt + spin * 0.004 - p.tilt * 0.06, -0.8, 0.8);
          p.obj.position.y = b.y;
        } else if (p.kind === "egg" || p.kind === "crown" || p.kind === "gondola" || p.kind === "ledge") p.obj.rotation.z = b.a;
      }
      for (const s of this.sets.values()) { s.mesh.instanceMatrix.needsUpdate = true; s.fx.needsUpdate = true; }
      if (f.boss && f.hull?.b) { f.boss.root.position.set(f.hull.b.x + ox, f.hull.b.y, 0); }
    }
    // flyers
    const f = this.fort; if (!f) return;
    for (const fl of this.flyers) {
      if (!fl.on || !fl.b) continue;
      const b = fl.b;
      if (fl.rig) {
        fl.rig.root.position.set(b.x + f.ox, b.y, 0);
        const sp = Math.hypot(b.vx, b.vy);
        if (fl.hits === 0 && sp > 2) { fl.rig.root.rotation.set(0, -0.45, Math.atan2(b.vy, b.vx)); }
        else { fl.rig.root.rotation.set(0, -0.45, b.a); }
      }
      if (fl.mesh) { fl.mesh.position.set(b.x + f.ox, b.y, 0); fl.mesh.rotation.z = b.a; if (fl.kind === "pellet" || fl.kind === "spark") fl.mesh.scale.setScalar(fl.kind === "spark" ? 1 : 1); }
    }
  }
  private animate(rdt: number, dt: number) {
    const f = this.fort, t = this.time;
    // block flashes fade, frozen thaws
    for (const ff of [this.old, f]) if (ff) for (const p of ff.ps) { if (p.flash > 0) p.flash = Math.max(0, p.flash - rdt * 4); }
    if (f) {
      const ox = f.ox;
      for (const p of f.ps) {
        if (!p.alive) { if (p.kind === "egg" && p.obj && p.obj.userData.rise > 0) { p.obj.userData.rise -= rdt; p.obj.position.y += rdt * 5; p.obj.position.x -= rdt * 6; p.obj.rotation.y += rdt * 6; if (p.obj.userData.rise <= 0) p.obj.visible = false; } continue; }
        if (p.kind === "foe" && p.foe && p.b) {
          p.hurt = Math.max(0, p.hurt - rdt * 1.6); p.laugh = Math.max(0, p.laugh - rdt);
          const bird = this.flyers.find((q) => q.on && q.b);
          const look = bird && bird.b ? clamp((bird.b.y - p.b.y) * 0.1, -0.6, 0.6) : Math.sin(t * 0.5 + p.ph) * 0.3;
          p.look = lerp(p.look, look, rdt * 3);
          const sq = 1 - p.hurt * 0.18 + Math.sin(t * 8 + p.ph) * 0.0;
          p.foe.pose(t, p.hurt, Math.min(1, p.laugh), p.look, sq, p.tilt + (p.burn > 0 ? Math.sin(t * 30) * 0.1 : 0), p.ph);
          if (p.burn > 0 && Math.random() < 0.3) this.glow.spawn(p.b.x + ox + (Math.random() - 0.5) * 0.4, p.b.y + 0.4, 0.2, 0, 2, 0, 0.4, 0.5, COL.fire);
          if (p.frozen > 0 && Math.random() < 0.08) this.spark.spawn(p.b.x + ox, p.b.y + 0.5, 0.3, 0, 0.5, 0, 0.5, 0.25, COL.ice);
        } else if (p.kind === "block" && p.b) {
          if (p.burn > 0 && Math.random() < 0.4) { this.glow.spawn(p.b.x + ox + (Math.random() - 0.5) * p.p.hw * 2, p.b.y + p.p.hh, 0.3, 0, 2.5, 0, 0.45, 0.7, COL.fire); if (Math.random() < 0.3) this.fx.spawn(p.b.x + ox, p.b.y + p.p.hh + 0.5, 0, 0, 1.6, 0, 1.2, 0.8, COL.dark, { grow: 1.5, alpha: 0.5 }); }
        } else if (p.kind === "gondola" && p.obj) { const pr = p.obj.getObjectByName("prop"); if (pr) pr.rotation.x += rdt * 20; }
        else if ((p.kind === "coinb" || p.kind === "heartb") && p.obj) p.obj.rotation.y = Math.sin(t * 1.2 + p.ph) * 0.4;
        else if (p.kind === "egg" && p.obj) { if (Math.random() < 0.04 && p.b) this.glow.spawn(p.b.x + ox, p.b.y, 0.3, 0, 0.6, 0, 0.8, 0.6, tC.set("#8AF2FF")); }
      }
      if (f.boss && f.hull) { f.bossHurt = Math.max(0, f.bossHurt - rdt * 2); f.boss.pose(t, f.hull.b ? f.hull.b.vx : 0, f.bossHurt, f.bossHp < f.bossMax * 0.35 ? 1 : 0); }
      // the launcher and the birds waiting their turn
      if (this.gunRig) {
        const L = this.loaded;
        const pull = this.mode === "aim" ? Math.hypot(this.pullX, this.pullY) : 0;
        let bx = this.pullX, by = POUCH_Y + this.pullY;
        if (this.mode !== "aim") { bx = 0; by = POUCH_Y; }
        const aim = pull > 0.05 ? Math.atan2(-this.pullY, -this.pullX) : 0.35;
        this.gunFire = Math.max(0, this.gunFire - rdt * 3);
        // the bands spring back with a wobble after a shot
        const wob = this.gunFire > 0 ? Math.sin(this.gunFire * 30) * this.gunFire * 0.4 : 0;
        this.gunRig.pose(bx + wob, by, aim, t, this.gunFire);
        if (L) {
          const def = birdOf(L.id);
          const k = ease(this.loadT), qx = -1.6, sx = lerp(qx, bx, k), sy = lerp(def.r * 0.95, by, k) + Math.sin(k * Math.PI) * 1.4;
          L.rig.root.visible = this.mode === "aim" || this.mode === "intro" || this.mode === "settle" || this.mode === "fly" || this.mode === "travel";
          L.rig.root.position.set(ox + sx, sy, 0.0);
          L.rig.root.rotation.set(0, -0.5, pull > 0.05 ? aim * 0.6 : 0);
          L.rig.pose(t, this.loadT < 1 ? 0.3 + this.loadT * 4 : 0.25, 1, pull > 0.05 ? 1 - this.pullPower * 0.18 : 1);
          if (this.bombLoaded) L.rig.root.visible = false;
        }
        if (this.bombMesh) { this.bombMesh.position.set(ox + bx, by, 0); this.bombMesh.rotation.z = t * 0.5; }
      }
      this.queue.forEach((q, k) => {
        const def = birdOf(q.id); q.hop = Math.max(0, q.hop - rdt);
        const hop = Math.abs(Math.sin(t * 3 + q.ph)) * (Math.sin(t * 0.7 + k) > 0.6 ? 0.35 : 0.04) + (q.hop > 0 ? Math.abs(Math.sin(q.hop * 9)) * 0.8 : 0);
        const tx = -1.6 - k * 1.05; q.x = lerp(q.x, tx, Math.min(1, rdt * 4));
        q.rig.root.visible = true;
        q.rig.root.position.set(ox + q.x, def.r * 0.95 + hop, 0.45);
        q.rig.root.rotation.set(0, -0.35 + Math.sin(t * 0.6 + q.ph) * 0.25, 0);
        q.rig.pose(t, hop > 0.1 ? t * 3 : 0.25, 1, 1 - hop * 0.12);
      });
      // flying birds flap and leave a trail
      for (const fl of this.flyers) {
        if (!fl.on || !fl.b) continue;
        const b = fl.b, sp = Math.hypot(b.vx, b.vy);
        if (fl.rig) { fl.rig.pose(t, fl.hits ? 0.25 : t * (fl.giant ? 4 : 7), fl.hits > 0 && sp < 3 ? 0.4 : 1, fl.hits === 0 ? 1 + Math.min(0.25, sp * 0.008) : 1, fl.giant ? b.r / (fl.bird?.r ?? 1) : 1); }
        fl.trailT -= dt;
        if (fl.trailT <= 0 && sp > 4 && fl.hits < 2) {
          fl.trailT = 0.035;
          if (fl.fire) this.glow.spawn(b.x + ox, b.y, 0, -b.vx * 0.05, -b.vy * 0.05, 0, 0.45, b.r * 2.2, COL.fire, { grow: -0.5 });
          else if (fl.kind === "bird") this.fx.spawn(b.x + ox, b.y, 0, 0, 0.2, 0, 0.9, b.r * 0.9, tC.set(this.gunDef.trail), { grow: 0.8, alpha: 0.55 });
          else if (fl.kind === "bomb" || fl.kind === "mini") this.glow.spawn(b.x + ox, b.y + 0.3, 0, 0, 0.3, 0, 0.3, 0.4, COL.warn);
          if (fl.drill > 0) this.spark.spawn(b.x + ox, b.y, 0, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 0, 0.3, 0.3, COL.white);
          if (fl.boostT === -2) this.glow.spawn(b.x + ox, b.y, 0, 0, 0, 0, 0.3, b.r * 1.5, tC.set("#8AF2E0"));
        }
      }
      // enemy shells
      for (const s of this.shells) {
        if (!s.on) continue;
        s.t += dt; const k = Math.min(1, s.t / s.dur);
        const x = lerp(s.x0, s.x1, k), y = lerp(s.y0, s.y1, k) + (s.kind === "beam" ? 0 : Math.sin(k * Math.PI) * (s.kind === "bomb" ? 9 : 6));
        if (s.kind === "beam") { if (Math.random() < 0.7) this.bolts.add(s.x0 + ox, s.y0, x + ox, y, tC.set("#FF5A8A"), 0.12); }
        else { s.mesh.position.set(x + ox, y, 0.3); s.mesh.rotation.z += dt * 8; if (Math.random() < 0.5) this.fx.spawn(x + ox, y, 0.3, 0, 0.3, 0, 0.6, 0.5, COL.smoke, { grow: 1, alpha: 0.5 }); }
        if (k >= 1) this.shellLand(s);
      }
    }
    // coins jump out, hang a moment, then fly to the coin counter
    let ci = 0, hi = 0;
    for (const c of this.coinsFly) {
      if (!c.on) continue;
      c.t += rdt;
      if (c.t < (this.magnet ? 0.25 : 0.5)) { c.vy -= 14 * rdt; c.x += c.vx * rdt; c.y += c.vy * rdt; c.z += c.vz * rdt; }
      else {
        // home on a point in front of the camera, top left
        tV.set(-0.85, 0.85, 0.5).unproject(this.camera); tV2.copy(tV).sub(this.camera.position).normalize().multiplyScalar(6).add(this.camera.position);
        c.v = Math.min(60, c.v + rdt * 90); const dx = tV2.x - c.x, dy = tV2.y - c.y, dz = tV2.z - c.z, d = Math.hypot(dx, dy, dz);
        if (d < 0.6 || c.t > 2.4) { c.on = false; if (!c.heart) sfx("tick", { gap: 0.04, rate: 1.2 + Math.random() * 0.3 }); continue; }
        const s = Math.min(1, (c.v * rdt) / d); c.x += dx * s; c.y += dy * s; c.z += dz * s;
      }
      if (c.heart) { if (hi < 8) { tM.compose(tV.set(c.x, c.y, c.z), tQ.setFromEuler(tE.set(0, t * 4, 0)), tS.setScalar(0.7)); this.heartMesh.setMatrixAt(hi++, tM); } }
      else if (ci < 90) { tM.compose(tV.set(c.x, c.y, c.z), tQ.setFromEuler(tE.set(0, t * 6 + ci, 0)), tS.setScalar(0.85)); this.coinMesh.setMatrixAt(ci++, tM); }
    }
    for (let i = ci; i < 90; i++) this.coinMesh.setMatrixAt(i, HIDE);
    for (let i = hi; i < 8; i++) this.heartMesh.setMatrixAt(i, HIDE);
    this.coinMesh.instanceMatrix.needsUpdate = true; this.heartMesh.instanceMatrix.needsUpdate = true;
    this.updateDots();
  }
  /** the dotted flight path while you pull (longer with Eagle Eye) */
  private updateDots() {
    const f = this.fort, on = this.mode === "aim" && f && Math.hypot(this.pullX, this.pullY) > 0.3;
    if (!on || !f) { for (let i = 0; i < 60; i++) this.dots.setMatrixAt(i, HIDE); this.dots.instanceMatrix.needsUpdate = true; return; }
    const len = Math.hypot(this.pullX, this.pullY), pw = this.gunDef.power * (1 + this.up("pull") * 0.03);
    const v = VMAX * pw * (len / MAX_PULL), dx = -this.pullX / len, dy = -this.pullY / len, g = 10 * (this.gunDef.extra === "flat" ? 0.82 : 1);
    const full = this.aimShots > 0, n = full ? 60 : 16, step = full ? 0.055 : 0.07;
    let x = this.pullX * 0.9, y = POUCH_Y + this.pullY * 0.9; const vx = dx * v; let vy = dy * v;
    for (let i = 0; i < 60; i++) {
      if (i >= n || y < -0.2) { this.dots.setMatrixAt(i, HIDE); continue; }
      x += vx * step; y += vy * step - 0.5 * g * step * step; vy -= g * step;
      const s = (full ? 1 : 1 - i / n) * (0.7 + 0.3 * Math.sin(this.time * 10 - i * 0.6));
      tM.compose(tV.set(x + f.ox, y, 0), tQ.identity(), tS.setScalar(Math.max(0.05, s))); this.dots.setMatrixAt(i, tM);
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the camera
  private addFit(x: number, y: number, z = 0) { if (this.fitN < this.fitPts.length) this.fitPts[this.fitN++].set(x, y, z); }
  /** place the camera at yaw / pitch around `look` far enough back that every fit point is on screen, then slide the
   *  view so the points sit in the middle of the free space (between the HUD bands) and pull in again */
  private solveFit(look: THREE.Vector3, yaw: number, pitch: number, out: THREE.Vector3, mx = 0.84, myTop = 0.7, myBot = 0.86, cyT = (myTop - myBot) / 2) {
    const cam = this.camera;
    const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    const keepPos = tV2.copy(cam.position), keepQ = tQ.copy(cam.quaternion);
    const place = (d: number) => { cam.position.set(look.x + dx * d, look.y + dy * d, look.z + dz * d); cam.lookAt(look); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); };
    let hi = 260;
    for (let pass = 0; pass < 4; pass++) {
      let lo = 4; hi = 260;
      for (let it = 0; it < 12; it++) {
        const d = (lo + hi) / 2; place(d);
        let ok = true;
        for (let i = 0; i < this.fitN; i++) { tV.copy(this.fitPts[i]).project(cam); if (tV.z > 1 || Math.abs(tV.x) > mx || tV.y > myTop || tV.y < -myBot) { ok = false; break; } }
        if (ok) hi = d; else lo = d;
      }
      if (pass === 3 || this.fitN < 2) break;
      // where the points ended up: shift the look so their box is centred in the free space
      place(hi);
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (let i = 0; i < this.fitN; i++) { tV.copy(this.fitPts[i]).project(cam); x0 = Math.min(x0, tV.x); x1 = Math.max(x1, tV.x); y0 = Math.min(y0, tV.y); y1 = Math.max(y1, tV.y); }
      const halfH = hi * Math.tan((cam.fov * Math.PI) / 360), halfW = halfH * cam.aspect;
      const sx = ((x0 + x1) / 2) * halfW * 0.85, sy = ((y0 + y1) / 2 - cyT) * halfH * 0.85;
      if (Math.abs(sx) < 0.02 * hi && Math.abs(sy) < 0.02 * hi) break;
      tV.set(1, 0, 0).applyQuaternion(cam.quaternion); look.addScaledVector(tV, sx);
      tV.set(0, 1, 0).applyQuaternion(cam.quaternion); look.addScaledVector(tV, sy);
    }
    out.set(look.x + dx * hi, look.y + dy * hi, look.z + dz * hi);
    cam.position.copy(keepPos); cam.quaternion.copy(keepQ); cam.updateMatrixWorld(true);
  }
  private snapCamera() { this.updateCamera(0, true); }
  private updateCamera(rdt: number, snap = false) {
    const cam = this.camera, f = this.fort;
    if (this.camHold) { cam.position.set(this.camHold.x, this.camHold.y, this.camHold.z); cam.lookAt(this.camHold.lx, this.camHold.ly, this.camHold.lz); return; }
    if (!f) return;
    const ox = f.ox, P = this.portrait, bp = f.bp, top = Math.min(bp.top + 1.5, 16);
    this.fitN = 0;
    let yaw = P ? -0.55 : -0.24, pitch = P ? 0.2 : 0.15, k = 3.2;
    const look = this.tLook;
    let cy: number | undefined;
    const fortBox = () => { this.addFit(ox + bp.x0 - 1, -0.3); this.addFit(ox + bp.x1 + 1, -0.3); this.addFit(ox + bp.x0 - 1, top); this.addFit(ox + bp.x1 + 1, top); };
    const nest = () => { this.addFit(ox - 3.6, -0.2); this.addFit(ox + 2, POUCH_Y + 2.6); this.addFit(ox - 3.6, POUCH_Y + 2.6); };
    switch (this.mode) {
      case "attract": {
        const a = this.time * 0.08; yaw = -0.5 + Math.sin(a) * 0.35; pitch = 0.16 + Math.sin(a * 0.7) * 0.05; k = 1.2;
        // tall screens: just the fort, in the gap between the title and the stage card
        if (P) { fortBox(); look.set(ox + (bp.x0 + bp.x1) / 2, top * 0.4, 0); cy = 0.22; yaw = -0.35 + Math.sin(a) * 0.3; }
        else { nest(); fortBox(); look.set(ox + (bp.x0 + bp.x1) / 2 - 8, top * 0.4, 0); }
        break;
      }
      case "intro": {
        // a sweep along the fort, then back to the nest
        const t = this.modeT / 3.0;
        if (t < 0.55) { yaw = lerp(0.55, 0.15, t / 0.55); pitch = 0.1; fortBox(); look.set(ox + (bp.x0 + bp.x1) / 2, top * 0.42, 0); k = 2; }
        else { nest(); fortBox(); look.set(ox + (bp.x1 + 0) / 2 - 3, top * 0.4, 0); k = 2.4; }
        break;
      }
      case "aim": case "failed": {
        nest(); fortBox();
        look.set(ox + (bp.x1 - 3.6) / 2, Math.max(3.2, top * 0.42), 0);
        // tall screens: from behind the launcher, looking down the lane: the nest low, the fort up the screen
        if (P && !this.peek) { yaw = -1.16; pitch = 0.22; cy = -0.08; }
        if (this.drag.on || this.pullPower > 0.1) { k = 2; }
        // a low camera: the battle line sits low and the land and sky fill the frame above it
        if (!P) { pitch = 0.07; cy = -0.16; }
        break;
      }
      case "fly": case "settle": {
        const fl = this.flyers.find((q) => q.on && q.b && (q.kind === "bird" || q.kind === "bomb"));
        if (fl && fl.b && this.mode === "fly") {
          const b = fl.b, bx = b.x + ox;
          this.addFit(bx - 3, b.y - 3); this.addFit(bx + 6, b.y + 3);
          if (b.x > bp.x0 - 14) fortBox(); else { this.addFit(bx + 12, Math.max(-0.3, b.y - 6)); this.addFit(ox - 2, 0); }
          look.set(bx + 4 + b.vx * 0.12, Math.max(2, b.y * 0.75 + 1), 0); yaw = P ? -0.42 : -0.3; pitch = P ? 0.16 : 0.12; k = 4.5;
        } else {
          fortBox(); look.set(ox + (bp.x0 + bp.x1) / 2, top * 0.42, 0); yaw = P ? -0.3 : -0.12; k = 2.2;
          if (this.finalBlow && this.slowT > 0) { this.fitN = 0; this.addFit(ox + this.lastKill.x - 3, this.lastKill.y - 2); this.addFit(ox + this.lastKill.x + 3, this.lastKill.y + 2.5); look.set(ox + this.lastKill.x, this.lastKill.y + 0.3, 0); yaw = 0.25; pitch = 0.08; k = 3.5; }
        }
        break;
      }
      case "cleared": { fortBox(); nest(); look.set(ox + (bp.x0 + bp.x1) / 2 - 6, top * 0.4, 0); yaw = -0.35 + Math.sin(this.modeT * 0.4) * 0.1; pitch = 0.14; k = 1.6; break; }
      case "stageclear": { const a = this.modeT * 0.25; fortBox(); look.set(ox + (bp.x0 + bp.x1) / 2, top * 0.5, 0); yaw = -0.5 + a; pitch = 0.18 + this.modeT * 0.03; k = 1.4; break; }
      case "travel": {
        // the camera swoops from the old fort to the new one: up, along the valley, and down to the nest
        const t = ease(Math.min(1, this.travel.t / this.travel.dur)), mid = Math.sin(t * Math.PI);
        const x = lerp(this.travel.from + 22, this.travel.to + 8, t);
        look.set(x, 4 + mid * 5, 0);
        this.addFit(x - 18, -0.5); this.addFit(x + 18, -0.5); this.addFit(x - 18, 8 + mid * 6); this.addFit(x + 18, 8 + mid * 6);
        yaw = lerp(-0.3, P ? -0.55 : -0.24, t) + mid * 0.35; pitch = 0.12 + mid * 0.22; k = 5;
        break;
      }
    }
    this.solveFit(look, yaw, pitch, this.tPos, P ? 0.86 : 0.84, P ? 0.6 : 0.62, P ? 0.72 : 0.7, cy);
    const a = snap ? 1 : 1 - Math.exp(-k * rdt);
    this.camLook.lerp(look, a); this.camPos.lerp(this.tPos, a);
    cam.position.copy(this.camPos);
    if (this.shakeK > 0) { this.shakeK = Math.max(0, this.shakeK - rdt * 2.2); const s = this.shakeK * this.shakeK * 0.5; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; }
    cam.lookAt(this.camLook);
    // the sun follows the action so shadows stay sharp where you look
    this.sun.target.position.set(this.camLook.x, 0, 0); this.sun.position.set(this.camLook.x - 14, 26, 22);
  }

  // ---------------------------------------------------------------- overlay: score pops and the boss bar over the machine
  private drawOverlay(rdt: number) {
    const g = this.ctx2, W = this.overlay.width, H = this.overlay.height, d = this.dpr;
    g.clearRect(0, 0, W, H);
    if (this.noOverlay) return;
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const p of this.pops) {
      if (!p.on) continue;
      p.t += rdt; if (p.t > 1.2) { p.on = false; continue; }
      tV.set(p.x, p.y + p.t * 1.2, p.z).project(this.camera); if (tV.z > 1) continue;
      const x = (tV.x * 0.5 + 0.5) * W, y = (-tV.y * 0.5 + 0.5) * H, a = p.t < 0.15 ? p.t / 0.15 : 1 - Math.max(0, p.t - 0.7) / 0.5;
      const s = (p.big ? 22 : 15) * d * (p.t < 0.12 ? 0.6 + p.t * 3.3 : 1);
      g.globalAlpha = clamp(a, 0, 1); g.font = `${s}px ${this.font}`; g.lineWidth = s * 0.22; g.strokeStyle = "rgba(20,16,40,.75)"; g.strokeText(p.text, x, y); g.fillStyle = p.color; g.fillText(p.text, x, y);
    }
    g.globalAlpha = 1;
    // the pull power and angle next to the bird
    if (this.mode === "aim" && this.pullPower > 0.1 && this.fort) {
      tV.set(this.fort.ox + this.pullX, POUCH_Y + this.pullY + 1.2, 0).project(this.camera);
      const x = (tV.x * 0.5 + 0.5) * W, y = (-tV.y * 0.5 + 0.5) * H, pw = Math.round(this.pullPower * 100), ang = Math.round((Math.atan2(-this.pullY, -this.pullX) * 180) / Math.PI);
      g.font = `${13 * d}px ${this.font}`; g.lineWidth = 4 * d; g.strokeStyle = "rgba(20,16,40,.7)"; const tx = `${pw}%  ${ang}°`; g.strokeText(tx, x, y); g.fillStyle = "#FFFFFF"; g.fillText(tx, x, y);
    }
  }
  private pushHud() {
    const f = this.fort, p = this.plan; if (!p) return;
    const g = this.goal(), fl = this.flyers.find((q) => q.on && (q.kind === "bird" || q.kind === "bomb") && !q.used);
    this.opts.onHud({
      mode: this.mode, stage: this.stage, label: p.label, name: p.name, land: p.land.name, fortI: this.fortI, forts: p.forts.length, fortName: p.forts[this.fortI]?.name ?? "", mission: p.forts[this.fortI]?.mission ?? "siege",
      queue: this.queue.map((q) => q.id), loaded: this.loaded?.id ?? null, bomb: this.bombLoaded, score: this.score, goalDone: g.done, goalTotal: g.total, goalText: g.text,
      bossHp: f && f.boss ? f.bossHp / Math.max(1, f.bossMax) : -1, bossName: f?.bp.boss?.name ?? "", trick: fl ? (fl.kind === "bomb" ? "Blow it up" : fl.bird!.trick.split(":")[0]) : "", canTrick: !!fl && this.mode === "fly" && (fl.kind === "bomb" || fl.bird!.id !== "pip"),
      armed: [...this.armed], shield: this.shield, magnet: this.magnet, double: this.double, aimShots: this.aimShots, hearts: this.hearts, shots: this.shotsThisFort, peek: this.peek,
    });
  }
  private flushTotals() { const t = this.tot; if (t.foes || t.forts || t.birds || t.eggs || t.bosses) { this.opts.onTotals?.({ ...t }); t.foes = t.forts = t.birds = t.eggs = t.bosses = 0; } }
  /** home screen: the current fort with a drifting camera, nothing to shoot */
  attract(stage: number, fort: number) { this.quiet = true; this.loadStage(stage, fort, false); this.mode = "attract"; this.modeT = 0; }
  /** from the home screen into play at the same fort: the held banners go out now */
  play() {
    if (this.mode !== "attract") return;
    this.quiet = false; this.mode = "intro"; this.modeT = 0;
    const held = this.held; this.held = [];
    for (const e of held) this.opts.onEvent(e);
    if (this.fort?.boss) sfx("boss", { delay: 0.6 }); else sfx("fort_start", { delay: 0.15 });
    if (held.some((e) => e.type === "newBird")) sfx("new_bird", { delay: 0.8 });
  }
  /** the pause menu's restart: this fort again from the top, no heart lost */
  restartFort() {
    if (!this.plan || this.mode === "attract" || this.mode === "stageclear") return;
    this.clearFort(this.old); this.old = null;
    this.clearFort(this.fort); this.fort = null;
    this.startFort(this.fortI, true);
  }
  /** clips and key art: a calm moment by day or night */
  artMood(night: boolean) { this.scenery.setLand(this.plan.land, night, this.plan.seed); this.applyLook(); const i = this.fortI; this.scenery.ensure(i - 1, null); this.scenery.ensure(i, this.fort?.bp.gorge ?? null); this.scenery.ensure(i + 1, null); }
  dispose() {
    this.stop(); this.gov.dispose(); this.flushTotals();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("pointermove", this.onMove); window.removeEventListener("pointerup", this.onUp); window.removeEventListener("pointercancel", this.onUp);
    this.clearFort(this.old); this.clearFort(this.fort);
    this.scenery.dispose();
    this.fx.dispose(this.scene); this.glow.dispose(this.scene); this.spark.dispose(this.scene); this.feath.dispose(this.scene); this.rings.dispose(this.scene); this.debris.dispose(this.scene); this.bolts.dispose(this.scene); this.weather.dispose(this.scene);
    for (const s of this.sets.values()) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mat.dispose(); s.mesh.dispose(); }
    for (const m of [this.dots, this.coinMesh, this.heartMesh]) { m.geometry.dispose(); m.dispose(); }
    (this.dots.material as THREE.Material).dispose();
    for (const m of Object.values(this.mats)) (m as THREE.Material).dispose();
    this.envTex?.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}
/** a timer that the game can rely on during its life (callbacks check the fort they were made for) */
function setTimeoutSafe(fn: () => void, ms: number) { if (typeof window !== "undefined") window.setTimeout(fn, ms); }
void MISSION; void birdsAt; void ROLE_ID; void MAT_OF;
