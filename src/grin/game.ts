// Grinjack: Backrooms Chase — the game. You walk the backrooms in first person with a flashlight and a light gun:
// find what each floor asks for (fragments, fuses, lost explorers, a cleared floor, or just the way out), reach the
// exit and ride the elevator down; the next floor and the next stage start by themselves. Grinjack wakes up somewhere
// on every floor and hunts you by sight and sound; light stuns him, music boxes lure him, and on the boss floor you
// finally fight him. Creatures fill the halls; coins, batteries, almond water, hearts, power-ups and bomb crates lie
// around. The camera cranes down through the ceiling at the start of a floor, cuts to the side when he catches you,
// follows you into the light of the exit and circles the boss.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { audio } from "@/lib/audio";
import { World } from "./world";
import { CELL, DX, DZ, bfs, blocked, cellOf, cellX, edgeOf, pass, rayDist, buildFloor, type Floor } from "./maze";
import { Actors, type Ent, type Pick } from "./actors";
import { charMat, charU, type CharU } from "./mat";
import { explorerParts, gunModel, handsModel } from "./models";
import { Sprites } from "./fx";
import { chipTex, glowTex, puffTex, sparkTex } from "./kit";
import { MISSION_INFO, stageLabel, stageMinutes, stagePlan, type FloorPlan, type StagePlan } from "./stages";
import { POWERS, POWER_COLOR, POWER_NAME, POWER_SECS, bombMax, bombOf, gunOf, type BombId, type GunId, type PowerId, type UpgradeId } from "./gear";
import { MAX_LIVES, START_LIVES } from "./save";
import { sfx, type GrinSfx } from "./sound";
import { GrinMusic } from "./music";
import { clamp, lerp } from "./rng";
import type { MissionKind } from "./maze";

export type Mode = "attract" | "intro" | "play" | "exit" | "caught";
export interface Hud {
  stage: number; label: string; stageName: string; level: string; floor: number; floors: number; floorName: string; kind: MissionKind; title: string; color: string; goal: string;
  got: number; need: number; exitOpen: boolean; exitDist: number; hp: number; lives: number; maxLives: number; battery: number; stamina: number; sprinting: boolean; coins: number;
  powers: { id: PowerId; left: number; secs: number }[]; bomb: BombId; bombN: number; bombMax: number; bombCharge: number; bombKinds: BombId[]; gun: string; gunColor: string;
  boss: { name: string; hp: number } | null; mode: Mode; cine: boolean; danger: number; hunted: boolean; grinOn: boolean; remix: boolean; cage: number; blackout: boolean; time: number;
}
export type GameEvent =
  | { k: "stage"; n: number; label: string; name: string; level: string; floors: number; minutes: number; remix: boolean; back: boolean }
  | { k: "floor"; no: number; of: number; kind: MissionKind; title: string; name: string; hint: string; color: string; level: string; noclip: boolean; retry: number }
  | { k: "elevator"; from: number; to: number; stage: number; next: string; stageDone: boolean }
  | { k: "floorDone"; no: number; coins: number } | { k: "stageDone"; n: number; coins: number; label: string }
  | { k: "exitOpen"; kind: MissionKind } | { k: "objective"; text: string; got: number; need: number; color: string }
  | { k: "pickup"; what: string; color: string } | { k: "toast"; text: string; color: string } | { k: "warn"; text: string }
  | { k: "hurt"; angle: number; big: boolean } | { k: "heart"; lives: number; reason: string } | { k: "outOfHearts" }
  | { k: "spot" } | { k: "grinAwake" } | { k: "grinSoon" } | { k: "caught" }
  | { k: "boss"; name: string } | { k: "bossPhase"; n: number } | { k: "bossDown"; name: string } | { k: "checkpoint" } | { k: "flash"; white: boolean };
export interface GameOptions {
  stage: number; floor: number; lives: number; coins: number; autoFire: boolean; sens: number;
  gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void;
  onCheckpoint: (stage: number, floor: number) => void; onTotals?: (floors: number, bosses: number, pops: number, secs: number, caught: number) => void;
}
type CineKind = "intro" | "caught" | "exit" | "boss" | "bossDown";
interface Cine { kind: CineKind; t: number; dur: number; a: number; x: number; z: number }
interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string }

