// Umbra Legion: Shadow Army 3D — the game. You are the Umbra Knight, marching north up a war road through one realm per
// stage. Each stage is a chain of battles (clear a camp, hold the banner, free the captives, topple the war totems,
// guard the relic cart, survive the horde) and the realm's lord at the end. Your sword swings by itself at whatever is
// close, your sidearm shoots whatever is far; every enemy that falls leaves its soul, and ARISE raises the souls around
// you as shadow soldiers who march behind you and fight for you. Bombs, a dash and the Umbral Burst finish the kit.
// Coins, hearts and power orbs drop from the fallen and from chests by the road. The next battle and the next stage
// begin by themselves; the camera cranes in at the start, swoops over every battlefield, circles the legion when it
// rises, meets every boss face to face and orbits the victory.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { World, type Zone } from "./world";
import { Army, FOE, LOOK, SHADE, type Unit } from "./army";
import { Shots, type ShotKind } from "./shots";
import { Boss } from "./boss";
import { Items } from "./items";
import { RigBatch, Batch, newPose, poseCast, poseDash, poseDie, poseFlinch, poseReset, poseSwing, poseWalk, propMaterial, rigMaterial } from "./rig";
import { bladeModel, knightModel } from "./models";
import { Sprites } from "./fx";
import { chipTex, glowTex, puffTex, sparkTex } from "./tex";
import { stageMinutes, stagePlan, type Leg, type LegKind, type StagePlan } from "./stages";
import { UNIT, type UnitKind } from "./realms";
import { POWERS, armyCap, bladeOf, bombOf, powerOf, sideOf, type BladeId, type BombId, type PowerId, type SideId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type UmbraSfx } from "./sound";
import { UmbraMusic, type Band } from "./music";
import { angDiff, clamp, lerp } from "./rng";

export type Mode = "attract" | "intro" | "play" | "won";
type Phase = "march" | "battle" | "done";
export interface Hud {
  stage: number; stageName: string; realm: string; remix: boolean; leg: number; legs: number; kind: LegKind; legName: string; goal: string; phase: Phase;
  got: number; need: number; dist: number; hold: number; cart: number; hp: number; lives: number; maxLives: number; coins: number;
  army: number; cap: number; souls: number; bombN: number; bombMax: number; bombCharge: number; bomb: BombId; bombKinds: BombId[]; burst: number; dashCd: number;
  powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; mode: Mode; cine: boolean; foes: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; realm: string; legs: number; minutes: number; remix: boolean; back: boolean }
  | { k: "leg"; no: number; of: number; kind: LegKind; name: string; goal: string; boss: boolean }
  | { k: "battle"; kind: LegKind; name: string } | { k: "legDone"; no: number; of: number; coins: number; kind: LegKind }
  | { k: "stageDone"; n: number; coins: number; name: string } | { k: "toast"; text: string; color: string }
  | { k: "hurt"; angle: number } | { k: "heart"; lives: number } | { k: "outOfHearts" } | { k: "risen"; n: number; army: number } | { k: "armyFull" }
  | { k: "boss"; name: string } | { k: "bossPhase"; n: number } | { k: "bossDown"; name: string } | { k: "checkpoint" } | { k: "cartLost" } | { k: "burst" };
