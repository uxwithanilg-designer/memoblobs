// Thunderback: the game. A giant silverback on a rampage through cities the Vexcorp robots took over: run, leap and
// double-jump, climb buildings, punch them down floor by floor, slam from the air, grab cars and buses and hurl them at
// tanks and gunships, fire storm gauntlets, throw bombs, roar to stun the army and use powers. Every stage is a long
// boulevard of sectors — wreck the blocks, beat the army waves, topple the crowned landmarks, stop the gem convoy,
// smash the shield towers — and a titan at the end. Hearts are respawns at the sector's start; running out restarts
// only the sector. Cinematic cameras: a sweep over the city down to the silverback beating its chest, slow-motion
// landmark collapses, titan reveals and falls, a death cam and a crane shot over the wrecked city; the next stage starts
// by itself. Everything is pooled: nothing is allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { blob, box, cone, cyl, glowTex, markTex, merge, puffTex, rbox, ringTex, sparkTex, sphere, torus } from "@/fang/kit";
import { Debris, Fx, POINT_SCALE, Rings, Streaks, WeatherFx, weatherTextures } from "@/fang/fx";
import { BOSSES, FOES, POWERS, apeById, bombById, gauntById, heartsMax, START_HEARTS, type ApeId, type BombId, type BossDef, type FoeId, type GauntDef, type GauntId, type PowerId, type UpgradeId } from "./data";
import { stagePlan, type SectorKind, type StagePlan } from "./stages";
import { buildCity, EDGE, SEG, type Building, type City } from "./city";
import { CityView } from "./build";
import { ApeRig, CAR_COLORS, CAR_KINDS, CAR_SIZE, FoeRig, gemTruckGeo, type ApePose, type CarKind } from "./models";
import { TitanRig, type TitanState } from "./bosses";
import { Scenery } from "./scenery";
import { LiveSound, resetSfx, sfx, type ThunderSfx } from "./sound";
import { ThunderMusic } from "./music";
import type { Settings, Totals } from "./save";

export type Mode = "attract" | "cine" | "play" | "dead" | "clear";
export interface Hud {
  mode: Mode; hp: number; hpMax: number; hearts: number; heartCap: number; coins: number; gems: number; stage: number; label: string; region: string; codename: string; twist: string;
  secI: number; secN: number; secKind: SectorKind; secName: string; objective: string; progress: number; boss: { name: string; hp: number; max: number; rage: boolean } | null;
  gaunt: GauntId; gauntName: string; ammo: number; ammoMax: number; bomb: BombId; bombs: number; powers: { id: PowerId; t: number; dur: number }[]; stored: Record<PowerId, number>;
  combo: number; roar: number; holding: boolean; rage: boolean;
}
export type GameEvent =
  | { type: "stage"; n: number; label: string; region: string; codename: string; twist: string; resumed: boolean; sector: number; sectors: string[] }
  | { type: "sector"; i: number; n: number; kind: SectorKind; name: string; hint: string }
  | { type: "wave"; n: number; of: number }
  | { type: "sectorClear"; name: string; coins: number }
  | { type: "stageClear"; n: number; label: string; coins: number; gems: number }
  | { type: "region"; name: string; blurb: string }
  | { type: "boss"; name: string; title: string }
  | { type: "bossDown"; name: string; coins: number }
  | { type: "enrage"; name: string }
  | { type: "crown"; left: number }
  | { type: "died"; hearts: number }
  | { type: "outOfHearts" }
  | { type: "respawn" }
  | { type: "hurt"; ang: number; dmg: number }
  | { type: "power"; id: PowerId; free: boolean }
  | { type: "streak"; n: number; text: string }
  | { type: "toast"; text: string; tone?: "good" | "bad" | "" }
  | { type: "flash"; color: string };
