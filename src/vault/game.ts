// Vaultstrike: the game. A first-person voxel shooter on floating sky courses — run, jump (double jump on jet boots),
// slide and bounce on pads through parkour sectors, then hold arenas against waves of the Glitch Legion, climb sniper
// towers, survive gauntlets, defend the vault core and crack the vault boss at the end of every stage. Guns (hitscan,
// rockets, flame, beam, lightning, gloop), cube bombs, powers, pickups, coins and stolen guns; hearts are respawns at the
// sector's checkpoint, and running out restarts only the sector. Cinematic cameras: a fly-in over each stage down into
// the hero, arena reveals, boss entrances, slow-motion kill cams, a death cam and a victory orbit at the vault; the next
// stage starts by itself. Everything is pooled: nothing is allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { glowTex, markTex, puffTex, ringTex, sparkTex } from "@/fang/kit";
import { Fx, POINT_SCALE, Rings, Streaks, WeatherFx, weatherTextures } from "@/fang/fx";
import type { Weather as FangWeather } from "@/fang/data";
import { BOMBS, BOSSES, FOES, GUNS, POWERS, bombById, gunById, heartsMax, heroById, powerById, type BombId, type BossMove, type FoeId, type GunDef, type GunId, type HeroId, type PowerId, type UpgradeId, type Weather } from "./data";
import { stagePlan, type RoomKind, type StagePlan } from "./stages";
import { buildCourse, type Box, type Course, type Pickup, type Room } from "./course";
import { arrowTex, blockGeo, blockTex, buildBlocks, buildDecor, coinGeo, coreGeo, crateGeo, fallTex, fieldTex, gemGeo, heartGeo, laserGeo, orbGeo, padGeo, portalSwirl, ringGeo, spinnerGeo } from "./build";
import { BotRig, HeroRig, ViewModel } from "./rigs";
import { animateBoss, buildBoss, type BossRig } from "./bosses";
import { Scenery } from "./scenery";
import { LiveSound, resetSfx, sfx, type VaultSfx } from "./sound";
import { VaultMusic } from "./music";
import type { Settings, Totals } from "./save";

export type Mode = "attract" | "cine" | "play" | "dead" | "clear";
export interface Hud {
  mode: Mode; hp: number; hpMax: number; hearts: number; heartCap: number; coins: number; gems: number; stage: number; label: string; world: string; codename: string; twist: string;
  roomI: number; roomN: number; roomKind: RoomKind; roomName: string; objective: string; progress: number; boss: { name: string; hp: number; max: number; rage: boolean } | null; core: number | null;
  gun: GunId; gunName: string; ammo: number; mag: number; reload: number; loot: boolean; slot: number; bomb: BombId; bombs: number; powers: { id: PowerId; t: number; dur: number }[];
  stored: Record<PowerId, number>; combo: number; kills: number; aiming: boolean;
}
export type GameEvent =
  | { type: "stage"; n: number; label: string; world: string; codename: string; twist: string; resumed: boolean; room: number; rooms: string[] }
  | { type: "room"; i: number; n: number; kind: RoomKind; name: string; hint: string }
  | { type: "wave"; n: number; of: number; bots: number }
  | { type: "roomClear"; name: string; coins: number }
  | { type: "stageClear"; n: number; label: string; coins: number; gems: number }
  | { type: "world"; name: string; blurb: string }
  | { type: "boss"; name: string; title: string }
  | { type: "bossDown"; name: string; coins: number }
  | { type: "enrage"; name: string }
  | { type: "died"; hearts: number; why: string }
  | { type: "outOfHearts" }
  | { type: "respawn" }
  | { type: "hurt"; ang: number; dmg: number }
  | { type: "hit"; head: boolean; kill: boolean; crit: boolean }
  | { type: "power"; id: PowerId; free: boolean }
  | { type: "loot"; gun: string }
  | { type: "streak"; n: number; text: string }
  | { type: "toast"; text: string; tone?: "good" | "bad" | "" }
  | { type: "flash"; color: string };
