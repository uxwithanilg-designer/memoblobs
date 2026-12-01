// Getaway Gunner — the 3D chase. You're the gunner in the back of the Getaway Crew's ride while Rosa drives flat out
// down a long road through the world's country; the gang comes after you on bikes, quads, buggies, muscle cars,
// pickups, armoured jeeps, monster trucks, bomb karts, eighteen-wheel rigs and in the air. Aim (mouse, or drag on a
// phone: the gun fires by itself on a target), blow them off the road, and get each section's job done to reach the
// next checkpoint: wreck the gang, keep the convoy alive, take down the lieutenants, clear the sky, grab the loot off
// their trucks, free the hostages from the cage trucks, hold the road — and every fifth run, beat the boss's weak
// points and then the boss. Grenades, the crew's abilities (nitro, a wingman drone, oil slicks, airstrikes, dead-eye
// slow motion, an EMP), power weapons from crates (rockets, a minigun, a railgun, a flak cannon) and repair kits.
// The camera swoops in for every run's start, cuts to a slow-motion kill cam for big blasts, frames the boss's arrival
// and the checkpoint arch you blast through; the next section and the next run start by themselves.
// Everything is drawn instanced; nothing is allocated per frame.
import * as THREE from "three";
import { antialiasFor, autoQuality, FrameGovernor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { bendPoint, bendU } from "./bend";
import { CarBatch, WheelBatch, carMaterials, model, newCarPose, paintFor, isBike, type ModelKind, type RideId, type VDef, type VehicleKind, type CarPose } from "./cars";
import { PeopleBatch, newPersonPose, poseAim, poseCheer, poseFlail, poseReload, poseRide, poseSit, poseThrow, poseWave, showGun, gearVis, type CrewId, type PersonKind, type PersonPose } from "./people";
import { Fx } from "./fx";
import { World3D, SHOULDER, LANES } from "./world";
import { makeEnemy, poseOf, toWorld, isBig, RIDER_HALF, type Enemy, type Rider } from "./actors";
import { stagePlan, sectionGoal, SECTION_LABEL, type StagePlan, type SectionKind } from "./stages";
import { GUNS, ABILITIES, BOMBS, BOMB_IDS, bombPool, crewOf, powerPool, startBelt, statsFor, type ArmoryId, type Belt, type BombId, type Gun, type GunId, type Levels, type PowerId, type Stats } from "./gear";
import { worldOf, type World, type WorldId } from "./worlds";
import { sfx, sfxAt, ear, Ambience, type GgSfx } from "./sound";
import { clamp, damp, lerp } from "./util";
import { Vox } from "./vox";

export type Mode = "attract" | "intro" | "play" | "checkpoint" | "wrecked" | "clear";
export interface Hud {
  mode: Mode; stage: number; title: string; sec: number; secs: number; secName: string; goal: string; kind: SectionKind; prog: number; count: string;
  hp: number; maxHp: number; convoy: number | null; boss: { name: string; hp: number; weak: number; weakMax: number } | null; elite: { name: string; hp: number } | null;
  coins: number; gun: string; mag: number; magMax: number; reload: number; power: { name: string; ammo: number } | null; spin: number;
  grenades: number; ability: { name: string; icon: string; ready: number; active: boolean }; combo: number; world: string; accent: string; nitro: boolean;
  slot: number; slots: { name: string; mag: number; magMax: number; power: boolean }[]; bomb: { id: BombId; name: string; icon: string; count: number; ready: number };
}
export type GameEvent =
  | { k: "intro"; n: number; title: string; target: string; concept: string; world: string; resume: boolean; next: boolean; secs: number }
  | { k: "go" } | { k: "section"; i: number; of: number; name: string; goal: string; kind: SectionKind }
  | { k: "checkpoint"; i: number; of: number; name: string } | { k: "clear"; n: number; title: string; kills: number; coins: number; freed: number; boss: boolean }
  | { k: "wrecked"; reason: string } | { k: "kill"; what: string; combo: number; coins: number }
  | { k: "boss"; name: string } | { k: "bossDown"; name: string } | { k: "elite"; name: string } | { k: "eliteDown"; name: string }
  | { k: "freed"; n: number; of: number } | { k: "loot"; n: number; of: number } | { k: "power"; name: string } | { k: "repair" }
  | { k: "ability"; name: string } | { k: "warn"; text: string } | { k: "combo"; n: number } | { k: "convoyLow" } | { k: "hint"; text: string }
  | { k: "bombs"; text: string } | { k: "drop" } | { k: "newBomb"; name: string; icon: string } | { k: "heart"; hp: number };
export interface GameOpts { onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; crew: CrewId; ride: RideId; levels: Levels; autoFire: boolean; sens: number; killCam: boolean; coins: number; slots: [ArmoryId, ArmoryId] }

type ProjKind = "grenade" | "shell" | "rocket" | "eRocket" | "eShell" | "bomb" | "strike" | "bomblet";
interface Proj { kind: ProjKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; dmg: number; splash: number; player: boolean; hp: number; alive: boolean; trail: number;
  /** a thrown bomb's type; a sticky bomb's vehicle and where on it; bomblets to scatter on impact */
  bomb?: BombId; stick?: Enemy | null; sx?: number; sy?: number; sz?: number; cluster?: number; fuse?: boolean }
type PickKind = "coins" | "repair" | "power" | "crate" | "hostage" | "grenade" | "bomb" | "heart";
interface Pick { kind: PickKind; x: number; y: number; z: number; sx: number; sy: number; sz: number; t: number; dur: number; power: PowerId | null; pose: PersonPose | null; key: string; amount: number; alive: boolean; bomb?: BombId }
/** a supply drop floating down on its parachute: shoot it to grab what's inside */
interface Drop { kind: "gun" | "bomb" | "med" | "coins"; x: number; y: number; z: number; t: number; hp: number; alive: boolean; sway: number }
/** napalm burning on the road (world position), and mines waiting on it */
interface Fire { x: number; W: number; w: number; len: number; t: number; dps: number }
interface Mine { x: number; W: number; t: number; dmg: number; alive: boolean }
interface Num { x: number; y: number; z: number; text: string; color: string; t: number; big: boolean }
interface Cine { kind: "kill" | "boss" | "intro" | "checkpoint" | "clear" | "wrecked"; e: Enemy | null; t: number; dur: number; ox: number; oy: number; oz: number; side: number }

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _ray = new THREE.Ray();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const GUNNER_Z = -1.6, GUNNER_X = -0.42;

/** a supply drop: a strapped crate under a striped parachute */
function dropGeo() {
  const v = new Vox();
  v.box(-0.6, 0, -0.6, 0.6, 1.1, 0.6, "#5E6A3A", { top: "#76844A" });
  v.box(-0.62, 0.15, -0.62, 0.62, 0.3, 0.62, "#2A2A30"); v.box(-0.62, 0.8, -0.62, 0.62, 0.95, 0.62, "#2A2A30");
  v.box(-0.3, 0.42, 0.6, 0.3, 0.68, 0.64, "#FFD23F"); v.box(-0.3, 0.42, -0.64, 0.3, 0.68, -0.6, "#FFD23F");
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let k = 0; k < 6; k++) { const t = k / 6; v.box(x * (0.5 + t * 1.1) - 0.03, 1.1 + t * 2.4, z * (0.5 + t * 1.1) - 0.03, x * (0.5 + t * 1.1) + 0.03, 1.5 + t * 2.4, z * (0.5 + t * 1.1) + 0.03, "#E8E0D0"); }
  const cols = ["#E8402E", "#F4F0E8"];
  for (let i = 0; i < 8; i++) { const x0 = -2 + i * 0.5; v.box(x0, 3.5, -2, x0 + 0.5, 3.75, 2, cols[i % 2]); }
  for (let i = 0; i < 6; i++) { const x0 = -1.5 + i * 0.5; v.box(x0, 3.75, -1.5, x0 + 0.5, 4.05, 1.5, cols[(i + 1) % 2]); }
  v.box(-0.75, 4.05, -0.75, 0.75, 4.25, 0.75, "#E8402E");
  return v.geometry();
}
/** a road mine: a flat dark disc with a red cap */
function mineGeo() {
  const v = new Vox();
  v.box(-0.4, 0, -0.4, 0.4, 0.14, 0.4, "#3A3A40", { top: "#4A4A52" }); v.box(-0.5, 0, -0.2, 0.5, 0.1, 0.2, "#2E2E34"); v.box(-0.2, 0, -0.5, 0.2, 0.1, 0.5, "#2E2E34");
  v.box(-0.1, 0.14, -0.1, 0.1, 0.24, 0.1, "#FF2A2A");
  return v.geometry();
}
/** a pickup's look: little voxel crates */
function pickGeo(kind: PickKind) {
  const v = new Vox();
  if (kind === "coins") { v.box(-0.3, 0, -0.3, 0.3, 0.45, 0.3, "#C8A048"); v.box(-0.2, 0.45, -0.2, 0.2, 0.55, 0.2, "#A8803A"); v.box(-0.32, 0.18, -0.32, 0.32, 0.26, 0.32, "#FFD23F"); }
  else if (kind === "repair") { v.box(-0.35, 0, -0.25, 0.35, 0.45, 0.25, "#3EC85A"); v.box(-0.08, 0.1, 0.25, 0.08, 0.36, 0.27, "#FFFFFF"); v.box(-0.18, 0.18, 0.25, 0.18, 0.28, 0.27, "#FFFFFF"); v.box(-0.12, 0.45, -0.04, 0.12, 0.55, 0.04, "#2A2A30"); }
  else if (kind === "power") { v.box(-0.4, 0, -0.3, 0.4, 0.5, 0.3, "#9B5DE5"); v.box(-0.41, 0.2, -0.31, 0.41, 0.3, 0.31, "#FFE45C"); v.box(-0.1, 0.5, -0.1, 0.1, 0.58, 0.1, "#FFE45C"); }
  else if (kind === "heart") {
    const rows = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."], s = 0.13;
    rows.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === "X") v.box((i - 3.5) * s, (5 - j) * s, -0.12, (i - 2.5) * s, (6 - j) * s, 0.12, i === 1 && j === 1 ? "#FFE0E8" : "#FF3A5A", { ao: 0.05 }); });
  }
  else if (kind === "grenade") { v.box(-0.25, 0, -0.25, 0.25, 0.4, 0.25, "#4E8E48"); v.box(-0.08, 0.4, -0.08, 0.08, 0.5, 0.08, "#3A3A44"); }
  else if (kind === "bomb") { v.box(-0.42, 0, -0.32, 0.42, 0.5, 0.32, "#C8402E", { top: "#E8604E" }); v.box(-0.43, 0.18, -0.33, 0.43, 0.28, 0.33, "#2A2A30"); for (let i = 0; i < 3; i++) v.box(-0.3 + i * 0.24, 0.5, -0.1, -0.16 + i * 0.24, 0.62, 0.1, "#3A3A40"); v.box(-0.06, 0.62, -0.03, 0.06, 0.72, 0.03, "#FFD23F"); }
  else { v.box(-0.45, 0, -0.35, 0.45, 0.6, 0.35, "#A8803A", { top: "#C8A050" }); v.box(-0.46, 0.25, -0.36, 0.46, 0.35, 0.36, "#5A4A2A"); v.box(-0.12, 0.62, -0.1, 0.12, 0.66, 0.1, "#FFD23F"); }
  return v.geometry();
}