const EYE = 1.62, PR = 0.34;
const tV = new THREE.Vector3(), tV2 = new THREE.Vector3(), FWD = new THREE.Vector3(), RIGHT = new THREE.Vector3(), UP = new THREE.Vector3();
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class Game {
  readonly scene = new THREE.Scene(); readonly vScene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera; readonly renderer: THREE.WebGLRenderer;
  private host: HTMLElement; opts: GameOptions; overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D;
  quality: Quality; private pr: number; gov: FrameGovernor; phone: boolean; low: boolean;
  w = 1; h = 1; private raf = 0; private last = 0; private running = false;
  world: World; act: Actors; music = new GrinMusic();
  floor!: Floor; plan!: StagePlan; fp!: FloorPlan; stage = 1; floorI = 0; retries = 0;
  mode: Mode = "attract"; modeT = 0; cine: Cine | null = null; real = 0; slow = 1; private pending = -1; private pendingT = 0;
  // you
  px = 0; pz = 0; yaw = 0; pitch = 0; private vx = 0; private vz = 0; hp = 100; maxHp = 100; stamina = 1; battery = 100; inv = 0; private bob = 0; slowT = 0; sprinting = false; firedT = 0; flashOn = true; shake = 0;
  private spotK = 1; private gunCd = 0; private kick = 0; private swayX = 0; private swayY = 0; private stepT = 0; private beamT = 0; private fovK = 0; private winded = false;
  private cpX = 0; private cpZ = 0; private cpYaw = 0;
  lives = START_LIVES; coins = 0; powers: Record<PowerId, number> = { sprint: 0, ghost: 0, radar: 0, shield: 0, magnet: 0, double: 0, stop: 0 };
  bombN = new Map<BombId, number>(); bombT = new Map<BombId, number>(); bombSel: BombId = "flashbang"; bombKinds: BombId[] = ["flashbang", "glow"];
  private floorCoins = 0; private stageCoins = 0; private secs = 0; private popsN = 0; private caughtN = 0; private floorsN = 0; private bossesN = 0; private hudT = 0; private huntHeat = 0; private heartT = 0; private humT = 0;
  explored = new Uint8Array(0); private seenExit = false;
  // input
  keys = new Set<string>(); moveX = 0; moveY = 0; private lookDX = 0; private lookDY = 0; fireHeld = false; sprintHeld = false; sprintToggle = false; autoFire = true; autopilot = false; bot = false; noOverlay = false; touch = false;
  // the bot (attract mode, tests and clips)
  private botFlow = new Int16Array(0); private botCell = -1; private botT = 0; private botTarget: { x: number; z: number } | null = null; private botStuck = 0; private botLX = 0; private botLZ = 0;
  // looks
  private hemi: THREE.HemisphereLight; private spot: THREE.SpotLight; private vHemi: THREE.HemisphereLight;
  private avatar = new THREE.Group(); private av!: { torso: THREE.Mesh; head: THREE.Mesh; legL: THREE.Mesh; legR: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh; gun: THREE.Mesh }; private avU: CharU;
  private vm = new THREE.Group(); private vGun = new Map<GunId, THREE.Mesh>(); private vHands: THREE.Mesh; private vU: CharU; private beam: THREE.Mesh; private beamMat: THREE.MeshBasicMaterial;
  glow: Sprites; sparks: Sprites; puffs: Sprites; chips: Sprites; streaks: Sprites; dust: Sprites;
  pops: Pop[] = []; fov = 72;
  private pj = { x: 0, y: 0, ok: false };

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone(); this.low = this.quality === "low";
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.autoClear = false;
    this.renderer.domElement.className = "gj-canvas"; host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "gj-overlay"; host.appendChild(this.overlay); this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 90); this.camera.rotation.order = "YXZ";
    this.world = new World(this.low);
    this.scene.add(this.world.root);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 0.4); this.scene.add(this.hemi);
    this.spot = new THREE.SpotLight(0xfff0d8, 16, 30, 0.52, 0.55, 1.5); this.scene.add(this.spot, this.spot.target);
    // the explorer (seen in the crane, caught and exit shots)
    this.avU = charU("#ffc81e", "#3a6a4a", "#fff3b0");
    const am = charMat(this.world.L, this.avU), P = explorerParts();
    const M = (geo: THREE.BufferGeometry) => new THREE.Mesh(geo, am);
    this.av = { torso: M(P.torso), head: M(P.head), legL: M(P.leg), legR: M(P.leg), armL: M(P.arm), armR: M(P.arm), gun: M(gunModel("flash")) };
    this.av.torso.position.y = 0.88; this.av.head.position.y = 1.4; this.av.legL.position.set(-0.1, 0.92, 0); this.av.legR.position.set(0.1, 0.92, 0);
    this.av.armL.position.set(-0.26, 1.32, 0); this.av.armR.position.set(0.26, 1.32, 0); this.av.gun.position.set(0.26, 0.95, 0.3); this.av.gun.rotation.y = Math.PI;
    this.avatar.add(this.av.torso, this.av.head, this.av.legL, this.av.legR, this.av.armL, this.av.armR, this.av.gun); this.avatar.visible = false;
    this.scene.add(this.avatar);
    // the hands and the gun you hold, drawn over the world
    this.vU = charU("#5a5a6a", "#ffe9a8", "#ffe9a8");
    const vmat = charMat(this.world.L, this.vU);
    this.vHands = new THREE.Mesh(handsModel(), vmat); this.vm.add(this.vHands);
    this.vHemi = new THREE.HemisphereLight(0xfff4e0, 0x403830, 0.8); this.vScene.add(this.vHemi, this.vm); this.vm.scale.setScalar(0.86);
    const dl = new THREE.DirectionalLight(0xfff0d8, 0.9); dl.position.set(-1, 2, 1.5); this.vScene.add(dl);
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xff4a6a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), this.beamMat); this.beam.visible = false; this.beam.renderOrder = 8; this.scene.add(this.beam);
    const fx = this.world.root;
    this.glow = new Sprites(fx, glowTex(), this.low ? 220 : 480, true);
    this.sparks = new Sprites(fx, sparkTex(), this.low ? 180 : 380, true);
    this.puffs = new Sprites(fx, puffTex(), this.low ? 120 : 260, false);
    this.chips = new Sprites(fx, chipTex(), this.low ? 160 : 360, false);
    this.streaks = new Sprites(fx, sparkTex(), this.low ? 90 : 200, true);
    this.dust = new Sprites(fx, glowTex(), this.low ? 60 : 160, true);
    for (let i = 0; i < 24; i++) this.pops.push({ on: false, x: 0, y: 0, z: 0, t: 0, text: "", color: "#fff" });
    this.act = new Actors(this);
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.autoFire = opts.autoFire;
    this.setLoadout({ gun: opts.gun, bomb: opts.bomb, bombKinds: opts.bombKinds, upgrades: opts.upgrades, autoFire: opts.autoFire, sens: opts.sens }, true);
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __grin: this });
  }
  up(id: UpgradeId) { return this.opts.upgrades[id] ?? 0; }
  get gun() { return gunOf(this.opts.gun); }
  get bombCap() { return bombMax(this.up("battery")); }
  powerColor(p: PowerId) { return POWER_COLOR[p]; }
  setLoadout(o: { gun: GunId; bomb: BombId; bombKinds: BombId[]; upgrades: Record<UpgradeId, number>; autoFire: boolean; sens: number }, first = false) {
    Object.assign(this.opts, o); this.autoFire = o.autoFire;
    this.bombKinds = [...o.bombKinds]; if (!this.bombKinds.includes(o.bomb)) this.bombKinds.push(o.bomb);
    this.bombSel = o.bomb;
    for (const b of this.bombKinds) if (!this.bombN.has(b) || first) { this.bombN.set(b, this.bombCap); this.bombT.set(b, 0); }
    // the gun in your hands
    for (const m of this.vGun.values()) m.visible = false;
    let gm = this.vGun.get(o.gun);
    if (!gm) { gm = new THREE.Mesh(gunModel(o.gun), this.vHands.material as THREE.Material); this.vGun.set(o.gun, gm); this.vm.add(gm); }
    gm.visible = true;
    const g = gunOf(o.gun); this.vU.uTrim.value.set(g.color); this.vU.uGlowC.value.set(g.color); this.beamMat.color.set(g.color);
    this.av.gun.geometry.dispose(); this.av.gun.geometry = gunModel(o.gun);
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.moveX = 0; this.moveY = 0; this.fireHeld = false; this.sprintHeld = false; this.humOff(); }
  private tick = (now: number) => { if (!this.running) return; this.raf = requestAnimationFrame(this.tick); const dt = Math.min(0.05, (now - this.last) / 1000); if (dt <= 0.001) return; this.last = now; this.frame(dt); this.render(); };
  render() {
    const r = this.renderer; r.clear(); r.render(this.scene, this.camera);
    if (this.vm.visible) { r.clearDepth(); r.render(this.vScene, this.camera); }
    if (!this.noOverlay) this.drawOverlay();
  }
  play() { this.load(this.stage, this.floorI, "intro"); }
  restartFloor() { if (this.mode === "attract") return; this.retries++; this.load(this.stage, this.floorI, "intro"); }

  // ---------------------------------------------------------------- stages and floors
  load(n: number, fi: number, mode: "attract" | "intro") {
    const same = n === this.stage && fi === this.floorI && this.floor && mode !== "attract" && this.mode !== "attract";
    if (!same) this.retries = 0;
    const freshStage = n !== this.stage || !this.plan || this.mode === "attract";
    this.stage = n; this.plan = stagePlan(n); this.floorI = clamp(fi, 0, this.plan.floors.length - 1); this.fp = this.plan.floors[this.floorI];
    this.floor = buildFloor(this.fp.spec);
    const lv = this.fp.level;
    this.world.build(this.floor);
    this.scene.fog = new THREE.FogExp2(lv.fog, lv.fogDensity * (this.phone ? 1.15 : 1));
    this.renderer.setClearColor(lv.fog);
    this.hemi.color.set(lv.lamp); this.hemi.groundColor.set(lv.floor); this.hemi.intensity = 0.12 + lv.ambient * 0.25;
    this.world.powerTarget = this.fp.kind === "blackout" ? 0.06 : 1; this.world.power = this.world.powerTarget;
    this.explored = new Uint8Array(this.floor.w * this.floor.h); this.seenExit = false;
    this.mode = mode === "attract" ? "attract" : "intro"; this.modeT = 0; this.cine = null; this.pending = -1;
    this.px = this.floor.start.x; this.pz = this.floor.start.z; this.yaw = this.floor.start.yaw; this.pitch = 0; this.vx = 0; this.vz = 0;
    this.cpX = this.px; this.cpZ = this.pz; this.cpYaw = this.yaw;
    this.hp = this.maxHp; this.inv = 2; this.slowT = 0; this.stamina = 1; this.battery = Math.max(this.battery, 60); this.shake = 0; this.fovK = 0;
    for (const k of POWERS) this.powers[k] = 0;
    for (const p of this.pops) p.on = false;
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.streaks, this.dust]) s.clear();
    this.autopilot = mode === "attract" || this.bot; this.botCell = -1; this.botTarget = null;
    this.act.setup();
    this.lives = Math.max(1, this.lives);
    this.floorCoins = 0;
    this.camera.position.set(this.px, EYE, this.pz);
    if (mode === "attract") { this.music.menu(lv.band); this.vm.visible = false; this.act.grin.wake = 9; return; }
    this.opts.onCheckpoint(this.stage, this.floorI);
    const first = freshStage || this.floorI === 0;
    this.cine = { kind: "intro", t: 0, dur: first ? 6.0 : 4.2, a: (this.floor.spec.seed % 7) * 0.9, x: this.px, z: this.pz };
    if (first && !same) this.ev({ k: "stage", n, label: stageLabel(n), name: this.plan.name, level: this.plan.level.name, floors: this.plan.floors.length, minutes: stageMinutes(this.plan), remix: this.plan.remix, back: this.floorI > 0 });
    const info = MISSION_INFO[this.fp.kind];
    this.ev({ k: "floor", no: this.floorI + 1, of: this.plan.floors.length, kind: this.fp.kind, title: info.title, name: this.fp.name, hint: info.hint, color: info.color, level: lv.name, noclip: lv.id !== this.plan.level.id, retry: this.retries });
    sfx(first ? "level" : "floor_start");
    this.huntHeat = 0; this.playMusic();
  }
  playMusic() {
    const lv = this.fp.level, h: 0 | 1 | 2 = this.mode === "attract" ? 0 : this.fp.kind === "boss" || this.huntHeat > 0 ? 2 : 1;
    const BPM: Record<string, number> = { hum: 92, echo: 118, drip: 84, toybox: 104, office: 100, party: 112, sewer: 150, lounge: 96, synth: 120, chime: 90, ward: 80, void: 76 };
    this.music.play({ band: lv.band, bpm: BPM[lv.band] ?? 96, root: lv.root + ((this.stage * 5 + this.floorI * 2) % 7) - 3, seed: this.fp.spec.seed % 100000, heat: h });
  }
  private queue(stage: number, fi: number, delay: number) { this.pending = stage * 100 + fi; this.pendingT = delay; }

  // ---------------------------------------------------------------- the frame
  frame(rdt: number) {
    this.real += rdt;
    const want = this.cine && (this.cine.kind === "caught" || this.cine.kind === "bossDown") ? 0.45 : this.powers.stop > 0 ? 1 : 1;
    this.slow = lerp(this.slow, want, 1 - Math.exp(-rdt * 8));
    const dt = rdt * this.slow;
    this.modeT += rdt;
    if (this.pending >= 0) { this.pendingT -= rdt; if (this.pendingT <= 0) { const p = this.pending; this.pending = -1; this.load(Math.floor(p / 100), p % 100, "intro"); return; } }
    if (this.cine) { this.cine.t += rdt; if (this.cine.t >= this.cine.dur) this.endCine(); }
    if (this.mode === "play" || this.mode === "attract") this.input(dt);
    else { this.vx *= 0.8; this.vz *= 0.8; }
    this.timers(dt);
    this.act.update(dt);
    if (this.mode === "play") this.rules();
    this.explore();
    this.effects(dt);
    this.updateCamera(rdt);
    const G = this.act.grin;
    this.world.update(rdt, this.real, G.x, G.z, G.on, this.act.hunting ? 1 : 0);
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.streaks, this.dust]) s.update(dt);
    this.sounds(rdt);
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    if (this.mode === "play") this.secs += rdt;
  }
  private endCine() {
    const c = this.cine!; this.cine = null;
    if (c.kind === "intro") {
      if (this.mode === "attract") return;
      if (this.fp.kind === "boss" && this.act.grin.state === "boss" && this.act.grin.lidT === 0) {
        // the boss bursts out of his giant box
        this.act.grin.state = "rise"; this.act.grin.lidT = 0.001;
        this.cine = { kind: "boss", t: 0, dur: 3.0, a: this.yaw, x: this.act.grin.x, z: this.act.grin.z };
        sfx("boss_intro"); this.ev({ k: "boss", name: this.fp.level.boss });
        return;
      }
      this.go();
    } else if (c.kind === "boss") this.go();
    else if (c.kind === "caught") this.loseHeart("Grinjack caught you!");
    else if (c.kind === "exit") this.advance();
    else if (c.kind === "bossDown") { this.act.openExit(); }
  }
  private go() {
    this.mode = "play"; this.modeT = 0; this.vm.visible = true; this.avatar.visible = false; this.inv = Math.max(this.inv, 1.2);
    this.pitch = 0;
    if (this.fp.kind === "chase") { this.act.grin.wake = Math.min(this.act.grin.wake, 2); }
  }
  /** the next floor, or the next stage, starts by itself after the elevator ride */
  private advance() {
    const last = this.floorI + 1 >= this.plan.floors.length;
    this.floorsN++;
    if (!last) {
      this.ev({ k: "elevator", from: this.floorI + 1, to: this.floorI + 2, stage: this.stage, next: this.plan.floors[this.floorI + 1].level.name, stageDone: false });
      this.queue(this.stage, this.floorI + 1, 1.35);
    } else {
      const bonus = 900 + Math.min(2000, this.stage * 30);
      this.addCoins(bonus);
      this.ev({ k: "stageDone", n: this.stage, coins: this.stageCoins + bonus, label: stageLabel(this.stage) });
      this.stageCoins = 0; sfx("stage_clear");
      this.opts.onTotals?.(this.floorsN, this.bossesN, this.popsN, this.secs, this.caughtN); this.floorsN = 0; this.bossesN = 0; this.popsN = 0; this.secs = 0; this.caughtN = 0;
      this.ev({ k: "elevator", from: this.floorI + 1, to: 1, stage: this.stage + 1, next: stagePlan(this.stage + 1).floors[0].level.name, stageDone: true });
      this.queue(this.stage + 1, 0, 1.35);
    }
    sfx("elevator", { delay: 0.2 }); sfx("ding", { delay: 1.25 });
  }

  // ---------------------------------------------------------------- moving and looking
  private input(dt: number) {
    let mx = this.moveX, my = this.moveY;
    const k = this.keys;
    if (k.has("a") || k.has("ArrowLeft")) mx -= 1; if (k.has("d") || k.has("ArrowRight")) mx += 1;
    if (k.has("w") || k.has("ArrowUp")) my += 1; if (k.has("s") || k.has("ArrowDown")) my -= 1;
    let sprint = this.sprintHeld || this.sprintToggle || k.has("Shift");
    let fire = this.fireHeld || k.has(" ");
    if (this.autopilot) { const b = this.botInput(dt); mx = b.mx; my = b.my; sprint = b.sprint; fire = b.fire; }
    const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    // look
    if (!this.autopilot) {
      const s = this.opts.sens || 1;
      this.yaw -= this.lookDX * s; this.pitch = clamp(this.pitch - this.lookDY * s, -1.3, 1.3);
    }
    this.lookDX = 0; this.lookDY = 0;
    // sprinting burns breath; Rocket Shoes never tire
    const moving = ml > 0.1, rocket = this.powers.sprint > 0;
    if (this.winded && this.stamina > 0.3) this.winded = false;
    this.sprinting = sprint && moving && !this.winded && my > -0.2;
    if (this.sprinting && !rocket) { this.stamina -= dt * 0.2 / (1 + this.up("lungs") * 0.1); if (this.stamina <= 0) { this.stamina = 0; this.winded = true; sfx("breath"); } }
    else this.stamina = Math.min(1, this.stamina + dt * (moving ? 0.12 : 0.2));
    const base = (this.sprinting ? 6.7 : 4.3) * (1 + this.up("legs") * 0.022) * (rocket ? 1.28 : 1) * (this.slowT > 0 ? 0.55 : 1) * (this.fp.level.water > 0 ? 0.9 : 1);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // forward is (-sin, -cos) for the camera
    const tx = (-s * my + c * mx) * base, tz = (-c * my - s * mx) * base;
    const a = 1 - Math.exp(-dt * (moving ? 11 : 14));
    this.vx = lerp(this.vx, tx, a); this.vz = lerp(this.vz, tz, a);
    const p = { x: this.px + this.vx * dt, z: this.pz + this.vz * dt };
    this.world.collide(p, PR);
    this.px = p.x; this.pz = p.z;
    const sp = Math.hypot(this.vx, this.vz);
    this.bob += dt * sp * 1.9;
    // footsteps
    this.stepT -= dt * sp;
    if (this.stepT <= 0 && sp > 1) {
      this.stepT = 2.1;
      const lv = this.fp.level, kind: GrinSfx = lv.water > 0 ? "step_water" : lv.floorPat === 0 || lv.floorPat === 5 || lv.floorPat === 3 ? "step" : "step_hard";
      if (this.mode === "play") sfx(kind, { rate: 0.9 + Math.random() * 0.2, gain: this.sprinting ? 1.2 : 0.8 });
      if (lv.water > 0) for (let i = 0; i < 3; i++) this.puffs.spawn(this.px + (Math.random() - 0.5) * 0.5, lv.water + 0.05, this.pz + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5), 1.2, (Math.random() - 0.5), 0.5, 0.15, 0.4, 0xcfefff, 0.35, 4, 0, 0, lv.water);
    }
    // aim assist and auto-fire
    this.camDir(FWD);
    const cx = this.px, cy = EYE, cz = this.pz;
    let autoT = null as ReturnType<Actors["aimTarget"]>;
    if ((this.autoFire || this.touch) && this.mode === "play" && !this.autopilot) {
      autoT = this.act.aimTarget(cx, cy, cz, FWD.x, FWD.y, FWD.z, this.gun.range * 0.95, this.touch ? 0.16 : 0.09);
      if (autoT && this.touch) {
        const wy = Math.atan2(-(autoT.x - cx), -(autoT.z - cz)), wp = Math.atan2(autoT.y - cy, Math.hypot(autoT.x - cx, autoT.z - cz));
        let dy = wy - this.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        this.yaw += dy * Math.min(1, dt * 4); this.pitch += (wp - this.pitch) * Math.min(1, dt * 3);
      }
    }
    if (fire || (this.autoFire && autoT)) this.fire();
  }
  /** the camera's forward direction */
  camDir(out: THREE.Vector3) { const cp = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); }
  look(dx: number, dy: number, mouse: boolean) { const k = mouse ? 0.0022 : 0.0058; this.lookDX += dx * k; this.lookDY += dy * k; }
  stick(x: number, y: number) { this.moveX = clamp(x, -1, 1); this.moveY = clamp(y, -1, 1); }

  // ---------------------------------------------------------------- the bot: walks to the objectives, shoots, runs
  private botInput(dt: number) {
    const f = this.floor, a = this.act;
    this.botT -= dt;
    if (this.botT <= 0 || !this.botTarget) {
      this.botT = 0.7;
      let best: { x: number; z: number } | null = null, bd = 1e9;
      const flow = this.botFlow.length === f.w * f.h ? this.botFlow : (this.botFlow = new Int16Array(f.w * f.h));
      const here = bfs(f, clamp(cellOf(this.px), 0, f.w - 1), clamp(cellOf(this.pz), 0, f.h - 1));
      const cd = (x: number, z: number) => { const v = here[clamp(cellOf(z), 0, f.h - 1) * f.w + clamp(cellOf(x), 0, f.w - 1)]; return v < 0 ? 999 : v; };
      if (this.mode === "attract") {
        const keep = this.botTarget && Math.hypot(this.botTarget.x - this.px, this.botTarget.z - this.pz) > 2 && this.real % 20 > 0.8;
        best = keep ? this.botTarget : { x: cellX(Math.floor(Math.random() * f.w)), z: cellX(Math.floor(Math.random() * f.h)) };
      } else if (a.exitOpen) best = { x: f.exit.x - Math.sin(f.exit.yaw) * 0.6, z: f.exit.z - Math.cos(f.exit.yaw) * 0.6 };
      else {
        for (const p of a.picks) if (p.on && (p.kind === "fragment" || p.kind === "fuse" || p.kind === "cage")) { const d = cd(p.x, p.z); if (d < bd) { bd = d; best = { x: p.x, z: p.z }; } }
        if (!best && this.fp.kind === "purge") for (const e of a.ents) if (e.on) { const d = cd(e.x, e.z); if (d < bd) { bd = d; best = { x: e.x, z: e.z }; } }
        if (!best && this.fp.kind === "boss") best = { x: clamp(a.grin.x + Math.sin(this.real * 0.4) * 9, 2, f.w * CELL - 2), z: clamp(a.grin.z + Math.cos(this.real * 0.4) * 9, 2, f.h * CELL - 2) };
        if (!best) best = { x: f.exit.x, z: f.exit.z };
        // grab coins and pickups on the way when they're close
        for (const p of a.picks) if (p.on && (p.kind === "coin" || p.kind === "battery" || p.kind === "power" || p.kind === "water" || p.kind === "heart") && Math.hypot(p.x - this.px, p.z - this.pz) < 5 && cd(p.x, p.z) <= 1) { best = { x: p.x, z: p.z }; break; }
      }
      this.botTarget = best!;
      const tc = clamp(cellOf(best!.z), 0, f.h - 1) * f.w + clamp(cellOf(best!.x), 0, f.w - 1);
      if (tc !== this.botCell) { this.botCell = tc; bfs(f, tc % f.w, (tc / f.w) | 0, flow); }
      // unstick
      if (Math.hypot(this.px - this.botLX, this.pz - this.botLZ) < 0.3) this.botStuck += 0.7; else this.botStuck = 0;
      this.botLX = this.px; this.botLZ = this.pz;
    }
    const t = this.botTarget!;
    // follow the flow field like the creatures do
    const o = { x: this.px, z: this.pz, yaw: 0 };
    const cx = clamp(cellOf(o.x), 0, f.w - 1), cz = clamp(cellOf(o.z), 0, f.h - 1), here = this.botFlow[cz * f.w + cx];
    let gx = t.x, gz = t.z;
    if (here > 0) {
      let best = here, bk = -1;
      for (let k = 0; k < 4; k++) { if (!pass(edgeOf(f, cx, cz, k))) continue; const nx = cx + DX[k], nz = cz + DZ[k]; if (nx < 0 || nz < 0 || nx >= f.w || nz >= f.h) continue; const nd = this.botFlow[nz * f.w + nx]; if (nd >= 0 && nd < best) { best = nd; bk = k; } }
      if (bk >= 0) {
        const ex = cellX(cx) + DX[bk] * CELL * 0.5, ez = cellX(cz) + DZ[bk] * CELL * 0.5, off = DX[bk] !== 0 ? o.z - ez : o.x - ex;
        if (Math.abs(off) > 0.4) { gx = DX[bk] !== 0 ? ex - DX[bk] * 0.9 : ex; gz = DZ[bk] !== 0 ? ez - DZ[bk] * 0.9 : ez; } else { gx = cellX(cx + DX[bk]); gz = cellX(cz + DZ[bk]); }
      }
    }
    if (this.botStuck > 1.4) { gx = this.px + Math.sin(this.real * 3) * 3; gz = this.pz + Math.cos(this.real * 3) * 3; if (this.botStuck > 3) this.botStuck = 0; }
    const dx = gx - this.px, dz = gz - this.pz, L = Math.hypot(dx, dz);
    const G = a.grin, gd = Math.hypot(G.x - this.px, G.z - this.pz);
    // aim: at a creature (or Grinjack) when one is close, else where we're going
    this.camDir(FWD);
    let fire = false; const lobby = this.mode === "attract";
    let tgt: { x: number; y: number; z: number } | null = null, td = 15;
    for (const e of a.ents) { if (!e.on || (!e.awake && e.kind !== "mannequin")) continue; const d = Math.hypot(e.x - this.px, e.z - this.pz); if (d < td && !blocked(f, this.px, this.pz, e.x, e.z)) { td = d; tgt = { x: e.x, y: a.entY(e), z: e.z }; } }
    let onGrin = false;
    if (G.on && gd < 12 && (a.hunting || this.fp.kind === "boss") && !blocked(f, this.px, this.pz, G.x, G.z)) { tgt = { x: G.x, y: G.y + (this.fp.kind === "boss" ? 3.0 : 1.9), z: G.z }; onGrin = true; }
    let wy = L > 0.05 ? Math.atan2(-dx, -dz) : this.yaw, wp = 0;
    if (tgt && !lobby) { wy = Math.atan2(-(tgt.x - this.px), -(tgt.z - this.pz)); wp = Math.atan2(tgt.y - EYE, Math.hypot(tgt.x - this.px, tgt.z - this.pz)); fire = this.mode === "play"; }
    let d = wy - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * Math.min(1, dt * (tgt ? 7 : 4)); this.pitch += (wp - this.pitch) * Math.min(1, dt * 4);
    // move toward the goal in camera space
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let my = 0, mx = 0;
    if (L > 0.15) { const ux = dx / L, uz = dz / L; my = -(ux * s + uz * c); mx = ux * c - uz * s; }
    // when he charges down the hall: hold your ground and light him up, backing off if he gets close
    if (onGrin && !lobby && this.fp.kind !== "boss" && G.stunT <= 0 && gd < 9) {
      if (gd < 4) { const ux = (this.px - G.x) / gd, uz = (this.pz - G.z) / gd; my = -(ux * s + uz * c); mx = ux * c - uz * s; } else { mx = 0; my = 0; }
    }
    if (this.mode === "play" && G.on && a.hunting && gd < 3.2 && G.stunT <= 0 && this.fp.kind !== "boss" && (this.bombN.get("flashbang") ?? 0) > 0) { this.bombSel = "flashbang"; this.useBomb(); }
    if (lobby) { my *= 0.55; mx *= 0.55; }
    return { mx, my, sprint: !lobby && ((a.hunting && gd < 14) || this.fp.kind === "chase"), fire };
  }

  // ---------------------------------------------------------------- shooting
  fire() {
    if (this.gunCd > 0 || this.mode !== "play" && this.mode !== "attract") return;
    const g = this.gun, cost = g.cost * (1 - this.up("battery") * 0.05);
    if (this.battery < cost) { if (this.gunCd > -0.5) { this.gunCd = 0.4; sfx("empty"); this.ev({ k: "warn", text: "Battery empty! Find batteries" }); } return; }
    this.battery -= cost; this.gunCd = g.rate; this.firedT = 0.7; this.kick = Math.min(1, this.kick + (g.dmg > 50 ? 1 : 0.45));
    const dmgK = 1 + this.up("light") * 0.06;
    this.camDir(FWD); RIGHT.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); UP.crossVectors(RIGHT, FWD);
    const cx = this.px, cy = EYE + this.camBob(), cz = this.pz;
    const mx = cx + FWD.x * 0.55 + RIGHT.x * 0.16 - UP.x * 0.12, my = cy + FWD.y * 0.55 - 0.12, mz = cz + FWD.z * 0.55 + RIGHT.z * 0.16 - UP.z * 0.12;
    this.glow.spawn(mx, my, mz, 0, 0, 0, 0.08, 0.35, 0.6, this.hex(g.color), 0.9);
    if (this.mode === "play") sfx(g.sfx as GrinSfx, { rate: 0.95 + Math.random() * 0.1 });
    if (g.id === "flare" || g.id === "sun") { this.act.fireBall(g.id, mx, my, mz, FWD.x, FWD.y, FWD.z, g.dmg * dmgK, g.splash); return; }
    const col = this.hex(g.color);
    for (let k = 0; k < g.pellets; k++) {
      tV.copy(FWD);
      if (g.spread > 0) tV.addScaledVector(RIGHT, (Math.random() - 0.5) * g.spread * 2).addScaledVector(UP, (Math.random() - 0.5) * g.spread * 2).normalize();
      const skip = new Set<Ent>();
      let hitT = g.range;
      for (let n = 0; n < (g.pierce ? 4 : 1); n++) {
        const h = this.act.rayHit(cx, cy, cz, tV.x, tV.y, tV.z, g.range, skip);
        hitT = h.t;
        if (h.e) { this.act.hitEnt(h.e, g.dmg * dmgK); skip.add(h.e); this.sparkAt(cx + tV.x * h.t, cy + tV.y * h.t, cz + tV.z * h.t, col, 6); sfx("hit", { gain: 0.6 }); }
        else if (h.grin) { this.act.hitGrin(g.dmg * dmgK, g.stun); this.sparkAt(cx + tV.x * h.t, cy + tV.y * h.t, cz + tV.z * h.t, col, 8); }
        else { this.sparkAt(cx + tV.x * h.t, cy + tV.y * h.t, cz + tV.z * h.t, col, 4); break; }
        if (!g.pierce) {
          // the arc lantern leaps on to the next creature
          if (g.chain > 0 && h.e) this.chain(h.e, g.chain, g.dmg * dmgK * 0.8, col);
          break;
        }
      }
      const ex = cx + tV.x * hitT, ey = cy + tV.y * hitT, ez = cz + tV.z * hitT;
      if (g.beam) { this.beamT = 0.07; this.beam.position.set(mx, my, mz); this.beam.lookAt(ex, ey, ez); this.beam.scale.set(1, 1, Math.hypot(ex - mx, ey - my, ez - mz)); }
      else this.tracer(mx, my, mz, ex, ey, ez, col, g.id === "beam" ? 0.5 : 0.25);
    }
  }
  private chain(from: Ent, n: number, dmg: number, col: number) {
    let cur = from; const done = new Set<Ent>([from]);
    for (let k = 0; k < n; k++) {
      let best: Ent | null = null, bd = 7;
      for (const e of this.act.ents) { if (!e.on || done.has(e)) continue; const d = Math.hypot(e.x - cur.x, e.z - cur.z); if (d < bd) { bd = d; best = e; } }
      if (!best) break;
      this.tracer(cur.x, this.act.entY(cur), cur.z, best.x, this.act.entY(best), best.z, col, 0.3);
      this.act.hitEnt(best, dmg); done.add(best); cur = best;
    }
  }
  private tracer(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number, life: number) {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.min(10, Math.ceil(L / 2.5));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.streaks.spawn(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, 0, 0, 0, life * (0.6 + t * 0.4), 0.16, 0.05, col, 0.9, 0, 0, 0); this.glow.spawn(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, 0, 0, 0, life * 0.6, 0.22, 0.05, col, 0.4); }
  }
  private sparkAt(x: number, y: number, z: number, col: number, n: number) {
    for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6, 0.25 + Math.random() * 0.25, 0.14, 0.02, col, 1, 9, 2, 0, 0.02);
    this.glow.spawn(x, y, z, 0, 0, 0, 0.18, 0.6, 1.0, col, 0.7);
  }
  useBomb() {
    if (this.mode !== "play") return;
    const id = this.bombSel, n = this.bombN.get(id) ?? 0;
    if (n <= 0) { sfx("empty"); this.ev({ k: "warn", text: `${bombOf(id).name} recharging` }); return; }
    this.bombN.set(id, n - 1);
    this.camDir(FWD);
    this.act.throwBomb(id, this.px + FWD.x * 0.5, EYE - 0.1, this.pz + FWD.z * 0.5, FWD.x, Math.max(-0.2, FWD.y), FWD.z);
    sfx("throw");
  }
  cycleBomb() { const i = this.bombKinds.indexOf(this.bombSel); this.bombSel = this.bombKinds[(i + 1) % this.bombKinds.length]; sfx("equip"); }

  // ---------------------------------------------------------------- rules
  private timers(dt: number) {
    this.gunCd -= dt; this.firedT -= dt; this.inv -= dt; this.slowT -= dt; this.kick = Math.max(0, this.kick - dt * 6); this.beamT -= dt;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.fovK = Math.max(0, this.fovK - dt * 1.8);
    for (const k of POWERS) if (this.powers[k] > 0) { this.powers[k] -= dt; if (this.powers[k] <= 0) { this.powers[k] = 0; if (this.mode === "play") this.ev({ k: "toast", text: `${POWER_NAME[k]} wore off`, color: "#9aa4c8" }); } }
    // a slow trickle of charge so the pistol is never dead for long
    if (this.battery < 30) this.battery = Math.min(30, this.battery + dt * 1.6);
    for (const b of this.bombKinds) {
      const n = this.bombN.get(b) ?? 0; if (n >= this.bombCap) { this.bombT.set(b, 0); continue; }
      const t = (this.bombT.get(b) ?? 0) + dt; if (t >= bombOf(b).recharge) { this.bombN.set(b, n + 1); this.bombT.set(b, 0); } else this.bombT.set(b, t);
    }
    // the hunt music comes in when he's after you and leaves a while after
    const hunted = this.act.hunting && this.act.grin.on;
    const was = this.huntHeat > 0;
    if (hunted) this.huntHeat = 7; else this.huntHeat = Math.max(0, this.huntHeat - dt);
    if (this.mode === "play" && this.fp.kind !== "boss" && was !== this.huntHeat > 0) this.music.setHeat(this.huntHeat > 0 ? 2 : 1);
  }
  private rules() {
    const a = this.act, f = this.floor;
    if (a.exitOpen) {
      const ix = -Math.sin(f.exit.yaw), iz = -Math.cos(f.exit.yaw), ex = f.exit.x + ix * 0.7, ez = f.exit.z + iz * 0.7;
      if (Math.hypot(this.px - ex, this.pz - ez) < 1.25 && a.exitT > 0.6) this.finishFloor();
    }
    if (this.fp.kind === "chase" && !a.exitOpen && this.modeT > 1) a.openExit();
  }
  private finishFloor() {
    this.mode = "exit"; this.modeT = 0;
    const bonus = 150 + this.floorI * 60 + Math.floor(this.stage * 6);
    this.addCoins(bonus);
    this.ev({ k: "floorDone", no: this.floorI + 1, coins: this.floorCoins });
    this.cine = { kind: "exit", t: 0, dur: 1.7, a: this.yaw, x: this.px, z: this.pz };
    this.vm.visible = false; this.avatar.visible = true;
    sfx("exit_enter"); sfx("floor_clear", { delay: 0.3 });
  }
  exitOpened() {
    this.ev({ k: "exitOpen", kind: this.fp.kind }); sfx("exit_open");
    if (this.fp.kind === "blackout") { this.world.powerTarget = 1; sfx("power_on"); }
  }
  private explore() {
    const f = this.floor, cx = cellOf(this.px), cz = cellOf(this.pz);
    if (cx < 0 || cz < 0 || cx >= f.w || cz >= f.h) return;
    // what you can see from here goes on the map
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= f.w || z >= f.h) continue;
      const i = z * f.w + x; if (this.explored[i]) continue;
      if (Math.abs(dx) + Math.abs(dz) <= 1 || !blocked(f, this.px, this.pz, cellX(x), cellX(z))) this.explored[i] = 1;
    }
    if (!this.seenExit && this.explored[f.exit.cz * f.w + f.exit.cx]) this.seenExit = true;
  }

  // ---------------------------------------------------------------- what the actors tell us
  collect(p: Pick) {
    const lv = this.fp.level;
    switch (p.kind) {
      case "coin": { const n = (this.powers.double > 0 ? 20 : 10); this.addCoins(n); this.pop(p.x, 1.2, p.z, `+${n}`, "#FFD23A"); sfx("coin", { rate: 0.95 + Math.random() * 0.15 }); break; }
      case "battery": this.battery = Math.min(100, this.battery + 35); this.ev({ k: "pickup", what: "Battery +35%", color: "#FFE14A" }); sfx("battery"); break;
      case "water": this.hp = Math.min(this.maxHp, this.hp + 40); this.ev({ k: "pickup", what: "Almond water +40", color: "#9AE8FF" }); sfx("heal"); break;
      case "heart": if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); this.ev({ k: "pickup", what: "Extra heart!", color: "#FF4D6D" }); } else { this.hp = this.maxHp; this.ev({ k: "pickup", what: "Fully healed", color: "#FF4D6D" }); } sfx("heart"); break;
      case "power": this.power(p.power); break;
      case "crate": for (const b of this.bombKinds) this.bombN.set(b, Math.min(this.bombCap, (this.bombN.get(b) ?? 0) + 1)); this.ev({ k: "pickup", what: "Bombs refilled", color: "#7CFF8A" }); sfx("crate"); break;
      case "fragment": {
        const got = this.act.got + 1, need = this.act.need;
        this.burst(p.x, 1.25, p.z, this.hex(lv.gem), 24); this.fovK = 1; this.addCoins(40);
        if (this.fp.kind === "fragments") { this.ev({ k: "objective", text: got >= need ? "All fragments found!" : `Fragment ${got}/${need}`, got, need, color: lv.gem }); sfx(got >= need ? "fragment_all" : "fragment"); }
        else { this.ev({ k: "pickup", what: "Bonus fragment +40", color: lv.gem }); sfx("fragment"); }
        break;
      }
      case "fuse": { const got = this.act.got + 1, need = this.act.need; this.burst(p.x, 1, p.z, 0x7ad8ff, 20); this.fovK = 1; this.addCoins(40); this.ev({ k: "objective", text: got >= need ? "Power restored!" : `Fuse ${got}/${need}`, got, need, color: "#7AD8FF" }); sfx("fuse"); break; }
      default: break;
    }
  }
  power(id: PowerId) {
    this.powers[id] = POWER_SECS[id];
    this.ev({ k: "pickup", what: POWER_NAME[id], color: POWER_COLOR[id] });
    sfx(id === "sprint" ? "power" : id === "stop" ? "stop" : id);
  }
  freed(x: number, z: number) {
    const got = this.act.got, need = this.act.need;
    this.burst(x, 1, z, 0x7cff8a, 26); this.confetti(x, 1.6, z, 20); this.addCoins(80);
    this.ev({ k: "objective", text: got >= need ? "Everyone is free!" : `Explorer freed ${got}/${need}`, got, need, color: "#7CFF8A" }); sfx("rescued");
  }
  checkpointAt(x: number, z: number) {
    this.cpX = x - 1.2; this.cpZ = z - 1.2; this.cpYaw = this.yaw;
    this.ev({ k: "checkpoint" }); sfx("checkpoint"); this.burst(x, 1.7, z, 0x3aff8a, 14);
  }
  onKill(e: Ent) {
    this.popsN++; this.addCoins(e.kind === "mannequin" || e.kind === "crawler" ? 25 : 12);
    if (this.fp.kind === "purge") { const left = Math.max(0, this.act.need - this.act.kills); if (left > 0 && (left <= 3 || left % 5 === 0)) this.ev({ k: "objective", text: `${left} left to clear`, got: this.act.kills, need: this.act.need, color: "#FF5A7A" }); }
  }
  grinWarn() { this.ev({ k: "grinSoon" }); sfx("crank"); }
  grinAwake() { this.ev({ k: "grinAwake" }); }
  spotted() { this.fovK = 1.4; this.shake = Math.max(this.shake, 0.35); sfx("spot"); this.ev({ k: "spot" }); }
  caught() {
    if (this.mode !== "play") return;
    if (this.powers.shield > 0) { this.powers.shield = 0; this.act.stunGrin(3); this.ev({ k: "toast", text: "Your shield saved you!", color: "#7CFF8A" }); sfx("shield"); this.inv = 1.5; return; }
    this.mode = "caught"; this.modeT = 0; this.caughtN++;
    const G = this.act.grin;
    this.cine = { kind: "caught", t: 0, dur: 2.0, a: Math.atan2(G.x - this.px, G.z - this.pz), x: this.px, z: this.pz };
    this.vm.visible = false; this.avatar.visible = true;
    sfx("caught"); sfx("laugh", { delay: 0.35 }); this.ev({ k: "caught" });
  }
  hurt(dmg: number, fx: number, fz: number) {
    if (this.inv > 0 || this.mode !== "play") return;
    if (this.powers.shield > 0) { sfx("shield", { gain: 0.6 }); this.inv = 0.4; return; }
    const d = dmg * (1 - this.up("armor") * 0.045);
    this.hp -= d; this.inv = 0.85; this.shake = Math.max(this.shake, 0.4 + d / 40);
    const ang = Math.atan2(fx - this.px, fz - this.pz) - Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    this.ev({ k: "hurt", angle: ang, big: d > 15 }); sfx("hurt", { rate: 0.9 + Math.random() * 0.2 });
    if (this.hp <= 0) this.loseHeart("Knocked out!");
  }
  private loseHeart(reason: string) {
    this.lives--;
    if (this.lives <= 0) {
      this.lives = START_LIVES; this.opts.onLives(this.lives);
      this.ev({ k: "outOfHearts" });
      this.retries++; this.queue(this.stage, this.floorI, 1.2); this.mode = "exit"; this.cine = null;
      return;
    }
    this.opts.onLives(this.lives);
    this.ev({ k: "heart", lives: this.lives, reason });
    // back at the last checkpoint; Grinjack is thrown back to the far side
    this.px = this.cpX; this.pz = this.cpZ; this.yaw = this.cpYaw; this.pitch = 0; this.vx = 0; this.vz = 0;
    this.hp = this.maxHp; this.inv = 3; this.mode = "play"; this.modeT = 0; this.vm.visible = true; this.avatar.visible = false;
    const G = this.act.grin, f = this.floor;
    let bx = G.x, bz = G.z, bd = -1;
    for (let t = 0; t < 40; t++) { const x = cellX(Math.floor(Math.random() * f.w)), z = cellX(Math.floor(Math.random() * f.h)), d = Math.hypot(x - this.px, z - this.pz); if (d > bd) { bd = d; bx = x; bz = z; } }
    if (this.fp.kind !== "boss") { G.x = bx; G.z = bz; G.state = "roam"; G.stunT = 0; G.spotCd = 6; }
    sfx("respawn");
  }
  /** a shove away from (fx, fz) */
  knock(fx: number, fz: number, sp: number) { const dx = this.px - fx, dz = this.pz - fz, L = Math.max(0.01, Math.hypot(dx, dz)); this.vx += (dx / L) * sp; this.vz += (dz / L) * sp; }
  bossPhase(n: number) { this.ev({ k: "bossPhase", n }); sfx("boss_phase"); this.shake = Math.max(this.shake, 0.6); }
  bossDefeated(x: number, z: number) {
    this.bossesN++; this.addCoins(600 + this.stage * 10);
    this.cine = { kind: "bossDown", t: 0, dur: 3.2, a: Math.atan2(this.px - x, this.pz - z), x, z };
    this.vm.visible = false; this.avatar.visible = false;
    for (let i = 0; i < 4; i++) this.confetti(x + (Math.random() - 0.5) * 3, 3, z + (Math.random() - 0.5) * 3, 30);
    this.boom(x, 2, z, 0xffe14a, 8, true);
    sfx("boss_down"); this.ev({ k: "bossDown", name: this.fp.level.boss });
  }
  addCoins(n: number) { this.coins += n; this.floorCoins += n; this.stageCoins += n; this.opts.onCoins(this.coins); }
  ev(e: GameEvent) { this.opts.onEvent(e); }

  // ---------------------------------------------------------------- effects
  hex(c: string) { return parseInt(c.replace("#", ""), 16); }
  burst(x: number, y: number, z: number, col: number, n: number) {
    for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7, 0.4 + Math.random() * 0.4, 0.18, 0.03, col, 1, 8, 1.5, 0, 0.03);
    this.glow.spawn(x, y, z, 0, 0, 0, 0.35, 1.2, 2.2, col, 0.8);
  }
  confetti(x: number, y: number, z: number, n: number) {
    const cols = [0xff3a5a, 0xffd23a, 0x3a8aff, 0x4ad86a, 0xff8a3a, 0xb06aff];
    for (let i = 0; i < n; i++) this.chips.spawn(x, y, z, (Math.random() - 0.5) * 6, 2 + Math.random() * 4, (Math.random() - 0.5) * 6, 1.4 + Math.random(), 0.12, 0.1, cols[i % 6], 1, 7, 1.2, 0, 0.02);
  }
  glowAt(x: number, y: number, z: number, c: string) { this.glow.spawn(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.4, 0, 0.6, 0, 0.9, 0.12, 0.02, this.hex(c), 0.8); }
  trail(x: number, y: number, z: number, col: number, s: number) { this.glow.spawn(x, y, z, 0, 0, 0, 0.25, 0.5 * s, 0.1, col, 0.8); if (Math.random() < 0.5) this.puffs.spawn(x, y, z, 0, 0.4, 0, 0.6, 0.15, 0.5, 0x8a8070, 0.25); }
  ringBurst(x: number, z: number, r: number, col: number) { for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; this.sparks.spawn(x, 0.2, z, Math.cos(a) * r * 2.4, 1.5, Math.sin(a) * r * 2.4, 0.45, 0.3, 0.05, col, 1, 2, 3, 0, 0.05); this.puffs.spawn(x + Math.cos(a) * 1.2, 0.2, z + Math.sin(a) * 1.2, Math.cos(a) * r, 0.6, Math.sin(a) * r, 0.9, 0.5, 1.4, 0x6a6058, 0.4, 0, 2.5); } }
  boom(x: number, y: number, z: number, col: number, r: number, big: boolean) {
    for (let i = 0; i < (big ? 46 : 26); i++) this.sparks.spawn(x, y, z, (Math.random() - 0.5) * r * 3.4, (Math.random() - 0.2) * r * 2.4, (Math.random() - 0.5) * r * 3.4, 0.4 + Math.random() * 0.5, 0.25, 0.04, col, 1, 6, 1.6, 0, 0.05);
    this.glow.spawn(x, y, z, 0, 0, 0, 0.45, r * 0.6, r * 1.6, col, 0.9);
    for (let i = 0; i < (big ? 12 : 6); i++) this.puffs.spawn(x, y, z, (Math.random() - 0.5) * r, Math.random() * 1.5, (Math.random() - 0.5) * r, 1.0 + Math.random() * 0.6, 0.5, r * 0.5, 0x5a5048, 0.35, -0.3, 1.5);
    this.world.surge(x, z, r * 2.2);
    this.snd(big ? "boom_big" : "boom", x, y, z, 1);
    const d = Math.hypot(x - this.px, z - this.pz); this.shake = Math.max(this.shake, clamp((big ? 1.1 : 0.6) - d / 20, 0, 1));
  }
  flashbang(x: number, y: number, z: number, r: number) {
    this.glow.spawn(x, y + 0.5, z, 0, 0, 0, 0.6, 2, r * 1.6, 0xffffff, 1);
    for (let i = 0; i < 30; i++) this.sparks.spawn(x, y + 0.4, z, (Math.random() - 0.5) * 14, Math.random() * 7, (Math.random() - 0.5) * 14, 0.5, 0.2, 0.03, 0xfff3b0, 1, 5, 1.5);
    this.world.surge(x, z, r * 2);
    this.snd("flashbang", x, y, z, 1);
    const d = Math.hypot(x - this.px, z - this.pz); if (d < r * 1.2) this.ev({ k: "flash", white: true });
  }
  glowPool(x: number, z: number) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = Math.random() * 3; this.glow.spawn(x + Math.cos(a) * r, 0.25, z + Math.sin(a) * r, 0, 0.5 + Math.random(), 0, 2.4 + Math.random() * 2, 0.5, 0.1, 0x7cff8a, 0.6); } this.snd("glow", x, 0.4, z, 1); }
  pop(x: number, y: number, z: number, text: string, color: string) { const p = this.pops.find((q) => !q.on); if (!p) return; Object.assign(p, { on: true, x, y, z, t: 0, text, color }); }
  private effects(dt: number) {
    // dust motes drifting through the light around you
    if (Math.random() < dt * (this.low ? 10 : 22)) {
      const a = Math.random() * 6.28, r = 1 + Math.random() * 6;
      this.dust.spawn(this.px + Math.cos(a) * r, 0.5 + Math.random() * 2.4, this.pz + Math.sin(a) * r, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.15, 4 + Math.random() * 3, 0.035, 0.035, this.hex(this.fp.level.lamp), 0.55);
    }
    // the stunned Grinjack sees stars
    const G = this.act.grin;
    if (G.on && G.stunT > 0 && Math.random() < dt * 14) { const a = this.real * 6 + Math.random(); this.glow.spawn(G.x + Math.cos(a) * 0.5, G.y + (this.fp.kind === "boss" ? 4.4 : 2.9), G.z + Math.sin(a) * 0.5, 0, 0.2, 0, 0.4, 0.18, 0.05, 0xffe14a, 0.9); }
    this.beam.visible = this.beamT > 0;
  }

  // ---------------------------------------------------------------- the camera
  private camBob() { const sp = Math.hypot(this.vx, this.vz); return Math.sin(this.bob * 2) * 0.035 * Math.min(1, sp / 4); }
  private updateCamera(rdt: number) {
    const cam = this.camera, c = this.cine;
    const sh = this.shake * this.shake * 0.12, shx = (Math.random() - 0.5) * sh, shy = (Math.random() - 0.5) * sh;
    let fov = 72 + (this.sprinting ? 6 : 0) + this.fovK * 7;
    if (c) {
      this.cineCam(c);
      fov = c.kind === "intro" ? 62 : c.kind === "caught" ? 50 : 58;
    } else {
      const bobY = this.camBob(), bobX = Math.cos(this.bob) * 0.03 * Math.min(1, Math.hypot(this.vx, this.vz) / 4);
      cam.position.set(this.px + Math.cos(this.yaw) * bobX + shx, EYE + bobY + shy, this.pz - Math.sin(this.yaw) * bobX);
      cam.rotation.set(this.pitch + this.kick * 0.025 + shy * 0.5, this.yaw + shx * 0.5, 0, "YXZ");
      this.avatar.visible = false;
    }
    this.fov = lerp(this.fov, fov, 1 - Math.exp(-rdt * 6));
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    // the flashlight follows your eyes (a little behind them so it lights your hands)
    this.camDir(FWD);
    this.spot.position.set(cam.position.x - FWD.x * 0.3, cam.position.y - 0.1, cam.position.z - FWD.z * 0.3);
    this.spot.target.position.set(cam.position.x + FWD.x * 8, cam.position.y + FWD.y * 8 - 0.4, cam.position.z + FWD.z * 8);
    this.spot.target.updateMatrixWorld();
    const lowBat = this.battery < 12 ? 0.6 + 0.4 * Math.abs(Math.sin(this.real * 9)) : 1;
    // dim the beam when something is right in front of you so a close wall or Grinjack never turns white
    let near = this.floor ? rayDist(this.floor, cam.position.x, cam.position.z, FWD.x / Math.max(0.01, Math.hypot(FWD.x, FWD.z)), FWD.z / Math.max(0.01, Math.hypot(FWD.x, FWD.z)), 6) : 6;
    const G = this.act.grin; if (G.on) { const gd = Math.hypot(G.x - cam.position.x, G.z - cam.position.z); if (gd < near) near = gd; }
    this.spotK = lerp(this.spotK, clamp(0.28 + near / 5, 0.28, 1), 0.2);
    this.spot.intensity = (this.flashOn ? 16 : 0) * lowBat * this.spotK * (this.fp?.kind === "blackout" && this.world.power < 0.5 ? 1.25 : 1);
    // the hands and the gun: sway, bob and kick
    if (this.vm.visible) {
      this.vm.position.copy(cam.position); this.vm.quaternion.copy(cam.quaternion);
      const sp = Math.hypot(this.vx, this.vz);
      this.swayX = lerp(this.swayX, Math.cos(this.bob) * 0.012 * Math.min(1, sp / 4), 0.2); this.swayY = lerp(this.swayY, Math.abs(Math.sin(this.bob)) * 0.014 * Math.min(1, sp / 4), 0.2);
      const run = this.sprinting ? 1 : 0;
      // keep the gun inside the view on a tall phone as well as a wide screen
      const tf = Math.tan((cam.fov * Math.PI) / 360), hx = Math.min(0.17, tf * cam.aspect * 0.42 * 0.55), hy = -Math.min(0.17, tf * 0.42 * 0.42);
      for (const ch of this.vm.children) { ch.position.set(hx + this.swayX + run * 0.03, hy - this.swayY - run * 0.05, -0.42 + this.kick * 0.06); ch.rotation.set(this.kick * 0.18 - run * 0.25, run * 0.4 + 0.06, run * 0.2); }
      this.vU.uLit.value = this.world.lightAt(this.px, this.pz) * 0.3 + 0.12;
    }
    this.avU.uLit.value = this.world.lightAt(this.px, this.pz) * 0.8 + 0.3;
  }
  private poseAvatar(walk: number, fall = 0) {
    const A = this.avatar, a = this.av;
    A.position.set(this.px, 0, this.pz); A.rotation.set(-fall * 0.5, this.yaw + Math.PI, 0);
    const s = Math.sin(this.real * 9) * walk;
    a.legL.rotation.x = s * 0.6; a.legR.rotation.x = -s * 0.6; a.armL.rotation.x = -s * 0.5 - fall * 2; a.armR.rotation.x = -1.2 - fall * 1.5; a.head.rotation.x = -fall * 0.4;
  }
  private cineCam(c: Cine) {
    const cam = this.camera, t = clamp(c.t / c.dur, 0, 1);
    switch (c.kind) {
      case "intro": {
        // a crane shot: from high above the maze (the ceiling only shows from below) down into your eyes
        const e = ease(t), back = (1 - e) * 9 + 0.001, ang = this.yaw + (1 - e) * 1.6 + c.a * 0.15, hgt = EYE + Math.pow(1 - e, 1.5) * 13;
        // the camera sits behind you (the way you face is -z in camera space)
        cam.position.set(this.px + Math.sin(ang) * back, hgt, this.pz + Math.cos(ang) * back);
        const lookFwd = smoothT(0.55, 1, t);
        tV.set(this.px, 1.2, this.pz).lerp(tV2.set(this.px - Math.sin(this.yaw) * 6, EYE, this.pz - Math.cos(this.yaw) * 6), lookFwd);
        cam.lookAt(tV);
        this.poseAvatar(0); this.avatar.visible = back > 0.7; this.vm.visible = t > 0.94;
        if (this.mode === "attract") { this.vm.visible = false; this.avatar.visible = false; }
        break;
      }
      case "caught": {
        const G = this.act.grin, mx = (this.px + G.x) / 2, mz = (this.pz + G.z) / 2, side = c.a + Math.PI / 2;
        const d = 3.6 - t * 0.9;
        cam.position.set(mx + Math.sin(side) * d, 1.4 + t * 0.2, mz + Math.cos(side) * d);
        cam.lookAt(mx, 1.6, mz);
        this.yaw = Math.atan2(-(G.x - this.px), -(G.z - this.pz));
        this.poseAvatar(0, Math.min(1, t * 1.6));
        break;
      }
      case "exit": {
        // walk into the light of the exit
        const f = this.floor, ix = -Math.sin(f.exit.yaw), iz = -Math.cos(f.exit.yaw);
        const k = Math.min(1, t * 1.2), sx = c.x, sz = c.z, ex = f.exit.x - ix * 0.6, ez = f.exit.z - iz * 0.6;
        this.px = sx + (ex - sx) * k; this.pz = sz + (ez - sz) * k; this.yaw = f.exit.yaw + Math.PI;
        this.yaw = Math.atan2(-(ex - sx), -(ez - sz));
        cam.position.set(this.px + ix * (3.2 - t), 1.7 + t * 0.4, this.pz + iz * (3.2 - t));
        cam.lookAt(f.exit.x, 1.4, f.exit.z);
        this.poseAvatar(1);
        break;
      }
      case "boss": {
        const G = this.act.grin, ang = c.a + Math.PI + t * 0.9, r = 9.5 - t * 2;
        cam.position.set(G.x + Math.sin(ang) * r, 1.6 + t * 1.4, G.z + Math.cos(ang) * r);
        cam.lookAt(G.x, 1.6 + t * 1.6, G.z);
        break;
      }
      case "bossDown": {
        const ang = c.a + t * 1.8, r = 8;
        cam.position.set(c.x + Math.sin(ang) * r, 2.6 + t * 1.5, c.z + Math.cos(ang) * r);
        cam.lookAt(c.x, 1.6, c.z);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- the overlay: map, markers and pop-up numbers
  private proj(x: number, y: number, z: number) {
    tV.set(x, y, z).project(this.camera); const P = this.pj;
    const behind = tV.z > 1; P.x = (tV.x * 0.5 + 0.5) * this.w; P.y = (-tV.y * 0.5 + 0.5) * this.h; P.ok = !behind && Math.abs(tV.x) < 1 && Math.abs(tV.y) < 1;
    if (behind) { P.x = this.w - P.x; P.y = this.h - P.y; }
    return P;
  }
  drawOverlay() {
    const c = this.ctx2, W = this.overlay.width, H = this.overlay.height, dpr = W / Math.max(1, this.w);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (this.mode === "attract" || this.cine) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const font = (px: number) => `800 ${px}px system-ui, -apple-system, sans-serif`;
    // the exit marker once it's open (or a found objective with radar)
    const f = this.floor, a = this.act;
    const marker = (x: number, y: number, z: number, label: string, col: string) => {
      const P = this.proj(x, y, z), d = Math.hypot(x - this.px, z - this.pz);
      let mx = P.x, my = P.y; const m = 34;
      if (!P.ok) { const cx = this.w / 2, cy = this.h / 2, dx = mx - cx, dy = my - cy, k = Math.min((cx - m) / Math.max(1, Math.abs(dx)), (cy - m) / Math.max(1, Math.abs(dy))); mx = cx + dx * k; my = cy + dy * k; }
      c.globalAlpha = 0.95; c.fillStyle = col; c.beginPath(); c.arc(mx, my, 6, 0, Math.PI * 2); c.fill();
      c.lineWidth = 2; c.strokeStyle = "rgba(0,0,0,.6)"; c.stroke();
      c.font = font(11); c.textAlign = "center"; c.lineWidth = 3.5; c.strokeStyle = "rgba(0,0,0,.75)"; const s = `${label} ${Math.round(d)}m`; c.strokeText(s, mx, my - 11); c.fillStyle = "#fff"; c.fillText(s, mx, my - 11);
      c.globalAlpha = 1;
    };
    if (a.exitOpen) marker(f.exit.x, 2.2, f.exit.z, "EXIT", "#3AFF8A");
    if (this.powers.radar > 0) for (const p of a.picks) if (p.on && (p.kind === "fragment" || p.kind === "fuse" || p.kind === "cage")) marker(p.x, 1.4, p.z, p.kind === "cage" ? "HELP" : "", p.kind === "fuse" ? "#7AD8FF" : p.kind === "cage" ? "#7CFF8A" : f.spec.level.gem);
    // the cage you're opening
    const cp = a.cageProgress();
    if (cp > 0) { c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 7; c.beginPath(); c.arc(this.w / 2, this.h / 2 + 40, 22, 0, Math.PI * 2); c.stroke(); c.strokeStyle = "#7CFF8A"; c.lineWidth = 5; c.beginPath(); c.arc(this.w / 2, this.h / 2 + 40, 22, -Math.PI / 2, -Math.PI / 2 + cp * Math.PI * 2); c.stroke(); }
    // pop-up numbers
    c.textAlign = "center";
    for (const p of this.pops) {
      if (!p.on) continue; p.t += 1 / 60; if (p.t > 1.1) { p.on = false; continue; }
      const q = this.proj(p.x, p.y + p.t * 1.2, p.z); if (!q.ok) continue;
      c.globalAlpha = Math.min(1, (1.1 - p.t) * 3); c.font = font(14); c.lineWidth = 4; c.strokeStyle = "rgba(0,0,0,.7)"; c.strokeText(p.text, q.x, q.y); c.fillStyle = p.color; c.fillText(p.text, q.x, q.y); c.globalAlpha = 1;
    }
    this.drawMap(c);
  }
  private drawMap(c: CanvasRenderingContext2D) {
    const f = this.floor, mc = this.world.mapCanvas; if (!mc) return;
    const small = this.w < 700 || this.h < 500, R = small ? 54 : 74, cx = this.w - R - (small ? 12 : 18), cy = (this.h > this.w ? 128 : small ? 66 : 70) + R, s = this.world.mapScale, zoom = (small ? 0.62 : 0.7);
    c.save();
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fillStyle = "rgba(10,8,18,.62)"; c.fill(); c.clip();
    c.translate(cx, cy); c.rotate(this.yaw); c.scale(zoom, zoom); c.translate(-(2 + this.px * s), -(2 + this.pz * s));
    c.drawImage(mc, 0, 0);
    // fog over the cells you haven't seen
    c.fillStyle = "rgba(10,8,18,.94)";
    const rc = Math.ceil(R / zoom / s / CELL) + 1, pcx = cellOf(this.px), pcz = cellOf(this.pz);
    for (let z = pcz - rc; z <= pcz + rc; z++) for (let x = pcx - rc; x <= pcx + rc; x++) {
      if (x < 0 || z < 0 || x >= f.w || z >= f.h) continue;
      if (!this.explored[z * f.w + x] && this.powers.radar <= 0) c.fillRect(2 + x * CELL * s - 0.5, 2 + z * CELL * s - 0.5, CELL * s + 1, CELL * s + 1);
    }
    const dot = (x: number, z: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(2 + x * s, 2 + z * s, r / zoom, 0, Math.PI * 2); c.fill(); };
    const a = this.act, seen = (x: number, z: number) => this.powers.radar > 0 || this.explored[clamp(cellOf(z), 0, f.h - 1) * f.w + clamp(cellOf(x), 0, f.w - 1)];
    for (const p of a.picks) {
      if (!p.on || !seen(p.x, p.z)) continue;
      if (p.kind === "fragment") dot(p.x, p.z, 4, f.spec.level.gem); else if (p.kind === "fuse") dot(p.x, p.z, 4, "#7AD8FF"); else if (p.kind === "cage") dot(p.x, p.z, 4.5, "#7CFF8A");
      else if (p.kind === "coin") dot(p.x, p.z, 1.6, "#FFD23A"); else if (p.kind === "checkpoint") dot(p.x, p.z, 3.5, "#3AFF8A"); else dot(p.x, p.z, 2.4, "#E8ECFF");
    }
    if (this.seenExit || a.exitOpen || this.powers.radar > 0) { c.fillStyle = a.exitOpen ? "#3AFF8A" : "#FF5A5A"; c.fillRect(2 + f.exit.x * s - 6, 2 + f.exit.z * s - 6, 12, 12); }
    if (this.powers.radar > 0) for (const e of a.ents) if (e.on) dot(e.x, e.z, 2.6, "#FF8A9A");
    const G = a.grin, hear = 12 + this.up("ears") * 1.6;
    if (G.on && (this.powers.radar > 0 || Math.hypot(G.x - this.px, G.z - this.pz) < hear)) { const pulse = 4.5 + Math.sin(this.real * 8) * 1.5; dot(G.x, G.z, pulse, a.hunting ? "#FF2A4A" : "#FF8A3A"); }
    c.restore();
    // you, always pointing up
    c.save(); c.translate(cx, cy);
    c.fillStyle = "#FFE14A"; c.strokeStyle = "rgba(0,0,0,.7)"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.strokeStyle = "rgba(255,240,200,.35)"; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
    c.font = "800 10px system-ui, sans-serif"; c.fillStyle = "rgba(255,240,200,.8)"; c.textAlign = "center"; c.fillText("N", cx + Math.sin(this.yaw) * (R - 9) * -1 * -1, cy - Math.cos(this.yaw) * (R - 9) + 3);
  }
  emitHud() {
    const info = MISSION_INFO[this.fp.kind], a = this.act, f = this.floor;
    const powers: Hud["powers"] = []; for (const id of POWERS) if (this.powers[id] > 0) powers.push({ id, left: this.powers[id], secs: POWER_SECS[id] });
    const G = a.grin, boss = this.fp.kind === "boss" && G.on && G.state !== "rise" && G.hp > 0 ? { name: this.fp.level.boss, hp: G.hp / G.max } : null;
    const got = this.fp.kind === "purge" ? a.kills : a.got;
    this.opts.onHud({
      stage: this.stage, label: stageLabel(this.stage), stageName: this.plan.name, level: this.fp.level.name, floor: this.floorI + 1, floors: this.plan.floors.length, floorName: this.fp.name,
      kind: this.fp.kind, title: info.title, color: info.color, goal: info.goal, got: Math.min(got, a.need), need: a.need, exitOpen: a.exitOpen, exitDist: Math.round(Math.hypot(f.exit.x - this.px, f.exit.z - this.pz)),
      hp: clamp(this.hp / this.maxHp, 0, 1), lives: this.lives, maxLives: MAX_LIVES, battery: this.battery / 100, stamina: this.stamina, sprinting: this.sprinting, coins: this.coins, powers,
      bomb: this.bombSel, bombN: this.bombN.get(this.bombSel) ?? 0, bombMax: this.bombCap, bombCharge: (this.bombT.get(this.bombSel) ?? 0) / bombOf(this.bombSel).recharge, bombKinds: this.bombKinds,
      gun: this.gun.name, gunColor: this.gun.color, boss, mode: this.mode, cine: !!this.cine, danger: a.danger, hunted: a.hunting && G.on, grinOn: G.on, remix: this.plan.remix,
      cage: a.cageProgress(), blackout: this.fp.kind === "blackout" && this.world.power < 0.5, time: this.secs,
    });
  }

  // ---------------------------------------------------------------- sound: placed around you, the hum of the lamps, your heartbeat
  snd(k: GrinSfx, x: number, _y: number, z: number, gain = 1, rate?: number) {
    const dx = x - this.px, dz = z - this.pz, d = Math.hypot(dx, dz); if (d > 40) return;
    const rel = Math.atan2(dx, dz) - Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    const pan = clamp(-Math.sin(rel), -0.9, 0.9);
    sfx(k, { pan, gain: gain * clamp(1.15 - d / 34, 0.12, 1), rate });
  }
  private hum: { o: OscillatorNode; o2: OscillatorNode; g: GainNode; f: BiquadFilterNode } | null = null;
  private sounds(dt: number) {
    const ac = audio.ensure(), out = audio.sfxOut, on = (this.mode === "play" || this.mode === "intro") && !audio.isMuted && this.running;
    if (!on || !ac || !out) { this.humOff(); return; }
    if (!this.hum) {
      try {
        const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
        o.type = "sawtooth"; o.frequency.value = 120; o2.type = "square"; o2.frequency.value = 240.6; f.type = "bandpass"; f.frequency.value = 480; f.Q.value = 2.2; g.gain.value = 0;
        o.connect(f); o2.connect(f); f.connect(g); g.connect(out); o.start(); o2.start(); this.hum = { o, o2, g, f };
      } catch { return; }
    }
    // the buzz of the nearest working lamp
    let near = 99; const W = this.world; for (let i = 0; i < W.nLamps; i++) { if (W.lampBase[i] <= 0) continue; const d = Math.hypot(W.lampX[i] - this.px, W.lampZ[i] - this.pz); if (d < near) near = d; }
    const lv = this.fp.level, hum = lv.id === "yellow" || lv.id === "office" || lv.id === "ward" ? 1 : 0.55;
    this.hum.g.gain.setTargetAtTime(0.012 * hum * clamp(1.4 - near / 7, 0, 1) * W.power, ac.currentTime, 0.2);
    // your heart races when he's close
    this.heartT -= dt;
    const dan = this.act.danger;
    if (dan > 0.35 && this.heartT <= 0 && this.mode === "play") { this.heartT = 1.05 - dan * 0.55; sfx("heartbeat", { gain: 0.4 + dan * 0.6 }); }
    this.humT -= dt;
  }
  private humOff() { if (!this.hum) return; const h = this.hum; this.hum = null; try { const ac = audio.ensure(); h.g.gain.setTargetAtTime(0, ac ? ac.currentTime : 0, 0.05); window.setTimeout(() => { try { h.o.stop(); h.o2.stop(); h.g.disconnect(); } catch { /* gone */ } }, 300); } catch { /* gone */ } }

  // ---------------------------------------------------------------- input from the page
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    const d = Math.min(2, window.devicePixelRatio || 1); this.overlay.width = Math.round(this.w * d); this.overlay.height = Math.round(this.h * d);
  }
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (this.mode === "attract") return;
    if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(k)) e.preventDefault();
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (down && !e.repeat) {
      if (k === "q" || k === "e" || k === "g") this.useBomb();
      else if (k === "x" || k === "Tab") this.cycleBomb();
      else if (k === "f") { this.flashOn = !this.flashOn; sfx("tap"); }
    }
  };

  dispose() {
    this.stop(); this.gov.dispose(); this.music.dispose();
    window.removeEventListener("resize", this.onResize); window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    this.act.dispose(); this.world.dispose();
    for (const s of [this.glow, this.sparks, this.puffs, this.chips, this.streaks, this.dust]) s.dispose();
    this.avatar.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); (this.av.torso.material as THREE.Material).dispose();
    this.vm.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); (this.vHands.material as THREE.Material).dispose();
    this.beam.geometry.dispose(); this.beamMat.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") { const w = window as unknown as Record<string, unknown>; delete w.__grin; }
  }
}
function smoothT(a: number, b: number, v: number) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
