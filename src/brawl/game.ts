// Skybrawl Aces — the air brawl. You fly your plane through a sky full of rival pilots who fight each other as much as
// you (a free-for-all with live standings and a kill feed), steering with the thumb stick, the mouse or the keys; the
// guns fire by themselves when someone is in the sights (or on FIRE), rockets chase, bombs fall on ground targets and
// ships, a FLIP turns you round in a looping half-roll and a ROLL dodges bullets. A stage is a run of rounds — brawls,
// ace hunts, bomber waves, balloon fields, ground raids, squad clashes, ring rallies, convoys — and a boss whose
// engines and guns come off one by one; each round rolls straight into the next and the next stage starts by itself.
// The camera flies close behind, sweeps round the plane at every start, slows down for the big kills, watches your
// wreck fall and circles you when a stage is won. Markers, names, the sights and the arrows to off-screen rivals are
// drawn on a 2-D layer above the 3-D picture; nothing is allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { World, ARENA } from "./world";
import { Fx, Blasts } from "./fx";
import { glowTex, puffTex, liveryMat, bakeLivery, box, cone, cyl, merge } from "./art/kit";
import {
  frameGeo, propGeo, discGeo, bomberGeo, BOMBER_PROPS, balloonGeo, blimpGeo, flakGeo, hangarGeo, tankGeo, radarGeo, bunkerGeo, gunboatGeo, freighterGeo, destroyerGeo,
  bossGeo, turretGeo, podGeo, pickGeo, ringGeo, type PickKind, type Airframe,
} from "./art/models";
import { stagePlan, gunPower, PILOTS, rng, type RoundPlan, type StagePlan } from "./stages";
import { FRAMES, planeOf, frameOf, gunOf, rocketOf, bombOf, maxHp, rocketCap, bombCap, magnetR, wingCount, gunBoost, type FrameId, type GunId, type RocketId, type BombId, type UpgradeId } from "./gear";
import { sfx, Engine, type BrawlSfx } from "./sound";
import type { BossKind } from "./skies";

export type Mode = "attract" | "intro" | "play" | "down" | "roundEnd" | "stageEnd";
export type PowerId = "rapid" | "fire" | "shield" | "turbo" | "magnet" | "wingmen";
export const POWER_SECS: Record<PowerId, number> = { rapid: 12, fire: 12, shield: 14, turbo: 10, magnet: 16, wingmen: 45 };
const POWERS: PowerId[] = ["rapid", "fire", "shield", "turbo", "magnet", "wingmen"];
type Kind = "pilot" | "wing" | "ace" | "bomber" | "balloon" | "blimp" | "flak" | "hangar" | "tank" | "radar" | "bunker" | "gunboat" | "freighter" | "destroyer" | "boss" | "turret" | "pod";

export interface Standing { name: string; score: number; you: boolean; color: string }
export interface Hud {
  stage: number; stageName: string; round: number; rounds: number; kind: RoundPlan["kind"]; title: string; prog: number; progText: string;
  hp: number; maxHp: number; turbo: number; lives: number; coins: number; rockets: number; rocketCap: number; bombs: number; bombCap: number;
  rocket: RocketId; bomb: BombId; gun: GunId; powers: { id: PowerId; left: number; secs: number }[];
  boss: { name: string; hp: number } | null; ace: { name: string; hp: number } | null; standings: Standing[] | null; place: number; field: number;
  mode: Mode; remix: boolean; flip: number; roll: number; lock: number; kills: number; power: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; rounds: number; fresh: boolean; restart: boolean }
  | { k: "round"; no: number; of: number; title: string; hint: string; kind: RoundPlan["kind"] }
  | { k: "roundDone"; no: number; coins: number; place: number; field: number } | { k: "stageDone"; n: number; name: string; coins: number }
  | { k: "fail"; why: string } | { k: "down"; lives: number; why?: string } | { k: "boss"; name: string } | { k: "bossDown"; name: string } | { k: "ace"; name: string } | { k: "aceDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: PickKind } | { k: "kill"; streak: number; name: string } | { k: "radio"; text: string }
  | { k: "feed"; a: string; b: string; you: 0 | 1 | 2 };

export interface GameOptions {
  stage: number; round: number; lives: number; coins: number;
  plane: string; gun: GunId; rocket: RocketId; bomb: BombId; rockets: number; bombs: number; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onAmmo: (rockets: number, bombs: number) => void;
  /** a round has started: come back here */
  onCheckpoint: (stage: number, round: number) => void;
  onKills?: (n: number) => void;
}
interface Unit {
  id: number; kind: Kind; kit: string; team: number; name: string; air: boolean; plane: boolean; frame: FrameId | null;
  pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; pitch: number; roll: number; speed: number; scale: number;
  hp: number; max: number; alive: boolean; dying: number; slot: number; props: number[]; discs: number[]; spin: number;
  colA: THREE.Color; colB: THREE.Color; hex: string;
  t: number; fireT: number; burst: number; target: Unit | null; you: boolean; retarget: number; evade: number; evDir: number; skill: number;
  wp: THREE.Vector3; parent: Unit | null; off: THREE.Vector3; weak: boolean; value: number; big: boolean;
  score: number; lastHit: number; smokeT: number; respawn: number; path: number; hitT: number;
}
interface Shot { pos: THREE.Vector3; vel: THREE.Vector3; target: Unit | null; life: number; dmg: number; splash: number; slot: number; homing: number; big: boolean }
interface Drop { pos: THREE.Vector3; vel: THREE.Vector3; kind: BombId; slot: number; sub: boolean }
interface Pickup { kind: PickKind; pos: THREE.Vector3; slot: number; t: number; value: number; vel: THREE.Vector3 }
interface Ring { pos: THREE.Vector3; yaw: number; slot: number; done: boolean }
interface Zone { pos: THREE.Vector3; r: number; t: number; dps: number }

const START_LIVES = 3, MAX_LIVES = 5, YOU = 0;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(0, 0, 0, "YXZ"), pp = new THREE.Vector3(), ss = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), tc = new THREE.Color();
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const fwdOf = (out: THREE.Vector3, yaw: number, pitch: number) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
/** how close a bullet must pass to hit, per kind */
const RAD: Record<Kind, number> = { pilot: 6, wing: 6, ace: 7, bomber: 15, balloon: 9, blimp: 18, flak: 5, hangar: 12, tank: 7, radar: 6, bunker: 7, gunboat: 9, freighter: 14, destroyer: 18, boss: 50, turret: 5, pod: 5 };
const HP: Record<Kind, number> = { pilot: 90, wing: 140, ace: 700, bomber: 380, balloon: 110, blimp: 900, flak: 200, hangar: 380, tank: 260, radar: 260, bunker: 420, gunboat: 520, freighter: 1100, destroyer: 1800, boss: 1, turret: 420, pod: 520 };
const COINS: Record<Kind, number> = { pilot: 6, wing: 0, ace: 80, bomber: 14, balloon: 4, blimp: 22, flak: 8, hangar: 12, tank: 10, radar: 12, bunker: 12, gunboat: 20, freighter: 30, destroyer: 40, boss: 0, turret: 12, pod: 16 };
const TEAM_A = "#3AA0FF", TEAM_B = "#FF4A3A";
const LIVERY = ["#E0303A", "#2F7BD8", "#F2C230", "#3AA858", "#8A4AD8", "#F2843A", "#2AB8B8", "#E85AA0", "#5A6A7A", "#C8A060", "#1E2A58", "#EEF2F6", "#6A3A2A", "#A8D840"];

