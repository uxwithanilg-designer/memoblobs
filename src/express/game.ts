// Runaway Toy Express — the 3D run. Rivet runs along the roofs of a runaway toy train towards its locomotive while
// the country streams past: three lanes, swipe (or arrow keys) to switch, jump, slide; crates, striped barriers, open
// hatches, roof vents, hay, rolling barrels, bouncing toy cows, swinging crane crates, steam vents, wide gaps between
// the cars, and over the line signal gantries, water-tower spouts and tunnel beams. Coins, hearts, power-ups (magnet,
// shield, rocket boots, double coins, turbo), golden tickets. At the end of each leg he pulls the brake in the cab and
// rides a zip line to the next runaway train; the last leg is a showdown with one of the Clockwork Gang throwing
// barrels and dynamite until Rivet's lassos knock him off. The camera swings in for the start of every stage, the
// brakes, the zip lines, the bridges and the outlaws. Everything is drawn in the train's frame with instanced meshes
// recycled as the run goes on; nothing is allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { AHEAD, BEHIND, CAR_DECK, DECK, GRAVITY, HERO_H, HERO_W, JUMP_V, SLIDE_H, STEP_UP, laneX, type CarType } from "./const";
import { buildLeg, DEPTH, PASS, SPAN, type Coin, type Leg, type Ob, type ObKind, type Pick, type PickKind } from "./course";
import { stagePlan, SET_HINT, SET_NAME, type SetKind, type StagePlan } from "./stages";
import { World, type OverKind, type Zone } from "./world";
import { Fx } from "./fx";
import { carModel, deckGeo, rodGeo, wheelGeo } from "./art/train";
import { grainTex, grateTex, lowPoly, planksTex, puffTex, sparkTex, worldUV } from "./art/kit";
import { barrelGeo, barrierGeo, boomGeo, boulderGeo, coinGeo, cowGeo, crateGeo, dynamiteGeo, glowDiscGeo, hatchGeo, hayGeo, heartGeo, powerGeo, stackGeo, ticketGeo, ventGeo, type PowerKind } from "./art/props";
import { heroRig, outfitOf, outlawRig, poseHero, poseOutlaw, type Outlaw, type PoseState, type Rig } from "./art/hero";
import { regionOf } from "./regions";
import { sfx, type ExpressSfx } from "./sound";

export type Mode = "attract" | "intro" | "play" | "brake" | "zip" | "out";
export type PowerId = "magnet" | "shield" | "boots" | "double" | "turbo";
export const POWER_IDS: PowerId[] = ["magnet", "shield", "boots", "double", "turbo"];
export const POWER_BASE: Record<PowerId, number> = { magnet: 10, shield: 14, boots: 6, double: 14, turbo: 4.5 };
export const powerSecs = (id: PowerId, lv: number) => POWER_BASE[id] * (1 + lv * 0.2);

export interface Hud {
  stage: number; codename: string; leg: number; legs: number; legName: string; set: SetKind; prog: number; stageProg: number;
  lives: number; coins: number; tickets: number; powers: { id: PowerId; left: number; secs: number }[];
  boss: { name: string; hp: number; max: number } | null; mode: Mode; accent: string; remix: boolean;
}
export type GameEvent =
  | { k: "stage"; n: number; codename: string; legs: number; fresh: boolean; restart: boolean }
  | { k: "leg"; no: number; of: number; name: string; set: SetKind; hint: string; region: string }
  | { k: "legDone"; no: number; coins: number } | { k: "stageDone"; n: number; codename: string; coins: number }
  | { k: "hit"; what: string } | { k: "fall" } | { k: "out" } | { k: "pickup"; what: PickKind } | { k: "ticket"; got: number }
  | { k: "boss"; name: string; title: string } | { k: "bossHit"; left: number } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "zone"; text: string };

export interface GameOptions {
  stage: number; leg: number; lives: number; coins: number; outfit: string; upgrades: Record<PowerId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void;
  onCoins: (n: number) => void; onLives: (n: number) => void;
  /** a leg has started: come back here */
  onCheckpoint: (stage: number, leg: number, totals: { coins: number; tickets: number }) => void;
}

const START_LIVES = 3, MAX_LIVES = 5;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), pp = new THREE.Vector3(), ss = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), cc = new THREE.Color();
function compose(x: number, y: number, z: number, rx: number, ry: number, rz: number, s = 1, sy = s, sz = s) { qq.setFromEuler(ee.set(rx, ry, rz)); return m4.compose(pp.set(x, y, z), qq, ss.set(s, sy, sz)); }

