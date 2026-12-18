// Brinefire Corsairs: Pirate Ship Battle 3D — the game. You captain a pirate ship on a long voyage north up a sea
// lane through one sea per stage. Each voyage is a chain of missions (sink the raiders, storm a fort, escort a
// merchant, haul up treasure, ride out a storm, run down a treasure galleon) and the sea's boss at the end. Your
// broadsides fire by themselves at whatever sails alongside (or press FIRE), SPECIAL unleashes powder kegs, fire
// barrels, mortars, chain storms, lightning or a maelstrom, BOOST fills the sails. Gold from sunk ships raises your
// crew: every crew level adds a gun a side. Coins, hearts and power bottles float on the water. The next mission and the
// next voyage begin by themselves; the camera cranes down at the start, sweeps round every battle, meets every boss,
// follows the big ships down and orbits the victory.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { World, type Zone, type Isle } from "./world";
import { ALLY, FOE_SIDE, Fleet, type Ship } from "./fleet";
import { PLAYER, Shots, type Ball, type BallKind } from "./shots";
import { Boss } from "./boss";
import { Items, type LootKind } from "./items";
import { Sprites } from "./fx";
import { chipTex, glowTex, puffTex, sparkTex } from "./tex";
import { stageMinutes, stagePlan, type Leg, type LegKind, type StagePlan } from "./stages";
import { FOE, type FoeKind } from "./seas";
import type { ShipKind } from "./models";
import { CREW_MAX, POWERS, crewNeed, hullOf, powerOf, shotOf, specialOf, type HullId, type PowerId, type ShotId, type SpecialId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type BrineSfx } from "./sound";
import { BrineMusic, type Band } from "./music";
import { angDiff, clamp, lerp } from "./rng";

export type Mode = "attract" | "intro" | "play" | "won";
type Phase = "sail" | "battle" | "done";
export interface Hud {
  stage: number; stageName: string; sea: string; remix: boolean; leg: number; legs: number; kind: LegKind; legName: string; goal: string; phase: Phase;
  got: number; need: number; dist: number; timer: number; hp: number; lives: number; maxLives: number; coins: number;
  crew: number; crewP: number; guns: number; reloadL: number; reloadR: number; special: SpecialId; specialCharge: number; boost: number;
  powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; mode: Mode; cine: boolean; foes: number; ally: number; prize: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; sea: string; legs: number; minutes: number; remix: boolean; back: boolean }
  | { k: "leg"; no: number; of: number; kind: LegKind; name: string; goal: string; boss: boolean }
  | { k: "battle"; kind: LegKind; name: string } | { k: "legDone"; no: number; of: number; coins: number; kind: LegKind }
  | { k: "stageDone"; n: number; coins: number; name: string } | { k: "toast"; text: string; color: string }
  | { k: "hurt"; angle: number } | { k: "heart"; lives: number } | { k: "outOfHearts" } | { k: "crew"; lv: number; guns: number }
  | { k: "boss"; name: string } | { k: "bossPhase"; n: number } | { k: "bossDown"; name: string } | { k: "checkpoint" } | { k: "lost"; why: "merchant" | "escaped" } | { k: "storm" };
export interface Loadout { hull: HullId; shot: ShotId; special: SpecialId; upgrades: Record<UpgradeId, number>; autoFire: boolean }
export interface GameOptions extends Loadout {
  stage: number; leg: number; lives: number; coins: number;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, leg: number) => void; onTotals?: (legs: number, bosses: number, sunk: number, plunder: number, secs: number) => void;
}
type CineKind = "intro" | "battle" | "boss" | "bossDown" | "won" | "sink" | "storm";
interface Cine { kind: CineKind; t: number; dur: number; a: number; x: number; z: number; s: Ship | null }
interface Spawn { kind: FoeKind; x: number; z: number; elite: boolean; ghost: number }
interface GunShot { on: boolean; t: number; side: number; i: number; n: number; tx: number; ty: number; tz: number; dmg: number; first: boolean }
interface Keg { on: boolean; x: number; z: number; t: number }
interface Strike { on: boolean; x: number; z: number; t: number; dmg: number }
interface Wave2 { on: boolean; x: number; z: number; t: number; R: number; dmg: number; hit: boolean }
interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
interface Patrol { z: number; done: boolean; n: number }
export interface Me { x: number; y: number; z: number; yaw: number; speed: number; vx: number; vz: number; kx: number; kz: number; len: number; beam: number; r: number; alive: boolean; pitch: number; roll: number; heel: number; rock: number }
interface Target { x: number; y: number; z: number; vx: number; vz: number; r: number }

const KIND_GOAL: Record<LegKind, string> = {
  raid: "Sink the raiders' ships", fort: "Blast the fort's gun towers", convoy: "Stay by the merchant so it sails on",
  treasure: "Sit on the gold rings to haul up the treasure", storm: "Survive the storm and its raiders", chase: "Sink the treasure galleon before it escapes", boss: "Defeat the terror of the sea",
};
const HULL_KIND: Record<HullId, ShipKind> = { sloop: "sloop", cutter: "cutter", brigantine: "brig", frigate: "frigate", galleon: "galleon", corvette: "corvette", phantom: "phantom", wyrm: "wyrm" };
const SHOT_KIND: Record<ShotId, BallKind> = { iron: "iron", chain: "chain", grape: "grape", fire: "fire", frost: "frost", bomb: "bomb", thunder: "thunder", star: "star" };
const MERCHANT = { hull: "#8a6a4a", trim: "#f4e8c8", sail: "#fff8e8", sail2: "#3a8a3a", crew: "#3a6a3a" };
const TREASURE = { hull: "#5a2a1a", trim: "#ffd23a", sail: "#fff4d8", sail2: "#ffd23a", crew: "#d8a83a" };
const CAP: Record<Quality, number> = { low: 12, medium: 16, high: 20 };
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), LOOKAT = new THREE.Vector3(), OUT = { x: 0, z: 0 };
const MUZ = Array.from({ length: 14 }, () => new THREE.Vector3());
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const HEX = new Map<string, number>();
const hex = (c: string) => { let v = HEX.get(c); if (v === undefined) { v = new THREE.Color(c).getHex(); HEX.set(c, v); } return v; };

