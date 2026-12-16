// Valet Vendetta: the game. Velvet City's valets take the cars back from the Crusher Syndicate, one job at a time: walk
// to the car, get in, drive it through the district to the glowing bay and stop inside the lines. Every stage is an
// operation of jobs (park, tight squeeze, night sneak past the Crusher Watch searchlights, a car heist past guards on
// foot, getaways with Crusher rides on your tail, rush hour against the clock, valet runs with several cars) ending in
// a showdown with the district's boss machine; the next job and the next stage start by themselves, with a banner and
// a camera move, never a page. Roof guns aim by themselves, bombs drop from the boot, power-ups, coins, crates, hearts,
// nitro cans and wrenches lie on the streets. Cinematic cameras: a swoop over the bay at the start of a job, an orbit
// when you park, a low shot of the boss as it rolls in, a crane over the city when the stage is won.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { BLK, P, R, buildCity, loopLength, loopPoint, type Bay, type CityMap, type Loop } from "./city";
import { SEE, SLAB, buildCityView, type CityView } from "./cityview";
import { buildScenery, type Scenery } from "./scenery";
import { Car, aiDrive, carCar, type Impact, type Spec } from "./drive";
import { boxBox, boxCircle, inBox, type Contact } from "./world";
import { stagePlan, type JobPlan, type StagePlan } from "./stages";
import { BOMBS, CARS, MISSION, PAINTS, POWERS, bombOf, carOf, gunOf, heartsMax, powerOf, type Attack, type Body, type BombId, type BossDef, type GunDef, type GunId, type Mission, type PowerId, type UpgradeId } from "./data";
import { BossRig, CarRig, Markers, PersonRig, TrafficRig } from "./actors";
import { Debris, Fx, POINT_SCALE, Rings, Skids, Streaks, WeatherFx, weatherTextures } from "./fx";
import { glowTex, puffTex, ringTex, sparkTex } from "./kit";
import { CarSound, sfx, type ValetSfx } from "./sound";
import { along, route } from "./route";
import type { Totals } from "./save";

export type Mode = "attract" | "intro" | "walk" | "enter" | "drive" | "bossintro" | "parked" | "fail" | "stageclear";
export type FailReason = "wrecked" | "busted" | "time";
export interface Hud {
  mode: Mode; label: string; land: string; stageName: string; twist: string;
  jobI: number; jobs: number; mission: Mission; jobName: string; goal: string; done: number; total: number;
  hearts: number; hp: number; nitro: number; kmh: number; timer: number; alert: number; showAlert: boolean; park: number;
  bossHp: number; bossName: string; onFoot: boolean; dist: number; score: number; car: string; reverse: boolean; locked: boolean;
  powers: Partial<Record<PowerId, number>>; bombs: number; cam: boolean; hostile: boolean;
}
export type GameEvent =
  | { type: "stage"; label: string; name: string; land: string; twist: string; n: number }
  | { type: "job"; i: number; n: number; mission: Mission; name: string; car: string; boss: string; reverse: boolean; parallel: boolean; cars: number }
  | { type: "parked"; stars: number; perfect: boolean; coins: number; more: boolean }
  | { type: "fail"; reason: FailReason; hearts: number }
  | { type: "outOfHearts" }
  | { type: "stageClear"; label: string; n: number; coins: number; heart: boolean }
  | { type: "boss"; name: string; title: string }
  | { type: "bossDown"; name: string }
  | { type: "newCar"; body: Body }
  | { type: "power"; id: PowerId; free: boolean }
  | { type: "unlock" }
  | { type: "spotted" }
  | { type: "toast"; text: string; tone?: "good" | "bad" };
export interface GameOptions {
  stage: number; job: number; coins: number; hearts: number;
  gun: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>; upgrades: Record<UpgradeId, number>; garage: Body[];
  onHud(h: Hud): void; onEvent(e: GameEvent): void; onCoins(n: number): void; onHearts(n: number): void;
  onBombs(b: Record<BombId, number>): void; onPowers(p: Record<PowerId, number>): void; onCheckpoint(stage: number, job: number): void;
  onTotals(t: Partial<Totals>): void; onCar(b: Body): void;
}