export interface GameOptions {
  stage: number; leg: number; lives: number; coins: number; autoArise: boolean;
  blade: BladeId; side: SideId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, leg: number) => void; onTotals?: (legs: number, bosses: number, kills: number, risen: number, secs: number) => void;
}
type CineKind = "intro" | "battle" | "arise" | "boss" | "bossDown" | "won" | "burst";
interface Cine { kind: CineKind; t: number; dur: number; a: number; x: number; z: number }
interface Spawn { kind: UnitKind; x: number; z: number; elite: boolean }
interface Bomb { on: boolean; id: BombId; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
interface Field { on: boolean; kind: "fire" | "hole"; x: number; z: number; r: number; t: number; life: number; dmg: number; tick: number }
interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
interface Patrol { z: number; done: boolean; n: number }

const SIDE_SHOT: Record<SideId, ShotKind> = { xbow: "bolt", staff: "orb", rune: "rune", cannon: "ball", storm: "bolt", repeater: "bolt", dragon: "fire", eclipse: "eclipse" };
const KIND_GOAL: Record<LegKind, string> = {
  clear: "Defeat the camp's army", hold: "Stand in the banner circle until the bar fills", rescue: "Break the cages and free the captives",
  siege: "Topple the war totems (they keep calling soldiers)", escort: "Stay by the relic cart so it rolls on", horde: "Survive the great horde", boss: "Defeat the realm lord",
};
const KNIGHT_A = new THREE.Color("#3a3550"), KNIGHT_B = new THREE.Color("#9a6aff");
const P = newPose(), tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), LOOKAT = new THREE.Vector3();
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const CAP: Record<Quality, number> = { low: 70, medium: 100, high: 130 };
const BOMB_HEX = Object.fromEntries(["soul", "fire", "frost", "thunder", "hole", "meteor"].map((id) => [id, new THREE.Color(bombOf(id as BombId).color).getHex()])) as Record<BombId, number>;

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  quality: Quality; private pr: number; gov: FrameGovernor; phone: boolean; low: boolean;
  w = 1; h = 1; private raf = 0; private last = 0; private running = false;
  world: World; army: Army; shots: Shots; boss: Boss; items: Items; music = new UmbraMusic();
  glow: Sprites; sparks: Sprites; puffs: Sprites; chips: Sprites; streaks: Sprites;
  plan!: StagePlan; leg!: Leg; stage = 1; legI = 0; zones: Zone[] = []; zone: Zone | null = null; diff = 1;
  mode: Mode = "attract"; phase: Phase = "march"; phaseT = 0; cine: Cine | null = null; slow = 1; private slowT = 0; time = 0; private pendT = -1; private pendWhat = "";
  // the knight
  kx = 0; kz = 0; kY = 0; kYaw = 0; kYawMove = 0; private kvx = 0; private kvz = 0; hp = 100; maxHp = 100; private inv = 0; kAlive = true; private downT = 0; private calmT = 0;
  private swingT = -1; private swingDur = 0.4; private combo = 0; private swingHit = false; private swingCd = 0; private sideCd = 0; private dashT = 0; dashCd = 0; private dashX = 0; private dashZ = 0;
  private hurtFlash = 0; private castT = -1; private slowK = 0; private stepT = 0;
  lives = START_LIVES; coins = 0; burst = 0; powers: Record<PowerId, number> = { rage: 0, haste: 0, shield: 0, magnet: 0, double: 0, frenzy: 0, surge: 0 };
  bombN = 0; private bombT = 0; private bombs: Bomb[] = []; private fields: Field[] = []; slowFoes = 0;
  autoArise = true; armyCap = 8;
  // the battle
  private queue: Spawn[] = []; private waveI = 0; private waveT = 0; private waveLeft = 0; private legKills = 0; private legTotal = 0; private freed = 0; private toppled = 0; holdActive = false; holdR = 7; private held = 0;
  private patrols: Patrol[] = []; private legCoins = 0; private stageCoins = 0; private eliteLeft = 0;
  private kills = 0; private risenN = 0; private legsN = 0; private bossesN = 0; private secs = 0; private hudT = 0;
  // input
  keys = new Set<string>(); moveX = 0; moveY = 0; bot = false; noOverlay = false; touch = false;
  private botT = 0; private botX = 0; private botZ = 0;
  // looks
  private knight: RigBatch; private bladeB = new Map<BladeId, Batch>(); private kMat = rigMaterial("umbra-knight"); private bladeMat: THREE.Material;
  private camYaw = 0; private camD = 14; private camH = 11; private shake = 0; private camX = 0; private camY = 10; private camZ = -12; private lookX = 0; private lookY = 0; private lookZ = 0;
  private pops: Pop[] = []; private lastSfx = new Map<string, number>(); private bladeHex = 0xb48aff;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.className = "ul-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "ul-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.3, 1100);
    this.world = new World(this.scene, this.low);
    const fx = this.world.root;
    this.glow = new Sprites(fx, glowTex(), this.low ? 260 : 520, true);
    this.sparks = new Sprites(fx, sparkTex(), this.low ? 200 : 420, true);
    this.puffs = new Sprites(fx, puffTex(), this.low ? 140 : 300, false);
    this.chips = new Sprites(fx, chipTex(), this.low ? 120 : 260, false);
    this.streaks = new Sprites(fx, sparkTex(), this.low ? 120 : 260, true);
    this.army = new Army(this, fx, CAP[this.quality]);
    this.shots = new Shots(this, fx, this.world.time);
    this.boss = new Boss(this, fx);
    this.items = new Items(this, fx, this.world.time);
    this.knight = new RigBatch(knightModel(), 1, this.kMat, fx);
    this.bladeMat = propMaterial();
    for (let i = 0; i < 6; i++) this.bombs.push({ on: false, id: "soul", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 });
    for (let i = 0; i < 6; i++) this.fields.push({ on: false, kind: "fire", x: 0, z: 0, r: 1, t: 0, life: 1, dmg: 0, tick: 0 });
    for (let i = 0; i < 28; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins;
    this.setLoadout(opts, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __umbra: this });
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get blade() { return bladeOf(this.opts.blade); }
  get side() { return sideOf(this.opts.side); }
  get bombDef() { return bombOf(this.opts.bomb); }
  get bombMax() { return 3; }
  private get bombRecharge() { return this.bombDef.recharge * (1 - this.up("recharge") * 0.08); }
  setLoadout(o: { blade: BladeId; side: SideId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; autoArise: boolean }, first = false) {
    Object.assign(this.opts, { blade: o.blade, side: o.side, bomb: o.bomb, bombKinds: [...o.bombKinds], upgrades: { ...o.upgrades }, autoArise: o.autoArise });
    this.autoArise = o.autoArise;
    this.armyCap = Math.min(armyCap(this.up("legion")), CAP[this.quality] - 24);
    if (first) this.bombN = this.bombMax;
    const was = this.maxHp; this.maxHp = Math.round(260 * (1 + this.up("vitality") * 0.15) * (1 + this.diff * 0.06));
    this.hp = first ? this.maxHp : clamp(this.hp + (this.maxHp - was), 1, this.maxHp);
    this.bladeHex = new THREE.Color(bladeOf(o.blade).glow).getHex();
    if (!this.bladeB.has(o.blade)) { const b = bladeOf(o.blade); this.bladeB.set(o.blade, new Batch(bladeModel(o.blade, b.color, b.glow), this.bladeMat, 1, this.world.root)); }
  }
  setBomb(id: BombId) { if (!this.opts.bombKinds.includes(id)) return; this.opts.bomb = id; }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.moveX = 0; this.moveY = 0; }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    if (dt <= 0.001) return; // also covers a clock that went backwards after a pause
    this.last = now; this.frame(dt); this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); if (!this.noOverlay) this.drawOverlay(); }
  play() { this.load(this.stage, this.legI, "intro"); }
  restartLeg() { if (this.mode === "attract") return; this.load(this.stage, this.legI, "intro"); }

  // ---------------------------------------------------------------- stages and battles
  load(n: number, legI: number, mode: "attract" | "intro") {
    const keepArmy = mode !== "attract" && this.mode !== "attract" && this.army.shades > 0;
    const carried: UnitKind[] = [];
    if (keepArmy) for (const u of this.army.units) if (u.on && u.side === SHADE && u.state !== 1) carried.push(u.kind);
    this.stage = n; this.plan = stagePlan(n); this.diff = this.plan.diff; this.legI = clamp(legI, 0, this.plan.legs.length - 1); this.leg = this.plan.legs[this.legI];
    this.mode = mode; this.bot = mode === "attract"; this.cine = null; this.slow = 1; this.slowT = 0; this.pendT = -1;
    const R = this.plan.realm, W = this.world;
    // the battlefields along the road
    W.setRoad(this.plan.seed);
    this.zones = []; let z = 0;
    for (const l of this.plan.legs) { z += l.len; const r = l.kind === "boss" ? 30 : l.kind === "horde" || l.kind === "hold" ? 26 : 22; this.zones.push({ x: W.roadX(z), z, r, camp: l.kind !== "boss" && l.kind !== "escort" }); }
    W.build(R, this.plan.seed, this.zones);
    this.scene.fog = new THREE.Fog(R.fog, R.fogNear, R.fogFar * (this.phone ? 0.9 : 1));
    this.renderer.setClearColor(R.fog);
    this.army.clear(); this.shots.clear(); this.boss.clear(); this.items.clear(); this.items.paintTotems(this.plan.foe.faction.body, this.plan.foe.faction.trim);
    for (const b of this.bombs) b.on = false; for (const f of this.fields) f.on = false; for (const p of this.pops) p.on = false;
    this.glow.clear(); this.sparks.clear(); this.puffs.clear(); this.chips.clear(); this.streaks.clear();
    // the knight starts on the last battlefield (or at the start of the road)
    const sz = this.legI === 0 ? 4 : this.zones[this.legI - 1].z + 6;
    this.kx = W.roadX(sz); this.kz = sz; this.kY = W.height(this.kx, this.kz); this.kYaw = W.roadYaw(sz); this.kYawMove = this.kYaw; this.kvx = this.kvz = 0;
    this.setLoadout(this.opts);
    this.hp = this.maxHp; this.kAlive = true; this.downT = 0; this.inv = 0; this.swingT = -1; this.dashT = 0; this.castT = -1; this.slowK = 0;
    for (const p of POWERS) this.powers[p.id] = 0;
    this.burst = 0; this.bombN = this.bombMax; this.bombT = 0;
    // the shadows you bring: the ones still standing, or a veteran guard at a new stage
    const guard = carried.length ? carried.slice(0, this.armyCap) : (Array.from({ length: Math.min(this.armyCap, 4 + this.up("legion") * 2) }, (_, i) => (i % 3 === 2 ? "spear" : "grunt") as UnitKind));
    const look = LOOK[R.id] ?? "beast";
    guard.forEach((k, i) => { const a = this.kYaw + Math.PI + (i - guard.length / 2) * 0.3, d = 2.5 + (i % 3) * 1.4; const u = this.army.spawn(SHADE, k, look, "#c8a8ff", "#2a1a40", "#5a3a8a", this.kx + Math.sin(a) * d, this.kz + Math.cos(a) * d); if (u) u.state = 0; });
    this.startMarch();
    this.camYaw = this.kYaw; this.snapCam();
    this.music.play({ band: R.band as Band, bpm: this.bandBpm(), root: R.root, seed: this.plan.seed, heat: 0 });
    if (mode === "intro") {
      this.cine = { kind: "intro", t: 0, dur: 3.6, a: 0, x: this.zones[this.legI].x, z: this.zones[this.legI].z };
      this.sfxAt("horn", this.kx, this.kz, 0.8);
      this.ev({ k: "stage", n, name: this.plan.name, realm: R.name, legs: this.plan.legs.length, minutes: stageMinutes(this.plan), remix: this.plan.remix, back: this.legI > 0 });
      this.opts.onCheckpoint(n, this.legI);
      this.stageCoins = 0;
    }
  }
  private bandBpm() { const b = this.plan.realm.band; return b === "forge" ? 146 : b === "grave" || b === "marsh" ? 96 : b === "storm" || b === "jungle" ? 132 : b === "citadel" ? 124 : 116; }
  private startMarch() {
    this.leg = this.plan.legs[this.legI]; this.zone = this.zones[this.legI];
    this.phase = "march"; this.phaseT = 0; this.queue.length = 0; this.waveI = 0; this.waveT = 0; this.legKills = 0; this.freed = 0; this.toppled = 0; this.held = 0; this.holdActive = false; this.legCoins = 0;
    this.legTotal = 0; for (const w of this.leg.waves) for (const [, c] of w.units) this.legTotal += c;
    this.eliteLeft = this.leg.elite;
    // patrols on the road and chests by it
    const z0 = this.legI === 0 ? 0 : this.zones[this.legI - 1].z, z1 = this.zone.z - this.zone.r;
    this.patrols = [];
    const len = z1 - z0;
    const np = Math.min(5, Math.floor(len / 60));
    if (len > 70) for (let k = 1; k <= np; k++) this.patrols.push({ z: z0 + (len * k) / (np + 1), done: false, n: 5 + Math.floor(this.diff * 0.8) + k });
    for (let cz = z0 + 30; cz < z1 - 10; cz += 48) { const side = (Math.floor(cz / 48) % 2) * 2 - 1; this.items.chest(this.world.roadX(cz) + side * 5.2, cz); }
    this.ev({ k: "leg", no: this.legI + 1, of: this.plan.legs.length, kind: this.leg.kind, name: this.leg.name, goal: KIND_GOAL[this.leg.kind], boss: this.leg.kind === "boss" });
    if (this.music.playing) this.music.setHeat(0);
  }
  private startBattle() {
    const L = this.leg, Z = this.zone!;
    this.phase = "battle"; this.phaseT = 0; this.waveI = 0; this.waveT = 0;
    this.sfxAt("war_cry", Z.x, Z.z, 0.9); this.sfxAt("drums", Z.x, Z.z, 0.8);
    if (L.kind === "hold") this.items.banner(Z.x, Z.z);
    if (L.kind === "rescue") for (let i = 0; i < L.captives; i++) { const a = (i / L.captives) * Math.PI * 2 + 0.6, d = Z.r * 0.55; this.items.cage(Z.x + Math.sin(a) * d, Z.z + Math.cos(a) * d, 120 * (1 + this.diff * 0.25)); }
    if (L.kind === "siege") for (let i = 0; i < L.towers; i++) { const a = (i / L.towers) * Math.PI * 2 + 0.3, d = Z.r * 0.62; this.items.totem(Z.x + Math.sin(a) * d, Z.z + Math.cos(a) * d, 420 * (1 + this.diff * 0.3)); }
    if (L.kind === "escort") this.items.cart(this.world.roadX(Z.z - 6), Z.z - 6, 900 * (1 + this.diff * 0.2), 70 + this.diff * 6);
    this.queueWave(0);
    if (L.kind === "boss") {
      const F = this.plan.foe, bz = Z.z + Z.r * 0.5, bx = this.world.roadX(bz);
      this.boss.spawn(this.plan.realm.boss, this.plan.realm.bossName, bx, bz, F.faction.body, F.faction.trim);
      this.cine = { kind: "boss", t: 0, dur: 3.4, a: 0, x: bx, z: bz };
      this.sfxAt("boss_intro", bx, bz, 1);
      this.ev({ k: "boss", name: this.plan.realm.bossName });
      this.music.setHeat(2);
    } else {
      if (this.mode !== "attract") this.cine = { kind: "battle", t: 0, dur: 2.4, a: Math.atan2(this.kx - Z.x, this.kz - Z.z), x: Z.x, z: Z.z };
      this.ev({ k: "battle", kind: L.kind, name: L.name });
      this.music.setHeat(1);
    }
  }
  private queueWave(i: number) {
    const L = this.leg, Z = this.zone!, w = L.waves[i % L.waves.length];
    let a = w.from * Math.PI * 2;
    const ka = Math.atan2(this.kx - Z.x, this.kz - Z.z);
    if (Math.abs(angDiff(a, ka)) < 1.2) a += Math.PI;
    const mult = L.kind === "hold" && i >= L.waves.length ? 0.6 : 1;
    let n = 0;
    for (const [kind, c] of w.units) {
      for (let k = 0; k < Math.max(1, Math.round(c * mult)); k++) {
        const aa = a + (Math.random() - 0.5) * 1.1, d = Z.r - 2 - Math.random() * 5;
        const elite = this.eliteLeft > 0 && (kind !== "grunt" || Math.random() < 0.2) && Math.random() < 0.5; if (elite) this.eliteLeft--;
        this.queue.push({ kind, x: Z.x + Math.sin(aa) * d, z: Z.z + Math.cos(aa) * d, elite }); n++;
      }
    }
    this.waveLeft = n; this.waveI = i + 1; this.waveT = 0;
  }
  private spawnFoe(kind: UnitKind, x: number, z: number, elite: boolean) {
    const F = this.plan.foe.faction;
    const u = this.army.spawn(FOE, kind, LOOK[this.plan.foe.id] ?? "beast", F.eye, F.body, F.trim, x, z, elite, this.legI);
    if (u) { u.yaw = Math.atan2(this.kx - x, this.kz - z); this.puffs.spawn(x, u.y + 0.2, z, 0, 0.6, 0, 0.6, 0.6, 1.6, 0x6a5a4a, 0.4); }
    return u;
  }
  private updateBattle(dt: number) {
    const L = this.leg, Z = this.zone!, A = this.army;
    // let queued soldiers in, a few per frame, while there's room
    let budget = 5;
    while (this.queue.length && budget-- > 0 && A.foes + A.shades < A.cap - 2) { const s = this.queue.pop()!; this.spawnFoe(s.kind, s.x, s.z, s.elite); }
    this.waveT += dt;
    const moreWaves = L.kind === "hold" ? this.held < L.holdT : this.waveI < L.waves.length;
    if (moreWaves && !this.queue.length) {
      const w = L.waves[this.waveI % L.waves.length];
      if ((this.waveT > w.delay && A.foes < Math.max(4, this.waveLeft * 0.35)) || this.waveT > w.delay + 18) { this.queueWave(this.waveI); this.sfxAt("horn", Z.x, Z.z, 0.6); if (this.mode !== "attract") this.ev({ k: "toast", text: "More soldiers coming!", color: "#ffb84a" }); }
    }
    // the objective
    let won = false;
    switch (L.kind) {
      case "clear": case "horde": won = !moreWaves && !this.queue.length && A.foes === 0; break;
      case "hold": {
        this.holdActive = this.kAlive && Math.hypot(this.kx - this.items.bannerX, this.kz - this.items.bannerZ) < this.holdR;
        if (this.holdActive) { const before = Math.floor(this.held); this.held += dt; if (Math.floor(this.held) !== before && Math.floor(this.held) % 5 === 0) this.sfxAt("hold_tick", this.kx, this.kz, 0.6); }
        won = this.held >= L.holdT; break;
      }
      case "rescue": won = this.items.cagesLeft() === 0; break;
      case "siege": won = this.items.totemsLeft() === 0 && A.foes === 0 && !this.queue.length; break;
      case "escort": won = this.items.cartOn && this.items.cartDist >= this.items.cartGo; break;
      case "boss": won = false; break;
    }
    if (won) this.legWon();
  }
  private legWon() {
    const L = this.leg, Z = this.zone!;
    this.phase = "done"; this.phaseT = 0; this.queue.length = 0;
    // whoever is left breaks and runs
    for (const u of this.army.units) if (u.on && u.side === FOE && u.state === 0) { u.hp = 0; this.army.hit(u, 1, Z.x, Z.z, 4, 2); }
    this.items.clearBattle();
    const bonus = Math.round((40 + this.diff * 22) * (L.kind === "boss" ? 4 : 1));
    this.addCoins(bonus);
    this.legsN++; this.sfxAt("leg_clear", this.kx, this.kz, 1);
    this.setSlow(0.35, 0.9);
    this.ev({ k: "legDone", no: this.legI + 1, of: this.plan.legs.length, coins: this.legCoins, kind: L.kind });
    this.music.setHeat(0);
    if (this.legI + 1 >= this.plan.legs.length) {
      // the stage is won
      this.bossesN++;
      this.mode = this.mode === "attract" ? "attract" : "won";
      this.cine = { kind: "won", t: 0, dur: 5.2, a: this.kYaw + Math.PI, x: this.kx, z: this.kz };
      this.sfxAt("stage_clear", this.kx, this.kz, 1);
      if (this.mode === "won") {
        this.ev({ k: "stageDone", n: this.stage, coins: this.stageCoins, name: this.plan.name });
        this.opts.onCheckpoint(this.stage + 1, 0);
        this.opts.onTotals?.(this.legsN, this.bossesN, this.kills, this.risenN, Math.round(this.secs)); this.legsN = this.bossesN = this.kills = this.risenN = 0; this.secs = 0;
      }
      this.pend(5.4, "nextStage");
    } else {
      if (this.mode !== "attract") { this.opts.onCheckpoint(this.stage, this.legI + 1); this.ev({ k: "checkpoint" }); }
      this.pend(2.2, "nextLeg");
    }
  }
  private ev(e: GameEvent) { if (this.mode !== "attract") this.opts.onEvent(e); }
  private pend(t: number, what: string) { this.pendT = t; this.pendWhat = what; }

  // ---------------------------------------------------------------- the frame
  frame(dt: number) {
    const real = dt;
    if (this.slowT > 0) { this.slowT -= real; if (this.slowT <= 0) this.slow = 1; }
    const cs = this.cine && (this.cine.kind === "arise" || this.cine.kind === "bossDown" || this.cine.kind === "burst") ? Math.min(this.slow, 0.55) : this.slow;
    const gdt = dt * cs;
    this.time += gdt;
    if (this.mode === "play") this.secs += real;
    // pending steps
    if (this.pendT > 0) { this.pendT -= real; if (this.pendT <= 0) this.doPending(); }
    // the cinematic shot (input waits)
    if (this.cine) { this.cine.t += real; if (this.cine.t >= this.cine.dur) this.endCine(); }
    const control = !this.cine || this.cine.kind === "arise" || this.cine.kind === "burst";
    if (this.bot) this.botThink(real);
    this.updateKnight(gdt, control && this.mode !== "won");
    // the road and the battle
    if (this.phase === "march" && this.zone) {
      this.phaseT += gdt;
      for (const p of this.patrols) if (!p.done && this.kz > p.z - 34) {
        p.done = true;
        const units = this.plan.foe.faction.units;
        for (let i = 0; i < p.n; i++) { const z = p.z + 4 + Math.random() * 8, x = this.world.roadX(z) + (Math.random() - 0.5) * 8; this.spawnFoe(i === 0 && this.diff > 3 ? units[1] : units[0], x, z, false); }
        this.sfxAt("war_cry", this.world.roadX(p.z), p.z, 0.6);
      }
      // guide wisps up the road
      if (Math.random() < gdt * 5) { const z = this.kz + 6 + Math.random() * 18; if (z < this.zone.z) this.glow.spawn(this.world.roadX(z) + (Math.random() - 0.5) * 2, this.world.height(this.world.roadX(z), z) + 0.6, z, 0, 0.5, 1.2, 1.4, 0.5, 0.2, 0xb48aff, 0.8); }
      if (Math.hypot(this.kx - this.zone.x, this.kz - this.zone.z) < this.zone.r - 3 || this.kz > this.zone.z) this.startBattle();
    } else if (this.phase === "battle") { this.phaseT += gdt; this.updateBattle(gdt); }
    else this.phaseT += gdt;
    this.army.update(gdt);
    this.shots.update(gdt);
    this.boss.update(gdt);
    this.items.update(gdt);
    this.updateBombs(gdt);
    for (const p of POWERS) if (this.powers[p.id] > 0) this.powers[p.id] = Math.max(0, this.powers[p.id] - gdt);
    if (this.slowFoes > 0) this.slowFoes -= gdt;
    this.glow.update(gdt); this.sparks.update(gdt); this.puffs.update(gdt); this.chips.update(gdt); this.streaks.update(gdt);
    for (const p of this.pops) if (p.on) { p.t += real; p.y += real * 1.4; if (p.t > 1.1) p.on = false; }
    this.updateCamera(real);
    this.world.update(real, this.camera, this.kx, this.kz, true);
    this.army.draw(); this.boss.draw(); this.drawKnight();
    this.hudT -= real;
    if (this.hudT <= 0 && this.mode !== "attract") { this.hudT = 0.1; this.opts.onHud(this.makeHud()); }
  }
  private doPending() {
    const w = this.pendWhat; this.pendWhat = "";
    if (w === "nextLeg") { this.legI++; this.startMarch(); }
    else if (w === "nextStage") {
      if (this.mode === "attract") { this.load(this.stage, 0, "attract"); return; }
      this.load(this.stage + 1, 0, "intro");
    } else if (w === "revive") this.revive();
    else if (w === "retry") { this.lives = START_LIVES; this.opts.onLives(this.lives); this.load(this.stage, this.legI, "intro"); }
    else if (w === "retryLeg") this.load(this.stage, this.legI, "intro");
  }
  private endCine() {
    const c = this.cine!; this.cine = null;
    if (c.kind === "intro" && this.mode === "intro") this.mode = "play";
    if (c.kind === "bossDown") this.legWon();
  }
  setSlow(k: number, secs: number) { this.slow = k; this.slowT = secs; }

  // ---------------------------------------------------------------- the knight
  private updateKnight(dt: number, control: boolean) {
    const W = this.world;
    this.inv = Math.max(0, this.inv - dt); this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3); this.dashCd = Math.max(0, this.dashCd - dt); this.swingCd -= dt; this.calmT += dt;
    if (this.slowK > 0) this.slowK -= dt;
    // bombs refill
    if (this.bombN < this.bombMax) { this.bombT += dt; if (this.bombT >= this.bombRecharge) { this.bombT = 0; this.bombN++; } }
    if (!this.kAlive) { this.downT += dt; return; }
    // regenerate out of the fight
    if (this.calmT > 4 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.025 * dt);
    // movement: the stick is camera-relative
    let mx = 0, mz = 0;
    if (control) {
      let sx = this.moveX, sy = this.moveY;
      if (this.keys.has("a") || this.keys.has("arrowleft")) sx -= 1; if (this.keys.has("d") || this.keys.has("arrowright")) sx += 1;
      if (this.keys.has("w") || this.keys.has("arrowup")) sy += 1; if (this.keys.has("s") || this.keys.has("arrowdown")) sy -= 1;
      const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
      if (this.bot) { mx = this.botX; mz = this.botZ; }
      else { const c = Math.cos(this.camYaw), s = Math.sin(this.camYaw); mx = sy * s - sx * c; mz = sy * c + sx * s; } // the camera looks along +z, so screen right is world -x
    }
    const haste = this.powers.haste > 0 ? 1.3 : 1;
    let sp = 6.4 * (1 + this.up("swift") * 0.05) * haste * (this.slowK > 0 ? 0.55 : 1) * (this.swingT >= 0 ? 0.55 : 1);
    if (this.kY < W.waterY + 0.15) sp *= 0.7;
    if (this.dashT > 0) {
      this.dashT -= dt; this.kvx = this.dashX * 24; this.kvz = this.dashZ * 24;
      if (Math.random() < dt * 60) this.streaks.spawn(this.kx, this.kY + 1, this.kz, -this.dashX * 2, 0, -this.dashZ * 2, 0.3, 0.9, 0.2, 0xb48aff, 0.8, 0, 0, 6);
    } else {
      const tx = mx * sp, tz = mz * sp, k = Math.min(1, dt * 12);
      this.kvx += (tx - this.kvx) * k; this.kvz += (tz - this.kvz) * k;
    }
    this.kx += this.kvx * dt; this.kz += this.kvz * dt;
    const spd = Math.hypot(this.kvx, this.kvz);
    if (spd > 0.4) { this.kYawMove = Math.atan2(this.kvx, this.kvz); if (this.swingT < 0) this.kYaw += angDiff(this.kYaw, this.kYawMove) * Math.min(1, dt * 12); }
    // keep to the land: out of trees, within the valley, and inside the battle while it lasts
    if (W.solid(this.kx, this.kz, 0.5, this.out)) { this.kx = this.out.x; this.kz = this.out.z; }
    const rx = W.roadX(this.kz); if (Math.abs(this.kx - rx) > 48) this.kx = rx + Math.sign(this.kx - rx) * 48;
    const Z = this.zone;
    if (Z) {
      if (this.phase === "battle") { const dx = this.kx - Z.x, dz = this.kz - Z.z, d = Math.hypot(dx, dz), lim = Z.r + 5 + (this.leg.kind === "escort" ? 80 : 0); if (d > lim && this.leg.kind !== "escort") { this.kx = Z.x + (dx / d) * lim; this.kz = Z.z + (dz / d) * lim; } }
      const back = this.legI === 0 ? -6 : this.zones[this.legI - 1].z - 12; if (this.kz < back) this.kz = back;
    }
    this.kY = W.height(this.kx, this.kz);
    if (W.lava && this.kY < W.waterY + 0.2 && this.mode === "play") this.hurtKnight(10 * dt, this.kx, this.kz, 0, true);
    // footsteps
    if (spd > 1.5) { this.stepT -= dt * spd; if (this.stepT <= 0) { this.stepT = 2.6; this.sfxAt("step", this.kx, this.kz, 0.5, 0.9 + Math.random() * 0.2); if (Math.random() < 0.4) this.puffs.spawn(this.kx, this.kY + 0.1, this.kz, 0, 0.4, 0, 0.5, 0.3, 0.9, 0x8a7a6a, 0.35); } }
    // the sword swings by itself at whatever is close; the sidearm shoots what's far
    this.autoMelee(dt);
    this.autoSide(dt);
    // keys
    if (control && !this.bot) {
      if (this.keys.has(" ")) { this.keys.delete(" "); this.dash(); }
      if (this.keys.has("e") || this.keys.has("q")) { this.keys.delete("e"); this.keys.delete("q"); this.arise(); }
      if (this.keys.has("f") || this.keys.has("b")) { this.keys.delete("f"); this.keys.delete("b"); this.throwBomb(); }
      if (this.keys.has("r")) { this.keys.delete("r"); this.umbralBurst(); }
    }
    if (this.castT >= 0) { this.castT += dt; if (this.castT > 0.7) this.castT = -1; }
  }
  private out = { x: 0, z: 0 };
  private meleeTarget() {
    const reach = this.blade.reach + 0.7;
    const i = this.army.nearest(FOE, this.kx, this.kz, reach + 0.6);
    if (i >= 0) { const u = this.army.units[i]; this.tx = u.x; this.tz = u.z; return true; }
    const B = this.boss; if (B.on && B.hp > 0 && Math.hypot(B.x - this.kx, B.z - this.kz) < reach + B.r) { this.tx = B.x; this.tz = B.z; return true; }
    const t = this.items.nearestTotem(this.kx, this.kz, reach + 1.3); if (t >= 0) { this.tx = this.items.totems[t].x; this.tz = this.items.totems[t].z; return true; }
    const c = this.items.nearestCage(this.kx, this.kz, reach + 1.1); if (c) { this.tx = c.x; this.tz = c.z; return true; }
    const ch = this.items.chestNear(this.kx, this.kz, reach + 0.6); if (ch) { this.tx = ch.x; this.tz = ch.z; return true; }
    return false;
  }
  private tx = 0; private tz = 0;
  private autoMelee(dt: number) {
    const B = this.blade, haste = (this.powers.haste > 0 ? 1.3 : 1) * (1 + this.up("swift") * 0.05);
    if (this.swingT >= 0) {
      this.swingT += dt * haste;
      if (!this.swingHit && this.swingT >= this.swingDur * 0.42) { this.swingHit = true; this.landSwing(); }
      if (this.swingT >= this.swingDur) { this.swingT = -1; this.swingCd = B.rate * 0.25 / haste; }
      return;
    }
    if (this.swingCd > 0 || this.dashT > 0) return;
    if (!this.meleeTarget()) { this.combo = 0; return; }
    this.kYaw = Math.atan2(this.tx - this.kx, this.tz - this.kz);
    this.combo = (this.combo + 1) % 3; this.swingT = 0; this.swingHit = false; this.swingDur = B.rate * (this.combo === 0 ? 1.35 : 1);
    // a little step into the swing
    const l = B.lunge * (this.combo === 0 ? 1.6 : 1); this.kvx += Math.sin(this.kYaw) * l * 6; this.kvz += Math.cos(this.kYaw) * l * 6;
    this.sfxAt(B.heavy || this.combo === 0 ? "swing_heavy" : B.arc > 6 ? "spin" : "swing", this.kx, this.kz, 0.8, 0.9 + Math.random() * 0.2);
  }
  private landSwing() {
    const B = this.blade, A = this.army, finisher = this.combo === 0;
    const dmg = B.dmg * (1 + this.up("might") * 0.12) * (1 + this.diff * 0.12) * (this.powers.rage > 0 ? 2 : 1) * (finisher ? 1.6 : 1);
    const reach = B.reach + (finisher ? 0.5 : 0), arc = B.arc * (finisher && B.arc < 6 ? 1.25 : 1), knock = (B.heavy ? 6 : 2.5) * (finisher ? 1.8 : 1);
    const fx = this.kx, fz = this.kz, yaw = this.kYaw, gc = this.bladeHex;
    const cleave = B.cleave + (finisher ? 3 : 0); let n = 0, anyHit = false;
    A.each(FOE, fx, fz, reach + 0.6, (u, d) => {
      if (n >= cleave) return;
      if (arc < 6 && Math.abs(angDiff(yaw, Math.atan2(u.x - fx, u.z - fz))) > arc / 2 && d > u.r + 0.4) return;
      n++; anyHit = true;
      const crit = Math.random() < 0.12; const dd = dmg * (crit ? 2 : 1);
      A.hit(u, dd, fx, fz, knock, 0);
      this.sparkAt(u.x, u.y + 1.1 * u.scale, u.z, crit ? 0xffe14a : gc, crit ? 6 : 3);
      if (crit || dd > 120) this.pop(u.x, u.y + 2 * u.scale, u.z, Math.round(dd).toString(), crit ? "#ffe14a" : "#ffffff", crit);
      this.burst = Math.min(1, this.burst + 0.004);
    });
    const Bs = this.boss;
    if (Bs.on && Bs.hp > 0 && Math.hypot(Bs.x - fx, Bs.z - fz) < reach + Bs.r + 0.4) { Bs.hit(dmg, fx, fz, 0); anyHit = true; this.sparkAt(Bs.x, Bs.y + Bs.h * 0.6, Bs.z, 0xffb84a, 4); this.burst = Math.min(1, this.burst + 0.006); }
    const t = this.items.nearestTotem(fx, fz, reach + 1.5); if (t >= 0) { this.items.hurtTotem(t, dmg); anyHit = true; }
    if (this.items.strike(fx + Math.sin(yaw) * reach * 0.5, fz + Math.cos(yaw) * reach * 0.5, reach * 0.7, dmg)) anyHit = true;
    // the slash arc
    const steps = arc > 6 ? 16 : 9;
    for (let k = 0; k < steps; k++) { const a = arc > 6 ? (k / steps) * Math.PI * 2 : yaw + (k / (steps - 1) - 0.5) * arc, r = reach * 0.85; this.streaks.spawn(fx + Math.sin(a) * r, this.kY + 1.0 + (k % 2) * 0.1, fz + Math.cos(a) * r, Math.cos(a) * 3 * this.swingDir(), 0, -Math.sin(a) * 3 * this.swingDir(), 0.22, 0.9, 0.3, gc, 0.9, 0, 0, 3); }
    if (anyHit) { this.sfxAt(B.heavy || finisher ? "heavy_hit" : "slash_hit", fx, fz, 0.8); this.calmT = 0; }
    if (B.heavy && finisher) { this.aoe(SHADE, fx + Math.sin(yaw) * 1.5, fz + Math.cos(yaw) * 1.5, 3.6, dmg * 0.6, 6, ""); this.shockRing(fx + Math.sin(yaw) * 1.5, fz + Math.cos(yaw) * 1.5, 5, gc); this.shake = Math.max(this.shake, 0.35); this.sfxAt("slam", fx, fz, 0.8); }
    if (B.id === "sun" && finisher) { this.aoe(SHADE, fx + Math.sin(yaw) * 3, fz + Math.cos(yaw) * 3, 4.2, dmg, 7, ""); this.boomAt(fx + Math.sin(yaw) * 3, this.kY + 0.5, fz + Math.cos(yaw) * 3, 3.5, 0xfff0a8); }
  }
  private swingDir() { return this.combo % 2 ? 1 : -1; }
  private autoSide(dt: number) {
    const S = this.side;
    this.sideCd -= dt * (this.powers.frenzy > 0 ? 3 : 1);
    if (this.sideCd > 0 || this.dashT > 0) return;
    const i = this.army.nearest(FOE, this.kx, this.kz, S.range);
    let tx = 0, tz = 0, ty = 0, ok = false;
    if (i >= 0) { const u = this.army.units[i]; if (Math.hypot(u.x - this.kx, u.z - this.kz) > this.blade.reach + 1.2 || this.swingT < 0) { tx = u.x; tz = u.z; ty = u.y + 1; ok = true; } }
    if (!ok && this.boss.on && this.boss.hp > 0 && Math.hypot(this.boss.x - this.kx, this.boss.z - this.kz) < S.range + this.boss.r) { tx = this.boss.x; tz = this.boss.z; ty = this.boss.y + this.boss.h * 0.6; ok = true; }
    if (!ok) { const t = this.items.nearestTotem(this.kx, this.kz, S.range); if (t >= 0) { const T = this.items.totems[t]; tx = T.x; tz = T.z; ty = this.world.height(T.x, T.z) + 2.5; ok = true; } }
    if (!ok) return;
    this.sideCd = S.rate;
    const dmg = S.dmg * (1 + this.up("might") * 0.12) * (1 + this.diff * 0.12) * (this.powers.rage > 0 ? 2 : 1);
    const ox = this.kx + Math.sin(this.kYaw + 0.5) * 0.5, oz = this.kz + Math.cos(this.kYaw + 0.5) * 0.5, oy = this.kY + 1.3;
    if (S.id === "storm") { this.chainLightning(ox, oy, oz, tx, ty, tz, dmg, S.chain); }
    else for (let p = 0; p < S.pellets; p++) {
      const off = S.pellets > 1 ? (p - (S.pellets - 1) / 2) * S.spread : 0, a = Math.atan2(tx - ox, tz - oz) + off, d = Math.hypot(tx - ox, tz - oz);
      this.shots.fire(SHADE, SIDE_SHOT[S.id], ox, oy, oz, ox + Math.sin(a) * d, ty, oz + Math.cos(a) * d, S.speed, dmg, { splash: S.splash, pierce: S.pierce, homing: S.homing, spread: S.pellets > 1 ? 0 : S.spread });
    }
    this.sfxAt(S.sfx as UmbraSfx, this.kx, this.kz, 0.7, 0.92 + Math.random() * 0.16);
  }
  private chainLightning(x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number, n: number) {
    let ax = x, ay = y, az = z, bx = tx, by = ty, bz = tz, last = -1;
    for (let k = 0; k <= n; k++) {
      const steps = 6;
      for (let s = 0; s <= steps; s++) { const t = s / steps, j = s > 0 && s < steps ? 0.35 : 0; this.streaks.spawn(lerp(ax, bx, t) + (Math.random() - 0.5) * j, lerp(ay, by, t) + (Math.random() - 0.5) * j, lerp(az, bz, t) + (Math.random() - 0.5) * j, 0, 0, 0, 0.16, 0.5, 0.2, 0x9ad8ff, 1); }
      const i = this.army.nearest(FOE, bx, bz, 1.6, -1);
      if (i >= 0) { this.army.hit(this.army.units[i], dmg, ax, az, 1, 2); last = i; }
      else if (this.boss.on && Math.hypot(this.boss.x - bx, this.boss.z - bz) < this.boss.r + 1) this.boss.hit(dmg, ax, az, 2);
      const j = this.army.nearest(FOE, bx, bz, 7, last);
      if (j < 0) break;
      ax = bx; ay = by; az = bz; const u = this.army.units[j]; bx = u.x; by = u.y + 1; bz = u.z;
    }
    this.sfxAt("zap", tx, tz, 0.5);
  }

  // ---------------------------------------------------------------- the buttons
  dash() {
    if (!this.kAlive || this.dashCd > 0 || this.mode === "won") return;
    let dx = this.kvx, dz = this.kvz; const l = Math.hypot(dx, dz);
    if (l < 0.5) { dx = Math.sin(this.kYaw); dz = Math.cos(this.kYaw); } else { dx /= l; dz /= l; }
    this.dashX = dx; this.dashZ = dz; this.dashT = 0.2; this.dashCd = 1.1; this.inv = Math.max(this.inv, 0.32); this.swingT = -1;
    this.sfxAt("dash", this.kx, this.kz, 0.9);
    for (let k = 0; k < 6; k++) this.puffs.spawn(this.kx, this.kY + 0.2, this.kz, -dx * 2 + (Math.random() - 0.5), 0.5, -dz * 2 + (Math.random() - 0.5), 0.5, 0.4, 1.2, 0x6a5a8a, 0.5);
  }
  arise() {
    if (!this.kAlive || this.mode === "won") return 0;
    const r = 8 + this.up("reach") * 1.4;
    if (this.army.shades >= this.armyCap) { if (this.army.soulsNear(this.kx, this.kz, r) > 0) { this.sfxAt("army_full", this.kx, this.kz, 0.8); if (!this.bot) this.ev({ k: "armyFull" }); } return 0; }
    const n = this.army.arise(this.kx, this.kz, r, this.armyCap);
    if (n <= 0) { if (!this.bot) this.ev({ k: "toast", text: "No souls close by. Defeat enemies first!", color: "#c8a8ff" }); return 0; }
    this.castT = 0; this.risenN += n;
    this.sfxAt("arise", this.kx, this.kz, 1);
    this.shockRing(this.kx, this.kz, r, 0x9a5aff);
    for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; this.glow.spawn(this.kx + Math.sin(a) * 1.2, this.kY + 0.3, this.kz + Math.cos(a) * 1.2, Math.sin(a) * 4, 3.5, Math.cos(a) * 4, 0.9, 0.8, 0.2, 0x9a5aff, 0.9); }
    this.glow.spawn(this.kx, this.kY + 2.4, this.kz, 0, 1, 0, 0.8, 1, 5, 0xc8a8ff, 0.8);
    if (n >= 4 && !this.cine && this.mode !== "attract") { this.cine = { kind: "arise", t: 0, dur: 1.6, a: this.kYaw + Math.PI * 0.75, x: this.kx, z: this.kz }; this.setSlow(0.5, 1.2); }
    if (!this.bot) this.ev({ k: "risen", n, army: this.army.shades });
    return n;
  }
  onRise(n: number) { this.risenN += n; this.burst = Math.min(1, this.burst + 0.004 * n); }
  throwBomb() {
    if (!this.kAlive || this.bombN <= 0 || this.mode === "won") return;
    const b = this.bombs.find((q) => !q.on); if (!b) return;
    // at the thickest part of the enemy crowd near you, or straight ahead
    let tx = this.kx + Math.sin(this.kYaw) * 7, tz = this.kz + Math.cos(this.kYaw) * 7, best = 0;
    for (const u of this.army.units) {
      if (!u.on || u.side !== FOE || u.state !== 0) continue;
      const d = Math.hypot(u.x - this.kx, u.z - this.kz); if (d > 15) continue;
      const c = this.army.countNear(FOE, u.x, u.z, 4); if (c > best) { best = c; tx = u.x; tz = u.z; }
    }
    if (best === 0 && this.boss.on && Math.hypot(this.boss.x - this.kx, this.boss.z - this.kz) < 18) { tx = this.boss.x; tz = this.boss.z; }
    const T = 0.62, y0 = this.kY + 1.6, ty = this.world.height(tx, tz);
    b.on = true; b.id = this.opts.bomb; b.x = this.kx; b.y = y0; b.z = this.kz; b.vx = (tx - this.kx) / T; b.vz = (tz - this.kz) / T; b.vy = (ty - y0) / T + 0.5 * 24 * T; b.t = 0;
    this.bombN--; this.castT = 0;
    this.sfxAt("throw", this.kx, this.kz, 0.8);
  }
  umbralBurst() {
    if (!this.kAlive || this.burst < 1 || this.mode === "won") return;
    this.burst = 0;
    const dmg = 420 * (1 + this.diff * 0.2) * (1 + this.up("might") * 0.08);
    this.aoe(SHADE, this.kx, this.kz, 10, dmg, 12, "");
    this.shockRing(this.kx, this.kz, 12, 0x9a5aff); this.shockRing(this.kx, this.kz, 8, 0xffd23a);
    this.boomAt(this.kx, this.kY + 0.5, this.kz, 5, 0x9a5aff);
    for (const u of this.army.units) if (u.on && u.side === SHADE && u.state === 0) { u.hp = u.max; this.glow.spawn(u.x, u.y + 1, u.z, 0, 2, 0, 0.6, 0.8, 0.2, 0x9a5aff, 0.8); }
    this.powers.surge = Math.max(this.powers.surge, 8);
    this.shake = 0.8; this.sfxAt("burst", this.kx, this.kz, 1);
    if (this.mode !== "attract") { this.cine = { kind: "burst", t: 0, dur: 1.3, a: this.kYaw, x: this.kx, z: this.kz }; this.setSlow(0.4, 0.9); this.ev({ k: "burst" }); }
  }
  private updateBombs(dt: number) {
    for (const b of this.bombs) {
      if (!b.on) continue;
      b.t += dt; b.vy -= 24 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      const c = BOMB_HEX[b.id];
      if (Math.random() < dt * 50) this.glow.spawn(b.x, b.y, b.z, 0, 0, 0, 0.3, 0.7, 0.2, c, 0.9);
      if (b.y <= this.world.height(b.x, b.z) + 0.2) { b.on = false; this.detonate(b.id, b.x, b.z); }
    }
    for (const f of this.fields) {
      if (!f.on) continue;
      f.t += dt; if (f.t > f.life) { f.on = false; if (f.kind === "hole") { this.aoe(SHADE, f.x, f.z, f.r, f.dmg, 9, ""); this.boomAt(f.x, this.world.height(f.x, f.z) + 1, f.z, f.r * 0.8, 0x6a3aff); this.shake = Math.max(this.shake, 0.6); } continue; }
      const y = this.world.height(f.x, f.z);
      if (f.kind === "fire") {
        if (Math.random() < dt * 30) { const a = Math.random() * 6.28, r = Math.random() * f.r; this.glow.spawn(f.x + Math.sin(a) * r, y + 0.3, f.z + Math.cos(a) * r, 0, 2 + Math.random() * 2, 0, 0.6, 0.9, 0.2, Math.random() < 0.5 ? 0xff7a2a : 0xffd23a, 0.9); }
        f.tick -= dt; if (f.tick <= 0) { f.tick = 0.4; this.army.each(FOE, f.x, f.z, f.r, (u) => { u.burn = Math.max(u.burn, 1.5); }); }
      } else {
        // the black hole pulls everyone in
        this.army.each(FOE, f.x, f.z, f.r * 1.6, (u) => { const dx = f.x - u.x, dz = f.z - u.z, d = Math.hypot(dx, dz) || 1; u.kx += (dx / d) * 18 * dt; u.kz += (dz / d) * 18 * dt; u.stun = 0.2; });
        if (Math.random() < dt * 40) { const a = Math.random() * 6.28, r = f.r * (0.6 + Math.random() * 0.6); this.streaks.spawn(f.x + Math.sin(a) * r, y + 1 + Math.random(), f.z + Math.cos(a) * r, -Math.sin(a) * r * 2, 0, -Math.cos(a) * r * 2, 0.4, 0.5, 0.1, 0x9a5aff, 0.9, 0, 0, 4); }
      }
    }
  }
  private field(kind: "fire" | "hole", x: number, z: number, r: number, life: number, dmg: number) { const f = this.fields.find((q) => !q.on); if (!f) return; f.on = true; f.kind = kind; f.x = x; f.z = z; f.r = r; f.t = 0; f.life = life; f.dmg = dmg; f.tick = 0; }
  private detonate(id: BombId, x: number, z: number) {
    const B = bombOf(id), y = this.world.height(x, z), c = new THREE.Color(B.color).getHex();
    const dmg = B.dmg * (1 + this.diff * 0.2) * (1 + this.up("might") * 0.08);
    this.sfxAt(B.sfx as UmbraSfx, x, z, 1);
    switch (id) {
      case "soul": this.aoe(SHADE, x, z, B.radius, dmg, 9, ""); this.boomAt(x, y + 0.5, z, B.radius * 0.7, c); this.shockRing(x, z, B.radius + 1, c); break;
      case "fire": this.aoe(SHADE, x, z, B.radius, dmg, 3, "fire"); this.boomAt(x, y + 0.5, z, B.radius * 0.6, c); this.field("fire", x, z, B.radius, 5, dmg); break;
      case "frost": this.aoe(SHADE, x, z, B.radius, dmg, 1, "frost"); this.shockRing(x, z, B.radius, c); for (let k = 0; k < 24; k++) { const a = Math.random() * 6.28, r = Math.random() * B.radius; this.chips.spawn(x + Math.sin(a) * r, y + 0.5, z + Math.cos(a) * r, 0, 3 + Math.random() * 3, 0, 1.2, 0.5, 0.3, 0xbff4ff, 1, 14, 0, 0, y); } this.sfxAt("freeze", x, z, 0.7); break;
      case "thunder": {
        const r = B.radius;
        for (let k = 0; k < 7; k++) {
          const i = this.army.nearest(FOE, x + (Math.random() - 0.5) * r, z + (Math.random() - 0.5) * r, r);
          const u = i >= 0 ? this.army.units[i] : null, sx = u ? u.x : x + (Math.random() - 0.5) * r, sz = u ? u.z : z + (Math.random() - 0.5) * r, sy = this.world.height(sx, sz);
          for (let s = 0; s < 10; s++) this.streaks.spawn(sx + (Math.random() - 0.5) * 0.6, sy + s * 2.2, sz + (Math.random() - 0.5) * 0.6, 0, 0, 0, 0.25, 0.9, 0.3, 0xfff6a8, 1);
          this.aoe(SHADE, sx, sz, 2.2, dmg * 0.6, 3, "");
          this.glow.spawn(sx, sy + 0.5, sz, 0, 0, 0, 0.4, 3, 0.5, 0xffe14a, 1);
        }
        this.shake = Math.max(this.shake, 0.4); break;
      }
      case "hole": this.field("hole", x, z, B.radius * 0.6, 1.6, dmg); this.glow.spawn(x, y + 1.2, z, 0, 0, 0, 1.6, 3, 1, 0x2a0a5a, 1); break;
      case "meteor":
        for (let k = 0; k < 3; k++) {
          const mx = x + (k - 1) * 3.2, mz = z + (Math.random() - 0.5) * 3;
          const b = this.bombs.find((q) => !q.on);
          if (b && k > 0) { b.on = true; b.id = "soul"; b.x = mx + 20; b.y = y + 40; b.z = mz; b.vx = -20 / 1.1; b.vz = 0; b.vy = -40 / 1.1 + 0.5 * 24 * 1.1; b.t = 0; }
          if (k === 0) { this.aoe(SHADE, mx, mz, B.radius, dmg, 10, "fire"); this.boomAt(mx, y + 0.5, mz, B.radius * 0.8, c); this.shockRing(mx, mz, B.radius + 2, c); }
        }
        this.shake = Math.max(this.shake, 1); break;
    }
  }
  /** a blast at (x, z): side SHADE hurts the enemy, side FOE hurts you and your shadows */
  aoe(side: number, x: number, z: number, r: number, dmg: number, knock: number, kind: "" | "fire" | "frost", knockOnly = false) {
    const A = this.army;
    if (side === SHADE) {
      A.each(FOE, x, z, r, (u, d) => { if (dmg > 0) A.hit(u, dmg * (1 - (d / (r + u.r)) * 0.4), x, z, knock, 2); if (u.on && u.state === 0) { if (kind === "fire") u.burn = Math.max(u.burn, 3); if (kind === "frost") u.frozen = Math.max(u.frozen, 3); } });
      const B = this.boss; if (B.on && B.hp > 0 && Math.hypot(B.x - x, B.z - z) < r + B.r) { B.hit(dmg * 0.7, x, z, 2); if (kind === "frost") B.frozen = Math.max(B.frozen, 1.2); }
      for (let i = 0; i < this.items.totems.length; i++) { const t = this.items.totems[i]; if (t.on && Math.hypot(t.x - x, t.z - z) < r + 1.3) this.items.hurtTotem(i, dmg * 0.6); }
      this.items.strike(x, z, r * 0.6, dmg * 0.5);
      this.burst = Math.min(1, this.burst + 0.01);
    } else {
      if (this.kAlive && Math.hypot(this.kx - x, this.kz - z) < r + 0.5) { if (knockOnly) { this.knockKnight(x, z, knock); } else this.hurtKnight(dmg, x, z, knock); }
      if (!knockOnly) A.each(SHADE, x, z, r, (u) => { A.hit(u, dmg * 0.8, x, z, knock, 2); });
      if (!knockOnly && this.items.cartOn && Math.hypot(this.items.cartX - x, this.items.cartZ - z) < r + 1.4) this.items.hurtCart(dmg);
    }
  }
  private knockKnight(x: number, z: number, k: number) { const dx = this.kx - x, dz = this.kz - z, d = Math.hypot(dx, dz) || 1; this.kvx += (dx / d) * k; this.kvz += (dz / d) * k; }
  hurtKnight(dmg: number, fx: number, fz: number, knock: number, quiet = false) {
    if (!this.kAlive || this.mode === "attract" || this.mode === "won" || (this.cine && this.cine.kind !== "arise" && this.cine.kind !== "burst")) return;
    if (this.inv > 0 && !quiet) return;
    if (this.powers.shield > 0) { if (!quiet && Math.random() < 0.3) this.sfxAt("shield", this.kx, this.kz, 0.5); return; }
    this.hp -= dmg; this.calmT = 0;
    if (!quiet) { this.inv = 0.18; this.hurtFlash = 1; this.knockKnight(fx, fz, knock); this.sfxAt("hurt", this.kx, this.kz, 0.6, 0.9 + Math.random() * 0.2); this.ev({ k: "hurt", angle: Math.atan2(fx - this.kx, fz - this.kz) - this.camYaw }); }
    if (this.hp <= 0) this.knightDown();
  }
  slowKnight(s: number) { this.slowK = Math.max(this.slowK, s); }
  private knightDown() {
    this.hp = 0; this.kAlive = false; this.downT = 0; this.swingT = -1;
    this.sfxAt("fail", this.kx, this.kz, 0.9);
    this.lives--; this.opts.onLives(Math.max(1, this.lives));
    this.setSlow(0.4, 1.2);
    if (this.lives > 0) { this.ev({ k: "heart", lives: this.lives }); this.pend(2.2, "revive"); }
    else { this.ev({ k: "outOfHearts" }); this.pend(3, "retry"); }
  }
  private revive() {
    this.kAlive = true; this.hp = this.maxHp; this.inv = 2.5;
    this.aoe(SHADE, this.kx, this.kz, 6, 0, 10, "");
    this.shockRing(this.kx, this.kz, 7, 0xffd23a); this.glow.spawn(this.kx, this.kY + 1, this.kz, 0, 1, 0, 0.8, 3, 0.5, 0xffd23a, 1);
    this.sfxAt("heal", this.kx, this.kz, 1);
  }

  // ---------------------------------------------------------------- what happens to soldiers, loot and the objective
  foeDown(u: Unit, src: number) {
    const I = UNIT[u.kind];
    this.kills++; this.legKills++;
    this.items.coins(u.x, u.y, u.z, Math.round(I.coins * (1 + this.diff * 0.15) * (u.elite ? 3 : 1)));
    if (u.elite) this.items.drop("orb", u.x, u.y + 1, u.z, 1, POWERS[Math.floor(Math.random() * POWERS.length)].id);
    else if (Math.random() < 0.012 + (u.kind === "giant" ? 0.3 : 0)) this.items.drop(this.lives < MAX_LIVES && Math.random() < 0.5 ? "heart" : "orb", u.x, u.y + 1, u.z, 1, POWERS[Math.floor(Math.random() * POWERS.length)].id);
    this.army.dropSoul(u);
    // the twin blades raise every enemy they cut down at once
    if (src === 0 && this.opts.blade === "abyss" && this.army.shades < this.armyCap) { const s = this.army.souls.find((q) => q.on && q.t < 0.05 && Math.abs(q.x - u.x) < 0.01 && Math.abs(q.z - u.z) < 0.01); if (s) { this.army.raise(s); this.risenN++; } }
    this.burst = Math.min(1, this.burst + (u.kind === "giant" ? 0.1 : 0.018));
    const die: UmbraSfx = u.kind === "giant" ? "giant_die" : u.kind === "brute" || u.kind === "knight" ? "brute_die" : u.kind === "rider" ? "rider_die" : "grunt_die";
    this.sfxAt(die, u.x, u.z, 0.7, 0.9 + Math.random() * 0.25);
    if (u.kind === "giant") { this.shake = Math.max(this.shake, 0.5); this.puffs.spawn(u.x, u.y + 0.3, u.z, 0, 1, 0, 1.2, 2, 5, 0x8a7a6a, 0.5); }
  }
  shadeDown(u: Unit) { this.sfxAt("shadow_die", u.x, u.z, 0.5); for (let k = 0; k < 4; k++) this.glow.spawn(u.x, u.y + 0.8, u.z, (Math.random() - 0.5) * 2, 1.6, (Math.random() - 0.5) * 2, 0.7, 0.6, 0.1, 0x6a3aaa, 0.8); }
  cageFreed() { this.freed++; this.ev({ k: "toast", text: `Captives freed ${this.freed}/${this.leg.captives}`, color: "#ffd27a" }); }
  totemDown() { this.toppled++; this.ev({ k: "toast", text: `War totem toppled ${this.toppled}/${this.leg.towers}`, color: "#ffb84a" }); }
  totemCall(x: number, z: number) {
    if (this.army.foes > this.army.cap - this.army.shades - 6) return;
    const units = this.plan.foe.faction.units;
    for (let i = 0; i < 2 + Math.floor(this.diff / 3); i++) { const a = Math.random() * 6.28; this.spawnFoe(units[i % 2], x + Math.sin(a) * 2.5, z + Math.cos(a) * 2.5, false); }
    this.sfxAt("drums", x, z, 0.5);
  }
  cartLost() {
    this.sfxAt("fail", this.items.cartX, this.items.cartZ, 0.9);
    this.ev({ k: "cartLost" });
    if (this.mode === "attract") { this.pend(1.5, "nextLeg"); this.phase = "done"; return; }
    this.lives = Math.max(0, this.lives - 1); this.opts.onLives(Math.max(1, this.lives));
    this.phase = "done";
    if (this.lives > 0) { this.ev({ k: "heart", lives: this.lives }); this.pend(2.5, "retryLeg"); }
    else { this.ev({ k: "outOfHearts" }); this.pend(3, "retry"); }
  }
  bossPhase(n: number) { this.sfxAt("boss_phase", this.boss.x, this.boss.z, 1); this.shake = Math.max(this.shake, 0.5); this.ev({ k: "bossPhase", n }); }
  bossAdds(phase: number) {
    const L = this.leg, w = L.waves[Math.min(L.waves.length - 1, phase)];
    for (const [kind, c] of w.units) for (let k = 0; k < Math.ceil(c * 0.6); k++) { const a = Math.random() * 6.28, d = 4 + Math.random() * 4; this.queue.push({ kind, x: this.boss.x + Math.sin(a) * d, z: this.boss.z + Math.cos(a) * d, elite: k === 0 }); }
  }
  bossDown() {
    const B = this.boss;
    this.sfxAt("boss_down", B.x, B.z, 1); this.shake = 1;
    this.items.coins(B.x, B.y + 1, B.z, Math.round(220 + this.diff * 70));
    this.items.drop("heart", B.x, B.y + 1.5, B.z); this.items.drop("orb", B.x, B.y + 1.5, B.z, 1, "double");
    for (let k = 0; k < 4; k++) this.boomAt(B.x + (Math.random() - 0.5) * 3, B.y + B.h * Math.random(), B.z + (Math.random() - 0.5) * 3, 3, 0xffb84a);
    this.ev({ k: "bossDown", name: B.name });
    this.setSlow(0.3, 1.6);
    this.cine = { kind: "bossDown", t: 0, dur: 3.4, a: Math.atan2(this.kx - B.x, this.kz - B.z), x: B.x, z: B.z };
    // the boss's own soldiers break
    for (const u of this.army.units) if (u.on && u.side === FOE && u.state === 0) { u.hp = 0; this.army.hit(u, 1, B.x, B.z, 6, 2); }
    this.queue.length = 0;
  }
  addCoins(n: number) {
    const v = Math.max(1, Math.round(n * (this.powers.double > 0 ? 2 : 1) * (1 + this.up("greed") * 0.1)));
    this.coins += v; this.legCoins += v; this.stageCoins += v;
    if (this.mode !== "attract") this.opts.onCoins(this.coins);
  }
  gotHeart() {
    if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); this.ev({ k: "toast", text: "+1 heart", color: "#ff5a7a" }); }
    else { this.hp = this.maxHp; this.ev({ k: "toast", text: "Full health!", color: "#7cff8a" }); }
    this.sfxAt("heart", this.kx, this.kz, 0.9);
    this.glow.spawn(this.kx, this.kY + 1.2, this.kz, 0, 1, 0, 0.6, 1.4, 0.3, 0xff4d6d, 0.9);
  }
  gotPower(p: PowerId) {
    const P0 = powerOf(p); this.powers[p] = P0.secs;
    this.sfxAt(p === "shield" ? "shield" : "power", this.kx, this.kz, 0.9);
    this.ev({ k: "toast", text: `${P0.name}! ${P0.desc}`, color: P0.color });
    this.glow.spawn(this.kx, this.kY + 1.2, this.kz, 0, 1.5, 0, 0.7, 1.4, 0.4, new THREE.Color(P0.color).getHex(), 0.9);
  }

  // ---------------------------------------------------------------- effects and sound
  sparkAt(x: number, y: number, z: number, color: number, n: number) {
    for (let k = 0; k < n; k++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7, 0.35, 0.28, 0.04, color, 1, 14, 0, 2);
    this.glow.spawn(x, y, z, 0, 0, 0, 0.16, 0.9, 0.3, color, 0.8);
  }
  boomAt(x: number, y: number, z: number, r: number, color: number) {
    this.glow.spawn(x, y + r * 0.3, z, 0, 0, 0, 0.45, r * 0.6, r * 1.6, color, 1);
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, s = 2 + Math.random() * r * 1.5; this.sparks.spawn(x, y + 0.5, z, Math.sin(a) * s, 2 + Math.random() * 5, Math.cos(a) * s, 0.6, 0.4, 0.06, color, 1, 12, 0, 2); }
    for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28; this.puffs.spawn(x + Math.sin(a) * r * 0.3, y + 0.4, z + Math.cos(a) * r * 0.3, Math.sin(a) * 2, 1.2 + Math.random(), Math.cos(a) * 2, 1.2, r * 0.3, r * 0.8, 0x4a4048, 0.55); }
  }
  shockRing(x: number, z: number, r: number, color: number) { this.items.ring(x, z, 0.5, color, 0.6, r); }
  shakeAt(x: number, z: number, k: number) { const d = Math.hypot(x - this.kx, z - this.kz); this.shake = Math.max(this.shake, k * clamp(1 - d / 40, 0, 1)); }
  sfxAt(k: UmbraSfx, x: number, z: number, gain = 1, rate = 1) {
    if (this.mode === "attract") return;
    const now = this.time, last = this.lastSfx.get(k) ?? -1;
    if (now - last < 0.045) return;
    this.lastSfx.set(k, now);
    const dx = x - this.camX, dz = z - this.camZ, d = Math.hypot(x - this.kx, z - this.kz);
    const right = Math.cos(this.camYaw) * dx - Math.sin(this.camYaw) * dz;
    const pan = clamp(right / 18, -0.85, 0.85), fall = clamp(1 - d / 70, 0.12, 1);
    sfx(k, { pan, rate, gain: gain * fall });
  }
  pop(x: number, y: number, z: number, text: string, color: string, big: boolean) { const p = this.pops.find((q) => !q.on); if (!p) return; p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; }

  // ---------------------------------------------------------------- the bot (home screen, tests, the card clip)
  private botThink(dt: number) {
    this.botT -= dt; if (this.botT > 0) return; this.botT = 0.12;
    let tx = this.kx, tz = this.kz + 10, stay = false;
    const Z = this.zone, A = this.army;
    if (this.phase === "march" && Z) { const z = Math.min(this.kz + 12, Z.z); tx = this.world.roadX(z); tz = z; }
    else if (this.phase === "battle" && Z) {
      const L = this.leg.kind;
      const f = A.nearest(FOE, this.kx, this.kz, 26);
      if (L === "hold") { tx = this.items.bannerX; tz = this.items.bannerZ; if (f >= 0 && Math.hypot(A.units[f].x - tx, A.units[f].z - tz) < this.holdR) { tx = A.units[f].x; tz = A.units[f].z; } }
      else if (L === "escort" && this.items.cartOn) { tx = this.items.cartX + Math.sin(this.time) * 3; tz = this.items.cartZ + 4; if (f >= 0 && Math.hypot(A.units[f].x - this.items.cartX, A.units[f].z - this.items.cartZ) < 9) { tx = A.units[f].x; tz = A.units[f].z; } }
      else if (L === "rescue" && this.items.cagesLeft() > 0) { const c = this.items.nearestCage(this.kx, this.kz, 80); if (c) { tx = c.x; tz = c.z; } if (f >= 0 && Math.hypot(A.units[f].x - this.kx, A.units[f].z - this.kz) < 4) { tx = A.units[f].x; tz = A.units[f].z; } }
      else if (L === "siege" && this.items.totemsLeft() > 0) { const t = this.items.nearestTotem(this.kx, this.kz, 80); if (t >= 0) { tx = this.items.totems[t].x; tz = this.items.totems[t].z; } }
      else if (this.boss.on && this.boss.hp > 0) { tx = this.boss.x; tz = this.boss.z; if (this.boss.ringR > 0 && Math.hypot(this.kx - this.boss.ringX, this.kz - this.boss.ringZ) < this.boss.ringR + 1) { const a = Math.atan2(this.kx - this.boss.ringX, this.kz - this.boss.ringZ); tx = this.boss.ringX + Math.sin(a) * (this.boss.ringR + 4); tz = this.boss.ringZ + Math.cos(a) * (this.boss.ringR + 4); } }
      else if (f >= 0) { tx = A.units[f].x; tz = A.units[f].z; }
      else { tx = Z.x; tz = Z.z; stay = Math.hypot(this.kx - Z.x, this.kz - Z.z) < 4; }
      // the buttons
      const near = A.countNear(FOE, this.kx, this.kz, 7);
      if (A.soulsNear(this.kx, this.kz, 8) >= 3 && A.shades < this.armyCap) this.arise();
      if (near >= 6 && this.bombN > 0 && Math.random() < 0.3) this.throwBomb();
      if (this.burst >= 1 && near >= 7) this.umbralBurst();
      if (this.hp < this.maxHp * 0.3 && this.dashCd <= 0 && near > 3) { const a = Math.atan2(this.kx - tx, this.kz - tz); this.kvx = Math.sin(a); this.kvz = Math.cos(a); this.dash(); }
    }
    const dx = tx - this.kx, dz = tz - this.kz, d = Math.hypot(dx, dz);
    const stop = this.swingT >= 0 ? 1.2 : this.blade.reach * 0.7;
    if (stay || d < stop) { this.botX = 0; this.botZ = 0; } else { this.botX = dx / d; this.botZ = dz / d; }
    if (this.mode === "attract" && !this.kAlive) this.revive();
  }

  // ---------------------------------------------------------------- the camera
  private chase(dt: number, snap: boolean) {
    const portrait = this.h > this.w * 1.05;
    const battle = this.phase === "battle";
    const army = Math.min(1, this.army.shades / 40);
    const D = (portrait ? 17 : 13.5) + (battle ? 2 : 0) + army * 3 + (this.boss.on ? 3 : 0);
    const H = (portrait ? 15 : 10.5) + (battle ? 1.5 : 0) + army * 2.5 + (this.boss.on ? 2 : 0);
    const want = this.world.roadYaw(this.kz) * 0.85;
    this.camYaw += angDiff(this.camYaw, want) * (snap ? 1 : Math.min(1, dt * 0.8));
    this.camD += (D - this.camD) * (snap ? 1 : Math.min(1, dt * 1.5)); this.camH += (H - this.camH) * (snap ? 1 : Math.min(1, dt * 1.5));
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    const cx = this.kx - sy * this.camD, cz = this.kz - cy * this.camD; let chh = this.kY + this.camH;
    const gh = this.world.height(cx, cz) + 3; if (chh < gh) chh = gh;
    const k = snap ? 1 : Math.min(1, dt * 6);
    this.camX += (cx - this.camX) * k; this.camY += (chh - this.camY) * k; this.camZ += (cz - this.camZ) * k;
    const lx = this.kx + sy * 3.5, lz = this.kz + cy * 3.5, ly = this.kY + 1.2;
    this.lookX += (lx - this.lookX) * k; this.lookY += (ly - this.lookY) * k; this.lookZ += (lz - this.lookZ) * k;
  }
  private snapCam() { this.chase(0, true); this.camera.position.set(this.camX, this.camY, this.camZ); this.camera.lookAt(this.lookX, this.lookY, this.lookZ); }
  private updateCamera(dt: number) {
    this.chase(dt, false);
    let px = this.camX, py = this.camY, pz = this.camZ; LOOKAT.set(this.lookX, this.lookY, this.lookZ);
    let fov = 52;
    const c = this.cine;
    if (c) {
      const u = clamp(c.t / c.dur, 0, 1), e = ease(u), W = this.world;
      switch (c.kind) {
        case "intro": {
          // from high above the battlefield ahead, sweeping down behind the knight
          const sx = c.x + 30, sz = c.z - 10, sy = W.height(c.x, c.z) + 70;
          px = lerp(sx, this.camX, e); py = lerp(sy, this.camY, e); pz = lerp(sz, this.camZ, e);
          tV.set(c.x, W.height(c.x, c.z), c.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, ease(clamp(u * 1.4 - 0.2, 0, 1)));
          fov = lerp(60, 52, e); break;
        }
        case "battle": {
          const a = c.a + u * 0.9, r = this.zone ? this.zone.r * 0.75 : 18, y = W.height(c.x, c.z);
          const bx = c.x + Math.sin(a) * r, bz = c.z + Math.cos(a) * r, by = y + 16 - u * 4;
          const k = smoothOut(u, 0.7);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(c.x, y + 1, c.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); break;
        }
        case "arise": case "burst": {
          const a = c.a + u * (c.kind === "arise" ? 1.6 : 0.6), r = c.kind === "arise" ? 7 + u * 3 : 9, h = c.kind === "arise" ? 2.4 + u * 2 : 8 + u * 6;
          const bx = this.kx + Math.sin(a) * r, bz = this.kz + Math.cos(a) * r, by = this.kY + h, k = smoothOut(u, 0.75);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(this.kx, this.kY + 1.4, this.kz); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); fov = lerp(46, 52, k); break;
        }
        case "boss": {
          const B = this.boss, ba = B.yaw, r = B.r * 5 + 4 - e * 2;
          const bx = B.x + Math.sin(ba + 0.35) * r, bz = B.z + Math.cos(ba + 0.35) * r, by = B.y + B.h * 0.55 + 1, k = smoothOut(u, 0.8);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(B.x, B.y + B.h * 0.75, B.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); fov = lerp(44, 52, k); break;
        }
        case "bossDown": {
          const B = this.boss, a = c.a + u * 1.4, r = Math.max(9, B.r * 6);
          const bx = c.x + Math.sin(a) * r, bz = c.z + Math.cos(a) * r, by = W.height(c.x, c.z) + 4 + u * 4, k = smoothOut(u, 0.82);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(c.x, W.height(c.x, c.z) + 2, c.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); break;
        }
        case "won": {
          const a = c.a + u * 2.2, r = 8 + u * 5;
          px = this.kx + Math.sin(a) * r; pz = this.kz + Math.cos(a) * r; py = this.kY + 2.5 + u * 8;
          LOOKAT.set(this.kx, this.kY + 1.3, this.kz); fov = 50; break;
        }
      }
      const gy = this.world.height(px, pz) + 1.2; if (py < gy) py = gy;
    } else if (this.mode === "attract") {
      // the home screen: a slow drifting orbit around the legion
      const a = this.time * 0.08, r = 16;
      px = lerp(px, this.kx + Math.sin(a) * r, 0.55); pz = lerp(pz, this.kz + Math.cos(a) * r, 0.55); py = Math.max(py * 0.8, this.kY + 7);
    }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.2); const s = this.shake * 0.5; px += (Math.random() - 0.5) * s; py += (Math.random() - 0.5) * s; pz += (Math.random() - 0.5) * s; }
    this.camera.position.set(px, py, pz); this.camera.lookAt(LOOKAT);
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- drawing the knight and the overlay
  private drawKnight() {
    const K = this.knight; K.begin();
    const bb = this.bladeB.get(this.opts.blade); for (const b of this.bladeB.values()) b.begin();
    poseReset(P);
    P.x = this.kx; P.y = this.kY; P.z = this.kz; P.yaw = this.kYaw; P.s = 1.12;
    const spd = Math.hypot(this.kvx, this.kvz);
    if (!this.kAlive) { poseDie(P, Math.min(this.downT, 1)); }
    else if (this.mode === "won" || (this.cine && this.cine.kind === "won")) { P.aRx = -2.9; P.aRz = 0.2; P.aLx = -0.3; P.aLz = 0.6; P.headPitch = -0.25; }
    else if (this.dashT > 0) poseDash(P);
    else {
      poseWalk(P, this.time * (2 + spd * 1.6), clamp(spd / 6, 0, 1.2));
      if (this.swingT >= 0) poseSwing(P, clamp(this.swingT / this.swingDur, 0, 1), this.swingDir(), this.blade.heavy || this.combo === 0);
      else if (this.castT >= 0) poseCast(P, this.castT);
      if (this.hurtFlash > 0) poseFlinch(P, this.hurtFlash * 0.6);
    }
    P.ex = 0.25 + spd * 0.06 + Math.sin(this.time * 4) * 0.05;
    if (this.hurtFlash > 0) { P.r = P.g = P.b = 1 + this.hurtFlash * 1.4; }
    if (this.inv > 0.5 && Math.floor(this.time * 12) % 2 === 0) { P.r = P.g = P.b = 1.8; }
    if (this.powers.shield > 0) { P.b = 1.5; }
    K.add(P, KNIGHT_A, KNIGHT_B, 0); K.end();
    if (bb) { bb.addM(K.hand, 1, 1, 1); }
    for (const b of this.bladeB.values()) b.end();
    // the knight's glow and aura
    if (this.kAlive && Math.random() < 0.3) this.glow.spawn(this.kx + (Math.random() - 0.5) * 0.6, this.kY + 0.3, this.kz + (Math.random() - 0.5) * 0.6, 0, 1.2, 0, 0.8, 0.35, 0.05, this.powers.rage > 0 ? 0xff4a5a : 0x9a5aff, 0.6);
  }
  private bar(x: number, y: number, z: number, f: number, color: string, wpx: number) {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = W / Math.max(1, this.w);
    tV.set(x, y, z).project(this.camera); if (tV.z > 1 || tV.z < -1) return;
    const sx = (tV.x * 0.5 + 0.5) * W, sy = (-tV.y * 0.5 + 0.5) * H, bw = wpx * s, bh = 5 * s;
    c.fillStyle = "rgba(10,6,20,.7)"; c.fillRect(sx - bw / 2 - s, sy - s, bw + 2 * s, bh + 2 * s);
    c.fillStyle = color; c.fillRect(sx - bw / 2, sy, bw * clamp(f, 0, 1), bh);
  }
  private drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = W / Math.max(1, this.w);
    c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    const cam = this.camera;
    // health bars over the big ones, totems, cages and the cart
    let n = 0;
    for (const u of this.army.units) {
      if (!u.on || u.state !== 0 || u.side !== FOE || u.hp >= u.max || n > 16) continue;
      if (u.max < 100 && !u.elite) continue;
      n++; this.bar(u.x, u.y + 2.3 * u.scale, u.z, u.hp / u.max, u.elite ? "#ffd23a" : "#ff5a6a", u.kind === "giant" ? 54 : 34);
    }
    for (const t of this.items.totems) if (t.on) this.bar(t.x, this.world.height(t.x, t.z) + 6.4, t.z, t.hp / t.max, "#ff8a3a", 56);
    if (this.items.cartOn) this.bar(this.items.cartX, this.world.height(this.items.cartX, this.items.cartZ) + 3.2, this.items.cartZ, this.items.cartHp / this.items.cartMax, "#b48aff", 60);
    // damage numbers
    c.textAlign = "center"; c.textBaseline = "middle";
    for (const p of this.pops) {
      if (!p.on) continue;
      tV.set(p.x, p.y, p.z).project(cam); if (tV.z > 1) continue;
      const sx = (tV.x * 0.5 + 0.5) * W, sy = (-tV.y * 0.5 + 0.5) * H, a = clamp(1.4 - p.t * 1.3, 0, 1), sc = (p.big ? 1.25 : 1) * (1 + Math.max(0, 0.2 - p.t) * 2);
      c.globalAlpha = a; c.font = `900 ${Math.round(18 * sc * s)}px system-ui, sans-serif`;
      c.lineWidth = 4 * s; c.strokeStyle = "rgba(20,8,30,.9)"; c.strokeText(p.text, sx, sy); c.fillStyle = p.color; c.fillText(p.text, sx, sy);
    }
    c.globalAlpha = 1;
    // an arrow at the screen's edge toward the next battle while you march
    if (this.phase === "march" && this.zone && !this.cine) {
      tV.set(this.zone.x, this.world.height(this.zone.x, this.zone.z) + 2, this.zone.z).project(cam);
      const on = tV.z < 1 && Math.abs(tV.x) < 0.9 && Math.abs(tV.y) < 0.9;
      if (!on) {
        let ax = tV.x, ay = tV.y; if (tV.z > 1) { ax = -ax; ay = -ay; }
        const a = Math.atan2(-ay, ax), r = Math.min(W, H) * 0.42, sx = W / 2 + Math.cos(a) * r, sy = H / 2 + Math.sin(a) * r;
        c.save(); c.translate(sx, sy); c.rotate(a); c.fillStyle = "#c8a8ff"; c.beginPath(); c.moveTo(14 * s, 0); c.lineTo(-8 * s, -10 * s); c.lineTo(-8 * s, 10 * s); c.closePath(); c.fill(); c.restore();
      }
    }
  }

  // ---------------------------------------------------------------- the HUD
  private makeHud(): Hud {
    const L = this.leg, Z = this.zone;
    let got = 0, need = 0;
    switch (L.kind) {
      case "clear": case "horde": got = this.legKills; need = Math.max(this.legTotal, this.legKills); break;
      case "hold": got = Math.floor(this.held); need = L.holdT; break;
      case "rescue": got = this.freed; need = L.captives; break;
      case "siege": got = this.toppled; need = L.towers; break;
      case "escort": got = Math.floor(this.items.cartDist); need = Math.round(this.items.cartGo); break;
      case "boss": got = this.boss.on ? Math.round(this.boss.max - this.boss.hp) : 0; need = this.boss.on ? Math.round(this.boss.max) : 1; break;
    }
    const pw: { id: PowerId; left: number; secs: number }[] = [];
    for (const p of POWERS) if (this.powers[p.id] > 0) pw.push({ id: p.id, left: this.powers[p.id], secs: p.secs });
    return {
      stage: this.stage, stageName: this.plan.name, realm: this.plan.realm.name, remix: this.plan.remix, leg: this.legI + 1, legs: this.plan.legs.length, kind: L.kind, legName: L.name, goal: KIND_GOAL[L.kind], phase: this.phase,
      got, need, dist: Z ? Math.max(0, Math.round(Math.hypot(Z.x - this.kx, Z.z - this.kz) - Z.r + 3)) : 0, hold: L.holdT ? this.held / L.holdT : 0, cart: this.items.cartOn ? this.items.cartHp / this.items.cartMax : 0,
      hp: this.hp / this.maxHp, lives: this.lives, maxLives: MAX_LIVES, coins: this.coins, army: this.army.shades, cap: this.armyCap, souls: this.army.soulsNear(this.kx, this.kz, 8 + this.up("reach") * 1.4),
      bombN: this.bombN, bombMax: this.bombMax, bombCharge: this.bombN >= this.bombMax ? 1 : this.bombT / this.bombRecharge, bomb: this.opts.bomb, bombKinds: this.opts.bombKinds, burst: this.burst, dashCd: this.dashCd / 1.1,
      powers: pw, boss: this.boss.on && this.boss.hp > 0 ? { name: this.boss.name, hp: this.boss.hp / this.boss.max } : null, mode: this.mode, cine: !!this.cine && this.cine.kind !== "arise", foes: this.army.foes + this.queue.length,
    };
  }

  // ---------------------------------------------------------------- input and size
  stick(x: number, y: number) { this.moveX = x; this.moveY = y; }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.type === "keydown") { if ((e.target as HTMLElement)?.tagName === "INPUT") return; this.keys.add(k); if (k === " " || k.startsWith("arrow")) e.preventDefault(); }
    else this.keys.delete(k);
  };
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    const k = Math.min(2, this.renderer.getPixelRatio());
    this.overlay.width = Math.round(this.w * k); this.overlay.height = Math.round(this.h * k);
  }
  dispose() {
    this.stop(); this.gov.dispose(); this.music.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.army.dispose(); this.shots.dispose(); this.boss.dispose(); this.items.dispose(); this.knight.dispose(); for (const b of this.bladeB.values()) b.dispose();
    this.kMat.dispose(); this.bladeMat.dispose();
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.streaks]) s.dispose();
    this.world.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}
/** 0 while the shot holds, rising to 1 over its last part (k = where the blend back starts) */
function smoothOut(u: number, k: number) { if (u <= k) return 0; const t = (u - k) / (1 - k); return t * t * (3 - 2 * t); }
