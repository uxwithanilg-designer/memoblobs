// Jetstorm Squadron — the air war. You fly your jet over the theater (a virtual stick, the arrow keys or a mouse drag;
// boost), the guns fire by themselves when an enemy is in the sights (or on the FIRE button), missiles lock on and
// chase, bombs fall on ground targets and ships, flares lure enemy missiles away, and your wingmen fight beside you.
// Each operation is a run of phases — sweeps, interceptions, escorts, strikes, fleets, airships, defences — ending
// with a boss whose weak points come off one by one. Phase after phase plays on with no pages in between; the next
// operation starts by itself. The camera follows close behind, swings past for every phase, slows down for the big
// kills and circles the jet when an operation is won. The HUD's markers, radar, sights and lock are drawn on a 2-D
// layer above the 3-D picture; nothing is allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { World, HALF } from "./world";
import { Fx } from "./fx";
import { glowTex, puffTex, panelTex, worldUV, box, merge } from "./art/kit";
import {
  jetOf, jetGeo, flameGeo, missileModel, enemyMissileModel, bombGeo, enemyFighterGeo, bomberGeo, heliGeo, rotorGeo, airshipGeo, turretGeo, samGeo, radarGeo,
  depotGeo, bunkerGeo, gunboatGeo, destroyerGeo, battleshipGeo, carrierGeo, fortressGeo, transportGeo, baseGeo, pickGeo, JETS, type PickKind,
} from "./art/craft";
import { stagePlan, timeAt, type PhasePlan, type StagePlan, type BossKind } from "./missions";
import { theaterOf } from "./theaters";
import { gunOf, missileOf, bombOf, gunPower, maxHp, missileCap, bombCap, wingCount, type GunId, type MissileId, type BombId, type UpgradeId } from "./gear";
import { sfx, type JetSfx } from "./sound";

export type Mode = "attract" | "intro" | "play" | "phaseEnd" | "down" | "stageEnd";
export type PowerId = "rapid" | "damage" | "shield" | "overdrive" | "magnet" | "wingmen";
export const POWER_SECS: Record<PowerId, number> = { rapid: 12, damage: 12, shield: 15, overdrive: 10, magnet: 15, wingmen: 40 };
const POWERS: PowerId[] = ["rapid", "damage", "shield", "overdrive", "magnet", "wingmen"];
type Kind = "fighter" | "bomber" | "heli" | "airship" | "titan" | "gunboat" | "destroyer" | "aa" | "sam" | "radar" | "depot" | "bunker" | "wing" | "transport" | "base" | "carrier" | "battleship" | "fortress" | "turret" | "engine";

export interface Hud {
  stage: number; codename: string; phase: number; phases: number; title: string; place: string; prog: number; progText: string;
  hp: number; maxHp: number; boost: number; lives: number; coins: number; missiles: number; missileCap: number; bombs: number; bombCap: number;
  missile: MissileId; bomb: BombId; gun: GunId; lock: number; power: number; powers: { id: PowerId; left: number; secs: number }[];
  boss: { name: string; hp: number } | null; ally: { name: string; hp: number } | null; mode: Mode; remix: boolean; accent: string;
}
export type GameEvent =
  | { k: "stage"; n: number; codename: string; phases: number; fresh: boolean; restart: boolean }
  | { k: "phase"; no: number; of: number; title: string; hint: string; place: string }
  | { k: "phaseDone"; no: number; coins: number } | { k: "stageDone"; n: number; codename: string; coins: number }
  | { k: "fail"; why: string } | { k: "down"; lives: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: PickKind } | { k: "kill"; what: string; streak: number } | { k: "radio"; text: string };

export interface GameOptions {
  stage: number; phase: number; lives: number; coins: number;
  jet: string; gun: GunId; missile: MissileId; bomb: BombId; missiles: number; bombs: number; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onAmmo: (missiles: number, bombs: number) => void;
  /** a phase has started: come back here */
  onCheckpoint: (stage: number, phase: number) => void;
}
interface Unit {
  id: number; kind: Kind; kit: string; team: 0 | 1; air: boolean;
  pos: THREE.Vector3; yaw: number; pitch: number; roll: number; speed: number; scale: number;
  hp: number; max: number; alive: boolean; dying: number; slot: number;
  t: number; fireT: number; missT: number; stun: number; flash: number;
  target: Unit | null; wp: THREE.Vector3; parent: Unit | null; off: THREE.Vector3; value: number; big: boolean; weak: boolean; path: number;
  /** > 0: breaking away from your guns, toward wp */
  brk: number;
}
interface Missile { pos: THREE.Vector3; vel: THREE.Vector3; target: Unit | null; toPlayer: boolean; life: number; dmg: number; splash: number; team: 0 | 1; slot: number; heavy: boolean; decoy: THREE.Vector3 | null }
interface Bomb { pos: THREE.Vector3; vel: THREE.Vector3; kind: BombId; slot: number; t: number; sub: boolean }
interface Pickup { kind: PickKind; pos: THREE.Vector3; slot: number; t: number; value: number }
interface Zone { pos: THREE.Vector3; r: number; t: number; dps: number }

const START_LIVES = 3, MAX_LIVES = 5;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(0, 0, 0, "YXZ"), pp = new THREE.Vector3(), ss = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), bv = new THREE.Vector3(), ZAX = new THREE.Vector3(0, 0, 1);
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const fwdOf = (out: THREE.Vector3, yaw: number, pitch: number) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
/** radius a bullet must come within to hit, per kind */
const RAD: Partial<Record<Kind, number>> = { fighter: 7, wing: 7, bomber: 17, heli: 8, airship: 22, titan: 36, gunboat: 14, destroyer: 26, aa: 6, sam: 6, radar: 7, depot: 12, bunker: 8, transport: 18, base: 60, carrier: 70, battleship: 60, fortress: 60, turret: 6, engine: 7 };
const HP: Partial<Record<Kind, number>> = { fighter: 170, wing: 220, bomber: 650, heli: 220, airship: 4200, titan: 3400, gunboat: 900, destroyer: 2200, aa: 420, sam: 520, radar: 650, depot: 800, bunker: 1000, transport: 2600, base: 5200, turret: 260, engine: 380 };
const COINS: Partial<Record<Kind, number>> = { fighter: 6, bomber: 18, heli: 9, airship: 60, titan: 120, gunboat: 25, destroyer: 45, aa: 8, sam: 12, radar: 12, depot: 14, bunker: 14, turret: 10, engine: 16 };

class Kit {
  mesh: THREE.InstancedMesh; private free: number[] = []; private used: Uint8Array; private hi = -1; private cap: number;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D, cast = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = cast;
    this.cap = cap; this.used = new Uint8Array(cap);
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); this.mesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    // only the slots up to the highest one in use are drawn
    this.mesh.count = 0;
    parent.add(this.mesh);
  }
  take() {
    const i = this.free.pop() ?? -1;
    if (i >= 0) { this.used[i] = 1; if (i > this.hi) { this.hi = i; this.mesh.count = i + 1; } }
    return i;
  }
  put(i: number) {
    if (i < 0) return;
    this.mesh.setMatrixAt(i, HIDE); this.free.push(i); this.used[i] = 0; this.mesh.instanceMatrix.needsUpdate = true;
    if (i === this.hi) { while (this.hi >= 0 && !this.used[this.hi]) this.hi--; this.mesh.count = this.hi + 1; }
  }
  set(i: number, m: THREE.Matrix4) { if (i < 0) return; this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true; }
  tint(i: number, r: number, g: number, b: number) { if (i < 0 || !this.mesh.instanceColor) return; tc.setRGB(r, g, b); this.mesh.setColorAt(i, tc); this.mesh.instanceColor.needsUpdate = true; }
  clear() { this.free.length = 0; for (let i = this.cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); } this.used.fill(0); this.hi = -1; this.mesh.count = 0; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