export class Game {
  // ------------------------------------------------------------ the view
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1500);
  readonly q: Quality; readonly phone = isPhone();
  private gov: FrameGovernor; private w = 1; private h = 1;
  readonly world: World3D; readonly fx: Fx;
  private overlay: HTMLCanvasElement; private octx: CanvasRenderingContext2D;
  private mats = carMaterials();
  private headL = new THREE.DirectionalLight("#ffffff", 0.55);
  private wheels: WheelBatch;
  private batches = new Map<string, CarBatch>();
  private people = new Map<string, PeopleBatch>();
  private pickMeshes = new Map<PickKind, THREE.InstancedMesh>();
  private dropMesh!: THREE.InstancedMesh; private mineMesh!: THREE.InstancedMesh;
  // ------------------------------------------------------------ the run
  mode: Mode = "attract"; modeT = 0;
  plan: StagePlan; stage = 1; sec = 0; secProg = 0; secDone = false;
  private bounds: { W: number; i: number }[] = [];
  odo = 0; V = 30; private vT = 30; private secOdo = 0;
  truck = { x: 2, xT: 2, hp: 240, maxHp: 240, yaw: 0, roll: 0, bump: 0, hurt: 0, nitro: 0, laneT: 6 };
  private rideDef!: VDef; private ridePose!: CarPose; private rideBatch: CarBatch | null = null; ride: RideId;
  crew: CrewId; stats: Stats; levels: Levels;
  // aim: where the crosshair is on the screen (−1..1), the camera turns with it
  aim = { nx: 0, ny: -0.05 }; private camYaw = 0; private camPitch = -0.08;
  private fireHeld = false; autoFire = true; sens = 1; killCam = true;
  private fireCd = 0; private reloadT = 0; private spin = 0; private kick = 0;
  /** the three guns carried (the crew member's own and two from the Armory), their magazines, which is in hand (3 = the power weapon) */
  loadout: GunId[] = ["rifle", "scatter", "cannon"]; mags = [30, 6, 6]; slot = 0;
  power: { id: PowerId; ammo: number } | null = null;
  belt: Belt = { frag: 1, sticky: 1, cluster: 1, fire: 0, emp: 0, mine: 0, frost: 0, shock: 0, barrage: 0, tnt: 0 }; bombSel: BombId = "frag";
  private throwT = 0; abilityCd = 0; private abilityT = 0; private abilityOn = false;
  private drops: Drop[] = []; private dropT = 20; private fires: Fire[] = []; private mines: Mine[] = []; private armory: [ArmoryId, ArmoryId] = ["scatter", "cannon"];
  enemies: Enemy[] = []; private convoy: Enemy | null = null; private boss: Enemy | null = null; private projs: Proj[] = []; private picks: Pick[] = []; private nums: Num[] = [];
  private spawnT = 2; private airT = 6; private specialT = 8; private eliteLeft = 0; private bossSpawned = false;
  kills = 0; coins = 0; private runCoins = 0; private runKills = 0; private freed = 0; private combo = 0; private comboT = 0; private lastCine = -99;
  private crewPose: PersonPose; private driverPose: PersonPose; private cheer: PersonPose[] = [];
  private drone: { on: boolean; x: number; y: number; z: number; cd: number; pose: CarPose; def: VDef; batch: CarBatch | null } ;
  private cine: Cine | null = null; private timeScale = 1; private slowT = 0;
  private shake = 0; private hurtFlash = 0; private hitMark = 0; private hitCrit = false;
  private hudT = 0; private t = 0; private raf = 0; private last = 0; private running = false;
  private amb = new Ambience();
  private onHud: (h: Hud) => void; private onEvent: (e: GameEvent) => void;
  private resumeSec = 0; private nextAuto = false;
  private gateW = 0;
  private aimHit: Enemy | null = null; private aimPoint = new THREE.Vector3();
  private wreckReason = "";
  /** a fixed camera for the key art: [x, y, z, look-at x, y, z] (null in play) */
  photoCam: number[] | null = null;

  constructor(host: HTMLElement, o: GameOpts) {
    this.q = (window as unknown as { __ggQ?: Quality }).__ggQ ?? autoQuality();
    this.onHud = o.onHud; this.onEvent = o.onEvent;
    this.crew = o.crew; this.ride = o.ride; this.levels = o.levels; this.autoFire = o.autoFire; this.sens = o.sens; this.killCam = o.killCam; this.coins = o.coins; this.armory = [...o.slots];
    this.stats = statsFor(this.crew, this.levels, this.ride);
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.q), powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(pixelRatioFor(this.q));
    const fullPr = this.renderer.getPixelRatio();
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(fullPr * k); this.resize(this.w, this.h); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    const shadows = shadowsFor(this.q);
    this.renderer.shadowMap.enabled = shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    this.overlay = document.createElement("canvas");
    Object.assign(this.overlay.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    host.appendChild(this.overlay);
    this.octx = this.overlay.getContext("2d")!;
    this.camera.rotation.order = "YXZ";
    this.world = new World3D(this.scene, this.q, shadows);
    this.scene.add(this.headL, this.headL.target);
    this.fx = new Fx(this.scene, this.phone);
    this.wheels = new WheelBatch(this.phone ? 140 : 220, this.mats.lit); this.scene.add(this.wheels.mesh);
    this.dropMesh = new THREE.InstancedMesh(dropGeo(), this.mats.lit, 4); this.mineMesh = new THREE.InstancedMesh(mineGeo(), this.mats.lit, 24);
    for (const m of [this.dropMesh, this.mineMesh]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); }
    for (const k of ["coins", "repair", "power", "crate", "grenade", "bomb", "heart"] as PickKind[]) { const m = new THREE.InstancedMesh(pickGeo(k), this.mats.lit, 16); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); this.pickMeshes.set(k, m); }
    this.crewPose = newPersonPose(this.crew); this.driverPose = newPersonPose("driver");
    const dDef = model("drone", paintFor("drone", "#3AE0F0", "#2A2A30", 0));
    this.drone = { on: false, x: 0, y: 4, z: -2, cd: 0, pose: newCarPose(dDef), def: dDef, batch: null };
    this.plan = stagePlan(1);
    this.setRide(this.ride);
    (window as unknown as { __gg?: Game }).__gg = this;
  }

  // ------------------------------------------------------------ setup
  private batch(def: VDef, key: string) {
    let b = this.batches.get(key);
    if (!b) { b = new CarBatch(def, isBig(def.kind) ? 6 : this.phone ? 14 : 22, this.mats.lit, this.mats.glow); b.addTo(this.scene); this.batches.set(key, b); }
    return b;
  }
  private person(kind: string, world: World | null, seed = 1) {
    let b = this.people.get(kind);
    if (!b) {
      const base = kind.split(":")[0].replace(/\d+$/, "") as PersonKind;
      b = new PeopleBatch(base, world?.gang ?? null, base === "thug" || base === "gunman" ? 40 : base === "hostage" ? 12 : 2, seed);
      b.addTo(this.scene); this.people.set(kind, b);
    }
    return b;
  }
  setRide(id: RideId) {
    this.ride = id;
    const r = { pickup: "#2E8AE8", rally: "#F0D23A", van: "#4A5A6A", monster: "#7A3AA8", halftrack: "#5A6A3A", hover: "#2A2A40" }[id];
    const a = { pickup: "#FFD23F", rally: "#E8402E", van: "#FF8A3D", monster: "#3AE8A0", halftrack: "#E8C83A", hover: "#5AF0FF" }[id];
    const paint = { ...paintFor("player", a, "#2A2A30", 0), body: r, a };
    this.rideDef = model("player", paint, { ride: id });
    this.ridePose = newCarPose(this.rideDef);
    if (this.rideBatch) { this.rideBatch.dispose(); this.rideBatch = null; }
    this.rideBatch = new CarBatch(this.rideDef, 1, this.mats.lit, this.mats.glow); this.rideBatch.addTo(this.scene);
    this.stats = statsFor(this.crew, this.levels, this.ride);
    this.truck.maxHp = this.stats.hp; this.truck.hp = Math.min(this.truck.hp, this.truck.maxHp);
  }
  setCrew(id: CrewId) {
    if (id === this.crew) return;
    this.crew = id; this.crewPose = newPersonPose(id);
    this.stats = statsFor(this.crew, this.levels, this.ride);
    this.arm();
  }
  setLevels(l: Levels) { this.levels = l; this.stats = statsFor(this.crew, this.levels, this.ride); this.truck.maxHp = this.stats.hp; }
  setCoins(n: number) { this.coins = n; }
  private gun(): Gun { return this.slot === 3 && this.power ? GUNS[this.power.id] : GUNS[this.loadout[Math.min(2, this.slot)]]; }
  private magMax(i = this.slot) { const g = GUNS[this.loadout[Math.min(2, i)]]; return Math.round(g.mag * this.stats.mag); }
  get mag() { return this.slot === 3 && this.power ? this.power.ammo : this.mags[Math.min(2, this.slot)]; }
  /** the guns in hand: the crew member's own and the two Armory guns */
  private arm() { this.loadout = [crewOf(this.crew).gun, this.armory[0], this.armory[1]]; this.mags = this.loadout.map((_, i) => this.magMax(i)); }
  setSlots(a: [ArmoryId, ArmoryId]) { this.armory = [...a]; this.arm(); if (this.slot !== 3) this.slot = 0; this.emitHud(true); }
  /** power weapons hit harder on later runs; the gunner's own and the Armory guns never run dry and hit hard too */
  private powerK() { return (1.3 + this.plan.difficulty * 1.1) * 6; }
  private gunK() { return (1.7 + this.plan.difficulty * 1.2) * 6; }
  private rideY() { return this.ride === "monster" ? 1.75 : this.ride === "hover" ? 0.75 : 0.45; }

  /** load a stage: `mode` "attract" (behind the home screen) or "intro" (play) */
  load(n: number, mode: "attract" | "intro", o: { section?: number; belt?: Belt | null; power?: { id: PowerId; ammo: number } | null; next?: boolean } = {}) {
    this.stage = n; this.plan = stagePlan(n);
    this.sec = Math.min(o.section ?? 0, this.plan.sections.length - 1); this.resumeSec = this.sec;
    this.clearRoad();
    for (const b of this.batches.values()) b.dispose(); this.batches.clear();
    for (const b of this.people.values()) b.dispose(); this.people.clear();
    const ids: WorldId[] = this.plan.blend ? [this.plan.world, this.plan.blend] : [this.plan.world];
    this.odo = 0; this.bounds = [{ W: -1e9, i: this.sec }];
    this.world.setWorlds(ids, (W) => { let i = this.bounds[0].i; for (const b of this.bounds) if (W >= b.W) i = b.i; const s = this.plan.sections[i]; return { set: s.set, world: s.world }; });
    this.world.reset(0);
    const s = this.plan.sections[this.sec], w = worldOf(s.world);
    this.world.setTime(w, s.time, this.plan.mods.includes("fog"), true);
    this.world.setWeather(this.plan.weather);
    this.amb.set(w.ambient);
    this.truck.hp = this.truck.maxHp = this.stats.hp; this.truck.x = this.truck.xT = 2; this.truck.nitro = 0;
    const kit = startBelt();
    for (const b of BOMB_IDS) { this.belt[b] = Math.max(kit[b], o.belt?.[b] ? 1 : 0); this.bombCds[b] = 0; }
    this.bombSel = "frag";
    this.power = o.power ?? null; this.arm(); this.slot = this.power ? 3 : 0;
    this.reloadT = 0; this.drops = []; this.fires = []; this.mines = []; this.dropT = 18; this.abilityCd = 0; this.abilityT = 0; this.abilityOn = false; this.drone.on = false;
    this.runKills = 0; this.runCoins = 0; this.freed = 0; this.combo = 0; this.cheer = [];
    this.secProg = 0; this.secDone = false; this.secOdo = 0; this.bossSpawned = false; this.eliteLeft = 0;
    this.cine = null; this.timeScale = 1;
    this.V = this.vT = 30;
    this.mode = mode; this.modeT = 0;
    if (mode === "intro") {
      this.cine = { kind: "intro", e: null, t: 0, dur: 4.6, ox: 0, oy: 0, oz: 0, side: Math.random() < 0.5 ? -1 : 1 };
      this.onEvent({ k: "intro", n, title: this.plan.title, target: this.plan.target, concept: this.plan.concept, world: worldOf(this.plan.world).name, resume: this.sec > 0, next: !!o.next, secs: this.plan.sections.length });
      sfx("stageStart");
    } else {
      // behind the home screen: a few of the gang chasing in the distance
      for (let i = 0; i < 3; i++) this.spawn(this.pickKind(0.2), { z: -40 - i * 18 });
    }
    this.emitHud(true);
  }
  skipIntro() { if (this.mode === "intro") this.go(); }
  private go() {
    this.mode = "play"; this.modeT = 0; this.cine = null; this.timeScale = 1;
    this.onEvent({ k: "go" });
    this.startSection(this.sec, true);
  }
  private startSection(i: number, first: boolean) {
    this.sec = i; this.secProg = 0; this.secDone = false; this.secOdo = this.odo;
    this.bounds.push({ W: this.odo + (first ? -1e9 : 0), i });
    if (first) this.bounds = [{ W: -1e9, i }];
    const s = this.plan.sections[i], w = worldOf(s.world);
    this.world.setTime(w, s.time, this.plan.mods.includes("fog"));
    if (this.plan.blend) this.amb.set(w.ambient);
    this.spawnT = 1.2; this.airT = 4 + Math.random() * 4; this.specialT = 3; this.bossSpawned = false;
    this.eliteLeft = s.kind === "hunt" ? s.count : 0;
    if (s.kind === "escort") { this.convoy = this.spawn("rig", { convoy: true, variant: "loot", z: -50, x: 6 }); }
    this.onEvent({ k: "section", i, of: this.plan.sections.length, name: s.name, goal: sectionGoal(s), kind: s.kind });
    sfx("sectionStart");
    this.emitHud(true);
  }

  // ------------------------------------------------------------ input
  setAimNdc(x: number, y: number) { this.aim.nx = clamp(x, -0.98, 0.98); this.aim.ny = clamp(y, -0.9, 0.9); }
  nudgeAim(dx: number, dy: number) { this.setAimNdc(this.aim.nx + dx * this.sens, this.aim.ny + dy * this.sens); }
  setFire(on: boolean) { this.fireHeld = on; }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setKillCam(on: boolean) { this.killCam = on; }
  setSens(v: number) { this.sens = v; }
  /** nothing to reload: the guns in hand have unlimited rounds (kept for the old R key) */
  reload() { /* unlimited ammo */ }
  /** take a gun in hand: 0 the crew member's own, 1 and 2 the Armory guns, 3 the power weapon */
  selectSlot(i: number) {
    if (i === this.slot || (i === 3 && !this.power) || i < 0 || i > 3) return;
    this.slot = i; this.reloadT = 0; this.spin = 0; this.fireCd = 0.12; sfx("swap");
    this.emitHud(true);
  }
  /** the next gun round */
  swap() { const n = this.power ? 4 : 3; this.selectSlot((this.slot + 1) % n); }
  /** the next kind of bomb on the belt */
  nextBomb() {
    for (let k = 1; k <= BOMB_IDS.length; k++) { const b = BOMB_IDS[(BOMB_IDS.indexOf(this.bombSel) + k) % BOMB_IDS.length]; if (this.belt[b] > 0) { this.bombSel = b; sfx("tap"); this.emitHud(true); return; } }
  }
  /** how many kinds of bomb are on the belt */
  get grenades() { let n = 0; for (const b of BOMB_IDS) if (this.belt[b] > 0) n++; return n; }
  private bombCds: Record<BombId, number> = { frag: 0, sticky: 0, cluster: 0, fire: 0, emp: 0, mine: 0, frost: 0, shock: 0, barrage: 0, tnt: 0 };
  private bombReady(id: BombId) { const cd = BOMBS[id].cd * this.stats.bombCd; return cd > 0 ? clamp(1 - this.bombCds[id] / cd, 0, 1) : 1; }
  /** throw (or drop) the bomb picked on the belt */
  throwGrenade() {
    if (this.mode !== "play" || this.throwT > 0) return;
    if (!(this.belt[this.bombSel] > 0)) this.bombSel = "frag";
    const id = this.bombSel, B = BOMBS[id];
    // unlimited: each kind only needs a moment to recharge
    if (this.bombCds[id] > 0) { sfx("dry", { gain: 0.5 }); return; }
    this.bombCds[id] = B.cd * this.stats.bombCd; this.throwT = 0.6;
    const dmg = B.dmg * this.stats.bombDmg * (1 + this.plan.difficulty * 0.6), splash = B.radius * this.stats.splash;
    if (id === "mine") {
      // three mines dropped on the road behind the truck
      sfx("throw", { rate: 0.8 });
      for (let k = 0; k < 3; k++) this.mines.push({ x: this.truck.x + (k - 1) * 2.4, W: this.odo - 4 - k * 2.5, t: 0, dmg, alive: true });
    } else {
      sfx("throw");
      const from = this.muzzle(_v1), to = this.aimTarget(_v2, 70);
      const dx = to.x - from.x, dz = to.z - from.z, dist = Math.hypot(dx, dz), T = clamp(dist / 26, 0.5, 1.6);
      this.projs.push({ kind: "grenade", bomb: id, x: from.x, y: from.y, z: from.z, vx: dx / T, vy: (to.y - from.y) / T + 0.5 * 22 * T, vz: dz / T, t: 0, life: T + (id === "sticky" ? 2.2 : 0.2), dmg, splash, player: true, hp: 0, alive: true, trail: 0, stick: null });
    }
    this.emitHud(true);
  }
  ability() {
    if (this.mode !== "play" || this.abilityCd > 0) return;
    const a = ABILITIES[crewOf(this.crew).ability];
    this.abilityCd = a.cd * this.stats.cd; this.abilityT = a.dur * (a.id === "nitro" && this.ride === "rally" ? 1.4 : 1); this.abilityOn = a.dur > 0;
    this.onEvent({ k: "ability", name: a.name });
    switch (a.id) {
      case "nitro": sfx("nitro"); this.truck.nitro = this.abilityT; this.shake = Math.max(this.shake, 0.3); break;
      case "drone": sfx("droneUp"); this.drone.on = true; this.drone.x = this.truck.x + 3; this.drone.y = 6; this.drone.z = 2; break;
      case "oil": sfx("oil"); for (let i = 0; i < 3; i++) this.fx.marks.add(this.truck.x + (i - 1) * 2.6, this.odo - 5 - i * 2, 3.6, 6, Math.random(), "#141418", 2, 40); break;
      case "airstrike": sfx("airstrike"); for (let i = 0; i < 9; i++) { const z = -14 - i * 8 - Math.random() * 4, x = (Math.random() - 0.5) * 14; this.projs.push({ kind: "strike", x, y: 60 + i * 6, z: z + 30, vx: 0, vy: -55, vz: -this.V - 12, t: 0, life: 4, dmg: 420 * this.stats.dmg, splash: 7, player: true, hp: 0, alive: true, trail: 0 }); } break;
      case "focus": sfx("focus"); break;
      case "emp": sfx("emp"); for (const e of this.enemies) if (!e.convoy) { e.stall = this.abilityT; if (e.air && e.state === "chase") this.downAir(e); } this.fx.rings.add(this.truck.x, 1.5, -2, 40, "#7CF5FF", 0.8); break;
    }
    this.emitHud(true);
  }

  // ------------------------------------------------------------ loop
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    // portrait phones see more of the road: a wider lens
    this.camera.fov = this.camera.aspect < 0.8 ? 80 : this.camera.aspect < 1.2 ? 72 : 64;
    this.camera.updateProjectionMatrix();
    const pr = Math.min(2, window.devicePixelRatio || 1);
    this.overlay.width = Math.round(this.w * pr); this.overlay.height = Math.round(this.h * pr);
    this.octx.setTransform(pr, 0, 0, pr, 0, 0);
  }

  frame(dtReal: number) {
    // slow motion for kill cams and dead-eye
    if (this.slowT > 0) { this.slowT -= dtReal; this.timeScale = damp(this.timeScale, 0.32, 0.05, dtReal); } else this.timeScale = damp(this.timeScale, this.abilityOn && crewOf(this.crew).ability === "focus" ? 0.45 : 1, 0.12, dtReal);
    const dt = dtReal * this.timeScale;
    this.t += dt; this.modeT += dtReal;
    this.update(dt, dtReal);
    this.draw(dt, dtReal);
  }

  private update(dt: number, dtReal: number) {
    const playing = this.mode === "play";
    // the truck: Rosa weaves between the lanes; nitro pushes the speed up
    this.truck.laneT -= dt;
    if (this.truck.laneT <= 0) { this.truck.laneT = 3 + Math.random() * 4; this.truck.xT = LANES[1 + Math.floor(Math.random() * 3)] * 0.8; }
    this.truck.x = damp(this.truck.x, this.truck.xT, 0.9, dt);
    this.truck.yaw = damp(this.truck.yaw, (this.truck.xT - this.truck.x) * 0.03, 0.2, dt);
    this.truck.roll = damp(this.truck.roll, -(this.truck.xT - this.truck.x) * 0.012, 0.25, dt);
    this.truck.bump = Math.sin(this.t * 11) * 0.015 + Math.sin(this.t * 4.3) * 0.02;
    if (this.truck.nitro > 0) this.truck.nitro -= dt;
    this.vT = this.mode === "checkpoint" ? 40 : this.mode === "clear" ? 22 : this.truck.nitro > 0 ? 50 : 30;
    this.V = damp(this.V, this.vT, 0.8, dt);
    this.odo += this.V * dt;
    this.truck.hurt = Math.max(0, this.truck.hurt - dt);
    // timers
    this.fireCd -= dt; this.throwT = Math.max(0, this.throwT - dt);
    for (const b of BOMB_IDS) if (this.bombCds[b] > 0) this.bombCds[b] -= dt; this.kick = damp(this.kick, 0, 0.06, dt);
    if (this.abilityCd > 0) this.abilityCd -= dt;
    if (this.abilityT > 0) { this.abilityT -= dt; if (this.abilityT <= 0) { this.abilityOn = false; this.drone.on = false; } }
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0 && this.slot < 3) { this.mags[this.slot] = this.magMax(); sfx("reloadDone"); } }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.shake = Math.max(0, this.shake - dtReal * 1.6); this.hurtFlash = Math.max(0, this.hurtFlash - dtReal * 2); this.hitMark = Math.max(0, this.hitMark - dtReal * 4);
    // modes
    if (this.mode === "intro" && (!this.cine || this.cine.t >= this.cine.dur)) this.go();
    if (this.mode === "checkpoint" && this.odo > this.gateW + 8) this.afterCheckpoint();
    if (this.mode === "clear" && this.modeT > 5.2 && !this.nextAuto) { this.nextAuto = true; this.load(this.stage + 1, "intro", { next: true }); this.nextAuto = false; return; }
    if (this.mode === "wrecked" && this.modeT > 3.2) this.restartSection();
    // aiming and firing
    if (playing) this.updateGun(dt);
    // the gang
    if (playing) this.spawner(dt);
    this.updateEnemies(dt);
    this.updateProjs(dt);
    this.updatePicks(dt);
    if (playing) this.supply(dt);
    this.updateDrops(dt); this.updateFires(dt); this.updateMines(dt);
    if (this.drone.on) this.updateDrone(dt);
    // the section's job
    if (playing) this.objectives(dt);
    if (playing && this.truck.hp <= 0) this.wreck("The truck is wrecked!");
    this.amb.update(dtReal);
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.12; this.emitHud(false); }
  }

  // ------------------------------------------------------------ the gun
  private muzzle(out: THREE.Vector3) {
    const y = this.rideY() + 0.55 + 1.3;
    out.set(this.truck.x + GUNNER_X + 0.15, y, GUNNER_Z - 0.4);
    _v4.set(this.aimPoint.x - out.x, this.aimPoint.y - out.y, this.aimPoint.z - out.z).normalize().multiplyScalar(0.75);
    return out.add(_v4);
  }
  /** a point along the aim (or where it hits) */
  private aimTarget(out: THREE.Vector3, far: number) {
    this.camRay(this.aim.nx, this.aim.ny, _ray);
    const hit = this.raycast(_ray, 200);
    if (hit) return out.copy(hit.p);
    // where the aim meets the road, or far along it
    if (_ray.direction.y < -0.01) { const t = -_ray.origin.y / _ray.direction.y; if (t < far) return _ray.at(t, out); }
    return _ray.at(far, out);
  }
  private camRay(nx: number, ny: number, out: THREE.Ray) {
    out.origin.copy(this.camera.position);
    out.direction.set(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return out;
  }
  private updateGun(dt: number) {
    const g = this.gun();
    // what's under the crosshair (for auto-fire and the crosshair colour)
    this.camRay(this.aim.nx, this.aim.ny, _ray);
    const hit = this.raycast(_ray, g.speed > 0 ? 140 : 180);
    this.aimHit = hit?.e ?? null;
    if (hit) this.aimPoint.copy(hit.p); else _ray.at(60, this.aimPoint);
    const wantFire = this.fireHeld || (this.autoFire && !!hit && (hit.e !== null || hit.proj !== null || !!hit.drop));
    // spin-up guns
    if (g.spinUp > 0) { this.spin = clamp(this.spin + (wantFire ? dt / g.spinUp : -dt / (g.spinUp * 1.5)), 0, 1); if (wantFire && this.spin < 1 && Math.random() < dt * 4) sfx("spin", { rate: 0.8 + this.spin * 0.5 }); }
    if (!wantFire || this.reloadT > 0 || this.throwT > 0.3) return;
    if (g.spinUp > 0 && this.spin < 1) return;
    if (this.fireCd > 0) return;
    const rate = (g.rpm / 60) * this.stats.rate;
    this.fireCd = 1 / rate;
    this.shoot(g);
  }
  private sndT = 0;
  private shoot(g: Gun) {
    const focus = this.abilityOn && crewOf(this.crew).ability === "focus";
    const muzzle = this.muzzle(_v1).clone();
    const pk = this.slot === 3 ? this.powerK() : this.gunK();
    this.kick = Math.min(1, this.kick + (g.splash > 0 || g.pellets > 1 || g.beam || g.id === "marksman" || g.id === "cannon" ? 0.8 : g.flame ? 0.06 : 0.3));
    // the very fast guns don't play a sound for every round
    if (g.rpm < 1000 || this.t - this.sndT > 0.075) { this.sndT = this.t; sfx(g.sfx as GgSfx, { rate: 0.94 + Math.random() * 0.12 }); }
    if (g.flame > 0) { this.flame(g, muzzle, pk); return; }
    this.fx.spark(muzzle.x, muzzle.y, muzzle.z, 3, g.color, 3);
    this.fx.fire.spawn(muzzle.x, muzzle.y, muzzle.z, 0, 0, -2, g.id === "doom" ? 0.9 : g.splash > 0 ? 0.35 : 0.22, 0.06, 1.2, 1, 1, 1, 0);
    for (let p = 0; p < g.pellets; p++) {
      const sp = g.spread * (this.phone ? 0.8 : 1) * (focus ? 0.3 : 1);
      this.camRay(this.aim.nx + (Math.random() - 0.5) * sp * 4, this.aim.ny + (Math.random() - 0.5) * sp * 4, _ray);
      if (g.speed > 0) {
        // shells and rockets fly to where the aim is
        const hit = this.raycast(_ray, 160);
        const to = hit ? hit.p : _ray.at(_ray.direction.y < -0.02 ? Math.min(160, -_ray.origin.y / _ray.direction.y) : 120, _v2);
        const dx = to.x - muzzle.x, dy = to.y - muzzle.y, dz = to.z - muzzle.z, dist = Math.hypot(dx, dy, dz), T = dist / g.speed;
        this.projs.push({ kind: g.id === "rocket" || g.id === "doom" ? "rocket" : "shell", x: muzzle.x, y: muzzle.y, z: muzzle.z, vx: dx / T, vy: dy / T + (g.arc ? 0.5 * 9 * T : 0), vz: dz / T, t: 0, life: T + 0.6, dmg: g.dmg * this.stats.dmg * pk, splash: g.splash * this.stats.splash, player: true, hp: 0, alive: true, trail: 0, cluster: g.cluster });
        continue;
      }
      const pierce = g.pierce;
      let from = 0;
      let last: THREE.Vector3 | null = null;
      for (let k = 0; k <= pierce; k++) {
        const hit = this.raycast(_ray, 200, from);
        if (!hit) break;
        last = hit.p.clone();
        const crit = (hit.weak ? g.crit * this.stats.crit : 1) * (focus ? Math.max(2, g.crit) : 1);
        // bullets lose some punch far away (the long rifle and the railgun don't)
        const fall = g.pierce > 0 ? 1 : clamp(1.3 - hit.t / 90, 0.5, 1);
        this.hit(hit, g.dmg * this.stats.dmg * pk * crit * fall, crit > 1.01);
        if (g.chain > 0 && hit.e) this.chain(hit.e, g, g.chain, pk);
        from = hit.t + 0.5;
        if (!hit.e) break;
      }
      const end = last ?? _ray.at(120, _v3);
      if (p === 0 || p % 3 === 0) this.fx.tracers.add(muzzle, end, g.color, g.beam ? (g.id === "laser" ? 0.12 : 0.26) : g.id === "marksman" || g.id === "cannon" ? 0.1 : 0.065, g.beam ? (g.id === "laser" ? 0.05 : 0.28) : 0.06);
      if (g.beam && last && (g.id !== "laser" || Math.random() < 0.3)) { this.fx.spark(last.x, last.y, last.z, 4, g.color, 4); if (g.id !== "laser") this.fx.rings.add(last.x, last.y, last.z, 2.2, g.color, 0.2); }
      if (!last && end.y < 0.2) this.fx.spark(end.x, 0.1, end.z, 2, "#C8C0B0", 2, -this.V);
    }
  }
  /** the flamethrower: a cone of fire that sets everything in it burning */
  private flame(g: Gun, muzzle: THREE.Vector3, pk: number) {
    this.camRay(this.aim.nx, this.aim.ny, _ray);
    const d = _ray.direction;
    for (let k = 0; k < 2; k++) {
      // the flames start a little way out from the nozzle (so they don't fill the view) and grow as they fly
      const sp = 16 + Math.random() * 10, o = 1.6 + Math.random() * 1.2;
      this.fx.fire.spawn(muzzle.x + d.x * o, muzzle.y + d.y * o, muzzle.z + d.z * o, d.x * sp + (Math.random() - 0.5) * 3, d.y * sp + Math.random() * 1.5, d.z * sp + (Math.random() - 0.5) * 3, 0.22 + Math.random() * 0.22, 0.6 + Math.random() * 0.3, 1, 0.75, 0.4, 1, 0.4);
    }
    this.fx.spark(muzzle.x, muzzle.y, muzzle.z, 1, "#FF8A3A", 2);
    for (const e of this.enemies) {
      if (e.state !== "chase" || e.convoy) continue;
      _v2.set(e.x, e.y + e.def.hull.c[1], e.z); bendPoint(_v2);
      _v3.copy(_v2).sub(_ray.origin);
      const dist = _v3.length();
      if (dist > g.flame + e.def.len * 0.5) continue;
      if (_v3.normalize().dot(d) < Math.cos(0.2 + 2 / Math.max(3, dist))) continue;
      this.damageHull(e, g.dmg * this.stats.dmg * pk * clamp(1.2 - dist / g.flame, 0.35, 1), _v2, false);
      e.fire = Math.max(e.fire, g.burn); e.fireDps = Math.max(e.fireDps, g.dmg * 2.2 * pk);
      this.hitMark = 1; this.hitCrit = false;
      for (const r of e.riders) if (r.alive && !r.fly && r.kind !== "hostage" && Math.random() < 0.02) this.killRider(e, r, true);
    }
  }
  /** tesla: the bolt jumps on to the nearest others */
  private chain(from: Enemy, g: Gun, n: number, pk = 1) {
    let cur = from;
    const done = new Set<Enemy>([from]);
    for (let k = 0; k < n; k++) {
      let best: Enemy | null = null, bd = 14;
      for (const e of this.enemies) { if (done.has(e) || e.convoy || e.state === "wreck") continue; const d = Math.hypot(e.x - cur.x, e.z - cur.z); if (d < bd) { bd = d; best = e; } }
      if (!best) return;
      done.add(best);
      _v1.set(cur.x, cur.y + 1, cur.z); _v2.set(best.x, best.y + 1, best.z);
      this.fx.tracers.add(_v1, _v2, g.color, 0.08, 0.12);
      this.damageHull(best, g.dmg * this.stats.dmg * pk * 0.6, _v2);
      if (n > 3) this.fx.spark(_v2.x, _v2.y, _v2.z, 4, g.color, 4);
      cur = best;
    }
  }

  // ------------------------------------------------------------ hit tests
  /** the nearest thing along a ray: a vehicle's part, wheel, rider, fuel tank or hull, or an incoming rocket */
  raycast(ray: THREE.Ray, maxD: number, from = 0): { e: Enemy | null; proj: Proj | null; drop?: Drop; zone: "hull" | "part" | "wheel" | "rider" | "tank" | "lock"; idx: number; t: number; p: THREE.Vector3; weak: boolean } | null {
    let best: { e: Enemy | null; proj: Proj | null; drop?: Drop; zone: "hull" | "part" | "wheel" | "rider" | "tank" | "lock"; idx: number; t: number; p: THREE.Vector3; weak: boolean } | null = null;
    let bt = maxD;
    // supply drops on their parachutes (the crate and the canopy)
    for (const dr of this.drops) {
      if (!dr.alive) continue;
      for (let k = 0; k < 2; k++) {
        _v1.set(dr.x, dr.y + (k ? 3.7 : 0.55), dr.z); bendPoint(_v1);
        const t = rayDist(ray, _v1, k ? 1.9 : 1.1);
        if (t !== null && t > from && t < bt) { bt = t; best = { e: null, proj: null, drop: dr, zone: "hull", idx: 0, t, p: ray.at(t, new THREE.Vector3()), weak: false }; }
      }
    }
    // incoming rockets and shells can be shot down
    for (const pr of this.projs) {
      if (!pr.alive || pr.player || pr.hp <= 0) continue;
      _v1.set(pr.x, pr.y, pr.z); bendPoint(_v1);
      const t = rayDist(ray, _v1, 0.9);
      if (t !== null && t > from && t < bt) { bt = t; best = { e: null, proj: pr, zone: "hull", idx: 0, t, p: ray.at(t, new THREE.Vector3()), weak: false }; }
    }
    for (const e of this.enemies) {
      if (e.convoy || e.state === "wreck" || e.z < -230) continue;
      // a quick sphere test first
      _v1.set(e.x, e.y + e.def.hull.c[1], e.z + e.def.hull.c[2]); bendPoint(_v1);
      const rad = Math.hypot(e.def.hull.h[0], e.def.hull.h[1], e.def.hull.h[2]) + 1.2;
      if (rayDist(ray, _v1, rad) === null) continue;
      // into the vehicle's own space
      _v2.set(e.x, e.y, e.z); bendPoint(_v2);
      _e.set(e.pitch, e.yaw, e.roll, "YXZ"); _q.setFromEuler(_e).invert();
      const o = _v3.copy(ray.origin).sub(_v2).applyQuaternion(_q), d = _v4.copy(ray.direction).applyQuaternion(_q);
      const D = e.def;
      let lt = Infinity, zone: "hull" | "part" | "wheel" | "rider" | "tank" | "lock" = "hull", idx = 0, weak = false;
      const test = (c: [number, number, number] | number[], h: [number, number, number] | number[], z: typeof zone, i: number, wk: boolean) => {
        const t = slab(o, d, c[0] - h[0], c[1] - h[1], c[2] - h[2], c[0] + h[0], c[1] + h[1], c[2] + h[2]);
        if (t !== null && t > from && t < lt) { lt = t; zone = z; idx = i; weak = wk; }
      };
      test(D.hull.c, D.hull.h, "hull", 0, false);
      D.parts.forEach((p, i) => { if (!p.glow && e.pose.vis[i] && (p.hp > 0) && e.partHp[i] > 0) test(p.at, p.half, "part", i, !!p.weak); });
      D.wheels.forEach((w, i) => { if (!e.wheels[i].gone) test([w.x, w.y, w.z], [w.w / 2 + 0.05, w.r, w.r], "wheel", i, true); });
      if (D.tank) test(D.tank.at, [D.tank.r, D.tank.r, D.tank.r], "tank", 0, true);
      // riders: the ones in the open always; a driver behind glass by the head
      const hullT = lt;
      e.riders.forEach((r, i) => {
        if (!r.alive || r.fly || r.kind === "hostage") return;
        const s = D.seats[r.seat], open = s.pose !== "car" || D.kind === "buggy";
        const cy = s.y + (s.pose === "stand" ? 1.0 : 0.62);
        const t = slab(o, d, s.x - RIDER_HALF[0], cy - RIDER_HALF[1], s.z - RIDER_HALF[2], s.x + RIDER_HALF[0], cy + RIDER_HALF[1], s.z + RIDER_HALF[2]);
        if (t === null || t <= from) return;
        const py = o.y + d.y * t;
        if ((open && t < hullT + 2.5) || (!open && py > s.y + 0.75 && t < hullT + 2.2)) { if (t < lt || zone === "hull" || zone === "part") { lt = Math.min(lt, t); zone = "rider"; idx = i; weak = py > cy + 0.3; } }
      });
      // the locks on a cage truck (hostages)
      if (e.variant === "cage") e.riders.forEach((r, i) => {
        if (r.kind !== "hostage" || !r.locked) return;
        const s = D.seats[r.seat], sx = (e.x > this.truck.x ? -1 : 1) * 1.3;
        const t = slab(o, d, sx - 0.3, 1.2, s.z - 0.45, sx + 0.3, 2.2, s.z + 0.45);
        if (t !== null && t > from && t < lt + 0.6) { lt = t; zone = "lock"; idx = i; weak = false; }
      });
      if (lt < bt) { bt = lt; best = { e, proj: null, zone, idx, t: lt, p: ray.at(lt, new THREE.Vector3()), weak }; }
    }
    return best;
  }

  /** a bullet (or a blast's share) landing */
  private hit(h: NonNullable<ReturnType<Game["raycast"]>>, dmg: number, crit: boolean) {
    this.hitMark = 1; this.hitCrit = crit;
    if (h.drop) { const dr = h.drop; dr.hp -= dmg; this.fx.spark(h.p.x, h.p.y, h.p.z, 3, "#FFD27A", 3); if (dr.hp <= 0 && dr.alive) this.openDrop(dr); return; }
    if (h.proj) { h.proj.hp -= dmg; if (h.proj.hp <= 0) { h.proj.alive = false; this.fx.blast(h.proj.x, h.proj.y, h.proj.z, 0.6, -this.V * 0.5); sfxAt("boom", h.proj.x, h.proj.y, h.proj.z, { gain: 0.7 }); this.num(h.p, "SHOT DOWN", "#7CF5FF", true); this.addCoins(5); } return; }
    const e = h.e!;
    e.flash = 0.06;
    const p = h.p;
    const metal = e.def.parts.length > 0;
    switch (h.zone) {
      case "rider": {
        const r = e.riders[h.idx];
        r.hp -= dmg * (h.weak ? 1.5 : 1); r.flash = 0.1;
        this.fx.chunks(p.x, p.y, p.z, 3, "#B83A2A", 3, 0.08);
        sfxAt("hitBody", p.x, p.y, p.z);
        if (r.hp <= 0) this.killRider(e, r, true);
        this.num(p, Math.round(dmg).toString(), crit || h.weak ? "#FFD23F" : "#FFFFFF", crit);
        return;
      }
      case "wheel": {
        const w = e.wheels[h.idx];
        w.hp -= dmg; this.fx.chunks(p.x, p.y, p.z, 2, "#26262A", 3, 0.1);
        sfxAt("hitMetal", p.x, p.y, p.z, { rate: 0.7 });
        if (w.hp <= 0 && !w.flat) this.blowTyre(e, h.idx);
        this.num(p, Math.round(dmg).toString(), "#FFFFFF", crit);
        return;
      }
      case "lock": {
        const r = e.riders[h.idx];
        r.lockHp -= dmg; this.fx.spark(p.x, p.y, p.z, 5, "#FFD27A", 4);
        sfxAt("ping", p.x, p.y, p.z);
        if (r.lockHp <= 0) this.freeHostage(e, r);
        return;
      }
      case "part": {
        const part = e.def.parts[h.idx];
        e.partHp[h.idx] -= dmg;
        e.pose.shake[h.idx] = (Math.random() - 0.5) * 1.6;
        if (part.plate) { this.fx.spark(p.x, p.y, p.z, 4, "#FFE8A8", 5); sfxAt("ping", p.x, p.y, p.z, { rate: 0.9 + Math.random() * 0.3 }); this.damageHull(e, dmg * 0.12, p, false); }
        else { this.fx.chunks(p.x, p.y, p.z, 2, colorOf(part.geo), 3, 0.1); sfxAt("hitMetal", p.x, p.y, p.z); this.damageHull(e, dmg * (part.weak ? 0.25 : 0.5), p, false); }
        if (e.partHp[h.idx] <= 0) this.knockOff(e, h.idx);
        this.num(p, Math.round(dmg).toString(), part.weak ? "#FF8A3D" : "#FFFFFF", crit);
        return;
      }
      case "tank": {
        e.tankDmg += dmg * 1.6;
        this.fx.spark(p.x, p.y, p.z, 6, "#FF8A3A", 4);
        sfxAt("hitMetal", p.x, p.y, p.z, { rate: 1.2 });
        if (e.kind === "bomber" || e.tankDmg > e.maxHp * (e.boss ? 0.12 : 0.45)) { if (e.boss) { this.damageHull(e, dmg * 2, p); e.tankDmg = 0; } else { this.num(p, "BOOM!", "#FF8A3D", true); this.explode(e, "tank"); return; } }
        this.damageHull(e, dmg, p, false);
        this.num(p, Math.round(dmg * 1.6).toString(), "#FF8A3D", true);
        return;
      }
      default: {
        if (metal) { this.fx.spark(p.x, p.y, p.z, 2, "#FFD27A", 3); if (Math.random() < 0.5) this.fx.chunks(p.x, p.y, p.z, 1, colorOf(e.def.parts[0].geo), 2.5, 0.08); }
        sfxAt(Math.random() < 0.2 ? "hitGlass" : "hitMetal", p.x, p.y, p.z);
        this.damageHull(e, dmg, p);
        this.num(p, Math.round(dmg).toString(), "#FFFFFF", crit);
      }
    }
  }
  private damageHull(e: Enemy, dmg: number, p: THREE.Vector3, loot = true) {
    if (e.state === "wreck" || e.convoy) return;
    let k = 1;
    if (e.plates > 0) k *= 0.4;
    if (e.boss && e.weakLeft > 0) k *= 0.12;
    if (e.variant === "cage" && e.riders.some((r) => r.kind === "hostage" && r.locked)) k *= 0.15;
    e.hp -= dmg * k;
    e.flash = 0.06;
    // loot trucks: hits on the trailer knock crates loose
    if (loot && e.variant === "loot" && e.crates > 0) { e.lootDmg += dmg; if (e.lootDmg > 170 * (1 + this.plan.difficulty)) { e.lootDmg = 0; e.crates--; this.popCrate(e); } }
    if (e.hp <= 0 && (e.state === "chase" || e.state === "swerve" || e.state === "spin")) this.explode(e, "hull");
  }
  private knockOff(e: Enemy, i: number) {
    const part = e.def.parts[i];
    e.pose.vis[i] = 0; e.partHp[i] = 0;
    const b = this.batches.get(e.batchKey)!;
    b.throwPart(i, e.pose, [(Math.random() - 0.5) * 6 + (e.x - this.truck.x) * 0.3, 4 + Math.random() * 4, e.vz - 6], 0.3);
    toWorld(e, part.at[0], part.at[1], part.at[2], _v1);
    this.fx.chunks(_v1.x, _v1.y, _v1.z, part.weak ? 14 : 6, colorOf(part.geo), 5, 0.14, e.vz);
    if (part.plate) { e.plates--; sfxAt("plateOff", _v1.x, _v1.y, _v1.z); this.num(_v1, "PLATE OFF", "#E8ECF5", false); }
    else sfxAt("panelOff", _v1.x, _v1.y, _v1.z);
    if (part.weak && e.boss) {
      e.weakLeft--; this.fx.blast(_v1.x, _v1.y, _v1.z, 1.4, e.vz); sfxAt("boomBig", _v1.x, _v1.y, _v1.z); this.shake = Math.max(this.shake, 0.4);
      this.num(_v1, e.weakLeft > 0 ? `WEAK POINT! ${e.weakLeft} LEFT` : "ARMOUR DOWN!", "#FF8A3D", true);
      this.addCoins(60);
      if (e.weakLeft === 0) { this.onEvent({ k: "warn", text: `${e.elite ?? "The boss"} is exposed — finish it!` }); this.slowmo(e, 1.2); }
    }
  }
  private blowTyre(e: Enemy, i: number) {
    const w = e.wheels[i], wd = e.def.wheels[i];
    w.flat = 1; w.hp = 0;
    toWorld(e, wd.x, wd.y, wd.z, _v1);
    this.fx.chunks(_v1.x, _v1.y, _v1.z, 8, "#26262A", 4, 0.14, e.vz); this.fx.spark(_v1.x, 0.2, _v1.z, 8, "#FFD27A", 5);
    sfxAt("tirePop", _v1.x, _v1.y, _v1.z); this.num(_v1, "TYRE!", "#FFD23F", true);
    if (e.boss || e.kind === "rig" || e.convoy) { e.wy += (Math.random() - 0.5) * 0.3; return; }
    // a bike goes down; a car flips or skids off
    if (isBike(e.kind) || Math.random() < 0.55) this.flip(e, wd.x < 0 ? -1 : 1);
    else this.setState(e, "swerve");
    sfxAt("skid", e.x, 0.5, e.z);
  }
  private killRider(e: Enemy, r: Rider, shot: boolean) {
    r.alive = false;
    const s = e.def.seats[r.seat];
    toWorld(e, s.x, s.y + 0.6, s.z, _v1);
    r.fly = { x: _v1.x, y: _v1.y, z: _v1.z, vx: (Math.random() - 0.5) * 5 + (e.x > this.truck.x ? 2 : -2), vy: 4 + Math.random() * 4, vz: e.vz - 3 - Math.random() * 4, rx: 0, ry: e.yaw, rz: 0, wx: (Math.random() - 0.5) * 10, wy: (Math.random() - 0.5) * 6, wz: (Math.random() - 0.5) * 10, t: 0, ph: Math.random() * 6, rest: 0 };
    if (shot) { sfxAt("scream", _v1.x, _v1.y, _v1.z, { rate: 0.9 + Math.random() * 0.3 }); this.addCoins(3); }
    if (s.role === "driver" && e.state === "chase" && !e.boss && !e.air) {
      if (isBike(e.kind) || e.kind === "quad" || e.kind === "bomber") this.flip(e, Math.random() < 0.5 ? -1 : 1, 0.5);
      else this.setState(e, "swerve");
      this.takeDown(e, "Driver down");
    }
    if (e.air && s.role === "driver") this.downAir(e);
  }
  private freeHostage(e: Enemy, r: Rider) {
    r.locked = false; r.alive = false;
    const s = e.def.seats[r.seat];
    toWorld(e, s.x, s.y + 0.6, s.z, _v1);
    sfxAt("lockBreak", _v1.x, _v1.y, _v1.z); sfx("freed", { delay: 0.2 });
    const pose = newPersonPose("hostage");
    this.picks.push({ kind: "hostage", x: _v1.x, y: _v1.y, z: _v1.z, sx: _v1.x, sy: _v1.y, sz: _v1.z, t: 0, dur: 1.1, power: null, pose, key: r.key, amount: 1, alive: true });
    this.addCoins(25);
  }
  private popCrate(e: Enemy) {
    toWorld(e, (Math.random() - 0.5) * 1.4, 2.4, -3 + Math.random() * 3, _v1);
    sfxAt("crate", _v1.x, _v1.y, _v1.z);
    this.fx.chunks(_v1.x, _v1.y, _v1.z, 5, "#A8803A", 4, 0.12);
    this.picks.push({ kind: "crate", x: _v1.x, y: _v1.y, z: _v1.z, sx: _v1.x, sy: _v1.y, sz: _v1.z, t: 0, dur: 1.0, power: null, pose: null, key: "", amount: 1, alive: true });
  }
  private flip(e: Enemy, side: number, k = 1) {
    if (e.state === "flip" || e.state === "blown" || e.state === "wreck") return;
    this.setState(e, "flip");
    e.vy = (4 + Math.random() * 4) * k; e.wr = side * (5 + Math.random() * 4) * k; e.wp = (Math.random() - 0.5) * 3; e.wy = (Math.random() - 0.5) * 2;
    e.vx += side * 3; e.vz -= 4;
    this.takeDown(e, "Flipped");
  }
  private downAir(e: Enemy) {
    if (e.state !== "chase") return;
    this.setState(e, "flip");
    e.vy = 1; e.wr = (Math.random() - 0.5) * 4; e.wp = 1.5 + Math.random(); e.wy = (Math.random() - 0.5) * 4; e.burn = 6;
    this.takeDown(e, "Shot down");
  }
  private setState(e: Enemy, s: Enemy["state"]) { e.state = s; e.stateT = 0; }
  /** a vehicle is out of the chase: count it once */
  private takeDown(e: Enemy, what: string) {
    if (e.counted || e.convoy) return;
    e.counted = true;
    this.kills++; this.runKills++;
    this.combo++; this.comboT = 3.2;
    const coins = Math.round((e.coins + this.combo * 2) * this.stats.loot * (this.plan.mods.includes("bounty") ? 2 : 1));
    this.addCoins(coins);
    this.onEvent({ k: "kill", what, combo: this.combo, coins });
    if (this.combo >= 3 && this.combo % 2 === 1) { this.onEvent({ k: "combo", n: this.combo }); sfx("combo", { rate: 0.9 + Math.min(0.6, this.combo * 0.04) }); }
    const s = this.plan.sections[this.sec];
    if (s && this.mode === "play") {
      if (s.kind === "wreck" && !e.air) this.secProg++;
      if (s.kind === "air" && e.air) this.secProg++;
      if (s.kind === "hunt" && e.lieutenant) { this.secProg++; this.onEvent({ k: "eliteDown", name: e.elite! }); this.slowmo(e, 1.0); }
      if (s.kind === "boss" && e.boss) { this.secProg = 1; this.onEvent({ k: "bossDown", name: e.elite ?? "Boss" }); this.slowmo(e, 1.6); }
    }
    // crates: power weapons, repairs and coin bags now and then
    const r = Math.random();
    if (e.lieutenant || e.boss) { this.dropPick(e, "power"); this.dropPick(e, "bomb"); this.dropPick(e, "heart"); this.dropPick(e, "heart"); }
    else if (isBig(e.kind) && r < 0.7) this.dropPick(e, Math.random() < 0.35 ? "power" : Math.random() < 0.5 ? "bomb" : "heart");
    else if (r < 0.12) { const q = Math.random(); this.dropPick(e, q < 0.4 ? "bomb" : q < 0.65 ? "power" : "coins"); }
    // hearts: plenty of them, more when the truck is hurt
    if (Math.random() < (this.truck.hp < this.truck.maxHp * 0.5 ? 0.45 : 0.28)) this.dropPick(e, "heart");
    if (this.truck.hp < this.truck.maxHp * 0.3 && Math.random() < 0.35) this.dropPick(e, "heart");
  }
  private dropPick(e: Enemy, kind: PickKind) {
    toWorld(e, 0, 1.5, 0, _v1);
    this.giveFrom(kind, _v1);
  }
  /** a pickup flying from somewhere into the truck bed: power weapons and bombs from what this run allows */
  private giveFrom(kind: PickKind, at: THREE.Vector3) {
    const d = this.plan.difficulty;
    let power: PowerId | null = null, bomb: BombId | undefined;
    if (kind === "power") { const pool = powerPool(d); power = pool[Math.floor(Math.random() * pool.length)]; }
    if (kind === "bomb") { const pool = bombPool(d), fresh = pool.filter((b) => !(this.belt[b] > 0)); const from = fresh.length && Math.random() < 0.8 ? fresh : pool; bomb = from[Math.floor(Math.random() * from.length)]; }
    const amount = kind === "coins" ? 30 + Math.round(d * 40) : kind === "bomb" ? (bomb === "tnt" ? 1 : 2 + (Math.random() < 0.4 ? 1 : 0)) : 1;
    this.picks.push({ kind, x: at.x, y: at.y, z: at.z, sx: at.x, sy: at.y, sz: at.z, t: 0, dur: 1.2, power, pose: null, key: "", amount, alive: true, bomb });
  }
  /** blow it up */
  explode(e: Enemy, why: "hull" | "tank" | "blast" | "crash") {
    if (e.state === "blown" || e.state === "wreck") return;
    // blown from here on: a chain of blasts can come back round to it and must not blow it up twice
    this.setState(e, "blown");
    const big = e.boss ? 3 : isBig(e.kind) ? 2 : isBike(e.kind) ? 0.7 : e.kind === "bomber" ? 1.8 : 1;
    toWorld(e, e.def.hull.c[0], e.def.hull.c[1], e.def.hull.c[2], _v1);
    const cx = _v1.x, cy = _v1.y, cz = _v1.z;
    this.fx.blast(cx, cy, cz, big, e.vz);
    this.fx.chunks(cx, cy, cz, Math.round(10 * big + 6), colorOf(e.def.parts[0].geo), 7 * Math.sqrt(big), 0.2, e.vz);
    this.fx.chunks(cx, cy, cz, 6, "#2A2A2E", 6, 0.16, e.vz);
    this.fx.marks.add(e.x, this.odo + e.z, 3 * big, 4 * big, Math.random() * 3, "#1A1612", 0, 40);
    sfxAt(big >= 2 ? "boomHuge" : big > 1 ? "boomBig" : "boom", cx, cy, cz, { rate: 0.9 + Math.random() * 0.2, far: 70 });
    sfxAt("debris", cx, cy, cz, { far: 50 });
    this.world.flashSky(Math.min(1, 0.25 * big * (1 - Math.min(1, Math.abs(cz) / 80))));
    this.shake = Math.max(this.shake, clamp(1.2 * big / (1 + Math.abs(cz) * 0.08), 0, 1));
    // everything flies: panels, plates, wheels, riders
    const b = this.batches.get(e.batchKey)!;
    e.def.parts.forEach((p, i) => { if (!p.glow && e.pose.vis[i] && p.hp > 0 && Math.random() < 0.85) { e.pose.vis[i] = 0; b.throwPart(i, e.pose, [(Math.random() - 0.5) * 10, 5 + Math.random() * 7, e.vz + (Math.random() - 0.5) * 8], 0.8); } });
    e.wheels.forEach((w, i) => { if (!w.gone && Math.random() < (isBig(e.kind) ? 0.3 : 0.6)) { w.gone = true; const wd = e.def.wheels[i]; toWorld(e, wd.x, wd.y, wd.z, _v2); this.looseWheels.push({ x: _v2.x, y: _v2.y, z: _v2.z, vx: Math.sign(wd.x || 1) * (3 + Math.random() * 4), vy: 5 + Math.random() * 5, vz: e.vz + (Math.random() - 0.5) * 4, r: wd.r, w: wd.w, spin: 0, yaw: e.yaw + Math.PI / 2, roll: 0, life: 5, wr: (Math.random() - 0.5) * 8 }); } });
    for (const r of e.riders) if (r.alive && r.kind !== "hostage") this.killRider(e, r, false);
    // a blast hurts what's near it (and can set off a chain)
    const R = 5.5 * big;
    for (const o of this.enemies) {
      if (o === e || o.convoy || o.state === "wreck" || o.state === "blown") continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z, (o.y - e.y) * 0.5);
      if (d < R) { const k = 1 - d / R; this.damageHull(o, 160 * big * k, _v1); if (o.state === "chase" && !o.boss && k > 0.4 && Math.random() < 0.6) this.flip(o, o.x > e.x ? 1 : -1, 0.8); }
    }
    if (Math.abs(cz) < R + 3 && Math.abs(cx - this.truck.x) < R + 2) this.hurtTruck(40 * big * (e.kind === "bomber" ? 1.5 : 1), "blast");
    this.setState(e, "blown");
    e.vy = (e.air ? 0 : 6 + Math.random() * 5) * (isBig(e.kind) ? 0.5 : 1); e.wr = (Math.random() - 0.5) * 7; e.wp = (Math.random() - 0.5) * 5; e.wy = (Math.random() - 0.5) * 3; e.vz -= 5;
    e.burn = 14; e.hp = 0;
    if (!e.counted) this.takeDown(e, why === "tank" ? "Fuel tank!" : e.air ? "Shot down" : "Blown up");
    // a kill cam for the big ones
    if ((big >= 2 || e.lieutenant) && this.killCam && this.t - this.lastCine > 6) this.slowmo(e, big >= 3 ? 1.6 : 1.1);
    else if (this.killCam && this.t - this.lastCine > 22 && Math.abs(cz) < 45 && Math.random() < 0.5) this.slowmo(e, 0.9);
  }
  private looseWheels: { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; w: number; spin: number; yaw: number; roll: number; life: number; wr: number }[] = [];
  private slowmo(e: Enemy, dur: number) {
    if (!this.killCam || this.mode !== "play") return;
    this.lastCine = this.t; this.slowT = dur * 0.8;
    this.cine = { kind: "kill", e, t: 0, dur, ox: 0, oy: 0, oz: 0, side: e.x > this.truck.x ? 1 : -1 };
  }
  hurtTruck(dmg: number, why: "shot" | "ram" | "blast" | "fire") {
    if (this.mode !== "play") return;
    const d = dmg * this.stats.armor * (1.2 + this.plan.difficulty * 0.9);
    this.truck.hp -= d; this.truck.hurt = 0.3; this.hurtFlash = Math.min(1, this.hurtFlash + (why === "shot" ? 0.25 : 0.7));
    this.shake = Math.max(this.shake, why === "shot" ? 0.12 : 0.6);
    sfx(d > 20 ? "hurtBig" : "hurt", { rate: 0.9 + Math.random() * 0.2, gain: why === "shot" ? 0.6 : 1 });
    if (why === "ram") this.truck.xT += (Math.random() - 0.5) * 4;
  }
  private addCoins(n: number) { this.coins += n; this.runCoins += n; }
  private num(p: THREE.Vector3, text: string, color: string, big: boolean) { if (this.nums.length > 30) this.nums.shift(); this.nums.push({ x: p.x, y: p.y, z: p.z, text, color, t: 0, big }); }

  // ------------------------------------------------------------ the gang
  private pickKind(d: number): VehicleKind {
    const pool = this.plan.foes.length ? this.plan.foes : (["dirtbike", "buggy"] as VehicleKind[]);
    const n = Math.max(2, Math.min(pool.length, 2 + Math.round(d * pool.length)));
    return pool[Math.floor(Math.random() * n)];
  }
  spawn(kind: ModelKind, o: { z?: number; x?: number; variant?: "gunners" | "loot" | "cage"; elite?: string; boss?: { name: string; color: string }; convoy?: boolean } = {}) {
    const s = this.plan.sections[this.sec], w = worldOf(s.world), d = s.d;
    const e = makeEnemy(kind, w, d, { variant: o.variant, elite: o.elite, boss: o.boss, convoy: o.convoy, armored: this.plan.mods.includes("armored"), seed: (this.plan.seed + kind.length) % 4 }, (def, key) => this.batch(def, key));
    e.z = o.z ?? (e.air ? -110 : -110 - Math.random() * 30);
    e.x = o.x ?? LANES[Math.floor(Math.random() * 4)] + (Math.random() - 0.5);
    if (e.air) { e.y = e.alt + 6; e.slotZ = -18 - Math.random() * 18; }
    e.vz = e.air ? 14 : 10 + Math.random() * 6;
    if (this.plan.mods.includes("rush")) e.speed *= 1.15;
    for (const r of e.riders) this.person(r.key, w, r.key.startsWith("hostage") ? Number(r.key.slice(7)) + 3 : 1);
    this.enemies.push(e);
    if (o.boss) { this.boss = e; this.onEvent({ k: "boss", name: o.boss.name }); sfx("bossHorn"); this.cine = { kind: "boss", e, t: 0, dur: 3.2, ox: 0, oy: 0, oz: 0, side: 1 }; }
    if (o.elite) { this.onEvent({ k: "elite", name: o.elite }); sfxAt("horn", e.x, 1, e.z, { far: 120 }); }
    return e;
  }
  private alive(air: boolean | null = null) { let n = 0; for (const e of this.enemies) if (e.state === "chase" && !e.convoy && !e.boss && (air === null || e.air === air)) n++; return n; }
  private spawner(dt: number) {
    const s = this.plan.sections[this.sec];
    if (this.secDone) return;
    const d = s.d, pack = Math.min(this.phone ? 14 : 22, (s.pack + 1 + (d > 0.5 ? 1 : 0)) * 2);
    this.spawnT -= dt; this.airT -= dt; this.specialT -= dt;
    // the road gang
    const ground = this.alive(false);
    const gap = clamp(1.0 - d * 0.65, 0.33, 1.0);
    if (this.spawnT <= 0 && ground < pack && s.kind !== "air") {
      this.spawnT = gap * (0.6 + Math.random() * 0.8);
      const k = this.pickKind(d);
      const wave = Math.random() < 0.3 + d * 0.25 ? 2 + Math.floor(Math.random() * 3) : 1;
      for (let i = 0; i < wave && this.alive(false) < pack + 1; i++) this.spawn(i === 0 ? k : this.pickKind(d), { z: -150 - i * 12 - Math.random() * 30 });
    }
    // the air
    const airCap = (s.kind === "air" ? Math.round(3 + d * 4) : d > 0.35 ? 1 + Math.round(d * 2) : 0) * 2;
    if (this.airT <= 0 && this.alive(true) < airCap && worldOf(s.world).air.length) {
      this.airT = (s.kind === "air" ? 1.5 : 4.5) * (0.6 + Math.random() * 0.8);
      const a = worldOf(s.world).air; this.spawn(a[Math.floor(Math.random() * a.length)], {});
      if (s.kind === "air" && Math.random() < 0.4) this.spawn(a[0], { z: -130 });
    }
    // the section's special guests
    if (this.specialT <= 0) {
      this.specialT = 6 + Math.random() * 5;
      // only the trucks that still carry loot (or hostages) count: an emptied one is just another target
      const count = (v: "loot" | "cage") => this.enemies.filter((e) => e.variant === v && e.state === "chase" && (v === "loot" ? e.crates > 0 : e.riders.some((r) => r.locked))).length;
      if (s.kind === "loot" && count("loot") < 1 + Math.round(d)) this.spawn("rig", { variant: "loot", x: Math.random() < 0.5 ? -6 : 6 });
      if (s.kind === "rescue" && count("cage") < 1) this.spawn("rig", { variant: "cage", x: Math.random() < 0.5 ? -6.5 : 6.5 });
      if (s.kind === "hunt" && this.eliteLeft > 0 && !this.enemies.some((e) => e.lieutenant && e.state === "chase")) {
        this.eliteLeft--;
        const kinds: VehicleKind[] = ["jeep", "monster", "muscle", "pickup", "rig"];
        const k = kinds[Math.floor(Math.random() * Math.min(kinds.length, 2 + Math.round(d * 3)))];
        this.spawn(k, { elite: eliteName(this.plan.seed + this.eliteLeft * 7 + this.sec), variant: k === "rig" ? "gunners" : undefined });
      }
      if (s.kind === "boss" && !this.bossSpawned && this.modeT > 0) { this.bossSpawned = true; this.spawn(this.plan.boss!.kind, { boss: this.plan.boss!, z: -120, x: 0 }); }
      if (s.kind !== "boss" && Math.random() < 0.25 + d * 0.3 && !this.enemies.some((e) => e.kind === "rig" && e.state === "chase")) this.spawn("rig", { variant: Math.random() < 0.3 ? "loot" : "gunners" });
    }
  }

  private updateEnemies(dt: number) {
    const V = this.V, tx = this.truck.x;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.t += dt; e.stateT += dt; e.flash = Math.max(0, e.flash - dt);
      if (e.stall > 0) e.stall -= dt;
      switch (e.state) {
        case "chase": this.drive(e, dt, tx); break;
        case "swerve": {
          // nobody at the wheel: it drifts off, slows, and crashes into the side
          e.vz = damp(e.vz, -V * 0.4, 1.4, dt); e.vx = damp(e.vx, e.side * 5, 0.8, dt); e.yaw = damp(e.yaw, e.side * 0.5, 0.6, dt);
          if (Math.abs(e.x) > SHOULDER || e.stateT > 3.5) { if (Math.random() < 0.6) this.flip(e, e.side, 0.9); else this.explode(e, "crash"); sfxAt("crash", e.x, 0.5, e.z); }
          break;
        }
        case "spin": {
          e.wy = damp(e.wy, 0, 1.5, dt); e.vz = damp(e.vz, -V, 0.9, dt); e.vx *= 1 - dt;
          if (e.stateT > 1.4) { if (Math.random() < 0.5) this.flip(e, e.side, 0.7); else this.explode(e, "crash"); }
          break;
        }
        case "flip": case "blown": {
          // tumbling through the air
          e.vy -= (e.air ? 14 : 22) * dt;
          e.vz = damp(e.vz, -V, e.state === "blown" ? 0.9 : 1.6, dt);
          e.roll += e.wr * dt; e.pitch += e.wp * dt;
          if (e.air) { e.smokeT -= dt; if (e.smokeT <= 0) { e.smokeT = 0.06; this.fx.puff(e.x, e.y, e.z, 0.6, 0.15, e.vz); this.fx.flame(e.x, e.y, e.z, 0.4, e.vz); } }
          if (e.y <= 0 && e.vy < 0) {
            e.y = 0;
            if (e.state === "flip" && (e.bounces >= 1 || e.air || Math.random() < 0.5)) { this.explode(e, "crash"); break; }
            if (e.bounces >= 2 || Math.abs(e.vy) < 3) {
              this.setState(e, "wreck"); e.vy = 0; e.wr = 0; e.wp = 0;
              e.roll = Math.round(e.roll / Math.PI) * Math.PI; e.pitch = 0;
              this.fx.chunks(e.x, 0.3, e.z, 6, "#2A2A2E", 4, 0.14, -V);
              sfxAt("crash", e.x, 0.5, e.z, { far: 50 });
            } else { e.vy *= -0.4; e.wr *= 0.6; e.wp *= 0.6; e.bounces++; sfxAt("crash", e.x, 0.5, e.z, { gain: 0.6 }); this.fx.chunks(e.x, 0.3, e.z, 4, colorOf(e.def.parts[0].geo), 4, 0.12, -V); }
          }
          // a tumbling wreck takes out whatever it lands on
          this.crashInto(e);
          break;
        }
        case "wreck": {
          e.vz = -V; e.vx *= 1 - dt * 3; e.wy *= 1 - dt * 2;
          break;
        }
      }
      e.x += e.vx * dt; e.z += e.vz * dt; e.y += e.state === "chase" && !e.air ? 0 : e.vy * dt; e.yaw += e.wy * dt;
      if (e.state !== "chase" && e.state !== "swerve" && !e.air) e.y = Math.max(e.state === "wreck" ? 0 : -0.5, e.y);
      // set on fire by napalm or the Inferno: it burns while it drives
      if (e.fire > 0 && e.state === "chase") {
        e.fire -= dt; e.fireT -= dt;
        this.damageHull(e, e.fireDps * dt, _v1.set(e.x, e.y + 1, e.z), false);
        if (e.fireT <= 0 && e.z > -140) { e.fireT = 0.09; toWorld(e, (Math.random() - 0.5) * e.def.wid * 0.8, e.def.hull.c[1] + e.def.hull.h[1], (Math.random() - 0.5) * e.def.len * 0.6, _v2); this.fx.flame(_v2.x, _v2.y, _v2.z, isBig(e.kind) ? 0.9 : 0.6, e.vz); }
        if (e.fire <= 0) e.fireDps = 0;
      }
      // fire and smoke on burning wrecks
      if (e.burn > 0) {
        e.burn -= dt; e.smokeT -= dt;
        if (e.smokeT <= 0 && e.z > -160) { e.smokeT = e.z > -60 ? 0.12 : 0.3; const big = isBig(e.kind) ? 1.6 : 1; this.fx.puff(e.x + (Math.random() - 0.5), e.y + 1, e.z, 0.9 * big, 0.12, e.state === "wreck" ? -V : e.vz); if (Math.random() < 0.6) this.fx.flame(e.x, e.y + 0.6, e.z, 0.6 * big, e.state === "wreck" ? -V : e.vz); }
      } else if (e.state === "chase" && e.hp < e.maxHp * 0.45 && !e.convoy) { e.smokeT -= dt; if (e.smokeT <= 0) { e.smokeT = 0.18; toWorld(e, 0, e.def.hull.c[1] + e.def.hull.h[1], e.def.hull.h[2] * 0.6, _v1); this.fx.puff(_v1.x, _v1.y, _v1.z, 0.4, e.hp < e.maxHp * 0.2 ? 0.1 : 0.4, e.vz); } }
      // riders thrown off
      for (const r of e.riders) if (r.fly) this.flyRider(r, dt);
      // gone when far behind (or a wreck way back)
      if (e.z < -320 || (e.state !== "chase" && e.z < -240) || e.z > 140) {
        if (e === this.convoy) { this.convoy = null; }
        if (e === this.boss) this.boss = null;
        this.enemies.splice(i, 1);
      }
    }
    // loose wheels bounce away
    for (let i = this.looseWheels.length - 1; i >= 0; i--) {
      const w = this.looseWheels[i];
      w.life -= dt; w.vy -= 22 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.vz = damp(w.vz, -V, 1.2, dt); w.z += w.vz * dt; w.spin += 12 * dt; w.roll += w.wr * dt;
      if (w.y < w.r) { w.y = w.r; w.vy = Math.abs(w.vy) > 3 ? -w.vy * 0.45 : 0; w.wr *= 0.7; w.vx *= 0.8; }
      if (w.life <= 0 || w.z < -240) this.looseWheels.splice(i, 1);
    }
    for (const b of this.batches.values()) b.updateLoose(dt, V);
  }
  /** a vehicle chasing the truck */
  private drive(e: Enemy, dt: number, tx: number) {
    const V = this.V, d = this.plan.sections[this.sec]?.d ?? 0.3;
    e.slotT -= dt;
    const alongside = e.variant === "loot" || e.variant === "cage";
    if (e.slotT <= 0) {
      e.slotT = 2 + Math.random() * 3;
      if (e.convoy) { e.slotX = 6; e.slotZ = -10; }
      else if (e.boss) { e.slotX = (Math.random() - 0.5) * 6; e.slotZ = e.kind === "gunship" ? -24 - Math.random() * 6 : e.kind === "tank" ? -34 : -18 - Math.random() * 6; }
      else if (alongside) { e.slotX = e.x < 0 ? -6.5 : 6.5; e.slotZ = 1.5 + Math.random() * 3; }
      else if (e.air) { e.slotX = (Math.random() - 0.5) * 18; e.slotZ = -14 - Math.random() * 22; e.alt = 7 + Math.random() * 7; }
      else {
        // chasers settle in behind; bikes weave close; some pull alongside
        const close = isBike(e.kind) ? 4.5 + Math.random() * 10 : 7 + Math.random() * 16 + e.def.len * 0.5;
        e.slotZ = -close * (1.1 - d * 0.25);
        if (Math.random() < 0.15 + d * 0.15 && !e.ram) { e.slotZ = -1 - Math.random() * 4; }
        e.slotX = clamp(LANES[Math.floor(Math.random() * 4)] + (Math.random() - 0.5) * 1.5, -8, 8);
        if (Math.abs(e.slotZ) < 7 && Math.abs(e.slotX - tx) < 3.5) e.slotX = tx + (e.slotX > tx ? 4 : -4);
      }
    }
    // the convoy goes after the truck; the escort's enemies go after the convoy
    let goalX = e.slotX, goalZ = e.slotZ;
    // rammers and bombers come in for a hit
    e.ramCd -= dt;
    if ((e.ram || e.kind === "bomber") && !e.boss && e.ramCd <= 0 && e.stall <= 0 && e.ramT <= 0 && Math.abs(e.z) < 40) { e.ramT = e.kind === "bomber" ? 6 : 2.6; e.ramCd = 7 + Math.random() * 6; if (e.kind !== "bomber") sfxAt("rev", e.x, 0.6, e.z, { rate: 1.1 }); }
    if (e.ramT > 0) { e.ramT -= dt; const tgt = this.convoy && e.id % 2 === 0 ? this.convoy : null; goalX = tgt ? tgt.x : tx; goalZ = tgt ? tgt.z - tgt.def.len / 2 - e.def.len / 2 - 0.5 : -e.def.len / 2 - 2.2; }
    if (e.boss && (e.kind === "dozer" || e.kind === "megatruck" || e.kind === "warrig")) { e.attackT -= dt; if (e.attackT <= 0) { e.attackT = 9 - d * 3; e.ramT = 2.6; sfxAt("horn", e.x, 2, e.z, { far: 90 }); this.onEvent({ k: "warn", text: `${e.elite ?? "The boss"} is charging!` }); } }
    if (e.stall > 0) { goalZ = -60; }
    // close the gap (they come in hot from far back)
    const far = goalZ - e.z;
    const maxClose = (e.z < -50 ? 24 : 9) * e.speed;
    const wantVz = clamp(far * (e.air ? 0.6 : 0.9), e.stall > 0 ? -V * 0.5 : -12, maxClose);
    e.vz = damp(e.vz, wantVz, e.air ? 0.6 : 0.35, dt);
    // steer to the lane, keep apart from each other
    let push = 0;
    for (const o of this.enemies) { if (o === e || o.air !== e.air || o.state === "wreck") continue; const dz = o.z - e.z, dx = o.x - e.x; if (Math.abs(dz) < (o.def.len + e.def.len) * 0.55 && Math.abs(dx) < (o.def.wid + e.def.wid) * 0.6 + 0.4) push -= Math.sign(dx || 1) * 3; }
    // don't drive into the truck from behind unless ramming
    if (e.ramT <= 0 && !e.air && e.z > -e.def.len / 2 - 4 && Math.abs(e.x - tx) < (e.def.wid + 2) * 0.6) push += Math.sign(e.x - tx || 1) * 5;
    const wantVx = clamp((goalX - e.x) * 1.1 * e.agile + push + Math.sin(e.t * (1.3 + e.agile) + e.id) * (isBike(e.kind) ? 1.6 : 0.6), -7 * e.agile, 7 * e.agile);
    e.vx = damp(e.vx, wantVx, 0.25, dt);
    e.x = clamp(e.x, -9.5, 9.5);
    const fwd = Math.max(8, V + e.vz);
    e.yaw = damp(e.yaw, Math.atan2(e.vx, fwd) * (e.air ? 0.5 : 1), 0.15, dt);
    e.roll = damp(e.roll, isBike(e.kind) ? -e.vx * 0.07 : e.air ? -e.vx * 0.05 : -e.vx * 0.012, 0.2, dt);
    // bumps, and air units bobbing
    if (e.air) { e.y = damp(e.y, e.alt + Math.sin(e.t * 1.7 + e.id) * 0.8, 0.8, dt); e.pitch = damp(e.pitch, -e.vz * 0.02, 0.4, dt); }
    else {
      e.y = Math.abs(Math.sin(e.t * 9 + e.id)) * (isBike(e.kind) ? 0.03 : 0.02);
      e.pitch = damp(e.pitch, clamp(-e.vz * 0.006, -0.06, 0.08), 0.3, dt);
      // the monster trucks (and the Mega Truck) jump
      if (e.kind === "monster" || e.kind === "megatruck") { e.jumpT -= dt; if (e.jumpT <= 0) { e.jumpT = 5 + Math.random() * 6; e.vy = 7; e.state = "chase"; } }
      if (e.vy !== 0 || e.y > 0.05) { e.vy -= 22 * dt; e.y = Math.max(0, e.y + e.vy * dt); if (e.y <= 0 && e.vy < 0) { if (e.vy < -6) { this.fx.chunks(e.x, 0.2, e.z, 6, worldOf(this.plan.sections[this.sec]?.world ?? "mesa").road.shoulder, 4, 0.12, e.vz); sfxAt("crash", e.x, 0.3, e.z, { gain: 0.5 }); this.crashInto(e); } e.vy = 0; } }
    }
    // oil on the road: spin out
    if (!e.air && !e.boss && this.fx.marks.oilAt(e.x, this.odo + e.z)) { this.setState(e, "spin"); e.wy = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 3); this.takeDown(e, "Spun out"); sfxAt("skid", e.x, 0.4, e.z); return; }
    // ramming the truck
    if (!e.air && e.z + e.def.len / 2 > -2.6 && e.z - e.def.len / 2 < 2.6 && Math.abs(e.x - tx) < (e.def.wid + 2.0) * 0.5) {
      if (e.kind === "bomber") { this.explode(e, "blast"); return; }
      this.hurtTruck((e.boss ? 40 : isBig(e.kind) ? 24 : 12) * (1 + d), "ram");
      sfxAt("crash", e.x, 0.6, e.z);
      this.fx.spark((e.x + tx) / 2, 0.8, -2.4, 14, "#FFD27A", 6);
      e.vz = -9; e.ramT = 0; e.vx += Math.sign(e.x - tx || 1) * 4;
      if (!e.boss && Math.random() < (this.ride === "monster" ? 0.6 : 0.25)) this.setState(e, "spin");
    }
    // the convoy: enemies hitting it hurt it
    if (this.convoy && e !== this.convoy && !e.air && Math.abs(e.z - this.convoy.z) < 7 && Math.abs(e.x - this.convoy.x) < 2.4) { this.convoy.hp -= 20 * dt * 10 * (1 + d); e.vz = -6; e.vx += Math.sign(e.x - this.convoy.x || 1) * 3; sfxAt("crash", e.x, 0.6, e.z, { gain: 0.5 }); }
    // engines rev as they close in; bikes whoosh past
    e.revT -= dt;
    if (e.revT <= 0 && e.z > -70 && !e.convoy) { e.revT = 1.5 + Math.random() * 2.5; sfxAt(e.air ? (e.kind === "gyro" || e.kind === "gunship" ? "rotor" : "drone") : isBike(e.kind) ? "bike" : "car", e.x, 1, e.z, { rate: 0.85 + Math.random() * 0.3 + (e.vz > 4 ? 0.15 : 0), far: 45 }); }
    // the gunners open fire
    this.attack(e, dt, d);
  }
  private attack(e: Enemy, dt: number, d: number) {
    if (e.stall > 0 || e.convoy) return;
    const dist = Math.hypot(e.z, e.x - this.truck.x, e.y - 1.5);
    const target = this.convoy && e.id % 2 === 0 ? this.convoy : null;
    if (e.boss) { this.bossAttack(e, dt, d); }
    if (e.kind === "gyro" && e.state === "chase") {
      // bombing runs: fly over the road ahead of you and drop bombs
      e.bombT -= dt;
      if (e.bombT <= 0 && Math.abs(e.z) < 8) { e.bombT = 0.5; this.projs.push({ kind: "bomb", x: e.x, y: e.y - 1, z: e.z, vx: 0, vy: -2, vz: e.vz, t: 0, life: 4, dmg: 26 * (1 + d), splash: 4.5, player: false, hp: 25, alive: true, trail: 0 }); sfxAt("bombFall", e.x, e.y, e.z); }
      if (e.slotT > 1.5 && Math.random() < dt * 0.15) { e.slotZ = 2 + Math.random() * 4; e.slotX = this.truck.x + (Math.random() - 0.5) * 4; e.slotT = 4; }
    }
    for (const r of e.riders) {
      if (!r.alive || !r.gun || r.kind === "hostage") continue;
      r.shootCd -= dt;
      if (r.shootCd > 0) continue;
      const range = Math.max(e.range, 30);
      if (dist > range) { r.shootCd = 0.5; continue; }
      r.shootCd = (r.kind === "gunman" ? 1.0 : 1.6) * (1.4 - d * 0.6) * (0.7 + Math.random() * 0.6);
      const s = e.def.seats[r.seat];
      toWorld(e, s.x, s.y + 1.3, s.z + 0.5, _v1);
      const tx = target ? target.x : this.truck.x + (Math.random() - 0.5) * 1.6, ty = target ? 1.6 : this.rideY() + 0.6 + Math.random() * 1.4, tz = target ? target.z : (Math.random() - 0.5) * 3.5;
      const acc = clamp(0.62 - dist / 110 + d * 0.15, 0.12, 0.7) * (r.kind === "gunman" ? 1 : 0.8);
      const hitIt = Math.random() < acc;
      _v2.set(tx + (hitIt ? 0 : (Math.random() - 0.5) * 5), ty + (hitIt ? 0 : Math.random() * 2), tz + (hitIt ? 0 : -Math.random() * 3));
      this.fx.tracers.add(_v1, _v2, "#FF6A3A", 0.05, 0.08);
      this.fx.spark(_v1.x, _v1.y, _v1.z, 2, "#FFB060", 2, e.vz);
      sfxAt(r.kind === "gunman" ? "enemyMg" : "pistol", _v1.x, _v1.y, _v1.z, { rate: 0.9 + Math.random() * 0.2 });
      if (hitIt) {
        if (target) { target.hp -= (r.kind === "gunman" ? 9 : 5) * (1 + d); this.fx.spark(tx, ty, tz, 4, "#FFD27A", 3); }
        else { this.hurtTruck((r.kind === "gunman" ? 9.5 : 6) * (1 + d * 1.3), "shot"); this.fx.spark(_v2.x, _v2.y, _v2.z, 4, "#FFD27A", 3); }
      }
    }
    // drones shoot too
    if (e.kind === "drone" && e.state === "chase") {
      e.shootCd -= dt;
      if (e.shootCd <= 0 && dist < 60) {
        e.shootCd = 1.4 - d * 0.5;
        toWorld(e, 0, -0.3, 0.6, _v1); _v2.set(this.truck.x + (Math.random() - 0.5) * 2, this.rideY() + 1, (Math.random() - 0.5) * 3);
        this.fx.tracers.add(_v1, _v2, "#FF3A5A", 0.05, 0.08); sfxAt("pistol", _v1.x, _v1.y, _v1.z, { rate: 1.4 });
        if (Math.random() < 0.45) this.hurtTruck(4 * (1 + d), "shot");
      }
    }
  }
  private bossAttack(e: Enemy, dt: number, d: number) {
    e.shootCd -= dt;
    const hpK = e.hp / e.maxHp;
    const phase = hpK < 0.34 ? 2 : hpK < 0.67 ? 1 : 0;
    if (phase > e.phase) { e.phase = phase; this.onEvent({ k: "warn", text: `${e.elite ?? "The boss"} calls in the gang!` }); for (let i = 0; i < 2 + phase; i++) this.spawn(this.pickKind(d), { z: -60 - i * 10 }); sfx("bossHorn", { gain: 0.7 }); }
    if (e.shootCd > 0) return;
    const fast = 1 - phase * 0.18;
    // turrets and pods fire rockets and shells you can shoot down
    const from = (lx: number, ly: number, lz: number, kind: "eRocket" | "eShell") => {
      toWorld(e, lx, ly, lz, _v1);
      const T = kind === "eShell" ? 2.2 : 1.6;
      const tz = (Math.random() - 0.5) * 2, tx = this.truck.x + (Math.random() - 0.5) * 1.5, ty = this.rideY() + 1;
      this.projs.push({ kind, x: _v1.x, y: _v1.y, z: _v1.z, vx: (tx - _v1.x) / T, vy: (ty - _v1.y) / T + (kind === "eShell" ? 0.5 * 22 * T : 0), vz: (tz - _v1.z) / T, t: 0, life: T + 0.3, dmg: (kind === "eShell" ? 26 : 18) * (1 + d), splash: 3, player: false, hp: kind === "eShell" ? 40 : 28, alive: true, trail: 0 });
      sfxAt(kind === "eShell" ? "boom" : "rocket", _v1.x, _v1.y, _v1.z, { gain: 0.6, far: 90 });
    };
    switch (e.kind) {
      case "warrig": e.shootCd = 3.2 * fast; for (const z of [-7.5, -3.5]) { const i = e.def.parts.findIndex((p) => p.name === `turret${z}`); if (i >= 0 && e.pose.vis[i]) from(0, 2.9, z + 1.8, "eRocket"); } if (e.weakLeft === 0) from(0, 2.4, 5, "eRocket"); break;
      case "tank": e.shootCd = 3.6 * fast; from(0, 1.8, 4.4, "eShell"); this.onEvent({ k: "warn", text: "Incoming shell — shoot it down!" }); sfx("incoming"); break;
      case "gunship": e.shootCd = 2.6 * fast; for (const s of [-1, 1]) { const i = e.def.parts.findIndex((p) => p.name === (s < 0 ? "podL" : "podR")); if (i >= 0 && e.pose.vis[i]) from(s * 1.95, -0.4, 1.3, "eRocket"); } break;
      case "megatruck": e.shootCd = 2.0 * fast; if (Math.abs(e.z) < 16) { for (let k = 0; k < 10; k++) { toWorld(e, (k % 2 ? 0.9 : -0.9), 4.4, 1.2, _v1); this.fx.fire.spawn(_v1.x, _v1.y, _v1.z, (this.truck.x - _v1.x) * 0.3 + (Math.random() - 0.5), 1, 12 + Math.random() * 6, 0.6, 0.6 + Math.random() * 0.3, 1, 1, 1, 1, 0.6); } sfxAt("flame", e.x, 4, e.z); if (Math.abs(e.z) < 12) this.hurtTruck(10 * (1 + d), "fire"); } else from(0, 3.6, 2.6, "eRocket"); break;
      case "dozer": e.shootCd = 4 * fast; from(0, 3.0, 1.0, "eShell"); break;
    }
  }
  /** something tumbling hits other vehicles */
  private crashInto(e: Enemy) {
    for (const o of this.enemies) {
      if (o === e || o.state !== "chase" || o.convoy || o.boss || o.air !== e.air) continue;
      if (Math.abs(o.z - e.z) < (o.def.len + e.def.len) * 0.45 && Math.abs(o.x - e.x) < (o.def.wid + e.def.wid) * 0.5 && Math.abs(o.y - e.y) < 2.5) {
        this.damageHull(o, 120, _v1.set(o.x, 1, o.z));
        if (o.state === "chase") { if (Math.random() < 0.6) this.flip(o, o.x > e.x ? 1 : -1, 0.8); else { this.setState(o, "spin"); o.wy = 6; this.takeDown(o, "Pile-up"); } }
        sfxAt("crash", o.x, 0.6, o.z);
        this.num(_v1.set(o.x, 2, o.z), "PILE-UP!", "#FF8A3D", true);
      }
    }
  }
  private flyRider(r: Rider, dt: number) {
    const f = r.fly!;
    f.t += dt;
    if (f.rest > 0) { f.vz = -this.V; f.z += f.vz * dt; f.rest += dt; return; }
    f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vz = damp(f.vz, -this.V, 1.4, dt); f.z += f.vz * dt;
    f.rx += f.wx * dt; f.ry += f.wy * dt; f.rz += f.wz * dt;
    if (f.y < 0.2) { f.y = 0.2; if (f.vy < -3) { f.vy *= -0.35; f.wx *= 0.5; f.wz *= 0.5; } else { f.vy = 0; f.rest = 0.01; f.rx = -Math.PI / 2; f.rz = 0; } }
  }

  // ------------------------------------------------------------ projectiles and pickups
  private updateProjs(dt: number) {
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const p = this.projs[i];
      if (!p.alive) { this.projs.splice(i, 1); continue; }
      p.t += dt;
      // a sticky bomb rides along on whatever it stuck to; a sticky on the road ticks away there
      if (p.stick) {
        const e = p.stick;
        if (e.state === "wreck" || !this.enemies.includes(e)) p.stick = null;
        else { toWorld(e, p.sx!, p.sy!, p.sz!, _v1); p.x = _v1.x; p.y = _v1.y; p.z = _v1.z; }
      } else if (p.fuse) p.z -= this.V * dt;
      if (p.fuse) {
        if (Math.floor(p.t * 10) % 2 === 0) this.fx.spark(p.x, p.y + 0.2, p.z, 1, "#FF3A2A", 0.4);
        if (p.t >= p.life) this.boom(p);
        continue;
      }
      const grav = p.kind === "grenade" || p.kind === "bomblet" ? 22 : p.kind === "shell" ? 9 : p.kind === "eShell" ? 22 : p.kind === "bomb" ? 14 : 0;
      p.vy -= grav * dt;
      if (p.kind === "bomb") p.vz = damp(p.vz, -this.V * 0.2, 1, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.trail -= dt;
      if (p.trail <= 0) { p.trail = 0.03; if (p.kind === "rocket" || p.kind === "eRocket" || p.kind === "strike") { this.fx.puff(p.x, p.y, p.z, p.splash > 12 ? 0.8 : 0.35, 0.55, -this.V * 0.3); this.fx.flame(p.x, p.y, p.z, p.splash > 12 ? 0.6 : 0.25, 0); } else if (p.kind !== "bomb") this.fx.spark(p.x, p.y, p.z, 1, p.bomb ? BOMBS[p.bomb].color : p.player ? "#FFB060" : "#FF5A3A", 0.5); }
      let boom = p.y <= 0.15 || p.t >= p.life;
      let struck: Enemy | null = null;
      if (p.player && !boom) for (const e of this.enemies) { if (e.convoy || e.state === "wreck") continue; if (Math.abs(e.z - p.z) < e.def.hull.h[2] + 0.3 && Math.abs(e.x - p.x) < e.def.hull.h[0] + 0.3 && p.y > e.y && p.y < e.y + e.def.hull.c[1] + e.def.hull.h[1] + 0.3) { boom = true; struck = e; break; } }
      // a sticky bomb sticks to the vehicle it hits (or sits on the road) and goes off a moment later
      if (p.bomb === "sticky" && boom) {
        if (struck) { p.stick = struck; p.sx = p.x - struck.x; p.sy = Math.max(0.6, p.y - struck.y); p.sz = p.z - struck.z; sfxAt("lockBreak", p.x, p.y, p.z, { rate: 1.6 }); this.num(_v1.set(p.x, p.y + 1, p.z), "STUCK!", "#FF5A3A", true); }
        else p.y = 0.2;
        p.fuse = true; p.life = p.t + 1.1; p.vx = p.vy = p.vz = 0;
        continue;
      }
      if (!p.player && p.kind !== "bomb" && p.t >= p.life - 0.31) { this.hurtTruck(p.dmg, "blast"); boom = true; }
      if (boom) this.boom(p);
    }
  }
  /** a projectile goes off: the blast, and what the special bombs do */
  private boom(p: Proj) {
    p.alive = false;
    if (p.bomb === "emp") {
      sfxAt("emp", p.x, p.y, p.z); this.fx.rings.add(p.x, 1, p.z, p.splash * 1.6, "#7CF5FF", 0.7); this.fx.spark(p.x, 1, p.z, 30, "#7CF5FF", 10);
      for (const e of this.enemies) {
        if (e.convoy || e.state !== "chase" || Math.hypot(e.x - p.x, e.z - p.z) > p.splash) continue;
        e.stall = Math.max(e.stall, 5);
        if (e.air && !e.boss) this.downAir(e); else this.damageHull(e, p.dmg, _v1.set(e.x, 1, e.z), false);
      }
      for (const pr of this.projs) if (!pr.player && pr.alive && Math.hypot(pr.x - p.x, pr.z - p.z) < p.splash) { pr.alive = false; this.fx.spark(pr.x, pr.y, pr.z, 6, "#7CF5FF", 4); }
      return;
    }
    if (p.bomb === "frost") {
      sfxAt("emp", p.x, p.y, p.z, { rate: 1.4 }); sfxAt("hitGlass", p.x, p.y, p.z);
      this.fx.rings.add(p.x, 1, p.z, p.splash * 1.5, "#DFF8FF", 0.8); this.fx.spark(p.x, 1.2, p.z, 34, "#DFF8FF", 9);
      for (const e of this.enemies) {
        if (e.convoy || e.state !== "chase" || Math.hypot(e.x - p.x, e.z - p.z) > p.splash) continue;
        e.stall = Math.max(e.stall, 4.5); e.flash = 0.4;
        this.fx.chunks(e.x, e.y + 1, e.z, 8, "#CFF6FF", 3, 0.16, e.vz);
        this.damageHull(e, p.dmg, _v1.set(e.x, e.y + 1, e.z), false);
      }
      return;
    }
    if (p.bomb === "shock") {
      sfxAt("thunder", p.x, p.y, p.z); this.fx.blast(p.x, Math.max(0.4, p.y), p.z, 0.8, -this.V * 0.4);
      this.fx.rings.add(p.x, 1, p.z, p.splash * 1.3, "#B6FF5C", 0.5); _v3.set(p.x, Math.max(0.6, p.y) + 0.5, p.z);
      for (const e of this.enemies) {
        if (e.convoy || e.state !== "chase" || Math.hypot(e.x - p.x, e.z - p.z) > p.splash) continue;
        toWorld(e, 0, e.def.hull.c[1] + 0.4, 0, _v2);
        this.fx.tracers.add(_v3, _v2, "#B6FF5C", 0.1, 0.25); this.fx.spark(_v2.x, _v2.y, _v2.z, 8, "#B6FF5C", 5);
        this.damageHull(e, p.dmg, _v2);
        for (const r of e.riders) if (r.alive && !r.fly && r.kind !== "hostage" && Math.random() < 0.35) this.killRider(e, r, true);
      }
      return;
    }
    if (p.bomb === "barrage") {
      // a red flare, then eight rockets come down around it
      sfx("airstrike"); this.fx.spark(p.x, 0.6, p.z, 20, "#FF3A2A", 6); this.fx.rings.add(p.x, 0.3, p.z, 6, "#FF3A2A", 1.2);
      for (let i = 0; i < 8; i++) this.projs.push({ kind: "strike", x: p.x + (Math.random() - 0.5) * 12, y: 34 + i * 5, z: p.z + (Math.random() - 0.5) * 16, vx: 0, vy: -60, vz: 0, t: 0, life: 4, dmg: p.dmg, splash: p.splash, player: true, hp: 0, alive: true, trail: 0 });
      return;
    }
    if (p.bomb === "fire") {
      sfxAt("flame", p.x, 0.5, p.z); sfxAt("boom", p.x, 0.5, p.z, { gain: 0.6 });
      this.fires.push({ x: p.x, W: this.odo + p.z, w: 7, len: 14, t: 6.5, dps: p.dmg });
      this.fx.marks.add(p.x, this.odo + p.z, 7, 14, 0, "#1A1210", 0, 30);
      for (let k = 0; k < 20; k++) this.fx.flame(p.x + (Math.random() - 0.5) * 6, 0.3, p.z + (Math.random() - 0.5) * 10, 1.4, -this.V);
      return;
    }
    if ((p.bomb === "cluster" || (p.cluster ?? 0) > 0) && p.kind !== "bomblet") {
      const n = p.bomb === "cluster" ? 6 : p.cluster!, dmg = p.bomb === "cluster" ? p.dmg : p.dmg * 0.45;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + Math.random() * 0.4, sp = 4 + Math.random() * 4; this.projs.push({ kind: "bomblet", x: p.x, y: Math.max(0.5, p.y) + 0.3, z: p.z, vx: Math.cos(a) * sp, vy: 6 + Math.random() * 4, vz: Math.sin(a) * sp - this.V * 0.3, t: 0, life: 0.6 + Math.random() * 0.5, dmg, splash: 3.8, player: true, hp: 0, alive: true, trail: 0 }); }
      sfxAt("debris", p.x, p.y, p.z, { gain: 0.6 });
    }
    const huge = p.bomb === "tnt" || p.splash > 12;
    const big = huge ? 3 : p.splash / 5;
    this.fx.blast(p.x, Math.max(0.3, p.y), p.z, Math.max(0.6, big), -this.V * 0.5);
    if (huge) { this.fx.blast(p.x, 3, p.z, 2.2, -this.V * 0.3); this.fx.rings.add(p.x, 0.4, p.z, p.splash * 1.3, "#FFE0A0", 0.9); this.world.flashSky(1); this.shake = Math.max(this.shake, 1); }
    sfxAt(huge ? "boomHuge" : big > 1.2 ? "boomBig" : "boom", p.x, p.y, p.z, { far: huge ? 140 : 70 });
    this.fx.marks.add(p.x, this.odo + p.z, 2.4 * big + 1, 2.4 * big + 1, Math.random() * 3, "#1A1612", 0, 25);
    if (p.player) {
      for (const e of [...this.enemies]) {
        if (e.convoy || e.state === "wreck") continue;
        const d = Math.hypot(e.x - p.x, (e.y + 1) - p.y, e.z - p.z);
        if (d < p.splash) {
          const k = 1 - d / p.splash;
          this.damageHull(e, p.dmg * (0.35 + k * 0.65), _v1.set(e.x, e.y + 1, e.z));
          for (const r of e.riders) if (r.alive && r.kind !== "hostage" && k > 0.3) { r.hp -= p.dmg * k * 0.5; if (r.hp <= 0) this.killRider(e, r, true); }
          if (e.state === "chase" && !e.boss && !e.air && (huge ? true : k > 0.5 && Math.random() < 0.5)) this.flip(e, e.x > p.x ? 1 : -1, huge ? 1.3 : 0.9);
        }
      }
      for (const pr of this.projs) if (!pr.player && pr.alive && Math.hypot(pr.x - p.x, pr.y - p.y, pr.z - p.z) < p.splash) { pr.alive = false; this.fx.blast(pr.x, pr.y, pr.z, 0.5); }
      this.shake = Math.max(this.shake, clamp(0.6 * big / (1 + Math.abs(p.z) * 0.06), 0, huge ? 1 : 0.6));
    } else if (p.kind === "bomb" && Math.abs(p.z) < p.splash && Math.abs(p.x - this.truck.x) < p.splash) this.hurtTruck(p.dmg, "blast");
  }
  /** now and then a supply drop floats down behind the truck: shoot it open to grab what's inside */
  private supply(dt: number) {
    this.dropT -= dt;
    if (this.dropT > 0 || this.secDone || this.drops.length >= 2) return;
    this.dropT = 12 + Math.random() * 8;
    const q = Math.random(), kind: Drop["kind"] = this.truck.hp < this.truck.maxHp * 0.6 && q < 0.7 ? "med" : q < 0.3 ? "gun" : q < 0.6 ? "bomb" : q < 0.9 ? "med" : "coins";
    this.drops.push({ kind, x: (Math.random() - 0.5) * 12, y: 24, z: -24 - Math.random() * 12, t: 0, hp: 50 + this.plan.difficulty * 90, alive: true, sway: Math.random() * 6 });
    sfx("rotor", { gain: 0.6 }); sfx("whoosh", { delay: 0.4 });
    this.onEvent({ k: "drop" });
  }
  private updateDrops(dt: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (!d.alive) { this.drops.splice(i, 1); continue; }
      d.t += dt; d.y -= 2.1 * dt; d.z -= 0.35 * dt; d.x += Math.sin(d.t * 0.9 + d.sway) * 0.5 * dt;
      // missed: it lands and is left behind on the road
      if (d.y < 0.6 || this.mode !== "play") { d.alive = false; this.fx.chunks(d.x, 0.6, d.z, 8, "#A8803A", 3, 0.14, -this.V); sfxAt("debris", d.x, 0.5, d.z, { gain: 0.5 }); }
    }
  }
  private openDrop(d: Drop) {
    d.alive = false;
    _v1.set(d.x, d.y + 0.5, d.z);
    this.fx.spark(_v1.x, _v1.y, _v1.z, 18, "#FFE08A", 6); this.fx.chunks(_v1.x, _v1.y, _v1.z, 10, "#A8803A", 5, 0.14); this.fx.rings.add(_v1.x, _v1.y, _v1.z, 2.4, "#FFE08A", 0.3);
    sfxAt("crate", _v1.x, _v1.y, _v1.z); this.addCoins(15);
    const kinds: PickKind[] = d.kind === "gun" ? ["power", "bomb", "heart"] : d.kind === "bomb" ? ["bomb", "bomb", "heart"] : d.kind === "med" ? ["heart", "heart", "heart", "repair"] : ["coins", "coins", "heart"];
    for (const k of kinds) this.giveFrom(k, _v1);
    this.num(_v2.copy(_v1).setY(_v1.y + 1.2), d.kind === "gun" ? "GUN DROP!" : d.kind === "bomb" ? "BOMB DROP!" : d.kind === "med" ? "HEALTH DROP!" : "CASH DROP!", "#FFD23F", true);
  }
  /** napalm burning on the road: whatever drives through catches fire */
  private fireT = 0;
  private updateFires(dt: number) {
    this.fireT -= dt;
    const puff = this.fireT <= 0; if (puff) this.fireT = this.phone ? 0.08 : 0.05;
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.t -= dt;
      const z = f.W - this.odo;
      if (f.t <= 0 || z < -220) { this.fires.splice(i, 1); continue; }
      if (puff && z > -120) this.fx.flame(f.x + (Math.random() - 0.5) * f.w, 0.2, z + (Math.random() - 0.5) * f.len, 1.1 * Math.min(1, f.t), -this.V);
      for (const e of this.enemies) { if (e.state !== "chase" || e.air || e.convoy) continue; if (Math.abs(e.x - f.x) < f.w / 2 + 0.5 && Math.abs(e.z - z) < f.len / 2 + e.def.len / 2) { e.fire = Math.max(e.fire, 4); e.fireDps = Math.max(e.fireDps, f.dps); } }
    }
  }
  /** road mines: anything that drives over one goes up */
  private updateMines(dt: number) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.t += dt;
      const z = m.W - this.odo;
      if (!m.alive || z < -260) { this.mines.splice(i, 1); continue; }
      if (m.t < 0.4) continue;
      for (const e of this.enemies) {
        if (e.state !== "chase" || e.air || e.convoy) continue;
        if (Math.abs(e.x - m.x) < e.def.wid / 2 + 0.9 && Math.abs(e.z - z) < e.def.len / 2 + 0.6) {
          m.alive = false;
          this.boom({ kind: "grenade", bomb: "mine", x: m.x, y: 0.3, z, vx: 0, vy: 0, vz: 0, t: 0, life: 0, dmg: m.dmg, splash: BOMBS.mine.radius * this.stats.splash, player: true, hp: 0, alive: true, trail: 0 });
          break;
        }
      }
    }
  }
  private updatePicks(dt: number) {
    const ty = this.rideY() + 1, tz = -1.2;
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const p = this.picks[i];
      p.t += dt;
      // the start point drifts back with the road, then the pickup arcs into the truck bed
      const k = clamp(p.t / p.dur, 0, 1), e = k * k * (3 - 2 * k);
      p.x = lerp(p.sx, this.truck.x + (p.kind === "hostage" ? (this.cheer.length % 2 ? 0.5 : -0.5) : 0), e); p.z = lerp(p.sz, tz, e); p.y = lerp(p.sy, ty, e) + Math.sin(k * Math.PI) * (3 + Math.abs(p.sz) * 0.08);
      if (k >= 1) {
        this.picks.splice(i, 1);
        this.collect(p);
      }
    }
  }
  private collect(p: Pick) {
    const s = this.plan.sections[this.sec];
    switch (p.kind) {
      case "coins": this.addCoins(p.amount); sfx("coin", { rate: 1.1 }); this.num(_v1.set(this.truck.x, this.rideY() + 2, -1), `+${p.amount}`, "#FFD23F", true); break;
      case "repair": { const heal = this.truck.maxHp * this.stats.repair; this.truck.hp = Math.min(this.truck.maxHp, this.truck.hp + heal); if (this.convoy) this.convoy.hp = Math.min(this.convoy.maxHp, this.convoy.hp + this.convoy.maxHp * 0.25); sfx("repair"); this.onEvent({ k: "repair" }); break; }
      case "power": { const id = p.power!; this.power = { id, ammo: 1 }; this.slot = 3; this.spin = 0; this.reloadT = 0; sfx("power"); this.onEvent({ k: "power", name: GUNS[id].name }); break; }
      case "grenade": this.bombCds.frag = 0; sfx("crate"); break;
      case "heart": {
        const heal = Math.round(this.truck.maxHp * 0.25 * this.stats.mag);
        const got = Math.min(heal, this.truck.maxHp - this.truck.hp);
        this.truck.hp = Math.min(this.truck.maxHp, this.truck.hp + heal);
        sfx("heart"); this.num(_v1.set(this.truck.x, this.rideY() + 2.4, -1), `+${Math.max(0, Math.round(got))} ❤`, "#FF5A7A", true);
        this.onEvent({ k: "heart", hp: Math.round(got) });
        break;
      }
      case "bomb": {
        const id = p.bomb ?? "frag", B = BOMBS[id];
        if (!(this.belt[id] > 0)) {
          this.belt[id] = 1; this.bombSel = id; this.bombCds[id] = 0;
          sfx("power"); this.onEvent({ k: "newBomb", name: B.name, icon: B.icon });
        } else { this.bombCds[id] = 0; this.addCoins(15); sfx("crate"); sfx("equip", { delay: 0.1 }); this.onEvent({ k: "bombs", text: `${B.icon} ${B.name} recharged · +15 coins` }); }
        break;
      }
      case "crate": { this.addCoins(Math.round(20 * this.stats.loot)); sfx("crate"); if (s?.kind === "loot" && this.mode === "play") { this.secProg++; this.onEvent({ k: "loot", n: this.secProg, of: s.count }); } break; }
      case "hostage": {
        this.freed++;
        if (p.pose) { this.cheer.push(p.pose); if (this.cheer.length > 4) this.cheer.shift(); }
        if (s?.kind === "rescue" && this.mode === "play") { this.secProg++; this.onEvent({ k: "freed", n: this.secProg, of: s.count }); }
        break;
      }
    }
    this.emitHud(true);
  }
  private updateDrone(dt: number) {
    const D = this.drone;
    D.x = damp(D.x, this.truck.x + 3.2, 0.5, dt); D.y = damp(D.y, this.rideY() + 4.5 + Math.sin(this.t * 2) * 0.4, 0.5, dt); D.z = damp(D.z, 1 + Math.sin(this.t * 0.7) * 2, 0.6, dt);
    D.cd -= dt;
    if (D.cd > 0) return;
    let best: Enemy | null = null, bd = 60;
    for (const e of this.enemies) { if (e.state !== "chase" || e.convoy) continue; const d = Math.hypot(e.x - D.x, e.z - D.z); if (d < bd) { bd = d; best = e; } }
    if (!best) return;
    D.cd = 0.16;
    _v1.set(D.x, D.y - 0.3, D.z); toWorld(best, 0, best.def.hull.c[1] + 0.3, 0, _v2); _v2.x += (Math.random() - 0.5) * 0.8;
    this.fx.tracers.add(_v1, _v2, "#5AF0FF", 0.05, 0.06); sfxAt("smg", D.x, D.y, D.z, { gain: 0.5, rate: 1.3 });
    this.damageHull(best, 9 * this.stats.dmg, _v2);
    this.fx.spark(_v2.x, _v2.y, _v2.z, 2, "#5AF0FF", 3);
  }

  // ------------------------------------------------------------ the section's job
  private objectives(dt: number) {
    const s = this.plan.sections[this.sec];
    if (!s || this.secDone) return;
    if (s.kind === "escort" || s.kind === "hold") this.secProg = this.odo - this.secOdo;
    if (s.kind === "escort") {
      if (!this.convoy || this.convoy.hp <= 0) { if (this.convoy) { this.convoy.convoy = false; this.explode(this.convoy, "hull"); } this.wreck("The convoy was destroyed!"); return; }
      if (this.convoy.hp < this.convoy.maxHp * 0.3 && Math.random() < dt * 0.2) this.onEvent({ k: "convoyLow" });
    }
    if (this.secProg >= s.count) this.completeSection();
  }
  private completeSection() {
    this.secDone = true;
    const s = this.plan.sections[this.sec];
    const last = this.sec >= this.plan.sections.length - 1;
    // the gang backs off
    for (const e of this.enemies) if (e.state === "chase" && !e.convoy) { e.stall = 8; e.slotZ = -120; }
    if (this.convoy) { this.convoy.slotZ = -40; }
    if (last) { this.stageClear(); return; }
    this.mode = "checkpoint"; this.modeT = 0;
    this.gateW = this.odo + 150;
    this.world.addGate(this.gateW, s.world);
    this.cine = { kind: "checkpoint", e: null, t: 0, dur: 4.4, ox: 0, oy: 0, oz: 0, side: this.truck.x > 0 ? -1 : 1 };
    sfx("checkpoint");
    this.onEvent({ k: "checkpoint", i: this.sec, of: this.plan.sections.length, name: s.name });
    // half the truck's damage is patched at the checkpoint
    this.truck.hp = Math.min(this.truck.maxHp, this.truck.hp + (this.truck.maxHp - this.truck.hp) * 0.5);
    this.emitHud(true);
  }
  private afterCheckpoint() {
    this.cine = null; this.mode = "play"; this.modeT = 0;
    if (this.convoy) { const c = this.convoy; c.convoy = false; c.state = "wreck"; c.z = -400; this.convoy = null; }
    this.startSection(this.sec + 1, false);
  }
  private stageClear() {
    this.mode = "clear"; this.modeT = 0;
    this.cine = { kind: "clear", e: null, t: 0, dur: 5.2, ox: 0, oy: 0, oz: 0, side: 1 };
    sfx("clear");
    // fireworks over the road
    for (let i = 0; i < 6; i++) setTimeout(() => { if (this.mode === "clear") { const x = (Math.random() - 0.5) * 30, z = -20 - Math.random() * 40; this.fx.blast(x, 18 + Math.random() * 10, z, 0.8); this.fx.spark(x, 22, z, 30, ["#FFD23F", "#FF4AD8", "#4AF0FF", "#7CFF5A"][i % 4], 12); sfxAt("boom", x, 20, z, { gain: 0.4 }); } }, i * 500);
    this.onEvent({ k: "clear", n: this.stage, title: this.plan.title, kills: this.runKills, coins: this.runCoins, freed: this.freed, boss: !!this.plan.boss });
    this.emitHud(true);
  }
  private wreck(reason: string) {
    if (this.mode !== "play") return;
    this.mode = "wrecked"; this.modeT = 0; this.wreckReason = reason;
    this.cine = { kind: "wrecked", e: null, t: 0, dur: 3.2, ox: 0, oy: 0, oz: 0, side: 1 };
    this.slowT = 1.2;
    this.fx.blast(this.truck.x, 1.4, 0.5, 1.2, 0);
    sfx("wrecked");
    this.onEvent({ k: "wrecked", reason });
  }
  /** back to the section's checkpoint: the truck fixed up, the road clear */
  private restartSection() {
    this.clearRoad();
    this.truck.hp = this.truck.maxHp;
    this.mode = "play"; this.modeT = 0; this.cine = null; this.timeScale = 1; this.slowT = 0;
    // the belt is topped up to the start kit; the guns are reloaded
    const kit = startBelt();
    for (const b of BOMB_IDS) { this.belt[b] = Math.max(this.belt[b] || 0, kit[b]); this.bombCds[b] = 0; }
    this.mags = this.loadout.map((_, i) => this.magMax(i)); this.reloadT = 0; this.dropT = 14;
    this.startSection(this.sec, false);
  }
  private clearRoad() {
    this.enemies = []; this.projs = []; this.picks = []; this.nums = []; this.looseWheels = []; this.convoy = null; this.boss = null; this.drops = []; this.fires = []; this.mines = [];
    for (const b of this.batches.values()) b.loose = [];
    this.fx.clear();
  }
  /** where a point in the truck's space shows on the screen (−1..1), or null behind the camera (for test bots) */
  ndcOf(x: number, y: number, z: number): [number, number] | null { return this.project(x, y, z, _v4) ? [_v4.x, _v4.y] : null; }
  /** what to save for resuming */
  progress() { return { stage: this.stage, section: this.sec, belt: { ...this.belt }, power: this.power ? { ...this.power } : null }; }

  // ------------------------------------------------------------ camera and drawing
  private cam(dt: number, dtReal: number) {
    const c = this.camera, y0 = this.rideY();
    // the over-the-shoulder view: from just behind the gunner's head, turned toward the crosshair
    const tall = this.camera.aspect < 1;
    const yaw = -this.aim.nx * (tall ? 0.5 : 0.75), pitch = (tall ? -0.24 : -0.15) + this.aim.ny * 0.3;
    this.camYaw = damp(this.camYaw, yaw, 0.09, dtReal); this.camPitch = damp(this.camPitch, pitch, 0.09, dtReal);
    let px = this.truck.x + (tall ? 0.65 : 1.6) - this.camYaw * 1.1, py = y0 + (tall ? 4.6 : 3.75) + Math.sin(this.t * 1.3) * 0.02, pz = GUNNER_Z + (tall ? 3.9 : 3.5);
    const ry = this.camYaw, rx = this.camPitch, rz = this.truck.roll * 0.6;
    let fovK = this.truck.nitro > 0 ? 1.12 : 1;
    if (this.photoCam) { const P = this.photoCam; _v1.set(P[3], P[4], P[5]); this.lookFrom(P[0], P[1], P[2], _v1); this.finishCam(dtReal, 1, true); return; }
    if (this.mode === "attract") {
      // behind the home screen: a slow orbit round the truck with the chase behind it
      const a = this.t * 0.12 + 2.2;
      px = this.truck.x + Math.sin(a) * 10.5; pz = Math.cos(a) * 10.5 - 3; py = 3.4 + Math.sin(this.t * 0.3) * 0.8;
      _v1.set(this.truck.x, y0 + 1.1, -4); this.lookFrom(px, py, pz, _v1);
      this.finishCam(dtReal, 1, true); return;
    }
    const C = this.cine;
    if (C) {
      C.t += dtReal;
      const k = clamp(C.t / C.dur, 0, 1), s = k * k * (3 - 2 * k);
      if (C.kind === "intro") {
        // a drone shot: from high ahead of the truck, swinging round behind it
        const a = lerp(-0.6, Math.PI * 0.92, s) * C.side, r = lerp(22, 9, s), h = lerp(14, 4, s);
        px = this.truck.x + Math.sin(a) * r; pz = Math.cos(a) * r; py = h;
        _v1.set(this.truck.x, y0 + 1.2, -2 - s * 6);
        this.lookFrom(px, py, pz, _v1); fovK = 1.05;
        if (k >= 1) this.cine = null;
        this.finishCam(dtReal, fovK, true); return;
      }
      if (C.kind === "checkpoint" || C.kind === "clear") {
        // a low shot by the road as the truck blasts by (or orbits it at the end of the run)
        const a = C.kind === "clear" ? C.t * 0.5 : 0;
        if (C.kind === "clear") { px = this.truck.x + Math.sin(a + 1) * 11; pz = Math.cos(a + 1) * 11; py = 3.2 + Math.sin(C.t * 0.6); }
        else { px = this.truck.x + C.side * 9; py = 1.6; pz = lerp(18, -6, s); }
        _v1.set(this.truck.x, y0 + 1.2, 0); this.lookFrom(px, py, pz, _v1);
        if (C.kind === "checkpoint" && this.odo > this.gateW + 8) this.cine = null;
        this.finishCam(dtReal, 1, true); return;
      }
      if (C.kind === "wrecked") {
        px = this.truck.x + 7 * Math.sin(C.t * 0.4); py = 5; pz = 9; _v1.set(this.truck.x, 1, 0); this.lookFrom(px, py, pz, _v1); this.finishCam(dtReal, 1, true); return;
      }
      if ((C.kind === "kill" || C.kind === "boss") && C.e) {
        const e = C.e, big = isBig(e.kind);
        const R = big ? 14 : 8, a = C.side * (0.9 + s * 0.6);
        // swing round it, but stay over the road (canyon walls, towns and tunnels line it)
        px = clamp(e.x + Math.sin(a) * R, -SHOULDER + 1, SHOULDER - 1); py = Math.max(1.4, e.y + (big ? 4.5 : 2.4) + s); pz = e.z + Math.cos(a) * R;
        _v1.set(e.x, e.y + (big ? 2 : 1), e.z);
        this.lookFrom(px, py, pz, _v1);
        if (k >= 1) this.cine = null;
        this.finishCam(dtReal, 0.95, true); return;
      }
    }
    // a little shake from blasts and hits, a kick from the gun
    const sh = this.shake * 0.25 + this.kick * 0.015;
    c.position.set(px + (Math.random() - 0.5) * sh, py + (Math.random() - 0.5) * sh, pz);
    // looking back down the road: a camera with no turn faces −z
    c.rotation.set(rx + this.kick * 0.012, ry, rz);
    this.finishCam(dtReal, fovK, false);
  }
  private lookFrom(x: number, y: number, z: number, at: THREE.Vector3) {
    this.camera.position.set(x, y, z); bendPoint(_v2.copy(at));
    this.camera.lookAt(_v2);
  }
  private finishCam(dtReal: number, fovK: number, cine: boolean) {
    const c = this.camera, base = c.aspect < 0.8 ? 80 : c.aspect < 1.2 ? 72 : 64;
    const fov = damp(c.fov, base * fovK * (cine ? 0.92 : 1), 0.2, dtReal);
    if (Math.abs(fov - c.fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
    // the listener sits at the camera
    ear.x = c.position.x; ear.y = c.position.y; ear.z = c.position.z;
    c.getWorldDirection(_v3); this.headL.position.copy(c.position).addScaledVector(_v3, -3); this.headL.target.position.copy(c.position).addScaledVector(_v3, 4);
    _v1.set(1, 0, 0).applyQuaternion(c.quaternion); ear.rx = _v1.x; ear.rz = _v1.z;
  }

  private draw(dt: number, dtReal: number) {
    this.cam(dt, dtReal);
    this.world.update(dt, this.t, this.odo, this.camera);
    bendU.value.z = this.camera.position.z;
    this.fx.update(dt, this.V, this.odo);
    // the vehicles
    for (const b of this.batches.values()) b.begin();
    this.wheels.begin();
    for (const b of this.people.values()) b.begin();
    for (const e of this.enemies) {
      const b = this.batches.get(e.batchKey);
      if (!b) continue;
      const p = poseOf(e);
      p.spin += dt * (e.air ? 40 : 30); p.turret = e.boss ? Math.sin(this.t * 0.8) * 0.4 + Math.atan2(this.truck.x - e.x, -e.z) * 0.6 : 0;
      b.push(p);
      // wheels
      const dead = e.state === "wreck" || e.state === "blown";
      e.def.wheels.forEach((wd, i) => {
        const w = e.wheels[i];
        if (w.gone) return;
        if (e.state === "chase" || e.state === "swerve") w.spin += (this.V + e.vz) * dt / Math.max(0.2, wd.r);
        toWorld(e, wd.x, wd.y, wd.z, _v1);
        this.wheels.push({ x: _v1.x, y: _v1.y, z: _v1.z, yaw: e.yaw + (wd.steer ? clamp(e.vx * 0.05, -0.4, 0.4) : 0), pitch: e.pitch, roll: e.roll, spin: w.spin, r: wd.r, w: wd.w, flat: w.flat, dark: dead ? 1 : 0 });
      });
      // riders
      for (const r of e.riders) {
        const pb = this.people.get(r.key);
        if (!pb) continue;
        const P = r.pose, s = e.def.seats[r.seat];
        if (r.fly) {
          const f = r.fly;
          if (f.rest > 4) continue;
          P.x = f.x; P.y = f.y - 0.6; P.z = f.z; P.yaw = f.ry; P.pitch = f.rx; P.roll = f.rz; P.scale = 1; P.bob = 0;
          if (f.rest <= 0) poseFlail(P, this.t, f.ph); else P.rot.fill(0);
          P.r = P.g = P.b = 1;
          pb.push(P); continue;
        }
        if (!r.alive && r.kind !== "hostage") continue;
        if (r.kind === "hostage" && !r.locked) continue;
        // drivers sit low in their cabs (only the head and shoulders show through the glass)
        const inCab = s.pose === "car";
        toWorld(e, s.x, s.y - (inCab ? 0.15 : 0), s.z, _v1);
        P.x = _v1.x; P.y = _v1.y; P.z = _v1.z; P.yaw = e.yaw + s.yaw; P.pitch = e.pitch; P.roll = e.roll; P.scale = inCab ? 0.62 : 1;
        const aimYaw = Math.atan2(this.truck.x - _v1.x, -_v1.z) - e.yaw;
        if (r.kind === "hostage") poseWave(P, this.t, r.seat);
        else if (s.pose === "bike" || s.pose === "kart") poseRide(P, r.kind, e.roll, this.t + e.id, r.gun && s.role !== "driver" ? [0.1, aimYaw] : r.gun && Math.abs(e.z) < 40 && Math.sin(this.t * 0.7 + e.id) > 0 ? [0.05, aimYaw] : null);
        else if (s.pose === "car") poseSit(P, r.kind, this.t + e.id, clamp(e.vx * 0.1, -1, 1), e.state === "swerve" ? 1 : 0);
        else { P.yaw = e.yaw + aimYaw * 0.9; poseAim(P, r.kind, 0.05, 0, r.shootCd > 0.85 ? 0.4 : 0, this.t + e.id); }
        const fl = r.flash > 0 ? 2 : 1; r.flash = Math.max(0, r.flash - dt); P.r = P.g = P.b = fl;
        pb.push(P);
      }
    }
    for (const w of this.looseWheels) this.wheels.push({ x: w.x, y: w.y, z: w.z, yaw: w.yaw, pitch: 0, roll: w.roll, spin: w.spin, r: w.r, w: w.w, flat: 0, dark: 1 });
    // the crew's ride, the driver and the gunner
    this.drawTruck(dt);
    this.drawPicks();
    for (const b of this.batches.values()) b.end();
    this.wheels.end();
    for (const b of this.people.values()) b.end();
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay(dtReal);
  }
  private drawTruck(dt: number) {
    const T = this.truck, y0 = this.rideY(), rb = this.rideBatch!;
    rb.begin();
    const p = this.ridePose;
    p.x = T.x; p.y = T.bump + (T.hurt > 0 ? Math.sin(this.t * 60) * 0.03 : 0); p.z = 0; p.yaw = T.yaw; p.roll = T.roll; p.pitch = this.truck.nitro > 0 ? -0.03 : 0;
    p.r = p.g = p.b = T.hurt > 0.2 ? 1.5 : 1;
    rb.push(p); rb.end();
    // wheels
    this.rideDef.wheels.forEach((wd) => {
      _e.set(p.pitch, p.yaw, p.roll, "YXZ"); _q.setFromEuler(_e); _v1.set(wd.x, wd.y, wd.z).applyQuaternion(_q).add(_v2.set(p.x, p.y, p.z));
      this.wheels.push({ x: _v1.x, y: _v1.y, z: _v1.z, yaw: p.yaw, pitch: p.pitch, roll: p.roll, spin: this.odo / Math.max(0.2, wd.r), r: wd.r, w: wd.w, flat: 0, dark: 0 });
    });
    if (this.ride === "hover") for (let k = 0; k < 2; k++) this.fx.spark(T.x + (Math.random() - 0.5) * 2, 0.2, (Math.random() - 0.5) * 4, 1, "#5AF0FF", 1, -this.V * 0.5);
    if (T.nitro > 0) for (const s of [-0.5, 0.5]) this.fx.flame(T.x + s, y0 + 0.3, -2.6, 0.45, -this.V);
    if (T.hp < T.maxHp * 0.35 && Math.random() < dt * 8) this.fx.puff(T.x, y0 + 1.2, 1.8, 0.5, T.hp < T.maxHp * 0.15 ? 0.1 : 0.4, -6);
    // Rosa at the wheel
    const db = this.person("driver", null, 3);
    const DP = this.driverPose, seat = this.rideDef.seats[0];
    _v1.set(seat.x, seat.y - 0.15, seat.z).applyQuaternion(_q).add(_v2.set(p.x, p.y, p.z));
    DP.x = _v1.x; DP.y = _v1.y; DP.z = _v1.z; DP.yaw = p.yaw; DP.pitch = 0; DP.roll = p.roll; DP.scale = 0.62;
    gearVis("driver", null, DP.vis);
    poseSit(DP, "driver", this.t, clamp((T.xT - T.x) * 0.2, -1, 1));
    db.push(DP);
    // the gunner, turned to the aim
    const cb = this.person(this.crew, null, 5);
    const G = this.crewPose, g = this.gun();
    gearVis(this.crew, null, G.vis);
    showGun(G, this.crew, g.part);
    G.x = T.x + GUNNER_X; G.y = y0 + 0.55 + T.bump; G.z = GUNNER_Z; G.scale = 1; G.pitch = 0; G.roll = T.roll;
    const ax = this.aimPoint.x - G.x, az = this.aimPoint.z - G.z, ay = this.aimPoint.y - (G.y + 1.35);
    const yaw = Math.atan2(ax, az), pitch = Math.atan2(ay, Math.hypot(ax, az));
    G.yaw = yaw;
    poseAim(G, this.crew, clamp(pitch, -0.7, 0.8), 0, this.kick, this.t, g.part === "smg");
    if (this.reloadT > 0) poseReload(G, this.crew, 1 - this.reloadT / (g.reload * this.stats.reload));
    if (this.throwT > 0) poseThrow(G, 1 - this.throwT / 0.6);
    if (this.mode === "clear" || this.mode === "checkpoint") { G.yaw = this.t * 0.5 + Math.PI; poseCheer(G, this.t); }
    G.r = G.g = G.b = 1;
    cb.push(G);
    // freed hostages ride along in the bed, cheering
    if (this.cheer.length) {
      for (let i = 0; i < this.cheer.length; i++) {
        const H = this.cheer[i], hb = this.person(`hostage${i % 4}`, null, i + 3);
        H.x = T.x + (i % 2 ? 0.55 : -0.55); H.y = y0 + 0.55; H.z = -0.6 - Math.floor(i / 2) * 0.6; H.yaw = Math.PI + (i % 2 ? 0.4 : -0.4); H.pitch = 0; H.roll = T.roll; H.scale = 1;
        poseCheer(H, this.t + i);
        hb.push(H);
      }
    }
    // the wingman drone
    if (this.drone.on) {
      if (!this.drone.batch) { this.drone.batch = new CarBatch(this.drone.def, 1, this.mats.lit, this.mats.glow); this.drone.batch.addTo(this.scene); }
      const D = this.drone, P2 = D.pose;
      P2.x = D.x; P2.y = D.y; P2.z = D.z; P2.yaw = Math.PI; P2.spin += dt * 40; P2.r = P2.g = P2.b = 1;
      D.batch!.begin(); D.batch!.push(P2); D.batch!.end();
    } else if (this.drone.batch) { this.drone.batch.begin(); this.drone.batch.end(); }
  }
  private drawPicks() {
    const counts = new Map<PickKind, number>();
    for (const p of this.picks) {
      if (p.kind === "hostage") {
        const hb = this.person(p.key || "hostage0", null, 3);
        if (p.pose) { p.pose.x = p.x; p.pose.y = p.y - 0.6; p.pose.z = p.z; p.pose.yaw = Math.PI; p.pose.pitch = 0; p.pose.roll = 0; p.pose.scale = 1; poseCheer(p.pose, this.t * 2); hb.push(p.pose); }
        continue;
      }
      const m = this.pickMeshes.get(p.kind)!, n = counts.get(p.kind) ?? 0;
      if (n >= 16) continue;
      // hearts shrink as they fly in (they pass close to the camera on the way to the truck)
      if (p.kind === "heart") { const sc = 1.3 - Math.min(1, p.t / p.dur) * 0.85; _m.compose(_v1.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(0, p.t * 5, 0)), _v2.set(sc, sc, sc)); }
      else _m.compose(_v1.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.t * 4, p.t * 6, 0)), _v2.set(1.2, 1.2, 1.2));
      m.setMatrixAt(n, _m); counts.set(p.kind, n + 1);
    }
    for (const [k, m] of this.pickMeshes) { m.count = counts.get(k) ?? 0; m.instanceMatrix.needsUpdate = true; }
    let n = 0;
    for (const d of this.drops) { if (!d.alive || n >= 4) continue; _m.compose(_v1.set(d.x, d.y, d.z), _q.setFromEuler(_e.set(Math.sin(d.t * 1.3 + d.sway) * 0.12, d.t * 0.4, Math.cos(d.t * 1.1 + d.sway) * 0.12)), _v2.set(1, 1, 1)); this.dropMesh.setMatrixAt(n++, _m); }
    this.dropMesh.count = n; this.dropMesh.instanceMatrix.needsUpdate = true;
    n = 0;
    for (const m of this.mines) { if (!m.alive || n >= 24) continue; const z = m.W - this.odo; if (z < -200) continue; _m.compose(_v1.set(m.x, 0.02, z), _q.identity(), _v2.set(1, 1, 1)); this.mineMesh.setMatrixAt(n++, _m); }
    this.mineMesh.count = n; this.mineMesh.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------ the overlay: crosshair, markers, numbers, radar
  private project(x: number, y: number, z: number, out: THREE.Vector3) { out.set(x, y, z); bendPoint(out); out.project(this.camera); return out.z < 1; }
  private drawOverlay(dt: number) {
    const g = this.octx, W = this.w, H = this.h;
    g.clearRect(0, 0, W, H);
    const play = this.mode === "play" && !this.cine;
    // hurt: red at the edges
    if (this.hurtFlash > 0) { const grd = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); grd.addColorStop(0, "rgba(255,40,40,0)"); grd.addColorStop(1, `rgba(255,40,40,${this.hurtFlash * 0.45})`); g.fillStyle = grd; g.fillRect(0, 0, W, H); }
    // nitro: speed lines
    if (this.truck.nitro > 0) { g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 2; for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + this.t * 3, r0 = Math.min(W, H) * (0.35 + ((this.t * 3 + i * 0.37) % 1) * 0.3); g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0); g.lineTo(W / 2 + Math.cos(a) * (r0 + 60), H / 2 + Math.sin(a) * (r0 + 60)); g.stroke(); } }
    const s = this.plan.sections[this.sec];
    // markers over the targets
    for (const e of this.enemies) {
      if (e.state === "wreck" || e.z < -220) continue;
      const top = e.y + e.def.hull.c[1] + e.def.hull.h[1] + 1.2;
      if ((e.lieutenant || e.boss || e.convoy) && e.state === "chase") {
        if (!this.project(e.x, top, e.z, _v1)) continue;
        const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H, bw = e.boss ? 0 : 64;
        if (bw) { g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(sx - bw / 2 - 2, sy - 4, bw + 4, 9); g.fillStyle = e.convoy ? "#3EE08F" : "#FF5A3A"; g.fillRect(sx - bw / 2, sy - 2, bw * clamp(e.hp / e.maxHp, 0, 1), 5); }
        g.font = "800 12px system-ui, sans-serif"; g.textAlign = "center"; g.fillStyle = e.convoy ? "#3EE08F" : "#FFD23F";
        g.fillText(e.convoy ? "CONVOY" : e.elite ?? "", sx, sy - 9);
      }
      // a boss's weak points
      if (e.boss && e.state === "chase") e.def.parts.forEach((p, i) => {
        if (!p.weak || p.hp <= 0 || !e.pose.vis[i]) return;
        toWorld(e, p.at[0], p.at[1], p.at[2], _v2);
        if (!this.project(_v2.x, _v2.y, _v2.z, _v1)) return;
        const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H, k = 0.5 + Math.sin(this.t * 8) * 0.5;
        g.strokeStyle = `rgba(255,138,61,${0.6 + k * 0.4})`; g.lineWidth = 2.5; g.beginPath(); g.arc(sx, sy, 12 + k * 4, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#FF8A3D"; g.fillRect(sx - 14, sy + 18, 28 * clamp(e.partHp[i] / Math.max(1, p.hp * 14 * 3), 0, 1), 3);
      });
      // cage locks and loot trucks
      if (e.variant === "cage" && e.state === "chase") e.riders.forEach((r) => {
        if (r.kind !== "hostage" || !r.locked) return;
        const st = e.def.seats[r.seat]; toWorld(e, (e.x > this.truck.x ? -1 : 1) * 1.3, 1.7, st.z, _v2);
        if (!this.project(_v2.x, _v2.y, _v2.z, _v1)) return;
        const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H;
        g.fillStyle = "#5AB8FF"; g.font = "900 16px system-ui"; g.textAlign = "center"; g.fillText("🔒", sx, sy + 6);
      });
      if (e.variant === "loot" && e.crates > 0 && e.state === "chase" && s?.kind === "loot") { if (this.project(e.x, top, e.z - 2, _v1)) { const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H; g.font = "900 13px system-ui"; g.textAlign = "center"; g.fillStyle = "#FFD23F"; g.fillText(`📦×${e.crates}`, sx, sy); } }
      if (e.kind === "bomber" && e.state === "chase" && e.z > -50) { if (this.project(e.x, top, e.z, _v1)) { const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H; g.font = "900 16px system-ui"; g.textAlign = "center"; g.fillStyle = Math.sin(this.t * 12) > 0 ? "#FF3A2A" : "#FFD23F"; g.fillText("⚠", sx, sy); } }
    }
    // supply drops: a marker to shoot at
    for (const d of this.drops) { if (!d.alive || !this.project(d.x, d.y + 5, d.z, _v1)) continue; const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H; g.font = "900 13px system-ui"; g.textAlign = "center"; g.fillStyle = Math.sin(this.t * 8) > 0 ? "#FFD23F" : "#FFFFFF"; g.fillText(d.kind === "gun" ? "🔫 SHOOT THE DROP" : d.kind === "bomb" ? "💣 SHOOT THE DROP" : d.kind === "med" ? "❤ SHOOT THE DROP" : "💰 SHOOT THE DROP", sx, sy); }
    // incoming rockets
    for (const p of this.projs) { if (p.player || !p.alive || p.hp <= 0) continue; if (!this.project(p.x, p.y, p.z, _v1)) continue; const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H; g.strokeStyle = "#FF3A2A"; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, 10 + Math.sin(this.t * 14) * 3, 0, Math.PI * 2); g.stroke(); }
    // damage numbers
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.t += dt; n.z -= this.V * dt * 0.5;
      if (n.t > 0.9) { this.nums.splice(i, 1); continue; }
      if (!this.project(n.x, n.y + n.t * 1.6, n.z, _v1)) continue;
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * H, a = 1 - n.t / 0.9;
      g.font = `900 ${n.big ? 17 : 13}px system-ui, sans-serif`; g.textAlign = "center";
      g.fillStyle = `rgba(0,0,0,${a * 0.6})`; g.fillText(n.text, sx + 1.5, sy + 1.5);
      g.globalAlpha = a; g.fillStyle = n.color; g.fillText(n.text, sx, sy); g.globalAlpha = 1;
    }
    if (!play) return;
    // the radar: who's behind you
    { const R = Math.min(70, Math.min(W, H) * 0.13), cx = W / 2, cy = H - (this.phone ? 120 : 26) - 4;
      g.fillStyle = "rgba(8,12,28,0.55)"; g.beginPath(); g.moveTo(cx - R, cy); g.arc(cx, cy, R, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = "rgba(124,245,255,0.35)"; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R * 0.5, Math.PI, 0); g.stroke();
      g.fillStyle = "#7CF5FF"; g.fillRect(cx - 3, cy - 5, 6, 8);
      for (const e of this.enemies) { if (e.state !== "chase") continue; const dz = -e.z, dx = -(e.x - this.truck.x); if (dz < -4 || dz > 80) continue; const rr = Math.min(1, Math.hypot(dx, dz) / 80) * R, a = Math.atan2(dz, dx); g.fillStyle = e.convoy ? "#3EE08F" : e.boss ? "#FF5CE1" : e.lieutenant ? "#FFD23F" : e.kind === "bomber" ? "#FF8A3D" : e.air ? "#B6A8FF" : "#FF5A5A"; const sz = e.boss || isBig(e.kind) ? 5 : 3.5; g.fillRect(cx + Math.cos(a) * rr - sz / 2, cy - Math.sin(a) * rr - sz / 2, sz, sz); } }
    // the crosshair (where the gun points)
    const cx = (this.aim.nx * 0.5 + 0.5) * W, cy = (-this.aim.ny * 0.5 + 0.5) * H;
    const onT = !!this.aimHit, col = onT ? "#FF5A3A" : "#FFFFFF", gap = 7 + this.kick * 6 + (this.gun().spread * 120);
    g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 4;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(cx + dx * gap, cy + dy * gap); g.lineTo(cx + dx * (gap + 9), cy + dy * (gap + 9)); g.stroke(); }
    g.strokeStyle = col; g.lineWidth = 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(cx + dx * gap, cy + dy * gap); g.lineTo(cx + dx * (gap + 9), cy + dy * (gap + 9)); g.stroke(); }
    g.fillStyle = col; g.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    if (this.hitMark > 0) { g.strokeStyle = this.hitCrit ? `rgba(255,210,63,${this.hitMark})` : `rgba(255,255,255,${this.hitMark})`; g.lineWidth = 2.5; for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.beginPath(); g.moveTo(cx + dx * 5, cy + dy * 5); g.lineTo(cx + dx * 11, cy + dy * 11); g.stroke(); } }
    if (this.reloadT > 0) { const g2 = this.gun(), k = 1 - this.reloadT / (g2.reload * this.stats.reload); g.strokeStyle = "#FFD23F"; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 20, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g.stroke(); }
  }

  // ------------------------------------------------------------ HUD
  private emitHud(force: boolean) {
    void force;
    const s = this.plan.sections[this.sec], g = this.gun(), a = ABILITIES[crewOf(this.crew).ability];
    const boss = this.boss && this.boss.state === "chase" ? { name: this.boss.elite ?? "Boss", hp: clamp(this.boss.hp / this.boss.maxHp, 0, 1), weak: this.boss.weakLeft, weakMax: this.boss.weakMax } : null;
    const el = this.enemies.find((e) => e.lieutenant && e.state === "chase");
    const count = !s ? "" : s.kind === "escort" || s.kind === "hold" ? `${(Math.min(this.secProg, s.count) / 1000).toFixed(1)} / ${(s.count / 1000).toFixed(1)} km` : s.kind === "boss" ? (boss ? `${Math.round(boss.hp * 100)}%` : "") : `${Math.min(this.secProg, s.count)} / ${s.count}`;
    const w = worldOf(s?.world ?? this.plan.world);
    this.onHud({
      mode: this.mode, stage: this.stage, title: this.plan.title, sec: this.sec, secs: this.plan.sections.length, secName: s?.name ?? "", goal: s ? sectionGoal(s) : "", kind: s?.kind ?? "wreck",
      prog: s ? clamp(this.secProg / s.count, 0, 1) : 0, count,
      hp: Math.max(0, this.truck.hp), maxHp: this.truck.maxHp, convoy: this.convoy ? clamp(this.convoy.hp / this.convoy.maxHp, 0, 1) : null, boss, elite: el ? { name: el.elite!, hp: clamp(el.hp / el.maxHp, 0, 1) } : null,
      coins: this.coins, gun: g.name, mag: -1, magMax: -1, reload: this.reloadT > 0 ? 1 - this.reloadT / (g.reload * this.stats.reload) : 0,
      power: this.power ? { name: GUNS[this.power.id].name, ammo: this.power.ammo } : null, spin: this.spin,
      grenades: this.grenades, ability: { name: a.name, icon: a.icon, ready: this.abilityCd > 0 ? 1 - this.abilityCd / (a.cd * this.stats.cd) : 1, active: this.abilityT > 0 }, combo: this.combo,
      world: w.name, accent: w.gang.a, nitro: this.truck.nitro > 0,
      slot: this.slot,
      slots: [...this.loadout.map((id) => ({ name: GUNS[id].short, mag: -1, magMax: -1, power: false })), ...(this.power ? [{ name: GUNS[this.power.id].short, mag: -1, magMax: -1, power: true }] : [])],
      bomb: { id: this.bombSel, name: BOMBS[this.bombSel].name, icon: BOMBS[this.bombSel].icon, count: this.grenades, ready: this.bombReady(this.bombSel) },
    });
  }
  get label() { return SECTION_LABEL[this.plan.sections[this.sec]?.kind ?? "wreck"]; }

  dispose() {
    this.stop();
    this.gov.dispose();
    for (const b of this.batches.values()) b.dispose();
    for (const b of this.people.values()) b.dispose();
    this.rideBatch?.dispose(); this.drone.batch?.dispose();
    this.wheels.dispose();
    for (const m of this.pickMeshes.values()) { m.geometry.dispose(); m.dispose(); }
    for (const m of [this.dropMesh, this.mineMesh]) { m.geometry.dispose(); m.dispose(); }
    this.fx.dispose(); this.world.dispose();
    this.mats.lit.dispose(); this.mats.glow.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    const w = window as unknown as { __gg?: Game };
    if (w.__gg === this) delete w.__gg;
  }
}


