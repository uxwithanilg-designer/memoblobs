// Sinkhole Havoc — the game. You are a sinkhole roaming a living 3D city seen from above: anything that fits through
// your rim tips in and drops down (people, dogs, cows, bikes, cars, buses, trains, trees, houses, towers and, in the
// end, the titan), and the more you swallow the wider you grow. Rival holes roam the same streets — the bigger hole
// swallows the smaller — and your hole spits what it swallowed back out as ammo (seven guns) and throws bombs that
// topple buildings into rubble you can swallow. Every stage is a named operation of phases in fresh districts —
// Feast, Hit List, Hole Brawl, Coin Rush, Demolition, Train Heist, Sky Drop — and a titan boss; the next phase and
// stage begin by themselves. Coins, lives, power-ups (magnet, turbo, mega, shield, freeze, frenzy), bomb and ammo
// crates lie about the streets. The camera flies over every new district, dips low and slows down when something big
// goes in, chases whoever swallows you, looks up at every titan and circles you when a phase is won.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { City, layout, MAX_HOLES, type Layout } from "./city";
import { World, shapeOf, type Obj } from "./world";
import { MODELS } from "./models";
import { worldUniforms, type WorldUniforms } from "./mat";
import { HoleFx } from "./holes";
import { Titan } from "./boss";
import { Blasts, Fx } from "./fx";
import { glowTex, puffTex } from "./kit";
import { stagePlan, rng, type PhaseKind, type PhasePlan, type StagePlan } from "./stages";
import { lightFor, type Mood, type Realm } from "./realms";
import { SKINS, ammoCap, bombCap, bombOf, gunOf, skinOf, type BombDef, type BombId, type Gun, type GunId, type Skin, type SkinId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type SinkSfx } from "./sound";

export type Mode = "attract" | "intro" | "play" | "eaten" | "phaseEnd" | "bossOut";
export type PowerId = "magnet" | "turbo" | "mega" | "shield" | "freeze" | "frenzy";
const POWERS: PowerId[] = ["magnet", "turbo", "mega", "shield", "freeze", "frenzy"];
export const POWER_SECS: Record<PowerId, number> = { magnet: 12, turbo: 10, mega: 10, shield: 10, freeze: 6, frenzy: 12 };
export const POWER_COLOR: Record<PowerId, string> = { magnet: "#b06aff", turbo: "#5aff8a", mega: "#ff9a2a", shield: "#5ad8ff", freeze: "#bfefff", frenzy: "#ffcf3a" };
const POWER_NAME: Record<PowerId, string> = { magnet: "Magnet", turbo: "Turbo", mega: "Mega size", shield: "Shield", freeze: "Freeze", frenzy: "Coin frenzy" };
const RIVAL_NAMES = ["Mega Maw", "Captain Crater", "Sir Swallows", "Pothole Pete", "Void Vinny", "Abyss Annie", "Hungry Hank", "Slurpy", "Crunch Lord", "Big Gulp", "Mr. Munch", "Nom Nom", "The Pit", "Sinky", "Cosmo", "Grubby", "Duke Deep", "Lady Gobble", "Chompers", "Bottomless Bo", "Vortex Vic", "Muncho", "Burp Boss", "Glutton", "Pit Viper", "Doughnut", "Gaping Gus", "Crumbs", "Rumble", "Deep Dish"];

export const FIT = 0.92, MAX_LV = 26;
export const radOf = (lv: number) => 0.8 * Math.pow(1.15, lv - 1);
const needOf = (lv: number) => 1.5 * radOf(lv) ** 2;
const speedOf = (r: number) => 5.6 + r * 0.42;
/** the size a hole must be to swallow a thing of footprint s */
export const sizeFor = (s: number) => { let l = 1; while (l < MAX_LV && radOf(l) * FIT < s) l++; return l; };

export interface Hole {
  on: boolean; i: number; me: boolean; name: string; skin: Skin; a: THREE.Color; b: THREE.Color;
  x: number; z: number; vx: number; vz: number; level: number; prog: number; r: number;
  dead: boolean; deadT: number; shield: number; stun: number; frozen: number; spawnT: number;
  ammo: number; gunCD: number; bombCD: number; think: number; tx: number; tz: number; goal: number; eats: number; aiK: number; guns: boolean; dropT: number; hit: number;
}
export interface Hud {
  stage: number; stageName: string; district: string; phase: number; phases: number; kind: PhaseKind; title: string; prog: number; progText: string;
  level: number; levelProg: number; lives: number; coins: number; ammo: number; ammoCap: number; bombs: number; bombCap: number; gun: string; bomb: BombId;
  powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number; down: boolean; need: number } | null; mode: Mode; remix: boolean;
  leaders: { name: string; level: number; me: boolean; color: string }[]; rank: number; alive: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; district: string; phases: number; fresh: boolean; restart: boolean }
  | { k: "phase"; no: number; of: number; kind: PhaseKind; title: string; hint: string; district: string }
  | { k: "phaseDone"; no: number; coins: number } | { k: "stageDone"; n: number; name: string; coins: number; score: number }
  | { k: "fail"; why: string } | { k: "eaten"; by: string; lives: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string; need: number }
  | { k: "warn"; text: string } | { k: "pickup"; what: string; color: string } | { k: "size"; n: number } | { k: "feed"; text: string; me: boolean } | { k: "combo"; n: number };
