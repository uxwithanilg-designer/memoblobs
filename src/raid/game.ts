// Blockfire Raiders: the game itself. A third-person pixel shooter: you lead a raid through a walled compound overrun
// by monsters, zone by zone, from the camp to the rift they pour out of. Every zone is an arena sealed by an energy gate
// with a target of its own — purge the waves, destroy the nests, defend the beacon while it charges, break the
// captives out of their cages, find the power cells, take down a champion, hold the capture ring — and the gate to the
// next zone opens only when it's done. Between zones you pick one of three perk cards. The last zone is the rift: break
// its anchors while it spills monsters (or, on boss raids, beat the world's boss), and it seals.
//
// Your raider has a signature gun (endless ammo, a magazine to reload), a slot for a power weapon from the weapon
// crates (scattergun, boomtube, arc gun, railgun; limited ammo), grenades, and an ability on a cooldown (frag volley,
// blink dash, a shield dome, a sentry turret, exploding shots, a fire nova). Every block can be shot apart; blasts
// wreck walls and topple what they held up. Monsters: ghouls, bonebow archers, slimes that split, leaping spiders,
// boomcaps that run at you and explode, hexers that hurl orbs and blink away, brutes that charge, bats, wisps, golems
// that throw boulders, armoured crabs; champions are giant versions that call escorts; bosses have attacks of their own.
//
// Flow, with no menus between stages: a cinematic fly-over of the map → play → zone after zone → the rift seals → the
// camera rises into the sky → the next raid → "Stage N started!" → play, forever. Leave in the middle and you come
// back at the gate of the zone you were in, with the zones before it cleared and your perks, power weapon and grenades.
import * as THREE from "three";
import type { Quality } from "@/lib/perf";
import { autoQuality, isPhone } from "@/lib/perf";
import { B, BLOCKS, BLOCK_DMG, solidForever, type DmgClass } from "./blocks";
import { buildRaid, type Nest, type PickupKind, type RaidMap } from "./gen";
import { ABILITIES, GUNS, heroOf, PERKS, POWER_GUNS, statsFor, type GunId, type HeroId, type Levels, type PerkId, type PowerGun, type SigGun, type Stats } from "./gear";
import { BOSS_RIG, newPose, poseBat, poseBoomcap, poseCrab, poseHuman, poseSlime, poseSpider, poseTurret, poseWisp, RigBatch, RIGS, showGun, type GunPart, type Pose, type RigKind } from "./rigs";
import { Ambience, ear, sfx, sfxAt, type RaidSfx } from "./sound";
import { MOD_LABEL, OBJ_LABEL, stagePlan, type Objective, type StagePlan } from "./stages";
import { View } from "./render";
import { STAGES_PER_WORLD, WORLDS, type BossBase, type FoeKind, type World } from "./worlds";
import { angleTo, clamp, damp, lerp, makeRng, mix, rgb, smooth, type Rng } from "./util";
import type { RayHit } from "./voxels";
import type { RaidProgress } from "./save";

export type Mode = "attract" | "intro" | "play" | "cine" | "down" | "clear" | "travel";
export interface Hud {
  stage: number; title: string; target: string; world: string; accent: string; remix: boolean; mods: string[];
  zone: number; zones: number; zoneName: string; obj: Objective; objText: string; objCount: string; objProgress: number; zoneDone: boolean;
  hp: number; maxHp: number; coins: number; hero: HeroId;
  gun: GunId; gunName: string; mag: number; magMax: number; reload: number; slot: 0 | 1; sig: SigGun; power: { gun: PowerGun; ammo: number } | null;
  grenades: number; grenadesMax: number; ability: { name: string; ready: number }; boost: { kind: Boost; left: number } | null;
  perks: { id: PerkId; n: number }[];
  boss: { name: string; hp: number; elite: boolean } | null; core: number | null;
  cards: PerkId[] | null; mode: Mode; finale: boolean; kills: number;
}
export type Boost = "rage" | "haste" | "aegis";
export interface StageStats { stage: number; kills: number; rescued: number; coins: number; time: number; zones: number; bonus: number; worldDone: boolean; boss: string | null }
export type GameEvent =
  | { k: "intro"; plan: StagePlan; next: boolean; resume: boolean }
  | { k: "go" }
  | { k: "zone"; i: number; name: string; obj: Objective; text: string }
  | { k: "zoneDone"; i: number; name: string; last: boolean }
  | { k: "wave"; n: number; of: number }
  | { k: "cards"; ids: PerkId[] }
  | { k: "perk"; id: PerkId }
  | { k: "champion"; name: string }
  | { k: "boss"; name: string }
  | { k: "bossDown"; name: string }
  | { k: "rescued"; n: number; of: number }
  | { k: "cell"; n: number; of: number }
  | { k: "nest"; left: number }
  | { k: "coreLow" } | { k: "coreLost" }
  | { k: "riftSeal" }
  | { k: "clear"; stats: StageStats }
  | { k: "down"; second: boolean }
  | { k: "pickup"; what: PickupKind; name?: string }
  | { k: "hint"; text: string }
  | { k: "streak"; n: number }
  | { k: "collapse"; n: number };

interface Opts {
  levels: Levels; hero: HeroId; coins: number; autoFire: boolean; sens: number;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onProgress: (p: RaidProgress) => void;
}

interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; h: number; onGround: boolean; yaw: number; bx: boolean; bz: boolean }
interface Foe extends Body {
  kind: FoeKind; boss: BossBase | null; rig: RigKind; hp: number; maxHp: number; speed: number; dmg: number; reach: number; coins: number; scale: number;
  alive: boolean; pose: Pose; walk: number; walkAmt: number; atk: number; atkCd: number; shotCd: number; flash: number; t: number; rise: number;
  zone: number; elite: boolean; mini: boolean; burn: number; freeze: number; fuse: number; hop: number; dive: number; charge: number;
  toCore: boolean; summoned: number; color: [number, number, number]; name: string;
}
interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; kind: "rocket" | "plasma" | "arrow" | "orb" | "boulder" | "bolt" | "web"; friendly: boolean; dmg: number; life: number; grav: number; splash: number; home: number }
interface Grenade { x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; rest: boolean; spin: number; dmg: number }
interface Drop { kind: PickupKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; alive: boolean; settled: boolean; life: number; gun: PowerGun | null; cell: number }
interface Turret { x: number; y: number; z: number; life: number; cd: number; yaw: number; pitch: number; kick: number; pose: Pose }
interface Captive { x: number; y: number; z: number; zone: number; cage: number; freed: boolean; t: number; pose: Pose; walk: number; gone: boolean; held: number }
interface Num { x: number; y: number; z: number; v: number; t: number; crit: boolean; col: string }

interface FoeDef { rig: RigKind; hp: number; speed: number; dmg: number; reach: number; coins: number; range: number; name: string }
const FOE: Record<FoeKind, FoeDef> = {
  ghoul: { rig: "ghoul", hp: 95, speed: 2.3, dmg: 9, reach: 1.0, coins: 1, range: 0, name: "Ghoul" },
  bonebow: { rig: "bonebow", hp: 70, speed: 2.5, dmg: 8, reach: 1.0, coins: 2, range: 18, name: "Bonebow" },
  slime: { rig: "slime", hp: 120, speed: 3.2, dmg: 8, reach: 0.9, coins: 1, range: 0, name: "Slime" },
  spider: { rig: "spider", hp: 65, speed: 4.6, dmg: 7, reach: 1.0, coins: 1, range: 0, name: "Spider" },
  boomcap: { rig: "boomcap", hp: 55, speed: 3.6, dmg: 30, reach: 1.7, coins: 2, range: 0, name: "Boomcap" },
  hexer: { rig: "hexer", hp: 110, speed: 2.1, dmg: 12, reach: 1.0, coins: 3, range: 20, name: "Hexer" },
  brute: { rig: "brute", hp: 420, speed: 2.0, dmg: 22, reach: 2.1, coins: 6, range: 14, name: "Brute" },
  bat: { rig: "bat", hp: 40, speed: 5.2, dmg: 6, reach: 0.9, coins: 1, range: 0, name: "Bat" },
  wisp: { rig: "wisp", hp: 80, speed: 2.6, dmg: 10, reach: 1.0, coins: 2, range: 16, name: "Wisp" },
  golem: { rig: "golem", hp: 360, speed: 1.6, dmg: 20, reach: 1.9, coins: 6, range: 26, name: "Golem" },
  crab: { rig: "crab", hp: 200, speed: 2.6, dmg: 14, reach: 1.3, coins: 4, range: 0, name: "Crab" },
};
/** a boss is the world's boss body: these are its base kind (how it moves) and how heavy it is */
const BOSS_KIND: Record<BossBase, FoeKind> = { slime: "slime", brute: "brute", hexer: "hexer", spider: "spider", golem: "golem", bat: "bat" };
const FOE_COL: Record<FoeKind, string> = { ghoul: "#7EA05A", bonebow: "#E8E2CC", slime: "#5FD84A", spider: "#3A2E3A", boomcap: "#E8402E", hexer: "#6A4A9A", brute: "#8A6A9A", bat: "#4A3A5A", wisp: "#C8E8FF", golem: "#8A8078", crab: "#7D7A80" };
const CRATE_LOOT: [PickupKind, number][] = [["coin", 0.55], ["grenade", 0.06], ["health", 0.07], ["ammo", 0.06], ["power", 0.025]];

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();
const HIT: RayHit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, t: 0, id: 0 };

