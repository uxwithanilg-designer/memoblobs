// Emberwood Nights — the 3D game. One survivor, one forest clearing with the campfire in the middle, the creatures of the
// night. By day you chop trees and carry the logs to the fire, find the lost cubs, burn the cult totems, grab the supply
// drops, light the watch-fires and run down the Ashen raiders on a quad, a dirt bike or the jeep; by night you hold the
// light — the creatures come for the fire and the dark outside its ring hurts. Built on the same engine as below:
// One hero, one walled arena, the horde. You move (stick / WASD), look and aim
// (drag / mouse), shoot (hold FIRE / click — or let it fire by itself when the sights are on a zombie), jump, throw a
// grenade and use your hero's ability, and you get each phase's job done: survive the waves, take down the body count,
// burn the nests, power the generators, rescue the survivors, grab the supplies, keep the van alive, light the beacons,
// hunt the elites — and on boss stages, beat the boss. Phases chain into the stage, the stage clears and the next one
// starts by itself with its own arena, sky, weather and band. Go down and you're back on your feet at the start of the
// wave you fell in. The camera sits over your shoulder and cuts to cinematic shots for a stage's arrival (a sweep in
// from the landmark), each phase, a boss's entrance, slow-motion kill cams and the stage-clear orbit.
// Everything is drawn instanced and nothing is allocated per frame.
import * as THREE from "three";
import { antialiasFor, autoQuality, FrameGovernor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { Arena, HALF } from "./arena";
import { Horde, rayS, type Ctx, type Zombie } from "./horde";
import { Objectives, type OCtx } from "./objectives";
import { Fx } from "./fx";
import { Blobs, RigBatch, newPose, poseAim, poseCheer, poseDie, poseJump, poseReset, poseRun } from "./rig";
import { gunGeo, heroParts } from "./models";
import { boostModel, coinModel, decoyModel, heartModel, powerCrateModel, projModel, turretModel, type Model } from "./objs";
import { stagePlan, type Phase, type PhaseKind, type StagePlan } from "./stages";
import { ABILITIES, GUNS, NADES, POWERS, POWER_TIME, heroOf, statsFor, type AbilityId, type ArmoryId, type Gun, type GunId, type HeroId, type Levels, type NadeId, type PowerId, type Stats } from "./gear";
import { ZOMBIES, type ZType } from "./zombies";
import { worldOf, type World } from "./worlds";
import { Ambience, ear, sfx, sfxAt, type StandSfx } from "./sound";
import { angleTo, clamp, damp, lerp, makeRng } from "./util";
import { Camp } from "./camp";
import { Forest, type Tree } from "./forest";
import { Garage, type Ride, type RideKind, type VCtx } from "./vehicles";
import { Vox } from "./vox";

export type Mode = "attract" | "intro" | "play" | "down" | "clear";
export interface Hud {
  mode: Mode; stage: number; title: string; world: string; accent: string;
  phase: number; phases: number; phaseName: string; goal: string; kind: PhaseKind; prog: number; count: string;
  wave: number; waves: number; breakT: number;
  hp: number; maxHp: number; shield: number; x2: number;
  coins: number; combo: number; kills: number;
  slot: number; slots: { name: string; color: string }[]; power: { name: string; color: string; t: number } | null;
  nade: { id: NadeId; icon: string; name: string; ready: number }; ability: { name: string; icon: string; ready: number; active: boolean };
  boss: { name: string; hp: number } | null; elite: { name: string; hp: number } | null; obj: { name: string; hp: number } | null;
  aimOn: boolean;
  fire: { fuel: number; safe: boolean; dark: boolean; out: boolean; near: boolean };
  night: number; nightNo: number; isNight: boolean;
  carry: number; carryMax: number; chopNear: boolean;
  ride: { name: string; icon: string } | null; riding: { name: string; hp: number; speed: number } | null;
}
export type GameEvent =
  | { k: "intro"; n: number; title: string; target: string; brief: string; world: string; concept: string; resume: boolean; next: boolean }
  | { k: "go" } | { k: "phase"; i: number; of: number; name: string; goal: string; kind: PhaseKind }
  | { k: "phaseClear"; i: number; of: number; name: string } | { k: "wave"; n: number; of: number } | { k: "waveClear"; n: number; of: number }
  | { k: "clear"; n: number; title: string; kills: number; coins: number; rescued: number; boss: boolean }
  | { k: "down"; reason: string } | { k: "respawn" } | { k: "boss"; name: string; title: string } | { k: "bossDown"; name: string }
  | { k: "elite"; name: string } | { k: "eliteDown"; name: string } | { k: "power"; name: string } | { k: "boost"; what: "nuke" | "x2" | "shield" }
  | { k: "heart"; hp: number } | { k: "ability"; name: string } | { k: "ready" } | { k: "toast"; text: string; color: string } | { k: "combo"; n: number }
  | { k: "progress"; stage: number; phase: number; wave: number; done: number } | { k: "hint"; text: string } | { k: "objLost"; name: string }
  | { k: "nightfall"; no: number } | { k: "dawn"; no: number } | { k: "fireOut"; night: boolean } | { k: "logs"; n: number; fuel: number }
  | { k: "raider"; name: string } | { k: "wreck"; name: string } | { k: "ride"; name: string; on: boolean } | { k: "felled" };
export interface GameOpts {
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void;
  hero: HeroId; levels: Levels; loadout: [ArmoryId, ArmoryId]; nade: NadeId; nades: NadeId[];
  autoFire: boolean; sens: number; cine: boolean; coins: number; touch: boolean;
}

type ProjKind = "nade" | "gl" | "rocket" | "plasma" | "doom" | "acid" | "boulder" | "bomblet";
interface Proj { alive: boolean; kind: ProjKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; dmg: number; splash: number; player: boolean; nade: NadeId; bounced: number; color: string }
type PickKind = "coin" | "heart" | "power" | "boost" | "log";
interface Pick { alive: boolean; kind: PickKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; amount: number; power: PowerId; boost: "nuke" | "x2" | "shield"; key: string }
interface Pool { alive: boolean; x: number; z: number; t: number; life: number; r: number; dps: number; acid: boolean }
interface Num { alive: boolean; x: number; y: number; z: number; text: string; color: string; t: number; big: boolean }
interface Cine { kind: "intro" | "phase" | "boss" | "kill" | "clear" | "down" | "night" | "dawn"; t: number; dur: number; x: number; y: number; z: number; a: number }

/** a log, for the ground and for the pile on your back */
function logModel(): Model { const v = new Vox(), g = new Vox(); v.box(-0.55, -0.16, -0.16, 0.55, 0.16, 0.16, "#7A5232", { ao: 0.2 }); v.box(-0.57, -0.13, -0.13, -0.53, 0.13, 0.13, "#C8A070"); v.box(0.53, -0.13, -0.13, 0.57, 0.13, 0.13, "#C8A070"); v.box(-0.2, 0.15, -0.1, 0.1, 0.19, 0.1, "#5A3A22"); return { lit: v.geometry(), glow: g.geometry() }; }
/** the survivor's axe */
function axeGeo(): THREE.BufferGeometry { const v = new Vox(); v.box(-0.04, -0.04, -0.05, 0.04, 0.04, 0.62, "#7A5232"); v.box(-0.03, -0.18, 0.46, 0.03, 0.04, 0.7, "#B8C0C8"); v.box(-0.035, -0.2, 0.44, 0.035, -0.16, 0.72, "#E8ECF0"); return v.geometry(); }

const HERO_S = 0.9;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _o = new THREE.Object3D();
const _hit = { z: null as Zombie | null, t: 0, head: false };
const _pose = newPose();
const _targets: { x: number; z: number }[] = [];
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(64, 1, 0.1, 1400);
  readonly q: Quality; readonly phone = isPhone();
  private gov: FrameGovernor; private overlay: HTMLCanvasElement; private octx: CanvasRenderingContext2D;
  private w = 1; private h = 1; private raf = 0; private running = false; private last = 0;
  private mats: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial };
  private shadows: boolean;
  arena: Arena | null = null; readonly horde: Horde; readonly obj: Objectives; readonly fx: Fx; private blobs: Blobs;
  private amb = new Ambience();
  private onHud: (h: Hud) => void; private onEvent: (e: GameEvent) => void;
  // the hero
  heroId: HeroId; private stats: Stats; private levels: Levels; private heroBatch: RigBatch | null = null;
  hero = { x: 0, y: 0, z: 8, vy: 0, yaw: Math.PI, hp: 600, maxHp: 600, ground: true, inv: 0, down: false, ph: 0, run: 0, recoil: 0, slamT: 0, dashT: 0, dashX: 0, dashZ: 0, land: 0 };
  private gunMesh: THREE.Mesh; private gunMesh2: THREE.Mesh; private gunGeos = new Map<string, THREE.BufferGeometry>();
  private muzzle = new THREE.Vector3(); private muzzle2 = new THREE.Vector3();
  // the camera
  yaw = Math.PI; pitch = 0.08; private camDist = 4.6; private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private shake = 0; private fovKick = 0;
  // input
  private move = { x: 0, y: 0 }; private fireHeld = false; private aimHeld = false; private sprint = false; private jumpQ = false;
  autoFire: boolean; sens: number; cineOn: boolean; private touch: boolean;
  // weapons and toys
  loadout: [ArmoryId, ArmoryId]; slot = 0; power: { id: PowerId; t: number } | null = null; private shotT = 0; private spin = 0; private firing = false; private beamOn = 0;
  nade: NadeId; nades: NadeId[]; private nadeCd: Record<NadeId, number> = { frag: 0, molotov: 0, cryo: 0, shock: 0, cluster: 0, vortex: 0 };
  private abilityCd = 0; private tesla = 0; private teslaT = 0; private shadowT = 0; private orbital = { t: 0, x: 0, z: 0 }; private ringT = -1; private turret = { t: 0, x: 0, z: 0, cd: 0, yaw: 0 }; private decoy = { t: 0, x: 0, z: 0 };
  private x2 = 0; private shield = 0;
  private aimZ: Zombie | null = null; private aimPt = new THREE.Vector3(); private aimOn = false; private hitMark = 0; private hitHead = false;
  private hurtDir = 0; private hurtT = 0;
  // the stage
  plan: StagePlan; stage = 1; mode: Mode = "attract"; private modeT = 0; private t = 0; private tScale = 1; private slowT = 0;
  phaseI = 0; private phase: Phase | null = null; wave = 0; private waves = 0; private breakT = 0; private toSpawn = 0; private spawnT = 0; private surgeT = 0;
  private phaseKills = 0; private stageKills = 0; private stageCoins = 0; private rescued = 0; private elitesDone = 0; private eliteZ: Zombie | null = null; private eliteT = 0; private phaseGap = 0;
  coins: number; private combo = 0; private comboT = 0; private kills = 0;
  private cine: Cine | null = null; private resumeDone = 0; private resumeWave = 0;
  private hudT = 0; private progT = 0;
  private rng = makeRng(1);
  // pools
  private projs: Proj[] = []; private picks: Pick[] = []; private pools: Pool[] = []; private nums: Num[] = [];
  private projMesh = new Map<string, { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh }>();
  private pickMesh = new Map<string, { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh }>();
  private turretMesh: THREE.Group; private decoyMesh: THREE.Group;
  private ctx: Ctx; private octxO: OCtx;
  /** a fixed camera for the key art: [x, y, z, look-at x, y, z] (null in play) */
  photoCam: number[] | null = null;
  /** play by itself (the menu backdrop and the clip recorder) */
  bot = false;
  // the camp, the trees and the rides
  readonly camp: Camp; readonly forest: Forest; readonly garage: Garage; private vctx: VCtx;
  night = 0; private nightTo = 0; carry = 0; carryMax = 6; private axeT = 0; private axeHold = false; private axeCd = 0; private darkT = 0; private raidT = 12; private darkHurt = false;
  private backLogs: THREE.InstancedMesh; private axeMesh: THREE.Mesh; private lastNight = 0; private logT = 0;

  constructor(host: HTMLElement, o: GameOpts) {
    this.q = (window as unknown as { __nightsQ?: Quality }).__nightsQ ?? autoQuality();
    this.onHud = o.onHud; this.onEvent = o.onEvent;
    this.heroId = o.hero; this.levels = o.levels; this.stats = statsFor(o.hero, o.levels);
    this.loadout = [...o.loadout]; this.nade = o.nade; this.nades = [...o.nades]; this.autoFire = o.autoFire; this.sens = o.sens; this.cineOn = o.cine; this.coins = o.coins; this.touch = o.touch;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.q), powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(pixelRatioFor(this.q));
    const fullPr = this.renderer.getPixelRatio();
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(fullPr * k); this.resize(this.w, this.h); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.98;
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
    this.blobs = new Blobs(160); this.scene.add(this.blobs.mesh);
    this.horde = new Horde(this.scene, this.mats.lit, this.phone, this.shadows && this.q === "high");
    this.obj = new Objectives(this.scene, this.mats, this.mats.lit);
    this.gunMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.gunMesh.matrixAutoUpdate = false; this.gunMesh.castShadow = this.shadows; this.gunMesh.frustumCulled = false;
    this.gunMesh2 = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.gunMesh2.matrixAutoUpdate = false; this.gunMesh2.frustumCulled = false;
    this.scene.add(this.gunMesh, this.gunMesh2);
    // pools and their instanced models
    for (let i = 0; i < 90; i++) this.projs.push({ alive: false, kind: "nade", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, dmg: 0, splash: 0, player: true, nade: "frag", bounced: 0, color: "#FFB060" });
    for (let i = 0; i < 140; i++) this.picks.push({ alive: false, kind: "coin", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, amount: 0, power: "minigun", boost: "x2", key: "coin" });
    for (let i = 0; i < 24; i++) this.pools.push({ alive: false, x: 0, z: 0, t: 0, life: 0, r: 0, dps: 0, acid: false });
    for (let i = 0; i < 48; i++) this.nums.push({ alive: false, x: 0, y: 0, z: 0, text: "", color: "#fff", t: 0, big: false });
    const inst = (m: Model, cap: number) => { const lit = new THREE.InstancedMesh(m.lit, this.mats.lit, cap), glow = new THREE.InstancedMesh(m.glow, this.mats.glow, cap); for (const x of [lit, glow]) { x.frustumCulled = false; x.count = 0; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(x); } return { lit, glow }; };
    for (const k of ["nade", "rocket", "plasma", "acid", "boulder"] as const) this.projMesh.set(k, inst(projModel(k), k === "boulder" ? 6 : 40));
    this.pickMesh.set("coin", inst(coinModel(), 90)); this.pickMesh.set("heart", inst(heartModel(), 16)); this.pickMesh.set("log", inst(logModel(), 60));
    for (const p of POWERS) this.pickMesh.set(`power:${p}`, inst(powerCrateModel(GUNS[p].color), 4));
    this.pickMesh.set("boost:nuke", inst(boostModel("#FF5A2A", "nuke"), 3)); this.pickMesh.set("boost:x2", inst(boostModel("#FFD23F", "x2"), 3)); this.pickMesh.set("boost:shield", inst(boostModel("#3AF0FF", "shield"), 3));
    const tm = turretModel(), dm = decoyModel();
    this.turretMesh = new THREE.Group(); this.turretMesh.add(new THREE.Mesh(tm.lit, this.mats.lit), new THREE.Mesh(tm.glow, this.mats.glow)); this.turretMesh.visible = false;
    this.decoyMesh = new THREE.Group(); this.decoyMesh.add(new THREE.Mesh(dm.lit, this.mats.lit), new THREE.Mesh(dm.glow, this.mats.glow)); this.decoyMesh.visible = false;
    this.scene.add(this.turretMesh, this.decoyMesh);
    this.camera.rotation.order = "YXZ";
    this.camp = new Camp(this.scene, this.mats);
    this.forest = new Forest(this.scene, this.mats.lit, this.shadows);
    this.garage = new Garage(this.scene, this.mats, this.shadows);
    this.backLogs = new THREE.InstancedMesh(logModel().lit, this.mats.lit, 10); this.backLogs.count = 0; this.backLogs.frustumCulled = false; this.backLogs.castShadow = this.shadows; this.scene.add(this.backLogs);
    this.axeMesh = new THREE.Mesh(axeGeo(), this.mats.lit); this.axeMesh.matrixAutoUpdate = false; this.axeMesh.frustumCulled = false; this.axeMesh.visible = false; this.scene.add(this.axeMesh);
    this.plan = stagePlan(1);
    this.setHero(this.heroId);
    // what the horde and the jobs need to know about the game
    // (plain fields, brought up to date at the start of every frame by syncCtx)
    this.ctx = {
      arena: null as unknown as Arena, fx: this.fx, plan: this.plan, attract: true, slow: 1, now: 0, hero: this.hero,
      hurtHero: (dmg, fx, fz, big) => this.hurtHero(dmg, fx, fz, big),
      obj: null,
      hurtObj: (dmg) => { if (this.obj.defend) this.obj.hurtObj(dmg, this.octxO); else this.camp.douse(dmg); },
      survivorNear: (x, z, r) => this.obj.survivorNear(x, z, r), hurtSurvivor: (x, z, dmg) => this.obj.hurtSurvivor(x, z, dmg, this.octxO),
      decoy: null,
      enemyShot: (kind, x, y, z, tx, tz, dmg) => this.enemyShot(kind, x, y, z, tx, tz, dmg),
      killed: (z, how) => this.killed(z, how), bossDown: () => this.bossDowned(), bossMinion: (type, x, z) => { this.spawnOne(type, x, z, true); },
    };
    this.octxO = {
      arena: null as unknown as Arena, fx: this.fx, plan: this.plan, now: 0, accent: "#FFD23F",
      hero: this.hero, zombiesNear: (x, z, r) => this.zombiesNear(x, z, r),
      spawnAt: (x, z, rise) => { if (this.horde.alive < this.maxAlive()) this.spawnOne(this.pickType(), x, z, rise); },
      toast: (text, color) => this.onEvent({ k: "toast", text, color }),
      objLost: () => this.objLost(),
    };
    this.vctx = {
      arena: null as unknown as Arena, fx: this.fx, now: 0, night: 0, hpK: 1, dmgK: 1, hero: this.hero, zombies: this.horde.list,
      ramZombie: (z, dmg, dx, dz) => { this.damageZombie(z, dmg, false, "melee", null, dx, dz); this.shake = Math.max(this.shake, 0.18); sfxAt("hit", z.x, 1, z.z, { gain: 0.8 }); },
      hurtHero: (dmg, fx, fz, big) => this.hurtHero(dmg, fx, fz, big),
      explode: (x, y, z, r, dmg, player) => this.explode(x, y, z, r, player ? dmg : Math.min(dmg, this.hero.maxHp * 0.22), "rocket", player, "#FF8A3A"),
      throwBomb: (x, y, z, tx, tz) => { const t = 1.1; this.addProj("nade", x, y, z, (tx - x) / t, (0.4 - y + 12 * t * t) / t, (tz - z) / t, 70 * this.plan.dmgK, 3.2, false, "molotov", "#FF8A3A"); sfxAt("throw", x, y, z, { gain: 0.8 }); },
      unload: (x, z, n) => { for (let i = 0; i < n; i++) if (this.horde.alive < this.maxAlive() + 4) this.spawnOne(this.pickType(), x + (this.rng() - 0.5) * 3, z + (this.rng() - 0.5) * 3); },
      raiderDown: (r) => this.raiderDown(r),
      rideWrecked: (r) => { const H = this.hero; H.x = r.x + 2; H.z = r.z; H.y = 0; this.arena?.collide(H, 0.42, true); this.hurtHero(H.maxHp * 0.15, r.x, r.z, true); this.onEvent({ k: "toast", text: `💥 Your ${r.spec.name} was wrecked — it'll be back at camp later`, color: "#FF8A3D" }); },
    };
    (window as unknown as { __nights?: Game }).__nights = this;
  }

  private syncCtx() {
    const c = this.ctx, o = this.octxO;
    if (this.arena) { c.arena = this.arena; o.arena = this.arena; o.accent = this.arena.w.accent; }
    c.plan = this.plan; o.plan = this.plan; c.now = this.t; o.now = this.t;
    c.attract = this.mode === "attract" || (this.bot && this.mode !== "play");
    c.slow = this.shadowT > 0 ? 0.35 : 1;
    c.obj = this.obj.objTarget() ?? (this.nightTo > 0.5 && this.camp.fuel > 0 && this.mode === "play" ? this.camp.target : null);
    const v = this.vctx; if (this.arena) v.arena = this.arena; v.now = this.t; v.night = this.night; v.hpK = this.plan.hpK; v.dmgK = this.plan.dmgK;
    c.decoy = this.decoy.t > 0 ? this.decoy : null;
  }

  // ---------------------------------------------------------------- setup
  setHero(id: HeroId) {
    this.heroId = id; this.stats = statsFor(id, this.levels);
    const hp = this.hero.hp / Math.max(1, this.hero.maxHp);
    this.hero.maxHp = this.stats.hp; this.hero.hp = Math.round(this.stats.hp * (this.mode === "play" ? hp : 1));
    this.heroBatch?.dispose();
    this.heroBatch = new RigBatch(heroParts(heroOf(id).look), 1, this.mats.lit, this.shadows); this.heroBatch.addTo(this.scene);
    this.abilityCd = Math.min(this.abilityCd, 4);
  }
  setLevels(l: Levels) { this.levels = l; this.stats = statsFor(this.heroId, l); this.hero.maxHp = this.stats.hp; this.hero.hp = Math.min(this.hero.hp, this.hero.maxHp); }
  setLoadout(l: [ArmoryId, ArmoryId]) { this.loadout = [...l]; if (this.slot < 2) this.slot = 0; }
  setNades(list: NadeId[], sel: NadeId) { this.nades = [...list]; this.nade = list.includes(sel) ? sel : list[0]; }
  setCoins(n: number) { this.coins = n; }
  private gun(): Gun { return this.power && this.slot === 2 ? GUNS[this.power.id] : GUNS[this.loadout[Math.min(1, this.slot)]]; }
  private gunGeo(id: GunId) { let g = this.gunGeos.get(id); if (!g) { g = gunGeo(id, GUNS[id].color); this.gunGeos.set(id, g); } return g; }

  /** load a stage: "attract" for the menu backdrop, "intro" to play it (optionally resuming a phase and wave) */
  load(n: number, mode: "attract" | "intro", o: { phase?: number; wave?: number; done?: number; next?: boolean } = {}) {
    this.stage = n; this.plan = stagePlan(n);
    const plan = this.plan;
    this.arena?.dispose();
    this.obj.clear(); this.horde.clear(); this.fx.clear();
    for (const p of this.projs) p.alive = false; for (const p of this.picks) p.alive = false; for (const p of this.pools) p.alive = false; for (const p of this.nums) p.alive = false;
    this.arena = new Arena(this.scene, plan, this.q, this.shadows, this.phone, this.mats);
    const skin = worldOf(plan.skin);
    this.horde.setWorld(skin, plan);
    // the camp, the trees and the rides
    const w0 = this.arena.w;
    this.camp.reset(mode === "attract" ? 80 : 72, 100);
    this.arena.addBox({ x0: -0.55, z0: -0.55, x1: 0.55, z1: 0.55, h: 1.1, soft: true });
    const rides: RideKind[] = n >= 8 ? ["quad", "bike", "jeep"] : n >= 3 ? ["quad", "bike"] : ["quad"];
    this.garage.park(rides);
    const avoid = [{ x: 0, z: 0, r: 12 }, ...this.arena.spots.map((s) => ({ x: s.x, z: s.z, r: 4.6 })), ...this.garage.rides.map((r) => ({ x: r.x, z: r.z, r: 3.2 }))];
    this.forest.plant(this.arena, makeRng(plan.seed ^ 0x77aa11), w0.trees, w0.leaf, 30 + Math.round(plan.d * 10), avoid);
    this.carry = 0; this.axeT = 0; this.axeHold = false; this.raidT = 10;
    const ph0 = plan.phases[Math.min(o.phase ?? 0, plan.phases.length - 1)];
    this.night = this.nightTo = mode === "attract" ? 0.92 : ph0.night ? 1 : 0;
    this.lastNight = ph0.night ? ph0.nightNo : 0;
    this.arena.setNight(this.night);
    this.syncCtx();
    this.amb.set(this.arena.w.ambient);
    this.rng = makeRng(plan.seed ^ 0x1234567);
    Object.assign(this.hero, { x: 0, y: 0, z: 4.5, vy: 0, yaw: Math.PI, hp: this.stats.hp, maxHp: this.stats.hp, ground: true, inv: 0, down: false, recoil: 0, slamT: 0, dashT: 0 });
    this.yaw = Math.PI; this.pitch = 0.08;
    this.power = null; this.slot = 0; this.x2 = 0; this.shield = 0; this.tesla = 0; this.shadowT = 0; this.orbital.t = 0; this.turret.t = 0; this.decoy.t = 0; this.ringT = -1; this.abilityCd = 3;
    this.phaseI = Math.min(o.phase ?? 0, plan.phases.length - 1); this.resumeWave = o.wave ?? 0; this.resumeDone = o.done ?? 0;
    this.stageKills = 0; this.stageCoins = 0; this.rescued = 0; this.combo = 0; this.phase = null; this.wave = 0;
    this.mode = mode; this.modeT = 0; this.tScale = 1; this.slowT = 0;
    if (mode === "attract") { this.cine = null; this.bot = true; return; }
    this.bot = false;
    this.cine = { kind: "intro", t: 0, dur: this.cineOn ? 5.2 : 2.6, x: 0, y: 0, z: 0, a: 0 };
    sfx("stageStart", { delay: 0.3 });
    this.onEvent({ k: "intro", n, title: plan.title, target: plan.target, brief: plan.brief, world: this.arena.w.name, concept: plan.concept, resume: this.phaseI > 0 || this.resumeWave > 0, next: !!o.next });
  }
  skipIntro() { if (this.cine?.kind === "intro") this.cine.t = this.cine.dur; }
  private go() {
    this.mode = "play"; this.modeT = 0; this.cine = null;
    this.onEvent({ k: "go" }); sfx("go");
    this.startPhase(this.phaseI, this.resumeDone, this.resumeWave);
  }
  private startPhase(i: number, done: number, wave: number) {
    const ph = this.plan.phases[i]; this.phaseI = i; this.phase = ph;
    const wasNight = this.nightTo > 0.5;
    this.nightTo = ph.night ? 1 : 0;
    if (ph.night && !wasNight) {
      this.lastNight = ph.nightNo;
      sfx("nightfall"); this.onEvent({ k: "nightfall", no: ph.nightNo });
      if (this.camp.fuel < 45) this.onEvent({ k: "toast", text: "🔥 The fire is low — bring logs before it goes out!", color: "#FFB04A" });
    } else if (!ph.night && wasNight) {
      sfx("dawn"); this.onEvent({ k: "dawn", no: this.lastNight });
      this.forest.regrow(this.arena!, this.rng, Math.round(this.forest.trees.length * 0.7), this.hero.x, this.hero.z);
      for (const r of this.garage.raiders) if (r.alive) { r.alive = false; r.burn = 0.01; }
    }
    this.obj.setup(ph, this.plan, this.arena!, done, this.arena!.w.accent, this.plan.seed + i * 977);
    this.phaseKills = ph.kind === "purge" ? Math.min(done, ph.count - 1) : 0; this.elitesDone = ph.kind === "elite" ? Math.min(done, ph.count - 1) : 0; this.eliteZ = null; this.eliteT = 3;
    this.waves = ph.kind === "hold" || ph.kind === "defend" ? ph.count : 0; this.wave = clamp(wave - 1, 0, Math.max(0, this.waves - 1));
    this.breakT = 3.5; this.toSpawn = 0; this.spawnT = 1; this.surgeT = 30; this.phaseGap = 0;
    this.onEvent({ k: "phase", i, of: this.plan.phases.length, name: ph.name, goal: ph.goal, kind: ph.kind });
    this.saveProgress();
    if (ph.kind === "boss") {
      const g = this.farGate();
      const b = this.horde.spawnBoss(this.arena!.w, this.plan, g.x + g.nx * 6, g.z + g.nz * 6);
      this.cine = { kind: "boss", t: 0, dur: this.cineOn ? 3.6 : 1.2, x: b.x, y: 0, z: b.z, a: 0 };
      sfx("bossIntro"); sfxAt("bossRoar", b.x, 4, b.z, { gain: 1.2, far: 200 });
      this.onEvent({ k: "boss", name: b.name, title: this.arena!.w.boss.title });
    } else if (this.cineOn && i > 0 && ph.night !== wasNight) {
      this.cine = { kind: ph.night ? "night" : "dawn", t: 0, dur: 3.4, x: 0, y: 0, z: 0, a: this.yaw };
    } else if (this.cineOn && i > 0) {
      this.obj.targets(_targets);
      const tg = _targets[0];
      this.cine = { kind: "phase", t: 0, dur: 1.8, x: tg ? tg.x : this.hero.x, y: 0, z: tg ? tg.z : this.hero.z, a: this.yaw };
    }
  }
  private farGate() { const gs = this.arena!.gates; let best = gs[0], bd = -1; for (const g of gs) { const d = Math.hypot(g.x - this.hero.x, g.z - this.hero.z); if (d > bd) { bd = d; best = g; } } return best; }
  private saveProgress() {
    if (this.mode !== "play" || !this.phase) return;
    const k = this.phase.kind;
    const done = k === "purge" ? this.phaseKills : k === "elite" ? this.elitesDone : k === "hold" || k === "defend" || k === "boss" ? 0 : this.obj.done;
    this.onEvent({ k: "progress", stage: this.stage, phase: this.phaseI, wave: this.wave, done });
  }

  // ---------------------------------------------------------------- input
  setMove(x: number, y: number) { this.move.x = clamp(x, -1, 1); this.move.y = clamp(y, -1, 1); }
  look(dx: number, dy: number) {
    if (this.cine && this.cine.kind !== "kill") return;
    const k = this.aimHeld ? 0.55 : 1;
    this.yaw -= dx * 0.0034 * this.sens * k; this.pitch = clamp(this.pitch - dy * 0.0028 * this.sens * k, -0.62, 0.9);
  }
  setFire(on: boolean) { this.fireHeld = on; }
  /** hold to swing the axe: chops the tree in front of you, or hits whatever creature is close */
  chop(on: boolean) { this.axeHold = on; if (on && this.axeCd <= 0) this.swingAxe(); }
  /** get on the ride next to you, or off the one you're on */
  ride() {
    if (this.mode !== "play" && !this.bot) return;
    const H = this.hero;
    if (H.down) return;
    if (this.garage.riding) {
      const r = this.garage.exit();
      if (r) { H.x = r.x + Math.cos(r.yaw) * (r.spec.r + 0.9); H.z = r.z - Math.sin(r.yaw) * (r.spec.r + 0.9); H.y = 0; H.ground = true; this.arena?.collide(H, 0.42, true); this.onEvent({ k: "ride", name: r.spec.name, on: false }); }
      return;
    }
    const r = this.garage.near(H.x, H.z);
    if (r) { this.garage.enter(r); this.yaw = r.yaw; this.onEvent({ k: "ride", name: r.spec.name, on: true }); }
  }
  setAim(on: boolean) { this.aimHeld = on; }
  setSprint(on: boolean) { this.sprint = on; }
  jump() { this.jumpQ = true; }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setSens(v: number) { this.sens = v; }
  setCine(on: boolean) { this.cineOn = on; }
  selectSlot(i: number) { if (i === 2 && !this.power) return; if (i !== this.slot) { this.slot = i; sfx("swap"); this.shotT = Math.max(this.shotT, 0.12); } }
  swap() { const n = this.power ? 3 : 2; this.selectSlot((this.slot + 1) % n); }
  nextNade() { if (this.nades.length < 2) return; this.nade = this.nades[(this.nades.indexOf(this.nade) + 1) % this.nades.length]; sfx("equip", { gain: 0.6 }); return this.nade; }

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
    this.camera.aspect = this.w / this.h; this.updateFov();
    const pr = Math.min(2, window.devicePixelRatio || 1);
    this.overlay.width = Math.round(this.w * pr); this.overlay.height = Math.round(this.h * pr);
    this.octx.setTransform(pr, 0, 0, pr, 0, 0);
  }
  private updateFov() {
    const a = this.camera.aspect, base = a < 0.8 ? 76 : a < 1.2 ? 70 : 62;
    this.camera.fov = base * (this.aimHeld ? 0.72 : 1) + this.fovKick;
    this.camDist = a < 0.8 ? 6.2 : 5.4;
    this.camera.updateProjectionMatrix();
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
    const a = this.arena; if (!a) return;
    this.syncCtx();
    a.update(dtReal, this.t, this.camera.position);
    this.amb.update(dtReal);
    const playing = this.mode === "play" && !this.cine;
    if (this.cine) {
      this.cine.t += this.cine.kind === "kill" ? dtReal : dtReal;
      if (this.cine.t >= this.cine.dur) {
        const k = this.cine.kind; this.cine = null;
        if (k === "intro") this.go();
        else if (k === "clear") this.nextStage();
        else if (k === "down") this.respawn();
        else if (k === "boss") { if (this.horde.boss) { this.horde.boss.move = "walk"; this.horde.boss.t = 0; } }
      }
    }
    if (this.mode === "attract" || this.bot) this.botThink(dt);
    this.updateHero(dt, playing || this.mode === "attract" || (this.bot && this.mode === "play"));
    this.updateWeapons(dt, playing || this.mode === "attract");
    this.updateAbility(dt);
    if (this.mode === "play" && !this.hero.down && (!this.cine || this.cine.kind === "kill" || this.cine.kind === "phase")) this.spawner(dt);
    if (this.mode === "attract") this.attractSpawner(dt);
    this.horde.update(dt, this.ctx);
    this.obj.update(dt, this.octxO);
    this.updateCamp(dt);
    if (this.mode === "play" && !this.cine && !this.hero.down) this.raidSpawner(dt);
    this.garage.update(dt, this.vctx);
    this.updateProjs(dt); this.updatePicks(dt); this.updatePools(dt);
    if (this.mode === "play" && this.phase && !this.hero.down) this.checkPhase(dt);
    // timers
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    this.x2 = Math.max(0, this.x2 - dt); this.shield = Math.max(0, this.shield - dt); this.hitMark = Math.max(0, this.hitMark - dtReal * 4); this.hurtT = Math.max(0, this.hurtT - dtReal);
    if (this.power) { this.power.t -= dt; if (this.power.t <= 0) { this.power = null; if (this.slot === 2) this.slot = 0; this.onEvent({ k: "toast", text: "Power weapon used up", color: "#B98AFF" }); } }
    for (const n of this.nades) this.nadeCd[n] = Math.max(0, this.nadeCd[n] - dt);
    if (this.abilityCd > 0) { this.abilityCd -= dt; if (this.abilityCd <= 0 && this.mode === "play") { sfx("ready"); this.onEvent({ k: "ready" }); } }
    if (this.stats.regen && this.mode === "play" && !this.hero.down) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.maxHp * this.stats.regen * dt);
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    this.progT -= dtReal; if (this.progT <= 0) { this.progT = 6; this.saveProgress(); }
  }

  // ---------------------------------------------------------------- the hero
  private updateHero(dt: number, canAct: boolean) {
    const H = this.hero, a = this.arena!;
    H.inv = Math.max(0, H.inv - dt); H.recoil = damp(H.recoil, 0, 0.06, dt); H.land = Math.max(0, H.land - dt * 3);
    if (H.down) return;
    const ride = this.garage.riding;
    if (ride) {
      this.garage.input.throttle = canAct ? this.move.y : 0; this.garage.input.steer = canAct ? this.move.x : 0;
      this.garage.seat(ride, H); H.yaw = ride.yaw; H.ground = true; H.vy = 0; H.run = 0; this.jumpQ = false;
      if (Math.abs(ride.speed) > 2 && !this.aimHeld && !(this.fireHeld && this.touch === false)) this.yaw += angleTo(this.yaw, ride.yaw + (ride.speed < 0 ? 0 : 0)) * Math.min(1, dt * 2.4);
      return;
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    let mx = this.move.x, my = this.move.y;
    if (!canAct) { mx = 0; my = 0; }
    const L = Math.hypot(mx, my); if (L > 1) { mx /= L; my /= L; }
    const firing = this.firing;
    const sp = this.stats.speed * (this.sprint && !firing && my > 0.3 ? 1.38 : 1) * (this.aimHeld ? 0.62 : 1) * (firing ? 0.86 : 1);
    let vx = (fx * my + rx * mx) * sp, vz = (fz * my + rz * mx) * sp;
    if (H.dashT > 0) { H.dashT -= dt; vx = H.dashX * 46; vz = H.dashZ * 46; H.inv = 0.15; }
    H.x += vx * dt; H.z += vz * dt;
    a.collide(H, 0.42, true, H.y);
    // jump, gravity and the slam
    const grav = 24 * a.gravity;
    if (this.jumpQ && H.ground && canAct) { H.vy = this.stats.jump; H.ground = false; sfx("jump"); }
    this.jumpQ = false;
    if (!H.ground) { H.vy -= grav * dt; H.y += H.vy * dt; if (H.y <= 0) { H.y = 0; H.ground = true; if (H.vy < -6) { sfx("land"); H.land = 1; } H.vy = 0; if (H.slamT > 0) this.slamDown(); } }
    // the body faces where you aim
    H.yaw += angleTo(H.yaw, this.yaw) * Math.min(1, dt * 14);
    const spd = Math.hypot(vx, vz);
    H.run = damp(H.run, Math.min(1, spd / 6), 0.08, dt);
    const prev = H.ph; H.ph += dt * (4 + spd * 1.1);
    if (H.ground && spd > 1 && Math.floor(prev / Math.PI) !== Math.floor(H.ph / Math.PI)) sfx("step", { rate: 0.9 + Math.random() * 0.2, gain: 0.8 });
    // auto-aim magnet (touch, auto-fire): ease the view onto the zombie in the sights
    if (canAct && this.aimZ && (this.touch || this.bot) && (this.fireHeld || this.autoFire)) {
      const z = this.aimZ, want = Math.atan2(z.x - H.x, z.z - H.z);
      this.yaw += angleTo(this.yaw, want) * Math.min(1, dt * (this.bot ? 6 : 1.6));
    }
  }
  private hurtHero(dmg: number, fx: number, fz: number, big: boolean) {
    const H = this.hero;
    if (H.down || this.mode !== "play" || this.bot || H.inv > 0 || this.cine?.kind === "intro") return;
    if (this.shield > 0) { this.fx.spark(H.x, 1.4, H.z, 6, "#3AF0FF", 4); return; }
    const ride = this.garage.riding;
    if (ride) { this.garage.hurt(ride, dmg * 0.7, this.vctx); dmg *= 0.35; if (H.hp - dmg > 0 && !this.garage.riding) return; }
    H.hp -= dmg; H.inv = big ? 0.45 : 0.2;
    this.shake = Math.max(this.shake, big ? 0.5 : 0.22);
    this.hurtDir = Math.atan2(fx - H.x, fz - H.z) - this.yaw; this.hurtT = 1;
    sfx(big ? "hurtBig" : "hurt", { gain: big ? 1 : 0.7, rate: 0.95 + Math.random() * 0.1 });
    this.fx.chunks(H.x, 1.3, H.z, 4, "#C83A3A", 3, 0.08);
    if (H.hp <= 0) { H.hp = 0; this.heroDown("The night got you."); }
  }
  private heroDown(reason: string) {
    const H = this.hero; if (H.down) return;
    if (this.garage.riding) this.garage.exit();
    H.down = true; this.fireHeld = false;
    sfx("down"); this.slowT = 0.8;
    this.cine = { kind: "down", t: 0, dur: 2.8, x: H.x, y: 0, z: H.z, a: this.yaw };
    this.onEvent({ k: "down", reason });
  }
  private respawn() {
    const H = this.hero;
    Object.assign(H, { x: 0, y: 0, z: 4, vy: 0, hp: H.maxHp, down: false, inv: 2.5, ground: true });
    if (this.camp.fuel < 25) this.camp.reset(Math.max(this.camp.fuel, 40), this.camp.max);
    this.yaw = Math.PI; this.pitch = 0.08;
    // clear the arena of the dead, give back the wave you fell in
    for (const z of this.horde.list) if (z.alive) { z.alive = false; z.dead = true; z.t = 3; }
    this.horde.alive = 0;
    if (this.eliteZ) { this.eliteZ = null; this.eliteT = 4; }
    for (const p of this.projs) if (!p.player) p.alive = false;
    const ph = this.phase;
    if (ph && (ph.kind === "hold" || ph.kind === "defend")) { this.toSpawn = 0; this.breakT = 3; }
    for (const s of this.obj.cages) if (s.state === "follow") { s.state = "locked"; s.open = 0; s.sx = s.x; s.sz = s.z; }
    const b = this.horde.boss; if (b && b.dead <= 0) b.hp = Math.min(b.maxHp, b.hp + (b.maxHp - b.hp) * 0.5);
    this.shield = 3;
    sfx("respawn"); this.onEvent({ k: "respawn" });
  }
  private objLost() {
    const name = this.phase?.obj === "bus" ? "Evac Bus" : this.phase?.obj === "barricade" ? "Barricade" : "The campfire";
    this.onEvent({ k: "objLost", name });
    // start the phase over
    for (const z of this.horde.list) if (z.alive) { z.alive = false; z.dead = true; z.t = 3; }
    this.horde.alive = 0;
    this.obj.removeDefendBox(this.arena!);
    this.startPhase(this.phaseI, 0, 0);
  }

  // ---------------------------------------------------------------- aiming and shooting
  private camRay(out: THREE.Vector3) { return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  /** what's in the sights (with aim assist) — sets aimZ and aimPt */
  private findAim() {
    const c = this.camera.position, F = this.camRay(_v1), H = this.hero;
    const o = _v2.copy(c).addScaledVector(F, this.camDist * 0.85);
    const range = this.gun().range;
    const block = this.arena!.rayBlock(o.x, o.y, o.z, F.x, F.y, F.z, range);
    let z = this.horde.raycast(o.x, o.y, o.z, F.x, F.y, F.z, block, null, _hit);
    let t = z ? _hit.t : block;
    this.aimPt.copy(o).addScaledVector(F, t);
    // assist: the zombie nearest the cross-hairs inside a small cone (bigger on touch)
    if (!z) {
      const cone = this.touch || this.bot ? 0.16 : this.autoFire ? 0.07 : 0.035;
      let best: Zombie | null = null, bestA = cone;
      for (const q of this.horde.list) {
        if (!q.alive) continue;
        const dx = q.x - H.x, dz = q.z - H.z, d = Math.hypot(dx, dz); if (d > range || d < 0.5) continue;
        const ty = q.y + (q.type === "crawler" ? 0.5 : 1.3) * q.s;
        _v3.set(q.x - o.x, ty - o.y, q.z - o.z); const L = _v3.length();
        const ang = Math.acos(clamp(_v3.dot(F) / L, -1, 1)) * (0.7 + 0.3 * Math.min(1, d / 18));
        if (ang < bestA && this.arena!.rayBlock(o.x, o.y, o.z, _v3.x / L, _v3.y / L, _v3.z / L, L) >= L - 0.5) { bestA = ang; best = q; }
      }
      if (best) { z = best; this.aimPt.set(best.x, best.y + (best.type === "crawler" ? 0.5 : 1.3) * best.s, best.z); t = this.aimPt.distanceTo(o); }
    }
    this.aimZ = z; this.aimOn = !!z || !!this.garage.ray(o.x, o.y, o.z, F.x, F.y, F.z, range) || (this.horde.boss !== null && this.horde.rayBoss(o.x, o.y, o.z, F.x, F.y, F.z, range) > 0) || !!this.obj.rayNest(o.x, o.y, o.z, F.x, F.y, F.z, range);
  }
  private updateWeapons(dt: number, canAct: boolean) {
    const H = this.hero;
    this.shotT -= dt;
    if (H.down || !canAct) { this.firing = false; this.spin = Math.max(0, this.spin - dt * 2); return; }
    this.findAim();
    const g = this.gun();
    const want = this.fireHeld || ((this.autoFire || this.bot) && this.aimOn);
    this.firing = want;
    if (g.id === "minigun") { this.spin = clamp(this.spin + (want ? dt * 2.5 : -dt * 1.5), 0, 1); if (this.spin < 0.5) return; }
    if (!want) { this.beamOn = 0; return; }
    const rate = g.rate * this.stats.rate * (this.shadowT > 0 ? 1.3 : 1);
    let n = 0;
    while (this.shotT <= 0 && n < 4) { this.shoot(g); this.shotT += 1 / rate; n++; }
    if (this.shotT < -0.1) this.shotT = 0;
  }
  private shoot(g: Gun) {
    const H = this.hero, m = this.muzzle;
    H.recoil = Math.min(1, H.recoil + g.kick * 0.35);
    this.shake = Math.max(this.shake, g.kick * 0.05); this.fovKick = Math.min(5, this.fovKick + g.kick * 0.6);
    const snd: StandSfx = g.kind === "pistol" ? "pistol" : g.id === "rattler" ? "smg" : g.kind === "shotgun" ? "shotgun" : g.kind === "rifle" ? "rifle" : g.id === "twins" ? "twins" : g.kind === "lmg" ? "lmg" : g.id === "thumper" ? "launcher" : g.kind === "arc" ? "arc" : g.id === "frost" ? "frost" : g.kind === "flame" ? "flame" : g.kind === "rail" ? "rail" : g.id === "plasma" ? "plasma" : g.id === "minigun" ? "minigun" : g.id === "rocket" ? "rocket" : g.id === "laser" ? "laser" : "doom";
    const beam = g.kind === "beam" || g.kind === "flame";
    if (!beam || Math.random() < 0.25) sfx(snd, { rate: 0.94 + Math.random() * 0.12, gain: beam ? 0.7 : 1 });
    if (g.kind !== "beam") this.fx.muzzle(m.x, m.y, m.z, g.color, g.kind === "shotgun" || g.kind === "launcher" ? 0.4 : 0.24);
    if (g.dual) this.fx.muzzle(this.muzzle2.x, this.muzzle2.y, this.muzzle2.z, g.color, 0.2);
    const dmgK = this.stats.dmg * (this.x2 > 0 ? 2 : 1);
    const F = _v1.copy(this.aimPt).sub(m).normalize();
    // projectiles
    if (g.proj > 0) {
      const kind: ProjKind = g.id === "thumper" ? "gl" : g.id === "plasma" ? "plasma" : g.id === "doom" ? "doom" : "rocket";
      const arc = kind === "gl" ? 0.12 : 0;
      this.addProj(kind, m.x, m.y, m.z, F.x * g.proj, F.y * g.proj + arc * g.proj, F.z * g.proj, g.dmg * dmgK, g.splash, true, "frag", g.color);
      return;
    }
    // the flamer: a cone of fire
    if (g.kind === "flame") {
      for (let i = 0; i < 2; i++) this.fx.flame(m.x + F.x * (1 + Math.random() * 3), m.y + F.y * 2, m.z + F.z * (1 + Math.random() * 3), 0.6, F.x * 9 + (Math.random() - 0.5) * 3, F.z * 9 + (Math.random() - 0.5) * 3);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      for (const z of this.horde.list) {
        if (!z.alive) continue;
        const dx = z.x - H.x, dz = z.z - H.z, d = Math.hypot(dx, dz);
        if (d > g.range || (dx * fx + dz * fz) / (d || 1) < 0.86) continue;
        this.damageZombie(z, g.dmg * dmgK, false, "burn", g, dx / (d || 1), dz / (d || 1));
      }
      const b = this.horde.boss; if (b && Math.hypot(b.x - H.x, b.z - H.z) < g.range + 2) this.horde.damageBoss(g.dmg * dmgK * 0.6, this.ctx);
      this.obj.blastNests(H.x + fx * 6, H.z + fz * 6, 4, g.dmg * dmgK * 0.5, this.octxO);
      return;
    }
    // hitscan: pellets with spread, pierce
    const spreadK = this.aimHeld ? 0.45 : 1;
    for (let p = 0; p < g.pellets; p++) {
      const s = g.spread * spreadK;
      _v2.set(F.x + (Math.random() - 0.5) * s * 2, F.y + (Math.random() - 0.5) * s * 2, F.z + (Math.random() - 0.5) * s * 2).normalize();
      this.trace(m, _v2, g, dmgK, g.pierce);
    }
  }
  private trace(from: THREE.Vector3, dir: THREE.Vector3, g: Gun, dmgK: number, pierce: number) {
    const block = this.arena!.rayBlock(from.x, from.y, from.z, dir.x, dir.y, dir.z, g.range);
    let end = block, skip: Zombie | null = null, left = pierce + 1, ox = from.x, oy = from.y, oz = from.z, used = 0;
    // the boss and nests
    const bt = this.horde.rayBoss(from.x, from.y, from.z, dir.x, dir.y, dir.z, block);
    const nest = this.obj.rayNest(from.x, from.y, from.z, dir.x, dir.y, dir.z, block);
    const rv = this.garage.ray(from.x, from.y, from.z, dir.x, dir.y, dir.z, block);
    while (left > 0) {
      const z = this.horde.raycast(ox, oy, oz, dir.x, dir.y, dir.z, end - used, skip, _hit);
      const tz = z ? used + _hit.t : Infinity;
      if (rv && rv.t < tz && rv.t <= end) { this.garage.hurt(rv.r, g.dmg * dmgK * 0.9, this.vctx); this.hitMark = 1; this.hitHead = false; end = rv.t; if (Math.random() < 0.25) sfxAt("cover", from.x + dir.x * rv.t, 1, from.z + dir.z * rv.t, { gain: 0.6 }); break; }
      if (bt > 0 && bt < tz && bt <= end) { this.horde.damageBoss(g.dmg * dmgK * (Math.random() < this.stats.crit ? 2 : 1), this.ctx); this.hitMark = 1; this.hitHead = false; end = bt; this.fx.goo(from.x + dir.x * bt, from.y + dir.y * bt, from.z + dir.z * bt, 3, this.horde.boss?.skin ?? "#8A3A6A", "#3A2A2A", 2.5, 0, 0, false); if (Math.random() < 0.12) this.num(from.x + dir.x * bt, from.y + dir.y * bt + 0.5, from.z + dir.z * bt, Math.round(g.dmg * dmgK), "#FFD23F", false); if (Math.random() < 0.3) sfx("hit", { gain: 0.5 }); break; }
      if (nest && !z) { const nt = rayS(from.x, from.y, from.z, dir.x, dir.y, dir.z, nest.x, 1.5, nest.z, 2.1); if (nt > 0 && nt < end) { this.obj.hitNest(nest, g.dmg * dmgK, this.octxO); this.hitMark = 1; end = nt; this.fx.chunks(from.x + dir.x * nt, from.y + dir.y * nt, from.z + dir.z * nt, 3, "#7A3A4A", 3, 0.1); break; } }
      if (!z) break;
      const px = ox + dir.x * _hit.t, py = oy + dir.y * _hit.t, pz = oz + dir.z * _hit.t;
      const killed = this.damageZombie(z, g.dmg * dmgK, _hit.head, g.effect === "burn" ? "burn" : "shot", g, dir.x, dir.z);
      this.fx.goo(px, py, pz, 3, z.skin, z.cloth, 2.2, dir.x, dir.z, false);
      if (g.kind === "arc" && g.chain) this.chain(z, g, dmgK, g.chain);
      used += _hit.t; ox = px; oy = py; oz = pz; skip = z; left--;
      if (left <= 0) { end = used; break; }
      void killed;
    }
    const ex = from.x + dir.x * end, ey = from.y + dir.y * end, ez = from.z + dir.z * end;
    if (end >= block - 0.01 && block < g.range) { this.fx.spark(ex, ey, ez, 4, "#FFD27A", 4); if (Math.random() < 0.3) sfxAt("cover", ex, ey, ez, { gain: 0.6 }); }
    if (g.kind === "arc") this.fx.arc(from.x, from.y, from.z, ex, ey, ez, g.color, 0.08);
    else if (g.kind === "beam") this.fx.tracer(from.x, from.y, from.z, ex, ey, ez, g.color, g.id === "laser" ? 0.16 : 0.1, 0.06);
    else if (g.kind === "rail") { this.fx.tracer(from.x, from.y, from.z, ex, ey, ez, g.color, 0.22, 0.45); this.fx.tracer(from.x, from.y, from.z, ex, ey, ez, "#FFFFFF", 0.06, 0.3); }
    else this.fx.tracer(from.x, from.y, from.z, ex, ey, ez, g.color, g.kind === "lmg" || g.kind === "heavy" ? 0.06 : 0.045, 0.06);
  }
  private chain(from: Zombie, g: Gun, dmgK: number, n: number) {
    let cur = from;
    const hitIds = new Set<number>([from.id]);
    for (let i = 0; i < n; i++) {
      let best: Zombie | null = null, bd = 6.5;
      for (const z of this.horde.list) { if (!z.alive || hitIds.has(z.id)) continue; const d = Math.hypot(z.x - cur.x, z.z - cur.z); if (d < bd) { bd = d; best = z; } }
      if (!best) break;
      this.fx.arc(cur.x, cur.y + 1.3 * cur.s, cur.z, best.x, best.y + 1.3 * best.s, best.z, g.color, 0.07);
      hitIds.add(best.id);
      this.damageZombie(best, g.dmg * dmgK * 0.75, false, "shot", g, best.x - cur.x, best.z - cur.z);
      best.stun = Math.max(best.stun, 0.4);
      cur = best;
    }
  }
  /** returns true on a kill */
  private damageZombie(z: Zombie, dmg: number, head: boolean, how: "shot" | "burn" | "blast" | "melee", g: Gun | null, dx: number, dz: number) {
    const crit = Math.random() < this.stats.crit || this.shadowT > 0;
    let d = dmg * (crit ? 2 : 1) * (head ? 2.2 : 1);
    if (z.def.armor && !head && how !== "blast") d *= z.def.armor;
    if (g?.effect === "burn" || this.stats.burn) { z.burn = 3; z.burnDps = Math.max(z.burnDps, (g?.dmg ?? 20) * 0.5 * this.stats.dmg); }
    if (g?.effect === "freeze") { z.chill = Math.max(z.chill, 1.2) + 0.25; if (z.chill > 3.5) { z.frozen = 1.6; z.chill = 0; this.fx.chunks(z.x, 1.2, z.z, 6, "#BFF4FF", 3, 0.12); sfxAt("freeze", z.x, 1, z.z, { gain: 0.5 }); } }
    if (g?.effect === "shock") z.stun = Math.max(z.stun, 0.5);
    this.hitMark = 1; this.hitHead = head;
    if (head && Math.random() < 0.5) sfx("head", { gain: 0.6, rate: 0.95 + Math.random() * 0.1 }); else if (Math.random() < 0.4) sfx(z.def.armor && !head ? "armor" : "hit", { gain: 0.45, rate: 0.9 + Math.random() * 0.2 });
    if (d >= 60 || crit || head) this.num(z.x, z.y + 2.2 * z.s, z.z, Math.round(d), head ? "#FF5A5A" : crit ? "#FFD23F" : "#FFFFFF", crit || head);
    return this.horde.damage(z, d, this.ctx, head && how === "shot" ? "head" : how, dx, dz);
  }
  private num(x: number, y: number, z: number, v: number | string, color: string, big: boolean) {
    for (const n of this.nums) if (!n.alive) { n.alive = true; n.x = x + (Math.random() - 0.5) * 0.4; n.y = y; n.z = z; n.text = String(v); n.color = color; n.t = 0; n.big = big; return; }
  }

  // ---------------------------------------------------------------- explosions, grenades, projectiles
  private explode(x: number, y: number, z: number, r: number, dmg: number, kind: NadeId | "rocket" | "plasma" | "doom", player: boolean, color = "#FFB060") {
    const big = r / 4;
    if (kind !== "cryo" && kind !== "shock" && kind !== "vortex") this.fx.blast(x, y, z, big, color);
    sfxAt(r > 8 ? "boomHuge" : r > 5 ? "boomBig" : "boom", x, y, z, { gain: 1.1, far: 60 });
    const dh = Math.hypot(this.hero.x - x, this.hero.z - z);
    this.shake = Math.max(this.shake, clamp(1.2 - dh / 30, 0, 1) * big * 0.6);
    if (!player) { if (dh < r) this.hurtHero(dmg * (1 - dh / r * 0.5), x, z, true); if (Math.hypot(x, z) < 3.5) this.camp.douse(dmg * 2.2); return; }
    for (const rv of this.garage.raiders) { if (!rv.alive) continue; const d = Math.hypot(rv.x - x, rv.z - z); if (d < r + rv.spec.r) this.garage.hurt(rv, dmg * (1 - d / (r + rv.spec.r) * 0.5) * 1.2, this.vctx); }
    for (const q of this.horde.list) {
      if (!q.alive) continue;
      const d = Math.hypot(q.x - x, q.z - z); if (d > r) continue;
      const k = 1 - d / r * 0.55;
      if (kind === "cryo") { q.frozen = 3.5; this.fx.chunks(q.x, 1.2, q.z, 5, "#BFF4FF", 3, 0.12); this.damageZombie(q, dmg * 0.4 * k, false, "blast", null, q.x - x, q.z - z); continue; }
      if (kind === "shock") { q.stun = 2.5; this.fx.arc(x, 1, z, q.x, 1.3, q.z, "#9AE8FF"); this.damageZombie(q, dmg * 0.7 * k, false, "blast", null, q.x - x, q.z - z); continue; }
      if (kind === "molotov") { q.burn = 4; q.burnDps = Math.max(q.burnDps, 60 * this.stats.dmg); }
      // knock them back a little
      if (q.def.scale < 1.4) { q.vx += (q.x - x) / (d || 1) * 6 * k; q.vz += (q.z - z) / (d || 1) * 6 * k; }
      this.damageZombie(q, dmg * k, false, "blast", null, q.x - x, q.z - z);
    }
    const b = this.horde.boss; if (b && Math.hypot(b.x - x, b.z - z) < r + b.def.scale * 0.5) this.horde.damageBoss(dmg * 0.8, this.ctx);
    this.obj.blastNests(x, z, r, dmg, this.octxO);
    if (kind === "cryo") { this.fx.ring(x, z, r, "#BFF4FF", 0.6); this.fx.chunks(x, 0.5, z, 20, "#DFFAFF", 6, 0.15); sfxAt("freeze", x, 1, z); }
    if (kind === "shock") { this.fx.ring(x, z, r, "#9AE8FF", 0.5); sfxAt("shock", x, 1, z); }
    if (kind === "molotov") this.addPool(x, z, 3.6, 6, 70 * this.stats.dmg, false);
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
    sfx("throw");
    return true;
  }
  private lob(kind: ProjKind, id: NadeId, tx: number, tz: number, spread = 0) {
    const H = this.hero, sx = H.x + Math.sin(this.yaw) * 0.6, sz = H.z + Math.cos(this.yaw) * 0.6, sy = H.y + 1.9;
    let dx = tx - sx, dz = tz - sz; const d = clamp(Math.hypot(dx, dz), 4, 24); const ang = Math.atan2(dx, dz) + spread; dx = Math.sin(ang) * d; dz = Math.cos(ang) * d;
    const T = 0.6 + d * 0.035, g = 24;
    this.addProj(kind, sx, sy, sz, dx / T, (g * T) / 2 - sy / T, dz / T, 230 * this.stats.nadeK * this.stats.dmg, 4.6 * Math.sqrt(this.stats.nadeK), true, id, NADES[id].color);
  }
  private enemyShot(kind: "acid" | "boulder", x: number, y: number, z: number, tx: number, tz: number, dmg: number) {
    const dx = tx - x, dz = tz - z, d = Math.max(2, Math.hypot(dx, dz)), T = kind === "boulder" ? 1.1 + d * 0.02 : 0.7 + d * 0.03, g = 24;
    this.addProj(kind, x, y, z, dx / T, (g * T) / 2 - y / T, dz / T, dmg, kind === "boulder" ? 3.4 : 1.8, false, "frag", kind === "acid" ? "#B8FF3A" : "#8A7A6A");
  }
  private updateProjs(dt: number) {
    const a = this.arena!;
    for (const p of this.projs) {
      if (!p.alive) continue;
      p.t += dt;
      const grav = p.kind === "rocket" || p.kind === "plasma" || p.kind === "doom" ? 0 : 24 * a.gravity;
      p.vy -= grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === "rocket" || p.kind === "doom") { if (Math.random() < dt * 30) this.fx.puff(p.x, p.y, p.z, 0.25, 0.5); this.fx.flame(p.x, p.y, p.z, 0.2); }
      if (p.kind === "plasma" && Math.random() < dt * 40) this.fx.spark(p.x, p.y, p.z, 1, p.color, 1);
      if (p.kind === "acid" && Math.random() < dt * 20) this.fx.chunks(p.x, p.y, p.z, 1, "#B8FF3A", 0.5, 0.08);
      let boom = p.t > p.life;
      // hit the ground
      if (p.y <= 0.15) {
        if ((p.kind === "nade" || p.kind === "gl") && p.bounced < 1 && p.kind !== "gl") { p.y = 0.15; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.55; p.vz *= 0.55; p.bounced++; sfxAt("bounce", p.x, 0, p.z, { gain: 0.6 }); }
        else boom = true;
      }
      // hit cover or a zombie
      if (!boom && a.hitsBox(p.x, p.z, 0.15)) { for (const b of a.boxes) if (!b.soft && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y < b.h) { boom = true; break; } }
      if (!boom && p.player && p.kind !== "nade" && p.kind !== "bomblet") {
        for (const z of this.horde.list) if (z.alive && Math.abs(z.x - p.x) < z.r + 0.4 && Math.abs(z.z - p.z) < z.r + 0.4 && p.y < z.y + 2.2 * z.s) { boom = true; break; }
        const b = this.horde.boss; if (b && Math.hypot(b.x - p.x, b.z - p.z) < b.def.scale * 0.6 && p.y < b.def.scale * 2) boom = true;
        for (const n of this.obj.nests) if (!n.dead && Math.hypot(n.x - p.x, n.z - p.z) < 2.2 && p.y < 3.5) boom = true;
      }
      if (!boom && !p.player && Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < 0.8 && Math.abs(this.hero.y + 1 - p.y) < 1.4) boom = true;
      if (Math.abs(p.x) > 60 || Math.abs(p.z) > 60) { p.alive = false; continue; }
      if (!boom) continue;
      p.alive = false;
      if (!p.player) {
        if (p.kind === "acid") { this.addPool(p.x, p.z, 1.8, 3.5, 22 * this.plan.dmgK, true); sfxAt("acid", p.x, 0.5, p.z); this.fx.chunks(p.x, 0.3, p.z, 8, "#B8FF3A", 3, 0.1); if (Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < 1.6) this.hurtHero(p.dmg, p.x, p.z, false); }
        else this.explode(p.x, Math.max(0.5, p.y), p.z, p.splash, p.dmg, "frag", false, "#C8B890");
        continue;
      }
      if (p.kind === "nade") {
        if (p.nade === "cluster") { for (let k = 0; k < 6; k++) { const an = (k / 6) * Math.PI * 2; this.addProj("bomblet", p.x, 0.8, p.z, Math.cos(an) * 5, 6, Math.sin(an) * 5, p.dmg * 0.55, 3, true, "frag", "#FFD23F"); } this.explode(p.x, 0.6, p.z, 2.5, p.dmg * 0.4, "frag", true, "#FFD23F"); }
        else if (p.nade === "vortex") { this.addPool(p.x, p.z, 9, 2.2, 0, false, true); }
        else this.explode(p.x, Math.max(0.6, p.y), p.z, p.splash * (p.nade === "frag" ? 1 : 1.1), p.dmg, p.nade, true, NADES[p.nade].color);
      } else if (p.kind === "bomblet") this.explode(p.x, 0.6, p.z, p.splash, p.dmg, "frag", true, "#FFD23F");
      else if (p.kind === "gl") this.explode(p.x, Math.max(0.6, p.y), p.z, p.splash, p.dmg, "frag", true, p.color);
      else this.explode(p.x, Math.max(0.6, p.y), p.z, p.splash, p.dmg, p.kind === "doom" ? "doom" : p.kind === "plasma" ? "plasma" : "rocket", true, p.color);
    }
  }
  /** fire, acid and vortex pools on the ground */
  private addPool(x: number, z: number, r: number, life: number, dps: number, acid: boolean, vortex = false) {
    for (const p of this.pools) if (!p.alive) { Object.assign(p, { alive: true, x, z, r, life, t: 0, dps: vortex ? -1 : dps, acid }); if (acid) this.fx.splat(x, z, r * 1.2, "#7AC82E"); else if (!vortex) this.fx.splat(x, z, r * 1.1, "#2A1A10"); else sfxAt("vortex", x, 1, z); return; }
  }
  private updatePools(dt: number) {
    for (const p of this.pools) {
      if (!p.alive) continue;
      p.t += dt; if (p.t > p.life) { p.alive = false; if (p.dps === -1) this.explode(p.x, 0.8, p.z, 5, 320 * this.stats.nadeK * this.stats.dmg, "frag", true, "#C84AFF"); continue; }
      if (p.dps === -1) {
        // the vortex pulls them in
        if (Math.random() < dt * 30) this.fx.spark(p.x + (Math.random() - 0.5) * p.r * 2, 0.5 + Math.random(), p.z + (Math.random() - 0.5) * p.r * 2, 1, "#C84AFF", 1);
        for (const z of this.horde.list) { if (!z.alive) continue; const dx = p.x - z.x, dz = p.z - z.z, d = Math.hypot(dx, dz); if (d < p.r && d > 0.5) { z.x += dx / d * 7 * dt; z.z += dz / d * 7 * dt; } }
        continue;
      }
      if (Math.random() < dt * (p.acid ? 8 : 18)) { if (p.acid) this.fx.chunks(p.x + (Math.random() - 0.5) * p.r, 0.1, p.z + (Math.random() - 0.5) * p.r, 1, "#B8FF3A", 1.5, 0.08); else this.fx.flame(p.x + (Math.random() - 0.5) * p.r * 1.4, 0.2, p.z + (Math.random() - 0.5) * p.r * 1.4, 0.6); }
      if (p.acid) { if (Math.hypot(this.hero.x - p.x, this.hero.z - p.z) < p.r && this.hero.y < 0.5 && Math.random() < dt * 3) this.hurtHero(p.dps * 0.35, p.x, p.z, false); }
      else for (const z of this.horde.list) if (z.alive && Math.hypot(z.x - p.x, z.z - p.z) < p.r) { z.burn = Math.max(z.burn, 1.5); z.burnDps = Math.max(z.burnDps, p.dps); }
    }
  }

  // ---------------------------------------------------------------- pickups
  private drop(kind: PickKind, x: number, z: number, o: { amount?: number; power?: PowerId; boost?: "nuke" | "x2" | "shield" } = {}) {
    for (const p of this.picks) if (!p.alive) { Object.assign(p, { alive: true, kind, x, y: 1.2, z, vx: (Math.random() - 0.5) * 4, vy: 5 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, t: 0, amount: o.amount ?? 1, power: o.power ?? "minigun", boost: o.boost ?? "x2" }); p.key = kind === "power" ? `power:${p.power}` : kind === "boost" ? `boost:${p.boost}` : kind; return; }
  }
  private updatePicks(dt: number) {
    const H = this.hero, a = this.arena!;
    for (const p of this.picks) {
      if (!p.alive) continue;
      p.t += dt;
      const dx = H.x - p.x, dz = H.z - p.z, d = Math.hypot(dx, dz);
      const full = p.kind === "log" && this.carry >= this.carryMax;
      const magnet = full ? 0 : p.kind === "coin" ? (p.t > 0.5 ? 1 : 0) : d < (p.kind === "log" ? 2.6 : 3.5) && p.t > 0.4 ? 1 : 0;
      if (magnet && !H.down) { const sp = p.kind === "coin" ? 14 + p.t * 10 : 9; p.vx = dx / (d || 1) * sp; p.vz = dz / (d || 1) * sp; p.vy = ((H.y + 1.2) - p.y) * 6; }
      else { p.vy -= 24 * dt; p.vx *= 1 - dt * 2; p.vz *= 1 - dt * 2; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.5 && !magnet) { p.y = 0.5; p.vy = 0; }
      const pp = { x: p.x, z: p.z }; a.collide(pp, 0.2, true); p.x = pp.x; p.z = pp.z;
      if (d < 1.1 && p.t > 0.3 && !H.down && !full && (this.mode === "play" || (this.bot && p.kind === "log"))) { p.alive = false; this.grab(p); }
      if (p.t > (p.kind === "coin" ? 6 : p.kind === "log" ? 120 : 24)) p.alive = false;
    }
  }
  private grab(p: Pick) {
    const H = this.hero;
    switch (p.kind) {
      case "log": this.carry = Math.min(this.carryMax, this.carry + 1); sfx("logPick", { gain: 0.8, rate: 0.95 + Math.random() * 0.1 }); break;
      case "coin": this.coins += p.amount; this.stageCoins += p.amount; if (Math.random() < 0.5) sfx("coin", { gain: 0.5, rate: 0.95 + Math.random() * 0.15 }); break;
      case "heart": { const heal = Math.round(H.maxHp * 0.2); const got = Math.min(heal, H.maxHp - H.hp); H.hp = Math.min(H.maxHp, H.hp + heal); sfx("heart"); this.num(H.x, H.y + 2.6, H.z, `+${Math.round(got)} ❤`, "#FF5A7A", true); this.onEvent({ k: "heart", hp: Math.round(got) }); break; }
      case "power": this.power = { id: p.power, t: POWER_TIME }; this.slot = 2; this.spin = 0; sfx("power"); this.onEvent({ k: "power", name: GUNS[p.power].name }); break;
      case "boost":
        if (p.boost === "nuke") { sfx("nuke"); this.shake = 1; this.fx.ring(H.x, H.z, 40, "#FF8A3D", 1); for (const z of this.horde.list) if (z.alive && Math.hypot(z.x - H.x, z.z - H.z) < 40) { this.fx.blast(z.x, 1, z.z, 0.6); this.damageZombie(z, 99999, false, "blast", null, z.x - H.x, z.z - H.z); } }
        else if (p.boost === "x2") { this.x2 = 15; sfx("x2"); }
        else { this.shield = 10; sfx("shield"); }
        this.onEvent({ k: "boost", what: p.boost });
        break;
    }
  }

  // ---------------------------------------------------------------- abilities
  ability() {
    if (this.mode !== "play" || this.hero.down || this.abilityCd > 0 || this.cine?.kind === "intro") return false;
    const id: AbilityId = heroOf(this.heroId).ability, H = this.hero, k = this.stats.abilityK;
    this.abilityCd = ABILITIES[id].cd * this.stats.abilityCd;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.onEvent({ k: "ability", name: ABILITIES[id].name });
    switch (id) {
      case "barrage": for (let i = 0; i < 6; i++) this.lob("nade", "frag", this.aimPt.x, this.aimPt.z, (i - 2.5) * 0.16); sfx("throw"); break;
      case "heal": { const heal = H.maxHp * 0.4 * k; H.hp = Math.min(H.maxHp, H.hp + heal); sfx("heal"); this.fx.ring(H.x, H.z, 7, "#3EE08F", 0.7); this.num(H.x, H.y + 2.6, H.z, `+${Math.round(heal)} ❤`, "#3EE08F", true); for (const z of this.horde.list) { if (!z.alive) continue; const dx = z.x - H.x, dz = z.z - H.z, d = Math.hypot(dx, dz); if (d < 7) { z.vx += dx / (d || 1) * 14; z.vz += dz / (d || 1) * 14; z.flinch = 1; } } break; }
      case "slam": H.vy = 11; H.ground = false; H.slamT = 1; sfx("jump"); break;
      case "tesla": this.tesla = 6 * Math.sqrt(k); sfx("shock"); break;
      case "dash": H.dashT = 0.24; H.dashX = fx; H.dashZ = fz; sfx("dash"); for (const z of this.horde.list) { if (!z.alive) continue; const dx = z.x - H.x, dz = z.z - H.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > -0.5 && along < 11.5 && side < 1.8) { this.damageZombie(z, 520 * k * this.stats.dmg, Math.random() < 0.3, "melee", null, fx, fz); this.fx.spark(z.x, 1.3, z.z, 8, "#FFFFFF", 5); } } break;
      case "decoy": this.decoy.t = 6.5; this.decoy.x = clamp(H.x + fx * 6, -HALF + 1, HALF - 1); this.decoy.z = clamp(H.z + fz * 6, -HALF + 1, HALF - 1); sfx("equip"); break;
      case "orbital": this.orbital.t = 3.2; this.orbital.x = this.aimPt.x; this.orbital.z = this.aimPt.z; sfx("laser", { rate: 0.6 }); break;
      case "flamering": this.ringT = 0; sfx("fire"); this.fx.ring(H.x, H.z, 10, "#FF6A2A", 0.7); break;
      case "turret": this.turret.t = 15 * Math.sqrt(k); this.turret.x = H.x + fx * 1.5; this.turret.z = H.z + fz * 1.5; this.turret.cd = 0.5; sfx("equip"); this.fx.spark(this.turret.x, 1, this.turret.z, 12, "#3AF0FF", 4); break;
      case "shadow": this.shadowT = 5 * Math.sqrt(k); this.slowT = 0; sfx("vortex", { rate: 1.4 }); break;
    }
    return true;
  }
  private slamDown() {
    const H = this.hero, k = this.stats.abilityK; H.slamT = 0;
    this.fx.ring(H.x, H.z, 8, "#FFB060", 0.6); this.fx.chunks(H.x, 0.2, H.z, 30, this.arena!.w.ground[0], 8, 0.22); this.shake = 0.8; sfx("slam");
    for (const z of this.horde.list) { if (!z.alive) continue; const dx = z.x - H.x, dz = z.z - H.z, d = Math.hypot(dx, dz); if (d < 7.5) { this.damageZombie(z, 380 * k * this.stats.dmg * (1 - d / 15), false, "blast", null, dx, dz); z.vx += dx / (d || 1) * 10; z.vz += dz / (d || 1) * 10; z.stun = 0.8; } }
    const b = this.horde.boss; if (b && Math.hypot(b.x - H.x, b.z - H.z) < 8) this.horde.damageBoss(500 * k, this.ctx);
  }
  private updateAbility(dt: number) {
    const H = this.hero, k = this.stats.abilityK;
    if (this.shadowT > 0) this.shadowT -= dt;
    if (this.tesla > 0) {
      this.tesla -= dt; this.teslaT -= dt;
      if (this.teslaT <= 0) {
        this.teslaT = 0.22; let n = 0;
        for (const z of this.horde.list) { if (!z.alive || n >= 6) continue; const d = Math.hypot(z.x - H.x, z.z - H.z); if (d < 11) { n++; this.fx.arc(H.x, H.y + 1.8, H.z, z.x, z.y + 1.3 * z.s, z.z, "#9AE8FF", 0.07); this.damageZombie(z, 70 * k * this.stats.dmg, false, "shot", null, z.x - H.x, z.z - H.z); z.stun = Math.max(z.stun, 0.3); } }
        if (n && Math.random() < 0.5) sfx("arc", { gain: 0.4 });
      }
    }
    if (this.orbital.t > 0) {
      this.orbital.t -= dt; const o = this.orbital;
      o.x = damp(o.x, this.aimPt.x, 0.6, dt); o.z = damp(o.z, this.aimPt.z, 0.6, dt);
      this.fx.tracer(o.x, 60, o.z, o.x, 0, o.z, "#FF4AD8", 1.4, 0.05); this.fx.tracer(o.x, 60, o.z, o.x, 0, o.z, "#FFFFFF", 0.4, 0.05);
      if (Math.random() < dt * 30) this.fx.flame(o.x + (Math.random() - 0.5) * 3, 0.3, o.z + (Math.random() - 0.5) * 3, 0.9);
      if (Math.random() < dt * 4) this.fx.ring(o.x, o.z, 3.5, "#FF4AD8", 0.3);
      for (const z of this.horde.list) if (z.alive && Math.hypot(z.x - o.x, z.z - o.z) < 3.4) { this.horde.damage(z, 900 * k * this.stats.dmg * dt, this.ctx, "burn", 0, 0); z.burn = 1; z.burnDps = 40; }
      const b = this.horde.boss; if (b && Math.hypot(b.x - o.x, b.z - o.z) < 4) this.horde.damageBoss(700 * k * dt, this.ctx);
      this.obj.blastNests(o.x, o.z, 3, 700 * k * dt, this.octxO);
    }
    if (this.ringT >= 0) {
      const prev = this.ringT * 16; this.ringT += dt; const R = this.ringT * 16;
      for (let i = 0; i < 10; i++) { const an = Math.random() * Math.PI * 2; this.fx.flame(H.x + Math.cos(an) * R, 0.3, H.z + Math.sin(an) * R, 0.8); }
      for (const z of this.horde.list) { if (!z.alive) continue; const d = Math.hypot(z.x - H.x, z.z - H.z); if (d >= prev && d < R) { z.burn = 5; z.burnDps = 70 * k * this.stats.dmg; this.damageZombie(z, 220 * k * this.stats.dmg, false, "blast", null, z.x - H.x, z.z - H.z); } }
      if (R > 11) this.ringT = -1;
    }
    if (this.turret.t > 0) {
      const T = this.turret; T.t -= dt; T.cd -= dt;
      let best: Zombie | null = null, bd = 24;
      for (const z of this.horde.list) { if (!z.alive) continue; const d = Math.hypot(z.x - T.x, z.z - T.z); if (d < bd) { bd = d; best = z; } }
      if (best) { T.yaw += angleTo(T.yaw, Math.atan2(best.x - T.x, best.z - T.z)) * Math.min(1, dt * 10); if (T.cd <= 0) { T.cd = 0.12; this.fx.tracer(T.x, 1.25, T.z, best.x, best.y + 1.2 * best.s, best.z, "#7CF5FF", 0.05, 0.06); this.damageZombie(best, 34 * k * this.stats.dmg, false, "shot", null, best.x - T.x, best.z - T.z); if (Math.random() < 0.35) sfxAt("turret", T.x, 1, T.z, { gain: 0.7 }); } }
      if (T.t <= 0) { this.fx.blast(T.x, 1, T.z, 0.6); }
    }
    if (this.decoy.t > 0) {
      this.decoy.t -= dt;
      if (Math.random() < dt * 4) this.fx.spark(this.decoy.x, 2.4, this.decoy.z, 2, "#FFD23F", 3);
      if (this.decoy.t <= 0) this.explode(this.decoy.x, 1, this.decoy.z, 6.5, 600 * k * this.stats.dmg, "frag", true);
    }
  }

  // ---------------------------------------------------------------- the horde's arrival
  private maxAlive() { const p = this.plan; return Math.min(this.horde.cap, Math.round((15 + p.d * 26) * (this.phone ? 0.66 : 1) * p.countK)); }
  private pickType(): ZType {
    const ph = this.phase; if (!ph) return "walker";
    let s = 0; for (const w of ph.weights) s += w;
    let r = this.rng() * s;
    for (let i = 0; i < ph.mix.length; i++) { r -= ph.weights[i]; if (r <= 0) return ph.mix[i]; }
    return ph.mix[0];
  }
  private spawnOne(type: ZType, x?: number, z?: number, rise = false, elite = false): Zombie | null {
    const a = this.arena!;
    if (x === undefined || z === undefined) {
      // from a gate (outside the wall), or out of the ground away from the hero
      if (!rise && this.rng() < (this.mode === "attract" ? 0.2 : 0.22)) rise = true;
      if (rise) { const p = a.freePoint(this.rng, this.hero.x, this.hero.z, 11, { x: 0, z: 0 }); x = p.x; z = p.z; }
      else { const g = a.gates[Math.floor(this.rng() * a.gates.length)]; const j = (this.rng() - 0.5) * 5; x = g.ox + g.nz * j + (this.rng() - 0.5) * 3; z = g.oz + g.nx * j + (this.rng() - 0.5) * 3; }
    }
    if (ZOMBIES[type].scale > 1.4 && rise) rise = false;
    return this.horde.spawn(type, x, z, this.plan, worldOf(this.plan.skin), { rise, elite });
  }
  private spawner(dt: number) {
    const ph = this.phase; if (!ph) return;
    const p = this.plan, cap = this.maxAlive(), alive = this.horde.alive;
    if (this.phaseGap > 0) return;
    const k = ph.kind;
    if (k === "hold" || k === "defend") {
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
    // continuous pressure
    const share = k === "purge" ? 0.9 : k === "boss" ? 0.35 : k === "elite" ? 0.65 : k === "nests" ? 0.55 : k === "chop" ? 0.45 : k === "wreck" ? 0.4 : 0.75;
    const every = (k === "purge" ? 0.42 : k === "boss" ? 2.4 : k === "nests" ? 1.9 : k === "chop" ? 1.9 : k === "wreck" ? 2.2 : 1.15) * (ph.night ? 0.8 : 1.15);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && alive < cap * share) { this.spawnT = every / p.countK * (0.75 + this.rng() * 0.5); this.spawnOne(this.pickType()); }
    this.surgeT -= dt;
    if (this.surgeT <= 0 && k !== "boss") {
      this.surgeT = 40 - p.d * 12;
      const n = Math.round((8 + p.d * 14) * p.countK);
      const g = this.arena!.gates[Math.floor(this.rng() * this.arena!.gates.length)];
      for (let i = 0; i < n && this.horde.alive < cap; i++) this.spawnOne(this.pickType(), g.ox + (this.rng() - 0.5) * 6, g.oz + (this.rng() - 0.5) * 6);
      sfx("waveHorn", { gain: 0.5 }); this.onEvent({ k: "toast", text: "⚠ A surge is coming through a gate!", color: "#FF8A3D" });
    }
    if (k === "elite" && !this.eliteZ && this.elitesDone < ph.count) {
      this.eliteT -= dt;
      if (this.eliteT <= 0) {
        const types = ph.mix.filter((t) => t !== "mini" && t !== "crawler");
        const z = this.spawnOne(types[Math.floor(this.rng() * types.length)] ?? "walker", undefined, undefined, false, true);
        if (z) { this.eliteZ = z; sfx("elite"); this.onEvent({ k: "elite", name: z.elite ?? "Elite" }); for (let i = 0; i < 5; i++) this.spawnOne(this.pickType(), z.x + (this.rng() - 0.5) * 4, z.z + (this.rng() - 0.5) * 4); }
      }
    }
  }
  private startWave() {
    const p = this.plan, ph = this.phase!;
    this.wave++;
    const w = this.wave;
    this.toSpawn = Math.round((16 + w * 3.4 + p.d * 30) * p.countK * (ph.kind === "defend" ? 0.9 : 1));
    this.spawnT = 0.3;
    sfx("waveHorn");
    this.onEvent({ k: "wave", n: w, of: this.waves });
    // every few waves an elite leads them
    if (w % 4 === 3 && p.d > 0.04) { const z = this.spawnOne(ph.mix[ph.mix.length - 1], undefined, undefined, false, true); if (z) { sfx("elite"); this.onEvent({ k: "elite", name: z.elite ?? "Elite" }); } }
    // a power crate drops in now and then
    if (w % 3 === 0) { const pt = this.arena!.freePoint(this.rng, this.hero.x, this.hero.z, 6, { x: 0, z: 0 }); this.drop("power", pt.x, pt.z, { power: POWERS[Math.floor(this.rng() * (p.d > 0.3 ? 4 : 3))] }); }
    this.saveProgress();
  }
  private attractSpawner(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.horde.alive < (this.phone ? 12 : 18)) {
      this.spawnT = 0.5;
      const types: ZType[] = ["walker", "walker", "runner", "crawler", "brute", "spitter", "boomer"];
      const g = this.arena!.gates[Math.floor(Math.random() * this.arena!.gates.length)];
      this.horde.spawn(types[Math.floor(Math.random() * types.length)], g.ox + (Math.random() - 0.5) * 5, g.oz + (Math.random() - 0.5) * 5, this.plan, worldOf(this.plan.skin), { rise: Math.random() < 0.2 });
    }
  }
  private zombiesNear(x: number, z: number, r: number) { let n = 0; for (const q of this.horde.list) if (q.alive && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.hypot(q.x - x, q.z - z) < r) n++; return n; }

  // ---------------------------------------------------------------- kills, phases, the stage
  private killed(z: Zombie, how: string) {
    if (this.mode === "attract") return;
    this.kills++; this.stageKills++; this.phaseKills++;
    this.combo++; this.comboT = 3;
    if (this.combo > 0 && this.combo % 10 === 0) this.onEvent({ k: "combo", n: this.combo });
    const p = this.plan, gain = Math.max(1, Math.round(z.coins * (1 + p.d * 1.6) * (1 + Math.min(this.combo, 50) * 0.02)));
    // the coins burst out and fly to you
    const pieces = Math.min(6, Math.max(1, Math.round(gain / 3)));
    for (let i = 0; i < pieces; i++) this.drop("coin", z.x, z.z, { amount: i === 0 ? gain - (pieces - 1) * Math.floor(gain / pieces) : Math.floor(gain / pieces) });
    if (z.type === "brute" || z.type === "tank" || this.rng() < 0.06) this.drop("log", z.x, z.z);
    const lowHp = this.hero.hp < this.hero.maxHp * 0.4;
    if (this.rng() < (lowHp ? 0.08 : 0.04)) this.drop("heart", z.x, z.z);
    if (z.elite) {
      this.drop("power", z.x, z.z, { power: POWERS[Math.floor(this.rng() * 4)] });
      if (this.rng() < 0.5) this.drop("boost", z.x + 1, z.z, { boost: (["x2", "shield", "nuke"] as const)[Math.floor(this.rng() * 3)] });
      this.drop("heart", z.x - 1, z.z);
      this.onEvent({ k: "eliteDown", name: z.elite });
      if (this.phase?.kind === "elite" && this.eliteZ === z) { this.elitesDone++; this.eliteZ = null; this.eliteT = 5; this.saveProgress(); }
      if (this.cineOn) this.killCam(z.x, z.z);
    } else if (this.rng() < 0.006) this.drop("power", z.x, z.z, { power: POWERS[Math.floor(this.rng() * 3)] });
    else if (this.rng() < 0.004) this.drop("boost", z.x, z.z, { boost: (["x2", "shield", "nuke"] as const)[Math.floor(this.rng() * 3)] });
    void how;
  }
  private killCam(x: number, z: number) {
    if (this.cine || !this.cineOn) return;
    this.slowT = 0.9;
    this.cine = { kind: "kill", t: 0, dur: 1.0, x, y: 0, z, a: this.yaw + 0.9 };
  }
  private bossDowned() {
    const b = this.horde.boss;
    this.onEvent({ k: "bossDown", name: b?.name ?? "Boss" });
    for (let i = 0; i < 10; i++) this.drop("coin", (b?.x ?? 0) + (Math.random() - 0.5) * 4, (b?.z ?? 0) + (Math.random() - 0.5) * 4, { amount: Math.round(60 + this.plan.d * 160) });
    this.drop("heart", b?.x ?? 0, b?.z ?? 0);
    this.slowT = 1.6;
    if (this.cineOn && b) this.cine = { kind: "kill", t: 0, dur: 2, x: b.x, y: 0, z: b.z, a: this.yaw + 1.2 };
  }
  private checkPhase(dt: number) {
    const ph = this.phase!, k = ph.kind;
    if (this.phaseGap > 0) { this.phaseGap -= dt; if (this.phaseGap <= 0) this.advance(); return; }
    let done = false;
    if (k === "hold" || k === "defend") {
      if (this.wave >= 1 && this.toSpawn <= 0 && this.horde.alive === 0 && this.breakT <= 0) {
        this.onEvent({ k: "waveClear", n: this.wave, of: this.waves });
        if (this.wave >= this.waves) done = true; else { this.breakT = 4.5; sfx("waveClear"); this.saveProgress(); }
      }
      if (this.wave === 0 && this.breakT <= 0) this.startWave();
    } else if (k === "purge") done = this.phaseKills >= ph.count;
    else if (k === "elite") done = this.elitesDone >= ph.count;
    else if (k === "boss") done = !this.horde.boss && this.modeT > 1;
    else done = this.obj.complete();
    if (done) this.phaseComplete();
  }
  private phaseComplete() {
    const ph = this.phase!;
    this.obj.removeDefendBox(this.arena!);
    if (ph.kind === "rescue") this.rescued += ph.count;
    this.onEvent({ k: "phaseClear", i: this.phaseI, of: this.plan.phases.length, name: ph.name });
    sfx("phaseClear");
    // the rest of the horde drops where it stands
    const H = this.hero;
    H.inv = 2.5;
    this.fx.ring(H.x, H.z, 40, this.arena!.w.accent, 1.2);
    for (const z of this.horde.list) if (z.alive) { this.horde.kill(z, this.ctx, "blast", z.x - H.x, z.z - H.z); }
    this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + this.hero.maxHp * 0.25);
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
    this.cine = { kind: "clear", t: 0, dur: 4.6, x: this.hero.x, y: 0, z: this.hero.z, a: this.yaw };
    sfx("stageClear");
    const boss = this.plan.phases.some((p) => p.kind === "boss");
    this.onEvent({ k: "clear", n: this.stage, title: this.plan.title, kills: this.stageKills, coins: this.stageCoins, rescued: this.rescued, boss });
  }
  private nextStage() { this.load(this.stage + 1, "intro", { next: true }); }

  // ---------------------------------------------------------------- the camp, the axe, the raiders
  private updateCamp(dt: number) {
    const a = this.arena!, H = this.hero, playing = this.mode === "play";
    this.night = damp(this.night, this.nightTo, 1.1, dt);
    a.setNight(this.night);
    const burn = playing ? (0.12 + this.night * 0.26) * (1 + this.plan.d * 0.55) : 0.01;
    if (this.camp.update(dt, this.t, this.night, burn) && playing) this.fireOut();
    this.forest.update(dt, this.fx, (t) => this.felled(t));
    // logs to the fire
    if (this.carry > 0 && !H.down && Math.hypot(H.x - this.camp.x, H.z - this.camp.z) < 3.6 && (playing || this.bot)) this.deposit();
    // the dark: outside the firelight at night it hurts
    this.darkHurt = false;
    if (playing && !H.down && this.night > 0.7 && !this.cine) {
      const d = Math.hypot(H.x, H.z), R = this.camp.safeR;
      if (d > R && !this.garage.riding) {
        this.darkHurt = true;
        H.hp -= H.maxHp * (0.012 + this.plan.d * 0.01) * dt;
        this.darkT -= dt; if (this.darkT <= 0) { this.darkT = 6; this.onEvent({ k: "hint", text: "🌑 The dark is hurting you — get back to the firelight!" }); }
        if (H.hp <= 0) { H.hp = 0; this.heroDown("The dark took you."); }
      }
    }
    // the axe
    this.axeCd -= dt; this.axeT = Math.max(0, this.axeT - dt * 3.4);
    if (this.axeHold && this.axeCd <= 0) this.swingAxe();
    this.logT -= dt;
  }
  private fireOut() {
    sfx("fireOut");
    const night = !!this.phase?.night;
    this.onEvent({ k: "fireOut", night });
    if (!night) return;
    // the night is lost: start it over with the fire relit
    for (const z of this.horde.list) if (z.alive) { z.alive = false; z.dead = true; z.t = 3; }
    this.horde.alive = 0;
    this.camp.reset(55, this.camp.max);
    this.startPhase(this.phaseI, 0, 0);
  }
  private deposit() {
    const n = this.carry; this.carry = 0;
    const fuel = n * 9;
    this.camp.feed(fuel);
    this.fx.spark(this.camp.x, 1.4, this.camp.z, 10 + n * 3, "#FFB03A", 5);
    this.num(this.camp.x, 3, this.camp.z, `+${n} logs`, "#FFD27A", true);
    if (this.phase?.kind === "chop" && this.mode === "play") { this.obj.done = Math.min(this.obj.count, this.obj.done + n); this.saveProgress(); }
    this.onEvent({ k: "logs", n, fuel: this.camp.k });
  }
  private felled(t: Tree) {
    const n = 3 + (t.s > 1.05 ? 1 : 0);
    for (let k = 0; k < n; k++) this.drop("log", t.x + t.dx * (1.2 + k * 1.1) + (Math.random() - 0.5) * 0.6, t.z + t.dz * (1.2 + k * 1.1) + (Math.random() - 0.5) * 0.6);
    this.shake = Math.max(this.shake, 0.25);
    this.onEvent({ k: "felled" });
  }
  private swingAxe() {
    const H = this.hero;
    if (this.garage.riding || H.down || (this.mode !== "play" && !this.bot)) return;
    this.axeCd = 0.4; this.axeT = 1;
    const tr = this.forest.inReach(H.x, H.z, this.yaw, 2.9);
    if (tr) { this.yaw += angleTo(this.yaw, Math.atan2(tr.x - H.x, tr.z - H.z)) * 0.6; this.forest.chop(tr, 1, H.x, H.z, this.arena!, this.fx); return; }
    // otherwise the axe bites the nearest thing in front
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let best: Zombie | null = null, bd = 2.8;
    for (const z of this.horde.list) { if (!z.alive) continue; const dx = z.x - H.x, dz = z.z - H.z, d = Math.hypot(dx, dz); if (d < bd + z.r && (dx * fx + dz * fz) / (d || 1) > 0.2) { bd = d; best = z; } }
    if (best) { this.damageZombie(best, (240 + this.plan.d * 520) * this.stats.dmg, false, "melee", null, best.x - H.x, best.z - H.z); this.fx.chunks(best.x, 1.2, best.z, 6, best.skin, 4, 0.12); sfx("hit", { gain: 0.9 }); this.shake = Math.max(this.shake, 0.12); return; }
    for (const r of this.garage.raiders) if (r.alive && Math.hypot(r.x - H.x, r.z - H.z) < 3.2) { this.garage.hurt(r, 260, this.vctx); sfx("cover"); return; }
    sfx("swap", { gain: 0.5, rate: 1.3 });
  }
  private raidSpawner(dt: number) {
    const ph = this.phase; if (!ph) return;
    const k = ph.kind, p = this.plan;
    let want = 0, every = 30;
    if (k === "wreck") { want = 2 + Math.round(p.d * 3); every = 6; }
    else if (ph.night && p.d > 0.1 && (k === "hold" || k === "defend" || k === "boss")) { want = 1 + Math.round(p.d * 2); every = 30 - p.d * 12; }
    else if (!ph.night && this.stage >= 3 && k !== "rescue") { want = 1; every = 50; }
    if (!want) return;
    let alive = 0; for (const r of this.garage.raiders) if (r.alive) alive++;
    if (k === "wreck") { const left = ph.count - this.obj.done; want = Math.min(want, Math.max(0, left)); }
    this.raidT -= dt;
    if (this.raidT <= 0 && alive < want) {
      this.raidT = every * (0.7 + this.rng() * 0.6);
      const g = this.arena!.gates[Math.floor(this.rng() * this.arena!.gates.length)];
      const kind = this.rng() < (k === "wreck" ? 0.42 : 0.3) ? "rtruck" : "rbike";
      const r = this.garage.spawnRaider(kind, g.x + g.nx * 1.5, g.z + g.nz * 1.5, g.nx, g.nz, p.hpK * 0.75);
      if (r) { r.slot = Math.floor(this.rng() * 6); this.onEvent({ k: "raider", name: r.spec.name }); }
    }
  }
  private raiderDown(r: Ride) {
    if (this.mode === "attract") return;
    this.combo++; this.comboT = 3; this.kills++; this.stageKills++;
    const gain = Math.round((r.kind === "rtruck" ? 60 : 30) * (1 + this.plan.d * 1.6));
    for (let i = 0; i < 5; i++) this.drop("coin", r.x + (Math.random() - 0.5) * 2, r.z + (Math.random() - 0.5) * 2, { amount: Math.round(gain / 5) });
    if (this.rng() < 0.35) this.drop("heart", r.x, r.z);
    if (this.rng() < 0.12) this.drop("power", r.x, r.z, { power: POWERS[Math.floor(this.rng() * 4)] });
    if (this.phase?.kind === "wreck") { this.obj.done = Math.min(this.obj.count, this.obj.done + 1); this.saveProgress(); }
    this.onEvent({ k: "wreck", name: r.spec.name });
    if (r.kind === "rtruck" && this.cineOn) this.killCam(r.x, r.z);
  }

  // ---------------------------------------------------------------- the bot (menu backdrop, clips, tests)
  private botT = 0; private botX = 0; private botZ = 0;
  private botThink(dt: number) {
    const H = this.hero;
    this.botT -= dt;
    if (this.botT <= 0) { this.botT = 2 + Math.random() * 2.5; this.botX = (Math.random() - 0.5) * 20; this.botZ = (Math.random() - 0.5) * 20; }
    // face the nearest zombie
    let best: Zombie | null = null, bd = 30;
    for (const z of this.horde.list) { if (!z.alive) continue; const d = Math.hypot(z.x - H.x, z.z - H.z); if (d < bd) { bd = d; best = z; } }
    if (best) { const want = Math.atan2(best.x - H.x, best.z - H.z); this.yaw += angleTo(this.yaw, want) * Math.min(1, dt * 5); this.pitch = damp(this.pitch, -0.05 + clamp((best.s * 1.3 - 1.6) / Math.max(4, bd), -0.2, 0.2), 0.2, dt); }
    if (this.mode === "play") {
      // kite: back away from the closest, drift toward a roaming point
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
      let wx = this.botX - H.x, wz = this.botZ - H.z;
      // wood: logs on the ground, then trees, and back to the fire when the arms are full
      const wantWood = this.phase?.kind === "chop" || (this.camp.k < 0.35 && !this.garage.riding);
      if (wantWood && !this.garage.riding) {
        let log: Pick | null = null, ld = 22;
        if (this.carry < this.carryMax) for (const p of this.picks) if (p.alive && p.kind === "log") { const d = Math.hypot(p.x - H.x, p.z - H.z); if (d < ld) { ld = d; log = p; } }
        if (this.carry >= 4 || (this.carry > 0 && !log && this.forest.alive === 0)) { wx = -H.x; wz = -H.z; }
        else if (log) { wx = log.x - H.x; wz = log.z - H.z; }
        else { const t = this.forest.nearest(H.x, H.z); if (t) { wx = t.x - H.x; wz = t.z - H.z; if (Math.hypot(wx, wz) < 2.6 && (!best || bd > 6)) { this.yaw += angleTo(this.yaw, Math.atan2(wx, wz)) * Math.min(1, dt * 8); if (this.axeCd <= 0) this.swingAxe(); wx = 0; wz = 0; } } }
      }
      if (best && bd < 5 && !wantWood) { wx = H.x - best.x; wz = H.z - best.z; }
      const L = Math.hypot(wx, wz) || 1; wx /= L; wz /= L;
      this.move.y = clamp(wx * fx + wz * fz, -1, 1) * 0.8; this.move.x = clamp(wx * rx + wz * rz, -1, 1) * 0.8;
      if (this.abilityCd <= 0 && best && bd < 12) this.ability();
      if (best && bd < 16 && this.nadeCd[this.nade] <= 0 && Math.random() < dt * 0.5) this.throwNade();
    } else { this.move.x = 0; this.move.y = 0; }
  }

  // ---------------------------------------------------------------- drawing
  private draw(dt: number, dtReal: number) {
    const H = this.hero;
    this.blobs.begin();
    // the hero
    const b = this.heroBatch!;
    b.begin();
    const p = _pose; poseReset(p);
    p.x = H.x; p.y = H.y; p.z = H.z; p.yaw = H.yaw; p.s = HERO_S * (heroOf(this.heroId).look.big ?? 1);
    if (H.down) { poseDie(p, this.cine?.t ?? 2, -1); }
    else if (this.mode === "clear") { poseCheer(p, this.t); }
    else if (this.garage.riding) {
      // sitting astride: knees up, hands on the bars (or the gun when firing)
      p.y = H.y - 0.62; p.lLx = -1.35; p.lRx = -1.35; p.lean = 0.25;
      if (this.firing) poseAim(p, this.pitch, !!this.gun().dual, H.recoil); else { p.aLx = -1.15; p.aRx = -1.15; p.aLz = 0.25; p.aRz = -0.25; }
    } else {
      poseRun(p, H.ph * (this.move.y < -0.2 ? -1 : 1), H.run);
      if (!H.ground) poseJump(p, H.vy);
      if (this.axeT > 0) { const k = 1 - this.axeT; p.aRx = -2.7 + k * 3.4; p.aLx = -1.2 + k * 1.4; p.lean = 0.15 + Math.sin(k * Math.PI) * 0.25; }
      else poseAim(p, this.pitch, !!this.gun().dual, H.recoil);
      p.y -= H.land * 0.12;
    }
    if (H.inv > 0 && !H.down && this.mode === "play" && Math.floor(this.t * 20) % 2 === 0 && H.inv < 2) { p.r = 1.6; p.g = 1.6; p.b = 1.6; }
    if (this.shield > 0) { p.r = 0.8; p.g = 1.3; p.b = 1.6; }
    if (this.shadowT > 0) { p.r *= 0.6; p.g *= 0.6; p.b *= 0.9; }
    b.add(p); b.end();
    this.blobs.add(H.x, H.z, 0.5);
    // the gun in the right hand (and the left for the twins)
    const g = this.gun();
    const gg = this.gunGeo(g.id);
    if (this.gunMesh.geometry !== gg) { this.gunMesh.geometry = gg; this.gunMesh2.geometry = gg; }
    // guns are held big and chunky so they read next to block arms
    _e.set(Math.PI / 2, 0, 0); _q.setFromEuler(_e); _m.compose(_v1.set(0, -0.6, 0.06), _q, _v2.set(2.1, 2.1, 2.1));
    if (g.id === "minigun" || g.id === "rocket" || g.id === "doom") _m.compose(_v1.set(0.06, -0.56, 0.16), _q, _v2.set(1.7, 1.7, 1.7));
    this.gunMesh.matrix.multiplyMatrices(b.armR, _m); this.gunMesh.matrixWorldNeedsUpdate = true;
    this.muzzle.set(0, 0, g.id === "rail" || g.id === "minigun" ? 0.9 : 0.62).applyMatrix4(this.gunMesh.matrix);
    if (g.dual) { this.gunMesh2.visible = true; this.gunMesh2.matrix.multiplyMatrices(b.armL, _m); this.gunMesh2.matrixWorldNeedsUpdate = true; this.muzzle2.set(0, 0, 0.4).applyMatrix4(this.gunMesh2.matrix); } else this.gunMesh2.visible = false;
    this.gunMesh.visible = !H.down && this.axeT <= 0;
    if (H.down || this.axeT > 0) this.gunMesh2.visible = false;
    // the axe while swinging
    this.axeMesh.visible = this.axeT > 0 && !H.down;
    if (this.axeMesh.visible) { _e.set(Math.PI / 2, 0, 0); _q.setFromEuler(_e); _m.compose(_v1.set(0, -0.62, 0.02), _q, _v2.set(1.9, 1.9, 1.9)); this.axeMesh.matrix.multiplyMatrices(b.armR, _m); this.axeMesh.matrixWorldNeedsUpdate = true; }
    // the logs on your back
    const nl = H.down || this.garage.riding ? 0 : this.carry;
    for (let i = 0; i < nl; i++) { _o.position.set(H.x - Math.sin(H.yaw) * 0.42, H.y + 0.95 + i * 0.2, H.z - Math.cos(H.yaw) * 0.42); _o.rotation.set(0, H.yaw + Math.PI / 2 + (i % 2) * 0.12, 0); _o.scale.setScalar(0.82); _o.updateMatrix(); this.backLogs.setMatrixAt(i, _o.matrix); }
    this.backLogs.count = nl; this.backLogs.instanceMatrix.needsUpdate = true;
    this.garage.draw(this.night);
    // the horde, the boss, the jobs
    this.horde.draw(this.blobs, this.arena?.w.accent ?? "#FFD23F");
    this.obj.draw(this.blobs, this.t);
    // toys
    this.turretMesh.visible = this.turret.t > 0; if (this.turret.t > 0) { this.turretMesh.position.set(this.turret.x, 0, this.turret.z); this.turretMesh.rotation.y = this.turret.yaw; this.blobs.add(this.turret.x, this.turret.z, 0.8); }
    this.decoyMesh.visible = this.decoy.t > 0; if (this.decoy.t > 0) { this.decoyMesh.position.set(this.decoy.x, Math.abs(Math.sin(this.t * 6)) * 0.1, this.decoy.z); this.decoyMesh.rotation.y = this.t * 2; this.blobs.add(this.decoy.x, this.decoy.z, 0.6); }
    this.drawProjs(); this.drawPicks();
    this.blobs.end();
    this.fx.update(dt);
    this.updateCamera(dtReal);
    this.renderer.render(this.scene, this.camera);
    this.drawOverlay();
  }
  private projCounts: Record<string, number> = { nade: 0, rocket: 0, plasma: 0, acid: 0, boulder: 0 };
  private pickCounts = new Map<string, number>();
  private drawProjs() {
    const counts = this.projCounts; for (const k in counts) counts[k] = 0;
    for (const p of this.projs) {
      if (!p.alive) continue;
      const key = p.kind === "gl" || p.kind === "bomblet" ? "nade" : p.kind === "doom" ? "plasma" : p.kind;
      const m = this.projMesh.get(key)!; const i = counts[key]++;
      if (i >= m.lit.instanceMatrix.count) continue;
      _o.position.set(p.x, p.y, p.z); _o.rotation.set(0, 0, 0);
      if (key === "rocket" || key === "plasma") _o.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); else _o.rotation.set(p.t * 9, p.t * 7, 0);
      _o.scale.setScalar(p.kind === "doom" ? 2.6 : p.kind === "bomblet" ? 0.7 : 1); _o.updateMatrix();
      m.lit.setMatrixAt(i, _o.matrix); m.glow.setMatrixAt(i, _o.matrix);
    }
    for (const [k, m] of this.projMesh) { m.lit.count = m.glow.count = Math.min(counts[k], m.lit.instanceMatrix.count); m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }
  private drawPicks() {
    const counts = this.pickCounts; counts.clear();
    for (const p of this.picks) {
      if (!p.alive) continue;
      const key = p.key;
      const m = this.pickMesh.get(key); if (!m) continue;
      const i = counts.get(key) ?? 0; if (i >= m.lit.instanceMatrix.count) continue; counts.set(key, i + 1);
      _o.position.set(p.x, p.y + (p.kind === "coin" ? 0 : Math.sin(p.t * 3) * 0.15), p.z); _o.rotation.set(0, p.t * 3, 0); _o.scale.setScalar(p.kind === "heart" ? 1.2 : 1); _o.updateMatrix();
      m.lit.setMatrixAt(i, _o.matrix); m.glow.setMatrixAt(i, _o.matrix);
      if (p.kind !== "coin") this.blobs.add(p.x, p.z, 0.4);
    }
    for (const [k, m] of this.pickMesh) { const n = counts.get(k) ?? 0; m.lit.count = m.glow.count = n; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- the camera
  private updateCamera(dt: number) {
    const c = this.camera, H = this.hero;
    this.fovKick = damp(this.fovKick, 0, 0.08, dt);
    this.updateFov();
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const F = this.camRay(_v1);
    const riding = !!this.garage.riding;
    const piv = _v2.set(H.x, H.y + (riding ? 2.2 : 1.6), H.z);
    const dist = (riding ? 7.2 : this.camDist) * (this.aimHeld ? 0.62 : 1);
    const sh = this.camera.aspect < 0.8 ? 0.7 : 1.05;
    // the play camera: over the right shoulder, a little above
    let tx = piv.x - F.x * dist - F.z * sh, ty = Math.max(0.5, piv.y - F.y * dist + 0.6), tz = piv.z - F.z * dist + F.x * sh;
    // trees and walls between you and the camera pull it in close
    if (this.arena && (this.mode === "play" || this.mode === "down")) {
      const dx = tx - piv.x, dy = ty - piv.y, dz = tz - piv.z, L = Math.hypot(dx, dy, dz) || 1;
      const hit = this.arena.rayBlock(piv.x, piv.y, piv.z, dx / L, dy / L, dz / L, L);
      if (hit < L) { const k = Math.max(0.12, (hit - 0.4) / L); tx = piv.x + dx * k; ty = piv.y + dy * k; tz = piv.z + dz * k; }
    }
    let lx = tx + F.x * 10, ly = ty + F.y * 10, lz = tz + F.z * 10;
    let px = tx, py = ty, pz = tz;
    const cn = this.cine;
    if (this.photoCam) { const P = this.photoCam; px = P[0]; py = P[1]; pz = P[2]; lx = P[3]; ly = P[4]; lz = P[5]; }
    else if (this.mode === "attract") {
      const a = this.t * 0.07, R = 13;
      px = Math.sin(a) * R; pz = Math.cos(a) * R; py = 4.6 + Math.sin(this.t * 0.2) * 1.2; lx = H.x * 0.25; ly = 1.6; lz = H.z * 0.25;
    } else if (cn) {
      const k = clamp(cn.t / cn.dur, 0, 1), e = k * k * (3 - 2 * k);
      if (cn.kind === "intro") {
        // sweep in from the landmark side, high over the backdrop, down behind the hero
        const a0 = 0.9 + Math.PI * 0.15, a1 = Math.atan2(tx - H.x, tz - H.z), R0 = 70, R1 = Math.hypot(tx - H.x, tz - H.z);
        const a = lerp(a0, a1 + (a1 - a0 > Math.PI ? -Math.PI * 2 : a1 - a0 < -Math.PI ? Math.PI * 2 : 0), e), R = lerp(R0, R1, e);
        px = H.x + Math.sin(a) * R; pz = H.z + Math.cos(a) * R; py = lerp(42, ty, e);
        const lk = Math.min(1, k * 1.6);
        lx = lerp(Math.sin(0.9) * 80, lx, lk); ly = lerp(14, ly, lk); lz = lerp(-Math.cos(0.9) * 80, lz, lk);
      } else if (cn.kind === "phase") {
        // a quick crane up and over to show where the job is
        const up = Math.sin(k * Math.PI);
        px = tx + up * (H.x - tx) * 0.3; py = ty + up * 7; pz = tz + up * (H.z - tz) * 0.3;
        lx = lerp(lx, cn.x, up); ly = lerp(ly, 1, up); lz = lerp(lz, cn.z, up);
      } else if (cn.kind === "boss") {
        const b = this.horde.boss; const bx = b?.x ?? cn.x, bz = b?.z ?? cn.z, S = b?.def.scale ?? 3;
        const dx = H.x - bx, dz = H.z - bz, L = Math.hypot(dx, dz) || 1;
        const up = Math.sin(k * Math.PI);
        px = lerp(tx, bx + dx / L * S * 3.2 + dz / L * 3, up); pz = lerp(tz, bz + dz / L * S * 3.2 - dx / L * 3, up); py = lerp(ty, 1.2, up);
        lx = lerp(lx, bx, up); ly = lerp(ly, S * 1.9, up); lz = lerp(lz, bz, up);
      } else if (cn.kind === "kill") {
        const a = cn.a + k * 1.4, R = 6.5;
        px = cn.x + Math.sin(a) * R; pz = cn.z + Math.cos(a) * R; py = 2.6 + k * 1.2; lx = cn.x; ly = 1.2; lz = cn.z;
        const back = clamp((k - 0.8) / 0.2, 0, 1); px = lerp(px, tx, back); py = lerp(py, ty, back); pz = lerp(pz, tz, back);
      } else if (cn.kind === "clear") {
        const a = cn.a + Math.PI + k * 2.2, R = 5 + k * 6;
        px = H.x + Math.sin(a) * R; pz = H.z + Math.cos(a) * R; py = 1.8 + k * 6; lx = H.x; ly = 1.3; lz = H.z;
      } else if (cn.kind === "night" || cn.kind === "dawn") {
        // crane up over the camp to the sky (the moon rising, or the sun coming up), then back down behind you
        const up = Math.sin(k * Math.PI), a = cn.a + Math.PI + k * 0.9;
        px = lerp(tx, Math.sin(a) * 14, up); pz = lerp(tz, Math.cos(a) * 14, up); py = lerp(ty, 6 + up * 5, up);
        lx = lerp(lx, 0, up); ly = lerp(ly, 2 + up * 9, up); lz = lerp(lz, 0, up);
      } else if (cn.kind === "down") {
        px = H.x + Math.sin(cn.a) * 2; pz = H.z + Math.cos(cn.a) * 2; py = 3 + e * 14; lx = H.x; ly = 0.5; lz = H.z;
      }
    }
    // ease, then shake
    const snap = !cn && this.mode === "play";
    const hl = snap ? 0.02 : 0.08;
    this.camPos.set(damp(this.camPos.x, px, hl, dt), damp(this.camPos.y, py, hl, dt), damp(this.camPos.z, pz, hl, dt));
    if (snap) this.camPos.set(px, py, pz);
    this.camLook.set(damp(this.camLook.x, lx, hl, dt), damp(this.camLook.y, ly, hl, dt), damp(this.camLook.z, lz, hl, dt));
    if (snap || this.photoCam) this.camLook.set(lx, ly, lz);
    const s = this.shake * 0.35;
    c.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    c.lookAt(this.camLook);
    ear.x = c.position.x; ear.y = c.position.y; ear.z = c.position.z;
    _v3.set(1, 0, 0).applyQuaternion(c.quaternion); ear.rx = _v3.x; ear.rz = _v3.z;
  }

  // ---------------------------------------------------------------- the 2D layer: numbers, hit markers, the radar, arrows
  private project(x: number, y: number, z: number, out: THREE.Vector3) { out.set(x, y, z).project(this.camera); return out.z < 1 && out.z > -1; }
  private drawOverlay() {
    const o = this.octx, W = this.w, Hh = this.h;
    o.clearRect(0, 0, W, Hh);
    if (this.mode === "attract") return;
    // damage numbers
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
    // hit marker on the cross-hairs
    if (this.hitMark > 0) {
      const cx = W / 2, cy = Hh / 2, r = 9 + (1 - this.hitMark) * 6;
      o.strokeStyle = this.hitHead ? `rgba(255,80,80,${this.hitMark})` : `rgba(255,255,255,${this.hitMark})`; o.lineWidth = 3;
      o.beginPath(); for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.moveTo(cx + ax * r, cy + ay * r); o.lineTo(cx + ax * (r + 7), cy + ay * (r + 7)); } o.stroke();
    }
    // which way the hit came from
    if (this.hurtT > 0) {
      const a = this.hurtDir, cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) * 0.3;
      o.strokeStyle = `rgba(255,40,40,${this.hurtT * 0.8})`; o.lineWidth = 10; o.beginPath(); o.arc(cx, cy, R, -Math.PI / 2 - a - 0.35, -Math.PI / 2 - a + 0.35); o.stroke();
    }
    // arrows to the job when it's off screen
    this.obj.targets(_targets);
    let shown = 0;
    for (const t of _targets) {
      if (shown >= 3) break;
      const on = this.project(t.x, 2, t.z, _v1);
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * Hh;
      if (on && sx > 40 && sx < W - 40 && sy > 60 && sy < Hh - 60) continue;
      shown++;
      const a = Math.atan2(t.x - this.hero.x, t.z - this.hero.z) - this.yaw;
      const cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) * 0.4, ax = cx - Math.sin(a) * R, ay = cy - Math.cos(a) * R;
      o.save(); o.translate(ax, ay); o.rotate(-a); o.fillStyle = "rgba(255,210,63,0.9)"; o.strokeStyle = "rgba(0,0,0,0.6)"; o.lineWidth = 2;
      o.beginPath(); o.moveTo(0, -14); o.lineTo(10, 6); o.lineTo(0, 2); o.lineTo(-10, 6); o.closePath(); o.fill(); o.stroke(); o.restore();
    }
    // the radar
    const portrait = W / Hh < 0.8, R = this.touch ? 40 : 60, rx = W - R - 14, ry = (portrait ? 104 : this.touch ? 66 : 146) + R;
    o.save();
    o.beginPath(); o.arc(rx, ry, R, 0, Math.PI * 2); o.fillStyle = "rgba(8,12,24,0.55)"; o.fill(); o.strokeStyle = "rgba(255,255,255,0.35)"; o.lineWidth = 2; o.stroke(); o.clip();
    const sc = R / 34, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const plot = (x: number, z: number, r: number, col: string) => { const dx = x - this.hero.x, dz = z - this.hero.z; const px = -(dx * cy - dz * sy) * sc, pz = -(dx * sy + dz * cy) * sc; o.fillStyle = col; o.fillRect(rx + px - r, ry + pz - r, r * 2, r * 2); };
    for (const z of this.horde.list) if (z.alive) plot(z.x, z.z, z.elite ? 3.5 : z.s > 1.4 ? 3 : 2, z.elite ? "#FFD23F" : "#FF4A4A");
    if (this.horde.boss) plot(this.horde.boss.x, this.horde.boss.z, 6, "#FF3AD8");
    for (const t of _targets) plot(t.x, t.z, 4, "#7CFF4F");
    o.fillStyle = "#FFFFFF"; o.beginPath(); o.moveTo(rx, ry - 7); o.lineTo(rx + 5, ry + 5); o.lineTo(rx - 5, ry + 5); o.closePath(); o.fill();
    o.restore();
  }

  // ---------------------------------------------------------------- the HUD
  private emitHud() {
    const ph = this.phase, plan = this.plan, H = this.hero, w: World | null = this.arena?.w ?? null;
    const g = this.gun();
    let prog = 0, count = "";
    if (ph) {
      const k = ph.kind;
      if (k === "hold" || k === "defend") { prog = (this.wave - (this.toSpawn > 0 || this.horde.alive > 0 ? 1 : 0)) / Math.max(1, this.waves); count = `Wave ${Math.max(1, this.wave)}/${this.waves}`; }
      else if (k === "purge") { prog = this.phaseKills / ph.count; count = `${Math.min(this.phaseKills, ph.count)}/${ph.count}`; }
      else if (k === "elite") { prog = this.elitesDone / ph.count; count = `${this.elitesDone}/${ph.count}`; }
      else if (k === "boss") { const b = this.horde.boss; prog = b ? 1 - b.hp / b.maxHp : 1; count = "Boss"; }
      else { prog = this.obj.done / Math.max(1, this.obj.count); count = `${this.obj.done}/${this.obj.count}`; }
    }
    const b = this.horde.boss, e = this.eliteZ && this.eliteZ.alive ? this.eliteZ : null, d = this.obj.defend;
    const nade = NADES[this.nade], ab = ABILITIES[heroOf(this.heroId).ability];
    this.onHud({
      mode: this.mode, stage: this.stage, title: plan.title, world: w?.name ?? "", accent: w?.accent ?? "#FFD23F",
      phase: this.phaseI, phases: plan.phases.length, phaseName: ph?.name ?? "", goal: ph?.goal ?? "", kind: ph?.kind ?? "hold", prog: clamp(prog, 0, 1), count,
      wave: this.wave, waves: this.waves, breakT: this.breakT,
      hp: Math.round(H.hp), maxHp: Math.round(H.maxHp), shield: this.shield, x2: this.x2,
      coins: this.coins, combo: this.combo, kills: this.stageKills,
      slot: this.slot, slots: [GUNS[this.loadout[0]], GUNS[this.loadout[1]]].map((x) => ({ name: x.name, color: x.color })),
      power: this.power ? { name: GUNS[this.power.id].name, color: GUNS[this.power.id].color, t: this.power.t / POWER_TIME } : null,
      nade: { id: this.nade, icon: nade.icon, name: nade.name, ready: 1 - this.nadeCd[this.nade] / (nade.cd * this.stats.nadeCd) },
      ability: { name: ab.name, icon: ab.icon, ready: this.abilityCd <= 0 ? 1 : 1 - this.abilityCd / (ab.cd * this.stats.abilityCd), active: this.tesla > 0 || this.shadowT > 0 || this.orbital.t > 0 || this.turret.t > 0 || this.decoy.t > 0 },
      boss: b && b.move !== "intro" ? { name: b.name, hp: b.hp / b.maxHp } : null,
      elite: e ? { name: e.elite ?? "", hp: e.hp / e.maxHp } : null,
      obj: d ? { name: d.kind === "bus" ? "Evac Bus" : d.kind === "barricade" ? "Barricade" : "Radio Van", hp: d.hp / d.max } : null,
      aimOn: this.aimOn,
      fire: { fuel: this.camp.k, safe: Math.hypot(H.x, H.z) <= this.camp.safeR, dark: this.darkHurt, out: this.camp.fuel <= 0, near: Math.hypot(H.x, H.z) < 3.6 },
      night: this.night, nightNo: this.lastNight, isNight: this.nightTo > 0.5,
      carry: this.carry, carryMax: this.carryMax, chopNear: !this.garage.riding && !!this.forest.inReach(H.x, H.z, this.yaw, 2.9),
      ride: (() => { if (this.garage.riding) return null; const r = this.garage.near(H.x, H.z); return r ? { name: r.spec.name, icon: r.spec.icon } : null; })(),
      riding: this.garage.riding ? { name: this.garage.riding.spec.name, hp: this.garage.riding.hp / this.garage.riding.max, speed: Math.abs(this.garage.riding.speed) } : null,
    });
    void g;
  }
  progress() { return { stage: this.stage, phase: this.phaseI, wave: this.wave, done: this.phase?.kind === "purge" ? this.phaseKills : this.phase?.kind === "elite" ? this.elitesDone : this.obj.done }; }

  dispose() {
    this.camp.dispose(); this.forest.dispose(); this.garage.dispose(); this.backLogs.geometry.dispose(); this.backLogs.dispose(); this.axeMesh.geometry.dispose();
    this.stop(); this.gov.dispose();
    this.arena?.dispose(); this.horde.dispose(); this.obj.dispose(); this.fx.dispose(); this.blobs.dispose(); this.heroBatch?.dispose();
    for (const g of this.gunGeos.values()) g.dispose();
    for (const m of [...this.projMesh.values(), ...this.pickMesh.values()]) { m.lit.geometry.dispose(); m.glow.geometry.dispose(); m.lit.dispose(); m.glow.dispose(); }
    this.mats.lit.dispose(); this.mats.glow.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    const w = window as unknown as { __nights?: Game };
    if (w.__nights === this) delete w.__nights;
    void _m2; void HIDE;
  }
}