export interface GameOptions {
  stage: number; phase: number; lives: number; coins: number; bombs: number; autoFire: boolean;
  skin: SkinId; gun: GunId; bomb: BombId; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void; onBombs: (n: number) => void;
  onCheckpoint: (stage: number, phase: number) => void; onTotals?: (eaten: number, rivals: number, titans: number) => void;
}
interface Shot { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; dmg: number; owner: number; pierce: number; splash: number; home: number; lob: boolean; col: THREE.Color; size: number; hitB: number }
interface Bomb { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; def: BombDef; owner: number; r: number }
interface Warn { on: boolean; x: number; z: number; r: number; t: number; max: number; kind: 0 | 1 }
interface Pop { x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
type Cine = { kind: "stage" | "intro" | "gulp" | "rival" | "eaten" | "boss" | "bossDown" | "phaseEnd" | "bossOut" | "attract"; t: number; dur: number; x: number; z: number; by?: number };

const tV = new THREE.Vector3(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tS = new THREE.Vector3(), tC = new THREE.Color();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0), FROST = new THREE.Color(0.75, 0.95, 1);
const COIN_FOR: Record<string, number> = { person: 0.25, animal: 0.4, prop: 0.25, plant: 0.25, vehicle: 1, train: 2, boat: 1.5, building: 3, landmark: 25, rubble: 0.2, drop: 2, pickup: 0 };

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  private quality: Quality; private pr: number; private gov: FrameGovernor; phone: boolean;
  private hemi: THREE.HemisphereLight; private sunL: THREE.DirectionalLight; private amb: THREE.AmbientLight;
  private w = 1; private h = 1; private dpr = 1; private raf = 0; private last = 0; private running = false;
  // world
  plan!: StagePlan; phase!: PhasePlan; realm!: Realm; L!: Layout;
  city: City; world: World; holeFx: HoleFx; wu: WorldUniforms; fx: Fx; glow: Fx; blasts: Blasts;
  private shotMesh: THREE.InstancedMesh; private warnMesh: THREE.InstancedMesh; private markMesh: THREE.InstancedMesh;
  titan: Titan | null = null;
  // state
  mode: Mode = "attract"; stage = 1; phaseI = 0; time = 0; private slow = 1; cine: Cine | null = null; private endT = 0;
  holes: Hole[] = []; hero!: Hole; private shots: Shot[] = []; private bombsL: Bomb[] = []; private warns: Warn[] = []; private pops: Pop[] = []; private wobblers: Obj[] = [];
  lives = START_LIVES; coins = 0; bombs = 3; prog = 0; private coinFrac = 0; private progDone = false; private eatenN = 0; private rivalsN = 0; private titansN = 0;
  powers: Record<PowerId, number> = { magnet: 0, turbo: 0, mega: 0, shield: 0, freeze: 0, frenzy: 0 };
  private rivalsLeft = 0; private dropT = 0; private skyT = 0; private trainT = 0; private pickT = 0; private hudT = 0; private comboN = 0; private comboT = 0; private shakeK = 0; private screamT = 0; private gulpT = 0; private phaseCoins = 0;
  private boss = { on: false, hp: 1, max: 1, x: 0, z: 0, face: 0, state: "walk" as "walk" | "stomp" | "barrage" | "down" | "sink", t: 0, cd: 3, walk: 0, windup: 0, downK: 0, stomp: 0, plates: 0, sinkT: 0, name: "", hit: 0 };
  assist = 1; private gun: Gun; private bombDef: BombDef; private bossIntro = false;
  // input
  keys = new Set<string>(); stickX = 0; stickZ = 0; autopilot = false; /** tests and clips: the autopilot plays every phase */ bot = false; autoFire = true; private mouseOn = false; private mouseX = 0; private mouseZ = 0; private fireHeld = false;
  // camera
  private camPos = new THREE.Vector3(0, 40, 30); private camLook = new THREE.Vector3(); private zoomBump = 0; private lowK = 0;
  noOverlay = false; /** art and clips: force a time of day */ moodOverride: Mood | null = null;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone();
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = "sh-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "sh-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 3200);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.3); this.scene.add(this.amb);
    this.sunL = new THREE.DirectionalLight(0xffffff, 2); this.scene.add(this.sunL); this.scene.add(this.sunL.target);
    if (this.renderer.shadowMap.enabled) { this.sunL.castShadow = true; const s = this.sunL.shadow; s.mapSize.set(this.quality === "high" ? 2048 : 1024, this.quality === "high" ? 2048 : 1024); s.camera.near = 1; s.camera.far = 400; s.bias = -0.0008; s.normalBias = 0.12; }
    this.scene.fog = new THREE.Fog(0xffffff, 200, 700);
    this.wu = worldUniforms();
    this.city = new City(this.scene, this.quality === "low");
    this.world = new World(this.scene, this.wu, this.renderer.shadowMap.enabled, this.city.u.uHoles);
    this.holeFx = new HoleFx(this.scene, MAX_HOLES);
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 500 : 1000, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 600 : 1200, true);
    this.blasts = new Blasts(this.scene, this.quality === "low" ? 50 : 90); this.blasts.glow = this.glow;
    this.shotMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 160);
    this.shotMesh.frustumCulled = false; this.shotMesh.count = 160; this.shotMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 160; i++) this.shotMesh.setMatrixAt(i, HIDE); this.scene.add(this.shotMesh);
    const rg = new THREE.RingGeometry(0.82, 1, 48); rg.rotateX(-Math.PI / 2);
    this.warnMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), 48);
    this.warnMesh.frustumCulled = false; this.warnMesh.count = 48; this.warnMesh.renderOrder = 4; this.warnMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 48; i++) this.warnMesh.setMatrixAt(i, HIDE); this.scene.add(this.warnMesh);
    const cg = new THREE.CircleGeometry(1, 40); cg.rotateX(-Math.PI / 2);
    this.markMesh = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }), 48);
    this.markMesh.frustumCulled = false; this.markMesh.count = 48; this.markMesh.renderOrder = 3; this.markMesh.setColorAt(0, tC.setRGB(1, 1, 1)); for (let i = 0; i < 48; i++) this.markMesh.setMatrixAt(i, HIDE); this.scene.add(this.markMesh);
    for (let i = 0; i < MAX_HOLES; i++) this.holes.push(this.blankHole(i));
    this.hero = this.holes[0]; this.hero.me = true;
    for (let i = 0; i < 160; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, owner: 0, pierce: 0, splash: 0, home: -1, lob: false, col: new THREE.Color(), size: 0.4, hitB: -1 });
    for (let i = 0; i < 16; i++) this.bombsL.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, def: bombOf("quake"), owner: 0, r: 1 });
    for (let i = 0; i < 48; i++) this.warns.push({ on: false, x: 0, z: 0, r: 1, t: 0, max: 1, kind: 0 });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.bombs = opts.bombs; this.autoFire = opts.autoFire;
    this.gun = gunOf(opts.gun); this.bombDef = bombOf(opts.bomb);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer); this.renderer.domElement.addEventListener("pointermove", this.onMove);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") (window as unknown as { __sink: Game }).__sink = this;
  }
  private blankHole(i: number): Hole {
    return { on: false, i, me: false, name: "", skin: SKINS[0], a: new THREE.Color(), b: new THREE.Color(), x: 0, z: 0, vx: 0, vz: 0, level: 1, prog: 0, r: radOf(1), dead: false, deadT: 0, shield: 0, stun: 0, frozen: 0, spawnT: 0, ammo: 0, gunCD: 0, bombCD: 0, think: 0, tx: 0, tz: 0, goal: -1, eats: 0, aiK: 1, guns: false, dropT: 0, hit: 0 };
  }
  private up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get ammoMax() { return ammoCap(this.up("ammo")); }
  get bombMax() { return bombCap(this.up("bombs")); }
  setLoadout(o: { skin: SkinId; gun: GunId; bomb: BombId; upgrades: Record<UpgradeId, number>; autoFire: boolean }) {
    this.opts.skin = o.skin; this.opts.gun = o.gun; this.opts.bomb = o.bomb; this.opts.upgrades = o.upgrades; this.autoFire = o.autoFire;
    this.gun = gunOf(o.gun); this.bombDef = bombOf(o.bomb); this.paintHero();
  }
  private paintHero() { const s = skinOf(this.opts.skin); this.hero.skin = s; this.hero.a.set(s.a); this.hero.b.set(s.b); }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.stickX = 0; this.stickZ = 0; this.fireHeld = false; this.mouseOn = false; }
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.frame(dt); this.render(); };
  render() { this.renderer.render(this.scene, this.camera); if (!this.noOverlay) this.drawOverlay(); }
  /** from the home screen into the game: the phase starts fresh with its fly-in */
  play() { this.load(this.stage, this.phaseI, "intro"); }

  // ---------------------------------------------------------------- stages and phases
  load(n: number, phase: number, mode: "attract" | "intro", restart = false) {
    this.stage = n; this.plan = stagePlan(n); this.phaseI = Math.min(phase, this.plan.phases.length - 1); this.phase = this.plan.phases[this.phaseI]; this.realm = this.plan.realm;
    this.mode = mode === "attract" ? "attract" : "intro";
    this.autopilot = mode === "attract" || this.bot;
    const ph = this.phase, R = rng(ph.seed ^ 0x2f1);
    this.L = layout(this.plan, ph);
    if (ph.kind === "hunt") {
      const set = new Set(ph.target); let n = 0; for (const sp of this.L.spawns) if (set.has(sp.id)) n++;
      for (let k = n; k < Math.ceil(ph.goal * 1.4); k++) {
        const id = ph.target[Math.floor(R() * ph.target.length)], cat = MODELS[id]?.cat, x = (R() * 2 - 1) * (this.L.half - 4), z = (R() * 2 - 1) * (this.L.half - 4);
        this.L.spawns.push({ id, x, z, ry: R() * 6.28, sc: 1, mv: cat === "person" || cat === "animal" ? "wander" : "none", rect: [x - 8, z - 8, x + 8, z + 8], speed: 1.3, park: cat === "vehicle" });
      }
    }
    const light = lightFor(this.realm, this.moodOverride ?? ph.mood);
    this.city.build(this.L, this.plan, light);
    this.world.reset(this.L.edge, this.realm, this.L.spawns);
    for (const [id, c] of [["rubble", 260], ["coin", 700], ["cash", 40], ["gem", 16], ["power", 16], ["heart", 6], ["bombcrate", 16], ["ammo", 16], ["gift", 40], ["meteor", 30]] as [string, number][]) this.world.batch(id, c);
    // light, sky and fog
    this.hemi.color.set(light.hemi[0]); this.hemi.groundColor.set(light.hemi[1]); this.hemi.intensity = light.hemiI;
    this.amb.intensity = light.amb; this.sunL.color.set(light.sun); this.sunL.intensity = light.sunI;
    const fog = this.scene.fog as THREE.Fog; fog.color.set(light.fog); fog.near = this.L.edge * 0.9 + 60; fog.far = this.L.edge * 2.2 + 260;
    this.renderer.setClearColor(light.fog); this.renderer.toneMappingExposure = light.exposure;
    this.wu.uNight.value = light.night; this.wu.uGlassB.value.set(light.night > 0.6 ? "#3a4a7a" : light.sky[1]); this.wu.uGlassA.value.set(light.night > 0.6 ? "#141a2e" : "#2a4a6a");
    // reset the round's state
    this.time = 0; this.slow = 1; this.prog = 0; this.progDone = false; this.phaseCoins = 0; this.comboN = 0; this.shakeK = 0; this.wobblers.length = 0;
    for (const s of this.shots) s.on = false; for (const b of this.bombsL) b.on = false; for (const w of this.warns) w.on = false; this.pops.length = 0;
    this.fx.clear(); this.glow.clear(); this.blasts.clear();
    for (const k of POWERS) this.powers[k] = 0;
    for (const h of this.holes) { h.on = false; h.dead = false; this.holeFx.hide(h.i); this.city.setHole(h.i, 0, 0, 0); }
    // you: in the middle of a road crossing near the centre
    const hero = this.hero, start = 1 + this.up("start") + (ph.startLv - 1);
    const ri = Math.floor(this.L.roadsX.length / 2) - (R() < 0.5 ? 1 : 0), rj = Math.floor(this.L.roadsZ.length / 2) + (R() < 0.5 ? 0 : 1) - 1;
    this.resetHole(hero, this.L.roadsX[Math.max(0, ri)], this.L.roadsZ[Math.max(0, Math.min(this.L.roadsZ.length - 1, rj))], start);
    hero.me = true; hero.name = "You"; this.paintHero(); hero.ammo = Math.min(this.ammoMax, 12 + this.up("ammo") * 3); hero.spawnT = 0;
    if (!restart && mode !== "attract") this.lives = Math.max(1, this.lives);
    // rivals
    this.rivalsLeft = ph.kind === "brawl" ? ph.goal + 3 + Math.round(this.plan.d * 3) : 0;
    const nr = ph.kind === "brawl" ? Math.min(ph.rivals, 6 + Math.round(this.plan.d * 2)) : ph.rivals;
    for (let k = 0; k < nr; k++) this.addRival(R, ph.kind === "brawl" ? Math.max(1, start + Math.floor(R() * 3) - 1) : 1 + Math.floor(R() * 2), true);
    this.dropT = 3; this.skyT = 2.5; this.trainT = 0; this.pickT = 0;
    // what the phase is about
    this.markTargets();
    this.bigCount = 0; this.carCount = 0; this.regrowT = 2;
    for (const o of this.world.objs) if (o && o.on) { if (o.def.cat === "building") this.bigCount++; else if (o.mv === "car") this.carCount++; }
    this.spawnPickups(R, ph.kind === "rush" ? 1.8 : 1);
    // the titan
    this.titan?.dispose(); this.titan = null; this.boss.on = false; this.bossIntro = false; this.respawnQ.length = 0;
    if (ph.kind === "boss") this.spawnTitan(R);
    // camera: fly in
    this.camLook.set(hero.x, 0, hero.z);
    if (mode === "attract") { this.cine = { kind: "attract", t: 0, dur: 1e9, x: hero.x, z: hero.z }; this.camPos.set(hero.x + 30, 30, hero.z + 40); }
    else {
      const first = this.phaseI === 0;
      this.cine = { kind: first ? "stage" : "intro", t: 0, dur: first ? 4.6 : 3.2, x: this.L.landmark?.x ?? 0, z: this.L.landmark?.z ?? 0 };
      if (first || restart) this.opts.onEvent({ k: "stage", n, name: this.plan.name, district: ph.district, phases: this.plan.phases.length, fresh: phase === 0 && !restart, restart });
      this.opts.onEvent({ k: "phase", no: this.phaseI + 1, of: this.plan.phases.length, kind: ph.kind, title: ph.title, hint: ph.hint, district: ph.district });
      sfx(first ? "start" : "phase");
      this.opts.onCheckpoint(n, this.phaseI);
    }
    this.emitHud(true);
  }
  private resetHole(h: Hole, x: number, z: number, lv: number) {
    Object.assign(h, { on: true, x, z, vx: 0, vz: 0, level: lv, prog: 0, r: radOf(lv), dead: false, deadT: 0, shield: 0, stun: 0, frozen: 0, spawnT: 0, gunCD: 0, bombCD: 4, think: 0, tx: x, tz: z, goal: -1, eats: 0, hit: 0 });
  }
  private addRival(R: () => number, lv: number, initial: boolean) {
    const h = this.holes.find((x) => !x.on && !x.me); if (!h) return null;
    // somewhere away from you
    let x = 0, z = 0;
    for (let t = 0; t < 12; t++) { x = (R() * 2 - 1) * (this.L.half - 6); z = (R() * 2 - 1) * (this.L.half - 6); if (Math.hypot(x - this.hero.x, z - this.hero.z) > 30 + this.hero.r * 2) break; }
    this.resetHole(h, x, z, Math.max(1, Math.min(MAX_LV - 4, lv)));
    const sk = SKINS[Math.floor(R() * SKINS.length)];
    h.me = false; h.skin = sk; h.a.set(sk.a).offsetHSL((R() - 0.5) * 0.08, 0, 0); h.b.set(sk.b);
    if (h.a.equals(this.hero.a)) h.a.offsetHSL(0.5, 0, 0);
    const used = new Set(this.holes.filter((o) => o.on && o !== h).map((o) => o.name)); let nm = RIVAL_NAMES[Math.floor(R() * RIVAL_NAMES.length)]; for (let t = 0; t < 8 && used.has(nm); t++) nm = RIVAL_NAMES[Math.floor(R() * RIVAL_NAMES.length)];
    h.name = nm; h.aiK = (0.82 + R() * 0.16) * (0.75 + this.assist * 0.25); h.guns = this.phase.rivalGuns && R() < 0.7; h.ammo = h.guns ? 20 : 0;
    h.think = R() * 0.3; h.spawnT = initial ? 0 : 1.2; h.shield = initial ? 0 : 2;
    if (!initial) { this.glow.burst(x, 1, z, 14, 6, 0.8, 2.2, 0xffffff, 0, 2); if (this.mode !== "attract") sfx("respawn", { gain: 0.5, pan: this.pan(x) }); }
    return h;
  }
  /** mark what the phase asks for: hunt targets, demolition towers */
  private markTargets() {
    const ph = this.phase, objs = this.world.objs;
    if (ph.kind === "hunt") {
      const set = new Set(ph.target);
      for (const o of objs) if (o && o.on && set.has(o.id)) o.tag = 1;
    }
    if (ph.kind === "demolish") {
      const bl = objs.filter((o) => o && o.on && o.def.cat === "building").sort((a, b) => b.s * b.h - a.s * a.h);
      for (let k = 0; k < Math.min(bl.length, ph.goal + 2); k++) { const o = bl[k]; o.tag = 2; o.maxHp = o.hp = (40 + o.s * o.s * 2) * (1 + this.plan.d * 0.4); }
    }
  }
  private spawnPickups(R: () => number, k: number) {
    const L = this.L;
    // coin trails along road stretches
    const trails = Math.round((6 + L.n * 2) * k);
    for (let t = 0; t < trails; t++) {
      const alongX = R() < 0.5, line = alongX ? L.roadsZ[Math.floor(R() * L.roadsZ.length)] : L.roadsX[Math.floor(R() * L.roadsX.length)];
      const s0 = (R() * 2 - 1) * (L.half - 20), cnt = 6 + Math.floor(R() * 7), lane = (R() - 0.5) * 4;
      for (let c = 0; c < cnt; c++) { const u = s0 + c * 2.2; this.pickup("coin", alongX ? u : line + lane, alongX ? line + lane : u, 1); }
    }
    for (let c = 0; c < Math.round(4 * k); c++) this.pickup("cash", (R() * 2 - 1) * L.half * 0.9, (R() * 2 - 1) * L.half * 0.9, 5);
    if (R() < 0.6) this.pickup("gem", (R() * 2 - 1) * L.half * 0.9, (R() * 2 - 1) * L.half * 0.9, 25);
    for (let c = 0; c < 4 + L.n; c++) this.powerUp(R);
    if (R() < 0.7) this.pickup("heart", (R() * 2 - 1) * L.half * 0.8, (R() * 2 - 1) * L.half * 0.8, 0);
    const crates = this.phase.kind === "demolish" || this.phase.kind === "boss" ? 7 : 3;
    for (let c = 0; c < crates; c++) { this.pickup("bombcrate", (R() * 2 - 1) * L.half * 0.85, (R() * 2 - 1) * L.half * 0.85, 0); this.pickup("ammo", (R() * 2 - 1) * L.half * 0.85, (R() * 2 - 1) * L.half * 0.85, 0); }
  }
  private pickup(id: string, x: number, z: number, value: number) { const o = this.world.spawn(id, x, z, Math.random() * 6.28, 1, "spin"); if (o) o.value = value; return o; }
  private powerUp(R: () => number) {
    const k = Math.floor(R() * POWERS.length), o = this.pickup("power", (R() * 2 - 1) * this.L.half * 0.85, (R() * 2 - 1) * this.L.half * 0.85, 0);
    if (o) { o.kind = k; this.world.tint(o, new THREE.Color(POWER_COLOR[POWERS[k]])); }
  }
  private spawnTitan(R: () => number) {
    const b = this.boss, kind = this.plan.boss.kind;
    this.titan = new Titan(kind, this.world.matStatic);
    this.scene.add(this.titan.group);
    const a = R() * Math.PI * 2;
    b.on = true; b.max = b.hp = (1200 + this.plan.d * 1600) * (0.8 + this.assist * 0.2); b.x = Math.cos(a) * this.L.half * 0.7; b.z = Math.sin(a) * this.L.half * 0.7; b.face = Math.atan2(-b.x, -b.z);
    b.state = "walk"; b.t = 0; b.cd = 6; b.walk = 0; b.windup = 0; b.downK = 0; b.stomp = 0; b.plates = 0; b.sinkT = 0; b.name = this.plan.boss.name; b.hit = 0;
    this.titan.pose(b.x, b.z, b.face, 0, 0, 0, 0, 0);
  }

  // ---------------------------------------------------------------- input
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (down && !this.keys.has(c)) {
      if (c === "Space" || c === "KeyJ" || c === "KeyF") this.fireHeld = true;
      else if (c === "KeyQ" || c === "KeyE" || c === "KeyB" || c === "KeyK") this.throwBomb(this.hero);
    }
    if (!down && (c === "Space" || c === "KeyJ" || c === "KeyF")) this.fireHeld = false;
    if (down) this.keys.add(c); else this.keys.delete(c);
  };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (e.type === "pointerdown") { if (e.button === 0) { this.mouseOn = true; this.onMove(e); } else if (e.button === 2) this.fire(this.hero, true); }
    else if (e.type === "pointerup" && e.button === 0) this.mouseOn = false;
  };
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    if (this.ray.ray.intersectPlane(this.plane, tV)) { this.mouseX = tV.x; this.mouseZ = tV.z; }
  };
  setAxis(x: number, z: number) { this.stickX = x; this.stickZ = z; }
  firePress(on: boolean) { this.fireHeld = on; if (on) this.fire(this.hero, true); }

  // ---------------------------------------------------------------- the frame
  frame(rdt: number) {
    const ck = this.cine?.kind;
    const target = ck === "gulp" ? 0.35 : ck === "rival" ? 0.3 : ck === "eaten" ? 0.5 : ck === "bossDown" ? 0.4 : 1;
    this.slow += (target - this.slow) * Math.min(1, rdt * 10);
    const dt = rdt * this.slow; this.time += dt;
    if (this.cine) {
      this.cine.t += rdt;
      if (this.cine.t >= this.cine.dur) {
        const k = this.cine.kind; this.cine = null;
        if ((k === "intro" || k === "stage") && this.mode === "intro") {
          if (this.boss.on && !this.bossIntro) { this.bossIntro = true; this.cine = { kind: "boss", t: 0, dur: 3.4, x: this.boss.x, z: this.boss.z }; sfx("boss"); sfx("roar", { delay: 0.4 }); this.opts.onEvent({ k: "boss", name: this.boss.name }); }
          else this.mode = "play";
        } else if (k === "boss" && this.mode === "intro") this.mode = "play";
      }
    }
    if (this.mode === "intro" && !this.cine) this.mode = "play";
    const live = this.mode === "play" || this.mode === "attract";
    if (live) {
      this.control(this.hero, dt);
      for (const h of this.holes) if (h.on && !h.me) this.ai(h, dt);
      for (const h of this.holes) if (h.on) this.moveHole(h, dt);
      for (const h of this.holes) if (h.on && !h.dead && h.spawnT <= 0) this.eatAround(h, dt);
      this.holeVsHole();
      this.phaseTick(dt);
      if (this.boss.on) this.bossTick(dt);
      for (const k of POWERS) if (this.powers[k] > 0) this.powers[k] = Math.max(0, this.powers[k] - dt);
      this.comboT -= dt; if (this.comboT <= 0 && this.comboN > 0) { if (this.comboN >= 8) this.combo(this.comboN); this.comboN = 0; }
    } else if (this.mode === "eaten") { this.hero.deadT += rdt; this.endT -= rdt; if (this.endT <= 0) this.respawn(); for (const h of this.holes) if (h.on && !h.me) { this.ai(h, dt); this.moveHole(h, dt); } }
    else if (this.mode === "phaseEnd") { this.endT -= rdt; if (this.endT <= 0) this.nextPhase(); }
    else if (this.mode === "intro" && this.boss.on) { this.titan?.pose(this.boss.x, this.boss.z, this.boss.face, 0, rdt, this.cine?.kind === "boss" ? Math.min(1, this.cine.t / 1.5) * (this.cine.t < 2.4 ? 1 : 0) : 0, 0, 0); }
    else if (this.mode === "bossOut") { this.bossTick(dt); this.endT -= rdt; if (this.endT <= 0) this.phaseWon(); }
    // the living city
    this.world.update(dt, this.holePos, this.onFallen, this.onLand);
    this.wobble(dt);
    this.updateShots(dt); this.updateBombs(dt); this.updateWarns(dt);
    for (const h of this.holes) this.drawHole(h, dt);
    this.holeFx.update(this.time);
    this.fx.update(dt); this.glow.update(dt); this.blasts.update(dt, this.floor0);
    for (let i = this.pops.length - 1; i >= 0; i--) { const p = this.pops[i]; p.t += rdt; p.y += rdt * 2.2; if (p.t > 1.3) this.pops.splice(i, 1); }
    this.camUpdate(rdt);
    this.city.update(dt, this.time, this.camera, this.camLook.x, this.camLook.z);
    // the sun's shadow box follows the camera
    const sb = 30 + this.hero.r * 4;
    this.sunL.position.set(this.camLook.x + 60, 110, this.camLook.z + 40); this.sunL.target.position.set(this.camLook.x, 0, this.camLook.z);
    if (this.sunL.castShadow) { const sh = this.sunL.shadow, c = sh.camera; if (Math.abs(c.right - sb) > 2) { c.left = -sb; c.right = sb; c.top = sb; c.bottom = -sb; c.updateProjectionMatrix(); sh.normalBias = (sb * 2 / sh.mapSize.x) * 1.6; } }
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.12; this.emitHud(false); }
  }
  private floor0 = () => 0;
  private holePos = (i: number) => { const h = this.holes[i]; return h && h.on ? h : null; };

  // ---------------------------------------------------------------- holes: control, AI, movement
  private control(h: Hole, dt: number) {
    if (this.autopilot) { this.ai(h, dt); return; }
    let ax = this.stickX, az = this.stickZ;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) ax -= 1; if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) ax += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) az -= 1; if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) az += 1;
    if (this.mouseOn) { const dx = this.mouseX - h.x, dz = this.mouseZ - h.z, d = Math.hypot(dx, dz); if (d > 0.3) { const k = Math.min(1, d / (h.r * 2 + 2)); ax = (dx / d) * k; az = (dz / d) * k; } }
    const l = Math.hypot(ax, az); if (l > 1) { ax /= l; az /= l; }
    h.tx = ax; h.tz = az;
    if (this.fireHeld) this.fire(h, true);
    else if (this.autoFire) this.fire(h, false);
  }
  /** a rival's (or the autopilot's) mind: run from bigger holes, chase smaller ones, else go for the best food near */
  private ai(h: Hole, dt: number) {
    if (h.dead) return;
    h.think -= dt;
    if (h.think <= 0) {
      h.think = 0.28 + Math.random() * 0.12;
      let threat: Hole | null = null, td = 1e9, prey: Hole | null = null, pd = 1e9;
      for (const o of this.holes) {
        if (!o.on || o === h || o.dead || o.spawnT > 0) continue;
        const d = Math.hypot(o.x - h.x, o.z - h.z);
        if (o.r > h.r * 1.12 && d < (h.me ? o.r + h.r + 6 : 9 + o.r * 2.4) && d < td && !(h.me && this.powers.shield > 0)) { threat = o; td = d; }
        else if (h.r > o.r * 1.15 && d < (o.me && !h.me ? 9 + h.r * 1.6 : 16 + h.r * 3) && d < pd && o.shield <= 0 && !(o.me && this.mode === "attract")) { prey = o; pd = d; }
      }
      const brave = h.me ? 1 : h.aiK;
      if (threat && (!prey || td < pd * 0.8)) { const dx = h.x - threat.x, dz = h.z - threat.z, d = Math.hypot(dx, dz) || 1; h.goal = -2; h.tx = h.x + (dx / d) * 30 - h.x * 0.35; h.tz = h.z + (dz / d) * 30 - h.z * 0.35; const e = this.L.edge - 8; h.tx = Math.max(-e, Math.min(e, h.tx)); h.tz = Math.max(-e, Math.min(e, h.tz)); }
      else if (prey && (h.me || Math.random() < (prey.me ? 0.55 : 0.85) * brave)) { h.goal = prey.i; h.tx = prey.x + prey.vx * 0.5; h.tz = prey.z + prey.vz * 0.5; }
      else this.foodTarget(h);
      // rivals with guns shoot at the nearest hole in range now and then
      if (!h.me && h.guns && h.ammo > 0 && h.gunCD <= 0) {
        let tgt: Hole | null = null, best = 13 + h.r * 1.5;
        for (const o of this.holes) { if (!o.on || o === h || o.dead || o.spawnT > 0) continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < best && (o.me ? Math.random() < 0.7 : Math.random() < 0.3)) { best = d; tgt = o; } }
        if (tgt) { this.shoot(h, tgt.x, tgt.z, tgt.i, 5 + this.plan.d * 4, 30, 0, 0, false, h.a); h.ammo--; h.gunCD = (3 + Math.random() * 3) / (0.75 + this.plan.d * 0.35); }
      }
      if (!h.me && h.guns && h.bombCD <= 0 && this.plan.d > 0.25 && Math.random() < 0.04) { const t = this.hero; if (!t.dead && Math.hypot(t.x - h.x, t.z - h.z) < 26) { this.lob(h, t.x, t.z, this.plan.d > 0.6 ? bombOf("quake") : bombOf("freeze")); h.bombCD = 20; } }
    }
    if (h.me) {
      const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz);
      // the autopilot drives the hero through the same steering as the player
      if (d > 0.4) { const k = Math.min(1, d / 3); this.autoAx = (dx / d) * k; this.autoAz = (dz / d) * k; } else { this.autoAx = 0; this.autoAz = 0; }
      if (this.mode !== "attract") { this.fire(h, false); if (this.bombs > 0 && h.bombCD <= 0 && Math.random() < dt * 0.4) this.throwBomb(h); }
    }
  }
  private autoAx = 0; private autoAz = 0;
  private foodTarget(h: Hole) {
    const R = h.r, fit = R * FIT, scan = 16 + R * 2.6, kind = this.phase.kind;
    let best: Obj | null = null, bv = 0;
    this.world.near(h.x, h.z, scan, (o) => {
      if (o.s > fit) { if (h.me && o.tag === 2 && this.bombs > 0) { const d = Math.hypot(o.x - h.x, o.z - h.z); const v = 30 / (d + 6); if (v > bv) { bv = v; best = o; } } return; }
      if (!h.me && o.def.cat === "pickup") return;
      const d = Math.hypot(o.x - h.x, o.z - h.z);
      let v = (o.mass + 0.05) / (d + 3);
      if (h.me) {
        if (o.tag === 1) v *= 14; if (kind === "rush" && o.def.cat === "pickup" && o.value > 0) v *= 30; if (kind === "heist" && o.def.cat === "train") v *= 20;
        if (o.def.cat === "pickup") v += 0.6 / (d + 3); if (o.tag === 2) v *= 10;
      }
      if (v > bv) { bv = v; best = o; }
    });
    if (h.me && (kind === "catch") ) {
      // under the next sky drop that fits
      let bd = 1e9; for (const i of this.world.active) { const o = this.world.objs[i]; if (o && o.on && o.st === 3 && o.s <= fit) { const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd && d < 60) { bd = d; best = o; } } }
    }
    if (h.me && kind === "boss" && this.boss.on) {
      const b = this.boss, d = Math.hypot(b.x - h.x, b.z - h.z);
      if (b.state === "down" && h.r >= this.titanS() * 0.6) { h.tx = b.x; h.tz = b.z; return; }
      if (d < 16 && b.state !== "down") { h.tx = h.x + (h.x - b.x) * 2; h.tz = h.z + (h.z - b.z) * 2; return; }
    }
    if (best) { const o = best as Obj; h.tx = o.x; h.tz = o.z; h.goal = -1; return; }
    // nothing near: roam toward the busy middle or a random block
    if (Math.hypot(h.tx - h.x, h.tz - h.z) < 3 || Math.random() < 0.15) { h.tx = (Math.random() * 2 - 1) * this.L.half * 0.85; h.tz = (Math.random() * 2 - 1) * this.L.half * 0.85; }
  }
  private moveHole(h: Hole, dt: number) {
    if (h.dead) { h.deadT += dt; if (!h.me && h.deadT > 1) { h.on = false; this.holeFx.hide(h.i); this.city.setHole(h.i, 0, 0, 0); this.rivalGone(h); } return; }
    h.spawnT = Math.max(0, h.spawnT - dt); h.shield = Math.max(0, h.shield - dt); h.stun = Math.max(0, h.stun - dt); h.frozen = Math.max(0, h.frozen - dt); h.gunCD -= dt; h.bombCD -= dt; h.hit = Math.max(0, h.hit - dt);
    const lv = h.level + (h.me && this.powers.mega > 0 ? 3 : 0), rT = radOf(lv);
    h.r += (rT - h.r) * Math.min(1, dt * 3.2);
    let ax: number, az: number;
    if (h.me) { if (this.autopilot) { ax = this.autoAx; az = this.autoAz; } else { ax = h.tx; az = h.tz; } }
    else { const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz); ax = d > 0.5 ? dx / d : 0; az = d > 0.5 ? dz / d : 0; }
    let sp = speedOf(h.r) * (h.me ? 1 + this.up("speed") * 0.06 + (this.powers.turbo > 0 ? 0.6 : 0) : h.aiK);
    if (h.stun > 0) sp *= 0.35; if (h.frozen > 0 || (!h.me && this.powers.freeze > 0)) sp = 0; if (h.spawnT > 0) sp = 0;
    if (this.mode === "attract" && h.me) sp *= 0.8;
    const k = 1 - Math.exp(-dt * 9);
    h.vx += (ax * sp - h.vx) * k; h.vz += (az * sp - h.vz) * k;
    h.x += h.vx * dt; h.z += h.vz * dt;
    const e = this.L.edge - 1; if (h.x < -e) { h.x = -e; h.vx = 0; } if (h.x > e) { h.x = e; h.vx = 0; } if (h.z < -e) { h.z = -e; h.vz = 0; } if (h.z > e) { h.z = e; h.vz = 0; }
  }
  private drawHole(h: Hole, dt: number) {
    void dt;
    if (!h.on) return;
    let r = h.r;
    if (h.dead) r *= Math.max(0, 1 - h.deadT * 1.6);
    if (h.spawnT > 0) r *= 1 - h.spawnT / 1.2;
    let glow = 1 + (h.shield > 0 ? 0.8 : 0) + h.hit * 3;
    if (h.me && h.skin.id === "rainbow") { h.a.setHSL((this.time * 0.15) % 1, 0.9, 0.55); h.b.setHSL((this.time * 0.15 + 0.4) % 1, 0.9, 0.6); }
    tC.copy(h.a); if (h.frozen > 0 || (!h.me && this.powers.freeze > 0)) tC.lerp(FROST, 0.6);
    if (h.shield > 0) glow += 0.5 * Math.sin(this.time * 10);
    this.holeFx.set(h.i, h.x, h.z, r, tC, h.b, h.skin.pattern, h.skin.spin * (1 + Math.min(2, Math.hypot(h.vx, h.vz) * 0.05)), glow);
    this.city.setHole(h.i, h.x, h.z, r, tC);
  }

  // ---------------------------------------------------------------- swallowing
  private eatAround(h: Hole, dt: number) {
    const R = h.r, fit = R * FIT, me = h.me;
    const pull = me ? (this.powers.magnet > 0 ? R * 1.8 + 5 : this.up("magnet") * (0.25 + R * 0.06)) : 0;
    const reach = R + pull + 1;
    this.world.near(h.x, h.z, reach + 3, (o) => {
      const dx = o.x - h.x, dz = o.z - h.z, d = Math.hypot(dx, dz);
      const pk = o.def.cat === "pickup";
      if ((pk || o.tag > 0) && !me) return;
      if (o.s > fit && !pk) {
        if (me && d < R + o.s * 0.55 && o.wob <= 0) { o.wob = 0.35; o.tax = dz; o.taz = -dx; this.wobblers.push(o); }
        else if (me && d < R + o.s * 0.55) o.wob = 0.35;
        return;
      }
      if (d < R - o.s * 0.25 || (d < R * 0.98 && o.s < R * 0.5)) { this.swallow(h, o); return; }
      if (pull > 0 && d < reach && d > 0.01) {
        const sp = (this.powers.magnet > 0 ? 9 : 3) * dt;
        o.x -= (dx / d) * sp; o.z -= (dz / d) * sp; this.world.place(o); this.world.write(o);
      }
      // people run when a hole that could swallow them comes close
      if (o.def.anim && o.mv !== "none" && d < R + 5 && o.panic <= 0.2) { o.panic = 1.6; o.px = h.x; o.pz = h.z; if (o.mv === "walk") o.mv = "wander"; if (me && this.mode !== "attract" && this.screamT <= 0 && o.def.cat === "person" && Math.random() < 0.25) { this.screamT = 0.6; sfx("scream", { pan: this.pan(o.x), rate: 0.9 + Math.random() * 0.3 }); } }
    });
    this.screamT -= dt;
  }
  private wobble(dt: number) {
    for (let k = this.wobblers.length - 1; k >= 0; k--) {
      const o = this.wobblers[k];
      if (!o.on || o.st !== 0) { this.wobblers.splice(k, 1); continue; }
      o.wob -= dt;
      if (o.wob <= 0) { o.wob = 0; o.tilt = 0; this.world.write(o); this.wobblers.splice(k, 1); continue; }
      o.tilt = (0.04 + Math.sin(this.time * 22 + o.i) * 0.03) * Math.min(1, o.wob * 4) * (o.s > 6 ? 0.5 : 1); this.world.write(o);
    }
  }
  private swallow(h: Hole, o: Obj) {
    this.world.fall(o, h.i, h.x, h.z);
    const me = h.me, cat = o.def.cat;
    if (cat === "pickup") { if (me && this.mode !== "attract") this.takePickup(o); return; }
    // rivals grow a little slower than you and hardly at all once they're well ahead of you
    let mul = me ? (this.powers.frenzy > 0 ? 2 : 1) : (0.5 + this.assist * 0.2) * (this.phase.kind === "brawl" ? 1.15 : 1);
    if (!me && this.mode !== "attract") { const lead = h.level - this.hero.level; if (lead > 1) mul *= lead > 4 ? 0.05 : 0.35; }
    this.grow(h, o.mass * mul);
    h.eats++;
    if (!me || this.mode === "attract") return;
    this.eatenN++;
    this.hero.ammo = Math.min(this.ammoMax, this.hero.ammo + 1);
    const coinMul = (1 + this.up("coins") * 0.15) * (this.powers.frenzy > 0 ? 2 : 1);
    this.coinFrac += (COIN_FOR[cat] ?? 0.25) * (cat === "building" ? 1 + o.s * 0.3 : 1) * coinMul;
    const c = Math.floor(this.coinFrac); this.coinFrac -= c;
    this.addCoins(c);
    this.comboN++; this.comboT = 1.4;
    const p = this.pan(o.x), s = o.s;
    if (this.gulpT <= 0 || s > 2) { sfx(s < 0.7 ? "gulp" : s < 2.4 ? "gulp_mid" : s < 6 ? "gulp_big" : "gulp_huge", { pan: p, rate: 0.9 + Math.random() * 0.25 }); this.gulpT = 0.07; }
    if (cat === "vehicle" || cat === "train") { sfx(Math.random() < 0.5 ? "crunch" : "honk", { pan: p, gain: 0.8 }); }
    if (cat === "animal") sfx(o.id === "cow" ? "moo" : o.id === "dog" ? "bark" : o.id === "chicken" ? "cluck" : "moo", { pan: p, gain: 0.8, rate: o.id === "sheep" ? 1.5 : 1 });
    if (cat === "building" || cat === "landmark") { sfx("glass", { pan: p }); sfx("rumble", { pan: p, gain: Math.min(1, s / 8) }); this.shakeK = Math.min(1.2, this.shakeK + s * 0.06); }
    if (o.def.cat === "boat") sfx("splash", { pan: p });
    if (s > 4 && s > h.r * 0.5 && !this.cine) this.cine = { kind: "gulp", t: 0, dur: cat === "landmark" ? 1.6 : 0.9, x: h.x, z: h.z };
    if (c >= 3 || (c > 0 && Math.random() < 0.3)) this.pops.push({ x: o.x, y: o.h * 0.6 + 1, z: o.z, t: 0, text: `+${c}`, color: "#ffe27a", big: c >= 20 });
    // phase goals
    const k = this.phase.kind;
    if (k === "hunt" && o.tag === 1) { this.prog++; this.pops.push({ x: o.x, y: o.h + 2, z: o.z, t: 0, text: `${this.prog}/${this.phase.goal}`, color: "#7affd8", big: true }); }
    if (k === "heist" && cat === "train") { this.prog++; this.pops.push({ x: o.x, y: 4, z: o.z, t: 0, text: `${this.prog}/${this.phase.goal}`, color: "#7affd8", big: true }); sfx("train", { pan: p, gain: 0.6 }); }
    if (k === "demolish" && o.tag === 2) this.prog++;
    void this.L;
  }
  private grow(h: Hole, m: number) {
    h.prog += m;
    let up = false;
    while (h.level < MAX_LV && h.prog >= needOf(h.level)) { h.prog -= needOf(h.level); h.level++; up = true; }
    if (h.level >= MAX_LV) h.prog = Math.min(h.prog, needOf(h.level));
    if (up && h.me && this.mode !== "attract") {
      this.zoomBump = 1; sfx(h.level % 5 === 0 ? "sizeup_big" : "sizeup", { rate: 0.9 + Math.min(0.5, h.level * 0.02) });
      this.glow.burst(h.x, 0.5, h.z, 18, h.r * 2.5, 0.6, 1.4 + h.r * 0.3, 0xffffff, 0, 1);
      if (this.mode === "play") this.opts.onEvent({ k: "size", n: h.level });
    }
  }
  private shrink(h: Hole, levels: number) {
    if (h.shield > 0 || (h.me && this.powers.shield > 0)) return;
    const k = h.me ? Math.max(0.4, 1 - this.up("armor") * 0.1) : 1;
    let m = levels * k * needOf(h.level);
    while (m > 0) { if (h.prog >= m) { h.prog -= m; m = 0; } else { m -= h.prog; if (h.level <= 1) { h.prog = 0; break; } h.level--; h.prog = needOf(h.level); } }
    h.hit = 0.25;
  }
  private takePickup(o: Obj) {
    const id = o.id, h = this.hero;
    const coinMul = (1 + this.up("coins") * 0.15) * (this.powers.frenzy > 0 ? 2 : 1);
    if (id === "coin" || id === "cash" || id === "gem") {
      const v = Math.round(o.value * coinMul); this.addCoins(v);
      if (this.phase.kind === "rush") this.prog += o.value;
      sfx(id === "gem" ? "gem" : "coin", { pan: this.pan(o.x), rate: 0.95 + Math.random() * 0.2 });
      this.glow.burst(o.x, 0.8, o.z, 4, 3, 0.4, 0.8, 0xffd23a, 0, 2);
      if (id !== "coin") this.pops.push({ x: o.x, y: 2, z: o.z, t: 0, text: `+${v}`, color: "#ffe27a", big: true });
    } else if (id === "heart") { this.lives = Math.min(MAX_LIVES, this.lives + 1); this.opts.onLives(this.lives); sfx("heart"); this.opts.onEvent({ k: "pickup", what: "Extra life!", color: "#ff7a8a" }); }
    else if (id === "bombcrate") { this.bombs = Math.min(this.bombMax, this.bombs + 2); this.opts.onBombs(this.bombs); sfx("power", { rate: 0.8 }); this.opts.onEvent({ k: "pickup", what: "+2 bombs", color: "#ffb05a" }); }
    else if (id === "ammo") { h.ammo = Math.min(this.ammoMax, h.ammo + 15); sfx("power", { rate: 1.2 }); this.opts.onEvent({ k: "pickup", what: "+15 ammo", color: "#7ad8ff" }); }
    else if (id === "power") {
      const p = POWERS[o.kind] ?? "magnet"; this.powers[p] = POWER_SECS[p];
      sfx(p === "shield" ? "shield" : p === "turbo" ? "turbo" : p === "freeze" ? "freeze" : p === "frenzy" ? "frenzy" : p === "magnet" ? "magnet" : "power");
      this.opts.onEvent({ k: "pickup", what: POWER_NAME[p] + "!", color: POWER_COLOR[p] });
      this.glow.burst(h.x, 1, h.z, 20, 8, 0.7, 2, new THREE.Color(POWER_COLOR[p]).getHex(), 0, 3);
    }
  }
  private addCoins(n: number) { if (n <= 0) return; this.coins += n; this.phaseCoins += n; this.opts.onCoins(this.coins); }
  private combo(n: number) { this.opts.onEvent({ k: "combo", n }); sfx("combo", { rate: Math.min(1.5, 0.9 + n * 0.02) }); this.addCoins(Math.round(n * 0.5)); }
  private onFallen = (o: Obj) => {
    if (o.s > 3) { const h = this.holes[o.hole]; if (h) { for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28; this.fx.spawn(h.x + Math.cos(a) * h.r, 0.4, h.z + Math.sin(a) * h.r, Math.cos(a) * 2, 2 + Math.random() * 2, Math.sin(a) * 2, 1.2, 2 + o.s * 0.4, 0xb8b0a8, -0.5, 1.5, 1.2, 0.6); } } }
  };
  private onLand = (o: Obj) => {
    // a thrown or dropped thing lands: on a hole it falls in, else it stays (a sky drop that missed makes a crater)
    let caught: Hole | null = null;
    for (const h of this.holes) { if (!h.on || h.dead) continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < h.r && o.s <= h.r * FIT) { caught = h; break; } }
    if (o.def.cat === "drop") {
      if (caught) {
        this.swallow(caught, o);
        if (caught.me && this.phase.kind === "catch") { this.prog++; this.pops.push({ x: o.x, y: 3, z: o.z, t: 0, text: `Caught! ${this.prog}/${this.phase.goal}`, color: "#7affd8", big: true }); sfx("power", { rate: 1.3 }); }
      } else { this.blasts.boom(o.x, 0.5, o.z, 1.2 + o.s * 0.5, 0, 0, 0, o.id === "meteor" ? 0 : 1); sfx("land", { pan: this.pan(o.x), gain: 0.7 }); this.shakeK = Math.min(1, this.shakeK + 0.15); }
      return;
    }
    if (caught) this.swallow(caught, o);
  };

  // ---------------------------------------------------------------- holes swallowing holes
  private holeVsHole() {
    for (const a of this.holes) {
      if (!a.on || a.dead || a.spawnT > 0) continue;
      for (const b of this.holes) {
        if (b === a || !b.on || b.dead || b.spawnT > 0 || b.shield > 0) continue;
        if (b.me && this.powers.shield > 0) continue;
        if (b.me && this.mode === "attract") continue;
        if (a.r < b.r * 1.12) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < a.r - b.r * 0.3) this.eatHole(a, b);
      }
    }
  }
  private eatHole(a: Hole, b: Hole) {
    if (b.me && this.mode === "attract") return;
    b.dead = true; b.deadT = 0;
    this.grow(a, needOf(b.level) * 1.6 + b.prog);
    a.eats += 5;
    this.glow.burst(b.x, 0.6, b.z, 26, 6 + b.r * 2, 0.8, 1.8 + b.r * 0.3, b.a.getHex(), 0, 2);
    if (a.me && this.mode === "attract") return;
    if (a.me) {
      this.rivalsN++;
      sfx("eat_rival"); this.addCoins(10 + b.level * 2);
      if (this.phase.kind === "brawl") this.prog++;
      this.opts.onEvent({ k: "feed", text: `You swallowed ${b.name}!`, me: true });
      this.pops.push({ x: b.x, y: 3, z: b.z, t: 0, text: `Swallowed ${b.name}!`, color: "#7affd8", big: true });
      if (!this.cine) this.cine = { kind: "rival", t: 0, dur: 1.1, x: a.x, z: a.z };
    } else if (b.me) {
      sfx("eaten");
      this.lives--; this.opts.onLives(Math.max(1, this.lives));
      this.mode = "eaten"; this.endT = 2.2; this.cine = { kind: "eaten", t: 0, dur: 2.2, x: a.x, z: a.z, by: a.i };
      this.opts.onEvent({ k: "eaten", by: a.name, lives: Math.max(0, this.lives) });
    } else {
      this.opts.onEvent({ k: "feed", text: `${a.name} swallowed ${b.name}`, me: false });
    }
  }
  private rivalGone(h: Hole) {
    void h;
    if (this.mode !== "play" && this.mode !== "attract") return;
    if (this.phase.kind === "brawl") return; // brawl rivals drop in from phaseTick
    // elsewhere a new rival comes along a little later
    this.respawnQ.push(this.time + 6 + Math.random() * 8);
  }
  private respawnQ: number[] = []; private regrowT = 2; private bigCount = 0; private carCount = 0;
  private respawn() {
    if (this.lives <= 0) {
      this.opts.onEvent({ k: "fail", why: "Out of lives — the phase starts again" }); sfx("fail");
      this.lives = START_LIVES; this.opts.onLives(this.lives);
      this.assist = Math.max(0.35, this.assist - 0.2);
      this.load(this.stage, this.phaseI, "intro", true); return;
    }
    const h = this.hero, lv = Math.max(1 + this.up("start") + this.phase.startLv - 1, h.level - 2);
    // a safe spot: away from every bigger hole
    let bx = h.x, bz = h.z, best = -1;
    for (let t = 0; t < 14; t++) {
      const x = (Math.random() * 2 - 1) * this.L.half * 0.85, z = (Math.random() * 2 - 1) * this.L.half * 0.85;
      let md = 1e9; for (const o of this.holes) if (o.on && !o.me && !o.dead && o.r > radOf(lv)) md = Math.min(md, Math.hypot(o.x - x, o.z - z) - o.r);
      if (md > best) { best = md; bx = x; bz = z; }
    }
    const ammo = h.ammo;
    this.resetHole(h, bx, bz, lv); h.me = true; h.ammo = ammo; h.shield = 3.5;
    this.mode = "play"; this.cine = null; sfx("respawn");
    this.glow.burst(bx, 1, bz, 24, 8, 0.8, 2.4, h.a.getHex(), 0, 3);
  }

  // ---------------------------------------------------------------- phases
  private phaseTick(dt: number) {
    const ph = this.phase, R = Math.random;
    if (this.mode === "attract") { this.dropT -= dt; if (this.dropT <= 0) { this.dropT = 5; const n = this.holes.filter((h) => h.on && !h.me && !h.dead).length; if (n < 4) this.addRival(R, 1 + Math.floor(R() * 3), false); } this.gulpT -= dt; return; }
    this.gulpT -= dt;
    // rivals: brawl rivals drop in near your size; elsewhere eaten rivals come back after a while
    if (ph.kind === "brawl") {
      this.dropT -= dt;
      const alive = this.holes.filter((h) => h.on && !h.me && !h.dead).length;
      if (this.dropT <= 0 && this.rivalsLeft > 0 && alive < Math.min(ph.rivals, 6 + Math.round(this.plan.d * 3))) { this.dropT = 2.5 + R() * 2; this.rivalsLeft--; const lv = this.hero.level + Math.floor(R() * 6) - 4 + (R() < this.plan.d * 0.5 ? 2 : 0); this.addRival(R, Math.max(1, lv), false); }
      if (this.rivalsLeft <= 0 && alive < 2 && this.prog < ph.goal) this.rivalsLeft = ph.goal - this.prog + 2;
    } else {
      for (let k = this.respawnQ.length - 1; k >= 0; k--) if (this.time > this.respawnQ[k]) { this.respawnQ.splice(k, 1); this.addRival(R, Math.max(1, this.hero.level + Math.floor(R() * 4) - 3), false); }
    }
    // sky drops
    if (ph.kind === "catch") {
      this.skyT -= dt;
      if (this.skyT <= 0) {
        this.skyT = 1.7 + R() * 1.3;
        const h = this.hero, a = R() * 6.28, d = 8 + R() * 26, x = Math.max(-this.L.half + 4, Math.min(this.L.half - 4, h.x + Math.cos(a) * d)), z = Math.max(-this.L.half + 4, Math.min(this.L.half - 4, h.z + Math.sin(a) * d));
        const id = R() < 0.6 ? "gift" : "meteor", sh = shapeOf(id), want = h.r * FIT * (0.35 + R() * 0.55), sc = Math.max(0.4, want / sh.s);
        const o = this.world.spawn(id, x, z, R() * 6.28, sc); if (o) { this.world.drop(o, 55 + R() * 10, -8); sfx("drop", { pan: this.pan(x), gain: 0.5 }); }
      }
    }
    // a new train after the last one's gone
    if (this.L.trains) {
      this.trainT -= dt;
      if (this.trainT <= 0) {
        this.trainT = 4;
        let n = 0; for (const i of this.world.movers) { const o = this.world.objs[i]; if (o && o.on && o.mv === "train") n++; }
        if (n === 0) { const [lo, wa] = this.realm.trains, rh = this.L.railHalf; for (let k = 0; k <= 5; k++) this.world.spawn(k === 0 ? lo : wa, 0, 0, 0, 1, "train", { rect: [-rh, -rh, rh, rh], dir: 1, t: R() - k * (9.2 / (8 * rh)), speed: 7 + this.L.n * 0.2 }); sfx("train", { gain: 0.6 }); this.opts.onEvent({ k: "warn", text: "A new train is coming!" }); }
      }
    }
    // pickups come back
    this.pickT -= dt;
    if (this.pickT <= 0) { this.pickT = ph.kind === "rush" ? 5 : 9; this.powerUp(R); if (ph.kind === "rush") for (let c = 0; c < 14; c++) this.pickup("coin", (R() * 2 - 1) * this.L.half * 0.9, (R() * 2 - 1) * this.L.half * 0.9, 1); if (ph.kind === "demolish" || ph.kind === "boss") this.pickup("bombcrate", (R() * 2 - 1) * this.L.half * 0.85, (R() * 2 - 1) * this.L.half * 0.85, 0); this.pickup("ammo", (R() * 2 - 1) * this.L.half * 0.85, (R() * 2 - 1) * this.L.half * 0.85, 0); }
    // the city refills with people and traffic as it empties
    if (this.world.movers.length < 40 && R() < dt * 0.5) { const r = this.realm, x = (R() * 2 - 1) * this.L.half * 0.8, z = (R() * 2 - 1) * this.L.half * 0.8; const id = r.people[Math.floor(R() * r.people.length)]; this.world.spawn(id, x, z, 0, 1, "wander", { rect: [x - 10, z - 10, x + 10, z + 10], speed: 1.3 }); }
    // the city rebuilds itself as it's swallowed, and the phase never runs out of what it asks for
    this.regrowT -= dt;
    if (this.regrowT <= 0) { this.regrowT = 2; this.regrow(R); }
    // the goal
    if (ph.kind === "grow") this.prog = this.hero.level;
    if (ph.kind !== "boss" && !this.progDone && this.prog >= ph.goal) this.phaseComplete();
  }
  /** new buildings rise in emptied lots, cars drive back in, and the phase's targets are topped up */
  private regrow(R: () => number) {
    let big = 0, cars = 0, tags = 0;
    const ph = this.phase, tagged = ph.kind === "hunt" ? 1 : ph.kind === "demolish" ? 2 : 0;
    for (const o of this.world.objs) { if (!o || !o.on) continue; const c = o.def.cat; if (c === "building") big++; else if (o.mv === "car") cars++; if (tagged && o.tag === tagged && o.st === 0) tags++; }
    const spot = (s: number) => {
      for (let t = 0; t < 10; t++) {
        const x = (R() * 2 - 1) * (this.L.half - s - 4), z = (R() * 2 - 1) * (this.L.half - s - 4);
        let clear = true;
        for (const h of this.holes) if (h.on && Math.hypot(h.x - x, h.z - z) < h.r + s + 6) clear = false;
        if (clear) this.world.near(x, z, s + 6, (o) => { if (Math.hypot(o.x - x, o.z - z) < o.s + s) clear = false; });
        if (clear) return { x, z };
      }
      return null;
    };
    const r = this.realm, pickR = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
    if (big < this.bigCount * 0.55) {
      const id = pickR(R() < 0.5 ? r.mid : R() < 0.6 ? r.big : r.small), sp = spot(shapeOf(id).s);
      if (sp) { const o = this.world.spawn(id, sp.x, sp.z, Math.floor(R() * 4) * (Math.PI / 2), 0.9 + R() * 0.15); if (o) { this.world.rise(o); for (let k = 0; k < 6; k++) this.fx.spawn(sp.x + (R() - 0.5) * o.s * 2, 0.5, sp.z + (R() - 0.5) * o.s * 2, 0, 1.5, 0, 1.4, 2 + o.s * 0.3, 0xc8c0b4, -0.2, 1.4, 1, 0.6); if (ph.kind === "demolish" && tags + this.prog < ph.goal + 1) { o.tag = 2; o.maxHp = o.hp = (40 + o.s * o.s * 2) * (1 + this.plan.d * 0.4); tags++; } } }
    }
    if (cars < this.carCount * 0.5 && r.cars.length) {
      const n = this.L.roadsX.length - 1, i1 = Math.floor(R() * n), j1 = Math.floor(R() * n), lane = 2.4;
      this.world.spawn(pickR(r.cars), 0, 0, 0, 1, "car", { rect: [this.L.roadsX[i1] + lane, this.L.roadsZ[j1] + lane, this.L.roadsX[i1 + 1] - lane, this.L.roadsZ[j1 + 1] - lane], dir: 1, t: R(), speed: 7 + R() * 4 });
    }
    // targets: never fewer left than the goal still needs
    if (ph.kind === "hunt" && tags + this.prog < ph.goal + 3) {
      const id = pickR(ph.target), cat = MODELS[id]?.cat, sp = spot(shapeOf(id).s);
      if (sp) { const o = this.world.spawn(id, sp.x, sp.z, R() * 6.28, 1, cat === "person" || cat === "animal" ? "wander" : "none", { rect: [sp.x - 8, sp.z - 8, sp.x + 8, sp.z + 8], speed: 1.3 }); if (o) { o.tag = 1; if (cat === "building") this.world.rise(o); } }
    }
    if (ph.kind === "demolish" && tags + this.prog < ph.goal) {
      const id = pickR(r.big), sp = spot(shapeOf(id).s);
      if (sp) { const o = this.world.spawn(id, sp.x, sp.z, Math.floor(R() * 4) * (Math.PI / 2), 1); if (o) { this.world.rise(o); o.tag = 2; o.maxHp = o.hp = (40 + o.s * o.s * 2) * (1 + this.plan.d * 0.4); } }
    }
  }
  private phaseComplete() {
    if (this.progDone) return;
    this.progDone = true;
    const bonus = 25 + this.phaseI * 5 + Math.round(this.plan.d * 40);
    this.addCoins(bonus);
    sfx("phase_clear");
    this.mode = "phaseEnd"; this.endT = 3.0; this.cine = { kind: "phaseEnd", t: 0, dur: 3.0, x: this.hero.x, z: this.hero.z };
    this.opts.onEvent({ k: "phaseDone", no: this.phaseI + 1, coins: bonus });
    for (let k = 0; k < 40; k++) this.glow.spawn(this.hero.x + (Math.random() - 0.5) * this.hero.r * 3, 0.5, this.hero.z + (Math.random() - 0.5) * this.hero.r * 3, (Math.random() - 0.5) * 4, 8 + Math.random() * 10, (Math.random() - 0.5) * 4, 1.6, 1.4, [0xff5a8a, 0x5ad8ff, 0xffd23a, 0x7aff8a][k % 4], 9);
    this.opts.onTotals?.(this.eatenN, this.rivalsN, this.titansN); this.eatenN = 0; this.rivalsN = 0; this.titansN = 0;
  }
  private nextPhase() {
    if (this.phaseI + 1 >= this.plan.phases.length) { this.phaseWon(); return; }
    this.load(this.stage, this.phaseI + 1, "intro");
  }
  private phaseWon() {
    // the last phase (the titan) is won: the stage is won and the next one begins by itself
    const n = this.stage, bonus = 120 + Math.round(this.plan.d * 250) + (n % 10 === 0 ? 200 : 0);
    this.addCoins(bonus); sfx("stage_clear");
    this.opts.onEvent({ k: "stageDone", n, name: this.plan.name, coins: bonus, score: this.coins });
    this.opts.onTotals?.(this.eatenN, this.rivalsN, this.titansN); this.eatenN = 0; this.rivalsN = 0; this.titansN = 0;
    this.assist = Math.min(1, this.assist + 0.15);
    this.opts.onCheckpoint(n + 1, 0);
    this.load(n + 1, 0, "intro");
  }
  restartPhase() { if (this.mode === "attract") return; this.load(this.stage, this.phaseI, "intro", true); }

  // ---------------------------------------------------------------- the titan
  titanS() { return (this.titan?.s ?? 9); }
  titanNeed() { return sizeFor(this.titanS() * 0.6 * FIT); }
  private bossTick(dt: number) {
    const b = this.boss, T = this.titan; if (!b.on || !T) return;
    const h = this.hero, dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz);
    b.t += dt; b.cd -= dt; b.hit = Math.max(0, b.hit - dt);
    const frozen = this.powers.freeze > 0 ? 0.3 : 1;
    if (b.state === "sink") {
      b.sinkT += dt; T.sink(Math.min(1, b.sinkT / 2.4)); T.group.position.x = h.x; T.group.position.z = h.z;
      if (b.sinkT > 2.6) { b.on = false; T.group.visible = false; }
      return;
    }
    if (b.state === "down") {
      b.downK = Math.min(1, b.downK + dt * 0.8);
      // swallow it once you're big enough
      if (h.r >= this.titanS() * 0.6 && d < h.r * 0.9 && !h.dead) this.swallowTitan();
    } else {
      // standing: swallowable only when you're truly giant
      if (h.r >= this.titanS() * 0.95 && d < h.r * 0.8 && !h.dead) { this.swallowTitan(); return; }
      if (b.state === "walk") {
        const want = Math.atan2(dx, dz); b.face += Math.atan2(Math.sin(want - b.face), Math.cos(want - b.face)) * Math.min(1, dt * 1.5);
        const sp = (2.4 + this.plan.d * 1.6) * frozen * (d > 10 ? 1 : 0.2);
        b.x += Math.sin(b.face) * sp * dt; b.z += Math.cos(b.face) * sp * dt; b.walk = Math.min(1, b.walk + dt * 2);
        const e = this.L.half - 4; b.x = Math.max(-e, Math.min(e, b.x)); b.z = Math.max(-e, Math.min(e, b.z));
        // it tramples what it walks through
        this.world.near(b.x, b.z, this.titanS() + 4, (o) => { if (o.st !== 0 || o.def.cat === "pickup") return; const od = Math.hypot(o.x - b.x, o.z - b.z); if (od > this.titanS() * 0.8) return; if (o.hp > 0) { o.hp -= 200 * dt; if (o.hp <= 0) this.crumble(o, -1); } else if (o.s < 3) this.world.throwIt(o, (o.x - b.x) * 1.5, 6, (o.z - b.z) * 1.5); });
        if (b.cd <= 0) {
          if (d < 18 + this.titanS()) { b.state = "stomp"; b.t = 0; this.warn(b.x + Math.sin(b.face) * 4, b.z + Math.cos(b.face) * 4, 11 + this.plan.d * 4, 1.4, 0); sfx("warn"); }
          else if (d < 50) { b.state = "barrage"; b.t = 0; const n = 3 + Math.round(this.plan.d * 3); for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, rr = k === 0 ? 0 : 3 + Math.random() * (6 + h.r); this.warn(h.x + h.vx * 0.8 + Math.cos(a) * rr, h.z + h.vz * 0.8 + Math.sin(a) * rr, 3 + h.r * 0.6, 1.5 + k * 0.12, 1); } sfx("laser"); sfx("warn", { gain: 0.6 }); }
        }
      } else {
        b.walk = Math.max(0, b.walk - dt * 3);
        if (b.state === "stomp") { b.windup = Math.min(1, b.t / 1.2); b.stomp = b.t > 1.35 ? Math.max(0, 1 - (b.t - 1.35) * 3) : 0; if (b.t > 1.9) { b.state = "walk"; b.cd = (5 + Math.random() * 2.5) / (0.8 + this.plan.d * 0.4); b.windup = 0; } }
        else { b.windup = Math.min(1, b.t / 0.6) * (b.t < 1.4 ? 1 : Math.max(0, 1 - (b.t - 1.4) * 2)); if (b.t > 2.2) { b.state = "walk"; b.cd = (6 + Math.random() * 3) / (0.8 + this.plan.d * 0.4); b.windup = 0; } }
      }
    }
    T.pose(b.x, b.z, b.face, b.walk * frozen, dt * frozen, b.windup, b.downK, b.stomp);
  }
  hurtTitan(dmg: number) {
    const b = this.boss; if (!b.on || b.state === "down" || b.state === "sink") return;
    b.hp -= dmg; b.hit = 0.15;
    // armour plates break off as it weakens: rubble to swallow
    const plates = Math.floor((1 - b.hp / b.max) * 5);
    while (b.plates < plates && b.plates < 4) { b.plates++; this.titanBits(4, 1.6 + b.plates * 0.7); sfx("crumble", { pan: this.pan(b.x) }); }
    if (b.hp <= 0) {
      b.hp = 0; b.state = "down"; b.windup = 0; this.titansN++;
      sfx("roar"); sfx("boom_big"); this.shakeK = 1.2; this.titanBits(8, 2.5);
      const need = this.titanNeed();
      this.cine = { kind: "bossDown", t: 0, dur: 2.2, x: b.x, z: b.z };
      this.opts.onEvent({ k: "bossDown", name: b.name, need });
    }
  }
  private titanBits(n: number, s: number) {
    const b = this.boss, sp = shapeOf("rubble").s, col = new THREE.Color(this.titan?.look.a ?? "#888");
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, o = this.world.spawn("rubble", b.x + Math.cos(a) * 3, b.z + Math.sin(a) * 3, a, (s * (0.7 + Math.random() * 0.6)) / sp); if (o) { this.world.tint(o, col); o.y = 6 + Math.random() * 8; this.world.throwIt(o, Math.cos(a) * (6 + Math.random() * 6), 6 + Math.random() * 6, Math.sin(a) * (6 + Math.random() * 6)); } }
  }
  private swallowTitan() {
    const b = this.boss; if (b.state === "sink") return;
    b.state = "sink"; b.sinkT = 0;
    sfx("gulp_huge"); sfx("roar", { rate: 0.7 }); this.shakeK = 1.4;
    this.mode = "bossOut"; this.endT = 3.2; this.cine = { kind: "bossOut", t: 0, dur: 3.2, x: this.hero.x, z: this.hero.z };
    this.addCoins(150 + Math.round(this.plan.d * 250));
    this.opts.onEvent({ k: "feed", text: `You swallowed ${b.name}!`, me: true });
  }

  // ---------------------------------------------------------------- guns and bombs
  /** fire the gun: at a rival, the titan or a marked tower in range; `manual` also aims at plain buildings or straight ahead */
  fire(h: Hole, manual: boolean) {
    if (h.gunCD > 0 || h.dead || h.spawnT > 0 || this.mode === "eaten") return;
    if (h.ammo <= 0) { if (manual && h.gunCD > -0.6) { h.gunCD = 0.5; this.opts.onEvent({ k: "warn", text: "No ammo — swallow things to reload" }); } return; }
    const g = this.gun, range = g.range + h.r * 1.4;
    let tx = 0, tz = 0, home = -1, found = false, bd = range;
    for (const o of this.holes) { if (!o.on || o === h || o.dead || o.spawnT > 0) continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd) { bd = d; tx = o.x + o.vx * d / 50; tz = o.z + o.vz * d / 50; home = o.i; found = true; } }
    const b = this.boss;
    if (b.on && b.state !== "down" && b.state !== "sink") { const d = Math.hypot(b.x - h.x, b.z - h.z) - this.titanS() * 0.5; if (d < range && (!found || d < bd + 6)) { tx = b.x; tz = b.z; home = 100; found = true; bd = d; } }
    if (!found || (this.phase.kind === "demolish" && !b.on)) {
      let best: Obj | null = null, bb = range;
      this.world.near(h.x, h.z, range, (o) => { if (o.hp <= 0) return; if (!manual && o.tag !== 2) return; if (o.s <= h.r * FIT) return; const d = Math.hypot(o.x - h.x, o.z - h.z) - o.s * 0.5; const v = d - (o.tag === 2 ? 12 : 0); if (v < bb) { bb = v; best = o; } });
      if (best) { const o = best as Obj; tx = o.x; tz = o.z; found = true; home = -1; }
    }
    if (!found) { if (!manual) return; const l = Math.hypot(h.vx, h.vz); if (l < 0.5) return; tx = h.x + (h.vx / l) * 20; tz = h.z + (h.vz / l) * 20; }
    const power = 1 + this.up("power") * 0.15;
    h.gunCD = 1 / g.rate; h.ammo--;
    if (g.chain > 0) { this.tesla(h, tx, tz, g, power); return; }
    const col = tC.set(g.color);
    for (let p = 0; p < g.pellets; p++) {
      const spread = g.pellets > 1 ? (p / (g.pellets - 1) - 0.5) * g.spread * 2 : 0;
      this.shoot(h, tx, tz, g.home ? home : -1, g.dmg * power, g.speed, g.pierce, g.splash, g.lob, col, spread);
    }
    sfx(g.id === "spitter" ? "shot" : g.id, { pan: this.pan(h.x), rate: 0.95 + Math.random() * 0.1 });
    this.glow.spawn(h.x, 1.2, h.z, 0, 2, 0, 0.18, 2 + h.r * 0.4, col.getHex());
  }
  private shoot(h: Hole, tx: number, tz: number, home: number, dmg: number, speed: number, pierce: number, splash: number, lob: boolean, col: THREE.Color, spread = 0) {
    const s = this.shots.find((x) => !x.on); if (!s) return;
    let dx = tx - h.x, dz = tz - h.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (spread) { const c = Math.cos(spread), si = Math.sin(spread); const nx = dx * c - dz * si; dz = dx * si + dz * c; dx = nx; }
    s.on = true; s.x = h.x + dx * h.r * 0.5; s.z = h.z + dz * h.r * 0.5; s.y = 1.2; s.dmg = dmg; s.owner = h.i; s.pierce = pierce; s.splash = splash; s.home = home; s.lob = lob; s.col.copy(col); s.size = 0.32 + Math.min(1.2, h.r * 0.08); s.hitB = -1;
    if (lob) { const t = Math.max(0.6, d / speed); s.vx = (tx - s.x) / t; s.vz = (tz - s.z) / t; s.vy = 9.8 * t * 0.5 + 1; s.life = t + 0.3; }
    else { s.vx = dx * speed; s.vz = dz * speed; s.vy = 0; s.life = (this.gun.range + h.r * 1.4 + 6) / speed; }
    if (!h.me) s.size = 0.4;
  }
  private tesla(h: Hole, tx: number, tz: number, g: Gun, power: number) {
    let x = h.x, z = h.z;
    const n = g.chain;
    const hitSet: number[] = [];
    let nx = tx, nz = tz;
    for (let k = 0; k < n; k++) {
      // a zig-zag bolt
      const segs = 6;
      for (let s = 0; s <= segs; s++) { const u = s / segs; this.glow.spawn(x + (nx - x) * u + (Math.random() - 0.5) * 0.8, 1.2 + (Math.random() - 0.5) * 0.6, z + (nz - z) * u + (Math.random() - 0.5) * 0.8, 0, 0, 0, 0.2, 1.4, 0xc8a8ff); }
      this.hitAt(nx, nz, g.dmg * power, h.i, 1.5, 0);
      hitSet.push(Math.round(nx * 10) * 1000 + Math.round(nz * 10));
      x = nx; z = nz;
      let bd = 14, found = false;
      for (const o of this.holes) { if (!o.on || o === h || o.dead) continue; const key = Math.round(o.x * 10) * 1000 + Math.round(o.z * 10); if (hitSet.includes(key)) continue; const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; nx = o.x; nz = o.z; found = true; } }
      if (!found) break;
    }
    sfx("tesla", { pan: this.pan(h.x) });
  }
  private updateShots(dt: number) {
    let n = 0;
    for (const s of this.shots) {
      if (!s.on) continue;
      s.life -= dt;
      if (s.home >= 0) {
        const tx = s.home === 100 ? this.boss.x : this.holes[s.home]?.x, tz = s.home === 100 ? this.boss.z : this.holes[s.home]?.z;
        if (tx !== undefined && tz !== undefined && (s.home === 100 ? this.boss.on : this.holes[s.home].on && !this.holes[s.home].dead)) { const sp = Math.hypot(s.vx, s.vz), dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, dt * 4); s.vx += ((dx / d) * sp - s.vx) * k; s.vz += ((dz / d) * sp - s.vz) * k; }
      }
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (s.lob) { s.vy -= 9.8 * dt; s.y += s.vy * dt; if (s.y <= 0.2) { this.hitAt(s.x, s.z, s.dmg, s.owner, s.splash, 1); s.on = false; continue; } }
      if (s.life <= 0) { if (s.splash > 0) this.hitAt(s.x, s.z, s.dmg, s.owner, s.splash, 0); s.on = false; continue; }
      if (!s.lob) {
        // holes
        for (const h of this.holes) {
          if (!h.on || h.dead || h.i === s.owner || h.spawnT > 0) continue;
          if (Math.hypot(h.x - s.x, h.z - s.z) < h.r + 0.5) { this.hitAt(s.x, s.z, s.dmg, s.owner, s.splash, 0, h); if (s.pierce-- <= 0) { s.on = false; break; } }
        }
        if (!s.on) continue;
        // the titan
        const b = this.boss;
        if (b.on && s.owner === 0 && b.state !== "sink" && Math.hypot(b.x - s.x, b.z - s.z) < this.titanS() * 0.75) { this.hitAt(s.x, s.z, s.dmg, s.owner, s.splash, 0); this.hurtTitan(s.dmg); s.on = false; continue; }
        // buildings stop shots
        let hitB: Obj | null = null;
        this.world.near(s.x, s.z, 10, (o) => { if (hitB || o.hp <= 0) return; if (Math.hypot(o.x - s.x, o.z - s.z) < o.s * 0.8 && s.y < o.h) hitB = o; });
        if (hitB) { const o = hitB as Obj; if (o.i !== s.hitB) { s.hitB = o.i; this.damageObj(o, s.dmg * (s.owner === 0 ? 1 : 0.3), s.owner); this.hitAt(s.x, s.z, 0, s.owner, s.splash, 0); if (s.pierce-- <= 0) { s.on = false; continue; } } }
      }
      tM.compose(tV.set(s.x, s.y, s.z), tQ.identity(), tS.setScalar(s.size)); this.shotMesh.setMatrixAt(n, tM); this.shotMesh.setColorAt(n, s.col); n++;
      if (Math.random() < 0.5) this.glow.spawn(s.x, s.y, s.z, 0, 0, 0, 0.22, s.size * 3, s.col.getHex());
    }
    for (let i = n; i < this.shotMesh.count; i++) this.shotMesh.setMatrixAt(i, HIDE);
    this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
  }
  /** a hit at (x, z): sparks, damage to a hole directly hit (or every hole in a splash), the titan, buildings in a splash */
  private hitAt(x: number, z: number, dmg: number, owner: number, splash: number, lobbed: 0 | 1, direct?: Hole) {
    this.glow.burst(x, 1, z, 5, 5, 0.3, 1.2, 0xffe8a0, 6, 2);
    if (dmg <= 0) return;
    const hurt = (h: Hole, k: number) => { if (h.i === owner || h.dead || h.spawnT > 0) return; const lv = dmg * k / 95; this.shrink(h, lv); h.stun = Math.max(h.stun, 0.25); if (h.me) { this.opts.onEvent({ k: "warn", text: "You're hit!" }); } sfx("hit", { pan: this.pan(h.x), gain: h.me ? 1 : 0.6 }); };
    if (direct) hurt(direct, 1);
    if (splash > 0) {
      this.blasts.boom(x, 0.8, z, splash * 0.4);
      for (const h of this.holes) { if (!h.on || h === direct) continue; const d = Math.hypot(h.x - x, h.z - z); if (d < splash + h.r) hurt(h, 0.6); }
      if (this.boss.on && owner === 0 && Math.hypot(this.boss.x - x, this.boss.z - z) < splash + this.titanS()) this.hurtTitan(dmg * 0.5);
      this.world.near(x, z, splash + 10, (o) => { const d = Math.hypot(o.x - x, o.z - z); if (d > splash + o.s * 0.5) return; if (o.hp > 0) this.damageObj(o, dmg * 0.6, owner); else if (lobbed && o.def.cat !== "pickup") this.world.throwIt(o, (x - o.x) * 1.4, 5, (z - o.z) * 1.4); });
    }
  }
  private damageObj(o: Obj, dmg: number, owner: number) {
    o.hp -= dmg; o.hit = 0.15;
    if (owner === 0) sfx("hit_bld", { pan: this.pan(o.x), rate: 0.9 + Math.random() * 0.2, gain: 0.6 });
    if (o.hp <= 0) this.crumble(o, owner);
  }
  /** a building falls to pieces: rubble flies out, dust rolls, the camera shakes */
  crumble(o: Obj, owner: number) {
    if (!o.on || o.st !== 0) return;
    const k = Math.max(3, Math.min(12, Math.round(o.s * 0.9))), sp = shapeOf("rubble").s;
    for (let i = 0; i < k; i++) {
      const a = Math.random() * 6.28, rr = Math.random() * o.s * 0.5, ps = Math.max(0.5, o.s * (0.2 + Math.random() * 0.18));
      const r = this.world.spawn("rubble", o.x + Math.cos(a) * rr, o.z + Math.sin(a) * rr, a, ps / sp);
      if (r) { this.world.tint(r, o.col); r.y = Math.random() * o.h * 0.5; this.world.throwIt(r, Math.cos(a) * (3 + Math.random() * 6), 3 + Math.random() * 7, Math.sin(a) * (3 + Math.random() * 6)); }
    }
    for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28; this.fx.spawn(o.x + Math.cos(a) * o.s * 0.6, Math.random() * o.h * 0.4, o.z + Math.sin(a) * o.s * 0.6, Math.cos(a) * 3, 1 + Math.random() * 3, Math.sin(a) * 3, 1.8, 3 + o.s * 0.5, 0xc8c0b4, -0.3, 1.6, 1, 0.75); }
    this.blasts.boom(o.x, o.h * 0.3, o.z, 1 + o.s * 0.2, 0, 0, 0, 2);
    sfx("crumble", { pan: this.pan(o.x), gain: Math.min(1, 0.4 + o.s * 0.06) });
    this.shakeK = Math.min(1.2, this.shakeK + o.s * 0.05);
    if (o.tag === 2 && owner === 0 && this.phase.kind === "demolish") { this.prog++; this.pops.push({ x: o.x, y: o.h * 0.5, z: o.z, t: 0, text: `Tower down! ${this.prog}/${this.phase.goal}`, color: "#ffb05a", big: true }); }
    if (owner === 0) this.addCoins(Math.round(3 + o.s));
    this.world.kill(o);
  }
  /** throw a bomb at the best target in reach (or ahead) */
  throwBomb(h: Hole) {
    if (h.dead || h.spawnT > 0 || this.mode === "eaten" || this.mode === "phaseEnd") return;
    if (h.me && this.bombs <= 0) { if (this.mode === "play") this.opts.onEvent({ k: "warn", text: "No bombs — find a bomb crate" }); return; }
    if (h.bombCD > 0 && h.me) return;
    const reach = 26 + h.r * 1.5;
    let tx = h.x, tz = h.z, bd = reach, found = false;
    const b = this.boss;
    if (b.on && b.state !== "down" && b.state !== "sink") { const d = Math.hypot(b.x - h.x, b.z - h.z); if (d < reach + 10) { tx = b.x; tz = b.z; found = true; bd = 0; } }
    if (!found) for (const o of this.holes) { if (!o.on || o === h || o.dead) continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd) { bd = d; tx = o.x + o.vx * 0.8; tz = o.z + o.vz * 0.8; found = true; } }
    if (!found) { let best: Obj | null = null, bb = reach; this.world.near(h.x, h.z, reach, (o) => { if (o.hp <= 0 || o.s <= h.r * FIT) return; const d = Math.hypot(o.x - h.x, o.z - h.z) - (o.tag === 2 ? 20 : 0); if (d < bb) { bb = d; best = o; } }); if (best) { tx = (best as Obj).x; tz = (best as Obj).z; found = true; } }
    if (!found) { const l = Math.hypot(h.vx, h.vz) || 1; tx = h.x + (h.vx / l) * (10 + h.r * 2); tz = h.z + (h.vz / l) * (10 + h.r * 2); if (Math.hypot(h.vx, h.vz) < 0.5) { tx = h.x; tz = h.z - 10 - h.r * 2; } }
    if (h.me) { this.bombs--; this.opts.onBombs(this.bombs); h.bombCD = 0.6; }
    this.lob(h, tx, tz, h.me ? this.bombDef : bombOf("quake"));
  }
  private lob(h: Hole, tx: number, tz: number, def: BombDef) {
    const bo = this.bombsL.find((x) => !x.on); if (!bo) return;
    const t = 0.9; bo.on = true; bo.x = h.x; bo.z = h.z; bo.y = 1; bo.vx = (tx - h.x) / t; bo.vz = (tz - h.z) / t; bo.vy = 9.8 * t * 0.5 + 6; bo.t = 0; bo.def = def; bo.owner = h.i; bo.r = h.r;
    sfx("throw", { pan: this.pan(h.x) });
  }
  private updateBombs(dt: number) {
    for (const bo of this.bombsL) {
      if (!bo.on) continue;
      bo.t += dt; bo.vy -= (9.8 + 6 / 0.45) * dt; bo.x += bo.vx * dt; bo.y += bo.vy * dt; bo.z += bo.vz * dt;
      this.glow.spawn(bo.x, bo.y, bo.z, 0, 0, 0, 0.3, 1.6, new THREE.Color(bo.def.color).getHex());
      this.fx.spawn(bo.x, bo.y, bo.z, 0, 0.5, 0, 0.6, 0.9, 0x5a5a5a, 0, 1, 0, 0.6);
      if (bo.y <= 0.2 || bo.t > 3) { bo.on = false; this.explode(bo.x, bo.z, bo.def, bo.owner, bo.r); }
    }
  }
  private explode(x: number, z: number, def: BombDef, owner: number, ownerR: number) {
    const R = def.radius + ownerR * 0.5;
    this.blasts.boom(x, 1, z, R * 0.45, 0, 0, 0, def.id === "freeze" ? 1 : 0);
    if (def.id === "freeze") this.glow.burst(x, 1, z, 30, R * 1.4, 0.9, 3, 0xbfefff, 0, 2);
    if (def.id === "magnet") this.glow.burst(x, 1, z, 30, R, 0.9, 2.4, 0xb07aff, 0, 1);
    if (def.id === "nova") this.glow.spawn(x, 2, z, 0, 0, 0, 0.6, R * 5, 0xffe83a);
    sfx(def.id === "freeze" ? "freeze" : def.id === "magnet" ? "magnet" : def.id === "nova" ? "nova" : R > 14 ? "boom_big" : "boom", { pan: this.pan(x) });
    this.shakeK = Math.min(1.3, this.shakeK + 0.5 + R * 0.02);
    this.world.near(x, z, R + 14, (o) => {
      if (o.def.cat === "pickup") return;
      const d = Math.hypot(o.x - x, o.z - z); if (d > R + o.s * 0.5) return;
      const f = 1 - Math.min(1, d / (R * 1.3));
      if (o.hp > 0) { this.damageObj(o, def.dmg * (0.4 + f * 0.6), owner); return; }
      if (def.id === "magnet") { this.world.throwIt(o, (x - o.x) * 1.3, 4 + Math.random() * 3, (z - o.z) * 1.3); return; }
      if (o.s < 4) { const a = Math.atan2(o.z - z, o.x - x), sp = 4 + f * 10; this.world.throwIt(o, Math.cos(a) * sp, 5 + f * 8, Math.sin(a) * sp); if (o.def.anim) o.panic = 2; }
    });
    for (const h of this.holes) {
      if (!h.on || h.dead || h.i === owner || h.spawnT > 0) continue;
      const d = Math.hypot(h.x - x, h.z - z); if (d > R + h.r) continue;
      if (def.id === "freeze") { if (!(h.me && this.powers.shield > 0)) h.frozen = 4; }
      else if (def.id === "magnet") { const dd = d || 1; h.vx += ((x - h.x) / dd) * 14; h.vz += ((z - h.z) / dd) * 14; this.shrink(h, 0.5); }
      else { this.shrink(h, def.id === "nova" ? 2 : 1); h.stun = 1.2; }
      if (h.me) this.opts.onEvent({ k: "warn", text: "Blast! You shrank" });
    }
    if (this.boss.on && owner === 0 && Math.hypot(this.boss.x - x, this.boss.z - z) < R + this.titanS()) this.hurtTitan(def.dmg * 0.6);
  }
  private warn(x: number, z: number, r: number, t: number, kind: 0 | 1) { const w = this.warns.find((q) => !q.on); if (!w) return; w.on = true; w.x = x; w.z = z; w.r = r; w.t = 0; w.max = t; w.kind = kind; }
  private updateWarns(dt: number) {
    let n = 0;
    for (const w of this.warns) {
      if (!w.on) continue;
      w.t += dt;
      if (w.t >= w.max) {
        w.on = false;
        // the hit lands: holes inside shrink, small things fly, buildings crack
        this.blasts.boom(w.x, 0.6, w.z, w.r * 0.35, 0, 0, 0, w.kind === 0 ? 2 : 0);
        sfx(w.kind === 0 ? "stomp" : "boom", { pan: this.pan(w.x) }); this.shakeK = Math.min(1.3, this.shakeK + (w.kind === 0 ? 0.9 : 0.4));
        for (const h of this.holes) { if (!h.on || h.dead) continue; if (Math.hypot(h.x - w.x, h.z - w.z) < w.r) { this.shrink(h, w.kind === 0 ? 1 : 0.5); h.stun = 0.8; if (h.me) this.opts.onEvent({ k: "warn", text: w.kind === 0 ? "Stomped! You shrank" : "Hit! You shrank" }); } }
        this.world.near(w.x, w.z, w.r + 8, (o) => { if (o.def.cat === "pickup") return; const d = Math.hypot(o.x - w.x, o.z - w.z); if (d > w.r) return; if (o.hp > 0) { o.hp -= 140; if (o.hp <= 0) this.crumble(o, -1); } else if (o.s < 3) this.world.throwIt(o, (o.x - w.x) * 1.2, 6, (o.z - w.z) * 1.2); });
        continue;
      }
      const k = w.t / w.max, pulse = 0.5 + 0.5 * Math.sin(this.time * 18);
      tM.compose(tV.set(w.x, 0.08, w.z), tQ.identity(), tS.set(w.r, 1, w.r)); this.warnMesh.setMatrixAt(n, tM); this.warnMesh.setColorAt(n, tC.setRGB(1, 0.15 + pulse * 0.2, 0.1)); n++;
      if (n < 48) { tM.compose(tV.set(w.x, 0.09, w.z), tQ.identity(), tS.set(w.r * k, 1, w.r * k)); this.warnMesh.setMatrixAt(n, tM); this.warnMesh.setColorAt(n, tC.setRGB(1, 0.45, 0.2)); n++; }
    }
    for (let i = n; i < 48; i++) this.warnMesh.setMatrixAt(i, HIDE);
    this.warnMesh.instanceMatrix.needsUpdate = true; if (this.warnMesh.instanceColor) this.warnMesh.instanceColor.needsUpdate = true;
    // landing marks under sky drops: green if it fits you, red if not
    let m = 0;
    for (const i of this.world.active) {
      const o = this.world.objs[i]; if (!o || !o.on || o.st !== 3 || m >= 48) continue;
      const fits = o.s <= this.hero.r * FIT, k = 1 - Math.min(1, o.y / 60);
      tM.compose(tV.set(o.x, 0.06, o.z), tQ.identity(), tS.set(o.s * (1.1 + (1 - k) * 0.8), 1, o.s * (1.1 + (1 - k) * 0.8))); this.markMesh.setMatrixAt(m, tM); this.markMesh.setColorAt(m, fits ? tC.setRGB(0.3, 1, 0.6) : tC.setRGB(1, 0.3, 0.3)); m++;
    }
    for (let i = m; i < 48; i++) this.markMesh.setMatrixAt(i, HIDE);
    this.markMesh.instanceMatrix.needsUpdate = true; if (this.markMesh.instanceColor) this.markMesh.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- camera
  private camUpdate(dt: number) {
    const h = this.hero, c = this.cine, portrait = this.h > this.w * 1.05;
    const zk = portrait ? 1.6 : 1;
    this.zoomBump = Math.max(0, this.zoomBump - dt * 1.5);
    const r = Math.max(0.8, h.r);
    let H = (22 + r * 5.2) * zk * (1 + this.zoomBump * 0.06), D = H * 0.42;
    let lx = h.x + h.vx * 0.3, lz = h.z + h.vz * 0.3 - (portrait ? r * 0.4 : 0);
    let px = lx, py = H, pz = lz + D;
    let follow = 4;
    if (c) {
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u);
      switch (c.kind) {
        case "stage": case "intro": {
          // from low over the district toward the landmark, up and round to the hole
          const a0 = Math.atan2(c.x - h.x, c.z - h.z) + Math.PI, R0 = this.L.half * (c.kind === "stage" ? 1.15 : 0.9);
          const sx = h.x + Math.sin(a0) * R0, sz = h.z + Math.cos(a0) * R0, sy = c.kind === "stage" ? 7 : 22;
          const arc = Math.sin(e * Math.PI) * (c.kind === "stage" ? 30 : 16);
          px = sx + (px - sx) * e; py = sy + (py - sy) * e + arc; pz = sz + (pz - sz) * e;
          const lx0 = c.x, lz0 = c.z; lx = lx0 + (lx - lx0) * e; lz = lz0 + (lz - lz0) * e;
          follow = 30; break;
        }
        case "gulp": { this.lowK = 1; break; }
        case "rival": { H *= 0.75; D *= 0.75; px = lx; py = H; pz = lz + D; break; }
        case "eaten": { const a = this.holes[c.by ?? 0]; if (a && a.on) { lx = a.x; lz = a.z; px = a.x + 4; py = 10 + a.r * 2.4; pz = a.z + 8 + a.r * 2; } follow = 3; break; }
        case "phaseEnd": case "bossOut": { const ang = c.t * 0.55 + 0.4, rr = 16 + r * 3.2; px = h.x + Math.sin(ang) * rr; pz = h.z + Math.cos(ang) * rr; py = 9 + r * 2.2; lx = h.x; lz = h.z; follow = 3; break; }
        case "boss": case "bossDown": { const b = this.boss; const dx = h.x - b.x, dz = h.z - b.z, d = Math.hypot(dx, dz) || 1; px = b.x + (dx / d) * (30 + this.titanS() * 1.5); pz = b.z + (dz / d) * (30 + this.titanS() * 1.5); py = 6; lx = b.x; lz = b.z; follow = 2.5; break; }
        case "attract": { const ang = this.time * 0.08; const rr = 30 + r * 4; px = h.x + Math.sin(ang) * rr; pz = h.z + Math.cos(ang) * rr; py = 22 + r * 3; lx = h.x; lz = h.z; follow = 1.5; break; }
      }
    }
    this.lowK = Math.max(0, this.lowK - dt * 1.4);
    if (this.lowK > 0 && (!c || c.kind === "gulp")) { const k = this.lowK; py = H * (1 - k * 0.42); pz = lz + D * (1 + k * 0.35); }
    const f = 1 - Math.exp(-dt * follow);
    this.camPos.x += (px - this.camPos.x) * f; this.camPos.y += (py - this.camPos.y) * f; this.camPos.z += (pz - this.camPos.z) * f;
    this.camLook.x += (lx - this.camLook.x) * Math.min(1, f * 1.4); this.camLook.z += (lz - this.camLook.z) * Math.min(1, f * 1.4);
    let ly = 0; if (c && (c.kind === "boss" || c.kind === "bossDown")) ly = this.titanS() * 1.2;
    this.camLook.y += (ly - this.camLook.y) * f;
    this.shakeK = Math.max(0, this.shakeK - dt * 2.2);
    const s = this.shakeK * this.shakeK * 0.9;
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    this.camera.lookAt(this.camLook);
    // the x-ray follows your hole (or what the camera is watching)
    this.wu.uCam.value.copy(this.camera.position);
    if (c && (c.kind === "boss" || c.kind === "stage" || c.kind === "intro" || c.kind === "attract")) this.wu.uCutR.value = 0;
    else { this.wu.uFocus.value.set(h.x, 1, h.z); this.wu.uCutR.value = h.dead ? 0 : 3 + h.r * 1.5; }
  }
  private pan(x: number) { return Math.max(-0.8, Math.min(0.8, (x - this.camLook.x) / 30)); }

  // ---------------------------------------------------------------- HUD and overlay
  private emitHud(force: boolean) {
    void force;
    const ph = this.phase, h = this.hero, b = this.boss;
    const goal = ph.goal, prog = ph.kind === "boss" ? (b.on ? 1 - b.hp / b.max : 1) : Math.min(1, this.prog / Math.max(1, goal));
    const progText = ph.kind === "grow" ? `Size ${h.level} / ${goal}` : ph.kind === "hunt" ? `${this.prog} / ${goal} ${ph.targetName}` : ph.kind === "brawl" ? `${this.prog} / ${goal} rival holes swallowed` : ph.kind === "rush" ? `${this.prog} / ${goal} coins` : ph.kind === "demolish" ? `${this.prog} / ${goal} towers down` : ph.kind === "heist" ? `${this.prog} / ${goal} train cars` : ph.kind === "catch" ? `${this.prog} / ${goal} caught` : b.state === "down" ? `Swallow it! (size ${this.titanNeed()})` : "Shoot and bomb the titan";
    const list = this.holes.filter((o) => o.on && !o.dead).sort((a, c) => c.level - a.level || c.prog - a.prog);
    const rank = list.indexOf(h) + 1;
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, district: ph.district, phase: this.phaseI + 1, phases: this.plan.phases.length, kind: ph.kind, title: ph.title, prog, progText,
      level: h.level, levelProg: Math.min(1, h.prog / needOf(h.level)), lives: this.lives, coins: this.coins, ammo: h.ammo, ammoCap: this.ammoMax, bombs: this.bombs, bombCap: this.bombMax, gun: this.gun.name, bomb: this.bombDef.id,
      powers: POWERS.filter((k) => this.powers[k] > 0).map((k) => ({ id: k, left: this.powers[k], secs: POWER_SECS[k] })),
      boss: b.on && this.phase.kind === "boss" ? { name: b.name, hp: b.hp / b.max, down: b.state === "down", need: this.titanNeed() } : null,
      mode: this.mode, remix: this.plan.remix, leaders: list.slice(0, 4).map((o) => ({ name: o.name, level: o.level, me: o.me, color: "#" + o.a.getHexString() })), rank, alive: list.length,
    });
  }
  private proj(x: number, y: number, z: number) { tV.set(x, y, z).project(this.camera); return { x: (tV.x * 0.5 + 0.5) * this.w, y: (-tV.y * 0.5 + 0.5) * this.h, on: tV.z < 1 && tV.z > -1 }; }
  private drawOverlay() {
    const c = this.ctx2, k = this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (this.mode === "attract") return;
    c.setTransform(k, 0, 0, k, 0, 0); c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    const fs = this.w < 520 ? 0.9 : 1;
    // names over the holes
    for (const h of this.holes) {
      if (!h.on || h.dead || h.spawnT > 0.6) continue;
      const p = this.proj(h.x, 0, h.z - h.r * 1.05); if (!p.on || p.x < -60 || p.x > this.w + 60 || p.y < -30 || p.y > this.h + 30) continue;
      const t = `${h.me ? "YOU" : h.name}  ${h.level}`;
      c.font = `900 ${12 * fs}px system-ui, sans-serif`;
      const tw = c.measureText(t).width + 16 * fs, th = 20 * fs;
      c.fillStyle = h.me ? "rgba(255,255,255,0.95)" : "rgba(10,12,24,0.78)"; c.beginPath(); c.roundRect(p.x - tw / 2, p.y - th - 4, tw, th, th / 2); c.fill();
      c.fillStyle = "#" + h.a.getHexString(); c.beginPath(); c.roundRect(p.x - tw / 2, p.y - th - 4, 5 * fs, th, [th / 2, 0, 0, th / 2]); c.fill();
      c.fillStyle = h.me ? "#10121e" : h.r > this.hero.r * 1.12 ? "#ff8a8a" : this.hero.r > h.r * 1.12 ? "#9affc8" : "#ffffff"; c.fillText(t, p.x + 2, p.y - th / 2 - 4);
    }
    // targets: marked things, towers with their health, trains
    const kind = this.phase.kind;
    if (kind === "hunt" || kind === "demolish" || kind === "heist") {
      let shown = 0, offs = 0;
      const hx = this.hero.x, hz = this.hero.z;
      const cand: Obj[] = [];
      for (const o of this.world.objs) if (o && o.on && o.st === 0 && (kind === "heist" ? o.def.cat === "train" : o.tag > 0)) cand.push(o);
      cand.sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz));
      for (const o of cand) {
        if (shown > 14) break;
        const p = this.proj(o.x, o.h + 1.2, o.z);
        const onScreen = p.on && p.x > 20 && p.x < this.w - 20 && p.y > 40 && p.y < this.h - 40;
        if (onScreen) {
          shown++;
          const bob = Math.sin(this.time * 5 + o.i) * 3, fits = o.s <= this.hero.r * FIT;
          c.fillStyle = kind === "demolish" ? "#ffb05a" : fits ? "#3affb0" : "#ffd23a"; c.strokeStyle = "rgba(8,10,20,0.9)"; c.lineWidth = 3;
          c.beginPath(); c.moveTo(p.x, p.y + bob); c.lineTo(p.x - 8, p.y - 12 + bob); c.lineTo(p.x + 8, p.y - 12 + bob); c.closePath(); c.stroke(); c.fill();
          if (o.tag === 2 && o.maxHp > 0) { const w = 46; c.fillStyle = "rgba(8,10,20,0.85)"; c.fillRect(p.x - w / 2 - 1, p.y - 24 + bob, w + 2, 7); c.fillStyle = "#ff7a3a"; c.fillRect(p.x - w / 2, p.y - 23 + bob, (w * Math.max(0, o.hp)) / o.maxHp, 5); }
          else if (!fits) { c.font = `900 ${10 * fs}px system-ui, sans-serif`; c.lineWidth = 3; const t = `size ${sizeFor(o.s)}`; c.strokeText(t, p.x, p.y - 20 + bob); c.fillStyle = "#ffd23a"; c.fillText(t, p.x, p.y - 20 + bob); }
        } else if (offs < 3) {
          offs++;
          // an arrow at the screen edge pointing to it
          const p2 = this.proj(o.x, 0, o.z), cx = this.w / 2, cy = this.h / 2;
          let dx = p2.x - cx, dy = p2.y - cy; if (!p2.on) { dx = -dx; dy = -dy; }
          const a = Math.atan2(dy, dx), m = 34, ex = Math.max(m, Math.min(this.w - m, cx + Math.cos(a) * this.w)), ey = Math.max(m + 70, Math.min(this.h - m - 60, cy + Math.sin(a) * this.h));
          c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = kind === "demolish" ? "#ffb05a" : "#3affb0"; c.strokeStyle = "rgba(8,10,20,0.9)"; c.lineWidth = 3; c.beginPath(); c.moveTo(12, 0); c.lineTo(-8, -9); c.lineTo(-4, 0); c.lineTo(-8, 9); c.closePath(); c.stroke(); c.fill(); c.restore();
        }
      }
    }
    // the titan's health over its head when it's on screen and not in the HUD's way
    // pop-up numbers
    for (const p of this.pops) {
      const s = this.proj(p.x, p.y, p.z); if (!s.on) continue;
      const a = Math.max(0, 1 - Math.max(0, p.t - 0.7) / 0.6), sz = (p.big ? 17 : 13) * fs * (1 + Math.max(0, 0.25 - p.t) * 2);
      c.globalAlpha = a; c.font = `900 ${sz}px system-ui, sans-serif`; c.lineWidth = 4; c.strokeStyle = "rgba(8,10,20,0.85)"; c.strokeText(p.text, s.x, s.y); c.fillStyle = p.color; c.fillText(p.text, s.x, s.y);
    }
    c.globalAlpha = 1;
  }
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.fov = this.h > this.w ? 58 : 50; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(2, pixelRatioFor(this.quality) * 1.15);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
    this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.camera.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.camera.fov);
  }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointer); window.removeEventListener("pointerup", this.onPointer); this.renderer.domElement.removeEventListener("pointermove", this.onMove);
    this.gov.dispose(); this.titan?.dispose(); this.world.dispose(); this.city.dispose(); this.holeFx.dispose();
    for (const m of [this.shotMesh, this.warnMesh, this.markMesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.fx.dispose(); this.glow.dispose(); this.blasts.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __sink?: Game }).__sink;
  }
}
export type { SinkSfx };
