// Siren Strike — the game. You drive an armed pursuit car through a living 3D city: traffic on four-lane roads,
// gang cars that hunt you, choppers and drones overhead, a getaway car to run down, convoys, hostages, check rings,
// bombs to defuse, hideouts to blow up and, at the end of every stage, the gang boss's machine. Your roof gun aims by
// itself; bombs (spikes, sticky, EMP, cluster, mines, shockwave, flame, air strike) recharge; nitro, ramps, coins,
// hearts, repair kits and power-ups lie in the streets. Every stage is a named operation of missions in the city's
// districts; the next mission and the next stage begin by themselves. The camera chases you, swoops to each new
// target, slows down for big takedowns and jumps, looks up at the boss and circles you when a stage is won.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { audio } from "@/lib/audio";
import { City, HALF, N, RW, S as BLOCK, roadX } from "./city";
import { HeroCar } from "./hero";
import { Pool } from "./pool";
import { Sprites } from "./fx";
import { glowTex, puffTex, sparkTex } from "./kit";
import { shared, skyMat, vehicleMat, type Shared } from "./mat";
import { carModel, chevronModel, chopperModel, droneModel, personModel, pickModel, raidModel, ringModel, rotorModel, bombModel, barrierModel, type CarKind, type PickKind, type RaidKind } from "./models";
import { stagePlan, KIND_TITLE, type PhaseKind, type PhasePlan, type StagePlan } from "./stages";
import { lightFor, type City as CityDef, type Light, type Mood } from "./cities";
import { BOMBS, POWERS, POWER_SECS, bombMax, bombOf, gunOf, rideOf, type BombId, type GunId, type PowerId, type Ride, type RideId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type SirenSfx } from "./sound";
import { angDiff, clamp } from "./rng";
import type { Air, BombObj, Car, Pick, Pop, Raid, Ring, Shot, Warn } from "./types";
import { collideAll, heroDrive, nextNode, spawnCar, updateCars, freeCar } from "./drive";
import { damageCar, freeBomb, gangFire, heroWeapons, updateAir, updateBombs, updateRaids, updateShots, updateWarns, dropBomb, explode } from "./combat";
import { botGoal, gangAt, goalPoint, hudTarget, onAirDown, onPhaseClear, onRaidDown, onWreck, progText, setupPhase, spawnGang, updatePhase } from "./missions";
import { BossCtl } from "./boss";

export type Mode = "attract" | "intro" | "play" | "wrecked" | "phaseEnd" | "stageEnd";
export interface Hud {
  stage: number; stageName: string; city: string; district: string; phase: number; phases: number; kind: PhaseKind; title: string; prog: number; progText: string;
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
  | { k: "radio"; text: string } | { k: "hurt" } | { k: "toast"; text: string; color: string };
export interface GameOptions {
  stage: number; phase: number; lives: number; coins: number; autoFire: boolean;
  ride: RideId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, phase: number) => void; onTotals?: (takedowns: number, bosses: number, secs: number) => void;
}
export interface Hero {
  x: number; z: number; y: number; vy: number; yaw: number; vx: number; vz: number; speed: number; steer: number; hp: number; max: number; nitro: number; nitroMax: number;
  inv: number; gunCD: number; gunYaw: number; airT: number; carry: number; accel: number; lat: number; drift: number; flash: number; target: number; beam: number; onRamp: number; wreck: number; resetT: number; skidT: number;
}
type CineKind = "stage" | "phase" | "takedown" | "jump" | "boss" | "wrecked" | "phaseEnd" | "stageEnd" | "attract";
interface Cine { kind: CineKind; t: number; dur: number; x: number; z: number; y: number; a: number }

