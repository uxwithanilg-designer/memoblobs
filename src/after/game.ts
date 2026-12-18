// Afterglow Drive — the game. You drive a bus through a living 3D city: run your routes and stop at the bus stops while the
// passengers climb aboard, race the express line, back into tight bays, weave through rush hour, rescue the riders of
// broken-down buses — and fight the road pirates who raid the routes: their cars, getaways, convoys, drones, the
// hijacked sky train and, at the end of every stage, the pirate boss's war machine. The roof gun aims by itself; bombs
// recharge; coins, hearts, repair kits, power-ups and spare parts lie in the streets; the car wash fixes your car.
// The next job and the next stage begin by themselves. The camera follows behind your bus, swoops to each new target,
// cuts to the doors when you pull in at a stop, rises over the bay when you park, catches you from the roadside at
// speed, looks up at the boss and circles you when a stage is won.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { audio } from "@/lib/audio";
import { City, HALF, N, RAIL_Y, S as BLOCK, roadX } from "./city";
import { HeroCar, HeroMan } from "./hero";
import { Pool } from "./pool";
import { Sprites } from "./fx";
import { glowTex, puffTex, sparkTex } from "./kit";
import { personMat, shared, skyMat, vehicleMat, type Shared } from "./mat";
import { BUS_KINDS, SPORT_KINDS, CAR_INFO, TANKS, bayModel, carModel, chevronModel, chopperModel, droneModel, locoModel, personModel, pickModel, raidModel, ringModel, rotorModel, bombModel, barrierModel, turretModel, turretY, wagonModel, type CarKind, type PickKind, type RaidKind } from "./models";
import { stagePlan, KIND_TITLE, type PhaseKind, type PhasePlan, type StagePlan } from "./stages";
import { lightFor, type City as CityDef, type Light, type Mood } from "./cities";
import { BOMBS, POWERS, POWER_SECS, bombMax, bombOf, carOf, gunOf, rideOf, type BombId, type CarId, type GunId, type PowerId, type Ride, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type AgSfx } from "./sound";
import { angDiff, clamp } from "./rng";
import type { Air, BombObj, Car, Ped, Pick, Pop, Raid, Ring, Shot, Warn } from "./types";
import { collideAll, heroDrive, nextNode, paintCar, spawnCar, updateCars, freeCar, roadSpot } from "./drive";
import { damageCar, freeBomb, gangFire, heroWeapons, updateAir, updateBombs, updateRaids, updateShots, updateWarns, dropBomb, explode } from "./combat";
import { bayInfo, botGoal, dockHud, dockInfo, gangAt, goalPoint, hudTarget, onAirDown, onBag, onLand as missionLand, onBump, onHavoc, onNearMiss, onPhaseClear, onRaidDown, onWagon, onWreck, progText, setupPhase, spawnGang, updatePhase } from "./missions";
import { DOOR, freePed, panicAt, updatePeds } from "./peds";
import { clearHeat, updatePolice } from "./police";
import { Train, type Wagon } from "./train";
import { BossCtl } from "./boss";

export type Mode = "attract" | "intro" | "play" | "wrecked" | "phaseEnd" | "stageEnd";
export interface Hud {
  stage: number; stageName: string; city: string; district: string; phase: number; phases: number; kind: PhaseKind; title: string; prog: number; progText: string;
  /** your bus: its name, passengers aboard and its seats */
  rideName: string; pax: number; seats: number; dock: { text: string; k: number; ok: boolean } | null;
  hp: number; lives: number; coins: number; nitro: number; bomb: BombId; bombN: number; bombMax: number; bombCharge: number; bombKinds: BombId[]; gun: string;
  powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; target: { name: string; hp: number } | null;
  timer: number; carry: number; speed: number; mode: Mode; remix: boolean; cine: boolean; combo: number; nitroOn: boolean;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; city: string; phases: number; fresh: boolean }
  | { k: "phase"; no: number; of: number; kind: PhaseKind; title: string; hint: string; district: string }
  | { k: "phaseDone"; no: number; coins: number } | { k: "stageDone"; n: number; name: string; coins: number; score: number }
  | { k: "wrecked"; lives: number; out: boolean } | { k: "boss"; name: string } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: string; color: string } | { k: "takedown"; text: string; combo: number }
  | { k: "radio"; text: string } | { k: "hurt" } | { k: "toast"; text: string; color: string }
  | { k: "ridelost"; name: string } | { k: "flash" };
export interface GameOptions {
  stage: number; phase: number; lives: number; coins: number; autoFire: boolean;
  bus: CarId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, phase: number) => void; onTotals?: (takedowns: number, bosses: number, secs: number, riders: number) => void;
}
export interface Hero {
  x: number; z: number; y: number; vy: number; yaw: number; vx: number; vz: number; speed: number; steer: number; hp: number; max: number; nitro: number; nitroMax: number;
  inv: number; gunCD: number; gunYaw: number; airT: number; carry: number; accel: number; lat: number; drift: number; flash: number; target: number; beam: number; onRamp: number; wreck: number; resetT: number; skidT: number;
  /** barrel rolls in this jump, which way, how far round (radians) and how long the jump will last */
  rolls: number; rollDir: number; rollA: number; rollDur: number;
}
/** you on foot: health, knocked down, the stride, the pose, aiming */
export interface Man { hp: number; max: number; knock: number; ph: number; stride: number; pose: number; aiming: boolean; aimYaw: number; flash: number }
type CineKind = "stage" | "phase" | "takedown" | "jump" | "boss" | "wrecked" | "phaseEnd" | "stageEnd" | "attract" | "steal" | "stop" | "pass";
interface Cine { kind: CineKind; t: number; dur: number; x: number; z: number; y: number; a: number }

