// Stickman Cube Hunter — the game. A red 3D stickman with a jetpack and a gun runs, jumps and flies along a long blocky
// land, blasting cube monsters. The gun aims itself at the nearest monster ahead (or the spawner, cage lock, tower
// fuse or crate when no monster is near); bullets, rockets, beams, flames, lightning and plasma all work differently.
// Bombs, power-ups, coins, hearts and medkits drop from the monsters. Each zone has a job, and its rune gate opens
// when the job is done; the next zone begins as you walk through, and your progress is saved. The last zone of every
// stage is a boss; beat it, the portal opens and pulls you into the next stage, which starts by itself with a banner.
// The camera frames it all from the side at a slight angle, sweeps in for every stage, swings to each gate as it
// opens, looks up at every boss and slows down for the big moments.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { Backdrop } from "./backdrop";
import { A, Figures, type Fig } from "./figure";
import { BOSS_HP, BOSS_SCALE, FOES, bossStagger, box, updateFoe, type Foe } from "./foes";
import { Blasts, Fx } from "./fx";
import { BOMBS, GUNS, HEROES, bombCap, hpOf, magnetR, type BombId, type Gun, type GunId, type UpgradeId } from "./gear";
import { RigBatch, bossModel, crownGeo, monsterMaterial, monsterModel, newPose, poseAim, poseDie, poseFlap, poseFlinch, poseHop, poseReset, poseScuttle, poseShamble, poseSlam, poseSwing, poseThrow, poseWalk, type Build } from "./monsters";
import { POWER_COLOR, Props, gunGeo, jetpackGeo, type PowerId } from "./props";
import { START_LIVES } from "./save";
import { sfx, type HuntSfx } from "./sound";
import { power, stagePlan, stageLabel, whereOf, type StagePlan, type ZonePlan } from "./stages";
import { Land, LandMesh, paintAtlas } from "./terrain";
import { voxMaterial } from "./vox";
import { worldOf, type BossKind, type MonsterKind, type World } from "./worlds";
import { glowTex, puffTex } from "./art/kit";

export type Mode = "attract" | "intro" | "play" | "down" | "stageEnd";
export const POWER_SECS: Record<PowerId, number> = { shield: 8, rapid: 10, double: 10, magnet: 15, jet: 10, giant: 8 };
const POWERS: PowerId[] = ["shield", "rapid", "double", "magnet", "jet", "giant"];
const POWER_GUNS: GunId[] = ["minigun", "rocket", "laser", "flamer", "tesla", "plasma", "shotgun"];

export interface Hud {
  stage: number; stageName: string; where: string; zone: number; zones: number; kind: ZonePlan["kind"]; title: string; prog: number; progText: string;
  hp: number; maxHp: number; fuel: number; lives: number; coins: number; bombs: number; bombCap: number; bomb: BombId; gun: GunId; gunName: string; ammo: number; clip: number; reload: number; powerGun: number;
  powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; mode: Mode; remix: boolean; combo: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; where: string; zones: number; fresh: boolean; restart: boolean }
  | { k: "zone"; no: number; of: number; title: string; hint: string; kind: ZonePlan["kind"] }
  | { k: "zoneDone"; no: number; coins: number } | { k: "stageDone"; n: number; name: string; coins: number }
  | { k: "fail"; why: string } | { k: "down"; lives: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: string } | { k: "combo"; n: number } | { k: "radio"; text: string };
export interface GameOptions {
  stage: number; zone: number; lives: number; coins: number; bombs: number; autoFire: boolean;
  hero: string; gun: GunId; guns: GunId[]; bomb: BombId; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void; onBombs: (n: number) => void;
  onCheckpoint: (stage: number, zone: number) => void; onKills?: (n: number) => void; onGun?: (g: GunId) => void;
}

interface Shot { on: boolean; x: number; y: number; vx: number; vy: number; life: number; dmg: number; pierce: number; kind: number; size: number; splash: number; hits: number[]; col: THREE.Color }
interface EShot { on: boolean; x: number; y: number; vx: number; vy: number; life: number; dmg: number; kind: number; grav: number; spin: number }
interface Bomb { on: boolean; kind: BombId | "bomblet" | "meteor"; x: number; y: number; vx: number; vy: number; t: number; fuse: number }
interface Item { on: boolean; kind: number; x: number; y: number; vx: number; vy: number; t: number; val: number; pw: PowerId; gun: GunId }
interface Warn { on: boolean; x: number; w: number; t: number; max: number; dmg: number; kind: string; line: boolean; x1: number; y: number }
interface Obj { on: boolean; kind: "spawner" | "cage" | "tower" | "beacon" | "relic" | "crate" | "hazard" | "chest"; x: number; y: number; z: number; hp: number; max: number; hit: number; done: boolean; t: number; fall: number; cd: number }
interface Pop { x: number; y: number; t: number; text: string; color: string; big: boolean }
interface Runner { on: boolean; x: number; y: number; t: number; face: number }
type Cine = { kind: "intro" | "gate" | "boss" | "bossDown" | "stageEnd" | "down" | "stagger" | "punch"; t: number; dur: number; x: number; y: number; x2: number; y2: number };

const SAFE = 0.2, HERO_SCALE = 0.86;
const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);

