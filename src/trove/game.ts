// Treasure Smash: the game itself. A third-person treasure hunt on a blocky dig site: you (Dusty) run, jump, smash and
// shoot; every block can be broken, and the gold, diamonds and torn map pieces are hidden inside blocks — in walls,
// crates, barrels, pots, hay, tree trunks, rocks and statues, little iron safes, under the ground and deep in the hard
// rock. Break the block that holds one and it pops out with a flash; it flies to you.
//
// Finding them is the game: a metal detector beeps faster as you get close to anything still hidden, the Gold Sense
// scanner sends out a pulse that shows every treasure in range through the walls for a few seconds (then it needs to
// recharge), a hidden piece near open air glints now and then, and each zone tells you how much is still in it. The
// three map pieces lead to the Grand Diamond Chest, sealed in a buried vault: the first shows its zone, the second
// narrows it down, the third lights a pillar over it. The chest only opens once every piece of gold and every diamond
// on the site has been found (and on Warden stages, once the Vault Warden is down).
//
// Tools: the Gem Hammer (no ammo; great on soil, sand, wood and pots, slow on stone, useless on granite and iron), the
// Pebble Pistol, the Rattler, the Boomstick, the Rock Breaker and the Gem Laser (each with its own ammo), and thrown
// bombs: dynamite, cluster bombs and Mega TNT. Guardians roam the zones — scarabs, cave bats, skeleton diggers, mimics
// that look like crates until you get close, armoured rock crabs and clay golems — and cursed urns keep calling more
// until you smash them. Ammo, dynamite, health, coins and ? boxes of power lie around and drop from crates; the camp's
// supply crate refills you every minute.
//
// Flow, with no menus between stages: a cinematic fly-over of the site → play → every treasure found → open the Grand
// Chest (an orbit around it as it bursts) → the camera rises into the sky → the next site → "Stage N started!" → play,
// forever. Leave in the middle and you come back to the same site with what you already found still found.
import * as THREE from "three";
import type { Quality } from "@/lib/perf";
import { autoQuality, isPhone } from "@/lib/perf";
import { B, BLAST_DMG, BLOCKS, needs, TOOL_DMG, type ToolKind } from "./blocks";
import { buildSite, type DigSite, type PickupKind, type TreasureKind } from "./gen";
import { AMMO, BOMBS, POWERS, POWER_IDS, statsFor, TOOLS, toolOf, type AmmoKind, type BombKind, type Levels, type PowerId, type Stats } from "./gear";
import { HERO_SKINS, newPose, poseBat, poseCrab, poseHuman, poseMimic, poseScarab, RigBatch, RIGS, showTool, type Pose, type RigKind } from "./rigs";
import { Ambience, ear, sfx, sfxAt, type TroveSfx } from "./sound";
import { MOD_LABEL, stagePlan, TOOL_UNLOCK, type GuardKind, type StagePlan } from "./stages";
import { View } from "./render";
import { STAGES_PER_WORLD, WORLDS, type World } from "./worlds";
import { angleTo, clamp, damp, lerp, makeRng, mix, rgb, smooth, type Rng } from "./util";
import type { RayHit } from "./voxels";
import type { Ammo, Bombs } from "./save";

export type Mode = "attract" | "intro" | "play" | "chest" | "clear" | "down" | "travel";
export type ChestState = "unknown" | "zone" | "near" | "exact";
export interface Hud {
  stage: number; title: string; subtitle: string; world: string; accent: string; remix: boolean; mods: string[];
  zone: string; zoneGold: number; zoneDiamonds: number;
  gold: number; goldTotal: number; diamonds: number; diamondsTotal: number; maps: number; mapsTotal: number;
  chest: ChestState; chestZone: string; chestDist: number | null;
  hp: number; maxHp: number; coins: number;
  tool: ToolKind; tools: ToolKind[]; ammo: Ammo; bombs: Bombs; bomb: BombKind;
  scan: number; signal: number;
  powers: { id: PowerId; left: number; secs: number }[];
  warden: { name: string; hp: number } | null;
  interact: "open" | "locked" | "supply" | null;
  mode: Mode; finale: boolean;
}
export interface StageStats { stage: number; gold: number; diamonds: number; coins: number; time: number; blocks: number; guards: number; bonus: number; worldDone: boolean }
export type GameEvent =
  | { k: "intro"; plan: StagePlan; next: boolean; resume: boolean }
  | { k: "go" }
  | { k: "treasure"; kind: TreasureKind; left: number; total: number }
  | { k: "zoneDone"; zone: string }
  | { k: "allFound" }
  | { k: "chestLocked"; gold: number; diamonds: number; warden: boolean }
  | { k: "map"; n: number; zone: string }
  | { k: "clear"; stats: StageStats }
  | { k: "down" }
  | { k: "pickup"; what: PickupKind; n: number }
  | { k: "power"; id: PowerId }
  | { k: "warden"; name: string }
  | { k: "tool"; name: string }
  | { k: "supply" }
  | { k: "noAmmo"; name: string }
  | { k: "zone"; name: string; gold: number; diamonds: number }
  | { k: "scan"; found: number }
  | { k: "hint"; text: string }
  | { k: "collapse"; n: number };

interface Opts {
  levels: Levels; skin: string; coins: number; ammo: Ammo; bombs: Bombs; autoFire: boolean; sens: number;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; onCoins: (n: number) => void;
  onFound: (stage: number, found: number[]) => void; onKit: (ammo: Ammo, bombs: Bombs) => void;
}

interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; h: number; onGround: boolean; yaw: number; bx: boolean; bz: boolean }
type Kind = GuardKind | "warden";
interface Guard extends Body {
  kind: Kind; rig: RigKind; hp: number; maxHp: number; speed: number; dmg: number; reach: number; coins: number; scale: number;
  alive: boolean; pose: Pose; walk: number; walkAmt: number; atk: number; atkCd: number; flash: number; t: number; rise: number;
  hopCd: number; dive: number; awake: number; zone: number; homeX: number; homeZ: number; aggro: boolean; throwCd: number; color: [number, number, number];
}
interface Shot { x: number; y: number; z: number; vx: number; vy: number; vz: number; kind: "rocket" | "boulder"; friendly: boolean; dmg: number; life: number; grav: number }
interface Bomb { kind: BombKind | "mini"; x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; rest: boolean; spin: number }
interface Drop { kind: PickupKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; alive: boolean; settled: boolean; life: number; treasure: number }

const GUARD: Record<Kind, { rig: RigKind; hp: number; speed: number; dmg: number; reach: number; coins: number; base: string; aggro: number }> = {
  scarab: { rig: "scarab", hp: 24, speed: 3.6, dmg: 5, reach: 0.9, coins: 1, base: "#1FA88A", aggro: 12 },
  bat: { rig: "bat", hp: 14, speed: 4.6, dmg: 5, reach: 0.9, coins: 1, base: "#4A3A5A", aggro: 15 },
  skelly: { rig: "skelly", hp: 46, speed: 2.6, dmg: 9, reach: 1.3, coins: 3, base: "#E8E2CC", aggro: 14 },
  mimic: { rig: "mimic", hp: 70, speed: 3.2, dmg: 13, reach: 1.2, coins: 8, base: "#A06A3C", aggro: 3.4 },
  crab: { rig: "crab", hp: 80, speed: 2.4, dmg: 11, reach: 1.3, coins: 4, base: "#7D7A80", aggro: 11 },
  golem: { rig: "golem", hp: 170, speed: 1.8, dmg: 17, reach: 1.9, coins: 7, base: "#C46A3E", aggro: 13 },
  warden: { rig: "warden", hp: 1500, speed: 1.6, dmg: 24, reach: 3.4, coins: 80, base: "#8C8F98", aggro: 40 },
};
const BOX_LOOT: [PickupKind, number][] = [["coin", 0.5], ["bullets", 0.13], ["dynamite", 0.05], ["health", 0.05], ["shells", 0.04], ["rockets", 0.02], ["cells", 0.03], ["power", 0.03]];

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();
const HIT: RayHit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, t: 0, id: 0 };
const AIM: RayHit = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, t: 0, id: 0 };

export class Game {
  readonly view: View;
  private host: HTMLElement;
  private o: Opts;
  private raf = 0; private last = 0; private running = false;
  // stage
  stage = 1; plan!: StagePlan; world!: World; site!: DigSite;
  mode: Mode = "attract";
  private modeT = 0;
  private grav = 26;
  private batches = new Map<RigKind, RigBatch>();
  private hero: RigBatch | null = null; private heroSkin = "";
  // the player
  readonly p: Body & { hp: number; maxHp: number; inv: number; walk: number; walkAmt: number; hurt: number; dead: boolean; stepY: number; swing: number; recoil: number } = {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.32, h: 1.7, onGround: false, yaw: 0, bx: false, bz: false,
    hp: 100, maxHp: 100, inv: 0, walk: 0, walkAmt: 0, hurt: 0, dead: false, stepY: 0, swing: 0, recoil: 0,
  };
  private heroPose = newPose("hero");
  stats: Stats;
  private levels: Levels;
  coins: number;
  ammo: Ammo; bombs: Bombs;
  tool: ToolKind = "hammer"; bomb: BombKind = "dynamite";
  private autoFire: boolean; private sens: number;
  private touch = isPhone();
  // input
  private mv = { x: 0, y: 0 }; private keys = new Set<string>();
  private using = false; private sprint = false; private wantJump = false;
  private useCd = 0; private swingHit = false; private heroHidden = false;
  camYaw = 0; camPitch = -0.18;
  private camPos = new THREE.Vector3(); private camLook = new THREE.Vector3(); private camDist = 4;
  private shake = 0; private timeScale = 1; private slowTarget = 1; private slowT = 0;
  // actors
  guards: Guard[] = [];
  private dormant: { kind: GuardKind; x: number; z: number; zone: number }[] = [];
  private shots: Shot[] = [];
  private bombsLive: Bomb[] = [];
  drops: Drop[] = [];
  private booms: { x: number; y: number; z: number; t: number; r: number; kind: BombKind | "mini" | "barrel" | "rocket"; dmg: number; friendly: boolean }[] = [];
  powers = new Map<PowerId, number>();
  // the hunt
  private pings = new Float32Array(0);
  private scanCharge = 1; private scanWave = -1;
  private signal = 0; private beepT = 0; private sigT = 0; private glintT = 0;
  private zoneNow = -1; private warden: Guard | null = null; private wardenWoke = false;
  private supplyCd = 0; private chestHintT = 0; private hintT = 0;
  private stageTime = 0; private blocksBroken = 0; private guardsBeaten = 0; private coinsAtStart = 0; private foundAtStart = 0;
  private hudT = 0; private foundDirty = false; private foundT = 0;
  private ambience = new Ambience();
  private rng: Rng = makeRng(1);
  private focus = new THREE.Vector3();
  private cursor: THREE.LineSegments;
  private cursorMat: THREE.LineBasicMaterial;
  // overlay (crosshair, markers, radar)
  private ov: HTMLCanvasElement; private ovx: CanvasRenderingContext2D; private vignette: HTMLCanvasElement | null = null;
  private hitMark = 0; private dmgDir = 0; private dmgT = 0; private aimOn = false; private revealT = 0;
  private ro: ResizeObserver;

