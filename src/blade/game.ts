// Stormblade Royale — the game. You are a champion on a dark-fantasy battlefield seen from above. Move with the stick
// (or WASD), and your attack aims itself at the nearest enemy (or at the mouse): melee weapons cut in wide glowing arcs,
// guns, bows and magic shoot; hold the attack to charge and let go to dash-strike through them. Every champion has a
// special power, and bombs are thrown where you aim. Each stage is a campaign of battle rings: royales where rival
// champions fight each other and you while the storm closes in, monster hordes, the crown circle, treasure hunts,
// sieges on dark obelisks, duels with warlords, and a boss. Kills give gold and experience (you level up within the
// stage), chests hold gold, gems, potions, power-ups, bombs and power weapons. When a ring is won the road lights up to
// the next one; the camera sweeps in for every stage, circles the last champion standing and looks up at every boss.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { Arena } from "./arena";
import { MOB_STATS, bossStagger, face, think } from "./ai";
import { Blasts, Fx } from "./fx";
import { BOMBS, CHAMPS, WEAPONS, bombCap, champOf, hpOf, magnetR, weaponOf, type BombId, type ChampId, type UpgradeId, type WeaponId } from "./gear";
import { bossModel, champModel, lootModel, mobModel, weaponModel, type Build } from "./models";
import { Batch, RigBatch, newPose, poseAim, poseCast, poseCharge, poseDash, poseDie, poseFlap, poseFlinch, poseQuad, poseReset, poseSlam, poseSwing, poseWalk, rigMaterial } from "./rig";
import { START_LIVES } from "./save";
import { sfx } from "./sound";
import { power, rng, stagePlan, warlordName, whereOf, type RoundPlan, type StagePlan } from "./stages";
import { realmOf, type BossKind, type MobKind, type Realm } from "./realms";
import { glowTex, puffTex } from "./art/kit";

export type Mode = "attract" | "intro" | "play" | "down" | "travel" | "stageEnd";
export type PowerId = "rage" | "haste" | "shield" | "vamp" | "magnet" | "giant";
export const POWER_SECS: Record<PowerId, number> = { rage: 10, haste: 10, shield: 8, vamp: 12, magnet: 15, giant: 9 };
const POWERS: PowerId[] = ["rage", "haste", "shield", "vamp", "magnet", "giant"];
export const POWER_COLOR: Record<PowerId, string> = { rage: "#ff3a3a", haste: "#5aff8a", shield: "#5ad8ff", vamp: "#c83a5a", magnet: "#b06aff", giant: "#ff9a2a" };
const POWER_NAME: Record<PowerId, string> = { rage: "Rage", haste: "Haste", shield: "Shield", vamp: "Bloodthirst", magnet: "Gold magnet", giant: "Giant" };
const RIVAL_NAMES = ["Grimfang", "Vesper", "Torvald", "Kael", "Nyra", "Bram", "Hask", "Zenna", "Morrow", "Duke Pale", "Raskal", "Ivy", "Ulric", "Sera", "Gorm", "Lyra", "Fenn", "Dagna", "Orik", "Mirel", "Thane", "Brisa", "Korr", "Wren"];
const LIVERIES: [string, string][] = [["#3a6ac8", "#e8e4dc"], ["#3aa85a", "#d8a84a"], ["#8a3ac8", "#7ae8ff"], ["#c8a83a", "#2a2a30"], ["#c83a8a", "#f0dcc8"], ["#3ac8c8", "#2a3a4a"], ["#e8742a", "#3a2a22"], ["#6a6e78", "#ff3a3a"], ["#2a2a3a", "#ffcf3a"], ["#a8402a", "#9af2ff"]];

export interface Hud {
  stage: number; stageName: string; where: string; round: number; rounds: number; kind: RoundPlan["kind"]; title: string; prog: number; progText: string;
  hp: number; maxHp: number; level: number; xp: number; lives: number; coins: number; bombs: number; bombCap: number; bomb: BombId; weapon: WeaponId; weaponName: string; powerWeapon: number;
  spec: number; specName: string; charge: number; powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; mode: Mode; remix: boolean; alive: number; storm: boolean;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; where: string; rounds: number; fresh: boolean; restart: boolean }
  | { k: "round"; no: number; of: number; title: string; hint: string; kind: RoundPlan["kind"] }
  | { k: "roundDone"; no: number; coins: number; crown: boolean } | { k: "stageDone"; n: number; name: string; coins: number }
  | { k: "fail"; why: string } | { k: "down"; lives: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: string } | { k: "kill"; text: string } | { k: "level"; n: number } | { k: "radio"; text: string };
export interface GameOptions {
  stage: number; round: number; level: number; lives: number; coins: number; bombs: number; autoAttack: boolean;
  champ: ChampId; weapon: WeaponId; weapons: WeaponId[]; bomb: BombId; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void; onBombs: (n: number) => void;
  onCheckpoint: (stage: number, round: number, level: number) => void; onKills?: (n: number) => void; onWeapon?: (w: WeaponId) => void; onCrown?: () => void;
}

