// Horde Breakers — the road war. Your squad pushes up a road while the horde comes down it: slide left and right (a
// thumb anywhere on the screen, the mouse or the keys) and every soldier fires up the road on their own. Gates across
// the road add recruits or make you stronger (pick your side), supply crates and barrels burst when shot, cages free
// survivors who join the squad, coins and power-ups drop, and the special bombs — grenades, airstrikes, napalm, the
// cryo bomb, mortar barrages, the mini nuke — clear a crowd. A stage is a run of sectors (hordes, runner rushes,
// brutes, a siege at a barricade, rescues, bloaters, riot zombies, spitters, crow swarms, crawlers) and a giant boss
// whose glowing weak spots burst one by one; each sector rolls straight into the next and the next stage starts by
// itself. The camera rides behind the squad, swoops in at every start, stares up at each boss, slows down for the big
// blasts and circles the squad when a stage is won. Every character animates on the graphics card; nothing is
// allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { World, ROAD } from "./world";
import { Fx, Blasts } from "./fx";
import { glowTex, puffTex, box, merge } from "./art/kit";
import { rigMat } from "./art/rig";
import { soldierGeo, zombieGeo, bossGeo, BOSS_SPOTS, BOSS_SIZE, ZRAD, barrelGeo, crateGeo, cageGeo, barricadeGeo, gateGeo, panelGeo, pickGeo, shellGeo, puddleGeo, type PickKind } from "./art/models";
import { stagePlan, firePower, rng, type SectorPlan, type StagePlan, type ZKind } from "./stages";
import { HEROES, heroOf, gunOf, specialOf, maxHp, startSquad, bombCap, magnetR, dmgUp, rateUp, type GunId, type SpecialId, type UpgradeId } from "./gear";
import { sfx, type HordeSfx } from "./sound";
import type { BossKind } from "./regions";

export type Mode = "attract" | "intro" | "play" | "down" | "sectorEnd" | "stageEnd";
export type PowerId = "rapid" | "double" | "shield" | "magnet" | "weapon";
export const POWER_SECS: Record<PowerId, number> = { rapid: 10, double: 10, shield: 8, magnet: 14, weapon: 20 };
const POWERS: PowerId[] = ["rapid", "double", "shield", "magnet", "weapon"];
const ZKINDS: ZKind[] = ["walker", "runner", "crawler", "brute", "bloater", "spitter", "armored", "crow"];

export interface Hud {
  stage: number; stageName: string; sector: number; sectors: number; kind: SectorPlan["kind"]; title: string; prog: number; progText: string;
  hp: number; maxHp: number; lives: number; coins: number; bombs: number; bombCap: number; special: SpecialId; gun: GunId; tempGun: GunId | null;
  squad: number; powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; mode: Mode; remix: boolean; combo: number; power: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; sectors: number; fresh: boolean; restart: boolean }
  | { k: "sector"; no: number; of: number; title: string; hint: string; kind: SectorPlan["kind"] }
  | { k: "sectorDone"; no: number; coins: number } | { k: "stageDone"; n: number; name: string; coins: number }
  | { k: "fail"; why: string } | { k: "down"; lives: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: string } | { k: "combo"; n: number } | { k: "gate"; text: string; good: boolean } | { k: "radio"; text: string };
export interface GameOptions {
  stage: number; sector: number; lives: number; coins: number; bombs: number;
  hero: string; gun: GunId; special: SpecialId; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void; onBombs: (n: number) => void;
  onCheckpoint: (stage: number, sector: number) => void; onKills?: (n: number) => void;
}
interface Zed { kind: ZKind; x: number; y: number; z: number; tx: number; hp: number; max: number; speed: number; alive: boolean; dying: number; slot: number; hitT: number; atkT: number; frozen: number; burn: number; spitT: number; value: number; held: boolean; fall: number; yaw: number }
interface Soldier { x: number; z: number; ox: number; oz: number; alive: boolean; dying: number; slot: number; fireT: number; leader: boolean }
interface Thing { kind: "barrel" | "crate" | "cage"; x: number; z: number; hp: number; slot: number; alive: boolean }
interface Gate { x: number; z: number; label: string; good: boolean; apply: () => void; slot: number; pslot: number; done: boolean }
interface Drop { kind: PickKind; x: number; y: number; z: number; slot: number; t: number; value: number; vx: number; vy: number; vz: number }
interface Shell { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; kind: "grenade" | "acid" | "rock" | "mortar" | "air"; slot: number; r: number; dmg: number }
interface Zone { x: number; z: number; r: number; w: number; t: number; kind: "acid" | "fire" | "warn"; dps: number; slot: number }

const START_LIVES = 3, MAX_LIVES = 5;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), pp = new THREE.Vector3(), ss = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), tc = new THREE.Color(), tc2 = new THREE.Color();
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ZHP: Record<ZKind, number> = { walker: 40, runner: 28, crawler: 30, brute: 320, bloater: 90, spitter: 50, armored: 120, crow: 18 };
const ZSPEED: Record<ZKind, number> = { walker: 1.6, runner: 4.4, crawler: 2.8, brute: 1.25, bloater: 1.1, spitter: 1.4, armored: 1.5, crow: 6.5 };
const ZCOIN: Record<ZKind, number> = { walker: 1, runner: 1, crawler: 1, brute: 6, bloater: 3, spitter: 2, armored: 4, crow: 1 };
const ZCAP: Record<ZKind, number> = { walker: 220, runner: 120, crawler: 100, brute: 30, bloater: 40, spitter: 40, armored: 60, crow: 60 };
const SHIRTS = ["#5A6A8A", "#8A3A3A", "#4A6A4A", "#8A7A5A", "#6A4A7A", "#3A5A6A", "#9A8A6A", "#5A5A5A", "#A85A3A", "#4A4A6A"];
const PANTS = ["#3A3A4A", "#4A3A2A", "#2A3A4A", "#5A5A4A", "#3A4A3A", "#2A2A2A"];
const SKINS = ["#E8B48C", "#C8906A", "#8A5A3A", "#F0C8A0", "#A0704A", "#D8A078"];

class Kit {
  mesh: THREE.InstancedMesh; private free: number[] = []; private used: Uint8Array; private hi = -1; private cap: number;
  iA: THREE.InstancedBufferAttribute | null = null; iB: THREE.InstancedBufferAttribute | null = null; anim: THREE.InstancedBufferAttribute | null = null;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, parent: THREE.Object3D, rigged = false, cast = false) {
    if (rigged) {
      this.iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      geo.setAttribute("iA", this.iA); geo.setAttribute("iB", this.iB); geo.setAttribute("iAnim", this.anim);
    }
    this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.frustumCulled = false; this.mesh.castShadow = cast;
    this.cap = cap; this.used = new Uint8Array(cap);
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); this.mesh.setColorAt(i, tc.setRGB(1, 1, 1)); }
    this.mesh.count = 0;
    parent.add(this.mesh);
  }
  take() { const i = this.free.pop() ?? -1; if (i >= 0) { this.used[i] = 1; if (i > this.hi) { this.hi = i; this.mesh.count = i + 1; } } return i; }
  put(i: number) {
    if (i < 0) return;
    this.mesh.setMatrixAt(i, HIDE); this.free.push(i); this.used[i] = 0; this.mesh.instanceMatrix.needsUpdate = true;
    if (i === this.hi) { while (this.hi >= 0 && !this.used[this.hi]) this.hi--; this.mesh.count = this.hi + 1; }
  }
  set(i: number, m: THREE.Matrix4) { if (i < 0) return; this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true; }
  colors(i: number, a: THREE.Color, b: THREE.Color) { if (i < 0 || !this.iA || !this.iB) return; this.iA.setXYZ(i, a.r, a.g, a.b); this.iB.setXYZ(i, b.r, b.g, b.b); this.iA.needsUpdate = true; this.iB.needsUpdate = true; }
  animate(i: number, phase: number, speed: number, amp: number, mode: number) { if (i < 0 || !this.anim) return; this.anim.setXYZW(i, phase, speed, amp, mode); this.anim.needsUpdate = true; }
  tint(i: number, r: number, g: number, b: number) { if (i < 0 || !this.mesh.instanceColor) return; this.mesh.setColorAt(i, tc.setRGB(r, g, b)); this.mesh.instanceColor.needsUpdate = true; }
  clear() { this.free.length = 0; for (let i = this.cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); } this.used.fill(0); this.hi = -1; this.mesh.count = 0; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

export class Game {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera: THREE.PerspectiveCamera;
  world!: World; private quality: Quality; private gov: FrameGovernor; private pr: number;
  private host: HTMLElement; opts: GameOptions;
  plan!: StagePlan; sectorI = 0; stage = 1; sec!: SectorPlan;
  mode: Mode = "attract";
  private raf = 0; private last = 0; running = false; time = 0; private slow = 1;
  // the squad
  sx = 0; sz = 0; private tx = 0; private adv = 3; hp = 220; maxHp = 220; lives = START_LIVES; coins = 0; bombs = 3; kills = 0; private sectorKills = 0; private spawned = 0;
  squad: Soldier[] = []; private inv = 0; private deadT = 0; private combo = 0; private comboT = 0; private assist = 1;
  private fireMul = 1; private dmgMul = 1; private tempGun: GunId | null = null;
  power: Record<PowerId, number> = { rapid: 0, double: 0, shield: 0, magnet: 0, weapon: 0 };
  pow = 1;
  stick = { x: 0 }; private keys = new Set<string>(); private pointer = { on: false, x: 0, base: 0, bx: 0 }; private mouse = { on: false, x: 0 };
  // the horde and the road
  zeds: Zed[] = []; private zcount = 0; private buckets: Zed[][] = []; private spawnT = 0;
  private things: Thing[] = []; private gates: Gate[] = []; private picks: Drop[] = []; private shells: Shell[] = []; private zones: Zone[] = [];
  private gateT = 8; private crateT = 6; private cageT = 4;
  private boss: { kind: BossKind; x: number; z: number; y: number; spots: { x: number; y: number; z: number; hp: number; max: number; slot: number }[]; atkT: number; alive: boolean; dying: number; slot: number; rise: number; stomp: number } | null = null;
  private barricade: THREE.Mesh | null = null;
  // bullets: x, z, vx, vz, life, dmg, pierce, splash, color
  private bullets: Float32Array; private nb = 0; private bulletN = 640;
  private kits: Record<string, Kit> = {};
  private rig = rigMat(); private plain: THREE.MeshStandardMaterial;
  private tracer!: THREE.InstancedMesh; private beams!: THREE.InstancedMesh; private arcs!: THREE.LineSegments; private arcT = 0;
  readonly fx: Fx; readonly glow: Fx; readonly blasts: Blasts;
  // camera
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3();
  cine: { kind: "intro" | "sector" | "boss" | "kill" | "down" | "end"; t: number; dur: number; at: THREE.Vector3; side: number } | null = null;
  private shake = 0; private fov = 60; private killCamT = 0;
  // the HUD layer
  private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D; private dpr = 1;
  private hudT = 0; private endT = 0; private sectorT = 0; private warnT = 0; private groanT = 0; private airT = 0; private airX = 0;
  private pops: { x: number; y: number; z: number; t: number; text: string; color: string }[] = [];
  autopilot = false;
  private w = 1; private h = 1; private reduced: boolean; private phone: boolean; private R: () => number = Math.random;