export interface GameOptions {
  stage: number; sector: number; ape: ApeId; gaunt: GauntId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>;
  upgrades: Record<UpgradeId, number>; hearts: number; coins: number; gems: number; settings: Settings; touch: boolean;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onGems: (n: number) => void; onHearts: (n: number) => void;
  onBombs: (b: Record<BombId, number>) => void; onPowers: (p: Record<PowerId, number>) => void; onCheckpoint: (stage: number, sector: number) => void; onTotals: (t: Partial<Totals>) => void;
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (x: number) => x * x * (3 - 2 * x);
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const COL = {
  white: new THREE.Color("#FFFFFF"), gold: new THREE.Color("#FFD23A"), red: new THREE.Color("#FF3A3A"), fire: new THREE.Color("#FF7A2A"), smoke: new THREE.Color("#6A6A70"),
  dust: new THREE.Color("#B8AC9C"), ice: new THREE.Color("#9AF2FF"), bolt: new THREE.Color("#BFE8FF"), green: new THREE.Color("#7AFF9A"), spark: new THREE.Color("#FFE07A"), violet: new THREE.Color("#B07AFF"), dark: new THREE.Color("#2A2A30"),
};
const tmpC = new THREE.Color();
const BLD_CELL = 26;
const APE_R = 2.6, GRAV = 44, JUMP_V = 23, JUMP2_V = 19, CLIMB_V = 12;

interface Foe {
  on: boolean; id: FoeId; rig: FoeRig; x: number; y: number; z: number; vx: number; vz: number; yaw: number; hp: number; max: number; air: boolean; t: number; cd: number;
  phase: number; flash: number; stun: number; freeze: number; pull: number; tx: number; tz: number; alt: number; dmg: number; wave: number; roof: number; dir: number; burst: number;
}
interface Shot { on: boolean; kind: 0 | 1 | 2 | 3; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; r: number; tx: number; tz: number } // 0 bullet, 1 rocket, 2 shell/lob, 3 boss bomb
interface PShot { on: boolean; g: GauntDef; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; home: Foe | null; lob: boolean; bomb: BombId | null; stuck: Foe | null; fuse: number }
interface Car { on: boolean; kind: CarKind; slot: number; lane: number; s: number; speed: number; x: number; y: number; z: number; yaw: number; state: 0 | 1 | 2 | 3 | 4; vx: number; vy: number; vz: number; spin: number; t: number; crushed: number; tx: number; tz: number; dmgK: number; color: THREE.Color }
interface Truck { on: boolean; mesh: THREE.Mesh; x: number; z: number; lane: number; hp: number; max: number; speed: number; flash: number }
interface Pick { on: boolean; kind: 0 | 1 | 2 | 3 | 4 | 5; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; slot: number } // coin, gem, heart, banana, cell, power
interface Mark { on: boolean; x: number; z: number; t: number; dur: number; r: number; dmg: number; boss: boolean }
interface Collapse { b: Building; t: number; dir: number }

export class Game {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  mode: Mode = "attract"; bot = false; god = false; camHold = false; timeScale = 1; paused = false;
  plan!: StagePlan; city!: City; secI = 0;
  private host: HTMLElement; private opts: GameOptions; private quality: Quality; private pr: number; private gov: FrameGovernor; private lite: boolean;
  private raf = 0; private last = 0; private t = 0; private w = 1; private h = 1; private hudT = 0;
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private scenery: Scenery | null = null; private weather: WeatherFx; private view: CityView | null = null;
  private litMat: THREE.MeshLambertMaterial; private glowMat: THREE.MeshBasicMaterial;
  // buildings
  private grid = new Map<number, number[]>(); private stamp = new Uint32Array(1); private stampN = 1; private bHpMax = new Float32Array(1);
  private active: number[] = []; private activeOn = new Uint8Array(1); private collapses: Collapse[] = [];
  // the silverback
  readonly pos = new THREE.Vector3(); readonly vel = new THREE.Vector3(); yaw = 0; private moveX = 0; private moveY = 0;
  private grounded = true; private jumps = 0; private climb = -1; private slamFall = false; private punchT = 0; private punchCd = 0; private punchSide = 1; private comboN = 0; private comboT = 0; private punchHit = false;
  private slamT = 0; private holding: Car | null = null; private throwT = 0; private roarT = 0; private roarCd = 0; private roarMax = 16; private hurtT = 0; private iT = 0; private downT = 0; private stepT = 0; private phase = 0; private runK = 0;
  hp = 100; hpMax = 100; hearts = 3; heartCap = 3; coins = 0; gems = 0; private ape: ApeId;
  private gaunt: GauntDef; private ammo = 30; private fireHeld = false; private fireCd = 0; private beamOn = false; private beamT: Foe | null = null;
  private bomb: BombId; private bombs: Record<BombId, number>; private stored: Record<PowerId, number>; private powers: { id: PowerId; t: number; dur: number }[] = [];
  private up: Record<UpgradeId, number>; private settings: Settings; private touch: boolean;
  private combo = 0; private comboShowT = 0; private streak = 0; private streakT = 0; private regenT = 0; private stormT = 0;
  // sectors
  private turrets = false; private secKills = 0; private wave = 0; private waveLeft = 0; private spawnQ = 0; private spawnT = 0; private secDone = false; private secStarted = -1; private stageCoins = 0; private secCoins = 0; private guardT = 0;
  private gates: { z: number; mesh: THREE.Mesh; open: number; sector: number }[] = []; private gateTex: THREE.Texture;
  // actors
  private foes: Foe[] = []; private rigPool = new Map<FoeId, FoeRig[]>(); private shots: Shot[] = []; private shotMesh: THREE.InstancedMesh; private rocketMesh: THREE.InstancedMesh;
  private pshots: PShot[] = []; private pshotMesh: THREE.InstancedMesh; private cars: Car[] = []; private trucks: Truck[] = []; private truckGeo: THREE.BufferGeometry;
  private picks: Pick[] = []; private pickMesh: THREE.InstancedMesh[] = []; private marks: Mark[] = []; private markMesh: THREE.InstancedMesh; private beacons: THREE.InstancedMesh;
  private boss: { rig: TitanRig; def: BossDef; hp: number; max: number; x: number; y: number; z: number; yaw: number; t: number; cd: number; move: string; mt: number; rage: boolean; walk: number; atk: number; dead: boolean; deadT: number; stun: number; hurt: number; vx: number; vz: number; ringR: number; ringOn: boolean; ringHit: boolean; beamA: number; beamD: number; mi: number; orbit: number } | null = null;
  // fx
  private sparks: Fx; private puffs: Fx; private rings: Rings; private streaks: Streaks; private debris: Debris;
  private beam: THREE.Mesh; private bossBeam: THREE.Mesh; private arrow: THREE.Mesh; private shield: THREE.Mesh; private heldGlow: THREE.Sprite;
  private rig: ApeRig; private pose: ApePose = { run: 0, phase: 0, air: 0, punch: 0, side: 1, slam: 0, hold: 0, throwT: 0, roar: 0, hurt: 0, down: 0, t: 0, charge: 0 };
  private music = new ThunderMusic(); private live = new LiveSound();
  private cine: { kind: "intro" | "crown" | "boss" | "bossDie" | "clear" | "death" | "gate"; t: number; dur: number; a: THREE.Vector3; b: THREE.Vector3; look: THREE.Vector3; look2: THREE.Vector3 } | null = null;
  private camYaw = 0; private camPitch = 0.34; private camDist = 24; private lookT = 0; private shake = 0; private slowT = 0; private flashT = 0; private nextStageT = 0; private deadT = 0; private outOfHearts = false; private lastHudMode: Mode = "attract";
  private v1 = new THREE.Vector3(); private v2 = new THREE.Vector3(); private v3 = new THREE.Vector3(); private q1 = new THREE.Quaternion(); private e1 = new THREE.Euler(0, 0, 0, "YXZ"); private m4 = new THREE.Matrix4(); private s3 = new THREE.Vector3(1, 1, 1);
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private zero = new THREE.Matrix4().makeScale(0, 0, 0); private yAxis = new THREE.Vector3(0, 1, 0);
  private botT = 0; private botJump = 0; private botHold = 0; private aimX = 0; private aimY = 0; private aimZ = 0; private aimOk = false;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.lite = this.quality === "low" || isPhone();
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement); this.renderer.domElement.className = "tb-canvas"; this.renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    this.gov = new FrameGovernor((s) => { this.renderer.setPixelRatio(this.pr * s); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.5, 3200); this.scene.add(this.camera);
    this.hemi = new THREE.HemisphereLight("#FFFFFF", "#666666", 1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#FFFFFF", 2); this.sun.castShadow = this.renderer.shadowMap.enabled;
    const sc = this.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400; this.sun.shadow.mapSize.set(this.lite ? 1024 : 2048, this.lite ? 1024 : 2048); this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun, this.sun.target);
    this.litMat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    // player state from options
    this.ape = opts.ape; this.gaunt = gauntById(opts.gaunt); this.bomb = opts.bomb; this.bombs = { ...opts.bombs }; this.stored = { ...opts.powers }; this.up = { ...opts.upgrades };
    this.settings = opts.settings; this.touch = opts.touch; this.coins = opts.coins; this.gems = opts.gems;
    this.heartCap = heartsMax(this.up.hearts); this.hearts = clamp(opts.hearts, 1, this.heartCap);
    this.hpMax = Math.round(100 * apeById(this.ape).hp * (1 + this.up.health * 0.12)); this.hp = this.hpMax;
    this.ammo = this.gaunt.ammo; this.roarMax = 16 * (1 - this.up.roar * 0.06);
    // fx
    const puff = puffTex(), glow = glowTex(), spark = sparkTex(), ring = ringTex();
    this.sparks = new Fx(this.scene, glow, this.lite ? 700 : 1400, true);
    this.puffs = new Fx(this.scene, puff, this.lite ? 600 : 1300, false);
    this.rings = new Rings(this.scene, ring, 40); this.streaks = new Streaks(this.scene, 900); this.debris = new Debris(this.scene, this.lite ? 90 : 180, this.lite);
    this.weather = new WeatherFx(this.scene, weatherTextures({ puff, glow, spark }), this.lite ? 260 : 600);
    // shots
    this.shotMesh = new THREE.InstancedMesh(merge([sphere(0.45, "#FFFFFF", 0, 0, 0, 1, 1, 2.6, 6)]), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 160); this.shotMesh.frustumCulled = false; this.scene.add(this.shotMesh);
    this.rocketMesh = new THREE.InstancedMesh(merge([cyl(0.35, 0.35, 2.2, 6, "#E8E8EC", 0, 0, 0, Math.PI / 2, 0, 0), cone(0.35, 0.8, 6, "#FF3A3A", 0, 0, -1.5, -Math.PI / 2, 0, 0), box(1.2, 0.1, 0.5, "#5A5A66", 0, 0, 0.9)]), this.litMat, 60); this.rocketMesh.frustumCulled = false; this.scene.add(this.rocketMesh);
    this.pshotMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.9, 1), new THREE.MeshBasicMaterial({ color: "#FFFFFF", toneMapped: false }), 120); this.pshotMesh.frustumCulled = false; this.scene.add(this.pshotMesh);
    for (let i = 0; i < 160; i++) { this.shots.push({ on: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 0, r: 1, tx: 0, tz: 0 }); this.shotMesh.setMatrixAt(i, this.zero); this.shotMesh.setColorAt(i, COL.red); }
    for (let i = 0; i < 60; i++) this.rocketMesh.setMatrixAt(i, this.zero);
    for (let i = 0; i < 120; i++) { this.pshots.push({ on: false, g: this.gaunt, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, dmg: 0, home: null, lob: false, bomb: null, stuck: null, fuse: 0 }); this.pshotMesh.setMatrixAt(i, this.zero); this.pshotMesh.setColorAt(i, COL.white); }
    // pickups: coin, gem, heart, banana, storm cell, power orb
    const pg = [
      merge([cyl(0.9, 0.9, 0.24, 14, "#FFD23A", 0, 0, 0, Math.PI / 2, 0, 0), cyl(0.62, 0.62, 0.28, 14, "#FFB02A", 0, 0, 0, Math.PI / 2, 0, 0)]),
      merge([cone(0.8, 1.2, 6, "#5AE8FF", 0, 0.6, 0), cone(0.8, 0.7, 6, "#2AA8E8", 0, -0.35, 0, Math.PI, 0, 0)]),
      merge([sphere(0.55, "#FF3A5A", -0.38, 0.25, 0, 1, 1, 0.7, 8), sphere(0.55, "#FF3A5A", 0.38, 0.25, 0, 1, 1, 0.7, 8), cone(0.92, 1.1, 4, "#FF3A5A", 0, -0.45, 0, Math.PI, Math.PI / 4, 0)]),
      merge([cyl(0.28, 0.22, 2.2, 6, "#FFE03A", 0, 0, 0, 0, 0, 0.5), sphere(0.24, "#6A4A1A", -0.55, 1.0, 0, 1, 1, 1, 5)]),
      merge([rbox(0.9, 1.5, 0.9, 0.15, "#2A6AE8", 0, 0, 0), box(0.95, 0.3, 0.95, "#5AE8FF", 0, 0.3, 0), box(0.4, 0.3, 0.4, "#FFFFFF", 0, 0.9, 0)]),
      merge([sphere(0.9, "#B07AFF", 0, 0, 0, 1, 1, 1, 10), torus(1.2, 0.12, "#FFFFFF", 0, 0, 0, Math.PI / 2, 0, 0, 18)]),
    ];
    const caps = [160, 16, 8, 16, 16, 8];
    pg.forEach((g, k) => { const im = new THREE.InstancedMesh(g, k === 5 || k === 1 ? this.glowMat : this.litMat, caps[k]); im.frustumCulled = false; for (let i = 0; i < caps[k]; i++) im.setMatrixAt(i, this.zero); this.pickMesh.push(im); this.scene.add(im); });
    for (let k = 0; k < 6; k++) for (let i = 0; i < caps[k]; i++) this.picks.push({ on: false, kind: k as Pick["kind"], x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, slot: i });
    // warning marks and beacons
    const mt = markTex();
    this.markMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: mt, color: "#FF3A3A", transparent: true, depthWrite: false, toneMapped: false }), 32); this.markMesh.frustumCulled = false; this.scene.add(this.markMesh);
    for (let i = 0; i < 32; i++) { this.marks.push({ on: false, x: 0, z: 0, t: 0, dur: 1, r: 4, dmg: 0, boss: false }); this.markMesh.setMatrixAt(i, this.zero); }
    const bg = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); bg.translate(0, 0.5, 0);
    this.beacons = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: "#FFD23A", transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 16); this.beacons.frustumCulled = false; this.scene.add(this.beacons);
    for (let i = 0; i < 16; i++) this.beacons.setMatrixAt(i, this.zero);
    const beamG = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); beamG.translate(0, 0.5, 0); beamG.rotateX(Math.PI / 2);
    this.beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: "#FF3A5A", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.beam.visible = false; this.beam.frustumCulled = false; this.scene.add(this.beam);
    this.bossBeam = new THREE.Mesh(beamG.clone(), new THREE.MeshBasicMaterial({ color: "#FF2E3A", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.bossBeam.visible = false; this.bossBeam.frustumCulled = false; this.scene.add(this.bossBeam);
    this.arrow = new THREE.Mesh(merge([cone(0.9, 2.2, 4, "#FFD23A", 0, 0, -1.1, -Math.PI / 2, 0, 0), box(0.5, 0.3, 1.4, "#FFD23A", 0, 0, 0.6)]), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, toneMapped: false, depthTest: false }));
    this.arrow.renderOrder = 20; this.arrow.visible = false; this.scene.add(this.arrow);
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), new THREE.MeshBasicMaterial({ color: "#C8D8FF", transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })); this.shield.visible = false; this.scene.add(this.shield);
    this.heldGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#5AE8FF", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.heldGlow.scale.setScalar(3); this.heldGlow.visible = false; this.scene.add(this.heldGlow);
    this.gateTex = this.makeGateTex();
    this.truckGeo = gemTruckGeo();
    this.rig = new ApeRig(apeById(this.ape)); this.scene.add(this.rig.root);
    this.resize();
    window.addEventListener("resize", this.resize);
    this.build(opts.stage, opts.sector, true);
    this.raf = requestAnimationFrame(this.loop);
  }
  private makeGateTex() {
    const c = document.createElement("canvas"); c.width = 64; c.height = 256; const g = c.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,.9)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    g.fillStyle = "rgba(255,255,255,.8)"; for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 64, 3);
    g.fillStyle = "rgba(255,255,255,.5)"; for (let x = 0; x < 64; x += 16) g.fillRect(x, 0, 2, 256);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }

  // ------------------------------------------------------------ public controls
  setApe(id: ApeId) {
    this.ape = id; this.scene.remove(this.rig.root); this.rig.dispose(); this.rig = new ApeRig(apeById(id)); this.scene.add(this.rig.root);
    this.hpMax = Math.round(100 * apeById(id).hp * (1 + this.up.health * 0.12)); this.hp = Math.min(this.hp, this.hpMax) || this.hpMax;
  }
  setGaunt(id: GauntId) { this.gaunt = gauntById(id); this.ammo = this.gaunt.ammo; }
  setBomb(id: BombId) { this.bomb = id; }
  setLoadout(o: { bombs?: Record<BombId, number>; powers?: Record<PowerId, number>; upgrades?: Record<UpgradeId, number>; coins?: number; gems?: number; hearts?: number }) {
    if (o.bombs) this.bombs = { ...o.bombs }; if (o.powers) this.stored = { ...o.powers };
    if (o.upgrades) { this.up = { ...o.upgrades }; this.heartCap = heartsMax(this.up.hearts); this.hpMax = Math.round(100 * apeById(this.ape).hp * (1 + this.up.health * 0.12)); this.roarMax = 16 * (1 - this.up.roar * 0.06); }
    if (o.coins !== undefined) this.coins = o.coins; if (o.gems !== undefined) this.gems = o.gems; if (o.hearts !== undefined) this.hearts = clamp(o.hearts, 1, this.heartCap);
  }
  setSettings(s: Settings) { this.settings = s; }
  setMove(x: number, y: number) { this.moveX = clamp(x, -1, 1); this.moveY = clamp(y, -1, 1); }
  look(dx: number, dy: number) { const k = 0.0042 * this.settings.sens; this.camYaw -= dx * k; this.camPitch = clamp(this.camPitch + dy * k * 0.8, 0.08, 1.05); this.lookT = 2.2; }
  setFire(on: boolean) { this.fireHeld = on; }
  attract(stage: number, sector: number) {
    const same = !this.dirty && this.plan && this.plan.n === stage && this.secI === sector;
    this.mode = "attract"; this.paused = false; this.cine = null; if (!same) this.build(stage, sector, false); this.dirty = false;
    this.music.play({ band: this.plan.region.band, scale: this.plan.region.scale, bpm: this.plan.region.bpm, root: this.plan.region.root, seed: this.plan.seed, heat: 0 });
  }
  play(resumed = false) {
    if (this.mode !== "attract") return;
    this.dirty = true; this.mode = "cine"; this.startIntro(resumed);
  }
  setPaused(p: boolean) { this.paused = p; if (p) { this.music.pause(); this.live.off(); } else { this.music.resume(); this.last = 0; } }
  get busy() { return this.mode !== "play"; }
  private dirty = false;
  /** start the sector again from its gate, with the city around it rebuilt */
  restartSector() {
    if (this.mode !== "play" && this.mode !== "dead") return;
    const sec = this.secI; this.cine = null; this.build(this.plan.n, sec, false); this.mode = "play"; this.startSector(sec, true); this.iT = 2;
  }

  // ------------------------------------------------------------ building the stage
  private clearStage() {
    if (this.view) { this.scene.remove(this.view.group); this.view.dispose(); this.view = null; }
    if (this.scenery) { this.scene.remove(this.scenery.group); this.scenery.dispose(); this.scenery = null; }
    for (const g of this.gates) { this.scene.remove(g.mesh); g.mesh.geometry.dispose(); (g.mesh.material as THREE.Material).dispose(); } this.gates = [];
    for (const f of this.foes) if (f.on) this.freeFoe(f); this.foes.length = 0;
    for (const tr of this.trucks) { this.scene.remove(tr.mesh); (tr.mesh.material as THREE.Material).dispose(); } this.trucks = [];
    if (this.boss) { this.scene.remove(this.boss.rig.root); this.boss.rig.dispose(); this.boss = null; }
    for (const s of this.shots) s.on = false; for (const p of this.pshots) { p.on = false; p.stuck = null; p.home = null; }
    for (const p of this.picks) p.on = false; for (const m of this.marks) m.on = false;
    for (let i = 0; i < 160; i++) this.shotMesh.setMatrixAt(i, this.zero); for (let i = 0; i < 60; i++) this.rocketMesh.setMatrixAt(i, this.zero); for (let i = 0; i < 120; i++) this.pshotMesh.setMatrixAt(i, this.zero);
    for (const im of this.pickMesh) { for (let i = 0; i < im.count; i++) im.setMatrixAt(i, this.zero); im.instanceMatrix.needsUpdate = true; }
    this.cars.length = 0; this.holding = null; this.collapses.length = 0; this.active.length = 0;
    this.sparks.clear(); this.puffs.clear(); this.rings.clear(); this.streaks.clear(); this.debris.clear();
    this.bossBeam.visible = false; this.beam.visible = false;
  }
  private build(stage: number, sector: number, first: boolean) {
    this.clearStage();
    const plan = stagePlan(stage); this.plan = plan;
    sector = clamp(sector, 0, plan.sectors.length - 1);
    const city = buildCity(plan); this.city = city;
    const reg = plan.region, night = plan.night;
    // fog, lights
    const fogC = night && !reg.night ? "#1A2040" : reg.fog;
    this.scene.fog = new THREE.Fog(fogC, reg.fogNear * (plan.twist === "fog" ? 0.5 : 1.2), reg.fogFar * (plan.twist === "fog" ? 0.55 : 1.1));
    this.scene.background = new THREE.Color(fogC);
    this.hemi.color.set(night && !reg.night ? "#8A9AD8" : reg.hemiTop); this.hemi.groundColor.set(reg.hemiBot); this.hemi.intensity = reg.amb * (night && !reg.night ? 0.8 : 1) * 1.15;
    this.sun.color.set(night && !reg.night ? "#9AB0FF" : reg.sun); this.sun.intensity = reg.sunI * (night && !reg.night ? 0.45 : 1);
    this.renderer.toneMappingExposure = night ? 1.15 : 1.05;
    // the city
    this.view = new CityView(city, reg, night, plan.seed, this.lite); this.scene.add(this.view.group);
    this.scenery = new Scenery(reg, city.length, night, plan.twist === "storm", plan.seed, this.lite); this.scene.add(this.scenery.group);
    const wk = plan.twist === "storm" ? "rain" : plan.twist === "fog" ? "mist" : reg.weather;
    this.weather.set(wk, 0, 6, 0);
    // building grid and hp
    const n = city.buildings.length; this.grid.clear(); this.stamp = new Uint32Array(n); this.stampN = 1; this.bHpMax = new Float32Array(n); this.activeOn = new Uint8Array(n);
    for (const b of city.buildings) {
      b.hp = b.segHp * (1.4 + b.max * 0.45) * (b.style === "landmark" ? 1.3 : 1); this.bHpMax[b.i] = b.hp;
      const x0 = Math.floor((b.x - b.w / 2) / BLD_CELL), x1 = Math.floor((b.x + b.w / 2) / BLD_CELL), z0 = Math.floor((b.z - b.d / 2) / BLD_CELL), z1 = Math.floor((b.z + b.d / 2) / BLD_CELL);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const k = this.cellKey(ix, iz); let l = this.grid.get(k); if (!l) { l = []; this.grid.set(k, l); } l.push(b.i); }
      // earlier sectors are already won on a resume: leave their buildings standing
    }
    // gates at the end of every sector but the titan's
    for (let i = 0; i < plan.sectors.length - 1; i++) {
      const s = city.sectors[i]; if (i < sector) continue;
      const tex = this.gateTex.clone(); tex.needsUpdate = true; tex.repeat.set(EDGE / 4, 1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(EDGE * 2, 40), new THREE.MeshBasicMaterial({ map: tex, color: reg.glow, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(0, 20, s.gateZ); this.scene.add(m); this.gates.push({ z: s.gateZ, mesh: m, open: 0, sector: i });
    }
    // the convoy's trucks
    for (let k = 0; k < 8; k++) {
      const m = new THREE.Mesh(this.truckGeo, this.litMat.clone()); m.castShadow = !this.lite; m.visible = false; this.scene.add(m);
      this.trucks.push({ on: false, mesh: m, x: 0, z: 0, lane: 0, hp: 0, max: 1, speed: 0, flash: 0 });
    }
    // traffic
    const nCars = this.lite ? 34 : 60, used = new Map<CarKind, number>(), r = this.rnd(plan.seed + 77);
    for (const k of CAR_KINDS) { const im = this.view.cars.get(k)!; im.count = 48; for (let i = 0; i < 48; i++) im.setMatrixAt(i, this.zero); }
    for (let i = 0; i < nCars; i++) {
      const roll = r(), kind: CarKind = roll < 0.42 ? "sedan" : roll < 0.56 ? "taxi" : roll < 0.7 ? "hatch" : roll < 0.82 ? "van" : roll < 0.92 ? "truck" : "bus";
      const slot = used.get(kind) ?? 0; if (slot >= 48) continue; used.set(kind, slot + 1);
      const col = new THREE.Color(CAR_COLORS[kind][Math.floor(r() * CAR_COLORS[kind].length)]);
      this.view.cars.get(kind)!.setColorAt(slot, col);
      this.cars.push({ on: true, kind, slot, lane: 0, s: 0, speed: 0, x: 0, y: 0, z: 0, yaw: 0, state: 0, vx: 0, vy: 0, vz: 0, spin: 0, t: 0, crushed: 0, tx: 0, tz: 0, dmgK: 1, color: col });
    }
    for (const im of this.view.cars.values()) if (im.instanceColor) im.instanceColor.needsUpdate = true;
    // place the silverback
    this.secI = sector; this.secStarted = -1;
    const s0 = city.sectors[sector];
    this.pos.set(0, 0, sector === 0 ? city.start.z : s0.z0 - 6); this.vel.set(0, 0, 0); this.yaw = 0; this.camYaw = 0; this.camPitch = 0.34;
    for (const c of this.cars) this.respawnCar(c, true);
    this.hp = this.hpMax; this.grounded = true; this.climb = -1; this.downT = 0; this.holding = null; this.roarCd = 0; this.powers.length = 0;
    this.stageCoins = 0; this.pickPowerups();
    this.prewarm();
    this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw;
    if (first) this.opts.onEvent({ type: "toast", text: "", tone: "" });
  }
  private pickPowerups() { /* stored powers come from the save; nothing to place here */ }
  private prewarm() { for (const id of this.plan.sectors[this.plan.sectors.length - 1].foes) { const l = this.rigPool.get(id) ?? []; while (l.length < (id === "drone" || id === "trooper" ? 6 : 2)) l.push(new FoeRig(id, this.foeTint(id), { lit: this.litMat, glow: this.glowMat as unknown as THREE.MeshBasicMaterial })); this.rigPool.set(id, l); } }
  private foeTint(id: FoeId) { const c = this.plan.region.id === "citadel" ? "#3A3A44" : "#4A5462"; return id === "drone" ? "#3A4A5A" : id === "jet" || id === "chopper" ? "#5A6470" : c; }
  private rnd(seed: number) { let s = seed % 2147483647 || 5; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  private cellKey(ix: number, iz: number) { return (ix + 512) * 8192 + (iz + 4096); }

  // ------------------------------------------------------------ cinematics
  private startIntro(resumed: boolean) {
    const p = this.pos, L = this.city.length;
    this.cine = { kind: "intro", t: 0, dur: 4.2, a: new THREE.Vector3(60, 140, p.z - Math.min(L * 0.5, 320)), b: new THREE.Vector3(p.x + 10, p.y + 9, p.z - 20), look: new THREE.Vector3(0, 20, p.z - Math.min(L * 0.6, 380)), look2: new THREE.Vector3(p.x, p.y + 6, p.z) };
    this.roarT = 0; this.yaw = 0; // faces the camera at the end, beating its chest
    const pl = this.plan;
    this.opts.onEvent({ type: "stage", n: pl.n, label: pl.label, region: pl.region.name, codename: pl.codename, twist: pl.twistText, resumed, sector: this.secI, sectors: pl.sectors.map((s) => s.name) });
    if ((pl.n - 1) % 100 === 0 && !pl.endless && this.secI === 0) this.opts.onEvent({ type: "region", name: pl.region.name, blurb: pl.region.blurb });
    sfx("start"); sfx("world", { delay: 0.6 });
    this.music.play({ band: pl.region.band, scale: pl.region.scale, bpm: pl.region.bpm, root: pl.region.root, seed: pl.seed + this.secI * 7, heat: 1 });
  }
  private updateCine(dt: number) {
    const c = this.cine!; c.t += dt; const k = clamp(c.t / c.dur, 0, 1), e = ease(k);
    const cam = this.camera;
    switch (c.kind) {
      case "intro": {
        // a sweep down the boulevard from high over the city to the silverback, which roars at the end
        cam.position.lerpVectors(c.a, c.b, e); cam.position.x += Math.sin(k * Math.PI) * 40;
        this.camLook.lerpVectors(c.look, c.look2, ease(clamp(k * 1.3, 0, 1))); cam.lookAt(this.camLook);
        if (k > 0.62 && this.roarT <= 0 && c.t < c.dur - 0.3) { this.roarT = 1.2; sfx("beat"); sfx("roar", { delay: 0.35 }); this.shake = 0.5; }
        this.setFov(52);
        break;
      }
      case "crown": case "gate": {
        const a = c.t * 0.25; cam.position.set(c.look.x + Math.sin(a) * c.a.x, c.a.y, c.look.z + Math.cos(a) * c.a.x); cam.lookAt(c.look.x, c.look.y, c.look.z); this.setFov(55);
        break;
      }
      case "boss": case "bossDie": {
        const a = c.t * (c.kind === "boss" ? 0.22 : 0.3) + c.a.z; cam.position.set(c.look.x + Math.sin(a) * c.a.x, c.a.y + (c.kind === "boss" ? (1 - e) * 10 : e * 12), c.look.z + Math.cos(a) * c.a.x);
        cam.lookAt(c.look.x, c.look.y + (c.kind === "boss" ? e * 6 : 0), c.look.z); this.setFov(c.kind === "boss" ? 58 - e * 8 : 56);
        break;
      }
      case "clear": {
        // a crane shot rising over the wrecked city around the silverback
        const a = c.t * 0.18 + 0.6, d = 26 + e * 40; cam.position.set(this.pos.x + Math.sin(a) * d, this.pos.y + 6 + e * 46, this.pos.z + Math.cos(a) * d); cam.lookAt(this.pos.x, this.pos.y + 5 + e * 4, this.pos.z); this.setFov(54);
        break;
      }
      case "death": {
        const a = c.t * 0.5; cam.position.set(this.pos.x + Math.sin(a) * 16, this.pos.y + 7 + e * 10, this.pos.z + Math.cos(a) * 16); cam.lookAt(this.pos.x, this.pos.y + 2, this.pos.z); this.setFov(55);
        break;
      }
    }
    this.applyShake(dt);
    if (c.t >= c.dur) this.endCine();
  }
  private endCine() {
    const c = this.cine!; this.cine = null;
    if (c.kind === "intro") { this.mode = "play"; this.camYaw = 0; this.yaw = 0; this.camera.position.set(this.pos.x, this.pos.y + 14, this.pos.z + 26); this.startSector(this.secI, false); }
    else if (c.kind === "boss") { if (this.mode === "cine") this.mode = "play"; }
    else if (c.kind === "bossDie") { this.mode = "clear"; this.cine = { kind: "clear", t: 0, dur: 4.6, a: this.v1.clone(), b: this.v1.clone(), look: this.pos.clone(), look2: this.pos.clone() }; this.roarT = 1.6; sfx("beat"); sfx("roar", { delay: 0.4 }); }
    else if (c.kind === "clear") this.nextStage();
    else if (c.kind === "death") this.afterDeath();
    else if (c.kind === "crown" || c.kind === "gate") { if (this.mode === "cine") this.mode = "play"; }
  }
  private setFov(f: number) { if (Math.abs(this.camera.fov - f) > 0.05) { this.camera.fov = f; this.camera.updateProjectionMatrix(); } }

  // ------------------------------------------------------------ sectors
  private startSector(i: number, announce = true) {
    this.secI = i; this.secStarted = i; this.secDone = false; this.turrets = false; this.secKills = 0; this.wave = 0; this.waveLeft = 0; this.spawnQ = 0; this.spawnT = 1.2; this.secCoins = 0; this.guardT = 0;
    const sp = this.plan.sectors[i], area = this.city.sectors[i];
    for (const tr of this.trucks) { tr.on = false; tr.mesh.visible = false; }
    if (sp.kind === "convoy") {
      const lanes = [-6.6, -2.4, 2.4, 6.6, -(EDGE * 0.5), EDGE * 0.5];
      for (let k = 0; k < sp.trucks && k < this.trucks.length; k++) { const tr = this.trucks[k]; tr.on = true; tr.mesh.visible = true; tr.x = lanes[k % lanes.length]; tr.z = area.z0 - 40 - k * 22; tr.hp = tr.max = Math.round(420 * this.plan.hpMul); tr.speed = 7.5 + (k % 3); tr.flash = 0; }
    }
    if (sp.kind === "boss") this.spawnBoss();
    if (sp.kind === "army" || sp.kind === "crown" || sp.kind === "siege") this.nextWave();
    this.music.play({ band: this.plan.region.band, scale: this.plan.region.scale, bpm: this.plan.region.bpm, root: this.plan.region.root, seed: this.plan.seed + i * 7, heat: sp.kind === "boss" ? 3 : sp.kind === "army" || sp.kind === "siege" ? 2 : 1 });
    void announce; this.opts.onEvent({ type: "sector", i, n: this.plan.sectors.length, kind: sp.kind, name: sp.name, hint: this.hint(sp.kind) });
    void area;
  }
  private hint(k: SectorKind) {
    switch (k) {
      case "rampage": return `Wreck ${this.plan.sectors[this.secI].target} buildings`;
      case "army": return "Beat every wave of the robot army";
      case "crown": return "Topple the crowned landmarks";
      case "convoy": return "Stop the gem trucks before they escape";
      case "siege": return "Smash the robot shield towers";
      case "boss": return `Defeat ${BOSSES[this.plan.boss].name}`;
    }
  }
  private nextWave() {
    const sp = this.plan.sectors[this.secI]; if (this.wave >= sp.waves) return;
    this.wave++; this.spawnQ = sp.perWave + (this.wave === sp.waves ? 2 : 0); this.waveLeft = this.spawnQ; this.spawnT = 0.6;
    sfx("horn"); if (sp.waves > 1) this.opts.onEvent({ type: "wave", n: this.wave, of: sp.waves });
  }
  private objective(): { text: string; p: number } {
    const sp = this.plan.sectors[this.secI];
    switch (sp.kind) {
      case "rampage": return { text: `Wreck buildings · ${Math.min(this.secKills, sp.target)}/${sp.target}`, p: this.secKills / sp.target };
      case "army": return { text: `Beat the army · Wave ${this.wave}/${sp.waves}`, p: (this.wave - 1 + (this.spawnQ + this.waveLeft === 0 ? 1 : 1 - (this.waveLeft) / Math.max(1, sp.perWave + 2))) / sp.waves };
      case "crown": { const left = this.city.buildings.filter((b) => b.crown && b.sector === this.secI && !b.dead).length; return { text: `Topple the crowned landmarks · ${sp.crowns - left}/${sp.crowns}`, p: (sp.crowns - left) / sp.crowns }; }
      case "convoy": { const left = this.trucks.filter((t) => t.on).length; return { text: `Stop the gem trucks · ${sp.trucks - left}/${sp.trucks}`, p: (sp.trucks - left) / sp.trucks }; }
      case "siege": { const left = this.city.buildings.filter((b) => b.gen && b.sector === this.secI && !b.dead).length, tot = this.city.buildings.filter((b) => b.gen && b.sector === this.secI).length; return { text: `Smash the shield towers · ${tot - left}/${tot}`, p: tot ? (tot - left) / tot : 1 }; }
      case "boss": return { text: this.boss ? `Defeat ${this.boss.def.name}` : "Titan down!", p: this.boss ? 1 - this.boss.hp / this.boss.max : 1 };
    }
  }
  private checkSector() {
    if (this.secDone || this.mode !== "play") return;
    const sp = this.plan.sectors[this.secI];
    let done = false;
    switch (sp.kind) {
      case "rampage": done = this.secKills >= sp.target; break;
      case "army": done = this.wave >= sp.waves && this.spawnQ === 0 && this.waveLeft <= 0; if (!done && this.spawnQ === 0 && this.waveLeft <= 0 && this.wave < sp.waves) this.nextWave(); break;
      case "crown": done = !this.city.buildings.some((b) => b.crown && b.sector === this.secI && !b.dead); break;
      case "convoy": done = !this.trucks.some((t) => t.on); break;
      case "siege": done = !this.city.buildings.some((b) => b.gen && b.sector === this.secI && !b.dead); break;
      case "boss": done = false; break;
    }
    if (done) this.clearSector();
  }
  private clearSector() {
    this.secDone = true;
    const sp = this.plan.sectors[this.secI], bonus = Math.round(60 + this.plan.n * 1.5 + this.secI * 20);
    this.addCoins(bonus); this.secCoins += bonus;
    // the leftover army retreats in a burst of sparks
    for (const f of this.foes) if (f.on) this.killFoe(f, false);
    this.spawnQ = 0; this.waveLeft = 0;
    const g = this.gates.find((x) => x.sector === this.secI);
    if (g) { g.open = 0.001; sfx("gate", { delay: 0.3 }); }
    sfx("sector");
    this.opts.onEvent({ type: "sectorClear", name: sp.name, coins: bonus });
    this.opts.onCheckpoint(this.plan.n, this.secI + 1);
    this.hearts = Math.max(this.hearts, 1);
    this.music.play({ band: this.plan.region.band, scale: this.plan.region.scale, bpm: this.plan.region.bpm, root: this.plan.region.root, seed: this.plan.seed + this.secI * 7, heat: 1 });
    if (g && !this.bot) { this.mode = "cine"; this.cine = { kind: "gate", t: 0, dur: 1.8, a: this.v1.set(36, this.pos.y + 22, 0).clone(), b: this.v1.clone(), look: new THREE.Vector3(this.pos.x * 0.5, 14, g.z), look2: this.v2.clone() }; }
  }

  // ------------------------------------------------------------ the loop
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt0 = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016; this.last = now;
    if (this.paused) { this.renderer.render(this.scene, this.camera); return; }
    this.frame(dt0);
  };
  /** stop the animation loop: the art and clip scripts step the game themselves */
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  frame(dt0: number) {
    let ts = this.timeScale;
    if (this.slowT > 0) { this.slowT -= dt0; ts *= 0.3; }
    const warp = this.hasPower("slowmo");
    if (warp) ts *= 0.45;
    const dt = dt0 * ts, pdt = warp ? dt0 * 0.9 : dt;
    this.t += dt;
    if (this.mode === "play" || this.mode === "dead") this.updatePlay(pdt, dt);
    else if (this.mode === "attract") this.updateAttract(dt);
    else if (this.mode === "clear" || this.mode === "cine") this.updateIdleWorld(dt);
    this.updateWorld(dt, dt0);
    if (this.cine) this.updateCine(dt0);
    else if (this.mode === "play" || this.mode === "dead") this.updateCamera(pdt);
    this.updateRig(pdt);
    this.scenery?.update(this.t, dt, this.camera.position);
    this.weather.update(dt, this.t, this.camera.position.x, Math.max(6, this.camera.position.y - 10), this.camera.position.z);
    const sd = this.plan.region.sunDir;
    this.sun.position.set(this.pos.x + sd[0] * 160, this.pos.y + Math.max(0.35, sd[1]) * 160, this.pos.z + sd[2] * 160); this.sun.target.position.set(this.pos.x, this.pos.y, this.pos.z - 20);
    const rotor = this.nearRotor();
    this.live.update(this.mode === "play", Math.hypot(this.vel.x, this.vel.z), this.beamOn, rotor);
    this.hudT -= dt0; if (this.hudT <= 0 || this.mode !== this.lastHudMode) { this.hudT = 0.08; this.lastHudMode = this.mode; this.pushHud(); }
    this.renderer.render(this.scene, this.camera);
  }
  resize = () => {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; this.w = w; this.h = h;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    POINT_SCALE.value = (h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  };
  private nearRotor() { let r = 0; for (const f of this.foes) if (f.on && f.id === "chopper") { const d = Math.hypot(f.x - this.pos.x, f.z - this.pos.z); r = Math.max(r, 1 - d / 90); } if (this.boss && this.boss.def.id === "gunship" && !this.boss.dead) r = Math.max(r, 1 - Math.hypot(this.boss.x - this.pos.x, this.boss.z - this.pos.z) / 120); return r; }

  private updateAttract(dt: number) {
    const a = this.t * 0.14;
    this.camera.position.set(this.pos.x + Math.sin(a) * 30, this.pos.y + 12 + Math.sin(this.t * 0.3) * 2, this.pos.z + Math.cos(a) * 30);
    this.camera.lookAt(this.pos.x, this.pos.y + 7, this.pos.z);
    this.setFov(52);
    this.yaw = damp(this.yaw, Math.atan2(this.camera.position.x - this.pos.x, this.camera.position.z - this.pos.z) + Math.PI, 1.5, dt);
    if (this.roarT <= 0 && Math.sin(this.t * 0.5) > 0.995) this.roarT = 1.2;
    this.updateTraffic(dt); this.roarT = Math.max(0, this.roarT - dt);
  }
  private updateIdleWorld(dt: number) {
    this.roarT = Math.max(0, this.roarT - dt); this.throwT = Math.max(0, this.throwT - dt);
    this.updateTraffic(dt); this.updateBuildings(dt); this.updatePicks(dt, false);
    const b = this.boss;
    if (b && b.dead) this.updateBoss(dt);
    else if (b) { b.t += dt; const s = this.tst; s.walk = 0; s.atk = 0.5 + Math.sin(b.t * 2.4) * 0.5; s.hurt = 0; s.dead = 0; s.t = b.t; s.look = 0; b.rig.root.position.set(b.x, b.y, b.z); b.rig.root.rotation.y = b.yaw; b.rig.animate(s, dt); }
  }
  private tst: TitanState = { walk: 0, atk: 0, hurt: 0, dead: 0, t: 0, look: 0 };

  // ------------------------------------------------------------ play
  private updatePlay(pdt: number, dt: number) {
    if (this.bot) this.updateBot(pdt);
    this.updateApe(pdt);
    this.updateGauntlet(pdt);
    this.updatePowers(pdt);
    this.updateBuildings(dt);
    this.updateTraffic(dt);
    this.updateTrucks(dt);
    this.updateFoes(dt);
    this.updateShots(dt);
    this.updatePShots(dt);
    this.updateMarks(dt);
    if (this.boss) this.updateBoss(dt);
    this.updatePicks(pdt, true);
    this.updateSpawns(dt);
    this.updateGates(dt);
    this.checkSector();
    if (this.comboShowT > 0) { this.comboShowT -= pdt; if (this.comboShowT <= 0) this.combo = 0; }
    if (this.streakT > 0) { this.streakT -= pdt; if (this.streakT <= 0) this.streak = 0; }
    if (this.mode === "play") { this.regenT += pdt; if (this.hurtT <= 0 && this.regenT > 4 && this.hp < this.hpMax) this.hp = Math.min(this.hpMax, this.hp + pdt * 3); }
    this.hurtT = Math.max(0, this.hurtT - pdt); this.iT = Math.max(0, this.iT - pdt);
    if (this.mode === "dead") { this.deadT -= pdt; }
  }
  private scaleK() { return this.hasPower("titan") ? 1.35 : 1; }
  private dmgK() { return apeById(this.ape).power * (1 + this.up.power * 0.1) * (this.hasPower("rage") ? 2 : 1) * (this.hasPower("titan") ? 1.5 : 1) * (this.roarBuffT > 0 ? 1.5 : 1); }
  private roarBuffT = 0;

  private updateApe(dt: number) {
    const p = this.pos, v = this.vel, sk = this.scaleK();
    if (this.mode === "dead") { v.x = damp(v.x, 0, 4, dt); v.z = damp(v.z, 0, 4, dt); this.downT = Math.min(1, this.downT + dt * 2); this.applyGravity(dt); return; }
    this.downT = Math.max(0, this.downT - dt * 3);
    this.roarCd = Math.max(0, this.roarCd - dt); this.roarBuffT = Math.max(0, this.roarBuffT - dt);
    // input → camera-relative wish direction
    const mx = this.moveX, my = this.moveY, mag = Math.min(1, Math.hypot(mx, my));
    const cy = this.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
    let wx = (fx * my + rx * mx), wz = (fz * my + rz * mx); const wl = Math.hypot(wx, wz) || 1; wx /= wl; wz /= wl;
    const speed = 15 * apeById(this.ape).speed * (1 + this.up.speed * 0.04) * (this.holding ? 0.8 : 1) * (this.roarT > 0 || this.punchT > 0.12 ? 0.25 : 1) * (sk > 1 ? 1.1 : 1);
    if (this.climb >= 0) {
      // climbing a building: up the wall while pushing into it
      const b = this.city.buildings[this.climb], h = this.bHeight(b);
      v.x = 0; v.z = 0; v.y = CLIMB_V;
      if (b.dead || mag < 0.2) { this.climb = -1; v.y = 4; }
      else if (p.y >= h - 0.2) { this.climb = -1; p.y = h; v.y = 6; const nx = clamp(b.x - p.x, -1, 1), nz = clamp(b.z - p.z, -1, 1); p.x += nx * 2.4; p.z += nz * 2.4; sfx("climb"); }
      this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.35; sfx("climb", { gain: 0.6, pan: this.panOf(p.x, p.z) }); this.puffs.burst(p.x, p.y, p.z, 2, 2, 0.8, 2.5, COL.dust); }
      p.y += v.y * dt;
    } else {
      const acc = this.grounded ? 10 : 3.5;
      v.x = damp(v.x, wx * speed * mag, acc, dt); v.z = damp(v.z, wz * speed * mag, acc, dt);
      if (mag > 0.1 && this.punchT <= 0 && this.roarT <= 0) this.yaw = this.yaw + angDiff(this.yaw, Math.atan2(-wx, -wz)) * (1 - Math.exp(-10 * dt));
      this.applyGravity(dt);
      p.x += v.x * dt; p.z += v.z * dt;
    }
    // stay on the map and before closed gates
    const g = this.gates.find((x) => x.open === 0);
    const minZ = g ? g.z + 3 : -this.city.length + 6;
    if (p.z < minZ) { p.z = minZ; v.z = Math.max(0, v.z); if (g && Math.random() < 0.05) { sfx("shield_hit", { gap: 0.6 }); this.rings.add(p.x, p.y + 4, g.z, 1, 6, 0.4, tmpC.set(this.plan.region.glow)); } }
    p.x = clamp(p.x, -EDGE + 3, EDGE - 3); p.z = Math.min(p.z, 46);
    // buildings: stand on roofs, slide along walls, climb when pushing into one
    this.collideBuildings(wx * mag, wz * mag);
    // props get knocked over, parked and driving cars get crushed
    this.trample();
    // the titan is solid
    if (this.boss && !this.boss.dead) { const b = this.boss, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), rr = b.rig.radius * b.def.size + APE_R; if (d < rr && p.y < b.y + b.rig.height) { p.x = b.x + (dx / (d || 1)) * rr; p.z = b.z + (dz / (d || 1)) * rr; } }
    // footsteps
    const sp = Math.hypot(v.x, v.z); this.runK = damp(this.runK, clamp(sp / 12, 0, 1), 8, dt);
    this.phase += dt * (3 + sp * 0.42);
    if (this.grounded && sp > 3) { this.stepT -= dt * sp / 10; if (this.stepT <= 0) { this.stepT = 0.42; sfx("step", { pan: 0, rate: 0.9 + Math.random() * 0.2, gap: 0.15 }); this.shake = Math.max(this.shake, 0.08 * sk); this.puffs.burst(p.x, p.y + 0.4, p.z, 2, 3, 0.7, 2.6 * sk, COL.dust, { up: 1 }); } }
    // timers
    if (this.punchT > 0) {
      const t0 = this.punchT; this.punchT -= dt * (this.hasPower("rage") ? 1.4 : 1);
      if (!this.punchHit && t0 > 0.16 && this.punchT <= 0.16) { this.punchHit = true; this.doPunch(); }
    }
    this.punchCd = Math.max(0, this.punchCd - dt); this.comboT = Math.max(0, this.comboT - dt); if (this.comboT <= 0) this.comboN = 0;
    if (this.throwT > 0) this.throwT -= dt;
    if (this.slamT > 0) this.slamT -= dt;
    if (this.roarT > 0) { const r0 = this.roarT; this.roarT -= dt; if (r0 > 0.35 && this.roarT <= 0.35 && this.mode === "play") this.roarBlast(); }
    if (this.holding) this.placeHeld();
  }
  private applyGravity(dt: number) {
    const p = this.pos, v = this.vel;
    v.y -= GRAV * dt * (this.slamFall ? 1.6 : 1); p.y += v.y * dt;
    const gh = this.groundAt(p.x, p.z, p.y);
    if (p.y <= gh) {
      if (!this.grounded) this.onLand(-v.y, gh);
      p.y = gh; v.y = 0; this.grounded = true; this.jumps = 0;
    } else if (p.y > gh + 0.3) this.grounded = false;
  }
  private onLand(speed: number, gh: number) {
    const p = this.pos, sk = this.scaleK();
    if (this.slamFall) { this.slamFall = false; this.slamBlast(gh); return; }
    if (speed > 12) { sfx("land", { gain: clamp(speed / 30, 0.4, 1) }); this.shake = Math.max(this.shake, clamp(speed / 40, 0.2, 0.7) * sk); this.puffs.burst(p.x, p.y + 0.5, p.z, 10, 8, 1.1, 4 * sk, COL.dust, { up: 2 }); this.rings.add(p.x, gh + 0.3, p.z, 1, 8 * sk, 0.5, COL.dust, true); }
  }
  /** the height of the ground or roof under a point (only roofs the silverback is above) */
  private groundAt(x: number, z: number, y: number) {
    let g = 0;
    this.nearBuildings(x, z, 1, (b) => {
      if (b.dead || b.collapse > 0) return;
      if (Math.abs(x - b.x) < b.w / 2 + 0.4 && Math.abs(z - b.z) < b.d / 2 + 0.4) { const h = this.bHeight(b); if (y >= h - 1.2 && h > g) g = h; }
    });
    return g;
  }
  private bHeight(b: Building) { return b.style === "landmark" ? b.segs * SEG * 1.0 : b.style === "gen" ? 16 : b.segs * SEG + (b.style === "house" ? 0 : 0.4); }
  private nearBuildings(x: number, z: number, r: number, cb: (b: Building) => void) {
    const n = ++this.stampN; const x0 = Math.floor((x - r) / BLD_CELL), x1 = Math.floor((x + r) / BLD_CELL), z0 = Math.floor((z - r) / BLD_CELL), z1 = Math.floor((z + r) / BLD_CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(this.cellKey(ix, iz)); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const i = l[k]; if (this.stamp[i] === n) continue; this.stamp[i] = n; cb(this.city.buildings[i]); }
    }
  }
  private collideBuildings(wx: number, wz: number) {
    const p = this.pos, R = APE_R * this.scaleK();
    this.nearBuildings(p.x, p.z, R + 2, (b) => {
      if (b.dead || b.collapse > 0) return;
      const h = this.bHeight(b); if (p.y >= h - 1.0) return;
      const hw = b.w / 2 + R, hd = b.d / 2 + R, dx = p.x - b.x, dz = p.z - b.z;
      if (Math.abs(dx) >= hw || Math.abs(dz) >= hd) return;
      const px = hw - Math.abs(dx), pz = hd - Math.abs(dz);
      let nx = 0, nz = 0;
      if (px < pz) { nx = Math.sign(dx) || 1; p.x = b.x + nx * hw; this.vel.x = 0; } else { nz = Math.sign(dz) || 1; p.z = b.z + nz * hd; this.vel.z = 0; }
      // pushing into the wall: climb it (not landmarks' smooth towers or shield towers, and not while carrying)
      if (this.climb < 0 && !this.holding && b.style !== "gen" && wx * nx + wz * nz < -0.6 && h - p.y < 70 && this.punchT <= 0) { this.climb = b.i; this.yaw = Math.atan2(nx, nz); this.grounded = false; this.vel.y = CLIMB_V; }
    });
  }
  private trample() {
    const p = this.pos, R = APE_R * this.scaleK() + 1.2, sp = Math.hypot(this.vel.x, this.vel.z);
    if (p.y > 3) return;
    if (sp > 3) {
      const props = this.city.props;
      for (let i = 0; i < props.length; i++) {
        const pr = props[i]; if (!pr.alive) continue;
        const dx = pr.x - p.x, dz = pr.z - p.z; if (dx * dx + dz * dz > R * R) continue;
        this.breakProp(i);
      }
    }
    for (const c of this.cars) {
      if (!c.on || (c.state !== 0 && c.state !== 4) || c.crushed > 0) continue;
      const dx = c.x - p.x, dz = c.z - p.z, rr = R + CAR_SIZE[c.kind].l * 0.25; if (dx * dx + dz * dz > rr * rr) continue;
      if (c.kind === "bus" || c.kind === "truck") { if (sp > 6) this.flingCar(c, -dx, -dz, 0.6); continue; }
      c.crushed = 1; c.state = 4; c.t = 8; sfx("car_crush", { pan: this.panOf(c.x, c.z) }); this.debris.burst(1, c.x, 0.8, c.z, 4, 5, c.color); this.sparks.burst(c.x, 1, c.z, 6, 5, 0.4, 0.6, COL.spark);
      this.addCoinsAt(c.x, 1, c.z, 2); this.opts.onTotals({ cars: 1 }); this.addCombo(1);
    }
  }
  private breakProp(i: number) {
    const pr = this.city.props[i]; pr.alive = false; this.view?.hideProp(i);
    const tall = pr.kind === "tree" || pr.kind === "palm" || pr.kind === "pine" || pr.kind === "billboard" || pr.kind === "lamp" || pr.kind === "light" || pr.kind === "lantern";
    this.debris.burst(pr.kind === "crate" ? 1 : tall ? 1 : 2, pr.x, 1.5, pr.z, pr.kind === "crate" ? 8 : 5, 6, tmpC.set(pr.kind === "tree" || pr.kind === "palm" || pr.kind === "pine" ? "#5AA84A" : pr.kind === "crate" ? "#3A6AE8" : "#8A8A90"), 1);
    if (pr.kind === "crate") { sfx("crate", { pan: this.panOf(pr.x, pr.z) }); const roll = Math.random(); this.spawnPick(roll < 0.3 ? 3 : roll < 0.55 ? 4 : roll < 0.65 ? 5 : roll < 0.7 ? 2 : 1, pr.x, 2, pr.z); this.addCoinsAt(pr.x, 2, pr.z, 6); }
    else { sfx(tall ? "debris" : "car_hit", { gain: 0.5, pan: this.panOf(pr.x, pr.z), gap: 0.08 }); if (Math.random() < 0.35) this.addCoinsAt(pr.x, 1.5, pr.z, 1); }
  }

  // ------------------------------------------------------------ moves
  jump() {
    if (this.mode !== "play") return;
    if (this.climb >= 0) { const b = this.city.buildings[this.climb]; this.climb = -1; const dx = this.pos.x - b.x, dz = this.pos.z - b.z, d = Math.hypot(dx, dz) || 1; this.vel.set(dx / d * 14, JUMP_V * 0.8, dz / d * 14); this.yaw = Math.atan2(-dx, -dz) + Math.PI; sfx("jump"); return; }
    if (this.grounded) { this.vel.y = JUMP_V; this.grounded = false; this.jumps = 1; sfx("jump"); this.puffs.burst(this.pos.x, this.pos.y + 0.5, this.pos.z, 8, 6, 0.8, 3, COL.dust, { up: 2 }); }
    else if (this.jumps < 2) { this.vel.y = JUMP2_V; this.jumps = 2; sfx("double"); this.rings.add(this.pos.x, this.pos.y + 1, this.pos.z, 1, 6, 0.35, COL.white, true); }
  }
  /** SMASH: a punch (combo of four, the fourth a double-fisted slam); in the air, dive into a ground slam */
  smash() {
    if (this.mode !== "play" || this.roarT > 0) return;
    if (this.holding) { this.throwHeld(); return; }
    if (!this.grounded && this.climb < 0 && this.pos.y - this.groundAt(this.pos.x, this.pos.z, this.pos.y) > 3) { if (!this.slamFall) { this.slamFall = true; this.vel.y = Math.min(this.vel.y, -30); this.slamT = 0.6; sfx("punch"); } return; }
    if (this.punchCd > 0) return;
    this.comboN = (this.comboN % 4) + 1; this.comboT = 0.75;
    const big = this.comboN === 4;
    this.punchT = big ? 0.42 : 0.3; this.punchCd = big ? 0.36 : 0.2; this.punchHit = false; this.punchSide = big ? 0 : this.comboN % 2 ? 1 : -1;
    if (big) this.slamT = 0.42;
    // turn to the nearest thing worth hitting
    this.faceTarget(14);
    sfx("punch", { rate: 0.9 + Math.random() * 0.2 });
  }
  private faceTarget(r: number) {
    const p = this.pos; let best = r * r, tx = 0, tz = 0, ok = false;
    for (const f of this.foes) { if (!f.on || f.air) continue; const dx = f.x - p.x, dz = f.z - p.z, d = dx * dx + dz * dz; if (d < best) { best = d; tx = dx; tz = dz; ok = true; } }
    if (this.boss && !this.boss.dead && this.boss.y < 12) { const dx = this.boss.x - p.x, dz = this.boss.z - p.z, d = Math.max(0, Math.hypot(dx, dz) - this.boss.rig.radius); if (d * d < best) { best = d * d; tx = dx; tz = dz; ok = true; } }
    if (!ok) this.nearBuildings(p.x, p.z, 10, (b) => { if (b.dead || b.collapse > 0) return; const cx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2), cz = clamp(p.z, b.z - b.d / 2, b.z + b.d / 2), dx = cx - p.x, dz = cz - p.z, d = dx * dx + dz * dz; if (d < Math.min(best, 64)) { best = d; tx = dx; tz = dz; ok = true; } });
    if (ok && (tx || tz)) this.yaw = Math.atan2(-tx, -tz);
  }
  private doPunch() {
    const big = this.comboN === 4, sk = this.scaleK(), p = this.pos;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const reach = (big ? 4 : 5) * sk, cx = p.x + fx * reach, cz = p.z + fz * reach, cyy = p.y + 4 * sk, R = (big ? 7.5 * (1 + this.up.smash * 0.08) : 4.2) * sk;
    const dmg = 85 * this.dmgK() * (big ? 1.9 : 1);
    let hit = false;
    // buildings
    this.nearBuildings(cx, cz, R + 2, (b) => {
      if (b.dead || b.collapse > 0) return;
      const nx = clamp(cx, b.x - b.w / 2, b.x + b.w / 2), nz = clamp(cz, b.z - b.d / 2, b.z + b.d / 2);
      if ((nx - cx) ** 2 + (nz - cz) ** 2 > R * R) return;
      if (p.y > this.bHeight(b) + 2) return;
      this.hitBuilding(b, dmg * (b.style === "gen" ? 0.8 : 1), nx, Math.min(cyy, this.bHeight(b) - 1), nz); hit = true;
    });
    // foes, cars, trucks, crates, the titan
    for (const f of this.foes) { if (!f.on) continue; const dy = f.y - p.y; if (dy > 9 * sk) continue; const dx = f.x - cx, dz = f.z - cz; if (dx * dx + dz * dz > (R + f.rig.radius) ** 2) continue; this.hitFoe(f, dmg * 1.2, fx * 14, fz * 14); hit = true; }
    for (const c of this.cars) { if (!c.on || c.state === 1 || c.state === 2) continue; const dx = c.x - cx, dz = c.z - cz; if (dx * dx + dz * dz > (R + 2) ** 2) continue; this.flingCar(c, fx, fz, big ? 1.4 : 1); hit = true; }
    for (const tr of this.trucks) { if (!tr.on) continue; const dx = tr.x - cx, dz = tr.z - cz; if (dx * dx + dz * dz > (R + 4) ** 2) continue; this.hitTruck(tr, dmg); hit = true; }
    const props = this.city.props; for (let i = 0; i < props.length; i++) { const pr = props[i]; if (!pr.alive) continue; const dx = pr.x - cx, dz = pr.z - cz; if (dx * dx + dz * dz < (R + 1) * (R + 1)) { this.breakProp(i); hit = true; } }
    if (this.boss && !this.boss.dead) { const b = this.boss, d = Math.hypot(b.x - cx, b.z - cz) - b.rig.radius * b.def.size; if (d < R && b.y < p.y + 12) { this.hitBoss(dmg * 1.1, cx, cyy, cz); hit = true; } }
    if (big) { this.rings.add(cx, p.y + 0.4, cz, 1, R * 1.4, 0.5, COL.white, true); this.puffs.burst(cx, p.y + 1, cz, 14, 10, 1.2, 5, COL.dust, { up: 2 }); sfx("slam", { gain: 0.8 }); this.shake = Math.max(this.shake, 0.6); }
    if (hit) { sfx("punch_hit", { pan: 0, rate: big ? 0.8 : 1 }); this.shake = Math.max(this.shake, big ? 0.55 : 0.3); this.sparks.burst(cx, cyy, cz, big ? 14 : 8, 8, 0.35, 0.9, COL.spark); }
  }
  private slamBlast(gh: number) {
    const p = this.pos, sk = this.scaleK(), R = 12 * (1 + this.up.smash * 0.08) * sk, dmg = 150 * this.dmgK();
    sfx("slam"); this.shake = 1; this.slowT = Math.max(this.slowT, 0.12);
    this.rings.add(p.x, gh + 0.3, p.z, 1, R * 1.3, 0.6, COL.white, true); this.rings.add(p.x, gh + 0.3, p.z, 1, R, 0.4, tmpC.set(apeById(this.ape).glow), true);
    this.puffs.burst(p.x, gh + 1, p.z, 26, 14, 1.6, 6, COL.dust, { up: 3 }); this.debris.burst(2, p.x, gh + 1, p.z, 10, 12, COL.dust);
    this.nearBuildings(p.x, p.z, R + 4, (b) => {
      if (b.dead || b.collapse > 0) return;
      const nx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2), nz = clamp(p.z, b.z - b.d / 2, b.z + b.d / 2), d = Math.hypot(nx - p.x, nz - p.z);
      if (d > R) return;
      const on = Math.abs(gh - this.bHeight(b)) < 0.6 && d < 0.5; // slammed down on its roof
      this.hitBuilding(b, dmg * (on ? 2.6 : 1 - d / R * 0.5), nx, Math.min(gh + 2, this.bHeight(b) - 1), nz);
    });
    for (const f of this.foes) { if (!f.on) continue; const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz); if (d > R + f.rig.radius || f.y > gh + 10) continue; this.hitFoe(f, dmg * (1 - d / (R * 2)), dx / (d || 1) * 18, dz / (d || 1) * 18); f.stun = Math.max(f.stun, 1); }
    for (const c of this.cars) { if (!c.on || c.state === 1 || c.state === 2) continue; const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); if (d < R) this.flingCar(c, dx / (d || 1), dz / (d || 1), 1.2); }
    for (const tr of this.trucks) { if (tr.on && Math.hypot(tr.x - p.x, tr.z - p.z) < R + 3) this.hitTruck(tr, dmg); }
    if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - p.x, this.boss.z - p.z) - this.boss.rig.radius < R && this.boss.y < gh + 14) this.hitBoss(dmg * 1.3, this.boss.x, gh + 4, this.boss.z);
  }
  /** GRAB / THROW: pick up the nearest car, bus or truck, or throw the one you hold */
  grab() {
    if (this.mode !== "play" || this.roarT > 0) return;
    if (this.holding) { this.throwHeld(); return; }
    const p = this.pos, R = 9 * this.scaleK(); let best: Car | null = null, bd = R * R;
    for (const c of this.cars) { if (!c.on || c.state === 1 || c.state === 2) continue; const dx = c.x - p.x, dz = c.z - p.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = c; } }
    if (!best) { this.opts.onEvent({ type: "toast", text: "Get closer to a car to grab it", tone: "" }); sfx("dry"); return; }
    best.state = 1; best.crushed = 0; this.holding = best; sfx("grab"); this.climb = -1;
    this.faceTarget(30);
  }
  private placeHeld() {
    const c = this.holding!; this.rig.hand.getWorldPosition(this.v1);
    c.x = this.v1.x; c.y = this.v1.y; c.z = this.v1.z; c.yaw = this.yaw + Math.PI / 2;
  }
  private throwHeld() {
    const c = this.holding!; this.holding = null; this.throwT = 0.35;
    this.findAim(110, true);
    const sx = c.x, sy = c.y, sz = c.z;
    let tx: number, ty: number, tz: number;
    if (this.aimOk) { tx = this.aimX; ty = this.aimY; tz = this.aimZ; this.yaw = Math.atan2(-(tx - this.pos.x), -(tz - this.pos.z)); }
    else { tx = this.pos.x - Math.sin(this.yaw) * 40; tz = this.pos.z - Math.cos(this.yaw) * 40; ty = 1; }
    const d = Math.hypot(tx - sx, tz - sz), T = clamp(d / 55, 0.35, 1.6);
    c.vx = (tx - sx) / T; c.vz = (tz - sz) / T; c.vy = (ty - sy + 0.5 * 30 * T * T) / T; c.state = 2; c.t = 0; c.spin = 3 + Math.random() * 3; c.tx = tx; c.tz = tz;
    c.dmgK = 1 + this.up.throw * 0.12;
    sfx("throw"); this.addCombo(0);
  }
  /** pick the best target for throws and shots: air units first, then the titan, then the army, then buildings in front */
  private findAim(range: number, preferAir: boolean) {
    const p = this.pos, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let best = Infinity; this.aimOk = false;
    const consider = (x: number, y: number, z: number, w: number) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > range) return;
      const front = (dx * fx + dz * fz) / (d || 1);
      const score = d * (1.6 - front) * w;
      if (score < best) { best = score; this.aimX = x; this.aimY = y; this.aimZ = z; this.aimOk = true; }
    };
    if (this.boss && !this.boss.dead) consider(this.boss.x, this.boss.y + this.boss.rig.height * 0.5, this.boss.z, 0.5);
    for (const f of this.foes) if (f.on) consider(f.x, f.y + f.rig.height * 0.5, f.z, f.air && preferAir ? 0.55 : f.id === "tank" || f.id === "mech" || f.id === "artillery" ? 0.7 : 1);
    for (const tr of this.trucks) if (tr.on) consider(tr.x, 2, tr.z, 0.6);
    if (!this.aimOk) this.nearBuildings(p.x + fx * 25, p.z + fz * 25, 25, (b) => { if (!b.dead && b.collapse === 0) consider(b.x, Math.min(this.bHeight(b) * 0.5, 20), b.z, b.crown || b.gen ? 0.5 : 1.3); });
  }

  // ------------------------------------------------------------ roar, bombs, powers
  roar() {
    if (this.mode !== "play" || this.roarCd > 0 || this.roarT > 0) return;
    this.roarT = 1.25; this.roarCd = this.roarMax; if (this.holding) this.throwHeld();
    sfx("beat"); sfx("roar", { delay: 0.45 }); this.iT = Math.max(this.iT, 1.3);
  }
  private roarBlast() {
    const p = this.pos, R = 28 * (1 + this.up.roar * 0.06);
    this.shake = 0.8; this.rings.add(p.x, p.y + 4, p.z, 2, R, 0.7, tmpC.set(apeById(this.ape).glow)); this.rings.add(p.x, p.y + 0.4, p.z, 2, R, 0.6, COL.white, true);
    for (const f of this.foes) { if (!f.on) continue; const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz); if (d > R) continue; f.stun = Math.max(f.stun, 3); this.hitFoe(f, 30 * this.dmgK(), dx / (d || 1) * 10, dz / (d || 1) * 10); }
    this.nearBuildings(p.x, p.z, R * 0.6, (b) => { if (!b.dead) { b.shake = Math.min(1.5, b.shake + 0.8); this.activate(b.i); } });
    this.roarBuffT = 6; sfx("rage", { gain: 0.6 });
  }
  throwBomb() {
    if (this.mode !== "play") return;
    if ((this.bombs[this.bomb] ?? 0) <= 0) { const alt = (Object.keys(this.bombs) as BombId[]).find((k) => this.bombs[k] > 0); if (!alt) { this.opts.onEvent({ type: "toast", text: "No bombs left · buy more in the shop", tone: "bad" }); sfx("dry"); return; } this.bomb = alt; }
    this.bombs[this.bomb]--; this.opts.onBombs({ ...this.bombs });
    this.findAim(80, false);
    const p = this.pos, b = bombById(this.bomb), s = this.allocPShot(); if (!s) return;
    const sx = p.x, sy = p.y + 8, sz = p.z;
    const tx = this.aimOk ? this.aimX : p.x - Math.sin(this.yaw) * 30, tz = this.aimOk ? this.aimZ : p.z - Math.cos(this.yaw) * 30, ty = this.aimOk ? Math.min(this.aimY, 4) : 0;
    const d = Math.hypot(tx - sx, tz - sz), T = clamp(d / 40, 0.5, 1.4);
    s.on = true; s.g = this.gaunt; s.bomb = b.id; s.lob = true; s.x = sx; s.y = sy; s.z = sz; s.vx = (tx - sx) / T; s.vz = (tz - sz) / T; s.vy = (ty - sy + 0.5 * 30 * T * T) / T; s.t = 0; s.dmg = b.dmg * (1 + this.up.power * 0.05); s.home = null; s.stuck = null; s.fuse = 0;
    sfx("throw"); this.throwT = 0.3;
  }
  hasPower(id: PowerId) { for (const p of this.powers) if (p.id === id) return true; return false; }
  usePower(id: PowerId, free = false): boolean {
    if (this.mode !== "play") return false;
    if (!free) { if ((this.stored[id] ?? 0) <= 0) return false; this.stored[id]--; this.opts.onPowers({ ...this.stored }); }
    const d = POWERS.find((x) => x.id === id)!;
    sfx("power"); this.opts.onEvent({ type: "power", id, free }); this.opts.onEvent({ type: "flash", color: d.color });
    const p = this.pos;
    switch (id) {
      case "clap": {
        const R = 24 * (1 + this.up.smash * 0.06); sfx("slam"); this.shake = 1; this.rings.add(p.x, p.y + 4, p.z, 2, R, 0.6, tmpC.set(d.color)); this.rings.add(p.x, p.y + 0.4, p.z, 2, R, 0.6, COL.white, true);
        for (const f of this.foes) if (f.on && Math.hypot(f.x - p.x, f.z - p.z) < R) { f.stun = 2; this.hitFoe(f, 260 * this.dmgK(), 0, 0); }
        this.nearBuildings(p.x, p.z, R, (b) => { if (!b.dead) this.hitBuilding(b, 220 * this.dmgK(), b.x, 6, b.z); });
        for (const c of this.cars) if (c.on && c.state !== 1 && Math.hypot(c.x - p.x, c.z - p.z) < R) this.flingCar(c, c.x - p.x, c.z - p.z, 1.3);
        if (this.boss && !this.boss.dead && Math.hypot(this.boss.x - p.x, this.boss.z - p.z) < R + this.boss.rig.radius) this.hitBoss(260 * this.dmgK(), this.boss.x, this.boss.y + 4, this.boss.z);
        return true;
      }
      case "feast": this.hp = this.hpMax; this.sparks.burst(p.x, p.y + 5, p.z, 20, 6, 0.8, 1.2, COL.gold); sfx("banana"); return true;
      default: { const old = this.powers.find((x) => x.id === id); if (old) old.t = d.dur; else this.powers.push({ id, t: d.dur, dur: d.dur }); if (id === "slowmo") sfx("slowmo"); if (id === "rage") sfx("rage"); return true; }
    }
  }
  private updatePowers(dt: number) {
    for (let i = this.powers.length - 1; i >= 0; i--) { const pw = this.powers[i]; pw.t -= dt; if (pw.t <= 0) this.powers.splice(i, 1); }
    this.shield.visible = this.hasPower("hide") || this.iT > 0.2;
    if (this.shield.visible) { this.shield.position.set(this.pos.x, this.pos.y + 4.5 * this.scaleK(), this.pos.z); this.shield.scale.setScalar(this.scaleK() * (1 + Math.sin(this.t * 6) * 0.03)); }
    if (this.hasPower("storm")) {
      this.stormT -= dt;
      if (this.stormT <= 0) {
        this.stormT = 0.35; let f: Foe | null = null, bd = 60 * 60;
        for (const x of this.foes) { if (!x.on) continue; const d = (x.x - this.pos.x) ** 2 + (x.z - this.pos.z) ** 2; if (d < bd && Math.random() < 0.6) { bd = d; f = x; } }
        if (f) { this.streaks.bolt(f.x + (Math.random() - 0.5) * 6, f.y + 60, f.z, f.x, f.y + 1, f.z, COL.violet, 0.3); this.hitFoe(f, 120, 0, 0); sfx("zap", { pan: this.panOf(f.x, f.z) }); this.flashT = 0.1; }
        else if (this.boss && !this.boss.dead) { this.streaks.bolt(this.boss.x, 80, this.boss.z, this.boss.x, this.boss.y + 6, this.boss.z, COL.violet, 0.3); this.hitBoss(80, this.boss.x, this.boss.y + 6, this.boss.z); sfx("zap"); }
      }
    }
  }

  // ------------------------------------------------------------ the gauntlet
  private updateGauntlet(dt: number) {
    const g = this.gaunt, regen = g.kind === "beam" ? 3 : g.kind === "gatling" ? 4 : g.ammo / 25;
    if (!this.fireHeld || this.mode !== "play") { this.ammo = Math.min(g.ammo, this.ammo + regen * dt); }
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.beamOn = false;
    if (!this.fireHeld || this.mode !== "play" || this.roarT > 0 || this.holding) { this.beam.visible = false; return; }
    this.findAim(g.kind === "beam" ? 70 : 100, true);
    if (this.aimOk && this.punchT <= 0) this.yaw = this.yaw + angDiff(this.yaw, Math.atan2(-(this.aimX - this.pos.x), -(this.aimZ - this.pos.z))) * (1 - Math.exp(-12 * dt));
    if (this.ammo < 1) { if (this.fireCd <= 0) { sfx("dry", { gap: 0.4 }); this.fireCd = 0.4; } this.beam.visible = false; return; }
    const dmgK = apeById(this.ape).id === "neon" ? 1.25 : 1, k = (1 + this.up.gaunt * 0.1) * dmgK * (this.hasPower("rage") ? 1.4 : 1);
    this.rig.foreR.getWorldPosition(this.v1); this.v1.y -= 1.5;
    const sx = this.v1.x, sy = this.v1.y, sz = this.v1.z;
    const tx = this.aimOk ? this.aimX : this.pos.x - Math.sin(this.yaw) * 60, ty = this.aimOk ? this.aimY : 4, tz = this.aimOk ? this.aimZ : this.pos.z - Math.cos(this.yaw) * 60;
    if (g.kind === "beam") {
      this.beamOn = true; this.ammo -= dt * 12;
      this.rig.head.getWorldPosition(this.v2);
      const d = Math.hypot(tx - this.v2.x, ty - this.v2.y, tz - this.v2.z);
      this.beam.visible = true; this.beam.position.copy(this.v2); this.beam.lookAt(tx, ty, tz); this.beam.scale.set(0.35 + Math.sin(this.t * 40) * 0.08, 0.35, d);
      (this.beam.material as THREE.MeshBasicMaterial).color.set(g.color);
      this.damageAt(tx, ty, tz, 3, g.dmg * k * dt, false);
      if (Math.random() < 0.5) this.sparks.spawn(tx, ty, tz, (Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8, 0.3, 0.8, tmpC.set(g.color));
      if (this.fireCd <= 0) { this.fireCd = 0.2; sfx("beam", { gap: 0.18 }); }
      return;
    }
    this.beam.visible = false;
    if (this.fireCd > 0) return;
    this.fireCd = 1 / g.rate; this.ammo -= 1;
    if (g.kind === "chain") {
      // lightning jumps from target to target
      let px = sx, py = sy, pz = sz, cx = tx, cy = ty, cz = tz;
      for (let j = 0; j < 4; j++) {
        this.streaks.bolt(px, py, pz, cx, cy, cz, tmpC.set(g.color), 0.18);
        this.damageAt(cx, cy, cz, 3, g.dmg * k * (1 - j * 0.15), false);
        let nx = 0, ny = 0, nz = 0, ok = false, bd = 20 * 20;
        for (const f of this.foes) { if (!f.on) continue; const d = (f.x - cx) ** 2 + (f.z - cz) ** 2; if (d > 4 && d < bd) { bd = d; nx = f.x; ny = f.y + f.rig.height * 0.5; nz = f.z; ok = true; } }
        if (!ok) break; px = cx; py = cy; pz = cz; cx = nx; cy = ny; cz = nz;
      }
      sfx("chain", { pan: 0.2 }); return;
    }
    const s = this.allocPShot(); if (!s) return;
    const spread = g.kind === "gatling" ? 0.05 : 0.01;
    let dx = tx - sx, dy = ty - sy, dz = tz - sz; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    dx += (Math.random() - 0.5) * spread; dy += (Math.random() - 0.5) * spread; dz += (Math.random() - 0.5) * spread;
    s.on = true; s.g = g; s.bomb = null; s.x = sx; s.y = sy; s.z = sz; s.t = 0; s.dmg = g.dmg * k; s.stuck = null; s.fuse = 0; s.home = null;
    if (g.kind === "lob") { const T = clamp(d / g.speed, 0.4, 1.4); s.lob = true; s.vx = (tx - sx) / T; s.vz = (tz - sz) / T; s.vy = (ty - sy + 0.5 * 30 * T * T) / T; }
    else { s.lob = false; s.vx = dx * g.speed; s.vy = dy * g.speed; s.vz = dz * g.speed; if (g.kind === "rocket") { let bf: Foe | null = null, bd = Infinity; for (const f of this.foes) { if (!f.on) continue; const q = (f.x - tx) ** 2 + (f.z - tz) ** 2; if (q < bd) { bd = q; bf = f; } } s.home = bf; } }
    this.sparks.burst(sx, sy, sz, 3, 4, 0.15, 1.2, tmpC.set(g.color));
    sfx(g.kind === "rocket" ? (g.id === "nova" ? "nova" : "rocket") : g.kind === "lob" ? "lob" : g.kind === "gatling" ? "gatling" : "bolt", { pan: 0.15, rate: 0.95 + Math.random() * 0.1, gap: g.kind === "gatling" ? 0.06 : 0.03 });
  }
  private allocPShot() { for (const s of this.pshots) if (!s.on) return s; return null; }
  private updatePShots(dt: number) {
    for (let i = 0; i < this.pshots.length; i++) {
      const s = this.pshots[i];
      if (!s.on) { continue; }
      s.t += dt;
      if (s.stuck) { s.x = s.stuck.x; s.y = s.stuck.y + 1.5; s.z = s.stuck.z; s.fuse -= dt; if (s.fuse <= 0 || !s.stuck.on) this.explodePShot(s); else this.placePShot(i, s); continue; }
      if (s.lob) s.vy -= 30 * dt;
      if (s.home && s.home.on) { const f = s.home, tx = f.x - s.x, ty = f.y + f.rig.height * 0.5 - s.y, tz = f.z - s.z, d = Math.hypot(tx, ty, tz) || 1, sp = Math.hypot(s.vx, s.vy, s.vz); s.vx = damp(s.vx, tx / d * sp, 3, dt); s.vy = damp(s.vy, ty / d * sp, 3, dt); s.vz = damp(s.vz, tz / d * sp, 3, dt); }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      // trail
      if (!this.lite || i % 2 === 0) { const c = s.bomb ? bombById(s.bomb).color : s.g.color; this.sparks.spawn(s.x, s.y, s.z, 0, 0, 0, 0.18, s.bomb ? 1.2 : 1.6, tmpC.set(c)); if (s.g.kind === "rocket" && !s.bomb) this.puffs.spawn(s.x, s.y, s.z, 0, 1, 0, 0.6, 1.4, COL.smoke); }
      // hits
      let hit = s.y <= 0.3 || s.t > 3;
      if (!hit) for (const f of this.foes) { if (!f.on) continue; const r = f.rig.radius + 1; if ((f.x - s.x) ** 2 + (f.z - s.z) ** 2 < r * r && s.y > f.y - 1 && s.y < f.y + f.rig.height + 1) { if (s.bomb === "sticky") { s.stuck = f; s.fuse = 1; } else hit = true; break; } }
      if (!hit && this.boss && !this.boss.dead) { const b = this.boss, r = b.rig.radius * b.def.size; if ((b.x - s.x) ** 2 + (b.z - s.z) ** 2 < r * r && s.y > b.y - 2 && s.y < b.y + b.rig.height * b.def.size + 2) hit = true; }
      if (!hit) for (const tr of this.trucks) if (tr.on && (tr.x - s.x) ** 2 + (tr.z - s.z) ** 2 < 16 && s.y < 5) { hit = true; break; }
      if (!hit) this.nearBuildings(s.x, s.z, 1, (b) => { if (!hit && !b.dead && b.collapse === 0 && Math.abs(s.x - b.x) < b.w / 2 && Math.abs(s.z - b.z) < b.d / 2 && s.y < this.bHeight(b)) hit = true; });
      if (hit) this.explodePShot(s);
      else this.placePShot(i, s);
    }
    this.pshotMesh.instanceMatrix.needsUpdate = true; if (this.pshotMesh.instanceColor) this.pshotMesh.instanceColor.needsUpdate = true;
  }
  private placePShot(i: number, s: PShot) {
    const sz = s.bomb ? 1.3 : s.g.kind === "gatling" ? 0.35 : s.g.id === "nova" ? 1.6 : s.g.kind === "lob" ? 0.9 : 0.6;
    this.m4.compose(this.v1.set(s.x, s.y, s.z), this.q1.identity(), this.s3.set(sz, sz, sz)); this.pshotMesh.setMatrixAt(i, this.m4); this.pshotMesh.setColorAt(i, tmpC.set(s.bomb ? bombById(s.bomb).color : s.g.color));
  }
  private explodePShot(s: PShot) {
    const i = this.pshots.indexOf(s); s.on = false; s.stuck = null; s.home = null; this.pshotMesh.setMatrixAt(i, this.zero);
    const x = s.x, y = Math.max(0.5, s.y), z = s.z;
    if (s.bomb) {
      const b = bombById(s.bomb), R = b.radius * (1 + this.up.smash * 0.05);
      const k: ThunderSfx = s.bomb === "frost" ? "frost" : s.bomb === "storm" ? "storm_keg" : s.bomb === "vortex" ? "vortex" : s.bomb === "cluster" ? "cluster" : s.bomb === "sticky" ? "boom" : "boom_big";
      sfx(k, { pan: this.panOf(x, z) }); this.shake = Math.max(this.shake, 0.6);
      tmpC.set(b.color); this.sparks.burst(x, y, z, 26, 14, 0.7, 2.2, tmpC); this.puffs.burst(x, y, z, 16, 9, 1.4, 6, s.bomb === "frost" ? COL.ice : COL.smoke, { up: 3 }); this.rings.add(x, y, z, 1, R * 1.2, 0.5, tmpC);
      if (s.bomb === "vortex") { for (const f of this.foes) if (f.on && Math.hypot(f.x - x, f.z - z) < R * 2) { f.pull = 1.2; f.tx = x; f.tz = z; } }
      this.damageAt(x, y, z, R, s.dmg, true, s.bomb === "frost" ? 4 : 0, s.bomb === "storm" ? 3 : 0);
      if (s.bomb === "cluster") for (let k2 = 0; k2 < 6; k2++) { const a = k2 / 6 * Math.PI * 2, cx = x + Math.cos(a) * 6, cz = z + Math.sin(a) * 6; this.sparks.burst(cx, 1, cz, 8, 8, 0.5, 1.6, COL.fire); this.damageAt(cx, 1, cz, 5, s.dmg * 0.6, true); }
      return;
    }
    const g = s.g, R = g.splash;
    this.sparks.burst(x, y, z, g.kind === "gatling" ? 3 : 10, 8, 0.35, g.id === "nova" ? 2.4 : 1.2, tmpC.set(g.color));
    if (R > 3) { this.rings.add(x, y, z, 0.5, R, 0.35, tmpC.set(g.color)); this.puffs.burst(x, y, z, 5, 5, 0.8, 3, COL.smoke, { up: 2 }); if (g.kind !== "gatling") sfx(g.id === "nova" ? "boom_big" : "boom", { gain: g.id === "nova" ? 0.9 : 0.45, pan: this.panOf(x, z), gap: 0.08 }); }
    this.damageAt(x, y, z, Math.max(1.5, R), s.dmg, R > 3, g.id === "frost" ? 2 : 0, 0);
  }
  /** damage everything around a point: the army, the titan, trucks, cars and buildings */
  private damageAt(x: number, y: number, z: number, R: number, dmg: number, push: boolean, freeze = 0, stun = 0) {
    for (const f of this.foes) {
      if (!f.on) continue; const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz), dy = y - (f.y + f.rig.height * 0.5);
      if (d > R + f.rig.radius || Math.abs(dy) > R + f.rig.height) continue;
      if (freeze) f.freeze = Math.max(f.freeze, freeze); if (stun) f.stun = Math.max(f.stun, stun);
      this.hitFoe(f, dmg * (1 - clamp(d / (R + f.rig.radius), 0, 0.6)), push ? dx / (d || 1) * 10 : 0, push ? dz / (d || 1) * 10 : 0);
    }
    if (this.boss && !this.boss.dead) { const b = this.boss, d = Math.hypot(b.x - x, b.z - z) - b.rig.radius * b.def.size; if (d < R && y < b.y + b.rig.height * b.def.size + R) this.hitBoss(dmg, x, y, z); }
    for (const tr of this.trucks) if (tr.on && Math.hypot(tr.x - x, tr.z - z) < R + 3) this.hitTruck(tr, dmg);
    if (push) for (const c of this.cars) { if (!c.on || c.state !== 0) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < R) this.flingCar(c, c.x - x, c.z - z, 0.8); }
    this.nearBuildings(x, z, R + 1, (b) => {
      if (b.dead || b.collapse > 0) return;
      const nx = clamp(x, b.x - b.w / 2, b.x + b.w / 2), nz = clamp(z, b.z - b.d / 2, b.z + b.d / 2);
      if ((nx - x) ** 2 + (nz - z) ** 2 > R * R || y > this.bHeight(b) + R) return;
      this.hitBuilding(b, dmg * 0.6, nx, Math.min(y, this.bHeight(b) - 0.5), nz);
    });
  }

  // ------------------------------------------------------------ buildings
  private activate(i: number) { if (!this.activeOn[i]) { this.activeOn[i] = 1; this.active.push(i); } }
  private hitBuilding(b: Building, dmg: number, hx: number, hy: number, hz: number) {
    if (b.dead || b.collapse > 0) return;
    if (b.gen) {
      // shield towers are shielded while their turrets stand
      const guarded = this.foes.some((f) => f.on && f.id === "turret" && Math.hypot(f.x - b.x, f.z - b.z) < 40);
      if (guarded) { sfx("shield_hit", { gap: 0.2, pan: this.panOf(b.x, b.z) }); this.rings.add(hx, hy, hz, 0.5, 4, 0.3, COL.ice); dmg *= 0.25; }
    }
    b.hp -= dmg; b.shake = Math.min(1.6, b.shake + 0.25 + dmg / 260); this.activate(b.i);
    this.puffs.burst(hx, hy, hz, 4, 6, 0.9, 3.2, COL.dust, { up: 1 });
    this.debris.burst(2, hx, hy, hz, 3, 7, tmpC.set(this.plan.region.walls[b.color % this.plan.region.walls.length] ?? "#CCCCCC"), 0.9);
    if (b.style === "glass" || b.style === "tower") { this.sparks.burst(hx, hy, hz, 6, 7, 0.5, 0.5, COL.ice, { grav: 20 }); sfx("glass", { gap: 0.12, gain: 0.6, pan: this.panOf(hx, hz) }); }
    const keep = Math.max(0, Math.ceil(b.max * b.hp / this.bHpMax[b.i]));
    if (keep < b.segs && b.hp > 0) {
      // floors crumble off the top
      const top = this.bHeight(b);
      b.segs = Math.max(1, keep); sfx("crack", { pan: this.panOf(b.x, b.z), gap: 0.1 });
      this.puffs.burst(b.x, top, b.z, 10, 7, 1.4, 6, COL.dust, { up: 1 }); this.debris.burst(2, b.x, top, b.z, 8, 9, tmpC.set(this.plan.region.walls[b.color % this.plan.region.walls.length] ?? "#CCCCCC"), 1.4);
      this.addCoinsAt(b.x, top, b.z, 1 + (this.plan.twist === "goldrush" ? 2 : 0));
      // anything standing on top drops
      if (this.climb === b.i && this.pos.y > this.bHeight(b)) { this.climb = -1; }
    }
    if (b.hp <= 0) this.killBuilding(b);
  }
  private killBuilding(b: Building) {
    b.dead = true; b.collapse = 0.0001; b.hp = 0;
    const dir = Math.random() < 0.5 ? -1 : 1; this.collapses.push({ b, t: 0, dir }); this.activate(b.i);
    const h = b.max * SEG, big = b.crown || b.max >= 8;
    sfx(big ? "collapse_big" : "collapse", { pan: this.panOf(b.x, b.z), gap: 0.05 });
    this.shake = Math.max(this.shake, big ? 0.9 : 0.5);
    this.puffs.burst(b.x, 2, b.z, big ? 40 : 22, 12, 2.4, big ? 12 : 8, COL.dust, { up: 3, grow: 2 });
    // coins and goodies
    const reward = Math.round((4 + b.max * 1.5) * (b.crown ? 4 : 1) * (this.plan.twist === "goldrush" ? 2 : 1));
    this.addCoinsAt(b.x, Math.min(h * 0.5, 20), b.z, Math.min(18, Math.ceil(reward / 3)));
    this.addCoins(reward - Math.min(18, Math.ceil(reward / 3)));
    const roll = Math.random(); if (roll < 0.12) this.spawnPick(3, b.x, 4, b.z); else if (roll < 0.22) this.spawnPick(4, b.x, 4, b.z); else if (roll < 0.25) this.spawnPick(5, b.x, 4, b.z); else if (b.crown) this.spawnPick(1, b.x, 6, b.z);
    this.opts.onTotals({ buildings: 1, crowns: b.crown ? 1 : 0 }); this.addCombo(b.max >= 6 ? 3 : 1);
    if (b.sector <= this.secI) this.secKills++;
    // turrets on its roof fall with it
    for (const f of this.foes) if (f.on && f.roof === b.i) this.killFoe(f, true);
    if (this.climb === b.i) this.climb = -1;
    if (b.crown) {
      const left = this.city.buildings.filter((x) => x.crown && x.sector === b.sector && !x.dead).length;
      this.opts.onEvent({ type: "crown", left }); sfx("crown", { delay: 0.6 });
      this.spawnPick(1, b.x, h * 0.8, b.z); this.spawnPick(1, b.x + 3, h * 0.7, b.z);
      if (!this.bot && this.mode === "play") { this.slowT = 1.6; this.mode = "cine"; this.cine = { kind: "crown", t: 0, dur: 2.4, a: new THREE.Vector3(h * 0.9 + 20, h * 0.45 + 6, 0), b: this.v1.clone(), look: new THREE.Vector3(b.x, h * 0.4, b.z), look2: this.v1.clone() }; }
    }
    if (b.gen) { sfx("boom_big", { pan: this.panOf(b.x, b.z) }); this.sparks.burst(b.x, 10, b.z, 30, 14, 0.8, 2, COL.ice); this.rings.add(b.x, 8, b.z, 2, 22, 0.7, COL.ice); }
  }
  private updateBuildings(dt: number) {
    const v = this.view; if (!v) return;
    for (let k = this.collapses.length - 1; k >= 0; k--) {
      const c = this.collapses[k], b = c.b; c.t += dt;
      b.collapse = clamp(c.t / (b.crown ? 2.4 : 1.6), 0, 1); b.tilt = c.dir * ease(b.collapse) * (b.crown ? 0.9 : 0.35); b.shake = (1 - b.collapse) * 1.2;
      if (Math.random() < dt * 14) this.puffs.spawn(b.x + (Math.random() - 0.5) * b.w, 1 + Math.random() * 3, b.z + (Math.random() - 0.5) * b.d, (Math.random() - 0.5) * 8, 2 + Math.random() * 3, (Math.random() - 0.5) * 8, 1.8, 7, COL.dust, { grow: 2 });
      if (Math.random() < dt * 8) this.debris.burst(2, b.x + (Math.random() - 0.5) * b.w, 4 + Math.random() * 10, b.z + (Math.random() - 0.5) * b.d, 2, 8, COL.dust, 1.2);
      if (b.collapse >= 1) { b.shake = 0; v.rubbleAt(b); v.place(b); this.collapses.splice(k, 1); this.puffs.burst(b.x, 1, b.z, 14, 10, 1.6, 9, COL.dust, { up: 1, grow: 2 }); }
    }
    for (let k = this.active.length - 1; k >= 0; k--) {
      const i = this.active[k], b = this.city.buildings[i];
      if (b.collapse === 0) b.shake = Math.max(0, b.shake - dt * 3);
      v.place(b);
      if (b.shake <= 0 && (b.collapse === 0 || b.collapse >= 1)) { this.activeOn[i] = 0; this.active.splice(k, 1); }
    }
    // shield domes on towers while their guards stand
    if (this.plan.sectors[this.secI].kind === "siege") for (const b of this.city.buildings) if (b.gen && !b.dead) v.setShield(b.i, this.foes.some((f) => f.on && f.id === "turret" && Math.hypot(f.x - b.x, f.z - b.z) < 40), this.t);
    v.update(this.t);
  }

  // ------------------------------------------------------------ traffic
  private respawnCar(c: Car, first: boolean) {
    const L = this.city.lanes, p = this.pos;
    for (let tries = 0; tries < 12; tries++) {
      const li = Math.floor(Math.random() * L.length), ln = L[li];
      let x: number, z: number, s: number;
      if (ln.axis === 2) { z = p.z - (first ? (Math.random() - 0.4) * 220 : (Math.random() < 0.75 ? -1 : 1) * (70 + Math.random() * 90)); if (z > ln.a || z < ln.b) continue; x = ln.fixed; s = z; }
      else { if (Math.abs(ln.fixed - p.z) > 150) continue; x = (Math.random() - 0.5) * (ln.b - ln.a); z = ln.fixed; s = x; if (!first && Math.hypot(x - p.x, z - p.z) < 50) continue; }
      c.lane = li; c.s = s; c.x = x; c.z = z; c.y = 0; c.state = 0; c.crushed = 0; c.speed = ln.speed * (0.8 + Math.random() * 0.4) * (this.plan.twist === "rush" ? 1.2 : 1); c.on = true;
      c.yaw = ln.axis === 2 ? (ln.dir > 0 ? 0 : Math.PI) : (ln.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      return;
    }
    c.on = false;
  }
  private flingCar(c: Car, dx: number, dz: number, k: number) {
    if (c.state === 1 || c.state === 2) return;
    const d = Math.hypot(dx, dz) || 1, m = CAR_SIZE[c.kind].mass;
    c.state = 3; c.vx = dx / d * 22 * k / Math.sqrt(m); c.vz = dz / d * 22 * k / Math.sqrt(m); c.vy = 14 * k / Math.sqrt(m); c.spin = (Math.random() - 0.5) * 10; c.t = 0; c.crushed = 0; c.dmgK = 0.6;
    sfx("car_hit", { pan: this.panOf(c.x, c.z), gap: 0.05 }); this.sparks.burst(c.x, 1.5, c.z, 6, 7, 0.4, 0.7, COL.spark);
  }
  private updateTraffic(dt: number) {
    const v = this.view; if (!v) return;
    const p = this.pos, L = this.city.lanes;
    for (const c of this.cars) {
      if (!c.on) { if (Math.random() < dt * 0.5) this.respawnCar(c, false); continue; }
      const sz = CAR_SIZE[c.kind];
      if (c.state === 0) {
        const ln = L[c.lane];
        // brake when the silverback is right ahead
        const fx = ln.axis === 0 ? ln.dir : 0, fz = ln.axis === 2 ? -ln.dir : 0;
        const ax = p.x - c.x, az = p.z - c.z, ahead = ax * fx + az * fz, side = Math.abs(ax * fz - az * fx);
        const stop = ahead > 0 && ahead < 16 && side < 6 && p.y < 4;
        const sp = stop ? 0 : c.speed;
        c.s += (ln.axis === 2 ? -ln.dir : ln.dir) * sp * dt;
        if (ln.axis === 2) { c.z = c.s; c.x = ln.fixed; } else { c.x = c.s; c.z = ln.fixed; }
        if ((ln.axis === 2 && (c.z < ln.b || c.z > ln.a)) || (ln.axis === 0 && (c.x < ln.a || c.x > ln.b)) || Math.abs(c.z - p.z) > 190) this.respawnCar(c, false);
      } else if (c.state === 2 || c.state === 3) {
        c.t += dt; c.vy -= 30 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.yaw += c.spin * dt;
        if (c.state === 2 && Math.random() < dt * 30) this.puffs.spawn(c.x, c.y, c.z, 0, 0, 0, 0.5, 2, COL.smoke);
        let hit = c.y <= 0.2 && c.vy < 0;
        if (!hit && c.state === 2) {
          for (const f of this.foes) { if (!f.on) continue; const r = f.rig.radius + 2.5; if ((f.x - c.x) ** 2 + (f.z - c.z) ** 2 < r * r && Math.abs(c.y - (f.y + f.rig.height * 0.5)) < f.rig.height + 2.5) { hit = true; break; } }
          if (!hit && this.boss && !this.boss.dead) { const b = this.boss, r = b.rig.radius * b.def.size + 2; if ((b.x - c.x) ** 2 + (b.z - c.z) ** 2 < r * r && c.y < b.y + b.rig.height * b.def.size + 3 && c.y > b.y - 4) hit = true; }
          if (!hit) for (const tr of this.trucks) if (tr.on && (tr.x - c.x) ** 2 + (tr.z - c.z) ** 2 < 25 && c.y < 6) { hit = true; break; }
          if (!hit) this.nearBuildings(c.x, c.z, 2, (b) => { if (!hit && !b.dead && b.collapse === 0 && Math.abs(c.x - b.x) < b.w / 2 + 1 && Math.abs(c.z - b.z) < b.d / 2 + 1 && c.y < this.bHeight(b)) hit = true; });
        }
        if (hit || c.t > 4) {
          const m = sz.mass, dmg = 150 * m * c.dmgK * this.dmgK() * (c.state === 2 ? 1 : 0.5);
          sfx("car_boom", { pan: this.panOf(c.x, c.z), gap: 0.05 }); this.shake = Math.max(this.shake, c.state === 2 ? 0.45 : 0.2);
          this.sparks.burst(c.x, c.y + 1, c.z, 20, 12, 0.6, 2, COL.fire); this.puffs.burst(c.x, c.y + 1, c.z, 12, 8, 1.6, 6, COL.smoke, { up: 3 }); this.rings.add(c.x, c.y + 1, c.z, 1, 8 * Math.sqrt(m), 0.4, COL.fire);
          this.debris.burst(0, c.x, c.y + 1, c.z, 6, 10, c.color, 1);
          this.damageAt(c.x, Math.max(1, c.y), c.z, 6 + m * 2, dmg, true);
          this.addCoinsAt(c.x, 1, c.z, 2); this.opts.onTotals({ cars: 1 });
          c.on = false;
        }
      } else if (c.state === 4) { c.t -= dt; if (c.t <= 0 || Math.abs(c.z - p.z) > 190) this.respawnCar(c, false); }
      // place the instance
      const im = v.cars.get(c.kind)!;
      this.e1.set(c.state >= 2 ? c.spin * c.t * 0.3 : 0, c.yaw, c.state >= 2 && c.state !== 4 ? c.t * c.spin * 0.2 : 0); this.q1.setFromEuler(this.e1);
      this.m4.compose(this.v1.set(c.x, c.y, c.z), this.q1, this.s3.set(1, c.crushed > 0 ? 0.35 : 1, 1));
      if (c.state === 1) { this.e1.set(0, c.yaw, Math.PI); this.q1.setFromEuler(this.e1); this.m4.compose(this.v1.set(c.x, c.y + sz.h, c.z), this.q1, this.s3.set(1, 1, 1)); }
      im.setMatrixAt(c.slot, this.m4);
    }
    for (const c of this.cars) if (!c.on) v.cars.get(c.kind)!.setMatrixAt(c.slot, this.zero);
    for (const im of v.cars.values()) im.instanceMatrix.needsUpdate = true;
    this.heldGlow.visible = !!this.holding; if (this.holding) this.heldGlow.position.set(this.holding.x, this.holding.y + 2, this.holding.z);
  }
  private updateTrucks(dt: number) {
    const L = this.city.length;
    for (const tr of this.trucks) {
      if (!tr.on) continue;
      // drive away up the boulevard; if one reaches the far end it comes round again
      tr.z -= tr.speed * dt * (Math.hypot(tr.x - this.pos.x, tr.z - this.pos.z) < 40 ? 1.4 : 0.8);
      const area = this.city.sectors[this.secI];
      if (tr.z < area.z1 + 10) tr.z = area.z0 - 20;
      void L;
      tr.mesh.position.set(tr.x, 0, tr.z); tr.mesh.rotation.y = 0;
      tr.flash = Math.max(0, tr.flash - dt * 4); (tr.mesh.material as THREE.MeshLambertMaterial).emissive.setRGB(tr.flash, tr.flash * 0.8, tr.flash * 0.3);
      if (Math.random() < dt * 6) this.puffs.spawn(tr.x + 1, 1, tr.z + 5, 0, 1, 2, 0.8, 1.6, COL.smoke);
    }
  }
  private hitTruck(tr: Truck, dmg: number) {
    tr.hp -= dmg; tr.flash = 1; sfx("car_hit", { gap: 0.08, pan: this.panOf(tr.x, tr.z) });
    if (tr.hp <= 0) {
      tr.on = false; tr.mesh.visible = false; sfx("car_boom"); sfx("gem", { delay: 0.2 });
      this.sparks.burst(tr.x, 3, tr.z, 30, 14, 0.8, 2.4, COL.fire); this.puffs.burst(tr.x, 3, tr.z, 16, 10, 1.8, 7, COL.smoke, { up: 3 }); this.debris.burst(0, tr.x, 3, tr.z, 10, 12, COL.gold, 1.2);
      this.addCoinsAt(tr.x, 4, tr.z, 12); this.spawnPick(1, tr.x, 5, tr.z); this.addCombo(3);
    }
  }

  // ------------------------------------------------------------ the robot army
  private updateSpawns(dt: number) {
    const sp = this.plan.sectors[this.secI]; if (this.secDone || this.mode !== "play") return;
    // crown and siege sectors keep a guard; convoys and rampages get light patrols
    if (sp.kind === "rampage" || sp.kind === "convoy" || sp.kind === "crown" || (sp.kind === "siege" && this.turrets)) {
      this.guardT -= dt;
      const alive = this.foes.reduce((n, f) => n + (f.on ? 1 : 0), 0);
      if (this.guardT <= 0 && alive < 4 + Math.min(6, this.plan.n / 40)) { this.guardT = 4 - Math.min(2.5, this.plan.n / 200); this.spawnFoe(this.pickFoe(), -1); }
    }
    if (sp.kind === "siege") {
      // turrets guard each shield tower
      if (!this.turrets) { this.turrets = true; this.guardT = 3; for (const b of this.city.buildings) if (b.gen && b.sector === this.secI && !b.dead) for (let k = 0; k < 2; k++) this.spawnFoe("turret", -1, b.x + (k ? 8 : -8), b.z + 6); }
    }
    if (this.spawnQ > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnT = 0.7 - Math.min(0.4, this.plan.n / 600); this.spawnQ--; this.spawnFoe(this.pickFoe(), this.wave); }
    }
  }
  private pickFoe(): FoeId {
    const pl = this.plan, list = pl.sectors[this.secI].foes, tw = pl.twist, r = Math.random();
    if (tw === "airraid" && r < 0.35) return Math.random() < 0.5 ? "chopper" : list.includes("jet") ? "jet" : "chopper";
    if (tw === "armor" && r < 0.35) return "tank";
    if (tw === "swarm" && r < 0.4 && list.includes("drone")) return "drone";
    if (tw === "artillery" && r < 0.25 && list.includes("artillery")) return "artillery";
    if (tw === "mechs" && r < 0.3) return list.includes("mech") ? "mech" : "walker";
    // weights: troopers most, heavy units rarer
    const w: Record<FoeId, number> = { trooper: 5, rocketeer: 3, turret: 1.4, tank: 2, artillery: 1, chopper: 1.6, jet: 0.8, drone: 2, mech: 0.6, walker: 0.9 };
    let tot = 0; for (const id of list) tot += w[id]; let x = Math.random() * tot;
    for (const id of list) { x -= w[id]; if (x <= 0) return id; }
    return "trooper";
  }
  private spawnFoe(id: FoeId, wave: number, px?: number, pz?: number) {
    const d = FOES[id];
    let f = this.foes.find((x) => !x.on);
    if (!f) { if (this.foes.length >= (this.lite ? 28 : 44)) return; f = { on: false, id, rig: null as unknown as FoeRig, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, hp: 0, max: 0, air: false, t: 0, cd: 0, phase: 0, flash: 0, stun: 0, freeze: 0, pull: 0, tx: 0, tz: 0, alt: 0, dmg: 0, wave: 0, roof: -1, dir: 1, burst: 0 }; this.foes.push(f); }
    const pool = this.rigPool.get(id) ?? []; this.rigPool.set(id, pool);
    const rig = pool.pop() ?? new FoeRig(id, this.foeTint(id), { lit: this.litMat, glow: this.glowMat as unknown as THREE.MeshBasicMaterial });
    f.on = true; f.id = id; f.rig = rig; f.air = d.air; f.hp = f.max = d.hp * this.plan.hpMul; f.dmg = d.dmg * this.plan.dmgMul * (1 - this.up.armor * 0.05);
    f.t = 0; f.cd = 1 + Math.random() * 2; f.phase = Math.random() * 6; f.flash = 0; f.stun = 0; f.freeze = 0; f.pull = 0; f.wave = wave; f.roof = -1; f.dir = Math.random() < 0.5 ? -1 : 1; f.burst = 0; f.vx = 0; f.vz = 0;
    // where it comes from: a spawn point of this sector away from the silverback, or a roof for turrets
    const area = this.city.sectors[this.secI], p = this.pos;
    if (px !== undefined && pz !== undefined) { f.x = px; f.z = pz; }
    else if (id === "turret" && this.city.roofs.length) {
      const cand = this.city.roofs.filter((r) => { const b = this.city.buildings[r.b]; return !b.dead && b.sector === this.secI && !this.foes.some((o) => o.on && o.roof === r.b); });
      const r0 = cand[Math.floor(Math.random() * cand.length)];
      if (r0) { f.x = r0.x; f.z = r0.z; f.roof = r0.b; } else { f.x = (Math.random() - 0.5) * 30; f.z = area.z1 + 20; }
    } else if (d.air) {
      const a = Math.random() * Math.PI * 2, R = 90 + Math.random() * 40; f.x = clamp(p.x + Math.cos(a) * R, -EDGE, EDGE); f.z = clamp(p.z - Math.abs(Math.sin(a)) * R, area.z1, area.z0 + 40);
    } else {
      const sps = this.city.spawns; let bx = 0, bz = area.z1 + 10, best = -1;
      for (let k = 0; k < 8; k++) { const s = sps[Math.floor(Math.random() * sps.length)]; if (s.sector !== this.secI) continue; const dd = Math.hypot(s.x - p.x, s.z - p.z); if (dd > 35 && dd < 140 && Math.random() > 0.3) { bx = s.x; bz = s.z; best = dd; break; } if (best < 0) { bx = s.x; bz = s.z; } }
      f.x = bx; f.z = bz;
    }
    f.y = f.roof >= 0 ? this.bHeight(this.city.buildings[f.roof]) : 0;
    f.alt = id === "chopper" ? 22 + Math.random() * 10 : id === "jet" ? 42 + Math.random() * 10 : id === "drone" ? 10 + Math.random() * 8 : 0;
    if (d.air) f.y = f.alt + (id === "jet" ? 0 : 10);
    f.yaw = Math.atan2(-(p.x - f.x), -(p.z - f.z));
    rig.root.position.set(f.x, f.y, f.z); rig.root.visible = true; this.scene.add(rig.root);
    this.sparks.burst(f.x, f.y + 1, f.z, 8, 6, 0.4, 1.2, COL.red);
    if (id === "jet") sfx("e_jet", { pan: this.panOf(f.x, f.z), gap: 0.5 });
  }
  private freeFoe(f: Foe) { f.on = false; this.scene.remove(f.rig.root); (this.rigPool.get(f.id) ?? []).push(f.rig); }
  private hitFoe(f: Foe, dmg: number, kx: number, kz: number) {
    if (!f.on) return;
    f.hp -= dmg; f.flash = 1;
    if (!f.air && f.id !== "turret") { f.vx += kx / (f.id === "tank" || f.id === "mech" || f.id === "artillery" || f.id === "walker" ? 4 : 1); f.vz += kz / (f.id === "tank" || f.id === "mech" || f.id === "artillery" || f.id === "walker" ? 4 : 1); }
    this.sparks.burst(f.x, f.y + f.rig.height * 0.6, f.z, 4, 6, 0.3, 0.8, COL.spark);
    if (f.hp <= 0) this.killFoe(f, true);
  }
  private killFoe(f: Foe, reward: boolean) {
    if (!f.on) return;
    const d = FOES[f.id];
    this.freeFoe(f);
    const y = f.y + f.rig.height * 0.5, big = f.id === "tank" || f.id === "mech" || f.id === "chopper" || f.id === "jet" || f.id === "artillery" || f.id === "walker";
    sfx(big ? "boom" : "robot_die", { pan: this.panOf(f.x, f.z), gap: 0.04 });
    this.sparks.burst(f.x, y, f.z, big ? 26 : 12, big ? 12 : 8, 0.6, big ? 2.2 : 1.2, big ? COL.fire : COL.spark); this.puffs.burst(f.x, y, f.z, big ? 12 : 5, 6, 1.2, big ? 6 : 3, COL.smoke, { up: 2 });
    this.debris.burst(0, f.x, y, f.z, big ? 10 : 5, 10, tmpC.set("#5A606A"), big ? 1.4 : 0.8);
    if (big) { this.rings.add(f.x, y, f.z, 1, 9, 0.4, COL.fire); this.shake = Math.max(this.shake, 0.3); }
    if (f.wave >= 0 && f.wave === this.wave) this.waveLeft = Math.max(0, this.waveLeft - 1);
    if (!reward) return;
    this.addCoinsAt(f.x, Math.max(1, f.y), f.z, Math.max(1, Math.round(d.coins / 4)));
    this.addCoins(d.coins - Math.max(1, Math.round(d.coins / 4)));
    if (Math.random() < (big ? 0.18 : 0.05)) this.spawnPick(Math.random() < 0.5 ? 3 : 4, f.x, Math.max(1, f.y), f.z);
    this.opts.onTotals({ robots: 1 }); this.addCombo(big ? 2 : 1);
    this.streak++; this.streakT = 4;
    if (this.streak === 5 || this.streak === 10 || this.streak === 20 || this.streak === 40) { const txt = this.streak >= 40 ? "UNSTOPPABLE!" : this.streak >= 20 ? "KING OF THE CITY!" : this.streak >= 10 ? "RAMPAGE!" : "SMASH STREAK!"; this.opts.onEvent({ type: "streak", n: this.streak, text: txt }); sfx("combo"); }
  }
  private updateFoes(dt: number) {
    const p = this.pos, py = p.y + 4.5 * this.scaleK();
    for (const f of this.foes) {
      if (!f.on) continue;
      const d = FOES[f.id], rig = f.rig; f.t += dt; f.flash = Math.max(0, f.flash - dt * 5);
      const frozen = f.freeze > 0, stunned = f.stun > 0 || frozen;
      f.freeze = Math.max(0, f.freeze - dt); f.stun = Math.max(0, f.stun - dt);
      const dx = p.x - f.x, dz = p.z - f.z, dist = Math.hypot(dx, dz) || 1;
      if (f.pull > 0) { f.pull -= dt; f.x = damp(f.x, f.tx, 3, dt); f.z = damp(f.z, f.tz, 3, dt); }
      else if (!stunned) {
        switch (f.id) {
          case "trooper": case "rocketeer": case "tank": case "mech": case "walker": case "artillery": {
            const want = d.range * (f.id === "artillery" ? 0.85 : 0.55);
            const sp = d.speed * (dist > want ? 1 : dist < want * 0.6 ? -0.6 : 0) * (this.plan.twist === "rush" ? 1.1 : 1);
            const sx = Math.cos(f.phase + f.t * 0.3) * 0.3 * f.dir;
            let mx = (dx / dist) * sp + (-dz / dist) * sx * d.speed, mz = (dz / dist) * sp + (dx / dist) * sx * d.speed;
            mx += f.vx; mz += f.vz; f.vx = damp(f.vx, 0, 4, dt); f.vz = damp(f.vz, 0, 4, dt);
            const nx = f.x + mx * dt, nz = f.z + mz * dt;
            if (!this.insideBuilding(nx, f.z, f.rig.radius)) f.x = nx; else if (f.id === "tank" || f.id === "mech") this.nearBuildings(nx, f.z, 3, (b) => { if (!b.dead && Math.abs(nx - b.x) < b.w / 2 + 2 && Math.abs(f.z - b.z) < b.d / 2 + 2 && b.max <= 3) this.hitBuilding(b, 40 * dt, nx, 2, f.z); });
            if (!this.insideBuilding(f.x, nz, f.rig.radius)) f.z = nz;
            f.x = clamp(f.x, -EDGE + 2, EDGE - 2);
            const wantYaw = Math.atan2(-dx, -dz);
            f.yaw = f.yaw + angDiff(f.yaw, f.id === "tank" ? Math.atan2(-mx, -mz) : wantYaw) * (1 - Math.exp(-4 * dt));
            if (f.id === "tank" || f.id === "artillery") rig.top.rotation.y = angDiff(f.yaw, wantYaw);
            // legs
            const walk = Math.min(1, Math.hypot(mx, mz) / Math.max(1, d.speed));
            rig.legs.forEach((l, i) => { if (f.id === "walker") l.rotation.z = Math.sin(f.t * 8 + i * 1.6) * 0.25 * walk; else l.rotation.x = Math.sin(f.t * 8 + i * Math.PI) * 0.6 * walk; });
            break;
          }
          case "turret": { rig.top.rotation.y = angDiff(f.yaw, Math.atan2(-dx, -dz)); break; }
          case "chopper": {
            const a = f.phase + f.t * 0.35 * f.dir, R = 34;
            const tx = p.x + Math.cos(a) * R, tz = p.z + Math.sin(a) * R;
            f.x = damp(f.x, tx, 0.9, dt); f.z = damp(f.z, tz, 0.9, dt); f.y = damp(f.y, f.alt + Math.sin(f.t) * 2, 1, dt);
            f.yaw = f.yaw + angDiff(f.yaw, Math.atan2(-dx, -dz)) * (1 - Math.exp(-3 * dt));
            rig.rotor.rotation.y += dt * 30; rig.body.rotation.x = 0.12;
            break;
          }
          case "jet": {
            // strafing passes: straight lines over the silverback, turning far away
            const sp = d.speed; f.x += -Math.sin(f.yaw) * sp * dt; f.z += -Math.cos(f.yaw) * sp * dt;
            if (dist > 160) { f.yaw = f.yaw + angDiff(f.yaw, Math.atan2(-dx, -dz)) * (1 - Math.exp(-1.6 * dt)); }
            rig.body.rotation.z = Math.sin(f.t * 0.8) * 0.3;
            f.y = damp(f.y, f.alt, 1, dt);
            if (dist < 50 && f.cd > 1) { f.cd = 0.6; sfx("e_jet", { pan: this.panOf(f.x, f.z), gap: 1.5 }); }
            break;
          }
          case "drone": {
            const sp = d.speed; f.x += (dx / dist) * sp * dt; f.z += (dz / dist) * sp * dt; f.y = damp(f.y, dist < 12 ? py : f.alt, 2, dt);
            f.yaw = Math.atan2(-dx, -dz);
            if (dist < 4.5 && Math.abs(f.y - py) < 5) { this.hurt(f.dmg, f.x, f.z); this.killFoe(f, false); sfx("boom", { gain: 0.5 }); continue; }
            break;
          }
        }
      }
      // shooting
      f.cd -= dt;
      if (!stunned && f.cd <= 0 && dist < d.range && f.id !== "drone") {
        f.cd = 1 / d.rate * (0.8 + Math.random() * 0.5);
        const mz = rig.muzzle; this.v1.set(mz.x, mz.y, mz.z).applyAxisAngle(this.yAxis, f.yaw); const sx = f.x + this.v1.x, sy = f.y + this.v1.y, sz = f.z + this.v1.z;
        switch (f.id) {
          case "trooper": case "turret": case "chopper": f.burst = f.id === "chopper" ? 5 : 3; break;
          case "rocketeer": case "walker": this.fireShot(1, sx, sy, sz, p.x, py, p.z, 28, f.dmg); sfx("e_rocket", { pan: this.panOf(f.x, f.z), gap: 0.1 }); break;
          case "tank": case "mech": this.fireShot(f.id === "mech" ? 1 : 0, sx, sy, sz, p.x, py, p.z, f.id === "mech" ? 30 : 60, f.dmg); sfx(f.id === "mech" ? "e_rocket" : "e_cannon", { pan: this.panOf(f.x, f.z), gap: 0.1 }); this.puffs.burst(sx, sy, sz, 4, 4, 0.6, 2.5, COL.smoke); break;
          case "artillery": { const m = this.addMark(p.x + this.vel.x * 0.6, p.z + this.vel.z * 0.6, 1.6, 5, f.dmg, false); if (m) sfx("e_shell", { pan: this.panOf(f.x, f.z) }); rig.top.rotation.x = -0.3; break; }
          case "jet": { if (dist < 70) for (let k = 0; k < 3; k++) this.addMark(p.x + (Math.random() - 0.5) * 16, p.z + (Math.random() - 0.5) * 16, 1 + k * 0.25, 5, f.dmg, false); break; }
        }
      }
      if (f.burst > 0 && f.cd < 1 / d.rate - 0.12 * (4 - f.burst)) {
        f.burst--; const mz = rig.muzzle; this.v1.set(mz.x, mz.y, mz.z).applyAxisAngle(this.yAxis, f.yaw);
        this.fireShot(0, f.x + this.v1.x, f.y + this.v1.y, f.z + this.v1.z, p.x + (Math.random() - 0.5) * 3, py + (Math.random() - 0.5) * 3, p.z + (Math.random() - 0.5) * 3, 70, f.dmg * 0.5);
        sfx(f.id === "turret" ? "turret" : "e_gun", { pan: this.panOf(f.x, f.z), gap: 0.06 });
      }
      // turret dies if its roof does
      if (f.roof >= 0) { const b = this.city.buildings[f.roof]; f.y = this.bHeight(b); if (b.dead) { this.killFoe(f, true); continue; } }
      // the army falls behind: robots far behind the silverback teleport out
      if (dist > 260) { this.freeFoe(f); if (f.wave === this.wave) this.waveLeft = Math.max(0, this.waveLeft - 1); continue; }
      rig.root.position.set(f.x, f.y, f.z); rig.root.rotation.y = f.yaw;
      rig.mat.emissive.setRGB(f.flash + (frozen ? 0.2 : 0), f.flash + (frozen ? 0.5 : 0), f.flash + (frozen ? 0.7 : 0));
    }
  }
  private insideBuilding(x: number, z: number, r: number) { let inside = false; this.nearBuildings(x, z, r + 1, (b) => { if (!inside && !b.dead && b.collapse === 0 && Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r) inside = true; }); return inside; }
  private fireShot(kind: 0 | 1 | 2 | 3, sx: number, sy: number, sz: number, tx: number, ty: number, tz: number, speed: number, dmg: number) {
    const s = this.shots.find((x) => !x.on); if (!s) return;
    let dx = tx - sx, dy = ty - sy, dz = tz - sz; const d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    s.on = true; s.kind = kind; s.x = sx; s.y = sy; s.z = sz; s.vx = dx * speed; s.vy = dy * speed; s.vz = dz * speed; s.t = 0; s.dmg = dmg; s.r = kind === 1 ? 4 : 2.2; s.tx = tx; s.tz = tz;
  }
  private updateShots(dt: number) {
    const p = this.pos, sk = this.scaleK(); let ri = 0;
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i]; if (!s.on) { this.shotMesh.setMatrixAt(i, this.zero); continue; }
      s.t += dt;
      if (s.kind === 1 && s.t < 2) { const tx = p.x - s.x, ty = p.y + 4.5 * sk - s.y, tz = p.z - s.z, d = Math.hypot(tx, ty, tz) || 1, sp = Math.hypot(s.vx, s.vy, s.vz); s.vx = damp(s.vx, tx / d * sp, 1.4, dt); s.vy = damp(s.vy, ty / d * sp, 1.4, dt); s.vz = damp(s.vz, tz / d * sp, 1.4, dt); if (Math.random() < dt * 30) this.puffs.spawn(s.x, s.y, s.z, 0, 1, 0, 0.5, 1.4, COL.smoke); }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      // the silverback is a big target: a capsule from its feet to its head
      const dx = s.x - p.x, dz = s.z - p.z, inY = s.y > p.y - 0.5 && s.y < p.y + 9 * sk;
      let hit = false;
      if (inY && dx * dx + dz * dz < (3 * sk) ** 2) { hit = true; this.hurt(s.dmg, s.x - s.vx * 0.05, s.z - s.vz * 0.05); }
      if (!hit && (s.y < 0 || s.t > 3)) hit = true;
      if (hit) {
        s.on = false; this.shotMesh.setMatrixAt(i, this.zero);
        if (s.kind === 1) { this.sparks.burst(s.x, s.y, s.z, 10, 8, 0.4, 1.5, COL.fire); this.puffs.burst(s.x, s.y, s.z, 5, 4, 0.8, 3, COL.smoke); sfx("boom", { gain: 0.35, pan: this.panOf(s.x, s.z), gap: 0.08 }); }
        else this.sparks.burst(s.x, s.y, s.z, 3, 4, 0.2, 0.6, COL.red);
        continue;
      }
      if (s.kind === 1 && ri < 60) { this.v1.set(s.vx, s.vy, s.vz).normalize(); this.q1.setFromUnitVectors(this.v2.set(0, 0, -1), this.v1); this.m4.compose(this.v3.set(s.x, s.y, s.z), this.q1, this.s3.set(1, 1, 1)); this.rocketMesh.setMatrixAt(ri++, this.m4); this.shotMesh.setMatrixAt(i, this.zero); }
      else { this.v1.set(s.vx, s.vy, s.vz).normalize(); this.q1.setFromUnitVectors(this.v2.set(0, 0, 1), this.v1); this.m4.compose(this.v3.set(s.x, s.y, s.z), this.q1, this.s3.set(1, 1, 1)); this.shotMesh.setMatrixAt(i, this.m4); }
    }
    for (let k = ri; k < 60; k++) this.rocketMesh.setMatrixAt(k, this.zero);
    this.shotMesh.instanceMatrix.needsUpdate = true; this.rocketMesh.instanceMatrix.needsUpdate = true;
  }
  private addMark(x: number, z: number, dur: number, r: number, dmg: number, boss: boolean) {
    const m = this.marks.find((q) => !q.on); if (!m) return null;
    m.on = true; m.x = clamp(x, -EDGE + 2, EDGE - 2); m.z = z; m.t = 0; m.dur = dur; m.r = r; m.dmg = dmg; m.boss = boss; return m;
  }
  private updateMarks(dt: number) {
    const p = this.pos;
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i]; if (!m.on) { this.markMesh.setMatrixAt(i, this.zero); continue; }
      m.t += dt;
      // the shell falling in
      const k = m.t / m.dur; if (k > 0.55) { const y = (1 - k) * 90; this.sparks.spawn(m.x, y, m.z, 0, -40, 0, 0.12, 1.6, m.boss ? COL.red : COL.fire); }
      if (m.t >= m.dur) {
        m.on = false; this.markMesh.setMatrixAt(i, this.zero);
        sfx("boom", { gain: 0.7, pan: this.panOf(m.x, m.z), gap: 0.05 }); this.shake = Math.max(this.shake, 0.3);
        this.sparks.burst(m.x, 1, m.z, 16, 12, 0.6, 2, COL.fire); this.puffs.burst(m.x, 1, m.z, 10, 8, 1.4, 6, COL.smoke, { up: 3 }); this.rings.add(m.x, 0.5, m.z, 1, m.r * 1.4, 0.4, COL.fire, true);
        if (Math.hypot(p.x - m.x, p.z - m.z) < m.r + APE_R && p.y < 6) this.hurt(m.dmg, m.x, m.z);
        for (const c of this.cars) if (c.on && c.state === 0 && Math.hypot(c.x - m.x, c.z - m.z) < m.r) this.flingCar(c, c.x - m.x, c.z - m.z, 0.7);
        continue;
      }
      const s = m.r * (0.9 + Math.sin(m.t * 14) * 0.08);
      this.m4.compose(this.v1.set(m.x, 0.25, m.z), this.q1.identity(), this.s3.set(s, 1, s)); this.markMesh.setMatrixAt(i, this.m4);
    }
    this.markMesh.instanceMatrix.needsUpdate = true;
  }
  private hurt(dmg: number, fx: number, fz: number) {
    if (this.god || this.iT > 0 || this.hasPower("hide") || this.mode !== "play" || this.roarT > 0) return;
    const real = dmg * (1 - this.up.armor * 0.05);
    this.hp -= real; this.hurtT = 0.5; this.regenT = 0; this.shake = Math.max(this.shake, 0.25);
    const ddx = fx - this.pos.x, ddz = fz - this.pos.z, cy = this.camYaw, ahead = -ddx * Math.sin(cy) - ddz * Math.cos(cy), right = ddx * Math.cos(cy) - ddz * Math.sin(cy), ang = Math.atan2(right, ahead) * 180 / Math.PI;
    this.opts.onEvent({ type: "hurt", ang, dmg: real });
    sfx("hurt", { gap: 0.25, gain: clamp(real / 15, 0.4, 1) });
    if (this.hp <= 0) this.die();
  }
  private die() {
    this.hp = 0; this.mode = "dead"; this.deadT = 2.4; this.holding = null; this.climb = -1; this.fireHeld = false;
    sfx("die"); this.slowT = 0.8;
    this.hearts--; this.opts.onHearts(this.hearts); this.opts.onTotals({ knockdowns: 1 });
    this.outOfHearts = this.hearts <= 0;
    this.opts.onEvent({ type: "died", hearts: this.hearts });
    this.cine = { kind: "death", t: 0, dur: 2.4, a: this.v1.clone(), b: this.v1.clone(), look: this.pos.clone(), look2: this.pos.clone() };
  }
  private afterDeath() {
    if (this.outOfHearts) {
      this.outOfHearts = false; this.hearts = Math.max(START_HEARTS, 1); this.opts.onHearts(this.hearts);
      this.opts.onEvent({ type: "outOfHearts" });
      const st = this.plan.n, sec = this.secI;
      this.build(st, sec, false); this.mode = "play"; this.startSector(sec, true); this.iT = 3;
      return;
    }
    // back on its feet at the sector's start
    const s = this.city.sectors[this.secI];
    this.pos.set(0, 0, this.secI === 0 ? this.city.start.z : s.z0 - 6); this.vel.set(0, 0, 0); this.hp = this.hpMax; this.iT = 3; this.mode = "play"; this.yaw = 0; this.camYaw = 0;
    this.roarT = 1.0; sfx("respawn"); sfx("beat", { delay: 0.2 });
    this.opts.onEvent({ type: "respawn" });
  }

  // ------------------------------------------------------------ the titan
  private spawnBoss() {
    const def = BOSSES[this.plan.boss], rig = new TitanRig(def), area = this.city.sectors[this.secI];
    const z = (area.z0 + area.z1) / 2 - 10;
    this.boss = { rig, def, hp: this.plan.bossHp, max: this.plan.bossHp, x: 0, y: rig.flyH, z, yaw: 0, t: 0, cd: 3.5, move: "", mt: 0, rage: false, walk: 0, atk: 0, dead: false, deadT: 0, stun: 0, hurt: 0, vx: 0, vz: 0, ringR: 0, ringOn: false, ringHit: false, beamA: 0, beamD: 0, mi: 0, orbit: 0 };
    rig.root.position.set(0, rig.flyH, z); this.scene.add(rig.root);
    // the plaza is cleared of traffic and the titan arrives with a reveal
    sfx("boss"); sfx("boss_roar", { delay: 1.2 });
    this.opts.onEvent({ type: "boss", name: def.name, title: def.title });
    if (!this.bot) { this.mode = "cine"; this.cine = { kind: "boss", t: 0, dur: 3.2, a: new THREE.Vector3(30 * def.size + rig.radius, 6, 2.4), b: this.v1.clone(), look: new THREE.Vector3(0, rig.flyH + rig.height * 0.4, z), look2: this.v1.clone() }; }
  }
  private hitBoss(dmg: number, x: number, y: number, z: number) {
    const b = this.boss!; if (b.dead) return;
    const k = b.stun > 0 ? 1.5 : 1;
    b.hp -= dmg * k; b.hurt = 0.3; sfx("boss_hit", { gap: 0.1, pan: this.panOf(x, z) }); this.sparks.burst(x, y, z, 6, 8, 0.3, 1, tmpC.set(b.def.glow));
    if (!b.rage && b.hp < b.max * 0.5) { b.rage = true; this.opts.onEvent({ type: "enrage", name: b.def.name }); sfx("boss_roar"); this.shake = 0.6; }
    if (b.hp <= 0) this.killBoss();
  }
  private killBoss() {
    const b = this.boss!; b.dead = true; b.hp = 0; b.deadT = 0; this.bossBeam.visible = false;
    for (const f of this.foes) if (f.on) this.killFoe(f, false);
    for (const m of this.marks) m.on = false;
    const coins = Math.round(400 + this.plan.n * 6), gems = 2 + Math.floor(this.plan.n / 50);
    this.addCoins(coins); this.gems += gems; this.opts.onGems(this.gems);
    sfx("boss_down"); this.slowT = 2.2; this.shake = 1.2;
    this.opts.onEvent({ type: "bossDown", name: b.def.name, coins }); this.opts.onTotals({ titans: 1 });
    this.mode = "cine"; this.cine = { kind: "bossDie", t: 0, dur: 3.2, a: new THREE.Vector3(40 + b.rig.radius, b.y + 10, 0.8), b: this.v1.clone(), look: new THREE.Vector3(b.x, b.y + b.rig.height * 0.4, b.z), look2: this.v1.clone() };
    this.stageCoins += coins;
  }
  private updateBoss(dt: number) {
    const b = this.boss!, rig = b.rig, p = this.pos; b.t += dt; b.hurt = Math.max(0, b.hurt - dt);
    const st = this.tst; st.walk = b.walk; st.atk = b.atk; st.hurt = b.hurt; st.dead = b.dead ? Math.min(1, b.deadT) : 0; st.t = b.t; st.look = 0;
    if (b.dead) {
      b.deadT += dt;
      if (Math.random() < dt * 8) { const x = b.x + (Math.random() - 0.5) * rig.radius * 2, y = b.y + Math.random() * rig.height, z = b.z + (Math.random() - 0.5) * rig.radius * 2; this.sparks.burst(x, y, z, 14, 10, 0.6, 2.4, COL.fire); this.puffs.burst(x, y, z, 6, 6, 1.4, 6, COL.smoke, { up: 2 }); sfx("boom", { gain: 0.6, gap: 0.12 }); }
      if (rig.flyH > 0) b.y = Math.max(0, b.y - dt * 14);
      rig.root.position.set(b.x, b.y - Math.max(0, b.deadT - 1.5) * 3, b.z);
      st.dead = Math.min(1, b.deadT); rig.animate(st, dt);
      if (b.deadT > 3.6) rig.root.visible = false;
      return;
    }
    const dx = p.x - b.x, dz = p.z - b.z, dist = Math.hypot(dx, dz) || 1, face = Math.atan2(-dx, -dz);
    const fast = b.rage ? 0.7 : 1, def = b.def;
    b.stun = Math.max(0, b.stun - dt);
    // movement between attacks: walk toward the silverback; fliers circle it
    if (!b.move && b.stun <= 0) {
      if (rig.flyH > 0) { b.orbit += dt * 0.25; const R = 38, tx = p.x + Math.cos(b.orbit) * R, tz = p.z + Math.sin(b.orbit) * R; b.x = damp(b.x, tx, 0.6, dt); b.z = damp(b.z, tz, 0.6, dt); b.y = damp(b.y, rig.flyH + Math.sin(b.t) * 2, 1, dt); b.walk = 0.5; }
      else { const sp = dist > rig.radius + 16 ? 5 * (b.rage ? 1.3 : 1) : 0; b.x += (dx / dist) * sp * dt; b.z += (dz / dist) * sp * dt; b.walk = damp(b.walk, sp > 0 ? 1 : 0, 4, dt); if (sp > 0 && Math.sin(b.t * 3.2) > 0.97) { sfx("e_mech", { gap: 0.25, pan: this.panOf(b.x, b.z) }); this.shake = Math.max(this.shake, 0.15); } }
      b.yaw = b.yaw + angDiff(b.yaw, face) * (1 - Math.exp(-2 * dt));
      b.cd -= dt;
      if (b.cd <= 0) { b.move = def.moves[b.mi++ % def.moves.length]; b.mt = 0; b.atk = 0; }
    }
    if (b.stun > 0) { b.walk = 0; b.atk = damp(b.atk, 0, 4, dt); if (Math.random() < dt * 6) this.sparks.burst(b.x, b.y + rig.height * 0.8, b.z, 3, 4, 0.4, 0.8, COL.spark); }
    // attacks
    if (b.move) {
      b.mt += dt; const m = b.move;
      const barrage = m === "missiles" || m === "volley" || m === "rocks" || m === "icicles" || m === "bubbles" || m === "drop" || m === "broadside" || m === "lava";
      const sweep = m === "laser" || m === "breath" || m === "sting" || m === "cannon" || m === "gatling" || m === "steam" || m === "claw";
      const rush = m === "charge" || m === "dive" || m === "burrow";
      if (barrage) {
        b.atk = Math.min(1, b.mt * 2);
        if (b.mt < dt * 1.5) { sfx("missile"); sfx("warn", { delay: 0.1 }); const n = 6 + (b.rage ? 4 : 0) + Math.min(4, Math.floor(this.plan.n / 100)); for (let k = 0; k < n; k++) { const a = Math.random() * Math.PI * 2, r = k === 0 ? 0 : 4 + Math.random() * 16; this.addMark(p.x + Math.cos(a) * r + this.vel.x * 0.5, p.z + Math.sin(a) * r + this.vel.z * 0.5, 1.4 + k * 0.08, m === "lava" || m === "bubbles" ? 6 : 4.5, 18 * this.plan.dmgMul, true); }
          for (let k = 0; k < rig.muzzles.length; k++) { this.v1.copy(rig.muzzles[k]).multiplyScalar(def.size).applyAxisAngle(this.yAxis, b.yaw); this.sparks.burst(b.x + this.v1.x, b.y + this.v1.y, b.z + this.v1.z, 10, 8, 0.4, 1.6, COL.fire); this.puffs.burst(b.x + this.v1.x, b.y + this.v1.y, b.z + this.v1.z, 6, 5, 1, 4, COL.smoke, { up: 3 }); } }
        if (b.mt > 1.2) this.endMove(fast);
      } else if (sweep) {
        if (b.mt < 1.0) { b.atk = b.mt; if (b.mt < dt * 1.5) { b.beamA = face; sfx("laser_charge"); } b.beamA = b.beamA + angDiff(b.beamA, face) * (1 - Math.exp(-3 * dt)); this.drawBossBeam(b, b.beamA, 0.12); }
        else if (b.mt < 2.8) {
          if (b.mt - dt < 1.0) sfx(m === "gatling" ? "e_gun" : "laser");
          const sweepA = b.beamA + Math.sin((b.mt - 1) * 1.8) * 0.5;
          const reach = this.drawBossBeam(b, sweepA, 1);
          // burn along the beam's line on the ground
          const ex = b.x - Math.sin(sweepA) * reach, ez = b.z - Math.cos(sweepA) * reach;
          const segD = this.segDist(p.x, p.z, b.x, b.z, ex, ez);
          if (segD < 3.4 + APE_R && p.y < 10) this.hurt(32 * this.plan.dmgMul * dt * 3, ex, ez);
          if (Math.random() < 0.7) this.sparks.spawn(ex, 0.5, ez, (Math.random() - 0.5) * 8, 4 + Math.random() * 6, (Math.random() - 0.5) * 8, 0.4, 1.4, COL.fire);
          this.nearBuildings(ex, ez, 4, (bd) => { if (!bd.dead) this.hitBuilding(bd, 60 * dt, ex, 3, ez); });
          if (m === "gatling" && Math.random() < dt * 20) sfx("e_gun", { gap: 0.05 });
        } else { this.bossBeam.visible = false; this.endMove(fast); }
      } else if (rush) {
        if (b.mt < 0.8) { b.atk = b.mt; b.yaw = b.yaw + angDiff(b.yaw, face) * (1 - Math.exp(-5 * dt)); if (b.mt < dt * 1.5) { sfx("charge"); b.vx = (dx / dist); b.vz = (dz / dist); } b.vx = dx / dist; b.vz = dz / dist; }
        else if (b.mt < 2.2) {
          const sp = 30 * (b.rage ? 1.15 : 1); b.x += b.vx * sp * dt; b.z += b.vz * sp * dt; b.walk = 1.6;
          if (rig.flyH > 0) b.y = damp(b.y, 6, 4, dt);
          b.x = clamp(b.x, -EDGE + rig.radius, EDGE - rig.radius);
          // smashes buildings in its way and the silverback if it connects
          this.nearBuildings(b.x, b.z, rig.radius, (bd) => { if (!bd.dead) this.hitBuilding(bd, 400 * dt, b.x, 4, b.z); });
          if (Math.hypot(p.x - b.x, p.z - b.z) < rig.radius * def.size + APE_R + 1 && p.y < b.y + rig.height) { this.hurt(26 * this.plan.dmgMul, b.x, b.z); this.vel.x += b.vx * 20; this.vel.z += b.vz * 20; this.vel.y = 10; this.grounded = false; b.mt = 2.2; }
          if (Math.random() < dt * 12) this.puffs.spawn(b.x, 1, b.z, 0, 2, 0, 1, 5, COL.dust);
        } else { b.stun = 2 + (rig.flyH > 0 ? 1.5 : 0); this.shake = Math.max(this.shake, 0.5); sfx("stomp"); this.puffs.burst(b.x, 1, b.z, 16, 10, 1.4, 7, COL.dust, { up: 2 }); this.endMove(fast); }
      } else if (m === "stomp" || m === "slam") {
        if (b.mt < 0.9) { b.atk = b.mt * 1.1; if (b.mt < dt * 1.5) sfx("warn"); }
        else if (!b.ringOn && b.ringR === 0) { b.ringOn = true; b.ringR = rig.radius * def.size; b.ringHit = false; sfx("stomp"); this.shake = 0.8; this.rings.add(b.x, 0.4, b.z, rig.radius, 40, 1.1, tmpC.set(def.glow), true); this.puffs.burst(b.x, 1, b.z, 20, 14, 1.4, 7, COL.dust, { up: 2 }); }
        if (b.ringOn) {
          b.ringR += dt * 34;
          const pd = Math.hypot(p.x - b.x, p.z - b.z);
          if (!b.ringHit && Math.abs(pd - b.ringR) < 2.5 && p.y < 1.5) { b.ringHit = true; this.hurt(22 * this.plan.dmgMul, b.x, b.z); }
          for (const c of this.cars) if (c.on && c.state === 0 && Math.abs(Math.hypot(c.x - b.x, c.z - b.z) - b.ringR) < 2) this.flingCar(c, c.x - b.x, c.z - b.z, 0.8);
          if (b.ringR > 40) { b.ringOn = false; b.ringR = 0; this.endMove(fast); }
        }
      } else {
        // summon: drones or troopers drop in
        if (b.mt < dt * 1.5) { sfx("summon"); const n = 4 + (b.rage ? 2 : 0); for (let k = 0; k < n; k++) this.spawnFoe(k % 2 ? "drone" : this.plan.sectors[this.secI].foes.includes("rocketeer") ? "rocketeer" : "trooper", -1, b.x + (Math.random() - 0.5) * 30, b.z + (Math.random() - 0.5) * 30); }
        b.atk = Math.max(0, 1 - b.mt);
        if (b.mt > 1.4) this.endMove(fast);
      }
    }
    if (!b.move) b.atk = damp(b.atk, 0, 3, dt);
    st.walk = b.walk; st.atk = b.atk; st.look = clamp(angDiff(b.yaw, face), -0.8, 0.8);
    rig.root.position.set(b.x, b.y, b.z); rig.root.rotation.y = b.yaw;
    rig.animate(st, dt);
  }
  private endMove(fast: number) { const b = this.boss!; b.move = ""; b.cd = (2.2 + Math.random() * 1.6) * fast; b.atk = 0; this.bossBeam.visible = false; }
  private drawBossBeam(b: NonNullable<Game["boss"]>, a: number, k: number) {
    const rig = b.rig, mz = rig.muzzles[0];
    this.v1.copy(mz).multiplyScalar(b.def.size).applyAxisAngle(this.yAxis, b.yaw); const sx = b.x + this.v1.x, sy = b.y + this.v1.y, sz = b.z + this.v1.z;
    const reach = Math.max(20, Math.min(60, Math.hypot(this.pos.x - b.x, this.pos.z - b.z) + 10));
    const ex = b.x - Math.sin(a) * reach, ez = b.z - Math.cos(a) * reach;
    this.bossBeam.visible = true; this.bossBeam.position.set(sx, sy, sz); this.bossBeam.lookAt(ex, 0.3, ez);
    const len = Math.hypot(ex - sx, 0.3 - sy, ez - sz), w = k < 0.5 ? 0.15 : 1.1 + Math.sin(this.t * 40) * 0.2;
    this.bossBeam.scale.set(w, w, len); (this.bossBeam.material as THREE.MeshBasicMaterial).color.set(b.def.glow); (this.bossBeam.material as THREE.MeshBasicMaterial).opacity = k < 0.5 ? 0.5 : 0.95;
    return reach;
  }
  private segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
    const vx = bx - ax, vz = bz - az, l = vx * vx + vz * vz || 1, t = clamp(((px - ax) * vx + (pz - az) * vz) / l, 0, 1);
    return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
  }

  // ------------------------------------------------------------ pickups, coins, combos
  private spawnPick(kind: Pick["kind"], x: number, y: number, z: number) {
    const pk = this.picks.find((q) => !q.on && q.kind === kind); if (!pk) return;
    pk.on = true; pk.x = x; pk.y = Math.max(1, y); pk.z = z; pk.vx = (Math.random() - 0.5) * 10; pk.vy = 8 + Math.random() * 8; pk.vz = (Math.random() - 0.5) * 10; pk.t = 0;
  }
  private addCoinsAt(x: number, y: number, z: number, n: number) { for (let k = 0; k < n; k++) this.spawnPick(0, x, y, z); }
  private addCoins(n: number) { if (n <= 0) return; const k = apeById(this.ape).id === "gold" ? 1.2 : 1; this.coins += Math.round(n * k); this.stageCoins += n; this.opts.onCoins(this.coins); this.opts.onTotals({ coins: Math.round(n * k) }); }
  private addCombo(n: number) { this.combo += n; this.comboShowT = 2.5; if (n > 0 && this.combo >= 10 && this.combo % 10 < n) { sfx("combo"); this.addCoins(Math.floor(this.combo / 2)); } }
  private updatePicks(dt: number, collect: boolean) {
    const p = this.pos, mag = this.hasPower("magnet") ? 40 : 6 + this.up.magnet * 1.6, cy = p.y + 3;
    const counts = [0, 0, 0, 0, 0, 0];
    for (const pk of this.picks) {
      const im = this.pickMesh[pk.kind];
      if (!pk.on) { im.setMatrixAt(pk.slot, this.zero); continue; }
      pk.t += dt;
      const dx = p.x - pk.x, dy = cy - pk.y, dz = p.z - pk.z, d = Math.hypot(dx, dy, dz);
      if (collect && pk.t > 0.4 && d < mag) { const sp = 30 + (mag - d) * 2; pk.x += dx / d * sp * dt; pk.y += dy / d * sp * dt; pk.z += dz / d * sp * dt; }
      else { pk.vy -= 30 * dt; pk.x += pk.vx * dt; pk.y += pk.vy * dt; pk.z += pk.vz * dt; const gh = 1; if (pk.y < gh) { pk.y = gh; pk.vy = Math.abs(pk.vy) * 0.35; pk.vx *= 0.6; pk.vz *= 0.6; } }
      if (collect && d < 3.5) { pk.on = false; im.setMatrixAt(pk.slot, this.zero); this.collect(pk); continue; }
      if (pk.t > 20 && pk.kind === 0) { pk.on = false; im.setMatrixAt(pk.slot, this.zero); continue; }
      const s = pk.kind === 0 ? 1 : 1.3, bob = Math.sin(this.t * 4 + pk.slot) * 0.2;
      this.e1.set(0, this.t * 3 + pk.slot, 0); this.q1.setFromEuler(this.e1); this.m4.compose(this.v1.set(pk.x, pk.y + 0.4 + bob, pk.z), this.q1, this.s3.set(s, s, s)); im.setMatrixAt(pk.slot, this.m4);
      counts[pk.kind]++;
    }
    for (const im of this.pickMesh) im.instanceMatrix.needsUpdate = true;
  }
  private collect(pk: Pick) {
    const p = this.pos;
    switch (pk.kind) {
      case 0: this.addCoins(1); sfx("coin", { gap: 0.03, rate: 0.95 + Math.random() * 0.15 }); break;
      case 1: this.gems++; this.opts.onGems(this.gems); this.opts.onTotals({}); sfx("gem"); this.opts.onEvent({ type: "toast", text: "+1 gem", tone: "good" }); break;
      case 2: if (this.hearts < this.heartCap) { this.hearts++; this.opts.onHearts(this.hearts); this.opts.onEvent({ type: "toast", text: "+1 heart", tone: "good" }); } else { this.addCoins(25); } sfx("heart"); break;
      case 3: this.hp = Math.min(this.hpMax, this.hp + this.hpMax * 0.35); sfx("banana"); this.sparks.burst(p.x, p.y + 5, p.z, 10, 5, 0.6, 1, COL.gold); break;
      case 4: this.ammo = this.gaunt.ammo; sfx("cell"); this.opts.onEvent({ type: "toast", text: "Gauntlet charged", tone: "good" }); break;
      case 5: { const id = POWERS[Math.floor(Math.random() * POWERS.length)].id; this.stored[id] = (this.stored[id] ?? 0) + 1; this.opts.onPowers({ ...this.stored }); sfx("power"); this.opts.onEvent({ type: "toast", text: `${POWERS.find((x) => x.id === id)!.name} stored`, tone: "good" }); break; }
    }
  }
  private updateGates(dt: number) {
    for (const g of this.gates) {
      const m = g.mesh.material as THREE.MeshBasicMaterial; m.map!.offset.y -= dt * 0.4;
      if (g.open > 0 && g.open < 1) { g.open = Math.min(1, g.open + dt * 1.2); m.opacity = 0.55 * (1 - g.open); g.mesh.scale.y = 1 - g.open * 0.9; if (g.open >= 1) g.mesh.visible = false; if (Math.random() < 0.6) this.sparks.spawn((Math.random() - 0.5) * EDGE * 2, Math.random() * 30, g.z, 0, -6, 0, 0.6, 2, tmpC.set(this.plan.region.glow)); }
      else if (g.open === 0) m.opacity = 0.45 + Math.sin(this.t * 3) * 0.1;
    }
    // walking through an open gate starts the next sector
    if (this.secDone && this.secI < this.plan.sectors.length - 1) {
      const s = this.city.sectors[this.secI];
      if (this.pos.z < s.gateZ - 4) this.startSector(this.secI + 1, true);
    }
    // the objective arrow above the silverback's head
    const tgt = this.objectiveTarget();
    if (tgt && this.mode === "play") {
      this.arrow.visible = true; const ax = tgt.x - this.pos.x, az = tgt.z - this.pos.z;
      this.arrow.position.set(this.pos.x, this.pos.y + 12 * this.scaleK() + Math.sin(this.t * 3) * 0.4, this.pos.z); this.arrow.rotation.set(0, Math.atan2(-ax, -az), 0);
    } else this.arrow.visible = false;
    // beacons over landmarks, towers and trucks to destroy
    let bi = 0; const sp = this.plan.sectors[this.secI];
    if (!this.secDone && (sp.kind === "crown" || sp.kind === "siege")) for (const b of this.city.buildings) { if (bi >= 16) break; if (b.dead || b.sector !== this.secI || !(sp.kind === "crown" ? b.crown : b.gen)) continue; this.m4.compose(this.v1.set(b.x, 0, b.z), this.q1.identity(), this.s3.set(b.w * 0.25 + 2, 220, b.w * 0.25 + 2)); this.beacons.setMatrixAt(bi++, this.m4); }
    if (!this.secDone && sp.kind === "convoy") for (const tr of this.trucks) { if (bi >= 16) break; if (!tr.on) continue; this.m4.compose(this.v1.set(tr.x, 0, tr.z), this.q1.identity(), this.s3.set(2.5, 120, 2.5)); this.beacons.setMatrixAt(bi++, this.m4); }
    for (let k = bi; k < 16; k++) this.beacons.setMatrixAt(k, this.zero);
    this.beacons.instanceMatrix.needsUpdate = true;
  }
  private objectiveTarget(): { x: number; z: number } | null {
    const sp = this.plan.sectors[this.secI], p = this.pos;
    if (this.secDone) { const s = this.city.sectors[this.secI]; return this.secI < this.plan.sectors.length - 1 ? { x: 0, z: s.gateZ - 8 } : null; }
    let best: { x: number; z: number } | null = null, bd = Infinity;
    const take = (x: number, z: number) => { const d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < bd) { bd = d; best = { x, z }; } };
    if (sp.kind === "crown" || sp.kind === "siege") { for (const b of this.city.buildings) if (!b.dead && b.sector === this.secI && (sp.kind === "crown" ? b.crown : b.gen)) take(b.x, b.z); }
    else if (sp.kind === "convoy") { for (const tr of this.trucks) if (tr.on) take(tr.x, tr.z); }
    else if (sp.kind === "boss" && this.boss && !this.boss.dead) take(this.boss.x, this.boss.z);
    else if (sp.kind === "army") { for (const f of this.foes) if (f.on && !f.air) take(f.x, f.z); }
    else if (sp.kind === "rampage") { if (bd === Infinity) for (const b of this.city.buildings) if (!b.dead && b.sector === this.secI && Math.abs(b.z - p.z) < 120) take(b.x, b.z); }
    return best;
  }

  // ------------------------------------------------------------ next stage
  private nextStage() {
    const pl = this.plan, n = pl.n + 1;
    const gems = pl.n % 10 === 0 ? 3 : 1; this.gems += gems; this.opts.onGems(this.gems);
    this.opts.onEvent({ type: "stageClear", n: pl.n, label: pl.label, coins: this.stageCoins, gems });
    this.opts.onTotals({ stages: 1 }); this.opts.onCheckpoint(n, 0);
    sfx("stage_clear");
    this.build(n, 0, false);
    this.mode = "cine"; this.startIntro(false);
  }

  // ------------------------------------------------------------ the bot (art and clip scripts)
  private updateBot(dt: number) {
    this.botT -= dt; const p = this.pos;
    let tx = 0, tz = 0, ok = false, reach = 7, target: "foe" | "bld" | "boss" | "gate" = "gate";
    if (this.boss && !this.boss.dead) { tx = this.boss.x; tz = this.boss.z; ok = true; reach = this.boss.rig.radius * this.boss.def.size + 5; target = "boss"; }
    if (!ok) { let bd = 40 * 40; for (const f of this.foes) { if (!f.on || f.air) continue; const d = (f.x - p.x) ** 2 + (f.z - p.z) ** 2; if (d < bd) { bd = d; tx = f.x; tz = f.z; ok = true; target = "foe"; } } }
    if (!ok) { const o = this.objectiveTarget() as { x: number; z: number } | null; if (o) { tx = o.x; tz = o.z; ok = true; target = this.secDone ? "gate" : "bld"; } }
    if (!ok) { this.setMove(0, 0); return; }
    // to the gate: back to the middle of the boulevard first, then straight down it
    if (target === "gate") { reach = 0; tz -= 6; if (Math.abs(p.x) > 6) { tx = 0; tz = Math.max(tz, p.z - 8); } }
    if (target === "bld" && !this.secDone) {
      // the nearest standing building in this sector
      let bd = Infinity; for (const b of this.city.buildings) { if (b.dead || b.collapse > 0 || b.sector !== this.secI) continue; const cx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2), cz = clamp(p.z, b.z - b.d / 2, b.z + b.d / 2), d = (cx - p.x) ** 2 + (cz - p.z) ** 2 + (b.crown || b.gen ? -200 : 0); if (d < bd) { bd = d; tx = cx; tz = cz; } }
      reach = 3.5;
    }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    // move in camera space
    const want = d > reach ? 1 : 0, cy = this.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
    const nx = dx / (d || 1), nz = dz / (d || 1);
    this.setMove((nx * rx + nz * rz) * want, (nx * fx + nz * fz) * want);
    if (d <= reach + 1 && target !== "gate") { if (this.punchCd <= 0) this.smash(); }
    this.fireHeld = target === "foe" || target === "boss" || this.foes.some((f) => f.on && f.air && Math.hypot(f.x - p.x, f.z - p.z) < 60);
    if (this.botT <= 0) {
      this.botT = 2 + Math.random() * 2;
      if (target === "bld" && Math.random() < 0.3 && this.grounded) { this.jump(); this.botJump = 0.45; }
      if (this.hp < this.hpMax * 0.4 && (this.stored.feast ?? 0) > 0) this.usePower("feast");
      if (this.roarCd <= 0 && this.foes.filter((f) => f.on && Math.hypot(f.x - p.x, f.z - p.z) < 25).length >= 3) this.roar();
      // lift a car and hurl it at the army or the titan
      if ((target === "foe" || target === "boss") && !this.holding && this.grounded && this.climb < 0 && Math.random() < 0.55 && this.cars.some((c) => c.on && (c.state === 0 || c.state === 4) && Math.hypot(c.x - p.x, c.z - p.z) < 8)) { this.grab(); this.botHold = 0.8; }
    }
    if (this.holding) { this.botHold -= dt; this.setMove(0, 0); if (this.botHold <= 0) this.throwHeld(); }
    if (this.botJump > 0) { this.botJump -= dt; if (this.botJump <= 0 && !this.grounded) this.smash(); }
  }

  // ------------------------------------------------------------ camera & world
  private updateCamera(dt: number) {
    const p = this.pos, sk = this.scaleK(), far = this.settings.far ? 1.3 : 1;
    // follow behind the direction of travel unless the player is steering the camera
    this.lookT = Math.max(0, this.lookT - dt);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (!this.camHold && this.lookT <= 0 && sp > 4 && this.climb < 0) { const want = Math.atan2(-this.vel.x, -this.vel.z); this.camYaw = this.camYaw + angDiff(this.camYaw, want) * (1 - Math.exp(-1.6 * dt)); }
    let dist = 24 * far * sk + (this.boss && !this.boss.dead ? 8 : 0) + (this.climb >= 0 ? 6 : 0), pitch = this.camPitch + (this.climb >= 0 ? 0.15 : 0);
    if (this.roarT > 0) { dist *= 0.7; pitch = 0.12; }
    this.camDist = damp(this.camDist, dist, 3, dt);
    const lookY = p.y + 6 * sk;
    let cx = p.x + Math.sin(this.camYaw) * Math.cos(pitch) * this.camDist, cz = p.z + Math.cos(this.camYaw) * Math.cos(pitch) * this.camDist, cyy = lookY + Math.sin(pitch) * this.camDist;
    // don't hide behind a tower: pull in front of the first building in the way
    for (let k = 1; k <= 6; k++) {
      const t = k / 6, x = p.x + (cx - p.x) * t, z = p.z + (cz - p.z) * t, y = lookY + (cyy - lookY) * t;
      let blocked = false; this.nearBuildings(x, z, 1, (b) => { if (!blocked && !b.dead && b.collapse === 0 && Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1 && y < this.bHeight(b)) blocked = true; });
      if (blocked) { const tt = Math.max(0.35, t - 0.12); cx = p.x + (cx - p.x) * tt; cz = p.z + (cz - p.z) * tt; cyy = lookY + (cyy - lookY) * tt + 3; break; }
    }
    this.camPos.set(cx, Math.max(2, cyy), cz);
    this.camera.position.lerp(this.camPos, 1 - Math.exp(-10 * dt));
    this.camLook.set(p.x, lookY, p.z);
    if (this.boss && !this.boss.dead) { this.camLook.x = damp(this.camLook.x, (p.x * 2 + this.boss.x) / 3, 1, 1); this.camLook.y += 2; this.camLook.z = (p.z * 2 + this.boss.z) / 3; }
    this.camera.lookAt(this.camLook);
    this.setFov(this.w < this.h ? 70 : 58);
    this.applyShake(dt);
  }
  private applyShake(dt: number) {
    if (!this.settings.shake) { this.shake = 0; return; }
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (this.shake > 0) { const s = this.shake * this.shake * 0.9; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s; this.camera.position.z += (Math.random() - 0.5) * s; }
  }
  private updateWorld(dt: number, dt0: number) {
    this.sparks.update(dt); this.puffs.update(dt); this.rings.update(dt, this.camera); this.streaks.update(dt); this.debris.update(dt);
    if (this.flashT > 0) this.flashT -= dt0;
    const fl = this.scenery?.flashOut ?? 0;
    this.hemi.intensity = this.plan.region.amb * 1.15 * (this.plan.night && !this.plan.region.night ? 0.8 : 1) + fl * 0.8 + (this.flashT > 0 ? 0.6 : 0);
  }
  private updateRig(dt: number) {
    const r = this.rig, pz = this.pose, sk = this.scaleK();
    r.root.position.copy(this.pos); r.root.rotation.y = this.yaw; r.root.scale.setScalar(2.6 * damp(r.root.scale.x / 2.6, sk, 4, dt));
    pz.t = this.t; pz.run = this.climb >= 0 ? 0 : this.runK; pz.phase = this.phase; pz.air = this.grounded || this.climb >= 0 ? 0 : 1;
    pz.punch = this.punchT > 0 ? 1 - this.punchT / 0.3 : 0; pz.side = this.punchSide; pz.slam = this.slamT > 0 ? this.slamT / 0.42 : this.slamFall ? 0.6 : 0;
    pz.hold = this.holding ? 1 : 0; pz.throwT = this.throwT > 0 ? this.throwT / 0.35 : 0; pz.roar = this.roarT > 0 ? Math.min(1, this.roarT) * (this.roarT > 0.35 ? 0.7 : 1) : 0;
    pz.hurt = this.hurtT; pz.down = this.mode === "dead" ? this.downT : 0; pz.charge = 0;
    if (this.climb >= 0) { pz.hold = 0.8; pz.run = 0; pz.air = 0; pz.phase = this.t * 10; }
    r.pose(pz, dt);
    r.setGlow(this.hasPower("rage") || this.roarBuffT > 0 ? "#FF3A3A" : apeById(this.ape).glow);
    r.root.visible = !(this.iT > 0 && this.mode === "play" && Math.floor(this.t * 12) % 2 === 0 && this.iT < 2.5);
  }
  private panOf(x: number, z: number) {
    const dx = x - this.camera.position.x, dz = z - this.camera.position.z;
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    return clamp((dx * rx + dz * rz) / 40, -1, 1);
  }

  // ------------------------------------------------------------ HUD
  private pushHud() {
    const pl = this.plan, sp = pl.sectors[this.secI], ob = this.objective();
    this.opts.onHud({
      mode: this.mode, hp: Math.max(0, this.hp), hpMax: this.hpMax, hearts: this.hearts, heartCap: this.heartCap, coins: this.coins, gems: this.gems, stage: pl.n, label: pl.label, region: pl.region.name, codename: pl.codename, twist: pl.twistText,
      secI: this.secI, secN: pl.sectors.length, secKind: sp.kind, secName: sp.name, objective: this.secDone ? (this.secI < pl.sectors.length - 1 ? "Sector clear · head through the gate" : "Titan down!") : ob.text, progress: this.secDone ? 1 : clamp(ob.p, 0, 1),
      boss: this.boss && !this.boss.dead ? { name: this.boss.def.name, hp: this.boss.hp, max: this.boss.max, rage: this.boss.rage } : null,
      gaunt: this.gaunt.id, gauntName: this.gaunt.name, ammo: this.ammo, ammoMax: this.gaunt.ammo, bomb: this.bomb, bombs: this.bombs[this.bomb] ?? 0,
      powers: this.powers.map((p) => ({ id: p.id, t: p.t, dur: p.dur })), stored: { ...this.stored }, combo: this.combo, roar: 1 - this.roarCd / this.roarMax, holding: !!this.holding, rage: this.hasPower("rage") || this.roarBuffT > 0,
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.gov.dispose(); window.removeEventListener("resize", this.resize);
    this.music.dispose(); this.live.off(); resetSfx();
    this.clearStage();
    for (const tr of this.trucks) this.scene.remove(tr.mesh);
    this.rigPool.forEach((a) => a.forEach((r) => r.dispose())); this.rigPool.clear();
    this.weather.dispose(this.scene); this.sparks.dispose(this.scene); this.puffs.dispose(this.scene); this.rings.dispose(this.scene); this.streaks.dispose(this.scene); this.debris.dispose(this.scene);
    for (const im of [this.shotMesh, this.rocketMesh, this.pshotMesh, this.markMesh, this.beacons, ...this.pickMesh]) { im.geometry.dispose(); const m = im.material as THREE.Material; if (m !== this.litMat && m !== this.glowMat) m.dispose(); im.dispose(); }
    for (const o of [this.beam, this.bossBeam, this.arrow, this.shield]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    (this.heldGlow.material as THREE.Material).dispose(); this.gateTex.dispose(); this.truckGeo.dispose();
    this.rig.dispose(); this.litMat.dispose(); this.glowMat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
// silence unused helpers kept for the art scripts
void blob; void rbox;