export class Game {
  // ---- engine
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  private quality: Quality; private pr: number; private gov: FrameGovernor; phone: boolean; private reduced: boolean;
  private hemi: THREE.HemisphereLight; private sunL: THREE.DirectionalLight; private amb: THREE.AmbientLight;
  private w = 1; private h = 1; private dpr = 1; private raf = 0; private last = 0; private running = false;
  // ---- world
  plan!: StagePlan; world!: World; land = new Land(); private landMesh: LandMesh | null = null; private backdrop: Backdrop | null = null;
  readonly builds = new Map<string, Build>(); private rigs = new Map<string, RigBatch>(); private crowns: THREE.InstancedMesh;
  private monMat = monsterMaterial(); readonly props: Props; fx: Fx; glow: Fx; blasts: Blasts; private figs: Figures;
  private gunMesh: THREE.Mesh; private jetMesh: THREE.Mesh; private gunGeos = new Map<string, THREE.BufferGeometry>(); private heroMat = voxMaterial({}, "hunt-hero");
  // ---- state
  mode: Mode = "attract"; stage = 1; zoneI = 0; zone!: ZonePlan; time = 0; private slow = 1; cine: Cine | null = null;
  hx = 0; hy = 0; private hvx = 0; private hvy = 0; heroFace = 1; private grounded = true; hp = 300; maxHp = 300; private inv = 0; fuel = 1; private jetOn = false; private coyote = 0; private jumpBuf = 0;
  private hero!: Fig; private aim = 0; private recoil = 0; private fireCD = 0; private ammo = 12; private reloadT = 0; private gunId: GunId = "pistol"; private powerGun: GunId | null = null; private powerGunT = 0;
  private heroScale = HERO_SCALE; private calm = 0; private stepY = 0; private lastSafeX = 0; private webT = 0; private beamOn = false; private beamX = 0; private beamY = 0; private arcPts: number[] = [];
  powers: Record<PowerId, number> = { shield: 0, rapid: 0, double: 0, magnet: 0, jet: 0, giant: 0 };
  lives = START_LIVES; coins = 0; bombs = 3; kills = 0; private zoneKills = 0; private progDone = 0; private beaconCharge = 0; private beaconHp = 1;
  assist = 1; private combo = 0; private comboT = 0; private multi = 0; private multiT = 0;
  foes: Foe[] = []; private foeId = 0; private shots: Shot[] = []; private eshots: EShot[] = []; private bombsL: Bomb[] = []; private items: Item[] = []; private warns: Warn[] = []; private objs: Obj[] = []; private pops: Pop[] = []; private runners: Runner[] = [];
  private spawnT = 0; private zoneT = 0; private eliteT = 0; private elitesLeft = 0; private bossF: Foe | null = null; private bossName = ""; private portalX = -999; private portalT = 0; private endT = 0;
  zoneMin = 0; gateX = 1e9; private gateOpen = false; private gateT = 0; private turretT = 0; private turretX = 0; private turretY = 0; private turretCD = 0; private tornadoX = -999; private tornadoT = 0;
  private lastWarnX = 0; private shakeK = 0; private coinT = 0; private hudT = 0;
  // ---- input
  keys = new Set<string>(); stickX = 0; stickY = 0; fireHeld = false; jumpHeld = false; autoFire = false; autopilot = false;
  /** autopilot for clips: stand and fight, no running away */
  botBrave = false;
  // ---- camera
  private camPos = new THREE.Vector3(0, 4, 16); private camLook = new THREE.Vector3(0, 1.5, 0); private lead = 0; private camY = 0; private zoom = 0;
  private sunDir = new THREE.Vector3(-0.35, 0.42, -1).normalize();
  // ---- tuning per stage
  hpK = 1; dmgK = 1; foeSpeedK = 1; private dmgMul = 1;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone();
    this.reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "sh-canvas";
    host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "sh-overlay"; host.appendChild(this.overlay);
    this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.3, 1200);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.25); this.scene.add(this.amb);
    this.sunL = new THREE.DirectionalLight(0xffffff, 1.6); this.scene.add(this.sunL); this.scene.add(this.sunL.target);
    if (this.renderer.shadowMap.enabled) {
      this.sunL.castShadow = true; const s = this.sunL.shadow; s.mapSize.set(this.quality === "high" ? 1536 : 1024, this.quality === "high" ? 1536 : 1024);
      s.camera.left = -20; s.camera.right = 20; s.camera.top = 14; s.camera.bottom = -10; s.camera.near = 1; s.camera.far = 80; s.bias = -0.0006; s.normalBias = 0.03;
    }
    this.props = new Props(this.scene, this.renderer.shadowMap.enabled);
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 400 : 900, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 500 : 1100, true);
    this.blasts = new Blasts(this.scene, this.quality === "low" ? 60 : 110); this.blasts.glow = this.glow;
    this.figs = new Figures(this.scene, 3, new THREE.Color(0xffe0c0));
    this.crowns = new THREE.InstancedMesh(crownGeo(), this.monMat, 12); this.crowns.frustumCulled = false; this.crowns.count = 0; this.crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(this.crowns);
    this.gunMesh = new THREE.Mesh(gunGeo("pistol"), this.heroMat); this.gunMesh.matrixAutoUpdate = false; this.gunMesh.castShadow = true; this.scene.add(this.gunMesh);
    this.jetMesh = new THREE.Mesh(jetpackGeo(), this.heroMat); this.jetMesh.matrixAutoUpdate = false; this.jetMesh.castShadow = true; this.scene.add(this.jetMesh);
    for (let i = 0; i < 44; i++) this.foes.push(blankFoe());
    for (let i = 0; i < 220; i++) this.shots.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, dmg: 0, pierce: 0, kind: 0, size: 1, splash: 0, hits: [-1, -1, -1, -1, -1, -1, -1], col: new THREE.Color() });
    for (let i = 0; i < 80; i++) this.eshots.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, dmg: 0, kind: 0, grav: 0, spin: 0 });
    for (let i = 0; i < 24; i++) this.bombsL.push({ on: false, kind: "grenade", x: 0, y: 0, vx: 0, vy: 0, t: 0, fuse: 0 });
    for (let i = 0; i < 200; i++) this.items.push({ on: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, t: 0, val: 1, pw: "shield", gun: "minigun" });
    for (let i = 0; i < 24; i++) this.warns.push({ on: false, x: 0, w: 0, t: 0, max: 1, dmg: 0, kind: "", line: false, x1: 0, y: 0 });
    for (let i = 0; i < 64; i++) this.objs.push({ on: false, kind: "crate", x: 0, y: 0, z: 0, hp: 0, max: 1, hit: 0, done: false, t: 0, fall: 0, cd: 0 });
    for (let i = 0; i < 8; i++) this.runners.push({ on: false, x: 0, y: 0, t: 0, face: -1 });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.bombs = opts.bombs; this.autoFire = opts.autoFire; this.gunId = opts.gun;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __hunt: Game }).__hunt = this;
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.stickX = 0; this.stickY = 0; this.fireHeld = false; this.jumpHeld = false; }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); this.drawOverlay(); }
  play() { this.load(this.stage, this.zoneI, "intro"); }

  // ---------------------------------------------------------------- stages and zones
  load(n: number, zone: number, mode: "attract" | "intro", restart = false) {
    this.stage = n; this.plan = stagePlan(n);
    const w = worldOf(n); const newWorld = this.world?.id !== w.id; this.world = w;
    this.land.gen(this.plan, w);
    // land
    if (this.landMesh) this.landMesh.dispose();
    this.landMesh = new LandMesh(this.land, paintAtlas(w, this.plan.seed), this.renderer.shadowMap.enabled);
    this.landMesh.setLiquid(w.liquidColor, w.liquid === "lava" || w.liquid === "slime" || w.liquid === "void");
    this.scene.add(this.landMesh.group);
    // sky and background
    this.backdrop?.dispose();
    this.backdrop = new Backdrop(w, this.plan.mood, this.plan.seed, this.land, this.quality === "high" ? 2 : this.quality === "medium" ? 1 : 0, this.sunDir);
    this.scene.add(this.backdrop.group);
    const L = this.backdrop.look;
    this.scene.fog = new THREE.Fog(L.fog, w.fogNear, w.fogFar);
    this.hemi.color.set(L.sky[1]).lerp(WHITE, 0.45); this.hemi.groundColor.set(w.dirt).lerp(new THREE.Color(L.fog), 0.4); this.hemi.intensity = 0.95 * L.hemi;
    this.sunL.color.set(L.sun).lerp(WHITE, 0.3); this.sunL.intensity = 1.5 * L.light; this.amb.intensity = 0.42 * L.hemi;
    this.figs.setRim(L.sun);
    // monsters of this stage
    if (newWorld) { for (const r of this.rigs.values()) r.dispose(); this.rigs.clear(); this.builds.clear(); }
    const kinds = new Set<MonsterKind>(); for (const z of this.plan.zones) for (const k of Object.keys(z.mix) as MonsterKind[]) kinds.add(k);
    for (const b of this.plan.zones) if (b.kind === "boss") for (const k of this.summonKinds(this.plan.boss.kind)) kinds.add(k);
    for (const k of kinds) if (!this.rigs.has(k)) { const b = monsterModel(k, w); this.builds.set(k, b); this.rigs.set(k, new RigBatch(b, this.phone ? 26 : 34, this.monMat, this.scene, this.renderer.shadowMap.enabled && this.quality === "high")); }
    const bk = this.plan.boss.kind; if (!this.rigs.has(bk)) { const b = bossModel(bk); this.builds.set(bk, b); this.rigs.set(bk, new RigBatch(b, 2, this.monMat, this.scene, this.renderer.shadowMap.enabled)); }
    // tuning
    const d = this.plan.d;
    this.hpK = (1 + d * 8) * (n > 1200 ? 1 + (n - 1200) / 1500 : 1);
    this.dmgK = (1 + d * 2.6) * this.assist;
    this.foeSpeedK = 1 + d * 0.35;
    this.dmgMul = power(n);
    // hero
    this.clearAll();
    this.zoneI = Math.min(zone, this.plan.zones.length - 1);
    const zs = this.land.zones[this.zoneI];
    this.hx = zs.x0 + 3; this.hy = this.land.ground(this.hx); this.hvx = 0; this.hvy = 0; this.heroFace = 1; this.lastSafeX = this.hx;
    const hero = HEROES.find((h) => h.id === this.opts.hero) ?? HEROES[0];
    this.maxHp = hpOf(hero, this.opts.upgrades.health ?? 0); this.hp = this.maxHp; this.fuel = 1; this.inv = 0;
    this.figs.clear();
    this.hero = this.figs.add(this.hx, this.hy, 0, HERO_SCALE, hero.color, hero.glow)!;
    this.hero.gun = 3;
    this.setGun(this.gunId);
    this.zoneMin = zs.x0; this.gateX = zs.gate; this.gateOpen = false;
    this.camPos.set(this.hx - 1.8, this.hy + 5, 18); this.camLook.set(this.hx, this.hy + 1.6, 0); this.camY = this.hy; this.lead = 0;
    this.mode = mode;
    if (mode === "intro") {
      // a sweep from high over the land down to the hero
      this.cine = { kind: "intro", t: 0, dur: 3.4, x: this.hx + 14, y: this.hy + 14, x2: this.hx, y2: this.hy };
      this.opts.onEvent({ k: "stage", n, name: this.plan.name, where: whereOf(this.plan), zones: this.plan.zones.length, fresh: zone === 0, restart });
      sfx("start");
      this.startZone(this.zoneI);
    } else { this.cine = null; this.zone = this.plan.zones[this.zoneI]; }
    this.backdrop.update(0, 0, this.hx, this.hy, this.camera, 1);
    this.landMesh.update(this.hx - 40, this.hx + 50, 0);
  }
  private clearAll() {
    for (const f of this.foes) f.on = false;
    for (const s of this.shots) s.on = false; for (const s of this.eshots) s.on = false; for (const b of this.bombsL) b.on = false; for (const it of this.items) it.on = false;
    for (const w of this.warns) w.on = false; for (const o of this.objs) o.on = false; for (const r of this.runners) r.on = false;
    this.pops.length = 0; this.fx.clear(); this.glow.clear(); this.blasts.clear();
    this.bossF = null; this.portalX = -999; this.turretT = 0; this.tornadoT = 0;
    for (const k of POWERS) this.powers[k] = 0;
    this.powerGun = null; this.powerGunT = 0; this.webT = 0;
  }
  startZone(i: number) {
    this.zoneI = i; this.zone = this.plan.zones[i];
    const z = this.zone, zs = this.land.zones[i];
    this.zoneMin = i > 0 ? this.land.zones[i - 1].gate + 0.5 : zs.x0; this.gateX = z.kind === "boss" ? zs.x1 - 2 : zs.gate; this.gateOpen = false; this.gateT = 0;
    this.zoneKills = 0; this.progDone = 0; this.beaconCharge = 0; this.beaconHp = 1; this.zoneT = 0; this.spawnT = 1.5; this.eliteT = 3;
    this.elitesLeft = z.kind === "elites" ? z.extra : 0;
    for (const o of this.objs) o.on = false;
    // the zone's job: spawners, cages, towers, the beacon, relics
    for (const s of this.land.spots) if (s.zone === i) {
      const hpBase = s.kind === "spawner" ? 700 : s.kind === "cage" ? 90 : s.kind === "tower" ? 70 : s.kind === "beacon" ? 600 : 1;
      this.addObj(s.kind as Obj["kind"], s.x, s.y, s.kind === "relic" ? 0 : -0.2, hpBase * (s.kind === "beacon" ? 1 + this.plan.d * 12 : this.hpK));
    }
    // crates and hazard blocks along the way
    const R = mulberry(this.plan.seed + i * 97);
    for (let x = zs.x0 + 9; x < zs.x1 - 6; x += 7 + Math.floor(R() * 9)) {
      const xi = Math.floor(x); if (this.land.liquidAt(xi) > -90 || this.land.ground(xi) !== this.land.ground(xi + 1)) continue;
      if (this.objs.some((o) => o.on && Math.abs(o.x - x) < 3)) continue;
      const hz = R() < 0.28;
      this.addObj(hz ? "hazard" : "crate", xi + 0.5, this.land.ground(xi), -1.0, hz ? 30 : 40 * this.hpK);
    }
    this.opts.onCheckpoint(this.stage, i);
    this.opts.onEvent({ k: "zone", no: i + 1, of: this.plan.zones.length, title: z.title, hint: z.hint, kind: z.kind });
    if (z.kind === "boss") this.spawnBoss();
  }
  private addObj(kind: Obj["kind"], x: number, y: number, z: number, hp: number) {
    const o = this.objs.find((q) => !q.on); if (!o) return null;
    o.on = true; o.kind = kind; o.x = x; o.y = y; o.z = z; o.hp = hp; o.max = hp; o.hit = 0; o.done = false; o.t = Math.random() * 5; o.fall = 0; o.cd = 2 + Math.random() * 2;
    return o;
  }
  /** how far the zone's job has got (0..1) and its label */
  private progress(): [number, string] {
    const z = this.zone;
    switch (z.kind) {
      case "trail": case "ambush": return [this.zoneKills / z.goal, `${Math.min(this.zoneKills, z.goal)} / ${z.goal}`];
      case "beacon": return [this.beaconCharge / z.goal, `Beacon ${Math.floor(Math.min(1, this.beaconCharge / z.goal) * 100)}%`];
      case "boss": return [this.bossF ? 1 - this.bossF.hp / this.bossF.max : 1, this.bossName];
      default: { const lbl = z.kind === "spawners" ? "Spawners" : z.kind === "rescue" ? "Villagers" : z.kind === "relics" ? "Relics" : z.kind === "towers" ? "Towers" : "Elites"; return [this.progDone / z.extra, `${lbl} ${Math.min(this.progDone, z.extra)} / ${z.extra}`]; }
    }
  }
  private zoneDone() {
    if (this.gateOpen) return;
    this.gateOpen = true; this.gateT = 0;
    const coins = Math.round(25 * (1 + this.plan.d * 3));
    this.addCoins(coins);
    this.opts.onEvent({ k: "zoneDone", no: this.zoneI + 1, coins }); sfx("zone_clear"); sfx("gate", { delay: 0.4 });
    const g = this.land.zones[this.zoneI].gate;
    if (!this.reduced) this.cine = { kind: "gate", t: 0, dur: 2.2, x: g, y: this.land.ground(g), x2: 0, y2: 0 };
    this.gateX = this.land.zones[this.zoneI].x1 + 6;
    // the remaining monsters flee in a puff
    for (const f of this.foes) if (f.on && !f.dead && !f.boss) { this.glow.burst(f.x, f.y + 0.8, 0.2, 6, 3, 0.4, 1, 0xffffff); f.on = false; }
  }

  // ---------------------------------------------------------------- input
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (down && !this.keys.has(c)) {
      if (c === "Space" || c === "KeyW" || c === "ArrowUp") this.jumpPress();
      else if (c === "KeyG" || c === "KeyF" || c === "KeyB" || c === "KeyL") this.throwBomb();
      else if (c === "KeyQ" || c === "KeyE" || c === "Tab") { this.swapGun(); if (c === "Tab") e.preventDefault(); }
      else if (c === "KeyR") this.reload();
    }
    if (down) this.keys.add(c); else this.keys.delete(c);
  };
  private onPointer = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; if (e.type === "pointerdown" && e.button === 0) this.keys.add("Mouse"); else if (e.type === "pointerup") this.keys.delete("Mouse"); };
  jumpPress() { this.jumpBuf = 0.15; }
  setAxis(x: number, y = 0) { this.stickX = x; this.stickY = y; }
  /** the armory changed: new guns, bombs, upgrades or auto-fire */
  setLoadout(o: { gun: GunId; guns: GunId[]; bomb: BombId; upgrades: Record<UpgradeId, number>; autoFire: boolean }) {
    this.opts.guns = o.guns; this.opts.bomb = o.bomb; this.opts.upgrades = o.upgrades; this.autoFire = o.autoFire;
    if (o.gun !== this.gunId || !this.powerGun) this.setGun(o.gun);
    const H = this.heroDef(), mx = hpOf(H, o.upgrades.health ?? 0); this.hp = Math.min(mx, this.hp + Math.max(0, mx - this.maxHp)); this.maxHp = mx;
  }
  setHero(id: string) {
    this.opts.hero = id;
    const H = this.heroDef();
    this.figs.free(this.hero);
    this.hero = this.figs.add(this.hx, this.hy, 0, this.heroScale, H.color, H.glow)!; this.hero.gun = 3;
    this.maxHp = hpOf(H, this.opts.upgrades.health ?? 0); this.hp = this.maxHp;
  }
  private wantJump() { return this.jumpHeld || this.keys.has("Space") || this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.stickY > 0.55; }
  private wantFire() { return this.fireHeld || this.keys.has("KeyJ") || this.keys.has("KeyK") || this.keys.has("Mouse") || this.keys.has("ControlLeft"); }

  // ---------------------------------------------------------------- the frame
  frame(rdt: number) {
    const ck = this.cine?.kind;
    const target = ck === "bossDown" && this.cine!.t < 1.6 ? 0.3 : ck === "down" ? 0.45 : ck === "stagger" ? 0.35 : ck === "punch" ? 0.4 : ck === "gate" && this.cine!.t < 0.5 ? 0.45 : 1;
    this.slow += (target - this.slow) * Math.min(1, rdt * 10);
    const dt = rdt * this.slow;
    this.time += dt;
    if (this.cine) { this.cine.t += rdt; if (this.cine.t >= this.cine.dur) { const k = this.cine.kind; this.cine = null; if (k === "intro" && this.mode === "intro") this.mode = "play"; } }
    if (this.autopilot && (this.mode === "play" || this.mode === "intro")) this.bot(dt);
    if (this.mode === "attract") { this.hero.anim = A.idle; this.hero.x = this.hx; this.hero.y = this.hy; this.hero.face = 1; this.aim = 0; }
    else if (this.mode === "intro") { this.moveHero(dt, true); }
    else if (this.mode === "play") this.moveHero(dt, false);
    else if (this.mode === "down") { this.endT -= rdt; if (this.endT <= 0) this.revive(); }
    else if (this.mode === "stageEnd") this.stageEnd(rdt);
    if (this.mode === "play" || this.mode === "down" || this.mode === "intro") {
      if (this.mode === "play") { this.spawn(dt); this.zoneT += dt; }
      for (const f of this.foes) if (f.on && !f.dead) { updateFoe(this, f, dt); if (f.boss && f.on) bossStagger(this, f); } else if (f.on && f.dead) { f.deadT += dt; if (f.deadT > 0.35) f.on = false; }
      this.separate();
      this.updateShots(dt); this.updateEShots(dt); this.updateBombs(dt); this.updateWarns(dt); this.updateObjs(dt); this.updateTurret(dt);
      if (this.tornadoT > 0) this.tornadoT -= dt;
      if (this.mode === "play") this.zoneLogic(dt);
    }
    this.updateItems(dt); this.updateRunners(dt);
    for (const k of POWERS) if (this.powers[k] > 0) this.powers[k] = Math.max(0, this.powers[k] - dt);
    if (this.powerGun) { this.powerGunT -= dt; if (this.powerGunT <= 0) { this.powerGun = null; this.setGun(this.gunId); } }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.multiT > 0) { this.multiT -= rdt; if (this.multiT <= 0) { if (this.multi >= 5 && !this.cine && !this.reduced) this.cine = { kind: "punch", t: 0, dur: 0.35, x: this.hx, y: this.hy, x2: 0, y2: 0 }; this.multi = 0; } }
    this.figs.update(dt, (x) => this.land.ground(x));
    this.fx.update(dt); this.glow.update(dt); this.blasts.update(dt, (x) => this.land.ground(x));
    this.camera_(rdt);
    this.backdrop?.update(dt, this.time, this.camPos.x, this.camPos.y, this.camera, this.h * this.renderer.getPixelRatio() / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    this.landMesh?.update(this.camPos.x - 42, this.camPos.x + 46, this.time);
    this.draw();
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.1; this.sendHud(); }
    this.coinT -= rdt; if (this.coinT <= 0) { this.coinT = 1; this.opts.onCoins(this.coins); }
  }

  // ---------------------------------------------------------------- the hero
  private get gun(): Gun { return GUNS.find((g) => g.id === (this.powerGun ?? this.gunId))!; }
  private clipSize() { return Math.round(this.gun.clip * (1 + (this.opts.upgrades.clip ?? 0) * 0.15)) * (this.powerGun ? 2 : 1); }
  setGun(id: GunId) {
    if (!this.powerGun) this.gunId = id;
    const gid = this.powerGun ?? id;
    let g = this.gunGeos.get(gid); if (!g) { g = gunGeo(gid); this.gunGeos.set(gid, g); }
    this.gunMesh.geometry = g;
    this.ammo = this.clipSize(); this.reloadT = 0;
  }
  swapGun() {
    if (this.powerGun) return;
    const owned = this.opts.guns; if (owned.length < 2) return;
    const i = owned.indexOf(this.gunId); this.setGun(owned[(i + 1) % owned.length]); this.opts.onGun?.(this.gunId); sfx("equip");
  }
  reload() { if (this.reloadT <= 0 && this.ammo < this.clipSize()) { this.reloadT = this.gun.reload * (1 - (this.opts.upgrades.clip ?? 0) * 0.04); sfx("reload"); } }
  private heroDef() { return HEROES.find((h) => h.id === this.opts.hero) ?? HEROES[0]; }
  private moveHero(dt: number, intro: boolean) {
    const L = this.land, H = this.heroDef();
    // move
    let ax = 0;
    if (intro) ax = this.cine && this.cine.t > 1.4 ? 0.6 : 0;
    else { const kx = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0); ax = kx !== 0 ? kx : Math.abs(this.stickX) > 0.18 ? this.stickX : 0; }
    const giant = this.powers.giant > 0;
    const speed = (giant ? 7.4 : 6.6) * (this.webT > 0 ? 0.45 : 1);
    this.hvx += (ax * speed - this.hvx) * Math.min(1, dt * (this.grounded ? 14 : 6));
    if (ax !== 0) this.heroFace = ax > 0 ? 1 : -1;
    if (this.webT > 0) this.webT -= dt;
    // jump and jetpack
    if (this.jumpBuf > 0) this.jumpBuf -= dt;
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    const fuelMax = 2.1 * H.fuel * (1 + (this.opts.upgrades.fuel ?? 0) * 0.15);
    const inWater = L.liquid === "water" && L.liquidAt(this.hx) > -90 && this.hy < L.liquidAt(this.hx) + 0.3;
    if (this.jumpBuf > 0 && (this.coyote > 0 || inWater)) { this.hvy = 12.2; this.grounded = false; this.coyote = 0; this.jumpBuf = 0; sfx("jump", { rate: 0.95 + Math.random() * 0.1 }); this.hero.anim = A.jump; }
    this.jetOn = false;
    if (!this.grounded && this.wantJump() && this.hvy < 4 && (this.fuel > 0 || this.powers.jet > 0)) {
      this.jetOn = true; this.hvy = Math.min(7.5, this.hvy + 56 * dt);
      if (this.powers.jet <= 0) this.fuel = Math.max(0, this.fuel - dt / fuelMax);
    }
    if (this.grounded || inWater) this.fuel = Math.min(1, this.fuel + dt * 0.7);
    // in water: swim up while jump is held (no fuel needed), and fall slowly
    const wet = L.liquid === "water" && L.liquidAt(this.hx) > -90 && this.hy < L.liquidAt(this.hx);
    if (wet && this.wantJump()) { this.hvy = Math.max(this.hvy, 5.5); this.jetOn = false; }
    this.hvy -= (wet ? 12 : 30) * dt;
    if (this.jetOn) { this.jetFx(); if (Math.random() < dt * 6) sfx("jet", { gain: 0.5, rate: 0.9 + Math.random() * 0.2 }); }
    // walls and steps
    const hw = 0.3 * (giant ? 1.4 : 1);
    let nx = this.hx + this.hvx * dt;
    if (this.hvx !== 0) {
      const lead = nx + Math.sign(this.hvx) * hw, top = L.ground(Math.floor(lead));
      if (top > this.hy + (this.grounded ? 1.05 : 0.2)) { nx = this.hx; this.hvx = 0; }
      else if (top > this.hy + 0.02 && this.grounded) { this.stepY -= top - this.hy; this.hy = top; }
    }
    nx = Math.max(this.zoneMin + 0.4, Math.min(this.gateX - 0.7, nx));
    if (this.portalX > -900) nx = Math.min(nx, this.portalX + 0.5);
    this.hx = nx;
    const prevY = this.hy;
    this.hy += this.hvy * dt;
    let fl = L.floor(this.hx, Math.max(prevY, this.hy), hw, SAFE);
    if (fl < -50 && L.liquidAt(this.hx) <= -90 && L.liquid !== "void") fl = L.ground(this.hx);
    if (this.hy <= fl && this.hvy <= 0) {
      if (!this.grounded && this.hvy < -12) { sfx("land", { gain: 0.6 }); this.fx.burst(this.hx, fl + 0.05, 0.3, 6, 2.2, 0.5, 1.4, 0xb8a890, 0, 0.5); if (giant) this.stomp(); }
      this.hy = fl; this.hvy = 0; this.grounded = true;
    } else this.grounded = false;
    if (this.grounded && L.liquidAt(this.hx) <= -90) this.lastSafeX = this.hx;
    // pits: lava / slime hurt, water slows, the void drops you back
    const lq = L.liquidAt(this.hx);
    if (lq > -90 && this.hy < lq) {
      if (L.liquid === "water") { this.hvx *= 0.97; if (Math.random() < dt * 8) this.fx.spawn(this.hx, lq, 0.3, (Math.random() - 0.5) * 2, 2, 0, 0.5, 0.8, 0xffffff, 6); }
      else if (this.inv <= 0) { this.hurt(this.maxHp * 0.12, this.hx, true); this.hvy = 13; sfx(L.liquid === "lava" ? "sizzle" : "splash"); }
    }
    if (this.hy < -14) { this.hurt(this.maxHp * 0.15, this.hx, true); this.hx = this.lastSafeX; this.hy = L.ground(this.hx) + 2; this.hvy = 0; this.hvx = 0; sfx("whoosh"); }
    if (this.stepY < 0) this.stepY = Math.min(0, this.stepY + dt * 9);
    if (this.inv > 0) this.inv -= dt;
    if (H.regen > 0) this.hp = Math.min(this.maxHp, this.hp + H.regen * dt * (1 + this.plan.d * 2));
    // catch your breath: a few seconds without a hit and health comes back slowly
    this.calm += dt; if (this.calm > 3.5 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.035 * dt);
    // shooting
    this.heroScale += ((giant ? HERO_SCALE * 1.6 : HERO_SCALE) - this.heroScale) * Math.min(1, dt * 6);
    this.shootLogic(dt, intro);
    // pose
    const f = this.hero;
    f.x = this.hx; f.y = this.hy + this.stepY; f.face = this.heroFace; f.scale = this.heroScale; f.grounded = this.grounded;
    if (this.jetOn) f.anim = A.fly; else if (!this.grounded) f.anim = this.hvy > 0 ? A.jump : A.fall;
    else if (Math.abs(this.hvx) > 0.6) { f.anim = A.run; f.cyc += dt * Math.abs(this.hvx) * 2.1; }
    else f.anim = A.idle;
    f.aim = Math.PI / 2 + this.aim + this.recoil * 0.4;
    f.flash = this.inv > 0 && Math.floor(this.inv * 12) % 2 === 0 && this.inv < 2 ? 0.05 : f.flash;
    if (this.grounded && f.anim === A.run && Math.floor(f.cyc / Math.PI) !== Math.floor((f.cyc - dt * Math.abs(this.hvx) * 2.1) / Math.PI)) sfx("step", { gain: 0.6, rate: 0.9 + Math.random() * 0.2 });
    this.recoil *= Math.max(0, 1 - dt * 12);
    // pick up items
    const mr = this.powers.magnet > 0 ? 9 : magnetR(this.opts.upgrades.magnet ?? 0);
    for (const it of this.items) {
      if (!it.on || it.t < 0.3) continue;
      const dx = this.hx - it.x, dy = this.hy + 0.9 - it.y, d2 = dx * dx + dy * dy;
      if (d2 < mr * mr && (it.kind === 0 || this.powers.magnet > 0)) { const d = Math.sqrt(d2) || 1; it.vx += (dx / d) * 40 * dt; it.vy += (dy / d) * 40 * dt; it.t = Math.max(it.t, 0.31); }
      if (d2 < 1.1) this.pickup(it);
    }
  }
  private jetFx() {
    const P = this.hero.p, s = this.heroScale, bx = (P[2] + P[4]) / 2 - this.heroFace * 0.22 * s, by = (P[3] + P[5]) / 2 - 0.3 * s;
    for (const z of [-0.1, 0.1]) {
      this.glow.spawn(bx, by - 0.2, z, (Math.random() - 0.5) * 0.6, -5 - Math.random() * 3, 0, 0.18, 0.9, this.powers.jet > 0 ? 0x5aff8a : 0xffb040);
      if (Math.random() < 0.4) this.fx.spawn(bx, by - 0.5, z, (Math.random() - 0.5), -2.5, 0, 0.7, 0.7, 0xd8d0c8, 0, 1.4, 1.5, 0.5);
    }
  }
  /** pick a target: the nearest monster ahead in range, else a thing to shoot */
  private target(): { x: number; y: number } | null {
    const range = this.gun.range;
    let best: { x: number; y: number } | null = null, bd = 1e9;
    for (const f of this.foes) {
      if (!f.on || f.dead || f.spawnT > 0.2) continue;
      const b = box(this, f), cy = f.flyer ? f.y : f.y + b.h * 0.5, dx = f.x - this.hx, dy = cy - (this.hy + 1.1);
      const behind = dx * this.heroFace < -0.4;
      const d = Math.abs(dx) + Math.abs(dy) * 0.6 + (behind ? 6 : 0);
      if (Math.abs(dx) > range || Math.abs(dy) > range * 0.7) continue;
      if (d < bd) { bd = d; best = { x: f.x, y: cy }; }
    }
    if (best) return best;
    for (const o of this.objs) {
      if (!o.on || o.done || o.kind === "relic" || o.kind === "beacon" || o.kind === "chest") continue;
      const ty = o.y + (o.kind === "spawner" ? 1 : o.kind === "cage" ? 0.9 : o.kind === "tower" ? 0.4 : 0.45);
      const dx = o.x - this.hx; if (Math.abs(dx) > range * 0.8 || dx * this.heroFace < 0) continue;
      const d = Math.abs(dx); if (d < bd) { bd = d; best = { x: o.x, y: ty }; }
    }
    return best;
  }
  private shootLogic(dt: number, intro: boolean) {
    const gun = this.gun, H = this.heroDef();
    if (this.fireCD > 0) this.fireCD -= dt;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.clipSize(); }
    const tg = this.target();
    // turn round to face a monster when standing still
    if (tg && Math.abs(this.hvx) < 0.5 && (tg.x - this.hx) * this.heroFace < 0) this.heroFace = -this.heroFace;
    let want = 0;
    if (tg && (tg.x - this.hx) * this.heroFace > -0.3) want = Math.max(-1.15, Math.min(1.2, Math.atan2(tg.y - (this.hy + 1.15 * this.heroScale / HERO_SCALE), Math.abs(tg.x - this.hx))));
    this.aim += (want - this.aim) * Math.min(1, dt * 14);
    const firing = !intro && (this.wantFire() || (this.autoFire && !!tg));
    this.beamOn = false;
    if (!firing || this.reloadT > 0) return;
    if (this.ammo <= 0) { this.reload(); return; }
    const rate = gun.rate * (1 + (this.opts.upgrades.rate ?? 0) * 0.06) * H.rate * (this.powers.rapid > 0 ? 1.6 : 1);
    const dmg = gun.dmg * this.dmgMul * (1 + (this.opts.upgrades.damage ?? 0) * 0.12) * H.dmg * (this.powers.double > 0 ? 2 : 1) * (this.powers.giant > 0 ? 1.5 : 1);
    const mz = this.muzzle();
    if (gun.kind === "beam") { this.beam(mz, dmg * dt, gun); if (this.fireCD <= 0) { this.fireCD = 1 / rate; this.ammo--; sfx("gun_laser", { gain: 0.6, rate: 0.95 + Math.random() * 0.1 }); } return; }
    if (gun.kind === "flame") { this.flame(mz, dmg * dt, gun); if (this.fireCD <= 0) { this.fireCD = 1 / rate; this.ammo--; if (Math.random() < 0.35) sfx("gun_flamer", { gain: 0.7 }); } return; }
    if (this.fireCD > 0) return;
    this.fireCD = 1 / rate; this.ammo--;
    const a0 = this.aim, F = this.heroFace;
    if (gun.kind === "arc") { this.arc(mz, dmg, gun); sfx("gun_tesla", { rate: 0.95 + Math.random() * 0.1 }); this.recoil = gun.kick; return; }
    for (let p = 0; p < gun.pellets; p++) {
      const a = a0 + (Math.random() - 0.5) * gun.spread * 2;
      const vx = Math.cos(a) * F * (gun.speed || 30), vy = Math.sin(a) * (gun.speed || 30);
      this.fire(mz.x, mz.y, vx, vy, dmg, gun.pierce, gun.kind === "rocket" ? 1 : gun.kind === "orb" ? 2 : 0, gun.size, gun.splash, gun.color, gun.range / (gun.speed || 30) * 1.1);
    }
    this.recoil = gun.kick;
    this.glow.spawn(mz.x, mz.y, 0.2, 0, 0, 0, 0.06, 1.6 * gun.size, 0xffe0a0);
    if (gun.kind === "bullet" && Math.random() < 0.6) this.blasts.debris(mz.x - F * 0.3, mz.y, 0.2, -F * (1 + Math.random() * 2), 3 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.06, 0xd8a83a);
    sfx(("gun_" + gun.id) as HuntSfx, { rate: 0.94 + Math.random() * 0.12, pan: -0.05 * F });
  }
  private muzzle() {
    const P = this.hero.p, s = this.heroScale, len = this.gun.id === "sniper" ? 1.1 : this.gun.id === "minigun" || this.gun.id === "rifle" ? 0.9 : 0.6;
    return { x: P[12] + Math.cos(this.aim) * this.heroFace * len * s, y: P[13] + Math.sin(this.aim) * len * s };
  }
  private fire(x: number, y: number, vx: number, vy: number, dmg: number, pierce: number, kind: number, size: number, splash: number, color: string, life: number) {
    const s = this.shots.find((q) => !q.on); if (!s) return;
    s.on = true; s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.life = life; s.dmg = dmg; s.pierce = pierce; s.kind = kind; s.size = size; s.splash = splash; s.hits.fill(-1); s.col.set(color);
  }
  throwBomb() {
    if (this.mode !== "play" || this.bombs <= 0) return;
    const kind = this.opts.bomb, F = this.heroFace;
    this.bombs--; this.opts.onBombs(this.bombs);
    this.hero.anim = A.throwing; this.hero.u = 0;
    if (kind === "turret") { this.turretT = 22; this.turretX = this.hx + F * 1.2; this.turretY = this.land.ground(this.turretX); sfx("turret"); this.opts.onEvent({ k: "pickup", what: "Sentry Bot deployed" }); return; }
    if (kind === "airstrike") { sfx("meteor", { gain: 0.6 }); for (let i = 0; i < 6; i++) { const b = this.bombsL.find((q) => !q.on); if (!b) break; b.on = true; b.kind = "meteor"; b.x = this.hx + F * (4 + i * 2.2) - F * 8; b.y = this.hy + 22 + i * 2; b.vx = F * 6; b.vy = -18; b.t = 0; b.fuse = 9; } return; }
    const b = this.bombsL.find((q) => !q.on); if (!b) return;
    b.on = true; b.kind = kind; b.x = this.hx + F * 0.5; b.y = this.hy + 1.5; b.t = 0;
    if (kind === "tnt") { b.vx = F * 2; b.vy = 4; b.fuse = 2.2; } else { b.vx = F * 9; b.vy = 7.5; b.fuse = 1.5; }
    sfx("throw");
  }
  hurt(d: number, fromX: number, env = false) {
    if (this.mode !== "play" && this.mode !== "intro") return;
    if (this.inv > 0 || (this.powers.shield > 0 && !env)) { if (this.powers.shield > 0) this.glow.burst(this.hx, this.hy + 1, 0.3, 6, 3, 0.3, 1, 0x5ad8ff); return; }
    const H = this.heroDef(), armor = Math.min(0.75, H.armor + (this.opts.upgrades.armor ?? 0) * 0.06);
    this.hp -= d * (1 - armor);
    this.inv = 0.55; this.calm = 0; this.hero.flash = 0.15; this.shake(0.35);
    this.hvx += Math.sign(this.hx - fromX || 1) * 4;
    sfx("hurt", { rate: 0.9 + Math.random() * 0.2 });
    if (this.hp <= 0) this.down();
  }
  touch(f: Foe, dmg: number) { if (f.cd > 0.5) return; f.cd = Math.max(f.cd, 0.9); this.hurt(dmg * this.dmgK * (f.elite ? 1.5 : 1), f.x); }
  private down() {
    this.hp = 0; this.mode = "down"; this.endT = 1.9;
    this.figs.ragdoll(this.hero, this.heroFace * -6, 9, 1.4);
    this.gunMesh.visible = false; this.jetMesh.visible = false;
    sfx("down"); this.shake(0.6);
    this.lives--; this.opts.onLives(Math.max(1, this.lives));
    if (!this.reduced) this.cine = { kind: "down", t: 0, dur: 1.8, x: this.hx, y: this.hy, x2: 0, y2: 0 };
    this.opts.onEvent({ k: "down", lives: Math.max(0, this.lives) });
  }
  private revive() {
    const restart = this.lives <= 0;
    if (restart) {
      this.lives = START_LIVES; this.opts.onLives(this.lives); this.assist = Math.max(0.5, this.assist * 0.85); this.dmgK = (1 + this.plan.d * 2.6) * this.assist;
      this.opts.onEvent({ k: "fail", why: "Out of lives — the zone starts over" });
      this.restartZone();
      return;
    }
    this.mode = "play";
    this.figs.free(this.hero);
    const H = this.heroDef();
    this.hx = this.lastSafeX; this.hy = this.land.ground(this.hx);
    this.hero = this.figs.add(this.hx, this.hy, 0, this.heroScale, H.color, H.glow)!; this.hero.gun = 3;
    this.hp = this.maxHp; this.inv = 3; this.hvx = 0; this.hvy = 0; this.fuel = 1;
    this.gunMesh.visible = true; this.jetMesh.visible = true;
    // a shockwave pushes the monsters back
    for (const f of this.foes) if (f.on && !f.dead && Math.abs(f.x - this.hx) < 7 && !f.boss) { f.vx = Math.sign(f.x - this.hx) * 10; f.vy = 6; f.grounded = false; f.stun = 0.8; }
    this.glow.burst(this.hx, this.hy + 1, 0.2, 20, 6, 0.6, 1.4, 0xffffff); sfx("revive");
  }
  restartZone() {
    const z = this.zoneI;
    this.load(this.stage, z, "intro", true);
  }
  private stomp() {
    for (const f of this.foes) if (f.on && !f.dead && !f.boss && Math.abs(f.x - this.hx) < 2.6 && Math.abs(f.y - this.hy) < 1.5) this.damage(f, 140 * this.dmgMul, Math.sign(f.x - this.hx), true);
    this.shake(0.5); this.blasts.boom(this.hx, this.hy + 0.2, 0.5, 1.2, 0, 0, 0, 2);
  }

  // ---------------------------------------------------------------- combat
  private foeHit(f: Foe, x: number, y: number, pad: number) {
    const b = box(this, f), cy = f.flyer ? f.y - b.h * 0.5 : f.y;
    return x > f.x - b.w - pad && x < f.x + b.w + pad && y > cy - pad && y < cy + b.h + pad;
  }
  private updateShots(dt: number) {
    for (const s of this.shots) {
      if (!s.on) continue;
      s.life -= dt; if (s.life <= 0) { if (s.kind === 1 || s.kind === 2) this.explode(s.x, s.y, s.splash, s.dmg, s.kind === 2 ? 0xb06aff : 0); s.on = false; continue; }
      const steps = Math.max(1, Math.ceil((Math.abs(s.vx) + Math.abs(s.vy)) * dt / 0.5));
      let dead = false;
      for (let st = 0; st < steps && !dead; st++) {
        s.x += s.vx * dt / steps; s.y += s.vy * dt / steps;
        if (s.kind === 1) s.vy -= 0;
        // the land stops it
        if (s.y < this.land.ground(s.x) - 0.02) {
          if (s.kind === 1 || s.kind === 2) this.explode(s.x, s.y + 0.2, s.splash, s.dmg, s.kind === 2 ? 0xb06aff : 0);
          else { this.glow.spawn(s.x, s.y + 0.05, 0.3, 0, 1, 0, 0.12, 0.7, 0xffe0a0); this.blasts.debris(s.x, s.y + 0.1, 0.3, (Math.random() - 0.5) * 3, 3, (Math.random() - 0.5) * 2, 0.1, parseInt(this.world.dirt.slice(1), 16)); }
          dead = true; break;
        }
        for (const f of this.foes) {
          if (!f.on || f.dead || f.spawnT > 0.25 || s.hits.includes(f.id)) continue;
          if (!this.foeHit(f, s.x, s.y, 0.12 * s.size)) continue;
          if (s.kind === 1 || s.kind === 2) { this.explode(s.x, s.y, s.splash, s.dmg, s.kind === 2 ? 0xb06aff : 0); dead = true; break; }
          let d = s.dmg;
          // knights block from the front with their shield (until they swing)
          if (f.kind === "knight" && f.st !== 2 && Math.sign(s.vx) === -f.face && !f.boss) { d *= 0.12; this.glow.spawn(s.x, s.y, 0.4, -s.vx * 0.05, 2, 0, 0.12, 0.8, 0xffffff); sfx("hit", { rate: 1.6, gain: 0.5, pan: this.pan(f.x) }); }
          if (f.kind === "clacker" && f.shell > 0) d *= 0.2;
          this.damage(f, d, Math.sign(s.vx), false);
          this.glow.spawn(s.x, s.y, 0.4, 0, 0, 0, 0.08, 1.1, 0xffffff);
          for (let k = 0; k < s.hits.length; k++) if (s.hits[k] < 0) { s.hits[k] = f.id; break; }
          if (s.pierce-- <= 0) { dead = true; break; }
        }
        if (dead) break;
        for (const o of this.objs) {
          if (!o.on || o.done || o.kind === "relic" || o.kind === "beacon" || o.kind === "chest") continue;
          if (this.objHit(o, s.x, s.y)) { if (s.kind === 1 || s.kind === 2) this.explode(s.x, s.y, s.splash, s.dmg, s.kind === 2 ? 0xb06aff : 0); else this.hitObj(o, s.dmg); dead = true; break; }
        }
      }
      if (dead) s.on = false;
      else if (s.kind === 1 && Math.random() < 0.7) this.fx.spawn(s.x - s.vx * 0.02, s.y, 0.1, 0, 0.5, 0, 0.6, 0.8, 0xc8c0b8, 0, 1.6, 1, 0.6);
    }
  }
  private objHit(o: Obj, x: number, y: number) {
    switch (o.kind) {
      case "spawner": return Math.abs(x - o.x) < 0.9 && y > o.y && y < o.y + 2.3;
      case "cage": return Math.abs(x - o.x) < 0.8 && y > o.y && y < o.y + 2;
      case "tower": return o.fall === 0 && Math.abs(x - (o.x + 1.6)) < 0.6 && y > o.y && y < o.y + 1;
      default: return Math.abs(x - o.x) < 0.55 && y > o.y && y < o.y + 0.95;
    }
  }
  private hitObj(o: Obj, d: number) {
    if (o.kind === "beacon" || o.kind === "relic" || o.kind === "chest") return;
    o.hp -= d; o.hit = 0.12;
    sfx("hit", { rate: 0.8 + Math.random() * 0.3, gain: 0.5, pan: this.pan(o.x) });
    if (o.hp > 0) return;
    o.done = true;
    const pan = this.pan(o.x);
    switch (o.kind) {
      case "crate": o.on = false; this.shatter(o.x, o.y + 0.45, 0xb5824a, 10, 0.18); sfx("crunch", { pan }); this.dropCoins(o.x, o.y + 0.6, 2 + Math.round(this.plan.d * 4)); if (Math.random() < 0.18) this.dropRandom(o.x, o.y + 0.8); break;
      case "hazard": o.on = false; this.explode(o.x, o.y + 0.45, 3.2, 180 * this.dmgMul, 0, true); break;
      case "spawner": o.on = false; this.explode(o.x, o.y + 1, 3, 100 * this.dmgMul, 0); this.shatter(o.x, o.y + 1, 0x2a2a34, 18, 0.25); sfx("shatter", { pan }); this.objective("Spawner smashed!"); this.dropCoins(o.x, o.y + 1, 20); break;
      case "cage": {
        this.shatter(o.x, o.y + 1, 0x8a8a96, 10, 0.12); sfx("cage", { pan }); sfx("cheer", { pan, delay: 0.2 });
        const r = this.runners.find((q) => !q.on); if (r) { r.on = true; r.x = o.x; r.y = o.y; r.t = 0; r.face = -1; }
        o.on = false; this.objective("Villager saved!"); this.dropCoins(o.x, o.y + 1, 15); break;
      }
      case "tower": o.fall = 0.001; this.explode(o.x + 1.6, o.y + 0.5, 3.2, 200 * this.dmgMul, 0, true); sfx("tower", { pan, delay: 0.3 }); break;
    }
  }
  private objective(text: string) {
    this.progDone++;
    this.popText(this.hx, this.hy + 3, text, "#ffe27a", true);
    this.opts.onEvent({ k: "radio", text: `${text} ${Math.min(this.progDone, this.zone.extra)} / ${this.zone.extra}` });
  }
  private beam(mz: { x: number; y: number }, dmgDt: number, gun: Gun) {
    const F = this.heroFace, ca = Math.cos(this.aim) * F, sa = Math.sin(this.aim);
    let len = gun.range;
    for (let t = 0.3; t < gun.range; t += 0.35) if (mz.y + sa * t < this.land.ground(mz.x + ca * t)) { len = t; break; }
    let hits = 0;
    for (const f of this.foes) {
      if (!f.on || f.dead || f.spawnT > 0.25) continue;
      const b = box(this, f), cy = f.flyer ? f.y : f.y + b.h * 0.5;
      const rx = f.x - mz.x, ry = cy - mz.y, along = rx * ca + ry * sa, perp = Math.abs(-rx * sa + ry * ca);
      if (along > 0 && along < len && perp < b.w + 0.3 && hits <= gun.pierce) { this.damage(f, dmgDt, F, false, true); hits++; if (Math.random() < 0.3) this.glow.spawn(f.x, cy, 0.4, 0, 2, 0, 0.15, 0.9, 0xff6a8a); }
    }
    for (const o of this.objs) if (o.on && !o.done && o.kind !== "beacon" && o.kind !== "relic" && o.kind !== "chest") { for (let t = 0.5; t < len; t += 0.5) if (this.objHit(o, mz.x + ca * t, mz.y + sa * t)) { this.hitObj(o, dmgDt); break; } }
    this.beamOn = true; this.beamX = mz.x + ca * len; this.beamY = mz.y + sa * len;
    if (Math.random() < 0.5) this.glow.spawn(this.beamX, this.beamY, 0.3, 0, 1, 0, 0.12, 1.2, 0xff3a6a);
  }
  private flame(mz: { x: number; y: number }, dmgDt: number, gun: Gun) {
    const F = this.heroFace;
    for (let k = 0; k < 2; k++) { const a = this.aim + (Math.random() - 0.5) * gun.spread; this.glow.spawn(mz.x, mz.y, 0.2, Math.cos(a) * F * gun.speed * (0.7 + Math.random() * 0.4), Math.sin(a) * gun.speed + 1, 0, 0.5, 1.4, Math.random() < 0.5 ? 0xff7a1a : 0xffc040, -2, 2.5, 0.6); }
    for (const f of this.foes) {
      if (!f.on || f.dead || f.spawnT > 0.25) continue;
      const b = box(this, f), cy = f.flyer ? f.y : f.y + b.h * 0.5, dx = (f.x - mz.x) * F, dy = cy - mz.y;
      if (dx > -0.3 && dx < gun.range && Math.abs(Math.atan2(dy, dx) - this.aim) < gun.spread + 0.25) { this.damage(f, dmgDt, F, false, true); f.burn = Math.max(f.burn, 1.5); }
    }
    for (const o of this.objs) if (o.on && !o.done && (o.x - mz.x) * F > 0 && Math.abs(o.x - mz.x) < gun.range && o.kind !== "relic" && o.kind !== "beacon" && o.kind !== "chest") this.hitObj(o, dmgDt);
  }
  private arc(mz: { x: number; y: number }, dmg: number, gun: Gun) {
    const P = this.arcPts; P.length = 0; P.push(mz.x, mz.y);
    let cx = mz.x, cy = mz.y; const hit: number[] = [];
    for (let j = 0; j <= gun.pierce; j++) {
      let best: Foe | null = null, bd = j === 0 ? gun.range : 6.5;
      for (const f of this.foes) {
        if (!f.on || f.dead || f.spawnT > 0.25 || hit.includes(f.id)) continue;
        const b = box(this, f), fy = f.flyer ? f.y : f.y + b.h * 0.5, d = Math.hypot(f.x - cx, fy - cy);
        if (j === 0 && (f.x - this.hx) * this.heroFace < -0.5) continue;
        if (d < bd) { bd = d; best = f; }
      }
      if (!best) break;
      const b = box(this, best), fy = best.flyer ? best.y : best.y + b.h * 0.5;
      hit.push(best.id); this.damage(best, dmg * (j === 0 ? 1 : 0.75), this.heroFace, false); best.stun = Math.max(best.stun, 0.15);
      cx = best.x; cy = fy; P.push(cx, cy);
    }
    if (P.length === 2) { P.push(mz.x + this.heroFace * gun.range * 0.6, mz.y + Math.sin(this.aim) * 3); const t = this.target(); if (t) { const o = this.objs.find((q) => q.on && !q.done && Math.abs(q.x - t.x) < 0.1); if (o) this.hitObj(o, dmg); } }
    this.arcT = 0.09;
  }
  private arcT = 0;
  explode(x: number, y: number, r: number, dmg: number, tint: number, hurtsHero = false) {
    this.blasts.boom(x, y, 0.3, Math.max(1, r * 0.45), 0, 0, 0, 0);
    if (tint) this.glow.burst(x, y, 0.3, 14, r * 2.5, 0.5, 1.4, tint);
    sfx(r > 3.5 ? "boom_big" : "boom", { pan: this.pan(x), rate: 0.9 + Math.random() * 0.2 });
    this.shake(Math.min(0.7, r * 0.12));
    this.multiT = 0.35;
    for (const f of this.foes) {
      if (!f.on || f.dead) continue;
      const b = box(this, f), fy = f.flyer ? f.y : f.y + b.h * 0.5, d = Math.hypot(f.x - x, fy - y);
      if (d < r + b.w) { this.damage(f, dmg * (1 - Math.min(0.6, d / (r + 1) * 0.6)), Math.sign(f.x - x) || 1, true); if (!f.boss && !f.dead) { f.vx = Math.sign(f.x - x) * 7; f.vy = 7; f.grounded = false; } }
    }
    for (const o of this.objs) if (o.on && !o.done && (o.kind === "crate" || o.kind === "hazard" || o.kind === "spawner" || o.kind === "cage" || o.kind === "tower") && Math.hypot(o.x - x, o.y + 0.5 - y) < r + 0.6) this.hitObj(o, dmg * (o.kind === "spawner" ? 0.6 : 1));
    if (hurtsHero && Math.hypot(this.hx - x, this.hy + 1 - y) < r * 0.8) this.hurt(this.maxHp * 0.12, x, true);
  }
  damage(f: Foe, d: number, dir: number, big: boolean, quiet = false) {
    if (f.dead || !f.on) return;
    if (f.boss && f.stun > 0) d *= 1.5;
    f.hp -= d; f.flash = 0.08;
    if (!quiet || Math.random() < 0.08) this.popNum(f, d, big);
    if (!f.boss && !quiet && f.kind !== "brute") { f.vx += dir * (big ? 3 : 0.8); }
    if (!quiet && Math.random() < 0.5) sfx("hit", { pan: this.pan(f.x), rate: 0.8 + Math.random() * 0.5, gain: 0.6 });
    if (f.hp <= 0) this.kill(f, dir, false);
  }
  kill(f: Foe, dir: number, blew: boolean) {
    if (f.dead) return;
    f.dead = true; f.deadT = 0; f.hp = 0;
    const b = box(this, f), cy = f.flyer ? f.y : f.y + b.h * 0.5;
    const pan = this.pan(f.x);
    if (f.boss) { this.bossDown(f); return; }
    if (f.kind === "fuse") { this.explode(f.x, f.y + 0.5, 2.8, FOES.fuse.dmg * 3 * this.dmgMul, 0); if (Math.abs(this.hx - f.x) < 2.6 && Math.abs(this.hy - f.y) < 2) this.hurt(FOES.fuse.dmg * this.dmgK, f.x); }
    // burst into little cubes in the monster's colours
    const cols = MON_COL[f.kind] ?? [0x888888];
    const n = this.phone ? 7 : 11;
    for (let i = 0; i < n * (f.elite ? 2 : 1); i++) this.blasts.debris(f.x + (Math.random() - 0.5) * b.w, cy + (Math.random() - 0.5) * b.h * 0.6, (Math.random() - 0.5) * 0.6, dir * 2 + (Math.random() - 0.5) * 6, 3 + Math.random() * 6, (Math.random() - 0.5) * 5, (0.12 + Math.random() * 0.14) * f.scale, cols[i % cols.length]);
    this.glow.spawn(f.x, cy, 0.4, 0, 0, 0, 0.2, 2.2 * f.scale, 0xffffff);
    sfx(f.kind === "jelly" ? "squish" : "pop", { pan, rate: 0.85 + Math.random() * 0.3 }); if (!blew) sfx("crunch", { pan, gain: 0.5, rate: 1 + Math.random() * 0.3 });
    // jelly splits
    if (f.kind === "jelly" && !f.small && !f.elite) for (let k = 0; k < 2; k++) { const j = this.spawnFoe("jelly", f.x + (k ? 0.6 : -0.6), { small: true }); if (j) { j.vy = 6; j.vx = (k ? 3 : -3); j.grounded = false; j.spawnT = 0; } }
    // loot
    const val = FOES[f.kind].value * (f.elite ? 12 : 1) * (f.small ? 0.5 : 1);
    this.dropCoins(f.x, cy, Math.max(1, Math.round(val * (1 + this.plan.d * 2) * (0.7 + Math.random() * 0.6) * this.heroDef().coin)));
    const r = Math.random();
    if (f.elite) { this.addObj("chest", f.x, this.land.ground(f.x), 0, 1); if (Math.random() < 0.35) this.dropItem(1, f.x, cy); }
    else if (r < 0.004) this.dropItem(1, f.x, cy);
    else if (r < 0.05) this.dropItem(2, f.x, cy);
    else if (r < 0.075) this.dropItem(3, f.x, cy);
    else if (r < 0.09) this.dropItem(4, f.x, cy);
    else if (r < 0.1) this.dropItem(5, f.x, cy);
    this.kills++; this.zoneKills++;
    if (this.kills % 25 === 0) this.opts.onKills?.(this.kills);
    this.combo++; this.comboT = 2.2; this.multi++; this.multiT = Math.max(this.multiT, 0.3);
    if (this.combo > 1 && this.combo % 10 === 0) { this.opts.onEvent({ k: "combo", n: this.combo }); sfx("combo"); }
    if (this.zone.kind === "elites" && f.elite) this.objective("Elite down!");
  }
  private shatter(x: number, y: number, hex: number, n: number, size: number) { for (let i = 0; i < n; i++) this.blasts.debris(x + (Math.random() - 0.5), y + (Math.random() - 0.5), (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 7, 3 + Math.random() * 6, (Math.random() - 0.5) * 5, size * (0.7 + Math.random() * 0.6), hex); }
  private popNum(f: Foe, d: number, big: boolean) {
    if (this.pops.length > 40) this.pops.shift();
    const b = box(this, f);
    this.pops.push({ x: f.x + (Math.random() - 0.5) * 0.6, y: (f.flyer ? f.y : f.y + b.h) + 0.3, t: 0, text: String(Math.max(1, Math.round(d))), color: big ? "#ffcf3a" : "#ffffff", big });
  }
  popText(x: number, y: number, text: string, color: string, big = false) { this.pops.push({ x, y, t: 0, text, color, big }); }

  // ---------------------------------------------------------------- monsters
  spawnFoe(kind: MonsterKind, x: number, o: { elite?: boolean; small?: boolean; drop?: boolean; boss?: BossKind } = {}): Foe | null {
    const f = this.foes.find((q) => !q.on && q !== this.bossF); if (!f) return null;
    const D = FOES[kind];
    if (!this.rigs.has(o.boss ?? kind)) { const b = monsterModel(kind, this.world); this.builds.set(kind, b); this.rigs.set(kind, new RigBatch(b, this.phone ? 26 : 34, this.monMat, this.scene)); }
    const b = this.builds.get(o.boss ?? kind)!;
    x = Math.max(this.zoneMin + 1, Math.min(this.gateX - 1.2, x));
    f.on = true; f.id = ++this.foeId; f.kind = kind; f.boss = o.boss ?? null; f.elite = !!o.elite; f.small = !!o.small;
    f.scale = o.boss ? BOSS_SCALE[o.boss] : D.scale * (o.elite ? 1.45 : 1) * (o.small ? 0.55 : 1);
    f.flyer = b.flyer;
    f.x = x; f.y = f.flyer ? this.land.ground(x) + 3 + Math.random() * 2 : this.land.ground(x);
    f.vx = 0; f.vy = 0; f.face = this.hx >= x ? 1 : -1; f.grounded = !f.flyer;
    f.max = o.boss ? 1 : D.hp * this.hpK * (o.elite ? 7 : 1) * (o.small ? 0.35 : 1); f.hp = f.max;
    f.st = 0; f.t = 0; f.cd = 0.8 + Math.random(); f.move = -1; f.ph = Math.random() * 6; f.flash = 0; f.freeze = 0; f.burn = 0; f.shell = 0; f.stun = 0; f.staggers = 0;
    f.spawnT = f.flyer || o.drop || o.boss ? 0 : 0.5; f.dead = false; f.deadT = 0; f.value = D.value; f.seed = Math.random() * 10; f.jumpCD = 0;
    f.hoverY = 0; f.tx = x; f.ty = f.y;
    if (o.drop) { f.y += 10 + Math.random() * 3; f.grounded = false; }
    if (f.spawnT > 0) { const g = this.land.ground(x); this.fx.burst(x, g + 0.1, 0.2, 6, 2.5, 0.6, 1.2, parseInt(this.world.dirt.slice(1), 16), 8, 1); }
    return f;
  }
  private separate() {
    const F = this.foes;
    for (let i = 0; i < F.length; i++) {
      const a = F[i]; if (!a.on || a.dead || a.boss) continue;
      for (let j = i + 1; j < F.length; j++) {
        const b = F[j]; if (!b.on || b.dead || b.boss || a.flyer !== b.flyer) continue;
        const dx = b.x - a.x; if (Math.abs(dx) > 0.7 || Math.abs(b.y - a.y) > 1) continue;
        const push = (0.7 - Math.abs(dx)) * 0.5 * Math.sign(dx || (i % 2 ? 1 : -1));
        a.x -= push * 0.5; b.x += push * 0.5;
      }
    }
  }
  /** what bosses call in */
  summonKinds(k: BossKind): MonsterKind[] {
    switch (k) { case "ogre": return ["mossling"]; case "slimequeen": return ["jelly"]; case "pharaoh": return ["mummy"]; case "titan": return ["yeti"]; case "wyvern": return ["glimwing"]; case "matriarch": return ["spinner"]; case "magma": return ["ember"]; case "hollow": return ["shade", "knight"]; }
  }
  summonKind(k: BossKind): MonsterKind { const l = this.summonKinds(k); return l[Math.floor(Math.random() * l.length)]; }
  private spawn(dt: number) {
    const z = this.zone, d = this.plan.d;
    if (this.gateOpen || z.kind === "boss" && !this.bossF) return;
    let alive = 0; for (const f of this.foes) if (f.on && !f.dead) alive++;
    const cap = Math.round((this.phone ? 9 : 12) + d * (this.phone ? 8 : 11) + (z.kind === "ambush" ? 3 : 0) - (z.kind === "boss" ? 6 : 0));
    // elites one at a time
    if (z.kind === "elites" && this.elitesLeft > 0) {
      this.eliteT -= dt;
      const eliteAlive = this.foes.some((f) => f.on && !f.dead && f.elite);
      if (!eliteAlive && this.eliteT <= 0) {
        this.elitesLeft--; this.eliteT = 5;
        const kinds = Object.keys(z.mix) as MonsterKind[]; const k = kinds.find((q) => q === "brute" || q === "yeti" || q === "knight" || q === "mummy") ?? kinds[0];
        const e = this.spawnFoe(k, this.hx + this.heroFace * 12, { elite: true }); if (e) { this.opts.onEvent({ k: "warn", text: "A crowned elite appears!" }); sfx("growl", { rate: 0.7, gain: 1 }); }
      }
    }
    if (alive >= cap) return;
    this.spawnT -= dt * (0.9 + d * 1.6) * z.rate * Math.min(1, 0.45 + this.zoneT / 14) * (alive < cap * 0.4 ? 1.6 : 1);
    if (this.spawnT > 0) return;
    this.spawnT = 1;
    const kinds = Object.entries(z.mix) as [MonsterKind, number][], tot = kinds.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * tot, kind = kinds[0][0];
    for (const [k, w] of kinds) { r -= w; if (r <= 0) { kind = k; break; } }
    const behind = z.kind === "ambush" ? Math.random() < 0.5 : Math.random() < 0.28;
    let x = this.hx + (behind ? -1 : 1) * this.heroFace * (13 + Math.random() * 6);
    if (x < this.zoneMin + 2 || x > this.gateX - 2) x = this.hx - (x - this.hx);
    const lq = this.land.liquidAt(x); if (lq > -90) x += 4;
    this.spawnFoe(kind, x, { elite: d > 0.15 && Math.random() < 0.015 + d * 0.02 });
  }

  // ---------------------------------------------------------------- enemy shots, bombs, warns
  enemyShot(kind: number, x: number, y: number, vx: number, vy: number, dmg: number, grav: number) {
    const s = this.eshots.find((q) => !q.on); if (!s) return;
    s.on = true; s.kind = kind; s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.dmg = dmg; s.grav = grav; s.life = 5; s.spin = 0;
  }
  private updateEShots(dt: number) {
    for (const s of this.eshots) {
      if (!s.on) continue;
      s.life -= dt; s.vy -= s.grav * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.spin += dt * 8;
      if (s.kind === 4) { const dx = this.hx - s.x, dy = this.hy + 1 - s.y, d = Math.hypot(dx, dy) || 1; s.vx += (dx / d) * 6 * dt; s.vy += (dy / d) * 6 * dt; const sp = Math.hypot(s.vx, s.vy); if (sp > 7) { s.vx *= 7 / sp; s.vy *= 7 / sp; } }
      if (s.kind === 2 && Math.random() < 0.5) this.glow.spawn(s.x, s.y, 0.2, 0, 0.5, 0, 0.3, 0.9, 0xff7a1a);
      if (s.kind === 4 && Math.random() < 0.4) this.glow.spawn(s.x, s.y, 0.2, 0, 0, 0, 0.3, 0.8, 0xc86aff);
      if (s.life <= 0 || s.y < this.land.ground(s.x) - 0.05) {
        if (s.kind === 3 || s.kind === 6) this.fx.burst(s.x, s.y + 0.2, 0.3, 6, 2, 0.5, 1, s.kind === 3 ? 0xffffff : 0x5cf2b0, 6);
        else if (s.kind === 2) this.glow.burst(s.x, s.y, 0.3, 5, 2, 0.3, 0.8, 0xff7a1a);
        s.on = false; continue;
      }
      if (Math.abs(s.x - this.hx) < 0.55 && s.y > this.hy - 0.1 && s.y < this.hy + 1.9 * this.heroScale / HERO_SCALE) {
        s.on = false;
        if (s.kind === 5) { this.webT = 1.6; sfx("web"); this.popText(this.hx, this.hy + 2.4, "Webbed!", "#e8e8f0"); }
        else this.hurt(s.dmg, s.x);
      }
    }
  }
  private updateBombs(dt: number) {
    for (const b of this.bombsL) {
      if (!b.on) continue;
      b.t += dt; b.vy -= (b.kind === "meteor" ? 6 : 24) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      const g = this.land.ground(b.x);
      if (b.kind === "meteor") { if (Math.random() < 0.8) this.glow.spawn(b.x, b.y, 0.2, 0, 1, 0, 0.35, 1.6, 0xff7a1a); if (b.y <= g) { this.explode(b.x, g + 0.5, 4, BOMBS.find((q) => q.id === "airstrike")!.dmg * this.dmgMul * this.heroDef().bomb, 0); b.on = false; } continue; }
      if (b.y <= g + 0.17) { b.y = g + 0.17; if (b.vy < 0) b.vy = -b.vy * 0.4; b.vx *= 0.7; if (Math.abs(b.vy) > 2) sfx("land", { gain: 0.3, rate: 1.6 }); }
      if (b.t >= b.fuse) {
        b.on = false;
        const def = BOMBS.find((q) => q.id === b.kind), m = this.dmgMul * this.heroDef().bomb;
        if (b.kind === "freeze") { this.glow.burst(b.x, b.y, 0.3, 26, 8, 0.6, 1.6, 0x9af2ff); sfx("freeze", { pan: this.pan(b.x) }); for (const f of this.foes) if (f.on && !f.dead && Math.abs(f.x - b.x) < 6) { f.freeze = f.boss ? 1.5 : 4; this.damage(f, def!.dmg * m, 1, true); } }
        else if (b.kind === "cluster") { this.explode(b.x, b.y, 3, def!.dmg * m, 0); for (let k = 0; k < 5; k++) { const c = this.bombsL.find((q) => !q.on); if (!c) break; c.on = true; c.kind = "bomblet"; c.x = b.x; c.y = b.y + 0.3; c.vx = (k - 2) * 2.6; c.vy = 7 + Math.random() * 2; c.t = 0; c.fuse = 0.7 + Math.random() * 0.4; } }
        else if (b.kind === "bomblet") this.explode(b.x, b.y, 2.4, 120 * m, 0);
        else this.explode(b.x, b.y, def ? def.radius : 3, (def ? def.dmg : 150) * m, 0, b.kind === "tnt");
      } else if (b.kind === "tnt" && Math.random() < 0.5) this.glow.spawn(b.x, b.y + 0.4, 0.2, 0, 2, 0, 0.3, 0.6, 0xffd23a);
    }
  }
  warn(x: number, w: number, t: number, dmg: number, kind: string) {
    const o = this.warns.find((q) => !q.on); if (!o) return;
    o.on = true; o.x = x; o.w = w; o.t = t; o.max = t; o.dmg = dmg; o.kind = kind; o.line = false; this.lastWarnX = x;
  }
  warnLine(x0: number, x1: number, t: number, dmg: number, y = -999) {
    const o = this.warns.find((q) => !q.on); if (!o) return;
    o.on = true; o.x = Math.min(x0, x1); o.x1 = Math.max(x0, x1); o.w = Math.abs(x1 - x0); o.t = t; o.max = t; o.dmg = dmg; o.kind = "line"; o.line = true; o.y = y; this.lastWarnX = x1;
  }
  warnX() { return this.lastWarnX; }
  private updateWarns(dt: number) {
    for (const o of this.warns) {
      if (!o.on) continue;
      o.t -= dt;
      if (o.t > 0) continue;
      o.on = false;
      if (o.line) continue; // lines are dangerous while the move runs (handled by the move)
      const g = this.land.ground(o.x);
      const hit = Math.abs(this.hx - o.x) < o.w / 2 && this.hy < g + 2.6;
      switch (o.kind) {
        case "boulder": this.blasts.boom(o.x, g + 0.5, 0.3, 1.4, 0, 0, 0, 2); this.shatter(o.x, g + 0.6, parseInt(this.world.stone.slice(1), 16), 8, 0.3); sfx("slam", { pan: this.pan(o.x), gain: 0.6 }); break;
        case "icicle": case "ice": this.glow.burst(o.x, g + 0.5, 0.3, 12, 5, 0.5, 1.2, 0x9af2ff); this.shatter(o.x, g + 0.5, 0xbfe8ff, 8, 0.22); sfx("freeze", { pan: this.pan(o.x), gain: 0.6 }); break;
        case "slime": this.fx.burst(o.x, g + 0.5, 0.3, 10, 4, 0.6, 1.4, 0x5cf2b0, 8); sfx("squish", { pan: this.pan(o.x) }); break;
        case "lava": this.blasts.boom(o.x, g + 0.6, 0.3, 1.6, 0, 6, 0, 0); break;
        case "crystal": this.glow.burst(o.x, g + 1, 0.3, 12, 5, 0.5, 1.2, 0xff4fd8); this.shatter(o.x, g + 0.8, 0xff4fd8, 8, 0.2); sfx("shatter", { pan: this.pan(o.x), gain: 0.6 }); break;
        default: this.blasts.boom(o.x, g + 0.3, 0.3, Math.min(2.4, o.w * 0.35), 0, 0, 0, 2); break;
      }
      if (hit) this.hurt(o.dmg, o.x);
      for (const f of this.foes) if (f.on && !f.dead && !f.boss && Math.abs(f.x - o.x) < o.w / 2) this.damage(f, 60 * this.dmgMul, Math.sign(f.x - o.x), true, true);
    }
  }
  bossBeam(f: Foe, y: number) {
    const x0 = f.x - 14, x1 = f.x + 14;
    this.beamFrom = { x0, x1, y, t: 0.08 };
    if (this.hy < y && this.hy + 1.9 > y && this.hx > x0 && this.hx < x1) this.hurt(26 * this.dmgK * 0.25, f.x);
  }
  private beamFrom: { x0: number; x1: number; y: number; t: number } | null = null;
  tornado(x: number, dmg: number) {
    this.tornadoX = x; this.tornadoT = 0.1;
    if (Math.random() < 0.6) this.fx.spawn(x + (Math.random() - 0.5), this.land.ground(x) + Math.random() * 4, 0.3, (Math.random() - 0.5) * 3, 2, 0, 0.6, 1.4, 0xe0c080, 0, 1, 1, 0.6);
    if (Math.abs(this.hx - x) < 1.2) this.hurt(dmg, x);
  }
  shake(k: number) { if (!this.reduced) this.shakeK = Math.max(this.shakeK, k); }
  pan(x: number) { return Math.max(-1, Math.min(1, (x - this.camPos.x) / 14)); }

  // ---------------------------------------------------------------- zone objects
  private updateObjs(dt: number) {
    for (const o of this.objs) {
      if (!o.on) continue;
      o.t += dt; if (o.hit > 0) o.hit -= dt;
      if (o.kind === "spawner" && !o.done) {
        o.cd -= dt * (0.8 + this.plan.d);
        let alive = 0; for (const f of this.foes) if (f.on && !f.dead) alive++;
        if (o.cd <= 0 && Math.abs(o.x - this.hx) < 24 && alive < 26) {
          o.cd = 4.6 - this.plan.d * 1.8 + Math.random();
          const kinds = Object.keys(this.zone.mix) as MonsterKind[];
          this.spawnFoe(kinds[Math.floor(Math.random() * kinds.length)], o.x + (Math.random() < 0.5 ? -1.4 : 1.4), { drop: false });
          this.glow.burst(o.x, o.y + 1.2, 0.3, 8, 3, 0.4, 1, 0xff3a3a); sfx("spawn", { pan: this.pan(o.x), gain: 0.5 });
        }
      }
      if (o.kind === "tower" && o.fall > 0) {
        o.fall += dt * 0.9;
        if (o.fall > 1 && !o.done) o.done = true;
        if (o.fall >= 1 && o.fall - dt * 0.9 < 1) {
          // it crashes down
          this.shake(0.8); this.blasts.boom(o.x - 4, o.y + 1, 0.3, 2, 0, 0, 0, 2); this.shatter(o.x - 4, o.y + 1.5, 0x5a4a5a, 20, 0.35);
          for (const f of this.foes) if (f.on && !f.dead && f.x < o.x && f.x > o.x - 9) this.damage(f, 400 * this.dmgMul, -1, true);
          this.objective("Tower down!"); this.dropCoins(o.x - 3, o.y + 2, 30);
        }
        if (o.fall > 1.6) o.on = false;
      }
      if (o.kind === "relic" && !o.done && Math.abs(this.hx - o.x) < 0.9 && Math.abs(this.hy + 0.9 - o.y) < 1.4) {
        o.done = true; o.on = false; this.glow.burst(o.x, o.y, 0.3, 18, 5, 0.6, 1.4, 0xffe27a); sfx("relic"); this.objective("Relic found!"); this.addCoins(10);
      }
      if (o.kind === "chest" && !o.done && Math.abs(this.hx - o.x) < 1 && Math.abs(this.hy - o.y) < 1.5) {
        o.done = true; o.t = 0; sfx("chest"); this.dropCoins(o.x, o.y + 1, Math.round(30 * (1 + this.plan.d * 3))); if (Math.random() < 0.5) this.dropRandom(o.x, o.y + 1.2); else this.dropItem(5, o.x, o.y + 1.2);
      }
      if (o.kind === "chest" && o.done && o.t > 2.5) o.on = false;
      if (o.kind === "beacon") {
        const near = Math.abs(this.hx - o.x) < 4.5 && this.mode === "play", close = Math.abs(this.hx - o.x) < 9;
        if (close && !near && !this.gateOpen) this.beaconCharge += dt * 0.4;
        if (near && !this.gateOpen) { this.beaconCharge += dt; if (Math.random() < dt * 8) this.glow.spawn(o.x + (Math.random() - 0.5) * 3, o.y + 0.2, 0.3, 0, 3, 0, 0.8, 1, 0x7ae8ff); if (Math.floor(this.beaconCharge) !== Math.floor(this.beaconCharge - dt) && Math.floor(this.beaconCharge) % 4 === 0) sfx("beacon", { gain: 0.5 }); }
        // monsters next to it hurt it
        let biting = 0; for (const f of this.foes) if (f.on && !f.dead && Math.abs(f.x - o.x) < 2) biting++;
        if (biting) { o.hp -= biting * 6 * this.dmgK * dt; o.hit = 0.1; }
        if (o.hp <= 0) { o.hp = o.max; this.beaconCharge = Math.max(0, this.beaconCharge - this.zone.goal * 0.18); this.blasts.boom(o.x, o.y + 2, 0.3, 1.6); this.opts.onEvent({ k: "fail", why: "The beacon overloaded and lost some charge!" }); sfx("fail", { gain: 0.6 }); }
      }
    }
  }
  private updateTurret(dt: number) {
    if (this.turretT <= 0) return;
    this.turretT -= dt; this.turretCD -= dt;
    if (this.turretCD > 0) return;
    let best: Foe | null = null, bd = 16;
    for (const f of this.foes) { if (!f.on || f.dead) continue; const d = Math.abs(f.x - this.turretX); if (d < bd) { bd = d; best = f; } }
    if (!best) return;
    this.turretCD = 0.16;
    const b = box(this, best), ty = best.flyer ? best.y : best.y + b.h * 0.5, a = Math.atan2(ty - (this.turretY + 0.9), best.x - this.turretX);
    this.fire(this.turretX + Math.cos(a) * 0.7, this.turretY + 0.9, Math.cos(a) * 40, Math.sin(a) * 40, 30 * this.dmgMul, 0, 0, 0.8, 0, "#7ae8ff", 0.6);
    sfx("gun_smg", { gain: 0.4, rate: 1.3, pan: this.pan(this.turretX) });
  }
  private zoneLogic(dt: number) {
    const z = this.zone;
    const [p] = this.progress();
    if (z.kind !== "boss" && p >= 1 && !this.gateOpen) this.zoneDone();
    if (this.gateOpen) {
      this.gateT += dt;
      // walking past the gate starts the next zone
      if (this.zoneI + 1 < this.plan.zones.length && this.hx > this.land.zones[this.zoneI].gate + 1.5) this.startZone(this.zoneI + 1);
    }
    // the boss's portal pulls you in
    if (this.portalX > -900) {
      this.portalT += dt;
      if (Math.abs(this.hx - this.portalX) < 1.2 || this.portalT > 3.2) { this.mode = "stageEnd"; this.endT = 2.4; this.cine = { kind: "stageEnd", t: 0, dur: 2.4, x: this.portalX, y: this.land.ground(this.portalX), x2: 0, y2: 0 }; sfx("portal"); }
    }
  }

  // ---------------------------------------------------------------- items
  private dropCoins(x: number, y: number, n: number) {
    const big = n > 12 ? Math.floor(n / 10) : 0, small = Math.min(14, n - big * 10);
    for (let i = 0; i < big + Math.max(1, Math.round(small / 2)); i++) {
      const it = this.items.find((q) => !q.on); if (!it) return;
      it.on = true; it.kind = 0; it.x = x; it.y = y; it.vx = (Math.random() - 0.5) * 5; it.vy = 5 + Math.random() * 4; it.t = 0;
      it.val = i < big ? 10 : Math.max(1, Math.round(small / Math.max(1, Math.round(small / 2))));
    }
  }
  /** 1 heart, 2 medkit, 3 power, 4 bomb pack, 5 power gun crate */
  private dropItem(kind: number, x: number, y: number) {
    const it = this.items.find((q) => !q.on); if (!it) return;
    it.on = true; it.kind = kind; it.x = x; it.y = y; it.vx = (Math.random() - 0.5) * 2; it.vy = 6; it.t = 0; it.val = 1;
    it.pw = POWERS[Math.floor(Math.random() * POWERS.length)]; it.gun = POWER_GUNS[Math.floor(Math.random() * POWER_GUNS.length)];
  }
  private dropRandom(x: number, y: number) { const r = Math.random(); this.dropItem(r < 0.15 ? 1 : r < 0.45 ? 2 : r < 0.75 ? 3 : r < 0.9 ? 4 : 5, x, y); }
  private updateItems(dt: number) {
    for (const it of this.items) {
      if (!it.on) continue;
      it.t += dt;
      if (it.t > 0.3 && Math.abs(it.vx) + Math.abs(it.vy) > 0 && it.t > 0.31) { /* magnet pull handled by the hero */ }
      it.vy -= 22 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.vx *= 1 - Math.min(1, dt * 2);
      const g = this.land.floor(it.x, it.y + 0.3, 0.1, 0.3) + 0.35;
      if (it.y < g) { it.y = g; it.vy = Math.abs(it.vy) > 3 ? -it.vy * 0.4 : 0; it.vx *= 0.6; }
      if (it.t > (it.kind === 0 ? 14 : 22)) it.on = false;
    }
  }
  private pickup(it: Item) {
    it.on = false;
    switch (it.kind) {
      case 0: this.addCoins(it.val); sfx(it.val >= 10 ? "coin_big" : "coin", { rate: 0.95 + Math.random() * 0.15 }); break;
      case 1: this.lives = Math.min(5, this.lives + 1); this.opts.onLives(this.lives); sfx("life"); this.opts.onEvent({ k: "pickup", what: "Extra life!" }); this.popText(this.hx, this.hy + 2.6, "+1 LIFE", "#ff5a7a", true); break;
      case 2: this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4); sfx("medkit"); this.popText(this.hx, this.hy + 2.6, "+HEALTH", "#7aff9a"); break;
      case 3: this.powers[it.pw] = POWER_SECS[it.pw]; sfx("power"); this.opts.onEvent({ k: "pickup", what: POWER_NAME[it.pw] }); this.popText(this.hx, this.hy + 2.6, POWER_NAME[it.pw].toUpperCase(), POWER_COLOR[it.pw], true); break;
      case 4: this.bombs = Math.min(bombCap(this.opts.upgrades.bombs ?? 0) + 2, this.bombs + 2); this.opts.onBombs(this.bombs); sfx("power", { rate: 1.2 }); this.popText(this.hx, this.hy + 2.6, "+2 BOMBS", "#ffb21e"); break;
      case 5: { this.powerGun = it.gun; this.powerGunT = 25; this.setGun(this.gunId); const g = GUNS.find((q) => q.id === it.gun)!; sfx("equip", { rate: 0.8 }); this.opts.onEvent({ k: "pickup", what: `${g.name} for 25 seconds!` }); this.popText(this.hx, this.hy + 2.6, g.name.toUpperCase(), "#ffd23a", true); break; }
    }
  }
  addCoins(n: number) { this.coins += n; }
  private updateRunners(dt: number) {
    for (const r of this.runners) { if (!r.on) continue; r.t += dt; r.x += r.face * 5 * dt; r.y = this.land.ground(r.x); if (r.t > 2.6) { r.on = false; this.glow.burst(r.x, r.y + 0.8, 0.3, 10, 3, 0.5, 1, 0xffe27a); } }
  }

  // ---------------------------------------------------------------- the boss
  private spawnBoss() {
    const k = this.plan.boss.kind, zs = this.land.zones[this.zoneI];
    const f = this.spawnFoe(this.summonKinds(k)[0], Math.min(zs.x1 - 8, this.hx + 15), { boss: k, drop: k !== "wyvern" })!;
    const d = this.plan.d;
    f.max = 5200 * (1 + d * 8) * BOSS_HP[k] * this.dmgMul * this.assist; f.hp = f.max; f.cd = 3.2; f.face = -1;
    this.bossF = f; this.bossName = this.plan.boss.name;
    if (!this.reduced) this.cine = { kind: "boss", t: 0, dur: 3, x: f.x, y: this.land.ground(f.x), x2: 0, y2: 0 };
    this.opts.onEvent({ k: "boss", name: this.bossName }); sfx("boss"); sfx("roar", { delay: 0.8 });
  }
  onStagger(f: Foe) { this.opts.onEvent({ k: "warn", text: `${this.bossName} is stunned — hit it hard!` }); if (!this.reduced) this.cine = { kind: "stagger", t: 0, dur: 0.8, x: f.x, y: f.y, x2: 0, y2: 0 }; sfx("roar", { rate: 1.3 }); }
  private bossDown(f: Foe) {
    this.opts.onEvent({ k: "bossDown", name: this.bossName });
    for (let i = 0; i < 8; i++) setTimeout(() => { this.blasts.boom(f.x + (Math.random() - 0.5) * 4, f.y + 1 + Math.random() * 4, 0.3, 1.6); sfx("boom", { pan: this.pan(f.x) }); }, i * 160);
    for (let i = 0; i < (this.phone ? 30 : 50); i++) this.blasts.debris(f.x + (Math.random() - 0.5) * 3, f.y + Math.random() * 5, (Math.random() - 0.5), (Math.random() - 0.5) * 10, 5 + Math.random() * 8, (Math.random() - 0.5) * 6, 0.25 + Math.random() * 0.3, BOSS_COL[f.boss!][i % 3]);
    sfx("boom_big", { pan: this.pan(f.x) }); this.shake(1);
    for (const q of this.foes) if (q.on && !q.dead && q !== f) { this.glow.burst(q.x, q.y + 0.8, 0.2, 6, 3, 0.4, 1, 0xffffff); q.on = false; }
    this.dropCoins(f.x, f.y + 2, Math.round(200 * (1 + this.plan.d * 4))); this.dropItem(1, f.x, f.y + 2.5); this.addObj("chest", f.x, this.land.ground(f.x), 0, 1);
    if (!this.reduced) this.cine = { kind: "bossDown", t: 0, dur: 3, x: f.x, y: f.y, x2: 0, y2: 0 };
    this.bossF = null;
    const px = Math.min(this.land.zones[this.zoneI].x1 - 3, f.x + 4);
    setTimeout(() => { if (this.mode !== "play") return; this.portalX = px; this.portalT = 0; sfx("portal", { rate: 0.8 }); this.opts.onEvent({ k: "radio", text: "The portal is open!" }); }, 1800);
  }
  private stageEnd(dt: number) {
    this.endT -= dt;
    // the hero is pulled into the portal
    this.hx += (this.portalX - this.hx) * Math.min(1, dt * 2.5); this.hy = this.land.ground(this.hx) + Math.max(0, 2.4 - this.endT) * 0.6;
    this.hero.x = this.hx; this.hero.y = this.hy; this.hero.anim = A.cheer; this.hero.face = 1;
    if (Math.random() < 0.6) this.glow.spawn(this.portalX + (Math.random() - 0.5) * 2, this.hy + Math.random() * 3, 0.2, 0, 1, 0, 0.6, 1.2, 0xc86aff);
    if (this.endT <= 0) {
      const coins = Math.round(150 * (1 + this.plan.d * 4));
      this.addCoins(coins); this.opts.onCoins(this.coins);
      this.opts.onEvent({ k: "stageDone", n: this.stage, name: this.plan.name, coins });
      sfx("stage_clear");
      this.opts.onCheckpoint(this.stage + 1, 0);
      this.load(this.stage + 1, 0, "intro");
    }
  }

  // ---------------------------------------------------------------- camera
  private camera_(rdt: number) {
    const portrait = this.h > this.w * 1.05;
    const fov = portrait ? 60 : 40;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.resize(); }
    let crowd = 0; for (const f of this.foes) if (f.on && !f.dead && Math.abs(f.x - this.hx) < 14) crowd++;
    this.zoom += ((Math.min(3, crowd * 0.18) + (this.bossF ? 2.5 : 0)) - this.zoom) * Math.min(1, rdt * 1.2);
    const D = (portrait ? 18.5 : 16.5) + this.zoom;
    this.lead += (this.heroFace * (portrait ? 1.2 : 2.6) - this.lead) * Math.min(1, rdt * 1.6);
    this.camY += (this.hy - this.camY) * Math.min(1, rdt * (Math.abs(this.hy - this.camY) > 3 ? 5 : 2.5));
    let px = this.hx + this.lead - 1.8, py = this.camY + (portrait ? 6.6 : 3.9), pz = D, lx = this.hx + this.lead, ly = this.camY + (portrait ? 4.6 : 2.1);
    const lz = 0;
    if (this.bossF && this.mode === "play") { const mid = (this.hx + this.bossF.x) / 2; lx = lx * 0.6 + mid * 0.4; px = lx - 1.8; ly += 0.8; }
    const c = this.cine;
    if (c) {
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u);
      switch (c.kind) {
        case "intro": { const k = 1 - e; px = px + (c.x - px) * k * 0.6 - k * 6; py = py + k * 13; pz = pz + k * 10; lx = lx + k * 6; ly = ly + k * 3; break; }
        case "gate": { const k = u < 0.75 ? Math.min(1, u / 0.25) : 1 - (u - 0.75) / 0.25; lx = lx + (c.x - lx) * k; ly = ly + (c.y + 3 - ly) * k; px = lx - 4 * k - 1.8 * (1 - k); py = ly + 2.5; pz = D - 4 * k; break; }
        case "boss": { const k = u < 0.8 ? Math.min(1, u / 0.2) : 1 - (u - 0.8) / 0.2; const bx = this.bossF ? this.bossF.x : c.x; lx = lx + (bx - lx) * k; ly = ly + (this.camY + 3.5 - ly) * k; px = lx + 3 * k - 1.8 * (1 - k); py = this.camY + 1.2 * k + (1 - k) * (py - this.camY); pz = D - 5 * k; break; }
        case "bossDown": { const a = u * 1.4 - 0.7; lx = c.x; ly = c.y + 2; px = c.x + Math.sin(a) * 11; pz = Math.cos(a) * 11 + 2; py = c.y + 3.5; break; }
        case "stageEnd": { lx = c.x; ly = c.y + 2; px = c.x - 2; py = c.y + 3 + e * 8; pz = D - 4 + e * 10; break; }
        case "down": { lx = this.hero.p[4]; ly = this.hero.p[5] + 0.6; px = lx - 1; py = ly + 2.2; pz = 9; break; }
        case "stagger": { const k = Math.sin(u * Math.PI); pz = D - 3 * k; break; }
        case "punch": { const k = Math.sin(u * Math.PI); pz = D - 2.2 * k; break; }
      }
    }
    if (this.mode === "attract") { const t = this.time * 0.12; px = this.hx + Math.sin(t) * 4 - 2; py = this.hy + 4.5; pz = D + 2; lx = this.hx + 3; ly = this.hy + 2.2; }
    const k = c && (c.kind === "bossDown" || c.kind === "down" || c.kind === "stageEnd") ? Math.min(1, rdt * 3) : Math.min(1, rdt * 4.5);
    this.camPos.lerp(tmpV.set(px, py, pz), k); this.camLook.lerp(tmpV.set(lx, ly, lz), k);
    if (this.mode === "intro" && c && c.t < 0.05) { this.camPos.set(px, py, pz); this.camLook.set(lx, ly, lz); }
    this.camera.position.copy(this.camPos);
    if (this.shakeK > 0) { this.shakeK = Math.max(0, this.shakeK - rdt * 2.4); const s = this.shakeK * 0.35; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s; }
    this.camera.lookAt(this.camLook);
    // the sun's shadow box follows the hero
    this.sunL.position.set(this.hx - 8, this.hy + 16, 22); this.sunL.target.position.set(this.hx, this.hy, 0);
  }

  // ---------------------------------------------------------------- drawing
  private pose = newPose();
  private draw() {
    const T = this.time;
    // hero, gun, jetpack
    this.figs.draw();
    const heroOn = this.mode !== "down" && !this.hero.rag;
    this.gunMesh.visible = heroOn; this.jetMesh.visible = heroOn;
    if (heroOn) {
      const P = this.hero.p, s = this.heroScale, F = this.heroFace;
      tmpE.set(0, F > 0 ? 0 : Math.PI, this.aim + this.recoil * 0.3, "YXZ"); tmpQ.setFromEuler(tmpE);
      this.gunMesh.matrix.compose(tmpV.set(P[12], P[13], 0.16 * F), tmpQ, tmpS.set(s * 1.25, s * 1.25, s * 1.25));
      const nx = P[2], ny = P[3], hx = P[4], hy = P[5], lean = Math.atan2(nx - hx, ny - hy);
      tmpE.set(0, F > 0 ? 0 : Math.PI, -lean * F, "YXZ"); tmpQ.setFromEuler(tmpE);
      this.jetMesh.matrix.compose(tmpV.set((nx + hx) / 2 - F * 0.2 * s, (ny + hy) / 2 + 0.05, 0), tmpQ, tmpS.set(s * 1.15, s * 1.15, s * 1.15));
      if (this.powers.shield > 0 && Math.random() < 0.5) this.glow.spawn(this.hx + (Math.random() - 0.5) * 1.6, this.hy + Math.random() * 2, 0.4, 0, 0.5, 0, 0.3, 0.7, 0x5ad8ff);
    }
    // monsters
    for (const r of this.rigs.values()) r.begin();
    let crowns = 0; const p = this.pose;
    for (const f of this.foes) {
      if (!f.on) continue;
      const rig = this.rigs.get(f.boss ?? f.kind); if (!rig) continue;
      poseReset(p);
      p.x = f.x; p.y = f.y; p.z = f.boss ? -0.3 : ((f.id * 37) % 9) / 9 * 1.1 - 0.55; p.s = f.scale;
      p.yaw = f.face > 0 ? -0.38 : Math.PI + 0.38;
      const moving = Math.abs(f.vx) > 0.3;
      const k = f.kind, B = f.boss;
      if (B === "slimequeen" || (!B && k === "jelly")) poseHop(p, T + f.seed, f.grounded ? 0 : 1);
      else if (B === "wyvern" || (!B && (k === "glimwing"))) { if (B) poseFlap(p, T + f.seed, 5, 0.5, -0.3); else poseFlap(p, T + f.seed, 16); }
      else if (!B && (k === "spinner" || k === "clacker")) { if (moving) poseScuttle(p, f.ph * 6); if (k === "clacker" && f.shell > 0) { p.sy = 0.7; } }
      else if (!B && k === "mummy") poseShamble(p, f.ph * 4);
      else if (!B && (k === "ember" || k === "shade")) { p.y += Math.sin(T * 3 + f.seed) * 0.12; p.ex = T * 3; p.aL = 0.3 + Math.sin(T * 2 + f.seed) * 0.2; p.aR = -0.2; }
      else if (moving || !f.grounded) poseWalk(p, f.ph * (B ? 4 : 7) * (k === "brute" ? 0.7 : 1), Math.min(1, Math.abs(f.vx) / 2));
      // attacks
      if (!B) {
        if ((k === "mossling" || k === "knight" || k === "clacker" || k === "mummy") && f.st >= 1) poseSwing(p, f.st === 1 ? 0 : f.t / 0.4);
        if (k === "brute" && f.st >= 1) poseSlam(p, f.st === 1 ? f.t / FOES.brute.wind * 0.6 : 0.6 + f.t);
        if (k === "skulker") poseAim(p, f.st >= 1 ? 1 : 0.3);
        if (k === "yeti" && f.st >= 1) poseThrow(p, f.st === 1 ? f.t / FOES.yeti.wind * 0.5 : 0.5 + f.t * 2);
        if (k === "knight" && f.st === 0) { p.aL = 0.7; }
        if (k === "fuse" && f.st === 1) { p.s *= 1 + Math.sin(T * 40) * 0.05 + f.t * 0.3; p.r = p.g = 1 + f.t * 2; }
      } else if (f.st === 1 || f.stun > 0) {
        if (f.stun > 0) { p.pitch = 0.3; p.lean = 0.5; p.headPitch = 0.4; p.aL = p.aR = -0.2; p.roll = Math.sin(T * 6) * 0.08; }
        else if (B === "ogre" || B === "titan" || B === "magma") poseSlam(p, Math.min(1, f.t / 1.2));
        else if (B === "pharaoh" || B === "hollow") poseSwing(p, Math.min(1, f.t));
      }
      if (f.flash > 0) { p.r = p.g = p.b = 2.2; }
      else if (f.freeze > 0) { p.r = 0.7; p.g = 1.1; p.b = 1.6; }
      else if (f.elite) { p.r = 1.15; p.g = 1.05; p.b = 0.85; }
      if (f.spawnT > 0 && !f.flyer) poseFlinch(p, 0.6);
      if (f.dead) poseDie(p, f.deadT);
      rig.add(p);
      if (f.elite && crowns < 12) { tmpM.makeTranslation(0, (this.builds.get(k)!.parts.head ? 0.68 : 0.6), 0); tmpM.premultiply(rig.head); this.crowns.setMatrixAt(crowns++, tmpM); }
    }
    for (const r of this.rigs.values()) r.end();
    this.crowns.count = crowns; this.crowns.instanceMatrix.needsUpdate = true;
    this.drawProps();
  }
  private drawProps() {
    const P = this.props, T = this.time, gold = tmpC.setRGB(1, 1, 1);
    P.begin();
    // items
    for (const it of this.items) {
      if (!it.on) continue;
      const bob = Math.sin(T * 4 + it.x) * 0.08, spin = T * 3 + it.x;
      if (it.kind === 0) P.coins.add(it.x, it.y + bob, 0.3, it.val >= 10 ? 1.4 : 1, spin, 0, gold);
      else if (it.kind === 1) P.hearts.add(it.x, it.y + 0.2 + bob, 0.3, 1.1, Math.sin(T * 2) * 0.5, 0, null);
      else if (it.kind === 2) P.medkits.add(it.x, it.y + 0.2 + bob, 0.3, 1, spin * 0.5, 0, null);
      else if (it.kind === 3) P.powers.add(it.x, it.y + 0.3 + bob, 0.3, 0.9, spin, spin * 0.6, tmpC2.set(POWER_COLOR[it.pw]));
      else if (it.kind === 4) P.packs.add(it.x, it.y + 0.2 + bob, 0.3, 1, spin * 0.5, 0, null);
      else P.gunCrates.add(it.x, it.y + 0.25 + bob, 0.3, 1, Math.sin(T) * 0.4, 0, null);
    }
    // zone objects
    for (const o of this.objs) {
      if (!o.on) continue;
      const hit = o.hit > 0 ? tmpC2.setRGB(2, 2, 2) : null;
      switch (o.kind) {
        case "spawner": P.spawners.add(o.x, o.y, o.z, 1, 0.35, 0, hit); { const pulse = 0.6 + Math.sin(T * 5 + o.x) * 0.25; P.spawnCore.add(o.x, o.y + 0.85, o.z, 0.9 * pulse, T, 0, tmpC2.setRGB(1, 0.2, 0.2), 0.9 * pulse, 0.9 * pulse); } break;
        case "cage": P.cages.add(o.x, o.y, o.z, 1, 0.3, 0, hit); P.villagers.add(o.x, o.y + 0.15 + Math.abs(Math.sin(T * 6 + o.x)) * 0.12, o.z, 1, 0.5 + Math.sin(T * 2) * 0.3, 0, null); break;
        case "tower": { const ang = o.fall > 0 ? Math.min(1, o.fall) ** 2 * 1.45 : 0; P.towers.add(o.x, o.y, o.z - 1, 1, 0.3, ang, null); if (o.fall === 0) P.hazards.add(o.x + 1.6, o.y, o.z + 1.2, 1, 0, 0, hit); break; }
        case "beacon": {
          P.beacon.add(o.x, o.y, o.z - 0.6, 1, 0.3, 0, null);
          const ch = Math.min(1, this.beaconCharge / this.zone.goal);
          P.beaconGlow.add(o.x, o.y + 3.3 + Math.sin(T * 2) * 0.15, o.z - 0.6, 0.6 + ch * 0.6, T * 1.5, T, tmpC2.setRGB(0.3 + ch * 0.4, 0.8, 1), 0.9 + ch * 0.6, 0.6 + ch * 0.6);
          if (Math.abs(this.hx - o.x) < 4.5) P.beaconGlow.add(o.x, o.y + 0.04, o.z, 7, 0, 0, tmpC2.setRGB(0.2, 0.6, 0.9), 0.04, 3);
          break;
        }
        case "relic": P.relics.add(o.x, o.y + Math.sin(T * 2 + o.x) * 0.2, 0, 1, T * 2, 0.3, tmpC2.setRGB(1, 0.85, 0.3)); P.relicGlow.add(o.x, o.y + Math.sin(T * 2 + o.x) * 0.2, 0, 0.9, T, 0.6, tmpC2.setRGB(0.6, 0.45, 0.1)); break;
        case "crate": P.crates.add(o.x, o.y, o.z, 1, 0.2, 0, hit); break;
        case "hazard": P.hazards.add(o.x, o.y, o.z, 1, 0.2, 0, hit); break;
        case "chest": P.chests.add(o.x, o.y, o.z, 1.2, 0.3, 0, null); break;
      }
    }
    // gates: the one ahead (closed or opening)
    const zs = this.land.zones[this.zoneI];
    if (zs && this.zone.kind !== "boss") {
      P.gates.add(zs.gate, this.land.ground(zs.gate), 0, 1, 0, 0, null);
      const open = this.gateOpen ? Math.max(0, 1 - this.gateT * 1.5) : 1;
      if (open > 0) P.gateField.add(zs.gate, this.land.ground(zs.gate) + 2.8, 0, 0.3, 0, 0, tmpC2.setRGB(1, 0.75 + Math.sin(T * 6) * 0.1, 0.2).multiplyScalar(open * 0.8), 5.4 * open + 0.01, 3.1);
    }
    // the portal
    if (this.portalX > -900) { const y = this.land.ground(this.portalX); P.portal.add(this.portalX, y, 0, 1, 0.3, 0, null); P.portalGlow.add(this.portalX, y + 2.2, 0, 0.4 + Math.sin(T * 5) * 0.05, 0.3, T * 0.5, tmpC2.setRGB(0.7, 0.3, 1), 4, 2.6); }
    // shots
    for (const s of this.shots) {
      if (!s.on) continue;
      if (s.kind === 1) P.rockets.add(s.x, s.y, 0.2, 1.2, s.vx > 0 ? 0 : Math.PI, Math.atan2(s.vy, Math.abs(s.vx)), null);
      else if (s.kind === 2) P.orbs.add(s.x, s.y, 0.2, 0.28 * s.size, T * 5, 0, tmpC2.copy(s.col).multiplyScalar(1.6));
      else P.beam(P.tracers, s.x - s.vx * 0.018, s.y - s.vy * 0.018, s.x, s.y, 0.2, 0.07 * s.size, tmpC2.copy(s.col).multiplyScalar(1.8));
    }
    if (this.beamOn) { const mz = this.muzzle(); P.beam(P.beams, mz.x, mz.y, this.beamX, this.beamY, 0.2, 0.16 + Math.sin(T * 40) * 0.03, tmpC2.setRGB(1.8, 0.4, 0.7)); P.beam(P.beams, mz.x, mz.y, this.beamX, this.beamY, 0.2, 0.06, tmpC2.setRGB(2, 2, 2)); }
    if (this.arcT > 0) {
      this.arcT -= 1 / 60;
      const A = this.arcPts;
      for (let i = 0; i + 3 < A.length; i += 2) { let x0 = A[i], y0 = A[i + 1]; for (let s = 1; s <= 4; s++) { const x1 = A[i] + (A[i + 2] - A[i]) * s / 4 + (s < 4 ? (Math.random() - 0.5) * 0.6 : 0), y1 = A[i + 1] + (A[i + 3] - A[i + 1]) * s / 4 + (s < 4 ? (Math.random() - 0.5) * 0.6 : 0); P.beam(P.beams, x0, y0, x1, y1, 0.3, 0.07, tmpC2.setRGB(0.8, 1.8, 2.2)); x0 = x1; y0 = y1; } }
    }
    if (this.beamFrom) { const b = this.beamFrom; P.beam(P.beams, b.x0, b.y, b.x1, b.y, 0.4, 0.4, tmpC2.setRGB(0.5, 1.8, 2.2)); P.beam(P.beams, b.x0, b.y, b.x1, b.y, 0.4, 0.15, tmpC2.setRGB(2, 2, 2)); b.t -= 1 / 60; if (b.t <= 0) this.beamFrom = null; }
    for (const s of this.eshots) {
      if (!s.on) continue;
      switch (s.kind) {
        case 1: P.bolts.add(s.x, s.y, 0.2, 1, s.vx > 0 ? 0 : Math.PI, Math.atan2(s.vy, Math.abs(s.vx)), null); break;
        case 2: P.orbs.add(s.x, s.y, 0.2, 0.32, s.spin, 0, tmpC2.setRGB(2, 0.9, 0.3)); break;
        case 3: P.balls.add(s.x, s.y, 0.2, 0.3, s.spin, s.spin, tmpC2.setRGB(1.3, 1.35, 1.45)); break;
        case 4: P.orbs.add(s.x, s.y, 0.2, 0.36, s.spin, 0, tmpC2.setRGB(1.3, 0.5, 2)); break;
        case 5: P.balls.add(s.x, s.y, 0.2, 0.22, s.spin, 0, tmpC2.setRGB(1.6, 1.6, 1.7)); break;
        case 6: P.balls.add(s.x, s.y, 0.2, 0.3, s.spin, s.spin, tmpC2.setRGB(0.4, 1.6, 0.8)); break;
      }
    }
    // bombs
    for (const b of this.bombsL) {
      if (!b.on) continue;
      if (b.kind === "meteor") P.boulders.add(b.x, b.y, 0.2, 1.1, b.t * 4, b.t * 3, tmpC2.setRGB(1.6, 0.7, 0.3));
      else P.bombs.add(b.x, b.y, 0.2, b.kind === "tnt" ? 2 : b.kind === "bomblet" ? 0.7 : 1, b.t * 6, b.t * 5, b.kind === "freeze" ? tmpC2.setRGB(0.6, 1.2, 1.6) : b.kind === "tnt" ? tmpC2.setRGB(1.8, 0.5, 0.4) : null);
    }
    // boss warnings
    for (const w of this.warns) {
      if (!w.on) continue;
      const a = 0.5 + Math.sin(T * 18) * 0.2, k = 1 - w.t / w.max;
      if (w.line) { const y = w.y > -900 ? w.y : this.land.ground((w.x + w.x1) / 2) + 0.06; P.warns.add((w.x + w.x1) / 2, y, 0.4, w.w, 0, 0, tmpC2.setRGB(a, 0.1, 0.1), w.y > -900 ? 3 : 1, 2.6); }
      else { const g = this.land.ground(w.x); P.warns.add(w.x, g + 0.06, 0.2, w.w, 0, 0, tmpC2.setRGB(0.6 + k * 0.4, 0.08, 0.08), 1, 2.6); }
    }
    if (this.turretT > 0) P.turret.add(this.turretX, this.turretY, 0.5, 1, this.heroFace > 0 ? 0 : Math.PI, 0, null);
    for (const r of this.runners) if (r.on) P.villagers.add(r.x, r.y + Math.abs(Math.sin(r.t * 14)) * 0.15, 0.6, 1, -Math.PI / 2 - 0.4, 0, null);
    P.end();
  }
  /** the 2D layer over the 3D view: damage numbers, labels, bars */
  private drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, k = this.dpr;
    c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    const proj = (x: number, y: number, z: number) => { tmpV.set(x, y, z).project(this.camera); return { x: (tmpV.x * 0.5 + 0.5) * W, y: (-tmpV.y * 0.5 + 0.5) * H, on: tmpV.z < 1 && tmpV.x > -1.2 && tmpV.x < 1.2 }; };
    c.textAlign = "center"; c.textBaseline = "middle";
    // numbers and words
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.t += 1 / 60; if (p.t > 0.9) { this.pops.splice(i, 1); continue; }
      const s = proj(p.x, p.y + p.t * 1.2, 0.5); if (!s.on) continue;
      const a = p.t < 0.6 ? 1 : 1 - (p.t - 0.6) / 0.3, sz = (p.big ? 22 : 15) * k * (p.t < 0.1 ? 0.7 + p.t * 3 : 1);
      c.globalAlpha = a; c.font = `900 ${sz}px system-ui, sans-serif`; c.lineWidth = 4 * k; c.strokeStyle = "rgba(10,12,20,0.85)"; c.strokeText(p.text, s.x, s.y); c.fillStyle = p.color; c.fillText(p.text, s.x, s.y);
    }
    c.globalAlpha = 1;
    // the gate's counter
    const zs = this.land.zones[this.zoneI];
    if (zs && this.zone && this.zone.kind !== "boss" && !this.gateOpen) {
      const s = proj(zs.gate, this.land.ground(zs.gate) + 6.9, 0);
      if (s.on) { const [, lbl] = this.progress(); this.tag(c, s.x, s.y, lbl, this.zone.kind === "trail" || this.zone.kind === "ambush", k); }
    }
    // bars over objects
    for (const o of this.objs) {
      if (!o.on || o.done) continue;
      if (o.kind === "spawner" || o.kind === "cage" || o.kind === "beacon" || (o.kind === "tower" && o.fall === 0)) {
        const s = proj(o.x + (o.kind === "tower" ? 1.6 : 0), o.y + (o.kind === "spawner" ? 2.7 : o.kind === "cage" ? 2.4 : o.kind === "beacon" ? 4.4 : 1.4), 0); if (!s.on) continue;
        const frac = o.kind === "beacon" ? Math.min(1, this.beaconCharge / this.zone.goal) : o.hp / o.max;
        const bw = 60 * k, bh = 7 * k;
        c.fillStyle = "rgba(10,12,20,0.7)"; c.fillRect(s.x - bw / 2 - 2 * k, s.y - bh / 2 - 2 * k, bw + 4 * k, bh + 4 * k);
        c.fillStyle = o.kind === "beacon" ? "#7ae8ff" : o.kind === "cage" ? "#ffcf3a" : "#ff4a5a"; c.fillRect(s.x - bw / 2, s.y - bh / 2, bw * frac, bh);
        if (o.kind === "beacon") { c.fillStyle = "#ffffff"; c.font = `800 ${11 * k}px system-ui, sans-serif`; c.fillText(Math.abs(this.hx - o.x) < 4.5 ? "CHARGING" : "STAND HERE", s.x, s.y - 14 * k); }
      }
    }
  }
  private tag(c: CanvasRenderingContext2D, x: number, y: number, text: string, skull: boolean, k: number) {
    c.font = `900 ${17 * k}px system-ui, sans-serif`;
    const tw = c.measureText(text).width + (skull ? 26 * k : 0) + 22 * k, th = 32 * k;
    c.fillStyle = "rgba(14,16,28,0.78)"; roundRect(c, x - tw / 2, y - th / 2, tw, th, 9 * k); c.fill();
    c.strokeStyle = "rgba(255,207,58,0.9)"; c.lineWidth = 2 * k; c.stroke();
    let tx = x;
    if (skull) {
      const sx = x - tw / 2 + 18 * k, sy = y;
      c.fillStyle = "#f4f0e8"; c.beginPath(); c.arc(sx, sy - 2 * k, 8 * k, 0, Math.PI * 2); c.fill(); c.fillRect(sx - 5 * k, sy + 2 * k, 10 * k, 6 * k);
      c.fillStyle = "#141420"; c.fillRect(sx - 5 * k, sy - 4 * k, 4 * k, 4 * k); c.fillRect(sx + 1 * k, sy - 4 * k, 4 * k, 4 * k); c.fillRect(sx - 1 * k, sy + 3 * k, 2 * k, 4 * k);
      tx += 12 * k;
    }
    c.fillStyle = "#ffe27a"; c.fillText(text, tx, y + 1 * k);
  }
  private sendHud() {
    const [prog, progText] = this.progress();
    const g = this.gun;
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, where: whereOf(this.plan), zone: this.zoneI + 1, zones: this.plan.zones.length, kind: this.zone?.kind ?? "trail", title: this.zone?.title ?? "", prog: Math.min(1, prog), progText,
      hp: Math.max(0, this.hp), maxHp: this.maxHp, fuel: this.powers.jet > 0 ? 1 : this.fuel, lives: this.lives, coins: this.coins, bombs: this.bombs, bombCap: bombCap(this.opts.upgrades.bombs ?? 0), bomb: this.opts.bomb,
      gun: g.id, gunName: g.name, ammo: this.ammo, clip: this.clipSize(), reload: this.reloadT > 0 ? 1 - this.reloadT / g.reload : -1, powerGun: this.powerGun ? this.powerGunT : 0,
      powers: POWERS.filter((p) => this.powers[p] > 0).map((p) => ({ id: p, left: this.powers[p], secs: POWER_SECS[p] })),
      boss: this.bossF ? { name: this.bossName, hp: this.bossF.hp / this.bossF.max } : null, mode: this.mode, remix: this.plan.remix, combo: this.combo,
    });
  }

  // ---------------------------------------------------------------- autopilot (tests, clips)
  private botT = 0;
  private bot(dt: number) {
    this.botT -= dt;
    const z = this.zone; if (!z) return;
    let goal = this.gateX - 3, hold = false;
    // the job's spot
    const job = this.objs.filter((o) => o.on && !o.done && (o.kind === "spawner" || o.kind === "cage" || o.kind === "tower" || o.kind === "relic" || o.kind === "beacon")).sort((a, b) => Math.abs(a.x - this.hx) - Math.abs(b.x - this.hx))[0];
    if (job) { goal = job.kind === "relic" ? job.x : job.kind === "beacon" ? job.x : job.kind === "tower" ? job.x + 6 : job.x - this.heroFace * 5; hold = job.kind === "beacon"; }
    if (this.gateOpen) goal = this.land.zones[this.zoneI].gate + 4;
    if (this.bossF) { const bx = this.bossF.x; goal = bx + (this.hx < bx ? -8 : 8); }
    if (this.portalX > -900) goal = this.portalX;
    // dodge red marks
    let danger = false;
    for (const w of this.warns) if (w.on && (w.line ? this.hx > w.x - 1 && this.hx < w.x1 + 1 : Math.abs(this.hx - w.x) < w.w / 2 + 0.8)) danger = true;
    // monsters close: stand and shoot — but get out (jump, fly over) when they close in from both sides
    let near = 0, left = 0, right = 0;
    for (const f of this.foes) if (f.on && !f.dead && !f.flyer) { const dx = f.x - this.hx; if (Math.abs(dx) < 9) near++; if (dx < 0 && dx > -2.2) left++; if (dx > 0 && dx < 2.2) right++; }
    let ax = Math.abs(goal - this.hx) > 1.2 ? Math.sign(goal - this.hx) : 0;
    if (near >= 3 && !this.gateOpen && !danger && !hold) ax = 0;
    if (left + right >= 2 && !this.botBrave) { danger = true; ax = right > left ? -1 : 1; if (left && right) ax = Math.sign(goal - this.hx) || 1; }
    if (this.hp < this.maxHp * 0.35 && near >= 2 && !this.botBrave) { danger = true; ax = -Math.sign(goal - this.hx) || -1; }
    if (danger) { if (this.grounded) this.jumpPress(); this.jumpHeld = true; if (!ax) ax = this.bossF ? Math.sign(this.hx - this.bossF.x) || 1 : 1; } else this.jumpHeld = false;
    // jump walls and pits
    if (ax !== 0) {
      const a = Math.floor(this.hx + ax * 1.2), top = this.land.ground(a);
      const wet = this.land.liquidAt(this.hx) > -90 && this.hy < this.land.liquidAt(this.hx) + 0.3;
      if ((top > this.hy + 1.05 || this.land.liquidAt(a) > -90 || this.land.ground(a) < this.hy - 2) && (this.grounded || wet)) { this.jumpPress(); this.jumpHeld = true; }
      if (!this.grounded && (top > this.hy - 0.5 || this.land.liquidAt(Math.floor(this.hx + ax * 2)) > -90)) this.jumpHeld = true;
    }
    if (job && job.kind === "relic" && Math.abs(job.x - this.hx) < 1.5 && job.y > this.hy + 1) { if (this.grounded) this.jumpPress(); this.jumpHeld = true; }
    this.stickX = ax;
    this.fireHeld = true;
    if (near >= 6 && this.bombs > 0 && this.botT <= 0) { this.botT = 4; this.throwBomb(); }
  }

  // ---------------------------------------------------------------- housekeeping
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(2, pixelRatioFor(this.quality) * 1.15);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
    this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.camera.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.camera.fov);
  }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointer); window.removeEventListener("pointerup", this.onPointer);
    this.gov.dispose();
    this.landMesh?.dispose(); this.backdrop?.dispose();
    for (const r of this.rigs.values()) r.dispose();
    this.crowns.geometry.dispose(); this.crowns.dispose();
    this.props.dispose(); this.fx.dispose(); this.glow.dispose(); this.blasts.dispose(); this.figs.dispose();
    for (const g of this.gunGeos.values()) g.dispose(); this.jetMesh.geometry.dispose(); this.heroMat.dispose(); this.monMat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}