export interface Unit {
  on: boolean; id: number; kind: "champ" | "mob" | "boss"; team: number; champ: ChampId; mob: MobKind | null; boss: BossKind | null; name: string; elite: boolean;
  x: number; z: number; y: number; vx: number; vz: number; face: number; speed: number; r: number; scale: number;
  hp: number; max: number; level: number; dmgMul: number; weapon: WeaponId;
  atkCD: number; atkT: number; atkDir: number; charging: boolean; chargeT: number; dashT: number; dashCD: number; specCD: number; castT: number;
  flash: number; freeze: number; burn: number; stun: number; dead: boolean; deadT: number; think: number; target: number; flee: number; aimX: number; aimZ: number;
  haste: number; st: number; stT: number; lunge: number; move: number; staggers: number; ph: number; value: number; recoil: number; a: THREE.Color; b: THREE.Color; hitBy: number; swing: number;
}
interface Shot { on: boolean; x: number; y: number; z: number; vx: number; vz: number; life: number; dmg: number; pierce: number; splash: number; kind: number; team: number; owner: number; col: THREE.Color; hits: number[]; seek: number }
interface Item { on: boolean; kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; val: number; pw: PowerId; weapon: WeaponId }
interface Obj { on: boolean; kind: "chest" | "great" | "obelisk" | "crown"; x: number; z: number; hp: number; max: number; hit: number; t: number; cd: number }
interface Warn { on: boolean; x: number; z: number; r: number; t: number; max: number; dmg: number; src: number; line: boolean; ang: number; len: number; quiet: boolean }
interface Slash { on: boolean; x: number; z: number; y: number; ang: number; arc: number; r: number; t: number; col: THREE.Color; dir: number }
interface Pop { x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
interface Bomb { on: boolean; kind: BombId | "bomblet"; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
type Cine = { kind: "intro" | "crown" | "boss" | "bossDown" | "down" | "stagger" | "level"; t: number; dur: number; x: number; z: number };

const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
const out2 = { x: 0, z: 0 };

export class Game {
  // ---- engine
  readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  private quality: Quality; private pr: number; private gov: FrameGovernor; phone: boolean; private reduced: boolean;
  private hemi: THREE.HemisphereLight; private sunL: THREE.DirectionalLight; private amb: THREE.AmbientLight;
  private w = 1; private h = 1; private dpr = 1; private raf = 0; private last = 0; private running = false;
  // ---- world
  plan!: StagePlan; realm!: Realm; arena: Arena | null = null; private centers: { x: number; z: number; r: number }[] = [];
  private rigs = new Map<string, RigBatch>(); private builds = new Map<string, Build>(); private weaponB = new Map<string, Batch>();
  private rigMat = rigMaterial(); private lootMat = rigMaterial("blade-loot"); private loot: Batch[] = []; fx: Fx; glow: Fx; blasts: Blasts;
  private slashMesh: THREE.InstancedMesh; private slashCol: THREE.InstancedBufferAttribute; private slashP: THREE.InstancedBufferAttribute; private warnMesh: THREE.InstancedMesh; private shotMesh: THREE.InstancedMesh; private ringMesh: THREE.InstancedMesh; private crownMesh: THREE.Mesh;
  // ---- state
  mode: Mode = "attract"; stage = 1; roundI = 0; round!: RoundPlan; time = 0; private slow = 1; cine: Cine | null = null;
  units: Unit[] = []; hero!: Unit; private idN = 0; private shots: Shot[] = []; private items: Item[] = []; private objs: Obj[] = []; private warns: Warn[] = []; private slashes: Slash[] = []; private pops: Pop[] = []; private bombsL: Bomb[] = [];
  ring = { x: 0, z: 0, r: 24 }; stormR = 0; private rivalsLeft = 0; private dropT = 0; private stormT = 0; private roundT = 0; private spawnT = 0; private progDone = 0; private hillT = 0; private roundOver = false; private bossU: Unit | null = null; private bossName = "";
  lives = START_LIVES; coins = 0; bombs = 3; kills = 0; level = 1; xp = 0; assist = 1;
  powers: Record<PowerId, number> = { rage: 0, haste: 0, shield: 0, vamp: 0, magnet: 0, giant: 0 };
  private powerWeapon: WeaponId | null = null; private powerWeaponT = 0; private inv = 0; private endT = 0; private shakeK = 0; private hudT = 0; private coinT = 0; private stormHurtT = 0; private combo = 0; private comboT = 0;
  dmgK = 1; hpK = 1; mobSpeedK = 1; private dmgMul = 1;
  // ---- input
  keys = new Set<string>(); stickX = 0; stickZ = 0; attackHeld = false; private attackDownT = -1; autoAttack = false; autopilot = false; private mouseX = 0; private mouseZ = 0; private mouseT = -9;
  // ---- camera
  private camPos = new THREE.Vector3(0, 18, 14); private camLook = new THREE.Vector3(); private zoom = 0;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone();
    this.reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality); this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = "sb-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "sb-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.5, 900);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.3); this.scene.add(this.amb);
    this.sunL = new THREE.DirectionalLight(0xffffff, 1.6); this.scene.add(this.sunL); this.scene.add(this.sunL.target);
    if (this.renderer.shadowMap.enabled) { this.sunL.castShadow = true; const s = this.sunL.shadow; s.mapSize.set(this.quality === "high" ? 1536 : 1024, this.quality === "high" ? 1536 : 1024); s.camera.left = -26; s.camera.right = 26; s.camera.top = 26; s.camera.bottom = -26; s.camera.near = 1; s.camera.far = 90; s.bias = -0.0008; s.normalBias = 0.04; }
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 400 : 900, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 500 : 1100, true);
    this.blasts = new Blasts(this.scene, this.quality === "low" ? 60 : 110); this.blasts.glow = this.glow;
    for (let k = 0; k <= 10; k++) this.loot.push(new Batch(lootModel(k), this.lootMat, k === 3 ? 220 : k === 10 ? 160 : 24, this.scene, k <= 2));
    // slash arcs: a flat crescent, additive
    // a crescent bent in the vertex shader (arc width per instance) whose bright head sweeps across it
    const sg = new THREE.PlaneGeometry(1, 1, 28, 1);
    this.slashCol = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.slashP = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute("iCol", this.slashCol); sg.setAttribute("iP", this.slashP);
    const slashMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 iCol; attribute vec3 iP; varying vec2 vUv; varying vec3 vC; varying float vK;
        void main(){ vUv = vec2(iP.z > 0.0 ? uv.x : 1.0 - uv.x, uv.y); vC = iCol; vK = iP.y;
          float a = (uv.x - 0.5) * iP.x, r = mix(0.4, 1.0, uv.y);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(sin(a) * r, uv.y * 0.12, cos(a) * r, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vC; varying float vK;
        void main(){ float head = vK * 1.4, x = vUv.x;
          float trail = smoothstep(head - 0.8, head, x) * (1.0 - smoothstep(head, head + 0.04, x));
          float edge = pow(vUv.y, 1.6) * (1.0 - smoothstep(0.93, 1.0, vUv.y));
          float a = trail * edge * (1.0 - smoothstep(0.65, 1.0, vK));
          vec3 c = mix(vC, vec3(1.0, 0.98, 0.9), smoothstep(0.72, 0.92, vUv.y) * 0.75);
          gl_FragColor = vec4(c * 1.9, a); }`,
    });
    this.slashMesh = new THREE.InstancedMesh(sg, slashMat, 48); this.slashMesh.frustumCulled = false; this.slashMesh.count = 0; this.slashMesh.renderOrder = 5; this.slashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(this.slashMesh);
    const wg = new THREE.CircleGeometry(1, 32); wg.rotateX(-Math.PI / 2);
    this.warnMesh = new THREE.InstancedMesh(wg, new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }), 40); this.warnMesh.frustumCulled = false; this.warnMesh.count = 0; this.warnMesh.renderOrder = 2; this.warnMesh.setColorAt(0, tmpC.setRGB(1, 1, 1)); this.scene.add(this.warnMesh);
    this.shotMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 240); this.shotMesh.frustumCulled = false; this.shotMesh.count = 0; this.shotMesh.setColorAt(0, tmpC.setRGB(1, 1, 1)); this.scene.add(this.shotMesh);
    const rg = new THREE.RingGeometry(0.85, 1, 40); rg.rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), 40); this.ringMesh.frustumCulled = false; this.ringMesh.count = 0; this.ringMesh.renderOrder = 3; this.ringMesh.setColorAt(0, tmpC.setRGB(1, 1, 1)); this.scene.add(this.ringMesh);
    const cg = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); this.crownMesh = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })); this.crownMesh.visible = false; this.scene.add(this.crownMesh);
    for (let i = 0; i < 70; i++) this.units.push(blankUnit());
    for (let i = 0; i < 240; i++) this.shots.push({ on: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, life: 0, dmg: 0, pierce: 0, splash: 0, kind: 0, team: 0, owner: 0, col: new THREE.Color(), hits: [-1, -1, -1, -1, -1, -1, -1], seek: 0 });
    for (let i = 0; i < 260; i++) this.items.push({ on: false, kind: 3, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, val: 1, pw: "rage", weapon: "cannon" });
    for (let i = 0; i < 40; i++) this.objs.push({ on: false, kind: "chest", x: 0, z: 0, hp: 1, max: 1, hit: 0, t: 0, cd: 0 });
    for (let i = 0; i < 40; i++) this.warns.push({ on: false, x: 0, z: 0, r: 1, t: 0, max: 1, dmg: 0, src: 0, line: false, ang: 0, len: 0, quiet: false });
    for (let i = 0; i < 48; i++) this.slashes.push({ on: false, x: 0, z: 0, y: 0, ang: 0, arc: 2, r: 2, t: 0, col: new THREE.Color(), dir: 1 });
    for (let i = 0; i < 24; i++) this.bombsL.push({ on: false, kind: "firebomb", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0 });
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.bombs = opts.bombs; this.autoAttack = opts.autoAttack; this.level = Math.max(1, opts.level || 1);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer); this.renderer.domElement.addEventListener("pointermove", this.onMove);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") (window as unknown as { __blade: Game }).__blade = this;
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.stickX = 0; this.stickZ = 0; this.attackHeld = false; }
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.frame(dt); this.render(); };
  render() { this.renderer.render(this.scene, this.camera); this.drawOverlay(); }
  play() { this.load(this.stage, this.roundI, "intro"); }

  // ---------------------------------------------------------------- stages and rounds
  load(n: number, round: number, mode: "attract" | "intro", restart = false) {
    this.stage = n; this.plan = stagePlan(n); this.realm = realmOf(n);
    // the road of battle rings
    const R = rng(this.plan.seed ^ 0x51ab);
    this.centers = []; let x = 0, z = 0, a = -Math.PI / 2;
    for (const rp of this.plan.rounds) { this.centers.push({ x, z, r: rp.radius }); a += (R() - 0.5) * 1.3; const step = rp.radius + 16 + R() * 8; x += Math.cos(a) * step; z += Math.sin(a) * step; }
    const road: number[] = []; for (const c of this.centers) road.push(c.x, c.z);
    this.arena?.dispose();
    this.arena = new Arena(this.realm, this.plan.mood, this.plan.seed, this.centers.map((c) => ({ x: c.x, z: c.z, r: c.r })), road, this.quality === "high" ? 2 : this.quality === "medium" ? 1 : 0);
    this.scene.add(this.arena.group);
    const L = this.arena.look;
    this.scene.fog = new THREE.Fog(L.fog, this.realm.fogNear + 10, this.realm.fogFar + 30);
    this.hemi.color.set(L.sky[1]).lerp(WHITE, 0.5); this.hemi.groundColor.set(this.realm.ground[1]).lerp(new THREE.Color(L.fog), 0.4); this.hemi.intensity = 1.15 * L.hemi;
    this.sunL.color.set(L.sun); this.sunL.intensity = 2.3 * L.light; this.amb.intensity = 0.5 * L.hemi;
    // tuning
    const d = this.plan.d;
    this.hpK = (1 + d * 7) * (n > 1200 ? 1 + (n - 1200) / 1500 : 1); this.dmgK = (1 + d * 2.6) * this.assist; this.mobSpeedK = 1 + d * 0.3; this.dmgMul = power(n);
    // clear and place the hero
    this.clearAll();
    this.roundI = Math.min(round, this.plan.rounds.length - 1);
    if (round === 0) this.level = 1;
    const c = this.centers[this.roundI];
    this.hero = this.addChamp(this.opts.champ, c.x, c.z + c.r * 0.45, 0, "You");
    this.setWeapon(this.opts.weapon);
    this.mode = mode;
    this.camPos.set(c.x, 22, c.z + 30); this.camLook.set(c.x, 0, c.z);
    if (mode === "intro") {
      this.cine = this.reduced ? null : { kind: "intro", t: 0, dur: 3.6, x: c.x, z: c.z };
      this.opts.onEvent({ k: "stage", n, name: this.plan.name, where: whereOf(this.plan), rounds: this.plan.rounds.length, fresh: round === 0, restart });
      sfx("start");
      this.startRound(this.roundI);
    } else { this.cine = null; this.round = this.plan.rounds[this.roundI]; this.ring = { ...c }; this.arena.setRing(c.x, c.z, c.r, 1); }
    this.arena.update(0, 0, this.camera, c.x, c.z);
  }
  private clearAll() {
    for (const u of this.units) u.on = false; for (const s of this.shots) s.on = false; for (const it of this.items) it.on = false; for (const o of this.objs) o.on = false;
    for (const w of this.warns) w.on = false; for (const s of this.slashes) s.on = false; for (const b of this.bombsL) b.on = false; this.pops.length = 0;
    this.fx.clear(); this.glow.clear(); this.blasts.clear(); this.bossU = null; this.stormR = 0; this.roundOver = false;
    for (const k of POWERS) this.powers[k] = 0; this.powerWeapon = null; this.powerWeaponT = 0;
  }
  startRound(i: number) {
    this.roundI = i; this.round = this.plan.rounds[i];
    const rp = this.round, c = this.centers[i];
    this.ring = { x: c.x, z: c.z, r: c.r }; this.arena?.setRing(c.x, c.z, c.r, 1);
    this.roundT = 0; this.spawnT = 1; this.progDone = 0; this.hillT = 0; this.roundOver = false; this.stormR = 0; this.stormT = 0;
    for (const o of this.objs) o.on = false;
    // clear the last ring's leftovers
    for (const u of this.units) if (u.on && u !== this.hero && !u.dead) u.on = false;
    const R = rng(this.plan.seed + i * 131);
    // chests around the ring
    const nc = 3 + Math.floor(R() * 3);
    for (let k = 0; k < nc; k++) { const a = R() * 6.28, r = c.r * (0.3 + R() * 0.55); this.addObj("chest", c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 40 * this.hpK); }
    if (rp.kind === "treasure") for (let k = 0; k < rp.goal; k++) { const a = (k / rp.goal) * 6.28 + R(), r = c.r * (0.35 + R() * 0.45); this.addObj("great", c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 600 * this.hpK); }
    if (rp.kind === "siege") for (let k = 0; k < rp.goal; k++) { const a = (k / rp.goal) * 6.28 + R() * 0.5, r = c.r * (0.45 + R() * 0.35); this.addObj("obelisk", c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 1800 * this.hpK); }
    if (rp.kind === "hill") this.addObj("crown", c.x, c.z, 1);
    { const sp: number[] = []; for (const o of this.objs) if (o.on) sp.push(o.x, o.z); this.arena?.setSpots(sp); }
    // rival champions (a royale starts with a few; the rest drop in while it lasts)
    this.rivalsLeft = 0; this.dropT = 6;
    if (rp.rivals > 0) {
      const now = rp.kind === "royale" ? Math.min(rp.rivals, this.phone ? 4 : 5) : rp.rivals;
      for (let k = 0; k < now; k++) {
        const a = (k / now) * 6.28 + R() * 0.4, r = c.r * (rp.kind === "duel" ? 0.3 : 0.7 + R() * 0.2);
        this.addRival(k, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, rp.kind === "duel", R);
      }
      this.rivalsLeft = rp.rivals - now;
      if (rp.kind === "duel") for (let k = 0; k < rp.goal; k++) { const kinds = Object.keys(rp.mobs) as MobKind[]; const a = R() * 6.28; this.spawnMob(kinds[k % kinds.length], c.x + Math.cos(a) * 6, c.z + Math.sin(a) * 6); }
    }
    this.opts.onCheckpoint(this.stage, i, this.level);
    this.opts.onEvent({ k: "round", no: i + 1, of: this.plan.rounds.length, title: rp.title, hint: rp.hint, kind: rp.kind });
    if (rp.kind === "royale") { this.stormR = c.r; this.stormT = 0; }
    if (rp.kind === "boss") this.spawnBoss();
  }
  private addRival(k: number, x: number, z: number, warlord: boolean, R: () => number) {
    const i = this.roundI, d = this.plan.d;
    const champs = CHAMPS.map((q) => q.id).filter((id) => id !== this.opts.champ);
    const id = champs[Math.floor(R() * champs.length)];
    const u = this.addChamp(id, x, z, k + 1, warlord ? warlordName(this.stage, i) : RIVAL_NAMES[(this.stage * 3 + i * 5 + k) % RIVAL_NAMES.length], LIVERIES[(k + i + this.stage) % LIVERIES.length]);
    u.level = Math.max(1, Math.round(1 + d * 12 + R() * 3 + i * 0.6));
    u.max = hpOf(champOf(id), 0) * (1.2 + d * 1.8) * (1 + u.level * 0.06) * this.hpK / (1 + d * 3) * (warlord ? 6 : 1) * (0.4 + this.assist * 0.6); u.hp = u.max;
    u.dmgMul = (0.38 + d * 1.2) * (warlord ? 1.5 : 1); u.weapon = champOf(id).weapon;
    if (warlord) { u.scale *= 1.35; u.r *= 1.3; u.elite = true; }
    u.think = 0.5 + R();
    return u;
  }
  private progress(): [number, string] {
    const rp = this.round;
    switch (rp.kind) {
      case "royale": { const a = this.aliveRivals() + this.rivalsLeft; return [1 - a / Math.max(1, rp.rivals), a > 0 ? `${a} rival${a === 1 ? "" : "s"} left` : "Victory!"]; }
      case "horde": return [this.progDone / rp.goal, `${Math.min(this.progDone, rp.goal)} / ${rp.goal}`];
      case "hill": return [this.hillT / rp.goal, `Crown ${Math.floor(Math.min(1, this.hillT / rp.goal) * 100)}%`];
      case "treasure": return [this.progDone / rp.goal, `Great chests ${Math.min(this.progDone, rp.goal)} / ${rp.goal}`];
      case "siege": return [this.progDone / rp.goal, `Obelisks ${Math.min(this.progDone, rp.goal)} / ${rp.goal}`];
      case "duel": { const w = this.units.some((u) => u.on && !u.dead && u.elite && u.kind === "champ"); return [w ? 0 : 1, w ? "Defeat the warlord" : "Victory!"]; }
      case "boss": return [this.bossU ? 1 - this.bossU.hp / this.bossU.max : 1, this.bossName];
    }
  }
  private aliveRivals() { let n = 0; for (const u of this.units) if (u.on && !u.dead && u.kind === "champ" && u.team > 0) n++; return n; }
  private roundDone() {
    if (this.roundOver) return;
    this.roundOver = true;
    const crown = this.round.kind === "royale";
    const coins = Math.round(30 * (1 + this.plan.d * 3) * (crown ? 2 : 1));
    this.coins += coins;
    this.opts.onEvent({ k: "roundDone", no: this.roundI + 1, coins, crown }); sfx(crown ? "victory" : "round_clear");
    if (crown) { this.opts.onCrown?.(); if (!this.reduced) this.cine = { kind: "crown", t: 0, dur: 2.6, x: this.hero.x, z: this.hero.z }; }
    for (const u of this.units) if (u.on && !u.dead && u !== this.hero && u.kind !== "boss") { this.burst(u.x, 1, u.z, 0xffffff, 6); u.on = false; }
    this.stormR = 0; this.arena?.setStorm(0, 0, 0);
    if (this.roundI + 1 < this.plan.rounds.length) { this.mode = "travel"; const n = this.centers[this.roundI + 1]; this.arena?.setRing(n.x, n.z, n.r, 1); }
  }

  // ---------------------------------------------------------------- units
  private addChamp(id: ChampId, x: number, z: number, team: number, name: string, liv?: [string, string]) {
    const u = this.units.find((q) => !q.on)!;
    const C = champOf(id);
    if (!this.rigs.has(id)) { const b = champModel(id); this.builds.set(id, b); this.rigs.set(id, new RigBatch(b, team === 0 ? 2 : 16, this.rigMat, this.scene, this.renderer.shadowMap.enabled)); }
    Object.assign(u, blankUnit(), { on: true, id: ++this.idN, kind: "champ", team, champ: id, name, x, z, face: Math.atan2(this.ring.x - x, this.ring.z - z), speed: 5.6 * C.speed, r: this.builds.get(id)!.r * C.size, scale: C.size, weapon: C.weapon });
    u.a.set(liv ? liv[0] : C.a); u.b.set(liv ? liv[1] : C.b);
    if (team === 0) { u.max = hpOf(C, this.opts.upgrades.health ?? 0) * (1 + (this.level - 1) * 0.07); u.hp = u.max; u.dmgMul = 1; }
    return u;
  }
  spawnMob(kind: MobKind, x: number, z: number, elite = false) {
    if (this.mobCount() >= (this.phone ? 18 : 26)) return null;
    const u = this.units.find((q) => !q.on && q !== this.bossU); if (!u) return null;
    if (!this.rigs.has(kind)) { const b = mobModel(kind); this.builds.set(kind, b); this.rigs.set(kind, new RigBatch(b, 30, this.rigMat, this.scene)); }
    const b = this.builds.get(kind)!;
    const base: Record<MobKind, number> = { skeleton: 70, imp: 50, wolf: 80, cultist: 70, golem: 320, bat: 40, spider: 75, slime: 90 };
    const p = this.ringClamp(x, z, 1);
    Object.assign(u, blankUnit(), { on: true, id: ++this.idN, kind: "mob", team: 99, mob: kind, name: "", x: p.x, z: p.z, y: b.flyer ? 1.6 : 0, speed: MOB_STATS[kind].speed, r: b.r * (elite ? 1.4 : 1), scale: elite ? 1.4 : 1, elite });
    u.max = base[kind] * this.hpK * (elite ? 6 : 1); u.hp = u.max; u.value = kind === "golem" ? 6 : kind === "cultist" ? 3 : 2; u.atkCD = 0.6 + Math.random(); u.flash = 0.25; u.a.set("#ffffff"); u.b.set("#ffffff");
    this.burst(u.x, 0.3, u.z, 0x7a5aff, 8);
    return u;
  }
  mobCount() { let n = 0; for (const u of this.units) if (u.on && !u.dead && u.kind === "mob") n++; return n; }
  summonKind(): MobKind { const l = Object.keys(this.round.mobs) as MobKind[]; return l[Math.floor(Math.random() * l.length)] ?? "skeleton"; }
  private spawnBoss() {
    const k = this.plan.boss.kind, c = this.centers[this.roundI];
    const u = this.units.find((q) => !q.on)!;
    if (!this.rigs.has(k)) { const b = bossModel(k); this.builds.set(k, b); this.rigs.set(k, new RigBatch(b, 1, this.rigMat, this.scene, this.renderer.shadowMap.enabled)); }
    const b = this.builds.get(k)!, sc = 2.3;
    Object.assign(u, blankUnit(), { on: true, id: ++this.idN, kind: "boss", team: 99, boss: k, name: this.plan.boss.name, x: c.x, z: c.z - c.r * 0.3, y: b.flyer ? 2.4 : 0, speed: 3.4, r: b.r * sc, scale: sc });
    u.max = 26000 * (1 + this.plan.d * 9) * this.dmgMul * this.assist; u.hp = u.max; u.atkCD = 3; u.face = 0;
    u.a.set("#ffffff"); u.b.set("#ffffff");
    this.bossU = u; this.bossName = this.plan.boss.name;
    if (!this.reduced) this.cine = { kind: "boss", t: 0, dur: 3, x: u.x, z: u.z };
    this.opts.onEvent({ k: "boss", name: this.bossName }); sfx("boss"); sfx("roar", { delay: 0.9 });
  }
  unit(id: number) { for (const u of this.units) if (u.on && u.id === id) return u.dead ? null : u; return null; }
  pickTarget(u: Unit, range: number, champsOnly = false): number {
    let best = 0, bd = range * range;
    for (const o of this.units) {
      if (!o.on || o.dead || o === u || o.team === u.team) continue;
      if (champsOnly && o.kind !== "champ") continue;
      if (u.kind === "champ" && o.kind === "mob" && Math.random() < 0.3) continue;
      const dx = o.x - u.x, dz = o.z - u.z; let d2 = dx * dx + dz * dz;
      if (o === this.hero && u.kind === "champ") d2 *= 0.7;
      if (d2 < bd) { bd = d2; best = o.id; }
    }
    return best;
  }
  rivalJob(u: Unit): { x: number; z: number; near: number; hit: boolean } | null {
    const rp = this.round;
    if (rp.kind === "hill") return { x: this.ring.x + Math.sin(u.id) * 1.5, z: this.ring.z + Math.cos(u.id) * 1.5, near: 1, hit: false };
    if (rp.kind === "treasure") { let best: Obj | null = null, bd = 1e9; for (const o of this.objs) { if (!o.on || o.kind !== "great") continue; const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < bd) { bd = d; best = o; } } if (best) return { x: best.x, z: best.z, near: 1.6, hit: true }; }
    return null;
  }
  private ringClamp(x: number, z: number, pad: number) {
    const dx = x - this.ring.x, dz = z - this.ring.z, d = Math.hypot(dx, dz), lim = this.ring.r - pad;
    if (d > lim) { out2.x = this.ring.x + dx / d * lim; out2.z = this.ring.z + dz / d * lim; } else { out2.x = x; out2.z = z; }
    return out2;
  }

  // ---------------------------------------------------------------- input
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Tab"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (down && !this.keys.has(c)) {
      if (c === "Space" || c === "KeyE" || c === "KeyK") this.special(this.hero);
      else if (c === "KeyQ" || c === "KeyG" || c === "KeyL") this.throwBomb();
      else if (c === "Tab" || c === "KeyR") this.swapWeapon();
      else if (c === "KeyJ") this.attackPress(true);
    }
    if (!down && c === "KeyJ") this.attackPress(false);
    if (down) this.keys.add(c); else this.keys.delete(c);
  };
  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    if (e.type === "pointerdown") { if (e.button === 0) this.attackPress(true); else if (e.button === 2) this.special(this.hero); }
    else if (e.type === "pointerup" && e.button === 0) this.attackPress(false);
  };
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    if (this.ray.ray.intersectPlane(this.plane, tmpV)) { this.mouseX = tmpV.x; this.mouseZ = tmpV.z; this.mouseT = this.time; }
  };
  attackPress(on: boolean) { if (on) { this.attackHeld = true; this.attackDownT = this.time; } else { if (this.attackHeld && this.hero?.charging && this.hero.chargeT > 0.35) this.releaseCharge(this.hero); else if (this.attackHeld && this.hero) this.attack(this.hero, false); this.attackHeld = false; if (this.hero) { this.hero.charging = false; this.hero.chargeT = 0; } } }
  setAxis(x: number, z: number) { this.stickX = x; this.stickZ = z; }

  // ---------------------------------------------------------------- the frame
  frame(rdt: number) {
    const ck = this.cine?.kind;
    const target = ck === "crown" && this.cine!.t < 1.4 ? 0.3 : ck === "bossDown" && this.cine!.t < 1.6 ? 0.3 : ck === "down" ? 0.45 : ck === "stagger" ? 0.4 : 1;
    this.slow += (target - this.slow) * Math.min(1, rdt * 10);
    const dt = rdt * this.slow; this.time += dt;
    if (this.cine) { this.cine.t += rdt; if (this.cine.t >= this.cine.dur) { const k = this.cine.kind; this.cine = null; if (k === "intro" && this.mode === "intro") this.mode = "play"; } }
    if (this.mode === "intro" && !this.cine) this.mode = "play";
    if (this.autopilot && (this.mode === "play" || this.mode === "travel")) this.bot(dt);
    if (this.mode === "play" || this.mode === "travel" || this.mode === "intro") this.heroControl(dt);
    else if (this.mode === "down") { this.endT -= rdt; if (this.endT <= 0) this.revive(); }
    else if (this.mode === "stageEnd") { this.endT -= rdt; if (this.endT <= 0) this.nextStage(); }
    if (this.mode !== "attract") {
      for (const u of this.units) {
        if (!u.on) continue;
        if (u.dead) { u.deadT += dt; if (u.deadT > 1.6) u.on = false; continue; }
        this.unitTick(u, dt);
      }
      this.separate();
      if (this.mode === "play") { this.spawn(dt); this.roundLogic(dt); }
      this.updateShots(dt); this.updateItems(dt); this.updateObjs(dt); this.updateWarns(dt); this.updateBombs(dt);
      if (this.mode === "travel") this.travel();
    }
    for (const k of POWERS) if (this.powers[k] > 0) this.powers[k] = Math.max(0, this.powers[k] - dt);
    if (this.powerWeapon) { this.powerWeaponT -= dt; if (this.powerWeaponT <= 0) { this.powerWeapon = null; this.setWeapon(this.opts.weapon); } }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.fx.update(dt); this.glow.update(dt); this.blasts.update(dt, () => 0);
    this.cameraTick(rdt);
    this.arena?.update(dt, this.time, this.camera, this.camLook.x, this.camLook.z);
    this.draw();
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.1; this.sendHud(); }
    this.coinT -= rdt; if (this.coinT <= 0) { this.coinT = 1; this.opts.onCoins(this.coins); }
  }

  // ---------------------------------------------------------------- the hero
  private get weapon() { return weaponOf(this.powerWeapon ?? this.hero.weapon); }
  setWeapon(id: WeaponId) { if (!this.hero) return; if (!this.powerWeapon) this.opts.weapon = id; this.hero.weapon = this.powerWeapon ?? id; }
  swapWeapon() { if (this.powerWeapon || !this.hero) return; const l = this.opts.weapons; if (l.length < 2) return; const i = l.indexOf(this.opts.weapon); const n = l[(i + 1) % l.length]; this.setWeapon(n); this.opts.onWeapon?.(n); sfx("equip"); this.popText(this.hero.x, 2.6, this.hero.z, weaponOf(n).name, "#ffe27a"); }
  private heroControl(dt: number) {
    const u = this.hero; if (!u || u.dead) return;
    // out of the fight for a few seconds, the champion heals
    this.calm += dt; if (this.calm > 4 && u.hp < u.max && this.mode !== "intro") u.hp = Math.min(u.max, u.hp + u.max * 0.035 * dt);
    let ix = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    let iz = (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
    if (ix === 0 && iz === 0) { ix = this.stickX; iz = this.stickZ; }
    const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
    const intro = this.mode === "intro";
    const sp = u.speed * (1 + (this.opts.upgrades.speed ?? 0) * 0.04) * (this.powers.haste > 0 ? 1.4 : 1) * (this.mode === "travel" ? 1.5 : 1) * (u.charging ? 0.55 : 1) * (intro ? 0 : 1);
    if (u.dashT <= 0) { u.vx += (ix * sp - u.vx) * Math.min(1, dt * 12); u.vz += (iz * sp - u.vz) * Math.min(1, dt * 12); }
    // aim: the mouse if it moved lately, else the nearest enemy, else where we're going
    const useMouse = this.time - this.mouseT < 2.5 && !this.autopilot;
    const w = this.weapon;
    const tg = this.nearestEnemy(u, w.kind === "melee" ? w.range + 3.5 : w.range + 2);
    if (useMouse) { u.aimX = this.mouseX; u.aimZ = this.mouseZ; } else if (tg) { u.aimX = tg.x; u.aimZ = tg.z; } else { u.aimX = u.x + Math.sin(u.face) * 4; u.aimZ = u.z + Math.cos(u.face) * 4; }
    if (u.atkT > 0 || u.charging || tg || useMouse) face(u, u.aimX - u.x, u.aimZ - u.z, dt); else if (il > 0.1) face(u, ix, iz, dt);
    // attack: held → charge; auto-attack fires at targets in reach
    if (this.attackHeld) {
      if (this.time - this.attackDownT > 0.25) { u.charging = true; u.chargeT = Math.min(1.2, u.chargeT + dt); if (Math.random() < dt * 20) this.glow.spawn(u.x, 1, u.z, 0, 1, 0, 0.3, 0.8, hex(w.color)); }
      else if (u.atkCD <= 0) this.attack(u, false);
    } else if (this.autoAttack && tg && u.atkCD <= 0 && Math.hypot(tg.x - u.x, tg.z - u.z) < (w.kind === "melee" ? w.range + tg.r + 0.3 : w.range)) this.attack(u, false);
    // things on the ground: pick up
    const mr = this.powers.magnet > 0 ? 10 : magnetR(this.opts.upgrades.magnet ?? 0);
    for (const it of this.items) {
      if (!it.on || it.t < 0.35) continue;
      const dx = u.x - it.x, dz = u.z - it.z, d2 = dx * dx + dz * dz;
      if (d2 < mr * mr && (it.kind === 3 || it.kind === 4 || it.kind === 10 || this.powers.magnet > 0)) { const d = Math.sqrt(d2) || 1; it.vx += (dx / d) * 40 * dt; it.vz += (dz / d) * 40 * dt; }
      if (d2 < (u.r + 0.5) ** 2) this.pickup(it);
    }
    if (this.inv > 0) this.inv -= dt;
    // the storm hurts
    if (this.stormR > 0 && Math.hypot(u.x - this.ring.x, u.z - this.ring.z) > this.stormR) {
      this.stormHurtT -= dt;
      if (this.stormHurtT <= 0) { this.stormHurtT = 0.5; this.hurt(u, u.max * 0.04, null, true); this.popText(u.x, 2.4, u.z, "STORM!", "#d08aff"); }
    }
  }
  private nearestEnemy(u: Unit, range: number): Unit | null {
    let best: Unit | null = null, bd = range * range;
    for (const o of this.units) { if (!o.on || o.dead || o.team === u.team) continue; const d2 = (o.x - u.x) ** 2 + (o.z - u.z) ** 2; if (d2 < bd) { bd = d2; best = o; } }
    if (!best && u === this.hero) for (const o of this.objs) { if (!o.on || o.kind === "crown") continue; const d2 = (o.x - u.x) ** 2 + (o.z - u.z) ** 2; if (d2 < Math.min(bd, 36)) { bd = d2; tmpTarget.x = o.x; tmpTarget.z = o.z; best = tmpTarget as unknown as Unit; } }
    return best;
  }

  // ---------------------------------------------------------------- unit physics and animation timers
  private unitTick(u: Unit, dt: number) {
    if (u.flash > 0) u.flash -= dt; if (u.atkCD > 0) u.atkCD -= dt; if (u.dashCD > 0) u.dashCD -= dt; if (u.specCD > 0) u.specCD -= dt; if (u.castT > 0) u.castT -= dt; if (u.haste > 0) u.haste -= dt; if (u.recoil > 0) u.recoil -= dt * 6;
    if (u.atkT > 0) { u.atkT += dt / u.swing; if (u.atkT >= 1) u.atkT = 0; }
    // a rival dropping into the royale falls from the sky and lands with a shock ring
    if (u.kind === "champ" && u.y > 0) { u.y = Math.max(0, u.y - dt * 16); if (u.y === 0) { this.burst(u.x, 0.3, u.z, hex(champOf(u.champ).glow), 18); this.ringFx(u.x, u.z, 4, hex(champOf(u.champ).glow)); this.shake(0.15); sfx("boss_slam", { pan: this.pan(u.x), gain: 0.5, rate: 1.4 }); } u.stun = Math.max(u.stun, 0.05); }
    if (u.burn > 0) { u.burn -= dt; this.damage(u, 30 * this.hpK * dt * 0.5, null, false, true); if (Math.random() < dt * 10) this.glow.spawn(u.x + (Math.random() - 0.5) * 0.6, 0.6 + Math.random(), u.z, 0, 1.5, 0, 0.4, 1, 0xff7a1a); if (u.dead) return; }
    if (u.freeze > 0) { u.freeze -= dt; u.vx *= 0.8; u.vz *= 0.8; }
    else if (u.stun > 0 && u.kind !== "boss") { u.stun -= dt; u.vx *= 0.85; u.vz *= 0.85; }
    else if (u !== this.hero) think(this, u, dt);
    if (u.kind === "boss") bossStagger(this, u);
    // dash
    if (u.dashT > 0) {
      u.dashT -= dt;
      for (const o of this.units) if (o.on && !o.dead && o.team !== u.team && o.hitBy !== u.id && Math.hypot(o.x - u.x, o.z - u.z) < o.r + u.r + 0.5) { o.hitBy = u.id; this.damage(o, this.atkDmg(u) * (1.6 + u.chargeT), u, true); o.vx += Math.sin(u.face) * 8; o.vz += Math.cos(u.face) * 8; }
      if (Math.random() < 0.7) this.fx.spawn(u.x, 0.3, u.z, 0, 0.5, 0, 0.5, 1.2, 0xb8a890, 0, 1.5, 2, 0.6);
      if (u.dashT <= 0) { u.vx *= 0.2; u.vz *= 0.2; u.chargeT = 0; }
    }
    const nx = u.x + u.vx * dt, nz = u.z + u.vz * dt;
    // scenery and the ring wall
    if (u.kind !== "boss" && !(this.builds.get(u.mob ?? "")?.flyer)) this.arena?.collide(nx, nz, u.r * 0.8, out2); else { out2.x = nx; out2.z = nz; }
    let x = out2.x, z = out2.z;
    if (this.mode === "play" && this.stormR <= 0 && !this.roundOver) { const p = this.ringClamp(x, z, u.r); x = p.x; z = p.z; }
    u.x = x; u.z = z;
    if (u.lunge <= 0 && u.dashT <= 0 && u !== this.hero) { u.vx *= 1 - Math.min(1, dt * 1.5); u.vz *= 1 - Math.min(1, dt * 1.5); }
    u.ph += Math.hypot(u.vx, u.vz) * dt * 2.2;
    // pools
    const inPool = this.arena?.inPool(u.x, u.z) ?? 0;
    if (inPool > 0 && u.kind !== "boss" && !(this.builds.get(u.mob ?? "")?.flyer)) {
      const hz = this.realm.hazard;
      if (hz === "water") { u.vx *= 0.94; u.vz *= 0.94; }
      else if (hz === "ice") { /* slippery: keep speed */ }
      else if (u === this.hero ? this.inv <= 0 : Math.random() < dt * 2) { this.hurt(u, u.max * (u === this.hero ? 0.05 : 0.03), null, true); if (u === this.hero) { this.inv = 0.4; this.popText(u.x, 2.4, u.z, hz === "lava" ? "HOT!" : "OUCH!", "#ff7a3a"); } }
    }
  }
  private separate() {
    const U = this.units;
    for (let i = 0; i < U.length; i++) {
      const a = U[i]; if (!a.on || a.dead) continue;
      for (let j = i + 1; j < U.length; j++) {
        const b = U[j]; if (!b.on || b.dead) continue;
        const dx = b.x - a.x, dz = b.z - a.z, rr = (a.r + b.r) * 0.8, d2 = dx * dx + dz * dz;
        if (d2 > rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = (rr - d) * 0.5, nx = dx / d, nz = dz / d;
        const wa = a.kind === "boss" ? 0.05 : b.kind === "boss" ? 0.95 : 0.5;
        a.x -= nx * push * (1 - wa) * 2 * 0.5; a.z -= nz * push * (1 - wa) * 2 * 0.5; b.x += nx * push * wa * 2 * 0.5; b.z += nz * push * wa * 2 * 0.5;
      }
    }
  }

  // ---------------------------------------------------------------- combat
  private atkDmg(u: Unit) {
    const w = weaponOf(u.weapon);
    if (u === this.hero) {
      const C = champOf(u.champ);
      return w.dmg * this.dmgMul * C.dmg * (1 + (this.opts.upgrades.damage ?? 0) * 0.1) * (1 + (this.level - 1) * 0.07) * (this.powers.rage > 0 ? 2 : 1) * (this.powers.giant > 0 ? 1.5 : 1);
    }
    return w.dmg * u.dmgMul * this.dmgMul * (u.kind === "champ" ? 1 : 0.6);
  }
  attack(u: Unit, charged: boolean) {
    if (u.atkCD > 0 || u.dead || u.dashT > 0) return;
    const w = weaponOf(u.weapon), rate = w.rate * (u === this.hero ? 1 + (this.opts.upgrades.speed ?? 0) * 0.04 : 0.8) * (u === this.hero && this.powers.haste > 0 ? 1.3 : 1);
    u.atkCD = 1 / rate;
    const ang = Math.atan2(u.aimX - u.x, u.aimZ - u.z); u.face = ang;
    const pan = this.pan(u.x);
    if (w.kind === "melee") {
      u.atkT = 0.001; u.atkDir = -u.atkDir || 1; u.swing = Math.min(0.42, 0.95 / rate);
      // the hit lands as the blade crosses
      const reach = w.range * (u.scale > 1.2 ? 1.2 : 1) * (u === this.hero && this.powers.giant > 0 ? 1.4 : 1);
      this.slash(u, reach, w.arc, hex(w.color));
      this.melee(u, reach, w.arc, this.atkDmg(u) * (charged ? 2 : 1), w.splash);
      sfx(w.rate > 3.5 ? "swing_fast" : w.dmg > 90 ? "swing_heavy" : "swing", { pan, rate: 0.92 + Math.random() * 0.16 });
    } else {
      u.recoil = 1; u.atkT = 0;
      const n = w.pellets, dmg = this.atkDmg(u) * (charged ? 2.4 : 1);
      for (let i = 0; i < n; i++) {
        const a = ang + (Math.random() - 0.5) * w.spread * 2;
        const kind = w.kind === "bolt" ? 0 : w.kind === "shot" ? 1 : w.kind === "magic" ? 2 : w.kind === "fire" ? 4 : 5;
        this.shoot(u, u.x + Math.sin(a) * 10, u.z + Math.cos(a) * 10, w.speed * (charged ? 1.3 : 1), dmg, kind, w.pierce + (charged ? 4 : 0), w.color, w.splash * (charged ? 1.5 : 1), w.range / w.speed * 1.1);
      }
      sfx(w.kind === "bolt" ? "bolt" : w.kind === "shot" ? (w.pellets > 1 ? "blunder" : "shot") : w.kind === "magic" ? "magic" : w.kind === "fire" ? "fireball" : "cannon", { pan, rate: 0.94 + Math.random() * 0.12 });
      this.glow.spawn(u.x + Math.sin(ang) * 1, 1.1 * u.scale, u.z + Math.cos(ang) * 1, 0, 0, 0, 0.08, 1.4, hex(w.color));
    }
  }
  /** a cut: everything in reach and in the arc in front of `u` */
  melee(u: Unit, reach: number, arc: number, dmg: number, splash = 0) {
    let hit = 0;
    for (const o of this.units) {
      if (!o.on || o.dead || o.team === u.team) continue;
      const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
      if (d > reach + o.r) continue;
      let da = Math.atan2(dx, dz) - u.face; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > arc / 2 + 0.25 && d > o.r + 0.6) continue;
      this.damage(o, dmg, u, splash > 0 || dmg > 100); hit++;
      if (o.kind !== "boss") { o.vx += dx / (d || 1) * (splash ? 9 : 4); o.vz += dz / (d || 1) * (splash ? 9 : 4); }
    }
    if (u.team !== 99) for (const o of this.objs) { if (!o.on || o.kind === "crown") continue; const d = Math.hypot(o.x - u.x, o.z - u.z); if (d < reach + 0.8) this.hitObj(o, dmg, u); }
    if (hit && u === this.hero) { sfx(dmg > 110 ? "hit_heavy" : "hit", { pan: 0, rate: 0.9 + Math.random() * 0.2 }); if (splash) this.shake(0.25); }
    return hit;
  }
  private slash(u: Unit, reach: number, arc: number, col: number) {
    const s = this.slashes.find((q) => !q.on); if (!s) return;
    s.on = true; s.x = u.x; s.z = u.z; s.y = 0.9 * u.scale; s.ang = u.face; s.arc = Math.min(Math.PI * 2, arc + 0.4); s.r = reach + 0.3; s.t = 0; s.col.setHex(col); s.dir = u.atkDir;
  }
  shoot(u: Unit, tx: number, tz: number, speed: number, dmg: number, kind: number, pierce: number, color: string, splash = 0, life = 1.6) {
    const s = this.shots.find((q) => !q.on); if (!s) return;
    const dx = tx - u.x, dz = tz - u.z, d = Math.hypot(dx, dz) || 1;
    s.on = true; s.x = u.x + dx / d * (u.r + 0.3); s.z = u.z + dz / d * (u.r + 0.3); s.y = (u.kind === "boss" ? 1.6 : 1.05) * Math.min(1.4, u.scale); s.vx = dx / d * speed; s.vz = dz / d * speed;
    s.life = life; s.dmg = dmg; s.pierce = pierce; s.splash = splash; s.kind = kind; s.team = u.team; s.owner = u.id; s.col.set(color); s.hits.fill(-1); s.seek = kind === 2 ? 1 : 0;
  }
  private updateShots(dt: number) {
    for (const s of this.shots) {
      if (!s.on) continue;
      s.life -= dt;
      if (s.seek) { const t = this.nearestFrom(s.x, s.z, s.team, 8); if (t) { const dx = t.x - s.x, dz = t.z - s.z, d = Math.hypot(dx, dz) || 1, sp = Math.hypot(s.vx, s.vz); s.vx += (dx / d * sp - s.vx) * Math.min(1, dt * 5); s.vz += (dz / d * sp - s.vz) * Math.min(1, dt * 5); } }
      s.x += s.vx * dt; s.z += s.vz * dt;
      if (s.kind === 4 && Math.random() < 0.6) this.glow.spawn(s.x, s.y, s.z, 0, 0.5, 0, 0.3, 0.9, 0xff7a1a);
      if (s.kind === 2 && Math.random() < 0.5) this.glow.spawn(s.x, s.y, s.z, 0, 0, 0, 0.25, 0.6, s.col.getHex());
      let dead = s.life <= 0;
      if (!dead) for (const o of this.units) {
        if (!o.on || o.dead || o.team === s.team || s.hits.includes(o.id)) continue;
        if ((o.x - s.x) ** 2 + (o.z - s.z) ** 2 > (o.r + 0.25) ** 2) continue;
        const src = this.unit(s.owner);
        if (s.splash > 0) { this.explode(s.x, s.z, s.splash, s.dmg, s.team, src, s.kind === 4 ? 0xff7a1a : 0); dead = true; break; }
        this.damage(o, s.dmg, src, false); this.glow.spawn(s.x, s.y, s.z, 0, 0, 0, 0.1, 1, 0xffffff);
        if (s.kind === 3 && o === this.hero) { /* enemy orb */ }
        for (let k = 0; k < s.hits.length; k++) if (s.hits[k] < 0) { s.hits[k] = o.id; break; }
        if (s.pierce-- <= 0) { dead = true; break; }
      }
      if (!dead && s.team !== 99) for (const o of this.objs) { if (!o.on || o.kind === "crown") continue; if ((o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 1.1) { this.hitObj(o, s.dmg, this.unit(s.owner)); if (s.splash) this.explode(s.x, s.z, s.splash, s.dmg, s.team, this.unit(s.owner), 0); dead = true; break; } }
      if (dead) { if (s.life <= 0 && s.splash > 0) this.explode(s.x, s.z, s.splash, s.dmg, s.team, this.unit(s.owner), s.kind === 4 ? 0xff7a1a : 0); s.on = false; }
    }
  }
  private nearestFrom(x: number, z: number, team: number, range: number) { let best: Unit | null = null, bd = range * range; for (const o of this.units) { if (!o.on || o.dead || o.team === team) continue; const d2 = (o.x - x) ** 2 + (o.z - z) ** 2; if (d2 < bd) { bd = d2; best = o; } } return best; }
  explode(x: number, z: number, r: number, dmg: number, team: number, src: Unit | null, tint: number) {
    this.blasts.boom(x, 0.6, z, Math.max(1, r * 0.4));
    if (tint) this.glow.burst(x, 0.8, z, 14, r * 2.4, 0.5, 1.4, tint);
    sfx(r > 3.5 ? "boom_big" : "boom", { pan: this.pan(x), rate: 0.9 + Math.random() * 0.2 }); this.shake(Math.min(0.6, r * 0.1));
    for (const o of this.units) { if (!o.on || o.dead || o.team === team) continue; const d = Math.hypot(o.x - x, o.z - z); if (d < r + o.r) { this.damage(o, dmg * (1 - Math.min(0.5, d / (r + 1) * 0.5)), src, true); if (o.kind !== "boss") { o.vx += (o.x - x) / (d || 1) * 8; o.vz += (o.z - z) / (d || 1) * 8; } } }
    if (team !== 99) for (const o of this.objs) if (o.on && o.kind !== "crown" && Math.hypot(o.x - x, o.z - z) < r + 0.8) this.hitObj(o, dmg, src);
  }
  hurt(u: Unit, d: number, src: Unit | null, env = false) {
    if (u.dead) return;
    if (u === this.hero) {
      if (this.mode !== "play" && this.mode !== "travel") return;
      if (this.inv > 0 && !env) return;
      if (this.powers.shield > 0 && !env) { this.glow.burst(u.x, 1, u.z, 6, 3, 0.3, 1, 0x5ad8ff); return; }
      if (u.dashT > 0) return;
      const armor = Math.min(0.7, (this.opts.upgrades.armor ?? 0) * 0.05);
      u.hp -= d * (1 - armor); u.flash = 0.12; if (!env) this.inv = 0.25; this.shake(0.3); this.calm = 0;
      sfx("hurt", { rate: 0.9 + Math.random() * 0.2 });
      if (u.hp <= 0) this.down();
      return;
    }
    this.damage(u, d, src, false);
  }
  damage(u: Unit, d: number, src: Unit | null, big: boolean, quiet = false) {
    if (u.dead || !u.on) return;
    if (u === this.hero) { this.hurt(u, d, src); return; }
    if (u.kind === "boss" && u.stun > 0) d *= 1.5;
    u.hp -= d; u.flash = 0.09;
    if (src) { u.hitBy = src.id; if (u.kind === "champ" && !u.target) u.target = src.id; }
    if (src === this.hero && !quiet) { this.popNum(u, d, big); const ls = (this.opts.upgrades.lifesteal ?? 0) * 0.008 + (this.powers.vamp > 0 ? 0.06 : 0); if (ls > 0) this.hero.hp = Math.min(this.hero.max, this.hero.hp + d * ls); }
    if (u.hp <= 0) this.kill(u, src);
  }
  private kill(u: Unit, src: Unit | null) {
    if (u.dead) return;
    u.dead = true; u.deadT = 0; u.hp = 0; u.vx *= 0.3; u.vz *= 0.3;
    const pan = this.pan(u.x);
    if (u.kind === "boss") { this.bossDown(u); return; }
    const byHero = src === this.hero;
    if (u.kind === "champ") {
      sfx("rival_down", { pan }); this.burst(u.x, 1, u.z, hex(champOf(u.champ).glow), 18);
      const killer = src && src.kind === "champ" ? (src === this.hero ? "You" : src.name) : "the storm";
      this.opts.onEvent({ k: "kill", text: `${killer} defeated ${u.name}` });
      this.dropGold(u.x, u.z, Math.round((12 + u.level * 2) * (1 + this.plan.d * 2) * (u.elite ? 4 : 1)));
      for (let i = 0; i < 2; i++) this.dropItem(4, u.x, u.z);
      if (Math.random() < 0.35) this.dropRandom(u.x, u.z);
      if (u.elite) { this.dropItem(9, u.x, u.z); this.dropItem(6, u.x, u.z); }
      if (byHero) this.gainXp(30 + u.level * 6);
    } else {
      sfx(u.mob === "skeleton" ? "bones" : u.mob === "slime" ? "squish" : "growl", { pan, rate: 1 + Math.random() * 0.3, gain: 0.7 });
      const cols = MOB_COL[u.mob!] ?? [0x888888];
      for (let i = 0; i < (this.phone ? 5 : 8); i++) this.blasts.debris(u.x + (Math.random() - 0.5), 0.6 + Math.random() * 0.6, u.z + (Math.random() - 0.5), (Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6, 0.12 + Math.random() * 0.12, cols[i % cols.length]);
      this.dropGold(u.x, u.z, Math.max(1, Math.round(u.value * (1 + this.plan.d * 2) * (u.elite ? 8 : 1))));
      if (Math.random() < 0.6) this.dropItem(10, u.x, u.z);
      const r = Math.random(); if (r < 0.004) this.dropItem(6, u.x, u.z); else if (r < 0.04) this.dropItem(5, u.x, u.z); else if (r < 0.06) this.dropRandom(u.x, u.z);
      if (byHero) this.gainXp(6 + u.value * 2);
      if (this.round.kind === "horde") this.progDone++;
    }
    if (byHero) { this.kills++; this.combo++; this.comboT = 2.5; if (this.kills % 25 === 0) this.opts.onKills?.(this.kills); }
  }
  private gainXp(n: number) {
    this.xp += n;
    const need = () => 120 + this.level * 80;
    while (this.xp >= need()) {
      this.xp -= need(); this.level++;
      const u = this.hero, C = champOf(u.champ);
      const mx = hpOf(C, this.opts.upgrades.health ?? 0) * (1 + (this.level - 1) * 0.07); u.hp = Math.min(mx, u.hp + (mx - u.max) + mx * 0.3); u.max = mx;
      this.glow.burst(u.x, 1, u.z, 24, 5, 0.7, 1.4, 0xffe27a); sfx("levelup"); this.opts.onEvent({ k: "level", n: this.level }); this.popText(u.x, 2.8, u.z, `LEVEL ${this.level}`, "#ffe27a", true);
    }
  }
  dash(u: Unit, k: number) {
    if (u.dashT > 0) return;
    u.chargeT = k; u.dashT = 0.18 + k * 0.16; u.hitBy = 0;
    const sp = 22; u.vx = Math.sin(u.face) * sp; u.vz = Math.cos(u.face) * sp; u.atkCD = 0.4;
    for (const o of this.units) if (o.on) o.hitBy = o.hitBy === u.id ? 0 : o.hitBy;
    this.slash(u, 2.6, Math.PI * 1.2, hex(weaponOf(u.weapon).color));
    sfx("dash", { pan: this.pan(u.x) });
  }
  private releaseCharge(u: Unit) {
    const w = this.weapon;
    face(u, u.aimX - u.x, u.aimZ - u.z, 1);
    if (w.kind === "melee") this.dash(u, Math.min(1, u.chargeT)); else { u.atkCD = 0; this.attack(u, true); }
    sfx("charge", { rate: 1.3 });
  }
  special(u: Unit) {
    if (!u || u.dead || u.specCD > 0 || (u === this.hero && this.mode !== "play" && this.mode !== "travel")) return;
    const C = champOf(u.champ), hero = u === this.hero;
    const mast = hero ? (this.opts.upgrades.special ?? 0) : 0;
    u.specCD = C.cd * (1 - mast * 0.06) * (hero ? 1 : 1.6);
    const dmg = this.atkDmg(u) * (2.2 + mast * 0.15), pan = this.pan(u.x), col = hex(C.glow);
    u.castT = 0.5;
    switch (C.special) {
      case "nova": this.explode(u.x, u.z, 5, dmg, u.team, u, 0xff7a1a); this.ringFx(u.x, u.z, 5, 0xff7a1a); sfx("nova", { pan }); break;
      case "blink": { const t = this.nearestEnemy(u, 12); this.burst(u.x, 1, u.z, col, 12); if (t) { u.x = t.x - Math.sin(t.face) * 1.6; u.z = t.z - Math.cos(t.face) * 1.6; u.face = Math.atan2(t.x - u.x, t.z - u.z); this.damage(t, dmg * 1.4, u, true); } else { u.x += Math.sin(u.face) * 6; u.z += Math.cos(u.face) * 6; } this.burst(u.x, 1, u.z, col, 12); sfx("blink", { pan }); break; }
      case "slam": for (const o of this.units) if (o.on && !o.dead && o.team !== u.team && Math.hypot(o.x - u.x, o.z - u.z) < 5.5) { this.damage(o, dmg, u, true); o.stun = Math.max(o.stun, 1.4); } this.ringFx(u.x, u.z, 5.5, 0x7affc8); this.blasts.boom(u.x, 0.2, u.z, 1.6, 0, 0, 0, 2); this.shake(0.6); sfx("slam", { pan }); break;
      case "javelin": this.shoot(u, u.aimX, u.aimZ, 34, dmg * 1.2, 6, 12, "#b6ff5a", 0, 1.2); sfx("javelin", { pan }); break;
      case "storm": for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, r = Math.random() * 6; this.warnCircle(u.aimX + Math.sin(a) * r, u.aimZ + Math.cos(a) * r, 1.6, 0.25 + i * 0.12, dmg * 0.7, u, false, true); } sfx("storm", { pan }); break;
      case "barrage": for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, r = 1 + Math.random() * 5; this.warnCircle(u.aimX + Math.sin(a) * r, u.aimZ + Math.cos(a) * r, 2.2, 0.4 + i * 0.15, dmg * 0.8, u, false, true); } sfx("barrage", { pan }); break;
      case "whirl": u.castT = 1.2; for (let i = 0; i < 4; i++) setTimeout(() => { if (!u.dead) { this.melee(u, 3.4, Math.PI * 2, dmg * 0.4); this.slash(u, 3.4, Math.PI * 2, col); } }, i * 220); sfx("whirl", { pan }); break;
      case "aegis": if (hero) { this.powers.shield = 4; u.hp = Math.min(u.max, u.hp + u.max * 0.25); } this.ringFx(u.x, u.z, 3, 0xfff2a0); sfx("aegis", { pan }); break;
      case "clones": for (let i = 0; i < 3; i++) setTimeout(() => { if (u.dead) return; const t = this.nearestEnemy(u, 9); if (t) { this.burst(t.x, 1, t.z, 0xff3a5a, 8); this.damage(t, dmg * 0.5, u, true); } }, 120 + i * 200); sfx("clones", { pan }); break;
      case "grenades": for (let i = 0; i < 5; i++) { const a = u.face + (i - 2) * 0.35; this.lob("bomblet", u, u.x + Math.sin(a) * (5 + i % 2), u.z + Math.cos(a) * (5 + i % 2)); } sfx("grenade", { pan }); break;
      case "freeze": for (const o of this.units) if (o.on && !o.dead && o.team !== u.team && Math.hypot(o.x - u.x, o.z - u.z) < 6) { this.damage(o, dmg * 0.6, u, true); o.freeze = o.kind === "boss" ? 1.2 : 3.2; } this.ringFx(u.x, u.z, 6, 0x9af2ff); sfx("freeze", { pan }); break;
      case "rift": for (const o of this.units) if (o.on && !o.dead && o.team !== u.team && o.kind !== "boss") { const dx = u.aimX - o.x, dz = u.aimZ - o.z, d = Math.hypot(dx, dz); if (d < 8) { o.vx += dx / (d || 1) * 14; o.vz += dz / (d || 1) * 14; } } setTimeout(() => this.explode(u.aimX, u.aimZ, 3.6, dmg, u.team, u, 0xb04aff), 450); this.ringFx(u.aimX, u.aimZ, 4, 0xb04aff); sfx("rift", { pan }); break;
    }
  }
  private ringFx(x: number, z: number, r: number, col: number) { this.glow.burst(x, 0.6, z, 20, r * 3, 0.4, 1.2, col); const w = this.warns.find((q) => !q.on); if (w) { w.on = true; w.x = x; w.z = z; w.r = r; w.t = 0.35; w.max = 0.35; w.dmg = 0; w.src = 0; w.line = false; w.quiet = true; w.ang = col; } }
  burst(x: number, y: number, z: number, col: number, n: number) { this.glow.burst(x, y, z, n, 4, 0.5, 1.2, col); }
  throwBomb() {
    if (this.bombs <= 0 || (this.mode !== "play" && this.mode !== "travel")) return;
    const u = this.hero; this.bombs--; this.opts.onBombs(this.bombs);
    const tx = u.aimX, tz = u.aimZ, d = Math.hypot(tx - u.x, tz - u.z), k = d > 9 ? 9 / d : 1;
    this.lob(this.opts.bomb, u, u.x + (tx - u.x) * k, u.z + (tz - u.z) * k);
    u.castT = 0.3; sfx("throw");
  }
  private lob(kind: BombId | "bomblet", u: Unit, tx: number, tz: number) {
    const b = this.bombsL.find((q) => !q.on); if (!b) return;
    const t = 0.7;
    b.on = true; b.kind = kind; b.x = u.x; b.y = 1.4; b.z = u.z; b.vx = (tx - u.x) / t; b.vz = (tz - u.z) / t; b.vy = 0.5 * 24 * t; b.t = t;
  }
  private updateBombs(dt: number) {
    for (const b of this.bombsL) {
      if (!b.on) continue;
      b.t -= dt; b.vy -= 24 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (Math.random() < 0.5) this.glow.spawn(b.x, b.y + 0.3, b.z, 0, 1, 0, 0.25, 0.5, 0xffd23a);
      if (b.y > 0.2 && b.t > -0.3) continue;
      b.on = false;
      const m = this.dmgMul * (1 + (this.level - 1) * 0.05), def = BOMBS.find((q) => q.id === b.kind);
      switch (b.kind) {
        case "frostbomb": this.explode(b.x, b.z, def!.radius, def!.dmg * m, 0, this.hero, 0x9af2ff); for (const o of this.units) if (o.on && !o.dead && o.team !== 0 && Math.hypot(o.x - b.x, o.z - b.z) < def!.radius) o.freeze = o.kind === "boss" ? 1.4 : 3.5; sfx("frost", { pan: this.pan(b.x) }); break;
        case "thunder": for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 1.5 + Math.random() * 3; this.warnCircle(b.x + Math.sin(a) * r, b.z + Math.cos(a) * r, 1.6, 0.1 + i * 0.08, def!.dmg * m * 0.5, this.hero, false, true); } sfx("thunder", { pan: this.pan(b.x) }); this.arena?.flash(0.5); break;
        case "poison": for (let i = 0; i < 5; i++) setTimeout(() => { for (const o of this.units) if (o.on && !o.dead && o.team !== 0 && Math.hypot(o.x - b.x, o.z - b.z) < def!.radius) this.damage(o, def!.dmg * m * 0.2, this.hero, false); this.fx.burst(b.x, 0.5, b.z, 8, 2.5, 1, 2.6, 0x7aff6a, 0, 0.5); }, i * 400); sfx("poison", { pan: this.pan(b.x) }); break;
        case "cluster": this.explode(b.x, b.z, def!.radius, def!.dmg * m, 0, this.hero, 0); for (let i = 0; i < 6; i++) { const a = i * 1.05; this.lob("bomblet", this.hero, b.x + Math.sin(a) * 3.5, b.z + Math.cos(a) * 3.5); } break;
        case "holy": this.explode(b.x, b.z, def!.radius, def!.dmg * m, 0, this.hero, 0xfff2a0); this.hero.hp = Math.min(this.hero.max, this.hero.hp + this.hero.max * 0.2); sfx("holy", { pan: this.pan(b.x) }); break;
        case "bomblet": this.explode(b.x, b.z, 2.2, 110 * m, 0, this.hero, 0); break;
        default: this.explode(b.x, b.z, def ? def.radius : 3, (def ? def.dmg : 200) * m, 0, this.hero, 0xff7a1a);
      }
    }
  }
  warnCircle(x: number, z: number, r: number, t: number, dmg: number, src: Unit | null, ringOnly = false, friendly = false) {
    const w = this.warns.find((q) => !q.on); if (!w) return;
    w.on = true; w.x = x; w.z = z; w.r = r; w.t = t; w.max = Math.max(0.01, t); w.dmg = dmg; w.src = src ? src.id : 0; w.line = false; w.quiet = false; w.len = ringOnly ? 1 : 0; w.ang = friendly ? -1 : 0;
  }
  warnLine(x: number, z: number, ang: number, len: number, wd: number, t: number, src: Unit) {
    const w = this.warns.find((q) => !q.on); if (!w) return;
    w.on = true; w.x = x; w.z = z; w.ang = ang; w.len = len; w.r = wd; w.t = t; w.max = t; w.dmg = 0; w.src = src.id; w.line = true; w.quiet = false;
  }
  private updateWarns(dt: number) {
    for (const w of this.warns) {
      if (!w.on) continue;
      w.t -= dt; if (w.t > 0) continue;
      w.on = false;
      if (w.quiet || w.line) continue;
      const src = this.unit(w.src), friendly = w.ang === -1;
      if (friendly) { this.glow.burst(w.x, 0.5, w.z, 10, 4, 0.4, 1.2, 0xffe27a); this.glow.spawn(w.x, 4, w.z, 0, -18, 0, 0.18, 2.4, 0xffffff); for (const o of this.units) if (o.on && !o.dead && o.team !== 0 && Math.hypot(o.x - w.x, o.z - w.z) < w.r + o.r) this.damage(o, w.dmg, this.hero, true); if (Math.random() < 0.5) sfx("arc", { pan: this.pan(w.x), gain: 0.6 }); continue; }
      this.blasts.boom(w.x, 0.3, w.z, Math.min(2.2, w.r * 0.45), 0, 0, 0, 2);
      const h = this.hero; if (!h.dead && Math.hypot(h.x - w.x, h.z - w.z) < w.r + h.r * 0.5) this.hurt(h, w.dmg, src);
      for (const o of this.units) if (o.on && !o.dead && o.kind === "champ" && o.team > 0 && Math.hypot(o.x - w.x, o.z - w.z) < w.r) this.damage(o, w.dmg * 0.5, src, false, true);
      if (w.r > 2.5) this.shake(0.4);
    }
  }
  shake(k: number) { if (!this.reduced) this.shakeK = Math.max(this.shakeK, k); }
  pan(x: number) { return Math.max(-1, Math.min(1, (x - this.camLook.x) / 16)); }

  // ---------------------------------------------------------------- objects, loot
  private addObj(kind: Obj["kind"], x: number, z: number, hp: number) { const o = this.objs.find((q) => !q.on); if (!o) return; o.on = true; o.kind = kind; o.x = x; o.z = z; o.hp = hp; o.max = hp; o.hit = 0; o.t = Math.random() * 5; o.cd = 2 + Math.random() * 2; }
  private hitObj(o: Obj, d: number, src: Unit | null) {
    o.hp -= d; o.hit = 0.1;
    if (o.hp > 0) return;
    o.on = false;
    const pan = this.pan(o.x);
    if (o.kind === "chest") { sfx("chest", { pan }); this.dropGold(o.x, o.z, Math.round(8 * (1 + this.plan.d * 3))); if (Math.random() < 0.6) this.dropRandom(o.x, o.z); this.burst(o.x, 0.6, o.z, 0xffd23a, 12); }
    else if (o.kind === "great") {
      sfx("chest", { pan, rate: 0.8 }); this.burst(o.x, 0.8, o.z, 0xff7ae8, 24); this.dropGold(o.x, o.z, Math.round(40 * (1 + this.plan.d * 3)));
      for (let i = 0; i < 3; i++) this.dropItem(4, o.x, o.z); this.dropRandom(o.x, o.z);
      if (src === this.hero || this.round.kind === "treasure") { this.progDone++; this.popText(o.x, 2, o.z, src === this.hero ? "Great chest!" : `${src ? src.name : "A rival"} took it!`, src === this.hero ? "#ffe27a" : "#ff8a8a", true); if (src !== this.hero && this.round.kind === "treasure") this.progDone--; else if (src === this.hero) this.opts.onEvent({ k: "radio", text: `Great chest ${Math.min(this.progDone, this.round.goal)} / ${this.round.goal}` }); }
      if (src !== this.hero && this.round.kind === "treasure") { this.addObj("great", this.ring.x + (Math.random() - 0.5) * this.ring.r, this.ring.z + (Math.random() - 0.5) * this.ring.r, o.max); }
    } else if (o.kind === "obelisk") { sfx("obelisk_fall", { pan }); this.explode(o.x, o.z, 3, 120 * this.dmgMul, 0, this.hero, 0xb04aff); this.progDone++; this.opts.onEvent({ k: "radio", text: `Obelisk toppled ${Math.min(this.progDone, this.round.goal)} / ${this.round.goal}` }); this.dropGold(o.x, o.z, 20); }
  }
  private updateObjs(dt: number) {
    for (const o of this.objs) {
      if (!o.on) continue;
      o.t += dt; if (o.hit > 0) o.hit -= dt;
      if (o.kind === "obelisk") { o.cd -= dt * (0.8 + this.plan.d); if (o.cd <= 0 && this.mode === "play") { o.cd = 4.2 - this.plan.d * 1.6 + Math.random(); this.spawnMob(this.summonKind(), o.x + (Math.random() - 0.5) * 3, o.z + (Math.random() - 0.5) * 3); sfx("spawn", { pan: this.pan(o.x), gain: 0.5 }); } }
    }
  }
  private dropGold(x: number, z: number, n: number) {
    const big = n > 12 ? Math.floor(n / 10) : 0, small = Math.min(12, n - big * 10);
    for (let i = 0; i < big + Math.max(1, Math.ceil(small / 2)); i++) { const it = this.items.find((q) => !q.on); if (!it) return; it.on = true; it.kind = 3; it.x = x; it.z = z; it.y = 0.5; it.vx = (Math.random() - 0.5) * 6; it.vz = (Math.random() - 0.5) * 6; it.vy = 6 + Math.random() * 3; it.t = 0; it.val = i < big ? 10 : Math.max(1, Math.round(small / Math.max(1, Math.ceil(small / 2)))); }
  }
  /** 4 gem, 5 potion, 6 heart, 7 power, 8 bomb pack, 9 weapon crate, 10 xp */
  private dropItem(kind: number, x: number, z: number) {
    const it = this.items.find((q) => !q.on); if (!it) return;
    it.on = true; it.kind = kind; it.x = x; it.z = z; it.y = 0.5; it.vx = (Math.random() - 0.5) * 4; it.vz = (Math.random() - 0.5) * 4; it.vy = 6; it.t = 0; it.val = 1;
    it.pw = POWERS[Math.floor(Math.random() * POWERS.length)];
    const pool = WEAPONS.filter((w) => w.price > 5000); it.weapon = pool[Math.floor(Math.random() * pool.length)].id;
  }
  private dropRandom(x: number, z: number) { const r = Math.random(); this.dropItem(r < 0.08 ? 6 : r < 0.42 ? 5 : r < 0.72 ? 7 : r < 0.9 ? 8 : 9, x, z); }
  private updateItems(dt: number) {
    for (const it of this.items) {
      if (!it.on) continue;
      it.t += dt; it.vy -= 22 * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt; it.vx *= 1 - Math.min(1, dt * 3); it.vz *= 1 - Math.min(1, dt * 3);
      if (it.y < 0.35) { it.y = 0.35; it.vy = Math.abs(it.vy) > 3 ? -it.vy * 0.4 : 0; }
      if (it.t > (it.kind === 3 || it.kind === 10 ? 18 : 30)) it.on = false;
    }
  }
  private pickup(it: Item) {
    it.on = false;
    const u = this.hero;
    switch (it.kind) {
      case 3: this.coins += it.val; sfx("coin", { rate: 0.95 + Math.random() * 0.15 }); break;
      case 4: this.coins += 5; this.gainXp(8); sfx("gem", { rate: 0.95 + Math.random() * 0.15 }); break;
      case 10: this.gainXp(4); break;
      case 5: u.hp = Math.min(u.max, u.hp + u.max * 0.35); sfx("potion"); this.popText(u.x, 2.6, u.z, "+HEALTH", "#7aff9a"); break;
      case 6: this.lives = Math.min(5, this.lives + 1); this.opts.onLives(this.lives); sfx("life"); this.popText(u.x, 2.6, u.z, "+1 LIFE", "#ff5a7a", true); this.opts.onEvent({ k: "pickup", what: "Extra life!" }); break;
      case 7: this.powers[it.pw] = POWER_SECS[it.pw]; sfx("power"); this.popText(u.x, 2.6, u.z, POWER_NAME[it.pw].toUpperCase(), POWER_COLOR[it.pw], true); this.opts.onEvent({ k: "pickup", what: POWER_NAME[it.pw] }); break;
      case 8: this.bombs = Math.min(bombCap(this.opts.upgrades.bombs ?? 0) + 2, this.bombs + 2); this.opts.onBombs(this.bombs); sfx("power", { rate: 1.2 }); this.popText(u.x, 2.6, u.z, "+2 BOMBS", "#ffb21e"); break;
      case 9: { this.powerWeapon = it.weapon; this.powerWeaponT = 30; this.hero.weapon = it.weapon; const w = weaponOf(it.weapon); sfx("equip", { rate: 0.8 }); this.popText(u.x, 2.6, u.z, w.name.toUpperCase(), "#ffd23a", true); this.opts.onEvent({ k: "pickup", what: `${w.name} for 30 seconds!` }); break; }
    }
  }

  // ---------------------------------------------------------------- the round
  private spawn(dt: number) {
    const rp = this.round, d = this.plan.d;
    if (this.roundOver || rp.kind === "duel") return;
    let alive = 0; for (const u of this.units) if (u.on && !u.dead && u.kind === "mob") alive++;
    const cap = Math.round((this.phone ? 8 : 11) + d * (this.phone ? 8 : 11) + (rp.kind === "horde" ? 4 : 0) - (rp.kind === "royale" ? 5 : 0) - (rp.kind === "boss" ? 4 : 0));
    if (alive >= cap) return;
    this.spawnT -= dt * rp.rate * Math.min(1, 0.5 + this.roundT / 12) * (alive < cap * 0.4 ? 1.6 : 1);
    if (this.spawnT > 0) return;
    this.spawnT = 1;
    const kinds = Object.entries(rp.mobs) as [MobKind, number][], tot = kinds.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * tot, kind = kinds[0][0];
    for (const [k, w] of kinds) { r -= w; if (r <= 0) { kind = k; break; } }
    const a = Math.random() * 6.28, rr = this.ring.r * (0.75 + Math.random() * 0.2);
    this.spawnMob(kind, this.ring.x + Math.cos(a) * rr, this.ring.z + Math.sin(a) * rr, d > 0.15 && Math.random() < 0.02 + d * 0.03);
  }
  private roundLogic(dt: number) {
    const rp = this.round; this.roundT += dt;
    // the storm closes in
    if (this.stormR > 0) {
      this.stormT += dt;
      const dur = 90 + rp.rivals * 16, k = Math.min(1, this.stormT / dur);
      this.stormR = Math.max(5, this.ring.r * (1 - k * 0.86));
      this.arena?.setStorm(this.ring.x, this.ring.z, this.stormR);
      for (const u of this.units) if (u.on && !u.dead && u !== this.hero && u.kind === "champ" && Math.hypot(u.x - this.ring.x, u.z - this.ring.z) > this.stormR) this.damage(u, u.max * 0.04 * dt, null, false, true);
      if (Math.random() < dt * 0.4) sfx("storm_wind", { gain: 0.5 });
    }
    // new rivals drop into the royale from the sky
    if (rp.kind === "royale" && this.rivalsLeft > 0 && !this.roundOver) {
      this.dropT -= dt;
      if (this.dropT <= 0 && this.aliveRivals() < (this.phone ? 3 : 4)) {
        this.dropT = 3 + Math.random() * 3;
        const a = Math.random() * 6.28, rr = Math.max(4, Math.min(this.stormR || this.ring.r, this.ring.r) * (0.5 + Math.random() * 0.3));
        const u = this.addRival(rp.rivals - this.rivalsLeft, this.ring.x + Math.cos(a) * rr, this.ring.z + Math.sin(a) * rr, false, Math.random);
        this.rivalsLeft--;
        if (u) { u.y = 9; this.burst(u.x, 0.4, u.z, hex(champOf(u.champ).glow), 14); this.opts.onEvent({ k: "radio", text: `${u.name} drops into the fight!` }); sfx("blink", { pan: this.pan(u.x), rate: 0.8 }); }
      }
    }
    if (rp.kind === "hill" && !this.roundOver) {
      const inside = Math.hypot(this.hero.x - this.ring.x, this.hero.z - this.ring.z) < 3.4;
      let rivalsIn = 0; for (const u of this.units) if (u.on && !u.dead && u.kind === "champ" && u.team > 0 && Math.hypot(u.x - this.ring.x, u.z - this.ring.z) < 3.4) rivalsIn++;
      if (inside && rivalsIn === 0) { this.hillT += dt; if (Math.random() < dt * 6) this.glow.spawn(this.ring.x + (Math.random() - 0.5) * 6, 0.2, this.ring.z + (Math.random() - 0.5) * 6, 0, 3, 0, 0.7, 1, 0xffd84a); if (Math.floor(this.hillT) !== Math.floor(this.hillT - dt) && Math.floor(this.hillT) % 5 === 0) sfx("crown", { gain: 0.5 }); }
      else if (rivalsIn > 0 && !inside) this.hillT = Math.max(0, this.hillT - dt * 0.5);
    }
    const [p] = this.progress();
    if (rp.kind !== "boss" && p >= 1) this.roundDone();
  }
  private travel() {
    // walk into the next ring to start it
    const n = this.centers[this.roundI + 1]; if (!n) return;
    if (Math.hypot(this.hero.x - n.x, this.hero.z - n.z) < n.r - 2) { this.mode = "play"; this.startRound(this.roundI + 1); }
  }
  onStagger(u: Unit) { this.opts.onEvent({ k: "warn", text: `${this.bossName} is stunned — hit it hard!` }); if (!this.reduced) this.cine = { kind: "stagger", t: 0, dur: 0.8, x: u.x, z: u.z }; sfx("roar", { rate: 1.3, gain: 0.7 }); }
  private bossDown(u: Unit) {
    this.opts.onEvent({ k: "bossDown", name: this.bossName });
    for (let i = 0; i < 8; i++) setTimeout(() => { this.blasts.boom(u.x + (Math.random() - 0.5) * 4, 1 + Math.random() * 3, u.z + (Math.random() - 0.5) * 4, 1.6); sfx("boom", { pan: this.pan(u.x) }); }, i * 160);
    sfx("boom_big", { pan: this.pan(u.x) }); this.shake(1);
    for (const q of this.units) if (q.on && !q.dead && q !== u && q !== this.hero) { this.burst(q.x, 0.8, q.z, 0xffffff, 6); q.on = false; }
    this.dropGold(u.x, u.z, Math.round(220 * (1 + this.plan.d * 4))); this.dropItem(6, u.x, u.z); for (let i = 0; i < 5; i++) this.dropItem(4, u.x, u.z);
    if (!this.reduced) this.cine = { kind: "bossDown", t: 0, dur: 3, x: u.x, z: u.z };
    this.bossU = null; this.roundOver = true;
    setTimeout(() => { if (this.mode !== "play") return; this.mode = "stageEnd"; this.endT = 3.6; this.assist = Math.min(1, this.assist + 0.15); sfx("portal"); const coins = Math.round(150 * (1 + this.plan.d * 4)); this.coins += coins; this.opts.onCoins(this.coins); this.opts.onEvent({ k: "stageDone", n: this.stage, name: this.plan.name, coins }); sfx("stage_clear", { delay: 0.3 }); }, 2400);
  }
  private nextStage() { this.opts.onCheckpoint(this.stage + 1, 0, 1); this.load(this.stage + 1, 0, "intro"); }
  private down() {
    const u = this.hero; u.hp = 0; this.mode = "down"; this.endT = 2; u.dead = true; u.deadT = 0;
    sfx("down"); this.shake(0.6);
    this.lives--; this.opts.onLives(Math.max(1, this.lives));
    if (!this.reduced) this.cine = { kind: "down", t: 0, dur: 1.9, x: u.x, z: u.z };
    this.opts.onEvent({ k: "down", lives: Math.max(0, this.lives) });
  }
  private revive() {
    if (this.lives <= 0) {
      this.lives = START_LIVES; this.opts.onLives(this.lives); this.assist = Math.max(0.35, this.assist * 0.85);
      this.opts.onEvent({ k: "fail", why: "Out of lives — the round starts over" });
      this.load(this.stage, this.roundI, "intro", true); return;
    }
    const u = this.hero; u.dead = false; u.on = true; u.hp = u.max; this.inv = 3; this.mode = this.roundOver ? "travel" : "play";
    for (const o of this.units) if (o.on && !o.dead && o !== u && o.kind !== "boss" && Math.hypot(o.x - u.x, o.z - u.z) < 7) { const d = Math.hypot(o.x - u.x, o.z - u.z) || 1; o.vx = (o.x - u.x) / d * 12; o.vz = (o.z - u.z) / d * 12; o.stun = 1; }
    this.burst(u.x, 1, u.z, 0xffffff, 24); sfx("revive");
  }
  restartRound() { this.load(this.stage, this.roundI, "intro", true); }
  setLoadout(o: { weapon: WeaponId; weapons: WeaponId[]; bomb: BombId; upgrades: Record<UpgradeId, number>; autoAttack: boolean }) {
    this.opts.weapons = o.weapons; this.opts.bomb = o.bomb; this.opts.upgrades = o.upgrades; this.autoAttack = o.autoAttack; this.setWeapon(o.weapon);
    if (this.hero) { const mx = hpOf(champOf(this.hero.champ), o.upgrades.health ?? 0) * (1 + (this.level - 1) * 0.07); this.hero.hp = Math.min(mx, this.hero.hp + Math.max(0, mx - this.hero.max)); this.hero.max = mx; }
  }
  setChamp(id: ChampId) { this.opts.champ = id; if (this.hero) { const x = this.hero.x, z = this.hero.z; this.hero.on = false; this.hero = this.addChamp(id, x, z, 0, "You"); this.setWeapon(this.opts.weapon); } }

  // ---------------------------------------------------------------- camera
  private cameraTick(rdt: number) {
    const portrait = this.h > this.w * 1.05;
    const fov = portrait ? 58 : 46;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.resize(); }
    let crowd = 0; for (const u of this.units) if (u.on && !u.dead && u !== this.hero && Math.hypot(u.x - this.hero.x, u.z - this.hero.z) < 12) crowd++;
    this.zoom += ((Math.min(3, crowd * 0.2) + (this.bossU ? 5 : 0) + (this.mode === "travel" ? 1.5 : 0)) - this.zoom) * Math.min(1, rdt * 1.2);
    const H = (portrait ? 14.5 : 11) + this.zoom * 0.7, D = (portrait ? 8 : 8.6) + this.zoom * 0.5;
    const h = this.hero;
    let lx = h.x, lz = h.z - (portrait ? 1.5 : 1);
    if (this.mode === "travel") { const n = this.centers[this.roundI + 1]; if (n) { const dx = n.x - h.x, dz = n.z - h.z, d = Math.hypot(dx, dz) || 1; lx += dx / d * 4; lz += dz / d * 4; } }
    if (this.bossU) { lx = lx * 0.7 + this.bossU.x * 0.3; lz = lz * 0.7 + this.bossU.z * 0.3; }
    let px = lx, py = H, pz = lz + D;
    const c = this.cine;
    if (c) {
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u);
      switch (c.kind) {
        case "intro": { const a = (1 - e) * 1.6 - 0.2, r = 34 - e * 20; px = c.x + Math.sin(a) * r * (1 - e) + lx * e; pz = c.z + Math.cos(a) * r * (1 - e) + (lz + D) * e; py = 5 + e * (H - 5); lx = c.x * (1 - e) + lx * e; lz = c.z * (1 - e) + lz * e; break; }
        case "crown": case "bossDown": { const a = this.time * 0.6; const r = 9; px = c.x + Math.sin(a) * r; pz = c.z + Math.cos(a) * r; py = 5; lx = c.x; lz = c.z; break; }
        case "boss": { const b = this.bossU; const bx = b ? b.x : c.x, bz = b ? b.z : c.z; const k = u < 0.8 ? Math.min(1, u / 0.2) : 1 - (u - 0.8) / 0.2; px = px * (1 - k) + (bx + 2) * k; pz = pz * (1 - k) + (bz + 9) * k; py = py * (1 - k) + 3 * k; lx = lx * (1 - k) + bx * k; lz = lz * (1 - k) + bz * k; break; }
        case "down": { px = h.x + 1; pz = h.z + 6; py = 6; lx = h.x; lz = h.z; break; }
        case "stagger": { const k = Math.sin(u * Math.PI); py -= 4 * k; pz -= 2 * k; break; }
        case "level": break;
      }
    }
    if (this.mode === "attract") { const a = this.time * 0.15; const cc = this.centers[this.roundI] ?? { x: 0, z: 0 }; px = cc.x + Math.sin(a) * 22; pz = cc.z + Math.cos(a) * 22; py = 9; lx = cc.x; lz = cc.z; }
    const k = c && (c.kind === "intro" || c.kind === "crown" || c.kind === "bossDown") ? Math.min(1, rdt * 3.5) : Math.min(1, rdt * 5);
    this.camPos.lerp(tmpV.set(px, py, pz), k); this.camLook.lerp(tmpV.set(lx, 0.8, lz), k);
    if (c && c.kind === "intro" && c.t < 0.05) { this.camPos.set(px, py, pz); this.camLook.set(lx, 0.8, lz); }
    this.camera.position.copy(this.camPos);
    if (this.shakeK > 0) { this.shakeK = Math.max(0, this.shakeK - rdt * 2.4); const s = this.shakeK * 0.4; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s; }
    this.camera.lookAt(this.camLook);
    this.sunL.position.set(this.camLook.x - 14, 30, this.camLook.z + 10); this.sunL.target.position.set(this.camLook.x, 0, this.camLook.z);
  }

  // ---------------------------------------------------------------- drawing
  private pose = newPose();
  private draw() {
    const T = this.time, p = this.pose;
    for (const r of this.rigs.values()) r.begin(); for (const b of this.weaponB.values()) b.begin();
    for (const u of this.units) {
      if (!u.on) continue;
      const key = u.kind === "champ" ? u.champ : u.kind === "mob" ? u.mob! : u.boss!;
      const rig = this.rigs.get(key); if (!rig) continue;
      const B = this.builds.get(key)!;
      poseReset(p);
      p.x = u.x; p.y = u.y + (B.flyer ? Math.sin(T * 2 + u.id) * 0.2 + (u.kind === "boss" ? 1.2 : 0.4) : 0); p.z = u.z; p.yaw = u.face; p.s = u.scale * (u === this.hero && this.powers.giant > 0 ? 1.45 : 1);
      const sp = Math.hypot(u.vx, u.vz);
      if (B.quad) poseQuad(p, u.ph * 2.2, Math.min(1, sp / 3));
      else if (B.flyer && u.kind !== "boss") poseFlap(p, T + u.id, 14);
      else if (u.boss === "wyrm") poseFlap(p, T, 4, 0.5);
      else if (u.mob === "slime") { p.sy = 0.85 + Math.abs(Math.sin(T * 6 + u.id)) * 0.25; }
      else if (sp > 0.4) poseWalk(p, u.ph * 2.6, Math.min(1, sp / 4));
      // actions
      const w = weaponOf(u.weapon);
      if (u.kind === "champ") {
        if (u.dashT > 0) poseDash(p);
        else if (u.charging) poseCharge(p, Math.min(1, u.chargeT));
        else if (u.atkT > 0 && w.kind === "melee") poseSwing(p, u.atkT, u.atkDir, w.dmg > 90);
        else if (w.kind !== "melee" && (u.recoil > 0 || u.atkCD > 0.05)) poseAim(p, Math.max(0, u.recoil));
        if (u.castT > 0) poseCast(p, T);
      } else if (u.kind === "mob") {
        if (u.st === 1) { p.aRx = -2.2; p.lean = -0.15; } else if (u.st === 2 && u.stT < 0.3) { p.aRx = -0.6 + u.stT * 2; p.lean = 0.3; }
        if (u.mob === "golem" && u.st >= 1) poseSlam(p, u.st === 1 ? Math.min(0.6, u.stT) : 0.6 + u.stT);
        if (u.mob === "cultist" && u.st === 1) poseCast(p, T);
      } else {
        if (u.stun > 0) { p.lean = 0.5; p.headPitch = 0.4; p.aLx = p.aRx = 0.2; p.roll = Math.sin(T * 6) * 0.08; }
        else if (u.st === 1) { const mv = u.boss; if (mv === "lich" || mv === "kraken") poseCast(p, T); else poseSlam(p, Math.min(1, u.stT / 1.3)); }
      }
      if (u.flash > 0) { p.r = p.g = p.b = 2.2; } else if (u.freeze > 0) { p.r = 0.7; p.g = 1.1; p.b = 1.7; } else if (u.elite) { p.r = 1.15; p.g = 1.05; p.b = 0.85; }
      if (u === this.hero && this.inv > 0 && this.inv < 2.8 && Math.floor(this.inv * 10) % 2 === 0) { p.r = p.g = p.b = 1.6; }
      if (u.dead) { poseDie(p, u.deadT); if (u.deadT > 1) p.s *= Math.max(0, 1 - (u.deadT - 1) / 0.6); }
      else if (u.flash > 0) poseFlinch(p, u.flash * 4);
      const idx = rig.add(p, u.a, u.b);
      if (idx >= 0 && u.kind === "champ") {
        let wb = this.weaponB.get(u.weapon);
        if (!wb) { wb = new Batch(weaponModel(u.weapon), this.rigMat, 40, this.scene, true, true); this.weaponB.set(u.weapon, wb); }
        wb.addM(rig.hand, p.r, p.g, p.b);
      }
    }
    for (const r of this.rigs.values()) r.end(); for (const b of this.weaponB.values()) b.end();
    this.drawProps();
  }
  private drawProps() {
    const T = this.time, L = this.loot;
    for (const b of L) b.begin();
    for (const o of this.objs) {
      if (!o.on) continue;
      const hf = o.hit > 0 ? 2 : 1;
      if (o.kind === "chest") L[0].add(o.x, 0, o.z, 1, o.t * 0.1, 0, hf, hf, hf);
      else if (o.kind === "great") L[1].add(o.x, 0, o.z, 1.1, o.t * 0.05, 0, hf, hf, hf);
      else if (o.kind === "obelisk") L[2].add(o.x, Math.sin(o.t * 2) * 0.1, o.z, 1, o.t * 0.4, 0, hf, hf, hf);
    }
    for (const it of this.items) {
      if (!it.on) continue;
      const bob = it.y + Math.sin(T * 4 + it.x) * 0.08, spin = T * 3 + it.x;
      if (it.kind === 7) { const c = tmpC.set(POWER_COLOR[it.pw]); L[7].add(it.x, bob + 0.3, it.z, 0.8, spin, spin * 0.5, c.r * 1.6, c.g * 1.6, c.b * 1.6); }
      else L[it.kind].add(it.x, bob + (it.kind === 3 ? 0.1 : 0), it.z, it.kind === 3 && it.val >= 10 ? 1.4 : 1, spin, 0);
    }
    for (const b of this.bombsL) if (b.on) L[8].add(b.x, b.y - 0.2, b.z, b.kind === "bomblet" ? 0.7 : 1.1, T * 8, T * 5);
    for (const b of L) b.end();
    // slash arcs
    let n = 0;
    for (const s of this.slashes) {
      if (!s.on) continue;
      s.t += 1 / 60; if (s.t > 0.26) { s.on = false; continue; }
      const k = s.t / 0.26, rr = s.r * (0.9 + k * 0.18);
      // the crescent's middle points along +z; turn it to the swing direction
      tmpE.set(0, s.ang, 0, "YXZ"); tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpV.set(s.x, s.y - 0.3, s.z), tmpQ, tmpS.set(rr, 1, rr));
      this.slashMesh.setMatrixAt(n, tmpM);
      this.slashCol.setXYZ(n, s.col.r, s.col.g, s.col.b); this.slashP.setXYZ(n, s.arc, k, s.dir); n++;
    }
    this.slashMesh.count = n; this.slashMesh.instanceMatrix.needsUpdate = true; this.slashCol.needsUpdate = true; this.slashP.needsUpdate = true;
    // warnings
    n = 0;
    for (const w of this.warns) {
      if (!w.on) continue;
      const k = 1 - w.t / w.max, a = 0.55 + Math.sin(T * 18) * 0.2;
      if (w.line) { tmpE.set(0, w.ang, 0, "YXZ"); tmpQ.setFromEuler(tmpE); tmpM.compose(tmpV.set(w.x + Math.sin(w.ang) * w.len / 2, 0.05, w.z + Math.cos(w.ang) * w.len / 2), tmpQ, tmpS.set(w.r / 2, 1, w.len / 2)); }
      else tmpM.compose(tmpV.set(w.x, 0.05, w.z), tmpQ.identity(), tmpS.set(w.r * (w.quiet ? 1 + k * 0.5 : 1), 1, w.r * (w.quiet ? 1 + k * 0.5 : 1)));
      this.warnMesh.setMatrixAt(n, tmpM);
      if (w.quiet) tmpC.setHex(w.ang > 0 ? w.ang : 0xffffff).multiplyScalar(0.8 * (1 - k)); else if (w.ang === -1) tmpC.setRGB(1.2 * a, 1 * a, 0.2); else tmpC.setRGB(0.6 + k * 0.6, 0.08, 0.08).multiplyScalar(a + 0.4);
      this.warnMesh.setColorAt(n, tmpC); n++;
    }
    this.warnMesh.count = n; this.warnMesh.instanceMatrix.needsUpdate = true; if (this.warnMesh.instanceColor) this.warnMesh.instanceColor.needsUpdate = true;
    // shots
    n = 0;
    for (const s of this.shots) {
      if (!s.on) continue;
      const big = s.kind === 5 ? 0.3 : s.kind === 4 ? 0.28 : s.kind === 6 ? 0.18 : s.kind === 3 ? 0.26 : 0.12;
      tmpE.set(0, Math.atan2(s.vx, s.vz), 0, "YXZ"); tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpV.set(s.x, s.y, s.z), tmpQ, tmpS.set(big, big, s.kind === 0 || s.kind === 1 || s.kind === 6 ? big * 4 : big));
      this.shotMesh.setMatrixAt(n, tmpM); this.shotMesh.setColorAt(n, tmpC.copy(s.col).multiplyScalar(s.kind === 5 ? 0.6 : 1.8)); n++;
    }
    this.shotMesh.count = n; this.shotMesh.instanceMatrix.needsUpdate = true; if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
    // rings: hero ring, the crown circle, power auras
    n = 0;
    const h = this.hero;
    if (h && !h.dead && this.mode !== "attract") { tmpM.compose(tmpV.set(h.x, 0.06, h.z), tmpQ.identity(), tmpS.set(h.r * 1.5, 1, h.r * 1.5)); this.ringMesh.setMatrixAt(n, tmpM); this.ringMesh.setColorAt(n, tmpC.set(champOf(h.champ).glow).multiplyScalar(1.4)); n++;
      if (h.charging) { const k = Math.min(1, h.chargeT); tmpM.compose(tmpV.set(h.x, 0.08, h.z), tmpQ.identity(), tmpS.set(h.r * (1.6 + k * 1.6), 1, h.r * (1.6 + k * 1.6))); this.ringMesh.setMatrixAt(n, tmpM); this.ringMesh.setColorAt(n, tmpC.set(this.weapon.color).multiplyScalar(1.6 * k)); n++; } }
    if (this.round?.kind === "hill" && !this.roundOver) { tmpM.compose(tmpV.set(this.ring.x, 0.07, this.ring.z), tmpQ.identity(), tmpS.set(3.4, 1, 3.4)); this.ringMesh.setMatrixAt(n, tmpM); this.ringMesh.setColorAt(n, tmpC.setRGB(1.8, 1.5, 0.4)); n++; this.crownMesh.visible = true; this.crownMesh.position.set(this.ring.x, 1.5 + Math.sin(T * 2) * 0.1, this.ring.z); this.crownMesh.scale.set(3.4, 3, 3.4); }
    else this.crownMesh.visible = false;
    for (const u of this.units) if (u.on && !u.dead && u.kind === "champ" && u.team > 0 && n < 40) { tmpM.compose(tmpV.set(u.x, 0.05, u.z), tmpQ.identity(), tmpS.set(u.r * 1.4, 1, u.r * 1.4)); this.ringMesh.setMatrixAt(n, tmpM); this.ringMesh.setColorAt(n, tmpC.copy(u.a).multiplyScalar(u.elite ? 2 : 1.2)); n++; }
    this.ringMesh.count = n; this.ringMesh.instanceMatrix.needsUpdate = true; if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
  }
  private popNum(u: Unit, d: number, big: boolean) { if (this.pops.length > 40) this.pops.shift(); this.pops.push({ x: u.x + (Math.random() - 0.5) * 0.6, y: 2.2 * u.scale, z: u.z, t: 0, text: String(Math.max(1, Math.round(d))), color: big ? "#ffcf3a" : "#ffffff", big }); }
  popText(x: number, y: number, z: number, text: string, color: string, big = false) { this.pops.push({ x, y, z, t: 0, text, color, big }); }
  /** names, health bars, damage numbers, the minimap and the arrow to the next ring */
  private drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, k = this.dpr;
    c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    const proj = (x: number, y: number, z: number) => { tmpV.set(x, y, z).project(this.camera); return { x: (tmpV.x * 0.5 + 0.5) * W, y: (-tmpV.y * 0.5 + 0.5) * H, on: tmpV.z < 1 && Math.abs(tmpV.x) < 1.1 && Math.abs(tmpV.y) < 1.1 }; };
    c.textAlign = "center"; c.textBaseline = "middle";
    // nameplates + bars
    for (const u of this.units) {
      if (!u.on || u.dead || u === this.hero) continue;
      if (u.kind === "mob" && u.hp >= u.max && !u.elite) continue;
      const s = proj(u.x, (u.kind === "boss" ? 3.2 : 2.3) * u.scale, u.z); if (!s.on) continue;
      const bw = (u.kind === "champ" ? 64 : u.kind === "boss" ? 0 : 36) * k, bh = (u.kind === "champ" ? 7 : 5) * k;
      if (bw > 0) {
        c.fillStyle = "rgba(8,6,14,0.75)"; c.fillRect(s.x - bw / 2 - k, s.y - bh / 2 - k, bw + 2 * k, bh + 2 * k);
        c.fillStyle = u.kind === "champ" ? (u.elite ? "#ffcf3a" : "#ff4a5a") : "#ff7a4a"; c.fillRect(s.x - bw / 2, s.y - bh / 2, bw * Math.max(0, u.hp / u.max), bh);
      }
      if (u.kind === "champ") { c.font = `800 ${11 * k}px system-ui, sans-serif`; c.lineWidth = 3 * k; c.strokeStyle = "rgba(8,6,14,0.9)"; const t = `${u.name} · ${u.level}`; c.strokeText(t, s.x, s.y - 11 * k); c.fillStyle = u.elite ? "#ffcf3a" : "#ffffff"; c.fillText(t, s.x, s.y - 11 * k); }
    }
    // pops
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.t += 1 / 60; if (p.t > 0.9) { this.pops.splice(i, 1); continue; }
      const s = proj(p.x, p.y + p.t * 1.4, p.z); if (!s.on) continue;
      const a = p.t < 0.6 ? 1 : 1 - (p.t - 0.6) / 0.3, sz = (p.big ? 21 : 15) * k * (p.t < 0.1 ? 0.7 + p.t * 3 : 1);
      c.globalAlpha = a; c.font = `900 ${sz}px system-ui, sans-serif`; c.lineWidth = 4 * k; c.strokeStyle = "rgba(10,8,16,0.85)"; c.strokeText(p.text, s.x, s.y); c.fillStyle = p.color; c.fillText(p.text, s.x, s.y);
    }
    c.globalAlpha = 1;
    // the arrow to the next ring
    if (this.mode === "travel") {
      const n = this.centers[this.roundI + 1];
      if (n) { const s = proj(n.x, 0.5, n.z); const h = proj(this.hero.x, 0.5, this.hero.z); const dx = s.x - h.x, dy = s.y - h.y, d = Math.hypot(dx, dy) || 1; const ax = h.x + dx / d * 70 * k, ay = h.y + dy / d * 70 * k, ang = Math.atan2(dy, dx);
        c.save(); c.translate(ax, ay); c.rotate(ang); c.fillStyle = "#ffcf3a"; c.beginPath(); c.moveTo(18 * k, 0); c.lineTo(-10 * k, -12 * k); c.lineTo(-4 * k, 0); c.lineTo(-10 * k, 12 * k); c.closePath(); c.fill(); c.restore();
        c.font = `900 ${13 * k}px system-ui, sans-serif`; c.fillStyle = "#ffe27a"; c.strokeStyle = "rgba(10,8,16,0.85)"; c.lineWidth = 4 * k; c.strokeText("NEXT RING", ax, ay + 22 * k); c.fillText("NEXT RING", ax, ay + 22 * k); }
    }
    // minimap (left out of the card clips)
    const mr = 46 * k, mx = W - mr - 12 * k, my = H - mr - (this.h > this.w ? 250 : 12) * k;
    if (!this.noMap) {
      c.fillStyle = "rgba(10,8,18,0.6)"; c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "rgba(255,200,90,0.6)"; c.lineWidth = 2 * k; c.stroke();
      const sc = mr / 40, cx = this.hero.x, cz = this.hero.z;
      const m = (x: number, z: number) => [mx + (x - cx) * sc, my + (z - cz) * sc];
      const [rx, ry] = m(this.ring.x, this.ring.z);
      c.save(); c.beginPath(); c.arc(mx, my, mr - k, 0, Math.PI * 2); c.clip();
      c.strokeStyle = "rgba(255,210,90,0.8)"; c.lineWidth = 1.5 * k; c.beginPath(); c.arc(rx, ry, this.ring.r * sc, 0, Math.PI * 2); c.stroke();
      if (this.stormR > 0) { c.strokeStyle = "#c86aff"; c.lineWidth = 2.5 * k; c.beginPath(); c.arc(rx, ry, this.stormR * sc, 0, Math.PI * 2); c.stroke(); }
      for (const o of this.objs) { if (!o.on) continue; const [x, y] = m(o.x, o.z); c.fillStyle = o.kind === "obelisk" ? "#b04aff" : o.kind === "great" ? "#ff7ae8" : "#ffcf3a"; c.fillRect(x - 2 * k, y - 2 * k, 4 * k, 4 * k); }
      for (const u of this.units) { if (!u.on || u.dead || u === this.hero) continue; const [x, y] = m(u.x, u.z); c.fillStyle = u.kind === "champ" ? "#ff4a5a" : u.kind === "boss" ? "#ff2a2a" : "#ffa07a"; c.beginPath(); c.arc(x, y, (u.kind === "champ" ? 3 : u.kind === "boss" ? 5 : 1.8) * k, 0, Math.PI * 2); c.fill(); }
      const n = this.centers[this.roundI + 1]; if (n && this.mode === "travel") { const [x, y] = m(n.x, n.z); c.strokeStyle = "#ffe27a"; c.lineWidth = 2 * k; c.beginPath(); c.arc(x, y, Math.max(4 * k, n.r * sc), 0, Math.PI * 2); c.stroke(); }
      c.restore();
      c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(mx + Math.sin(this.hero.face) * 6 * k, my + Math.cos(this.hero.face) * 6 * k); c.lineTo(mx + Math.sin(this.hero.face + 2.4) * 4 * k, my + Math.cos(this.hero.face + 2.4) * 4 * k); c.lineTo(mx + Math.sin(this.hero.face - 2.4) * 4 * k, my + Math.cos(this.hero.face - 2.4) * 4 * k); c.closePath(); c.fill();
    }
  }
  private sendHud() {
    if (!this.hero || !this.round) return;
    const [prog, progText] = this.progress(), w = this.weapon, C = champOf(this.hero.champ);
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, where: whereOf(this.plan), round: this.roundI + 1, rounds: this.plan.rounds.length, kind: this.round.kind, title: this.round.title, prog: Math.min(1, prog), progText: this.mode === "travel" ? "Head to the next ring" : progText,
      hp: Math.max(0, this.hero.hp), maxHp: this.hero.max, level: this.level, xp: this.xp / (60 + this.level * 40), lives: this.lives, coins: this.coins, bombs: this.bombs, bombCap: bombCap(this.opts.upgrades.bombs ?? 0), bomb: this.opts.bomb,
      weapon: w.id, weaponName: w.name, powerWeapon: this.powerWeapon ? this.powerWeaponT : 0, spec: this.hero.specCD > 0 ? 1 - this.hero.specCD / C.cd : 1, specName: C.specialName, charge: this.hero.charging ? Math.min(1, this.hero.chargeT) : 0,
      powers: POWERS.filter((p) => this.powers[p] > 0).map((p) => ({ id: p, left: this.powers[p], secs: POWER_SECS[p] })),
      boss: this.bossU ? { name: this.bossName, hp: this.bossU.hp / this.bossU.max } : null, mode: this.mode, remix: this.plan.remix, alive: this.aliveRivals(), storm: this.stormR > 0,
    });
  }

  // ---------------------------------------------------------------- autopilot (tests, clips)
  botBrave = false; noMap = false; private botT = 0; private calm = 0; private fleeT = 0; private stuckT = 0; private sideT = 0; private botX = 0; private botZ = 0;
  private bot(dt: number) {
    const h = this.hero; if (!h || h.dead) return;
    this.botT -= dt;
    let gx = this.ring.x, gz = this.ring.z, keep = 0;
    if (this.mode === "travel") { const n = this.centers[this.roundI + 1]; if (n) { gx = n.x; gz = n.z; } }
    else {
      let t = this.nearestEnemy(h, 30);
      // in a boss round go for the boss unless something is right on top of us
      if (this.bossU && !this.bossU.dead && (!t || Math.hypot(t.x - h.x, t.z - h.z) > 3)) t = this.bossU;
      const w = this.weapon;
      if (this.round.kind === "hill") { gx = this.ring.x; gz = this.ring.z; }
      else if (t && !((this.round.kind === "treasure" || this.round.kind === "siege") && Math.hypot(t.x - h.x, t.z - h.z) > 5 && this.objs.some((o) => o.on && o.kind !== "chest" && o.kind !== "crown"))) { gx = t.x; gz = t.z; keep = w.kind === "melee" ? w.range * 0.7 : w.range * 0.6; }
      else { let best: Obj | null = null, bd = 1e9; for (const o of this.objs) { if (!o.on || o.kind === "crown") continue; const d = Math.hypot(o.x - h.x, o.z - h.z) + (o.kind === "chest" ? 12 : 0); if (d < bd) { bd = d; best = o; } } if (best) { gx = best.x; gz = best.z; keep = 1.5; } }
      for (const it of this.items) if (it.on && it.kind >= 5 && it.kind <= 9 && Math.hypot(it.x - h.x, it.z - h.z) < 8) { gx = it.x; gz = it.z; keep = 0; break; }
      if (this.stormR > 0 && Math.hypot(h.x - this.ring.x, h.z - this.ring.z) > this.stormR - 3) { gx = this.ring.x; gz = this.ring.z; keep = 0; }
      // dodge red marks
      for (const w of this.warns) if (w.on && !w.quiet && w.ang !== -1 && !w.line && Math.hypot(h.x - w.x, h.z - w.z) < w.r + 1) { gx = h.x + (h.x - w.x) * 3; gz = h.z + (h.z - w.z) * 3; keep = 0; }
      // back off when hurt — but only for a while, then fight again
      this.fleeT -= dt; if (h.hp < h.max * 0.3 && !this.botBrave && this.fleeT < -8) this.fleeT = 3.5;
      if (this.fleeT > 0) { const t2 = this.nearestEnemy(h, 8); if (t2) { gx = h.x - (t2.x - h.x) * 2; gz = h.z - (t2.z - h.z) * 2; keep = 0; } }
      if (t && Math.hypot(t.x - h.x, t.z - h.z) < 6 && this.botT <= 0) { this.botT = 2; if (h.specCD <= 0) this.special(h); else if (this.bombs > 0 && Math.random() < 0.3) this.throwBomb(); }
      this.autoAttack = true;
    }
    const dx = gx - h.x, dz = gz - h.z, d = Math.hypot(dx, dz) || 1;
    const go = d > keep + 0.4 ? 1 : d < keep - 1 ? -0.6 : 0;
    this.stickX = dx / d * go; this.stickZ = dz / d * go;
    // walked into scenery? side-step for a moment
    this.stuckT += dt;
    if (this.stuckT > 1) { this.stuckT = 0; if (go !== 0 && Math.hypot(h.x - this.botX, h.z - this.botZ) < 0.8) this.sideT = 1; this.botX = h.x; this.botZ = h.z; }
    if (this.sideT > 0) { this.sideT -= dt; const sx = -this.stickZ, sz = this.stickX; this.stickX = sx * 0.9 + this.stickX * 0.3; this.stickZ = sz * 0.9 + this.stickZ * 0.3; }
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
    const s = this.h * this.renderer.getPixelRatio() / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.camera.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.camera.fov); this.arena?.setPxScale(s);
  }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointer); window.removeEventListener("pointerup", this.onPointer); this.renderer.domElement.removeEventListener("pointermove", this.onMove);
    this.gov.dispose(); this.arena?.dispose();
    for (const r of this.rigs.values()) r.dispose(); for (const b of this.weaponB.values()) b.dispose(); for (const b of this.loot) b.dispose();
    for (const m of [this.slashMesh, this.warnMesh, this.shotMesh, this.ringMesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.crownMesh.geometry.dispose(); (this.crownMesh.material as THREE.Material).dispose();
    this.fx.dispose(); this.glow.dispose(); this.blasts.dispose(); this.rigMat.dispose(); this.lootMat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
  }
}

const tmpTarget = { x: 0, z: 0, r: 0.8 };
const MOB_COL: Partial<Record<MobKind, number[]>> = {
  skeleton: [0xe8e0cc, 0xd8d0bc, 0x9a8a6a], imp: [0xc83a2a, 0xe86a4a, 0x2a1a1a], wolf: [0x5a5a62, 0x3a3a42, 0x4a4a52], cultist: [0x3a1a4a, 0xd08aff, 0x2a1030],
  golem: [0x6a6e78, 0x5a5e68, 0xffb04a], bat: [0x3a2a4a, 0x2a1a3a, 0xff4a5a], spider: [0x2a2a32, 0x3a3a42, 0xff3a3a], slime: [0x5ad84a, 0xb8ffb0, 0x3aa83a],
};
function hex(s: string) { return parseInt(s.slice(1), 16); }
function blankUnit(): Unit {
  return {
    on: false, id: 0, kind: "mob", team: 99, champ: "ember", mob: null, boss: null, name: "", elite: false, x: 0, z: 0, y: 0, vx: 0, vz: 0, face: 0, speed: 4, r: 0.4, scale: 1,
    hp: 1, max: 1, level: 1, dmgMul: 1, weapon: "broadsword", atkCD: 0, atkT: 0, atkDir: 1, charging: false, chargeT: 0, dashT: 0, dashCD: 0, specCD: 3, castT: 0,
    flash: 0, freeze: 0, burn: 0, stun: 0, dead: false, deadT: 0, think: 0, target: 0, flee: 0, aimX: 0, aimZ: 0, haste: 0, st: 0, stT: 0, lunge: 0, move: -1, staggers: 0, ph: 0, value: 1, recoil: 0,
    a: new THREE.Color(1, 1, 1), b: new THREE.Color(1, 1, 1), hitBy: 0, swing: 0.35,
  };
}
void tmpC2;