export class Game {
  readonly view: View;
  private host: HTMLElement;
  private o: Opts;
  private raf = 0; private last = 0; private running = false;
  // stage
  stage = 1; plan!: StagePlan; world!: World; map!: RaidMap;
  mode: Mode = "attract";
  private modeT = 0;
  private grav = 26;
  private batches = new Map<RigKind, RigBatch>();
  private heroRig: RigBatch | null = null; private heroId: HeroId = "rook";
  private turretRig: RigBatch | null = null; private captiveRig: RigBatch | null = null;
  // the player
  readonly p: Body & { hp: number; maxHp: number; inv: number; walk: number; walkAmt: number; hurt: number; dead: boolean; stepY: number; throwT: number; recoil: number; shield: number; dash: number } = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.32, h: 1.7, onGround: false, yaw: 0, bx: false, bz: false,
    hp: 120, maxHp: 120, inv: 0, walk: 0, walkAmt: 0, hurt: 0, dead: false, stepY: 0, throwT: 0, recoil: 0, shield: 0, dash: 0,
  };
  private heroPose: Pose;
  stats!: Stats;
  private levels: Levels;
  coins: number;
  perks: Partial<Record<PerkId, number>> = {};
  // weapons
  slot: 0 | 1 = 0;
  mag = 0; private reloadT = 0; private spin = 0;
  power: { gun: PowerGun; ammo: number } | null = null;
  grenades = 3;
  abilityCd = 0; private markShots = 0; private secondUsed = false;
  boost: { kind: Boost; left: number } | null = null;
  private autoFire: boolean; private sens: number;
  private touch = isPhone();
  // input
  private mv = { x: 0, y: 0 }; private keys = new Set<string>();
  private firing = false; private sprint = false; private wantJump = false;
  private fireCd = 0; private heroHidden = false;
  camYaw = 0; camPitch = -0.12;
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private camDist = 4;
  private shake = 0; private timeScale = 1; private slowTarget = 1; private slowT = 0;
  // actors
  foes: Foe[] = [];
  private shots: Shot[] = [];
  private grenadesLive: Grenade[] = [];
  drops: Drop[] = [];
  private turrets: Turret[] = [];
  private captives: Captive[] = [];
  private booms: { x: number; y: number; z: number; t: number; r: number; dmg: number; friendly: boolean; blast: boolean }[] = [];
  private nums: Num[] = [];
  // the raid
  zone = 0; private zoneStarted = false; zoneDone = false;
  private wave = 0; private waveLeft = 0; private queue: FoeKind[] = []; private spawnT = 0; private waveGap = 0;
  private timer = 0; private coreHp = 0; private coreMax = 1; private ringP = 0; private cellsGot = 0; private rescued = 0;
  private champions: Foe[] = []; private bossFoe: Foe | null = null; private riftOpen = true;
  private cards: PerkId[] | null = null; private cardT = 0;
  private cine: { kind: "champion" | "boss" | "zone" | "rift"; focus: THREE.Vector3; t: number; dur: number; then: () => void } | null = null;
  private stageTime = 0; private kills = 0; private coinsAtStart = 0; private streak = 0; private streakT = 0;
  private hudT = 0; private saveT = 0; private saveDirty = false;
  private ambience = new Ambience();
  private rng: Rng = makeRng(1);
  private focus = new THREE.Vector3();
  private dome: THREE.Mesh; private domeMat: THREE.MeshBasicMaterial;
  // overlay (crosshair, markers, radar)
  private ov: HTMLCanvasElement; private ovx: CanvasRenderingContext2D; private vignette: HTMLCanvasElement | null = null;
  private hitMark = 0; private dmgDir = 0; private dmgT = 0; private aimOn = false;
  private ro: ResizeObserver;

  constructor(host: HTMLElement, o: Opts, quality: Quality = autoQuality()) {
    this.host = host; this.o = o;
    this.levels = o.levels;
    this.coins = o.coins;
    this.autoFire = o.autoFire; this.sens = o.sens;
    this.heroId = o.hero;
    this.heroPose = newPose(o.hero);
    this.view = new View(host, quality);
    this.ov = document.createElement("canvas");
    Object.assign(this.ov.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    host.appendChild(this.ov);
    this.ovx = this.ov.getContext("2d")!;
    // Brick's shield dome
    this.domeMat = new THREE.MeshBasicMaterial({ color: "#7CF5FF", transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), this.domeMat); this.dome.visible = false;
    this.view.scene.add(this.dome);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.restat();
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    window.addEventListener("blur", this.onBlur);
    this.view.renderer.domElement.addEventListener("mousedown", this.onMouseDown);
    this.view.renderer.domElement.addEventListener("contextmenu", this.onContext);
    window.addEventListener("mouseup", this.onMouseUp);
    document.addEventListener("mousemove", this.onMouseMove);
    (window as unknown as { __raid?: Game }).__raid = this;
  }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.view.resize(w, h);
    this.ov.width = w; this.ov.height = h;
    this.view.camera.fov = h > w ? 76 : 62;
    this.view.camera.updateProjectionMatrix();
    const v = document.createElement("canvas"); v.width = w; v.height = h;
    const c = v.getContext("2d")!;
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(255,40,60,0)"); g.addColorStop(1, "rgba(255,40,60,0.75)");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    this.vignette = v;
  }

  // ------------------------------------------------------------------ settings and controls from the UI
  private restat() {
    const k = this.p.hp / Math.max(1, this.p.maxHp);
    this.stats = statsFor(this.heroId, this.levels, this.perks);
    this.p.maxHp = this.stats.hp; this.p.hp = clamp(k * this.stats.hp, 1, this.stats.hp);
  }
  setLevels(l: Levels) { this.levels = l; this.restat(); }
  /** pick the raider (from the home screen) */
  setHero(id: HeroId) {
    if (id === this.heroId && this.heroRig) return;
    this.heroId = id; this.heroRig?.dispose();
    this.heroRig = new RigBatch(id, heroOf(id).look, "#000000", 1, 3); this.heroRig.addTo(this.view.scene);
    this.heroPose = newPose(id);
    this.turretRig?.dispose(); this.turretRig = null;
    this.restat(); this.p.hp = this.p.maxHp; this.mag = this.magMax(); this.abilityCd = 0;
    this.emitHud();
  }
  setCoins(n: number) { this.coins = n; this.emitHud(); }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setSens(v: number) { this.sens = v; }
  setMove(x: number, y: number) { this.mv.x = clamp(x, -1, 1); this.mv.y = clamp(y, -1, 1); }
  look(dx: number, dy: number, mouse = false) {
    if (this.mode !== "play" && this.mode !== "attract") return;
    const k = (mouse ? 0.0024 : 0.0058) * this.sens;
    this.camYaw -= dx * k;
    this.camPitch = clamp(this.camPitch - dy * k, -1.2, 0.8);
  }
  setFire(on: boolean) { this.firing = on; }
  setSprint(on: boolean) { this.sprint = on; }
  jump() { this.wantJump = true; }
  skipIntro() { if (this.mode === "intro" && this.modeT > 0.4) this.modeT = 99; else if (this.mode === "cine" && this.cine && this.cine.t > 0.6) this.cine.t = this.cine.dur; }
  get sigGun(): SigGun { return heroOf(this.heroId).gun; }
  get gunNow(): GunId { return this.slot === 1 && this.power ? this.power.gun : this.sigGun; }
  private magMax() { return Math.round(GUNS[this.sigGun].mag * this.stats.mag); }
  swap() {
    if (this.mode !== "play") return;
    if (!this.power) { this.hint("Find a weapon crate for a power weapon"); return; }
    this.slot = this.slot ? 0 : 1; this.fireCd = 0.2; this.reloadT = 0; sfx("swap"); this.emitHud();
  }
  reload() {
    if (this.mode !== "play" || this.slot !== 0 || this.reloadT > 0 || this.mag >= this.magMax()) return;
    this.reloadT = GUNS[this.sigGun].reload * this.stats.reload; sfx("reload");
  }
  /** throw a grenade where you're looking */
  throwGrenade(free = false, spread = 0) {
    if (this.mode !== "play" || this.p.dead) return;
    if (!free) { if (this.grenades <= 0) { sfx("dry"); this.hint("No grenades — find some, or refill at camp"); return; } this.grenades--; this.saveDirty = true; }
    const cam = this.view.camera; cam.getWorldDirection(_dir);
    const p = this.p, sp = 12;
    const a = Math.atan2(_dir.x, _dir.z) + spread, c = Math.hypot(_dir.x, _dir.z);
    const dx = Math.sin(a) * c, dz = Math.cos(a) * c;
    this.grenadesLive.push({ x: p.x + dx * 0.6, y: p.y + 1.5, z: p.z + dz * 0.6, vx: dx * sp + p.vx * 0.5, vy: _dir.y * sp + 4.8, vz: dz * sp + p.vz * 0.5, fuse: 1.4 + Math.random() * 0.2, rest: false, spin: 0, dmg: 130 * this.stats.dmg });
    this.p.throwT = 0.01;
    sfx("throw"); sfxAt("fuse", p.x, p.y + 1, p.z, { gain: 0.6 });
  }
  /** the raider's ability */
  ability() {
    if (this.mode !== "play" || this.p.dead || this.abilityCd > 0) return;
    const h = heroOf(this.heroId), A = ABILITIES[h.ability], p = this.p;
    this.abilityCd = A.cd * this.stats.cd;
    switch (h.ability) {
      case "frag": for (const s of [-0.28, 0, 0.28]) this.throwGrenade(true, s); break;
      case "dash": {
        let mx = this.mv.x, my = this.mv.y;
        if (this.keys.has("a")) mx -= 1; if (this.keys.has("d")) mx += 1; if (this.keys.has("w")) my += 1; if (this.keys.has("s")) my -= 1;
        if (Math.hypot(mx, my) < 0.2) my = 1;
        const l = Math.hypot(mx, my), yaw = this.camYaw;
        const wx = (Math.sin(yaw) * my - Math.cos(yaw) * mx) / l, wz = (Math.cos(yaw) * my + Math.sin(yaw) * mx) / l;
        p.vx = wx * 19; p.vz = wz * 19; p.dash = 0.28; p.inv = Math.max(p.inv, 0.7);
        sfx("dash"); this.view.sparks.burst(p.x, p.y + 1, p.z, 14, 0.6, 0.9, 1, 4, 0.12, 0.4, 0);
        break;
      }
      case "shield": p.shield = 6; sfx("shieldUp"); break;
      case "turret": {
        const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
        const tx = p.x + fx * 1.6, tz = p.z + fz * 1.6, ty = this.map.vox.floorBelow(tx, p.y + 1, tz);
        if (!this.turretRig) { this.turretRig = new RigBatch("turret", h.look, "#000000", 3, 5); this.turretRig.addTo(this.view.scene); }
        this.turrets.push({ x: tx, y: ty, z: tz, life: 14, cd: 0.5, yaw: this.camYaw, pitch: 0, kick: 0, pose: newPose("turret") });
        if (this.turrets.length > 2) this.turrets.shift();
        sfx("turret"); this.view.sparks.burst(tx, ty + 0.5, tz, 16, 0.5, 0.9, 1, 4, 0.1, 0.4, 3);
        break;
      }
      case "mark": this.markShots = 6; sfx("mark"); break;
      case "nova": {
        sfx("nova"); this.shake = Math.max(this.shake, 0.4);
        for (let k = 0; k < (this.view.phone ? 36 : 64); k++) { const a = (k / 64) * Math.PI * 2; this.view.sparks.spawn(p.x + Math.cos(a) * 0.8, p.y + 0.6, p.z + Math.sin(a) * 0.8, Math.cos(a) * 9, 0.6, Math.sin(a) * 9, 0.34, 1, 0.45 + Math.random() * 0.3, 0.1, 0.6, 1, 0); }
        for (const e of this.foes) { if (!e.alive) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < 5.5 && Math.abs(e.y - p.y) < 3) { this.damageFoe(e, 140 * this.stats.dmg, (e.x - p.x) / (d || 1), (e.z - p.z) / (d || 1), "flame", true); e.burn = 3; } }
        break;
      }
    }
    this.emitHud();
  }
  /** a perk card is picked (from the UI) */
  pickCard(i: number) {
    if (!this.cards) return;
    const id = this.cards[Math.max(0, Math.min(this.cards.length - 1, i))];
    this.cards = null;
    this.perks[id] = (this.perks[id] ?? 0) + 1;
    const hpBefore = this.p.hp;
    this.restat();
    if (id === "iron") this.p.hp = Math.min(this.p.maxHp, hpBefore + 25);
    if (id === "grenadier") this.grenades = this.stats.grenades;
    if (id === "mags" && this.slot === 0) this.mag = this.magMax();
    this.slow(1, 0.01);
    sfx("card");
    this.o.onEvent({ k: "perk", id });
    this.saveDirty = true; this.saveT = 0;
    this.emitHud();
  }

  /** a stage is on screen and running: Space is "jump" (Esc pauses) */
  private get ownsKeys() { return this.running && this.mode !== "attract"; }
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
    const k = e.key.toLowerCase();
    if (this.ownsKeys && ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "shift", "q", "e", "g", "r", "1", "2", "3"].includes(k)) { e.preventDefault(); if (k === " ") e.stopPropagation(); }
    if (e.repeat) { this.keys.add(k); return; }
    this.keys.add(k);
    if (this.cards && (k === "1" || k === "2" || k === "3")) { this.pickCard(+k - 1); return; }
    if (this.mode !== "play") return;
    if (k === " ") this.wantJump = true;
    else if (k === "shift") this.sprint = true;
    else if (k === "q") this.swap();
    else if (k === "e") this.ability();
    else if (k === "g") this.throwGrenade();
    else if (k === "r") this.reload();
    else if (k === "1" && this.slot !== 0) this.swap();
    else if (k === "2" && this.slot !== 1) this.swap();
  };
  private onKeyUp = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === " " && this.ownsKeys) { e.preventDefault(); e.stopPropagation(); } this.keys.delete(k); if (k === "shift") this.sprint = false; };
  private onBlur = () => { this.keys.clear(); this.firing = false; this.sprint = false; };
  private mouseHeld = false;
  private onContext = (e: Event) => { if (this.mode === "play") e.preventDefault(); };
  private onMouseDown = (e: MouseEvent) => {
    if (this.touch || this.mode !== "play") return;
    this.mouseHeld = true;
    if (document.pointerLockElement !== this.view.renderer.domElement) { (this.view.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); }
    if (e.button === 0) this.firing = true;
    if (e.button === 2) this.throwGrenade();
  };
  private onMouseUp = (e: MouseEvent) => { this.mouseHeld = false; if (!this.touch && e.button === 0) this.firing = false; };
  private onMouseMove = (e: MouseEvent) => {
    if (this.touch) return;
    if (document.pointerLockElement === this.view.renderer.domElement) this.look(e.movementX, e.movementY, true);
    else if (this.mouseHeld) this.look(e.movementX * 1.6, e.movementY * 1.6, true);
  };
  get pointerLocked() { return typeof document !== "undefined" && document.pointerLockElement === this.view.renderer.domElement; }

  // ------------------------------------------------------------------ loop
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.firing = false; if (this.pointerLocked) document.exitPointerLock?.(); }

  // ------------------------------------------------------------------ stages
  /** set up stage n; `prog` resumes a raid left in the middle (that zone's gate, earlier zones cleared) */
  load(n: number, mode: "attract" | "intro", prog: RaidProgress | null = null, next = false) {
    this.stage = n;
    this.plan = stagePlan(n);
    this.world = WORLDS.find((w) => w.id === this.plan.world)!;
    this.map = buildRaid(this.plan);
    this.view.setStage(this.plan, this.map);
    if (this.view.fallers) this.view.fallers.onImpact = this.onImpact;
    this.grav = this.world.gravity * (this.plan.mods.includes("lowgrav") && this.world.id !== "lunar" ? 0.6 : 1);
    this.rng = makeRng(this.plan.seed + 3);
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    if (!this.heroRig) this.setHero(this.heroId);
    if (!this.captiveRig) { this.captiveRig = new RigBatch("captive", null, "#000000", 8, 11); this.captiveRig.addTo(this.view.scene); }
    // reset the raid
    this.foes = []; this.shots = []; this.grenadesLive = []; this.booms = []; this.turrets = []; this.nums = [];
    this.drops = this.map.pickups.map((q) => ({ ...q, vx: 0, vy: 0, vz: 0, t: Math.random() * 6, alive: true, settled: true, life: Infinity, gun: null, cell: -1 }));
    this.map.crates.forEach((c) => this.drops.push({ kind: "crate", x: c.x, y: c.y, z: c.z, vx: 0, vy: 0, vz: 0, t: Math.random() * 6, alive: true, settled: true, life: Infinity, gun: c.gun, cell: -1 }));
    this.map.cells.forEach((c, i) => this.drops.push({ kind: "cell", x: c.x, y: c.y, z: c.z, vx: 0, vy: 0, vz: 0, t: Math.random() * 6, alive: true, settled: true, life: Infinity, gun: null, cell: i }));
    this.captives = this.map.cages.map((c, i) => ({ x: c.x, y: c.y, z: c.z, zone: c.zone, cage: i, freed: false, t: Math.random() * 5, pose: newPose("captive"), walk: 0, gone: false, held: 0 }));
    this.stageTime = 0; this.kills = 0; this.coinsAtStart = this.coins; this.rescued = 0; this.streak = 0;
    this.champions = []; this.bossFoe = null; this.riftOpen = true; this.cards = null; this.cine = null;
    this.perks = prog ? { ...prog.perks } : {};
    this.secondUsed = prog ? prog.second : false;
    this.power = prog?.power ? { ...prog.power } : null; this.slot = 0;
    this.restat();
    this.grenades = prog ? Math.min(prog.grenades, this.stats.grenades) : this.stats.grenades;
    this.mag = this.magMax(); this.reloadT = 0; this.abilityCd = 0; this.markShots = 0; this.boost = null;
    // zones already won on this raid
    this.zone = clamp(prog?.zone ?? 0, 0, this.map.zones.length - 1);
    for (let i = 0; i < this.zone; i++) this.settleZone(i);
    this.zoneStarted = false; this.zoneDone = false;
    // where you start: camp, or the gate of the zone you were in
    const p = this.p;
    if (this.zone === 0) { const sp = this.map.spawn, E0 = this.map.zones[0].entry; Object.assign(p, { x: sp.x, y: sp.y + 0.01, z: sp.z }); this.camYaw = Math.atan2(E0.x - sp.x, E0.z - sp.z); }
    else { const E = this.map.zones[this.zone].entry; Object.assign(p, { x: E.x, y: this.map.vox.top(Math.floor(E.x), Math.floor(E.z)) + 0.01, z: E.z }); this.camYaw = Math.atan2(this.map.zones[this.zone].cx - E.x, this.map.zones[this.zone].cz - E.z); }
    Object.assign(p, { vx: 0, vy: 0, vz: 0, hp: this.stats.hp, maxHp: this.stats.hp, inv: 0, dead: false, yaw: 0, stepY: 0, throwT: 0, shield: 0, dash: 0 });
    this.camPitch = -0.12;
    this.ambience.set(this.world.ambient);
    this.mode = mode; this.modeT = 0; this.timeScale = 1; this.slowTarget = 1;
    this.aimBeam();
    if (mode === "attract") {
      // a few monsters wander the first zones for the home screen
      for (let i = 0; i < 7; i++) { const Z = this.map.zones[i % 3]; const s = Z.spawns[i % Z.spawns.length]; const f = this.spawnFoe(this.pickKind(), s.x, s.z, i % 3); if (f) f.rise = 1; }
    }
    if (mode === "intro") this.startIntro(next, (prog?.zone ?? 0) > 0);
    this.placeCameraNow();
    this.emitHud();
  }
  private startIntro(next: boolean, resume: boolean) {
    this.o.onEvent({ k: "intro", plan: this.plan, next, resume });
    sfx("stageStart");
  }
  /** from the home screen: fly over the map, then fight */
  play() {
    if (this.mode === "attract") {
      this.foes = [];
      this.mode = "intro"; this.modeT = 0;
      this.startIntro(false, this.zone > 0);
    }
  }
  restartStage() { this.load(this.stage, "intro", null); }
  /** a zone won earlier on this raid: its gate open, its nests gone, its cages open, its cells taken */
  private settleZone(i: number) {
    const V = this.map.vox;
    for (const g of this.map.gates) if (g.from === i) this.openGate(g, true);
    for (const nst of this.map.nests) if (nst.zone === i && nst.alive) { nst.alive = false; for (let k = 0; k < nst.cells.length; k += 3) V.set(nst.cells[k], nst.cells[k + 1], nst.cells[k + 2], 0); }
    for (const c of this.captives) if (c.zone === i) { c.freed = true; c.gone = true; this.openCage(c, true); }
    for (const d of this.drops) if (d.cell >= 0 && this.map.cells[d.cell].zone === i) { d.alive = false; this.map.cells[d.cell].taken = true; }
  }
  private kitSave() { this.saveDirty = true; }
  private saveProgress() {
    this.saveDirty = false;
    this.o.onProgress({ stage: this.stage, zone: this.zone, perks: { ...this.perks }, power: this.power ? { ...this.power } : null, grenades: this.grenades, second: this.secondUsed });
  }

  // ------------------------------------------------------------------ actors
  private pickKind(): FoeKind {
    const list = this.plan.foes; let s = 0;
    for (const f of list) s += f.w;
    let x = this.rng() * s;
    for (const f of list) { x -= f.w; if (x <= 0) return f.kind; }
    return list[0].kind;
  }
  private foeBatch(rig: RigKind, boss: string) {
    let b = this.batches.get(rig);
    if (!b) {
      const big = rig.startsWith("boss");
      b = new RigBatch(rig, null, this.world.tint, big ? 1 : rig === "brute" || rig === "golem" ? 6 : this.touch ? 12 : 18, this.plan.seed + rig.length, boss);
      b.addTo(this.view.scene); this.batches.set(rig, b);
    }
    return b;
  }
  spawnFoe(kind: FoeKind, x: number, z: number, zone: number, o: { elite?: boolean; boss?: BossBase; mini?: boolean; y?: number } = {}): Foe | null {
    const S = FOE[kind], d = this.plan.difficulty;
    const rig: RigKind = o.boss ? BOSS_RIG[o.boss] : S.rig;
    const def = RIGS[rig];
    const V = this.map.vox;
    const ix = clamp(Math.floor(x), 1, this.map.size - 2), iz = clamp(Math.floor(z), 1, this.map.size - 2);
    let y = o.y ?? V.top(ix, iz);
    if (y >= V.Y - 2) return null;
    if (kind === "bat" || kind === "wisp") y += 2.2;
    const hpMul = (1 + 1.5 * d) * (this.plan.remix ? 1.15 : 1);
    let hp = S.hp * hpMul, dmg = S.dmg * (1 + 0.9 * d), speed = S.speed * (1 + d * 0.22), scale = 1, name = S.name;
    if (o.mini) { hp *= 0.35; scale = 0.55; dmg *= 0.6; speed *= 1.15; }
    if (o.elite) { hp = 95 * 30 * hpMul; dmg *= 1.6; scale = 1.75; speed *= 0.9; name = `Champion ${S.name}`; }
    if (o.boss) { hp = 95 * 60 * (1 + d) * (this.plan.finale ? 1.5 : 1) * (this.plan.remix ? 1.2 : 1); dmg *= 1.8; speed *= 0.85; name = this.plan.boss?.name ?? "Boss"; }
    const base = o.boss ? this.plan.boss?.color ?? "#FFD23F" : mix(FOE_COL[kind], this.world.tint, 0.3);
    const c = rgb(base);
    const f: Foe = {
      x: ix + 0.5, y: y + 0.01, z: iz + 0.5, vx: 0, vy: 0, vz: 0, r: def.radius * scale, h: def.height * scale, onGround: false, yaw: Math.random() * 6, bx: false, bz: false,
      kind, boss: o.boss ?? null, rig, hp, maxHp: hp, speed, dmg, reach: S.reach * scale * (o.boss ? 1 : 1), coins: S.coins * (o.elite ? 8 : o.boss ? 30 : 1), scale,
      alive: true, pose: newPose(rig), walk: Math.random() * 6, walkAmt: 0, atk: 0, atkCd: 1, shotCd: 1.5 + Math.random() * 2, flash: 0, t: Math.random() * 9, rise: 0,
      zone, elite: !!o.elite, mini: !!o.mini, burn: 0, freeze: 0, fuse: 0, hop: Math.random(), dive: 0, charge: 0,
      toCore: false, summoned: 0, color: [c[0] / 255, c[1] / 255, c[2] / 255], name,
    };
    this.foeBatch(rig, base);
    this.foes.push(f);
    return f;
  }
  /** a monster climbs up out of the ground (with a burst of purple) somewhere around the zone, away from you */
  private rise(kind: FoeKind, zone: number, from: { x: number; z: number } | null = null, o: { elite?: boolean } = {}) {
    const Z = this.map.zones[zone], p = this.p;
    let best = Z.spawns[0], bs = -1;
    if (from) best = from;
    else for (let t = 0; t < 6; t++) { const s = Z.spawns[Math.floor(this.rng() * Z.spawns.length)]; const d = Math.hypot(s.x - p.x, s.z - p.z); const sc = d > 9 ? 100 - Math.abs(d - 18) : d; if (sc > bs) { bs = sc; best = s; } }
    const f = this.spawnFoe(kind, best.x + (this.rng() - 0.5) * 2.5, best.z + (this.rng() - 0.5) * 2.5, zone, o);
    if (!f) return null;
    this.view.sparks.burst(f.x, f.y + 0.3, f.z, this.view.phone ? 8 : 14, 0.75, 0.4, 1, 4, 0.12, 0.6, -2);
    sfxAt("spawn", f.x, f.y, f.z, { gain: 0.6 });
    return f;
  }

  /** move a body through the blocks: slides along walls, steps up one-block ledges, lands on tops */
  private moveBody(b: Body, dt: number, step: boolean) {
    const V = this.map.vox;
    b.bx = false; b.bz = false;
    let nx = b.x + b.vx * dt;
    if (V.boxHits(nx - b.r, b.y + 0.02, b.z - b.r, nx + b.r, b.y + b.h, b.z + b.r)) {
      if (step && b.onGround && !V.boxHits(nx - b.r, b.y + 1.02, b.z - b.r, nx + b.r, b.y + 1 + b.h, b.z + b.r) && !V.boxHits(b.x - b.r, b.y + 1.02, b.z - b.r, b.x + b.r, b.y + 1 + b.h, b.z + b.r)) {
        const ny = Math.floor(b.y + 0.02) + 1;
        if (b === (this.p as Body)) this.p.stepY -= ny - b.y;
        b.y = ny;
      } else { nx = b.x; b.vx = 0; b.bx = true; }
    }
    b.x = nx;
    let nz = b.z + b.vz * dt;
    if (V.boxHits(b.x - b.r, b.y + 0.02, nz - b.r, b.x + b.r, b.y + b.h, nz + b.r)) {
      if (step && b.onGround && !V.boxHits(b.x - b.r, b.y + 1.02, nz - b.r, b.x + b.r, b.y + 1 + b.h, nz + b.r) && !V.boxHits(b.x - b.r, b.y + 1.02, b.z - b.r, b.x + b.r, b.y + 1 + b.h, b.z + b.r)) {
        const ny = Math.floor(b.y + 0.02) + 1;
        if (b === (this.p as Body)) this.p.stepY -= ny - b.y;
        b.y = ny;
      } else { nz = b.z; b.vz = 0; b.bz = true; }
    }
    b.z = nz;
    const ny = b.y + b.vy * dt;
    if (V.boxHits(b.x - b.r, ny, b.z - b.r, b.x + b.r, ny + b.h, b.z + b.r)) {
      if (b.vy <= 0) { b.y = Math.floor(ny) + 1; b.onGround = true; }
      else { b.y = Math.floor(ny + b.h) - b.h - 0.001; }
      b.vy = 0;
    } else { b.y = ny; b.onGround = false; }
    if (V.boxHits(b.x - b.r, b.y + 0.05, b.z - b.r, b.x + b.r, b.y + b.h - 0.05, b.z + b.r)) b.y += Math.min(1, dt * 12);
  }

  // ------------------------------------------------------------------ the frame
  frame(rawDt: number) {
    this.slowT -= rawDt;
    if (this.slowT <= 0 && !this.cards) this.slowTarget = 1;
    this.timeScale = damp(this.timeScale, this.slowTarget, this.slowTarget < 1 ? 0.04 : 0.2, rawDt);
    const dt = rawDt * this.timeScale;
    this.modeT += rawDt;
    const V = this.map.vox;
    if (this.mode === "play") this.stageTime += dt;
    this.updatePlayer(dt);
    for (const e of this.foes) if (e.alive) this.updateFoe(e, dt);
    this.separate();
    this.updateTurrets(dt);
    this.updateShots(dt);
    this.updateGrenades(dt);
    this.updateDrops(dt);
    this.updateBooms(dt);
    this.updateCaptives(dt);
    if (this.mode === "play") this.raid(dt);
    this.flow(rawDt);
    if (this.foes.length > 40) this.foes = this.foes.filter((e) => e.alive);
    this.updateCamera(rawDt);
    const cam = this.view.camera;
    ear.x = cam.position.x; ear.y = cam.position.y; ear.z = cam.position.z;
    cam.getWorldDirection(_dir); ear.rx = -_dir.z; ear.rz = _dir.x;
    this.view.setLamp(this.p.x, this.p.y + 1.6, this.p.z, _dir.x, _dir.y, _dir.z);
    this.view.followSun(this.p.x, this.p.y, this.p.z);
    if (this.mode !== "attract") this.ambience.update(rawDt);
    this.view.sync(this.map, 3);
    this.drawActors();
    this.view.drawPickups(this.drops, this.grenadeDraw);
    this.view.render(dt, this.grav, V);
    this.drawOverlay(rawDt);
    this.hudT -= rawDt;
    if (this.hudT <= 0) { this.hudT = 0.12; this.emitHud(); }
    if (this.saveDirty && (this.saveT -= rawDt) <= 0) { this.saveT = 1.5; this.saveProgress(); }
  }

  // ------------------------------------------------------------------ the player
  private updatePlayer(dt: number) {
    const p = this.p;
    p.inv -= dt; p.hurt -= dt; p.recoil = damp(p.recoil, 0, 0.08, dt); p.dash -= dt;
    p.stepY = damp(p.stepY, 0, 0.06, dt);
    if (p.shield > 0) { p.shield -= dt; if (p.shield <= 0) sfx("shieldDown"); }
    if (this.abilityCd > 0) this.abilityCd = Math.max(0, this.abilityCd - dt);
    if (this.boost) { this.boost.left -= dt; if (this.boost.left <= 0) this.boost = null; }
    if (this.streakT > 0) { this.streakT -= dt; if (this.streakT <= 0) this.streak = 0; }
    if (p.throwT > 0) { p.throwT += dt * 3; if (p.throwT >= 1) p.throwT = 0; }
    if (p.dead || (this.mode !== "play" && this.mode !== "intro" && this.mode !== "cine" && this.mode !== "clear")) {
      p.vx = damp(p.vx, 0, 0.1, dt); p.vz = damp(p.vz, 0, 0.1, dt); p.vy -= this.grav * dt;
      this.moveBody(p, dt, false);
      p.walkAmt = damp(p.walkAmt, 0, 0.1, dt);
      return;
    }
    const playing = this.mode === "play";
    if (playing && this.stats.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + this.stats.regen * dt);
    let mx = this.mv.x, my = this.mv.y;
    if (this.keys.has("a") || this.keys.has("arrowleft")) mx -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) mx += 1;
    if (this.keys.has("w") || this.keys.has("arrowup")) my += 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) my -= 1;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (!playing) { mx = 0; my = 0; }
    const yaw = this.camYaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const sprint = this.sprint || (this.touch && ml > 0.92);
    const firingNow = this.firing && playing;
    const sp = (sprint && !firingNow ? 7.4 : 5.3) * this.stats.speed * (this.gunNow === "minigun" && this.spin > 0.3 ? 0.7 : 1);
    if (p.dash <= 0) {
      const wx = (fx * my + rx * mx) * sp, wz = (fz * my + rz * mx) * sp;
      const acc = p.onGround ? 0.05 : 0.18;
      p.vx = damp(p.vx, wx, acc, dt); p.vz = damp(p.vz, wz, acc, dt);
    } else if (Math.random() < 0.7) this.view.sparks.spawn(p.x, p.y + 0.9, p.z, 0, 0.2, 0, 0.18, 0.6, 0.9, 1, 0.3, 2, 0);
    if (this.wantJump && p.onGround && playing) { p.vy = Math.sqrt(2 * this.grav * 1.35); sfx("jump", { rate: 0.95 + Math.random() * 0.1 }); }
    this.wantJump = false;
    const wasAir = !p.onGround, vyBefore = p.vy;
    p.vy -= this.grav * dt;
    this.moveBody(p, dt, true);
    if (wasAir && p.onGround && vyBefore < -6) {
      sfx("land", { gain: Math.min(1, -vyBefore / 14) }); this.view.debris.smoke(p.x, p.y, p.z, 3, 0.85, 0.35);
      if (vyBefore < -19) this.hurtPlayer((-vyBefore - 19) * 2.2, p.x, p.z, true);
    }
    const speed = Math.hypot(p.vx, p.vz);
    p.walkAmt = damp(p.walkAmt, p.onGround ? Math.min(1, speed / 5) : 0.3, 0.08, dt);
    p.walk += speed * dt * 2.1;
    p.yaw = this.camYaw;
    if (p.y < -14) { this.hurtPlayer(25, p.x, p.z); const E = this.zone > 0 ? this.map.zones[this.zone].entry : this.map.spawn; Object.assign(p, { x: E.x, y: this.map.vox.top(Math.floor(E.x), Math.floor(E.z)) + 1, z: E.z, vx: 0, vy: 0, vz: 0 }); }
    // the supply crate at camp: health and grenades back
    const s = this.map.supply;
    if (playing && this.supplyCd <= 0 && Math.hypot(s.x + 1 - p.x, s.z + 0.5 - p.z) < 2.4) {
      if (p.hp < p.maxHp || this.grenades < this.stats.grenades) { p.hp = p.maxHp; this.grenades = this.stats.grenades; this.supplyCd = 45; sfx("supply"); this.view.sparks.burst(p.x, p.y + 1, p.z, 18, 0.5, 1, 0.6, 4, 0.12, 0.6, -1); this.hint("Resupplied: full health and grenades"); this.kitSave(); }
    }
    this.supplyCd = Math.max(0, this.supplyCd - dt);
    // the gun
    this.fireCd -= dt;
    const G = GUNS[this.gunNow];
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.mag = this.magMax(); sfx("reloadDone"); } }
    else if (this.slot === 0 && this.mag < this.magMax() && this.fireCd < -1.4 && playing) this.reload();
    const target = playing ? this.assistTarget() : null;
    this.aimOn = !!target;
    const auto = this.touch && this.autoFire && target !== null;
    const want = playing && (this.firing || auto) && !this.cards;
    // the minigun spins up before it fires
    if (this.gunNow === "minigun") { this.spin = want ? Math.min(1, this.spin + dt / (G.spinUp ?? 0.4)) : Math.max(0, this.spin - dt * 1.5); if (want && Math.random() < dt * 4) sfx("spin", { gain: 0.5, rate: 0.8 + this.spin * 0.4 }); }
    else this.spin = 0;
    if (want && this.fireCd <= 0 && this.reloadT <= 0 && (this.gunNow !== "minigun" || this.spin >= 1)) this.shoot(target);
    if (target && this.touch && want) {
      const a = Math.atan2(target.x - this.camPos.x, target.z - this.camPos.z);
      this.camYaw += angleTo(this.camYaw, a) * Math.min(1, dt * 3.5) * 0.45;
    }
  }
  private supplyCd = 0;

  /** the monster nearest the crosshair (within a small cone), if one is in clear view */
  private assistTarget(): Foe | null {
    const cam = this.view.camera;
    cam.getWorldDirection(_dir);
    const cone = this.touch ? 0.13 : 0.05, range = GUNS[this.gunNow].range + 4;
    let best: Foe | null = null, bestA = cone;
    for (const e of this.foes) {
      if (!e.alive || e.rise < 1) continue;
      _v.set(e.x - cam.position.x, e.y + e.h * 0.55 - cam.position.y, e.z - cam.position.z);
      const d = _v.length();
      if (d > range + this.camDist || d < 1) continue;
      const a = Math.acos(clamp(_v.dot(_dir) / d, -1, 1)) * Math.min(1.6, Math.max(0.7, d / 12));
      if (a < bestA) {
        _v.normalize();
        if (this.map.vox.raycast(cam.position.x, cam.position.y, cam.position.z, _v.x, _v.y, _v.z, d - e.r, HIT)) continue;
        best = e; bestA = a;
      }
    }
    return best;
  }
  private muzzle(out: THREE.Vector3) {
    const p = this.p, yaw = this.camYaw, pitch = this.camPitch;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    return out.set(p.x + fx * 1.0 * Math.cos(pitch) + rx * 0.44, p.y + 1.05 + Math.sin(pitch) * 1.0, p.z + fz * 1.0 * Math.cos(pitch) + rz * 0.44);
  }

  /** pull the trigger: bullets (raycast), pellets, plasma bolts and rockets (projectiles), flames (a cone), arcs (chains), rails (through everything) */
  private shoot(target: Foe | null) {
    const id = this.gunNow, G = GUNS[id], power = this.slot === 1 && this.power;
    if (power) {
      if (this.power!.ammo <= 0) { this.power = null; this.slot = 0; sfx("dry"); this.hint("Power weapon empty"); this.kitSave(); return; }
      this.power!.ammo--; if (this.power!.ammo % 5 === 0) this.kitSave();
    } else {
      if (this.mag <= 0) { this.reload(); return; }
      this.mag--;
      if (this.mag <= 0) this.reload();
    }
    const haste = this.boost?.kind === "haste" ? 1.5 : 1;
    this.fireCd = 1 / (G.rate * this.stats.rate * haste);
    this.p.recoil = id === "rocket" || id === "shotgun" || id === "sniper" || id === "rail" ? 1 : 0.35;
    const cam = this.view.camera;
    cam.getWorldDirection(_dir);
    const start = this.camDist * 0.95;
    const ox = cam.position.x + _dir.x * start, oy = cam.position.y + _dir.y * start, oz = cam.position.z + _dir.z * start;
    let ax: number, ay: number, az: number;
    if (target && this.touch) { ax = target.x; ay = target.y + target.h * 0.55; az = target.z; }
    else {
      const t = this.map.vox.raycast(ox, oy, oz, _dir.x, _dir.y, _dir.z, 120, HIT) ? HIT.t : 120;
      const eh = this.rayFoes(ox, oy, oz, _dir.x, _dir.y, _dir.z, t, null);
      const tt = eh ? eh.t : t;
      ax = ox + _dir.x * tt; ay = oy + _dir.y * tt; az = oz + _dir.z * tt;
    }
    const m = this.muzzle(_v2);
    const mx = m.x, my = m.y, mz = m.z;
    const [cr, cg, cb] = rgb(G.color).map((v) => v / 255);
    this.view.sparks.flash(mx, my, mz, id === "flamer" ? 0.2 : 0.45, cr * 1.2, cg * 1.2, cb * 1.2, 0.06);
    this.shake = Math.max(this.shake, id === "rocket" || id === "rail" ? 0.2 : id === "shotgun" || id === "sniper" ? 0.15 : 0.04);
    let dx = ax - mx, dy = ay - my, dz = az - mz;
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const dmgMul = this.stats.dmg * (this.boost?.kind === "rage" ? 1.5 : 1);
    const marked = this.markShots > 0; if (marked) this.markShots--;
    sfx(id as RaidSfx, { rate: 0.94 + Math.random() * 0.12 });
    if (id === "rocket" || id === "plasma") {
      this.shots.push({ x: mx, y: my, z: mz, vx: dx * (id === "rocket" ? 30 : 46), vy: dy * (id === "rocket" ? 30 : 46), vz: dz * (id === "rocket" ? 30 : 46), kind: id, friendly: true, dmg: G.dmg * dmgMul, life: 2.5, grav: 0, splash: G.splash ?? 1, home: 0 });
      return;
    }
    if (id === "flamer") {
      // a cone of fire: everything in front within reach burns
      for (let k = 0; k < (this.view.phone ? 2 : 3); k++) this.view.sparks.spawn(mx, my, mz, dx * 11 + (Math.random() - 0.5) * 3, dy * 11 + (Math.random() - 0.5) * 2 + 0.6, dz * 11 + (Math.random() - 0.5) * 3, 0.32, 1, 0.42 + Math.random() * 0.35, 0.08, 0.5, 1.5, -1.5);
      for (const e of this.foes) {
        if (!e.alive || e.rise < 1) continue;
        const ex = e.x - mx, ey = e.y + e.h * 0.5 - my, ez = e.z - mz, d = Math.hypot(ex, ey, ez);
        if (d > G.range + e.r || (ex * dx + ey * dy + ez * dz) / (d || 1) < 0.86) continue;
        this.damageFoe(e, G.dmg * dmgMul * (G.pellets ?? 1), dx, dz, "flame", true); e.burn = Math.max(e.burn, 2.5);
      }
      if (Math.random() < 0.25) { const t = this.map.vox.raycast(mx, my, mz, dx, dy, dz, G.range, HIT) ? HIT.t : -1; if (t >= 0) this.hitBlock(HIT.x, HIT.y, HIT.z, this.blockDmg(HIT.id, "flame"), dx, dz, mx + dx * t, my + dy * t, mz + dz * t, false); }
      return;
    }
    if (id === "arc") {
      // lightning: the first monster in reach, then jumps to two more nearby
      const first = target ?? this.rayFoes(mx, my, mz, dx, dy, dz, G.range, null)?.e ?? null;
      if (!first) { const t = this.map.vox.raycast(mx, my, mz, dx, dy, dz, G.range, HIT) ? HIT.t : G.range; this.view.tracers.add(mx, my, mz, mx + dx * t, my + dy * t, mz + dz * t, cr, cg, cb, 0.09); if (t < G.range) this.hitBlock(HIT.x, HIT.y, HIT.z, this.blockDmg(HIT.id, "beam"), dx, dz, mx + dx * t, my + dy * t, mz + dz * t, true); return; }
      this.chain(first, G.dmg * dmgMul, mx, my, mz, 3, cr, cg, cb);
      return;
    }
    const pellets = G.pellets ?? 1, spread = G.spread;
    const pierceMax = (G.pierce ?? 0) + this.stats.pierce;
    for (let k = 0; k < pellets; k++) {
      let ex = dx, ey = dy, ez = dz;
      if (spread) { ex += (Math.random() - 0.5) * spread * 2; ey += (Math.random() - 0.5) * spread * 2; ez += (Math.random() - 0.5) * spread * 2; const n = Math.hypot(ex, ey, ez); ex /= n; ey /= n; ez /= n; }
      const bt = this.map.vox.raycast(mx, my, mz, ex, ey, ez, G.range, HIT) ? HIT.t : G.range;
      const hb = bt < G.range ? { x: HIT.x, y: HIT.y, z: HIT.z, id: HIT.id } : null;
      // pierce: the ray goes on through that many monsters
      let from = 0, hits = 0, end = bt;
      const skip: Foe[] = [];
      while (hits <= pierceMax) {
        const eh = this.rayFoes(mx, my, mz, ex, ey, ez, bt, skip, from);
        if (!eh) break;
        const hy = my + ey * eh.t;
        const head = id === "sniper" && hy > eh.e.y + eh.e.h * 0.74;
        this.damageFoe(eh.e, G.dmg * dmgMul * (head ? 2 : 1), ex, ez, G.cls, false, head);
        this.view.sparks.burst(mx + ex * eh.t, hy, mz + ez * eh.t, 4, cr, cg, cb, 4, 0.08, 0.25, 4);
        if (marked) this.booms.push({ x: mx + ex * eh.t, y: hy, z: mz + ez * eh.t, t: 0.02, r: 2, dmg: G.dmg * dmgMul * 0.8 + 25, friendly: true, blast: false });
        skip.push(eh.e); hits++; from = eh.t + 0.05; end = eh.t;
        if (id !== "rail" && hits > pierceMax) break;
      }
      const tEnd = hits > 0 && id !== "rail" && id !== "sniper" ? end : bt;
      const hx = mx + ex * tEnd, hy2 = my + ey * tEnd, hz = mz + ez * tEnd;
      if (id === "rail") this.view.tracers.add(mx, my, mz, hx, hy2, hz, cr, cg, cb, 0.2);
      else if (k < 3) this.view.tracers.add(mx, my, mz, hx, hy2, hz, cr, cg, cb, id === "sniper" ? 0.1 : 0.06);
      if (hits === 0 && hb) {
        this.hitBlock(hb.x, hb.y, hb.z, this.blockDmg(hb.id, G.cls), ex, ez, hx, hy2, hz, true);
        if (marked) this.booms.push({ x: hx, y: hy2, z: hz, t: 0.02, r: 2, dmg: 40, friendly: true, blast: true });
      }
    }
  }
  /** lightning: hit this monster, then jump to the nearest others that haven't been hit */
  private chain(first: Foe, dmg: number, sx: number, sy: number, sz: number, jumps: number, r: number, g: number, b: number) {
    let cur: Foe | null = first, px = sx, py = sy, pz = sz;
    const hit: Foe[] = [];
    for (let j = 0; j < jumps && cur; j++) {
      const ty = cur.y + cur.h * 0.55;
      this.view.tracers.add(px, py, pz, cur.x, ty, cur.z, r, g, b, 0.1);
      this.view.sparks.burst(cur.x, ty, cur.z, 5, r, g, b, 4, 0.08, 0.25, 0);
      this.damageFoe(cur, dmg * (j ? 0.65 : 1), 0, 0, "beam", true);
      hit.push(cur); px = cur.x; py = ty; pz = cur.z;
      let next: Foe | null = null, bd = 7;
      for (const e of this.foes) { if (!e.alive || e.rise < 1 || hit.includes(e)) continue; const d = Math.hypot(e.x - px, e.y - py, e.z - pz); if (d < bd) { bd = d; next = e; } }
      cur = next;
    }
  }
  private rayFoes(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, skip: Foe[] | null, from = 0): { e: Foe; t: number } | null {
    let best: Foe | null = null, bt = maxT;
    for (const e of this.foes) {
      if (!e.alive || e.rise < 1 || (skip && skip.includes(e))) continue;
      const t = rayBox(ox, oy, oz, dx, dy, dz, e.x - e.r, e.y, e.z - e.r, e.x + e.r, e.y + e.h, e.z + e.r);
      if (t >= from && t < bt) { bt = t; best = e; }
    }
    return best ? { e: best, t: bt } : null;
  }

  // ------------------------------------------------------------------ blocks
  private chipN = 0;
  private blockDmg(id: number, cls: DmgClass) {
    const mat = BLOCKS[id]?.mat ?? "soft";
    const d = BLOCK_DMG[cls][mat];
    return d > 0 && d < 99 ? Math.max(1, Math.round(d * this.stats.dmg)) : d;
  }
  /** a shot hits a block: wear it, break it, topple what it held up; a nest's blocks hurt the nest instead */
  private hitBlock(x: number, y: number, z: number, dmg: number, dx: number, dz: number, hx: number, hy: number, hz: number, loud: boolean) {
    const V = this.map.vox;
    const id = V.get(x, y, z);
    if (!id) return;
    if (id === B.NEST) { const nst = this.nestAt(x, y, z); if (nst) this.damageNest(nst, Math.max(dmg, 3) * 4.2, hx, hy, hz); return; }
    if (id === B.RIFT && this.bossFoe === null && this.zone === this.map.zones.length - 1) { this.view.sparks.burst(hx, hy, hz, 4, 1, 0.5, 1, 3, 0.08, 0.3, 0); if (loud && Math.random() < 0.3) this.hint("The rift can't be hurt — break its anchors"); return; }
    if (dmg <= 0) {
      if (loud && (this.chipN = (this.chipN + 1) % 3) === 0) sfxAt("chip", hx, hy, hz, { rate: 1.1 + Math.random() * 0.2, gain: 0.6 });
      this.view.sparks.burst(hx, hy, hz, 3, 1, 0.9, 0.6, 3, 0.06, 0.18, 6);
      return;
    }
    const A = this.view.blockAvg;
    const broke = V.damage(x, y, z, Math.max(1, Math.round(dmg)));
    if (!broke) {
      this.view.debris.spawn(hx, hy, hz, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.1, A[id * 3], A[id * 3 + 1], A[id * 3 + 2], 0.8);
      if (loud && (this.chipN = (this.chipN + 1) % 3) === 0) sfxAt("chip", hx, hy, hz, { rate: 0.9 + Math.random() * 0.2 });
      return;
    }
    this.blockBroken(x, y, z, id);
    this.topple([x, y, z], dx, dz);
  }
  private blockBroken(x: number, y: number, z: number, id: number, quiet = false) {
    const A = this.view.blockAvg;
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
    this.view.debris.burst(cx, cy, cz, this.view.phone ? 5 : 8, A[id * 3], A[id * 3 + 1], A[id * 3 + 2], 3.5, 0.2);
    const mat = BLOCKS[id].mat;
    if (!quiet) {
      const k: RaidSfx = mat === "wood" ? "breakWood" : mat === "stone" || mat === "hard" ? "breakStone" : mat === "metal" || mat === "vault" ? "breakMetal" : mat === "glass" ? "breakGlass" : "breakSoft";
      sfxAt(k, cx, cy, cz, { rate: 0.9 + Math.random() * 0.2 });
    }
    if (id === B.CRATE || id === B.BARREL || id === B.POT || id === B.HAY) {
      // crates and pots: a few coins, now and then grenades, a medkit, ammo or a power-up
      const roll = this.rng();
      let acc = 0;
      for (const [k, w] of CRATE_LOOT) { acc += w; if (roll < acc) { const n = k === "coin" ? 2 + Math.floor(this.rng() * 3) : 1; for (let i = 0; i < n; i++) this.dropAt(k, cx, cy, cz); break; } }
    }
    if (id === B.BOOM) this.booms.push({ x: cx, y: cy, z: cz, t: 0.12, r: 2.8, dmg: 90, friendly: true, blast: true });
  }
  private topple(cells: number[], dx: number, dz: number) {
    const groups = this.map.vox.loosened(cells, 1500);
    let n = 0;
    for (const g of groups) {
      // anything that must never fall (ramparts, gates, nests, cages) is put back
      let keep = false;
      for (let k = 0; k < g.length; k += 4) if (solidForever(g[k + 3])) { keep = true; break; }
      if (keep) { for (let k = 0; k < g.length; k += 4) this.map.vox.set(g[k], g[k + 1], g[k + 2], g[k + 3]); continue; }
      this.view.fallers?.drop(g, [dx * 1.5, 0.5, dz * 1.5]);
      n += g.length / 4;
    }
    if (n >= 10) {
      this.o.onEvent({ k: "collapse", n });
      sfx("collapse", { gain: Math.min(1, 0.5 + n / 60) });
      this.shake = Math.max(this.shake, Math.min(0.6, 0.2 + n / 80));
      if (n >= 24) this.slow(0.45, 0.7);
    }
  }
  private crumbleT = 0;
  private onImpact = (x: number, y: number, z: number, id: number, speed: number) => {
    const A = this.view.blockAvg;
    this.view.debris.burst(x, y + 0.3, z, this.view.phone ? 3 : 5, A[id * 3], A[id * 3 + 1], A[id * 3 + 2], 3, 0.2);
    const now = performance.now();
    if (now - this.crumbleT > 70) { this.crumbleT = now; sfxAt("crumble", x, y, z, { rate: 0.85 + Math.random() * 0.3 }); }
    if (id === B.BOOM) this.booms.push({ x, y: y + 0.5, z, t: 0.02, r: 2.8, dmg: 90, friendly: true, blast: true });
    if (speed > 3) {
      for (const e of this.foes) {
        if (!e.alive || e.boss) continue;
        if (Math.abs(e.x - x) < e.r + 0.7 && Math.abs(e.z - z) < e.r + 0.7 && y > e.y - 0.5 && y < e.y + e.h + 1.2) this.damageFoe(e, 30 + speed * 4, 0, 0, "blast", true);
      }
    }
  };
  /** an explosion: wrecks blocks (by material), hurts monsters (and you, if it's theirs or right on top of you) */
  private explode(x: number, y: number, z: number, r: number, dmg: number, friendly = true, blast = true) {
    const V = this.map.vox;
    const cells: number[] = [];
    if (blast) {
      const R = Math.ceil(r);
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz;
        const dd = Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z);
        if (dd > r) continue;
        const id = V.get(bx, by, bz);
        if (!id || solidForever(id)) { if (id === B.NEST && friendly) { const nst = this.nestAt(bx, by, bz); if (nst && dd < 1.5) this.damageNest(nst, dmg * 0.5, bx + 0.5, by + 0.5, bz + 0.5); } continue; }
        let dmgB = BLOCK_DMG.blast[BLOCKS[id].mat];
        if (dmgB <= 0) continue;
        if (dmgB < 99) dmgB = Math.round(dmgB * (1 - dd / (r + 1.5) * 0.4));
        if (V.damage(bx, by, bz, dmgB)) { this.blockBroken(bx, by, bz, id, true); cells.push(bx, by, bz); }
      }
      if (cells.length) this.topple(cells, 0, 0);
    }
    const big = r > 3;
    this.view.sparks.flash(x, y, z, r * 1.6, 1.4, 0.9, 0.4, 0.14);
    this.view.sparks.burst(x, y, z, this.view.phone ? 16 : big ? 40 : 26, 1, 0.6, 0.2, big ? 11 : 8, 0.2, 0.55, 6);
    this.view.debris.smoke(x, y, z, this.view.phone ? 4 : big ? 10 : 6, 0.45, 0.9);
    sfxAt(big ? "boomBig" : "boom", x, y, z, { rate: 0.9 + Math.random() * 0.2, far: 70 });
    const d0 = Math.hypot(this.p.x - x, this.p.z - z);
    this.shake = Math.max(this.shake, clamp((big ? 1 : 0.7) - d0 / 20, 0.08, 0.9));
    if (friendly) for (const e of this.foes) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.y + e.h / 2 - y, e.z - z);
      if (d < r + e.r + 0.6) this.damageFoe(e, dmg * (1 - d / (r + 2)), (e.x - x) / (d || 1), (e.z - z) / (d || 1), "blast", true);
    }
    const pd = Math.hypot(this.p.x - x, this.p.y + 0.9 - y, this.p.z - z);
    if (!friendly && pd < r + 0.8) this.hurtPlayer(dmg * (1 - pd / (r + 1.5)), x, z);
    else if (friendly && pd < r * 0.6) this.hurtPlayer(10, x, z); // careful with grenades at your feet
    // a monster's blast can catch other monsters too (boomcap chains)
    if (!friendly) for (const e of this.foes) { if (!e.alive || e.boss) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < r && e.kind === "boomcap" && e.fuse <= 0) e.fuse = 0.25; }
  }
  private updateBooms(dt: number) {
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i];
      b.t -= dt;
      if (b.t <= 0) { this.booms.splice(i, 1); this.explode(b.x, b.y, b.z, b.r, b.dmg, b.friendly, b.blast); }
    }
  }
  /** thrown grenades: arc, bounce, roll to a stop, and blow */
  private updateGrenades(dt: number) {
    const V = this.map.vox;
    for (let i = this.grenadesLive.length - 1; i >= 0; i--) {
      const b = this.grenadesLive[i];
      b.fuse -= dt; b.spin += dt * 9;
      if (!b.rest) {
        b.vy -= this.grav * dt;
        const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt, nz = b.z + b.vz * dt;
        if (V.solidAt(Math.floor(nx), Math.floor(b.y), Math.floor(b.z))) b.vx *= -0.4; else b.x = nx;
        if (V.solidAt(Math.floor(b.x), Math.floor(b.y), Math.floor(nz))) b.vz *= -0.4; else b.z = nz;
        if (V.solidAt(Math.floor(b.x), Math.floor(ny - 0.15), Math.floor(b.z))) {
          if (b.vy < 0) { b.y = Math.floor(ny - 0.15) + 1.15; b.vy *= -0.3; b.vx *= 0.6; b.vz *= 0.6; if (Math.abs(b.vy) < 1.2) { b.rest = true; b.vy = 0; } }
          else b.vy = 0;
        } else b.y = ny;
        if (b.y < -10) { this.grenadesLive.splice(i, 1); continue; }
      } else if (!V.solidAt(Math.floor(b.x), Math.floor(b.y - 0.3), Math.floor(b.z))) b.rest = false;
      if (Math.random() < 0.5) this.view.sparks.spawn(b.x, b.y + 0.3, b.z, (Math.random() - 0.5) * 1.5, 1.5, (Math.random() - 0.5) * 1.5, 0.06, 1, 0.8, 0.3, 0.3, 2, -3);
      if (b.fuse <= 0) { this.grenadesLive.splice(i, 1); this.explode(b.x, b.y, b.z, 2.9, b.dmg); }
    }
  }

  // ------------------------------------------------------------------ damage
  /** a hit lands on a monster: crits, perk effects (vampire, ricochet, explosive, frost, shock), a number floats up */
  private damageFoe(e: Foe, dmg: number, kx: number, kz: number, cls: DmgClass, quiet = false, head = false) {
    if (!e.alive || e.rise < 1) return;
    let d = dmg;
    // the crab's shell: hits from the front glance off (blasts and hits from behind don't)
    if (e.kind === "crab" && !e.boss && cls !== "blast") { const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw); if (-(kx * fx + kz * fz) > 0.3) d *= 0.4; }
    if (e.elite) d *= 0.75;
    const crit = cls !== "flame" && Math.random() < this.stats.crit;
    if (crit) d *= this.stats.critMul;
    e.hp -= d;
    e.flash = 0.09;
    if (!e.boss && !e.elite && e.kind !== "golem" && e.kind !== "brute") { e.vx += kx * 2.5; e.vz += kz * 2.5; }
    this.hitMark = 0.16;
    this.num(e.x, e.y + e.h + 0.2, e.z, d, crit || head, head ? "#FF4FD8" : crit ? "#FFD23F" : cls === "flame" ? "#FF8A3D" : "#FFFFFF");
    if (!quiet) sfxAt(crit || head ? "crit" : "hit", e.x, e.y + 1, e.z, { rate: 0.9 + Math.random() * 0.25 });
    if (this.stats.vamp > 0) this.p.hp = Math.min(this.p.maxHp, this.p.hp + d * this.stats.vamp);
    if (cls !== "blast" && cls !== "flame" && !quiet) {
      if (this.stats.frost > 0 && Math.random() < this.stats.frost) { e.freeze = 1.4; this.view.sparks.burst(e.x, e.y + e.h * 0.6, e.z, 8, 0.7, 0.95, 1, 3, 0.1, 0.4, 0); }
      if (this.stats.boom > 0 && Math.random() < this.stats.boom) this.booms.push({ x: e.x, y: e.y + e.h * 0.5, z: e.z, t: 0.02, r: 1.7, dmg: dmg * 0.6 + 20, friendly: true, blast: false });
      if (this.stats.ricochet > 0 && Math.random() < this.stats.ricochet) { let n: Foe | null = null, bd = 9; for (const o of this.foes) { if (!o.alive || o === e || o.rise < 1) continue; const dd = Math.hypot(o.x - e.x, o.z - e.z); if (dd < bd) { bd = dd; n = o; } } if (n) { this.view.tracers.add(e.x, e.y + e.h * 0.5, e.z, n.x, n.y + n.h * 0.5, n.z, 1, 0.9, 0.5, 0.05); this.damageFoe(n, dmg * 0.6, 0, 0, cls, true); } }
      if (this.stats.shock > 0 && Math.random() < this.stats.shock) this.chain(e, dmg * 0.5, e.x, e.y + e.h, e.z, 3, 0.5, 0.85, 1);
    }
    if (e.elite || e.boss) this.thresholds(e);
    if (e.hp <= 0) { e.alive = false; this.beaten(e); }
  }
  private num(x: number, y: number, z: number, v: number, crit: boolean, col: string) {
    if (this.nums.length > 26) this.nums.shift();
    this.nums.push({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, v: Math.round(v), t: 0, crit, col });
  }
  /** champions and bosses call help when they're hurt (at 75%, 50%, 25%) */
  private thresholds(e: Foe) {
    const k = 1 - e.hp / e.maxHp, step = Math.floor(k * 4);
    if (step <= e.summoned || e.hp <= 0) return;
    e.summoned = step;
    const n = e.boss ? 3 + Math.round(this.plan.difficulty * 3) : 2 + Math.round(this.plan.difficulty * 2);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.rise(e.boss ? BOSS_KIND[e.boss] === "brute" || BOSS_KIND[e.boss] === "golem" ? this.pickKind() : BOSS_KIND[e.boss] : this.pickKind(), e.zone, { x: e.x + Math.cos(a) * 4, z: e.z + Math.sin(a) * 4 }); }
    sfxAt(e.boss ? "bossRoar" : "eliteRoar", e.x, e.y + 2, e.z, { far: 60 });
    this.shake = Math.max(this.shake, 0.35);
    if (e.boss && step === 2) this.hint(`${e.name} is enraged!`);
  }
  private beaten(e: Foe) {
    const [r, g, b] = e.color;
    const big = e.boss || e.elite || e.kind === "golem" || e.kind === "brute";
    this.view.debris.burst(e.x, e.y + e.h * 0.5, e.z, big ? 26 : this.view.phone ? 8 : 13, r, g, b, big ? 7 : 5, 0.16 * (big ? 2 : 1) * e.scale);
    this.view.sparks.burst(e.x, e.y + e.h * 0.5, e.z, 10, 1, 0.9, 0.5, 5, 0.1, 0.4, 3);
    sfxAt(big ? "enemyDieBig" : "enemyDie", e.x, e.y + 1, e.z, { rate: 0.9 + Math.random() * 0.2 });
    this.kills++;
    this.streak++; this.streakT = 2.2;
    if (this.streak === 5 || this.streak === 10 || this.streak === 20 || (this.streak > 20 && this.streak % 10 === 0)) this.o.onEvent({ k: "streak", n: this.streak });
    if (heroOf(this.heroId).id === "blaze") this.p.hp = Math.min(this.p.maxHp, this.p.hp + 2);
    const mul = this.plan.mods.includes("bounty") ? 2 : 1;
    for (let k = 0; k < Math.min(14, e.coins * mul); k++) this.dropAt("coin", e.x, e.y + 0.6, e.z);
    const roll = this.rng();
    if (roll < 0.05) this.dropAt("health", e.x, e.y + 0.6, e.z);
    else if (roll < 0.08) this.dropAt("grenade", e.x, e.y + 0.6, e.z);
    else if (roll < 0.1 && this.power) this.dropAt("ammo", e.x, e.y + 0.6, e.z);
    // slimes split; boomcaps go off anyway
    if (e.kind === "slime" && !e.mini && !e.boss) for (let k = 0; k < 2; k++) { const m = this.spawnFoe("slime", e.x + (k ? 0.8 : -0.8), e.z, e.zone, { mini: true, y: e.y }); if (m) { m.rise = 1; m.vy = 6; sfxAt("slimeSplit", e.x, e.y, e.z); } }
    if (e.kind === "boomcap" && !e.boss) this.booms.push({ x: e.x, y: e.y + 0.6, z: e.z, t: 0.05, r: 2.2, dmg: e.dmg * 0.6, friendly: false, blast: true });
    if (e.elite) { for (let k = 0; k < 2; k++) this.dropAt(k ? "health" : "gem", e.x, e.y + 1, e.z); this.focus.set(e.x, e.y + e.h * 0.5, e.z); this.slow(0.3, 0.9); }
    if (e.boss) { this.focus.set(e.x, e.y + e.h * 0.5, e.z); this.slow(0.25, 1.6); sfx("bossDie"); for (let k = 0; k < 3; k++) this.dropAt("gem", e.x, e.y + 1, e.z); this.o.onEvent({ k: "bossDown", name: e.name }); }
  }
  private hurtPlayer(dmg: number, fromX: number, fromZ: number, silent = false, attacker: Foe | null = null) {
    const p = this.p;
    if (p.dead || this.mode !== "play") return;
    if (this.boost?.kind === "aegis") return;
    if (p.inv > 0 && !silent) return;
    if (p.shield > 0) { dmg *= 0.5; if (!silent) { sfx("shieldHit", { gain: 0.6 }); this.view.sparks.burst(p.x, p.y + 1.2, p.z, 6, 0.5, 1, 1, 3, 0.1, 0.3, 0); } }
    p.hp -= dmg;
    if (attacker && this.stats.thorns > 0) this.damageFoe(attacker, this.stats.thorns * (1 + this.plan.difficulty), 0, 0, "blast", true);
    if (!silent) {
      p.inv = 0.22; p.hurt = 0.35;
      this.dmgDir = Math.atan2(fromX - p.x, fromZ - p.z); this.dmgT = 0.9;
      sfx("hurt", { rate: 0.9 + Math.random() * 0.2 });
      this.shake = Math.max(this.shake, 0.22);
    }
    if (p.hp <= 0) this.playerDown();
  }
  private playerDown() {
    const p = this.p;
    if (this.stats.second && !this.secondUsed) {
      // Second Wind: back up at half health with a shockwave
      this.secondUsed = true; p.hp = p.maxHp * 0.5; p.inv = 1.5;
      sfx("revive"); this.shake = 0.5; this.slow(0.3, 0.8);
      for (const e of this.foes) { if (!e.alive) continue; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < 6) this.damageFoe(e, 80, (e.x - p.x) / (d || 1), (e.z - p.z) / (d || 1), "blast", true); }
      this.view.sparks.burst(p.x, p.y + 1, p.z, 40, 1, 0.5, 0.7, 9, 0.2, 0.7, 0);
      this.o.onEvent({ k: "down", second: true }); this.kitSave();
      return;
    }
    p.dead = true; p.hp = 0;
    sfx("down");
    this.view.debris.burst(p.x, p.y + 1, p.z, 12, 1, 0.65, 0.25, 5, 0.16);
    this.mode = "down"; this.modeT = 0;
    this.slow(0.3, 1.2);
    this.o.onEvent({ k: "down", second: false });
  }

  // ------------------------------------------------------------------ monsters
  private updateFoe(e: Foe, dt: number) {
    e.t += dt; e.atkCd -= dt; e.shotCd -= dt; e.flash -= dt;
    if (e.rise < 1) { e.rise = Math.min(1, e.rise + dt * 2); return; }
    if (e.burn > 0) { e.burn -= dt; if (Math.random() < dt * 6) { this.view.sparks.spawn(e.x + (Math.random() - 0.5) * e.r, e.y + Math.random() * e.h, e.z + (Math.random() - 0.5) * e.r, 0, 1.2, 0, 0.16, 1, 0.5, 0.1, 0.4, 1, -1); } e.hp -= 6 * (1 + this.plan.difficulty) * dt * this.stats.dmg; if (e.hp <= 0) { e.alive = false; this.beaten(e); return; } }
    const slowK = e.freeze > 0 ? 0 : 1;
    if (e.freeze > 0) e.freeze -= dt;
    const V = this.map.vox, p = this.p;
    // who it goes for: you, or the beacon (some of them, in a defend zone), never anything when the raid isn't running
    let tx = p.x, tz = p.z, ty = p.y;
    const core = this.coreTarget(e);
    if (core) { tx = core.x; tz = core.z; ty = core.y; }
    const fighting = this.mode === "play" && !p.dead;
    if (!fighting) { tx = e.x + Math.sin(e.t * 0.3 + e.maxHp) * 3; tz = e.z + Math.cos(e.t * 0.27) * 3; }
    const dxp = tx - e.x, dzp = tz - e.z, dp = Math.hypot(dxp, dzp) || 0.001;
    const ux = dxp / dp, uz = dzp / dp;
    const seeYou = fighting && !core && dp < 40;
    if (this.mode !== "play" && this.mode !== "attract") { e.vx = damp(e.vx, 0, 0.2, dt); e.vz = damp(e.vz, 0, 0.2, dt); if (e.kind !== "bat" && e.kind !== "wisp") { e.vy -= this.grav * dt; this.moveBody(e, dt, true); } e.walkAmt = damp(e.walkAmt, 0, 0.2, dt); return; }
    e.yaw += angleTo(e.yaw, Math.atan2(dxp, dzp)) * Math.min(1, dt * 7);
    const sp = e.speed * (fighting ? 1 : 0.3) * slowK;
    const reach = e.reach + e.r;
    const near = fighting && dp < reach + (core ? 0.9 : 0.4) && Math.abs(ty - e.y) < 2 + e.h * 0.3;
    const strike = (dmg: number) => { if (core) this.hurtCore(dmg); else this.hurtPlayer(dmg, e.x, e.z, false, e); };
    const base = e.boss ? BOSS_KIND[e.boss] : e.kind;
    // the ranged ones: when they can see you and you're in range, they shoot
    const los = () => !this.map.vox.raycast(e.x, e.y + e.h * 0.7, e.z, (p.x - e.x) / dp, (p.y + 1.2 - e.y - e.h * 0.7) / dp, (p.z - e.z) / dp, Math.max(0.1, dp - 0.6), HIT);
    switch (base) {
      case "bat": {
        e.dive -= dt;
        const diving = e.dive > 0 && e.dive < 0.9 && fighting;
        const tyAir = (fighting ? ty : V.top(e.x, e.z)) + (diving ? 0.9 : e.boss ? 5 : 2.8);
        const orbit = diving ? 0 : e.boss ? 7 : 3.2, ang = e.t * (e.boss ? 0.7 : 1.6) + e.maxHp;
        const gx = tx + Math.cos(ang) * orbit - e.x, gz = tz + Math.sin(ang) * orbit - e.z, gy = tyAir - e.y;
        const gl = Math.hypot(gx, gy, gz) || 1, s2 = (diving ? sp * 1.9 : sp) * slowK;
        e.vx = damp(e.vx, (gx / gl) * s2, 0.12, dt); e.vy = damp(e.vy, (gy / gl) * s2, 0.12, dt); e.vz = damp(e.vz, (gz / gl) * s2, 0.12, dt);
        if (e.dive <= 0) e.dive = (e.boss ? 3.6 : 2.4) + Math.random() * 1.5;
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        if (V.solidAt(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z))) e.y += dt * 6;
        e.x = clamp(e.x, 1.5, this.map.size - 1.5); e.z = clamp(e.z, 1.5, this.map.size - 1.5);
        if (fighting && Math.hypot(tx - e.x, ty + 1 - e.y, tz - e.z) < reach + 0.5 && e.atkCd <= 0) { e.atkCd = 1.1; strike(e.dmg); }
        if (e.boss && seeYou && e.shotCd <= 0) { e.shotCd = 2.6 - this.plan.difficulty; this.fan(e, "orb", 5, 0.5, 12); }
        if (Math.random() < dt * 0.4) sfxAt("flap", e.x, e.y, e.z, { gain: 0.6 });
        this.animate(e, dt);
        return;
      }
      case "wisp": {
        // floats a little off the ground, keeps its distance, throws bolts
        const want = dp > 10 ? 1 : dp < 6 ? -0.6 : 0.15;
        const side = Math.sin(e.t * 0.9 + e.maxHp) * 0.7;
        e.vx = damp(e.vx, (ux * want + uz * side) * sp, 0.2, dt); e.vz = damp(e.vz, (uz * want - ux * side) * sp, 0.2, dt);
        const floor = V.floorBelow(e.x, e.y + 1, e.z) + 1.4 + Math.sin(e.t * 2) * 0.3;
        e.vy = damp(e.vy, (floor - e.y) * 3, 0.15, dt);
        const nx = e.x + e.vx * dt, nz = e.z + e.vz * dt;
        if (!V.solidAt(Math.floor(nx), Math.floor(e.y + 0.5), Math.floor(e.z))) e.x = nx;
        if (!V.solidAt(Math.floor(e.x), Math.floor(e.y + 0.5), Math.floor(nz))) e.z = nz;
        e.y += e.vy * dt;
        if (seeYou && dp < FOE.wisp.range && e.shotCd <= 0 && los()) { e.shotCd = 2.4 + Math.random(); e.atk = 0.01; this.lob(e, "bolt", 16, e.dmg); sfxAt("wail", e.x, e.y, e.z, { gain: 0.6 }); }
        if (near && e.atkCd <= 0) { e.atkCd = 1.2; strike(e.dmg); }
        if (e.atk > 0) { e.atk += dt * 2.5; if (e.atk >= 1) e.atk = 0; }
        e.walkAmt = 0;
        return;
      }
      case "slime": {
        // hops at you (bosses slam the ground when they land, and spit globs)
        e.hop -= dt;
        if (e.onGround) {
          e.vx = damp(e.vx, 0, 0.05, dt); e.vz = damp(e.vz, 0, 0.05, dt);
          if (e.hop <= 0 && fighting) { e.hop = (e.boss ? 1.6 : 0.7) + Math.random() * 0.4; e.vx = ux * sp * (e.boss ? 1.6 : 1); e.vz = uz * sp * (e.boss ? 1.6 : 1); e.vy = Math.sqrt(2 * this.grav * (e.boss ? 2.6 : 1.2)); sfxAt("slimeHop", e.x, e.y, e.z, { gain: 0.6, rate: e.mini ? 1.4 : e.boss ? 0.6 : 1 }); }
        }
        if (e.boss && seeYou && e.shotCd <= 0) { e.shotCd = 3.2 - this.plan.difficulty; this.fan(e, "orb", 7, 0.6, 11); }
        if (near && e.atkCd <= 0) { e.atkCd = 1.0; strike(e.dmg); }
        break;
      }
      case "spider": {
        // fast; leaps at you from a few blocks away (the boss spits webs and calls its brood)
        const stop = near ? 0 : 1;
        if (e.charge > 0) e.charge -= dt;
        else { e.vx = damp(e.vx, ux * sp * stop, 0.1, dt); e.vz = damp(e.vz, uz * sp * stop, 0.1, dt); }
        if (fighting && e.onGround && dp < (e.boss ? 14 : 6) && dp > 2 && e.atkCd <= 0) { e.atkCd = e.boss ? 3 : 2; e.charge = 0.6; e.vx = ux * sp * 2.2; e.vz = uz * sp * 2.2; e.vy = Math.sqrt(2 * this.grav * (e.boss ? 2 : 1.1)); sfxAt("leap", e.x, e.y, e.z); }
        if (e.boss && seeYou && e.shotCd <= 0) { e.shotCd = 2.8; this.fan(e, "web", 3, 0.3, 14); sfxAt("hiss", e.x, e.y, e.z); }
        if (near && e.atkCd <= 1.4) { e.atkCd = Math.max(e.atkCd, 1.6); strike(e.dmg); }
        if (e.onGround && (e.bx || e.bz) && fighting) e.vy = Math.sqrt(2 * this.grav * 1.25);
        if (Math.random() < dt * 0.3) sfxAt("hiss", e.x, e.y, e.z, { gain: 0.4 });
        break;
      }
      case "boomcap": {
        // runs at you; close up, it swells and blows
        if (e.fuse > 0) { e.fuse -= dt; e.vx = damp(e.vx, 0, 0.1, dt); e.vz = damp(e.vz, 0, 0.1, dt); if (e.fuse <= 0) { e.alive = false; this.view.debris.burst(e.x, e.y + 0.8, e.z, 14, 0.9, 0.25, 0.2, 6, 0.18); this.explode(e.x, e.y + 0.6, e.z, 2.4, e.dmg, false, true); return; } }
        else {
          e.vx = damp(e.vx, ux * sp, 0.1, dt); e.vz = damp(e.vz, uz * sp, 0.1, dt);
          if (fighting && dp < 2.2) { e.fuse = 1.1; sfxAt("boomcapFuse", e.x, e.y, e.z); }
          if (e.onGround && (e.bx || e.bz) && fighting) e.vy = Math.sqrt(2 * this.grav * 1.25);
        }
        break;
      }
      case "hexer": {
        // keeps its distance, hurls homing orbs; blinks away when you get close (the boss throws fans of them)
        const want = dp > 15 ? 1 : dp < 9 ? -0.7 : 0;
        e.vx = damp(e.vx, ux * sp * want, 0.15, dt); e.vz = damp(e.vz, uz * sp * want, 0.15, dt);
        if (seeYou && dp < 6 && e.atkCd <= 0 && !e.boss) {
          e.atkCd = 4; const a = Math.atan2(dxp, dzp) + (Math.random() < 0.5 ? 1.4 : -1.4), d = 6;
          const nx = clamp(e.x + Math.sin(a) * d, 2, this.map.size - 2), nz = clamp(e.z + Math.cos(a) * d, 2, this.map.size - 2), ny = V.top(Math.floor(nx), Math.floor(nz));
          if (ny < V.Y - 3) { this.view.sparks.burst(e.x, e.y + 1, e.z, 14, 0.7, 0.4, 1, 4, 0.12, 0.4, 0); e.x = nx; e.z = nz; e.y = ny; this.view.sparks.burst(e.x, e.y + 1, e.z, 14, 0.7, 0.4, 1, 4, 0.12, 0.4, 0); sfxAt("hexCast", e.x, e.y, e.z); }
        }
        if (seeYou && dp < (e.boss ? 40 : FOE.hexer.range) && e.shotCd <= 0 && los()) {
          e.shotCd = e.boss ? 2.2 - this.plan.difficulty * 0.6 : 3 + Math.random(); e.atk = 0.01;
          if (e.boss) this.fan(e, "orb", 7, 0.7, 11); else this.lob(e, "orb", 9, e.dmg);
          sfxAt("hexOrb", e.x, e.y + 1.5, e.z);
        }
        if (e.boss && e.atkCd <= 0 && dp < 12) { e.atkCd = 7; this.slam(e, 5); }
        if (near && e.atkCd <= 0) { e.atkCd = 1.4; strike(e.dmg * 0.6); }
        break;
      }
      case "brute": case "golem": {
        // brutes charge from a distance; golems throw boulders; both slam up close
        if (e.charge > 0) {
          e.charge -= dt;
          if (Math.hypot(p.x - e.x, p.z - e.z) < reach + 0.4 && e.atkCd <= 0) { e.atkCd = 1.5; strike(e.dmg * 1.4); this.p.vx += ux * 9; this.p.vz += uz * 9; this.p.vy = 6; this.shake = 0.5; }
          if (e.bx || e.bz) { e.charge = 0; this.shake = Math.max(this.shake, 0.3); sfxAt("stomp", e.x, e.y, e.z); this.blastAhead(e); }
        } else {
          const stop = near ? 0 : 1;
          e.vx = damp(e.vx, ux * sp * stop, 0.15, dt); e.vz = damp(e.vz, uz * sp * stop, 0.15, dt);
          if (base === "brute" && seeYou && dp > 6 && dp < (e.boss ? 24 : FOE.brute.range) && e.shotCd <= 0 && los()) { e.shotCd = e.boss ? 4 : 6 + Math.random() * 3; e.charge = 1.2; e.vx = ux * sp * 3.2; e.vz = uz * sp * 3.2; sfxAt("charge", e.x, e.y, e.z, { far: 50 }); sfxAt("roar", e.x, e.y + 2, e.z, { gain: 0.6 }); }
          if ((base === "golem" || e.boss) && seeYou && dp > 7 && dp < 32 && e.shotCd <= 0 && los()) { e.shotCd = base === "golem" ? (e.boss ? 2.4 : 4.5) - this.plan.difficulty : 5; e.atk = 0.01; this.lob(e, "boulder", 15, e.dmg * 0.9); if (e.boss) { this.lob(e, "boulder", 13, e.dmg * 0.6, 0.35); this.lob(e, "boulder", 13, e.dmg * 0.6, -0.35); } sfxAt("roar", e.x, e.y + 2, e.z, { gain: 0.4 }); }
          if (e.onGround && (e.bx || e.bz) && fighting) { if (e.boss || e.elite) this.blastAhead(e); else e.vy = Math.sqrt(2 * this.grav * 1.25); }
        }
        if (near && e.atkCd <= 0) { e.atkCd = e.boss ? 2.4 : 1.8; e.atk = 0.01; if (e.boss || e.elite) this.slam(e, e.boss ? 6 : 4); else { sfxAt("stomp", e.x, e.y, e.z); strike(e.dmg); this.shake = Math.max(this.shake, 0.25); } }
        break;
      }
      case "crab": {
        // sideways skitter around you, then lunge with the claws
        const side = Math.sin(e.t * 0.8) > 0 ? 1 : -1;
        const k = dp > 2.5 ? 1 : 0.2;
        e.vx = damp(e.vx, (ux * k + uz * side * 0.6) * sp, 0.15, dt); e.vz = damp(e.vz, (uz * k - ux * side * 0.6) * sp, 0.15, dt);
        if (near && e.atkCd <= 0) { e.atkCd = 1.3; e.atk = 0.01; strike(e.dmg); sfxAt("crabSnap", e.x, e.y + 0.5, e.z); }
        if (e.onGround && (e.bx || e.bz) && fighting) e.vy = Math.sqrt(2 * this.grav * 1.25);
        break;
      }
      case "bonebow": {
        const want = dp > 13 ? 1 : dp < 7 ? -0.6 : 0;
        e.vx = damp(e.vx, ux * sp * want, 0.12, dt); e.vz = damp(e.vz, uz * sp * want, 0.12, dt);
        if (seeYou && dp < FOE.bonebow.range && e.shotCd <= 0 && los()) { e.shotCd = 2.2 + Math.random() * 0.8; e.atk = 0.01; this.lob(e, "arrow", 24, e.dmg); sfxAt("bow", e.x, e.y + 1, e.z); }
        if (near && e.atkCd <= 0) { e.atkCd = 1.3; strike(e.dmg); }
        if (e.onGround && (e.bx || e.bz) && fighting) e.vy = Math.sqrt(2 * this.grav * 1.25);
        if (Math.random() < dt * 0.2) sfxAt("rattle", e.x, e.y + 1, e.z, { gain: 0.5 });
        break;
      }
      default: {
        // ghouls: shamble at you and claw
        const stop = near ? 0 : 1;
        e.vx = damp(e.vx, ux * sp * stop, 0.12, dt); e.vz = damp(e.vz, uz * sp * stop, 0.12, dt);
        if (e.onGround && (e.bx || e.bz) && fighting) e.vy = Math.sqrt(2 * this.grav * 1.25);
        if (near && e.atkCd <= 0) { e.atkCd = 1.1; e.atk = 0.01; strike(e.dmg); }
        if (Math.random() < dt * 0.18) sfxAt("groan", e.x, e.y + 1, e.z, { gain: 0.6, rate: 0.85 + Math.random() * 0.3 });
      }
    }
    if (e.atk > 0) { e.atk += dt * 2.2; if (e.atk >= 1) e.atk = 0; }
    e.vy -= this.grav * dt;
    this.moveBody(e, dt, base !== "slime");
    this.animate(e, dt);
    if (e.y < -12) e.alive = false;
  }
  private animate(e: Foe, dt: number) {
    const speed = Math.hypot(e.vx, e.vz);
    e.walkAmt = damp(e.walkAmt, Math.min(1, speed / 3), 0.1, dt);
    e.walk += speed * dt * 2.4 / Math.max(0.6, e.scale);
  }
  /** a brute or champion that runs into a wall smashes through it */
  private blastAhead(e: Foe) {
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    const cells: number[] = [], V = this.map.vox;
    for (let k = 1; k <= 2; k++) for (let dy = 0; dy < Math.ceil(e.h); dy++) for (const s of [-1, 0, 1]) {
      const bx = Math.floor(e.x + fx * (e.r + k * 0.6) - fz * s * 0.8), by = Math.floor(e.y + dy), bz = Math.floor(e.z + fz * (e.r + k * 0.6) + fx * s * 0.8);
      const id = V.get(bx, by, bz);
      if (!id || solidForever(id)) continue;
      if (V.damage(bx, by, bz, 99)) { this.blockBroken(bx, by, bz, id, true); cells.push(bx, by, bz); }
    }
    if (cells.length) { this.topple(cells, fx, fz); sfxAt("breakStone", e.x, e.y + 1, e.z); this.shake = Math.max(this.shake, 0.25); }
  }
  /** a ground slam: a ring of dust and stones, it knocks you up and hurts if you're close */
  private slam(e: Foe, r: number) {
    this.shake = Math.max(this.shake, 0.6);
    sfxAt("stomp", e.x, e.y, e.z, { gain: 1, far: 50 });
    this.view.debris.smoke(e.x, e.y, e.z, 8, 0.6, 1.2);
    this.view.sparks.burst(e.x, e.y + 0.2, e.z, 24, 1, 0.8, 0.4, 9, 0.16, 0.5, 4);
    const d = Math.hypot(this.p.x - e.x, this.p.z - e.z);
    if (d < r && Math.abs(this.p.y - e.y) < 2.5) { this.hurtPlayer(e.dmg * (1.2 - d / (r * 1.3)), e.x, e.z, false, e); this.p.vy = 7; }
    const core = this.coreTarget(e); if (core && Math.hypot(core.x - e.x, core.z - e.z) < r + 1) this.hurtCore(e.dmg);
  }
  /** a single shot at you, aimed where you'll be (arrows fly flat, boulders arc, orbs home in a little) */
  private lob(e: Foe, kind: Shot["kind"], speed: number, dmg: number, spread = 0) {
    const p = this.p;
    const core = this.coreTarget(e);
    const tx = core ? core.x : p.x + p.vx * 0.3, ty = (core ? core.y : p.y) + 1, tz = core ? core.z : p.z + p.vz * 0.3;
    const sx = e.x, sy = e.y + e.h * 0.75, sz = e.z;
    const dx = tx - sx, dz = tz - sz, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz) + spread;
    const grav = kind === "boulder" ? this.grav * 0.5 : kind === "arrow" ? this.grav * 0.12 : 0;
    const tt = d / speed;
    this.shots.push({ x: sx, y: sy, z: sz, vx: Math.sin(a) * speed, vy: (ty - sy) / tt + 0.5 * grav * tt, vz: Math.cos(a) * speed, kind, friendly: false, dmg, life: 4, grav, splash: kind === "boulder" ? 1.6 : 0, home: kind === "orb" ? 2.2 : 0 });
  }
  /** a fan of shots (bosses) */
  private fan(e: Foe, kind: Shot["kind"], n: number, width: number, speed: number) {
    for (let k = 0; k < n; k++) this.lob(e, kind, speed, e.dmg * 0.5, (k / Math.max(1, n - 1) - 0.5) * width * 2);
    e.atk = 0.01;
  }
  private separate() {
    const G = this.foes;
    for (let i = 0; i < G.length; i++) {
      const a = G[i]; if (!a.alive || a.kind === "bat" || a.kind === "wisp") continue;
      for (let j = i + 1; j < G.length; j++) {
        const b = G[j]; if (!b.alive || b.kind === "bat" || b.kind === "wisp") continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d > 0.001 && d < m) { const k = (m - d) * 0.5 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
    }
  }

  // ------------------------------------------------------------------ Nova's sentries
  private updateTurrets(dt: number) {
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt; t.cd -= dt; t.kick = damp(t.kick, 0, 0.05, dt);
      if (t.life <= 0) { this.view.sparks.burst(t.x, t.y + 0.6, t.z, 12, 0.6, 0.8, 1, 3, 0.1, 0.4, 2); this.turrets.splice(i, 1); continue; }
      let best: Foe | null = null, bd = 22;
      for (const e of this.foes) { if (!e.alive || e.rise < 1) continue; const d = Math.hypot(e.x - t.x, e.z - t.z); if (d < bd) { bd = d; best = e; } }
      if (!best) continue;
      const a = Math.atan2(best.x - t.x, best.z - t.z);
      t.yaw += angleTo(t.yaw, a) * Math.min(1, dt * 8);
      t.pitch = Math.atan2(best.y + best.h * 0.5 - t.y - 0.7, bd);
      if (t.cd <= 0 && Math.abs(angleTo(t.yaw, a)) < 0.2) {
        t.cd = 0.13; t.kick = 1;
        const sx = t.x + Math.sin(t.yaw) * 0.6, sy = t.y + 0.7, sz = t.z + Math.cos(t.yaw) * 0.6;
        this.view.tracers.add(sx, sy, sz, best.x, best.y + best.h * 0.5, best.z, 1, 0.9, 0.4, 0.05);
        this.view.sparks.flash(sx, sy, sz, 0.3, 1.2, 1, 0.5, 0.05);
        this.damageFoe(best, 9 * this.stats.dmg, 0, 0, "bullet", true);
        if (Math.random() < 0.3) sfxAt("turretFire", t.x, t.y, t.z);
      }
    }
  }

  // ------------------------------------------------------------------ projectiles
  private updateShots(dt: number) {
    const V = this.map.vox, p = this.p;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.home > 0 && !s.friendly) { const dx = p.x - s.x, dy = p.y + 1 - s.y, dz = p.z - s.z, l = Math.hypot(dx, dy, dz) || 1, sp = Math.hypot(s.vx, s.vy, s.vz); s.vx = damp(s.vx, (dx / l) * sp, 1 / s.home, dt); s.vy = damp(s.vy, (dy / l) * sp, 1 / s.home, dt); s.vz = damp(s.vz, (dz / l) * sp, 1 / s.home, dt); }
      s.vy -= s.grav * dt;
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, nz = s.z + s.vz * dt;
      let hit = s.life <= 0 || ny < -5;
      let e: Foe | null = null;
      if (V.solidAt(Math.floor(nx), Math.floor(ny), Math.floor(nz))) hit = true;
      if (s.friendly) { for (const g of this.foes) if (g.alive && g.rise >= 1 && Math.abs(g.x - nx) < g.r + 0.3 && Math.abs(g.z - nz) < g.r + 0.3 && ny > g.y && ny < g.y + g.h) { hit = true; e = g; break; } }
      else {
        // the shield dome stops monsters' shots
        if (p.shield > 0 && Math.hypot(p.x - nx, p.y + 1 - ny, p.z - nz) < 2.4) { this.shots.splice(i, 1); this.view.sparks.burst(nx, ny, nz, 6, 0.5, 1, 1, 3, 0.1, 0.3, 0); sfxAt("shieldHit", nx, ny, nz, { gain: 0.4 }); continue; }
        if (Math.abs(p.x - nx) < 0.55 && Math.abs(p.z - nz) < 0.55 && ny > p.y && ny < p.y + p.h) hit = true;
        const core = this.coreNow(); if (core && Math.abs(core.x - nx) < 0.9 && Math.abs(core.z - nz) < 0.9 && ny > core.y && ny < core.y + 3.2) { this.shots.splice(i, 1); this.hurtCore(s.dmg); continue; }
      }
      const col: [number, number, number] = s.kind === "rocket" ? [1, 0.6, 0.2] : s.kind === "plasma" ? [0.72, 0.55, 1] : s.kind === "orb" ? [0.75, 0.4, 1] : s.kind === "bolt" ? [0.75, 0.95, 1] : s.kind === "web" ? [0.9, 0.9, 0.85] : [0.6, 0.55, 0.5];
      if (s.kind !== "arrow" && Math.random() < 0.85) this.view.sparks.spawn(s.x, s.y, s.z, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, s.kind === "boulder" ? 0.3 : 0.16, col[0], col[1], col[2], 0.3, 2, 0);
      if (s.kind === "arrow") this.view.tracers.add(s.x, s.y, s.z, s.x - s.vx * 0.03, s.y - s.vy * 0.03, s.z - s.vz * 0.03, 0.9, 0.85, 0.7, 0.03);
      if (hit) {
        this.shots.splice(i, 1);
        if (s.kind === "rocket") this.explode(e ? e.x : nx, e ? e.y + 1 : ny, e ? e.z : nz, GUNS.rocket.splash ?? 3, s.dmg, true, true);
        else if (s.kind === "plasma") { if (e) this.damageFoe(e, s.dmg, s.vx / 46, s.vz / 46, "beam"); for (const g of this.foes) if (g.alive && g !== e && Math.hypot(g.x - nx, g.z - nz) < s.splash + g.r) this.damageFoe(g, s.dmg * 0.45, 0, 0, "beam", true); this.view.sparks.burst(nx, ny, nz, 10, col[0], col[1], col[2], 4, 0.12, 0.35, 0); if (!e) { const bx = Math.floor(nx - s.vx * 0.01), by = Math.floor(ny - s.vy * 0.01), bz = Math.floor(nz - s.vz * 0.01); const id = V.get(Math.floor(nx), Math.floor(ny), Math.floor(nz)); if (id) this.hitBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz), this.blockDmg(id, "beam") * 2, 0, 0, nx, ny, nz, true); void bx; void by; void bz; } }
        else if (s.kind === "boulder") this.explode(nx, ny, nz, s.splash, s.dmg, false, true);
        else {
          this.view.sparks.burst(nx, ny, nz, 6, col[0], col[1], col[2], 3, 0.1, 0.3, 0);
          if (Math.abs(p.x - nx) < 0.8 && Math.abs(p.z - nz) < 0.8 && ny > p.y - 0.2 && ny < p.y + p.h + 0.2) { this.hurtPlayer(s.dmg, s.x, s.z); if (s.kind === "web") { p.vx *= 0.2; p.vz *= 0.2; } }
        }
        continue;
      }
      s.x = nx; s.y = ny; s.z = nz;
    }
  }

  // ------------------------------------------------------------------ pickups
  private dropAt(kind: PickupKind, x: number, y: number, z: number) {
    const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 2.5;
    this.drops.push({ kind, x, y, z, vx: Math.cos(a) * sp, vy: 4 + Math.random() * 3, vz: Math.sin(a) * sp, t: Math.random() * 6, alive: true, settled: false, life: kind === "coin" ? 30 : 60, gun: null, cell: -1 });
  }
  private updateDrops(dt: number) {
    const p = this.p, V = this.map.vox;
    const mag = this.stats.magnet;
    let dead = 0;
    for (const d of this.drops) {
      if (!d.alive) { dead++; continue; }
      d.t += dt;
      if (d.life !== Infinity) { d.life -= dt; if (d.life <= 0) { d.alive = false; continue; } }
      const dx = p.x - d.x, dy = p.y + 0.9 - d.y, dz = p.z - d.z, dist = Math.hypot(dx, dy, dz);
      const pull = d.kind === "crate" || d.kind === "cell" ? 1.4 : mag + 1;
      if (!p.dead && this.mode === "play" && dist < pull) {
        const k = Math.min(1, dt * (dist < mag ? 9 : 3));
        d.x += dx * k; d.y += dy * k; d.z += dz * k; d.settled = true;
        if (dist < 0.95) { d.alive = false; this.collect(d); }
        continue;
      }
      if (!d.settled) {
        d.vy -= this.grav * dt;
        const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt, nz = d.z + d.vz * dt;
        if (V.solidAt(Math.floor(nx), Math.floor(ny - 0.2), Math.floor(nz)) && d.vy < 0) { d.y = Math.floor(ny - 0.2) + 1.2; d.vy = 0; d.vx = 0; d.vz = 0; d.settled = true; }
        else { if (V.solidAt(Math.floor(nx), Math.floor(d.y), Math.floor(nz))) { d.vx = 0; d.vz = 0; } else { d.x = nx; d.z = nz; } d.y = ny; }
        if (d.y < -8) d.alive = false;
      } else if (!V.solidAt(Math.floor(d.x), Math.floor(d.y - 0.75), Math.floor(d.z))) d.settled = false;
    }
    if (dead > 60) this.drops = this.drops.filter((d) => d.alive);
  }
  private collect(d: Drop) {
    const p = this.p, x = d.x, y = d.y, z = d.z;
    switch (d.kind) {
      case "coin": this.addCoins(this.plan.mods.includes("bounty") ? 2 : 1); sfx("coin", { rate: 0.95 + Math.random() * 0.15 }); this.view.sparks.burst(x, y, z, 3, 1, 0.85, 0.3, 2, 0.06, 0.25, 0); return;
      case "gem": this.addCoins(10); sfx("gem"); break;
      case "ammo": if (this.power) { this.power.ammo = Math.min(GUNS[this.power.gun].ammo! * 1.5, this.power.ammo + Math.ceil(GUNS[this.power.gun].ammo! * 0.5)); this.kitSave(); } else this.addCoins(3); sfx("ammo"); break;
      case "grenade": this.grenades = Math.min(this.stats.grenades, this.grenades + 1); sfx("grenade"); this.kitSave(); break;
      case "health": p.hp = Math.min(p.maxHp, p.hp + 35); sfx("health"); break;
      case "power": { const k: Boost = (["rage", "haste", "aegis"] as Boost[])[Math.floor(this.rng() * 3)]; this.boost = { kind: k, left: k === "aegis" ? 6 : 10 }; sfx("power"); break; }
      case "crate": {
        const g = d.gun ?? POWER_GUNS[Math.floor(this.rng() * POWER_GUNS.length)];
        this.power = { gun: g, ammo: GUNS[g].ammo! }; this.slot = 1; this.fireCd = 0.25;
        sfx("crate"); this.o.onEvent({ k: "pickup", what: "crate", name: GUNS[g].name }); this.kitSave();
        this.view.sparks.burst(x, y, z, 18, 0.5, 1, 0.5, 4, 0.12, 0.5, 0);
        this.emitHud();
        return;
      }
      case "cell": {
        if (d.cell >= 0) this.map.cells[d.cell].taken = true;
        this.cellsGot++;
        sfx("cell"); this.view.sparks.burst(x, y, z, 20, 0.5, 1, 1, 5, 0.12, 0.6, 0);
        const of = this.map.cells.filter((c) => c.zone === this.zone).length;
        this.o.onEvent({ k: "cell", n: this.cellsGot, of });
        return;
      }
    }
    this.view.sparks.burst(x, y, z, 10, 1, 1, 0.8, 4, 0.1, 0.4, 0);
    this.o.onEvent({ k: "pickup", what: d.kind });
  }
  private addCoins(n: number) { this.coins += n; this.o.onCoins(this.coins); }

  // ------------------------------------------------------------------ targets: nests, cages, the beacon, gates
  private nestAt(x: number, y: number, z: number): Nest | null {
    for (const n of this.map.nests) { if (!n.alive) continue; for (let k = 0; k < n.cells.length; k += 3) if (n.cells[k] === x && n.cells[k + 1] === y && n.cells[k + 2] === z) return n; }
    return null;
  }
  private damageNest(n: Nest, dmg: number, hx: number, hy: number, hz: number) {
    if (!n.alive) return;
    // a nest outside the zone you're working on can't be hurt yet (its gate is shut anyway)
    if (n.zone !== this.zone || !this.zoneStarted) { this.view.sparks.burst(hx, hy, hz, 3, 0.75, 0.4, 1, 3, 0.06, 0.2, 0); return; }
    n.hp -= dmg;
    this.hitMark = 0.12;
    this.view.sparks.burst(hx, hy, hz, 4, 0.75, 0.4, 1, 3, 0.08, 0.3, 2);
    if (Math.random() < 0.3) sfxAt("nestHit", hx, hy, hz, { rate: 0.9 + Math.random() * 0.2 });
    if (n.hp > 0) return;
    // it bursts: blocks gone, a purple blast, loot
    n.alive = false;
    const V = this.map.vox;
    for (let k = 0; k < n.cells.length; k += 3) V.set(n.cells[k], n.cells[k + 1], n.cells[k + 2], 0);
    this.view.sparks.burst(n.x, n.y + 1.5, n.z, 40, 0.8, 0.4, 1, 8, 0.2, 0.7, 2);
    this.view.debris.burst(n.x, n.y + 1.5, n.z, 20, 0.4, 0.2, 0.45, 6, 0.24);
    this.view.sparks.flash(n.x, n.y + 1.5, n.z, 4, 1.2, 0.6, 1.5, 0.2);
    sfxAt("nestDie", n.x, n.y, n.z, { far: 60 }); this.shake = Math.max(this.shake, 0.4); this.slow(0.5, 0.4);
    for (let k = 0; k < 6; k++) this.dropAt("coin", n.x, n.y + 1, n.z);
    if (this.rng() < 0.5) this.dropAt(this.rng() < 0.5 ? "grenade" : "health", n.x, n.y + 1, n.z);
    const left = this.map.nests.filter((q) => q.zone === this.zone && q.alive).length;
    this.o.onEvent({ k: "nest", left });
  }
  private openGate(g: RaidMap["gates"][number], quiet: boolean) {
    if (g.open) return;
    g.open = true;
    const V = this.map.vox;
    for (let z = g.z0; z <= g.z1; z++) for (let x = g.x0; x <= g.x1; x++) for (let y = g.y0; y <= g.y1; y++) {
      if (V.get(x, y, z) !== B.GATE) continue;
      V.set(x, y, z, 0);
      if (!quiet) this.view.sparks.spawn(x + 0.5, y + 0.5, z + 0.5, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.2, 0.5, 1, 1, 0.8, 1, -1);
    }
    if (!quiet) { const cx = (g.x0 + g.x1) / 2 + 0.5, cz = (g.z0 + g.z1) / 2 + 0.5; sfxAt("gateOpen", cx, g.y0 + 2, cz, { far: 80 }); this.view.sparks.flash(cx, g.y0 + 2, cz, 3, 0.6, 1.4, 1.5, 0.25); }
  }
  private openCage(c: Captive, quiet: boolean) {
    const V = this.map.vox, cx = Math.floor(c.x), cz = Math.floor(c.z);
    for (let y = Math.floor(c.y); y <= c.y + 3; y++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (V.get(cx + dx, y, cz + dz) === B.CAGE) {
      V.set(cx + dx, y, cz + dz, 0);
      if (!quiet) this.view.debris.spawn(cx + dx + 0.5, y + 0.5, cz + dz + 0.5, dx * 3, 3, dz * 3, 0.14, 0.55, 0.58, 0.65, 1.2);
    }
  }
  private updateCaptives(dt: number) {
    const p = this.p;
    for (const c of this.captives) {
      if (c.gone) continue;
      c.t += dt;
      if (!c.freed) {
        // stand next to a cage (in the zone you're working on) for a moment to break it open
        if (this.mode === "play" && !p.dead && c.zone === this.zone && this.zoneStarted && Math.hypot(c.x - p.x, c.z - p.z) < 3.2 && p.y - c.y > -2 && p.y - c.y < 4.6) {
          c.held += dt;
          if (Math.random() < dt * 8) this.view.sparks.spawn(c.x + (Math.random() - 0.5) * 2, c.y + 1 + Math.random() * 2, c.z + (Math.random() - 0.5) * 2, 0, 1, 0, 0.12, 1, 0.9, 0.5, 0.4, 1, 0);
          if (c.held >= 1.4) {
            c.freed = true; this.openCage(c, false); this.rescued++;
            sfxAt("cageOpen", c.x, c.y + 1, c.z); sfx("thanks", { delay: 0.3 });
            const of = this.captives.filter((q) => q.zone === this.zone).length, n = this.captives.filter((q) => q.zone === this.zone && q.freed).length;
            this.o.onEvent({ k: "rescued", n, of });
            // an ambush answers every rescue
            const pack = Math.round(this.plan.zones[this.zone].pack * 0.45);
            for (let k = 0; k < pack; k++) this.queue.push(this.pickKind());
          }
        } else c.held = Math.max(0, c.held - dt * 0.5);
      } else {
        // freed: runs off cheering toward the way in, then a flash of light takes them home
        const E = this.map.zones[c.zone].entry;
        const dx = E.x - c.x, dz = E.z - c.z, d = Math.hypot(dx, dz);
        if (c.t > 0.6) { c.x += (dx / (d || 1)) * dt * 4.5; c.z += (dz / (d || 1)) * dt * 4.5; c.y = this.map.vox.floorBelow(c.x, c.y + 1.5, c.z); c.walk += dt * 9; }
        if (d < 1.2 || c.t > 9) { c.gone = true; this.view.sparks.burst(c.x, c.y + 1, c.z, 24, 0.6, 1, 0.9, 5, 0.14, 0.7, -3); this.view.sparks.flash(c.x, c.y + 1, c.z, 2, 1, 1.4, 1.2, 0.2); }
      }
    }
  }
  /** the beacon of the zone you're defending, while it stands */
  private coreNow() { const z = this.map.zones[this.zone]; return this.zoneStarted && !this.zoneDone && z.obj === "defend" ? this.map.cores.find((c) => c.zone === this.zone) ?? null : null; }
  private coreTarget(e: Foe) { if (!e.toCore) return null; const c = this.coreNow(); return c ? { x: c.x, y: c.y, z: c.z } : null; }
  private coreLowT = 0;
  private hurtCore(dmg: number) {
    const c = this.coreNow(); if (!c || this.coreHp <= 0) return;
    this.coreHp -= dmg;
    this.view.sparks.burst(c.x, c.y + 1.5, c.z, 5, 0.5, 0.9, 1, 3, 0.1, 0.3, 0);
    if (Math.random() < 0.3) sfxAt("coreHit", c.x, c.y + 1, c.z);
    if (this.coreHp < this.coreMax * 0.35 && this.modeT - this.coreLowT > 6) { this.coreLowT = this.modeT; this.o.onEvent({ k: "coreLow" }); sfx("warn"); }
    if (this.coreHp <= 0) {
      // the beacon falls: its charge is lost, the monsters around it scatter, and it powers up again
      this.o.onEvent({ k: "coreLost" }); sfx("warn");
      this.explode(c.x, c.y + 1, c.z, 2.5, 0, false, false);
      for (const e of this.foes) if (e.alive && e.zone === this.zone && !e.elite) { e.alive = false; this.view.sparks.burst(e.x, e.y + 1, e.z, 8, 0.75, 0.4, 1, 3, 0.1, 0.4, 0); }
      this.timer = 0; this.coreHp = this.coreMax; this.queue = [];
    }
  }

  // ------------------------------------------------------------------ the raid: zones, targets, waves
  private zoneAt(x: number, z: number) {
    const Z = this.map.zones;
    for (let i = 0; i < Z.length; i++) if (x > Z[i].x0 && x < Z[i].x1 && z > Z[i].z0 && z < Z[i].z1) return i;
    return -1;
  }
  private alive(zone: number) { let n = 0; for (const e of this.foes) if (e.alive && e.zone === zone) n++; return n; }
  private cap() { return this.touch ? 12 : 18; }
  private raid(dt: number) {
    const p = this.p, i = this.zone, Z = this.map.zones[i], zp = this.plan.zones[i];
    if (this.zoneDone) return;
    // walking in starts the zone's target
    if (!this.zoneStarted) {
      if (this.zoneAt(p.x, p.z) === i) this.startZone();
      return;
    }
    // monsters waiting to come out (waves, ambushes, nests, the rift)
    this.spawnT -= dt;
    if (this.queue.length && this.spawnT <= 0 && this.alive(i) < this.cap()) {
      this.spawnT = 0.35 + this.rng() * 0.4;
      const k = this.queue.shift()!;
      const f = zp.obj === "rift" && this.riftOpen ? this.rise(k, i, { x: this.map.rift.x + (this.rng() - 0.5) * 6, z: this.map.rift.z - 4 }) : this.rise(k, i);
      if (f && zp.obj === "defend" && this.rng() < 0.55) f.toCore = true;
    }
    const pace = (secs: number) => (this.waveGap -= dt) <= 0 && ((this.waveGap = secs), true);
    switch (zp.obj) {
      case "purge": {
        if (!this.queue.length && this.alive(i) === 0) {
          if (this.wave >= zp.count) { this.finishZone(); return; }
          if (this.waveGap > 0) { this.waveGap -= dt; return; }
          this.wave++; this.waveGap = 3;
          const ease = i === 0 ? clamp(0.45 + this.plan.difficulty, 0.45, 1) : 1;
          for (let k = 0; k < Math.round(zp.pack * ease * (0.6 + 0.4 * this.wave / zp.count)) + this.wave; k++) this.queue.push(this.pickKind());
          if (this.plan.mods.includes("elite") && this.wave === zp.count) this.queue.push("brute");
          this.o.onEvent({ k: "wave", n: this.wave, of: zp.count }); sfx("waveStart");
        }
        break;
      }
      case "nests": {
        const left = this.map.nests.filter((q) => q.zone === i && q.alive && !q.anchor);
        if (!left.length) { this.finishZone(); return; }
        // each nest hatches a monster now and then while you're near
        for (const nst of left) {
          nst.t -= dt;
          if (nst.t <= 0 && this.alive(i) < this.cap() && Math.hypot(nst.x - p.x, nst.z - p.z) < 36) {
            nst.t = 7 - this.plan.difficulty * 3 + this.rng() * 2;
            const f = this.rise(this.pickKind(), i, { x: nst.x + (this.rng() - 0.5) * 3, z: nst.z + (this.rng() - 0.5) * 3 });
            if (f) sfxAt("spawn", nst.x, nst.y + 1, nst.z);
          }
          if (Math.random() < dt * 3) this.view.sparks.spawn(nst.x + (Math.random() - 0.5) * 2, nst.y + 3 + Math.random(), nst.z + (Math.random() - 0.5) * 2, 0, 0.8, 0, 0.12, 0.8, 0.4, 1, 0.8, 0.5, -0.3);
        }
        break;
      }
      case "defend": {
        const c = this.coreNow(); if (!c) { this.finishZone(); return; }
        this.timer += dt;
        if (Math.random() < dt * 4) this.view.sparks.spawn(c.x + (Math.random() - 0.5) * 0.6, c.y + 1 + Math.random() * 2, c.z + (Math.random() - 0.5) * 0.6, 0, 2, 0, 0.12, 0.5, 0.95, 1, 0.6, 0.5, -1);
        if (this.timer >= zp.count) { sfx("coreDone"); this.view.sparks.flash(c.x, c.y + 2, c.z, 6, 0.8, 1.4, 1.6, 0.4); this.finishZone(); return; }
        if (pace(2.6 - this.plan.difficulty * 1.1) && this.queue.length < 6) for (let k = 0; k < 2; k++) this.queue.push(this.pickKind());
        if (Math.floor(this.timer) % 15 === 0 && Math.floor(this.timer - dt) % 15 !== 0) sfx("coreCharge");
        break;
      }
      case "rescue": {
        const mine = this.captives.filter((q) => q.zone === i);
        if (mine.every((q) => q.freed)) { this.finishZone(); return; }
        if (pace(6 - this.plan.difficulty * 2) && this.alive(i) < this.cap() - 4) this.queue.push(this.pickKind());
        break;
      }
      case "relics": {
        const mine = this.map.cells.filter((q) => q.zone === i);
        if (mine.every((q) => q.taken)) { this.finishZone(); return; }
        if (pace(6.5 - this.plan.difficulty * 2) && this.alive(i) < this.cap() - 4) this.queue.push(this.pickKind());
        break;
      }
      case "elite": {
        if (this.champions.length && this.champions.every((e) => !e.alive) && !this.queue.length) { this.finishZone(); return; }
        break;
      }
      case "hold": {
        const R = this.map.rings.find((q) => q.zone === i); if (!R) { this.finishZone(); return; }
        const inside = Math.hypot(p.x - R.x, p.z - R.z) < R.r && Math.abs(p.y - R.y) < 3 && !p.dead;
        let contested = false; for (const e of this.foes) if (e.alive && e.zone === i && Math.hypot(e.x - R.x, e.z - R.z) < R.r) { contested = true; break; }
        if (inside) { this.ringP += dt / zp.count * (contested ? 0.4 : 1); if (Math.floor(this.ringP * 20) !== Math.floor((this.ringP - dt / zp.count) * 20)) sfx("ringTick", { rate: 0.8 + this.ringP * 0.6 }); }
        else this.ringP = Math.max(0, this.ringP - dt / zp.count * 0.25);
        if (Math.random() < dt * 6) { const a = Math.random() * Math.PI * 2; this.view.sparks.spawn(R.x + Math.cos(a) * R.r, R.y + 0.2, R.z + Math.sin(a) * R.r, 0, 1.2, 0, 0.12, inside ? 0.4 : 1, inside ? 1 : 0.8, inside ? 0.6 : 0.3, 0.6, 0.5, -0.5); }
        if (this.ringP >= 1) { sfx("ringCapture"); this.finishZone(); return; }
        if (pace(2.8 - this.plan.difficulty * 1.1) && this.queue.length < 6) this.queue.push(this.pickKind(), this.pickKind());
        break;
      }
      case "rift": {
        const left = this.map.nests.filter((q) => q.zone === i && q.alive && q.anchor);
        if (!left.length && this.riftOpen) { this.sealRift(); return; }
        if (pace(3.2 - this.plan.difficulty * 1.2) && this.queue.length < 8) for (let k = 0; k < 2; k++) this.queue.push(this.pickKind());
        if (Math.random() < dt * 0.5) sfxAt("riftPulse", this.map.rift.x, this.map.rift.y + 5, this.map.rift.z, { far: 70, gain: 0.6 });
        break;
      }
      case "boss": {
        if (this.bossFoe && !this.bossFoe.alive && this.riftOpen && !this.cine) { this.sealRift(); return; }
        if (this.bossFoe && this.bossFoe.alive && pace(9 - this.plan.difficulty * 3) && this.alive(i) < 6) this.queue.push(this.pickKind());
        break;
      }
    }
    void Z;
  }
  /** you walk into the zone: its target begins */
  private startZone() {
    const i = this.zone, Z = this.map.zones[i], zp = this.plan.zones[i];
    this.zoneStarted = true; this.wave = 0; this.waveGap = 1.2; this.queue = []; this.timer = 0; this.ringP = 0; this.cellsGot = 0; this.champions = [];
    const text = this.objText();
    this.o.onEvent({ k: "zone", i, name: Z.name, obj: zp.obj, text });
    switch (zp.obj) {
      case "defend": this.coreMax = Math.round(700 * (1 + this.plan.difficulty)); this.coreHp = this.coreMax; for (let k = 0; k < 4; k++) this.queue.push(this.pickKind()); break;
      case "rescue": case "relics": for (let k = 0; k < Math.round(zp.pack * 0.7); k++) this.queue.push(this.pickKind()); break;
      case "nests": for (let k = 0; k < 4; k++) this.queue.push(this.pickKind()); break;
      case "hold": for (let k = 0; k < 5; k++) this.queue.push(this.pickKind()); break;
      case "elite": {
        // the champions climb out at the middle of the zone, with an escort; the camera takes a look
        for (let c = 0; c < zp.count; c++) {
          const kinds = this.plan.foes.map((f) => f.kind);
          const k = kinds[(c + this.plan.n) % kinds.length];
          const f = this.spawnFoe(k === "bat" || k === "wisp" ? "ghoul" : k, Z.cx + (c - (zp.count - 1) / 2) * 5, Z.cz, i, { elite: true });
          if (f) { this.champions.push(f); this.view.sparks.burst(f.x, f.y + 1, f.z, 30, 1, 0.6, 0.3, 6, 0.2, 0.7, -2); }
        }
        for (let k = 0; k < Math.round(zp.pack * 0.6); k++) this.queue.push(this.pickKind());
        const f0 = this.champions[0];
        if (f0) { sfx("eliteRoar"); this.o.onEvent({ k: "champion", name: f0.name }); this.cinematic("champion", f0.x, f0.y + f0.h * 0.6, f0.z, 2.2); }
        break;
      }
      case "rift": for (let k = 0; k < 6; k++) this.queue.push(this.pickKind()); break;
      case "boss": {
        const b = this.plan.boss!;
        const R = this.map.rift;
        const f = this.spawnFoe(BOSS_KIND[b.base], R.x, R.z - 7, i, { boss: b.base });
        if (f) { f.rise = 0; this.bossFoe = f; sfx("bossRoar"); this.o.onEvent({ k: "boss", name: b.name }); this.cinematic("boss", f.x, f.y + f.h * 0.6, f.z, 3.2); this.view.sparks.burst(f.x, f.y + 2, f.z, 60, 1, 0.4, 1, 10, 0.3, 1, -2); }
        break;
      }
      default: break;
    }
    this.aimBeam();
    this.emitHud();
  }
  /** the zone's target is done: its gate opens, rewards spill out, a perk card is picked */
  private finishZone() {
    const i = this.zone, Z = this.map.zones[i];
    this.zoneDone = true; this.queue = [];
    const last = i === this.map.zones.length - 1;
    sfx("zoneClear");
    this.o.onEvent({ k: "zoneDone", i, name: Z.name, last });
    // everything left in the zone flees back into the ground
    for (const e of this.foes) if (e.alive && e.zone === i && !e.boss) { e.alive = false; this.view.sparks.burst(e.x, e.y + 1, e.z, 8, 0.75, 0.4, 1, 3, 0.1, 0.4, 0); }
    for (let k = 0; k < 8; k++) this.dropAt("coin", this.p.x, this.p.y + 2, this.p.z);
    if (last) return;
    for (const g of this.map.gates) if (g.from === i) this.openGate(g, false);
    this.p.hp = Math.min(this.p.maxHp, this.p.hp + this.p.maxHp * 0.3);
    this.slow(0.35, 0.9);
    this.zone = i + 1; this.zoneStarted = false; this.zoneDone = false;
    this.offerCards();
    this.aimBeam();
    this.saveDirty = true; this.saveT = 0;
    this.emitHud();
  }
  private offerCards() {
    const pool = PERKS.filter((q) => (this.perks[q.id] ?? 0) < q.max);
    const pick: PerkId[] = [];
    for (let t = 0; t < 40 && pick.length < 3 && pool.length; t++) {
      const roll = this.rng();
      const rar = roll < 0.12 + this.plan.difficulty * 0.1 ? 2 : roll < 0.45 ? 1 : 0;
      const list = pool.filter((q) => q.rarity === rar && !pick.includes(q.id));
      const from = list.length ? list : pool.filter((q) => !pick.includes(q.id));
      if (!from.length) break;
      pick.push(from[Math.floor(this.rng() * from.length)].id);
    }
    if (!pick.length) return;
    this.cards = pick; this.cardT = 14;
    this.slowTarget = 0.12; this.slowT = 999;
    this.firing = false;
    sfx("card");
    this.o.onEvent({ k: "cards", ids: pick });
  }
  /** the rift's anchors are down (or its boss): it collapses in on itself — the raid is won */
  private sealRift() {
    this.riftOpen = false;
    const R = this.map.rift, V = this.map.vox;
    this.o.onEvent({ k: "riftSeal" });
    sfx("riftSeal");
    for (let k = 0; k < R.cells.length; k += 3) V.set(R.cells[k], R.cells[k + 1], R.cells[k + 2], 0);
    for (const e of this.foes) if (e.alive) { e.alive = false; this.view.sparks.burst(e.x, e.y + 1, e.z, 8, 0.75, 0.4, 1, 3, 0.1, 0.4, 0); }
    this.queue = [];
    this.view.sparks.flash(R.x, R.y + 6, R.z, 10, 1.4, 0.8, 1.6, 0.6);
    for (let k = 0; k < 3; k++) this.booms.push({ x: R.x + (k - 1) * 3, y: R.y + 4 + k * 2, z: R.z, t: 0.4 + k * 0.35, r: 3.2, dmg: 0, friendly: true, blast: true });
    for (let k = 0; k < (this.view.phone ? 24 : 40); k++) this.dropAt(k % 5 ? "coin" : "gem", R.x, R.y + 3, R.z - 2);
    this.cinematic("rift", R.x, R.y + 5, R.z, 3.4, () => this.win());
  }
  private win() {
    this.zoneDone = true;
    this.mode = "clear"; this.modeT = 0; this.firing = false;
    if (this.pointerLocked) document.exitPointerLock?.();
    sfx("clear");
    const bonus = 60 + Math.floor(this.stage / 3) + (this.plan.boss ? 120 : 0) + (this.plan.finale ? 300 : 0);
    this.addCoins(bonus);
    const worldDone = !this.plan.remix && this.plan.local === STAGES_PER_WORLD;
    this.o.onEvent({ k: "clear", stats: { stage: this.stage, kills: this.kills, rescued: this.rescued, coins: this.coins - this.coinsAtStart, time: this.stageTime, zones: this.map.zones.length, bonus, worldDone, boss: this.plan.boss?.name ?? null } });
  }
  private slow(scale: number, secs: number) { this.slowTarget = scale; this.slowT = secs; }
  private cinematic(kind: "champion" | "boss" | "zone" | "rift", x: number, y: number, z: number, dur: number, then: () => void = () => {}) {
    this.cine = { kind, focus: new THREE.Vector3(x, y, z), t: 0, dur, then };
    this.mode = "cine"; this.modeT = 0; this.firing = false;
    if (kind !== "rift") this.slow(0.35, dur * 0.8);
  }
  /** the light pillar: over the next gate, or the target */
  private aimBeam() {
    const M = this.map, i = this.zone, Z = M.zones[i], zp = this.plan.zones[i];
    let x = Z.cx, y = 14, z = Z.cz, col = "#7CF5FF";
    if (!this.zoneStarted) { x = Z.entry.x; z = Z.entry.z; col = "#3EE08F"; }
    else if (zp.obj === "rift" || zp.obj === "boss") { x = M.rift.x; z = M.rift.z; col = "#FF5CE1"; }
    else if (zp.obj === "defend") { const c = M.cores.find((q) => q.zone === i); if (c) { x = c.x; z = c.z; } col = "#7CF5FF"; }
    else if (zp.obj === "hold") { const r = M.rings.find((q) => q.zone === i); if (r) { x = r.x; z = r.z; } col = "#FFD23F"; }
    y = M.vox.top(Math.floor(x), Math.floor(z));
    this.view.moveBeam(x, y, z, col);
    this.view.setBeam(this.mode !== "attract");
  }
  /** what the zone's target says right now */
  private objText() {
    const i = this.zone, zp = this.plan.zones[i];
    switch (zp.obj) {
      case "purge": return this.wave ? `Wave ${this.wave} of ${zp.count}` : `Purge ${zp.count} waves`;
      case "nests": return `Destroy the nests`;
      case "defend": return `Defend the beacon`;
      case "rescue": return `Free the captives`;
      case "relics": return `Find the power cells`;
      case "elite": return zp.count > 1 ? `Defeat ${zp.count} champions` : `Defeat the champion`;
      case "hold": return `Capture the ring`;
      case "rift": return `Break the rift's anchors`;
      case "boss": return `Slay ${this.plan.boss?.name ?? "the boss"}`;
    }
  }
  private objState(): { count: string; progress: number } {
    const i = this.zone, zp = this.plan.zones[i];
    switch (zp.obj) {
      case "purge": return { count: `${Math.min(this.wave, zp.count)}/${zp.count}`, progress: this.wave ? (this.wave - 1 + (this.queue.length + this.alive(i) === 0 ? 1 : 0)) / zp.count : 0 };
      case "nests": { const all = this.map.nests.filter((q) => q.zone === i && !q.anchor), d = all.filter((q) => !q.alive).length; return { count: `${d}/${all.length}`, progress: d / Math.max(1, all.length) }; }
      case "defend": return { count: `${Math.floor(Math.min(1, this.timer / zp.count) * 100)}%`, progress: this.timer / zp.count };
      case "rescue": { const all = this.captives.filter((q) => q.zone === i), d = all.filter((q) => q.freed).length; return { count: `${d}/${all.length}`, progress: d / Math.max(1, all.length) }; }
      case "relics": { const all = this.map.cells.filter((q) => q.zone === i), d = all.filter((q) => q.taken).length; return { count: `${d}/${all.length}`, progress: d / Math.max(1, all.length) }; }
      case "elite": { const d = this.champions.filter((e) => !e.alive).length; return { count: `${d}/${zp.count}`, progress: d / zp.count }; }
      case "hold": return { count: `${Math.floor(this.ringP * 100)}%`, progress: this.ringP };
      case "rift": { const all = this.map.nests.filter((q) => q.zone === i && q.anchor), d = all.filter((q) => !q.alive).length; return { count: `${d}/${all.length}`, progress: d / Math.max(1, all.length) }; }
      case "boss": return { count: this.bossFoe ? `${Math.ceil((this.bossFoe.hp / this.bossFoe.maxHp) * 100)}%` : "", progress: this.bossFoe ? 1 - this.bossFoe.hp / this.bossFoe.maxHp : 0 };
    }
  }

  /** intro → play; cinematics; clear → travel → the next raid; down → back at the zone's gate */
  private flow(rawDt: number) {
    const t = this.modeT;
    if (this.cards) { this.cardT -= rawDt; if (this.cardT <= 0) this.pickCard(0); }
    if (this.mode === "intro" && t > 4.8) {
      this.mode = "play"; this.modeT = 0;
      this.o.onEvent({ k: "go" }); sfx("go");
      if (this.plan.mods.length) this.o.onEvent({ k: "hint", text: this.plan.mods.map((m) => MOD_LABEL[m]).join(" · ") });
      this.aimBeam();
    }
    if (this.mode === "cine" && this.cine) {
      this.cine.t += rawDt;
      if (this.cine.t >= this.cine.dur) { const then = this.cine.then; const k = this.cine.kind; this.cine = null; if (k !== "rift") { this.mode = "play"; this.modeT = 0; } then(); }
    }
    if (this.mode === "clear" && t > 3.8) { this.mode = "travel"; this.modeT = 0; sfx("whoosh"); }
    if (this.mode === "travel" && t > 1.1) this.load(this.stage + 1, "intro", null, true);
    if (this.mode === "down" && t > 2.6) {
      // back up at the gate of the zone you're in, at full health; the zone's monsters back off and its target eases
      const p = this.p, i = this.zone;
      const E = i > 0 || this.zoneAt(p.x, p.z) === 0 ? this.map.zones[i].entry : this.map.spawn;
      Object.assign(p, { x: E.x, y: this.map.vox.top(Math.floor(E.x), Math.floor(E.z)) + 0.01, z: E.z, vx: 0, vy: 0, vz: 0, hp: p.maxHp, dead: false, inv: 2.5 });
      for (const e of this.foes) if (e.alive && !e.boss && !e.elite && Math.hypot(e.x - p.x, e.z - p.z) < 14) { e.alive = false; this.view.sparks.burst(e.x, e.y + 1, e.z, 6, 0.75, 0.4, 1, 3, 0.1, 0.4, 0); }
      if (this.bossFoe?.alive) this.bossFoe.hp = Math.min(this.bossFoe.maxHp, this.bossFoe.hp + this.bossFoe.maxHp * 0.12);
      for (const c of this.champions) if (c.alive) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.15);
      this.ringP *= 0.75; this.timer *= 0.8;
      this.mode = "play"; this.modeT = 0;
      this.camYaw = Math.atan2(this.map.zones[i].cx - E.x, this.map.zones[i].cz - E.z);
      sfx("revive");
    }
  }
  private hintT = -9;
  private hint(text: string) {
    if (!text || this.modeT - this.hintT < 4) return;
    this.hintT = this.modeT;
    this.o.onEvent({ k: "hint", text });
  }

  // ------------------------------------------------------------------ the camera
  private placeCameraNow() { this.cameraPose(this.camPos, this.camLook); this.view.camera.position.copy(this.camPos); this.view.camera.lookAt(this.camLook); }
  private cameraPose(pos: THREE.Vector3, look: THREE.Vector3) {
    const p = this.p, yaw = this.camYaw, pitch = this.camPitch;
    const { w, h } = this.view.size;
    const portrait = h > w;
    const dist = (portrait ? 4.8 : 4.1) * (this.heroId === "brick" ? 1.1 : 1), sh = portrait ? 0.5 : 0.85;
    const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const px = p.x + rx * sh, py = p.y + 1.55 + p.stepY, pz = p.z + rz * sh;
    let d = dist;
    const bx = -dx, by = -dy + 0.12, bz = -dz, bl = Math.hypot(bx, by, bz);
    if (this.map.vox.raycast(px, py, pz, bx / bl, by / bl, bz / bl, dist + 0.3, HIT)) d = Math.max(0.6, HIT.t - 0.35);
    this.camDist = d;
    pos.set(px - dx * d, py - dy * d + 0.12 * (d / dist) + 0.15, pz - dz * d);
    look.set(pos.x + dx, pos.y + dy, pos.z + dz);
  }
  /** art and checks: a fixed camera (position, then the point it looks at) */
  photoCam: [number, number, number, number, number, number] | null = null;
  /** art: more raiders standing around (each in their own look, holding their gun) */
  squad: { id: HeroId; x: number; y: number; z: number; yaw: number; aim: number; walk: number }[] | null = null;
  private squadRigs = new Map<HeroId, { rig: RigBatch; pose: Pose }>();
  private updateCamera(dt: number) {
    const cam = this.view.camera, A = this.map, t = this.modeT;
    if (this.photoCam) { const c = this.photoCam; cam.position.set(c[0], c[1], c[2]); cam.lookAt(c[3], c[4], c[5]); return; }
    const cx = A.center.x, cz = A.center.z, S = A.size;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    switch (this.mode) {
      case "attract": {
        const a = this.view.t * 0.04 + 0.6, r = S * 0.55;
        this.camPos.set(cx + Math.sin(a) * r, 32 + S * 0.12, cz + Math.cos(a) * r);
        this.camLook.set(cx, 14, cz);
        cam.position.lerp(this.camPos, Math.min(1, dt * 2));
        cam.lookAt(this.camLook);
        return;
      }
      case "intro": {
        // a long sweep from the rift at the back of the map, over the zones, down behind the raider
        const dur = 4.8, k = smooth(Math.min(1, t / dur));
        this.cameraPose(_v, _v2);
        const R = A.rift;
        const a = lerp(Math.PI * 0.85, 0, k), r = lerp(S * 0.5, 8, k), hgt = lerp(30 + S * 0.2, 18, k);
        const ox = cx + Math.sin(a) * r * 0.7, oz = lerp(R.z - 8, this.p.z - 10, k) - Math.cos(a) * r * 0.4, oy = hgt;
        const lx = lerp(R.x, this.p.x, k), ly = lerp(R.y + 6, this.p.y + 1, k), lz = lerp(R.z, this.p.z + 4, k);
        const blend = smooth(clamp((k - 0.62) / 0.38, 0, 1));
        cam.position.set(lerp(ox, _v.x, blend), lerp(oy, _v.y, blend), lerp(oz, _v.z, blend));
        this.camLook.set(lerp(lx, _v2.x, blend), lerp(ly, _v2.y, blend), lerp(lz, _v2.z, blend));
        cam.lookAt(this.camLook);
        this.camPos.copy(cam.position);
        return;
      }
      case "cine": {
        // a slow orbit around what just showed up (or the rift collapsing), then back to you
        const c = this.cine; if (!c) return;
        const k = c.t / c.dur, f = c.focus;
        const big = c.kind === "boss" || c.kind === "rift";
        const a = Math.atan2(this.p.x - f.x, this.p.z - f.z) + (k - 0.5) * 1.2, r = big ? 13 - k * 3 : 8 - k * 2;
        _v.set(f.x + Math.sin(a) * r, f.y + (big ? 4 : 2.5) + k * 1.5, f.z + Math.cos(a) * r);
        cam.position.lerp(_v, Math.min(1, dt * (c.t < 0.2 ? 8 : 3)));
        cam.lookAt(f);
        return;
      }
      case "clear": {
        const a = this.camYaw + 0.45 + t * 0.55;
        _v.set(this.p.x + Math.sin(a) * 3.8, this.p.y + 1.6, this.p.z + Math.cos(a) * 3.8);
        cam.position.lerp(_v, Math.min(1, dt * 4));
        _v2.set(this.p.x, this.p.y + 1.25, this.p.z);
        cam.lookAt(_v2);
        return;
      }
      case "travel": {
        _v.set(cam.position.x, cam.position.y + dt * (14 + t * 40), cam.position.z);
        cam.position.copy(_v);
        _v2.set(this.p.x, this.p.y, this.p.z);
        cam.lookAt(_v2);
        return;
      }
      case "down": {
        _v.set(this.p.x + Math.sin(this.camYaw + Math.PI) * 6, this.p.y + 4 + t * 2, this.p.z + Math.cos(this.camYaw + Math.PI) * 6);
        cam.position.lerp(_v, Math.min(1, dt * 2));
        _v2.set(this.p.x, this.p.y + 0.5, this.p.z);
        cam.lookAt(_v2);
        return;
      }
      default: {
        this.cameraPose(this.camPos, this.camLook);
        cam.position.copy(this.camPos);
        if (this.shake > 0) { const s = this.shake * this.shake * 0.25; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s; }
        cam.lookAt(this.camLook);
      }
    }
  }

  // ------------------------------------------------------------------ drawing actors
  private drawActors() {
    const v = this.view;
    for (const b of this.batches.values()) b.begin();
    v.beginShadows();
    const t = v.t;
    if (this.heroRig) {
      this.heroRig.begin();
      const p = this.p, hp = this.heroPose;
      // a wall right behind pulls the camera in close: then the raider steps out of the picture (the view stays clear)
      const near = this.mode === "play" && !this.photoCam;
      if (!near || this.camDist > 2.1) this.heroHidden = false;
      else if (this.camDist < 1.7) this.heroHidden = true;
      if (!p.dead) {
        hp.x = p.x; hp.y = p.y; hp.z = p.z; hp.yaw = p.yaw; hp.scale = 1; hp.bob = 0; hp.squash = 1;
        const cheer = this.mode === "clear" ? 1 : 0;
        const aim = (this.mode === "play" || this.mode === "intro" || this.mode === "cine") ? this.camPitch + p.recoil * 0.25 : this.mode === "attract" ? -0.3 : null;
        const gun = this.gunNow;
        poseHuman(hp, this.heroId, p.walk, p.walkAmt, cheer ? null : aim, p.throwT, cheer, t, false, gun === "smg");
        showGun(hp, this.heroId, gun as GunPart);
        const f = p.hurt > 0 ? 1 + p.hurt * 4 : 1;
        hp.r = f * (p.hurt > 0 ? 1.4 : 1); hp.g = f * (p.hurt > 0 ? 0.6 : 1); hp.b = f * (p.hurt > 0 ? 0.6 : 1);
        if (this.boost) { const s = 1.15 + Math.sin(t * 10) * 0.15; if (this.boost.kind === "rage") { hp.r *= s * 1.1; } else if (this.boost.kind === "haste") { hp.g *= s; hp.r *= s; } else { hp.b *= s * 1.2; hp.g *= s; } }
        if (p.inv > 0.3 && Math.floor(t * 18) % 2 === 0 && this.mode === "play") hp.r = hp.g = hp.b = 2.2;
        if (!this.heroHidden) this.heroRig.push(hp);
        v.shadow(p.x, this.map.vox.floorBelow(p.x, p.y + 0.5, p.z), p.z, 0.45);
      }
      this.heroRig.end();
    }
    if (this.squad) for (const m of this.squad) {
      let s = this.squadRigs.get(m.id);
      if (!s) { s = { rig: new RigBatch(m.id, heroOf(m.id).look, "#000000", 1, 7), pose: newPose(m.id) }; s.rig.addTo(v.scene); this.squadRigs.set(m.id, s); }
      const P = s.pose; s.rig.begin();
      P.x = m.x; P.y = m.y; P.z = m.z; P.yaw = m.yaw; P.scale = 1; P.bob = 0; P.squash = 1; P.r = P.g = P.b = 1;
      poseHuman(P, m.id, m.walk, m.walk ? 1 : 0, m.aim, 0, 0, t, false, heroOf(m.id).gun === "smg");
      showGun(P, m.id, heroOf(m.id).gun as GunPart);
      s.rig.push(P); s.rig.end();
      v.shadow(m.x, m.y, m.z, 0.45);
    }
    // the shield dome
    this.dome.visible = this.p.shield > 0 && !this.p.dead;
    if (this.dome.visible) { this.dome.position.set(this.p.x, this.p.y + 1, this.p.z); this.dome.rotation.y = t * 0.6; this.domeMat.opacity = 0.12 + Math.sin(t * 6) * 0.05 + (this.p.shield < 1.5 ? Math.abs(Math.sin(t * 14)) * 0.1 : 0); }
    for (const e of this.foes) {
      if (!e.alive) continue;
      const b = this.batches.get(e.rig); if (!b) continue;
      const P = e.pose;
      const rise = smooth(e.rise);
      P.x = e.x; P.y = e.y - (1 - rise) * e.h; P.z = e.z; P.yaw = e.yaw; P.scale = e.scale * (0.4 + 0.6 * rise); P.bob = 0; P.squash = 1;
      const base = e.boss ? BOSS_KIND[e.boss] : e.kind;
      if (base === "bat") poseBat(P, e.rig, e.t);
      else if (base === "slime") poseSlime(P, e.onGround ? 0 : clamp(0.5 - e.vy / 20, 0, 1), e.t);
      else if (base === "spider") poseSpider(P, e.rig, e.walk, e.walkAmt, e.charge > 0 ? 1 : 0);
      else if (base === "boomcap") poseBoomcap(P, e.walk, e.walkAmt, e.fuse > 0 ? 1 - e.fuse / 1.1 : 0, t);
      else if (base === "wisp") poseWisp(P, e.t, e.atk > 0 ? Math.sin(e.atk * Math.PI) : 0);
      else if (base === "crab") poseCrab(P, e.walk, e.walkAmt, e.atk > 0 ? Math.sin(e.atk * Math.PI) : 0, t);
      else poseHuman(P, e.rig, e.walk, e.walkAmt, base === "bonebow" && e.atk > 0 ? 0 : null, base === "bonebow" ? 0 : e.atk, 0, t, base === "ghoul");
      const fl = e.flash > 0 ? 3.2 : e.freeze > 0 ? 1.4 : 1;
      P.r = fl * (e.freeze > 0 ? 0.7 : e.burn > 0 ? 1.3 : 1); P.g = fl * (e.burn > 0 ? 0.8 : 1); P.b = fl * (e.freeze > 0 ? 1.6 : e.burn > 0 ? 0.6 : 1);
      if (e.elite) { const s = 1.1 + Math.sin(t * 5) * 0.1; P.r *= s; P.g *= s * 0.9; }
      b.push(P);
      if (base !== "bat" && base !== "wisp") v.shadow(e.x, e.y, e.z, e.r * 1.2 * rise);
      else v.shadow(e.x, this.map.vox.floorBelow(e.x, e.y, e.z), e.z, 0.3 * e.scale);
    }
    for (const b of this.batches.values()) b.end();
    // the sentries
    if (this.turretRig) {
      this.turretRig.begin();
      for (const tu of this.turrets) { const P = tu.pose; P.x = tu.x; P.y = tu.y; P.z = tu.z; P.yaw = 0; P.scale = 1; P.r = P.g = P.b = 1; poseTurret(P, tu.yaw, tu.pitch, tu.kick); this.turretRig.push(P); v.shadow(tu.x, tu.y, tu.z, 0.4); }
      this.turretRig.end();
    }
    // the captives: waiting in their cages (waving), then running off
    if (this.captiveRig) {
      this.captiveRig.begin();
      for (const c of this.captives) {
        if (c.gone) continue;
        const P = c.pose; P.x = c.x; P.y = c.y; P.z = c.z; P.scale = 1; P.squash = 1; P.bob = 0; P.r = P.g = P.b = 1;
        if (c.freed) { P.yaw = Math.atan2(this.map.zones[c.zone].entry.x - c.x, this.map.zones[c.zone].entry.z - c.z); poseHuman(P, "captive", c.walk, 1, null, 0, c.t < 0.6 ? 1 : 0, t); }
        else { P.yaw = Math.atan2(this.p.x - c.x, this.p.z - c.z); poseHuman(P, "captive", 0, 0, null, 0, Math.sin(c.t * 2) > 0.3 ? 1 : 0, t); }
        this.captiveRig.push(P);
      }
      this.captiveRig.end();
    }
    v.endShadows();
    // live grenades are drawn as spinning grenade pickups
    let n = 0;
    for (const g of this.grenadesLive) { if (n >= this.grenadeDraw.length) break; const d = this.grenadeDraw[n++]; d.x = g.x; d.y = g.y - 0.15; d.z = g.z; d.t = g.spin; d.alive = true; }
    for (let i = n; i < this.grenadeDraw.length; i++) this.grenadeDraw[i].alive = false;
  }
  private grenadeDraw = Array.from({ length: 10 }, () => ({ kind: "grenade" as PickupKind, x: 0, y: 0, z: 0, t: 0, alive: false }));

  // ------------------------------------------------------------------ the overlay: crosshair, damage numbers, target markers, radar
  private drawOverlay(dt: number) {
    const c = this.ovx, W = this.ov.width, H = this.ov.height;
    c.clearRect(0, 0, W, H);
    this.hitMark -= dt; this.dmgT -= dt;
    if (this.mode !== "play") return;
    const p = this.p;
    const hpLow = p.hp / p.maxHp < 0.3 ? 0.25 + Math.sin(this.view.t * 5) * 0.1 : 0;
    const red = Math.max(hpLow, p.hurt > 0 ? p.hurt * 1.6 : 0);
    if (red > 0 && this.vignette) { c.globalAlpha = Math.min(1, red); c.drawImage(this.vignette, 0, 0); c.globalAlpha = 1; }
    const cx = W / 2, cy = H / 2;
    if (this.dmgT > 0) {
      const a = this.dmgDir - this.camYaw;
      c.save(); c.translate(cx, cy); c.rotate(-a + Math.PI);
      c.globalAlpha = Math.min(1, this.dmgT * 1.5);
      c.fillStyle = "#FF3B4E";
      c.beginPath(); c.moveTo(-18, -78); c.lineTo(18, -78); c.lineTo(0, -98); c.closePath(); c.fill();
      c.restore(); c.globalAlpha = 1;
    }
    const proj = (x: number, y: number, z: number) => { _v.set(x, y, z).project(this.view.camera); return { sx: (_v.x * 0.5 + 0.5) * W, sy: (-_v.y * 0.5 + 0.5) * H, behind: _v.z > 1 }; };
    c.textAlign = "center";
    const label = (sx: number, sy: number, txt: string, col = "#fff") => { c.font = "800 11px system-ui, sans-serif"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.65)"; c.strokeText(txt, sx, sy); c.fillStyle = col; c.fillText(txt, sx, sy); };
    const bar = (sx: number, sy: number, w: number, k: number, col: string) => { c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(sx - w / 2 - 1, sy - 1, w + 2, 6); c.fillStyle = col; c.fillRect(sx - w / 2, sy, w * clamp(k, 0, 1), 4); };
    // markers on screen (clamped to the edges when off screen): the zone's targets, or the gate to go through
    const mark = (x: number, y: number, z: number, col: string, shape: "diamond" | "ring" | "pin", txt: string, k = -1) => {
      const q = proj(x, y, z);
      const m = 34, off = q.behind || q.sx < m || q.sx > W - m || q.sy < m + 70 || q.sy > H - m - 120;
      let sx = q.sx, sy = q.sy;
      if (q.behind) { sx = W - sx; sy = H - m - 120; }
      sx = clamp(sx, m, W - m); sy = clamp(sy, m + 70, H - m - 120);
      const pulse = 1 + Math.sin(this.view.t * 6) * 0.12;
      c.fillStyle = col; c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 2.5;
      if (shape === "diamond") { const s = 8 * pulse; c.beginPath(); c.moveTo(sx, sy - s); c.lineTo(sx + s, sy); c.lineTo(sx, sy + s); c.lineTo(sx - s, sy); c.closePath(); c.stroke(); c.fill(); }
      else if (shape === "ring") { c.lineWidth = 3; c.strokeStyle = col; c.beginPath(); c.arc(sx, sy, 9 * pulse, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(sx, sy, 3, 0, Math.PI * 2); c.fill(); }
      else { c.beginPath(); c.arc(sx, sy - 6, 7 * pulse, 0, Math.PI * 2); c.stroke(); c.fill(); c.beginPath(); c.moveTo(sx - 5, sy - 2); c.lineTo(sx + 5, sy - 2); c.lineTo(sx, sy + 7); c.closePath(); c.fill(); }
      if (txt) label(sx, sy + 22, txt);
      if (k >= 0 && !off) bar(sx, sy + 28, 34, k, col);
    };
    const zi = this.zone, zp = this.plan.zones[zi];
    if (!this.zoneStarted && !this.cards) {
      const E = this.map.zones[zi].entry; const d = Math.round(Math.hypot(E.x - p.x, E.z - p.z));
      if (this.zoneAt(p.x, p.z) !== zi) mark(E.x, this.map.vox.top(Math.floor(E.x), Math.floor(E.z)) + 1.5, E.z, "#3EE08F", "pin", `${this.map.zones[zi].name} · ${d} m`);
    } else if (this.zoneStarted && !this.zoneDone) {
      if (zp.obj === "nests" || zp.obj === "rift") for (const n of this.map.nests) { if (!n.alive || n.zone !== zi) continue; mark(n.x, n.y + (n.anchor ? 6 : 4), n.z, "#C86BFF", "diamond", `${Math.round(Math.hypot(n.x - p.x, n.z - p.z))} m`, n.hp / n.maxHp); }
      if (zp.obj === "rescue") for (const q of this.captives) { if (q.freed || q.zone !== zi) continue; mark(q.x, q.y + 4.2, q.z, "#5AB8FF", "pin", q.held > 0 ? "Freeing…" : `${Math.round(Math.hypot(q.x - p.x, q.z - p.z))} m`, q.held > 0 ? q.held / 1.4 : -1); }
      if (zp.obj === "relics") for (const q of this.map.cells) { if (q.taken || q.zone !== zi) continue; mark(q.x, q.y + 1.2, q.z, "#7CF5FF", "diamond", `${Math.round(Math.hypot(q.x - p.x, q.z - p.z))} m`); }
      if (zp.obj === "defend") { const q = this.coreNow(); if (q) mark(q.x, q.y + 4.2, q.z, "#7CF5FF", "ring", `Beacon`, this.coreHp / this.coreMax); }
      if (zp.obj === "hold") { const q = this.map.rings.find((r) => r.zone === zi); if (q) mark(q.x, q.y + 1.5, q.z, "#FFD23F", "ring", `${Math.floor(this.ringP * 100)}%`, this.ringP); }
      if (zp.obj === "elite") for (const e of this.champions) if (e.alive) mark(e.x, e.y + e.h + 0.8, e.z, "#FF8A3D", "diamond", "", e.hp / e.maxHp);
    }
    // damage numbers float up and fade
    for (const n of this.nums) {
      n.t += dt;
      if (n.t > 0.9) continue;
      const q = proj(n.x, n.y + n.t * 1.4, n.z);
      if (q.behind) continue;
      c.globalAlpha = Math.min(1, (0.9 - n.t) * 3);
      c.font = `900 ${n.crit ? 17 : 12}px system-ui, sans-serif`; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.7)";
      c.strokeText(String(n.v), q.sx, q.sy); c.fillStyle = n.col; c.fillText(String(n.v), q.sx, q.sy);
    }
    c.globalAlpha = 1;
    // monsters off screen that are on you: small arrows at the edge
    let k = 0;
    for (const e of this.foes) {
      if (!e.alive || e.rise < 1 || k > 8) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > 20) continue;
      _v.set(e.x, e.y + e.h, e.z).project(this.view.camera);
      if (_v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1) continue;
      k++;
      const a = Math.atan2(e.x - p.x, e.z - p.z) - this.camYaw, r = Math.min(W, H) * 0.36;
      c.save(); c.translate(cx - Math.sin(a) * r, cy - Math.cos(a) * r); c.rotate(-a);
      c.globalAlpha = clamp(1.2 - d / 20, 0.3, 0.9);
      c.fillStyle = e.boss ? "#FF5CE1" : "#FF6B5A";
      c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 4); c.lineTo(-7, 4); c.closePath(); c.fill();
      c.restore(); c.globalAlpha = 1;
    }
    this.drawRadar(c, W, H);
    // the crosshair: by gun (a wide ring for the scattergun and flamer, a fine dot for the long rifle and the railgun)
    const col = this.aimOn ? "#FF4F6A" : "#ffffff";
    c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 4; c.lineCap = "round";
    const seg = (x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
    const g = this.gunNow;
    if (g === "shotgun" || g === "flamer") { for (const pass of [0, 1]) { if (pass) { c.strokeStyle = col; c.lineWidth = 2; } c.beginPath(); c.arc(cx, cy, 18, 0, Math.PI * 2); c.stroke(); } }
    else if (g === "sniper" || g === "rail") { for (const pass of [0, 1]) { if (pass) { c.strokeStyle = col; c.lineWidth = 2; } seg(cx - 16, cy, cx - 5, cy); seg(cx + 5, cy, cx + 16, cy); seg(cx, cy + 5, cx, cy + 16); } }
    else {
      const spread = 7 + (this.fireCd > -0.15 && (this.firing || this.aimOn) ? 4 : 0) + (g === "smg" || g === "minigun" ? 3 : 0);
      for (const pass of [0, 1]) {
        if (pass) { c.strokeStyle = col; c.lineWidth = 2; }
        seg(cx - spread - 7, cy, cx - spread, cy); seg(cx + spread, cy, cx + spread + 7, cy); seg(cx, cy - spread - 7, cx, cy - spread); seg(cx, cy + spread, cx, cy + spread + 7);
      }
    }
    c.fillStyle = col; c.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    if (this.reloadT > 0) { const k2 = 1 - this.reloadT / (GUNS[this.sigGun].reload * this.stats.reload); c.strokeStyle = "#FFD23F"; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 22, -Math.PI / 2, -Math.PI / 2 + k2 * Math.PI * 2); c.stroke(); }
    if (this.gunNow === "minigun" && this.spin < 1 && this.spin > 0) { c.strokeStyle = "#FF8A3D"; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 22, -Math.PI / 2, -Math.PI / 2 + this.spin * Math.PI * 2); c.stroke(); }
    if (this.hitMark > 0) {
      c.strokeStyle = "#ffffff"; c.lineWidth = 2.5;
      seg(cx - 13, cy - 13, cx - 6, cy - 6); seg(cx + 13, cy - 13, cx + 6, cy - 6); seg(cx - 13, cy + 13, cx - 6, cy + 6); seg(cx + 13, cy + 13, cx + 6, cy + 6);
    }
    if (!this.touch && !this.pointerLocked) {
      c.font = "800 13px system-ui, sans-serif"; c.fillStyle = "rgba(255,255,255,.85)";
      c.fillText("Click to aim with the mouse", cx, cy + 46);
    }
  }
  /** the radar: monsters, the zone's targets, the next gate, the supply crate; north is where you look */
  private drawRadar(c: CanvasRenderingContext2D, W: number, H: number) {
    const portrait = H > W;
    const R = portrait ? 46 : 54, cx = W - R - 12, cy = portrait ? 150 + R : 118 + R, range = 32;
    const p = this.p, yaw = this.camYaw;
    c.save();
    c.globalAlpha = 0.9;
    c.fillStyle = "rgba(10,16,34,.62)"; c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, R * 0.5, 0, Math.PI * 2); c.stroke();
    const at = (x: number, z: number) => {
      const dx = x - p.x, dz = z - p.z;
      const a = Math.atan2(dx, dz) - yaw, d = Math.min(Math.hypot(dx, dz) / range, 1);
      return [cx - Math.sin(a) * d * R, cy - Math.cos(a) * d * R, d] as const;
    };
    c.beginPath(); c.arc(cx, cy, R - 1, 0, Math.PI * 2); c.clip();
    const dot = (x: number, z: number, col: string, r: number, edge = false) => { const [sx, sy, d] = at(x, z); if (d >= 1 && !edge) return; c.fillStyle = col; c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill(); };
    const zi = this.zone;
    if (!this.zoneStarted) { const E = this.map.zones[zi].entry; dot(E.x, E.z, "#3EE08F", 4.5, true); }
    else {
      for (const n of this.map.nests) if (n.alive && n.zone === zi) dot(n.x, n.z, "#C86BFF", 4, true);
      for (const q of this.captives) if (!q.freed && q.zone === zi) dot(q.x, q.z, "#5AB8FF", 4, true);
      for (const q of this.map.cells) if (!q.taken && q.zone === zi) dot(q.x, q.z, "#7CF5FF", 3.5, true);
      const core = this.coreNow(); if (core) dot(core.x, core.z, "#7CF5FF", 5, true);
      const ring = this.map.rings.find((r) => r.zone === zi); if (ring && this.plan.zones[zi].obj === "hold") dot(ring.x, ring.z, "#FFD23F", 5, true);
      if (this.plan.zones[zi].obj === "rift" || this.plan.zones[zi].obj === "boss") dot(this.map.rift.x, this.map.rift.z, "#FF5CE1", 5, true);
    }
    for (const e of this.foes) if (e.alive && e.rise >= 1) dot(e.x, e.z, e.boss ? "#FF5CE1" : e.elite ? "#FF8A3D" : "#FF4F6A", e.boss ? 5 : e.elite ? 4 : 2.5);
    for (const g of this.map.gates) if (!g.open && g.from === zi) dot((g.x0 + g.x1) / 2 + 0.5, (g.z0 + g.z1) / 2 + 0.5, this.zoneDone ? "#3EE08F" : "rgba(124,245,255,.6)", 3);
    if (zi === 0) dot(this.map.supply.x + 1, this.map.supply.z, "#3EE08F", 3.5, true);
    c.restore();
    c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(cx, cy - 7); c.lineTo(cx + 5, cy + 5); c.lineTo(cx, cy + 2); c.lineTo(cx - 5, cy + 5); c.closePath(); c.fill();
  }

  // ------------------------------------------------------------------ HUD
  private emitHud() {
    const pl = this.plan, p = this.p, w = this.world, zi = this.zone, zp = pl.zones[zi];
    const st = this.objState();
    const G = GUNS[this.gunNow];
    const lead = this.bossFoe?.alive ? this.bossFoe : this.champions.find((e) => e.alive) ?? null;
    this.o.onHud({
      stage: this.stage, title: pl.title, target: pl.target, world: pl.blend ? `${w.name} × ${WORLDS.find((x) => x.id === pl.blend)!.name}` : w.name, accent: w.accent, remix: pl.remix, mods: pl.mods.map((m) => MOD_LABEL[m]),
      zone: zi, zones: this.map.zones.length, zoneName: this.map.zones[zi].name, obj: zp.obj, objText: this.zoneStarted ? this.objText() : OBJ_LABEL[zp.obj], objCount: this.zoneStarted ? st.count : "", objProgress: this.zoneStarted ? st.progress : 0, zoneDone: this.zoneDone,
      hp: Math.max(0, p.hp), maxHp: p.maxHp, coins: this.coins, hero: this.heroId,
      gun: this.gunNow, gunName: G.short, mag: this.slot === 1 && this.power ? this.power.ammo : this.mag, magMax: this.slot === 1 && this.power ? G.ammo! : this.magMax(), reload: this.reloadT > 0 ? 1 - this.reloadT / (GUNS[this.sigGun].reload * this.stats.reload) : 0,
      slot: this.slot, sig: this.sigGun, power: this.power ? { ...this.power } : null,
      grenades: this.grenades, grenadesMax: this.stats.grenades, ability: { name: ABILITIES[heroOf(this.heroId).ability].name, ready: 1 - this.abilityCd / (ABILITIES[heroOf(this.heroId).ability].cd * this.stats.cd) }, boost: this.boost ? { ...this.boost } : null,
      perks: (Object.entries(this.perks) as [PerkId, number][]).filter(([, n]) => n > 0).map(([id, n]) => ({ id, n })),
      boss: lead ? { name: lead.name, hp: lead.hp / lead.maxHp, elite: !lead.boss } : null, core: this.coreNow() ? this.coreHp / this.coreMax : null,
      cards: this.cards, mode: this.mode, finale: pl.finale, kills: this.kills,
    });
  }

  dispose() {
    this.stop();
    if (this.saveDirty) this.saveProgress();
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("keyup", this.onKeyUp, true);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("mouseup", this.onMouseUp);
    document.removeEventListener("mousemove", this.onMouseMove);
    this.view.renderer.domElement.removeEventListener("mousedown", this.onMouseDown);
    this.view.renderer.domElement.removeEventListener("contextmenu", this.onContext);
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    this.heroRig?.dispose(); this.heroRig = null;
    this.turretRig?.dispose(); this.turretRig = null;
    this.captiveRig?.dispose(); this.captiveRig = null;
    for (const s of this.squadRigs.values()) s.rig.dispose();
    this.squadRigs.clear();
    this.dome.geometry.dispose(); this.domeMat.dispose();
    this.view.dispose();
    this.ov.remove();
    const w = window as unknown as { __raid?: Game };
    if (w.__raid === this) delete w.__raid;
  }
}

/** ray vs box: the distance along the ray where it enters the box, or -1 */
function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let tmin = 0, tmax = 1e9;
  const slab = (o: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-8) return o >= lo && o <= hi;
    let t1 = (lo - o) / d, t2 = (hi - o) / d;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };
  if (!slab(ox, dx, x0, x1) || !slab(oy, dy, y0, y1) || !slab(oz, dz, z0, z1)) return -1;
  return tmin;
}