/** instances with a free list */
class Kit {
  mesh: THREE.InstancedMesh; private free: number[] = []; private used: Uint8Array; private hi = -1; private cap: number;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, scene: THREE.Object3D, cast = true, recv = false, colors = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.castShadow = cast; this.mesh.receiveShadow = recv; this.mesh.frustumCulled = false;
    this.cap = cap; this.used = new Uint8Array(cap);
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); }
    if (colors) { for (let i = 0; i < cap; i++) this.mesh.setColorAt(i, cc.set(0xffffff)); }
    // only the slots up to the highest one in use are drawn (and shadowed), not the whole capacity
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  take(): number {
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
  tint(i: number, c: THREE.Color) { if (i < 0 || !this.mesh.instanceColor) return; this.mesh.setColorAt(i, c); this.mesh.instanceColor.needsUpdate = true; }
  reset() { this.free.length = 0; for (let i = this.cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); } this.used.fill(0); this.hi = -1; this.mesh.count = 0; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

interface Player { lane: number; x: number; y: number; vy: number; z: number; ground: boolean; slideT: number; air: number; invT: number; stumble: number; fallen: boolean; coyote: number; buffered: number; deck: number }
interface Boss { rig: Outlaw; z: number; x: number; hp: number; max: number; throwT: number; anim: number; hurt: number; down: number; ph: number; name: string }
interface Flying { kind: "barrel" | "dyn"; ob: Ob; vx: number; vy: number; vz: number; y: number; land: number; live: boolean }

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera;
  readonly world: World;
  private quality: Quality; private gov: FrameGovernor; private pr: number;
  private host: HTMLElement; opts: GameOptions;
  plan!: StagePlan; leg!: Leg; legI = 0; stage = 1;
  mode: Mode = "attract";
  private raf = 0; private last = 0; running = false; time = 0;
  // the run
  p: Player = { lane: 0, x: 0, y: DECK, vy: 0, z: 2, ground: true, slideT: 0, air: 0, invT: 0, stumble: 0, fallen: false, coyote: 0, buffered: 0, deck: DECK };
  odo = 0; trainV = 15; runV = 10.5; private speedK = 1;
  lives = START_LIVES; coins = 0; tickets = 0; private ticketsSaved = 0; private legCoins = 0; private stageCoins = 0;
  power: Record<PowerId, number> = { magnet: 0, shield: 0, boots: 0, double: 0, turbo: 0 };
  private bootsY = 0; private skyCoinT = 0;
  private pose: PoseState = { run: 0, phase: 0, air: 0, vy: 0, slide: 0, lean: 0, stumble: 0, cheer: 0, zip: 0, throwT: 0, idle: 1 };
  // train and things
  private carKits: Partial<Record<CarType, { paint: Kit; fixed: Kit; model: ReturnType<typeof carModel> }>> = {};
  private deck!: Record<"planks" | "grate" | "hay", Kit>; private wheels!: Kit; private rods!: Kit;
  private obKits: Partial<Record<ObKind, Kit>> = {};
  private coinKit!: Kit; private pickKits: Partial<Record<PickKind, Kit>> = {}; private glowKit!: Kit;
  private builtLo = 0; private builtHi = -1;
  private obLo = 0; private coinLo = 0;
  private overhead: { kind: OverKind; W: number; slot: number; hit: boolean; warned: boolean }[] = [];
  private flying: Flying[] = [];
  private boss: Boss | null = null; private lassoT = 0; private lassoLine: THREE.Mesh;
  private dynKit!: Kit; private boulders: { ob: Ob; y: number; vy: number; shadow: number }[] = []; private rockT = 6; private boltT = 8;
  private bolts: { ob: Ob; t: number }[] = [];
  // hero
  hero: Rig; private blob: THREE.Mesh; private shieldMesh: THREE.Mesh; private rope: THREE.Mesh;
  // camera
  private camPos = new THREE.Vector3(0, 7, -6); private camLook = new THREE.Vector3(0, 5, 6); private camY = DECK; private shake = 0; private fov = 62;
  private cine: { kind: "intro" | "brake" | "zip" | "boss" | "out"; t: number; dur: number } | null = null;
  private zip = { z0: 0, z1: 0, x0: 0, y0: 0, y1: 0, t: 0 };
  private brakeT = 0;
  readonly fx: Fx; readonly glow: Fx;
  private hudT = 0; private stepT = 0; private warnT = 0; private zoneSeen = "";
  private keys = new Set<string>();
  private touch: { id: number; x: number; y: number; t: number; done: boolean } | null = null;
  autopilot = false;
  private reduced: boolean;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality();
    this.reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    const shadows = shadowsFor(this.quality);
    this.renderer.shadowMap.enabled = shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = "ex-canvas";
    host.appendChild(this.renderer.domElement);
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1200);
    this.scene.fog = new THREE.Fog(0xe0c8b8, 60, 520);
    this.world = new World(this.scene, this.quality, shadows);
    const spark = sparkTex(), puff = puffTex();
    this.glow = new Fx(this.scene, spark, this.quality === "low" ? 220 : 420, true);
    this.fx = new Fx(this.scene, puff, this.quality === "low" ? 160 : 320, false);

    // ---- materials
    const grain = grainTex();
    const paintMat = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.62, metalness: 0.06 }), 0.45);
    const fixedMat = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, roughness: 0.55, metalness: 0.18 }), 0.45);
    const plankMat = worldUV(new THREE.MeshStandardMaterial({ map: planksTex(), roughness: 0.82, metalness: 0 }), 0.5);
    const hayMat = worldUV(new THREE.MeshStandardMaterial({ map: planksTex(), color: 0xf0d070, roughness: 0.9 }), 0.5);
    const grateMat = worldUV(new THREE.MeshStandardMaterial({ map: grateTex(), roughness: 0.5, metalness: 0.4 }), 0.42);
    const toyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
    const shinyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.55, emissive: 0x3a2400 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, map: spark, blending: THREE.AdditiveBlending });

    // the train, the obstacles and the pickups are drawn by the dozen: built with the low-detail round parts
    lowPoly(() => {
      // ---- the train
      const CAP: Record<CarType, number> = { box: 22, flat: 14, tank: 12, cattle: 12, gondola: 12, coach: 12, mail: 10, crane: 10, caboose: 3, tender: 3, loco: 3 };
      for (const t of Object.keys(CAP) as CarType[]) {
        const model = carModel(t);
        this.carKits[t] = { model, paint: new Kit(model.paint, paintMat, CAP[t], this.scene, true, true, true), fixed: new Kit(model.fixed, fixedMat, CAP[t], this.scene, true, true) };
      }
      const dg = deckGeo();
      this.deck = { planks: new Kit(dg, plankMat, 200, this.scene, false, true), grate: new Kit(dg.clone(), grateMat, 90, this.scene, false, true), hay: new Kit(dg.clone(), hayMat, 30, this.scene, false, true) };
      this.wheels = new Kit(wheelGeo(), fixedMat, 420, this.scene, false, false);
      this.rods = new Kit(rodGeo(), fixedMat, 8, this.scene, false, false);
      // ---- obstacles
      const OB: [ObKind, THREE.BufferGeometry, number][] = [["crate", crateGeo(), 70], ["stack", stackGeo(), 50], ["barLow", barrierGeo(3, 0.52, 0.32), 24], ["barHigh", barrierGeo(3, 1.22, 0.4), 24], ["hatch", hatchGeo(), 40], ["vent", ventGeo(), 30], ["hay", hayGeo(), 40], ["barrel", barrelGeo(), 26], ["cow", cowGeo(), 20], ["boom", boomGeo(), 10], ["steam", ventGeo(), 16], ["boulder", boulderGeo(regionOf("mesa")), 10]];
      for (const [k, g, cap] of OB) this.obKits[k] = new Kit(g, toyMat, cap, this.scene, true, false);
      this.dynKit = new Kit(dynamiteGeo(), toyMat, 12, this.scene, true, false);
      // ---- pickups
      this.coinKit = new Kit(coinGeo(), shinyMat, 260, this.scene, false, false);
      this.pickKits.heart = new Kit(heartGeo(), shinyMat, 6, this.scene, false);
      this.pickKits.ticket = new Kit(ticketGeo(), shinyMat, 4, this.scene, false);
      for (const k of ["magnet", "shield", "boots", "double", "turbo", "lasso"] as PowerKind[]) this.pickKits[k] = new Kit(powerGeo(k), shinyMat, 6, this.scene, false);
      this.glowKit = new Kit(glowDiscGeo(), glowMat, 30, this.scene, false);
    });

    // ---- Rivet
    this.hero = heroRig(outfitOf(opts.outfit));
    this.scene.add(this.hero.root);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
    this.blob.renderOrder = 2; this.scene.add(this.blob);
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x7ac8ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2, emissive: 0x1a4a8a, depthWrite: false }));
    this.shieldMesh.visible = false; this.scene.add(this.shieldMesh);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc8a060, roughness: 0.8 }));
    this.rope.visible = false; this.scene.add(this.rope);
    this.lassoLine = this.rope;
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins;

    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", this.onPointer); el.addEventListener("pointermove", this.onPointer); el.addEventListener("pointerup", this.onPointer); el.addEventListener("pointercancel", this.onPointer);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __express: Game }).__express = this;
  }

  // ---------------------------------------------------------------- loading a stage and a leg
  /** set up stage `n` at leg `leg`: "attract" shows the train idling for the menu; "intro" starts play with the camera swing */
  load(n: number, leg: number, mode: "attract" | "intro", restart = false) {
    this.stage = n; this.plan = stagePlan(n);
    this.legI = Math.max(0, Math.min(this.plan.legs.length - 1, leg));
    this.stageCoins = 0;
    this.setupLeg(mode);
    if (mode === "intro") {
      this.opts.onEvent({ k: "stage", n, codename: this.plan.codename, legs: this.plan.legs.length, fresh: this.legI === 0, restart });
      this.startCine("intro", 3.6);
      this.legEvent();
      sfx("whistle", { delay: 0.3 }); sfx("start");
    }
  }
  /** build this leg's train and reset the run onto its caboose */
  private setupLeg(mode: Mode) {
    const lp = this.plan.legs[this.legI];
    const ticketsHere = this.legI === 1 || this.legI === Math.floor(this.plan.legs.length / 2) || this.legI === this.plan.legs.length - 2 ? 1 : 0;
    this.leg = buildLeg(this.plan, lp, ticketsHere);
    const blend = this.plan.remix ? this.plan.legs.find((l) => l.region !== this.plan.region)?.region ?? null : null;
    this.world.setRegion(this.plan.region, blend);
    this.world.setTime(lp.time, lp.region, mode === "attract");
    this.world.reset();
    // clear the old train
    for (const k of Object.values(this.carKits)) { k!.paint.reset(); k!.fixed.reset(); }
    for (const k of Object.values(this.deck)) k.reset();
    this.wheels.reset(); this.rods.reset();
    for (const k of Object.values(this.obKits)) k!.reset();
    this.dynKit.reset(); this.coinKit.reset(); for (const k of Object.values(this.pickKits)) k!.reset(); this.glowKit.reset();
    this.builtLo = 0; this.builtHi = -1; this.obLo = 0; this.coinLo = 0;
    this.overhead = []; this.flying = []; this.boulders = []; this.bolts = [];
    this.fx.clear(); this.glow.clear();
    this.odo = 0;
    this.trainV = this.plan.train; this.runV = this.plan.run; this.speedK = 1;
    const p = this.p;
    p.lane = 1; p.x = laneX(1); p.y = DECK; p.vy = 0; p.z = 2.5; p.ground = true; p.slideT = 0; p.air = 0; p.invT = 0; p.stumble = 0; p.fallen = false; p.buffered = 0; p.deck = DECK;
    this.power = { magnet: 0, shield: 0, boots: 0, double: 0, turbo: 0 };
    this.bootsY = 0; this.legCoins = 0; this.rockT = 6; this.boltT = 8;
    // the boss on the showdown leg
    if (this.boss) { this.scene.remove(this.boss.rig.root); this.boss = null; }
    if (lp.set === "showdown") {
      const b = this.plan.boss;
      const rig = outlawRig(b.color, b.name === "Rustbucket Rex");
      this.scene.add(rig.root);
      this.boss = { rig, z: 40, x: 0, hp: b.hp, max: b.hp, throwT: 3, anim: 0, hurt: 0, down: 0, ph: 0, name: b.name };
    }
    this.zoneSeen = "";
    this.mode = mode;
    this.streamTrain();
    this.camY = DECK;
  }
  private legEvent() {
    const lp = this.plan.legs[this.legI];
    this.opts.onEvent({ k: "leg", no: lp.no, of: this.plan.legs.length, name: lp.name, set: lp.set, hint: SET_HINT[lp.set], region: regionOf(lp.region).name });
    this.opts.onCheckpoint(this.stage, this.legI, { coins: this.legCoins, tickets: this.tickets - this.ticketsSaved });
    this.ticketsSaved = this.tickets;
    if (lp.set === "showdown" && this.boss) { const b = this.plan.boss; setTimeout(() => this.opts.onEvent({ k: "boss", name: b.name, title: b.title }), 2600); }
  }
  /** start playing (from the menu) */
  play() { if (this.mode === "attract") { this.load(this.stage, this.legI, "intro"); } }
  setOutfit(id: string) {
    this.scene.remove(this.hero.root);
    for (const m of this.hero.meshes) m.geometry.dispose();
    this.hero.mat.dispose();
    this.hero = heroRig(outfitOf(id));
    this.scene.add(this.hero.root);
    this.opts.outfit = id;
  }

  // ---------------------------------------------------------------- the loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); }

  frame(dt: number) {
    this.time += dt;
    const m = this.mode;
    // the train never stops (except at the brake)
    const tv = m === "brake" ? this.trainV * Math.max(0, 1 - this.brakeT / 2.2) : this.trainV;
    this.odo += tv * dt;
    if (m === "play") this.run(dt);
    else if (m === "attract") { this.p.z += 0; this.pose.idle = 1; this.pose.run = 0; }
    this.streamTrain();
    this.updateObstacles(dt);
    this.updatePickups(dt);
    if (this.boss) this.updateBoss(dt);
    this.world.update(dt, this.time, this.odo + this.p.z, this.odo, this.zoneAt, this.camera, tv);
    this.cinematics(dt);
    this.updateHero(dt);
    this.updateCamera(dt);
    this.fx.update(dt); this.glow.update(dt);
    this.wheelsTurn();
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.12; this.pushHud(); }
  }

  // ---------------------------------------------------------------- the zone at a world position
  /** which course position Rivet will be at when he meets world position W */
  private courseOf(W: number) { const Wp = this.odo + this.p.z, v = this.runV * this.speedK; return this.p.z + ((W - Wp) * v) / (v + this.trainV); }
  zoneAt = (W: number): Zone => {
    const s = this.courseOf(W), L = this.leg.end, f = s / L, set = this.leg.plan.set;
    const z = ZONE;
    z.set = set;
    z.tunnel = set === "tunnel" && f > 0.1 && f < 0.88;
    z.bridge = set === "bridge" && f > 0.14 && f < 0.84;
    z.town = set === "town" && f > 0.08 && f < 0.92;
    z.yard = set === "yard";
    z.canyon = set === "canyon" || (set === "showdown" && this.plan.region === "mesa");
    z.stampede = set === "stampede";
    z.storm = set === "storm";
    return z;
  };

  // ---------------------------------------------------------------- streaming the train
  private streamTrain() {
    const cars = this.leg.cars, zp = this.p.z;
    while (this.builtHi + 1 < cars.length && cars[this.builtHi + 1].z0 < zp + AHEAD) this.buildCar(++this.builtHi);
    while (this.builtLo <= this.builtHi && cars[this.builtLo].z1 < zp - BEHIND) this.freeCar(this.builtLo++);
  }
  private buildCar(i: number) {
    const c = this.leg.cars[i], kit = this.carKits[c.type]!, mdl = kit.model;
    const cz = (c.z0 + c.z1) / 2;
    const reg = regionOf(this.leg.plan.region);
    const a = kit.paint.take(), b = kit.fixed.take();
    compose(0, 0, cz, 0, 0, 0);
    kit.paint.set(a, m4); kit.fixed.set(b, m4);
    kit.paint.tint(a, cc.set(reg.paint[c.tint % reg.paint.length]));
    c.slots = [a, b];
    for (const d of mdl.deck) {
      if (d.kind === "hidden") continue;
      const k = this.deck[d.kind], s = k.take();
      compose((d.x0 + d.x1) / 2, d.y, cz + (d.z0 + d.z1) / 2, 0, 0, 0, d.x1 - d.x0, 1, d.z1 - d.z0);
      k.set(s, m4); c.slots.push(s);
    }
    for (let w = 0; w < mdl.wheels.length; w++) { const s = this.wheels.take(); c.slots.push(s); }
    if (c.type === "loco") { c.slots.push(this.rods.take(), this.rods.take()); }
    c.built = true;
    this.wheelsFor(c);
  }
  private freeCar(i: number) {
    const c = this.leg.cars[i], kit = this.carKits[c.type]!, mdl = kit.model;
    if (!c.built) return;
    let k = 0;
    kit.paint.put(c.slots[k++]); kit.fixed.put(c.slots[k++]);
    for (const d of mdl.deck) { if (d.kind === "hidden") continue; this.deck[d.kind].put(c.slots[k++]); }
    for (let w = 0; w < mdl.wheels.length; w++) this.wheels.put(c.slots[k++]);
    if (c.type === "loco") { this.rods.put(c.slots[k++]); this.rods.put(c.slots[k++]); }
    c.built = false; c.slots = [];
  }
  private wheelsFor(c: Leg["cars"][number]) {
    const mdl = this.carKits[c.type]!.model, cz = (c.z0 + c.z1) / 2;
    let k = 2 + mdl.deck.filter((d) => d.kind !== "hidden").length;
    for (const w of mdl.wheels) { compose(w.x, w.r, cz + w.z, -this.odo / w.r, 0, 0, w.r, w.r, w.r); this.wheels.set(c.slots[k++], m4); }
    if (c.type === "loco") {
      const a = -this.odo / 0.95;
      for (const s of [-1, 1]) { compose(s * 1.82, 0.95 + Math.cos(a) * 0.35, cz - 0.4 + Math.sin(a) * 0.35, 0, 0, 0); this.rods.set(c.slots[k++], m4); }
    }
  }
  private wheelsTurn() {
    if (this.quality === "low" && Math.floor(this.time * 60) % 2) return;
    for (let i = this.builtLo; i <= this.builtHi; i++) { const c = this.leg.cars[i]; if (c.built) this.wheelsFor(c); }
  }

  // ---------------------------------------------------------------- the floor under Rivet
  /** the roof height at course z (gaps up to 1.6 m count as the car behind), or -99 over a real gap */
  groundAt(z: number) {
    const cars = this.leg.cars;
    let lo = Math.max(0, this.builtLo - 1), hi = Math.min(cars.length - 1, this.builtHi + 1);
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, c = cars[mid];
      if (z < c.z0) hi = mid - 1; else if (z > c.z1) lo = mid + 1; else return c.deck;
    }
    // in a gap: hi is the car behind
    const back = cars[hi], front = cars[hi + 1];
    if (back && front && front.z0 - back.z1 <= 1.6) return back.deck;
    return -99;
  }

  // ---------------------------------------------------------------- running
  private run(dt: number) {
    const p = this.p;
    if (this.autopilot) this.autoDrive();
    // keys held
    const v = this.runV * (this.power.turbo > 0 ? 1.7 : 1) * (p.stumble > 0 ? 0.75 : 1);
    this.speedK += ((this.power.turbo > 0 ? 1.7 : 1) - this.speedK) * Math.min(1, dt * 3);
    p.z += v * dt;
    // lanes
    const tx = laneX(p.lane);
    p.x += (tx - p.x) * Math.min(1, dt * 14);
    this.pose.lean += ((tx - p.x) * 0.9 - this.pose.lean) * Math.min(1, dt * 10);
    // jumping, falling, the floor
    const g = this.groundAt(p.z);
    p.deck = g > -50 ? g : p.deck;
    if (this.power.boots > 0) {
      this.bootsY += (6.4 - this.bootsY) * Math.min(1, dt * 3);
      p.y = (g > -50 ? g : DECK) + this.bootsY; p.vy = 0; p.ground = false; p.air = 1;
    } else {
      if (this.bootsY > 0) { this.bootsY = 0; p.vy = -2; p.ground = false; }
      if (!p.ground) { p.vy -= GRAVITY * dt * (p.slideT > 0 ? 2.2 : 1); p.y += p.vy * dt; }
      if (g > -50) {
        if (p.ground) {
          if (g < p.y - 0.05) { p.ground = false; p.vy = 0; p.coyote = 0.1; }
          else if (g > p.y) { if (g - p.y <= STEP_UP) p.y = g; }
          else p.y = g;
        } else if (p.vy <= 0 && p.y <= g && p.y > g - 0.7) { p.y = g; p.vy = 0; p.ground = true; this.landed(); }
        else if (p.vy <= 0 && p.y < g - 0.7 && p.y > g - STEP_UP - 0.7) { p.y = g; p.vy = 0; p.ground = true; this.landed(); }
      } else if (p.ground) { p.ground = false; p.vy = 0; p.coyote = 0.12; }
      if (p.ground && g > p.y + STEP_UP + 0.01) { this.hit("wall"); p.y = g; }
      if (!p.ground && p.y < p.deck - 2.4 && !p.fallen) this.fall();
    }
    p.coyote = Math.max(0, p.coyote - dt);
    if (p.buffered > 0) { p.buffered -= dt; if (p.ground || p.coyote > 0) { p.buffered = 0; this.jump(); } }
    p.slideT = Math.max(0, p.slideT - dt);
    p.invT = Math.max(0, p.invT - dt); p.stumble = Math.max(0, p.stumble - dt);
    p.air += ((p.ground ? 0 : 1) - p.air) * Math.min(1, dt * 12);
    // powers run down
    for (const id of ["magnet", "shield", "boots", "double", "turbo"] as PowerId[]) if (this.power[id] > 0) { this.power[id] = Math.max(0, this.power[id] - dt); if (this.power[id] === 0) this.powerOff(id); }
    // footsteps
    if (p.ground && p.slideT <= 0) { this.stepT -= dt * v; if (this.stepT <= 0) { this.stepT = 2.4; const c = this.carAt(p.z); sfx(c === "tank" || c === "crane" ? "step_iron" : "step", { rate: 0.9 + Math.random() * 0.2, pan: -p.x * 0.1 }); } }
    // set-piece moments: tell the player once
    const z = this.zoneAt(this.odo + p.z + 140);
    const key = z.tunnel ? "tunnel" : z.bridge ? "bridge" : "";
    if (key && key !== this.zoneSeen) { this.zoneSeen = key; this.opts.onEvent({ k: "zone", text: key === "tunnel" ? "Into the tunnel!" : "High trestle — mind the gaps!" }); if (key === "tunnel") sfx("whistle", { gain: 0.6 }); }
    if (!key && this.zoneSeen && !this.zoneAt(this.odo + p.z).tunnel && !this.zoneAt(this.odo + p.z).bridge) this.zoneSeen = "";
    // canyons drop boulders, storms throw lightning (both warned)
    const zz = this.zoneAt(this.odo + p.z);
    if (zz.canyon && this.leg.plan.set === "canyon") { this.rockT -= dt; if (this.rockT <= 0) { this.rockT = 4.2 - this.plan.d * 1.8 + Math.random() * 2; this.dropBoulder(); } }
    if (zz.storm) { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = 4.5 - this.plan.d * 2 + Math.random() * 2.5; this.strike(); } }
    // the end of the train
    if (p.z >= this.leg.end && p.ground) this.toBrake();
    // overhead things over the line: drop them into the scenery when they come near
    for (const o of this.leg.overhead) {
      if (o.done || o.s - p.z > 160) continue;
      o.done = true;
      const W = o.s + this.odo + (this.trainV * (o.s - p.z)) / Math.max(1, v);
      this.overhead.push({ kind: o.kind, W, slot: this.world.addOver(o.kind, W), hit: false, warned: false });
    }
    // sky coins for the rocket boots
    if (this.power.boots > 0) { this.skyCoinT -= dt * v; if (this.skyCoinT <= 0) { this.skyCoinT = 2.2; this.skyCoin(); } }
    this.collide();
  }
  private carAt(z: number): CarType | null { for (let i = this.builtLo; i <= this.builtHi; i++) { const c = this.leg.cars[i]; if (z >= c.z0 && z <= c.z1) return c.type; } return null; }
  private landed() {
    sfx("land", { gain: 0.5, pan: -this.p.x * 0.1 });
    for (let k = 0; k < 6; k++) this.fx.spawn(this.p.x + (Math.random() - 0.5) * 0.6, this.p.y + 0.05, this.p.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 2, 0.6 + Math.random(), -2 - Math.random() * 2, 0.6, 0.6, 0xd8c0a0, 0, 1.5, 2);
    if (this.p.slideT > 0) sfx("slide");
  }

  // ---------------------------------------------------------------- input
  /** -1 left, 1 right */
  steer(dir: number) {
    if (this.mode !== "play") return;
    const p = this.p, n = Math.max(-1, Math.min(1, p.lane + dir));
    if (n === p.lane) { this.shake = Math.max(this.shake, 0.12); return; }
    // a wall beside you: bump back
    const blocker = this.blockedSide(n);
    if (blocker) { this.shake = Math.max(this.shake, 0.2); sfx("hit", { gain: 0.35 }); if (blocker === "hard") this.hit("side"); return; }
    p.lane = n; sfx("swish", { pan: -dir * 0.4, rate: 0.95 + Math.random() * 0.1 });
  }
  private blockedSide(lane: number): "" | "soft" | "hard" {
    const p = this.p, x = laneX(lane);
    for (const o of this.leg.obs) {
      if (o.dead || o.world) continue;
      if (Math.abs(o.z - p.z) > (DEPTH[o.kind] ?? 1) / 2 + 0.2) continue;
      if (PASS[o.kind] !== "dodge" || o.kind === "bolt" || o.kind === "dyn") continue;
      if (Math.abs(o.x - x) < 0.8) { const [y0, y1] = SPAN[o.kind]; const fy = p.y - o.deck; if (fy < y1 && fy + HERO_H > y0) return "soft"; }
    }
    return "";
  }
  jumpPress() {
    if (this.mode !== "play") return;
    const p = this.p;
    if (this.power.boots > 0) return;
    if (p.ground || p.coyote > 0) this.jump(); else p.buffered = 0.16;
  }
  private jump() {
    const p = this.p;
    p.vy = JUMP_V; p.ground = false; p.coyote = 0; p.slideT = 0;
    sfx("jump", { rate: 0.95 + Math.random() * 0.1 });
    for (let k = 0; k < 4; k++) this.fx.spawn(p.x, p.y + 0.05, p.z, (Math.random() - 0.5) * 1.5, 0.4, -1.5, 0.5, 0.5, 0xd8c0a0, 0, 1.2, 2);
  }
  slidePress() {
    if (this.mode !== "play") return;
    const p = this.p;
    if (this.power.boots > 0) return;
    if (!p.ground) p.vy = Math.min(p.vy, -14);
    if (p.slideT <= 0) sfx("slide");
    p.slideT = 0.72; p.buffered = 0;
  }
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown";
    const c = e.code;
    if (down && !this.keys.has(c)) {
      if (c === "ArrowLeft" || c === "KeyA") this.steer(-1);
      if (c === "ArrowRight" || c === "KeyD") this.steer(1);
      if (c === "ArrowUp" || c === "KeyW" || c === "Space") this.jumpPress();
      if (c === "ArrowDown" || c === "KeyS") this.slidePress();
    }
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(c) && this.mode === "play") e.preventDefault();
    if (down) this.keys.add(c); else this.keys.delete(c);
  };
  private onPointer = (e: PointerEvent) => {
    if (e.type === "pointerdown") { this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), done: false }; return; }
    const t = this.touch;
    if (!t || t.id !== e.pointerId) return;
    if (e.type === "pointermove" && !t.done) {
      const dx = e.clientX - t.x, dy = e.clientY - t.y, d = Math.hypot(dx, dy);
      if (d > 26) { t.done = true; this.swipe(dx, dy); }
    }
    if (e.type === "pointerup" || e.type === "pointercancel") {
      if (!t.done && e.type === "pointerup") { const dx = e.clientX - t.x, dy = e.clientY - t.y; if (Math.hypot(dx, dy) > 14) this.swipe(dx, dy); else if (performance.now() - t.t < 260) this.jumpPress(); }
      this.touch = null;
    }
  };
  swipe(dx: number, dy: number) {
    if (Math.abs(dx) > Math.abs(dy)) this.steer(dx > 0 ? 1 : -1);
    else if (dy < 0) this.jumpPress(); else this.slidePress();
  }

  // ---------------------------------------------------------------- obstacles
  private updateObstacles(dt: number) {
    const zp = this.p.z, obs = this.leg.obs;
    while (this.obLo < obs.length && obs[this.obLo].z < zp - BEHIND) { const o = obs[this.obLo]; this.freeOb(o); this.obLo++; }
    for (let i = this.obLo; i < obs.length; i++) {
      const o = obs[i];
      if (o.z > zp + AHEAD) break;
      if (o.dead) { if (o.slot >= 0) this.freeOb(o); continue; }
      if (o.slot < 0 && o.kind !== "cupola" && o.kind !== "bolt") { const kit = this.obKits[o.kind]; if (kit) o.slot = kit.take(); }
      const kit = this.obKits[o.kind];
      switch (o.kind) {
        case "barrel": {
          // rolls towards Rivet once he's near
          if (o.z - zp < 34 && this.mode === "play") { o.on = true; o.z -= (4 + this.plan.d * 2) * dt; o.t += dt * 6; }
          if (kit) kit.set(o.slot, compose(o.x, o.deck, o.z, o.t, 0, 0));
          break;
        }
        case "cow": {
          o.t += dt;
          const k = (Math.sin(o.t * (1.2 + this.plan.d * 0.6)) + 1) / 2, x = laneX(o.lane) + (laneX(o.l2) - laneX(o.lane)) * k;
          o.x = x;
          if (kit) kit.set(o.slot, compose(x, o.deck + Math.abs(Math.sin(o.t * 7)) * 0.35, o.z, 0, Math.PI + Math.sin(o.t * 3) * 0.3, Math.sin(o.t * 7) * 0.08));
          if (Math.sin(o.t * 0.9) > 0.995 && Math.abs(o.z - zp) < 25) sfx("cow", { pan: -x * 0.2, rate: 0.9 + Math.random() * 0.3 });
          break;
        }
        case "boom": {
          o.t += dt * (0.7 + this.plan.d * 0.5);
          const a = Math.sin(o.t) * 1.1;
          // the crate hangs 4.6 m out from the mast at x = 2.6
          o.x = 2.6 - 4.6 * Math.cos(a);
          if (kit) kit.set(o.slot, compose(2.6, o.deck + 3.65, o.z, 0, a, 0));
          break;
        }
        case "steam": {
          o.t += dt;
          const ph = o.t % 3.2; o.on = ph > 1.9;
          if (kit) kit.set(o.slot, compose(o.x, o.deck - 0.25, o.z, 0, 0, 0, 0.8));
          if (o.on && Math.abs(o.z - zp) < 60) { if (Math.random() < 0.7) this.fx.spawn(o.x + (Math.random() - 0.5) * 0.3, o.deck + 0.4, o.z, (Math.random() - 0.5) * 0.5, 4.5 + Math.random() * 2, 0, 0.55, 0.45, 0xe8e8ec, -1, 1.3, 1.2, 0.55); if (ph < 1.95) sfx("steam", { gain: 0.4, pan: -o.x * 0.2 }); }
          else if (ph > 1.4 && Math.random() < 0.3) this.fx.spawn(o.x, o.deck + 0.4, o.z, 0, 1, 0, 0.4, 0.35, 0xf2f2f2, 0, 1, 1);
          break;
        }
        case "hatch": if (kit) kit.set(o.slot, compose(o.x, o.deck + 0.002, o.z, 0, 0, 0)); break;
        case "barLow": case "barHigh": if (kit) kit.set(o.slot, compose(0, o.deck, o.z, 0, 0, 0)); break;
        case "cupola": break;
        default: if (kit && o.slot >= 0 && !o.on) { kit.set(o.slot, compose(o.x, o.deck, o.z, 0, (i % 7) * 0.05 - 0.15, 0)); o.on = true; }
      }
    }
    // rolling barrels move back past other things: keep the list in order
    for (let i = this.obLo + 1; i < obs.length && obs[i - 1].z < zp + AHEAD; i++) if (obs[i].z < obs[i - 1].z) { let j = i; while (j > this.obLo && obs[j].z < obs[j - 1].z) { const t2 = obs[j]; obs[j] = obs[j - 1]; obs[j - 1] = t2; j--; } }
    // the overhead things: move with the world, warn, hit
    const Wp = this.odo + zp;
    for (let i = this.overhead.length - 1; i >= 0; i--) {
      const h = this.overhead[i];
      const d = h.W - Wp;
      if (!h.warned && d < 90 && this.mode === "play") { h.warned = true; this.opts.onEvent({ k: "warn", text: h.kind === "gantry" ? "Signal ahead — slide!" : h.kind === "spout" ? "Water spout — slide!" : "Low beam — slide!" }); sfx("warn", { gain: 0.6 }); }
      if (d < -40) { this.world.hideOver(h.kind, h.slot); this.overhead.splice(i, 1); }
    }
    // dynamite and barrels thrown by the outlaw, boulders, lightning
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      if (!f.live) { this.flying.splice(i, 1); continue; }
      if (f.y > 0) {
        f.vy -= GRAVITY * 0.7 * dt; f.y += f.vy * dt; f.ob.z += f.vz * dt;
        if (f.y <= 0) { f.y = 0; f.vy = 0; if (f.kind === "barrel") f.ob.on = true; sfx(f.kind === "dyn" ? "fuse" : "barrel", { gain: 0.6, pan: -f.ob.x * 0.2 }); }
      }
      if (f.kind === "dyn") {
        f.ob.t -= dt;
        if (f.y <= 0 && Math.random() < 0.6) this.glow.spawn(f.ob.x + 0.4, f.ob.deck + 0.25, f.ob.z, (Math.random() - 0.5), 1.5, 0, 0.25, 0.18, 0xffc040, 2);
        this.dynKit.set(f.ob.slot, compose(f.ob.x, f.ob.deck + f.y, f.ob.z, 0, f.ob.t, 0));
        if (f.ob.t <= 0 && !f.ob.dead) { f.ob.on = true; this.explode(f.ob); f.ob.dead = true; this.dynKit.put(f.ob.slot); f.live = false; }
      }
    }
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      if (b.y > 0) { b.vy -= GRAVITY * dt; b.y = Math.max(0, b.y + b.vy * dt); if (b.y === 0) { sfx("rock", { pan: -b.ob.x * 0.2 }); this.shake = Math.max(this.shake, 0.35); this.fx.burst(b.ob.x, b.ob.deck + 0.3, b.ob.z, 10, 3, 0.8, 1.0, 0xc8a080, 3, 1); } }
      else b.ob.t += dt;
      const kit = this.obKits.boulder!;
      kit.set(b.ob.slot, compose(b.ob.x, b.ob.deck + b.y + 0.55, b.ob.z, b.ob.t * 2, 0, 0));
      if (b.ob.z < zp - 20 || b.ob.dead) { kit.put(b.ob.slot); b.ob.dead = true; this.boulders.splice(i, 1); }
      else if (b.y > 0.5 && Math.random() < 0.5) this.fx.spawn(b.ob.x + (Math.random() - 0.5) * 1.2, b.ob.deck + 0.05, b.ob.z, 0, 0, 0, 0.15, 0.9 * (1 - b.y / 30), 0x000000, 0, 0, 0);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t -= dt;
      if (b.t > 0) { if (Math.random() < 0.7) this.glow.spawn(b.ob.x + (Math.random() - 0.5) * 1.2, b.ob.deck + 0.08, b.ob.z + (Math.random() - 0.5) * 2, 0, 0.3, 0, 0.3, 0.55, 0x9ad8ff, 0); }
      else if (!b.ob.on) { b.ob.on = true; this.world.flashLightning(); sfx("thunder"); this.shake = Math.max(this.shake, 0.4); for (let k = 0; k < 12; k++) this.glow.spawn(b.ob.x + (Math.random() - 0.5) * 0.3, b.ob.deck + k * 0.6, b.ob.z, (Math.random() - 0.5) * 2, 0, 0, 0.25, 0.9, 0xcfe8ff, 0); }
      if (b.t < -0.3) { b.ob.dead = true; this.bolts.splice(i, 1); }
    }
  }
  private freeOb(o: Ob) { const kit = this.obKits[o.kind]; if (kit && o.slot >= 0) kit.put(o.slot); o.slot = -1; }
  private dropBoulder() {
    const p = this.p, lane = Math.random() < 0.5 ? p.lane : [-1, 0, 1][Math.floor(Math.random() * 3)];
    const z = p.z + 26 + Math.random() * 10, deck = this.groundAt(z);
    if (deck < 0 || this.obNear(z, 4)) return;
    const ob: Ob = { kind: "boulder", lane, l2: lane, span: 1, x: laneX(lane), z, deck, world: false, slot: this.obKits.boulder!.take(), t: 0, dead: false, hit: false, on: true };
    if (ob.slot < 0) return;
    this.leg.obs.push(ob); this.sortObs();
    this.boulders.push({ ob, y: 26, vy: 0, shadow: 0 });
    this.opts.onEvent({ k: "warn", text: "Falling rock!" });
  }
  private strike() {
    const p = this.p, lane = Math.random() < 0.6 ? p.lane : [-1, 0, 1][Math.floor(Math.random() * 3)];
    const z = p.z + 16 + Math.random() * 8, deck = this.groundAt(z);
    if (deck < 0 || this.obNear(z, 3)) return;
    const ob: Ob = { kind: "bolt", lane, l2: lane, span: 1, x: laneX(lane), z, deck, world: false, slot: -1, t: 0, dead: false, hit: false, on: false };
    this.leg.obs.push(ob); this.sortObs();
    this.bolts.push({ ob, t: 1.15 - this.plan.d * 0.25 });
  }
  private obNear(z: number, r: number) { for (let i = this.obLo; i < this.leg.obs.length; i++) { const o = this.leg.obs[i]; if (o.z > z + r) break; if (!o.dead && Math.abs(o.z - z) < r) return true; } return false; }
  private sortObs() {
    // keep the list in order of z (only the part not yet passed moves)
    const obs = this.leg.obs;
    for (let i = obs.length - 1; i > this.obLo && obs[i].z < obs[i - 1].z; i--) { const t = obs[i]; obs[i] = obs[i - 1]; obs[i - 1] = t; }
  }
  private explode(o: Ob) {
    sfx("boom", { pan: -o.x * 0.2 }); this.shake = Math.max(this.shake, 0.6);
    this.glow.burst(o.x, o.deck + 0.4, o.z, 18, 6, 0.5, 1.0, 0xffb040, 4, 2);
    this.fx.burst(o.x, o.deck + 0.6, o.z, 10, 2.5, 1.3, 1.6, 0x8a8078, -0.5, 1);
    const p = this.p;
    if (this.mode === "play" && Math.abs(p.x - o.x) < 1.1 && Math.abs(p.z - o.z) < 1.8 && p.y - o.deck < 1.4) this.hit("boom");
  }

  // ---------------------------------------------------------------- collisions
  private collide() {
    const p = this.p, obs = this.leg.obs;
    const h = p.slideT > 0 ? SLIDE_H : HERO_H;
    const immune = this.power.turbo > 0 || this.power.boots > 0;
    for (let i = this.obLo; i < obs.length; i++) {
      const o = obs[i];
      if (o.z - p.z > 3) break;
      if (o.dead || o.hit) continue;
      const depth = (DEPTH[o.kind] ?? 1) / 2;
      if (Math.abs(o.z - p.z) > depth + 0.25) continue;
      const half = o.kind === "barLow" || o.kind === "barHigh" ? 2.4 : o.kind === "boom" ? 0.62 : 0.55;
      if (Math.abs(o.x - p.x) > half + HERO_W) continue;
      const [y0, y1] = SPAN[o.kind];
      const fy = p.y - o.deck;
      if (o.kind === "hatch") { if (p.ground && fy < 0.1) { o.hit = true; this.hit("hatch"); } continue; }
      if (o.kind === "steam" && !o.on) continue;
      if (o.kind === "bolt" && !(o.on && this.bolts.some((b) => b.ob === o && b.t <= 0))) continue;
      if (o.kind === "dyn") continue;
      if (fy >= y1 || fy + h <= y0) continue;
      o.hit = true;
      if (immune) { this.smash(o); continue; }
      this.hit(o.kind);
      if (o.kind !== "bolt" && o.kind !== "steam" && o.kind !== "cupola") this.smash(o);
    }
    // overhead hazards
    const Wp = this.odo + p.z;
    for (const hz of this.overhead) {
      if (hz.hit || Math.abs(hz.W - Wp) > 0.5) continue;
      const span = SPAN[hz.kind], fy = p.y - p.deck;
      if (fy >= span[1] || fy + h <= span[0]) continue;
      hz.hit = true;
      if (immune && this.power.boots <= 0) continue;
      if (this.power.boots > 0) continue;
      this.hit(hz.kind);
    }
  }
  private smash(o: Ob) {
    o.dead = true;
    const kit = this.obKits[o.kind];
    if (kit && o.slot >= 0) { kit.put(o.slot); o.slot = -1; }
    if (o.kind === "boulder") return;
    const col = o.kind === "cow" ? 0xf8f8f2 : o.kind === "hay" ? 0xe8c860 : o.kind === "barrel" ? 0xb8743e : 0xb8743e;
    for (let k = 0; k < 12; k++) this.fx.spawn(o.x + (Math.random() - 0.5) * 0.8, o.deck + 0.5 + Math.random() * 0.6, o.z, (Math.random() - 0.5) * 6, 3 + Math.random() * 4, 2 + Math.random() * 4, 0.9, 0.35, col, 12, 0, 0.5);
    this.glow.burst(o.x, o.deck + 0.8, o.z, 8, 4, 0.4, 0.5, 0xffe08a, 0, 1);
    sfx(o.kind === "cow" ? "cow" : "smash", { pan: -o.x * 0.2 });
  }
  private hit(what: string) {
    const p = this.p;
    if (p.invT > 0 || this.mode !== "play") return;
    if (this.power.shield > 0) {
      this.power.shield = 0; this.powerOff("shield"); p.invT = 1.2;
      sfx("shield_pop"); this.glow.burst(p.x, p.y + 0.9, p.z, 20, 5, 0.5, 0.6, 0x7ac8ff, 0, 1);
      return;
    }
    this.lives--; this.opts.onLives(Math.max(0, this.lives));
    p.invT = 1.8; p.stumble = 0.6; this.shake = Math.max(this.shake, 0.5);
    sfx("hit"); sfx("life", { delay: 0.15 });
    this.glow.burst(p.x, p.y + 1.2, p.z, 10, 3, 0.6, 0.5, 0xffe060, 0, 1);
    this.opts.onEvent({ k: "hit", what });
    if (this.lives <= 0) this.outOfLives();
  }
  private fall() {
    const p = this.p;
    p.fallen = true;
    sfx("fall");
    this.opts.onEvent({ k: "fall" });
    // back onto the next car after a beat
    setTimeout(() => {
      if (this.mode !== "play") return;
      const cars = this.leg.cars;
      const next = cars.find((c) => c.z0 > p.z - 0.5) ?? cars[cars.length - 3];
      p.z = next.z0 + 1.5; p.y = next.deck + 2; p.vy = 0; p.ground = false; p.fallen = false;
      this.clearNear(p.z, 18);
      this.lives--; this.opts.onLives(Math.max(0, this.lives)); p.invT = 2;
      sfx("life");
      if (this.lives <= 0) this.outOfLives();
    }, 650);
  }
  private clearNear(z: number, r: number) { for (const o of this.leg.obs) if (!o.dead && o.z > z - 2 && o.z < z + r) { o.dead = true; this.freeOb(o); } for (const h of this.overhead) if (Math.abs(h.W - (this.odo + z)) < r * 2) h.hit = true; }
  private outOfLives() {
    this.mode = "out";
    sfx("fail");
    this.opts.onEvent({ k: "out" });
    this.startCine("out", 2.4);
    setTimeout(() => { this.lives = START_LIVES; this.opts.onLives(this.lives); this.restartLeg(); }, 2400);
  }
  /** start this leg again (menu: Restart, or out of lives) */
  restartLeg() {
    this.setupLeg("play");
    this.mode = "play";
    this.startCine("intro", 2.4);
    this.opts.onEvent({ k: "stage", n: this.stage, codename: this.plan.codename, legs: this.plan.legs.length, fresh: false, restart: true });
    this.legEvent();
  }

  // ---------------------------------------------------------------- pickups and coins
  private updatePickups(dt: number) {
    const p = this.p, coins = this.leg.coins, t = this.time;
    const magnet = this.power.magnet > 0;
    while (this.coinLo < coins.length && coins[this.coinLo].z < p.z - 12) { const c = coins[this.coinLo]; if (c.slot >= 0) { this.coinKit.put(c.slot); c.slot = -1; } this.coinLo++; }
    const spin = t * 3.4;
    const hy = p.y + 0.8;
    for (let i = this.coinLo; i < coins.length; i++) {
      const c = coins[i];
      if (c.z > p.z + 120) break;
      if (c.got) continue;
      if (c.slot < 0) { c.slot = this.coinKit.take(); c.mx = c.x; c.my = c.y; c.mz = c.z; if (c.slot < 0) continue; }
      // the magnet pulls coins in
      const dz = c.mz - p.z;
      if (magnet && dz < 9 && dz > -2) { const k = Math.min(1, dt * 9); c.mx += (p.x - c.mx) * k; c.my += (hy - c.my) * k; c.mz += (p.z + 0.4 - c.mz) * k; }
      if (Math.abs(c.mz - p.z) < 0.75 && Math.abs(c.mx - p.x) < 0.7 && Math.abs(c.my - hy) < 1.1 && this.mode === "play" && !p.fallen) { this.takeCoin(c); continue; }
      this.coinKit.set(c.slot, compose(c.mx, c.my + Math.sin(t * 3 + c.z) * 0.06, c.mz, 0, spin + c.z * 0.4, 0));
    }
    // power-ups, hearts, tickets, lassos
    for (const pk of this.leg.picks) {
      if (pk.got || pk.z < p.z - 10 || pk.z > p.z + 120) { if (pk.slot >= 0 && (pk.got || pk.z < p.z - 10)) { this.pickKits[pk.kind]!.put(pk.slot); pk.slot = -1; } continue; }
      if (pk.slot < 0) { pk.slot = this.pickKits[pk.kind]!.take(); if (pk.slot < 0) continue; }
      const bob = Math.sin(t * 2.4 + pk.z) * 0.12;
      this.pickKits[pk.kind]!.set(pk.slot, compose(pk.x, pk.y + bob + 0.2, pk.z, 0, t * 2.2, 0, pk.kind === "heart" ? 1.2 : 1.35));
      if (Math.random() < 0.25) this.glow.spawn(pk.x + (Math.random() - 0.5) * 0.8, pk.y + 0.2 + (Math.random() - 0.5) * 0.8, pk.z, 0, 0.5, 0, 0.5, 0.25, pk.kind === "heart" ? 0xff5a7a : pk.kind === "ticket" ? 0xffd84a : 0x9ae8ff, 0);
      if (this.mode === "play" && Math.abs(pk.z - p.z) < 0.9 && Math.abs(pk.x - p.x) < 0.8 && Math.abs(pk.y + 0.2 - (p.y + 0.9)) < 1.4) this.take(pk);
    }
  }
  private takeCoin(c: Coin) {
    c.got = true; if (c.slot >= 0) { this.coinKit.put(c.slot); c.slot = -1; }
    const v = this.power.double > 0 ? 2 : 1;
    this.coins += v; this.legCoins += v; this.stageCoins += v;
    this.opts.onCoins(this.coins);
    sfx("coin", { rate: 1 + ((this.legCoins % 8) * 0.04), pan: -c.mx * 0.15 });
    for (let k = 0; k < 3; k++) this.glow.spawn(c.mx, c.my, c.mz, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, 1 + Math.random(), 0.35, 0.35, 0xffe060, 2);
  }
  private take(pk: Pick) {
    pk.got = true; if (pk.slot >= 0) { this.pickKits[pk.kind]!.put(pk.slot); pk.slot = -1; }
    const p = this.p;
    this.glow.burst(pk.x, pk.y + 0.3, pk.z, 16, 4, 0.6, 0.5, pk.kind === "heart" ? 0xff5a7a : 0xffe08a, 0, 1);
    switch (pk.kind) {
      case "heart": if (this.lives < MAX_LIVES) { this.lives++; this.opts.onLives(this.lives); } else { this.coins += 50; this.opts.onCoins(this.coins); } sfx("heart"); break;
      case "ticket": this.tickets++; this.coins += 100; this.opts.onCoins(this.coins); sfx("ticket"); this.opts.onEvent({ k: "ticket", got: this.tickets }); return;
      case "lasso": this.throwLasso(); break;
      default: {
        const id = pk.kind as PowerId;
        this.power[id] = powerSecs(id, this.opts.upgrades[id] ?? 0);
        sfx(id === "magnet" ? "magnet" : id === "shield" ? "shield" : id === "boots" ? "boots" : id === "turbo" ? "turbo" : "double");
        sfx("power", { delay: 0.05 });
        if (id === "shield") this.shieldMesh.visible = true;
        if (id === "boots") { this.skyCoinT = 0; p.slideT = 0; }
      }
    }
    this.opts.onEvent({ k: "pickup", what: pk.kind });
  }
  private powerOff(id: PowerId) { if (id === "shield") this.shieldMesh.visible = false; }
  private skyCoin() {
    // a coin trail in the sky ahead while the boots fly
    const p = this.p, z = p.z + 26;
    const c: Coin = { x: laneX(p.lane), y: this.groundAt(z) > 0 ? this.groundAt(z) + 7.2 : DECK + 7.2, z, got: false, slot: -1, mx: 0, my: 0, mz: 0 };
    const coins = this.leg.coins;
    let i = coins.length; while (i > this.coinLo && coins[i - 1].z > z) i--;
    coins.splice(i, 0, c);
  }

  // ---------------------------------------------------------------- the outlaw
  private updateBoss(dt: number) {
    const b = this.boss!, p = this.p, rig = b.rig;
    b.ph += dt * 11; b.anim = Math.max(0, b.anim - dt); b.hurt = Math.max(0, b.hurt - dt * 1.6);
    if (b.down > 0) {
      // knocked off the train: tumble away
      b.down += dt;
      rig.root.position.set(b.x + b.down * 5, DECK + 1 + b.down * 4 - b.down * b.down * 6, b.z + b.down * 3);
      rig.root.rotation.set(b.down * 5, b.down * 3, b.down * 2);
      if (b.down > 2.5) { this.scene.remove(rig.root); this.boss = null; }
      return;
    }
    // runs ahead, staying 22–34 m in front, weaving between the lanes
    const want = p.z + 26 + Math.sin(this.time * 0.4) * 6;
    b.z += (want - b.z) * Math.min(1, dt * 0.8);
    b.x = laneX(Math.round(Math.sin(this.time * 0.6) * 1.2));
    const deck = this.groundAt(b.z);
    rig.root.position.set(rig.root.position.x + (b.x - rig.root.position.x) * Math.min(1, dt * 4), (deck > 0 ? deck : DECK), b.z);
    rig.root.rotation.set(0, 0, 0);
    poseOutlaw(rig, b.ph, b.anim > 0 ? Math.sin((1 - b.anim / 0.6) * Math.PI) : 0, b.hurt, this.time);
    if (this.mode !== "play" || b.hurt > 0.3) return;
    b.throwT -= dt;
    if (b.throwT <= 0) {
      b.throwT = (3.3 - this.plan.d * 1.0) * (0.85 + Math.random() * 0.45);
      b.anim = 0.6;
      const lane = Math.random() < 0.55 ? p.lane : [-1, 0, 1][Math.floor(Math.random() * 3)];
      const dyn = Math.random() < 0.45;
      const z = dyn ? p.z + 11 + Math.random() * 6 : b.z - 1, deckZ = this.groundAt(z);
      if (deckZ < 0) return;
      const ob: Ob = { kind: dyn ? "dyn" : "barrel", lane, l2: lane, span: 1, x: laneX(lane), z: dyn ? b.z : b.z - 1, deck: deckZ, world: false, slot: dyn ? this.dynKit.take() : this.obKits.barrel!.take(), t: dyn ? 1.4 : 0, dead: false, hit: false, on: !dyn };
      if (ob.slot < 0) return;
      this.leg.obs.push(ob); this.sortObs();
      const vz = dyn ? (z - ob.z) / 0.9 : 0;
      this.flying.push({ kind: dyn ? "dyn" : "barrel", ob, vx: 0, vy: dyn ? 9 : 4, vz, y: dyn ? 2 : 1.2, land: 0, live: true });
      if (Math.random() < 0.35) sfx("laugh", { pan: -b.x * 0.2 });
    }
  }
  private throwLasso() {
    const b = this.boss;
    sfx("lasso");
    this.pose.throwT = 1;
    if (!b || b.down > 0) return;
    this.lassoT = 0.5;
    setTimeout(() => {
      if (!this.boss || this.boss !== b || b.down > 0) return;
      b.hp--; b.hurt = 1; b.throwT = 2.5;
      sfx("lasso_hit"); this.shake = Math.max(this.shake, 0.3);
      this.glow.burst(b.rig.root.position.x, b.rig.root.position.y + 1.5, b.z, 20, 5, 0.6, 0.6, 0xffe08a, 0, 1);
      this.coins += 25; this.opts.onCoins(this.coins);
      this.opts.onEvent({ k: "bossHit", left: b.hp });
      if (b.hp <= 0) { b.down = 0.01; sfx("outlaw_down"); sfx("cheer", { delay: 0.3 }); this.opts.onEvent({ k: "bossDown", name: b.name }); this.coins += 150; this.opts.onCoins(this.coins); }
    }, 420);
  }

  // ---------------------------------------------------------------- the brake and the zip line
  private toBrake() {
    this.mode = "brake"; this.brakeT = 0;
    if (this.boss && this.boss.down === 0) { this.boss.down = 0.01; this.opts.onEvent({ k: "bossDown", name: this.boss.name }); sfx("outlaw_down"); }
    sfx("bell"); sfx("brake", { delay: 0.8 }); sfx("whistle", { delay: 1.1 });
    this.startCine("brake", 3.2);
    this.opts.onEvent({ k: "legDone", no: this.legI + 1, coins: this.legCoins });
  }
  private cinematics(dt: number) {
    const c = this.cine;
    if (c) { c.t += dt; if (c.t >= c.dur) { this.cine = null; this.endCine(c.kind); } }
    const p = this.p;
    if (this.mode === "brake") {
      this.brakeT += dt;
      // run over the coal, hop into the cab, pull the lever
      const cab = this.leg.cab;
      if (this.brakeT < 0.9) { p.z += this.runV * dt * 0.8; this.pose.run = 1; }
      else if (this.brakeT < 1.5) { const k = (this.brakeT - 0.9) / 0.6; p.z += (cab - p.z) * Math.min(1, dt * 8); p.y = DECK + Math.sin(k * Math.PI) * 1.4 + (CAR_DECK.loco - DECK) * k; p.x += (0 - p.x) * Math.min(1, dt * 6); this.pose.run = 0; this.pose.air = 1; }
      else { p.y += (CAR_DECK.loco - p.y) * Math.min(1, dt * 8); this.pose.air = 0; this.pose.cheer = Math.min(1, (this.brakeT - 1.5) * 3); this.pose.throwT = 0; }
      if (this.brakeT > 1.4 && this.brakeT < 2.6 && Math.random() < 0.8) { const z = this.leg.cars[this.leg.cars.length - 1].z0 + 5; this.fx.spawn((Math.random() - 0.5) * 3, 1 + Math.random(), z + (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, 2 + Math.random() * 3, -4, 1.6, 1.8, 0xf4f4f4, -0.6, 2.2, 1); this.glow.spawn((Math.random() < 0.5 ? -1 : 1) * 1.1, 0.2, z + (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, -6, 0.3, 0.15, 0xffc040, 9); }
    }
    if (this.mode === "zip") {
      const z = this.zip; z.t += dt;
      const k = Math.min(1, z.t / 2.4), e = k * k * (3 - 2 * k);
      p.z = z.z0 + (z.z1 - z.z0) * e; p.x = z.x0 * (1 - e) + laneX(1) * e; p.y = z.y0 + (z.y1 - z.y0) * e + Math.sin(e * Math.PI) * 1.5;
      this.pose.zip = 1 - Math.max(0, (k - 0.85) / 0.15); this.pose.run = 0; this.pose.air = 0;
      // the cable
      this.rope.visible = true;
      v1.set(z.x0, z.y0 + 1.95, z.z0 - 6); v2.set(laneX(1), z.y1 + 1.95, z.z1 + 30);
      this.rope.position.copy(v1); this.rope.lookAt(v2); this.rope.scale.set(1, 1, v1.distanceTo(v2));
      if (Math.random() < 0.5) this.glow.spawn(p.x, p.y + 1.95, p.z, (Math.random() - 0.5) * 2, 1, -2, 0.25, 0.15, 0xffd27a, 6);
      if (k >= 1) { this.rope.visible = false; this.mode = "play"; p.y = DECK; p.ground = true; this.pose.zip = 0; this.landed(); this.legEvent(); }
    }
  }
  private startCine(kind: NonNullable<Game["cine"]>["kind"], dur: number) { this.cine = { kind, t: 0, dur }; if (kind === "intro") { this.mode = this.mode === "attract" ? "intro" : this.mode; } }
  private endCine(kind: string) {
    if (kind === "intro" && (this.mode === "intro" || this.mode === "play")) this.mode = "play";
    if (kind === "brake") this.nextLeg();
  }
  private nextLeg() {
    const last = this.legI >= this.plan.legs.length - 1;
    if (last) {
      this.opts.onEvent({ k: "stageDone", n: this.stage, codename: this.plan.codename, coins: this.stageCoins });
      sfx("stage_clear");
      this.stage++; this.plan = stagePlan(this.stage); this.legI = 0; this.stageCoins = 0; this.tickets = 0; this.ticketsSaved = 0;
      setTimeout(() => this.opts.onEvent({ k: "stage", n: this.stage, codename: this.plan.codename, legs: this.plan.legs.length, fresh: true, restart: false }), 2200);
    } else { this.legI++; sfx("leg_clear"); }
    // onto the next runaway train by zip line
    this.setupLeg("zip");
    const p = this.p;
    this.zip = { z0: -24, z1: 3, x0: 7.6, y0: DECK + 5.5, y1: DECK, t: 0 };
    p.z = -24; p.x = 7.6; p.y = DECK + 5.5; p.ground = false;
    // the camera jumps with him (the new train starts its own count)
    this.camPos.set(p.x + 5.5, p.y + 1.4, p.z - 6); this.camLook.set(p.x - 0.6, p.y + 0.4, p.z + 2.5); this.camY = DECK;
    this.mode = "zip";
    this.startCine("zip", 2.4);
    sfx("zip");
  }

  // ---------------------------------------------------------------- Rivet
  private updateHero(dt: number) {
    const p = this.p, r = this.hero, ps = this.pose;
    const playing = this.mode === "play";
    if (playing) { ps.run += (1 - ps.run) * Math.min(1, dt * 6); ps.idle = 0; ps.cheer = 0; }
    else if (this.mode === "attract" || this.mode === "intro") { ps.run += ((this.mode === "intro" && (this.cine?.t ?? 0) > 2.2 ? 1 : 0) - ps.run) * Math.min(1, dt * 4); ps.idle = 1 - ps.run; }
    const speed = this.runV * (this.power.turbo > 0 ? 1.7 : 1);
    ps.phase += dt * speed * 0.95 * (playing ? 1 : ps.run);
    ps.air += ((p.ground || this.mode !== "play" ? 0 : 1) - ps.air) * Math.min(1, dt * 14);
    if (this.mode === "brake" && this.brakeT > 0.9 && this.brakeT < 1.5) ps.air = 1;
    ps.vy = p.vy;
    ps.slide += ((p.slideT > 0 ? 1 : 0) - ps.slide) * Math.min(1, dt * 18);
    ps.stumble += ((p.stumble > 0 ? 1 : 0) - ps.stumble) * Math.min(1, dt * 12);
    ps.throwT = Math.max(0, ps.throwT - dt * 2);
    if (this.mode === "intro" && (this.cine?.t ?? 0) < 2.2) { ps.cheer = Math.max(0, 1 - Math.abs((this.cine?.t ?? 0) - 1.1)); }
    poseHero(r, ps, this.time);
    r.root.position.set(p.x, p.y, p.z);
    r.root.rotation.y = this.mode === "zip" ? -0.6 * this.pose.zip : 0;
    // flicker while invulnerable after a hit
    r.root.visible = !(p.invT > 0 && p.invT < 1.7 && Math.floor(this.time * 16) % 2 === 0 && this.mode === "play");
    // the blob shadow on the roof below
    const g = this.groundAt(p.z);
    this.blob.visible = g > -50;
    if (g > -50) { const hgt = Math.max(0, p.y - g); this.blob.position.set(p.x, g + 0.02, p.z); this.blob.scale.setScalar(Math.max(0.4, 1 - hgt * 0.12)); (this.blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.32 - hgt * 0.04); }
    // shield bubble, turbo streaks, rocket-boot flames
    if (this.shieldMesh.visible) { this.shieldMesh.position.set(p.x, p.y + 0.85, p.z); this.shieldMesh.scale.setScalar(1.05 + Math.sin(this.time * 6) * 0.04); }
    if (this.power.turbo > 0 && Math.random() < 0.6) this.glow.spawn(p.x + (Math.random() - 0.5) * 1.2, p.y + Math.random() * 1.6, p.z - 0.5, 0, 0, -18, 0.25, 0.18, 0xffe040, 0, 0, 0, 0.7);
    if (this.power.boots > 0) for (const s of [-1, 1]) { if (Math.random() < 0.6) this.glow.spawn(p.x + s * 0.11, p.y - 0.05, p.z - 0.1, (Math.random() - 0.5) * 0.4, -4 - Math.random() * 3, -2, 0.22, 0.22, 0xffa030, 0, 0, 0, 0.7); if (Math.random() < 0.15) this.fx.spawn(p.x + s * 0.11, p.y - 0.4, p.z - 0.3, 0, -1, -3, 0.7, 0.4, 0xd8d8d8, -0.5, 1.6, 1, 0.5); }
    // the lasso flying out to the outlaw
    if (this.lassoT > 0 && this.boss) {
      this.lassoT -= dt;
      const b = this.boss.rig.root.position, k = 1 - this.lassoT / 0.5;
      v1.set(p.x - 0.25, p.y + 1.5, p.z + 0.2); v2.set(b.x, b.y + 1.4, b.z);
      v2.sub(v1).multiplyScalar(Math.min(1, k * 1.3)).add(v1);
      this.lassoLine.visible = true; this.lassoLine.position.copy(v1); this.lassoLine.lookAt(v2); this.lassoLine.scale.set(1, 1, Math.max(0.1, v1.distanceTo(v2)));
      if (this.lassoT <= 0) this.lassoLine.visible = false;
    } else if (this.mode !== "zip") this.lassoLine.visible = false;
    // dust behind his boots
    if (playing && p.ground && p.slideT <= 0 && Math.random() < 0.25) this.fx.spawn(p.x, p.y + 0.05, p.z - 0.2, (Math.random() - 0.5), 0.4, -3, 0.45, 0.32, 0xd8c8b0, 0, 1.6, 2, 0.45);
    if (playing && p.slideT > 0 && Math.random() < 0.8) this.glow.spawn(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.05, p.z + 0.4, (Math.random() - 0.5) * 3, 1 + Math.random(), -2, 0.25, 0.14, 0xffc060, 8);
  }

  // ---------------------------------------------------------------- the camera
  private updateCamera(dt: number) {
    const p = this.p, cam = this.camera, c = this.cine;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    // follow height: smooth through jumps
    const targetY = this.power.boots > 0 ? p.y - 2.2 : p.ground ? p.y : Math.min(p.y, p.deck + 0.6);
    this.camY += (targetY - this.camY) * Math.min(1, dt * (p.ground ? 6 : 3));
    const zone = this.zoneAt(this.odo + p.z);
    const wide = zone.bridge ? 1 : 0;
    let px = p.x * 0.55 + wide * 1.6, py = this.camY + 2.95 + wide * 0.9 - (zone.tunnel ? 0.5 : 0), pz = p.z - 6.1 - wide * 1.2;
    let lx = p.x * 0.75, ly = this.camY + 1.25, lz = p.z + 7.5;
    let fov = 62 + (this.power.turbo > 0 ? 12 : 0) + wide * 6 + (this.power.boots > 0 ? 6 : 0);
    let k = Math.min(1, dt * 7);
    if (c && (c.kind === "intro")) {
      // swing round from in front of Rivet to behind him
      // from beside Rivet (the train and the country behind him) round to the chase view
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u), a = Math.PI * 0.62 * (1 - e);
      const r = 6.6 - e * 0.5;
      px = p.x * (0.55 + 0.45 * (1 - e)) + Math.sin(a) * r; pz = p.z - Math.cos(a) * r - e * 0.1; py = p.y + 1.3 + e * 1.65 + Math.sin(e * Math.PI) * 0.9;
      lx = p.x * (0.75 + 0.25 * (1 - e)); ly = p.y + 1.05 + e * 0.2; lz = p.z + e * e * 7.5; fov = 52 + e * 10; k = 1;
    } else if (this.mode === "brake") {
      // sweep along the side of the locomotive as Rivet pulls the brake
      const u = Math.min(1, (c?.t ?? 0) / 3.2), e = u * u * (3 - 2 * u), cz = this.leg.cab;
      px = 7.2 - e * 1.6; py = DECK + 1.6 + e * 1.4; pz = cz - 8 + e * 11;
      lx = 0; ly = DECK + 0.9 + e * 0.4; lz = cz + 1; fov = 54; k = Math.min(1, dt * 4);
    } else if (this.mode === "zip") {
      // beside and behind him on the cable, the new train ahead
      px = p.x + 5.5; py = p.y + 1.4; pz = p.z - 6; lx = p.x - 0.6; ly = p.y + 0.4; lz = p.z + 2.5; fov = 60; k = Math.min(1, dt * 6);
    } else if (this.mode === "out") {
      px = p.x + 3; py = p.y + 4.5; pz = p.z - 5; lx = p.x; ly = p.y + 0.5; lz = p.z; fov = 55; k = Math.min(1, dt * 2);
    } else if (this.mode === "attract") {
      // the menu: drift round Rivet on the caboose, the train and the country behind him
      const a = 0.9 + Math.sin(this.time * 0.09) * 0.75;
      px = p.x + Math.sin(a) * 8.6; pz = p.z - Math.cos(a) * 8.6; py = p.y + 1.5 + Math.sin(this.time * 0.3) * 0.3;
      lx = p.x; ly = p.y - 1.1; lz = p.z; fov = 54; k = Math.min(1, dt * 2);
    } else if (this.boss && this.boss.down === 0 && this.legTime() < 3.5) {
      // the outlaw's entrance: look down the train at him
      ly = DECK + 2; lz = this.boss.z; lx = this.boss.x * 0.5; fov = 50;
    }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * Math.min(1, k * 1.6);
    if (this.mode === "play" && !c) this.camPos.z = pz;
    this.camLook.x += (lx - this.camLook.x) * k; this.camLook.y += (ly - this.camLook.y) * k; this.camLook.z = lz;
    const sh = this.reduced ? 0 : this.shake * this.shake;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * sh * 0.5, this.camPos.y + (Math.random() - 0.5) * sh * 0.4, this.camPos.z);
    cam.lookAt(this.camLook);
    if (this.mode === "play") cam.rotateZ(-this.pose.lean * 0.05);
    this.fov += (fov - this.fov) * Math.min(1, dt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); this.fx.setScale(this.h, this.fov); this.glow.setScale(this.h, this.fov); }
  }
  private legTime() { return this.p.z / Math.max(1, this.runV); }

  /** jump straight to course position z of this leg (tests and card clips) */
  skipTo(z: number) {
    for (let i = this.builtLo; i <= this.builtHi; i++) this.freeCar(i);
    const cars = this.leg.cars;
    let i = 0; while (i < cars.length - 1 && cars[i].z1 < z - BEHIND) i++;
    this.builtLo = i; this.builtHi = i - 1;
    for (const o of this.leg.obs) if (o.z < z + 4 && o.slot >= 0) this.freeOb(o);
    while (this.obLo < this.leg.obs.length && this.leg.obs[this.obLo].z < z - BEHIND) this.obLo++;
    for (const o of this.leg.obs) if (o.z > z - 2 && o.z < z + 4) o.dead = true;
    while (this.coinLo < this.leg.coins.length && this.leg.coins[this.coinLo].z < z - 12) { const c = this.leg.coins[this.coinLo]; if (c.slot >= 0) { this.coinKit.put(c.slot); c.slot = -1; } this.coinLo++; }
    for (const o of this.leg.overhead) if (o.s < z + 20) o.done = true;
    this.p.z = z; this.p.y = this.groundAt(z) > 0 ? this.groundAt(z) : DECK; this.p.ground = true; this.p.vy = 0;
    this.camPos.set(this.p.x * 0.55, this.p.y + 2.95, z - 6.1); this.camY = this.p.y;
    this.streamTrain();
  }

  // ---------------------------------------------------------------- the autopilot (tests, card clips)
  private autoDrive() {
    const p = this.p, obs = this.leg.obs;
    const look = this.runV * 1.25;
    // the danger in each lane ahead: distance and how to pass it
    const lanes = [-1, 0, 1], danger = [99, 99, 99], kind: (string | null)[] = [null, null, null];
    for (let i = this.obLo; i < obs.length; i++) {
      const o = obs[i];
      if (o.z - p.z > look + 6) break;
      if (o.dead || o.z < p.z - 0.6) continue;
      for (let li = 0; li < 3; li++) {
        const x = laneX(lanes[li]);
        const wide = o.kind === "barLow" || o.kind === "barHigh" || (o.kind === "boom");
        if (o.kind === "cow") { if (lanes[li] !== o.lane && lanes[li] !== o.l2) continue; }
        else if (!wide && Math.abs(o.x - x) > 1.0) continue;
        if (o.kind === "steam" && !(o.on || (o.t % 3.2) > 1.2)) continue;
        const d = o.z - p.z;
        if (d < danger[li]) { danger[li] = d; kind[li] = PASS[o.kind]; }
      }
    }
    for (const h of this.overhead) { const d = this.courseOf(h.W) - p.z; if (d > -0.5 && d < look) for (let li = 0; li < 3; li++) if (d < danger[li]) { danger[li] = d; kind[li] = "slide"; } }
    for (const [a, b] of this.leg.gaps) { const d = a - p.z; if (d > look) break; if (b - a > 2 && d > -0.5) for (let li = 0; li < 3; li++) if (d < danger[li]) { danger[li] = d; kind[li] = "gapjump"; } }
    const cur = lanes.indexOf(p.lane);
    const k = kind[cur], d = danger[cur];
    // jump or slide what's in front when it's close
    if (k === "jump" && d < 3.6 && d > 1.6 && p.ground) this.jumpPress();
    else if (k === "gapjump" && d < 1.4 && p.ground) this.jumpPress();
    else if (k === "slide" && d < 3.4 && p.slideT <= 0.1) this.slidePress();
    else if (k === "hole" && d < 2.8 && p.ground) this.jumpPress();
    // switch lanes away from what can't be jumped or slid
    if ((k === "dodge" && d < 12) || (k === "hole" && d < 6 && !p.ground)) {
      let best = cur, bd = -1;
      for (let li = 0; li < 3; li++) {
        // a lane two away is only worth it if the one between is clear for now
        if (Math.abs(li - cur) > 1 && kind[1] === "dodge" && danger[1] < 6) continue;
        const score = (kind[li] === "dodge" ? danger[li] : danger[li] + 30) - Math.abs(li - cur) * 0.5;
        if (score > bd) { bd = score; best = li; }
      }
      if (best !== cur) this.steer(best > cur ? 1 : -1);
    }
  }

  // ---------------------------------------------------------------- the HUD
  private pushHud() {
    const lp = this.plan.legs[this.legI], L = this.leg.end;
    const prog = Math.min(1, Math.max(0, this.p.z / L));
    const powers: Hud["powers"] = [];
    for (const id of POWER_IDS) if (this.power[id] > 0) powers.push({ id, left: this.power[id], secs: powerSecs(id, this.opts.upgrades[id] ?? 0) });
    this.opts.onHud({
      stage: this.stage, codename: this.plan.codename, leg: this.legI + 1, legs: this.plan.legs.length, legName: lp.name, set: lp.set, prog,
      stageProg: (this.legI + prog) / this.plan.legs.length, lives: this.lives, coins: this.coins, tickets: this.tickets, powers,
      boss: this.boss && this.boss.down === 0 ? { name: this.boss.name, hp: this.boss.hp, max: this.boss.max } : null,
      mode: this.mode, accent: regionOf(lp.region).paint[0], remix: this.plan.remix,
    });
  }
  setName() { return SET_NAME[this.leg.plan.set]; }

  // ---------------------------------------------------------------- size, teardown
  private w = 1; private h = 1;
  private onResize = () => this.resize();
  resize() {
    const r = this.host.getBoundingClientRect();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    // portrait phones see a little more of the roofs
    this.camera.updateProjectionMatrix();
    this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.fov);
  }
  setUse() { /* the menu's pause hook (nothing held down in a runner) */ }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onPointer); el.removeEventListener("pointermove", this.onPointer); el.removeEventListener("pointerup", this.onPointer); el.removeEventListener("pointercancel", this.onPointer);
    this.gov.dispose();
    for (const k of Object.values(this.carKits)) { k!.paint.dispose(); k!.fixed.dispose(); }
    for (const k of Object.values(this.deck)) k.dispose();
    this.wheels.dispose(); this.rods.dispose();
    for (const k of Object.values(this.obKits)) k!.dispose();
    this.dynKit.dispose(); this.coinKit.dispose(); for (const k of Object.values(this.pickKits)) k!.dispose(); this.glowKit.dispose();
    for (const m of this.hero.meshes) m.geometry.dispose();
    this.hero.mat.dispose();
    this.world.dispose(); this.fx.dispose(); this.glow.dispose();
    this.renderer.dispose();
    el.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __express?: Game }).__express;
  }
  get isPhone() { return isPhone(); }
}
const ZONE: Zone = { set: "plains", tunnel: false, bridge: false, town: false, yard: false, canyon: false, stampede: false, storm: false };
export type { ExpressSfx };