const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = new THREE.Vector3(), tC = new THREE.Color(), tE = new THREE.Euler();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 1, 0), C1 = new THREE.Color(), C2 = new THREE.Color();
const PAINTS = ["#e8303a", "#2a6aff", "#ffd23a", "#3ac86a", "#b06aff", "#ff7a1a", "#f4f4f4", "#1a1c22", "#2ad8ff", "#ff4aa8"];
export const GANG_KINDS: CarKind[] = ["racer", "muscle", "gunner", "ram", "monster"];

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer; readonly S: Shared;
  private host: HTMLElement; opts: GameOptions; overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  quality: Quality; private pr: number; gov: FrameGovernor; phone: boolean; low: boolean;
  private hemi: THREE.HemisphereLight; sunL: THREE.DirectionalLight; private amb: THREE.AmbientLight; private sky: THREE.Mesh; private pmrem: THREE.PMREMGenerator; private envRT: THREE.WebGLRenderTarget | null = null; private skyScene = new THREE.Scene();
  w = 1; h = 1; private raf = 0; private last = 0; private running = false;
  // the world
  plan!: StagePlan; phase!: PhasePlan; cityDef!: CityDef; light!: Light; city: City; heroCar: HeroCar; private builtStage = -1; private builtMood: Mood | "" = "";
  vmat: THREE.MeshStandardMaterial; carPools = new Map<CarKind, Pool>(); chopperP: Pool; droneP: Pool; rotorP: Pool; raidP = new Map<RaidKind, Pool>(); pickP = new Map<PickKind, Pool>();
  ringP: Pool; bombP: Pool; barrierP: Pool; chevron: THREE.Mesh; beacon: THREE.Mesh; guide: THREE.Mesh; bayMesh: THREE.Mesh;
  turretP = new Map<CarKind, Pool>(); pedP: Pool; pedP2: Pool; locoP: Pool; wagonP: Pool; heroMan: HeroMan; train: Train; readonly railY = RAIL_Y;
  private paintRing: Ring = { on: true, kind: "paint", x: 0, z: 0, r: 6.5, t: 0, hold: 0, need: 0, slot: -1, timer: 0, color: "#2ad8ff" };
  shotMesh: THREE.InstancedMesh; beamMesh: THREE.InstancedMesh; warnMesh: THREE.InstancedMesh; shockMesh: THREE.InstancedMesh;
  smoke: Sprites; fire: Sprites; sparks: Sprites; weather: THREE.LineSegments | null = null; private weatherPos: Float32Array | null = null; snowFx: Sprites;
  boss: BossCtl;
  // state
  mode: Mode = "attract"; stage = 1; phaseI = 0; time = 0; slow = 1; cine: Cine | null = null; private endT = 0;
  cars: Car[] = []; peds: Ped[] = []; air: Air[] = []; shots: Shot[] = []; bombs: BombObj[] = []; picks: Pick[] = []; rings: Ring[] = []; raids: Raid[] = []; warns: Warn[] = []; pops: Pop[] = []; shocks: { on: boolean; x: number; y: number; z: number; t: number; r: number; c: THREE.Color }[] = [];
  beams: { on: boolean; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; c: THREE.Color; w: number }[] = [];
  hero: Hero = { x: 0, z: 0, y: 0, vy: 0, yaw: 0, vx: 0, vz: 0, speed: 0, steer: 0, hp: 600, max: 600, nitro: 1, nitroMax: 1, inv: 0, gunCD: 0, gunYaw: 0, airT: 0, carry: 0, accel: 0, lat: 0, drift: 0, flash: 0, target: -1, beam: 0, onRamp: -1, wreck: 0, resetT: 0, skidT: 0, rolls: 0, rollDir: 1, rollA: 0, rollDur: 1 };
  ride: Ride = rideOf("coupe"); foot = false; rideR = 1.5; rideHalf = 4.5; honkT = 0; passT = 18; parkK = 0; rideBody = new THREE.Color(); rideTrim = new THREE.Color(); rideMark = false; turretTop = 2.8; stolen = 0;
  man: Man = { hp: 300, max: 300, knock: 0, ph: 0, stride: 0, pose: 0, aiming: false, aimYaw: 0, flash: 0 };
  heat = 0; heatSeen = 0; minStars = 0; copT = 2; sirenT = 2; loaded = false; private paintT = 0; jumpQueued = false;
  lives = START_LIVES; coins = 0; powers: Record<PowerId, number> = { shield: 0, magnet: 0, rage: 0, rapid: 0, nitro: 0, super: 0 };
  bombN = new Map<BombId, number>(); bombT = new Map<BombId, number>(); bombSel: BombId = "grenade"; bombKinds: BombId[] = ["grenade", "sticky"];
  prog = 0; count = 0; timer = 0; extra = 0; phaseCoins = 0; private stageCoins = 0; takedowns = 0; private bossesN = 0; private secs = 0; combo = 0; comboT = 0; private hudT = 0; shake = 0;
  lt: Car | null = null; ltSpawned = false; target: Car | null = null; vault: Ring | null = null; vaultHp = 0; vaultMax = 1; gangT = 0; pickT = 0; trafficT = 0; airT = 0; private radioT = 0; lightningT = 8;
  assist = 1; autoFire = true;
  // input
  keys = new Set<string>(); axisX = 0; axisY = 0; fireHeld = false; nitroHeld = false; brakeHeld = false; lookBack = false; autopilot = false; /** tests and clips: the autopilot plays every phase */ bot = false; private mouseFire = false;
  ap = { ni: -1, nj: -1, pi: -1, pj: -1, stuck: 0, back: 0, bombT: 0, wx: 0, wz: 0, dT: 0 };
  // camera
  camPos = new THREE.Vector3(0, 60, 60); private camLook = new THREE.Vector3(); camYaw = 0; private camDist = 1; fov = 62;
  noOverlay = false; /** art and clips: force a time of day */ moodOverride: Mood | null = null; idGen = 1;
  private engine: { osc: OscillatorNode; osc2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null; private lastGear = 0;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "ag-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "ag-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.5, 4000);
    this.S = shared();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.2); this.scene.add(this.amb);
    this.sunL = new THREE.DirectionalLight(0xffffff, 2.5); this.scene.add(this.sunL); this.scene.add(this.sunL.target);
    if (this.renderer.shadowMap.enabled) { this.sunL.castShadow = true; const s = this.sunL.shadow; s.mapSize.set(this.quality === "high" ? 2048 : 1024, this.quality === "high" ? 2048 : 1024); s.camera.near = 1; s.camera.far = 500; s.camera.left = -90; s.camera.right = 90; s.camera.top = 90; s.camera.bottom = -90; s.bias = -0.0005; s.normalBias = 0.06; }
    this.scene.fog = new THREE.Fog(0xffffff, 250, 1100);
    const sm = skyMat(this.S);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), sm); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.scene.add(this.sky);
    this.skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), sm));
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const shadows = this.renderer.shadowMap.enabled;
    this.city = new City(this.scene, this.S, this.low, shadows, glowTex());
    this.heroCar = new HeroCar(this.scene, this.S, !this.low, shadows);
    this.heroMan = new HeroMan(this.scene, this.S, shadows);
    this.vmat = this.city.vmat;
    const P = (g: THREE.BufferGeometry, cap: number, sh = false) => { const p = new Pool(g, this.vmat, cap, sh && shadows); this.scene.add(p.mesh); return p; };
    const kinds: CarKind[] = ["hatch", "sedan", "taxi", "van", "bus", "convert", "icecream", "pickup", "suv", "truck", "pod", "racer", "muscle", "gunner", "ram", "monster", "getaway", "cash", "brute", "cop", "swat", "jeep", "tank", "heavy", "coupe", "gt", "roadster", "retro", "wedge"];
    const CAP: Partial<Record<CarKind, number>> = { coupe: 6, gt: 6, roadster: 6, retro: 6, wedge: 6, bus: 10, icecream: 10, monster: 10, getaway: 6, brute: 6, cash: 10, cop: 16, swat: 8, jeep: 10, tank: 10, heavy: 5 };
    for (const k of kinds) this.carPools.set(k, P(carModel(k, this.low), CAP[k] ?? 28, true));
    for (const k of ["tank", "heavy"] as CarKind[]) this.turretP.set(k, P(turretModel(k), CAP[k]!, true));
    const pm = personMat(this.S, true).mat;
    const PP = (g: THREE.BufferGeometry, cap: number) => { const p = new Pool(g, pm, cap, shadows && this.quality === "high"); this.scene.add(p.mesh); return p; };
    this.pedP = PP(personModel(1), 40); this.pedP2 = PP(personModel(2), 20);
    this.locoP = P(locoModel(this.low), 1, true); this.wagonP = P(wagonModel(this.low), 8, true);
    this.locoP.take(); for (let k = 0; k < 8; k++) this.wagonP.take();
    this.train = new Train(this);
    this.chopperP = P(chopperModel(this.low), 12, true); this.droneP = P(droneModel(this.low), 20); this.rotorP = P(rotorModel(4.6), 12);
    for (const k of ["turret", "shack", "stash", "mast"] as RaidKind[]) this.raidP.set(k, P(raidModel(k, this.low), 14, true));
    for (const k of ["coin", "cash", "heart", "wrench", "power", "crate", "bag"] as PickKind[]) this.pickP.set(k, P(pickModel(k), k === "coin" ? 260 : 40));
    this.ringP = P(ringModel(), 14); this.bombP = P(bombModel(), 24); this.barrierP = P(barrierModel(), 24);
    this.paintRing.slot = this.ringP.take(); this.ringP.paint(this.paintRing.slot, "#2ad8ff", "#2ad8ff");
    this.bayMesh = new THREE.Mesh(bayModel(), vehicleMat(this.S, false, "#ffe04a", "#ffe04a").mat); this.bayMesh.visible = false; this.bayMesh.renderOrder = 2; this.scene.add(this.bayMesh);
    const glowM = vehicleMat(this.S, false, "#3aff8a", "#3aff8a");
    this.chevron = new THREE.Mesh(chevronModel(), glowM.mat); this.chevron.scale.setScalar(1.6); this.scene.add(this.chevron);
    this.guide = new THREE.Mesh(chevronModel(), new THREE.MeshBasicMaterial({ color: 0x2aff7a, transparent: true, opacity: 0.92, toneMapped: false })); this.guide.scale.setScalar(0.7); this.guide.renderOrder = 3; this.scene.add(this.guide);
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 160, 16, 1, true).translate(0, 80, 0), new THREE.MeshBasicMaterial({ color: "#3aff8a", transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.scene.add(this.beacon);
    // bullets, beams, warning rings, shock rings
    this.shotMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.5, 1, 2, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 260);
    this.shotMesh.frustumCulled = false; this.shotMesh.count = 260; this.shotMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 260; i++) this.shotMesh.setMatrixAt(i, HIDE); this.scene.add(this.shotMesh);
    this.beamMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 24);
    this.beamMesh.frustumCulled = false; this.beamMesh.count = 24; this.beamMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 24; i++) this.beamMesh.setMatrixAt(i, HIDE); this.scene.add(this.beamMesh);
    const rg = new THREE.RingGeometry(0.8, 1, 48); rg.rotateX(-Math.PI / 2);
    this.warnMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }), 40);
    this.warnMesh.frustumCulled = false; this.warnMesh.count = 40; this.warnMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 40; i++) this.warnMesh.setMatrixAt(i, HIDE); this.warnMesh.renderOrder = 4; this.scene.add(this.warnMesh);
    const sg = new THREE.RingGeometry(0.85, 1, 48); sg.rotateX(-Math.PI / 2);
    this.shockMesh = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 16);
    this.shockMesh.frustumCulled = false; this.shockMesh.count = 16; this.shockMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 16; i++) this.shockMesh.setMatrixAt(i, HIDE); this.scene.add(this.shockMesh);
    this.smoke = new Sprites(this.scene, puffTex(), this.low ? 300 : 700, false);
    this.fire = new Sprites(this.scene, glowTex(), this.low ? 400 : 900, true);
    this.sparks = new Sprites(this.scene, sparkTex(), this.low ? 200 : 450, true);
    this.snowFx = new Sprites(this.scene, glowTex(), this.low ? 200 : 500, false);
    this.boss = new BossCtl(this);
    // pools of state
    for (let i = 0; i < 72; i++) this.cars.push(this.blankCar(i));
    for (let i = 0; i < 60; i++) this.peds.push({ on: false, slot: -1, bi: 0, bj: 0, t: 0, dir: 1, speed: 1.4, ph: 0, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, spin: 0, state: 0, st: 0, fx: 0, fz: 0, wave: 0, stop: -1 });
    for (let i = 0; i < 16; i++) this.air.push({ on: false, kind: "drone", slot: -1, rot: -1, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, hp: 0, max: 1, t: 0, gunCD: 0, rocketCD: 0, flash: 0, orbit: 0, dead: 0, vy: 0, cop: false });
    for (let i = 0; i < 260; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, mine: false, splash: 0, home: -1, air: 1, pierce: 0, col: new THREE.Color(), size: 0.3, kind: 0, tx: 0, tz: 0, hitId: -1 });
    for (let i = 0; i < 40; i++) this.bombs.push({ on: false, def: BOMBS[0], x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, stick: -1, mine: true, state: 0, ax: 0, az: 0, life: 0, slot: -1, pool: 0 });
    for (let i = 0; i < 300; i++) this.picks.push({ on: false, kind: "coin", power: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, t: 0, slot: -1, life: 0 });
    for (let i = 0; i < 12; i++) this.rings.push({ on: false, kind: "check", x: 0, z: 0, r: 6, t: 0, hold: 0, need: 1.2, slot: -1, timer: 0, color: "#3aff8a" });
    for (let i = 0; i < 24; i++) this.raids.push({ on: false, kind: "turret", x: 0, z: 0, ry: 0, hp: 0, max: 1, slot: -1, top: -1, cd: 0, flash: 0, aim: 0, y: 0 });
    for (let i = 0; i < 40; i++) this.warns.push({ on: false, x: 0, z: 0, r: 1, t: 0, max: 1, dmg: 0, mine: false, kind: 0 });
    for (let i = 0; i < 28; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    for (let i = 0; i < 16; i++) this.shocks.push({ on: false, x: 0, y: 0, z: 0, t: 0, r: 1, c: new THREE.Color() });
    for (let i = 0; i < 24; i++) this.beams.push({ on: false, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, t: 0, c: new THREE.Color(), w: 0.3 });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.autoFire = opts.autoFire;
    this.setLoadout({ bus: opts.bus, gun: opts.gun, bomb: opts.bomb, bombKinds: opts.bombKinds, upgrades: opts.upgrades, autoFire: opts.autoFire }, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    // dev only: the game and a few helpers for the art and clip scripts
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __ag: this, __agKit: { gangAt, damageCar, explode, stagePlan, spawnCar, rideOf, roadSpot, bayInfo, dockInfo } });
  }
  blankCar(i: number): Car {
    return { on: false, id: i, kind: "sedan", role: "traffic", pool: null, slot: -1, x: 0, z: 0, y: 0, vy: 0, yaw: 0, speed: 0, top: 20, acc: 10, turn: 2, kvx: 0, kvz: 0, spin: 0, hp: 1, max: 1, r: 2.3, mass: 1, L: 4.6,
      ni: 0, nj: 0, pi: 0, pj: 0, nav: "wander", lane: 1, think: 0, stuck: 0, back: 0, gx: 0, gz: 0, direct: false, gunCD: 0, gun: 0, dmg: 0, stun: 0, slow: 0, burn: 0, flash: 0, wreck: 0, carry: 0, name: "", bonus: 0, hitBy: 0, airT: 0, siren: 0, mark: 0, turret: 0, turretSlot: -1, body: new THREE.Color(), trim: new THREE.Color() };
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get gun() { return gunOf(this.opts.gun); }
  dmgK() { return (1 + this.up("power") * 0.12) * (this.powers.rage > 0 ? 2 : 1); }
  setLoadout(o: { bus: CarId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; autoFire: boolean }, first = false) {
    const swap = !first && o.bus !== this.opts.bus;
    this.opts.bus = o.bus; this.opts.gun = o.gun; this.opts.bomb = o.bomb; this.opts.bombKinds = o.bombKinds; this.opts.upgrades = o.upgrades; this.autoFire = o.autoFire;
    this.heroMan.dress({ jacket: "#2a4a8a", pants: "#1a1c22", cap: "#2a4a8a", skin: "#e8b48c", trim: "#ffd23a", hair: "#2a1a12" });
    // a new bus from the garage: it's waiting right where you are
    if (swap && this.plan) { const h = this.hero, b = carOf(o.bus); this.rideIn(rideOf(b.kind), C1.set(b.body), C2.set(b.trim), 1, h.x, h.z, h.yaw, false, false); }
    else { const frac = this.hero.max > 0 ? this.hero.hp / this.hero.max : 1; this.hero.max = Math.round(this.ride.hp * (1 + this.up("armor") * 0.12)); this.hero.hp = Math.max(1, Math.round(frac * this.hero.max)); }
    this.hero.nitroMax = 1 + this.up("nitro") * 0.15;
    this.bombKinds = [...o.bombKinds]; this.bombSel = o.bombKinds.includes(o.bomb) ? o.bomb : o.bombKinds[0];
    const mx = bombMax(this.up("belt"));
    for (const k of this.bombKinds) { if (!this.bombN.has(k)) this.bombN.set(k, mx); this.bombN.set(k, Math.min(mx, this.bombN.get(k)!)); if (!this.bombT.has(k)) this.bombT.set(k, 0); }
  }
  get bombCap() { return bombMax(this.up("belt")); }
  cycleBomb() { const i = this.bombKinds.indexOf(this.bombSel); this.bombSel = this.bombKinds[(i + 1) % this.bombKinds.length]; sfx("equip"); }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.axisX = 0; this.axisY = 0; this.fireHeld = false; this.nitroHeld = false; this.brakeHeld = false; this.lookBack = false; this.jumpQueued = false; this.engineOff(); }
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.frame(dt); this.render(); };
  render() { this.renderer.render(this.scene, this.camera); if (!this.noOverlay) this.drawOverlay(); }
  /** from the home screen into the game: the mission starts fresh with its fly-in */
  play() { this.load(this.stage, this.phaseI, "intro"); }

  // ---------------------------------------------------------------- stages and phases
  load(n: number, phase: number, mode: "attract" | "intro") {
    this.stage = n; this.plan = stagePlan(n); this.phaseI = Math.min(phase, this.plan.phases.length - 1); this.phase = this.plan.phases[this.phaseI]; this.cityDef = this.plan.city;
    const mood = this.moodOverride ?? this.plan.mood;
    this.light = lightFor(this.cityDef, mood);
    if (this.builtStage !== n || this.builtMood !== mood) { this.city.build(this.plan, this.light); this.builtStage = n; this.builtMood = mood; this.applyLight(); }
    else this.city.restoreProps();
    this.mode = mode === "attract" ? "attract" : "intro";
    this.autopilot = mode === "attract" || this.bot;
    // clear the streets
    for (const c of this.cars) if (c.on) freeCar(this, c);
    for (const p of this.peds) freePed(this, p);
    for (const a of this.air) if (a.on) this.freeAir(a);
    for (const s of this.shots) s.on = false; for (const b of this.bombs) freeBomb(this, b);
    for (const p of this.picks) this.freePick(p);
    for (const r of this.rings) this.freeRing(r);
    for (const r of this.raids) this.freeRaid(r);
    for (const w of this.warns) w.on = false; for (const p of this.pops) p.on = false; for (const s of this.shocks) s.on = false; for (const b of this.beams) b.on = false;
    this.boss.clear();
    this.smoke.clear(); this.fire.clear(); this.sparks.clear(); this.snowFx.clear();
    for (const k of POWERS) this.powers[k] = 0;
    this.time = 0; this.slow = 1; this.cine = null; this.combo = 0; this.comboT = 0; this.shake = 0;
    this.heat = 0; this.heatSeen = 0; this.minStars = 0; this.copT = 3; this.loaded = false; this.paintT = 0;
    this.paintRing.x = this.city.paintShop.rx; this.paintRing.z = this.city.paintShop.rz;
    // you: in your bus on the road near the district, in the curb lane
    const d = this.city.districts[this.phase.district];
    this.man.hp = this.man.max; this.man.knock = 0;
    this.hero.nitro = this.hero.nitroMax; this.hero.inv = 2; this.hero.carry = 0; this.hero.wreck = 0;
    this.spotCar = new Int16Array(this.city.parked.length).fill(-1); this.carSpot.fill(-1);
    const sx = d.x - 5.2, sz = d.z - BLOCK * 0.55, b = carOf(this.opts.bus);
    this.rideIn(rideOf(b.kind), C1.set(b.body), C2.set(b.trim), 1, sx, sz, 0, false, true);
    this.heroCar.doorWant = 0; this.parkK = 0; this.passT = 20;
    if (mode !== "attract") this.lives = Math.max(1, this.lives);
    // the city's life: traffic and parked cars
    this.refreshParked(true);
    const nt = this.low ? 12 : 22;
    for (let k = 0; k < nt; k++) this.spawnTraffic(true);
    this.beginPhase(mode === "attract" ? "attract" : "stage");
  }
  private applyLight() {
    const L = this.light, S = this.S;
    S.uSkyTop.value.set(L.sky[0]); S.uSkyMid.value.set(L.sky[1]); S.uSkyHor.value.set(L.sky[2]); S.uSunCol.value.set(L.sun); S.uNight.value = L.night; S.uStars.value = L.stars;
    S.uWet.value = this.plan.weather === "rain" || L.mood === "storm" ? 1 : L.night > 0.8 && this.cityDef.style === "neon" ? 0.7 : 0;
    S.uCloud.value = L.mood === "storm" ? 1 : this.plan.weather === "rain" ? 0.8 : 0.45;
    const el = L.sunEl, az = L.sunAz; S.uSunDir.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemiI;
    this.amb.intensity = L.amb; this.sunL.color.set(L.sun); this.sunL.intensity = L.sunI;
    const fog = this.scene.fog as THREE.Fog; fog.color.set(L.fog); fog.near = 160 * L.fogK; fog.far = (this.low ? 820 : 1150) * L.fogK;
    this.renderer.setClearColor(L.fog); this.renderer.toneMappingExposure = L.exposure;
    this.city.setNight(L.night);
    // the sky into the cars' paint and the glass
    this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(this.skyScene, 0.02); this.scene.environment = this.envRT.texture;
    // rain, snow or dust
    if (this.weather) { this.weather.removeFromParent(); this.weather.geometry.dispose(); (this.weather.material as THREE.Material).dispose(); this.weather = null; }
    const wx = this.plan.weather === "rain" || L.mood === "storm" ? "rain" : this.plan.weather;
    if (wx === "rain") {
      const n = this.low ? 500 : 1100, pos = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 120, y = Math.random() * 60, z = (Math.random() - 0.5) * 120; pos.set([x, y, z, x + 0.15, y - 1.6, z + 0.1], i * 6); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.weather = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: L.night > 0.5 ? "#8aa0c8" : "#c8d8e8", transparent: true, opacity: 0.45, depthWrite: false }));
      this.weather.frustumCulled = false; this.scene.add(this.weather); this.weatherPos = pos;
    } else this.weatherPos = null;
  }
  /** a phase begins: its things are set out, it's saved, and the camera swoops to it */
  beginPhase(how: "attract" | "stage" | "phase") {
    this.phase = this.plan.phases[this.phaseI];
    this.prog = 0; this.count = 0; this.timer = this.phase.time; this.extra = 0; this.phaseCoins = 0; this.lt = null; this.ltSpawned = false; this.target = null; this.vault = null;
    this.gangT = 1.5; this.pickT = 2; this.airT = 2;
    this.hero.carry = 0;
    setupPhase(this);
    if (how === "attract") { this.mode = "attract"; this.cine = { kind: "attract", t: 0, dur: 1e9, x: this.hero.x, z: this.hero.z, y: 0, a: 0 }; return; }
    this.opts.onCheckpoint(this.stage, this.phaseI);
    const g = goalPoint(this);
    if (how === "stage") {
      this.cine = { kind: "stage", t: 0, dur: 4.2, x: g ? g.x : this.hero.x, z: g ? g.z : this.hero.z, y: 0, a: Math.random() * 6.28 };
      this.cine.y = this.cinePathRoof(this.cine);
      this.ev({ k: "stage", n: this.stage, name: this.plan.name, city: this.cityDef.name, phases: this.plan.phases.length, fresh: this.phaseI === 0 });
      sfx("start"); sfx("siren", { gain: 0.8 });
    } else {
      this.cine = { kind: "phase", t: 0, dur: 2.6, x: g ? g.x : this.hero.x, z: g ? g.z : this.hero.z, y: 0, a: 0 };
      this.cine.y = this.cinePathRoof(this.cine);
      sfx("phase");
    }
    this.mode = "intro";
    this.ev({ k: "phase", no: this.phaseI + 1, of: this.plan.phases.length, kind: this.phase.kind, title: this.phase.title, hint: this.phase.hint, district: this.phase.districtName });
    if (this.phase.kind === "boss") this.boss.spawn();
  }
  /** the mission's goal is met: a short slow-motion victory, then the next one */
  phaseWon() {
    if (this.mode !== "play") return;
    const bonus = Math.round((120 + Math.min(this.stage, 600) * 0.6) * (1 + this.up("luck") * 0.1));
    this.addCoins(bonus);
    onPhaseClear(this);
    const last = this.phaseI >= this.plan.phases.length - 1;
    this.mode = last ? "stageEnd" : "phaseEnd"; this.endT = 0;
    this.cine = { kind: last ? "stageEnd" : "phaseEnd", t: 0, dur: last ? 4.4 : 2.2, x: this.hero.x, z: this.hero.z, y: 0, a: this.hero.yaw + 2.2 };
    this.heroCar.doorWant = 0;
    if (last) {
      const sb = 600 + Math.min(this.stage, 600) * 2; this.addCoins(sb); this.stageCoins += sb;
      this.ev({ k: "stageDone", n: this.stage, name: this.plan.name, coins: this.stageCoins, score: this.stage * 1000 + this.takedowns });
      sfx("stage_clear"); this.bossesN++;
      this.fireworks();
    } else { this.ev({ k: "phaseDone", no: this.phaseI + 1, coins: this.phaseCoins }); sfx("phase_clear"); }
    this.opts.onTotals?.(this.takedowns, last ? 1 : 0, Math.round(this.secs), this.stolen); this.takedowns = 0; this.bossesN = 0; this.secs = 0; this.stolen = 0;
    // clear the threats so the celebration is calm: the pirate cars burn
    for (const c of this.cars) if (c.on && (c.role === "gang" || c.role === "lt") && c.wreck <= 0) { c.hp = 0; c.wreck = 0.01; }
    this.minStars = 0; clearHeat(this); this.heat = 0;
    for (const s of this.shots) if (!s.mine) s.on = false;
    for (const w of this.warns) w.on = false;
  }
  private advance() {
    if (this.mode === "stageEnd") {
      this.stageCoins = 0;
      const n = this.stage + 1;
      this.opts.onCheckpoint(n, 0);
      this.load(n, 0, "intro");
      return;
    }
    this.phaseI++;
    // the threats of the last phase drive off; things on the streets stay
    for (const c of this.cars) if (c.on && (c.role === "gang" || c.role === "lt" || c.role === "target" || c.role === "convoy" || c.role === "cop") && c.wreck <= 0) freeCar(this, c);
    for (const a of this.air) if (a.on) this.freeAir(a);
    for (const r of this.rings) this.freeRing(r);
    for (const r of this.raids) this.freeRaid(r);
    this.city.restoreProps();
    this.beginPhase("phase");
  }
  restartPhase() { this.load(this.stage, this.phaseI, "intro"); }
  placeHero(x: number, z: number, yaw: number, keepCam = false) {
    const h = this.hero; h.x = x; h.z = z; h.y = 0; h.vy = 0; h.yaw = yaw; h.vx = 0; h.vz = 0; h.speed = 0; h.steer = 0; h.airT = 0; h.onRamp = -1; h.gunYaw = yaw;
    if (!keepCam) { this.camYaw = yaw; this.camPos.set(x - Math.sin(yaw) * 10, 5, z - Math.cos(yaw) * 10); this.camLook.set(x, 1, z); }
    this.ap.ni = -1;
  }
  /** into a bus: its shape, paint, health and handling become yours */
  rideIn(ride: Ride, body: THREE.Color, trim: THREE.Color, frac: number, x: number, z: number, yaw: number, mark: boolean, fresh = false) {
    const h = this.hero;
    this.foot = false; this.ride = ride; this.rideBody.copy(body); this.rideTrim.copy(trim); this.rideMark = mark;
    this.heroCar.setRide(ride.kind, this.rideBody, this.rideTrim);
    const info = CAR_INFO[ride.kind], bus = BUS_KINDS.has(ride.kind) || SPORT_KINDS.has(ride.kind);
    this.rideR = bus ? info.W / 2 + 0.15 : info.r * 0.85; this.rideHalf = bus ? Math.max(0, info.L / 2 - this.rideR) : 0;
    this.turretTop = bus ? this.heroCar.info.turretY + 0.45 : turretY(ride.kind) + 0.7;
    h.max = Math.round(ride.hp * (1 + this.up("armor") * 0.12)); h.hp = Math.max(1, Math.round(h.max * frac));
    this.placeHero(x, z, yaw, !fresh); h.inv = Math.max(h.inv, 0.6);
    this.man.knock = 0; this.man.aiming = false;
  }
  /** out of the ride, on your own two feet */
  onFoot(x: number, z: number, yaw: number) {
    const h = this.hero;
    this.foot = true; this.rideMark = false; this.nitroOn = false;
    this.placeHero(x, z, yaw, this.loaded); h.inv = Math.max(h.inv, 0.4);
  }
  /** the horn: traffic ahead pulls over to the curb and slows, people step back (a short cooldown) */
  honk() {
    if (this.mode !== "play" || this.honkT > 0) return;
    this.honkT = 0.9; sfx("horn");
    const h = this.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
    for (const c of this.cars) if (c.on && c.role === "traffic" && c.wreck <= 0) { const dx = c.x - h.x, dz = c.z - h.z, al = dx * fx + dz * fz; if (al > 0 && al < 55 && Math.abs(dx * fz - dz * fx) < 9) c.slow = 3.5; }
    panicAt(this, h.x + fx * 12, h.z + fz * 12, 14);
  }
  toggleRide() { this.honk(); }
  /** where a door of your bus is, on the side toward (tx, tz) — the passengers walk there */
  doorPoint(tx: number, tz: number, k: number) {
    const h = this.hero, ds = this.heroCar.info.doors, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), rx = Math.cos(h.yaw), rz = -Math.sin(h.yaw);
    const side = (tx - h.x) * rx + (tz - h.z) * rz > 0 ? 1 : -1;
    let best = Infinity, bx = h.x, bz = h.z, n = 0;
    for (const d of ds) {
      if (Math.sign(d.x) !== side) continue;
      const x = h.x + rx * (d.x + side * 0.6) + fx * d.z, z = h.z + rz * (d.x + side * 0.6) + fz * d.z;
      // passengers getting off use the doors in turn
      const dd = Math.hypot(x - tx, z - tz) - (k > 0 && n === k % Math.max(1, ds.length / 2) ? 100 : 0); n++;
      if (dd < best) { best = dd; bx = x; bz = z; }
    }
    DOOR.x = bx; DOOR.z = bz;
  }
  /** a passenger climbed aboard: the fare, a ticket beep */
  boarded() {
    const h = this.hero, seats = carOf(this.opts.bus).seats;
    h.carry = Math.min(seats, h.carry + 1); this.stolen++;
    const fare = Math.round((3 + Math.min(this.stage, 500) / 50) * (1 + this.up("luck") * 0.1));
    this.addCoins(fare); sfx("coin", { rate: 0.95 + Math.random() * 0.15 });
  }
  /** a close pass by a car at speed, a bump into something */
  nearMiss(c: Car) { onNearMiss(this, c); }
  onBump(rel: number, wall = false) { onBump(this, rel, wall); }
  /** the camera cuts to the doors as the bus pulls in at a stop */
  stopCine(sx: number, sz: number) {
    if (this.bot && Math.random() < 0.5) return;
    const h = this.hero;
    this.cine = { kind: "stop", t: 0, dur: 2.6, x: sx, z: sz, y: 0, a: Math.atan2(sx - h.x, sz - h.z) };
  }
  /** a roadside camera ahead of the bus: it thunders past */
  private passCine() {
    const h = this.hero, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), rx = Math.cos(h.yaw), rz = -Math.sin(h.yaw), ahead = Math.min(60, Math.abs(h.speed) * 1.6), side = Math.random() < 0.5 ? 1 : -1;
    const x = h.x + fx * ahead + rx * 7.5 * side, z = h.z + fz * ahead + rz * 7.5 * side;
    if (this.city.blocked(h.x, h.z, x, z, 2.5)) return;
    this.cine = { kind: "pass", t: 0, dur: 2.4, x, z, y: 1.4 + Math.random() * 1.6, a: side };
  }
  /** a car on the nearest road, pointing along it */
  heroToRoad() {
    const h = this.hero, [i, j] = this.city.nearNode(h.x, h.z);
    const x = roadX(i), z = roadX(j);
    const vert = Math.abs(h.x - x) < Math.abs(h.z - z);
    this.placeHero(vert ? x + 2 : h.x, vert ? h.z : z + 2, vert ? (h.z < z ? 0 : Math.PI) : h.x < x ? Math.PI / 2 : -Math.PI / 2);
    if (Math.abs(this.hero.x) > HALF || Math.abs(this.hero.z) > HALF) this.placeHero(x, z, 0);
  }

  // ---------------------------------------------------------------- the frame
  frame(dtReal: number) {
    const S = this.S; S.uTime.value += dtReal;
    if (this.cine) { this.cine.t += dtReal; }
    // slow motion for cinematic moments
    const ck = this.cine?.kind, want = ck === "takedown" ? 0.3 : ck === "jump" ? 0.55 : ck === "phaseEnd" || ck === "stageEnd" ? 0.45 : ck === "wrecked" ? 0.5 : ck === "steal" ? 0.75 : 1;
    this.slow += (want - this.slow) * Math.min(1, dtReal * 8);
    const dt = dtReal * this.slow;
    this.time += dt;
    if (this.mode === "play") this.secs += dtReal;
    const h = this.hero;
    // modes
    if (this.mode === "intro" && this.cine && this.cine.t >= this.cine.dur) { this.mode = "play"; this.cine = null; }
    if ((this.mode === "phaseEnd" || this.mode === "stageEnd") && this.cine && this.cine.t >= this.cine.dur) { this.cine = null; this.advance(); return; }
    if (this.mode === "wrecked") { h.wreck += dtReal; if (h.wreck > 2.4) this.respawn(); }
    if (this.cine && (this.cine.kind === "takedown" || this.cine.kind === "jump" || this.cine.kind === "boss" || this.cine.kind === "steal" || this.cine.kind === "stop" || this.cine.kind === "pass") && this.cine.t >= this.cine.dur) this.cine = null;
    if (this.honkT > 0) this.honkT -= dtReal;
    // now and then at speed on a long road, the camera catches the bus from the roadside as it thunders past
    if (this.mode === "play" && !this.cine) { this.passT -= dtReal; if (this.passT <= 0 && Math.abs(h.speed) > 20 && this.parkK < 0.1) { this.passT = 34 + Math.random() * 22; this.passCine(); } }
    // powers and bombs recharge
    for (const k of POWERS) if (this.powers[k] > 0) this.powers[k] = Math.max(0, this.powers[k] - dt);
    const cdK = 1 - this.up("belt") * 0.05;
    for (const k of this.bombKinds) { const n = this.bombN.get(k)!; if (n < this.bombCap) { const t = (this.bombT.get(k) ?? 0) + dt; const cd = bombOf(k).cd * cdK; if (t >= cd) { this.bombN.set(k, n + 1); this.bombT.set(k, 0); } else this.bombT.set(k, t); } }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    // the world
    const live = this.mode === "play" || this.mode === "attract" || this.mode === "intro" || this.mode === "phaseEnd" || this.mode === "stageEnd" || this.mode === "wrecked";
    if (live) {
      const control = this.mode === "play" || this.mode === "attract";
      if (this.gemT > 0) this.gemT -= dt;
    if (this.mode !== "wrecked") heroDrive(this, dt, control);
      updateCars(this, dt);
      collideAll(this, dt);
      updatePeds(this, dt); this.loaded = true;
      if (control) { heroWeapons(this, dt); updatePhase(this, dt); this.spawnStuff(dt); updatePolice(this, dt); this.paintShop(dt); }
      this.train.update(dt);
      updateAir(this, dt); updateRaids(this, dt); this.boss.update(dt);
      gangFire(this, dt); updateShots(this, dt); updateBombs(this, dt); updateWarns(this, dt);
      this.updatePicks(dt);
      if (this.mode === "play" && this.autopilot && this.bot && this.ap.bombT <= 0) { this.ap.bombT = 2.5; dropBomb(this); } else this.ap.bombT -= dt;
      // the autopilot leans on the horn in traffic
      if (this.mode === "play" && this.bot && this.honkT <= 0 && Math.random() < dt * 0.7) { const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw); for (const c of this.cars) if (c.on && c.role === "traffic") { const dx = c.x - h.x, dz = c.z - h.z, al = dx * fx + dz * fz; if (al > 0 && al < 30 && Math.abs(dx * fz - dz * fx) < 4) { this.honk(); break; } } }
    }
    this.updateWeather(dtReal);
    this.city.update(dt, this.time);
    this.updateCamera(dtReal);
    this.drawWorld(dtReal);
    this.smoke.update(dt); this.fire.update(dt); this.sparks.update(dt); this.snowFx.update(dtReal);
    // pop-up text lives 1.3 s of real time, whatever the frame rate
    for (const p of this.pops) if (p.on) { p.t += dtReal; if (p.t > 1.3) p.on = false; }
    if (this.man.flash > 0) this.man.flash = Math.max(0, this.man.flash - dtReal * 4);
    this.engineSound();
    // the HUD, ~8 times a second
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.12; this.emitHud(); }
    if (this.mode === "play" && !this.autopilot) { this.radioT -= dt; if (this.radioT <= 0) { this.radioT = 22 + Math.random() * 20; this.radio(); } }
  }
  private respawn() {
    const h = this.hero;
    if (this.lives <= 0) {
      // out of lives: the job starts again with fresh lives
      this.lives = START_LIVES; this.opts.onLives(this.lives);
      this.load(this.stage, this.phaseI, "intro");
      return;
    }
    // a fresh bus from the depot, on the nearest road
    this.heroToRoad();
    const b = carOf(this.opts.bus);
    this.rideIn(rideOf(b.kind), C1.set(b.body), C2.set(b.trim), 1, h.x, h.z, h.yaw, false, true);
    h.inv = 3; h.wreck = 0; h.carry = 0; this.mode = "play"; this.cine = null; this.heroCar.doorWant = 0;
    sfx("respawn");
    // push the crews right around you away
    for (const q of this.cars) if (q.on && (q.role === "gang" || q.role === "cop") && Math.hypot(q.x - h.x, q.z - h.z) < 40) { q.x += (q.x - h.x) * 1.5; q.z += (q.z - h.z) * 1.5; }
  }
  /** your car is wrecked: it blows up, you lose a life, and a fresh car rolls out */
  rideWrecked() {
    if (this.mode !== "play") return;
    const h = this.hero, name = this.ride.name;
    // the wreck left behind is your car (or the traffic car closest to it), in your paint
    const k = this.ride.kind, wk: CarKind = this.carPools.has(k) ? k : (WRECK_LOOK[k] ?? "racer");
    const c = spawnCar(this, wk, "parked", h.x, h.z, h.yaw);
    if (c) { c.body.copy(this.rideBody); c.trim.copy(this.rideTrim); paintCar(this, c); c.hp = 0; c.wreck = 0.01; c.kvx = h.vx * 0.6; c.kvz = h.vz * 0.6; }
    explode(this, h.x, 1, h.z, 9, 0, false, true);
    this.lives = Math.max(0, this.lives - 1); this.opts.onLives(Math.max(1, this.lives));
    this.mode = "wrecked"; h.wreck = 0; h.vx = 0; h.vz = 0; h.speed = 0;
    this.cine = { kind: "wrecked", t: 0, dur: 2.4, x: h.x, z: h.z, y: 0, a: this.camYaw };
    sfx("wrecked"); sfx("wasted", { delay: 0.3 }); this.shake = Math.max(this.shake, 0.7);
    this.ev({ k: "ridelost", name });
    this.ev({ k: "wrecked", lives: this.lives, out: this.lives <= 0 });
  }
  heroWasted() { this.rideWrecked(); }

  // ---------------------------------------------------------------- spawning the city's life, the gang and pickups
  spawnTraffic(anywhere = false) {
    const h = this.hero, R = Math.random, kinds = this.cityDef.traffic, rush = this.mode === "play" && this.phase?.kind === "rush";
    for (let tries = 0; tries < 8; tries++) {
      const i = Math.floor(R() * (N + 1)), j = Math.floor(R() * (N + 1)), x = roadX(i), z = roadX(j), d = Math.hypot(x - h.x, z - h.z);
      if (!anywhere && (d < 110 || d > 260)) continue;
      if (anywhere && d < 30) continue;
      const kind = kinds[Math.floor(R() * kinds.length)] as CarKind;
      const c = spawnCar(this, kind, "traffic", x, z, 0); if (!c) return;
      c.nav = "cruise"; c.top = (rush ? 13 : 11) + R() * 6; c.speed = c.top * 0.6;
      const tc = ["#e8e8e8", "#2a2a30", "#c83a3a", "#3a6ac8", "#e8c83a", "#4a8a5a", "#a8a8b0", "#e87a3a", "#8a4ac8", "#f0f0f0"];
      c.body.set(kind === "taxi" ? "#ffd23a" : kind === "icecream" ? "#fff4f8" : kind === "bus" ? (this.cityDef.id === "maplewood" ? "#d83a2a" : "#3a8ac8") : tc[Math.floor(R() * tc.length)]); c.trim.set("#202428");
      c.pool?.paint(c.slot, c.body, c.trim);
      // first leg: to a neighbour junction
      nextNode(this, c, i, j);
      return;
    }
  }
  /** parked cars: only a handful around you (the car slots are for traffic and the gang); far ones are recycled */
  spotCar = new Int16Array(0);
  carSpot = new Int16Array(64).fill(-1);
  parkT = 0;
  private refreshParked(all = false) {
    const h = this.hero, spots = this.city.parked, cars = this.cars, max = this.low ? 9 : 15;
    let n = 0;
    for (let ci = 0; ci < cars.length; ci++) {
      const c = cars[ci];
      if (!c.on || c.role !== "parked" || c.mark) continue;
      if (Math.hypot(c.x - h.x, c.z - h.z) > 200) { const s = this.carSpot[ci]; if (s >= 0 && this.spotCar[s] === ci) this.spotCar[s] = -1; this.carSpot[ci] = -1; freeCar(this, c); }
      else n++;
    }
    for (let k = n; k < max; k++) {
      let best = -1, bd = all ? 150 : 165;
      for (let i = 0; i < spots.length; i++) {
        const ci = this.spotCar[i];
        if (ci >= 0 && cars[ci].on && cars[ci].role === "parked" && this.carSpot[ci] === i) continue;
        const p = spots[i], army = p.kind === "tank" || p.kind === "heavy" || p.kind === "jeep", d = Math.hypot(p.x - h.x, p.z - h.z) - (army ? 70 : 0);
        if (d < bd && (all || d > 95 || army)) { bd = d; best = i; }
      }
      if (best < 0) return;
      const p = spots[best], c = spawnCar(this, p.kind as CarKind, "parked", p.x, p.z, p.ry);
      if (!c) return;
      const ci = cars.indexOf(c);
      c.speed = 0; c.top = 0; this.spotCar[best] = ci; this.carSpot[ci] = best;
      if (TANKS.has(c.kind) || c.kind === "jeep") { c.body.set(c.kind === "jeep" ? "#5e6e40" : "#4e5e34"); c.trim.set("#2a3020"); }
      else { c.body.set(p.kind === "taxi" ? "#ffd23a" : PAINTS[Math.floor(Math.random() * PAINTS.length)]); c.trim.set("#202428"); }
      paintCar(this, c);
    }
  }
  private spawnStuff(dt: number) {
    const h = this.hero;
    this.parkT -= dt; if (this.parkT <= 0) { this.parkT = 1.1; this.refreshParked(); }
    // traffic keeps flowing around you
    this.trafficT -= dt;
    if (this.trafficT <= 0) {
      this.trafficT = 0.8;
      let n = 0; for (const c of this.cars) if (c.on && c.role === "traffic") { n++; if (Math.hypot(c.x - h.x, c.z - h.z) > 300) freeCar(this, c); }
      if (n < (this.phase.kind === "rush" ? (this.low ? 20 : 34) : this.low ? 12 : 22)) this.spawnTraffic();
    }
    // pickups on the streets near you
    this.pickT -= dt;
    if (this.pickT <= 0) {
      this.pickT = 0.6;
      let coins = 0, other = 0; for (const p of this.picks) if (p.on) { if (p.kind === "coin") coins++; else if (p.life <= 0) other++; if (Math.hypot(p.x - h.x, p.z - h.z) > 260 && p.life <= 0) this.freePick(p); }
      const R = Math.random;
      if (coins < 140) {
        // a line of coins along a lane 40–160 m away
        const vert = R() < 0.5, i = Math.floor(R() * (N + 1)), along = (R() - 0.5) * HALF * 1.8, lane = (R() < 0.5 ? -1 : 1) * (R() < 0.5 ? 2 : 5.8);
        const x0 = vert ? roadX(i) + lane : along, z0 = vert ? along : roadX(i) + lane, d = Math.hypot(x0 - h.x, z0 - h.z);
        if (d > 40 && d < 200) for (let k = 0; k < 8; k++) this.addPick("coin", vert ? x0 : x0 + k * 3.2, vert ? z0 + k * 3.2 : z0, 0);
      }
      if (other < 7 && R() < 0.35) {
        const i = Math.floor(R() * (N + 1)), j = Math.floor(R() * N), vert = R() < 0.5, x = vert ? roadX(i) + (R() - 0.5) * 8 : roadX(j) + BLOCK / 2 + (R() - 0.5) * 30, z = vert ? roadX(j) + BLOCK / 2 + (R() - 0.5) * 30 : roadX(i) + (R() - 0.5) * 8;
        const d = Math.hypot(x - h.x, z - h.z);
        if (d > 30 && d < 220) {
          const r = R(), hurt = h.hp < h.max * 0.5;
          if (r < (hurt ? 0.35 : 0.14)) this.addPick("wrench", x, z, 0);
          else if (r < (hurt ? 0.45 : 0.24) && this.lives < MAX_LIVES) this.addPick("heart", x, z, 0);
          else if (r < 0.62) this.addPick("power", x, z, 0, POWERS[Math.floor(R() * POWERS.length)]);
          else if (r < 0.8) this.addPick("crate", x, z, 0);
          else this.addPick("cash", x, z, 0);
        }
      }
    }
  }
  addPick(kind: PickKind, x: number, z: number, life = 0, power: PowerId | null = null, vx = 0, vz = 0, vy = 0, y0 = 0) {
    const p = this.picks.find((q) => !q.on); if (!p) return null;
    const pool = this.pickP.get(kind)!; const slot = pool.take(); if (slot < 0) return null;
    p.on = true; p.kind = kind; p.power = power; p.x = x; p.z = z; p.y = y0 || (vy ? 1 : 1.1); p.vx = vx; p.vz = vz; p.vy = vy; p.t = Math.random() * 6; p.slot = slot; p.life = life;
    const col = kind === "power" && power ? POWER_HEX[power] : kind === "crate" ? "#ff3a3a" : kind === "wrench" ? "#3affb0" : kind === "bag" ? "#2af0ff" : "#ffd23a";
    pool.paint(slot, kind === "bag" ? GEMS[Math.floor(Math.random() * GEMS.length)] : "#ffffff", col);
    return p;
  }
  freePick(p: Pick) { if (!p.on) return; p.on = false; this.pickP.get(p.kind)!.put(p.slot); p.slot = -1; }
  private updatePicks(dt: number) {
    const h = this.hero, mag = (this.powers.magnet > 0 ? 26 : 4.5) + this.up("magnet") * 1.6;
    for (const p of this.picks) {
      if (!p.on) continue;
      p.t += dt;
      if (p.life > 0) { p.life -= dt; if (p.life <= 0) { this.freePick(p); continue; } }
      if (p.vy !== 0 || p.vx !== 0 || p.vz !== 0) { p.vy -= 22 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 1.5; p.vz *= 1 - dt * 1.5; if (p.y < 1.1) { p.y = 1.1; p.vy = Math.abs(p.vy) > 3 ? -p.vy * 0.35 : 0; if (p.vy === 0) { p.vx = 0; p.vz = 0; } } }
      // the nearest point on the bus's spine
      const hfx = Math.sin(h.yaw), hfz = Math.cos(h.yaw), tq = clamp((p.x - h.x) * hfx + (p.z - h.z) * hfz, -this.rideHalf, this.rideHalf);
      const dx = h.x + hfx * tq - p.x, dz = h.z + hfz * tq - p.z, d = Math.hypot(dx, dz);
      if (this.mode !== "play" && this.mode !== "attract") continue;
      if (p.kind === "coin" && d < mag && d > 0.1) { const k = Math.min(1, dt * (this.powers.magnet > 0 ? 9 : 6)); p.x += dx * k; p.z += dz * k; }
      if (d < this.rideR + 1.9 && Math.abs(h.y - p.y) < 4) this.collect(p);
    }
  }
  private collect(p: Pick) {
    const h = this.hero, luck = 1 + this.up("luck") * 0.1;
    switch (p.kind) {
      case "coin": this.addCoins(Math.round(1 * luck * (this.stage > 300 ? 2 : 1))); sfx("coin", { rate: 1 + Math.min(0.5, this.combo * 0.02) }); break;
      case "cash": { const v = Math.round((25 + Math.min(this.stage, 400) / 4) * luck); this.addCoins(v); sfx("cash"); this.popAt(p.x, 2, p.z, `+${v}`, "#ffd23a"); break; }
      case "heart": if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); } sfx("heart"); this.ev({ k: "pickup", what: "Extra life!", color: "#ff5a8a" }); break;
      case "wrench": h.hp = Math.min(h.max, h.hp + h.max * 0.4); sfx("repair"); this.ev({ k: "pickup", what: "Car repaired!", color: "#3affb0" }); break;
      case "crate": for (const k of this.bombKinds) this.bombN.set(k, this.bombCap); sfx("crate"); this.ev({ k: "pickup", what: "Bombs restocked!", color: "#ff7a5a" }); break;
      case "power": if (p.power) { this.powers[p.power] = POWER_SECS[p.power]; if (p.power === "nitro") h.nitro = h.nitroMax; sfx(p.power === "shield" ? "shield" : "power"); this.ev({ k: "pickup", what: POWER_TEXT[p.power], color: POWER_HEX[p.power] }); } break;
      case "bag": { const v = Math.round((22 + Math.min(this.stage, 400) / 5) * luck); this.addCoins(v); onBag(this); this.gemRun = this.gemT > 0 ? this.gemRun + 1 : 0; this.gemT = 1.2; sfx("gem", { rate: 1 + Math.min(6, this.gemRun) * 0.07 }); this.popAt(p.x, 2, p.z, `Diamond +${v}`, "#7af0ff", true); break; }
    }
    this.freePick(p);
  }
  addCoins(n: number) { this.coins += n; this.phaseCoins += n; this.opts.onCoins(this.coins); }
  /** the bus wash: drive through the gantry and the bus comes out sparkling and repaired (then it needs a while) */
  private paintShop(dt: number) {
    const h = this.hero, r = this.paintRing; r.t += dt; this.paintT -= dt;
    if (this.mode !== "play" || this.paintT > 0) return;
    if (Math.hypot(h.x - r.x, h.z - r.z) > r.r || h.y > 2) return;
    if (h.hp >= h.max * 0.98) { if (this.paintT < -3) { this.paintT = 4; this.ev({ k: "toast", text: "Your car is already spotless", color: "#2ad8ff" }); } return; }
    this.paintT = 25; h.hp = h.max;
    sfx("wash"); sfx("repair", { delay: 0.4 });
    for (let q = 0; q < 34; q++) this.smoke.spawn(h.x + (Math.random() - 0.5) * 5, 1 + Math.random() * 3, h.z + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 1.2, 1.6, 3.5, 0xf4fbff, 0.7);
    for (let q = 0; q < 20; q++) this.sparks.spawn(h.x + (Math.random() - 0.5) * 4, 2 + Math.random() * 3, h.z + (Math.random() - 0.5) * 8, 0, 1, 0, 0.8, 0.6, 0.12, 0x7af0ff, 1);
    this.ev({ k: "toast", text: "Washed and repaired! Good as new", color: "#2ad8ff" });
  }
  /** a crime of chaos (smashing, crashing, big air): havoc points in a Wrecking Spree, a pop-up for the big ones */
  /** back on the wheels after a jump */
  onLand(air: number, rolls: number) { missionLand(this, air, rolls); }
  private gemRun = 0; private gemT = 0;
  havoc(n: number, text: string) {
    if (this.mode !== "play") return;
    onHavoc(this, n);
    if (text) this.popAt(this.hero.x, 3.5, this.hero.z, text, "#ffb02a");
  }
  /** someone on the sidewalk got bowled over by your car */
  pedHit(p: Ped) { if (Math.random() < 0.5) this.snd("scream", p.x, p.z, 0.5); }
  /** a traffic or parked car you destroyed */
  /** cars crushed or blown up that weren't anyone's enemy (the clip counts them with takedowns) */
  crushed = 0;
  civilWrecked(c: Car) { void c; this.crushed++; }
  /** a wagon of the armored train blown off */
  wagonDown(w: Wagon) {
    if (this.mode !== "play" && this.mode !== "attract") return;
    this.takedowns++; this.combo++; this.comboT = 4;
    const coins = Math.round(90 * (1 + this.up("luck") * 0.1) * (1 + Math.min(this.stage, 600) / 600));
    this.addCoins(coins); this.popAt(w.x, RAIL_Y + 4, w.z, `Wagon down +${coins}`, "#ffb02a", true);
    this.ev({ k: "takedown", text: "Wagon down", combo: this.combo }); this.snd("boom_big", w.x, w.z, 1);
    onWagon(this);
    if (this.mode === "play" && !this.cine && !this.bot) this.cine = { kind: "takedown", t: 0, dur: 1, x: w.x, z: w.z, y: RAIL_Y, a: Math.atan2(w.x - this.hero.x, w.z - this.hero.z) };
  }
  freeAir(a: Air) { if (!a.on) return; a.on = false; (a.kind === "chopper" ? this.chopperP : this.droneP).put(a.slot); if (a.rot >= 0) this.rotorP.put(a.rot); a.slot = -1; a.rot = -1; }
  freeRing(r: Ring) { if (!r.on || r === this.paintRing) return; r.on = false; this.ringP.put(r.slot); r.slot = -1; }
  freeRaid(r: Raid) { if (!r.on) return; r.on = false; this.raidP.get(r.kind)!.put(r.slot); r.slot = -1; }
  /** a floating pop-up: ones that land on the same spot stack upwards instead of piling up, and small ones give way once there are four */
  popAt(x: number, y: number, z: number, text: string, color = "#ffffff", big = false) {
    // a few at a time: the same callout close by just stays up longer, and a busy street never fills with text
    let lift = 0, live = 0;
    for (const q of this.pops) if (q.on && q.t < 0.9) { live++; if (Math.abs(q.x - x) < 7 && Math.abs(q.z - z) < 7) { if (!big && q.text === text) { q.t = Math.min(q.t, 0.25); return; } lift++; } }
    if (!big && (lift >= 3 || live >= 5)) return;
    const p = this.pops.find((q) => !q.on) ?? this.pops[0]; p.on = true; p.x = x; p.y = y + Math.min(lift, 4) * 1.8; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big;
  }
  ev(e: GameEvent) { if (this.mode === "attract") return; this.opts.onEvent(e); }
  // hooks the combat code calls
  carWrecked(c: Car) { onWreck(this, c); }
  airDown(a: Air) {
    if (this.mode !== "play" && this.mode !== "attract") return;
    this.takedowns++; this.combo++; this.comboT = 4;
    const coins = Math.round((a.kind === "chopper" ? 36 : 10) * (1 + this.up("luck") * 0.1) * (1 + Math.min(this.stage, 600) / 600));
    this.addCoins(coins); this.popAt(a.x, a.y + 2, a.z, `${a.kind === "chopper" ? "Chopper down" : "Drone down"} +${coins}`, "#ffe04a", a.kind === "chopper");
    if (Math.random() < 0.25) this.addPick(Math.random() < 0.5 ? "power" : "wrench", a.x, a.z, 20, POWERS[Math.floor(Math.random() * POWERS.length)], 0, 0, 6);
    this.ev({ k: "takedown", text: a.kind === "chopper" ? "Chopper down" : "Drone down", combo: this.combo });
    onAirDown(this, a);
  }
  raidDown(r: Raid) {
    const coins = Math.round((r.kind === "stash" ? 80 : 40) * (1 + this.up("luck") * 0.1) * (1 + Math.min(this.stage, 600) / 600));
    this.addCoins(coins); this.popAt(r.x, 6, r.z, `Hideout down +${coins}`, "#ffb02a", true); this.takedowns++;
    onRaidDown(this, r);
  }
  gangFrom(x: number, z: number) { let n = 0; for (const c of this.cars) if (c.on && c.role === "gang" && c.wreck <= 0) n++; if (n < this.phase.gang + 2) spawnGang(this, x, z); }
  botGoal() { return botGoal(this); }
  /** a sound placed by where it happens: panned left or right of the camera, quieter far away */
  snd(k: AgSfx, x: number, z: number, gain = 1, rate?: number) {
    if (this.mode === "attract") return;
    const dx = x - this.camPos.x, dz = z - this.camPos.z, d = Math.hypot(dx, dz);
    if (d > 260) return;
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    const pan = clamp(((dx * rx + dz * rz) / (d + 8)) * 1.3, -0.9, 0.9);
    sfx(k, { pan: -pan, gain: gain * clamp(1.15 - d / 220, 0.12, 1), rate });
  }
  takedown(c: Car, how: string) {
    this.takedowns++; this.combo++; this.comboT = 4;
    const coins = Math.round((c.role === "lt" ? 80 : c.role === "target" ? 150 : c.role === "convoy" ? 40 : 6 + Math.min(10, Math.floor(this.combo / 2))) * (1 + this.up("luck") * 0.1) * (1 + Math.min(this.stage, 600) / 600));
    // a burst of coins flies out
    const n = Math.min(14, 3 + Math.floor(coins / 12));
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, s = 4 + Math.random() * 6; this.addPick("coin", c.x, c.z, 14, null, Math.cos(a) * s, Math.sin(a) * s, 7 + Math.random() * 5); }
    this.addCoins(Math.max(0, coins - n));
    if (Math.random() < (c.role === "lt" ? 1 : 0.1 * (1 + this.up("luck") * 0.1))) { const r = Math.random(); this.addPick(r < 0.4 ? "power" : r < 0.6 ? "wrench" : r < 0.75 ? "crate" : r < 0.82 && this.lives < MAX_LIVES ? "heart" : "cash", c.x, c.z, 20, POWERS[Math.floor(Math.random() * POWERS.length)], (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 9); }
    this.popAt(c.x, 3, c.z, `${how} +${coins}`, c.role === "lt" || c.role === "target" ? "#ffd23a" : "#ffffff", c.role !== "gang");
    this.ev({ k: "takedown", text: how, combo: this.combo });
    this.snd("takedown", c.x, c.z, 0.9);
    if ((c.role !== "gang" || this.combo % 8 === 0) && this.mode === "play" && !this.cine && !this.bot) this.cine = { kind: "takedown", t: 0, dur: 0.9, x: c.x, z: c.z, y: 1, a: Math.atan2(c.x - this.hero.x, c.z - this.hero.z) };
  }

  // ---------------------------------------------------------------- weather and sky
  private updateWeather(dt: number) {
    const S = this.S, L = this.light;
    if (this.weather && this.weatherPos) {
      this.weather.position.set(this.camPos.x, 0, this.camPos.z);
      const a = this.weatherPos;
      for (let i = 0; i < a.length; i += 6) { a[i + 1] -= 46 * dt; a[i + 4] -= 46 * dt; if (a[i + 4] < 0) { const y = 50 + Math.random() * 10; a[i + 1] = y; a[i + 4] = y - 1.6; } }
      (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    const wx = this.plan.weather;
    if (wx === "snow" || wx === "dust") {
      const n = wx === "snow" ? 6 : 2;
      for (let k = 0; k < n; k++) { const x = this.camPos.x + (Math.random() - 0.5) * 90, z = this.camPos.z + (Math.random() - 0.5) * 90; if (wx === "snow") this.snowFx.spawn(x, 30, z, (Math.random() - 0.5) * 2, -4.5, (Math.random() - 0.5) * 2, 7, 0.35, 0.35, 0xffffff, 0.9); else this.snowFx.spawn(x, 1 + Math.random() * 4, z, 6, 0.2, 2, 3, 3, 8, 0xd8b088, 0.18); }
    }
    // storms: lightning now and then
    S.uFlash.value *= Math.max(0, 1 - dt * 7);
    if (L.mood === "storm") { this.lightningT -= dt; if (this.lightningT <= 0) { this.lightningT = 5 + Math.random() * 9; S.uFlash.value = 0.9; if (this.mode !== "attract") sfx("thunder", { delay: 0.3 + Math.random() * 0.8, pan: (Math.random() - 0.5) * 1.4 }); } }
    this.hemi.intensity = L.hemiI + S.uFlash.value * 1.5;
    // smoke from the docks' stacks
    for (const p of this.city.stackTops) if (Math.random() < dt * 6) this.smoke.spawn(p.x, p.y, p.z, 2 + Math.random(), 4, 1, 6, 6, 18, 0x6a6a70, 0.5);
  }

  // ---------------------------------------------------------------- camera
  /** the tallest roof under a crane or swoop shot's path, measured once when the shot starts */
  private cinePathRoof(c: { kind: string; x: number; z: number; a: number }) {
    const h = this.hero; let m = 0;
    for (let q = 0; q <= 20; q++) {
      const k = q / 20;
      let x: number, z: number;
      if (c.kind === "stage") { if (k > 0.8) break; const e = k * k * (3 - 2 * k), a = c.a + e * 1.4, r = 160 - e * 140; x = c.x + (h.x - c.x) * e + Math.sin(a) * r; z = c.z + (h.z - c.z) * e + Math.cos(a) * r; }
      else { const bx = h.x - Math.sin(this.camYaw) * 10, bz = h.z - Math.cos(this.camYaw) * 10, ax = c.x + Math.sin(c.a + 0.6) * 38, az = c.z + Math.cos(c.a + 0.6) * 38; if (k < 0.25) continue; x = bx + (ax - bx) * k; z = bz + (az - bz) * k; }
      m = Math.max(m, this.city.roofAt(x, z, 14));
    }
    return m;
  }
  private updateCamera(dt: number) {
    const h = this.hero, cam = this.camera, c = this.cine, portrait = this.h > this.w * 1.05;
    const sp = Math.hypot(h.vx, h.vz);
    if (c && c.kind !== "attract") {
      const k = Math.min(1, c.t / c.dur), e = k * k * (3 - 2 * k);
      switch (c.kind) {
        case "stage": {
          // a crane shot: high over the district, sweeping down to behind your car
          const a = c.a + e * 1.4, r = 160 - e * 140, y = 120 - e * 112;
          const tx = c.x + (h.x - c.x) * e, tz = c.z + (h.z - c.z) * e;
          tV.set(tx + Math.sin(a) * r, y, tz + Math.cos(a) * r);
          tV.y = Math.max(tV.y, c.y + 14);
          if (k > 0.75) { const q = (k - 0.75) / 0.25; tV2.set(h.x - Math.sin(h.yaw) * 10, h.y + 4.5, h.z - Math.cos(h.yaw) * 10); tV.lerp(tV2, q * q); }
          this.camPos.copy(tV); this.camLook.set(tx, 2 + (1 - e) * 10, tz); this.fov = 55 + e * 7; break;
        }
        case "phase": {
          // a look at the new target, then back behind you
          const out = k < 0.5 ? k / 0.5 : 1 - (k - 0.5) / 0.5, s = out * out * (3 - 2 * out);
          const bx = h.x - Math.sin(this.camYaw) * 10, bz = h.z - Math.cos(this.camYaw) * 10;
          const ax = c.x + Math.sin(c.a + 0.6) * 38, az = c.z + Math.cos(c.a + 0.6) * 38;
          this.camPos.set(bx + (ax - bx) * s, Math.max(h.y + 5 + s * 26, (c.y + 8) * Math.min(1, s * 3)), bz + (az - bz) * s);
          this.camLook.set(h.x + (c.x - h.x) * s, 1.5, h.z + (c.z - h.z) * s); this.fov = 62; break;
        }
        case "stop": {
          // at the curb by the shelter, low, looking back along the bus at its doors as the passengers climb aboard
          const bx = h.x + (c.x - h.x) * 0.55, bz = h.z + (c.z - h.z) * 0.55, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
          const drift = -3 + k * 6;
          this.camPos.set(c.x + fx * (this.rideHalf + 6 + drift), 1.9 + k * 0.6, c.z + fz * (this.rideHalf + 6 + drift));
          this.camLook.set(bx - fx * 1.5, 1.8, bz - fz * 1.5); this.fov = 52; break;
        }
        case "pass": {
          // a fixed camera by the road as the bus thunders past: it pans to follow
          this.camPos.set(c.x, c.y, c.z);
          this.camLook.set(h.x, h.y + 1.8, h.z); this.fov = 48 + k * 10; break;
        }
        case "steal": {
          // a quick orbit round you as you jump in
          const a = c.a + k * 1.6, r = 8 - k * 2;
          this.camPos.set(h.x + Math.sin(a) * r, h.y + 2.4 + k * 1.5, h.z + Math.cos(a) * r);
          this.camLook.set(h.x, h.y + 1.2, h.z); this.fov = 54; break;
        }
        case "takedown": case "jump": {
          const a = c.a + 1.2 + k * 1.1, r = c.kind === "jump" ? 11 : 13;
          const tx = c.kind === "jump" ? h.x : c.x, tz = c.kind === "jump" ? h.z : c.z;
          this.camPos.set(tx + Math.sin(a) * r, (c.kind === "jump" ? h.y : 0) + 3.2, tz + Math.cos(a) * r);
          this.camLook.set(tx, (c.kind === "jump" ? h.y : 0) + 1.2, tz); this.fov = 55; break;
        }
        case "boss": {
          const b = this.boss; const a = c.a + k * 0.6;
          // low and looking up at the war machine, your bus in the foreground
          this.camPos.set(b.x + Math.sin(a) * 30, 1.6 + k * 2.5, b.z + Math.cos(a) * 30);
          this.camLook.set(b.x, b.y + 5 + k * 2, b.z); this.fov = 48; break;
        }
        case "wrecked": {
          const a = c.a + k * 0.8;
          this.camPos.set(c.x - Math.sin(a) * (14 + k * 10), 6 + k * 18, c.z - Math.cos(a) * (14 + k * 10));
          this.camLook.set(c.x, 1, c.z); this.fov = 58; break;
        }
        case "phaseEnd": case "stageEnd": {
          const a = c.a + k * (c.kind === "stageEnd" ? 2.4 : 1.2), r = c.kind === "stageEnd" ? 12 + k * 14 : 11;
          this.camPos.set(h.x + Math.sin(a) * r, h.y + 2.6 + k * (c.kind === "stageEnd" ? 12 : 2), h.z + Math.cos(a) * r);
          this.camLook.set(h.x, h.y + 1.2, h.z); this.fov = 56; break;
        }
      }
    } else if (this.foot) {
      // on foot: over the shoulder; the camera turns with the way you run
      let fy = this.camYaw;
      if (sp > 1.2 && this.man.knock <= 0) { const run = Math.atan2(h.vx, h.vz), rel = angDiff(this.camYaw, run); if (Math.abs(rel) < 2.4) fy = this.camYaw + rel; }
      else if (this.man.aiming) fy = this.camYaw + angDiff(this.camYaw, this.man.aimYaw) * 0.35;
      if (this.lookBack) fy = h.yaw + Math.PI;
      this.camYaw += angDiff(this.camYaw, fy) * (1 - Math.exp(-dt * (this.lookBack ? 12 : 2.2)));
      const back = portrait ? 8.6 : 6.6, upY = portrait ? 4.4 : 3.1;
      const bx = h.x - Math.sin(this.camYaw) * back, bz = h.z - Math.cos(this.camYaw) * back;
      const blocked = this.city.blocked(h.x, h.z, bx, bz, h.y + upY);
      this.camDist += ((blocked ? 0.6 : 1) - this.camDist) * Math.min(1, dt * 4);
      tV.set(h.x - Math.sin(this.camYaw) * back * this.camDist, h.y + upY * (blocked ? 1.3 : 1), h.z - Math.cos(this.camYaw) * back * this.camDist);
      this.camPos.lerp(tV, 1 - Math.exp(-dt * 8));
      const side = portrait ? 0 : 0.9, ahead = portrait ? 5 : 3.5;
      tV2.set(h.x + Math.sin(this.camYaw) * ahead + Math.cos(this.camYaw) * side, h.y + 1.6, h.z + Math.cos(this.camYaw) * ahead - Math.sin(this.camYaw) * side);
      this.camLook.lerp(tV2, 1 - Math.exp(-dt * 10));
      this.fov = (portrait ? 68 : 58) + Math.min(6, sp * 0.4);
    } else {
      const ty = sp > 5 ? Math.atan2(h.vx, h.vz) : h.yaw;
      let fy = h.yaw + angDiff(h.yaw, ty) * 0.4;
      if (h.speed < -2) fy = h.yaw;
      if (this.lookBack) fy += Math.PI;
      if (c?.kind === "attract") fy += Math.sin(this.time * 0.11) * 0.9 + 0.5;
      this.camYaw += angDiff(this.camYaw, fy) * (1 - Math.exp(-dt * (this.lookBack ? 14 : 4.5)));
      // a bus is long and tall: the camera sits well back and up; near the parking bay it rises to look down on it
      const L = this.heroCar.info.L, H = CAR_INFO[this.ride.kind].H, bay = bayInfo();
      const nearBay = false && this.mode === "play" && bay.on && Math.hypot(bay.x - h.x, bay.z - h.z) < 30;
      this.parkK += ((nearBay ? 1 : 0) - this.parkK) * Math.min(1, dt * 2.2);
      const back = ((portrait ? 9.5 : 7.5) + L * 0.6 + sp * 0.08) * (1 - this.parkK * 0.55), upY = ((portrait ? 4.6 : 3.1) + H * 0.9 + sp * 0.03) * (1 + this.parkK * (portrait ? 2.6 : 2.2));
      // pull in when a building would block the view
      const bx = h.x - Math.sin(this.camYaw) * back, bz = h.z - Math.cos(this.camYaw) * back;
      const blocked = this.city.blocked(h.x, h.z, bx, bz, h.y + upY);
      this.camDist += ((blocked ? 0.55 : 1) - this.camDist) * Math.min(1, dt * 4);
      tV.set(h.x - Math.sin(this.camYaw) * back * this.camDist, h.y + upY * (blocked ? 1.25 : 1), h.z - Math.cos(this.camYaw) * back * this.camDist);
      this.camPos.lerp(tV, 1 - Math.exp(-dt * 9));
      const ahead = (portrait ? 9 : 6.5) * (1 - this.parkK * 0.8) + (this.parkK > 0.01 ? 0 : 0);
      tV2.set(h.x + Math.sin(this.camYaw) * ahead, h.y + 1.6 * (1 - this.parkK), h.z + Math.cos(this.camYaw) * ahead);
      if (this.parkK > 0.01) { tV2.x += (bay.x - tV2.x) * this.parkK * 0.4; tV2.z += (bay.z - tV2.z) * this.parkK * 0.4; }
      this.camLook.lerp(tV2, 1 - Math.exp(-dt * 12));
      this.fov = (portrait ? 70 : 60) + Math.min(14, sp * 0.24) + (this.nitroOn ? 7 : 0) - this.parkK * 6;
    }
    if (this.camPos.y < 1.2) this.camPos.y = 1.2;
    cam.fov += (this.fov - cam.fov) * Math.min(1, dt * 5); cam.updateProjectionMatrix();
    cam.position.copy(this.camPos);
    if (this.shake > 0) { cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake; cam.position.z += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 3.5); }
    cam.lookAt(this.camLook);
    this.sky.position.copy(cam.position);
    // the sun's shadow follows you
    const sd = this.S.uSunDir.value; this.sunL.position.set(h.x + sd.x * 200, sd.y * 200, h.z + sd.z * 200); this.sunL.target.position.set(h.x, 0, h.z);
  }
  nitroOn = false;

  // ---------------------------------------------------------------- drawing
  private drawWorld(dt: number) {
    const h = this.hero, t = this.time, night = this.light.night;
    this.heroCar.group.visible = this.mode !== "wrecked"; this.heroMan.group.visible = false;
    this.heroCar.flip = h.rollA;
    if (!this.foot) this.heroCar.pose(dt, h.x, h.y, h.z, h.yaw, h.steer, h.speed, h.accel, h.lat, h.gunYaw, night, this.S.uTime.value, h.flash);
    else {
      const m = this.man, down = m.knock > 0 && h.y < 0.05;
      this.heroMan.pose(h.x, h.y, h.z, h.yaw, m.ph, m.stride, m.pose, m.flash + (h.inv > 0 && Math.sin(t * 30) > 0 ? 0.3 : 0), down ? -1.45 : m.knock > 0 ? -0.6 : 0);
    }
    h.flash = Math.max(0, h.flash - dt * 5);
    // shield bubble flicker is drawn as sparks; nitro flames out of the back
    if (this.nitroOn && this.mode !== "wrecked") { const back = this.heroCar.info.L / 2 + 0.2, bx = h.x - Math.sin(h.yaw) * back, bz = h.z - Math.cos(h.yaw) * back; for (let k = 0; k < 2; k++) this.fire.spawn(bx + (k ? 0.5 : -0.5) * Math.cos(h.yaw), h.y + 0.5, bz - (k ? 0.5 : -0.5) * Math.sin(h.yaw), -Math.sin(h.yaw) * 8, 0.5, -Math.cos(h.yaw) * 8, 0.18, 0.9, 0.3, 0x5ac8ff, 0.9); }
    if (this.powers.shield > 0) { const a = t * 5; this.sparks.spawn(h.x + Math.cos(a) * 3.2, h.y + 1.2 + Math.sin(a * 1.7), h.z + Math.sin(a) * 3.2, 0, 0.5, 0, 0.35, 1.2, 0.2, 0x5ad8ff, 0.8); }
    // pickups bob and spin
    for (const p of this.picks) {
      if (!p.on) continue;
      const pool = this.pickP.get(p.kind)!, s = p.kind === "coin" ? 1 : 1.25, blink = p.life > 0 && p.life < 3 && Math.sin(t * 20) > 0;
      pool.place(p.slot, p.x, p.y + (p.vy === 0 ? Math.sin(p.t * 3) * 0.25 : 0), p.z, p.t * 2.4, 0, 0, blink ? 0.001 : s);
    }
    // rings, and the paint shop's ring (bright when it can hide you)
    for (const r of this.rings) {
      if (!r.on) continue;
      if (r.kind === "bay") { this.ringP.place(r.slot, r.x, -50, r.z, 0, 0, 0, 0.001); continue; }
      const pulse = 1 + Math.sin(t * 4) * 0.04;
      this.ringP.place(r.slot, r.x, 0.25, r.z, 0, 0, 0, r.r * pulse, 1, r.r * pulse);
    }
    { const r = this.paintRing, hot = h.hp < h.max * 0.7 && this.mode !== "attract" && this.paintT <= 0, pulse = hot ? 1 + Math.sin(t * 6) * 0.08 : 0.85; this.ringP.place(r.slot, r.x, 0.25, r.z, 0, 0, 0, r.r * pulse, hot ? 1 : 0.3, r.r * pulse); }
    // the parking bay painted on the road, its lines pulsing (brighter as you hold still in it)
    { const b = bayInfo(), on = false && b.on && this.mode !== "attract"; this.bayMesh.visible = on; if (on) { this.bayMesh.position.set(b.x, 0.06, b.z); this.bayMesh.rotation.y = b.yaw; this.bayMesh.scale.set(1, 1, b.len / 14); } }
    // the goal: a beacon and a floating chevron; the guide arrow over your car points the way
    const g = goalPoint(this);
    const showGoal = !!g && (this.mode === "play" || this.mode === "intro") && !this.autopilotHidden;
    this.beacon.visible = showGoal && this.parkK < 0.2; this.chevron.visible = showGoal; this.guide.visible = showGoal && !this.cine && this.parkK < 0.2;
    if (g && showGoal) {
      this.beacon.position.set(g.x, 0, g.z); (this.beacon.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(t * 3) * 0.04;
      this.chevron.position.set(g.x, (g.y ?? 0) + 9 + Math.sin(t * 3) * 0.8, g.z); this.chevron.rotation.set(Math.PI, t * 2, 0);
      const wp = this.routeTo(g.x, g.z);
      // a glowing arrow over your car, pointing along the route and tipped up so it reads from the chase camera
      this.guide.position.set(h.x, h.y + 3.4 + Math.sin(t * 5) * 0.15, h.z);
      tQ.setFromEuler(tE.set(this.h > this.w * 1.05 ? 1.05 : 0.85, 0, 0)); this.guide.quaternion.setFromAxisAngle(UP, Math.atan2(wp.x - h.x, wp.z - h.z)).multiply(tQ);
    }
    // bullets
    let n = 0;
    for (const s of this.shots) {
      if (!s.on || n >= 260) continue;
      const sp = Math.hypot(s.vx, s.vy, s.vz) || 1;
      tV.set(s.x, s.y, s.z); tV2.set(s.x + s.vx / sp, s.y + s.vy / sp, s.z + s.vz / sp);
      tM.lookAt(tV2, tV, UP); tQ.setFromRotationMatrix(tM);
      const len = s.kind === 0 ? Math.min(5, sp * 0.03) : s.kind === 1 ? 1.6 : s.kind === 3 ? 1 : 1.2;
      tM.compose(tV, tQ, tS.set(s.size, s.size, s.size * len * (s.kind === 0 ? 3 : 1)));
      this.shotMesh.setMatrixAt(n, tM); this.shotMesh.setColorAt(n, s.col); n++;
      if (s.kind === 1 && Math.random() < 0.6) this.smoke.spawn(s.x, s.y, s.z, 0, 0.6, 0, 0.7, 0.6, 2.2, 0xb0b0b0, 0.45);
    }
    for (let i = n; i < this.shotMesh.count; i++) this.shotMesh.setMatrixAt(i, HIDE);
    this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
    // beams (rail, laser, tesla arcs)
    n = 0;
    for (const b of this.beams) {
      if (!b.on) continue;
      b.t -= dt; if (b.t <= 0) { b.on = false; continue; }
      tV.set(b.x0, b.y0, b.z0); tV2.set(b.x1, b.y1, b.z1); const len = tV.distanceTo(tV2);
      tM.lookAt(tV2, tV, UP); tQ.setFromRotationMatrix(tM); tM.compose(tV, tQ, tS.set(b.w * Math.min(1, b.t * 8), b.w * Math.min(1, b.t * 8), len));
      this.beamMesh.setMatrixAt(n, tM); this.beamMesh.setColorAt(n, b.c); n++;
    }
    for (let i = n; i < this.beamMesh.count; i++) this.beamMesh.setMatrixAt(i, HIDE);
    this.beamMesh.instanceMatrix.needsUpdate = true; if (this.beamMesh.instanceColor) this.beamMesh.instanceColor.needsUpdate = true;
    // warning rings: red rings that close in before a hit lands
    n = 0;
    for (const w of this.warns) {
      if (!w.on) continue;
      const k = w.t / w.max, s = w.r * (1.4 - k * 0.4);
      tM.makeScale(s, 1, s).setPosition(w.x, 0.3, w.z); this.warnMesh.setMatrixAt(n, tM); this.warnMesh.setColorAt(n, tC.set(w.kind ? "#ffb02a" : "#ff2a3a").multiplyScalar(0.6 + 0.6 * Math.abs(Math.sin(t * 14)))); n++;
    }
    for (let i = n; i < this.warnMesh.count; i++) this.warnMesh.setMatrixAt(i, HIDE);
    this.warnMesh.instanceMatrix.needsUpdate = true; if (this.warnMesh.instanceColor) this.warnMesh.instanceColor.needsUpdate = true;
    n = 0;
    for (const s of this.shocks) {
      if (!s.on) continue;
      s.t += dt; if (s.t > 0.6) { s.on = false; continue; }
      const r = s.r * (0.2 + s.t / 0.6); tM.makeScale(r, 1, r).setPosition(s.x, s.y + 0.4, s.z); this.shockMesh.setMatrixAt(n, tM); this.shockMesh.setColorAt(n, tC.copy(s.c).multiplyScalar(1 - s.t / 0.6)); n++;
    }
    for (let i = n; i < this.shockMesh.count; i++) this.shockMesh.setMatrixAt(i, HIDE);
    this.shockMesh.instanceMatrix.needsUpdate = true; if (this.shockMesh.instanceColor) this.shockMesh.instanceColor.needsUpdate = true;
    for (const p of this.carPools.values()) p.commit();
    for (const p of this.turretP.values()) p.commit();
    this.pedP.commit(); this.pedP2.commit();
    for (const p of this.pickP.values()) p.commit();
    for (const p of this.raidP.values()) p.commit();
    this.chopperP.commit(); this.droneP.commit(); this.rotorP.commit(); this.ringP.commit(); this.bombP.commit(); this.barrierP.commit();
    this.city.commit();
  }
  autopilotHidden = false; private wp = { x: 0, z: 0 };
  touchMode = false; gangGoalX = 0; gangGoalZ = 0; gangGoalHero = true;
  /** the next point along the roads toward a place (your guide arrow and the autopilot) */
  routeTo(x: number, z: number): { x: number; z: number } {
    const h = this.hero;
    const W = this.wp;
    if (Math.hypot(x - h.x, z - h.z) < 60 && !this.city.blocked(h.x, h.z, x, z, 2.5)) { W.x = x; W.z = z; return W; }
    const [i, j] = this.city.nearNode(h.x, h.z);
    const nx = roadX(i), nz = roadX(j);
    // from the nearest junction, the neighbour that brings you closest
    let best = Infinity, bi = i, bj = j;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]] as [number, number][]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > N || b > N) continue;
      const d = Math.hypot(roadX(a) - x, roadX(b) - z) + (di === 0 && dj === 0 ? 0 : 8);
      if (d < best) { best = d; bi = a; bj = b; }
    }
    // if you're not at the junction yet and it's on the way, go to it first
    const dn = Math.hypot(nx - h.x, nz - h.z);
    if (dn > 14 && Math.hypot(nx - x, nz - z) < Math.hypot(h.x - x, h.z - z) + 10) { W.x = nx; W.z = nz; return W; }
    W.x = roadX(bi); W.z = roadX(bj);
    return W;
  }

  // ---------------------------------------------------------------- the overlay: radar, markers, bars, pop-ups
  private pj = { x: 0, y: 0, ok: false };
  drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, dpr = W / Math.max(1, this.w);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cam = this.camera, w = this.w, hh = this.h;
    const PJ = this.pj, proj = (x: number, y: number, z: number) => { tV.set(x, y, z).project(cam); if (tV.z >= 1) return null; PJ.x = (tV.x * 0.5 + 0.5) * w; PJ.y = (-tV.y * 0.5 + 0.5) * hh; PJ.ok = Math.abs(tV.x) < 1.1 && Math.abs(tV.y) < 1.1; return PJ; };
    const cine = !!this.cine && this.cine.kind !== "attract";
    // health bars and names over the big ones (not over the cinematic shots)
    if (!cine) for (const car of this.cars) {
      if (!car.on || car.wreck > 0) continue;
      const d = Math.hypot(car.x - this.hero.x, car.z - this.hero.z); if (d > 120) continue;
      // the wanted cars (and the tank for the showdown) wear a green tag
      if (car.mark && car.role === "parked") { if (car.mark !== 2) continue; const p = proj(car.x, car.y + 5 + Math.sin(this.time * 4) * 0.3, car.z); if (p && p.ok) { c.font = "900 12px system-ui, sans-serif"; c.textAlign = "center"; const tw = c.measureText("SOS").width + 16; c.fillStyle = "rgba(60,20,10,.85)"; c.beginPath(); c.roundRect(p.x - tw / 2, p.y - 15, tw, 20, 10); c.fill(); c.strokeStyle = "#ff8a3a"; c.lineWidth = 2; c.stroke(); c.fillStyle = "#ffb07a"; c.fillText("SOS", p.x, p.y); } continue; }
      if (car.role !== "target" && car.role !== "lt" && car.role !== "convoy" && !((car.role === "gang" || car.role === "cop") && car.hp < car.max)) continue;
      const p = proj(car.x, car.y + 3.6, car.z); if (!p || !p.ok) continue;
      const bw = car.role === "gang" || car.role === "cop" ? 34 : 60;
      c.fillStyle = "rgba(10,12,24,.75)"; c.fillRect(p.x - bw / 2 - 1, p.y - 1, bw + 2, 7);
      c.fillStyle = car.role === "gang" ? "#ff5a5a" : car.role === "cop" ? "#5a8aff" : car.role === "convoy" ? "#ffb02a" : "#ff3ab0"; c.fillRect(p.x - bw / 2, p.y, (bw * Math.max(0, car.hp)) / car.max, 5);
      if (car.name && !cine) { c.font = "800 12px system-ui, sans-serif"; c.textAlign = "center"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(car.name, p.x, p.y - 5); c.fillStyle = "#fff"; c.fillText(car.name, p.x, p.y - 5); }
    }
    if (!cine && this.train.armored) for (const w of this.train.wagons) {
      if (!w.alive || w.hp >= w.max) continue;
      const p = proj(w.x, RAIL_Y + 6.5, w.z); if (!p || !p.ok) continue;
      c.fillStyle = "rgba(10,12,24,.75)"; c.fillRect(p.x - 26, p.y - 1, 52, 7); c.fillStyle = "#ffb02a"; c.fillRect(p.x - 25, p.y, (50 * w.hp) / w.max, 5);
    }
    if (!cine) for (const r of this.raids) {
      if (!r.on || r.hp >= r.max) continue;
      const p = proj(r.x, r.y + 5, r.z); if (!p || !p.ok) continue;
      c.fillStyle = "rgba(10,12,24,.75)"; c.fillRect(p.x - 21, p.y - 1, 42, 7); c.fillStyle = "#ffb02a"; c.fillRect(p.x - 20, p.y, (40 * r.hp) / r.max, 5);
    }
    // pop-ups
    for (const p of this.pops) {
      if (!p.on) continue;
      const q = proj(p.x, p.y + p.t * 3, p.z); if (!q) continue;
      c.globalAlpha = Math.min(1, (1.3 - p.t) * 3); c.font = `900 ${p.big ? 22 : 15}px system-ui, sans-serif`; c.textAlign = "center"; c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.75)"; c.strokeText(p.text, q.x, q.y); c.fillStyle = p.color; c.fillText(p.text, q.x, q.y); c.globalAlpha = 1;
    }
    if (cine || this.mode !== "play") return;
    // the goal off screen: an arrow at the edge with the distance
    const g = goalPoint(this);
    if (g) {
      const d = Math.hypot(g.x - this.hero.x, g.z - this.hero.z);
      tV.set(g.x, (g.y ?? 0) + 2, g.z).project(cam);
      let sx = tV.x, sy = tV.y; const behind = tV.z > 1;
      if (behind) { sx = -sx; sy = -sy; }
      if (behind || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.88) {
        const m = Math.max(Math.abs(sx) / 0.86, Math.abs(sy) / 0.8, 0.001); sx /= m; sy /= m;
        // kept between the HUD at the top and the thumb buttons at the bottom
        const top = hh * (hh > w ? 0.2 : 0.24), bot = hh * (hh > w ? 0.64 : 0.56);
        const px = w * 0.08 + (sx * 0.5 + 0.5) * w * 0.84, py = top + (-sy * 0.5 + 0.5) * (bot - top), ang = Math.atan2(-sy, sx);
        c.save(); c.translate(px, py); c.rotate(ang); c.fillStyle = "#3aff8a"; c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 2; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -11); c.lineTo(-3, 0); c.lineTo(-8, 11); c.closePath(); c.fill(); c.stroke(); c.restore();
        c.font = "800 12px system-ui, sans-serif"; c.textAlign = "center"; c.fillStyle = "#3aff8a"; c.fillText(`${Math.round(d)} m`, px - Math.cos(ang) * 26, py - Math.sin(ang) * 26 + 4);
      } else {
        const p = proj(g.x, (g.y ?? 0) + 13, g.z); if (p) { c.font = "800 13px system-ui, sans-serif"; c.textAlign = "center"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(`${Math.round(d)} m`, p.x, p.y); c.fillStyle = "#3aff8a"; c.fillText(`${Math.round(d)} m`, p.x, p.y); }
      }
    }
    this.drawRadar(c, w, hh);
  }
  private drawRadar(c: CanvasRenderingContext2D, w: number, hh: number) {
    const portrait = hh > w, short = !portrait && hh < 500, R = portrait ? 50 : short ? 44 : 62, cx = w - R - (portrait ? 12 : 14), cy = (portrait ? 214 : short ? 52 : 92) + R, range = 170, k = R / range, h = this.hero;
    c.save();
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fillStyle = "rgba(8,12,28,.72)"; c.fill(); c.lineWidth = 2; c.strokeStyle = "rgba(122,200,255,.55)"; c.stroke();
    c.clip();
    const ca = Math.cos(this.camYaw), sa = Math.sin(this.camYaw);
    const map = (x: number, z: number): [number, number] => { const dx = x - h.x, dz = z - h.z; return [cx + (-dx * ca + dz * sa) * k, cy - (dx * sa + dz * ca) * k]; };
    // roads
    c.strokeStyle = "rgba(160,180,210,.35)"; c.lineWidth = 16 * k * 1.1;
    for (let i = 0; i <= N; i++) { const p = roadX(i); if (Math.abs(p - h.x) < range * 1.5) { const [ax, ay] = map(p, -HALF), [bx, by] = map(p, HALF); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); } if (Math.abs(p - h.z) < range * 1.5) { const [ax, ay] = map(-HALF, p), [bx, by] = map(HALF, p); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); } }
    const dot = (x: number, z: number, r: number, col: string) => { const [px, py] = map(x, z); c.fillStyle = col; c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); };
    for (const p of this.picks) if (p.on && p.kind !== "coin") dot(p.x, p.z, p.kind === "bag" ? 3 : 2, p.kind === "heart" ? "#ff5a8a" : p.kind === "bag" ? "#2af0ff" : "#7af0ff");
    dot(this.paintRing.x, this.paintRing.z, 4.5, "#2ad8ff");
    dot(this.city.depot.rx, this.city.depot.rz, 3.5, "#ffb02a"); dot(this.city.garage.rx, this.city.garage.rz, 3.5, "#ffd23a");
    if (this.train.armored) for (const w of this.train.wagons) if (w.alive) dot(w.x, w.z, 3, "#ffb02a");
    for (const r of this.rings) if (r.on) dot(r.x, r.z, 5, r.color);
    for (const r of this.raids) if (r.on) dot(r.x, r.z, 3.5, "#ffb02a");
    const blink = Math.sin(this.time * 12) > 0;
    for (const car of this.cars) if (car.on && car.wreck <= 0) {
      if (car.role === "parked") { if (car.mark === 2) dot(car.x, car.z, 4, "#ff8a3a"); continue; }
      if (car.role === "traffic") continue;
      if (car.role === "cop") { dot(car.x, car.z, car.turretSlot >= 0 ? 4 : 3, blink ? "#3a7aff" : "#ff3a4a"); continue; }
      dot(car.x, car.z, car.role === "gang" ? 2.6 : 4.5, car.role === "gang" ? "#ff4a4a" : car.role === "convoy" ? "#ffb02a" : "#ff3ab0");
    }
    for (const a of this.air) if (a.on && a.dead <= 0) dot(a.x, a.z, 3, a.cop ? (blink ? "#3a7aff" : "#ff3a4a") : "#ffe04a");
    if (this.boss.on) dot(this.boss.x, this.boss.z, 6, "#ff2a5a");
    const g = goalPoint(this);
    if (g) { const [gx, gy] = map(g.x, g.z), dd = Math.hypot(gx - cx, gy - cy); const s = dd > R - 6 ? (R - 6) / dd : 1; c.fillStyle = "#3aff8a"; c.beginPath(); c.arc(cx + (gx - cx) * s, cy + (gy - cy) * s, 4.5, 0, Math.PI * 2); c.fill(); }
    c.restore();
    // you
    c.save(); c.translate(cx, cy); c.rotate(-angDiff(this.camYaw, h.yaw)); c.fillStyle = "#fff"; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 6); c.lineTo(0, 3); c.lineTo(-5, 6); c.closePath(); c.fill(); c.restore();
  }
  emitHud() {
    const h = this.hero, b = this.boss;
    const powers: Hud["powers"] = []; for (const k of POWERS) if (this.powers[k] > 0) powers.push({ id: k, left: this.powers[k], secs: POWER_SECS[k] });
    const cd = bombOf(this.bombSel).cd * (1 - this.up("belt") * 0.05);
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, city: this.cityDef.name, district: this.phase.districtName, phase: this.phaseI + 1, phases: this.plan.phases.length, kind: this.phase.kind, title: this.phase.title,
      prog: clamp(this.prog, 0, 1), progText: progText(this),
      rideName: this.ride.name, pax: h.carry, seats: carOf(this.opts.bus).seats, dock: dockHud(this),
      hp: clamp(h.hp / h.max, 0, 1), lives: this.lives, coins: this.coins, nitro: clamp(h.nitro / h.nitroMax, 0, 1),
      bomb: this.bombSel, bombN: this.bombN.get(this.bombSel) ?? 0, bombMax: this.bombCap, bombCharge: (this.bombT.get(this.bombSel) ?? 0) / cd, bombKinds: this.bombKinds, gun: this.powers.super > 0 ? "Golden Barrage" : this.gun.name,
      powers, boss: b.on ? { name: b.name, hp: clamp(b.hp / b.max, 0, 1) } : null, target: hudTarget(this),
      timer: this.timer, carry: h.carry, speed: Math.round(Math.abs(h.speed) * 3.6), mode: this.mode, remix: this.plan.remix, cine: !!this.cine && this.cine.kind !== "attract", combo: this.combo, nitroOn: this.nitroOn,
    });
  }
  private radio() {
    const k = this.phase.kind, n = this.phase.target || this.plan.gangName;
    const lines: Record<PhaseKind, string[]> = {
      drift: ["Neon drift! Brake, steer and hang that tail out.", "Longer slides, bigger multiplier. Don't straighten up!"],
      express: ["Race night! Roll into the pink ring to start the clock.", "Every gate buys you seconds. Go go go!"],
      trap: ["Light gates ahead. Show them what this car can do!", "Long straight, full nitro, straight through!"],
      rush: ["Night traffic is thick. Brush past them, don't touch.", "Sound the horn and the traffic pulls over!"],
      pirates: [`${this.plan.gangName} own ${this.phase.districtName} tonight. Wreck their cars!`, "Show the gang whose streets these are!"],
      chase: [`${n} grabbed the diamond case in ${this.phase.districtName}!`, "Stay on that getaway car, don't lose it!"],
      convoy: ["The gang convoy is armored. Use your bombs!", "Hit the trucks before they reach the highway!"],
      terminal: ["Stunt show! Hit the glowing ramps flat out.", "Faster off the ramp means more barrel rolls!"],
      luggage: ["Diamonds are glowing all over the streets. Sweep them up!", "Gang cars grabbed some: wreck them to get them back!"],
      drones: ["Gang drones overhead! The Flak Burst works best!", "Keep shooting up there!"],
      train: ["The gang hijacked the sky train! Drive the outer road under it!", "Blow the wagons off the rails!"],
      boss: [`${this.boss.name || n} is armored to the teeth. Roof gun and bombs!`, "Watch the red rings on the road!"],
    };
    const l = lines[k]; this.ev({ k: "radio", text: l[Math.floor(Math.random() * l.length)] }); sfx("radio");
  }
  fireworks() {
    const h = this.hero, cols = [0xff3ab0, 0x2af0ff, 0xffd23a, 0x7aff6a, 0xff7a2a, 0xb06aff];
    for (let b = 0; b < 7; b++) {
      const x = h.x + (Math.random() - 0.5) * 50, y = 22 + Math.random() * 22, z = h.z + (Math.random() - 0.5) * 50, col = cols[b % cols.length];
      for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, e = Math.random() * 3.14, s = 9 + Math.random() * 6; this.fire.spawn(x, y, z, Math.cos(a) * Math.sin(e) * s, Math.cos(e) * s, Math.sin(a) * Math.sin(e) * s, 1.4 + Math.random(), 1.4, 0.3, col, 1, 6, 1.2); }
    }
  }

  // ---------------------------------------------------------------- the engine's hum (a live synth through the sound engine)
  private engineSound() {
    const c = audio.ensure(); const out = audio.sfxOut;
    const on = (this.mode === "play" || this.mode === "intro") && !audio.isMuted && this.running;
    if (!on || !c || !out) { this.engineOff(); return; }
    if (!this.engine) {
      try {
        const osc = c.createOscillator(), osc2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        osc.type = this.ride.kind === "ev" ? "sine" : "sawtooth"; osc2.type = this.ride.kind === "ev" ? "triangle" : "square"; f.type = "lowpass"; f.frequency.value = 900; f.Q.value = 4; g.gain.value = 0;
        osc.connect(f); osc2.connect(f); f.connect(g); g.connect(out); osc.start(); osc2.start();
        this.engine = { osc, osc2, g, f };
      } catch { return; }
    }
    // a sports engine: six gears that scream up to the limiter and drop on every shift; the EV whines instead
    const h = this.hero, sp = Math.abs(h.speed), top = this.ride.top, gear = Math.min(5, Math.floor((sp / top) * 6)), rpm = ((sp / top) * 6 - gear) * 0.7 + 0.3 + gear * 0.04;
    const f0 = (this.ride.kind === "ev" ? 110 + rpm * 300 : 48 + rpm * 120) + (this.nitroOn ? 30 : 0) + (h.drift > 3 ? 14 : 0), t = c.currentTime;
    if (gear > this.lastGear && this.mode === "play" && this.ride.kind !== "ev") sfx("bov", { gain: 0.6, rate: 0.95 + Math.random() * 0.1 });
    this.lastGear = gear;
    this.engine.osc.frequency.setTargetAtTime(f0, t, 0.05); this.engine.osc2.frequency.setTargetAtTime(f0 * 0.5, t, 0.05);
    this.engine.f.frequency.setTargetAtTime(700 + rpm * 1900, t, 0.08);
    this.engine.g.gain.setTargetAtTime(this.mode === "play" ? 0.022 + Math.min(1, sp / top) * 0.028 : 0.014, t, 0.1);
  }
  private engineOff() { if (!this.engine) return; const e = this.engine; this.engine = null; try { const c = audio.ensure(); e.g.gain.setTargetAtTime(0, c ? c.currentTime : 0, 0.05); window.setTimeout(() => { try { e.osc.stop(); e.osc2.stop(); e.g.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ } }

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
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Shift", "Tab"].includes(k)) e.preventDefault();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down && !e.repeat) {
      if (k === "q") dropBomb(this);
      else if (k === "e" || k === "f" || k === "h" || k === "Enter") this.honk();
      else if (k === "x" || k === "Tab") this.cycleBomb();
      else if (k === "r") { if (this.hero.resetT <= 0 && this.mode === "play") { this.hero.resetT = 3; this.heroToRoad(); sfx("whoosh"); } }
    }
    this.lookBack = this.keys.has("c");
    this.fireHeld = this.keys.has("j") || this.mouseFire;
  };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (e.type === "pointerdown") { if (e.button === 2) dropBomb(this); else if (e.button === 0) this.mouseFire = true; }
    else this.mouseFire = false;
    this.fireHeld = this.keys.has("j") || this.mouseFire;
  };
  setAxis(x: number, y: number) { this.axisX = x; this.axisY = y; }

  dispose() {
    this.stop(); this.gov.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("pointerup", this.onPointer);
    this.city.dispose(); this.heroCar.dispose(); this.heroMan.dispose(); this.boss.dispose();
    (this.pedP.mesh.material as THREE.Material).dispose();
    for (const p of [...this.carPools.values(), ...this.turretP.values(), ...this.pickP.values(), ...this.raidP.values(), this.chopperP, this.droneP, this.rotorP, this.ringP, this.bombP, this.barrierP, this.pedP, this.pedP2, this.locoP, this.wagonP]) p.dispose();
    for (const m of [this.shotMesh, this.beamMesh, this.warnMesh, this.shockMesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    for (const m of [this.chevron, this.guide, this.beacon, this.sky, this.bayMesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.smoke.dispose(); this.fire.dispose(); this.sparks.dispose(); this.snowFx.dispose();
    if (this.weather) { this.weather.geometry.dispose(); (this.weather.material as THREE.Material).dispose(); }
    this.envRT?.dispose(); this.pmrem.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    const w = window as unknown as { __ag?: Game }; if (w.__ag === this) delete w.__ag;
  }
}
/** hero cars with no traffic copy leave the wreck of the closest one */
const WRECK_LOOK: Partial<Record<CarKind, CarKind>> = { drift: "racer", rally: "coupe", ev: "coupe", track: "racer", interceptor: "muscle", hyper: "wedge", phantom: "getaway", aurum: "gt" };
const GEMS = ["#2af0ff", "#ff3ab0", "#b06aff", "#7affd8", "#ffd23a", "#ff6a8a", "#6ab0ff", "#e8f4ff"];
export const POWER_HEX: Record<PowerId, string> = { shield: "#5ad8ff", magnet: "#c07aff", rage: "#ff4a5a", rapid: "#ffd23a", nitro: "#3affb0", super: "#ff8a2a" };
const POWER_TEXT: Record<PowerId, string> = { shield: "Shield up!", magnet: "Coin magnet!", rage: "Double damage!", rapid: "Rapid fire!", nitro: "Endless nitro!", super: "Golden Barrage!" };
export { KIND_TITLE };
