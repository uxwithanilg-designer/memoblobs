// Moonblade Ninja — the game. A 2D pixel world drawn into a small buffer (240 pixels tall, as wide as the screen's shape)
// and scaled up crisp: the sky, four parallax layers with mist between them, the ground in cached chunks, the clan and
// its yokai, the boss, the ninja with a live scarf, projectiles, sparks and smoke, then the land's darkness and every
// lantern, blade and fireball lit on top, a foreground passing in front, weather, a vignette — and a cinematic camera
// that leads the ninja, sweeps over the land when a stage starts, swings to each boss, slows time for the last blow,
// letterboxes the big moments and shakes on the heavy ones.
//
// The ninja runs, jumps and double-jumps, slides down and kicks off walls, dashes, grabs swing hooks, cuts a three-hit
// combo on the ground, an air cut, a down-stab that bounces off foes, cuts arrows back at the archer, throws shuriken
// that find the nearest foe, and fills a moon gauge for one big move. Each stage is one long run of sections with a
// checkpoint shrine each and a target to meet; then the Moon Gate opens, the next stage starts by itself, and the
// journey goes on for ever. Progress is saved at every shrine.
import { backdrop, paintSky, LW, LH, type Backdrop } from "./bg";
import { bake, NINJA, type Fig } from "./rig";
import { FOES, Foe, updateFoe, clearFigs } from "./foes";
import { Boss, type BossHost } from "./boss";
import { buildLevel, T, ROWS, SOLID, ONEWAY, SPIKE, CRUMBLE, LIQUID, EMPTY, type Level, type Thing, type ArenaDef } from "./level";
import { stagePlan, MISSION_LABEL, type StagePlan, type Mission } from "./stages";
import { TileArt, CH } from "./tiles";
import { buildSprites, smears, glow, type Sprites, type Spr } from "./sprites";
import { heroOf, type Hero, type Levels } from "./gear";
import type { Sheet } from "./pix";
import type { FoeId } from "./worlds";
import { sfx, sfxAt, ear, Ambience } from "./sound";
import { canvas, ctx2d, clamp, damp, lerp, mix, rgba, easeInOut, TAU } from "./util";

export const BASE_VH = 240;
export type Mode = "attract" | "intro" | "play" | "down" | "clear";
export interface Hud {
  hp: number; maxHp: number; stars: number; maxStars: number; energy: number; coins: number; stage: number; sec: number; secs: number;
  mission: Mission; label: string; count: number; target: number; boss: { name: string; title: string; hp: number } | null; skillReady: boolean; done: boolean; combo: number;
}
export type GameEvent =
  | { k: "intro"; n: number; title: string; world: string; brief: string; mission: Mission; target: number; resume: boolean; next: boolean; variant: number; mods: string[] }
  | { k: "go" } | { k: "checkpoint"; sec: number; of: number } | { k: "progress"; count: number; target: number; label: string }
  | { k: "done"; text: string } | { k: "sealed"; text: string } | { k: "boss"; name: string; title: string } | { k: "bossDown"; name: string }
  | { k: "clear"; n: number; title: string; kills: number; coins: number; rescued: number; boss: boolean; secs: number }
  | { k: "down" } | { k: "respawn" } | { k: "toast"; text: string; color: string } | { k: "banner"; big: string; sub: string; color: string }
  | { k: "save"; stage: number; sec: number; count: number; done: number[]; general: number; coins: number } | { k: "ready" } | { k: "skill"; name: string } | { k: "alarm" };
export interface GameOpts { hero: string; levels: Levels; coins: number; cine: boolean; shake: boolean; touch: boolean; onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void }

interface Proj { on: boolean; kind: string; x: number; y: number; vx: number; vy: number; t: number; life: number; dmg: number; mine: boolean; spin: number; hit: number; grav: number; pierce: boolean; freeze: boolean }
interface Part { on: boolean; x: number; y: number; vx: number; vy: number; t: number; life: number; size: number; c: string; add: boolean; grav: number; drag: number; shape: number }
interface Ghost { on: boolean; sheet: Sheet | null; f: number; x: number; y: number; face: number; t: number }

const GRAV = 900, MAX_FALL = 430, COYOTE = 0.1, BUFFER = 0.13;
const KEYS = ["jump", "attack", "throw", "dash", "skill"] as const;
export type Action = (typeof KEYS)[number];