  constructor(host: HTMLElement, opts: GameOptions) {
    this.host = host; this.opts = opts;
    this.quality = autoQuality(); this.phone = isPhone();
    this.reduced = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(this.quality), powerPreference: "high-performance", stencil: false });
    this.pr = pixelRatioFor(this.quality);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = shadowsFor(this.quality);
    this.renderer.domElement.className = "hb-canvas";
    host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "hb-overlay"; host.appendChild(this.overlay);
    this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.5, 4500);
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 500 : 1100, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 500 : 1000, true);
    this.blasts = new Blasts(this.scene, this.quality === "low" ? 100 : 180); this.blasts.glow = this.glow;
    this.bullets = new Float32Array(this.bulletN * 10);
    for (let i = 0; i < 40; i++) this.buckets.push([]);
    this.plain = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, metalness: 0.08 });
    const K = (key: string, g: THREE.BufferGeometry, cap: number, mat: THREE.Material = this.plain, rigged = false, cast = false) => { this.kits[key] = new Kit(g, mat, cap, this.scene, rigged, cast); };
    for (const k of ZKINDS) K(`z-${k}`, zombieGeo(k), this.phone ? Math.round(ZCAP[k] * 0.7) : ZCAP[k], this.rig.mat, true);
    K("barrel", barrelGeo(), 16); K("crate", crateGeo(), 10); K("cage", cageGeo(), 8); K("gate", gateGeo(), 4);
    K("panel", panelGeo(), 4, new THREE.MeshBasicMaterial({ vertexColors: false, color: 0xffffff, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
    for (const k of ["coin", "life", "medkit", "bomb", "rapid", "double", "shield", "magnet", "recruit"] as PickKind[]) K(`pick-${k}`, pickGeo(k), k === "coin" ? 120 : 8, glowMat(k, this.plain));
    K("shell", shellGeo(), 40); K("puddle", puddleGeo(), 16, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false }));
    K("warn", new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 6, new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.35, depthWrite: false }));
    K("rock", merge([box(1.6, 1.4, 1.8, "#7A7068", 0, 0, 0, 0.3, 0.5, 0.2), box(1.2, 1.2, 1.2, "#8A8078", 0.4, 0.5, 0.2, 0.7, 0.2, 0)]), 6);
    K("plane", merge([box(1.4, 1.2, 12, "#5A6A4A", 0, 0, 0), box(16, 0.3, 3, "#5A6A4A", 0, 0.2, 0.5), box(6, 0.25, 1.6, "#5A6A4A", 0, 0.4, -5.2), box(0.25, 2.2, 1.6, "#5A6A4A", 0, 1.3, -5.2)]), 2);
    // tracers, laser beams, lightning
    const tg = new THREE.BoxGeometry(0.09, 0.09, 1.8);
    this.tracer = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), this.bulletN);
    for (let i = 0; i < this.bulletN; i++) { this.tracer.setMatrixAt(i, HIDE); this.tracer.setColorAt(i, tc.setRGB(1, 1, 1)); }
    this.tracer.frustumCulled = false; this.scene.add(this.tracer);
    this.beams = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.16, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x6af0ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), 12);
    for (let i = 0; i < 12; i++) this.beams.setMatrixAt(i, HIDE);
    this.beams.frustumCulled = false; this.scene.add(this.beams);
    const ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 2 * 3 * 16), 3));
    this.arcs = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.arcs.frustumCulled = false; this.arcs.visible = false; this.scene.add(this.arcs);
    this.buildSquadKits(opts.hero);
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.bombs = opts.bombs;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    window.addEventListener("pointermove", this.onPointer); window.addEventListener("pointerdown", this.onPointer); window.addEventListener("pointerup", this.onPointer); window.addEventListener("pointercancel", this.onPointer);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __horde: Game }).__horde = this;
  }
  private buildSquadKits(heroId: string) {
    const h = heroOf(heroId);
    for (const k of ["soldier", "leader"]) { if (this.kits[k]) { this.kits[k].dispose(); delete this.kits[k]; } }
    this.kits.soldier = new Kit(soldierGeo({ helmet: h.helmet, trim: h.trim }), this.rig.mat, 40, this.scene, true, true);
    this.kits.leader = new Kit(soldierGeo({ helmet: h.helmet, trim: h.trim }, true), this.rig.mat, 1, this.scene, true, true);
  }
  setHero(id: string) { this.opts.hero = id; this.buildSquadKits(id); const n = this.squad.length; this.squad = []; this.buildSquad(n || 1); this.maxHp = this.hpOf(); this.hp = Math.min(this.hp, this.maxHp); }
  private hpOf() { return Math.round(maxHp(this.opts.upgrades.armor, heroOf(this.opts.hero).hp) * (1 + (this.plan?.d ?? 0) * 1.4)); }
  private get gun() { return gunOf(this.power.weapon > 0 && this.tempGun ? this.tempGun : this.opts.gun); }

  // ---------------------------------------------------------------- loading a stage and a sector
  load(n: number, sector: number, mode: "attract" | "intro", restart = false) {
    const fresh = this.stage !== n || !this.world;
    this.stage = n; this.plan = stagePlan(n); this.pow = firePower(n);
    this.sectorI = clamp(sector, 0, this.plan.sectors.length - 1);
    this.R = rng(this.plan.seed + 3);
    if (fresh) { this.world?.dispose(); this.world = new World(this.scene, this.plan.region, this.plan.seed, this.plan.sectors[this.sectorI].time, this.quality, this.renderer.shadowMap.enabled); this.assist = 1; }
    this.sz = 0; this.sx = 0; this.tx = 0;
    this.buildSquad(startSquad(this.opts.upgrades.squad) + Math.floor(this.plan.d * 8) + (n <= 3 ? 2 : 0));
    this.setupSector(mode);
    this.camPos.set(0, 12, this.sz - 14); this.camLook.set(0, 0, this.sz + 20);
    if (mode === "intro") {
      this.opts.onEvent({ k: "stage", n, name: this.plan.name, sectors: this.plan.sectors.length, fresh: this.sectorI === 0, restart });
      this.sectorEvent();
      this.startCine("intro", 3.8);
      sfx("start");
    }
  }
  private buildSquad(n: number) {
    for (const s of this.squad) this.freeSoldier(s);
    this.squad = [];
    for (let i = 0; i < n; i++) this.addSoldier(i === 0);
  }
  private addSoldier(leader = false) {
    const cap = this.phone ? 24 : 32;
    if (!leader && this.squad.filter((s) => s.alive).length >= cap) { this.addCoins(5); return false; }
    const kit = leader ? this.kits.leader : this.kits.soldier;
    const slot = kit.take(); if (slot < 0) return false;
    const h = heroOf(this.opts.hero);
    const s: Soldier = { x: this.sx, z: this.sz - 3, ox: 0, oz: 0, alive: true, dying: 0, slot, fireT: Math.random() * 0.3, leader };
    kit.colors(slot, tc.set(h.uniform).multiplyScalar(leader ? 1 : 0.85 + Math.random() * 0.25), tc2.set(leader ? h.skin : SKINS[Math.floor(Math.random() * SKINS.length)]));
    kit.animate(slot, Math.random() * 6, 9, 1, 2);
    this.squad.push(s); this.formation();
    return true;
  }
  /** the squad's places: the leader in front, rows of five behind */
  private formation() {
    let k = 0;
    for (const s of this.squad) {
      if (!s.alive) continue;
      if (s.leader) { s.ox = 0; s.oz = 0.6; continue; }
      const row = Math.floor(k / 5), inRow = Math.min(5, this.aliveCount() - 1 - row * 5), col = k % 5;
      s.ox = (col - (inRow - 1) / 2) * 1.15; s.oz = -0.6 - row * 1.2; k++;
    }
  }
  private aliveCount() { let n = 0; for (const s of this.squad) if (s.alive) n++; return n; }
  private freeSoldier(s: Soldier) { (s.leader ? this.kits.leader : this.kits.soldier).put(s.slot); s.slot = -1; }
  private setupSector(mode: Mode) {
    this.sec = this.plan.sectors[this.sectorI];
    this.world.setTime(this.sec.time);
    for (const z of this.zeds) if (z.slot >= 0) this.kits[`z-${z.kind}`].put(z.slot);
    this.zeds = []; this.zcount = 0;
    for (const t of this.things) this.kits[t.kind].put(t.slot);
    for (const g of this.gates) { this.kits.gate.put(g.slot); this.kits.panel.put(g.pslot); }
    for (const k of this.picks) this.kits[`pick-${k.kind}`].put(k.slot);
    for (const s of this.shells) this.kits[s.kind === "rock" ? "rock" : s.kind === "air" ? "plane" : "shell"].put(s.slot);
    for (const z of this.zones) this.kits[z.kind === "warn" ? "warn" : "puddle"].put(z.slot);
    this.things = []; this.gates = []; this.picks = []; this.shells = []; this.zones = [];
    this.nb = 0; this.bullets.fill(0);
    if (this.boss) { this.kits[`boss-${this.boss.kind}`]?.put(this.boss.slot); for (const sp of this.boss.spots) this.kits.spot?.put(sp.slot); this.boss = null; }
    if (this.barricade) { this.scene.remove(this.barricade); this.barricade.geometry.dispose(); this.barricade = null; }
    this.sectorKills = 0; this.spawned = 0; this.bossBeaten = false; this.spawnT = 1.5; this.sectorT = 0; this.gateT = 7; this.crateT = 5; this.cageT = 3;
    this.maxHp = this.hpOf(); this.hp = this.maxHp; this.inv = 2;
    this.adv = this.sec.kind === "siege" || this.sec.kind === "boss" ? 0 : 3.1;
    if (this.sec.kind === "siege") {
      // a barricade across the road just ahead of the squad
      this.barricade = new THREE.Mesh(barricadeGeo(), this.plain); this.barricade.position.set(0, 0, this.sz + 4); this.barricade.castShadow = true; this.scene.add(this.barricade);
    }
    if (this.sec.kind === "boss") this.placeBoss(this.plan.boss.kind);
    this.mode = mode === "attract" ? "attract" : "intro";
    if (mode !== "attract") this.opts.onCheckpoint(this.stage, this.sectorI);
  }
  private sectorEvent() {
    const s = this.sec;
    this.opts.onEvent({ k: "sector", no: this.sectorI + 1, of: this.plan.sectors.length, title: s.title, hint: s.hint, kind: s.kind });
    if (s.kind === "boss") { this.opts.onEvent({ k: "boss", name: this.plan.boss.name }); window.setTimeout(() => sfx("roar"), 700); }
  }
  private placeBoss(kind: BossKind) {
    const key = `boss-${kind}`;
    if (!this.kits[key]) this.kits[key] = new Kit(bossGeo(kind), this.rig.mat, 1, this.scene, true, true);
    if (!this.kits.spot) this.kits.spot = new Kit(merge([box(1, 1, 1, "#9AF05A")]), new THREE.MeshBasicMaterial({ color: 0xb8ff6a }), 8, this.scene);
    const slot = this.kits[key].take();
    this.kits[key].colors(slot, tc.set("#ffffff"), tc2.set("#ffffff"));
    this.kits[key].animate(slot, 0, kind === "dozer" || kind === "worm" ? 1.6 : 2.2, 1, 5);
    const d = this.plan.d, hp = (60000 + d * 600000) * this.assist;
    const spots = BOSS_SPOTS[kind].map(([x, y, z]) => ({ x, y, z, hp: hp / BOSS_SPOTS[kind].length, max: hp / BOSS_SPOTS[kind].length, slot: this.kits.spot.take() }));
    this.boss = { kind, x: 0, z: this.sz + 70, y: kind === "worm" ? -12 : 0, spots, atkT: 4, alive: true, dying: 0, slot, rise: kind === "worm" ? 0 : 1, stomp: 0 };
  }

  // ---------------------------------------------------------------- the loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.pointer.on = false; }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); this.drawHud(); }
  play() { this.load(this.stage, this.sectorI, "intro"); }

  frame(rdt: number) {
    this.slow += ((this.killCamT > 0 ? 0.3 : 1) - this.slow) * Math.min(1, rdt * 8);
    const dt = rdt * this.slow;
    this.time += dt; this.killCamT = Math.max(0, this.killCamT - rdt);
    this.rig.uniforms.uT.value = this.time;
    const m = this.mode;
    if (m !== "attract") this.move(dt);
    else this.attract(dt);
    if (m === "play") { this.spawn(dt); this.roadside(dt); this.checkSector(); this.sectorT += dt; }
    if (m === "down") { this.deadT -= rdt; if (this.deadT <= 0) this.respawn(); }
    if (m === "sectorEnd" || m === "stageEnd") { this.endT -= rdt; if (this.endT <= 0) this.advance(); }
    this.updateZeds(dt);
    if (m === "play" || m === "intro" || m === "attract") this.fire(dt);
    this.updateBullets(dt); this.updateShells(dt); this.updateZones(dt); this.updatePicks(dt); this.updateBoss(dt); this.updateThings();
    this.drawSquad(dt);
    this.world.light(dt, this.time, this.camera.position, this.sz);
    this.cinematics(rdt);
    this.updateCamera(rdt);
    this.fx.update(dt); this.glow.update(dt); this.blasts.update(dt, this.floorFn);
    for (const id of POWERS) if (this.power[id] > 0) this.power[id] = Math.max(0, this.power[id] - dt);
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    this.inv = Math.max(0, this.inv - dt);
    for (let i = this.pops.length - 1; i >= 0; i--) { const q = this.pops[i]; q.t -= rdt; q.y += rdt * 2.5; if (q.t <= 0) this.pops.splice(i, 1); }
    // groans from the horde now and then, the field medic between fights
    this.groanT -= dt; if (this.groanT <= 0 && this.zcount > 0) { this.groanT = 2.5 + Math.random() * 3; sfx(Math.random() < 0.6 ? "groan" : "growl", { pan: (Math.random() - 0.5) * 1.2, rate: 0.85 + Math.random() * 0.3, gain: 0.6 }); }
    if (this.opts.upgrades.medic > 0 && this.mode === "play") this.hp = Math.min(this.maxHp, this.hp + this.opts.upgrades.medic * 0.6 * dt);
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.12; this.pushHud(); }
  }
  private floorFn = (x: number, z: number) => this.world.heightAt(x, z);

  // ---------------------------------------------------------------- moving the squad
  private attract(dt: number) {
    // the menu: the squad marches up a quiet road, drifting side to side
    this.sz += 2.2 * dt; this.tx = Math.sin(this.time * 0.25) * 3; this.sx += (this.tx - this.sx) * Math.min(1, dt * 1.5);
    this.formationFollow(dt);
  }
  private move(dt: number) {
    if (this.mode === "play" && this.autopilot) this.autoMove(dt);
    // where to go: a finger dragging, the mouse over the road, the keys
    let want = this.tx;
    if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) want += 12 * dt;
    if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) want -= 12 * dt;
    if (this.mouse.on) want = -((this.mouse.x / this.w) * 2 - 1) * 7.2;
    if (this.pointer.on) want = this.pointer.bx - ((this.pointer.x - this.pointer.base) / this.w) * 22;
    this.tx = clamp(want, -6.6, 6.6);
    if (this.mode === "play" || this.mode === "intro") { this.sx += clamp(this.tx - this.sx, -14 * dt, 14 * dt); }
    if (this.mode === "play") this.sz += this.adv * dt;
    else if (this.mode === "intro" || this.mode === "sectorEnd") this.sz += (this.adv || 1.5) * dt;
    else if (this.mode === "stageEnd") this.sz += 1.5 * dt;
    this.formationFollow(dt);
  }
  private formationFollow(dt: number) {
    for (const s of this.squad) {
      if (!s.alive) { if (s.dying > 0) { s.dying -= dt; if (s.dying <= 0) this.freeSoldier(s); } continue; }
      // x is "left" in the world: the road runs along +z with screen-right at -x
      s.x += (this.sx - s.ox - s.x) * Math.min(1, dt * 7); s.z += (this.sz + s.oz - s.z) * Math.min(1, dt * 7);
    }
  }
  private drawSquad(dt: number) {
    void dt;
    for (const s of this.squad) {
      if (s.slot < 0) continue;
      const kit = s.leader ? this.kits.leader : this.kits.soldier;
      if (!s.alive) { const f = 1 - Math.max(0, s.dying) / 1.4; qq.setFromEuler(ee.set(-Math.min(1, f * 2) * 1.5, 0, 0)); m4.compose(pp.set(s.x, -Math.max(0, f - 0.5) * 1.2, s.z), qq, ss.set(1, 1, 1)); kit.set(s.slot, m4); continue; }
      qq.setFromEuler(ee.set(0, 0, 0)); const sc = s.leader ? 1.15 : 1;
      m4.compose(pp.set(s.x, 0, s.z), qq, ss.set(sc, sc, sc)); kit.set(s.slot, m4);
    }
  }

  // ---------------------------------------------------------------- the horde
  private spawn(dt: number) {
    const s = this.sec, d = this.plan.d;
    const cap = this.phone ? 110 : 170;
    // keep the road filled until enough are down (the ones that slip past get replaced)
    const left = s.goal - this.sectorKills - this.zcount;
    if (s.kind === "boss") {
      // the boss brings company now and then
      this.spawnT -= dt; if (this.spawnT <= 0 && this.zcount < 40) { this.spawnT = 2.2 - d; this.spawnZed(Math.random() < 0.7 ? "walker" : "runner"); }
      return;
    }
    if (left <= 0) return;
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.zcount >= cap) return;
    const rate = (1.5 + d * 2.6) * s.rate * Math.min(1, 0.4 + this.sectorT / 25);
    this.spawnT = 1 / rate;
    // sometimes a whole knot of them at once
    const n = Math.random() < 0.18 ? Math.min(left, 3 + Math.floor(Math.random() * 5)) : 1;
    const mix = s.mix, total = Object.values(mix).reduce((a, b) => a + (b ?? 0), 0);
    for (let i = 0; i < n; i++) {
      let r = Math.random() * total, kind: ZKind = "walker";
      for (const k of ZKINDS) { r -= mix[k] ?? 0; if (r <= 0) { kind = k; break; } }
      this.spawnZed(kind);
    }
  }
  private spawnZed(kind: ZKind, x?: number, z?: number) {
    const kit = this.kits[`z-${kind}`]; const slot = kit.take(); if (slot < 0) return null;
    const d = this.plan.d;
    const zz: Zed = {
      kind, x: x ?? (Math.random() - 0.5) * (ROAD * 2 - 2), y: kind === "crow" ? 4 + Math.random() * 3 : 0, z: z ?? this.sz + 52 + Math.random() * 22, tx: 0,
      hp: 0, max: 0, speed: ZSPEED[kind] * (0.85 + Math.random() * 0.3) * (1 + d * 0.35), alive: true, dying: 0, slot, hitT: 0, atkT: 0.6, frozen: 0, burn: 0, spitT: 2 + Math.random() * 2,
      value: ZCOIN[kind], held: false, fall: 0, yaw: Math.PI + (Math.random() - 0.5) * 0.3,
    };
    zz.tx = zz.x;
    zz.max = zz.hp = ZHP[kind] * (1 + d * 3.2) * this.assist;
    kit.colors(slot, tc.set(SHIRTS[Math.floor(Math.random() * SHIRTS.length)]), tc2.set(PANTS[Math.floor(Math.random() * PANTS.length)]));
    const mode = kind === "crow" ? 3 : kind === "crawler" ? 4 : kind === "runner" ? 1 : 0;
    kit.animate(slot, Math.random() * 6, kind === "runner" ? 11 : kind === "crow" ? 10 : kind === "brute" ? 3.6 : kind === "crawler" ? 6 : 4.2, 1, mode);
    kit.tint(slot, 1, 1, 1);
    this.zeds.push(zz); this.zcount++; this.spawned++;
    return zz;
  }
  private updateZeds(dt: number) {
    for (const b of this.buckets) b.length = 0;
    const front = this.sz + 1.2;
    for (let i = 0; i < this.zeds.length; i++) {
      const z = this.zeds[i];
      const kit = this.kits[`z-${z.kind}`];
      if (!z.alive) {
        z.dying -= dt;
        // fall back, lie still, sink away
        const f = 1 - z.dying / 1.6;
        qq.setFromEuler(ee.set(-Math.min(1, f * 2.2) * 1.45, z.yaw, 0, "YXZ"));
        const sc = z.kind === "crow" ? 1 : 1;
        m4.compose(pp.set(z.x, (z.kind === "crow" ? Math.max(0, z.y - f * 8) : 0) - Math.max(0, f - 0.6) * 1.5, z.z), qq, ss.set(sc, sc, sc)); kit.set(z.slot, m4);
        if (z.dying <= 0) { kit.put(z.slot); z.slot = -1; }
        continue;
      }
      if (z.hitT > 0) { z.hitT -= dt; if (z.hitT <= 0) kit.tint(z.slot, z.frozen > 0 ? 0.6 : 1, z.frozen > 0 ? 0.85 : 1, z.frozen > 0 ? 1.4 : 1); }
      if (z.burn > 0) { z.burn -= dt; this.hurtZed(z, 30 * this.pow * dt, -1); if (Math.random() < 0.3) this.glow.spawn(z.x, 1.2, z.z, 0, 2, 0, 0.3, 1.4, 0xff7a2a); if (!z.alive) continue; }
      if (z.frozen > 0) { z.frozen -= dt; if (z.frozen <= 0) kit.tint(z.slot, 1, 1, 1); }
      else if (!z.held) {
        // shamble down the road, drifting toward the soldiers when close
        const sp = z.speed * (this.sec.kind === "boss" && z.z > this.sz + 30 ? 1.2 : 1);
        if (z.z < this.sz + 28) z.tx = this.nearestSoldierX(z.x);
        if (z.kind === "spitter" && z.z < this.sz + 26 && z.z > this.sz + 18) { z.spitT -= dt; if (z.spitT <= 0) { z.spitT = 2.6 + Math.random() * 1.5 - this.plan.d; this.spit(z); } }
        else z.z -= sp * dt;
        if (z.kind === "crow") { z.y += ((z.z < this.sz + 12 ? 1.4 : 5) - z.y) * Math.min(1, dt * 1.5); }
        z.x += clamp(z.tx - z.x, -1.6 * dt, 1.6 * dt);
        if (z.z <= front) {
          // reached the squad: hold on and claw at it
          if (Math.abs(z.x - this.sx) < 4.2) { z.held = true; z.z = front; }
          else if (z.z < this.sz - 4) { this.leak(z); continue; }
        }
      } else {
        z.atkT -= dt;
        if (z.atkT <= 0 && this.mode === "play") { z.atkT = 0.9; this.bite(z); }
        if (Math.abs(z.x - this.sx) > 4.8) z.held = false;
        z.z = Math.max(z.z, this.sz + 0.8);
      }
      if (z.kind === "bloater" && z.z < this.sz + 2.4) { this.hurtZed(z, 1e9, -1); continue; }
      // the bucket it's in, for the bullets
      const bi = Math.floor((z.z - this.sz + 10) / 3);
      if (bi >= 0 && bi < this.buckets.length) this.buckets[bi].push(z);
      qq.setFromEuler(ee.set(0, z.yaw, 0, "YXZ"));
      m4.compose(pp.set(z.x, z.y, z.z), qq, ss.set(1, 1, 1)); kit.set(z.slot, m4);
    }
    // forget the ones that are gone
    let w = 0; for (let r = 0; r < this.zeds.length; r++) { const z = this.zeds[r]; if (z.alive || z.slot >= 0) this.zeds[w++] = z; } this.zeds.length = w;
  }
  private nearestSoldierX(x: number) { let best = this.sx, bd = 1e9; for (const s of this.squad) if (s.alive) { const d = Math.abs(s.x - x); if (d < bd) { bd = d; best = s.x; } } return best; }
  private leak(z: Zed) {
    // got past the squad: it hurts the line behind
    this.killQuiet(z);
    this.hurtSquad(4 + this.plan.d * 5, false);
  }
  private killQuiet(z: Zed) { z.alive = false; z.dying = 0.01; this.zcount--; }
  private bite(z: Zed) {
    const d = this.plan.d;
    const dmg = (z.kind === "brute" ? 14 : z.kind === "armored" ? 7 : 5) * (1 + d * 1.6) * this.assist;
    this.hurtSquad(dmg, true);
    sfx("bite", { pan: clamp(-(z.x - this.sx) / 8, -0.8, 0.8), rate: 0.9 + Math.random() * 0.2, gain: 0.5 });
    // a recruit on that side can be pulled down
    if (Math.random() < (z.kind === "brute" ? 0.5 : 0.12) * this.assist) this.loseSoldier(z.x);
  }
  private loseSoldier(x: number) {
    let best: Soldier | null = null, bd = 1e9;
    for (const s of this.squad) if (s.alive && !s.leader) { const d = Math.abs(s.x - x) + Math.abs(s.oz) * 0.3; if (d < bd) { bd = d; best = s; } }
    if (!best) return;
    best.alive = false; best.dying = 1.4;
    (best.leader ? this.kits.leader : this.kits.soldier).animate(best.slot, 0, 0, 0, 6);
    this.formation(); sfx("hurt", { gain: 0.6 });
    this.fx.burst(best.x, 1, best.z, 6, 3, 0.6, 0.6, 0x8a1a1a, 6);
  }
  private hurtSquad(dmg: number, contact: boolean) {
    if (this.inv > 0 || this.mode !== "play") return;
    if (this.power.shield > 0) { this.glow.spawn(this.sx, 1.2, this.sz + 1, 0, 0, 0, 0.2, 4, 0x7ac8ff); return; }
    this.hp -= dmg; this.shake = Math.min(1, this.shake + (contact ? 0.08 : 0.2));
    if (this.time - this.hurtEvt > 0.35) { this.hurtEvt = this.time; this.opts.onEvent({ k: "warn", text: "" }); }
    if (this.hp <= 0) this.die();
  }
  private hurtEvt = 0;
  private hurtZed(z: Zed, dmg: number, from: number) {
    if (!z.alive) return;
    // riot shields soak bullets from the front
    if (z.kind === "armored" && from === 0) dmg *= 0.35;
    z.hp -= dmg;
    if (z.hitT <= 0) { this.kits[`z-${z.kind}`].tint(z.slot, 1.9, 1.7, 1.6); z.hitT = 0.07; }
    if (z.hp <= 0) this.killZed(z);
  }
  private killZed(z: Zed) {
    if (!z.alive) return;
    z.alive = false; z.dying = 1.6; this.zcount--;
    this.kits[`z-${z.kind}`].animate(z.slot, 0, 0, 0, 6);
    this.kits[`z-${z.kind}`].tint(z.slot, 0.75, 0.75, 0.75);
    this.kills++; this.sectorKills++; this.opts.onKills?.(this.kills);
    this.combo++; this.comboT = 2.2; if (this.combo % 25 === 0) { this.opts.onEvent({ k: "combo", n: this.combo }); sfx("combo"); }
    this.fx.burst(z.x, 1.1, z.z, 5, 3, 0.5, 0.55, 0x5a7a2a, 7);
    if (Math.random() < 0.3) sfx("splat", { pan: clamp(-(z.x - this.sx) / 9, -0.8, 0.8), rate: 0.9 + Math.random() * 0.25 });
    if (z.kind === "bloater") { this.explode(z.x, z.z, 4.5, 120 * this.pow, true); sfx("pop", { pan: clamp(-(z.x - this.sx) / 9, -0.8, 0.8) }); this.blasts.boom(z.x, 1, z.z, 3, 0, 0, 0, 1); }
    if (z.kind === "brute" || z.kind === "armored") sfx("growl", { rate: 0.7, gain: 0.5 });
    // a coin (or a few)
    if (Math.random() < 0.55 || z.value > 1) this.dropPick("coin", z.x, z.z, Math.max(1, Math.round(z.value * (1 + this.plan.d))));
    if (Math.random() < 0.012) this.dropPick((["medkit", "bomb", "rapid", "double", "shield", "magnet"] as PickKind[])[Math.floor(Math.random() * 6)], z.x, z.z);
  }

  // ---------------------------------------------------------------- shooting
  private fire(dt: number) {
    const g = this.gun, h = heroOf(this.opts.hero), up = this.opts.upgrades;
    const rateK = rateUp(up.rate) * h.rate * (this.power.rapid > 0 ? 1.8 : 1) * this.fireMul;
    const dmg = g.damage * this.pow * dmgUp(up.firepower) * h.dmg * this.dmgMul * (this.power.double > 0 ? 2 : 1);
    const any = this.mode === "attract" ? false : this.zcount > 0 || !!this.boss || this.things.length > 0;
    let beamI = 0;
    for (const s of this.squad) {
      if (!s.alive) continue;
      if (g.kind === "beam" || g.kind === "flame") {
        if (!any) continue;
        // a beam or a stream of fire up the soldier's column
        const reach = g.range, wid = g.kind === "flame" ? 1.3 : 0.7;
        for (const b of this.buckets) for (const z of b) if (z.alive && z.z > s.z && z.z < s.z + reach && Math.abs(z.x - s.x) < wid + (g.kind === "flame" ? (z.z - s.z) * 0.05 : 0)) { this.hurtZed(z, dmg * dt * (s.leader ? 1 : 0.6), 1); if (g.kind === "flame") z.burn = Math.max(z.burn, 1.2); }
        this.hitBoss(s.x, dmg * dt * 0.6, s.z + reach);
        if (g.kind === "flame" && Math.random() < (s.leader ? 0.9 : 0.25)) { const sp = 18 + Math.random() * 8; this.glow.spawn(s.x - 0.3, 1.3, s.z + 1, (Math.random() - 0.5) * 3, Math.random() * 1.5, sp, 0.9, 1.6, Math.random() < 0.5 ? 0xff8a2a : 0xffc04a, 0, 2.2, 0.6); }
        if (g.kind === "beam" && beamI < 12) { m4.compose(pp.set(s.x - 0.3, 1.25, s.z + 0.8), qq.identity(), ss.set(1 + Math.random() * 0.4, 1 + Math.random() * 0.4, reach)); this.beams.setMatrixAt(beamI++, m4); }
        continue;
      }
      s.fireT -= dt;
      if (s.fireT > 0 || !any) continue;
      s.fireT = (1 / (g.rate * rateK)) * (s.leader ? 1 : 1.5 + Math.random() * 0.3);
      if (g.kind === "arc") { this.zap(s, dmg); continue; }
      // aim a touch toward the nearest zombie up the soldier's column
      let ax = 0; let best = 40;
      for (let bi = 3; bi < 22; bi++) { for (const z of this.buckets[bi]) if (z.alive && Math.abs(z.x - s.x) < 3) { const d = z.z - s.z; if (d > 0 && d < best) { best = d; ax = (z.x - s.x) / d; } } if (best < 40) break; }
      for (let k = 0; k < g.pellets; k++) {
        const sp = (Math.random() - 0.5) * g.spread * 2 + (g.pellets > 1 ? (k / (g.pellets - 1) - 0.5) * g.spread * 1.5 : 0);
        this.addBullet(s.x - 0.3, s.z + 1, clamp(ax, -0.25, 0.25) + sp, g.speed, dmg * (s.leader ? 1 : 0.75), g.pierce, g.splash, g.color, g.range / g.speed);
      }
      if (s.leader || Math.random() < 0.35) this.glow.spawn(s.x - 0.3, 1.3, s.z + 1.2, 0, 0, 0, 0.05, 1.1, 0xffd080);
      if (s.leader || Math.random() < 0.15) sfx(`gun_${g.sound}` as HordeSfx, { rate: 0.94 + Math.random() * 0.12, gain: s.leader ? 1 : 0.5, pan: clamp(-(s.x) / 10, -0.6, 0.6) });
    }
    for (let i = beamI; i < 12; i++) this.beams.setMatrixAt(i, HIDE);
    this.beams.instanceMatrix.needsUpdate = true;
    if (g.kind === "flame" && any && Math.random() < dt * 3) sfx("gun_flamer", { gain: 0.5 });
    if (g.kind === "beam" && any && Math.random() < dt * 2.5) sfx("gun_laser", { gain: 0.4 });
  }
  private zap(s: Soldier, dmg: number) {
    const pos = this.arcs.geometry.attributes.position as THREE.BufferAttribute;
    let n = this.arcN, fx = s.x, fz = s.z + 1, fy = 1.3;
    const hit: Zed[] = [];
    for (let j = 0; j < 3; j++) {
      let best: Zed | null = null, bd = j === 0 ? 30 : 9;
      for (const b of this.buckets) for (const z of b) { if (!z.alive || hit.includes(z)) continue; const d = Math.hypot(z.x - fx, z.z - fz); if (d < bd && z.z > s.z) { bd = d; best = z; } }
      if (!best) break;
      hit.push(best);
      if (n < pos.count - 1) { pos.setXYZ(n++, fx, fy, fz); pos.setXYZ(n++, best.x + (Math.random() - 0.5), 1.2, best.z); }
      this.hurtZed(best, dmg * (j === 0 ? 1 : 0.7), 1);
      this.glow.spawn(best.x, 1.2, best.z, 0, 0, 0, 0.2, 2.4, 0xbfd8ff);
      fx = best.x; fz = best.z; fy = 1.2;
    }
    this.arcN = n % (pos.count - 6);
    for (let i = n; i < pos.count; i++) if (i >= this.arcN + 6) pos.setXYZ(i, 0, -999, 0);
    pos.needsUpdate = true; this.arcs.visible = true; this.arcT = 0.1;
    if (s.leader) sfx("gun_tesla", { rate: 0.9 + Math.random() * 0.2, gain: 0.6 });
  }
  private arcN = 0;
  private addBullet(x: number, z: number, dx: number, speed: number, dmg: number, pierce: number, splash: number, color: number, life: number) {
    const i = this.nb; this.nb = (this.nb + 1) % this.bulletN; const j = i * 10, B = this.bullets;
    const l = Math.hypot(dx, 1);
    B[j] = x; B[j + 1] = z; B[j + 2] = (dx / l) * speed; B[j + 3] = (1 / l) * speed; B[j + 4] = life; B[j + 5] = dmg; B[j + 6] = pierce; B[j + 7] = splash; B[j + 8] = color; B[j + 9] = -1;
    this.tracer.setColorAt(i, tc.setHex(color)); if (this.tracer.instanceColor) this.tracer.instanceColor.needsUpdate = true;
  }
  private updateBullets(dt: number) {
    const B = this.bullets, n = this.bulletN;
    for (let i = 0; i < n; i++) {
      const j = i * 10;
      if (B[j + 4] <= 0) continue;
      B[j + 4] -= dt;
      const x0 = B[j], z0 = B[j + 1], x1 = x0 + B[j + 2] * dt, z1 = z0 + B[j + 3] * dt;
      B[j] = x1; B[j + 1] = z1;
      let dead = B[j + 4] <= 0;
      if (!dead) {
        // zombies in the buckets this step crosses
        const b0 = Math.max(0, Math.floor((Math.min(z0, z1) - this.sz + 10) / 3)), b1 = Math.min(this.buckets.length - 1, Math.floor((Math.max(z0, z1) - this.sz + 10) / 3) + 1);
        for (let bi = b0; bi <= b1 && !dead; bi++) for (const z of this.buckets[bi]) {
          if (!z.alive || z.slot === B[j + 9]) continue;
          const r = ZRAD[z.kind];
          if (z.z < Math.min(z0, z1) - r || z.z > Math.max(z0, z1) + r) continue;
          const t = clamp((z.z - z0) / ((z1 - z0) || 1), 0, 1), ex = x0 + (x1 - x0) * t - z.x;
          if (Math.abs(ex) > r) continue;
          this.hurtZed(z, B[j + 5], 0);
          if (B[j + 7] > 0) { this.explode(x1, z1, B[j + 7], B[j + 5] * 0.6, false); this.blasts.boom(x1, 1, z1, 2.2); sfx("boom", { gain: 0.35 }); }
          if (Math.random() < 0.4) this.fx.spawn(x1, 1.1, z1, (Math.random() - 0.5) * 3, 1.5, 2, 0.35, 0.5, 0x6a8a3a, 6);
          if (B[j + 6] > 0) { B[j + 6]--; B[j + 9] = z.slot; } else { dead = true; break; }
        }
        // the boss, crates, barrels, cages, gates
        if (!dead && this.boss && this.boss.alive && z1 > this.boss.z - BOSS_SIZE[this.boss.kind] && Math.abs(x1 - this.boss.x) < BOSS_SIZE[this.boss.kind] + 1) { this.hitBoss(x1, B[j + 5], z1); dead = true; }
        if (!dead) for (const t of this.things) if (t.alive && Math.abs(t.z - z1) < 1.2 && Math.abs(t.x - x1) < (t.kind === "cage" ? 1.3 : 0.8)) { this.hitThing(t, B[j + 5]); dead = true; break; }
      }
      if (dead) { B[j + 4] = 0; this.tracer.setMatrixAt(i, HIDE); continue; }
      v1.set(B[j + 2], 0, B[j + 3]).normalize(); qq.setFromUnitVectors(v2.set(0, 0, 1), v1);
      m4.compose(pp.set(x1, 1.25, z1), qq, ss.set(1, 1, 1)); this.tracer.setMatrixAt(i, m4);
    }
    this.tracer.instanceMatrix.needsUpdate = true;
    if (this.arcT > 0) { this.arcT -= dt; if (this.arcT <= 0) this.arcs.visible = false; }
  }
  private explode(x: number, z: number, r: number, dmg: number, hurtsSquad: boolean) {
    for (const b of this.buckets) for (const q of b) { if (!q.alive) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < r + ZRAD[q.kind]) this.hurtZed(q, dmg * (1 - (d / (r + 1)) * 0.5), 1); }
    if (hurtsSquad && Math.abs(x - this.sx) < r && Math.abs(z - this.sz) < r) this.hurtSquad(18 + this.plan.d * 20, false);
    if (this.boss && this.boss.alive && Math.abs(z - this.boss.z) < r + 4 && Math.abs(x - this.boss.x) < r + BOSS_SIZE[this.boss.kind]) this.hitBoss(x, dmg * 0.6, z);
    for (const t of this.things) if (t.alive && Math.hypot(t.x - x, t.z - z) < r + 1) this.hitThing(t, dmg);
  }

  // ---------------------------------------------------------------- the road: gates, crates, barrels, cages, pickups
  private roadside(dt: number) {
    const k = this.sec.kind;
    if (k === "siege" || k === "boss") return;
    this.gateT -= dt; this.crateT -= dt; this.cageT -= dt;
    if (this.gateT <= 0) { this.gateT = 20 + Math.random() * 8; this.placeGates(); }
    if (this.crateT <= 0) { this.crateT = 9 + Math.random() * 6; this.placeThing(Math.random() < 0.55 ? "barrel" : "crate"); }
    if (this.cageT <= 0) { this.cageT = k === "rescue" ? 4 + Math.random() * 3 : 26 + Math.random() * 14; this.placeThing("cage"); }
  }
  private placeThing(kind: Thing["kind"]) {
    const kit = this.kits[kind]; const slot = kit.take(); if (slot < 0) return;
    const t: Thing = { kind, x: (Math.random() - 0.5) * (ROAD * 2 - 4), z: this.sz + 80, hp: (kind === "cage" ? 80 : kind === "crate" ? 50 : 20) * (1 + this.plan.d * 2), slot, alive: true };
    qq.setFromEuler(ee.set(0, Math.random() * 6, 0)); m4.compose(pp.set(t.x, 0, t.z), qq, ss.set(1, 1, 1)); kit.set(slot, m4);
    this.things.push(t);
  }
  private hitThing(t: Thing, dmg: number) {
    t.hp -= dmg;
    if (t.hp > 0) return;
    t.alive = false; this.kits[t.kind].put(t.slot); t.slot = -1;
    if (t.kind === "barrel") { this.explode(t.x, t.z, 6, 260 * this.pow, false); this.blasts.boom(t.x, 1, t.z, 5); sfx("boom", { pan: clamp(-(t.x - this.sx) / 9, -0.8, 0.8) }); this.shake = Math.min(1, this.shake + 0.3); }
    else if (t.kind === "crate") {
      sfx("crate"); this.blasts.debris(t.x, 1, t.z, 0, 6, 0, 0.5, 0xb8884a); this.blasts.debris(t.x, 1, t.z, 3, 5, 1, 0.4, 0xb8884a);
      const r = Math.random();
      const what: PickKind = r < 0.2 ? "medkit" : r < 0.38 ? "bomb" : r < 0.5 ? "rapid" : r < 0.62 ? "double" : r < 0.72 ? "shield" : r < 0.8 ? "magnet" : r < 0.86 ? "life" : "recruit";
      if (Math.random() < 0.35) this.giveWeapon(); else this.dropPick(what, t.x, t.z);
      for (let i = 0; i < 4; i++) this.dropPick("coin", t.x + (Math.random() - 0.5) * 2, t.z + Math.random() * 2, 2 + Math.round(this.plan.d * 4));
    } else {
      // a cage: the survivors run to join the squad
      sfx("cage"); this.blasts.debris(t.x, 1.5, t.z, 0, 5, 0, 0.3, 0x9a9a9a);
      const n = 1 + Math.floor(Math.random() * 2) + (this.sec.kind === "rescue" ? 1 : 0);
      let added = 0; for (let i = 0; i < n; i++) if (this.addSoldier()) added++;
      if (added) { this.pops.push({ x: t.x, y: 3, z: t.z, t: 1.4, text: `+${added} squad`, color: "#5AE8D8" }); sfx("recruit"); this.opts.onEvent({ k: "pickup", what: "recruit" }); }
    }
  }
  private giveWeapon() {
    const owned = this.opts.gun, pool: GunId[] = (["smg", "shotgun", "minigun", "rocket", "flamer", "laser", "tesla"] as GunId[]).filter((g) => g !== owned);
    const g = pool[Math.floor(Math.random() * Math.min(pool.length, 3 + Math.floor(this.plan.d * 5)))];
    this.tempGun = g; this.power.weapon = POWER_SECS.weapon; sfx("power");
    this.opts.onEvent({ k: "pickup", what: `gun:${gunOf(g).name}` });
  }
  private placeGates() {
    const d = this.plan.d;
    const n = () => 1 + Math.floor(Math.random() * (2 + d * 4));
    type Opt = { label: string; good: boolean; apply: () => void };
    const good: (() => Opt)[] = [
      () => { const k = n(); return { label: `+${k} squad`, good: true, apply: () => { let a = 0; for (let i = 0; i < k; i++) if (this.addSoldier()) a++; if (a) sfx("recruit"); } }; },
      () => ({ label: "Fire rate +15%", good: true, apply: () => { this.fireMul = Math.min(2.5, this.fireMul + 0.15); } }),
      () => ({ label: "Damage +15%", good: true, apply: () => { this.dmgMul = Math.min(2.5, this.dmgMul + 0.15); } }),
      () => ({ label: "+1 bomb", good: true, apply: () => { this.bombs = Math.min(bombCap(this.opts.upgrades.bombs) + 2, this.bombs + 1); this.opts.onBombs(this.bombs); } }),
      () => ({ label: "Heal 40%", good: true, apply: () => { this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.4); } }),
      () => ({ label: "New gun!", good: true, apply: () => this.giveWeapon() }),
      () => ({ label: "Shield 8s", good: true, apply: () => { this.power.shield = POWER_SECS.shield; } }),
    ];
    const bad: (() => Opt)[] = [
      () => { const k = 1 + Math.floor(Math.random() * 2); return { label: `-${k} squad`, good: false, apply: () => { for (let i = 0; i < k; i++) this.loseSoldier(this.sx); } }; },
      () => ({ label: "Fire rate -10%", good: false, apply: () => { this.fireMul = Math.max(0.6, this.fireMul - 0.1); } }),
    ];
    const a = good[Math.floor(Math.random() * good.length)]();
    let b = (this.stage > 6 && Math.random() < 0.3 ? bad[Math.floor(Math.random() * bad.length)] : good[Math.floor(Math.random() * good.length)])();
    if (b.label === a.label) b = good[0]();
    const z = this.sz + 85;
    for (const [x, o] of [[4.5, a], [-4.5, b]] as const) {
      const slot = this.kits.gate.take(), pslot = this.kits.panel.take();
      m4.compose(pp.set(x, 0, z), qq.identity(), ss.set(1, 1, 1)); this.kits.gate.set(slot, m4);
      m4.compose(pp.set(x, 1.8, z), qq.identity(), ss.set(1, 1, 1)); this.kits.panel.set(pslot, m4);
      this.kits.panel.tint(pslot, o.good ? 0.3 : 1, o.good ? 0.9 : 0.3, o.good ? 0.5 : 0.3);
      this.gates.push({ x, z, label: o.label, good: o.good, apply: o.apply, slot, pslot, done: false });
    }
  }
  private dropPick(kind: PickKind, x: number, z: number, value = 0) {
    const slot = this.kits[`pick-${kind}`].take(); if (slot < 0) return;
    this.picks.push({ kind, x, y: 1, z, slot, t: 0, value, vx: (Math.random() - 0.5) * 3, vy: 4 + Math.random() * 2, vz: (Math.random() - 0.3) * 2 });
  }
  private updatePicks(dt: number) {
    const mag = magnetR(this.opts.upgrades.magnet) + (this.power.magnet > 0 ? 30 : 0);
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const k = this.picks[i]; k.t += dt;
      if (k.y > 0.8 || k.vy > 0) { k.vy -= 14 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; if (k.y < 0.8) { k.y = 0.8; k.vy = 0; k.vx = 0; k.vz = 0; } }
      const dx = this.sx - k.x, dz = this.sz - k.z, d = Math.hypot(dx, dz);
      if ((k.kind === "coin" || this.power.magnet > 0) && d < mag) { const sp = Math.min(d, (12 + this.adv) * dt * (1 + (mag - d) / mag * 2)); k.x += (dx / (d || 1)) * sp; k.z += (dz / (d || 1)) * sp; }
      if (this.mode !== "down" && Math.abs(dx) < (k.kind === "coin" ? 2.6 : 2.2) && dz > -1.5 && dz < 1.5) { this.take(k); this.kits[`pick-${k.kind}`].put(k.slot); this.picks.splice(i, 1); continue; }
      if (k.z < this.sz - 8 || k.t > 40) { this.kits[`pick-${k.kind}`].put(k.slot); this.picks.splice(i, 1); continue; }
      qq.setFromEuler(ee.set(0, k.t * 3, 0)); const s = Math.min(1, k.t * 4) * (k.kind === "coin" ? 0.8 : 1.1);
      m4.compose(pp.set(k.x, k.y + Math.sin(k.t * 3) * 0.12, k.z), qq, ss.set(s, s, s)); this.kits[`pick-${k.kind}`].set(k.slot, m4);
    }
    // gates: passing through one applies it
    for (const g of this.gates) {
      if (!g.done && g.z < this.sz + 0.5) {
        g.done = true;
        if (Math.abs(this.sx - g.x) < 3.4) { g.apply(); sfx(g.good ? "gate" : "gate_bad"); this.opts.onEvent({ k: "gate", text: g.label, good: g.good }); this.glow.burst(g.x, 2, g.z, 16, 6, 0.5, 1, g.good ? 0x7af0a0 : 0xff5a5a); }
      }
    }
    for (let i = this.gates.length - 1; i >= 0; i--) { const g = this.gates[i]; if (g.z < this.sz - 10) { this.kits.gate.put(g.slot); this.kits.panel.put(g.pslot); this.gates.splice(i, 1); } }
  }
  private take(k: Drop) {
    switch (k.kind) {
      case "coin": this.addCoins(Math.max(1, k.value)); if (Math.random() < 0.5) sfx("coin", { rate: 1 + Math.min(0.4, this.combo * 0.005) }); return;
      case "life": this.lives = Math.min(MAX_LIVES, this.lives + 1); this.opts.onLives(this.lives); sfx("life"); break;
      case "medkit": this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.45); sfx("medkit"); break;
      case "bomb": this.bombs = Math.min(bombCap(this.opts.upgrades.bombs) + 2, this.bombs + 2); this.opts.onBombs(this.bombs); sfx("power"); break;
      case "recruit": { let a = 0; for (let i = 0; i < 2; i++) if (this.addSoldier()) a++; if (a) sfx("recruit"); break; }
      default: { const id = k.kind as PowerId; this.power[id] = POWER_SECS[id]; sfx(id === "shield" ? "shield" : "power"); }
    }
    this.glow.burst(k.x, 1, k.z, 12, 5, 0.5, 0.8, 0xfff0a0);
    this.opts.onEvent({ k: "pickup", what: k.kind });
  }
  private updateThings() {
    for (let i = this.things.length - 1; i >= 0; i--) { const t = this.things[i]; if (!t.alive) { this.things.splice(i, 1); continue; } if (t.z < this.sz - 6) { this.kits[t.kind].put(t.slot); this.things.splice(i, 1); } }
  }
  private addCoins(n: number) { this.coins += n; this.opts.onCoins(this.coins); }

  // ---------------------------------------------------------------- special weapons
  useSpecial() {
    if (this.mode !== "play" || this.bombs <= 0) return;
    const sp = specialOf(this.opts.special), d = this.plan.d, dmg = sp.damage * this.pow * (this.opts.hero === "dex" ? 1.25 : 1);
    this.bombs--; this.opts.onBombs(this.bombs);
    // aim at the thickest knot of zombies ahead
    let bx = this.sx, bz = this.sz + 24, bn = 0;
    for (let bi = 4; bi < 30; bi++) for (const z of this.buckets[bi]) { if (!z.alive) continue; let n = 0; for (const q of this.buckets[bi]) if (q.alive && Math.abs(q.x - z.x) < 4) n++; if (n > bn) { bn = n; bx = z.x; bz = z.z; } }
    if (this.boss && this.boss.alive && bn < 4) { bx = this.boss.x; bz = this.boss.z - 2; }
    void d;
    switch (sp.id) {
      case "grenade": this.throwShell("grenade", bx, bz, sp.radius, dmg); sfx("grenade"); break;
      case "airstrike": this.airT = 1.6; this.airX = bx; sfx("airstrike"); { const slot = this.kits.plane.take(); this.shells.push({ x: bx, y: 22, z: this.sz - 40, vx: 0, vy: 0, vz: 60, t: 3, kind: "air", slot, r: sp.radius, dmg }); } break;
      case "napalm": for (let i = -2; i <= 2; i++) this.throwShell("grenade", i * 3.6, this.sz + 26, 4, dmg * 0.4); this.zones.push({ x: 0, z: this.sz + 26, r: 3.5, w: ROAD, t: 6, kind: "fire", dps: dmg * 0.5, slot: -1 }); sfx("napalm"); break;
      case "freeze": for (const b of this.buckets) for (const z of b) if (z.alive && z.z < this.sz + 45) { z.frozen = 5; this.kits[`z-${z.kind}`].tint(z.slot, 0.6, 0.85, 1.4); this.hurtZed(z, dmg, 1); } this.glow.burst(this.sx, 2, this.sz + 15, 40, 20, 0.8, 2, 0xbfe8ff); sfx("freeze"); this.world.flash = 0.4; break;
      case "mortar": for (let i = 0; i < 12; i++) window.setTimeout(() => { if (this.mode === "play") this.throwShell("mortar", (Math.random() - 0.5) * (ROAD * 2 - 2), this.sz + 15 + Math.random() * 40, sp.radius, dmg); }, i * 220); sfx("mortar"); break;
      case "nuke": {
        this.world.flash = 1.5; this.shake = 1.2; sfx("nuke");
        for (const b of this.buckets) for (const z of b) if (z.alive) this.hurtZed(z, dmg * 4, 1);
        if (this.boss && this.boss.alive) for (const s of this.boss.spots) if (s.hp > 0) { s.hp -= s.max * 0.3; if (s.hp <= 0) this.popSpot(s); }
        for (let i = 0; i < 10; i++) this.blasts.boom(this.sx + (Math.random() - 0.5) * 16, 2, this.sz + 15 + Math.random() * 40, 6);
        this.killCam(); break;
      }
    }
    this.opts.onEvent({ k: "pickup", what: `special:${sp.name}` });
  }
  private throwShell(kind: "grenade" | "mortar", x: number, z: number, r: number, dmg: number) {
    const slot = this.kits.shell.take();
    const T = kind === "mortar" ? 1.2 : 0.9, sx = kind === "mortar" ? x : this.sx, sz = kind === "mortar" ? z - 4 : this.sz + 1, sy = kind === "mortar" ? 25 : 2;
    this.shells.push({ x: sx, y: sy, z: sz, vx: (x - sx) / T, vy: kind === "mortar" ? -20 : (0 - sy + 0.5 * 18 * T * T) / T, vz: (z - sz) / T, t: T, kind, slot, r, dmg });
  }
  private spit(z: Zed) {
    const tx = this.sx + (Math.random() - 0.5) * 2, tz = this.sz + 0.5, T = 1.1;
    const slot = this.kits.shell.take();
    this.shells.push({ x: z.x, y: 1.6, z: z.z, vx: (tx - z.x) / T, vy: (0 - 1.6 + 0.5 * 18 * T * T) / T, vz: (tz - z.z) / T, t: T, kind: "acid", slot, r: 2.2, dmg: 10 + this.plan.d * 14 });
    this.addZone("warn", tx, tz, 2.4, 2.4, T);
    sfx("spit", { pan: clamp(-(z.x - this.sx) / 9, -0.8, 0.8) });
  }
  private addZone(kind: Zone["kind"], x: number, z: number, r: number, w: number, t: number, dps = 0) {
    const kit = kind === "warn" ? this.kits.warn : this.kits.puddle; const slot = kit.take();
    if (slot >= 0) { m4.compose(pp.set(x, 0.06, z), qq.identity(), ss.set(kind === "warn" ? w * 2 : r, 1, kind === "warn" ? r * 2 : r)); kit.set(slot, m4); }
    this.zones.push({ x, z, r, w, t, kind, dps, slot });
  }
  private updateShells(dt: number) {
    if (this.airT > 0) { this.airT -= dt; }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.t -= dt;
      if (s.kind === "air") {
        // the bomber sweeps up the road dropping a line of bombs
        s.z += s.vz * dt;
        if (s.slot >= 0) { qq.identity(); m4.compose(pp.set(s.x, s.y, s.z), qq, ss.set(1, 1, 1)); this.kits.plane.set(s.slot, m4); }
        if (s.z > this.sz + 10 && s.z < this.sz + 70 && Math.floor(s.z / 7) !== Math.floor((s.z - s.vz * dt) / 7)) { this.blasts.boom(s.x + (Math.random() - 0.5) * 3, 1, s.z, 5); this.explode(s.x, s.z, s.r, s.dmg, false); sfx("boom", { gain: 0.6 }); this.shake = Math.min(1, this.shake + 0.15); }
        if (s.t <= 0) { this.kits.plane.put(s.slot); this.shells.splice(i, 1); }
        continue;
      }
      s.vy -= 18 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const key = s.kind === "rock" ? "rock" : "shell";
      if (s.slot >= 0) { qq.setFromEuler(ee.set(s.t * 6, s.t * 3, 0)); m4.compose(pp.set(s.x, s.y, s.z), qq, ss.set(s.kind === "acid" ? 0.7 : 1, s.kind === "acid" ? 0.7 : 1, s.kind === "acid" ? 0.7 : 1)); this.kits[key].set(s.slot, m4); }
      if (s.kind === "acid") this.glow.spawn(s.x, s.y, s.z, 0, 0, 0, 0.2, 1, 0x9af05a);
      if (s.y <= 0.2) {
        this.kits[key].put(s.slot);
        if (s.kind === "acid") { this.addZone("acid", s.x, s.z, s.r, s.r, 3, s.dmg); sfx("acid", { gain: 0.6 }); this.glow.burst(s.x, 0.4, s.z, 10, 4, 0.4, 0.8, 0x9af05a); }
        else if (s.kind === "rock") { this.blasts.boom(s.x, 1, s.z, 4, 0, 0, 0, 2); if (Math.abs(s.x - this.sx) < s.r + 1 && Math.abs(s.z - this.sz) < s.r + 1) { this.hurtSquad(s.dmg, false); this.loseSoldier(s.x); } this.explode(s.x, s.z, s.r, 200, false); sfx("boom"); this.shake = Math.min(1.2, this.shake + 0.5); }
        else { this.blasts.boom(s.x, 1, s.z, s.r * 0.6); this.explode(s.x, s.z, s.r, s.dmg, false); sfx("boom", { gain: 0.7, pan: clamp(-(s.x - this.sx) / 9, -0.8, 0.8) }); this.shake = Math.min(1, this.shake + 0.2); }
        this.shells.splice(i, 1);
      }
    }
  }
  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]; z.t -= dt;
      if (z.kind === "acid") {
        if (Math.abs(this.sx - z.x) < z.r && Math.abs(this.sz - z.z) < z.r + 1) this.hurtSquad(z.dps * dt, true);
        if (Math.random() < 0.2) this.glow.spawn(z.x + (Math.random() - 0.5) * z.r, 0.3, z.z + (Math.random() - 0.5) * z.r, 0, 1, 0, 0.5, 0.8, 0x9af05a);
      } else if (z.kind === "fire") {
        z.z += this.adv * dt * 0.0;
        for (const b of this.buckets) for (const q of b) if (q.alive && Math.abs(q.z - z.z) < z.r) { this.hurtZed(q, z.dps * dt, 1); q.burn = Math.max(q.burn, 1); }
        if (Math.random() < 0.9) { const x = (Math.random() - 0.5) * ROAD * 2; this.glow.spawn(x, 0.6, z.z + (Math.random() - 0.5) * 2, 0, 3 + Math.random() * 3, 0, 0.6, 2.2, Math.random() < 0.5 ? 0xff7a2a : 0xffb040); if (Math.random() < 0.3) this.fx.spawn(x, 2, z.z, 0, 2, 0, 1.6, 3, 0x3a3a3a, -0.5, 2, 0.3, 0.5); }
      }
      if (z.t <= 0) { if (z.slot >= 0) (z.kind === "warn" ? this.kits.warn : this.kits.puddle).put(z.slot); this.zones.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- the boss
  private updateBoss(dt: number) {
    const b = this.boss; if (!b) return;
    const kit = this.kits[`boss-${b.kind}`], S = BOSS_SIZE[b.kind];
    if (!b.alive) {
      b.dying -= dt; b.y -= dt * 2.2;
      if (Math.random() < 0.5) this.blasts.ball1(b.x + (Math.random() - 0.5) * 6, 2 + Math.random() * 6, b.z + (Math.random() - 0.5) * 4, 0, 3, 0, 2, 1, Math.random() < 0.5 ? 0 : 2);
      if (b.dying <= 0) { kit.put(b.slot); for (const s of b.spots) this.kits.spot.put(s.slot); this.boss = null; return; }
    } else {
      // rise (the worm), stride in, stop in front of the squad and fight
      if (b.rise < 1) { b.rise = Math.min(1, b.rise + dt * 0.35); b.y = -12 + b.rise * 12; if (Math.random() < 0.6) this.fx.spawn(b.x + (Math.random() - 0.5) * 8, 0.5, b.z + (Math.random() - 0.5) * 6, 0, 3, 0, 1.4, 4, 0x7a6a5a, -1, 2, 0.3, 0.7); }
      const stop = this.sz + 20;
      if (b.z > stop) b.z -= (b.kind === "dozer" ? 4 : 2.2) * dt;
      b.x += (this.sx * 0.5 - b.x) * Math.min(1, dt * 0.3);
      b.stomp -= dt;
      if (b.stomp <= 0 && b.z > stop + 1) { b.stomp = b.kind === "dozer" ? 0.4 : 1.1; this.shake = Math.min(0.6, this.shake + 0.15); if (b.kind !== "worm") sfx("stomp", { gain: 0.6 }); }
      b.atkT -= dt;
      if (b.atkT <= 0 && this.mode === "play" && b.z < stop + 30) this.bossAttack(b);
    }
    qq.setFromEuler(ee.set(0, Math.PI, 0)); m4.compose(pp.set(b.x, b.y, b.z), qq, ss.set(1, 1, 1)); kit.set(b.slot, m4);
    // the glowing weak spots ride on the boss and pulse
    for (const s of b.spots) {
      if (s.slot < 0) continue;
      if (s.hp <= 0) { this.kits.spot.set(s.slot, HIDE); continue; }
      const pul = 0.75 + Math.sin(this.time * 6 + s.x) * 0.15;
      m4.compose(pp.set(b.x - s.x, b.y + s.y, b.z - s.z), qq, ss.set(pul, pul, pul)); this.kits.spot.set(s.slot, m4);
      if (Math.random() < 0.08) this.glow.spawn(b.x - s.x, b.y + s.y, b.z - s.z, 0, 0, 0, 0.3, 2.2, 0xb8ff6a);
    }
    void S;
  }
  private bossAttack(b: NonNullable<Game["boss"]>) {
    const d = this.plan.d, r = Math.random();
    b.atkT = 4.2 - d * 1.6 + Math.random();
    if (r < 0.4) {
      // a slam: one third of the road, marked in red first
      const lane = Math.floor(Math.random() * 3) - 1, x = lane * 6;
      this.addZone("warn", x, this.sz + 1, 2.6, 3, 1.3);
      sfx("warn", { gain: 0.6 }); this.opts.onEvent({ k: "warn", text: "Move!" });
      window.setTimeout(() => { if (!this.boss || this.mode !== "play") return; this.blasts.boom(x, 0.5, this.sz + 1, 4, 0, 0, 0, 2); this.shake = 1; sfx("stomp"); if (Math.abs(this.sx - x) < 3.2) { this.hurtSquad(this.maxHp * 0.22 * this.assist, false); this.loseSoldier(x); this.loseSoldier(x); } }, 1300);
    } else if (r < 0.75) {
      // a throw: a boulder arcs at you
      const tx = this.sx, tz = this.sz + 0.5, T = 1.4, slot = this.kits.rock.take();
      this.shells.push({ x: b.x, y: 8, z: b.z - 2, vx: (tx - b.x) / T, vy: (0 - 8 + 0.5 * 18 * T * T) / T, vz: (tz - b.z + 2) / T, t: T, kind: "rock", slot, r: 2.8, dmg: (24 + d * 40) * this.assist });
      this.addZone("warn", tx, tz, 2.8, 2.8, T); sfx("throw");
    } else {
      // a roar that brings the horde
      sfx("roar"); this.shake = 0.6;
      for (let i = 0; i < 6 + Math.round(d * 8); i++) this.spawnZed(Math.random() < 0.7 ? "walker" : "runner", (Math.random() - 0.5) * 16, b.z - 4 - Math.random() * 6);
    }
  }
  private hitBoss(x: number, dmg: number, z: number) {
    const b = this.boss; if (!b || !b.alive || b.rise < 1 || z < b.z - BOSS_SIZE[b.kind] - 2) return;
    // the bullet goes to the nearest weak spot still glowing
    let best: (typeof b.spots)[number] | null = null, bd = 1e9;
    for (const s of b.spots) if (s.hp > 0) { const d = Math.abs(b.x - s.x - x); if (d < bd) { bd = d; best = s; } }
    if (!best) return;
    // its hide is thick: a fifth of the damage gets through
    best.hp -= dmg * 0.2;
    if (Math.random() < 0.3) this.glow.spawn(b.x - best.x, b.y + best.y, b.z - best.z, (Math.random() - 0.5) * 4, 2, 0, 0.2, 1.2, 0xb8ff6a);
    if (best.hp <= 0) this.popSpot(best);
  }
  private popSpot(s: { x: number; y: number; z: number; hp: number; slot: number }) {
    const b = this.boss!; s.hp = 0;
    this.blasts.boom(b.x - s.x, b.y + s.y, b.z - s.z, 4); sfx("pop"); sfx("roar", { gain: 0.5, rate: 1.2 });
    this.addCoins(Math.round(20 + this.plan.d * 40));
    if (b.spots.every((q) => q.hp <= 0)) {
      b.alive = false; b.dying = 3.5; this.sectorKills = this.sec.goal; this.bossBeaten = true;
      this.opts.onEvent({ k: "bossDown", name: this.plan.boss.name }); sfx("boom_big");
      const coins = Math.round(150 + this.plan.d * 500); this.addCoins(coins); this.pops.push({ x: b.x, y: 8, z: b.z, t: 2, text: `+${coins}`, color: "#FFD44A" });
      for (const q of this.zeds) if (q.alive) this.hurtZed(q, 1e9, 1);
      this.killCam();
    }
  }
  private bossBeaten = false;
  private killCam() { if (this.reduced) return; this.killCamT = 1.4; this.startCine("kill", 1.4); }

  // ---------------------------------------------------------------- lives, sectors, stages
  private die() {
    this.lives--; this.opts.onLives(Math.max(0, this.lives));
    this.mode = "down"; this.deadT = 2.6; this.startCine("down", 2.6);
    sfx("hurt"); this.opts.onEvent({ k: "down", lives: this.lives });
  }
  private respawn() {
    if (this.lives <= 0) {
      this.opts.onEvent({ k: "fail", why: "The squad was overrun" }); sfx("fail");
      this.lives = START_LIVES; this.opts.onLives(this.lives); this.assist = Math.max(0.45, this.assist * 0.8);
      this.restartSector(); return;
    }
    // back on their feet: a shockwave clears the zombies close by
    this.hp = this.maxHp; this.inv = 3;
    for (const z of this.zeds) if (z.alive && z.z < this.sz + 16) this.hurtZed(z, 1e9, 1);
    this.glow.burst(this.sx, 1, this.sz + 2, 30, 18, 0.6, 2, 0x9ae8ff);
    if (this.aliveCount() === 0) this.buildSquad(1);
    this.mode = "play"; this.cine = null; sfx("respawn");
  }
  restartSector() { this.buildSquad(startSquad(this.opts.upgrades.squad) + Math.floor(this.plan.d * 8)); this.setupSector("intro"); this.sectorEvent(); this.startCine("sector", 2); }
  private checkSector() {
    if (this.mode !== "play") return;
    if (this.sec.kind === "boss" ? !this.bossBeaten : this.sectorKills < this.sec.goal) return;
    // the sector is won: the stragglers drop
    for (const z of this.zeds) if (z.alive) this.hurtZed(z, 1e9, 1);
    const bonus = Math.round(15 + this.plan.d * 40); this.addCoins(bonus);
    if (this.sectorI >= this.plan.sectors.length - 1) {
      const sc = Math.round(80 + this.plan.d * 260); this.addCoins(sc);
      this.mode = "stageEnd"; this.endT = 5; this.startCine("end", 5);
      this.opts.onEvent({ k: "stageDone", n: this.stage, name: this.plan.name, coins: sc + bonus }); sfx("stage_clear");
    } else {
      this.mode = "sectorEnd"; this.endT = 2.2;
      this.opts.onEvent({ k: "sectorDone", no: this.sectorI + 1, coins: bonus }); sfx("sector_clear");
    }
    this.inv = 99;
  }
  private advance() {
    if (this.mode === "stageEnd") { this.load(this.stage + 1, 0, "intro"); return; }
    this.sectorI++; this.assist = 1;
    this.setupSector("intro"); this.sectorEvent();
    this.startCine(this.sec.kind === "boss" ? "boss" : "sector", this.sec.kind === "boss" ? 3.4 : 2);
    sfx("sector");
  }

  // ---------------------------------------------------------------- the camera
  private startCine(kind: NonNullable<Game["cine"]>["kind"], dur: number) {
    this.cine = { kind, t: 0, dur, at: new THREE.Vector3(this.sx, 0, this.sz), side: Math.random() < 0.5 ? 1 : -1 };
    if (kind === "intro" || kind === "sector" || kind === "boss") this.mode = this.mode === "attract" ? "attract" : "intro";
  }
  private cinematics(rdt: number) {
    const c = this.cine; if (!c) return;
    c.t += rdt;
    if (c.t >= c.dur) { this.cine = null; if (this.mode === "intro") { this.mode = "play"; this.inv = 1.5; } }
  }
  private updateCamera(rdt: number) {
    const cam = this.camera, c = this.cine, portrait = this.h > this.w * 1.05;
    this.shake = Math.max(0, this.shake - rdt * 2.2);
    // the ride: high behind the squad, looking up the road at the horde
    const H = portrait ? 13 : 9.6, D = portrait ? 11 : 12.5, F = portrait ? 22 : 21;
    let px = this.sx * 0.45, py = H, pz = this.sz - D, lx = this.sx * 0.3, ly = 0.5, lz = this.sz + F, fov = portrait ? 66 : 55, k = Math.min(1, rdt * 5);
    if (this.mode === "attract") { const a = this.time * 0.18; px = this.sx + Math.sin(a) * 7; py = 3.2; pz = this.sz + 6 + Math.cos(a) * 3; lx = this.sx; ly = 1.4; lz = this.sz; fov = portrait ? 62 : 46; k = 1; }
    if (c) {
      const u = Math.min(1, c.t / c.dur), e = u * u * (3 - 2 * u);
      if (c.kind === "intro") {
        // a drone shot: from high up the road, looking back at the squad, swinging down behind them
        const sx = this.sx + c.side * (1 - e) * 16;
        px = sx + (px - sx) * e; py = 26 * (1 - e) + py * e; pz = this.sz + 45 * (1 - e) + pz * e;
        lx = this.sx; ly = 1 + (1 - e) * 0; lz = this.sz + (lz - this.sz) * e; fov = 56 + (fov - 56) * e; k = 1;
      } else if (c.kind === "sector") {
        // low beside the squad, then up and behind
        const a = (1 - e);
        px = this.sx + c.side * a * 9 + px * e * 0; py = 1.6 * a + H * e; pz = this.sz + 2 * a + (this.sz - D) * e; lz = this.sz + 6 * a + F * e; ly = 1.4 * a + 0.5 * e; k = 1;
      } else if (c.kind === "boss" && this.boss) {
        // look up at the boss
        const t = Math.sin(u * Math.PI);
        lx += (this.boss.x - lx) * t; ly += (this.boss.y + 7 - ly) * t; lz += (this.boss.z - lz) * t; py -= 4 * t; pz -= 2 * t; fov -= 6 * t;
      } else if (c.kind === "kill") {
        py += 5; pz -= 6; fov += 8; k = Math.min(1, rdt * 3);
      } else if (c.kind === "down") {
        const a = c.t * 0.5; px = this.sx + Math.sin(a) * 9; py = 6; pz = this.sz + Math.cos(a) * 9; lx = this.sx; ly = 1; lz = this.sz; fov = 50; k = Math.min(1, rdt * 3);
      } else if (c.kind === "end") {
        const a = e * 2.6 * c.side; px = this.sx + Math.sin(a + Math.PI) * 10; py = 4; pz = this.sz + Math.cos(a + Math.PI) * 10; lx = this.sx; ly = 1.4; lz = this.sz; fov = 50; k = Math.min(1, rdt * 4);
      }
    }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * k;
    this.camLook.x += (lx - this.camLook.x) * k; this.camLook.y += (ly - this.camLook.y) * k; this.camLook.z += (lz - this.camLook.z) * k;
    const sh = this.reduced ? 0 : this.shake * this.shake;
    cam.position.set(this.camPos.x + (Math.random() - 0.5) * sh * 0.8, this.camPos.y + (Math.random() - 0.5) * sh * 0.6, this.camPos.z + (Math.random() - 0.5) * sh * 0.5);
    cam.lookAt(this.camLook);
    this.fov += (fov - this.fov) * Math.min(1, rdt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.05) { cam.fov = this.fov; cam.updateProjectionMatrix(); this.fx.setScale(this.h * this.renderer.getPixelRatio(), this.fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), this.fov); }
  }

  // ---------------------------------------------------------------- the 2-D layer: gate signs, pop-ups
  private scr = new THREE.Vector3();
  private drawHud() {
    const c = this.ctx2, W = this.w, H = this.h, dpr = this.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    c.textAlign = "center"; c.textBaseline = "middle";
    const small = W < 600;
    // the gates' signs
    c.font = `900 ${small ? 15 : 19}px system-ui, sans-serif`;
    for (const g of this.gates) {
      if (g.done) continue;
      this.scr.set(g.x, 2.2, g.z).project(this.camera); if (this.scr.z > 1) continue;
      const x = (this.scr.x * 0.5 + 0.5) * W, y = (-this.scr.y * 0.5 + 0.5) * H;
      const dist = g.z - this.sz, a = Math.min(1, (80 - dist) / 25);
      if (a <= 0) continue;
      // the sign grows as the gate comes closer, so the two far-off signs never run into each other
      const k = clamp(26 / Math.max(1, dist), 0.5, small ? 1 : 1.25);
      c.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
      c.globalAlpha = a; c.lineWidth = 5; c.strokeStyle = "rgba(10,14,30,.85)"; c.strokeText(g.label, 0, 0); c.fillStyle = g.good ? "#9AFFC0" : "#FF8A8A"; c.fillText(g.label, 0, 0);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    // pop-ups
    c.font = `900 ${small ? 14 : 17}px system-ui, sans-serif`;
    for (const q of this.pops) { this.scr.set(q.x, q.y, q.z).project(this.camera); if (this.scr.z > 1) continue; const x = (this.scr.x * 0.5 + 0.5) * W, y = (-this.scr.y * 0.5 + 0.5) * H; c.globalAlpha = Math.min(1, q.t * 2); c.lineWidth = 4; c.strokeStyle = "rgba(20,10,0,.7)"; c.strokeText(q.text, x, y); c.fillStyle = q.color; c.fillText(q.text, x, y); }
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- the bot (card clips and tests)
  private botT = 0;
  private autoMove(dt: number) {
    this.botT -= dt;
    // dodge marked danger first
    for (const z of this.zones) if (z.kind === "warn" && Math.abs(z.z - this.sz) < 4 && Math.abs(z.x - this.tx) < z.w + 1.5) { this.tx = clamp(z.x + (z.x > 0 ? -z.w - 3 : z.w + 3), -6.6, 6.6); this.botT = 1; return; }
    // a good gate close ahead
    for (const g of this.gates) if (!g.done && g.good && g.z - this.sz < 20 && g.z > this.sz) { const other = this.gates.find((o) => o !== g && Math.abs(o.z - g.z) < 1); if (!other || !other.good || g.label.includes("squad")) { this.tx = clamp(g.x, -6.6, 6.6); return; } }
    if (this.botT > 0) return;
    this.botT = 0.6;
    // otherwise line up with the most zombies (or the boss, or a cage)
    const col = new Array(7).fill(0);
    for (let bi = 3; bi < 25; bi++) for (const z of this.buckets[bi]) if (z.alive) { const c = clamp(Math.round((z.x + 9) / 3), 0, 6); col[c] += 1 + (z.z < this.sz + 15 ? 2 : 0); }
    for (const t of this.things) if (t.kind === "cage" && t.alive) col[clamp(Math.round((t.x + 9) / 3), 0, 6)] += 6;
    let bc = 3; for (let i = 0; i < 7; i++) if (col[i] > col[bc]) bc = i;
    this.tx = this.boss && this.zcount < 6 ? this.boss.x - 1 : clamp(bc * 3 - 9, -6.6, 6.6);
    if (this.bombs > 0 && (this.zcount > 30 || (this.boss && Math.random() < 0.2))) this.useSpecial();
  }

  // ---------------------------------------------------------------- the HUD
  private pushHud() {
    const s = this.sec, b = this.boss;
    const powers: Hud["powers"] = [];
    for (const id of POWERS) if (this.power[id] > 0) powers.push({ id, left: this.power[id], secs: POWER_SECS[id] });
    let bossHp = 0, bossMax = 0; if (b) for (const q of b.spots) { bossHp += Math.max(0, q.hp); bossMax += q.max; }
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, sector: this.sectorI + 1, sectors: this.plan.sectors.length, kind: s.kind, title: s.title,
      prog: s.kind === "boss" ? (bossMax ? 1 - bossHp / bossMax : 0) : clamp(this.sectorKills / s.goal, 0, 1),
      progText: s.kind === "boss" ? `${b ? b.spots.filter((q) => q.hp <= 0).length : 0} / ${b ? b.spots.length : 0} weak spots` : `${Math.min(this.sectorKills, s.goal)} / ${s.goal} zombies`,
      hp: Math.max(0, this.hp), maxHp: this.maxHp, lives: this.lives, coins: this.coins, bombs: this.bombs, bombCap: bombCap(this.opts.upgrades.bombs), special: this.opts.special, gun: this.opts.gun,
      tempGun: this.power.weapon > 0 ? this.tempGun : null, squad: this.aliveCount(), powers, boss: b && b.alive ? { name: this.plan.boss.name, hp: bossMax ? bossHp / bossMax : 0 } : null,
      mode: this.mode, remix: this.plan.remix, combo: this.combo, power: this.pow,
    });
  }

  // ---------------------------------------------------------------- input
  setStick(x: number) { this.stick.x = x; }
  private onPointer = (e: PointerEvent) => {
    const r = this.renderer.domElement.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    const overUi = (e.target as HTMLElement | null)?.closest?.("button, a, input, .hb-ui, .hb-sheet, .hb-tut, .hb-acts") != null;
    if (e.pointerType === "mouse") {
      if (e.type === "pointermove") { this.mouse.x = e.clientX - r.left; this.mouse.on = inside && !overUi && this.mode === "play"; }
      return;
    }
    // a finger anywhere drags the squad left and right
    if (e.type === "pointerdown" && inside && !overUi) { this.pointer.on = true; this.pointer.base = e.clientX; this.pointer.x = e.clientX; this.pointer.bx = this.tx; }
    else if (e.type === "pointermove" && this.pointer.on) this.pointer.x = e.clientX;
    else if (e.type === "pointerup" || e.type === "pointercancel") this.pointer.on = false;
  };
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "Space"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (down && !this.keys.has(c) && (c === "Space" || c === "KeyQ" || c === "KeyE")) this.useSpecial();
    if (down) this.keys.add(c); else this.keys.delete(c);
    if (this.keys.size) this.mouse.on = false;
  };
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
  setLoadout(o: Pick<GameOptions, "gun" | "special" | "upgrades">) { Object.assign(this.opts, o); }
  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKey); window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("pointermove", this.onPointer); window.removeEventListener("pointerdown", this.onPointer); window.removeEventListener("pointerup", this.onPointer); window.removeEventListener("pointercancel", this.onPointer);
    this.gov.dispose();
    for (const k of Object.values(this.kits)) k.dispose();
    this.tracer.geometry.dispose(); this.tracer.dispose(); this.beams.geometry.dispose(); this.beams.dispose(); this.arcs.geometry.dispose();
    if (this.barricade) this.barricade.geometry.dispose();
    this.rig.mat.dispose(); this.plain.dispose();
    this.world?.dispose(); this.fx.dispose(); this.glow.dispose(); this.blasts.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __horde?: Game }).__horde;
  }
  get heroes() { return HEROES; }
}
/** pickups glow a little */
function glowMat(k: PickKind, base: THREE.MeshStandardMaterial) {
  const m = base.clone(); m.emissive = new THREE.Color(k === "coin" ? 0x6a4a00 : k === "life" ? 0x5a0a1a : 0x1a3a5a); m.emissiveIntensity = 1; m.metalness = 0.45; m.roughness = 0.3;
  return m;
}