const POWER_NAME: Record<PowerId, string> = { shield: "Shield", rapid: "Rapid fire", double: "Double damage", magnet: "Coin magnet", jet: "Endless jetpack", giant: "Giant mode" };
const MON_COL: Partial<Record<MonsterKind, number[]>> = {
  mossling: [0x7ab04a, 0x3f8a2a, 0x6a4a2a], skulker: [0xece6d6, 0xd8d0bc, 0x5a3e26], jelly: [0x5ad84a, 0xb8ffb0, 0x3aa83a], fuse: [0xb5824a, 0x6a4426, 0xffb21e],
  glimwing: [0x4a2a6a, 0x6a4a8a, 0xffef5a], brute: [0x7d8088, 0x4a9a3a, 0x5d6068], knight: [0x9aa6b8, 0xffd84a, 0x6a7688], ember: [0xff7a1a, 0x3a1a12, 0xffd23a],
  yeti: [0xf2f6fa, 0x6a8ab8, 0xdfe8f2], spinner: [0x2a2a30, 0x3a3a48, 0xff3a3a], mummy: [0xd8c8a0, 0xb8a478, 0x59e0ff], shade: [0x2a1a3a, 0xc86aff, 0x3a2a4a], clacker: [0xe0502a, 0xff7a4a, 0x1a1a1a],
};
const BOSS_COL: Record<BossKind, number[]> = {
  ogre: [0x6a9a3a, 0x5a3e26, 0xffd84a], slimequeen: [0x4ad88a, 0xb8ffd0, 0xffd84a], pharaoh: [0xe8b83a, 0x2a4ab8, 0xc89858], titan: [0x9fd8f4, 0x5a8ab8, 0xe8f8ff],
  wyvern: [0x3a6ab8, 0xe8d08a, 0xffd84a], matriarch: [0x3a3f58, 0xff4fd8, 0x5a5f78], magma: [0x3a2420, 0xff6a12, 0xffd23a], hollow: [0x1e1630, 0xc86aff, 0x2a2040],
};
function blankFoe(): Foe {
  return { on: false, id: 0, kind: "mossling", boss: null, elite: false, small: false, x: 0, y: 0, vx: 0, vy: 0, face: 1, grounded: true, hp: 1, max: 1, scale: 1, flyer: false, st: 0, t: 0, cd: 0, move: 0, ph: 0, flash: 0, freeze: 0, burn: 0, spawnT: 0, dead: false, deadT: 0, value: 1, hoverY: 0, tx: 0, ty: 0, shell: 0, seed: 0, jumpCD: 0, staggers: 0, stun: 0 };
}
function mulberry(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
void stageLabel;