export class Game {
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  quality: Quality; private pr: number; gov: FrameGovernor; phone: boolean; low: boolean;
  w = 1; h = 1; private raf = 0; private last = 0; private running = false;
  world: World; fleet: Fleet; shots: Shots; boss: Boss; items: Items; music = new BrineMusic();
  glow: Sprites; sparks: Sprites; puffs: Sprites; chips: Sprites; foam: Sprites;
  plan!: StagePlan; leg!: Leg; stage = 1; legI = 0; zones: Zone[] = []; zone: Zone | null = null; diff = 1;
  mode: Mode = "attract"; phase: Phase = "sail"; phaseT = 0; cine: Cine | null = null; slow = 1; private slowT = 0; time = 0; private pendT = -1; private pendWhat = "";
  // your ship
  me: Me = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vz: 0, kx: 0, kz: 0, len: 11, beam: 4, r: 4.6, alive: true, pitch: 0, roll: 0, heel: 0, rock: 0 };
  hp = 100; maxHp = 100; private inv = 0; private downT = 0; private calmT = 0; private hurtFlash = 0; private meSlow = 0; private ramCd = 0;
  private reloadL = 0; private reloadR = 0; private recL = 0; private recR = 0; private gunQ: GunShot[] = [];
  specialCharge = 1; boost = 1; private boostT = 0; crewLv = 0; private crewXp = 0; guns = 2;
  lives = START_LIVES; coins = 0; powers: Record<PowerId, number> = { wind: 0, iron: 0, rapid: 0, magnet: 0, double: 0, frenzy: 0, repair: 0 };
  foeSlow = 1; chaseSpeed = 0.8; convoyGo = false;
  // the mission
  private queue: Spawn[] = []; private waveI = 0; private waveT = 0; private waveLeft = 0; private legKills = 0; private legTotal = 0; private towersDown = 0; private hauled = 0;
  private held = 0; private timer = 0; private merchant: Ship | null = null; private prize: Ship | null = null; private goalZ = 0; private fortIsle: Isle | null = null;
  private patrols: Patrol[] = []; private legCoins = 0; private stageCoins = 0; private eliteLeft = 0; private sinkCd = 0;
  private sunk = 0; private plunder = 0; private legsN = 0; private bossesN = 0; private secs = 0; private hudT = 0; private gullT = 6; private windT = 0;
  private kegs: Keg[] = []; private strikes: Strike[] = []; private waves2: Wave2[] = []; private whirlT = 0;
  // input
  keys = new Set<string>(); moveX = 0; moveY = 0; bot = false; noOverlay = false; touch = false; fireHeld = false;
  private botT = 0; private botYaw = 0; private botGo = 1; private orbitDir = 1;
  // looks
  private camYaw = 0; private camD = 30; private camH = 18; private shake = 0; private camX = 0; private camY = 10; private camZ = -12; private lookX = 0; private lookY = 0; private lookZ = 0;
  private pops: Pop[] = []; private lastSfx = new Map<string, number>();
  private cHull = new THREE.Color(); private cTrim = new THREE.Color(); private cSail = new THREE.Color(); private cSail2 = new THREE.Color(); private cCrew = new THREE.Color();
  private TM: Target = { x: 0, y: 0.6, z: 0, vx: 0, vz: 0, r: 4 }; private TC: Target = { x: 0, y: 0.6, z: 0, vx: 0, vz: 0, r: 4 }; private TA: Target = { x: 0, y: 0.6, z: 0, vx: 0, vz: 0, r: 4 }; private goal = { x: 0, z: 0 };

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.className = "bc-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "bc-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 1500);
    this.world = new World(this.scene, this.low);
    const fx = this.world.root;
    this.foam = new Sprites(fx, puffTex(), this.low ? 220 : 420, false);
    this.glow = new Sprites(fx, glowTex(), this.low ? 240 : 480, true);
    this.sparks = new Sprites(fx, sparkTex(), this.low ? 180 : 360, true);
    this.puffs = new Sprites(fx, puffTex(), this.low ? 200 : 400, false);
    this.chips = new Sprites(fx, chipTex(), this.low ? 120 : 240, false);
    this.fleet = new Fleet(this, fx, CAP[this.quality] + 6, this.world.time);
    this.shots = new Shots(this, fx);
    this.boss = new Boss(this, fx);
    this.items = new Items(this, fx, this.world.time);
    this.world.onThunder = (x, z) => this.thunderAt(x, z);
    for (let i = 0; i < 48; i++) this.gunQ.push({ on: false, t: 0, side: 1, i: 0, n: 1, tx: 0, ty: 0.6, tz: 0, dmg: 0, first: false });
    for (let i = 0; i < 9; i++) this.kegs.push({ on: false, x: 0, z: 0, t: 0 });
    for (let i = 0; i < 8; i++) this.strikes.push({ on: false, x: 0, z: 0, t: 0, dmg: 0 });
    for (let i = 0; i < 3; i++) this.waves2.push({ on: false, x: 0, z: 0, t: 0, R: 1, dmg: 0, hit: false });
    for (let i = 0; i < 28; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff", big: false });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins;
    this.setLoadout(opts, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __brine: this });
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get hull() { return hullOf(this.opts.hull); }
  get shot() { return shotOf(this.opts.shot); }
  get special() { return specialOf(this.opts.special); }
  get kind(): ShipKind { return HULL_KIND[this.opts.hull]; }
  private get range() { return 46 * (1 + this.up("range") * 0.06); }
  private get reloadTime() { return this.shot.reload * (1 - this.up("reload") * 0.07) * (this.powers.rapid > 0 ? 0.5 : 1) * (this.powers.frenzy > 0 ? 0.45 : 1); }
  private get topSpeed() { return this.hull.speed * (1 + this.up("sails") * 0.05) * (this.powers.wind > 0 ? 1.4 : 1) * (this.boostT > 0 ? 1.55 : 1) * (this.meSlow > 0 ? 0.55 : 1); }
  setLoadout(o: Loadout, first = false) {
    Object.assign(this.opts, { hull: o.hull, shot: o.shot, special: o.special, upgrades: { ...o.upgrades }, autoFire: o.autoFire });
    const H = this.hull, m = this.fleet.model(this.kind);
    this.me.len = m.len; this.me.beam = m.beam; this.me.r = m.len * 0.42;
    this.cHull.set(H.hull); this.cTrim.set(H.trim); this.cSail.set(H.sail); this.cSail2.set(H.sail2); this.cCrew.set(H.sail2);
    if (first) this.crewLv = this.up("crew");
    this.guns = Math.min(12, H.guns + this.crewLv);
    const was = this.maxHp; this.maxHp = Math.round(H.hp * (1 + this.up("hullplate") * 0.15) * (1 + this.crewLv * 0.06) * (1 + this.diff * 0.05));
    this.hp = first ? this.maxHp : clamp(this.hp + (this.maxHp - was), 1, this.maxHp);
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.moveX = 0; this.moveY = 0; this.fireHeld = false; }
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

  // ---------------------------------------------------------------- voyages and missions
  load(n: number, legI: number, mode: "attract" | "intro") {
    const newStage = n !== this.stage || mode === "attract" || this.mode === "attract";
    this.stage = n; this.plan = stagePlan(n); this.diff = this.plan.diff; this.legI = clamp(legI, 0, this.plan.legs.length - 1); this.leg = this.plan.legs[this.legI];
    this.mode = mode; this.bot = mode === "attract"; this.cine = null; this.slow = 1; this.slowT = 0; this.pendT = -1;
    const S = this.plan.sea, W = this.world;
    W.setLane(this.plan.seed);
    this.zones = []; let z = 60;
    for (const l of this.plan.legs) { z += l.len; const r = l.kind === "boss" ? 80 : 70; this.zones.push({ x: W.laneX(z), z, r, fort: l.kind === "fort" }); }
    W.build(S, this.plan.seed, this.zones, z + 300);
    this.scene.fog = new THREE.Fog(S.fog, S.fogNear, S.fogFar * (this.phone ? 0.9 : 1));
    this.renderer.setClearColor(S.fog);
    this.fleet.clear(); this.shots.clear(); this.boss.clear(); this.items.clear(); this.items.paintForts(S.rock, this.plan.foe.fleet.flag);
    for (const q of this.gunQ) q.on = false; for (const k of this.kegs) k.on = false; for (const s of this.strikes) s.on = false; for (const w of this.waves2) w.on = false; for (const p of this.pops) p.on = false;
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.foam]) s.clear();
    // your ship starts by the last mission's waypoint (or at the start of the lane)
    const sz = this.legI === 0 ? 10 : this.zones[this.legI - 1].z + 20;
    const M = this.me; M.x = W.laneX(sz); M.z = sz; M.y = 0; M.yaw = W.laneYaw(sz); M.speed = 6; M.vx = M.vz = M.kx = M.kz = 0; M.alive = true; M.pitch = M.roll = M.heel = M.rock = 0;
    if (newStage) { this.crewLv = this.up("crew"); this.crewXp = 0; }
    this.setLoadout(this.opts);
    this.hp = this.maxHp; this.inv = 0; this.downT = 0; this.meSlow = 0; this.reloadL = this.reloadR = 0.5; this.specialCharge = 1; this.boost = 1; this.boostT = 0;
    for (const p of POWERS) this.powers[p.id] = 0;
    this.startSail();
    this.camYaw = M.yaw; this.snapCam();
    this.music.play({ band: S.band as Band, bpm: this.bandBpm(), root: S.root, seed: this.plan.seed, heat: 0 });
    if (mode === "intro") {
      this.cine = { kind: "intro", t: 0, dur: 3.8, a: 0, x: this.zones[this.legI].x, z: this.zones[this.legI].z, s: null };
      this.sfxAt("bell", M.x, M.z, 0.8); this.sfxAt("sail", M.x, M.z, 0.7);
      this.ev({ k: "stage", n, name: this.plan.name, sea: S.name, legs: this.plan.legs.length, minutes: stageMinutes(this.plan), remix: this.plan.remix, back: this.legI > 0 });
      this.opts.onCheckpoint(n, this.legI);
      this.stageCoins = 0;
    }
  }
  private bandBpm() { const b = this.plan.sea.band; return b === "ember" || b === "thunder" ? 142 : b === "fog" || b === "ghost" || b === "abyss" ? 92 : b === "calypso" || b === "gilded" ? 118 : b === "armada" ? 128 : 112; }
  private startSail() {
    const W = this.world;
    this.leg = this.plan.legs[this.legI]; this.zone = this.zones[this.legI];
    this.phase = "sail"; this.phaseT = 0; this.queue.length = 0; this.waveI = 0; this.waveT = 0; this.legKills = 0; this.towersDown = 0; this.hauled = 0; this.held = 0; this.timer = 0; this.legCoins = 0;
    this.merchant = null; this.prize = null; this.fortIsle = null;
    this.legTotal = 0; for (const w of this.leg.waves) for (const [, c] of w.ships) this.legTotal += c;
    this.eliteLeft = this.leg.elite;
    // patrols on the way, and plunder floating along the lane
    const z0 = this.legI === 0 ? 10 : this.zones[this.legI - 1].z, z1 = this.zone.z - this.zone.r;
    this.patrols = [];
    const len = z1 - z0, np = Math.min(5, Math.floor(len / 150));
    for (let k = 1; k <= np; k++) this.patrols.push({ z: z0 + (len * k) / (np + 1), done: false, n: 2 + Math.floor(this.diff * 0.5) + (k % 2) });
    for (let cz = z0 + 40, i = 0; cz < z1 - 20; cz += 34, i++) {
      const side = i % 2 ? 1 : -1, x = W.laneX(cz) + side * (8 + (i % 3) * 5);
      const kind: LootKind = i % 9 === 4 ? "bottle" : i % 5 === 2 ? "barrel" : "coin";
      if (kind === "coin") for (let c = 0; c < 4; c++) this.items.drop("coin", x, cz + c * 3, 3 + this.diff, "wind", 1e9, true);
      else this.items.drop(kind, x, cz, kind === "barrel" ? 20 + this.diff * 6 : 1, POWERS[(i * 7) % POWERS.length].id, 1e9, true);
    }
    this.ev({ k: "leg", no: this.legI + 1, of: this.plan.legs.length, kind: this.leg.kind, name: this.leg.name, goal: KIND_GOAL[this.leg.kind], boss: this.leg.kind === "boss" });
    if (this.music.playing) this.music.setHeat(0);
    this.world.setStorm(0);
  }
  private startBattle() {
    const L = this.leg, Z = this.zone!, W = this.world, M = this.me;
    this.phase = "battle"; this.phaseT = 0; this.waveI = 0; this.waveT = 0;
    this.sfxAt("foe_horn", Z.x, Z.z, 0.9);
    if (L.kind === "fort") {
      this.fortIsle = W.isles.find((I) => I.fort && Math.hypot(I.x - Z.x, I.z - Z.z) < Z.r) ?? null;
      const I = this.fortIsle;
      if (I) for (let i = 0; i < L.need; i++) { const a = (i / L.need) * Math.PI * 2 + 0.4, d = I.r * 0.62; this.items.tower(I.x + Math.sin(a) * d, I.z + Math.cos(a) * d, W.isleH(I, d, a), 520 * (1 + this.diff * 0.3)); }
    }
    if (L.kind === "treasure") for (let i = 0; i < L.need; i++) { const a = (i / L.need) * Math.PI * 2 + Math.random() * 0.6, d = Z.r * (0.35 + Math.random() * 0.25); const x = Z.x + Math.sin(a) * d, z = Z.z + Math.cos(a) * d; if (!W.solid(x, z, 8, OUT)) this.items.mark(x, z); else this.items.mark(OUT.x, OUT.z); }
    if (L.kind === "convoy") {
      const z = M.z + 18, x = W.laneX(z) + 10;
      this.merchant = this.fleet.spawn("brig", "merchant", x, z, W.laneYaw(z), MERCHANT, this.diff, false, this.legI);
      this.goalZ = Z.z + 340;
    }
    if (L.kind === "chase") {
      const z = Z.z + 30, x = W.laneX(z);
      this.prize = this.fleet.spawn("galleon", "treasure", x, z, W.laneYaw(z), TREASURE, this.diff, true, this.legI);
      this.timer = L.holdT; this.chaseSpeed = clamp(0.72 + this.diff * 0.012, 0.72, 0.86);
    }
    if (L.kind === "storm") { this.world.setStorm(1); this.timer = L.holdT; this.sfxAt("storm_wind", M.x, M.z, 1); this.ev({ k: "storm" }); }
    this.queueWave(0);
    if (L.kind === "boss") {
      const S = this.plan.sea, bz = Z.z + Z.r * 0.3, bx = W.laneX(bz);
      this.boss.spawn(S.boss, S.bossName, bx, bz, this.diff, this.plan.remix, this.plan.foe.fleet.hull, this.plan.foe.fleet.trim);
      this.cine = { kind: "boss", t: 0, dur: 3.6, a: 0, x: bx, z: bz, s: null };
      this.sfxAt("boss_intro", bx, bz, 1); this.sfxAt("boss_roar", bx, bz, 0.9);
      this.ev({ k: "boss", name: S.bossName });
      this.music.setHeat(2);
    } else {
      if (this.mode !== "attract") this.cine = { kind: L.kind === "storm" ? "storm" : "battle", t: 0, dur: L.kind === "storm" ? 2.8 : 2.4, a: Math.atan2(M.x - Z.x, M.z - Z.z), x: Z.x, z: Z.z, s: null };
      this.ev({ k: "battle", kind: L.kind, name: L.name });
      this.music.setHeat(1);
    }
  }
  private queueWave(i: number) {
    const L = this.leg, Z = this.zone!, M = this.me, w = L.waves[i % L.waves.length];
    let a = w.from * Math.PI * 2;
    const ma = Math.atan2(M.x - Z.x, M.z - Z.z);
    if (Math.abs(angDiff(a, ma)) < 1.2) a += Math.PI;
    const again = i >= L.waves.length, mult = again ? 0.55 : 1, ghost = this.plan.sea.boss === "ghostship" && L.kind === "boss" ? 0.8 : 0;
    let n = 0;
    for (const [kind, c] of w.ships) {
      for (let k = 0; k < Math.max(1, Math.round(c * mult)); k++) {
        const aa = a + (Math.random() - 0.5) * 1.0, d = Z.r + 8 + Math.random() * 22;
        const elite = this.eliteLeft > 0 && FOE[kind].hp >= 140 && Math.random() < 0.4; if (elite) this.eliteLeft--;
        this.queue.push({ kind, x: Z.x + Math.sin(aa) * d, z: Z.z + Math.cos(aa) * d, elite, ghost }); n++;
      }
    }
    this.waveLeft = n; this.waveI = i + 1; this.waveT = 0;
  }
  private spawnFoe(kind: FoeKind, x: number, z: number, elite: boolean, ghost = 0) {
    const F = this.plan.foe.fleet, W = this.world;
    if (W.solid(x, z, 10, OUT)) { x = OUT.x; z = OUT.z; }
    const s = this.fleet.spawn(kind, "raider", x, z, Math.atan2(this.me.x - x, this.me.z - z), { hull: F.hull, trim: F.trim, sail: F.sail, sail2: F.sail2, crew: F.flag }, this.diff, elite, this.legI);
    if (s) { s.ghost = ghost; this.puffs.spawn(x, 1, z, 0, 0.4, 0, 1.2, 2, 6, 0xeef4f8, 0.35); }
    return s;
  }
  private moreWaves() {
    const L = this.leg;
    switch (L.kind) {
      case "storm": return this.held < L.holdT;
      case "treasure": return this.items.marksLeft() > 0;
      case "convoy": return !!this.merchant && this.merchant.on && this.merchant.z < this.goalZ - 10;
      case "chase": return !!this.prize && this.prize.on && this.prize.sink <= 0;
      default: return this.waveI < L.waves.length;
    }
  }
  private updateBattle(dt: number) {
    const L = this.leg, Z = this.zone!, F = this.fleet, M = this.me;
    let budget = 2;
    while (this.queue.length && budget-- > 0 && F.foes < CAP[this.quality]) { const s = this.queue.pop()!; this.spawnFoe(s.kind, s.x, s.z, s.elite, s.ghost); }
    this.waveT += dt;
    const more = this.moreWaves() && (this.waveI < L.waves.length || L.kind === "storm" || L.kind === "treasure" || L.kind === "convoy" || L.kind === "chase");
    if (more && !this.queue.length && L.kind !== "boss") {
      const w = L.waves[this.waveI % L.waves.length];
      if ((this.waveT > w.delay && F.foes < Math.max(3, this.waveLeft * 0.35)) || this.waveT > w.delay + 24) { this.queueWave(this.waveI); this.sfxAt("foe_horn", Z.x, Z.z, 0.6); if (this.mode !== "attract") this.ev({ k: "toast", text: "More ships on the horizon!", color: "#ffb84a" }); }
    }
    let won = false;
    switch (L.kind) {
      case "raid": won = this.waveI >= L.waves.length && !this.queue.length && F.foes === 0; break;
      case "fort": won = this.items.towersLeft() === 0 && F.foes === 0 && !this.queue.length && this.waveI >= L.waves.length; break;
      case "treasure": won = this.items.marksLeft() === 0; break;
      case "storm": {
        if (M.alive) this.held += dt;
        this.timer = Math.max(0, L.holdT - this.held);
        // lightning hunts you and whirlpools open
        this.whirlT -= dt;
        if (this.whirlT <= 0) { this.whirlT = 16 - Math.min(8, this.diff); const a = Math.random() * 6.28; this.items.whirl(M.x + Math.sin(M.yaw) * 30 + Math.sin(a) * 10, M.z + Math.cos(M.yaw) * 30 + Math.cos(a) * 10, 12, 9, 8 * (1 + this.diff * 0.2), 0); }
        won = this.held >= L.holdT; break;
      }
      case "convoy": {
        const C = this.merchant;
        this.convoyGo = !!C && M.alive && Math.hypot(M.x - C.x, M.z - C.z) < 55;
        if (C && C.on) { this.timer = Math.max(0, Math.round(this.goalZ - C.z)); won = C.z >= this.goalZ - 10; }
        break;
      }
      case "chase": {
        const P = this.prize;
        if (P && P.on && P.sink <= 0) { this.timer -= dt; if (this.timer <= 0 && this.mode !== "attract") { this.lost("escaped"); return; } if (this.timer <= 0) this.timer = 30; }
        won = !!P && (P.sink > 0 || !P.on);
        break;
      }
      case "boss": won = false; break;
    }
    if (won) this.legWon();
  }
  private legWon() {
    const L = this.leg, Z = this.zone!;
    this.phase = "done"; this.phaseT = 0; this.queue.length = 0;
    // the rest strike their colours and go down
    for (const s of this.fleet.ships) if (s.on && s.sink <= 0 && s.side === FOE_SIDE) this.fleet.hit(s, s.hp + 1, Z.x, Z.z);
    if (this.merchant && this.merchant.on) { this.sfxAt("merchant_saved", this.merchant.x, this.merchant.z, 1); this.merchant.role = "merchant"; }
    this.items.clearBattle(); this.world.setStorm(0);
    const bonus = Math.round((60 + this.diff * 30) * (L.kind === "boss" ? 4 : 1));
    this.addCoins(bonus);
    this.legsN++; this.sfxAt("leg_clear", this.me.x, this.me.z, 1);
    this.setSlow(0.4, 0.9);
    this.ev({ k: "legDone", no: this.legI + 1, of: this.plan.legs.length, coins: this.legCoins, kind: L.kind });
    this.music.setHeat(0);
    if (this.legI + 1 >= this.plan.legs.length) {
      this.bossesN++;
      this.mode = this.mode === "attract" ? "attract" : "won";
      this.cine = { kind: "won", t: 0, dur: 5.2, a: this.me.yaw + Math.PI, x: this.me.x, z: this.me.z, s: null };
      this.sfxAt("stage_clear", this.me.x, this.me.z, 1);
      if (this.mode === "won") {
        this.ev({ k: "stageDone", n: this.stage, coins: this.stageCoins, name: this.plan.name });
        this.opts.onCheckpoint(this.stage + 1, 0);
        this.opts.onTotals?.(this.legsN, this.bossesN, this.sunk, this.plunder, Math.round(this.secs)); this.legsN = this.bossesN = this.sunk = this.plunder = 0; this.secs = 0;
      }
      this.pend(5.4, "nextStage");
    } else {
      if (this.mode !== "attract") { this.opts.onCheckpoint(this.stage, this.legI + 1); this.ev({ k: "checkpoint" }); }
      this.pend(2.4, "nextLeg");
    }
  }
  private lost(why: "merchant" | "escaped") {
    this.ev({ k: "lost", why });
    this.sfxAt("fail", this.me.x, this.me.z, 0.9);
    if (why === "escaped" && this.prize) this.prize.on = false;
    this.phase = "done";
    if (this.mode === "attract") { this.pend(1.5, "nextLeg"); return; }
    this.lives = Math.max(0, this.lives - 1); this.opts.onLives(Math.max(1, this.lives));
    if (this.lives > 0) { this.ev({ k: "heart", lives: this.lives }); this.pend(2.8, "retryLeg"); }
    else { this.ev({ k: "outOfHearts" }); this.pend(3, "retry"); }
  }
  private ev(e: GameEvent) { if (this.mode !== "attract") this.opts.onEvent(e); }
  private pend(t: number, what: string) { this.pendT = t; this.pendWhat = what; }
  /** true while a cinematic holds the action (the enemy waits) */
  cineHolds() { const c = this.cine; return !!c && (c.kind === "intro" || c.kind === "battle" || c.kind === "boss" || c.kind === "won" || c.kind === "storm"); }

  // ---------------------------------------------------------------- the frame
  frame(dt: number) {
    const real = dt;
    if (this.slowT > 0) { this.slowT -= real; if (this.slowT <= 0) this.slow = 1; }
    const cs = this.cine && (this.cine.kind === "sink" || this.cine.kind === "bossDown") ? Math.min(this.slow, 0.5) : this.slow;
    const gdt = dt * cs;
    this.time += gdt; this.sinkCd -= real;
    if (this.mode === "play") this.secs += real;
    if (this.pendT > 0) { this.pendT -= real; if (this.pendT <= 0) this.doPending(); }
    if (this.cine) { this.cine.t += real; if (this.cine.t >= this.cine.dur) this.endCine(); }
    const control = !this.cineHolds() && this.mode !== "won";
    if (this.bot) this.botThink(real);
    this.updateMe(gdt, control);
    if (this.phase === "sail" && this.zone) {
      this.phaseT += gdt;
      const M = this.me;
      for (const p of this.patrols) if (!p.done && M.z > p.z - 90) {
        p.done = true;
        const kinds = this.plan.foe.fleet.kinds;
        for (let i = 0; i < p.n; i++) { const z = p.z + 30 + Math.random() * 30, x = this.world.laneX(z) + (Math.random() - 0.5) * 40; this.spawnFoe(i === 0 && this.diff > 3 ? kinds[1] ?? kinds[0] : kinds[0], x, z, false); }
        this.sfxAt("foe_horn", this.world.laneX(p.z), p.z, 0.5);
      }
      // gold sparkles mark the way
      if (Math.random() < gdt * 4) { const z = M.z + 20 + Math.random() * 40; if (z < this.zone.z) this.glow.spawn(this.world.laneX(z) + (Math.random() - 0.5) * 3, this.world.waterY(this.world.laneX(z), z) + 1, z, 0, 0.4, 2, 1.6, 0.6, 0.2, 0xffd23a, 0.75); }
      if (Math.hypot(M.x - this.zone.x, M.z - this.zone.z) < this.zone.r - 8 || M.z > this.zone.z) this.startBattle();
    } else if (this.phase === "battle") { this.phaseT += gdt; this.updateBattle(gdt); }
    else this.phaseT += gdt;
    this.fleet.update(gdt);
    this.shots.update(gdt);
    this.boss.update(gdt);
    this.items.update(gdt);
    this.updateKegs(gdt); this.updateStrikes(gdt);
    for (const p of POWERS) if (this.powers[p.id] > 0) this.powers[p.id] = Math.max(0, this.powers[p.id] - gdt);
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.foam]) s.update(gdt);
    for (const p of this.pops) if (p.on) { p.t += real; p.y += real * 1.6; if (p.t > 1.1) p.on = false; }
    this.ambient(real);
    this.fleet.wind.value = clamp(this.me.speed / 16, 0.2, 1) + this.world.storm * 0.5;
    this.updateCamera(real);
    this.world.update(real, this.camera, this.me.x, this.me.z);
    this.fleet.draw(); this.shots.draw(); this.items.draw(); this.boss.draw();
    this.hudT -= real;
    if (this.hudT <= 0 && this.mode !== "attract") { this.hudT = 0.1; this.opts.onHud(this.makeHud()); }
  }
  private doPending() {
    const w = this.pendWhat; this.pendWhat = "";
    if (w === "nextLeg") { if (this.merchant) { this.merchant.on = false; this.merchant = null; } this.legI++; this.startSail(); }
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

  // ---------------------------------------------------------------- your ship
  private updateMe(dt: number, control: boolean) {
    const M = this.me, W = this.world;
    this.inv = Math.max(0, this.inv - dt); this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3); this.meSlow = Math.max(0, this.meSlow - dt); this.ramCd -= dt; this.calmT += dt;
    this.recL = Math.max(0, this.recL - dt * 3); this.recR = Math.max(0, this.recR - dt * 3); M.rock *= Math.max(0, 1 - dt * 2.5);
    this.specialCharge = Math.min(1, this.specialCharge + dt / this.special.recharge);
    if (this.boostT > 0) { this.boostT -= dt; if (Math.random() < dt * 30) this.foamAt(M.x + Math.sin(M.yaw) * M.len * 0.45, M.z + Math.cos(M.yaw) * M.len * 0.45, 1.6, 0.6); }
    else this.boost = Math.min(1, this.boost + dt / 9);
    if (!M.alive) { this.downT += dt; M.y -= dt * 0.8; M.roll += dt * 0.3; M.speed *= Math.max(0, 1 - dt); if (Math.random() < dt * 20) this.bubble(M.x + (Math.random() - 0.5) * 3, M.z + (Math.random() - 0.5) * M.len); return; }
    // repairs out of the fight, faster with the Shipwright
    const heal = this.powers.repair > 0 ? 0.12 : this.calmT > 5 ? 0.025 : 0;
    if (heal > 0 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * heal * dt);
    // steering: the stick points where to sail (camera-relative); keys turn and trim the sails
    const H = this.hull, turn = H.turn * (1 + this.up("rudder") * 0.07);
    let wantYaw = M.yaw, go = 0.75;
    if (control) {
      if (this.bot) { wantYaw = this.botYaw; go = this.botGo; }
      else {
        const sx = this.moveX, sy = this.moveY, mag = Math.hypot(sx, sy);
        if (mag > 0.15) { const c = Math.cos(this.camYaw), s = Math.sin(this.camYaw); wantYaw = Math.atan2(sy * s - sx * c, sy * c + sx * s); go = 0.55 + 0.45 * Math.min(1, mag); }
        let k = 0; if (this.keys.has("a") || this.keys.has("arrowleft")) k += 1; if (this.keys.has("d") || this.keys.has("arrowright")) k -= 1;
        if (k !== 0) wantYaw = M.yaw + k * 1.2;
        if (this.keys.has("w") || this.keys.has("arrowup")) go = 1; if (this.keys.has("s") || this.keys.has("arrowdown")) go = 0.25;
        if (this.keys.has(" ") || this.fireHeld) this.fireAll(false);
      }
    }
    const d = angDiff(M.yaw, wantYaw), yawRate = clamp(d * 2.4, -turn, turn) * (0.35 + 0.65 * Math.min(1, M.speed / 7));
    M.yaw += yawRate * dt;
    M.heel += (-yawRate * 0.2 * Math.min(1, M.speed / 9) - M.heel) * Math.min(1, dt * 2.2);
    const top = this.topSpeed, ws = top * go;
    M.speed += (ws - M.speed) * Math.min(1, dt * (ws > M.speed ? 0.7 : 1.1));
    M.vx = Math.sin(M.yaw) * M.speed + M.kx; M.vz = Math.cos(M.yaw) * M.speed + M.kz;
    M.x += M.vx * dt; M.z += M.vz * dt; M.kx *= Math.max(0, 1 - dt * 1.6); M.kz *= Math.max(0, 1 - dt * 1.6);
    if (W.solid(M.x, M.z, M.r, OUT)) { M.x = OUT.x; M.z = OUT.z; if (M.speed > 6) this.sfxAt("creak", M.x, M.z, 0.7); M.speed *= 0.6; }
    // stay near the lane
    const off = M.x - W.laneX(M.z); if (Math.abs(off) > 260) M.kx -= Math.sign(off) * dt * 6;
    // other ships: shove apart, and ram them at speed
    for (const s of this.fleet.ships) {
      if (!s.on || s.sink > 0) continue;
      const dx = M.x - s.x, dz = M.z - s.z, rr = (M.r + s.r) * 0.78, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-4) {
        const dd = Math.sqrt(d2), k = (rr - dd) / dd; M.x += dx * k * 0.5; M.z += dz * k * 0.5; s.x -= dx * k * 0.5; s.z -= dz * k * 0.5;
        if (s.side === FOE_SIDE && this.ramCd <= 0 && M.speed > 7) {
          this.ramCd = 0.8; this.fleet.hit(s, M.speed * M.len * 1.8 * (1 + this.up("hullplate") * 0.1), M.x, M.z, 9);
          this.hurtMe(6 + s.len, s.x, s.z, true); this.sfxAt("ram", s.x, s.z, 1); this.shake = Math.max(this.shake, 0.6); this.splinters(s.x, s.y + 1.5, s.z, 10);
          this.pop(s.x, s.y + 4, s.z, "RAM!", "#ffd23a", true);
        }
      }
    }
    this.floatMe(dt);
    // the broadsides
    this.reloadL -= dt; this.reloadR -= dt;
    if (control && (this.opts.autoFire || this.bot)) this.autoFire();
    for (const q of this.gunQ) { if (!q.on) continue; q.t -= dt; if (q.t <= 0) { q.on = false; this.fireGun(q); } }
    // the wake
    if (M.speed > 3 && Math.random() < dt * 14) this.foamAt(M.x - Math.sin(M.yaw) * M.len * 0.48, M.z - Math.cos(M.yaw) * M.len * 0.48, M.beam * 0.45, M.speed);
    if (M.speed > 9 && Math.random() < dt * 8) this.foamAt(M.x + Math.sin(M.yaw) * M.len * 0.45 + Math.cos(M.yaw) * (Math.random() - 0.5) * M.beam, M.z + Math.cos(M.yaw) * M.len * 0.45, 0.9, 0.5);
    // the Wyrm breathes fire from its bow
    if (this.opts.hull === "wyrm" && Math.random() < dt * 10) this.glow.spawn(M.x + Math.sin(M.yaw) * M.len * 0.55, M.y + 3, M.z + Math.cos(M.yaw) * M.len * 0.55, Math.sin(M.yaw) * 2, 0.6, Math.cos(M.yaw) * 2, 0.4, 0.8, 0.2, 0xff7a2a, 0.9);
  }
  private floatMe(dt: number) {
    const W = this.world, M = this.me, c = Math.sin(M.yaw), co = Math.cos(M.yaw), hl = M.len * 0.38, hb = M.beam * 0.45;
    const hBow = W.waterY(M.x + c * hl, M.z + co * hl), hSt = W.waterY(M.x - c * hl, M.z - co * hl);
    const hL = W.waterY(M.x + co * hb, M.z - c * hb), hR = W.waterY(M.x - co * hb, M.z + c * hb);
    const k = Math.min(1, dt * 6);
    M.y += ((hBow + hSt + hL + hR) / 4 - M.y) * k;
    M.pitch += (-Math.atan2(hBow - hSt, hl * 2) * 0.85 - M.pitch) * k;
    M.roll += (Math.atan2(hL - hR, hb * 2) * 0.7 - M.roll) * k;
  }
  /** the best target on one side, in reach of the guns */
  private aim(side: number, out: Target) {
    const M = this.me, R = this.range, frenzy = this.powers.frenzy > 0;
    let best = 1e9, found = false;
    const consider = (x: number, y: number, z: number, vx: number, vz: number, r: number, w: number) => {
      const dx = x - M.x, dz = z - M.z, d = Math.hypot(dx, dz); if (d > R + r || d < 3) return;
      const rel = angDiff(M.yaw, Math.atan2(dx, dz)), a = Math.abs(rel);
      if (!frenzy && ((rel > 0 ? 1 : -1) !== side || a < 0.42 || a > 2.72)) return;
      const score = d * w; if (score < best) { best = score; out.x = x; out.y = y; out.z = z; out.vx = vx; out.vz = vz; out.r = r; found = true; }
    };
    for (const s of this.fleet.ships) if (s.on && s.sink <= 0 && s.side === FOE_SIDE) consider(s.x, 0.6, s.z, Math.sin(s.yaw) * s.speed, Math.cos(s.yaw) * s.speed, s.r, s.role === "treasure" ? 0.6 : 1);
    if (this.boss.alive) consider(this.boss.x, this.boss.y + this.boss.h * 0.3, this.boss.z, 0, 0, this.boss.r, 0.7);
    for (const t of this.items.towers) if (t.on && !t.dead) consider(t.x, t.y + 5, t.z, 0, 0, 3, 0.9);
    return found;
  }
  private autoFire() {
    if (this.reloadL <= 0 && this.aim(1, this.TA)) this.broadsideMe(1, this.TA);
    if (this.reloadR <= 0 && this.aim(-1, this.TA)) this.broadsideMe(-1, this.TA);
  }
  /** FIRE: both sides at once, at whatever they can reach (or straight out) */
  fireAll(fromButton = true) {
    if (!this.me.alive || this.cineHolds()) return;
    const M = this.me, T = this.TA;
    for (const side of [1, -1]) {
      if ((side > 0 ? this.reloadL : this.reloadR) > 0) continue;
      if (!this.aim(side, T)) { if (!fromButton) continue; const a = M.yaw + side * Math.PI / 2; T.x = M.x + Math.sin(a) * this.range * 0.75; T.y = 0.6; T.z = M.z + Math.cos(a) * this.range * 0.75; T.vx = T.vz = 0; T.r = 0; }
      this.broadsideMe(side, T);
    }
  }
  private broadsideMe(side: number, T: Target) {
    const n = this.guns, dmg = this.shot.dmg * (1 + this.up("cannons") * 0.12) * (1 + this.crewLv * 0.04);
    if (side > 0) this.reloadL = this.reloadTime; else this.reloadR = this.reloadTime;
    const M = this.me, d = Math.hypot(T.x - M.x, T.z - M.z), time = clamp(d / 58, 0.3, 1.25);
    const tx = T.x + T.vx * time, tz = T.z + T.vz * time, ax = Math.sin(Math.atan2(T.vx, T.vz) || 0), az = Math.cos(Math.atan2(T.vx, T.vz) || 0);
    for (let i = 0; i < n; i++) {
      const q = this.gunQ.find((g) => !g.on); if (!q) break;
      const along = (i / Math.max(1, n - 1) - 0.5) * Math.min(T.r * 1.6, 8);
      q.on = true; q.t = i * 0.05 + Math.random() * 0.02; q.side = side; q.i = i; q.n = n; q.tx = tx + ax * along + (Math.random() - 0.5) * 1.6; q.tz = tz + az * along + (Math.random() - 0.5) * 1.6; q.ty = T.y; q.dmg = dmg; q.first = i === 0;
    }
  }
  private fireGun(q: GunShot) {
    const M = this.me, S = this.shot, m = this.fleet.model(this.kind);
    if (!M.alive) return;
    this.fleet.gunPos(m, M.x, M.y, M.z, M.yaw, M.pitch, M.roll + M.heel, q.side, q.n, MUZ);
    const p = MUZ[Math.min(q.i, MUZ.length - 1)], d = Math.hypot(q.tx - p.x, q.tz - p.z), time = clamp(d / 58, 0.3, 1.25);
    for (let k = 0; k < S.pellets; k++) {
      const sp = S.pellets > 1 ? 2.2 : 0;
      this.shots.fire(PLAYER, SHOT_KIND[S.id], p.x, p.y, p.z, q.tx + (Math.random() - 0.5) * sp, q.ty, q.tz + (Math.random() - 0.5) * sp, time, q.dmg, { splash: S.splash, slow: S.slow, burn: S.burn, chain: S.chain, big: S.id === "bomb" ? 1.4 : 1 });
    }
    this.muzzle(p.x, p.y, p.z, M.yaw + q.side * Math.PI / 2, S.color);
    if (q.side > 0) this.recL = 1; else this.recR = 1;
    M.rock -= q.side * 0.012;
    if (q.first) { this.sfxAt(S.sfx as BrineSfx, p.x, p.z, 1, 0.94 + Math.random() * 0.12); this.shake = Math.max(this.shake, 0.18); }
    else if (q.i === Math.floor(q.n / 2)) this.sfxAt(S.sfx as BrineSfx, p.x, p.z, 0.6, 0.85 + Math.random() * 0.1);
  }
  boostNow() {
    if (!this.me.alive || this.boost < 1 || this.cineHolds()) return;
    this.boost = 0; this.boostT = 2.6; this.sfxAt("boost", this.me.x, this.me.z, 1); this.sfxAt("sail", this.me.x, this.me.z, 0.8);
  }
  /** SPECIAL */
  specialNow() {
    if (!this.me.alive || this.specialCharge < 1 || this.cineHolds()) return;
    this.specialCharge = 0;
    const M = this.me, X = this.special, dmg = X.dmg * (1 + this.up("cannons") * 0.1) * (1 + this.diff * 0.12);
    this.sfxAt(X.sfx as BrineSfx, M.x, M.z, 1);
    switch (X.id) {
      case "keg": for (let k = 0; k < 3; k++) { const kg = this.kegs.find((q) => !q.on); if (!kg) break; const a = M.yaw + Math.PI + (k - 1) * 0.4, d = M.len * 0.6 + k * 2; kg.on = true; kg.x = M.x + Math.sin(a) * d; kg.z = M.z + Math.cos(a) * d; kg.t = 0; } break;
      case "barrels": for (let k = 0; k < 5; k++) { const a = M.yaw + (k - 2) * 0.22, d = 24 + (k % 2) * 8, bx = M.x + Math.sin(M.yaw) * M.len * 0.5, bz = M.z + Math.cos(M.yaw) * M.len * 0.5; this.shots.fire(PLAYER, "fire", bx, M.y + 3, bz, M.x + Math.sin(a) * d, 0.5, M.z + Math.cos(a) * d, 1.0, dmg, { splash: X.radius, burn: 6, big: 2.6 }); } break;
      case "mortar": { const T = this.densest(60); for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, r = k === 0 ? 0 : 3 + Math.random() * 9; this.mortar(M.x, M.y + 3, M.z, T.x + Math.sin(a) * r, T.z + Math.cos(a) * r, dmg, PLAYER, "mortar", 1.8 + k * 0.12); } break; }
      case "chainstorm": this.fleet.each(FOE_SIDE, M.x, M.z, X.radius, (s) => { this.shots.fire(PLAYER, "chain", M.x, M.y + 2, M.z, s.x + Math.sin(s.yaw) * s.speed * 0.8, 0.8, s.z + Math.cos(s.yaw) * s.speed * 0.8, 0.8, dmg, { splash: 2, slow: 4 }); }); break;
      case "thunder": {
        this.fleet.each(FOE_SIDE, M.x, M.z, X.radius, (s) => { this.bolt(s.x, s.y + 3, s.z); this.fleet.hit(s, dmg, s.x, s.z, 0, 1.5); });
        if (this.boss.alive && Math.hypot(this.boss.x - M.x, this.boss.z - M.z) < X.radius + this.boss.r) { this.bolt(this.boss.x, this.boss.y + this.boss.h, this.boss.z); this.boss.hit(dmg * 1.2, this.boss.x, this.boss.z); }
        for (let i = 0; i < this.items.towers.length; i++) { const t = this.items.towers[i]; if (t.on && !t.dead && Math.hypot(t.x - M.x, t.z - M.z) < X.radius) { this.bolt(t.x, t.y + 9, t.z); this.items.hurtTower(i, dmg); } }
        this.world.flash = 1; this.shake = Math.max(this.shake, 0.6); break;
      }
      case "whirl": { const T = this.densest(50); this.items.whirl(T.x, T.z, X.radius, 6, dmg / 6, PLAYER); break; }
    }
  }
  /** the middle of the biggest group of enemy ships in reach (or a point ahead) */
  private densest(r: number) {
    const M = this.me, T = this.TA; let best = -1;
    T.x = M.x + Math.sin(M.yaw) * 28; T.z = M.z + Math.cos(M.yaw) * 28;
    for (const s of this.fleet.ships) { if (!s.on || s.sink > 0 || s.side !== FOE_SIDE || Math.hypot(s.x - M.x, s.z - M.z) > r) continue; const n = this.fleet.countNear(FOE_SIDE, s.x, s.z, 14); if (n > best) { best = n; T.x = s.x; T.z = s.z; } }
    if (best < 0 && this.boss.alive && Math.hypot(this.boss.x - M.x, this.boss.z - M.z) < r + 20) { T.x = this.boss.x; T.z = this.boss.z; }
    return T;
  }
  private updateKegs(dt: number) {
    for (const k of this.kegs) {
      if (!k.on) continue;
      k.t += dt;
      const near = this.fleet.countNear(FOE_SIDE, k.x, k.z, 7) > 0 || (this.boss.alive && Math.hypot(this.boss.x - k.x, this.boss.z - k.z) < this.boss.r + 4);
      if ((k.t > 0.8 && near) || k.t > 14) { k.on = false; this.blast(PLAYER, k.x, k.z, this.special.radius, this.special.dmg * (1 + this.up("cannons") * 0.1) * (1 + this.diff * 0.12)); this.sfxAt("keg_boom", k.x, k.z, 1); }
      else if (Math.random() < dt * 3) this.glow.spawn(k.x, this.world.waterY(k.x, k.z) + 1.2, k.z, 0, 0.5, 0, 0.3, 0.5, 0.2, 0xffb84a, 0.9);
    }
  }
  /** the kegs drawn with the floating loot */
  kegsOn() { return this.kegs; }

  // ---------------------------------------------------------------- hits, damage and the enemy's guns
  hurtMe(dmg: number, fx: number, fz: number, quiet = false) {
    if (!this.me.alive || this.mode === "attract" || this.mode === "won" || this.cineHolds()) return;
    if (this.inv > 0 && !quiet) return;
    if (this.powers.iron > 0) { if (!quiet && Math.random() < 0.3) this.sfxAt("shield", this.me.x, this.me.z, 0.5); return; }
    this.hp -= dmg; this.calmT = 0;
    if (!quiet) { this.inv = 0.12; this.hurtFlash = 1; this.me.rock += 0.15; this.sfxAt("hurt", this.me.x, this.me.z, 0.6, 0.9 + Math.random() * 0.2); this.ev({ k: "hurt", angle: Math.atan2(fx - this.me.x, fz - this.me.z) - this.camYaw }); }
    if (this.hp <= 0) this.meDown();
  }
  private meDown() {
    this.hp = 0; this.me.alive = false; this.downT = 0;
    this.sfxAt("sink", this.me.x, this.me.z, 1); this.sfxAt("fail", this.me.x, this.me.z, 0.8);
    this.boomAt(this.me.x, this.me.y + 2, this.me.z, 5, 0xff8a3a);
    this.crewLv = Math.max(this.up("crew"), this.crewLv - 1); this.crewXp = 0;
    this.lives--; this.opts.onLives(Math.max(1, this.lives));
    this.setSlow(0.4, 1.2);
    if (this.lives > 0) { this.ev({ k: "heart", lives: this.lives }); this.pend(2.6, "revive"); }
    else { this.ev({ k: "outOfHearts" }); this.pend(3.2, "retry"); }
  }
  private revive() {
    const M = this.me;
    M.alive = true; M.roll = 0; this.setLoadout(this.opts); this.hp = this.maxHp; this.inv = 3;
    this.fleet.each(FOE_SIDE, M.x, M.z, 16, (s) => this.fleet.hit(s, 1, M.x, M.z, 12));
    this.items.ring(M.x, M.z, 2, 18, 0.8, 0xffd23a);
    this.glow.spawn(M.x, M.y + 3, M.z, 0, 1, 0, 0.8, 5, 1, 0xffd23a, 1);
    this.sfxAt("heal", M.x, M.z, 1); this.sfxAt("bell", M.x, M.z, 0.7);
  }
  ballHitShip(b: Ball, s: Ship) {
    const sunk = this.fleet.hit(s, b.dmg, b.x - b.vx * 0.05, b.z - b.vz * 0.05, b.kind === "bomb" ? 5 : 1.5, b.slow > 0 ? b.slow * 4 : 0, b.burn);
    this.splinters(b.x, b.y, b.z, 5);
    if (b.kind === "fire" || b.kind === "star") this.glow.spawn(b.x, b.y, b.z, 0, 1, 0, 0.3, 1.4, 0.4, b.color, 1);
    if (b.kind === "frost") { this.sfxAt("freeze", b.x, b.z, 0.5); for (let k = 0; k < 5; k++) this.chips.spawn(s.x + (Math.random() - 0.5) * s.beam * 2, this.world.waterY(s.x, s.z) + 0.3, s.z + (Math.random() - 0.5) * s.len, 0, 0.6, 0, 1.2, 0.5, 0.3, 0xbff4ff, 0.9); }
    this.sfxAt("hit_wood", b.x, b.z, 0.55, 0.9 + Math.random() * 0.25);
    if (Math.random() < 0.35 || sunk) this.pop(b.x, b.y + 2, b.z, String(Math.round(b.dmg)), b.kind === "iron" ? "#ffffff" : this.shot.color, false);
    if (b.splash > 3) this.blast(PLAYER, b.x, b.z, b.splash, b.dmg * 0.45, s.i);
    if (b.chain > 0) this.chainBolt(s, b.dmg * 0.6, b.chain);
  }
  /** a player's ball that missed the ships: the boss or a fort tower? */
  ballHitOther(b: Ball) {
    if (this.boss.hitTest(b)) { this.sfxAt("boss_hit", b.x, b.z, 0.6); if (Math.random() < 0.3) this.pop(b.x, b.y + 2, b.z, String(Math.round(b.dmg)), "#ffd27a", false); if (b.splash > 3) this.blast(PLAYER, b.x, b.z, b.splash, b.dmg * 0.4); return true; }
    const T = this.items.towers;
    for (let i = 0; i < T.length; i++) { const t = T[i]; if (!t.on || t.dead) continue; if (Math.hypot(b.x - t.x, b.z - t.z) < 3.4 && b.y < t.y + 10 && b.y > t.y - 2) { this.items.hurtTower(i, b.dmg); this.sfxAt("tower_hit", t.x, t.z, 0.6); return true; } }
    const I = this.world.isles;
    for (const isl of I) { if (isl.top < 2.5 || Math.abs(b.x - isl.x) > isl.r || Math.abs(b.z - isl.z) > isl.r) continue; const d = Math.hypot(b.x - isl.x, b.z - isl.z); if (d < isl.r * 0.8 && b.y < this.world.isleH(isl, d, Math.atan2(b.x - isl.x, b.z - isl.z))) { this.puffs.spawn(b.x, b.y, b.z, 0, 1, 0, 0.8, 0.6, 2.4, 0xb8a888, 0.6); return true; } }
    return false;
  }
  ballHitMe(b: Ball) {
    this.hurtMe(b.dmg, b.x, b.z);
    if (b.slow > 0) this.meSlow = Math.max(this.meSlow, b.slow);
    this.splinters(b.x, b.y, b.z, 4);
    if (b.kind === "spit" || b.kind === "frostbreath" || b.kind === "ghost") this.glow.spawn(b.x, b.y, b.z, 0, 0.6, 0, 0.4, 2, 0.5, b.color, 0.9);
  }
  ballLanded(b: Ball, wy: number) {
    const big = b.kind === "mortar" || b.kind === "lava" || b.splash > 3;
    this.splashAt(b.x, wy, b.z, big ? 1.6 : b.kind === "grape" ? 0.4 : 0.8);
    if (b.kind === "mortar" || b.kind === "lava") { this.blast(b.side, b.x, b.z, b.splash, b.dmg); if (b.kind === "lava") for (let k = 0; k < 6; k++) this.glow.spawn(b.x + (Math.random() - 0.5) * 3, wy + 0.5, b.z + (Math.random() - 0.5) * 3, 0, 2, 0, 0.8, 1.2, 0.3, 0xff6a1a, 1); }
    else if (b.side === PLAYER && b.splash > 3) this.blast(PLAYER, b.x, b.z, b.splash, b.dmg * 0.5);
    if (b.kind === "frost") for (let k = 0; k < 4; k++) this.chips.spawn(b.x + (Math.random() - 0.5) * 3, wy + 0.2, b.z + (Math.random() - 0.5) * 3, 0, 0.4, 0, 1.4, 0.6, 0.4, 0xbff4ff, 0.9);
    const d = Math.hypot(b.x - this.me.x, b.z - this.me.z);
    if (d < 60) this.sfxAt(big ? "big_splash" : "splash", b.x, b.z, big ? 0.9 : 0.5, 0.85 + Math.random() * 0.3);
  }
  /** an explosion: hurts the other side round (x, z) */
  blast(side: number, x: number, z: number, r: number, dmg: number, skip = -1) {
    const F = this.fleet, wy = this.world.waterY(x, z);
    if (side === PLAYER) {
      F.each(FOE_SIDE, x, z, r, (s, d) => { if (s.i !== skip) F.hit(s, dmg * (1 - (d / (r + s.r)) * 0.4), x, z, 4); });
      if (this.boss.alive && Math.hypot(this.boss.x - x, this.boss.z - z) < r + this.boss.r) this.boss.hit(dmg * 0.7, x, z);
      for (let i = 0; i < this.items.towers.length; i++) { const t = this.items.towers[i]; if (t.on && !t.dead && Math.hypot(t.x - x, t.z - z) < r + 3) this.items.hurtTower(i, dmg * 0.6); }
    } else {
      const M = this.me;
      if (M.alive && Math.hypot(M.x - x, M.z - z) < r + M.r * 0.6) this.hurtMe(dmg, x, z);
      F.each(ALLY, x, z, r, (s) => F.hit(s, dmg * 0.8, x, z));
    }
    this.boomAt(x, wy + 0.5, z, r, side === PLAYER ? 0xffb84a : 0xff6a3a);
    if (r >= 4) this.sfxAt(side === PLAYER ? "keg_boom" : "explode", x, z, 0.55);
    this.shakeAt(x, z, r * 0.1);
  }
  /** an enemy ship's broadside at a target */
  broadside(s: Ship, side: number, T: Target, n: number, dmg: number) {
    const m = this.fleet.model(s.model);
    this.fleet.gunPos(m, s.x, s.y, s.z, s.yaw, s.pitch, s.roll + s.heel, side, n, MUZ);
    const d = Math.hypot(T.x - s.x, T.z - s.z), time = clamp(d / 50, 0.4, 1.4), miss = 3 + d * 0.05;
    for (let i = 0; i < n; i++) {
      const p = MUZ[i];
      this.shots.fire(FOE_SIDE, s.ghost > 0 ? "ghost" : "foe", p.x, p.y, p.z, T.x + T.vx * time + (Math.random() - 0.5) * miss, 0.6, T.z + T.vz * time + (Math.random() - 0.5) * miss, time + i * 0.03, dmg, { splash: 1.6 });
      this.muzzle(p.x, p.y, p.z, s.yaw + side * Math.PI / 2, "#ffb84a");
    }
    this.sfxAt("foe_cannon", s.x, s.z, 0.8, 0.9 + Math.random() * 0.2);
  }
  bossBroadside(B: Boss, side: number, n: number, dmg: number) {
    const M = this.me, len = B.r * 2.2, c = Math.cos(B.yaw), sn = Math.sin(B.yaw), d = Math.hypot(M.x - B.x, M.z - B.z), time = clamp(d / 50, 0.5, 1.4);
    for (let i = 0; i < n; i++) {
      const lz = (i / Math.max(1, n - 1) - 0.5) * len * 0.75, lx = side * B.r * 0.42;
      const px = B.x + lx * c + lz * sn, pz = B.z - lx * sn + lz * c, py = B.y + 3.2;
      this.shots.fire(FOE_SIDE, B.kind === "ghostship" ? "ghost" : "foe", px, py, pz, M.x + M.vx * time + (Math.random() - 0.5) * 6, 0.6, M.z + M.vz * time + (Math.random() - 0.5) * 6, time + i * 0.04, dmg, { splash: 2, big: 1.3 });
      this.muzzle(px, py, pz, B.yaw + side * Math.PI / 2, B.kind === "ghostship" ? "#5affb0" : "#ffb84a");
    }
    this.sfxAt("foe_cannon", B.x, B.z, 1, 0.75); this.shake = Math.max(this.shake, 0.25);
  }
  mortar(x: number, y: number, z: number, tx: number, tz: number, dmg: number, side: number, kind: "mortar" | "lava" = "mortar", time = 2.4) {
    const splash = kind === "lava" ? 4.5 : 5;
    this.shots.fire(side, kind, x, y, z, tx, 0.4, tz, time, dmg, { splash, grav: 18, burn: kind === "lava" ? 3 : 0 });
    if (side !== PLAYER) this.items.ring(tx, tz, splash, splash, time, 0xff3a3a, true);
    this.sfxAt("mortar_fire", x, z, 0.7);
    if (side !== PLAYER) this.sfxAt("whistle", tx, tz, 0.6, 0.9 + Math.random() * 0.2);
    this.puffs.spawn(x, y, z, 0, 3, 0, 1.4, 1.5, 4, 0x8a8480, 0.5);
  }
  fireshipBlast(s: Ship) {
    this.fleet.hit(s, s.hp + 1, s.x, s.z);
    this.blast(FOE_SIDE, s.x, s.z, 9, 70 * (1 + this.diff * 0.25));
    this.fleet.each(FOE_SIDE, s.x, s.z, 9, (o) => { if (o !== s) this.fleet.hit(o, 120, s.x, s.z, 6); });
    this.boomAt(s.x, s.y + 2, s.z, 8, 0xff7a2a); this.sfxAt("explode", s.x, s.z, 1); this.shake = Math.max(this.shake, 0.8);
  }
  /** a red ring then a burst of water (a tentacle, a lightning strike, a monster erupting) */
  eruption(x: number, z: number, r: number, dmg: number, tentacle = false) {
    const M = this.me, wy = this.world.waterY(x, z);
    if (M.alive && Math.hypot(M.x - x, M.z - z) < r + M.r * 0.5) { this.hurtMe(dmg, x, z); M.kx += (M.x - x) * 0.8; M.kz += (M.z - z) * 0.8; }
    this.fleet.each(ALLY, x, z, r, (s) => this.fleet.hit(s, dmg, x, z));
    for (let k = 0; k < 18; k++) { const a = Math.random() * 6.28, s = Math.random() * r * 0.8; this.foam.spawn(x + Math.sin(a) * s, wy + 0.2, z + Math.cos(a) * s, Math.sin(a) * 4, 6 + Math.random() * 8, Math.cos(a) * 4, 1.2, 1.2, 3, 0xffffff, 0.8, 14); }
    this.items.ring(x, z, 1, r * 1.6, 0.7, 0xffffff);
    this.sfxAt(tentacle ? "tentacle" : "boss_burst", x, z, 1); this.shakeAt(x, z, 0.6);
  }
  shockWave(x: number, z: number, R: number, dmg: number) {
    const w = this.waves2.find((q) => !q.on); if (!w) return;
    w.on = true; w.x = x; w.z = z; w.t = 0; w.R = R; w.dmg = dmg; w.hit = false;
    this.items.ring(x, z, 2, R, 1.8, 0xff8a3a);
    this.sfxAt("boss_burst", x, z, 1);
  }
  private updateStrikes(dt: number) {
    for (const s of this.strikes) { if (!s.on) continue; s.t += dt; if (s.t > 1.2) { s.on = false; this.bolt(s.x, this.world.waterY(s.x, s.z), s.z); this.eruption(s.x, s.z, 5, s.dmg); this.sfxAt("thunder_clap", s.x, s.z, 1); this.world.flash = 1; } }
    const M = this.me;
    for (const w of this.waves2) {
      if (!w.on) continue; w.t += dt; const r = (w.t / 1.8) * w.R;
      if (!w.hit && M.alive && Math.abs(Math.hypot(M.x - w.x, M.z - w.z) - r) < 3.5) { w.hit = true; this.hurtMe(w.dmg, w.x, w.z); M.kx += (M.x - w.x) * 0.3; M.kz += (M.z - w.z) * 0.3; }
      if (w.t > 1.8) w.on = false;
    }
  }
  /** lightning from the storm: now and then it hunts your ship (a ring warns where) */
  private thunderAt(x: number, z: number) {
    this.sfxAt("thunder_clap", x, z, 0.7, 0.8 + Math.random() * 0.3);
    if (this.phase === "battle" && this.leg.kind === "storm" && Math.random() < 0.7) {
      const s = this.strikes.find((q) => !q.on); if (!s) return;
      const M = this.me; s.on = true; s.t = 0; s.x = M.x + M.vx * 1.2 + (Math.random() - 0.5) * 8; s.z = M.z + M.vz * 1.2 + (Math.random() - 0.5) * 8; s.dmg = 40 * (1 + this.diff * 0.2);
      this.items.ring(s.x, s.z, 5, 5, 1.2, 0xfff07a, true);
    }
  }
  whirlPull(x: number, z: number, r: number, dmg: number, side: number, dt: number) {
    if (side === PLAYER) {
      this.fleet.each(FOE_SIDE, x, z, r * 1.6, (s, d) => { const k = 16 * dt; s.kx += ((x - s.x) / (d || 1)) * k; s.kz += ((z - s.z) / (d || 1)) * k; s.yaw += dt * 1.4; if (d < r) this.fleet.hit(s, dmg * dt, x, z); });
      if (this.boss.alive && Math.hypot(this.boss.x - x, this.boss.z - z) < r + this.boss.r && Math.random() < dt * 4) this.boss.hit(dmg * 0.25, x, z);
    } else {
      const M = this.me, d = Math.hypot(M.x - x, M.z - z);
      if (M.alive && d < r * 1.5) { const k = 9 * dt; M.kx += ((x - M.x) / (d || 1)) * k; M.kz += ((z - M.z) / (d || 1)) * k; if (d < r * 0.6) this.hurtMe(dmg * dt, x, z, true); }
    }
  }
  towerFire(t: { x: number; y: number; z: number }) {
    const M = this.me, d = Math.hypot(M.x - t.x, M.z - t.z), time = clamp(d / 50, 0.6, 1.8);
    for (let k = 0; k < 2; k++) this.shots.fire(FOE_SIDE, "foe", t.x, t.y + 8.6, t.z, M.x + M.vx * time + (Math.random() - 0.5) * 5, 0.6, M.z + M.vz * time + (Math.random() - 0.5) * 5, time + k * 0.1, 16 * (1 + this.diff * 0.2), { splash: 2, big: 1.2 });
    this.muzzle(t.x, t.y + 8.6, t.z, Math.atan2(M.x - t.x, M.z - t.z), "#ffb84a");
    this.sfxAt("fort_fire", t.x, t.z, 0.8);
  }
  towerDown(t: { x: number; y: number; z: number }) {
    this.towersDown++;
    this.boomAt(t.x, t.y + 5, t.z, 6, 0xffb84a); this.sfxAt("tower_fall", t.x, t.z, 1); this.shakeAt(t.x, t.z, 0.8);
    this.items.coins(t.x + 6, t.z + 6, Math.round(40 + this.diff * 12));
    this.ev({ k: "toast", text: `Gun tower down ${this.towersDown}/${this.leg.need}`, color: "#ffb84a" });
  }
  markHauled(x: number, z: number) {
    this.hauled++;
    this.items.coins(x, z, Math.round(60 + this.diff * 20));
    if (Math.random() < 0.4) this.items.drop("bottle", x, z, 1, POWERS[Math.floor(Math.random() * POWERS.length)].id);
    this.sfxAt("haul", x, z, 1); this.glow.spawn(x, this.world.waterY(x, z) + 2, z, 0, 2, 0, 1, 3, 6, 0xffd23a, 0.9);
    this.ev({ k: "toast", text: `Treasure hauled ${this.hauled}/${this.leg.need}`, color: "#ffd23a" });
  }
  shipSunk(s: Ship) {
    if (s.role === "merchant") { this.sfxAt("merchant_hit", s.x, s.z, 1); if (this.phase === "battle") this.lost("merchant"); return; }
    this.sunk++; this.legKills++;
    this.items.coins(s.x, s.z, s.gold);
    for (let k = 0; k < Math.min(6, 2 + Math.round(s.len / 4)); k++) this.items.drop("plank", s.x, s.z);
    if (s.elite || s.role === "treasure") { this.items.drop("bottle", s.x, s.z, 1, POWERS[Math.floor(Math.random() * POWERS.length)].id); this.items.drop("chest", s.x, s.z, Math.round(s.gold * 0.8)); }
    else if (Math.random() < 0.05 + (FOE[s.kind].hp >= 400 ? 0.2 : 0)) this.items.drop(this.lives < MAX_LIVES && Math.random() < 0.45 ? "heart" : Math.random() < 0.5 ? "bottle" : "barrel", s.x, s.z, 20 + this.diff * 5, POWERS[Math.floor(Math.random() * POWERS.length)].id);
    this.boomAt(s.x, s.y + 1.5, s.z, Math.max(3, s.len * 0.3), 0xff8a3a);
    this.sfxAt(s.kind === "fireship" ? "explode" : "sink", s.x, s.z, 0.8, 0.9 + Math.random() * 0.2);
    // the big ones go down on camera
    if (this.mode !== "attract" && !this.cine && this.sinkCd <= 0 && (s.elite || s.role === "treasure" || FOE[s.kind].hp >= 420) && Math.hypot(s.x - this.me.x, s.z - this.me.z) < 80) {
      this.sinkCd = 22; this.cine = { kind: "sink", t: 0, dur: 2.2, a: Math.atan2(this.me.x - s.x, this.me.z - s.z), x: s.x, z: s.z, s }; this.setSlow(0.5, 1.4);
    }
  }
  bossPhase(n: number) { this.sfxAt("boss_phase", this.boss.x, this.boss.z, 1); this.sfxAt("boss_roar", this.boss.x, this.boss.z, 0.8); this.shake = Math.max(this.shake, 0.5); this.ev({ k: "bossPhase", n }); }
  bossAdds(phase: number) {
    const L = this.leg, w = L.waves[Math.min(L.waves.length - 1, phase)], B = this.boss;
    for (const [kind, c] of w.ships) for (let k = 0; k < Math.ceil(c * 0.5); k++) { const a = Math.random() * 6.28, d = B.r + 10 + Math.random() * 10; this.queue.push({ kind, x: B.x + Math.sin(a) * d, z: B.z + Math.cos(a) * d, elite: k === 0 && phase > 0, ghost: B.kind === "ghostship" ? 0.8 : 0 }); }
    this.sfxAt("foe_horn", B.x, B.z, 0.7);
  }
  bossCue(what: string, x: number, z: number) {
    const k: BrineSfx = what === "dive" ? "boss_roar" : what === "lava" ? "boss_lava" : what === "fade" ? "ghost_fade" : what === "mortar" ? "mortar_fire" : what === "frostbreath" ? "boss_frost" : "boss_spit";
    this.sfxAt(k, x, z, 0.9);
  }
  bossDown() {
    const B = this.boss;
    this.sfxAt("boss_down", B.x, B.z, 1); this.shake = 1;
    this.items.coins(B.x, B.z, Math.round(300 + this.diff * 90));
    this.items.drop("heart", B.x, B.z); this.items.drop("chest", B.x, B.z, Math.round(150 + this.diff * 40)); this.items.drop("bottle", B.x, B.z, 1, "double");
    for (let k = 0; k < 5; k++) this.boomAt(B.x + (Math.random() - 0.5) * B.r * 1.5, B.y + B.h * Math.random(), B.z + (Math.random() - 0.5) * B.r * 1.5, 5, 0xffb84a);
    this.ev({ k: "bossDown", name: B.name });
    this.setSlow(0.3, 1.6);
    this.cine = { kind: "bossDown", t: 0, dur: 3.6, a: Math.atan2(this.me.x - B.x, this.me.z - B.z), x: B.x, z: B.z, s: null };
    for (const s of this.fleet.ships) if (s.on && s.sink <= 0 && s.side === FOE_SIDE) this.fleet.hit(s, s.hp + 1, B.x, B.z);
    this.queue.length = 0;
  }

  // ---------------------------------------------------------------- plunder, crew, hearts and powers
  collect(kind: LootKind, value: number, power: PowerId, x: number, y: number, z: number) {
    switch (kind) {
      case "coin": this.addCoins(value); if (Math.random() < 0.5) this.sfxAt("coin", x, z, 0.8, 0.95 + Math.random() * 0.2); break;
      case "barrel": this.addCoins(value); this.sfxAt("barrel", x, z, 0.9); this.pop(x, y + 1.5, z, `+${Math.round(value)}`, "#ffd23a", false); break;
      case "chest": this.addCoins(value); this.sfxAt("chest", x, z, 1); this.pop(x, y + 2, z, `+${Math.round(value)}`, "#ffd23a", true); break;
      case "bottle": this.gotPower(power); this.sfxAt("bottle", x, z, 0.8); break;
      case "heart": this.gotHeart(); break;
      default: break;
    }
  }
  addCoins(n: number) {
    const v = Math.max(1, Math.round(n * (this.powers.double > 0 ? 2 : 1) * (1 + this.up("greed") * 0.1)));
    this.coins += v; this.legCoins += v; this.stageCoins += v; this.plunder += v;
    if (this.mode !== "attract") this.opts.onCoins(this.coins);
    // plunder raises the crew
    if (this.crewLv < CREW_MAX) {
      this.crewXp += v;
      const need = crewNeed(this.crewLv);
      if (this.crewXp >= need) {
        this.crewXp -= need; this.crewLv++; this.setLoadout(this.opts); this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
        this.sfxAt("crew_up", this.me.x, this.me.z, 1); this.glow.spawn(this.me.x, this.me.y + 4, this.me.z, 0, 1.5, 0, 1, 4, 1, 0x7cff8a, 0.9);
        this.ev({ k: "crew", lv: this.crewLv, guns: this.guns });
      }
    }
  }
  gotHeart() {
    if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); this.ev({ k: "toast", text: "+1 heart", color: "#ff5a7a" }); }
    else { this.hp = this.maxHp; this.ev({ k: "toast", text: "Hull fully repaired!", color: "#7cff8a" }); }
    this.sfxAt("heart", this.me.x, this.me.z, 0.9);
    this.glow.spawn(this.me.x, this.me.y + 3, this.me.z, 0, 1, 0, 0.6, 3, 0.6, 0xff4d6d, 0.9);
  }
  gotPower(p: PowerId) {
    const P0 = powerOf(p); this.powers[p] = P0.secs;
    this.sfxAt(p === "iron" ? "shield" : "power", this.me.x, this.me.z, 0.9);
    this.ev({ k: "toast", text: `${P0.name}! ${P0.desc}`, color: P0.color });
    this.glow.spawn(this.me.x, this.me.y + 3, this.me.z, 0, 1.5, 0, 0.7, 3, 0.8, hex(P0.color), 0.9);
  }
  magnetR() { return 9 + (this.powers.magnet > 0 ? 34 : 0); }
  /** who an enemy ship goes for: you, or (half of them, in an escort) the merchant */
  targetFor(s: Ship): Target {
    const C = this.merchant;
    if (C && C.on && C.sink <= 0 && s.i % 2 === 0 && this.leg.kind === "convoy") { const T = this.TC; T.x = C.x; T.z = C.z; T.vx = Math.sin(C.yaw) * C.speed; T.vz = Math.cos(C.yaw) * C.speed; T.r = C.r; return T; }
    const M = this.me, T = this.TM; T.x = M.x; T.z = M.z; T.vx = M.vx; T.vz = M.vz; T.r = M.r;
    if (!M.alive) { T.x = M.x + 60; }
    return T;
  }
  convoyGoal() { this.goal.z = this.goalZ; this.goal.x = this.world.laneX(this.goalZ); return this.goal; }

  // ---------------------------------------------------------------- effects and sound
  muzzle(x: number, y: number, z: number, a: number, color: string) {
    const sx = Math.sin(a), sz = Math.cos(a);
    this.glow.spawn(x + sx * 0.6, y, z + sz * 0.6, sx * 3, 0, sz * 3, 0.12, 1.2, 2.6, 0xffc86a, 1);
    if (color !== "#3a3a40") this.glow.spawn(x + sx, y, z + sz, sx * 2, 0, sz * 2, 0.2, 0.8, 1.6, hex(color), 0.8);
    this.puffs.spawn(x + sx, y, z + sz, sx * 5 + (Math.random() - 0.5), 1.2, sz * 5 + (Math.random() - 0.5), 1.6, 1.0, 4.2, 0xe8e4dc, 0.55, 0, 2.2);
  }
  foamAt(x: number, z: number, w: number, speed: number) { this.foam.spawn(x + (Math.random() - 0.5) * w, this.world.waterY(x, z) + 0.25, z + (Math.random() - 0.5) * w, 0, 0, 0, 2 + Math.min(1, speed / 10), w * 0.8, w * 2.6, 0xffffff, 0.45); }
  splashAt(x: number, wy: number, z: number, k: number) {
    for (let i = 0; i < 6 + k * 6; i++) { const a = Math.random() * 6.28, s = Math.random() * 1.5 * k; this.foam.spawn(x + Math.sin(a) * 0.4, wy + 0.2, z + Math.cos(a) * 0.4, Math.sin(a) * s, (4 + Math.random() * 5) * k, Math.cos(a) * s, 0.9, 0.5 * k, 1.6 * k, 0xffffff, 0.85, 16); }
    this.foam.spawn(x, wy + 0.3, z, 0, 0, 0, 1.4, 1.2 * k, 4 * k, 0xffffff, 0.5);
  }
  splinters(x: number, y: number, z: number, n: number, color = 0x8a5a34) {
    for (let k = 0; k < n; k++) this.chips.spawn(x, y, z, (Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9, 1.1, 0.35, 0.3, color, 1, 16, 0, 0, this.world.waterY(x, z));
    this.sparks.spawn(x, y, z, 0, 0, 0, 0.15, 1.2, 0.4, 0xffd88a, 0.9);
  }
  fireAt(x: number, y: number, z: number) {
    this.glow.spawn(x, y, z, (Math.random() - 0.5) * 0.6, 2 + Math.random() * 2, (Math.random() - 0.5) * 0.6, 0.5, 0.9, 0.2, Math.random() < 0.5 ? 0xff7a2a : 0xffc04a, 0.95);
    if (Math.random() < 0.3) this.puffs.spawn(x, y + 1, z, 0.3, 2.4, 0.1, 2, 0.8, 3, 0x3a3436, 0.5);
  }
  bubble(x: number, z: number) { this.foam.spawn(x, this.world.waterY(x, z) + 0.1, z, 0, 0.6, 0, 1, 0.3, 1.2, 0xeef8ff, 0.7); }
  boomAt(x: number, y: number, z: number, r: number, color: number) {
    this.glow.spawn(x, y + r * 0.3, z, 0, 0, 0, 0.45, r * 0.6, r * 1.8, color, 1);
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, s = 2 + Math.random() * r * 1.5; this.sparks.spawn(x, y + 0.5, z, Math.sin(a) * s, 3 + Math.random() * 6, Math.cos(a) * s, 0.7, 0.5, 0.08, color, 1, 12, 0, 2); }
    for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28; this.puffs.spawn(x + Math.sin(a) * r * 0.3, y + 0.4, z + Math.cos(a) * r * 0.3, Math.sin(a) * 2, 1.6 + Math.random(), Math.cos(a) * 2, 1.6, r * 0.35, r * 1.1, 0x4a4048, 0.55); }
  }
  /** a lightning bolt from the clouds down to (x, y, z) */
  bolt(x: number, y: number, z: number) {
    let px = x + (Math.random() - 0.5) * 6, pz = z + (Math.random() - 0.5) * 6;
    for (let i = 10; i >= 0; i--) { const t = i / 10, by = y + t * 50, bx = lerp(x, px, t), bz = lerp(z, pz, t); this.glow.spawn(bx + (Math.random() - 0.5) * 2, by, bz + (Math.random() - 0.5) * 2, 0, 0, 0, 0.22, 1.6, 1.2, 0xfff4a8, 1); if (i === 5) { px += (Math.random() - 0.5) * 8; pz += (Math.random() - 0.5) * 8; } }
    this.glow.spawn(x, y + 1, z, 0, 0, 0, 0.3, 6, 3, 0xfff4a8, 1);
  }
  /** thunder shot: the lightning jumps on to nearby ships */
  private chainBolt(from: Ship, dmg: number, n: number) {
    let cur = from;
    for (let k = 0; k < n; k++) {
      const j = this.fleet.nearest(FOE_SIDE, cur.x, cur.z, 22, cur.i); if (j < 0) break;
      const s = this.fleet.ships[j];
      for (let i = 0; i <= 6; i++) { const t = i / 6; this.glow.spawn(lerp(cur.x, s.x, t) + (Math.random() - 0.5), lerp(cur.y + 3, s.y + 3, t) + (Math.random() - 0.5), lerp(cur.z, s.z, t) + (Math.random() - 0.5), 0, 0, 0, 0.18, 0.9, 0.6, 0xffe14a, 1); }
      this.fleet.hit(s, dmg, cur.x, cur.z); cur = s;
    }
    this.sfxAt("zap", from.x, from.z, 0.6);
  }
  shakeAt(x: number, z: number, k: number) { const d = Math.hypot(x - this.me.x, z - this.me.z); this.shake = Math.max(this.shake, k * clamp(1 - d / 60, 0, 1)); }
  sfxAt(k: BrineSfx, x: number, z: number, gain = 1, rate = 1) {
    if (this.mode === "attract") return;
    const now = this.time, last = this.lastSfx.get(k) ?? -1;
    if (now - last < 0.05) return;
    this.lastSfx.set(k, now);
    const dx = x - this.camX, dz = z - this.camZ, d = Math.hypot(x - this.me.x, z - this.me.z);
    const right = -Math.cos(this.camYaw) * dx + Math.sin(this.camYaw) * dz;
    const pan = clamp(right / 26, -0.85, 0.85), fall = clamp(1 - d / 110, 0.12, 1);
    sfx(k, { pan, rate, gain: gain * fall });
  }
  pop(x: number, y: number, z: number, text: string, color: string, big: boolean) { const p = this.pops.find((q) => !q.on); if (!p) return; p.on = true; p.x = x; p.y = y; p.z = z; p.t = 0; p.text = text; p.color = color; p.big = big; }
  private ambient(dt: number) {
    if (this.mode === "attract") return;
    const M = this.me;
    this.gullT -= dt;
    if (this.gullT <= 0) { this.gullT = 7 + Math.random() * 10; if (!this.plan.sea.night && this.world.storm < 0.3) this.sfxAt("gull", M.x + (Math.random() - 0.5) * 40, M.z + 20, 0.6, 0.9 + Math.random() * 0.3); else this.sfxAt("creak", M.x, M.z, 0.5); }
    this.windT -= dt;
    if (this.world.storm > 0.3 && this.windT <= 0) { this.windT = 5; this.sfxAt("storm_wind", M.x, M.z, 0.7); }
    if (M.speed > 12 && Math.random() < dt * 0.5) this.sfxAt("bow", M.x, M.z, 0.6);
  }

  // ---------------------------------------------------------------- the bot (home screen, tests, the card clip)
  private botThink(dt: number) {
    this.botT -= dt; if (this.botT > 0) return; this.botT = 0.15;
    const M = this.me, W = this.world, Z = this.zone, F = this.fleet, B = this.boss;
    let tx = W.laneX(M.z + 40), tz = M.z + 40, go = 1, orbitR = 0, cx = 0, cz = 0;
    if (this.phase === "sail" && Z) { const z = Math.min(M.z + 40, Z.z); tx = W.laneX(z); tz = z; }
    else if (this.phase === "battle" && Z) {
      const L = this.leg.kind, f = F.nearest(FOE_SIDE, M.x, M.z, 140);
      if (L === "boss" && B.alive) { cx = B.x; cz = B.z; orbitR = B.r + 30; }
      else if (L === "treasure" && this.items.marksLeft() > 0) { const m = this.items.nearestMark(M.x, M.z); if (m) { tx = m.x; tz = m.z; go = Math.hypot(m.x - M.x, m.z - M.z) < 12 ? 0.2 : 1; } }
      else if (L === "convoy" && this.merchant && this.merchant.on) { cx = this.merchant.x; cz = this.merchant.z + 6; orbitR = 24; }
      else if (L === "chase" && this.prize && this.prize.on && this.prize.sink <= 0) { const P = this.prize; tx = P.x + Math.cos(P.yaw) * 22; tz = P.z - Math.sin(P.yaw) * 22; }
      else if (L === "fort" && this.items.towersLeft() > 0 && this.fortIsle) { cx = this.fortIsle.x; cz = this.fortIsle.z; orbitR = this.fortIsle.r + 30; }
      else if (f >= 0) { const s = F.ships[f]; cx = s.x; cz = s.z; orbitR = this.range * 0.55; }
      else { cx = Z.x; cz = Z.z; orbitR = 30; }
      // the buttons
      const near = F.countNear(FOE_SIDE, M.x, M.z, 34);
      if (this.specialCharge >= 1 && (near >= 3 || (B.alive && Math.hypot(B.x - M.x, B.z - M.z) < 50))) this.specialNow();
      if (this.boost >= 1 && (L === "chase" || this.phase === "battle" && Math.hypot(tx - M.x, tz - M.z) > 90)) this.boostNow();
    }
    if (orbitR > 0) {
      const a = Math.atan2(M.x - cx, M.z - cz), d = Math.hypot(M.x - cx, M.z - cz), k = clamp((d - orbitR) / orbitR, -0.9, 0.9);
      const yaw = a + this.orbitDir * (Math.PI / 2) * (1 + k);
      tx = M.x + Math.sin(yaw) * 30; tz = M.z + Math.cos(yaw) * 30;
      if (Math.random() < 0.01) this.orbitDir = -this.orbitDir;
    }
    // steer clear of the boss's strike and of rocks
    if (B.alive && B.ringR > 0 && Math.hypot(M.x - B.ringX, M.z - B.ringZ) < B.ringR + 8) { const a = Math.atan2(M.x - B.ringX, M.z - B.ringZ); tx = M.x + Math.sin(a) * 30; tz = M.z + Math.cos(a) * 30; go = 1; }
    let yaw = Math.atan2(tx - M.x, tz - M.z);
    const ahead = M.len + M.speed * 2, ax = M.x + Math.sin(M.yaw) * ahead, az = M.z + Math.cos(M.yaw) * ahead, isl = W.solid(ax, az, M.r + 6, OUT);
    if (isl) { const away = Math.atan2(ax - isl.x, az - isl.z); yaw = M.yaw + clamp(angDiff(M.yaw, away), -1.2, 1.2) * 1.4; }
    this.botYaw = yaw; this.botGo = go;
    if (this.mode === "attract" && !M.alive) this.revive();
  }

  // ---------------------------------------------------------------- the camera
  private chase(dt: number, snap: boolean) {
    const M = this.me, portrait = this.h > this.w * 1.05, battle = this.phase === "battle", boss = this.boss.alive;
    const D = (portrait ? 34 : 24) + M.len * 0.7 + (battle ? 6 : 0) + (boss ? 10 : 0);
    const H = (portrait ? 28 : 14) + M.len * 0.35 + (battle ? 4 : 0) + (boss ? 7 : 0);
    this.camYaw += angDiff(this.camYaw, M.yaw) * (snap ? 1 : Math.min(1, dt * 0.9));
    this.camD += (D - this.camD) * (snap ? 1 : Math.min(1, dt * 1.2)); this.camH += (H - this.camH) * (snap ? 1 : Math.min(1, dt * 1.2));
    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    const cx = M.x - sy * this.camD, cz = M.z - cy * this.camD; const chh = Math.max(M.y + this.camH, this.world.waterY(cx, cz) + 4);
    const k = snap ? 1 : Math.min(1, dt * 5);
    this.camX += (cx - this.camX) * k; this.camY += (chh - this.camY) * k; this.camZ += (cz - this.camZ) * k;
    const ahead = M.len * 0.6 + M.speed * 0.6 + (portrait ? 8 : 4), lx = M.x + sy * ahead, lz = M.z + cy * ahead, ly = M.y + 2;
    this.lookX += (lx - this.lookX) * k; this.lookY += (ly - this.lookY) * k; this.lookZ += (lz - this.lookZ) * k;
  }
  private snapCam() { this.chase(0, true); this.camera.position.set(this.camX, this.camY, this.camZ); this.camera.lookAt(this.lookX, this.lookY, this.lookZ); }
  private updateCamera(dt: number) {
    this.chase(dt, false);
    let px = this.camX, py = this.camY, pz = this.camZ; LOOKAT.set(this.lookX, this.lookY, this.lookZ);
    let fov = 50;
    const c = this.cine, M = this.me, W = this.world;
    if (c) {
      const u = clamp(c.t / c.dur, 0, 1), e = ease(u);
      switch (c.kind) {
        case "intro": {
          // from high over the sea ahead, a long crane down behind your ship
          const sx = c.x + 60, sz = c.z - 40, sy = 110;
          px = lerp(sx, this.camX, e); py = lerp(sy, this.camY, e); pz = lerp(sz, this.camZ, e);
          tV.set(c.x, 0, c.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, ease(clamp(u * 1.4 - 0.2, 0, 1)));
          fov = lerp(58, 50, e); break;
        }
        case "battle": case "storm": {
          const a = c.a + u * 0.9, r = this.zone ? this.zone.r * 0.8 : 50;
          const bx = c.x + Math.sin(a) * r, bz = c.z + Math.cos(a) * r, by = (c.kind === "storm" ? 26 : 34) - u * 8, k = smoothOut(u, 0.7);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(c.x, 1, c.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); break;
        }
        case "boss": {
          const B = this.boss, ba = Math.atan2(M.x - B.x, M.z - B.z), r = B.r * 2.6 + 14 - e * 4;
          const bx = B.x + Math.sin(ba + 0.4) * r, bz = B.z + Math.cos(ba + 0.4) * r, by = B.y + B.h * 0.5 + 3, k = smoothOut(u, 0.8);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(B.x, B.y + B.h * 0.7, B.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); fov = lerp(44, 50, k); break;
        }
        case "bossDown": {
          const B = this.boss, a = c.a + u * 1.4, r = Math.max(30, B.r * 4);
          const bx = c.x + Math.sin(a) * r, bz = c.z + Math.cos(a) * r, by = 10 + u * 8, k = smoothOut(u, 0.82);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(c.x, 3, c.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); break;
        }
        case "sink": {
          const s = c.s!, a = c.a + 1.1 + u * 0.5, r = s.len * 1.6 + 10;
          const bx = s.x + Math.sin(a) * r, bz = s.z + Math.cos(a) * r, by = 3.5 + u * 2, k = smoothOut(u, 0.75);
          px = lerp(bx, this.camX, k); py = lerp(by, this.camY, k); pz = lerp(bz, this.camZ, k);
          tV.set(s.x, s.y + 2, s.z); tV2.set(this.lookX, this.lookY, this.lookZ); LOOKAT.lerpVectors(tV, tV2, k); fov = lerp(42, 50, k); break;
        }
        case "won": {
          const a = c.a + u * 2.2, r = M.len * 1.6 + 12 + u * 10;
          px = M.x + Math.sin(a) * r; pz = M.z + Math.cos(a) * r; py = M.y + 5 + u * 14;
          LOOKAT.set(M.x, M.y + 4, M.z); fov = 50; break;
        }
      }
      const gy = W.waterY(px, pz) + 2; if (py < gy) py = gy;
    } else if (this.mode === "attract") {
      // the home screen: a slow orbit round your ship at sea
      const a = this.time * 0.07, r = 30 + M.len;
      px = lerp(px, M.x + Math.sin(a) * r, 0.6); pz = lerp(pz, M.z + Math.cos(a) * r, 0.6); py = Math.max(py * 0.7, M.y + 10);
    }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.2); const s = this.shake * 0.6; px += (Math.random() - 0.5) * s; py += (Math.random() - 0.5) * s; pz += (Math.random() - 0.5) * s; }
    this.camera.position.set(px, py, pz); this.camera.lookAt(LOOKAT);
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- drawing your ship and the overlay
  drawOwnShips() {
    const M = this.me;
    let fl = 1 + this.hurtFlash * 1.2;
    if (this.inv > 0.5 && Math.floor(this.time * 12) % 2 === 0) fl = 1.7;
    if (this.powers.iron > 0) fl = 1.25;
    this.fleet.drawShip(this.kind, M.x, M.y, M.z, M.yaw, M.pitch + M.rock * 0.1, M.roll + M.heel + M.rock * 0.5, this.cHull, this.cTrim, this.cSail, this.cSail2, this.cCrew, this.guns, this.recL, this.recR, this.opts.hull === "phantom" ? 0.35 : 0, fl, M.alive ? 1 : 0);
    this.boss.drawAsShip();
  }
  private bar(x: number, y: number, z: number, f: number, color: string, wpx: number) {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = W / Math.max(1, this.w);
    tV.set(x, y, z).project(this.camera); if (tV.z > 1 || tV.z < -1) return;
    const sx = (tV.x * 0.5 + 0.5) * W, sy = (-tV.y * 0.5 + 0.5) * H, bw = wpx * s, bh = 5 * s;
    c.fillStyle = "rgba(6,14,24,.72)"; c.fillRect(sx - bw / 2 - s, sy - s, bw + 2 * s, bh + 2 * s);
    c.fillStyle = color; c.fillRect(sx - bw / 2, sy, bw * clamp(f, 0, 1), bh);
  }
  private edgeArrow(x: number, y: number, z: number, color: string) {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = W / Math.max(1, this.w);
    tV.set(x, y, z).project(this.camera);
    const on = tV.z < 1 && Math.abs(tV.x) < 0.9 && Math.abs(tV.y) < 0.9;
    if (on) return;
    let ax = tV.x, ay = tV.y; if (tV.z > 1) { ax = -ax; ay = -ay; }
    const a = Math.atan2(-ay, ax), r = Math.min(W, H) * 0.42, sx = W / 2 + Math.cos(a) * r, sy = H / 2 + Math.sin(a) * r;
    c.save(); c.translate(sx, sy); c.rotate(a); c.fillStyle = color; c.strokeStyle = "rgba(6,14,24,.8)"; c.lineWidth = 3 * s;
    c.beginPath(); c.moveTo(16 * s, 0); c.lineTo(-9 * s, -11 * s); c.lineTo(-4 * s, 0); c.lineTo(-9 * s, 11 * s); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
  private drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, s = W / Math.max(1, this.w);
    c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    const cam = this.camera;
    let n = 0;
    for (const sh of this.fleet.ships) {
      if (!sh.on || sh.sink > 0 || n > 14) continue;
      const special = sh.role !== "raider";
      if (!special && sh.hp >= sh.max) continue;
      if (!special && sh.max < 260 && !sh.elite) continue;
      n++; this.bar(sh.x, sh.y + 9 + sh.len * 0.2, sh.z, sh.hp / sh.max, sh.role === "merchant" ? "#7cff8a" : sh.role === "treasure" ? "#ffd23a" : sh.elite ? "#ffb84a" : "#ff5a6a", sh.role === "raider" ? 40 : 66);
    }
    for (const t of this.items.towers) if (t.on && !t.dead) this.bar(t.x, t.y + 12, t.z, t.hp / t.max, "#ff8a3a", 54);
    c.textAlign = "center"; c.textBaseline = "middle";
    for (const p of this.pops) {
      if (!p.on) continue;
      tV.set(p.x, p.y, p.z).project(cam); if (tV.z > 1) continue;
      const sx = (tV.x * 0.5 + 0.5) * W, sy = (-tV.y * 0.5 + 0.5) * H, a = clamp(1.4 - p.t * 1.3, 0, 1), sc = (p.big ? 1.3 : 1) * (1 + Math.max(0, 0.2 - p.t) * 2);
      c.globalAlpha = a; c.font = `900 ${Math.round(18 * sc * s)}px system-ui, sans-serif`;
      c.lineWidth = 4 * s; c.strokeStyle = "rgba(6,14,24,.9)"; c.strokeText(p.text, sx, sy); c.fillStyle = p.color; c.fillText(p.text, sx, sy);
    }
    c.globalAlpha = 1;
    if (this.cine) return;
    if (this.phase === "sail" && this.zone) this.edgeArrow(this.zone.x, 2, this.zone.z, "#ffd23a");
    else if (this.phase === "battle") {
      const L = this.leg.kind, M = this.me;
      if (L === "treasure") { const m = this.items.nearestMark(M.x, M.z); if (m) this.edgeArrow(m.x, 2, m.z, "#ffd23a"); }
      else if (L === "convoy" && this.merchant && this.merchant.on) this.edgeArrow(this.merchant.x, 4, this.merchant.z, "#7cff8a");
      else if (L === "chase" && this.prize && this.prize.on) this.edgeArrow(this.prize.x, 4, this.prize.z, "#ffd23a");
      else if (L === "fort" && this.fortIsle) this.edgeArrow(this.fortIsle.x, 6, this.fortIsle.z, "#ff8a3a");
      else if (this.boss.alive) this.edgeArrow(this.boss.x, this.boss.y + 4, this.boss.z, "#ff5a6a");
      else { const f = this.fleet.nearest(FOE_SIDE, M.x, M.z, 400); if (f >= 0) { const sh = this.fleet.ships[f]; this.edgeArrow(sh.x, 3, sh.z, "#ff5a6a"); } }
    }
  }

  // ---------------------------------------------------------------- the HUD
  private makeHud(): Hud {
    const L = this.leg, Z = this.zone;
    let got = 0, need = 0;
    switch (L.kind) {
      case "raid": got = this.legKills; need = Math.max(this.legTotal, this.legKills); break;
      case "fort": got = this.towersDown; need = L.need; break;
      case "treasure": got = this.hauled; need = L.need; break;
      case "storm": got = Math.floor(this.held); need = L.holdT; break;
      case "convoy": { const C = this.merchant; need = 340; got = C ? clamp(Math.round(340 - (this.goalZ - C.z)), 0, 340) : 0; break; }
      case "chase": got = this.prize ? Math.round(this.prize.max - this.prize.hp) : 0; need = this.prize ? Math.round(this.prize.max) : 1; break;
      case "boss": got = this.boss.on ? Math.round(this.boss.max - this.boss.hp) : 0; need = this.boss.on ? Math.round(this.boss.max) : 1; break;
    }
    const pw: { id: PowerId; left: number; secs: number }[] = [];
    for (const p of POWERS) if (this.powers[p.id] > 0) pw.push({ id: p.id, left: this.powers[p.id], secs: p.secs });
    const rt = this.reloadTime;
    return {
      stage: this.stage, stageName: this.plan.name, sea: this.plan.sea.name, remix: this.plan.remix, leg: this.legI + 1, legs: this.plan.legs.length, kind: L.kind, legName: L.name, goal: KIND_GOAL[L.kind], phase: this.phase,
      got, need, dist: Z ? Math.max(0, Math.round(Math.hypot(Z.x - this.me.x, Z.z - this.me.z) - Z.r + 8)) : 0, timer: Math.ceil(this.timer),
      hp: this.hp / this.maxHp, lives: this.lives, maxLives: MAX_LIVES, coins: this.coins,
      crew: this.crewLv, crewP: this.crewLv >= CREW_MAX ? 1 : this.crewXp / crewNeed(this.crewLv), guns: this.guns,
      reloadL: clamp(1 - this.reloadL / rt, 0, 1), reloadR: clamp(1 - this.reloadR / rt, 0, 1), special: this.opts.special, specialCharge: this.specialCharge, boost: this.boostT > 0 ? -1 : this.boost,
      powers: pw, boss: this.boss.alive ? { name: this.boss.name, hp: this.boss.hp / this.boss.max } : null, mode: this.mode, cine: !!this.cine, foes: this.fleet.foes + this.queue.length,
      ally: this.merchant && this.merchant.on ? this.merchant.hp / this.merchant.max : -1, prize: this.prize && this.prize.on && this.prize.sink <= 0 ? this.prize.hp / this.prize.max : -1,
    };
  }

  // ---------------------------------------------------------------- input and size
  stick(x: number, y: number) { this.moveX = x; this.moveY = y; }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.type === "keydown") {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      this.keys.add(k); if (k === " " || k.startsWith("arrow")) e.preventDefault();
      if (k === "e" || k === "q") this.specialNow();
      if (k === "shift") this.boostNow();
    } else this.keys.delete(k);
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
    this.fleet.dispose(); this.shots.dispose(); this.boss.dispose(); this.items.dispose();
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.foam]) s.dispose();
    this.world.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}
/** 0 while the shot holds, rising to 1 over its last part (k = where the blend back starts) */
function smoothOut(u: number, k: number) { if (u <= k) return 0; const t = (u - k) / (1 - k); return t * t * (3 - 2 * t); }