const tc = new THREE.Color();

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera;
  world!: World; private quality: Quality; private gov: FrameGovernor; private pr: number;
  private host: HTMLElement; opts: GameOptions;
  plan!: StagePlan; phaseI = 0; stage = 1; ph!: PhasePlan;
  mode: Mode = "attract";
  private raf = 0; private last = 0; running = false; time = 0; private slow = 1;
  // the player
  p = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 80, hp: 300, max: 300, boost: 1, alive: true, inv: 0, fireT: 0, missT: 0, bombT: 0, flareT: 0, lockT: 0, lock: null as Unit | null, deadT: 0, pullUp: false, out: false };
  stick = { x: 0, y: 0 }; private keys = new Set<string>(); private boostKey = false; private fireKey = false;
  lives = START_LIVES; coins = 0; missiles = 8; bombs = 6; private phaseCoins = 0; private stageCoins = 0; private streak = 0; private streakT = 0;
  power: Record<PowerId, number> = { rapid: 0, damage: 0, shield: 0, overdrive: 0, magnet: 0, wingmen: 0 };
  pow = 1;
  // the war
  units: Unit[] = []; private nextId = 1;
  private kills = 0; private goal = 0; private spawnT = 0; private ally: Unit | null = null; private boss: Unit | null = null;
  private bullets: Float32Array; private nb = 0; private bulletN = 420;
  private missilesF: Missile[] = []; private bombsF: Bomb[] = []; private picks: Pickup[] = []; private zones: Zone[] = []; private flares: { pos: THREE.Vector3; vel: THREE.Vector3; t: number }[] = [];
  private kits: Record<string, Kit> = {};
  private tracer!: THREE.InstancedMesh; private beam!: THREE.Mesh; private beamT = 0;
  private jet!: THREE.Group; private jetMat: THREE.MeshStandardMaterial; private flame!: THREE.Mesh; private shield!: THREE.Mesh;
  readonly fx: Fx; readonly glow: Fx;
  // camera
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private cine: { kind: "intro" | "phase" | "kill" | "boss" | "end" | "down"; t: number; dur: number; at: THREE.Vector3 } | null = null; private shake = 0; private fov = 62; private killCamT = 0;
  // HUD layer
  private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D; private dpr = 1;
  /** flak can hurt you at most once in this long, however many guns are firing */
  private flakT = 0;
  private hudT = 0; private warnT = 0; private phaseT = 0; private pathPts: THREE.Vector3[] = []; private engineT = 0;
  autopilot = false;
  private w = 1; private h = 1;
  private reduced: boolean;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality();
    this.reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality);
    this.renderer.domElement.className = "js-canvas";
    host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "js-overlay"; host.appendChild(this.overlay);
    this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(62, 1, 1, 12000);
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 500 : 1200, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 420 : 860, true);
    this.bullets = new Float32Array(this.bulletN * 12);
    // ---- materials and kits
    const panel = panelTex();
    this.jetMat = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: panel, roughness: 0.42, metalness: 0.35 }), 0.4);
    const craftMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: panel, roughness: 0.5, metalness: 0.3 });
    const shipMat = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: panel, roughness: 0.6, metalness: 0.25 }), 0.05);
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const K = (key: string, g: THREE.BufferGeometry, cap: number, mat: THREE.Material = craftMat, cast = false) => { this.kits[key] = new Kit(g, mat, cap, this.scene, cast); };
    for (let v = 0; v < 3; v++) K(`fighter${v}`, enemyFighterGeo(v), 22);
    K("wing", jetGeo({ ...JETS[0], body: "#C8D0DA", accent: "#2A6AB8" }, true), 8);
    K("bomber", bomberGeo(), 14); K("heli", heliGeo(), 12); K("rotor", rotorGeo(7), 12); K("tail", rotorGeo(1.3), 12);
    K("airship", airshipGeo(1), 6); K("titan", airshipGeo(1.6, true), 1);
    K("gunboat", gunboatGeo(), 10, shipMat); K("destroyer", destroyerGeo(), 8, shipMat); K("carrier", carrierGeo(), 1, shipMat); K("battleship", battleshipGeo(), 1, shipMat); K("fortress", fortressGeo(), 1, shipMat);
    K("aa", turretGeo(1.4), 40, shipMat); K("turret", turretGeo(1.3), 40, shipMat); K("sam", samGeo(), 12, shipMat); K("radar", radarGeo(), 10, shipMat); K("depot", depotGeo(), 10, shipMat); K("bunker", bunkerGeo(), 10, shipMat);
    K("engine", merge([box(4, 4, 7, "#2A2E36", 0, 0, 0), box(3, 3, 0.4, "#FF8A3A", 0, 0, -3.6)]), 12, shipMat);
    K("transport", transportGeo(), 1); K("base", baseGeo(), 1, shipMat);
    K("missileP", missileModel(), 48); K("missileE", enemyMissileModel(), 32); K("bomb", bombGeo(), 40);
    for (const k of ["coin", "repair", "life", "missiles", "bombs", "rapid", "damage", "shield", "overdrive", "magnet", "wingmen"] as PickKind[]) K(`pick-${k}`, pickGeo(k), k === "coin" ? 60 : 8, glowMatFor(k, craftMat));
    // tracers: thin glowing bars
    const tg = new THREE.BoxGeometry(0.22, 0.22, 9);
    this.tracer = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), this.bulletN);
    for (let i = 0; i < this.bulletN; i++) { this.tracer.setMatrixAt(i, HIDE); this.tracer.setColorAt(i, new THREE.Color(1, 1, 1)); }
    this.tracer.frustumCulled = false; this.scene.add(this.tracer);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc89aff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beam.visible = false; this.scene.add(this.beam);
    void glowMat;
    // the player's jet
    this.buildJet(opts.jet);
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 14), new THREE.MeshStandardMaterial({ color: 0x7ac8ff, transparent: true, opacity: 0.22, emissive: 0x1a4a8a, depthWrite: false }));
    this.shield.visible = false; this.scene.add(this.shield);
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.missiles = opts.missiles; this.bombs = opts.bombs;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointermove", this.onPointer); window.addEventListener("pointerup", this.onPointer);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __jet: Game }).__jet = this;
  }
  private buildJet(id: string) {
    if (this.jet) { this.scene.remove(this.jet); this.jet.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); }
    const s = jetOf(id);
    this.jet = new THREE.Group();
    const body = new THREE.Mesh(jetGeo(s, true), this.jetMat); body.castShadow = true;
    this.flame = new THREE.Mesh(flameGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flame.position.z = -s.len / 2 - 0.7;
    this.jet.add(body, this.flame);
    this.scene.add(this.jet);
  }
  setJet(id: string) { this.opts.jet = id; this.buildJet(id); this.p.max = this.hullOf(id); }
  /** full health: the jet, its armour upgrades, and the war's progress (later operations hit harder, so the hull is tougher) */
  private hullOf(id: string) { return Math.round(maxHp(this.opts.upgrades.armor, jetOf(id).armor) * (1 + (this.plan?.d ?? 0) * 1.2)); }

  // ---------------------------------------------------------------- loading an operation and a phase
  load(n: number, phase: number, mode: "attract" | "intro", restart = false) {
    const fresh = this.stage !== n || !this.world;
    this.stage = n; this.plan = stagePlan(n); this.pow = gunPower(n); this.attractY = 0;
    this.phaseI = clamp(phase, 0, this.plan.phases.length - 1);
    if (fresh || mode === "intro" && restart) this.buildWorld();
    this.stageCoins = 0;
    this.setupPhase(mode);
    if (mode === "intro") {
      this.opts.onEvent({ k: "stage", n, codename: this.plan.codename, phases: this.plan.phases.length, fresh: this.phaseI === 0, restart });
      this.phaseEvent();
      sfx("start");
    }
  }
  private buildWorld() {
    this.world?.dispose();
    this.world = new World(this.scene, this.plan.theater, this.plan.n * 131 + 7, timeAt(this.plan, this.phaseI), this.quality, this.renderer.shadowMap.enabled);
  }
  private setupPhase(mode: Mode) {
    this.ph = this.plan.phases[this.phaseI];
    this.world.setTime(timeAt(this.plan, this.phaseI));
    // clear the sky
    for (const u of this.units) this.freeUnit(u);
    this.units = []; this.ally = null; this.boss = null;
    for (const m of this.missilesF) this.kits[m.team ? "missileE" : "missileP"].put(m.slot);
    for (const b of this.bombsF) this.kits.bomb.put(b.slot);
    for (const k of this.picks) this.kits[`pick-${k.kind}`].put(k.slot);
    this.missilesF = []; this.bombsF = []; this.picks = []; this.zones = []; this.flares = [];
    this.nb = 0; this.bullets.fill(0);
    this.kills = 0; this.spawnT = 1.5; this.phaseCoins = 0; this.phaseT = 0;
    const s = jetOf(this.opts.jet), p = this.p;
    p.max = this.hullOf(this.opts.jet); p.hp = p.max; p.boost = 1; p.alive = true; p.inv = 2; p.lock = null; p.lockT = 0;
    // start near our base, heading into the battle
    const b = this.world.base;
    p.pos.set(b.x * 0.9, 0, b.z * 0.9); p.pos.y = this.safeY(p.pos.x, p.pos.z, 900) + 160;
    p.yaw = Math.atan2(-b.x, -b.z); p.pitch = 0; p.roll = 0; p.speed = 85 * s.speed;
    this.camPos.copy(p.pos).add(v1.set(-Math.sin(p.yaw) * 30, 8, -Math.cos(p.yaw) * 30));
    // our side: wingmen, and what we're protecting
    const nw = wingCount(this.opts.upgrades.wings);
    for (let i = 0; i < nw; i++) { const u = this.spawn("wing", 0, v1.set(p.pos.x + (i % 2 ? 40 : -40) * (1 + Math.floor(i / 2)), p.pos.y + 10, p.pos.z - 30 - i * 15), p.yaw); u.speed = p.speed; }
    const ph = this.ph;
    if (ph.kind === "intercept" || ph.kind === "defend") { this.ally = this.spawn("base", 0, v1.set(b.x, b.y, b.z), Math.atan2(-b.x, -b.z)); }
    if (ph.kind === "escort") {
      this.ally = this.spawn("transport", 0, v1.set(b.x * 0.8, Math.max(b.y, this.world.water) + 320, b.z * 0.8), p.yaw);
      this.ally.speed = 52;
      // its route: a long loop round the theater
      this.pathPts = [];
      const a0 = Math.atan2(b.z, b.x);
      for (let k = 1; k <= 7; k++) { const a = a0 + Math.PI + (k - 4) * 0.55, r = 1600 + (k % 2) * 700; this.pathPts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
      for (const q of this.pathPts) q.y = Math.max(this.world.heightAt(q.x, q.z), this.world.water) + 330;
      this.ally.path = 0;
    }
    this.goal = ph.kind === "escort" ? this.pathPts.length : ph.kind === "boss" ? 1 : ph.count;
    if (ph.kind === "strike") this.placeGround(ph.count);
    if (ph.kind === "naval") this.placeFleet(ph.count);
    if (ph.kind === "airship") this.placeAirships(ph.count);
    if (ph.kind === "boss") this.placeBoss(this.plan.boss.kind);
    // a few pickups out along the way
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, r = 500 + Math.random() * 1600; v1.set(Math.cos(a) * r, 0, Math.sin(a) * r); v1.y = Math.max(this.world.heightAt(v1.x, v1.z), this.world.water) + 180 + Math.random() * 300; this.dropPick(v1, (["missiles", "bombs", "repair", "rapid", "damage", "shield", "overdrive", "magnet", "wingmen"] as PickKind[])[i % 9 === 0 ? 0 : Math.floor(Math.random() * 9)]); }
    this.mode = mode;
    if (mode !== "attract") { this.startCine("phase", 3.2, p.pos); }
  }
  private phaseEvent() {
    const ph = this.ph;
    this.opts.onEvent({ k: "phase", no: ph.no, of: this.plan.phases.length, title: ph.kind === "boss" ? this.plan.boss.name : ph.title, hint: ph.hint, place: ph.place });
    this.opts.onCheckpoint(this.stage, this.phaseI);
    if (ph.kind === "boss") { sfx("boss", { delay: 1.2 }); this.opts.onEvent({ k: "boss", name: this.plan.boss.name }); }
  }
  /** start playing from the menu */
  play() { if (this.mode === "attract") this.load(this.stage, this.phaseI, "intro"); }

  // ---------------------------------------------------------------- placing the enemy
  private spawn(kind: Kind, team: 0 | 1, at: THREE.Vector3, yaw = 0, kit?: string, scale = 1): Unit {
    const key = kit ?? kind;
    const k = this.kits[key];
    const hpK = team === 1 ? 1 + this.plan.d * (kind === "fighter" || kind === "bomber" || kind === "heli" ? 2.2 : 0.8) : 1;
    const u: Unit = { id: this.nextId++, kind, kit: key, team, air: ["fighter", "bomber", "heli", "airship", "titan", "wing", "transport", "fortress", "engine", "turret"].includes(kind), pos: at.clone(), yaw, pitch: 0, roll: 0, speed: 0, scale,
      hp: (HP[kind] ?? 300) * hpK, max: (HP[kind] ?? 300) * hpK, alive: true, dying: 0, slot: k ? k.take() : -1, t: Math.random() * 10, fireT: 1 + Math.random() * 2, missT: 4 + Math.random() * 6, stun: 0, flash: 0,
      target: null, wp: at.clone(), parent: null, off: new THREE.Vector3(), value: COINS[kind] ?? 5, big: ["bomber", "airship", "titan", "destroyer", "carrier", "battleship", "fortress", "transport"].includes(kind), weak: false, path: 0, brk: 0 };
    if (kind === "heli") { (u as Unit & { rotor: number; tail: number }).rotor = this.kits.rotor.take(); (u as Unit & { tail: number }).tail = this.kits.tail.take(); }
    if (kind === "airship" || kind === "titan" || kind === "gunboat" || kind === "destroyer") u.air = kind === "airship" || kind === "titan";
    this.units.push(u);
    return u;
  }
  private attach(parent: Unit, kind: Kind, off: THREE.Vector3, weak = true) {
    const u = this.spawn(kind, 1, parent.pos, 0);
    u.parent = parent; u.off.copy(off); u.weak = weak; u.air = parent.air;
    return u;
  }
  /** how open a spot is: 0 = flat and clear all round, more = sloped, or walled in by higher ground */
  private roughAt(x: number, z: number) {
    const W = this.world, y = W.heightAt(x, z);
    if (y < W.water + 3) return 1e6;
    let r = 0;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; r += Math.abs(W.heightAt(x + Math.cos(a) * 40, z + Math.sin(a) * 40) - y); r += Math.max(0, W.heightAt(x + Math.cos(a) * 260, z + Math.sin(a) * 260) - y - 40) * 0.5; }
    return r;
  }
  private groundSpot(cx: number, cz: number, r: number, out: THREE.Vector3) {
    let best = 1e9;
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = this.roughAt(x, z);
      if (s < best) { best = s; out.set(x, this.world.heightAt(x, z), z); }
      if (s < 60) break;
    }
    if (best > 1e5) out.set(cx, Math.max(this.world.heightAt(cx, cz), this.world.water), cz);
    return out;
  }
  private placeGround(n: number) {
    // the target area: the most open of a few spots round the middle of the theater
    let cx = 0, cz = 0, bs = 1e12;
    for (let k = 0; k < 10; k++) { const a = Math.random() * Math.PI * 2, r = 600 + Math.random() * 700, x = Math.cos(a) * r, z = Math.sin(a) * r; let s = 0; for (let j = 0; j < 5; j++) s += Math.min(5000, this.roughAt(x + (j % 3 - 1) * 250, z + (j - 2) * 120)); if (s < bs) { bs = s; cx = x; cz = z; } }
    const mix: Kind[] = ["aa", "aa", "sam", "radar", "depot", "bunker", "aa", "depot"];
    for (let i = 0; i < n; i++) { const k = mix[i % mix.length]; this.groundSpot(cx, cz, 420 + n * 12, v1); const u = this.spawn(k, 1, v1, Math.random() * 6); u.weak = true; }
  }
  private placeFleet(n: number) {
    const an = this.world.anchor, head = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const k: Kind = i % 3 === 2 ? "destroyer" : "gunboat";
      const u = this.spawn(k, 1, v1.set(an.x + (i % 3) * 120 - 120, this.world.water, an.z + Math.floor(i / 3) * 160 - 80), head);
      u.speed = 8; u.weak = true;
      const guns = k === "destroyer" ? [[0, 6, 26], [0, 6, -30]] : [[0, 3, 12]];
      for (const [x, y, z] of guns) this.attach(u, "turret", v2.set(x, y, z), false);
    }
  }
  private placeAirships(n: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = 500 + i * 120;
      v1.set(Math.cos(a) * r, 0, Math.sin(a) * r); v1.y = Math.max(this.world.heightAt(v1.x, v1.z), this.world.water) + 360 + (i % 2) * 120;
      const u = this.spawn("airship", 1, v1, a + Math.PI / 2); u.speed = 14; u.weak = true;
      for (const [x, y, z] of [[0, -11, 18], [0, -11, -12], [9, 4, 0], [-9, 4, 0]]) this.attach(u, "turret", v2.set(x, y, z), false);
    }
  }
  private placeBoss(kind: BossKind) {
    const an = this.world.anchor, sea = kind === "carrier" || kind === "battleship";
    const hp = 1 + this.plan.d * 1.6;
    if (sea) {
      const b = this.spawn(kind, 1, v1.set(an.x, this.world.water, an.z), Math.random() * 6); b.speed = 5; b.hp = b.max = 1e9; this.boss = b;
      const parts = kind === "carrier" ? [[-14, 9, 80], [-14, 9, -80], [14, 9, 90], [16, 30, -20], [-14, 9, 20], [14, 9, -100]] : [[0, 12, 60], [0, 12, 35], [0, 18, -55], [0, 30, -6], [8, 14, 0], [-8, 14, 0]];
      parts.forEach(([x, y, z], i) => { const w = this.attach(b, i === 3 ? "engine" : "turret", v2.set(x, y, z), true); w.hp = w.max = (i === 3 ? 900 : 520) * hp; w.value = 40; });
    } else {
      v1.set(0, 0, 0); v1.y = Math.max(this.world.heightAt(0, 0), this.world.water) + 520;
      const b = this.spawn(kind === "fortress" ? "fortress" : "titan", 1, v1, 0); b.speed = kind === "fortress" ? 34 : 16; b.hp = b.max = 1e9; this.boss = b;
      const parts = kind === "fortress" ? [[-60, 0, -28], [-20, 0, -26], [20, 0, -26], [60, 0, -28], [0, 9, 10], [-40, 4, 0], [40, 4, 0], [0, -6, 20]] : [[0, -20, 30], [0, -20, -30], [16, 8, 0], [-16, 8, 0], [0, 15, 40], [0, 15, -40], [22, -4, 30], [-22, -4, -30]];
      parts.forEach(([x, y, z], i) => { const engine = kind === "fortress" ? i < 4 : i >= 6; const w = this.attach(b, engine ? "engine" : "turret", v2.set(x, y, z), true); w.hp = w.max = (engine ? 800 : 500) * hp; w.value = 40; });
    }
  }
  /** keep enemy aircraft coming (up to the crowd for this device) */
  private reinforce(dt: number) {
    const ph = this.ph; if (this.mode !== "play") return;
    this.spawnT -= dt; if (this.spawnT > 0) return;
    const cap = Math.min(this.plan.crowd + (ph.kind === "sweep" || ph.kind === "defend" ? 4 : 0), this.quality === "low" ? 9 : this.quality === "medium" ? 13 : 18);
    let air = 0; for (const u of this.units) if (u.alive && u.team === 1 && (u.kind === "fighter" || u.kind === "heli" || u.kind === "bomber")) air++;
    const remaining = ph.kind === "sweep" || ph.kind === "defend" || ph.kind === "intercept" ? this.goal - this.kills - air : 99;
    const objective = ph.kind === "strike" || ph.kind === "naval" || ph.kind === "airship";
    const light = objective ? Math.max(2, Math.ceil(cap * 0.28)) : ph.kind === "boss" ? Math.ceil(cap * 0.45) : cap;
    if (air >= light || remaining <= 0) { this.spawnT = 0.6; return; }
    this.spawnT = Math.max(1.4, 4.2 - this.plan.d * 1.8) * (0.6 + Math.random() * 0.6);
    const p = this.p.pos;
    const kind: Kind = ph.kind === "intercept" ? (Math.random() < 0.65 ? "bomber" : "fighter") : ph.kind === "defend" ? (Math.random() < 0.3 ? "heli" : Math.random() < 0.25 ? "bomber" : "fighter") : this.world.th.lean.includes("heli") && Math.random() < 0.2 ? "heli" : "fighter";
    const n = kind === "bomber" ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
    // from the carrier's deck in the carrier fight; otherwise out ahead of you or near what they attack
    const from = this.boss && this.boss.kind === "carrier" && Math.random() < 0.5 ? this.boss.pos : null;
    const a = this.p.yaw + (Math.random() - 0.5) * 4.4, r = 1700 + Math.random() * 700;
    for (let i = 0; i < Math.min(n, light - air); i++) {
      const guard = (objective || ph.kind === "boss") && !from ? this.guardOf() : null;
      if (from) v1.set(from.x + (Math.random() - 0.5) * 40, from.y + 12, from.z + (Math.random() - 0.5) * 40);
      else if (guard) { const ga = Math.random() * Math.PI * 2, gr = 500 + Math.random() * 400; v1.set(guard.x + Math.cos(ga) * gr, 0, guard.z + Math.sin(ga) * gr); v1.x = clamp(v1.x, -HALF * 0.8, HALF * 0.8); v1.z = clamp(v1.z, -HALF * 0.8, HALF * 0.8); v1.y = Math.max(this.world.heightAt(v1.x, v1.z), this.world.water, guard.y) + 250 + Math.random() * 200; }
      else if (kind === "bomber" && this.ally) { const ab = Math.random() * Math.PI * 2; v1.set(this.ally.pos.x + Math.cos(ab) * 2600, 0, this.ally.pos.z + Math.sin(ab) * 2600); v1.x = clamp(v1.x, -HALF * 0.85, HALF * 0.85); v1.z = clamp(v1.z, -HALF * 0.85, HALF * 0.85); v1.y = Math.max(this.world.heightAt(v1.x, v1.z), this.world.water) + 420; }
      else { v1.set(p.x + Math.sin(a) * r + (Math.random() - 0.5) * 200, 0, p.z + Math.cos(a) * r + (Math.random() - 0.5) * 200); v1.x = clamp(v1.x, -HALF * 0.8, HALF * 0.8); v1.z = clamp(v1.z, -HALF * 0.8, HALF * 0.8); v1.y = kind === "heli" ? Math.max(this.world.heightAt(v1.x, v1.z), this.world.water) + 120 : clamp(p.y + (Math.random() - 0.5) * 240, Math.max(this.world.heightAt(v1.x, v1.z), this.world.water) + 180, 1500); }
      const u = this.spawn(kind, 1, v1, Math.atan2(p.x - v1.x, p.z - v1.z), kind === "fighter" ? `fighter${Math.floor(Math.random() * 3)}` : kind);
      u.speed = kind === "bomber" ? 48 : kind === "heli" ? 34 : 70 + this.plan.d * 20;
      if (kind === "bomber") u.target = this.ally;
    }
  }

  /** something the escorts guard: one of the targets still standing (or the boss) */
  private guardOf(): THREE.Vector3 | null {
    if (this.boss && this.boss.dying === 0) return this.boss.pos;
    let n = 0; for (const u of this.units) if (u.alive && u.team === 1 && u.weak && !u.parent && u.dying === 0) n++;
    if (!n) return null;
    let k = Math.floor(Math.random() * n);
    for (const u of this.units) if (u.alive && u.team === 1 && u.weak && !u.parent && u.dying === 0 && k-- === 0) return u.pos;
    return null;
  }

  // ---------------------------------------------------------------- the loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.boostKey = false; this.fireKey = false; }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); this.drawHud(); }

  frame(rdt: number) {
    // slow motion for the big kills
    this.slow += ((this.killCamT > 0 ? 0.32 : 1) - this.slow) * Math.min(1, rdt * 8);
    const dt = rdt * this.slow;
    this.time += dt; this.killCamT = Math.max(0, this.killCamT - rdt); this.flakT -= dt;
    const m = this.mode;
    if (m === "play" || m === "phaseEnd" || m === "intro") { this.fly(dt); }
    else if (m === "attract") this.attract(dt);
    else if (m === "down") { this.p.deadT -= rdt; this.fallWreck(dt); if (this.p.deadT <= 0) this.respawn(); }
    for (let i = 0; i < this.units.length; i++) this.think(this.units[i], dt);
    if (m === "play") { this.reinforce(dt); this.checkPhase(dt); }
    this.updateBullets(dt); this.updateMissiles(dt); this.updateBombs(dt); this.updatePicks(dt); this.updateZones(dt);
    this.drawUnits();
    this.world.light(dt, this.time, this.camera.position);
    this.cinematics(rdt);
    this.updateCamera(rdt);
    this.fx.update(dt); this.glow.update(dt);
    for (const id of POWERS) if (this.power[id] > 0) { this.power[id] = Math.max(0, this.power[id] - dt); if (id === "shield") this.shield.visible = this.power.shield > 0; }
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); }
  }

  // ---------------------------------------------------------------- flying
  /** the highest ground within r of (x, z), sampled */
  safeY(x: number, z: number, r: number) {
    let h = Math.max(this.world.heightAt(x, z), this.world.water);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; for (const f of [0.4, 1]) h = Math.max(h, this.world.heightAt(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f)); }
    return h;
  }
  private attractY = 0;
  private attract(dt: number) {
    const p = this.p;
    if (!this.attractY) this.attractY = this.safeY(p.pos.x, p.pos.z, 700) + 140;
    p.pos.y += (this.attractY - p.pos.y) * Math.min(1, dt);
    // the menu: a lazy banking circle over the theater
    p.yaw += dt * 0.12; p.roll += (-0.35 - p.roll) * Math.min(1, dt * 2); p.pitch = Math.sin(this.time * 0.3) * 0.05;
    fwdOf(v1, p.yaw, p.pitch); p.pos.addScaledVector(v1, 60 * dt);
    this.placeJet(dt, 0.5);
  }
  private fly(dt: number) {
    const p = this.p, s = jetOf(this.opts.jet), up = this.opts.upgrades;
    if (!p.alive) return;
    if (this.autopilot && this.mode === "play") this.autoFly(dt);
    // input: the stick (touch / mouse) or the keys
    let sx = this.stick.x, sy = this.stick.y;
    if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) sx -= 1;
    if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) sx += 1;
    if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) sy += 1;
    if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) sy -= 1;
    sx = clamp(sx, -1, 1); sy = clamp(sy, -1, 1);
    if (this.mode !== "play") { sx = 0; sy = 0; }
    const ground = Math.max(this.world.heightAt(p.pos.x, p.pos.z), this.world.water);
    const agl = p.pos.y - ground;
    // keep inside the theater
    const edge = Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z));
    p.out = edge > HALF * 0.78;
    if (p.out) { const want = Math.atan2(-p.pos.x, -p.pos.z); sx = clamp(-angDiff(want, p.yaw) * 2, -1, 1); }
    // pull up near the ground (a soft floor), and look ahead for rising ground
    fwdOf(v1, p.yaw, p.pitch);
    const ahead = Math.max(this.world.heightAt(p.pos.x + v1.x * 160, p.pos.z + v1.z * 160), this.world.water);
    p.pullUp = agl < 70 || p.pos.y + v1.y * 160 < ahead + 60;
    if (p.pullUp && this.mode === "play") sy = Math.max(sy, agl < 40 ? 1 : 0.6);
    if (p.pos.y > 1650) sy = Math.min(sy, -0.4);
    const ag = s.agility;
    p.yaw += -sx * 1.05 * ag * dt;
    p.pitch = clamp(p.pitch + (sy * 0.95 * ag - p.pitch * 0.25) * dt, -0.95, 0.95);
    p.roll += (sx * 1.0 - p.roll) * Math.min(1, dt * 4);
    // speed and boost
    const boosting = (this.boostKey || this.power.overdrive > 0) && (p.boost > 0.02 || this.power.overdrive > 0) && this.mode === "play";
    const cruise = 82 * s.speed, top = (boosting ? 140 : cruise) * (this.power.overdrive > 0 ? 1.2 : 1);
    p.speed += (top - p.speed) * Math.min(1, dt * (boosting ? 1.6 : 0.8));
    if (boosting && this.power.overdrive <= 0) p.boost = Math.max(0, p.boost - dt * 0.22 / (1 + up.engine * 0.2));
    else if (!boosting) p.boost = Math.min(1, p.boost + dt * 0.1 * (1 + up.engine * 0.25));
    fwdOf(v1, p.yaw, p.pitch);
    p.pos.addScaledVector(v1, p.speed * dt);
    // crash
    if (p.pos.y < ground + 3 && this.mode === "play") { this.crash(); return; }
    if (p.pos.y < ground + 3) p.pos.y = ground + 3;
    p.inv = Math.max(0, p.inv - dt);
    this.placeJet(dt, boosting ? 1.4 : 0.75);
    if (this.mode === "play") this.weapons(dt);
    // engine and wind sounds
    this.engineT -= dt; if (boosting && this.engineT <= 0) { this.engineT = 0.9; sfx("boost", { gain: 0.35 }); }
    // warnings
    this.warnT -= dt;
    if (this.mode === "play" && this.warnT <= 0) {
      if (p.pullUp && agl < 60) { this.warnT = 1.6; this.opts.onEvent({ k: "warn", text: "PULL UP!" }); sfx("pullup"); }
      else if (p.out) { this.warnT = 2.5; this.opts.onEvent({ k: "warn", text: "Return to the battle!" }); }
    }
  }
  private placeJet(dt: number, flame: number) {
    const p = this.p;
    ee.set(-p.pitch, p.yaw, -p.roll, "YXZ");
    this.jet.position.copy(p.pos); this.jet.quaternion.setFromEuler(ee);
    this.flame.scale.set(1, 1, flame * (0.85 + Math.random() * 0.3));
    this.shield.position.copy(p.pos);
    // wing-tip vapour when turning hard, and a heat shimmer behind
    if (Math.abs(p.roll) > 0.7 && Math.random() < 0.5) { const s = jetOf(this.opts.jet); for (const k of [-1, 1]) { v2.set(k * s.span / 2, 0, -s.len * 0.28).applyQuaternion(this.jet.quaternion).add(p.pos); this.fx.spawn(v2.x, v2.y, v2.z, 0, 0, 0, 0.5, 0.9, 0xf4f8ff, 0, 1.5, 0, 0.35); } }
    if (Math.random() < flame * 0.4) { v2.set(0, 0, -jetOf(this.opts.jet).len / 2 - 2.5).applyQuaternion(this.jet.quaternion).add(p.pos); this.glow.spawn(v2.x, v2.y, v2.z, 0, 0, 0, 0.14, 0.8 * flame, 0xff8a30, 0, 0, 0, 0.6); }
    void dt;
  }
  private crash() {
    const p = this.p;
    this.explode(p.pos, 30, 0x0, 0, true);
    sfx("crash");
    this.die();
  }
  private die() {
    const p = this.p;
    p.alive = false; this.jet.visible = false; this.shield.visible = false;
    this.lives--; this.opts.onLives(Math.max(0, this.lives));
    this.mode = "down"; p.deadT = 2.6;
    this.startCine("down", 2.6, p.pos);
    this.opts.onEvent({ k: "down", lives: this.lives });
  }
  private fallWreck(dt: number) { const p = this.p; fwdOf(v1, p.yaw, p.pitch - 0.6); p.pos.addScaledVector(v1, 40 * dt); if (Math.random() < 0.8) this.fx.spawn(p.pos.x, p.pos.y, p.pos.z, 0, 4, 0, 2, 6, 0x3a3a3a, -1, 2, 0.5); }
  private respawn() {
    const p = this.p;
    if (this.lives <= 0) { this.opts.onEvent({ k: "fail", why: "Out of lives" }); this.lives = START_LIVES; this.opts.onLives(this.lives); this.restartPhase(); return; }
    p.alive = true; this.jet.visible = true; p.hp = p.max; p.inv = 3; p.boost = 1;
    // a fresh jet comes in from our side, 1.2 km back from the fight, heading into it
    const b = this.world.base; v1.set(b.x - p.pos.x, 0, b.z - p.pos.z); const l = v1.length();
    if (l > 1) { p.pos.addScaledVector(v1, Math.min(1200, l * 0.8) / l); p.yaw = Math.atan2(-v1.x, -v1.z); }
    p.pos.y = this.safeY(p.pos.x, p.pos.z, 600) + 220; p.pitch = 0;
    this.mode = "play"; sfx("respawn");
  }
  restartPhase() { this.setupPhase("intro"); this.phaseEvent(); }

  // ---------------------------------------------------------------- weapons
  private weapons(dt: number) {
    const p = this.p, g = gunOf(this.opts.gun);
    // what's in the sights: the closest enemy near the nose
    fwdOf(v1, p.yaw, p.pitch);
    let best: Unit | null = null, bestS = 0, lockBest: Unit | null = null, lockS = 0;
    for (const u of this.units) {
      if (!u.alive || u.team !== 1 || u.dying > 0) continue;
      v2.subVectors(u.pos, p.pos); const d = v2.length(); if (d > 2000 || d < 1) continue;
      const c = v2.dot(v1) / d;
      if (d < 820 && c > 0.985 && c * (820 - d) > bestS) { bestS = c * (820 - d); best = u; }
      if (c > 0.9 && c * (2000 - d) > lockS && !(u.weak && u.parent && !u.parent.alive)) { lockS = c * (2000 - d); lockBest = u; }
    }
    // guns: by themselves when something's in the sights, or on the button
    p.fireT -= dt * (this.power.rapid > 0 ? 2 : 1);
    if ((best || this.fireKey) && p.fireT <= 0) { p.fireT = 1 / g.rate; this.fireGun(best); }
    // missile lock
    if (lockBest && lockBest === p.lock) { const was = p.lockT; p.lockT = Math.min(1, p.lockT + dt / missileOf(this.opts.missile).lock); if (was < 1 && p.lockT >= 1) sfx("locked"); }
    else { p.lock = lockBest; p.lockT = 0; if (lockBest) sfx("lock", { gain: 0.5 }); }
    p.missT -= dt; p.bombT -= dt; p.flareT -= dt;
    if (this.beamT > 0) { this.beamT -= dt; if (this.beamT <= 0) this.beam.visible = false; }
  }
  private fireGun(aim: Unit | null) {
    const p = this.p, g = gunOf(this.opts.gun), s = jetOf(this.opts.jet);
    const dmg = g.damage * this.pow * (this.power.damage > 0 ? 2 : 1);
    fwdOf(v1, p.yaw, p.pitch);
    // aim assist: lead the target a little
    if (aim) { v2.subVectors(aim.pos, p.pos); const t = v2.length() / Math.max(400, g.speed); fwdOf(v3, aim.yaw, aim.pitch); v2.addScaledVector(v3, aim.speed * t).normalize(); v1.lerp(v2, 0.85).normalize(); }
    if (g.beam) {
      // the rail lance: hits everything along the line
      this.beamT = 0.08; this.beam.visible = true; this.beam.position.copy(p.pos); this.beam.lookAt(v2.copy(p.pos).addScaledVector(v1, 1600)); this.beam.scale.set(1, 1, 1600);
      for (const u of this.units) { if (!u.alive || u.team !== 1) continue; v2.subVectors(u.pos, p.pos); const t = v2.dot(v1); if (t < 0 || t > 1600) continue; v3.copy(p.pos).addScaledVector(v1, t); if (v3.distanceToSquared(u.pos) < (RAD[u.kind] ?? 8) ** 2 * u.scale * u.scale) this.damage(u, dmg, v3); }
      sfx("gun_rail", { rate: 0.95 + Math.random() * 0.1 });
      return;
    }
    for (const side of [-1, 1]) {
      v2.set(side * s.span * 0.22, -0.3, s.len * 0.25);
      v2.applyQuaternion(this.jet.quaternion).add(p.pos);
      v3.copy(v1); v3.x += (Math.random() - 0.5) * g.spread * 2; v3.y += (Math.random() - 0.5) * g.spread * 2; v3.z += (Math.random() - 0.5) * g.spread * 2; v3.normalize();
      this.addBullet(v2, v3, g.speed + p.speed, dmg / 2, 0, g.splash, g.color);
    }
    if (Math.random() < 0.5) this.glow.spawn(p.pos.x + v1.x * 8, p.pos.y + v1.y * 8, p.pos.z + v1.z * 8, 0, 0, 0, 0.05, 2.2, g.color, 0);
    sfx(`gun_${g.id}` as JetSfx, { rate: 0.95 + Math.random() * 0.1 });
  }
  private addBullet(from: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number, team: 0 | 1, splash: number, color: number) {
    const i = this.nb; this.nb = (this.nb + 1) % this.bulletN;
    const B = this.bullets, j = i * 12;
    B[j] = from.x; B[j + 1] = from.y; B[j + 2] = from.z; B[j + 3] = dir.x * speed; B[j + 4] = dir.y * speed; B[j + 5] = dir.z * speed;
    B[j + 6] = 1.6; B[j + 7] = dmg; B[j + 8] = team; B[j + 9] = splash; B[j + 10] = color; B[j + 11] = 1;
    this.tracer.setColorAt(i, tc.setHex(color));
    if (this.tracer.instanceColor) this.tracer.instanceColor.needsUpdate = true;
  }
  fireMissile() {
    if (this.mode !== "play" || !this.p.alive || this.p.missT > 0) return;
    if (this.missiles <= 0) { this.opts.onEvent({ k: "warn", text: "No missiles — grab a missile pod" }); this.p.missT = 0.8; return; }
    const ms = missileOf(this.opts.missile), p = this.p;
    this.missiles--; this.opts.onAmmo(this.missiles, this.bombs); p.missT = 0.6;
    const target = p.lockT >= 1 ? p.lock : p.lock && p.lockT > 0.4 ? p.lock : null;
    fwdOf(v1, p.yaw, p.pitch);
    for (let k = 0; k < ms.count; k++) {
      const side = k % 2 ? 1 : -1;
      v2.set(side * 2.2, -0.8, 0).applyQuaternion(this.jet.quaternion).add(p.pos);
      v3.copy(v1).multiplyScalar(p.speed + 20); v3.x += (Math.random() - 0.5) * 30 * (ms.count > 1 ? 1 : 0); v3.y -= 6;
      const slot = this.kits.missileP.take();
      this.missilesF.push({ pos: v2.clone(), vel: v3.clone(), target, toPlayer: false, life: 7, dmg: ms.damage * this.pow * (this.power.damage > 0 ? 2 : 1), splash: ms.splash, team: 0, slot, heavy: ms.id === "hammer", decoy: null });
    }
    sfx(ms.id === "swarm" ? "swarm" : ms.id === "hammer" ? "hammer" : "missile");
  }
  dropBomb() {
    if (this.mode !== "play" || !this.p.alive || this.p.bombT > 0) return;
    if (this.bombs <= 0) { this.opts.onEvent({ k: "warn", text: "No bombs — grab a bomb crate" }); this.p.bombT = 0.8; return; }
    const p = this.p;
    this.bombs--; this.opts.onAmmo(this.missiles, this.bombs); p.bombT = 0.5;
    fwdOf(v1, p.yaw, p.pitch);
    v2.set(0, -1.5, 0).applyQuaternion(this.jet.quaternion).add(p.pos);
    this.bombsF.push({ pos: v2.clone(), vel: v1.clone().multiplyScalar(p.speed * 0.9).add(v3.set(0, -4, 0)), kind: this.opts.bomb, slot: this.kits.bomb.take(), t: 0, sub: false });
    sfx("bomb");
  }
  flare() {
    if (this.mode !== "play" || !this.p.alive || this.p.flareT > 0) return;
    const p = this.p; p.flareT = 5;
    fwdOf(v1, p.yaw, p.pitch);
    for (let k = 0; k < 6; k++) { const f = { pos: p.pos.clone(), vel: new THREE.Vector3(-v1.x * 30 + (Math.random() - 0.5) * 40, -10 + Math.random() * 20, -v1.z * 30 + (Math.random() - 0.5) * 40), t: 2.4 }; this.flares.push(f); }
    // enemy missiles chasing you go after the flares
    for (const m of this.missilesF) if (m.toPlayer && Math.random() < 0.9) { m.toPlayer = false; m.decoy = this.flares[this.flares.length - 1 - Math.floor(Math.random() * 6)].pos; }
    sfx("flare");
  }
  private enemyFire(u: Unit, dir: THREE.Vector3, dmg: number) { v2.copy(u.pos).addScaledVector(dir, 10); this.addBullet(v2, dir, 700 + u.speed, dmg, 1, 0, 0xff5a4a); }
  private enemyMissile(u: Unit) {
    const slot = this.kits.missileE.take(); if (slot < 0) return;
    fwdOf(v1, u.yaw, u.pitch);
    const halcyon = this.opts.jet === "halcyon" && Math.random() < 0.5;
    this.missilesF.push({ pos: u.pos.clone().addScaledVector(v1, 8), vel: v1.clone().multiplyScalar(u.speed + 40), target: null, toPlayer: !halcyon, life: 7, dmg: 55 + this.plan.d * 60, splash: 12, team: 1, slot, heavy: false, decoy: halcyon ? u.pos.clone().addScaledVector(v1, 800) : null });
    if (!halcyon) { this.opts.onEvent({ k: "warn", text: "MISSILE! Flares!" }); sfx("warn"); }
  }

  // ---------------------------------------------------------------- the AI
  private think(u: Unit, dt: number) {
    if (!u.alive) return;
    u.t += dt; u.flash = Math.max(0, u.flash - dt * 5); u.stun = Math.max(0, u.stun - dt);
    if (u.dying > 0) {
      // going down: smoke, a spin, a crash
      u.dying += dt;
      if (u.air) { u.pitch = Math.max(-1.2, u.pitch - dt * 0.6); u.roll += dt * 3; fwdOf(v1, u.yaw, u.pitch); u.pos.addScaledVector(v1, Math.max(30, u.speed) * dt); if (Math.random() < 0.7) this.fx.spawn(u.pos.x, u.pos.y, u.pos.z, 0, 3, 0, 1.8, 5 * u.scale, 0x2a2a2a, -1, 2, 0.5); if (Math.random() < 0.4) this.glow.spawn(u.pos.x, u.pos.y, u.pos.z, 0, 0, 0, 0.3, 3 * u.scale, 0xff8a3a, 0); }
      else { u.pos.y -= dt * 3; u.roll += dt * 0.15; if (Math.random() < 0.5) this.fx.spawn(u.pos.x + (Math.random() - 0.5) * 20, u.pos.y + 6, u.pos.z + (Math.random() - 0.5) * 30, 0, 6, 0, 2.5, 9, 0x3a3a3a, -1, 2, 0.4); }
      const gnd = Math.max(this.world.heightAt(u.pos.x, u.pos.z), this.world.water);
      if ((u.air && u.pos.y < gnd + 4) || u.dying > (u.air ? 6 : 4)) { if (u.air) this.explode(u.pos, 22 * u.scale, 0, 1, false); this.removeUnit(u); }
      return;
    }
    if (u.parent) { this.followParent(u); if (u.kind === "turret" && u.stun <= 0) this.turretFire(u, dt); return; }
    if (u.stun > 0 && u.air) { fwdOf(v1, u.yaw, u.pitch); u.pos.addScaledVector(v1, u.speed * dt); return; }
    const p = this.p;
    switch (u.kind) {
      case "fighter": case "wing": {
        // pick a target now and then: the player, a wingman, the thing we protect (enemies) / the nearest enemy (wingmen)
        if (!u.target || !u.target.alive || u.t > 6) { u.t = 0; u.target = this.pickTarget(u); }
        const tp = u.target ? u.target.pos : u.team === 1 && p.alive ? p.pos : null;
        if (u.kind === "wing" && !u.target) { v2.copy(p.pos).addScaledVector(fwdOf(v3, p.yaw, 0), -30).add(v3.set(Math.sin(u.id) * 50, 10, 0)); this.steer(u, v2, dt, 1.2); u.speed += (p.speed - u.speed) * dt; break; }
        if (!tp) { this.steer(u, v2.set(0, 600, 0), dt, 0.8); break; }
        // lead the target, keep off the ground
        v2.copy(tp);
        const gnd = Math.max(this.world.heightAt(u.pos.x, u.pos.z), this.world.water);
        if (u.pos.y < gnd + 90) v2.y = Math.max(v2.y, u.pos.y + 200);
        if (u.team === 1 && p.alive) {
          // in your sights (on their tail, or nose to nose)? a hard break across your line of fire, up or down
          u.brk -= dt;
          if (u.brk <= -0.6) {
            u.brk = 0;
            v3.subVectors(u.pos, p.pos); const dd = v3.length(); fwdOf(v1, p.yaw, p.pitch);
            if (dd < 950 && v3.dot(v1) / dd > 0.95 && Math.random() < 0.5 + this.plan.d * 0.4) {
              u.brk = 1.1 + Math.random() * 1.2;
              const side = Math.random() < 0.5 ? -1 : 1;
              u.wp.set(u.pos.x + v1.z * side * 600 + v1.x * 220, clamp(u.pos.y + (Math.random() - 0.4) * 420, gnd + 120, 1500), u.pos.z - v1.x * side * 600 + v1.z * 220);
            }
          }
          if (u.brk > 0) v2.copy(u.wp);
          else if (u.t % 9 > 7.2) v2.set(u.pos.x + Math.sin(u.id) * 400, u.pos.y + 150, u.pos.z + Math.cos(u.id) * 400);
        }
        this.steer(u, v2, dt, u.kind === "wing" ? 1.25 : (0.95 + this.plan.d * 0.4) * (u.brk > 0 ? 1.5 : 1));
        u.speed += ((u.kind === "wing" ? p.speed : 72 + this.plan.d * 22) - u.speed) * dt * 0.5;
        // fire when lined up
        u.fireT -= dt; u.missT -= dt;
        v2.subVectors(tp, u.pos); const d = v2.length(); fwdOf(v1, u.yaw, u.pitch);
        if (d < 750 && v2.dot(v1) / d > 0.97 && u.fireT <= 0) {
          u.fireT = u.team === 1 ? 0.12 + (1 - this.plan.d) * 0.08 : 0.1;
          v2.normalize(); v2.x += (Math.random() - 0.5) * 0.05; v2.y += (Math.random() - 0.5) * 0.05; v2.normalize();
          if (u.team === 1) this.enemyFire(u, v2, 3 + this.plan.d * 4); else { v3.copy(u.pos).addScaledVector(v2, 10); this.addBullet(v3, v2, 900, 10 * this.pow, 0, 0, 0x9ad8ff); }
        }
        if (u.team === 1 && u.target === null && p.alive && d < 1500 && d > 300 && u.missT <= 0 && this.plan.d > 0.08 && v2.dot(v1) > 0.8) { u.missT = 9 + Math.random() * 8 - this.plan.d * 4; this.enemyMissile(u); }
        if (u.kind === "wing" && u.target && d < 900 && u.missT <= 0) { u.missT = 7; const slot = this.kits.missileP.take(); this.missilesF.push({ pos: u.pos.clone(), vel: v1.clone().multiplyScalar(u.speed + 30), target: u.target, toPlayer: false, life: 6, dmg: 120 * this.pow, splash: 12, team: 0, slot, heavy: false, decoy: null }); }
        break;
      }
      case "bomber": {
        // straight for what we protect (or across the theater), a tail gunner on you
        const tgt = this.ally ? this.ally.pos : v2.set(-u.pos.x, u.pos.y, -u.pos.z);
        v2.set(tgt.x, Math.max(u.pos.y, (this.ally?.pos.y ?? 0) + 300), tgt.z);
        this.steer(u, v2, dt, 0.25);
        if (this.ally && Math.hypot(u.pos.x - this.ally.pos.x, u.pos.z - this.ally.pos.z) < 160 && u.missT > -5) { u.missT = -10; this.bombRun(u); }
        u.fireT -= dt;
        if (p.alive && u.fireT <= 0 && u.pos.distanceToSquared(p.pos) < 450 * 450) { u.fireT = 0.3; v2.subVectors(p.pos, u.pos).normalize(); this.enemyFire(u, v2, 4 + this.plan.d * 4); }
        break;
      }
      case "heli": {
        // hover low near what we protect (or you) and fire rockets
        const tgt = this.ally && Math.random() < 0.6 ? this.ally.pos : p.pos;
        const gnd = Math.max(this.world.heightAt(u.pos.x, u.pos.z), this.world.water);
        v2.set(tgt.x + Math.sin(u.t * 0.3 + u.id) * 300, gnd + 110, tgt.z + Math.cos(u.t * 0.3 + u.id) * 300);
        v3.subVectors(v2, u.pos); const d = v3.length();
        if (d > 5) u.pos.addScaledVector(v3, Math.min(1, (u.speed * dt) / d));
        u.yaw = Math.atan2(tgt.x - u.pos.x, tgt.z - u.pos.z); u.pitch = 0.1; u.roll = Math.sin(u.t) * 0.1;
        u.fireT -= dt;
        if (u.fireT <= 0 && u.pos.distanceToSquared(tgt) < 700 * 700) { u.fireT = 0.6; v2.subVectors(tgt, u.pos).normalize(); if (tgt === p.pos) this.enemyFire(u, v2, 5 + this.plan.d * 4); else if (this.ally) this.hurtAlly(4 + this.plan.d * 5); }
        break;
      }
      case "airship": case "titan": case "fortress": {
        // slow circles over the theater
        u.yaw += dt * (u.kind === "fortress" ? 0.04 : 0.02) * (u.id % 2 ? 1 : -1);
        fwdOf(v1, u.yaw, 0); u.pos.addScaledVector(v1, u.speed * dt);
        const r = Math.hypot(u.pos.x, u.pos.z); if (r > 1500) u.yaw += angDiff(Math.atan2(-u.pos.x, -u.pos.z), u.yaw) * dt * 0.3;
        u.roll = Math.sin(u.t * 0.4) * 0.02;
        if (u.kind === "fortress" && p.alive) { u.missT -= dt; if (u.missT <= 0 && u.pos.distanceToSquared(p.pos) < 1800 * 1800) { u.missT = 5 - this.plan.d * 2; this.enemyMissile(u); } }
        if (u === this.boss && this.plan.boss.kind !== "carrier" && Math.random() < dt * 0.5 && this.mode === "play") this.spawnT = Math.min(this.spawnT, 0.2);
        break;
      }
      case "gunboat": case "destroyer": case "carrier": case "battleship": {
        // stay in the bay: curve back toward the anchorage when far out
        const an = this.world.anchor;
        if (Math.hypot(u.pos.x - an.x, u.pos.z - an.z) > 520) u.yaw += clamp(angDiff(Math.atan2(an.x - u.pos.x, an.z - u.pos.z), u.yaw), -1, 1) * dt * 0.25; else u.yaw += dt * 0.01;
        fwdOf(v1, u.yaw, 0); u.pos.addScaledVector(v1, u.speed * dt); u.pos.y = this.world.water;
        u.roll = Math.sin(u.t * 0.7) * 0.015; u.pitch = Math.sin(u.t * 0.5) * 0.01;
        if (Math.random() < 0.3) this.fx.spawn(u.pos.x - v1.x * 20 * u.scale, u.pos.y + 0.5, u.pos.z - v1.z * 20 * u.scale, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2, 2.5, 6, 0xf4f8ff, 0, 1.5, 0, 0.6);
        break;
      }
      case "aa": case "sam": this.groundFire(u, dt); break;
      case "transport": {
        const q = this.pathPts[u.path];
        if (q) { this.steer(u, q, dt, 0.3); if (Math.hypot(u.pos.x - q.x, u.pos.z - q.z) < 160) { u.path++; this.kills = u.path; if (u.path < this.pathPts.length) this.opts.onEvent({ k: "radio", text: `Transport: waypoint ${u.path} of ${this.pathPts.length} — keep them off us!` }); } }
        break;
      }
      default: break;
    }
  }
  private steer(u: Unit, to: THREE.Vector3, dt: number, turn: number) {
    v3.subVectors(to, u.pos);
    const wantYaw = Math.atan2(v3.x, v3.z), wantPitch = clamp(Math.atan2(v3.y, Math.hypot(v3.x, v3.z)), -0.7, 0.7);
    const dy = angDiff(wantYaw, u.yaw);
    u.yaw += clamp(dy, -turn * dt, turn * dt);
    u.pitch += clamp(wantPitch - u.pitch, -turn * 0.8 * dt, turn * 0.8 * dt);
    u.roll += (clamp(-dy * 2, -1.2, 1.2) - u.roll) * Math.min(1, dt * 3);
    fwdOf(v1, u.yaw, u.pitch); u.pos.addScaledVector(v1, u.speed * dt);
    const gnd = Math.max(this.world.heightAt(u.pos.x, u.pos.z), this.world.water);
    if (u.pos.y < gnd + 25) { u.pos.y = gnd + 25; u.pitch = Math.max(u.pitch, 0.3); }
  }
  private pickTarget(u: Unit): Unit | null {
    if (u.team === 1) {
      // most go for you; some for your wingmen or what you protect
      const r = Math.random();
      if (this.ally && r < 0.35) return this.ally;
      if (r < 0.55) { for (const w of this.units) if (w.alive && w.kind === "wing" && Math.random() < 0.5) return w; }
      return null;
    }
    let best: Unit | null = null, bd = 1e12;
    for (const e of this.units) { if (!e.alive || e.team !== 1 || e.dying > 0 || !(e.kind === "fighter" || e.kind === "bomber" || e.kind === "heli")) continue; const d = e.pos.distanceToSquared(u.pos); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  private followParent(u: Unit) {
    const par = u.parent!;
    if (!par.alive) { u.alive = false; this.freeUnit(u); return; }
    ee.set(-par.pitch, par.yaw, -par.roll, "YXZ"); qq.setFromEuler(ee);
    u.pos.copy(u.off).multiplyScalar(par.scale).applyQuaternion(qq).add(par.pos);
    const p = this.p.pos;
    u.yaw = Math.atan2(p.x - u.pos.x, p.z - u.pos.z); u.pitch = 0;
  }
  private turretFire(u: Unit, dt: number) {
    const p = this.p; if (!p.alive) return;
    u.fireT -= dt;
    const d2 = u.pos.distanceToSquared(p.pos);
    if (u.fireT <= 0 && d2 < 950 * 950) {
      u.fireT = 1.6 - this.plan.d * 0.5 + Math.random() * 0.8;
      // flak: bursts all round you; only now and then one close enough to hurt
      const hit = p.inv <= 0 && this.flakT <= 0 && Math.random() < 0.05 + this.plan.d * 0.03;
      if (hit) this.flakT = 1.4 - this.plan.d * 0.4;
      v3.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize().multiplyScalar(hit ? 8 + Math.random() * 14 : 35 + Math.random() * 90);
      v2.copy(p.pos).add(v3);
      this.fx.spawn(v2.x, v2.y, v2.z, 0, 0, 0, 1.4, 9, 0x3a3634, 0, 1.2, 0); this.glow.spawn(v2.x, v2.y, v2.z, 0, 0, 0, 0.18, 6, 0xffb060, 0);
      if (hit) this.hurtPlayer(5 + this.plan.d * 6);
      if (Math.random() < 0.3) sfx("flak", { gain: 0.4, pan: this.pan(v2) });
      // and now and then tracers up at you
      if (Math.random() < 0.35) { v2.subVectors(p.pos, u.pos).normalize(); v2.x += (Math.random() - 0.5) * 0.06; v2.y += (Math.random() - 0.5) * 0.06; v2.normalize(); this.enemyFire(u, v2, 3 + this.plan.d * 3); }
    }
  }
  private groundFire(u: Unit, dt: number) {
    if (u.stun > 0) return;
    if (u.kind === "aa") { this.turretFire(u, dt); u.yaw = Math.atan2(this.p.pos.x - u.pos.x, this.p.pos.z - u.pos.z); return; }
    u.missT -= dt;
    if (u.missT <= 0 && this.p.alive && u.pos.distanceToSquared(this.p.pos) < 2000 * 2000) { u.missT = 8 - this.plan.d * 3 + Math.random() * 4; u.yaw = Math.atan2(this.p.pos.x - u.pos.x, this.p.pos.z - u.pos.z); u.pitch = 0.7; this.enemyMissile(u); u.pitch = 0; }
  }
  private bombRun(u: Unit) {
    // the bomber's load falls on what we protect
    for (let k = 0; k < 5; k++) { v2.copy(u.pos); v2.y = Math.max(this.world.heightAt(u.pos.x, u.pos.z), this.world.water); v2.x += (Math.random() - 0.5) * 80; v2.z += (Math.random() - 0.5) * 80; this.explode(v2, 18, 0, 0, false, k * 0.12); }
    this.hurtAlly(this.ally?.kind === "base" ? 220 + this.plan.d * 260 : 120);
    this.opts.onEvent({ k: "warn", text: "A bomber got through!" });
  }
  private hurtAlly(dmg: number) {
    const a = this.ally; if (!a || !a.alive || this.mode !== "play") return;
    a.hp -= dmg; a.flash = 1;
    if (a.hp <= 0) { this.explode(a.pos, 60, 0, 1, false); this.opts.onEvent({ k: "fail", why: a.kind === "base" ? "The base was destroyed" : "The transport went down" }); sfx("fail"); this.restartPhase(); }
  }
  private hurtPlayer(dmg: number) {
    const p = this.p;
    if (!p.alive || p.inv > 0 || this.mode !== "play") return;
    if (this.power.shield > 0) { this.glow.spawn(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, 0.2, 12, 0x7ac8ff, 0); return; }
    p.hp -= dmg; this.shake = Math.max(this.shake, Math.min(0.6, dmg / 40));
    if (Math.random() < 0.3) sfx("hurt", { gain: 0.6 });
    if (p.hp <= 0) { this.explode(p.pos, 26, 0, 1, true); sfx("crash"); this.die(); }
  }

  // ---------------------------------------------------------------- damage and kills
  private damage(u: Unit, dmg: number, at: THREE.Vector3) {
    if (!u.alive || u.dying > 0) return;
    if (u.hp > 1e8) {
      // a boss's hull: hit a weak point instead if one is near
      let near: Unit | null = null, nd = 1e9;
      for (const w of this.units) if (w.alive && w.parent === u && w.weak && w.dying === 0) { const d = w.pos.distanceToSquared(at); if (d < nd) { nd = d; near = w; } }
      if (near) this.damage(near, dmg * (nd < 60 * 60 ? 0.8 : 0.6), at);
      else this.glow.spawn(at.x, at.y, at.z, 0, 0, 0, 0.1, 2, 0xffe08a, 0);
      return;
    }
    u.hp -= dmg; u.flash = 1;
    if (Math.random() < 0.3) this.glow.spawn(at.x, at.y, at.z, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.25, 1.6, 0xffd070, 6);
    if (u.team === 1 && Math.random() < 0.2) sfx("hit", { pan: this.pan(at), gain: 0.5 });
    if (u.hp <= 0) this.kill(u);
  }
  private kill(u: Unit) {
    const big = u.big || u.weak && u.parent !== null;
    u.dying = 0.01;
    if (u.team === 1) {
      const counts = this.ph.kind === "sweep" || this.ph.kind === "defend" ? u.kind === "fighter" || u.kind === "heli" || u.kind === "bomber" : this.ph.kind === "intercept" ? u.kind === "bomber" : u.weak && !u.parent;
      if (counts) this.kills++;
      this.streak++; this.streakT = 4;
      this.opts.onEvent({ k: "kill", what: u.kind, streak: this.streak });
      // loot: coins always, sometimes ammo, repairs or a power-up
      v1.copy(u.pos); if (!u.air) v1.y += 60;
      this.dropPick(v1, "coin", u.value);
      const r = Math.random();
      if (r < (big ? 0.6 : 0.12)) this.dropPick(v1.add(v2.set(15, 10, 0)), (["missiles", "bombs", "repair", "missiles", "rapid", "damage", "shield", "overdrive", "magnet", "wingmen", "life"] as PickKind[])[Math.floor(Math.random() * (big ? 11 : 9))]);
    }
    if (!u.air) this.explode(u.pos, (RAD[u.kind] ?? 10) * 1.6 * u.scale, 0, 1, false);
    else this.explode(u.pos, (RAD[u.kind] ?? 8) * 1.2 * u.scale, 0, 0, false);
    sfx(u.kind === "gunboat" || u.kind === "destroyer" ? "sink" : big ? "boom_big" : "down", { pan: this.pan(u.pos) });
    if (big && this.killCamT <= 0 && this.mode === "play" && !this.reduced && Math.random() < 0.6) { this.killCamT = 0.9; this.startCine("kill", 1.0, u.pos); }
    // a boss goes when its last weak point does
    if (u.parent && u.parent === this.boss && ![...this.units].some((w) => w.alive && w.parent === this.boss && w.weak && w.dying === 0)) {
      const b = this.boss!; b.hp = 1; b.dying = 0.01; this.kills = this.goal;
      for (let k = 0; k < 8; k++) { v2.copy(b.pos).add(v3.set((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 120)); this.explode(v2, 40, 0, 1, false, k * 0.25); }
      this.opts.onEvent({ k: "bossDown", name: this.plan.boss.name }); sfx("boom_big", { delay: 0.4 });
      this.killCamT = 1.6; this.startCine("kill", 2.2, b.pos);
    }
  }
  private removeUnit(u: Unit) { u.alive = false; this.freeUnit(u); }
  private freeUnit(u: Unit) {
    const k = this.kits[u.kit]; if (k && u.slot >= 0) { k.put(u.slot); u.slot = -1; }
    const h = u as Unit & { rotor?: number; tail?: number };
    if (h.rotor !== undefined && h.rotor >= 0) { this.kits.rotor.put(h.rotor); h.rotor = -1; }
    if (h.tail !== undefined && h.tail >= 0) { this.kits.tail.put(h.tail); h.tail = -1; }
  }
  /** a blast: fire, smoke, debris, a shake; `dmg` hurts the other side around it */
  private explode(at: THREE.Vector3, r: number, dmg: number, team: 0 | 1, near: boolean, delay = 0) {
    const R = r;
    const go = () => {
      this.glow.burst(at.x, at.y, at.z, Math.min(40, 8 + R), R * 0.9, 0.6, R * 0.45, 0xffa040, 0, 2);
      this.glow.spawn(at.x, at.y, at.z, 0, 0, 0, 0.25, R * 2.2, 0xfff0c0, 0);
      this.fx.burst(at.x, at.y, at.z, Math.min(24, 5 + R * 0.4), R * 0.35, 2.2, R * 0.6, 0x3e3a38, -0.6, 1);
      if (dmg > 0) for (const u of this.units) { if (!u.alive || u.team === team || u.dying > 0) continue; const d = u.pos.distanceTo(at); if (d < r + (RAD[u.kind] ?? 8)) this.damage(u, dmg * (1 - d / (r + (RAD[u.kind] ?? 8)) * 0.6), at); }
      const dc = at.distanceTo(this.camera.position);
      if (dc < 600) this.shake = Math.max(this.shake, (near ? 0.8 : 0.4) * (1 - dc / 600));
      if (dc < 900) sfx(R > 30 ? "boom_big" : "boom", { pan: this.pan(at), gain: clamp(1.1 - dc / 900, 0.2, 1) });
    };
    if (delay > 0) setTimeout(go, delay * 1000); else go();
  }
  private pan(at: THREE.Vector3) { v3.subVectors(at, this.camera.position); fwdOf(v2, this.p.yaw, 0); return clamp(-(v3.x * v2.z - v3.z * v2.x) / Math.max(50, v3.length()), -1, 1); }

  // ---------------------------------------------------------------- bullets, missiles, bombs, pickups
  private updateBullets(dt: number) {
    const B = this.bullets, p = this.p;
    for (let i = 0; i < this.bulletN; i++) {
      const j = i * 12;
      if (B[j + 11] === 0) continue;
      B[j + 6] -= dt;
      const x0 = B[j], y0 = B[j + 1], z0 = B[j + 2];
      B[j] += B[j + 3] * dt; B[j + 1] += B[j + 4] * dt; B[j + 2] += B[j + 5] * dt;
      let dead = B[j + 6] <= 0;
      const team = B[j + 8];
      // hits along the segment just flown
      if (!dead) {
        const sx = B[j] - x0, sy = B[j + 1] - y0, sz = B[j + 2] - z0, sl2 = sx * sx + sy * sy + sz * sz;
        if (team === 1) {
          if (p.alive) { const t = clamp(((p.pos.x - x0) * sx + (p.pos.y - y0) * sy + (p.pos.z - z0) * sz) / sl2, 0, 1); const dx = x0 + sx * t - p.pos.x, dy = y0 + sy * t - p.pos.y, dz = z0 + sz * t - p.pos.z; if (dx * dx + dy * dy + dz * dz < 36) { this.hurtPlayer(B[j + 7]); dead = true; } }
          if (!dead) for (const u of this.units) { if (!u.alive || u.team !== 0 || u.dying > 0) continue; const r = (RAD[u.kind] ?? 8) * u.scale; const t = clamp(((u.pos.x - x0) * sx + (u.pos.y - y0) * sy + (u.pos.z - z0) * sz) / sl2, 0, 1); const dx = x0 + sx * t - u.pos.x, dy = y0 + sy * t - u.pos.y, dz = z0 + sz * t - u.pos.z; if (dx * dx + dy * dy + dz * dz < r * r) { if (u.kind === "wing") { u.hp -= B[j + 7]; if (u.hp <= 0) { this.explode(u.pos, 10, 0, 0, false); this.removeUnit(u); } } else this.hurtAlly(B[j + 7] * 0.4); dead = true; break; } }
        } else {
          for (const u of this.units) {
            if (!u.alive || u.team !== 1 || u.dying > 0) continue;
            const r = (RAD[u.kind] ?? 8) * u.scale;
            const t = clamp(((u.pos.x - x0) * sx + (u.pos.y - y0) * sy + (u.pos.z - z0) * sz) / sl2, 0, 1);
            const dx = x0 + sx * t - u.pos.x, dy = y0 + sy * t - u.pos.y, dz = z0 + sz * t - u.pos.z;
            if (dx * dx + dy * dy + dz * dz < r * r) {
              v1.set(x0 + sx * t, y0 + sy * t, z0 + sz * t);
              this.damage(u, B[j + 7], v1);
              if (B[j + 9] > 0) { this.glow.spawn(v1.x, v1.y, v1.z, 0, 0, 0, 0.15, B[j + 9] * 0.7, 0xffa040, 0); for (const o of this.units) if (o !== u && o.alive && o.team === 1 && o.pos.distanceToSquared(v1) < B[j + 9] * B[j + 9] * 4) this.damage(o, B[j + 7] * 0.4, v1); }
              dead = true; break;
            }
          }
        }
        // the ground
        if (!dead && B[j + 1] < Math.max(this.world.water, this.world.heightAt(B[j], B[j + 2]))) { dead = true; if (team === 0 && Math.random() < 0.3) this.fx.spawn(B[j], B[j + 1] + 1, B[j + 2], 0, 3, 0, 0.6, 2, B[j + 1] <= this.world.water + 0.5 ? 0xf0f4ff : 0x8a7a6a, 2, 1, 0, 0.6); }
      }
      if (dead) { B[j + 11] = 0; this.tracer.setMatrixAt(i, HIDE); continue; }
      v1.set(B[j + 3], B[j + 4], B[j + 5]).normalize();
      qq.setFromUnitVectors(ZAX, v1);
      m4.compose(pp.set(B[j], B[j + 1], B[j + 2]), qq, ss.set(1, 1, 1));
      this.tracer.setMatrixAt(i, m4);
    }
    this.tracer.instanceMatrix.needsUpdate = true;
  }
  private updateMissiles(dt: number) {
    const p = this.p;
    for (let i = this.missilesF.length - 1; i >= 0; i--) {
      const m = this.missilesF[i];
      m.life -= dt;
      // home in
      let tgt: THREE.Vector3 | null = null;
      if (m.toPlayer && p.alive) tgt = p.pos; else if (m.decoy) tgt = m.decoy; else if (m.target && m.target.alive && m.target.dying === 0) tgt = m.target.pos;
      const sp = m.vel.length();
      if (tgt) { v1.subVectors(tgt, m.pos).normalize().multiplyScalar(Math.min(m.team === 1 ? 210 : 280, sp + 120 * dt)); m.vel.lerp(v1, Math.min(1, dt * (m.team === 1 ? 1.6 : m.heavy ? 1.4 : 2.8))); }
      else m.vel.multiplyScalar(1 + dt * 0.5);
      m.pos.addScaledVector(m.vel, dt);
      // a continuous smoke trail: puffs laid along the step just flown, swelling as they fade
      for (let k = 0, nk = this.quality === "low" ? 1 : 2; k < nk; k++) { const b = (k / nk) * dt; this.fx.spawn(m.pos.x - m.vel.x * b, m.pos.y - m.vel.y * b, m.pos.z - m.vel.z * b, 0, 0, 0, 1.1, 3, 0xd8d8d8, -0.3, 4, 0, 0.5); }
      if (Math.random() < 0.6) this.glow.spawn(m.pos.x, m.pos.y, m.pos.z, 0, 0, 0, 0.08, 1.4, 0xffb050, 0);
      let boom = m.life <= 0 || m.pos.y < Math.max(this.world.water, this.world.heightAt(m.pos.x, m.pos.z));
      if (tgt && m.pos.distanceToSquared(tgt) < (m.toPlayer ? 64 : m.target ? ((RAD[m.target.kind] ?? 8) * m.target.scale) ** 2 + 30 : 100)) boom = true;
      if (boom) {
        if (m.toPlayer && p.alive && m.pos.distanceToSquared(p.pos) < 400) this.hurtPlayer(m.dmg);
        this.explode(m.pos, m.splash, m.team === 0 ? m.dmg : 0, m.team, false);
        if (m.team === 0 && m.target && m.target.alive && m.pos.distanceToSquared(m.target.pos) < ((RAD[m.target.kind] ?? 8) * m.target.scale + 10) ** 2) this.damage(m.target, m.dmg * 0.5, m.pos);
        this.kits[m.team ? "missileE" : "missileP"].put(m.slot);
        this.missilesF.splice(i, 1);
        continue;
      }
      qq.setFromUnitVectors(ZAX, v1.copy(m.vel).normalize());
      m4.compose(m.pos, qq, ss.set(1, 1, 1));
      this.kits[m.team ? "missileE" : "missileP"].set(m.slot, m4);
    }
    for (let i = this.flares.length - 1; i >= 0; i--) { const f = this.flares[i]; f.t -= dt; f.vel.y -= 9 * dt; f.pos.addScaledVector(f.vel, dt); this.glow.spawn(f.pos.x, f.pos.y, f.pos.z, 0, 0, 0, 0.15, 3, 0xfff0a0, 0); if (f.t <= 0) this.flares.splice(i, 1); }
  }
  private updateBombs(dt: number) {
    for (let i = this.bombsF.length - 1; i >= 0; i--) {
      const b = this.bombsF[i];
      b.t += dt; b.vel.y -= 26 * dt; b.vel.multiplyScalar(1 - dt * 0.05);
      b.pos.addScaledVector(b.vel, dt);
      const gnd = Math.max(this.world.water, this.world.heightAt(b.pos.x, b.pos.z));
      if (b.kind === "cluster" && !b.sub && b.t > 0.9) {
        // the cluster opens: six bomblets
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; this.bombsF.push({ pos: b.pos.clone(), vel: b.vel.clone().add(v1.set(Math.cos(a) * 18, 2, Math.sin(a) * 18)), kind: "cluster", slot: this.kits.bomb.take(), t: 1, sub: true }); }
        this.kits.bomb.put(b.slot); this.bombsF.splice(i, 1); continue;
      }
      if (b.pos.y <= gnd + 1) {
        const s = bombOf(b.kind), dmg = s.damage * this.pow * (this.power.damage > 0 ? 2 : 1);
        b.pos.y = gnd + 1;
        if (b.kind === "napalm") { this.zones.push({ pos: b.pos.clone(), r: s.radius, t: 6, dps: dmg }); this.explode(b.pos, 20, dmg, 0, false); }
        else if (b.kind === "emp") { for (const u of this.units) if (u.alive && u.team === 1 && u.pos.distanceTo(b.pos) < s.radius * 2) u.stun = 6; this.glow.burst(b.pos.x, b.pos.y + 5, b.pos.z, 30, 60, 0.8, 6, 0x9af0ff, 0, 5); this.explode(b.pos, 15, dmg, 0, false); }
        else this.explode(b.pos, s.radius, dmg, 0, false);
        this.kits.bomb.put(b.slot); this.bombsF.splice(i, 1); continue;
      }
      qq.setFromUnitVectors(ZAX, v1.copy(b.vel).normalize());
      m4.compose(b.pos, qq, ss.set(1, 1, 1));
      this.kits.bomb.set(b.slot, m4);
    }
  }
  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]; z.t -= dt;
      for (let k = 0; k < 3; k++) { const a = Math.random() * Math.PI * 2, r = Math.random() * z.r; this.glow.spawn(z.pos.x + Math.cos(a) * r, z.pos.y + 1, z.pos.z + Math.sin(a) * r, 0, 6 + Math.random() * 6, 0, 0.7, 6, 0xff7a2a, -3); }
      if (Math.random() < 0.4) this.fx.spawn(z.pos.x, z.pos.y + 6, z.pos.z, 0, 8, 0, 3, 14, 0x2a2622, -1, 2, 0.4, 0.7);
      for (const u of this.units) if (u.alive && u.team === 1 && !u.air && u.pos.distanceToSquared(z.pos) < z.r * z.r) this.damage(u, z.dps * dt, u.pos);
      if (z.t <= 0) this.zones.splice(i, 1);
    }
  }
  private dropPick(at: THREE.Vector3, kind: PickKind, value = 0) {
    const slot = this.kits[`pick-${kind}`]?.take() ?? -1;
    if (slot < 0) return;
    this.picks.push({ kind, pos: at.clone(), slot, t: 0, value });
  }
  private updatePicks(dt: number) {
    const p = this.p, R = 18 + this.opts.upgrades.magnet * 10 + (this.power.magnet > 0 ? 110 : 0);
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const k = this.picks[i];
      k.t += dt;
      const d2 = k.pos.distanceToSquared(p.pos);
      if (p.alive && (k.kind === "coin" ? d2 < R * R : d2 < 22 * 22)) { if (k.kind === "coin" && d2 > 22 * 22) { k.pos.lerp(p.pos, Math.min(1, dt * 6)); } else { this.take(k); this.kits[`pick-${k.kind}`].put(k.slot); this.picks.splice(i, 1); continue; } }
      if (k.t > 40) { this.kits[`pick-${k.kind}`].put(k.slot); this.picks.splice(i, 1); continue; }
      ee.set(0, k.t * 2, 0, "YXZ"); qq.setFromEuler(ee);
      m4.compose(pp.set(k.pos.x, k.pos.y + Math.sin(k.t * 2) * 1.5, k.pos.z), qq, ss.setScalar(k.kind === "coin" ? 4 : 5));
      this.kits[`pick-${k.kind}`].set(k.slot, m4);
      if (Math.random() < 0.15) this.glow.spawn(k.pos.x + (Math.random() - 0.5) * 8, k.pos.y + (Math.random() - 0.5) * 8, k.pos.z + (Math.random() - 0.5) * 8, 0, 2, 0, 0.6, 1.4, k.kind === "coin" ? 0xffd84a : k.kind === "life" ? 0xff5a7a : 0x9ae8ff, 0);
    }
  }
  private take(k: Pickup) {
    const p = this.p, up = this.opts.upgrades;
    this.glow.burst(k.pos.x, k.pos.y, k.pos.z, 14, 20, 0.5, 2, k.kind === "coin" ? 0xffd84a : 0x9ae8ff, 0, 1);
    switch (k.kind) {
      case "coin": { const v = Math.max(1, Math.round(k.value)); this.coins += v; this.phaseCoins += v; this.stageCoins += v; this.opts.onCoins(this.coins); sfx("coin", { rate: 0.95 + Math.random() * 0.15 }); return; }
      case "repair": p.hp = Math.min(p.max, p.hp + p.max * 0.5); sfx("repair"); break;
      case "life": if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); } else { p.hp = p.max; } sfx("life"); break;
      case "missiles": this.missiles = Math.min(missileCap(up.missiles), this.missiles + 4); this.opts.onAmmo(this.missiles, this.bombs); sfx("ammo"); break;
      case "bombs": this.bombs = Math.min(bombCap(up.bombs), this.bombs + 3); this.opts.onAmmo(this.missiles, this.bombs); sfx("ammo"); break;
      default: {
        const id = k.kind as PowerId;
        this.power[id] = POWER_SECS[id];
        if (id === "shield") this.shield.visible = true;
        if (id === "wingmen") for (let i = 0; i < 2; i++) { const u = this.spawn("wing", 0, v1.copy(p.pos).add(v2.set(i ? 30 : -30, 15, -40)), p.yaw); u.speed = p.speed; }
        sfx("power");
      }
    }
    this.opts.onEvent({ k: "pickup", what: k.kind });
  }

  // ---------------------------------------------------------------- the phase
  private checkPhase(dt: number) {
    this.phaseT += dt;
    if (this.kills < this.goal) return;
    // won: a moment to breathe, then on
    this.mode = "phaseEnd";
    sfx("phase_clear");
    this.opts.onEvent({ k: "phaseDone", no: this.ph.no, coins: this.phaseCoins });
    this.startCine("end", 3.4, this.p.pos);
    setTimeout(() => this.nextPhase(), 3400);
  }
  private nextPhase() {
    if (this.phaseI >= this.plan.phases.length - 1) {
      this.opts.onEvent({ k: "stageDone", n: this.stage, codename: this.plan.codename, coins: this.stageCoins });
      sfx("stage_clear");
      this.stage++; this.plan = stagePlan(this.stage); this.pow = gunPower(this.stage); this.phaseI = 0; this.stageCoins = 0;
      this.buildWorld();
      this.setupPhase("intro");
      setTimeout(() => this.opts.onEvent({ k: "stage", n: this.stage, codename: this.plan.codename, phases: this.plan.phases.length, fresh: true, restart: false }), 400);
      this.phaseEvent();
      return;
    }
    this.phaseI++;
    this.setupPhase("intro");
    this.phaseEvent();
  }

  // ---------------------------------------------------------------- drawing the war
  private drawUnits() {
    for (const u of this.units) {
      if (!u.alive) continue;
      const k = this.kits[u.kit]; if (!k || u.slot < 0) continue;
      ee.set(-u.pitch, u.yaw, -u.roll, "YXZ"); qq.setFromEuler(ee);
      m4.compose(u.pos, qq, ss.setScalar(u.scale));
      k.set(u.slot, m4);
      const f = u.flash, st = u.stun > 0 ? 0.5 : 0;
      k.tint(u.slot, 1 + f * 1.5, 1 + f * 1.2 - st * 0.3, 1 + f + st);
      if (u.kind === "heli") {
        const h = u as Unit & { rotor: number; tail: number };
        v1.set(0, 2.1, 0.6).applyQuaternion(qq).add(u.pos); ee.set(-u.pitch, u.yaw + this.time * 30, -u.roll, "YXZ"); q2.setFromEuler(ee); m4.compose(v1, q2, ss.setScalar(1)); this.kits.rotor.set(h.rotor, m4);
        v1.set(0.4, 0.8, -9).applyQuaternion(qq).add(u.pos); ee.set(this.time * 40, u.yaw + Math.PI / 2, 0, "YXZ"); q2.setFromEuler(ee); m4.compose(v1, q2, ss.setScalar(1)); this.kits.tail.set(h.tail, m4);
      }
    }
  }

  // ---------------------------------------------------------------- the camera
  private startCine(kind: NonNullable<Game["cine"]>["kind"], dur: number, at: THREE.Vector3) { this.cine = { kind, t: 0, dur, at: at.clone() }; }
  private cinematics(rdt: number) {
    const c = this.cine; if (!c) return;
    c.t += rdt;
    if (c.t >= c.dur) { this.cine = null; if (c.kind === "phase" && this.mode === "intro") this.mode = "play"; }
  }
  private updateCamera(rdt: number) {
    const p = this.p, cam = this.camera, c = this.cine;
    this.shake = Math.max(0, this.shake - rdt * 2);
    fwdOf(v1, p.yaw, p.pitch);
    // the chase view: close behind and a little above, the roll leaning in
    let px = p.pos.x - v1.x * 15, py = p.pos.y - v1.y * 15 + 4.2, pz = p.pos.z - v1.z * 15;
    let lx = p.pos.x + v1.x * 40, ly = p.pos.y + v1.y * 40 + 1.5, lz = p.pos.z + v1.z * 40;
    let fov = 62 + (p.speed - 80) * 0.18, k = Math.min(1, rdt * 8), roll = p.roll * 0.35;
    if (this.mode === "attract") { const a = this.time * 0.2; px = p.pos.x + Math.sin(a) * 26; py = p.pos.y + 6; pz = p.pos.z + Math.cos(a) * 26; lx = p.pos.x; ly = p.pos.y; lz = p.pos.z; fov = 46; k = Math.min(1, rdt * 3); roll = 0; }
    if (c) {
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u);
      if (c.kind === "phase") {
        // swing past the jet from in front-side to the chase view
        const a = (1 - e) * 2.4;
        px = p.pos.x + Math.sin(p.yaw + a) * (22 + (1 - e) * 10) * 1 + 0; pz = p.pos.z + Math.cos(p.yaw + a) * (22 + (1 - e) * 10); py = p.pos.y + 3 + e * 1.5;
        if (e > 0.85) { const t = (e - 0.85) / 0.15; px += (p.pos.x - v1.x * 15 - px) * t; pz += (p.pos.z - v1.z * 15 - pz) * t; }
        lx = p.pos.x + v1.x * 20 * e; ly = p.pos.y + 1; lz = p.pos.z + v1.z * 20 * e; fov = 50 + e * 12; k = 1; roll = 0;
      } else if (c.kind === "kill") {
        // beside the wreck, slowed down
        px = c.at.x + 40 + Math.sin(c.t) * 20; py = c.at.y + 25; pz = c.at.z - 60 + c.t * 15; lx = c.at.x; ly = c.at.y; lz = c.at.z; fov = 55; k = Math.min(1, rdt * 6); roll = 0;
        if (!p.alive) k = 0;
      } else if (c.kind === "end") {
        const a = e * 2.2; px = p.pos.x + Math.sin(p.yaw + Math.PI + a) * 28; pz = p.pos.z + Math.cos(p.yaw + Math.PI + a) * 28; py = p.pos.y + 6; lx = p.pos.x; ly = p.pos.y; lz = p.pos.z; fov = 52; k = Math.min(1, rdt * 4); roll = 0;
      } else if (c.kind === "down") { px = c.at.x + 60; py = c.at.y + 40; pz = c.at.z - 60; lx = p.pos.x; ly = p.pos.y; lz = p.pos.z; fov = 55; k = Math.min(1, rdt * 2); roll = 0; }
    }
    // the boss: look past the jet at it for a moment at the start of the fight
    if (this.boss && this.ph.kind === "boss" && this.phaseT < 3 && this.mode === "play") { lx += (this.boss.pos.x - lx) * 0.4; ly += (this.boss.pos.y - ly) * 0.4; lz += (this.boss.pos.z - lz) * 0.4; }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * k;
    this.camLook.x += (lx - this.camLook.x) * Math.min(1, k * 1.5); this.camLook.y += (ly - this.camLook.y) * Math.min(1, k * 1.5); this.camLook.z += (lz - this.camLook.z) * Math.min(1, k * 1.5);
    // never below the ground
    const g = Math.max(this.world.heightAt(this.camPos.x, this.camPos.z), this.world.water) + 4;
    if (this.camPos.y < g) this.camPos.y = g;
    const sh = this.reduced ? 0 : this.shake * this.shake;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * sh * 3, this.camPos.y + (Math.random() - 0.5) * sh * 2, this.camPos.z + (Math.random() - 0.5) * sh * 3);
    cam.up.set(0, 1, 0); cam.lookAt(this.camLook); cam.rotateZ(-roll);
    this.fov += (fov - this.fov) * Math.min(1, rdt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  // ---------------------------------------------------------------- the 2-D HUD layer: sights, markers, lock, radar
  private drawHud() {
    const c = this.ctx2, W = this.w, H = this.h, dpr = this.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (this.mode === "attract" || !this.p.alive) return;
    const p = this.p, cam = this.camera;
    const small = W < 600;
    // the gun sight, where the guns converge 400 m ahead
    fwdOf(v1, p.yaw, p.pitch); v2.copy(p.pos).addScaledVector(v1, 400).project(cam);
    const sx = (v2.x * 0.5 + 0.5) * W, sy = (-v2.y * 0.5 + 0.5) * H;
    c.strokeStyle = "rgba(120,255,200,.9)"; c.lineWidth = 2;
    c.beginPath(); c.arc(sx, sy, 16, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(sx - 26, sy); c.lineTo(sx - 18, sy); c.moveTo(sx + 18, sy); c.lineTo(sx + 26, sy); c.moveTo(sx, sy - 26); c.lineTo(sx, sy - 18); c.stroke();
    c.fillStyle = "rgba(120,255,200,.9)"; c.fillRect(sx - 1.5, sy - 1.5, 3, 3);
    // markers: enemies (red), what we protect / targets (blue / gold)
    let off = 0;
    const objective = this.ph.kind === "strike" || this.ph.kind === "naval" || this.ph.kind === "airship" || this.ph.kind === "boss";
    for (const u of this.units) {
      if (!u.alive || u.dying > 0) continue;
      const enemy = u.team === 1, mine = u === this.ally;
      if (!enemy && !mine) continue;
      if (enemy && u.parent && !u.weak) continue;
      const d = u.pos.distanceTo(p.pos);
      if (enemy && d > 2600 && !(objective && (u.weak || u === this.boss))) continue;
      v2.copy(u.pos).project(cam);
      const behind = v2.z > 1;
      let x = (v2.x * 0.5 + 0.5) * W, y = (-v2.y * 0.5 + 0.5) * H;
      const col = mine ? "#5AC8FF" : u.weak || u === this.boss ? "#FFD84A" : "#FF5A4A";
      if (!behind && x > 0 && x < W && y > 0 && y < H) {
        const s = clamp(2600 / Math.max(50, d) * 2, 7, 22);
        c.strokeStyle = col; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x - s, y - s + 5); c.lineTo(x - s, y - s); c.lineTo(x - s + 5, y - s); c.moveTo(x + s - 5, y - s); c.lineTo(x + s, y - s); c.lineTo(x + s, y - s + 5); c.moveTo(x + s, y + s - 5); c.lineTo(x + s, y + s); c.lineTo(x + s - 5, y + s); c.moveTo(x - s + 5, y + s); c.lineTo(x - s, y + s); c.lineTo(x - s, y + s - 5); c.stroke();
        if (d < 1800 && !small || u === p.lock || mine || u.weak) { c.fillStyle = col; c.font = "700 11px system-ui"; c.textAlign = "center"; c.fillText(mine ? `${Math.round((u.hp / u.max) * 100)}%` : `${Math.round(d)} m`, x, y + s + 13); }
        if (u.max < 1e8 && (u.big || u.weak) && enemy) { const w2 = s * 2; c.fillStyle = "rgba(0,0,0,.5)"; c.fillRect(x - s, y - s - 7, w2, 3); c.fillStyle = col; c.fillRect(x - s, y - s - 7, w2 * clamp(u.hp / u.max, 0, 1), 3); }
      } else if (off < 6 && (d < 1500 || mine || objective)) {
        // an arrow at the edge pointing to it
        off++;
        if (behind) { x = W - x; y = H - y; }
        const cx = W / 2, cy = H / 2, ang = Math.atan2(y - cy, x - cx);
        const ex = cx + Math.cos(ang) * (W / 2 - 30), ey = cy + Math.sin(ang) * (H / 2 - 30);
        c.save(); c.translate(clamp(ex, 30, W - 30), clamp(ey, 70, H - 30)); c.rotate(ang);
        c.fillStyle = col; c.beginPath(); c.moveTo(12, 0); c.lineTo(-6, -8); c.lineTo(-6, 8); c.closePath(); c.fill(); c.restore();
      }
    }
    // the lock: a square closing in on the target, red and steady when locked
    if (p.lock && p.lock.alive && p.lockT > 0) {
      v2.copy(p.lock.pos).project(cam);
      if (v2.z < 1) {
        const x = (v2.x * 0.5 + 0.5) * W, y = (-v2.y * 0.5 + 0.5) * H, s = 40 - p.lockT * 22;
        c.strokeStyle = p.lockT >= 1 ? "#FF3A3A" : "rgba(255,220,90,.9)"; c.lineWidth = p.lockT >= 1 ? 3 : 2;
        c.save(); c.translate(x, y); c.rotate((1 - p.lockT) * 0.8); c.strokeRect(-s, -s, s * 2, s * 2); c.restore();
        if (p.lockT >= 1) { c.fillStyle = "#FF3A3A"; c.font = "800 12px system-ui"; c.textAlign = "center"; c.fillText("LOCK", x, y - s - 8); }
      }
    }
    // the bomb sight: where a bomb would land now
    if (this.bombs > 0 && (this.ph.kind === "strike" || this.ph.kind === "naval" || this.ph.kind === "boss")) {
      this.bombImpact(v2).project(cam);
      if (v2.z < 1) { const x = (v2.x * 0.5 + 0.5) * W, y = (-v2.y * 0.5 + 0.5) * H; c.strokeStyle = "rgba(255,200,90,.9)"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 10, 0, Math.PI * 2); c.moveTo(x - 16, y); c.lineTo(x + 16, y); c.moveTo(x, y - 16); c.lineTo(x, y + 16); c.stroke(); }
    }
    // the radar, top right (below the menu button)
    const R = small ? 46 : 62, rx = W - R - (small ? 12 : 18), ry = (small ? 150 : 116) + R;
    c.fillStyle = "rgba(10,20,26,.62)"; c.beginPath(); c.arc(rx, ry, R, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "rgba(120,255,200,.45)"; c.lineWidth = 1.5; c.beginPath(); c.arc(rx, ry, R, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.arc(rx, ry, R * 0.5, 0, Math.PI * 2); c.stroke();
    const scale = R / 2200, cy2 = Math.cos(p.yaw), sy2 = Math.sin(p.yaw);
    for (const u of this.units) {
      if (!u.alive || u.dying > 0 || (u.parent && !u.weak)) continue;
      const dx = u.pos.x - p.pos.x, dz = u.pos.z - p.pos.z;
      const lx = -(dx * cy2 - dz * sy2), lz = dx * sy2 + dz * cy2;
      let x = lx * scale, y = -lz * scale; const l = Math.hypot(x, y); if (l > R - 3) { x *= (R - 3) / l; y *= (R - 3) / l; }
      c.fillStyle = u.team === 0 ? (u === this.ally ? "#5AC8FF" : "#9AE8FF") : u.weak || u === this.boss ? "#FFD84A" : "#FF5A4A";
      c.fillRect(rx + x - 2, ry + y - 2, u.big || u === this.ally ? 5 : 3.5, u.big || u === this.ally ? 5 : 3.5);
    }
    c.fillStyle = "#FFFFFF"; c.beginPath(); c.moveTo(rx, ry - 6); c.lineTo(rx - 4, ry + 4); c.lineTo(rx + 4, ry + 4); c.closePath(); c.fill();
    // missiles coming for you: a red ring
    if (this.missilesF.some((m) => m.toPlayer)) { c.strokeStyle = `rgba(255,60,60,${0.5 + 0.5 * Math.sin(this.time * 18)})`; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6); }
  }

  // ---------------------------------------------------------------- the autopilot (tests and card clips)
  /** where a bomb dropped now would land (the bomb sight) */
  private bombImpact(out: THREE.Vector3) {
    const p = this.p;
    fwdOf(bv, p.yaw, p.pitch).multiplyScalar(p.speed * 0.9); bv.y -= 4;
    out.copy(p.pos);
    for (let k = 0; k < 160; k++) { bv.y -= 26 * 0.05; bv.multiplyScalar(1 - 0.05 * 0.05); out.addScaledVector(bv, 0.05); if (out.y < Math.max(this.world.water, this.world.heightAt(out.x, out.z))) break; }
    return out;
  }
  private botOut = 0;
  private autoFly(dt: number) {
    const p = this.p;
    // a fighter close by first (as a pilot would), then the objective
    let best: Unit | null = null, bd = 1e12, threat: Unit | null = null, td = 650 * 650;
    const objective = this.ph.kind !== "sweep" && this.ph.kind !== "defend" && this.ph.kind !== "intercept";
    for (const u of this.units) {
      if (!u.alive || u.team !== 1 || u.dying > 0 || (u.parent && !u.weak)) continue;
      const d = u.pos.distanceToSquared(p.pos);
      if ((u.kind === "fighter" || u.kind === "heli") && d < td && (!objective || d < 300 * 300 || (this.ph.kind !== "boss" && v2.subVectors(u.pos, p.pos).dot(fwdOf(v1, p.yaw, p.pitch)) > 0.85 * Math.sqrt(d)))) { td = d; threat = u; }
      const w = d * (u.weak || u === this.boss ? 0.6 : 1); if (w < bd) { bd = w; best = u; }
    }
    if (threat) { best = threat; bd = td; }
    const tgt = best ? best.pos : this.ally ? this.ally.pos : v2.set(0, 500, 0);
    v3.subVectors(tgt, p.pos);
    const ground = !!best && !best.air, h = Math.hypot(v3.x, v3.z);
    this.botOut -= dt;
    if (ground) {
      // attack runs: come in high, dive on it with the guns going, climb out straight ahead and come round again
      // (the run out goes on until there's room for a long, shallow pass)
      if (this.botOut > 0 && h > 700) this.botOut = 0;
      if (this.botOut > 0 || h < 170) { if (this.botOut <= 0) this.botOut = 7; v3.set(Math.sin(p.yaw) * 500, tgt.y + 240 - p.pos.y, Math.cos(p.yaw) * 500); }
      else if (h > 700) v3.y += 240;
      else v3.y += 6;
    }
    const wy = Math.atan2(v3.x, v3.z), wp = clamp(Math.atan2(v3.y, Math.hypot(v3.x, v3.z)), -0.7, 0.6);
    this.stick.x = clamp(-angDiff(wy, p.yaw) * 2.2, -1, 1);
    this.stick.y = clamp((wp - p.pitch) * 3, -1, 1);
    this.boostKey = bd > 1600 * 1600 && p.boost > 0.3;
    if (p.lockT >= 1 && Math.random() < 0.02) this.fireMissile();
    // bombs away when the sight sits on it
    if (ground && best && this.bombs > 0 && h < 900 && this.botOut <= 0) { this.bombImpact(v1); const r = (RAD[best.kind] ?? 10) * best.scale + 12; if ((v1.x - best.pos.x) ** 2 + (v1.z - best.pos.z) ** 2 < r * r) this.dropBomb(); }
    if (this.missilesF.some((m) => m.toPlayer) && p.flareT <= 0) this.flare();
  }

  // ---------------------------------------------------------------- the HUD numbers
  private pushHud() {
    const ph = this.ph, p = this.p, kind = ph.kind;
    const prog = this.goal > 0 ? clamp(this.kills / this.goal, 0, 1) : 0;
    const noun = kind === "sweep" || kind === "defend" ? "aircraft down" : kind === "intercept" ? "bombers down" : kind === "escort" ? "waypoints" : kind === "strike" ? "targets hit" : kind === "naval" ? "ships sunk" : kind === "airship" ? "airships down" : "weak points";
    const weakLeft = this.boss ? this.units.filter((u) => u.alive && u.parent === this.boss && u.weak && u.dying === 0).length : 0;
    const weakAll = this.boss ? Math.max(1, (this.boss as Unit & { weakN?: number }).weakN ?? weakLeft) : 1;
    if (this.boss && !(this.boss as Unit & { weakN?: number }).weakN) (this.boss as Unit & { weakN?: number }).weakN = weakLeft;
    const powers: Hud["powers"] = [];
    for (const id of POWERS) if (this.power[id] > 0) powers.push({ id, left: this.power[id], secs: POWER_SECS[id] });
    this.opts.onHud({
      stage: this.stage, codename: this.plan.codename, phase: this.phaseI + 1, phases: this.plan.phases.length,
      title: kind === "boss" ? this.plan.boss.name : ph.title, place: ph.place,
      prog: kind === "boss" ? 1 - weakLeft / weakAll : prog, progText: kind === "boss" ? `${weakAll - weakLeft} / ${weakAll} ${noun}` : `${Math.min(this.kills, this.goal)} / ${this.goal} ${noun}`,
      hp: Math.max(0, p.hp), maxHp: p.max, boost: this.power.overdrive > 0 ? 1 : p.boost, lives: this.lives, coins: this.coins,
      missiles: this.missiles, missileCap: missileCap(this.opts.upgrades.missiles), bombs: this.bombs, bombCap: bombCap(this.opts.upgrades.bombs),
      missile: this.opts.missile, bomb: this.opts.bomb, gun: this.opts.gun, lock: p.lock ? p.lockT : 0, power: this.pow, powers,
      boss: this.boss && this.boss.dying === 0 ? { name: this.plan.boss.name, hp: weakLeft / weakAll } : null,
      ally: this.ally && this.ally.alive ? { name: this.ally.kind === "base" ? "Our airbase" : "Transport", hp: clamp(this.ally.hp / this.ally.max, 0, 1) } : null,
      mode: this.mode, remix: this.plan.remix, accent: theaterOf(this.plan.theater).colors[3],
    });
  }

  // ---------------------------------------------------------------- input
  setStick(x: number, y: number) { this.stick.x = x; this.stick.y = y; }
  setBoost(on: boolean) { this.boostKey = on; }
  setFire(on: boolean) { this.fireKey = on; }
  private drag: { id: number; x: number; y: number } | null = null;
  private onPointer = (e: PointerEvent) => {
    // desktop: drag with the mouse to steer (touch uses the on-screen stick)
    if (e.pointerType !== "mouse") return;
    if (e.type === "pointerdown" && e.target === this.renderer.domElement) { this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; if (e.button === 2) this.fireMissile(); return; }
    if (!this.drag || e.pointerId !== this.drag.id) return;
    if (e.type === "pointermove") { this.setStick(clamp((e.clientX - this.drag.x) / 120, -1, 1), clamp(-(e.clientY - this.drag.y) / 120, -1, 1)); }
    if (e.type === "pointerup") { this.drag = null; this.setStick(0, 0); }
  };
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (c === "Space" || c === "ShiftLeft" || c === "ShiftRight") this.boostKey = down;
    if (c === "KeyJ") this.fireKey = down;
    if (down && !this.keys.has(c)) {
      if (c === "KeyK" || c === "KeyE") this.fireMissile();
      if (c === "KeyB" || c === "KeyQ") this.dropBomb();
      if (c === "KeyF") this.flare();
    }
    if (down) this.keys.add(c); else this.keys.delete(c);
  };

  // ---------------------------------------------------------------- size, teardown
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(2, pixelRatioFor(this.quality) * 1.2);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
    const sc = this.h * this.renderer.getPixelRatio() / (2 * Math.tan((this.fov * Math.PI) / 360));
    this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.fov); void sc;
  }
  setLoadout(o: Pick<GameOptions, "gun" | "missile" | "bomb" | "upgrades">) { Object.assign(this.opts, o); }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointer); window.removeEventListener("pointermove", this.onPointer); window.removeEventListener("pointerup", this.onPointer);
    this.gov.dispose();
    for (const k of Object.values(this.kits)) k.dispose();
    this.tracer.geometry.dispose(); this.tracer.dispose();
    this.jet.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.jetMat.dispose();
    this.world?.dispose(); this.fx.dispose(); this.glow.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __jet?: Game }).__jet;
  }
  get isPhone() { return isPhone(); }
}
const q2 = new THREE.Quaternion();
/** pickups glow a little (an emissive copy of the craft material) */
function glowMatFor(k: PickKind, base: THREE.MeshStandardMaterial) {
  const m = base.clone(); m.emissive = new THREE.Color(k === "coin" ? 0x6a4a00 : k === "life" ? 0x5a0a1a : 0x0a3a5a); m.emissiveIntensity = 1; m.metalness = 0.5; m.roughness = 0.3;
  return m;
}