const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = new THREE.Vector3(), tC = new THREE.Color(), tE = new THREE.Euler();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0), UP = new THREE.Vector3(0, 1, 0);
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
  ringP: Pool; personP: Pool; bombP: Pool; barrierP: Pool; chevron: THREE.Mesh; beacon: THREE.Mesh; guide: THREE.Mesh;
  shotMesh: THREE.InstancedMesh; beamMesh: THREE.InstancedMesh; warnMesh: THREE.InstancedMesh; shockMesh: THREE.InstancedMesh;
  smoke: Sprites; fire: Sprites; sparks: Sprites; weather: THREE.LineSegments | null = null; private weatherPos: Float32Array | null = null; snowFx: Sprites;
  boss: BossCtl;
  // state
  mode: Mode = "attract"; stage = 1; phaseI = 0; time = 0; slow = 1; cine: Cine | null = null; private endT = 0;
  cars: Car[] = []; air: Air[] = []; shots: Shot[] = []; bombs: BombObj[] = []; picks: Pick[] = []; rings: Ring[] = []; raids: Raid[] = []; warns: Warn[] = []; pops: Pop[] = []; shocks: { on: boolean; x: number; y: number; z: number; t: number; r: number; c: THREE.Color }[] = [];
  beams: { on: boolean; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; c: THREE.Color; w: number }[] = [];
  hero: Hero = { x: 0, z: 0, y: 0, vy: 0, yaw: 0, vx: 0, vz: 0, speed: 0, steer: 0, hp: 600, max: 600, nitro: 1, nitroMax: 1, inv: 0, gunCD: 0, gunYaw: 0, airT: 0, carry: 0, accel: 0, lat: 0, drift: 0, flash: 0, target: -1, beam: 0, onRamp: -1, wreck: 0, resetT: 0, skidT: 0 };
  ride: Ride; lives = START_LIVES; coins = 0; powers: Record<PowerId, number> = { shield: 0, magnet: 0, rage: 0, rapid: 0, nitro: 0, super: 0 };
  bombN = new Map<BombId, number>(); bombT = new Map<BombId, number>(); bombSel: BombId = "sticky"; bombKinds: BombId[] = ["spikes", "sticky"];
  prog = 0; count = 0; timer = 0; extra = 0; phaseCoins = 0; private stageCoins = 0; takedowns = 0; private bossesN = 0; private secs = 0; combo = 0; comboT = 0; private hudT = 0; shake = 0;
  lt: Car | null = null; ltSpawned = false; target: Car | null = null; vault: Ring | null = null; vaultHp = 0; vaultMax = 1; gangT = 0; pickT = 0; trafficT = 0; airT = 0; private radioT = 0; lightningT = 8; private sirenT = 0;
  assist = 1; autoFire = true;
  // input
  keys = new Set<string>(); axisX = 0; axisY = 0; fireHeld = false; nitroHeld = false; brakeHeld = false; lookBack = false; autopilot = false; /** tests and clips: the autopilot plays every phase */ bot = false; private mouseFire = false;
  ap = { ni: -1, nj: -1, pi: -1, pj: -1, stuck: 0, back: 0, bombT: 0, wx: 0, wz: 0 };
  // camera
  camPos = new THREE.Vector3(0, 60, 60); private camLook = new THREE.Vector3(); camYaw = 0; private camDist = 1; fov = 62;
  noOverlay = false; /** art and clips: force a time of day */ moodOverride: Mood | null = null; idGen = 1;
  private engine: { osc: OscillatorNode; osc2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "ss-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "ss-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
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
    this.ride = rideOf(opts.ride);
    this.heroCar = new HeroCar(this.scene, this.S, this.ride, !this.low, shadows);
    this.vmat = this.city.vmat;
    const P = (g: THREE.BufferGeometry, cap: number, sh = false) => { const p = new Pool(g, this.vmat, cap, sh && shadows); this.scene.add(p.mesh); return p; };
    const kinds: CarKind[] = ["hatch", "sedan", "taxi", "van", "bus", "convert", "icecream", "pickup", "suv", "truck", "pod", "racer", "muscle", "gunner", "ram", "monster", "getaway", "cash", "brute"];
    for (const k of kinds) this.carPools.set(k, P(carModel(k, this.low), k === "bus" || k === "icecream" || k === "monster" ? 10 : k === "getaway" || k === "brute" ? 6 : k === "cash" ? 10 : 28, true));
    this.chopperP = P(chopperModel(this.low), 12, true); this.droneP = P(droneModel(this.low), 20); this.rotorP = P(rotorModel(4.6), 12);
    for (const k of ["turret", "shack", "stash", "mast"] as RaidKind[]) this.raidP.set(k, P(raidModel(k, this.low), 14, true));
    for (const k of ["coin", "cash", "heart", "wrench", "power", "crate", "evidence"] as PickKind[]) this.pickP.set(k, P(pickModel(k), k === "coin" ? 260 : 40));
    this.ringP = P(ringModel(), 14); this.personP = P(personModel(), 24); this.bombP = P(bombModel(), 24); this.barrierP = P(barrierModel(), 24);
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
    for (let i = 0; i < 64; i++) this.cars.push(this.blankCar(i));
    for (let i = 0; i < 16; i++) this.air.push({ on: false, kind: "drone", slot: -1, rot: -1, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, hp: 0, max: 1, t: 0, gunCD: 0, rocketCD: 0, flash: 0, orbit: 0, dead: 0, vy: 0 });
    for (let i = 0; i < 260; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, mine: false, splash: 0, home: -1, air: 1, pierce: 0, col: new THREE.Color(), size: 0.3, kind: 0, tx: 0, tz: 0, hitId: -1 });
    for (let i = 0; i < 40; i++) this.bombs.push({ on: false, def: BOMBS[0], x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, stick: -1, mine: true, state: 0, ax: 0, az: 0, life: 0, slot: -1, pool: 0 });
    for (let i = 0; i < 300; i++) this.picks.push({ on: false, kind: "coin", power: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, t: 0, slot: -1, life: 0 });
    for (let i = 0; i < 12; i++) this.rings.push({ on: false, kind: "pickup", x: 0, z: 0, r: 6, t: 0, hold: 0, need: 1.2, slot: -1, timer: 0, people: [], bomb: -1, color: "#3aff8a" });
    for (let i = 0; i < 24; i++) this.raids.push({ on: false, kind: "turret", x: 0, z: 0, ry: 0, hp: 0, max: 1, slot: -1, top: -1, cd: 0, flash: 0, aim: 0, y: 0 });
    for (let i = 0; i < 40; i++) this.warns.push({ on: false, x: 0, z: 0, r: 1, t: 0, max: 1, dmg: 0, mine: false, kind: 0 });
    for (let i = 0; i < 28; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    for (let i = 0; i < 16; i++) this.shocks.push({ on: false, x: 0, y: 0, z: 0, t: 0, r: 1, c: new THREE.Color() });
    for (let i = 0; i < 24; i++) this.beams.push({ on: false, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, t: 0, c: new THREE.Color(), w: 0.3 });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.autoFire = opts.autoFire;
    this.setLoadout({ ride: opts.ride, gun: opts.gun, bomb: opts.bomb, bombKinds: opts.bombKinds, upgrades: opts.upgrades, autoFire: opts.autoFire }, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    // dev only: the game and a few helpers for the art and clip scripts
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __siren: this, __sirenKit: { gangAt, damageCar, explode, stagePlan } });
  }
  blankCar(i: number): Car {
    return { on: false, id: i, kind: "sedan", role: "traffic", pool: null, slot: -1, x: 0, z: 0, y: 0, vy: 0, yaw: 0, speed: 0, top: 20, acc: 10, turn: 2, kvx: 0, kvz: 0, spin: 0, hp: 1, max: 1, r: 2.3, mass: 1, L: 4.6,
      ni: 0, nj: 0, pi: 0, pj: 0, nav: "wander", lane: 1, think: 0, stuck: 0, back: 0, gx: 0, gz: 0, direct: false, gunCD: 0, gun: 0, dmg: 0, stun: 0, slow: 0, burn: 0, flash: 0, wreck: 0, carry: 0, name: "", bonus: 0, hitBy: 0, airT: 0, siren: 0, body: new THREE.Color(), trim: new THREE.Color() };
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get gun() { return gunOf(this.opts.gun); }
  dmgK() { return (1 + this.up("power") * 0.12) * (this.powers.rage > 0 ? 2 : 1); }
  setLoadout(o: { ride: RideId; gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; autoFire: boolean }, first = false) {
    const rideChanged = o.ride !== this.opts.ride || first;
    this.opts.ride = o.ride; this.opts.gun = o.gun; this.opts.bomb = o.bomb; this.opts.bombKinds = o.bombKinds; this.opts.upgrades = o.upgrades; this.autoFire = o.autoFire;
    this.ride = rideOf(o.ride); if (rideChanged) this.heroCar.setRide(this.ride);
    const frac = this.hero.max > 0 ? this.hero.hp / this.hero.max : 1;
    this.hero.max = Math.round(this.ride.hp * (1 + this.up("armor") * 0.12)); this.hero.hp = first ? this.hero.max : Math.max(1, Math.round(frac * this.hero.max));
    this.hero.nitroMax = 1 + this.up("nitro") * 0.15;
    this.bombKinds = [...o.bombKinds]; this.bombSel = o.bombKinds.includes(o.bomb) ? o.bomb : o.bombKinds[0];
    const mx = bombMax(this.up("belt"));
    for (const k of this.bombKinds) { if (!this.bombN.has(k)) this.bombN.set(k, mx); this.bombN.set(k, Math.min(mx, this.bombN.get(k)!)); if (!this.bombT.has(k)) this.bombT.set(k, 0); }
  }
  get bombCap() { return bombMax(this.up("belt")); }
  cycleBomb() { const i = this.bombKinds.indexOf(this.bombSel); this.bombSel = this.bombKinds[(i + 1) % this.bombKinds.length]; sfx("equip"); }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.axisX = 0; this.axisY = 0; this.fireHeld = false; this.nitroHeld = false; this.brakeHeld = false; this.lookBack = false; this.engineOff(); }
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
    // you: on a road near the district
    const d = this.city.districts[this.phase.district];
    this.placeHero(d.x + RW * 0.5, d.z - BLOCK * 0.5, 0);
    this.hero.hp = this.hero.max; this.hero.nitro = this.hero.nitroMax; this.hero.inv = 2; this.hero.carry = 0; this.hero.wreck = 0;
    if (mode !== "attract") this.lives = Math.max(1, this.lives);
    // the city's life: traffic and parked cars
    this.spotCar = new Int16Array(this.city.parked.length).fill(-1); this.carSpot.fill(-1);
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
    if (last) {
      const sb = 600 + Math.min(this.stage, 600) * 2; this.addCoins(sb); this.stageCoins += sb;
      this.ev({ k: "stageDone", n: this.stage, name: this.plan.name, coins: this.stageCoins, score: this.stage * 1000 + this.takedowns });
      sfx("stage_clear"); this.bossesN++;
      this.fireworks();
    } else { this.ev({ k: "phaseDone", no: this.phaseI + 1, coins: this.phaseCoins }); sfx("phase_clear"); }
    this.opts.onTotals?.(this.takedowns, last ? 1 : 0, Math.round(this.secs)); this.takedowns = 0; this.bossesN = 0; this.secs = 0;
    // clear the threats so the celebration is calm
    for (const c of this.cars) if (c.on && (c.role === "gang" || c.role === "lt") && c.wreck <= 0) { c.hp = 0; c.wreck = 0.01; }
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
    for (const c of this.cars) if (c.on && (c.role === "gang" || c.role === "lt" || c.role === "target" || c.role === "convoy") && c.wreck <= 0) freeCar(this, c);
    for (const a of this.air) if (a.on) this.freeAir(a);
    for (const r of this.rings) this.freeRing(r);
    for (const r of this.raids) this.freeRaid(r);
    this.city.restoreProps();
    this.beginPhase("phase");
  }
  restartPhase() { this.load(this.stage, this.phaseI, "intro"); }
  placeHero(x: number, z: number, yaw: number) {
    const h = this.hero; h.x = x; h.z = z; h.y = 0; h.vy = 0; h.yaw = yaw; h.vx = 0; h.vz = 0; h.speed = 0; h.steer = 0; h.airT = 0; h.onRamp = -1;
    this.camYaw = yaw; this.camPos.set(x - Math.sin(yaw) * 10, 5, z - Math.cos(yaw) * 10); this.camLook.set(x, 1, z);
    this.ap.ni = -1;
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
    const ck = this.cine?.kind, want = ck === "takedown" ? 0.3 : ck === "jump" ? 0.55 : ck === "phaseEnd" || ck === "stageEnd" ? 0.45 : ck === "wrecked" ? 0.5 : 1;
    this.slow += (want - this.slow) * Math.min(1, dtReal * 8);
    const dt = dtReal * this.slow;
    this.time += dt;
    if (this.mode === "play") this.secs += dtReal;
    const h = this.hero;
    // modes
    if (this.mode === "intro" && this.cine && this.cine.t >= this.cine.dur) { this.mode = "play"; this.cine = null; }
    if ((this.mode === "phaseEnd" || this.mode === "stageEnd") && this.cine && this.cine.t >= this.cine.dur) { this.cine = null; this.advance(); return; }
    if (this.mode === "wrecked") { h.wreck += dtReal; if (h.wreck > 2.4) this.respawn(); }
    if (this.cine && (this.cine.kind === "takedown" || this.cine.kind === "jump" || this.cine.kind === "boss") && this.cine.t >= this.cine.dur) this.cine = null;
    // powers and bombs recharge
    for (const k of POWERS) if (this.powers[k] > 0) this.powers[k] = Math.max(0, this.powers[k] - dt);
    const cdK = 1 - this.up("belt") * 0.05;
    for (const k of this.bombKinds) { const n = this.bombN.get(k)!; if (n < this.bombCap) { const t = (this.bombT.get(k) ?? 0) + dt; const cd = bombOf(k).cd * cdK; if (t >= cd) { this.bombN.set(k, n + 1); this.bombT.set(k, 0); } else this.bombT.set(k, t); } }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    // the world
    const live = this.mode === "play" || this.mode === "attract" || this.mode === "intro" || this.mode === "phaseEnd" || this.mode === "stageEnd" || this.mode === "wrecked";
    if (live) {
      if (this.mode !== "wrecked") heroDrive(this, dt, this.mode === "play" || this.mode === "attract");
      updateCars(this, dt);
      collideAll(this, dt);
      if (this.mode === "play" || this.mode === "attract") { heroWeapons(this, dt); updatePhase(this, dt); this.spawnStuff(dt); }
      updateAir(this, dt); updateRaids(this, dt); this.boss.update(dt);
      gangFire(this, dt); updateShots(this, dt); updateBombs(this, dt); updateWarns(this, dt);
      this.updatePicks(dt);
      if (this.mode === "play" && this.autopilot && this.bot && this.ap.bombT <= 0) { this.ap.bombT = 2.5; dropBomb(this); } else this.ap.bombT -= dt;
    }
    this.updateWeather(dtReal);
    this.city.update(dt, this.time);
    this.updateCamera(dtReal);
    this.drawWorld(dtReal);
    this.smoke.update(dt); this.fire.update(dt); this.sparks.update(dt); this.snowFx.update(dtReal);
    this.engineSound();
    // the HUD, ~8 times a second
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.12; this.emitHud(); }
    if (this.mode === "play" && !this.autopilot) { this.radioT -= dt; if (this.radioT <= 0) { this.radioT = 22 + Math.random() * 20; this.radio(); } }
  }
  private respawn() {
    const h = this.hero;
    if (this.lives <= 0) {
      // out of lives: the mission starts again with fresh lives
      this.lives = START_LIVES; this.opts.onLives(this.lives);
      this.load(this.stage, this.phaseI, "intro");
      return;
    }
    this.heroToRoad();
    h.hp = h.max; h.inv = 3; h.wreck = 0; this.mode = "play"; this.cine = null;
    sfx("respawn");
    // clear the gang right around you
    for (const c of this.cars) if (c.on && (c.role === "gang") && Math.hypot(c.x - h.x, c.z - h.z) < 40) { c.x += (c.x - h.x) * 1.5; c.z += (c.z - h.z) * 1.5; }
  }
  /** your car is wrecked: lose a life */
  heroWrecked() {
    if (this.mode !== "play") return;
    const h = this.hero;
    this.lives = Math.max(0, this.lives - 1); this.opts.onLives(Math.max(1, this.lives));
    this.mode = "wrecked"; h.wreck = 0; h.speed *= 0.3;
    explode(this, h.x, 1, h.z, 9, 0, false, true);
    this.cine = { kind: "wrecked", t: 0, dur: 2.4, x: h.x, z: h.z, y: 0, a: this.camYaw };
    sfx("wrecked");
    this.ev({ k: "wrecked", lives: this.lives, out: this.lives <= 0 });
  }

  // ---------------------------------------------------------------- spawning the city's life, the gang and pickups
  spawnTraffic(anywhere = false) {
    const h = this.hero, R = Math.random, kinds = this.cityDef.traffic;
    for (let tries = 0; tries < 8; tries++) {
      const i = Math.floor(R() * (N + 1)), j = Math.floor(R() * (N + 1)), x = roadX(i), z = roadX(j), d = Math.hypot(x - h.x, z - h.z);
      if (!anywhere && (d < 110 || d > 260)) continue;
      if (anywhere && d < 30) continue;
      const kind = kinds[Math.floor(R() * kinds.length)] as CarKind;
      const c = spawnCar(this, kind, "traffic", x, z, 0); if (!c) return;
      c.nav = "cruise"; c.top = 11 + R() * 6; c.speed = c.top * 0.6;
      const tc = ["#e8e8e8", "#2a2a30", "#c83a3a", "#3a6ac8", "#e8c83a", "#4a8a5a", "#a8a8b0", "#e87a3a", "#8a4ac8", "#f0f0f0"];
      c.body.set(kind === "taxi" ? "#ffd23a" : kind === "icecream" ? "#fff4f8" : kind === "bus" ? (this.cityDef.id === "old" ? "#d83a2a" : "#ffb02a") : tc[Math.floor(R() * tc.length)]); c.trim.set("#202428");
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
      if (!c.on || c.role !== "parked") continue;
      if (Math.hypot(c.x - h.x, c.z - h.z) > 200) { const s = this.carSpot[ci]; if (s >= 0 && this.spotCar[s] === ci) this.spotCar[s] = -1; this.carSpot[ci] = -1; freeCar(this, c); }
      else n++;
    }
    for (let k = n; k < max; k++) {
      let best = -1, bd = all ? 150 : 165;
      for (let i = 0; i < spots.length; i++) {
        const ci = this.spotCar[i];
        if (ci >= 0 && cars[ci].on && cars[ci].role === "parked" && this.carSpot[ci] === i) continue;
        const p = spots[i], d = Math.hypot(p.x - h.x, p.z - h.z);
        if (d < bd && (all || d > 95)) { bd = d; best = i; }
      }
      if (best < 0) return;
      const p = spots[best], c = spawnCar(this, p.kind as CarKind, "parked", p.x, p.z, p.ry);
      if (!c) return;
      const ci = cars.indexOf(c);
      c.speed = 0; c.top = 0; this.spotCar[best] = ci; this.carSpot[ci] = best;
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
      if (n < (this.low ? 12 : 22)) this.spawnTraffic();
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
  addPick(kind: PickKind, x: number, z: number, life = 0, power: PowerId | null = null, vx = 0, vz = 0, vy = 0) {
    const p = this.picks.find((q) => !q.on); if (!p) return null;
    const pool = this.pickP.get(kind)!; const slot = pool.take(); if (slot < 0) return null;
    p.on = true; p.kind = kind; p.power = power; p.x = x; p.z = z; p.y = vy ? 1 : 1.1; p.vx = vx; p.vz = vz; p.vy = vy; p.t = Math.random() * 6; p.slot = slot; p.life = life;
    const col = kind === "power" && power ? POWER_HEX[power] : kind === "crate" ? "#ff3a3a" : kind === "wrench" ? "#3affb0" : "#ffd23a";
    pool.paint(slot, "#ffffff", col);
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
      const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz);
      if (this.mode !== "play" && this.mode !== "attract") continue;
      if (p.kind === "coin" && d < mag && d > 0.1) { const k = Math.min(1, dt * (this.powers.magnet > 0 ? 9 : 6)); p.x += dx * k; p.z += dz * k; }
      if (d < 3.2 && Math.abs(h.y - p.y) < 3.5) this.collect(p);
    }
  }
  private collect(p: Pick) {
    const h = this.hero, luck = 1 + this.up("luck") * 0.1;
    switch (p.kind) {
      case "coin": this.addCoins(Math.round(1 * luck * (this.stage > 300 ? 2 : 1))); sfx("coin", { rate: 1 + Math.min(0.5, this.combo * 0.02) }); break;
      case "cash": { const v = Math.round((25 + Math.min(this.stage, 400) / 4) * luck); this.addCoins(v); sfx("cash"); this.popAt(p.x, 2, p.z, `+${v}`, "#ffd23a"); break; }
      case "heart": if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); } sfx("heart"); this.ev({ k: "pickup", what: "Extra life!", color: "#ff5a8a" }); break;
      case "wrench": h.hp = Math.min(h.max, h.hp + h.max * 0.4); sfx("repair"); this.ev({ k: "pickup", what: "Repaired!", color: "#3affb0" }); break;
      case "crate": for (const k of this.bombKinds) this.bombN.set(k, this.bombCap); sfx("crate"); this.ev({ k: "pickup", what: "Bombs restocked!", color: "#ff7a5a" }); break;
      case "power": if (p.power) { this.powers[p.power] = POWER_SECS[p.power]; if (p.power === "nitro") h.nitro = h.nitroMax; sfx(p.power === "shield" ? "shield" : "power"); this.ev({ k: "pickup", what: POWER_TEXT[p.power], color: POWER_HEX[p.power] }); } break;
      case "evidence": this.count++; sfx("evidence"); this.popAt(p.x, 2, p.z, "Evidence!", "#ffd23a"); break;
    }
    this.freePick(p);
  }
  addCoins(n: number) { this.coins += n; this.phaseCoins += n; this.opts.onCoins(this.coins); }
  freeAir(a: Air) { if (!a.on) return; a.on = false; (a.kind === "chopper" ? this.chopperP : this.droneP).put(a.slot); if (a.rot >= 0) this.rotorP.put(a.rot); a.slot = -1; a.rot = -1; }
  freeRing(r: Ring) { if (!r.on) return; r.on = false; this.ringP.put(r.slot); r.slot = -1; for (const s of r.people) this.personP.put(s); r.people.length = 0; if (r.bomb >= 0) this.bombP.put(r.bomb); r.bomb = -1; }
  freeRaid(r: Raid) { if (!r.on) return; r.on = false; this.raidP.get(r.kind)!.put(r.slot); r.slot = -1; }
  popAt(x: number, y: number, z: number, text: string, color = "#ffffff", big = false) { const p = this.pops.find((q) => !q.on) ?? this.pops[0]; p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; }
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
  snd(k: SirenSfx, x: number, z: number, gain = 1, rate?: number) {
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
        case "takedown": case "jump": {
          const a = c.a + 1.2 + k * 1.1, r = c.kind === "jump" ? 11 : 13;
          const tx = c.kind === "jump" ? h.x : c.x, tz = c.kind === "jump" ? h.z : c.z;
          this.camPos.set(tx + Math.sin(a) * r, (c.kind === "jump" ? h.y : 0) + 3.2, tz + Math.cos(a) * r);
          this.camLook.set(tx, (c.kind === "jump" ? h.y : 0) + 1.2, tz); this.fov = 55; break;
        }
        case "boss": {
          const b = this.boss; const a = c.a + k * 0.6;
          this.camPos.set(b.x + Math.sin(a) * 26, 2.5 + k * 3, b.z + Math.cos(a) * 26);
          this.camLook.set(b.x, b.y + 4 + k * 2, b.z); this.fov = 50; break;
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
    } else {
      const ty = sp > 5 ? Math.atan2(h.vx, h.vz) : h.yaw;
      let fy = h.yaw + angDiff(h.yaw, ty) * 0.4;
      if (h.speed < -2) fy = h.yaw;
      if (this.lookBack) fy += Math.PI;
      if (c?.kind === "attract") fy += Math.sin(this.time * 0.11) * 0.9 + 0.5;
      this.camYaw += angDiff(this.camYaw, fy) * (1 - Math.exp(-dt * (this.lookBack ? 14 : 4.5)));
      const back = (portrait ? 12.5 : 9.8) + sp * 0.07, upY = (portrait ? 6.6 : 4.3) + sp * 0.025;
      // pull in when a building would block the view
      const bx = h.x - Math.sin(this.camYaw) * back, bz = h.z - Math.cos(this.camYaw) * back;
      const blocked = this.city.blocked(h.x, h.z, bx, bz, h.y + upY);
      this.camDist += ((blocked ? 0.55 : 1) - this.camDist) * Math.min(1, dt * 4);
      tV.set(h.x - Math.sin(this.camYaw) * back * this.camDist, h.y + upY * (blocked ? 1.25 : 1), h.z - Math.cos(this.camYaw) * back * this.camDist);
      this.camPos.lerp(tV, 1 - Math.exp(-dt * 9));
      const ahead = portrait ? 8 : 5.5;
      tV2.set(h.x + Math.sin(this.camYaw) * ahead, h.y + 1.4, h.z + Math.cos(this.camYaw) * ahead);
      this.camLook.lerp(tV2, 1 - Math.exp(-dt * 12));
      this.fov = (portrait ? 70 : 60) + Math.min(14, sp * 0.24) + (this.nitroOn ? 7 : 0);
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
    this.heroCar.pose(dt, h.x, h.y, h.z, h.yaw, h.steer, h.speed, h.accel, h.lat, h.gunYaw, night, this.S.uTime.value, h.flash, this.mode === "attract" || this.mode === "play" || this.mode === "intro" ? 1 : 0, this.mode === "wrecked" ? 1 : 0);
    h.flash = Math.max(0, h.flash - dt * 5);
    this.heroCar.group.visible = !(this.mode === "wrecked" && h.wreck > 0.25);
    // shield bubble flicker is drawn as sparks; nitro flames out of the back
    if (this.nitroOn && this.mode !== "wrecked") { const bx = h.x - Math.sin(h.yaw) * 2.6, bz = h.z - Math.cos(h.yaw) * 2.6; for (let k = 0; k < 2; k++) this.fire.spawn(bx + (k ? 0.5 : -0.5) * Math.cos(h.yaw), h.y + 0.5, bz - (k ? 0.5 : -0.5) * Math.sin(h.yaw), -Math.sin(h.yaw) * 8, 0.5, -Math.cos(h.yaw) * 8, 0.18, 0.9, 0.3, 0x5ac8ff, 0.9); }
    if (this.powers.shield > 0) { const a = t * 5; this.sparks.spawn(h.x + Math.cos(a) * 3.2, h.y + 1.2 + Math.sin(a * 1.7), h.z + Math.sin(a) * 3.2, 0, 0.5, 0, 0.35, 1.2, 0.2, 0x5ad8ff, 0.8); }
    // pickups bob and spin
    for (const p of this.picks) {
      if (!p.on) continue;
      const pool = this.pickP.get(p.kind)!, s = p.kind === "coin" ? 1 : 1.25, blink = p.life > 0 && p.life < 3 && Math.sin(t * 20) > 0;
      pool.place(p.slot, p.x, p.y + (p.vy === 0 ? Math.sin(p.t * 3) * 0.25 : 0), p.z, p.t * 2.4, 0, 0, blink ? 0.001 : s);
    }
    // rings, their people and bombs
    for (const r of this.rings) {
      if (!r.on) continue;
      const pulse = 1 + Math.sin(t * 4) * 0.04;
      this.ringP.place(r.slot, r.x, 0.25, r.z, 0, 0, 0, r.r * pulse, 1, r.r * pulse);
      for (let k = 0; k < r.people.length; k++) { const a = (k / r.people.length) * 6.28 + 0.4; this.personP.place(r.people[k], r.x + Math.cos(a) * 2.2, 0.25 + Math.abs(Math.sin(t * 6 + k)) * 0.4, r.z + Math.sin(a) * 2.2, a + Math.PI / 2 + Math.sin(t * 3 + k) * 0.3); }
      if (r.bomb >= 0) this.bombP.place(r.bomb, r.x, 0.25, r.z, t * 0.2);
    }
    // the goal: a beacon and a floating chevron; the guide arrow over your car points the way
    const g = goalPoint(this);
    const showGoal = !!g && (this.mode === "play" || this.mode === "intro") && !this.autopilotHidden;
    this.beacon.visible = showGoal; this.chevron.visible = showGoal; this.guide.visible = showGoal && !this.cine;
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
    for (const p of this.pickP.values()) p.commit();
    for (const p of this.raidP.values()) p.commit();
    this.chopperP.commit(); this.droneP.commit(); this.rotorP.commit(); this.ringP.commit(); this.personP.commit(); this.bombP.commit(); this.barrierP.commit();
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
      if (!car.on || car.wreck > 0 || (car.role !== "target" && car.role !== "lt" && car.role !== "convoy" && !(car.role === "gang" && car.hp < car.max))) continue;
      const d = Math.hypot(car.x - this.hero.x, car.z - this.hero.z); if (d > 120) continue;
      const p = proj(car.x, car.y + 3.6, car.z); if (!p || !p.ok) continue;
      const bw = car.role === "gang" ? 34 : 60;
      c.fillStyle = "rgba(10,12,24,.75)"; c.fillRect(p.x - bw / 2 - 1, p.y - 1, bw + 2, 7);
      c.fillStyle = car.role === "gang" ? "#ff5a5a" : car.role === "convoy" ? "#ffb02a" : "#ff3ab0"; c.fillRect(p.x - bw / 2, p.y, (bw * car.hp) / car.max, 5);
      if (car.name && !cine) { c.font = "800 12px system-ui, sans-serif"; c.textAlign = "center"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(car.name, p.x, p.y - 5); c.fillStyle = "#fff"; c.fillText(car.name, p.x, p.y - 5); }
    }
    if (!cine) for (const r of this.raids) {
      if (!r.on || r.hp >= r.max) continue;
      const p = proj(r.x, r.y + 5, r.z); if (!p || !p.ok) continue;
      c.fillStyle = "rgba(10,12,24,.75)"; c.fillRect(p.x - 21, p.y - 1, 42, 7); c.fillStyle = "#ffb02a"; c.fillRect(p.x - 20, p.y, (40 * r.hp) / r.max, 5);
    }
    // pop-ups
    for (const p of this.pops) {
      if (!p.on) continue;
      p.t += 1 / 60; if (p.t > 1.3) { p.on = false; continue; }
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
    const portrait = hh > w, short = !portrait && hh < 500, R = portrait ? 50 : short ? 44 : 62, cx = w - R - (portrait ? 12 : 14), cy = (portrait ? 182 : short ? 52 : 92) + R, range = 170, k = R / range, h = this.hero;
    c.save();
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fillStyle = "rgba(8,12,28,.72)"; c.fill(); c.lineWidth = 2; c.strokeStyle = "rgba(122,200,255,.55)"; c.stroke();
    c.clip();
    const ca = Math.cos(this.camYaw), sa = Math.sin(this.camYaw);
    const map = (x: number, z: number): [number, number] => { const dx = x - h.x, dz = z - h.z; return [cx + (-dx * ca + dz * sa) * k, cy - (dx * sa + dz * ca) * k]; };
    // roads
    c.strokeStyle = "rgba(160,180,210,.35)"; c.lineWidth = 16 * k * 1.1;
    for (let i = 0; i <= N; i++) { const p = roadX(i); if (Math.abs(p - h.x) < range * 1.5) { const [ax, ay] = map(p, -HALF), [bx, by] = map(p, HALF); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); } if (Math.abs(p - h.z) < range * 1.5) { const [ax, ay] = map(-HALF, p), [bx, by] = map(HALF, p); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); } }
    const dot = (x: number, z: number, r: number, col: string) => { const [px, py] = map(x, z); c.fillStyle = col; c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill(); };
    for (const p of this.picks) if (p.on && p.kind !== "coin") dot(p.x, p.z, 2, p.kind === "heart" ? "#ff5a8a" : p.kind === "evidence" ? "#ffd23a" : "#7af0ff");
    for (const r of this.rings) if (r.on) dot(r.x, r.z, 5, r.color);
    for (const r of this.raids) if (r.on) dot(r.x, r.z, 3.5, "#ffb02a");
    for (const car of this.cars) if (car.on && car.wreck <= 0 && car.role !== "traffic" && car.role !== "parked") dot(car.x, car.z, car.role === "gang" ? 2.6 : 4.5, car.role === "gang" ? "#ff4a4a" : car.role === "convoy" ? "#ffb02a" : "#ff3ab0");
    for (const a of this.air) if (a.on && a.dead <= 0) dot(a.x, a.z, 3, "#ffe04a");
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
      prog: clamp(this.prog, 0, 1), progText: progText(this), hp: clamp(h.hp / h.max, 0, 1), lives: this.lives, coins: this.coins, nitro: clamp(h.nitro / h.nitroMax, 0, 1),
      bomb: this.bombSel, bombN: this.bombN.get(this.bombSel) ?? 0, bombMax: this.bombCap, bombCharge: (this.bombT.get(this.bombSel) ?? 0) / cd, bombKinds: this.bombKinds, gun: this.powers.super > 0 ? "Thunder Barrage" : this.gun.name,
      powers, boss: b.on ? { name: b.name, hp: clamp(b.hp / b.max, 0, 1) } : null, target: hudTarget(this),
      timer: this.timer, carry: h.carry, speed: Math.round(Math.abs(h.speed) * 3.6), mode: this.mode, remix: this.plan.remix, cine: !!this.cine && this.cine.kind !== "attract", combo: this.combo, nitroOn: this.nitroOn,
    });
  }
  private radio() {
    const k = this.phase.kind, n = this.phase.target || this.plan.gangName;
    const lines: Record<PhaseKind, string[]> = {
      sweep: [`${this.plan.gangName} cars all over ${this.phase.districtName}. Clear them out!`, "Keep the pressure on, Unit 7!"],
      pursuit: [`Suspect ${n} heading through ${this.phase.districtName}!`, "Stay on the getaway car, don't lose it!"],
      convoy: ["The convoy is armored. Use your bombs!", "Hit the trucks before they reach the highway!"],
      rescue: ["Hostages waiting at the green rings. Get them out!", "Drive them to the safe zone, fast!"],
      response: ["Every second counts. Hit the rings!", "Code three, lights and sirens!"],
      defend: ["They're hitting the vault! Hold them off!", "Backup is on the way, hold the line!"],
      raid: ["Gang hideouts spotted. Light them up!", "Watch the turrets on those hideouts!"],
      evidence: ["Grab the evidence before the gang does!", "Gang cars are carrying cases, wreck them!"],
      defuse: ["Bombs ticking in the district! Park on them to defuse!", "Bomb squad needs you on site, now!"],
      air: ["Choppers inbound! Flak works best!", "Drones overhead, keep shooting!"],
      boss: [`${this.boss.name || n} is armored to the teeth. Bombs and nitro rams!`, "Watch the red rings on the road!"],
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
        osc.type = "sawtooth"; osc2.type = "square"; f.type = "lowpass"; f.frequency.value = 500; f.Q.value = 3; g.gain.value = 0;
        osc.connect(f); osc2.connect(f); f.connect(g); g.connect(out); osc.start(); osc2.start();
        this.engine = { osc, osc2, g, f };
      } catch { return; }
    }
    const h = this.hero, sp = Math.abs(h.speed), top = this.ride.top, gear = Math.min(4, Math.floor((sp / top) * 5)), rpm = ((sp / top) * 5 - gear) * 0.6 + 0.4 + gear * 0.05;
    const f0 = 38 + rpm * 70 + (this.nitroOn ? 22 : 0), t = c.currentTime;
    this.engine.osc.frequency.setTargetAtTime(f0, t, 0.05); this.engine.osc2.frequency.setTargetAtTime(f0 * 0.5, t, 0.05);
    this.engine.f.frequency.setTargetAtTime(380 + rpm * 900, t, 0.08);
    this.engine.g.gain.setTargetAtTime(this.mode === "play" ? 0.028 + Math.min(1, sp / top) * 0.03 : 0.015, t, 0.1);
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
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Shift", "Tab"].includes(k) || k === "f" || k === "m" && false) e.preventDefault();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down && !e.repeat) {
      if (k === "q" || k === "e") dropBomb(this);
      else if (k === "x" || k === "Tab") this.cycleBomb();
      else if (k === "r") { if (this.hero.resetT <= 0 && this.mode === "play") { this.hero.resetT = 3; this.heroToRoad(); sfx("whoosh"); } }
    }
    this.lookBack = this.keys.has("c");
    this.fireHeld = this.keys.has("j") || this.keys.has("f") || this.mouseFire;
  };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (e.type === "pointerdown") { if (e.button === 2) dropBomb(this); else if (e.button === 0) this.mouseFire = true; }
    else this.mouseFire = false;
    this.fireHeld = this.keys.has("j") || this.keys.has("f") || this.mouseFire;
  };
  setAxis(x: number, y: number) { this.axisX = x; this.axisY = y; }

  dispose() {
    this.stop(); this.gov.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("pointerup", this.onPointer);
    this.city.dispose(); this.heroCar.dispose(); this.boss.dispose();
    for (const p of [...this.carPools.values(), ...this.pickP.values(), ...this.raidP.values(), this.chopperP, this.droneP, this.rotorP, this.ringP, this.personP, this.bombP, this.barrierP]) p.dispose();
    for (const m of [this.shotMesh, this.beamMesh, this.warnMesh, this.shockMesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    for (const m of [this.chevron, this.guide, this.beacon, this.sky]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.smoke.dispose(); this.fire.dispose(); this.sparks.dispose(); this.snowFx.dispose();
    if (this.weather) { this.weather.geometry.dispose(); (this.weather.material as THREE.Material).dispose(); }
    this.envRT?.dispose(); this.pmrem.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    const w = window as unknown as { __siren?: Game }; if (w.__siren === this) delete w.__siren;
  }
}
export const POWER_HEX: Record<PowerId, string> = { shield: "#5ad8ff", magnet: "#c07aff", rage: "#ff4a5a", rapid: "#ffd23a", nitro: "#3affb0", super: "#ff8a2a" };
const POWER_TEXT: Record<PowerId, string> = { shield: "Shield up!", magnet: "Coin magnet!", rage: "Double damage!", rapid: "Rapid fire!", nitro: "Endless nitro!", super: "Thunder Barrage!" };
export { KIND_TITLE };
