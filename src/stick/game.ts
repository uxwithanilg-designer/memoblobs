// Stickman Neonstrike — the street war. Your stickman runs, double-jumps and dashes along an endless neon street with a
// blade in one hand and a gun in the other: the gun fires by itself at the nearest enemy, and you swing the blade in
// three-hit combos (the last one launches them), deflect bullets back with a slash, and throw special bombs. Enemy
// stickmen come in waves — fist grunts, sword fighters, gunners, riot shields, ninjas, brutes, bombers, snipers with
// red laser sights, attack drones, jetpack troopers and elite blade masters — and every knock-out turns into a
// tumbling ragdoll that glitches away. A stage is a run of zones (assaults, lockdowns behind laser walls, sniper
// nests, drone swarms, hostage rescues, defending a data core, blowing up reactor pylons, ninja ambushes, brute squads,
// elite duels) and a boss — a giant titan, a warlord with a shield, mirror twins, a walking mech or a sky wyrm — whose
// attacks are marked in red on the ground and who staggers at every quarter of its health. When it falls a portal
// opens and the next stage starts by itself. The camera follows from the side in 3D, swoops over the skyline at every
// start, swings to each boss, slows down and closes in for finishers and circles the boss when it falls. Nothing is
// allocated per frame.
import * as THREE from "three";
import { FrameGovernor, antialiasFor, autoQuality, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { World } from "./world";
import { Fx, Blasts } from "./fx";
import { glowTex, puffTex } from "./art/kit";
import { Figures, Trail, A, type Fig } from "./figure";
import { Props } from "./props";
import { stagePlan, power, type EKind, type ZonePlan, type StagePlan } from "./stages";
import { heroOf, bladeOf, gunOf, specialOf, hpOf, bombCap, magnetR, type BladeId, type GunId, type SpecialId, type UpgradeId } from "./gear";
import { sfx, type StickSfx } from "./sound";
import { regionOf, type BossKind } from "./regions";
import { START_LIVES } from "./save";

export type Mode = "attract" | "intro" | "play" | "down" | "zoneEnd" | "stageEnd";
export type PowerId = "rage" | "shield" | "rapid" | "magnet" | "slowmo";
export const POWER_SECS: Record<PowerId, number> = { rage: 10, shield: 8, rapid: 10, magnet: 15, slowmo: 6 };
const POWERS: PowerId[] = ["rage", "shield", "rapid", "magnet", "slowmo"];
const POWER_HEX: Record<PowerId, number> = { rage: 0xff4a3a, shield: 0x5ab8ff, rapid: 0xffe04a, magnet: 0xff5a9a, slowmo: 0xb06aff };

export interface Hud {
  stage: number; stageName: string; zone: number; zones: number; kind: ZonePlan["kind"]; title: string; prog: number; progText: string;
  hp: number; maxHp: number; lives: number; coins: number; bombs: number; bombCap: number; special: SpecialId; gun: GunId; blade: BladeId;
  powers: { id: PowerId; left: number; secs: number }[]; boss: { name: string; hp: number } | null; mode: Mode; remix: boolean; combo: number; dash: number;
}
export type GameEvent =
  | { k: "stage"; n: number; name: string; zones: number; fresh: boolean; restart: boolean }
  | { k: "zone"; no: number; of: number; title: string; hint: string; kind: ZonePlan["kind"] }
  | { k: "zoneDone"; no: number; coins: number } | { k: "stageDone"; n: number; name: string; coins: number }
  | { k: "fail"; why: string } | { k: "down"; lives: number } | { k: "boss"; name: string } | { k: "bossDown"; name: string }
  | { k: "warn"; text: string } | { k: "pickup"; what: string } | { k: "combo"; n: number } | { k: "radio"; text: string };
export interface GameOptions {
  stage: number; zone: number; lives: number; coins: number; bombs: number;
  hero: string; blade: BladeId; gun: GunId; special: SpecialId; upgrades: Record<UpgradeId, number>;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void; onLives: (n: number) => void; onBombs: (n: number) => void;
  onCheckpoint: (stage: number, zone: number) => void; onKills?: (n: number) => void;
}

interface FoeDef { hp: number; speed: number; scale: number; dmg: number; range: number; wind: number; value: number }
const FOE: Record<EKind, FoeDef> = {
  grunt: { hp: 40, speed: 3.6, scale: 1, dmg: 8, range: 1.3, wind: 0.42, value: 1 },
  blade: { hp: 55, speed: 3.9, scale: 1.02, dmg: 12, range: 1.9, wind: 0.5, value: 2 },
  gunner: { hp: 45, speed: 3.2, scale: 1, dmg: 9, range: 10, wind: 0.5, value: 2 },
  shield: { hp: 60, speed: 2.8, scale: 1.08, dmg: 10, range: 1.5, wind: 0.6, value: 3 },
  ninja: { hp: 45, speed: 7.2, scale: 0.95, dmg: 13, range: 6, wind: 0.35, value: 3 },
  brute: { hp: 260, speed: 2.4, scale: 1.65, dmg: 24, range: 2.9, wind: 0.85, value: 8 },
  bomber: { hp: 45, speed: 3.0, scale: 1, dmg: 20, range: 11, wind: 0.6, value: 3 },
  sniper: { hp: 40, speed: 2.6, scale: 1, dmg: 22, range: 22, wind: 1.4, value: 4 },
  drone: { hp: 35, speed: 5, scale: 1, dmg: 8, range: 12, wind: 0.5, value: 3 },
  jet: { hp: 55, speed: 5.5, scale: 1, dmg: 9, range: 11, wind: 0.5, value: 4 },
  elite: { hp: 600, speed: 5.2, scale: 1.22, dmg: 16, range: 2.5, wind: 0.38, value: 25 },
};
const EKINDS = Object.keys(FOE) as EKind[];
interface Foe {
  on: boolean; kind: EKind; f: Fig | null; x: number; y: number; vx: number; vy: number; air: boolean; hp: number; max: number; shield: number;
  st: number; t: number; cd: number; face: number; swing: number; stun: number; value: number; alt: number; dead: boolean; burst: boolean; tx: number; combo: number; enter: number; def: FoeDef; dmg: number; slow: number;
}
interface Ally { on: boolean; f: Fig | null; t: number; cd: number; clone: boolean; x: number; y: number; face: number }
interface Item { on: boolean; kind: 0 | 1 | 2 | 3 | 4; x: number; y: number; vx: number; vy: number; t: number; val: number; pw: PowerId }
interface Obj { on: boolean; x: number; y: number; hp: number; max: number; hit: number; fig: Fig | null }
interface Boss {
  on: boolean; kind: BossKind; name: string; hp: number; max: number; x: number; y: number; vx: number; face: number; figs: (Fig | null)[];
  st: number; t: number; atk: number; step: number; cd: number; stun: number; marks: number; walk: number; alt: number; dead: boolean; deadT: number; tx: number; ty: number; flash: number; block: number;
  segX: Float32Array; segY: Float32Array;
}
const PAT: Record<BossKind, number[]> = { titan: [1, 2, 1, 5], warlord: [1, 3, 7, 5], twins: [2, 3, 2, 5], mech: [3, 4, 1, 5], wyrm: [6, 3, 4, 6] };
const SEGS = 14;

const tc = new THREE.Color(), tc2 = new THREE.Color(), RED = new THREE.Color(0xff3a3a), ORANGE = new THREE.Color(0xff8a3a), WHITE = new THREE.Color(0xffffff), V = new THREE.Vector3();
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const ease = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const HBN = 220, EBN = 140;

export class Game {
  opts: GameOptions;
  private host: HTMLElement; private renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  private quality: Quality; private pr: number; private gov: FrameGovernor;
  world: World; private figs: Figures; private trail: Trail; private props: Props; private fx: Fx; private glow: Fx; private blasts: Blasts;
  private overlay: HTMLCanvasElement; private ctx2: CanvasRenderingContext2D; private dpr = 1;
  private raf = 0; private running = false; private last = 0;
  mode: Mode = "attract"; plan: StagePlan = stagePlan(1); stage = 1; zoneI = 0; zone: ZonePlan = this.plan.zones[0];
  // the hero
  hero!: Fig; hx = 0; hy = 0; private hvx = 0; private hvy = 0; private onGround = true; private face = 1; private jumps = 0;
  private dashT = 0; private dashCd = 0; private slashT = -1; private slashQ = false; private swingId = 0; private comboN = 0; private comboT = 0; private inv = 0;
  hp = 260; maxHp = 260; lives = START_LIVES; coins = 0; bombs = 3; kills = 0; private fireT = 0; private beamOn = false; private beamX = 0; private beamY = 0;
  private powers: Record<PowerId, number> = { rage: 0, shield: 0, rapid: 0, magnet: 0, slowmo: 0 };
  private axis = 0; private keys = new Set<string>(); private stickX = 0;
  // the fight
  private foes: Foe[] = []; private allies: Ally[] = []; private items: Item[] = [];
  private hb = new Float32Array(HBN * 8); private eb = new Float32Array(EBN * 8);
  private cages: Obj[] = []; private pylons: Obj[] = []; private core: Obj = { on: false, x: 0, y: 0, hp: 0, max: 1, hit: 0, fig: null };
  private boss: Boss;
  private walls = false; private wallL = 0; private wallR = 0;
  private zoneKills = 0; private zoneT = 0; private spawnT = 0; private elitesLeft = 0; private eliteT = 0; private endT = 0;
  private broken = new Set<number>(); private crateHit = new Map<number, number>();
  private specials: { kind: number; x: number; y: number; t: number; on: boolean }[] = [];
  private warns: { x: number; y: number; w: number; t: number; max: number; on: boolean }[] = [];
  private portal = { on: false, x: 0, y: 0, t: 0 };
  assist = 1;
  // camera
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private lead = 2; private shake = 0; private zoom = 0;
  private cine: { kind: "intro" | "boss" | "finisher" | "stagger" | "bossDown" | "down" | "end" | "zone"; t: number; dur: number } | null = null;
  private slow = 1; private time = 0; private hudT = 0; private w = 1; private h = 1; private phone: boolean; private reduced: boolean;
  private pops: { x: number; y: number; t: number; text: string; color: string; big: boolean }[] = [];
  autopilot = false; private botT = 0; private botJumpT = 0;
  private stepT = 0;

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
    this.renderer.domElement.className = "sn-canvas";
    host.appendChild(this.renderer.domElement);
    this.overlay = document.createElement("canvas"); this.overlay.className = "sn-overlay"; host.appendChild(this.overlay);
    this.ctx2 = this.overlay.getContext("2d")!;
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(this.pr * k); this.resize(); });
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.5, 6000);
    this.world = new World(this.scene, this.quality === "low" || this.phone, shadowsFor(this.quality));
    this.figs = new Figures(this.scene, this.phone ? 52 : 70, new THREE.Color(0x5af0ff));
    this.trail = new Trail(this.scene, 14);
    this.props = new Props(this.scene);
    this.fx = new Fx(this.scene, puffTex(), this.quality === "low" ? 400 : 900, false);
    this.glow = new Fx(this.scene, glowTex(), this.quality === "low" ? 500 : 1100, true);
    this.blasts = new Blasts(this.scene, this.quality === "low" ? 60 : 120); this.blasts.glow = this.glow;
    for (let i = 0; i < 46; i++) this.foes.push({ on: false, kind: "grunt", f: null, x: 0, y: 0, vx: 0, vy: 0, air: false, hp: 0, max: 1, shield: 0, st: 0, t: 0, cd: 0, face: 1, swing: -1, stun: 0, value: 1, alt: 0, dead: false, burst: false, tx: 0, combo: 0, enter: 0, def: FOE.grunt, dmg: 0, slow: 1 });
    for (let i = 0; i < 6; i++) this.allies.push({ on: false, f: null, t: 0, cd: 0, clone: false, x: 0, y: 0, face: 1 });
    for (let i = 0; i < 150; i++) this.items.push({ on: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, t: 0, val: 1, pw: "rage" });
    for (let i = 0; i < 6; i++) { this.cages.push({ on: false, x: 0, y: 0, hp: 0, max: 1, hit: 0, fig: null }); this.pylons.push({ on: false, x: 0, y: 0, hp: 0, max: 1, hit: 0, fig: null }); }
    for (let i = 0; i < 8; i++) this.specials.push({ kind: 0, x: 0, y: 0, t: 0, on: false });
    for (let i = 0; i < 16; i++) this.warns.push({ x: 0, y: 0, w: 0, t: 0, max: 1, on: false });
    this.boss = { on: false, kind: "titan", name: "", hp: 1, max: 1, x: 0, y: 0, vx: 0, face: -1, figs: [null, null], st: 0, t: 0, atk: 0, step: 0, cd: 0, stun: 0, marks: 3, walk: 0, alt: 0, dead: false, deadT: 0, tx: 0, ty: 0, flash: 0, block: 0, segX: new Float32Array(SEGS), segY: new Float32Array(SEGS) };
    this.lives = opts.lives || START_LIVES; this.coins = opts.coins; this.bombs = opts.bombs;
    this.resize();
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKey); window.addEventListener("keyup", this.onKey);
    this.renderer.domElement.addEventListener("pointerdown", this.onCanvasDown);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __stick: Game }).__stick = this;
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.keys.clear(); this.axis = 0; this.stickX = 0; }
  private tick = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    this.render();
  };
  render() { this.renderer.render(this.scene, this.camera); this.drawHud(); }
  play() { this.load(this.stage, this.zoneI, "intro"); }

  // ---------------------------------------------------------------- stages and zones
  load(n: number, zone: number, mode: "attract" | "intro", restart = false) {
    this.stage = n; this.plan = stagePlan(n);
    const reg = regionOf(this.plan.region);
    this.world.setStage(this.plan);
    this.figs.setRim(reg.edge); this.props.setTheme(reg.edge, reg.accent);
    this.clearFight();
    this.hx = this.stage * 2000 % 100000; this.hy = this.world.h(this.hx); this.hvx = 0; this.hvy = 0; this.onGround = true; this.face = 1; this.jumps = 0;
    this.maxHp = hpOf(heroOf(this.opts.hero), this.opts.upgrades.health); this.hp = this.maxHp;
    this.makeHero();
    this.zoneI = Math.min(zone, this.plan.zones.length - 1);
    this.camPos.set(this.hx - 30, this.hy + 26, 46); this.camLook.set(this.hx + 20, this.hy + 6, -40);
    if (mode === "attract") { this.mode = "attract"; this.cine = null; return; }
    this.mode = "intro"; this.cine = { kind: "intro", t: 0, dur: this.reduced ? 1 : 3.2 };
    this.opts.onEvent({ k: "stage", n, name: this.plan.name, zones: this.plan.zones.length, fresh: zone === 0, restart });
    sfx("start");
  }
  private makeHero() {
    if (this.hero) this.figs.free(this.hero);
    const h = heroOf(this.opts.hero), b = bladeOf(this.opts.blade);
    this.hero = this.figs.add(this.hx, this.hy, 0.35, 1, h.body, h.glow)!;
    this.hero.blade = 1; this.hero.bladeLen = b.len; this.hero.head = b.id === "axe" ? "axe" : b.id === "hammer" ? "hammer" : b.id === "scythe" ? "scythe" : b.id === "spear" ? "spear" : "none"; this.hero.gun = 2;
    this.hero.glow.set(b.color).lerp(tc.set(h.glow), 0.35);
    this.trail.color(tc.set(b.color));
  }
  setHero(id: string) { this.opts.hero = id; this.makeHero(); this.maxHp = hpOf(heroOf(id), this.opts.upgrades.health); this.hp = Math.min(this.hp, this.maxHp); }
  setLoadout(o: Pick<GameOptions, "blade" | "gun" | "special" | "upgrades">) { Object.assign(this.opts, o); this.makeHero(); this.maxHp = hpOf(heroOf(this.opts.hero), this.opts.upgrades.health); }
  private clearFight() {
    for (const e of this.foes) { if (e.f) this.figs.free(e.f); e.on = false; e.f = null; }
    for (const a of this.allies) { if (a.f) this.figs.free(a.f); a.on = false; a.f = null; }
    for (const o of [...this.cages, ...this.pylons]) { if (o.fig) this.figs.free(o.fig); o.on = false; o.fig = null; }
    for (const b of this.boss.figs) if (b) this.figs.free(b);
    this.boss.figs[0] = null; this.boss.figs[1] = null; this.boss.on = false; this.props.setMech(false);
    for (const it of this.items) it.on = false;
    for (const s of this.specials) s.on = false;
    for (const w of this.warns) w.on = false;
    this.hb.fill(0); this.eb.fill(0);
    this.core.on = false; this.walls = false; this.portal.on = false;
    this.fx.clear(); this.glow.clear(); this.blasts.clear();
    this.broken.clear(); this.crateHit.clear();
    // knocked-out ragdolls too
    for (const f of this.figs.figs) if (f.used && f !== this.hero) this.figs.free(f);
  }
  private startZone(i: number) {
    this.zoneI = i; this.zone = this.plan.zones[i];
    this.zoneKills = 0; this.zoneT = 0; this.spawnT = 1.2; this.elitesLeft = 0; this.eliteT = 3;
    const z = this.zone, x0 = this.hx;
    for (const o of [...this.cages, ...this.pylons]) { if (o.fig) this.figs.free(o.fig); o.on = false; o.fig = null; }
    this.core.on = false; this.walls = false;
    const reg = regionOf(this.plan.region);
    if (z.kind === "lockdown" || z.kind === "defend" || z.kind === "boss") { this.walls = true; this.wallL = x0 - (z.kind === "boss" ? 6 : 15); this.wallR = x0 + (z.kind === "boss" ? 26 : 15); sfx("laser_wall"); }
    if (z.kind === "rescue") for (let k = 0; k < Math.min(6, z.extra); k++) {
      const c = this.cages[k], x = x0 + 16 + k * 18; c.on = true; c.x = x; c.y = this.world.h(x); c.hp = c.max = 70; c.hit = 0;
      c.fig = this.figs.add(x, c.y, -0.1, 0.9, "#E8F0FF", reg.edge); if (c.fig) { c.fig.anim = A.kneel; c.fig.face = -1; }
    }
    if (z.kind === "sabotage") for (let k = 0; k < Math.min(6, z.extra); k++) { const p = this.pylons[k], x = x0 + 18 + k * 17; p.on = true; p.x = x; p.y = this.world.h(x); p.hp = p.max = 260 * (1 + this.plan.d * 3) * power(this.stage) * this.assist; p.hit = 0; }
    if (z.kind === "defend") { const c = this.core; c.on = true; c.x = x0 + 3; c.y = this.world.h(c.x); c.hp = c.max = 1500 * (1 + this.plan.d * 2.5) * this.assist; c.hit = 0; }
    if (z.kind === "elite") this.elitesLeft = z.extra;
    if (z.kind === "boss") this.spawnBoss();
    this.opts.onCheckpoint(this.stage, i);
    this.opts.onEvent({ k: "zone", no: i + 1, of: this.plan.zones.length, title: z.title, hint: z.hint, kind: z.kind });
    sfx(z.kind === "boss" ? "boss" : "zone");
    if (z.kind !== "boss" && i > 0) this.cine = { kind: "zone", t: 0, dur: 1.1 };
  }
  private zoneDone() {
    const z = this.zone, coins = 20 + Math.round(this.plan.d * 60) + this.zoneI * 5;
    this.addCoins(coins);
    this.walls = false;
    if (z.kind === "boss") return;
    this.opts.onEvent({ k: "zoneDone", no: this.zoneI + 1, coins }); sfx("zone_clear");
    this.mode = "zoneEnd"; this.endT = 1.6;
  }
  restartZone() {
    if (this.mode === "attract") return;
    for (const e of this.foes) { if (e.f) this.figs.free(e.f); e.on = false; e.f = null; }
    this.hb.fill(0); this.eb.fill(0); for (const w of this.warns) w.on = false;
    if (this.boss.on) { for (const b of this.boss.figs) if (b) this.figs.free(b); this.boss.figs[0] = null; this.boss.figs[1] = null; this.boss.on = false; this.props.setMech(false); }
    this.hp = this.maxHp; this.inv = 2; this.makeHero();
    this.mode = "play"; this.startZone(this.zoneI);
  }

  // ---------------------------------------------------------------- input
  setAxis(x: number) { this.stickX = clamp(x, -1, 1); }
  jump() {
    if (this.mode !== "play" || this.dashT > 0) return;
    if (this.onGround || this.jumps < 2) {
      this.hvy = this.onGround ? 13.4 : 11.6; this.jumps = this.onGround ? 1 : 2; this.onGround = false;
      sfx("jump", { rate: this.jumps === 2 ? 1.2 : 1 });
      if (this.jumps === 2) this.glow.burst(this.hx, this.hy + 0.2, 0.3, 10, 4, 0.35, 0.6, this.hero.glow.getHex());
    }
  }
  slash() {
    if (this.mode !== "play") return;
    if (this.slashT < 0) { this.comboN = 0; this.beginSlash(); }
    else if (this.hero.u > 0.42 && this.hero.combo < 2) this.slashQ = true;
  }
  private beginSlash() {
    this.slashT = 0; this.swingId++; this.hero.combo = this.comboN; this.hero.anim = A.slash; this.hero.u = 0;
    const b = bladeOf(this.opts.blade);
    sfx(this.comboN === 2 || b.speed < 0.8 ? "swing_heavy" : "swing", { rate: 0.95 + Math.random() * 0.15 });
    if (this.onGround) this.hvx += this.face * (this.comboN === 2 ? 6 : 3);
  }
  dash() {
    if (this.mode !== "play" || this.dashCd > 0) return;
    const dir = Math.abs(this.axis) > 0.2 ? Math.sign(this.axis) : this.face;
    this.face = dir; this.dashT = 0.2; this.dashCd = 0.85; this.hvy = Math.max(this.hvy, 1); sfx("dash");
    this.glow.burst(this.hx, this.hy + 1, 0.3, 12, 5, 0.3, 0.6, this.hero.glow.getHex());
  }
  useSpecial() {
    if (this.mode !== "play" || this.bombs <= 0) return;
    this.bombs--; this.opts.onBombs(this.bombs);
    const sp = specialOf(this.opts.special);
    const t = this.nearestFoe(this.hx, 16);
    const tx = t ? t.x : this.hx + this.face * 7;
    switch (sp.id) {
      case "grenade": case "cluster": case "blackhole": this.throwBomb(sp.id === "grenade" ? 2 : sp.id === "cluster" ? 3 : 5, tx); sfx("throw"); break;
      case "emp": {
        sfx("emp"); this.shake = 0.5; this.world.flash(0.2);
        for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; this.glow.spawn(this.hx, this.hy + 1, 0.3, Math.cos(a) * 16, Math.sin(a) * 16, 0, 0.6, 1.2, 0x8ad8ff, 0, 0, 2); }
        for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - this.hx) < sp.radius) { e.stun = 3; this.hitFoe(e, sp.damage * this.dmgK(), Math.sign(e.x - this.hx) * 3, 2, false); if (e.kind === "drone" && e.on && !e.dead) this.killFoe(e, 0, -4); }
        if (this.boss.on && Math.abs(this.boss.x - this.hx) < sp.radius + 4) this.hitBoss(sp.damage * this.dmgK(), this.boss.x, this.boss.y + 2);
        break;
      }
      case "orbital": { const s = this.specials.find((q) => !q.on); if (s) { s.on = true; s.kind = 1; s.x = this.hx + this.face * 2; s.y = this.face; s.t = 0; } sfx("orbital"); break; }
      case "clones": { for (let k = 0; k < 3; k++) this.addAlly(this.hx - this.face * (1 + k), true); sfx("clones"); break; }
    }
    this.opts.onEvent({ k: "pickup", what: `special:${sp.name}` });
  }
  private onCanvasDown = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button === 0) this.slash(); };
  private onKey = (e: KeyboardEvent) => {
    const down = e.type === "keydown", c = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(c) && this.mode !== "attract") e.preventDefault();
    if (down && !this.keys.has(c)) {
      if (c === "Space" || c === "KeyW" || c === "ArrowUp") this.jump();
      else if (c === "KeyJ" || c === "KeyX") this.slash();
      else if (c === "KeyK" || c === "KeyQ" || c === "KeyE") this.useSpecial();
      else if (c === "KeyL" || c === "ShiftLeft" || c === "ShiftRight" || c === "KeyC") this.dash();
    }
    if (down) this.keys.add(c); else this.keys.delete(c);
  };

  // ---------------------------------------------------------------- the frame
  frame(rdt: number) {
    const target = this.cine?.kind === "finisher" || this.cine?.kind === "stagger" ? 0.28 : this.cine?.kind === "bossDown" && this.cine.t < 1.2 ? 0.3 : this.cine?.kind === "down" ? 0.5 : 1;
    this.slow += (target - this.slow) * Math.min(1, rdt * 10);
    const dt = rdt * this.slow;
    this.time += dt;
    if (this.cine) { this.cine.t += rdt; if (this.cine.t >= this.cine.dur) { const k = this.cine.kind; this.cine = null; if (k === "intro" && this.mode === "intro") { this.mode = "play"; this.startZone(this.zoneI); } } }
    // input axis
    const kx = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    this.axis = kx !== 0 ? kx : this.stickX;
    if (this.autopilot && this.mode === "play") this.bot(dt);
    if (this.mode === "attract") { this.hero.anim = A.idle; this.hero.x = this.hx; this.hero.y = this.hy; this.hero.face = 1; }
    else if (this.mode === "intro") { this.hx += 6 * dt; this.hy = this.world.h(this.hx); this.hero.anim = A.run; this.hero.cyc += dt * 13; this.hero.x = this.hx; this.hero.y = this.hy; this.hero.face = 1; this.hero.aim = Math.PI / 2; }
    else if (this.mode === "play" || this.mode === "zoneEnd") this.moveHero(dt);
    else if (this.mode === "down") { this.endT -= rdt; if (this.endT <= 0) this.revive(); }
    if (this.mode === "zoneEnd") { this.endT -= rdt; if (this.endT <= 0) { this.mode = "play"; if (this.zoneI + 1 < this.plan.zones.length) this.startZone(this.zoneI + 1); } }
    if (this.mode === "stageEnd") this.stageEnd(rdt);
    if (this.mode === "play" || this.mode === "zoneEnd" || this.mode === "down") {
      if (this.mode === "play") this.spawn(dt);
      this.foesUpdate(dt); this.alliesUpdate(dt); this.bullets(dt); this.specialsUpdate(dt); this.itemsUpdate(dt); this.objectives(dt);
      if (this.boss.on) this.bossUpdate(dt);
      for (const p of POWERS) if (this.powers[p] > 0) this.powers[p] = Math.max(0, this.powers[p] - dt);
      if (this.mode === "play") this.checkZone();
    }
    for (const w of this.warns) if (w.on) { w.t += dt; if (w.t > w.max) w.on = false; }
    this.figs.update(dt, this.world.h);
    // glitch-out of knocked-out stickmen
    for (const e of this.foes) if (e.on && e.dead) {
      const f = e.f;
      if (!f) { e.on = false; continue; }
      if (!e.burst && f.ragT > 2.2) { e.burst = true; this.glitch(f.x, f.y + 0.6, f.glow.getHex()); }
      if (f.alpha <= 0) { this.figs.free(f); e.f = null; e.on = false; }
    }
    this.updateCamera(rdt);
    this.world.update(dt, this.camLook.x, this.camLook.y, this.camera);
    this.drawProps(dt);
    this.figs.draw();
    this.trail.push(this.hero.anim === A.slash && this.hero.u > 0.08 && this.hero.u < 0.75, this.hero.handX, this.hero.handY, this.hero.tipX, this.hero.tipY, 0.52);
    this.fx.update(dt); this.glow.update(dt); this.blasts.update(dt, (x) => this.world.h(x));
    for (const p of this.pops) p.t -= rdt;
    if (this.pops.length && this.pops[0].t <= 0) this.pops.shift();
    this.hudT -= rdt; if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); }
  }

  // ---------------------------------------------------------------- the hero
  private moveHero(dt: number) {
    const H = heroOf(this.opts.hero), b = bladeOf(this.opts.blade);
    const speed = 8.4 * H.speed, ax = this.axis;
    if (this.dashT > 0) {
      this.dashT -= dt; this.hvx = this.face * 25; this.hvy = Math.max(this.hvy, 0);
      this.hero.anim = A.dash;
      if (this.time % 0.03 < dt) this.glow.spawn(this.hx, this.hy + 1, 0.3, 0, 0, 0, 0.25, 1.4, this.hero.glow.getHex(), 0, 0, 0, 0.6);
      // a dash cuts through whoever is in the way
      for (const e of this.foes) if (e.on && !e.dead && e.swing !== -this.swingId - 1 && Math.abs(e.x - this.hx) < 1 && Math.abs(e.y + 0.9 - (this.hy + 0.9)) < 1.8) { e.swing = -this.swingId - 1; this.hitFoe(e, b.damage * 0.5 * this.dmgK(), this.face * 4, 3, true); }
    } else {
      const want = ax * speed * (this.slashT >= 0 && this.onGround ? 0.35 : 1);
      const acc = this.onGround ? 40 : 22;
      this.hvx += clamp(want - this.hvx, -acc * dt, acc * dt);
      if (Math.abs(ax) > 0.2 && this.slashT < 0) this.face = Math.sign(ax);
    }
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.inv > 0) this.inv -= dt;
    // gravity, ground, platforms
    const prevY = this.hy;
    this.hvy -= (this.slashT >= 0 && !this.onGround ? 18 : 34) * dt;
    this.hx += this.hvx * dt; this.hy += this.hvy * dt;
    if (this.walls) this.hx = clamp(this.hx, this.wallL + 0.6, this.wallR - 0.6);
    const g = this.world.h(this.hx);
    const plat = this.hvy <= 0 ? this.world.landOn(this.hx, prevY, this.hy) : null;
    const was = this.onGround;
    if (plat !== null && this.hy <= plat) { this.hy = plat; this.hvy = 0; this.onGround = true; }
    else if (this.hy <= g) { this.hy = g; this.hvy = 0; this.onGround = true; }
    else this.onGround = false;
    if (this.onGround) { this.jumps = 0; if (!was) { sfx("land", { gain: 0.6 }); this.fx.burst(this.hx, this.hy + 0.1, 0.3, 6, 2.5, 0.4, 0.8, 0x8a90a0, 2); } }
    // the slash combo
    if (this.slashT >= 0) {
      const dur = 0.34 / (b.speed * (this.powers.rapid > 0 ? 1.3 : 1));
      this.slashT += dt; this.hero.u = this.slashT / dur;
      if (this.hero.u > 0.3 && this.hero.u < 0.66) this.slashHits(b);
      if (this.hero.u >= 1) {
        if (this.slashQ && this.comboN < 2) { this.slashQ = false; this.comboN++; this.beginSlash(); }
        else { this.slashT = -1; this.slashQ = false; this.comboN = 0; }
      }
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.hitsN = 0; }
    // the pose
    const f = this.hero;
    f.x = this.hx; f.y = this.hy; f.face = this.face; f.grounded = this.onGround;
    if (this.dashT > 0) f.anim = A.dash;
    else if (this.slashT >= 0) f.anim = A.slash;
    else if (!this.onGround) f.anim = this.hvy > 0 ? A.jump : A.fall;
    else if (Math.abs(this.hvx) > 1) { f.anim = A.run; f.cyc += dt * (6 + Math.abs(this.hvx) * 1.05); this.stepT -= dt * Math.abs(this.hvx); if (this.stepT <= 0) { this.stepT = 2.4; sfx("step", { rate: 0.9 + Math.random() * 0.2 }); } }
    else f.anim = A.idle;
    f.lean = 0;
    f.dim = this.inv > 0 && Math.floor(this.time * 16) % 2 === 0 ? 0.55 : 1;
    // the gun
    this.gun(dt);
  }
  private hitsN = 0;
  private dmgK() { const H = heroOf(this.opts.hero); return H.dmg * power(this.stage) * (this.powers.rage > 0 ? 2 : 1); }
  private slashHits(b: ReturnType<typeof bladeOf>) {
    const reach = b.reach * (this.hero.combo === 2 ? 1.15 : 1), dmg = b.damage * (1 + this.opts.upgrades.blade * 0.12) * this.dmgK() * (this.hero.combo === 2 ? 1.6 : 1);
    const top = this.hy + 2.4, bot = this.hy - 0.8;
    let any = false;
    for (const e of this.foes) {
      if (!e.on || e.dead || e.swing === this.swingId || e.enter > 0) continue;
      const dx = (e.x - this.hx) * this.face, s = e.def.scale;
      const ey0 = e.y, ey1 = e.y + 1.9 * s;
      if ((b.wide ? Math.abs(dx) : dx) > reach + 0.4 * s || dx < -0.7 || ey1 < bot || ey0 > top) continue;
      e.swing = this.swingId; any = true;
      // a riot shield takes the hit first when struck from the front
      if (e.kind === "shield" && e.shield > 0 && Math.sign(this.hx - e.x) === e.face) { e.shield -= dmg; sfx("clang"); this.sparks(e.x + e.face * 0.5, e.y + 1.2, 0xffffff); if (e.shield <= 0) { this.pop(e.x, e.y + 2.4, "SHIELD BROKEN", "#FFE04A", true); } e.vx += this.face * 2; continue; }
      const launch = this.hero.combo === 2 ? 9 : 2.5;
      this.hitFoe(e, dmg, this.face * (this.hero.combo === 2 ? 9 : 4), launch, true);
    }
    // breakables, cages, pylons
    const inReach = (x: number, y: number) => { const dx = (x - this.hx) * this.face; return (b.wide ? Math.abs(dx) : dx) < reach + 0.8 && dx > -0.8 && Math.abs(y + 1 - (this.hy + 1)) < 2.2; };
    if (this.swingId !== this.lastObjSwing) {
      for (const c of this.cages) if (c.on && inReach(c.x, c.y)) { this.lastObjSwing = this.swingId; this.damageObj(c, dmg, "cage"); }
      for (const p of this.pylons) if (p.on && inReach(p.x, p.y)) { this.lastObjSwing = this.swingId; this.damageObj(p, dmg, "pylon"); }
      this.crateSwing(reach, dmg);
      if (this.boss.on && !this.boss.dead && this.bossInReach(reach)) { this.lastObjSwing = this.swingId; this.hitBoss(dmg * (this.boss.block > 0 && Math.sign(this.hx - this.boss.x) === this.boss.face ? 0.2 : 1), this.hero.tipX, this.hero.tipY); any = true; }
    }
    // deflect bullets back
    const E = this.eb;
    for (let i = 0; i < EBN; i++) {
      const j = i * 8; if (!E[j + 7]) continue;
      const dx = (E[j] - this.hx) * this.face;
      if (dx > -0.5 && dx < reach + 0.8 && Math.abs(E[j + 1] - (this.hy + 1.1)) < 1.6 && (E[j + 6] === 0 || E[j + 6] === 1 || E[j + 6] === 4)) {
        E[j + 7] = 0; this.fireHero(E[j], E[j + 1], this.face * 40, (Math.random() - 0.5) * 3, E[j + 5] * 2.5 + 20 * this.dmgK(), 6, 2);
        sfx("deflect", { rate: 1 + Math.random() * 0.2 }); this.sparks(E[j], E[j + 1], 0xffffff); any = true;
      }
    }
    if (any) { this.shake = Math.max(this.shake, 0.12); }
  }
  private lastObjSwing = -1;
  private bossInReach(reach: number) {
    const B = this.boss;
    if (B.kind === "wyrm") { for (let k = 0; k < SEGS; k += 2) if (Math.abs(B.segX[k] - this.hx) < reach + 1.2 && Math.abs(B.segY[k] - (this.hy + 1)) < 2.6) return true; return false; }
    const half = B.kind === "mech" ? 2.6 : B.kind === "twins" ? 0.8 : 1.6, top = B.kind === "mech" ? 9 : B.kind === "twins" ? 2.4 : 6;
    for (const fx of B.kind === "twins" ? [0, 1] : [0]) {
      const bx = B.kind === "twins" && B.figs[fx] ? B.figs[fx]!.x : B.x;
      const dx = (bx - this.hx) * this.face;
      if (dx > -1 && dx < reach + half && this.hy + 2 > B.y && this.hy < B.y + top) return true;
    }
    return false;
  }
  private gun(dt: number) {
    const g = gunOf(this.opts.gun), f = this.hero;
    const rate = g.rate * (1 + this.opts.upgrades.rate * 0.08) * (this.powers.rapid > 0 ? 2 : 1);
    const t = this.nearestTarget(g.range);
    this.beamOn = false;
    if (!t) { f.aim += (Math.PI / 2 - f.aim) * Math.min(1, dt * 6); return; }
    const dx = t.x - f.gunX, dy = t.y - f.gunY;
    const want = Math.atan2(dx * this.face, -dy);
    f.aim += (want - f.aim) * Math.min(1, dt * 18);
    const dmg = g.damage * (1 + this.opts.upgrades.gun * 0.12) * this.dmgK();
    if (g.kind === "beam") {
      this.beamOn = true; this.beamX = t.x; this.beamY = t.y;
      this.fireT -= dt; if (this.fireT <= 0) { this.fireT = 0.1; this.damageAt(t.x, t.y, dmg * 0.1, this.face * 0.6); this.sparks(t.x, t.y, g.color); if (Math.random() < 0.4) sfx("gun_laser", { gain: 0.5 }); }
      return;
    }
    this.fireT -= dt;
    if (this.fireT > 0) return;
    this.fireT = 1 / rate;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    if (g.kind === "arc") {
      // chain lightning: the target and up to three more near it
      let px = f.gunX, py = f.gunY, cx = t.x, cy = t.y;
      for (let k = 0; k < 4; k++) {
        this.lightning(px, py, cx, cy, g.color);
        this.damageAt(cx, cy, dmg * (1 - k * 0.15), this.face);
        const n = this.nearestFoe(cx, 6, cx, cy); if (!n) break;
        px = cx; py = cy; cx = n.x; cy = n.y + 1;
      }
      sfx("gun_tesla", { gain: 0.6 });
      return;
    }
    for (let p = 0; p < g.pellets; p++) {
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2 * g.spread;
      this.fireHero(f.gunX, f.gunY, Math.cos(a) * g.speed, Math.sin(a) * g.speed, dmg, g.kind === "rocket" ? 1 : 0, g.pierce, len / g.speed + 0.15);
    }
    this.glow.spawn(f.gunX + (dx / len) * 0.3, f.gunY + (dy / len) * 0.3, 0.4, 0, 0, 0, 0.06, 1.1, g.color);
    sfx(`gun_${g.id}` as StickSfx, { pan: 0, rate: 0.95 + Math.random() * 0.1 });
  }
  private nearestTarget(range: number) {
    let best = range * range, bx = 0, by = 0, any = false;
    const fx = this.hero.gunX, fy = this.hero.gunY;
    const look = (x: number, y: number, pref: number) => { const dx = x - fx, dy = y - fy, d = (dx * dx + dy * dy) * (Math.sign(dx) === this.face ? 1 : 1.6) * pref; if (d < best) { best = d; bx = x; by = y; any = true; } };
    for (const e of this.foes) if (e.on && !e.dead && e.enter <= 0) look(e.x, e.y + (e.kind === "drone" ? 0 : 1.1 * e.def.scale), 1);
    if (this.boss.on && !this.boss.dead) {
      const B = this.boss;
      if (B.kind === "wyrm") look(B.segX[0], B.segY[0], 0.8);
      else if (B.kind === "twins") { for (const f of B.figs) if (f) look(f.x, f.y + 1.4, 0.8); }
      else look(B.x, B.y + (B.kind === "mech" ? 5.6 : 3.4), 0.8);
    }
    for (const c of this.pylons) if (c.on) look(c.x, c.y + 3, 1.3);
    for (const c of this.cages) if (c.on) look(c.x, c.y + 1.2, 2);
    return any ? V.set(bx, by, 0) : null;
  }
  private fireHero(x: number, y: number, vx: number, vy: number, dmg: number, kind: number, pierce: number, life = 0.8) {
    const H = this.hb;
    for (let i = 0; i < HBN; i++) { const j = i * 8; if (H[j + 7]) continue; H[j] = x; H[j + 1] = y; H[j + 2] = vx; H[j + 3] = vy; H[j + 4] = kind >= 2 && kind <= 5 ? 3 : life; H[j + 5] = dmg; H[j + 6] = pierce; H[j + 7] = kind + 1; return; }
  }
  private fireFoe(x: number, y: number, vx: number, vy: number, dmg: number, kind: number, life = 2.2) {
    const E = this.eb;
    for (let i = 0; i < EBN; i++) { const j = i * 8; if (E[j + 7]) continue; E[j] = x; E[j + 1] = y; E[j + 2] = vx; E[j + 3] = vy; E[j + 4] = life; E[j + 5] = dmg; E[j + 6] = kind; E[j + 7] = 1; return; }
  }
  private throwBomb(kind: number, tx: number) {
    const f = this.hero, dx = tx - f.handX, t = 0.75, vx = dx / t, vy = (this.world.h(tx) + 0.3 - f.handY) / t + 0.5 * 26 * t;
    this.fireHero(f.handX, f.handY, vx, vy, 0, kind, 0);
    this.hero.anim = A.throwing; this.hero.u = 0.5;
  }

  // ---------------------------------------------------------------- damage
  private hitFoe(e: Foe, dmg: number, kx: number, ky: number, melee: boolean) {
    if (!e.on || e.dead) return;
    // elites parry half of what comes at them from the front
    if (e.kind === "elite" && !melee && Math.sign(this.hx - e.x) === e.face && Math.random() < 0.5) { sfx("clang", { gain: 0.5 }); this.sparks(e.x + e.face * 0.6, e.y + 1.4, 0xffffff); return; }
    e.hp -= dmg; if (e.f && e.f.flash < -0.1) e.f.flash = 0.07; else if (e.f && melee) e.f.flash = 0.07;
    this.hitsN++; this.comboT = 1.4;
    if (this.hitsN > 1 && (this.hitsN % 10 === 0)) { this.opts.onEvent({ k: "combo", n: this.hitsN }); sfx("combo"); }
    if (melee) { sfx(dmg > 120 ? "slash_crit" : "slash_hit", { rate: 0.9 + Math.random() * 0.25 }); this.sparks(e.x - this.face * 0.2, e.y + 1.1 * e.def.scale, e.f ? e.f.glow.getHex() : 0xffffff); }
    if (e.hp <= 0) { this.killFoe(e, kx, ky); return; }
    if (e.kind !== "brute" && e.kind !== "elite") { e.vx += kx * 0.6; if (ky > 3 && e.kind !== "drone") { e.vy = ky; e.air = true; } if (e.st === 1 && melee) { e.st = 4; e.t = 0.3; } else if (e.st !== 1) { e.st = 4; e.t = 0.22; } }
    if (e.f && e.st === 4) { e.f.anim = A.hit; e.f.u = 0; }
  }
  private killFoe(e: Foe, kx: number, ky: number) {
    e.dead = true; e.burst = false; this.kills++; this.zoneKills++;
    if (this.kills % 25 === 0) this.opts.onKills?.(this.kills);
    const s = e.def.scale;
    if (e.f) { this.figs.ragdoll(e.f, kx * 1.6 + this.face * 2, 5 + ky * 0.8, 1.2); sfx("thud", { delay: 0.25, gain: 0.5 }); }
    else { this.blasts.boom(e.x, e.y, 0, 1.4); sfx("boom", { gain: 0.5 }); e.on = false; }
    this.glow.burst(e.x, e.y + 1 * s, 0.3, 14, 7, 0.45, 0.7, e.f ? e.f.glow.getHex() : 0xff8a3a, 6);
    // gems and drops
    const gems = e.value + (Math.random() < 0.3 ? 1 : 0);
    for (let k = 0; k < Math.min(6, gems); k++) this.drop(0, e.x, e.y + 1.2, 1);
    const r = Math.random();
    if (r < 0.006) this.drop(1, e.x, e.y + 1.2); else if (r < 0.035) this.drop(2, e.x, e.y + 1.2); else if (r < 0.06) this.drop(3, e.x, e.y + 1.2); else if (r < 0.072) this.drop(4, e.x, e.y + 1.2);
    if (e.kind === "elite" || e.kind === "brute") { this.cine = this.cine ?? { kind: "finisher", t: 0, dur: 0.7 }; this.shake = 0.4; this.pop(e.x, e.y + 2.6 * s, e.kind === "elite" ? "ELITE DOWN!" : "K.O.!", "#FFE04A", true); }
    else if (this.hero.combo === 2 && this.slashT >= 0 && !this.cine && Math.random() < 0.08 && !this.reduced) this.cine = { kind: "finisher", t: 0, dur: 0.55 };
  }
  private damageAt(x: number, y: number, dmg: number, kx: number) {
    let best: Foe | null = null, bd = 4;
    for (const e of this.foes) { if (!e.on || e.dead) continue; const d = Math.abs(e.x - x) + Math.abs(e.y + 1 - y) * 0.5; if (d < bd) { bd = d; best = e; } }
    if (best) { this.hitFoe(best, dmg, kx, 0, false); return; }
    for (const c of this.pylons) if (c.on && Math.abs(c.x - x) < 1.5) { this.damageObj(c, dmg, "pylon"); return; }
    for (const c of this.cages) if (c.on && Math.abs(c.x - x) < 1.5) { this.damageObj(c, dmg, "cage"); return; }
    if (this.boss.on && !this.boss.dead) this.hitBoss(dmg, x, y);
  }
  private blast(x: number, y: number, r: number, dmg: number, hurtHero = false) {
    this.blasts.boom(x, y + 0.6, 0.2, r * 0.32); this.shake = Math.max(this.shake, 0.3 + r * 0.04); this.world.flash(0.08);
    sfx(r > 5 ? "boom_big" : "boom", { pan: clamp((x - this.hx) / 20, -1, 1) });
    for (const e of this.foes) if (e.on && !e.dead) { const d = Math.abs(e.x - x) + Math.abs(e.y - y) * 0.6; if (d < r) this.hitFoe(e, dmg * (1 - d / r * 0.5), Math.sign(e.x - x) * 8, 9, false); }
    for (const c of this.pylons) if (c.on && Math.abs(c.x - x) < r + 1) this.damageObj(c, dmg, "pylon");
    for (const c of this.cages) if (c.on && Math.abs(c.x - x) < r + 1) this.damageObj(c, dmg, "cage");
    if (this.boss.on && !this.boss.dead && Math.abs(this.boss.x - x) < r + 3) this.hitBoss(dmg * 0.7, x, y + 1);
    if (hurtHero && Math.abs(this.hx - x) < r && Math.abs(this.hy - y) < r) this.hurt(dmg * 0.15, Math.sign(this.hx - x) * 8);
    this.crateBlast(x, r);
  }
  private hurt(dmg: number, kx = 0) {
    if (this.mode !== "play" || this.dashT > 0 || this.inv > 0) return;
    if (this.powers.shield > 0) { this.sparks(this.hx, this.hy + 1.2, 0x5ab8ff); return; }
    const armor = 1 - this.opts.upgrades.armor * 0.06;
    this.hp -= dmg * armor * (0.9 + this.plan.d * 0.9) * this.assist;
    this.hvx += kx; this.inv = 0.35; this.hero.flash = 0.1; this.shake = Math.max(this.shake, 0.25);
    sfx("hurt", { rate: 0.95 + Math.random() * 0.1 });
    this.opts.onEvent({ k: "warn", text: "" });
    if (this.hp <= 0) this.goDown();
  }
  private goDown() {
    this.hp = 0; this.mode = "down"; this.endT = 2.2; this.cine = { kind: "down", t: 0, dur: 2 };
    this.figs.ragdoll(this.hero, -this.face * 5, 7, 1);
    sfx("fail");
  }
  private revive() {
    if (this.lives > 1) {
      this.lives--; this.opts.onLives(this.lives); this.opts.onEvent({ k: "down", lives: this.lives });
      this.hp = this.maxHp; this.inv = 2.5; this.makeHero(); this.mode = "play";
      // a shockwave clears the space around you
      for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - this.hx) < 7) this.hitFoe(e, 9999, Math.sign(e.x - this.hx) * 10, 8, false);
      for (let k = 0; k < 30; k++) { const a = (k / 30) * Math.PI * 2; this.glow.spawn(this.hx, this.hy + 1, 0.3, Math.cos(a) * 12, Math.sin(a) * 12, 0, 0.5, 1.2, this.hero.glow.getHex()); }
      sfx("power");
    } else {
      this.lives = START_LIVES; this.opts.onLives(this.lives); this.assist = Math.max(0.5, this.assist * 0.85);
      this.opts.onEvent({ k: "fail", why: "Out of lives — the zone starts over" });
      this.restartZone();
    }
  }

  // ---------------------------------------------------------------- spawning
  private spawn(dt: number) {
    const z = this.zone, d = this.plan.d;
    if (z.kind === "boss") return;
    this.zoneT += dt;
    const alive = this.foes.reduce((n, e) => n + (e.on && !e.dead ? 1 : 0), 0);
    const cap = Math.round((this.phone ? 14 : 18) + d * (this.phone ? 8 : 12));
    if (z.kind === "elite") {
      const eliteAlive = this.foes.some((e) => e.on && !e.dead && e.kind === "elite");
      this.eliteT -= dt;
      if (!eliteAlive && this.elitesLeft > 0 && this.eliteT <= 0) { this.elitesLeft--; this.eliteT = 6; const e = this.spawnFoe("elite", this.hx + 13); if (e) { this.opts.onEvent({ k: "radio", text: "A blade master steps in!" }); sfx("warn"); } }
    }
    const left = z.goal - this.zoneKills - alive;
    if (left <= 0 || alive >= cap) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    const rate = (1.35 + d * 2.2) * z.rate * Math.min(1, 0.5 + this.zoneT / 16);
    this.spawnT = 1 / rate;
    const n = Math.random() < 0.22 ? Math.min(left, 2 + Math.floor(Math.random() * 3)) : 1;
    const mix = z.mix, total = Object.values(mix).reduce((a, b) => a + (b ?? 0), 0);
    for (let k = 0; k < n; k++) {
      let r = Math.random() * total, kind: EKind = "grunt";
      for (const q of EKINDS) { r -= mix[q] ?? 0; if (r <= 0) { kind = q; break; } }
      let x: number;
      if (this.walls) x = Math.random() < 0.5 ? this.wallL + 1 + Math.random() * 2 : this.wallR - 1 - Math.random() * 2;
      else { const side = Math.random() < 0.75 ? 1 : -1; x = this.hx + side * (15 + Math.random() * 9); }
      if (kind === "sniper" && !this.walls) x = this.hx + (18 + Math.random() * 4);
      this.spawnFoe(kind, x);
    }
  }
  private spawnFoe(kind: EKind, x: number) {
    const e = this.foes.find((q) => !q.on); if (!e) return null;
    const def = FOE[kind], d = this.plan.d, reg = regionOf(this.plan.region);
    const air = kind === "drone" || kind === "jet";
    e.on = true; e.kind = kind; e.def = def; e.x = x; e.y = this.world.h(x) + (air ? 5 + Math.random() * 2.5 : 0); e.vx = 0; e.vy = 0; e.air = false;
    e.max = e.hp = def.hp * (1 + d * 3.2) * this.assist; e.shield = kind === "shield" ? e.max * 1.2 : 0;
    e.st = 0; e.t = 0; e.cd = 0.8 + Math.random() * 1.2; e.face = x > this.hx ? -1 : 1; e.swing = -1; e.stun = 0; e.value = def.value; e.alt = e.y - this.world.h(x);
    e.dead = false; e.burst = false; e.tx = (Math.random() - 0.5) * 2; e.combo = 0; e.enter = 0.35; e.dmg = def.dmg * (1 + d * 1.6); e.slow = 0.85 + Math.random() * 0.3;
    if (kind === "drone") { e.f = null; }
    else {
      const body = kind === "elite" ? "#1A1A22" : kind === "brute" ? tc2.set(reg.foe[0]).multiplyScalar(0.8).getStyle() : reg.foe[0];
      const glow = kind === "elite" ? reg.accent : kind === "ninja" ? "#FF3A5A" : reg.foe[1];
      const f = this.figs.add(x, e.y, -0.25 + Math.random() * 0.4, def.scale * (0.96 + Math.random() * 0.08), body, glow);
      if (!f) { e.on = false; return null; }
      e.f = f; f.face = e.face; f.thick = 0.01; f.grounded = !air;
      f.blade = kind === "blade" || kind === "ninja" || kind === "elite" ? 1 : 0; f.bladeLen = kind === "ninja" ? 0.8 : kind === "elite" ? 1.5 : 1.1;
      f.head = kind === "brute" ? "hammer" : "none"; if (kind === "brute") { f.blade = 1; f.bladeLen = 1.2; }
      f.gun = kind === "gunner" || kind === "sniper" || kind === "jet" ? 1 : 0; f.shield = kind === "shield"; f.jet = kind === "jet";
      f.anim = air ? A.fly : A.idle;
    }
    // glitch in
    this.glitch(x, e.y + 1, tc.set(reg.foe[1]).getHex());
    return e;
  }

  // ---------------------------------------------------------------- the enemies
  private foesUpdate(dt0: number) {
    const slowK = this.powers.slowmo > 0 ? 0.45 : 1, dt = dt0 * slowK;
    const H = this.world.h, hx = this.hx, hy = this.hy;
    for (const e of this.foes) {
      if (!e.on || e.dead) continue;
      const f = e.f, def = e.def;
      // left far behind (or far ahead): it glitches back in near you
      if (!this.walls && Math.abs(e.x - hx) > 32 && e.enter <= 0) {
        e.x = hx + (Math.random() < 0.7 ? this.face : -this.face) * (13 + Math.random() * 6); e.y = H(e.x) + (e.kind === "drone" || e.kind === "jet" ? 5 : 0); e.st = 0; e.vx = 0; e.air = false; e.enter = 0.35;
        if (f) { f.x = e.x; f.y = e.y; f.thick = 0.01; }
        this.glitch(e.x, e.y + 1, f ? f.glow.getHex() : 0xff5a3a);
      }
      if (e.enter > 0) { e.enter -= dt0; if (f) f.thick = 1 - Math.max(0, e.enter) / 0.35; if (e.enter > 0) { if (f) { f.x = e.x; f.y = e.y; } continue; } }
      // who to go for: the hero, or the data core when it's closer
      let tx = hx, ty = hy;
      if (this.core.on && Math.abs(this.core.x - e.x) < 5 && Math.abs(this.core.x - e.x) < Math.abs(hx - e.x)) { tx = this.core.x; ty = this.core.y; }
      for (const a of this.allies) if (a.on && Math.abs(a.x - e.x) < Math.abs(tx - e.x) - 1.5) { tx = a.x; ty = a.y; }
      const dx = tx - e.x, dist = Math.abs(dx);
      if (e.stun > 0) { e.stun -= dt; if (f) { f.anim = A.stun; } e.vx *= 0.9; }
      else if (e.st === 4) { e.t -= dt; if (e.t <= 0) { e.st = 0; e.cd = Math.max(e.cd, 0.5); } }
      else if (e.st === 0) {
        // approach
        e.face = Math.sign(dx) || e.face;
        const ranged = e.kind === "gunner" || e.kind === "bomber" || e.kind === "sniper" || e.kind === "drone" || e.kind === "jet";
        const keep = e.kind === "sniper" ? 15 : ranged ? 7 + e.tx * 2 : e.kind === "ninja" ? 5 : def.range * 0.8;
        const want = dist > keep + 0.6 ? Math.sign(dx) : ranged && dist < keep - 2.5 ? -Math.sign(dx) * 0.6 : 0;
        e.vx += (want * def.speed * e.slow - e.vx) * Math.min(1, dt * 6);
        e.cd -= dt;
        if (e.cd <= 0 && dist < def.range + (ranged ? 2 : 0.2) && Math.abs(ty + 1 - (e.y + 1)) < (ranged ? 12 : 2.2)) { e.st = 1; e.t = def.wind; if (f) { f.red = def.wind; } if (e.kind === "sniper") sfx("sniper_lock", { gain: 0.6 }); }
      } else if (e.st === 1) {
        // the wind-up
        e.vx *= 0.85; e.t -= dt; e.face = Math.sign(dx) || e.face;
        if (e.kind === "brute" && e.t < def.wind) this.warnAt(e.x + e.face * 1.6, e.y, 3.6, def.wind);
        if (e.t <= 0) this.strike(e, tx, ty);
      } else if (e.st === 2) {
        // the strike moving (ninja dash, elite flurry)
        e.t -= dt;
        if (e.kind === "ninja" || e.kind === "elite") {
          e.vx = e.face * (e.kind === "ninja" ? 18 : 12);
          if (Math.abs(e.x - hx) < 1.2 && Math.abs(e.y - hy) < 1.6 && e.swing !== -99) { e.swing = -99; this.hurt(e.dmg, e.face * 6); }
        }
        if (e.t <= 0) { e.st = 3; e.t = 0.4; e.vx *= 0.3; if (e.kind === "elite" && e.combo < 2) { e.combo++; e.st = 1; e.t = 0.25; e.swing = -1; } else e.combo = 0; }
      } else if (e.st === 3) { e.vx *= 0.85; e.t -= dt; if (e.t <= 0) { e.st = 0; e.cd = 1.1 + Math.random() * 1.4 - this.plan.d * 0.6; e.swing = -1; } }
      // separation
      for (const o of this.foes) if (o !== e && o.on && !o.dead && Math.abs(o.x - e.x) < 0.65 && Math.abs(o.y - e.y) < 1.5) e.vx += (e.x < o.x ? -1 : 1) * 2.2 * dt * 10;
      // move
      e.x += e.vx * dt;
      if (this.walls) e.x = clamp(e.x, this.wallL + 0.5, this.wallR - 0.5);
      const g = H(e.x);
      if (e.kind === "drone" || e.kind === "jet") {
        const alt = g + 5 + Math.sin(this.time * 1.3 + e.tx * 3) * 1.2;
        e.y += (alt - e.y) * Math.min(1, dt * 2);
      } else if (e.air) { e.vy -= 30 * dt; e.y += e.vy * dt; if (e.y <= g) { e.y = g; e.air = false; e.vy = 0; } }
      else e.y = g;
      // pose
      if (f) {
        f.x = e.x; f.y = e.y; f.face = e.face; f.grounded = !e.air && e.kind !== "jet";
        if (e.stun > 0) f.anim = A.stun;
        else if (e.st === 4) { f.anim = A.hit; f.u += dt * 4; }
        else if (e.kind === "jet") { f.anim = A.fly; f.aim = Math.atan2((hx - e.x) * e.face, -(hy + 1 - e.y - 1)); if (this.time % 0.05 < dt) this.glow.spawn(e.x - e.face * 0.2, e.y + 0.4, -0.3, 0, -4, 0, 0.2, 0.9, 0xff8a3a, 0, 0, 0, 0.7); }
        else if (e.st === 1) { f.anim = e.kind === "gunner" || e.kind === "sniper" ? A.shoot : e.kind === "bomber" ? A.throwing : e.kind === "shield" ? A.block : A.windup; f.u = 0.1; if (f.gun) f.aim = Math.atan2((tx - e.x) * e.face, -(ty + 1.1 - e.y - 1.2)); }
        else if (e.st === 2 || e.st === 3) { f.anim = e.kind === "grunt" || e.kind === "shield" ? A.punch : e.kind === "bomber" ? A.throwing : e.kind === "ninja" ? A.dash : f.gun ? A.shoot : A.slash; f.u = Math.min(1, f.u + dt * 3.5); f.combo = e.combo; }
        else if (Math.abs(e.vx) > 0.6) { f.anim = A.run; f.cyc += dt * (5 + Math.abs(e.vx) * 1.2); if (f.gun) f.aim = Math.PI / 2; }
        else { f.anim = e.kind === "shield" ? A.block : A.idle; if (f.gun) f.aim = Math.atan2((tx - e.x) * e.face, -(ty + 1.1 - e.y - 1.2)); }
      }
    }
  }
  private strike(e: Foe, tx: number, ty: number) {
    const f = e.f, def = e.def;
    e.st = 3; e.t = 0.45; if (f) f.u = 0;
    switch (e.kind) {
      case "grunt": case "blade": case "shield": {
        e.st = 3; e.t = 0.35;
        if (Math.abs(tx - e.x) < def.range + 0.3 && Math.abs(ty - e.y) < 1.8) { this.strikeAt(tx, e.dmg, e.face); sfx(e.kind === "blade" ? "swing" : "punch", { gain: 0.6 }); }
        else sfx("whoosh", { gain: 0.3 });
        break;
      }
      case "brute": { this.shake = 0.35; sfx("slam"); this.fx.burst(e.x + e.face * 1.6, e.y + 0.2, 0.2, 14, 6, 0.6, 1.2, 0x8a8090, 4); if (Math.abs(this.hx - (e.x + e.face * 1.6)) < 2.2 && this.onGround) this.hurt(e.dmg, e.face * 12); else if (this.core.on && Math.abs(this.core.x - e.x) < 3) this.hitCore(e.dmg); break; }
      case "ninja": case "elite": e.st = 2; e.t = e.kind === "ninja" ? 0.32 : 0.22; e.swing = -1; sfx("dash", { gain: 0.6 }); break;
      case "gunner": case "jet": { if (f) { const dx = tx - f.gunX, dy = ty + 1.1 - f.gunY, l = Math.sqrt(dx * dx + dy * dy) || 1; this.fireFoe(f.gunX, f.gunY, (dx / l) * 15, (dy / l) * 15, e.dmg, 0); this.glow.spawn(f.gunX, f.gunY, 0, 0, 0, 0, 0.06, 0.9, 0xff5a3a); sfx("enemy_shot", { pan: clamp((e.x - this.hx) / 20, -1, 1) }); } break; }
      case "sniper": { if (f) { const dx = tx - f.gunX, dy = ty + 1.1 - f.gunY, l = Math.sqrt(dx * dx + dy * dy) || 1; this.fireFoe(f.gunX, f.gunY, (dx / l) * 62, (dy / l) * 62, e.dmg, 1, 0.8); sfx("sniper_shot"); } e.cd = 2.5; break; }
      case "bomber": { if (f) { const lx = tx + (Math.random() - 0.5) * 3, t = 1.05, vx = (lx - f.handX) / t, vy = (this.world.h(lx) - f.handY) / t + 0.5 * 26 * t; this.fireFoe(f.handX, f.handY, vx, vy, e.dmg, 2, 3); this.warnAt(lx, this.world.h(lx), 3.2, t); sfx("throw", { gain: 0.5 }); } break; }
      case "drone": { const dx = tx - e.x, dy = ty + 1 - e.y, l = Math.sqrt(dx * dx + dy * dy) || 1; this.fireFoe(e.x, e.y - 0.3, (dx / l) * 13, (dy / l) * 13, e.dmg, 0); sfx("enemy_shot", { rate: 1.3, gain: 0.7 }); e.cd = 1.6; break; }
    }
  }
  private strikeAt(tx: number, dmg: number, face: number) {
    if (Math.abs(tx - this.hx) < 0.01 || (Math.abs(this.hx - tx) < 2.5)) this.hurt(dmg, face * 5);
    else if (this.core.on && Math.abs(this.core.x - tx) < 0.5) this.hitCore(dmg);
  }
  private warnAt(x: number, y: number, w: number, t: number) {
    const s = this.warns.find((q) => q.on && Math.abs(q.x - x) < 0.5 && q.max - q.t > 0.05) ?? this.warns.find((q) => !q.on); if (!s) return;
    if (!s.on) { s.on = true; s.x = x; s.y = y; s.w = w; s.t = 0; s.max = t; }
  }

  // ---------------------------------------------------------------- allies
  private addAlly(x: number, clone: boolean) {
    const a = this.allies.find((q) => !q.on); if (!a) return;
    const h = heroOf(this.opts.hero);
    a.on = true; a.clone = clone; a.t = clone ? 15 : 25; a.cd = 0.5; a.x = x; a.y = this.world.h(x); a.face = 1;
    a.f = this.figs.add(x, a.y, -0.4, 0.95, clone ? "#2A2A3A" : "#E8F0FF", clone ? h.glow : regionOf(this.plan.region).edge);
    if (a.f) { a.f.blade = 1; a.f.bladeLen = 1; a.f.dim = clone ? 0.9 : 1; }
    this.glitch(x, a.y + 1, clone ? 0xb06aff : 0x5af0ff);
  }
  private alliesUpdate(dt: number) {
    for (const a of this.allies) {
      if (!a.on || !a.f) continue;
      a.t -= dt;
      if (a.t <= 0) { this.glitch(a.x, a.y + 1, 0x9aa0ff); this.figs.free(a.f); a.f = null; a.on = false; continue; }
      const t = this.nearestFoe(a.x, 14);
      const f = a.f;
      const goal = t ? t.x : this.hx - this.face * 2;
      const dx = goal - a.x; a.face = Math.sign(dx) || a.face;
      if (t && Math.abs(dx) < 1.6) {
        a.cd -= dt; f.anim = A.slash; f.u = (f.u + dt * 3) % 1;
        if (a.cd <= 0) { a.cd = 0.45; this.hitFoe(t, 30 * power(this.stage) * (a.clone ? 1.4 : 1), a.face * 4, 2, true); }
      } else if (Math.abs(dx) > 1) { a.x += Math.sign(dx) * 7.5 * dt; f.anim = A.run; f.cyc += dt * 13; }
      else f.anim = A.idle;
      a.y = this.world.h(a.x); f.x = a.x; f.y = a.y; f.face = a.face;
    }
  }

  // ---------------------------------------------------------------- bullets
  private bullets(dt: number) {
    const H = this.hb, E = this.eb, gnd = this.world.h;
    for (let i = 0; i < HBN; i++) {
      const j = i * 8, kind = H[j + 7] - 1; if (kind < 0) continue;
      H[j + 4] -= dt;
      const grav = kind >= 2 && kind <= 5 ? 26 : 0;
      H[j + 3] -= grav * dt; H[j] += H[j + 2] * dt; H[j + 1] += H[j + 3] * dt;
      if (kind === 1 && this.time % 0.04 < dt) this.fx.spawn(H[j], H[j + 1], 0.2, 0, 0.5, 0, 0.5, 0.9, 0x707880, 0, 1.2, 0.5, 0.6);
      // thrown bombs land
      if (grav) {
        if (H[j + 1] <= gnd(H[j]) + 0.2 || H[j + 4] <= 0) {
          H[j + 7] = 0; const x = H[j], y = gnd(x);
          if (kind === 2) this.blast(x, y, specialOf("grenade").radius, specialOf("grenade").damage * this.dmgK());
          else if (kind === 3) { this.blast(x, y, 3, specialOf("cluster").damage * this.dmgK()); for (let k = 0; k < 4; k++) this.fireHero(x, y + 0.4, (k - 1.5) * 4, 9 + Math.random() * 3, 0, 4, 0); }
          else if (kind === 4) this.blast(x, y, 2.6, specialOf("cluster").damage * 0.7 * this.dmgK());
          else if (kind === 5) { const s = this.specials.find((q) => !q.on); if (s) { s.on = true; s.kind = 2; s.x = x; s.y = y + 1.6; s.t = 0; } sfx("blackhole"); }
        }
        continue;
      }
      if (H[j + 4] <= 0 || H[j + 1] < gnd(H[j]) - 0.2) { if (kind === 1) this.blast(H[j], H[j + 1], 3, H[j + 5]); H[j + 7] = 0; continue; }
      // hits
      let hit = false;
      for (const e of this.foes) {
        if (!e.on || e.dead || e.enter > 0) continue;
        const s = e.def.scale, x = H[j], y = H[j + 1];
        const inBox = e.kind === "drone" ? Math.abs(x - e.x) < 0.8 && Math.abs(y - e.y) < 0.6 : Math.abs(x - e.x) < 0.42 * s + 0.1 && y > e.y && y < e.y + 1.95 * s;
        if (!inBox) continue;
        if (kind === 1) { this.blast(x, y, 3, H[j + 5]); hit = true; H[j + 6] = 0; break; }
        if (e.kind === "shield" && e.shield > 0 && Math.sign(H[j + 2]) === -e.face) { e.shield -= H[j + 5] * 0.5; this.sparks(e.x + e.face * 0.5, y, 0xffffff); sfx("clang", { gain: 0.3, rate: 1.4 }); hit = true; H[j + 6] = 0; break; }
        this.hitFoe(e, H[j + 5], Math.sign(H[j + 2]) * 1.5, 0, false);
        this.sparks(x, y, 0xffd080);
        hit = true;
        if (H[j + 6] > 0) { H[j + 6]--; hit = false; H[j] += Math.sign(H[j + 2]) * 0.8; }
        break;
      }
      if (!hit) {
        const x = H[j], y = H[j + 1];
        for (const c of this.pylons) if (c.on && Math.abs(x - c.x) < 0.6 && y > c.y && y < c.y + 5) { this.damageObj(c, H[j + 5], "pylon"); hit = true; break; }
        if (!hit) for (const c of this.cages) if (c.on && Math.abs(x - c.x) < 1.1 && y > c.y && y < c.y + 2.6) { this.damageObj(c, H[j + 5], "cage"); hit = true; break; }
        if (!hit && this.boss.on && !this.boss.dead && this.bossHitTest(x, y)) {
          const blocked = this.boss.block > 0 && Math.sign(H[j + 2]) === -this.boss.face;
          if (blocked) { this.sparks(x, y, 0xffffff); sfx("clang", { gain: 0.3 }); } else this.hitBoss(H[j + 5], x, y);
          if (kind === 1) this.blast(x, y, 3, H[j + 5] * 0.5);
          hit = true;
        }
        if (!hit && this.crateBullet(x, y, H[j + 5])) hit = true;
      }
      if (hit) H[j + 7] = 0;
    }
    for (let i = 0; i < EBN; i++) {
      const j = i * 8; if (!E[j + 7]) continue;
      const kind = E[j + 6];
      E[j + 4] -= dt;
      const grav = kind === 2 || kind === 3 ? 26 : 0;
      E[j + 3] -= grav * dt; E[j] += E[j + 2] * dt; E[j + 1] += E[j + 3] * dt;
      if (E[j + 4] <= 0) { E[j + 7] = 0; continue; }
      const x = E[j], y = E[j + 1], g = gnd(x);
      if (grav) {
        if (y <= g + 0.15) { E[j + 7] = 0; this.blasts.boom(x, g + 0.4, 0.2, kind === 3 ? 1.5 : 1.1); sfx("boom", { gain: 0.6, pan: clamp((x - this.hx) / 20, -1, 1) }); this.shake = Math.max(this.shake, 0.2); if (Math.abs(this.hx - x) < (kind === 3 ? 2.4 : 1.9) && this.hy < g + 2.2) this.hurt(E[j + 5], Math.sign(this.hx - x) * 7); if (this.core.on && Math.abs(this.core.x - x) < 2.5) this.hitCore(E[j + 5]); }
        continue;
      }
      if (y < g - 0.1) { E[j + 7] = 0; continue; }
      if (Math.abs(x - this.hx) < 0.45 && y > this.hy && y < this.hy + 1.95) { E[j + 7] = 0; this.hurt(E[j + 5], Math.sign(E[j + 2]) * 3); this.sparks(x, y, 0xff5a3a); continue; }
      if (this.core.on && Math.abs(x - this.core.x) < 1.2 && y < this.core.y + 4.6) { E[j + 7] = 0; this.hitCore(E[j + 5]); }
    }
  }
  private sparks(x: number, y: number, hex: number) { for (let k = 0; k < 5; k++) this.glow.spawn(x, y, 0.4, (Math.random() - 0.5) * 12, (Math.random() - 0.2) * 9, (Math.random() - 0.5) * 3, 0.22, 0.42, hex, 18); }
  private glitch(x: number, y: number, hex: number) { for (let k = 0; k < 14; k++) this.glow.spawn(x + (Math.random() - 0.5) * 1.2, y + (Math.random() - 0.5) * 2.2, 0.2, (Math.random() - 0.5) * 3, Math.random() * 3, 0, 0.4 + Math.random() * 0.3, 0.55, hex, -2); sfx("glitch", { gain: 0.35, rate: 0.9 + Math.random() * 0.3 }); }
  private lightning(x0: number, y0: number, x1: number, y1: number, hex: number) {
    tc.setHex(hex); let px = x0, py = y0;
    for (let k = 1; k <= 5; k++) { const t = k / 5, nx = x0 + (x1 - x0) * t + (k < 5 ? (Math.random() - 0.5) * 0.9 : 0), ny = y0 + (y1 - y0) * t + (k < 5 ? (Math.random() - 0.5) * 0.9 : 0); this.boltQ.push(px, py, nx, ny); px = nx; py = ny; }
    if (this.boltQ.length > 160) this.boltQ.splice(0, this.boltQ.length - 160);
    this.boltT = 0.08; this.boltC.setHex(hex);
  }
  private boltQ: number[] = []; private boltT = 0; private boltC = new THREE.Color();

  // ---------------------------------------------------------------- specials, items, objectives
  private specialsUpdate(dt: number) {
    for (const s of this.specials) {
      if (!s.on) continue;
      s.t += dt;
      if (s.kind === 1) {
        // the orbital lance sweeps forward
        const x = s.x + s.y * s.t * 9;
        if (this.time % 0.08 < dt) { for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - x) < specialOf("orbital").radius) this.hitFoe(e, specialOf("orbital").damage * 0.12 * this.dmgK(), s.y * 2, 6, false); if (this.boss.on && Math.abs(this.boss.x - x) < 3) this.hitBoss(specialOf("orbital").damage * 0.12 * this.dmgK(), x, this.boss.y + 2); this.crateBlast(x, 1.5); }
        if (this.time % 0.03 < dt) this.glow.spawn(x, this.world.h(x) + 0.3, 0.3, (Math.random() - 0.5) * 8, Math.random() * 6, 0, 0.4, 1.5, 0xff4ad8, 10);
        this.shake = Math.max(this.shake, 0.15);
        if (s.t > 1.6) s.on = false;
      } else if (s.kind === 2) {
        // the black hole pulls them in, then crushes them
        for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - s.x) < 9) { e.vx += (s.x - e.x) * 4 * dt; e.stun = Math.max(e.stun, 0.2); }
        if (this.time % 0.03 < dt) { const a = Math.random() * 6.28; this.glow.spawn(s.x + Math.cos(a) * 3, s.y + Math.sin(a) * 3, 0.3, -Math.cos(a) * 6, -Math.sin(a) * 6, 0, 0.5, 0.9, 0xb06aff); }
        if (s.t > 2.4) { s.on = false; this.blast(s.x, s.y - 1.6, specialOf("blackhole").radius, specialOf("blackhole").damage * this.dmgK()); }
      }
    }
  }
  private drop(kind: Item["kind"], x: number, y: number, val = 1) {
    const it = this.items.find((q) => !q.on); if (!it) return;
    it.on = true; it.kind = kind; it.x = x; it.y = y; it.vx = (Math.random() - 0.5) * 5; it.vy = 5 + Math.random() * 4; it.t = 0; it.val = val; it.pw = POWERS[Math.floor(Math.random() * POWERS.length)];
  }
  private itemsUpdate(dt: number) {
    const mr = magnetR(this.opts.upgrades.magnet) * (this.powers.magnet > 0 ? 3 : 1);
    for (const it of this.items) {
      if (!it.on) continue;
      it.t += dt;
      const dx = this.hx - it.x, dy = this.hy + 1 - it.y, d = Math.sqrt(dx * dx + dy * dy);
      if (it.t > 0.35 && (d < mr || it.kind > 0 && d < 1.6) && this.mode === "play") { const k = Math.min(1, dt * 9); it.x += dx * k * (it.kind === 0 ? 1 : 0.8); it.y += dy * k; }
      else { it.vy -= 22 * dt; it.x += it.vx * dt; it.y += it.vy * dt; const g = this.world.h(it.x) + 0.35; if (it.y < g) { it.y = g; it.vy = Math.abs(it.vy) * 0.35; it.vx *= 0.6; } }
      if (d < 0.9 && this.mode === "play") { it.on = false; this.collect(it); continue; }
      if (it.t > 14) it.on = false;
    }
  }
  private collect(it: Item) {
    switch (it.kind) {
      case 0: this.addCoins(it.val); sfx("gem", { rate: 0.95 + Math.random() * 0.2 }); this.glow.spawn(it.x, it.y, 0.3, 0, 1, 0, 0.2, 0.6, 0x9afcff); break;
      case 1: this.lives = Math.min(5, this.lives + 1); this.opts.onLives(this.lives); sfx("life"); this.opts.onEvent({ k: "pickup", what: "life" }); break;
      case 2: this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.35); sfx("medkit"); this.opts.onEvent({ k: "pickup", what: "medkit" }); break;
      case 3: this.powers[it.pw] = POWER_SECS[it.pw]; sfx("power"); this.opts.onEvent({ k: "pickup", what: it.pw }); break;
      case 4: this.bombs = Math.min(bombCap(this.opts.upgrades.special) + 2, this.bombs + 2); this.opts.onBombs(this.bombs); sfx("power", { rate: 1.2 }); this.opts.onEvent({ k: "pickup", what: "bomb" }); break;
    }
  }
  addCoins(n: number) { this.coins += n; this.opts.onCoins(this.coins); }
  private damageObj(o: Obj, dmg: number, kind: "cage" | "pylon") {
    if (!o.on) return;
    o.hp -= dmg; o.hit = 0.12; this.sparks(o.x, o.y + (kind === "pylon" ? 3 : 1.3), 0xffffff);
    if (o.hp > 0) { if (kind === "cage") sfx("clang", { gain: 0.4, rate: 1.3 }); return; }
    o.on = false;
    if (kind === "cage") {
      sfx("cage"); this.fx.burst(o.x, o.y + 1.2, 0.2, 10, 5, 0.6, 0.9, 0x8a90a0, 6);
      if (o.fig) { this.figs.free(o.fig); o.fig = null; }
      this.addAlly(o.x, false); this.addCoins(15);
      this.opts.onEvent({ k: "radio", text: "Hostage freed — they fight with you!" });
    } else {
      sfx("pylon"); this.blast(o.x, o.y + 2, 4.5, 200 * this.dmgK()); this.world.flash(0.25);
      for (let k = 0; k < 6; k++) this.blasts.debris(o.x, o.y + 3, 0, (Math.random() - 0.5) * 12, 6 + Math.random() * 8, (Math.random() - 0.5) * 4, 0.4, 0x3a4252);
      this.addCoins(25); this.opts.onEvent({ k: "radio", text: "Pylon down!" });
    }
  }
  private hitCore(dmg: number) {
    const c = this.core; if (!c.on) return;
    c.hp -= dmg * 0.9; c.hit = 0.15;
    if (c.hp < c.max * 0.3 && Math.random() < 0.05) { this.opts.onEvent({ k: "warn", text: "The core is breaking!" }); sfx("core_alarm"); }
    if (c.hp > 0) return;
    this.blasts.boom(c.x, c.y + 3, 0, 2); this.shake = 0.6; sfx("pylon");
    if (this.lives > 1) {
      // the core reboots, but it costs a life
      this.lives--; this.opts.onLives(this.lives); c.hp = c.max * 0.6;
      for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - c.x) < 6) this.hitFoe(e, 9999, Math.sign(e.x - c.x) * 10, 8, false);
      this.opts.onEvent({ k: "fail", why: "Core down! It reboots — but it cost a life" });
    } else {
      this.lives = START_LIVES; this.opts.onLives(this.lives); this.assist = Math.max(0.5, this.assist * 0.85);
      this.opts.onEvent({ k: "fail", why: "Out of lives — the zone starts over" }); this.restartZone();
    }
  }
  private objectives(dt: number) {
    for (const o of [...this.cages, ...this.pylons]) if (o.hit > 0) o.hit -= dt;
    if (this.core.hit > 0) this.core.hit -= dt;
  }
  private checkZone() {
    const z = this.zone; if (z.kind === "boss") return;
    const cages = this.cages.some((c) => c.on), pylons = this.pylons.some((c) => c.on), elites = this.elitesLeft > 0 || this.foes.some((e) => e.on && !e.dead && e.kind === "elite");
    if (this.zoneKills >= z.goal && !cages && !pylons && !elites) this.zoneDone();
  }
  private crateSlot(k: number) { const h = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }; return { on: h(k * 1.3 + 0.4) > 0.5 && !this.broken.has(k), barrel: h(k * 2.7 + 1.1) < 0.35, x: k * 26 + 9 + h(k * 3.3) * 8 }; }
  private crateSwing(reach: number, dmg: number) { const base = Math.floor(this.hx / 26); for (let k = base - 1; k <= base + 1; k++) { const c = this.crateSlot(k); if (!c.on) continue; const dx = (c.x - this.hx) * this.face; if (dx > -0.8 && dx < reach + 0.8 && this.hy < this.world.h(c.x) + 1.8) this.breakCrate(k, dmg); } }
  private crateBullet(x: number, y: number, dmg: number) { const k = Math.floor((x - 9) / 26); for (const kk of [k, k + 1]) { const c = this.crateSlot(kk); if (c.on && Math.abs(x - c.x) < 0.7 && y < this.world.h(c.x) + 1.35) { this.breakCrate(kk, dmg); return true; } } return false; }
  private crateBlast(x: number, r: number) { const k = Math.floor(x / 26); for (let kk = k - 1; kk <= k + 1; kk++) { const c = this.crateSlot(kk); if (c.on && Math.abs(c.x - x) < r + 0.6) this.breakCrate(kk, 999); } }
  private breakCrate(k: number, dmg: number) {
    const hp = (this.crateHit.get(k) ?? 30) - dmg;
    if (hp > 0) { this.crateHit.set(k, hp); return; }
    const c = this.crateSlot(k); this.broken.add(k); this.crateHit.delete(k);
    const y = this.world.h(c.x);
    if (c.barrel) { this.blast(c.x, y, 4, 150 * this.dmgK(), true); return; }
    sfx("thud", { gain: 0.6 });
    for (let i = 0; i < 6; i++) this.blasts.debris(c.x, y + 0.7, -0.4, (Math.random() - 0.5) * 8, 4 + Math.random() * 5, (Math.random() - 0.5) * 3, 0.25, 0x3a4458);
    for (let i = 0; i < 4; i++) this.drop(0, c.x, y + 1, 2);
    const r = Math.random(); if (r < 0.3) this.drop(3, c.x, y + 1); else if (r < 0.5) this.drop(2, c.x, y + 1); else if (r < 0.62) this.drop(4, c.x, y + 1); else if (r < 0.66) this.drop(1, c.x, y + 1);
  }

  // ---------------------------------------------------------------- the boss
  private spawnBoss() {
    const B = this.boss, p = this.plan, reg = regionOf(p.region);
    B.on = true; B.kind = p.boss.kind; B.name = p.boss.name; B.dead = false; B.deadT = 0;
    B.max = B.hp = (18000 + p.d * 230000) * this.assist * (1 + Math.max(0, this.stage - 1200) / 1600);
    B.x = this.hx + 16; B.y = this.world.h(B.x); B.vx = 0; B.face = -1; B.st = 0; B.t = 0; B.atk = 0; B.step = 0; B.cd = 2.5; B.stun = 0; B.marks = 3; B.walk = 0; B.alt = 0; B.flash = 0; B.block = 0;
    B.figs[0] = null; B.figs[1] = null;
    if (B.kind === "titan" || B.kind === "warlord") {
      const f = this.figs.add(B.x, B.y, -0.6, B.kind === "titan" ? 3.2 : 2.7, B.kind === "titan" ? "#1A1E2A" : "#2A1A1A", reg.accent);
      if (f) { f.blade = 1; f.bladeLen = B.kind === "titan" ? 1.6 : 1.2; f.head = B.kind === "warlord" ? "hammer" : "none"; f.shield = B.kind === "warlord"; f.face = -1; }
      B.figs[0] = f;
    } else if (B.kind === "twins") {
      for (let k = 0; k < 2; k++) { const f = this.figs.add(B.x + k * 3, B.y, -0.3, 1.35, k ? "#F0F0F8" : "#14141C", k ? reg.edge : reg.accent); if (f) { f.blade = 1; f.bladeLen = 1.5; f.face = -1; } B.figs[k] = f; }
    } else if (B.kind === "wyrm") {
      for (let k = 0; k < SEGS; k++) { B.segX[k] = B.x + k * 1.6; B.segY[k] = B.y + 8; }
    }
    this.props.setMech(B.kind === "mech", B.x, B.y, -1);
    this.cine = { kind: "boss", t: 0, dur: this.reduced ? 1 : 2.8 };
    this.opts.onEvent({ k: "boss", name: B.name }); sfx("roar");
  }
  private bossHitTest(x: number, y: number) {
    const B = this.boss;
    if (B.kind === "wyrm") { for (let k = 0; k < SEGS; k++) { const dx = x - B.segX[k], dy = y - B.segY[k], r = k === 0 ? 1.6 : 1.2; if (dx * dx + dy * dy < r * r) return true; } return false; }
    if (B.kind === "twins") { for (const f of B.figs) if (f && Math.abs(x - f.x) < 0.7 && y > f.y && y < f.y + 2.5) return true; return false; }
    const half = B.kind === "mech" ? 2.6 : B.kind === "titan" ? 1.4 : 1.2, top = B.kind === "mech" ? 9 : B.kind === "titan" ? 6 : 5;
    return Math.abs(x - B.x) < half && y > B.y && y < B.y + top;
  }
  private hitBoss(dmg: number, x: number, y: number) {
    const B = this.boss; if (!B.on || B.dead) return;
    B.hp -= dmg * (B.stun > 0 ? 1.6 : 1);
    if (this.time - this.bossFlashT > 0.35) { this.bossFlashT = this.time; B.flash = 0.06; for (const f of B.figs) if (f) f.flash = 0.05; }
    this.hitsN++; this.comboT = 1.4;
    if (Math.random() < 0.3) this.sparks(x, y, 0xffffff);
    if (B.hp <= B.max * (B.marks / 4) && B.marks > 0 && B.hp > 0) {
      B.marks--; B.stun = 3; B.st = 0; B.atk = 0; this.shake = 0.5;
      this.pop(B.x, B.y + 6, "STAGGER!", "#FFE04A", true); sfx("slash_crit");
      if (!this.reduced) this.cine = { kind: "stagger", t: 0, dur: 1.1 };
      for (const w of this.warns) w.on = false;
    }
    if (B.hp <= 0) {
      B.dead = true; B.deadT = 0; B.hp = 0; this.zoneKills++;
      this.cine = { kind: "bossDown", t: 0, dur: 3.4 }; this.shake = 0.8; this.world.flash(0.5);
      sfx("boom_big"); sfx("roar", { rate: 0.7, delay: 0.1 });
      for (const f of B.figs) if (f) this.figs.ragdoll(f, this.face * 4, 9, 1.4);
      for (let k = 0; k < 40; k++) this.drop(0, B.x + (Math.random() - 0.5) * 3, B.y + 3, 3);
      this.drop(1, B.x, B.y + 3); this.drop(4, B.x, B.y + 3);
      for (const e of this.foes) if (e.on && !e.dead) this.killFoe(e, Math.sign(e.x - B.x) * 6, 6);
      this.opts.onEvent({ k: "bossDown", name: B.name });
    }
  }
  private bossUpdate(dt: number) {
    const B = this.boss, p = this.plan, d = p.d;
    if (B.flash > 0) B.flash -= dt;
    if (B.dead) {
      B.deadT += dt;
      if (B.kind === "mech") { this.props.setMech(B.deadT < 2.4, B.x, B.y - B.deadT * 2, B.face, B.walk, 1, 1 - B.deadT / 2.4); if (this.time % 0.2 < dt) this.blasts.boom(B.x + (Math.random() - 0.5) * 4, B.y + 3 + Math.random() * 4, 0, 1.6); }
      if (B.kind === "wyrm") { for (let k = 0; k < SEGS; k++) { B.segY[k] -= dt * (6 + k); if (this.time % 0.25 < dt && k % 4 === 0) this.blasts.boom(B.segX[k], B.segY[k], 0, 1.2); } }
      if (B.deadT > 3.2 && !this.portal.on) { this.portal.on = true; this.portal.x = this.hx + this.face * 4; this.portal.y = this.world.h(this.portal.x); this.portal.t = 0; sfx("portal"); this.zoneDone(); this.mode = "stageEnd"; this.endT = 0; }
      return;
    }
    const hx = this.hx;
    if (B.stun > 0) {
      B.stun -= dt;
      for (const f of B.figs) if (f) { f.anim = A.stun; }
      if (B.kind === "mech") this.props.setMech(true, B.x, B.y, B.face, B.walk, 1, B.flash > 0 ? 0.6 : 0);
      if (B.kind === "wyrm") this.wyrmFollow(dt, B.x, this.world.h(B.x) + 1.2);
      return;
    }
    B.t += dt;
    if (B.atk === 0) {
      // move to fighting distance and pick the next attack
      B.face = Math.sign(hx - B.x) || B.face;
      const keep = B.kind === "mech" ? 7 : B.kind === "wyrm" ? 0 : 3.5;
      const dx = hx - B.x, want = Math.abs(dx) > keep + 1 ? Math.sign(dx) : Math.abs(dx) < keep - 1 ? -Math.sign(dx) * 0.5 : 0;
      const sp = B.kind === "twins" ? 6 : B.kind === "wyrm" ? 7 : 3;
      B.vx += (want * sp - B.vx) * Math.min(1, dt * 4); B.x += B.vx * dt;
      B.cd -= dt * (1 + d * 0.6);
      if (B.cd <= 0) { B.atk = PAT[B.kind][B.step % 4]; B.step++; B.st = 1; B.t = 0; B.tx = hx; B.ty = this.hy; }
    } else this.bossAttack(dt);
    if (this.walls) B.x = clamp(B.x, this.wallL + 1.5, this.wallR - 1.5);
    B.y = B.kind === "wyrm" ? B.y : this.world.h(B.x);
    B.walk += dt * Math.abs(B.vx) * 0.8;
    // pose the boss
    if (B.kind === "titan" || B.kind === "warlord") {
      const f = B.figs[0];
      if (f) {
        f.x = B.x; f.y = B.y; f.face = B.face; f.grounded = true; f.cyc += dt * Math.abs(B.vx) * 1.3;
        f.anim = B.atk === 0 ? (Math.abs(B.vx) > 0.5 ? A.run : A.idle) : B.st === 1 ? (B.atk === 7 ? A.block : A.windup) : B.atk === 2 ? A.dash : B.atk === 5 ? A.cheer : A.slash;
        if (B.st === 2) f.u = Math.min(1, f.u + dt * 3); else f.u = 0;
        f.red = B.st === 1 ? 0.1 : 0;
      }
    } else if (B.kind === "twins") {
      for (let k = 0; k < 2; k++) {
        const f = B.figs[k]; if (!f) continue;
        const off = k === 0 ? 0 : B.face * -2.4 + Math.sin(this.time * 1.4) * 1.2;
        if (!(B.atk === 2 && B.st === 2 && k === 0)) { f.x += (B.x + off - f.x) * Math.min(1, dt * 5); }
        f.y = this.world.h(f.x); f.face = Math.sign(hx - f.x) || 1; f.grounded = true; f.cyc += dt * 9;
        f.anim = B.st === 1 ? A.windup : B.st === 2 ? (B.atk === 2 && k === 0 ? A.dash : B.atk === 3 ? A.throwing : A.slash) : Math.abs(B.vx) > 0.5 ? A.run : A.idle;
        if (B.st === 2) f.u = Math.min(1, f.u + dt * 3); else f.u = 0;
        f.red = B.st === 1 ? 0.1 : 0;
      }
    } else if (B.kind === "mech") this.props.setMech(true, B.x, B.y, B.face, B.walk, B.st === 1 && B.atk === 1 ? 0.5 : 0, B.flash > 0 ? 0.6 : B.st === 1 ? 0.15 : 0);
    else if (B.kind === "wyrm") {
      // the wyrm weaves through the air above the arena
      if (B.atk !== 6 || B.st === 1) { const cx = (this.wallL + this.wallR) / 2; B.x = cx + Math.sin(this.time * 0.6) * 9; B.y = this.world.h(B.x) + 7 + Math.sin(this.time * 1.3) * 1.5; }
      this.wyrmFollow(dt, B.x, B.y);
    }
  }
  private wyrmFollow(dt: number, x: number, y: number) {
    const B = this.boss;
    B.segX[0] += (x - B.segX[0]) * Math.min(1, dt * 6); B.segY[0] += (y - B.segY[0]) * Math.min(1, dt * 6);
    for (let k = 1; k < SEGS; k++) {
      const dx = B.segX[k] - B.segX[k - 1], dy = B.segY[k] - B.segY[k - 1], l = Math.sqrt(dx * dx + dy * dy) || 1, gap = 1.5;
      B.segX[k] = B.segX[k - 1] + (dx / l) * gap; B.segY[k] = B.segY[k - 1] + (dy / l) * gap;
    }
  }
  private bossAttack(dt: number) {
    const B = this.boss, d = this.plan.d, dmg = (24 + d * 40);
    const done = (cd: number) => { B.atk = 0; B.st = 0; B.cd = cd - d * 0.8; };
    switch (B.atk) {
      case 1: { // slam / stomp in front
        const zx = B.x + B.face * (B.kind === "mech" ? 4 : 3.4), w = B.kind === "titan" ? 7 : 6;
        if (B.st === 1) { this.warnAt(zx, this.world.h(zx), w, 1.1); if (B.t > 1.1) { B.st = 2; B.t = 0; this.shake = 0.6; sfx("slam"); this.fx.burst(zx, this.world.h(zx) + 0.2, 0.2, 24, 9, 0.7, 1.6, 0x8a8090, 4); for (let k = -3; k <= 3; k++) this.glow.spawn(zx + k, this.world.h(zx + k) + 0.2, 0.3, k * 2, 5, 0, 0.4, 1.2, 0xff6a3a, 10); if (Math.abs(this.hx - zx) < w / 2 && this.hy < this.world.h(this.hx) + 1.2) this.hurt(dmg, B.face * 14); } }
        else if (B.t > 0.7) done(2.2);
        break;
      }
      case 2: { // charge across the arena
        if (B.st === 1) { const ex = B.face > 0 ? this.wallR - 2 : this.wallL + 2; this.warnAt((B.x + ex) / 2, this.world.h((B.x + ex) / 2), Math.abs(ex - B.x), 0.9); B.vx *= 0.8; if (B.t > 0.9) { B.st = 2; B.t = 0; sfx("dash"); } }
        else { const sp = B.kind === "twins" ? 26 : 20; const f = B.kind === "twins" ? B.figs[0] : null; if (f) { f.x += B.face * sp * dt; } else B.x += B.face * sp * dt; const bx = f ? f.x : B.x;
          if (Math.abs(bx - this.hx) < 1.6 && this.hy < this.world.h(this.hx) + 1.6 && B.alt !== B.step) { B.alt = B.step; this.hurt(dmg * 0.9, B.face * 16); }
          if (this.time % 0.04 < dt) this.fx.spawn(bx, this.world.h(bx) + 0.2, 0.2, -B.face * 3, 1, 0, 0.5, 1, 0x8a8090, 0, 1, 0.5, 0.6);
          if (B.t > 1.0 || bx > this.wallR - 2 || bx < this.wallL + 2) { if (f) B.x = f.x; done(2); } }
        break;
      }
      case 3: { // volley of shells
        if (B.st === 1) { if (B.t > 0.6) { B.st = 2; B.t = 0;
            const n = 4 + Math.round(d * 4), ox = B.kind === "mech" ? B.x + B.face * 1.5 : B.kind === "wyrm" ? B.segX[0] : B.x, oy = B.kind === "mech" ? B.y + 7 : B.kind === "wyrm" ? B.segY[0] : B.y + (B.kind === "twins" ? 2 : 5);
            for (let k = 0; k < n; k++) { const lx = clamp(this.hx + (k - (n - 1) / 2) * 1.9 + (Math.random() - 0.5), this.wallL + 1, this.wallR - 1), t = 1.2 + k * 0.08, vx = (lx - ox) / t, vy = (this.world.h(lx) - oy) / t + 0.5 * 26 * t; this.fireFoe(ox, oy, vx, vy, dmg * 0.6, 3, 4); this.warnAt(lx, this.world.h(lx), 2.6, t); }
            sfx(B.kind === "mech" ? "gun_rocket" : "throw"); } }
        else if (B.t > 1.4) done(2);
        break;
      }
      case 4: { // a low laser sweep: jump it
        const y0 = B.kind === "mech" ? B.y + 5.6 : B.kind === "wyrm" ? B.segY[0] : B.y + 3, lowY = this.world.h(this.hx) + 0.8;
        if (B.st === 1) { if (Math.floor(B.t * 10) % 2 === 0) this.laserQ = 1; if (B.t > 1.1) { B.st = 2; B.t = 0; sfx("gun_laser"); } this.laserY = lowY; this.laserY0 = y0; }
        else { this.laserQ = 2; this.laserY = lowY; this.laserY0 = y0; if (this.hy < this.world.h(this.hx) + 1.1 && B.alt !== -B.step) { B.alt = -B.step; this.hurt(dmg * 0.8, B.face * 8); } if (B.t > 1.0) { this.laserQ = 0; done(2.2); } }
        break;
      }
      case 5: { // call in the troops
        if (B.st === 1 && B.t > 0.8) { B.st = 2; B.t = 0; const n = 3 + Math.round(d * 4); for (let k = 0; k < n; k++) this.spawnFoe(Math.random() < 0.6 ? "grunt" : this.plan.d > 0.3 && Math.random() < 0.4 ? "gunner" : "blade", k % 2 ? this.wallL + 1.5 : this.wallR - 1.5); sfx("roar", { rate: 1.2, gain: 0.6 }); this.opts.onEvent({ k: "radio", text: "Reinforcements!" }); }
        else if (B.st === 2 && B.t > 1) done(3);
        break;
      }
      case 6: { // the wyrm dives through you
        if (B.st === 1) { this.warnAt(B.tx, this.world.h(B.tx), 5, 1.1); this.wyrmFollow(dt, B.tx - 8, this.world.h(B.tx) + 12); if (B.t > 1.1) { B.st = 2; B.t = 0; sfx("roar", { rate: 1.3 }); } }
        else { const u = B.t / 1.2, x = B.tx - 8 + u * 16, y = this.world.h(B.tx) + 12 - Math.sin(u * Math.PI) * 12; B.x = x; B.y = y; this.wyrmFollow(dt * 3, x, y);
          if (Math.abs(B.segX[0] - this.hx) < 1.8 && Math.abs(B.segY[0] - (this.hy + 1)) < 2 && B.alt !== B.step) { B.alt = B.step; this.hurt(dmg, Math.sign(this.hx - B.segX[0]) * 10); }
          if (u > 0.4 && u < 0.6) this.shake = 0.3; if (B.t > 1.2) done(2); }
        break;
      }
      case 7: { // raise the shield
        B.block = 2.5; if (B.st === 1 && B.t > 0.3) { B.st = 2; B.t = 0; sfx("clang"); } else if (B.st === 2 && B.t > 2.5) { B.block = 0; done(1.2); }
        break;
      }
    }
  }
  private laserQ = 0; private laserY = 0; private laserY0 = 0; private bossFlashT = 0;
  private stageEnd(rdt: number) {
    this.endT += rdt;
    this.portal.t += rdt;
    if (this.endT < 1.2) { this.hero.anim = A.cheer; this.hero.x = this.hx; this.hero.y = this.hy; }
    else if (this.endT < 2.6) { const dir = Math.sign(this.portal.x - this.hx) || 1; this.face = dir; this.hx += dir * 7 * rdt; if (Math.abs(this.hx - this.portal.x) < 0.3) this.hx = this.portal.x; this.hy = this.world.h(this.hx); this.hero.anim = A.run; this.hero.cyc += rdt * 13; this.hero.x = this.hx; this.hero.y = this.hy; this.hero.face = dir; }
    else if (this.endT < 3.1) { this.hero.thick = Math.max(0.01, 1 - (this.endT - 2.6) / 0.5); if (this.endT - rdt < 2.6) { this.glitch(this.hx, this.hy + 1, 0xffffff); sfx("portal"); } }
    if (this.endT >= 2.6 && this.endT - rdt < 2.6) {
      const coins = 80 + Math.round(this.plan.d * 300);
      this.addCoins(coins); sfx("stage_clear");
      this.opts.onEvent({ k: "stageDone", n: this.stage, name: this.plan.name, coins });
      this.opts.onCheckpoint(this.stage + 1, 0);
      if (!this.cine) this.cine = { kind: "end", t: 0, dur: 2 };
    }
    if (this.endT > 4.4) { this.hero.thick = 1; this.load(this.stage + 1, 0, "intro"); }
  }

  // ---------------------------------------------------------------- the autopilot (testing, clips, the attract mode)
  private bot(dt: number) {
    this.botT -= dt; this.botJumpT -= dt;
    let goal: number | null = null, closeFoe: Foe | null = null, cd = 1e9;
    for (const e of this.foes) if (e.on && !e.dead && e.enter <= 0) { const d = Math.abs(e.x - this.hx) + (e.kind === "drone" || e.kind === "jet" ? 4 : 0); if (d < cd) { cd = d; closeFoe = e; } }
    const cage = this.cages.find((c) => c.on), pyl = this.pylons.find((c) => c.on);
    const B = this.boss;
    const danger = this.warns.find((w) => w.on && Math.abs(this.hx - w.x) < w.w / 2 + 0.8 && w.max - w.t < 0.75);
    if (B.on && !B.dead) {
      const bx = B.kind === "twins" && B.figs[0] ? B.figs[0].x : B.kind === "wyrm" ? B.segX[0] : B.x;
      goal = bx - Math.sign(bx - this.hx) * 2.2;
      if (B.stun > 0 || B.atk === 0) goal = bx - Math.sign(bx - this.hx) * 1.6;
    } else if (this.core.on) {
      // guard the core: go for whoever is nearest to it
      let best: Foe | null = null, bd = 12;
      for (const e of this.foes) if (e.on && !e.dead && e.enter <= 0) { const d = Math.abs(e.x - this.core.x); if (d < bd) { bd = d; best = e; } }
      if (best) { closeFoe = best; goal = best.x - Math.sign(best.x - this.hx) * 1.4; } else goal = this.core.x;
    } else if (cage && (!closeFoe || cd > 5)) goal = cage.x - 1.6;
    else if (pyl && (!closeFoe || cd > 5)) goal = pyl.x - 1.8;
    else if (closeFoe) goal = closeFoe.x - Math.sign(closeFoe.x - this.hx) * 1.4;
    else goal = this.hx + 6;
    let ax = 0;
    if (danger) { ax = this.hx < danger.x ? -1 : 1; if (this.dashCd <= 0 && Math.abs(this.hx - danger.x) < danger.w / 2) this.dash(); }
    else if (goal !== null && Math.abs(goal - this.hx) > 0.6) ax = Math.sign(goal - this.hx);
    this.stickX = ax;
    if (B.on && B.atk === 4 && ((B.st === 1 && B.t > 0.85) || B.st === 2) && this.botJumpT <= 0) { this.jump(); this.botJumpT = this.onGround ? 0.35 : 0.6; }
    // incoming bullets: slash to deflect or jump
    for (let i = 0; i < EBN; i++) { const j = i * 8; if (!this.eb[j + 7]) continue; const dx = this.eb[j] - this.hx; if (Math.abs(dx) < 3 && Math.sign(this.eb[j + 2]) === -Math.sign(dx)) { this.face = Math.sign(dx) || this.face; this.slash(); break; } }
    const near = (closeFoe && Math.abs(closeFoe.x - this.hx) < bladeOf(this.opts.blade).reach + 0.4 && Math.abs(closeFoe.y - this.hy) < 2.5) || (B.on && !B.dead && this.bossInReach(bladeOf(this.opts.blade).reach));
    const objNear = (cage && Math.abs(cage.x - this.hx) < 2.6) || (pyl && Math.abs(pyl.x - this.hx) < 2.8);
    if (near || objNear) { const tx = closeFoe && near ? closeFoe.x : cage && objNear ? cage.x : pyl ? pyl.x : B.x; if (this.slashT < 0) this.face = Math.sign(tx - this.hx) || this.face; this.slash(); }
    if (closeFoe && (closeFoe.kind === "drone" || closeFoe.kind === "jet") && Math.abs(closeFoe.x - this.hx) < 2.5 && this.onGround && this.botJumpT <= 0) { this.jump(); this.botJumpT = 1; }
    if (this.bombs > 0 && this.botT <= 0) {
      let n = 0; for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - this.hx) < 8) n++;
      if (n >= 6 || (B.on && B.stun > 0)) { this.useSpecial(); this.botT = 6; }
    }
  }

  // ---------------------------------------------------------------- camera
  private updateCamera(dt: number) {
    const portrait = this.h > this.w * 1.05;
    const fov = portrait ? 62 : 44;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.fx.setScale(this.h * this.renderer.getPixelRatio(), fov); this.glow.setScale(this.h * this.renderer.getPixelRatio(), fov); }
    let n = 0; for (const e of this.foes) if (e.on && !e.dead && Math.abs(e.x - this.hx) < 14) n++;
    const wantZoom = Math.min(1, n / 12) * 3 + (this.boss.on && !this.boss.dead ? (this.boss.kind === "mech" || this.boss.kind === "titan" || this.boss.kind === "wyrm" ? 7 : 4) : 0);
    this.zoom += (wantZoom - this.zoom) * Math.min(1, dt * 1.2);
    const vx = Math.abs(this.hvx) > 2 ? Math.sign(this.hvx) : this.face;
    this.lead += (vx * (portrait ? 1.2 : 3) - this.lead) * Math.min(1, dt * 1.6);
    const bossMid = this.boss.on && !this.boss.dead ? (this.boss.x - this.hx) * 0.35 : 0;
    const lx = this.hx + this.lead + bossMid, ly = this.hy + (portrait ? 4.2 : 1.9) + this.zoom * 0.25;
    const D = (portrait ? 21 : 16.5) + this.zoom;
    let px = lx - 2.4, py = ly + (portrait ? 2.6 : 2.2), pz = D, tx = lx, ty = ly, tz = 0, k = 1 - Math.exp(-dt * 5);
    const c = this.cine;
    if (this.mode === "attract") { const t = this.time * 0.12; px = this.hx - 6 + Math.sin(t) * 5; py = this.hy + 3.2; pz = 12 + Math.cos(t) * 2; tx = this.hx + 4; ty = this.hy + 5; tz = -30; k = 1 - Math.exp(-dt * 1.5); }
    else if (c) {
      const u = ease(c.t / c.dur);
      switch (c.kind) {
        case "intro": { px = THREE.MathUtils.lerp(this.hx - 30, px, u); py = THREE.MathUtils.lerp(this.hy + 26, py, u); pz = THREE.MathUtils.lerp(48, pz, u); tx = THREE.MathUtils.lerp(this.hx + 30, tx, u); ty = THREE.MathUtils.lerp(this.hy + 8, ty, u); tz = THREE.MathUtils.lerp(-60, 0, u); k = 1; break; }
        case "boss": { const B = this.boss, bx = B.kind === "wyrm" ? B.segX[0] : B.x, by = B.kind === "wyrm" ? B.segY[0] : B.y + (B.kind === "mech" ? 5 : B.kind === "twins" ? 1.6 : 4); px = (bx + this.hx) / 2 - 3; py = this.hy + 1.2; pz = 10 + u * 3; tx = bx; ty = by; tz = 0; k = 1 - Math.exp(-dt * 3); break; }
        case "finisher": { px = this.hx + this.face * 4.5; py = this.hy + 1.8; pz = 7.5; tx = this.hx + this.face * 1; ty = this.hy + 1.2; k = 1 - Math.exp(-dt * 8); break; }
        case "stagger": { const B = this.boss; px = B.x - this.face * 2 + 5 * Math.sin(u); py = B.y + 2; pz = 11; tx = B.x; ty = B.y + 3; k = 1 - Math.exp(-dt * 6); break; }
        case "bossDown": { const B = this.boss, a = -0.6 + u * 1.6; px = B.x + Math.sin(a) * 14; py = B.y + 4 + u * 3; pz = Math.cos(a) * 14; tx = B.x; ty = B.y + 3; tz = 0; k = 1 - Math.exp(-dt * 4); break; }
        case "down": { px = this.hx + 1; py = this.hy + 8 - u * 2; pz = 9; tx = this.hx; ty = this.hy + 0.5; k = 1 - Math.exp(-dt * 4); break; }
        case "end": { px = this.hx - 4; py = this.hy + 3 + u * 10; pz = 14 + u * 8; tx = this.hx + 2; ty = this.hy + 2 + u * 8; tz = -u * 20; k = 1 - Math.exp(-dt * 3); break; }
        case "zone": { pz = D - Math.sin(u * Math.PI) * 3; break; }
      }
    }
    this.camPos.x += (px - this.camPos.x) * k; this.camPos.y += (py - this.camPos.y) * k; this.camPos.z += (pz - this.camPos.z) * k;
    this.camLook.x += (tx - this.camLook.x) * k; this.camLook.y += (ty - this.camLook.y) * k; this.camLook.z += (tz - this.camLook.z) * k;
    this.camera.position.copy(this.camPos);
    if (this.shake > 0 && !this.reduced) { this.shake = Math.max(0, this.shake - dt * 1.8); const s = this.shake * 0.35; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s; }
    this.camera.lookAt(this.camLook);
  }

  // ---------------------------------------------------------------- drawing
  private drawProps(dt: number) {
    const P = this.props, reg = regionOf(this.plan.region);
    P.tick(this.time);
    const H = this.hb, E = this.eb, gc = gunOf(this.opts.gun);
    tc.setHex(gc.color);
    for (let i = 0; i < HBN; i++) {
      const j = i * 8, kind = H[j + 7] - 1; if (kind < 0) continue;
      const sp = Math.sqrt(H[j + 2] * H[j + 2] + H[j + 3] * H[j + 3]) || 1, len = kind === 1 ? 0.7 : Math.min(2.2, sp * 0.03), th = kind === 1 ? 0.22 : kind >= 2 && kind <= 5 ? 0.3 : 0.08;
      P.beam(H[j] - (H[j + 2] / sp) * len, H[j + 1] - (H[j + 3] / sp) * len, H[j], H[j + 1], th, kind >= 2 && kind <= 5 ? tc2.set(specialOf(this.opts.special).color) : kind === 6 ? WHITE : tc, 0.4);
    }
    for (let i = 0; i < EBN; i++) {
      const j = i * 8; if (!E[j + 7]) continue;
      const kind = E[j + 6], sp = Math.sqrt(E[j + 2] * E[j + 2] + E[j + 3] * E[j + 3]) || 1, len = kind === 1 ? 2.4 : kind >= 2 ? 0.35 : 0.6;
      P.beam(E[j] - (E[j + 2] / sp) * len, E[j + 1] - (E[j + 3] / sp) * len, E[j], E[j + 1], kind >= 2 ? 0.4 : 0.13, kind >= 2 ? ORANGE : RED, 0.2);
    }
    if (this.beamOn) P.beam(this.hero.gunX, this.hero.gunY, this.beamX, this.beamY, 0.16 + Math.sin(this.time * 40) * 0.03, tc.setHex(gc.color), 0.45);
    // lightning arcs
    if (this.boltT > 0) { this.boltT -= dt; for (let i = 0; i + 3 < this.boltQ.length; i += 4) P.beam(this.boltQ[i], this.boltQ[i + 1], this.boltQ[i + 2], this.boltQ[i + 3], 0.07, this.boltC, 0.4); } else this.boltQ.length = 0;
    // sniper sights
    for (const e of this.foes) if (e.on && !e.dead && e.kind === "sniper" && e.st === 1 && e.f) { const a = 0.4 + (1 - e.t / e.def.wind) * 0.6; P.beam(e.f.gunX, e.f.gunY, this.hx, this.hy + 1.1, 0.03 + a * 0.03, tc2.setRGB(a, 0.05, 0.05), 0.1); }
    // the boss laser
    if (this.laserQ) { const B = this.boss, x0 = B.kind === "wyrm" ? B.segX[0] : B.x + B.face * 2.5; P.beam(x0, this.laserY0, x0, this.laserY, this.laserQ === 2 ? 0.4 : 0.05, RED, 0.3); P.beam(this.wallL, this.laserY, this.wallR, this.laserY, this.laserQ === 2 ? 0.45 : 0.06, this.laserQ === 2 ? WHITE : RED, 0.3); if (this.laserQ === 1) this.laserQ = 0; }
    if (this.specials.some((s) => s.on && s.kind === 1)) for (const s of this.specials) if (s.on && s.kind === 1) { const x = s.x + s.y * s.t * 9, g = this.world.h(x); P.beam(x, g, x, g + 60, 1.1 + Math.sin(this.time * 50) * 0.2, tc2.set("#FF4AD8"), 0.2); }
    // items
    tc2.set(reg.accent).lerp(WHITE, 0.3);
    for (const it of this.items) {
      if (!it.on) continue;
      const bob = Math.sin(this.time * 4 + it.x) * 0.1;
      if (it.kind === 0) P.gem(it.x, it.y + bob, this.time + it.x, tc.set(reg.edge).lerp(WHITE, 0.25));
      else if (it.kind === 1) P.heart(it.x, it.y + 0.3 + bob, this.time);
      else if (it.kind === 2) P.medkit(it.x, it.y + 0.3 + bob, this.time);
      else if (it.kind === 3) P.orb(it.x, it.y + 0.3 + bob, this.time, tc.setHex(POWER_HEX[it.pw]));
      else P.pack(it.x, it.y + 0.3 + bob, this.time);
    }
    for (const w of this.warns) if (w.on) P.warn(w.x, w.y, w.w, 0.45 + 0.55 * Math.abs(Math.sin(w.t * (6 + (w.t / w.max) * 10))), RED);
    if (this.walls) { P.wall(this.wallL, this.world.h(this.wallL), 14); P.wall(this.wallR, this.world.h(this.wallR), 14); }
    for (const c of this.cages) if (c.on) P.cage(c.x, c.y, c.hit > 0 ? 1 : 0);
    for (const c of this.pylons) if (c.on) P.pylon(c.x, c.y, this.time, c.hit > 0 ? 1 : 0);
    if (this.core.on) P.core(this.core.x, this.core.y, this.time, this.core.hp / this.core.max);
    if (this.portal.on) P.portal(this.portal.x, this.portal.y, this.time, Math.min(1, this.portal.t * 1.5));
    // crates and barrels along the street
    const base = Math.floor(this.camLook.x / 26);
    for (let k = base - 2; k <= base + 2; k++) { const c = this.crateSlot(k); if (!c.on) continue; const y = this.world.h(c.x), hit = this.crateHit.has(k) ? 1 : 0; if (c.barrel) P.barrel(c.x, y, hit); else P.crate(c.x, y, hit); }
    for (const e of this.foes) if (e.on && !e.dead && e.kind === "drone") P.drone(e.x, e.y, this.time + e.tx, e.face, e.st === 1 ? RED : tc.set(reg.foe[1]));
    if (this.boss.on && this.boss.kind === "wyrm") { const B = this.boss; for (let k = SEGS - 1; k >= 0; k--) { const a = k > 0 ? Math.atan2(B.segY[k - 1] - B.segY[k], B.segX[k - 1] - B.segX[k]) : Math.atan2(B.segY[0] - B.segY[1], B.segX[0] - B.segX[1]); P.seg(B.segX[k], B.segY[k], k === 0 ? 1.5 : 1.15 - k * 0.035, a, B.st === 1 ? RED : tc.set(reg.accent), B.flash > 0 ? WHITE : tc2.set("#2A2238")); } }
    P.end();
  }
  private pop(x: number, y: number, text: string, color: string, big = false) { if (this.pops.length > 12) this.pops.shift(); this.pops.push({ x, y, t: big ? 1.3 : 0.8, text, color, big }); }
  private drawHud() {
    const c = this.ctx2, W = this.w, H = this.h, dpr = this.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (this.mode === "attract") return;
    c.textAlign = "center"; c.textBaseline = "middle";
    const small = W < 600;
    const scr = (x: number, y: number) => { V.set(x, y, 0).project(this.camera); return V.z > 1 ? null : [(V.x * 0.5 + 0.5) * W, (-V.y * 0.5 + 0.5) * H]; };
    // health bars over the tough ones
    for (const e of this.foes) {
      if (!e.on || e.dead || (e.kind !== "brute" && e.kind !== "elite" && e.kind !== "shield" && e.hp >= e.max)) continue;
      const p = scr(e.x, e.y + 2.15 * e.def.scale + (e.kind === "drone" ? -1.4 : 0)); if (!p) continue;
      const w = e.kind === "elite" ? 60 : e.kind === "brute" ? 48 : 30;
      c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(p[0] - w / 2 - 1, p[1] - 3, w + 2, 6);
      c.fillStyle = e.kind === "elite" ? "#FFD04A" : "#FF4A5A"; c.fillRect(p[0] - w / 2, p[1] - 2, w * Math.max(0, e.hp / e.max), 4);
      if (e.shield > 0) { c.fillStyle = "#8AD8FF"; c.fillRect(p[0] - w / 2, p[1] - 6, w * Math.min(1, e.shield / (e.max * 1.2)), 2); }
      if (e.kind === "sniper" && e.st === 1) { c.font = `900 ${small ? 16 : 20}px system-ui, sans-serif`; c.fillStyle = "#FF3A3A"; c.fillText("!", p[0], p[1] - 14); }
    }
    for (const o of [...this.cages, ...this.pylons]) {
      if (!o.on) continue; const isCage = this.cages.includes(o);
      const p = scr(o.x, o.y + (isCage ? 3.1 : 5.6)); if (!p) continue;
      c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(p[0] - 26, p[1] - 3, 52, 6); c.fillStyle = isCage ? "#9AF4E8" : "#FFB03A"; c.fillRect(p[0] - 25, p[1] - 2, 50 * Math.max(0, o.hp / o.max), 4);
      c.font = `800 ${small ? 10 : 12}px system-ui, sans-serif`; c.fillStyle = "#fff"; c.fillText(isCage ? "FREE ME" : "PYLON", p[0], p[1] - 12);
    }
    if (this.core.on) { const p = scr(this.core.x, this.core.y + 6.2); if (p) { c.fillStyle = "rgba(0,0,0,.6)"; c.fillRect(p[0] - 41, p[1] - 4, 82, 8); c.fillStyle = "#5AF0FF"; c.fillRect(p[0] - 40, p[1] - 3, 80 * Math.max(0, this.core.hp / this.core.max), 6); c.font = `900 ${small ? 11 : 13}px system-ui, sans-serif`; c.fillStyle = "#fff"; c.fillText("DATA CORE", p[0], p[1] - 14); } }
    // the hit counter
    if (this.hitsN >= 2 && this.mode === "play") {
      const p = scr(this.hx, this.hy + 2.9);
      if (p) { c.font = `900 ${small ? 18 : 24}px system-ui, sans-serif`; c.lineWidth = 4; c.strokeStyle = "rgba(6,10,24,.85)"; const t = `${this.hitsN} HITS`; c.strokeText(t, p[0], p[1]); c.fillStyle = this.hitsN >= 30 ? "#FF4AD8" : this.hitsN >= 10 ? "#FFE04A" : "#9AFCFF"; c.fillText(t, p[0], p[1]); }
    }
    for (const q of this.pops) {
      const p = scr(q.x, q.y + (1.3 - q.t) * 1.2); if (!p) continue;
      c.globalAlpha = Math.min(1, q.t * 2); c.font = `900 ${q.big ? (small ? 22 : 30) : small ? 14 : 17}px system-ui, sans-serif`; c.lineWidth = 4; c.strokeStyle = "rgba(6,10,24,.85)"; c.strokeText(q.text, p[0], p[1]); c.fillStyle = q.color; c.fillText(q.text, p[0], p[1]);
    }
    c.globalAlpha = 1;
  }
  private pushHud() {
    const z = this.zone;
    let progText = "", prog = 0;
    if (z.kind === "boss") { progText = this.boss.on ? (this.boss.stun > 0 ? "STAGGERED — hit it now!" : `Boss health ${Math.ceil((this.boss.hp / this.boss.max) * 100)}% · dodge the red marks`) : ""; prog = this.boss.on ? 1 - this.boss.hp / this.boss.max : 0; }
    else {
      const k = Math.min(this.zoneKills, z.goal);
      progText = `${k} / ${z.goal} down`;
      const cages = this.cages.filter((c) => c.on).length, pyl = this.pylons.filter((c) => c.on).length;
      if (z.kind === "rescue") progText += ` · Cages left ${cages}`;
      if (z.kind === "sabotage") progText += ` · Pylons left ${pyl}`;
      if (z.kind === "defend") progText += ` · Core ${Math.round((this.core.hp / this.core.max) * 100)}%`;
      if (z.kind === "elite") progText += ` · Elites left ${this.elitesLeft + this.foes.filter((e) => e.on && !e.dead && e.kind === "elite").length}`;
      prog = k / z.goal;
    }
    this.opts.onHud({
      stage: this.stage, stageName: this.plan.name, zone: this.zoneI + 1, zones: this.plan.zones.length, kind: z.kind, title: z.title, prog, progText,
      hp: Math.max(0, this.hp), maxHp: this.maxHp, lives: this.lives, coins: this.coins, bombs: this.bombs, bombCap: bombCap(this.opts.upgrades.special), special: this.opts.special, gun: this.opts.gun, blade: this.opts.blade,
      powers: POWERS.filter((p) => this.powers[p] > 0).map((p) => ({ id: p, left: this.powers[p], secs: POWER_SECS[p] })),
      boss: this.boss.on && !this.boss.dead ? { name: this.boss.name, hp: this.boss.hp / this.boss.max } : null, mode: this.mode, remix: this.plan.remix, combo: this.hitsN, dash: this.dashCd > 0 ? this.dashCd / 0.85 : 0,
    });
  }
  private nearestFoe(x: number, r: number, cx?: number, cy?: number) {
    let best: Foe | null = null, bd = r;
    for (const e of this.foes) { if (!e.on || e.dead || e.enter > 0) continue; if (cx !== undefined && Math.abs(e.x - cx) < 0.1 && Math.abs(e.y + 1 - (cy ?? 0)) < 0.1) continue; const d = Math.abs(e.x - x); if (d < bd) { bd = d; best = e; } }
    return best;
  }

  // ---------------------------------------------------------------- size, teardown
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
    this.renderer.domElement.removeEventListener("pointerdown", this.onCanvasDown);
    this.gov.dispose();
    this.world.dispose(); this.figs.dispose(); this.trail.dispose(); this.props.dispose(); this.fx.dispose(); this.glow.dispose(); this.blasts.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove(); this.overlay.remove();
    if (process.env.NODE_ENV !== "production") delete (window as unknown as { __stick?: Game }).__stick;
  }
}
