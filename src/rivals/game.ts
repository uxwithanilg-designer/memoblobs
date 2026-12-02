// Blockshot Rivals — the 3D game, in first person. You are one agent in a League arena: move (stick / WASD), sprint,
// slide, jump (and launch off jump pads onto the rooftops), look and aim (drag / mouse), shoot (hold FIRE / click — on
// phones the sights pull onto a rival), aim down the sights (scopes zoom right in), reload, slash with your blade, throw
// grenades and fire your agent's power, while you play each round of the night: Free-for-All, Team Deathmatch, Gun Game,
// King of the Hill, Domination, Capture the Flag, Bomb Strike, Elimination, Bounty Hunt, VIP Escort, Blades Only, Sniper
// Showdown and the Champion Duel (rules in modes.ts, the rivals in bots.ts). Your arms and gun are drawn in their own
// little scene over the world (bob, sway, recoil, reload, swap, blade and throw animations, muzzle flash, brass). The
// camera leaves your eyes for cinematic shots: the fly-in over the arena and the crowd, the lineup of the rival crew,
// the crane over each round's objective, the champion's entrance, the kill cam when you're knocked out, a slow-motion
// orbit on the last kill of a round, and the podium when the night is won. Rounds chain into the night, the night
// clears and the next one starts by itself. Everything is drawn instanced and nothing is allocated per frame.
import * as THREE from "three";
import { antialiasFor, autoQuality, FrameGovernor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { ArenaField, HEAD, STEP } from "./arena";
import { Bots, type Bot, type BotCtx, type Body } from "./bots";
import { Match, BLUE, RED, GOLD, type Me, type MatchHost, type MatchEvent } from "./modes";
import { Fx } from "./fx";
import { Vox } from "./vox";
import { Blobs, RigBatch, newPose, poseAim, poseDance, poseDie, poseJump, poseReset, poseRun, poseSlide } from "./rig";
import { bladeGeo, fighterParts, fpArmGeo, gunGeo, MUZZLE_Z, SIGHT_Y } from "./models";
import { crateModel, chuteModel, droneModel, healthModel, projModel, type Model, type ProjKey } from "./objs";
import { stagePlan, KIND_LABEL, type Round, type RoundKind, type StagePlan } from "./stages";
import { AGENTS, BLADES, GUNS, NADES, POWERS, POWER_GUNS, POWER_TIME, agentOf, statsFor, type AgentId, type BladeId, type Gun, type GunId, type Levels, type NadeId, type PowerId, type Stats } from "./gear";
import { CREWS, ROOKIES, champLook, crewLook, rookieLook, type CrewId } from "./crews";
import { Ambience, ear, sfx, sfxAt, type RivalsSfx } from "./sound";
import { angleTo, clamp, damp, lerp, makeRng } from "./util";

export type Mode = "attract" | "intro" | "play" | "end" | "clear";
export interface Hud {
  mode: Mode; stage: number; title: string; arena: string; accent: string; crew: string;
  round: number; rounds: number; roundName: string; goal: string; kind: RoundKind;
  us: number; them: number; target: number; mine: string; theirs: string; line: string; prog: number; carry: string; plant: number; zones: number[];
  hp: number; maxHp: number; shield: number; streak: number; kills: number; deaths: number; coins: number;
  slot: number; slots: { name: string; color: string }[]; power: { name: string; color: string; t: number } | null; blade: string;
  ammo: { mag: number; max: number; reload: number } | null;
  nade: { id: NadeId; icon: string; name: string; ready: number }; ability: { name: string; icon: string; ready: number; active: boolean };
  champ: { name: string; hp: number } | null; vip: number;
  aimOn: boolean; scope: boolean; ads: boolean; alive: boolean; respawn: number; spectate: string; countdown: number; flash: number; sliding: boolean;
  /** a cinematic shot is on (the HUD steps aside) */
  cine: string;
}
export type GameEvent =
  | { k: "intro"; n: number; title: string; target: string; brief: string; arena: string; crew: string; concept: string; resume: boolean; next: boolean }
  | { k: "go" } | { k: "round"; i: number; of: number; name: string; goal: string; kind: RoundKind; label: string }
  | { k: "roundWin"; i: number; of: number; name: string } | { k: "roundLose"; name: string; by: string }
  | { k: "clear"; n: number; title: string; kills: number; coins: number; wins: number; champ: boolean; heads: number }
  | { k: "down"; by: string; crew: string; color: string } | { k: "respawn" }
  | { k: "feed"; a: string; ac: string; b: string; bc: string; w: string; head: boolean; extra: string }
  | { k: "elim"; name: string; head: boolean; pts: number } | { k: "streak"; n: number; label: string }
  | { k: "champ"; name: string; title: string; crew: string } | { k: "power"; name: string } | { k: "ability"; name: string } | { k: "ready" }
  | { k: "toast"; text: string; color: string } | { k: "banner"; big: string; sub: string; color: string; kick?: string }
  | { k: "progress"; stage: number; round: number; us: number; them: number; extra: number } | { k: "reload" } | { k: "heal"; hp: number };
export interface GameOpts {
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void;
  agent: AgentId; levels: Levels; primary: GunId; secondary: GunId; blade: BladeId; nade: NadeId; nades: NadeId[];
  autoFire: boolean; sens: number; cine: boolean; coins: number; touch: boolean;
}

type ProjKind = ProjKey | "airbomb";
interface Proj { alive: boolean; kind: ProjKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; dmg: number; splash: number; by: Body | null; team: number; bounced: number; stuck: Body | null; sx: number; sy: number; sz: number }
interface Cloud { alive: boolean; x: number; z: number; r: number; t: number; life: number; kind: "smoke" | "fire" }
interface Num { alive: boolean; x: number; y: number; z: number; text: string; color: string; t: number; big: boolean }
interface Drop { alive: boolean; x: number; y: number; z: number; vy: number; gun: GunId; t: number; landed: boolean }
interface Cine { kind: "intro" | "round" | "kill" | "final" | "champ" | "end" | "clear"; t: number; dur: number; x: number; y: number; z: number; a: number; who: Body | null; win: boolean }

const EYE = 1.62;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _o = new THREE.Object3D();
const _hit = { b: null as Bot | null, t: 0, head: false };
const _pose = newPose();
const _targets: { x: number; z: number; c: string; label: string }[] = [];
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3();
const _sp = { x: 0, z: 0 };
const _c1 = new THREE.Color();
const PROJ_KEYS: ProjKey[] = ["arrow", "rocket", "paint", "star", "frag", "flash", "smoke", "sticky", "shock", "lava", "popper"];

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(70, 1, 0.08, 2000);
  readonly q: Quality; readonly phone = isPhone();
  private gov: FrameGovernor; private overlay: HTMLCanvasElement; private octx: CanvasRenderingContext2D;
  private w = 1; private h = 1; private raf = 0; private running = false; private last = 0;
  private mats: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial };
  private shadows: boolean;
  field: ArenaField | null = null; readonly bots: Bots; readonly match: Match; readonly fx: Fx; private blobs: Blobs;
  private amb = new Ambience();
  private onHud: (h: Hud) => void; private onEvent: (e: GameEvent) => void;
  // you
  agentId: AgentId; private stats: Stats; private levels: Levels; private heroBatch: RigBatch | null = null;
  me: Me & { vy: number; ground: boolean; yaw: number; inv: number; run: number; ph: number; land: number; recoil: number; slideT: number; slideCd: number; padT: number; lastHit: number; deadT: number; spec: Bot | null; jet: number; down: boolean };
  private tpGun: THREE.Mesh; private gunGeos = new Map<string, THREE.BufferGeometry>();
  // the first-person view
  private vmScene = new THREE.Scene(); private vmCam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
  private vmRoot = new THREE.Group(); private vmGun: THREE.Mesh; private vmGun2: THREE.Mesh; private vmArmR: THREE.Mesh; private vmArmL: THREE.Mesh; private vmBlade: THREE.Mesh; private vmFlash: THREE.Mesh; private vmFlash2: THREE.Mesh;
  private vmHemi: THREE.HemisphereLight; private vmSun: THREE.DirectionalLight;
  private bob = 0; private swayX = 0; private swayY = 0; private kickZ = 0; private kickR = 0; private punch = 0; private flashT = 0; private adsK = 0; private swapT = 0; private sprintK = 0; private lookDX = 0; private lookDY = 0;
  private muzzle = new THREE.Vector3();
  // the camera
  yaw = Math.PI; pitch = 0; private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private shake = 0; private fovKick = 0; private camSnap = true;
  // input
  private move = { x: 0, y: 0 }; private fireHeld = false; private aimHeld = false; private sprint = false; private jumpQ = false; private slideQ = false;
  autoFire: boolean; sens: number; cineOn: boolean; private touch: boolean;
  // weapons
  primary: GunId; secondary: GunId; blade: BladeId; slot = 0; power: { id: GunId; t: number } | null = null; private shotT = 0; private spin = 0; private firing = false; private burstLeft = 0;
  private ammo = [0, 0]; private reloadT = 0; private reloadDur = 1; private slashT = 0; private slashCd = 0; private throwT = 0;
  nade: NadeId; nades: NadeId[]; private nadeCd: Record<NadeId, number> = { frag: 0, flash: 0, smoke: 0, sticky: 0, shock: 0, lava: 0 };
  private abilityCd = 0; private overdrive = 0; private bubble = 0; private scanT = 0; private cloakT = 0; private drone = { t: 0, x: 0, y: 0, z: 0, cd: 0 }; private strikes: { t: number; x: number; z: number }[] = [];
  private aimB: Bot | null = null; private aimPt = new THREE.Vector3(); private aimOn = false; private hitMark = 0; private hitHead = false; private killMark = 0;
  private hurtDir = 0; private hurtT = 0; private flashed = 0;
  // the night
  plan: StagePlan; stage = 1; mode: Mode = "attract"; private modeT = 0; private t = 0; private tScale = 1; private slowT = 0;
  roundI = 0; private round: Round | null = null; private countdown = 0; private endT = 0; private roundWins = 0;
  private stageKills = 0; private stageCoins = 0; private stageHeads = 0; private champDone = false;
  coins: number; private multiT = 0; private multi = 0; private firstBlood = false;
  private cine: Cine | null = null; private resume: { us: number; them: number; extra: number } | null = null;
  private hudT = 0; private progT = 0; private spotT = 0; private dropT = 40;
  private rng = makeRng(1);
  // pools
  private projs: Proj[] = []; private clouds: Cloud[] = []; private nums: Num[] = []; private drops: Drop[] = []; private heals: { x: number; z: number; t: number }[] = [];
  private projMesh = new Map<ProjKey, { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh }>(); private projCount = new Map<ProjKey, number>();
  private crateMesh: THREE.Group; private chuteMesh: THREE.Group; private healMesh: { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh }; private droneMesh: THREE.Group; private bubbleMesh: THREE.Mesh;
  private spotted = new Map<number, number>();
  private ctx: BotCtx; private host: MatchHost;
  /** a fixed camera for the key art: [x, y, z, look-at x, y, z] (null in play) */
  photoCam: number[] | null = null;
  /** play by itself (the menu backdrop, the clip recorder and the tests) */
  bot = false;
  /** a test switch: the bot can be hurt */
  botMortal = false;
  /** show the agent from behind instead of first person (key art) */
  thirdPerson = false;

  constructor(host: HTMLElement, o: GameOpts) {
    this.q = (window as unknown as { __rivalsQ?: Quality }).__rivalsQ ?? autoQuality();
    this.onHud = o.onHud; this.onEvent = o.onEvent;
    this.agentId = o.agent; this.levels = o.levels; this.stats = statsFor(o.agent, o.levels);
    this.primary = o.primary; this.secondary = o.secondary; this.blade = o.blade; this.nade = o.nade; this.nades = [...o.nades];
    this.autoFire = o.autoFire; this.sens = o.sens; this.cineOn = o.cine; this.coins = o.coins; this.touch = o.touch;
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
    this.blobs = new Blobs(80); this.scene.add(this.blobs.mesh);
    this.bots = new Bots(this.scene, this.mats.lit, this.shadows && this.q === "high");
    this.match = new Match(this.scene, this.mats);
    this.me = { id: 0, x: 0, y: 0, z: 36, vx: 0, vz: 0, team: 0, alive: true, invis: 0, kills: 0, level: 0, ggK: 0, flag: -1, hp: 200, maxHp: 200, deaths: 0, heads: 0, streak: 0,
      vy: 0, ground: true, yaw: Math.PI, inv: 0, run: 0, ph: 0, land: 0, recoil: 0, slideT: 0, slideCd: 0, padT: 0, lastHit: -99, deadT: 0, spec: null, jet: 0, down: false };
    this.tpGun = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.tpGun.matrixAutoUpdate = false; this.tpGun.frustumCulled = false; this.tpGun.castShadow = this.shadows;
    this.scene.add(this.tpGun);
    // the first-person rig
    this.vmHemi = new THREE.HemisphereLight("#ffffff", "#444444", 1.6); this.vmSun = new THREE.DirectionalLight("#ffffff", 2.2); this.vmSun.position.set(0.5, 1, 0.6);
    this.vmScene.add(this.vmHemi, this.vmSun, this.vmRoot);
    this.vmGun = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.vmGun2 = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit);
    this.vmArmR = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit); this.vmArmL = new THREE.Mesh(new THREE.BufferGeometry(), this.mats.lit);
    this.vmBlade = new THREE.Mesh(bladeGeo(this.blade), this.mats.lit);
    const fv = new Vox(); fv.box(-0.11, -0.012, -0.02, 0.11, 0.012, 0.02, "#FFFFFF", { ao: 0 }); fv.box(-0.012, -0.11, -0.02, 0.012, 0.11, 0.02, "#FFFFFF", { ao: 0 }); fv.rotated(0, 0, 0, 0, 0, 0.785, () => { fv.box(-0.07, -0.01, -0.02, 0.07, 0.01, 0.02, "#FFFFFF", { ao: 0 }); fv.box(-0.01, -0.07, -0.02, 0.01, 0.07, 0.02, "#FFFFFF", { ao: 0 }); }); fv.box(-0.035, -0.035, -0.08, 0.035, 0.035, 0.04, "#FFFFFF", { ao: 0 });
    const flashG = fv.geometry();
    this.vmFlash = new THREE.Mesh(flashG, new THREE.MeshBasicMaterial({ color: "#FFE8A0", toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.vmFlash2 = new THREE.Mesh(flashG, this.vmFlash.material);
    for (const m of [this.vmGun, this.vmGun2, this.vmArmR, this.vmArmL, this.vmBlade, this.vmFlash, this.vmFlash2]) { m.frustumCulled = false; m.matrixAutoUpdate = false; this.vmRoot.add(m); }
    // pools and their models
    for (let i = 0; i < 90; i++) this.projs.push({ alive: false, kind: "frag", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, dmg: 0, splash: 0, by: null, team: 0, bounced: 0, stuck: null, sx: 0, sy: 0, sz: 0 });
    for (let i = 0; i < 10; i++) this.clouds.push({ alive: false, x: 0, z: 0, r: 0, t: 0, life: 0, kind: "smoke" });
    for (let i = 0; i < 40; i++) this.nums.push({ alive: false, x: 0, y: 0, z: 0, text: "", color: "#fff", t: 0, big: false });
    for (let i = 0; i < 3; i++) this.drops.push({ alive: false, x: 0, y: 0, z: 0, vy: 0, gun: "minigun", t: 0, landed: false });
    const inst = (m: Model, cap: number) => { const lit = new THREE.InstancedMesh(m.lit, this.mats.lit, cap), glow = new THREE.InstancedMesh(m.glow, this.mats.glow, cap); for (const x of [lit, glow]) { x.frustumCulled = false; x.count = 0; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(x); } return { lit, glow }; };
    for (const k of PROJ_KEYS) this.projMesh.set(k, inst(projModel(k), 30));
    this.healMesh = inst(healthModel(), 8);
    const grp = (m: Model) => { const g = new THREE.Group(); g.add(new THREE.Mesh(m.lit, this.mats.lit), new THREE.Mesh(m.glow, this.mats.glow)); g.visible = false; this.scene.add(g); return g; };
    this.crateMesh = grp(crateModel("#FFD23F")); this.chuteMesh = grp(chuteModel()); this.droneMesh = grp(droneModel());
    this.bubbleMesh = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 12), new THREE.MeshBasicMaterial({ color: "#3AF0FF", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.bubbleMesh.visible = false; this.scene.add(this.bubbleMesh);
    this.camera.rotation.order = "YXZ";
    this.plan = stagePlan(1);
    this.setAgent(this.agentId);
    this.refill();
    this.ctx = {
      field: null as unknown as ArenaField, fx: this.fx, now: 0, d: 0, only: null, ffa: false, bighead: false, me: this.me,
      goal: (b, out) => this.match.goal(b, out, this.host),
      damage: (v, dmg, by, head, how) => this.damageBody(v, dmg, by, head, how),
      launch: (by, kind, x, y, z, tx, ty, tz, dmg) => this.botLaunch(by, kind, x, y, z, tx, ty, tz, dmg),
      smokeAt: (x, z) => this.smokeAt(x, z),
      respawns: true, spawnFor: (b, out) => this.spawnPoint(b.team, out), slow: 1,
    };
    this.host = {
      field: null as unknown as ArenaField, fx: this.fx, bots: this.bots, me: this.me, now: 0, plan: this.plan,
      event: (e) => this.matchEvent(e), resetSub: () => this.resetSub(), setVip: () => this.makeVip(),
    };
    (window as unknown as { __rivals?: Game; __rivalsPlan?: typeof stagePlan }).__rivals = this;
    (window as unknown as { __rivalsPlan?: typeof stagePlan }).__rivalsPlan = stagePlan;
  }

  private syncCtx() {
    const c = this.ctx, h = this.host, r = this.round;
    if (this.field) { c.field = this.field; h.field = this.field; }
    c.now = this.t; h.now = this.t; h.plan = this.plan; c.d = this.plan.d;
    c.only = r?.only ?? null; c.ffa = this.match.ffa; c.bighead = this.plan.mods.includes("bighead");
    c.respawns = this.match.respawns;
    c.slow = this.mode === "attract" ? 1 : this.countdown > 0 ? 0 : 1;
    this.me.invis = this.cloakT > 0 || !this.me.alive || this.mode === "attract" ? 1 : 0;
  }

  // ---------------------------------------------------------------- setup
  setAgent(id: AgentId) {
    this.agentId = id; this.stats = statsFor(id, this.levels);
    const k = this.me.hp / Math.max(1, this.me.maxHp);
    this.me.maxHp = this.stats.hp; this.me.hp = Math.round(this.stats.hp * (this.mode === "play" ? k : 1));
    this.heroBatch?.dispose();
    const look = agentOf(id).look;
    this.heroBatch = new RigBatch(fighterParts(look), 1, this.mats.lit, this.shadows); this.heroBatch.addTo(this.scene);
    this.vmArmR.geometry.dispose(); this.vmArmL.geometry.dispose();
    this.vmArmR.geometry = fpArmGeo(look, 1); this.vmArmL.geometry = fpArmGeo(look, -1);
    this.abilityCd = Math.min(this.abilityCd, 4);
  }
  setLevels(l: Levels) { this.levels = l; this.stats = statsFor(this.agentId, l); this.me.maxHp = this.stats.hp; this.me.hp = Math.min(this.me.hp, this.me.maxHp); }
  setLoadout(primary: GunId, secondary: GunId, blade: BladeId) { this.primary = primary; this.secondary = secondary; if (blade !== this.blade) { this.blade = blade; this.vmBlade.geometry.dispose(); this.vmBlade.geometry = bladeGeo(blade); } if (this.slot < 2) this.slot = 0; this.refill(); }
  setNades(list: NadeId[], sel: NadeId) { this.nades = [...list]; this.nade = list.includes(sel) ? sel : list[0]; }
  setCoins(n: number) { this.coins = n; }
  private refill() { this.ammo[0] = GUNS[this.gunIn(0)].mag; this.ammo[1] = GUNS[this.gunIn(1)].mag; this.reloadT = 0; }
  /** the gun in a slot (special rounds swap your loadout) */
  private gunIn(slot: number): GunId {
    const r = this.round;
    if (r?.kind === "gungame") return Match.ladder(this.me.level);
    if (r?.only === "snipers") return slot === 0 ? (this.primary === "dmr" ? "dmr" : "bolt") : "dmr";
    return slot === 0 ? this.primary : this.secondary;
  }
  private bladeOnly() { const r = this.round; return r?.only === "blades" || (r?.kind === "gungame" && this.me.level >= r.target); }
  private gun(): Gun { return this.power && this.slot === 2 ? GUNS[this.power.id] : GUNS[this.gunIn(Math.min(1, this.slot))]; }
  private gunGeo(id: GunId) { let g = this.gunGeos.get(id); if (!g) { g = gunGeo(id, GUNS[id].color); this.gunGeos.set(id, g); } return g; }

  /** load a match night: "attract" for the menu backdrop, "intro" to play it (optionally resuming a round) */
  load(n: number, mode: "attract" | "intro", o: { round?: number; us?: number; them?: number; extra?: number; next?: boolean } = {}) {
    this.stage = n; this.plan = stagePlan(n);
    const plan = this.plan;
    this.bots.clear(); this.match.clear(); this.fx.clear();
    this.field?.dispose();
    for (const p of this.projs) p.alive = false; for (const c of this.clouds) c.alive = false; for (const p of this.nums) p.alive = false; for (const d of this.drops) d.alive = false;
    this.field = new ArenaField(this.scene, plan, this.q, this.shadows, this.phone, this.mats);
    this.heals = this.field.heals.map((h) => ({ x: h.x, z: h.z, t: 0 }));
    this.syncCtx();
    this.amb.set(this.field.w.ambient);
    const L = this.field.look;
    this.vmHemi.color.set(L.light); this.vmHemi.intensity = L.hemiI * 1.05; this.vmSun.color.set(L.light); this.vmSun.intensity = L.lightI * 0.85;
    this.rng = makeRng(plan.seed ^ 0x1234567);
    this.power = null; this.slot = 0; this.overdrive = 0; this.bubble = 0; this.scanT = 0; this.cloakT = 0; this.drone.t = 0; this.strikes.length = 0; this.abilityCd = 3; this.flashed = 0;
    this.stageKills = 0; this.stageCoins = 0; this.stageHeads = 0; this.roundWins = 0; this.champDone = false; this.firstBlood = false;
    this.roundI = Math.min(o.round ?? 0, plan.rounds.length - 1);
    this.resume = o.us !== undefined ? { us: o.us ?? 0, them: o.them ?? 0, extra: o.extra ?? 0 } : null;
    this.mode = mode; this.modeT = 0; this.tScale = 1; this.slowT = 0; this.countdown = 0;
    if (mode === "attract") { this.cine = null; this.bot = false; this.setupRound(0, true); return; }
    this.bot = false;
    this.setupRound(this.roundI, false);
    this.cine = { kind: "intro", t: 0, dur: this.cineOn ? 7.2 : 2.6, x: 0, y: 0, z: 0, a: 0, who: null, win: false };
    if (this.cineOn) this.lineUp();
    this.field.venue.cheer(1, 4);
    sfx("stageStart", { delay: 0.3 }); sfx("cheerBig", { delay: 1.2, gain: 0.7 });
    const crew = CREWS[plan.crew];
    this.onEvent({ k: "intro", n, title: plan.title, target: plan.target, brief: plan.brief, arena: this.field.w.name, crew: crew.name, concept: plan.concept, resume: this.roundI > 0 || !!this.resume, next: !!o.next });
  }
  /** the intro's lineup: the rivals stand in a row at their end of the arena, facing the camera */
  private lineUp() {
    const rivals = this.bots.list.filter((b) => b.team !== 0 && !b.perch);
    const n = rivals.length, F = this.field!;
    rivals.forEach((b, i) => { b.x = n > 1 ? -11 + (i * 22) / (n - 1) : 0; b.z = -36.4 + (i % 2) * 0.5; b.y = F.floorAt(b.x, b.z, 2); b.yaw = b.aimYaw = 0; b.vx = b.vz = 0; b.target = null; b.lostT = 99; });
  }
  skipIntro() { if (this.cine?.kind === "intro" || this.cine?.kind === "champ") this.cine.t = this.cine.dur; }

  /** put the fighters of a round on the field */
  private setupRound(i: number, attract: boolean) {
    const plan = this.plan, r = plan.rounds[i], F = this.field!;
    this.roundI = i; this.round = r;
    this.bots.clear();
    const res = this.resume; this.resume = null;
    this.match.setup(r, plan, F, res?.us ?? 0, res?.them ?? 0, res?.extra ?? 0);
    const me = this.me;
    me.kills = r.kind === "ffa" || r.kind === "blades" || r.kind === "snipers" ? res?.us ?? 0 : 0; me.level = r.kind === "gungame" ? res?.us ?? 0 : 0; me.ggK = 0; me.flag = -1; me.streak = 0;
    const skill = attract ? 0.45 : plan.skill, hp = Math.round(200 * plan.hpK), solo = this.match.ffa;
    const pickGun = (crewGuns: GunId[], k: number): GunId => {
      if (r.only === "snipers") return k % 3 === 0 ? "dmr" : "bolt";
      if (r.kind === "gungame") return Match.ladder(0);
      const pool = crewGuns.length ? crewGuns : plan.guns;
      return pool[k % pool.length];
    };
    if (solo) {
      for (let k = 0; k < r.foes; k++) {
        const cid: CrewId = r.crews[k % r.crews.length], c = CREWS[cid], v = k % 2;
        this.spawnPoint(-1, _sp);
        const b = this.bots.add({ name: c.names[(k * 3 + i) % c.names.length], tag: c.tag, color: c.color, team: 2 + k, look: crewLook(c, v), lookKey: `${cid}:${v}`, gun: pickGun(c.guns.filter((g) => plan.guns.includes(g)), k), blade: r.only === "blades" ? (["katana", "axe", "karambit", "scythe"] as BladeId[])[k % 4] : "karambit", skill: skill * (0.85 + (k % 3) * 0.08), hp, dmgK: plan.dmgK, x: _sp.x, z: _sp.z });
        b.respawn = 3; b.spawnT = 0.5;
      }
    } else {
      const mates = attract ? 5 : r.team - 1;
      for (let k = 0; k < mates; k++) {
        const v = k % 2, x = -14 + (k % 4) * 9.3, z = 36 + (k < 4 ? -1.8 : 1.8);
        const b = this.bots.add({ name: ROOKIES.names[(k + this.stage) % ROOKIES.names.length], tag: "YOU", color: BLUE, team: 0, look: rookieLook(v), lookKey: `rookie:${v}`, gun: pickGun(["ar", "zip", "burst", "kilo", "boom"], k + 1), blade: "karambit", skill: skill * 0.86, hp: Math.round(200 * (1 + plan.d * 0.35)), dmgK: 1 + plan.d * 0.3, x, z });
        b.respawn = 4;
      }
      const c = CREWS[plan.crew];
      for (let k = 0; k < (attract ? 6 : r.foes); k++) {
        const v = k % 2, x = -14 + (k % 4) * 9.3, z = -36 + (k < 4 ? 1.8 : -1.8);
        const b = this.bots.add({ name: c.names[(k + i * 2) % c.names.length], tag: c.tag, color: c.color, team: 1, look: crewLook(c, v), lookKey: `${plan.crew}:${v}`, gun: pickGun(c.guns.filter((g) => plan.guns.includes(g)), k), blade: "karambit", skill, hp, dmgK: plan.dmgK, x, z });
        b.respawn = 4.5 - plan.d * 1.5;
        // a sniper on a rooftop now and then
        if (!attract && F.perches.length && (r.kind === "tdm" || r.kind === "dom" || r.kind === "koth" || r.kind === "hunt") && k === r.foes - 1 && this.rng() < 0.6) {
          const P = F.perches.filter((p) => (p.z0 + p.z1) / 2 < 0); const p = P[Math.floor(this.rng() * P.length)];
          if (p) { b.perch = p; b.x = (p.x0 + p.x1) / 2; b.z = (p.z0 + p.z1) / 2; b.y = p.y; b.gun = "bolt"; b.mag = 5; }
        }
      }
      if (r.kind === "champion" && !attract) {
        const ch = c.champ;
        const b = this.bots.add({ name: ch.name, tag: c.tag, color: GOLD, team: 1, look: champLook(c), lookKey: `${plan.crew}:champ`, gun: ch.gun, blade: "katana", skill: Math.min(0.96, skill + 0.1), hp: Math.round(hp * (26 + plan.d * 34)), dmgK: plan.dmgK * (0.5 + plan.d * 0.3), x: 0, z: -34, champ: ch.kit, s: ch.kit === "titan" ? 1.5 : 1.15, armor: 0.4 });
        b.respawn = 9999; this.match.champ = b;
      }
    }
    // you
    this.spawnPoint(0, _sp);
    Object.assign(me, { x: _sp.x, y: 0, z: _sp.z, vy: 0, vx: 0, vz: 0, hp: this.stats.hp, maxHp: this.stats.hp, ground: true, inv: 0, alive: !attract, down: false, slideT: 0, padT: 0, deadT: 0, spec: null, jet: 0 });
    this.yaw = solo ? Math.atan2(-me.x, -me.z) : Math.PI; this.pitch = -0.02; this.camSnap = true; me.yaw = this.yaw;
    if (r.kind !== "gungame" && r.only !== "snipers") this.slot = 0;
    this.refill(); this.dropT = 35 + this.rng() * 20;
    for (const h of this.heals) h.t = 0;
    this.syncCtx();
  }
  private beginRound() {
    const r = this.round!;
    this.mode = "play"; this.modeT = 0; this.camSnap = true;
    this.countdown = 3.2;
    this.onEvent({ k: "round", i: this.roundI, of: this.plan.rounds.length, name: r.name, goal: r.goal, kind: r.kind, label: KIND_LABEL[r.kind] });
    sfx("countdown"); this.field?.venue.cheer(0.6, 2);
    if (r.kind === "champion" && this.match.champ) {
      const c = CREWS[this.plan.crew];
      this.cine = { kind: "champ", t: 0, dur: this.cineOn ? 4.2 : 1.4, x: this.match.champ.x, y: 0, z: this.match.champ.z, a: 0, who: this.match.champ, win: false };
      sfx("champIntro"); this.field?.venue.cheer(1, 5);
      this.onEvent({ k: "champ", name: c.champ.name, title: c.champ.title, crew: c.name });
      this.countdown = 0.01;
    } else if (this.cineOn && this.roundI > 0) {
      _targets.length = 0; this.match.targets(_targets, this.me);
      const tg = _targets[0];
      this.cine = { kind: "round", t: 0, dur: 2.4, x: tg ? tg.x : 0, y: 0, z: tg ? tg.z : 0, a: this.yaw, who: null, win: false };
    }
    this.saveProgress();
  }
  private saveProgress() {
    if (this.mode !== "play" || !this.round) return;
    const m = this.match;
    this.onEvent({ k: "progress", stage: this.stage, round: this.roundI, us: this.round.kind === "ffa" || this.round.kind === "blades" || this.round.kind === "snipers" ? this.me.kills : this.round.kind === "gungame" ? this.me.level : this.round.kind === "koth" || this.round.kind === "dom" ? Math.floor(m.usHold) : m.us, them: this.round.kind === "koth" || this.round.kind === "dom" ? Math.floor(m.themHold) : m.them, extra: m.sub });
  }
  progress() { const m = this.match, k = this.round?.kind; return { stage: this.stage, round: this.roundI, us: k === "ffa" || k === "blades" || k === "snipers" ? this.me.kills : k === "gungame" ? this.me.level : k === "koth" || k === "dom" ? Math.floor(m.usHold) : m.us, them: k === "koth" || k === "dom" ? Math.floor(m.themHold) : m.them, extra: m.sub }; }

  /** a spawn spot for a team (team −1: free-for-all, far from everyone) */
  private spawnPoint(team: number, out: { x: number; z: number }) {
    const F = this.field!;
    if (this.match.ffa || team === -1) {
      let best = F.spawnsFFA[0], bs = -1;
      for (const s of F.spawnsFFA) {
        let near = 1e9;
        if (this.me.alive && team !== 0) near = Math.min(near, Math.hypot(this.me.x - s.x, this.me.z - s.z));
        for (const b of this.bots.list) if (b.alive) near = Math.min(near, Math.hypot(b.x - s.x, b.z - s.z));
        const sc = near + this.rng() * 6;
        if (sc > bs) { bs = sc; best = s; }
      }
      out.x = best.x; out.z = best.z; return;
    }
    const list = team === 0 ? F.spawnsS : F.spawnsN;
    const s = list[Math.floor(this.rng() * list.length)];
    out.x = s.x + (this.rng() - 0.5) * 2; out.z = s.z + (this.rng() - 0.5) * 2;
  }
  /** a new bomb / elimination sub-round: everyone back to base */
  private resetSub() {
    const me = this.me;
    for (const b of this.bots.list) { this.spawnPoint(b.team, _sp); this.bots.revive(b, _sp.x, _sp.z); b.spawnT = 0.3; }
    this.spawnPoint(0, _sp); Object.assign(me, { x: _sp.x, z: _sp.z, y: 0, vy: 0, hp: me.maxHp, alive: true, down: false, deadT: 0, spec: null, inv: 1 });
    this.yaw = Math.PI; this.pitch = 0; this.camSnap = true; this.refill();
    for (const p of this.projs) p.alive = false; for (const c of this.clouds) c.alive = false;
    this.countdown = 2.2; sfx("countdown");
  }
  private makeVip(): Bot | null {
    this.spawnPoint(0, _sp);
    const b = this.bots.add({ name: "VIP", tag: "VIP", color: GOLD, team: 0, look: { ...rookieLook(3), head: "crown", headC: GOLD, topC: "#F4F4F8", topC2: GOLD }, lookKey: "vip", gun: "pistol", blade: "karambit", skill: 0, hp: Math.round(900 * (1 + this.plan.d)), dmgK: 0, x: 0, z: 34 });
    b.vip = true; b.respawn = 9999;
    return b;
  }

  // ---------------------------------------------------------------- input
  setMove(x: number, y: number) { this.move.x = clamp(x, -1, 1); this.move.y = clamp(y, -1, 1); }
  look(dx: number, dy: number) {
    if (this.cine && this.cine.kind !== "final") return;
    const k = this.adsK > 0.5 ? 0.6 / Math.sqrt(this.gun().zoom) : 1;
    this.yaw -= dx * 0.0032 * this.sens * k; this.pitch = clamp(this.pitch - dy * 0.0027 * this.sens * k, -1.3, 1.3);
    this.lookDX += dx; this.lookDY += dy;
  }
  setFire(on: boolean) { this.fireHeld = on; if (on) this.sprint = false; }
  setAim(on: boolean) { this.aimHeld = on; }
  setSprint(on: boolean) { this.sprint = on; }
  jump() { this.jumpQ = true; }
  slide() { this.slideQ = true; }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setSens(v: number) { this.sens = v; }
  setCine(on: boolean) { this.cineOn = on; }
  selectSlot(i: number) { if (i === 2 && !this.power) return; if (this.bladeOnly()) return; if (i !== this.slot) { this.slot = i; sfx("swap"); this.shotT = Math.max(this.shotT, 0.32); this.swapT = 0.35; this.reloadT = 0; } }
  swap() { const n = this.power ? 3 : 2; this.selectSlot((this.slot + 1) % n); }
  nextNade() { if (this.nades.length < 2) return; this.nade = this.nades[(this.nades.indexOf(this.nade) + 1) % this.nades.length]; sfx("equip", { gain: 0.6 }); return this.nade; }
  reload() {
    if (this.mode !== "play" || !this.me.alive || this.slot === 2 || this.reloadT > 0 || this.bladeOnly()) return;
    const g = this.gun(); if (this.ammo[this.slot] >= g.mag) return;
    this.reloadDur = g.reload * this.stats.reload; this.reloadT = this.reloadDur;
    sfx(g.kind === "bow" ? "drawBow" : "magOut"); sfx(g.kind === "shotgun" ? "pump" : g.kind === "sniper" ? "bolt" : "magIn", { delay: this.reloadDur * 0.62 });
    this.onEvent({ k: "reload" });
  }
  /** the blade: a slash that hits what's in front of you */
  slash() {
    if (this.mode !== "play" || !this.me.alive || this.slashCd > 0 || this.cine?.kind === "intro" || this.countdown > 0) return;
    const bl = BLADES[this.blade];
    this.slashT = bl.time; this.slashCd = bl.time + 0.12;
    sfx(this.blade === "katana" ? "katana" : this.blade === "axe" || this.blade === "scythe" ? "swing" : "slash", { rate: 0.95 + Math.random() * 0.1 });
    const me = this.me, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let hit = false;
    for (const b of this.bots.list) {
      if (!b.alive || (b.team === 0 && !this.match.ffa)) continue;
      const dx = b.x - me.x, dz = b.z - me.z, d = Math.hypot(dx, dz);
      if (d > bl.reach + 0.4 || Math.abs(b.y - me.y) > 2 || (dx * fx + dz * fz) / (d || 1) < (this.blade === "scythe" ? 0.2 : 0.45)) continue;
      const back = Math.cos(b.yaw - Math.atan2(-dx, -dz)) < -0.4;
      this.damageBot(b, bl.dmg * this.stats.dmg * this.stats.melee * (back ? 2 : 1), false, "blade");
      b.vx += fx * 4; b.vz += fz * 4; hit = true;
    }
    if (hit) { sfx("slashHit"); this.shake = Math.max(this.shake, 0.15); }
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
  private fps() { return this.mode === "play" && !this.cine && this.me.alive && !this.photoCam && !this.thirdPerson; }
  private updateFov() {
    const a = this.camera.aspect, base = a < 0.8 ? 86 : a < 1.2 ? 80 : 74;
    const z = this.fps() ? 1 + (this.gun().zoom - 1) * this.adsK : 1;
    this.camera.fov = base / z + this.fovKick + (this.me.slideT > 0 ? 4 : 0);
    this.camera.updateProjectionMatrix();
    this.vmCam.fov = a < 0.8 ? 70 : 58; this.vmCam.updateProjectionMatrix();
  }
  frame(dtReal: number) {
    if (this.slowT > 0) { this.slowT -= dtReal; this.tScale = damp(this.tScale, 0.22, 0.04, dtReal); } else this.tScale = damp(this.tScale, 1, 0.1, dtReal);
    const dt = dtReal * this.tScale;
    this.t += dt; this.modeT += dtReal;
    this.update(dt, dtReal);
    this.draw(dt, dtReal);
  }

  // ---------------------------------------------------------------- update
  private update(dt: number, dtReal: number) {
    const F = this.field; if (!F) return;
    this.syncCtx();
    F.update(dtReal, this.t, this.camera.position);
    this.amb.update(dtReal);
    if (this.cine) {
      this.cine.t += dtReal;
      if (this.cine.t >= this.cine.dur) {
        const k = this.cine.kind; this.cine = null; this.camSnap = true;
        if (k === "intro") this.beginRound();
        else if (k === "end") this.afterRoundEnd();
        else if (k === "clear") this.nextStage();
      }
    }
    const playing = this.mode === "play" && (!this.cine || this.cine.kind === "final" || this.cine.kind === "kill" || this.cine.kind === "round");
    if (this.countdown > 0 && this.mode === "play" && (!this.cine || this.cine.kind === "round")) {
      const was = Math.ceil(this.countdown); this.countdown -= dtReal;
      if (this.countdown <= 0) { this.countdown = 0; sfx("go"); sfx("horn", { gain: 0.6 }); this.onEvent({ k: "go" }); if (this.roundI === 0 && !this.firstBlood) this.field?.venue.cheer(0.9, 2); }
      else if (Math.ceil(this.countdown) !== was) sfx("countdown");
    }
    const live = playing && this.countdown <= 0;
    if (this.mode === "attract" || this.bot) this.botThink(dt);
    this.updateMe(dt, live || this.mode === "attract");
    this.updateWeapons(dt, live);
    this.updatePowers(dt);
    this.bots.update(dt * (this.countdown > 0 || this.cine?.kind === "intro" ? 0 : 1), this.ctx);
    if (this.me.alive) this.keepApart();
    this.updateProjs(dt); this.updateClouds(dt); this.updateDrops(dt); this.updatePads(dt);
    this.spotT -= dt; if (this.spotT <= 0) { this.spotT = 0.25; this.spot(); }
    if (this.mode === "play" && this.round && live) {
      const res = this.match.update(dt, this.host);
      if (res !== 0 && this.mode === "play") this.roundOver(res > 0);
    }
    if (this.mode === "attract") { this.match.update(dt, this.host); this.attractRespawn(); }
    this.match.animate(this.t);
    this.multiT -= dt; if (this.multiT <= 0) this.multi = 0;
    this.hitMark = Math.max(0, this.hitMark - dtReal * 4); this.killMark = Math.max(0, this.killMark - dtReal * 1.6); this.hurtT = Math.max(0, this.hurtT - dtReal); this.flashed = Math.max(0, this.flashed - dtReal);
    if (this.power) { this.power.t -= dt; if (this.power.t <= 0) { this.power = null; if (this.slot === 2) { this.slot = 0; this.swapT = 0.35; } this.onEvent({ k: "toast", text: "Supply weapon used up", color: "#B98AFF" }); } }
    for (const n of this.nades) this.nadeCd[n] = Math.max(0, this.nadeCd[n] - dt);
    if (this.abilityCd > 0) { this.abilityCd -= dt; if (this.abilityCd <= 0 && this.mode === "play") { sfx("ready"); this.onEvent({ k: "ready" }); } }
    // health comes back after a few quiet seconds (Patch heals all the time)
    const me = this.me;
    if (me.alive && this.mode === "play") { const quiet = this.t - me.lastHit > 4.5; if (quiet || this.stats.regen) me.hp = Math.min(me.maxHp, me.hp + me.maxHp * ((quiet ? 0.12 : 0) + this.stats.regen) * dt); }
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    this.progT -= dtReal; if (this.progT <= 0) { this.progT = 5; this.saveProgress(); }
  }
  /** in the menu, the two squads just keep going */
  private attractRespawn() { if (this.bots.teamAlive(0) + this.bots.teamAlive(1) < 6) for (const b of this.bots.list) if (!b.alive && b.deadT > 3) { this.spawnPoint(b.team, _sp); this.bots.revive(b, _sp.x, _sp.z); } }

  // ---------------------------------------------------------------- you
  private keepApart() {
    const me = this.me;
    for (const b of this.bots.list) {
      if (!b.alive || Math.abs(b.y - me.y) > 1.5) continue;
      const dx = b.x - me.x, dz = b.z - me.z, rr = 0.42 * b.s + (b.team === 0 && !this.match.ffa ? 0.85 : 0.45), d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2), nx = d > 1e-4 ? dx / d : Math.sin(this.yaw), nz = d > 1e-4 ? dz / d : Math.cos(this.yaw), over = rr - d;
      b.x += nx * over * 0.6; b.z += nz * over * 0.6; me.x -= nx * over * 0.4; me.z -= nz * over * 0.4;
    }
  }
  private updateMe(dt: number, canAct: boolean) {
    const me = this.me, F = this.field!;
    me.inv = Math.max(0, me.inv - dt); me.recoil = damp(me.recoil, 0, 0.06, dt); me.land = Math.max(0, me.land - dt * 3); me.slideCd -= dt; me.padT -= dt;
    if (!me.alive) {
      me.deadT += dt; this.jumpQ = false;
      if (this.mode === "play" && this.match.respawns && me.deadT > 3.4 && (!this.cine || this.cine.kind !== "kill")) this.respawnMe();
      return;
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    let mx = this.move.x, my = this.move.y;
    if (!canAct) { mx = 0; my = 0; }
    const L = Math.hypot(mx, my); if (L > 1) { mx /= L; my /= L; }
    const sprinting = this.sprint && !this.firing && my > 0.3 && this.adsK < 0.3 && this.reloadT <= 0;
    this.sprintK = damp(this.sprintK, sprinting ? 1 : 0, 0.08, dt);
    const fast = this.plan.mods.includes("fast") ? 1.18 : 1;
    let sp = this.stats.speed * fast * (sprinting ? 1.38 : 1) * (this.aimHeld ? 0.6 : 1) * (this.firing ? 0.9 : 1) * (me.flag >= 0 ? 0.92 : 1);
    // sliding: a burst of speed low to the ground
    if (this.slideQ && me.ground && me.slideCd <= 0 && canAct && (sprinting || L > 0.6)) { me.slideT = 0.62 * this.stats.slide; me.slideCd = 1.1; sfx("slide"); }
    this.slideQ = false;
    if (me.slideT > 0) { me.slideT -= dt; sp *= 1.55; if (my < 0.2) { mx = 0; my = 1; } }
    let vx = (fx * my + rx * mx) * sp, vz = (fz * my + rz * mx) * sp;
    if (me.padT > 0) { vx = me.vx; vz = me.vz; }
    me.vx = vx; me.vz = vz;
    me.x += vx * dt; me.z += vz * dt;
    F.collide(me, 0.4, me.y);
    // jump pads
    for (const p of F.pads) if (me.ground && me.padT <= 0 && Math.hypot(me.x - p.x, me.z - p.z) < 1.1) {
      const T = 1.1, g = 24 * F.gravity; me.vy = (p.ty + 1.2 - me.y) / T + g * T / 2; me.vx = (p.tx - me.x) / T; me.vz = (p.tz - me.z) / T; me.padT = T; me.ground = false;
      sfx("jumpPad"); this.fx.ring(p.x, p.z, 2, this.field!.w.accent, 0.5); this.fovKick = 6;
    }
    const grav = 24 * F.gravity, gy = F.floorAt(me.x, me.z, me.y);
    if (this.jumpQ && me.ground && canAct) { me.vy = this.stats.jump; me.ground = false; me.slideT = 0; sfx("jump"); }
    this.jumpQ = false;
    if (me.jet > 0) { me.jet -= dt; me.vy = Math.max(me.vy, me.jet > 2.4 ? 13 : 1.2); if (Math.random() < dt * 25) this.fx.flame(me.x, me.y + 0.3, me.z, 0.3); }
    if (me.ground && me.y > gy + 0.05) me.ground = false;
    if (!me.ground) {
      me.vy -= grav * dt; me.y += me.vy * dt;
      const ce = F.ceilAt(me.x, me.z, me.y); if (me.y + HEAD > ce) { me.y = ce - HEAD; me.vy = Math.min(0, me.vy); }
      if (me.y <= gy) { me.y = gy; me.ground = true; if (me.vy < -6) { sfx("land"); me.land = 1; } me.vy = 0; me.padT = 0; }
    } else me.y = gy > me.y ? damp(me.y, gy, 0.04, dt) : gy;
    if (me.y < STEP && gy === 0 && me.ground) me.y = 0;
    me.yaw += angleTo(me.yaw, this.yaw) * Math.min(1, dt * 14);
    const spd = Math.hypot(vx, vz);
    me.run = damp(me.run, Math.min(1, spd / 6), 0.08, dt);
    const prev = me.ph; me.ph += dt * (4 + spd * 1.1);
    if (me.ground && spd > 1 && me.slideT <= 0 && Math.floor(prev / Math.PI) !== Math.floor(me.ph / Math.PI)) sfx("step", { rate: 0.9 + Math.random() * 0.2, gain: sprinting ? 1 : 0.75 });
    // health packs
    for (const h of this.heals) if (h.t <= 0 && Math.hypot(me.x - h.x, me.z - h.z) < 1.2 && me.hp < me.maxHp) { const got = Math.round(Math.min(me.maxHp - me.hp, me.maxHp * 0.5)); me.hp += got; h.t = 18; sfx("healthPack"); this.onEvent({ k: "heal", hp: got }); }
    // aim assist on touch: ease the view onto the rival in the sights
    if (canAct && this.aimB && (this.touch || this.bot) && (this.fireHeld || this.autoFire || this.bot)) {
      const b = this.aimB, ty = b.y + 1.2 * b.s, ex = me.x, ey = me.y + EYE, ez = me.z;
      const want = Math.atan2(b.x - ex, b.z - ez), wantP = Math.atan2(ty - ey, Math.hypot(b.x - ex, b.z - ez));
      const k = Math.min(1, dt * (this.bot ? 6 : 2.2));
      this.yaw += angleTo(this.yaw, want) * k; this.pitch += (wantP - this.pitch) * k * 0.8;
    }
  }
  private hurtMe(dmg: number, by: Bot | null, head: boolean, how: string) {
    const me = this.me;
    if (!me.alive || this.mode !== "play" || (this.bot && !this.botMortal) || me.inv > 0 || this.cine?.kind === "intro" || this.countdown > 0) return;
    if (this.bubble > 0) { this.fx.spark(me.x, me.y + 1.4, me.z, 6, "#3AF0FF", 4); return; }
    me.hp -= dmg; me.lastHit = this.t;
    const big = dmg > 40 || head;
    this.shake = Math.max(this.shake, big ? 0.45 : 0.2); this.punch += big ? 0.06 : 0.025;
    if (by) { this.hurtDir = Math.atan2(by.x - me.x, by.z - me.z) - this.yaw; this.hurtT = 1; }
    sfx(big ? "hurtBig" : "hurt", { gain: big ? 1 : 0.7, rate: 0.95 + Math.random() * 0.1 });
    if (me.hp <= 0) { me.hp = 0; this.killed(me, by, how, head); }
  }
  private respawnMe() {
    const me = this.me;
    this.spawnPoint(0, _sp);
    Object.assign(me, { x: _sp.x, y: 0, z: _sp.z, vy: 0, hp: me.maxHp, alive: true, down: false, inv: 2.2, ground: true, deadT: 0, spec: null, slideT: 0 });
    this.yaw = this.match.ffa ? Math.atan2(-me.x, -me.z) : Math.PI; this.pitch = 0; this.camSnap = true; this.refill();
    sfx("respawn"); sfx("spawnShield", { gain: 0.6 }); this.onEvent({ k: "respawn" });
  }

  // ---------------------------------------------------------------- aiming and shooting
  private eye(out: THREE.Vector3) { return out.set(this.me.x, this.me.y + EYE - (this.me.slideT > 0 ? 0.6 : 0), this.me.z); }
  private camRay(out: THREE.Vector3) { return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  private enemyOfMe(b: Bot) { return b.alive && (this.match.ffa || b.team !== 0); }
  private findAim() {
    const o = this.eye(_v2), F = this.camRay(_v1), me = this.me;
    const range = this.gun().range;
    const block = this.field!.rayBlock(o.x, o.y, o.z, F.x, F.y, F.z, range);
    let b = this.bots.raycast(o.x, o.y, o.z, F.x, F.y, F.z, block, this.match.ffa ? -1 : 0, _hit, this.ctx.bighead);
    if (b && !this.enemyOfMe(b)) b = null;
    const t = b ? _hit.t : block;
    this.aimPt.copy(o).addScaledVector(F, t);
    if (!b) {
      const cone = this.touch || this.bot ? 0.12 : this.autoFire ? 0.05 : 0.0;
      let best: Bot | null = null, bestA = cone;
      if (cone > 0) for (const q of this.bots.list) {
        if (!this.enemyOfMe(q) || q.invis > 0) continue;
        const dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz); if (d > range || d < 0.5) continue;
        const ty = q.y + 1.2 * q.s;
        _v3.set(q.x - o.x, ty - o.y, q.z - o.z); const L = _v3.length();
        const ang = Math.acos(clamp(_v3.dot(F) / L, -1, 1)) * (0.7 + 0.3 * Math.min(1, d / 18));
        if (ang < bestA && this.field!.rayBlock(o.x, o.y, o.z, _v3.x / L, _v3.y / L, _v3.z / L, L) >= L - 0.5 && this.smokeAt((q.x + me.x) / 2, (q.z + me.z) / 2) < 0.5) { bestA = ang; best = q; }
      }
      if (best) { b = best; this.aimPt.set(best.x, best.y + 1.2 * best.s, best.z); }
    }
    this.aimB = b; this.aimOn = !!b;
  }
  private updateWeapons(dt: number, canAct: boolean) {
    const me = this.me;
    this.shotT -= dt; this.slashT = Math.max(0, this.slashT - dt); this.slashCd = Math.max(0, this.slashCd - dt); this.throwT = Math.max(0, this.throwT - dt); this.swapT = Math.max(0, this.swapT - dt);
    const g = this.gun();
    this.adsK = damp(this.adsK, this.aimHeld && canAct && this.reloadT <= 0 && this.swapT <= 0 && me.alive && !this.bladeOnly() ? 1 : 0, 0.05, dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { this.reloadT = 0; this.ammo[this.slot] = g.mag; } }
    if (!me.alive || !canAct) { this.firing = false; this.spin = Math.max(0, this.spin - dt * 2); return; }
    this.findAim();
    // blade-only rounds: the fire button swings the blade
    if (this.bladeOnly()) { this.firing = false; if ((this.fireHeld || ((this.autoFire || this.bot) && this.aimOn && this.aimB && Math.hypot(this.aimB.x - me.x, this.aimB.z - me.z) < BLADES[this.blade].reach + 0.6)) && this.slashCd <= 0) this.slash(); return; }
    const want = (this.fireHeld || ((this.autoFire || this.bot) && this.aimOn)) && this.slashT <= 0 && this.swapT <= 0 && me.slideT <= 0.3;
    this.firing = want && this.reloadT <= 0;
    if (g.id === "minigun") { this.spin = clamp(this.spin + (want ? dt * 2.5 : -dt * 1.5), 0, 1); if (this.spin < 0.5) return; }
    if (!want || this.reloadT > 0) { this.burstLeft = 0; return; }
    if (this.slot < 2 && this.ammo[this.slot] <= 0 && this.overdrive <= 0) { if (this.shotT <= 0) { sfx("dry"); this.shotT = 0.25; } this.reload(); return; }
    const rate = g.rate * this.stats.rate * (this.overdrive > 0 ? 1.6 : 1);
    let n = 0;
    while (this.shotT <= 0 && n < 4) {
      if (this.slot < 2 && this.overdrive <= 0) { if (this.ammo[this.slot] <= 0) break; this.ammo[this.slot]--; }
      this.shoot(g);
      if (g.burst) { if (this.burstLeft <= 0) this.burstLeft = g.burst; this.burstLeft--; this.shotT += this.burstLeft > 0 ? 1 / rate : 0.34; }
      else this.shotT += 1 / rate;
      n++;
    }
    if (this.shotT < -0.1) this.shotT = 0;
    if (this.slot < 2 && this.ammo[this.slot] <= 0 && this.overdrive <= 0) this.reload();
  }
  private shoot(g: Gun) {
    const me = this.me, m = this.muzzle;
    me.recoil = Math.min(1, me.recoil + g.kick * 0.35);
    this.kickZ = Math.min(0.2, this.kickZ + g.kick * 0.045); this.kickR = Math.min(0.5, this.kickR + g.kick * 0.06);
    this.punch += g.kick * (this.adsK > 0.5 ? 0.005 : 0.009);
    this.shake = Math.max(this.shake, g.kick * 0.03); this.fovKick = Math.min(4, this.fovKick + g.kick * 0.4);
    this.flashT = 0.05;
    const snd: RivalsSfx = g.id === "ar" ? "ar" : g.id === "burst" ? "burst" : g.id === "kilo" ? "kilo" : g.id === "zip" || g.id === "twins" ? "smg" : g.kind === "shotgun" ? "shotgun" : g.id === "bolt" ? "sniper" : g.id === "dmr" ? "dmr" : g.id === "hammer" ? "lmg" : g.id === "pulse" ? "pulse" : g.id === "bow" ? "bow" : g.id === "splat" ? "paint" : g.id === "pistol" ? "pistol" : g.id === "cannon" ? "cannon" : g.id === "stars" ? "star" : g.id === "minigun" ? "minigun" : g.id === "rocket" ? "rocket" : g.id === "popper" ? "popper" : "laser";
    if (g.kind !== "beam" || Math.random() < 0.25) sfx(snd, { rate: 0.94 + Math.random() * 0.12, gain: g.kind === "beam" ? 0.7 : g.burst ? 0.45 : 1 });
    if (g.kind !== "beam" && g.kind !== "bow" && g.kind !== "throw" && g.kind !== "launcher" && g.kind !== "paint" && Math.random() < 0.7) {
      const e = this.eye(_v3);
      this.fx.debris.spawn(e.x + _right.x * 0.28 + _fwd.x * 0.5, e.y - 0.18, e.z + _right.z * 0.28 + _fwd.z * 0.5, _right.x * 3 + (Math.random() - 0.5), 2.5 + Math.random() * 1.5, _right.z * 3 + (Math.random() - 0.5), 0.035, 0.8, 1, 0.78, 0.3, 0, 0.6);
    }
    const dmgK = this.stats.dmg;
    const F = _v1.copy(this.aimPt).sub(this.eye(_v2)).normalize();
    const o = _v2;
    if (g.proj > 0) {
      const kind: ProjKind = g.kind === "bow" ? "arrow" : g.kind === "paint" ? "paint" : g.kind === "throw" ? "star" : g.id === "popper" ? "popper" : "rocket";
      const sp = g.proj, lift = g.drop > 0 ? g.drop * 0.02 * Math.min(1, this.aimPt.distanceTo(o) / 40) : 0;
      this.addProj(kind, m.x, m.y, m.z, F.x * sp, F.y * sp + lift * sp, F.z * sp, g.dmg * dmgK, g.splash, this.me, 0);
      return;
    }
    const spreadK = this.adsK > 0.5 ? 0.3 : me.slideT > 0 ? 1.3 : this.sprintK > 0.5 ? 1.6 : !me.ground ? 1.5 : 1;
    for (let p = 0; p < g.pellets; p++) {
      const s = g.spread * spreadK;
      _v3.set(F.x + (Math.random() - 0.5) * s * 2, F.y + (Math.random() - 0.5) * s * 2, F.z + (Math.random() - 0.5) * s * 2).normalize();
      this.trace(o, _v3, g, dmgK);
    }
  }
  private trace(from: THREE.Vector3, dir: THREE.Vector3, g: Gun, dmgK: number) {
    const block = this.field!.rayBlock(from.x, from.y, from.z, dir.x, dir.y, dir.z, g.range);
    let end = block, left = g.pierce + 1, ox = from.x, oy = from.y, oz = from.z, used = 0;
    let skip = -1;
    while (left > 0) {
      const b = this.bots.raycast(ox, oy, oz, dir.x, dir.y, dir.z, end - used, this.match.ffa ? -1 : 0, _hit, this.ctx.bighead);
      if (!b || b.id === skip) break;
      if (!this.enemyOfMe(b)) break;
      const px = ox + dir.x * _hit.t, py = oy + dir.y * _hit.t, pz = oz + dir.z * _hit.t;
      const head = _hit.head;
      const fall = clamp(1.15 - (used + _hit.t) / g.range * 0.5, 0.6, 1);
      this.damageBot(b, g.dmg * dmgK * fall * (head ? (g.kind === "sniper" ? 2.5 : 2) * this.stats.head : 1) * (this.plan.mods.includes("headshot") && head ? 1.5 : 1), head, "shot");
      this.fx.burst(px, py, pz, 4, b.color, "#FFFFFF", 2.2, dir.x, dir.z, false);
      used += _hit.t + 0.01; ox = px + dir.x * 0.6; oy = py + dir.y * 0.6; oz = pz + dir.z * 0.6; skip = b.id; left--;
      if (left <= 0) { end = used; break; }
    }
    const ex = from.x + dir.x * end, ey = from.y + dir.y * end, ez = from.z + dir.z * end;
    if (end >= block - 0.01 && block < g.range) { this.fx.spark(ex, ey, ez, 4, "#FFD27A", 4); if (ey < 0.2) this.fx.chunks(ex, 0.05, ez, 2, this.field!.w.ground[0], 2, 0.07); if (Math.random() < 0.25) sfxAt("cover", ex, ey, ez, { gain: 0.6 }); }
    const m = this.muzzle;
    if (g.kind === "beam") this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, g.color, 0.1, 0.06);
    else if (g.kind === "sniper") { this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, g.color, 0.1, 0.3); this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, "#FFFFFF", 0.035, 0.22); }
    else if (Math.random() < 0.65) this.fx.tracer(m.x, m.y, m.z, ex, ey, ez, g.color, g.kind === "lmg" || g.kind === "heavy" ? 0.04 : 0.03, 0.05);
  }
  /** your damage to a rival; returns true on a kill */
  private damageBot(b: Bot, dmg: number, head: boolean, how: "shot" | "blade" | "blast") {
    if (!b.alive) return false;
    const killed = this.bots.hurt(b, dmg, head, this.me.x, this.me.z, this.t, how);
    this.hitMark = 1; this.hitHead = head;
    if (!killed) { sfx(head ? "head" : b.armor > 0 && !head ? "armor" : "hit", { gain: 0.5, rate: 0.95 + Math.random() * 0.1 }); if (head || dmg >= 60) this.num(b.x, b.y + 2.3 * b.s, b.z, Math.round(dmg), head ? "#FF5A5A" : "#FFFFFF", head); if (Math.random() < 0.3) sfxAt("grunt", b.x, 1.4, b.z, { rate: 0.85 + Math.random() * 0.3, gain: 0.6 }); }
    else this.killed(b, this.me, how, head);
    return killed;
  }
  /** a bot's damage (to you or another bot) */
  private damageBody(v: Body, dmg: number, by: Bot, head: boolean, how: "shot" | "blade" | "blast") {
    if (v === this.me) { this.hurtMe(dmg, by, head, how); return; }
    const b = v as Bot;
    if (b.vip) dmg *= 0.6;
    if (this.bots.hurt(b, dmg, head, by.x, by.z, this.t, how)) this.killed(b, by, how, head);
  }

  // ---------------------------------------------------------------- knock-outs
  private killed(victim: Body, killer: Body | null, how: string, head: boolean) {
    const me = this.me, isMe = victim === me, byMe = killer === me;
    const vb = victim as Bot, kb = killer as Bot | null;
    // who and what for the feed
    const nameOf = (b: Body | null) => (!b ? "The arena" : b === me ? "You" : (b as Bot).name);
    const colorOf = (b: Body | null) => (!b ? "#FFFFFF" : b === me ? "#3AF0FF" : (b as Bot).vip ? GOLD : b.team === 0 && !this.match.ffa ? BLUE : (b as Bot).champ ? GOLD : (b as Bot).color);
    const weapon = how === "blade" ? "🗡" : how === "blast" ? "💥" : killer === me ? (this.power && this.slot === 2 ? GUNS[this.power.id].name : GUNS[this.gunIn(Math.min(1, this.slot))].name) : kb ? GUNS[kb.gun].name : "";
    if (isMe) { me.alive = false; me.deaths++; me.streak = 0; me.deadT = 0; me.flag = -1; this.fireHeld = false; me.slideT = 0; }
    if (killer && killer !== me) { kb!.kills++; kb!.streak++; }
    const extra = this.mode === "play" ? this.match.onKill(victim, killer, this.host) : "";
    this.onEvent({ k: "feed", a: nameOf(killer), ac: colorOf(killer), b: nameOf(victim), bc: colorOf(victim), w: weapon, head, extra });
    if (this.mode !== "play") return;
    // Gun Game: the killer moves up the ladder
    if (this.round?.kind === "gungame") {
      const T = this.round.target;
      if (byMe) {
        if (me.level >= T) { if (how === "blade") me.level = T + 1; }
        else if (++me.ggK >= 2) { me.ggK = 0; me.level++; this.ammo[0] = GUNS[this.gunIn(0)].mag; this.reloadT = 0; this.swapT = 0.35; sfx("powerGun", { gain: 0.6 }); if (me.level < T) this.onEvent({ k: "toast", text: `⬆ ${GUNS[this.gunIn(0)].name} (${me.level + 1}/${T + 1})`, color: "#FFD23F" }); else this.onEvent({ k: "banner", big: "BLADE TIME", sub: "One blade kill wins the round!", color: GOLD }); }
        else this.onEvent({ k: "toast", text: `One more with the ${GUNS[this.gunIn(0)].name}`, color: "#FFE07A" });
      } else if (kb) { const lv = Math.floor(kb.kills / 2); kb.gun = Match.ladder(lv); kb.mag = GUNS[kb.gun].mag; kb.melee = lv >= T; }
      if (isMe && kb && how === "blade") { me.level = Math.max(0, me.level - 1); me.ggK = 0; this.onEvent({ k: "toast", text: "⬇ Knifed — you lost a gun level", color: RED }); }
    }
    if (byMe) {
      me.kills += this.round && (this.round.kind === "ffa" || this.round.kind === "blades" || this.round.kind === "snipers") ? 1 : 0;
      me.streak++; this.stageKills++; if (head) { me.heads++; this.stageHeads++; }
      const pts = 4 + (head ? 2 : 0) + (vb.champ ? 120 : vb.bounty ? 30 : 0);
      this.coins += pts; this.stageCoins += pts;
      this.killMark = 1;
      sfx(head ? "headKill" : "kill");
      this.onEvent({ k: "elim", name: vb.name, head, pts });
      if (this.plan.mods.includes("vampire")) me.hp = Math.min(me.maxHp, me.hp + 30);
      // multi-kills and streaks
      this.multi = this.multiT > 0 ? this.multi + 1 : 1; this.multiT = 4;
      if (!this.firstBlood) { this.firstBlood = true; sfx("firstBlood"); this.onEvent({ k: "streak", n: 1, label: "FIRST BLOOD" }); this.field?.venue.cheer(1, 3); }
      else if (this.multi >= 2) { const lab = ["", "", "DOUBLE KILL", "TRIPLE KILL", "QUAD KILL", "RAMPAGE"][Math.min(5, this.multi)]; sfx(this.multi >= 3 ? "streak3" : "streak2"); this.onEvent({ k: "streak", n: this.multi, label: lab }); if (this.multi >= 3) { this.slowT = 0.5; this.field?.venue.cheer(1, 3); sfx("cheer", { gain: 0.6 }); } }
      if (me.streak === 5 || me.streak === 10 || me.streak === 15 || me.streak === 25) { sfx(me.streak >= 10 ? "streak10" : "streak5"); this.onEvent({ k: "streak", n: me.streak, label: me.streak >= 25 ? "UNSTOPPABLE" : me.streak >= 15 ? "LEGENDARY" : me.streak >= 10 ? "ON FIRE" : "KILLING SPREE" }); this.field?.venue.cheer(1, 3); }
      if (vb.champ && !vb.clone) { this.champDone = true; this.slowT = 1.6; sfx("champDown"); this.field?.venue.cheer(1, 5); }
    } else if (killer && killer.team === 0 && !this.match.ffa) this.field?.venue.cheer(0.5, 1.2);
    if (!isMe) { this.fx.burst(victim.x, victim.y + 1.2, victim.z, 16, vb.color, "#FFFFFF", 4, 0, 0, true); sfxAt("grunt", victim.x, 1, victim.z, { rate: 0.8 + Math.random() * 0.2 }); }
    // a supply weapon falls out of a champion
    if (vb.champ && !isMe) this.dropAt(victim.x, victim.z);
    if (isMe) {
      sfx("down"); this.field?.venue.cheer(0.2, 1);
      this.onEvent({ k: "down", by: kb ? kb.name : "the arena", crew: kb ? (CREWS[(kb.look.split(":")[0] as CrewId)]?.name ?? "") : "", color: kb ? kb.color : "#FFFFFF" });
      if (this.cineOn && kb) this.cine = { kind: "kill", t: 0, dur: 3.2, x: kb.x, y: kb.y, z: kb.z, a: Math.atan2(me.x - kb.x, me.z - kb.z), who: kb, win: false };
      // the champion gets a breather when you go down
      const ch = this.match.champ; if (ch && ch.alive) ch.hp = Math.min(ch.maxHp, ch.hp + ch.maxHp * 0.05);
    }
  }
  private num(x: number, y: number, z: number, v: number | string, color: string, big: boolean) {
    for (const n of this.nums) if (!n.alive) { n.alive = true; n.x = x + (Math.random() - 0.5) * 0.4; n.y = y; n.z = z; n.text = String(v); n.color = color; n.t = 0; n.big = big; return; }
  }

  // ---------------------------------------------------------------- rounds and the night
  private matchEvent(e: MatchEvent) {
    switch (e.k) {
      case "sfx": sfx(e.s); break;
      case "toast": this.onEvent({ k: "toast", text: e.text, color: e.color }); break;
      case "banner": this.onEvent({ k: "banner", big: e.big, sub: e.sub, color: e.color, kick: e.kick }); break;
      case "cheer": this.field?.venue.cheer(e.v, 2.5); if (e.v > 0.6) sfx("cheer", { gain: 0.5 }); else sfx("aww", { gain: 0.45 }); break;
      case "sub": this.onEvent({ k: "banner", big: `ROUND ${e.n}`, sub: this.round?.kind === "bomb" ? (e.attack ? "You attack — plant the bomb at A or B" : "You defend — stop their bomb") : "No respawns. Wipe their squad.", color: e.attack ? BLUE : RED }); break;
    }
  }
  private roundOver(win: boolean) {
    const r = this.round!;
    this.mode = "end"; this.modeT = 0; this.endT = 0; this.lastWin = win;
    if (win) {
      this.roundWins++;
      const pts = Math.round(20 + this.plan.d * 30); this.coins += pts; this.stageCoins += pts;
      sfx("roundWin"); sfx("cheerBig", { gain: 0.7 }); this.field?.venue.cheer(1, 5);
      this.onEvent({ k: "roundWin", i: this.roundI, of: this.plan.rounds.length, name: r.name });
    } else {
      sfx("roundLose"); sfx("aww", { gain: 0.6 }); this.field?.venue.cheer(0.4, 2);
      let by = CREWS[this.plan.crew].name;
      if (this.match.ffa) { let bk = -1; for (const b of this.bots.list) if (b.kills > bk) { bk = b.kills; by = b.name; } }
      this.onEvent({ k: "roundLose", name: r.name, by });
    }
    this.slowT = 1.2;
    this.cine = { kind: "end", t: 0, dur: this.cineOn ? 4.2 : 2.6, x: this.me.x, y: 0, z: this.me.z, a: this.yaw, who: null, win };
  }
  private afterRoundEnd() {
    if (this.lastWin) {
      const next = this.roundI + 1;
      if (next >= this.plan.rounds.length) { this.stageClear(); return; }
      this.setupRound(next, false);
    } else this.setupRound(this.roundI, false);
    this.beginRound();
  }
  private lastWin = false;
  private stageClear() {
    this.mode = "clear"; this.modeT = 0;
    this.cine = { kind: "clear", t: 0, dur: 6.2, x: this.me.x, y: 0, z: this.me.z, a: this.yaw, who: null, win: true };
    sfx("stageClear"); sfx("cheerBig", { delay: 0.4 }); this.field?.venue.cheer(1, 7);
    const bonus = Math.round(100 + this.plan.d * 200); this.coins += bonus; this.stageCoins += bonus;
    this.onEvent({ k: "clear", n: this.stage, title: this.plan.title, kills: this.stageKills, coins: this.stageCoins, wins: this.roundWins, champ: this.champDone, heads: this.stageHeads });
    // everyone still standing comes out onto the floor
    for (const b of this.bots.list) if (b.team === 0 && !b.alive) { this.bots.revive(b, this.me.x + (Math.random() - 0.5) * 6, this.me.z + 2 + Math.random() * 3); b.spawnT = 0; }
    this.me.alive = true;
  }
  private nextStage() { this.load(this.stage + 1, "intro", { next: true }); }

  // ---------------------------------------------------------------- spotting (who shows on your radar and gets a name tag)
  private spot() {
    const me = this.me, F = this.field!;
    const ex = me.x, ey = me.y + EYE, ez = me.z;
    for (const b of this.bots.list) {
      if (!b.alive || (!this.match.ffa && b.team === 0)) continue;
      let s = this.spotted.get(b.id) ?? 0; s = Math.max(0, s - 0.25);
      if (this.scanT > 0) s = 1.5;
      else if (me.alive && Math.hypot(b.x - ex, b.z - ez) < 70 && Math.abs(angleTo(this.yaw, Math.atan2(b.x - ex, b.z - ez))) < 1.0 && this.smokeAt((b.x + ex) / 2, (b.z + ez) / 2) < 0.5 && F.sees(ex, ey, ez, b.x, b.y + 1.3, b.z)) s = 1.5;
      else if (b.shotT > -0.6 && b.target) s = Math.max(s, 0.8);
      else if (!this.match.ffa) for (const m of this.bots.list) if (m.team === 0 && m.alive && m.target === b && m.lostT === 0) { s = Math.max(s, 1.2); break; }
      this.spotted.set(b.id, s);
    }
  }

  // ---------------------------------------------------------------- grenades, projectiles, clouds
  private addProj(kind: ProjKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, dmg: number, splash: number, by: Body | null, team: number) {
    for (const p of this.projs) if (!p.alive) { Object.assign(p, { alive: true, kind, x, y, z, vx, vy, vz, t: 0, life: kind === "frag" || kind === "flash" || kind === "smoke" || kind === "shock" || kind === "lava" || kind === "popper" ? 1.4 : kind === "sticky" ? 2.4 : 3.5, dmg, splash, by, team, bounced: 0, stuck: null }); return p; }
    return null;
  }
  throwNade() {
    if (this.mode !== "play" || !this.me.alive || this.cine?.kind === "intro" || this.countdown > 0) return false;
    const id = this.nade; if (this.nadeCd[id] > 0) return false;
    this.nadeCd[id] = NADES[id].cd * this.stats.nadeCd;
    this.lob(id, this.aimPt.x, this.aimPt.y, this.aimPt.z);
    this.throwT = 0.45; sfx("throw");
    return true;
  }
  private lob(id: NadeId | "popper", tx: number, ty: number, tz: number) {
    const me = this.me, sx = me.x + Math.sin(this.yaw) * 0.6, sz = me.z + Math.cos(this.yaw) * 0.6, sy = me.y + 1.7;
    let dx = tx - sx, dz = tz - sz; const d = clamp(Math.hypot(dx, dz), 4, 28); const ang = Math.atan2(dx, dz); dx = Math.sin(ang) * d; dz = Math.cos(ang) * d;
    const T = 0.55 + d * 0.03, g = 24 * this.field!.gravity;
    this.addProj(id === "popper" ? "popper" : id, sx, sy, sz, dx / T, (g * T) / 2 + (Math.max(0, ty) - sy) / T, dz / T, 180 * this.stats.nadeK * this.stats.dmg, 4.6 * Math.sqrt(this.stats.nadeK), me, 0);
  }
  private botLaunch(by: Bot, kind: "arrow" | "paint" | "rocket" | "star" | "frag" | "popper", x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number) {
    if (kind === "frag" || kind === "popper") {
      const dx = tx - x, dz = tz - z, d = Math.max(2, Math.hypot(dx, dz)), T = 0.6 + d * 0.03, g = 24 * this.field!.gravity;
      if (dmg <= 0) { this.addCloud(x, z, 4.5, 9, "smoke"); return; }
      this.addProj(kind === "popper" ? "popper" : "frag", x, y, z, dx / T, (g * T) / 2 + (ty - y) / T, dz / T, dmg, kind === "popper" ? 4 : 4.2, by, by.team);
      return;
    }
    const sp = kind === "rocket" ? 36 : kind === "arrow" ? 60 : kind === "star" ? 56 : 50;
    const dx = tx - x, dy = ty - y, dz = tz - z, L = Math.hypot(dx, dy, dz) || 1;
    const drop = kind === "arrow" ? 6 : kind === "paint" ? 3 : kind === "star" ? 1.5 : 0;
    this.addProj(kind, x, y, z, dx / L * sp, dy / L * sp + drop * (L / sp) * 0.5, dz / L * sp, dmg, kind === "rocket" ? 4.5 : kind === "paint" ? 2.4 : 0, by, by.team);
  }
  private projGrav(k: ProjKind) { return k === "rocket" || k === "airbomb" ? (k === "airbomb" ? 30 : 0) : k === "arrow" ? 6 : k === "paint" ? 3 : k === "star" ? 1.5 : 24 * this.field!.gravity; }
  private updateProjs(dt: number) {
    const F = this.field!, me = this.me;
    for (const p of this.projs) {
      if (!p.alive) continue;
      p.t += dt;
      if (p.stuck) { p.x = p.stuck.x + p.sx; p.y = p.stuck.y + p.sy; p.z = p.stuck.z + p.sz; if (!p.stuck.alive) p.stuck = null; if (p.t > p.life) this.burst(p); else if (Math.floor(p.t * 4) !== Math.floor((p.t - dt) * 4)) sfxAt("beep", p.x, p.y, p.z, { gain: 0.6 }); continue; }
      p.vy -= this.projGrav(p.kind) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === "rocket" || p.kind === "airbomb") { if (Math.random() < dt * 30) this.fx.puff(p.x, p.y, p.z, 0.25, 0.5); this.fx.flame(p.x, p.y, p.z, 0.2); }
      if ((p.kind === "frag" || p.kind === "sticky") && Math.random() < dt * 14) this.fx.spark(p.x, p.y + 0.2, p.z, 1, "#FFD23F", 1);
      const thrown = p.kind === "frag" || p.kind === "flash" || p.kind === "smoke" || p.kind === "shock" || p.kind === "lava" || p.kind === "popper";
      let boom = p.t > p.life && thrown;
      if (!thrown && p.t > p.life) { p.alive = false; continue; }
      const fy = F.floorAt(p.x, p.z, p.y + 0.3) + 0.12;
      const solid = F.solidAt(p.x, p.y, p.z);
      if (p.y <= fy || solid) {
        if (thrown && p.bounced < 2) { if (solid) { p.vx *= -0.4; p.vz *= -0.4; p.x += p.vx * dt * 2; p.z += p.vz * dt * 2; } else { p.y = fy; p.vy = Math.abs(p.vy) * 0.3; p.vx *= 0.55; p.vz *= 0.55; } p.bounced++; sfxAt("bounce", p.x, p.y, p.z, { gain: 0.6 }); }
        else if (p.kind === "sticky") { p.vx = p.vy = p.vz = 0; p.y = Math.max(p.y, fy); }
        else if (!thrown) boom = true;
      }
      // hitting a fighter
      if (!boom) {
        const hitBody = (t: Body, r: number) => t.alive && t !== p.by && (this.match.ffa || t.team !== p.team) && Math.abs(t.x - p.x) < r && Math.abs(t.z - p.z) < r && p.y > t.y - 0.2 && p.y < t.y + 2.1;
        if (p.kind === "sticky") { for (const b of this.bots.list) if (hitBody(b, 0.6)) { p.stuck = b; p.sx = p.x - b.x; p.sy = p.y - b.y; p.sz = p.z - b.z; sfxAt("stick", p.x, p.y, p.z); break; } if (!p.stuck && hitBody(me, 0.6)) { p.stuck = me; p.sx = 0; p.sy = 1.2; p.sz = 0; sfx("stick"); } }
        else if (!thrown) {
          if (p.by !== me && hitBody(me, 0.55)) { boom = true; if (!p.splash) this.hurtMe(p.dmg, p.by as Bot, p.y - me.y > 1.55, "shot"); }
          else for (const b of this.bots.list) if (hitBody(b, 0.5 * b.s + 0.1)) {
            boom = true;
            if (!p.splash) { const head = p.y - b.y > 1.5 * b.s; if (p.by === me) this.damageBot(b, p.dmg * (head ? 2 : 1), head, "shot"); else if (p.by) this.damageBody(b, p.dmg * (head ? 2 : 1), p.by as Bot, head, "shot"); }
            break;
          }
        }
      }
      if (Math.abs(p.x) > 80 || Math.abs(p.z) > 80 || p.y < -5) { p.alive = false; continue; }
      if (boom) this.burst(p);
    }
  }
  /** a projectile goes off */
  private burst(p: Proj) {
    p.alive = false;
    const F = this.field!;
    switch (p.kind) {
      case "arrow": case "star": this.fx.spark(p.x, p.y, p.z, 4, p.kind === "arrow" ? "#3AF0FF" : "#D8DCE4", 3); sfxAt("cover", p.x, p.y, p.z, { gain: 0.5 }); return;
      case "paint": this.fx.splat(p.x, p.z, 1.6, "#FF4AD8"); this.fx.burst(p.x, p.y, p.z, 10, "#FF4AD8", "#FFFFFF", 4, 0, 0, false); this.blast(p.x, p.y, p.z, p.splash, p.dmg * 0.6, p.by, p.team, false); return;
      case "smoke": this.addCloud(p.x, p.z, 5, 11, "smoke"); sfxAt("smokeHiss", p.x, 0.5, p.z); return;
      case "lava": this.addCloud(p.x, p.z, 3.4, 7, "fire"); sfxAt("fire", p.x, 0.5, p.z); return;
      case "flash": {
        this.fx.spark(p.x, p.y + 0.4, p.z, 24, "#FFFFFF", 9); this.fx.ring(p.x, p.z, 6, "#FFFFFF", 0.4); sfxAt("flashbang", p.x, p.y, p.z, { gain: 1.1, far: 60 });
        for (const b of this.bots.list) if (b.alive && (this.match.ffa || b.team !== p.team) && Math.hypot(b.x - p.x, b.z - p.z) < 14 && F.sees(b.x, b.y + 1.5, b.z, p.x, p.y + 0.3, p.z)) { b.blind = 3.5; b.target = null; b.lostT = 2; }
        const me = this.me; if (p.by !== me && me.alive && Math.hypot(me.x - p.x, me.z - p.z) < 14 && F.sees(me.x, me.y + EYE, me.z, p.x, p.y + 0.3, p.z)) { const look = Math.abs(angleTo(this.yaw, Math.atan2(p.x - me.x, p.z - me.z))); this.flashed = look < 1.2 ? 3 : 1.4; }
        return;
      }
      case "shock": {
        this.fx.ring(p.x, p.z, 5, "#9AE8FF", 0.5); sfxAt("shock", p.x, 1, p.z);
        for (const b of this.bots.list) if (b.alive && (this.match.ffa || b.team !== p.team) && Math.hypot(b.x - p.x, b.z - p.z) < 5) { b.stun = 2.2; this.fx.arc(p.x, 1, p.z, b.x, b.y + 1.3, b.z, "#9AE8FF"); if (p.by === this.me) this.damageBot(b, 40, false, "blast"); }
        return;
      }
      case "popper": this.fx.burst(p.x, p.y + 0.4, p.z, 18, "#FF8AC8", "#FFD23F", 6, 0, 0, false); this.blast(p.x, Math.max(0.6, p.y), p.z, p.splash, p.dmg, p.by, p.team, true); return;
      default: this.blast(p.x, Math.max(0.6, p.y), p.z, p.splash || 4.2, p.dmg, p.by, p.team, true);
    }
  }
  /** an explosion: hurts everyone on the other side in range (and you, a little, if it's your own) */
  private blast(x: number, y: number, z: number, r: number, dmg: number, by: Body | null, team: number, big: boolean) {
    if (big) { this.fx.blast(x, y, z, r / 4, "#FFB060"); sfxAt(r > 5 ? "boomBig" : "boom", x, y, z, { gain: 1.1, far: 60 }); }
    const me = this.me, dh = Math.hypot(me.x - x, me.z - z);
    this.shake = Math.max(this.shake, clamp(1.2 - dh / 30, 0, 1) * 0.5);
    for (const b of this.bots.list) {
      if (!b.alive || (!this.match.ffa && b.team === team && by !== null)) continue;
      const d = Math.hypot(b.x - x, b.z - z); if (d > r || Math.abs(b.y - y) > r) continue;
      const k = 1 - (d / r) * 0.6;
      b.vx += (b.x - x) / (d || 1) * 5 * k; b.vz += (b.z - z) / (d || 1) * 5 * k;
      if (by === me) this.damageBot(b, dmg * k, false, "blast"); else if (by) this.damageBody(b, dmg * k, by as Bot, false, "blast");
    }
    if (me.alive && dh < r && Math.abs(me.y - y) < r && (by !== me ? (this.match.ffa || team !== 0) : true)) this.hurtMe(dmg * (1 - dh / r * 0.6) * (by === me ? 0.3 : 1), by && by !== me ? (by as Bot) : null, false, "blast");
  }
  private addCloud(x: number, z: number, r: number, life: number, kind: "smoke" | "fire") {
    for (const c of this.clouds) if (!c.alive) { Object.assign(c, { alive: true, x, z, r, t: 0, life, kind }); if (kind === "fire") this.fx.splat(x, z, r * 1.1, "#2A1A10"); return; }
  }
  smokeAt(x: number, z: number) { let k = 0; for (const c of this.clouds) if (c.alive && c.kind === "smoke") { const d = Math.hypot(c.x - x, c.z - z); if (d < c.r) k = Math.max(k, 1 - d / c.r * 0.5); } return k; }
  private updateClouds(dt: number) {
    for (const c of this.clouds) {
      if (!c.alive) continue;
      c.t += dt; if (c.t > c.life) { c.alive = false; continue; }
      if (c.kind === "smoke") { const fade = Math.min(1, (c.life - c.t) / 2); if (Math.random() < dt * 14 * fade) { const a = Math.random() * Math.PI * 2, rr = Math.random() * c.r * 0.8; this.fx.smoke.spawn(c.x + Math.cos(a) * rr, 0.6 + Math.random() * 2.2, c.z + Math.sin(a) * rr, (Math.random() - 0.5) * 0.5, 0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5, 2.2 + Math.random() * 1.4, 2 + Math.random(), 0.78, 0.8, 0.84, 2, 0.4); } continue; }
      if (Math.random() < dt * 16) this.fx.flame(c.x + (Math.random() - 0.5) * c.r * 1.4, 0.2, c.z + (Math.random() - 0.5) * c.r * 1.4, 0.6);
      for (const b of this.bots.list) if (b.alive && Math.hypot(b.x - c.x, b.z - c.z) < c.r) this.damageBot(b, 55 * dt * this.stats.nadeK, false, "blast");
    }
  }
  // ---------------------------------------------------------------- supply drops and pads
  private dropAt(x: number, z: number) {
    const d = this.drops.find((q) => !q.alive); if (!d) return;
    Object.assign(d, { alive: true, x, z, y: 0.5, vy: 0, gun: POWER_GUNS[Math.floor(this.rng() * POWER_GUNS.length)], t: 0, landed: true });
  }
  private updateDrops(dt: number) {
    const me = this.me, F = this.field!;
    if (this.mode === "play" && this.countdown <= 0 && this.round && this.round.only !== "blades" && this.round.kind !== "gungame") {
      this.dropT -= dt;
      if (this.dropT <= 0) {
        this.dropT = 60 + this.rng() * 30;
        const d = this.drops.find((q) => !q.alive);
        if (d) { F.freePoint(this.rng, 0, 0, 0, _sp, 56); Object.assign(d, { alive: true, x: _sp.x, z: _sp.z, y: 40, vy: -4, gun: POWER_GUNS[Math.floor(this.rng() * (this.plan.d > 0.3 ? 4 : 3))], t: 0, landed: false }); sfx("supplyPlane"); this.onEvent({ k: "toast", text: "📦 A supply crate is coming down!", color: "#FFD23F" }); }
      }
    }
    let shown: Drop | null = null;
    for (const d of this.drops) {
      if (!d.alive) continue;
      d.t += dt;
      if (!d.landed) { d.y += d.vy * dt; const fy = F.floorAt(d.x, d.z, d.y); if (d.y <= fy) { d.y = fy; d.landed = true; sfxAt("crateLand", d.x, 0.5, d.z); this.fx.ring(d.x, d.z, 3, "#FFD23F", 0.5); } }
      if (d.landed && me.alive && Math.hypot(me.x - d.x, me.z - d.z) < 1.6 && Math.abs(me.y - d.y) < 1.5) { d.alive = false; this.power = { id: d.gun, t: POWER_TIME }; this.slot = 2; this.spin = 0; this.swapT = 0.35; this.reloadT = 0; sfx("powerGun"); this.onEvent({ k: "power", name: GUNS[d.gun].name }); continue; }
      if (d.t > 60) d.alive = false;
      if (!shown) shown = d;
    }
    this.crateMesh.visible = !!shown; this.chuteMesh.visible = !!shown && !shown.landed;
    if (shown) { this.crateMesh.position.set(shown.x, shown.y, shown.z); this.crateMesh.rotation.y = this.t; this.chuteMesh.position.set(shown.x, shown.y, shown.z); this.chuteMesh.rotation.z = Math.sin(this.t * 1.4) * 0.08; this.blobs.add(shown.x, shown.z, 0.8); }
  }
  private updatePads(dt: number) { for (const h of this.heals) h.t = Math.max(0, h.t - dt); }

  // ---------------------------------------------------------------- powers
  ability() {
    if (this.mode !== "play" || !this.me.alive || this.abilityCd > 0 || this.cine?.kind === "intro" || this.countdown > 0) return false;
    const a = agentOf(this.agentId), id: PowerId = a.power, me = this.me, k = this.stats.powerK;
    this.abilityCd = POWERS[id].cd * this.stats.powerCd;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.onEvent({ k: "ability", name: POWERS[id].name });
    switch (id) {
      case "overdrive": this.overdrive = 6 * Math.sqrt(k); sfx("overdrive"); break;
      case "bubble": this.bubble = 5 * Math.sqrt(k); sfx("bubble"); break;
      case "blink": { const F = this.field!; let tx = me.x + fx * 10, tz = me.z + fz * 10; for (let s = 10; s > 1; s -= 1) { tx = me.x + fx * s; tz = me.z + fz * s; if (!F.hitsBox(tx, tz, 0.5)) break; } this.fx.burst(me.x, me.y + 1.2, me.z, 12, "#3AF0FF", "#FFFFFF", 3, 0, 0, false); me.x = tx; me.z = tz; F.collide(me, 0.4, me.y); this.fovKick = 8; sfx("blink"); break; }
      case "medburst": { const heal = me.maxHp * 0.5 * k; me.hp = Math.min(me.maxHp, me.hp + heal); for (const b of this.bots.list) if (b.alive && b.team === 0 && Math.hypot(b.x - me.x, b.z - me.z) < 12) { b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.5); this.fx.spark(b.x, b.y + 1.8, b.z, 6, "#3EE08F", 3); } this.fx.ring(me.x, me.z, 12, "#3EE08F", 0.7); sfx("heal"); this.num(me.x, me.y + 2.6, me.z, `+${Math.round(heal)}`, "#3EE08F", true); break; }
      case "scan": this.scanT = 8 * Math.sqrt(k); sfx("scan"); this.fx.ring(me.x, me.z, 30, "#3AF0FF", 1); break;
      case "airstrike": sfx("airstrikeCall"); for (let i = 0; i < 5; i++) this.strikes.push({ t: 1.2 + i * 0.25, x: this.aimPt.x + (Math.random() - 0.5) * 6, z: this.aimPt.z + (Math.random() - 0.5) * 6 }); break;
      case "jetpack": me.jet = 3.2; me.ground = false; me.vy = 13; sfx("jetpack"); break;
      case "cloak": this.cloakT = 6 * Math.sqrt(k); for (const b of this.bots.list) if (b.target === me) { b.target = null; b.lostT = 3; } sfx("cloak"); break;
      case "drone": Object.assign(this.drone, { t: 14 * Math.sqrt(k), x: me.x + fx * 1.5, y: me.y + 2.6, z: me.z + fz * 1.5, cd: 0.4 }); sfx("drone"); break;
      case "barrage": sfx("barrage"); for (let i = 0; i < 8; i++) { const a = (i - 3.5) * 0.08; this.addProj("rocket", me.x, me.y + 1.8, me.z, Math.sin(this.yaw + a) * 30, 6 + Math.random() * 2, Math.cos(this.yaw + a) * 30, 110 * k * this.stats.dmg, 3.6, me, 0); } break;
    }
    return true;
  }
  private updatePowers(dt: number) {
    const me = this.me;
    if (this.overdrive > 0) this.overdrive -= dt;
    if (this.bubble > 0) this.bubble -= dt;
    if (this.scanT > 0) this.scanT -= dt;
    if (this.cloakT > 0) this.cloakT -= dt;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i]; s.t -= dt;
      if (s.t <= 0) { this.addProj("airbomb", s.x, 30, s.z, 0, -40, 0, 180 * this.stats.powerK * this.stats.dmg, 5, me, 0); this.strikes.splice(i, 1); }
    }
    const D = this.drone;
    if (D.t > 0) {
      D.t -= dt; D.cd -= dt;
      D.x = damp(D.x, me.x + Math.sin(this.yaw + 0.8) * 1.6, 0.3, dt); D.z = damp(D.z, me.z + Math.cos(this.yaw + 0.8) * 1.6, 0.3, dt); D.y = damp(D.y, me.y + 2.6 + Math.sin(this.t * 3) * 0.2, 0.3, dt);
      let best: Bot | null = null, bd = 24;
      for (const b of this.bots.list) { if (!this.enemyOfMe(b)) continue; const d = Math.hypot(b.x - D.x, b.z - D.z); if (d < bd && this.field!.sees(D.x, D.y, D.z, b.x, b.y + 1.2, b.z)) { bd = d; best = b; } }
      if (best && D.cd <= 0) { D.cd = 0.35; this.fx.arc(D.x, D.y, D.z, best.x, best.y + 1.2, best.z, "#9AE8FF", 0.05); this.damageBot(best, 26 * this.stats.powerK, false, "shot"); if (Math.random() < 0.5) sfxAt("zap", D.x, D.y, D.z, { gain: 0.6 }); }
      this.droneMesh.visible = true; this.droneMesh.position.set(D.x, D.y, D.z); this.droneMesh.rotation.y = this.t * 3;
      if (D.t <= 0) { this.fx.blast(D.x, D.y, D.z, 0.4); this.droneMesh.visible = false; }
    } else this.droneMesh.visible = false;
    this.bubbleMesh.visible = this.bubble > 0 && !this.fps();
    if (this.bubbleMesh.visible) this.bubbleMesh.position.set(me.x, me.y + 1, me.z);
  }

  // ---------------------------------------------------------------- the auto-player (menu backdrop, clips, tests)
  private botT = 0; private botX = 0; private botZ = 0; private botGoal = { x: 0, z: 0 };
  private botThink(dt: number) {
    const me = this.me;
    if (this.mode === "attract") return;
    this.botT -= dt;
    if (this.botT <= 0) { this.botT = 2 + Math.random() * 2.5; this.botX = (Math.random() - 0.5) * 40; this.botZ = (Math.random() - 0.5) * 40; }
    let best: Bot | null = null, bd = 60;
    for (const b of this.bots.list) { if (!this.enemyOfMe(b) || (this.spotted.get(b.id) ?? 0) <= 0) continue; const d = Math.hypot(b.x - me.x, b.z - me.z) * (b.champ || b.bounty ? 0.45 : 1); if (d < bd) { bd = d; best = b; } }
    if (best) bd = Math.hypot(best.x - me.x, best.z - me.z);
    if (best) {
      const ey = me.y + EYE, dd = Math.max(1, Math.hypot(best.x - me.x, best.z - me.z));
      const want = Math.atan2(best.x - me.x, best.z - me.z), wantP = Math.atan2(best.y + 1.2 - ey, dd);
      this.yaw += angleTo(this.yaw, want) * Math.min(1, dt * 6); this.pitch = damp(this.pitch, clamp(wantP, -0.6, 0.6), 0.12, dt);
    }
    if (this.mode !== "play") { this.move.x = 0; this.move.y = 0; return; }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    // the round's job first (the same planner as your squadmates), else hunt or roam
    const proxy = { id: 999, team: 0, x: me.x, z: me.z, flag: me.flag, vip: false, bounty: false } as unknown as Bot;
    let wx = this.botX - me.x, wz = this.botZ - me.z;
    if (this.match.goal(proxy, this.botGoal, this.host)) { wx = this.botGoal.x - me.x; wz = this.botGoal.z - me.z; }
    else if (best) { wx = best.x - me.x; wz = best.z - me.z; }
    if (this.match.bomb.state === "dropped" && this.match.attackers === 0 && this.round?.kind === "bomb") { wx = this.match.bomb.x - me.x; wz = this.match.bomb.z - me.z; }
    if (this.match.bomb.carrier === me) { const s = this.match.sites[0]; wx = s.x - me.x; wz = s.z - me.z; }
    if (me.flag >= 0) { const h = this.match.flags[0]; wx = h.hx - me.x; wz = h.hz - me.z; }
    const melee = this.bladeOnly();
    if (melee && best) { wx = best.x - me.x; wz = best.z - me.z; }
    else if (best && bd < 4) { wx = me.x - best.x; wz = me.z - best.z; }
    const L = Math.hypot(wx, wz) || 1;
    let dx = wx / L, dz = wz / L;
    if (L > 3 && this.field!.walkable(me.x, me.z)) { const f = this.field!.flowTo(me.x + wx, me.z + wz, this.t); const d2 = { x: 0, z: 0 }; if (this.field!.steer(f, me.x, me.z, d2)) { dx = d2.x; dz = d2.z; } }
    const go = L > 1.2 ? 0.9 : 0;
    this.move.y = clamp(dx * fx + dz * fz, -1, 1) * go; this.move.x = clamp(dx * rx + dz * rz, -1, 1) * go;
    if (this.abilityCd <= 0 && best && bd < 18) this.ability();
    if (best && bd < 22 && bd > 7 && this.nadeCd[this.nade] <= 0 && Math.random() < dt * 0.4) this.throwNade();
    if (best && bd < 2.4 && this.slashCd <= 0) this.slash();
    if (this.slot < 2 && this.ammo[this.slot] < GUNS[this.gunIn(this.slot)].mag * 0.25 && (!best || bd > 20)) this.reload();
    if (Math.random() < dt * 0.3) this.jump();
  }

  // ---------------------------------------------------------------- drawing
  private draw(dt: number, dtReal: number) {
    const me = this.me;
    this.blobs.begin();
    const tp = !this.fps() && this.mode !== "attract";
    const b = this.heroBatch!;
    b.begin();
    if (tp && (me.alive || me.deadT < 3)) {
      const p = _pose; poseReset(p);
      p.x = me.x; p.y = me.y; p.z = me.z; p.yaw = me.yaw; p.s = agentOf(this.agentId).look.big ?? 1;
      if (!me.alive) poseDie(p, me.deadT, -1);
      else if (this.mode === "clear" || (this.cine?.kind === "end" && this.cine.win)) poseDance(p, this.t, 2);
      else { if (me.slideT > 0) poseSlide(p, 1 - me.slideT / 0.62); else poseRun(p, me.ph, me.run); if (!me.ground) poseJump(p, me.vy); poseAim(p, this.pitch, !!this.gun().dual, me.recoil); p.y -= me.land * 0.12; }
      if (this.bubble > 0) { p.r = 0.8; p.g = 1.3; p.b = 1.6; }
      b.add(p);
      this.blobs.add(me.x, me.z, 0.5, me.y + 0.02);
    }
    b.end();
    const g = this.gun(), gg = this.gunGeo(g.id);
    if (tp && me.alive && this.mode !== "clear" && !(this.cine?.kind === "end" && this.cine.win)) {
      if (this.tpGun.geometry !== gg) this.tpGun.geometry = gg;
      _e.set(Math.PI / 2, 0, 0); _q.setFromEuler(_e); _m.compose(_v1.set(0, -0.6, 0.06), _q, _v2.set(1.9, 1.9, 1.9));
      this.tpGun.matrix.multiplyMatrices(b.armR, _m); this.tpGun.matrixWorldNeedsUpdate = true; this.tpGun.visible = true;
    } else this.tpGun.visible = false;
    const celebrate = this.cine?.kind === "end" ? (this.cine.win ? 0 : 1) : this.mode === "clear" ? 0 : -1;
    this.bots.draw(this.blobs, this.t, -1, celebrate);
    this.drawProjs(); this.drawHeals();
    this.blobs.end();
    this.fx.update(dt);
    this.updateCamera(dtReal);
    this.updateViewmodel(dtReal, gg, g);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.fps() && !(g.zoom > 2 && this.adsK > 0.85)) { this.renderer.clearDepth(); this.renderer.render(this.vmScene, this.vmCam); }
    this.drawOverlay();
  }
  private drawProjs() {
    for (const k of PROJ_KEYS) this.projCount.set(k, 0);
    for (const p of this.projs) {
      if (!p.alive) continue;
      const key: ProjKey = p.kind === "airbomb" ? "rocket" : p.kind;
      const m = this.projMesh.get(key)!; const i = this.projCount.get(key) ?? 0;
      if (i >= m.lit.instanceMatrix.count) continue;
      this.projCount.set(key, i + 1);
      _o.position.set(p.x, p.y, p.z); _o.rotation.set(0, 0, 0);
      if (key === "rocket" || key === "arrow") _o.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); else if (key === "star") _o.rotation.set(0, p.t * 30, 0); else _o.rotation.set(p.t * 9, p.t * 7, 0);
      _o.scale.setScalar(p.kind === "airbomb" ? 2 : 1); _o.updateMatrix();
      m.lit.setMatrixAt(i, _o.matrix); m.glow.setMatrixAt(i, _o.matrix);
    }
    for (const [k, m] of this.projMesh) { m.lit.count = m.glow.count = this.projCount.get(k) ?? 0; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }
  private drawHeals() {
    let n = 0;
    for (const h of this.heals) { if (h.t > 0) continue; _o.position.set(h.x, 0.3 + Math.sin(this.t * 2 + h.x) * 0.1, h.z); _o.rotation.set(0, this.t * 1.5, 0); _o.scale.setScalar(1); _o.updateMatrix(); this.healMesh.lit.setMatrixAt(n, _o.matrix); this.healMesh.glow.setMatrixAt(n, _o.matrix); n++; }
    this.healMesh.lit.count = this.healMesh.glow.count = n; this.healMesh.lit.instanceMatrix.needsUpdate = true; this.healMesh.glow.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the first-person arms and gun
  private place(mesh: THREE.Mesh, x: number, y: number, z: number, rx: number, ry: number, rz: number, s = 1) {
    _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); mesh.matrix.compose(_v1.set(x, y, z), _q, _v2.set(s, s, s)); mesh.matrixWorldNeedsUpdate = true;
  }
  private armTo(mesh: THREE.Mesh, ex: number, ey: number, ez: number, hx: number, hy: number, hz: number) {
    const dx = hx - ex, dy = hy - ey, dz = hz - ez, L = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / L, uy = dy / L, uz = dz / L;
    _e.set(-Math.asin(clamp(uy, -1, 1)), Math.atan2(ux, uz), 0, "YXZ"); _q.setFromEuler(_e);
    const A = 0.5, k = L / (0.54 * A);
    mesh.matrix.compose(_v1.set(hx - ux * 0.18 * A, hy - uy * 0.18 * A, hz - uz * 0.18 * A), _q, _v2.set(A, A, A * Math.max(0.6, k))); mesh.matrixWorldNeedsUpdate = true;
  }
  private updateViewmodel(dt: number, gg: THREE.BufferGeometry, g: Gun) {
    const me = this.me, show = this.fps();
    this.vmRoot.visible = show;
    if (!show) return;
    const run = me.ground ? me.run : 0;
    this.bob += dt * (4 + run * 8) * (this.sprintK > 0.5 ? 1.35 : 1);
    this.swayX = damp(this.swayX, clamp(-this.lookDX * 0.0016, -0.05, 0.05), 0.08, dt); this.swayY = damp(this.swayY, clamp(this.lookDY * 0.0016, -0.04, 0.04), 0.08, dt);
    this.lookDX = 0; this.lookDY = 0;
    this.kickZ = damp(this.kickZ, 0, 0.05, dt); this.kickR = damp(this.kickR, 0, 0.06, dt); this.flashT -= dt;
    const ads = this.adsK, sprint = this.sprintK * (1 - ads), slide = me.slideT > 0 ? 1 : 0;
    const bx = Math.sin(this.bob) * 0.012 * run * (1 - ads * 0.85), by = -Math.abs(Math.cos(this.bob)) * 0.014 * run * (1 - ads * 0.85);
    const rel = this.reloadT > 0 ? 1 - this.reloadT / this.reloadDur : -1;
    const relDip = rel >= 0 ? Math.sin(Math.min(1, rel) * Math.PI) : 0;
    const swapDip = this.swapT > 0 ? Math.sin((this.swapT / 0.35) * Math.PI) : 0;
    const bladeOnly = this.bladeOnly();
    const slashK = this.slashT > 0 ? 1 - this.slashT / BLADES[this.blade].time : bladeOnly ? -2 : -1;
    const throwK = this.throwT > 0 ? 1 - this.throwT / 0.45 : -1;
    const heavy = g.id === "minigun" || g.id === "rocket" || g.id === "popper";
    const S = 0.62;
    const narrow = clamp(this.camera.aspect / 1.3, 0.5, 1);
    const hipX = (heavy ? 0.27 : 0.24) * narrow, hipY = heavy ? -0.29 : -0.25, hipZ = heavy ? -0.66 : -0.6;
    const adsY = -(SIGHT_Y[g.id] ?? 0.1) * S - 0.004, adsZ = -0.66;
    let gx = lerp(hipX, 0, ads) + bx + this.swayX + sprint * 0.05;
    const gy = lerp(hipY, adsY, ads) + by - this.swayY - relDip * 0.1 - swapDip * 0.3 - sprint * 0.05 - slide * 0.06 - (slashK >= 0 ? Math.sin(slashK * Math.PI) * 0.3 : 0) - (throwK >= 0 ? Math.sin(throwK * Math.PI) * 0.12 : 0);
    const gz = lerp(hipZ, adsZ, ads) + this.kickZ;
    const rx = this.kickR * 0.9 + relDip * 0.45 + sprint * 0.4, ry = Math.PI + sprint * 0.6 + this.swayX * 2, rz = relDip * 0.55 + sprint * 0.25 + slide * 0.35;
    if (g.dual) gx += 0.04;
    if (this.vmGun.geometry !== gg) { this.vmGun.geometry = gg; this.vmGun2.geometry = gg; }
    this.place(this.vmGun, gx, gy, gz, -rx, ry, -rz, S);
    _v3.set(0, -0.13, 0.0).applyMatrix4(this.vmGun.matrix);
    const gunUp = slashK === -1;
    this.vmArmR.visible = gunUp;
    if (gunUp) this.armTo(this.vmArmR, 0.42 * narrow, -0.62, -0.12, _v3.x, _v3.y, _v3.z);
    const fore = g.kind === "pistol" || g.kind === "revolver" || g.kind === "throw" ? 0.02 : heavy ? 0.26 : g.kind === "bow" ? 0.0 : 0.3;
    _v3.set(g.kind === "pistol" || g.kind === "revolver" ? -0.05 : 0, -0.08, fore).applyMatrix4(this.vmGun.matrix);
    const magReach = rel >= 0 ? Math.sin(clamp((rel - 0.2) / 0.6, 0, 1) * Math.PI) : 0;
    let lx = _v3.x, ly = _v3.y - magReach * 0.12, lz = _v3.z + magReach * 0.12;
    if (throwK >= 0) { const k = Math.sin(throwK * Math.PI); lx = -0.24 + throwK * 0.08; ly = -0.3 + k * 0.2; lz = -0.62 - k * 0.1; }
    this.vmGun2.visible = !!g.dual && gunUp;
    if (g.dual && gunUp) { this.place(this.vmGun2, -gx, gy, gz + 0.02, -rx, Math.PI - this.swayX * 2, rz, S); _v3.set(0, -0.13, 0.0).applyMatrix4(this.vmGun2.matrix); lx = _v3.x; ly = _v3.y; lz = _v3.z; }
    this.vmArmL.visible = !bladeOnly || throwK >= 0;
    this.armTo(this.vmArmL, (g.dual ? -0.42 : -0.3 - ads * 0.1) * narrow, -0.68, -0.14, lx, ly, lz);
    // the blade: held ready in blade-only rounds, or a slash across from the right
    this.vmBlade.visible = slashK >= 0 || bladeOnly;
    if (this.vmBlade.visible) {
      const t0 = slashK >= 0 ? slashK : 0, k = Math.sin(t0 * Math.PI), idle = slashK < 0;
      const kx = idle ? 0.26 * narrow + bx : 0.3 - t0 * 0.55, ky = idle ? -0.3 + by : -0.24 + k * 0.12, kz = idle ? -0.52 : -0.5 - k * 0.12;
      this.place(this.vmBlade, kx, ky, kz, idle ? -0.4 + this.swayY : -0.7 + k * 0.4, idle ? Math.PI - 0.25 : Math.PI - 0.9 + t0 * 1.5, idle ? -0.3 : -1.2 + t0 * 1.3, this.blade === "karambit" ? 1.7 : this.blade === "axe" ? 1.1 : 0.95);
      this.vmGun.visible = false; this.vmArmR.visible = true; this.armTo(this.vmArmR, 0.42 * narrow, -0.62, -0.12, kx, ky - 0.02, kz + 0.06);
    } else this.vmGun.visible = true;
    const mz = MUZZLE_Z[g.id];
    _v3.set(0, 0.0, mz).applyMatrix4(this.vmGun.matrix);
    const mxp = _v3.x, myp = _v3.y, mzp = _v3.z;
    this.vmFlash.visible = this.flashT > 0 && g.kind !== "beam" && g.kind !== "bow" && g.kind !== "throw" && slashK === -1;
    if (this.vmFlash.visible) { const s = 0.7 + Math.random() * 0.5; this.place(this.vmFlash, mxp, myp, mzp - 0.03, 0, Math.PI, Math.random() * 3, s * (g.kind === "shotgun" || g.kind === "launcher" ? 1.5 : g.kind === "pistol" ? 0.75 : 1)); (this.vmFlash.material as THREE.MeshBasicMaterial).color.set(g.color).lerp(_c1.set("#FFFFFF"), 0.4); }
    this.vmFlash2.visible = this.vmFlash.visible && !!g.dual;
    if (this.vmFlash2.visible) { _v3.set(0, 0, mz).applyMatrix4(this.vmGun2.matrix); this.place(this.vmFlash2, _v3.x, _v3.y, _v3.z - 0.03, 0, Math.PI, Math.random() * 3, 0.7); }
    this.muzzle.set(mxp, myp, mzp).applyQuaternion(this.camera.quaternion).add(this.camera.position);
  }

  // ---------------------------------------------------------------- the camera
  private updateCamera(dt: number) {
    const c = this.camera, me = this.me;
    this.fovKick = damp(this.fovKick, 0, 0.08, dt);
    this.updateFov();
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.punch = damp(this.punch, 0, 0.09, dt);
    const F = this.camRay(_v1);
    const eye = this.eye(_v2);
    const run = me.ground ? me.run : 0;
    const ey = eye.y + Math.abs(Math.cos(this.bob)) * 0.04 * run * (1 - this.adsK) - me.land * 0.12;
    const pP = this.pitch + this.punch;
    let px = eye.x, py = ey, pz = eye.z;
    let lx = px + Math.sin(this.yaw) * Math.cos(pP) * 10, ly = py + Math.sin(pP) * 10, lz = pz + Math.cos(this.yaw) * Math.cos(pP) * 10;
    const tx = me.x - F.x * 4.6 - F.z * 1.0, ty = Math.max(0.6, me.y + 2.2 - F.y * 4.6), tz = me.z - F.z * 4.6 + F.x * 1.0;
    const cn = this.cine;
    if (this.photoCam) { const P = this.photoCam; px = P[0]; py = P[1]; pz = P[2]; lx = P[3]; ly = P[4]; lz = P[5]; }
    else if (this.mode === "attract") {
      // the menu: a slow orbit high over the arena, the crowd and the fight below
      const a = this.t * 0.06, R = 46;
      px = Math.sin(a) * R; pz = Math.cos(a) * R; py = 16 + Math.sin(this.t * 0.17) * 4; lx = Math.sin(a + 2.2) * 8; ly = 2; lz = Math.cos(a + 2.2) * 8;
    } else if (this.thirdPerson && !cn) { px = tx; py = ty; pz = tz; lx = tx + F.x * 10; ly = ty + F.y * 10; lz = tz + F.z * 10; }
    else if (cn) {
      const k = clamp(cn.t / cn.dur, 0, 1), e = k * k * (3 - 2 * k);
      if (cn.kind === "intro") {
        if (k < 0.48) {
          // the fly-in: high over the venue, circling down past the crowd and the screens
          const q = k / 0.48, a = 0.6 + q * 2.4, R = lerp(95, 54, q);
          px = Math.sin(a) * R; pz = Math.cos(a) * R; py = lerp(48, 18, q); lx = 0; ly = lerp(0, 4, q); lz = 0;
        } else if (k < 0.8) {
          // the lineup: dolly along the rival crew standing at their base
          const q = (k - 0.48) / 0.32, ee = q * q * (3 - 2 * q);
          px = lerp(-9, 9, ee); py = 2.3; pz = -27.2; lx = lerp(-8, 8, ee); ly = 1.3; lz = -36.4;
        } else {
          // swoop down behind you to your eyes
          const q = (k - 0.8) / 0.2, ee = q * q * (3 - 2 * q);
          px = lerp(me.x, eye.x, ee); py = lerp(me.y + 9, ey, ee); pz = lerp(me.z + 10, eye.z, ee);
          lx = lerp(0, lx, ee); ly = lerp(1, ly, ee); lz = lerp(0, lz, ee);
        }
      } else if (cn.kind === "round") {
        const up = Math.sin(k * Math.PI);
        px = lerp(px, me.x - F.x * 3, up); py = py + up * 10; pz = lerp(pz, me.z - F.z * 3, up);
        lx = lerp(lx, cn.x, up); ly = lerp(ly, 1, up); lz = lerp(lz, cn.z, up);
      } else if (cn.kind === "champ") {
        const b = cn.who as Bot | null, bx = b?.x ?? cn.x, bz = b?.z ?? cn.z, by2 = b?.y ?? 0;
        const a = 0.4 + k * 0.9, R = lerp(9, 6, e);
        px = bx + Math.sin(a) * R; pz = bz + 8 + Math.cos(a) * R * 0.4; py = lerp(1.0, 2.4, e);
        lx = bx; ly = by2 + 1.8 * (b?.s ?? 1); lz = bz;
        const back = clamp((k - 0.85) / 0.15, 0, 1); px = lerp(px, eye.x, back); py = lerp(py, ey, back); pz = lerp(pz, eye.z, back);
      } else if (cn.kind === "kill") {
        // the kill cam: from where you fell, push in on whoever got you
        const b = cn.who as Bot | null, bx = b?.x ?? cn.x, bz = b?.z ?? cn.z, by2 = b?.y ?? cn.y;
        const dx = me.x - bx, dz = me.z - bz, L = Math.hypot(dx, dz) || 1;
        const R = lerp(Math.min(L, 12), 3.2, e), side = 1.6 * Math.sin(k * 2);
        px = bx + dx / L * R - dz / L * side; pz = bz + dz / L * R + dx / L * side; py = by2 + 1.6 + (1 - e) * 1.2;
        lx = bx; ly = by2 + 1.4; lz = bz;
      } else if (cn.kind === "end") {
        // the round's over: orbit the winners celebrating
        let cx = me.x, cz = me.z;
        if (!cn.win) { let n = 0, sx = 0, sz = 0; for (const b of this.bots.list) if (b.alive && b.team !== 0) { sx += b.x; sz += b.z; n++; } if (n) { cx = sx / n; cz = sz / n; } }
        const a = cn.a + Math.PI + k * 1.6, R = 5 + k * 5;
        px = cx + Math.sin(a) * R; pz = cz + Math.cos(a) * R; py = 1.6 + k * 4; lx = cx; ly = 1.3; lz = cz;
      } else if (cn.kind === "clear") {
        const a = cn.a + Math.PI + k * 2.4, R = 4 + k * 8;
        px = me.x + Math.sin(a) * R; pz = me.z + Math.cos(a) * R; py = 1.4 + k * 7; lx = me.x; ly = 1.3 + me.y; lz = me.z;
      } else if (cn.kind === "final") {
        const a = cn.a + k * 1.4, R = 6;
        px = cn.x + Math.sin(a) * R; pz = cn.z + Math.cos(a) * R; py = 2.4 + k; lx = cn.x; ly = 1.2; lz = cn.z;
      }
    } else if (!me.alive && this.mode === "play") {
      // knocked out with no respawn (bomb / elimination): watch a squadmate
      let s = me.spec; if (!s || !s.alive) { s = null; for (const b of this.bots.list) if (b.alive && b.team === 0 && !b.vip) { s = b; break; } me.spec = s; }
      if (s) { const a = s.yaw + Math.PI; px = s.x + Math.sin(a) * 4.2; pz = s.z + Math.cos(a) * 4.2; py = s.y + 2.6; lx = s.x + Math.sin(s.yaw) * 6; ly = s.y + 1.4; lz = s.z + Math.cos(s.yaw) * 6; }
      else { px = me.x + 3; py = me.y + 10; pz = me.z + 3; lx = me.x; ly = me.y; lz = me.z; }
    }
    // third-person shots stay out of walls: lift the camera over anything it would sit inside
    if ((cn || this.mode === "attract" || !me.alive) && !this.photoCam && this.field) { let n = 0; while (this.field.solidAt(px, py, pz) && n++ < 8) py += 1.2; }
    const fpsNow = !cn && this.mode === "play" && me.alive && !this.photoCam;
    const hl = fpsNow || this.camSnap ? 0 : 0.08;
    if (hl === 0) { this.camPos.set(px, py, pz); this.camLook.set(lx, ly, lz); this.camSnap = false; }
    else {
      this.camPos.set(damp(this.camPos.x, px, hl, dt), damp(this.camPos.y, py, hl, dt), damp(this.camPos.z, pz, hl, dt));
      this.camLook.set(damp(this.camLook.x, lx, hl, dt), damp(this.camLook.y, ly, hl, dt), damp(this.camLook.z, lz, hl, dt));
      if (this.photoCam || (cn && (cn.kind === "intro" || cn.kind === "kill" || cn.kind === "final"))) { this.camPos.set(px, py, pz); this.camLook.set(lx, ly, lz); }
    }
    const s = this.shake * (fpsNow ? 0.12 : 0.35);
    c.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z + (Math.random() - 0.5) * s);
    c.lookAt(this.camLook);
    if (fpsNow) c.rotateZ(-this.move.x * 0.018 * (1 - this.adsK) + Math.sin(this.bob * 0.5) * 0.004 * run + (me.slideT > 0 ? 0.06 : 0));
    c.updateMatrixWorld();
    _fwd.set(0, 0, -1).applyQuaternion(c.quaternion); _right.set(1, 0, 0).applyQuaternion(c.quaternion); _up.set(0, 1, 0).applyQuaternion(c.quaternion);
    ear.x = c.position.x; ear.y = c.position.y; ear.z = c.position.z; ear.rx = _right.x; ear.rz = _right.z;
  }

  // ---------------------------------------------------------------- the 2D layer: numbers, name tags, hit markers, the radar, arrows
  private project(x: number, y: number, z: number, out: THREE.Vector3) { out.set(x, y, z).project(this.camera); return out.z < 1 && out.z > -1; }
  private drawOverlay() {
    const o = this.octx, W = this.w, Hh = this.h, me = this.me;
    o.clearRect(0, 0, W, Hh);
    if (this.mode === "attract") return;
    o.textAlign = "center"; o.textBaseline = "middle";
    // name tags: your squad always, rivals when spotted
    const lineup = this.cine?.kind === "intro" && this.cine.t / this.cine.dur > 0.47 && this.cine.t / this.cine.dur < 0.8;
    if (!this.cine || lineup || this.cine.kind === "champ" || this.cine.kind === "end" || this.cine.kind === "kill") for (const b of this.bots.list) {
      if (!b.alive || b.vip && !b.alive) continue;
      const mate = b.team === 0 && !this.match.ffa;
      const sp = this.spotted.get(b.id) ?? 0;
      if (lineup && mate) continue;
      if (!mate && sp <= 0 && !b.champ && !lineup && !(this.cine?.kind === "kill" && this.cine.who === b)) continue;
      const d = Math.hypot(b.x - me.x, b.z - me.z); if (d > (mate ? 60 : 50) && !b.champ && !lineup) continue;
      if (!this.project(b.x, b.y + 2.25 * b.s + 0.15, b.z, _v1)) continue;
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * Hh;
      const a = lineup ? 1 : clamp(1.4 - d / 45, 0.45, 1) * (mate ? 0.9 : Math.min(1, sp + 0.2));
      o.globalAlpha = a;
      const col = b.champ || b.bounty || b.vip ? GOLD : mate ? "#7CC4FF" : this.match.ffa ? b.color : "#FF6A6A";
      o.font = `800 ${b.champ ? 14 : 12}px var(--font-rv, monospace)`;
      const label = (b.champ ? "👑 " : b.bounty ? "💰 " : b.vip ? "⭐ " : "") + b.name;
      o.fillStyle = "rgba(0,0,0,0.65)"; o.fillText(label, sx + 1.5, sy + 1.5); o.fillStyle = col; o.fillText(label, sx, sy);
      if (!mate || b.vip || b.champ) { const bw = b.champ ? 60 : 34, hp = b.hp / b.maxHp; o.fillStyle = "rgba(0,0,0,0.6)"; o.fillRect(sx - bw / 2 - 1, sy + 8, bw + 2, 5); o.fillStyle = b.champ || b.vip ? GOLD : col; o.fillRect(sx - bw / 2, sy + 9, bw * hp, 3); }
      if (mate && !b.vip) { o.fillStyle = "#7CC4FF"; o.beginPath(); o.moveTo(sx - 4, sy + 9); o.lineTo(sx + 4, sy + 9); o.lineTo(sx, sy + 14); o.closePath(); o.fill(); }
    }
    o.globalAlpha = 1;
    for (const n of this.nums) {
      if (!n.alive) continue;
      n.t += 1 / 60; if (n.t > 0.9) { n.alive = false; continue; }
      if (!this.project(n.x, n.y + n.t * 1.4, n.z, _v1)) continue;
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * Hh, a = 1 - Math.max(0, n.t - 0.5) / 0.4;
      o.globalAlpha = a; o.font = `800 ${n.big ? 22 : 15}px var(--font-rv, monospace)`;
      o.fillStyle = "rgba(0,0,0,0.6)"; o.fillText(n.text, sx + 2, sy + 2); o.fillStyle = n.color; o.fillText(n.text, sx, sy);
    }
    o.globalAlpha = 1;
    if (this.mode !== "play" || this.cine || !me.alive) return;
    if (this.hitMark > 0) {
      const cx = W / 2, cy = Hh / 2, r = 9 + (1 - this.hitMark) * 6;
      o.strokeStyle = this.killMark > 0.5 ? `rgba(255,60,60,${this.hitMark})` : this.hitHead ? `rgba(255,210,63,${this.hitMark})` : `rgba(255,255,255,${this.hitMark})`; o.lineWidth = this.killMark > 0.5 ? 4 : 3;
      o.beginPath(); for (const [ax, ay] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.moveTo(cx + ax * r, cy + ay * r); o.lineTo(cx + ax * (r + 8), cy + ay * (r + 8)); } o.stroke();
    }
    if (this.hurtT > 0) {
      const a = this.hurtDir, cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) * 0.3;
      o.strokeStyle = `rgba(255,40,40,${this.hurtT * 0.8})`; o.lineWidth = 10; o.beginPath(); o.arc(cx, cy, R, -Math.PI / 2 - a - 0.35, -Math.PI / 2 - a + 0.35); o.stroke();
    }
    // objective markers and arrows
    this.match.targets(_targets, me);
    let shown = 0;
    for (const t of _targets) {
      const on = this.project(t.x, 2.6, t.z, _v1);
      const sx = (_v1.x * 0.5 + 0.5) * W, sy = (-_v1.y * 0.5 + 0.5) * Hh;
      const d = Math.round(Math.hypot(t.x - me.x, t.z - me.z));
      if (on && sx > 30 && sx < W - 30 && sy > 50 && sy < Hh - 50) {
        o.fillStyle = "rgba(0,0,0,0.55)"; o.fillRect(sx - 19, sy - 23, 38, 30);
        o.strokeStyle = t.c; o.lineWidth = 2; o.strokeRect(sx - 19, sy - 23, 38, 30);
        o.fillStyle = t.c; o.font = "800 11px var(--font-rv, monospace)"; o.fillText(t.label, sx, sy - 13); o.fillStyle = "#FFFFFF"; o.font = "700 10px var(--font-rv, monospace)"; o.fillText(`${d}m`, sx, sy);
        continue;
      }
      if (shown++ >= 3) continue;
      const a = Math.atan2(t.x - me.x, t.z - me.z) - this.yaw;
      const cx = W / 2, cy = Hh / 2, R = Math.min(W, Hh) * 0.38, ax = cx - Math.sin(a) * R, ay = cy - Math.cos(a) * R;
      o.save(); o.translate(ax, ay); o.rotate(-a); o.fillStyle = t.c; o.strokeStyle = "rgba(0,0,0,0.6)"; o.lineWidth = 2;
      o.beginPath(); o.moveTo(0, -14); o.lineTo(10, 6); o.lineTo(0, 2); o.lineTo(-10, 6); o.closePath(); o.fill(); o.stroke(); o.restore();
    }
    // the radar
    const portrait = W / Hh < 0.8, R = this.touch ? 42 : 60, rx = W - R - 14, ry = (portrait ? 112 : this.touch ? 70 : 150) + R;
    o.save();
    o.beginPath(); o.arc(rx, ry, R, 0, Math.PI * 2); o.fillStyle = "rgba(8,12,22,0.62)"; o.fill(); o.strokeStyle = "rgba(58,240,255,0.45)"; o.lineWidth = 2; o.stroke(); o.clip();
    const sc = R / 38, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const plot = (x: number, z: number, r: number, c: string) => { const dx = x - me.x, dz = z - me.z; const px = -(dx * cy - dz * sy) * sc, pz = -(dx * sy + dz * cy) * sc; o.fillStyle = c; o.fillRect(rx + px - r, ry + pz - r, r * 2, r * 2); };
    for (const t of _targets) plot(t.x, t.z, 4, t.c);
    for (const b of this.bots.list) { if (!b.alive) continue; const mate = b.team === 0 && !this.match.ffa; if (!mate && (this.spotted.get(b.id) ?? 0) <= 0) continue; plot(b.x, b.z, b.champ ? 4 : 2.5, b.vip || b.champ || b.bounty ? GOLD : mate ? "#5AB8FF" : "#FF4A4A"); }
    for (const d of this.drops) if (d.alive) plot(d.x, d.z, 3.5, "#FFD23F");
    o.fillStyle = "#FFFFFF"; o.beginPath(); o.moveTo(rx, ry - 7); o.lineTo(rx + 5, ry + 5); o.lineTo(rx - 5, ry + 5); o.closePath(); o.fill();
    o.restore();
  }

  // ---------------------------------------------------------------- the HUD
  private emitHud() {
    const plan = this.plan, me = this.me, r = this.round, F = this.field;
    const inf = r ? this.match.info(this.host) : null;
    const nade = NADES[this.nade], ab = POWERS[agentOf(this.agentId).power], g = this.gun();
    const ch = this.match.champ;
    this.onHud({
      mode: this.mode, stage: this.stage, title: plan.title, arena: F?.w.name ?? "", accent: F?.w.accent ?? "#3AF0FF", crew: CREWS[plan.crew].name,
      round: this.roundI, rounds: plan.rounds.length, roundName: r?.name ?? "", goal: r?.goal ?? "", kind: r?.kind ?? "tdm",
      us: inf?.us ?? 0, them: inf?.them ?? 0, target: inf?.target ?? 1, mine: inf?.mine ?? "", theirs: inf?.theirs ?? "", line: inf?.line ?? "", prog: inf?.prog ?? 0, carry: inf?.carry ?? "", plant: inf?.plant ?? 0, zones: inf?.zoneOwners ?? [],
      hp: Math.round(me.hp), maxHp: Math.round(me.maxHp), shield: Math.max(this.bubble, me.inv > 0 && me.alive ? me.inv : 0), streak: me.streak, kills: this.stageKills, deaths: me.deaths, coins: this.coins,
      slot: this.slot, slots: [GUNS[this.gunIn(0)], GUNS[this.gunIn(1)]].map((x) => ({ name: x.name, color: x.color })),
      power: this.power ? { name: GUNS[this.power.id].name, color: GUNS[this.power.id].color, t: this.power.t / POWER_TIME } : null, blade: BLADES[this.blade].name,
      ammo: this.bladeOnly() ? null : this.slot < 2 ? { mag: this.overdrive > 0 ? 999 : this.ammo[this.slot], max: g.mag, reload: this.reloadT > 0 ? 1 - this.reloadT / this.reloadDur : -1 } : null,
      nade: { id: this.nade, icon: nade.icon, name: nade.name, ready: 1 - this.nadeCd[this.nade] / (nade.cd * this.stats.nadeCd) },
      ability: { name: ab.name, icon: ab.icon, ready: this.abilityCd <= 0 ? 1 : 1 - this.abilityCd / (ab.cd * this.stats.powerCd), active: this.overdrive > 0 || this.bubble > 0 || this.scanT > 0 || this.cloakT > 0 || this.drone.t > 0 || me.jet > 0 },
      champ: ch && ch.alive ? { name: ch.name, hp: ch.hp / ch.maxHp } : null, vip: this.match.vip ? this.match.vip.hp / this.match.vip.maxHp : -1,
      aimOn: this.aimOn, scope: g.zoom > 2 && this.adsK > 0.85 && this.fps(), ads: this.adsK > 0.5, alive: me.alive,
      respawn: !me.alive && this.match.respawns ? Math.max(0, 3.4 - me.deadT) : -1, spectate: !me.alive && !this.match.respawns ? (me.spec?.name ?? "") : "",
      countdown: this.countdown, flash: this.flashed, sliding: me.slideT > 0,
      cine: this.cine && this.cine.kind !== "final" ? this.cine.kind : "",
    });
  }
  /** the scoreboard (pulled by the UI while it's open) */
  board() {
    const rows = [{ name: "You", team: 0, kills: this.match.ffa ? this.me.kills : this.stageKills, deaths: this.me.deaths, me: true, color: "#3AF0FF" }];
    for (const b of this.bots.list) if (!b.vip && !b.clone) rows.push({ name: b.name, team: b.team === 0 ? 0 : 1, kills: b.kills, deaths: b.deaths, me: false, color: b.team === 0 && !this.match.ffa ? BLUE : b.champ ? GOLD : b.color });
    rows.sort((a, b) => b.kills - a.kills);
    return { ffa: this.match.ffa, rows, crew: CREWS[this.plan.crew].name };
  }

  dispose() {
    this.stop(); this.gov.dispose();
    this.field?.dispose(); this.bots.dispose(); this.match.dispose(); this.fx.dispose(); this.blobs.dispose(); this.heroBatch?.dispose();
    for (const g of this.gunGeos.values()) g.dispose();
    for (const m of [...this.projMesh.values(), this.healMesh]) { m.lit.geometry.dispose(); m.glow.geometry.dispose(); m.lit.dispose(); m.glow.dispose(); }
    this.vmArmR.geometry.dispose(); this.vmArmL.geometry.dispose(); this.vmBlade.geometry.dispose(); this.vmFlash.geometry.dispose(); (this.vmFlash.material as THREE.Material).dispose();
    this.bubbleMesh.geometry.dispose(); (this.bubbleMesh.material as THREE.Material).dispose();
    this.mats.lit.dispose(); this.mats.glow.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    const w = window as unknown as { __rivals?: Game };
    if (w.__rivals === this) delete w.__rivals;
  }
}
void AGENTS; void RED;