export interface GameOptions {
  stage: number; room: number; hero: HeroId; primary: GunId; secondary: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; hearts: number; coins: number; gems: number; settings: Settings; touch: boolean;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onGems: (n: number) => void; onHearts: (n: number) => void;
  onBombs: (b: Record<BombId, number>) => void; onPowers: (p: Record<PowerId, number>) => void; onCheckpoint: (stage: number, room: number) => void; onTotals: (t: Partial<Totals>) => void;
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (x: number) => x * x * (3 - 2 * x);
const HW = 0.34, H_STAND = 1.8, H_SLIDE = 1.0, EYE = 1.62, VM_S = 0.36;
const WEATHER_MAP: Record<Weather, FangWeather> = { none: "none", pollen: "petals", rain: "rain", sparkle: "sparkle", snow: "snow", embers: "embers", dust: "dust", leaves: "leaves", bubbles: "bubbles", stars: "motes", fireflies: "fireflies", motes: "motes", storm: "rain" };
const COL = { white: new THREE.Color("#FFFFFF"), gold: new THREE.Color("#FFD23A"), red: new THREE.Color("#FF3A4A"), fire: new THREE.Color("#FF7A2A"), smoke: new THREE.Color("#6A6A78"), ice: new THREE.Color("#9AE8FF"), bolt: new THREE.Color("#BFD8FF"), green: new THREE.Color("#7CFF8A"), purple: new THREE.Color("#B07AFF"), gloop: new THREE.Color("#B0FF5A"), cyan: new THREE.Color("#2CF4FF"), pink: new THREE.Color("#FF5AC8") };
const tmpC = new THREE.Color();

interface Foe {
  on: boolean; id: FoeId; rig: BotRig; x: number; y: number; z: number; vx: number; vz: number; vy: number; yaw: number; hp: number; max: number; area: Box; air: boolean;
  t: number; cd: number; state: 0 | 1 | 2 | 3; st: number; phase: number; flash: number; freeze: number; slow: number; elite: boolean; wave: number; room: number; tx: number; tz: number; spawnT: number; pull: number; boss: boolean;
}
interface Shot { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; kind: 0 | 1 | 2 | 3; r: number } // 0 bolt, 1 orb, 2 lob (grav), 3 meteor
interface Proj { on: boolean; kind: "rocket" | "gloop" | "bomb" | "missile"; bomb: BombId; mesh: THREE.Mesh; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; fuse: number; dmg: number; splash: number; stuck: Foe | null; hp: number; boss: boolean }
interface Piece { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; s: number; t: number; life: number; floor: number }
interface Meteor { on: boolean; x: number; y: number; z: number; t: number; mark: THREE.Mesh }

export class Game {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; vmScene = new THREE.Scene(); vmCam: THREE.PerspectiveCamera;
  mode: Mode = "attract"; bot = false; god = false; camHold = false; timeScale = 1; paused = false;
  plan!: StagePlan; course!: Course; roomI = 0;
  private host: HTMLElement; private opts: GameOptions; private quality: Quality; private pr: number; private gov: FrameGovernor; private lite: boolean; private phone: boolean;
  private raf = 0; private last = 0; private t = 0; private w = 1; private h = 1; private hudT = 0;
  // lights / world
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private scenery: Scenery | null = null; private weather: WeatherFx;
  private litMat: THREE.MeshLambertMaterial; private glowMat: THREE.MeshBasicMaterial; private blockMat: THREE.MeshLambertMaterial;
  private stageObjs: THREE.Object3D[] = []; private stageGeos: THREE.BufferGeometry[] = []; private stageMats: THREE.Material[] = [];
  // collision
  private grid = new Map<number, number[]>(); private solid: Box[] = []; private stamp: Uint32Array = new Uint32Array(1); private stampN = 1; private cand: number[] = [];
  private movers: { b: Box & { axis: 0 | 1 | 2; amp: number; period: number; phase: number; off: number; dOff: number }; mesh: THREE.Mesh; base: Box }[] = [];
  private crumbles: { b: Box; mesh: THREE.Mesh; state: number; t: number; y0: number; vy: number }[] = [];
  private pushers: { b: Box; base: Box; mesh: THREE.Mesh; amp: number; period: number; phase: number; off: number; d: number }[] = [];
  private gates: { b: Box; mesh: THREE.Mesh; open: number; room: number }[] = [];
  // player
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3(); yaw = 0; pitch = 0;
  private grounded = false; private jumps = 0; private jumpMax = 2; private slideT = 0; private sprint = false; private aim = false; private fire = false; private moveX = 0; private moveY = 0;
  private ph = H_STAND; private bob = 0; private land = 0; private kick = 0; private shake = 0; private lastSafe = new THREE.Vector3(); private safeT = 0; private relay = new THREE.Vector3(); private relayOn = false; private moverT = 0; private wayT = { x: 0, y: 0, z: 0 }; private climbK = 0; private onMover = -1; private airT = 0;
  hp = 100; hpMax = 100; hearts = 3; heartCap = 3; coins = 0; gems = 0; private hero: HeroId;
  private slots: { gun: GunDef; ammo: number; reserve: number }[] = []; private slot = 0; private reloadT = 0; private fireCd = 0; private swapT = 0; private spin = 0; private burstHeld = false;
  private bomb: BombId; private bombs: Record<BombId, number>; private stored: Record<PowerId, number>; private powers: { id: PowerId; t: number; dur: number }[] = [];
  private up: Record<UpgradeId, number>; private settings: Settings; private touch: boolean;
  private combo = 0; private comboT = 0; private kills = 0; private streak = 0; private streakT = 0; private hurtT = 0; private regenT = 0;
  // rooms / waves
  private wave = 0; private waveSpawned = 0; private waveQueue: number[] = []; private spawnT = 0; private roomDone = false; private coreHp = 0; private coreMax = 1000; private holdT = 0; private roomCoins = 0;
  private roomStarted = -1; private stageCoins = 0;
  // actors
  private foes: Foe[] = []; private rigPool = new Map<string, BotRig[]>(); private shots: Shot[] = []; private shotMesh: THREE.InstancedMesh; private projs: Proj[] = [];
  private pieces: Piece[] = []; private pieceMesh: THREE.InstancedMesh; private meteors: Meteor[] = [];
  private boss: { rig: BossRig; id: string; hp: number; max: number; x: number; y: number; z: number; yaw: number; t: number; cd: number; move: BossMove | null; mt: number; rage: boolean; walk: number; atk: number; dead: boolean; vx: number; vz: number; ringR: number; sweepA: number; sweepOn: boolean; flash: number; trail: THREE.Vector3[]; } | null = null;
  // pickups
  private pick = new Map<string, THREE.InstancedMesh>(); private pickList: Pickup[] = []; private pickIdx = new Map<string, Pickup[]>();
  // fx
  private sparks: Fx; private puffs: Fx; private rings: Rings; private streaks: Streaks; private beam: THREE.Mesh; private muzzle: THREE.Sprite; private shield: THREE.Mesh; private ringMarks: THREE.Mesh[] = [];
  private slamRing: THREE.Mesh; private sweepBeam: THREE.Mesh; private novaBall: THREE.Mesh;
  // gadgets
  private gadgets: { pads: { x: number; y: number; z: number; vy: number; fwd: number; dz: number; ring: THREE.Mesh; t: number }[]; rings: { x: number; y: number; z: number; mesh: THREE.Mesh; hit: number }[]; lasers: { l: { x0: number; x1: number; y: number; z: number; h: number; period: number; on: number; phase: number }; mesh: THREE.Mesh; live: boolean }[]; spinners: { x: number; y: number; z: number; len: number; speed: number; ang: number; mesh: THREE.Mesh }[]; conveyors: Box[]; portals: THREE.Mesh[]; core: { stand: THREE.Mesh; gem: THREE.Mesh } | null; beacons: { mesh: THREE.Mesh; room: number }[] } = { pads: [], rings: [], lasers: [], spinners: [], conveyors: [], portals: [], core: null, beacons: [] };
  private convTex: THREE.Texture; private fieldT: THREE.Texture; private fallT: THREE.Texture;
  // view
  private vm: ViewModel; private heroRig: HeroRig; private music = new VaultMusic(); private live = new LiveSound();
  private cine: { kind: "intro" | "reveal" | "boss" | "bossDie" | "clear" | "death" | "attract"; t: number; dur: number; a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; look: THREE.Vector3; look2: THREE.Vector3 } | null = null;
  private fov = 78; private slowT = 0; private flashT = 0; private stepT = 0; private nextStageT = 0; private deadT = 0; private outOfHearts = false; private lastHudMode: Mode = "attract";
  private v1 = new THREE.Vector3(); private v2 = new THREE.Vector3(); private v3 = new THREE.Vector3(); private q1 = new THREE.Quaternion(); private e1 = new THREE.Euler(0, 0, 0, "YXZ"); private m4 = new THREE.Matrix4(); private s3 = new THREE.Vector3(1, 1, 1);
  private dir = new THREE.Vector3(); private right = new THREE.Vector3(); private camPos = new THREE.Vector3();
  els: { way?: HTMLElement | null; wayD?: HTMLElement | null; cross?: HTMLElement | null; vig?: HTMLElement | null } = {};

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.lite = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.autoClear = false;
    host.appendChild(this.renderer.domElement); this.renderer.domElement.className = "vs-canvas"; this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    this.gov = new FrameGovernor((s) => { this.renderer.setPixelRatio(this.pr * s); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(78, 1, 0.05, 2600); this.scene.add(this.camera);
    this.vmCam = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
    this.hemi = new THREE.HemisphereLight("#FFFFFF", "#666666", 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#FFFFFF", 2); this.sun.castShadow = this.renderer.shadowMap.enabled;
    const sc = this.sun.shadow.camera; sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 1; sc.far = 160; this.sun.shadow.mapSize.set(this.lite ? 512 : 1024, this.lite ? 512 : 1024); this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);
    this.vmScene.add(new THREE.HemisphereLight("#FFFFFF", "#888888", 1.6)); const vl = new THREE.DirectionalLight("#FFFFFF", 1.6); vl.position.set(1, 2, 1); this.vmScene.add(vl);
    this.litMat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.blockMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: blockTex() });
    this.hero = opts.hero; this.settings = opts.settings; this.touch = opts.touch;
    this.bomb = opts.bomb; this.bombs = { ...opts.bombs }; this.stored = { ...opts.powers }; this.up = { ...opts.upgrades };
    this.coins = opts.coins; this.gems = opts.gems;
    // fx
    const wt = weatherTextures({ puff: puffTex(), glow: glowTex(), spark: sparkTex() });
    this.weather = new WeatherFx(this.scene, wt, this.lite ? 160 : 280);
    this.sparks = new Fx(this.scene, sparkTex(), this.lite ? 500 : 900, true); this.puffs = new Fx(this.scene, puffTex(), this.lite ? 300 : 600, false);
    this.rings = new Rings(this.scene, ringTex(), 40); this.streaks = new Streaks(this.scene, 500);
    this.shotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ color: "#FFFFFF" }), 160); this.shotMesh.frustumCulled = false; this.shotMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3), 3);
    for (let i = 0; i < 160; i++) { this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 0, kind: 0, r: 0.4 }); this.shotMesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); }
    this.scene.add(this.shotMesh);
    this.pieceMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#FFFFFF" }), 260); this.pieceMesh.frustumCulled = false; this.pieceMesh.castShadow = false;
    this.pieceMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(260 * 3), 3);
    for (let i = 0; i < 260; i++) { this.pieces.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, s: 0.2, t: 0, life: 1, floor: -999 }); this.pieceMesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); }
    this.scene.add(this.pieceMesh);
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshBasicMaterial({ color: "#FFFFFF" })); m.visible = false; this.scene.add(m);
      this.projs.push({ on: false, kind: "rocket", bomb: "frag", mesh: m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, fuse: 0, dmg: 0, splash: 0, stuck: null, hp: 1, boss: false });
    }
    const mk = markTex();
    for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: mk, color: "#FF5A3A", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.visible = false; this.scene.add(m); this.meteors.push({ on: false, x: 0, y: 0, z: 0, t: 0, mark: m }); }
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: "#E85AFF", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); this.beam.visible = false; this.scene.add(this.beam);
    this.muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex(), color: "#FFE08A", blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false })); this.muzzle.scale.setScalar(0.35); this.muzzle.visible = false; this.vmScene.add(this.muzzle);
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.4, 18, 12), new THREE.MeshBasicMaterial({ color: "#5AF2FF", transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); this.shield.visible = false; this.scene.add(this.shield);
    this.slamRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: "#FF6A3A", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })); this.slamRing.rotation.x = -Math.PI / 2; this.slamRing.visible = false; this.scene.add(this.slamRing);
    this.sweepBeam = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 0.35), new THREE.MeshBasicMaterial({ color: "#FF3A5A", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); this.sweepBeam.visible = false; this.scene.add(this.sweepBeam);
    this.novaBall = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: "#FFD23A", transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); this.novaBall.visible = false; this.scene.add(this.novaBall);
    this.convTex = arrowTex().clone(); this.convTex.needsUpdate = true; this.fieldT = fieldTex(); this.fallT = fallTex().clone(); this.fallT.needsUpdate = true;
    // hero, viewmodel
    const hd = heroById(this.hero);
    this.vm = new ViewModel(hd); this.vm.root.scale.setScalar(VM_S); this.vmCam.add(this.vm.root); this.vmScene.add(this.vmCam); this.vm.root.position.set(0.2, -0.2, -0.5);
    this.heroRig = new HeroRig(hd, null, this.litMat); this.heroRig.root.visible = false; this.scene.add(this.heroRig.root);
    this.setupSlots(opts.primary, opts.secondary);
    this.resize();
    window.addEventListener("resize", this.resize);
    this.build(opts.stage, opts.room, true);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------ setup
  private setupSlots(p: GunId, s: GunId) {
    const mag = (g: GunDef) => Math.round(g.mag * (1 + this.up.ammo * 0.1));
    this.slots = [p, s].map((id) => { const g = gunById(id); return { gun: g, ammo: mag(g), reserve: -1 }; });
    this.slot = 0; this.vm.setGun(this.slots[0].gun); this.heroRig.setGun(this.slots[0].gun);
  }
  private magOf(g: GunDef) { return Math.round(g.mag * (1 + this.up.ammo * 0.1)); }
  private heroStats() { const h = heroById(this.hero); return h; }
  setHero(id: HeroId) {
    this.hero = id; const hd = heroById(id);
    this.vmCam.remove(this.vm.root); this.vm.dispose(); this.vm = new ViewModel(hd); this.vm.root.scale.setScalar(VM_S); this.vmCam.add(this.vm.root); this.vm.root.position.set(0.2, -0.2, -0.5); this.vm.setGun(this.slots[this.slot].gun);
    this.scene.remove(this.heroRig.root); this.heroRig.dispose(); this.heroRig = new HeroRig(hd, this.slots[this.slot].gun, this.litMat); this.heroRig.root.visible = this.mode === "attract"; this.scene.add(this.heroRig.root);
    this.calcStats(true);
  }
  setLoadout(p: GunId, s: GunId) { if (this.slots[0]?.gun.id === p && this.slots[1]?.gun.id === s) return; this.setupSlots(p, s); }
  setInventory(bomb: BombId, bombs: Record<BombId, number>, powers: Record<PowerId, number>, up: Record<UpgradeId, number>, coins: number, gems: number) { this.bomb = bomb; this.bombs = { ...bombs }; this.stored = { ...powers }; this.up = { ...up }; this.coins = coins; this.gems = gems; this.calcStats(false); }
  setSettings(s: Settings) { this.settings = s; }
  private calcStats(refill: boolean) {
    const h = this.heroStats();
    this.hpMax = Math.round(h.hp + this.up.health * 12);
    this.heartCap = heartsMax(this.up.hearts, this.hero);
    this.jumpMax = this.hero === "juno" ? 3 : 2;
    if (refill) this.hp = this.hpMax; else this.hp = Math.min(this.hp, this.hpMax);
  }

  /** build a stage: the course, its meshes, collision, gadgets, pickups and the sky */
  private build(n: number, room: number, first: boolean) {
    this.clearStage();
    const plan = stagePlan(n), course = buildCourse(plan), w = plan.world;
    this.plan = plan; this.course = course;
    this.roomI = clamp(room, 0, course.rooms.length - 1); this.roomStarted = -1; this.stageCoins = 0;
    // world light & fog
    this.scene.fog = new THREE.Fog(w.fog, w.fogNear, w.fogFar);
    this.renderer.setClearColor(w.fog);
    this.hemi.color.set(w.hemiTop); this.hemi.groundColor.set(w.hemiBot); this.hemi.intensity = w.amb * 1.6;
    this.sun.color.set(w.sun); this.sun.intensity = w.sunI;
    this.scenery = new Scenery(this.scene, w, course.rooms[0]?.start.y ?? 0, this.lite);
    this.weather.set(WEATHER_MAP[w.weather], 0, 0, 0); this.shrinkWeather();
    const keep = (o: THREE.Object3D) => { this.scene.add(o); this.stageObjs.push(o); return o; };
    const geo = <T extends THREE.BufferGeometry>(g: T) => { this.stageGeos.push(g); return g; };
    const mat = <T extends THREE.Material>(m: T) => { this.stageMats.push(m); return m; };
    // static blocks + props
    const blocks = buildBlocks(course, w, this.blockMat); geo(blocks.geometry); keep(blocks);
    const [decor, glow] = buildDecor(course, w, this.litMat, this.glowMat); geo((decor as THREE.Mesh).geometry); geo((glow as THREE.Mesh).geometry); keep(decor); keep(glow);
    // collision
    this.solid = course.blocks.filter((b) => b.solid && b.style !== "trim");
    this.grid.clear(); this.stamp = new Uint32Array(this.solid.length + 64); this.stampN = 1;
    this.solid.forEach((b, i) => { for (let x = Math.floor(b.x0 / 4); x <= Math.floor((b.x1 - 0.001) / 4); x++) for (let z = Math.floor(b.z0 / 4); z <= Math.floor((b.z1 - 0.001) / 4); z++) { const k = (x + 4096) * 8192 + (z + 4096); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(i); } });
    // gadgets
    this.movers = course.movers.map((m, i) => { const mesh = new THREE.Mesh(geo(blockGeo(m, "metal", w, 900 + i)), this.blockMat); mesh.castShadow = true; mesh.receiveShadow = true; keep(mesh); return { b: { ...m }, mesh, base: { ...m } }; });
    this.crumbles = course.crumbles.map((c, i) => { const mesh = new THREE.Mesh(geo(blockGeo(c, "stone", w, 700 + i)), this.blockMat); mesh.position.set((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2); mesh.castShadow = true; keep(mesh); return { b: { ...c }, mesh, state: 0, t: 0, y0: c.y0, vy: 0 }; });
    this.pushers = course.pushers.map((p, i) => { const mesh = new THREE.Mesh(geo(blockGeo(p, "cover", w, 500 + i)), this.blockMat); mesh.castShadow = true; keep(mesh); return { b: { ...p }, base: { ...p }, mesh, amp: p.amp, period: p.period, phase: p.phase, off: 0, d: 0 }; });
    const fieldMat = mat(new THREE.MeshBasicMaterial({ map: this.fieldT, color: w.glow, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.gates = course.rooms.filter((r) => r.gate).map((r) => { const b = r.gate!; const mesh = new THREE.Mesh(geo(new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0)), fieldMat); mesh.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2); keep(mesh); return { b, mesh, open: 0, room: r.i }; });
    const pg = padGeo(w.glow), padBase = geo(pg.base), padRing = geo(pg.ring);
    this.gadgets.pads = course.pads.map((p) => { const base = new THREE.Mesh(padBase, this.litMat); base.position.set(p.x, p.y, p.z); keep(base); const ring = new THREE.Mesh(padRing, this.glowMat); ring.position.set(p.x, p.y, p.z); if (p.dz) ring.rotation.y = 0; keep(ring); return { x: p.x, y: p.y, z: p.z, vy: p.vy, fwd: p.fwd, dz: p.dz, ring, t: 0 }; });
    const rg = geo(ringGeo(w.glow)); this.gadgets.rings = course.rings.map((r) => { const m = new THREE.Mesh(rg, this.glowMat); m.position.set(r.x, r.y, r.z); keep(m); return { x: r.x, y: r.y, z: r.z, mesh: m, hit: 0 }; });
    const lg = geo(laserGeo()), lm = mat(new THREE.MeshBasicMaterial({ color: "#FF3A4A", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.gadgets.lasers = course.lasers.map((l) => { const m = new THREE.Group() as unknown as THREE.Mesh; for (let k = 0; k < 4; k++) { const bar = new THREE.Mesh(lg, lm); bar.scale.set(l.x1 - l.x0, 1.6, 1.6); bar.position.set(0, 0.3 + k * (l.h / 4), 0); m.add(bar); } m.position.set((l.x0 + l.x1) / 2, l.y, l.z); keep(m); return { l, mesh: m, live: false }; });
    const sg = geo(spinnerGeo()); this.gadgets.spinners = course.spinners.map((s) => { const m = new THREE.Mesh(sg, this.litMat); m.scale.set(s.len * 2, 1, 1); m.position.set(s.x, s.y + 0.2, s.z); m.castShadow = true; keep(m); return { ...s, mesh: m }; });
    const cm = mat(new THREE.MeshBasicMaterial({ map: this.convTex, color: w.trim, transparent: true, opacity: 0.75, depthWrite: false }));
    this.gadgets.conveyors = course.conveyors.map((c) => { const pl = new THREE.Mesh(geo(new THREE.PlaneGeometry(c.x1 - c.x0, c.z1 - c.z0)), cm); pl.rotation.x = -Math.PI / 2; pl.position.set((c.x0 + c.x1) / 2, c.y1 - 0.08, (c.z0 + c.z1) / 2); keep(pl); this.convTex.repeat.set(2, (c.z1 - c.z0) / 3); return c; });
    const sw = geo(portalSwirl(w.glow)); this.gadgets.portals = course.decor.filter((d) => d.kind === "portal").map((d) => { const m = new THREE.Mesh(sw, this.glowMat); m.position.set(d.x, d.y + 2.1, d.z); m.rotation.y = d.r; keep(m); return m; });
    const bm = mat(new THREE.MeshBasicMaterial({ color: w.glow, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })), bg = geo(new THREE.CylinderGeometry(0.9, 0.9, 40, 12, 1, true));
    this.gadgets.beacons = course.decor.filter((d) => d.kind === "checkpoint").map((d, i) => { const m = new THREE.Mesh(bg, bm.clone()); this.stageMats.push(m.material as THREE.Material); m.position.set(d.x, d.y + 20, d.z); keep(m); return { mesh: m, room: i }; });
    const fm = mat(new THREE.MeshBasicMaterial({ map: this.fallT, color: w.id === "forge" ? "#FF7A2A" : w.id === "neon" ? w.glow : "#E8F6FF", transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    for (const f of course.falls) { const m = new THREE.Mesh(geo(new THREE.PlaneGeometry(2.4, f.h)), fm); m.position.set(f.x, f.y - f.h / 2, f.z); m.rotation.y = Math.PI / 2; keep(m); }
    this.gadgets.core = null;
    const coreRoom = course.rooms.find((r) => r.core);
    if (coreRoom?.core) { const cg = coreGeo(w.glow); const stand = new THREE.Mesh(geo(cg.stand), this.litMat), gem = new THREE.Mesh(geo(cg.gem), this.glowMat); stand.position.set(coreRoom.core.x, coreRoom.core.y + 0.8, coreRoom.core.z); gem.position.set(coreRoom.core.x, coreRoom.core.y + 3.4, coreRoom.core.z); keep(stand); keep(gem); this.gadgets.core = { stand, gem }; }
    // pickups
    this.pickList = course.pickups; this.pickIdx.clear();
    for (const p of this.pickList) { const k = this.pickKey(p); let a = this.pickIdx.get(k); if (!a) this.pickIdx.set(k, (a = [])); a.push(p); }
    const geos: Record<string, () => THREE.BufferGeometry> = { coin: coinGeo, gem: gemGeo, heart: heartGeo, ammo: () => crateGeo("ammo"), bomb: () => crateGeo("bomb"), medkit: () => crateGeo("medkit"), gun: () => crateGeo("gun"), power: orbGeo };
    for (const k of Object.keys(geos)) {
      const list = this.pickIdx.get(k) ?? []; const cap = list.length + (k === "coin" ? 400 : k === "ammo" || k === "medkit" ? 40 : 8);
      if (k === "coin") while (list.length < cap) list.push({ kind: "coin", x: 0, y: -9999, z: 0, taken: true, room: -1 });
      else while (list.length < cap) list.push({ kind: k as Pickup["kind"], x: 0, y: -9999, z: 0, taken: true, room: -1 });
      this.pickIdx.set(k, list);
      const im = new THREE.InstancedMesh(geo(geos[k]()), k === "power" || k === "gem" ? this.glowMat : this.litMat, cap); im.frustumCulled = false;
      if (k === "power") im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      keep(im); this.pick.set(k, im);
    }
    // the hero for cinematics
    const r0 = course.rooms[this.roomI];
    this.placePlayer(r0.start.x, r0.start.y, r0.start.z, 0);
    this.calcStats(true);
    this.hearts = clamp(this.opts.hearts > 0 ? this.opts.hearts : this.heartCap, 1, this.heartCap);
    void first;
  }
  private pickKey(p: Pickup) { return p.kind; }
  /** the shared weather is sized for a camera behind a runner: seen from the eyes it needs smaller flakes */
  private shrinkWeather() {
    const pts = this.weather["pts"] as THREE.Points, a = pts.geometry.getAttribute("aSize") as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) a.array[i] *= 0.42;
    a.needsUpdate = true;
  }
  private clearStage() {
    for (const o of this.stageObjs) this.scene.remove(o);
    for (const g of this.stageGeos) g.dispose(); for (const m of this.stageMats) m.dispose();
    this.stageObjs = []; this.stageGeos = []; this.stageMats = [];
    this.pick.forEach((im) => im.dispose()); this.pick.clear();
    this.scenery?.dispose(); this.scenery = null;
    for (const f of this.foes) this.releaseFoe(f);
    this.foes = [];
    if (this.boss) { this.scene.remove(this.boss.rig.root); this.boss.rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.boss.rig.mat.dispose(); this.boss = null; }
    for (const s of this.shots) s.on = false; for (const p of this.projs) { p.on = false; p.mesh.visible = false; } for (const p of this.pieces) p.on = false; for (const m of this.meteors) { m.on = false; m.mark.visible = false; }
    this.sparks.clear(); this.puffs.clear(); this.rings.clear(); this.streaks.clear();
    this.slamRing.visible = false; this.sweepBeam.visible = false; this.novaBall.visible = false; this.beam.visible = false;
  }
  private placePlayer(x: number, y: number, z: number, yaw: number) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.lastSafe.set(x, y, z); this.grounded = true; this.jumps = 0; }

  // ------------------------------------------------------------ flow
  /** show a stage behind the home screen: the hero idling at the start, the camera circling */
  attract(stage: number, room: number) {
    this.mode = "attract"; this.paused = false; this.build(stage, room, false); this.cine = null;
    this.heroRig.root.visible = true;
    this.music.play({ band: this.plan.world.band, scale: this.plan.world.scale, bpm: this.plan.world.bpm, root: this.plan.world.root, seed: this.plan.seed, heat: 0 });
  }
  /** start playing from the attract screen: the stage fly-in, then the first sector */
  play(resumed = false) {
    if (this.mode !== "attract") return;
    this.calcStats(true);
    this.hearts = clamp(this.opts.hearts > 0 ? this.opts.hearts : this.heartCap, 1, this.heartCap);
    this.announceStage(resumed);
    this.startIntro();
  }
  private announceStage(resumed: boolean) {
    const p = this.plan;
    this.opts.onEvent({ type: "stage", n: p.n, label: p.label, world: p.world.name, codename: p.codename, twist: p.twistText, resumed, room: this.roomI, rooms: p.rooms.map((r) => r.name) });
  }
  private startIntro() {
    const c = this.course, r = c.rooms[this.roomI], ahead = c.rooms[Math.min(c.rooms.length - 1, this.roomI + 1)];
    this.mode = "cine"; this.heroRig.root.visible = true;
    this.placePlayer(r.start.x, r.start.y, r.start.z, 0);
    const a = this.v1.set(ahead.center.x + 30, ahead.center.y + 34, ahead.center.z + 10).clone();
    const b = new THREE.Vector3(r.start.x - 7, r.start.y + 4.5, r.start.z - 9);
    const cc = new THREE.Vector3(r.start.x, r.start.y + EYE, r.start.z);
    this.cine = { kind: "intro", t: 0, dur: 4.2, a, b, c: cc, look: new THREE.Vector3(ahead.center.x, ahead.center.y, ahead.center.z), look2: new THREE.Vector3(r.start.x, r.start.y + 1.4, r.start.z) };
    sfx("start");
    this.music.play({ band: this.plan.world.band, scale: this.plan.world.scale, bpm: this.plan.world.bpm, root: this.plan.world.root, seed: this.plan.seed + this.roomI * 31, heat: 1 });
  }
  private enterRoom(i: number, fromIntro: boolean) {
    const r = this.course.rooms[i]; if (!r) return;
    this.relay.set(r.start.x, r.start.y, r.start.z); this.relayOn = false; this.climbK = 0;
    this.roomI = i; this.roomStarted = i; this.roomDone = false; this.wave = 0; this.waveSpawned = 0; this.waveQueue = []; this.spawnT = 1.2; this.roomCoins = 0;
    this.opts.onCheckpoint(this.plan.n, i);
    this.opts.onHearts(this.hearts);
    const hint = ({ run: "Reach the next checkpoint — jump the gaps, ride the pads", arena: "Wipe out every wave to open the gate", climb: "Climb the tower — watch for snipers", gauntlet: "Survive the gauntlet — belts, pushers and lasers", defend: "Defend the core until the timer runs out", boss: "Crack the vault guardian" } as Record<RoomKind, string>)[r.plan.kind];
    this.opts.onEvent({ type: "room", i, n: this.course.rooms.length, kind: r.plan.kind, name: r.plan.name, hint });
    for (const b of this.gadgets.beacons) if (b.room === i) (b.mesh.material as THREE.MeshBasicMaterial).color.set("#7CFF8A");
    if (i > 0 && !fromIntro) sfx("check");
    // bots left behind in earlier sectors power down: nobody shoots you in the back across the sky
    let dropped = false;
    for (const f of this.foes) if (f.on && !f.boss && f.room < i) { this.releaseFoe(f); dropped = true; }
    if (dropped) this.foes = this.foes.filter((f) => f.on);
    // wake the bots that live in this sector from the start
    for (const s of this.course.spawns) if (s.room === i && s.wave === 0) this.spawnFoe(s.foe, s.x, s.y, s.z, s.area, s.elite, 0, i, false);
    const heat = r.plan.kind === "boss" ? 3 : r.plan.kind === "arena" || r.plan.kind === "defend" ? 2 : 1;
    this.music.play({ band: this.plan.world.band, scale: this.plan.world.scale, bpm: this.plan.world.bpm, root: this.plan.world.root, seed: this.plan.seed + i * 31, heat: heat as 1 | 2 | 3 });
    if (r.plan.kind === "arena" || r.plan.kind === "defend") {
      if (r.plan.kind === "defend") { this.coreMax = 900 + this.plan.n * 6; this.coreHp = this.coreMax; this.holdT = r.plan.hold; }
      if (!fromIntro) this.startReveal(r);
    }
    if (r.plan.kind === "boss") this.spawnBoss(r);
  }
  private startReveal(r: Room) {
    if (this.bot && this.camHold) return;
    this.mode = "cine";
    const c = r.center;
    this.cine = { kind: "reveal", t: 0, dur: 2.6, a: new THREE.Vector3(c.x - r.size * 1.1, c.y + 14, c.z + r.size * 0.4), b: new THREE.Vector3(c.x + r.size * 1.1, c.y + 9, c.z + r.size * 0.2), c: new THREE.Vector3(), look: new THREE.Vector3(c.x, c.y + 1, c.z), look2: new THREE.Vector3(c.x, c.y + 1, c.z - r.size * 0.4) };
    sfx("wave", { gain: 0.6 });
  }
  private nextWave() {
    const r = this.course.rooms[this.roomI];
    this.wave++; this.waveQueue = [];
    this.course.spawns.forEach((s, i) => { if (s.room === this.roomI && s.wave === this.wave) this.waveQueue.push(i); });
    this.waveSpawned = 0; this.spawnT = 0.4;
    this.opts.onEvent({ type: "wave", n: this.wave, of: r.plan.waves, bots: this.waveQueue.length });
    sfx("wave");
  }
  private roomClear() {
    const r = this.course.rooms[this.roomI]; if (this.roomDone) return;
    this.roomDone = true;
    const bonus = 40 + this.plan.n * 2 + (r.plan.kind === "arena" ? 60 : r.plan.kind === "defend" ? 90 : 0);
    this.addCoins(bonus);
    this.opts.onEvent({ type: "roomClear", name: r.plan.name, coins: bonus });
    sfx("sector");
    const g = this.gates.find((x) => x.room === this.roomI); if (g) { sfx("gate", { delay: 0.6 }); }
    // leftover bots blow up
    for (const f of this.foes) if (f.on && f.room === this.roomI) this.killFoe(f, false, true);
    this.music.play({ band: this.plan.world.band, scale: this.plan.world.scale, bpm: this.plan.world.bpm, root: this.plan.world.root, seed: this.plan.seed + this.roomI * 31 + 7, heat: 1 });
  }

  // ------------------------------------------------------------ input
  setMove(x: number, y: number) { this.moveX = clamp(x, -1, 1); this.moveY = clamp(y, -1, 1); }
  look(dx: number, dy: number) {
    if (this.mode !== "play") return;
    const k = 0.0022 * this.settings.sens * (this.aim ? 0.55 : 1) * this.assistSlow;
    this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k * (this.settings.invert ? -1 : 1), -1.45, 1.45);
  }
  setFire(on: boolean) { this.fire = on; if (!on) this.burstHeld = false; }
  setAim(on: boolean) { this.aim = on; }
  setSprint(on: boolean) { this.sprint = on; }
  jump() {
    if (this.mode !== "play") return;
    const h = this.heroStats(), jv = 9.4 * h.jump * (1 + this.up.jump * 0.04) * (this.plan.twist === "lowgrav" ? 0.85 : 1);
    if (this.grounded || this.airT < 0.12) { this.vel.y = jv; this.grounded = false; this.jumps = 1; this.airT = 0.2; sfx("jump"); if (this.slideT > 0) { this.slideT = 0; } }
    else if (this.jumps < this.jumpMax) { this.vel.y = jv * 0.95; this.jumps++; sfx("double"); this.puffs.burst(this.pos.x, this.pos.y, this.pos.z, 8, 2.5, 0.5, 0.8, COL.white, { grav: -1, drag: 2 }); this.rings.add(this.pos.x, this.pos.y + 0.1, this.pos.z, 0.3, 1.6, 0.35, COL.cyan, true); }
  }
  slide() {
    if (this.mode !== "play" || !this.grounded || this.slideT > 0) return;
    const sp = Math.hypot(this.vel.x, this.vel.z); if (sp < 4) return;
    this.slideT = 0.75; const k = 13.5 / Math.max(1, sp); this.vel.x *= k; this.vel.z *= k; sfx("slide");
  }
  reload() { const s = this.slots[this.slot]; if (this.reloadT > 0 || s.ammo >= this.magOf(s.gun) || this.hasPower("ammo")) return; this.reloadT = this.reloadTime(s.gun); sfx("reload"); }
  private reloadTime(g: GunDef) { return g.reload * this.heroStats().reload * (1 - this.up.reload * 0.07); }
  swap() { if (this.mode !== "play" || this.slots.length < 2) return; this.slot = (this.slot + 1) % this.slots.length; this.reloadT = 0; this.swapT = 0.35; this.spin = 0; this.vm.setGun(this.slots[this.slot].gun); this.heroRig.setGun(this.slots[this.slot].gun); sfx("swap"); }
  throwBomb(): boolean {
    if (this.mode !== "play") return false;
    let id = this.bomb; if ((this.bombs[id] ?? 0) <= 0) { const any = BOMBS.find((b) => (this.bombs[b.id] ?? 0) > 0); if (!any) { this.opts.onEvent({ type: "toast", text: "No bombs left — grab a bomb crate", tone: "bad" }); return false; } id = any.id; }
    const p = this.projs.find((x) => !x.on); if (!p) return false;
    this.bombs[id]--; this.opts.onBombs({ ...this.bombs });
    this.camDir(this.dir);
    const b = bombById(id);
    Object.assign(p, { on: true, kind: "bomb", bomb: id, x: this.camPos.x + this.dir.x * 0.6, y: this.camPos.y - 0.2 + this.dir.y * 0.6, z: this.camPos.z + this.dir.z * 0.6, vx: this.dir.x * 19 + this.vel.x * 0.5, vy: this.dir.y * 19 + 5, vz: this.dir.z * 19 + this.vel.z * 0.5, t: 0, fuse: b.fuse, dmg: b.dmg * (this.hero === "flint" ? 1.25 : 1), splash: b.radius * (this.hero === "flint" ? 1.2 : 1), stuck: null, hp: 1, boss: false });
    (p.mesh.material as THREE.MeshBasicMaterial).color.set(b.color); p.mesh.scale.setScalar(1.2); p.mesh.visible = true;
    sfx("throw"); return true;
  }
  usePower(id: PowerId, free = false): boolean {
    if (this.mode !== "play") return false;
    if (!free) { if ((this.stored[id] ?? 0) <= 0) return false; this.stored[id]--; this.opts.onPowers({ ...this.stored }); }
    const d = powerById(id), ex = this.powers.find((p) => p.id === id);
    if (ex) ex.t = d.dur; else this.powers.push({ id, t: d.dur, dur: d.dur });
    sfx(id === "shield" ? "shield" : id === "bullettime" ? "slowmo" : "power");
    this.rings.add(this.pos.x, this.pos.y + 1, this.pos.z, 0.5, 4, 0.5, tmpC.set(d.color), false);
    this.opts.onEvent({ type: "power", id, free });
    if (id === "ammo") { const s = this.slots[this.slot]; s.ammo = this.magOf(s.gun); this.reloadT = 0; }
    return true;
  }
  private hasPower(id: PowerId) { for (const p of this.powers) if (p.id === id && p.t > 0) return true; return false; }
  selectSlot(i: number) { if (this.mode !== "play" || i === this.slot || !this.slots[i]) return; this.slot = i; this.reloadT = 0; this.swapT = 0.35; this.spin = 0; this.vm.setGun(this.slots[i].gun); this.heroRig.setGun(this.slots[i].gun); sfx("swap"); }
  /** E on a keyboard: the first stored power that isn't already running */
  useNextPower(): PowerId | null { for (const p of POWERS) if ((this.stored[p.id] ?? 0) > 0 && !this.hasPower(p.id)) { this.usePower(p.id); return p.id; } return null; }
  /** the menu's "restart this sector": back to its checkpoint with the sector reset, no heart lost */
  restartRoom() {
    if (this.mode !== "play" && this.mode !== "dead") return;
    this.cine = null; this.outOfHearts = true; this.hearts = Math.max(this.hearts, 1);
    const keep = this.hearts; this.respawn(); this.hearts = keep; this.opts.onHearts(keep);
  }
  get yawNow() { return this.yaw; }
  pause(on: boolean) { this.paused = on; if (on) { this.music.pause(); this.live.off(); } else { this.music.resume(); this.last = 0; } }

  // ------------------------------------------------------------ main loop
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt0 = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016; this.last = now;
    if (this.paused) { this.render(); return; }
    this.frame(dt0);
  };
  /** stop the animation loop: the art and clip scripts step the game themselves */
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  /** one step of the game (art scripts call it directly) */
  frame(dt0: number) {
    let ts = this.timeScale;
    if (this.slowT > 0) { this.slowT -= dt0; ts *= 0.3; }
    if (this.hasPower("bullettime")) ts *= 0.5;
    const dt = dt0 * ts, pdt = this.hasPower("bullettime") ? dt0 * 0.85 : dt; // the player stays quick in bullet time
    this.t += dt;
    if (this.mode === "play" || this.mode === "dead") this.updatePlay(pdt, dt);
    else if (this.mode === "attract") this.updateAttract(dt);
    this.updateWorld(dt, dt0);
    if (this.cine) this.updateCine(dt0);
    else if (this.mode === "play") this.updateCamera(pdt);
    this.updateHero(dt);
    this.scenery?.update(this.t, dt, this.camera, this.camera.position.y);
    this.weather.update(dt, this.t, this.camera.position.x, this.camera.position.y, this.camera.position.z);
    this.sun.position.set(this.pos.x + this.plan.world.sunDir[0] * 60, this.pos.y + this.plan.world.sunDir[1] * 60, this.pos.z + this.plan.world.sunDir[2] * 60); this.sun.target.position.set(this.pos.x, this.pos.y, this.pos.z - 8);
    this.live.update(this.mode === "play", Math.hypot(this.vel.x, this.vel.z), this.vel.y, this.hasPower("jetpack") && this.moveY !== 0, this.spin);
    this.hudT -= dt0; if (this.hudT <= 0 || this.mode !== this.lastHudMode) { this.hudT = 0.08; this.lastHudMode = this.mode; this.pushHud(); }
    this.updateOverlay();
    this.render();
  }
  private render() {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.mode === "play" && !this.cine) { this.renderer.clearDepth(); this.renderer.render(this.vmScene, this.vmCam); }
  }
  resize = () => {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; this.w = w; this.h = h;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.vmCam.aspect = w / h; this.vmCam.fov = w < h ? 72 : 58; this.vmCam.updateProjectionMatrix();
    POINT_SCALE.value = (h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  };

  // ------------------------------------------------------------ attract & cinematics
  private updateAttract(dt: number) {
    const r = this.course.rooms[this.roomI], a = this.t * 0.18;
    this.heroRig.root.visible = true;
    this.camera.position.set(this.pos.x + Math.sin(a) * 6.5, this.pos.y + 2.6 + Math.sin(this.t * 0.3) * 0.4, this.pos.z + Math.cos(a) * 6.5);
    this.camera.lookAt(this.pos.x, this.pos.y + 1.3, this.pos.z);
    if (this.camera.fov !== 55) { this.camera.fov = 55; this.camera.updateProjectionMatrix(); }
    void r; void dt;
  }
  private updateCine(dt: number) {
    const c = this.cine!; c.t += dt; const k = clamp(c.t / c.dur, 0, 1), e = ease(k), cam = this.camera;
    let fov = 60;
    switch (c.kind) {
      case "intro": {
        // a sweep from high over the course down to face the hero, then into first person
        if (k < 0.72) { const q = ease(k / 0.72); cam.position.lerpVectors(c.a, c.b, q); this.v1.lerpVectors(c.look, c.look2, ease(Math.min(1, q * 1.3))); cam.lookAt(this.v1); fov = 62 - q * 10; }
        else { const q = ease((k - 0.72) / 0.28); this.camPos.set(this.pos.x, this.pos.y + EYE, this.pos.z); cam.position.lerpVectors(c.b, this.camPos, q); this.v1.set(this.pos.x, this.pos.y + 1.5, this.pos.z - 10 * q); this.v2.copy(c.look2).lerp(this.v1, q); cam.lookAt(this.v2); fov = 52 + q * (this.settings.fov - 52); }
        this.heroRig.root.visible = k < 0.9;
        if (k >= 1) { this.cine = null; this.mode = "play"; this.heroRig.root.visible = false; this.yaw = 0; this.pitch = 0; this.enterRoom(this.roomI, true); const r = this.course.rooms[this.roomI]; if (r.plan.kind === "arena" || r.plan.kind === "defend") this.startReveal(r); }
        break;
      }
      case "reveal": {
        cam.position.lerpVectors(c.a, c.b, e); this.v1.lerpVectors(c.look, c.look2, e); cam.lookAt(this.v1); fov = 58;
        if (k >= 1) { this.cine = null; this.mode = "play"; }
        break;
      }
      case "boss": {
        const b = this.boss; if (!b) { this.cine = null; this.mode = "play"; break; }
        const hgt = b.rig.height;
        const ang = -0.6 + e * 1.0, R = 9 + hgt * 1.2;
        cam.position.set(b.x + Math.sin(ang) * R, b.y + 1.2 + e * 2, b.z + Math.cos(ang) * R);
        cam.lookAt(b.x, b.y + hgt * (0.55 + e * 0.1), b.z); fov = 50 - e * 6 + (k > 0.45 && k < 0.6 ? Math.sin(c.t * 60) * 0.6 : 0);
        if (k >= 1) { this.cine = null; this.mode = "play"; }
        break;
      }
      case "bossDie": {
        const R = 16 + (this.boss?.rig.height ?? 6);
        cam.position.set(c.look.x + Math.sin(c.t * 0.7) * R, c.look.y + 6 + e * 4, c.look.z + Math.cos(c.t * 0.7) * R); cam.lookAt(c.look.x, c.look.y + 3, c.look.z); fov = 55;
        if (k >= 1) { this.cine = null; this.startClear(); }
        break;
      }
      case "clear": {
        // orbit the hero's victory pose at the vault
        const a = 0.4 + c.t * 0.55, R = 5.2 - e * 1.2;
        cam.position.set(this.pos.x + Math.sin(a) * R, this.pos.y + 1.6 + Math.sin(c.t * 0.8) * 0.3, this.pos.z + Math.cos(a) * R); cam.lookAt(this.pos.x, this.pos.y + 1.3, this.pos.z); fov = 50;
        if (k >= 1) { this.cine = null; this.nextStage(); }
        break;
      }
      case "death": {
        const R = 3 + e * 5; cam.position.set(this.pos.x + Math.sin(this.yaw + 2.6) * R, this.pos.y + 1.5 + e * 5, this.pos.z + Math.cos(this.yaw + 2.6) * R); cam.lookAt(this.pos.x, this.pos.y + 0.4, this.pos.z); fov = 60;
        if (k >= 1) { this.cine = null; this.respawn(); }
        break;
      }
      default: break;
    }
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  private startClear() {
    this.mode = "clear";
    const r = this.course.rooms[this.roomI], b = r.boss ?? r.center;
    this.placePlayer(b.x, r.center.y, b.z + 6, 0);
    this.heroRig.root.visible = true;
    this.cine = { kind: "clear", t: 0, dur: 4.6, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), look2: new THREE.Vector3() };
    const coins = 150 + this.plan.n * 6, gems = 2 + (this.plan.n % 10 === 0 ? 3 : 0);
    this.addCoins(coins); this.gems += gems; this.opts.onGems(this.gems);
    const belt = this.up.bombs + heroById(this.hero).bombs; if (belt > 0) { this.bombs.frag = (this.bombs.frag ?? 0) + belt; this.opts.onBombs({ ...this.bombs }); }
    this.opts.onTotals({ stages: 1, bosses: 1, gems });
    this.opts.onEvent({ type: "stageClear", n: this.plan.n, label: this.plan.label, coins: coins + this.stageCoins, gems });
    sfx("stage_clear");
    for (let k = 0; k < 6; k++) this.sparks.burst(this.pos.x + (Math.random() - 0.5) * 6, this.pos.y + 3 + Math.random() * 2, this.pos.z + (Math.random() - 0.5) * 6, 26, 7, 1.4, 0.35, tmpC.setHSL(Math.random(), 0.9, 0.6), { grav: 6, drag: 1 });
    this.opts.onCheckpoint(this.plan.n + 1, 0);
  }
  private nextStage() {
    const n = this.plan.n + 1, prevWorld = this.plan.world.id;
    this.opts.hearts = this.hearts;
    this.build(n, 0, false);
    if (this.plan.world.id !== prevWorld) { this.opts.onEvent({ type: "world", name: this.plan.world.name, blurb: this.plan.world.blurb }); sfx("world", { delay: 0.3 }); }
    this.mode = "attract"; this.heroRig.root.visible = true;
    this.announceStage(false);
    this.startIntro();
  }

  // ------------------------------------------------------------ the player
  private camDir(out: THREE.Vector3) { this.e1.set(this.pitch, this.yaw, 0); out.set(0, 0, -1).applyEuler(this.e1); this.camPos.set(this.pos.x, this.pos.y + (this.slideT > 0 ? H_SLIDE * 0.85 : EYE), this.pos.z); return out; }
  private assistSlow = 1;
  private updatePlay(dt: number, wdt: number) {
    const hd = this.heroStats();
    if (this.mode === "dead") { this.deadT -= dt; return; }
    // powers tick
    for (let i = this.powers.length - 1; i >= 0; i--) { this.powers[i].t -= dt; if (this.powers[i].t <= 0) this.powers.splice(i, 1); }
    if (this.bot) this.botThink(dt);
    // movement intent in world space
    const fwdX = -Math.sin(this.yaw), fwdZ = -Math.cos(this.yaw), rX = Math.cos(this.yaw), rZ = -Math.sin(this.yaw);
    let mx = this.moveX, my = this.moveY; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const autoSprint = this.touch && my > 0.85;
    const sprinting = (this.sprint || autoSprint) && my > 0.2 && !this.aim;
    const speed = (sprinting ? 10.2 : 7.2) * hd.speed * (1 + this.up.speed * 0.03) * (this.hasPower("haste") ? 1.35 : 1) * (this.aim ? 0.6 : 1);
    const wx = (fwdX * my + rX * mx) * speed, wz = (fwdZ * my + rZ * mx) * speed;
    if (this.slideT > 0) { this.slideT -= dt; this.vel.x = damp(this.vel.x, 0, 1.4, dt); this.vel.z = damp(this.vel.z, 0, 1.4, dt); if (this.slideT <= 0 || Math.hypot(this.vel.x, this.vel.z) < 4) this.slideT = 0; }
    else {
      // in the air a pad or ring launch keeps its speed: you steer it, you don't brake it
      const acc = this.grounded ? 14 : Math.hypot(this.vel.x, this.vel.z) > speed + 0.5 && Math.abs(my) + Math.abs(mx) > 0.1 ? 0.7 : 3.2;
      this.vel.x = damp(this.vel.x, wx, acc, dt); this.vel.z = damp(this.vel.z, wz, acc, dt);
    }
    // conveyors push you back
    if (this.grounded) for (const c of this.gadgets.conveyors) if (this.pos.x > c.x0 && this.pos.x < c.x1 && this.pos.z > c.z0 && this.pos.z < c.z1 && Math.abs(this.pos.y - c.y1) < 0.3) this.pos.z += (c as Box & { dz: number }).dz * dt;
    // gravity / jetpack
    const grav = this.plan.twist === "lowgrav" ? 15 : 26;
    if (this.hasPower("jetpack") && (this.moveY > 0.3 || this.fire === false && this.vel.y < 0)) { this.vel.y = damp(this.vel.y, this.moveY > 0.3 ? 4.5 : -1, 4, dt); if (Math.random() < 0.5) this.puffs.spawn(this.pos.x, this.pos.y + 0.6, this.pos.z, 0, -4, 0, 0.5, 0.5, COL.fire, { drag: 2 }); }
    else this.vel.y -= grav * dt;
    this.vel.y = Math.max(-42, this.vel.y);
    // carried by a moving platform
    if (this.grounded && this.onMover >= 0) { const m = this.movers[this.onMover]; if (m) { if (m.b.axis === 0) this.pos.x += m.b.dOff; else if (m.b.axis === 1) this.pos.y += Math.max(0, m.b.dOff); else this.pos.z += m.b.dOff; } }
    // move & collide axis by axis
    const wasGrounded = this.grounded, vyBefore = this.vel.y;
    this.ph = this.slideT > 0 ? H_SLIDE : H_STAND;
    this.grounded = false; this.onMover = -1;
    this.moveAxis(0, this.vel.x * dt); this.moveAxis(2, this.vel.z * dt); this.moveAxis(1, this.vel.y * dt);
    if (this.grounded) {
      this.airT = 0;
      if (!wasGrounded) { this.jumps = 0; if (vyBefore < -6) { this.land = Math.min(1, -vyBefore / 22); sfx("land", { gain: 0.6 + this.land }); this.puffs.burst(this.pos.x, this.pos.y + 0.1, this.pos.z, 6, 2, 0.4, 0.7, tmpC.set(this.plan.world.top[0]), { drag: 3 }); } }
      if (this.onMover < 0 && !this.onCrumble()) { this.safeT += dt; if (this.safeT > 0.06) { this.lastSafe.copy(this.pos); this.checkRelay(); } }
    } else { this.airT += dt; this.safeT = 0; }
    // footsteps
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && hs > 2 && this.slideT <= 0) { this.bob += dt * hs * 1.25; this.stepT -= dt * hs; if (this.stepT <= 0) { this.stepT = 2.6; sfx("step", { rate: 0.9 + Math.random() * 0.2 }); } }
    // fell off
    if (this.pos.y < this.lastSafe.y - 22) this.fell();
    // gadgets on the player
    this.touchGadgets(dt);
    // shooting
    this.updateGun(dt);
    // rooms: entering the next one
    const nr = this.course.rooms[this.roomI + 1];
    if (nr && this.pos.z < nr.z0 - 2 && (this.roomDone || !this.gates.find((g) => g.room === this.roomI && g.open < 1))) { if (this.course.rooms[this.roomI].plan.kind === "run" || this.course.rooms[this.roomI].plan.kind === "climb" || this.course.rooms[this.roomI].plan.kind === "gauntlet" || this.roomDone) this.enterRoom(this.roomI + 1, false); }
    if (this.roomStarted !== this.roomI) this.enterRoom(this.roomI, true);
    this.updateRoom(wdt);
    // combo / streak timers, regen
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.streakT > 0) { this.streakT -= dt; if (this.streakT <= 0) this.streak = 0; }
    this.hurtT -= dt; if (this.hurtT < -4 && this.hp < this.hpMax) { this.regenT += dt; if (this.regenT > 0.25) { this.regenT = 0; this.hp = Math.min(this.hpMax, this.hp + 3); } }
    this.collectPickups(dt);
  }
  private moveAxis(axis: 0 | 1 | 2, d: number) {
    if (d === 0 && axis !== 1) return;
    const p = this.pos;
    if (axis === 0) p.x += d; else if (axis === 1) p.y += d; else p.z += d;
    const x0 = p.x - HW, x1 = p.x + HW, y0 = p.y, y1 = p.y + this.ph, z0 = p.z - HW, z1 = p.z + HW;
    const test = (b: Box, moverI = -1) => {
      if (x1 <= b.x0 || x0 >= b.x1 || y1 <= b.y0 || y0 >= b.y1 || z1 <= b.z0 || z0 >= b.z1) return;
      if (axis === 1) {
        if (d <= 0) { p.y = b.y1; this.vel.y = Math.max(0, this.vel.y); this.grounded = true; if (moverI >= 0) this.onMover = moverI; }
        else { p.y = b.y0 - this.ph - 0.001; this.vel.y = Math.min(0, this.vel.y); }
      } else {
        // step up small ledges
        if (b.y1 - p.y <= 0.6 && b.y1 - p.y > 0 && (this.grounded || this.airT < 0.2)) { p.y = b.y1 + 0.001; return; }
        if (axis === 0) { p.x = d > 0 ? b.x0 - HW - 0.001 : b.x1 + HW + 0.001; this.vel.x = 0; }
        else { p.z = d > 0 ? b.z0 - HW - 0.001 : b.z1 + HW + 0.001; this.vel.z = 0; }
      }
    };
    const cand = this.query(x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5);
    for (let i = 0; i < cand.length; i++) test(this.solid[cand[i]]);
    for (let i = 0; i < this.movers.length; i++) test(this.movers[i].b, i);
    for (const c of this.crumbles) if (c.state < 2) { test(c.b); }
    for (const pu of this.pushers) test(pu.b);
    for (const g of this.gates) if (g.open < 1) test(g.b);
  }
  /** indices of static blocks whose grid cells touch a rectangle (deduplicated, reused array) */
  private query(x0: number, z0: number, x1: number, z1: number): number[] {
    const out = this.cand; out.length = 0; this.stampN++;
    if (this.stampN > 4e9) { this.stamp.fill(0); this.stampN = 1; }
    for (let x = Math.floor(x0 / 4); x <= Math.floor(x1 / 4); x++) for (let z = Math.floor(z0 / 4); z <= Math.floor(z1 / 4); z++) {
      const a = this.grid.get((x + 4096) * 8192 + (z + 4096)); if (!a) continue;
      for (let i = 0; i < a.length; i++) { const j = a[i]; if (this.stamp[j] === this.stampN) continue; this.stamp[j] = this.stampN; out.push(j); }
    }
    return out;
  }
  /** the first block a ray hits (distance), up to maxT */
  rayBlocks(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): number {
    let best = maxT;
    const slab = (b: Box) => {
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-6) { if (ox < b.x0 || ox > b.x1) return; } else { let a = (b.x0 - ox) / dx, c = (b.x1 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return; }
      if (Math.abs(dy) < 1e-6) { if (oy < b.y0 || oy > b.y1) return; } else { let a = (b.y0 - oy) / dy, c = (b.y1 - oy) / dy; if (a > c) { const s = a; a = c; c = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return; }
      if (Math.abs(dz) < 1e-6) { if (oz < b.z0 || oz > b.z1) return; } else { let a = (b.z0 - oz) / dz, c = (b.z1 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return; }
      if (t0 < best) best = t0;
    };
    // walk the grid along the ray in 2 m steps (cells are 4 m, blocks are found through every cell they touch)
    const steps = Math.ceil(maxT / 2);
    this.stampN++;
    for (let s = 0; s <= steps; s++) {
      const t = s * 2; if (t > best + 4) break;
      const x = ox + dx * t, z = oz + dz * t;
      const a = this.grid.get((Math.floor(x / 4) + 4096) * 8192 + (Math.floor(z / 4) + 4096)); if (!a) continue;
      for (let i = 0; i < a.length; i++) { const j = a[i]; if (this.stamp[j] === this.stampN) continue; this.stamp[j] = this.stampN; slab(this.solid[j]); }
    }
    for (const m of this.movers) slab(m.b);
    for (const g of this.gates) if (g.open < 1) slab(g.b);
    return best;
  }
  private groundBelow(x: number, y: number, z: number): number {
    const t = this.rayBlocks(x, y + 0.5, z, 0, -1, 0, 60); return t < 60 ? y + 0.5 - t : -999;
  }
  private touchGadgets(dt: number) {
    const p = this.pos;
    for (const pad of this.gadgets.pads) {
      pad.t = Math.max(0, pad.t - dt);
      if (pad.t === 0 && Math.abs(p.x - pad.x) < 1.4 && Math.abs(p.z - pad.z) < 1.4 && p.y - pad.y < 0.6 && p.y - pad.y > -0.2) {
        this.vel.y = pad.vy; if (pad.dz) { this.vel.z = pad.dz * pad.fwd; this.vel.x *= 0.3; } this.grounded = false; this.jumps = 1; pad.t = 0.4;
        // on a tower climb a pad counts as a step reached
        const r = this.course.rooms[this.roomI];
        if (r?.plan.kind === "climb") r.waypoints.forEach((w, i) => { if (Math.hypot(w.x - pad.x, w.z - pad.z) < 1 && Math.abs(w.y - 1.5 - pad.y) < 0.6) this.climbK = i + 1; });
        sfx("pad"); this.rings.add(pad.x, pad.y + 0.4, pad.z, 0.6, 3, 0.4, tmpC.set(this.plan.world.glow), true); this.sparks.burst(pad.x, pad.y + 0.5, pad.z, 14, 6, 0.5, 0.3, tmpC.set(this.plan.world.glow), { grav: 4 });
      }
    }
    for (const r of this.gadgets.rings) {
      if (r.hit > 0) { r.hit -= dt; continue; }
      if (Math.hypot(p.x - r.x, p.y + 1 - r.y, p.z - r.z) < 2.2) { r.hit = 2; this.vel.z = Math.min(this.vel.z, -16); this.vel.y = Math.max(this.vel.y, 4); sfx("ring"); this.rings.add(r.x, r.y, r.z, 1.8, 4, 0.4, COL.gold, false); this.addCoins(5); }
    }
    for (const l of this.gadgets.lasers) {
      if (!l.live) continue;
      if (Math.abs(p.z - l.l.z) < 0.4 && p.x > l.l.x0 && p.x < l.l.x1 && p.y < l.l.y + l.l.h && p.y + this.ph > l.l.y) { this.damage(22, "a laser gate", 0, true); this.vel.z = 9; this.vel.y = 6; sfx("zap"); }
    }
    for (const s of this.gadgets.spinners) {
      const cx = Math.cos(s.ang), cz = -Math.sin(s.ang), dx = p.x - s.x, dz = p.z - s.z, along = clamp(dx * cx + dz * cz, -s.len, s.len), px = s.x + cx * along, pz = s.z + cz * along;
      if (Math.hypot(p.x - px, p.z - pz) < 0.75 && p.y < s.y + 0.8) { this.damage(18, "a spinning bar", 0, true); const kx = p.x - px, kz = p.z - pz, kl = Math.hypot(kx, kz) || 1; this.vel.x = (kx / kl) * 10; this.vel.z = (kz / kl) * 10; this.vel.y = 7; sfx("clank"); }
    }
    for (const c of this.crumbles) if (c.state === 0 && Math.abs(p.y - c.b.y1) < 0.08 && p.x > c.b.x0 - HW && p.x < c.b.x1 + HW && p.z > c.b.z0 - HW && p.z < c.b.z1 + HW) { c.state = 1; c.t = 0.55; sfx("crumble", { gain: 0.5 }); }
    for (const pu of this.pushers) if (p.x + HW > pu.b.x0 && p.x - HW < pu.b.x1 && p.z + HW > pu.b.z0 && p.z - HW < pu.b.z1 && p.y < pu.b.y1 && p.y + this.ph > pu.b.y0) { p.x = pu.d > 0 ? pu.b.x1 + HW + 0.01 : pu.b.x0 - HW - 0.01; this.vel.x = pu.d * 9; }
  }
  private onCrumble() {
    const p = this.pos;
    for (const c of this.crumbles) if (Math.abs(p.y - c.b.y1) < 0.12 && p.x > c.b.x0 - HW && p.x < c.b.x1 + HW && p.z > c.b.z0 - HW && p.z < c.b.z1 + HW) return true;
    return false;
  }
  /** long parkour sectors save a relay point every stretch: losing a heart puts you back there, not at the sector start */
  private checkRelay() {
    if (this.mode !== "play") return;
    const k = this.course.rooms[this.roomI]?.plan.kind;
    if (k !== "run" && k !== "gauntlet" && k !== "climb") return;
    const far = k === "climb" ? this.pos.y > this.relay.y + 12 : this.pos.z < this.relay.z - 70;
    if (!far) return;
    this.relay.copy(this.pos); this.relayOn = true;
    sfx("check", { gain: 0.5 }); this.rings.add(this.pos.x, this.pos.y + 0.05, this.pos.z, 0.3, 2.4, 0.5, COL.green, true);
    this.opts.onEvent({ type: "toast", text: "Relay point saved", tone: "good" });
  }
  private fell() {
    sfx("fall");
    if (this.god) { this.pos.copy(this.lastSafe); this.vel.set(0, 0, 0); return; }
    this.damage(12, "a long fall", 0, true);
    if (this.mode === "play") { this.pos.copy(this.lastSafe); this.pos.y += 0.2; this.vel.set(0, 0, 0); this.opts.onEvent({ type: "flash", color: "#000000" }); }
  }
  /** damage to the player; returns true if it landed */
  damage(n: number, why: string, ang: number, env = false): boolean {
    if (this.mode !== "play" || this.god) return false;
    if (this.hasPower("shield")) { sfx("shield", { gain: 0.4 }); return false; }
    const d = n * (env ? 1 : this.plan.dmgMul) * (1 - this.up.armor * 0.05);
    this.hp -= d; this.hurtT = 0; this.regenT = 0; this.shake = Math.min(1, this.shake + d / 40);
    sfx("hurt", { gap: 0.15 }); this.opts.onEvent({ type: "hurt", ang, dmg: d });
    if (this.hp <= 0) this.die(why);
    return true;
  }
  private die(why: string) {
    this.hp = 0; this.mode = "dead"; this.deadT = 2; this.hearts--;
    this.opts.onTotals({ deaths: 1 }); sfx("die");
    for (let k = 0; k < 24; k++) this.debris(this.pos.x, this.pos.y + 1, this.pos.z, tmpC.set(heroById(this.hero).shirt), 6, 0.25);
    this.outOfHearts = this.hearts <= 0;
    this.opts.onHearts(Math.max(this.hearts, 0) || this.heartCap);
    this.opts.onEvent({ type: "died", hearts: Math.max(0, this.hearts), why });
    this.heroRig.root.visible = false;
    this.cine = { kind: "death", t: 0, dur: 2.2, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), look2: new THREE.Vector3() };
  }
  private respawn() {
    const r = this.course.rooms[this.roomI];
    if (this.outOfHearts) {
      // out of hearts: the sector starts over with full hearts
      this.outOfHearts = false; this.hearts = this.heartCap; this.opts.onEvent({ type: "outOfHearts" });
      this.relayOn = false;
      for (const f of this.foes) if (f.on && f.room === this.roomI) this.releaseFoe(f);
      this.foes = this.foes.filter((f) => f.on);
      for (const s of this.shots) s.on = false;
      if (r.plan.kind === "boss" && this.boss) { this.boss.hp = this.boss.max; this.boss.rage = false; this.boss.move = null; this.boss.cd = 3; }
      this.roomStarted = -1; this.roomDone = false;
    }
    if (this.relayOn) this.placePlayer(this.relay.x, this.relay.y + 0.1, this.relay.z, 0);
    else this.placePlayer(r.start.x, r.start.y, r.start.z, 0);
    this.hp = this.hpMax; this.mode = "play"; this.reloadT = 0; this.slideT = 0;
    for (const s of this.slots) s.ammo = this.magOf(s.gun);
    this.opts.onHearts(this.hearts); this.opts.onEvent({ type: "respawn" }); sfx("respawn");
    this.rings.add(this.pos.x, this.pos.y + 0.1, this.pos.z, 0.4, 3, 0.6, COL.cyan, true);
    if (this.roomStarted !== this.roomI) this.enterRoom(this.roomI, true);
  }

  // ------------------------------------------------------------ guns
  private updateGun(dt: number) {
    const s = this.slots[this.slot], g = s.gun, hd = this.heroStats();
    this.fireCd -= dt; this.swapT = Math.max(0, this.swapT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.reloadT = 0; s.ammo = this.magOf(g); } }
    // auto-fire on touch when the sights are on a bot
    let want = this.fire;
    const assist = this.touch && this.settings.assist;
    const target = assist || (this.touch && this.settings.autoFire) || this.bot ? this.aimTarget(g.range, assist ? 0.16 : 0.05) : null;
    this.assistSlow = target ? 0.6 : 1;
    if (target && assist && (this.fire || this.settings.autoFire)) { this.yaw = damp(this.yaw, this.yaw + target.dyaw, 6, dt); this.pitch = damp(this.pitch, this.pitch + target.dpitch, 6, dt); }
    if (this.touch && this.settings.autoFire && target && target.tight) want = true;
    if (g.id === "brick") this.spin = damp(this.spin, want ? 1 : 0, want ? 3 : 2, dt);
    this.beam.visible = false;
    if (!want || this.swapT > 0 || this.reloadT > 0) { if (!want) this.burstHeld = false; return; }
    if (!g.auto && this.burstHeld && !this.touch && !this.bot) return;
    if (g.id === "brick" && this.spin < 0.6) return;
    if (this.fireCd > 0) return;
    if (s.ammo <= 0) { this.reload(); if (this.reloadT === 0) sfx("empty", { gap: 0.3 }); return; }
    const rateK = (this.hero === "ozzy" ? 1.18 : 1) * (this.hasPower("ammo") ? 1.3 : 1);
    this.fireCd = 60 / g.rpm / rateK; this.burstHeld = true;
    if (!this.hasPower("ammo")) s.ammo--;
    if (s.ammo <= 0 && !this.hasPower("ammo")) this.reload();
    this.opts.onTotals({ shots: 1 });
    const dmgK = hd.dmg * (1 + this.up.damage * 0.08) * (this.hasPower("overdrive") ? 2 : 1);
    this.camDir(this.dir);
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const mx = this.camPos.x + this.right.x * 0.22 + this.dir.x * 0.7, my = this.camPos.y - 0.18 + this.dir.y * 0.7, mz = this.camPos.z + this.right.z * 0.22 + this.dir.z * 0.7;
    this.kick = Math.min(1.5, this.kick + g.recoil * 0.25); this.pitch = clamp(this.pitch + g.recoil * 0.006 * (this.aim ? 0.5 : 1), -1.45, 1.45);
    this.muzzle.visible = true; this.muzzle.scale.setScalar(0.25 + Math.random() * 0.2); (this.muzzle.material as THREE.SpriteMaterial).color.set(g.color);
    const tint = tmpC.set(g.color);
    sfx(g.sound as VaultSfx, { gap: g.rpm > 700 ? 0.05 : 0.02, rate: 0.95 + Math.random() * 0.1 });
    switch (g.kind) {
      case "hitscan": {
        const spread = g.spread * (this.aim ? 0.35 : 1) * (this.grounded ? 1 : 1.6) * (Math.hypot(this.vel.x, this.vel.z) > 6 ? 1.3 : 1);
        for (let k = 0; k < g.pellets; k++) {
          this.v1.copy(this.dir); this.v1.x += (Math.random() - 0.5) * spread * 2; this.v1.y += (Math.random() - 0.5) * spread * 2; this.v1.z += (Math.random() - 0.5) * spread * 2; this.v1.normalize();
          const end = this.hitscan(this.camPos.x, this.camPos.y, this.camPos.z, this.v1.x, this.v1.y, this.v1.z, g.range, g.dmg * dmgK, g.pierce, k === 0);
          this.streaks.line(mx, my, mz, this.camPos.x + this.v1.x * end, this.camPos.y + this.v1.y * end, this.camPos.z + this.v1.z * end, tint, g.id === "nova" || g.id === "rail" ? 0.25 : 0.06);
          if (g.id === "rail" || g.id === "nova") this.sparks.burst(this.camPos.x + this.v1.x * end, this.camPos.y + this.v1.y * end, this.camPos.z + this.v1.z * end, 10, 4, 0.4, 0.3, tint);
        }
        break;
      }
      case "beam": {
        const tickDmg = g.dmg * (60 / g.rpm) * dmgK;
        const end = this.hitscan(this.camPos.x, this.camPos.y, this.camPos.z, this.dir.x, this.dir.y, this.dir.z, g.range, tickDmg, 0, true);
        this.beam.visible = true; this.v2.set(this.camPos.x + this.dir.x * end, this.camPos.y + this.dir.y * end, this.camPos.z + this.dir.z * end); this.v1.set(mx, my, mz);
        this.beam.position.lerpVectors(this.v1, this.v2, 0.5); this.beam.scale.set(1, this.v1.distanceTo(this.v2), 1); this.beam.quaternion.setFromUnitVectors(this.v3.set(0, 1, 0), this.v2.sub(this.v1).normalize());
        (this.beam.material as THREE.MeshBasicMaterial).color.set(g.color);
        break;
      }
      case "flame": {
        for (let k = 0; k < 3; k++) this.sparks.spawn(mx, my, mz, this.dir.x * 16 + (Math.random() - 0.5) * 4, this.dir.y * 16 + (Math.random() - 0.5) * 4 + 1, this.dir.z * 16 + (Math.random() - 0.5) * 4, 0.6, 0.9, k ? COL.fire : COL.gold, { drag: 2.5, grow: 2, up: 1 });
        for (const f of this.foes) { if (!f.on) continue; const dx = f.x - this.camPos.x, dy = f.y + 1 - this.camPos.y, dz = f.z - this.camPos.z, d = Math.hypot(dx, dy, dz); if (d < g.range && (dx * this.dir.x + dy * this.dir.y + dz * this.dir.z) / d > 0.9) this.hurtFoe(f, g.dmg * dmgK, false, true); }
        if (this.boss && !this.boss.dead) { const b = this.boss, d = Math.hypot(b.x - this.camPos.x, b.z - this.camPos.z); if (d < g.range + 3) this.hurtBoss(g.dmg * dmgK * 0.7, false); }
        break;
      }
      case "arc": {
        const t = this.aimTarget(g.range, 0.2); let x0 = mx, y0 = my, z0 = mz;
        if (t?.foe) {
          let f: Foe | null = t.foe, dmg = g.dmg * dmgK; const hit = new Set<Foe>();
          for (let k = 0; k < 4 && f; k++) { hit.add(f); const fy = f.y + f.rig.height * f.rig.root.scale.x * 0.5; this.streaks.bolt(x0, y0, z0, f.x, fy, f.z, COL.bolt, 0.18); this.hurtFoe(f, dmg, false, true); x0 = f.x; y0 = fy; z0 = f.z; dmg *= 0.75; let nb: Foe | null = null, nd = 9; for (const o of this.foes) { if (!o.on || hit.has(o)) continue; const dd = Math.hypot(o.x - x0, o.z - z0); if (dd < nd) { nd = dd; nb = o; } } f = nb; }
        } else if (t?.boss && this.boss) { this.streaks.bolt(x0, y0, z0, this.boss.x, this.boss.y + this.boss.rig.height * 0.5, this.boss.z, COL.bolt, 0.18); this.hurtBoss(g.dmg * dmgK, false); }
        else { const end = this.rayBlocks(this.camPos.x, this.camPos.y, this.camPos.z, this.dir.x, this.dir.y, this.dir.z, 20); this.streaks.bolt(x0, y0, z0, this.camPos.x + this.dir.x * end, this.camPos.y + this.dir.y * end, this.camPos.z + this.dir.z * end, COL.bolt, 0.12); }
        break;
      }
      case "rocket": case "gloop": {
        const p = this.projs.find((x) => !x.on); if (!p) break;
        const sp = g.kind === "rocket" ? 46 : 34;
        Object.assign(p, { on: true, kind: g.kind, x: mx, y: my, z: mz, vx: this.dir.x * sp, vy: this.dir.y * sp + (g.kind === "gloop" ? 2 : 0), vz: this.dir.z * sp, t: 0, fuse: 4, dmg: g.dmg * dmgK, splash: g.splash, stuck: null, hp: 1, boss: false });
        (p.mesh.material as THREE.MeshBasicMaterial).color.set(g.color); p.mesh.scale.setScalar(g.kind === "rocket" ? 1.1 : 0.9); p.mesh.visible = true;
        break;
      }
    }
  }
  /** a hitscan shot: bots, the boss and blocks; returns where it stopped */
  private hitscan(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, range: number, dmg: number, pierce: number, fx: boolean): number {
    const wall = this.rayBlocks(ox, oy, oz, dx, dy, dz, range);
    let end = wall, left = pierce + 1;
    // collect bot hits along the ray, nearest first (few bots: a simple selection)
    const used = this.cand2; used.length = 0;
    while (left > 0) {
      let best = end, bf: Foe | null = null, head = false, shieldHit = false;
      for (const f of this.foes) {
        if (!f.on || f.spawnT > 0 || used.includes(f)) continue;
        const s = f.rig.root.scale.x, hy = f.y + f.rig.headY * s, by = f.y + f.rig.height * 0.42 * s;
        const th = this.raySphere(ox, oy, oz, dx, dy, dz, f.x, hy, f.z, (f.id === "drone" ? 0.55 : 0.36) * s);
        const tb = f.id === "drone" ? Infinity : this.raySphere(ox, oy, oz, dx, dy, dz, f.x, by, f.z, (f.id === "spider" ? 0.6 : f.id === "turret" ? 0.7 : 0.5) * s);
        const t = Math.min(th, tb);
        if (t < best) {
          // the bulwark's shield blocks shots from the front
          let sh = false;
          if (f.rig.shield && f.state !== 3) { const fx2 = -Math.sin(f.yaw), fz2 = -Math.cos(f.yaw); if (dx * fx2 + dz * fz2 < -0.3) sh = true; }
          best = t; bf = f; head = th <= tb && f.id !== "drone"; shieldHit = sh;
        }
      }
      // the boss
      let bossT = Infinity, weak = false;
      if (this.boss && !this.boss.dead) for (const hsph of this.boss.rig.hits) { hsph.o.getWorldPosition(this.v3); const t = this.raySphere(ox, oy, oz, dx, dy, dz, this.v3.x, this.v3.y, this.v3.z, hsph.r * this.boss.rig.root.scale.x); if (t < bossT) { bossT = t; weak = hsph.weak; } }
      if (bossT < best) { this.hurtBoss(dmg * (weak ? 2 : 1), weak); end = bossT; if (fx) this.sparks.burst(ox + dx * bossT, oy + dy * bossT, oz + dz * bossT, weak ? 10 : 5, 4, 0.35, 0.3, weak ? COL.gold : COL.white); break; }
      if (!bf) break;
      used.push(bf);
      if (shieldHit) { this.hurtFoe(bf, dmg * 0.12, false, false); sfx("clank", { gap: 0.08 }); end = best; if (fx) this.sparks.burst(ox + dx * best, oy + dy * best, oz + dz * best, 6, 4, 0.3, 0.25, COL.gold); break; }
      const crit = head && this.hero === "sable";
      this.hurtFoe(bf, dmg * (head ? (crit ? 2.5 : 2) : 1), head, false);
      if (fx) this.sparks.burst(ox + dx * best, oy + dy * best, oz + dz * best, head ? 8 : 4, 4, 0.3, 0.25, head ? COL.gold : tmpC.set(FOES[bf.id].color));
      end = best; left--;
      if (left <= 0) break;
    }
    if (end === wall && wall < range && fx) { const hx = ox + dx * wall, hy = oy + dy * wall, hz = oz + dz * wall; this.sparks.burst(hx, hy, hz, 4, 3, 0.25, 0.2, COL.white); this.puffs.spawn(hx, hy, hz, 0, 0.5, 0, 0.5, 0.5, COL.smoke, { grow: 1.5 }); }
    return end;
  }
  private cand2: Foe[] = [];
  private raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number) {
    const lx = cx - ox, ly = cy - oy, lz = cz - oz, tc = lx * dx + ly * dy + lz * dz; if (tc < 0) return Infinity;
    const d2 = lx * lx + ly * ly + lz * lz - tc * tc; if (d2 > r * r) return Infinity;
    return tc - Math.sqrt(r * r - d2);
  }
  /** the bot (or boss) nearest the crosshair inside a cone, for aim assist, auto-fire, the volt arc and the bot player */
  private aimTarget(range: number, cone: number): { foe: Foe | null; boss: boolean; dyaw: number; dpitch: number; tight: boolean } | null {
    this.camDir(this.dir);
    let best = cone, out: { foe: Foe | null; boss: boolean; dyaw: number; dpitch: number; tight: boolean } | null = null;
    const consider = (x: number, y: number, z: number, foe: Foe | null, boss: boolean) => {
      const dx = x - this.camPos.x, dy = y - this.camPos.y, dz = z - this.camPos.z, d = Math.hypot(dx, dy, dz); if (d > range || d < 0.5) return;
      const ty = Math.atan2(-dx, -dz), tp = Math.atan2(dy, Math.hypot(dx, dz));
      let dyaw = ty - this.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const dpitch = tp - this.pitch, a = Math.hypot(dyaw, dpitch);
      if (a > best) return;
      if (this.rayBlocks(this.camPos.x, this.camPos.y, this.camPos.z, dx / d, dy / d, dz / d, d) < d - 0.6) return;
      best = a; out = { foe, boss, dyaw, dpitch, tight: a < Math.max(0.03, 0.6 / d) };
    };
    for (const f of this.foes) if (f.on && f.spawnT <= 0) { const s = f.rig.root.scale.x; consider(f.x, f.y + f.rig.height * (f.id === "drone" ? 0 : 0.55) * s, f.z, f, false); }
    if (this.boss && !this.boss.dead) { this.boss.rig.weak.getWorldPosition(this.v3); consider(this.v3.x, this.v3.y, this.v3.z, null, true); }
    return out;
  }

  // ------------------------------------------------------------ bots
  private spawnFoe(id: FoeId, x: number, y: number, z: number, area: Box, elite: boolean, wave: number, room: number, fx: boolean): Foe {
    const key = `${id}|${elite ? 1 : 0}`;
    let rig = this.rigPool.get(key)?.pop();
    if (!rig) rig = new BotRig(id, this.plan.world.foeTint, elite, { lit: this.litMat, glow: this.glowMat });
    rig.root.visible = true; this.scene.add(rig.root);
    const def = FOES[id], hp = def.hp * this.plan.hpMul * (elite ? 2.2 : 1);
    // never inside a crate, a wall or a ledge: step out to the nearest clear spot
    if (!def.fly && this.blockedAt(x, y + 0.6, z)) {
      search: for (let ring = 1; ring <= 6; ring++) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, nx = x + Math.cos(a) * ring * 1.2, nz = z + Math.sin(a) * ring * 1.2;
        if (nx > area.x0 + 0.4 && nx < area.x1 - 0.4 && nz > area.z0 + 0.4 && nz < area.z1 - 0.4 && !this.blockedAt(nx, y + 0.6, nz)) { x = nx; z = nz; break search; }
      }
    }
    const f: Foe = { on: true, id, rig, x, y, z, vx: 0, vz: 0, vy: 0, yaw: 0, hp, max: hp, area, air: def.fly, t: Math.random() * 5, cd: 1 + Math.random() * def.rate, state: 0, st: 0, phase: Math.random() * 6, flash: 0, freeze: 0, slow: 0, elite, wave, room, tx: x, tz: z, spawnT: fx ? 0.7 : 0, pull: 0, boss: false };
    if (def.fly) f.y = y;
    this.foes.push(f);
    if (fx) { this.rings.add(x, y + 0.1, z, 0.3, 2.4, 0.6, tmpC.set(this.plan.world.glow), true); this.sparks.burst(x, y + 1, z, 12, 4, 0.6, 0.35, tmpC.set(this.plan.world.glow), { grav: -2 }); sfx("spawn", { gap: 0.25, pan: this.panOf(x, z) }); }
    return f;
  }
  private releaseFoe(f: Foe) {
    f.on = false; f.rig.root.visible = false; this.scene.remove(f.rig.root); f.rig.flash(0);
    const key = `${f.id}|${f.elite ? 1 : 0}`; let a = this.rigPool.get(key); if (!a) this.rigPool.set(key, (a = [])); a.push(f.rig);
  }
  private hurtFoe(f: Foe, dmg: number, head: boolean, quiet: boolean) {
    if (!f.on) return;
    f.hp -= dmg; f.flash = 1; f.state = f.state === 0 ? 1 : f.state;
    const kill = f.hp <= 0;
    if (!quiet || kill) { sfx(kill ? "kill" : head ? "head" : "hit", { gap: 0.04 }); this.opts.onEvent({ type: "hit", head, kill, crit: head && this.hero === "sable" }); }
    if (kill) this.killFoe(f, head, false);
  }
  private killFoe(f: Foe, head: boolean, silent: boolean) {
    if (!f.on) return;
    const def = FOES[f.id], s = f.rig.root.scale.x;
    for (let k = 0; k < (this.lite ? 10 : 18); k++) this.debris(f.x, f.y + f.rig.height * 0.5 * s, f.z, tmpC.set(k % 3 ? def.color : def.color2), 6, 0.18 + Math.random() * 0.18);
    this.sparks.burst(f.x, f.y + 1, f.z, 14, 6, 0.5, 0.35, tmpC.set(def.eye));
    this.puffs.burst(f.x, f.y + 1, f.z, 6, 2, 0.8, 1.4, COL.smoke, { grow: 1.5, up: 1 });
    sfx("pop", { pan: this.panOf(f.x, f.z), gap: 0.05 });
    this.releaseFoe(f);
    if (silent) return;
    this.kills++; this.combo++; this.comboT = 3; this.streak++; this.streakT = 4;
    this.opts.onTotals({ kills: 1, heads: head ? 1 : 0 });
    const coins = Math.round(def.coins * (f.elite ? 2.5 : 1) * (heroById(this.hero).id === "mochi" ? 1.1 : 1));
    this.dropCoins(f.x, f.y, f.z, coins);
    if (Math.random() < 0.05 + (f.elite ? 0.25 : 0)) this.dropPick(Math.random() < 0.5 ? "ammo" : "medkit", f.x, f.y, f.z);
    if (Math.random() < 0.02 + (f.elite ? 0.08 : 0)) this.dropPick("power", f.x, f.y, f.z, POWERS[Math.floor(Math.random() * POWERS.length)].id);
    const names = ["", "", "DOUBLE KILL", "TRIPLE KILL", "QUAD KILL", "RAMPAGE", "UNSTOPPABLE", "GODLIKE"];
    if (this.streak >= 2) { this.opts.onEvent({ type: "streak", n: this.streak, text: names[Math.min(this.streak, 7)] || `${this.streak} KILLS` }); if (this.streak >= 3) sfx("combo", { gap: 0.3 }); }
    // the last bot of an arena wave or a hold: a slow-motion beat
    const r = this.course.rooms[this.roomI];
    if ((r.plan.kind === "arena" || r.plan.kind === "defend") && this.wave >= r.plan.waves && this.waveQueue.length === 0 && !this.foes.some((o) => o.on && o.room === this.roomI)) { this.slowT = 0.7; sfx("slowmo", { gain: 0.5 }); }
  }
  private debris(x: number, y: number, z: number, c: THREE.Color, sp: number, s: number) {
    const p = this.pieces.find((q) => !q.on); if (!p) return;
    const i = this.pieces.indexOf(p);
    Object.assign(p, { on: true, x, y, z, vx: (Math.random() - 0.5) * sp, vy: Math.random() * sp * 0.9 + 2, vz: (Math.random() - 0.5) * sp, rx: Math.random() * 6, ry: Math.random() * 6, rz: 0, s, t: 0, life: 1.6 + Math.random() * 0.8, floor: this.groundBelow(x, y, z) });
    this.pieceMesh.setColorAt(i, c); if (this.pieceMesh.instanceColor) this.pieceMesh.instanceColor.needsUpdate = true;
  }
  private dropCoins(x: number, y: number, z: number, n: number) {
    const list = this.pickIdx.get("coin")!; let made = 0;
    for (let i = 0; i < list.length && made < Math.min(6, n); i++) if (list[i].taken && list[i].room === -1) { const a = Math.random() * 6; Object.assign(list[i], { x: x + Math.cos(a) * 0.8, y: y + 0.9, z: z + Math.sin(a) * 0.8, taken: false, room: -2 }); made++; }
    const rest = n - made; if (rest > 0) this.addCoins(rest, true);
  }
  private dropPick(kind: Pickup["kind"], x: number, y: number, z: number, power?: PowerId) {
    const list = this.pickIdx.get(kind); if (!list) return;
    const p = list.find((q) => q.taken && q.room === -1); if (!p) return;
    Object.assign(p, { x, y: y + 1, z, taken: false, room: -2, power });
  }
  private panOf(x: number, z: number) { const dx = x - this.pos.x, dz = z - this.pos.z, rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), d = Math.hypot(dx, dz) || 1; return clamp((dx * rx + dz * rz) / d, -1, 1) * 0.8; }

  private updateFoes(dt: number) {
    const p = this.pos, ghost = this.hasPower("ghost"), r = this.course.rooms[this.roomI];
    const core = r?.core && !this.roomDone ? r.core : null;
    for (const f of this.foes) {
      if (!f.on) continue;
      const def = FOES[f.id], s = f.rig.root.scale.x;
      f.t += dt; f.flash = Math.max(0, f.flash - dt * 6); f.rig.flash(f.flash * 0.9);
      if (f.spawnT > 0) { f.spawnT -= dt; const k = 1 - f.spawnT / 0.7; f.rig.root.position.set(f.x, f.y - (1 - k) * 1.5, f.z); f.rig.root.scale.setScalar((f.elite ? 1.12 : 1) * def.size * Math.max(0.05, k)); continue; }
      f.rig.root.scale.setScalar((f.elite ? 1.12 : 1) * def.size);
      // far away sectors sleep
      const dxp = p.x - f.x, dzp = p.z - f.z, dist = Math.hypot(dxp, dzp), dy = p.y + 1 - (f.y + f.rig.height * 0.6 * s);
      if (dist > 90 && f.room !== this.roomI) { f.rig.root.position.set(f.x, f.y, f.z); continue; }
      if (f.freeze > 0) { f.freeze -= dt; f.rig.flash(0.3); f.rig.root.position.set(f.x, f.y, f.z); continue; }
      const slowK = f.slow > 0 ? 0.45 : 1; if (f.slow > 0) f.slow -= dt;
      const fast = this.plan.twist === "fast" ? 1.3 : 1;
      if (f.pull > 0) { f.pull -= dt; }
      // aggro: the player in range, or the core in a hold
      const aggro = !ghost && dist < def.range + 25 && (f.room === this.roomI || dist < 45);
      let tx = f.x, tz = f.z, faceX = dxp, faceZ = dzp;
      const coreTarget = core && f.room === this.roomI && Math.hypot(core.x - f.x, core.z - f.z) < Math.hypot(dxp, dzp) * 1.4;
      if (coreTarget && core) { faceX = core.x - f.x; faceZ = core.z - f.z; }
      const tdist = coreTarget && core ? Math.hypot(core.x - f.x, core.z - f.z) : dist;
      const sp = def.speed * slowK * fast;
      switch (f.id) {
        case "rusher": case "spider": case "brute":
          if (aggro || coreTarget) { tx = f.x + (faceX / (tdist || 1)) * 4; tz = f.z + (faceZ / (tdist || 1)) * 4; }
          break;
        case "turret": break;
        case "drone": {
          const a = f.t * 0.6 + f.phase; tx = (coreTarget && core ? core.x : p.x) + Math.cos(a) * 10; tz = (coreTarget && core ? core.z : p.z) + Math.sin(a) * 10;
          const ty = clamp(p.y + 5 + Math.sin(f.t * 1.3) * 2, f.area.y0 + 1, f.area.y1 + 6); f.y = damp(f.y, ty, 1.2, dt);
          break;
        }
        default: {
          // keep a fighting distance and strafe
          const want = f.id === "sniper" ? 30 : f.id === "bomber" ? 16 : f.id === "medic" ? 12 : 12;
          if (aggro || coreTarget) { const k = tdist > want + 3 ? 1 : tdist < want - 4 ? -1 : 0; const side = Math.sin(f.t * 0.7 + f.phase) > 0 ? 1 : -1; tx = f.x + (faceX / (tdist || 1)) * 3 * k + (-faceZ / (tdist || 1)) * side * 2; tz = f.z + (faceZ / (tdist || 1)) * 3 * k + (faceX / (tdist || 1)) * side * 2; }
          else if (f.t % 6 < 3) { tx = f.x + Math.sin(f.phase + f.t * 0.3) * 3; tz = f.z + Math.cos(f.phase + f.t * 0.3) * 3; }
          break;
        }
      }
      // void cube pulls bots in
      if (f.pull > 0) { tx = f.tx; tz = f.tz; }
      // walk
      const mdx = tx - f.x, mdz = tz - f.z, ml = Math.hypot(mdx, mdz);
      let moving = 0;
      if (ml > 0.3 && f.id !== "turret" && f.state !== 2) {
        const v = (f.pull > 0 ? 9 : sp) * dt; const nx = f.x + (mdx / ml) * Math.min(v, ml), nz = f.z + (mdz / ml) * Math.min(v, ml);
        const a = f.area, m = 0.5;
        const cx = f.air ? clamp(nx, a.x0 - 6, a.x1 + 6) : clamp(nx, a.x0 + m, a.x1 - m), cz = f.air ? clamp(nz, a.z0 - 6, a.z1 + 6) : clamp(nz, a.z0 + m, a.z1 - m);
        if (f.air || !this.blockedAt(cx, f.y + 0.6, f.z)) f.x = cx;
        if (f.air || !this.blockedAt(f.x, f.y + 0.6, cz)) f.z = cz;
        moving = Math.min(1, ml / 2);
      }
      if (!f.air) f.y = f.area.y1;
      f.yaw = Math.atan2(-faceX, -faceZ);
      f.phase += dt * (3 + sp * 1.2) * moving;
      // attack
      f.cd -= dt * fast;
      let atk = 0, aimK = aggro || coreTarget ? 1 : 0;
      if ((aggro || coreTarget) && f.cd <= 0) {
        const tgtX = coreTarget && core ? core.x : p.x, tgtY = coreTarget && core ? core.y + 3 : p.y + 1.1, tgtZ = coreTarget && core ? core.z : p.z;
        const mxw = f.x + Math.sin(f.yaw) * -0.6, myw = f.y + f.rig.height * 0.6 * s, mzw = f.z + Math.cos(f.yaw) * -0.6;
        const ddx = tgtX - mxw, ddy = tgtY - myw, ddz = tgtZ - mzw, dd = Math.hypot(ddx, ddy, ddz) || 1;
        const sees = coreTarget || this.rayBlocks(mxw, myw, mzw, ddx / dd, ddy / dd, ddz / dd, dd) >= dd - 0.8;
        switch (def.shot) {
          case "bolt": case "spray":
            if (dd < def.range && sees) { const n = def.shot === "spray" ? 3 : f.elite ? 2 : 1; const loose = this.course.rooms[f.room]?.plan.kind; const lk = (loose === "run" || loose === "climb" || loose === "gauntlet" ? 2.4 : 1) * (1.7 - Math.min(0.7, this.plan.n / 150)); for (let k = 0; k < n; k++) { const err = (0.04 + dd * 0.0015) * lk; this.enemyShot(mxw, myw, mzw, ddx / dd + (Math.random() - 0.5) * err, ddy / dd + (Math.random() - 0.5) * err, ddz / dd + (Math.random() - 0.5) * err, 24 + this.plan.n * 0.02, def.dmg, 0, k * 0.08, coreTarget ? 1 : 0); } f.cd = def.rate * (0.7 + Math.random() * 0.6); sfx("e_bolt", { pan: this.panOf(f.x, f.z), gap: 0.06, gain: Math.max(0.2, 1 - dist / 60) }); atk = 0.6; }
            else f.cd = 0.5;
            break;
          case "laser":
            if (f.state !== 2 && dd < def.range && sees) { f.state = 2; f.st = 1.3; f.cd = 99; sfx("e_charge", { pan: this.panOf(f.x, f.z), gap: 0.2 }); }
            else if (f.state !== 2) f.cd = 0.6;
            break;
          case "lob":
            if (dd < def.range && dd > 4) { this.enemyShot(mxw, myw + 0.4, mzw, ddx / dd * 0.6, 0.55, ddz / dd * 0.6, Math.min(22, dd * 0.75 + 6), def.dmg, 2, 0, 0); f.cd = def.rate; sfx("e_lob", { pan: this.panOf(f.x, f.z), gap: 0.1 }); atk = 1; }
            else f.cd = 0.6;
            break;
          case "melee":
            if (tdist < def.range * s + 0.6) {
              f.cd = def.rate; atk = 1;
              if (coreTarget) this.hurtCore(def.dmg * 2);
              else if (Math.abs(dy) < 2.2) { this.damage(def.dmg, `a ${def.name}`, Math.atan2(-dxp, -dzp)); this.vel.x += (dxp / (dist || 1)) * 6; this.vel.z += (dzp / (dist || 1)) * 6; }
              sfx(f.id === "brute" ? "stomp" : f.id === "spider" ? "hiss" : "e_slash", { pan: this.panOf(f.x, f.z), gap: 0.1 });
              if (f.id === "brute") { this.rings.add(f.x, f.y + 0.1, f.z, 0.5, 4, 0.4, COL.white, true); this.shake = Math.min(1, this.shake + 0.4); }
            } else f.cd = 0.2;
            break;
          default: f.cd = 1;
        }
        if (f.id === "medic") { for (const o of this.foes) if (o.on && o !== f && Math.hypot(o.x - f.x, o.z - f.z) < 9 && o.hp < o.max) { o.hp = Math.min(o.max, o.hp + o.max * 0.25); this.streaks.line(f.x, f.y + 1.2, f.z, o.x, o.y + 1, o.z, COL.green, 0.3); } sfx("patch", { gap: 0.5, pan: this.panOf(f.x, f.z) }); }
      }
      // the sniper's charge: a red sight line, then the shot
      if (f.state === 2 && f.id === "sniper") {
        f.st -= dt; aimK = 1;
        const mxw = f.x, myw = f.y + f.rig.height * 0.75 * s, mzw = f.z;
        this.streaks.line(mxw, myw, mzw, p.x, p.y + 1.2, p.z, COL.red, 0.03);
        if (f.st <= 0) {
          f.state = 1; f.cd = def.rate;
          const ddx = p.x - mxw, ddy = p.y + 1.1 - myw, ddz = p.z - mzw, dd = Math.hypot(ddx, ddy, ddz) || 1;
          const tw = this.rayBlocks(mxw, myw, mzw, ddx / dd, ddy / dd, ddz / dd, dd);
          this.streaks.line(mxw, myw, mzw, mxw + (ddx / dd) * tw, myw + (ddy / dd) * tw, mzw + (ddz / dd) * tw, COL.red, 0.2);
          sfx("e_laser", { pan: this.panOf(f.x, f.z) });
          if (tw >= dd - 0.8) this.damage(def.dmg, "a Longeye sniper", Math.atan2(-dxp, -dzp));
        }
      } else if (f.state === 2) f.state = 1;
      f.rig.pose(f.id, f.phase, moving, aimK, atk, f.t);
      f.rig.root.position.set(f.x, f.y, f.z); f.rig.root.rotation.y = f.yaw;
    }
    if (this.foes.length > 0 && this.foes.length % 16 === 0) this.foes = this.foes.filter((f) => f.on);
  }
  private blockedAt(x: number, y: number, z: number) {
    const a = this.grid.get((Math.floor(x / 4) + 4096) * 8192 + (Math.floor(z / 4) + 4096)); if (!a) return false;
    for (let i = 0; i < a.length; i++) { const b = this.solid[a[i]]; if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1) return true; }
    return false;
  }
  private enemyShot(x: number, y: number, z: number, dx: number, dy: number, dz: number, sp: number, dmg: number, kind: 0 | 1 | 2 | 3, delay: number, core: number) {
    const s = this.shots.find((q) => !q.on); if (!s) return;
    Object.assign(s, { on: true, x: x - dx * delay * sp, y: y - dy * delay * sp, z: z - dz * delay * sp, vx: dx * sp, vy: dy * sp, vz: dz * sp, t: 0, dmg, kind, r: kind === 1 ? 0.7 : kind === 3 ? 1.5 : 0.45 });
    const i = this.shots.indexOf(s); this.shotMesh.setColorAt(i, kind === 2 ? tmpC.set("#FF7A1A") : kind === 1 ? tmpC.set(this.boss ? BOSSES[this.boss.id as keyof typeof BOSSES].glow : "#FF3A4A") : core ? tmpC.set("#FFB02A") : tmpC.set(this.plan.world.foeTint === "#FFD23A" ? "#FF5A3A" : "#FF3A4A"));
    if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
  }
  private hurtCore(n: number) {
    if (this.roomDone) return;
    this.coreHp -= n; sfx("core_hit", { gap: 0.25 });
    if (this.gadgets.core) { this.sparks.burst(this.gadgets.core.gem.position.x, this.gadgets.core.gem.position.y, this.gadgets.core.gem.position.z, 6, 4, 0.4, 0.3, COL.red); }
    if (this.coreHp < this.coreMax * 0.3) sfx("alarm", { gap: 2.5 });
    if (this.coreHp <= 0) { this.coreHp = 0; this.opts.onEvent({ type: "toast", text: "The core fell! Holding again…", tone: "bad" }); this.outOfHearts = true; this.hearts = 0; this.die("the core falling"); }
  }

  // ------------------------------------------------------------ the boss
  private spawnBoss(r: Room) {
    if (this.boss) return;
    const id = this.plan.boss, rig = buildBoss(id, { lit: this.litMat, glow: this.glowMat }), def = BOSSES[id], b = r.boss!;
    rig.root.position.set(b.x, b.y, b.z); this.scene.add(rig.root);
    const fly = def.fly;
    this.boss = { rig, id, hp: this.plan.bossHp, max: this.plan.bossHp, x: b.x, y: b.y + (fly ? 6 : 0), z: b.z, yaw: 0, t: 0, cd: 3.5, move: null, mt: 0, rage: false, walk: 0, atk: 0, dead: false, vx: 0, vz: 0, ringR: 0, sweepA: 0, sweepOn: false, flash: 0, trail: [] };
    if (id === "wyrm") for (let k = 0; k < 400; k++) this.boss.trail.push(new THREE.Vector3(b.x, b.y + 6, b.z));
    this.opts.onEvent({ type: "boss", name: def.name, title: def.title });
    sfx("boss"); sfx("roar", { delay: 1.2 });
    if (!(this.bot && this.camHold)) { this.mode = "cine"; this.cine = { kind: "boss", t: 0, dur: 3.4, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(), look2: new THREE.Vector3() }; }
  }
  private hurtBoss(n: number, weak: boolean) {
    const b = this.boss; if (!b || b.dead) return;
    b.hp -= n; b.flash = 1; sfx(weak ? "crit" : "boss_hit", { gap: 0.07 });
    this.opts.onEvent({ type: "hit", head: weak, kill: false, crit: weak });
    if (!b.rage && b.hp < b.max * 0.5) { b.rage = true; sfx("enrage"); this.opts.onEvent({ type: "enrage", name: BOSSES[b.id as keyof typeof BOSSES].name }); this.shake = 1; this.summon(4); }
    if (b.hp <= 0) this.bossDie();
  }
  private bossDie() {
    const b = this.boss!; b.dead = true; b.hp = 0;
    sfx("boss_down"); this.slowT = 1.2;
    const def = BOSSES[b.id as keyof typeof BOSSES];
    for (let k = 0; k < 60; k++) this.debris(b.x + (Math.random() - 0.5) * 4, b.y + Math.random() * b.rig.height, b.z + (Math.random() - 0.5) * 4, tmpC.set(k % 3 ? def.color : def.color2), 12, 0.4 + Math.random() * 0.5);
    for (let k = 0; k < 5; k++) this.sparks.burst(b.x, b.y + b.rig.height * 0.5, b.z, 30, 12, 1, 0.6, k % 2 ? COL.gold : tmpC.set(def.glow), { grav: 3 });
    this.rings.add(b.x, b.y + 0.2, b.z, 1, 16, 1, COL.gold, true);
    const coins = 200 + this.plan.n * 4; this.addCoins(coins);
    this.opts.onEvent({ type: "bossDown", name: def.name, coins });
    for (const f of this.foes) if (f.on) this.killFoe(f, false, true);
    for (const s of this.shots) s.on = false;
    this.slamRing.visible = false; this.sweepBeam.visible = false; this.novaBall.visible = false;
    this.mode = "cine";
    this.cine = { kind: "bossDie", t: 0, dur: 3.2, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), look: new THREE.Vector3(b.x, b.y, b.z), look2: new THREE.Vector3() };
    window.setTimeout(() => { if (this.boss) { this.scene.remove(this.boss.rig.root); } }, 1600);
  }
  private summon(n: number) {
    const r = this.course.rooms[this.roomI];
    for (let k = 0; k < n; k++) { const id = r.plan.foes[Math.floor(Math.random() * r.plan.foes.length)]; const s = id === "drone" ? r.air[0] : r.spots[0]; if (!s) continue; const a = Math.random() * 6, d = 5 + Math.random() * 10; this.spawnFoe(id === "turret" ? "grunt" : id, s.x + Math.cos(a) * d, s.y, s.z + Math.sin(a) * d, s.area, false, 9, this.roomI, true); }
  }
  private updateBoss(dt: number) {
    const b = this.boss; if (!b) return;
    const def = BOSSES[b.id as keyof typeof BOSSES], r = this.course.rooms[this.roomI], room = r.boss ?? { x: b.x, y: b.y, z: b.z, r: 20 };
    b.t += dt; b.flash = Math.max(0, b.flash - dt * 5); b.rig.mat.emissive.setRGB(b.flash * 0.6, b.flash * 0.6, b.flash * 0.6);
    if (b.dead) { b.rig.root.position.y -= dt * 2; b.rig.root.rotation.z += dt * 0.3; return; }
    if (this.mode !== "play") { animateBoss(b.id as never, b.rig, b.t, 0, 0); b.rig.root.position.set(b.x, b.y, b.z); return; }
    const p = this.pos, dx = p.x - b.x, dz = p.z - b.z, dist = Math.hypot(dx, dz) || 1, rage = b.rage ? 1.35 : 1;
    // move: ground bosses stalk, fliers circle, the wyrm snakes
    if (b.id === "wyrm") {
      const a = b.t * 0.45 * rage; b.x = room.x + Math.sin(a) * room.r * 0.6; b.z = room.z + Math.sin(a * 2) * room.r * 0.35; b.y = room.y + 7 + Math.sin(a * 3) * 3;
      b.trail.unshift(b.trail.pop()!.set(b.x, b.y, b.z));
      b.rig.segs.forEach((sg, k) => { const tp = b.trail[Math.min(b.trail.length - 1, (k + 1) * 8)]; sg.position.copy(tp); sg.lookAt(b.trail[Math.min(b.trail.length - 1, (k + 1) * 8 + 2)]); });
    } else if (def.fly) {
      const a = b.t * 0.3 * rage; const tx = room.x + Math.cos(a) * room.r * 0.45, tz = room.z + Math.sin(a) * room.r * 0.45;
      b.x = damp(b.x, b.move === "charge" ? p.x : tx, b.move === "charge" ? 2.5 : 0.8, dt); b.z = damp(b.z, b.move === "charge" ? p.z : tz, b.move === "charge" ? 2.5 : 0.8, dt); b.y = damp(b.y, room.y + 7 + Math.sin(b.t) * 1.5, 1, dt);
    } else if (b.move !== "charge") {
      const want = 12; const k = dist > want ? 1 : -0.5; const sp = 2.6 * rage * (b.move ? 0.3 : 1);
      b.x += (dx / dist) * sp * k * dt; b.z += (dz / dist) * sp * k * dt;
      const rr = Math.hypot(b.x - room.x, b.z - room.z), lim = room.r * 0.55; if (rr > lim) { b.x = room.x + ((b.x - room.x) / rr) * lim; b.z = room.z + ((b.z - room.z) / rr) * lim; }
      b.walk = damp(b.walk, b.move ? 0.2 : 1, 4, dt);
    }
    b.yaw = Math.atan2(-dx, -dz); b.rig.root.rotation.y = damp(b.rig.root.rotation.y, b.yaw, 3, dt);
    // attack cycle
    b.cd -= dt * rage;
    if (!b.move && b.cd <= 0) { b.move = def.moves[Math.floor(Math.random() * def.moves.length)]; b.mt = 0; b.atk = 0; this.startMove(b.move); }
    if (b.move) this.runMove(dt, rage);
    animateBoss(b.id as never, b.rig, b.t, b.walk, b.atk);
    b.rig.root.position.set(b.x, b.y, b.z);
    // body contact hurts
    if (dist < 2.5 * def.size + 1 && Math.abs(p.y - b.y) < b.rig.height) { this.damage(b.move === "charge" ? 30 : 10, def.name, Math.atan2(-dx, -dz)); this.vel.x = (dx / dist) * 14; this.vel.z = (dz / dist) * 14; this.vel.y = 6; }
  }
  private startMove(m: BossMove) {
    const b = this.boss!;
    switch (m) {
      case "slam": sfx("roar", { gain: 0.5 }); break;
      case "nova": this.novaBall.visible = true; sfx("nova_charge"); break;
      case "sweep": sfx("sweep"); b.sweepA = b.yaw - 1.6; break;
      case "charge": sfx("charge"); break;
      case "summon": sfx("summon"); break;
      case "rain": sfx("warn"); break;
      default: break;
    }
  }
  private runMove(dt: number, rage: number) {
    const b = this.boss!, p = this.pos, def = BOSSES[b.id as keyof typeof BOSSES], r = this.course.rooms[this.roomI], floorY = r.center.y;
    b.mt += dt;
    const muzzle = (i: number) => { const m = b.rig.muzzles[i % Math.max(1, b.rig.muzzles.length)]; if (m) m.getWorldPosition(this.v3); else this.v3.set(b.x, b.y + b.rig.height * 0.6, b.z); return this.v3; };
    const end = (cd: number) => { b.move = null; b.atk = 0; b.cd = cd / rage; this.slamRing.visible = false; this.sweepBeam.visible = false; this.novaBall.visible = false; };
    switch (b.move) {
      case "ring": {
        b.atk = Math.min(1, b.mt * 2);
        if (b.mt > 0.6 && b.mt - dt <= 0.6 || (b.rage && b.mt > 1.3 && b.mt - dt <= 1.3)) { const n = b.rage ? 26 : 18, off = Math.random(); for (let k = 0; k < n; k++) { const a = ((k + off) / n) * Math.PI * 2; this.enemyShot(b.x, floorY + 1.2, b.z, Math.cos(a), 0, Math.sin(a), 13, 14, 1, 0, 0); } sfx("ringblast"); this.rings.add(b.x, floorY + 1, b.z, 1, 6, 0.5, tmpC.set(def.glow), true); }
        if (b.mt > 1.8) end(2.6);
        break;
      }
      case "spray": {
        b.atk = 0.8;
        if (Math.floor(b.mt / 0.12) !== Math.floor((b.mt - dt) / 0.12) && b.mt < 2.2) { const m = muzzle(Math.floor(b.mt / 0.12)); const dx = p.x - m.x, dy = p.y + 1 - m.y, dz = p.z - m.z, d = Math.hypot(dx, dy, dz) || 1; this.enemyShot(m.x, m.y, m.z, dx / d + (Math.random() - 0.5) * 0.08, dy / d, dz / d + (Math.random() - 0.5) * 0.08, 28, 9, 0, 0, 0); sfx("e_bolt", { gap: 0.05 }); }
        if (b.mt > 2.4) end(2.2);
        break;
      }
      case "slam": {
        b.atk = b.mt < 0.9 ? b.mt / 0.9 : Math.max(0, 1 - (b.mt - 0.9) * 3);
        if (b.mt > 0.9 && b.mt - dt <= 0.9) { sfx("slam"); this.shake = 1; b.ringR = 1; this.slamRing.visible = true; this.puffs.burst(b.x, floorY + 0.3, b.z, 16, 8, 0.9, 2, COL.smoke, { drag: 2, grow: 1.5 }); }
        if (b.mt > 0.9) {
          const prev = b.ringR; b.ringR += dt * 17; this.slamRing.position.set(b.x, floorY + 0.15, b.z); this.slamRing.scale.setScalar(b.ringR);
          const pd = Math.hypot(p.x - b.x, p.z - b.z); if (pd > prev - 0.8 && pd < b.ringR + 0.4 && p.y - floorY < 1) { this.damage(24, `${def.name}'s shockwave`, 0); this.vel.y = 9; }
          if (b.ringR > (r.boss?.r ?? 20)) end(2.4);
        }
        break;
      }
      case "sweep": {
        b.atk = 0.5;
        if (b.mt > 0.7) {
          b.sweepA += dt * 1.3 * rage; const len = (r.boss?.r ?? 20) * 1.3, h = floorY + 0.9;
          const cx = Math.sin(b.sweepA) * -1, cz = Math.cos(b.sweepA) * -1;
          this.sweepBeam.visible = true; this.sweepBeam.position.set(b.x + cx * len / 2, h, b.z + cz * len / 2); this.sweepBeam.scale.set(len, 1, 1); this.sweepBeam.rotation.set(0, b.sweepA + Math.PI / 2, 0);
          const px = p.x - b.x, pz = p.z - b.z, along = px * cx + pz * cz, perp = Math.abs(px * cz - pz * cx);
          if (along > 0 && along < len && perp < 0.8 && p.y < h + 0.3 && p.y + this.ph > h - 0.3) this.damage(16, `${def.name}'s laser`, 0);
        }
        if (b.mt > 0.7 + 2.6) end(2.4);
        break;
      }
      case "missiles": {
        b.atk = 0.7;
        const n = b.rage ? 8 : 5;
        if (Math.floor(b.mt / 0.25) !== Math.floor((b.mt - dt) / 0.25) && b.mt < n * 0.25) {
          const m = muzzle(Math.floor(b.mt / 0.25)), q = this.projs.find((x) => !x.on);
          if (q) { Object.assign(q, { on: true, kind: "missile", x: m.x, y: m.y, z: m.z, vx: (Math.random() - 0.5) * 8, vy: 10, vz: (Math.random() - 0.5) * 8, t: 0, fuse: 6, dmg: 16, splash: 2.5, stuck: null, hp: 1, boss: true }); (q.mesh.material as THREE.MeshBasicMaterial).color.set(def.glow); q.mesh.scale.set(0.8, 0.8, 1.8); q.mesh.visible = true; sfx("missile", { gap: 0.1 }); }
        }
        if (b.mt > n * 0.25 + 1) end(2.6);
        break;
      }
      case "summon": { b.atk = Math.min(1, b.mt); if (b.mt > 1 && b.mt - dt <= 1) this.summon(b.rage ? 6 : 4); if (b.mt > 1.6) end(4); break; }
      case "charge": {
        b.atk = 1;
        if (!def.fly && b.mt > 0.6) { if (b.mt - dt <= 0.6) { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1; b.vx = (dx / d) * 24; b.vz = (dz / d) * 24; } b.x += b.vx * dt; b.z += b.vz * dt; const room = r.boss!; const rr = Math.hypot(b.x - room.x, b.z - room.z); if (rr > room.r * 0.8) { b.vx = 0; b.vz = 0; } if (Math.random() < 0.4) this.puffs.spawn(b.x, floorY + 0.3, b.z, 0, 1, 0, 0.6, 1.5, COL.smoke, { grow: 1 }); }
        if (b.mt > 1.7) end(2.2);
        break;
      }
      case "rain": {
        b.atk = 0.6;
        if (Math.floor(b.mt / 0.18) !== Math.floor((b.mt - dt) / 0.18) && b.mt < (b.rage ? 2.6 : 1.8)) {
          const m = this.meteors.find((x) => !x.on); if (m) { m.on = true; m.x = p.x + (Math.random() - 0.5) * 10 + this.vel.x * 0.6; m.z = p.z + (Math.random() - 0.5) * 10 + this.vel.z * 0.6; m.y = floorY; m.t = 1.3; m.mark.visible = true; m.mark.position.set(m.x, floorY + 0.06, m.z); m.mark.scale.setScalar(0.6); }
        }
        if (b.mt > 3.2) end(2.4);
        break;
      }
      case "nova": {
        b.atk = Math.min(1, b.mt / 1.6);
        this.novaBall.position.set(b.x, b.y + b.rig.height * 0.5, b.z); this.novaBall.scale.setScalar(1 + b.mt * 2.2); (this.novaBall.material as THREE.MeshBasicMaterial).color.set(def.glow);
        if (b.mt > 1.8 && b.mt - dt <= 1.8) {
          sfx("nova_blast"); this.shake = 1; this.rings.add(b.x, floorY + 0.5, b.z, 2, 18, 0.8, tmpC.set(def.glow), true); this.sparks.burst(b.x, b.y + 3, b.z, 40, 16, 0.8, 0.5, tmpC.set(def.glow));
          const d = Math.hypot(p.x - b.x, p.z - b.z), oy = b.y + b.rig.height * 0.5, dy = p.y + 1 - oy, dd = Math.hypot(p.x - b.x, dy, p.z - b.z) || 1;
          const cover = this.rayBlocks(b.x, oy, b.z, (p.x - b.x) / dd, dy / dd, (p.z - b.z) / dd, dd) < dd - 1;
          if (d < 16 && !cover) this.damage(42, `${def.name}'s nova`, 0);
          this.novaBall.visible = false;
        }
        if (b.mt > 2.4) end(3);
        break;
      }
    }
  }

  // ------------------------------------------------------------ rooms
  private updateRoom(dt: number) {
    const r = this.course.rooms[this.roomI]; if (!r || this.roomStarted !== this.roomI) return;
    const k = r.plan.kind;
    if ((k === "arena" || k === "defend") && !this.roomDone && !this.cine) {
      const alive = this.foes.filter((f) => f.on && f.room === this.roomI).length;
      if (this.wave === 0 || (this.waveQueue.length === 0 && alive <= (this.wave >= r.plan.waves ? 0 : 2))) {
        if (this.wave < r.plan.waves) this.nextWave();
        else if (k === "arena" && alive === 0) this.roomClear();
      }
      // trickle the wave in
      this.spawnT -= dt;
      const cap = this.lite ? 10 : 15;
      if (this.waveQueue.length && this.spawnT <= 0 && alive < cap) { const s = this.course.spawns[this.waveQueue.shift()!]; this.spawnFoe(s.foe, s.x, s.y, s.z, s.area, s.elite, s.wave, s.room, true); this.spawnT = 0.45; }
      if (k === "defend") { this.holdT -= dt; if (this.holdT <= 0) { this.holdT = 0; this.roomClear(); } }
    }
    // gates open once the sector is won
    for (const g of this.gates) { if (g.room <= this.roomI && (g.room < this.roomI || this.roomDone)) g.open = Math.min(1, g.open + dt * 0.8); g.mesh.visible = g.open < 1; (g.mesh.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - g.open); }
    // the vault boss
    if (k === "boss" && this.boss) this.updateBoss(dt);
  }

  // ------------------------------------------------------------ world update (projectiles, gadgets, pickups, fx)
  private updateWorld(dt: number, dt0: number) {
    const t = this.t;
    // gadgets
    this.moverT = t;
    for (const m of this.movers) { const o = Math.sin((t / m.b.period) * Math.PI * 2 + m.b.phase) * m.b.amp; m.b.dOff = o - m.b.off; m.b.off = o; const bb = m.base; if (m.b.axis === 0) { m.b.x0 = bb.x0 + o; m.b.x1 = bb.x1 + o; } else if (m.b.axis === 1) { m.b.y0 = bb.y0 + o; m.b.y1 = bb.y1 + o; } else { m.b.z0 = bb.z0 + o; m.b.z1 = bb.z1 + o; } m.mesh.position.set((m.b.x0 + m.b.x1) / 2, (m.b.y0 + m.b.y1) / 2, (m.b.z0 + m.b.z1) / 2); }
    for (const c of this.crumbles) {
      if (c.state === 1) { c.t -= dt; c.mesh.position.x = (c.b.x0 + c.b.x1) / 2 + Math.sin(t * 60) * 0.06; if (c.t <= 0) { c.state = 2; c.vy = 0; c.t = 4; this.puffs.burst(c.mesh.position.x, c.b.y0, c.mesh.position.z, 5, 2, 0.6, 1, COL.smoke); } }
      else if (c.state === 2) { c.vy -= 30 * dt; c.mesh.position.y += c.vy * dt; c.mesh.rotation.x += dt * 1.5; c.t -= dt; if (c.t <= 0) { c.state = 0; c.mesh.position.set((c.b.x0 + c.b.x1) / 2, (c.b.y0 + c.b.y1) / 2, (c.b.z0 + c.b.z1) / 2); c.mesh.rotation.set(0, 0, 0); this.puffs.burst(c.mesh.position.x, c.b.y1, c.mesh.position.z, 6, 1.5, 0.5, 0.8, COL.white); } }
    }
    for (const pu of this.pushers) { const o = (Math.sin((t / pu.period) * Math.PI * 2 + pu.phase) * 0.5 + 0.5) * pu.amp; pu.d = Math.sign(o - pu.off); pu.off = o; pu.b.x0 = pu.base.x0 + o; pu.b.x1 = pu.base.x1 + o; pu.mesh.position.set((pu.b.x0 + pu.b.x1) / 2, (pu.b.y0 + pu.b.y1) / 2, (pu.b.z0 + pu.b.z1) / 2); }
    for (const l of this.gadgets.lasers) { const ph = ((t + l.l.phase) % l.l.period) / l.l.period; const live = ph < l.l.on; const warn = !live && ph > 0.85; l.live = live; l.mesh.visible = live || (warn && Math.sin(t * 40) > 0); }
    for (const s of this.gadgets.spinners) { s.ang += s.speed * dt; s.mesh.rotation.y = s.ang; }
    for (const p of this.gadgets.pads) { const k = 1 + Math.sin(t * 5) * 0.08 + p.t * 0.8; p.ring.scale.set(k, 1, k); }
    for (const r of this.gadgets.rings) { r.mesh.rotation.z = t * 1.5; r.mesh.scale.setScalar(1 + Math.sin(t * 3) * 0.05); }
    for (const pt of this.gadgets.portals) pt.rotation.z = t * 2;
    if (this.gadgets.core) { const g = this.gadgets.core.gem; g.rotation.y = t * 0.8; g.position.y = this.gadgets.core.stand.position.y + 2.6 + Math.sin(t * 2) * 0.2; }
    this.convTex.offset.y = (t * 1.2) % 1; this.fallT.offset.y = (t * 1.6) % 1; this.fieldT.offset.y = (t * 0.6) % 1;
    for (const b of this.gadgets.beacons) (b.mesh.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 2 + b.room) * 0.06;
    if (this.mode === "play" || this.mode === "dead") { this.updateFoes(dt); this.updateShots(dt); this.updateProjs(dt); this.updateMeteors(dt); }
    else if (this.boss && this.mode === "cine") this.updateBoss(dt);
    this.updatePieces(dt);
    this.updatePickupMeshes(dt);
    this.sparks.update(dt); this.puffs.update(dt); this.rings.update(dt, this.camera); this.streaks.update(dt);
    // shield bubble
    const sh = this.hasPower("shield"); this.shield.visible = sh && this.mode === "play"; if (sh) { this.shield.position.set(this.pos.x, this.pos.y + 1, this.pos.z); }
    this.muzzle.visible = this.muzzle.visible && Math.random() < 0.7;
    this.shake = Math.max(0, this.shake - dt0 * 2.4); this.kick = damp(this.kick, 0, 10, dt0); this.land = damp(this.land, 0, 6, dt0);
  }
  private updateShots(dt: number) {
    const p = this.pos, r = this.course.rooms[this.roomI], core = r?.core;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (!s.on) { continue; }
      s.t += dt;
      if (s.kind === 2) s.vy -= 20 * dt;
      const ox = s.x, oy = s.y, oz = s.z;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const sp = Math.hypot(s.vx, s.vy, s.vz) * dt;
      // hit blocks
      const tw = sp > 0 ? this.rayBlocks(ox, oy, oz, s.vx * dt / sp, s.vy * dt / sp, s.vz * dt / sp, sp) : sp;
      let dead = s.t > 5 || tw < sp;
      // hit the player
      const dx = s.x - p.x, dy = s.y - (p.y + this.ph * 0.55), dz = s.z - p.z;
      if (!dead && dx * dx + dz * dz < (s.r + HW) ** 2 && Math.abs(dy) < this.ph * 0.55 + s.r) { this.damage(s.dmg, "Glitch Legion fire", Math.atan2(dx, dz)); dead = true; }
      if (!dead && core && Math.hypot(s.x - core.x, s.y - (core.y + 3), s.z - core.z) < 2) { this.hurtCore(s.dmg); dead = true; }
      if (dead) {
        s.on = false;
        if (s.kind === 2) { this.explode(s.x, s.y, s.z, 3.2, s.dmg, false, "frag", true); }
        else this.sparks.burst(s.x, s.y, s.z, 4, 3, 0.25, 0.25, COL.red);
        this.shotMesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
      } else { const k = s.kind === 1 ? 2.4 : s.kind === 2 ? 1.6 : 1; this.m4.makeScale(k, k, k).setPosition(s.x, s.y, s.z); this.shotMesh.setMatrixAt(i, this.m4); }
    }
    this.shotMesh.instanceMatrix.needsUpdate = true;
  }
  private updateProjs(dt: number) {
    for (const p of this.projs) {
      if (!p.on) continue;
      p.t += dt;
      if (p.kind === "bomb" || p.kind === "gloop") p.vy -= (p.kind === "bomb" ? 24 : 9) * dt;
      if (p.kind === "missile") {
        // homing toward the player
        const dx = this.pos.x - p.x, dy = this.pos.y + 1 - p.y, dz = this.pos.z - p.z, d = Math.hypot(dx, dy, dz) || 1, sp = 15;
        p.vx = damp(p.vx, (dx / d) * sp, 1.8, dt); p.vy = damp(p.vy, (dy / d) * sp, 1.8, dt); p.vz = damp(p.vz, (dz / d) * sp, 1.8, dt);
        if (d < 1.2) { this.explode(p.x, p.y, p.z, p.splash, p.dmg, false, "frag", true); this.killProj(p); continue; }
        if (Math.random() < 0.6) this.puffs.spawn(p.x, p.y, p.z, 0, 0.5, 0, 0.6, 0.6, COL.smoke, { grow: 1.2 });
        // shoot missiles down
        this.camDir(this.dir);
        if (this.fire && this.fireCd > 0.0 && this.raySphere(this.camPos.x, this.camPos.y, this.camPos.z, this.dir.x, this.dir.y, this.dir.z, p.x, p.y, p.z, 0.9) < 80) { this.explode(p.x, p.y, p.z, 2, 0, true, "frag", false); this.killProj(p); sfx("kill"); continue; }
      }
      if (p.stuck) { if (p.stuck.on) { p.x = p.stuck.x; p.y = p.stuck.y + 1; p.z = p.stuck.z; } }
      else {
        const ox = p.x, oy = p.y, oz = p.z; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const sp = Math.hypot(p.x - ox, p.y - oy, p.z - oz);
        const tw = sp > 0 ? this.rayBlocks(ox, oy, oz, (p.x - ox) / sp, (p.y - oy) / sp, (p.z - oz) / sp, sp) : sp;
        if (tw < sp) {
          if (p.kind === "bomb") { p.x = ox + (p.x - ox) * (tw / sp) * 0.95; p.y = oy + (p.y - oy) * (tw / sp) * 0.95; p.z = oz + (p.z - oz) * (tw / sp) * 0.95; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.5; p.vz *= 0.5; if (Math.abs(p.vy) > 2) sfx("land", { gain: 0.3, gap: 0.1 }); }
          else if (p.kind === "missile") { this.explode(p.x, p.y, p.z, p.splash, p.dmg, false, "frag", true); this.killProj(p); continue; }
          else { this.explode(p.x, p.y, p.z, p.splash, p.dmg, true, p.kind === "gloop" ? "sticky" : "frag", false); this.killProj(p); continue; }
        }
        if (!p.boss) {
          // hit a bot
          for (const f of this.foes) {
            if (!f.on) continue; const s = f.rig.root.scale.x;
            if (Math.hypot(f.x - p.x, f.y + f.rig.height * 0.5 * s - p.y, f.z - p.z) < 0.9 * s + 0.3) {
              if (p.kind === "bomb") { if (p.bomb === "sticky") { p.stuck = f; sfx("sticky"); } else { p.vx *= -0.3; p.vz *= -0.3; } }
              else { this.explode(p.x, p.y, p.z, p.splash, p.dmg, true, p.kind === "gloop" ? "sticky" : "frag", false); this.killProj(p); }
              break;
            }
          }
          if (p.on && this.boss && !this.boss.dead && p.kind !== "bomb") for (const h of this.boss.rig.hits) { h.o.getWorldPosition(this.v3); if (this.v3.distanceTo(this.v1.set(p.x, p.y, p.z)) < h.r * this.boss.rig.root.scale.x + 0.4) { this.explode(p.x, p.y, p.z, p.splash, p.dmg, true, "frag", false); this.killProj(p); break; } }
        }
      }
      if (!p.on) continue;
      if (p.kind === "bomb") { p.fuse -= dt; if (p.fuse <= 0) { this.detonate(p); continue; } }
      if (p.kind === "rocket" && Math.random() < 0.7) this.puffs.spawn(p.x, p.y, p.z, 0, 0.3, 0, 0.5, 0.5, COL.smoke, { grow: 1.3 });
      if (p.t > 6) { this.killProj(p); continue; }
      p.mesh.position.set(p.x, p.y, p.z); p.mesh.rotation.x += dt * 6; p.mesh.rotation.y += dt * 4;
      if (p.kind === "missile") p.mesh.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
    }
  }
  private killProj(p: Proj) { p.on = false; p.mesh.visible = false; p.stuck = null; }
  private detonate(p: Proj) {
    const b = bombById(p.bomb);
    switch (p.bomb) {
      case "cluster": for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; this.explode(p.x + Math.cos(a) * 2.5, p.y, p.z + Math.sin(a) * 2.5, b.radius * 0.7, p.dmg, true, "frag", false); } break;
      case "void": { for (const f of this.foes) if (f.on && Math.hypot(f.x - p.x, f.z - p.z) < b.radius) { f.pull = 1.1; f.tx = p.x; f.tz = p.z; } sfx("void"); const x = p.x, y = p.y, z = p.z, dmg = p.dmg, rad = p.splash; for (let k = 0; k < 20; k++) this.sparks.spawn(x + (Math.random() - 0.5) * 8, y + Math.random() * 3, z + (Math.random() - 0.5) * 8, 0, 0, 0, 1, 0.5, COL.purple, { drag: 0 }); window.setTimeout(() => this.explode(x, y, z, rad * 0.6, dmg, true, "void", false), 1100); break; }
      default: this.explode(p.x, p.y, p.z, p.splash, p.dmg, true, p.bomb, false);
    }
    this.killProj(p);
  }
  /** a blast: bots, the boss (and the player for enemy blasts) inside the radius */
  private explode(x: number, y: number, z: number, rad: number, dmg: number, mine: boolean, kind: BombId, hurtsPlayer: boolean) {
    const big = rad > 5;
    const c = kind === "frost" ? COL.ice : kind === "shock" ? COL.bolt : kind === "void" ? COL.purple : kind === "sticky" ? COL.gloop : COL.fire;
    this.sparks.burst(x, y, z, big ? 40 : 22, rad * 2.2, 0.6, 0.5, c, { grav: 4 }); this.sparks.burst(x, y, z, 12, rad, 0.4, 0.8, COL.gold);
    this.puffs.burst(x, y, z, big ? 14 : 8, rad * 0.8, 1.1, rad * 0.7, COL.smoke, { grow: 1.6, up: 1.5, drag: 2 });
    this.rings.add(x, y + 0.2, z, 0.5, rad * 1.3, 0.45, c, true);
    sfx(kind === "frost" ? "frost" : kind === "shock" ? "shock" : big ? "boom_big" : "boom", { pan: this.panOf(x, z), gap: 0.04 });
    const pd = Math.hypot(this.pos.x - x, this.pos.y + 1 - y, this.pos.z - z);
    this.shake = Math.min(1, this.shake + Math.max(0, 1 - pd / (rad * 4)) * 0.8);
    if (hurtsPlayer && pd < rad) this.damage(dmg * (1 - pd / rad * 0.5), "a blast", Math.atan2(x - this.pos.x, z - this.pos.z));
    if (!mine) return;
    for (const f of this.foes) {
      if (!f.on) continue;
      const d = Math.hypot(f.x - x, f.y + 1 - y, f.z - z); if (d > rad) continue;
      if (kind === "frost") f.freeze = 3; if (kind === "sticky") f.slow = 3;
      if (kind === "shock") this.streaks.bolt(x, y + 0.5, z, f.x, f.y + 1, f.z, COL.bolt, 0.3);
      this.hurtFoe(f, dmg * (1 - (d / rad) * 0.5), false, true);
    }
    if (this.boss && !this.boss.dead) { const b = this.boss; const d = Math.hypot(b.x - x, b.z - z); if (d < rad + 3 * BOSSES[b.id as keyof typeof BOSSES].size) this.hurtBoss(dmg * 0.8, false); }
    for (let k = 0; k < (big ? 10 : 5); k++) this.debris(x, y + 0.3, z, tmpC.set(this.plan.world.top[0]), rad * 1.4, 0.15 + Math.random() * 0.2);
  }
  private updateMeteors(dt: number) {
    for (const m of this.meteors) {
      if (!m.on) continue; m.t -= dt; m.mark.scale.setScalar(0.6 + (1.3 - m.t) * 0.35); (m.mark.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(this.t * 20) * 0.3;
      if (m.t <= 0.35 && m.t + dt > 0.35) sfx("meteor", { pan: this.panOf(m.x, m.z), gap: 0.08 });
      if (m.t <= 0.3) { const k = m.t / 0.3; this.sparks.spawn(m.x, m.y + k * 20, m.z, 0, -40, 0, 0.12, 2.4, COL.fire); }
      if (m.t <= 0) { m.on = false; m.mark.visible = false; this.explode(m.x, m.y + 0.5, m.z, 3.2, 24, false, "frag", true); }
    }
  }
  private updatePieces(dt: number) {
    let any = false;
    for (let i = 0; i < this.pieces.length; i++) {
      const p = this.pieces[i]; if (!p.on) continue; any = true;
      p.t += dt; p.vy -= 24 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += dt * 5; p.ry += dt * 4;
      if (p.y - p.s / 2 < p.floor) { p.y = p.floor + p.s / 2; p.vy = -p.vy * 0.35; p.vx *= 0.6; p.vz *= 0.6; }
      const fade = p.t > p.life - 0.4 ? Math.max(0, (p.life - p.t) / 0.4) : 1;
      if (p.t >= p.life) { p.on = false; this.pieceMesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); continue; }
      this.e1.set(p.rx, p.ry, 0); this.q1.setFromEuler(this.e1); this.s3.setScalar(p.s * fade); this.v1.set(p.x, p.y, p.z); this.m4.compose(this.v1, this.q1, this.s3); this.pieceMesh.setMatrixAt(i, this.m4);
    }
    if (any || this.t % 1 < 0.05) this.pieceMesh.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------ pickups
  private updatePickupMeshes(dt: number) {
    const t = this.t;
    this.pick.forEach((im, k) => {
      const list = this.pickIdx.get(k)!;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.taken) { im.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); continue; }
        const bob = Math.sin(t * 2.5 + i) * 0.15, spin = t * (k === "coin" ? 3 : 1.4) + i;
        this.e1.set(0, spin, k === "coin" ? 0 : 0); this.q1.setFromEuler(this.e1); this.s3.setScalar(k === "coin" ? 0.9 : k === "power" ? 1 + Math.sin(t * 4 + i) * 0.1 : 1);
        this.v1.set(p.x, p.y + bob, p.z); this.m4.compose(this.v1, this.q1, this.s3); im.setMatrixAt(i, this.m4);
        if (k === "power" && p.power) im.setColorAt(i, tmpC.set(powerById(p.power).color));
      }
      im.instanceMatrix.needsUpdate = true; if (k === "power" && im.instanceColor) im.instanceColor.needsUpdate = true;
    });
    void dt;
  }
  private collectPickups(dt: number) {
    const p = this.pos, hd = this.heroStats(), mag = 1.6 + this.up.magnet * 0.5 + (hd.magnet - 1) * 3 + (this.hasPower("magnet") ? 12 : 0);
    this.pickIdx.forEach((list, k) => {
      for (const q of list) {
        if (q.taken) continue;
        const dx = p.x - q.x, dy = p.y + 1 - q.y, dz = p.z - q.z, d = Math.hypot(dx, dy, dz);
        if (k === "coin" && d < mag && d > 0.6) { const s = Math.min(1, dt * 14 / Math.max(0.5, d * 0.3)); q.x += dx * s; q.y += dy * s; q.z += dz * s; }
        if (d > 1.3) continue;
        q.taken = true;
        switch (k) {
          case "coin": this.addCoins(q.room === -2 ? 3 : 2); sfx("coin", { gap: 0.02, rate: 1 + (this.combo % 8) * 0.04 }); this.sparks.burst(q.x, q.y, q.z, 4, 2, 0.3, 0.25, COL.gold); if (q.room === -2) q.room = -1; break;
          case "gem": this.gems++; this.opts.onGems(this.gems); this.opts.onTotals({ gems: 1 }); sfx("gem"); this.opts.onEvent({ type: "toast", text: "+1 gem", tone: "good" }); break;
          case "heart": if (this.hearts < this.heartCap) { this.hearts++; this.opts.onHearts(this.hearts); } else this.hp = this.hpMax; sfx("heart"); this.opts.onEvent({ type: "toast", text: "+1 heart", tone: "good" }); break;
          case "medkit": this.hp = Math.min(this.hpMax, this.hp + 50); sfx("medkit"); this.opts.onEvent({ type: "flash", color: "#5AF29A" }); break;
          case "ammo": for (const s of this.slots) s.ammo = this.magOf(s.gun); if (this.slots[2]) this.slots[2].reserve += this.magOf(this.slots[2].gun); this.reloadT = 0; sfx("ammo"); break;
          case "bomb": { const id = BOMBS[Math.floor(Math.random() * Math.min(BOMBS.length, 2 + Math.floor(this.plan.n / 20)))].id; this.bombs[id] = (this.bombs[id] ?? 0) + 2; this.opts.onBombs({ ...this.bombs }); sfx("crate"); this.opts.onEvent({ type: "toast", text: `+2 ${bombById(id).name}s`, tone: "good" }); break; }
          case "power": if (q.power) this.usePower(q.power, true); break;
          case "gun": this.lootGun(); break;
        }
        if (q.room === -2) q.room = -1;
      }
    });
  }
  private lootGun() {
    const own = new Set(this.slots.map((s) => s.gun.id)), pool = GUNS.filter((g) => !own.has(g.id) && g.price > 0);
    const g = pool[Math.floor(Math.random() * pool.length)] ?? GUNS[3];
    const slot = { gun: g, ammo: this.magOf(g), reserve: this.magOf(g) * 3 };
    if (this.slots.length > 2) this.slots[2] = slot; else this.slots.push(slot);
    this.slot = 2; this.reloadT = 0; this.vm.setGun(g); this.heroRig.setGun(g);
    sfx("gun"); this.opts.onEvent({ type: "loot", gun: g.name });
  }
  private addCoins(n: number, quiet = false) { this.coins += n; this.stageCoins += n; this.opts.onCoins(this.coins); this.opts.onTotals({ coins: n }); void quiet; }

  // ------------------------------------------------------------ camera, viewmodel, hero
  private updateCamera(dt: number) {
    const cam = this.camera, hs = Math.hypot(this.vel.x, this.vel.z);
    const eye = this.slideT > 0 ? H_SLIDE * 0.85 : EYE;
    const bobY = this.grounded && this.slideT <= 0 ? Math.abs(Math.sin(this.bob)) * 0.05 * Math.min(1, hs / 7) : 0;
    const sh = this.shake * this.shake * 0.12;
    cam.position.set(this.pos.x + (Math.random() - 0.5) * sh, this.pos.y + eye + bobY - this.land * 0.25 + (Math.random() - 0.5) * sh, this.pos.z + (Math.random() - 0.5) * sh);
    this.e1.set(this.pitch + this.kick * 0.012, this.yaw, Math.sin(this.bob * 0.5) * 0.004 * Math.min(1, hs / 7) - this.moveX * 0.012); cam.quaternion.setFromEuler(this.e1);
    // field of view: wider when sprinting, zoomed when aiming
    const g = this.slots[this.slot].gun, base = this.settings.fov * (this.w < this.h ? 1.1 : 1);
    const fov = this.aim ? base / g.zoom : base + (hs > 9 ? 6 : 0) + (this.slideT > 0 ? 6 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 10, dt); cam.updateProjectionMatrix(); POINT_SCALE.value = (this.h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)); }
    // viewmodel: sway, bob, recoil, reload dip, swap
    const vm = this.vm.gun, rl = this.reloadT > 0 ? Math.sin(Math.min(1, 1 - this.reloadT / this.reloadTime(g)) * Math.PI) : 0;
    vm.position.set(Math.sin(this.bob * 0.5) * 0.012 * Math.min(1, hs / 7) - this.moveX * 0.01, -Math.abs(Math.sin(this.bob)) * 0.012 - rl * 0.18 - this.swapT * 0.6 - this.land * 0.04, this.kick * 0.05);
    vm.rotation.set(this.kick * 0.08 + rl * 0.6, 0, rl * 0.4 + (this.aim ? 0 : 0.02));
    this.vm.root.position.set(this.aim ? 0.0 : 0.2, this.aim ? -0.11 : -0.2, this.aim ? -0.4 : -0.5); this.vm.root.rotation.y = this.aim ? 0 : 0.05;
    if (g.id === "brick") vm.rotation.z += Math.sin(this.t * 90) * 0.01 * this.spin;
    this.muzzle.position.set(this.vm.root.position.x + 0.06 * VM_S, this.vm.root.position.y + 0.08 * VM_S, this.vm.root.position.z - (g.len + 0.1) * VM_S);
  }
  private updateHero(dt: number) {
    const r = this.heroRig;
    if (!r.root.visible) return;
    r.root.position.set(this.pos.x, this.pos.y, this.pos.z);
    const victory = this.cine?.kind === "clear" ? Math.min(1, this.cine.t * 2) : 0;
    if (this.mode === "attract") r.root.rotation.y = 0;
    else if (this.cine?.kind === "clear") r.root.rotation.y = 0;
    else r.root.rotation.y = this.yaw;
    r.pose(this.t * 8, 0, 0, this.mode === "attract" ? 0.3 : 0, victory, this.t);
    void dt;
  }

  // ------------------------------------------------------------ bot player (tests, clips)
  private botThink(dt: number) {
    const r = this.course.rooms[this.roomI];
    const fightRoom = (r.plan.kind === "arena" || r.plan.kind === "defend" || r.plan.kind === "boss") && !this.roomDone;
    const t = this.aimTarget(70, fightRoom ? 3.2 : 1.1);
    if (t) { this.yaw = damp(this.yaw, this.yaw + t.dyaw, 8, dt); this.pitch = damp(this.pitch, this.pitch + t.dpitch, 8, dt); this.fire = Math.hypot(t.dyaw, t.dpitch) < 0.12; }
    else this.fire = false;
    // walk the waypoints; in a fight, keep moving around the arena centre
    const wp = this.nextWaypoint(r, 1.5) ?? r.waypoints[r.waypoints.length - 1];
    // a moving block ahead: wait at the edge, then jump when it will be under us on landing
    let hold = false, leap = false;
    if (wp.mover !== undefined && this.onMover !== wp.mover) {
      const m = this.movers[wp.mover];
      if (m) {
        const gap = Math.max(0.5, this.pos.z - m.b.z1), tl = 0.25 + gap / 11, tt = this.moverT + tl;
        const fo = Math.sin((tt / m.b.period) * Math.PI * 2 + m.b.phase) * m.b.amp;
        const fx0 = (m.base.x0 + m.base.x1) / 2 + (m.b.axis === 0 ? fo : 0), fy = m.base.y1 + (m.b.axis === 1 ? fo : 0);
        const aligned = m.b.axis === 1 ? fy > this.pos.y - 1.2 && fy < this.pos.y + 0.6 : Math.abs(fx0 - this.pos.x) < 0.7;
        if (this.grounded && gap < 6) { if (aligned) leap = true; else hold = true; }
      }
    }
    const fight = (r.plan.kind === "arena" || r.plan.kind === "defend" || r.plan.kind === "boss") && !this.roomDone;
    let gx = wp.x, gz = wp.z;
    if (fight) {
      const a = this.t * 0.4; gx = r.center.x + Math.sin(a) * r.size * 0.35; gz = r.center.z + Math.cos(a * 0.7) * r.size * 0.3 + r.size * 0.2;
      // nobody in sight: go hunting for the nearest bot
      if (!t) {
        let bd = 1e9;
        for (const f of this.foes) if (f.on && f.room === this.roomI) {
          const dd = Math.hypot(f.x - this.pos.x, f.z - this.pos.z);
          if (dd < bd) {
            bd = dd;
            // stand off a little toward the middle: a bot up on a ledge is out of sight from right below it
            const cx = r.center.x - f.x, cz = r.center.z - f.z, cl = Math.hypot(cx, cz) || 1, k = f.y > r.floorY + 1.5 ? 8 : 0;
            gx = f.x + (cx / cl) * k; gz = f.z + (cz / cl) * k;
          }
        }
      }
    }
    if (this.roomDone || !fight) { const nr = this.course.rooms[this.roomI + 1]; const last = r.waypoints[r.waypoints.length - 1]; if (nr && (this.roomDone || (last && this.pos.z < last.z + 3))) { gx = nr.start.x; gz = nr.start.z - 1; } }
    const dx = gx - this.pos.x, dz = gz - this.pos.z, d = Math.hypot(dx, dz) || 1;
    const want = Math.atan2(-dx, -dz); let dyaw = want - this.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    if (!t) this.yaw = damp(this.yaw, this.yaw + dyaw, 5, dt);
    // move in world direction regardless of where it looks
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const mx = dx / d, mz = dz / d; this.moveY = clamp(mx * fx + mz * fz, -1, 1) * (d > 1 ? 1 : d); this.moveX = clamp(mx * rx + mz * rz, -1, 1) * (d > 1 ? 1 : d);
    // a laser gate just ahead: wait for it to switch off, then dash through
    for (const l of this.gadgets.lasers) {
      const dzl = this.pos.z - l.l.z;
      if (dzl < 0.6 || dzl > 3.2 || this.pos.x < l.l.x0 - 1 || this.pos.x > l.l.x1 + 1) continue;
      const ph = ((this.moverT + l.l.phase) % l.l.period) / l.l.period, offLeft = (1 - ph) * l.l.period;
      if (ph < l.l.on || offLeft < 0.5) { this.moveX = 0; this.moveY = 0; this.vel.x *= 0.5; this.vel.z *= 0.5; return; }
      this.sprint = true;
    }
    if (hold || leap) {
      const edge = this.groundBelow(this.pos.x + mx * 0.9, this.pos.y + 0.3, this.pos.z + mz * 0.9) < this.pos.y - 1.5;
      if (edge && leap) { this.sprint = true; this.jump(); return; }
      if (edge) { this.moveX = 0; this.moveY = 0; this.vel.x *= 0.5; this.vel.z *= 0.5; return; }
    }
    this.sprint = !fight && r.plan.kind !== "climb";
    // jump the gaps: no ground a little ahead, or the waypoint is higher
    const ax = this.pos.x + mx * 0.9, az = this.pos.z + mz * 0.9;
    const ground = this.groundBelow(ax, this.pos.y + 0.3, az);
    const up = wp.y - 1.5 > this.pos.y + 0.7, hdw = Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z);
    const stuck = this.grounded && d > 1.5 && Math.hypot(this.vel.x, this.vel.z) < 0.6;
    if (this.grounded && (ground < this.pos.y - 1.0 || (up && hdw < 4.8) || stuck)) this.jump();
    else if (!this.grounded && this.vel.y < -1 && this.jumps < this.jumpMax && this.pos.y < wp.y - 1.1 && this.groundBelow(ax, this.pos.y, az) < this.pos.y - 2.5) this.jump();
    if (this.slots[this.slot].ammo === 0) this.reload();
  }

  // ------------------------------------------------------------ HUD
  private pushHud() {
    const p = this.plan, r = this.course.rooms[this.roomI], s = this.slots[this.slot];
    let objective = "", progress = 0;
    if (r) {
      const alive = this.foes.filter((f) => f.on && f.room === this.roomI).length;
      switch (r.plan.kind) {
        case "run": case "climb": case "gauntlet": { const span = Math.max(1, r.z0 - r.z1); progress = clamp((r.z0 - this.pos.z) / span, 0, 1); objective = r.plan.kind === "climb" ? "Climb the tower" : r.plan.kind === "gauntlet" ? "Cross the gauntlet" : "Reach the checkpoint"; break; }
        case "arena": objective = this.roomDone ? "Gate open — move on!" : `Wave ${Math.max(1, this.wave)}/${r.plan.waves} · ${alive + this.waveQueue.length} bots`; progress = this.roomDone ? 1 : (this.wave - 1 + (this.waveQueue.length ? 0 : 0.5)) / r.plan.waves; break;
        case "defend": objective = this.roomDone ? "Core safe — move on!" : `Defend the core · ${Math.floor(this.holdT / 60)}:${String(Math.floor(this.holdT % 60)).padStart(2, "0")}`; progress = 1 - this.holdT / Math.max(1, r.plan.hold); break;
        case "boss": objective = this.boss && !this.boss.dead ? `Crack ${BOSSES[this.boss.id as keyof typeof BOSSES].name}` : "Vault cracked!"; progress = this.boss ? 1 - this.boss.hp / this.boss.max : 0; break;
      }
    }
    this.opts.onHud({
      mode: this.mode, hp: Math.max(0, Math.ceil(this.hp)), hpMax: this.hpMax, hearts: Math.max(0, this.hearts), heartCap: this.heartCap, coins: this.coins, gems: this.gems, stage: p.n, label: p.label, world: p.world.name, codename: p.codename, twist: p.twistText,
      roomI: this.roomI, roomN: this.course.rooms.length, roomKind: r?.plan.kind ?? "run", roomName: r?.plan.name ?? "", objective, progress,
      boss: this.boss && !this.boss.dead ? { name: BOSSES[this.boss.id as keyof typeof BOSSES].name, hp: this.boss.hp, max: this.boss.max, rage: this.boss.rage } : null,
      core: r?.plan.kind === "defend" && !this.roomDone ? this.coreHp / this.coreMax : null,
      gun: s.gun.id, gunName: s.gun.name, ammo: s.ammo, mag: this.magOf(s.gun), reload: this.reloadT > 0 ? 1 - this.reloadT / this.reloadTime(s.gun) : 0, loot: this.slot === 2, slot: this.slot,
      bomb: this.bomb, bombs: Object.values(this.bombs).reduce((a, b) => a + b, 0), powers: this.powers.map((x) => ({ ...x })), stored: { ...this.stored }, combo: this.combo, kills: this.kills, aiming: this.aim,
    });
  }
  /** the next point on the line a good runner takes: along the course, or up the spiral on a tower climb */
  private nextWaypoint(r: Room, ahead: number) {
    const ws = r.waypoints;
    if (r.plan.kind === "climb") {
      // which platform of the spiral you stand on (kept while in the air, so the target doesn't flicker mid-jump)
      if (this.grounded && ws.length) {
        let k = -1;
        for (let i = 0; i < ws.length; i++) { const w = ws[i]; if (Math.abs(w.y - 1.5 - this.pos.y) < 0.4 && Math.hypot(w.x - this.pos.x, w.z - this.pos.z) < 2.9) k = i + 1; }
        if (k < 0) k = this.pos.y > ws[ws.length - 1].y - 1 ? ws.length : this.pos.y < ws[0].y - 1.9 ? 0 : this.climbK;
        this.climbK = k;
      }
      return ws[this.climbK] ?? null;
    }
    for (let i = 0; i < ws.length; i++) if (ws[i].z < this.pos.z - ahead) return ws[i];
    return null;
  }
  /** the waypoint marker and the crosshair, written straight to the DOM every frame */
  private updateOverlay() {
    const way = this.els.way, r = this.course.rooms[this.roomI];
    if (way) {
      if (this.mode !== "play" || !r) { way.style.opacity = "0"; }
      else {
        let target: { x: number; y: number; z: number } | null = null;
        if ((r.plan.kind === "arena" || r.plan.kind === "defend") && !this.roomDone) {
          target = r.core ? { x: r.core.x, y: r.core.y + 3, z: r.core.z } : null;
          // the last few bots of the last wave: the marker hunts them down for you
          if (!r.core && this.waveQueue.length === 0 && this.wave >= r.plan.waves) {
            let n = 0, bd = 1e9; const wt = this.wayT;
            for (const f of this.foes) if (f.on && f.room === this.roomI) { n++; const dd = Math.hypot(f.x - this.pos.x, f.z - this.pos.z); if (dd < bd) { bd = dd; wt.x = f.x; wt.y = f.y + 2.2; wt.z = f.z; } }
            if (n > 0 && n <= 3) target = wt;
          }
        }
        else if (r.plan.kind === "boss") target = null;
        else { const nr = this.course.rooms[this.roomI + 1]; target = this.nextWaypoint(r, 2) ?? (nr ? { x: nr.start.x, y: nr.start.y + 1.5, z: nr.start.z } : null); }
        if (!target) way.style.opacity = "0";
        else {
          this.v1.set(target.x, target.y, target.z).project(this.camera);
          let sx = this.v1.x, sy = this.v1.y; const behind = this.v1.z > 1;
          if (behind) { sx = -sx; sy = -sy; }
          const off = behind || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.85;
          if (off) { const m = Math.max(Math.abs(sx) / 0.92, Math.abs(sy) / 0.85); sx /= m; sy /= m; }
          way.style.opacity = "1"; way.style.transform = `translate(${((sx + 1) / 2) * this.w}px, ${((1 - sy) / 2) * this.h}px)`;
          if (this.els.wayD) this.els.wayD.textContent = `${Math.round(Math.hypot(target.x - this.pos.x, target.z - this.pos.z))}m`;
        }
      }
    }
    if (this.els.cross) { const g = this.slots[this.slot].gun, sp = 8 + g.spread * 260 * (this.aim ? 0.35 : 1) + Math.hypot(this.vel.x, this.vel.z) * 0.8 + this.kick * 6; this.els.cross.style.setProperty("--sp", `${sp.toFixed(1)}px`); this.els.cross.style.opacity = this.mode === "play" && !this.cine ? "1" : "0"; }
    if (this.els.vig) this.els.vig.style.opacity = String(clamp(1 - this.hp / this.hpMax, 0, 1) * (this.mode === "play" ? 0.9 : 0));
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.gov.dispose(); window.removeEventListener("resize", this.resize);
    this.music.dispose(); this.live.off(); resetSfx();
    this.clearStage();
    this.rigPool.forEach((a) => a.forEach((r) => r.dispose())); this.rigPool.clear();
    this.weather.dispose(this.scene); this.sparks.dispose(this.scene); this.puffs.dispose(this.scene); this.rings.dispose(this.scene); this.streaks.dispose(this.scene);
    this.shotMesh.geometry.dispose(); (this.shotMesh.material as THREE.Material).dispose(); this.shotMesh.dispose();
    this.pieceMesh.geometry.dispose(); (this.pieceMesh.material as THREE.Material).dispose(); this.pieceMesh.dispose();
    for (const p of this.projs) { p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
    for (const m of this.meteors) { m.mark.geometry.dispose(); (m.mark.material as THREE.Material).dispose(); }
    for (const o of [this.beam, this.shield, this.slamRing, this.sweepBeam, this.novaBall]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.vm.dispose(); this.heroRig.dispose(); this.litMat.dispose(); this.glowMat.dispose(); this.blockMat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
