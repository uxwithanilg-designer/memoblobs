// Wishwater Isles: the 3D game. A new island every stage, drained of colour by the Rummage Gang's raccoons. Each stage
// is a day of 10–14 phases spread over the island's zones — raider rumbles, junk camps, cage rescues, a floating sky
// obby, fishing off the pier, the snack shack, treasure digs, spy hunts, rebuilding houses, defending the Wish Tree,
// chasing the pearl thief — and the island's junk machine to finish. Win a phase and its zone floods back with colour
// in a glowing wave; you float to the next zone in a wish bubble while the sun crosses the sky. Ten blasters, six
// bombs, eight power-ups, coins, hearts and lives, cinematic cameras for the island fly-over, every bubble trip, every
// phase won, every boss arrival and every boss knocked out, and an autopilot for tests and clips.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { lightFor, type Island, type Light, type Mood } from "./islands";
import { MAX_ZONES, worldUniforms, type WorldUniforms } from "./mat";
import { Terrain, type Zone, type ZoneTag } from "./terrain";
import { Sea } from "./sea";
import { World, type Batch } from "./world";
import { dressIsland, type Landmarks } from "./scenery";
import { HeroRig, type Look, type Pose } from "./hero";
import { Boss } from "./boss";
import { Course, type Piece } from "./obby";
import { Fx, Rings, WeatherFx } from "./fx";
import { glowTex, petalTex, puffTex, ringTex, sparkTex } from "./kit";
import { houseModel } from "./models";
import { rng, stageLabel, stagePlan, type FoeKind, type PhaseKind, type PhasePlan, type StagePlan } from "./stages";
import { POWERS, POWER_COLOR, POWER_SECS, bombCap, bombOf, gunOf, maxHp, type BombDef, type BombId, type Gun, type PowerId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES, type Totals } from "./save";
import { sfx, type WishSfx } from "./sound";

export type Mode = "attract" | "intro" | "travel" | "play" | "clear" | "ko" | "bossIntro" | "bossDown" | "stageEnd";
export type FishState = "idle" | "cast" | "wait" | "bite" | "reel";
export interface Hud {
  mode: Mode; hp: number; hpMax: number; prog: number; progText: string; phaseI: number; phaseN: number; kind: PhaseKind; title: string; hint: string;
  label: string; stageName: string; island: string; powers: { id: PowerId; t: number; max: number }[]; boss: { name: string; hp: number } | null;
  tree: number | null; fish: { state: FishState; tension: number; prog: number } | null; carry: string[]; orders: string[][]; action: string | null; timer: number | null; combo: number; bot: boolean;
}
export type GameEvent =
  | { type: "stage"; n: number; label: string; name: string; island: string; blurb: string }
  | { type: "phase"; i: number; n: number; kind: PhaseKind; title: string; hint: string }
  | { type: "phaseClear"; i: number; n: number; title: string; coins: number }
  | { type: "stageClear"; n: number; label: string; coins: number; life: boolean }
  | { type: "ko"; lives: number }
  | { type: "fail"; text: string }
  | { type: "boss"; name: string }
  | { type: "bossDown"; name: string }
  | { type: "power"; id: PowerId }
  | { type: "toast"; text: string; tone: "good" | "bad" | "info" };
export interface GameOptions {
  stage: number; phase: number; lives: number; coins: number; bombs: number; autoFire: boolean; look: Look; bomb: BombId; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void; onBombs: (n: number) => void;
  onCheckpoint: (stage: number, phase: number) => void; onTotals?: (t: Partial<Totals>) => void;
}

type FK = FoeKind | "spy";
interface FoeDef { model: string; hp: number; speed: number; r: number; dmg: number; range: number; coin: number; fly: number; h: number; a: string; b: string }
const FOE: Record<FK, FoeDef> = {
  scamp: { model: "scamp", hp: 30, speed: 4.6, r: 0.6, dmg: 8, range: 1.7, coin: 2, fly: 0, h: 2, a: "#3A6AC8", b: "#E83A4A" },
  slinger: { model: "slinger", hp: 26, speed: 3.9, r: 0.6, dmg: 7, range: 13, coin: 2, fly: 0, h: 2, a: "#3AA85A", b: "#FFD23A" },
  bruiser: { model: "bruiser", hp: 120, speed: 3.0, r: 1.0, dmg: 13, range: 2.4, coin: 6, fly: 0, h: 3, a: "#C83A3A", b: "#3A3A4A" },
  bomber: { model: "bomber", hp: 34, speed: 3.6, r: 0.65, dmg: 15, range: 12, coin: 3, fly: 0, h: 2.1, a: "#E8A03A", b: "#3A3A4A" },
  kart: { model: "kart", hp: 80, speed: 11, r: 1.3, dmg: 12, range: 2, coin: 5, fly: 0, h: 2, a: "#E85A3A", b: "#FFD23A" },
  glider: { model: "glider", hp: 30, speed: 5.8, r: 1.0, dmg: 9, range: 3, coin: 4, fly: 7, h: 2, a: "#5A6AC8", b: "#FF8A3A" },
  digger: { model: "digger", hp: 44, speed: 5.4, r: 0.6, dmg: 10, range: 1.7, coin: 3, fly: 0, h: 2, a: "#8A6A3A", b: "#FFD23A" },
  thief: { model: "thief", hp: 40, speed: 6.6, r: 0.6, dmg: 0, range: 1.4, coin: 8, fly: 0, h: 2, a: "#5A3A8A", b: "#2A2A3A" },
  patcher: { model: "patcher", hp: 44, speed: 3.9, r: 0.6, dmg: 7, range: 1.7, coin: 3, fly: 0, h: 2, a: "#3A8A8A", b: "#FFB03A" },
  tank: { model: "tank", hp: 520, speed: 2.3, r: 2.3, dmg: 22, range: 21, coin: 25, fly: 0, h: 3.4, a: "#6A7A4A", b: "#8A9A5A" },
  balloon: { model: "balloon", hp: 140, speed: 2.6, r: 2.2, dmg: 18, range: 4, coin: 12, fly: 9, h: 6.5, a: "#E83A4A", b: "#FFFFFF" },
  spy: { model: "spy", hp: 30, speed: 2.0, r: 0.6, dmg: 0, range: 0, coin: 10, fly: 0, h: 2, a: "#B89A6A", b: "#3A3A4A" },
};
const FOE_W: Record<FoeKind, number> = { scamp: 3, slinger: 2, bruiser: 1.1, bomber: 1, kart: 0.7, glider: 0.7, digger: 0.8, thief: 0.5, patcher: 0.6, tank: 0, balloon: 0.3 };
interface Foe {
  on: boolean; i: number; k: FK; d: FoeDef; b: Batch | null; slot: number; x: number; y: number; z: number; vx: number; vz: number; face: number; hp: number; max: number;
  t: number; cd: number; st: number; stun: number; frozen: number; slow: number; hit: number; walk: number; tx: number; tz: number; under: number; loot: number; tag: number; boss: boolean; spd: number; ph: number; ice: boolean;
}
interface Shot { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; dmg: number; foe: boolean; pierce: number; splash: number; home: number; chain: number; lob: boolean; fake: boolean; col: THREE.Color; size: number; last: number; spin: number }
interface Warn { on: boolean; x: number; z: number; r: number; t: number; max: number; dmg: number; kind: number; col: THREE.Color }
interface HBomb { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; def: BombDef; sub: boolean }
type PickKind = "coin" | "gem" | "heart" | "power" | "bombcrate" | "item" | "pearl" | "chest";
interface Pick { on: boolean; kind: PickKind; id: string; b: Batch | null; slot: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; val: number; pw: PowerId; life: number; fly: boolean; ground: number }
interface Vill { on: boolean; b: Batch | null; slot: number; x: number; y: number; z: number; face: number; tx: number; tz: number; t: number; walk: number; st: number; cage: number; order: string[]; speed: number; hx: number; hz: number; cheer: number }
interface Tower { on: boolean; x: number; z: number; hp: number; max: number; slot: number; col: number; spawn: number }
interface Cage { on: boolean; x: number; z: number; hp: number; max: number; slot: number; col: number; vill: number }
interface Spot { on: boolean; x: number; z: number; slot: number; prog: number; steal: number }
interface Scaf { on: boolean; x: number; z: number; ry: number; slot: number; have: number; prog: number; built: boolean; pop: number; house: number; col: number }
interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
interface Critter { b: Batch; slot: number; k: number; x: number; y: number; z: number; cx: number; cz: number; r: number; a: number; sp: number; t: number; h: number }

