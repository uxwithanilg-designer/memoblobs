// Cubeland Commando — the 3D game, in first person. You are one commando in a valley of Cubeland: you move (stick /
// WASD), look and aim (drag / mouse), shoot (hold FIRE / click — or let it fire by itself when the sights are on a
// mob), aim down the sights (the Longshot's scope zooms right in), reload, slash with your knife, throw grenades and use
// your commando's power, and you get each phase's job done: hold out against waves, smash a body count, seal the Rift
// portals, light the purifier totems, free villagers and walk them to the bell, mine ore, keep the village standing,
// light the lanterns, escort the minecart, defuse the TNT, hunt champions — and on boss stages, beat the boss. All the
// while the Blight creeps over the ground; kill mobs on it, seal rifts and light totems to purify it back.
// Your arms and gun are drawn in their own little scene over the world (bob, sway, recoil, reload, swap, knife and
// throw animations, muzzle flash, brass flying out). The camera leaves your eyes for cinematic shots: the sweep in over
// the region at the start of a stage, a crane up to each phase's job, a boss climbing out of the Rift, slow-motion
// kill cams, going down, and the stage-clear orbit. Phases chain into the stage, the stage clears and the next one
// starts by itself. Everything is drawn instanced and nothing is allocated per frame.
import * as THREE from "three";
import { antialiasFor, autoQuality, FrameGovernor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { Field, HALF } from "./field";
import { Legion, rayS, hitOf, type Ctx, type Mob } from "./legion";
import { Objectives, type OCtx } from "./objectives";
import { Fx } from "./fx";
import { Vox } from "./vox";
import { Blobs, RigBatch, newPose, poseCheer, poseDie, poseJump, poseReset, poseRun, poseAim } from "./rig";
import { fpArmGeo, gunGeo, heroParts, knifeGeo, MUZZLE_Z } from "./models";
import { boostModel, gemModel, heartModel, kegModel, powerCrateModel, projModel, sentryModel, type Model, type ProjKey } from "./objs";
import { stagePlan, type Phase, type PhaseKind, type StagePlan } from "./stages";
import { ABILITIES, GUNS, NADES, POWERS, POWER_TIME, heroOf, statsFor, type AbilityId, type ArmoryId, type Gun, type GunId, type HeroId, type Levels, type NadeId, type PowerId, type Stats } from "./gear";
import { MOBS, type MobType } from "./mobs";
import { worldOf, type World } from "./worlds";
import { Ambience, ear, sfx, sfxAt, type CommandoSfx } from "./sound";
import { angleTo, clamp, damp, lerp, makeRng } from "./util";

export type Mode = "attract" | "intro" | "play" | "down" | "clear";
export interface Hud {
  mode: Mode; stage: number; title: string; world: string; accent: string;
  phase: number; phases: number; phaseName: string; goal: string; kind: PhaseKind; prog: number; count: string;
  wave: number; waves: number; breakT: number;
  hp: number; maxHp: number; shield: number; x2: number;
  gems: number; combo: number; kills: number; saved: number; onBlight: boolean;
  slot: number; slots: { name: string; color: string }[]; power: { name: string; color: string; t: number } | null;
  ammo: { mag: number; max: number; reload: number } | null;
  nade: { id: NadeId; icon: string; name: string; ready: number }; ability: { name: string; icon: string; ready: number; active: boolean };
  boss: { name: string; hp: number } | null; champ: { name: string; hp: number } | null; obj: { name: string; hp: number } | null;
  aimOn: boolean; scope: boolean; ads: boolean;
}
export type GameEvent =
  | { k: "intro"; n: number; title: string; target: string; brief: string; world: string; concept: string; resume: boolean; next: boolean }
  | { k: "go" } | { k: "phase"; i: number; of: number; name: string; goal: string; kind: PhaseKind }
  | { k: "phaseClear"; i: number; of: number; name: string } | { k: "wave"; n: number; of: number } | { k: "waveClear"; n: number; of: number }
  | { k: "clear"; n: number; title: string; kills: number; gems: number; rescued: number; boss: boolean; saved: number }
  | { k: "down"; reason: string } | { k: "respawn" } | { k: "boss"; name: string; title: string } | { k: "bossDown"; name: string }
  | { k: "champ"; name: string } | { k: "champDown"; name: string } | { k: "power"; name: string } | { k: "boost"; what: "nuke" | "x2" | "shield" }
  | { k: "heart"; hp: number } | { k: "ability"; name: string } | { k: "ready" } | { k: "toast"; text: string; color: string } | { k: "combo"; n: number }
  | { k: "progress"; stage: number; phase: number; wave: number; done: number } | { k: "objLost"; name: string } | { k: "reload" };
export interface GameOpts {
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void;
  hero: HeroId; levels: Levels; loadout: [ArmoryId, ArmoryId]; nade: NadeId; nades: NadeId[];
  autoFire: boolean; sens: number; cine: boolean; gems: number; touch: boolean;
}

type ProjKind = "nade" | "pumpkin" | "rocket" | "plasma" | "tnt" | "arrow" | "fireball" | "boulder" | "web" | "bomblet";
interface Proj { alive: boolean; kind: ProjKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; dmg: number; splash: number; player: boolean; nade: NadeId; bounced: number; color: string }
type PickKind = "gem" | "heart" | "power" | "boost";
interface Pick { alive: boolean; kind: PickKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; amount: number; power: PowerId; boost: "nuke" | "x2" | "shield"; key: string }
interface Pool { alive: boolean; x: number; z: number; t: number; life: number; r: number; dps: number; web: boolean }
interface Num { alive: boolean; x: number; y: number; z: number; text: string; color: string; t: number; big: boolean }
interface Wave { alive: boolean; x: number; z: number; R: number; t: number }
interface Cine { kind: "intro" | "phase" | "boss" | "kill" | "clear" | "down"; t: number; dur: number; x: number; y: number; z: number; a: number }

const HERO_S = 0.9, EYE = 1.62;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _o = new THREE.Object3D();
const _hit = { m: null as Mob | null, t: 0, head: false };
const _pose = newPose();
const _targets: { x: number; z: number }[] = [];
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(70, 1, 0.08, 2000);
  readonly q: Quality; readonly phone = isPhone();
  private gov: FrameGovernor; private overlay: HTMLCanvasElement; private octx: CanvasRenderingContext2D;
  private w = 1; private h = 1; private raf = 0; private running = false; private last = 0;
  private mats: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial };
  private shadows: boolean;
  field: Field | null = null; readonly legion: Legion; readonly obj: Objectives; readonly fx: Fx; private blobs: Blobs;
  private amb = new Ambience();
  private onHud: (h: Hud) => void; private onEvent: (e: GameEvent) => void;
  // the commando
  heroId: HeroId; private stats: Stats; private levels: Levels; private heroBatch: RigBatch | null = null;
  hero = { x: 0, y: 0, z: 8, vy: 0, yaw: Math.PI, hp: 600, maxHp: 600, ground: true, inv: 0, down: false, ph: 0, run: 0, recoil: 0, slamT: 0, dashT: 0, dashX: 0, dashZ: 0, land: 0, gy: 0 };
  // the third-person gun (cinematics, the menu)
  private tpGun: THREE.Mesh; private gunGeos = new Map<string, THREE.BufferGeometry>();
  // the first-person view: its own scene and camera, drawn over the world
  private vmScene = new THREE.Scene(); private vmCam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
  private vmRoot = new THREE.Group(); private vmGun: THREE.Mesh; private vmGun2: THREE.Mesh; private vmArmR: THREE.Mesh; private vmArmL: THREE.Mesh; private vmKnife: THREE.Mesh; private vmFlash: THREE.Mesh; private vmFlash2: THREE.Mesh;
  private vmHemi: THREE.HemisphereLight; private vmSun: THREE.DirectionalLight;
  private bob = 0; private swayX = 0; private swayY = 0; private kickZ = 0; private kickR = 0; private punch = 0; private flashT = 0; private adsK = 0; private swapT = 0; private sprintK = 0; private lookDX = 0; private lookDY = 0;
  private muzzle = new THREE.Vector3(); private muzzle2 = new THREE.Vector3();
  // the camera
  yaw = Math.PI; pitch = 0; private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private shake = 0; private fovKick = 0; private camSnap = true;
  // input
  private move = { x: 0, y: 0 }; private fireHeld = false; private aimHeld = false; private sprint = false; private jumpQ = false;
  autoFire: boolean; sens: number; cineOn: boolean; private touch: boolean;
  // weapons and toys
  loadout: [ArmoryId, ArmoryId]; slot = 0; power: { id: PowerId; t: number } | null = null; private shotT = 0; private spin = 0; private firing = false;
  private ammo = [0, 0]; private reloadT = 0; private reloadDur = 1; private knifeT = 0; private knifeCd = 0; private throwT = 0;
  nade: NadeId; nades: NadeId[]; private nadeCd: Record<NadeId, number> = { dynamite: 0, firecharge: 0, snowball: 0, spark: 0, firework: 0, riftorb: 0 };
  private abilityCd = 0; private storm = 0; private stormT = 0; private warpT = 0; private beam = { t: 0, x: 0, z: 0 }; private ringT = -1; private sentry = { t: 0, x: 0, z: 0, cd: 0, yaw: 0 }; private keg = { t: 0, x: 0, z: 0 };
  private x2 = 0; private shield = 0;
  private aimM: Mob | null = null; private aimPt = new THREE.Vector3(); private aimOn = false; private hitMark = 0; private hitHead = false;
  private hurtDir = 0; private hurtT = 0; private burnT = 0;
  // the stage
  plan: StagePlan; stage = 1; mode: Mode = "attract"; private modeT = 0; private t = 0; private tScale = 1; private slowT = 0;
  phaseI = 0; private phase: Phase | null = null; wave = 0; private waves = 0; private breakT = 0; private toSpawn = 0; private spawnT = 0; private surgeT = 0;
  private phaseKills = 0; private stageKills = 0; private stageGems = 0; private rescued = 0; private champsDone = 0; private champM: Mob | null = null; private champT = 0; private phaseGap = 0;
  gems: number; private combo = 0; private comboT = 0; private kills = 0; private purified = 0;
  private cine: Cine | null = null; private resumeDone = 0; private resumeWave = 0;
  private hudT = 0; private progT = 0;
  private wispCb = (x: number, z: number) => this.fx.wisp(x, z, this.field?.w.rift ?? "#C84AFF");
  private rng = makeRng(1);
  // pools
  private projs: Proj[] = []; private picks: Pick[] = []; private pools: Pool[] = []; private nums: Num[] = []; private pwaves: Wave[] = [];
  private projMesh = new Map<string, { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh }>();
  private pickMesh = new Map<string, { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh }>();
  private sentryMesh: THREE.Group; private kegMesh: THREE.Group;
  private ctx: Ctx; private octxO: OCtx;
  /** a fixed camera for the key art: [x, y, z, look-at x, y, z] (null in play) */
  photoCam: number[] | null = null;
  /** play by itself (the menu backdrop, the clip recorder and the tests) */
  bot = false;
  /** a test switch: the bot can be hurt */
  botMortal = false;
  /** show the commando from behind instead of first person (key art) */
  thirdPerson = false;

  constructor(host: HTMLElement, o: GameOpts) {
    this.q = (window as unknown as { __commandoQ?: Quality }).__commandoQ ?? autoQuality();
    this.onHud = o.onHud; this.onEvent = o.onEvent;
    this.heroId = o.hero; this.levels = o.levels; this.stats = statsFor(o.hero, o.levels);
    this.loadout = [...o.loadout]; this.nade = o.nade; this.nades = [...o.nades]; this.autoFire = o.autoFire; this.sens = o.sens; this.cineOn = o.cine; this.gems = o.gems; this.touch = o.touch;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.q), powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(pixelRatioFor(this.q));
    const fullPr = this.renderer.getPixelRatio();
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(fullPr * k); this.resize(this.w, this.h); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.autoClear = false;
    this.shadows = shadowsFor(this.q);
    this.renderer.shadowMap.enabled = this.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    this.overlay = document.createElement("canvas");
    Object.assign(this.overlay.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    host.appendChild(this.overlay);
    this.octx = this.overlay.getContext("2d")!;
    this.mats = { lit: new THREE.MeshLambertMaterial({ vertexColors: true }), glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };
    this.fx = new Fx(this.scene, this.phone);
    this.blobs = new Blobs(170); this.scene.add(this.blobs.mesh);
    this.legion = new Legion(this.scene, this.mats.lit, this.phone, this.shadows && this.q === "high");
    this.obj = new Objectives(this.scene, this.mats, this.mats.lit);
    this.tpGun = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.tpGun.matrixAutoUpdate = false; this.tpGun.frustumCulled = false; this.tpGun.castShadow = this.shadows;
    this.scene.add(this.tpGun);
    // the first-person rig: arms, the gun(s), the knife, the muzzle flash
    this.vmHemi = new THREE.HemisphereLight("#ffffff", "#444444", 1.6); this.vmSun = new THREE.DirectionalLight("#ffffff", 2.2); this.vmSun.position.set(0.5, 1, 0.6);
    this.vmScene.add(this.vmHemi, this.vmSun, this.vmRoot);
    this.vmGun = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.vmGun2 = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit);
    this.vmArmR = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.vmArmL = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit);
    this.vmKnife = new THREE.Mesh(knifeGeo(), this.mats.lit);
    const fv = new Vox(); fv.box(-0.11, -0.012, -0.02, 0.11, 0.012, 0.02, "#FFFFFF", { ao: 0 }); fv.box(-0.012, -0.11, -0.02, 0.012, 0.11, 0.02, "#FFFFFF", { ao: 0 }); fv.rotated(0, 0, 0, 0, 0, 0.785, () => { fv.box(-0.07, -0.01, -0.02, 0.07, 0.01, 0.02, "#FFFFFF", { ao: 0 }); fv.box(-0.01, -0.07, -0.02, 0.01, 0.07, 0.02, "#FFFFFF", { ao: 0 }); }); fv.box(-0.035, -0.035, -0.08, 0.035, 0.035, 0.04, "#FFFFFF", { ao: 0 });
    const flashG = fv.geometry();
    this.vmFlash = new THREE.Mesh(flashG, new THREE.MeshBasicMaterial({ color: "#FFE8A0", toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.vmFlash2 = new THREE.Mesh(flashG, this.vmFlash.material);
    for (const m of [this.vmGun, this.vmGun2, this.vmArmR, this.vmArmL, this.vmKnife, this.vmFlash, this.vmFlash2]) { m.frustumCulled = false; m.matrixAutoUpdate = false; this.vmRoot.add(m); }
    // pools and their instanced models
    for (let i = 0; i < 100; i++) this.projs.push({ alive: false, kind: "nade", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, dmg: 0, splash: 0, player: true, nade: "dynamite", bounced: 0, color: "#FFB060" });
    for (let i = 0; i < 140; i++) this.picks.push({ alive: false, kind: "gem", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, amount: 0, power: "minigun", boost: "x2", key: "gem" });
    for (let i = 0; i < 24; i++) this.pools.push({ alive: false, x: 0, z: 0, t: 0, life: 0, r: 0, dps: 0, web: false });
    for (let i = 0; i < 48; i++) this.nums.push({ alive: false, x: 0, y: 0, z: 0, text: "", color: "#fff", t: 0, big: false });
    for (let i = 0; i < 8; i++) this.pwaves.push({ alive: false, x: 0, z: 0, R: 0, t: 0 });
    const inst = (m: Model, cap: number) => { const lit = new THREE.InstancedMesh(m.lit, this.mats.lit, cap), glow = new THREE.InstancedMesh(m.glow, this.mats.glow, cap); for (const x of [lit, glow]) { x.frustumCulled = false; x.count = 0; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(x); } return { lit, glow }; };
    for (const k of ["nade", "pumpkin", "rocket", "plasma", "arrow", "fireball", "boulder"] as ProjKey[]) this.projMesh.set(k, inst(projModel(k), k === "boulder" ? 6 : 40));
    this.pickMesh.set("gem", inst(gemModel(), 90)); this.pickMesh.set("heart", inst(heartModel(), 16));
    for (const p of POWERS) this.pickMesh.set(`power:${p}`, inst(powerCrateModel(GUNS[p].color), 4));
    this.pickMesh.set("boost:nuke", inst(boostModel("#FF5A2A", "nuke"), 3)); this.pickMesh.set("boost:x2", inst(boostModel("#FFD23F", "x2"), 3)); this.pickMesh.set("boost:shield", inst(boostModel("#3AF0FF", "shield"), 3));
    const tm = sentryModel(), km = kegModel();
    this.sentryMesh = new THREE.Group(); this.sentryMesh.add(new THREE.Mesh(tm.lit, this.mats.lit), new THREE.Mesh(tm.glow, this.mats.glow)); this.sentryMesh.visible = false;
    this.kegMesh = new THREE.Group(); this.kegMesh.add(new THREE.Mesh(km.lit, this.mats.lit), new THREE.Mesh(km.glow, this.mats.glow)); this.kegMesh.visible = false;
    this.scene.add(this.sentryMesh, this.kegMesh);
    this.camera.rotation.order = "YXZ";
    this.plan = stagePlan(1);
    this.setHero(this.heroId);
    this.refill();
    this.ctx = {
      field: null as unknown as Field, fx: this.fx, plan: this.plan, attract: true, slow: 1, now: 0, hero: this.hero,
      hurtHero: (dmg, fx, fz, big) => this.hurtHero(dmg, fx, fz, big),
      objs: this.obj.objs, hurtObj: (i, dmg) => this.obj.hurtObj(i, dmg, this.octxO),
      survivorNear: (x, z, r) => this.obj.survivorNear(x, z, r), hurtSurvivor: (x, z, dmg) => this.obj.hurtSurvivor(x, z, dmg, this.octxO),
      decoy: null,
      enemyShot: (kind, x, y, z, tx, ty, tz, dmg) => this.enemyShot(kind, x, y, z, tx, ty, tz, dmg),
      killed: (m, how) => this.killed(m, how), boom: (x, z, r, dmg, dig) => this.boom(x, z, r, dmg, dig),
      bossDown: () => this.bossDowned(), bossMinion: (type, x, z) => { this.spawnOne(type, x, z, true); },
    };
    this.octxO = {
      field: null as unknown as Field, fx: this.fx, plan: this.plan, now: 0, accent: "#FFD23F", night: false,
      hero: this.hero, mobsNear: (x, z, r) => this.mobsNear(x, z, r),
      spawnAt: (x, z, rise) => { if (this.legion.alive < this.maxAlive()) this.spawnOne(this.pickType(), x, z, rise); },
      toast: (text, color) => this.onEvent({ k: "toast", text, color }),
      objLost: (what) => this.objLost(what),
      boom: (x, z, r, dmg, dig) => this.boom(x, z, r, dmg, dig),
      purifyWave: (x, z, r) => this.purifyWave(x, z, r),
    };
    (window as unknown as { __commando?: Game }).__commando = this;
  }

  private syncCtx() {
    const c = this.ctx, o = this.octxO;
    if (this.field) { c.field = this.field; o.field = this.field; o.accent = this.field.w.accent; }
    c.plan = this.plan; o.plan = this.plan; c.now = this.t; o.now = this.t; o.night = this.plan.time === "night";
    c.attract = this.mode === "attract" || (this.bot && this.mode !== "play");
    c.slow = this.warpT > 0 ? 0.35 : 1;
    c.decoy = this.keg.t > 0 ? this.keg : null;
  }

  // ---------------------------------------------------------------- setup
  setHero(id: HeroId) {
    this.heroId = id; this.stats = statsFor(id, this.levels);
    const hp = this.hero.hp / Math.max(1, this.hero.maxHp);
    this.hero.maxHp = this.stats.hp; this.hero.hp = Math.round(this.stats.hp * (this.mode === "play" ? hp : 1));
    this.heroBatch?.dispose();
    const look = heroOf(id).look;
    this.heroBatch = new RigBatch(heroParts(look), 1, this.mats.lit, this.shadows); this.heroBatch.addTo(this.scene);
    this.vmArmR.geometry.dispose(); this.vmArmL.geometry.dispose();
    this.vmArmR.geometry = fpArmGeo(look, 1); this.vmArmL.geometry = fpArmGeo(look, -1);
    this.abilityCd = Math.min(this.abilityCd, 4);
  }
  setLevels(l: Levels) { this.levels = l; this.stats = statsFor(this.heroId, l); this.hero.maxHp = this.stats.hp; this.hero.hp = Math.min(this.hero.hp, this.hero.maxHp); }
  setLoadout(l: [ArmoryId, ArmoryId]) { this.loadout = [...l]; if (this.slot < 2) this.slot = 0; this.refill(); }
  setNades(list: NadeId[], sel: NadeId) { this.nades = [...list]; this.nade = list.includes(sel) ? sel : list[0]; }
  setGems(n: number) { this.gems = n; }
  private refill() { this.ammo[0] = GUNS[this.loadout[0]].mag; this.ammo[1] = GUNS[this.loadout[1]].mag; this.reloadT = 0; }
  private gun(): Gun { return this.power && this.slot === 2 ? GUNS[this.power.id] : GUNS[this.loadout[Math.min(1, this.slot)]]; }
  private gunGeo(id: GunId) { let g = this.gunGeos.get(id); if (!g) { g = gunGeo(id, GUNS[id].color); this.gunGeos.set(id, g); } return g; }

  /** load a stage: "attract" for the menu backdrop, "intro" to play it (optionally resuming a phase and wave) */
  load(n: number, mode: "attract" | "intro", o: { phase?: number; wave?: number; done?: number; next?: boolean } = {}) {
    this.stage = n; this.plan = stagePlan(n);
    const plan = this.plan;
    this.obj.clear(); this.legion.reset(); this.fx.clear();
    this.field?.dispose();
    for (const p of this.projs) p.alive = false; for (const p of this.picks) p.alive = false; for (const p of this.pools) p.alive = false; for (const p of this.nums) p.alive = false; for (const p of this.pwaves) p.alive = false;
    this.field = new Field(this.scene, plan, this.q, this.shadows, this.phone, this.mats);
    this.syncCtx();
    this.amb.set(this.field.w.ambient);
    const L = this.field.look;
    this.vmHemi.color.set(L.light); this.vmHemi.intensity = L.hemiI * 1.05; this.vmSun.color.set(L.light); this.vmSun.intensity = L.lightI * 0.85;
    this.rng = makeRng(plan.seed ^ 0x1234567);
    Object.assign(this.hero, { x: 0, y: 0, z: 9, vy: 0, yaw: Math.PI, hp: this.stats.hp, maxHp: this.stats.hp, ground: true, inv: 0, down: false, recoil: 0, slamT: 0, dashT: 0 });
    this.yaw = Math.PI; this.pitch = -0.02; this.camSnap = true;
    this.power = null; this.slot = 0; this.x2 = 0; this.shield = 0; this.storm = 0; this.warpT = 0; this.beam.t = 0; this.sentry.t = 0; this.keg.t = 0; this.ringT = -1; this.abilityCd = 3;
    this.refill();
    this.phaseI = Math.min(o.phase ?? 0, plan.phases.length - 1); this.resumeWave = o.wave ?? 0; this.resumeDone = o.done ?? 0;
    this.stageKills = 0; this.stageGems = 0; this.rescued = 0; this.combo = 0; this.phase = null; this.wave = 0; this.purified = 0;
    this.mode = mode; this.modeT = 0; this.tScale = 1; this.slowT = 0;
    if (mode === "attract") { this.cine = null; this.bot = true; return; }
    this.bot = false;
    this.cine = { kind: "intro", t: 0, dur: this.cineOn ? 5.6 : 2.6, x: 0, y: 0, z: 0, a: 0 };
    sfx("stageStart", { delay: 0.3 });
    this.onEvent({ k: "intro", n, title: plan.title, target: plan.target, brief: plan.brief, world: this.field.w.name, concept: plan.concept, resume: this.phaseI > 0 || this.resumeWave > 0, next: !!o.next });
  }
  skipIntro() { if (this.cine?.kind === "intro") this.cine.t = this.cine.dur; }
  private go() {
    this.mode = "play"; this.modeT = 0; this.cine = null; this.camSnap = true;
    this.onEvent({ k: "go" }); sfx("go");
    this.startPhase(this.phaseI, this.resumeDone, this.resumeWave);
  }
  private startPhase(i: number, done: number, wave: number) {
    const ph = this.plan.phases[i]; this.phaseI = i; this.phase = ph;
    this.obj.setup(ph, this.plan, this.field!, done, this.field!.w.accent, this.plan.seed + i * 977, this.plan.time === "night");
    this.phaseKills = ph.kind === "smash" ? Math.min(done, ph.count - 1) : 0; this.champsDone = ph.kind === "champ" ? Math.min(done, ph.count - 1) : 0; this.champM = null; this.champT = 3;
    this.waves = ph.kind === "waves" || ph.kind === "village" ? ph.count : 0; this.wave = clamp(wave - 1, 0, Math.max(0, this.waves - 1));
    this.breakT = 3.5; this.toSpawn = 0; this.spawnT = 1; this.surgeT = 30; this.phaseGap = 0;
    this.onEvent({ k: "phase", i, of: this.plan.phases.length, name: ph.name, goal: ph.goal, kind: ph.kind });
    this.saveProgress();
    if (ph.kind === "boss") {
      const p = this.farPortal();
      const b = this.legion.spawnBoss(this.field!.w, this.plan, p.x + p.nx * 6, p.z + p.nz * 6);
      this.field!.setRift(1.8);
      this.cine = { kind: "boss", t: 0, dur: this.cineOn ? 3.8 : 1.2, x: b.x, y: 0, z: b.z, a: 0 };
      sfx("bossIntro"); sfxAt("bossRoar", b.x, 4, b.z, { gain: 1.2, far: 200 });
      this.onEvent({ k: "boss", name: b.name, title: this.field!.w.boss.title });
    } else {
      this.field!.setRift(1);
      if (this.cineOn && i > 0) {
        this.obj.targets(_targets);
        const tg = _targets[0];
        this.cine = { kind: "phase", t: 0, dur: 2, x: tg ? tg.x : this.hero.x, y: 0, z: tg ? tg.z : this.hero.z, a: this.yaw };
      }
    }
  }
  private farPortal() { const ps = this.field!.portals; let best = ps[0], bd = -1; for (const p of ps) { const d = Math.hypot(p.x - this.hero.x, p.z - this.hero.z); if (d > bd) { bd = d; best = p; } } return best; }
  private saveProgress() {
    if (this.mode !== "play" || !this.phase) return;
    const k = this.phase.kind;
    const done = k === "smash" ? this.phaseKills : k === "champ" ? this.champsDone : k === "waves" || k === "village" || k === "boss" ? 0 : this.obj.done;
    this.onEvent({ k: "progress", stage: this.stage, phase: this.phaseI, wave: this.wave, done });
  }

  // ---------------------------------------------------------------- input
  setMove(x: number, y: number) { this.move.x = clamp(x, -1, 1); this.move.y = clamp(y, -1, 1); }
  look(dx: number, dy: number) {
    if (this.cine && this.cine.kind !== "kill") return;
    const k = this.adsK > 0.5 ? 0.6 / Math.sqrt(this.gun().zoom) : 1;
    this.yaw -= dx * 0.0032 * this.sens * k; this.pitch = clamp(this.pitch - dy * 0.0027 * this.sens * k, -1.25, 1.3);
    this.lookDX += dx; this.lookDY += dy;
  }
  setFire(on: boolean) { this.fireHeld = on; if (on) this.sprint = false; }
  setAim(on: boolean) { this.aimHeld = on; }
  setSprint(on: boolean) { this.sprint = on; }
  jump() { this.jumpQ = true; }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setSens(v: number) { this.sens = v; }
  setCine(on: boolean) { this.cineOn = on; }
  selectSlot(i: number) { if (i === 2 && !this.power) return; if (i !== this.slot) { this.slot = i; sfx("swap"); this.shotT = Math.max(this.shotT, 0.32); this.swapT = 0.35; this.reloadT = 0; } }
  swap() { const n = this.power ? 3 : 2; this.selectSlot((this.slot + 1) % n); }
  nextNade() { if (this.nades.length < 2) return; this.nade = this.nades[(this.nades.indexOf(this.nade) + 1) % this.nades.length]; sfx("equip", { gain: 0.6 }); return this.nade; }
  reload() {
    if (this.mode !== "play" || this.hero.down || this.slot === 2 || this.reloadT > 0) return;
    const g = this.gun(); if (this.ammo[this.slot] >= g.mag) return;
    this.reloadDur = g.reload * this.stats.reload; this.reloadT = this.reloadDur;
    sfx("magOut"); sfx(g.kind === "shotgun" ? "pump" : "magIn", { delay: this.reloadDur * 0.62 });
    this.onEvent({ k: "reload" });
  }
  knife() {
    if (this.mode !== "play" || this.hero.down || this.knifeCd > 0 || this.cine?.kind === "intro") return;
    this.knifeT = 0.42; this.knifeCd = 0.55; sfx("knife", { rate: 0.95 + Math.random() * 0.1 });
    const H = this.hero, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), dmg = 160 * this.stats.dmg * (this.x2 > 0 ? 2 : 1);
    let hit = false;
    for (const m of this.legion.list) {
      if (!m.alive || m.under) continue;
      const dx = m.x - H.x, dz = m.z - H.z, d = Math.hypot(dx, dz);
      if (d > 2.6 + m.r || (dx * fx + dz * fz) / (d || 1) < 0.5) continue;
      this.damageMob(m, dmg, false, "melee", null, dx / (d || 1), dz / (d || 1)); m.vx += fx * 5; m.vz += fz * 5; hit = true;
    }
    const b = this.legion.boss; if (b && Math.hypot(b.x - H.x, b.z - H.z) < b.def.scale * 0.6 + 2.4) { this.legion.damageBoss(dmg, this.ctx); hit = true; }
    for (const n of this.obj.rifts) if (!n.dead && Math.hypot(n.x - H.x, n.z - H.z) < 3.4) { this.obj.hitRift(n, dmg, this.octxO); hit = true; }
    if (hit) { sfx("knifeHit"); this.shake = Math.max(this.shake, 0.12); }
  }

  // ---------------------------------------------------------------- loop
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
    this.camera.aspect = this.w / this.h; this.vmCam.aspect = this.camera.aspect; this.updateFov();
    const pr = Math.min(2, window.devicePixelRatio || 1);
    this.overlay.width = Math.round(this.w * pr); this.overlay.height = Math.round(this.h * pr);
    this.octx.setTransform(pr, 0, 0, pr, 0, 0);
  }
  private fps() { return this.mode === "play" && !this.cine && !this.hero.down && !this.photoCam && !this.thirdPerson; }
  private updateFov() {
    const a = this.camera.aspect, base = a < 0.8 ? 86 : a < 1.2 ? 80 : 72;
    const z = this.fps() ? 1 + (this.gun().zoom - 1) * this.adsK : 1;
    this.camera.fov = base / z + this.fovKick;
    this.camera.updateProjectionMatrix();
    this.vmCam.fov = a < 0.8 ? 70 : 58; this.vmCam.updateProjectionMatrix();
  }
  frame(dtReal: number) {
    if (this.slowT > 0) { this.slowT -= dtReal; this.tScale = damp(this.tScale, 0.25, 0.04, dtReal); } else this.tScale = damp(this.tScale, 1, 0.1, dtReal);
    const dt = dtReal * this.tScale;
    this.t += dt; this.modeT += dtReal;
    this.update(dt, dtReal);
    this.draw(dt, dtReal);
  }

  // ---------------------------------------------------------------- update
  private update(dt: number, dtReal: number) {
    const a = this.field; if (!a) return;
    this.syncCtx();
    a.update(dtReal, this.t, this.camera.position, this.mode === "play" && !this.cine ? this.plan.blightK : 0, this.wispCb);
    this.amb.update(dtReal);
    const playing = this.mode === "play" && !this.cine;
    if (this.cine) {
      this.cine.t += dtReal;
      if (this.cine.t >= this.cine.dur) {
        const k = this.cine.kind; this.cine = null; this.camSnap = true;
        if (k === "intro") this.go();
        else if (k === "clear") this.nextStage();
        else if (k === "down") this.respawn();
        else if (k === "boss") { if (this.legion.boss) { this.legion.boss.move = "walk"; this.legion.boss.t = 0; } }
      }
    }
    if (this.mode === "attract" || this.bot) this.botThink(dt);
    this.updateHero(dt, playing || this.mode === "attract" || (this.bot && this.mode === "play"));
    this.updateWeapons(dt, playing || this.mode === "attract");
    this.updateAbility(dt);
    if (this.mode === "play" && !this.hero.down && (!this.cine || this.cine.kind === "kill" || this.cine.kind === "phase")) this.spawner(dt);
    if (this.mode === "attract") this.attractSpawner(dt);
    this.legion.update(dt, this.ctx);
    if (!this.hero.down) { this.keepApart(this.hero); this.field!.collide(this.hero, 0.42, true, this.hero.y); }
    this.obj.update(dt, this.octxO);
    this.updateProjs(dt); this.updatePicks(dt); this.updatePools(dt); this.updateWaves(dt);
    if (this.mode === "play" && this.phase && !this.hero.down) this.checkPhase(dt);
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    this.x2 = Math.max(0, this.x2 - dt); this.shield = Math.max(0, this.shield - dt); this.hitMark = Math.max(0, this.hitMark - dtReal * 4); this.hurtT = Math.max(0, this.hurtT - dtReal);
    if (this.power) { this.power.t -= dt; if (this.power.t <= 0) { this.power = null; if (this.slot === 2) { this.slot = 0; this.swapT = 0.35; } this.onEvent({ k: "toast", text: "Power weapon used up", color: "#B98AFF" }); } }
    for (const n of this.nades) this.nadeCd[n] = Math.max(0, this.nadeCd[n] - dt);
    if (this.abilityCd > 0) { this.abilityCd -= dt; if (this.abilityCd <= 0 && this.mode === "play") { sfx("ready"); this.onEvent({ k: "ready" }); } }
    if (this.stats.regen && this.mode === "play" && !this.hero.down) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.maxHp * this.stats.regen * dt);
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    this.progT -= dtReal; if (this.progT <= 0) { this.progT = 6; this.saveProgress(); }
  }

  // ---------------------------------------------------------------- the commando
  /** Bodies don't pass through each other: a mob that overlaps you is shoved out (and you a little the other way), and
   *  the boss is a wall you walk around, so the camera never ends up inside a body. */
  private keepApart(H: { x: number; y: number; z: number }) {
    const a = this.field!, list = this.legion.list;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m.alive || m.dead || m.under || m.def.fly || H.y > m.y + 1.5 * m.s) continue;
      const dx = m.x - H.x, dz = m.z - H.z, rr = m.r + 0.5, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), nx = d > 1e-4 ? dx / d : Math.sin(this.yaw), nz = d > 1e-4 ? dz / d : Math.cos(this.yaw), over = rr - d;
      m.x += nx * over * 0.75; m.z += nz * over * 0.75; a.collide(m, m.r, false);
      H.x -= nx * over * 0.25; H.z -= nz * over * 0.25;
    }
    const b = this.legion.boss;
    if (b && b.on && !b.dead) {
      const dx = H.x - b.x, dz = H.z - b.z, rr = b.def.scale * 0.42 + 0.5, d = Math.hypot(dx, dz);
      if (d < rr && d > 1e-4) { H.x = b.x + dx / d * rr; H.z = b.z + dz / d * rr; }
    }
  }

  private updateHero(dt: number, canAct: boolean) {
    const H = this.hero, a = this.field!;
    H.inv = Math.max(0, H.inv - dt); H.recoil = damp(H.recoil, 0, 0.06, dt); H.land = Math.max(0, H.land - dt * 3);
    if (H.down) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    let mx = this.move.x, my = this.move.y;
    if (!canAct) { mx = 0; my = 0; }
    const L = Math.hypot(mx, my); if (L > 1) { mx /= L; my /= L; }
    const sprinting = this.sprint && !this.firing && my > 0.3 && this.adsK < 0.3 && this.reloadT <= 0;
    this.sprintK = damp(this.sprintK, sprinting ? 1 : 0, 0.08, dt);
    const sp = this.stats.speed * (sprinting ? 1.42 : 1) * (this.aimHeld ? 0.6 : 1) * (this.firing ? 0.88 : 1);
    let vx = (fx * my + rx * mx) * sp, vz = (fz * my + rz * mx) * sp;
    if (H.dashT > 0) { H.dashT -= dt; vx = H.dashX * 46; vz = H.dashZ * 46; H.inv = 0.15; }
    // webs slow you
    for (const p of this.pools) if (p.alive && p.web && Math.hypot(H.x - p.x, H.z - p.z) < p.r) { vx *= 0.45; vz *= 0.45; break; }
    H.x += vx * dt; H.z += vz * dt;
    this.keepApart(H);
    a.collide(H, 0.42, true, H.y);
    const grav = 24 * a.gravity, gy = a.groundAt(H.x, H.z);
    if (this.jumpQ && H.ground && canAct) { H.vy = this.stats.jump; H.ground = false; sfx("jump"); }
    this.jumpQ = false;
    if (H.ground && H.y > gy + 0.05) H.ground = false;
    if (!H.ground) { H.vy -= grav * dt; H.y += H.vy * dt; if (H.y <= gy) { H.y = gy; H.ground = true; if (H.vy < -6) { sfx("land"); H.land = 1; } H.vy = 0; if (H.slamT > 0) this.slamDown(); } }
    else H.y = gy > H.y ? damp(H.y, gy, 0.05, dt) : gy;
    H.yaw += angleTo(H.yaw, this.yaw) * Math.min(1, dt * 14);
    const spd = Math.hypot(vx, vz);
    H.run = damp(H.run, Math.min(1, spd / 6), 0.08, dt);
    const prev = H.ph; H.ph += dt * (4 + spd * 1.1);
    if (H.ground && spd > 1 && Math.floor(prev / Math.PI) !== Math.floor(H.ph / Math.PI)) sfx("step", { rate: 0.9 + Math.random() * 0.2, gain: sprinting ? 1 : 0.75 });
    // the Blight burns
    if (this.mode === "play" && a.blightAt(H.x, H.z) > 0.6 && H.y < 0.5) {
      this.burnT -= dt;
      if (!this.bot && this.shield <= 0) H.hp -= (3 + this.plan.d * 7) * dt;
      if (this.burnT <= 0) { this.burnT = 1.1; sfx("blightBurn", { rate: 0.9 + Math.random() * 0.2 }); }
      if (H.hp <= 0 && !H.down) { H.hp = 0; this.heroDown("The Blight swallowed you."); }
    }
    // aim assist on touch / auto-fire: ease the view onto the mob in the sights
    if (canAct && this.aimM && (this.touch || this.bot) && (this.fireHeld || this.autoFire)) {
      const m = this.aimM, Hh = hitOf(m.def.body), ty = m.y + Hh.by * m.s;
      const ex = H.x, ey = H.y + EYE * HERO_S, ez = H.z;
      const want = Math.atan2(m.x - ex, m.z - ez), wantP = Math.atan2(ty - ey, Math.hypot(m.x - ex, m.z - ez));
      const k = Math.min(1, dt * (this.bot ? 7 : 1.8));
      this.yaw += angleTo(this.yaw, want) * k; this.pitch += (wantP - this.pitch) * k * 0.8;
    }
  }
  private hurtHero(dmg: number, fx: number, fz: number, big: boolean) {
    const H = this.hero;
    if (H.down || this.mode !== "play" || (this.bot && !this.botMortal) || H.inv > 0 || this.cine?.kind === "intro") return;
    if (this.shield > 0) { this.fx.spark(H.x, 1.4, H.z, 6, "#3AF0FF", 4); return; }
    H.hp -= dmg; H.inv = big ? 0.45 : 0.2;
    this.shake = Math.max(this.shake, big ? 0.5 : 0.22); this.punch += big ? 0.08 : 0.03;
    this.hurtDir = Math.atan2(fx - H.x, fz - H.z) - this.yaw; this.hurtT = 1;
    sfx(big ? "hurtBig" : "hurt", { gain: big ? 1 : 0.7, rate: 0.95 + Math.random() * 0.1 });
    if (H.hp <= 0) { H.hp = 0; this.heroDown("The Legion got you."); }
  }
  private heroDown(reason: string) {
    const H = this.hero; if (H.down) return;
    H.down = true; this.fireHeld = false;
    sfx("down"); this.slowT = 0.8;
    this.cine = { kind: "down", t: 0, dur: 2.8, x: H.x, y: 0, z: H.z, a: this.yaw };
    this.onEvent({ k: "down", reason });
  }
  private respawn() {
    const H = this.hero;
    Object.assign(H, { x: 0, y: 0, z: 9, vy: 0, hp: H.maxHp, down: false, inv: 2.5, ground: true });
    this.yaw = Math.PI; this.pitch = 0; this.camSnap = true;
    for (const m of this.legion.list) if (m.alive) { m.alive = false; m.dead = true; m.t = 3; }
    this.legion.alive = 0;
    if (this.champM) { this.champM = null; this.champT = 4; }
    for (const p of this.projs) if (!p.player) p.alive = false;
    const ph = this.phase;
    if (ph && (ph.kind === "waves" || ph.kind === "village")) { this.toSpawn = 0; this.breakT = 3; }
    for (const s of this.obj.cages) if (s.state === "follow") { s.state = "locked"; s.open = 0; s.sx = s.x; s.sz = s.z; }
    const b = this.legion.boss; if (b && b.dead <= 0) b.hp = Math.min(b.maxHp, b.hp + (b.maxHp - b.hp) * 0.5);
    this.field!.purify(H.x, H.z, 8, 1);
    this.shield = 3; this.refill();
    sfx("respawn"); this.onEvent({ k: "respawn" });
  }
  private objLost(what: string) {
    this.onEvent({ k: "objLost", name: what });
    for (const m of this.legion.list) if (m.alive) { m.alive = false; m.dead = true; m.t = 3; }
    this.legion.alive = 0;
    this.startPhase(this.phaseI, 0, 0);
  }

  // ---------------------------------------------------------------- aiming and shooting
  private eye(out: THREE.Vector3) { return out.set(this.hero.x, this.hero.y + EYE * HERO_S + (this.hero.down ? -1 : 0), this.hero.z); }
  private camRay(out: THREE.Vector3) { return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  /** what's in the sights (with aim assist) — sets aimM and aimPt */
  private findAim() {
    const o = this.eye(_v2), F = this.camRay(_v1), H = this.hero;
    const range = this.gun().range;
    const block = this.field!.rayBlock(o.x, o.y, o.z, F.x, F.y, F.z, range);
    let m = this.legion.raycast(o.x, o.y, o.z, F.x, F.y, F.z, block, null, _hit);
    let t = m ? _hit.t : block;
    this.aimPt.copy(o).addScaledVector(F, t);
    if (!m) {
      const cone = this.touch || this.bot ? 0.14 : this.autoFire ? 0.06 : 0.03;
      let best: Mob | null = null, bestA = cone;
      for (const q of this.legion.list) {
        if (!q.alive || q.under) continue;
        const dx = q.x - H.x, dz = q.z - H.z, d = Math.hypot(dx, dz); if (d > range || d < 0.5) continue;
        const ty = q.y + hitOf(q.def.body).by * q.s;
        _v3.set(q.x - o.x, ty - o.y, q.z - o.z); const L = _v3.length();
        const ang = Math.acos(clamp(_v3.dot(F) / L, -1, 1)) * (0.7 + 0.3 * Math.min(1, d / 18));
        if (ang < bestA && this.field!.rayBlock(o.x, o.y, o.z, _v3.x / L, _v3.y / L, _v3.z / L, L) >= L - 0.5) { bestA = ang; best = q; }
      }
      if (best) { m = best; this.aimPt.set(best.x, best.y + hitOf(best.def.body).by * best.s, best.z); t = this.aimPt.distanceTo(o); }
    }
    this.aimM = m;
    this.aimOn = !!m || (this.legion.boss !== null && this.legion.rayBoss(o.x, o.y, o.z, F.x, F.y, F.z, range) > 0) || !!this.obj.rayRift(o.x, o.y, o.z, F.x, F.y, F.z, range);
    void t;
  }
  private updateWeapons(dt: number, canAct: boolean) {
    const H = this.hero;
    this.shotT -= dt; this.knifeT = Math.max(0, this.knifeT - dt); this.knifeCd = Math.max(0, this.knifeCd - dt); this.throwT = Math.max(0, this.throwT - dt); this.swapT = Math.max(0, this.swapT - dt);
    const g = this.gun();
    this.adsK = damp(this.adsK, this.aimHeld && canAct && this.reloadT <= 0 && this.swapT <= 0 && !H.down ? 1 : 0, 0.05, dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.reloadT = 0; this.ammo[this.slot] = g.mag; } }
    if (H.down || !canAct) { this.firing = false; this.spin = Math.max(0, this.spin - dt * 2); return; }
    this.findAim();
    const want = (this.fireHeld || ((this.autoFire || this.bot) && this.aimOn)) && this.knifeT <= 0 && this.swapT <= 0;
    this.firing = want && this.reloadT <= 0;
    if (g.id === "minigun") { this.spin = clamp(this.spin + (want ? dt * 2.5 : -dt * 1.5), 0, 1); if (this.spin < 0.5) return; }
    if (!want || this.reloadT > 0) return;
    // out of rounds: reload (by itself)
    if (this.slot < 2 && this.ammo[this.slot] <= 0) { if (this.shotT <= 0) { sfx("dry"); this.shotT = 0.25; } this.reload(); return; }
    const rate = g.rate * this.stats.rate * (this.warpT > 0 ? 1.3 : 1);
    let n = 0;
    while (this.shotT <= 0 && n < 4) {
      if (this.slot < 2) { if (this.ammo[this.slot] <= 0) break; this.ammo[this.slot]--; }
      this.shoot(g); this.shotT += 1 / rate; n++;
    }
    if (this.shotT < -0.1) this.shotT = 0;
    if (this.slot < 2 && this.ammo[this.slot] <= 0) this.reload();
  }
  private shoot(g: Gun) {
    const H = this.hero, m = this.muzzle;
    H.recoil = Math.min(1, H.recoil + g.kick * 0.35);
    this.kickZ = Math.min(0.2, this.kickZ + g.kick * 0.045); this.kickR = Math.min(0.5, this.kickR + g.kick * 0.06);
    this.punch += g.kick * (this.adsK > 0.5 ? 0.006 : 0.01);
    this.shake = Math.max(this.shake, g.kick * 0.035); this.fovKick = Math.min(4, this.fovKick + g.kick * 0.4);
    this.flashT = 0.05;
    const beam = g.kind === "beam" || g.kind === "flame";
    const snd: CommandoSfx = g.kind === "pistol" ? "pistol" : g.id === "buzz" ? "smg" : g.kind === "shotgun" ? "shotgun" : g.kind === "rifle" ? "rifle" : g.id === "twins" ? "twins" : g.kind === "sniper" ? "sniper" : g.kind === "lmg" ? "lmg" : g.id === "pumpkin" ? "launcher" : g.kind === "arc" ? "crystal" : g.id === "frost" ? "frost" : g.kind === "flame" ? "flame" : g.kind === "rail" ? "rail" : g.id === "minigun" ? "minigun" : g.id === "bazooka" ? "bazooka" : g.id === "star" ? "laser" : "tntcannon";
    if (!beam || Math.random() < 0.25) sfx(snd, { rate: 0.94 + Math.random() * 0.12, gain: beam ? 0.7 : 1 });
    // brass flying out of the side
    if (g.kind !== "beam" && g.kind !== "flame" && g.kind !== "arc" && g.kind !== "launcher" && Math.random() < 0.7) {
      const e = this.eye(_v3);
      this.fx.debris.spawn(e.x + _right.x * 0.28 + _fwd.x * 0.5, e.y - 0.18, e.z + _right.z * 0.28 + _fwd.z * 0.5, _right.x * 3 + (Math.random() - 0.5), 2.5 + Math.random() * 1.5, _right.z * 3 + (Math.random() - 0.5), 0.035, 0.8, 1, 0.78, 0.3, 0, 0.6);
    }
    const dmgK = this.stats.dmg * (this.x2 > 0 ? 2 : 1);
    const F = _v1.copy(this.aimPt).sub(this.eye(_v2)).normalize();
    const o = _v2;
    if (g.proj > 0) {
      const kind: ProjKind = g.id === "pumpkin" ? "pumpkin" : g.id === "tnt" ? "tnt" : "rocket";
      const arc = kind === "pumpkin" ? 0.1 : 0;
      this.addProj(kind, m.x, m.y, m.z, F.x * g.proj, F.y * g.proj + arc * g.proj, F.z * g.proj, g.dmg * dmgK, g.splash, true, "dynamite", g.color);
      return;
    }
    if (g.kind === "flame") {
      for (let i = 0; i < 2; i++) this.fx.flame(m.x + F.x * (1 + Math.random() * 3), m.y + F.y * 2, m.z + F.z * (1 + Math.random() * 3), 0.6, F.x * 9 + (Math.random() - 0.5) * 3, F.z * 9 + (Math.random() - 0.5) * 3);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      for (const q of this.legion.list) {
        if (!q.alive) continue;
        const dx = q.x - H.x, dz = q.z - H.z, d = Math.hypot(dx, dz);
        if (d > g.range || (dx * fx + dz * fz) / (d || 1) < 0.86) continue;
        this.damageMob(q, g.dmg * dmgK, false, "burn", g, dx / (d || 1), dz / (d || 1));
      }
      const b = this.legion.boss; if (b && Math.hypot(b.x - H.x, b.z - H.z) < g.range + 2) this.legion.damageBoss(g.dmg * dmgK * 0.6, this.ctx);
      this.obj.blastRifts(H.x + fx * 6, H.z + fz * 6, 4, g.dmg * dmgK * 0.5, this.octxO);
      return;
    }
    const spreadK = this.adsK > 0.5 ? 0.35 : this.sprintK > 0.5 ? 1.6 : 1;
    for (let p = 0; p < g.pellets; p++) {
      const s = g.spread * spreadK;
      _v3.set(F.x + (Math.random() - 0.5) * s * 2, F.y + (Math.random() - 0.5) * s * 2, F.z + (Math.random() - 0.5) * s * 2).normalize();
      this.trace(o, _v3, g, dmgK, g.pierce);
    }
  }
  private trace(from: THREE.Vector3, dir: THREE.Vector3, g: Gun, dmgK: number, pierce: number) {
    const block = this.field!.rayBlock(from.x, from.y, from.z, dir.x, dir.y, dir.z, g.range);
    let end = block, skip: Mob | null = null, left = pierce + 1, ox = from.x, oy = from.y, oz = from.z, used = 0;
    const bt = this.legion.rayBoss(from.x, from.y, from.z, dir.x, dir.y, dir.z, block);
    const rift = this.obj.rayRift(from.x, from.y, from.z, dir.x, dir.y, dir.z, block);
    while (left > 0) {
      const m = this.legion.raycast(ox, oy, oz, dir.x, dir.y, dir.z, end - used, skip, _hit);
      const tm = m ? used + _hit.t : Infinity;
      if (bt > 0 && bt < tm && bt <= end) { this.legion.damageBoss(g.dmg * dmgK * (Math.random() < this.stats.crit ? 2 : 1), this.ctx); this.hitMark = 1; this.hitHead = false; end = bt; this.fx.burst(from.x + dir.x * bt, from.y + dir.y * bt, from.z + dir.z * bt, 3, this.legion.boss?.color ?? "#8A3A6A", "#FFFFFF", 2.5, 0, 0, false); if (Math.random() < 0.12) this.num(from.x + dir.x * bt, from.y + dir.y * bt + 0.5, from.z + dir.z * bt, Math.round(g.dmg * dmgK), "#FFD23F", false); if (Math.random() < 0.3) sfx("hit", { gain: 0.5 }); break; }
      if (rift && !m) { const nt = rayS(from.x, from.y, from.z, dir.x, dir.y, dir.z, rift.x, 2.2, rift.z, 1.6); if (nt > 0 && nt < end) { this.obj.hitRift(rift, g.dmg * dmgK, this.octxO); this.hitMark = 1; end = nt; this.fx.spark(from.x + dir.x * nt, from.y + dir.y * nt, from.z + dir.z * nt, 4, this.field!.w.rift, 3); break; } }
      if (!m) break;
      const px = ox + dir.x * _hit.t, py = oy + dir.y * _hit.t, pz = oz + dir.z * _hit.t;
      this.damageMob(m, g.dmg * dmgK, _hit.head, g.effect === "burn" ? "burn" : "shot", g, dir.x, dir.z);
      this.fx.burst(px, py, pz, 3, m.colA, m.colB, 2.2, dir.x, dir.z, false);
      if (g.kind === "arc" && g.chain) this.chain(m, g, dmgK, g.chain);
      used += _hit.t; ox = px; oy = py; oz = pz; skip = m; left--;
      if (left <= 0) { end = used; break; }
    }
    const ex = from.x + dir.x * end, ey = from.y + dir.y * end, ez = from.z + dir.z * end;
    if (end >= block - 0.01 && block < g.range) { this.fx.spark(ex, ey, ez, 4, "#FFD27A", 4); if (ey < 0.2) this.fx.chunks(ex, 0.05, ez, 2, this.field!.w.ground[0], 2, 0.07); if (Math.random() < 0.3) sfxAt("cover", ex, ey, ez, { gain: 0.6 }); }
    const m = this.muzzle;
    if (g.kind === "arc") this.fx.arc(m.x, m.y, m.z, ex, ey, ez, g.color, 0.05);
    else if (g.kind === "beam") this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, g.color, g.id === "star" ? 0.12 : 0.07, 0.06);
    else if (g.kind === "rail" || g.kind === "sniper") { this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, g.color, 0.12, 0.35); this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, "#FFFFFF", 0.04, 0.25); }
    else if (Math.random() < 0.6) this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, g.color, g.kind === "lmg" || g.kind === "heavy" ? 0.04 : 0.03, 0.05);
  }
  private chain(from: Mob, g: Gun, dmgK: number, n: number) {
    let cur = from;
    const ids: number[] = [from.id];
    for (let i = 0; i < n; i++) {
      let best: Mob | null = null, bd = 6.5;
      for (const m of this.legion.list) { if (!m.alive || ids.includes(m.id)) continue; const d = Math.hypot(m.x - cur.x, m.z - cur.z); if (d < bd) { bd = d; best = m; } }
      if (!best) break;
      this.fx.arc(cur.x, cur.y + 1.3 * cur.s, cur.z, best.x, best.y + 1.3 * best.s, best.z, g.color, 0.07);
      ids.push(best.id);
      this.damageMob(best, g.dmg * dmgK * 0.75, false, "shot", g, best.x - cur.x, best.z - cur.z);
      best.stun = Math.max(best.stun, 0.4);
      cur = best;
    }
  }
  /** returns true on a kill */
  private damageMob(m: Mob, dmg: number, head: boolean, how: "shot" | "burn" | "blast" | "melee", g: Gun | null, dx: number, dz: number) {
    const crit = Math.random() < this.stats.crit || this.warpT > 0;
    let d = dmg * (crit ? 2 : 1) * (head ? (g?.kind === "sniper" ? 3.2 : 2.2) : 1);
    if (m.def.armor && !head && how !== "blast" && how !== "melee") d *= m.def.armor;
    if (g?.effect === "burn" || this.stats.burn) { m.burn = 3; m.burnDps = Math.max(m.burnDps, (g?.dmg ?? 20) * 0.5 * this.stats.dmg); }
    if (g?.effect === "freeze") { m.chill = Math.max(m.chill, 1.2) + 0.25; if (m.chill > 3.5) { m.frozen = 1.6; m.chill = 0; this.fx.chunks(m.x, 1.2, m.z, 6, "#BFF4FF", 3, 0.12); sfxAt("freeze", m.x, 1, m.z, { gain: 0.5 }); } }
    if (g?.effect === "shock") m.stun = Math.max(m.stun, 0.5);
    this.hitMark = 1; this.hitHead = head;
    if (head && Math.random() < 0.5) sfx("head", { gain: 0.6, rate: 0.95 + Math.random() * 0.1 }); else if (Math.random() < 0.4) sfx(m.def.armor && !head ? "armor" : "hit", { gain: 0.45, rate: 0.9 + Math.random() * 0.2 });
    if (d >= 60 || crit || head) this.num(m.x, m.y + 2.2 * m.s, m.z, Math.round(d), head ? "#FF5A5A" : crit ? "#FFD23F" : "#FFFFFF", crit || head);
    return this.legion.damage(m, d, this.ctx, head && how === "shot" ? "head" : how, dx, dz);
  }
  private num(x: number, y: number, z: number, v: number | string, color: string, big: boolean) {
    for (const n of this.nums) if (!n.alive) { n.alive = true; n.x = x + (Math.random() - 0.5) * 0.4; n.y = y; n.z = z; n.text = String(v); n.color = color; n.t = 0; n.big = big; return; }
  }

  // ---------------------------------------------------------------- explosions, grenades, projectiles
  /** a blast from the Legion's side (Boomcaps, TNT, the boss): hurts you, digs a crater */
  private boom(x: number, z: number, r: number, dmg: number, dig: boolean) {
    this.fx.blast(x, 0.8, z, r / 4, "#FFB060");
    sfxAt(r > 6 ? "boomHuge" : r > 4 ? "boomBig" : "boom", x, 1, z, { gain: 1.1, far: 60 });
    const dh = Math.hypot(this.hero.x - x, this.hero.z - z);
    this.shake = Math.max(this.shake, clamp(1.2 - dh / 30, 0, 1) * 0.5);
    if (dmg > 0 && dh < r) this.hurtHero(dmg * (1 - dh / r * 0.5), x, z, true);
    if (dig && this.field!.dig(x, z, Math.max(1.4, r * 0.38))) this.fx.chunks(x, 0.4, z, 18, this.field!.w.dirt, 7, 0.22);
    this.field!.addBlight(x, z, r * 0.9, 0.5);
  }
  private explode(x: number, y: number, z: number, r: number, dmg: number, kind: NadeId | "rocket" | "plasma" | "tnt", color = "#FFB060") {
    const big = r / 4;
    if (kind !== "snowball" && kind !== "spark" && kind !== "riftorb") this.fx.blast(x, y, z, big, color);
    sfxAt(r > 8 ? "boomHuge" : r > 5 ? "boomBig" : "boom", x, y, z, { gain: 1.1, far: 60 });
    const dh = Math.hypot(this.hero.x - x, this.hero.z - z);
    this.shake = Math.max(this.shake, clamp(1.2 - dh / 30, 0, 1) * big * 0.6);
    if (kind === "dynamite" || kind === "rocket" || kind === "tnt") { if (y < 1.5 && this.field!.dig(x, z, Math.min(3, r * 0.3))) this.fx.chunks(x, 0.4, z, 10, this.field!.w.dirt, 6, 0.2); }
    for (const q of this.legion.list) {
      if (!q.alive) continue;
      const d = Math.hypot(q.x - x, q.z - z); if (d > r) continue;
      const k = 1 - d / r * 0.55;
      if (kind === "snowball") { q.frozen = 3.5; this.fx.chunks(q.x, 1.2, q.z, 5, "#BFF4FF", 3, 0.12); this.damageMob(q, dmg * 0.4 * k, false, "blast", null, q.x - x, q.z - z); continue; }
      if (kind === "spark") { q.stun = 2.5; this.fx.arc(x, 1, z, q.x, 1.3, q.z, "#9AE8FF"); this.damageMob(q, dmg * 0.7 * k, false, "blast", null, q.x - x, q.z - z); continue; }
      if (kind === "firecharge") { q.burn = 4; q.burnDps = Math.max(q.burnDps, 60 * this.stats.dmg); }
      if (q.def.scale < 1.4 && !q.def.fly) { q.vx += (q.x - x) / (d || 1) * 6 * k; q.vz += (q.z - z) / (d || 1) * 6 * k; }
      this.damageMob(q, dmg * k, false, "blast", null, q.x - x, q.z - z);
    }
    const b = this.legion.boss; if (b && Math.hypot(b.x - x, b.z - z) < r + b.def.scale * 0.5) this.legion.damageBoss(dmg * 0.8, this.ctx);
    this.obj.blastRifts(x, z, r, dmg, this.octxO);
    if (kind === "snowball") { this.fx.ring(x, z, r, "#BFF4FF", 0.6); this.fx.chunks(x, 0.5, z, 20, "#DFFAFF", 6, 0.15); sfxAt("freeze", x, 1, z); }
    if (kind === "spark") { this.fx.ring(x, z, r, "#9AE8FF", 0.5); sfxAt("shock", x, 1, z); }
    if (kind === "firecharge") this.addPool(x, z, 3.6, 6, 70 * this.stats.dmg, false);
  }
  private addProj(kind: ProjKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, dmg: number, splash: number, player: boolean, nade: NadeId, color: string) {
    for (const p of this.projs) if (!p.alive) { Object.assign(p, { alive: true, kind, x, y, z, vx, vy, vz, t: 0, life: kind === "nade" || kind === "bomblet" ? 1.6 : 4, dmg, splash, player, nade, bounced: 0, color }); return p; }
    return null;
  }
  throwNade() {
    if (this.mode !== "play" || this.hero.down || this.cine?.kind === "intro") return false;
    const id = this.nade; if (this.nadeCd[id] > 0) return false;
    this.nadeCd[id] = NADES[id].cd * this.stats.nadeCd;
    this.lob("nade", id, this.aimPt.x, this.aimPt.z);
    this.throwT = 0.45; sfx("throw");
    return true;
  }
  private lob(kind: ProjKind, id: NadeId, tx: number, tz: number, spread = 0) {
    const H = this.hero, sx = H.x + Math.sin(this.yaw) * 0.6, sz = H.z + Math.cos(this.yaw) * 0.6, sy = H.y + 1.7;
    let dx = tx - sx, dz = tz - sz; const d = clamp(Math.hypot(dx, dz), 4, 26); const ang = Math.atan2(dx, dz) + spread; dx = Math.sin(ang) * d; dz = Math.cos(ang) * d;
    const T = 0.6 + d * 0.035, g = 24;
    this.addProj(kind, sx, sy, sz, dx / T, (g * T) / 2 - sy / T, dz / T, 240 * this.stats.nadeK * this.stats.dmg, 4.6 * Math.sqrt(this.stats.nadeK), true, id, NADES[id].color);
  }
  private enemyShot(kind: "arrow" | "fireball" | "boulder" | "web", x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number) {
    if (kind === "arrow" || kind === "fireball") {
      // straight-ish shots with a little lead and a little miss
      const sp = kind === "arrow" ? 30 : 18, dx = tx - x + (Math.random() - 0.5) * 1.2, dy = ty - y, dz = tz - z + (Math.random() - 0.5) * 1.2, L = Math.hypot(dx, dy, dz) || 1;
      const arc = kind === "arrow" ? 0.06 * L : 0;
      this.addProj(kind, x, y, z, dx / L * sp, dy / L * sp + arc, dz / L * sp, dmg, kind === "fireball" ? 1.6 : 0, false, "dynamite", kind === "arrow" ? "#E8E2D0" : "#FF8A2A");
      return;
    }
    const dx = tx - x, dz = tz - z, d = Math.max(2, Math.hypot(dx, dz)), T = kind === "boulder" ? 1.1 + d * 0.02 : 0.8 + d * 0.03, g = 24;
    this.addProj(kind, x, y, z, dx / T, (g * T) / 2 - y / T, dz / T, dmg, kind === "boulder" ? 3.4 : 2.2, false, "dynamite", kind === "web" ? "#F4F4F4" : "#8A7A6A");
  }
  private updateProjs(dt: number) {
    const a = this.field!;
    for (const p of this.projs) {
      if (!p.alive) continue;
      p.t += dt;
      const grav = p.kind === "rocket" || p.kind === "plasma" || p.kind === "tnt" || p.kind === "fireball" ? 0 : p.kind === "arrow" ? 6 : 24 * a.gravity;
      p.vy -= grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === "rocket" || p.kind === "tnt") { if (Math.random() < dt * 30) this.fx.puff(p.x, p.y, p.z, 0.25, 0.5); this.fx.flame(p.x, p.y, p.z, 0.2); }
      if (p.kind === "fireball" && Math.random() < dt * 30) this.fx.flame(p.x, p.y, p.z, 0.3);
      if (p.kind === "nade" && Math.random() < dt * 20) this.fx.spark(p.x, p.y + 0.2, p.z, 1, "#FFD23F", 1);
      let boom = p.t > p.life;
      const gy = a.groundAt(p.x, p.z) + 0.15;
      if (p.y <= gy) {
        if (p.kind === "nade" && p.bounced < 1) { p.y = gy; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.55; p.vz *= 0.55; p.bounced++; sfxAt("bounce", p.x, 0, p.z, { gain: 0.6 }); }
        else boom = true;
      }
      if (!boom && a.hitsBox(p.x, p.z, 0.15)) { for (const b of a.boxes) if (!b.soft && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y < b.h) { boom = true; break; } }
      if (!boom && p.player && p.kind !== "nade" && p.kind !== "bomblet") {
        for (const m of this.legion.list) if (m.alive && !m.under && Math.abs(m.x - p.x) < m.r + 0.4 && Math.abs(m.z - p.z) < m.r + 0.4 && p.y > m.y - 0.3 && p.y < m.y + 2.2 * m.s) { boom = true; break; }
        const b = this.legion.boss; if (b && Math.hypot(b.x - p.x, b.z - p.z) < b.def.scale * 0.6 && p.y < b.def.scale * 2 + b.y) boom = true;
        for (const n of this.obj.rifts) if (!n.dead && Math.hypot(n.x - p.x, n.z - p.z) < 2 && p.y < 4.5) boom = true;
      }
      if (!boom && !p.player && Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < 0.7 && Math.abs(this.hero.y + 1 - p.y) < 1.2) boom = true;
      if (Math.abs(p.x) > 70 || Math.abs(p.z) > 70) { p.alive = false; continue; }
      if (!boom) continue;
      p.alive = false;
      if (!p.player) {
        if (p.kind === "arrow") { if (Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < 1 && Math.abs(this.hero.y + 1 - p.y) < 1.3) this.hurtHero(p.dmg, p.x - p.vx * 0.1, p.z - p.vz * 0.1, false); else this.fx.spark(p.x, p.y, p.z, 3, "#E8E2D0", 2); }
        else if (p.kind === "fireball") { this.fx.blast(p.x, Math.max(0.4, p.y), p.z, 0.4, "#FF8A2A"); sfxAt("fire", p.x, 0.5, p.z, { gain: 0.7 }); if (Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < 1.8) this.hurtHero(p.dmg, p.x, p.z, false); }
        else if (p.kind === "web") { this.addPool(p.x, p.z, 2.2, 5, 0, true); if (Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < 1.8) this.hurtHero(p.dmg, p.x, p.z, false); }
        else this.boom(p.x, p.z, p.splash, p.dmg, true);
        continue;
      }
      if (p.kind === "nade") {
        if (p.nade === "firework") { for (let k = 0; k < 6; k++) { const an = (k / 6) * Math.PI * 2; this.addProj("bomblet", p.x, 0.8, p.z, Math.cos(an) * 5, 6, Math.sin(an) * 5, p.dmg * 0.55, 3, true, "dynamite", "#FFD23F"); } this.explode(p.x, 0.6, p.z, 2.5, p.dmg * 0.4, "dynamite", "#FFD23F"); }
        else if (p.nade === "riftorb") { this.addPool(p.x, p.z, 9, 2.2, -1, false); }
        else this.explode(p.x, Math.max(0.6, p.y), p.z, p.splash * (p.nade === "dynamite" ? 1 : 1.1), p.dmg, p.nade, NADES[p.nade].color);
      } else if (p.kind === "bomblet") this.explode(p.x, 0.6, p.z, p.splash, p.dmg, "dynamite", "#FFD23F");
      else if (p.kind === "pumpkin") { this.explode(p.x, Math.max(0.6, p.y), p.z, p.splash, p.dmg, "rocket", "#FF8A2A"); this.fx.chunks(p.x, 0.8, p.z, 10, "#E8742A", 5, 0.16); }
      else this.explode(p.x, Math.max(0.6, p.y), p.z, p.splash, p.dmg, p.kind === "tnt" ? "tnt" : "rocket", p.color);
    }
  }
  /** fire, webs and rift-orb pools on the ground */
  private addPool(x: number, z: number, r: number, life: number, dps: number, web: boolean) {
    for (const p of this.pools) if (!p.alive) { Object.assign(p, { alive: true, x, z, r, life, t: 0, dps, web }); if (web) this.fx.splat(x, z, r * 1.2, "#E8E8F0"); else if (dps !== -1) this.fx.splat(x, z, r * 1.1, "#2A1A10"); else sfxAt("vortex", x, 1, z); return; }
  }
  private updatePools(dt: number) {
    for (const p of this.pools) {
      if (!p.alive) continue;
      p.t += dt; if (p.t > p.life) { p.alive = false; if (p.dps === -1) this.explode(p.x, 0.8, p.z, 5, 330 * this.stats.nadeK * this.stats.dmg, "dynamite", "#C84AFF"); continue; }
      if (p.dps === -1) {
        if (Math.random() < dt * 30) this.fx.spark(p.x + (Math.random() - 0.5) * p.r * 2, 0.5 + Math.random(), p.z + (Math.random() - 0.5) * p.r * 2, 1, "#C84AFF", 1);
        for (const m of this.legion.list) { if (!m.alive) continue; const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz); if (d < p.r && d > 0.5) { m.x += dx / d * 7 * dt; m.z += dz / d * 7 * dt; } }
        continue;
      }
      if (p.web) { if (Math.random() < dt * 4) this.fx.spark(p.x + (Math.random() - 0.5) * p.r, 0.1, p.z + (Math.random() - 0.5) * p.r, 1, "#F4F4F4", 0.5); continue; }
      if (Math.random() < dt * 18) this.fx.flame(p.x + (Math.random() - 0.5) * p.r * 1.4, 0.2, p.z + (Math.random() - 0.5) * p.r * 1.4, 0.6);
      for (const m of this.legion.list) if (m.alive && Math.hypot(m.x - p.x, m.z - p.z) < p.r) { m.burn = Math.max(m.burn, 1.5); m.burnDps = Math.max(m.burnDps, p.dps); }
    }
  }
  /** a ring of purifying light rolling out over the Blight */
  private purifyWave(x: number, z: number, R: number) {
    for (const w of this.pwaves) if (!w.alive) { w.alive = true; w.x = x; w.z = z; w.R = R; w.t = 0; break; }
    sfxAt("purify", x, 1, z, { gain: 1.1, far: 80 }); this.fx.ring(x, z, R, "#7CFF8A", 1.1);
  }
  private updateWaves(dt: number) {
    const F = this.field!;
    for (const w of this.pwaves) {
      if (!w.alive) continue;
      const r0 = w.t * w.R / 1.2; w.t += dt; const r1 = Math.min(w.R, w.t * w.R / 1.2);
      const n = F.purify(w.x, w.z, r1, 1);
      this.purified += n;
      for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, rr = r0 + (r1 - r0) * Math.random(); this.fx.bloom(w.x + Math.cos(a) * rr, w.z + Math.sin(a) * rr, 1); }
      if (w.t >= 1.2) w.alive = false;
    }
  }

  // ---------------------------------------------------------------- pickups
  private drop(kind: PickKind, x: number, z: number, o: { amount?: number; power?: PowerId; boost?: "nuke" | "x2" | "shield" } = {}) {
    for (const p of this.picks) if (!p.alive) { Object.assign(p, { alive: true, kind, x, y: 1.2, z, vx: (Math.random() - 0.5) * 4, vy: 5 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, t: 0, amount: o.amount ?? 1, power: o.power ?? "minigun", boost: o.boost ?? "x2" }); p.key = kind === "power" ? `power:${p.power}` : kind === "boost" ? `boost:${p.boost}` : kind; return; }
  }
  private updatePicks(dt: number) {
    const H = this.hero, a = this.field!;
    for (const p of this.picks) {
      if (!p.alive) continue;
      p.t += dt;
      const dx = H.x - p.x, dz = H.z - p.z, d = Math.hypot(dx, dz);
      const magnet = p.kind === "gem" ? (p.t > 0.5 ? 1 : 0) : d < 3.5 && p.t > 0.4 ? 1 : 0;
      if (magnet && !H.down) { const sp = p.kind === "gem" ? 14 + p.t * 10 : 9; p.vx = dx / (d || 1) * sp; p.vz = dz / (d || 1) * sp; p.vy = ((H.y + 0.45) - p.y) * 6; }
      else { p.vy -= 24 * dt; p.vx *= 1 - dt * 2; p.vz *= 1 - dt * 2; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.5 && !magnet) { p.y = 0.5; p.vy = 0; }
      const pp = { x: p.x, z: p.z }; a.collide(pp, 0.2, true); p.x = pp.x; p.z = pp.z;
      if (d < (p.kind === "gem" ? 1.5 : 1.1) && p.t > 0.3 && !H.down && this.mode === "play") { p.alive = false; this.grab(p); }
      if (p.t > (p.kind === "gem" ? 6 : 24)) p.alive = false;
    }
  }
  private grab(p: Pick) {
    const H = this.hero;
    switch (p.kind) {
      case "gem": this.gems += p.amount; this.stageGems += p.amount; if (Math.random() < 0.5) sfx("gem", { gain: 0.5, rate: 0.95 + Math.random() * 0.15 }); break;
      case "heart": { const heal = Math.round(H.maxHp * 0.2); const got = Math.min(heal, H.maxHp - H.hp); H.hp = Math.min(H.maxHp, H.hp + heal); sfx("heart"); this.onEvent({ k: "heart", hp: Math.round(got) }); break; }
      case "power": this.power = { id: p.power, t: POWER_TIME }; this.slot = 2; this.spin = 0; this.swapT = 0.35; this.reloadT = 0; sfx("power"); this.onEvent({ k: "power", name: GUNS[p.power].name }); break;
      case "boost":
        if (p.boost === "nuke") { sfx("nuke"); this.shake = 1; this.fx.ring(H.x, H.z, 40, "#FF8A3D", 1); for (const m of this.legion.list) if (m.alive && Math.hypot(m.x - H.x, m.z - H.z) < 40) { this.fx.blast(m.x, 1, m.z, 0.6); this.damageMob(m, 99999, false, "blast", null, m.x - H.x, m.z - H.z); } }
        else if (p.boost === "x2") { this.x2 = 15; sfx("x2"); }
        else { this.shield = 10; sfx("shield"); }
        this.onEvent({ k: "boost", what: p.boost });
        break;
    }
  }

  // ---------------------------------------------------------------- powers
  ability() {
    if (this.mode !== "play" || this.hero.down || this.abilityCd > 0 || this.cine?.kind === "intro") return false;
    const id: AbilityId = heroOf(this.heroId).ability, H = this.hero, k = this.stats.abilityK;
    this.abilityCd = ABILITIES[id].cd * this.stats.abilityCd;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.onEvent({ k: "ability", name: ABILITIES[id].name });
    switch (id) {
      case "tnt": for (let i = 0; i < 6; i++) this.lob("nade", "dynamite", this.aimPt.x, this.aimPt.z, (i - 2.5) * 0.16); this.throwT = 0.45; sfx("throw"); break;
      case "bloom": { const heal = H.maxHp * 0.4 * k; H.hp = Math.min(H.maxHp, H.hp + heal); sfx("heal"); this.purifyWave(H.x, H.z, 10); this.num(H.x, H.y + 2.6, H.z, `+${Math.round(heal)} ❤`, "#3EE08F", true); for (const m of this.legion.list) { if (!m.alive) continue; const dx = m.x - H.x, dz = m.z - H.z, d = Math.hypot(dx, dz); if (d < 7) { m.vx += dx / (d || 1) * 14; m.vz += dz / (d || 1) * 14; m.flinch = 1; } } break; }
      case "quake": H.vy = 11; H.ground = false; H.slamT = 1; sfx("jump"); break;
      case "storm": this.storm = 6 * Math.sqrt(k); sfx("shock"); break;
      case "rush": H.dashT = 0.24; H.dashX = fx; H.dashZ = fz; sfx("dash"); this.knifeT = 0.42; for (const m of this.legion.list) { if (!m.alive) continue; const dx = m.x - H.x, dz = m.z - H.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > -0.5 && along < 11.5 && side < 1.8) { this.damageMob(m, 520 * k * this.stats.dmg, Math.random() < 0.3, "melee", null, fx, fz); this.fx.spark(m.x, 1.3, m.z, 8, "#FFFFFF", 5); } } break;
      case "keg": this.keg.t = 6.5; this.keg.x = clamp(H.x + fx * 6, -HALF + 1, HALF - 1); this.keg.z = clamp(H.z + fz * 6, -HALF + 1, HALF - 1); this.throwT = 0.45; sfx("throw"); break;
      case "sunbeam": this.beam.t = 3.2; this.beam.x = this.aimPt.x; this.beam.z = this.aimPt.z; sfx("laser", { rate: 0.6 }); break;
      case "lavaring": this.ringT = 0; sfx("fire"); this.fx.ring(H.x, H.z, 10, "#FF6A2A", 0.7); break;
      case "sentry": this.sentry.t = 15 * Math.sqrt(k); this.sentry.x = H.x + fx * 1.8; this.sentry.z = H.z + fz * 1.8; this.sentry.cd = 0.5; sfx("equip"); this.fx.spark(this.sentry.x, 1, this.sentry.z, 12, "#3AF0FF", 4); break;
      case "warp": this.warpT = 5 * Math.sqrt(k); this.slowT = 0; sfx("vortex", { rate: 1.4 }); break;
    }
    return true;
  }
  private slamDown() {
    const H = this.hero, k = this.stats.abilityK; H.slamT = 0;
    this.fx.ring(H.x, H.z, 8, "#FFB060", 0.6); this.fx.chunks(H.x, 0.2, H.z, 30, this.field!.w.dirt, 8, 0.22); this.shake = 0.8; this.punch += 0.1; sfx("slam");
    this.field!.dig(H.x + Math.sin(this.yaw) * 2.5, H.z + Math.cos(this.yaw) * 2.5, 1.6);
    for (const m of this.legion.list) { if (!m.alive) continue; const dx = m.x - H.x, dz = m.z - H.z, d = Math.hypot(dx, dz); if (d < 7.5) { this.damageMob(m, 380 * k * this.stats.dmg * (1 - d / 15), false, "blast", null, dx, dz); m.vx += dx / (d || 1) * 10; m.vz += dz / (d || 1) * 10; m.stun = 0.8; } }
    const b = this.legion.boss; if (b && Math.hypot(b.x - H.x, b.z - H.z) < 8) this.legion.damageBoss(500 * k, this.ctx);
  }
  private updateAbility(dt: number) {
    const H = this.hero, k = this.stats.abilityK;
    if (this.warpT > 0) this.warpT -= dt;
    if (this.storm > 0) {
      this.storm -= dt; this.stormT -= dt;
      if (this.stormT <= 0) {
        this.stormT = 0.22; let n = 0;
        for (const m of this.legion.list) { if (!m.alive || n >= 6) continue; const d = Math.hypot(m.x - H.x, m.z - H.z); if (d < 11) { n++; this.fx.arc(H.x, H.y + 1.6, H.z, m.x, m.y + 1.3 * m.s, m.z, "#9AE8FF", 0.07); this.damageMob(m, 70 * k * this.stats.dmg, false, "shot", null, m.x - H.x, m.z - H.z); m.stun = Math.max(m.stun, 0.3); } }
        if (n && Math.random() < 0.5) sfx("crystal", { gain: 0.4 });
      }
    }
    if (this.beam.t > 0) {
      this.beam.t -= dt; const o = this.beam;
      o.x = damp(o.x, this.aimPt.x, 0.6, dt); o.z = damp(o.z, this.aimPt.z, 0.6, dt);
      this.fx.tracer(o.x, 60, o.z, o.x, 0, o.z, "#FFE07A", 1.4, 0.05); this.fx.tracer(o.x, 60, o.z, o.x, 0, o.z, "#FFFFFF", 0.4, 0.05);
      if (Math.random() < dt * 30) this.fx.flame(o.x + (Math.random() - 0.5) * 3, 0.3, o.z + (Math.random() - 0.5) * 3, 0.9);
      if (Math.random() < dt * 4) this.fx.ring(o.x, o.z, 3.5, "#FFE07A", 0.3);
      this.field!.purify(o.x, o.z, 3, dt * 2);
      for (const m of this.legion.list) if (m.alive && Math.hypot(m.x - o.x, m.z - o.z) < 3.4) { this.legion.damage(m, 900 * k * this.stats.dmg * dt, this.ctx, "burn", 0, 0); m.burn = 1; m.burnDps = 40; }
      const b = this.legion.boss; if (b && Math.hypot(b.x - o.x, b.z - o.z) < 4) this.legion.damageBoss(700 * k * dt, this.ctx);
      this.obj.blastRifts(o.x, o.z, 3, 700 * k * dt, this.octxO);
    }
    if (this.ringT >= 0) {
      const prev = this.ringT * 16; this.ringT += dt; const R = this.ringT * 16;
      for (let i = 0; i < 10; i++) { const an = Math.random() * Math.PI * 2; this.fx.flame(H.x + Math.cos(an) * R, 0.3, H.z + Math.sin(an) * R, 0.8); }
      for (const m of this.legion.list) { if (!m.alive) continue; const d = Math.hypot(m.x - H.x, m.z - H.z); if (d >= prev && d < R) { m.burn = 5; m.burnDps = 70 * k * this.stats.dmg; this.damageMob(m, 220 * k * this.stats.dmg, false, "blast", null, m.x - H.x, m.z - H.z); } }
      if (R > 11) this.ringT = -1;
    }
    if (this.sentry.t > 0) {
      const T = this.sentry; T.t -= dt; T.cd -= dt;
      let best: Mob | null = null, bd = 24;
      for (const m of this.legion.list) { if (!m.alive || m.under) continue; const d = Math.hypot(m.x - T.x, m.z - T.z); if (d < bd) { bd = d; best = m; } }
      if (best) { T.yaw += angleTo(T.yaw, Math.atan2(best.x - T.x, best.z - T.z)) * Math.min(1, dt * 10); if (T.cd <= 0) { T.cd = 0.12; this.fx.tracer(T.x, 1.25, T.z, best.x, best.y + 1.2 * best.s, best.z, "#7CF5FF", 0.05, 0.06); this.damageMob(best, 36 * k * this.stats.dmg, false, "shot", null, best.x - T.x, best.z - T.z); if (Math.random() < 0.35) sfxAt("turret", T.x, 1, T.z, { gain: 0.7 }); } }
      if (T.t <= 0) this.fx.blast(T.x, 1, T.z, 0.6);
    }
    if (this.keg.t > 0) {
      this.keg.t -= dt;
      if (Math.random() < dt * 6) this.fx.spark(this.keg.x, 1.55, this.keg.z, 1, "#FFD23F", 3);
      if (this.keg.t <= 0) this.explode(this.keg.x, 1, this.keg.z, 7, 650 * k * this.stats.dmg * this.stats.nadeK, "tnt");
    }
  }

  // ---------------------------------------------------------------- the Legion's arrival
  private maxAlive() { const p = this.plan; return Math.min(this.legion.cap, Math.round((15 + p.d * 26) * (this.phone ? 0.66 : 1) * p.countK)); }
  private pickType(): MobType {
    const ph = this.phase; if (!ph) return "moss";
    let s = 0; for (const w of ph.weights) s += w;
    let r = this.rng() * s;
    for (let i = 0; i < ph.mix.length; i++) { r -= ph.weights[i]; if (r <= 0) return ph.mix[i]; }
    return ph.mix[0];
  }
  private spawnOne(type: MobType, x?: number, z?: number, rise = false, champ = false): Mob | null {
    const a = this.field!;
    if (x === undefined || z === undefined) {
      if (!rise && this.rng() < 0.15 && !MOBS[type].fly) rise = true;
      if (rise) { const p = a.freePoint(this.rng, this.hero.x, this.hero.z, 11, { x: 0, z: 0 }); x = p.x; z = p.z; }
      else { const p = a.portals[Math.floor(this.rng() * a.portals.length)]; const j = (this.rng() - 0.5) * 3; x = p.ox + p.nz * j + p.nx * this.rng() * 2; z = p.oz + p.nx * j + p.nz * this.rng() * 2; this.fx.burst(x, 1.5, z, 6, "#2A2038", a.w.rift, 2.5, 0, 0, false); }
    }
    if (MOBS[type].scale > 1.4 && rise) rise = false;
    if (MOBS[type].fly || MOBS[type].burrow) rise = false;
    return this.legion.spawn(type, x, z, this.plan, worldOf(this.plan.skin), { rise, champ });
  }
  private spawner(dt: number) {
    const ph = this.phase; if (!ph) return;
    const p = this.plan, cap = this.maxAlive(), alive = this.legion.alive;
    if (this.phaseGap > 0) return;
    const k = ph.kind;
    if (k === "waves" || k === "village") {
      if (this.toSpawn <= 0 && alive === 0) {
        if (this.breakT > 0) { this.breakT -= dt; if (this.breakT <= 0) this.startWave(); }
        return;
      }
      this.spawnT -= dt;
      if (this.toSpawn > 0 && this.spawnT <= 0 && alive < cap) {
        this.spawnT = clamp(1.05 - p.d * 0.5 - this.wave * 0.025, 0.22, 1.05) / p.countK;
        const burst = 1 + (this.rng() < 0.25 ? 2 : 0);
        for (let i = 0; i < burst && this.toSpawn > 0; i++) { if (this.spawnOne(this.pickType())) this.toSpawn--; }
      }
      return;
    }
    const share = k === "smash" ? 0.9 : k === "boss" ? 0.35 : k === "champ" ? 0.65 : k === "rifts" ? 0.55 : 0.75;
    const every = k === "smash" ? 0.42 : k === "boss" ? 2.4 : k === "rifts" ? 1.9 : k === "tnt" ? 1.0 : 1.15;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && alive < cap * share) { this.spawnT = every / p.countK * (0.75 + this.rng() * 0.5); this.spawnOne(this.pickType()); }
    this.surgeT -= dt;
    if (this.surgeT <= 0 && k !== "boss") {
      this.surgeT = 40 - p.d * 12;
      const n = Math.round((8 + p.d * 14) * p.countK);
      const pt = this.field!.portals[Math.floor(this.rng() * this.field!.portals.length)];
      for (let i = 0; i < n && this.legion.alive < cap; i++) this.spawnOne(this.pickType(), pt.ox + (this.rng() - 0.5) * 5, pt.oz + (this.rng() - 0.5) * 5);
      this.field!.setRift(1.6); setTimeout(() => this.field?.setRift(1), 2500);
      sfx("waveHorn", { gain: 0.5 }); this.onEvent({ k: "toast", text: "⚠ A surge is pouring out of a portal!", color: "#FF8A3D" });
    }
    if (k === "champ" && !this.champM && this.champsDone < ph.count) {
      this.champT -= dt;
      if (this.champT <= 0) {
        const types = ph.mix.filter((t) => t !== "mite" && t !== "mole" && t !== "ember");
        const m = this.spawnOne(types[Math.floor(this.rng() * types.length)] ?? "moss", undefined, undefined, false, true);
        if (m) { this.champM = m; sfx("champ"); this.onEvent({ k: "champ", name: m.champ ?? "Champion" }); for (let i = 0; i < 5; i++) this.spawnOne(this.pickType(), m.x + (this.rng() - 0.5) * 4, m.z + (this.rng() - 0.5) * 4); }
      }
    }
  }
  private startWave() {
    const p = this.plan, ph = this.phase!;
    this.wave++;
    const w = this.wave;
    this.toSpawn = Math.round((16 + w * 3.4 + p.d * 30) * p.countK * (ph.kind === "village" ? 0.9 : 1));
    this.spawnT = 0.3;
    sfx("waveHorn");
    this.onEvent({ k: "wave", n: w, of: this.waves });
    if (w % 4 === 3 && p.d > 0.04) { const m = this.spawnOne(ph.mix[ph.mix.length - 1], undefined, undefined, false, true); if (m) { sfx("champ"); this.onEvent({ k: "champ", name: m.champ ?? "Champion" }); } }
    if (w % 3 === 0) { const pt = this.field!.freePoint(this.rng, this.hero.x, this.hero.z, 6, { x: 0, z: 0 }); this.drop("power", pt.x, pt.z, { power: POWERS[Math.floor(this.rng() * (p.d > 0.3 ? 4 : 3))] }); }
    this.saveProgress();
  }
  private attractSpawner(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.legion.alive < (this.phone ? 12 : 18)) {
      this.spawnT = 0.5;
      const types: MobType[] = ["moss", "moss", "bone", "skitter", "boomcap", "gloop", "crag", "ember", "shell"];
      const p = this.field!.portals[Math.floor(Math.random() * this.field!.portals.length)];
      this.legion.spawn(types[Math.floor(Math.random() * types.length)], p.ox + (Math.random() - 0.5) * 4, p.oz + (Math.random() - 0.5) * 4, this.plan, worldOf(this.plan.skin), {});
    }
  }
  private mobsNear(x: number, z: number, r: number) { let n = 0; for (const q of this.legion.list) if (q.alive && !q.def.fly && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.hypot(q.x - x, q.z - z) < r) n++; return n; }

  // ---------------------------------------------------------------- kills, phases, the stage
  private killed(m: Mob, how: string) {
    if (this.mode === "attract") return;
    this.kills++; this.stageKills++; this.phaseKills++;
    this.combo++; this.comboT = 3;
    if (this.combo > 0 && this.combo % 10 === 0) this.onEvent({ k: "combo", n: this.combo });
    // a kill on the Blight cleanses the ground round it
    if (this.field!.blightAt(m.x, m.z) > 0.3) { const n = this.field!.purify(m.x, m.z, 2.2 * this.stats.purify, 1); this.purified += n; this.fx.bloom(m.x, m.z, 4); }
    const p = this.plan, gain = Math.max(1, Math.round(m.gems * (1 + p.d * 1.6) * (1 + Math.min(this.combo, 50) * 0.02)));
    const pieces = Math.min(6, Math.max(1, Math.round(gain / 3)));
    for (let i = 0; i < pieces; i++) this.drop("gem", m.x, m.z, { amount: i === 0 ? gain - (pieces - 1) * Math.floor(gain / pieces) : Math.floor(gain / pieces) });
    const lowHp = this.hero.hp < this.hero.maxHp * 0.4;
    if (this.rng() < (lowHp ? 0.08 : 0.04)) this.drop("heart", m.x, m.z);
    if (m.champ) {
      this.drop("power", m.x, m.z, { power: POWERS[Math.floor(this.rng() * 4)] });
      if (this.rng() < 0.5) this.drop("boost", m.x + 1, m.z, { boost: (["x2", "shield", "nuke"] as const)[Math.floor(this.rng() * 3)] });
      this.drop("heart", m.x - 1, m.z);
      this.onEvent({ k: "champDown", name: m.champ });
      if (this.phase?.kind === "champ" && this.champM === m) { this.champsDone++; this.champM = null; this.champT = 5; this.saveProgress(); }
      this.purifyWave(m.x, m.z, 6);
      if (this.cineOn) this.killCam(m.x, m.z);
    } else if (this.rng() < 0.006) this.drop("power", m.x, m.z, { power: POWERS[Math.floor(this.rng() * 3)] });
    else if (this.rng() < 0.004) this.drop("boost", m.x, m.z, { boost: (["x2", "shield", "nuke"] as const)[Math.floor(this.rng() * 3)] });
    void how;
  }
  private killCam(x: number, z: number) {
    if (this.cine || !this.cineOn) return;
    this.slowT = 0.9;
    this.cine = { kind: "kill", t: 0, dur: 1.1, x, y: 0, z, a: this.yaw + 0.9 };
  }
  private bossDowned() {
    const b = this.legion.boss;
    this.onEvent({ k: "bossDown", name: b?.name ?? "Boss" });
    for (let i = 0; i < 10; i++) this.drop("gem", (b?.x ?? 0) + (Math.random() - 0.5) * 4, (b?.z ?? 0) + (Math.random() - 0.5) * 4, { amount: Math.round(60 + this.plan.d * 160) });
    this.drop("heart", b?.x ?? 0, b?.z ?? 0);
    this.slowT = 1.6; this.field!.setRift(0.6);
    this.purifyWave(b?.x ?? 0, b?.z ?? 0, 20);
    if (this.cineOn && b) this.cine = { kind: "kill", t: 0, dur: 2.2, x: b.x, y: 0, z: b.z, a: this.yaw + 1.2 };
  }
  private checkPhase(dt: number) {
    const ph = this.phase!, k = ph.kind;
    if (this.phaseGap > 0) { this.phaseGap -= dt; if (this.phaseGap <= 0) this.advance(); return; }
    let done = false;
    if (k === "waves" || k === "village") {
      if (this.wave >= 1 && this.toSpawn <= 0 && this.legion.alive === 0 && this.breakT <= 0) {
        this.onEvent({ k: "waveClear", n: this.wave, of: this.waves });
        if (this.wave >= this.waves) done = true; else { this.breakT = 4.5; sfx("waveClear"); this.saveProgress(); }
      }
      if (this.wave === 0 && this.breakT <= 0) this.startWave();
    } else if (k === "smash") done = this.phaseKills >= ph.count;
    else if (k === "champ") done = this.champsDone >= ph.count;
    else if (k === "boss") done = !this.legion.boss && this.modeT > 1;
    else done = this.obj.complete();
    if (done) this.phaseComplete();
  }
  private phaseComplete() {
    const ph = this.phase!;
    if (ph.kind === "rescue") this.rescued += ph.count;
    this.onEvent({ k: "phaseClear", i: this.phaseI, of: this.plan.phases.length, name: ph.name });
    sfx("phaseClear");
    const H = this.hero;
    H.inv = 2.5;
    this.fx.ring(H.x, H.z, 40, this.field!.w.accent, 1.2);
    for (const m of this.legion.list) if (m.alive) this.legion.kill(m, this.ctx, "blast", m.x - H.x, m.z - H.z);
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.maxHp * 0.25);
    this.field!.purifyAll(0.25); this.purifyWave(H.x, H.z, 14);
    this.phaseGap = this.phaseI + 1 >= this.plan.phases.length ? 0.01 : 3.2;
    this.toSpawn = 0;
  }
  private advance() {
    const next = this.phaseI + 1;
    if (next >= this.plan.phases.length) { this.stageClear(); return; }
    this.startPhase(next, 0, 0);
  }
  private stageClear() {
    this.mode = "clear"; this.modeT = 0;
    this.cine = { kind: "clear", t: 0, dur: 4.8, x: this.hero.x, y: 0, z: this.hero.z, a: this.yaw };
    sfx("stageClear");
    this.field!.purifyAll(1);
    const boss = this.plan.phases.some((p) => p.kind === "boss");
    this.onEvent({ k: "clear", n: this.stage, title: this.plan.title, kills: this.stageKills, gems: this.stageGems, rescued: this.rescued, boss, saved: Math.round(this.field!.saved * 100) });
  }
  private nextStage() { this.load(this.stage + 1, "intro", { next: true }); }

  // ---------------------------------------------------------------- the bot (menu backdrop, clips, tests)
  private botT = 0; private botX = 0; private botZ = 0;
  private botThink(dt: number) {
    const H = this.hero;
    this.botT -= dt;
    if (this.botT <= 0) { this.botT = 2 + Math.random() * 2.5; this.botX = (Math.random() - 0.5) * 22; this.botZ = (Math.random() - 0.5) * 22; }
    let best: Mob | null = null, bd = 32;
    for (const m of this.legion.list) { if (!m.alive || m.under) continue; const d = Math.hypot(m.x - H.x, m.z - H.z); if (d < bd) { bd = d; best = m; } }
    // shoot the nearest mob — or, on a Rift phase with nothing close, the nearest Rift crystal; or the boss
    let ax = 0, ay = 0, az = 0, aim = false;
    if (best) { ax = best.x; ay = best.y + hitOf(best.def.body).by * best.s; az = best.z; aim = true; }
    const bo = this.legion.boss;
    if (bo && bo.dead <= 0 && bo.move !== "intro" && (!best || bd > 7)) { ax = bo.x; ay = bo.y + hitOf(bo.body).by * bo.def.scale; az = bo.z; aim = true; bd = Math.hypot(bo.x - H.x, bo.z - H.z); }
    if (this.phase?.kind === "rifts" && (!best || bd > 8)) { let rd = 1e9; for (const n of this.obj.rifts) { if (n.dead) continue; const d = Math.hypot(n.x - H.x, n.z - H.z); if (d < rd) { rd = d; ax = n.x; ay = 2.2; az = n.z; aim = true; } } }
    if (aim) {
      const ey = H.y + EYE * HERO_S, dd = Math.max(1, Math.hypot(ax - H.x, az - H.z));
      const want = Math.atan2(ax - H.x, az - H.z), wantP = Math.atan2(ay - ey, dd);
      this.yaw += angleTo(this.yaw, want) * Math.min(1, dt * 6); this.pitch = damp(this.pitch, clamp(wantP, -0.6, 0.6), 0.12, dt);
    }
    if (this.mode === "play") {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
      let wx = this.botX - H.x, wz = this.botZ - H.z;
      // jobs: walk to the nearest one; back off from anything close
      this.obj.targets(_targets);
      const kind = this.phase?.kind;
      if (kind === "village") { let bh = this.obj.houses[0], lo = 2; for (const h of this.obj.houses) if (!h.down && h.hp / h.max < lo) { lo = h.hp / h.max; bh = h; } if (bh) { const L0 = Math.hypot(bh.x, bh.z) || 1, gx = bh.x / L0 * (L0 + 6.5), gz = bh.z / L0 * (L0 + 6.5); wx = gx - H.x; wz = gz - H.z; if (Math.hypot(wx, wz) < 1.2) { wx = 0; wz = 0; } } }
      else if (kind === "cart" && this.obj.cart) { const k = this.obj.cart, d = Math.hypot(k.x - H.x, k.z - H.z); wx = d > 3 ? k.x - H.x : 0; wz = d > 3 ? k.z - H.z : 0; }
      else if (_targets.length) { let bt = _targets[0], bdd = 1e9; for (const t of _targets) { const d = Math.hypot(t.x - H.x, t.z - H.z); if (d < bdd) { bdd = d; bt = t; } } if (bdd > 1.4) { wx = bt.x - H.x; wz = bt.z - H.z; } else { wx = 0; wz = 0; } }
      if (best && bd < 5 && kind !== "cart") { wx = H.x - best.x; wz = H.z - best.z; }
      if (this.field!.blightAt(H.x, H.z) > 0.6 && !_targets.length) { wx = -H.x; wz = -H.z; }
      const L = Math.hypot(wx, wz) || 1; wx /= L; wz /= L;
      this.move.y = clamp(wx * fx + wz * fz, -1, 1) * (L > 0.5 ? 0.85 : 0); this.move.x = clamp(wx * rx + wz * rz, -1, 1) * (L > 0.5 ? 0.85 : 0);
      if (this.abilityCd <= 0 && best && bd < 12) this.ability();
      if (best && bd < 16 && bd > 6 && this.nadeCd[this.nade] <= 0 && Math.random() < dt * 0.5) this.throwNade();
      if (best && bd < 2.2 && this.knifeCd <= 0) this.knife();
      if (this.slot < 2 && this.ammo[this.slot] < GUNS[this.loadout[this.slot]].mag * 0.25 && (!best || bd > 14)) this.reload();
    } else { this.move.x = 0; this.move.y = 0; }
  }

  // ---------------------------------------------------------------- drawing
  private draw(dt: number, dtReal: number) {
    const H = this.hero;
    this.blobs.begin();
    // the commando's body: only seen from outside (cinematics, the menu, key art)
    const tp = !this.fps();
    const b = this.heroBatch!;
    b.begin();
    if (tp) {
      const p = _pose; poseReset(p);
      p.x = H.x; p.y = H.y; p.z = H.z; p.yaw = H.yaw; p.s = HERO_S * (heroOf(this.heroId).look.big ?? 1);
      if (H.down) poseDie(p, this.cine?.t ?? 2, -1);
      else if (this.mode === "clear") poseCheer(p, this.t);
      else { poseRun(p, H.ph * (this.move.y < -0.2 ? -1 : 1), H.run); if (!H.ground) poseJump(p, H.vy); poseAim(p, this.pitch, !!this.gun().dual, H.recoil); p.y -= H.land * 0.12; }
      if (this.shield > 0) { p.r = 0.8; p.g = 1.3; p.b = 1.6; }
      b.add(p);
      this.blobs.add(H.x, H.z, 0.5);
    }
    b.end();
    const g = this.gun(), gg = this.gunGeo(g.id);
    if (tp && !H.down && this.mode !== "clear") {
      if (this.tpGun.geometry !== gg) this.tpGun.geometry = gg;
      _e.set(Math.PI / 2, 0, 0); _q.setFromEuler(_e); _m.compose(_v1.set(0, -0.6, 0.06), _q, _v2.set(1.9, 1.9, 1.9));
      this.tpGun.matrix.multiplyMatrices(b.armR, _m); this.tpGun.matrixWorldNeedsUpdate = true; this.tpGun.visible = true;
    } else this.tpGun.visible = false;
    this.legion.draw(this.blobs, this.field?.w.accent ?? "#FFD23F");
    this.obj.draw(this.blobs, this.t);
    this.sentryMesh.visible = this.sentry.t > 0; if (this.sentry.t > 0) { this.sentryMesh.position.set(this.sentry.x, 0, this.sentry.z); this.sentryMesh.rotation.y = this.sentry.yaw; this.blobs.add(this.sentry.x, this.sentry.z, 0.8); }
    this.kegMesh.visible = this.keg.t > 0; if (this.keg.t > 0) { this.kegMesh.position.set(this.keg.x, Math.abs(Math.sin(this.t * 6)) * 0.08, this.keg.z); this.blobs.add(this.keg.x, this.keg.z, 0.6); }
    this.drawProjs(); this.drawPicks();
    this.blobs.end();
    this.fx.update(dt);
    this.updateCamera(dtReal);
    this.updateViewmodel(dtReal, gg, g);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.fps() && !(g.zoom > 2 && this.adsK > 0.85)) { this.renderer.clearDepth(); this.renderer.render(this.vmScene, this.vmCam); }
    this.drawOverlay();
    void dt;
  }
  private projCounts: Record<string, number> = { nade: 0, pumpkin: 0, rocket: 0, plasma: 0, arrow: 0, fireball: 0, boulder: 0 };
  private pickCounts = new Map<string, number>();
  private drawProjs() {
    const counts = this.projCounts; for (const k in counts) counts[k] = 0;
    for (const p of this.projs) {
      if (!p.alive) continue;
      const key = p.kind === "bomblet" ? "nade" : p.kind === "tnt" ? "rocket" : p.kind === "web" ? "boulder" : p.kind;
      const m = this.projMesh.get(key); if (!m) continue; const i = counts[key]++;
      if (i >= m.lit.instanceMatrix.count) continue;
      _o.position.set(p.x, p.y, p.z); _o.rotation.set(0, 0, 0);
      if (key === "rocket" || key === "plasma" || key === "arrow" || key === "fireball") _o.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); else _o.rotation.set(p.t * 9, p.t * 7, 0);
      _o.scale.setScalar(p.kind === "tnt" ? 2.4 : p.kind === "bomblet" ? 0.7 : p.kind === "web" ? 0.35 : 1); _o.updateMatrix();
      m.lit.setMatrixAt(i, _o.matrix); m.glow.setMatrixAt(i, _o.matrix);
    }
    for (const [k, m] of this.projMesh) { m.lit.count = m.glow.count = Math.min(counts[k], m.lit.instanceMatrix.count); m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }
  private drawPicks() {
    const counts = this.pickCounts; counts.clear();
    const fpsView = this.fps();
    for (const p of this.picks) {
      if (!p.alive) continue;
      const key = p.key;
      const m = this.pickMesh.get(key); if (!m) continue;
      // in first person, gems shrink away as they fly in (instead of filling the screen)
      const near = fpsView && p.kind === "gem" ? clamp((Math.hypot(p.x - this.hero.x, p.z - this.hero.z) - 1.4) / 1.6, 0, 1) : 1;
      if (near <= 0.01) continue;
      const i = counts.get(key) ?? 0; if (i >= m.lit.instanceMatrix.count) continue; counts.set(key, i + 1);
      _o.position.set(p.x, p.y + (p.kind === "gem" ? 0 : Math.sin(p.t * 3) * 0.15), p.z); _o.rotation.set(0, p.t * 3, 0); _o.scale.setScalar((p.kind === "heart" ? 1.2 : 1) * near); _o.updateMatrix();
      m.lit.setMatrixAt(i, _o.matrix); m.glow.setMatrixAt(i, _o.matrix);
      if (p.kind !== "gem") this.blobs.add(p.x, p.z, 0.4);
    }
    for (const [k, m] of this.pickMesh) { const n = counts.get(k) ?? 0; m.lit.count = m.glow.count = n; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- the first-person arms and gun
  private place(mesh: THREE.Mesh, x: number, y: number, z: number, rx: number, ry: number, rz: number, s = 1) {
    _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); mesh.matrix.compose(_v1.set(x, y, z), _q, _v2.set(s, s, s)); mesh.matrixWorldNeedsUpdate = true;
  }
  /** an arm from a fixed elbow (camera space) to a hand point: the glove lands on the hand, the sleeve runs back down out of view */
  private armTo(mesh: THREE.Mesh, ex: number, ey: number, ez: number, hx: number, hy: number, hz: number) {
    const dx = hx - ex, dy = hy - ey, dz = hz - ez, L = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / L, uy = dy / L, uz = dz / L;
    _e.set(-Math.asin(clamp(uy, -1, 1)), Math.atan2(ux, uz), 0, "YXZ"); _q.setFromEuler(_e);
    const A = 0.5, k = L / (0.54 * A);
    mesh.matrix.compose(_v1.set(hx - ux * 0.18 * A, hy - uy * 0.18 * A, hz - uz * 0.18 * A), _q, _v2.set(A, A, A * Math.max(0.6, k))); mesh.matrixWorldNeedsUpdate = true;
  }
  private updateViewmodel(dt: number, gg: THREE.BufferGeometry, g: Gun) {
    const H = this.hero, show = this.fps();
    this.vmRoot.visible = show;
    if (!show) return;
    // motion: walk bob, look sway, recoil, aiming, sprinting, swapping, reloading, the knife and the throw
    const run = H.ground ? H.run : 0;
    this.bob += dt * (4 + run * 8) * (this.sprintK > 0.5 ? 1.35 : 1);
    this.swayX = damp(this.swayX, clamp(-this.lookDX * 0.0016, -0.05, 0.05), 0.08, dt); this.swayY = damp(this.swayY, clamp(this.lookDY * 0.0016, -0.04, 0.04), 0.08, dt);
    this.lookDX = 0; this.lookDY = 0;
    this.kickZ = damp(this.kickZ, 0, 0.05, dt); this.kickR = damp(this.kickR, 0, 0.06, dt); this.flashT -= dt;
    const ads = this.adsK, sprint = this.sprintK * (1 - ads);
    const bx = Math.sin(this.bob) * 0.012 * run * (1 - ads * 0.85), by = -Math.abs(Math.cos(this.bob)) * 0.014 * run * (1 - ads * 0.85);
    const rel = this.reloadT > 0 ? 1 - this.reloadT / this.reloadDur : -1;
    const relDip = rel >= 0 ? Math.sin(Math.min(1, rel) * Math.PI) : 0;
    const swapDip = this.swapT > 0 ? Math.sin((this.swapT / 0.35) * Math.PI) : 0;
    const knife = this.knifeT > 0 ? 1 - this.knifeT / 0.42 : -1;
    const throwK = this.throwT > 0 ? 1 - this.throwT / 0.45 : -1;
    const heavy = g.id === "minigun" || g.id === "bazooka" || g.id === "tnt";
    const S = 0.62;
    // the gun's resting spot (hip) and aimed spot (its sights on the cross-hairs)
    // narrow (portrait) screens: bring the gun in toward the middle so it stays on screen
    const narrow = clamp(this.camera.aspect / 1.3, 0.5, 1);
    const hipX = (heavy ? 0.27 : 0.24) * narrow, hipY = heavy ? -0.29 : -0.25, hipZ = heavy ? -0.66 : -0.6;
    const adsY = -(SIGHT_Y[g.id] ?? 0.1) * S - 0.004, adsZ = -0.66;
    let gx = lerp(hipX, 0, ads) + bx + this.swayX + sprint * 0.05;
    const gy = lerp(hipY, adsY, ads) + by - this.swayY - relDip * 0.1 - swapDip * 0.3 - sprint * 0.05 - (knife >= 0 ? Math.sin(knife * Math.PI) * 0.3 : 0) - (throwK >= 0 ? Math.sin(throwK * Math.PI) * 0.12 : 0);
    const gz = lerp(hipZ, adsZ, ads) + this.kickZ;
    const rx = this.kickR * 0.9 + relDip * 0.45 + sprint * 0.4, ry = Math.PI + sprint * 0.6 + this.swayX * 2 - ads * 0.0, rz = relDip * 0.55 + sprint * 0.25;
    if (g.dual) gx += 0.04;
    if (this.vmGun.geometry !== gg) { this.vmGun.geometry = gg; this.vmGun2.geometry = gg; }
    // gun: barrel along +z in the model → turned to look down −z
    this.place(this.vmGun, gx, gy, gz, -rx, ry, -rz, S);
    // the right hand on the grip; the left hand under the barrel — or pulling the mag while reloading, or throwing
    _v3.set(0, -0.13, 0.0).applyMatrix4(this.vmGun.matrix);
    this.vmArmR.visible = knife < 0;
    if (knife < 0) this.armTo(this.vmArmR, 0.42 * narrow, -0.62, -0.12, _v3.x, _v3.y, _v3.z);
    const fore = g.kind === "pistol" ? 0.02 : heavy ? 0.26 : 0.3;
    _v3.set(g.kind === "pistol" ? -0.05 : 0, -0.08, fore).applyMatrix4(this.vmGun.matrix);
    const magReach = rel >= 0 ? Math.sin(clamp((rel - 0.2) / 0.6, 0, 1) * Math.PI) : 0;
    let lx = _v3.x, ly = _v3.y - magReach * 0.12, lz = _v3.z + magReach * 0.12;
    if (throwK >= 0) { const k = Math.sin(throwK * Math.PI); lx = -0.24 + throwK * 0.08; ly = -0.3 + k * 0.2; lz = -0.62 - k * 0.1; }
    // dual pistols: a second gun in the left hand
    this.vmGun2.visible = !!g.dual;
    if (g.dual) { this.place(this.vmGun2, -gx, gy, gz + 0.02, -rx, Math.PI - this.swayX * 2, rz, S); _v3.set(0, -0.13, 0.0).applyMatrix4(this.vmGun2.matrix); lx = _v3.x; ly = _v3.y; lz = _v3.z; }
    this.vmArmL.visible = true;
    this.armTo(this.vmArmL, (g.dual ? -0.42 : -0.3 - ads * 0.1) * narrow, -0.68, -0.14, lx, ly, lz);
    // the knife slashes across from the right
    this.vmKnife.visible = knife >= 0;
    if (knife >= 0) {
      const k = Math.sin(knife * Math.PI), kx = 0.3 - knife * 0.55, ky = -0.24 + k * 0.12, kz = -0.5 - k * 0.12;
      this.place(this.vmKnife, kx, ky, kz, -0.7 + k * 0.4, Math.PI - 0.9 + knife * 1.5, -1.2 + knife * 1.3, 1.15);
      this.vmGun.visible = false; this.vmArmR.visible = true; this.armTo(this.vmArmR, 0.42 * narrow, -0.62, -0.12, kx, ky - 0.02, kz + 0.06);
    } else this.vmGun.visible = true;
    // the muzzle (and the world-space muzzle the tracers start from)
    const mz = MUZZLE_Z[g.id];
    _v3.set(0, 0.0, mz).applyMatrix4(this.vmGun.matrix);
    const mxp = _v3.x, myp = _v3.y, mzp = _v3.z;
    this.vmFlash.visible = this.flashT > 0 && g.kind !== "beam" && g.kind !== "flame" && knife < 0;
    if (this.vmFlash.visible) { const s = 0.7 + Math.random() * 0.5; this.place(this.vmFlash, mxp, myp, mzp - 0.03, 0, Math.PI, Math.random() * 3, s * (g.kind === "shotgun" || g.kind === "launcher" ? 1.5 : g.kind === "pistol" ? 0.75 : 1)); (this.vmFlash.material as THREE.MeshBasicMaterial).color.set(g.color).lerp(_c1.set("#FFFFFF"), 0.4); }
    this.vmFlash2.visible = this.vmFlash.visible && !!g.dual;
    if (this.vmFlash2.visible) { _v3.set(0, 0, mz).applyMatrix4(this.vmGun2.matrix); this.place(this.vmFlash2, _v3.x, _v3.y, _v3.z - 0.03, 0, Math.PI, Math.random() * 3, 0.7); }
    // camera space → world for tracers
    this.muzzle.set(mxp, myp, mzp).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    this.muzzle2.copy(this.muzzle);
  }

  // ---------------------------------------------------------------- the camera
  private updateCamera(dt: number) {
    const c = this.camera, H = this.hero;
    this.fovKick = damp(this.fovKick, 0, 0.08, dt);
    this.updateFov();
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.punch = damp(this.punch, 0, 0.09, dt);
    const F = this.camRay(_v1);
    const eye = this.eye(_v2);
    // the first-person view: at your eyes, with a step bob and a little dip when you land
    const run = H.ground ? H.run : 0;
    const ey = eye.y + Math.abs(Math.cos(this.bob)) * 0.04 * run * (1 - this.adsK) - H.land * 0.12;
    const pP = this.pitch + this.punch;
    let px = eye.x, py = ey, pz = eye.z;
    let lx = px + Math.sin(this.yaw) * Math.cos(pP) * 10, ly = py + Math.sin(pP) * 10, lz = pz + Math.cos(this.yaw) * Math.cos(pP) * 10;
    // over-the-shoulder spot (for cinematics that cut back to play)
    const tx = H.x - F.x * 4.6 - F.z * 1.0, ty = Math.max(0.6, H.y + 2.2 - F.y * 4.6), tz = H.z - F.z * 4.6 + F.x * 1.0;
    const cn = this.cine;
    if (this.photoCam) { const P = this.photoCam; px = P[0]; py = P[1]; pz = P[2]; lx = P[3]; ly = P[4]; lz = P[5]; }
    else if (this.mode === "attract") {
      const a = this.t * 0.08, R = 13;
      px = H.x + Math.sin(a) * R; pz = H.z + Math.cos(a) * R; py = 4.5 + Math.sin(this.t * 0.2) * 1.5; lx = H.x; ly = 2.4; lz = H.z;
    } else if (this.thirdPerson && !cn) { px = tx; py = ty; pz = tz; lx = tx + F.x * 10; ly = ty + F.y * 10; lz = tz + F.z * 10; }
    else if (cn) {
      const k = clamp(cn.t / cn.dur, 0, 1), e = k * k * (3 - 2 * k);
      if (cn.kind === "intro") {
        // a sweep in over the region (past the landmark, under the Rift), down to your eyes
        const a0 = 0.85 + Math.PI * 0.12, a1 = this.yaw + Math.PI, R0 = 90, R1 = 0.01;
        let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        const a = a0 + da * e, R = lerp(R0, R1, e);
        px = H.x + Math.sin(a) * R; pz = H.z + Math.cos(a) * R; py = lerp(46, ey, e);
        const lk = Math.min(1, k * 1.5);
        lx = lerp(Math.sin(0.85) * 120, lx, lk); ly = lerp(24, ly, lk); lz = lerp(-Math.cos(0.85) * 120, lz, lk);
      } else if (cn.kind === "phase") {
        const up = Math.sin(k * Math.PI);
        px = lerp(px, H.x - F.x * 3, up); py = py + up * 9; pz = lerp(pz, H.z - F.z * 3, up);
        lx = lerp(lx, cn.x, up); ly = lerp(ly, 1, up); lz = lerp(lz, cn.z, up);
      } else if (cn.kind === "boss") {
        const b = this.legion.boss; const bx = b?.x ?? cn.x, bz = b?.z ?? cn.z, S = b?.def.scale ?? 3;
        const dx = H.x - bx, dz = H.z - bz, L = Math.hypot(dx, dz) || 1;
        const up = Math.sin(k * Math.PI);
        px = lerp(px, bx + dx / L * S * 3.2 + dz / L * 3, up); pz = lerp(pz, bz + dz / L * S * 3.2 - dx / L * 3, up); py = lerp(py, 1.2, up);
        lx = lerp(lx, bx, up); ly = lerp(ly, S * 1.9, up); lz = lerp(lz, bz, up);
      } else if (cn.kind === "kill") {
        const a = cn.a + k * 1.4, R = 6.5;
        const cx = cn.x + Math.sin(a) * R, cz = cn.z + Math.cos(a) * R, cy = 2.6 + k * 1.2;
        const back = clamp((k - 0.82) / 0.18, 0, 1);
        px = lerp(cx, px, back); py = lerp(cy, py, back); pz = lerp(cz, pz, back);
        lx = lerp(cn.x, lx, back); ly = lerp(1.2, ly, back); lz = lerp(cn.z, lz, back);
      } else if (cn.kind === "clear") {
        const a = cn.a + Math.PI + k * 2.2, R = 4 + k * 7;
        px = H.x + Math.sin(a) * R; pz = H.z + Math.cos(a) * R; py = 1.8 + k * 6; lx = H.x; ly = 1.3; lz = H.z;
      } else if (cn.kind === "down") {
        px = H.x + Math.sin(cn.a) * 2; pz = H.z + Math.cos(cn.a) * 2; py = 3 + e * 14; lx = H.x; ly = 0.5; lz = H.z;
      }
    }
    // third-person shots stay out of buildings and cover: lift the camera over anything it would sit inside
    if ((cn || this.mode === "attract") && !this.photoCam && this.field) for (const bx of this.field.boxes) if (px > bx.x0 - 0.6 && px < bx.x1 + 0.6 && pz > bx.z0 - 0.6 && pz < bx.z1 + 0.6 && py < bx.h + 0.8) py = bx.h + 1.2;
    const fpsNow = !cn && this.mode === "play" && !this.photoCam;
    const hl = fpsNow || this.camSnap ? 0 : 0.08;
    if (hl === 0) { this.camPos.set(px, py, pz); this.camLook.set(lx, ly, lz); this.camSnap = false; }
    else {
      this.camPos.set(damp(this.camPos.x, px, hl, dt), damp(this.camPos.y, py, hl, dt), damp(this.camPos.z, pz, hl, dt));
      this.camLook.set(damp(this.camLook.x, lx, hl, dt), damp(this.camLook.y, ly, hl, dt), damp(this.camLook.z, lz, hl, dt));
      if (this.photoCam || (cn && (cn.kind === "kill" || cn.kind === "intro"))) { this.camPos.set(px, py, pz); this.camLook.set(lx, ly, lz); }
    }
    const s = this.shake * (fpsNow ? 0.12 : 0.35);
    c.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    c.lookAt(this.camLook);
    if (fpsNow) c.rotateZ(-this.move.x * 0.018 * (1 - this.adsK) + Math.sin(this.bob * 0.5) * 0.004 * run);
    c.updateMatrixWorld();
    _fwd.set(0, 0, -1).applyQuaternion(c.quaternion); _right.set(1, 0, 0).applyQuaternion(c.quaternion); _up.set(0, 1, 0).applyQuaternion(c.quaternion);
    ear.x = c.position.x; ear.y = c.position.y; ear.z = c.position.z; ear.rx = _right.x; ear.rz = _right.z;
  }

  // ---------------------------------------------------------------- the 2D layer: numbers, hit markers, the radar, arrows
  private project(x: number, y: number, z: number, out: THREE.Vector3) { out.set(x, y, z).project(this.camera); return out.z < 1 && out.z > -1; }
  private drawOverlay() {
    const o = this.octx, W = this.w, Hh = this.h;
    o.clearRect(0, 0, W, Hh);
    if (this.mode === "attract") return;
    o.textAlign = "center"; o.textBaseline = "middle";
    for (const n of this.nums) {
      if (!n.alive) continue;
      n.t += 1 / 60; if (n.t > 0.9) { n.alive = false; continue; }
      if (!this.project(n.x, n.y + n.t * 1.4, n.z, _v1)) continue;
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * Hh, a = 1 - Math.max(0, n.t - 0.5) / 0.4;
      o.globalAlpha = a; o.font = `800 ${n.big ? 22 : 15}px var(--font-pixel, monospace)`;
      o.fillStyle = "rgba(0,0,0,0.6)"; o.fillText(n.text, sx + 2, sy + 2); o.fillStyle = n.color; o.fillText(n.text, sx, sy);
    }
    o.globalAlpha = 1;
    if (this.mode !== "play" || this.cine) return;
    if (this.hitMark > 0) {
      const cx = W / 2, cy = Hh / 2, r = 9 + (1 - this.hitMark) * 6;
      o.strokeStyle = this.hitHead ? `rgba(255,80,80,${this.hitMark})` : `rgba(255,255,255,${this.hitMark})`; o.lineWidth = 3;
      o.beginPath(); for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.moveTo(cx + ax * r, cy + ay * r); o.lineTo(cx + ax * (r + 7), cy + ay * (r + 7)); } o.stroke();
    }
    if (this.hurtT > 0) {
      const a = this.hurtDir, cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) * 0.3;
      o.strokeStyle = `rgba(255,40,40,${this.hurtT * 0.8})`; o.lineWidth = 10; o.beginPath(); o.arc(cx, cy, R, -Math.PI / 2 - a - 0.35, -Math.PI / 2 - a + 0.35); o.stroke();
    }
    this.obj.targets(_targets);
    let shown = 0;
    for (const t of _targets) {
      if (shown >= 3) break;
      const on = this.project(t.x, 2, t.z, _v1);
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * Hh;
      if (on && sx > 40 && sx < W - 40 && sy > 60 && sy < Hh - 60) {
        // a little diamond over the job with its distance
        const d = Math.round(Math.hypot(t.x - this.hero.x, t.z - this.hero.z));
        if (d > 6) { o.fillStyle = "rgba(124,255,138,0.9)"; o.font = "800 11px var(--font-pixel, monospace)"; o.fillText(`${d}m`, sx, sy - 16); }
        continue;
      }
      shown++;
      const a = Math.atan2(t.x - this.hero.x, t.z - this.hero.z) - this.yaw;
      const cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) * 0.4, ax = cx - Math.sin(a) * R, ay = cy - Math.cos(a) * R;
      o.save(); o.translate(ax, ay); o.rotate(-a); o.fillStyle = "rgba(124,255,138,0.92)"; o.strokeStyle = "rgba(0,0,0,0.6)"; o.lineWidth = 2;
      o.beginPath(); o.moveTo(0, -14); o.lineTo(10, 6); o.lineTo(0, 2); o.lineTo(-10, 6); o.closePath(); o.fill(); o.stroke(); o.restore();
    }
    const portrait = W / Hh < 0.8, R = this.touch ? 40 : 58, rx = W - R - 14, ry = (portrait ? 104 : this.touch ? 66 : 146) + R;
    o.save();
    o.beginPath(); o.arc(rx, ry, R, 0, Math.PI * 2); o.fillStyle = "rgba(10,14,22,0.58)"; o.fill(); o.strokeStyle = "rgba(124,255,138,0.45)"; o.lineWidth = 2; o.stroke(); o.clip();
    const sc = R / 34, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const plot = (x: number, z: number, r: number, col: string) => { const dx = x - this.hero.x, dz = z - this.hero.z; const px = -(dx * cy - dz * sy) * sc, pz = -(dx * sy + dz * cy) * sc; o.fillStyle = col; o.fillRect(rx + px - r, ry + pz - r, r * 2, r * 2); };
    for (const p of this.field!.portals) plot(p.x, p.z, 3, "#C84AFF");
    for (const m of this.legion.list) if (m.alive) plot(m.x, m.z, m.champ ? 3.5 : m.s > 1.4 ? 3 : 2, m.champ ? "#FFD23F" : m.under ? "#A07A50" : "#FF4A4A");
    if (this.legion.boss) plot(this.legion.boss.x, this.legion.boss.z, 6, "#FF3AD8");
    for (const t of _targets) plot(t.x, t.z, 4, "#7CFF4F");
    o.fillStyle = "#FFFFFF"; o.beginPath(); o.moveTo(rx, ry - 7); o.lineTo(rx + 5, ry + 5); o.lineTo(rx - 5, ry + 5); o.closePath(); o.fill();
    o.restore();
  }

  // ---------------------------------------------------------------- the HUD
  private emitHud() {
    const ph = this.phase, plan = this.plan, H = this.hero, w: World | null = this.field?.w ?? null;
    let prog = 0, count = "";
    if (ph) {
      const k = ph.kind;
      if (k === "waves" || k === "village") { prog = (this.wave - (this.toSpawn > 0 || this.legion.alive > 0 ? 1 : 0)) / Math.max(1, this.waves); count = `Wave ${Math.max(1, this.wave)}/${this.waves}`; }
      else if (k === "smash") { prog = this.phaseKills / ph.count; count = `${Math.min(this.phaseKills, ph.count)}/${ph.count}`; }
      else if (k === "champ") { prog = this.champsDone / ph.count; count = `${this.champsDone}/${ph.count}`; }
      else if (k === "boss") { const b = this.legion.boss; prog = b ? 1 - b.hp / b.maxHp : 1; count = "Boss"; }
      else { prog = this.obj.done / Math.max(1, this.obj.count); count = `${this.obj.done}/${this.obj.count}`; }
    }
    const b = this.legion.boss, e = this.champM && this.champM.alive ? this.champM : null, d = this.obj.defendInfo();
    const nade = NADES[this.nade], ab = ABILITIES[heroOf(this.heroId).ability], g = this.gun();
    this.onHud({
      mode: this.mode, stage: this.stage, title: plan.title, world: w?.name ?? "", accent: w?.accent ?? "#7CE84A",
      phase: this.phaseI, phases: plan.phases.length, phaseName: ph?.name ?? "", goal: ph?.goal ?? "", kind: ph?.kind ?? "waves", prog: clamp(prog, 0, 1), count,
      wave: this.wave, waves: this.waves, breakT: this.breakT,
      hp: Math.round(H.hp), maxHp: Math.round(H.maxHp), shield: this.shield, x2: this.x2,
      gems: this.gems, combo: this.combo, kills: this.stageKills, saved: this.field ? this.field.saved : 1, onBlight: !!this.field && this.field.blightAt(H.x, H.z) > 0.6 && this.mode === "play",
      slot: this.slot, slots: [GUNS[this.loadout[0]], GUNS[this.loadout[1]]].map((x) => ({ name: x.name, color: x.color })),
      power: this.power ? { name: GUNS[this.power.id].name, color: GUNS[this.power.id].color, t: this.power.t / POWER_TIME } : null,
      ammo: this.slot < 2 ? { mag: this.ammo[this.slot], max: g.mag, reload: this.reloadT > 0 ? 1 - this.reloadT / this.reloadDur : -1 } : null,
      nade: { id: this.nade, icon: nade.icon, name: nade.name, ready: 1 - this.nadeCd[this.nade] / (nade.cd * this.stats.nadeCd) },
      ability: { name: ab.name, icon: ab.icon, ready: this.abilityCd <= 0 ? 1 : 1 - this.abilityCd / (ab.cd * this.stats.abilityCd), active: this.storm > 0 || this.warpT > 0 || this.beam.t > 0 || this.sentry.t > 0 || this.keg.t > 0 },
      boss: b && b.move !== "intro" ? { name: b.name, hp: b.hp / b.maxHp } : null,
      champ: e ? { name: e.champ ?? "", hp: e.hp / e.maxHp } : null,
      obj: d,
      aimOn: this.aimOn, scope: g.zoom > 2 && this.adsK > 0.85 && this.fps(), ads: this.adsK > 0.5,
    });
  }
  progress() { return { stage: this.stage, phase: this.phaseI, wave: this.wave, done: this.phase?.kind === "smash" ? this.phaseKills : this.phase?.kind === "champ" ? this.champsDone : this.obj.done }; }

  dispose() {
    this.stop(); this.gov.dispose();
    this.field?.dispose(); this.legion.dispose(); this.obj.dispose(); this.fx.dispose(); this.blobs.dispose(); this.heroBatch?.dispose();
    for (const g of this.gunGeos.values()) g.dispose();
    for (const m of [...this.projMesh.values(), ...this.pickMesh.values()]) { m.lit.geometry.dispose(); m.glow.geometry.dispose(); m.lit.dispose(); m.glow.dispose(); }
    this.vmArmR.geometry.dispose(); this.vmArmL.geometry.dispose(); this.vmKnife.geometry.dispose(); this.vmFlash.geometry.dispose(); (this.vmFlash.material as THREE.Material).dispose();
    this.mats.lit.dispose(); this.mats.glow.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    const w = window as unknown as { __commando?: Game };
    if (w.__commando === this) delete w.__commando;
  }
}
const _c1 = new THREE.Color();
/** how high each gun's sights sit above its grip (model units) — aiming lines them up with the cross-hairs */
const SIGHT_Y: Partial<Record<GunId, number>> = { pebble: 0.07, buzz: 0.1, blockbuster: 0.06, cobble: 0.165, twins: 0.08, longshot: 0.14, drum: 0.2, pumpkin: 0.16, crystal: 0.2, frost: 0.2, lava: 0.12, thunder: 0.14, minigun: 0.22, bazooka: 0.22, star: 0.11, tnt: 0.24 };