/** ray vs sphere: the distance along the ray, or null */
function rayDist(r: THREE.Ray, c: THREE.Vector3, rad: number) {
  const ox = r.origin.x - c.x, oy = r.origin.y - c.y, oz = r.origin.z - c.z, d = r.direction;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - rad * rad, h = b * b - cc;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t > 0 ? t : -b + Math.sqrt(h) > 0 ? 0 : null;
}
/** ray (origin o, direction d) vs an axis-aligned box: the entry distance, or null */
function slab(o: THREE.Vector3, d: THREE.Vector3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let tmin = -Infinity, tmax = Infinity;
  const ax = [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]];
  for (const [p, v, a, b] of ax) {
    if (Math.abs(v) < 1e-9) { if (p < a || p > b) return null; continue; }
    let t1 = (a - p) / v, t2 = (b - p) / v;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmax < 0 ? null : Math.max(0, tmin);
}
/** a part's main colour (its first vertex) for debris */
const colorCache = new WeakMap<THREE.BufferGeometry, string>();
function colorOf(g: THREE.BufferGeometry) {
  let c = colorCache.get(g);
  if (c) return c;
  const a = g.attributes.color as THREE.BufferAttribute;
  const col = new THREE.Color(a.getX(0) / 0.86, a.getY(0) / 0.86, a.getZ(0) / 0.86);
  c = "#" + col.getHexString(THREE.LinearSRGBColorSpace);
  colorCache.set(g, c);
  return c;
}
const ELITE_FIRST = ["Snake-Eye", "Mad Dog", "Big Rig", "Iron", "Two-Tooth", "Gravel", "Lucky", "Rusty", "Viper", "Bones", "Diesel", "Spike", "Hammer", "Smokey", "Razor", "Boomer"];
const ELITE_LAST = ["Joe", "Mae", "Pete", "Kate", "Sal", "Moe", "Dutch", "Rita", "Buck", "Lou", "Vince", "Dot", "Hank", "Trix", "Gus", "Zed"];
function eliteName(seed: number) { return `${ELITE_FIRST[seed % ELITE_FIRST.length]} ${ELITE_LAST[(seed * 7 + 3) % ELITE_LAST.length]}`; }
