// Throttle Isles — the 3D game. One rider, one bike, a plank road strung across floating islands in the sky. You hold
// the throttle, steer, jump, burn nitro, and in the air you flip and spin (land straight or you wipe out). Every section
// of the road has a job — just make it, grab the stars, land tricks, collect coins, outrun the bridge collapsing behind
// you, stretch the fuel, or blast the boss with cannon pads — and ends at a gate: miss the job and you ride it again.
// Sections chain into the stage and the next stage starts by itself. Fall off or crash and you're back at the last
// checkpoint flag. The camera chases the bike and cuts to cinematic shots for a stage's fly-in, big air in slow motion
// from the side, crashes, the boss's entrance and the finish-line orbit. Everything is drawn instanced and nothing is
// allocated per frame.
import * as THREE from "three";
import { antialiasFor, autoQuality, FrameGovernor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { Track, SURF, type ItemObj } from "./track";
import { Sky } from "./sky";
import { Fx } from "./fx";
import { Blobs, RigBatch, newPose, poseReset, poseRide, poseStand, poseTrick, poseTumble, poseWave } from "./rig";
import { bikeModel, bossModel, hazardModel, islandModel, itemModel, riderParts, type BikeModel, type Model } from "./models";
import { stagePlan, type SectionKind, type StagePlan } from "./stages";
import { bikeOf, riderOf, statsFor, type BikeId, type Levels, type RiderId, type Stats } from "./gear";
import { worldOf, type Hazard, type World } from "./worlds";
import { Ambience, EngineVoice, ear, sfx, sfxAt, type IslesSfx } from "./sound";
import { clamp, damp, lerp, mix, smooth, TAU } from "./util";

export type Mode = "attract" | "intro" | "play" | "crash" | "clear";
export interface Hud {
  mode: Mode; stage: number; title: string; world: string; accent: string;
  sec: number; secs: number; secName: string; goal: string; kind: SectionKind; count: string; prog: number;
  /** 0..1 through the whole stage, and where its sections start */
  along: number; marks: number[];
  speed: number; fuel: number; nitro: number; nitroOn: boolean; shield: boolean; magnet: number;
  coins: number; air: boolean; lowFuel: boolean; behind: number;
  boss: { name: string; hp: number; round: number; rounds: number } | null;
}
export type GameEvent =
  | { k: "intro"; n: number; title: string; target: string; brief: string; world: string; concept: string; resume: boolean; next: boolean; secs: number }
  | { k: "go" } | { k: "section"; i: number; of: number; name: string; goal: string; kind: SectionKind }
  | { k: "sectionClear"; i: number; of: number; name: string; bonus: number } | { k: "sectionFail"; name: string; why: string }
  | { k: "checkpoint" } | { k: "clear"; n: number; title: string; coins: number; stars: number; tricks: number; boss: boolean }
  | { k: "crash"; reason: string } | { k: "respawn" }
  | { k: "trick"; name: string; coins: number; perfect: boolean; n: number } | { k: "bigair"; secs: number }
  | { k: "boss"; name: string; title: string } | { k: "bossHit"; left: number } | { k: "bossFlee" } | { k: "bossDown"; name: string }
  | { k: "pickup"; what: "fuel" | "nitro" | "shield" | "magnet" } | { k: "shieldSave" } | { k: "toast"; text: string; color: string }
  | { k: "progress"; stage: number; section: number };
export interface GameOpts {
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void;
  rider: RiderId; bike: BikeId; levels: Levels; cine: boolean; coins: number; touch: boolean;
}
interface Cine { kind: "intro" | "air" | "boss" | "crash" | "fall" | "fail" | "clear"; t: number; dur: number; side?: number }
interface Bomb { alive: boolean; s: number; x: number; t: number; dur: number; ax: number; ay: number; az: number }
interface Shot { alive: boolean; t: number; dur: number; ax: number; ay: number; az: number }
interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number }
type Inst = { lit: THREE.InstancedMesh; glow: THREE.InstancedMesh };
type ItemKind = ItemObj["kind"];