  constructor(host: HTMLElement, o: Opts, quality: Quality = autoQuality()) {
    this.host = host; this.o = o;
    this.levels = o.levels; this.stats = statsFor(o.levels);
    this.coins = o.coins; this.ammo = { ...o.ammo }; this.bombs = { ...o.bombs };
    this.autoFire = o.autoFire; this.sens = o.sens;
    this.view = new View(host, quality);
    this.ov = document.createElement("canvas");
    Object.assign(this.ov.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
    host.appendChild(this.ov);
    this.ovx = this.ov.getContext("2d")!;
    // the block you're aiming at gets a bright outline (red when your tool can't break it)
    const cg = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03));
    this.cursorMat = new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthTest: true });
    this.cursor = new THREE.LineSegments(cg, this.cursorMat); this.cursor.visible = false; this.cursor.renderOrder = 3;
    this.view.scene.add(this.cursor);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    window.addEventListener("blur", this.onBlur);
    this.view.renderer.domElement.addEventListener("mousedown", this.onMouseDown);
    this.view.renderer.domElement.addEventListener("contextmenu", this.onContext);
    window.addEventListener("mouseup", this.onMouseUp);
    document.addEventListener("mousemove", this.onMouseMove);
    (window as unknown as { __trove?: Game }).__trove = this;
  }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.view.resize(w, h);
    this.ov.width = w; this.ov.height = h;
    this.view.camera.fov = h > w ? 76 : 62;
    this.view.camera.updateProjectionMatrix();
    const v = document.createElement("canvas"); v.width = w; v.height = h;
    const c = v.getContext("2d")!;
    const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, "rgba(255,40,60,0)"); g.addColorStop(1, "rgba(255,40,60,0.75)");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    this.vignette = v;
  }

  // ------------------------------------------------------------------ settings and controls from the UI
  setLevels(l: Levels) { this.levels = l; const s = statsFor(l); const k = this.p.hp / this.p.maxHp; this.stats = s; this.p.maxHp = s.hp; this.p.hp = Math.max(1, k * s.hp); }
  setSkin(id: string) { if (id === this.heroSkin) return; this.heroSkin = id; this.hero?.dispose(); const sk = HERO_SKINS.find((x) => x.id === id) ?? HERO_SKINS[0]; this.hero = new RigBatch("hero", sk.look, "#000000", 1, 3); this.hero.addTo(this.view.scene); }
  /** the shop: the kit and the purse after a purchase */
  setKit(ammo: Ammo, bombs: Bombs, coins: number) { this.ammo = ammo; this.bombs = bombs; this.coins = coins; this.emitHud(); }
  setAutoFire(on: boolean) { this.autoFire = on; }
  setSens(v: number) { this.sens = v; }
  setMove(x: number, y: number) { this.mv.x = clamp(x, -1, 1); this.mv.y = clamp(y, -1, 1); }
  look(dx: number, dy: number, mouse = false) {
    if (this.mode !== "play" && this.mode !== "attract") return;
    const k = (mouse ? 0.0024 : 0.0058) * this.sens;
    this.camYaw -= dx * k;
    this.camPitch = clamp(this.camPitch - dy * k, -1.25, 0.8);
  }
  setUse(on: boolean) { this.using = on; }
  setSprint(on: boolean) { this.sprint = on; }
  jump() { this.wantJump = true; }
  skipIntro() { if (this.mode === "intro" && this.modeT > 0.4) this.modeT = 99; }
  /** the tools you can use on this stage */
  toolsNow(): ToolKind[] { return TOOLS.filter((t) => t.id === "hammer" || (TOOL_UNLOCK as Record<string, number>)[t.id] <= this.stage).map((t) => t.id); }
  setTool(t: ToolKind) { if (!this.toolsNow().includes(t) || t === this.tool) return; this.tool = t; this.useCd = 0.15; sfx(t === "hammer" ? "swing" : "reload", { gain: 0.6 }); this.emitHud(); }
  cycleTool(dir = 1) { const l = this.toolsNow(); const i = l.indexOf(this.tool); this.setTool(l[(i + dir + l.length) % l.length]); }
  bombsNow(): BombKind[] { return (["dynamite", "cluster", "mega"] as BombKind[]).filter((b) => b === "dynamite" || TOOL_UNLOCK[b] <= this.stage); }
  cycleBomb() { const l = this.bombsNow(); this.bomb = l[(l.indexOf(this.bomb) + 1) % l.length]; sfx("tap"); this.emitHud(); }
  /** throw the selected bomb where you're looking */
  throwBomb() {
    if (this.mode !== "play" || this.p.dead) return;
    if (this.bombs[this.bomb] <= 0) { const other = this.bombsNow().find((b) => this.bombs[b] > 0); if (!other) { sfx("dry"); this.o.onEvent({ k: "noAmmo", name: "bombs" }); return; } this.bomb = other; }
    this.bombs[this.bomb]--;
    this.kitChanged();
    const cam = this.view.camera; cam.getWorldDirection(_dir);
    const p = this.p, sp = 11;
    this.bombsLive.push({ kind: this.bomb, x: p.x + _dir.x * 0.6, y: p.y + 1.4, z: p.z + _dir.z * 0.6, vx: _dir.x * sp + p.vx * 0.5, vy: _dir.y * sp + 4.5, vz: _dir.z * sp + p.vz * 0.5, fuse: BOMBS[this.bomb].fuse, rest: false, spin: 0 });
    this.p.swing = 0.01; this.swingHit = true;
    sfx("throw"); sfxAt("fuse", p.x, p.y + 1, p.z, { gain: 0.6 });
  }
  /** send out a Gold Sense pulse */
  scan() {
    if (this.mode !== "play" || this.p.dead) return;
    if (this.scanCharge < 1 && !this.powers.has("sense")) { sfx("dry", { gain: 0.5 }); return; }
    this.scanCharge = 0; this.scanWave = 0;
    const R = this.plan.scan.radius * this.stats.scanRange, p = this.p;
    let n = 0;
    this.site.treasures.forEach((t, i) => { if (!t.found && Math.hypot(t.x + 0.5 - p.x, (t.y + 0.5 - p.y - 1) * 1.3, t.z + 0.5 - p.z) < R) { this.pings[i] = 4.5; n++; } });
    sfx("scan");
    if (n) sfx("scanHit", { delay: 0.35, gain: Math.min(1, 0.5 + n * 0.1) });
    this.o.onEvent({ k: "scan", found: n });
  }
  /** open the chest or take supplies, when you're next to one */
  interact() {
    const what = this.interactable();
    if (what === "supply") this.takeSupply();
    else if (what === "open" || what === "locked") this.tryOpen();
  }

  /** a stage is on screen and running: Space is "jump" (Esc pauses) */
  private get ownsKeys() { return this.running && this.mode !== "attract"; }
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.("input,textarea,select")) return;
    const k = e.key.toLowerCase();
    if (this.ownsKeys && ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "shift", "q", "e", "g", "r", "b", "f", "1", "2", "3", "4", "5", "6"].includes(k)) { e.preventDefault(); if (k === " " || k === "f") e.stopPropagation(); }
    if (e.repeat) { this.keys.add(k); return; }
    this.keys.add(k);
    if (this.mode !== "play") return;
    if (k === " ") this.wantJump = true;
    else if (k === "shift") this.sprint = true;
    else if (k === "q") this.cycleTool(-1);
    else if (k === "e") this.cycleTool(1);
    else if (k === "g") this.throwBomb();
    else if (k === "b") this.cycleBomb();
    else if (k === "r") this.scan();
    else if (k === "f") this.interact();
    else if (k >= "1" && k <= "6") { const t = this.toolsNow()[+k - 1]; if (t) this.setTool(t); }
  };
  private onKeyUp = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if ((k === " " || k === "f") && this.ownsKeys) { e.preventDefault(); e.stopPropagation(); } this.keys.delete(k); if (k === "shift") this.sprint = false; };
  private onBlur = () => { this.keys.clear(); this.using = false; this.sprint = false; };
  private mouseHeld = false;
  private onContext = (e: Event) => { if (this.mode === "play") e.preventDefault(); };
  private onMouseDown = (e: MouseEvent) => {
    if (this.touch || this.mode !== "play") return;
    this.mouseHeld = true;
    if (document.pointerLockElement !== this.view.renderer.domElement) { (this.view.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {}); }
    if (e.button === 0) this.using = true;
    if (e.button === 2) this.throwBomb();
  };
  private onMouseUp = (e: MouseEvent) => { this.mouseHeld = false; if (!this.touch && e.button === 0) this.using = false; };
  private onMouseMove = (e: MouseEvent) => {
    if (this.touch) return;
    if (document.pointerLockElement === this.view.renderer.domElement) this.look(e.movementX, e.movementY, true);
    else if (this.mouseHeld) this.look(e.movementX * 1.6, e.movementY * 1.6, true);
  };
  get pointerLocked() { return typeof document !== "undefined" && document.pointerLockElement === this.view.renderer.domElement; }

  // ------------------------------------------------------------------ loop
  start() {
    if (this.running) return;
    this.running = true; this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.using = false; if (this.pointerLocked) document.exitPointerLock?.(); }

  // ------------------------------------------------------------------ stages
  load(n: number, mode: "attract" | "intro", found: number[] = [], next = false) {
    this.stage = n;
    this.plan = stagePlan(n);
    this.world = WORLDS.find((w) => w.id === this.plan.world)!;
    const tl = (t: keyof typeof TOOL_UNLOCK) => TOOL_UNLOCK[t] <= n;
    this.site = buildSite(this.plan, { rocket: tl("rocket"), laser: tl("laser"), shotgun: tl("shotgun"), smg: tl("smg") });
    // what you already dug up here stays found (its block is just a block now)
    for (const i of found) { const t = this.site.treasures[i]; if (t) { t.found = true; this.site.cell.delete(this.site.vox.idx(t.x, t.y, t.z)); } }
    this.view.setStage(this.plan, this.site);
    if (this.view.fallers) this.view.fallers.onImpact = this.onImpact;
    this.grav = this.world.gravity * (this.plan.mods.includes("lowgrav") && this.world.id !== "moon" ? 0.6 : 1);
    this.rng = makeRng(this.plan.seed + 3);
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    const tint = this.world.tint, cap = this.touch ? 10 : 14;
    const kinds = new Set<RigKind>(this.plan.guards.map((g) => GUARD[g.kind].rig));
    if (this.plan.warden) kinds.add("warden");
    for (const k of kinds) { const b = new RigBatch(k, HERO_SKINS[0].look, tint, k === "warden" ? 1 : cap, this.plan.seed); b.addTo(this.view.scene); this.batches.set(k, b); }
    if (!this.hero) this.setSkin(this.o.skin);
    // reset
    this.guards = []; this.shots = []; this.bombsLive = []; this.booms = []; this.powers.clear();
    this.dormant = this.site.guards.map((g) => ({ ...g }));
    this.drops = this.site.pickups.map((p) => ({ ...p, vx: 0, vy: 0, vz: 0, t: Math.random() * 6, alive: true, settled: true, life: Infinity, treasure: -1 }));
    this.pings = new Float32Array(this.site.treasures.length);
    this.scanCharge = 1; this.scanWave = -1; this.signal = 0; this.zoneNow = -1; this.warden = null; this.wardenWoke = false;
    this.supplyCd = 0; this.stageTime = 0; this.blocksBroken = 0; this.guardsBeaten = 0; this.coinsAtStart = this.coins;
    this.foundAtStart = this.site.treasures.filter((t) => t.found).length;
    const sp = this.site.spawn;
    Object.assign(this.p, { x: sp.x, y: sp.y + 0.01, z: sp.z, vx: 0, vy: 0, vz: 0, hp: this.stats.hp, maxHp: this.stats.hp, inv: 0, dead: false, yaw: 0, stepY: 0, swing: 0 });
    this.camYaw = 0; this.camPitch = -0.18;
    if (!this.toolsNow().includes(this.tool)) this.tool = "hammer";
    if (!this.bombsNow().includes(this.bomb)) this.bomb = "dynamite";
    this.ambience.set(this.world.ambient);
    this.mode = mode; this.modeT = 0; this.timeScale = 1; this.slowTarget = 1;
    this.view.setBeam(this.mapsFound() >= 3);
    if (mode === "attract") {
      // a few guardians wander for the home screen
      for (let i = 0; i < 5 && this.dormant.length; i++) { const d = this.dormant.shift()!; const g = this.spawnGuard(d.kind, d.x, d.z, d.zone); if (g) g.rise = 1; }
    }
    if (mode === "intro") this.startIntro(next, found.length > 0);
    this.placeCameraNow();
    this.emitHud();
  }
  private startIntro(next: boolean, resume: boolean) {
    this.o.onEvent({ k: "intro", plan: this.plan, next, resume });
    sfx("stageStart");
    // a new tool on this stage? it's yours, with some ammo to try it
    for (const t of TOOLS) {
      if (t.id === "hammer" || this.stage === 1 || (TOOL_UNLOCK as Record<string, number>)[t.id] !== this.stage || !t.ammo) continue;
      this.ammo[t.ammo] = Math.max(this.ammo[t.ammo], AMMO[t.ammo].per * 2);
      this.tool = t.id;
      setTimeout(() => this.o.onEvent({ k: "tool", name: t.name }), 4200);
      this.kitChanged();
    }
  }
  /** from the home screen: fly over the site, then dig */
  play() {
    if (this.mode === "attract") {
      for (const g of this.guards) { g.alive = false; this.dormant.push({ kind: g.kind as GuardKind, x: g.homeX, z: g.homeZ, zone: g.zone }); }
      this.guards = [];
      this.mode = "intro"; this.modeT = 0;
      this.startIntro(false, this.site.treasures.some((t) => t.found));
    }
  }
  restartStage() { this.load(this.stage, "intro", []); }

  private mapsFound() { let n = 0; for (const t of this.site.treasures) if (t.kind === "map" && t.found) n++; return n; }
  private left() { let g = 0, d = 0; for (const t of this.site.treasures) if (!t.found) { if (t.kind === "gold") g++; else if (t.kind === "diamond") d++; } return { g, d }; }
  private kitChanged() { this.o.onKit(this.ammo, this.bombs); }

  // ------------------------------------------------------------------ actors
  private spawnGuard(kind: Kind, x: number, z: number, zone: number, boss = false): Guard | null {
    const S = GUARD[kind], d = this.plan.difficulty;
    const def = RIGS[S.rig];
    const hpMul = (1 + 1.4 * d) * (this.plan.remix ? 1.15 : 1) * (boss ? (1 + d) * (this.plan.finale ? 1.5 : 1) : 1);
    const V = this.site.vox;
    const ix = clamp(Math.floor(x), 1, this.site.size - 2), iz = clamp(Math.floor(z), 1, this.site.size - 2);
    let y = V.top(ix, iz);
    if (y >= V.Y - 2) return null;
    if (kind === "bat") y += 2.5;
    const base = mix(S.base, this.world.tint, kind === "warden" ? 0.2 : 0.3);
    const c = rgb(base);
    const g: Guard = {
      x: ix + 0.5, y: y + 0.01, z: iz + 0.5, vx: 0, vy: 0, vz: 0, r: def.radius, h: def.height, onGround: false, yaw: Math.random() * 6, bx: false, bz: false,
      kind, rig: S.rig, hp: S.hp * hpMul, maxHp: S.hp * hpMul, speed: S.speed * (1 + d * 0.25), dmg: S.dmg * (1 + d), reach: S.reach, coins: S.coins, scale: 1,
      alive: true, pose: newPose(S.rig), walk: Math.random() * 6, walkAmt: 0, atk: 0, atkCd: 1, flash: 0, t: Math.random() * 9, rise: 0,
      hopCd: Math.random(), dive: 0, awake: kind === "mimic" ? 0 : 1, zone, homeX: ix + 0.5, homeZ: iz + 0.5, aggro: boss, throwCd: 5, color: [c[0] / 255, c[1] / 255, c[2] / 255],
    };
    this.guards.push(g);
    if (boss) { this.warden = g; g.rise = 1; }
    return g;
  }

  /** move a body through the blocks: slides along walls, steps up one-block ledges, lands on tops */
  private moveBody(b: Body, dt: number, step: boolean) {
    const V = this.site.vox;
    b.bx = false; b.bz = false;
    let nx = b.x + b.vx * dt;
    if (V.boxHits(nx - b.r, b.y + 0.02, b.z - b.r, nx + b.r, b.y + b.h, b.z + b.r)) {
      if (step && b.onGround && !V.boxHits(nx - b.r, b.y + 1.02, b.z - b.r, nx + b.r, b.y + 1 + b.h, b.z + b.r) && !V.boxHits(b.x - b.r, b.y + 1.02, b.z - b.r, b.x + b.r, b.y + 1 + b.h, b.z + b.r)) {
        const ny = Math.floor(b.y + 0.02) + 1;
        if (b === (this.p as Body)) this.p.stepY -= ny - b.y;
        b.y = ny;
      } else { nx = b.x; b.vx = 0; b.bx = true; }
    }
    b.x = nx;
    let nz = b.z + b.vz * dt;
    if (V.boxHits(b.x - b.r, b.y + 0.02, nz - b.r, b.x + b.r, b.y + b.h, nz + b.r)) {
      if (step && b.onGround && !V.boxHits(b.x - b.r, b.y + 1.02, nz - b.r, b.x + b.r, b.y + 1 + b.h, nz + b.r) && !V.boxHits(b.x - b.r, b.y + 1.02, b.z - b.r, b.x + b.r, b.y + 1 + b.h, b.z + b.r)) {
        const ny = Math.floor(b.y + 0.02) + 1;
        if (b === (this.p as Body)) this.p.stepY -= ny - b.y;
        b.y = ny;
      } else { nz = b.z; b.vz = 0; b.bz = true; }
    }
    b.z = nz;
    const ny = b.y + b.vy * dt;
    if (V.boxHits(b.x - b.r, ny, b.z - b.r, b.x + b.r, ny + b.h, b.z + b.r)) {
      if (b.vy <= 0) { b.y = Math.floor(ny) + 1; b.onGround = true; }
      else { b.y = Math.floor(ny + b.h) - b.h - 0.001; }
      b.vy = 0;
    } else { b.y = ny; b.onGround = false; }
    if (V.boxHits(b.x - b.r, b.y + 0.05, b.z - b.r, b.x + b.r, b.y + b.h - 0.05, b.z + b.r)) b.y += Math.min(1, dt * 12);
  }

  // ------------------------------------------------------------------ the frame
  frame(rawDt: number) {
    this.slowT -= rawDt;
    if (this.slowT <= 0) this.slowTarget = 1;
    this.timeScale = damp(this.timeScale, this.slowTarget, this.slowTarget < 1 ? 0.04 : 0.2, rawDt);
    const dt = rawDt * this.timeScale;
    this.modeT += rawDt;
    const V = this.site.vox;
    if (this.mode === "play") this.stageTime += dt;
    this.updatePlayer(dt);
    this.activateGuards(rawDt);
    for (const g of this.guards) if (g.alive) this.updateGuard(g, dt);
    this.separate();
    this.updateShots(dt);
    this.updateBombs(dt);
    this.updateDrops(dt);
    this.updateBooms(dt);
    if (this.mode === "play") { this.hunt(rawDt); this.updatePowers(dt); this.urnSpawns(dt); }
    this.flow();
    if (this.guards.length > 30) this.guards = this.guards.filter((g) => g.alive);
    this.updateCamera(rawDt);
    const cam = this.view.camera;
    ear.x = cam.position.x; ear.y = cam.position.y; ear.z = cam.position.z;
    cam.getWorldDirection(_dir); ear.rx = -_dir.z; ear.rz = _dir.x;
    this.view.setLamp(this.p.x, this.p.y + 1.7, this.p.z, _dir.x, _dir.y, _dir.z);
    this.view.followSun(this.p.x, this.p.y, this.p.z);
    if (this.mode !== "attract") this.ambience.update(rawDt);
    this.view.sync(this.site, 3);
    this.drawActors();
    this.view.drawPickups(this.drops, this.bombDraw);
    this.view.render(dt, this.grav, V);
    this.drawOverlay(rawDt);
    this.hudT -= rawDt;
    if (this.hudT <= 0) { this.hudT = 0.12; this.emitHud(); }
    if (this.foundDirty && (this.foundT -= rawDt) <= 0) { this.foundDirty = false; this.o.onFound(this.stage, this.foundList()); }
  }
  private foundList() { const out: number[] = []; this.site.treasures.forEach((t, i) => { if (t.found) out.push(i); }); return out; }

  // ------------------------------------------------------------------ the player
  private updatePlayer(dt: number) {
    const p = this.p;
    p.inv -= dt; p.hurt -= dt; p.recoil = damp(p.recoil, 0, 0.08, dt);
    p.stepY = damp(p.stepY, 0, 0.06, dt);
    if (p.dead || (this.mode !== "play" && this.mode !== "intro" && this.mode !== "chest" && this.mode !== "clear")) {
      p.vx = damp(p.vx, 0, 0.1, dt); p.vz = damp(p.vz, 0, 0.1, dt); p.vy -= this.grav * dt;
      this.moveBody(p, dt, false);
      p.walkAmt = damp(p.walkAmt, 0, 0.1, dt);
      return;
    }
    const playing = this.mode === "play";
    let mx = this.mv.x, my = this.mv.y;
    if (this.keys.has("a") || this.keys.has("arrowleft")) mx -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) mx += 1;
    if (this.keys.has("w") || this.keys.has("arrowup")) my += 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) my -= 1;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    if (!playing) { mx = 0; my = 0; }
    const yaw = this.camYaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const sprint = this.sprint || (this.touch && ml > 0.92);
    const wet = this.inLiquid(p.x, p.y, p.z);
    const sp = (sprint ? 7.2 : 5.1) * (wet ? 0.6 : 1);
    const wx = (fx * my + rx * mx) * sp, wz = (fz * my + rz * mx) * sp;
    const acc = p.onGround ? 0.05 : 0.18;
    p.vx = damp(p.vx, wx, acc, dt); p.vz = damp(p.vz, wz, acc, dt);
    if (this.wantJump && p.onGround && playing) { p.vy = Math.sqrt(2 * this.grav * 1.35); sfx("jump", { rate: 0.95 + Math.random() * 0.1 }); }
    this.wantJump = false;
    const wasAir = !p.onGround, vyBefore = p.vy;
    p.vy -= this.grav * dt;
    this.moveBody(p, dt, true);
    if (wasAir && p.onGround && vyBefore < -6) {
      sfx("land", { gain: Math.min(1, -vyBefore / 14) }); this.view.debris.smoke(p.x, p.y, p.z, 3, 0.85, 0.35);
      if (vyBefore < -19) this.hurtPlayer((-vyBefore - 19) * 2.2, p.x, p.z, true);
    }
    const speed = Math.hypot(p.vx, p.vz);
    p.walkAmt = damp(p.walkAmt, p.onGround ? Math.min(1, speed / 5) : 0.3, 0.08, dt);
    p.walk += speed * dt * 2.1;
    p.yaw = this.camYaw;
    if (wet) { const lq = this.world.liquid; if (lq === "lava") this.hurtPlayer(32 * dt, p.x, p.z, true); else if (lq === "goo") this.hurtPlayer(8 * dt, p.x, p.z, true); }
    if (p.y < -14) { this.hurtPlayer(25, p.x, p.z); const s = this.site.spawn; Object.assign(p, { x: s.x, y: s.y + 1, z: s.z, vx: 0, vy: 0, vz: 0 }); }
    // the tool
    this.useCd -= dt;
    if (p.swing > 0) {
      p.swing += dt / (1 / (toolOf("hammer").rate * (this.powers.has("mega") ? 1.25 : 1)));
      if (p.swing >= 0.42 && !this.swingHit) { this.swingHit = true; this.hammerImpact(); }
      if (p.swing >= 1) p.swing = 0;
    }
    const target = playing && this.tool !== "hammer" ? this.assistTarget() : null;
    this.aimOn = !!target;
    const auto = this.touch && this.autoFire && target !== null && this.tool !== "hammer";
    if (playing && (this.using || auto) && this.useCd <= 0) this.useTool(target);
    if (target && this.touch && (this.using || auto)) {
      const a = Math.atan2(target.x - this.camPos.x, target.z - this.camPos.z);
      this.camYaw += angleTo(this.camYaw, a) * Math.min(1, dt * 3.5) * 0.45;
    }
    this.updateCursor();
  }
  private inLiquid(x: number, y: number, z: number) {
    const S = this.site;
    return S.liquidY > 0 && y < S.liquidY - 0.2 && x > 0 && z > 0 && x < S.size && z < S.size;
  }

  /** what the crosshair points at: the first block along the camera's view (from just past the hero) */
  private aimBlock(maxT: number) {
    const cam = this.view.camera;
    cam.getWorldDirection(_dir);
    const start = this.camDist * 0.92;
    const ox = cam.position.x + _dir.x * start, oy = cam.position.y + _dir.y * start, oz = cam.position.z + _dir.z * start;
    return this.site.vox.raycast(ox, oy, oz, _dir.x, _dir.y, _dir.z, maxT, AIM) ? AIM : null;
  }
  /** the outline on the block you'd hit next */
  private updateCursor() {
    const c = this.cursor;
    if (this.mode !== "play" || this.p.dead) { c.visible = false; return; }
    const reach = this.tool === "hammer" ? toolOf("hammer").reach + 0.8 : 9;
    const h = this.aimBlock(reach + this.camDist);
    if (!h) { c.visible = false; return; }
    const d = Math.hypot(h.x + 0.5 - this.p.x, h.y + 0.5 - this.p.y - 1, h.z + 0.5 - this.p.z);
    if (this.tool === "hammer" && d > reach) { c.visible = false; return; }
    c.visible = true;
    c.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
    const can = this.blockDmg(h.id, this.tool) > 0;
    const wear = this.site.vox.wear(h.x, h.y, h.z);
    this.cursorMat.color.set(can ? (wear > 0 ? "#FFD23F" : "#ffffff") : "#FF4F6A");
    this.cursorMat.opacity = 0.55 + Math.sin(this.view.t * 8) * 0.2 + wear * 0.3;
  }
  private blockDmg(id: number, tool: ToolKind) {
    const mat = BLOCKS[id]?.mat ?? "soft";
    let d = TOOL_DMG[tool][mat];
    if (tool === "hammer") {
      if (this.powers.has("mega")) d = mat === "hard" ? 8 : mat === "metal" ? 5 : mat === "vault" ? 2 : d * 3;
      d = Math.round(d * this.stats.hammer);
    } else if (d > 0 && d < 99) d = Math.max(1, Math.round(d * this.stats.guns));
    return d;
  }

  /** the guardian nearest the crosshair (within a small cone), if one is in clear view */
  private assistTarget(): Guard | null {
    const cam = this.view.camera;
    cam.getWorldDirection(_dir);
    const cone = this.touch ? 0.13 : 0.05;
    let best: Guard | null = null, bestA = cone;
    for (const e of this.guards) {
      if (!e.alive || e.rise < 1 || (e.kind === "mimic" && e.awake < 0.5)) continue;
      _v.set(e.x - cam.position.x, e.y + e.h * 0.55 - cam.position.y, e.z - cam.position.z);
      const d = _v.length();
      if (d > 36 || d < 1) continue;
      const a = Math.acos(clamp(_v.dot(_dir) / d, -1, 1)) * Math.min(1.6, Math.max(0.7, d / 12));
      if (a < bestA) {
        _v.normalize();
        if (this.site.vox.raycast(cam.position.x, cam.position.y, cam.position.z, _v.x, _v.y, _v.z, d - e.r, HIT)) continue;
        best = e; bestA = a;
      }
    }
    return best;
  }
  private muzzle(out: THREE.Vector3) {
    const p = this.p, yaw = this.camYaw, pitch = this.camPitch;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    return out.set(p.x + fx * 1.0 * Math.cos(pitch) + rx * 0.44, p.y + 1.0 + Math.sin(pitch) * 1.0, p.z + fz * 1.0 * Math.cos(pitch) + rz * 0.44);
  }

  private useTool(target: Guard | null) {
    const T = toolOf(this.tool);
    if (this.tool === "hammer") {
      if (this.p.swing > 0) return;
      this.useCd = 1 / (T.rate * (this.powers.has("mega") ? 1.25 : 1));
      this.p.swing = 0.01; this.swingHit = false;
      sfx("swing", { rate: 0.9 + Math.random() * 0.2 });
      return;
    }
    const rapid = this.powers.has("rapid");
    if (!rapid && T.ammo && this.ammo[T.ammo] <= 0) {
      this.useCd = 0.4; sfx("dry");
      // out of this ammo: fall back to another gun with ammo, or the hammer
      const other = this.toolsNow().find((t) => t !== "hammer" && toolOf(t).ammo && this.ammo[toolOf(t).ammo!] > 0);
      this.o.onEvent({ k: "noAmmo", name: AMMO[T.ammo].name });
      this.setTool(other ?? "hammer");
      return;
    }
    if (!rapid && T.ammo) { this.ammo[T.ammo]--; if (this.ammo[T.ammo] % 10 === 0) this.kitChanged(); }
    this.useCd = 1 / (T.rate * (rapid ? 2 : 1));
    this.p.recoil = this.tool === "rocket" || this.tool === "shotgun" ? 1 : 0.4;
    const cam = this.view.camera;
    cam.getWorldDirection(_dir);
    const start = this.camDist * 0.95;
    const ox = cam.position.x + _dir.x * start, oy = cam.position.y + _dir.y * start, oz = cam.position.z + _dir.z * start;
    let ax: number, ay: number, az: number;
    if (target) { ax = target.x; ay = target.y + target.h * 0.55; az = target.z; }
    else {
      const t = this.site.vox.raycast(ox, oy, oz, _dir.x, _dir.y, _dir.z, 80, HIT) ? HIT.t : 80;
      const eh = this.rayGuards(ox, oy, oz, _dir.x, _dir.y, _dir.z, t);
      const tt = eh ? eh.t : t;
      ax = ox + _dir.x * tt; ay = oy + _dir.y * tt; az = oz + _dir.z * tt;
    }
    const m = this.muzzle(_v2);
    const mx = m.x, my = m.y, mz = m.z;
    const [cr, cg, cb] = rgb(T.color).map((v) => v / 255);
    this.view.sparks.flash(mx, my, mz, this.tool === "laser" ? 0.25 : 0.45, cr * 1.2, cg * 1.2, cb * 1.2, 0.06);
    this.shake = Math.max(this.shake, this.tool === "rocket" ? 0.18 : this.tool === "shotgun" ? 0.14 : 0.05);
    let dx = ax - mx, dy = ay - my, dz = az - mz;
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    if (this.tool === "rocket") {
      this.shots.push({ x: mx, y: my, z: mz, vx: dx * 30, vy: dy * 30, vz: dz * 30, kind: "rocket", friendly: true, dmg: T.dmg * this.stats.guns, life: 3, grav: 0 });
      sfx("rocket", { rate: 0.95 + Math.random() * 0.1 });
      return;
    }
    const pellets = T.pellets ?? 1, spread = T.spread ?? (this.tool === "smg" ? 0.02 : 0);
    for (let k = 0; k < pellets; k++) {
      let ex = dx, ey = dy, ez = dz;
      if (spread) { ex += (Math.random() - 0.5) * spread * 2; ey += (Math.random() - 0.5) * spread * 2; ez += (Math.random() - 0.5) * spread * 2; const n = Math.hypot(ex, ey, ez); ex /= n; ey /= n; ez /= n; }
      const bt = this.site.vox.raycast(mx, my, mz, ex, ey, ez, T.reach, HIT) ? HIT.t : T.reach;
      const hb = bt < T.reach ? { x: HIT.x, y: HIT.y, z: HIT.z, id: HIT.id } : null;
      const eh = this.rayGuards(mx, my, mz, ex, ey, ez, bt);
      const end = eh ? eh.t : bt;
      const hx = mx + ex * end, hy = my + ey * end, hz = mz + ez * end;
      if (this.tool === "laser") this.view.tracers.add(mx, my, mz, hx, hy, hz, cr, cg, cb, 0.11);
      else if (k < 3) this.view.tracers.add(mx, my, mz, hx, hy, hz, cr, cg, cb, 0.06);
      if (eh) { this.damageGuard(eh.e, T.dmg * this.stats.guns * (0.9 + Math.random() * 0.2), ex, ez); this.view.sparks.burst(hx, hy, hz, 4, cr, cg, cb, 4, 0.08, 0.25, 4); }
      else if (hb) this.hitBlock(hb.x, hb.y, hb.z, this.blockDmg(hb.id, this.tool), ex, ez, hx, hy, hz, this.tool !== "laser" || Math.random() < 0.15);
    }
    sfx(this.tool as TroveSfx, { rate: 0.94 + Math.random() * 0.12 });
  }
  /** the hammer lands: the block under the crosshair within reach, or a guardian right in front */
  private hammerImpact() {
    const p = this.p, T = toolOf("hammer");
    const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw);
    // a guardian in front gets it first
    let hitG: Guard | null = null, best = 2.4;
    for (const g of this.guards) {
      if (!g.alive || g.rise < 1) continue;
      const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz);
      if (d > best + g.r || Math.abs(g.y - p.y) > 2) continue;
      if ((dx * fx + dz * fz) / (d || 1) < 0.35) continue;
      best = d; hitG = g;
    }
    if (hitG) {
      const dmg = T.dmg * this.stats.hammer * (this.powers.has("mega") ? 2.2 : 1);
      this.damageGuard(hitG, dmg, fx, fz, false, true);
      this.shake = Math.max(this.shake, 0.22);
      sfxAt("hit", hitG.x, hitG.y + 1, hitG.z, { rate: 0.8 });
      return;
    }
    const h = this.aimBlock(T.reach + 0.8 + this.camDist);
    if (!h) return;
    const d = Math.hypot(h.x + 0.5 - p.x, h.y + 0.5 - p.y - 1, h.z + 0.5 - p.z);
    if (d > T.reach + 0.8) return;
    const dmg = this.blockDmg(h.id, "hammer");
    const hx = h.x + 0.5 + h.nx * 0.5, hy = h.y + 0.5 + h.ny * 0.5, hz = h.z + 0.5 + h.nz * 0.5;
    this.shake = Math.max(this.shake, dmg > 0 ? 0.2 : 0.12);
    if (dmg <= 0) {
      sfxAt("clang", hx, hy, hz, { rate: 0.9 + Math.random() * 0.2 });
      this.view.sparks.burst(hx, hy, hz, 8, 1, 0.9, 0.6, 4, 0.08, 0.25, 6);
      this.hint(needs(BLOCKS[h.id].mat));
      return;
    }
    const mat = BLOCKS[h.id].mat;
    sfxAt(mat === "wood" ? "smashWood" : mat === "stone" || mat === "hard" ? "smashStone" : "smashSoft", hx, hy, hz, { rate: 0.9 + Math.random() * 0.2 });
    this.hitBlock(h.x, h.y, h.z, dmg, fx, fz, hx, hy, hz, true);
    // the Mega Hammer smashes the blocks around it too
    if (this.powers.has("mega")) for (const [ox, oy, oz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const id = this.site.vox.get(h.x + ox, h.y + oy, h.z + oz); if (id) this.hitBlock(h.x + ox, h.y + oy, h.z + oz, this.blockDmg(id, "hammer"), fx, fz, h.x + ox + 0.5, h.y + oy + 0.5, h.z + oz + 0.5, false); }
  }
  private rayGuards(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): { e: Guard; t: number } | null {
    let best: Guard | null = null, bt = maxT;
    for (const e of this.guards) {
      if (!e.alive || e.rise < 1) continue;
      const t = rayBox(ox, oy, oz, dx, dy, dz, e.x - e.r, e.y, e.z - e.r, e.x + e.r, e.y + e.h, e.z + e.r);
      if (t >= 0 && t < bt) { bt = t; best = e; }
    }
    return best ? { e: best, t: bt } : null;
  }

  // ------------------------------------------------------------------ blocks
  private chip = 0;
  /** a tool hits a block: wear it, break it, topple what it held up */
  private hitBlock(x: number, y: number, z: number, dmg: number, dx: number, dz: number, hx: number, hy: number, hz: number, loud: boolean) {
    const V = this.site.vox;
    const id = V.get(x, y, z);
    if (!id) return;
    if (dmg <= 0) {
      if (loud && (this.chip = (this.chip + 1) % 3) === 0) sfxAt("clang", hx, hy, hz, { rate: 1.1 + Math.random() * 0.2, gain: 0.6 });
      this.view.sparks.burst(hx, hy, hz, 3, 1, 0.9, 0.6, 3, 0.06, 0.18, 6);
      if (BLOCKS[id].mat !== "soft") this.hint(needs(BLOCKS[id].mat));
      return;
    }
    const A = this.view.blockAvg;
    const broke = V.damage(x, y, z, Math.max(1, Math.round(dmg)));
    if (!broke) {
      this.view.debris.spawn(hx, hy, hz, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.1, A[id * 3], A[id * 3 + 1], A[id * 3 + 2], 0.8);
      this.view.sparks.burst(hx, hy, hz, 3, 1, 0.9, 0.6, 3, 0.06, 0.18, 6);
      if (loud && (this.chip = (this.chip + 1) % 2) === 0) sfxAt("chip", hx, hy, hz, { rate: 0.9 + Math.random() * 0.2 });
      return;
    }
    this.blockBroken(x, y, z, id, dx, dz);
    this.topple([x, y, z], dx, dz);
  }
  private blockBroken(x: number, y: number, z: number, id: number, dx = 0, dz = 0, quiet = false) {
    const A = this.view.blockAvg;
    this.blocksBroken++;
    const cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
    this.view.debris.burst(cx, cy, cz, this.view.phone ? 5 : 8, A[id * 3], A[id * 3 + 1], A[id * 3 + 2], 3.5, 0.2);
    const mat = BLOCKS[id].mat;
    if (!quiet) {
      const k: TroveSfx = id === B.POT ? "breakPot" : id === B.URN ? "urnBreak" : mat === "wood" ? "breakWood" : mat === "stone" || mat === "hard" ? "breakStone" : mat === "metal" || mat === "vault" ? "breakMetal" : mat === "glass" ? "breakGlass" : "breakSoft";
      sfxAt(k, cx, cy, cz, { rate: 0.9 + Math.random() * 0.2 });
    }
    void dx; void dz;
    // a treasure inside? it pops out
    const ti = this.site.cell.get(this.site.vox.idx(x, y, z));
    if (ti !== undefined) { this.site.cell.delete(this.site.vox.idx(x, y, z)); this.reveal(ti); }
    else if (id === B.CRATE || id === B.BARREL || id === B.POT || id === B.HAY) {
      // most crates and pots are empty — a few coins, now and then ammo, dynamite, health or a ? box
      const roll = this.rng();
      let acc = 0;
      for (const [k, w] of BOX_LOOT) { acc += w; if (roll < acc) { const n = k === "coin" ? 2 + Math.floor(this.rng() * 4) : 1; for (let i = 0; i < n; i++) this.dropAt(k, cx, cy, cz); break; } }
    }
    if (id === B.BOOM) this.booms.push({ x: cx, y: cy, z: cz, t: 0.12, r: 2.6, kind: "barrel", dmg: 50, friendly: true });
    if (id === B.URN) {
      const u = this.site.urns.find((q) => q.x === x && q.y === y && q.z === z);
      if (u) u.alive = false;
      this.view.sparks.burst(cx, cy, cz, 22, 0.75, 0.4, 1, 6, 0.14, 0.6, -2);
      for (let k = 0; k < 4; k++) this.dropAt("coin", cx, cy, cz);
      this.shake = Math.max(this.shake, 0.2);
    }
    if (id === B.GILDED && !quiet && this.rng() < 0.4) this.hint("Fool's gold — it only glitters. The real hoard hides inside things");
    if (id === B.VAULT && !quiet) { sfx("vault"); this.hint("You're breaking into the vault!"); }
  }
  /** a treasure comes out of its block: a flash, a short slow-motion beat, and it flies to you */
  private reveal(i: number) {
    const t = this.site.treasures[i];
    if (!t || t.found) return;
    const cx = t.x + 0.5, cy = t.y + 0.5, cz = t.z + 0.5;
    const col = t.kind === "diamond" ? [0.5, 1, 1] : t.kind === "map" ? [1, 0.95, 0.7] : [1, 0.85, 0.25];
    this.view.sparks.burst(cx, cy, cz, this.view.phone ? 18 : 30, col[0], col[1], col[2], 6, 0.16, 0.7, -1);
    this.view.sparks.flash(cx, cy, cz, 1.6, col[0] * 1.4, col[1] * 1.4, col[2] * 1.4, 0.18);
    sfxAt("reveal", cx, cy, cz, { far: 50 });
    this.drops.push({ kind: t.kind, x: cx, y: cy, z: cz, vx: 0, vy: 4.5, vz: 0, t: 0, alive: true, settled: false, life: Infinity, treasure: i });
    if (t.kind === "diamond" || t.kind === "map") this.slow(0.35, 0.35);
    this.revealT = 0.6;
    this.pings[i] = 0;
  }
  private topple(cells: number[], dx: number, dz: number) {
    const groups = this.site.vox.loosened(cells, 1500);
    let n = 0;
    for (const g of groups) {
      // treasure inside something falling: it drops out instead of being lost
      for (let k = 0; k < g.length; k += 4) { const ti = this.site.cell.get(this.site.vox.idx(g[k], g[k + 1], g[k + 2])); if (ti !== undefined) { this.site.cell.delete(this.site.vox.idx(g[k], g[k + 1], g[k + 2])); this.reveal(ti); } }
      this.view.fallers?.drop(g, [dx * 1.5, 0.5, dz * 1.5]);
      n += g.length / 4;
    }
    if (n >= 10) {
      this.o.onEvent({ k: "collapse", n });
      sfx("collapse", { gain: Math.min(1, 0.5 + n / 60) });
      this.shake = Math.max(this.shake, Math.min(0.6, 0.2 + n / 80));
      if (n >= 24) this.slow(0.45, 0.7);
    }
  }
  private crumbleT = 0;
  private onImpact = (x: number, y: number, z: number, id: number, speed: number) => {
    const A = this.view.blockAvg;
    this.view.debris.burst(x, y + 0.3, z, this.view.phone ? 3 : 5, A[id * 3], A[id * 3 + 1], A[id * 3 + 2], 3, 0.2);
    const now = performance.now();
    if (now - this.crumbleT > 70) { this.crumbleT = now; sfxAt("crumble", x, y, z, { rate: 0.85 + Math.random() * 0.3 }); }
    if (id === B.BOOM) this.booms.push({ x, y: y + 0.5, z, t: 0.02, r: 2.6, kind: "barrel", dmg: 50, friendly: true });
    if (speed > 3) {
      for (const g of this.guards) {
        if (!g.alive || g.kind === "warden") continue;
        if (Math.abs(g.x - x) < g.r + 0.7 && Math.abs(g.z - z) < g.r + 0.7 && y > g.y - 0.5 && y < g.y + g.h + 1.2) this.damageGuard(g, 20 + speed * 3, 0, 0, true);
      }
      const p = this.p;
      if (Math.abs(p.x - x) < 0.8 && Math.abs(p.z - z) < 0.8 && y > p.y && y < p.y + 2.4) this.hurtPlayer(6 + speed, x, z);
    }
  };
  /** an explosion: breaks blocks by how strong it is against each material, hurts guardians (and you, up close) */
  private explode(x: number, y: number, z: number, r: number, kind: BombKind | "mini" | "barrel" | "rocket", dmg: number, friendly = true) {
    const V = this.site.vox;
    const cells: number[] = [];
    const R = Math.ceil(r);
    const table = kind === "rocket" ? TOOL_DMG.rocket : kind === "mega" ? BLAST_DMG.mega : kind === "mini" || kind === "cluster" ? BLAST_DMG.cluster : BLAST_DMG.dynamite;
    for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz;
      const dd = Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z);
      if (dd > r) continue;
      const id = V.get(bx, by, bz);
      if (!id || id === B.BEDROCK || id === B.GRAND) continue;
      let d = table[BLOCKS[id].mat];
      if (d <= 0) continue;
      if (d < 99) d = Math.round(d * (kind === "rocket" ? this.stats.guns : 1) * (1 - dd / (r + 1.5) * 0.4));
      if (V.damage(bx, by, bz, d)) { this.blockBroken(bx, by, bz, id, 0, 0, true); cells.push(bx, by, bz); }
    }
    if (cells.length) this.topple(cells, 0, 0);
    const big = kind === "mega";
    this.view.sparks.flash(x, y, z, r * 1.6, 1.4, 0.9, 0.4, 0.14);
    this.view.sparks.burst(x, y, z, this.view.phone ? 16 : big ? 44 : 28, 1, 0.6, 0.2, big ? 12 : 9, 0.2, 0.55, 6);
    this.view.debris.smoke(x, y, z, this.view.phone ? 4 : big ? 12 : 7, 0.45, 0.9);
    sfxAt(big ? "boomBig" : "boom", x, y, z, { rate: 0.9 + Math.random() * 0.2, far: 70 });
    const d0 = Math.hypot(this.p.x - x, this.p.z - z);
    this.shake = Math.max(this.shake, clamp((big ? 1.1 : 0.8) - d0 / 20, 0.1, 0.9));
    if (big) this.slow(0.4, 0.6);
    for (const g of this.guards) {
      if (!g.alive) continue;
      const d = Math.hypot(g.x - x, g.y + g.h / 2 - y, g.z - z);
      if (d < r + g.r + 0.6) this.damageGuard(g, dmg * (1 - d / (r + 2)), (g.x - x) / (d || 1), (g.z - z) / (d || 1), true);
    }
    const pd = Math.hypot(this.p.x - x, this.p.y + 0.9 - y, this.p.z - z);
    if (pd < r + 0.8 && !friendly) this.hurtPlayer(dmg * (1 - pd / (r + 1.5)), x, z);
    else if (pd < r * 0.75 && friendly) this.hurtPlayer(big ? 18 : 8, x, z); // careful with bombs up close
  }
  private updateBooms(dt: number) {
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i];
      b.t -= dt;
      if (b.t <= 0) { this.booms.splice(i, 1); this.explode(b.x, b.y, b.z, b.r, b.kind, b.dmg, b.friendly); }
    }
  }
  /** thrown bombs: arc, bounce, roll to a stop, fizz, and blow */
  private updateBombs(dt: number) {
    const V = this.site.vox;
    for (let i = this.bombsLive.length - 1; i >= 0; i--) {
      const b = this.bombsLive[i];
      b.fuse -= dt; b.spin += dt * 9;
      if (!b.rest) {
        b.vy -= this.grav * dt;
        const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt, nz = b.z + b.vz * dt;
        if (V.solidAt(Math.floor(nx), Math.floor(b.y), Math.floor(b.z))) b.vx *= -0.4; else b.x = nx;
        if (V.solidAt(Math.floor(b.x), Math.floor(b.y), Math.floor(nz))) b.vz *= -0.4; else b.z = nz;
        if (V.solidAt(Math.floor(b.x), Math.floor(ny - 0.15), Math.floor(b.z))) {
          if (b.vy < 0) { b.y = Math.floor(ny - 0.15) + 1.15; b.vy *= -0.3; b.vx *= 0.6; b.vz *= 0.6; if (Math.abs(b.vy) < 1.2) { b.rest = true; b.vy = 0; } }
          else b.vy = 0;
        } else b.y = ny;
        if (b.y < -10) { this.bombsLive.splice(i, 1); continue; }
      } else if (!V.solidAt(Math.floor(b.x), Math.floor(b.y - 0.3), Math.floor(b.z))) b.rest = false;
      if (Math.random() < 0.6) this.view.sparks.spawn(b.x, b.y + 0.35, b.z, (Math.random() - 0.5) * 1.5, 1.5, (Math.random() - 0.5) * 1.5, 0.06, 1, 0.8, 0.3, 0.3, 2, -3);
      if (b.fuse <= 0) {
        this.bombsLive.splice(i, 1);
        if (b.kind === "cluster") {
          this.explode(b.x, b.y, b.z, BOMBS.cluster.radius, "cluster", BOMBS.cluster.dmg);
          for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.random(); this.bombsLive.push({ kind: "mini", x: b.x, y: b.y + 0.3, z: b.z, vx: Math.cos(a) * 4, vy: 5, vz: Math.sin(a) * 4, fuse: 0.5 + k * 0.12, rest: false, spin: 0 }); }
        } else if (b.kind === "mini") this.explode(b.x, b.y, b.z, 1.6, "mini", 35);
        else { const B2 = BOMBS[b.kind]; this.explode(b.x, b.y, b.z, B2.radius, b.kind, B2.dmg); }
      }
    }
  }

  // ------------------------------------------------------------------ damage
  private damageGuard(e: Guard, dmg: number, kx: number, kz: number, quiet = false, melee = false) {
    if (!e.alive || e.rise < 1) return;
    // the rock crab's shell: hits from the front glance off (blasts and hits from behind don't)
    if (e.kind === "crab" && !quiet) { const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw); if (-(kx * fx + kz * fz) > 0.3) dmg *= melee ? 0.6 : 0.35; }
    if (e.kind === "mimic" && e.awake < 1) { e.awake = 1; e.aggro = true; sfxAt("mimicWake", e.x, e.y + 0.5, e.z); }
    e.hp -= dmg;
    e.flash = 0.09; e.aggro = true;
    if (e.kind !== "warden" && e.kind !== "golem") { e.vx += kx * 3; e.vz += kz * 3; }
    this.hitMark = 0.16;
    if (!quiet) sfxAt("hit", e.x, e.y + 1, e.z, { rate: 0.9 + Math.random() * 0.25 });
    if (e.hp <= 0) { e.alive = false; this.beaten(e); }
  }
  private beaten(e: Guard) {
    const [r, g, b] = e.color;
    const big = e.kind === "golem" || e.kind === "warden";
    this.view.debris.burst(e.x, e.y + e.h * 0.5, e.z, big ? 26 : this.view.phone ? 9 : 14, r, g, b, big ? 7 : 5, 0.16 * (big ? 2 : 1));
    this.view.sparks.burst(e.x, e.y + e.h * 0.5, e.z, 10, 1, 0.9, 0.5, 5, 0.1, 0.4, 3);
    sfxAt(big ? "enemyDieBig" : "enemyDie", e.x, e.y + 1, e.z, { rate: 0.9 + Math.random() * 0.2 });
    this.guardsBeaten++;
    const gold = this.plan.mods.includes("goldrush") ? 2 : 1;
    for (let k = 0; k < Math.min(12, e.coins * gold); k++) this.dropAt("coin", e.x, e.y + 0.6, e.z);
    const roll = this.rng();
    if (roll < 0.1) this.dropAt("bullets", e.x, e.y + 0.6, e.z);
    else if (roll < 0.16) this.dropAt("health", e.x, e.y + 0.6, e.z);
    else if (roll < 0.2) this.dropAt("dynamite", e.x, e.y + 0.6, e.z);
    if (e === this.warden) {
      this.focus.set(e.x, e.y + e.h * 0.5, e.z); this.slow(0.3, 1.2);
      for (let k = 0; k < 3; k++) this.dropAt("power", e.x, e.y + 1, e.z);
      this.o.onEvent({ k: "hint", text: `${this.plan.wardenName} is down — the Grand Chest is unguarded!` });
    }
  }
  private hurtPlayer(dmg: number, fromX: number, fromZ: number, silent = false) {
    const p = this.p;
    if (p.dead || this.mode !== "play") return;
    if (this.powers.has("shield")) { if (!silent && p.inv <= 0) { this.view.sparks.burst(p.x, p.y + 1, p.z, 8, 0.5, 1, 1, 4, 0.1, 0.3, 0); sfx("shieldPop", { gain: 0.5 }); p.inv = 0.3; } return; }
    if (p.inv > 0 && !silent) return;
    p.hp -= dmg;
    if (!silent) {
      p.inv = 0.25; p.hurt = 0.35;
      this.dmgDir = Math.atan2(fromX - p.x, fromZ - p.z); this.dmgT = 0.9;
      sfx("hurt", { rate: 0.9 + Math.random() * 0.2 });
      this.shake = Math.max(this.shake, 0.25);
    }
    if (p.hp <= 0) this.playerDown();
  }
  private playerDown() {
    const p = this.p;
    p.dead = true; p.hp = 0;
    sfx("down");
    this.view.debris.burst(p.x, p.y + 1, p.z, 12, 1, 0.65, 0.25, 5, 0.16);
    this.mode = "down"; this.modeT = 0;
    this.slow(0.3, 1.2);
    this.o.onEvent({ k: "down" });
  }

  // ------------------------------------------------------------------ guardians
  /** wake the guardians placed near you; the rest sleep (they cost nothing until you come close) */
  private actT = 0;
  private activateGuards(dt: number) {
    if ((this.actT -= dt) > 0 || this.mode === "attract") return;
    this.actT = 0.5;
    const cap = this.touch ? 9 : 13, p = this.p;
    let alive = 0; for (const g of this.guards) if (g.alive && g.kind !== "warden") alive++;
    for (let i = this.dormant.length - 1; i >= 0 && alive < cap; i--) {
      const d = this.dormant[i];
      if (Math.hypot(d.x - p.x, d.z - p.z) > 34) continue;
      this.dormant.splice(i, 1);
      const g = this.spawnGuard(d.kind, d.x, d.z, d.zone);
      if (g) { g.rise = d.kind === "mimic" ? 1 : 0; alive++; }
    }
    // sleeping again: guardians left far behind go back to their posts
    for (const g of this.guards) {
      if (!g.alive || g.kind === "warden" || g.aggro) continue;
      if (Math.hypot(g.x - p.x, g.z - p.z) > 46) { g.alive = false; this.dormant.push({ kind: g.kind as GuardKind, x: g.homeX, z: g.homeZ, zone: g.zone }); }
    }
    // the Vault Warden wakes when you come near the chest
    const c = this.site.chest;
    if (this.plan.warden && !this.wardenWoke && this.mode === "play" && Math.hypot(c.x + 1.5 - p.x, c.z + 1.5 - p.z) < 22) {
      this.wardenWoke = true;
      const g = this.spawnGuard("warden", c.mark.x + 6, c.mark.z + 6, c.zone, true);
      if (g) { sfx("roar"); this.shake = 0.6; this.slow(0.4, 0.8); this.o.onEvent({ k: "warden", name: this.plan.wardenName }); this.focus.set(g.x, g.y + 4, g.z); }
    }
  }
  /** cursed urns call a new guardian now and then while you're near and they still stand */
  private urnT = 8;
  private urnSpawns(dt: number) {
    if ((this.urnT -= dt) > 0) return;
    this.urnT = 22 - this.plan.difficulty * 10 + this.rng() * 8;
    const p = this.p;
    let alive = 0; for (const g of this.guards) if (g.alive && g.kind !== "warden") alive++;
    if (alive >= (this.touch ? 9 : 13)) return;
    const near = this.site.urns.filter((u) => u.alive && Math.hypot(u.x - p.x, u.z - p.z) < 30);
    if (!near.length) return;
    const u = near[Math.floor(this.rng() * near.length)];
    const kinds = this.plan.guards.filter((g) => g.kind !== "mimic");
    const k = kinds[Math.floor(this.rng() * kinds.length)]?.kind ?? "scarab";
    const g = this.spawnGuard(k, u.x + (this.rng() - 0.5) * 3, u.z + (this.rng() - 0.5) * 3, u.zone);
    if (g) { g.aggro = true; this.view.sparks.burst(u.x + 0.5, u.y + 1, u.z + 0.5, 16, 0.75, 0.4, 1, 5, 0.14, 0.5, -2); sfxAt("urnSpawn", u.x, u.y, u.z); }
  }
  private updateGuard(e: Guard, dt: number) {
    e.t += dt; e.atkCd -= dt; e.flash -= dt;
    if (e.rise < 1) { e.rise = Math.min(1, e.rise + dt * 2.2); return; }
    const V = this.site.vox, p = this.p;
    const dxp = p.x - e.x, dzp = p.z - e.z, dp = Math.hypot(dxp, dzp);
    if (!e.aggro && !p.dead && dp < GUARD[e.kind].aggro && Math.abs(p.y - e.y) < 8) { e.aggro = true; if (e.kind === "mimic") { e.awake = 1; sfxAt("mimicWake", e.x, e.y + 0.5, e.z); } else sfxAt(e.kind === "skelly" ? "rattle" : e.kind === "bat" ? "flap" : "growl", e.x, e.y + 1, e.z, { gain: 0.7 }); }
    if (e.aggro && (p.dead || dp > 40) && e.kind !== "warden") e.aggro = false;
    // where to go: you, or wandering around home
    let tx = e.homeX + Math.sin(e.t * 0.3 + e.homeZ) * 4, tz = e.homeZ + Math.cos(e.t * 0.27 + e.homeX) * 4;
    if (e.aggro && this.mode === "play" && !p.dead) { tx = p.x; tz = p.z; }
    if (this.mode !== "play" && this.mode !== "attract") { e.vx = damp(e.vx, 0, 0.2, dt); e.vz = damp(e.vz, 0, 0.2, dt); if (e.kind !== "bat") { e.vy -= this.grav * dt; this.moveBody(e, dt, true); } e.walkAmt = damp(e.walkAmt, 0, 0.2, dt); return; }
    const dx = tx - e.x, dz = tz - e.z, dist = Math.hypot(dx, dz) || 0.001;
    const ux = dx / dist, uz = dz / dist;
    e.yaw += angleTo(e.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    let sp = e.aggro ? e.speed : e.speed * 0.3;
    if (this.inLiquid(e.x, e.y, e.z)) sp *= 0.6;
    const reach = e.reach + e.r;
    const near = e.aggro && dp < reach + 0.4 && Math.abs(p.y - e.y) < 1.8;
    switch (e.kind) {
      case "bat": {
        e.dive -= dt;
        const diving = e.dive > 0 && e.dive < 0.9 && e.aggro;
        const tyAir = (e.aggro ? p.y : V.top(e.x, e.z)) + (diving ? 0.9 : 2.8);
        const orbit = diving ? 0 : 3.2, ang = e.t * 1.6 + e.maxHp;
        const gx = tx + Math.cos(ang) * orbit - e.x, gz = tz + Math.sin(ang) * orbit - e.z, gy = tyAir - e.y;
        const gl = Math.hypot(gx, gy, gz) || 1, s2 = diving ? sp * 1.9 : sp;
        e.vx = damp(e.vx, (gx / gl) * s2, 0.12, dt); e.vy = damp(e.vy, (gy / gl) * s2, 0.12, dt); e.vz = damp(e.vz, (gz / gl) * s2, 0.12, dt);
        if (e.dive <= 0) e.dive = 2.4 + Math.random() * 1.5;
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
        if (V.solidAt(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z))) e.y += dt * 6;
        e.x = clamp(e.x, 0.5, this.site.size - 0.5); e.z = clamp(e.z, 0.5, this.site.size - 0.5);
        if (e.aggro && Math.hypot(p.x - e.x, p.y + 1 - e.y, p.z - e.z) < reach + 0.4 && e.atkCd <= 0) { e.atkCd = 1.1; this.hurtPlayer(e.dmg, e.x, e.z); }
        if (Math.random() < dt * 0.4) sfxAt("flap", e.x, e.y, e.z, { gain: 0.6 });
        return;
      }
      case "mimic": {
        if (e.awake < 0.5) { e.vx = 0; e.vz = 0; break; }
        e.hopCd -= dt;
        if (e.onGround) {
          e.vx = damp(e.vx, 0, 0.05, dt); e.vz = damp(e.vz, 0, 0.05, dt);
          if (e.hopCd <= 0) { e.hopCd = 0.6 + Math.random() * 0.3; e.vx = ux * sp; e.vz = uz * sp; e.vy = Math.sqrt(2 * this.grav * 1.1); }
        }
        if (near && e.atkCd <= 0) { e.atkCd = 1.2; e.atk = 0.01; this.hurtPlayer(e.dmg, e.x, e.z); sfxAt("mimicBite", e.x, e.y + 0.5, e.z); }
        break;
      }
      case "crab": {
        // sideways skitter around you, then lunge with the claws
        const side = Math.sin(e.t * 0.8) > 0 ? 1 : -1;
        const k = e.aggro ? (dist > 2.5 ? 1 : 0.2) : 1;
        e.vx = damp(e.vx, (ux * k + uz * side * 0.6) * sp, 0.15, dt); e.vz = damp(e.vz, (uz * k - ux * side * 0.6) * sp, 0.15, dt);
        if (near && e.atkCd <= 0) { e.atkCd = 1.3; e.atk = 0.01; this.hurtPlayer(e.dmg, e.x, e.z); sfxAt("crabSnap", e.x, e.y + 0.5, e.z); }
        break;
      }
      case "warden": {
        e.throwCd -= dt;
        e.vx = damp(e.vx, ux * sp * (dist > reach ? 1 : 0), 0.3, dt); e.vz = damp(e.vz, uz * sp * (dist > reach ? 1 : 0), 0.3, dt);
        if (near && e.atkCd <= 0) { e.atkCd = 2.2; e.atk = 0.01; this.slam(e); }
        else if (dp > 6 && dp < 30 && e.throwCd <= 0) {
          e.throwCd = 4.5 - this.plan.difficulty * 1.5; e.atk = 0.01;
          const sx = e.x, sy = e.y + e.h * 0.8, sz = e.z, speed = 15, tt = dp / speed, g = this.grav * 0.5;
          this.shots.push({ x: sx, y: sy, z: sz, vx: (dxp / dp) * speed, vy: (p.y + 1 - sy) / tt + 0.5 * g * tt, vz: (dzp / dp) * speed, kind: "boulder", friendly: false, dmg: e.dmg * 0.8, life: 4, grav: g });
          sfxAt("roar", e.x, e.y + 3, e.z, { gain: 0.5 });
        }
        break;
      }
      default: {
        // scarabs, skeletons and golems walk at you and strike
        if (e.kind === "scarab" && e.aggro && Math.random() < dt * 0.6) sfxAt("scuttle", e.x, e.y, e.z, { gain: 0.6 });
        const stop = near ? 0 : 1;
        e.vx = damp(e.vx, ux * sp * stop, 0.12, dt); e.vz = damp(e.vz, uz * sp * stop, 0.12, dt);
        // a step up or a hop over a block in the way
        if (e.onGround && (e.bx || e.bz) && e.aggro) e.vy = Math.sqrt(2 * this.grav * 1.25);
        if (near && e.atkCd <= 0) {
          e.atkCd = e.kind === "golem" ? 1.8 : e.kind === "skelly" ? 1.3 : 1.0; e.atk = 0.01;
          if (e.kind === "golem") { sfxAt("stomp", e.x, e.y, e.z); this.shake = Math.max(this.shake, 0.3); }
          this.hurtPlayer(e.dmg, e.x, e.z);
        }
      }
    }
    if (e.atk > 0) { e.atk += dt * 2.2; if (e.atk >= 1) e.atk = 0; }
    e.vy -= this.grav * dt;
    this.moveBody(e, dt, e.kind !== "mimic");
    const speed = Math.hypot(e.vx, e.vz);
    e.walkAmt = damp(e.walkAmt, Math.min(1, speed / 3), 0.1, dt);
    e.walk += speed * dt * 2.4;
    if (e.y < -12) e.alive = false;
  }
  private slam(e: Guard) {
    this.shake = Math.max(this.shake, 0.7);
    sfxAt("stomp", e.x, e.y, e.z, { gain: 1, far: 50 });
    this.view.debris.smoke(e.x, e.y, e.z, 8, 0.6, 1.2);
    this.view.sparks.burst(e.x, e.y + 0.2, e.z, 24, 1, 0.8, 0.4, 9, 0.16, 0.5, 4);
    const d = Math.hypot(this.p.x - e.x, this.p.z - e.z);
    if (d < 4.5 && Math.abs(this.p.y - e.y) < 2.5) { this.hurtPlayer(e.dmg * (1.2 - d / 6), e.x, e.z); this.p.vy = 7; }
  }
  private separate() {
    const G = this.guards;
    for (let i = 0; i < G.length; i++) {
      const a = G[i]; if (!a.alive || a.kind === "bat") continue;
      for (let j = i + 1; j < G.length; j++) {
        const b = G[j]; if (!b.alive || b.kind === "bat") continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d > 0.001 && d < m) { const k = (m - d) * 0.5 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
      }
    }
  }

  // ------------------------------------------------------------------ projectiles
  private updateShots(dt: number) {
    const V = this.site.vox, p = this.p;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      s.vy -= s.grav * dt;
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, nz = s.z + s.vz * dt;
      let hit = s.life <= 0 || ny < -5;
      let e: Guard | null = null;
      if (V.solidAt(Math.floor(nx), Math.floor(ny), Math.floor(nz))) hit = true;
      if (s.friendly) { for (const g of this.guards) if (g.alive && g.rise >= 1 && Math.abs(g.x - nx) < g.r + 0.3 && Math.abs(g.z - nz) < g.r + 0.3 && ny > g.y && ny < g.y + g.h) { hit = true; e = g; break; } }
      else if (Math.abs(p.x - nx) < 0.6 && Math.abs(p.z - nz) < 0.6 && ny > p.y && ny < p.y + p.h) hit = true;
      if (s.kind === "rocket" && Math.random() < 0.8) this.view.sparks.spawn(s.x, s.y, s.z, (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.12, 1, 0.6, 0.2, 0.3, 2, 0);
      if (s.kind === "boulder" && Math.random() < 0.4) this.view.debris.spawn(s.x, s.y, s.z, 0, 0, 0, 0.12, 0.5, 0.48, 0.45, 0.5);
      if (hit) {
        this.shots.splice(i, 1);
        if (s.kind === "rocket") this.explode(e ? e.x : nx, e ? e.y + 1 : ny, e ? e.z : nz, 2.3, "rocket", s.dmg, true);
        else { this.explode(nx, ny, nz, 1.6, "mini", s.dmg, false); }
        continue;
      }
      s.x = nx; s.y = ny; s.z = nz;
    }
  }

  // ------------------------------------------------------------------ pickups
  private dropAt(kind: PickupKind, x: number, y: number, z: number) {
    const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 2.5;
    this.drops.push({ kind, x, y, z, vx: Math.cos(a) * sp, vy: 4 + Math.random() * 3, vz: Math.sin(a) * sp, t: Math.random() * 6, alive: true, settled: false, life: kind === "coin" ? 30 : 60, treasure: -1 });
  }
  private updateDrops(dt: number) {
    const p = this.p, V = this.site.vox;
    const mag = this.stats.magnet * (this.powers.has("magnet") ? 5 : 1);
    let dead = 0;
    for (const d of this.drops) {
      if (!d.alive) { dead++; continue; }
      d.t += dt;
      if (d.life !== Infinity) { d.life -= dt; if (d.life <= 0) { d.alive = false; continue; } }
      const dx = p.x - d.x, dy = p.y + 0.9 - d.y, dz = p.z - d.z, dist = Math.hypot(dx, dy, dz);
      // treasure flies to you a moment after it pops out (from up to 14 m), everything else when you're close
      const pull = d.treasure >= 0 ? (d.t > 0.55 && dist < 14 ? 99 : 0) : mag + 1.2;
      if (!p.dead && this.mode === "play" && dist < pull) {
        const k = Math.min(1, dt * (d.treasure >= 0 ? 7 : dist < mag ? 9 : 3));
        d.x += dx * k; d.y += dy * k; d.z += dz * k; d.settled = true;
        if (dist < 0.9) { d.alive = false; this.collect(d); }
        continue;
      }
      if (!d.settled) {
        d.vy -= this.grav * dt;
        const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt, nz = d.z + d.vz * dt;
        if (V.solidAt(Math.floor(nx), Math.floor(ny - 0.2), Math.floor(nz)) && d.vy < 0) { d.y = Math.floor(ny - 0.2) + 1.2; d.vy = 0; d.vx = 0; d.vz = 0; d.settled = true; }
        else { if (V.solidAt(Math.floor(nx), Math.floor(d.y), Math.floor(nz))) { d.vx = 0; d.vz = 0; } else { d.x = nx; d.z = nz; } d.y = ny; }
        if (d.y < -8) { if (d.treasure >= 0) { d.x = p.x; d.y = p.y + 1; d.z = p.z; } else d.alive = false; }
      } else if (!V.solidAt(Math.floor(d.x), Math.floor(d.y - 0.75), Math.floor(d.z))) d.settled = false;
    }
    if (dead > 60) this.drops = this.drops.filter((d) => d.alive);
  }
  private collect(d: Drop) {
    const p = this.p, kind = d.kind, x = d.x, y = d.y, z = d.z;
    const cap = (k: AmmoKind) => Math.round(AMMO[k].max * this.stats.pack);
    let n = 1;
    switch (kind) {
      case "coin": this.addCoins(this.plan.mods.includes("goldrush") ? 2 : 1); sfx("coin", { rate: 0.95 + Math.random() * 0.15 }); this.view.sparks.burst(x, y, z, 3, 1, 0.85, 0.3, 2, 0.06, 0.25, 0); return;
      case "gold": case "diamond": case "map": {
        const t = this.site.treasures[d.treasure];
        if (t) { t.found = true; this.foundDirty = true; this.foundT = 0.4; }
        this.addCoins(kind === "diamond" ? 12 : kind === "gold" ? 5 : 2);
        sfx(kind === "map" ? "map" : kind);
        this.view.sparks.burst(x, y, z, 16, kind === "diamond" ? 0.5 : 1, kind === "diamond" ? 1 : 0.85, kind === "diamond" ? 1 : 0.3, 4, 0.1, 0.5, 0);
        if (kind === "map") {
          const m = this.mapsFound();
          this.view.setBeam(m >= 3);
          this.o.onEvent({ k: "map", n: m, zone: this.site.zones[this.site.chest.zone].name });
        } else {
          const L = this.left();
          this.o.onEvent({ k: "treasure", kind, left: L.g + L.d, total: this.plan.gold + this.plan.diamonds });
          if (t) { const zl = this.zoneLeft(t.zone); if (zl.g + zl.d === 0) this.o.onEvent({ k: "zoneDone", zone: this.site.zones[t.zone].name }); }
          if (L.g + L.d === 0) { this.o.onEvent({ k: "allFound" }); sfx("allFound", { delay: 0.4 }); this.view.setBeam(true); }
        }
        this.emitHud();
        return;
      }
      case "bullets": case "shells": case "rockets": case "cells": n = AMMO[kind].per; this.ammo[kind] = Math.min(cap(kind), this.ammo[kind] + n); sfx("ammo"); this.kitChanged(); break;
      case "dynamite": this.bombs.dynamite = Math.min(Math.round(8 * this.stats.pack), this.bombs.dynamite + 1); sfx("bomb"); this.kitChanged(); break;
      case "health": p.hp = Math.min(p.maxHp, p.hp + 35); sfx("health"); break;
      case "power": { const id = POWER_IDS[Math.floor(this.rng() * POWER_IDS.length)]; this.givePower(id); break; }
    }
    this.view.sparks.burst(x, y, z, 10, 1, 1, 0.8, 4, 0.1, 0.4, 0);
    this.o.onEvent({ k: "pickup", what: kind, n });
  }
  givePower(id: PowerId) {
    this.powers.set(id, POWERS[id].secs);
    sfx(id === "shield" ? "shield" : "power");
    if (id === "sense") this.scanCharge = 1;
    this.o.onEvent({ k: "power", id });
  }
  private addCoins(n: number) { this.coins += n; this.o.onCoins(this.coins); }
  private updatePowers(dt: number) {
    for (const [id, left] of this.powers) { const l = left - dt; if (l <= 0) { this.powers.delete(id); if (id === "shield") sfx("shieldPop"); } else this.powers.set(id, l); }
  }

  // ------------------------------------------------------------------ the hunt: detector, scanner, glints, zones, the chest
  private zoneAt(x: number, z: number) {
    const Z = this.site.zones;
    for (let i = 0; i < Z.length; i++) if (x >= Z[i].x0 && x < Z[i].x1 && z >= Z[i].z0 && z < Z[i].z1) return i;
    return -1;
  }
  private zoneLeft(zi: number) { let g = 0, d = 0; for (const t of this.site.treasures) if (t.zone === zi && !t.found) { if (t.kind === "gold") g++; else if (t.kind === "diamond") d++; } return { g, d }; }
  private hunt(dt: number) {
    const p = this.p, T = this.site.treasures;
    // the scanner recharges; the pulse ring expands
    const cd = this.plan.scan.cooldown * this.stats.scanRecharge;
    if (this.scanCharge < 1) this.scanCharge = Math.min(1, this.scanCharge + dt / cd);
    if (this.powers.has("sense")) this.scanCharge = 1;
    if (this.scanWave >= 0) {
      this.scanWave += dt;
      const R = this.plan.scan.radius * this.stats.scanRange * Math.min(1, this.scanWave / 0.7);
      for (let k = 0; k < (this.view.phone ? 10 : 18); k++) { const a = Math.random() * Math.PI * 2; this.view.sparks.spawn(p.x + Math.cos(a) * R, p.y + 0.4, p.z + Math.sin(a) * R, 0, 0.4, 0, 0.1, 1, 0.85, 0.3, 0.35, 0, 0); }
      if (this.scanWave > 0.8) this.scanWave = -1;
    }
    for (let i = 0; i < this.pings.length; i++) if (this.pings[i] > 0) this.pings[i] -= dt;
    // X-ray eyes: everything near is shown
    if (this.powers.has("xray")) T.forEach((t, i) => { if (!t.found && Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) < 14) this.pings[i] = Math.max(this.pings[i], 0.4); });
    // the metal detector: the closer the nearest hidden treasure, the faster it beeps
    if ((this.sigT -= dt) <= 0) {
      this.sigT = 0.2;
      const R = this.plan.scan.radius + 5;
      let best = 1e9;
      for (const t of T) { if (t.found) continue; const d = Math.hypot(t.x + 0.5 - p.x, (t.y + 0.5 - p.y - 1) * 1.2, t.z + 0.5 - p.z); if (d < best) best = d; }
      this.signal = best < R ? 1 - best / R : 0;
      // which zone you're in
      const zi = this.zoneAt(p.x, p.z);
      if (zi !== this.zoneNow) { this.zoneNow = zi; if (zi >= 0) { const L = this.zoneLeft(zi); this.o.onEvent({ k: "zone", name: this.site.zones[zi].name, gold: L.g, diamonds: L.d }); } }
    }
    if (this.signal > 0.05) {
      this.beepT -= dt;
      if (this.beepT <= 0) { this.beepT = lerp(1.3, 0.12, this.signal * this.signal); sfx("beep", { rate: 0.9 + this.signal * 0.5, gain: 0.4 + this.signal * 0.5 }); }
    }
    // glints: a hidden piece next to open air catches the light now and then
    if ((this.glintT -= dt) <= 0) {
      this.glintT = 0.35;
      const V = this.site.vox, chance = 0.5 - this.plan.difficulty * 0.3;
      for (const t of T) {
        if (t.found || Math.abs(t.x - p.x) > 10 || Math.abs(t.z - p.z) > 10 || Math.abs(t.y - p.y) > 8) continue;
        if (this.rng() > chance * 0.35) continue;
        for (const [ox, oy, oz] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) {
          if (V.get(t.x + ox, t.y + oy, t.z + oz)) continue;
          const gx = t.x + 0.5 + ox * 0.52, gy = t.y + 0.5 + oy * 0.52, gz = t.z + 0.5 + oz * 0.52;
          const dia = t.kind === "diamond";
          this.view.sparks.spawn(gx, gy, gz, 0, 0.3, 0, 0.16, dia ? 0.6 : 1, dia ? 1 : 0.9, dia ? 1 : 0.4, 0.5, 0, 0);
          this.view.sparks.spawn(gx + (this.rng() - 0.5) * 0.3, gy + (this.rng() - 0.5) * 0.3, gz, 0, 0.2, 0, 0.07, 1, 1, 1, 0.35, 0, 0);
          if (this.rng() < 0.25) sfxAt("glint", gx, gy, gz, { gain: 0.6 });
          break;
        }
      }
    }
    // the camp's supplies come back
    this.supplyCd = Math.max(0, this.supplyCd - dt);
  }
  private chestState(): ChestState { const m = this.mapsFound(); return m >= 3 ? "exact" : m === 2 ? "near" : m === 1 ? "zone" : "unknown"; }
  /** is the chest uncovered (any of its blocks next to air) and are you right by it? */
  private nearChest() {
    const c = this.site.chest, p = this.p, V = this.site.vox;
    if (Math.hypot(c.x + 1.5 - p.x, c.y + 1 - p.y - 0.5, c.z + 1.5 - p.z) > 3.6) return false;
    for (let y = c.y; y < c.y + 2; y++) for (let z = c.z - 1; z <= c.z + 3; z++) for (let x = c.x - 1; x <= c.x + 3; x++) if (V.get(x, y, z) !== B.GRAND && (x < c.x || x > c.x + 2 || z < c.z || z > c.z + 2)) { if (!V.get(x, y, z)) return true; }
    for (let z = c.z; z <= c.z + 2; z++) for (let x = c.x; x <= c.x + 2; x++) if (!V.get(x, c.y + 2, z)) return true;
    return false;
  }
  private interactable(): Hud["interact"] {
    if (this.mode !== "play" || this.p.dead) return null;
    const s = this.site.supply, p = this.p;
    if (this.supplyCd <= 0 && Math.hypot(s.x + 1 - p.x, s.z + 0.5 - p.z) < 2.6 && Math.abs(s.y - p.y) < 2) return "supply";
    if (this.nearChest()) { const L = this.left(); return L.g + L.d === 0 && !(this.warden && this.warden.alive) ? "open" : "locked"; }
    return null;
  }
  private takeSupply() {
    const tools = this.toolsNow();
    const cap = (k: AmmoKind) => Math.round(AMMO[k].max * this.stats.pack);
    this.ammo.bullets = Math.min(cap("bullets"), Math.max(this.ammo.bullets, 90));
    if (tools.includes("shotgun")) this.ammo.shells = Math.min(cap("shells"), Math.max(this.ammo.shells, 16));
    if (tools.includes("rocket")) this.ammo.rockets = Math.min(cap("rockets"), Math.max(this.ammo.rockets, 4));
    if (tools.includes("laser")) this.ammo.cells = Math.min(cap("cells"), Math.max(this.ammo.cells, 120));
    this.bombs.dynamite = Math.max(this.bombs.dynamite, 3);
    if (this.bombsNow().includes("mega")) this.bombs.mega = Math.max(this.bombs.mega, 1);
    if (this.bombsNow().includes("cluster")) this.bombs.cluster = Math.max(this.bombs.cluster, 2);
    this.p.hp = this.p.maxHp;
    this.supplyCd = 60;
    sfx("supply");
    this.view.sparks.burst(this.p.x, this.p.y + 1, this.p.z, 18, 0.5, 1, 0.6, 4, 0.12, 0.6, -1);
    this.kitChanged();
    this.o.onEvent({ k: "supply" });
  }
  private tryOpen() {
    const L = this.left();
    const guarded = !!(this.warden && this.warden.alive);
    if (L.g + L.d > 0 || guarded) {
      if (this.modeT - this.chestHintT > 1.2) { this.chestHintT = this.modeT; sfx("chestLocked"); this.o.onEvent({ k: "chestLocked", gold: L.g, diamonds: L.d, warden: guarded }); }
      return;
    }
    // it opens: the chest bursts, a fountain of gems and gold, an orbit around it
    const c = this.site.chest, V = this.site.vox;
    for (let y = c.y; y < c.y + 2; y++) for (let z = c.z; z <= c.z + 2; z++) for (let x = c.x; x <= c.x + 2; x++) V.set(x, y, z, 0);
    this.focus.set(c.x + 1.5, c.y + 1, c.z + 1.5);
    for (let k = 0; k < (this.view.phone ? 26 : 40); k++) this.dropAt(k % 3 ? "coin" : "power", c.x + 1.5, c.y + 1.2, c.z + 1.5);
    this.view.sparks.burst(c.x + 1.5, c.y + 1, c.z + 1.5, 60, 0.6, 1, 1, 10, 0.22, 1.2, -2);
    this.view.sparks.flash(c.x + 1.5, c.y + 1, c.z + 1.5, 6, 1.6, 1.5, 1, 0.4);
    sfx("chestOpen");
    this.mode = "chest"; this.modeT = 0; this.using = false;
    if (this.pointerLocked) document.exitPointerLock?.();
    this.slow(0.3, 1.3);
  }
  private win() {
    this.mode = "clear"; this.modeT = 0;
    sfx("clear");
    const bonus = 40 + Math.floor(this.stage / 3) + (this.plan.warden ? 60 : 0) + (this.plan.finale ? 200 : 0);
    this.addCoins(bonus);
    const worldDone = !this.plan.remix && this.plan.local === STAGES_PER_WORLD;
    this.o.onEvent({ k: "clear", stats: { stage: this.stage, gold: this.plan.gold, diamonds: this.plan.diamonds, coins: this.coins - this.coinsAtStart, time: this.stageTime, blocks: this.blocksBroken, guards: this.guardsBeaten, bonus, worldDone } });
  }
  private slow(scale: number, secs: number) { this.slowTarget = scale; this.slowT = secs; }

  /** intro → play; chest → clear → travel → the next site; down → back at camp */
  private flow() {
    const t = this.modeT;
    if (this.mode === "intro" && t > 4.6) {
      this.mode = "play"; this.modeT = 0;
      this.o.onEvent({ k: "go" }); sfx("go");
      if (this.plan.mods.length) this.o.onEvent({ k: "hint", text: this.plan.mods.map((m) => MOD_LABEL[m]).join(" · ") });
    }
    if (this.mode === "chest" && t > 3.4) this.win();
    if (this.mode === "clear" && t > 3.6) { this.mode = "travel"; this.modeT = 0; sfx("whoosh"); }
    if (this.mode === "travel" && t > 1.1) this.load(this.stage + 1, "intro", [], true);
    if (this.mode === "down" && t > 2.2) {
      const sp = this.site.spawn, p = this.p;
      Object.assign(p, { x: sp.x, y: this.site.vox.top(sp.x, sp.z) + 0.01, z: sp.z, vx: 0, vy: 0, vz: 0, hp: p.maxHp, dead: false, inv: 0 });
      this.powers.set("shield", 4);
      for (const g of this.guards) g.aggro = false;
      this.mode = "play"; this.modeT = 0;
      this.camYaw = 0;
    }
  }
  private hint(text: string) {
    if (!text || this.modeT - this.hintT < 4) return;
    this.hintT = this.modeT;
    this.o.onEvent({ k: "hint", text });
  }

  // ------------------------------------------------------------------ the camera
  private placeCameraNow() { this.cameraPose(this.camPos, this.camLook); this.view.camera.position.copy(this.camPos); this.view.camera.lookAt(this.camLook); }
  private cameraPose(pos: THREE.Vector3, look: THREE.Vector3) {
    const p = this.p, yaw = this.camYaw, pitch = this.camPitch;
    const { w, h } = this.view.size;
    const portrait = h > w;
    const dist = portrait ? 4.8 : 4.1, sh = portrait ? 0.5 : 0.85;
    const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const px = p.x + rx * sh, py = p.y + 1.55 + p.stepY, pz = p.z + rz * sh;
    let d = dist;
    const bx = -dx, by = -dy + 0.12, bz = -dz, bl = Math.hypot(bx, by, bz);
    if (this.site.vox.raycast(px, py, pz, bx / bl, by / bl, bz / bl, dist + 0.3, HIT)) d = Math.max(0.6, HIT.t - 0.35);
    this.camDist = d;
    pos.set(px - dx * d, py - dy * d + 0.12 * (d / dist) + 0.15, pz - dz * d);
    look.set(pos.x + dx, pos.y + dy, pos.z + dz);
  }
  /** art and checks: a fixed camera (position, then the point it looks at) */
  photoCam: [number, number, number, number, number, number] | null = null;
  private updateCamera(dt: number) {
    const cam = this.view.camera, A = this.site, t = this.modeT;
    if (this.photoCam) { const c = this.photoCam; cam.position.set(c[0], c[1], c[2]); cam.lookAt(c[3], c[4], c[5]); return; }
    const cx = A.center.x, cz = A.center.z, S = A.size;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    switch (this.mode) {
      case "attract": {
        const a = this.view.t * 0.045 + 0.6, r = S * 0.62;
        this.camPos.set(cx + Math.sin(a) * r, 30 + S * 0.16, cz + Math.cos(a) * r);
        this.camLook.set(cx, 14, cz);
        cam.position.lerp(this.camPos, Math.min(1, dt * 2));
        cam.lookAt(this.camLook);
        return;
      }
      case "intro": {
        // a long sweep over the site — across the zones toward the vault's landmark, then back down behind Dusty at camp
        const dur = 4.6, k = smooth(Math.min(1, t / dur));
        this.cameraPose(_v, _v2);
        const c = A.chest.mark;
        const a = lerp(Math.PI * 0.9, 0, k), r = lerp(S * 0.55, 8, k), hgt = lerp(26 + S * 0.25, 18, k);
        const ox = cx + Math.sin(a) * r, oz = lerp(c.z, A.spawn.z - 6, k) - Math.cos(a) * r * 0.5, oy = hgt;
        const lx = lerp(c.x, this.p.x, k), ly = lerp(c.y - 6, this.p.y + 1, k), lz = lerp(c.z, this.p.z + 4, k);
        const blend = smooth(clamp((k - 0.62) / 0.38, 0, 1));
        cam.position.set(lerp(ox, _v.x, blend), lerp(oy, _v.y, blend), lerp(oz, _v.z, blend));
        this.camLook.set(lerp(lx, _v2.x, blend), lerp(ly, _v2.y, blend), lerp(lz, _v2.z, blend));
        cam.lookAt(this.camLook);
        this.camPos.copy(cam.position);
        return;
      }
      case "chest": {
        // an orbit around the bursting chest, rising
        const a = t * 0.8 + this.camYaw + Math.PI, r = 6.5 - Math.min(2, t);
        _v.set(this.focus.x + Math.sin(a) * r, this.focus.y + 2.2 + t * 0.6, this.focus.z + Math.cos(a) * r);
        cam.position.lerp(_v, Math.min(1, dt * 3));
        cam.lookAt(this.focus);
        return;
      }
      case "clear": {
        const a = this.camYaw + 0.45 + t * 0.55;
        _v.set(this.p.x + Math.sin(a) * 3.8, this.p.y + 1.6, this.p.z + Math.cos(a) * 3.8);
        cam.position.lerp(_v, Math.min(1, dt * 4));
        _v2.set(this.p.x, this.p.y + 1.25, this.p.z);
        cam.lookAt(_v2);
        return;
      }
      case "travel": {
        _v.set(cam.position.x, cam.position.y + dt * (14 + t * 40), cam.position.z);
        cam.position.copy(_v);
        _v2.set(this.p.x, this.p.y, this.p.z);
        cam.lookAt(_v2);
        return;
      }
      case "down": {
        _v.set(this.p.x + Math.sin(this.camYaw + Math.PI) * 6, this.p.y + 4 + t * 2, this.p.z + Math.cos(this.camYaw + Math.PI) * 6);
        cam.position.lerp(_v, Math.min(1, dt * 2));
        _v2.set(this.p.x, this.p.y + 0.5, this.p.z);
        cam.lookAt(_v2);
        return;
      }
      default: {
        this.cameraPose(this.camPos, this.camLook);
        // the Warden's entrance: a quick look at it
        if (this.warden && this.warden.alive && this.wardenWoke && t < 99) { /* the normal view follows; the HUD shows the bar */ }
        cam.position.copy(this.camPos);
        if (this.shake > 0) { const s = this.shake * this.shake * 0.25; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s; }
        cam.lookAt(this.camLook);
      }
    }
  }

  // ------------------------------------------------------------------ drawing actors
  private drawActors() {
    const v = this.view;
    for (const b of this.batches.values()) b.begin();
    v.beginShadows();
    const t = v.t;
    if (this.hero) {
      this.hero.begin();
      const p = this.p, hp = this.heroPose;
      // a wall right behind pulls the camera in close: then the hunter steps out of the picture (the view stays clear),
      // and back in once there's room (a gap between the two distances, so it doesn't flicker)
      const near = this.mode === "play" && !this.photoCam;
      if (!near || this.camDist > 2.1) this.heroHidden = false;
      else if (this.camDist < 1.7) this.heroHidden = true;
      if (!p.dead) {
        hp.x = p.x; hp.y = p.y; hp.z = p.z; hp.yaw = p.yaw; hp.scale = 1; hp.bob = 0; hp.squash = 1;
        const cheer = this.mode === "clear" ? 1 : 0;
        const gun = this.tool !== "hammer";
        const aim = (this.mode === "play" || this.mode === "intro") && gun ? this.camPitch + p.recoil * 0.25 : this.mode === "attract" ? -0.3 : null;
        poseHuman(hp, "hero", p.walk, p.walkAmt, cheer ? null : aim, gun ? 0 : p.swing, cheer, t);
        showTool(hp, this.tool);
        const f = p.hurt > 0 ? 1 + p.hurt * 4 : 1;
        hp.r = f * (p.hurt > 0 ? 1.4 : 1); hp.g = f * (p.hurt > 0 ? 0.6 : 1); hp.b = f * (p.hurt > 0 ? 0.6 : 1);
        if (this.powers.has("shield")) { const s = 1.2 + Math.sin(t * 12) * 0.2; hp.r *= 0.8; hp.g *= s; hp.b *= s * 1.2; }
        if (this.powers.has("mega")) { const s = 1.1 + Math.sin(t * 10) * 0.15; hp.r *= s * 1.1; hp.g *= s; }
        if (!this.heroHidden) this.hero.push(hp);
        v.shadow(p.x, this.site.vox.floorBelow(p.x, p.y + 0.5, p.z), p.z, 0.45);
      }
      this.hero.end();
    }
    for (const e of this.guards) {
      if (!e.alive) continue;
      const b = this.batches.get(e.rig); if (!b) continue;
      const P = e.pose;
      const rise = smooth(e.rise);
      P.x = e.x; P.y = e.y - (1 - rise) * e.h; P.z = e.z; P.yaw = e.yaw; P.scale = e.scale * (0.4 + 0.6 * rise); P.bob = 0; P.squash = 1;
      if (e.kind === "bat") poseBat(P, e.t);
      else if (e.kind === "scarab") poseScarab(P, e.walk, e.walkAmt);
      else if (e.kind === "mimic") poseMimic(P, e.onGround ? 0 : clamp(0.5 - e.vy / 20, 0, 1), e.atk > 0 ? Math.sin(e.atk * Math.PI) : 0, e.awake, t);
      else if (e.kind === "crab") poseCrab(P, e.walk, e.walkAmt, e.atk > 0 ? Math.sin(e.atk * Math.PI) : 0, t);
      else poseHuman(P, e.rig, e.walk, e.walkAmt, null, e.atk, 0, t);
      const fl = e.flash > 0 ? 3.2 : 1;
      P.r = fl; P.g = fl; P.b = fl;
      b.push(P);
      if (e.kind !== "bat") v.shadow(e.x, e.y, e.z, e.r * 1.2 * rise);
      else v.shadow(e.x, this.site.vox.floorBelow(e.x, e.y, e.z), e.z, 0.3);
    }
    for (const b of this.batches.values()) b.end();
    // live bombs: a fizzing spark on top (the bomb itself is drawn as a dynamite pickup sprite)
    for (const bo of this.bombsLive) if (Math.random() < 0.3) v.sparks.spawn(bo.x, bo.y + 0.3, bo.z, 0, 0.8, 0, 0.08, 1, 0.5, 0.2, 0.25, 1, 0);
    v.endShadows();
    if (this.mode === "play" || this.mode === "attract") {
      for (const u of this.site.urns) if (u.alive && Math.random() < 0.25 && Math.abs(u.x - this.p.x) < 30 && Math.abs(u.z - this.p.z) < 30) v.sparks.spawn(u.x + 0.5 + (Math.random() - 0.5), u.y + 1 + Math.random(), u.z + 0.5 + (Math.random() - 0.5), 0, 0.7, 0, 0.08, 0.75, 0.4, 1, 0.8, 0.5, -0.3);
    }
    // live bombs are drawn as spinning dynamite sticks
    let n = 0;
    for (const bo of this.bombsLive) { if (n >= this.bombDraw.length) break; const d = this.bombDraw[n++]; d.x = bo.x; d.y = bo.y - 0.15; d.z = bo.z; d.t = bo.spin; d.alive = true; }
    for (let i = n; i < this.bombDraw.length; i++) this.bombDraw[i].alive = false;
  }
  private bombDraw = Array.from({ length: 10 }, () => ({ kind: "dynamite" as PickupKind, x: 0, y: 0, z: 0, t: 0, alive: false }));

  // ------------------------------------------------------------------ the overlay: crosshair, markers, radar
  private drawOverlay(dt: number) {
    const c = this.ovx, W = this.ov.width, H = this.ov.height;
    c.clearRect(0, 0, W, H);
    this.hitMark -= dt; this.dmgT -= dt; this.revealT -= dt;
    if (this.mode !== "play") return;
    const p = this.p;
    const hpLow = p.hp / p.maxHp < 0.3 ? 0.25 + Math.sin(this.view.t * 5) * 0.1 : 0;
    const red = Math.max(hpLow, p.hurt > 0 ? p.hurt * 1.6 : 0);
    if (red > 0 && this.vignette) { c.globalAlpha = Math.min(1, red); c.drawImage(this.vignette, 0, 0); c.globalAlpha = 1; }
    const cx = W / 2, cy = H / 2;
    if (this.dmgT > 0) {
      const a = this.dmgDir - this.camYaw;
      c.save(); c.translate(cx, cy); c.rotate(-a + Math.PI);
      c.globalAlpha = Math.min(1, this.dmgT * 1.5);
      c.fillStyle = "#FF3B4E";
      c.beginPath(); c.moveTo(-18, -78); c.lineTo(18, -78); c.lineTo(0, -98); c.closePath(); c.fill();
      c.restore(); c.globalAlpha = 1;
    }
    // scan pings: every treasure the pulse found, shown through the walls (with its distance)
    const proj = (x: number, y: number, z: number) => { _v.set(x, y, z).project(this.view.camera); return { sx: (_v.x * 0.5 + 0.5) * W, sy: (-_v.y * 0.5 + 0.5) * H, behind: _v.z > 1 }; };
    const T = this.site.treasures;
    c.textAlign = "center";
    for (let i = 0; i < T.length; i++) {
      const left = this.pings[i];
      if (left <= 0 || T[i].found) continue;
      const t = T[i], q = proj(t.x + 0.5, t.y + 0.5, t.z + 0.5);
      if (q.behind) continue;
      const a = Math.min(1, left * 1.5);
      const col = t.kind === "diamond" ? "#7CF5FF" : t.kind === "map" ? "#F2DFA8" : "#FFD23F";
      const pulse = 1 + Math.sin(this.view.t * 8 + i) * 0.15;
      c.globalAlpha = a;
      c.fillStyle = col; c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 2.5;
      const s = 7 * pulse;
      c.beginPath(); c.moveTo(q.sx, q.sy - s); c.lineTo(q.sx + s, q.sy); c.lineTo(q.sx, q.sy + s); c.lineTo(q.sx - s, q.sy); c.closePath(); c.stroke(); c.fill();
      const d = Math.round(Math.hypot(t.x + 0.5 - p.x, t.y - p.y, t.z + 0.5 - p.z));
      c.font = "800 10px system-ui, sans-serif"; c.lineWidth = 3; c.strokeText(`${d} m`, q.sx, q.sy + 18); c.fillStyle = "#fff"; c.fillText(`${d} m`, q.sx, q.sy + 18);
      c.globalAlpha = 1;
    }
    // the chest: a marker once all three map pieces are found (or everything else is)
    const st = this.chestState(), L = this.left();
    if (st === "exact" || L.g + L.d === 0) {
      const ch = this.site.chest, q = proj(ch.x + 1.5, ch.y + 2.5, ch.z + 1.5);
      if (!q.behind) {
        const m = 30, sx = clamp(q.sx, m, W - m), sy = clamp(q.sy, m + 80, H - m - 120);
        c.fillStyle = "#FFD23F"; c.strokeStyle = "rgba(0,0,0,.6)"; c.lineWidth = 3;
        c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 6 : 13; c.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } c.closePath(); c.stroke(); c.fill();
        const d = Math.round(Math.hypot(ch.x + 1.5 - p.x, ch.z + 1.5 - p.z));
        c.font = "800 11px system-ui, sans-serif"; c.strokeText(`Grand Chest ${d} m`, sx, sy + 26); c.fillStyle = "#fff"; c.fillText(`Grand Chest ${d} m`, sx, sy + 26);
      }
    }
    // guardians off screen: small arrows at the edge
    let n = 0;
    for (const e of this.guards) {
      if (!e.alive || e.rise < 1 || !e.aggro || n > 8) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > 24) continue;
      _v.set(e.x, e.y + e.h, e.z).project(this.view.camera);
      if (_v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1) continue;
      n++;
      const a = Math.atan2(e.x - p.x, e.z - p.z) - this.camYaw, r = Math.min(W, H) * 0.36;
      c.save(); c.translate(cx - Math.sin(a) * r, cy - Math.cos(a) * r); c.rotate(-a);
      c.globalAlpha = clamp(1.2 - d / 24, 0.3, 0.9);
      c.fillStyle = e.kind === "warden" ? "#FF5CE1" : "#FF6B5A";
      c.beginPath(); c.moveTo(0, -10); c.lineTo(7, 4); c.lineTo(-7, 4); c.closePath(); c.fill();
      c.restore(); c.globalAlpha = 1;
    }
    this.drawRadar(c, W, H);
    // the crosshair (a hammer icon look for the hammer: a dot in a ring)
    const col = this.aimOn ? "#FF4F6A" : "#ffffff";
    c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 4; c.lineCap = "round";
    const seg = (x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
    if (this.tool === "hammer") {
      for (const pass of [0, 1]) { if (pass) { c.strokeStyle = col; c.lineWidth = 2; } c.beginPath(); c.arc(cx, cy, 9, 0, Math.PI * 2); c.stroke(); }
    } else {
      const spread = this.tool === "shotgun" ? 16 : 7 + (this.useCd > -0.15 && (this.using || this.aimOn) ? 4 : 0);
      for (const pass of [0, 1]) {
        if (pass) { c.strokeStyle = col; c.lineWidth = 2; }
        seg(cx - spread - 7, cy, cx - spread, cy); seg(cx + spread, cy, cx + spread + 7, cy); seg(cx, cy - spread - 7, cx, cy - spread); seg(cx, cy + spread, cx, cy + spread + 7);
      }
    }
    c.fillStyle = col; c.fillRect(cx - 1.5, cy - 1.5, 3, 3);
    if (this.hitMark > 0) {
      c.strokeStyle = "#ffffff"; c.lineWidth = 2.5;
      seg(cx - 13, cy - 13, cx - 6, cy - 6); seg(cx + 13, cy - 13, cx + 6, cy - 6); seg(cx - 13, cy + 13, cx - 6, cy + 6); seg(cx + 13, cy + 13, cx + 6, cy + 6);
    }
    if (!this.touch && !this.pointerLocked) {
      c.font = "800 13px system-ui, sans-serif"; c.fillStyle = "rgba(255,255,255,.85)";
      c.fillText("Click to aim with the mouse", cx, cy + 46);
    }
  }
  /** the radar: guardians, scan pings, the chest (as the map allows), camp; north is where you look */
  private drawRadar(c: CanvasRenderingContext2D, W: number, H: number) {
    const portrait = H > W;
    const R = portrait ? 46 : 54, cx = W - R - 12, cy = portrait ? 150 + R : 118 + R, range = 30;
    const p = this.p, yaw = this.camYaw;
    c.save();
    c.globalAlpha = 0.9;
    c.fillStyle = "rgba(10,16,34,.62)"; c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, cy, R * 0.5, 0, Math.PI * 2); c.stroke();
    // the scanner's pulse
    if (this.scanWave >= 0) { c.strokeStyle = `rgba(255,214,63,${1 - this.scanWave})`; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R * Math.min(1, this.scanWave / 0.7) * (this.plan.scan.radius / range), 0, Math.PI * 2); c.stroke(); }
    const at = (x: number, z: number) => {
      const dx = x - p.x, dz = z - p.z;
      const a = Math.atan2(dx, dz) - yaw, d = Math.min(Math.hypot(dx, dz) / range, 1);
      return [cx - Math.sin(a) * d * R, cy - Math.cos(a) * d * R, d] as const;
    };
    c.beginPath(); c.arc(cx, cy, R - 1, 0, Math.PI * 2); c.clip();
    // the chest's zone / area as the map pieces reveal it
    const st = this.chestState(), ch = this.site.chest;
    if (st === "zone" || st === "near") {
      const Z = this.site.zones[ch.zone];
      const ccx = st === "near" ? ch.x + 1.5 + Math.sin(this.plan.seed) * 4 : Z.cx, ccz = st === "near" ? ch.z + 1.5 + Math.cos(this.plan.seed) * 4 : Z.cz;
      const rr = st === "near" ? 10 : Math.max(Z.x1 - Z.x0, Z.z1 - Z.z0) * 0.5;
      const [x, y] = at(ccx, ccz);
      c.fillStyle = "rgba(255,210,63,.22)"; c.beginPath(); c.arc(x, y, (rr / range) * R, 0, Math.PI * 2); c.fill();
    }
    const dot = (x: number, z: number, col: string, r: number, edge = false) => { const [sx, sy, d] = at(x, z); if (d >= 1 && !edge) return; c.fillStyle = col; c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill(); };
    this.site.treasures.forEach((t, i) => { if (!t.found && this.pings[i] > 0) dot(t.x + 0.5, t.z + 0.5, t.kind === "diamond" ? "#7CF5FF" : t.kind === "map" ? "#F2DFA8" : "#FFD23F", 3); });
    for (const g of this.guards) if (g.alive && g.rise >= 1) dot(g.x, g.z, g.kind === "warden" ? "#FF5CE1" : g.aggro ? "#FF4F6A" : "rgba(255,120,110,.6)", g.kind === "warden" ? 5 : 2.5);
    for (const u of this.site.urns) if (u.alive) dot(u.x + 0.5, u.z + 0.5, "#B66BFF", 2.5);
    if (st === "exact") dot(ch.x + 1.5, ch.z + 1.5, "#FFD23F", 5, true);
    dot(this.site.supply.x + 1, this.site.supply.z, "#3EE08F", 3.5, true);
    c.restore();
    // you: an arrow in the middle
    c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(cx, cy - 7); c.lineTo(cx + 5, cy + 5); c.lineTo(cx, cy + 2); c.lineTo(cx - 5, cy + 5); c.closePath(); c.fill();
  }

  // ------------------------------------------------------------------ HUD
  private emitHud() {
    const pl = this.plan, p = this.p, L = this.left();
    let gold = 0, dia = 0;
    for (const t of this.site.treasures) if (t.found) { if (t.kind === "gold") gold++; else if (t.kind === "diamond") dia++; }
    const zi = this.zoneNow, zl = zi >= 0 ? this.zoneLeft(zi) : { g: 0, d: 0 };
    const ch = this.site.chest;
    const w = this.world;
    this.o.onHud({
      stage: this.stage, title: pl.title, subtitle: pl.subtitle, world: pl.blend ? `${w.name} × ${WORLDS.find((x) => x.id === pl.blend)!.name}` : w.name, accent: w.accent, remix: pl.remix, mods: pl.mods.map((m) => MOD_LABEL[m]),
      zone: zi >= 0 ? this.site.zones[zi].name : "Dig camp", zoneGold: zl.g, zoneDiamonds: zl.d,
      gold, goldTotal: pl.gold, diamonds: dia, diamondsTotal: pl.diamonds, maps: this.mapsFound(), mapsTotal: pl.maps,
      chest: this.chestState(), chestZone: this.site.zones[ch.zone].name, chestDist: this.chestState() === "exact" || L.g + L.d === 0 ? Math.round(Math.hypot(ch.x + 1.5 - p.x, ch.z + 1.5 - p.z)) : null,
      hp: Math.max(0, p.hp), maxHp: p.maxHp, coins: this.coins,
      tool: this.tool, tools: this.toolsNow(), ammo: this.ammo, bombs: this.bombs, bomb: this.bomb,
      scan: this.powers.has("sense") ? 1 : this.scanCharge, signal: this.signal,
      powers: [...this.powers].map(([id, left]) => ({ id, left, secs: POWERS[id].secs })),
      warden: this.warden && this.warden.alive ? { name: pl.wardenName, hp: this.warden.hp / this.warden.maxHp } : null,
      interact: this.interactable(),
      mode: this.mode, finale: pl.finale,
    });
  }

  dispose() {
    this.stop();
    if (this.foundDirty) this.o.onFound(this.stage, this.foundList());
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("keyup", this.onKeyUp, true);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("mouseup", this.onMouseUp);
    document.removeEventListener("mousemove", this.onMouseMove);
    this.view.renderer.domElement.removeEventListener("mousedown", this.onMouseDown);
    this.view.renderer.domElement.removeEventListener("contextmenu", this.onContext);
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
    this.hero?.dispose(); this.hero = null;
    this.cursor.geometry.dispose(); this.cursorMat.dispose();
    this.view.dispose();
    this.ov.remove();
    const w = window as unknown as { __trove?: Game };
    if (w.__trove === this) delete w.__trove;
  }
}

/** ray vs box: the distance along the ray where it enters the box, or -1 */
function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let tmin = 0, tmax = 1e9;
  const slab = (o: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-8) return o >= lo && o <= hi;
    let t1 = (lo - o) / d, t2 = (hi - o) / d;
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };
  if (!slab(ox, dx, x0, x1) || !slab(oy, dy, y0, y1) || !slab(oz, dz, z0, z1)) return -1;
  return tmin;
}