interface Foe {
  kind: "gang" | "watch"; car: Car; rig: CarRig; hp: number; maxHp: number; alive: boolean; dead: number; fireT: number;
  ph: number; loop: Loop | null; s: number; per: number; v: number; hostile: boolean; stun: number; sees: boolean; oil: number; spike: number;
  route: number[]; routeT: number; stuck: number; y: number;
}
interface Guard { rig: PersonRig; x: number; z: number; a: number; look: number; ph: number; pts: [number, number][]; k: number; wait: number; down: number; sees: boolean }
interface Traffic { rig: TrafficRig; loop: Loop; s: number; per: number; v: number; top: number; x: number; z: number; a: number; hw: number; hl: number; wait: number; y: number; stall: number }
interface Shot { on: boolean; kind: number; foe: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; dmg: number; splash: number; col: THREE.Color; tx: number; tz: number; stuck: number; home: number }
interface Mine { on: boolean; kind: BombId | "foe"; x: number; z: number; t: number; life: number; r: number; dmg: number }
interface Boss { def: BossDef; car: Car; rig: BossRig; hp: number; maxHp: number; alive: boolean; atk: Attack | ""; atkT: number; next: number; i: number; fired: number; hurt: number; dead: number; stun: number; stuck: number; aim: number; tx: number; tz: number }
interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
interface Kept { rig: CarRig; solid: number }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const angTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerpK = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const C1: Contact = { nx: 0, nz: 0, depth: 0, solid: -1 };
const CORN = new Float32Array(8);
const LP1 = { x: 0, z: 0, a: 0 }, LP2 = { x: 0, z: 0, a: 0 }, AO = { x: 0, z: 0 };
const V1 = new THREE.Vector3(), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1), YAX = new THREE.Vector3(0, 1, 0), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const COL = {
  white: new THREE.Color("#FFFFFF"), fire: new THREE.Color("#FF8A3A"), flame: new THREE.Color("#FFB04A"), smoke: new THREE.Color("#3A3A42"), soot: new THREE.Color("#18181C"), spark: new THREE.Color("#FFD27A"),
  red: new THREE.Color("#FF3A3A"), cyan: new THREE.Color("#3AE8FF"), gold: new THREE.Color("#FFD23A"), green: new THREE.Color("#3AE87A"), dust: new THREE.Color("#B8B0A8"), blue: new THREE.Color("#3AA8FF"),
  purple: new THREE.Color("#B07AFF"), pink: new THREE.Color("#FF5A8A"), tyre: new THREE.Color("#C8C8CC"), foe: new THREE.Color("#FF5A3A"), ice: new THREE.Color("#BFEFFF"),
};
const GUN_SFX: Record<GunId, ValetSfx> = { smg: "smg", twin: "twin", scatter: "scatter", rocket: "rocket", tesla: "zap", laser: "laser", minigun: "minigun", plasma: "plasma" };
const POWER_SFX: Record<PowerId, ValetSfx> = { repair: "repair", shield: "shield", ghost: "ghost", slowmo: "slowmo", wave: "wave", radar: "radar", magnet: "magnet", double: "bonus" };
const TRAFFIC_BODIES: Body[] = ["sedan", "hatch", "taxi", "suv", "van", "pickup", "wagon", "ev", "coupe", "sedan", "taxi", "hatch"];
const GANG_BODIES: Body[] = ["muscle", "pickup", "suv", "jeep", "buggy", "muscle"];
const GANG_PAINT = ["#2A2A2E", "#4A1414", "#1A1A1A", "#3A2A1A", "#5A1A2A", "#2A2A3A"];
const SHOTS = 110, MINES = 40;

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; private opts: GameOptions; private quality: Quality; private pr: number; private gov: FrameGovernor;
  readonly phone: boolean; readonly lite: boolean;
  private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D; private w = 1; private h = 1; private dpr = 1; private font = "system-ui, sans-serif";
  private hemi: THREE.HemisphereLight; private key: THREE.DirectionalLight; private fog: THREE.Fog; private night = true;
  private raf = 0; private running = false; private last = 0; t = 0; speed = 1;
  // the stage
  plan!: StagePlan; stage = 1; jobI = 0; job!: JobPlan; map: CityMap | null = null; private view: CityView | null = null; private scen: Scenery | null = null;
  private seed = 1;
  // effects
  private puffs: Fx; private glows: Fx; private sparks: Fx; private rings: Rings; private debris: Debris; private streaks: Streaks; private skids: Skids; private weather: WeatherFx; private markers: Markers;
  private shotMesh: THREE.InstancedMesh; private mineMesh: THREE.InstancedMesh; private oilMesh: THREE.InstancedMesh; private spikeMesh: THREE.InstancedMesh; private trafficTrim: THREE.Material;
  // you
  car: Car; private rig: CarRig | null = null; private carBody: Body = "sedan"; private carPaint = "#E8443A"; private rook: PersonRig;
  onFoot = true; rx = 0; rz = 0; private ra = 0; private rookSp = 0; private stepT = 0; private carY = 0; nitro = 1; private nitroOn = false; private sound = new CarSound();
  private kept: Kept[] = []; private taken = -1; private aim = NaN; private fireT = 0; private gunDef: GunDef; private driftT = 0; private beepT = 0;
  // the job
  mode: Mode = "attract"; private modeT = 0; private introDur = 2.6; bay: Bay | null = null; bayOn = false; private bx = 0; private bz = 0; private ba = 0; private bhw = 1.5; private bhl = 3; private by = 0;
  private parkT = 0; private timer = -1; alert = 0; private dmgTaken = 0; private done = 0; private wrecks = 0; private need = 0; private reason: FailReason = "wrecked";
  private routePts: number[] = []; private routeLen = 0; private routeIn = false; private routeT = 0; private gangOut = false; private revHint = false; private tickT = 0; private hostile = false; private startX = 0; private startZ = 0;
  // actors
  private foes: Foe[] = []; private guards: Guard[] = []; private traffic: Traffic[] = []; private boss: Boss | null = null;
  private shots: Shot[] = []; private mines: Mine[] = []; private smokes = [{ x: 0, z: 0, t: 0 }, { x: 0, z: 0, t: 0 }, { x: 0, z: 0, t: 0 }];
  pw: Record<PowerId, number>; private blind = 0; private spotted = false;
  coins: number; hearts: number; score = 0; private totals: Partial<Totals> = {};
  // input
  private keys = new Set<string>(); readonly pad = { gas: false, brake: false, left: false, right: false, hand: false, nitro: false }; readonly stick = { x: 0, y: 0 };
  private steerIn = 0; private inGas = 0; private inHand = false; private inNitro = false; private mvX = 0; private mvZ = 0;
  /** tests and captures: drive by itself, take no damage and never get seen, hold the camera */
  bot = false; /** for the card clip: the pop-ups without the radar */ noRadar = false; private botRev = 0; private botStuck = 0; private botLx = 0; private botLz = 0; private botDir = -1; private botSteer = 1; private botTries = 0; private botBay: Bay | null = null; private botK = 0; private botWays: [number, number][] = []; private botRouteT = 0; private botPts: number[] = []; god = false; camHold: { x: number; y: number; z: number; lx: number; ly: number; lz: number } | null = null; private botNitro = false;
  // camera
  private cam = new THREE.Vector3(30, 40, 30); private look = new THREE.Vector3(); private camYaw = 0; private shake = 0; private fovBase = 55; private fovKick = 0; camTop = false;
  private from = new THREE.Vector3(); private fromLook = new THREE.Vector3(); private slowT = 0; private slow = 1;
  private quiet = false; private held: GameEvent[] = []; private hudT = 0; private pops: Pop[] = [];

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.lite = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "vv-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "vv-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((s) => { this.renderer.setPixelRatio(this.pr * s); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.3, 2600);
    this.fog = new THREE.Fog("#203040", 40, 300); this.scene.fog = this.fog;
    this.hemi = new THREE.HemisphereLight("#8A8AD8", "#3A3A3A", 1); this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight("#FFFFFF", 1.4); this.scene.add(this.key, this.key.target);
    if (this.renderer.shadowMap.enabled) {
      this.key.castShadow = true; const s = this.key.shadow, n = this.quality === "high" ? 2048 : 1024; s.mapSize.set(n, n);
      s.camera.near = 1; s.camera.far = 160; s.camera.left = -36; s.camera.right = 36; s.camera.top = 36; s.camera.bottom = -36; s.bias = -0.0006; s.normalBias = 0.05;
    }
    const tex = weatherTextures({ puff: puffTex(), glow: glowTex(), spark: sparkTex() });
    this.puffs = new Fx(this.scene, puffTex(), this.lite ? 420 : 800, false);
    this.glows = new Fx(this.scene, glowTex(), this.lite ? 400 : 800, true);
    this.sparks = new Fx(this.scene, sparkTex(), this.lite ? 220 : 420, true);
    this.rings = new Rings(this.scene, ringTex(), 32);
    this.debris = new Debris(this.scene, this.lite ? 60 : 120, this.lite);
    this.streaks = new Streaks(this.scene, 700);
    this.skids = new Skids(this.scene, this.lite ? 400 : 900);
    this.weather = new WeatherFx(this.scene, tex, this.lite ? 150 : 300);
    this.markers = new Markers(); this.scene.add(this.markers.group);
    this.rook = new PersonRig("rook"); this.scene.add(this.rook.group);
    this.trafficTrim = this.lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.5 });
    // shells, rockets and plasma; mines, oil and spike strips on the road
    this.shotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), SHOTS);
    this.mineMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.42, 0.2, 12), new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.4 }), MINES);
    const og = new THREE.CircleGeometry(1, 20); og.rotateX(-Math.PI / 2);
    this.oilMesh = new THREE.InstancedMesh(og, new THREE.MeshStandardMaterial({ color: "#07070C", roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -4 }), 16);
    const sg = new THREE.BoxGeometry(1, 0.12, 0.5); const sp: THREE.BufferGeometry[] = [sg];
    this.spikeMesh = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: "#C8C8D8", metalness: 0.8, roughness: 0.3 }), 16); void sp;
    for (const im of [this.shotMesh, this.mineMesh, this.oilMesh, this.spikeMesh]) {
      im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, HIDE); im.setColorAt(i, COL.white); }
      this.scene.add(im);
    }
    for (let i = 0; i < SHOTS; i++) this.shots.push({ on: false, kind: 0, foe: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, splash: 0, col: new THREE.Color(), tx: 0, tz: 0, stuck: -1, home: -1 });
    for (let i = 0; i < MINES; i++) this.mines.push({ on: false, kind: "mine", x: 0, z: 0, t: 0, life: 0, r: 0, dmg: 0 });
    for (let i = 0; i < 40; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    this.car = new Car(this.specFor("sedan"));
    this.coins = opts.coins; this.hearts = Math.max(1, Math.min(opts.hearts, heartsMax(this.up("hearts")))); this.gunDef = gunOf(opts.gun);
    this.pw = Object.fromEntries(POWERS.map((p) => [p.id, 0])) as Record<PowerId, number>;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKeyUp); window.addEventListener("blur", this.onBlur);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    const lf = getComputedStyle(host).getPropertyValue("--font-lilita").trim(); if (lf) this.font = lf + ", system-ui, sans-serif";
    if (process.env.NODE_ENV !== "production") (window as unknown as { __valet: Game }).__valet = this;
  }

  // ---------------------------------------------------------------- setup helpers
  private up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get heartCap() { return heartsMax(this.up("hearts")); }
  private rand() { this.seed = (Math.imul(this.seed ^ (this.seed >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; this.seed ^= this.seed >>> 13; return (this.seed >>> 0) / 4294967296; }
  private specFor(body: Body, upgraded = true): Spec {
    const d = carOf(body), e = upgraded ? this.up("engine") : 0, g = upgraded ? this.up("grip") : 0, a = upgraded ? this.up("armor") : 0;
    return { len: d.len, wid: d.wid, top: d.top * (1 + 0.035 * e), accel: d.accel * (1 + 0.05 * e), grip: d.grip * (1 + 0.05 * g), hp: d.hp * (1 + 0.1 * a), mass: 0.8 + d.hp / 200 };
  }
  private emit(e: GameEvent) {
    if (this.quiet && (e.type === "stage" || e.type === "job" || e.type === "boss")) { if (e.type === "stage") this.held = []; this.held.push(e); return; }
    this.opts.onEvent(e);
  }
  setLoadout(o: { gun: GunId; bomb: BombId; bombs: Record<BombId, number>; powers: Record<PowerId, number>; upgrades: Record<UpgradeId, number> }) {
    const gunChanged = o.gun !== this.opts.gun;
    this.opts.gun = o.gun; this.opts.bomb = o.bomb; this.opts.bombs = o.bombs; this.opts.powers = o.powers; this.opts.upgrades = o.upgrades;
    this.gunDef = gunOf(o.gun);
    if (gunChanged && this.rig) this.rig.setGun(o.gun);
  }
  setCoins(n: number) { this.coins = n; }
  setHearts(n: number) { this.hearts = n; }
  private addCoins(n: number) { if (n <= 0) return; this.coins += n; this.opts.onCoins(this.coins); this.totals.coins = (this.totals.coins ?? 0) + n; }
  private tally(k: keyof Totals, n = 1) { this.totals[k] = (this.totals[k] ?? 0) + n; }
  private flushTotals() { if (Object.keys(this.totals).length) { this.opts.onTotals(this.totals); this.totals = {}; } }
  /** the height of the ground: sidewalks and blocks sit on a slab */
  groundY(x: number, z: number) { const u = x - R / 2, v = z - R / 2, i = Math.floor(u / P), j = Math.floor(v / P); return u - i * P < BLK && v - j * P < BLK ? SLAB : 0; }
  private pan(x: number, z: number) { const yx = Math.sin(this.camYaw), yz = Math.cos(this.camYaw), dx = x - this.cam.x, dz = z - this.cam.z; return clamp((dx * -yz + dz * yx) / 18, -1, 1); }
  private pop(x: number, y: number, z: number, text: string, color: string, big = false) {
    for (const p of this.pops) if (!p.on) { p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; return; }
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.clearInput(); this.sound.off(); }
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
    const a = this.w / this.h; this.camera.aspect = a; this.fovBase = a < 1 ? 58 + clamp((1 - a) / 0.5, 0, 1) * 8 : 52; this.camera.fov = this.fovBase; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(2, pixelRatioFor(this.quality) * 1.1);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
    POINT_SCALE.value = (this.h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
  }

  // ---------------------------------------------------------------- input
  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
    const k = e.key.toLowerCase(); this.keys.add(k);
    if (k === " " || k.startsWith("arrow")) e.preventDefault();
    if (e.repeat) return;
    if (k === "b" || k === "x") this.dropBomb();
    else if (k === "c" || k === "v") this.toggleCam();
    else if (k === "e" || k === "enter" || k === "f") this.enter();
    else if (k === "r") this.usePower("repair");
    else if (/^[1-8]$/.test(k)) this.usePower(POWERS[Number(k) - 1].id);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };
  private onBlur = () => this.clearInput();
  private clearInput() { this.keys.clear(); for (const k of Object.keys(this.pad) as (keyof typeof this.pad)[]) this.pad[k] = false; this.stick.x = this.stick.y = 0; }
  setPad(k: keyof Game["pad"], on: boolean) { this.pad[k] = on; }
  setStick(x: number, y: number) { this.stick.x = x; this.stick.y = y; }
  toggleCam() { this.camTop = !this.camTop; sfx("tap"); }
  private readInput(dt: number) {
    const k = this.keys, p = this.pad;
    const up = k.has("w") || k.has("arrowup") || p.gas, down = k.has("s") || k.has("arrowdown") || p.brake;
    const left = k.has("a") || k.has("arrowleft") || p.left, right = k.has("d") || k.has("arrowright") || p.right;
    this.inGas = (up ? 1 : 0) - (down ? 1 : 0);
    const want = (left ? 1 : 0) - (right ? 1 : 0);
    // the wheel eases in (so a tap is a small correction for tight bays) and springs back
    const rate = want === 0 ? 7 : this.steerIn !== 0 && Math.sign(want) !== Math.sign(this.steerIn) ? 10 : 3.4;
    this.steerIn += clamp(want - this.steerIn, -rate * dt, rate * dt);
    this.inHand = k.has(" ") || p.hand; this.inNitro = k.has("shift") || p.nitro;
    // on foot: keys or the stick, turned to the camera
    let mx = this.stick.x, my = this.stick.y;
    if (left) mx -= 1; if (right) mx += 1; if (up) my += 1; if (down) my -= 1;
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    this.mvX = fx * my - fz * mx; this.mvZ = fz * my + fx * mx;
  }

  // ---------------------------------------------------------------- stages and jobs
  /** the home screen: build the stage, set up the job, hold its banners until play() */
  attract(stage: number, job: number) {
    this.quiet = true; this.held = [];
    if (!this.map || this.stage !== stage) this.loadStage(stage);
    else this.emit({ type: "stage", label: this.plan.label, name: this.plan.name, land: this.plan.land.name, twist: this.plan.twist, n: this.stage });
    this.startJob(Math.min(job, this.plan.jobs.length - 1), "none");
    this.setMode("attract");
  }
  play() {
    this.quiet = false; const h = this.held; this.held = [];
    for (const e of h) this.opts.onEvent(e);
    this.beginIntro(2.8); sfx("travel");
  }
  restartJob() { if (this.mode === "stageclear") return; this.restoreTaken(); this.startJob(this.jobI, "short"); }
  private setMode(m: Mode) { this.mode = m; this.modeT = 0; }
  private beginIntro(dur: number) { this.from.copy(this.cam); this.fromLook.copy(this.look); this.introDur = dur; this.setMode("intro"); }

  private loadStage(n: number) {
    this.clearJob();
    for (const k of this.kept) k.rig.dispose(); this.kept.length = 0; this.taken = -1;
    for (const tr of this.traffic) tr.rig.dispose(); this.traffic.length = 0;
    if (this.view) { this.view.group.removeFromParent(); this.view.dispose(); this.view = null; }
    if (this.scen) { this.scen.group.removeFromParent(); this.scen.dispose(); this.scen = null; }
    this.stage = n; this.plan = stagePlan(n); this.seed = this.plan.seed * 977 + 3;
    const L = this.plan.land, wet = this.plan.weather === "rain";
    this.night = L.night;
    this.map = buildCity(L, this.plan.nx, this.plan.nz, this.plan.seed);
    this.view = buildCityView(this.map, this.lite, wet); this.scene.add(this.view.group);
    this.scen = buildScenery(L, this.map, this.lite); this.scene.add(this.scen.group);
    this.scene.background = new THREE.Color(L.fog);
    this.fog.color.set(L.fog); this.fog.near = 45; this.fog.far = L.fogFar * (this.plan.weather === "fog" ? 0.72 : 1.05);
    this.hemi.color.set(L.hemiSky); this.hemi.groundColor.set(L.hemiGround); this.hemi.intensity = L.hemiInt * (L.night ? 2.05 : 1.1);
    this.key.color.set(L.key); this.key.intensity = L.keyInt * (L.night ? 1.9 : 1.9);
    this.renderer.toneMappingExposure = L.night ? 1.36 : 1.05;
    this.weather.set(this.plan.weather, (this.map.x0 + this.map.x1) / 2, (this.map.z0 + this.map.z1) / 2);
    this.skids.clear(); this.puffs.clear(); this.glows.clear(); this.sparks.clear(); this.debris.clear(); this.rings.clear(); this.streaks.clear();
    this.spawnTraffic();
    this.emit({ type: "stage", label: this.plan.label, name: this.plan.name, land: L.name, twist: this.plan.twist, n });
  }

  private clearJob() {
    for (const f of this.foes) f.rig.dispose(); this.foes.length = 0;
    for (const g of this.guards) g.rig.dispose(); this.guards.length = 0;
    if (this.boss) { this.boss.rig.dispose(); this.boss = null; }
    for (const s of this.shots) s.on = false; for (const m of this.mines) m.on = false; for (const s of this.smokes) s.t = 0;
    this.markers.hideBay(); this.markers.hideKey(); this.markers.clearRoute(); this.markers.arrow.visible = false;
    if (this.rig) { this.rig.dispose(); this.rig = null; }
    this.blind = 0; this.aim = NaN;
  }
  private restoreTaken() {
    if (this.taken < 0 || !this.map || !this.view) return;
    const pc = this.map.parked[this.taken]; pc.on = true; this.view.setParked(this.taken, true); this.map.world.solids[pc.solid].on = true; this.map.bays[pc.bay].car = this.taken;
    this.taken = -1;
  }

  private startJob(i: number, intro: "full" | "short" | "none") {
    this.clearJob();
    this.jobI = i; const j = (this.job = this.plan.jobs[i]);
    this.done = 0; this.wrecks = 0; this.need = j.mission === "getaway" ? j.chasers : 0; this.dmgTaken = 0; this.alert = 0; this.parkT = 0;
    this.bayOn = false; this.bay = null; this.timer = -1; this.gangOut = false; this.revHint = false; this.hostile = false; this.spotted = false;
    this.nitro = Math.max(this.nitro, 0.6);
    this.setupCar(j.car, PAINTS[j.paint % PAINTS.length]);
    const fromLot = j.mission === "heist" || (this.stage > 3 && (j.mission === "park" || j.mission === "rush" || j.mission === "getaway" || j.mission === "sneak") && this.rand() < 0.4);
    if (!(fromLot && this.takeParked(j.mission === "heist"))) this.placeOnRoad(false);
    this.startX = this.car.x; this.startZ = this.car.z;
    if (j.mission !== "boss") {
      this.pickBay(this.car.x, this.car.z, j.far);
      this.bayOn = this.need === 0;
      if (!this.bayOn) this.markers.setColor("#8A8A9A");
    }
    if (j.mission === "rush") {
      this.routeLen = route(this.car.x, this.car.z, this.bx, this.bz, this.map!.nx, this.map!.nz, this.routePts);
      this.timer = Math.round(10 + (this.routeLen / 8.5) * (1.25 - 0.3 * this.plan.d));
    }
    if (j.patrols) this.spawnWatch(j.patrols);
    if (j.guards) this.spawnGuards(j.guards);
    if (j.boss) this.spawnBoss(j.boss);
    this.onFoot = true; this.rook.group.visible = true; this.rook.group.scale.setScalar(1);
    this.camYaw = Math.atan2(this.car.x - this.rx, this.car.z - this.rz);
    this.opts.onCheckpoint(this.stage, i);
    this.emit({ type: "job", i, n: this.plan.jobs.length, mission: j.mission, name: j.name, car: carOf(this.carBody).name, boss: j.boss?.name ?? "", reverse: j.reverse, parallel: j.parallel, cars: j.cars });
    if (intro !== "none") this.beginIntro(intro === "full" ? 2.8 : 1.7);
    this.routeT = 0;
  }

  private setupCar(body: Body, paint: string) {
    if (this.rig) { this.rig.dispose(); this.rig = null; }
    this.carBody = body; this.carPaint = paint;
    this.car.setSpec(this.specFor(body)); this.car.boost = 1; this.car.gripMul = 1; this.car.stunned = 0; this.car.input.gas = 0; this.car.input.steer = 0; this.car.input.hand = false;
    this.rig = new CarRig(body, paint, "player", this.lite, this.night, this.opts.gun);
    this.scene.add(this.rig.group);
  }

  /** the job car waits on a street, Rook on the sidewalk next to it */
  private placeOnRoad(far: boolean, nearX = 0, nearZ = 0) {
    const m = this.map!, w = m.world;
    for (let tries = 0; tries < 60; tries++) {
      const vert = this.rand() < 0.5, i = Math.floor(this.rand() * ((vert ? m.nx : m.nz) + 1)), seg = Math.floor(this.rand() * (vert ? m.nz : m.nx));
      const t = seg * P + R / 2 + 7 + this.rand() * (BLK - 14), dir = this.rand() < 0.5 ? 1 : -1;
      const x = vert ? i * P + (dir > 0 ? -3 : 3) : t, z = vert ? t : i * P + (dir > 0 ? 3 : -3), a = vert ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (far) { const d = Math.hypot(x - nearX, z - nearZ); if (d < 24 || d > 48) continue; }
      if (w.hitBox(x, z, Math.cos(a), Math.sin(a), this.car.hw + 0.3, this.car.hl + 0.6, C1)) continue;
      if (this.traffic.some((tr) => Math.hypot(tr.x - x, tr.z - z) < 9)) continue;
      // Rook on the sidewalk on the curb side
      const rx = -Math.cos(a), rz = Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
      let ok = false, px = 0, pz = 0;
      for (const back of [3, 1, 5, -1, 7]) { px = x + rx * 4.6 - fx * back; pz = z + rz * 4.6 - fz * back; if (!w.blocked(px, pz, 0.45)) { ok = true; break; } }
      if (!ok) continue;
      if (far) { this.rx = x + rx * 4.6; this.rz = z + rz * 4.6; return true; }
      this.car.place(x, z, a); this.rx = px; this.rz = pz; this.ra = Math.atan2(x - px, z - pz);
      return true;
    }
    // fallback: the first crossing
    if (!far) { this.car.place(P, R / 2 + 10, 0); this.rx = P - 7.5; this.rz = R / 2 + 8; }
    return false;
  }
  /** the job car is one of the parked cars (a heist: Rook starts down the street, guards around the car) */
  private takeParked(heist: boolean): boolean {
    const m = this.map!, v = this.view!;
    const opts: number[] = [];
    m.parked.forEach((p, k) => { const b = m.bays[p.bay]; if (p.on && (b.kind === "lot" || b.kind === "garage") && !m.blocks[b.block].outer) opts.push(k); });
    if (!opts.length) return false;
    const k = opts[Math.floor(this.rand() * opts.length)], pc = m.parked[k], b = m.bays[pc.bay];
    pc.on = false; v.setParked(k, false); m.world.solids[pc.solid].on = false; this.taken = k; b.car = -1;
    if (CARS.some((c) => c.id === pc.body)) this.setupCar(pc.body, pc.paint);
    this.car.place(pc.x, pc.z, pc.a);
    if (heist) { this.placeOnRoad(true, pc.x, pc.z); }
    else {
      const ix = Math.sin(b.a), iz = Math.cos(b.a);
      this.rx = b.x - ix * (b.hl + 2.6); this.rz = b.z - iz * (b.hl + 2.6);
      if (m.world.blocked(this.rx, this.rz, 0.45)) { this.rx = b.x - ix * (b.hl + 4); this.rz = b.z - iz * (b.hl + 4); }
    }
    this.ra = Math.atan2(pc.x - this.rx, pc.z - this.rz);
    return true;
  }

  private pickBay(fx: number, fz: number, far: number): boolean {
    const m = this.map!, j = this.job, cd = carOf(this.carBody);
    let best: Bay | null = null, bs = 1e9;
    for (const b of m.bays) {
      if (b.car >= 0 || b.kind === "boss" || m.blocks[b.block]?.outer) continue;
      if (j.mission === "squeeze" && j.parallel !== (b.kind === "curb")) continue;
      if (j.reverse && b.kind === "curb") continue;
      if (cd.wid / 2 > b.hw + 0.05 || (b.kind === "garage" && cd.len / 2 > b.hl + 0.3)) continue;
      const d = Math.hypot(b.x - fx, b.z - fz); if (d < 16) continue;
      let s = Math.abs(d - far) + this.rand() * 26;
      if (j.mission === "squeeze" && b.kind !== "curb") s -= 28 * this.neighbours(b);
      if (s < bs) { bs = s; best = b; }
    }
    if (!best) return false;
    this.setBay(best); return true;
  }
  private neighbours(b: Bay) {
    let n = 0; for (const o of this.map!.bays) if (o !== b && o.car >= 0 && Math.abs(Math.sin(o.a - b.a)) < 0.1 && Math.hypot(o.x - b.x, o.z - b.z) < 3.6) n++;
    return n;
  }
  private setBay(b: Bay) {
    this.bay = b; const cd = carOf(this.carBody), j = this.job, sq = j.mission === "squeeze";
    this.bx = b.x; this.bz = b.z; this.ba = b.a; this.by = this.groundY(b.x, b.z);
    this.bhw = sq ? Math.min(b.hw + 0.1, cd.wid / 2 + j.room) : Math.max(b.hw, cd.wid / 2 + 0.3);
    this.bhl = sq ? Math.min(b.hl + 0.3, cd.len / 2 + j.room * 1.8 + 0.1) : Math.max(b.hl + 0.25, cd.len / 2 + 0.45);
    this.bhw = Math.max(this.bhw, cd.wid / 2 + 0.1); this.bhl = Math.max(this.bhl, cd.len / 2 + 0.12);
    this.markers.showBay(b.x, b.z, b.a, this.bhw, this.bhl, this.by + 0.03, j.reverse);
    this.markers.setColor(MISSION[j.mission].col);
    this.routeT = 0;
  }

  // ---------------------------------------------------------------- spawning
  private spawnTraffic() {
    const m = this.map!; if (!m.loops.length) return;
    const n = Math.min(this.lite ? 6 : this.phone ? 9 : 15, Math.round(m.loops.length * 1.1));
    for (let k = 0; k < n; k++) {
      const loop = m.loops[k % m.loops.length], body = TRAFFIC_BODIES[k % TRAFFIC_BODIES.length], d = carOf(body);
      const paint = body === "taxi" ? "#F2C83A" : PAINTS[Math.floor(this.rand() * PAINTS.length)];
      const rig = new TrafficRig(body, paint, this.lite, this.trafficTrim); this.scene.add(rig.group);
      const per = loopLength(loop);
      this.traffic.push({ rig, loop, s: this.rand() * per, per, v: 0, top: 5.5 + this.rand() * 3, x: 0, z: 0, a: 0, hw: d.wid / 2, hl: d.len / 2, wait: 0, y: 0, stall: 0 });
    }
  }
  private spawnWatch(n: number) {
    const m = this.map!, mx = this.bay ? (this.car.x + this.bx) / 2 : this.car.x, mz = this.bay ? (this.car.z + this.bz) / 2 : this.car.z;
    const near = m.loops.filter((l) => Math.hypot((l.x0 + l.x1) / 2 - mx, (l.z0 + l.z1) / 2 - mz) < 80);
    const pool = near.length ? near : m.loops;
    for (let k = 0; k < n; k++) {
      const loop = pool[(k + Math.floor(this.rand() * pool.length)) % pool.length], body: Body = (["sedan", "suv", "muscle", "coupe"] as Body[])[k % 4];
      const car = new Car({ ...this.specFor(body, false), top: 21 });
      const rig = new CarRig(body, "#1E2640", "watch", this.lite, this.night); this.scene.add(rig.group);
      const per = loopLength(loop);
      let s = this.rand() * per;
      for (let q = 0; q < 8; q++) { loopPoint(loop, s, LP1); if (Math.hypot(LP1.x - this.car.x, LP1.z - this.car.z) > 22) break; s += per / 8; }
      const hp = Math.round(70 + 30 * this.job.tough);
      this.foes.push({ kind: "watch", car, rig, hp, maxHp: hp, alive: true, dead: 0, fireT: 1.5, ph: this.rand() * 6, loop, s, per, v: 0, hostile: false, stun: 0, sees: false, oil: 0, spike: 0, route: [], routeT: 0, stuck: 0, y: 0 });
      this.kinematic(this.foes[this.foes.length - 1], 0.016);
    }
  }
  private spawnGang(x: number, z: number) {
    const body = GANG_BODIES[Math.floor(this.rand() * GANG_BODIES.length)], car = new Car({ ...this.specFor(body, false), top: carOf(body).top * 0.92 + 2 });
    const rig = new CarRig(body, GANG_PAINT[Math.floor(this.rand() * GANG_PAINT.length)], "gang", this.lite, this.night, "smg"); this.scene.add(rig.group);
    car.place(x, z, Math.atan2(this.car.x - x, this.car.z - z));
    const hp = Math.round(45 + 35 * this.job.tough);
    this.foes.push({ kind: "gang", car, rig, hp, maxHp: hp, alive: true, dead: 0, fireT: 1.5 + this.rand(), ph: 0, loop: null, s: 0, per: 0, v: 0, hostile: true, stun: 0, sees: false, oil: 0, spike: 0, route: [], routeT: 0, stuck: 0, y: 0 });
  }
  /** a crossing 45-80 m away, out of sight if we can */
  private spawnGangAway(n: number) {
    const m = this.map!, c = this.car;
    const nodes: [number, number, number][] = [];
    for (let j = 0; j <= m.nz; j++) for (let i = 0; i <= m.nx; i++) { const x = i * P, z = j * P, d = Math.hypot(x - c.x, z - c.z); if (d > 38 && d < 95) nodes.push([x, z, d + (m.world.sight(c.x, c.z, x, z) ? 30 : 0) + this.rand() * 25]); }
    nodes.sort((a, b) => a[2] - b[2]);
    for (let k = 0; k < n; k++) { const nd = nodes[k % Math.max(1, nodes.length)] ?? [c.x + 50, c.z, 0]; this.spawnGang(nd[0] + (k >= nodes.length ? 6 : 0), nd[1] + (Math.floor(k / Math.max(1, nodes.length)) * 7)); }
  }
  private spawnGuards(n: number) {
    const w = this.map!.world, c = this.car;
    for (let k = 0; k < n; k++) {
      const base = (k / n) * Math.PI * 2 + this.rand(), pts: [number, number][] = [];
      for (let q = 0; q < 3; q++) {
        for (let tries = 0; tries < 10; tries++) { const a = base + q * 2.1 + (this.rand() - 0.5) * 0.8, r = 6 + this.rand() * 7, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; if (!w.blocked(x, z, 0.6)) { pts.push([x, z]); break; } }
      }
      if (pts.length < 2) continue;
      const rig = new PersonRig("guard"); this.scene.add(rig.group);
      this.guards.push({ rig, x: pts[0][0], z: pts[0][1], a: 0, look: 0, ph: this.rand() * 6, pts, k: 1, wait: this.rand(), down: 0, sees: false });
    }
  }
  private spawnBoss(def: BossDef) {
    const m = this.map!, c = this.car;
    let bx = c.x + 40, bz = c.z, best = 1e9;
    for (let j = 0; j <= m.nz; j++) for (let i = 0; i <= m.nx; i++) { const x = i * P, z = j * P, d = Math.hypot(x - c.x, z - c.z), s = Math.abs(d - 46) + (i === 0 || j === 0 || i === m.nx || j === m.nz ? 20 : 0) + this.rand() * 10; if (s < best) { best = s; bx = x; bz = z; } }
    const car = new Car({ len: def.len, wid: def.wid, top: def.speed, accel: 7, grip: 6, hp: def.hp, mass: 6 });
    car.place(bx, bz, Math.atan2(c.x - bx, c.z - bz));
    const rig = new BossRig(def.kind, def.len, def.wid); this.scene.add(rig.group);
    this.boss = { def, car, rig, hp: def.hp, maxHp: def.hp, alive: true, atk: "", atkT: 0, next: 2.4, i: 0, fired: 0, hurt: 0, dead: 0, stun: 0, stuck: 0, aim: 0, tx: 0, tz: 0 };
    rig.sync(bx, bz, car.a, this.t, 0.016, car.a, 0);
  }

  // ---------------------------------------------------------------- the frame
  frame(dt0: number) {
    if (!this.map) return;
    if (this.slowT > 0) { this.slowT -= dt0; this.slow += (0.32 - this.slow) * lerpK(10, dt0); } else this.slow += (1 - this.slow) * lerpK(4, dt0);
    const dt = dt0 * this.slow * (this.pw.slowmo > 0 && this.mode === "drive" ? 0.55 : 1);
    this.t += dt; this.modeT += dt0;
    this.readInput(dt0);
    for (const k of Object.keys(this.pw) as PowerId[]) if (this.pw[k] > 0) this.pw[k] = Math.max(0, this.pw[k] - dt0);
    if (this.blind > 0) this.blind -= dt;
    const live = this.mode === "walk" || this.mode === "enter" || this.mode === "drive";
    switch (this.mode) {
      case "attract": this.idleRook(dt); break;
      case "intro": this.idleRook(dt); if (this.modeT >= this.introDur) { this.setMode("walk"); this.camYaw = Math.atan2(this.car.x - this.rx, this.car.z - this.rz); } break;
      case "walk": this.walk(dt); break;
      case "enter": this.enterAnim(dt); break;
      case "drive": this.drive(dt); break;
      case "bossintro": if (this.modeT > 2.8) this.setMode("drive"); break;
      case "parked": this.parkedAnim(dt); if (this.modeT > 2.3) this.afterPark(); break;
      case "fail": this.failAnim(dt); if (this.modeT > 2.6) this.afterFail(); break;
      case "stageclear": this.fireworks(dt); if (this.modeT > 3.8) { this.loadStage(this.stage + 1); this.startJob(0, "full"); } break;
    }
    if (this.mode !== "drive" && this.rig) { this.car.input.gas = 0; this.rig.sync(this.car, dt, this.carY, false, this.aim); }
    this.updateFoes(dt, live);
    this.updateGuards(dt, live && this.onFoot);
    this.updateBoss(dt);
    if (live) this.detection(dt);
    this.updateTraffic(dt);
    this.updateShots(dt); this.updateMines(dt); this.updateSmoke(dt);
    this.updateMarkers(dt);
    this.puffs.update(dt); this.glows.update(dt); this.sparks.update(dt); this.debris.update(dt); this.streaks.update(dt); this.skids.update(dt);
    this.updateCamera(dt0);
    this.rings.update(dt, this.camera);
    this.view!.update(this.t, dt); this.scen!.update(dt, this.t, this.camera);
    this.weather.update(dt, this.t, this.camera.position.x, this.camera.position.z);
    // the key light and its shadow follow the action
    const kd = this.scen!.keyDir, fx = this.onFoot ? this.rx : this.car.x, fz = this.onFoot ? this.rz : this.car.z;
    this.key.target.position.set(fx, 0, fz); this.key.position.set(fx + kd.x * 80, kd.y * 80, fz + kd.z * 80);
    this.carSound();
    this.drawOverlay(dt0);
    this.hud(dt0);
  }

  // ---------------------------------------------------------------- on foot
  private idleRook(dt: number) {
    const r = this.rook;
    if (!this.onFoot) { r.group.visible = false; return; }
    r.group.visible = true; r.group.position.set(this.rx, this.groundY(this.rx, this.rz), this.rz); r.group.rotation.y = this.ra; r.animate(dt, 0);
    r.p.armR.rotation.x = -0.4 + Math.sin(this.t * 2.2) * 0.15;
  }
  private walk(dt: number) {
    const w = this.map!.world, c = this.car;
    let mx = this.mvX, mz = this.mvZ;
    if (this.bot) { const dx = c.x - this.rx, dz = c.z - this.rz, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; }
    const l = Math.hypot(mx, mz), sp = l > 0.08 ? Math.min(1, l) * 5.2 : 0;
    if (sp > 0) {
      this.rx += (mx / l) * sp * dt; this.rz += (mz / l) * sp * dt;
      this.ra += angTo(this.ra, Math.atan2(mx, mz)) * lerpK(14, dt);
      this.stepT -= dt; if (this.stepT <= 0) { this.stepT = 0.31; sfx("step", { rate: 0.9 + Math.random() * 0.2, gap: 0.2 }); }
    }
    this.rookSp += (sp - this.rookSp) * lerpK(10, dt);
    for (let it = 0; it < 3; it++) { if (!w.hitCircle(this.rx, this.rz, 0.35, C1)) break; this.rx += C1.nx * C1.depth; this.rz += C1.nz * C1.depth; }
    if (boxCircle(c.x, c.z, Math.cos(c.a), Math.sin(c.a), c.hw, c.hl, this.rx, this.rz, 0.35, C1)) { this.rx -= C1.nx * C1.depth; this.rz -= C1.nz * C1.depth; }
    const m = this.map!; this.rx = clamp(this.rx, m.x0, m.x1); this.rz = clamp(this.rz, m.z0, m.z1);
    const r = this.rook; r.group.visible = true; r.group.position.set(this.rx, this.groundY(this.rx, this.rz), this.rz); r.group.rotation.y = this.ra; r.animate(dt, this.rookSp);
    // close enough: hop in
    if (boxCircle(c.x, c.z, Math.cos(c.a), Math.sin(c.a), c.hw, c.hl, this.rx, this.rz, 1.25, C1)) this.enter();
  }
  /** get in the job car (the button, E, or just walking up to it) */
  enter() {
    if (this.mode !== "walk" || !this.onFoot) return;
    const c = this.car;
    if (!boxCircle(c.x, c.z, Math.cos(c.a), Math.sin(c.a), c.hw, c.hl, this.rx, this.rz, 2.2, C1)) return;
    this.setMode("enter"); this.from.set(this.rx, 0, this.rz);
  }
  private enterAnim(dt: number) {
    const c = this.car, rx = Math.cos(c.a), rz = -Math.sin(c.a), t = Math.min(1, this.modeT / 0.55);
    const dx = c.x + rx * (c.hw + 0.45) + Math.sin(c.a) * 0.4, dz = c.z + rz * (c.hw + 0.45) + Math.cos(c.a) * 0.4;
    this.rx = this.from.x + (dx - this.from.x) * ease(t); this.rz = this.from.z + (dz - this.from.z) * ease(t);
    this.ra += angTo(this.ra, c.a + Math.PI / 2 + Math.PI) * lerpK(12, dt);
    const r = this.rook; r.group.position.set(this.rx, this.groundY(this.rx, this.rz), this.rz); r.group.rotation.y = this.ra; r.animate(dt, t < 1 ? 3 : 0);
    if (this.modeT > 0.25 && this.modeT - dt <= 0.25) sfx("door");
    r.group.scale.setScalar(t < 0.75 ? 1 : Math.max(0.01, 1 - (t - 0.75) * 4));
    if (this.modeT >= 0.6) {
      this.onFoot = false; r.group.visible = false; r.group.scale.setScalar(1);
      sfx("ignition"); this.glows.spawn(c.x, 1, c.z, 0, 0, 0, 0.3, 3, COL.white, { alpha: 0.4 });
      if (this.job.mission === "getaway" && !this.gangOut) { this.gangOut = true; this.spawnGangAway(this.job.chasers); sfx("gang_horn", { delay: 0.5 }); this.emit({ type: "toast", text: `${this.job.chasers} Crusher rides incoming!`, tone: "bad" }); }
      if (this.boss && this.boss.alive && this.job.mission === "boss") { this.setMode("bossintro"); this.from.copy(this.cam); sfx("boss"); this.emit({ type: "boss", name: this.boss.def.name, title: this.boss.def.title }); }
      else this.setMode("drive");
    }
  }

  // ---------------------------------------------------------------- driving
  private drive(dt: number) {
    const c = this.car, m = this.map!, w = m.world, inp = c.input;
    if (this.bot) this.botDrive(); else { inp.gas = this.inGas; inp.steer = this.steerIn; inp.hand = this.inHand; }
    const want = (this.inNitro || this.botNitro) && inp.gas > 0.1 && this.nitro > 0.03;
    if (want && !this.nitroOn) { sfx("nitro"); this.fovKick = 9; }
    this.nitroOn = want;
    const cap = 1 + 0.1 * this.up("nitro");
    if (this.nitroOn) { this.nitro = Math.max(0, this.nitro - (dt * 0.32) / cap); this.shake = Math.max(this.shake, 0.06); }
    else this.nitro = Math.min(1, this.nitro + dt * (0.04 + 0.012 * this.up("nitro")));
    c.boost = this.nitroOn ? 1.42 : 1;
    for (const f of this.foes) if (f.alive && (f.kind === "gang" || f.hostile)) this.foeAI(f, dt);
    if (this.boss && this.boss.alive) this.bossAI(dt);
    const n = Math.max(1, Math.ceil(dt * 60 - 0.01)), h = dt / n;
    for (let s = 0; s < n; s++) {
      const im = c.step(h, w);
      if (im.hit) this.hitWorld(im);
      for (const f of this.foes) {
        if (!f.alive) continue;
        if (f.kind === "watch" && !f.hostile) { if (this.bumpBox(c, f.car.x, f.car.z, f.car.a, f.car.hw, f.car.hl)) { f.v = 0; if (this.sneaky) this.alert = Math.min(1, this.alert + 0.5); else this.goHostile(); } continue; }
        f.car.step(h, w);
        const p = carCar(c, f.car, 0.35); if (p > 2) this.ram(f, p);
      }
      const b = this.boss;
      if (b && b.alive) { b.car.step(h, b.rig.m.fly ? null : w); if (!b.rig.m.fly) { const p = carCar(c, b.car, 0.25); if (p > 2) this.ramBoss(p); } }
      for (const tr of this.traffic) {
        if (this.bumpBox(c, tr.x, tr.z, tr.a, tr.hw, tr.hl)) { tr.wait = 1.8; sfx("horn", { gap: 1.4, pan: this.pan(tr.x, tr.z) }); }
        for (const f of this.foes) if (f.alive && (f.kind === "gang" || f.hostile)) if (this.bumpBox(f.car, tr.x, tr.z, tr.a, tr.hw, tr.hl, false)) tr.wait = 1.6;
      }
      if (b && b.alive && !b.rig.m.fly) for (const tr of this.traffic) this.bumpBox(b.car, tr.x, tr.z, tr.a, tr.hw, tr.hl, false);
    }
    this.carY += (this.groundY(c.x, c.z) - this.carY) * lerpK(16, dt);
    this.rig?.sync(c, dt, this.carY, this.nitroOn, this.aim);
    this.gun(dt);
    this.pickups(dt);
    this.driveFx(dt);
    // the clock
    if (this.timer >= 0) {
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer < 6 && this.timer > 0) { this.tickT -= dt; if (this.tickT <= 0) { this.tickT = 1; sfx("tick"); } }
      if (this.timer <= 0) { this.fail("time"); return; }
    }
    this.checkPark(dt);
  }
  private get sneaky() { return this.job.mission === "sneak" || this.job.mission === "heist"; }
  /** a car against a car that doesn't budge (traffic, a patrol on its round): push it out; true when they touched */
  private bumpBox(car: Car, x: number, z: number, a: number, hw: number, hl: number, isPlayer = true): boolean {
    if ((car.x - x) ** 2 + (car.z - z) ** 2 > (car.hl + hl + 1) ** 2) return false;
    if (!boxBox(car.x, car.z, Math.cos(car.a), Math.sin(car.a), car.hw, car.hl, x, z, Math.cos(a), Math.sin(a), hw, hl, C1)) return false;
    const vn = -(car.vx * C1.nx + car.vz * C1.nz);
    car.resolve(C1.nx, C1.nz, C1.depth, 0.3, -1);
    if (isPlayer && vn > 3) { this.hurt((vn - 3) * 2); this.sparks.burst(car.x - C1.nx * car.hw, 0.7, car.z - C1.nz * car.hw, 8, 4, 0.4, 0.3, COL.spark, { grav: 9 }); sfx(vn > 8 ? "crash" : "bump", { pan: this.pan(x, z) }); this.shake = Math.max(this.shake, Math.min(0.5, vn * 0.05)); }
    return true;
  }
  private hitWorld(im: Impact) {
    const p = im.power; if (p < 1.5) return;
    const s = this.map!.world.solids[im.solid], tag = s ? s.tag : 0, pan = this.pan(im.x, im.z);
    if (p > 3) { this.sparks.burst(im.x, 0.6, im.z, Math.min(16, Math.round(p * 1.5)), 4, 0.4, 0.3, COL.spark, { grav: 9 }); this.shake = Math.max(this.shake, Math.min(0.6, p * 0.05)); }
    if (p > 9) { sfx("crash", { pan }); this.debris.burst(0, im.x, 0.8, im.z, 6, 4, COL.ice, 0.6); } else if (p > 4) sfx("bump", { pan }); else sfx("scrape", { gap: 0.3, pan });
    if (tag === 1) { sfx("alarm", { gap: 3, pan }); if (this.sneaky) this.alert = Math.min(1, this.alert + (p > 4 ? 0.25 : 0.1)); }
    if (tag === 2 && s && s.ref >= 0 && this.map!.props[s.ref]?.kind === "cone") sfx("cone", { pan });
    if (p > 3.5) this.hurt((p - 3.5) * 2.3);
  }
  private ram(f: Foe, p: number) {
    const c = this.car;
    this.hitFoe(f, p * 3.4);
    if (f.kind === "gang") this.hurt(Math.max(0, p - 3) * 1.1);
    this.sparks.burst((c.x + f.car.x) / 2, 0.8, (c.z + f.car.z) / 2, 10, 5, 0.4, 0.3, COL.spark, { grav: 9 });
    sfx(p > 8 ? "crash" : "bump", { pan: this.pan(f.car.x, f.car.z) }); this.shake = Math.max(this.shake, Math.min(0.6, p * 0.05));
  }
  private ramBoss(p: number) {
    const b = this.boss!; this.hitBoss(p * 2.6);
    this.hurt(Math.max(0, p - 2) * 1.6);
    this.sparks.burst((this.car.x + b.car.x) / 2, 1, (this.car.z + b.car.z) / 2, 14, 6, 0.5, 0.35, COL.spark, { grav: 9 });
    sfx("crash", { pan: this.pan(b.car.x, b.car.z) }); this.shake = Math.max(this.shake, 0.5);
  }
  /** you get hurt (the car; on foot nothing hurts you, you only get caught) */
  private hurt(d: number) {
    if ((this.mode !== "drive") || d <= 0 || this.god) return;
    if (this.pw.shield > 0) { this.rings.add(this.car.x, 1, this.car.z, 1.5, 3.4, 0.3, COL.blue); return; }
    d *= 1 - 0.06 * this.up("armor");
    this.car.hp -= d; this.dmgTaken += d;
    if (d > 4) this.pop(this.car.x, 2.6, this.car.z, `-${Math.round(d)}`, "#FF5A5A");
    if (this.car.hp <= 0) this.fail("wrecked");
  }
  private driveFx(dt: number) {
    const c = this.car, s = Math.sin(c.a), co = Math.cos(c.a), sp = c.speed;
    const vs = c.vx * co - c.vz * s, slide = Math.abs(vs) > 2.6 || (c.input.hand && Math.abs(sp) > 6);
    const y = this.carY + 0.03;
    for (const sx of [0, 1]) { const ox = (sx ? 1 : -1) * (c.hw - 0.25); this.skids.mark(sx, c.x - s * (c.hl - 0.7) + co * ox, c.z - co * (c.hl - 0.7) - s * ox, slide, y); }
    if (slide) {
      this.driftT += dt;
      if (Math.random() < 0.5) this.puffs.spawn(c.x - s * c.hl, 0.4, c.z - co * c.hl, (Math.random() - 0.5) * 2, 0.8, (Math.random() - 0.5) * 2, 0.9, 1.4, COL.tyre, { grow: 2.2, drag: 1, alpha: 0.5 });
      if (this.driftT > 0.25) sfx("drift", { gap: 0.9 });
    } else if (this.driftT > 0) {
      if (this.driftT > 1.2) { const bonus = Math.min(20, Math.round(this.driftT * 4)); this.addCoins(bonus); this.score += bonus * 20; this.pop(c.x, 2.4, c.z, `DRIFT +${bonus}`, "#FFD23A", true); sfx("coins"); }
      this.driftT = 0;
    }
    if (this.nitroOn) { for (const sx of [-0.35, 0.35]) this.glows.spawn(c.x - s * (c.hl + 0.4) + co * sx, 0.4 + this.carY, c.z - co * (c.hl + 0.4) - s * sx, -s * 4, 0, -co * 4, 0.18, 0.7, COL.cyan, { grow: -0.5 }); }
    if (sp < -0.5) { this.beepT -= dt; if (this.beepT <= 0) { this.beepT = 0.7; sfx("beep"); } } else this.beepT = 0;
    if (c.hp < c.maxHp * 0.35 && Math.random() < 0.3) this.puffs.spawn(c.x + s * (c.hl - 0.6), 1.1 + this.carY, c.z + co * (c.hl - 0.6), 0, 1.6, 0, 1.2, 1, c.hp < c.maxHp * 0.15 ? COL.soot : COL.smoke, { grow: 2, alpha: 0.6 });
  }
  private carSound() {
    const on = !this.onFoot && (this.mode === "drive" || this.mode === "bossintro" || this.mode === "parked") && this.running;
    const c = this.car, s = Math.sin(c.a), co = Math.cos(c.a), vs = Math.abs(c.vx * co - c.vz * s);
    if (this.sound.update(on && this.mode !== "parked", c.speed / c.spec.top, Math.max(0, c.input.gas), clamp((vs - 2) / 6, 0, 1) + (c.input.hand && Math.abs(c.speed) > 5 ? 0.4 : 0), this.nitroOn, c.spec.mass > 1.4 ? 1 : 0) && c.input.gas > 0.2) sfx("gear", { gap: 0.4 });
  }

  // ---------------------------------------------------------------- parking
  private checkPark(dt: number) {
    if (!this.bayOn || !this.bay) { this.parkT = 0; return; }
    const c = this.car; c.corners(CORN, 0);
    const bc = Math.cos(this.ba), bs = Math.sin(this.ba);
    let inside = true; for (let k = 0; k < 4; k++) if (!inBox(CORN[k * 2], CORN[k * 2 + 1], this.bx, this.bz, bc, bs, this.bhw, this.bhl, 0.02)) { inside = false; break; }
    const slow = Math.abs(c.speed) < 0.9 && c.speedAbs < 1.1;
    const dirOk = !this.job.reverse || Math.sin(c.a) * bs + Math.cos(c.a) * bc < -0.7;
    if (inside && !dirOk && !this.revHint) { this.revHint = true; this.emit({ type: "toast", text: "Back it in: nose pointing out!", tone: "bad" }); }
    if (inside && slow && dirOk) { if (this.parkT === 0) sfx("lock", { rate: 0.8 }); this.parkT += dt; if (this.parkT >= 0.75) this.parked(); }
    else this.parkT = Math.max(0, this.parkT - dt * 3);
  }
  private parked() {
    const c = this.car, j = this.job, m = this.map!;
    c.vx = c.vz = 0; c.input.gas = 0; c.input.steer = 0; this.nitroOn = false;
    const loss = this.dmgTaken / c.maxHp, stars = 3 - (loss > 0.2 ? 1 : 0) - (loss > 0.5 ? 1 : 0);
    const off = Math.hypot(c.x - this.bx, c.z - this.bz), ang = Math.abs(Math.sin(c.a - this.ba));
    const perfect = off < 0.4 && ang < 0.08;
    const more = j.mission === "convoy" && this.done + 1 < j.cars;
    const luck = 1 + 0.1 * this.up("coins"), dbl = this.pw.double > 0 ? 2 : 1;
    const coins = Math.round((j.coins / (j.mission === "convoy" ? Math.max(1, j.cars * 0.6) : 1)) * (0.5 + stars / 6) * (perfect ? 1.5 : 1) * luck * dbl);
    this.addCoins(coins); this.score += stars * 1000 + (perfect ? 1500 : 0); this.tally("parks"); if (perfect) this.tally("perfect");
    sfx(perfect ? "perfect" : "park"); sfx("lock", { delay: 0.25 }); for (let k = 0; k < stars; k++) sfx("star", { delay: 0.35 + k * 0.16, rate: 1 + k * 0.12 });
    const col = new THREE.Color(MISSION[j.mission].col);
    this.rings.add(this.bx, this.by + 0.1, this.bz, 1, 6, 0.6, col, true); this.rings.add(this.bx, this.by + 1, this.bz, 0.5, 4, 0.5, COL.gold);
    this.sparks.burst(this.bx, this.by + 1.5, this.bz, 40, 9, 1.1, 0.4, COL.gold, { grav: 6, up: 1.2 });
    this.glows.burst(this.bx, this.by + 1.5, this.bz, 18, 5, 0.8, 1.4, col, { grav: -1 });
    this.pop(c.x, 3.2, c.z, perfect ? "PERFECT!" : "PARKED!", perfect ? "#FFD23A" : MISSION[j.mission].col, true);
    this.pop(c.x, 2.4, c.z, `+${coins}`, "#FFE27A");
    // the car stays in the bay
    if (this.rig) {
      const r = this.rig; if (r.beams) r.beams.visible = false; if (r.spot) r.spot.visible = false; if (r.under) r.under.visible = false; if (r.turret) r.turret.visible = false;
      const solid = m.world.addBox(c.x, c.z, c.hw, c.hl, c.a, false, 1);
      this.rebuildWorld();
      this.kept.push({ rig: r, solid }); this.rig = null;
      if (this.lite && this.kept.length > 4) { const old = this.kept.shift()!; m.world.solids[old.solid].on = false; old.rig.dispose(); }
    }
    if (this.bay) this.bay.car = 9999;
    this.taken = -1;
    this.markers.hideBay(); this.markers.clearRoute(); this.markers.arrow.visible = false;
    this.emit({ type: "parked", stars, perfect, coins, more });
    this.flushTotals();
    this.setMode("parked"); this.from.copy(this.cam);
    this.rx = c.x + Math.cos(c.a) * (c.hw + 0.4); this.rz = c.z - Math.sin(c.a) * (c.hw + 0.4); this.ra = c.a + Math.PI / 2;
  }
  /** the world's buckets were built before this solid existed: put it in */
  private rebuildWorld() { const m = this.map!; m.world.build(m.ox0 - 10, m.oz0 - 10, m.ox1 + 10, m.oz1 + 10); }
  private parkedAnim(dt: number) {
    const r = this.rook, t = this.modeT;
    if (t > 0.8) {
      if (!this.onFoot) { this.onFoot = true; sfx("door"); sfx("keys", { delay: 0.3 }); }
      const k = Math.min(1, (t - 0.8) / 0.7), a = this.ra;
      const x = this.rx + Math.sin(a) * 2.2 * ease(k), z = this.rz + Math.cos(a) * 2.2 * ease(k);
      r.group.visible = true; r.group.scale.setScalar(Math.min(1, (t - 0.8) * 5)); r.group.position.set(x, this.groundY(x, z), z); r.group.rotation.y = a + (k >= 1 ? Math.min(2.4, (t - 1.5) * 4) : 0); r.animate(dt, k < 1 ? 3 : 0);
      if (k >= 1) r.p.armR.rotation.x = -2.6 + Math.sin(t * 9) * 0.3;
    }
  }
  private afterPark() {
    const j = this.job;
    // the rook ends up where he walked to
    this.rx = this.rook.group.position.x; this.rz = this.rook.group.position.z;
    if (j.mission === "convoy" && this.done + 1 < j.cars) { this.done++; this.nextConvoyCar(); return; }
    if (this.jobI + 1 < this.plan.jobs.length) { this.startJob(this.jobI + 1, "full"); return; }
    this.stageClear();
  }
  private nextConvoyCar() {
    // the next car waits on a street not far from the first one; a fresh bay
    const pool = CARS.filter((c) => c.unlock <= Math.max(1, this.stage)), body = pool[Math.floor(this.rand() * pool.length)].id;
    this.setupCar(body, PAINTS[Math.floor(this.rand() * PAINTS.length)]);
    this.placeOnRoad(false);
    this.pickBay(this.car.x, this.car.z, this.job.far * (0.7 + this.rand() * 0.5));
    this.bayOn = true; this.dmgTaken = 0; this.parkT = 0; this.revHint = false;
    this.onFoot = true; this.rook.group.visible = true;
    this.emit({ type: "toast", text: `Car ${this.done + 1} of ${this.job.cars}: the ${carOf(body).name}`, tone: "good" });
    this.beginIntro(1.6);
  }
  private stageClear() {
    const n = this.stage, heart = this.hearts < this.heartCap;
    if (heart) { this.hearts++; this.opts.onHearts(this.hearts); }
    const bonus = Math.round((100 + n * 2) * (1 + 0.1 * this.up("coins")));
    this.addCoins(bonus); this.score += 5000; this.tally("stages");
    this.flushTotals();
    this.opts.onCheckpoint(n + 1, 0);
    this.emit({ type: "stageClear", label: this.plan.label, n, coins: bonus, heart });
    const next = CARS.find((c) => c.unlock <= n + 1 && !this.opts.garage.includes(c.id));
    if (next) { this.opts.garage = [...this.opts.garage, next.id]; this.opts.onCar(next.id); window.setTimeout(() => this.emit({ type: "newCar", body: next.id }), 2400); }
    sfx("stage_clear");
    this.setMode("stageclear"); this.from.copy(this.cam); this.fromLook.copy(this.look);
    this.markers.hideBay(); this.markers.clearRoute(); this.markers.arrow.visible = false;
  }
  private fireworks(dt: number) {
    if (Math.random() < dt * 5) {
      const x = this.car.x + (Math.random() - 0.5) * 80, z = this.car.z + (Math.random() - 0.5) * 80, y = 26 + Math.random() * 22;
      const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.62);
      this.sparks.burst(x, y, z, this.lite ? 26 : 50, 14, 1.4, 0.55, c, { grav: 5, drag: 1.2, up: 0 });
      this.glows.spawn(x, y, z, 0, 0, 0, 0.35, 8, c, { alpha: 0.8 });
      sfx("pop", { gain: 0.5, gap: 0.12, pan: this.pan(x, z) });
    }
  }

  // ---------------------------------------------------------------- failing
  private fail(reason: FailReason) {
    if (this.mode === "fail" || this.mode === "parked" || this.mode === "stageclear") return;
    this.reason = reason; this.setMode("fail"); this.from.copy(this.cam); this.fromLook.copy(this.look); this.slowT = 0.9;
    const c = this.car;
    if (reason === "wrecked") {
      this.boom(c.x, c.z, 5, 0, false, true); this.rig?.setPaint("#1A1A1C"); c.vx *= 0.3; c.vz *= 0.3; sfx("wreck");
    } else if (reason === "busted") { sfx("busted"); this.rings.add(this.onFoot ? this.rx : c.x, 1, this.onFoot ? this.rz : c.z, 1, 8, 0.6, COL.red, true); }
    else sfx("fail");
    this.hearts = Math.max(0, this.hearts - 1); this.opts.onHearts(this.hearts); sfx("heart_lost", { delay: 0.5 });
    this.flushTotals();
    this.emit({ type: "fail", reason, hearts: this.hearts });
  }
  private failAnim(dt: number) {
    const c = this.car;
    if (this.reason === "wrecked") {
      if (Math.random() < 0.6) this.puffs.spawn(c.x + (Math.random() - 0.5), 1.2, c.z + (Math.random() - 0.5), 0, 2.4, 0, 1.6, 1.8, COL.soot, { grow: 2.5, alpha: 0.7 });
      if (Math.random() < 0.7) this.glows.spawn(c.x + (Math.random() - 0.5) * 1.5, 0.9, c.z + (Math.random() - 0.5) * 2, 0, 1.6, 0, 0.5, 1.2, COL.fire, { grow: -0.3 });
    }
    // physics settles the wreck
    const im = c.step(dt, this.map!.world); void im; c.input.gas = 0;
    this.rig?.sync(c, dt, this.carY, false, this.aim);
    if (this.onFoot) this.idleRook(dt);
  }
  private afterFail() {
    if (this.hearts <= 0) {
      this.emit({ type: "outOfHearts" });
      this.hearts = this.heartCap; this.opts.onHearts(this.hearts);
      this.loadStage(this.stage); this.startJob(0, "full"); return;
    }
    this.restoreTaken();
    this.startJob(this.jobI, "short");
  }

  // ---------------------------------------------------------------- the Crusher Watch, guards and rides
  /** a patrol on its round: smooth along the block loop, stopping for whatever is in front */
  private kinematic(f: Foe, dt: number) {
    const top = this.pw.wave > 0 ? 0 : 6.4;
    const blocked = this.ahead(f.car.x, f.car.z, f.car.a, f.car, null);
    f.v += clamp((blocked ? 0 : top) - f.v, -14 * dt, 4 * dt);
    f.s += f.v * dt;
    loopPoint(f.loop!, f.s - 1.7, LP1); loopPoint(f.loop!, f.s + 1.7, LP2);
    const x = (LP1.x + LP2.x) / 2, z = (LP1.z + LP2.z) / 2, c = f.car;
    if (dt > 0) { c.vx = (x - c.x) / dt; c.vz = (z - c.z) / dt; }
    c.x = x; c.z = z; c.a = Math.atan2(LP2.x - LP1.x, LP2.z - LP1.z); c.wheel = 0; c.yaw = 0;
  }
  /** is anything in the way just ahead of a car (the player's car, traffic, rides, the boss) */
  private ahead(x: number, z: number, a: number, self: Car | null, selfT: Traffic | null): boolean {
    const fx = Math.sin(a), fz = Math.cos(a);
    const test = (ox: number, oz: number, reach: number) => { const dx = ox - x, dz = oz - z, f = dx * fx + dz * fz, l = dx * fz - dz * fx; return f > 0.5 && f < reach && Math.abs(l) < 2.3; };
    if (self !== this.car && test(this.car.x, this.car.z, 8.5)) return true;
    if (this.onFoot && test(this.rx, this.rz, 6)) return true;
    for (const tr of this.traffic) if (tr !== selfT && test(tr.x, tr.z, 7.5)) return true;
    for (const f of this.foes) if (f.car !== self && test(f.car.x, f.car.z, 8)) return true;
    if (this.boss && test(this.boss.car.x, this.boss.car.z, 10)) return true;
    for (const k of this.kept) if (test(k.rig.group.position.x, k.rig.group.position.z, 7)) return true;
    return false;
  }
  private updateFoes(dt: number, live: boolean) {
    for (let i = this.foes.length - 1; i >= 0; i--) {
      const f = this.foes[i], c = f.car;
      f.y += (this.groundY(c.x, c.z) - f.y) * lerpK(14, dt);
      if (!f.alive) {
        f.dead += dt;
        if (f.dead < 5 && Math.random() < 0.4) this.puffs.spawn(c.x, 1.2, c.z, 0, 2, 0, 1.4, 1.6, COL.soot, { grow: 2, alpha: 0.6 });
        if (f.dead < 3 && Math.random() < 0.4) this.glows.spawn(c.x + (Math.random() - 0.5), 0.9, c.z + (Math.random() - 0.5), 0, 1.5, 0, 0.4, 1, COL.fire);
        const im = c.step(dt, this.map!.world); void im; c.input.gas = 0; c.input.hand = true;
        f.rig.sync(c, dt, f.y - Math.max(0, f.dead - 6) * 0.6, false);
        if (f.dead > 8) { f.rig.dispose(); this.foes.splice(i, 1); }
        continue;
      }
      if (f.stun > 0) f.stun -= dt;
      if (f.oil > 0) f.oil -= dt; if (f.spike > 0) f.spike -= dt;
      if (f.kind === "watch" && !f.hostile) {
        this.kinematic(f, dt);
        f.rig.sync(c, dt, f.y, false);
        f.rig.patrol(this.t, Math.sin(this.t * 0.8 + f.ph) * 0.75, this.blind > 0);
        continue;
      }
      c.boost = f.spike > 0 ? 0.55 : 1; c.gripMul = f.spike > 0 ? 0.55 : 1;
      if (f.kind === "watch") f.rig.patrol(this.t * 2, 0, true);
      // shooting at you
      let aim = NaN;
      if (live && this.mode === "drive" && f.stun <= 0) {
        const dx = this.car.x - c.x, dz = this.car.z - c.z, d = Math.hypot(dx, dz);
        if (d < 28) aim = Math.atan2(dx, dz);
        f.fireT -= dt;
        if (f.fireT <= 0) {
          f.fireT = 1.1 + Math.random() * 1.1 - Math.min(0.4, this.plan.d * 0.4);
          if (d < 26 && this.map!.world.sight(c.x, c.z, this.car.x, this.car.z)) {
            const tough = this.job.tough;
            this.fire(c.x, f.rig.roof + 0.6 + f.y, c.z, aim + (Math.random() - 0.5) * 0.14, 36, 5 + 2.5 * tough, true, 0, 0, COL.foe);
            sfx("smg", { gain: 0.55, pan: this.pan(c.x, c.z), gap: 0.08 });
          }
        }
      }
      if (this.mode !== "drive") { c.vx *= 0.9; c.vz *= 0.9; }
      f.rig.sync(c, dt, f.y, false, aim);
    }
  }
  private foeAI(f: Foe, dt: number) {
    const c = this.car, fc = f.car, w = this.map!.world;
    if (f.stun > 0) { fc.input.gas = 0; fc.input.steer = 0; fc.input.hand = true; return; }
    const d = Math.hypot(c.x - fc.x, c.z - fc.z);
    if (d > 40) {
      f.routeT -= dt;
      if (f.routeT <= 0) { f.routeT = 1; route(fc.x, fc.z, c.x, c.z, this.map!.nx, this.map!.nz, f.route); }
      along(f.route, fc.x, fc.z, 9, AO); aiDrive(fc, AO.x, AO.z, w, 0.95);
    } else aiDrive(fc, c.x + c.vx * 0.35, c.z + c.vz * 0.35, w, 1);
    // stuck: reverse out, then try again
    if (fc.speedAbs < 0.8 && Math.abs(fc.input.gas) > 0.3) { f.stuck += dt; if (f.stuck > 2.5) { f.stuck = 0; fc.vx = -Math.sin(fc.a) * 4; fc.vz = -Math.cos(fc.a) * 4; } } else f.stuck = 0;
  }
  private updateGuards(dt: number, live: boolean) {
    const c = this.car;
    for (const g of this.guards) {
      if (g.down > 0) { g.down -= dt; g.rig.dive = g.down; g.rig.animate(dt, 0); if (g.rig.torch) g.rig.torch.visible = false; g.sees = false; continue; }
      if (g.rig.torch) g.rig.torch.visible = true;
      const [px, pz] = g.pts[g.k], dx = px - g.x, dz = pz - g.z, d = Math.hypot(dx, dz);
      let sp = 0;
      if (g.wait > 0) { g.wait -= dt; g.look = Math.sin(this.t * 1.5 + g.ph) * 0.95; }
      else if (d < 0.3) { g.k = (g.k + 1) % g.pts.length; g.wait = 1 + Math.random() * 1.2; }
      else { sp = 1.6; g.x += (dx / d) * sp * dt; g.z += (dz / d) * sp * dt; g.a += angTo(g.a, Math.atan2(dx, dz)) * lerpK(6, dt); g.look *= 0.9; }
      const la = g.a + g.look;
      g.rig.group.position.set(g.x, this.groundY(g.x, g.z), g.z); g.rig.group.rotation.y = la; g.rig.animate(dt, sp);
      // a car coming fast: dive out of the way
      if (!this.onFoot && this.mode === "drive") {
        const ex = g.x - c.x, ez = g.z - c.z;
        if (ex * ex + ez * ez < 36 && c.speedAbs > 2.5) {
          g.down = 2.8; const side = (ex * Math.cos(c.a) - ez * Math.sin(c.a)) > 0 ? 1 : -1;
          g.x += Math.cos(c.a) * side * 2.6; g.z -= Math.sin(c.a) * side * 2.6; sfx("whistle", { gap: 1, pan: this.pan(g.x, g.z) });
        }
      }
      g.sees = live && this.sees(g.x, g.z, la, 10.5, 0.37);
    }
  }
  /** can a light at (x, z) facing `a` see you? (range, half angle) */
  private sees(x: number, z: number, a: number, range: number, half: number): boolean {
    if (this.pw.ghost > 0 || this.god) return false;
    const tx = this.onFoot ? this.rx : this.car.x, tz = this.onFoot ? this.rz : this.car.z, dx = tx - x, dz = tz - z;
    if (dx * dx + dz * dz > range * range) return false;
    if (Math.abs(angTo(a, Math.atan2(dx, dz))) > half) return false;
    for (const s of this.smokes) if (s.t > 0 && (tx - s.x) ** 2 + (tz - s.z) ** 2 < 56) return false;
    return this.map!.world.sight(x, z, tx, tz);
  }
  private detection(dt: number) {
    if (this.mode === "fail") return;
    const watched = this.foes.some((f) => f.kind === "watch" && !f.hostile && f.alive) || this.guards.length > 0;
    if (!watched) { this.alert = 0; return; }
    if (!this.sneaky && this.onFoot) { this.alert = Math.max(0, this.alert - dt); return; }
    let seen = false;
    for (const f of this.foes) {
      if (f.kind !== "watch" || f.hostile || !f.alive) { f.sees = false; continue; }
      f.sees = this.blind <= 0 && this.sees(f.car.x + Math.sin(f.car.a), f.car.z + Math.cos(f.car.a), f.car.a + Math.sin(this.t * 0.8 + f.ph) * 0.75, 22, 0.27);
      if (f.sees) seen = true;
    }
    for (const g of this.guards) if (g.sees) seen = true;
    const k = (1 - 0.06 * this.up("stealth")) * (0.8 + this.plan.d * 0.45);
    if (seen) { if (!this.spotted) { this.spotted = true; sfx("spotted"); this.emit({ type: "spotted" }); } this.alert += dt * (this.onFoot ? 1.15 : 0.85) * k; }
    else { this.spotted = false; this.alert = Math.max(0, this.alert - dt * 0.24); }
    if (this.alert >= 1) { if (this.sneaky) this.fail("busted"); else { this.alert = 0; this.goHostile(); } }
  }
  private goHostile() {
    if (this.hostile) return; this.hostile = true;
    for (const f of this.foes) if (f.kind === "watch" && f.alive) { f.hostile = true; f.fireT = 1.2 + Math.random(); }
    sfx("alarm"); sfx("gang_horn", { delay: 0.3 });
    this.emit({ type: "toast", text: "Spotted! The Crusher Watch is on your tail", tone: "bad" });
  }
  private hitFoe(f: Foe, d: number) {
    if (!f.alive) return;
    f.hp -= d; if (f.kind === "watch" && !f.hostile) this.goHostile();
    if (f.hp <= 0) this.wreckFoe(f);
  }
  private wreckFoe(f: Foe) {
    f.alive = false; f.dead = 0; const c = f.car;
    this.boom(c.x, c.z, 4, 0, false, true); f.rig.setPaint("#1A1A1C"); if (f.rig.under) f.rig.under.visible = false; if (f.rig.search) f.rig.search.visible = false;
    c.stunned = 1.2; c.vx += (Math.random() - 0.5) * 6; c.vz += (Math.random() - 0.5) * 6;
    const coins = Math.round(8 * (1 + 0.1 * this.up("coins")) * (this.pw.double > 0 ? 2 : 1));
    this.addCoins(coins); this.score += 300; this.wrecks++; this.tally("wrecks");
    this.pop(c.x, 3, c.z, `WRECKED +${coins}`, "#FF8A3A", true);
    this.debris.burst(3, c.x, 1.2, c.z, 6, 5, COL.gold);
    if (this.need > 0) {
      this.need--;
      if (this.need === 0) { this.bayOn = true; this.markers.setColor(MISSION[this.job.mission].col); this.emit({ type: "unlock" }); sfx("bonus"); }
    }
  }

  // ---------------------------------------------------------------- traffic
  private updateTraffic(dt: number) {
    for (const tr of this.traffic) {
      let want = this.pw.wave > 0 ? 0 : tr.top;
      if (tr.wait > 0) { tr.wait -= dt; want = 0; }
      else if (this.ahead(tr.x, tr.z, tr.a, null, tr)) {
        want = 0; tr.stall += dt;
        // stuck behind something for a while: when no one is looking, it turns off down another street
        if (tr.stall > 2.5) { V1.set(tr.x, 1, tr.z).project(this.camera); if (Math.abs(V1.x) > 1.15 || Math.abs(V1.y) > 1.15 || V1.z > 1) { tr.s += tr.per * 0.37; tr.stall = 0; } }
      } else tr.stall = 0;
      tr.v += clamp(want - tr.v, -16 * dt, 4 * dt);
      tr.s += tr.v * dt;
      loopPoint(tr.loop, tr.s - 1.7, LP1); loopPoint(tr.loop, tr.s + 1.7, LP2);
      const a = Math.atan2(LP2.x - LP1.x, LP2.z - LP1.z), side = this.pw.wave > 0 ? 1.1 : 0;
      tr.x = (LP1.x + LP2.x) / 2 - Math.cos(a) * side; tr.z = (LP1.z + LP2.z) / 2 + Math.sin(a) * side; tr.a = a;
      tr.y += (this.groundY(tr.x, tr.z) - tr.y) * lerpK(14, dt);
      tr.rig.group.position.set(tr.x, tr.y, tr.z); tr.rig.group.rotation.y = a;
    }
  }

  // ---------------------------------------------------------------- the boss
  private bossAI(dt: number) {
    const b = this.boss!, bc = b.car, c = this.car, w = this.map!.world, fly = b.rig.m.fly;
    const dx = c.x - bc.x, dz = c.z - bc.z, d = Math.hypot(dx, dz);
    b.aim = Math.atan2(dx, dz);
    if (b.stun > 0) { b.stun -= dt; bc.input.gas = 0; bc.input.steer = 0; return; }
    bc.boost = b.atk === "ram" ? 1.35 : 1;
    if (fly) {
      // the gunship hovers at a distance and circles
      const a = b.aim + Math.PI + Math.sin(this.t * 0.4) * 1.2, tx = c.x + Math.sin(a) * 15, tz = c.z + Math.cos(a) * 15;
      const ex = tx - bc.x, ez = tz - bc.z, ed = Math.hypot(ex, ez) || 1, sp = Math.min(b.def.speed, ed * 1.2);
      bc.vx += ((ex / ed) * sp - bc.vx) * lerpK(2, dt); bc.vz += ((ez / ed) * sp - bc.vz) * lerpK(2, dt);
      bc.a += angTo(bc.a, b.aim) * lerpK(3, dt); bc.input.gas = 0; bc.input.steer = 0;
      const m = this.map!; bc.x = clamp(bc.x, m.x0, m.x1); bc.z = clamp(bc.z, m.z0, m.z1);
    } else if (b.atk === "ram") aiDrive(bc, c.x + c.vx * 0.4, c.z + c.vz * 0.4, w, 1);
    else if (d > 13) aiDrive(bc, c.x, c.z, w, 0.75);
    else { aiDrive(bc, c.x, c.z, w, 0.25); }
    if (!fly && bc.speedAbs < 0.8 && Math.abs(bc.input.gas) > 0.2) { b.stuck += dt; if (b.stuck > 3) { b.stuck = 0; bc.vx = -Math.sin(bc.a) * 5; bc.vz = -Math.cos(bc.a) * 5; } } else b.stuck = 0;
    // attacks, one after another
    if (b.atk === "") {
      b.next -= dt;
      if (b.next <= 0) {
        b.atk = b.def.attacks[b.i++ % b.def.attacks.length]; b.atkT = 0; b.fired = 0; b.tx = c.x; b.tz = c.z;
        if (b.atk === "ram") sfx("gang_horn", { pan: this.pan(bc.x, bc.z) });
        if (b.atk === "hook") { sfx("swing"); this.rings.add(bc.x, 0.2, bc.z, 6.8, 7, 0.95, COL.red, true); }
        if (b.atk === "flame") sfx("flame", { pan: this.pan(bc.x, bc.z) });
      }
      return;
    }
    b.atkT += dt;
    const tough = this.job.tough, gx = bc.x + Math.sin(b.aim) * 1.5, gz = bc.z + Math.cos(b.aim) * 1.5, gy = fly ? 9.5 : 2.6;
    switch (b.atk) {
      case "ram": if (b.atkT > 2.6) this.endAttack(); break;
      case "spray":
        if (b.atkT > b.fired * 0.32 + 0.2 && b.fired < 3) { b.fired++; for (let k = -2; k <= 2; k++) this.fire(gx, gy, gz, b.aim + k * 0.14, 30, 6 * tough, true, 0, 0, COL.foe, 1.4); sfx("minigun", { gain: 0.8, pan: this.pan(bc.x, bc.z) }); }
        if (b.atkT > 1.3) this.endAttack(); break;
      case "rockets":
        if (b.atkT > 0.35 + b.fired * 0.25 && b.fired < 3) { b.fired++; this.fire(gx, gy, gz, b.aim + (b.fired - 2) * 0.35, 18, 16 * tough, true, 1, 3.2, COL.foe, 3, 0); sfx("rocket", { pan: this.pan(bc.x, bc.z) }); }
        if (b.atkT > 1.4) this.endAttack(); break;
      case "mortar":
        if (b.atkT > 0.2 + b.fired * 0.3 && b.fired < 3) { b.fired++; const tx = c.x + c.vx * 1.1 + (Math.random() - 0.5) * 6, tz = c.z + c.vz * 1.1 + (Math.random() - 0.5) * 6; this.mortar(bc.x, bc.z, tx, tz, 24 * tough, b.def.kind === "plow"); sfx("mortar", { pan: this.pan(bc.x, bc.z) }); }
        if (b.atkT > 1.6) this.endAttack(); break;
      case "flame": {
        const fa = bc.a, fx = bc.x + Math.sin(fa) * (b.def.len / 2 + 0.5), fz = bc.z + Math.cos(fa) * (b.def.len / 2 + 0.5);
        for (let k = 0; k < (this.lite ? 2 : 4); k++) { const sa = fa + (Math.random() - 0.5) * 0.5, sp = 10 + Math.random() * 6; this.glows.spawn(fx, 1.6, fz, Math.sin(sa) * sp, 0.6, Math.cos(sa) * sp, 0.55, 1.4, Math.random() < 0.5 ? COL.fire : COL.flame, { grow: 2, drag: 1 }); }
        if (d < 10 && Math.abs(angTo(fa, b.aim)) < 0.45) this.hurt(24 * dt * tough);
        if (b.atkT > 2.2) this.endAttack(); break;
      }
      case "mines":
        if (b.atkT > b.fired * 0.35 && b.fired < 3) { b.fired++; this.layMine("foe", bc.x - Math.sin(bc.a) * (b.def.len / 2 + 1.2), bc.z - Math.cos(bc.a) * (b.def.len / 2 + 1.2), 20 * tough, 3.2); }
        if (b.atkT > 1.2) this.endAttack(); break;
      case "minions":
        if (b.fired === 0) { b.fired = 1; const alive = this.foes.filter((f) => f.alive && f.kind === "gang").length; if (alive < 4) for (let k = 0; k < 2; k++) this.spawnGang(bc.x - Math.sin(bc.a) * 8 + (k ? 3 : -3), bc.z - Math.cos(bc.a) * 8); sfx("gang_horn"); this.emit({ type: "toast", text: "Crusher rides join the fight!", tone: "bad" }); }
        if (b.atkT > 0.6) this.endAttack(); break;
      case "hook":
        if (b.atkT > 0.95 && b.fired === 0) {
          b.fired = 1; this.debris.burst(2, bc.x, 0.6, bc.z, 10, 7, COL.dust); this.puffs.burst(bc.x, 0.5, bc.z, 14, 6, 1, 2.4, COL.dust, { grow: 2, drag: 2, up: 0.2 }); sfx("boom", { pan: this.pan(bc.x, bc.z) }); this.shake = Math.max(this.shake, 0.5);
          if (d < 7) { this.hurt(28 * tough); c.vx += (dx / Math.max(0.1, d)) * 12; c.vz += (dz / Math.max(0.1, d)) * 12; }
        }
        if (b.atkT > 1.3) this.endAttack(); break;
    }
  }
  private endAttack() { const b = this.boss!; b.atk = ""; b.next = Math.max(0.9, 2.3 - this.plan.d * 1.1); }
  private updateBoss(dt: number) {
    const b = this.boss; if (!b) return;
    b.hurt = Math.max(0, b.hurt - dt * 3);
    if (!b.alive) {
      b.dead += dt;
      if (b.dead < 1.4 && Math.random() < dt * 7) { const ox = (Math.random() - 0.5) * b.def.len, oz = (Math.random() - 0.5) * b.def.len; this.boom(b.car.x + ox, b.car.z + oz, 3, 0, false, Math.random() < 0.4); }
      if (Math.random() < 0.5) this.puffs.spawn(b.car.x + (Math.random() - 0.5) * 2, 2, b.car.z + (Math.random() - 0.5) * 2, 0, 2.5, 0, 2, 2.6, COL.soot, { grow: 2.5, alpha: 0.7 });
      b.rig.sync(b.car.x, b.car.z, b.car.a, this.t, 0, b.aim, 0);
      if (b.rig.m.fly) b.rig.group.position.y = -Math.min(10, b.dead * 8);
      return;
    }
    if (this.mode !== "drive") { b.car.vx *= 0.9; b.car.vz *= 0.9; }
    if (this.mode === "bossintro" && Math.random() < 0.3) this.puffs.spawn(b.car.x - Math.sin(b.car.a) * b.def.len / 2, 1, b.car.z - Math.cos(b.car.a) * b.def.len / 2, 0, 1, 0, 1, 1.2, COL.smoke, { grow: 2, alpha: 0.5 });
    b.rig.sync(b.car.x, b.car.z, b.car.a, this.t, dt, b.aim, b.hurt);
  }
  private hitBoss(d: number) {
    const b = this.boss; if (!b || !b.alive || this.mode !== "drive") return;
    b.hp -= d; b.hurt = 1;
    if (d > 3) sfx("boss_hit", { gap: 0.18, pan: this.pan(b.car.x, b.car.z) });
    if (b.hp <= 0) this.bossDown();
  }
  private bossDown() {
    const b = this.boss!; b.alive = false; b.dead = 0; b.hp = 0;
    this.boom(b.car.x, b.car.z, 7, 0, false, true); sfx("boss_down"); this.slowT = 0.8; this.shake = 1;
    const coins = Math.round(60 * (1 + 0.1 * this.up("coins")) * (this.pw.double > 0 ? 2 : 1));
    this.addCoins(coins); this.score += 5000; this.tally("bosses");
    this.pop(b.car.x, 4, b.car.z, `BOSS DOWN +${coins}`, "#FFD23A", true);
    this.debris.burst(3, b.car.x, 2, b.car.z, 16, 7, COL.gold);
    for (const f of this.foes) if (f.alive && f.kind === "gang") this.wreckFoe(f);
    // its bay: the nearest free bay to where it fell
    if (!this.pickBay(b.car.x, b.car.z, 0)) this.pickBay(this.car.x, this.car.z, 30);
    this.bayOn = true;
    this.emit({ type: "bossDown", name: b.def.name });
  }

  // ---------------------------------------------------------------- guns, shots and bombs
  private gun(dt: number) {
    const c = this.car, g = this.gunDef, w = this.map!.world;
    this.fireT -= dt;
    let bd = g.range * g.range, tx = 0, tz = 0, ti = -1;
    for (let i = 0; i < this.foes.length; i++) {
      const f = this.foes[i]; if (!f.alive || (f.kind === "watch" && !f.hostile)) continue;
      const dx = f.car.x - c.x, dz = f.car.z - c.z, d2 = dx * dx + dz * dz;
      if (d2 < bd && w.sight(c.x, c.z, f.car.x, f.car.z)) { bd = d2; ti = i; tx = f.car.x; tz = f.car.z; }
    }
    const b = this.boss;
    if (b && b.alive) { const dx = b.car.x - c.x, dz = b.car.z - c.z, d2 = dx * dx + dz * dz, r = g.range + b.def.len / 2; if (d2 < r * r && (ti < 0 || d2 < bd * 0.6) && (b.rig.m.fly || w.sight(c.x, c.z, b.car.x, b.car.z))) { ti = -2; tx = b.car.x; tz = b.car.z; } }
    if (ti === -1) { this.aim = NaN; return; }
    this.aim = Math.atan2(tx - c.x, tz - c.z);
    if (this.fireT > 0) return;
    const gunner = this.up("gunner");
    this.fireT = 1 / (g.rate * (1 + 0.06 * gunner));
    const dmg = g.dmg * (1 + 0.08 * gunner), my = this.carY + (this.rig?.roof ?? 1.4) + 0.4;
    const mx = c.x + Math.sin(this.aim) * 0.9, mz = c.z + Math.cos(this.aim) * 0.9, col = new THREE.Color(g.col);
    this.glows.spawn(mx, my, mz, 0, 0, 0, 0.07, 1, col, { alpha: 0.9 });
    sfx(GUN_SFX[g.id], { gap: g.rate > 10 ? 0.07 : 0.03, gain: 0.9 });
    if (g.id === "tesla") {
      let x0 = mx, z0 = mz, y0 = my, nx = tx, nz = tz;
      const hit = new Set<Foe>();
      for (let k = 0; k <= g.chain; k++) {
        this.streaks.bolt(x0, y0, z0, nx, 1.2, nz, col, 0.25);
        this.sparks.burst(nx, 1.2, nz, 6, 5, 0.3, 0.3, col, { grav: 6 });
        if (ti === -2 && k === 0) { this.hitBoss(dmg * 1.3); break; }
        const f = this.foes.find((q) => q.alive && q.car.x === nx && q.car.z === nz && !hit.has(q)); if (!f) break;
        hit.add(f); this.hitFoe(f, dmg * (k === 0 ? 1.3 : 1));
        let best: Foe | null = null, bd2 = 64;
        for (const q of this.foes) { if (!q.alive || hit.has(q) || (q.kind === "watch" && !q.hostile)) continue; const d2 = (q.car.x - nx) ** 2 + (q.car.z - nz) ** 2; if (d2 < bd2) { bd2 = d2; best = q; } }
        if (!best) break; x0 = nx; z0 = nz; y0 = 1.2; nx = best.car.x; nz = best.car.z;
      }
      return;
    }
    if (g.id === "laser") {
      const ex = c.x + Math.sin(this.aim) * g.range, ez = c.z + Math.cos(this.aim) * g.range;
      this.streaks.line(mx, my, mz, ex, 1.2, ez, col, 0.12); this.streaks.line(mx, my + 0.05, mz, ex, 1.25, ez, COL.white, 0.08);
      for (const f of this.foes) { if (!f.alive || (f.kind === "watch" && !f.hostile)) continue; if (this.segDist(mx, mz, ex, ez, f.car.x, f.car.z) < 1.5) { this.hitFoe(f, dmg); this.sparks.burst(f.car.x, 1.2, f.car.z, 5, 4, 0.3, 0.3, col, { grav: 6 }); } }
      if (b && b.alive && this.segDist(mx, mz, ex, ez, b.car.x, b.car.z) < b.def.wid) this.hitBoss(dmg);
      return;
    }
    const kind = g.id === "rocket" ? 1 : g.id === "plasma" ? 2 : 0;
    for (let p = 0; p < g.pellets; p++) this.fire(mx, my, mz, this.aim + (Math.random() - 0.5) * 2 * g.spread, g.speed, dmg, false, kind, g.splash, col, kind ? 1.6 : 0.7, kind === 1 ? ti : -1);
  }
  private segDist(ax: number, az: number, bx: number, bz: number, px: number, pz: number) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
    return Math.hypot(ax + dx * t - px, az + dz * t - pz);
  }
  private fire(x: number, y: number, z: number, a: number, speed: number, dmg: number, foe: boolean, kind: number, splash: number, col: THREE.Color, life = 1.2, home = -1) {
    for (const s of this.shots) if (!s.on) {
      s.on = true; s.kind = kind; s.foe = foe; s.x = x; s.y = y; s.z = z; s.vx = Math.sin(a) * speed; s.vz = Math.cos(a) * speed; s.vy = 0;
      s.life = life; s.dmg = dmg; s.splash = splash; s.col.copy(col); s.stuck = -1; s.home = home; return s;
    }
    return null;
  }
  private mortar(x: number, z: number, tx: number, tz: number, dmg: number, ice: boolean) {
    const s = this.fire(x, 3, z, 0, 0, dmg, true, 3, 4, ice ? COL.ice : COL.foe, 1.25); if (!s) return;
    s.vx = (tx - x) / 1.25; s.vz = (tz - z) / 1.25; s.vy = 4.9 * 1.25 + (-3 / 1.25); s.tx = tx; s.tz = tz;
    this.rings.add(tx, this.groundY(tx, tz) + 0.1, tz, 3.8, 4.2, 1.25, COL.red, true);
  }
  private updateShots(dt: number) {
    const w = this.map!.world, c = this.car; let n = 0;
    for (const s of this.shots) {
      if (!s.on) continue;
      if (s.kind === 4 && s.stuck >= 0) {
        const f = this.foes[s.stuck]; if (f) { s.x = f.car.x; s.z = f.car.z; }
        s.life -= dt; if (Math.random() < 0.5) this.glows.spawn(s.x, 1.5, s.z, 0, 0, 0, 0.1, 0.5, COL.green);
        if (s.life <= 0) { this.boom(s.x, s.z, s.splash, s.dmg, false); s.on = false; }
        else { M4.compose(V1.set(s.x, 1.6, s.z), Q4.identity(), S1.setScalar(1.3)); this.shotMesh.setMatrixAt(n, M4); this.shotMesh.setColorAt(n++, s.col); }
        continue;
      }
      const ox = s.x, oy = s.y, oz = s.z;
      // rockets lean toward their target
      if (s.kind === 1) {
        let hx = NaN, hz = NaN;
        if (s.foe) { hx = c.x; hz = c.z; } else if (s.home >= 0 && this.foes[s.home]?.alive) { hx = this.foes[s.home].car.x; hz = this.foes[s.home].car.z; } else if (s.home === -2 && this.boss?.alive) { hx = this.boss.car.x; hz = this.boss.car.z; }
        if (!Number.isNaN(hx)) { const sp = Math.hypot(s.vx, s.vz), a = Math.atan2(s.vx, s.vz), want = Math.atan2(hx - s.x, hz - s.z), na = a + clamp(angTo(a, want), -2.2 * dt, 2.2 * dt); s.vx = Math.sin(na) * sp; s.vz = Math.cos(na) * sp; }
        if (Math.random() < 0.7) this.puffs.spawn(s.x, s.y, s.z, 0, 0.4, 0, 0.6, 0.6, COL.smoke, { grow: 2, alpha: 0.5 });
      }
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
      if (s.kind === 3) { s.vy -= 9.8 * dt; s.y += s.vy * dt; } else if (s.y > 1.2) s.y -= dt * 1.2;
      if (s.kind === 0) this.streaks.line(ox, oy, oz, s.x, s.y, s.z, s.col, 0.05);
      else if (s.kind === 2) this.glows.spawn(s.x, s.y, s.z, 0, 0, 0, 0.12, 1.1, s.col);
      let hit = false;
      if (s.foe) {
        if (s.kind === 3) { if (s.y <= this.groundY(s.x, s.z) + 0.2 || s.life <= 0) { this.boom(s.x, s.z, s.splash, s.dmg, true); s.on = false; continue; } }
        else if (!this.onFoot && (s.x - c.x) ** 2 + (s.z - c.z) ** 2 < 1.7) { if (s.splash) this.boom(s.x, s.z, s.splash, s.dmg, true); else { this.hurt(s.dmg); this.sparks.burst(s.x, s.y, s.z, 5, 4, 0.3, 0.25, COL.spark, { grav: 8 }); sfx("ping", { gap: 0.06 }); } s.on = false; continue; }
      } else {
        for (let i = 0; i < this.foes.length; i++) {
          const f = this.foes[i]; if (!f.alive || (f.kind === "watch" && !f.hostile)) continue;
          const r = f.car.hl * 0.85 + 0.3;
          if ((s.x - f.car.x) ** 2 + (s.z - f.car.z) ** 2 < r * r) {
            if (s.kind === 4) { s.stuck = i; s.life = 1.2; sfx("stick"); hit = true; break; }
            if (s.splash) this.boom(s.x, s.z, s.splash, s.dmg, false); else { this.hitFoe(f, s.dmg); this.sparks.burst(s.x, s.y, s.z, 5, 4, 0.3, 0.25, COL.spark, { grav: 8 }); }
            s.on = false; hit = true; break;
          }
        }
        const b = this.boss;
        if (!hit && s.on && b && b.alive) {
          const r = Math.max(b.def.len, b.def.wid) * 0.45;
          if ((s.x - b.car.x) ** 2 + (s.z - b.car.z) ** 2 < r * r) { if (s.splash) this.boom(s.x, s.z, s.splash, s.dmg, false); else { this.hitBoss(s.dmg); this.sparks.burst(s.x, s.y, s.z, 5, 4, 0.3, 0.25, COL.spark, { grav: 8 }); } s.on = false; hit = true; }
        }
        if (hit && !s.on) continue;
      }
      if (s.on && s.stuck < 0 && (s.life <= 0 || (s.kind !== 3 && s.y < 3 && w.blocked(s.x, s.z, 0.12)))) {
        if (s.splash > 0) this.boom(s.x, s.z, s.splash, s.dmg, s.foe); else this.sparks.burst(s.x, s.y, s.z, 4, 3, 0.25, 0.25, COL.spark, { grav: 8 });
        s.on = false; continue;
      }
      if (s.kind !== 0 && n < SHOTS) { M4.compose(V1.set(s.x, s.y, s.z), Q4.identity(), S1.setScalar(s.kind === 2 ? 2.2 : s.kind === 3 ? 1.8 : 1.2)); this.shotMesh.setMatrixAt(n, M4); this.shotMesh.setColorAt(n++, s.col); }
    }
    for (let i = n; i < SHOTS; i++) this.shotMesh.setMatrixAt(i, HIDE);
    this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
  }
  /** an explosion: flash, fire, smoke, sparks, chunks and a ring; hurts whoever is on the other side */
  private boom(x: number, z: number, r: number, dmg: number, byFoe: boolean, big = false) {
    const y = this.groundY(x, z);
    this.glows.burst(x, y + 1, z, big ? 24 : 12, big ? 8 : 6, 0.5, big ? 3.2 : 2.2, COL.fire, { grav: -1, grow: 1.4 });
    this.glows.spawn(x, y + 1.2, z, 0, 0, 0, 0.18, big ? 14 : 8, COL.flame, { alpha: 0.9 });
    this.puffs.burst(x, y + 1, z, this.lite ? (big ? 9 : 5) : (big ? 18 : 9), 3, 1.6, big ? 3.4 : 2.4, COL.smoke, { up: 0.6, grow: 2, drag: 1.5 });
    this.sparks.burst(x, y + 1, z, big ? 28 : 14, 12, 0.7, 0.35, COL.spark, { grav: 14 });
    this.debris.burst(2, x, y + 0.8, z, big ? 10 : 5, 9, COL.soot, 1);
    this.rings.add(x, y + 0.2, z, 0.5, r * 1.6, 0.5, COL.fire, true);
    sfx(big ? "boom_big" : "boom", { pan: this.pan(x, z), gap: 0.05 });
    const cd = Math.hypot(x - this.cam.x, z - this.cam.z); this.shake = Math.max(this.shake, clamp(1.3 - cd / 50, 0, big ? 1 : 0.6));
    if (dmg <= 0) return;
    if (byFoe) { if (!this.onFoot) { const d = Math.hypot(this.car.x - x, this.car.z - z); if (d < r) this.hurt(dmg * (1 - (d / r) * 0.6)); } return; }
    for (const f of this.foes) { if (!f.alive || (f.kind === "watch" && !f.hostile)) continue; const d = Math.hypot(f.car.x - x, f.car.z - z); if (d < r + f.car.hl * 0.5) this.hitFoe(f, dmg * (1 - (0.5 * d) / (r + 1))); }
    const b = this.boss; if (b && b.alive) { const d = Math.hypot(b.car.x - x, b.car.z - z); if (d < r + b.def.len * 0.45) this.hitBoss(dmg * 0.8); }
  }
  /** drop (or throw) the bomb you've picked */
  dropBomb() {
    if (this.mode !== "drive") return false;
    const id = this.opts.bomb, left = this.opts.bombs[id] ?? 0;
    if (left <= 0) { sfx("tap", { rate: 0.7 }); this.emit({ type: "toast", text: "No bombs left: get more in the Shop", tone: "bad" }); return false; }
    this.opts.bombs = { ...this.opts.bombs, [id]: left - 1 }; this.opts.onBombs(this.opts.bombs);
    const c = this.car, bd = bombOf(id), s = Math.sin(c.a), co = Math.cos(c.a), bx = c.x - s * (c.hl + 1), bz = c.z - co * (c.hl + 1);
    const col = new THREE.Color(bd.col);
    switch (id) {
      case "mine": this.layMine("mine", bx, bz, bd.dmg, bd.radius); sfx("drop"); break;
      case "cluster": for (let k = -2; k <= 2; k++) this.layMine("cluster", bx - s * 1.2 + co * k * 1.6, bz - co * 1.2 - s * k * 1.6, bd.dmg, bd.radius); sfx("drop"); break;
      case "oil": this.layMine("oil", bx - s, bz - co, 0, bd.radius); sfx("oil"); break;
      case "spikes": this.layMine("spikes", bx, bz, bd.dmg, bd.radius); sfx("spikes"); break;
      case "sticky": { const sh = this.fire(c.x + s * c.hl, this.carY + 1.2, c.z + co * c.hl, c.a, c.speed + 26, bd.dmg, false, 4, bd.radius, col, 1.6); if (sh) sh.y = 1.2; sfx("drop"); break; }
      case "emp": {
        this.rings.add(c.x, 1, c.z, 1, bd.radius, 0.6, COL.cyan, true); this.rings.add(c.x, 1.5, c.z, 1, bd.radius * 0.8, 0.5, COL.cyan);
        this.sparks.burst(c.x, 1.4, c.z, 30, 14, 0.5, 0.35, COL.cyan, { grav: 2 });
        for (const f of this.foes) if (f.alive && Math.hypot(f.car.x - c.x, f.car.z - c.z) < bd.radius) { f.stun = 3; this.hitFoe(f, bd.dmg); }
        if (this.boss?.alive && Math.hypot(this.boss.car.x - c.x, this.boss.car.z - c.z) < bd.radius + 4) this.boss.stun = 1.6;
        this.blind = 6; sfx("emp"); break;
      }
      case "smoke": { const sm = this.smokes.find((q) => q.t <= 0) ?? this.smokes[0]; sm.x = c.x; sm.z = c.z; sm.t = 9; sfx("smoke"); break; }
    }
    return true;
  }
  private layMine(kind: BombId | "foe", x: number, z: number, dmg: number, r: number) {
    const m = this.mines.find((q) => !q.on) ?? this.mines[0];
    m.on = true; m.kind = kind; m.x = x; m.z = z; m.t = 0; m.life = kind === "oil" ? 14 : kind === "spikes" ? 16 : 24; m.r = r; m.dmg = dmg;
  }
  private updateMines(dt: number) {
    let mi = 0, oi = 0, si = 0; const c = this.car;
    for (const m of this.mines) {
      if (!m.on) continue;
      m.t += dt; if (m.t > m.life) { m.on = false; continue; }
      const y = this.groundY(m.x, m.z);
      if (m.kind === "foe") {
        if (m.t > 0.6 && !this.onFoot && (c.x - m.x) ** 2 + (c.z - m.z) ** 2 < 2.6) { this.boom(m.x, m.z, m.r, m.dmg, true); m.on = false; continue; }
      } else if (m.kind === "oil" || m.kind === "spikes") {
        for (const f of this.foes) {
          if (!f.alive || (f.kind === "watch" && !f.hostile)) continue;
          if ((f.car.x - m.x) ** 2 + (f.car.z - m.z) ** 2 < m.r * m.r) {
            if (m.kind === "oil" && f.oil <= 0) { f.oil = 2.5; f.car.stunned = 1.3; f.car.spin = Math.random() * 6; sfx("skid", { pan: this.pan(m.x, m.z), gap: 0.3 }); }
            if (m.kind === "spikes" && f.spike <= 0) { f.spike = 4; this.hitFoe(f, m.dmg); sfx("pop", { pan: this.pan(m.x, m.z) }); }
          }
        }
        const b = this.boss; if (b && b.alive && !b.rig.m.fly && m.kind === "spikes" && (b.car.x - m.x) ** 2 + (b.car.z - m.z) ** 2 < (m.r + 2) ** 2 && m.t > 0.3) { this.hitBoss(m.dmg); m.on = false; continue; }
      } else if (m.t > 0.5) {
        let go = false;
        for (const f of this.foes) if (f.alive && (f.kind === "gang" || f.hostile) && (f.car.x - m.x) ** 2 + (f.car.z - m.z) ** 2 < 4.4) go = true;
        const b = this.boss; if (b && b.alive && !b.rig.m.fly && (b.car.x - m.x) ** 2 + (b.car.z - m.z) ** 2 < (b.def.len * 0.5 + 1.5) ** 2) go = true;
        if (go) { this.boom(m.x, m.z, m.r, m.dmg, false); m.on = false; continue; }
      }
      if (m.kind === "oil" && oi < 16) { M4.compose(V1.set(m.x, y + 0.025, m.z), Q4.identity(), S1.set(m.r, 1, m.r)); this.oilMesh.setMatrixAt(oi++, M4); }
      else if (m.kind === "spikes" && si < 16) { const c2 = this.car; Q4.setFromAxisAngle(YAX, c2.a + Math.PI / 2); M4.compose(V1.set(m.x, y + 0.06, m.z), Q4, S1.set(m.r * 1.6, 1, 1)); this.spikeMesh.setMatrixAt(si++, M4); }
      else if (mi < MINES) {
        M4.compose(V1.set(m.x, y + 0.1, m.z), Q4.identity(), S1.set(1, 1, 1)); this.mineMesh.setMatrixAt(mi, M4); this.mineMesh.setColorAt(mi++, m.kind === "foe" ? COL.foe : m.kind === "cluster" ? COL.gold : COL.red);
        if (Math.floor(m.t * 3) % 2 === 0 && Math.random() < 0.2) this.glows.spawn(m.x, y + 0.3, m.z, 0, 0, 0, 0.1, 0.6, m.kind === "foe" ? COL.foe : COL.red);
      }
    }
    for (let i = mi; i < MINES; i++) this.mineMesh.setMatrixAt(i, HIDE); for (let i = oi; i < 16; i++) this.oilMesh.setMatrixAt(i, HIDE); for (let i = si; i < 16; i++) this.spikeMesh.setMatrixAt(i, HIDE);
    this.mineMesh.instanceMatrix.needsUpdate = true; this.oilMesh.instanceMatrix.needsUpdate = true; this.spikeMesh.instanceMatrix.needsUpdate = true;
    if (this.mineMesh.instanceColor) this.mineMesh.instanceColor.needsUpdate = true;
  }
  private updateSmoke(dt: number) {
    for (const s of this.smokes) {
      if (s.t <= 0) continue; s.t -= dt;
      if (Math.random() < (this.lite ? 0.4 : 0.8)) { const a = Math.random() * 6.28, r = Math.random() * 6; this.puffs.spawn(s.x + Math.sin(a) * r, 0.6, s.z + Math.cos(a) * r, 0, 0.5, 0, 2.2, 4, COL.dust, { grow: 1.2, alpha: 0.55 }); }
    }
  }

  // ---------------------------------------------------------------- power-ups and pickups
  usePower(id: PowerId): boolean {
    if (this.mode !== "drive" && !(this.mode === "walk" && (id === "ghost" || id === "radar"))) return false;
    const n = this.opts.powers[id] ?? 0, p = powerOf(id);
    if (n <= 0) return false;
    if (id === "repair" ? this.car.hp >= this.car.maxHp - 0.5 : this.pw[id] > 0) return false;
    this.opts.powers = { ...this.opts.powers, [id]: n - 1 }; this.opts.onPowers(this.opts.powers);
    if (id === "repair") { this.car.hp = this.car.maxHp; this.sparks.burst(this.car.x, 1.5, this.car.z, 24, 6, 0.6, 0.35, COL.green, { grav: -2 }); }
    else this.pw[id] = p.secs;
    sfx("power"); sfx(POWER_SFX[id], { delay: 0.05 });
    this.rings.add(this.onFoot ? this.rx : this.car.x, 1, this.onFoot ? this.rz : this.car.z, 1, 5, 0.5, new THREE.Color(p.col));
    this.emit({ type: "power", id, free: false });
    return true;
  }
  private pickups(dt: number) {
    const m = this.map!, c = this.car, mag = this.pw.magnet > 0;
    for (let i = 0; i < m.pickups.length; i++) {
      const p = m.pickups[i]; if (!p.on) continue;
      const d2 = (p.x - c.x) ** 2 + (p.z - c.z) ** 2, r2 = p.kind === "coin" ? (mag ? 110 : 3.6) : 4.4;
      if (d2 > r2) continue;
      p.on = false; this.view!.setPickup(i, false);
      const luck = 1 + 0.1 * this.up("coins"), dbl = this.pw.double > 0 ? 2 : 1;
      switch (p.kind) {
        case "coin": { this.addCoins(Math.max(1, Math.round(luck * dbl))); this.score += 10; sfx("coin", { rate: 0.95 + Math.random() * 0.15, gap: 0.02 }); if (mag && d2 > 4) this.streaks.line(p.x, 1, p.z, c.x, 1.2, c.z, COL.gold, 0.15); this.sparks.burst(p.x, 1, p.z, 4, 3, 0.3, 0.25, COL.gold, { grav: 4 }); break; }
        case "crate": {
          sfx("crate"); this.debris.burst(1, p.x, 0.8, p.z, 6, 5, new THREE.Color("#C8964A"), 0.8);
          const roll = this.rand();
          if (roll < 0.5) { const n = Math.round((15 + this.rand() * 25) * luck * dbl); this.addCoins(n); this.pop(p.x, 2, p.z, `+${n}`, "#FFE27A"); sfx("coins"); }
          else if (roll < 0.75) { const b = BOMBS[Math.floor(this.rand() * BOMBS.length)]; this.opts.bombs = { ...this.opts.bombs, [b.id]: (this.opts.bombs[b.id] ?? 0) + 1 }; this.opts.onBombs(this.opts.bombs); this.pop(p.x, 2, p.z, `+1 ${b.name}`, b.col); }
          else { const pw = POWERS[Math.floor(this.rand() * POWERS.length)]; this.opts.powers = { ...this.opts.powers, [pw.id]: (this.opts.powers[pw.id] ?? 0) + 1 }; this.opts.onPowers(this.opts.powers); this.emit({ type: "power", id: pw.id, free: true }); }
          break;
        }
        case "heart": if (this.hearts < this.heartCap) { this.hearts++; this.opts.onHearts(this.hearts); this.pop(p.x, 2, p.z, "+1 HEART", "#FF5A7A", true); } else { this.addCoins(10); this.pop(p.x, 2, p.z, "+10", "#FFE27A"); } sfx("heart"); break;
        case "nitro": this.nitro = Math.min(1, this.nitro + 0.45); this.pop(p.x, 2, p.z, "NITRO", "#3AE8FF"); sfx("can"); break;
        case "wrench": c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.35); this.pop(p.x, 2, p.z, "REPAIR", "#3AE87A"); sfx("repair"); break;
      }
    }
    void dt;
  }

  // ---------------------------------------------------------------- the autopilot (tests, the hover clip)
  private botDrive() {
    const c = this.car, w = this.map!.world, inp = c.input;
    this.botNitro = false;
    let tx = c.x, tz = c.z, want = 1;
    const b = this.boss;
    if (b && b.alive) {
      // in sight and close: circle it with the gun on it; otherwise take the roads to it
      const d = Math.hypot(b.car.x - c.x, b.car.z - c.z);
      if (d < 20 && (b.rig.m.fly || w.sight(c.x, c.z, b.car.x, b.car.z))) { const a = Math.atan2(c.x - b.car.x, c.z - b.car.z) + 0.5; tx = b.car.x + Math.sin(a) * 12; tz = b.car.z + Math.cos(a) * 12; want = 0.7; }
      else {
        this.botRouteT -= 1 / 60;
        if (this.botRouteT <= 0) { this.botRouteT = 0.6; route(c.x, c.z, b.car.x, b.car.z, this.map!.nx, this.map!.nz, this.botPts); }
        along(this.botPts, c.x, c.z, 9 + Math.abs(c.speed) * 0.5, AO); tx = AO.x; tz = AO.z; want = 0.85;
      }
    }
    else if (this.need > 0) { const f = this.foes.find((q) => q.alive && q.kind === "gang"); if (f) { tx = f.car.x; tz = f.car.z; } }
    else if (this.bayOn && this.bay) {
      const d = Math.hypot(this.bx - c.x, this.bz - c.z);
      if (this.botBay !== this.bay) { this.botBay = this.bay; this.botK = 0; this.botRouteT = 0; this.botWay(); }
      if (d < 3.2 || (this.botK >= this.botWays.length && d < 7.5)) {
        // the assist: glide into the lines, nose the right way round
        const fa = this.job.reverse ? this.ba + Math.PI : (Math.cos(c.a - this.ba) >= 0 ? this.ba : this.ba + Math.PI), k = d < 3.2 ? 0.1 : 0.045;
        c.x += (this.bx - c.x) * k; c.z += (this.bz - c.z) * k; c.a += angTo(c.a, fa) * k * 1.4; c.vx *= 0.8; c.vz *= 0.8;
        inp.gas = 0; inp.steer = 0; inp.hand = false; return;
      }
      // waypoints: the aisle mouth (lots, garages), the spot in front of the bay, then the bay
      const W = this.botWays, k = this.botK;
      if (k < W.length) {
        const [wx, wz] = W[k], dw = Math.hypot(wx - c.x, wz - c.z);
        if (dw < (k === 0 && W.length > 1 ? 1.8 : 2.8)) this.botK++;
        if (k === 0 && dw > 16) {
          this.botRouteT -= 1 / 60;
          if (this.botRouteT <= 0) { this.botRouteT = 0.5; const ah = c.speedAbs > 2 ? 7 : 0; route(c.x + Math.sin(c.a) * ah, c.z + Math.cos(c.a) * ah, wx, wz, this.map!.nx, this.map!.nz, this.botPts); }
          along(this.botPts, c.x, c.z, 9 + Math.abs(c.speed) * 0.5, AO); tx = AO.x; tz = AO.z; this.botNitro = dw > 70 && this.nitro > 0.4;
        } else { tx = wx; tz = wz; want = k === W.length - 1 ? 0.4 : k === 0 && W.length > 1 ? 0.3 : 0.55; }
      } else { tx = this.bx; tz = this.bz; want = 0.3; }
    }
    aiDrive(c, tx, tz, w, want);
    // stuck on something: back off for a moment, wheel the other way
    // judged by how far the car got in the last 1.2 s, not by its speed (a car pinned on a wall bounces)
    if (this.botRev > 0) { this.botRev -= 1 / 60; inp.gas = this.botDir * 0.75; inp.steer = this.botDir > 0 ? this.botSteer : -this.botSteer; inp.hand = false; }
    else {
      this.botStuck += 1 / 60;
      if (this.botStuck > 1.2) {
        const moved = Math.hypot(c.x - this.botLx, c.z - this.botLz);
        this.botStuck = 0; this.botLx = c.x; this.botLz = c.z;
        if (moved < 1.4 && Math.abs(inp.gas) > 0.1) {
          // try the other way from last time, wheel hard over toward where we want to go
          this.botDir = this.botTries++ % 2 === 0 ? -Math.sign(inp.gas || 1) : Math.sign(inp.gas || 1);
          this.botSteer = inp.steer >= 0 ? 1 : -1; this.botRev = 1.3;
        } else if (moved > 4) this.botTries = 0;
      }
    }
    // a mine for anyone on your tail
    if ((this.opts.bombs[this.opts.bomb] ?? 0) > 0 && Math.random() < 0.01) for (const f of this.foes) if (f.alive && f.kind === "gang" && Math.hypot(f.car.x - c.x, f.car.z - c.z) < 12) { this.dropBomb(); break; }
    if (c.hp < c.maxHp * 0.3) this.usePower("repair");
  }

  /** the autopilot's way in to the bay */
  private botWay() {
    const b = this.bay!, m = this.map!, ix = Math.sin(b.a), iz = Math.cos(b.a), W: [number, number][] = [];
    if (b.kind === "lot" || b.kind === "garage") {
      const ex = this.bx - ix * (this.bhl + 3.2), ez = this.bz - iz * (this.bhl + 3.2), px = Math.cos(b.a), pz = -Math.sin(b.a), bl = m.blocks[b.block];
      // walk along the aisle both ways to just past the block's edge, take the mouth nearer the car
      let best: [number, number] | null = null, bd = 1e9;
      for (const sgn of [-1, 1]) {
        let t = 0; while (t < 60) { const x = ex + px * sgn * t, z = ez + pz * sgn * t; if (x < bl.x0 - 6 || x > bl.x1 + 6 || z < bl.z0 - 6 || z > bl.z1 + 6) break; t += 1; }
        const x = ex + px * sgn * t, z = ez + pz * sgn * t, dd = Math.hypot(x - this.car.x, z - this.car.z);
        if (dd < bd) { bd = dd; best = [x, z]; }
      }
      if (best) {
        W.push(best);
        // then just through the gap in the lot's fence, so the turn in is made out on the road
        const gx = best[0] - (best[0] - ex) * (8 / Math.max(8, Math.hypot(best[0] - ex, best[1] - ez))), gz = best[1] - (best[1] - ez) * (8 / Math.max(8, Math.hypot(best[0] - ex, best[1] - ez)));
        W.push([gx, gz]);
      }
      W.push([ex, ez]);
    } else if (b.kind === "curb") {
      // behind the spot, out in the travel lane (the curb is on the car's right)
      W.push([this.bx - ix * (this.bhl + 5) + Math.cos(b.a) * 1.8, this.bz - iz * (this.bhl + 5) - Math.sin(b.a) * 1.8]);
    } else W.push([this.bx - ix * (this.bhl + 5.5), this.bz - iz * (this.bhl + 5.5)]);
    this.botWays = W;
  }

  // ---------------------------------------------------------------- markers and the route
  private updateMarkers(dt: number) {
    const mk = this.markers, c = this.car, playing = this.mode === "walk" || this.mode === "enter" || this.mode === "drive" || this.mode === "intro" || this.mode === "attract" || this.mode === "bossintro";
    if (playing && this.onFoot && this.mode !== "enter") mk.showKey(c.x, c.z, this.carY); else mk.hideKey();
    if (!playing || !this.bay) { mk.update(this.t, 0); return; }
    mk.update(this.t, this.parkT / 0.75);
    this.routeT -= dt;
    if (this.routeT <= 0 && this.mode === "drive" && this.bayOn) {
      this.routeT = 0.45;
      this.routeLen = route(c.x, c.z, this.bx, this.bz, this.map!.nx, this.map!.nz, this.routePts);
      const bl = this.map!.blocks[this.bay.block], inside = !!bl && c.x > bl.x0 - 1 && c.x < bl.x1 + 1 && c.z > bl.z0 - 1 && c.z < bl.z1 + 1;
      this.routeIn = inside;
      if (!inside && Math.hypot(this.bx - c.x, this.bz - c.z) > 12) mk.setRoute(this.routePts, (x, z) => this.groundY(x, z)); else mk.clearRoute();
    }
    if (this.mode !== "drive" || !this.bayOn) { if (this.mode !== "drive") mk.clearRoute(); mk.arrow.visible = false; return; }
    // the arrow floating over the car points along the route
    along(this.routePts, c.x, c.z, 12, AO);
    const d = Math.hypot(this.bx - c.x, this.bz - c.z), a = d < 14 || this.routeIn ? Math.atan2(this.bx - c.x, this.bz - c.z) : Math.atan2(AO.x - c.x, AO.z - c.z);
    mk.arrow.visible = d > 5; mk.arrow.position.set(c.x, this.carY + (this.rig?.roof ?? 1.4) + 1.6 + Math.sin(this.t * 4) * 0.12, c.z); mk.arrow.rotation.y = a;
  }

  // ---------------------------------------------------------------- the camera
  private updateCamera(dt: number) {
    const cam = this.camera, c = this.car;
    const portrait = this.w < this.h, zoom = portrait ? 1.28 : 1;
    let px = 0, py = 0, pz = 0, lx = 0, ly = 0, lz = 0, snap = false;
    const tx = this.onFoot ? this.rx : c.x, tz = this.onFoot ? this.rz : c.z;
    switch (this.mode) {
      case "attract": {
        const a = this.t * 0.1 + 0.6, r = 13 * zoom;
        px = c.x + Math.sin(a) * r; py = 4.2 * zoom; pz = c.z + Math.cos(a) * r; lx = c.x; ly = 1.1; lz = c.z; snap = true; break;
      }
      case "intro": {
        // from wherever the camera was, up and over the bay (or the boss), then down behind Rook
        const t = clamp(this.modeT / this.introDur, 0, 1);
        const gx = this.boss && this.job.mission === "boss" ? this.boss.car.x : this.bay ? this.bx : c.x, gz = this.boss && this.job.mission === "boss" ? this.boss.car.z : this.bay ? this.bz : c.z;
        const dx = gx - this.rx, dz = gz - this.rz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
        const ox = gx - ux * 18, oy = 22 + Math.min(18, dl * 0.08), oz = gz - uz * 18;
        const yaw = Math.atan2(c.x - this.rx, c.z - this.rz), wx = this.rx - Math.sin(yaw) * 7.4 * zoom, wy = 6.6 * zoom, wz = this.rz - Math.cos(yaw) * 7.4 * zoom;
        if (t < 0.42) { const k = ease(t / 0.42); px = this.from.x + (ox - this.from.x) * k; py = this.from.y + (oy - this.from.y) * k; pz = this.from.z + (oz - this.from.z) * k; lx = this.fromLook.x + (gx - this.fromLook.x) * k; ly = this.fromLook.y + (0 - this.fromLook.y) * k; lz = this.fromLook.z + (gz - this.fromLook.z) * k; }
        else if (t < 0.56) { const k = (t - 0.42) / 0.14; px = ox + ux * k * 2; py = oy - k; pz = oz + uz * k * 2; lx = gx; ly = 0; lz = gz; }
        else { const k = ease((t - 0.56) / 0.44), hx = ox + ux * 2, hy = oy - 1, hz = oz + uz * 2; px = hx + (wx - hx) * k; py = hy + (wy - hy) * k + Math.sin(k * Math.PI) * 6; pz = hz + (wz - hz) * k; lx = gx + (this.rx - gx) * k; ly = 1.2 * k; lz = gz + (this.rz - gz) * k; }
        this.camYaw = yaw; snap = true; break;
      }
      case "walk": case "enter": {
        if (this.mode === "walk" && this.rookSp > 0.5) this.camYaw += angTo(this.camYaw, this.ra) * lerpK(1.6, dt);
        const r = 7.4 * zoom; px = tx - Math.sin(this.camYaw) * r; py = 6.6 * zoom; pz = tz - Math.cos(this.camYaw) * r; lx = tx + Math.sin(this.camYaw) * 2; ly = 1.2; lz = tz + Math.cos(this.camYaw) * 2; break;
      }
      case "drive": {
        const sp = Math.abs(c.speed), back = c.speed < -1;
        const head = back ? c.a : (c.speedAbs > 3 ? Math.atan2(c.vx, c.vz) : c.a);
        this.camYaw += angTo(this.camYaw, head) * lerpK(c.input.hand ? 2 : 3.4, dt);
        let dist = (8.6 + sp * 0.14) * zoom, hgt = (5.8 + sp * 0.05) * zoom, ahead = 4;
        let mx = c.x, mz = c.z;
        if (this.bayOn && this.bay) {
          const d = Math.hypot(this.bx - c.x, this.bz - c.z), k = clamp((20 - d) / 13, 0, 1) * clamp(1 - sp / 16, 0, 1);
          hgt += 8 * k * zoom; dist -= 3.4 * k; ahead -= 3 * k; mx += (this.bx - c.x) * 0.35 * k; mz += (this.bz - c.z) * 0.35 * k;
        }
        const b = this.boss; if (b && b.alive) { const d = Math.hypot(b.car.x - c.x, b.car.z - c.z); if (d < 40) { hgt += 3 * zoom; dist += 3; } }
        if (this.camTop) { hgt = 24 * zoom; dist = 5; ahead = 1; }
        px = mx - Math.sin(this.camYaw) * dist; py = this.carY + hgt; pz = mz - Math.cos(this.camYaw) * dist;
        lx = mx + Math.sin(this.camYaw) * ahead; ly = this.carY + 1; lz = mz + Math.cos(this.camYaw) * ahead;
        this.fovKick += ((this.nitroOn ? 10 : 0) + sp * 0.18 - this.fovKick) * lerpK(3, dt);
        break;
      }
      case "bossintro": {
        const b = this.boss!, t = clamp(this.modeT / 2.8, 0, 1), fa = b.car.a, d = 12 - t * 4, side = 0.5 - t * 0.9;
        px = b.car.x + Math.sin(fa + side) * d; py = (b.rig.m.fly ? 9 : 1.4) + t * 1.5; pz = b.car.z + Math.cos(fa + side) * d;
        lx = b.car.x; ly = b.rig.m.fly ? 10 : 2.4; lz = b.car.z; snap = true; break;
      }
      case "parked": {
        const t = this.modeT, a0 = Math.atan2(this.from.x - c.x, this.from.z - c.z), a = a0 + ease(Math.min(1, t / 2.3)) * 1.1, r = 7.5 * zoom - Math.min(1, t / 2.3) * 1.5;
        const k = ease(Math.min(1, t / 0.6));
        px = c.x + Math.sin(a) * r; py = this.carY + 2.6 * zoom + 1.2 * (1 - k); pz = c.z + Math.cos(a) * r; lx = c.x; ly = this.carY + 0.9; lz = c.z;
        if (k < 1) { px = this.from.x + (px - this.from.x) * k; py = this.from.y + (py - this.from.y) * k; pz = this.from.z + (pz - this.from.z) * k; }
        snap = true; break;
      }
      case "fail": {
        const t = ease(Math.min(1, this.modeT / 2.6)), fx = this.onFoot ? this.rx : c.x, fz = this.onFoot ? this.rz : c.z;
        px = this.from.x + (fx + (this.from.x - fx) * 1.3 - this.from.x) * t; py = this.from.y + 7 * t; pz = this.from.z + (fz + (this.from.z - fz) * 1.3 - this.from.z) * t;
        lx = fx; ly = 1; lz = fz; snap = true; break;
      }
      case "stageclear": {
        const t = Math.min(1, this.modeT / 3.8), k = ease(t), a = this.camYaw + Math.PI + t * 1.6, r = 10 + k * 40;
        px = c.x + Math.sin(a) * r; py = 3 + k * 46; pz = c.z + Math.cos(a) * r; lx = c.x; ly = k * 8; lz = c.z;
        const e = ease(Math.min(1, this.modeT / 0.8)); px = this.from.x + (px - this.from.x) * e; py = this.from.y + (py - this.from.y) * e; pz = this.from.z + (pz - this.from.z) * e;
        snap = true; break;
      }
    }
    if (this.camHold) { px = this.camHold.x; py = this.camHold.y; pz = this.camHold.z; lx = this.camHold.lx; ly = this.camHold.ly; lz = this.camHold.lz; snap = true; }
    if (snap) { this.cam.set(px, py, pz); this.look.set(lx, ly, lz); }
    else { const k = lerpK(this.mode === "drive" ? 7 : 6, dt); this.cam.x += (px - this.cam.x) * k; this.cam.y += (py - this.cam.y) * k; this.cam.z += (pz - this.cam.z) * k; this.look.x += (lx - this.look.x) * k * 1.3; this.look.y += (ly - this.look.y) * k * 1.3; this.look.z += (lz - this.look.z) * k * 1.3; }
    // keep the camera out of buildings a little: lift it over anything tall right behind
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const sh = this.shake * this.shake * 0.6;
    cam.position.set(this.cam.x + (Math.random() - 0.5) * sh, this.cam.y + (Math.random() - 0.5) * sh, this.cam.z + (Math.random() - 0.5) * sh);
    cam.lookAt(this.look);
    // whatever stands between the camera and you dithers away
    const see = this.mode === "walk" || this.mode === "enter" || this.mode === "drive" || this.mode === "intro" || this.mode === "attract";
    SEE.cam.value.copy(cam.position);
    if (see) SEE.focus.value.set(this.onFoot ? this.rx : this.car.x, 1.2, this.onFoot ? this.rz : this.car.z); else SEE.focus.value.copy(cam.position);
    if (this.mode !== "drive") this.fovKick += (0 - this.fovKick) * lerpK(3, dt);
    const fov = this.fovBase + this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); POINT_SCALE.value = (this.h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)); }
  }

  // ---------------------------------------------------------------- the overlay: pop-ups, health bars, the radar
  private drawOverlay(dt: number) {
    const g = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = this.dpr;
    g.clearRect(0, 0, W, H);
    const project = (x: number, y: number, z: number) => { V1.set(x, y, z).project(this.camera); return V1.z < 1 && V1.z > -1 ? [(V1.x * 0.5 + 0.5) * W, (-V1.y * 0.5 + 0.5) * H] : null; };
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    // pop-ups
    for (const p of this.pops) {
      if (!p.on) continue; p.t += dt; if (p.t > 1.3) { p.on = false; continue; }
      const q = project(p.x, p.y + p.t * 1.6, p.z); if (!q) continue;
      const a = p.t < 1 ? 1 : 1 - (p.t - 1) / 0.3, sc = p.t < 0.15 ? 0.6 + p.t / 0.15 * 0.4 : 1;
      g.globalAlpha = a; g.font = `${Math.round((p.big ? 26 : 19) * s * sc)}px ${this.font}`;
      g.lineWidth = 5 * s; g.strokeStyle = "rgba(20,10,30,.85)"; g.strokeText(p.text, q[0], q[1]); g.fillStyle = p.color; g.fillText(p.text, q[0], q[1]);
    }
    g.globalAlpha = 1;
    const live = this.mode === "walk" || this.mode === "drive" || this.mode === "enter";
    if (!live) return;
    // health bars over hurt rides; "!" over lights that see you
    for (const f of this.foes) {
      if (!f.alive) continue;
      if ((f.kind === "gang" || f.hostile) && f.hp < f.maxHp) {
        const q = project(f.car.x, f.y + f.rig.roof + 1.3, f.car.z); if (q) { const bw = 46 * s, bh = 6 * s; g.fillStyle = "rgba(20,10,30,.7)"; g.fillRect(q[0] - bw / 2 - s, q[1] - s, bw + 2 * s, bh + 2 * s); g.fillStyle = "#FF5A3A"; g.fillRect(q[0] - bw / 2, q[1], (bw * Math.max(0, f.hp)) / f.maxHp, bh); }
      }
      if (f.sees) { const q = project(f.car.x, f.y + f.rig.roof + 1.8, f.car.z); if (q) this.bang(q[0], q[1], s); }
    }
    for (const gd of this.guards) if (gd.sees) { const q = project(gd.x, 2.6, gd.z); if (q) this.bang(q[0], q[1], s); }
    if (!this.noRadar) this.radar(g, W, H, s);
  }
  private bang(x: number, y: number, s: number) {
    const g = this.ctx2; g.font = `${Math.round(30 * s)}px ${this.font}`; g.lineWidth = 5 * s; g.strokeStyle = "rgba(20,10,30,.9)"; g.strokeText("!", x, y); g.fillStyle = "#FF3A3A"; g.fillText("!", x, y);
  }
  /** the round radar: streets, the bay, the car, the Watch, guards, rides and the boss, turned to the camera */
  private radar(g: CanvasRenderingContext2D, W: number, H: number, s: number) {
    const m = this.map!, rad = (this.phone || this.w < 700 || this.h < 520 ? 46 : 62) * s, cx = W - rad - 14 * s, cy = (this.w < 620 ? 160 : this.h < 520 ? 78 : 106) * s + rad;
    const px = this.onFoot ? this.rx : this.car.x, pz = this.onFoot ? this.rz : this.car.z, range = 90, k = rad / range;
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), rx = -fz, rz = fx;
    const to = (x: number, z: number): [number, number] => { const dx = x - px, dz = z - pz; return [cx + (dx * rx + dz * rz) * k, cy - (dx * fx + dz * fz) * k]; };
    g.save(); g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fillStyle = "rgba(14,10,30,.62)"; g.fill(); g.clip();
    g.strokeStyle = "rgba(200,210,255,.28)"; g.lineWidth = R * k; g.lineCap = "butt";
    for (let i = 0; i <= m.nx; i++) { const a = to(i * P, 0), b = to(i * P, m.nz * P); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    for (let j = 0; j <= m.nz; j++) { const a = to(0, j * P), b = to(m.nx * P, j * P); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    const radar = this.pw.radar > 0;
    const dot = (x: number, z: number, r: number, c: string) => { const [a, b] = to(x, z); g.beginPath(); g.arc(a, b, r * s, 0, Math.PI * 2); g.fillStyle = c; g.fill(); };
    for (const f of this.foes) { if (!f.alive) continue; const d = Math.hypot(f.car.x - px, f.car.z - pz); if (!radar && d > 45 && !(f.kind === "gang" || f.hostile)) continue; dot(f.car.x, f.car.z, 3.4, f.kind === "watch" && !f.hostile ? "#5AA8FF" : "#FF4A3A"); }
    for (const gd of this.guards) if (radar || Math.hypot(gd.x - px, gd.z - pz) < 30) dot(gd.x, gd.z, 2.6, "#FFD23A");
    if (this.boss && this.boss.alive) dot(this.boss.car.x, this.boss.car.z, 6, "#FF2A4A");
    if (this.onFoot) dot(this.car.x, this.car.z, 3.5, "#3AE8C8");
    g.restore();
    // the bay: on the radar, or pinned to its edge
    if (this.bay && (this.bayOn || this.need > 0) && this.mode !== "walk") {
      let [a, b] = to(this.bx, this.bz); const dx = a - cx, dy = b - cy, dl = Math.hypot(dx, dy);
      if (dl > rad - 5 * s) { a = cx + (dx / dl) * (rad - 5 * s); b = cy + (dy / dl) * (rad - 5 * s); }
      g.fillStyle = this.bayOn ? MISSION[this.job.mission].col : "#9A9AAA"; g.strokeStyle = "#fff"; g.lineWidth = 2 * s;
      g.beginPath(); g.rect(a - 5 * s, b - 5 * s, 10 * s, 10 * s); g.fill(); g.stroke();
    }
    // you, in the middle, facing the way you're going
    const ha = (this.onFoot ? this.ra : this.car.a) - this.camYaw;
    g.save(); g.translate(cx, cy); g.rotate(-ha); g.beginPath(); g.moveTo(0, -7 * s); g.lineTo(5 * s, 5 * s); g.lineTo(0, 2.5 * s); g.lineTo(-5 * s, 5 * s); g.closePath(); g.fillStyle = "#FFFFFF"; g.fill(); g.restore();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2 * s; g.stroke();
  }

  // ---------------------------------------------------------------- the HUD
  private hud(dt: number) {
    this.hudT -= dt; if (this.hudT > 0) return; this.hudT = 0.1;
    const j = this.job, c = this.car, p = this.plan, b = this.boss;
    let goal = "", done = 0, total = 1;
    const name = carOf(this.carBody).name;
    if (this.onFoot && this.mode !== "parked") goal = j.mission === "heist" ? `Sneak to the ${name}` : `Walk to the ${name}`;
    else switch (j.mission) {
      case "getaway": if (this.need > 0) { goal = "Wreck the Crusher rides"; done = j.chasers - this.need; total = j.chasers; } else goal = "Now park it"; break;
      case "convoy": goal = "Deliver every car"; done = this.done; total = j.cars; break;
      case "boss": if (b && b.alive) { goal = `Wreck ${b.def.name}`; } else goal = "Park in the bay"; break;
      case "sneak": goal = "Park unseen"; break;
      case "heist": goal = "Get it to the bay"; break;
      default: goal = j.reverse ? "Back it into the bay" : j.parallel ? "Parallel park at the curb" : `Park the ${name}`;
    }
    if (j.mission === "convoy" && this.onFoot) { done = this.done; total = j.cars; }
    const powers: Partial<Record<PowerId, number>> = {};
    for (const k of Object.keys(this.pw) as PowerId[]) if (this.pw[k] > 0) powers[k] = this.pw[k];
    this.opts.onHud({
      mode: this.mode, label: p.label, land: p.land.name, stageName: p.name, twist: p.twist,
      jobI: this.jobI, jobs: p.jobs.length, mission: j.mission, jobName: j.name, goal, done, total,
      hearts: this.hearts, hp: clamp(c.hp / c.maxHp, 0, 1), nitro: this.nitro, kmh: Math.round(Math.abs(c.speed) * 3.6), timer: this.timer,
      alert: this.alert, showAlert: this.foes.some((f) => f.kind === "watch" && !f.hostile && f.alive) || this.guards.length > 0, park: clamp(this.parkT / 0.75, 0, 1),
      bossHp: b && b.alive && this.mode !== "bossintro" && this.mode !== "intro" ? b.hp / b.maxHp : -1, bossName: b?.def.name ?? "", onFoot: this.onFoot,
      dist: this.bay ? Math.round(this.onFoot ? Math.hypot(c.x - this.rx, c.z - this.rz) : this.routeIn || !this.routeLen ? Math.hypot(this.bx - c.x, this.bz - c.z) : this.routeLen) : 0,
      score: this.score, car: name, reverse: j.reverse, locked: this.need > 0, powers, bombs: this.opts.bombs[this.opts.bomb] ?? 0, cam: this.camTop, hostile: this.hostile,
    });
  }

  /** for the art scripts: what the camera sees along a ray, from where it is now. With two numbers, through that point
   *  of the screen (-1..1); with three, toward that world point. Returns the distance to the first solid thing hit
   *  (Infinity for none) and whether that thing is the player's car. */
  probe(x: number, y: number, z?: number): [number, boolean] {
    const rc = this.probeRc || (this.probeRc = new THREE.Raycaster());
    // the frames since the last render moved things without updating their world matrices
    this.scene.updateMatrixWorld(); this.camera.updateMatrixWorld();
    if (z === undefined) rc.setFromCamera(new THREE.Vector2(x, y), this.camera);
    else rc.set(this.camera.position, V1.set(x, y, z).sub(this.camera.position).normalize());
    rc.far = 400; rc.camera = this.camera;
    // solid meshes only (no particles, sprites, lines or see-through glows)
    const list: THREE.Object3D[] = [];
    this.scene.traverseVisible((o) => {
      const mo = o as THREE.Mesh; if (!mo.isMesh) return;
      const m = Array.isArray(mo.material) ? mo.material[0] : mo.material;
      if (m && !(m.transparent && m.opacity < 0.7) && m.depthWrite) list.push(o);
    });
    for (const h of rc.intersectObjects(list, false)) {
      const o = h.object;
      let p: THREE.Object3D | null = o, mine = false;
      while (p) { if (this.rig && p === this.rig.group) { mine = true; break; } p = p.parent; }
      return [h.distance, mine];
    }
    return [Infinity, false];
  }
  private probeRc: THREE.Raycaster | null = null;

  dispose() {
    this.stop(); this.gov.dispose(); this.flushTotals();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKeyUp); window.removeEventListener("blur", this.onBlur);
    this.clearJob();
    for (const k of this.kept) k.rig.dispose(); for (const tr of this.traffic) tr.rig.dispose();
    this.view?.dispose(); this.scen?.dispose(); this.markers.dispose(); this.rook.dispose();
    this.puffs.dispose(this.scene); this.glows.dispose(this.scene); this.sparks.dispose(this.scene); this.rings.dispose(this.scene); this.debris.dispose(this.scene); this.streaks.dispose(this.scene); this.skids.dispose(this.scene); this.weather.dispose(this.scene);
    for (const im of [this.shotMesh, this.mineMesh, this.oilMesh, this.spikeMesh]) { im.geometry.dispose(); (im.material as THREE.Material).dispose(); im.dispose(); }
    this.trafficTrim.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}