class Kit {
  mesh: THREE.InstancedMesh; private free: number[] = []; private used: Uint8Array; private hi = -1; private cap: number;
  private iA: THREE.InstancedBufferAttribute | null = null; private iB: THREE.InstancedBufferAttribute | null = null;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D, livery = false, cast = false) {
    if (livery) {
      this.iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      geo.setAttribute("iA", this.iA); geo.setAttribute("iB", this.iB);
    }
    this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = cast;
    this.cap = cap; this.used = new Uint8Array(cap);
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); }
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
  livery(i: number, a: THREE.Color, b: THREE.Color) {
    if (i < 0 || !this.iA || !this.iB) return;
    this.iA.setXYZ(i, a.r, a.g, a.b); this.iB.setXYZ(i, b.r, b.g, b.b); this.iA.needsUpdate = true; this.iB.needsUpdate = true;
  }
  clear() { this.free.length = 0; for (let i = this.cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); } this.used.fill(0); this.hi = -1; this.mesh.count = 0; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera;
  world!: World; private quality: Quality; private gov: FrameGovernor; private pr: number;
  private host: HTMLElement; opts: GameOptions;
  plan!: StagePlan; roundI = 0; stage = 1; rd!: RoundPlan;
  mode: Mode = "attract";
  private raf = 0; private last = 0; running = false; time = 0; private slow = 1;
  // the player
  p = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 70, hp: 260, max: 260, turbo: 1, alive: true, inv: 0, fireT: 0, rockT: 0, bombT: 0, deadT: 0, pullUp: false, out: false, flip: 0, flipDir: 1, flipCd: 0, dodge: 0, dodgeDir: 1, dodgeCd: 0, lock: null as Unit | null, lockT: 0, spin: 0 };
  stick = { x: 0, y: 0 }; private keys = new Set<string>(); private turboKey = false; private fireKey = false; private mouse = { x: 0, y: 0, on: false, fire: false };
  lives = START_LIVES; coins = 0; rockets = 6; bombs = 4; private roundCoins = 0; private stageCoins = 0; private streak = 0; private streakT = 0;
  power: Record<PowerId, number> = { rapid: 0, fire: 0, shield: 0, turbo: 0, magnet: 0, wingmen: 0 };
  pow = 1; kills = 0; private roundKills = 0; private assist = 1; private refill = false; private team = 0; private goalN = 0; private spawnT = 0; private crateT = 0; private coinT = 0;
  // the sky
  units: Unit[] = []; private nextId = 1; private boss: Unit | null = null; private ace: Unit | null = null;
  private bullets: Float32Array; private nb = 0; private bulletN = 520;
  private shots: Shot[] = []; private drops: Drop[] = []; private picks: Pickup[] = []; private rings: Ring[] = []; private ringI = 0; private zones: Zone[] = [];
  private kits: Record<string, Kit> = {}; private frames: Partial<Record<FrameId, Airframe>> = {};
  private tracer!: THREE.InstancedMesh; private beam!: THREE.Mesh; private beamOn = false; private arcs!: THREE.LineSegments; private arcT = 0;
  private plane!: THREE.Group; private planeMat: THREE.MeshStandardMaterial; private liveMat: THREE.MeshStandardMaterial; private propMeshes: THREE.Object3D[] = []; private flame: THREE.Mesh | null = null; private shield!: THREE.Mesh;
  readonly fx: Fx; readonly glow: Fx; readonly blasts: Blasts;
  private engine = new Engine();
  // camera
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3();
  cine: { kind: "intro" | "round" | "kill" | "boss" | "end" | "down" | "flip"; t: number; dur: number; at: THREE.Vector3; side: number } | null = null;
  private shake = 0; private fov = 64; private killCamT = 0; private killCamCd = 0;
  // the HUD layer
  private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D; private dpr = 1;
  private flakT = 0; private hudT = 0; private warnT = 0; private roundT = 0; private hitMark = 0; private pingT = 0; private endT = 0;
  private pops: { x: number; y: number; z: number; t: number; text: string; color: string }[] = [];
  autopilot = false;
  private w = 1; private h = 1;
  private reduced: boolean; private phone: boolean;
  private names: string[] = []; private R: () => number = Math.random;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone();
    this.reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality);
    this.renderer.domElement.className = "sb-canvas";
    host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "sb-overlay"; host.appendChild(this.overlay);
    this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(64, 1, 1, 12000);
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 600 : 1300, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 500 : 1000, true);
    this.blasts = new Blasts(this.scene, this.quality === "low" ? 110 : 200); this.blasts.glow = this.glow;
    this.bullets = new Float32Array(this.bulletN * 12);
    // ---- materials and kits
    this.liveMat = liveryMat();
    this.planeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.12 });
    const plain = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.1 });
    const K = (key: string, g: THREE.BufferGeometry, cap: number, mat: THREE.Material = plain, livery = false) => { this.kits[key] = new Kit(g, mat, cap, this.scene, livery); };
    K("prop", propGeo(2), 70);
    K("disc", discGeo(), 70, new THREE.MeshBasicMaterial({ color: 0xe8e8e8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    K("bomber", bomberGeo(), 14, this.liveMat, true); K("balloon", balloonGeo(), 32); K("blimp", blimpGeo(), 8, this.liveMat, true);
    K("flak", flakGeo(), 30); K("hangar", hangarGeo(), 10); K("tank", tankGeo(), 12); K("radar", radarGeo(), 8); K("bunker", bunkerGeo(), 12);
    K("gunboat", gunboatGeo(), 10); K("freighter", freighterGeo(), 10); K("destroyer", destroyerGeo(), 6);
    K("turret", turretGeo(), 14); K("pod", podGeo(), 10);
    K("rocket", merge([cyl(0.28, 0.28, 2.4, "#E8E4DC", 0, 0, 0, Math.PI / 2), cone(0.28, 0.7, "#E84A3A", 0, 0, 1.55, Math.PI / 2), box(1.0, 0.06, 0.5, "#5A6068", 0, 0, -1.0), box(0.06, 1.0, 0.5, "#5A6068", 0, 0, -1.0)]), 48);
    K("bombm", merge([cyl(0.5, 0.5, 1.6, "#3A4048", 0, 0, 0, Math.PI / 2), cone(0.5, 0.8, "#3A4048", 0, 0, 1.2, Math.PI / 2), cone(0.5, 0.6, "#3A4048", 0, 0, -1.1, -Math.PI / 2), box(1.1, 0.06, 0.4, "#E8C040", 0, 0, -1.4), box(0.06, 1.1, 0.4, "#E8C040", 0, 0, -1.4)]), 30);
    for (const k of ["coin", "life", "repair", "rockets", "bombs", "rapid", "fire", "shield", "turbo", "magnet", "wingmen"] as PickKind[]) K(`pick-${k}`, pickGeo(k), k === "coin" ? 90 : 8, glowMat(k, plain));
    K("ring", ringGeo(), 40, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: 0x6a4a00, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4 }));
    // tracers: thin glowing bars; the sunbeam; lightning arcs
    const tg = new THREE.BoxGeometry(0.18, 0.18, 7);
    this.tracer = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), this.bulletN);
    for (let i = 0; i < this.bulletN; i++) { this.tracer.setMatrixAt(i, HIDE); this.tracer.setColorAt(i, tc.setRGB(1, 1, 1)); }
    this.tracer.frustumCulled = false; this.scene.add(this.tracer);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beam.visible = false; this.scene.add(this.beam);
    const ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 2 * 3 * 8), 3));
    this.arcs = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.arcs.frustumCulled = false; this.arcs.visible = false; this.scene.add(this.arcs);
    // the player's plane
    this.buildPlane(opts.plane);
    this.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), new THREE.MeshStandardMaterial({ color: 0x7ac8ff, transparent: true, opacity: 0.2, emissive: 0x1a4a8a, flatShading: true, depthWrite: false }));
    this.shield.visible = false; this.scene.add(this.shield);
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.rockets = opts.rockets; this.bombs = opts.bombs;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    window.addEventListener("pointermove", this.onPointer); window.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer);
    this.renderer.domElement.addEventListener("contextmenu", this.noMenu);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __brawl: Game }).__brawl = this;
  }
  private noMenu = (e: Event) => e.preventDefault();
  private floorFn = (x: number, z: number) => this.world.floorAt(x, z);
  private byDist = (a: Unit, b: Unit) => a.pos.distanceToSquared(this.p.pos) - b.pos.distanceToSquared(this.p.pos);
  private hurtEvt = 0;
  private airframe(id: FrameId) { return (this.frames[id] ??= frameGeo(id)); }
  private buildPlane(id: string) {
    if (this.plane) { this.scene.remove(this.plane); this.plane.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); }
    const pl = planeOf(id), af = frameGeo(pl.frame);
    this.plane = new THREE.Group();
    const body = new THREE.Mesh(bakeLivery(af.geo, pl.a, pl.b), this.planeMat); body.castShadow = true; body.receiveShadow = true;
    this.plane.add(body);
    this.propMeshes = [];
    const pg = propGeo(3), dg = discGeo();
    for (const pr of af.props) {
      const g = new THREE.Group(); g.position.set(pr.x, pr.y, pr.z); g.scale.setScalar(pr.r);
      const blades = new THREE.Mesh(pg, this.planeMat); const disc = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ color: 0xf0f0f0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
      g.add(blades, disc); this.plane.add(g); this.propMeshes.push(blades);
    }
    this.flame = null;
    for (const j of af.jets) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(j.r * 0.9, 4.5, 8).rotateX(-Math.PI / 2).translate(0, 0, -2.25), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
      f.position.set(j.x, j.y, j.z); this.plane.add(f); this.flame = f;
    }
    this.scene.add(this.plane);
    this.engine.stop();
  }
  setPlane(id: string) { this.opts.plane = id; this.buildPlane(id); this.p.max = this.hullOf(id); this.p.hp = Math.min(this.p.hp, this.p.max); if (this.mode !== "attract") this.engine.start(frameOf(planeOf(id).frame).props === 0); }
  private hullOf(id: string) { return Math.round(maxHp(this.opts.upgrades.armor, planeOf(id).armor) * (1 + (this.plan?.d ?? 0) * 1.3)); }
  private get jetPlane() { return frameOf(planeOf(this.opts.plane).frame).props === 0; }

  // ---------------------------------------------------------------- loading a stage and a round
  load(n: number, round: number, mode: "attract" | "intro", restart = false) {
    const fresh = this.stage !== n || !this.world;
    this.stage = n; this.plan = stagePlan(n); this.pow = gunPower(n);
    this.roundI = clamp(round, 0, this.plan.rounds.length - 1);
    this.R = rng(this.plan.seed + 5);
    this.names = PILOTS.slice().sort(() => this.R() - 0.5);
    if (fresh) { this.buildWorld(); this.assist = 1; }
    this.stageCoins = 0;
    if (mode === "attract") this.engine.stop();
    this.placePlayer();
    this.setupRound(mode);
    if (mode === "intro") {
      this.opts.onEvent({ k: "stage", n, name: this.plan.name, rounds: this.plan.rounds.length, fresh: this.roundI === 0, restart });
      this.roundEvent();
      this.startCine("intro", 3.6, this.p.pos);
      sfx("start");
      this.engine.start(this.jetPlane);
    }
  }
  private buildWorld() {
    this.world?.dispose();
    this.world = new World(this.scene, this.plan.sky, this.plan.seed, this.plan.rounds[this.roundI].time, this.quality, this.renderer.shadowMap.enabled);
  }
  private placePlayer() {
    const p = this.p, a = this.R() * Math.PI * 2;
    p.pos.set(Math.cos(a) * 900, 0, Math.sin(a) * 900); p.pos.y = Math.max(this.world.battleY, this.safeY(p.pos.x, p.pos.z, 400) + 120);
    p.yaw = Math.atan2(-p.pos.x, -p.pos.z); p.pitch = 0; p.roll = 0; p.speed = this.cruise();
    this.camPos.copy(p.pos).add(v1.set(-Math.sin(p.yaw) * 30, 8, -Math.cos(p.yaw) * 30));
  }
  private cruise() { return 72 * planeOf(this.opts.plane).speed * (1 + this.opts.upgrades.engine * 0.04); }
  private setupRound(mode: Mode) {
    this.rd = this.plan.rounds[this.roundI];
    // a convoy needs open sea: without it the round is a raid instead
    if (this.rd.kind === "convoy" && this.world.seaSpots.length < 3) this.rd = { ...this.rd, kind: "raid", title: this.rd.title.replace("Convoy sink at", "Ground raid at"), hint: "Bomb and strafe the guns, hangars and fuel tanks" };
    this.world.setTime(this.rd.time);
    for (const u of this.units) this.freeUnit(u);
    this.units = []; this.boss = null; this.ace = null; this.body = [];
    for (const s of this.shots) this.kits.rocket.put(s.slot);
    for (const d of this.drops) this.kits.bombm.put(d.slot);
    for (const k of this.picks) this.kits[`pick-${k.kind}`].put(k.slot);
    for (const r of this.rings) this.kits.ring.put(r.slot);
    this.shots = []; this.drops = []; this.picks = []; this.rings = []; this.zones = []; this.ringI = 0;
    this.nb = 0; this.bullets.fill(0);
    this.roundKills = 0; this.spawnT = 1; this.roundCoins = 0; this.roundT = 0; this.crateT = 4; this.coinT = 6; this.team = 0;
    const p = this.p;
    p.max = this.hullOf(this.opts.plane); p.hp = p.max; p.turbo = 1; p.alive = true; p.inv = 2.5; p.lock = null; p.lockT = 0; p.flip = 0; p.dodge = 0;
    this.plane.visible = true;
    const rd = this.rd, d = this.plan.d, cap = this.phone ? 14 : 22;
    this.goalN = rd.goal;
    // our squad: wingmen from the hangar
    const nw = wingCount(this.opts.upgrades.wingmen);
    for (let i = 0; i < nw; i++) this.spawnPilot("wing", 0, v1.set(p.pos.x + (i % 2 ? 40 : -40) * (1 + (i >> 1)), p.pos.y + 6, p.pos.z - 30 - i * 14), p.yaw);
    switch (rd.kind) {
      case "brawl": for (let i = 0; i < Math.min(cap, rd.pilots); i++) this.spawnPilot("pilot", 100 + i); break;
      case "squad": {
        const n = Math.min(cap, rd.pilots), half = Math.floor(n / 2);
        for (let i = 0; i < half - 1; i++) this.spawnPilot("wing", 0, undefined, undefined, true);
        for (let i = 0; i < half; i++) this.spawnPilot("pilot", 1, undefined, undefined, true);
        break;
      }
      case "ace": {
        this.ace = this.spawnPilot("ace", 1); this.ace.name = this.plan.ace;
        for (let i = 0; i < 2 + Math.round(d * 3); i++) this.spawnPilot("pilot", 1, v2.copy(this.ace.pos).add(v3.set((i % 2 ? 30 : -30) * (1 + (i >> 1)), 8, -25 * (1 + (i >> 1)))), this.ace.yaw);
        for (let i = 0; i < Math.min(cap - 6, 6 + Math.round(d * 6)); i++) this.spawnPilot("pilot", 100 + i);
        break;
      }
      case "bombers": this.bomberWave(Math.min(rd.goal, 3)); for (let i = 0; i < Math.min(cap, rd.pilots); i++) this.spawnPilot("pilot", 1); break;
      case "balloons": this.placeBalloons(Math.min(30, rd.goal + 4)); for (let i = 0; i < Math.min(cap, Math.round(rd.pilots * 0.6)); i++) this.spawnPilot("pilot", 1); break;
      case "raid": this.goalN = Math.max(1, Math.min(rd.goal, this.placeGround(rd.goal + 3))); for (let i = 0; i < Math.min(cap, Math.round(rd.pilots * 0.6)); i++) this.spawnPilot("pilot", 1); break;
      case "convoy": this.placeConvoy(Math.min(10, rd.goal + 2)); for (let i = 0; i < Math.min(cap, Math.round(rd.pilots * 0.6)); i++) this.spawnPilot("pilot", 1); break;
      case "rings": this.placeRings(rd.goal + 2); for (let i = 0; i < Math.min(cap, rd.pilots); i++) this.spawnPilot("pilot", 1); break;
      case "boss": {
        this.placeBoss(this.plan.boss.kind); for (let i = 0; i < Math.min(cap, Math.round(rd.pilots * 0.5)); i++) this.spawnPilot("pilot", 1);
        // a shield and a repair kit on the way in
        fwdOf(v1, p.yaw, 0); this.dropPick(v2.copy(p.pos).addScaledVector(v1, 260).add(v3.set(18, 4, 0)), "shield"); this.dropPick(v2.copy(p.pos).addScaledVector(v1, 420).add(v3.set(-18, 6, 0)), "repair");
        break;
      }
    }
    // raids and convoys start with a full bomb bay
    if (mode !== "attract" && (this.rd.kind === "raid" || this.rd.kind === "convoy" || (this.rd.kind === "boss" && this.plan.boss.kind === "dreadnought"))) {
      const cap = bombCap(this.opts.upgrades.bombs); if (this.bombs < cap) { this.bombs = cap; this.opts.onAmmo(this.rockets, this.bombs); this.refill = true; }
    }
    this.mode = mode === "attract" ? "attract" : "intro";
    if (mode !== "attract") this.opts.onCheckpoint(this.stage, this.roundI);
  }
  private roundEvent() {
    const rd = this.rd;
    this.opts.onEvent({ k: "round", no: this.roundI + 1, of: this.plan.rounds.length, title: rd.title, hint: rd.hint, kind: rd.kind });
    if (this.refill) { this.refill = false; window.setTimeout(() => this.opts.onEvent({ k: "radio", text: "Bomb bay refilled for the raid!" }), 3200); }
    if (rd.kind === "boss" && this.boss) { this.opts.onEvent({ k: "boss", name: this.plan.boss.name }); window.setTimeout(() => sfx("boss"), 600); }
    if (rd.kind === "ace" && this.ace) { this.opts.onEvent({ k: "ace", name: this.plan.ace }); window.setTimeout(() => sfx("ace"), 700); }
  }

  // ---------------------------------------------------------------- spawning
  private unit(kind: Kind, kit: string, team: number, at: THREE.Vector3, yaw: number, scale = 1): Unit {
    const k = this.kits[kit];
    const u: Unit = {
      id: this.nextId++, kind, kit, team, name: "", air: false, plane: false, frame: null,
      pos: at.clone(), vel: new THREE.Vector3(), yaw, pitch: 0, roll: 0, speed: 0, scale,
      hp: 1, max: 1, alive: true, dying: 0, slot: k ? k.take() : -1, props: [], discs: [], spin: Math.random() * 6,
      colA: new THREE.Color(1, 1, 1), colB: new THREE.Color(1, 1, 1), hex: "#FFFFFF",
      t: Math.random() * 10, fireT: 1 + Math.random() * 2, burst: 0, target: null, you: false, retarget: 0, evade: 0, evDir: 1, skill: 0.5,
      wp: at.clone(), parent: null, off: new THREE.Vector3(), weak: false, value: COINS[kind], big: false,
      score: 0, lastHit: -1, smokeT: 0, respawn: -1, path: 0, hitT: 0,
    };
    const d = this.plan.d;
    const hk = kind === "pilot" || kind === "ace" ? 1 + d * 3.5 : kind === "wing" ? 1 + d * 3 : 1 + d * 2.5;
    u.max = u.hp = HP[kind] * hk * (u.team === 0 ? 1 : this.assist);
    this.units.push(u);
    return u;
  }
  /** a pilot in a plane: a rival (team 100+ in a free-for-all, 1 for the enemy), a wingman (team 0) or the ace */
  private spawnPilot(kind: "pilot" | "wing" | "ace", team: number, at?: THREE.Vector3, yaw?: number, squad = false): Unit {
    const R = this.R, p = this.p, d = this.plan.d;
    // which airframes fly in this stage: biplanes early, jets late
    const top = Math.min(FRAMES.length, 2 + Math.floor(d * 11) + (this.plan.remix ? 2 : 0));
    const fr = kind === "ace" ? FRAMES[Math.min(FRAMES.length - 1, top)] : FRAMES[Math.floor(R() * top)];
    if (!at) {
      const a = R() * Math.PI * 2, r = 600 + R() * 900;
      at = v4.set(p.pos.x + Math.cos(a) * r, 0, p.pos.z + Math.sin(a) * r);
      const l = Math.hypot(at.x, at.z); if (l > ARENA * 0.9) at.multiplyScalar((ARENA * 0.9) / l);
      at.y = Math.max(this.world.battleY + (R() - 0.3) * 160, this.safeY(at.x, at.z, 200) + 90);
    }
    const u = this.unit(kind, this.planeKit(fr.id), team, at, yaw ?? R() * Math.PI * 2);
    u.air = true; u.plane = true; u.frame = fr.id;
    u.name = kind === "ace" ? "Ace" : this.names[(this.nextId * 7) % this.names.length];
    u.skill = kind === "ace" ? 1 : kind === "wing" ? 0.55 + d * 0.3 : clamp(0.25 + d * 0.6 + (R() - 0.5) * 0.3, 0.15, 1);
    u.speed = 70 * fr.speed;
    if (kind === "ace") { u.max = u.hp = HP.ace * (1 + d * 4) * this.assist; u.value = Math.round(COINS.ace * (1 + d * 3)); }
    // colours: each rival their own; squads in team colours; the ace in gold
    const a = kind === "ace" ? "#E8B830" : LIVERY[Math.floor(R() * LIVERY.length)];
    const b = kind === "ace" ? "#1A1A22" : squad || team === 0 || team === 1 ? (team === 0 ? TEAM_A : TEAM_B) : LIVERY[Math.floor(R() * LIVERY.length)];
    u.colA.set(a); u.colB.set(b); u.hex = team === 0 ? TEAM_A : team === 1 ? TEAM_B : a;
    this.kits[u.kit].livery(u.slot, u.colA, u.colB);
    this.attachProps(u);
    fwdOf(u.vel, u.yaw, 0).multiplyScalar(u.speed);
    return u;
  }
  private planeKit(id: FrameId) {
    const key = `plane-${id}`;
    if (!this.kits[key]) this.kits[key] = new Kit(this.airframe(id).geo.clone(), this.liveMat, 30, this.scene, true);
    return key;
  }
  private attachProps(u: Unit) {
    const list = u.kind === "bomber" ? BOMBER_PROPS : u.frame ? this.airframe(u.frame).props : [];
    for (let i = 0; i < list.length; i++) { u.props.push(this.kits.prop.take()); u.discs.push(this.kits.disc.take()); }
  }
  private bomberWave(n: number) {
    const R = this.R, p = this.p;
    const a = R() * Math.PI * 2, from = v2.set(Math.cos(a) * ARENA * 0.7, 0, Math.sin(a) * ARENA * 0.7);
    const yaw = Math.atan2(-from.x, -from.z) + (R() - 0.5) * 0.6;
    const alt = Math.max(this.world.battleY + 60, this.safeY(0, 0, 900) + 140);
    for (let i = 0; i < n; i++) {
      const side = i === 0 ? 0 : i % 2 ? 1 : -1, back = Math.ceil(i / 2);
      const u = this.unit("bomber", "bomber", 1, v3.set(from.x + Math.cos(yaw) * side * 45 - Math.sin(yaw) * back * 40, alt + back * 6, from.z - Math.sin(yaw) * side * 45 - Math.cos(yaw) * back * 40), yaw);
      u.air = true; u.speed = 46; u.big = true; u.name = "Bomber";
      u.colA.set(["#6A7A4A", "#5A6A7A", "#7A6A5A"][Math.floor(R() * 3)]); u.colB.set(TEAM_B); this.kits.bomber.livery(u.slot, u.colA, u.colB);
      this.attachProps(u);
    }
    void p;
  }
  private placeBalloons(n: number) {
    const R = this.R, d = this.plan.d;
    for (let i = 0; i < n; i++) {
      const blimp = i % 5 === 4;
      const a = R() * Math.PI * 2, r = 300 + R() * (ARENA * 0.75);
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = this.world.floorAt(x, z) + 70 + R() * 170;
      const u = this.unit(blimp ? "blimp" : "balloon", blimp ? "blimp" : "balloon", 1, v1.set(x, Math.max(y, this.world.battleY - 120 + R() * 120), z), R() * 6);
      u.air = true; u.big = blimp; u.name = blimp ? "Blimp" : "Balloon"; u.speed = blimp ? 14 : 0;
      if (blimp) { u.colA.set(["#C8C0B0", "#E8D8A8", "#B8C8D8"][i % 3]); u.colB.set(TEAM_B); this.kits.blimp.livery(u.slot, u.colA, u.colB); u.max = u.hp = HP.blimp * (1 + d * 1.6); }
      u.wp.copy(u.pos);
    }
  }
  /** ground targets in two or three bases; returns how many were placed */
  private placeGround(n: number) {
    let placed = 0;
    const R = this.R, W = this.world;
    const kinds: Kind[] = ["flak", "hangar", "tank", "flak", "radar", "bunker", "flak", "tank"];
    const spots = W.landSpots.length ? W.landSpots : [new THREE.Vector3(0, W.floorAt(0, 0), 0)];
    // two or three bases, each a cluster of targets
    const bases = Math.min(spots.length, 2 + Math.floor(R() * 2));
    for (let i = 0; i < n; i++) {
      const c = spots[(i % bases) * 7 % spots.length];
      for (let tries = 0; tries < 20; tries++) {
        const a = R() * Math.PI * 2, r = 30 + R() * 160, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = W.groundAt(x, z);
        if (y < W.sea + 3 || W.rough(x, z) > 14) continue;
        const k = kinds[i % kinds.length];
        const u = this.unit(k, k, 1, v1.set(x, y, z), R() * 6);
        u.name = k === "flak" ? "Flak gun" : k === "hangar" ? "Hangar" : k === "tank" ? "Fuel tank" : k === "radar" ? "Radar" : "Bunker";
        placed++;
        break;
      }
    }
    return placed;
  }
  private placeConvoy(n: number) {
    const R = this.R, W = this.world;
    const spots = W.seaSpots.length ? W.seaSpots : [new THREE.Vector3(0, W.sea, 0)];
    const s0 = spots[Math.floor(R() * spots.length)];
    const yaw = R() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const k: Kind = i % 3 === 0 ? "destroyer" : i % 3 === 1 ? "freighter" : "gunboat";
      const u = this.unit(k, k, 1, v1.set(s0.x - Math.sin(yaw) * i * 70 + (i % 2 ? 30 : -30), W.sea, s0.z - Math.cos(yaw) * i * 70), yaw);
      u.speed = 9; u.big = k !== "gunboat"; u.name = k === "destroyer" ? "Destroyer" : k === "freighter" ? "Freighter" : "Gunboat";
    }
  }
  private placeRings(n: number) {
    const p = this.p, W = this.world;
    let yaw = p.yaw, x = p.pos.x, z = p.pos.z, y = p.pos.y;
    for (let i = 0; i < n; i++) {
      yaw += (this.R() - 0.5) * 0.9;
      const step = 190 + this.R() * 80;
      x += Math.sin(yaw) * step; z += Math.cos(yaw) * step;
      const l = Math.hypot(x, z); if (l > ARENA * 0.8) { yaw = Math.atan2(-x, -z) + (this.R() - 0.5) * 0.6; x *= (ARENA * 0.8) / l; z *= (ARENA * 0.8) / l; }
      y = clamp(y + (this.R() - 0.5) * 90, W.floorAt(x, z) + 70, W.battleY + 260);
      y = Math.max(y, this.safeY(x, z, 60) + 50);
      this.rings.push({ pos: new THREE.Vector3(x, y, z), yaw, slot: this.kits.ring.take(), done: false });
    }
  }
  private placeBoss(kind: BossKind) {
    const R = this.R, W = this.world, d = this.plan.d;
    const sea = kind === "dreadnought";
    let at = v1.set(0, 0, 0);
    if (sea) { const s = W.seaSpots[Math.floor(R() * Math.max(1, W.seaSpots.length))]; at = s ? v1.copy(s) : v1.set(0, W.sea, 0); at.y = W.sea; }
    else at.set((R() - 0.5) * 1200, Math.max(W.battleY + 160, this.safeY(0, 0, 1200) + 220), (R() - 0.5) * 1200);
    const key = `boss-${kind}`;
    if (!this.kits[key]) this.kits[key] = new Kit(bossGeo(kind), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.15 }), 1, this.scene);
    const b = this.unit("boss", key, 1, at, R() * 6);
    b.air = !sea; b.big = true; b.name = this.plan.boss.name; b.speed = sea ? 7 : kind === "fortress" ? 26 : 16; b.wp.copy(at);
    this.boss = b;
    // its solid body: a few spheres you can't fly through
    const body: [number, number, number, number][] = kind === "whale" ? [[0, 0, -45, 11], [0, 0, -28, 19], [0, 0, -10, 25], [0, 0, 10, 26], [0, 0, 30, 22], [0, 0, 46, 14], [0, -25, -10, 7], [0, -25, 8, 7], [0, -25, 22, 7]]
      : kind === "albatross" ? [[0, 0, -30, 5], [0, 0, -15, 8], [0, 0, 0, 9], [0, 0, 15, 9], [0, 0, 28, 6], ...[-50, -40, -30, -20, 20, 30, 40, 50].map((x) => [x, 8, 4, 6] as [number, number, number, number])]
        : kind === "fortress" ? [-54, -42, -30, -18, -6, 6, 18, 30, 42, 54].flatMap((x) => { const zf = 30 - Math.abs(x) * 0.73, out: [number, number, number, number][] = []; for (let z = -16; z <= zf; z += 11) out.push([x, 0, z, 7]); return out; })
          : kind === "carrier" ? [[0, 0, -62, 14], [0, 0, -44, 22], [0, 0, -24, 25], [0, 0, -4, 26], [0, 0, 16, 26], [0, 0, 36, 24], [0, 0, 56, 18], [0, 24, -40, 12], [0, 24, -10, 12], [0, 24, 20, 12], [0, 24, 46, 12]]
            : [[0, 4, -56, 10], [0, 4, -34, 14], [0, 4, -10, 15], [0, 4, 14, 15], [0, 4, 38, 13], [0, 4, 58, 9], [0, 16, -6, 14], [0, 30, -4, 9]];
    this.body = body;
    // weak points: guns and engines (each a unit riding on the boss)
    const pts: [Kind, number, number, number][] = kind === "whale" ? [["pod", 24, -6, 10], ["pod", -24, -6, 10], ["pod", 22, -4, -24], ["pod", -22, -4, -24], ["turret", 0, 26, 0], ["turret", 0, -29, 18], ["turret", 0, -29, -10], ["turret", 0, 20, -36]]
      : kind === "albatross" ? [["pod", 14, 4, 4], ["pod", -14, 4, 4], ["pod", 30, 4, 3], ["pod", -30, 4, 3], ["pod", 46, 4, 2], ["pod", -46, 4, 2], ["turret", 0, 8, 18], ["turret", 0, 8, -26]]
        : kind === "fortress" ? [["pod", 20, 0, -18], ["pod", -20, 0, -18], ["pod", 40, 0, -16], ["pod", -40, 0, -16], ["turret", 14, 4, 6], ["turret", -14, 4, 6], ["turret", 34, 3, -4], ["turret", -34, 3, -4], ["turret", 0, 6, -10]]
          : kind === "carrier" ? [["pod", 26, -10, 30], ["pod", -26, -10, 30], ["pod", 26, -10, -30], ["pod", -26, -10, -30], ["turret", 10, 26, 30], ["turret", -10, 26, -40], ["turret", -10, 26, 40], ["turret", 0, -27, 10]]
            : [["turret", 0, 9.6, 40], ["turret", 0, 9.6, 24], ["turret", 0, 9.6, -46], ["turret", 11, 9.6, 8], ["turret", -11, 9.6, 8], ["turret", 11, 9.6, -30], ["turret", -11, 9.6, -30], ["turret", 0, 32, -4]];
    for (const [k, x, y, z] of pts) {
      const w = this.unit(k, k, 1, at, 0);
      w.parent = b; w.off.set(x, y, z); w.weak = true; w.air = b.air; w.max = w.hp = HP[k] * (1 + d * 2.4) * this.assist; w.name = k === "pod" ? "Engine" : "Gun";
      if (k === "pod") { w.props.push(this.kits.prop.take()); w.discs.push(this.kits.disc.take()); }
    }
  }

  // ---------------------------------------------------------------- the loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.turboKey = false; this.fireKey = false; this.mouse.fire = false; this.engine.set(0.6, 0, 0); }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); this.drawHud(); }
  play() { const s = this.stage; this.load(s, this.roundI, "intro"); }

  frame(rdt: number) {
    this.slow += ((this.killCamT > 0 ? 0.3 : 1) - this.slow) * Math.min(1, rdt * 8);
    const dt = rdt * this.slow;
    this.time += dt; this.killCamT = Math.max(0, this.killCamT - rdt); this.killCamCd -= rdt; this.flakT -= dt; this.hitMark = Math.max(0, this.hitMark - rdt * 3); this.pingT -= rdt;
    const m = this.mode;
    if (m === "play" || m === "intro" || m === "roundEnd" || m === "stageEnd") this.fly(dt);
    else if (m === "attract") this.attract(dt);
    else if (m === "down") { this.p.deadT -= rdt; this.fallWreck(dt); if (this.p.deadT <= 0) this.respawn(); }
    for (let i = 0; i < this.units.length; i++) this.think(this.units[i], dt);
    if (m === "play") { this.reinforce(dt); this.extras(dt); this.checkRound(); this.roundT += dt; }
    if (m === "roundEnd" || m === "stageEnd") { this.endT -= rdt; if (this.endT <= 0) this.advance(); }
    this.updateBullets(dt); this.updateShots(dt); this.updateDrops(dt); this.updatePicks(dt); this.updateRings(); this.updateZones(dt);
    this.drawUnits(dt);
    this.world.light(dt, this.time, this.camera.position);
    this.cinematics(rdt);
    this.updateCamera(rdt);
    this.fx.update(dt); this.glow.update(dt); this.blasts.update(dt, this.floorFn);
    // clear away the units that are gone for good
    let w = 0; for (let r = 0; r < this.units.length; r++) { const u = this.units[r]; if (u.alive || u.dying > 0 || u.respawn > 0) this.units[w++] = u; else if (u === this.botTarget) this.botTarget = null; }
    this.units.length = w;
    // lightning in the storm sky
    if (this.world.sky.weather === "rain" && Math.random() < dt * 0.06) { this.world.flash = 1; sfx("boom", { gain: 0.25, rate: 0.45, delay: 0.4 }); }
    for (const id of POWERS) if (this.power[id] > 0) { this.power[id] = Math.max(0, this.power[id] - dt); if (id === "shield") this.shield.visible = this.power.shield > 0 && this.p.alive; }
    this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    for (let i = this.pops.length - 1; i >= 0; i--) { this.pops[i].t -= rdt; this.pops[i].y += rdt * 8; if (this.pops[i].t <= 0) this.pops.splice(i, 1); }
    if (this.engine.on) this.engine.set(this.p.speed / Math.max(1, this.cruise()), this.turboOn() ? 1 : 0, this.mode === "attract" ? 0.3 : this.p.alive ? 1 : 0);
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.12; this.pushHud(); }
  }

  // ---------------------------------------------------------------- flying
  /** the highest ground (or sea) within r of (x, z), sampled */
  safeY(x: number, z: number, r: number) {
    let h = this.world.floorAt(x, z);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; for (const f of [0.5, 1]) h = Math.max(h, this.world.floorAt(x + Math.cos(a) * r * f, z + Math.sin(a) * r * f)); }
    return h;
  }
  private attract(dt: number) {
    const p = this.p, want = Math.max(this.world.battleY, this.safeY(p.pos.x, p.pos.z, 500) + 100);
    p.pos.y += (want - p.pos.y) * Math.min(1, dt * 0.8);
    // the menu: a lazy banking circle while the rivals fight round you
    p.yaw += dt * 0.14; p.roll += (-0.38 - p.roll) * Math.min(1, dt * 2); p.pitch = Math.sin(this.time * 0.3) * 0.04;
    fwdOf(v1, p.yaw, p.pitch); p.pos.addScaledVector(v1, 55 * dt);
    if (Math.hypot(p.pos.x, p.pos.z) > ARENA * 0.8) p.yaw += dt * 0.4;
    this.placePlane(dt);
  }
  private turboOn() { return (this.turboKey || this.power.turbo > 0) && (this.p.turbo > 0.02 || this.power.turbo > 0) && this.mode === "play"; }
  private fly(dt: number) {
    const p = this.p, pl = planeOf(this.opts.plane), up = this.opts.upgrades;
    if (!p.alive) return;
    if (this.autopilot && this.mode === "play") this.autoFly(dt);
    let sx = this.stick.x, sy = this.stick.y;
    if (this.mouse.on && !this.autopilot) {
      const kx = (this.mouse.x - this.w / 2) / (this.w * 0.3), ky = -(this.mouse.y - this.h / 2) / (this.h * 0.32);
      sx += Math.abs(kx) < 0.06 ? 0 : kx; sy += Math.abs(ky) < 0.06 ? 0 : ky;
    }
    if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) sx -= 1;
    if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) sx += 1;
    if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) sy += 1;
    if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) sy -= 1;
    sx = clamp(sx, -1, 1); sy = clamp(sy, -1, 1);
    if (this.mode !== "play") { sx = 0; sy = this.mode === "stageEnd" ? 0.15 : 0; }
    const W = this.world, floor = W.floorAt(p.pos.x, p.pos.z), agl = p.pos.y - floor;
    // the arena's edge turns you back
    p.out = Math.hypot(p.pos.x, p.pos.z) > ARENA;
    if (p.out) { const want = Math.atan2(-p.pos.x, -p.pos.z); sx = clamp(-angDiff(want, p.yaw) * 2, -1, 1); }
    fwdOf(v1, p.yaw, p.pitch);
    const ahead = W.floorAt(p.pos.x + v1.x * 150, p.pos.z + v1.z * 150);
    p.pullUp = agl < 45 || (p.pos.y + v1.y * 150 < ahead + 40 && v1.y < 0.2);
    if (p.pullUp && this.mode === "play") sy = Math.max(sy, agl < 25 ? 1 : 0.55);
    if (p.pos.y > W.battleY + 900) sy = Math.min(sy, -0.4);
    const turn = pl.turn * (1 + up.engine * 0.02);
    if (p.flip > 0) {
      // the flip: a climbing half-loop with a roll that ends heading back the way you came
      const T = 1.35, u = 1 - p.flip / T;
      p.flip -= dt;
      p.yaw += p.flipDir * Math.PI * dt / T;
      p.pitch = Math.sin(u * Math.PI) * 0.75;
      p.roll = p.flipDir * (Math.sin(u * Math.PI) * 1.4);
      if (p.flip <= 0) { p.flip = 0; p.pitch = 0.05; }
    } else {
      p.yaw += -sx * 1.2 * turn * dt;
      p.pitch = clamp(p.pitch + (sy * 1.05 * turn - p.pitch * 0.35) * dt, -1.0, 1.0);
      const lean = sx * 1.05 + (p.dodge > 0 ? p.dodgeDir * Math.PI * 2 * (1 - p.dodge / 0.6) : 0);
      p.roll += (lean - p.roll) * Math.min(1, dt * (p.dodge > 0 ? 18 : 4.5));
    }
    if (p.dodge > 0) { p.dodge -= dt; v2.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); p.pos.addScaledVector(v2, -p.dodgeDir * 46 * dt); if (p.dodge <= 0) { p.dodge = 0; p.roll = sx; } }
    p.flipCd = Math.max(0, p.flipCd - dt); p.dodgeCd = Math.max(0, p.dodgeCd - dt);
    // speed and turbo
    const boosting = this.turboOn();
    const cruise = this.cruise(), top = (boosting ? cruise * 1.55 : cruise) * (this.power.turbo > 0 ? 1.15 : 1) - v1.y * 14;
    p.speed += (top - p.speed) * Math.min(1, dt * (boosting ? 1.6 : 0.9));
    if (boosting && this.power.turbo <= 0) p.turbo = Math.max(0, p.turbo - dt * 0.24 / (1 + up.engine * 0.15));
    else if (!boosting) p.turbo = Math.min(1, p.turbo + dt * 0.11 * (1 + up.engine * 0.2));
    fwdOf(v1, p.yaw, p.pitch);
    p.vel.copy(v1).multiplyScalar(p.speed);
    p.pos.addScaledVector(v1, p.speed * dt);
    // crash
    if (p.pos.y < W.floorAt(p.pos.x, p.pos.z) + 2.5) {
      if (this.mode === "play") { this.crash(); return; }
      p.pos.y = W.floorAt(p.pos.x, p.pos.z) + 2.5; p.pitch = Math.max(p.pitch, 0.2);
    }
    p.inv = Math.max(0, p.inv - dt);
    this.bumpT -= dt;
    if (this.outOfBoss(p.pos, 5) && this.mode === "play" && this.bumpT <= 0) { this.bumpT = 1; p.pitch = Math.min(1, p.pitch + 0.4); this.shake = 0.8; this.hurtPlayer(10 + this.plan.d * 12, "hull"); this.opts.onEvent({ k: "warn", text: "Watch the hull!" }); sfx("hit"); }
    this.placePlane(dt);
    if (this.mode === "play") this.weapons(dt);
    else { this.beam.visible = false; this.beamOn = false; }
    this.warnT -= dt;
    if (this.mode === "play" && this.warnT <= 0) {
      if (p.pullUp && agl < 40) { this.warnT = 1.6; this.opts.onEvent({ k: "warn", text: "PULL UP!" }); sfx("pullup"); }
      else if (p.out) { this.warnT = 2.5; this.opts.onEvent({ k: "warn", text: "Back to the fight!" }); }
    }
  }
  private placePlane(dt: number) {
    const p = this.p;
    ee.set(-p.pitch, p.yaw, -p.roll, "YXZ");
    this.plane.position.copy(p.pos); this.plane.quaternion.setFromEuler(ee);
    p.spin += dt * (40 + p.speed * 0.4);
    for (const m of this.propMeshes) m.rotation.z = p.spin;
    if (this.flame) { const on = this.turboOn() ? 1.5 : 0.8; this.flame.scale.set(1, 1, on * (0.85 + Math.random() * 0.3)); }
    this.shield.position.copy(p.pos);
    // vapour off the wingtips in hard turns, a smoke trail when hurt
    const fr = frameOf(planeOf(this.opts.plane).frame);
    if (Math.abs(p.roll) > 0.75 && Math.random() < 0.55) for (const k of [-1, 1]) { v2.set(k * fr.span / 2, 0, -0.5).applyQuaternion(this.plane.quaternion).add(p.pos); this.fx.spawn(v2.x, v2.y, v2.z, 0, 0, 0, 0.5, 0.8, 0xf4f8ff, 0, 1.6, 0, 0.32); }
    if (p.hp < p.max * 0.35 && p.alive && Math.random() < 0.5) { v2.set(0, 0.6, 0).applyQuaternion(this.plane.quaternion).add(p.pos); this.fx.spawn(v2.x, v2.y, v2.z, 0, 2, 0, 1.4, 3, 0x3a3a3a, -1, 2.5, 0.5, 0.6); }
    if (this.flame && Math.random() < 0.5) { v2.set(0, 0, -fr.len / 2 - 2).applyQuaternion(this.plane.quaternion).add(p.pos); this.glow.spawn(v2.x, v2.y, v2.z, 0, 0, 0, 0.15, 1.2, 0xff8a30, 0, 0, 0, 0.6); }
  }
  flip() { const p = this.p; if (this.mode !== "play" || !p.alive || p.flip > 0 || p.flipCd > 0) return; p.flip = 1.35; p.flipCd = 3.5; p.flipDir = this.stick.x > 0.1 ? -1 : this.stick.x < -0.1 ? 1 : Math.random() < 0.5 ? 1 : -1; sfx("flip"); this.startCine("flip", 1.35, p.pos); }
  roll() { const p = this.p; if (this.mode !== "play" || !p.alive || p.dodge > 0 || p.dodgeCd > 0 || p.flip > 0) return; p.dodge = 0.6; p.dodgeCd = 2.6; p.dodgeDir = this.stick.x > 0.1 ? 1 : this.stick.x < -0.1 ? -1 : Math.random() < 0.5 ? 1 : -1; sfx("roll"); }
  private crash() {
    const p = this.p; this.lastHurt = "crash";
    this.blasts.boom(p.pos.x, p.pos.y, p.pos.z, 14, 0, 0, 0, p.pos.y < this.world.sea + 3 ? 1 : 0);
    sfx("crash");
    this.opts.onEvent({ k: "feed", a: "You", b: "the ground", you: 2 });
    this.die();
  }
  private die() {
    const p = this.p;
    p.alive = false; this.plane.visible = true; this.shield.visible = false; this.beam.visible = false;
    this.lives--; this.opts.onLives(Math.max(0, this.lives));
    this.mode = "down"; p.deadT = 2.8;
    this.startCine("down", 2.8, p.pos);
    this.opts.onEvent({ k: "down", lives: this.lives, why: this.lastHurt });
    for (let k = 0; k < 6; k++) this.blasts.debris(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 40 + p.vel.x * 0.4, Math.random() * 25, (Math.random() - 0.5) * 40 + p.vel.z * 0.4, 0.6 + Math.random() * 0.8, k % 2 ? 0x3a3a40 : Number("0x" + planeOf(this.opts.plane).a.slice(1)));
  }
  private fallWreck(dt: number) {
    const p = this.p, W = this.world;
    if (!this.plane.visible) return;
    p.pitch = Math.max(-1.2, p.pitch - dt * 0.9); p.roll += dt * 4; p.yaw += dt * 0.6;
    fwdOf(v1, p.yaw, p.pitch); p.pos.addScaledVector(v1, Math.max(40, p.speed * 0.8) * dt);
    if (Math.random() < 0.9) { this.fx.spawn(p.pos.x, p.pos.y, p.pos.z, 0, 3, 0, 2.2, 5, 0x2e2e30, -1, 2.4, 0.4, 0.8); this.glow.spawn(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4, 0.3, 3, 0xff7a2a); }
    ee.set(-p.pitch, p.yaw, -p.roll, "YXZ"); this.plane.position.copy(p.pos); this.plane.quaternion.setFromEuler(ee);
    if (p.pos.y < W.floorAt(p.pos.x, p.pos.z) + 2) { this.plane.visible = false; this.blasts.boom(p.pos.x, p.pos.y, p.pos.z, 12, 0, 0, 0, p.pos.y < W.sea + 3 ? 1 : 0); sfx(p.pos.y < W.sea + 3 ? "splash" : "boom", { gain: 0.7 }); }
  }
  private respawn() {
    const p = this.p;
    if (this.lives <= 0) { this.opts.onEvent({ k: "fail", why: "Out of lives" }); sfx("fail"); this.lives = START_LIVES; this.opts.onLives(this.lives); this.assist = Math.max(0.45, this.assist * 0.8); this.restartRound(); return; }
    p.alive = true; this.plane.visible = true; p.hp = p.max; p.inv = 3; p.turbo = 1; p.flip = 0; p.dodge = 0;
    // a fresh plane comes in from the edge of the fight, high up, heading into it
    const a = Math.atan2(p.pos.z, p.pos.x); p.pos.set(Math.cos(a) * 1100, 0, Math.sin(a) * 1100);
    p.pos.y = Math.max(this.world.battleY + 60, this.safeY(p.pos.x, p.pos.z, 400) + 140); p.yaw = Math.atan2(-p.pos.x, -p.pos.z); p.pitch = 0; p.roll = 0; p.speed = this.cruise();
    this.camPos.copy(p.pos).add(v1.set(-Math.sin(p.yaw) * 30, 8, -Math.cos(p.yaw) * 30));
    this.mode = "play"; this.cine = null; sfx("respawn");
  }
  restartRound() { this.placePlayer(); this.setupRound("intro"); this.roundEvent(); this.startCine("round", 2.2, this.p.pos); }

  // ---------------------------------------------------------------- weapons
  /** the best target in the sights: hostile, near the nose and in range */
  private sightTarget(range: number, cone: number) {
    const p = this.p; let best: Unit | null = null, bd = 1e9;
    fwdOf(v1, p.yaw, p.pitch);
    for (const u of this.units) {
      if (!u.alive || u.team === 0 || (u.kind === "boss")) continue;
      v2.copy(u.pos).sub(p.pos); const d = v2.length(); if (d > range || d < 5) continue;
      const dot = v2.dot(v1) / d; if (dot < cone) continue;
      const score = d * (1.6 - dot) * (u.weak ? 0.8 : 1);
      if (score < bd) { bd = score; best = u; }
    }
    return best;
  }
  private weapons(dt: number) {
    const p = this.p, g = gunOf(this.opts.gun);
    const aim = this.sightTarget(g.range, 0.975);
    // the rocket lock: a target held near the nose
    const lk = this.sightTarget(1100, 0.95);
    if (lk && lk === p.lock) p.lockT = Math.min(1, p.lockT + dt * 1.6); else { p.lock = lk; p.lockT = lk ? 0.2 : 0; }
    const firing = this.fireKey || this.mouse.fire || !!aim;
    if (g.kind === "beam") {
      this.beamOn = firing;
      if (firing) this.fireBeam(dt, g.damage * this.gunMul(), g.range); else this.beam.visible = false;
      return;
    }
    this.beam.visible = false;
    p.fireT -= dt;
    if (firing && p.fireT <= 0) {
      const rate = g.rate * (this.power.rapid > 0 ? 1.8 : 1);
      p.fireT = 1 / rate;
      if (g.kind === "arc") this.fireArc(g.damage * this.gunMul(), g.range); else this.fireGun(aim);
    }
  }
  private gunMul() { return this.pow * gunBoost(this.opts.upgrades.guns) * (this.power.fire > 0 ? 2 : 1); }
  private fireGun(aim: Unit | null) {
    const p = this.p, g = gunOf(this.opts.gun), af = this.airframe(planeOf(this.opts.plane).frame);
    fwdOf(v1, p.yaw, p.pitch);
    // a little help: bullets bend toward where the target will be
    if (aim) { const d = aim.pos.distanceTo(p.pos), tt = d / g.speed; v2.copy(aim.pos).addScaledVector(aim.vel, tt); if (!aim.air) v2.y += RAD[aim.kind] * 0.5; v2.sub(p.pos).normalize(); if (v2.dot(v1) > 0.98) v1.lerp(v2, 0.85).normalize(); }
    const dmg = g.damage * this.gunMul();
    const q = this.plane.quaternion;
    for (let k = 0; k < g.pellets; k++) {
      const gp = af.guns[(this.nb + k) % af.guns.length];
      v3.set(gp[0], gp[1], gp[2]).applyQuaternion(q).add(p.pos);
      v4.copy(v1).add(ss.set((Math.random() - 0.5) * g.spread * 2, (Math.random() - 0.5) * g.spread * 2, (Math.random() - 0.5) * g.spread * 2)).normalize();
      this.addBullet(v3, v4, g.speed + p.speed, dmg, YOU, g.splash, g.color, g.range / g.speed);
      if (k === 0) this.glow.spawn(v3.x + v1.x * 1.5, v3.y + v1.y * 1.5, v3.z + v1.z * 1.5, p.vel.x, p.vel.y, p.vel.z, 0.05, 2.2, 0xffd080);
    }
    sfx(`gun_${g.sound}` as BrawlSfx, { rate: 0.95 + Math.random() * 0.1 });
  }
  private fireBeam(dt: number, dps: number, range: number) {
    const p = this.p;
    fwdOf(v1, p.yaw, p.pitch);
    let len = range, hit: Unit | null = null;
    for (const u of this.units) {
      if (!u.alive || u.team === 0 || u.kind === "boss") continue;
      v2.copy(u.pos).sub(p.pos); const along = v2.dot(v1); if (along < 0 || along > len) continue;
      const off = v2.addScaledVector(v1, -along).length(); if (off < RAD[u.kind] * u.scale + 2) { len = along; hit = u; }
    }
    this.beam.visible = true; this.beam.position.copy(p.pos).addScaledVector(v1, 4); this.beam.scale.set(1 + Math.random() * 0.4, 1 + Math.random() * 0.4, len);
    this.beam.quaternion.setFromUnitVectors(v3.set(0, 0, 1), v1);
    if (hit) { this.damage(hit, dps * dt, v4.copy(p.pos).addScaledVector(v1, len), YOU); if (Math.random() < 0.5) this.glow.spawn(v4.x, v4.y, v4.z, (Math.random() - 0.5) * 20, Math.random() * 20, (Math.random() - 0.5) * 20, 0.25, 2.5, 0xffc070); }
    if (this.pingT <= 0) { sfx("gun_beam", { gain: 0.5 }); this.pingT = 0.35; }
  }
  private fireArc(dmg: number, range: number) {
    const p = this.p;
    const pos = this.arcs.geometry.attributes.position as THREE.BufferAttribute;
    let from = v3.copy(p.pos), n = 0;
    const hitIds: number[] = [];
    for (let j = 0; j < 3; j++) {
      let best: Unit | null = null, bd = j === 0 ? range : range * 0.7;
      fwdOf(v1, p.yaw, p.pitch);
      for (const u of this.units) {
        if (!u.alive || u.team === 0 || u.kind === "boss" || hitIds.includes(u.id)) continue;
        const d = u.pos.distanceTo(from); if (d > bd) continue;
        if (j === 0) { v2.copy(u.pos).sub(p.pos).normalize(); if (v2.dot(v1) < 0.9) continue; }
        bd = d; best = u;
      }
      if (!best) break;
      hitIds.push(best.id);
      // a jagged bolt: three segments with kinks
      let ax = from.x, ay = from.y, az = from.z;
      for (let s = 1; s <= 3; s++) {
        const t = s / 3, bx = from.x + (best.pos.x - from.x) * t + (s < 3 ? (Math.random() - 0.5) * 10 : 0), by = from.y + (best.pos.y - from.y) * t + (s < 3 ? (Math.random() - 0.5) * 10 : 0), bz = from.z + (best.pos.z - from.z) * t + (s < 3 ? (Math.random() - 0.5) * 10 : 0);
        if (n < pos.count - 1) { pos.setXYZ(n++, ax, ay, az); pos.setXYZ(n++, bx, by, bz); }
        ax = bx; ay = by; az = bz;
      }
      this.damage(best, dmg * (j === 0 ? 1 : 0.7), best.pos, YOU);
      this.glow.spawn(best.pos.x, best.pos.y, best.pos.z, 0, 0, 0, 0.25, 6, 0xbfe0ff);
      from = v4.copy(best.pos);
    }
    for (let i = n; i < pos.count; i++) pos.setXYZ(i, 0, -9999, 0);
    pos.needsUpdate = true; this.arcs.visible = n > 0; this.arcT = 0.12;
    sfx("gun_tesla", { rate: 0.9 + Math.random() * 0.2 });
  }
  private addBullet(from: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number, owner: number, splash: number, color: number, life: number, team = 0) {
    const i = this.nb; this.nb = (this.nb + 1) % this.bulletN; const j = i * 12, B = this.bullets;
    B[j] = from.x; B[j + 1] = from.y; B[j + 2] = from.z; B[j + 3] = dir.x * speed; B[j + 4] = dir.y * speed; B[j + 5] = dir.z * speed;
    B[j + 6] = life; B[j + 7] = dmg; B[j + 8] = owner; B[j + 9] = splash; B[j + 10] = color; B[j + 11] = team;
    this.tracer.setColorAt(i, tc.setHex(color)); if (this.tracer.instanceColor) this.tracer.instanceColor.needsUpdate = true;
  }
  fireRocket() {
    const p = this.p;
    if (this.mode !== "play" || !p.alive || this.rockets <= 0 || p.rockT > this.time) return;
    const r = rocketOf(this.opts.rocket);
    p.rockT = this.time + 0.4;
    this.rockets--; this.opts.onAmmo(this.rockets, this.bombs);
    const tgt = p.lock && p.lockT >= 0.6 ? p.lock : this.sightTarget(1100, 0.9);
    for (let i = 0; i < r.count; i++) {
      fwdOf(v1, p.yaw, p.pitch);
      v2.set((i % 2 ? 1 : -1) * 2.4, -0.8, 0).applyQuaternion(this.plane.quaternion).add(p.pos);
      if (r.count > 2) v1.add(v3.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.2 + 0.05, (Math.random() - 0.5) * 0.3)).normalize();
      this.shots.push({ pos: v2.clone(), vel: v1.clone().multiplyScalar(p.speed + r.speed * 0.5), target: r.homing > 0 ? tgt : null, life: 5, dmg: r.damage * this.pow * gunBoost(this.opts.upgrades.guns), splash: r.splash, slot: this.kits.rocket.take(), homing: r.homing, big: r.id === "bolt" });
    }
    sfx(r.count > 2 ? "swarm" : r.id === "bolt" ? "bolt" : "rocket");
  }
  dropBomb() {
    const p = this.p;
    if (this.mode !== "play" || !p.alive || this.bombs <= 0 || p.bombT > this.time) return;
    p.bombT = this.time + 0.55; this.bombs--; this.opts.onAmmo(this.rockets, this.bombs);
    v1.set(0, -1.6, 0).applyQuaternion(this.plane.quaternion).add(p.pos);
    this.drops.push({ pos: v1.clone(), vel: p.vel.clone().multiplyScalar(0.92), kind: this.opts.bomb, slot: this.kits.bombm.take(), sub: false });
    sfx("bomb");
  }
  /** where a bomb dropped now would land (for the bomb sight and the bot) */
  bombImpact(out: THREE.Vector3) {
    const p = this.p;
    out.copy(p.pos); const v = v3.copy(p.vel).multiplyScalar(0.92);
    for (let i = 0; i < 160; i++) { v.y -= 30 * 0.05; out.addScaledVector(v, 0.05); if (out.y < this.world.floorAt(out.x, out.z)) break; }
    return out;
  }

  // ---------------------------------------------------------------- the other pilots and everything else that moves
  private think(u: Unit, dt: number) {
    u.t += dt; u.hitT = Math.max(0, u.hitT - dt);
    if (!u.alive) {
      if (u.dying > 0) this.fall(u, dt);
      else if (u.respawn > 0) { u.respawn -= dt; if (u.respawn <= 0) this.rejoin(u); }
      return;
    }
    if (u.parent) { this.ride(u); if (u.kind === "turret") this.turretFire(u, dt); return; }
    switch (u.kind) {
      case "pilot": case "wing": case "ace": this.pilotAI(u, dt); break;
      case "bomber": this.bomberAI(u, dt); break;
      case "balloon": u.pos.y = u.wp.y + Math.sin(u.t * 0.6 + u.id) * 3; u.yaw += dt * 0.05; u.vel.set(0, 0, 0); break;
      case "blimp": { u.yaw += dt * 0.06; fwdOf(u.vel, u.yaw, 0).multiplyScalar(u.speed); u.pos.addScaledVector(u.vel, dt); u.pos.y = u.wp.y + Math.sin(u.t * 0.4) * 4; this.turretFire(u, dt); break; }
      case "flak": this.flakFire(u, dt); break;
      case "gunboat": case "freighter": case "destroyer": this.sail(u, dt); if (u.kind !== "freighter") { if (u.kind === "destroyer") this.flakFire(u, dt); else this.turretFire(u, dt); } break;
      case "boss": this.bossAI(u, dt); break;
      default: break;
    }
  }
  private pickTarget(u: Unit): Unit | null {
    const p = this.p, ffa = u.team >= 100;
    u.you = false;
    // how many are already after you: only so many gang up on the player at once
    let onYou = 0; for (const o of this.units) if (o !== u && o.alive && o.you) onYou++;
    const maxOnYou = this.rd.kind === "brawl" || this.rd.kind === "squad" ? 2 + Math.round(this.plan.d * 3) : 1 + Math.round(this.plan.d * 2);
    let best: Unit | null = null, bd = 1e9;
    for (const o of this.units) {
      if (o === u || !o.alive || !o.air || o.team === u.team || o.parent || o.kind === "boss") continue;
      if (!ffa && u.team !== 0 && o.team >= 100) continue;
      const d = u.pos.distanceTo(o.pos) * (o.kind === "balloon" ? 3 : 1) * (0.85 + ((o.id * 13 + u.id * 7) % 10) * 0.04);
      if (d < bd) { bd = d; best = o; }
    }
    // the player is one more pilot to pick
    if (u.team !== 0 && p.alive && this.mode !== "attract" && onYou < maxOnYou) {
      const d = u.pos.distanceTo(p.pos) * (ffa ? 1.15 : 0.8);
      if (d < 2200 && d <= bd) { u.you = true; return null; }
    }
    return best;
  }
  private pilotAI(u: Unit, dt: number) {
    const p = this.p, W = this.world, fr = frameOf(u.frame ?? "sparrow");
    u.retarget -= dt;
    if (u.retarget <= 0 || (u.target && !u.target.alive) || (u.you && !p.alive)) { u.target = this.pickTarget(u); u.retarget = 3 + Math.random() * 4; }
    // where to fly: lead the target, or wander
    let tx: number, ty: number, tz: number, has = false;
    if (u.you && p.alive) { const d = u.pos.distanceTo(p.pos), lt = d / 560; tx = p.pos.x + p.vel.x * lt; ty = p.pos.y + p.vel.y * lt; tz = p.pos.z + p.vel.z * lt; has = true; }
    else if (u.target) { const t = u.target, d = u.pos.distanceTo(t.pos), lt = d / 560; tx = t.pos.x + t.vel.x * lt; ty = t.pos.y + t.vel.y * lt; tz = t.pos.z + t.vel.z * lt; has = true; }
    else {
      if (u.pos.distanceTo(u.wp) < 120 || u.t % 15 < dt) { const a = Math.random() * Math.PI * 2, r = Math.random() * ARENA * 0.7; u.wp.set(Math.cos(a) * r, W.battleY + (Math.random() - 0.3) * 200, Math.sin(a) * r); }
      tx = u.wp.x; ty = u.wp.y; tz = u.wp.z;
    }
    // wingmen stay near you when there's nothing to shoot
    if (u.team === 0 && !has && p.alive) { tx = p.pos.x - Math.sin(p.yaw) * 40 + (u.id % 2 ? 30 : -30); ty = p.pos.y + 5; tz = p.pos.z - Math.cos(p.yaw) * 40; }
    // breaking away: hit recently, or someone close on the tail
    if (u.evade > 0) {
      u.evade -= dt;
      fwdOf(v1, u.yaw, 0);
      tx = u.pos.x + (v1.x * Math.cos(u.evDir) - v1.z * Math.sin(u.evDir)) * 300; tz = u.pos.z + (v1.z * Math.cos(u.evDir) + v1.x * Math.sin(u.evDir)) * 300; ty = u.pos.y + Math.sin(u.t * 2 + u.id) * 120;
    }
    // stay off the ground, under the ceiling, inside the arena
    fwdOf(v1, u.yaw, u.pitch);
    const ahead = W.floorAt(u.pos.x + v1.x * 160, u.pos.z + v1.z * 160), floor = W.floorAt(u.pos.x, u.pos.z);
    const minY = Math.max(ahead, floor) + 70;
    if (ty < minY) ty = minY + 40;
    if (Math.hypot(u.pos.x, u.pos.z) > ARENA) { tx = 0; tz = 0; }
    const dx = tx - u.pos.x, dy = ty - u.pos.y, dz = tz - u.pos.z, hd = Math.hypot(dx, dz) || 1;
    const sk = u.skill, turn = fr.turn * (0.75 + sk * 0.45) * (u.kind === "ace" ? 1.06 : 1) * (u.evade > 0 ? 1.3 : 1);
    const dyaw = angDiff(Math.atan2(dx, dz), u.yaw);
    u.yaw += clamp(dyaw * 2.4, -1, 1) * 1.15 * turn * dt;
    let wantP = clamp(Math.atan2(dy, hd), -0.8, 0.85);
    if (u.pos.y < minY) wantP = Math.max(wantP, 0.6);
    u.pitch += clamp((wantP - u.pitch) * 3, -1, 1) * 1.1 * turn * dt;
    u.roll += (clamp(dyaw * 2.2, -1.25, 1.25) - u.roll) * Math.min(1, dt * 3.5);
    const far = has && Math.hypot(dx, dy, dz) > 700;
    u.speed += ((70 * fr.speed * (0.9 + sk * 0.15) * (far ? 1.3 : 1) * (u.kind === "ace" ? 1.04 : 1)) - u.speed) * Math.min(1, dt);
    fwdOf(u.vel, u.yaw, u.pitch).multiplyScalar(u.speed);
    u.pos.addScaledVector(u.vel, dt);
    if (u.pos.y < W.floorAt(u.pos.x, u.pos.z) + 2) { this.kill(u, -2); return; }
    // fire when the target is in front
    if (has && u.evade <= 0) {
      const d = Math.hypot(dx, dy, dz);
      fwdOf(v1, u.yaw, u.pitch); v2.set(dx / d, dy / d, dz / d);
      const cone = 0.996 - (1 - sk) * 0.012;
      u.fireT -= dt;
      if (d < 560 && v1.dot(v2) > cone && u.fireT <= 0) {
        if (u.burst <= 0) u.burst = 5 + Math.floor(Math.random() * 5 + sk * 4);
        u.burst--; u.fireT = u.burst <= 0 ? 0.9 + Math.random() * 0.8 - sk * 0.3 : 0.14;
        const spread = 0.014 + (1 - sk) * 0.04;
        v3.copy(u.pos).addScaledVector(v1, 4);
        v4.copy(v1).add(ss.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
        const dmg = u.you ? (2.4 + this.plan.d * 7) * (u.kind === "ace" ? 1.2 : 1) * this.assist : 7 + this.plan.d * 6;
        this.addBullet(v3, v4, 560 + u.speed, dmg, u.id, 0, u.team === 0 ? 0x9ae0ff : 0xffb070, 1.1, u.team);
        if (u.pos.distanceToSquared(p.pos) < 250000 && Math.random() < 0.3) sfx("gun_mg", { gain: 0.35, pan: this.panOf(u.pos), rate: 1.05 });
      }
    }
    // too close to the target: overshoot and come round again
    if (has && u.evade <= 0 && Math.hypot(dx, dy, dz) < 70) { u.evade = 1.4 + Math.random() * 1.2; u.evDir = (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random() * 0.8); }
    // someone on the tail? break
    if (u.evade <= 0 && Math.random() < dt * (0.25 + sk * 0.5)) {
      for (const o of this.units) { if (o.target === u && o.alive && o.pos.distanceToSquared(u.pos) < 90000) { u.evade = 1.2 + Math.random() * 1.8; u.evDir = (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random()); break; } }
      if (u.evade <= 0 && this.p.alive && u.team !== 0) { v2.copy(u.pos).sub(this.p.pos); fwdOf(v1, this.p.yaw, this.p.pitch); if (v2.lengthSq() < 160000 && v2.normalize().dot(v1) > 0.97) { u.evade = 1 + Math.random() * 1.5 * sk; u.evDir = (Math.random() < 0.5 ? 1 : -1) * (1.3 + Math.random()); } }
    }
    if (u.hp < u.max * 0.4 && Math.random() < 0.4) this.fx.spawn(u.pos.x, u.pos.y, u.pos.z, 0, 2, 0, 1.2, 3, 0x3a3a3a, -1, 2.2, 0.5, 0.55);
  }
  private bomberAI(u: Unit, dt: number) {
    fwdOf(u.vel, u.yaw, 0).multiplyScalar(u.speed);
    u.pos.addScaledVector(u.vel, dt);
    // across the map and back again, a wide turn at the edge
    if (Math.hypot(u.pos.x, u.pos.z) > ARENA * 0.75) { const want = Math.atan2(-u.pos.x, -u.pos.z); const dy = angDiff(want, u.yaw); u.yaw += clamp(dy, -1, 1) * 0.4 * dt; u.roll = clamp(dy, -0.4, 0.4); } else u.roll *= 0.97;
    this.turretFire(u, dt);
  }
  private sail(u: Unit, dt: number) {
    fwdOf(u.vel, u.yaw, 0).multiplyScalar(u.speed);
    v1.copy(u.pos).addScaledVector(u.vel, dt * 30);
    if (this.world.groundAt(v1.x, v1.z) > this.world.sea - 8 || Math.hypot(v1.x, v1.z) > ARENA) u.yaw += dt * 0.35;
    else u.pos.addScaledVector(u.vel, dt);
    u.pos.y = this.world.sea + Math.sin(u.t * 0.8 + u.id) * 0.3; u.roll = Math.sin(u.t * 0.6 + u.id) * 0.03;
    if (Math.random() < 0.3) { v2.set(0, 0, -RAD[u.kind] * 1.2).applyAxisAngle(ss.set(0, 1, 0), u.yaw).add(u.pos); this.fx.spawn(v2.x, u.pos.y + 0.5, v2.z, 0, 0.5, 0, 2.5, 4, 0xf4f8ff, 0, 1.5, 0.5, 0.5); }
  }
  private bossAI(b: Unit, dt: number) {
    const W = this.world;
    if (b.air) {
      b.yaw += dt * (b.kit === "boss-fortress" ? 0.08 : 0.05);
      fwdOf(b.vel, b.yaw, 0).multiplyScalar(b.speed);
      b.pos.addScaledVector(b.vel, dt);
      if (Math.hypot(b.pos.x, b.pos.z) > ARENA * 0.6) b.yaw += dt * 0.2;
      b.pos.y += (b.wp.y + Math.sin(b.t * 0.3) * 12 - b.pos.y) * Math.min(1, dt);
      b.roll = Math.sin(b.t * 0.25) * 0.04;
    } else this.sail(b, dt);
    // the carrier launches fighters
    if (b.kit === "boss-carrier") { b.fireT -= dt; if (b.fireT <= 0) { b.fireT = 7 - this.plan.d * 3; let n = 0; for (const o of this.units) if (o.alive && o.kind === "pilot") n++; if (n < (this.phone ? 12 : 18)) { const u = this.spawnPilot("pilot", 1, v1.copy(b.pos).add(v2.set(0, 30, 0)), b.yaw); u.speed = 90; sfx("whoosh", { pan: this.panOf(b.pos) }); } } }
    void W;
  }
  private ride(u: Unit) {
    const b = u.parent!;
    if (!b.alive && b.dying <= 0) { this.freeUnit(u); u.alive = false; return; }
    ee.set(-b.pitch, b.yaw, -b.roll, "YXZ"); qq.setFromEuler(ee);
    u.pos.copy(u.off).applyQuaternion(qq).add(b.pos); u.yaw = b.yaw; u.pitch = b.pitch; u.roll = b.roll; u.vel.copy(b.vel);
  }
  private turretT = 0;
  private body: [number, number, number, number][] = []; private bumpT = 0;
  /** keep a point out of the boss's body; true if it had to be pushed */
  private outOfBoss(pt: THREE.Vector3, pad: number) {
    const b = this.boss; if (!b || (!b.alive && b.dying <= 0) || !this.body.length) return false;
    if (pt.distanceToSquared(b.pos) > 160 * 160) return false;
    ee.set(-b.pitch, b.yaw, -b.roll, "YXZ"); qq.setFromEuler(ee);
    let hit = false;
    for (const [x, y, z, r] of this.body) {
      v4.set(x, y, z).applyQuaternion(qq).add(b.pos);
      const d = pt.distanceTo(v4), R = r + pad;
      if (d < R) { if (d < 0.01) pt.y += R; else pt.sub(v4).multiplyScalar(R / d).add(v4); hit = true; }
    }
    return hit;
  }
  private turretFire(u: Unit, dt: number) {
    const p = this.p; if (!p.alive || this.mode !== "play") return;
    const d = u.pos.distanceTo(p.pos); if (d > 430) return;
    u.fireT -= dt; if (u.fireT > 0) return;
    // all the gunners together fire only so fast
    if (this.time < this.turretT) return;
    this.turretT = this.time + 0.3 - this.plan.d * 0.1;
    u.fireT = 0.38 + Math.random() * 0.3 - this.plan.d * 0.12;
    const lt = d / 500; v1.copy(p.pos).addScaledVector(p.vel, lt).sub(u.pos).normalize();
    const sp = 0.05 - this.plan.d * 0.015;
    v1.add(ss.set((Math.random() - 0.5) * sp * 2, (Math.random() - 0.5) * sp * 2, (Math.random() - 0.5) * sp * 2)).normalize();
    this.addBullet(u.pos, v1, 500, (1.9 + this.plan.d * 4.5) * this.assist, u.id, 0, 0xff8a5a, 1.2, u.team);
  }
  private flakFire(u: Unit, dt: number) {
    const p = this.p; if (!p.alive || this.mode !== "play") return;
    const d = u.pos.distanceTo(p.pos); if (d > 900) return;
    u.fireT -= dt; if (u.fireT > 0) return;
    u.fireT = 1.6 - this.plan.d * 0.5 + Math.random() * 0.8;
    // a burst of flak near you: it only hurts every so often, however many guns fire
    const miss = 22 + Math.random() * 40;
    v1.set(p.pos.x + (Math.random() - 0.5) * miss, p.pos.y + (Math.random() - 0.4) * miss * 0.6, p.pos.z + (Math.random() - 0.5) * miss).addScaledVector(p.vel, 0.4);
    this.fx.spawn(v1.x, v1.y, v1.z, 0, 0, 0, 1.6, 9, 0x3a3a3e, 0, 1.6, 0, 0.9); this.glow.spawn(v1.x, v1.y, v1.z, 0, 0, 0, 0.15, 7, 0xffa040);
    if (v1.distanceTo(p.pos) < 30) sfx("flak", { pan: this.panOf(v1) });
    if (this.flakT <= 0 && Math.random() < 0.08 + this.plan.d * 0.05) { this.flakT = 1.4 - this.plan.d * 0.4; this.hurtPlayer((5 + this.plan.d * 7) * this.assist, "flak"); }
  }
  /** keep the sky full: rivals and escorts come back after a while */
  private reinforce(dt: number) {
    this.spawnT -= dt; if (this.spawnT > 0) return;
    const k = this.rd.kind, cap = this.phone ? 14 : 22;
    this.spawnT = k === "brawl" || k === "squad" || k === "ace" ? 1.2 : 6 - this.plan.d * 3;
    let pilots = 0, bombers = 0;
    for (const u of this.units) { if ((u.alive || u.dying > 0 || u.respawn > 0) && u.kind === "pilot") pilots++; if (u.alive && u.kind === "bomber") bombers++; }
    const want = k === "brawl" || k === "squad" ? 0 : Math.min(cap, Math.round(this.rd.pilots * (k === "rings" || k === "bombers" ? 1 : k === "boss" ? 0.5 : 0.6)));
    if (pilots < want) this.spawnPilot("pilot", 1);
    if (k === "bombers" && bombers === 0 && this.roundKills < this.goalN) this.bomberWave(Math.min(3 + Math.floor(this.plan.d * 2), this.goalN - this.roundKills + 1));
    // the power-up wingmen
    if (this.power.wingmen > 0) { let w = 0; for (const u of this.units) if (u.alive && u.kind === "wing") w++; if (w < wingCount(this.opts.upgrades.wingmen) + 2) { const p = this.p; this.spawnPilot("wing", 0, v1.set(p.pos.x - Math.sin(p.yaw) * 60, p.pos.y + 10, p.pos.z - Math.cos(p.yaw) * 60), p.yaw); } }
  }
  /** a rival comes back into the fight after being shot down (free-for-all and squads) */
  private rejoin(u: Unit) {
    const p = this.p, R = this.R;
    const a = R() * Math.PI * 2, r = 900 + R() * 600;
    u.pos.set(p.pos.x + Math.cos(a) * r, 0, p.pos.z + Math.sin(a) * r);
    const l = Math.hypot(u.pos.x, u.pos.z); if (l > ARENA * 0.9) u.pos.multiplyScalar((ARENA * 0.9) / l);
    u.pos.y = Math.max(this.world.battleY, this.safeY(u.pos.x, u.pos.z, 200) + 100);
    u.yaw = Math.atan2(-u.pos.x, -u.pos.z); u.pitch = 0; u.roll = 0; u.hp = u.max; u.alive = true; u.respawn = -1; u.evade = 0; u.target = null; u.retarget = 0;
    u.slot = this.kits[u.kit].take(); this.kits[u.kit].livery(u.slot, u.colA, u.colB);
    u.props = []; u.discs = []; this.attachProps(u);
  }
  /** pickups now and then: power-up crates ahead of you, arcs of coins */
  private extras(dt: number) {
    const p = this.p; if (!p.alive) return;
    this.crateT -= dt; this.coinT -= dt;
    if (this.crateT <= 0) {
      this.crateT = 10 + Math.random() * 6;
      let n = 0; for (const k of this.picks) if (k.kind !== "coin") n++;
      if (n < 4) {
        fwdOf(v1, p.yaw, 0); v2.copy(p.pos).addScaledVector(v1, 380 + Math.random() * 300).add(v3.set((Math.random() - 0.5) * 300, (Math.random() - 0.3) * 80, (Math.random() - 0.5) * 300));
        v2.y = Math.max(v2.y, this.safeY(v2.x, v2.z, 40) + 40);
        const lowHp = p.hp < p.max * 0.5;
        const raid = this.rd.kind === "raid" || this.rd.kind === "convoy";
        const pool: PickKind[] = lowHp ? ["repair", "repair", "shield", "life"] : raid ? ["bombs", "bombs", "fire", "rapid", "shield", "repair"] : ["rapid", "fire", "shield", "turbo", "magnet", "wingmen", "rockets", "bombs", "repair", "rockets"];
        this.dropPick(v2, pool[Math.floor(Math.random() * pool.length)]);
      }
    }
    if (this.coinT <= 0) {
      this.coinT = 14 + Math.random() * 8;
      fwdOf(v1, p.yaw, 0); const yaw = p.yaw + (Math.random() - 0.5) * 1.2;
      v2.copy(p.pos).addScaledVector(v1, 320);
      for (let i = 0; i < 8; i++) { v3.set(v2.x + Math.sin(yaw) * i * 22, v2.y + Math.sin(i / 7 * Math.PI) * 30, v2.z + Math.cos(yaw) * i * 22); v3.y = Math.max(v3.y, this.safeY(v3.x, v3.z, 20) + 30); this.dropPick(v3, "coin", 2); }
    }
  }

  // ---------------------------------------------------------------- damage and kills
  private panOf(at: THREE.Vector3) { v4.copy(at).sub(this.camera.position); fwdOf(v3, this.p.yaw, 0); return clamp((v4.x * v3.z - v4.z * v3.x) / (v4.length() + 1) * -1, -0.9, 0.9); }
  private lastHurt = "";
  private hurtPlayer(dmg: number, why = "") {
    this.lastHurt = why;
    const p = this.p;
    if (!p.alive || p.inv > 0 || this.mode !== "play") return;
    if (this.power.shield > 0) { this.glow.spawn(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, 0.2, 14, 0x7ac8ff); return; }
    p.hp -= dmg; this.shake = Math.min(1.2, this.shake + 0.25);
    if (Math.random() < 0.3) sfx("hurt", { gain: 0.6 });
    if (this.time - this.hurtEvt > 0.3) { this.hurtEvt = this.time; this.opts.onEvent({ k: "warn", text: "" }); }
    if (p.hp <= 0) {
      p.hp = 0; sfx("down");
      this.blasts.boom(p.pos.x, p.pos.y, p.pos.z, 9, p.vel.x, p.vel.y, p.vel.z);
      this.die();
    }
  }
  private damage(u: Unit, dmg: number, at: THREE.Vector3, by: number) {
    if (!u.alive || u.kind === "boss") return;
    u.hp -= dmg; u.hitT = 0.12; u.lastHit = by;
    if (by === YOU) {
      this.hitMark = 1;
      if (this.pingT <= 0) { sfx("ping", { pan: this.panOf(at), rate: 0.9 + Math.random() * 0.2 }); this.pingT = 0.07; }
      // the one you're shooting breaks away
      if (u.plane && u.evade <= 0 && Math.random() < 0.08 * u.skill) { u.evade = 1 + Math.random(); u.evDir = (Math.random() < 0.5 ? 1 : -1) * 1.4; }
    }
    if (Math.random() < 0.5) this.glow.spawn(at.x, at.y, at.z, (Math.random() - 0.5) * 20, Math.random() * 15, (Math.random() - 0.5) * 20, 0.18, 1.8, 0xffd070, 20);
    if (u.hp <= 0) this.kill(u, by);
  }
  /** a unit is destroyed: by = YOU, a unit id, or -2 (crashed) */
  private kill(u: Unit, by: number) {
    if (!u.alive) return;
    u.alive = false;
    const W = this.world, plane = u.plane || u.kind === "bomber" || u.kind === "blimp";
    // planes go down burning and break up on the ground; the rest blow up where they are
    if (plane && by !== -2) { u.dying = 6; u.pitch = Math.min(u.pitch, -0.2); }
    else { this.explodeAt(u); this.freeUnit(u); }
    if (u.kind === "balloon") { sfx("pop", { pan: this.panOf(u.pos) }); this.blasts.boom(u.pos.x, u.pos.y, u.pos.z, 6, 0, 0, 0, 1); }
    else sfx(u.big ? "boom_big" : "boom", { pan: this.panOf(u.pos), gain: u.pos.distanceTo(this.p.pos) < 600 ? 1 : 0.5 });
    if (plane) for (let k = 0; k < (u.big ? 7 : 4); k++) this.blasts.debris(u.pos.x, u.pos.y, u.pos.z, u.vel.x * 0.5 + (Math.random() - 0.5) * 30, Math.random() * 20, u.vel.z * 0.5 + (Math.random() - 0.5) * 30, u.big ? 1.6 : 0.7, k % 2 ? 0x3a3a40 : u.colA.getHex());
    this.blasts.boom(u.pos.x, u.pos.y, u.pos.z, u.big ? 16 : u.plane ? 8 : 10, u.vel.x, u.vel.y, u.vel.z);
    // rivals come back later; the feed and the standings
    if (u.kind === "pilot" && (this.rd.kind === "brawl" || this.rd.kind === "squad" || this.rd.kind === "ace" || u.team >= 100)) u.respawn = 7 + Math.random() * 5;
    const killer = by === YOU ? null : this.units.find((o) => o.id === by) ?? null;
    if (killer) killer.score++;
    if (u.plane || u.kind === "bomber" || u.kind === "blimp") this.opts.onEvent({ k: "feed", a: by === YOU ? "You" : by === -2 ? u.name : killer?.name ?? "Flak", b: by === -2 ? "crashed" : u.kind === "wing" ? `${u.name} (wing)` : u.name, you: by === YOU ? 1 : 0 });
    // what counts for the round
    const rk = this.rd.kind;
    const ours = by === YOU || (killer !== null && killer.team === 0);
    const counts = rk === "brawl" ? by === YOU && u.plane
      : rk === "squad" ? ours && u.team === 1 && u.plane
        : rk === "bombers" ? u.kind === "bomber" && (ours || by === -2)
          : rk === "balloons" ? (u.kind === "balloon" || u.kind === "blimp") && ours
            : rk === "raid" ? !u.air && !u.parent && ours
              : rk === "convoy" ? (u.kind === "gunboat" || u.kind === "freighter" || u.kind === "destroyer") && ours
                : rk === "ace" ? u === this.ace
                  : false;
    if (counts) this.roundKills++;
    if (u === this.ace) { this.opts.onEvent({ k: "aceDown", name: this.plan.ace }); this.killCam(u.pos, true); }
    if (by === YOU) {
      this.kills++; this.opts.onKills?.(this.kills);
      const coins = Math.round(u.value * (1 + this.plan.d * 1.5));
      if (coins > 0) { this.addCoins(coins); this.pops.push({ x: u.pos.x, y: u.pos.y + 6, z: u.pos.z, t: 1.1, text: `+${coins}`, color: "#FFD44A" }); }
      if (u.plane) { this.streak++; this.streakT = 6; this.opts.onEvent({ k: "kill", streak: this.streak, name: u.name }); sfx(this.streak >= 2 ? "streak" : "kill", { delay: 0.12 }); if (this.streak >= 3 || u.big) this.killCam(u.pos, false); }
      // a drop: coins, and now and then something better
      const r = Math.random();
      const drop: PickKind | null = r < 0.06 ? "life" : r < 0.16 ? "repair" : r < 0.22 ? "rockets" : r < 0.26 ? "bombs" : r < 0.34 ? POWERS[Math.floor(Math.random() * POWERS.length)] as PickKind : null;
      this.dropPick(v1.copy(u.pos).add(v2.set(0, 4, 0)), "coin", 3 + Math.floor(this.plan.d * 6));
      if (drop) this.dropPick(v1.copy(u.pos).add(v2.set(6, 6, 0)), drop);
    }
    // a weak point gone: the boss loses a piece; all gone, it goes down
    if (u.parent && u.parent === this.boss) {
      this.blasts.boom(u.pos.x, u.pos.y, u.pos.z, 14);
      let left = 0; for (const o of this.units) if (o.alive && o.parent === this.boss && o.weak) left++;
      if (left === 0) this.bossDown();
    }
    void W;
  }
  private bossDown() {
    const b = this.boss!; if (!b.alive) return;
    b.alive = false; b.dying = 8; this.roundKills = this.goalN;
    this.opts.onEvent({ k: "bossDown", name: this.plan.boss.name }); sfx("boom_big"); sfx("boom_big", { delay: 0.6 });
    const coins = Math.round(200 + this.plan.d * 500); this.addCoins(coins); this.pops.push({ x: b.pos.x, y: b.pos.y + 30, z: b.pos.z, t: 1.8, text: `+${coins}`, color: "#FFD44A" });
    for (let i = 0; i < 8; i++) window.setTimeout(() => { if (this.boss) this.blasts.boom(b.pos.x + (Math.random() - 0.5) * 60, b.pos.y + (Math.random() - 0.5) * 20, b.pos.z + (Math.random() - 0.5) * 60, 20); }, i * 260);
    this.killCam(b.pos, true);
  }
  private killCam(at: THREE.Vector3, big: boolean) {
    if (this.reduced || (!big && this.killCamCd > 0) || this.mode !== "play") return;
    this.killCamCd = big ? 4 : 14; this.killCamT = big ? 1.6 : 1.0;
    this.startCine("kill", big ? 1.6 : 1.0, at);
  }
  private explodeAt(u: Unit) { this.blasts.boom(u.pos.x, u.pos.y + RAD[u.kind] * 0.4, u.pos.z, RAD[u.kind] * 1.1); }
  private fall(u: Unit, dt: number) {
    const W = this.world;
    u.dying -= dt;
    if (u.kind === "boss") {
      if (u.air) { u.pos.y -= dt * 22; u.pitch = Math.max(-0.35, u.pitch - dt * 0.05); u.roll += dt * 0.08; } else { u.pos.y -= dt * 3; u.roll += dt * 0.05; }
      if (Math.random() < 0.6) this.blasts.ball1(u.pos.x + (Math.random() - 0.5) * 80, u.pos.y + (Math.random() - 0.5) * 20, u.pos.z + (Math.random() - 0.5) * 80, 0, 10, 0, 8, 1.6, Math.random() < 0.4 ? 0 : 2);
      if (u.dying <= 0 || u.pos.y < W.floorAt(u.pos.x, u.pos.z) - 20) { u.dying = 0; this.blasts.boom(u.pos.x, u.pos.y, u.pos.z, 40, 0, 0, 0, u.pos.y < W.sea + 6 ? 1 : 0); this.freeUnit(u); }
      return;
    }
    // a burning spiral down
    u.pitch = Math.max(-1.1, u.pitch - dt * 0.8); u.roll += dt * (u.big ? 0.8 : 4.5); u.yaw += dt * 0.7;
    fwdOf(u.vel, u.yaw, u.pitch).multiplyScalar(Math.max(35, u.speed * 0.85)); u.vel.y -= 12;
    u.pos.addScaledVector(u.vel, dt);
    if (Math.random() < 0.8) { this.fx.spawn(u.pos.x, u.pos.y, u.pos.z, 0, 3, 0, 2.4, u.big ? 9 : 4.5, 0x2e2e30, -1, 2.6, 0.4, 0.75); this.glow.spawn(u.pos.x, u.pos.y, u.pos.z, (Math.random() - 0.5) * 6, 2, (Math.random() - 0.5) * 6, 0.28, u.big ? 6 : 3, 0xff7a2a); }
    const floor = W.floorAt(u.pos.x, u.pos.z);
    if (u.pos.y < floor + 2 || u.dying <= 0) {
      const sea = u.pos.y < W.sea + 4;
      this.blasts.boom(u.pos.x, Math.max(u.pos.y, floor), u.pos.z, u.big ? 16 : 9, 0, 0, 0, sea ? 1 : 0);
      if (u.pos.distanceTo(this.p.pos) < 700) sfx(sea ? "splash" : "crash", { pan: this.panOf(u.pos), gain: 0.6 });
      u.dying = 0; this.freeUnit(u);
    }
  }
  private freeUnit(u: Unit) {
    const k = this.kits[u.kit]; if (k && u.slot >= 0) k.put(u.slot); u.slot = -1;
    for (const s of u.props) this.kits.prop.put(s); for (const s of u.discs) this.kits.disc.put(s); u.props = []; u.discs = [];
  }
  private addCoins(n: number) { this.coins += n; this.roundCoins += n; this.stageCoins += n; this.opts.onCoins(this.coins); }

  // ---------------------------------------------------------------- bullets, rockets, bombs, pickups, rings
  private updateBullets(dt: number) {
    const B = this.bullets, p = this.p, n = this.bulletN;
    for (let i = 0; i < n; i++) {
      const j = i * 12;
      if (B[j + 6] <= 0) continue;
      B[j + 6] -= dt;
      const x0 = B[j], y0 = B[j + 1], z0 = B[j + 2];
      const x1 = x0 + B[j + 3] * dt, y1 = y0 + B[j + 4] * dt, z1 = z0 + B[j + 5] * dt;
      B[j] = x1; B[j + 1] = y1; B[j + 2] = z1;
      const owner = B[j + 8], dmg = B[j + 7];
      let hit = false;
      // the player
      if (!hit && owner !== YOU && p.alive && p.dodge <= 0) {
        if (B[j + 11] !== 0 && segDist(x0, y0, z0, x1, y1, z1, p.pos) < 7) { hit = true; let why = "gun"; for (const o of this.units) if (o.id === owner) { why = o.kind; break; } this.hurtPlayer(dmg, why); this.glow.spawn(x1, y1, z1, 0, 0, 0, 0.12, 3, 0xffd070); }
      }
      if (!hit) {
        const team = B[j + 11];
        for (const u of this.units) {
          if (!u.alive || u.id === owner || u.kind === "boss" || (u.team === team && team < 100) || (team === 0 && u.team === 0)) continue;
          if (team >= 100 && u.team === team) continue;
          const r = RAD[u.kind] * u.scale;
          if (Math.abs(u.pos.x - x1) > r + 30 || Math.abs(u.pos.z - z1) > r + 30) continue;
          // things on the ground are hit round their middle, not their feet
          const c = u.air ? u.pos : v2.set(u.pos.x, u.pos.y + r * 0.5, u.pos.z);
          if (segDist(x0, y0, z0, x1, y1, z1, c) < r) {
            hit = true; v1.set(x1, y1, z1);
            this.damage(u, dmg, v1, owner === YOU ? YOU : owner);
            if (B[j + 9] > 0) this.splash(v1, B[j + 9], dmg * 0.5, owner);
            break;
          }
        }
      }
      if (!hit && y1 < this.world.floorAt(x1, z1)) { hit = true; if (y1 < this.world.sea + 1) this.fx.spawn(x1, this.world.sea, z1, 0, 6, 0, 0.6, 2, 0xf4f8ff, 14); else if (Math.random() < 0.3) this.fx.spawn(x1, y1 + 1, z1, 0, 3, 0, 0.6, 2.5, 0xc8b898, 0, 1.5, 0, 0.6); }
      if (hit) { B[j + 6] = 0; this.tracer.setMatrixAt(i, HIDE); continue; }
      if (B[j + 6] <= 0) { this.tracer.setMatrixAt(i, HIDE); continue; }
      // the tracer
      v1.set(B[j + 3], B[j + 4], B[j + 5]).normalize();
      qq.setFromUnitVectors(ss.set(0, 0, 1), v1);
      m4.compose(pp.set(x1, y1, z1), qq, ss.set(1, 1, 1));
      this.tracer.setMatrixAt(i, m4);
    }
    this.tracer.instanceMatrix.needsUpdate = true;
    if (this.arcT > 0) { this.arcT -= dt; if (this.arcT <= 0) this.arcs.visible = false; }
  }
  private splash(at: THREE.Vector3, r: number, dmg: number, owner: number) {
    for (const u of this.units) { if (!u.alive || u.team === 0 || u.kind === "boss") continue; const d = u.pos.distanceTo(at); if (d < r + RAD[u.kind]) this.damage(u, dmg * (1 - d / (r + RAD[u.kind] + 1)), at, owner === YOU ? YOU : owner); }
    this.glow.spawn(at.x, at.y, at.z, 0, 0, 0, 0.2, r * 1.2, 0xffa040);
  }
  private updateShots(dt: number) {
    const W = this.world;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.target && s.target.alive && s.homing > 0) { v1.copy(s.target.pos).sub(s.pos).normalize(); const sp = s.vel.length(); v2.copy(s.vel).normalize().lerp(v1, Math.min(1, s.homing * dt)).normalize(); s.vel.copy(v2).multiplyScalar(Math.min(sp + dt * 120, 330)); }
      else s.vel.multiplyScalar(1 + dt * 0.4);
      s.pos.addScaledVector(s.vel, dt);
      if (Math.random() < 0.9) this.fx.spawn(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, 1.0, s.big ? 3 : 1.8, 0xe8e8e8, 0, 3, 0, 0.5);
      this.glow.spawn(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, 0.06, s.big ? 3 : 2, 0xffa040);
      let boom = s.life <= 0 || s.pos.y < W.floorAt(s.pos.x, s.pos.z);
      if (!boom) for (const u of this.units) { if (!u.alive || u.team === 0 || u.kind === "boss") continue; const r = RAD[u.kind] * u.scale + 3; if (u.pos.distanceToSquared(s.pos) < r * r) { boom = true; break; } }
      if (boom) {
        this.splash(s.pos, s.splash, s.dmg, YOU);
        for (const u of this.units) { if (!u.alive || u.team === 0 || u.kind === "boss") continue; const r = RAD[u.kind] * u.scale + 3; if (u.pos.distanceToSquared(s.pos) < r * r) this.damage(u, s.dmg, s.pos, YOU); }
        this.blasts.boom(s.pos.x, s.pos.y, s.pos.z, s.big ? 10 : 5);
        sfx("boom", { gain: 0.5, pan: this.panOf(s.pos) });
        this.kits.rocket.put(s.slot); this.shots.splice(i, 1); continue;
      }
      v1.copy(s.vel).normalize(); qq.setFromUnitVectors(ss.set(0, 0, 1), v1); m4.compose(s.pos, qq, ss.set(s.big ? 1.8 : 1, s.big ? 1.8 : 1, s.big ? 1.8 : 1)); this.kits.rocket.set(s.slot, m4);
    }
  }
  private updateDrops(dt: number) {
    const W = this.world;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const b = this.drops[i];
      b.vel.y -= 30 * dt; b.vel.multiplyScalar(1 - dt * 0.05);
      b.pos.addScaledVector(b.vel, dt);
      let hitU: Unit | null = null;
      for (const u of this.units) { if (!u.alive || u.air || u.team === 0) continue; const r = RAD[u.kind] + 2; if (u.pos.distanceToSquared(b.pos) < r * r * 4) { hitU = u; break; } }
      const ground = W.floorAt(b.pos.x, b.pos.z);
      if (hitU || b.pos.y < ground + 0.5) {
        const k = bombOf(b.kind), dmg = k.damage * this.pow * (b.sub ? 0.5 : 1);
        const at = v1.set(b.pos.x, Math.max(b.pos.y, ground), b.pos.z);
        if (b.kind === "cluster" && !b.sub) { for (let s = 0; s < 6; s++) this.drops.push({ pos: at.clone().add(v2.set(0, 4, 0)), vel: v2.set((Math.random() - 0.5) * 40, 14 + Math.random() * 8, (Math.random() - 0.5) * 40).clone(), kind: "cluster", slot: this.kits.bombm.take(), sub: true }); }
        if (b.kind === "fire") this.zones.push({ pos: at.clone(), r: k.radius, t: 5, dps: k.damage * 0.7 * this.pow });
        for (const u of this.units) { if (!u.alive || u.team === 0 || u.kind === "boss") continue; const d = u.pos.distanceTo(at); const r = k.radius * (b.sub ? 0.7 : 1) + RAD[u.kind]; if (d < r) this.damage(u, dmg * (1 - (d / r) * 0.35), at, YOU); }
        const sea = at.y < W.sea + 1;
        this.blasts.boom(at.x, at.y, at.z, k.radius * (b.sub ? 0.35 : 0.5), 0, 0, 0, sea ? 1 : 0);
        sfx(b.kind === "bertha" ? "boom_big" : sea ? "splash" : "boom", { pan: this.panOf(at), gain: b.sub ? 0.5 : 1 });
        if (b.kind === "bertha") { this.shake = 1; this.world.flash = 0.5; }
        this.kits.bombm.put(b.slot); this.drops.splice(i, 1); continue;
      }
      v1.copy(b.vel).normalize(); qq.setFromUnitVectors(ss.set(0, 0, 1), v1); m4.compose(b.pos, qq, ss.set(b.sub ? 0.6 : b.kind === "bertha" ? 2 : 1, b.sub ? 0.6 : b.kind === "bertha" ? 2 : 1, b.sub ? 0.6 : b.kind === "bertha" ? 2 : 1)); this.kits.bombm.set(b.slot, m4);
    }
  }
  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]; z.t -= dt;
      if (Math.random() < 0.7) { const a = Math.random() * Math.PI * 2, r = Math.random() * z.r; this.glow.spawn(z.pos.x + Math.cos(a) * r, z.pos.y + 1, z.pos.z + Math.sin(a) * r, 0, 6 + Math.random() * 6, 0, 0.6, 5, 0xff7a2a); this.fx.spawn(z.pos.x + Math.cos(a) * r, z.pos.y + 3, z.pos.z + Math.sin(a) * r, 0, 5, 0, 1.6, 6, 0x3a3a3a, -1, 2, 0.3, 0.6); }
      for (const u of this.units) if (u.alive && !u.air && u.team !== 0 && u.pos.distanceTo(z.pos) < z.r + RAD[u.kind]) this.damage(u, z.dps * dt, u.pos, YOU);
      if (z.t <= 0) this.zones.splice(i, 1);
    }
  }
  private dropPick(at: THREE.Vector3, kind: PickKind, value = 0) {
    const k = this.kits[`pick-${kind}`]; const slot = k.take(); if (slot < 0) return;
    this.picks.push({ kind, pos: at.clone(), slot, t: 0, value, vel: new THREE.Vector3() });
  }
  private updatePicks(dt: number) {
    const p = this.p, mag = (this.power.magnet > 0 ? 220 : 0) + magnetR(this.opts.upgrades.magnet);
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const k = this.picks[i]; k.t += dt;
      const d = k.pos.distanceTo(p.pos);
      if (p.alive && d < mag && (k.kind === "coin" || this.power.magnet > 0)) { v1.copy(p.pos).sub(k.pos).normalize(); k.pos.addScaledVector(v1, Math.min(d, (p.speed + 60) * dt)); }
      if (p.alive && this.mode !== "down" && d < (k.kind === "coin" ? 11 : 13)) { this.take(k); this.kits[`pick-${k.kind}`].put(k.slot); this.picks.splice(i, 1); continue; }
      if (k.t > 40) { this.kits[`pick-${k.kind}`].put(k.slot); this.picks.splice(i, 1); continue; }
      const s = (k.kind === "coin" ? 1.1 : 1.5) * Math.min(1, k.t * 3);
      qq.setFromEuler(ee.set(0, k.t * 2.4, 0, "YXZ")); m4.compose(pp.set(k.pos.x, k.pos.y + Math.sin(k.t * 2) * 1.2, k.pos.z), qq, ss.set(s, s, s)); this.kits[`pick-${k.kind}`].set(k.slot, m4);
    }
  }
  private take(k: Pickup) {
    const p = this.p, up = this.opts.upgrades;
    switch (k.kind) {
      case "coin": this.addCoins(Math.max(1, k.value)); sfx("coin", { rate: 1 + Math.min(0.5, this.streakT * 0.02) }); this.glow.spawn(k.pos.x, k.pos.y, k.pos.z, 0, 4, 0, 0.3, 4, 0xffd44a); return;
      case "life": this.lives = Math.min(MAX_LIVES, this.lives + 1); this.opts.onLives(this.lives); sfx("life"); break;
      case "repair": p.hp = Math.min(p.max, p.hp + p.max * 0.5); sfx("repair"); break;
      case "rockets": this.rockets = Math.min(rocketCap(up.rockets), this.rockets + 4); this.opts.onAmmo(this.rockets, this.bombs); sfx("ammo"); break;
      case "bombs": this.bombs = Math.min(bombCap(up.bombs), this.bombs + 3); this.opts.onAmmo(this.rockets, this.bombs); sfx("ammo"); break;
      default: { const id = k.kind as PowerId; this.power[id] = POWER_SECS[id]; sfx(id === "shield" ? "shield" : id === "turbo" ? "turbo" : "power"); if (id === "wingmen") this.reinforce(99); }
    }
    this.glow.burst(k.pos.x, k.pos.y, k.pos.z, 14, 20, 0.5, 3, 0xfff0a0);
    this.opts.onEvent({ k: "pickup", what: k.kind });
  }
  private updateRings() {
    if (!this.rings.length) return;
    const p = this.p;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.done) continue;
      const next = i === this.ringI;
      if (next && p.alive && this.mode === "play" && r.pos.distanceTo(p.pos) < 16) {
        r.done = true; this.ringI++; this.roundKills++; this.addCoins(3); sfx("ring", { rate: 1 + Math.min(0.6, this.ringI * 0.03) });
        this.glow.burst(r.pos.x, r.pos.y, r.pos.z, 24, 30, 0.6, 4, 0xffd44a); this.kits.ring.put(r.slot); r.slot = -1;
        continue;
      }
      const s = next ? 1 + Math.sin(this.time * 6) * 0.06 : 0.75;
      qq.setFromEuler(ee.set(0, r.yaw, 0, "YXZ")); m4.compose(r.pos, qq, ss.set(s, s, s)); this.kits.ring.set(r.slot, m4);
    }
  }

  // ---------------------------------------------------------------- rounds
  private checkRound() {
    if (this.roundKills < this.goalN || this.mode !== "play") return;
    // the round is won: the place in the standings pays a bonus
    const st = this.standings();
    const place = st ? st.place : 1, field = st ? st.field : 1;
    const bonus = Math.round((20 + this.plan.d * 60) * (place === 1 ? 2 : place === 2 ? 1.5 : place === 3 ? 1.25 : 1));
    this.addCoins(bonus);
    const last = this.roundI >= this.plan.rounds.length - 1;
    if (last) {
      const sc = Math.round(100 + this.plan.d * 300); this.addCoins(sc);
      this.mode = "stageEnd"; this.endT = 5; this.startCine("end", 5, this.p.pos);
      this.opts.onEvent({ k: "stageDone", n: this.stage, name: this.plan.name, coins: this.stageCoins });
      sfx("stage_clear");
    } else {
      this.mode = "roundEnd"; this.endT = 2.4;
      this.opts.onEvent({ k: "roundDone", no: this.roundI + 1, coins: this.roundCoins, place, field });
      sfx("round_clear");
    }
    this.p.inv = 99;
  }
  private advance() {
    if (this.mode === "stageEnd") { this.load(this.stage + 1, 0, "intro"); return; }
    this.roundI++; this.assist = 1;
    this.setupRound("intro");
    this.roundEvent();
    this.startCine(this.rd.kind === "boss" ? "boss" : "round", this.rd.kind === "boss" ? 3.2 : 2.2, this.p.pos);
    sfx("round");
  }
  /** the free-for-all table: you and every rival by takedowns this round */
  private standings(): { list: Standing[]; place: number; field: number } | null {
    const rk = this.rd.kind;
    if (rk !== "brawl" && rk !== "squad" && rk !== "ace") return null;
    const list: Standing[] = [{ name: "You", score: this.roundKills, you: true, color: planeOf(this.opts.plane).a }];
    for (const u of this.units) if (u.plane && u.kind !== "wing" && (u.alive || u.respawn > 0 || u.dying > 0)) list.push({ name: u.name, score: u.score, you: false, color: u.hex });
    list.sort((a, b) => b.score - a.score || (a.you ? -1 : b.you ? 1 : 0));
    const place = list.findIndex((s) => s.you) + 1;
    return { list, place, field: list.length };
  }

  // ---------------------------------------------------------------- drawing the sky's units
  private drawUnits(dt: number) {
    for (const u of this.units) {
      if (u.slot < 0 || (!u.alive && u.dying <= 0)) continue;
      ee.set(-u.pitch, u.yaw, -u.roll, "YXZ"); qq.setFromEuler(ee);
      m4.compose(u.pos, qq, ss.set(u.scale, u.scale, u.scale));
      this.kits[u.kit].set(u.slot, m4);
      if (u.props.length) {
        u.spin += dt * (u.kind === "pod" ? 14 : 45);
        const list = u.kind === "bomber" ? BOMBER_PROPS : u.kind === "pod" ? POD_PROP : u.frame ? this.airframe(u.frame).props : [];
        for (let i = 0; i < u.props.length && i < list.length; i++) {
          const pr = list[i];
          m5.makeRotationZ(u.spin + i); m5.setPosition(pr.x, pr.y, pr.z);
          ss.set(pr.r, pr.r, pr.r); m5.scale(ss);
          m5.premultiply(m4); this.kits.prop.set(u.props[i], m5);
          m5.makeScale(pr.r, pr.r, pr.r); m5.setPosition(pr.x, pr.y, pr.z + 0.15); m5.premultiply(m4);
          this.kits.disc.set(u.discs[i], m5);
        }
      }
    }
  }

  // ---------------------------------------------------------------- the camera
  private startCine(kind: NonNullable<Game["cine"]>["kind"], dur: number, at: THREE.Vector3) {
    this.cine = { kind, t: 0, dur, at: at.clone(), side: Math.random() < 0.5 ? 1 : -1 };
    if (kind === "intro" || kind === "round" || kind === "boss") this.mode = this.mode === "attract" ? "attract" : "intro";
  }
  private cinematics(rdt: number) {
    const c = this.cine; if (!c) return;
    c.t += rdt;
    if (c.t >= c.dur) { this.cine = null; if ((c.kind === "intro" || c.kind === "round" || c.kind === "boss") && this.mode === "intro") { this.mode = "play"; this.p.inv = 2; } }
  }
  private updateCamera(rdt: number) {
    const p = this.p, cam = this.camera, c = this.cine;
    this.shake = Math.max(0, this.shake - rdt * 2);
    fwdOf(v1, p.yaw, p.pitch);
    const portrait = this.h > this.w;
    const back = portrait ? 19 : 16, upk = portrait ? 5.6 : 4.4;
    // the chase view: close behind and a little above, leaning into the turn
    let px = p.pos.x - v1.x * back, py = p.pos.y - v1.y * back + upk, pz = p.pos.z - v1.z * back;
    let lx = p.pos.x + v1.x * 50, ly = p.pos.y + v1.y * 50 + 2, lz = p.pos.z + v1.z * 50;
    let fov = (portrait ? 74 : 62) + (p.speed - 70) * 0.16, k = Math.min(1, rdt * 7), roll = p.flip > 0 ? 0 : clamp(p.roll, -1.2, 1.2) * 0.3;
    if (this.mode === "attract") { const a = this.time * 0.16; px = p.pos.x + Math.sin(a) * 25; py = p.pos.y + 1.2; pz = p.pos.z + Math.cos(a) * 25; lx = p.pos.x; ly = p.pos.y - 3.6; lz = p.pos.z; fov = portrait ? 62 : 44; k = 1; roll = 0; }
    if (c) {
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u);
      if (c.kind === "intro") {
        // from out in front and below, swinging up and round behind
        const a = (1 - e) * 3.0 * c.side;
        const r = 18 + (1 - e) * 26;
        px = p.pos.x + Math.sin(p.yaw + a) * r; pz = p.pos.z + Math.cos(p.yaw + a) * r; py = p.pos.y + (1 - e) * -6 + e * upk;
        if (e > 0.8) { const t = (e - 0.8) / 0.2; px += (p.pos.x - v1.x * back - px) * t; pz += (p.pos.z - v1.z * back - pz) * t; }
        lx = p.pos.x + v1.x * 30 * e; ly = p.pos.y + 1; lz = p.pos.z + v1.z * 30 * e; fov = 48 + e * 14; k = 1; roll = 0;
      } else if (c.kind === "round" || c.kind === "boss") {
        const a = (1 - e) * 1.9 * c.side;
        px = p.pos.x + Math.sin(p.yaw + Math.PI + a) * back; pz = p.pos.z + Math.cos(p.yaw + Math.PI + a) * back; py = p.pos.y + upk + (1 - e) * 6;
        if (c.kind === "boss" && this.boss) { const t = Math.sin(u * Math.PI); lx += (this.boss.pos.x - lx) * t * 0.85; ly += (this.boss.pos.y - ly) * t * 0.85; lz += (this.boss.pos.z - lz) * t * 0.85; fov = 56; }
        k = Math.min(1, rdt * 6); roll = 0;
      } else if (c.kind === "kill") {
        // beside the wreck, slowed down
        px = c.at.x + 34 * c.side + Math.sin(c.t * 0.8) * 10; py = c.at.y + 14; pz = c.at.z - 40 + c.t * 12; lx = c.at.x; ly = c.at.y - 4; lz = c.at.z; fov = 52; k = Math.min(1, rdt * 7); roll = 0;
      } else if (c.kind === "flip") {
        // pull out to the side to watch the loop
        const t = Math.sin(u * Math.PI);
        px += Math.cos(p.yaw) * 22 * c.side * t; pz -= Math.sin(p.yaw) * 22 * c.side * t; py += 6 * t; fov += 6 * t; k = Math.min(1, rdt * 5);
      } else if (c.kind === "end") {
        const a = e * 2.6 * c.side; px = p.pos.x + Math.sin(p.yaw + Math.PI + a) * 26; pz = p.pos.z + Math.cos(p.yaw + Math.PI + a) * 26; py = p.pos.y + 5; lx = p.pos.x; ly = p.pos.y; lz = p.pos.z; fov = 50; k = Math.min(1, rdt * 4); roll = 0;
      } else if (c.kind === "down") { px = c.at.x + 50 * c.side; py = c.at.y + 30; pz = c.at.z - 50; lx = p.pos.x; ly = p.pos.y; lz = p.pos.z; fov = 55; k = Math.min(1, rdt * 2); roll = 0; }
    }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * k;
    const kl = k >= 1 ? 1 : Math.min(1, k * 1.6);
    this.camLook.x += (lx - this.camLook.x) * kl; this.camLook.y += (ly - this.camLook.y) * kl; this.camLook.z += (lz - this.camLook.z) * kl;
    const g = this.world.floorAt(this.camPos.x, this.camPos.z) + 3;
    if (this.camPos.y < g) this.camPos.y = g;
    this.outOfBoss(this.camPos, 3);
    const sh = this.reduced ? 0 : this.shake * this.shake;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * sh * 2.4, this.camPos.y + (Math.random() - 0.5) * sh * 1.6, this.camPos.z + (Math.random() - 0.5) * sh * 2.4);
    cam.up.set(0, 1, 0); cam.lookAt(this.camLook); cam.rotateZ(-roll);
    this.fov += (fov - this.fov) * Math.min(1, rdt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.fov); }
  }

  // ---------------------------------------------------------------- the 2-D layer: sights, markers, names, arrows
  private toScreen(at: THREE.Vector3, out: { x: number; y: number; on: boolean; behind: boolean }) {
    v4.copy(at).project(this.camera);
    out.behind = v4.z > 1; out.x = (v4.x * 0.5 + 0.5) * this.w; out.y = (-v4.y * 0.5 + 0.5) * this.h;
    if (out.behind) { out.x = this.w - out.x; out.y = this.h - out.y; }
    out.on = !out.behind && out.x > 0 && out.x < this.w && out.y > 0 && out.y < this.h;
    return out;
  }
  private scr = { x: 0, y: 0, on: false, behind: false };
  private near: Unit[] = [];
  private drawHud() {
    const c = this.ctx2, W = this.w, H = this.h, dpr = this.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    const p = this.p, small = W < 640;
    const S = this.scr;
    c.lineCap = "round"; c.textAlign = "center"; c.textBaseline = "middle";
    // markers on rivals and targets (names on the closest few), arrows to the nearest ones off screen
    this.near.length = 0;
    for (const u of this.units) if (u.alive && u.team !== 0 && (u.air || u.kind !== "boss")) this.near.push(u);
    this.near.sort(this.byDist);
    let named = 0, arrows = 0;
    const fs = small ? 10 : 12;
    c.font = `800 ${fs}px system-ui, sans-serif`;
    for (const u of this.near) {
      const d = u.pos.distanceTo(p.pos); if (d > 1800) break;
      this.toScreen(v3.copy(u.pos).add(v2.set(0, RAD[u.kind] * 0.9 + 3, 0)), S);
      const gold = u === this.ace || u.weak, objective = this.isObjective(u);
      const col = gold ? "#FFD44A" : u.team >= 100 ? u.hex : objective ? "#FF5A4A" : "#FF8A7A";
      if (S.on) {
        const s = clamp(9 - d / 260, 4, 9);
        c.fillStyle = col; c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(S.x, S.y + s * 0.6); c.lineTo(S.x - s, S.y - s * 0.7); c.lineTo(S.x + s, S.y - s * 0.7); c.closePath(); c.stroke(); c.fill();
        if (u.hp < u.max && (u.plane || u.big || u.weak)) { const bw = 26; c.fillStyle = "rgba(0,0,0,.45)"; c.fillRect(S.x - bw / 2, S.y - s - 7, bw, 3.5); c.fillStyle = col; c.fillRect(S.x - bw / 2, S.y - s - 7, bw * clamp(u.hp / u.max, 0, 1), 3.5); }
        if (u.plane && named < (small ? 4 : 7) && d < 900) { named++; c.lineWidth = 3; c.strokeStyle = "rgba(10,14,30,.7)"; c.strokeText(u.name, S.x, S.y - s - 14); c.fillStyle = "#FFFFFF"; c.fillText(u.name, S.x, S.y - s - 14); }
      } else if (arrows < 3 && (u.plane || objective)) {
        arrows++;
        const cx = W / 2, cy = H / 2, ang = Math.atan2(S.y - cy, S.x - cx), rx = W / 2 - 34, ry = H / 2 - 44;
        const t = Math.min(Math.abs(rx / Math.cos(ang)), Math.abs(ry / Math.sin(ang)));
        const ax = cx + Math.cos(ang) * t, ay = cy + Math.sin(ang) * t;
        c.save(); c.translate(ax, ay); c.rotate(ang); c.fillStyle = col; c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(12, 0); c.lineTo(-7, -8); c.lineTo(-3, 0); c.lineTo(-7, 8); c.closePath(); c.stroke(); c.fill(); c.restore();
      }
    }
    // the next ring
    if (this.rings.length && this.ringI < this.rings.length) {
      const r = this.rings[this.ringI]; this.toScreen(r.pos, S);
      if (S.on) { c.strokeStyle = "#FFD44A"; c.lineWidth = 3; c.beginPath(); c.arc(S.x, S.y, 10, 0, Math.PI * 2); c.stroke(); c.fillStyle = "#FFF4C0"; c.fillText(`${Math.round(r.pos.distanceTo(p.pos))} m`, S.x, S.y + 22); }
      else { const cx = W / 2, cy = H / 2, ang = Math.atan2(S.y - cy, S.x - cx), rx = W / 2 - 40, ry = H / 2 - 50, t = Math.min(Math.abs(rx / Math.cos(ang)), Math.abs(ry / Math.sin(ang))); c.save(); c.translate(cx + Math.cos(ang) * t, cy + Math.sin(ang) * t); c.rotate(ang); c.fillStyle = "#FFD44A"; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -11); c.lineTo(-8, 11); c.closePath(); c.fill(); c.restore(); }
    }
    // power-up crates near you
    for (const k of this.picks) { if (k.kind === "coin") continue; const d = k.pos.distanceTo(p.pos); if (d > 700) continue; this.toScreen(k.pos, S); if (!S.on) continue; c.fillStyle = PICK_HEX[k.kind]; c.globalAlpha = 0.9; c.beginPath(); c.arc(S.x, S.y - 16, 4, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    // coin pop-ups
    c.font = `900 ${small ? 14 : 17}px system-ui, sans-serif`;
    for (const q of this.pops) { this.toScreen(v3.set(q.x, q.y, q.z), S); if (!S.on) continue; c.globalAlpha = Math.min(1, q.t * 2); c.lineWidth = 4; c.strokeStyle = "rgba(40,20,0,.6)"; c.strokeText(q.text, S.x, S.y); c.fillStyle = q.color; c.fillText(q.text, S.x, S.y); }
    c.globalAlpha = 1;
    if (!p.alive || this.mode === "stageEnd") return;
    // the sights where the guns meet, and the lock
    fwdOf(v1, p.yaw, p.pitch); this.toScreen(v2.copy(p.pos).addScaledVector(v1, 320), S);
    const aim = this.sightTarget(gunOf(this.opts.gun).range, 0.975);
    const sc = aim ? "#FF5A4A" : "rgba(255,255,255,.9)";
    c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 4; c.beginPath(); c.arc(S.x, S.y, 15, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = sc; c.lineWidth = 2; c.beginPath(); c.arc(S.x, S.y, 15, 0, Math.PI * 2); c.stroke();
    c.beginPath(); for (const a of [0, 1, 2, 3]) { const an = a * Math.PI / 2 + Math.PI / 4; c.moveTo(S.x + Math.cos(an) * 6, S.y + Math.sin(an) * 6); c.lineTo(S.x + Math.cos(an) * 11, S.y + Math.sin(an) * 11); } c.stroke();
    c.fillStyle = sc; c.beginPath(); c.arc(S.x, S.y, 2, 0, Math.PI * 2); c.fill();
    if (this.hitMark > 0) { c.strokeStyle = `rgba(255,255,255,${this.hitMark})`; c.lineWidth = 2.5; c.beginPath(); for (const a of [0, 1, 2, 3]) { const an = a * Math.PI / 2 + Math.PI / 4; c.moveTo(S.x + Math.cos(an) * 18, S.y + Math.sin(an) * 18); c.lineTo(S.x + Math.cos(an) * 26, S.y + Math.sin(an) * 26); } c.stroke(); }
    if (p.lock && p.lock.alive && this.rockets > 0) {
      this.toScreen(p.lock.pos, S);
      if (S.on) { const lk = p.lockT >= 0.6; c.strokeStyle = lk ? "#FF3A3A" : "rgba(255,240,160,.8)"; c.lineWidth = 2; const r = lk ? 18 : 26 - p.lockT * 10; c.strokeRect(S.x - r, S.y - r, r * 2, r * 2); if (lk) { c.fillStyle = "#FF3A3A"; c.font = `900 ${fs}px system-ui, sans-serif`; c.fillText("LOCK", S.x, S.y + r + 10); } }
    }
    // where a bomb would land, when there's something to bomb
    if (this.bombs > 0 && (this.rd.kind === "raid" || this.rd.kind === "convoy" || (this.boss && !this.boss.air))) {
      this.bombImpact(v2); this.toScreen(v2, S);
      if (S.on) { c.strokeStyle = "rgba(255,212,74,.9)"; c.lineWidth = 2; c.beginPath(); c.arc(S.x, S.y, 12, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(S.x - 18, S.y); c.lineTo(S.x - 8, S.y); c.moveTo(S.x + 8, S.y); c.lineTo(S.x + 18, S.y); c.stroke(); }
    }
    // the mouse aim point (desktop)
    if (this.mouse.on && !this.autopilot) { c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.5; c.beginPath(); c.arc(this.mouse.x, this.mouse.y, 6, 0, Math.PI * 2); c.stroke(); }
  }
  private isObjective(u: Unit) {
    const k = this.rd.kind;
    return k === "bombers" ? u.kind === "bomber" : k === "balloons" ? u.kind === "balloon" || u.kind === "blimp" : k === "raid" ? !u.air && !u.parent : k === "convoy" ? u.kind === "gunboat" || u.kind === "freighter" || u.kind === "destroyer" : k === "ace" ? u === this.ace : k === "boss" ? u.weak : u.plane;
  }

  // ---------------------------------------------------------------- the bot (card clips and tests): fly at the objective and shoot
  private botT = 0; private botTarget: Unit | null = null; private botFocus = 0; private botOut = 0;
  private autoFly(dt: number) {
    const p = this.p, W = this.world;
    this.botT -= dt; this.botFocus -= dt;
    // stuck circling something close behind: go for the objective for a while
    if (this.botTarget && this.botTarget.alive) { v2.copy(this.botTarget.pos).sub(p.pos); const dd = v2.length(); fwdOf(v3, p.yaw, p.pitch); if (dd < 90 && v2.dot(v3) / dd < 0.3) { this.botFocus = 5; this.botT = 0; } }
    if (this.botT <= 0 || !this.botTarget || !this.botTarget.alive) {
      this.botT = 2.5; let best: Unit | null = null, bd = 1e9;
      for (const u of this.units) { if (!u.alive || u.team === 0 || u.kind === "boss") continue; const obj = this.isObjective(u); const d = u.pos.distanceTo(p.pos) * (obj ? 0.5 : 1.4) * (u.you && this.botFocus <= 0 && u.pos.distanceTo(p.pos) < 280 ? 0.25 : 1) * (this.botFocus > 0 && !obj ? 4 : 1); if (d < bd) { bd = d; best = u; } }
      this.botTarget = best;
    }
    let tx = 0, ty = W.battleY, tz = 0;
    if (this.rings.length && this.ringI < this.rings.length) { const r = this.rings[this.ringI]; tx = r.pos.x; ty = r.pos.y; tz = r.pos.z; }
    else if (this.botTarget) {
      const t = this.botTarget, d = t.pos.distanceTo(p.pos), lt = d / 600;
      tx = t.pos.x + t.vel.x * lt; ty = t.pos.y + t.vel.y * lt + (t.air ? 0 : 140); tz = t.pos.z + t.vel.z * lt;
      if (!t.air) {
        const hd = Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
        fwdOf(v3, p.yaw, 0); const ahead = (t.pos.x - p.pos.x) * v3.x + (t.pos.z - p.pos.z) * v3.z;
        // a bombing or strafing run: in straight, out past the target, round and in again
        if (this.botOut > 0) { this.botOut -= dt; if (hd > 520) this.botOut = 0; tx = p.pos.x + v3.x * 300; tz = p.pos.z + v3.z * 300; ty = t.pos.y + 170; }
        else if (ahead < 40 && hd < 260) this.botOut = 6;
        else if (this.bombs > 0) { ty = t.pos.y + 150; this.bombImpact(v2); if (v2.distanceTo(t.pos) < RAD[t.kind] + 12) this.dropBomb(); }
        else ty = hd > 450 ? t.pos.y + 140 : t.pos.y + 10;
      } else if (t.parent) {
        // a boss's gun or engine: pass close by, then pull away from the hull and come round again
        if (this.botOut > 0) { this.botOut -= dt; fwdOf(v3, p.yaw, 0); tx = p.pos.x + v3.x * 300; tz = p.pos.z + v3.z * 300; ty = t.pos.y + 60; }
        else if (d < 85) this.botOut = 3;
      }
    }
    const dx = tx - p.pos.x, dy = ty - p.pos.y, dz = tz - p.pos.z, hd = Math.hypot(dx, dz) || 1;
    const dyaw = angDiff(Math.atan2(dx, dz), p.yaw);
    const floor = Math.max(W.floorAt(p.pos.x, p.pos.z), W.floorAt(p.pos.x + Math.sin(p.yaw) * 160, p.pos.z + Math.cos(p.yaw) * 160));
    let sy = clamp((Math.atan2(dy, hd) - p.pitch) * 2.5, -1, 1);
    if (p.pos.y < floor + 40) sy = 1;
    this.stick.x = clamp(-dyaw * 2.2, -1, 1); this.stick.y = sy;
    if (this.botTarget && this.botTarget.air && p.lockT >= 0.6 && Math.random() < dt * 0.5) this.fireRocket();
    if (Math.abs(dyaw) > 2.4 && p.flipCd <= 0 && Math.random() < dt) this.flip();
    // someone close on the tail: roll out of the line of fire
    if (p.dodgeCd <= 0 && Math.random() < dt * 2) for (const u of this.units) { if (u.you && u.alive && u.pos.distanceToSquared(p.pos) < 90000) { v2.copy(p.pos).sub(u.pos).normalize(); fwdOf(v3, u.yaw, u.pitch); if (v2.dot(v3) > 0.95) { this.roll(); break; } } }
  }

  // ---------------------------------------------------------------- the HUD
  private pushHud() {
    const rd = this.rd, p = this.p, kind = rd.kind;
    const st = this.standings();
    const noun = kind === "brawl" || kind === "squad" ? "takedowns" : kind === "bombers" ? "bombers down" : kind === "balloons" ? "balloons popped" : kind === "raid" ? "targets hit" : kind === "rings" ? "rings" : kind === "convoy" ? "ships sunk" : kind === "ace" ? "ace down" : "weak points";
    let weakLeft = 0, weakAll = 0;
    if (this.boss) for (const u of this.units) if (u.parent === this.boss && u.weak) { weakAll++; if (u.alive) weakLeft++; }
    const powers: Hud["powers"] = [];
    for (const id of POWERS) if (this.power[id] > 0) powers.push({ id, left: this.power[id], secs: POWER_SECS[id] });
    const prog = kind === "boss" ? (weakAll ? 1 - weakLeft / weakAll : 0) : clamp(this.roundKills / Math.max(1, this.goalN), 0, 1);
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, round: this.roundI + 1, rounds: this.plan.rounds.length, kind, title: rd.title, prog,
      progText: kind === "boss" ? `${weakAll - weakLeft} / ${weakAll} ${noun}` : kind === "ace" ? (this.ace && this.ace.alive ? `${this.plan.ace}` : "Ace down!") : `${Math.min(this.roundKills, this.goalN)} / ${this.goalN} ${noun}`,
      hp: Math.max(0, p.hp), maxHp: p.max, turbo: this.power.turbo > 0 ? 1 : p.turbo, lives: this.lives, coins: this.coins,
      rockets: this.rockets, rocketCap: rocketCap(this.opts.upgrades.rockets), bombs: this.bombs, bombCap: bombCap(this.opts.upgrades.bombs),
      rocket: this.opts.rocket, bomb: this.opts.bomb, gun: this.opts.gun, powers,
      boss: this.boss && (this.boss.alive || this.boss.dying > 0) ? { name: this.plan.boss.name, hp: weakAll ? weakLeft / weakAll : 0 } : null,
      ace: this.ace && this.ace.alive ? { name: this.plan.ace, hp: clamp(this.ace.hp / this.ace.max, 0, 1) } : null,
      standings: st ? st.list.slice(0, 5).concat(st.place > 5 ? [st.list[st.place - 1]] : []) : null, place: st?.place ?? 0, field: st?.field ?? 0,
      mode: this.mode, remix: this.plan.remix, flip: p.flipCd / 3.5, roll: p.dodgeCd / 2.6, lock: p.lock ? p.lockT : 0, kills: this.kills, power: this.pow,
    });
  }

  // ---------------------------------------------------------------- input
  setStick(x: number, y: number) { this.stick.x = x; this.stick.y = y; }
  setTurbo(on: boolean) { this.turboKey = on; if (on && this.mode === "play" && this.p.turbo > 0.1) sfx("turbo", { gain: 0.4 }); }
  setFire(on: boolean) { this.fireKey = on; }
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    const overUi = (e.target as HTMLElement | null)?.closest?.("button, a, input, .sb-ui, .sb-sheet, .sb-tut") != null;
    if (e.type === "pointermove") { this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top; this.mouse.on = inside && !overUi && this.mode === "play"; }
    if (e.type === "pointerdown" && inside && !overUi && this.mode === "play") { if (e.button === 2) this.fireRocket(); else if (e.button === 0) this.mouse.fire = true; }
    if (e.type === "pointerup") this.mouse.fire = false;
  };
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (c === "Space") this.fireKey = down;
    if (c === "ShiftLeft" || c === "ShiftRight") this.setTurbo(down);
    if (down && !this.keys.has(c)) {
      if (c === "KeyE") this.fireRocket();
      if (c === "KeyQ" || c === "KeyB") this.dropBomb();
      if (c === "KeyR") this.flip();
      if (c === "KeyC") this.roll();
    }
    if (down) this.keys.add(c); else this.keys.delete(c);
    if (this.keys.size) this.mouse.on = false;
  };

  // ---------------------------------------------------------------- size, teardown
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.dpr = Math.min(2, pixelRatioFor(this.quality) * 1.15);
    this.overlay.width = Math.round(this.w * this.dpr); this.overlay.height = Math.round(this.h * this.dpr);
    this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.fov);
  }
  setLoadout(o: Pick<GameOptions, "gun" | "rocket" | "bomb" | "upgrades">) { Object.assign(this.opts, o); }
  dispose() {
    this.stop(); this.engine.stop();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("pointermove", this.onPointer); window.removeEventListener("pointerdown", this.onPointer); window.removeEventListener("pointerup", this.onPointer);
    this.renderer.domElement.removeEventListener("contextmenu", this.noMenu);
    this.gov.dispose();
    for (const k of Object.values(this.kits)) k.dispose();
    for (const f of Object.values(this.frames)) f?.geo.dispose();
    this.tracer.geometry.dispose(); this.tracer.dispose(); this.arcs.geometry.dispose();
    this.plane.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.planeMat.dispose(); this.liveMat.dispose();
    this.world?.dispose(); this.fx.dispose(); this.glow.dispose(); this.blasts.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __brawl?: Game }).__brawl;
  }
}
const POD_PROP = [{ x: 0, y: 0, z: 5.0, r: 3.2 }];
const PICK_HEX: Record<PickKind, string> = { coin: "#FFC930", life: "#FF4A6A", repair: "#4AE07A", rockets: "#FF9A3A", bombs: "#8ACB4A", rapid: "#FFE04A", fire: "#FF6A2A", shield: "#5AB8FF", turbo: "#4AF0E0", magnet: "#FF5A8A", wingmen: "#B88AFF" };
/** the shortest distance from point c to the segment (x0,y0,z0)-(x1,y1,z1) */
function segDist(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Vector3) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l2 = dx * dx + dy * dy + dz * dz;
  let t = l2 > 0 ? ((c.x - x0) * dx + (c.y - y0) * dy + (c.z - z0) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = x0 + dx * t - c.x, ey = y0 + dy * t - c.y, ez = z0 + dz * t - c.z;
  return Math.sqrt(ex * ex + ey * ey + ez * ez);
}
/** pickups glow a little */
function glowMat(k: PickKind, base: THREE.MeshStandardMaterial) {
  const m = base.clone(); m.emissive = new THREE.Color(k === "coin" ? 0x6a4a00 : k === "life" ? 0x5a0a1a : 0x1a3a5a); m.emissiveIntensity = 1; m.metalness = 0.45; m.roughness = 0.3;
  return m;
}