const CAFE_ITEMS = ["mango", "coconut", "berry", "pineapple", "fish", "icepop"];
const BUILD_ITEMS = ["log", "stone"];
const PICK_MODEL: Record<Exclude<PickKind, "item">, string> = { coin: "coin", gem: "gem", heart: "heart", power: "power", bombcrate: "bombcrate", pearl: "pearl", chest: "chest" };
const ATTACKS: Record<string, string[]> = {
  crab: ["slam", "charge", "summon", "slam"], shredder: ["spin", "charge", "barrage", "spin"], totem: ["slam", "barrage", "summon", "slam"], sub: ["barrage", "charge", "summon", "barrage"],
  thresher: ["spin", "charge", "slam", "spin"], yeti: ["slam", "barrage", "charge", "slam"], magma: ["barrage", "slam", "summon", "barrage"], gumball: ["barrage", "charge", "spin", "barrage"],
  wheel: ["charge", "spin", "summon", "charge"], zeppelin: ["barrage", "summon", "barrage", "slam"], golem: ["slam", "barrage", "summon", "slam"], baron: ["slam", "barrage", "charge", "spin", "summon", "barrage"],
};
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tC = new THREE.Color(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = new THREE.Vector3(), tE = new THREE.Euler();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const C = (h: string) => new THREE.Color(h);
const COL = { white: C("#FFFFFF"), splat: C("#FFF2D8"), coin: C("#FFD23A"), heal: C("#7AFF9A"), hurt: C("#FF5A5A"), dust: C("#E8D8B8"), water: C("#BFF6FF"), ice: C("#9AE8FF"), smoke: C("#8A8090"), fire: C("#FF8A3A"), wave: C("#FFF3A8"), warn: C("#FF4A3A"), goal: C("#7AF2D8"), boss: C("#FF3A6A"), gold: C("#FFE07A"), dirt: C("#B8905A"), magic: C("#C8A8FF") };
const GRAV = 30, HERO_R = 0.5;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  private quality: Quality; private pr: number; private gov: FrameGovernor; phone: boolean; lite: boolean;
  private hemi: THREE.HemisphereLight; private sunL: THREE.DirectionalLight; private amb: THREE.AmbientLight;
  private w = 1; private h = 1; private dpr = 1; private raf = 0; private last = 0; private running = false;
  // world
  plan!: StagePlan; phase!: PhasePlan; isl!: Island; lm!: Landmarks;
  wu: WorldUniforms; terrain: Terrain; sea: Sea; world: World; heroRig: HeroRig; fx: Fx; glow: Fx; spark: Fx; rings: Rings; weather: WeatherFx;
  private shotMesh: THREE.InstancedMesh; private warnMesh: THREE.InstancedMesh; private goalMesh: THREE.InstancedMesh;
  private bubble: THREE.Mesh; private shieldM: THREE.Mesh; private bobber: THREE.Mesh; private carryB: { id: string; slot: number }[] = [];
  course = new Course(); boss: Boss | null = null;
  // state
  mode: Mode = "attract"; stage = 1; phaseI = 0; time = 0; modeT = 0; private slow = 1; private slowT = 0; loaded = -1;
  foes: Foe[] = []; private shots: Shot[] = []; private warns: Warn[] = []; private hbombs: HBomb[] = []; picks: Pick[] = []; vills: Vill[] = []; private pops: Pop[] = []; private critters: Critter[] = [];
  towers: Tower[] = []; cages: Cage[] = []; spots: Spot[] = []; scafs: Scaf[] = [];
  lives = START_LIVES; coins = 0; bombs = 3; prog = 0; phaseT = 0; private spawnT = 0; private grace = 0; private coinAcc = 0; private killsPhase = 0; private combo = 0; private comboT = 0;
  powers: Record<PowerId, number> = { speed: 0, shield: 0, magnet: 0, rapid: 0, giant: 0, spring: 0, double: 0, buddy: 0 };
  private gun: Gun; private bombDef: BombDef; private zoneSlot = new Map<ZoneTag, number>(); private zoneGrow: { slot: number; r0: number; r1: number; t: number; dur: number }[] = [];
  private tankSent = false; private treeHp = 1; private thief = -1; private pearlOut = false; private pearls = 0; private bossI = { on: false, hp: 1, max: 1, x: 0, y: 0, z: 0, face: 0, st: "walk", t: 0, cd: 3, atk: "", n: 0, walk: 0, slam: 0, rage: 0, hurt: 0, tx: 0, tz: 0, vx: 0, vz: 0, spinK: 0, ent: 0 };
  private fish = { st: "idle" as FishState, t: 0, x: 0, z: 0, tension: 0, prog: 0, pull: 0, sx: 0, sy: 0, sz: 0 };
  private orders: number[] = []; private itemT = 0; private buddyA = 0; private buddyCD = 0; private shakeK = 0; private travel = { fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, h: 10, dur: 2.8 };
  // hero
  hp = 100; hpMax = 100; px = 0; py = 0; pz = 0; private vx = 0; private vy = 0; private vz = 0; face = 0; private onGround = true; private jumps = 0; private inv = 0;
  private flip = 0; private kick = 0; private hurtK = 0; private fireCD = 0; carry: string[] = []; private digT = 0; private giantK = 1; private chk = { x: 0, y: 0, z: 0 }; private bestPiece = 0; private padOn: Piece | null = null;
  private target = -1; private targetBoss = false; private stepT = 0; private lastY = 0;
  // input
  keys = new Set<string>(); stickX = 0; stickZ = 0; private fireHeld = false; private actionHeld = false; private actionTap = false; private mouseOn = false; private mouseX = 0; private mouseY = 0;
  autoFire = true; /** tests and clips: the autopilot plays every phase */ bot = false; private botX = 0; private botZ = 0; private botJumpT = 0;
  // camera
  camYaw = 0.6; private camPos = new THREE.Vector3(0, 60, 80); private camLook = new THREE.Vector3(); private camYawS = 0.6;
  noOverlay = false; private hudT = 0;
  /** key art and clip captures only: a fixed camera, and a chosen time of day */
  camHold: { x: number; y: number; z: number; lx: number; ly: number; lz: number } | null = null;
  artMood(m: Mood) { this.lightTo(lightFor(this.isl, m), true); }
  // light blending
  private lc = { hs: new THREE.Color(), hg: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color(), rim: new THREE.Color(), sunI: 2, hemiI: 1, amb: 0.3, exp: 1, night: 0, dir: new THREE.Vector3(0.4, 0.8, 0.3) };
  private lt = { hs: new THREE.Color(), hg: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color(), rim: new THREE.Color(), sunI: 2, hemiI: 1, amb: 0.3, exp: 1, night: 0, dir: new THREE.Vector3(0.4, 0.8, 0.3) };

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.lite = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = "wi-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "wi-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.3, 2600);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x446644, 1); this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.3); this.scene.add(this.amb);
    this.sunL = new THREE.DirectionalLight(0xffffff, 2.4); this.scene.add(this.sunL); this.scene.add(this.sunL.target);
    if (this.renderer.shadowMap.enabled) {
      this.sunL.castShadow = true; const s = this.sunL.shadow, n = this.quality === "high" ? 2048 : 1024; s.mapSize.set(n, n);
      s.camera.near = 1; s.camera.far = 220; s.camera.left = -42; s.camera.right = 42; s.camera.top = 42; s.camera.bottom = -42; s.bias = -0.0006; s.normalBias = 0.06;
    }
    this.scene.fog = new THREE.Fog(0xffffff, 120, 520);
    this.wu = worldUniforms();
    const shadows = this.renderer.shadowMap.enabled;
    this.terrain = new Terrain(this.scene, this.wu, shadows);
    this.sea = new Sea(this.scene, this.wu, this.lite);
    this.world = new World(this.scene, this.wu, shadows);
    this.heroRig = new HeroRig(this.wu); this.scene.add(this.heroRig.root); this.scene.add(this.heroRig.line);
    this.fx = new Fx(this.scene, puffTex(), this.lite ? 600 : 1100, false);
    this.glow = new Fx(this.scene, glowTex(), this.lite ? 700 : 1400, true);
    this.spark = new Fx(this.scene, sparkTex(), this.lite ? 240 : 480, true);
    this.rings = new Rings(this.scene, ringTex(), 40);
    this.weather = new WeatherFx(this.scene, { petal: petalTex(), glow: glowTex(), ring: ringTex() }, this.lite ? 160 : 320);
    // the wish bubble you float between zones in, the bubble shield, the fishing bobber
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.6, 28, 18), new THREE.MeshPhongMaterial({ color: 0xbff6ff, emissive: 0x3a6a8a, specular: 0xffffff, shininess: 120, transparent: true, opacity: 0.32, depthWrite: false }));
    this.bubble.visible = false; this.bubble.renderOrder = 8; this.scene.add(this.bubble);
    this.shieldM = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, 2), new THREE.MeshBasicMaterial({ color: 0x5ad8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, wireframe: true }));
    this.shieldM.visible = false; this.scene.add(this.shieldM);
    const bg = new THREE.SphereGeometry(0.22, 12, 8), bc = new Float32Array(bg.attributes.position.count * 3);
    for (let i = 0; i < bg.attributes.position.count; i++) { const top = bg.attributes.position.getY(i) > 0; bc[i * 3] = 1; bc[i * 3 + 1] = top ? 0.25 : 1; bc[i * 3 + 2] = top ? 0.25 : 1; }
    bg.setAttribute("color", new THREE.BufferAttribute(bc, 3));
    this.bobber = new THREE.Mesh(bg, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80 })); this.bobber.visible = false; this.scene.add(this.bobber);
    // shots, warning rings on the ground, goal rings around objectives
    this.shotMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 240);
    this.shotMesh.frustumCulled = false; this.shotMesh.count = 240; this.shotMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 240; i++) this.shotMesh.setMatrixAt(i, HIDE); this.scene.add(this.shotMesh);
    const rg = new THREE.RingGeometry(0.8, 1, 48); rg.rotateX(-Math.PI / 2);
    this.warnMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), 48);
    this.warnMesh.frustumCulled = false; this.warnMesh.count = 48; this.warnMesh.renderOrder = 4; this.warnMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 48; i++) this.warnMesh.setMatrixAt(i, HIDE); this.scene.add(this.warnMesh);
    const gg = new THREE.RingGeometry(0.86, 1, 40); gg.rotateX(-Math.PI / 2);
    this.goalMesh = new THREE.InstancedMesh(gg, new THREE.MeshBasicMaterial({ color: 0x7af2d8, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), 24);
    this.goalMesh.frustumCulled = false; this.goalMesh.count = 24; this.goalMesh.renderOrder = 3; for (let i = 0; i < 24; i++) this.goalMesh.setMatrixAt(i, HIDE); this.scene.add(this.goalMesh);
    // pools
    for (let i = 0; i < 64; i++) this.foes.push({ on: false, i, k: "scamp", d: FOE.scamp, b: null, slot: -1, x: 0, y: 0, z: 0, vx: 0, vz: 0, face: 0, hp: 1, max: 1, t: 0, cd: 0, st: 0, stun: 0, frozen: 0, slow: 0, hit: 0, walk: 0, tx: 0, tz: 0, under: 0, loot: 0, tag: -1, boss: false, spd: 1, ph: 0, ice: false });
    for (let i = 0; i < 240; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, foe: false, pierce: 0, splash: 0, home: -1, chain: 0, lob: false, fake: false, col: new THREE.Color(), size: 0.3, last: -1, spin: 0 });
    for (let i = 0; i < 48; i++) this.warns.push({ on: false, x: 0, z: 0, r: 1, t: 0, max: 1, dmg: 0, kind: 0, col: new THREE.Color() });
    for (let i = 0; i < 12; i++) this.hbombs.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, def: bombOf("coco"), sub: false });
    for (let i = 0; i < 180; i++) this.picks.push({ on: false, kind: "coin", id: "coin", b: null, slot: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, val: 1, pw: "speed", life: 0, fly: false, ground: 0 });
    for (let i = 0; i < 44; i++) this.vills.push({ on: false, b: null, slot: -1, x: 0, y: 0, z: 0, face: 0, tx: 0, tz: 0, t: 0, walk: 0, st: 0, cage: -1, order: [], speed: 2, hx: 0, hz: 0, cheer: 0 });
    for (let i = 0; i < 40; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.bombs = opts.bombs; this.autoFire = opts.autoFire;
    this.gun = gunOf(opts.look.gun); this.bombDef = bombOf(opts.bomb); this.heroRig.dress(opts.look); this.hpMax = maxHp(this.up("hearts")); this.hp = this.hpMax;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer); this.renderer.domElement.addEventListener("pointermove", this.onMove);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") (window as unknown as { __wish: Game }).__wish = this;
  }
  private up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get bombMax() { return bombCap(this.up("bombs")); }
  setLoadout(o: { look: Look; bomb: BombId; upgrades: Record<UpgradeId, number>; autoFire: boolean }) {
    this.opts.look = o.look; this.opts.bomb = o.bomb; this.opts.upgrades = o.upgrades; this.autoFire = o.autoFire;
    this.gun = gunOf(o.look.gun); this.bombDef = bombOf(o.bomb); this.heroRig.dress(o.look);
    const m = maxHp(this.up("hearts")); if (m !== this.hpMax) { this.hp += m - this.hpMax; this.hpMax = m; }
  }
  setCoins(n: number) { this.coins = n; }
  setBombs(n: number) { this.bombs = n; }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.stickX = 0; this.stickZ = 0; this.fireHeld = false; this.mouseOn = false; this.actionHeld = false; }
  /** tests: run the simulation this many steps per drawn frame */ speed = 1;
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; for (let k = 0; k < this.speed; k++) this.frame(dt); this.renderer.render(this.scene, this.camera); };
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    const a = this.w / this.h; this.camera.aspect = a; this.camera.fov = a < 1 ? 50 + clamp((1 - a) / 0.55, 0, 1) * 18 : 50; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(1.75, pixelRatioFor(this.quality) * 1.1);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
  }
  get portrait() { return this.h > this.w * 1.05; }

  // ---------------------------------------------------------------- input
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", k = e.code;
    if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (k === "KeyJ" || k === "Enter") this.fireHeld = down;
    if (!down) { if (k === "KeyE" || k === "KeyF") this.setAction(false); return; }
    if (e.repeat) return;
    if (k === "Space") { this.jump(); e.preventDefault(); }
    if (k === "KeyQ" || k === "KeyB") this.throwBomb();
    if (k === "KeyE" || k === "KeyF") this.setAction(true);
  };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (e.type === "pointerdown" && e.button === 0) { this.mouseOn = true; this.fireHeld = true; this.onMove(e); }
    if (e.type === "pointerup" && e.button === 0) { this.mouseOn = false; this.fireHeld = false; }
    if (e.type === "pointerdown" && e.button === 2) this.throwBomb();
  };
  private onMove = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; const r = this.renderer.domElement.getBoundingClientRect(); this.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1; this.mouseY = -((e.clientY - r.top) / r.height) * 2 + 1; };
  setAxis(x: number, z: number) { this.stickX = x; this.stickZ = z; }
  setFire(on: boolean) { this.fireHeld = on; }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setAction(on: boolean) { if (on && !this.actionHeld) this.actionTap = true; this.actionHeld = on; }
  jump() {
    if (this.mode !== "play") return;
    const maxJ = 2 + (this.powers.spring > 0 ? 1 : 0), k = 1 + this.up("jump") * 0.035 + (this.powers.spring > 0 ? 0.22 : 0);
    if (this.onGround) { this.vy = 11.2 * k; this.onGround = false; this.jumps = 1; sfx("jump", { rate: 0.95 + Math.random() * 0.1 }); this.dust(this.px, this.py, this.pz, 6); this.stopFishing(); }
    else if (this.jumps < maxJ) { this.vy = 10 * k; this.jumps++; this.flip = 1; sfx("jump2", { rate: 0.9 + this.jumps * 0.08 }); this.glow.burst(this.px, this.py + 0.4, this.pz, 8, 4, 0.4, 0.5, COL.water, { up: -0.2 }); }
  }

  // ---------------------------------------------------------------- stage building
  zoneOf(t: ZoneTag): Zone { return this.terrain.zones.find((z) => z.tag === t) ?? this.terrain.zones[0]; }
  /** the ground under (x, z): the island, the pier's planks, or -9 over open water */
  groundAt(x: number, z: number): number {
    let h = this.terrain.height(x, z);
    if (this.lm) {
      const d = this.lm.dockEnd, a = d.ang, ca = Math.cos(a), sa = Math.sin(a), pz0 = this.zoneOf("pier");
      const ox = x - (pz0.x + ca * 4.5), oz = z - (pz0.z + sa * 4.5), along = ox * ca + oz * sa, side = -ox * sa + oz * ca;
      const len = Math.hypot(d.x - pz0.x, d.z - pz0.z) - 2.5;
      if (along > -1 && along < len && Math.abs(side) < 1.6) h = Math.max(h, d.y - 0.05);
    }
    return h < -0.25 ? Math.min(h, -9) : h;
  }
  load(n: number, phaseI: number, how: "attract" | "intro") {
    this.stage = n; this.plan = stagePlan(n); this.isl = this.plan.island; this.phaseI = clamp(phaseI, 0, this.plan.phases.length - 1); this.phase = this.plan.phases[this.phaseI];
    this.clearPhase(true);
    if (this.boss) { this.boss.dispose(); this.boss = null; }
    this.world.reset(); for (const v of this.vills) { v.on = false; v.slot = -1; } for (const p of this.picks) { p.on = false; p.slot = -1; } this.critters = []; this.carryB = [];
    const seed = n * 7919 + 13;
    this.terrain.build(this.isl, seed);
    this.lm = dressIsland(this.world, this.terrain, this.isl, seed, this.lite);
    const L = lightFor(this.isl, this.phase.mood);
    this.sea.setup(this.isl, L, this.terrain.heightTexture(), seed);
    this.lightTo(L, true);
    this.weather.set(this.isl.weather, 0, 0);
    // the gloom over the whole island, colour back in every zone already won today
    this.wu.uGloom.value = how === "attract" ? 0 : 1; this.wu.uWave.value.set(this.isl.tint).lerp(COL.wave, 0.5); this.zoneSlot.clear(); this.zoneGrow = [];
    for (const z of this.wu.uZones.value) z.set(0, 0, 0, 0);
    for (let i = 0; i < this.phaseI; i++) this.restoreZone(this.plan.phases[i].zone, true);
    this.spawnTown(); this.spawnCritters(seed);
    const v = this.zoneOf("village"); this.placeHero(v.x + 4, v.z + 5); this.face = Math.atan2(-4, -5);
    this.camYaw = this.camYawS = Math.atan2(v.x + 30, v.z + 60);
    this.loaded = n; this.mode = how === "attract" ? "attract" : "intro"; this.modeT = 0; this.slow = 1;
    this.lives = Math.max(1, this.lives); this.hp = this.hpMax;
    if (how === "intro") this.beginIntro();
    this.world.flush();
  }
  /** from the home screen: the island fly-over, then the first phase */
  play() {
    if (this.loaded !== this.stage || this.mode !== "attract") { this.load(this.stage, this.phaseI, "intro"); return; }
    this.mode = "intro"; this.modeT = 0; this.beginIntro();
  }
  private beginIntro() {
    const p = this.plan;
    this.opts.onEvent({ type: "stage", n: this.stage, label: stageLabel(this.stage), name: p.name, island: p.island.name, blurb: p.island.blurb });
    sfx("start"); sfx("whoosh", { delay: 0.4 });
  }
  private placeHero(x: number, z: number, y?: number) {
    this.px = x; this.pz = z; this.py = y ?? Math.max(0.2, this.groundAt(x, z)); this.vx = this.vy = this.vz = 0; this.onGround = true; this.jumps = 0; this.lastY = this.py;
  }
  /** restore a zone's colour: a wave that sweeps outward from its middle */
  private restoreZone(t: ZoneTag, instant = false, big = false) {
    const z = this.zoneOf(t); let slot = this.zoneSlot.get(t);
    if (slot === undefined) { slot = this.zoneSlot.size; if (slot >= MAX_ZONES - 1) slot = MAX_ZONES - 2; this.zoneSlot.set(t, slot); }
    const u = this.wu.uZones.value[slot], r1 = Math.max(u.z, z.r * (big ? 2.3 : 1.75) + (t === "village" ? 8 : 0));
    u.x = z.x; u.y = z.z;
    if (instant) { u.z = r1; u.w = 0; return; }
    this.zoneGrow.push({ slot, r0: u.z, r1, t: 0, dur: 2.6 });
  }
  private lightTo(L: Light, snap: boolean) {
    const t = this.lt; t.hs.set(L.hemi[0]); t.hg.set(L.hemi[1]); t.sun.set(L.sun); t.fog.set(L.fog); t.rim.set(L.rim);
    t.sunI = L.sunI; t.hemiI = L.hemiI; t.amb = L.amb; t.exp = L.exposure; t.night = L.night;
    t.dir.set(Math.cos(L.sunAz) * Math.cos(L.sunEl), Math.sin(L.sunEl), Math.sin(L.sunAz) * Math.cos(L.sunEl)).normalize();
    this.sea.light(L, snap);
    if (snap) this.lightStep(1);
  }
  private lightStep(k: number) {
    const c = this.lc, t = this.lt;
    c.hs.lerp(t.hs, k); c.hg.lerp(t.hg, k); c.sun.lerp(t.sun, k); c.fog.lerp(t.fog, k); c.rim.lerp(t.rim, k); c.dir.lerp(t.dir, k).normalize();
    c.sunI += (t.sunI - c.sunI) * k; c.hemiI += (t.hemiI - c.hemiI) * k; c.amb += (t.amb - c.amb) * k; c.exp += (t.exp - c.exp) * k; c.night += (t.night - c.night) * k;
    this.hemi.color.copy(c.hs); this.hemi.groundColor.copy(c.hg); this.hemi.intensity = c.hemiI; this.amb.intensity = c.amb;
    this.sunL.color.copy(c.sun); this.sunL.intensity = c.sunI; (this.scene.fog as THREE.Fog).color.copy(c.fog); this.renderer.setClearColor(c.fog);
    this.renderer.toneMappingExposure = c.exp; this.wu.uNight.value = c.night; this.wu.uRim.value.copy(c.rim);
    if (k < 1) this.sea.blend(k);
  }

  // ---------------------------------------------------------------- phases
  private entry = { x: 0, y: 0, z: 0 }; private decor: { b: Batch; slot: number; col: number }[] = [];
  private clearPhase(full: boolean) {
    for (const f of this.foes) if (f.on) this.dropFoe(f);
    for (const s of this.shots) s.on = false;
    for (const w of this.warns) w.on = false;
    for (const b of this.hbombs) b.on = false;
    for (const t of this.towers) { if (t.on && !full) { this.world.get("junktower")?.remove(t.slot); this.world.cols[t.col].on = false; } }
    for (const c of this.cages) { if (c.on && !full) { this.world.get("cage")?.remove(c.slot); this.world.cols[c.col].on = false; } }
    for (const s of this.spots) if (s.on && !full) this.world.get("digspot")?.remove(s.slot);
    for (const s of this.scafs) if (!full && s.slot >= 0 && !s.built) { this.world.get("scaffold")?.remove(s.slot); this.world.cols[s.col].on = false; }
    for (const d of this.decor) if (!full) { d.b.remove(d.slot); if (d.col >= 0) this.world.cols[d.col].on = false; }
    this.towers = []; this.cages = []; this.spots = []; this.scafs = []; this.decor = []; this.orders = [];
    if (!full) for (const id of ["pad", "bouncer", "spinbar", "flag", "checkpoint", "star"]) this.world.get(id)?.reset();
    this.course.pieces = []; this.padOn = null;
    for (const p of this.picks) if (p.on && (p.kind === "item" || p.kind === "pearl" || full)) this.dropPick(p);
    for (const v of this.vills) if (v.on && (v.st === 3 || v.st === 5 || v.st === 6)) { if (v.st === 3 || v.st === 6) this.dropVill(v); else v.st = 0; }
    this.carry.length = 0; this.thief = -1; this.pearlOut = false; this.pearls = 0; this.stopFishing(); this.bossI.on = false;
    if (this.boss && !full) { this.boss.dispose(); this.boss = null; }
  }
  private startPhase(i: number, travel = true) {
    this.clearPhase(false);
    this.phaseI = i; const p = (this.phase = this.plan.phases[i]), z = this.zoneOf(p.zone), R = rng(p.seed);
    this.prog = 0; this.phaseT = 0; this.spawnT = 2.5; this.killsPhase = 0; this.tankSent = false; this.treeHp = 1; this.grace = 1.6; this.itemT = 0;
    const H = (x: number, zz: number) => this.terrain.height(x, zz);
    let ex = z.x + Math.cos(z.ang + Math.PI) * 6, ez = z.z + Math.sin(z.ang + Math.PI) * 6, ey: number | undefined;
    const spotIn = (rmin: number, rmax: number, clear: number, tries = 30): [number, number] | null => {
      for (let k = 0; k < tries; k++) { const a = R() * 6.28, r = rmin + R() * (rmax - rmin), x = z.x + Math.cos(a) * r, zz = z.z + Math.sin(a) * r; if (H(x, zz) > 0.5 && this.world.free(x, zz, clear) && Math.hypot(x - ex, zz - ez) > 5) return [x, zz]; }
      return null;
    };
    switch (p.kind) {
      case "camp": {
        const tb = this.world.batch("junktower", 18), tent = this.world.batch("tent", 36), tire = this.world.batch("tirestack", 44);
        for (let k = 0; k < p.goal; k++) {
          const s = spotIn(5, z.r * 0.85, 3.2); if (!s) continue;
          const y = H(s[0], s[1]), slot = tb.add(s[0], y - 0.1, s[1], R() * 6, 1);
          this.towers.push({ on: true, x: s[0], z: s[1], hp: 260 * p.hp, max: 260 * p.hp, slot, col: this.world.addCol(s[0], s[1], 1.6, 7, 2), spawn: 3 + R() * 4 });
          const ta = R() * 6.28, tx = s[0] + Math.cos(ta) * 4, tz = s[1] + Math.sin(ta) * 4;
          if (this.world.free(tx, tz, 1.6)) this.decor.push({ b: tent, slot: tent.add(tx, H(tx, tz), tz, R() * 6, 1, ["#8A6A4A", "#6A7A5A", "#7A5A6A"][k % 3]), col: this.world.addCol(tx, tz, 1.5, 3) });
          const rx = s[0] - Math.cos(ta) * 3, rz = s[1] - Math.sin(ta) * 3;
          if (this.world.free(rx, rz, 0.8)) this.decor.push({ b: tire, slot: tire.add(rx, H(rx, rz), rz, R() * 6, 0.9), col: this.world.addCol(rx, rz, 0.7, 2) });
        }
        p.goal = Math.max(1, this.towers.length);
        break;
      }
      case "rescue": {
        const cb = this.world.batch("cage", 32);
        for (let k = 0; k < p.goal; k++) {
          const s = spotIn(4, z.r * 0.9, 1.8); if (!s) continue;
          const y = H(s[0], s[1]), slot = cb.add(s[0], y, s[1], R() * 6, 1);
          const vi = this.spawnVill(s[0], s[1], 3); const ci = this.cages.length;
          this.cages.push({ on: true, x: s[0], z: s[1], hp: 240 + 110 * p.hp, max: 240 + 110 * p.hp, slot, col: this.world.addCol(s[0], s[1], 1.05, 3, 3), vill: vi });
          if (vi >= 0) this.vills[vi].cage = ci;
        }
        p.goal = Math.max(1, this.cages.length);
        break;
      }
      case "obby": {
        const ca = Math.cos(z.ang), sa = Math.sin(z.ang), sx = z.coastX - ca * 4, sz = z.coastZ - sa * 4;
        this.course.build(this.world, this.isl, sx, sz, z.ang, p.goal, p.d, p.seed);
        const f = this.course.pieces[0]; ex = f.x; ez = f.z; ey = f.y + 0.14; this.chk.x = ex; this.chk.y = ey; this.chk.z = ez; this.bestPiece = 0;
        break;
      }
      case "fish": { const d = this.lm.dockEnd; ex = z.x + Math.cos(d.ang) * 2; ez = z.z + Math.sin(d.ang) * 2; break; }
      case "cafe": {
        const c = this.lm.cafe; ex = c.x + Math.sin(c.ry) * 5; ez = c.z + Math.cos(c.ry) * 5;
        for (let k = 0; k < 3; k++) this.newCustomer();
        for (let k = 0; k < 7; k++) this.spawnItem(CAFE_ITEMS, z, R);
        break;
      }
      case "dig": { for (let k = 0; k < 3; k++) this.newSpot(z, R); break; }
      case "spy": {
        for (let k = 0; k < 10; k++) { const s = spotIn(3, z.r, 0.8); if (s) this.spawnVill(s[0], s[1], 0, z); }
        for (let k = 0; k < p.goal; k++) { const s = spotIn(3, z.r, 0.8); if (s) { const f = this.spawnFoe("spy", s[0], s[1]); if (f) { f.st = 0; f.tx = s[0]; f.tz = s[1]; } } }
        break;
      }
      case "build": {
        const sb = this.world.batch("scaffold", 16);
        for (let k = 0; k < p.goal; k++) {
          const s = spotIn(6, z.r * 0.85, 3.4); if (!s) continue;
          const ry = Math.atan2(z.x - s[0], z.z - s[1]);
          this.scafs.push({ on: true, x: s[0], z: s[1], ry, slot: sb.add(s[0], H(s[0], s[1]), s[1], ry, 1), have: 0, prog: 0, built: false, pop: 0, house: -1, col: this.world.addCol(s[0], s[1], 0.6, 1, 4) });
        }
        p.goal = Math.max(1, this.scafs.length);
        for (let k = 0; k < 6; k++) this.spawnItem(BUILD_ITEMS, z, R);
        break;
      }
      case "defend": { const t = this.lm.tree; ex = t.x + 5; ez = t.z + 5; break; }
      case "chase": { break; }
      case "boss": { ex = z.x - Math.cos(z.ang) * 8; ez = z.z - Math.sin(z.ang) * 8; break; }
      default: break;
    }
    if (ey === undefined && this.groundAt(ex, ez) < 0.2) { ex = z.x; ez = z.z; }
    this.entry.x = ex; this.entry.z = ez; this.entry.y = ey ?? this.groundAt(ex, ez);
    // the camera looks from the land toward the zone (and the sea beyond it)
    if (p.kind === "obby" || p.kind === "fish") { const a = p.kind === "fish" ? this.lm.dockEnd.ang : z.ang; this.camYaw = Math.atan2(-Math.cos(a), -Math.sin(a)); }
    else if (p.zone === "village") this.camYaw = Math.atan2(this.lm.cafe.x - this.lm.tree.x, this.lm.cafe.z - this.lm.tree.z) + 2.4;
    else this.camYaw = Math.atan2(-z.x, -z.z);
    this.opts.onEvent({ type: "phase", i, n: this.plan.phases.length, kind: p.kind, title: p.title, hint: p.hint });
    this.opts.onCheckpoint(this.stage, i);
    this.lightTo(lightFor(this.isl, p.mood), false);
    if (travel) this.beginTravel(ex, this.entry.y, ez);
    else { this.placeHero(ex, ez, this.entry.y); this.mode = "play"; this.modeT = 0; if (p.kind === "boss") this.beginBoss(); }
    sfx("phase");
  }
  private beginTravel(x: number, y: number, z: number) {
    const t = this.travel, d = Math.hypot(x - this.px, z - this.pz);
    t.fx = this.px; t.fy = this.py; t.fz = this.pz; t.tx = x; t.ty = y; t.tz = z; t.h = 9 + d * 0.16; t.dur = clamp(2 + d * 0.012, 2.2, 3.4);
    this.mode = "travel"; this.modeT = 0; this.bubble.visible = true; this.stopFishing();
    sfx("bubble", { gain: 1.4 }); sfx("whoosh", { delay: 0.2 });
    this.glow.burst(this.px, this.py + 1, this.pz, 14, 5, 0.6, 0.6, COL.water);
  }
  /** a phase won: colour floods back into its zone, the islanders cheer, the camera circles you */
  private phaseClear() {
    if (this.mode !== "play") return;
    const p = this.phase;
    this.vacuumCoins();
    for (const f of this.foes) if (f.on) { this.fx.burst(f.x, f.y + 1, f.z, 8, 4, 0.7, 1.4, COL.smoke, { grow: 1.5, drag: 2 }); this.dropFoe(f); }
    for (const w of this.warns) w.on = false;
    for (const s of this.shots) if (s.foe) s.on = false;
    const bonus = Math.round((40 + p.d * 160) * this.coinMul());
    this.addCoins(bonus);
    this.restoreZone(p.zone);
    const z = this.zoneOf(p.zone);
    this.rings.add(z.x, this.terrain.height(z.x, z.z) + 0.3, z.z, 1, z.r * 1.8, 2.4, COL.wave);
    for (let k = 0; k < 4; k++) this.spark.burst(this.px, this.py + 2 + k, this.pz, 10, 7, 1.1, 0.8, k % 2 ? COL.gold : COL.goal, { grav: 4, up: 0.8 });
    for (const v of this.vills) if (v.on && v.st !== 3) v.cheer = 3.4;
    this.opts.onEvent({ type: "phaseClear", i: this.phaseI, n: this.plan.phases.length, title: p.title, coins: bonus });
    sfx("phase_clear"); sfx("wave", { delay: 0.3 }); sfx("cheer", { delay: 0.6 });
    this.mode = "clear"; this.modeT = 0; this.slow = 0.35; this.slowT = 0.7; this.stopFishing(); this.carry.length = 0;
  }
  /** the boss is down: the whole island floods with colour, fireworks, and the next island in a few seconds */
  private stageEnd() {
    const bonus = Math.round((300 + this.plan.d * 1500) * this.coinMul());
    this.addCoins(bonus);
    const life = this.lives < MAX_LIVES; if (life) { this.lives++; this.opts.onLives(this.lives); }
    this.zoneGrow.push({ slot: MAX_ZONES - 1, r0: 0, r1: 300, t: 0, dur: 4.5 });
    const u = this.wu.uZones.value[MAX_ZONES - 1]; u.x = this.lm.tree.x; u.y = this.lm.tree.z; u.z = 0;
    for (const v of this.vills) if (v.on) v.cheer = 7;
    this.opts.onEvent({ type: "stageClear", n: this.stage, label: stageLabel(this.stage), coins: bonus, life });
    this.opts.onCheckpoint(this.stage + 1, 0);
    sfx("stage_clear"); sfx("wave", { delay: 0.5 }); sfx("cheer", { delay: 1 });
    this.mode = "stageEnd"; this.modeT = 0; this.slow = 1;
    const v = this.zoneOf("village"); this.placeHero(this.lm.tree.x + 3, this.lm.tree.z + 4); this.face = Math.atan2(v.x - this.px, v.z - this.pz);
  }
  restartPhase() { if (this.plan) { this.hp = this.hpMax; this.startPhase(this.phaseI, true); } }
  private ko() {
    if (this.mode !== "play") return;
    this.mode = "ko"; this.modeT = 0; this.lives--; this.stopFishing(); this.carry.length = 0;
    this.opts.onLives(Math.max(1, this.lives)); this.opts.onEvent({ type: "ko", lives: Math.max(0, this.lives) });
    sfx("ko"); this.fx.burst(this.px, this.py + 1, this.pz, 14, 5, 0.9, 1.4, COL.dust, { grow: 1.2, drag: 2 });
  }
  private fail(text: string) {
    if (this.mode !== "play") return;
    this.lives--; this.opts.onEvent({ type: "fail", text }); sfx("fail");
    if (this.lives <= 0) this.lives = START_LIVES;
    this.opts.onLives(this.lives); this.hp = this.hpMax; this.startPhase(this.phaseI, false);
  }
  private beginBoss() {
    const z = this.zoneOf(this.phase.zone), b = this.bossI, d = this.plan.d;
    this.boss = new Boss(this.scene, this.wu, this.plan.boss.kind);
    b.on = true; b.max = b.hp = Math.round(8000 * (1 + d * 5) * (this.plan.remix ? 1.3 : 1)); b.x = z.x + Math.cos(z.ang) * 4; b.z = z.z + Math.sin(z.ang) * 4;
    b.y = 40; b.face = Math.atan2(this.px - b.x, this.pz - b.z); b.st = "enter"; b.t = 0; b.cd = 2.5; b.n = 0; b.rage = 0; b.hurt = 0; b.ent = 0; b.spinK = 0;
    this.mode = "bossIntro"; this.modeT = 0;
    this.opts.onEvent({ type: "boss", name: this.plan.boss.name }); sfx("boss"); sfx("warn", { delay: 0.3 });
  }

  // ---------------------------------------------------------------- the islanders, critters, phase helpers
  private spawnVill(x: number, z: number, st: number, home?: Zone): number {
    let i = this.vills.findIndex((v) => !v.on);
    if (i < 0) {
      // every islander is out: send the one wandering farthest from you home and reuse it
      let far = -1, fd = 0; for (let k = 0; k < this.vills.length; k++) { const v = this.vills[k]; if (v.st !== 0 || this.orders.includes(k)) continue; const d = Math.hypot(v.x - this.px, v.z - this.pz); if (d > fd) { fd = d; far = k; } }
      if (far < 0) return -1; this.dropVill(this.vills[far]); i = far;
    }
    const v = this.vills[i], k = i % 4, b = this.world.batch(`vill${k}`, 24), isl = this.isl;
    const skin = ["#FFC9A0", "#E8A86A", "#9A6A4A", "#FFD8B8", "#C8885A"][i % 5];
    v.on = true; v.b = b; v.x = x; v.z = z; v.y = this.groundAt(x, z); v.face = Math.random() * 6.28; v.tx = x; v.tz = z; v.t = Math.random() * 3; v.walk = 0; v.st = st; v.cage = -1; v.order = []; v.speed = 1.6 + Math.random() * 0.8; v.cheer = 0;
    const hz = home ?? this.zoneOf("village"); v.hx = hz.x; v.hz = hz.z;
    v.slot = b.add(x, v.y, z, v.face, 1, skin, isl.villagers[i % isl.villagers.length], isl.houseB[(i * 3) % isl.houseB.length]);
    return i;
  }
  private dropVill(v: Vill) { if (v.b && v.slot >= 0) v.b.remove(v.slot); v.on = false; v.slot = -1; }
  private spawnTown() {
    const v = this.zoneOf("village"), R = rng(this.stage * 31 + 7);
    for (let k = 0; k < (this.lite ? 9 : 13); k++) { const a = R() * 6.28, r = 5 + R() * 16, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; if (this.groundAt(x, z) > 0.4 && this.world.free(x, z, 0.6)) this.spawnVill(x, z, 0); }
    for (const t of ["farm", "beach"] as ZoneTag[]) { const zz = this.zoneOf(t); for (let k = 0; k < 2; k++) { const a = R() * 6.28, x = zz.x + Math.cos(a) * 8, z = zz.z + Math.sin(a) * 8; if (this.groundAt(x, z) > 0.4 && this.world.free(x, z, 0.6)) this.spawnVill(x, z, 0, zz); } }
  }
  private spawnCritters(seed: number) {
    const R = rng(seed + 99), add = (id: string, cap: number, k: number, cx: number, cz: number, r: number, h: number, sp: number) => { const b = this.world.batch(id, cap); this.critters.push({ b, slot: b.add(cx, h, cz, 0, 1), k, x: cx, y: h, z: cz, cx, cz, r, a: R() * 6.28, sp, t: R() * 5, h }); };
    for (let i = 0; i < 6; i++) { const z = this.zoneOf((["beach", "cove", "pier"] as ZoneTag[])[i % 3]); add("gull", 10, 0, z.coastX * 0.95, z.coastZ * 0.95, 8 + R() * 10, 9 + R() * 8, (R() < 0.5 ? 1 : -1) * (0.25 + R() * 0.2)); }
    if (!this.isl.snow && !this.isl.lava) for (let i = 0; i < 5; i++) { const a = R() * 6.28, rc = this.terrain.coast(a) * 0.93; add("crab", 8, 1, Math.cos(a) * rc, Math.sin(a) * rc, 3, 0, 0.6); }
    for (let i = 0; i < (this.lite ? 5 : 9); i++) { const z = this.zoneOf((["village", "grove", "farm"] as ZoneTag[])[i % 3]); add("butterfly", 12, 2, z.x + (R() - 0.5) * 20, z.z + (R() - 0.5) * 20, 2 + R() * 3, 1.5, 1 + R()); }
    for (let i = 0; i < 3; i++) { const a = R() * 6.28, rc = this.terrain.coast(a) + 12 + R() * 20; add("fishjump", 4, 3, Math.cos(a) * rc, Math.sin(a) * rc, 0, -2, 1); }
  }
  private newCustomer() {
    if (this.orders.length >= 3) return;
    const c = this.lm.cafe, a = c.ry + (Math.random() - 0.5) * 1.6, r = 14 + Math.random() * 6;
    const i = this.spawnVill(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 5); if (i < 0) return;
    const v = this.vills[i], n = 1 + Math.floor(Math.random() * Math.min(3, 1 + this.phase.d * 3 + Math.random()));
    v.order = []; for (let k = 0; k < n; k++) v.order.push(CAFE_ITEMS[Math.floor(Math.random() * CAFE_ITEMS.length)]);
    this.orders.push(i);
  }
  private spawnItem(list: string[], z: Zone, R: () => number, want?: string) {
    for (let k = 0; k < 20; k++) {
      const a = R() * 6.28, r = 6 + R() * (z.r - 4), x = z.x + Math.cos(a) * r, zz = z.z + Math.sin(a) * r;
      if (this.groundAt(x, zz) < 0.4 || !this.world.free(x, zz, 0.7)) continue;
      const id = want ?? list[Math.floor(R() * list.length)];
      this.addPick("item", x, this.groundAt(x, zz) + 0.4, zz, 0, id, false);
      return;
    }
  }
  private newSpot(z: Zone, R: () => number) {
    for (let k = 0; k < 30; k++) {
      const a = R() * 6.28, r = 4 + R() * (z.r - 2) * (k < 20 ? 1 : 0.6), x = z.x + Math.cos(a) * r, zz = z.z + Math.sin(a) * r;
      if (this.groundAt(x, zz) < 0.3 || !this.world.free(x, zz, k < 20 ? 1 : 0.6) || this.spots.some((s) => s.on && Math.hypot(s.x - x, s.z - zz) < (k < 20 ? 6 : 3))) continue;
      this.spots.push({ on: true, x, z: zz, slot: this.world.batch("digspot", 12).add(x, this.groundAt(x, zz) + 0.02, zz, R() * 6, 1, undefined, undefined, undefined), prog: 0, steal: 0 });
      this.world.get("digspot")?.color(this.spots[this.spots.length - 1].slot, "#FFE07A", "#FFE07A", "#FFE07A");
      return;
    }
  }

  // ---------------------------------------------------------------- the frame
  private frame(dtRaw: number) {
    if (this.slowT > 0) { this.slowT -= dtRaw; if (this.slowT <= 0) this.slow = 1; }
    const dt = dtRaw * this.slow;
    this.time += dt; this.modeT += dtRaw; this.wu.uTime.value = this.time;
    this.lightStep(1 - Math.exp(-dtRaw * 1.3));
    for (let i = this.zoneGrow.length - 1; i >= 0; i--) {
      const g = this.zoneGrow[i], u = this.wu.uZones.value[g.slot]; g.t += dtRaw; const k = Math.min(1, g.t / g.dur), e = 1 - (1 - k) * (1 - k) * (1 - k);
      u.z = g.r0 + (g.r1 - g.r0) * e; u.w = k < 1 ? 1 - k * 0.6 : 0; if (k >= 1) this.zoneGrow.splice(i, 1);
    }
    if (this.mode === "stageEnd") this.wu.uGloom.value = Math.max(0, this.wu.uGloom.value - dtRaw * 0.22);
    // from the home screen the island is in full colour; as the fly-over starts the Rummage Gang drains it grey
    else if (this.mode === "intro" && this.wu.uGloom.value < 1 && this.modeT > 0.6) this.wu.uGloom.value = Math.min(1, this.wu.uGloom.value + dtRaw * 0.45);
    else if (this.mode !== "attract" && this.mode !== "intro" && this.wu.uGloom.value < 1) this.wu.uGloom.value = 1;
    switch (this.mode) {
      case "intro": if (this.modeT > 4.4) this.startPhase(this.phaseI, true); break;
      case "travel": this.updateTravel(); break;
      case "play": this.updatePlay(dt); break;
      case "clear": if (this.modeT > 3.4) { if (this.phaseI >= this.plan.phases.length - 1) this.stageEnd(); else this.startPhase(this.phaseI + 1, true); } break;
      case "ko":
        if (this.modeT > 2.3) {
          if (this.lives <= 0) { this.lives = START_LIVES; this.opts.onLives(this.lives); this.opts.onEvent({ type: "fail", text: "Out of hearts! The phase starts again" }); this.hp = this.hpMax; this.startPhase(this.phaseI, false); }
          else { this.hp = this.hpMax; this.inv = 2.5; this.placeHero(this.entry.x, this.entry.z, this.entry.y); this.mode = "play"; sfx("respawn"); this.glow.burst(this.px, this.py + 1, this.pz, 20, 5, 0.8, 0.8, COL.heal); }
        }
        break;
      case "bossIntro": this.updateBossIntro(dtRaw); break;
      case "bossDown": this.updateBossDown(dtRaw); break;
      case "stageEnd": this.updateStageEnd(dtRaw); break;
      default: break;
    }
    if (this.mode !== "play") { this.updateShots(dt); this.updateHBombs(dt); this.updatePicks(dt); if (this.mode === "clear" || this.mode === "ko") this.updateFoes(dt, false); }
    this.updateVills(dt); this.updateCritters(dt);
    if (this.course.pieces.length) {
      const pp = this.padOn, ox = pp ? pp.x : 0, oy = pp ? pp.y : 0, oz = pp ? pp.z : 0;
      this.course.update(dt, this.time, this.world);
      if (pp && this.mode === "play") { this.px += pp.x - ox; this.pz += pp.z - oz; if (this.onGround) this.py += pp.y - oy; }
    }
    this.renderFoes(dt); this.renderBoss(dt); this.renderHero(dt); this.renderMisc(dt);
    this.fx.update(dt); this.glow.update(dt); this.spark.update(dt); this.rings.update(dt);
    this.weather.update(dt, this.time, this.px, this.pz);
    this.updateCamera(dtRaw);
    this.sea.update(dt, this.camera.position);
    this.world.flush();
    this.drawOverlay();
    this.hudT -= dtRaw; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
  }
  private updateTravel() {
    const t = this.travel, k = Math.min(1, this.modeT / t.dur), e = k * k * (3 - 2 * k);
    this.px = t.fx + (t.tx - t.fx) * e; this.pz = t.fz + (t.tz - t.fz) * e; this.py = t.fy + (t.ty - t.fy) * e + Math.sin(Math.PI * e) * t.h;
    this.face += angDiff(this.face, Math.atan2(t.tx - t.fx, t.tz - t.fz)) * 0.1;
    if (Math.random() < 0.5) this.glow.spawn(this.px + (Math.random() - 0.5) * 2, this.py + 1 + (Math.random() - 0.5) * 2, this.pz + (Math.random() - 0.5) * 2, 0, -0.5, 0, 0.8, 0.35, COL.water);
    if (k >= 1) {
      this.bubble.visible = false; this.placeHero(t.tx, t.tz, t.ty); this.mode = "play"; this.modeT = 0;
      sfx("pop", { gain: 2 }); sfx("land"); this.glow.burst(this.px, this.py + 1, this.pz, 24, 7, 0.6, 0.6, COL.water); this.rings.add(this.px, this.py + 0.1, this.pz, 0.5, 4, 0.6, COL.water);
      if (this.phase.kind === "boss") this.beginBoss();
    }
  }
  private calmT = 0; private bossFlashT = 0;
  /** later raiders take far more hits to stop, so they stand at the Wish Tree longer: its bark gets tougher to match */
  private get treeK() { return (this.lite ? 0.9 : 1) / (1 + this.plan.d * 1.2); }
  private updatePlay(dt: number) {
    this.phaseT += dt; this.grace -= dt; this.inv = Math.max(0, this.inv - dt);
    // a few seconds without a hit and you start to heal
    this.calmT += dt; if (this.calmT > 4 && this.hp < this.hpMax) this.hp = Math.min(this.hpMax, this.hp + dt * (6 + this.up("hearts") * 0.6));
    for (const id of POWERS) if (this.powers[id] > 0) { this.powers[id] = Math.max(0, this.powers[id] - dt); if (this.powers[id] === 0) sfx("tap"); }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.bot) this.botThink(dt);
    this.updateHero(dt);
    this.updatePhase(dt);
    this.updateFoes(dt, true);
    this.updateBoss(dt);
    this.updateShots(dt);
    this.updateWarns(dt);
    this.updateHBombs(dt);
    this.updatePicks(dt);
    this.updateBuddy(dt);
  }

  // ---------------------------------------------------------------- the hero
  private updateHero(dt: number) {
    const giant = this.powers.giant > 0; this.giantK += ((giant ? 1.6 : 1) - this.giantK) * Math.min(1, dt * 6);
    let ix = 0, iz = 0;
    if (this.bot) { ix = this.botX; iz = this.botZ; }
    else {
      let sx = this.stickX, sy = this.stickZ;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) sy += 1; if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) sy -= 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) sx -= 1; if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) sx += 1;
      const m = Math.hypot(sx, sy); if (m > 1) { sx /= m; sy /= m; }
      const sn = Math.sin(this.camYawS), cs = Math.cos(this.camYawS);
      ix = sx * cs - sy * sn; iz = -sx * sn - sy * cs;
    }
    const im = Math.hypot(ix, iz);
    if (im > 0.35 && this.fish.st !== "idle") this.stopFishing();
    const reeling = this.fish.st !== "idle";
    const spd = 7.2 * (1 + this.up("speed") * 0.05) * (this.powers.speed > 0 ? 1.45 : 1) * (giant ? 1.1 : 1) * (reeling ? 0 : 1);
    const acc = this.onGround ? 12 : 5;
    this.vx += (ix * spd - this.vx) * Math.min(1, dt * acc); this.vz += (iz * spd - this.vz) * Math.min(1, dt * acc);
    const obby = this.phase.kind === "obby";
    let nx = this.px + this.vx * dt, nz = this.pz + this.vz * dt;
    if (!obby) {
      // the sea stops you (slide along the shore)
      if (this.groundAt(nx, nz) < -1) { if (this.groundAt(nx, this.pz) >= -1) nz = this.pz; else if (this.groundAt(this.px, nz) >= -1) nx = this.px; else { nx = this.px; nz = this.pz; } }
    }
    const p = tV.set(nx, this.py, nz);
    this.world.pushOut(p, HERO_R * this.giantK, this.py + 0.3);
    if (obby) this.course.pushOut(p, HERO_R);
    if (this.bossI.on && this.boss) { const b = this.bossI, rr = this.boss.rig.hitR * 0.75 + HERO_R, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < rr && d > 0.01) { p.x = b.x + (dx / d) * rr; p.z = b.z + (dz / d) * rr; } }
    this.px = p.x; this.pz = p.z;
    // vertical: the island, the pier, the floating course
    let g = this.groundAt(this.px, this.pz), piece: Piece | null = null;
    if (obby) { const c = this.course.ground(this.px, this.pz, this.py, HERO_R); if (c.top > g) { g = c.top; piece = c.p; } }
    this.vy -= GRAV * dt; this.py += this.vy * dt;
    if (this.onGround && this.vy <= 0 && this.py - g < 0.45 && this.py - g > -0.6) this.py = g;
    if (this.py <= g && this.vy <= 0) {
      if (!this.onGround) { const hard = this.lastY - g > 2.5; sfx("land", { gain: hard ? 1.4 : 0.8 }); if (hard) this.dust(this.px, g, this.pz, 8); }
      this.py = g; this.vy = 0; this.onGround = true; this.jumps = 0; this.lastY = g;
      this.padOn = piece;
      if (piece) this.onPiece(piece);
    } else if (this.py > g + 0.1) { if (this.onGround && this.vy <= 0 && this.py - g > 0.6) this.onGround = false; if (this.vy > 0) this.onGround = false; if (!this.onGround) this.padOn = null; }
    if (!this.onGround) this.lastY = Math.max(this.lastY, this.py);
    if (obby) {
      const hit = this.course.barHit(this.px, this.pz, this.py);
      if (hit && this.inv <= 0) { this.vx += hit[0]; this.vz += hit[1]; this.vy = 7; this.onGround = false; this.inv = 0.6; this.hurtK = 1; sfx("bounce"); sfx("clank"); this.shakeK = 0.25; }
      for (const pc of this.course.pieces) if (pc.star && !pc.got && Math.abs(pc.x - this.px) < 1.5 && Math.abs(pc.z - this.pz) < 1.5 && Math.abs(pc.y + 1.6 - (this.py + 1)) < 1.6) {
        pc.got = true; this.world.get("star")?.remove(pc.starSlot); this.addCoins(Math.round(5 * this.coinMul() * (this.powers.double > 0 ? 2 : 1))); sfx("star"); this.spark.burst(pc.x, pc.y + 1.6, pc.z, 12, 5, 0.6, 0.7, COL.gold);
      }
      if (this.py < -3) {
        sfx("splash"); this.glow.burst(this.px, 0.2, this.pz, 18, 6, 0.8, 0.7, COL.water, { grav: 9, up: 1.2 }); this.rings.add(this.px, 0.05, this.pz, 0.4, 3, 0.8, COL.water);
        this.placeHero(this.chk.x, this.chk.z, this.chk.y + 0.4); this.inv = 1; this.pop(this.px, this.py + 2.5, this.pz, "Back to the checkpoint", "#BFF6FF", false);
      }
    }
    // facing and firing
    this.fireCD -= dt; this.kick = Math.max(0, this.kick - dt * 6); this.hurtK = Math.max(0, this.hurtK - dt * 3); this.flip = Math.max(0, this.flip - dt * 2.4);
    const aim = this.findTarget();
    let aimX = 0, aimZ = 0, aimY = 0, have = false;
    if (this.mouseOn && !this.bot) {
      tV.set(this.mouseX, this.mouseY, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
      const tt = (this.py + 1 - this.camera.position.y) / (tV.y || -0.001);
      if (tt > 0) { aimX = this.camera.position.x + tV.x * tt; aimZ = this.camera.position.z + tV.z * tt; aimY = this.py + 1; have = true; }
    } else if (aim) { aimX = aim.x; aimY = aim.y; aimZ = aim.z; have = true; }
    this.aiming = have || this.fireHeld;
    if (have) this.face += angDiff(this.face, Math.atan2(aimX - this.px, aimZ - this.pz)) * Math.min(1, dt * 14);
    else if (im > 0.1) this.face += angDiff(this.face, Math.atan2(ix, iz)) * Math.min(1, dt * 10);
    const busy = this.fish.st === "reel" || this.fish.st === "bite" || this.fish.st === "cast";
    const want = !busy && (this.fireHeld || (this.autoFire && !!aim));
    if (want && this.fireCD <= 0) this.fire(have ? aimX : this.px + Math.sin(this.face) * 10, have ? aimY : this.py + 1.1, have ? aimZ : this.pz + Math.cos(this.face) * 10, aim ? aim.foe : -1);
    // footsteps puff
    if (this.onGround && im > 0.3) { this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.28; if (this.groundAt(this.px, this.pz) < 0.9 && !obby) this.fx.spawn(this.px, this.py + 0.1, this.pz, 0, 0.6, 0, 0.5, 0.5, COL.dust, { grow: 1, alpha: 0.5 }); } }
  }
  private onPiece(p: Piece) {
    const i = this.course.pieces.indexOf(p); this.lastTouch = i;
    if (p.kind === "bounce") { this.vy = 17.5 * (this.powers.spring > 0 ? 1.15 : 1); this.onGround = false; this.jumps = 1; this.padOn = null; sfx("bounce"); this.glow.burst(p.x, p.y + 0.9, p.z, 10, 4, 0.5, 0.6, COL.gold); }
    if (p.kind === "crumble" && p.fall <= 0 && p.down <= 0) { p.fall = 0.75; sfx("clank", { rate: 0.6 }); }
    if (p.kind === "check" && i > 0 && (this.chk.x !== p.x || this.chk.z !== p.z)) {
      this.chk.x = p.x; this.chk.y = p.y + 0.14; this.chk.z = p.z; sfx("item"); this.glow.burst(p.x, p.y + 1, p.z, 16, 4, 0.7, 0.6, COL.goal); this.pop(p.x, p.y + 3, p.z, "Checkpoint!", "#7AF2D8", true);
    }
    if (i > this.bestPiece) { this.bestPiece = i; this.prog = i; }
    if (p.kind === "finish" && !this.course.done) { this.course.done = true; this.prog = this.phase.goal; this.spark.burst(p.x, p.y + 3, p.z, 30, 8, 1.2, 0.9, COL.gold, { grav: 5 }); this.phaseClear(); }
  }
  private dust(x: number, y: number, z: number, n: number) { this.fx.burst(x, y + 0.2, z, n, 2.5, 0.6, 0.7, COL.dust, { grow: 1.2, drag: 3, up: 0.3, alpha: 0.6 }); }
  private tgt = { x: 0, y: 0, z: 0, foe: -1 };
  /** the auto-aim target: the nearest raccoon (or tower, cage, boss) in range, favouring what's in front of you */
  private findTarget(): { x: number; y: number; z: number; foe: number } | null {
    const range = this.gun.range * (this.powers.giant > 0 ? 1.2 : 1), fx = Math.sin(this.face), fz = Math.cos(this.face);
    let best = 1e9, found = false;
    // a tower or cage you stand next to wins over the raccoons it keeps spitting out, unless one is right in your face
    const consider = (x: number, y: number, z: number, foe: number, r: number) => {
      const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz) - r; if (d > range) return;
      const front = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
      let s = d * (1.35 - front * 0.35);
      if ((foe === -3 || foe === -4) && d < 8) s *= 0.3; else if (foe >= 0 && this.foes[foe].k === "spy") s *= 0.3; else if (foe >= 0 && d < 2.6) s *= 0.4;
      if (s < best) { best = s; this.tgt.x = x; this.tgt.y = y; this.tgt.z = z; this.tgt.foe = foe; found = true; }
    };
    for (const f of this.foes) if (f.on && f.under <= 0 && !(f.k === "spy" && f.st === 0)) consider(f.x, f.y + f.d.h * 0.5 + f.d.fly, f.z, f.i, f.d.r);
    for (const t of this.towers) if (t.on) consider(t.x, this.terrain.height(t.x, t.z) + 2.5, t.z, -3, 1.5);
    for (const c of this.cages) if (c.on) consider(c.x, this.terrain.height(c.x, c.z) + 1.2, c.z, -4, 1);
    if (this.bossI.on && this.boss && this.bossI.st !== "enter" && this.bossI.st !== "down") { const b = this.bossI, rg = this.boss.rig; consider(b.x, this.groundAt(b.x, b.z) + rg.height * 0.5 + rg.fly, b.z, -2, rg.hitR); }
    return found ? this.tgt : null;
  }
  private fire(tx: number, ty: number, tz: number, foe: number) {
    const g = this.gun, rate = g.rate * (this.powers.rapid > 0 ? 2 : 1);
    this.fireCD = 1 / rate; this.kick = 1;
    this.heroRig.muzzle.getWorldPosition(tV2);
    const ox = tV2.x, oy = tV2.y, oz = tV2.z, dx = tx - ox, dz = tz - oz, dist = Math.max(2, Math.hypot(dx, dz)), base = Math.atan2(dx, dz);
    const dmg = g.dmg * (1 + this.up("power") * 0.12) * (this.powers.giant > 0 ? 1.6 : 1);
    for (let k = 0; k < g.pellets; k++) {
      const off = g.pellets > 1 && g.id !== "twin" ? (k - (g.pellets - 1) / 2) * g.spread : (Math.random() - 0.5) * g.spread;
      const a = base + off, lat = g.id === "twin" ? (k - 0.5) * 0.35 : 0;
      const s = this.shot(ox + Math.cos(a) * lat, oy, oz - Math.sin(a) * lat); if (!s) break;
      if (g.lob) { const D = Math.min(dist, g.range), T = D / g.speed; s.vx = Math.sin(a) * g.speed; s.vz = Math.cos(a) * g.speed; s.vy = (ty - oy + 0.5 * GRAV * T * T) / T; s.life = T + 0.4; }
      else { const vy = clamp((ty - oy) / dist, -0.5, 0.5); s.vx = Math.sin(a) * g.speed; s.vz = Math.cos(a) * g.speed; s.vy = vy * g.speed; s.life = (g.range / g.speed) * 1.15; }
      s.dmg = dmg; s.foe = false; s.pierce = g.pierce; s.splash = g.splash; s.home = g.home ? foe : -1; s.chain = g.chain; s.lob = g.lob; s.col.set(k % 2 ? g.color2 : g.color); s.size = g.size; s.spin = g.id === "starfish" ? 1 : 0;
    }
    sfx(g.snd as WishSfx, { rate: 0.94 + Math.random() * 0.12, pan: 0 });
    this.glow.spawn(ox, oy, oz, 0, 0, 0, 0.09, 0.9, tC.set(g.color));
  }
  private shot(x: number, y: number, z: number): Shot | null {
    for (const s of this.shots) if (!s.on) { s.on = true; s.x = x; s.y = y; s.z = z; s.last = -1; s.fake = false; s.home = -1; s.chain = 0; s.pierce = 0; s.splash = 0; s.lob = false; s.spin = 0; return s; }
    return null;
  }
  throwBomb() {
    if (this.mode !== "play") return;
    if (this.bombs <= 0) { sfx("tap", { rate: 0.6 }); this.opts.onEvent({ type: "toast", text: "Out of bombs: grab a bomb crate", tone: "bad" }); return; }
    const b = this.hbombs.find((x) => !x.on); if (!b) return;
    const aim = this.findTarget(), tx = aim ? aim.x : this.px + Math.sin(this.face) * 9, tz = aim ? aim.z : this.pz + Math.cos(this.face) * 9;
    const T = 0.8, gy = Math.max(0, this.groundAt(tx, tz));
    b.on = true; b.x = this.px; b.y = this.py + 1.6; b.z = this.pz; b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = (gy - b.y + 0.5 * GRAV * T * T) / T; b.def = this.bombDef; b.sub = false;
    this.bombs--; this.opts.onBombs(this.bombs); sfx("throw"); sfx("fuse", { delay: 0.1 }); this.kick = 1; this.stopFishing();
  }
  private updateHBombs(dt: number) {
    for (const b of this.hbombs) {
      if (!b.on) continue;
      b.vy -= GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (Math.random() < 0.6) this.glow.spawn(b.x, b.y + 0.3, b.z, 0, 0.5, 0, 0.25, 0.35, COL.fire);
      const g = Math.max(-0.2, this.groundAt(b.x, b.z));
      if (b.y <= g && b.vy < 0) { b.on = false; this.blast(b.x, g, b.z, b.def, b.sub ? 0.55 : 1); }
    }
  }
  /** a bomb goes off: damage, the bomb's special effect, a flash, a shockwave and a camera shake */
  private blast(x: number, y: number, z: number, def: BombDef, k: number) {
    const r = def.radius * k * (this.powers.giant > 0 ? 1.2 : 1), dmg = def.dmg * k * (1 + this.up("power") * 0.12);
    for (const f of this.foes) {
      if (!f.on || f.under > 0) continue;
      const d = Math.hypot(f.x - x, f.z - z); if (d > r + f.d.r) continue;
      if (def.slow) f.slow = def.slow; if (def.freeze) f.frozen = def.freeze; if (def.stun) f.stun = def.stun;
      if (f.k === "spy" && f.st === 0) this.reveal(f);
      this.hitFoe(f, dmg * (1 - 0.4 * clamp(d / r, 0, 1)), x, z, true);
    }
    for (const t of this.towers) if (t.on && Math.hypot(t.x - x, t.z - z) < r + 1.6) this.hitTower(t, dmg);
    for (const c of this.cages) if (c.on && Math.hypot(c.x - x, c.z - z) < r + 1) this.hitCage(c, dmg);
    if (this.bossI.on && this.boss && Math.hypot(this.bossI.x - x, this.bossI.z - z) < r + this.boss.rig.hitR) this.hitBoss(dmg);
    if (def.cluster && k >= 1) for (let i = 0; i < def.cluster; i++) {
      const s = this.hbombs.find((h) => !h.on); if (!s) break; const a = (i / def.cluster) * 6.28;
      s.on = true; s.x = x; s.y = y + 0.5; s.z = z; s.vx = Math.cos(a) * 5; s.vz = Math.sin(a) * 5; s.vy = 9; s.def = def; s.sub = true;
    }
    if (def.id === "nova") { for (const s of this.shots) if (s.foe) s.on = false; for (const w of this.warns) w.on = false; }
    const col = tC.set(def.color);
    this.glow.burst(x, y + 0.8, z, Math.round(26 * k) + 6, 10 * k, 0.7, 1.6 * k, col, { drag: 2.5, up: 0.6 });
    this.glow.spawn(x, y + 1, z, 0, 0, 0, 0.25, r * 1.6, COL.white);
    this.fx.burst(x, y + 0.5, z, Math.round(16 * k) + 4, 4 * k, 1.2, 1.8 * k, def.freeze ? COL.ice : COL.smoke, { grow: 1.8, drag: 2, up: 0.5, alpha: 0.7 });
    this.spark.burst(x, y + 0.6, z, Math.round(14 * k), 12 * k, 0.6, 0.6, COL.gold, { grav: 14, up: 0.8 });
    this.rings.add(x, y + 0.15, z, 0.5, r * 1.2, 0.6, col);
    this.shakeK = Math.max(this.shakeK, 0.35 + 0.4 * k);
    const pan = this.panOf(x, z);
    sfx(def.id === "jelly" ? "jelly" : def.id === "frost" ? "freeze" : def.id === "thunder" ? "thunder" : def.id === "nova" ? "nova" : k < 1 ? "boom" : "boom_big", { pan, rate: k < 1 ? 1.25 : 1 });
  }
  private panOf(x: number, z: number) { tV2.set(x, 0, z).project(this.camera); return clamp(tV2.x * 0.8, -0.9, 0.9); }
  hurtHero(dmg: number, fx: number, fz: number) {
    if (this.mode !== "play" || this.inv > 0) return;
    if (this.powers.shield > 0) { sfx("shield"); this.glow.burst(this.px, this.py + 1, this.pz, 8, 3, 0.4, 0.7, COL.water); this.inv = 0.25; return; }
    dmg *= 1 - Math.min(0.48, this.up("armor") * 0.06);
    this.hp -= dmg; this.inv = 0.45; this.hurtK = 1; this.calmT = 0;
    const dx = this.px - fx, dz = this.pz - fz, d = Math.hypot(dx, dz) || 1; this.vx += (dx / d) * 7; this.vz += (dz / d) * 7; if (this.onGround) { this.vy = 4.5; this.onGround = false; }
    sfx("hurt", { rate: 0.95 + Math.random() * 0.1 }); this.shakeK = Math.max(this.shakeK, 0.3);
    this.pop(this.px, this.py + 2.6, this.pz, `-${Math.round(dmg)}`, "#FF6A6A", false);
    // a knock while reeling yanks the line (it can snap); it never just drops the fish
    if (this.fish.st === "reel") this.fish.tension = Math.min(1, this.fish.tension + 0.3);
    if (this.hp <= 0) { this.hp = 0; this.ko(); }
  }

  // ---------------------------------------------------------------- the Rummage Gang
  private tot: Totals = { raccoons: 0, fish: 0, rescued: 0, chests: 0, bosses: 0 }; private hitSfxT = 0; private chitT = 0;
  private spawnFoe(k: FK, x: number, z: number): Foe | null {
    const f = this.foes.find((q) => !q.on); if (!f) return null;
    const d = FOE[k], p = this.phase;
    f.on = true; f.k = k; f.d = d; f.b = this.world.batch(d.model, 40); f.x = x; f.z = z; f.y = Math.max(0, this.groundAt(x, z)); f.vx = f.vz = 0; f.face = Math.atan2(this.px - x, this.pz - z);
    f.max = f.hp = d.hp * p.hp * (k === "tank" || k === "balloon" ? 0.8 + p.d : 1); f.t = Math.random() * 2; f.cd = 1 + Math.random() * 1.5; f.st = 0; f.stun = 0; f.frozen = 0; f.slow = 0; f.hit = 0; f.walk = 0; f.tx = x; f.tz = z;
    f.under = k === "digger" ? 1 : 0; f.loot = 0; f.tag = -1; f.boss = false; f.spd = 0.9 + Math.random() * 0.25; f.ph = Math.random() * 6; f.ice = false;
    f.slot = f.b.add(x, f.y, z, f.face, 1, d.a, d.b, "#FFFFFF");
    if (!f.under) this.fx.burst(x, f.y + 0.6, z, 8, 3, 0.6, 1.0, COL.dust, { grow: 1.2, drag: 3, alpha: 0.7 });
    this.chitT -= 1; if (this.chitT < 0) { this.chitT = 2; sfx(k === "kart" ? "kart" : k === "tank" ? "tank" : k === "glider" || k === "balloon" ? "glide" : "chitter", { pan: this.panOf(x, z), rate: 0.9 + Math.random() * 0.2 }); }
    return f;
  }
  private dropFoe(f: Foe) { if (f.b && f.slot >= 0) f.b.remove(f.slot); f.on = false; f.slot = -1; if (f.i === this.thief) this.thief = -1; }
  private pickFoe(): FoeKind {
    const p = this.phase, list = p.foes;
    if (p.kind === "cafe" && this.stage >= 20 && Math.random() < 0.25) return "thief";
    if (p.kind === "dig" && list.includes("digger") && Math.random() < 0.35) return "digger";
    if ((p.kind === "camp" || p.kind === "build") && list.includes("patcher") && Math.random() < 0.3) return "patcher";
    let tot = 0; for (const k of list) tot += FOE_W[k];
    let r = Math.random() * tot; for (const k of list) { r -= FOE_W[k]; if (r <= 0) return k; }
    return "scamp";
  }
  private spawnPoint(cx: number, cz: number, r0: number, r1: number): [number, number] | null {
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * 6.28, r = r0 + Math.random() * (r1 - r0), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (this.groundAt(x, z) < 0.3 || Math.hypot(x - this.px, z - this.pz) < 12 || !this.world.free(x, z, 1)) continue;
      return [x, z];
    }
    return null;
  }
  private meleeHit(f: Foe, onTree: boolean) {
    const dmg = f.d.dmg * this.phase.dmg;
    if (onTree) { this.treeHp -= f.d.dmg * 0.00035 * this.treeK; this.glow.burst(f.x, f.y + 1.5, f.z, 4, 2, 0.4, 0.5, COL.magic); sfx("hit", { pan: this.panOf(f.x, f.z), rate: 0.7 }); }
    else this.hurtHero(dmg, f.x, f.z);
  }
  private enemyLob(fx: number, fy: number, fz: number, tx: number, tz: number, r: number, dur: number, dmg: number, col: THREE.Color, kind = 0) {
    if (!this.addWarn(tx, tz, r, dur, dmg, col, kind)) return;
    const s = this.shot(fx, fy, fz); if (!s) return;
    const gy = Math.max(0, this.groundAt(tx, tz)); s.fake = true; s.foe = true; s.lob = true; s.vx = (tx - fx) / dur; s.vz = (tz - fz) / dur; s.vy = (gy - fy + 0.5 * GRAV * dur * dur) / dur; s.life = dur; s.col.copy(col); s.size = kind === 1 ? 0.7 : 0.42; s.dmg = 0;
  }
  private updateFoes(dt: number, ai: boolean) {
    const p = this.phase, hx = this.px, hz = this.pz;
    for (const f of this.foes) {
      if (!f.on) continue;
      f.hit = Math.max(0, f.hit - dt * 5);
      if (f.frozen > 0) { f.frozen -= dt; if (!f.ice && f.b) { f.ice = true; f.b.color(f.slot, "#BFF6FF", "#E0FFFF"); } if (f.frozen <= 0 && f.b) { f.ice = false; f.b.color(f.slot, f.d.a, f.d.b); } continue; }
      if (f.stun > 0) { f.stun -= dt; if (Math.random() < dt * 6) this.spark.spawn(f.x + (Math.random() - 0.5), f.y + f.d.h + 0.3, f.z + (Math.random() - 0.5), 0, 0.5, 0, 0.4, 0.4, COL.gold); continue; }
      if (!ai) { f.vx *= 0.9; f.vz *= 0.9; continue; }
      f.slow = Math.max(0, f.slow - dt); f.t += dt; f.cd -= dt;
      const sp = f.d.speed * f.spd * (f.slow > 0 ? 0.45 : 1);
      let tx = hx, tz = hz, onTree = false;
      if (p.kind === "defend" && f.k !== "glider" && f.k !== "balloon" && f.k !== "kart") { const t = this.lm.tree; if (Math.hypot(hx - f.x, hz - f.z) > 6.5) { tx = t.x; tz = t.z; onTree = true; } }
      let dx = tx - f.x, dz = tz - f.z; const d = Math.hypot(dx, dz) || 0.01; dx /= d; dz /= d;
      const reach = onTree ? 3.4 : f.d.range;
      let mx = 0, mz = 0, look = true;
      switch (f.k) {
        case "scamp": case "bruiser": case "patcher": case "digger": {
          // patchers mend damaged towers and knock materials off scaffolds; diggers tunnel up to you (or to the treasure)
          if (f.k === "patcher" && f.st === 0) {
            const tw = this.towers.find((t) => t.on && t.hp < t.max * 0.95), sc = this.scafs.find((s) => s.on && !s.built && s.have > 0);
            const T = tw ?? sc; if (T) {
              const ddx = T.x - f.x, ddz = T.z - f.z, dd = Math.hypot(ddx, ddz) || 1;
              if (dd > 2.6) { mx = (ddx / dd) * sp; mz = (ddz / dd) * sp; } else if (tw) { tw.hp = Math.min(tw.max, tw.hp + 14 * p.hp * dt); if (Math.random() < dt * 5) this.glow.spawn(tw.x, this.terrain.height(tw.x, tw.z) + 2 + Math.random() * 3, tw.z, 0, 1, 0, 0.6, 0.6, COL.heal); }
              else if (sc && f.cd <= 0) { sc.have = Math.max(0, sc.have - 1); sc.prog = 0; f.cd = 3; sfx("clank", { pan: this.panOf(f.x, f.z) }); this.pop(sc.x, 3.5, sc.z, "Wrecked a plank!", "#FF8A6A", false); }
              break;
            }
          }
          if (f.k === "digger" && f.under > 0) {
            let gx = tx, gz = tz; const sp2 = p.kind === "dig" ? this.spots.find((s) => s.on) : undefined; if (sp2) { gx = sp2.x; gz = sp2.z; }
            const ddx = gx - f.x, ddz = gz - f.z, dd = Math.hypot(ddx, ddz) || 1;
            mx = (ddx / dd) * sp * 1.35; mz = (ddz / dd) * sp * 1.35; look = false;
            if (Math.random() < dt * 9) this.fx.spawn(f.x, f.y + 0.1, f.z, 0, 0.8, 0, 0.6, 0.6, COL.dirt, { grow: 0.8, alpha: 0.8 });
            if (dd < (sp2 ? 1.0 : 2.4) && f.t > 1.2) { f.under = 0; f.t = 0; f.st = sp2 ? 3 : 0; f.tag = sp2 ? this.spots.indexOf(sp2) : -1; f.cd = 0.4; sfx("burrow", { pan: this.panOf(f.x, f.z) }); this.fx.burst(f.x, f.y + 0.3, f.z, 12, 4, 0.7, 1, COL.dirt, { grav: 8, up: 1 }); }
            break;
          }
          if (f.k === "digger" && f.st === 3) {
            const s = this.spots[f.tag]; look = false;
            if (!s || !s.on) { f.st = 0; break; }
            s.steal += dt; if (Math.random() < dt * 8) this.fx.spawn(s.x, this.terrain.height(s.x, s.z) + 0.2, s.z, (Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 3, 0.6, 0.4, COL.dirt, { grav: 9 });
            if (s.steal > 4.5) { this.stealSpot(s); f.st = 0; f.under = 1; f.t = 0; }
            break;
          }
          if (f.k === "digger" && f.t > 6 && f.st === 0) { f.under = 1; f.t = 0; sfx("burrow", { pan: this.panOf(f.x, f.z), rate: 0.8 }); this.fx.burst(f.x, f.y + 0.3, f.z, 10, 3, 0.6, 1, COL.dirt, { grav: 8 }); break; }
          if (f.st === 0) { if (d > reach) { mx = dx * sp; mz = dz * sp; } else if (f.cd <= 0) { f.st = 1; f.t = 0; } }
          else if (f.st === 1 && f.t > (f.k === "bruiser" ? 0.55 : 0.35)) { if (d < reach + 0.8) this.meleeHit(f, onTree); f.st = 0; f.cd = 1.1 + Math.random() * 0.5; if (f.k === "bruiser" && !onTree) { this.shakeK = Math.max(this.shakeK, 0.2); this.rings.add(f.x + dx * 1.5, f.y + 0.1, f.z + dz * 1.5, 0.4, 2.6, 0.4, COL.dust); } }
          break;
        }
        case "slinger": case "bomber": case "tank": {
          const want = f.k === "tank" ? 14 : 9;
          if (onTree) { if (d > 9) { mx = dx * sp; mz = dz * sp; } }
          else if (d > want + 3) { mx = dx * sp; mz = dz * sp; } else if (d < want - 3) { mx = -dx * sp * 0.7; mz = -dz * sp * 0.7; } else { const s = f.i % 2 ? 1 : -1; mx = -dz * sp * 0.5 * s; mz = dx * sp * 0.5 * s; }
          if (f.cd <= 0 && d < f.d.range + (onTree ? 2 : 0)) {
            const dmg = f.d.dmg * p.dmg;
            if (f.k === "slinger") {
              const s = this.shot(f.x, f.y + 1.4, f.z);
              if (s) { const lx = tx + this.vx * 0.3, lz = tz + this.vz * 0.3, ddx = lx - f.x, ddz = lz - f.z, dd = Math.hypot(ddx, ddz) || 1; s.foe = true; s.vx = (ddx / dd) * 17; s.vz = (ddz / dd) * 17; s.vy = ((this.py + 1) - (f.y + 1.4)) / dd * 17; s.life = 1.6; s.dmg = onTree ? 0 : dmg; s.col.set("#E8E2DA"); s.size = 0.22; if (onTree) this.meleeHit(f, true); }
              f.cd = 1.7 + Math.random() * 0.8; sfx("sling", { pan: this.panOf(f.x, f.z) });
            } else if (f.k === "bomber") { this.enemyLob(f.x, f.y + 1.8, f.z, tx + this.vx * 0.4, tz + this.vz * 0.4, 2.6, 1.15, onTree ? 0 : dmg, COL.fire); if (onTree) this.treeHp -= 0.004 * this.treeK; f.cd = 3 + Math.random(); sfx("fuse", { pan: this.panOf(f.x, f.z) }); }
            else { this.enemyLob(f.x + Math.sin(f.face) * 2, f.y + 2.4, f.z + Math.cos(f.face) * 2, tx, tz, 3.6, 1.35, onTree ? 0 : dmg, COL.warn, 1); if (onTree) this.treeHp -= 0.008 * this.treeK; f.cd = 3.4; sfx("cannon", { pan: this.panOf(f.x, f.z), rate: 0.7 }); }
          }
          break;
        }
        case "kart": {
          if (f.st === 0) { f.tx = hx + dx * 9; f.tz = hz + dz * 9; f.st = 4; f.t = 0; sfx("kart", { pan: this.panOf(f.x, f.z) }); }
          if (f.st === 4) { const ddx = f.tx - f.x, ddz = f.tz - f.z, dd = Math.hypot(ddx, ddz) || 1; mx = (ddx / dd) * sp; mz = (ddz / dd) * sp; look = false; if (dd < 1.5 || f.t > 3.2) { f.st = 5; f.t = 0; } }
          if (f.st === 5) { look = true; if (f.t > 1) f.st = 0; }
          if (Math.hypot(hx - f.x, hz - f.z) < f.d.r + HERO_R + 0.3 && f.cd <= 0) { this.meleeHit(f, false); f.cd = 1; }
          break;
        }
        case "glider": case "balloon": {
          const a = f.t * (f.k === "glider" ? 0.8 : 0.3) + f.i, rr = f.k === "glider" ? 6 : 3;
          const gx = hx + Math.cos(a) * rr - f.x, gz = hz + Math.sin(a) * rr - f.z, gd = Math.hypot(gx, gz) || 1; mx = (gx / gd) * sp; mz = (gz / gd) * sp; look = false;
          if (f.cd <= 0 && d < 12) { this.enemyLob(f.x, f.y + f.d.fly, f.z, hx + this.vx * 0.5, hz + this.vz * 0.5, f.k === "glider" ? 2.2 : 3, f.k === "glider" ? 0.9 : 1.2, f.d.dmg * p.dmg, f.k === "glider" ? COL.dirt : COL.fire); f.cd = f.k === "glider" ? 2.6 : 3.2; sfx("whoosh", { pan: this.panOf(f.x, f.z), rate: 1.3 }); }
          break;
        }
        case "thief": {
          if (f.boss) {
            // the pearl thief: runs away, turning back toward the middle near the coast, and stops now and then to laugh at you
            const away = Math.hypot(hx - f.x, hz - f.z);
            if (f.st === 6) { look = true; if (f.t > 1.3) { f.st = 0; f.t = 0; } break; }
            let ax = f.x - hx, az = f.z - hz; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
            const rc = this.terrain.coast(Math.atan2(f.z, f.x)), out = Math.hypot(f.x, f.z) / rc;
            if (out > 0.62) { const k = (out - 0.62) * 4; ax -= (f.x / (rc * out)) * k; az -= (f.z / (rc * out)) * k; }
            ax += Math.sin(f.t * 0.7 + f.i) * 0.5; az += Math.cos(f.t * 0.6) * 0.5; const l2 = Math.hypot(ax, az) || 1;
            const fs = away > 22 ? sp * 0.55 : sp; mx = (ax / l2) * fs; mz = (az / l2) * fs; look = false;
            if (f.t > 4.5 + (f.i % 3) && away < 26) { f.st = 6; f.t = 0; sfx("laugh", { pan: this.panOf(f.x, f.z) }); this.pop(f.x, f.y + 3, f.z, "Nyah nyah!", "#FFD23A", false); }
            break;
          }
          if (f.st === 2) { mx = -dx * sp; mz = -dz * sp; look = false; if (d > 36) { this.dropFoe(f); continue; } break; }
          if (d > 1.4) { mx = dx * sp; mz = dz * sp; }
          else if (f.cd <= 0) { const n = Math.min(this.coins, Math.round(5 + p.d * 25)); if (n > 0) { this.coins -= n; f.loot = n; this.opts.onCoins(this.coins); this.opts.onEvent({ type: "toast", text: `A thief nabbed ${n} coins! Splat it to get them back`, tone: "bad" }); sfx("laugh"); } f.st = 2; f.cd = 2; }
          break;
        }
        case "spy": {
          const near = Math.hypot(hx - f.x, hz - f.z);
          if (f.st === 0) {
            if (near < 5.5) { this.reveal(f); break; }
            const ddx = f.tx - f.x, ddz = f.tz - f.z, dd = Math.hypot(ddx, ddz);
            if (dd < 0.6 || f.t > 6) { const z = this.zoneOf(p.zone), a = Math.random() * 6.28, r = Math.random() * z.r * 0.9; f.tx = z.x + Math.cos(a) * r; f.tz = z.z + Math.sin(a) * r; f.t = 0; if (this.groundAt(f.tx, f.tz) < 0.4) { f.tx = z.x; f.tz = z.z; } }
            else { mx = (ddx / dd) * sp; mz = (ddz / dd) * sp; }
            look = false;
          } else { const fs = near > 24 ? sp * 1.2 : sp * 2.7; mx = -dx * fs; mz = -dz * fs; look = false; const rc = this.terrain.coast(Math.atan2(f.z, f.x)); if (Math.hypot(f.x, f.z) > rc * 0.7) { mx -= f.x * 0.05 * fs; mz -= f.z * 0.05 * fs; } }
          break;
        }
        default: break;
      }
      // move, stay out of the sea, out of trees, houses and each other
      const fly = f.d.fly > 0;
      f.vx += (mx - f.vx) * Math.min(1, dt * 8); f.vz += (mz - f.vz) * Math.min(1, dt * 8);
      let nx = f.x + f.vx * dt, nz = f.z + f.vz * dt;
      if (!fly && this.groundAt(nx, nz) < -1) { if (this.groundAt(nx, f.z) >= -1) nz = f.z; else if (this.groundAt(f.x, nz) >= -1) nx = f.x; else { nx = f.x; nz = f.z; f.vx = f.vz = 0; } }
      const pp = tV.set(nx, 0, nz);
      if (!fly && f.under <= 0) this.world.pushOut(pp, f.d.r * 0.8, f.y + 0.3);
      f.x = pp.x; f.z = pp.z; f.y = Math.max(fly ? 0.5 : -0.3, this.groundAt(f.x, f.z));
      if (!fly && f.under <= 0) { const ex = f.x - hx, ez = f.z - hz, ed = Math.hypot(ex, ez), rr = f.d.r + HERO_R * this.giantK; if (ed < rr && ed > 0.01) { f.x = hx + (ex / ed) * rr; f.z = hz + (ez / ed) * rr; if (this.powers.giant > 0 && f.k !== "tank") this.hitFoe(f, 60 * dt * 10, hx, hz, true); } }
      const v = Math.hypot(f.vx, f.vz); f.walk = Math.min(1, v / Math.max(1, f.d.speed));
      if (look && (f.st === 1 || d < f.d.range * 1.3 || v < 0.3)) f.face += angDiff(f.face, Math.atan2(tx - f.x, tz - f.z)) * Math.min(1, dt * 8);
      else if (v > 0.3) f.face += angDiff(f.face, Math.atan2(f.vx, f.vz)) * Math.min(1, dt * 8);
    }
    // keep the crowd from stacking up
    for (let a = 0; a < this.foes.length; a++) {
      const A = this.foes[a]; if (!A.on || A.d.fly > 0 || A.under > 0) continue;
      for (let b = a + 1; b < this.foes.length; b++) {
        const B = this.foes[b]; if (!B.on || B.d.fly > 0 || B.under > 0) continue;
        const dx = B.x - A.x, dz = B.z - A.z, rr = (A.d.r + B.d.r) * 0.9, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2), push = (rr - d) * 0.5; A.x -= (dx / d) * push; A.z -= (dz / d) * push; B.x += (dx / d) * push; B.z += (dz / d) * push; }
      }
    }
  }
  private renderFoes(dt: number) {
    for (const f of this.foes) {
      if (!f.on || !f.b) continue;
      f.ph += dt * (2 + f.walk * 9) * (f.frozen > 0 || f.stun > 0 ? 0 : 1);
      const fly = f.d.fly > 0 ? f.d.fly + Math.sin(this.time * 1.5 + f.i) * 0.5 : 0;
      const y = f.y + fly + (f.under > 0 ? -2.6 : 0) + (f.st === 6 ? Math.abs(Math.sin(this.time * 9)) * 0.5 : 0);
      const tilt = f.k === "glider" ? Math.sin(this.time * 1.2 + f.i) * 0.25 : f.k === "kart" ? 0 : 0;
      f.b.place(f.slot, f.x, y, f.z, f.face, 1, 1, 0, tilt);
      const arms = f.st === 1 ? 0.8 : f.st === 2 || f.st === 6 ? 1 : f.k === "glider" ? 1 : f.st === 3 ? 0.5 + Math.abs(Math.sin(this.time * 8)) * 0.4 : 0;
      f.b.setAnim(f.slot, f.ph, f.k === "kart" || f.k === "tank" || f.k === "balloon" ? 0 : f.walk, arms, f.hit);
    }
  }
  hitFoe(f: Foe, dmg: number, sx: number, sz: number, splash: boolean) {
    if (!f.on || f.under > 0) return;
    if (f.k === "bruiser" && !splash) {
      const ax = Math.sin(f.face), az = Math.cos(f.face), dx = sx - f.x, dz = sz - f.z, dd = Math.hypot(dx, dz) || 1;
      if ((dx * ax + dz * az) / dd > 0.45) { dmg *= 0.25; if (this.hitSfxT <= 0) sfx("clank", { pan: this.panOf(f.x, f.z) }); this.spark.burst(f.x + ax, f.y + 1.6, f.z + az, 3, 4, 0.25, 0.4, COL.white); }
    }
    f.hp -= dmg; f.hit = 1;
    if (f.k === "spy" && f.st === 0) this.reveal(f);
    if (f.boss) f.slow = 0.45;
    if (dmg >= 14) this.pop(f.x, f.y + f.d.h + f.d.fly + 0.6, f.z, `${Math.round(dmg)}`, dmg >= 50 ? "#FFE07A" : "#FFFFFF", dmg >= 50);
    if (this.hitSfxT <= 0) { this.hitSfxT = 0.06; sfx("hit", { pan: this.panOf(f.x, f.z), rate: 0.9 + Math.random() * 0.25 }); }
    if (f.hp <= 0) this.killFoe(f);
  }
  private reveal(f: Foe) {
    if (f.st !== 0 || !f.b) return;
    f.b.remove(f.slot); f.b = this.world.batch("thief", 40); f.slot = f.b.add(f.x, f.y, f.z, f.face, 1, "#B89A6A", "#3A3A4A"); f.st = 2; f.t = 0;
    sfx("squeak", { pan: this.panOf(f.x, f.z) }); this.pop(f.x, f.y + 3, f.z, "A spy!", "#FFD23A", true); this.spark.burst(f.x, f.y + 1.5, f.z, 14, 5, 0.6, 0.6, COL.gold);
  }
  private killFoe(f: Foe) {
    const p = this.phase, x = f.x, y = f.y + f.d.fly, z = f.z, big = f.k === "tank" || f.k === "balloon" || f.boss, pan = this.panOf(x, z);
    sfx(big ? "boom_big" : "splat", { pan, rate: big ? 1 : 0.9 + Math.random() * 0.25 });
    this.glow.burst(x, y + 1, z, big ? 30 : 12, big ? 9 : 6, 0.5, big ? 1.6 : 0.9, COL.splat, { drag: 3 });
    this.fx.burst(x, y + 0.8, z, big ? 18 : 6, big ? 5 : 3, 0.8, big ? 2 : 1.2, COL.smoke, { grow: 1.5, drag: 2.5, alpha: 0.6 });
    this.spark.burst(x, y + 1.2, z, big ? 20 : 6, 6, 0.6, 0.5, COL.gold, { grav: 10, up: 0.8 });
    if (big) { this.rings.add(x, y + 0.2, z, 0.5, 6, 0.7, COL.fire); this.shakeK = Math.max(this.shakeK, 0.5); }
    const cv = Math.max(1, Math.round(1 + p.d * 5)), n = Math.ceil(f.d.coin * (0.6 + Math.random() * 0.6));
    for (let k = 0; k < Math.min(n, 12); k++) this.addPick("coin", x, y + 1, z, cv * (n > 12 ? Math.ceil(n / 12) : 1));
    if (f.loot > 0) { this.addPick("gem", x, y + 1, z, f.loot * 2); f.loot = 0; }
    const r = Math.random();
    if (big || r < 0.045) this.addPick("power", x, y + 1, z, 0);
    else if (r < 0.12 && this.hp < this.hpMax * 0.75) this.addPick("heart", x, y + 1, z, 0);
    else if (r < (this.bombs < 2 ? 0.2 : 0.15)) this.addPick("bombcrate", x, y + 1, z, 0);
    this.tot.raccoons++;
    if (f.k !== "spy") this.killsPhase++;
    if (p.kind === "raid") this.prog = this.killsPhase;
    if (f.k === "spy" && p.kind === "spy") { this.prog++; this.addCoins(Math.round(15 * this.coinMul())); }
    if (f.boss && p.kind === "chase") { this.addPick("pearl", x, y + 1, z, 0); this.pearlOut = true; this.opts.onEvent({ type: "toast", text: "Caught! Grab the Wish Pearl", tone: "good" }); }
    this.combo++; this.comboT = 2.6;
    if (this.combo % 10 === 0) { const b = Math.round(this.combo * 2 * this.coinMul()); this.addCoins(b); this.pop(this.px, this.py + 3.2, this.pz, `Splat streak x${this.combo}! +${b}`, "#FFD23A", true); sfx("coins"); }
    this.dropFoe(f);
  }
  private hitTower(t: Tower, dmg: number) {
    t.hp -= dmg; const y = this.terrain.height(t.x, t.z);
    if (Math.random() < 0.4) this.spark.burst(t.x, y + 2 + Math.random() * 3, t.z, 3, 5, 0.3, 0.4, COL.white);
    if (this.hitSfxT <= 0) { this.hitSfxT = 0.07; sfx("clank", { pan: this.panOf(t.x, t.z), rate: 0.8 + Math.random() * 0.3 }); }
    if (t.hp > 0) return;
    t.on = false; this.world.get("junktower")?.remove(t.slot); this.world.cols[t.col].on = false;
    sfx("crash", { pan: this.panOf(t.x, t.z) }); this.shakeK = Math.max(this.shakeK, 0.5);
    this.fx.burst(t.x, y + 2, t.z, 22, 6, 1.2, 2.2, COL.smoke, { grow: 1.6, drag: 2 }); this.glow.burst(t.x, y + 2, t.z, 24, 8, 0.6, 1.4, COL.fire);
    this.spark.burst(t.x, y + 3, t.z, 20, 9, 0.8, 0.6, COL.gold, { grav: 12 }); this.rings.add(t.x, y + 0.2, t.z, 1, 7, 0.7, COL.fire);
    for (let k = 0; k < 6; k++) this.addPick("coin", t.x, y + 2, t.z, Math.max(1, Math.round(2 + this.phase.d * 6)));
    if (Math.random() < 0.5) this.addPick("power", t.x, y + 2, t.z, 0);
    this.pop(t.x, y + 6, t.z, "Smashed!", "#FFD23A", true);
    if (this.phase.kind === "camp") this.prog++;
  }
  private hitCage(c: Cage, dmg: number) {
    c.hp -= dmg; const y = this.terrain.height(c.x, c.z);
    if (this.hitSfxT <= 0) { this.hitSfxT = 0.07; sfx("clank", { pan: this.panOf(c.x, c.z), rate: 1.2 }); }
    if (c.hp > 0) return;
    c.on = false; this.world.get("cage")?.remove(c.slot); this.world.cols[c.col].on = false;
    sfx("cage", { pan: this.panOf(c.x, c.z) }); sfx("cheer", { delay: 0.2, pan: this.panOf(c.x, c.z) });
    this.spark.burst(c.x, y + 1.5, c.z, 18, 6, 0.8, 0.6, COL.gold); this.glow.burst(c.x, y + 1.2, c.z, 14, 5, 0.6, 0.8, COL.goal);
    const v = this.vills[c.vill]; if (v && v.on) { v.st = 4; v.cheer = 1.6; v.t = 0; }
    for (let k = 0; k < 3; k++) this.addPick("coin", c.x, y + 1.5, c.z, Math.max(1, Math.round(2 + this.phase.d * 5)));
    this.pop(c.x, y + 3.5, c.z, "Freed!", "#7AF2D8", true); this.tot.rescued++;
    if (this.phase.kind === "rescue") this.prog++;
  }

  // ---------------------------------------------------------------- the boss
  private updateBossIntro(dt: number) {
    const b = this.bossI;
    if (b.st === "enter") {
      b.y = Math.max(0, b.y - dt * (12 + this.modeT * 30));
      if (b.y <= 0) { b.st = "land"; b.t = 0; sfx("slam"); this.shakeK = 1.1; const g = this.groundAt(b.x, b.z); this.rings.add(b.x, g + 0.2, b.z, 1, 14, 0.9, COL.dust); this.fx.burst(b.x, g + 0.5, b.z, 30, 8, 1.4, 2.6, COL.dust, { grow: 1.6, drag: 2.5, up: 0.2 }); }
    }
    if (this.modeT > 3.4) { this.mode = "play"; this.modeT = 0; b.st = "walk"; b.t = 0; b.cd = 1.8; this.grace = 0.8; }
  }
  private updateBoss(dt: number) {
    const b = this.bossI; if (!b.on || !this.boss || b.st === "down") return;
    const rig = this.boss.rig, p = this.phase;
    b.t += dt; b.hurt = Math.max(0, b.hurt - dt * 7); b.rage = 1 - b.hp / b.max;
    const dx = this.px - b.x, dz = this.pz - b.z, d = Math.hypot(dx, dz) || 0.01, dmg = 14 * p.dmg;
    let walk = 0;
    const atk = ATTACKS[this.plan.boss.kind] ?? ATTACKS.crab;
    if (b.st !== "charge" && b.st !== "spin") b.face += angDiff(b.face, Math.atan2(dx, dz)) * Math.min(1, dt * 3);
    switch (b.st) {
      case "walk": {
        if (d > 8) { const s = 2.6 + b.rage * 1.6; b.x += (dx / d) * s * dt; b.z += (dz / d) * s * dt; walk = 1; }
        b.cd -= dt; if (b.cd <= 0) { b.st = atk[b.n % atk.length]; b.n++; b.t = 0; b.atk = b.st; if (b.st === "slam") { b.tx = this.px; b.tz = this.pz; this.addWarn(this.px, this.pz, 4.5 + b.rage * 1.5, 1.0, dmg * 1.4, COL.warn, 2); sfx("warn"); } }
        break;
      }
      case "slam": { b.slam = Math.min(1, b.t / 0.9); if (b.t > 0.95) { b.slam = 0; if (b.t > 1.5) { b.st = "walk"; b.cd = 2.4 - b.rage; } } break; }
      case "barrage": {
        const n = 3 + Math.floor(b.rage * 4), every = 0.3;
        if (b.t < n * every && Math.floor(b.t / every) !== Math.floor((b.t - dt) / every)) {
          const a = Math.random() * 6.28, r = Math.random() * 3.5;
          this.enemyLob(b.x, this.groundAt(b.x, b.z) + rig.height * 0.8 + rig.fly, b.z, this.px + this.vx * 0.4 + Math.cos(a) * r, this.pz + this.vz * 0.4 + Math.sin(a) * r, 2.8, 1.1, dmg, COL.fire);
          sfx("throw", { pan: this.panOf(b.x, b.z), rate: 0.8 });
        }
        b.slam = Math.sin(Math.min(1, b.t / (n * every)) * Math.PI) * 0.6;
        if (b.t > n * every + 0.6) { b.st = "walk"; b.cd = 2.6 - b.rage; b.slam = 0; }
        break;
      }
      case "charge": {
        if (b.t < 0.85) { if (Math.random() < 0.5) this.fx.spawn(b.x + (Math.random() - 0.5) * 3, this.groundAt(b.x, b.z) + 0.3, b.z + (Math.random() - 0.5) * 3, 0, 1, 0, 0.6, 1, COL.dust); b.vx = dx / d; b.vz = dz / d; if (b.t < dt * 1.5) sfx("warn"); }
        else if (b.t < 2.0) {
          const s = 15 + b.rage * 4; b.x += b.vx * s * dt; b.z += b.vz * s * dt; walk = 1; b.face = Math.atan2(b.vx, b.vz);
          if (d < rig.hitR + 1) this.hurtHero(dmg * 1.3, b.x, b.z);
          if (Math.random() < 0.6) this.fx.spawn(b.x, this.groundAt(b.x, b.z) + 0.3, b.z, 0, 1, 0, 0.6, 1.2, COL.dust, { grow: 1 });
        } else { b.st = "walk"; b.cd = 2.2 - b.rage * 0.8; this.shakeK = 0.4; }
        break;
      }
      case "spin": {
        b.spinK = b.t < 2.6 ? 1 : 0; b.face += dt * 11; walk = 0.6;
        if (d > 3) { b.x += (dx / d) * 3.2 * dt; b.z += (dz / d) * 3.2 * dt; }
        if (d < rig.hitR + 2.4) this.hurtHero(dmg * 0.8, b.x, b.z);
        if (Math.random() < 0.5) this.spark.spawn(b.x + Math.cos(b.t * 9) * rig.hitR, this.groundAt(b.x, b.z) + 1, b.z + Math.sin(b.t * 9) * rig.hitR, 0, 2, 0, 0.3, 0.4, COL.white);
        if (b.t > 2.8) { b.st = "walk"; b.cd = 2.4 - b.rage * 0.6; b.spinK = 0; }
        break;
      }
      case "summon": {
        b.slam = Math.min(1, b.t * 2);
        if (b.t > 0.9 && b.t - dt <= 0.9) {
          const n = 3 + Math.floor(b.rage * 3); sfx("laugh", { pan: this.panOf(b.x, b.z) });
          for (let k = 0; k < n; k++) { const a = (k / n) * 6.28, x = b.x + Math.cos(a) * (rig.hitR + 3), z = b.z + Math.sin(a) * (rig.hitR + 3); if (this.groundAt(x, z) > 0.2) this.spawnFoe((["scamp", "slinger", "bomber"] as FK[])[k % 3], x, z); }
          this.opts.onEvent({ type: "toast", text: "Minions incoming!", tone: "bad" });
        }
        if (b.t > 1.6) { b.st = "walk"; b.cd = 3; b.slam = 0; }
        break;
      }
      default: break;
    }
    b.walk += ((walk) - b.walk) * Math.min(1, dt * 5);
    // stay on the island
    const rc = this.terrain.coast(Math.atan2(b.z, b.x)) * 0.8, rr = Math.hypot(b.x, b.z); if (rr > rc) { b.x *= rc / rr; b.z *= rc / rr; }
    if (d < rig.hitR * 0.8 + HERO_R && b.st !== "charge") this.hurtHero(dmg * 0.5, b.x, b.z);
    this.prog = 1 - b.hp / b.max;
  }
  hitBoss(dmg: number) {
    const b = this.bossI; if (!b.on || b.st === "enter" || b.st === "down" || this.mode !== "play") return;
    // a short flicker, not a machine left white by steady fire
    b.hp -= dmg; if (this.time - this.bossFlashT > 0.16) { b.hurt = 0.6; this.bossFlashT = this.time; }
    if (this.hitSfxT <= 0) { this.hitSfxT = 0.08; sfx("boss_hit", { pan: this.panOf(b.x, b.z), rate: 0.9 + Math.random() * 0.2 }); }
    if (dmg >= 20 && this.boss) this.pop(b.x + (Math.random() - 0.5) * 2, this.groundAt(b.x, b.z) + this.boss.rig.height + 1, b.z, `${Math.round(dmg)}`, "#FFB0C8", dmg >= 60);
    if (b.hp <= 0) {
      b.hp = 0; b.st = "down"; b.t = 0; this.mode = "bossDown"; this.modeT = 0; this.slow = 0.3; this.slowT = 1.4; this.prog = 1;
      for (const f of this.foes) if (f.on) { this.fx.burst(f.x, f.y + 1, f.z, 8, 4, 0.7, 1.4, COL.smoke, { grow: 1.5 }); this.dropFoe(f); }
      for (const w of this.warns) w.on = false; for (const s of this.shots) if (s.foe) s.on = false;
      this.opts.onEvent({ type: "bossDown", name: this.plan.boss.name }); sfx("boss_down"); this.tot.bosses++;
    }
  }
  private updateBossDown(dt: number) {
    const b = this.bossI, g = this.groundAt(b.x, b.z), h = this.boss ? this.boss.rig.height : 5;
    b.hurt = 0.5 + Math.sin(this.modeT * 30) * 0.5;
    if (this.modeT < 2.4 && Math.floor(this.modeT / 0.22) !== Math.floor((this.modeT - dt) / 0.22)) {
      const x = b.x + (Math.random() - 0.5) * 5, y = g + Math.random() * h, z = b.z + (Math.random() - 0.5) * 5;
      this.glow.burst(x, y, z, 14, 6, 0.5, 1.3, COL.fire); this.fx.burst(x, y, z, 6, 3, 0.9, 1.6, COL.smoke, { grow: 1.5 }); sfx("boom", { pan: this.panOf(x, z), rate: 0.8 + Math.random() * 0.5, gain: 0.6 });
    }
    if (this.modeT > 2.4 && this.boss) {
      this.glow.burst(b.x, g + h * 0.5, b.z, 60, 14, 0.8, 2.4, COL.fire); this.spark.burst(b.x, g + h * 0.6, b.z, 50, 14, 1.4, 0.9, COL.gold, { grav: 8 });
      this.fx.burst(b.x, g + h * 0.4, b.z, 30, 7, 1.6, 3, COL.smoke, { grow: 2 }); this.rings.add(b.x, g + 0.3, b.z, 1, 20, 1, COL.fire); this.shakeK = 1.2;
      sfx("boom_big"); sfx("crash", { delay: 0.1 });
      const cv = Math.round(5 + this.plan.d * 20); for (let k = 0; k < 24; k++) this.addPick("coin", b.x, g + 2, b.z, cv);
      this.addPick("gem", b.x, g + 2, b.z, Math.round(40 + this.plan.d * 160));
      this.boss.dispose(); this.boss = null; b.on = false;
    }
    if (this.modeT > 4.4) this.stageEnd();
  }
  private renderBoss(dt: number) {
    const b = this.bossI; if (!this.boss || !b.on) return;
    const r = this.boss.rig, g = this.groundAt(b.x, b.z);
    r.root.position.set(b.x, Math.max(0, g) + b.y, b.z); r.root.rotation.y = b.face;
    this.boss.animate(dt, this.time, b.walk, b.slam, b.rage + b.spinK, b.hurt);
    if (b.rage > 0.5 && Math.random() < dt * 6 * b.rage) this.fx.spawn(b.x + (Math.random() - 0.5) * 2, g + r.height * 0.8 + r.fly, b.z + (Math.random() - 0.5) * 2, 0, 2, 0, 1.2, 1.4, COL.smoke, { grow: 1.5, alpha: 0.6 });
  }
  private addWarn(x: number, z: number, r: number, dur: number, dmg: number, col: THREE.Color, kind: number): boolean {
    let n = 0; for (const q of this.warns) if (q.on) n++; if (n >= 24) return false;
    const w = this.warns.find((q) => !q.on); if (!w) return false;
    w.on = true; w.x = x; w.z = z; w.r = r; w.t = 0; w.max = dur; w.dmg = dmg; w.kind = kind; w.col.copy(col);
    return true;
  }

  // ---------------------------------------------------------------- shots, splashes, warnings
  private updateShots(dt: number) {
    this.hitSfxT -= dt;
    for (const s of this.shots) {
      if (!s.on) continue;
      s.life -= dt;
      if (s.home !== -1 && !s.foe) {
        let tx = 0, ty = 0, tz = 0, ok = false;
        if (s.home >= 0) { const f = this.foes[s.home]; if (f.on && f.under <= 0) { tx = f.x; ty = f.y + f.d.fly + f.d.h * 0.5; tz = f.z; ok = true; } }
        else if (s.home === -2 && this.bossI.on && this.boss) { tx = this.bossI.x; ty = this.groundAt(tx, this.bossI.z) + this.boss.rig.height * 0.5; tz = this.bossI.z; ok = true; }
        if (ok) { const sp = Math.hypot(s.vx, s.vy, s.vz), dx = tx - s.x, dy = ty - s.y, dz = tz - s.z, dl = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, dt * 6); s.vx += ((dx / dl) * sp - s.vx) * k; s.vy += ((dy / dl) * sp - s.vy) * k; s.vz += ((dz / dl) * sp - s.vz) * k; }
      }
      if (s.lob) s.vy -= GRAV * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (Math.random() < 0.35) this.glow.spawn(s.x, s.y, s.z, 0, 0, 0, 0.18, s.size * 2.2, s.col, { alpha: 0.7 });
      if (s.fake) { if (s.life <= 0) s.on = false; continue; }
      const g = this.groundAt(s.x, s.z);
      if (s.foe) {
        const gk = this.giantK;
        if (Math.abs(s.x - this.px) < 0.8 * gk && Math.abs(s.z - this.pz) < 0.8 * gk && s.y > this.py - 0.2 && s.y < this.py + 2 * gk) { if (s.dmg > 0) this.hurtHero(s.dmg, s.x - s.vx, s.z - s.vz); s.on = false; continue; }
        if (s.life <= 0 || s.y < g) { s.on = false; this.fx.spawn(s.x, Math.max(g, 0) + 0.2, s.z, 0, 0.5, 0, 0.4, 0.4, COL.dust); }
        continue;
      }
      let hit = false;
      for (const f of this.foes) {
        if (!f.on || f.under > 0 || f.i === s.last) continue;
        const fy = f.y + f.d.fly, rr = f.d.r + s.size + 0.3;
        if (Math.abs(s.x - f.x) > rr || Math.abs(s.z - f.z) > rr) continue;
        if ((s.x - f.x) ** 2 + (s.z - f.z) ** 2 > rr * rr || s.y < fy - 0.4 || s.y > fy + f.d.h + 0.5) continue;
        const was = f.i;
        this.hitFoe(f, s.dmg, s.x - s.vx, s.z - s.vz, false);
        this.glow.burst(s.x, s.y, s.z, 5, 3, 0.25, 0.5, s.col);
        if (s.chain > 0) this.chainZap(s.x, s.y, s.z, was, s.dmg * 0.7, s.chain, s.col);
        if (s.splash > 0) this.splash(s.x, s.y, s.z, s.splash, s.dmg * 0.6, was, s.col);
        s.last = was;
        if (s.pierce > 0) { s.pierce--; continue; }
        hit = true; break;
      }
      if (!hit) for (const t of this.towers) if (t.on && Math.abs(s.x - t.x) < 1.8 && Math.abs(s.z - t.z) < 1.8 && s.y < this.terrain.height(t.x, t.z) + 7) { this.hitTower(t, s.dmg); if (s.splash > 0) this.splash(s.x, s.y, s.z, s.splash, s.dmg * 0.6, -1, s.col); hit = true; break; }
      if (!hit) for (const c of this.cages) if (c.on && Math.abs(s.x - c.x) < 1.2 && Math.abs(s.z - c.z) < 1.2 && s.y < this.terrain.height(c.x, c.z) + 2.9) { this.hitCage(c, s.dmg); hit = true; break; }
      if (!hit && this.bossI.on && this.boss && this.bossI.st !== "enter") {
        const b = this.bossI, r = this.boss.rig, by = this.groundAt(b.x, b.z) + r.height * 0.5 + r.fly;
        if ((s.x - b.x) ** 2 + (s.z - b.z) ** 2 + ((s.y - by) * 0.6) ** 2 < (r.hitR + s.size) ** 2) { this.hitBoss(s.dmg); if (s.splash > 0) this.splash(s.x, s.y, s.z, s.splash, s.dmg * 0.4, -1, s.col); this.glow.burst(s.x, s.y, s.z, 6, 4, 0.3, 0.6, s.col); hit = true; }
      }
      if (hit) { s.on = false; continue; }
      if (s.y < g || s.life <= 0) {
        if (s.splash > 0) this.splash(s.x, Math.max(g, 0), s.z, s.splash, s.dmg * 0.8, -1, s.col);
        else this.fx.spawn(s.x, Math.max(g, 0) + 0.2, s.z, 0, 0.6, 0, 0.35, 0.5, g < 0 ? COL.water : COL.dust, { alpha: 0.7 });
        s.on = false;
      }
    }
  }
  private splash(x: number, y: number, z: number, r: number, dmg: number, skip: number, col: THREE.Color) {
    for (const f of this.foes) { if (!f.on || f.i === skip || f.under > 0) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < r + f.d.r) this.hitFoe(f, dmg * (1 - 0.5 * d / (r + f.d.r)), x, z, true); }
    for (const t of this.towers) if (t.on && Math.hypot(t.x - x, t.z - z) < r + 1.6) this.hitTower(t, dmg * 0.5);
    for (const c of this.cages) if (c.on && Math.hypot(c.x - x, c.z - z) < r + 1) this.hitCage(c, dmg * 0.5);
    this.glow.burst(x, y + 0.3, z, 10, 5, 0.35, 0.9, col, { drag: 3 }); this.rings.add(x, Math.max(0, this.groundAt(x, z)) + 0.12, z, 0.3, r, 0.35, col);
    if (r > 3) { this.fx.burst(x, y + 0.3, z, 6, 3, 0.7, 1.4, COL.smoke, { grow: 1.4, alpha: 0.6 }); if (this.hitSfxT <= 0.02) sfx("boom", { pan: this.panOf(x, z), rate: 1.3, gain: 0.5 }); }
  }
  private zapSeen: number[] = [];
  private chainZap(x: number, y: number, z: number, from: number, dmg: number, n: number, col: THREE.Color) {
    this.zapSeen.length = 0; this.zapSeen.push(from);
    let cx = x, cy = y, cz = z;
    for (let k = 0; k < n; k++) {
      let best: Foe | null = null, bd = 7;
      for (const f of this.foes) { if (!f.on || f.under > 0 || this.zapSeen.includes(f.i)) continue; const d = Math.hypot(f.x - cx, f.z - cz); if (d < bd) { bd = d; best = f; } }
      if (!best) break;
      const tx = best.x, ty = best.y + best.d.fly + best.d.h * 0.5, tz = best.z;
      for (let j = 1; j <= 7; j++) { const t = j / 8; this.spark.spawn(cx + (tx - cx) * t + (Math.random() - 0.5) * 0.5, cy + (ty - cy) * t + (Math.random() - 0.5) * 0.5, cz + (tz - cz) * t + (Math.random() - 0.5) * 0.5, 0, 0, 0, 0.18, 0.5, col); }
      this.zapSeen.push(best.i); this.hitFoe(best, dmg, cx, cz, true); cx = tx; cy = ty; cz = tz;
    }
  }
  private updateWarns(dt: number) {
    for (const w of this.warns) {
      if (!w.on) continue;
      w.t += dt; if (w.t < w.max) continue;
      w.on = false;
      const g = Math.max(0, this.groundAt(w.x, w.z)), pan = this.panOf(w.x, w.z);
      if (Math.hypot(this.px - w.x, this.pz - w.z) < w.r + 0.3 * this.giantK && this.py - g < 2.4 && w.dmg > 0) this.hurtHero(w.dmg, w.x, w.z);
      if (w.kind === 2) { this.rings.add(w.x, g + 0.15, w.z, 0.5, w.r * 1.5, 0.6, COL.dust); this.fx.burst(w.x, g + 0.4, w.z, 18, 6, 1, 1.8, COL.dust, { grow: 1.5, drag: 3, up: 0.2 }); this.shakeK = Math.max(this.shakeK, 0.7); sfx("slam", { pan }); }
      else {
        this.glow.burst(w.x, g + 0.6, w.z, 14, 6, 0.4, 1.1, w.col, { drag: 3 }); this.fx.burst(w.x, g + 0.4, w.z, 7, 3, 0.8, 1.4, COL.smoke, { grow: 1.5, alpha: 0.6 });
        this.rings.add(w.x, g + 0.12, w.z, 0.3, w.r * 1.15, 0.4, w.col); this.shakeK = Math.max(this.shakeK, w.kind === 1 ? 0.35 : 0.18);
        sfx("boom", { pan, rate: w.kind === 1 ? 0.85 : 1.15, gain: w.kind === 1 ? 0.8 : 0.5 });
      }
    }
  }

  // ---------------------------------------------------------------- pickups
  private addPick(kind: PickKind, x: number, y: number, z: number, val: number, id = "", burst = true): Pick | null {
    const p = this.picks.find((q) => !q.on); if (!p) return null;
    const model = kind === "item" ? id : PICK_MODEL[kind];
    p.on = true; p.kind = kind; p.id = model; p.b = this.world.batch(model, kind === "coin" ? 150 : 30); p.x = x; p.y = y; p.z = z; p.t = 0; p.val = val; p.fly = false; p.ground = 0;
    p.pw = POWERS[Math.floor(Math.random() * POWERS.length)]; if (this.phase?.kind === "obby" && p.pw === "giant") p.pw = "spring";
    const a = Math.random() * 6.28, s = burst ? 2 + Math.random() * 3 : 0;
    p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = burst ? 6 + Math.random() * 3 : kind === "chest" ? 7 : 0;
    p.life = kind === "coin" || kind === "gem" ? 22 : kind === "heart" || kind === "power" || kind === "bombcrate" ? 18 : 1e9;
    p.slot = p.b.add(x, y, z, 0, 1, kind === "power" ? POWER_COLOR[p.pw] : undefined, kind === "power" ? "#FFFFFF" : undefined);
    return p;
  }
  private dropPick(p: Pick) { if (p.b && p.slot >= 0) p.b.remove(p.slot); p.on = false; p.slot = -1; }
  private need(id: string): boolean {
    if (this.carry.length >= (this.powers.giant > 0 ? 4 : 3)) return false;
    if (this.phase.kind === "build") return BUILD_ITEMS.includes(id);
    if (this.phase.kind !== "cafe") return false;
    let want = 0; for (const o of this.orders) { const v = this.vills[o]; for (const it of v.order) if (it === id) want++; }
    let have = 0; for (const c of this.carry) if (c === id) have++;
    return want > have;
  }
  private updatePicks(dt: number) {
    const mag = (2.4 + this.up("magnet") * 0.6) * (this.powers.magnet > 0 ? 6 : 1), hy = this.py + 1;
    for (const p of this.picks) {
      if (!p.on) continue;
      p.t += dt; p.life -= dt; if (p.life <= 0) { this.dropPick(p); continue; }
      const dx = this.px - p.x, dz = this.pz - p.z, dy = hy - p.y, d = Math.hypot(dx, dz);
      const magnetic = p.kind === "coin" || p.kind === "gem" || p.kind === "heart" || p.kind === "power" || p.kind === "bombcrate";
      if (magnetic && !p.fly && p.t > 0.35 && d < mag && this.mode === "play") p.fly = true;
      if (p.fly) {
        const sp = 16 + p.t * 8, l = Math.hypot(dx, dy, dz) || 1; p.x += (dx / l) * sp * dt; p.y += (dy / l) * sp * dt; p.z += (dz / l) * sp * dt;
        if (l < 0.9) this.collect(p);
        continue;
      }
      const g = Math.max(-0.1, this.groundAt(p.x, p.z)) + (p.kind === "item" ? 0.3 : 0.5);
      p.vy -= 22 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= Math.max(0, 1 - dt * 2); p.vz *= Math.max(0, 1 - dt * 2);
      if (p.y < g) { p.y = g; if (p.vy < -2.5) p.vy = -p.vy * 0.35; else p.vy = 0; p.vx *= 0.7; p.vz *= 0.7; }
      if (this.mode === "play" && d < 1.3 * this.giantK + 0.2 && Math.abs(dy) < 2.6 && p.t > 0.25) {
        if (p.kind === "item") { if (this.need(p.id)) this.collect(p); }
        else this.collect(p);
      }
    }
  }
  private collect(p: Pick) {
    const dbl = this.powers.double > 0 ? 2 : 1;
    switch (p.kind) {
      case "coin": this.addCoins(p.val * dbl); sfx("coin", { rate: 0.95 + Math.random() * 0.15 }); this.glow.spawn(p.x, p.y, p.z, 0, 1, 0, 0.3, 0.6, COL.coin); break;
      case "gem": this.addCoins(p.val * dbl); sfx("gem"); this.pop(p.x, p.y + 1, p.z, `+${p.val * dbl}`, "#7AF2FF", true); break;
      case "heart": this.hp = Math.min(this.hpMax, this.hp + 35 + this.up("hearts") * 3); sfx("heart"); this.pop(this.px, this.py + 2.8, this.pz, "+Health", "#7AFF9A", false); this.glow.burst(this.px, this.py + 1, this.pz, 10, 3, 0.6, 0.6, COL.heal); break;
      case "power": this.powers[p.pw] = POWER_SECS[p.pw]; this.opts.onEvent({ type: "power", id: p.pw }); sfx("power"); this.spark.burst(this.px, this.py + 1.2, this.pz, 18, 5, 0.7, 0.7, tC.set(POWER_COLOR[p.pw])); break;
      case "bombcrate": this.bombs = Math.min(this.bombMax, this.bombs + 2); this.opts.onBombs(this.bombs); sfx("item"); this.pop(this.px, this.py + 2.8, this.pz, "+2 bombs", "#FFB03A", false); break;
      case "pearl": {
        sfx("pearl"); this.spark.burst(p.x, p.y + 1, p.z, 30, 7, 1, 0.8, COL.goal); this.dropPick(p); this.pearls++;
        if (this.pearls >= this.phase.goal) { this.prog = this.phase.goal; this.phaseClear(); return; }
        this.pearlOut = false; this.thief = -1; this.grace = 2.4; this.prog = this.pearls;
        this.opts.onEvent({ type: "toast", text: `Pearl ${this.pearls} of ${this.phase.goal} back! Another thief is loose`, tone: "good" }); return;
      }
      case "item": this.carry.push(p.id); sfx("item", { rate: 1.1 }); break;
      case "chest": {
        const cv = Math.max(2, Math.round(3 + this.phase.d * 10)); for (let k = 0; k < 8; k++) this.addPick("coin", p.x, p.y + 0.8, p.z, cv);
        if (Math.random() < 0.35) this.addPick("gem", p.x, p.y + 1, p.z, cv * 6); if (Math.random() < 0.3) this.addPick("power", p.x, p.y + 1, p.z, 0);
        sfx("chest"); this.spark.burst(p.x, p.y + 0.8, p.z, 20, 6, 0.8, 0.7, COL.gold, { grav: 10 }); this.pop(p.x, p.y + 2, p.z, "Treasure!", "#FFD23A", true);
        this.tot.chests++; if (this.phase.kind === "dig") this.prog++;
        break;
      }
    }
    this.dropPick(p);
  }
  private vacuumCoins() {
    let n = 0; for (const p of this.picks) if (p.on && (p.kind === "coin" || p.kind === "gem")) { n += p.val; this.dropPick(p); }
    if (n > 0) { this.addCoins(n * (this.powers.double > 0 ? 2 : 1)); sfx("coins"); }
  }
  private coinMul() { return 1 + this.up("coins") * 0.1; }
  private addCoins(n: number) { this.coins += n; this.opts.onCoins(this.coins); }
  private pop(x: number, y: number, z: number, text: string, color: string, big: boolean) {
    const p = this.pops.find((q) => !q.on) ?? this.pops[0];
    p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big;
  }

  // ---------------------------------------------------------------- islanders and critters
  private updateVills(dt: number) {
    const c = this.lm?.cafe;
    for (let i = 0; i < this.vills.length; i++) {
      const v = this.vills[i]; if (!v.on || !v.b) continue;
      v.t -= dt; v.cheer = Math.max(0, v.cheer - dt);
      let tx = v.tx, tz = v.tz, sp = 0, arms = 0;
      if (v.st === 3) { arms = 0.6 + Math.sin(this.time * 6 + i) * 0.3; v.face += angDiff(v.face, Math.atan2(this.px - v.x, this.pz - v.z)) * Math.min(1, dt * 4); }
      else if (v.st === 5 && c) {
        const q = this.orders.indexOf(i), fx = c.x + Math.sin(c.ry) * 4.6, fz = c.z + Math.cos(c.ry) * 4.6, rx = Math.cos(c.ry), rz = -Math.sin(c.ry);
        tx = fx + rx * (q - 1) * 1.8; tz = fz + rz * (q - 1) * 1.8; sp = 3;
      } else if (v.st === 4) { tx = v.hx; tz = v.hz; sp = 3.2; if (Math.hypot(tx - v.x, tz - v.z) < 3) { v.st = 0; v.t = 0; } }
      else {
        if (v.t <= 0) {
          v.t = 2 + Math.random() * 4; v.st = 0;
          let fear: Foe | null = null; for (const f of this.foes) if (f.on && f.k !== "spy" && f.under <= 0 && Math.abs(f.x - v.x) < 7 && Math.abs(f.z - v.z) < 7) { fear = f; break; }
          if (fear) { const dx = v.x - fear.x, dz = v.z - fear.z, d = Math.hypot(dx, dz) || 1; v.tx = v.x + (dx / d) * 9; v.tz = v.z + (dz / d) * 9; v.st = 1; v.t = 1.8; }
          else { const a = Math.random() * 6.28, r = Math.random() * 10; v.tx = v.hx + Math.cos(a) * r; v.tz = v.hz + Math.sin(a) * r; }
          if (this.groundAt(v.tx, v.tz) < 0.3) { v.tx = v.hx; v.tz = v.hz; }
          tx = v.tx; tz = v.tz;
        }
        sp = v.st === 1 ? 4.6 : v.speed; arms = v.st === 1 ? 1 : 0;
      }
      const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
      let walk = 0;
      if (sp > 0 && d > 0.4 && v.cheer <= 0) {
        v.x += (dx / d) * sp * dt; v.z += (dz / d) * sp * dt; walk = Math.min(1, sp / 3);
        tV.set(v.x, 0, v.z); this.world.pushOut(tV, 0.4); v.x = tV.x; v.z = tV.z;
        v.face += angDiff(v.face, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
      } else if (v.st === 5 && c) v.face += angDiff(v.face, Math.atan2(c.x - v.x, c.z - v.z)) * Math.min(1, dt * 5);
      v.y = Math.max(0, this.groundAt(v.x, v.z));
      if (v.cheer > 0) arms = 1;
      v.walk += dt * (2 + walk * 9);
      v.b.place(v.slot, v.x, v.y + (v.cheer > 0 ? Math.abs(Math.sin(this.time * 8 + i)) * 0.5 : 0), v.z, v.face, 1);
      v.b.setAnim(v.slot, v.walk, walk, arms, 0);
    }
  }
  private updateCritters(dt: number) {
    for (const c of this.critters) {
      c.t += dt;
      if (c.k === 0) { c.a += c.sp * dt; c.x = c.cx + Math.cos(c.a) * c.r; c.z = c.cz + Math.sin(c.a) * c.r; c.y = c.h + Math.sin(c.t * 0.8) * 1.2; c.b.place(c.slot, c.x, c.y, c.z, -c.a + (c.sp > 0 ? Math.PI : 0), 1, 1, 0, c.sp > 0 ? -0.25 : 0.25); c.b.setAnim(c.slot, c.t * 9, 1, 0, 0); }
      else if (c.k === 1) { const s = Math.sin(c.t * c.sp) * c.r, ta = c.a + Math.PI / 2; c.x = c.cx + Math.cos(ta) * s; c.z = c.cz + Math.sin(ta) * s; c.y = Math.max(0, this.terrain.height(c.x, c.z)); c.b.place(c.slot, c.x, c.y, c.z, -c.a, 1); c.b.setAnim(c.slot, c.t * 14, 1, 0, 0); }
      else if (c.k === 2) { c.x = c.cx + Math.sin(c.t * 0.5 * c.sp) * c.r; c.z = c.cz + Math.cos(c.t * 0.37 * c.sp) * c.r; c.y = Math.max(0, this.terrain.height(c.x, c.z)) + c.h + Math.sin(c.t * 2.5) * 0.6; c.b.place(c.slot, c.x, c.y, c.z, c.t * 0.6, 1); c.b.setAnim(c.slot, c.t * 22, 1, 0, 0); }
      else {
        const cyc = c.t % 7, k = cyc / 1.2;
        if (cyc < 1.2) { const y = -0.4 + Math.sin(Math.PI * k) * 2.4, x = c.cx + Math.cos(c.a) * (k - 0.5) * 4, z = c.cz + Math.sin(c.a) * (k - 0.5) * 4; c.b.place(c.slot, x, y, z, -c.a + Math.PI / 2, 1, 1, (0.5 - k) * 2.2, 0); if (cyc < dt * 1.5 || Math.abs(cyc - 1.15) < dt) this.glow.burst(x, 0.1, z, 6, 2.5, 0.5, 0.4, COL.water, { grav: 6, up: 1 }); }
        else c.b.place(c.slot, c.cx, -4, c.cz, 0, 1);
      }
    }
  }

  // ---------------------------------------------------------------- each phase's own work
  private custT = 0; private digSfxT = 0;
  private updatePhase(dt: number) {
    const p = this.phase, z = this.zoneOf(p.zone);
    if (p.alive > 0 && this.grace <= 0 && p.kind !== "boss" && p.kind !== "obby") {
      this.spawnT -= dt;
      let alive = 0; for (const f of this.foes) if (f.on && !f.boss && f.k !== "spy") alive++;
      if (this.spawnT <= 0 && alive < p.alive) {
        this.spawnT = (1 / p.rate) * (0.6 + Math.random() * 0.8);
        let sp: [number, number] | null = null;
        if (p.kind === "defend") sp = this.spawnPoint(this.lm.tree.x, this.lm.tree.z, 24, 36);
        else if (p.kind === "chase") sp = this.spawnPoint(this.px, this.pz, 16, 28);
        else if (p.kind === "fish") { const pz = this.zoneOf("pier"); sp = this.spawnPoint(pz.x - Math.cos(pz.ang) * 12, pz.z - Math.sin(pz.ang) * 12, 3, 14); }
        else if (p.kind === "camp") { const live = this.towers.filter((t) => t.on); const t = live[Math.floor(Math.random() * live.length)]; if (t) sp = this.spawnPoint(t.x, t.z, 2.5, 6); }
        if (!sp) sp = this.spawnPoint(z.x, z.z, z.r * 0.7, z.r * 1.35);
        if (sp) this.spawnFoe(this.pickFoe(), sp[0], sp[1]);
      }
    }
    if (p.tank && !this.tankSent && this.prog >= p.goal * 0.35 && p.kind !== "obby" && p.kind !== "boss" && p.kind !== "chase") {
      const sp = this.spawnPoint(z.x, z.z, z.r * 0.8, z.r * 1.3); if (sp) { this.spawnFoe("tank", sp[0], sp[1]); this.tankSent = true; this.opts.onEvent({ type: "toast", text: "A junk tank rolls in!", tone: "bad" }); sfx("tank"); }
    }
    switch (p.kind) {
      case "fish": this.updateFish(dt); break;
      case "cafe": this.updateCafe(dt); break;
      case "dig": this.updateDig(dt); break;
      case "build": this.updateBuild(dt); break;
      case "defend": {
        // the tree slowly heals while no raccoon is at it
        const t = this.lm.tree; let at = false; for (const f of this.foes) if (f.on && Math.abs(f.x - t.x) < 7 && Math.abs(f.z - t.z) < 7) { at = true; break; }
        if (!at) this.treeHp = Math.min(1, this.treeHp + dt * 0.02);
        this.prog = Math.min(p.goal, this.phaseT); if (this.treeHp <= 0) { this.fail("The Wish Tree lost its glow! Defend it again"); return; } break;
      }
      case "chase": {
        if (this.thief < 0 && !this.pearlOut && this.grace <= 0) {
          const sp = this.spawnPoint(this.px, this.pz, 12, 18) ?? [this.px + 12, this.pz];
          const f = this.spawnFoe("thief", sp[0], sp[1]);
          if (f) { f.boss = true; f.max = f.hp = 260 * (1 + p.d * 3.5); f.spd = 1.08; this.thief = f.i; f.b?.color(f.slot, "#E8E2DA", "#7AF2D8"); this.opts.onEvent({ type: "toast", text: "The thief has the Wish Pearl: catch it!", tone: "info" }); sfx("laugh"); }
        }
        const f = this.thief >= 0 ? this.foes[this.thief] : null; this.prog = this.pearls + (f && f.on ? (1 - f.hp / f.max) * 0.95 : this.pearlOut ? 0.97 : 0);
        break;
      }
      default: break;
    }
    if (p.kind !== "obby" && p.kind !== "boss" && p.kind !== "chase" && this.prog >= p.goal) this.phaseClear();
  }
  private stopFishing() { if (this.fish.st !== "idle") { this.fish.st = "idle"; this.fish.tension = 0; this.fish.prog = 0; } this.bobber.visible = false; this.heroRig.line.visible = false; }
  private nearDock() { const d = this.lm.dockEnd; return Math.hypot(this.px - d.x, this.pz - d.z) < 3.6 && this.py > 0.4; }
  private updateFish(dt: number) {
    const F = this.fish, d = this.lm.dockEnd, tap = this.actionTap; this.actionTap = false;
    switch (F.st) {
      case "idle": if (tap && this.nearDock()) {
        const lat = (Math.random() - 0.5) * 5, r = 7 + Math.random() * 3; F.x = d.x + Math.cos(d.ang) * r - Math.sin(d.ang) * lat; F.z = d.z + Math.sin(d.ang) * r + Math.cos(d.ang) * lat;
        F.st = "cast"; F.t = 0; this.face = Math.atan2(F.x - this.px, F.z - this.pz); this.heroRig.rodTip(tV); F.sx = tV.x; F.sy = tV.y; F.sz = tV.z; sfx("cast");
      } break;
      case "cast": F.t += dt; if (F.t > 0.7) { F.st = "wait"; F.t = 1.6 + Math.random() * 2.8; sfx("splash", { gain: 0.5 }); this.rings.add(F.x, 0.05, F.z, 0.2, 1.6, 0.6, COL.water); } break;
      case "wait": F.t -= dt; if (F.t <= 0) { F.st = "bite"; F.t = 1.15; sfx("bite"); this.pop(F.x, 1.6, F.z, "!", "#FFD23A", true); this.rings.add(F.x, 0.05, F.z, 0.2, 2.2, 0.5, COL.white); } break;
      case "bite": F.t -= dt; if (tap) { F.st = "reel"; F.tension = 0.25; F.prog = 0.08; F.t = 0; sfx("reel"); } else if (F.t <= 0) { F.st = "wait"; F.t = 1.4 + Math.random() * 2; this.pop(F.x, 1.4, F.z, "Too slow!", "#FF9A8A", false); } break;
      case "reel": {
        F.t += dt; F.pull = 0.5 + 0.5 * Math.sin(F.t * 2.3 + this.phaseI) * Math.sin(F.t * 0.9 + 1) * (0.7 + this.phase.d * 0.6);
        if (this.actionHeld) { F.prog += dt * (0.3 - F.pull * 0.07); F.tension += dt * (0.5 + F.pull * 0.85); if (Math.random() < dt * 3) sfx("reel", { gain: 0.5 }); }
        else { F.tension -= dt * 0.95; F.prog -= dt * 0.035; }
        F.tension = Math.max(0, F.tension); F.prog = Math.max(0, F.prog);
        if (Math.random() < dt * 4) this.glow.spawn(F.x, 0.1, F.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, 0.4, 0.4, COL.water, { grav: 6 });
        if (F.tension >= 1) { F.st = "wait"; F.t = 2; F.tension = 0; sfx("snap"); this.pop(this.px, this.py + 2.8, this.pz, "Snap! It got away", "#FF9A8A", false); }
        else if (F.prog >= 1) {
          F.st = "idle"; sfx("catch"); this.tot.fish++; this.prog++;
          const cv = Math.round((12 + this.phase.d * 30) * this.coinMul()); this.addCoins(cv); this.pop(this.px, this.py + 3, this.pz, `Caught one! +${cv}`, "#7AF2FF", true);
          this.glow.burst(F.x, 0.3, F.z, 16, 5, 0.6, 0.6, COL.water, { grav: 8, up: 1 }); this.spark.burst(this.px, this.py + 2, this.pz, 12, 4, 0.6, 0.6, COL.gold);
          this.bobber.visible = false; this.heroRig.line.visible = false;
        }
        break;
      }
    }
  }
  private updateCafe(dt: number) {
    const c = this.lm.cafe, fx = c.x + Math.sin(c.ry) * 3.2, fz = c.z + Math.cos(c.ry) * 3.2, z = this.zoneOf("village");
    this.itemT -= dt;
    if (this.itemT <= 0) {
      this.itemT = 0.7;
      let ground = 0; for (const p of this.picks) if (p.on && p.kind === "item") ground++;
      for (const o of this.orders) for (const id of this.vills[o].order) { let g = 0; for (const p of this.picks) if (p.on && p.kind === "item" && p.id === id) g++; if (g < 2 && ground < 14) { this.spawnItem(CAFE_ITEMS, z, Math.random, id); ground++; } }
      if (ground < 6) this.spawnItem(CAFE_ITEMS, z, Math.random);
    }
    if (this.carry.length && Math.hypot(this.px - fx, this.pz - fz) < 3.8) {
      for (let q = 0; q < this.orders.length; q++) {
        const v = this.vills[this.orders[q]];
        for (let k = v.order.length - 1; k >= 0; k--) { const ci = this.carry.indexOf(v.order[k]); if (ci >= 0) { this.carry.splice(ci, 1); v.order.splice(k, 1); sfx("serve"); } }
        if (v.order.length === 0) {
          const cv = Math.round((10 + this.phase.d * 30) * this.coinMul()); this.addCoins(cv); this.pop(v.x, v.y + 2.8, v.z, `Yum! +${cv}`, "#FFD23A", true);
          v.st = 4; v.cheer = 1.4; this.orders.splice(q, 1); q--; this.prog++; sfx("bell"); this.custT = 1.4; this.spark.burst(v.x, v.y + 2, v.z, 10, 4, 0.6, 0.5, COL.gold);
        }
      }
    }
    if (this.orders.length < 3 && this.prog + this.orders.length < this.phase.goal) { this.custT -= dt; if (this.custT <= 0) { this.newCustomer(); this.custT = 1.6; } }
  }
  private spotT = 0;
  private updateDig(dt: number) {
    this.spotT -= dt;
    if (this.spotT <= 0) {
      this.spotT = 1;
      let pending = 0; for (const s of this.spots) if (s.on) pending++; for (const p of this.picks) if (p.on && p.kind === "chest") pending++;
      if (this.prog + pending < this.phase.goal) this.newSpot(this.zoneOf(this.phase.zone), Math.random);
    }
    let on: Spot | null = null;
    for (const s of this.spots) if (s.on && Math.hypot(this.px - s.x, this.pz - s.z) < 1.4) { on = s; break; }
    if (on && Math.hypot(this.vx, this.vz) < 1.8 && this.onGround) {
      this.digT += dt; on.prog = this.digT / 1.2; this.digSfxT -= dt;
      if (this.digSfxT <= 0) { this.digSfxT = 0.4; sfx("dig", { rate: 0.9 + Math.random() * 0.2 }); this.fx.burst(on.x, this.terrain.height(on.x, on.z) + 0.2, on.z, 5, 3, 0.6, 0.6, COL.dirt, { grav: 9, up: 1 }); }
      if (this.digT >= 1.2) {
        const y = this.terrain.height(on.x, on.z); on.on = false; this.world.get("digspot")?.remove(on.slot); this.digT = 0;
        this.addPick("chest", on.x, y + 0.3, on.z, 0, "", false); sfx("chest", { rate: 0.8 });
        let pending = 0; for (const s of this.spots) if (s.on) pending++; for (const p of this.picks) if (p.on && p.kind === "chest") pending++;
        if (this.prog + pending < this.phase.goal) this.newSpot(this.zoneOf(this.phase.zone), Math.random);
      }
    } else this.digT = on ? Math.max(0, this.digT - dt * 2) : 0;   // a knock costs a little digging, not all of it
  }
  private stealSpot(s: Spot) {
    if (!s.on) return;
    s.on = false; this.world.get("digspot")?.remove(s.slot);
    this.opts.onEvent({ type: "toast", text: "A digger nabbed a treasure! Another one is buried nearby", tone: "bad" }); sfx("laugh");
    this.newSpot(this.zoneOf(this.phase.zone), Math.random);
  }
  private hammerT = 0;
  private updateBuild(dt: number) {
    const z = this.zoneOf(this.phase.zone);
    for (const sc of this.scafs) {
      if (!sc.on || sc.built) continue;
      if (Math.hypot(this.px - sc.x, this.pz - sc.z) > 3.8) continue;
      if (this.carry.length && sc.have < 3) { const n = Math.min(3 - sc.have, this.carry.length); this.carry.splice(0, n); sc.have += n; sfx("build"); this.pop(sc.x, this.terrain.height(sc.x, sc.z) + 4, sc.z, `${sc.have}/3`, "#FFD23A", true); }
      if (sc.have >= 3) {
        sc.prog += dt / 2.4; this.hammerT -= dt;
        if (this.hammerT <= 0) { this.hammerT = 0.32; sfx("build", { rate: 0.9 + Math.random() * 0.3 }); this.spark.burst(sc.x + (Math.random() - 0.5) * 2, this.terrain.height(sc.x, sc.z) + 1 + Math.random() * 2, sc.z + (Math.random() - 0.5) * 2, 4, 3, 0.3, 0.4, COL.gold); }
        if (sc.prog >= 1) {
          const y = this.terrain.height(sc.x, sc.z); sc.built = true; this.world.get("scaffold")?.remove(sc.slot); sc.slot = -1; this.world.cols[sc.col].on = false;
          sc.house = this.world.batch(houseModel(this.isl.house), 24).add(sc.x, y - 0.1, sc.z, sc.ry, 0.01, this.isl.houseA[0], this.isl.houseB[Math.floor(Math.random() * this.isl.houseB.length)]); sc.pop = 0;
          this.world.addCol(sc.x, sc.z, 2.2, 5);
          sfx("built"); sfx("cheer", { delay: 0.3 }); this.spark.burst(sc.x, y + 3, sc.z, 30, 7, 1, 0.8, COL.gold, { grav: 6 }); this.fx.burst(sc.x, y + 1, sc.z, 14, 4, 0.9, 1.6, COL.dust, { grow: 1.4 });
          this.pop(sc.x, y + 6, sc.z, "Rebuilt!", "#7AF2D8", true); this.prog++;
          for (const v of this.vills) if (v.on && Math.hypot(v.x - sc.x, v.z - sc.z) < 18) v.cheer = 2;
        }
      }
    }
    this.itemT -= dt;
    if (this.itemT <= 0) { this.itemT = 1; let g = 0; for (const p of this.picks) if (p.on && p.kind === "item") g++; if (g < 6) this.spawnItem(BUILD_ITEMS, z, Math.random); }
  }
  private buddySlot = -1;
  private updateBuddy(dt: number) {
    const on = this.powers.buddy > 0, b = this.world.batch("gull", 10);
    if (on && this.buddySlot < 0) this.buddySlot = b.add(this.px, this.py + 3, this.pz, 0, 1.3);
    if (!on && this.buddySlot >= 0) { b.remove(this.buddySlot); this.buddySlot = -1; }
    if (!on) return;
    this.buddyA += dt * 2.2; const x = this.px + Math.cos(this.buddyA) * 2.2, z = this.pz + Math.sin(this.buddyA) * 2.2, y = this.py + 3 + Math.sin(this.time * 3) * 0.3;
    b.place(this.buddySlot, x, y, z, -this.buddyA, 1.3); b.setAnim(this.buddySlot, this.time * 10, 1, 0, 0);
    this.buddyCD -= dt;
    if (this.buddyCD <= 0) {
      let best: Foe | null = null, bd = 16; for (const f of this.foes) if (f.on && f.under <= 0 && !(f.k === "spy" && f.st === 0)) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
      if (best) {
        const s = this.shot(x, y, z);
        if (s) { const tx = best.x - x, ty = best.y + best.d.fly + 1 - y, tz = best.z - z, l = Math.hypot(tx, ty, tz) || 1; s.vx = (tx / l) * 30; s.vy = (ty / l) * 30; s.vz = (tz / l) * 30; s.life = 1; s.dmg = 9 * (1 + this.up("power") * 0.12) * (1 + this.plan.d * 2); s.foe = false; s.col.set("#7AF2D8"); s.size = 0.22; s.home = best.i; sfx("pop", { rate: 1.5, gain: 0.5 }); }
      }
      this.buddyCD = 0.45;
    }
  }

  // ---------------------------------------------------------------- drawing the hero, shots, rings, pickups
  private aiming = false; private pose: Pose = { speed: 0, air: false, vy: 0, flip: 0, aim: false, kick: 0, hurt: 0, cheer: false, carry: false, tool: "gun", reel: 0, dig: 0, t: 0 };
  private renderHero(dt: number) {
    const r = this.heroRig, play = this.mode === "play", travel = this.mode === "travel";
    r.root.position.set(this.px, this.py, this.pz); r.root.rotation.y = this.face; r.root.scale.setScalar(this.giantK);
    r.root.rotation.x = this.mode === "ko" ? -Math.min(1, this.modeT * 3) * 1.35 : 0;
    r.root.visible = !(play && this.inv > 0.6 && Math.floor(this.time * 14) % 2 === 0);
    const P = this.pose;
    P.speed = travel || !play ? 0 : Math.hypot(this.vx, this.vz); P.air = travel || (!this.onGround && play); P.vy = travel ? 0 : this.vy; P.flip = this.flip;
    P.aim = play && this.aiming; P.kick = this.kick; P.hurt = this.hurtK; P.cheer = this.mode === "clear" || this.mode === "stageEnd" || (this.mode === "bossDown" && this.modeT > 2.6);
    P.carry = this.carry.length > 0; P.tool = this.fish.st !== "idle" ? "rod" : this.digT > 0 ? "spade" : "gun"; P.reel = this.fish.st === "reel" ? 1 : 0; P.dig = this.digT; P.t = this.time;
    r.update(dt, P);
    if (this.bubble.visible) { this.bubble.position.set(this.px, this.py + 1.1, this.pz); const w = 1 + Math.sin(this.time * 7) * 0.05; this.bubble.scale.set(w, 2 - w, w); this.bubble.rotation.y += dt; }
    this.shieldM.visible = this.powers.shield > 0 && (play || travel);
    if (this.shieldM.visible) { this.shieldM.position.set(this.px, this.py + 1.1 * this.giantK, this.pz); this.shieldM.rotation.y += dt * 1.5; this.shieldM.scale.setScalar(this.giantK * (1 + Math.sin(this.time * 5) * 0.03)); }
    const F = this.fish;
    if (F.st !== "idle") {
      r.root.updateMatrixWorld(true); r.rodTip(tV2);
      if (F.st === "cast") { const k = Math.min(1, F.t / 0.7); this.bobber.position.set(F.sx + (F.x - F.sx) * k, F.sy + (0.1 - F.sy) * k + Math.sin(Math.PI * k) * 3, F.sz + (F.z - F.sz) * k); }
      else if (F.st === "wait") this.bobber.position.set(F.x, 0.1 + Math.sin(this.time * 3) * 0.06, F.z);
      else if (F.st === "bite") this.bobber.position.set(F.x, -0.12 + Math.sin(this.time * 25) * 0.08, F.z);
      else { const k = F.prog * 0.65; this.bobber.position.set(F.x + (tV2.x - F.x) * k + Math.sin(this.time * 13) * 0.15 * F.pull, -0.05 + Math.sin(this.time * 20) * 0.05, F.z + (tV2.z - F.z) * k); }
      this.bobber.visible = true; const a = this.heroRig.line.geometry.attributes.position as THREE.BufferAttribute;
      a.setXYZ(0, tV2.x, tV2.y, tV2.z); a.setXYZ(1, this.bobber.position.x, this.bobber.position.y + 0.15, this.bobber.position.z); a.needsUpdate = true; this.heroRig.line.visible = true;
    }
  }
  private ringAt(mesh: THREE.InstancedMesh, i: number, x: number, z: number, r: number, c: THREE.Color) {
    const y = Math.max(0, this.groundAt(x, z)) + 0.08;
    tM.compose(tV.set(x, y, z), tQ.identity(), tS.set(r, 1, r)); mesh.setMatrixAt(i, tM); mesh.setColorAt(i, c);
  }
  private renderMisc(dt: number) {
    // shots
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (!s.on) { this.shotMesh.setMatrixAt(i, HIDE); continue; }
      tQ.setFromEuler(tE.set(this.time * 9 * s.spin, this.time * 7 * s.spin, 0));
      tM.compose(tV.set(s.x, s.y, s.z), tQ, tS.set(s.size, s.size, s.size * (s.spin ? 0.5 : 1))); this.shotMesh.setMatrixAt(i, tM); this.shotMesh.setColorAt(i, s.col);
    }
    this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
    // warning rings: an outer ring and a ring that grows to meet it
    let wi = 0;
    for (const w of this.warns) {
      if (!w.on || wi > 46) continue;
      const k = w.t / w.max, pulse = 0.6 + 0.4 * Math.sin(this.time * 22);
      this.ringAt(this.warnMesh, wi++, w.x, w.z, w.r, tC.copy(w.col).multiplyScalar(pulse));
      this.ringAt(this.warnMesh, wi++, w.x, w.z, Math.max(0.2, w.r * k), tC.copy(w.col).multiplyScalar(0.9));
    }
    for (let i = wi; i < 48; i++) this.warnMesh.setMatrixAt(i, HIDE);
    this.warnMesh.instanceMatrix.needsUpdate = true; if (this.warnMesh.instanceColor) this.warnMesh.instanceColor.needsUpdate = true;
    // goal rings around what this phase wants you to reach
    this.collectObjectives(); let gi = 0; const pulse = 1 + Math.sin(this.time * 4) * 0.08;
    for (let i = 0; i < this.objN && gi < 24; i++) if (this.objR[i] > 0) this.ringAt(this.goalMesh, gi++, this.objX[i], this.objZ[i], this.objR[i] * pulse, this.objC[i]);
    for (let i = gi; i < 24; i++) this.goalMesh.setMatrixAt(i, HIDE);
    this.goalMesh.instanceMatrix.needsUpdate = true; if (this.goalMesh.instanceColor) this.goalMesh.instanceColor.needsUpdate = true;
    // pickups bob and spin; ones about to vanish blink
    for (const p of this.picks) {
      if (!p.on || !p.b) continue;
      const blink = p.life < 3 && Math.floor(p.life * 7) % 2 === 0, s = blink ? 0.001 : p.kind === "chest" ? 1 : 1 + Math.min(0.3, Math.max(0, 0.3 - p.t) * 2);
      const bob = p.fly || p.kind === "chest" ? 0 : Math.sin(p.t * 3 + p.x) * 0.12;
      p.b.place(p.slot, p.x, p.y + bob, p.z, p.kind === "chest" ? 0.4 : p.t * 2.6, s);
    }
    // what you carry, stacked over your head
    let same = this.carryB.length === this.carry.length; if (same) for (let i = 0; i < this.carry.length; i++) if (this.carryB[i].id !== this.carry[i]) { same = false; break; }
    if (!same) { for (const c of this.carryB) this.world.get(c.id)?.remove(c.slot); this.carryB.length = 0; for (const id of this.carry) this.carryB.push({ id, slot: this.world.batch(id, 30).add(this.px, this.py + 2.4, this.pz, 0, 1) }); }
    for (let i = 0; i < this.carryB.length; i++) { const c = this.carryB[i]; this.world.get(c.id)?.place(c.slot, this.px + Math.sin(this.time * 4 + i) * 0.06, this.py + (2.35 + i * 0.5) * this.giantK, this.pz, this.face + i, 1.1); }
    // rebuilt houses pop up
    for (const sc of this.scafs) if (sc.built && sc.pop < 1) {
      sc.pop = Math.min(1, sc.pop + dt / 0.75); const t = sc.pop, e = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.35, s = Math.max(0.01, Math.min(1, t * 1.6) * e);
      this.world.get(houseModel(this.isl.house))?.place(sc.house, sc.x, this.terrain.height(sc.x, sc.z) - 0.1, sc.z, sc.ry, s);
    }
    for (const p of this.pops) if (p.on) { p.t += dt; p.y += dt * 1.3; if (p.t > (p.big ? 1.6 : 1.1)) p.on = false; }
    // the sun's shadows follow the action
    const wide = this.mode === "attract" || this.mode === "intro", sx = wide ? this.lm.tree.x : this.px, sz = wide ? this.lm.tree.z : this.pz;
    this.sunL.position.set(sx + this.lc.dir.x * 90, Math.max(20, this.lc.dir.y * 90), sz + this.lc.dir.z * 90); this.sunL.target.position.set(sx, 0, sz);
  }
  // objectives: where to go next (rings on the ground, markers and arrows on screen)
  private objX = new Float32Array(16); private objY = new Float32Array(16); private objZ = new Float32Array(16); private objR = new Float32Array(16); private objC: THREE.Color[] = Array.from({ length: 16 }, () => new THREE.Color()); private objN = 0;
  private obj(x: number, y: number, z: number, r: number, c: THREE.Color) { if (this.objN >= 16) return; const i = this.objN++; this.objX[i] = x; this.objY[i] = y; this.objZ[i] = z; this.objR[i] = r; this.objC[i].copy(c); }
  private collectObjectives() {
    this.objN = 0; if (this.mode !== "play" || !this.plan) return;
    const p = this.phase, H = (x: number, z: number) => Math.max(0, this.groundAt(x, z));
    switch (p.kind) {
      case "camp": for (const t of this.towers) if (t.on) this.obj(t.x, H(t.x, t.z) + 7.5, t.z, 2.6, COL.warn); break;
      case "rescue": for (const c of this.cages) if (c.on) this.obj(c.x, H(c.x, c.z) + 3.4, c.z, 1.8, COL.goal); break;
      case "obby": { const n = this.course.pieces[Math.min(this.course.pieces.length - 1, this.bestPiece + 1)], f = this.course.pieces[this.course.pieces.length - 1]; if (n && n !== f) this.obj(n.x, n.y + 2.5, n.z, 0, COL.goal); if (f) this.obj(f.x, f.y + 6, f.z, 0, COL.gold); break; }
      case "fish": { const d = this.lm.dockEnd; this.obj(d.x, d.y + 2.5, d.z, this.nearDock() ? 0 : 2.4, COL.goal); break; }
      case "cafe": {
        const c = this.lm.cafe, fx = c.x + Math.sin(c.ry) * 3.2, fz = c.z + Math.cos(c.ry) * 3.2;
        if (this.carry.length) this.obj(fx, H(fx, fz) + 4.5, fz, 3, COL.gold);
        for (const pk of this.picks) if (pk.on && pk.kind === "item" && this.need(pk.id)) this.obj(pk.x, pk.y + 1.4, pk.z, 1, COL.goal);
        break;
      }
      case "dig": for (const s of this.spots) if (s.on) this.obj(s.x, H(s.x, s.z) + 2, s.z, 1.5, COL.gold); for (const pk of this.picks) if (pk.on && pk.kind === "chest") this.obj(pk.x, pk.y + 2, pk.z, 1.2, COL.gold); break;
      case "build":
        for (const sc of this.scafs) if (sc.on && !sc.built) this.obj(sc.x, H(sc.x, sc.z) + 5, sc.z, 3.4, sc.have >= 3 ? COL.gold : COL.goal);
        if (this.carry.length < 3) for (const pk of this.picks) if (pk.on && pk.kind === "item") this.obj(pk.x, pk.y + 1.4, pk.z, 1, COL.goal);
        break;
      case "defend": { const t = this.lm.tree; this.obj(t.x, t.y + 14, t.z, 5.5, this.treeHp < 0.35 ? COL.warn : COL.goal); break; }
      case "chase": { const f = this.thief >= 0 ? this.foes[this.thief] : null; if (f && f.on) this.obj(f.x, f.y + 3, f.z, 0, COL.warn); for (const pk of this.picks) if (pk.on && pk.kind === "pearl") this.obj(pk.x, pk.y + 1.6, pk.z, 1.4, COL.goal); break; }
      case "boss": if (this.bossI.on && this.boss) this.obj(this.bossI.x, this.groundAt(this.bossI.x, this.bossI.z) + this.boss.rig.height + 2, this.bossI.z, 0, COL.boss); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- the cameras
  private updateCamera(dt: number) {
    const portrait = this.portrait, cam = this.camera, m = this.mode;
    if (this.camHold) { const h = this.camHold; this.camPos.set(h.x, h.y, h.z); this.camLook.set(h.lx, h.ly, h.lz); cam.position.copy(this.camPos); cam.lookAt(this.camLook); return; }
    let dist = portrait ? 21 : 15.5, pitch = portrait ? 0.96 : 0.72;
    let fx = this.px + this.vx * 0.22, fz = this.pz + this.vz * 0.22;
    const fy = this.py + 1.2;
    if (this.phase?.kind === "obby" && m === "play") {
      const n = this.course.pieces[Math.min(this.course.pieces.length - 1, this.bestPiece + 1)];
      if (n) { const h = Math.atan2(n.z - this.pz, n.x - this.px); if (Math.hypot(n.x - this.px, n.z - this.pz) > 1.5) this.camYaw += angDiff(this.camYaw, Math.atan2(-Math.cos(h), -Math.sin(h))) * Math.min(1, dt * 0.8); }
      dist *= 0.92; pitch *= 0.85;
    }
    if (this.bossI.on && this.boss && m === "play") { const b = this.bossI, d = Math.hypot(b.x - this.px, b.z - this.pz); fx += (b.x - this.px) * 0.3; fz += (b.z - this.pz) * 0.3; dist += Math.min(12, d * 0.3) + this.boss.rig.hitR; }
    if (this.phase?.kind === "defend" && m === "play") dist += 3;
    // fishing: swing round to hang over the water beside the pier, clear of the palms on the shore
    if (this.phase?.kind === "fish" && m === "play" && this.nearDock()) { const d = this.lm.dockEnd, ox = -Math.sin(d.ang) + Math.cos(d.ang) * 0.3, oz = Math.cos(d.ang) + Math.sin(d.ang) * 0.3; this.camYaw += angDiff(this.camYaw, Math.atan2(ox, oz)) * Math.min(1, dt * 1.6); }
    dist *= 0.85 + this.giantK * 0.15;
    this.camYawS += angDiff(this.camYawS, this.camYaw) * (1 - Math.exp(-dt * 2.2));
    const yaw = this.camYawS; let k = 1 - Math.exp(-dt * 5), lookK = 1 - Math.exp(-dt * 8);
    const want = tV, look = tV2;
    const orbit = (cx: number, cy: number, cz: number, a: number, r: number, h: number) => want.set(cx + Math.sin(a) * r, cy + h, cz + Math.cos(a) * r);
    switch (m) {
      case "attract": { const t = this.lm.tree, a = this.time * 0.07 + 0.6; orbit(t.x, t.y, t.z, a, portrait ? 44 : 36, portrait ? 22 : 15); look.set(t.x, t.y + 5, t.z); k = 1 - Math.exp(-dt * 1.5); break; }
      case "intro": {
        const t = Math.min(1, this.modeT / 4.4), a = 0.5 + t * 1.3;
        if (t < 0.62) { const R = (portrait ? 175 : 140) - t * 40; want.set(Math.sin(a) * R, 70 - t * 30, Math.cos(a) * R); look.set(0, 0, 0); k = t < 0.05 ? 1 : 1 - Math.exp(-dt * 3); lookK = k; }
        else { const e = (t - 0.62) / 0.38; orbit(fx, fy, fz, yaw, dist + 20 * (1 - e), Math.sin(pitch) * dist + 18 * (1 - e)); look.set(fx * e, fy * e, fz * e); k = 1 - Math.exp(-dt * 3); lookK = 1 - Math.exp(-dt * 4); }
        break;
      }
      case "travel": {
        const tr = this.travel, dx = tr.tx - tr.fx, dz = tr.tz - tr.fz, dl = Math.hypot(dx, dz) || 1, kk = Math.min(1, this.modeT / tr.dur);
        want.set(this.px - (dx / dl) * 15, this.py + 7 + (1 - kk) * 3, this.pz - (dz / dl) * 15); look.set(this.px + (dx / dl) * 8 * (1 - kk), this.py + 0.5, this.pz + (dz / dl) * 8 * (1 - kk));
        k = 1 - Math.exp(-dt * 3.5); this.camYawS = this.camYaw + angDiff(this.camYaw, Math.atan2(-dx, -dz)) * (1 - kk); break;
      }
      case "clear": { const a = yaw + this.modeT * 0.5; orbit(this.px, this.py, this.pz, a, portrait ? 13 : 9.5, 3.5 + this.modeT * 0.8); look.set(this.px, this.py + 1.4, this.pz); k = 1 - Math.exp(-dt * 3); break; }
      case "ko": orbit(this.px, this.py, this.pz, yaw, 6, 9 + this.modeT * 3); look.set(this.px, this.py, this.pz); k = 1 - Math.exp(-dt * 2.5); break;
      case "bossIntro": {
        const b = this.bossI, r = this.boss ? this.boss.rig : null, dx = this.px - b.x, dz = this.pz - b.z, dl = Math.hypot(dx, dz) || 1, hh = r ? r.height : 5, back = (r?.hitR ?? 3) + 13;
        want.set(b.x + (dx / dl) * back + (-dz / dl) * 4, Math.max(0, this.groundAt(b.x, b.z)) + 2.6, b.z + (dz / dl) * back + (dx / dl) * 4);
        look.set(b.x, Math.max(0, this.groundAt(b.x, b.z)) + hh * 0.6 + b.y * 0.6, b.z); k = this.modeT < 0.1 ? 1 : 1 - Math.exp(-dt * 4); lookK = this.modeT < 0.1 ? 1 : 1 - Math.exp(-dt * 6); break;
      }
      case "bossDown": { const b = this.bossI, hh = this.boss ? this.boss.rig.height : 5, a = yaw + this.modeT * 0.45, g = Math.max(0, this.groundAt(b.x, b.z)); orbit(b.x, g, b.z, a, (this.boss?.rig.hitR ?? 3) + 15, 5 + this.modeT * 1.4); look.set(b.x, g + hh * 0.5, b.z); k = 1 - Math.exp(-dt * 2.5); break; }
      case "stageEnd": { const t = this.lm.tree, a = yaw + this.modeT * 0.3; orbit(t.x, t.y, t.z, a, (portrait ? 34 : 26) + this.modeT * 3, 9 + this.modeT * 3); look.set(t.x, t.y + 6, t.z); k = 1 - Math.exp(-dt * 2); break; }
      default: orbit(fx, fy, fz, yaw, Math.cos(pitch) * dist, Math.sin(pitch) * dist); look.set(fx, fy, fz); break;
    }
    if (this.shakeK > 0.01) { want.x += (Math.random() - 0.5) * this.shakeK * 1.2; want.y += (Math.random() - 0.5) * this.shakeK; want.z += (Math.random() - 0.5) * this.shakeK * 1.2; this.shakeK *= Math.exp(-dt * 5); }
    const gy = this.terrain.height(want.x, want.z); if (want.y < Math.max(0, gy) + 1.6) want.y = Math.max(0, gy) + 1.6;
    this.camPos.lerp(want, k); this.camLook.lerp(look, lookK);
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
  }

  // ---------------------------------------------------------------- the overlay: health bars, numbers, markers
  private sx = 0; private sy = 0;
  private project(x: number, y: number, z: number): boolean {
    tV.set(x, y, z).project(this.camera);
    this.sx = (tV.x * 0.5 + 0.5) * this.overlay.width; this.sy = (-tV.y * 0.5 + 0.5) * this.overlay.height;
    return tV.z < 1;
  }
  private drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = this.dpr;
    c.clearRect(0, 0, W, H);
    if (this.noOverlay || this.mode === "attract" || this.mode === "intro" || !this.plan) return;
    // health bars over hurt raccoons, towers and cages
    const bar = (x: number, y: number, z: number, k: number, w: number, col: string) => {
      if (!this.project(x, y, z) || this.sx < -40 || this.sx > W + 40 || this.sy < -20 || this.sy > H + 20) return;
      const bw = w * s, bh = 5 * s;
      c.fillStyle = "rgba(20,16,36,.7)"; c.fillRect(this.sx - bw / 2 - s, this.sy - s, bw + 2 * s, bh + 2 * s);
      c.fillStyle = col; c.fillRect(this.sx - bw / 2, this.sy, bw * clamp(k, 0, 1), bh);
    };
    for (const f of this.foes) if (f.on && f.hp < f.max && f.under <= 0 && Math.abs(f.x - this.px) < 40 && Math.abs(f.z - this.pz) < 40) bar(f.x, f.y + f.d.fly + f.d.h + 0.5, f.z, f.hp / f.max, f.boss ? 64 : f.d.hp > 100 ? 46 : 30, f.boss ? "#FFD23A" : "#FF5A6A");
    for (const t of this.towers) if (t.on && t.hp < t.max) bar(t.x, this.terrain.height(t.x, t.z) + 7, t.z, t.hp / t.max, 50, "#FFB03A");
    for (const cg of this.cages) if (cg.on && cg.hp < cg.max) bar(cg.x, this.terrain.height(cg.x, cg.z) + 3, cg.z, cg.hp / cg.max, 36, "#7AF2D8");
    for (const sc of this.scafs) if (sc.on && !sc.built && sc.have >= 3 && sc.prog > 0) bar(sc.x, this.terrain.height(sc.x, sc.z) + 4.2, sc.z, sc.prog, 50, "#7AF2D8");
    for (const sp of this.spots) if (sp.on && sp.prog > 0 && this.digT > 0) bar(sp.x, this.terrain.height(sp.x, sp.z) + 2.4, sp.z, sp.prog, 40, "#FFD23A");
    // spies give themselves away when you're close-ish
    if (this.phase.kind === "spy") for (const f of this.foes) if (f.on && f.k === "spy" && f.st === 0 && Math.hypot(f.x - this.px, f.z - this.pz) < 16 && Math.sin(this.time * 3 + f.i * 1.7) > 0.55) {
      if (this.project(f.x, f.y + 2.8, f.z)) { c.font = `900 ${20 * s}px system-ui, sans-serif`; c.textAlign = "center"; c.lineWidth = 4 * s; c.strokeStyle = "rgba(30,20,50,.85)"; c.strokeText("?", this.sx, this.sy); c.fillStyle = "#FFD23A"; c.fillText("?", this.sx, this.sy); }
    }
    // objective markers: a bouncing diamond over each one, an arrow at the screen edge for ones out of view
    let arrows = 0;
    for (let i = 0; i < this.objN; i++) {
      const front = this.project(this.objX[i], this.objY[i] + Math.sin(this.time * 4 + i) * 0.3, this.objZ[i]);
      const col = this.objHex(i), on = front && this.sx > 30 * s && this.sx < W - 30 * s && this.sy > 60 * s && this.sy < H - 60 * s;
      if (on) {
        const d = 9 * s; c.fillStyle = col; c.strokeStyle = "rgba(25,18,45,.8)"; c.lineWidth = 3 * s;
        c.beginPath(); c.moveTo(this.sx, this.sy - d); c.lineTo(this.sx + d * 0.75, this.sy); c.lineTo(this.sx, this.sy + d); c.lineTo(this.sx - d * 0.75, this.sy); c.closePath(); c.stroke(); c.fill();
      } else if (arrows < 4) {
        arrows++;
        let ax = this.sx - W / 2, ay = this.sy - H / 2; if (!front) { ax = -ax; ay = -ay; }
        const a = Math.atan2(ay, ax), mx = W / 2 - 34 * s, my = H / 2 - 90 * s, t = Math.min(mx / Math.abs(Math.cos(a) || 1e-3), my / Math.abs(Math.sin(a) || 1e-3));
        const px = W / 2 + Math.cos(a) * t, py = H / 2 + Math.sin(a) * t, r = 13 * s;
        c.save(); c.translate(px, py); c.rotate(a);
        c.fillStyle = "rgba(25,18,45,.55)"; c.beginPath(); c.arc(0, 0, r * 1.25, 0, 6.283); c.fill();
        c.fillStyle = col; c.beginPath(); c.moveTo(r, 0); c.lineTo(-r * 0.6, r * 0.7); c.lineTo(-r * 0.25, 0); c.lineTo(-r * 0.6, -r * 0.7); c.closePath(); c.fill(); c.restore();
      }
    }
    // floating numbers and words
    c.textAlign = "center"; c.lineJoin = "round";
    for (const p of this.pops) {
      if (!p.on || !this.project(p.x, p.y, p.z)) continue;
      const life = p.big ? 1.6 : 1.1, a = p.t < 0.12 ? p.t / 0.12 : 1 - Math.max(0, (p.t - life * 0.6) / (life * 0.4)), sc = p.big ? 1 + Math.max(0, 0.2 - p.t) * 2.5 : 1;
      c.globalAlpha = clamp(a, 0, 1); c.font = `900 ${(p.big ? 22 : 15) * s * sc}px system-ui, sans-serif`;
      c.lineWidth = 4 * s; c.strokeStyle = "rgba(30,20,50,.85)"; c.strokeText(p.text, this.sx, this.sy); c.fillStyle = p.color; c.fillText(p.text, this.sx, this.sy);
    }
    c.globalAlpha = 1;
  }
  private objHex(i: number) { const c = this.objC[i]; return c === undefined ? "#fff" : c.equals(COL.warn) ? "#FF4A3A" : c.equals(COL.gold) ? "#FFE07A" : c.equals(COL.boss) ? "#FF3A6A" : "#7AF2D8"; }

  // ---------------------------------------------------------------- the HUD feed
  private emitHud() {
    if (!this.plan) return;
    const p = this.phase, b = this.bossI, F = this.fish;
    const powers: Hud["powers"] = []; for (const id of POWERS) if (this.powers[id] > 0) powers.push({ id, t: this.powers[id], max: POWER_SECS[id] });
    const orders = p.kind === "cafe" ? this.orders.map((o) => [...this.vills[o].order]) : [];
    let action: string | null = null;
    if (p.kind === "fish" && this.mode === "play") action = F.st === "idle" ? (this.nearDock() ? "Cast" : null) : F.st === "bite" ? "Hook!" : F.st === "reel" ? "Reel" : "Wait";
    const g = p.goal, n = Math.min(g, Math.floor(this.prog)), left = Math.max(0, g - this.prog);
    const unit: Record<string, string> = { raid: "raiders", camp: "towers", rescue: "freed", obby: "pads", fish: "fish", cafe: "orders", dig: "chests", spy: "spies", build: "houses" };
    const progText = p.kind === "defend" ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")} to hold`
      : p.kind === "chase" ? `${this.pearls}/${g} pearls · ${this.pearlOut ? "grab it" : "catch the thief"}` : p.kind === "boss" ? this.plan.boss.name : `${n}/${g} ${unit[p.kind] ?? ""}`;
    this.opts.onHud({
      mode: this.mode, hp: this.hp, hpMax: this.hpMax, prog: p.kind === "boss" ? this.prog : this.prog / Math.max(1, g), progText, phaseI: this.phaseI, phaseN: this.plan.phases.length, kind: p.kind, title: p.title, hint: p.hint,
      label: stageLabel(this.stage), stageName: this.plan.name, island: this.plan.island.name, powers, boss: b.on ? { name: this.plan.boss.name, hp: b.hp / b.max } : null,
      tree: p.kind === "defend" ? Math.max(0, this.treeHp) : null, fish: p.kind === "fish" && F.st !== "idle" ? { state: F.st, tension: F.tension, prog: F.prog } : null,
      carry: [...this.carry], orders, action, timer: p.kind === "defend" ? left : null, combo: this.combo, bot: this.bot,
    });
    const t = this.tot; if (t.raccoons || t.fish || t.rescued || t.chests || t.bosses) { this.opts.onTotals?.({ ...t }); t.raccoons = t.fish = t.rescued = t.chests = t.bosses = 0; }
  }

  // ---------------------------------------------------------------- the autopilot (tests and clips)
  private stuckT = 0; private sideT = 0; private botBombT = 0;
  private botGo(x: number, z: number, stop = 0.6) {
    const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz);
    if (d < stop) { this.botX = 0; this.botZ = 0; return d; }
    this.botX = dx / d; this.botZ = dz / d; return d;
  }
  private nearest<T extends { x: number; z: number }>(list: T[], ok: (t: T) => boolean, ox = this.px, oz = this.pz): T | null {
    let b: T | null = null, bd = 1e9;
    for (const t of list) if (ok(t)) { const d = Math.hypot(t.x - ox, t.z - oz); if (d < bd) { bd = d; b = t; } }
    return b;
  }
  private botThink(dt: number) {
    const p = this.phase; this.botJumpT -= dt; this.botBombT -= dt; this.botX = 0; this.botZ = 0;
    if (p.kind === "obby") { this.botObby(); return; }
    for (const w of this.warns) if (w.on && Math.hypot(this.px - w.x, this.pz - w.z) < w.r + 1.3) { const dx = this.px - w.x, dz = this.pz - w.z, d = Math.hypot(dx, dz) || 1; this.botX = dx / d; this.botZ = dz / d; return; }
    let nf: Foe | null = null, nd = 1e9, crowd = 0;
    for (const f of this.foes) if (f.on && f.under <= 0 && !(f.k === "spy" && f.st === 0)) { const d = Math.hypot(f.x - this.px, f.z - this.pz); if (d < 7) crowd++; if (d < nd) { nd = d; nf = f; } }
    if (this.botBombT <= 0 && this.bombs > 0 && (crowd >= 5 || (this.bossI.on && this.bossI.st !== "enter" && Math.random() < 0.3) || (nf?.k === "tank" && nd < 14))) { this.throwBomb(); this.botBombT = 4; }
    const fight = () => {
      if (!nf) return false;
      if (nd > 9) this.botGo(nf.x, nf.z);
      else if (nd < 5) { this.botX = (this.px - nf.x) / nd; this.botZ = (this.pz - nf.z) / nd; }
      else { const s = Math.sin(this.time * 0.4) > 0 ? 1 : -1; this.botX = (-(nf.z - this.pz) / nd) * s * 0.6; this.botZ = ((nf.x - this.px) / nd) * s * 0.6; }
      return true;
    };
    switch (p.kind) {
      case "fish": {
        const d = this.lm.dockEnd, F = this.fish;
        if (this.hp < this.hpMax * 0.35 && nf && nd < 8) { fight(); break; }
        if (!this.nearDock()) { this.botGo(d.x - Math.cos(d.ang) * 0.8, d.z - Math.sin(d.ang) * 0.8, 0.5); break; }
        if (F.st === "idle") { if (nf && nd < 11) { fight(); break; } this.actionTap = true; }
        else if (F.st === "bite" && F.t < 0.9) this.actionTap = true;
        else if (F.st === "reel") this.actionHeld = F.tension < 0.66;
        break;
      }
      case "cafe": {
        const c = this.lm.cafe, fx = c.x + Math.sin(c.ry) * 3.2, fz = c.z + Math.cos(c.ry) * 3.2;
        const item = this.carry.length < 3 ? this.nearest(this.picks, (q) => q.on && q.kind === "item" && this.need(q.id)) : null;
        if (item && (this.carry.length === 0 || Math.hypot(item.x - this.px, item.z - this.pz) < 14)) this.botGo(item.x, item.z, 0.3);
        else if (this.carry.length) this.botGo(fx, fz, 1.5); else fight();
        break;
      }
      case "dig": { const ch = this.nearest(this.picks, (q) => q.on && q.kind === "chest"), sp = this.nearest(this.spots, (q) => q.on); if (nf && nd < 6) fight(); else if (ch) this.botGo(ch.x, ch.z, 0.2); else if (sp) this.botGo(sp.x, sp.z, 0.5); else fight(); break; }
      case "build": {
        const sc = this.nearest(this.scafs, (q) => q.on && !q.built), item = this.nearest(this.picks, (q) => q.on && q.kind === "item");
        if (sc && (sc.have >= 3 || (this.carry.length > 0 && (this.carry.length >= 3 - sc.have || !item)))) this.botGo(sc.x, sc.z, 2);
        else if (item && this.carry.length < 3) this.botGo(item.x, item.z, 0.3); else fight();
        break;
      }
      case "spy": {
        const run = this.nearest(this.foes, (q) => q.on && q.k === "spy" && q.st !== 0), s = this.nearest(this.foes, (q) => q.on && q.k === "spy" && q.st === 0);
        if (run) this.botGo(run.x, run.z, 5); else if (nf && nd < 6) fight(); else if (s) this.botGo(s.x, s.z, 3); break;
      }
      case "camp": { const t = this.nearest(this.towers, (q) => q.on); if (nf && nd < 3.5) fight(); else if (t) this.botGo(t.x, t.z, 5); break; }
      case "rescue": { const cg = this.nearest(this.cages, (q) => q.on); if (nf && nd < 3.5) fight(); else if (cg) this.botGo(cg.x, cg.z, 4.5); break; }
      case "defend": {
        const t = this.lm.tree, raider = this.nearest(this.foes, (q) => q.on && !q.boss && q.under <= 0 && Math.hypot(q.x - t.x, q.z - t.z) < 16, t.x, t.z);
        const dT = Math.hypot(this.px - t.x, this.pz - t.z);
        if (dT > 10) this.botGo(t.x, t.z, 4); else if (raider && Math.hypot(raider.x - this.px, raider.z - this.pz) > 9) this.botGo(raider.x, raider.z, 7); else fight(); break;
      }
      case "chase": { const pk = this.nearest(this.picks, (q) => q.on && q.kind === "pearl"), f = this.thief >= 0 ? this.foes[this.thief] : null; if (pk) this.botGo(pk.x, pk.z, 0.2); else if (f && f.on) this.botGo(f.x, f.z, 6); break; }
      case "boss": {
        const b = this.bossI; if (!b.on) break;
        const dx = this.px - b.x, dz = this.pz - b.z, d = Math.hypot(dx, dz) || 1, want = (this.boss?.rig.hitR ?? 3) + 9;
        const tang = Math.sin(this.time * 0.3) > -0.2 ? 1 : -1; this.botX = (-dz / d) * tang + (dx / d) * (want - d) * 0.25; this.botZ = (dx / d) * tang + (dz / d) * (want - d) * 0.25;
        const l = Math.hypot(this.botX, this.botZ) || 1; this.botX /= l; this.botZ /= l;
        const rc = this.terrain.coast(Math.atan2(this.pz, this.px)), rr = Math.hypot(this.px, this.pz); if (rr > rc * 0.78) { this.botX -= this.px / rr; this.botZ -= this.pz / rr; }
        break;
      }
      default: {
        const pk = this.nearest(this.picks, (q) => q.on && (q.kind === "heart" || q.kind === "power") && Math.hypot(q.x - this.px, q.z - this.pz) < 10);
        if (pk && (!nf || nd > 6)) this.botGo(pk.x, pk.z, 0.2); else if (!fight()) { const z = this.zoneOf(p.zone); this.botGo(z.x, z.z, 4); }
      }
    }
    // unstick: hop or sidestep when the way is blocked
    const want = Math.hypot(this.botX, this.botZ), got = Math.hypot(this.vx, this.vz);
    if (this.sideT > 0) { this.sideT -= dt; const bx = this.botX; this.botX = -this.botZ; this.botZ = bx; }
    else if (want > 0.5 && got < 1.2 && this.onGround) { this.stuckT += dt; if (this.stuckT > 0.5) { this.jump(); this.stuckT = 0; this.sideT = 0.6; } }
    else this.stuckT = 0;
  }
  private botTgt = -1; private lastTouch = -1;
  /** the obby autopilot: lock onto the next pad, jump from near the edge, steer to its middle and drop on; the double
   *  jump is only for when it's falling short */
  private botObby() {
    const P = this.course.pieces; if (!P.length) return;
    let here = this.padOn ? P.indexOf(this.padOn) : -1;
    if (here < 0 && this.onGround) {
      for (let i = 0; i < P.length; i++) { const q = P[i]; if (Math.hypot(q.x - this.px, q.z - this.pz) < q.r + 0.4 && Math.abs(this.py - (q.y + 0.14)) < 0.8) { here = i; break; } }
      if (here < 0) { let bd = 1e9; for (let i = 0; i <= Math.min(P.length - 1, this.bestPiece + 1); i++) if (P[i].kind === "check") { const d = Math.hypot(P[i].x - this.px, P[i].z - this.pz); if (d < bd) { bd = d; here = i; } } }
    }
    if (this.onGround && here >= 0) this.botTgt = Math.min(P.length - 1, here + 1);
    if (this.botTgt < 0) this.botTgt = 1;
    // touched the target in the air (a spring pad throws you on): aim for the one after
    if (!this.onGround && this.lastTouch === this.botTgt && this.botTgt < P.length - 1) this.botTgt++;
    const t = P[this.botTgt]; if (!t) return;
    const dx = t.x - this.px, dz = t.z - this.pz, D = Math.hypot(dx, dz) || 1e-3, edge = D - t.r;
    if (this.onGround) {
      if (t.kind === "crumble" && (t.down > 0 || t.fall > 0)) { this.botX = 0; this.botZ = 0; return; }
      this.botX = dx / D; this.botZ = dz / D;
      const rise = t.y - (here >= 0 ? P[here].y : this.py - 0.14), reach = 3.0 - Math.max(0, rise) * 0.5 + Math.max(0, -rise) * 0.3;
      if (edge < reach && this.botJumpT <= 0) { this.jump(); this.botJumpT = 0.3; }
    } else {
      const k = Math.min(1, D / 2.2); this.botX = (dx / D) * k; this.botZ = (dz / D) * k;
      if (D < t.r * 0.45) { this.botX = 0; this.botZ = 0; }
      if (this.vy < 0.5 && this.jumps < 2 && this.py < t.y + 1.0 && edge > 0.3) this.jump();
    }
  }

  // ---------------------------------------------------------------- the stage-end party
  private fwT = 0; private fwCols = ["#FF5A8A", "#FFD23A", "#5AD8FF", "#7AFF9A", "#C8A8FF", "#FF9A3A"].map((h) => new THREE.Color(h));
  private updateStageEnd(dt: number) {
    this.fwT -= dt;
    if (this.fwT <= 0 && this.modeT < 5.8) {
      this.fwT = 0.25 + Math.random() * 0.3;
      const t = this.lm.tree, a = Math.random() * 6.28, r = 6 + Math.random() * 22, x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r, y = 16 + Math.random() * 14, col = this.fwCols[Math.floor(Math.random() * this.fwCols.length)];
      this.spark.burst(x, y, z, 36, 9, 1.4, 0.8, col, { grav: 5, drag: 1.5, up: 0 }); this.glow.burst(x, y, z, 18, 5, 0.6, 1.2, col);
      sfx("boom", { gain: 0.3, rate: 1.4 + Math.random() * 0.4, pan: this.panOf(x, z) });
    }
    if (this.modeT > 6.6) this.load(this.stage + 1, 0, "intro");
  }

  dispose() {
    this.stop(); this.gov.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey); window.removeEventListener("pointerup", this.onPointer);
    this.boss?.dispose(); this.world.dispose(); this.terrain.dispose(); this.sea.dispose(); this.heroRig.dispose();
    this.fx.dispose(this.scene); this.glow.dispose(this.scene); this.spark.dispose(this.scene); this.rings.dispose(this.scene); this.weather.dispose(this.scene);
    for (const m of [this.bubble, this.shieldM, this.bobber]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    for (const m of [this.shotMesh, this.warnMesh, this.goalMesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __wish?: Game }).__wish;
  }
}