export class Game {
  // display
  private cv: HTMLCanvasElement; private out: CanvasRenderingContext2D;
  private buf: HTMLCanvasElement; private B: CanvasRenderingContext2D;
  VW = 427; VH = BASE_VH; private vig: HTMLCanvasElement | null = null; private fogBand: HTMLCanvasElement | null = null;
  // world
  plan!: StagePlan; level!: Level; private tiles!: TileArt; private bg!: Backdrop; private sky!: HTMLCanvasElement;
  private spr!: Sprites; private smear!: Record<string, Spr[]>; private fig!: Fig; hero!: Hero;
  foes: Foe[] = []; boss: Boss | null = null;
  private proj: Proj[] = []; private parts: Part[] = []; private ghosts: Ghost[] = []; private weather: Part[] = [];
  private crumbles = new Map<number, number>();
  // the ninja
  x = 0; y = 0; vx = 0; vy = 0; face = 1; ground = false; private wallDir = 0; private wallT = 0; private coyote = 0; private buffer = 0;
  private jumps = 1; private airDash = 1; private dashT = 0; private dashCd = 0; private atkT = 0; private atkKind = ""; private combo = 0; private comboT = 0; private slashId = 1; private struck = false;
  private throwCd = 0; private hurtT = 0; inv = 0; hp = 5; maxHp = 5; stars = 10; maxStars = 10; private starRegen = 0; energy = 0; private skillT = 0; private skillKind = "";
  private anim = "idle"; private at = 0; private flipT = 0; private lockT = 0; private land = 0; private swing: Thing | null = null; private swingA = 0; private swingW = 0; private swingL = 0;
  private scarf: { x: number; y: number; px: number; py: number }[] = [];
  private safeX = 0; private safeY = 0; private fallT = 0; private onMover: Thing | null = null; private cloneT = 0; private whirlT = 0; private infernoT = 0; private push = 0;
  // input
  private moveX = 0; private down = false; private held: Record<Action, boolean> = { jump: false, attack: false, throw: false, dash: false, skill: false };
  private pressed: Record<Action, boolean> = { jump: false, attack: false, throw: false, dash: false, skill: false };
  // camera
  private camX = 0; private camY = 0; private zoom = 1; private zoomTo = 1; private shakeK = 0; private bars = 0; private barsTo = 0; private lead = 0; private camRef = 0;
  private cine: { t: number; dur: number; kind: string; x: number; y: number; z: number } | null = null;
  private slow = 1; private slowT = 0; private hold = 0; private flashW = 0; private flashR = 0; private lightning = 0; private nextBolt = 6;
  // flow
  mode: Mode = "attract"; private modeT = 0; private raf = 0; private last = 0; private running = false; private time = 0;
  sec = 0; count = 0; private done = new Set<number>(); private general = 0; private kills = 0; private rescued = 0; private coinsStage = 0; coins = 0;
  private arena: ArenaDef | null = null; private arenaWave = 0; private arenasDone = new Set<number>(); private warden = false; private wallX = -1e9; private sealedT = 0; private gateOpen = false; private clearT = 0;
  private hudT = 0; private amb = new Ambience(); bot = false; immortal = false; private botT = 0; private botJumpHold = 0;
  private levels: Levels; private opts: GameOpts; private host: BossHost;
  constructor(private el: HTMLElement, opts: GameOpts) {
    this.opts = opts; this.levels = opts.levels; this.coins = opts.coins;
    this.cv = document.createElement("canvas");
    this.cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;image-rendering:pixelated;display:block;touch-action:none";
    el.appendChild(this.cv);
    this.out = ctx2d(this.cv);
    this.buf = canvas(427, BASE_VH); this.B = ctx2d(this.buf);
    this.spr = buildSprites();
    for (let i = 0; i < 90; i++) this.proj.push({ on: false, kind: "", x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0, dmg: 0, mine: false, spin: 0, hit: 0, grav: 0, pierce: false, freeze: false });
    for (let i = 0; i < 700; i++) this.parts.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0, size: 1, c: "#fff", add: false, grav: 0, drag: 0, shape: 0 });
    for (let i = 0; i < 14; i++) this.ghosts.push({ on: false, sheet: null, f: 0, x: 0, y: 0, face: 1, t: 0 });
    for (let i = 0; i < 110; i++) this.weather.push({ on: true, x: Math.random() * 600, y: Math.random() * this.VH, vx: 0, vy: 0, t: Math.random() * 10, life: 0, size: 1, c: "#fff", add: false, grav: 0, drag: Math.random(), shape: 0 });
    for (let i = 0; i < 9; i++) this.scarf.push({ x: 0, y: 0, px: 0, py: 0 });
    this.setHero(opts.hero);
    this.host = this.makeHost();
    (window as unknown as { __moon: Game }).__moon = this;
  }

  // ---------------------------------------------------------------- setup
  setHero(id: string) { this.hero = heroOf(id); this.fig = bake(this.hero.look, NINJA); this.smear = smears(this.hero.look.blade ?? "#dff4ff"); this.applyStats(); }
  setLevels(l: Levels) { this.levels = l; this.applyStats(); }
  setCoins(n: number) { this.coins = n; }
  setCine(on: boolean) { this.opts.cine = on; }
  setShake(on: boolean) { this.opts.shake = on; }
  private applyStats() {
    this.maxHp = 5 + this.levels.hp + this.hero.hp; this.maxStars = 10 + this.levels.pouch * 3 + this.hero.stars;
    this.hp = Math.min(this.hp, this.maxHp) || this.maxHp; this.stars = Math.min(this.stars, this.maxStars);
  }
  resize(w: number, h: number) {
    const dpr = 1;
    const aspect = w / Math.max(1, h);
    let VW: number, VHn: number;
    if (aspect >= 1.06) { VHn = BASE_VH; VW = clamp(Math.round((BASE_VH * aspect) / 2) * 2, 256, 560); }
    else { VW = 256; VHn = clamp(Math.round(VW / aspect / 2) * 2, BASE_VH, ROWS * T); }
    if (VW !== this.VW || VHn !== this.VH || !this.vig) {
      this.VW = VW; this.VH = VHn; this.buf.width = VW; this.buf.height = VHn; this.B = ctx2d(this.buf);
      this.vig = vignette(VW, this.VH);
      if (this.plan) { this.sky = paintSky(this.plan.world, VW, this.VH, variantTint(this.plan.variant)); this.fogBand = fogBand(VW, this.plan.world.fog); }
    }
    this.cv.width = VW * dpr; this.cv.height = this.VH * dpr; this.out = ctx2d(this.cv);
    // keep the picture's shape: bars on the sides of very wide screens, top and bottom on narrow ones
    const k = Math.min(w / VW, h / this.VH), cw = Math.round(VW * k), chh = Math.round(this.VH * k);
    const st = this.cv.style; st.width = `${cw}px`; st.height = `${chh}px`; st.left = `${Math.round((w - cw) / 2)}px`; st.top = `${Math.round((h - chh) / 2)}px`;
    ear.w = VW;
  }

  /** load a stage: attract (behind the menu), intro (a fresh start or a resumed checkpoint) */
  load(n: number, mode: "attract" | "intro", resume?: { sec: number; count: number; done: number[]; general: number } | null, next = false) {
    clearFigs();
    this.plan = stagePlan(n);
    this.level = buildLevel(this.plan);
    const w = this.plan.world;
    this.tiles = new TileArt(this.level, w);
    this.bg = backdrop(w, this.plan.seed, BASE_VH);
    this.sky = paintSky(w, this.VW, this.VH, variantTint(this.plan.variant));
    this.fogBand = fogBand(this.VW, w.fog);
    this.crumbles.clear(); this.bossWakeT = 0; this.nextT = 0; this.zoomBackT = 0;
    this.foes = this.level.spawns.map((s) => new Foe(s.kind, s.x, s.y, s.elite, s.role, s.sec, s.id, s.wave, s.arena, this.plan.d + (this.plan.mods.includes("bloodmoon") ? 0.4 : 0)));
    this.boss = null;
    for (const p of this.proj) p.on = false;
    for (const p of this.parts) p.on = false;
    this.done = new Set(resume?.done ?? []); this.count = resume?.count ?? 0; this.general = resume?.general ?? 0;
    this.sec = resume ? clamp(resume.sec, 0, this.level.sections.length - 1) : 0;
    this.kills = 0; this.rescued = 0; this.coinsStage = 0; this.arena = null; this.arenasDone.clear(); this.warden = false; this.gateOpen = this.isDone(); this.clearT = 0; this.finished = false; this.wkinds = this.plan.world.weather.concat(this.plan.variant === 3 ? ["rain"] : []); this.liqHi = mix(this.plan.world.liquidC, "#ffffff", 0.45);
    // things already taken before the checkpoint stay taken
    for (const t of this.level.things) {
      if (this.done.has(t.id)) { t.done = true; t.on = true; }
      if (t.kind === "shrine" && t.sec < this.sec) { t.on = true; }
      if ((t.kind === "coin" || t.kind === "pot") && t.sec < this.sec) t.done = true;
    }
    for (const f of this.foes) if (f.sec < this.sec && f.role !== "general") { f.st = "dead"; f.deadT = 9; }
    if (this.plan.mission === "hunt") this.foes.forEach((f) => { if (f.role === "general") { f.stage = this.general; f.hp = f.maxHp * (this.general === 0 ? 1 : this.general === 1 ? 0.66 : 0.33); } });
    const s = this.level.sections[this.sec];
    this.x = s.cpX + 24; this.y = s.cpY; this.vx = this.vy = 0; this.face = 1; this.safeX = this.x; this.safeY = this.y;
    this.hp = this.maxHp; this.stars = this.maxStars; this.energy = 0; this.inv = 0; this.hurtT = 0; this.dashT = 0; this.atkT = 0; this.swing = null; this.cloneT = this.whirlT = this.infernoT = 0;
    for (const p of this.scarf) { p.x = p.px = this.x; p.y = p.py = this.y - 20; }
    this.wallX = this.plan.mission === "escape" ? this.x - 260 : -1e9;
    const shrine = this.level.things.find((t) => t.kind === "shrine" && t.sec === this.sec); if (shrine) shrine.on = true;
    this.camX = this.x + 120; this.camY = this.y - 50; this.camRef = this.camY; this.zoom = this.zoomTo = 1; this.bars = this.barsTo = mode === "intro" ? 1 : 0; this.cine = null; this.slow = 1;
    this.amb.set(w.amb);
    this.mode = mode; this.modeT = 0; this.time = 0;
    for (const p of this.weather) this.resetWeather(p, true);
    if (mode === "intro") {
      if (this.opts.cine) this.cine = { t: 0, dur: 3.4, kind: "intro", x: this.x + 280, y: this.y - 70, z: 1 };
      this.opts.onEvent({ k: "intro", n: this.plan.n, title: this.plan.title, world: w.name, brief: this.plan.brief, mission: this.plan.mission, target: this.plan.target, resume: !!resume, next, variant: this.plan.variant, mods: this.plan.mods });
      sfx(next ? "nextStage" : "stageStart");
    }
    this.pushHud(true);
  }
  skipIntro() { if (this.mode === "intro") { this.cine = null; this.goPlay(); } }
  private goPlay() { this.mode = "play"; this.modeT = 0; this.barsTo = 0; this.zoomTo = 1; this.opts.onEvent({ k: "go" }); this.opts.onEvent({ k: "checkpoint", sec: this.sec, of: this.level.sections.length }); }
  private isDone() { const m = this.plan.mission; return m === "escape" ? true : m === "boss" || m === "hunt" ? this.count >= 1 : this.count >= this.plan.target; }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  dispose() { this.stop(); this.cv.remove(); this.tiles?.clearCache(); }
  private loop = (now: number) => {
    if (!this.running) return;
    // a frame's timestamp can be older than the moment the game (re)started when the browser stalls: never step backwards
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = Math.max(this.last, now);
    this.frame(dt);
    this.raf = requestAnimationFrame(this.loop);
  };
  /** one step of the world and a draw (also used by the tests and the clip recorder) */
  frame(dtReal: number) {
    this.modeT += dtReal;
    if (this.hold > 0) { this.hold -= dtReal; this.updateCamera(dtReal); this.draw(); return; }
    if (this.slowT > 0) { this.slowT -= dtReal; if (this.slowT <= 0) this.slow = 1; }
    const dt = dtReal * this.slow;
    this.time += dt;
    if (this.mode !== "attract") this.updateHero(dt); else this.attract(dt);
    this.updateWorld(dt);
    this.updateCine(dtReal);
    this.updateCamera(dtReal);
    this.timers(dtReal);
    for (const k of KEYS) this.pressed[k] = false;
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.12; this.pushHud(false); }
    if (this.mode !== "attract") this.amb.update(dt);
    this.draw();
  }

  // ---------------------------------------------------------------- input
  setMove(x: number) { this.moveX = clamp(x, -1, 1); }
  setDown(on: boolean) { this.down = on; }
  press(a: Action, on: boolean) { if (on && !this.held[a]) this.pressed[a] = true; this.held[a] = on; if (a === "jump" && on) this.buffer = BUFFER; }

  // ---------------------------------------------------------------- tiles
  tileAt(px: number, py: number) { const c = Math.floor(px / T), r = Math.floor(py / T), L = this.level; if (c < 0 || c >= L.cols) return SOLID; if (r < 0) return EMPTY; if (r >= ROWS) return EMPTY; return L.grid[r * L.cols + c]; }
  solidAt(px: number, py: number) { return this.tileAt(px, py) === SOLID; }
  private standAt(px: number, py: number) { const t = this.tileAt(px, py); return t === SOLID || t === ONEWAY || t === CRUMBLE; }
  private barrierAt(px: number) { if (!this.arena) return false; return Math.abs(px - this.arena.x0) < 6 || Math.abs(px - this.arena.x1) < 6; }

  // ---------------------------------------------------------------- the ninja
  private updateHero(dt: number) {
    const play = this.mode === "play";
    const inp = play && this.hurtT <= 0 && this.lockT <= 0 && !this.cine ? this.moveX : 0;
    if (this.bot && play) this.botThink(dt);
    this.at += dt; this.inv -= dt; this.hurtT -= dt; this.lockT -= dt; this.dashCd -= dt; this.throwCd -= dt; this.comboT -= dt; this.coyote -= dt; this.buffer -= dt; this.wallT -= dt; this.land -= dt;
    this.cloneT -= dt; this.whirlT -= dt; this.infernoT -= dt;
    if (this.mode === "down") { this.vy += GRAV * dt; this.y += this.vy * dt * 0.5; this.anim = "hurt"; if (this.modeT > 1.7) this.respawn(); return; }
    if (this.mode === "clear") { this.vx = 70; this.x += this.vx * dt; this.anim = this.clearT > 1.2 ? "win" : "run"; this.face = 1; this.clearT += dt; this.updateScarf(dt); return; }
    if (this.mode === "intro") { this.anim = this.modeT > 1.8 && this.modeT < 2.9 ? "win" : "idle"; this.updateScarf(dt); this.ground = true; return; }
    // stars come back slowly
    if (this.stars < this.maxStars) { this.starRegen += dt; if (this.starRegen > 2.6) { this.starRegen = 0; this.stars++; } }
    const H = this.hero, run = 118 * H.speed * (this.whirlT > 0 ? 1.15 : 1);
    // swinging on a hook
    if (this.swing) { this.updateSwing(dt, inp); this.updateScarf(dt); this.touchThings(); return; }
    // dash
    if (this.pressed.dash && this.dashCd <= 0 && (this.ground || this.airDash > 0) && play) {
      this.dashT = 0.17; this.dashCd = 0.55 * (1 - this.levels.dash * 0.12); if (!this.ground) this.airDash--;
      if (inp) this.face = inp > 0 ? 1 : -1;
      this.vx = this.face * 300; this.vy = 0; this.inv = Math.max(this.inv, 0.17); sfxAt("dash", this.x, this.y);
      this.puff(this.x - this.face * 6, this.y - 4, 5, "#d8d8e8");
    }
    if (this.dashT > 0) {
      this.dashT -= dt; this.vy = 0; this.vx = this.face * 300;
      if (this.ghostT(dt)) this.addGhost();
      if (this.dashT <= 0) this.vx = this.face * run;
    } else if (this.infernoT > 0) {
      this.vx = this.face * 360; this.vy = Math.min(this.vy, 0); if (this.ghostT(dt)) this.addGhost();
      this.fire(this.x - this.face * 8, this.y - 10, 3);
      this.hitArea(this.x - 16, this.y - 28, this.x + 16, this.y, 3 * this.dmg(), "inferno", 0);
    } else {
      // run
      const acc = this.ground ? 1500 : 950;
      const target = inp * run + this.push;
      if (inp !== 0) { this.vx += clamp(target - this.vx, -acc * dt, acc * dt); if (this.atkT <= 0 || !this.ground) this.face = inp > 0 ? 1 : -1; }
      else this.vx += clamp(this.push - this.vx, -1800 * dt, 1800 * dt);
      if (this.atkT > 0 && this.ground) this.vx *= this.atkKind === "slash3" ? 0.9 : 0.8;
      // gravity, wall slide
      this.vy = Math.min(MAX_FALL, this.vy + GRAV * dt * (this.vy < 0 && !this.held.jump ? 1.9 : 1));
      if (!this.ground && this.wallDir && this.vy > 0 && inp === this.wallDir) { this.vy = Math.min(this.vy, 72); if (Math.random() < dt * 14) this.puff(this.x + this.wallDir * 5, this.y - 12, 1, "#c8c8d8"); if (this.at % 0.3 < dt) sfxAt("wallslide", this.x, this.y, { gain: 0.6 }); }
      // jump: ground (with coyote time), wall, double, or grab a hook
      if (this.buffer > 0 && play) {
        const hook = !this.ground ? this.nearHook() : null;
        if (this.ground || this.coyote > 0) { this.vy = -318; this.ground = false; this.coyote = 0; this.buffer = 0; this.jumps = 1; sfxAt("jump", this.x, this.y); this.puff(this.x, this.y, 4, "#c8c8d8"); }
        else if (hook) { this.grab(hook); this.buffer = 0; }
        else if (this.wallDir || this.wallT > 0) { const d = this.wallDir || this.lastWall; this.vy = -300; this.vx = -d * 190; this.face = -d; this.lockT = 0.14; this.buffer = 0; this.jumps = 1; this.airDash = 1; sfxAt("walljump", this.x, this.y); this.puff(this.x + d * 5, this.y - 10, 5, "#d8d8e8"); }
        else if (this.jumps > 0) { this.vy = -288; this.jumps--; this.buffer = 0; this.flipT = 0.42; sfxAt("djump", this.x, this.y); this.ring(this.x, this.y - 4); }
      }
    }
    this.push *= Math.exp(-dt * 3);
    // attack, throw, skill
    if (play) this.combat(dt);
    // move and collide
    this.moveHero(dt);
    this.touchThings();
    this.hazards(dt);
    this.updateScarf(dt);
    this.animate();
  }
  private lastWall = 0;
  private ghostAcc = 0;
  private ghostT(dt: number) { this.ghostAcc += dt; if (this.ghostAcc > 0.035) { this.ghostAcc = 0; return true; } return false; }
  private moveHero(dt: number) {
    const hw = 5, hh = 24;
    // horizontal
    let nx = this.x + this.vx * dt;
    this.wallDir = 0;
    const sx = Math.sign(this.vx);
    if (sx) {
      const edge = nx + sx * hw;
      if (this.solidAt(edge, this.y - 2) || this.solidAt(edge, this.y - hh / 2) || this.solidAt(edge, this.y - hh + 2) || this.barrierAt(edge)) {
        nx = sx > 0 ? Math.floor(edge / T) * T - hw - 0.01 : Math.floor(edge / T) * T + T + hw + 0.01;
        if (this.barrierAt(edge)) nx = this.x;
        if (!this.ground && !this.barrierAt(edge)) { this.wallDir = sx; this.lastWall = sx; this.wallT = 0.1; this.airDash = 1; }
        this.vx = 0;
      }
    } else if (!this.ground) {
      const d = this.moveX > 0 ? 1 : this.moveX < 0 ? -1 : 0;
      if (d && (this.solidAt(this.x + d * (hw + 1), this.y - hh / 2) && this.solidAt(this.x + d * (hw + 1), this.y - hh + 4))) { this.wallDir = d; this.lastWall = d; this.wallT = 0.1; }
    }
    this.x = nx;
    // vertical
    const oy = this.y;
    let ny = this.y + this.vy * dt;
    const wasGround = this.ground;
    this.ground = false; this.onMover = null;
    if (this.vy >= 0) {
      const through = this.down && this.held.jump;
      for (let k = 0; k < 2; k++) {
        const fx = k ? this.x + hw - 1 : this.x - hw + 1;
        const t = this.tileAt(fx, ny), top = Math.floor(ny / T) * T;
        if (t === SOLID || ((t === ONEWAY || t === CRUMBLE) && oy <= top + 1 && !through)) { ny = top; this.vy = 0; this.ground = true; if (t === CRUMBLE) this.crumble(fx, ny); break; }
      }
      if (!this.ground) for (const m of this.level.things) {
        if (m.kind !== "mover" || Math.abs(m.x - this.x) > 30) continue;
        if (this.x > m.x - 26 && this.x < m.x + 26 && oy <= m.y + 1 && ny >= m.y) { ny = m.y; this.vy = 0; this.ground = true; this.onMover = m; break; }
      }
    } else {
      if (this.solidAt(this.x - hw + 1, ny - hh) || this.solidAt(this.x + hw - 1, ny - hh)) { ny = Math.floor((ny - hh) / T) * T + T + hh; this.vy = 0; }
    }
    this.y = ny;
    if (this.onMover) { this.x += this.onMover.vx * dt; this.y = this.onMover.y; }
    if (this.ground) {
      if (!wasGround) { this.land = 0.12; sfxAt("land", this.x, this.y); if (this.vy === 0) this.puff(this.x, this.y, 3, "#b8b8c8"); }
      this.coyote = COYOTE; this.jumps = 1; this.airDash = 1; this.flipT = 0;
      if (this.tileAt(this.x, this.y + 2) === SOLID && this.tileAt(this.x - 6, this.y + 2) === SOLID && this.tileAt(this.x + 6, this.y + 2) === SOLID && !this.onMover) { this.safeX = this.x; this.safeY = this.y; }
    }
    if (this.ground && Math.abs(this.vx) > 40 && this.at % 0.3 < dt) sfxAt("step", this.x, this.y);
    this.x = clamp(this.x, 8, this.level.cols * T - 8);
  }
  private crumble(px: number, py: number) {
    const c = Math.floor(px / T), r = Math.floor(py / T), i = r * this.level.cols + c;
    if (!this.crumbles.has(i)) { this.crumbles.set(i, 0.45); sfxAt("crumble", px, py, { gain: 0.6 }); }
  }
  private updateSwing(dt: number, inp: number) {
    const h = this.swing!;
    this.swingW += (-GRAV / this.swingL) * Math.sin(this.swingA) * dt + inp * 3.2 * dt;
    this.swingW *= 0.998;
    this.swingA += this.swingW * dt;
    this.x = h.x + Math.sin(this.swingA) * this.swingL; this.y = h.y + Math.cos(this.swingA) * this.swingL + 14;
    this.face = this.swingW > 0 ? 1 : -1; this.anim = "jump";
    if (this.pressed.jump || this.pressed.attack) {
      const sp = this.swingW * this.swingL;
      this.vx = Math.cos(this.swingA) * sp * 1.15; this.vy = -Math.sin(this.swingA) * sp - 220;
      this.swing = null; this.jumps = 1; this.airDash = 1; this.flipT = 0.4; sfxAt("swing", this.x, this.y);
    }
  }
  private nearHook() { for (const t of this.level.things) if (t.kind === "hook" && Math.abs(t.x - this.x) < 64 && this.y - t.y > 10 && this.y - t.y < 96) return t; return null; }
  private grab(h: Thing) { this.swing = h; this.swingL = Math.max(36, Math.hypot(this.x - h.x, this.y - 14 - h.y)); this.swingA = Math.atan2(this.x - h.x, this.y - 14 - h.y); this.swingW = this.vx / this.swingL; sfxAt("hook", h.x, h.y); }

  private dmg() { return this.hero.dmg * (1 + this.levels.blade * 0.15); }
  private combat(dt: number) {
    // slashes
    if (this.pressed.attack && (this.atkT <= 0.06)) {
      if (!this.ground && this.down) { this.atkKind = "dstab"; this.atkT = 0.34; }
      else if (!this.ground) { this.atkKind = "air"; this.atkT = 0.26; }
      else { this.combo = this.comboT > 0 ? (this.combo % 3) + 1 : 1; this.atkKind = "slash" + this.combo; this.atkT = this.combo === 3 ? 0.36 : 0.27; this.comboT = this.atkT + 0.28; if (this.combo === 3) this.vx = this.face * 170; else this.vx += this.face * 50; }
      this.slashId++; this.struck = false; this.at = 0;
      sfxAt(this.atkKind === "air" ? "airslash" : this.atkKind === "dstab" ? "dstab" : this.atkKind, this.x, this.y);
    }
    if (this.atkT > 0) {
      const el = (this.atkKind === "slash3" ? 0.36 : this.atkKind === "dstab" ? 0.34 : this.atkKind === "air" ? 0.26 : 0.27) - this.atkT;
      this.atkT -= dt;
      if (el > 0.06 && el < (this.atkKind === "dstab" ? 0.34 : 0.17)) {
        const f = this.face, r = this.hero.reach, x = this.x, y = this.y;
        const k = this.atkKind;
        if (k === "dstab") this.hitArea(x - 9, y - 6, x + 9, y + 12, 1.3 * this.dmg(), k, this.slashId);
        else if (k === "slash2") this.hitArea(x + f * 2, y - 44, x + f * (30 + r), y - 4, this.dmg(), k, this.slashId);
        else if (k === "slash3") this.hitArea(x + f * 2, y - 26, x + f * (44 + r), y - 8, 1.7 * this.dmg(), k, this.slashId);
        else this.hitArea(x + f * 2, y - 32, x + f * (32 + r), y - 2, this.dmg(), k, this.slashId);
        if (this.cloneT > 0) for (const s of [-1, 1]) { const cx = x - f * 18 * (s > 0 ? 1 : 2); this.hitArea(cx + f * 2, y - 32, cx + f * (32 + r), y - 2, 0.6 * this.dmg(), k, this.slashId + 100000 * (s + 2)); }
      }
    }
    // shuriken
    if (this.pressed.throw && this.throwCd <= 0 && this.stars > 0) {
      this.throwCd = 0.22; this.stars--; this.atkKind = "throw"; this.atkT = Math.max(this.atkT, 0.18); this.at = 0;
      const tgt = this.aim(260);
      const sx = this.x + this.face * 8, sy = this.y - 17;
      const a = tgt ? Math.atan2(tgt.y - tgt.h / 2 - sy, tgt.x - sx) : this.face > 0 ? 0 : Math.PI;
      const n = this.hero.id === "yuki" ? 2 : 1;
      for (let i = 0; i < n; i++) this.shoot(this.hero.id === "yuki" ? "kunai" : "shuriken", sx, sy, Math.cos(a + (i - (n - 1) / 2) * 0.12) * 390, Math.sin(a + (i - (n - 1) / 2) * 0.12) * 390, 0.75 * this.dmg(), true);
      sfxAt("throw", this.x, this.y);
    }
    // the big move
    if (this.pressed.skill && this.energy >= 1) this.useSkill();
    // whirlwind and clones
    if (this.whirlT > 0 && Math.floor(this.time * 6) !== Math.floor((this.time - dt) * 6)) { this.slashId++; this.hitArea(this.x - 36, this.y - 40, this.x + 36, this.y + 4, 1.6 * this.dmg(), "spin", this.slashId); }
  }
  private useSkill() {
    this.energy = 0;
    const s = this.hero.skill, x = this.x, y = this.y, f = this.face;
    this.atkKind = "skill"; this.atkT = 0.4; this.at = 0;
    this.opts.onEvent({ k: "skill", name: s });
    sfxAt(s, x, y); this.shake(0.4); this.flashW = 0.25;
    if (this.opts.cine) { this.slow = 0.35; this.slowT = 0.35; this.zoomTo = 1.18; this.zoomBackT = 0.45; }
    switch (s) {
      case "crescent": this.shoot("moonwave", x + f * 14, y - 16, f * 330, 0, 4 * this.dmg(), true, true); break;
      case "whirl": this.whirlT = 3; break;
      case "quake": this.wave(x + 16, y, 1, true); this.wave(x - 16, y, -1, true); this.slashId++; this.hitArea(x - 44, y - 40, x + 44, y + 4, 3 * this.dmg(), "quake", this.slashId); this.puff(x, y, 14, "#a89878"); break;
      case "inferno": this.infernoT = 0.5; this.inv = Math.max(this.inv, 0.55); break;
      case "frost": for (let i = -4; i <= 4; i++) { const a = (f > 0 ? 0 : Math.PI) + i * 0.13; this.shoot("icekunai", x + f * 8, y - 16, Math.cos(a) * 360, Math.sin(a) * 360, 2 * this.dmg(), true, false, true); } break;
      case "clone": this.cloneT = 8; this.puff(x - 18, y - 12, 8, "#5a3a8a"); this.puff(x - 36, y - 12, 8, "#5a3a8a"); break;
    }
  }
  /** the nearest foe in front, for shuriken */
  private aim(range: number): { x: number; y: number; h: number } | null {
    let best: { x: number; y: number; h: number } | null = null, bd = range;
    for (const f of this.foes) { if (!f.alive || !f.active) continue; const dx = f.x - this.x; if (Math.sign(dx) !== this.face && Math.abs(dx) > 12) continue; const d = Math.hypot(dx, (f.y - this.y) * 1.6); if (d < bd) { bd = d; best = f; } }
    const b = this.boss; if (b && b.open && Math.sign(b.x - this.x) === this.face && Math.abs(b.x - this.x) < bd) best = { x: b.x, y: b.serpent ? b.y : b.y, h: b.serpent ? 0 : b.h };
    return best;
  }
  /** the ninja's blade (or a big move) hits everything in a box */
  private hitArea(x0: number, y0: number, x1: number, y1: number, dmg: number, kind: string, id: number) {
    const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
    let hit = false, killed = false;
    for (const f of this.foes) {
      if (!f.alive || !f.active || (id && f.hitBy === id)) continue;
      if (f.x + f.w / 2 < lx || f.x - f.w / 2 > hx || f.y < ly || f.y - f.h > hy) continue;
      if (id) f.hitBy = id;
      // shields block from the front; rival ninja sometimes parry
      if (f.kind === "shield" && Math.sign(this.x - f.x) === f.face && kind !== "dstab" && kind !== "slash3" && kind !== "quake" && kind !== "inferno" && kind !== "spin" && f.st !== "atk") {
        this.spark(f.x + f.face * 6, f.y - 16, 8, "#ffe8a0"); sfxAt("clank", f.x, f.y); this.vx = -this.face * 120; this.hold = 0.05; hit = true; continue;
      }
      if (f.kind === "ninja" && (f.st === "chase" || f.st === "rec") && Math.random() < (f.elite ? 0.32 : 0.18) && kind.startsWith("slash")) {
        this.spark(f.x, f.y - 16, 10, "#ffe8a0"); sfxAt("parry", f.x, f.y); f.st = "wind"; f.t = 0.15; f.move = 0; this.vx = -this.face * 140; this.hold = 0.06; hit = true; continue;
      }
      const silent = this.plan.mission === "stealth" && f.role === "lookout" && !f.alerted;
      f.hp -= silent ? 999 : dmg; f.flash = 0.055; hit = true;
      if (kind === "dstab") { this.vy = -270; this.jumps = 1; this.airDash = 1; }
      if (f.hp <= 0) { this.killFoe(f, kind); killed = true; }
      else {
        f.alerted = true;
        if (!f.def.armor || kind === "slash3") { f.st = f.role === "general" || f.role === "duel" ? f.st : "hurt"; f.t = 0; f.vx = this.face * (kind === "slash3" ? 200 : 90); if (!f.def.fly) f.vy = kind === "slash2" ? -220 : -60; else f.vy -= 60; }
        sfxAt(kind === "slash3" ? "hitHeavy" : "hit", f.x, f.y);
      }
      this.spark(f.x, f.y - f.h / 2, kind === "slash3" ? 12 : 7, this.hero.look.blade ?? "#ffffff");
      if (kind === "inferno") f.burn = 2;
      this.energy = Math.min(1, this.energy + 0.05 * (1 + this.levels.focus * 0.15));
    }
    // the boss
    const b = this.boss;
    if (b && b.open && (!id || (b as unknown as { hitBy: number }).hitBy !== id)) {
      const bx0 = b.x - b.w / 2, bx1 = b.x + b.w / 2, by0 = b.serpent ? b.y - 22 : b.y - b.h, by1 = b.serpent ? b.y + 6 : b.y;
      if (!(bx1 < lx || bx0 > hx || by1 < ly || by0 > hy)) {
        (b as unknown as { hitBy: number }).hitBy = id;
        b.hurt(dmg); hit = true;
        this.spark(b.x, b.hitY, 12, "#ffffff"); sfxAt(kind === "slash3" ? "hitHeavy" : "hit", b.x, b.y);
        if (kind === "dstab") { this.vy = -280; this.jumps = 1; }
        this.energy = Math.min(1, this.energy + 0.04 * (1 + this.levels.focus * 0.15));
        if (b.glow > 1) { sfx("bossPhase"); this.shake(0.6); }
        if (b.dead) this.bossDown();
      }
    }
    // things: cages, lanterns, pots
    for (const t of this.level.things) {
      if (t.done || Math.abs(t.x - (lx + hx) / 2) > 60) continue;
      if (t.kind !== "cage" && t.kind !== "lantern" && t.kind !== "pot") continue;
      if (t.x + 10 < lx || t.x - 10 > hx || t.y - 6 < ly || t.y - 26 > hy) continue;
      if (id && t.c === id) continue;
      t.c = id; hit = true;
      if (t.kind === "pot") { t.done = true; this.dust(t.x, t.y - 6, 8, "#a8603a"); sfxAt("crumble", t.x, t.y); for (let i = 0; i < 4; i++) this.dropCoin(t.x, t.y - 8); if (Math.random() < 0.2) this.drop("heart", t.x, t.y - 10); else if (Math.random() < 0.3) this.drop("stars", t.x, t.y - 10); }
      else if (t.kind === "cage") { t.hp++; this.spark(t.x, t.y - 14, 6, "#c8a070"); sfxAt("clank", t.x, t.y, { gain: 0.6 }); if (t.hp >= 2) { t.done = true; this.done.add(t.id); this.rescued++; this.progress("rescue"); sfxAt("cage", t.x, t.y); sfx("thanks", { delay: 0.2 }); this.dust(t.x, t.y - 12, 10, "#8a5a34"); for (let i = 0; i < 6; i++) this.dropCoin(t.x, t.y - 12); } }
      else if (t.kind === "lantern" && !t.on) { t.on = true; t.done = true; this.done.add(t.id); this.progress("lanterns"); sfxAt("lanternLit", t.x, t.y); this.level.lights.push({ x: t.x, y: t.y - 12, r: 60, c: "#ffb04a", fl: 0.12 }); this.burst(t.x, t.y - 12, 12, "#ffd27a"); }
    }
    // projectiles cut out of the air
    if (kind.startsWith("slash") || kind === "air" || kind === "spin") for (const p of this.proj) {
      if (!p.on || p.mine || p.x < lx - 4 || p.x > hx + 4 || p.y < ly - 4 || p.y > hy + 4) continue;
      if (p.kind === "rock" || p.kind === "orb" || p.kind === "crescent" || p.kind === "wave" || p.kind === "bolt") continue;
      if (p.kind === "bomb") { p.vx = this.face * 260; p.vy = -200; p.mine = true; }
      else { p.vx = -p.vx * 1.25; p.vy = -p.vy * 1.25; p.mine = true; p.dmg = Math.max(2, p.dmg * 2); }
      this.spark(p.x, p.y, 6, "#ffffff"); sfxAt("parry", p.x, p.y); this.hold = 0.04; hit = true;
    }
    if (hit) { this.hold = Math.max(this.hold, kind === "slash3" ? 0.075 : 0.045); this.shake(kind === "slash3" ? 0.3 : 0.15); }
    void killed;
  }
  private killFoe(f: Foe, kind: string) {
    f.st = "dead"; f.deadT = 0; f.vy = -170; f.vx = this.face * 110 * (kind === "slash3" ? 1.6 : 1); f.spin = 0;
    this.kills++;
    sfxAt("kill", f.x, f.y); sfxAt(f.kind === "wisp" ? "boom" : "foeDie", f.x, f.y, { gain: 0.7 });
    this.smoke(f.x, f.y - f.h / 2, 10);
    this.spark(f.x, f.y - f.h / 2, 12, "#ffffff");
    const n = f.def.coins * (f.elite ? 3 : 1);
    for (let i = 0; i < Math.min(12, n); i++) this.dropCoin(f.x, f.y - f.h / 2);
    if (Math.random() < 0.5) this.drop("orb", f.x, f.y - f.h / 2);
    if (Math.random() < (f.elite ? 0.4 : 0.06)) this.drop("heart", f.x, f.y - f.h / 2);
    if (Math.random() < 0.12) this.drop("stars", f.x, f.y - f.h / 2);
    this.energy = Math.min(1, this.energy + 0.1 * (1 + this.levels.focus * 0.15));
    if (f.kind === "wisp") { this.burst(f.x, f.y, 16, "#ffb04a"); if (Math.abs(this.x - f.x) < 28 && Math.abs(this.y - 12 - f.y) < 28) this.hurt(1, f.x); }
    const m = this.plan.mission;
    if (m === "purge") this.progress("purge");
    if (m === "stealth" && f.role === "lookout" && f.silent) { this.progress("stealth"); sfx("takedown"); if (this.opts.cine) { this.slow = 0.3; this.slowT = 0.4; } }
    if (f.role === "general") { this.count = 1; this.gateOpen = true; this.opts.onEvent({ k: "done", text: `${this.plan.general} has fallen — the Moon Gate is open!` }); sfx("missionDone"); this.killCam(f.x, f.y); }
    if (f.role === "warden" && !this.foes.some((o) => o.role === "warden" && o.alive)) { this.count = Math.max(this.count, this.plan.target); this.checkDone(); }
    // last of an arena wave
    if (this.arena && f.arena === this.arena.id && !this.foes.some((o) => o.arena === this.arena!.id && o.alive && o.active)) this.killCam(f.x, f.y);
  }
  private killCam(x: number, y: number) { if (!this.opts.cine) return; this.slow = 0.25; this.slowT = 0.7; this.cine = { t: 0, dur: 0.8, kind: "kill", x, y: y - 20, z: 1.25 }; this.flashW = 0.15; }
  private progress(m: Mission) {
    if (this.plan.mission !== m || this.isDone()) return;
    this.count++;
    this.opts.onEvent({ k: "progress", count: this.count, target: this.plan.target, label: MISSION_LABEL[m] });
    this.checkDone();
  }
  private checkDone() {
    if (this.gateOpen || !this.isDone()) return;
    this.gateOpen = true;
    const m = this.plan.mission;
    const text = m === "scrolls" ? "All Moon Scrolls found — the Moon Gate is open!" : m === "rescue" ? "Every villager is free! Reach the Moon Gate." : m === "purge" ? "The garrison is broken! Reach the Moon Gate." : m === "lanterns" ? "The spirit lanterns burn again — the Moon Gate is open!" : m === "stealth" ? "Not one alarm rang. The Moon Gate is open." : m === "treasure" ? "All moon coins gathered — the Moon Gate is open!" : m === "duel" ? "Every duel won! The Moon Gate is open." : m === "defend" ? "The shrines held! The Moon Gate is open." : "Target complete — reach the Moon Gate!";
    this.opts.onEvent({ k: "done", text }); sfx("missionDone");
  }
  private bossDown() {
    const b = this.boss!;
    this.count = 1; this.gateOpen = true;
    this.opts.onEvent({ k: "bossDown", name: b.name }); sfx("bossDown");
    this.shake(1.2); this.flashW = 0.6;
    if (this.opts.cine) { this.slow = 0.2; this.slowT = 1.4; this.cine = { t: 0, dur: 2.2, kind: "kill", x: b.x, y: b.hitY, z: 1.3 }; this.barsTo = 1; }
    for (let i = 0; i < 40; i++) this.dropCoin(b.x, b.hitY);
    this.drop("heart", b.x, b.hitY); this.drop("heart", b.x + 10, b.hitY);
    for (const f of this.foes) if (f.alive && f.active && f.arena === this.arena?.id) { f.hp = 0; this.killFoe(f, "slash1"); }
  }
  hurt(dmg: number, fromX: number) {
    if (this.inv > 0 || this.mode !== "play" || this.dashT > 0 || this.infernoT > 0) return;
    if (this.immortal) { this.inv = 0.3; return; }
    if (Math.random() < this.levels.will * 0.08) { this.inv = 0.6; this.spark(this.x, this.y - 14, 8, "#ffd04a"); sfx("clank"); return; }
    this.hp -= dmg; this.inv = 1.1; this.hurtT = 0.3; this.atkT = 0; this.swing = null;
    this.vx = Math.sign(this.x - fromX || -this.face) * 170; this.vy = -190; this.ground = false;
    this.flashR = 0.35; this.shake(0.5); this.hold = 0.07;
    sfx("hurt"); this.spark(this.x, this.y - 14, 8, "#ff5a6a");
    if (this.hp <= 0) this.downNow();
  }
  private downNow() {
    this.hp = 0; this.mode = "down"; this.modeT = 0; this.vy = -240; this.vx = 0;
    sfx("down"); this.opts.onEvent({ k: "down" });
    if (this.opts.cine) { this.slow = 0.4; this.slowT = 1.2; this.zoomTo = 1.25; this.barsTo = 1; }
  }
  private respawn() {
    const s = this.level.sections[this.sec];
    this.x = s.cpX + 24; this.y = s.cpY; this.vx = this.vy = 0; this.hp = this.maxHp; this.inv = 1.5; this.mode = "play"; this.modeT = 0; this.swing = null;
    this.safeX = this.x; this.safeY = this.y; this.zoomTo = 1; this.barsTo = 0; this.cine = null;
    for (const p of this.proj) p.on = false;
    for (const f of this.foes) if (f.alive && f.sec >= this.sec) { f.x = f.home; f.st = f.kind === "spider" && f.y % 16 !== 0 ? f.st : "patrol"; f.alerted = false; f.seen = 0; if (f.role === "wave" || f.role === "duel") { f.active = false; f.hp = f.maxHp; } }
    if (this.arena && !this.arenasDone.has(this.arena.id)) { this.arena = null; }
    if (this.boss && !this.boss.dead) { this.boss = null; this.arena = null; }
    if (this.plan.mission === "escape") this.wallX = this.x - 260;
    for (const p of this.scarf) { p.x = p.px = this.x; p.y = p.py = this.y - 20; }
    sfx("respawn"); this.opts.onEvent({ k: "respawn" });
  }
  private hazards(dt: number) {
    // pits, liquids and spikes send you back to safe ground
    const t = this.tileAt(this.x, this.y - 4);
    const fell = this.y > ROWS * T + 30, liquid = t === LIQUID, spike = this.tileAt(this.x - 3, this.y - 3) === SPIKE || this.tileAt(this.x + 3, this.y - 3) === SPIKE;
    if ((fell || liquid || spike) && this.mode === "play") {
      this.fallT += dt;
      if (spike || liquid || this.fallT > 0.05) {
        if (liquid) { this.splash(this.x, Math.floor(this.y / T) * T); sfx(this.plan.world.liquid === "lava" ? "boom" : "splash"); }
        else if (spike) { this.spark(this.x, this.y - 6, 8, "#ff5a6a"); }
        else sfx("fall");
        this.inv = 0; const wasHp = this.hp;
        this.hurt(1, this.x);
        if (this.hp > 0 || this.immortal || wasHp === this.hp) { this.x = this.safeX; this.y = this.safeY; this.vx = this.vy = 0; this.inv = 1.2; this.hurtT = 0; this.flashW = 0.2; }
        this.fallT = 0;
      }
    } else this.fallT = 0;
    // the chasing wall
    if (this.plan.mission === "escape" && this.mode === "play") {
      if (this.modeT > 2) this.wallX += 118 * (0.74 + this.plan.d * 0.18) * dt;
      this.wallX = Math.max(this.wallX, this.x - 420);
      if (this.x < this.wallX + 6) { this.hurt(1, this.wallX - 50); this.x = this.wallX + 70; this.vx = 200; }
    }
  }
  private touchThings() {
    const hx = this.x, hy = this.y - 12, mag = 22 + this.levels.magnet * 18;
    for (const t of this.level.things) {
      if (t.done) continue;
      const dx = t.x - hx, dy = t.y - hy;
      if (Math.abs(dx) > 90) continue;
      switch (t.kind) {
        case "coin": case "orb": case "heart": case "stars": {
          const d = Math.hypot(dx, dy);
          if (t.kind === "coin" && d < mag) { t.x -= (dx / d) * 220 * 0.016; t.y -= (dy / d) * 220 * 0.016; }
          if (d < 12) { t.done = true; this.pick(t); }
          break;
        }
        case "scroll": case "mooncoin": if (Math.abs(dx) < 14 && Math.abs(dy) < 18) { t.done = true; this.done.add(t.id); sfx(t.kind); this.burst(t.x, t.y, 14, t.kind === "scroll" ? "#ffe08a" : "#dfefff"); this.progress(t.kind === "scroll" ? "scrolls" : "treasure"); } break;
        case "shrine": if (!t.on && Math.abs(dx) < 16 && Math.abs(t.y - this.y) < 20) this.lightShrine(t); break;
        case "spring": if (Math.abs(dx) < 12 && this.vy >= 0 && Math.abs(t.y - this.y) < 8) { this.vy = -560; this.ground = false; this.jumps = 1; this.airDash = 1; t.t = 0.3; sfxAt("spring", t.x, t.y); this.flipT = 0.5; } break;
        case "gate": if (Math.abs(dx) < 20 && Math.abs(t.y - this.y) < 30 && this.mode === "play") this.atGate(t); break;
        default: break;
      }
    }
  }
  private pick(t: Thing) {
    switch (t.kind) {
      case "coin": this.coins++; this.coinsStage++; sfx("coin", { rate: 1 + Math.min(0.5, (this.time % 1) * 0.3), gain: 0.8 }); break;
      case "orb": this.energy = Math.min(1, this.energy + 0.12 * (1 + this.levels.focus * 0.15)); sfx("orb"); if (this.energy >= 1) { this.opts.onEvent({ k: "ready" }); sfx("skillReady"); } break;
      case "heart": this.hp = Math.min(this.maxHp, this.hp + 1); sfx("heart"); this.burst(t.x, t.y, 8, "#ff5a7a"); break;
      case "stars": this.stars = Math.min(this.maxStars, this.stars + 5); sfx("starsPick"); break;
    }
  }
  private lightShrine(t: Thing) {
    t.on = true;
    const s = this.level.sections.findIndex((q) => Math.abs(q.cpX - t.x) < 2);
    if (s > this.sec) this.sec = s;
    this.hp = this.maxHp; this.stars = this.maxStars;
    sfx("checkpoint"); this.burst(t.x, t.y - 20, 16, "#ffe2a0");
    this.opts.onEvent({ k: "checkpoint", sec: this.sec, of: this.level.sections.length });
    this.opts.onEvent({ k: "save", stage: this.plan.n, sec: this.sec, count: this.count, done: [...this.done], general: this.general, coins: this.coins });
  }
  private atGate(t: Thing) {
    if (!this.gateOpen && this.isDone()) this.gateOpen = true;
    if (this.gateOpen) { this.mode = "clear"; this.modeT = 0; this.clearT = 0; t.on = true; sfx("gateOpen"); this.barsTo = 1; if (this.opts.cine) this.cine = { t: 0, dur: 3.2, kind: "clear", x: t.x, y: t.y - 40, z: 1.2 }; this.burst(t.x, t.y - 40, 30, "#cfe8ff"); return; }
    if (this.sealedT > 0) return;
    this.sealedT = 4;
    const m = this.plan.mission, left = this.plan.target - this.count;
    const what = m === "scrolls" ? `${left} Moon Scroll${left > 1 ? "s" : ""}` : m === "rescue" ? `${left} villager${left > 1 ? "s" : ""}` : m === "purge" ? `${left} more soldier${left > 1 ? "s" : ""}` : m === "lanterns" ? `${left} lantern${left > 1 ? "s" : ""}` : m === "treasure" ? `${left} moon coin${left > 1 ? "s" : ""}` : `${left} more`;
    sfx("gateSealed");
    if (!this.warden) {
      this.warden = true;
      this.opts.onEvent({ k: "sealed", text: `The gate is sealed — ${what} still missing. The Gate Wardens carry the rest!` });
      const pool = this.plan.foes, n = 2 + Math.floor(this.plan.d * 2);
      for (let i = 0; i < n; i++) { const f = new Foe(pool[Math.min(pool.length - 1, 1 + i)], t.x - 60 - i * 30, t.y, true, "warden", this.sec, 900000 + i, 0, 0, this.plan.d); f.alerted = true; f.st = "chase"; this.foes.push(f); this.smoke(f.x, f.y - 12, 10); }
    } else this.opts.onEvent({ k: "sealed", text: `The gate is sealed — defeat the Gate Wardens.` });
  }

  // ---------------------------------------------------------------- the world
  private updateWorld(dt: number) {
    this.sealedT -= dt;
    const L = this.level;
    // crumbling ground
    for (const [i, t] of this.crumbles) {
      const nt = t - dt;
      if (t > 0 && nt <= 0) { L.grid[i] = EMPTY; const c = i % L.cols, r = (i / L.cols) | 0; this.dust(c * T + 8, r * T + 4, 6, "#8a7a6a"); }
      if (nt < -3) { L.grid[i] = CRUMBLE; this.crumbles.delete(i); } else this.crumbles.set(i, nt);
    }
    // things that move
    for (const t of L.things) {
      if (Math.abs(t.x - this.x) > 700) continue;
      t.t = Math.max(0, t.t - dt);
      if (t.kind === "mover") { const span = Math.max(t.a, t.b) || 1, ph = (this.time * t.c) / span; const nx = t.x - t.vx * 0; const bx = (t as unknown as { bx?: number }).bx ?? t.x, by = (t as unknown as { by?: number }).by ?? t.y; (t as unknown as { bx: number }).bx = bx; (t as unknown as { by: number }).by = by; const px = t.x, py = t.y; t.x = bx + (1 - Math.cos(ph)) * 0.5 * t.a; t.y = by - (1 - Math.cos(ph)) * 0.5 * t.b; t.vx = (t.x - px) / Math.max(dt, 1e-4); t.vy = (t.y - py) / Math.max(dt, 1e-4); void nx; }
      if (this.mode !== "play") continue;
      if (t.kind === "saw") { const bx = (t as unknown as { bx?: number }).bx ?? t.x; (t as unknown as { bx: number }).bx = bx; t.x = bx + Math.sin(this.time * (t.c || 1) * 1.4) * (t.a / 2); if (Math.abs(t.x - this.x) < 15 && Math.abs(t.y - (this.y - 12)) < 16) this.hurt(1, t.x); if (Math.abs(t.x - this.x) < 200 && this.time % 0.5 < dt) sfxAt("saw", t.x, t.y, { gain: 0.5 }); }
      if (t.kind === "flame") { const cyc = (this.time + t.b) % (t.a + 1.4), on = cyc > t.a; if (on && !t.on) sfxAt("flame", t.x, t.y); t.on = on; if (on) { if (Math.random() < dt * 40) this.fire(t.x + (Math.random() - 0.5) * 6, t.y - 6, 1); if (Math.abs(t.x - this.x) < 10 && this.y > t.y - 52 && this.y - 24 < t.y) this.hurt(1, t.x); } }
      if (t.kind === "pendulum") { const ang = Math.sin(this.time * t.c + t.b) * 1.1, bx = t.x + Math.sin(ang) * t.a, by = t.y + Math.cos(ang) * t.a; t.vx = bx; t.vy = by; if (Math.abs(bx - this.x) < 16 && Math.abs(by - (this.y - 12)) < 16) this.hurt(1, bx); if (Math.abs(ang) < 0.05 && Math.abs(bx - this.x) < 220) sfxAt("pendulum", bx, by, { gain: 0.5 }); }
      if (t.kind === "defend" && this.arena && this.arena.id === t.a) {
        for (const f of this.foes) if (f.alive && f.active && f.arena === t.a && Math.abs(f.x - t.x) < 22 && Math.random() < dt * 1.2) { t.hp--; this.spark(t.x, t.y - 20, 4, "#ffcf6a"); }
        if (t.hp <= 0) { t.hp = 20; this.opts.onEvent({ k: "toast", text: "The shrine fell — the wave comes again!", color: "#ff5a6a" }); for (const f of this.foes) if (f.arena === t.a && f.wave === this.arenaWave) { f.st = "patrol"; f.hp = f.maxHp; f.x = f.home; f.active = true; f.deadT = 0; } }
      }
    }
    // arenas
    this.updateArena();
    // foes
    const cam = this.camX;
    for (const f of this.foes) {
      if (Math.abs(f.x - cam) > this.VW * 1.6 && f.st !== "dead" && !(this.arena && f.arena === this.arena.id)) continue;
      updateFoe(f, dt, this.host);
      if (f.burn > 0) { f.burn -= dt; if (Math.random() < dt * 10) this.fire(f.x, f.y - f.h / 2, 1); if (f.alive && this.time % 0.5 < dt) { f.hp -= 1; if (f.hp <= 0) this.killFoe(f, "burn"); } }
    }
    if (this.foes.length > 40 && this.time % 2 < dt) this.foes = this.foes.filter((f) => f.alive || f.deadT < 2);
    // boss
    if (this.boss) { this.boss.update(dt, this.host); if (this.boss.dead && this.boss.deadT > 3 && this.arena?.kind === "boss") this.endArena(); }
    // projectiles
    for (const p of this.proj) if (p.on) this.updateProj(p, dt);
    // particles
    for (const p of this.parts) {
      if (!p.on) continue;
      p.t += dt; if (p.t >= p.life) { p.on = false; continue; }
      p.vy += p.grav * dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (const g of this.ghosts) if (g.on) { g.t += dt; if (g.t > 0.28) g.on = false; }
    // lightning
    if (this.plan.world.lightning || this.plan.variant === 3) { this.nextBolt -= dt; this.lightning = Math.max(0, this.lightning - dt * 3); if (this.nextBolt <= 0) { this.nextBolt = 5 + Math.random() * 9; this.lightning = 1; sfx("thunder", { gain: 0.6, delay: 0.3 }); } }
  }
  private updateArena() {
    const L = this.level;
    if (!this.arena) {
      if (this.mode !== "play") return;
      for (const a of L.arenas) {
        if (this.arenasDone.has(a.id) || this.x < a.x0 + 24 || this.x > a.x1 - 24 || Math.abs(this.y - a.floor) > 40) continue;
        if (a.kind === "general" && !this.foes.some((f) => f.arena === a.id && f.alive)) { this.arenasDone.add(a.id); continue; }
        this.arena = a; this.arenaWave = 0;
        sfx("barrier");
        if (a.kind === "boss") this.startBoss(a);
        else { this.releaseWave(); this.opts.onEvent({ k: "banner", big: a.kind === "duel" ? "DUEL!" : a.kind === "defend" ? "HOLD THE SHRINE!" : a.kind === "general" ? this.plan.general.toUpperCase() : "AMBUSH!", sub: a.kind === "duel" ? "A blade master blocks the way" : a.kind === "defend" ? `Wave 1 of ${a.waves}` : a.kind === "general" ? "Don't let him escape" : "The way is sealed — cut them all down", color: a.kind === "defend" ? "#ffd04a" : "#ff5a6a" }); }
        break;
      }
      return;
    }
    const a = this.arena;
    if (a.kind === "boss") return;
    const left = this.foes.some((f) => f.arena === a.id && f.alive && f.active && f.wave === this.arenaWave);
    if (!left) {
      if (a.kind === "general") { this.endArena(); return; }
      this.arenaWave++;
      if (this.arenaWave >= a.waves) this.endArena();
      else { this.releaseWave(); if (a.kind === "defend") this.opts.onEvent({ k: "toast", text: `Wave ${this.arenaWave + 1} of ${a.waves}`, color: "#ffd04a" }); }
    }
  }
  private releaseWave() { const a = this.arena!; for (const f of this.foes) if (f.arena === a.id && f.wave === this.arenaWave) { f.active = true; f.alerted = true; f.st = "chase"; this.smoke(f.x, f.y - 12, 8); } }
  private endArena() {
    const a = this.arena!; this.arenasDone.add(a.id); this.arena = null; sfx("barrier");
    if (a.kind === "duel") this.progress("duel");
    if (a.kind === "defend") { this.progress("defend"); const t = this.level.things.find((x) => x.kind === "defend" && x.a === a.id); if (t) this.burst(t.x, t.y - 20, 20, "#ffe08a"); }
    if (a.kind === "ambush") { for (let i = 0; i < 8; i++) this.dropCoin((a.x0 + a.x1) / 2, a.floor - 30); if (Math.random() < 0.5) this.drop("heart", (a.x0 + a.x1) / 2, a.floor - 30); }
    if (a.kind === "boss") { this.boss = null; }
  }
  private startBoss(a: ArenaDef) {
    const b = new Boss(this.plan.boss!, a.x0, a.x1, a.floor, this.plan.d);
    this.boss = b;
    this.opts.onEvent({ k: "boss", name: b.name, title: b.title }); sfx("bossIntro");
    if (this.opts.cine) { this.cine = { t: 0, dur: 2.8, kind: "boss", x: b.x, y: b.serpent ? a.floor - 60 : b.y - b.h * 0.6, z: 1.25 }; this.barsTo = 1; }
    this.bossWakeT = this.opts.cine ? 2.3 : 0.4;
  }
  private updateProj(p: Proj, dt: number) {
    p.t += dt; if (p.t > p.life) { p.on = false; if (p.kind === "bomb") this.explode(p.x, p.y, p.mine); return; }
    p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.spin += dt * 20;
    if (p.kind === "rocket" && !p.mine && p.t < 1.6) { const a = Math.atan2(this.y - 14 - p.y, this.x - p.x), cur = Math.atan2(p.vy, p.vx), d = Math.atan2(Math.sin(a - cur), Math.cos(a - cur)), sp = Math.hypot(p.vx, p.vy) + 120 * dt; const na = cur + clamp(d, -1.6 * dt, 1.6 * dt); p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; if (Math.random() < dt * 30) this.smoke(p.x - p.vx * 0.02, p.y, 1); }
    if (p.kind === "fireball" || p.kind === "foxfire") if (Math.random() < dt * 20) this.fire(p.x, p.y, 1);
    if (p.kind === "wave") { if (!this.standAt(p.x, p.y + 2) || this.solidAt(p.x + Math.sign(p.vx) * 6, p.y - 6)) { p.on = false; this.dust(p.x, p.y, 4, "#c8b8a8"); return; } if (Math.random() < dt * 20) this.dust(p.x, p.y, 1, "#c8b8a8"); }
    const solid = this.solidAt(p.x, p.y);
    if (solid && p.kind !== "moonwave" && p.kind !== "bolt" && p.kind !== "orb") {
      if (p.kind === "bomb") { p.vy = -p.vy * 0.35; p.vx *= 0.6; p.y -= 3; if (Math.abs(p.vy) < 40) { p.vy = 0; p.grav = 0; p.vx = 0; } return; }
      p.on = false; this.spark(p.x, p.y, 4, "#d8d8e0"); if (p.kind === "rocket") this.explode(p.x, p.y, p.mine); else sfxAt("arrowHit", p.x, p.y, { gain: 0.5 }); return;
    }
    if (p.mine) {
      for (const f of this.foes) {
        if (!f.alive || !f.active || Math.abs(f.x - p.x) > f.w / 2 + 4 || p.y < f.y - f.h - 4 || p.y > f.y + 2 || f.hitBy === -p.hit) continue;
        if (f.kind === "shield" && Math.sign(p.x - f.x) === f.face && p.kind !== "moonwave" && p.kind !== "wave") { p.on = false; this.spark(p.x, p.y, 5, "#ffe8a0"); sfxAt("clank", f.x, f.y, { gain: 0.6 }); return; }
        f.hp -= p.dmg; f.flash = 0.055; f.alerted = true; f.hitBy = -p.hit;
        if (p.freeze) f.frozen = 2.5;
        this.spark(p.x, p.y, 5, "#ffffff"); sfxAt("starHit", p.x, p.y);
        if (f.hp <= 0) this.killFoe(f, "star"); else if (!f.def.armor) { f.st = f.role === "general" || f.role === "duel" ? f.st : "hurt"; f.t = 0; f.vx = Math.sign(p.vx) * 70; }
        this.energy = Math.min(1, this.energy + 0.03 * (1 + this.levels.focus * 0.15));
        if (!p.pierce) { p.on = false; return; }
      }
      const b = this.boss;
      if (b && b.open && Math.abs(b.x - p.x) < b.w / 2 + 4 && (b.serpent ? Math.abs(b.y - 8 - p.y) < 20 : p.y > b.y - b.h && p.y < b.y + 2) && (b as unknown as { phit?: number }).phit !== p.hit) {
        (b as unknown as { phit: number }).phit = p.hit;
        b.hurt(p.dmg); this.spark(p.x, p.y, 6, "#ffffff"); sfxAt("starHit", p.x, p.y);
        if (b.dead) this.bossDown();
        if (!p.pierce) { p.on = false; return; }
      }
      if (p.kind === "bomb" && p.t > 0.3) for (const f of this.foes) if (f.alive && Math.abs(f.x - p.x) < 16 && Math.abs(f.y - 10 - p.y) < 16) { p.on = false; this.explode(p.x, p.y, true); return; }
    } else {
      const hx = this.x, hy = this.y - 12;
      if (Math.abs(p.x - hx) < 7 && Math.abs(p.y - hy) < 13) {
        if (p.kind === "bomb") { p.on = false; this.explode(p.x, p.y, false); return; }
        if (p.kind === "web") { this.vx *= 0.2; this.lockT = 0.5; }
        this.hurt(p.dmg, p.x - p.vx); if (p.kind !== "moonwave" && p.kind !== "wave") p.on = false;
      }
    }
  }
  private explode(x: number, y: number, mine: boolean) {
    sfxAt("boom", x, y); this.shake(0.5); this.burst(x, y, 20, "#ffb03a"); this.smoke(x, y, 12);
    if (mine) { this.slashId++; this.hitArea(x - 30, y - 30, x + 30, y + 30, 3 * this.dmg(), "bomb", this.slashId); }
    else if (Math.abs(this.x - x) < 30 && Math.abs(this.y - 12 - y) < 30) this.hurt(2, x);
  }
  shoot(kind: string, x: number, y: number, vx: number, vy: number, dmg: number, mine = false, pierce = false, freeze = false) {
    let p: Proj | null = null; for (let i = 0; i < this.proj.length; i++) if (!this.proj[i].on) { p = this.proj[i]; break; } if (!p) return;
    p.on = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.dmg = dmg; p.mine = mine; p.spin = 0; p.hit = (this.slashId++ % 100000) + 1; p.pierce = pierce; p.freeze = freeze;
    p.grav = kind === "arrow" ? 300 : kind === "bomb" ? 600 : kind === "rock" || kind === "water" || kind === "ice" && !mine ? 0 : 0;
    p.life = kind === "bomb" ? 1.6 : kind === "moonwave" ? 1.3 : kind === "wave" ? 1.4 : kind === "fireball" || kind === "foxfire" ? 4 : 2.2;
  }
  wave(x: number, y: number, dir: number, mine = false) { this.shoot("wave", x, y - 1, dir * 210, 0, mine ? 3 * this.dmg() : 1, mine, true); }
  private makeHost(): BossHost {
    const g = this as Game;
    return {
      get hx() { return g.x; }, get hy() { return g.y; }, get hvis() { return g.cloneT > 0 ? 0.3 : 1; }, get d() { return g.plan.d; },
      floor: (x, y) => g.standAt(x, y) || g.moverAt(x, y), wall: (x, y) => g.solidAt(x, y),
      shoot: (k, x, y, vx, vy, dmg) => g.shoot(k, x, y, vx, vy, dmg),
      strike: (f, x0, y0, x1, y1, dmg) => { const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1); if (g.x + 5 > lx && g.x - 5 < hx && g.y > ly && g.y - 24 < hy) g.hurt(dmg, f.x); },
      wave: (x, y, dir) => g.wave(x, y, dir),
      alarm: (f) => { sfxAt("alarm", f.x, f.y); g.opts.onEvent({ k: "alarm" }); for (const s of [-1, 1]) { const n = new Foe("ninja", f.x + s * 140, f.y, false, "", f.sec, 800000 + Math.floor(Math.random() * 99999), 0, 0, g.plan.d); n.alerted = true; n.st = "chase"; g.foes.push(n); g.smoke(n.x, n.y - 12, 8); } },
      sfx: (k, x, y, gain) => sfxAt(k, x, y, { gain }),
      smoke: (x, y, n) => g.smoke(x, y, n),
      fleeGeneral: (f) => { f.st = "dead"; f.deadT = 9; g.general = Math.min(2, g.general + 1); sfxAt("vanish", f.x, f.y); g.opts.onEvent({ k: "toast", text: `${g.plan.general} escaped in smoke — after him!`, color: "#ffd04a" }); for (const o of g.foes) if (o.role === "general" && o !== f && o.alive) { o.stage = g.general; o.hp = Math.min(o.hp, o.maxHp * (g.general === 1 ? 0.66 : 0.33)); } },
      summon: (k: FoeId, x, y) => { const f = new Foe(k, x, y, false, "wave", g.sec, 700000 + Math.floor(Math.random() * 99999), 0, g.arena?.id ?? 0, g.plan.d); f.active = true; f.alerted = true; f.st = "chase"; g.foes.push(f); },
      push: (vx) => { g.push = vx; },
      shake: (k) => g.shake(k),
    };
  }
  private moverAt(x: number, y: number) { for (const m of this.level.things) if (m.kind === "mover" && Math.abs(m.x - x) < 26 && y >= m.y && y < m.y + 6) return true; return false; }

  // ---------------------------------------------------------------- effects
  private part(x: number, y: number, vx: number, vy: number, life: number, size: number, c: string, add: boolean, grav = 0, drag = 0, shape = 0) {
    let p: Part | null = null; for (let i = 0; i < this.parts.length; i++) if (!this.parts[i].on) { p = this.parts[i]; break; } if (!p) return;
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.size = size; p.c = c; p.add = add; p.grav = grav; p.drag = drag; p.shape = shape;
  }
  spark(x: number, y: number, n: number, c: string) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 60 + Math.random() * 160; this.part(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.18 + Math.random() * 0.2, 1, c, true, 200, 3, 1); } }
  burst(x: number, y: number, n: number, c: string) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 30 + Math.random() * 110; this.part(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.4 + Math.random() * 0.5, 2, c, true, -20, 2.5); } }
  smoke(x: number, y: number, n: number) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 10 + Math.random() * 50; this.part(x + Math.cos(a) * 4, y + Math.sin(a) * 4, Math.cos(a) * s, Math.sin(a) * s - 20, 0.5 + Math.random() * 0.5, 3 + Math.random() * 3, Math.random() < 0.5 ? "#3a3448" : "#5a5468", false, -30, 2, 2); } }
  puff(x: number, y: number, n: number, c: string) { for (let i = 0; i < n; i++) this.part(x + (Math.random() - 0.5) * 8, y - Math.random() * 3, (Math.random() - 0.5) * 60, -10 - Math.random() * 30, 0.3 + Math.random() * 0.25, 2, c, false, 0, 4, 2); }
  dust(x: number, y: number, n: number, c: string) { for (let i = 0; i < n; i++) this.part(x + (Math.random() - 0.5) * 10, y, (Math.random() - 0.5) * 120, -40 - Math.random() * 90, 0.4 + Math.random() * 0.4, 2, c, false, 500, 1); }
  fire(x: number, y: number, n: number) { for (let i = 0; i < n; i++) this.part(x + (Math.random() - 0.5) * 6, y, (Math.random() - 0.5) * 20, -40 - Math.random() * 50, 0.3 + Math.random() * 0.3, 2, Math.random() < 0.4 ? "#ffd04a" : "#ff6a1a", true, -60, 1, 2); }
  ring(x: number, y: number) { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; this.part(x, y, Math.cos(a) * 80, Math.sin(a) * 30, 0.25, 1, "#dfefff", true, 0, 4, 1); } }
  splash(x: number, y: number) { const c = this.plan.world.liquidC; for (let i = 0; i < 14; i++) this.part(x + (Math.random() - 0.5) * 10, y, (Math.random() - 0.5) * 120, -80 - Math.random() * 120, 0.6, 2, c, this.plan.world.liquid === "lava", 500, 1); }
  private dropCoin(x: number, y: number) { const t = this.newThing("coin", x, y); t.vx = (Math.random() - 0.5) * 120; t.vy = -120 - Math.random() * 100; t.on = true; }
  private drop(kind: "heart" | "stars" | "orb", x: number, y: number) { const t = this.newThing(kind, x, y); t.vx = (Math.random() - 0.5) * 60; t.vy = -140; t.on = true; }
  private newThing(kind: Thing["kind"], x: number, y: number): Thing { const t: Thing = { kind, x, y, id: -1, sec: this.sec, a: 0, b: 0, c: 0, on: false, t: 0, hp: 0, done: false, vx: 0, vy: 0 }; this.level.things.push(t); return t; }
  private addGhost() { let g: Ghost | null = null; for (let i = 0; i < this.ghosts.length; i++) if (!this.ghosts[i].on) { g = this.ghosts[i]; break; } if (!g) return; g.on = true; g.sheet = this.fig.sheets[this.anim] ?? this.fig.sheets.dash; g.f = this.frameOf(this.anim, g.sheet); g.x = this.x; g.y = this.y; g.face = this.face; g.t = 0; }
  shake(k: number) { if (this.opts.shake) this.shakeK = Math.min(1.4, this.shakeK + k); }
  private updateScarf(dt: number) {
    const s = this.scarf, ax = this.x - this.face * 2, ay = this.y - 20 + (this.anim === "crouch" ? 5 : 0);
    s[0].x = ax; s[0].y = ay;
    const wind = Math.sin(this.time * 3) * 20 - this.vx * 0.15;
    for (let i = 1; i < s.length; i++) {
      const p = s[i], vx = (p.x - p.px) * 0.9, vy = (p.y - p.py) * 0.9;
      p.px = p.x; p.py = p.y;
      p.x += vx + (wind - this.face * 30) * dt * dt * 60; p.y += vy + 140 * dt * dt * 6 + Math.sin(this.time * 9 + i) * 0.15;
    }
    for (let k = 0; k < 2; k++) for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, L = 3; b.x = a.x + (dx / d) * L; b.y = a.y + (dy / d) * L; }
  }
  private animate() {
    let a = "idle";
    if (this.hurtT > 0) a = "hurt";
    else if (this.atkT > 0) a = this.atkKind === "skill" ? "skill" : this.atkKind === "throw" ? "throw" : this.atkKind;
    else if (this.dashT > 0 || this.infernoT > 0) a = "dash";
    else if (!this.ground) a = this.wallDir && this.vy > 0 ? "wall" : this.flipT > 0 ? "flip" : this.vy < 0 ? "jump" : "fall";
    else if (Math.abs(this.vx) > 20) a = "run";
    else if (this.down) a = "crouch";
    if (a !== this.anim) { if (!(a.startsWith("slash") || a === "air" || a === "dstab" || a === "throw" || a === "skill")) this.at = 0; this.anim = a; }
    this.flipT -= 1 / 60;
  }
  private frameOf(anim: string, sh: Sheet) {
    const def = NINJA[anim];
    if (!def) return 0;
    if (def.loop) return Math.floor(this.at * (anim === "run" ? 13 : 8)) % sh.n;
    const dur = anim === "slash3" ? 0.36 : anim === "dstab" ? 0.2 : anim === "skill" ? 0.4 : anim === "throw" ? 0.18 : 0.27;
    return Math.min(sh.n - 1, Math.floor((this.at / dur) * sh.n));
  }

  // ---------------------------------------------------------------- attract mode (behind the menu)
  private attract(dt: number) {
    this.anim = "idle"; this.at += dt; this.ground = true;
    this.camX = this.x + 140 + Math.sin(this.time * 0.12) * 120; this.camY = this.y - 60;
    this.updateScarf(dt);
  }

  // ---------------------------------------------------------------- the camera
  private updateCine(dt: number) {
    const c = this.cine;
    if (!c) return;
    c.t += dt;
    if (c.kind === "intro") {
      const k = c.t / c.dur;
      if (k < 0.45) { const e = easeInOut(k / 0.45); this.cineX = lerp(c.x, this.x + 30, e); this.cineY = lerp(c.y, this.y - 40, e); this.zoomTo = 1; }
      else if (k < 0.82) { this.cineX = this.x + 10; this.cineY = this.y - 22; this.zoomTo = 1.38; }
      else { this.cineX = this.x + 40; this.cineY = this.y - 50; this.zoomTo = 1; this.barsTo = 0; }
      if (c.t >= c.dur) { this.cine = null; this.goPlay(); }
    } else {
      this.cineX = c.x; this.cineY = c.y; this.zoomTo = c.z;
      if (c.kind === "clear" && c.t > 2.2) { this.finishStage(); }
      if (c.t >= c.dur) { this.cine = null; this.zoomTo = 1; if (c.kind !== "clear") this.barsTo = 0; }
    }
  }
  private cineX = 0; private cineY = 0; private finished = false; private zoomBackT = 0; private bossWakeT = 0; private nextT = 0;
  /** timers that run on the game clock (they stop with the game and step with the tests) */
  private timers(dt: number) {
    if (this.zoomBackT > 0) { this.zoomBackT -= dt; if (this.zoomBackT <= 0) this.zoomTo = 1; }
    if (this.bossWakeT > 0) { this.bossWakeT -= dt; const b = this.boss; if (this.bossWakeT <= 0 && b && b.st === "intro") { b.st = "idle"; b.cd = 0.6; sfx("roar"); this.shake(0.8); } }
    if (this.nextT > 0) { this.nextT -= dt; if (this.nextT <= 0) this.load(this.plan.n + 1, "intro", null, true); }
  }
  private finishStage() {
    if (this.finished) return;
    this.finished = true;
    const p = this.plan;
    this.opts.onEvent({ k: "clear", n: p.n, title: p.title, kills: this.kills, coins: this.coinsStage, rescued: this.rescued, boss: p.mission === "boss", secs: Math.round(this.time) });
    this.nextT = 1.3;
  }
  private updateCamera(dt: number) {
    if (this.mode === "clear" && !this.cine && this.clearT > 2.4) this.finishStage();
    let tx: number, ty: number;
    if (this.cine) { tx = this.cineX; ty = this.cineY; }
    else if (this.mode === "attract") { tx = this.camX; ty = this.camY; }
    else {
      this.lead = damp(this.lead, this.face * 44 + this.vx * 0.12, 3, dt);
      tx = this.x + this.lead; ty = this.y - this.lift() + (this.down && this.ground ? 34 : 0);
      const b = this.boss;
      if (b && this.arena && !b.dead) { const bx = b.hidden ? (this.arena.x0 + this.arena.x1) / 2 : b.serpent ? b.hole : b.x; tx = lerp(this.x, bx, 0.45); ty = lerp(ty, this.arena.floor - this.lift() - 28, 0.5); }
    }
    const k = this.cine ? 3.2 : 7;
    this.camX = damp(this.camX, tx, k, dt);
    this.camY = damp(this.camY, ty, this.cine ? 3 : this.ground ? 5 : 2.5, dt);
    this.zoom = damp(this.zoom, this.zoomTo, 4, dt);
    this.bars = damp(this.bars, this.barsTo, 5, dt);
    this.shakeK = Math.max(0, this.shakeK - dt * 2.2);
    this.flashW = Math.max(0, this.flashW - dt * 2.5); this.flashR = Math.max(0, this.flashR - dt * 2);
    const hw = this.VW / 2, hh = this.VH / 2, Wp = this.level.cols * T, Hp = ROWS * T;
    this.camX = clamp(this.camX, hw, Wp - hw); this.camY = clamp(this.camY, hh - Math.max(0, this.VH - BASE_VH), Hp - hh);
    ear.x = this.camX; ear.y = this.camY;
  }

  // ---------------------------------------------------------------- drawing
  private draw() {
    const B = this.B, VW = this.VW, w = this.plan.world;
    const L = Math.round(this.camX - VW / 2), Tp = Math.round(this.camY - this.VH / 2);
    B.globalCompositeOperation = "source-over"; B.globalAlpha = 1;
    B.drawImage(this.sky, 0, 0);
    if (this.lightning > 0) { B.globalAlpha = this.lightning * 0.5; B.fillStyle = "#e8f0ff"; B.fillRect(0, 0, VW, this.VH); B.globalAlpha = 1; }
    this.drawStars(B);
    // parallax
    const layers = this.bg.layers;
    for (let i = 0; i < layers.length; i++) {
      const ly = layers[i];
      const yy = Math.round(BASE_VH * ly.y - LH + this.tallShift() - (Tp - (this.camRef - this.VH / 2)) * ly.f * 0.45);
      let ox = -Math.round(L * ly.f) % LW; if (ox > 0) ox -= LW;
      for (let x = ox; x < VW; x += LW) B.drawImage(ly.img, x, yy);
      if (yy + LH < this.VH) { B.fillStyle = ly.bottom; B.fillRect(0, yy + LH, VW, this.VH - yy - LH); }
      if (i === 1 && this.fogBand) B.drawImage(this.fogBand, 0, Math.round(BASE_VH * 0.55 + this.tallShift() - (Tp - (this.camRef - this.VH / 2)) * 0.3));
      if (i === 1) this.drawWeather(B, L, Tp, true);
    }
    // the ground
    const c0 = Math.floor(L / CH), c1 = Math.floor((L + VW) / CH), r0 = Math.max(0, Math.floor(Tp / CH)), r1 = Math.floor((Tp + this.VH) / CH);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) { if (cx < 0) continue; B.drawImage(this.tiles.chunk(cx, cy), cx * CH - L, cy * CH - Tp); }
    this.drawLiquid(B, L, Tp);
    this.drawThings(B, L, Tp, false);
    if (this.plan.mission === "escape") this.drawWall(B, L, Tp);
    // the cast
    for (const f of this.foes) if (Math.abs(f.x - this.camX) < VW * 0.6 + 40 && (f.active || f.role !== "wave")) this.drawFoe(B, f, L, Tp);
    if (this.boss) this.drawBoss(B, L, Tp);
    for (const g of this.ghosts) if (g.on && g.sheet) { B.globalAlpha = 0.45 * (1 - g.t / 0.28); this.blit(B, g.sheet, g.f, g.x - L, g.y - Tp, g.face, false); }
    B.globalAlpha = 1;
    if (this.cloneT > 0 && this.mode !== "attract") { B.globalAlpha = 0.55; const sh = this.fig.sheets[this.anim] ?? this.fig.sheets.idle; const f = this.frameOf(this.anim, sh); this.blit(B, sh, f, this.x - this.face * 18 - L, this.y - Tp, this.face, false, "#3a1a6a"); this.blit(B, sh, f, this.x - this.face * 36 - L, this.y - Tp, this.face, false, "#3a1a6a"); B.globalAlpha = 1; }
    if (this.mode !== "clear" || this.clearT < 2.0) this.drawHero(B, L, Tp);
    this.drawProj(B, L, Tp);
    this.drawThings(B, L, Tp, true);
    for (const p of this.parts) if (p.on && !p.add) this.drawPart(B, p, L, Tp);
    // the land's darkness, then every light on top
    if (w.dark > 0 || this.plan.variant === 1 || this.plan.mods.includes("fog")) {
      B.globalCompositeOperation = "multiply"; B.globalAlpha = Math.min(0.75, w.dark + (this.plan.variant === 1 ? 0.18 : 0) + (this.plan.mods.includes("fog") ? 0.25 : 0)); B.fillStyle = w.ambient; B.fillRect(0, 0, VW, this.VH);
      B.globalAlpha = 1; B.globalCompositeOperation = "source-over";
    }
    B.globalCompositeOperation = "lighter";
    this.drawLights(B, L, Tp);
    for (const p of this.parts) if (p.on && p.add) this.drawPart(B, p, L, Tp);
    B.globalCompositeOperation = "source-over";
    // foreground and weather
    let fx = -Math.round(L * this.bg.foreF) % LW; if (fx > 0) fx -= LW;
    const fy = this.VH - this.bg.fore.height + 40 - Math.round((Tp - (this.camRef - this.VH / 2)) * 0.2);
    for (let x = fx; x < VW; x += LW) B.drawImage(this.bg.fore, x, fy);
    this.drawWeather(B, L, Tp, false);
    if (this.plan.variant === 2) { B.globalCompositeOperation = "soft-light"; B.fillStyle = "#ff8a3a"; B.globalAlpha = 0.25; B.fillRect(0, 0, VW, this.VH); B.globalAlpha = 1; B.globalCompositeOperation = "source-over"; }
    if (this.plan.mods.includes("bloodmoon")) { B.globalCompositeOperation = "multiply"; B.fillStyle = "#ff7a6a"; B.globalAlpha = 0.35; B.fillRect(0, 0, VW, this.VH); B.globalAlpha = 1; B.globalCompositeOperation = "source-over"; }
    if (this.vig) B.drawImage(this.vig, 0, 0);
    if (this.flashR > 0) { B.fillStyle = rgba("#ff2a3a", this.flashR * 0.45); B.fillRect(0, 0, VW, this.VH); }
    if (this.flashW > 0) { B.fillStyle = rgba("#ffffff", this.flashW * 0.6); B.fillRect(0, 0, VW, this.VH); }
    // onto the screen: zoom about the centre, shake, letterbox bars
    const O = this.out, z = this.zoom, sk = this.shakeK * this.shakeK * 5;
    const sx = (Math.random() - 0.5) * sk, sy = (Math.random() - 0.5) * sk;
    const sw = VW / z, shh = this.VH / z;
    O.drawImage(this.buf, (VW - sw) / 2 + sx, (this.VH - shh) / 2 + sy, sw, shh, 0, 0, this.cv.width, this.cv.height);
    if (this.bars > 0.01) { const bh = Math.round(this.bars * this.VH * 0.11); O.fillStyle = "#000"; O.fillRect(0, 0, this.cv.width, bh); O.fillRect(0, this.cv.height - bh, this.cv.width, bh); }
  }
  /** how far above the ninja the camera looks: on a tall portrait screen it frames them low, with the sky above */
  private lift() { return this.VH > BASE_VH ? Math.round(this.VH * 0.17) : 46; }
  /** how far the backdrop moves down on a portrait screen taller than 240 */
  private tallShift() { return Math.round((this.VH - BASE_VH) * 0.6); }
  private drawStars(B: CanvasRenderingContext2D) {
    if (!this.plan.world.stars) return;
    for (let i = 0; i < 14; i++) { const x = (i * 97 + 13) % this.VW, y = (i * 53 + 7) % (this.VH * 0.5), a = 0.5 + 0.5 * Math.sin(this.time * 2 + i * 1.7); B.globalAlpha = a; B.fillStyle = "#ffffff"; B.fillRect(x, y, 1, 1); }
    B.globalAlpha = 1;
  }
  private blit(B: CanvasRenderingContext2D, sh: Sheet, f: number, x: number, y: number, face: number, white: boolean, tint?: string, rot = 0) {
    const dx = Math.round(x), dy = Math.round(y);
    const a0 = B.globalAlpha;
    for (let pass = 0; pass < (white ? 2 : 1); pass++) {
      const img = pass ? sh.white : sh.img;
      if (pass) B.globalAlpha = a0 * 0.5;
      if (face >= 0 && !rot) B.drawImage(img, f * sh.w, 0, sh.w, sh.h, dx - sh.ox, dy - sh.oy, sh.w, sh.h);
      else { B.save(); B.translate(dx, dy - (rot ? sh.h * 0.3 : 0)); if (rot) B.rotate(rot); B.scale(face >= 0 ? 1 : -1, 1); B.drawImage(img, f * sh.w, 0, sh.w, sh.h, -sh.ox, -sh.oy + (rot ? sh.h * 0.3 : 0), sh.w, sh.h); B.restore(); }
    }
    B.globalAlpha = a0;
    void tint;
  }
  /** a soft oval shadow on the ground under a fighter */
  private shadowAt(B: CanvasRenderingContext2D, x: number, y: number, w: number, L: number, Tp: number) {
    let gy = -1; for (let d = 0; d < 40; d += 4) if (this.standAt(x, y + d + 1)) { gy = Math.floor((y + d + 1) / T) * T; break; }
    if (gy < 0) return;
    const k = 1 - (gy - y) / 44, cx = Math.round(x - L), cy = Math.round(gy - Tp);
    B.fillStyle = "rgba(4,2,10,0.34)"; B.fillRect(cx - Math.round(w * k / 2), cy - 1, Math.round(w * k), 2); B.fillRect(cx - Math.round(w * k / 3), cy - 2, Math.round((w * k * 2) / 3), 1);
  }
  private drawHero(B: CanvasRenderingContext2D, L: number, Tp: number) {
    this.shadowAt(B, this.x, this.y, 16, L, Tp);
    if (this.inv > 0 && this.mode === "play" && Math.floor(this.time * 20) % 2 === 0 && this.dashT <= 0 && this.infernoT <= 0) return;
    // scarf behind
    const sc = this.hero.scarf, s = this.scarf;
    B.fillStyle = "#0b0912";
    for (let i = 1; i < s.length; i++) B.fillRect(Math.round(s[i].x - L) - 1, Math.round(s[i].y - Tp) - 1, i < s.length - 2 ? 3 : 2, 3);
    B.fillStyle = sc;
    for (let i = 1; i < s.length; i++) { B.fillRect(Math.round(s[i].x - L), Math.round(s[i].y - Tp), i < s.length - 2 ? 2 : 1, 2); B.fillRect(Math.round((s[i].x + s[i - 1].x) / 2 - L), Math.round((s[i].y + s[i - 1].y) / 2 - Tp), 2, 2); }
    const anim = this.mode === "down" ? "hurt" : this.anim;
    const sh = this.fig.sheets[anim] ?? this.fig.sheets.idle;
    const f = this.frameOf(anim, sh);
    const rot = anim === "flip" ? (1 - Math.max(0, this.flipT) / 0.42) * TAU * this.face : this.mode === "down" ? Math.min(1.4, this.modeT * 2) * -this.face : 0;
    this.blit(B, sh, f, this.x - L, this.y - Tp + (this.land > 0 ? 1 : 0), this.face, this.flashR > 0.25, undefined, rot);
    // blade smear
    const sm = this.atkKind === "air" ? "air" : this.atkKind;
    if (this.atkT > 0 && this.smear[sm]) {
      const dur = sm === "slash3" ? 0.36 : sm === "dstab" ? 0.34 : 0.27, el = dur - this.atkT, k = Math.floor((el / dur) * 5) - 1;
      if (k >= 0 && k < 4) { const sp = this.smear[sm][k]; B.save(); B.translate(Math.round(this.x - L + this.face * (sm === "slash3" ? 6 : 4)), Math.round(this.y - Tp - (sm === "dstab" ? 2 : 16))); B.scale(this.face, 1); B.drawImage(sp.img, -sp.ox + (sm === "slash3" ? sp.ox - 4 : 0), -sp.oy); B.restore(); }
    }
    if (this.whirlT > 0) { const sp = this.smear.spin[Math.floor(this.time * 16) % 4]; B.drawImage(sp.img, Math.round(this.x - L - sp.ox), Math.round(this.y - Tp - 16 - sp.oy)); }
  }
  private drawFoe(B: CanvasRenderingContext2D, f: Foe, L: number, Tp: number) {
    if (f.st === "dead" && f.deadT > 0.8) return;
    const x = f.x - L, y = f.y - Tp;
    // the lookout's cone of sight
    if (f.role === "lookout" && !f.alerted && f.alive) {
      B.fillStyle = rgba("#ffd27a", 0.12 + f.seen * 0.4);
      B.beginPath(); B.moveTo(x + f.face * 6, y - 20); B.lineTo(x + f.face * 120, y - 44); B.lineTo(x + f.face * 120, y + 2); B.closePath(); B.fill();
    }
    if (f.alive && !f.def.fly && f.st !== "hang") this.shadowAt(B, f.x, f.y, f.w + 6, L, Tp);
    if (f.elite && f.alive) { B.globalCompositeOperation = "lighter"; B.globalAlpha = 0.5 + 0.2 * Math.sin(this.time * 6); const g = glow(f.role === "general" ? "#ffd04a" : "#ff3a5a", 22); B.drawImage(g, Math.round(x - 22), Math.round(y - f.h / 2 - 22)); B.globalAlpha = 1; B.globalCompositeOperation = "source-over"; }
    const name = f.st === "dead" || f.st === "hurt" ? "hurt" : f.anim;
    const sh = f.sheet(name);
    const fr = Math.floor(f.at * (name === "walk" || name === "run" ? 10 : name === "fly" ? 9 : 6)) % sh.n;
    if (f.st === "dead") B.globalAlpha = Math.max(0, 1 - f.deadT / 0.8);
    this.blit(B, sh, f.st === "dead" ? sh.n - 1 : fr, x, y, f.face, f.flash > 0 || f.frozen > 0 && Math.floor(this.time * 4) % 2 === 0, undefined, f.st === "dead" ? f.spin : 0);
    B.globalAlpha = 1;
    if (f.kind === "spider" && f.st === "hang") { B.fillStyle = "#d8d8e8"; B.fillRect(Math.round(x), 0, 1, Math.max(0, Math.round(y - 10))); }
    if (f.frozen > 0) { B.fillStyle = rgba("#a8e8ff", 0.35); B.fillRect(Math.round(x - f.w / 2 - 2), Math.round(y - f.h - 2), f.w + 4, f.h + 4); }
    if (!f.alive) return;
    if (f.aiming && f.st === "wind" && f.kind === "gunner") { B.strokeStyle = rgba("#ff2a2a", 0.5 + 0.5 * Math.sin(this.time * 30)); B.lineWidth = 1; B.beginPath(); B.moveTo(x + Math.cos(f.aimA) * 14, y - 18 + Math.sin(f.aimA) * 14); B.lineTo(x + Math.cos(f.aimA) * 300, y - 18 + Math.sin(f.aimA) * 300); B.stroke(); }
    if (f.st === "wind" && f.kind !== "gunner") { B.fillStyle = "#ffd04a"; B.fillRect(Math.round(x) - 1, Math.round(y - f.h - 10), 2, 5); B.fillRect(Math.round(x) - 1, Math.round(y - f.h - 4), 2, 2); }
    if (f.role === "lookout" && f.seen > 0 && !f.alerted) { B.fillStyle = "#ffd04a"; B.fillRect(Math.round(x) - 1, Math.round(y - f.h - 10), 2, Math.round(5 * Math.min(1, f.seen / 0.42))); }
    if ((f.elite || f.role === "general" || f.role === "duel") && f.hp < f.maxHp) { const bw = 18; B.fillStyle = "#1a0a10"; B.fillRect(Math.round(x - bw / 2), Math.round(y - f.h - 6), bw, 2); B.fillStyle = f.role === "general" ? "#ffd04a" : "#ff3a5a"; B.fillRect(Math.round(x - bw / 2), Math.round(y - f.h - 6), Math.round((bw * f.hp) / f.maxHp), 2); }
  }
  private drawBoss(B: CanvasRenderingContext2D, L: number, Tp: number) {
    const b = this.boss!;
    // warnings first
    for (const m of b.marks) if (m.t > 0) { B.fillStyle = rgba("#ff2a3a", 0.4 + 0.4 * Math.sin(this.time * 24)); B.fillRect(Math.round(m.x - L), Math.round(m.y - Tp), Math.round(m.w), 3); }
    else if (m.h === 5 && m.t > -0.25) { B.fillStyle = b.def.proj === "ice" ? "#cfefff" : b.serpent ? "#8ad8ff" : "#d8c8b8"; for (let i = 0; i < m.w; i += 6) { const hh = 14 + ((i * 7) % 18); B.beginPath(); B.moveTo(m.x - L + i, m.y - Tp + 3); B.lineTo(m.x - L + i + 3, m.y - Tp + 3 - hh); B.lineTo(m.x - L + i + 6, m.y - Tp + 3); B.fill(); } }
    if (b.beamWarn) { B.strokeStyle = rgba("#ff3a3a", 0.6); B.lineWidth = 1; B.beginPath(); const ox = b.x - L, oy = (b.serpent ? b.y - 10 : b.y - b.h * 0.8) - Tp; B.moveTo(ox, oy); B.lineTo(ox + Math.cos(b.beamA) * 500, oy + Math.sin(b.beamA) * 500); B.stroke(); }
    if (b.hidden) return;
    if (!b.serpent) this.shadowAt(B, b.x, b.def.fly ? b.y : b.y, b.w + 20, L, Tp);
    if (b.def.tails) { const tc = b.def.tails; for (const c of b.tails) for (let i = c.length - 1; i >= 0; i--) { const r = 5 - i * 0.4; B.fillStyle = i > 4 ? "#fff4e0" : tc; B.fillRect(Math.round(c[i].x - L - r), Math.round(c[i].y - Tp - r), Math.round(r * 2), Math.round(r * 2)); } }
    if (b.serpent) {
      const sc = b.sheet("scale");
      for (let i = b.segs.length - 1; i >= 1; i--) { const s = b.segs[i]; if (s.y > b.floor + 10) continue; this.blit(B, sc, i % 2, s.x - L, s.y - Tp + 14, 1, b.flash > 0); }
      const hs = b.sheet(b.anim === "bite" ? "bite" : "head");
      if (b.y < b.floor + 20) this.blit(B, hs, 0, b.x - L, b.y - Tp + 24, b.face, b.flash > 0);
    } else {
      if (b.glow > 0) { B.globalCompositeOperation = "lighter"; B.globalAlpha = Math.min(1, b.glow); const g = glow("#ff5a3a", 50); B.drawImage(g, Math.round(b.x - L - 50), Math.round(b.y - Tp - b.h / 2 - 50)); B.globalAlpha = 1; B.globalCompositeOperation = "source-over"; }
      const sh = b.sheet(b.anim);
      const def = NINJA[b.anim];
      const fr = def && !def.loop ? Math.min(sh.n - 1, Math.floor(b.t * sh.n * 2.4)) : Math.floor(b.at * 8) % sh.n;
      if (b.dead) B.globalAlpha = Math.max(0, 1 - b.deadT / 3);
      this.blit(B, sh, fr, b.x - L, b.y - Tp, b.face, b.flash > 0);
      B.globalAlpha = 1;
    }
    if (b.beamOn) {
      const ox = b.x - L, oy = (b.serpent ? b.y - 10 : b.y - b.h * 0.8) - Tp, ex = ox + Math.cos(b.beamA) * 520, ey = oy + Math.sin(b.beamA) * 520;
      const col = b.def.proj === "spark" ? "#fff6a0" : b.serpent ? "#8ad8ff" : "#ff4a3a";
      B.globalCompositeOperation = "lighter"; B.strokeStyle = rgba(col, 0.5); B.lineWidth = 9; B.beginPath(); B.moveTo(ox, oy); B.lineTo(ex, ey); B.stroke();
      B.strokeStyle = "#ffffff"; B.lineWidth = 3; B.beginPath(); B.moveTo(ox, oy); B.lineTo(ex, ey); B.stroke(); B.globalCompositeOperation = "source-over";
    }
  }
  private drawProj(B: CanvasRenderingContext2D, L: number, Tp: number) {
    const P = this.spr.P as Record<string, Spr>;
    for (const p of this.proj) {
      if (!p.on) continue;
      const s = P[p.kind] ?? P.star;
      const x = Math.round(p.x - L), y = Math.round(p.y - Tp);
      if (x < -40 || x > this.VW + 40) continue;
      const spin = p.kind === "shuriken" || p.kind === "star" || p.kind === "rock" || p.kind === "web";
      const ang = spin ? p.spin : Math.atan2(p.vy, p.vx);
      if (p.kind === "wave") { B.drawImage(s.img, x - s.ox, y - s.oy); continue; }
      B.save(); B.translate(x, y); B.rotate(p.kind === "moonwave" || p.kind === "crescent" ? (p.vx < 0 ? Math.PI : 0) : ang); B.drawImage(s.img, -s.ox, -s.oy); B.restore();
    }
  }
  private drawThings(B: CanvasRenderingContext2D, L: number, Tp: number, front: boolean) {
    const S = this.spr, VW = this.VW;
    for (const t of this.level.things) {
      const x = t.x - L, y = t.y - Tp;
      if (x < -60 || x > VW + 60 || y < -100 || y > this.VH + 100) continue;
      const pick = t.kind === "coin" || t.kind === "heart" || t.kind === "stars" || t.kind === "orb" || t.kind === "scroll" || t.kind === "mooncoin";
      if (front !== pick) continue;
      if (t.done && t.kind !== "cage" && t.kind !== "lantern" && t.kind !== "shrine" && t.kind !== "gate") continue;
      const bob = Math.sin(this.time * 3 + t.x * 0.05) * 1.5;
      if (t.on && pick && t.id === -1) { t.vy += 600 * (1 / 60); t.x += t.vx / 60; t.y += t.vy / 60; t.vx *= 0.98; if (this.standAt(t.x, t.y + 4)) { t.vy = -t.vy * 0.35; t.y = Math.floor((t.y + 4) / T) * T - 4; if (Math.abs(t.vy) < 30) { t.vy = 0; t.on = false; } } }
      switch (t.kind) {
        case "coin": this.put(B, S.coin[Math.floor(this.time * 8 + t.x) % 4], x, y, 0, bob); break;
        case "heart": this.put(B, S.heart, x, y, 0, bob - 4); break;
        case "stars": this.put(B, S.stars, x, y, 0, bob - 4); break;
        case "orb": this.put(B, S.orb, x, y, 0, bob - 4); break;
        case "scroll": this.put(B, S.scroll, x, y, 0, bob - 6); break;
        case "mooncoin": this.put(B, S.moon, x, y, 0, bob - 6); break;
        case "cage": this.put(B, S.cage[t.done ? 1 : 0], x, y); break;
        case "lantern": this.put(B, S.lanterns[t.on ? 1 : 0], x, y); break;
        case "shrine": this.put(B, S.shrines[t.on ? 1 : 0], x, y); break;
        case "gate": this.put(B, S.gates[this.gateOpen ? 1 : 0], x, y); break;
        case "pot": this.put(B, S.pot, x, y); break;
        case "spring": this.put(B, S.spring[t.t > 0 ? 1 : 0], x, y); break;
        case "hook": this.put(B, S.hook, x, y); B.fillStyle = "#5a5a6a"; B.fillRect(Math.round(x), Math.round(y - 30), 1, 24); if (this.swing === t) { B.strokeStyle = "#d8c8a0"; B.lineWidth = 1; B.beginPath(); B.moveTo(x, y); B.lineTo(this.x - L, this.y - 14 - Tp); B.stroke(); } break;
        case "mover": this.put(B, S.mover, x, y); break;
        case "saw": B.save(); B.translate(Math.round(x), Math.round(y)); B.rotate(this.time * 12); B.drawImage(S.saw.img, -S.saw.ox, -S.saw.oy); B.restore(); break;
        case "flame": this.put(B, S.nozzle, x, y); if (t.on) { B.globalCompositeOperation = "lighter"; for (let i = 0; i < 6; i++) { const hh = 8 + i * 8, ww = 6 - i * 0.6 + Math.sin(this.time * 30 + i) * 1.5; B.fillStyle = i < 2 ? "#ffd04a" : "#ff6a1a"; B.fillRect(Math.round(x - ww / 2), Math.round(y - 6 - hh), Math.round(ww), 8); } B.globalCompositeOperation = "source-over"; } break;
        case "pendulum": { const bx = (t.vx || t.x) - L, by = (t.vy || t.y + t.a) - Tp; B.strokeStyle = "#6a6a7a"; B.lineWidth = 1; B.beginPath(); B.moveTo(x, y); B.lineTo(bx, by); B.stroke(); B.save(); B.translate(Math.round(bx), Math.round(by)); B.rotate(Math.atan2(bx - x, by - y) * -1); B.drawImage(S.pendulum.img, -S.pendulum.ox, -S.pendulum.oy); B.restore(); break; }
        case "barrier": if (this.arena && this.arena.id === t.a) { B.globalCompositeOperation = "lighter"; for (let i = 0; i < 5; i++) { B.fillStyle = rgba(i % 2 ? "#5af0ff" : "#c84aff", 0.5 + 0.3 * Math.sin(this.time * 8 + i)); B.fillRect(Math.round(x - 3 + i * 1.5), 0, 1, Math.round(y)); } B.globalCompositeOperation = "source-over"; } break;
        case "defend": this.put(B, S.defend, x, y); if (this.arena && this.arena.id === t.a) { B.fillStyle = "#1a0a10"; B.fillRect(Math.round(x - 15), Math.round(y - 60), 30, 3); B.fillStyle = "#ffd04a"; B.fillRect(Math.round(x - 15), Math.round(y - 60), Math.round(t.hp * 1.5), 3); } break;
      }
    }
    // crumbling stone
    if (!front) {
      const Lv = this.level, c0 = Math.max(0, Math.floor(L / T)), c1 = Math.min(Lv.cols - 1, Math.floor((L + VW) / T));
      for (let c = c0; c <= c1; c++) for (let r = Math.max(0, Math.floor(Tp / T)); r <= Math.min(ROWS - 1, Math.floor((Tp + this.VH) / T)); r++) {
        if (Lv.grid[r * Lv.cols + c] !== CRUMBLE) continue;
        const tm = this.crumbles.get(r * Lv.cols + c), jig = tm !== undefined && tm > 0 ? Math.round((Math.random() - 0.5) * 2) : 0;
        B.drawImage(S.crumble.img, c * T - L + jig, r * T - Tp);
      }
    }
  }
  private put(B: CanvasRenderingContext2D, s: Spr, x: number, y: number, dx = 0, dy = 0) { B.drawImage(s.img, Math.round(x - s.ox + dx), Math.round(y - s.oy + dy)); }
  private wkinds: string[] = []; private liqHi = "#ffffff";
  private drawLiquid(B: CanvasRenderingContext2D, L: number, Tp: number) {
    const w = this.plan.world; if (w.liquid === "void") return;
    const Lv = this.level, r = ROWS - 2, y = r * T - Tp;
    if (y > this.VH) return;
    const c0 = Math.max(0, Math.floor(L / T)), c1 = Math.min(Lv.cols - 1, Math.floor((L + this.VW) / T));
    B.fillStyle = w.liquidC;
    for (let c = c0; c <= c1; c++) if (Lv.grid[r * Lv.cols + c] === LIQUID) {
      const x = c * T - L;
      B.fillStyle = w.liquidC; B.fillRect(x, y + 3, T, this.VH - y);
      for (let i = 0; i < T; i += 2) { const wy = Math.round(Math.sin((c * T + i) * 0.2 + this.time * 3) * 1.5); B.fillStyle = this.liqHi; B.fillRect(x + i, y + 2 + wy, 2, 1); }
    }
  }
  private drawWall(B: CanvasRenderingContext2D, L: number, Tp: number) {
    const x = Math.round(this.wallX - L); if (x < -60) return;
    const lava = this.plan.world.liquid === "lava" || this.plan.world.id === "ember", water = this.plan.world.liquid === "water";
    const c = lava ? "#ff5a1a" : water ? "#3a8ac8" : "#1a0a2a";
    for (let i = 0; i < 40; i++) { B.fillStyle = rgba(c, 0.85 - i * 0.02); B.fillRect(x - 40 + i, 0, 1, this.VH); }
    B.fillStyle = c; B.fillRect(0, 0, Math.max(0, x - 40), this.VH);
    if (Math.random() < 0.5) { if (lava) this.fire(this.wallX + Math.random() * 6, this.camY - this.VH / 2 + Math.random() * this.VH, 1); else this.part(this.wallX, this.camY - this.VH / 2 + Math.random() * this.VH, 40, -20, 0.5, 2, water ? "#bfe8ff" : "#8a4aff", true, 0, 1); }
    void Tp;
  }
  private drawLights(B: CanvasRenderingContext2D, L: number, Tp: number) {
    const VW = this.VW, w = this.plan.world;
    if (w.orb === "moon" || w.orb === "blood" || w.orb === "eclipse") { B.globalAlpha = 0.25; const g = glow(w.orb === "blood" ? "#ff5a3a" : "#cfe4ff", 60); B.drawImage(g, Math.round(w.orbX * VW - 60), Math.round(w.orbY * this.VH - 60)); B.globalAlpha = 1; }
    for (const l of this.level.lights) {
      const x = l.x - L, y = l.y - Tp;
      if (x < -l.r || x > VW + l.r || y < -l.r || y > this.VH + l.r) continue;
      B.globalAlpha = 0.55 * (1 - l.fl + l.fl * Math.sin(this.time * 9 + l.x));
      const g = glow(l.c, l.r); B.drawImage(g, Math.round(x - l.r), Math.round(y - l.r));
    }
    B.globalAlpha = 0.5;
    const hb = glow(this.hero.look.blade ?? "#dff4ff", this.atkT > 0 ? 34 : 18); B.drawImage(hb, Math.round(this.x - L - hb.width / 2 + this.face * 8), Math.round(this.y - Tp - 18 - hb.height / 2));
    for (const p of this.proj) if (p.on) { const x = p.x - L, y = p.y - Tp; if (x < -30 || x > VW + 30) continue; const c = p.kind === "fireball" || p.kind === "rocket" || p.kind === "bomb" ? "#ff8a2a" : p.kind === "foxfire" || p.kind === "moonwave" || p.kind === "icekunai" ? "#8ad8ff" : p.kind === "orb" ? "#c84aff" : p.kind === "bullet" ? "#ffe08a" : ""; if (!c) continue; const g = glow(c, 16); B.drawImage(g, Math.round(x - 16), Math.round(y - 16)); }
    for (const t of this.level.things) if ((t.kind === "flame" && t.on) || (t.kind === "gate" && this.gateOpen)) { const x = t.x - L, y = t.y - Tp - (t.kind === "gate" ? 40 : 24); if (x < -80 || x > VW + 80) continue; const g = glow(t.kind === "gate" ? "#bfe8ff" : "#ff8a2a", t.kind === "gate" ? 60 : 28); B.drawImage(g, Math.round(x - g.width / 2), Math.round(y - g.height / 2)); }
    B.globalAlpha = 1;
  }
  private drawPart(B: CanvasRenderingContext2D, p: Part, L: number, Tp: number) {
    const k = 1 - p.t / p.life, x = Math.round(p.x - L), y = Math.round(p.y - Tp);
    if (x < -10 || x > this.VW + 10 || y < -10 || y > this.VH + 10) return;
    B.globalAlpha = p.shape === 2 ? k * 0.8 : Math.min(1, k * 1.5);
    B.fillStyle = p.c;
    const s = p.shape === 2 ? Math.max(1, Math.round(p.size * (1.4 - k * 0.6))) : p.size;
    if (p.shape === 1) { B.fillRect(x, y, 1, 1); B.fillRect(Math.round(x - p.vx * 0.012), Math.round(y - p.vy * 0.012), 1, 1); }
    else B.fillRect(x - (s >> 1), y - (s >> 1), s, s);
    B.globalAlpha = 1;
  }
  private resetWeather(p: Part, any: boolean) { p.x = Math.random() * (this.VW + 40) - 20; p.y = any ? Math.random() * this.VH : -6; p.drag = Math.random(); p.t = Math.random() * 10; }
  private drawWeather(B: CanvasRenderingContext2D, L: number, Tp: number, back: boolean) {
    const kinds = this.wkinds;
    const n = this.weather.length;
    for (let i = back ? 0 : 1; i < n; i += 2) {
      const p = this.weather[i], kind = kinds[i % kinds.length], depth = back ? 0.5 : 1.1 + p.drag * 0.4;
      p.t += 1 / 60;
      let vx = 0, vy = 0, col = "#ffffff", size = 1, add = false;
      switch (kind) {
        case "rain": vx = -60; vy = 380; col = "#a8c8e8"; break;
        case "snow": vx = Math.sin(p.t * 1.3 + i) * 14; vy = 26 + p.drag * 18; size = p.drag > 0.6 ? 2 : 1; break;
        case "petals": vx = 30 + Math.sin(p.t * 2 + i) * 22; vy = 22 + p.drag * 14; col = i % 3 ? "#ffb8d8" : "#ff8ab8"; size = 2; break;
        case "leaves": vx = 34 + Math.sin(p.t * 1.6 + i) * 30; vy = 28 + p.drag * 16; col = i % 3 ? "#e8823a" : "#c8501e"; size = 2; break;
        case "embers": vx = Math.sin(p.t * 3 + i) * 16; vy = -30 - p.drag * 30; col = i % 2 ? "#ffb04a" : "#ff6a2a"; add = true; break;
        case "ash": vx = 10 + Math.sin(p.t + i) * 8; vy = 18; col = "#8a8088"; break;
        case "fireflies": vx = Math.sin(p.t * 0.9 + i) * 12; vy = Math.cos(p.t * 0.7 + i * 2) * 10; col = "#d8ff6a"; add = true; break;
        case "spirits": vx = Math.sin(p.t * 0.8 + i) * 10; vy = -14; col = i % 2 ? "#5af0ff" : "#ff8ae8"; add = true; size = 2; break;
        case "sparks": vx = Math.sin(p.t * 4 + i) * 20; vy = -40; col = "#ffd04a"; add = true; break;
        case "mist": vx = 12; vy = 0; col = "#ffffff"; size = 6; break;
      }
      p.x += (vx / 60) * depth; p.y += (vy / 60) * depth;
      const px = ((p.x - L * (depth - 1) * 0.3) % (this.VW + 40) + this.VW + 40) % (this.VW + 40) - 20;
      if (p.y > this.VH + 8 || p.y < -10) { this.resetWeather(p, false); p.y = vy < 0 ? this.VH + 4 : -6; }
      if (add) B.globalCompositeOperation = "lighter";
      B.globalAlpha = kind === "mist" ? 0.06 : kind === "fireflies" || kind === "spirits" ? 0.5 + 0.5 * Math.sin(p.t * 3 + i) : back ? 0.5 : 0.85;
      B.fillStyle = col;
      if (kind === "rain") B.fillRect(Math.round(px), Math.round(p.y), 1, back ? 4 : 6);
      else if (kind === "mist") B.fillRect(Math.round(px) - 20, Math.round(p.y), 46, 8);
      else B.fillRect(Math.round(px), Math.round(p.y), size, size);
      B.globalAlpha = 1; B.globalCompositeOperation = "source-over";
    }
    void Tp;
  }

  // ---------------------------------------------------------------- hud and saves
  private pushHud(force: boolean) {
    if (!this.plan) return;
    const b = this.boss;
    this.opts.onHud({
      hp: Math.max(0, this.hp), maxHp: this.maxHp, stars: this.stars, maxStars: this.maxStars, energy: this.energy, coins: this.coins, stage: this.plan.n, sec: this.sec, secs: this.level.sections.length,
      mission: this.plan.mission, label: MISSION_LABEL[this.plan.mission], count: Math.min(this.count, this.plan.target), target: this.plan.target,
      boss: b && b.st !== "intro" ? { name: b.name, title: b.title, hp: b.hp / b.maxHp } : b ? { name: b.name, title: b.title, hp: 1 } : null,
      skillReady: this.energy >= 1, done: this.gateOpen, combo: this.combo,
    });
    void force;
  }
  progressNow() { return { stage: this.plan.n, sec: this.sec, count: this.count, done: [...this.done], general: this.general }; }

  // ---------------------------------------------------------------- the auto-player (tests and the card clip)
  private tap(a: Action) { this.press(a, true); this.press(a, false); }
  private botThink(dt: number) {
    this.botT -= dt; this.botJumpHold -= dt;
    const x = this.x, y = this.y;
    let move = 1;
    // the nearest live foe ahead
    let near: Foe | null = null, nd = 999;
    for (const o of this.foes) { if (!o.alive || !o.active) continue; const dx = o.x - x; if (dx < -70 || dx > 200 || Math.abs(o.y - y) > 70) continue; const ad = Math.abs(dx); if (ad < nd) { nd = ad; near = o; } }
    if (near && near.x < x && nd < 70) { this.face = -1; move = nd > 26 ? -1 : 0; if (nd < 40) this.tap("attack"); this.moveX = move; return; }
    if (this.arena && !near && !this.boss) {
      let far: Foe | null = null, fd = 1e9;
      for (const o of this.foes) if (o.alive && o.active && o.arena === this.arena.id && Math.abs(o.x - x) < fd) { fd = Math.abs(o.x - x); far = o; }
      if (far) { this.moveX = far.x > x ? 1 : -1; this.face = this.moveX; if (fd < 140 && this.throwCd <= 0 && this.stars > 0) this.tap("throw"); if (far.def.fly && fd < 50 && this.ground) { this.press("jump", true); this.botJumpHold = 0.25; } return; }
    }
    const b = this.boss;
    if (b && !b.dead && this.arena && (b.open || b.serpent)) { const bx = b.serpent && !b.open ? b.hole : b.x, dx = bx - x; this.face = dx > 0 ? 1 : -1; move = Math.abs(dx) > (b.open ? 40 : 90) ? Math.sign(dx) : 0; if (!b.open) { this.moveX = move; return; } if (Math.abs(dx) < 60) this.tap("attack"); else if (this.throwCd <= 0 && this.stars > 2) this.tap("throw"); if (this.energy >= 1) this.tap("skill"); }
    else if (near) {
      if (nd < 36) { move = nd < 10 ? -0.3 : 0; this.face = near.x > x ? 1 : -1; this.press("attack", true); this.press("attack", false); }
      else if (nd < 170 && this.throwCd <= 0 && this.stars > 3 && Math.random() < 0.08) { this.press("throw", true); this.press("throw", false); }
      if (this.energy >= 1 && nd < 100) { this.press("skill", true); this.press("skill", false); }
    }
    for (const p of this.proj) if (p.on && !p.mine && Math.abs(p.x - x) < 40 && Math.abs(p.y - (y - 14)) < 30) { this.press("attack", true); this.press("attack", false); break; }
    // terrain ahead: plan the next landing (the nearest safe floor within a double jump) and jump for it
    const col = Math.floor(x / T), row = Math.floor((y - 1) / T);
    if (this.ground) {
      this.botTarget = -1;
      const next = this.floorNear(col + 1, row);
      const blocked = next < 0 || next < row - 1 || this.badFloor(col + 1, next) || this.solidAt(x + 10, y - 20);
      if (blocked) {
        for (let c = col + 1; c <= col + 9; c++) { const r = this.floorNear(c, row); if (r >= 0 && r >= row - 7 && !this.badFloor(c, r) && !this.solidAt(c * T + 8, (r - 2) * T + 8)) { this.botTarget = c; this.botRow = r; break; } }
        const mover = this.level.things.find((t) => t.kind === "mover" && t.x > x - 10 && t.x < x + 240);
        const edge = !this.standAt(x + 9, y + 4) || this.solidAt(x + 12, y - 8) || (this.botTarget >= 0 && this.botTarget * T + 8 - x < 30);
        if (mover && this.botTarget < 0) { move = Math.abs(mover.x - x) < 40 ? 1 : 0; if (Math.abs(mover.x - x) < 30) { this.press("jump", true); this.botJumpHold = 0.2; } }
        else if (edge || this.botTarget < 0) { this.press("jump", true); this.botJumpHold = 0.32; }
      }
    } else {
      const want = this.botTarget >= 0 ? this.botTarget * T + 8 : x + 40;
      const need = this.botTarget >= 0 ? (this.botRow - 1) * T : y;
      if (this.jumps > 0 && this.vy > -40 && (need < y - 30 || (this.botTarget >= 0 && Math.abs(want - x) > 60) || (!this.standAt(x + 20, y + 40) && this.botTarget < 0) || this.solidAt(x + 12, y - 10))) { this.press("jump", false); this.press("jump", true); this.botJumpHold = 0.3; }
      else if (this.wallDir > 0 && this.vy > 0) { this.press("jump", false); this.press("jump", true); this.botJumpHold = 0.25; }
      else if (this.wallT > 0 && this.lastWall < 0) move = -1;
      if (this.botTarget >= 0 && x > want + 6 && this.vy > 0) move = 0;
      if (this.nearHook() && !this.swing && this.vy > -60) { this.press("jump", false); this.press("jump", true); }
    }
    if (this.botJumpHold <= 0) this.press("jump", false);
    if (this.swing) { move = 1; if (this.swingA > 0.45 && this.swingW > 0) { this.press("jump", false); this.press("jump", true); } }
    if (this.ground && this.dashCd <= 0 && !near && Math.random() < 0.006) this.tap("dash");
    // stuck for a long time (tests only): hop to the next safe ground
    if (this.x > this.botBest + 4) { this.botBest = this.x; this.botStuck = 0; } else this.botStuck += dt;
    if (this.botAssist && this.botStuck > 5 && !this.arena) { this.botStuck = 0; for (let c = col + 2; c < col + 60; c++) { const r = this.floorNear(c, row); if (r >= 0 && !this.badFloor(c, r)) { this.x = c * T + 8; this.y = r * T; this.vy = 0; this.botBest = this.x; break; } } }
    this.moveX = move;
  }
  botAssist = false; private botTarget = -1; private botRow = 0; private botBest = 0; private botStuck = 0;
  /** the standable row in a column nearest to a row (or -1) */
  private floorNear(c: number, row: number) {
    let best = -1, bd = 99;
    for (let r = Math.max(1, row - 9); r <= Math.min(ROWS - 3, row + 7); r++) {
      const t = this.level.grid[r * this.level.cols + c];
      if ((t === SOLID || t === ONEWAY || t === CRUMBLE) && !this.solidAt(c * T + 8, (r - 1) * T + 8) && !this.solidAt(c * T + 8, (r - 2) * T + 8)) { const d = Math.abs(r - row) + (r < row ? 0.5 : 0); if (d < bd) { bd = d; best = r; } }
    }
    return best;
  }
  private badFloor(c: number, r: number) { const t = this.level.grid[(r - 1) * this.level.cols + c]; return t === SPIKE || t === LIQUID; }
}

function variantTint(v: number) { return v === 1 ? -0.25 : v === 2 ? 0.05 : v === 3 ? -0.15 : 0; }
function vignette(W: number, H: number) {
  const c = canvas(W, H), x = ctx2d(c);
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(4,2,10,0.55)");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  return c;
}
function fogBand(W: number, fog: string) {
  const c = canvas(W, 70), x = ctx2d(c);
  const g = x.createLinearGradient(0, 0, 0, 70);
  g.addColorStop(0, rgba(fog, 0)); g.addColorStop(0.6, rgba(fog, 0.28)); g.addColorStop(1, rgba(fog, 0.38));
  x.fillStyle = g; x.fillRect(0, 0, W, 70);
  return c;
}
export { FOES };