const G0 = 24;                  // gravity (m/s²)
const FLIP_RATE = 6.8, SPIN_RATE = 7.4;
const RIDER_S = 0.9;
const AHEAD = 300, BEHIND = 40;
const HZ_KINDS: Hazard[] = ["barrel", "sweeper", "piston", "hammer", "mover", "fan", "firebar", "spikes", "bomb", "laser", "rocks"];
const ITEM_KINDS: ItemKind[] = ["coin", "star", "fuel", "nitro", "shield", "magnet", "cannon"];
const ITEM_CAP: Record<ItemKind, number> = { coin: 240, star: 60, fuel: 24, nitro: 24, shield: 12, magnet: 12, cannon: 6 };
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _o = new THREE.Object3D();
_o.rotation.order = "YXZ";
const _pose = newPose();
const wrapA = (a: number) => a - Math.round(a / TAU) * TAU;
const newBody = (): Body => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0 });

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(66, 1, 0.1, 2200);
  readonly q: Quality; readonly phone = isPhone();
  private gov: FrameGovernor;
  private w = 1; private h = 1; private raf = 0; private running = false; private last = 0;
  private mats: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial };
  /** the road of a collapse section is drawn with these: it vanishes behind the falling front */
  private clipMats: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial };
  private clip = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
  private shadows: boolean;
  readonly fx: Fx; private blobs: Blobs; private amb = new Ambience(); private engine = new EngineVoice();
  private onHud: (h: Hud) => void; private onEvent: (e: GameEvent) => void;
  // the course
  track: Track | null = null; private sky: Sky | null = null; private secMesh = new Map<number, THREE.Group>();
  private world: World; private lookW: World;
  private hz = new Map<Hazard, Inst>(); private hzWorld = ""; private hzN: Record<string, number> = {};
  private items = new Map<ItemKind, Inst>(); private itN: Record<string, number> = {};
  private isles: Inst[] = []; private islesWorld = ""; private islN = [0, 0, 0, 0, 0, 0];
  private bombMesh: Inst;
  private bossGrp = new THREE.Group(); private bossWingL = new THREE.Group(); private bossWingR = new THREE.Group(); private bossWorld = "";
  private shieldMesh: THREE.Mesh;
  // the rider and the bike
  riderId: RiderId; bikeId: BikeId; private stats: Stats; private levels: Levels;
  private riderB: RigBatch | null = null;
  private bikeOuter = new THREE.Group(); private bikeInner = new THREE.Group(); private bikeM: BikeModel | null = null;
  private wheelF: THREE.Mesh | null = null; private wheelR: THREE.Mesh | null = null;
  b = { s: 12, x: 0, y: 60, vy: 0, v: 0, xv: 0, slopeV: 0, air: false, airT: 0, flip: 0, spin: 0, style: 0, styleK: 0, lean: 0, wheel: 0, land: 0,
    nitroT: 0, boostT: 0, shield: false, magnet: 0, fuel: 1, nitro: 0.3, emptyT: 0, prevY: 60, gp: 0, predAir: 0, inv: 0, whoosh: false, botFlip: false };
  private rag: Body = newBody(); private brag: Body = newBody();
  private bikePos = new THREE.Vector3(); private ridePos = new THREE.Vector3();
  // input
  private steer = 0; private gas = false; private brake = false; private pitchIn = 0; private nitroHeld = false; private nitroWas = false; private jumpQ = 0;
  cineOn: boolean; private touch: boolean;
  // the stage
  plan: StagePlan; stage = 1; mode: Mode = "attract"; private modeT = 0; private t = 0; private tScale = 1; private slowT = 0; private slowTo = 1;
  sec = 0; private secStars = 0; private secTricks = 0; private secCoins = 0; private bossHits = 0;
  private stageStars = 0; private stageTricks = 0; private stageCoins = 0; coins: number;
  private cpS = 0; private gi = 0; private ii = 0; private hi = 0; private grav = G0;
  private front = -1e9; private frontOn = false; private frontWait = 0; private frontV = 20;
  private cine: Cine | null = null; private airCd = 0; private hudT = 0; private islT = 0; private dustT = 0; private warnT = 0; private resumeSec = 0;
  private boss = { on: false, name: "", s: 0, x: 0, h: 0, side: 1, hp: 3, max: 3, round: 0, rounds: 0, mode: "fly" as "in" | "fly" | "flee" | "down", t: 0, atkT: 3, hitT: 0, wx: 0, wy: 0, wz: 0, yaw: 0, roarT: 6, sideT: 9 };
  private bombs: Bomb[] = []; private shots: Shot[] = [];
  private marks: number[] = [];
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private camYaw = 0; private camY = 60; private shake = 0; private fovKick = 0;
  private botSteer = 0; private botPitch = 0; private skidT = 0; private camSnap = false;
  /** a fixed camera for the key art: [x, y, z, look-at x, y, z] (null in play) */
  photoCam: number[] | null = null;
  /** ride by itself (the menu backdrop and the clip recorder) */
  bot = false;
  /** tests: the bot can crash like a player */
  botMortal = false;

  constructor(host: HTMLElement, o: GameOpts) {
    this.q = (window as unknown as { __islesQ?: Quality }).__islesQ ?? autoQuality();
    this.onHud = o.onHud; this.onEvent = o.onEvent;
    this.riderId = o.rider; this.bikeId = o.bike; this.levels = o.levels; this.stats = statsFor(o.rider, o.bike, o.levels);
    this.cineOn = o.cine; this.coins = o.coins; this.touch = o.touch;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.q), powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(pixelRatioFor(this.q));
    const fullPr = this.renderer.getPixelRatio();
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(fullPr * k); this.resize(this.w, this.h); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.localClippingEnabled = true;
    this.shadows = shadowsFor(this.q);
    this.renderer.shadowMap.enabled = this.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    this.mats = { lit: new THREE.MeshLambertMaterial({ vertexColors: true }), glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) };
    this.clipMats = {
      lit: new THREE.MeshLambertMaterial({ vertexColors: true, clippingPlanes: this.clip, clipIntersection: true }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, clippingPlanes: this.clip, clipIntersection: true }),
    };
    this.fx = new Fx(this.scene, this.phone);
    this.blobs = new Blobs(40); this.scene.add(this.blobs.mesh);
    for (let i = 0; i < 10; i++) this.bombs.push({ alive: false, s: 0, x: 0, t: 0, dur: 1, ax: 0, ay: 0, az: 0 });
    for (let i = 0; i < 6; i++) this.shots.push({ alive: false, t: 0, dur: 1, ax: 0, ay: 0, az: 0 });
    for (const k of ITEM_KINDS) this.items.set(k, this.inst(itemModel(k), ITEM_CAP[k]));
    const bm = hazardModel("bomb", worldOf("meadow"));
    this.bombMesh = this.inst(bm, 16);
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 1), new THREE.MeshBasicMaterial({ color: "#3AF0FF", transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, wireframe: true }));
    this.shieldMesh.visible = false; this.scene.add(this.shieldMesh);
    this.bikeOuter.rotation.order = "YXZ"; this.bossGrp.rotation.order = "YXZ";
    this.bikeOuter.add(this.bikeInner); this.bikeInner.position.y = -0.62; this.scene.add(this.bikeOuter);
    this.bossGrp.visible = false; this.scene.add(this.bossGrp);
    this.camera.rotation.order = "YXZ";
    this.plan = stagePlan(1); this.world = worldOf(this.plan.world); this.lookW = this.world;
    this.setRider(o.rider); this.setBike(o.bike);
    (window as unknown as { __isles?: Game }).__isles = this;
  }
  private inst(m: Model, cap: number): Inst {
    const lit = new THREE.InstancedMesh(m.lit, this.mats.lit, cap), glow = new THREE.InstancedMesh(m.glow, this.mats.glow, cap);
    for (const x of [lit, glow]) { x.frustumCulled = false; x.count = 0; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(x); }
    lit.castShadow = false; lit.receiveShadow = false;
    return { lit, glow };
  }
  private dropInst(m: Inst) { m.lit.geometry.dispose(); m.glow.geometry.dispose(); m.lit.dispose(); m.glow.dispose(); m.lit.removeFromParent(); m.glow.removeFromParent(); }
  private emit(e: GameEvent) { if (this.mode !== "attract") this.onEvent(e); }
  /** the game's own sounds stay quiet behind the menu */
  private snd(k: IslesSfx, o?: { pan?: number; rate?: number; gain?: number; delay?: number }) { if (this.mode !== "attract" && !this.photoCam) sfx(k, o); }
  private sndAt(k: IslesSfx, x: number, y: number, z: number, o?: { rate?: number; gain?: number; far?: number }) { if (this.mode !== "attract" && !this.photoCam) sfxAt(k, x, y, z, o); }

  // ---------------------------------------------------------------- setup
  setRider(id: RiderId) {
    this.riderId = id; this.stats = statsFor(id, this.bikeId, this.levels);
    this.riderB?.dispose();
    this.riderB = new RigBatch(riderParts(riderOf(id).look), 1, this.mats.lit, this.shadows); this.riderB.addTo(this.scene);
  }
  setBike(id: BikeId) {
    this.bikeId = id; this.stats = statsFor(this.riderId, id, this.levels);
    for (const c of [...this.bikeInner.children]) { const m = c as THREE.Mesh; m.geometry.dispose(); m.removeFromParent(); }
    const b = bikeOf(id), M = bikeModel(id, b.color, b.color2); this.bikeM = M;
    const lit = new THREE.Mesh(M.body.lit, this.mats.lit), glow = new THREE.Mesh(M.body.glow, this.mats.glow);
    lit.castShadow = this.shadows; lit.frustumCulled = false; glow.frustumCulled = false;
    this.wheelF = new THREE.Mesh(M.wheel, this.mats.lit); this.wheelF.position.set(0, M.wheelF[0], M.wheelF[1]); this.wheelF.castShadow = this.shadows;
    this.wheelR = new THREE.Mesh(M.wheel.clone(), this.mats.lit); this.wheelR.position.set(0, M.wheelR[0], M.wheelR[1]); this.wheelR.castShadow = this.shadows;
    this.bikeInner.add(lit, glow, this.wheelF, this.wheelR);
  }
  setLevels(l: Levels) { this.levels = l; this.stats = statsFor(this.riderId, this.bikeId, l); }
  setCoins(n: number) { this.coins = n; }
  setCine(on: boolean) { this.cineOn = on; }

  /** load a stage: "attract" for the menu backdrop, "intro" to play it (optionally from a section) */
  load(n: number, mode: "attract" | "intro", o: { section?: number; next?: boolean } = {}) {
    this.stage = n; this.plan = stagePlan(n);
    const P = this.plan;
    this.world = worldOf(P.world); this.lookW = worldOf(P.look);
    for (const g of this.secMesh.values()) this.dropGroup(g);
    this.secMesh.clear();
    this.sky?.dispose();
    this.fx.clear();
    this.track = new Track(P, this.world);
    const T = this.track;
    this.sky = new Sky(this.scene, this.lookW, P, this.q, this.shadows, this.phone, this.mats, 0);
    if (this.hzWorld !== this.world.id) {
      for (const m of this.hz.values()) this.dropInst(m);
      this.hz.clear();
      for (const k of HZ_KINDS) if (this.world.hazards.includes(k)) this.hz.set(k, this.inst(hazardModel(k, this.world), k === "firebar" ? 84 : k === "laser" ? 40 : 24));
      this.hzWorld = this.world.id;
    }
    if (this.islesWorld !== this.lookW.id) {
      for (const m of this.isles) this.dropInst(m);
      this.isles = [0, 1, 2, 3, 4, 5].map((v) => this.inst(islandModel(this.lookW, v), 40));
      this.islesWorld = this.lookW.id;
    }
    if (this.bossWorld !== this.world.id) { this.buildBoss(); this.bossWorld = this.world.id; }
    this.grav = G0 * this.world.gravity * (P.mods.includes("lowgrav") ? 0.62 : 1);
    this.marks = T.secStart.map((s) => s / T.total);
    for (const bb of this.bombs) bb.alive = false; for (const s of this.shots) s.alive = false;
    this.boss.on = false; this.bossGrp.visible = false;
    this.resumeSec = clamp(o.section ?? 0, 0, P.sections.length - 1);
    const s0 = this.resumeSec > 0 ? T.secStart[this.resumeSec] + 8 : 12;
    Object.assign(this.b, { s: s0, x: 0, y: T.heightAt(s0), vy: 0, v: 0, xv: 0, slopeV: 0, air: false, airT: 0, flip: 0, spin: 0, styleK: 0, lean: 0, land: 0, nitroT: 0, boostT: 0, shield: false, magnet: 0, fuel: 1, nitro: 0.3, emptyT: 0, inv: 0, whoosh: false });
    this.b.prevY = this.b.y;
    this.sec = this.resumeSec; this.cpS = s0; this.secStars = this.secTricks = this.secCoins = this.bossHits = 0;
    this.stageStars = this.stageTricks = this.stageCoins = 0;
    this.frontOn = false; this.front = -1e9; this.setClip(-1e9);
    this.seekPointers();
    this.ensureSections();
    this.amb.set(this.lookW.ambient);
    this.camYaw = T.heading(s0); this.camY = this.b.y; this.camPos.set(0, 0, 0); this.camLook.set(0, 0, 0);
    this.mode = mode; this.modeT = 0; this.tScale = 1; this.slowT = 0; this.airCd = 4;
    this.islT = 0;
    if (mode === "attract") { this.cine = null; this.bot = true; this.b.v = 16; this.startSection(this.resumeSec); return; }
    this.bot = false;
    this.cine = { kind: "intro", t: 0, dur: this.cineOn ? 5.4 : 2.4 };
    this.snd("stageStart", { delay: 0.25 });
    this.onEvent({ k: "intro", n, title: P.title, target: P.target, brief: P.brief, world: this.world.name, concept: P.concept, resume: this.resumeSec > 0, next: !!o.next, secs: P.sections.length });
  }
  skipIntro() { if (this.cine?.kind === "intro") this.cine.t = this.cine.dur; }
  private go() {
    this.mode = "play"; this.modeT = 0; this.cine = null;
    this.onEvent({ k: "go" }); this.snd("go");
    this.startSection(this.resumeSec);
  }
  private dropGroup(g: THREE.Group) { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); g.removeFromParent(); }
  /** keep the road built for this section and its neighbours */
  private ensureSections() {
    const T = this.track!, P = this.plan, night = P.time === "night";
    for (const [k, g] of this.secMesh) if (k < this.sec - 1 || k > this.sec + 1) { this.dropGroup(g); this.secMesh.delete(k); }
    for (let k = Math.max(0, this.sec - 1); k <= Math.min(P.sections.length - 1, this.sec + 1); k++) {
      if (this.secMesh.has(k)) continue;
      const g = T.buildSection(k, P.sections[k].kind === "collapse" ? this.clipMats : this.mats, night);
      this.scene.add(g); this.secMesh.set(k, g);
    }
  }
  private seekPointers() {
    const T = this.track!, s = this.b.s;
    this.gi = 0; while (this.gi < T.gates.length && T.gates[this.gi].s <= s) this.gi++;
    this.ii = 0; while (this.ii < T.items.length && T.items[this.ii].s < s - 8) this.ii++;
    this.hi = 0; while (this.hi < T.hazards.length && T.hazards[this.hi].s0 < s - BEHIND) this.hi++;
  }
  private startSection(i: number) {
    const P = this.plan, T = this.track!, S = P.sections[i];
    this.sec = i; this.secStars = this.secTricks = this.secCoins = this.bossHits = 0;
    this.cpS = Math.max(this.b.s - 4, T.secStart[i]);
    this.b.fuel = 1;
    this.ensureSections();
    this.frontOn = S.kind === "collapse"; this.front = T.secStart[i] - 70; this.frontWait = 3; this.setClip(this.front);
    this.frontV = 25 * P.speedK * (0.74 + P.d * 0.1);
    this.emit({ k: "section", i, of: P.sections.length, name: S.name, goal: S.goal, kind: S.kind });
    if (S.kind === "boss") this.bossRound();
    this.saveProgress();
  }
  private saveProgress() { if (this.mode === "play" && !this.bot) this.onEvent({ k: "progress", stage: this.stage, section: this.sec }); }
  progress() { return { stage: this.stage, section: this.sec }; }

  // ---------------------------------------------------------------- input
  setSteer(x: number) { this.steer = clamp(x, -1, 1); }
  setGas(on: boolean) { this.gas = on; }
  setBrake(on: boolean) { this.brake = on; }
  /** in the air: + = back flip, − = front flip */
  setPitch(v: number) { this.pitchIn = clamp(v, -1, 1); }
  setNitro(on: boolean) { this.nitroHeld = on; }
  jump() { this.jumpQ = 0.18; }
  get airborne() { return this.b.air; }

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
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.engine.stop(); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
  }
  frame(dtReal: number) {
    if (this.slowT > 0) { this.slowT -= dtReal; this.tScale = damp(this.tScale, this.slowTo, 0.05, dtReal); } else this.tScale = damp(this.tScale, 1, 0.12, dtReal);
    const dt = dtReal * this.tScale;
    this.t += dt; this.modeT += dtReal;
    this.blobs.begin();
    this.update(dt, dtReal);
    this.draw(dt, dtReal);
  }

  // ---------------------------------------------------------------- update
  private update(dt: number, dtReal: number) {
    const T = this.track; if (!T) return;
    this.amb.update(dtReal);
    this.jumpQ = Math.max(0, this.jumpQ - dt);
    const frozen = !!this.cine && (this.cine.kind === "intro" || this.cine.kind === "boss");
    const riding = (this.mode === "play" || this.mode === "attract") && !frozen;
    this.b.prevY = this.b.y;
    if (riding) {
      if (this.bot) this.botDrive();
      this.ride(dt);
      if (this.mode === "play" || this.mode === "attract") { this.gates(); this.pickups(); }
      this.collapse(dt);
    } else if (this.mode === "clear") {
      const B = this.b; B.v = damp(B.v, 0, 0.5, dt); B.s += B.v * dt; const f = T.floor(B.s, B.x, this.t); if (!Number.isNaN(f)) B.y = f;
    } else if (this.mode === "crash") this.ragdoll(dt);
    this.bossUpdate(dt);
    this.hazards(dt);
    this.bombsUpdate(dt);
    this.shotsUpdate(dt);
    this.b.inv = Math.max(0, this.b.inv - dt);
    this.b.land = Math.max(0, this.b.land - dt * 3);
    this.airCd -= dtReal;
    if (this.cine) {
      this.cine.t += dtReal;
      if (this.cine.t >= this.cine.dur) {
        const k = this.cine.kind; this.cine = null;
        if (k === "intro") this.go();
        else if (k === "air") this.camSnap = true; // cut straight back to the chase
        else if (k === "crash" || k === "fall" || k === "fail") this.respawn();
        else if (k === "clear") this.nextStage();
      }
    }
    // the engine's voice
    const B = this.b;
    if (!this.bot && this.running && (this.mode === "play" || this.mode === "intro")) {
      this.engine.start(this.bikeId === "chopper" ? 0.8 : this.bikeId === "scooter" ? 1.35 : this.bikeId === "sport" ? 1.15 : 1);
      this.engine.set(clamp(B.v / (this.stats.top * 1.2), 0, 1.2), this.gas || this.bot ? 1 : 0, B.air, B.nitroT > 0);
    } else this.engine.stop();
    this.hudT -= dtReal;
    if (this.hudT <= 0 && this.mode !== "attract") { this.hudT = 0.1; this.emitHud(); }
  }

  /** the bike on the road, in the road's own frame: s along it, x across, y up */
  private ride(dt: number) {
    const B = this.b, T = this.track!, st = this.stats, P = this.plan, S = P.sections[this.sec];
    const surf = B.air ? SURF.plank : T.surfAt(B.s);
    // nitro burns while held
    const nitro = this.nitroHeld && B.nitro > 0.01 && !B.air;
    if (nitro) { B.nitroT = 0.15; B.nitro = Math.max(0, B.nitro - dt / st.nitroTime); if (!this.nitroWas) { this.snd("nitro"); this.fovKick = 6; } }
    this.nitroWas = nitro;
    B.nitroT = Math.max(0, B.nitroT - dt); B.boostT = Math.max(0, B.boostT - dt); B.magnet = Math.max(0, B.magnet - dt);
    const top = st.top * P.speedK * (B.nitroT > 0 ? 1.4 : 1) * (B.boostT > 0 ? 1.35 : 1) * (surf === SURF.mud ? 0.6 : 1) * (this.mode === "attract" ? 0.85 : 1);
    const fuelOk = B.fuel > 0;
    const gas = (this.bot || this.gas) && fuelOk && !this.brake;
    // fuel
    if (this.mode === "play" && !this.bot) {
      const drain = (S.kind === "fuel" ? 1 / 40 : 1 / 170) * st.fuelRate * (gas ? 1 : 0.3);
      B.fuel = Math.max(0, B.fuel - drain * dt);
      if (B.fuel < 0.2 && B.fuel > 0) { this.warnT -= dt; if (this.warnT <= 0) { this.snd("warn"); this.warnT = 2.4; } }
      if (!fuelOk && !B.air && B.v < 2.5) { B.emptyT += dt; if (B.emptyT > 1.0) { this.snd("empty"); this.wipe("Out of fuel!", false); return; } } else B.emptyT = 0;
    }
    if (!B.air) {
      if (gas) B.v += (top - B.v) * Math.min(1, st.accel * 0.085 * dt) + (B.v < 9 ? 7 * dt : 0);
      else if (this.brake) B.v = Math.max(0, B.v - 26 * dt);
      else B.v = Math.max(0, B.v - (fuelOk ? 3 : 7) * dt);
      if (B.v > top) B.v = Math.max(top, B.v - 9 * dt);
      // steering: grip pulls the sideways speed to where you point; curves push you out; ice and mud let go
      const slick = surf === SURF.ice ? 0.24 : surf === SURF.mud ? 0.7 : 1;
      const grip = Math.min(1.7, st.grip * slick * (1 - this.world.track.slick * 0.45) * (P.mods.includes("ice") ? 0.65 : 1));
      const steer = this.bot ? this.botSteer : this.steer;
      const steerSpd = 4 + B.v * 0.17;
      const curv = (T.heading(B.s + 3) - T.heading(B.s - 3)) / 6;
      const cent = curv * B.v * B.v * 0.14 * (1.25 - Math.min(1, grip) * 0.5);
      B.xv += (steer * steerSpd - B.xv) * Math.min(1, 6.5 * grip * dt) + cent * dt;
    } else {
      // a little air control
      B.xv += (this.bot ? this.botSteer : this.steer) * 2.2 * dt;
    }
    B.s += B.v * dt; B.x += B.xv * dt;
    if (!B.air) {
      const f = T.floor(B.s, B.x, this.t);
      if (Number.isNaN(f)) this.takeoff(B.slopeV);
      else {
        if (f - B.y > 0.75) { this.wipe("Slammed into a ledge!", true); return; }
        const want = (f - B.y) / Math.max(1e-4, dt);
        if (want < B.slopeV - this.grav * dt * 1.6 && f < B.y - 0.08) this.takeoff(B.slopeV);
        else {
          B.slopeV = clamp(want, -30, 30); B.y = f;
          if (surf === SURF.boost && B.boostT < 0.5) { B.boostT = 1.0; B.v = Math.max(B.v, st.top * P.speedK * 1.3); this.snd("boostPad"); this.fovKick = 7; }
          if (surf === SURF.bounce) { this.takeoff(Math.max(B.slopeV, 0) + 13.5); this.snd("bounce"); }
          else if (this.jumpQ > 0) { this.jumpQ = 0; this.takeoff(Math.max(0, B.slopeV) + st.jump); this.snd("jump"); }
        }
      }
    }
    if (B.air) {
      B.vy -= this.grav * dt; B.y += B.vy * dt; B.airT += dt;
      const pin = this.bot ? this.botPitch : this.pitchIn, sin = this.bot ? 0 : this.steer;
      if (Math.abs(pin) > 0.1) B.flip += pin * FLIP_RATE * dt;
      else { const r = wrapA(B.flip); if (Math.abs(r) < 1.35) B.flip -= r * Math.min(1, 4.6 * dt); }
      if (Math.abs(sin) > 0.35 && B.airT > 0.12) B.spin += Math.sign(sin) * (Math.abs(sin) - 0.35) / 0.65 * SPIN_RATE * dt;
      else { const r = wrapA(B.spin); if (Math.abs(r) < 1.3) B.spin -= r * Math.min(1, 5 * dt); }
      const rot = Math.abs(pin) > 0.1 || (Math.abs(sin) > 0.35 && B.airT > 0.12);
      B.styleK = damp(B.styleK, rot ? 1 : 0, 0.08, dt);
      if (rot && !B.whoosh) { B.whoosh = true; this.snd("trick", { rate: 0.9 + Math.random() * 0.2 }); }
      const f = T.floor(B.s, B.x, this.t);
      if (!Number.isNaN(f) && B.y <= f) {
        // touching down (or riding up onto a road that climbs under you); only coming up from well below the deck
        // — a jump that fell short — is a crash
        if (B.prevY < f - 1.6) { this.wipe("Smacked into the edge!", true); return; }
        this.landed(f);
      } else if (B.y < T.heightAt(B.s) - 24) this.fallOff();
    }
  }
  private takeoff(vy: number) {
    const B = this.b;
    B.air = true; B.vy = vy; B.airT = 0; B.flip = 0; B.spin = 0; B.styleK = 0; B.whoosh = false; B.botFlip = false;
    B.style = Math.floor(Math.random() * 4);
    B.predAir = this.predictAir();
    if (B.predAir > 1.05 && this.cineOn && this.airCd <= 0 && (this.mode === "play" || this.mode === "attract") && !this.photoCam) {
      this.airCd = this.bot ? 9 : 16;
      this.cine = { kind: "air", t: 0, dur: Math.min(1.5, B.predAir * 0.85), side: B.x > 0.3 ? -1 : B.x < -0.3 ? 1 : Math.random() < 0.5 ? -1 : 1 };
      this.slowT = Math.min(1.2, B.predAir * 0.6); this.slowTo = 0.42;
    }
  }
  /** how long the bike will be in the air (a quick ballistic look-ahead) */
  private predictAir() {
    const B = this.b, T = this.track!;
    let s = B.s, y = B.y, vy = B.vy;
    for (let t = 0.05; t < 3.5; t += 0.05) {
      vy -= this.grav * 0.05; y += vy * 0.05; s += B.v * 0.05;
      const f = T.floor(s, B.x, this.t);
      if (!Number.isNaN(f) && y <= f && vy < 0) return t;
      if (y < T.heightAt(s) - 20) return 3.5;
    }
    return 3.5;
  }
  private landed(f: number) {
    const B = this.b, st = this.stats, T = this.track!;
    const rf = wrapA(B.flip), rs = wrapA(B.spin);
    const flips = Math.abs(Math.round(B.flip / TAU)), spins = Math.abs(Math.round(B.spin / TAU));
    const ok = Math.abs(rf) < 0.62 * st.land && Math.abs(rs) < 0.72 * st.land;
    const dir = B.flip > 0 ? 1 : -1, perfect = Math.abs(rf) < 0.16 && Math.abs(rs) < 0.2, air = B.airT, vy = B.vy;
    B.air = false; B.y = f; B.vy = 0; B.slopeV = ((T.heightAt(B.s + 1) - T.heightAt(B.s - 1)) / 2) * B.v;
    B.flip = 0; B.spin = 0; B.styleK = 0;
    if (this.cine?.kind === "air") { this.cine.t = Math.max(this.cine.t, this.cine.dur - 0.25); this.slowT = 0; }
    if (!ok && (!this.bot || this.botMortal)) {
      if (B.shield) { B.shield = false; this.snd("shield"); this.emit({ k: "shieldSave" }); }
      else { this.wipe("Bad landing!", true); return; }
    }
    const hard = vy < -17;
    B.land = hard ? 1 : 0.6;
    this.snd(hard ? "landHard" : "land", { gain: hard ? 1 : 0.8 });
    this.fx.ring(this.bikePos.x, this.bikePos.y, this.bikePos.z, hard ? 3 : 2, "#FFFFFF", 0.4);
    this.fx.chunks(this.bikePos.x, this.bikePos.y + 0.1, this.bikePos.z, hard ? 10 : 5, this.world.track.a, 3, 0.12);
    if (hard) { B.v *= 0.92; this.shake = Math.max(this.shake, 0.3); }
    if (flips + spins > 0) this.trickDone(flips, spins, dir, perfect && ok);
    else if (air > 1.4 && this.mode === "play") { const c = Math.round(air * 8); this.coins += c; this.emit({ k: "bigair", secs: Math.round(air * 10) / 10 }); }
  }
  private trickDone(flips: number, spins: number, dir: number, perfect: boolean) {
    const B = this.b, st = this.stats, n = flips + spins;
    const mult = ["", "", "Double ", "Triple ", "Quad ", "Mega "];
    const fName = flips ? `${mult[Math.min(5, flips)]}${dir > 0 ? "Backflip" : "Frontflip"}` : "";
    const sName = spins ? `${spins * 360}` : "";
    const name = [fName, sName].filter(Boolean).join(" + ");
    const coins = Math.round((flips * 30 + spins * 20) * st.trick * (perfect ? 1.5 : 1) * (1 + Math.min(1.5, (n - 1) * 0.5)));
    this.coins += coins; this.secTricks += n; this.stageTricks += n;
    B.nitro = Math.min(1, B.nitro + (0.16 * n + (perfect ? 0.12 : 0)) * st.nitroFill);
    this.snd(perfect ? "perfect" : "combo");
    this.fx.spark(this.bikePos.x, this.bikePos.y + 1, this.bikePos.z, perfect ? 26 : 14, perfect ? "#FFD23F" : "#7CF5FF", 6);
    this.emit({ k: "trick", name, coins, perfect, n });
  }
  /** a crash: the rider flies, the bike tumbles, back at the checkpoint in a moment */
  private wipe(reason: string, tumble: boolean) {
    if (this.mode !== "play" && this.mode !== "attract") return;
    const B = this.b;
    if (this.bot && !this.botMortal) { B.air = false; B.flip = 0; B.spin = 0; const f = this.track!.floor(B.s, B.x, this.t); if (!Number.isNaN(f)) B.y = f; else this.botRescue(); return; }
    this.mode = "crash"; this.modeT = 0;
    const T = this.track!, yaw = T.heading(B.s), fx = Math.sin(yaw), fz = Math.cos(yaw);
    const R = this.rag, K = this.brag;
    R.x = this.ridePos.x; R.y = this.ridePos.y + 0.9; R.z = this.ridePos.z;
    R.vx = fx * B.v * 0.7 + (Math.random() - 0.5) * 3; R.vz = fz * B.v * 0.7 + (Math.random() - 0.5) * 3; R.vy = 5 + Math.random() * 3 + Math.max(0, B.vy * 0.3);
    R.rx = 0; R.ry = yaw; R.rz = 0; R.wx = 6 + Math.random() * 4; R.wy = (Math.random() - 0.5) * 4; R.wz = (Math.random() - 0.5) * 6;
    K.x = this.bikePos.x; K.y = this.bikePos.y + 0.6; K.z = this.bikePos.z;
    K.vx = fx * B.v * 0.55; K.vz = fz * B.v * 0.55; K.vy = tumble ? 4 + Math.random() * 2 : 0;
    K.rx = this.bikeOuter.rotation.x; K.ry = this.bikeOuter.rotation.y; K.rz = this.bikeOuter.rotation.z;
    K.wx = tumble ? 5 + Math.random() * 5 : 0; K.wy = tumble ? (Math.random() - 0.5) * 6 : 0; K.wz = tumble ? (Math.random() - 0.5) * 8 : 0;
    if (!tumble) { R.vx = R.vz = 0; R.vy = 0; R.wx = R.wy = R.wz = 0; }
    if (tumble) {
      this.snd("crash"); this.shake = 0.7;
      const bc = bikeOf(this.bikeId);
      this.fx.chunks(K.x, K.y, K.z, 16, bc.color, 6, 0.16, fx, fz); this.fx.chunks(K.x, K.y, K.z, 8, bc.color2, 5, 0.12, fx, fz);
      this.fx.spark(K.x, K.y, K.z, 22, "#FFD23F", 7); this.fx.puff(K.x, K.y, K.z, 1.4, 0.5);
      this.slowT = 0.55; this.slowTo = 0.32;
    }
    this.cine = { kind: "crash", t: 0, dur: tumble ? 2.1 : 1.4 };
    this.emit({ k: "crash", reason });
  }
  private fallOff() {
    if (this.bot && !this.botMortal) { this.botRescue(); return; }
    this.mode = "crash"; this.modeT = 0;
    const R = this.rag, K = this.brag, B = this.b, yaw = this.track!.heading(B.s);
    K.x = this.bikePos.x; K.y = this.bikePos.y + 0.6; K.z = this.bikePos.z; K.vx = Math.sin(yaw) * B.v * 0.6; K.vz = Math.cos(yaw) * B.v * 0.6; K.vy = B.vy;
    K.rx = this.bikeOuter.rotation.x; K.ry = this.bikeOuter.rotation.y; K.rz = this.bikeOuter.rotation.z; K.wx = 1.5; K.wy = 0.4; K.wz = 0.8;
    Object.assign(R, { x: this.ridePos.x, y: this.ridePos.y + 0.9, z: this.ridePos.z, vx: K.vx, vy: K.vy + 1.5, vz: K.vz, rx: 0, ry: yaw, rz: 0, wx: 2.5, wy: 1, wz: 1.5 });
    this.snd("fall");
    this.cine = { kind: "fall", t: 0, dur: 1.8 };
    this.emit({ k: "crash", reason: "Off the edge!" });
  }
  private ragdoll(dt: number) {
    for (const R of [this.rag, this.brag]) {
      R.vy -= this.grav * dt; R.x += R.vx * dt; R.y += R.vy * dt; R.z += R.vz * dt;
      R.rx += R.wx * dt; R.ry += R.wy * dt; R.rz += R.wz * dt;
      if (this.cine?.kind !== "fall") {
        // bounce on the road where it is (roughly: the road's height near the crash)
        const fy = this.track!.heightAt(this.b.s) + 0.4;
        if (R.y < fy && R.vy < 0 && R.y > fy - 1.5) { R.y = fy; R.vy *= -0.35; R.vx *= 0.7; R.vz *= 0.7; R.wx *= 0.6; R.wy *= 0.6; R.wz *= 0.6; if (Math.abs(R.vy) > 2) this.fx.puff(R.x, R.y, R.z, 0.6, 0.75); }
      }
    }
  }
  private respawn() {
    const P = this.plan, T = this.track!, S = P.sections[this.sec], B = this.b;
    const restart = S.kind === "collapse" || S.kind === "fuel" || this.cineKindWas === "fail";
    this.cineKindWas = "";
    if (restart) this.restartSection();
    const s0 = this.cpS + 1;
    Object.assign(B, { s: s0, x: 0, y: T.heightAt(s0), vy: 0, v: 9, xv: 0, slopeV: 0, air: false, airT: 0, flip: 0, spin: 0, styleK: 0, lean: 0, land: 0, nitroT: 0, boostT: 0, emptyT: 0, inv: 1.6 });
    const f = T.floor(s0, 0, this.t); if (!Number.isNaN(f)) B.y = f;
    B.prevY = B.y;
    B.fuel = restart ? 1 : Math.max(B.fuel, 0.55);
    this.seekPointers();
    this.camYaw = T.heading(s0);
    this.mode = "play"; this.modeT = 0; this.cine = null;
    this.snd("respawn");
    this.emit({ k: "respawn" });
  }
  private cineKindWas = "";
  private restartSection() {
    const T = this.track!, i = this.sec;
    T.resetSection(i);
    this.secStars = this.secTricks = this.secCoins = 0;
    if (this.boss.on && this.plan.sections[i].kind === "boss") { this.bossHits = 0; this.boss.hp = this.boss.max; this.boss.mode = "fly"; }
    this.cpS = T.secStart[i] + 2;
    this.front = T.secStart[i] - 70; this.frontWait = 3; this.setClip(this.front);
    for (const b of this.bombs) b.alive = false;
  }
  private checkpoint(s: number) {
    const k = this.plan.sections[this.sec].kind;
    if (k === "collapse" || k === "fuel") return; // these sections restart from their gate
    this.cpS = s; this.snd("checkpoint");
    this.emit({ k: "checkpoint" });
    this.saveProgress();
  }
  private gates() {
    const T = this.track!, B = this.b;
    while (this.gi < T.gates.length && T.gates[this.gi].s <= B.s) {
      const g = T.gates[this.gi++];
      if (g.sec !== this.sec) continue;
      if (g.end) { this.sectionGate(); return; }
      this.checkpoint(g.s);
    }
  }
  private goalMet(): { ok: boolean; why: string } {
    const S = this.plan.sections[this.sec];
    switch (S.kind) {
      case "stars": return { ok: this.secStars >= S.count, why: `You grabbed ${this.secStars} of ${S.count} stars.` };
      case "tricks": return { ok: this.secTricks >= S.count, why: `You landed ${this.secTricks} of ${S.count} tricks.` };
      case "coins": return { ok: this.secCoins >= S.count, why: `You collected ${this.secCoins} of ${S.count} coins.` };
      case "boss": return { ok: this.bossHits >= S.count, why: `You hit ${this.bossHits} of ${S.count} cannon pads.` };
      default: return { ok: true, why: "" };
    }
  }
  private sectionGate() {
    const P = this.plan, S = P.sections[this.sec];
    const g = this.goalMet();
    if (!g.ok && this.mode === "play" && !this.bot) {
      this.snd("gateFail");
      this.emit({ k: "sectionFail", name: S.name, why: g.why });
      this.mode = "crash"; this.cineKindWas = "fail";
      this.brag.x = this.bikePos.x; this.brag.y = this.bikePos.y + 0.6; this.brag.z = this.bikePos.z;
      Object.assign(this.brag, { vx: 0, vy: 0, vz: 0, rx: this.bikeOuter.rotation.x, ry: this.bikeOuter.rotation.y, rz: this.bikeOuter.rotation.z, wx: 0, wy: 0, wz: 0 });
      Object.assign(this.rag, { x: this.ridePos.x, y: this.ridePos.y + 0.9, z: this.ridePos.z, vx: 0, vy: 0, vz: 0, rx: 0, ry: this.brag.ry, rz: 0, wx: 0, wy: 0, wz: 0 });
      this.cine = { kind: "fail", t: 0, dur: 1.6 };
      return;
    }
    const last = this.sec >= P.sections.length - 1;
    const bonus = 25 + Math.round(P.d * 50);
    if (this.mode === "play") { this.coins += bonus; this.snd("gate"); this.fovKick = 5; }
    this.emit({ k: "sectionClear", i: this.sec, of: P.sections.length, name: S.name, bonus });
    if (last) { if (this.mode === "attract") { this.load(this.stage, "attract"); return; } this.stageClear(); return; }
    this.startSection(this.sec + 1);
  }
  private stageClear() {
    const P = this.plan;
    this.mode = "clear"; this.modeT = 0;
    this.cine = { kind: "clear", t: 0, dur: 4.4 };
    this.snd("stageClear");
    this.emit({ k: "clear", n: this.stage, title: P.title, coins: this.stageCoins, stars: this.stageStars, tricks: this.stageTricks, boss: P.sections.some((s) => s.kind === "boss") });
  }
  private nextStage() { this.load(this.stage + 1, "intro", { next: true }); }

  // ---------------------------------------------------------------- the falling bridge
  private setClip(front: number) {
    const T = this.track; if (!T) return;
    const s = Math.max(0, front), yaw = T.at(s, 0, T.heightAt(s), _v1);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    // clipped where all three are negative: behind the front, and within 34 m to either side of the road
    this.clip[0].setFromNormalAndCoplanarPoint(_v2.set(fx, 0, fz), _v1);
    this.clip[1].setFromNormalAndCoplanarPoint(_v2.set(rx, 0, rz), _v3.copy(_v1).addScaledVector(_v2, 34));
    this.clip[2].setFromNormalAndCoplanarPoint(_v2.set(-rx, 0, -rz), _v3.copy(_v1).addScaledVector(_v2, 34));
  }
  private collapse(dt: number) {
    if (!this.frontOn || this.mode !== "play") return;
    const T = this.track!;
    if (this.frontWait > 0) { this.frontWait -= dt; return; }
    const prev = this.front;
    // it speeds up if you dawdle far ahead of it… and slows a touch when it's right on you
    const gap = this.b.s - this.front;
    this.front += this.frontV * (gap > 120 ? 1.25 : gap < 15 ? 0.9 : 1) * dt;
    T.crumble(prev, this.front, this.t);
    this.setClip(this.front);
    // planks breaking off and falling
    if (gap < 90) {
      const yaw = T.at(this.front, (Math.random() - 0.5) * 4, T.heightAt(this.front), _v1);
      this.fx.chunks(_v1.x, _v1.y - 0.3, _v1.z, 2, Math.random() < 0.5 ? this.world.track.a : this.world.track.b, 1.5, 0.3, Math.sin(yaw) * 0.2, Math.cos(yaw) * 0.2);
      if (Math.random() < dt * 3) this.sndAt("crumble", _v1.x, _v1.y, _v1.z, { far: 40 });
      if (gap < 30) this.shake = Math.max(this.shake, 0.08);
    }
  }

  // ---------------------------------------------------------------- pickups
  private pickups() {
    const T = this.track!, B = this.b, st = this.stats, L = T.items;
    while (this.ii < L.length && L[this.ii].s < B.s - 8) this.ii++;
    const coinR = st.magnet * 0.55 + (B.magnet > 0 ? 6.5 : 0);
    const reach = Math.max(3, coinR);
    for (let i = this.ii; i < L.length; i++) {
      const it = L[i];
      if (it.s > B.s + reach) break;
      if (it.taken) continue;
      const R = it.kind === "coin" ? Math.max(1.1, coinR) : it.kind === "cannon" ? 1.9 : 1.4;
      if (Math.abs(it.s - B.s) > R || Math.abs(it.x - B.x) > R + (it.kind === "cannon" ? 0.6 : 0)) continue;
      if (Math.abs(it.y - (B.y + 0.9)) > R + 1.2) continue;
      if (it.kind === "cannon" && !(this.boss.on && (this.boss.mode === "fly" || this.boss.mode === "in"))) continue;
      it.taken = true;
      T.at(it.s, it.x, it.y, _v1);
      switch (it.kind) {
        case "coin":
          this.coins++; this.secCoins++; this.stageCoins++;
          this.snd("coin", { rate: 0.95 + (this.secCoins % 8) * 0.035 });
          this.fx.spark(_v1.x, _v1.y, _v1.z, 4, "#FFD23F", 2.5);
          if (coinR > 1.6) this.fx.tracer(_v1.x, _v1.y, _v1.z, this.bikePos.x, this.bikePos.y + 0.9, this.bikePos.z, "#FFD23F", 0.06, 0.12);
          break;
        case "star":
          this.secStars++; this.stageStars++; this.coins += 10;
          this.snd("star"); this.fx.spark(_v1.x, _v1.y, _v1.z, 16, "#FFE14A", 5); this.fx.ring(_v1.x, _v1.y - 0.6, _v1.z, 2.2, "#FFE14A", 0.4);
          break;
        case "fuel": B.fuel = Math.min(1, B.fuel + 0.42); this.snd("fuel"); this.emit({ k: "pickup", what: "fuel" }); this.fx.spark(_v1.x, _v1.y, _v1.z, 10, "#FF6A3A", 3); break;
        case "nitro": B.nitro = Math.min(1, B.nitro + 0.5 * st.nitroFill); this.snd("nitroPick"); this.emit({ k: "pickup", what: "nitro" }); this.fx.spark(_v1.x, _v1.y, _v1.z, 10, "#3AF0FF", 3); break;
        case "shield": B.shield = true; this.snd("shield"); this.emit({ k: "pickup", what: "shield" }); break;
        case "magnet": B.magnet = 12; this.snd("magnet"); this.emit({ k: "pickup", what: "magnet" }); break;
        case "cannon": this.fire(_v1.x, _v1.y, _v1.z); break;
      }
    }
  }

  // ---------------------------------------------------------------- the boss
  private buildBoss() {
    for (const c of [...this.bossGrp.children]) c.removeFromParent();
    this.bossGrp.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    this.bossWingL = new THREE.Group(); this.bossWingR = new THREE.Group();
    const w = this.world, M = bossModel(w.boss.kind, w.boss.color, w.accent);
    const mk = (m: Model, parent: THREE.Object3D) => { const a = new THREE.Mesh(m.lit, this.mats.lit), b = new THREE.Mesh(m.glow, this.mats.glow); a.frustumCulled = false; b.frustumCulled = false; a.castShadow = this.shadows; parent.add(a, b); };
    mk(M.body, this.bossGrp); mk(M.wingL, this.bossWingL); mk(M.wingR, this.bossWingR);
    this.bossGrp.add(this.bossWingL, this.bossWingR);
  }
  private bossRound() {
    const P = this.plan, Bo = this.boss, w = this.world;
    const first = P.sections.findIndex((s) => s.kind === "boss");
    Bo.rounds = P.sections.filter((s) => s.kind === "boss").length;
    Bo.round = this.sec - first;
    Bo.max = P.sections[this.sec].count; Bo.hp = Bo.max; this.bossHits = 0;
    Bo.name = w.boss.name; Bo.atkT = 3.5; Bo.t = 0; Bo.sideT = 9;
    const fresh = !Bo.on;
    Bo.on = true; Bo.mode = "in"; Bo.s = this.b.s - 70; Bo.x = 26; Bo.h = 26; Bo.side = 1;
    this.bossGrp.visible = true;
    this.sndAt("bossRoar", this.bikePos.x, this.bikePos.y + 10, this.bikePos.z, { gain: 1.1, far: 200 });
    if (this.mode === "play") {
      if (fresh) this.emit({ k: "boss", name: w.boss.name, title: w.boss.title });
      if (this.cineOn && fresh) this.cine = { kind: "boss", t: 0, dur: 2.8 };
    }
  }
  private fire(x: number, y: number, z: number) {
    this.snd("cannon"); this.fx.blast(x, y, z, 0.8, "#FF8A2A"); this.shake = Math.max(this.shake, 0.25);
    const s = this.shots.find((q) => !q.alive); if (!s) return;
    s.alive = true; s.t = 0; s.dur = 0.8; s.ax = x; s.ay = y + 0.5; s.az = z;
  }
  private bossUpdate(dt: number) {
    const Bo = this.boss; if (!Bo.on) return;
    const T = this.track!, B = this.b, P = this.plan;
    Bo.t += dt; Bo.hitT = Math.max(0, Bo.hitT - dt);
    if (Bo.mode === "in" || Bo.mode === "fly") {
      Bo.sideT -= dt; if (Bo.sideT <= 0) { Bo.side = -Bo.side; Bo.sideT = 7 + Math.random() * 5; this.sndAt("bossSwoop", Bo.wx, Bo.wy, Bo.wz, { far: 120 }); }
      const ts = B.s + 24 + Math.sin(Bo.t * 0.5) * 9, tx = Bo.side * (13 + Math.sin(Bo.t * 0.8) * 4), th = 9 + Math.sin(Bo.t * 1.3) * 2;
      // it keeps pace with the bike and eases onto its spot beside the road
      Bo.s += B.v * dt;
      Bo.s = damp(Bo.s, ts, Bo.mode === "in" ? 0.7 : 0.4, dt); Bo.x = damp(Bo.x, tx, 0.9, dt); Bo.h = damp(Bo.h, th, 0.7, dt);
      if (Bo.mode === "in" && Bo.t > 1.5 && Math.abs(Bo.s - ts) < 10) Bo.mode = "fly";
      Bo.roarT -= dt; if (Bo.roarT <= 0) { Bo.roarT = 8 + Math.random() * 6; this.sndAt("bossRoar", Bo.wx, Bo.wy, Bo.wz, { far: 160 }); }
      if (Bo.mode === "fly" && this.mode === "play" && !this.cine) {
        Bo.atkT -= dt;
        if (Bo.atkT <= 0) {
          Bo.atkT = lerp(3.4, 1.8, P.d) * (0.8 + Math.random() * 0.4);
          const n = 1 + Math.floor(P.d * 2 + Math.random() * 1.2), w = T.widthAt(B.s + 30);
          for (let i = 0; i < n; i++) this.dropBomb(B.s + Math.max(10, B.v) * (1.25 + i * 0.32) + Math.random() * 4, (Math.random() - 0.5) * w * 1.6);
        }
      }
    } else if (Bo.mode === "flee") {
      Bo.s += (B.v + 30) * dt; Bo.h += 8 * dt;
      if (Bo.t > 4) { Bo.mode = "fly"; Bo.on = false; this.bossGrp.visible = false; }
    } else if (Bo.mode === "down") {
      Bo.h -= (4 + Bo.t * 10) * dt; Bo.s += B.v * 0.6 * dt;
      if (Math.random() < dt * 8) { this.fx.blast(Bo.wx + (Math.random() - 0.5) * 6, Bo.wy + (Math.random() - 0.5) * 3, Bo.wz + (Math.random() - 0.5) * 6, 1.4); }
      if (Bo.t > 3.5) { Bo.on = false; this.bossGrp.visible = false; }
    }
    Bo.yaw = T.at(Bo.s, Bo.x, T.heightAt(Bo.s) + Bo.h, _v1);
    Bo.wx = _v1.x; Bo.wy = _v1.y; Bo.wz = _v1.z;
  }
  private dropBomb(s: number, x: number) {
    const b = this.bombs.find((q) => !q.alive); if (!b) return;
    b.alive = true; b.s = s; b.x = x; b.t = 0; b.dur = 1.25; b.ax = this.boss.wx; b.ay = this.boss.wy - 1; b.az = this.boss.wz;
  }
  private bombsUpdate(dt: number) {
    const T = this.track!, B = this.b, m = this.bombMesh;
    let n = 0;
    for (const b of this.bombs) {
      if (!b.alive) continue;
      b.t += dt;
      const ty = T.heightAt(b.s);
      T.at(b.s, b.x, ty + 0.4, _v2);
      if (b.t >= b.dur) {
        b.alive = false;
        this.fx.blast(_v2.x, _v2.y, _v2.z, 1.3); this.sndAt("boom", _v2.x, _v2.y, _v2.z, { far: 70 });
        if (this.mode === "play" && B.inv <= 0 && Math.abs(B.s - b.s) < 2.6 && Math.abs(B.x - b.x) < 2.4 && B.y - ty < 2.4) this.hit("Bombed!");
        continue;
      }
      const k = b.t / b.dur;
      _o.position.set(lerp(b.ax, _v2.x, k), lerp(b.ay, _v2.y, k) + Math.sin(k * Math.PI) * 3, lerp(b.az, _v2.z, k));
      _o.rotation.set(b.t * 5, b.t * 3, 0); _o.scale.setScalar(1.1); _o.updateMatrix();
      if (n < 16) { m.lit.setMatrixAt(n, _o.matrix); m.glow.setMatrixAt(n, _o.matrix); n++; }
      this.blobs.add(_v2.x, _v2.z, 0.4 + k * 1.8, _v2.y - 0.36);
    }
    for (const s of this.shots) {
      if (!s.alive) continue;
      s.t += dt;
      const k = Math.min(1, s.t / s.dur), Bo = this.boss;
      const x = lerp(s.ax, Bo.wx, k), y = lerp(s.ay, Bo.wy, k) + Math.sin(k * Math.PI) * 5, z = lerp(s.az, Bo.wz, k);
      this.fx.flame(x, y, z, 0.5);
      _o.position.set(x, y, z); _o.rotation.set(s.t * 8, 0, 0); _o.scale.setScalar(1.3); _o.updateMatrix();
      if (n < 16) { m.lit.setMatrixAt(n, _o.matrix); m.glow.setMatrixAt(n, _o.matrix); n++; }
    }
    m.lit.count = n; m.glow.count = n; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true;
  }
  private shotsUpdate(dt: number) {
    void dt;
    for (const s of this.shots) {
      if (!s.alive || s.t < s.dur) continue;
      s.alive = false;
      const Bo = this.boss; if (!Bo.on || Bo.mode === "down" || Bo.mode === "flee") continue;
      Bo.hp--; this.bossHits++; Bo.hitT = 0.4;
      this.sndAt("bossHit", Bo.wx, Bo.wy, Bo.wz, { gain: 1.2, far: 200 }); this.fx.blast(Bo.wx, Bo.wy, Bo.wz, 2.6); this.shake = Math.max(this.shake, 0.4);
      this.emit({ k: "bossHit", left: Math.max(0, Bo.hp) });
      if (Bo.hp <= 0) {
        Bo.t = 0;
        if (Bo.round >= Bo.rounds - 1) { Bo.mode = "down"; this.snd("bossDown"); this.emit({ k: "bossDown", name: Bo.name }); }
        else { Bo.mode = "flee"; this.sndAt("bossRoar", Bo.wx, Bo.wy, Bo.wz, { far: 200 }); this.emit({ k: "bossFlee" }); }
      }
    }
  }
  /** something hit the rider: the shield takes it, or it's a crash */
  private hit(reason: string) {
    const B = this.b;
    if (B.inv > 0 || this.mode !== "play" || (this.bot && !this.botMortal)) return;
    if (B.shield) { B.shield = false; B.inv = 1; this.snd("shield"); this.fx.ring(this.bikePos.x, this.bikePos.y, this.bikePos.z, 3, "#3AF0FF", 0.5); this.emit({ k: "shieldSave" }); return; }
    this.wipe(reason, true);
  }

  // ---------------------------------------------------------------- hazards (moved, collided and drawn in one pass)
  private put(kind: Hazard, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx = 1, sy = 1, sz = 1) {
    const m = this.hz.get(kind); if (!m) return;
    const n = this.hzN[kind] ?? 0; if (n >= m.lit.instanceMatrix.count) return;
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.set(sx, sy, sz); _o.updateMatrix();
    m.lit.setMatrixAt(n, _o.matrix); m.glow.setMatrixAt(n, _o.matrix); this.hzN[kind] = n + 1;
  }
  private hazards(dt: number) {
    const T = this.track!, B = this.b, L = T.hazards, t = this.t;
    for (const k of HZ_KINDS) this.hzN[k] = 0;
    while (this.hi < L.length && L[this.hi].s0 < B.s - BEHIND) this.hi++;
    const live = this.mode === "play" && (!this.bot || this.botMortal) && B.inv <= 0 && !this.cine;
    const yRel = B.y - T.heightAt(B.s);
    for (let i = this.hi; i < L.length; i++) {
      const h = L[i];
      if (h.s0 > B.s + AHEAD) break;
      if (!h.alive) continue;
      const ds = B.s - h.s, road = T.heightAt(h.s);
      switch (h.kind) {
        case "barrel": {
          if (B.s > h.s0 - 170) {
            h.s -= 7 * h.speed * dt; h.ph += 7 * h.speed * dt / 0.62;
            // barrels only roll on wide road (never onto a beam or into a gap)
            if (h.s < h.s0 - 90 || T.widthAt(h.s - 1) < 1.8 || Number.isNaN(T.floor(h.s - 1, h.x, t))) { h.s = h.s0; h.ph = 0; }
          }
          const yw = T.at(h.s, h.x, T.heightAt(h.s) + 0.62, _v1);
          this.put("barrel", _v1.x, _v1.y, _v1.z, -h.ph, yw, 0);
          if (live && Math.abs(B.s - h.s) < 1.0 && Math.abs(B.x - h.x) < 1.1 && yRel < 0.9) this.hit("Flattened by a barrel!");
          if (Math.abs(ds) < 30 && Math.random() < dt * 1.5) this.sndAt("barrel", _v1.x, _v1.y, _v1.z, { far: 30, gain: 0.6 });
          break;
        }
        case "sweeper": {
          const th = h.ph + t * 1.5 * h.speed, L2 = h.a + 0.3;
          const yw = T.at(h.s, 0, road + 0.25, _v1);
          this.put("sweeper", _v1.x, _v1.y, _v1.z, 0, yw + th, 0, L2 * 2, 1.3, 1.6);
          if (live && Math.abs(ds) < L2 + 0.5 && yRel < 0.8) {
            const c = Math.cos(th), s = Math.sin(th), dx = B.x;
            const d = Math.abs(ds * c - dx * s), along = ds * s + dx * c;
            if (d < 0.55 && Math.abs(along) < L2) this.hit("Swept off by the bar!");
          }
          break;
        }
        case "piston": {
          const c = (t * 0.55 * h.speed + h.b) % 1;
          const lift = c < 0.42 ? 3.4 : c < 0.5 ? 3.4 * (1 - (c - 0.42) / 0.08) : c < 0.72 ? 0 : 3.4 * ((c - 0.72) / 0.28);
          T.at(h.s, h.x, road + lift, _v1); const yw = T.heading(h.s);
          this.put("piston", _v1.x, _v1.y, _v1.z, 0, yw, 0, 1.7, 1, 1.7);
          this.put("piston", _v1.x, _v1.y + 1.4, _v1.z, 0, yw, 0, 0.5, 4, 0.5);
          if (c >= 0.5 && c - dt * 0.55 * h.speed < 0.5 && Math.abs(ds) < 40) { this.sndAt("piston", _v1.x, _v1.y, _v1.z, { far: 40 }); this.fx.puff(_v1.x, road + 0.2, _v1.z, 0.6, 0.8); }
          if (live && lift < yRel + 1.6 && Math.abs(ds) < 0.95 && Math.abs(B.x - h.x) < 0.95) this.hit("Squashed by a piston!");
          break;
        }
        case "hammer": {
          const ph = Math.sin(t * 1.4 * h.speed + h.ph) * 1.15, pivot = road + 5.7;
          const hx = -5 * Math.sin(ph), hy = pivot - 5 * Math.cos(ph);
          const yw = T.at(h.s, hx, hy, _v1);
          this.put("hammer", _v1.x, _v1.y, _v1.z, 0, yw, ph);
          if (Math.abs(ds) < 35) { const prev = Math.sin((t - dt) * 1.4 * h.speed + h.ph); if (Math.sign(prev) !== Math.sign(Math.sin(t * 1.4 * h.speed + h.ph))) this.sndAt("hammer", _v1.x, _v1.y, _v1.z, { far: 35 }); }
          if (live && Math.abs(ds) < 1.1 && Math.abs(B.x - hx) < 1.0 && Math.abs(B.y + 0.8 - hy) < 1.2) this.hit("Hammered!");
          break;
        }
        case "mover": {
          const mx = Math.sin(t * 1.1 * h.speed + h.ph) * h.a * 0.75;
          const yw = T.at(h.s, mx, road + 1.2, _v1);
          this.put("mover", _v1.x, _v1.y, _v1.z, 0, yw, 0, 1.1, 2.4, 1.1);
          if (live && Math.abs(ds) < 1.2 && Math.abs(B.x - mx) < 1.35 && yRel < 1.2) this.hit("Shoved by a block!");
          break;
        }
        case "fan": {
          const side = h.b < 0.5 ? -1 : 1;
          const yw = T.at(h.s, side * (h.a + 1.1), road, _v1);
          this.put("fan", _v1.x, _v1.y, _v1.z, 0, yw + (side > 0 ? Math.PI / 2 : -Math.PI / 2), 0);
          if (Math.abs(ds) < 9) {
            if ((this.mode === "play" || this.mode === "attract") && !B.air) B.xv += -side * 10 * (1 - Math.abs(ds) / 9) * dt;
            if (Math.random() < dt * 14) { T.at(h.s + (Math.random() - 0.5) * 4, side * (h.a - Math.random() * h.a * 2), road + 0.5 + Math.random() * 1.5, _v2); this.fx.tracer(_v2.x, _v2.y, _v2.z, _v2.x - Math.cos(yw) * -side * 1.6, _v2.y, _v2.z + Math.sin(yw) * -side * 1.6, "#E8F4FF", 0.03, 0.2); }
          }
          if (Math.abs(ds) < 25 && Math.random() < dt * 0.6) this.sndAt("fan", _v1.x, _v1.y, _v1.z, { far: 30, gain: 0.7 });
          break;
        }
        case "firebar": {
          const L2 = h.a * 0.9 + 0.4, hp = L2 + 0.35, ph = t * 1.7 * h.speed + h.ph;
          const c = Math.cos(ph), s = Math.sin(ph);
          let yw = 0;
          for (let k = 0; k < 6; k++) {
            const r = ((k + 1) / 6) * L2, bx = c * r, by = hp + s * r;
            yw = T.at(h.s, bx, road + by, _v1);
            this.put("firebar", _v1.x, _v1.y, _v1.z, t * 3, yw, 0, 1.2, 1.2, 1.2);
            if (live && Math.abs(ds) < 0.8 && Math.hypot(B.x - bx, yRel + 1.0 - by) < 0.95) this.hit("Burnt by the fire wheel!");
          }
          T.at(h.s, 0, road + hp, _v1); this.put("firebar", _v1.x, _v1.y, _v1.z, t * 2, yw, 0, 1.6, 1.6, 1.6);
          if (Math.abs(ds) < 24 && Math.random() < dt * 4) this.fx.flame(_v1.x + c * L2 * 0.5, _v1.y + s * L2 * 0.5, _v1.z, 0.3);
          if (Math.abs(ds) < 20 && Math.random() < dt) this.sndAt("fire", _v1.x, _v1.y, _v1.z, { far: 25, gain: 0.6 });
          break;
        }
        case "spikes": {
          const c = (t * 0.6 * h.speed + h.b) % 1, up = c < 0.5 ? 1 : c < 0.6 ? 1 - (c - 0.5) / 0.1 : c < 0.9 ? 0 : (c - 0.9) / 0.1;
          const span = h.a * 1.25, cx = (h.b < 0.33 ? -1 : h.b < 0.66 ? 1 : 0) * (h.a - span / 2);
          const yw = T.at(h.s, cx, road - 0.5 + up * 0.5, _v1);
          this.put("spikes", _v1.x, _v1.y, _v1.z, 0, yw, 0, span, 0.3 + up * 0.9, 2.2);
          if (live && up > 0.5 && Math.abs(ds) < 0.6 && Math.abs(B.x - cx) < span / 2 && yRel < 0.55) this.hit("Spiked!");
          break;
        }
        case "laser": {
          const on = ((t * 0.7 * h.speed + h.b) % 1) < 0.55, x0 = h.a + 0.35;
          const yw = T.at(h.s, x0, road, _v1); this.put("laser", _v1.x, _v1.y, _v1.z, 0, yw, 0);
          T.at(h.s, -x0, road, _v2); this.put("laser", _v2.x, _v2.y, _v2.z, 0, yw, 0);
          if (on && Math.abs(ds) < AHEAD * 0.4) {
            this.fx.tracer(_v1.x, _v1.y + 0.55, _v1.z, _v2.x, _v2.y + 0.55, _v2.z, "#FF3A3A", 0.09, 0.05);
            if (Math.abs(ds) < 30 && Math.random() < dt * 0.8) this.sndAt("laser", _v1.x, _v1.y, _v1.z, { far: 30, gain: 0.6 });
          }
          if (live && on && Math.abs(ds) < 0.4 && yRel < 0.95) this.hit("Zapped by a laser!");
          break;
        }
        case "rocks": {
          if (h.b >= 0 && B.s > h.s0 - 55 && h.ph < 50) { h.ph = 50 + t; }
          if (h.ph >= 50) {
            const age = t - (h.ph - 50), fall = Math.min(1, age / 1.1), y = road + 0.55 + (1 - fall * fall) * 24;
            const yw = T.at(h.s, h.x, y, _v1);
            this.put("rocks", _v1.x, _v1.y, _v1.z, age * 2, yw, age, 1.3, 1.3, 1.3);
            if (fall < 1) { T.at(h.s, h.x, road, _v2); this.blobs.add(_v2.x, _v2.z, 0.6 + fall * 1.0, _v2.y + 0.03); }
            if (fall >= 1 && age - dt < 1.1 + 1e-3) { this.fx.chunks(_v1.x, road + 0.3, _v1.z, 8, "#8A847E", 4); this.sndAt("rock", _v1.x, _v1.y, _v1.z, { far: 50 }); this.shake = Math.max(this.shake, Math.abs(ds) < 25 ? 0.2 : 0); }
            if (live && fall > 0.8 && Math.abs(ds) < 1.1 && Math.abs(B.x - h.x) < 1.1 && yRel < 1.4) this.hit("Crushed by a rock!");
            if (age > 5) { h.alive = false; h.ph = 0; this.fx.chunks(_v1.x, _v1.y, _v1.z, 10, "#8A847E", 4); }
          }
          break;
        }
        case "bomb": {
          const yw = T.at(h.s, h.x, road + 0.42, _v1);
          this.put("bomb", _v1.x, _v1.y + Math.abs(Math.sin(t * 4 + h.ph)) * 0.08, _v1.z, 0, yw + t, 0);
          if (live && Math.abs(ds) < 0.9 && Math.abs(B.x - h.x) < 0.9 && yRel < 1.0) { h.alive = false; this.fx.blast(_v1.x, _v1.y, _v1.z, 1.4); this.sndAt("boom", _v1.x, _v1.y, _v1.z); this.hit("Blown up!"); }
          break;
        }
        default: break;
      }
    }
    for (const [k, m] of this.hz) { const n = this.hzN[k] ?? 0; m.lit.count = n; m.glow.count = n; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- the bot (menu backdrop, clips)
  private botDrive() {
    const T = this.track!, B = this.b, t = this.t, w = T.widthAt(B.s + 10);
    let tx = 0;
    for (let i = this.ii; i < T.items.length; i++) {
      const it = T.items[i]; if (it.s > B.s + 26) break;
      if (it.taken || it.s < B.s + 4 || it.kind === "cannon") continue;
      if (it.y - T.heightAt(it.s) > 2.2) continue;
      tx = it.x; break;
    }
    // stay on lanes that have floor
    for (const ahead of [4, 8, 12]) {
      const sa = B.s + ahead;
      if (!Number.isNaN(T.floor(sa, tx, t))) continue;
      const wa = T.widthAt(sa); let best = NaN, bd = 1e9;
      for (let l = 0; l < 5; l++) { const lx = -wa + (l + 0.5) * (2 * wa / 5); if (!Number.isNaN(T.floor(sa, lx, t)) && Math.abs(lx - B.x) < bd) { bd = Math.abs(lx - B.x); best = lx; } }
      if (!Number.isNaN(best)) { tx = best; break; }
    }
    // keep clear of blocks in the way (barrels roll towards you; sliding blocks: where they'll be when you get there)
    for (let i = this.hi; i < T.hazards.length; i++) {
      const h = T.hazards[i]; if (h.s0 > B.s + 130) break;
      const lead = h.s - B.s;
      if (!h.alive || lead < 0 || lead > 26) continue;
      let hx = h.x;
      if (h.kind === "sweeper") { tx = (B.x >= 0 ? 1 : -1) * Math.min(w - 0.6, 1.8); continue; }
      if (h.kind === "mover") hx = Math.sin((t + lead / Math.max(5, B.v)) * 1.1 * h.speed + h.ph) * h.a * 0.75;
      else if (h.kind !== "bomb" && h.kind !== "piston" && h.kind !== "rocks" && h.kind !== "barrel") continue;
      if (Math.abs(hx - tx) < (h.kind === "mover" ? 2.0 : 1.5)) tx = clamp(hx + (hx > 0 ? -2.2 : 2.2), -w + 0.5, w - 0.5);
    }
    tx = clamp(tx, -w + 0.45, w - 0.45);
    // jump the bars, spikes and lasers: take off so the bike is at the top of the hop as it crosses
    if (!B.air) for (let i = this.hi; i < T.hazards.length; i++) {
      const h = T.hazards[i]; if (h.s0 > B.s + 30) break;
      if (!h.alive || (h.kind !== "sweeper" && h.kind !== "spikes" && h.kind !== "laser")) continue;
      const lead = h.s - B.s;
      if (lead > B.v * 0.22 && lead < B.v * 0.36) { this.jumpQ = 0.1; break; }
    }
    this.botSteer = clamp((tx - B.x) * 0.9 - B.xv * 0.3, -1, 1);
    // jump the gaps, flip when there's air
    if (!B.air && !Number.isNaN(T.floor(B.s, B.x, t))) {
      // a real gap (no lane has floor) — jump it; holes in a bridge are steered round instead
      const sa = B.s + Math.max(2.5, B.v * 0.12), wa = T.widthAt(sa);
      let any = false;
      for (let l = 0; l < 5 && !any; l++) any = !Number.isNaN(T.floor(sa, -wa + (l + 0.5) * (2 * wa / 5), t));
      if (!any) this.jumpQ = 0.1;
    }
    if (B.air) {
      const left = B.predAir - B.airT;
      if (!B.botFlip && B.airT > 0.1 && left > TAU / FLIP_RATE + 0.3) B.botFlip = true;
      this.botPitch = B.botFlip && B.flip < TAU - 0.7 && left > 0.2 ? 1 : 0;
    } else this.botPitch = 0;
  }
  /** the bot fell: put it back on the road a little further on */
  private botRescue() {
    const T = this.track!, B = this.b;
    let s = B.s + 6;
    for (let k = 0; k < 40 && Number.isNaN(T.floor(s, 0, this.t)); k++) s += 2;
    Object.assign(B, { s, x: 0, y: T.heightAt(s), vy: 0, air: false, flip: 0, spin: 0, xv: 0 });
    const f = T.floor(s, 0, this.t); if (!Number.isNaN(f)) B.y = f;
    this.seekPointers();
  }

  // ---------------------------------------------------------------- draw
  private draw(dt: number, dtReal: number) {
    const T = this.track; if (!T) return;
    const B = this.b, st = this.stats;
    // the bike
    const yaw = T.at(B.s, B.x, B.y, this.bikePos);
    if (!B.air) B.gp = damp(B.gp, -Math.atan2(T.heightAt(B.s + 1.2) - T.heightAt(B.s - 1.2), 2.4), 0.04, dt);
    else B.gp = damp(B.gp, -Math.atan2(B.vy, Math.max(4, B.v)) * 0.55, 0.15, dt);
    const steer = this.bot ? this.botSteer : this.steer;
    B.lean = damp(B.lean, B.air ? 0 : steer * 0.34 * Math.min(1, B.v / 14), 0.08, dt);
    B.wheel += (B.air ? B.v * 0.5 : B.v) * dt / 0.38;
    const crashed = this.mode === "crash";
    const O = this.bikeOuter;
    if (crashed) {
      const K = this.brag; O.position.set(K.x, K.y, K.z); O.rotation.set(K.rx, K.ry, K.rz);
    } else {
      O.position.set(this.bikePos.x, this.bikePos.y + 0.62 - B.land * 0.08, this.bikePos.z);
      O.rotation.set(B.gp - B.flip, yaw + B.spin, B.lean);
    }
    if (this.wheelF && this.wheelR) { this.wheelF.rotation.x = B.wheel; this.wheelR.rotation.x = B.wheel; }
    O.updateMatrixWorld();
    this.blobs.add(this.bikePos.x, this.bikePos.z, B.air ? Math.max(0.3, 1.0 - (B.y - T.heightAt(B.s)) * 0.08) : 1.0, T.heightAt(B.s) + 0.03);
    // the rider: on the seat (sharing the bike's tilt), or flying in a crash
    const M = this.bikeM!, look = riderOf(this.riderId).look, rb = this.riderB!;
    rb.begin();
    const p = _pose; poseReset(p);
    p.s = RIDER_S * (look.big ?? 1);
    const hip = 0.78 * p.s;
    if (crashed && this.cineKindWas !== "fail") {
      const R = this.rag; p.x = R.x; p.y = R.y - hip; p.z = R.z; p.pitch = R.rx; p.yaw = R.ry; p.roll = R.rz;
      poseTumble(p, this.modeT);
      this.ridePos.set(R.x, R.y, R.z);
    } else {
      _v1.set(0, M.seat[0] - 0.62 + 0.04 - hip, M.seat[1]).applyMatrix4(O.matrixWorld);
      p.x = _v1.x; p.y = _v1.y; p.z = _v1.z; p.pitch = O.rotation.x; p.yaw = O.rotation.y; p.roll = O.rotation.z;
      this.ridePos.copy(_v1);
      if (this.mode === "clear") { poseRide(p, 0, 0, 0); poseWave(p, this.t); }
      else {
        poseRide(p, steer, B.nitroT > 0 ? 1 : clamp(B.v / Math.max(1, st.top) - 0.6, 0, 1), Math.sin(this.t * 30) * (B.air ? 0 : Math.min(1, B.v / 20)));
        if (B.air) { poseStand(p, Math.min(1, B.airT * 4) * (1 - B.styleK)); poseTrick(p, B.style, B.styleK); }
        else if (B.land > 0) poseStand(p, B.land * 0.4);
      }
    }
    if (B.inv > 0 && this.mode === "play" && Math.floor(this.t * 16) % 2 === 0) { p.r = 1.7; p.g = 1.7; p.b = 1.7; }
    rb.add(p); rb.end();
    // nitro flames, dust, sparks
    if (!crashed) {
      if (B.nitroT > 0 || B.boostT > 0) {
        _v1.set(0.24, 0.46 - 0.62, -0.92).applyMatrix4(O.matrixWorld);
        this.fx.flame(_v1.x, _v1.y, _v1.z, 0.32, -Math.sin(yaw) * 4, -Math.cos(yaw) * 4);
        if (B.nitroT > 0) this.fx.flame(_v1.x, _v1.y, _v1.z, 0.24, -Math.sin(yaw) * 6, -Math.cos(yaw) * 6);
      }
      this.dustT -= dt;
      if (!B.air && B.v > 8 && this.dustT <= 0) {
        this.dustT = this.phone ? 0.1 : 0.07;
        const sf = T.surfAt(B.s);
        _v1.set((Math.random() - 0.5) * 0.3, -0.62, M.wheelR[1] - 0.3).applyMatrix4(O.matrixWorld);
        if (sf === SURF.ice) this.fx.spark(_v1.x, _v1.y + 0.1, _v1.z, 2, "#DFF6FF", 2);
        else if (sf === SURF.mud) this.fx.chunks(_v1.x, _v1.y + 0.1, _v1.z, 2, "#5A3E22", 2, 0.1);
        else this.fx.dust(_v1.x, _v1.y + 0.12, _v1.z, 0.16 + B.v * 0.004, mix(this.world.track.a, "#FFFFFF", 0.35));
      }
    }
    this.skidT -= dt;
    if (!crashed && !B.air && Math.abs(B.xv) > 4.8 && B.v > 10 && this.skidT <= 0) { this.skidT = 0.6; this.snd("skid", { gain: 0.5 }); }
    // the shield bubble
    this.shieldMesh.visible = B.shield && !crashed;
    if (this.shieldMesh.visible) { this.shieldMesh.position.set(this.bikePos.x, this.bikePos.y + 1.0, this.bikePos.z); this.shieldMesh.rotation.y = this.t; const s = 1 + Math.sin(this.t * 6) * 0.04; this.shieldMesh.scale.set(s, s, s); }
    // the boss
    const Bo = this.boss;
    if (Bo.on) {
      this.bossGrp.position.set(Bo.wx, Bo.wy, Bo.wz);
      this.bossGrp.rotation.set(Bo.mode === "down" ? Bo.t * 0.6 : Math.sin(this.t * 1.3) * 0.08, Bo.yaw, Bo.mode === "down" ? Bo.t * 0.9 : Math.sin(this.t * 0.9) * 0.12 - Bo.side * 0.15);
      const flap = Math.sin(this.t * (this.world.boss.kind === "golem" || this.world.boss.kind === "kraken" ? 2.2 : 4.4)) * 0.45;
      this.bossWingL.rotation.z = -flap; this.bossWingR.rotation.z = flap;
      const bs = 1.4 * (Bo.hitT > 0 ? 1.05 : 1); this.bossGrp.scale.set(bs, bs, 1.4);
      this.blobs.add(Bo.wx, Bo.wz, 4, T.heightAt(Bo.s) + 0.04);
    }
    this.drawItems();
    this.islT -= dtReal; if (this.islT <= 0) { this.islT = 0.4; this.drawIslands(); }
    this.blobs.end();
    this.fx.update(dt);
    this.updateCamera(dtReal);
    this.renderer.render(this.scene, this.camera);
  }
  private drawItems() {
    const T = this.track!, B = this.b, L = T.items, t = this.t;
    for (const k of ITEM_KINDS) this.itN[k] = 0;
    for (let i = this.ii; i < L.length; i++) {
      const it = L[i]; if (it.s > B.s + AHEAD) break;
      if (it.taken) continue;
      const m = this.items.get(it.kind)!, n = this.itN[it.kind];
      if (n >= ITEM_CAP[it.kind]) continue;
      const bob = it.kind === "cannon" ? 0 : Math.sin(t * 3 + it.s) * 0.15;
      const yw = T.at(it.s, it.x, it.y + bob, _v1);
      const spin = it.kind === "cannon" ? yw : it.kind === "coin" || it.kind === "star" ? t * 3 + it.s : yw + t * 1.5;
      _o.position.copy(_v1); _o.rotation.set(0, spin, 0);
      const sc = it.kind === "star" ? 1.6 : it.kind === "cannon" ? 1 : it.kind === "coin" ? 1.5 : 1.4;
      _o.scale.set(sc, sc, sc); _o.updateMatrix();
      m.lit.setMatrixAt(n, _o.matrix); m.glow.setMatrixAt(n, _o.matrix); this.itN[it.kind] = n + 1;
    }
    for (const [k, m] of this.items) { const n = this.itN[k] ?? 0; m.lit.count = n; m.glow.count = n; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }
  private drawIslands() {
    const T = this.track!, B = this.b, L = T.islands;
    for (let v = 0; v < 6; v++) this.islN[v] = 0;
    let lo = 0, hi = L.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (L[mid].s < B.s - 260) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < L.length; i++) {
      const o = L[i]; if (o.s > B.s + 820) break;
      const v = o.v % 6, m = this.isles[v], n = this.islN[v]; if (!m || n >= 40) continue;
      T.at(o.s, o.x, T.heightAt(o.s) + o.dy, _v1);
      _o.position.copy(_v1); _o.rotation.set(0, o.ry, 0); _o.scale.set(o.scale, o.scale, o.scale); _o.updateMatrix();
      m.lit.setMatrixAt(n, _o.matrix); m.glow.setMatrixAt(n, _o.matrix); this.islN[v] = n + 1;
    }
    for (let v = 0; v < this.isles.length; v++) { const m = this.isles[v], n = this.islN[v]; m.lit.count = n; m.glow.count = n; m.lit.instanceMatrix.needsUpdate = true; m.glow.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- the camera
  private updateCamera(dt: number) {
    const T = this.track!, B = this.b, cam = this.camera;
    const a = cam.aspect, portrait = a < 0.8;
    const base = portrait ? 80 : a < 1.2 ? 74 : 66;
    this.fovKick = damp(this.fovKick, 0, 0.35, dt);
    const speedK = clamp((B.v - 14) / 20, 0, 1);
    cam.fov = damp(cam.fov, base + speedK * 8 + (B.nitroT > 0 ? 8 : 0) + this.fovKick, 0.12, dt);
    cam.updateProjectionMatrix();
    let px: number, py: number, pz: number, lx: number, ly: number, lz: number;
    const hd = T.heading(B.s + 6);
    this.camYaw += (hd - this.camYaw) * Math.min(1, dt * 4);
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), rx = -Math.cos(this.camYaw), rz = Math.sin(this.camYaw);
    const bp = this.bikePos;
    const roadY = T.heightAt(B.s);
    this.camY = damp(this.camY, B.air ? Math.max(roadY, B.y - 1.2) + 0.6 : B.y, B.air ? 0.22 : 0.07, dt);
    const dist = (portrait ? 7.4 : 5.7) + speedK * 1.3, hgt = (portrait ? 3.1 : 2.4) + speedK * 0.4;
    // the chase
    px = bp.x - fx * dist; py = this.camY + hgt; pz = bp.z - fz * dist;
    lx = bp.x + fx * 7; ly = this.camY + 1.1; lz = bp.z + fz * 7;
    let snap = this.camPos.lengthSq() === 0, follow = 0.07;
    if (this.mode === "attract" && !this.photoCam) {
      const ang = this.camYaw + Math.PI + Math.sin(this.t * 0.13) * 0.95, d = 8.5 + Math.sin(this.t * 0.21) * 1.5;
      px = bp.x + Math.sin(ang) * d; pz = bp.z + Math.cos(ang) * d; py = this.camY + 2.6 + Math.sin(this.t * 0.17) * 1.1;
      lx = bp.x + fx * 3; ly = this.camY + 1.0; lz = bp.z + fz * 3; follow = 0.25;
    }
    const C = this.cine;
    if (C) {
      const k = C.t / C.dur;
      switch (C.kind) {
        case "intro": {
          const e = smooth(Math.min(1, k * 1.15));
          const ang = this.camYaw + Math.PI + (1 - e) * 2.5, d = lerp(42, dist, e), h = lerp(20, hgt, e);
          px = bp.x + Math.sin(ang) * d; pz = bp.z + Math.cos(ang) * d; py = this.camY + h;
          lx = lerp(bp.x + fx * 40, bp.x + fx * 7, e); ly = lerp(this.camY - 4, this.camY + 1.1, e); lz = lerp(bp.z + fz * 40, bp.z + fz * 7, e);
          snap = C.t < 0.05; follow = 0.02;
          break;
        }
        case "air": {
          const side = C.side ?? 1;
          px = bp.x + rx * 8.5 * side + fx * 3; py = B.y + 1.4; pz = bp.z + rz * 8.5 * side + fz * 3;
          lx = bp.x + fx * 1.5; ly = B.y + 0.8; lz = bp.z + fz * 1.5; follow = C.t < 0.08 ? 0 : 0.05; snap = C.t < 0.03;
          break;
        }
        case "boss": {
          px = bp.x - fx * 5 + rx * 1.8; py = this.camY + 1.6; pz = bp.z - fz * 5 + rz * 1.8;
          lx = this.boss.wx; ly = this.boss.wy; lz = this.boss.wz; follow = 0.15;
          break;
        }
        case "crash": case "fail": {
          px = this.camPos.x; py = this.camPos.y; pz = this.camPos.z;
          const R = C.kind === "crash" ? this.rag : this.brag;
          lx = R.x; ly = R.y; lz = R.z; follow = 0.3;
          break;
        }
        case "fall": {
          // hold the shot and watch the bike tumble away, without staring straight down at the clouds
          px = this.camPos.x; py = this.camPos.y; pz = this.camPos.z;
          lx = this.brag.x; ly = Math.max(this.brag.y, roadY - 9); lz = this.brag.z; follow = 0.15;
          break;
        }
        case "clear": {
          const ang = this.camYaw + Math.PI * 0.6 + C.t * 0.75, d = 7 - k * 1.5;
          px = bp.x + Math.sin(ang) * d; py = this.camY + 2.0 + k * 1.4; pz = bp.z + Math.cos(ang) * d;
          lx = bp.x; ly = this.camY + 1.1; lz = bp.z; follow = 0.12;
          break;
        }
      }
    }
    if (this.camSnap && !C) { snap = true; this.camSnap = false; }
    if (this.photoCam) { const P = this.photoCam; px = P[0]; py = P[1]; pz = P[2]; lx = P[3]; ly = P[4]; lz = P[5]; snap = true; }
    if (snap) { this.camPos.set(px, py, pz); this.camLook.set(lx, ly, lz); }
    else {
      const k1 = follow <= 0 ? 1 : 1 - Math.pow(0.5, dt / follow), k2 = 1 - Math.pow(0.5, dt / 0.05);
      this.camPos.x += (px - this.camPos.x) * k1; this.camPos.y += (py - this.camPos.y) * k1; this.camPos.z += (pz - this.camPos.z) * k1;
      this.camLook.x += (lx - this.camLook.x) * k2; this.camLook.y += (ly - this.camLook.y) * k2; this.camLook.z += (lz - this.camLook.z) * k2;
    }
    cam.position.copy(this.camPos);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    if (this.shake > 0 && !this.photoCam) { const s = this.shake * 0.35; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s; }
    cam.lookAt(this.camLook);
    // speed lines on nitro and boost pads
    if ((B.nitroT > 0 || B.boostT > 0) && !this.photoCam && this.mode === "play") {
      for (let i = 0; i < 2; i++) {
        const f = 6 + Math.random() * 16, side = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 4), up = (Math.random() - 0.5) * 4;
        const x = cam.position.x + fx * f + rx * side, y = cam.position.y + up, z = cam.position.z + fz * f + rz * side;
        this.fx.tracer(x, y, z, x - fx * 3.5, y, z - fz * 3.5, "#FFFFFF", 0.025, 0.12);
      }
    }
    this.sky?.update(dt, this.t, cam.position, this.camYaw);
    ear.x = cam.position.x; ear.y = cam.position.y; ear.z = cam.position.z; ear.rx = rx; ear.rz = rz;
  }

  // ---------------------------------------------------------------- the HUD
  private emitHud() {
    const P = this.plan, T = this.track!, B = this.b, S = P.sections[this.sec], w = this.world;
    const s0 = T.secStart[this.sec], s1 = T.secEnd[this.sec];
    const along = clamp((B.s - s0) / Math.max(1, s1 - s0), 0, 1);
    let prog = along, count = `${Math.round(along * 100)}%`;
    switch (S.kind) {
      case "stars": prog = this.secStars / S.count; count = `${Math.min(this.secStars, S.count)}/${S.count}`; break;
      case "tricks": prog = this.secTricks / S.count; count = `${Math.min(this.secTricks, S.count)}/${S.count}`; break;
      case "coins": prog = this.secCoins / S.count; count = `${Math.min(this.secCoins, S.count)}/${S.count}`; break;
      case "boss": prog = this.bossHits / S.count; count = `${this.bossHits}/${S.count} hits`; break;
      default: break;
    }
    const Bo = this.boss;
    this.onHud({
      mode: this.mode, stage: this.stage, title: P.title, world: w.name, accent: w.accent,
      sec: this.sec, secs: P.sections.length, secName: S.name, goal: S.goal, kind: S.kind, count, prog: clamp(prog, 0, 1),
      along: clamp(B.s / T.total, 0, 1), marks: this.marks,
      speed: Math.round(B.v * 3.6), fuel: B.fuel, nitro: B.nitro, nitroOn: B.nitroT > 0, shield: B.shield, magnet: B.magnet,
      coins: this.coins, air: B.air, lowFuel: B.fuel < 0.2, behind: this.frontOn && this.frontWait <= 0 ? Math.max(0, Math.round(B.s - this.front)) : -1,
      boss: Bo.on && Bo.mode !== "down" ? { name: Bo.name, hp: Bo.hp / Math.max(1, Bo.max), round: Bo.round + 1, rounds: Bo.rounds } : null,
    });
  }

  dispose() {
    this.stop(); this.gov.dispose(); this.engine.stop();
    for (const g of this.secMesh.values()) this.dropGroup(g);
    this.sky?.dispose(); this.fx.dispose(); this.blobs.dispose(); this.riderB?.dispose();
    for (const m of [...this.hz.values(), ...this.items.values(), ...this.isles, this.bombMesh]) this.dropInst(m);
    this.dropGroup(this.bikeOuter); this.dropGroup(this.bossGrp);
    this.shieldMesh.geometry.dispose(); (this.shieldMesh.material as THREE.Material).dispose();
    this.mats.lit.dispose(); this.mats.glow.dispose(); this.clipMats.lit.dispose(); this.clipMats.glow.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
    const w = window as unknown as { __isles?: Game };
    if (w.__isles === this) delete w.__isles;
  }
}
