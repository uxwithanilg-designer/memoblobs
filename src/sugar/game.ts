// Sugarfall — the game. A 2D pixel world drawn at the screen's own resolution with chunky art pixels: the land's sky,
// drifting clouds, four parallax layers with twinkling lights and shimmering falls, the time-of-day tint and the
// weather; Pip and the land's friend on a candy ledge, the boss or the rival opposite; then the board in its biscuit
// frame, the jelly, the candies (falling with a squash, popping with a flash and a burst of pixel crumbs), the
// obstacles, and every effect on top — rocket streaks, bomb shockwaves, pixies flying in an arc, prism beams, combo
// words, score pops and candies flying up to the targets. A cinematic camera sweeps across the land when a stage
// starts, closes in on the boss when it arrives and when it strikes, punches in on the big blasts with a moment of
// slow motion, and pulls back over the land when a stage is cleared.
//
// Each stage is a run of rounds; the next round (and the next stage) starts by itself with a banner — no popups.
// Out of moves means the round is played again. The game keeps the round's targets, the boss's health, the duel's
// score and the moves, and tells the screens around it what happened through events.
import { Board, NORMAL, ROCKET_H, ROCKET_V, BOMB, PIXIE, PRISM, TREAT, FROST, CHOCO, CRATE, bestMove, resetTally, Rand, type ClearStep, type FallStep, type FxType } from "./board";
import { buildCandies, CELL, CANDY, CANDY_LIGHT, type CandyArt } from "./candies";
import { backdrop, paintSky, cloudSprites, BackdropPainter, LW, LH, type Backdrop } from "./bg";
import { heroArt, friendArt, bossArt, rivalArt, type CharArt, type Pose } from "./chars";
import { stagePlan, type StagePlan, type RoundPlan, type GoalKind, COLOR_NAME } from "./stages";
import { BOSSES } from "./worlds";
import { goalLeft, addTally, allDone, newProgress, bossAttacks, type Progress } from "./sim";
import { Planner } from "./planner";
import { SugarMusic } from "./music";
import { sfx, Ambience } from "./sound";
import { word, type Word } from "./font";
import { Pix, C } from "./pix";
import { canvas, ctx2d, clamp, lerp, easeOut, easeInOut, easeBack, rgba, shade, dither, TAU } from "./util";
import { autoQuality, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import type { Booster } from "./save";

export type Mode = "attract" | "intro" | "idle" | "swap" | "resolve" | "enemy" | "rush" | "clear" | "fail" | "loading";
export interface HudGoal { k: GoalKind; c: number; need: number; left: number }
export interface Hud {
  stage: number; round: number; rounds: number; moves: number; maxMoves: number; score: number; coins: number;
  goals: HudGoal[]; boss: { name: string; title: string; hp: number; max: number; next: number } | null;
  duel: { me: number; rival: number; c: number } | null; label: string; world: string; armed: Booster | null; busy: boolean;
}
export type GameEvent =
  | { k: "stage"; n: number; title: string; world: string; brief: string; rounds: number; resume: boolean; next: boolean; mods: string[]; concept: string }
  | { k: "round"; n: number; r: number; of: number; label: string; brief: string; moves: number; boss: string | null; duel: boolean }
  | { k: "go" }
  | { k: "goalDone"; text: string }
  | { k: "roundClear"; n: number; r: number; of: number; coins: number; specials: number; duel: boolean }
  | { k: "stageClear"; n: number; boss: boolean; coins: number; score: number }
  | { k: "fail"; n: number; r: number; duel: boolean }
  | { k: "retry" }
  | { k: "toast"; text: string; color: string }
  | { k: "save"; n: number; r: number }
  | { k: "boss"; name: string; title: string }
  | { k: "bossDown"; name: string }
  | { k: "shuffle" }
  | { k: "booster"; id: Booster; used: boolean };
export interface GameOpts {
  touch: boolean; cine: boolean; shake: boolean; hints: boolean; coins: number;
  onHud: (h: Hud) => void; onEvent: (e: GameEvent) => void; useBooster: (b: Booster) => boolean;
}
export interface Insets { top: number; bottom: number; left: number; right: number }

interface Vis {
  on: boolean; id: number; kind: number; col: number; x: number; y: number; tx: number; ty: number; vy: number; falling: boolean;
  tw: number; twDur: number; x0: number; y0: number; sx: number; sy: number; popAt: number; pop: number; madeAt: number; grow: number; wig: number;
}
interface Part { on: boolean; x: number; y: number; vx: number; vy: number; t: number; life: number; size: number; c: string; grav: number; drag: number; shape: number; add: boolean }
interface Fx { on: boolean; type: FxType | "ring" | "rain" | "spark"; x: number; y: number; tx: number; ty: number; at: number; t: number; dur: number; c: string; started: boolean; size: number }
interface Delay { on: boolean; at: number; type: number; i: number; id: number; col: number; kind: number; left: number }
interface Fly { on: boolean; x0: number; y0: number; x1: number; y1: number; t: number; dur: number; frame: number; at: number }
interface Txt { on: boolean; x: number; y: number; t: number; life: number; w: Word | null; scale: number; vy: number }

const D_POP = 1, D_COVER = 2, D_JELLY = 3, D_LOCK = 4, D_MADE = 5;
const FR = 7; // board frame thickness
const GRAV = 1700;
const WORDS = ["", "SWEET!", "TASTY!", "DELICIOUS!", "DIVINE!", "SUGAR RUSH!", "SUGAR RUSH!", "SUGAR RUSH!"];

export class Game {
  private cv: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private quality: Quality = autoQuality();
  // layout (art pixels)
  VW = 300; VH = 500; private A = 1.5; private S = 2; portrait = true; private insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
  bx = 0; by = 0; private bw = 0; private bh = 0;
  private heroX = 0; private heroY = 0; private foeX = 0; private foeY = 0; private goalX = 0; private goalY = 0;
  // art
  private art: CandyArt; private hero: CharArt; private friend: CharArt; private foe: CharArt | null = null; private clouds: HTMLCanvasElement[];
  private bd: Backdrop | null = null; private sky: HTMLCanvasElement | null = null; private boardImg: HTMLCanvasElement | null = null; private vignette: HTMLCanvasElement | null = null;
  private miniImg: HTMLCanvasElement; private miniDirty = true;
  // play
  plan!: StagePlan; rp: RoundPlan | null = null; board = new Board(); private rival: Board | null = null;
  mode: Mode = "loading"; private modeT = 0; private clock = 0;
  moves = 0; private usedMoves = 0; score = 0; coins = 0; private stageCoins = 0; private stageScore = 0;
  private prog: Progress = newProgress(); private duelMe = 0; private duelRival = 0; private bossHp = 0; private bossMax = 0;
  private attempt = 0; private stepEnd = 0; private turnSpecials = 0; private roundSpecials = 0; private cascadeWord = 0;
  private doneGoals = new Set<number>();
  // pools
  private vis: Vis[] = []; private byId = new Map<number, Vis>();
  private parts: Part[] = []; private fx: Fx[] = []; private delays: Delay[] = []; private flies: Fly[] = []; private txts: Txt[] = [];
  private weather: Part[] = [];
  // camera
  private camX = 0; private camY = 0; private zoom = 1; private zoomTo = 1; private focusX = 0; private focusY = 0; private shakeK = 0; private bars = 0; private barsTo = 0;
  private cine: { t: number; dur: number; kind: "stage" | "boss" | "clear" | "attack"; } | null = null;
  private slow = 1; private slowT = 0; private flash = 0; private flashC = "#ffffff"; private fade = 0;
  // characters
  private heroPose: Pose = "idle"; private heroPoseT = 0; private heroJump = 0; private foePose: Pose = "idle"; private foePoseT = 0; private foeHit = 0; private foeJump = 0; private blinkT = 2;
  // input
  private sel = -1; private downCell = -1; private downX = 0; private downY = 0; private armed: Booster | null = null;
  private idleT = 0; private hintA = -1; private hintB = -1;
  // loop
  private raf = 0; private last = 0; private running = false; private hudT = 0; private time = 0;
  private music = new SugarMusic(); private amb = new Ambience(); private planner = new Planner();
  private fever = false; private loadId = 0; private introUntil = 0; private boardOff = 0;
  private prep: BackdropPainter | null = null; private prepN = 0;
  bot = false; immortal = false; private botT = 0; private botNoise = new Rand(99);
  private opts: GameOpts;
  constructor(private el: HTMLElement, opts: GameOpts) {
    this.opts = opts; this.coins = opts.coins;
    this.cv = document.createElement("canvas");
    this.cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;image-rendering:pixelated;display:block;touch-action:none";
    el.appendChild(this.cv);
    this.g = ctx2d(this.cv);
    this.art = buildCandies();
    this.hero = heroArt();
    this.friend = friendArt("mint");
    this.clouds = cloudSprites();
    this.miniImg = canvas(9 * 3, 9 * 3);
    for (let i = 0; i < 120; i++) this.vis.push({ on: false, id: 0, kind: 0, col: 0, x: 0, y: 0, tx: 0, ty: 0, vy: 0, falling: false, tw: 0, twDur: 0, x0: 0, y0: 0, sx: 1, sy: 1, popAt: -1, pop: -1, madeAt: -1, grow: 1, wig: 0 });
    for (let i = 0; i < 700; i++) this.parts.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0, size: 1, c: "#fff", grav: 0, drag: 0, shape: 0, add: false });
    for (let i = 0; i < 90; i++) this.fx.push({ on: false, type: "ring", x: 0, y: 0, tx: 0, ty: 0, at: 0, t: 0, dur: 0, c: "#fff", started: false, size: 1 });
    for (let i = 0; i < 500; i++) this.delays.push({ on: false, at: 0, type: 0, i: 0, id: 0, col: 0, kind: 0, left: 0 });
    for (let i = 0; i < 48; i++) this.flies.push({ on: false, x0: 0, y0: 0, x1: 0, y1: 0, t: 0, dur: 0, frame: 0, at: 0 });
    for (let i = 0; i < 24; i++) this.txts.push({ on: false, x: 0, y: 0, t: 0, life: 0, w: null, scale: 1, vy: 0 });
    for (let i = 0; i < 90; i++) this.weather.push({ on: true, x: Math.random() * 640, y: Math.random() * 600, vx: 0, vy: 0, t: Math.random() * 10, life: 0, size: 1, c: "#fff", grav: 0, drag: Math.random(), shape: 0, add: false });
    this.bindInput();
    (window as unknown as { __sugar: Game }).__sugar = this;
  }

  // ---------------------------------------------------------------- setup and layout
  setCine(on: boolean) { this.opts.cine = on; }
  setShake(on: boolean) { this.opts.shake = on; }
  setHints(on: boolean) { this.opts.hints = on; }
  setCoins(n: number) { this.coins = n; }
  resize(w: number, h: number, insets: Insets) {
    this.insets = insets;
    this.portrait = h > w * 1.08;
    const boardArt = 9 * CELL + FR * 2 + 10;
    // css pixels per art pixel: the 9×9 board fills the width on phones held upright, the height otherwise
    this.A = this.portrait ? Math.max(1, (w - 8) / boardArt) : Math.max(1, Math.min((h - 16) / (boardArt + 6), (w - insets.left - 16) / (boardArt * 1.55)));
    const dpr = pixelRatioFor(this.quality);
    this.S = clamp(Math.round(this.A * dpr), 1, 4);
    this.VW = Math.ceil(w / this.A); this.VH = Math.ceil(h / this.A);
    this.cv.width = Math.round(this.VW * this.S); this.cv.height = Math.round(this.VH * this.S);
    this.g = ctx2d(this.cv);
    this.vignette = null;
    this.layoutBoard();
    if (this.plan) this.sky = paintSky(this.plan.world, this.plan.variant, this.VW, this.VH, this.plan.seed);
  }
  private layoutBoard() {
    const w = this.rp?.def.w ?? 9, h = this.rp?.def.h ?? 9, A = this.A, ins = this.insets;
    this.bw = w * CELL; this.bh = h * CELL;
    if (this.portrait) {
      this.bx = Math.round((this.VW - this.bw) / 2);
      const bottom = this.VH - ins.bottom / A - FR - 6;
      const topLimit = ins.top / A + 96;
      this.by = Math.round(Math.max(topLimit, Math.min(bottom - this.bh, (topLimit + bottom - this.bh) / 2 + 30)));
      this.heroX = this.bx + 22; this.heroY = this.by - FR + 2;
      this.foeX = this.bx + this.bw - 40; this.foeY = this.by - FR + 2;
      this.goalX = this.VW * 0.32; this.goalY = ins.top / A * 0.62;
    } else {
      const left = ins.left / A;
      this.bx = Math.round(Math.max(left + 70, (this.VW - this.bw) / 2 + 10));
      this.by = Math.round((this.VH - this.bh) / 2 + 2);
      // the cast stands on a ledge above the booster tray, under the targets panel
      this.heroX = Math.max(26, Math.min(left * 0.32, this.bx - 70)); this.heroY = this.VH - ins.bottom / A - 4;
      const right = this.bx + this.bw + FR;
      this.foeX = right + Math.max(34, (this.VW - right) / 2); this.foeY = this.by + this.bh * 0.62;
      this.goalX = left * 0.5; this.goalY = this.VH * 0.34;
    }
    this.focusX = this.VW / 2; this.focusY = this.VH / 2;
    // pieces jump to their cells
    for (const v of this.vis) if (v.on) { const i = this.cellOfId(v.id); if (i >= 0) { v.x = v.tx = this.cx(i); v.y = v.ty = this.cy(i); v.falling = false; v.tw = 0; } }
    this.miniDirty = true;
  }
  cx(i: number) { return this.bx + (i % this.board.w) * CELL + CELL / 2; }
  cy(i: number) { return this.by + Math.floor(i / this.board.w) * CELL + CELL / 2; }
  private cellOfId(id: number) { for (let i = 0; i < this.board.n; i++) if (this.board.id[i] === id) return i; return -1; }
  private pan(x: number) { return clamp((x - this.VW / 2) / (this.VW * 0.5), -0.85, 0.85); }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); this.music.resume(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.music.pause(); }
  dispose() { this.stop(); this.music.dispose(); this.planner.dispose(); this.cv.remove(); }
  private loop = (now: number) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.frame(dt);
    this.raf = requestAnimationFrame(this.loop);
  };
  /** one step of the game and a draw (also used by the tests and the clip recorder) */
  frame(dtReal: number) {
    this.time += dtReal;
    if (this.slowT > 0) { this.slowT -= dtReal; if (this.slowT <= 0) this.slow = 1; }
    const dt = dtReal * this.slow;
    this.clock += dt; this.modeT += dt;
    this.updateFlow(dt);
    this.updateVis(dt);
    this.runDelays();
    this.updateFx(dt);
    this.updateCamera(dtReal);
    this.updateChars(dt);
    if (this.mode !== "attract" && this.mode !== "loading") this.amb.update(dtReal);
    this.hudT -= dtReal; if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud(); }
    this.draw();
  }

  // ---------------------------------------------------------------- stages and rounds
  /** show a land behind the home screen */
  attract(n: number) {
    this.loadId++;
    this.setStage(n);
    this.rp = null; this.rival = null;
    for (const v of this.vis) v.on = false; this.byId.clear();
    this.mode = "attract"; this.modeT = 0;
    this.zoom = this.zoomTo = 1; this.bars = this.barsTo = 0; this.cine = null;
    this.music.title(this.plan.world, n);
    this.planner.ask(n, 0);
  }
  private setStage(n: number) {
    this.plan = stagePlan(n);
    const w = this.plan.world;
    this.bd = this.prep && this.prepN === n ? this.prep.result() : backdrop(w, this.plan.variant, this.plan.seed);
    this.prep = null;
    this.sky = paintSky(w, this.plan.variant, this.VW, this.VH, this.plan.seed);
    this.friend = friendArt(w.friend);
    this.amb.set(w.amb);
    for (const p of this.weather) { p.x = Math.random() * this.VW; p.y = Math.random() * this.VH; }
  }
  /** start (or resume) a stage at a round */
  async play(n: number, round: number, opts: { resume?: boolean; next?: boolean } = {}) {
    const id = ++this.loadId;
    if (!this.plan || this.plan.n !== n) this.setStage(n);
    this.stageCoins = 0; this.stageScore = 0;
    this.mode = "loading"; this.modeT = 0;
    this.opts.onEvent({ k: "stage", n, title: this.plan.title, world: this.plan.world.name, brief: this.plan.brief, rounds: this.plan.rounds, resume: !!opts.resume, next: !!opts.next, mods: this.plan.mods, concept: this.plan.concept });
    if (this.opts.cine) this.startCine("stage", 2.6);
    await this.beginRound(round, id);
  }
  private async beginRound(r: number, id = this.loadId) {
    const rp = await this.planner.plan(this.plan.n, r);
    if (id !== this.loadId) return;
    if (this.attempt > 0) rp.def = { ...rp.def, seed: rp.def.seed + this.attempt * 101 };
    this.rp = rp;
    this.board.load(rp.def); this.board.wants = rp.wants;
    this.rival = null;
    if (rp.duel) { this.rival = new Board(); this.rival.load(rp.def); this.rival.wants = rp.wants; this.miniDirty = true; }
    this.moves = rp.moves; this.usedMoves = 0; this.prog = newProgress(); this.doneGoals.clear(); this.roundSpecials = 0;
    this.duelMe = 0; this.duelRival = 0;
    this.bossMax = this.bossHp = rp.boss ? rp.goals.find((g) => g.k === "boss")?.need ?? rp.boss.hp : 0;
    this.foe = rp.boss ? bossArt(rp.boss.id) : rp.duel ? rivalArt() : null;
    this.foePose = "idle"; this.foeHit = 0;
    this.layoutBoard();
    this.boardImg = this.paintBoard();
    // every candy drops in, column by column
    for (const v of this.vis) v.on = false; this.byId.clear();
    for (let i = 0; i < this.board.n; i++) {
      if (!this.board.id[i]) continue;
      const v = this.newVis(this.board.id[i], this.board.kind[i], this.board.col[i]);
      const x = i % this.board.w, y = Math.floor(i / this.board.w);
      v.x = v.tx = this.cx(i); v.ty = this.cy(i);
      const lift = this.cine && this.cine.kind === "stage" ? 1250 : this.cine ? 700 : 0;
      v.y = this.by - CELL * (this.board.h - y + 1) - x * 10 - Math.random() * 6 - lift;
      v.falling = true; v.vy = 0;
    }
    this.mode = "intro"; this.modeT = 0;
    this.introUntil = this.clock + Math.max(1.1, this.cine ? this.cine.dur - this.cine.t + 0.1 : 0);
    const kind = rp.boss ? "boss" : rp.duel ? "duel" : rp.finale ? "finale" : "round";
    this.music.round(this.plan, r, kind);
    this.planner.ask(this.plan.n, r + 1 < this.plan.rounds ? r + 1 : 0);
    if (r + 1 >= this.plan.rounds) this.planner.ask(this.plan.n + 1, 0);
    this.opts.onEvent({ k: "round", n: this.plan.n, r, of: this.plan.rounds, label: rp.label, brief: rp.brief, moves: rp.moves, boss: rp.boss ? BOSSES[rp.boss.id].name : null, duel: !!rp.duel });
    this.opts.onEvent({ k: "save", n: this.plan.n, r });
    sfx(r === 0 ? "stageStart" : "roundStart");
    if (rp.boss) {
      this.opts.onEvent({ k: "boss", name: BOSSES[rp.boss.id].name, title: BOSSES[rp.boss.id].title });
      if (this.opts.cine) { this.startCine("boss", 2.2); this.introUntil = Math.max(this.introUntil, this.clock + 2.3); }
      sfx("bossIntro", { delay: 0.3 }); sfx("bossRoar", { delay: 1.1 });
      this.foeJump = 1;
    }
    this.pushHud();
  }

  // ---------------------------------------------------------------- the flow of a turn
  private updateFlow(dt: number) {
    if (this.mode === "intro") {
      if (this.clock >= this.introUntil && this.allSettled()) { this.mode = "idle"; this.modeT = 0; this.opts.onEvent({ k: "go" }); this.idleT = 0; }
    } else if (this.mode === "idle") {
      this.idleT += dt;
      if (this.opts.hints && this.idleT > 6 && this.hintA < 0 && !this.bot) { const m = bestMove(this.board, 1); if (m) { this.hintA = m[0]; this.hintB = m[1]; sfx("hint", { gain: 0.6 }); } }
      if (this.bot) { this.botT += dt; if (this.botT > 0.45) { this.botT = 0; const m = bestMove(this.board, 1, this.botNoise); if (m) this.trySwap(m[0], m[1]); } }
      // in a stage's last round, paint the next land a layer at a time while the player thinks
      if (this.rp && this.rp.r === this.plan.rounds - 1 && this.idleT > 0.7) {
        if (!this.prep || this.prepN !== this.plan.n + 1) { const np = stagePlan(this.plan.n + 1); this.prep = new BackdropPainter(np.world, np.variant, np.seed); this.prepN = np.n; }
        else if (!this.prep.done && this.idleT > 1 + this.time % 0.3) this.prep.step();
      }
    } else if (this.mode === "swap") {
      if (this.allSettled()) { this.mode = "resolve"; this.nextStep(); }
    } else if (this.mode === "resolve" || this.mode === "rush") {
      if (this.clock >= this.stepEnd && this.allSettled()) this.nextStep();
    } else if (this.mode === "enemy") {
      if (this.clock >= this.stepEnd && this.allSettled()) this.afterEnemy();
    } else if (this.mode === "clear") {
      if (this.modeT > 2.6) this.nextRound();
    } else if (this.mode === "fail") {
      if (this.modeT > 4.6) this.retryRound();
    }
  }
  private allSettled() { for (const v of this.vis) if (v.on && (v.falling || v.tw > 0 || v.pop >= 0 || v.popAt >= 0)) return false; for (const f of this.flies) if (f.on) return false; return true; }

  /** the player (or the auto-player) swaps two cells */
  trySwap(a: number, b: number) {
    if (this.mode !== "idle" || a < 0 || b < 0 || a === b) return false;
    this.hintA = this.hintB = -1; this.idleT = 0; this.sel = -1;
    const va = this.byId.get(this.board.id[a]), vb = this.byId.get(this.board.id[b]);
    if (!this.board.validSwap(a, b)) {
      if (va && vb) { this.tween(va, this.cx(b), this.cy(b), 0.1, true); this.tween(vb, this.cx(a), this.cy(a), 0.1, true); }
      sfx("nope", { pan: this.pan(this.cx(a)) });
      this.heroReact("worry", 0.6);
      return false;
    }
    this.board.trySwap(a, b);
    if (va) this.tween(va, this.cx(b), this.cy(b), 0.13);
    if (vb) this.tween(vb, this.cx(a), this.cy(a), 0.13);
    sfx("swap", { pan: this.pan(this.cx(a)) });
    if (!this.immortal) this.moves--;
    this.usedMoves++;
    this.turnSpecials = 0; this.cascadeWord = 0;
    this.mode = "swap"; this.modeT = 0;
    return true;
  }
  private nextStep() {
    const s = this.board.step();
    if (!s) { this.endTurn(); return; }
    if (s.kind === "clear") this.playClear(s); else this.playFall(s);
  }
  private playClear(s: ClearStep) {
    let maxD = 0, sumX = 0, sumY = 0, nPop = 0;
    for (const p of s.pops) {
      maxD = Math.max(maxD, p.delay);
      this.later(D_POP, p.delay, p.i, p.id, p.col, p.kind, 0);
      sumX += this.cx(p.i); sumY += this.cy(p.i); nPop++;
    }
    for (const c of s.covers) { this.later(D_COVER, c.delay, c.i, 0, 0, c.kind, c.left); maxD = Math.max(maxD, c.delay); }
    for (const j of s.jelly) this.later(D_JELLY, j.delay, j.i, 0, 0, 0, j.left);
    for (const l of s.locks) this.later(D_LOCK, 0, l, 0, 0, 0, 0);
    for (const m of s.made) { this.later(D_MADE, m.delay, m.i, m.id, m.col, m.kind, 0); maxD = Math.max(maxD, m.delay); this.turnSpecials++; this.roundSpecials++; }
    let big = 0;
    for (const f of s.fx) {
      this.addFx(f.type, f.i, f.to, f.col, f.delay);
      maxD = Math.max(maxD, f.delay + (f.type === "pixie" ? 0.5 : 0.2));
      if (f.type === "megabomb" || f.type === "wipe" || f.type === "convert" || f.type === "triple") big = 2; else if (f.type === "bomb" || f.type === "cross" || f.type === "prism") big = Math.max(big, 1);
    }
    // goals, boss damage, duel count from this step
    addTally(this.prog, this.board.tally); resetTally(this.board.tally);
    this.score += s.score; this.stageScore += s.score;
    if (this.rp?.duel) this.duelMe = this.prog.colors[this.rp.duel.c];
    if (this.rp?.boss) {
      const was = this.bossHp; this.bossHp = Math.max(0, this.bossMax - this.prog.dmg);
      if (this.bossHp < was) { this.foeHit = 0.35; this.foePose = "hurt"; this.foePoseT = 0.5; if (nPop) sfx("bossHit", { pan: this.pan(this.foeX), delay: maxD * 0.5 }); this.spawnBossBeam(sumX / Math.max(1, nPop), sumY / Math.max(1, nPop)); }
    }
    // sound: pops climbing with the cascade
    if (nPop) {
      sfx(s.cascade % 2 ? "pop2" : "pop", { rate: Math.min(1.8, 1 + s.cascade * 0.08), pan: this.pan(sumX / nPop) });
      if (nPop > 8) sfx("pop2", { rate: 1.2 + s.cascade * 0.06, delay: maxD * 0.6, gain: 0.7 });
    }
    if (s.cascade >= 1 && s.cascade > this.cascadeWord) {
      this.cascadeWord = s.cascade;
      const k = Math.min(WORDS.length - 1, s.cascade);
      this.addWord(WORDS[k], this.bx + this.bw / 2, this.by + this.bh * 0.42, k);
      sfx(`sweet${Math.min(5, k)}`, { delay: 0.05 });
      if (k >= 2) this.heroReact("happy", 1.2);
    }
    if (nPop >= 3) this.addScore(s.score, sumX / nPop, sumY / nPop);
    if (big) {
      this.shake(big === 2 ? 7 : 4);
      if (big === 2 && this.opts.cine) { this.slow = 0.4; this.slowT = 0.3; this.punch(1.06, sumX / Math.max(1, nPop), sumY / Math.max(1, nPop)); this.flash = 0.5; this.flashC = "#ffffff"; }
    }
    this.stepEnd = this.clock + maxD + 0.3;
    this.checkGoals();
  }
  private playFall(s: FallStep) {
    for (const m of s.moves) { const v = this.byId.get(m.id); if (v) { v.tx = this.cx(m.to); v.ty = this.cy(m.to); v.falling = true; } }
    const topRow = new Int16Array(this.board.w).fill(-1);
    for (let x = 0; x < this.board.w; x++) for (let y = 0; y < this.board.h; y++) if (this.board.mask[y * this.board.w + x]) { topRow[x] = y; break; }
    for (const sp of s.spawns) {
      const v = this.newVis(sp.id, sp.kind, sp.col);
      const x = sp.i % this.board.w;
      v.x = v.tx = this.cx(sp.i); v.ty = this.cy(sp.i);
      if (sp.above < 0) { v.y = v.ty; v.grow = 0; v.falling = false; }
      else { v.y = this.by + (topRow[x] - 1 - sp.above) * CELL + CELL / 2 - 4; v.falling = true; v.vy = 60; }
    }
    for (const e of s.exits) {
      const v = this.byId.get(e.id);
      if (v) { this.flyTo(v.x, v.y, this.art.treat); v.on = false; this.byId.delete(e.id); }
      sfx("treatLand", { pan: this.pan(this.cx(e.i)) });
      this.burst(this.cx(e.i), this.cy(e.i) + 8, "#ff3b5c", 14, 90);
    }
    this.stepEnd = this.clock + 0.05;
    if (s.exits.length) this.checkGoals();
  }
  private endTurn() {
    const rp = this.rp; if (!rp) return;
    if (this.mode === "rush") { this.finishRound(); return; }
    // chocolate creeps
    const spread = this.board.spreadChoco();
    if (spread) { sfx("chocoSpread", { pan: this.pan(this.cx(spread[1])) }); this.removeVisAt(spread[1]); this.burst(this.cx(spread[1]), this.cy(spread[1]), "#6a3a1e", 10, 50); }
    this.checkGoals();
    if (allDone(this.board, rp.goals, this.prog) && !rp.duel) { this.winRound(); return; }
    if (rp.boss && this.bossHp <= 0) { this.winRound(); return; }
    // the boss strikes back every few moves
    if (rp.boss && this.usedMoves % rp.boss.every === 0 && this.moves > 0) { this.bossStrike(); return; }
    if (rp.sourRain && this.usedMoves % rp.sourRain === 0 && this.moves > 0) { this.dropObstacles("frost", 2, 1, this.VW / 2, -10); this.mode = "enemy"; this.stepEnd = this.clock + 0.8; return; }
    if (rp.duel && this.rival) { this.rivalTurn(); return; }
    this.afterEnemy();
  }
  private afterEnemy() {
    const rp = this.rp; if (!rp) return;
    if (rp.duel && this.moves <= 0) { if (this.duelMe > this.duelRival) this.winRound(); else this.failRound(); return; }
    if (this.moves <= 0 && !this.immortal) { this.failRound(); return; }
    if (!this.board.hasMove()) {
      const mv = this.board.shuffle();
      for (const m of mv) { const v = this.byId.get(m.id); if (v) this.tween(v, this.cx(m.to), this.cy(m.to), 0.45); }
      sfx("shuffle"); this.opts.onEvent({ k: "shuffle" });
    }
    this.mode = "idle"; this.modeT = 0; this.idleT = 0;
    const low = this.moves <= 5 && !rp.duel;
    if (low !== this.fever) { this.fever = low; this.music.fever(low); if (low) { sfx("movesLow"); this.heroReact("worry", 1.5); } }
  }
  private checkGoals() {
    const rp = this.rp; if (!rp) return;
    rp.goals.forEach((g, gi) => {
      if (g.k === "duel" || this.doneGoals.has(gi)) return;
      if (goalLeft(this.board, g, this.prog) === 0) {
        this.doneGoals.add(gi);
        sfx("goalDone");
        this.opts.onEvent({ k: "goalDone", text: g.k === "color" ? `${COLOR_NAME[g.c]} done!` : g.k === "boss" ? "Boss down!" : "Target done!" });
      }
    });
  }

  // ---------------------------------------------------------------- the rival and the boss
  private rivalTurn() {
    const rv = this.rival!, rp = this.rp!;
    const m = bestMove(rv, rp.duel!.skill, this.botNoise);
    if (m && rv.trySwap(m[0], m[1])) {
      rv.resolve();
      this.duelRival += rv.tally.colors[rp.duel!.c];
      if (!rv.hasMove()) rv.shuffle();
      this.miniDirty = true;
      sfx("rivalMove", { pan: this.pan(this.foeX), delay: 0.25 });
      this.foeJump = 1; this.foePose = rv.tally.colors[rp.duel!.c] >= 3 ? "happy" : "idle"; this.foePoseT = 0.8;
      if (rv.tally.colors[rp.duel!.c] >= 4) sfx("rivalTaunt", { delay: 0.5 });
    }
    this.mode = "enemy"; this.stepEnd = this.clock + 0.55;
  }
  private bossStrike() {
    const rp = this.rp!, b = rp.boss!;
    const kinds = bossAttacks(b.id), kind = kinds[Math.floor(this.usedMoves / b.every) % kinds.length];
    this.foePose = "attack"; this.foePoseT = 1.1; this.foeJump = 1;
    sfx("bossCast", { pan: this.pan(this.foeX) });
    if (this.opts.cine) this.startCine("attack", 1.0);
    this.dropObstacles(kind, b.count, b.hpObs, this.foeX, this.foeY - 30);
    this.mode = "enemy"; this.stepEnd = this.clock + 1.1;
  }
  private dropObstacles(kind: "frost" | "lock" | "choco" | "crate", count: number, hp: number, fromX: number, fromY: number) {
    const cells = this.board.addObstacles(kind, count, hp);
    cells.forEach((i, k) => {
      if (kind !== "lock") this.removeVisAt(i, true);
      const f = this.addFx("spark", -1, -1, -1, 0.15 + k * 0.1);
      if (f) { f.x = fromX; f.y = fromY; f.tx = this.cx(i); f.ty = this.cy(i); f.dur = 0.45; f.c = kind === "choco" ? "#8a4a2a" : kind === "lock" ? "#ff2a4a" : kind === "crate" ? "#c88a48" : "#bfe8ff"; }
    });
    sfx("bossAttack", { delay: 0.55 });
    this.shake(3);
  }
  private spawnBossBeam(x: number, y: number) {
    const f = this.addFx("spark", -1, -1, -1, 0.1);
    if (f) { f.x = x; f.y = y; f.tx = this.foeX; f.ty = this.foeY - 30; f.dur = 0.35; f.c = "#ffe45f"; f.size = 2; }
  }

  // ---------------------------------------------------------------- winning and losing
  private winRound() {
    const rp = this.rp!;
    if (rp.boss) { sfx("bossDown"); this.foePose = "hurt"; this.foePoseT = 3; this.opts.onEvent({ k: "bossDown", name: BOSSES[rp.boss.id].name }); this.flash = 0.7; this.shake(8); }
    if (rp.duel) sfx("duelWin");
    this.heroReact("happy", 3); this.heroJump = 1;
    sfx("cheer", { delay: 0.2 }); sfx("friendCheer", { delay: 0.45 });
    // the sugar rush: every move left becomes a rocket
    const left = Math.min(this.moves, 12);
    if (left > 0 && !rp.duel) {
      const cand: number[] = [];
      for (let i = 0; i < this.board.n; i++) if (this.board.kind[i] === NORMAL && !this.board.lock[i]) cand.push(i);
      const pick: number[] = [];
      for (let k = 0; k < left && cand.length; k++) pick.push(cand.splice(Math.floor(Math.random() * cand.length), 1)[0]);
      this.addWord("SUGAR RUSH!", this.bx + this.bw / 2, this.by + this.bh * 0.4, 6);
      const st = this.board.detonate(pick, 0.12, ROCKET_H);
      this.mode = "rush"; this.modeT = 0;
      this.playClear(st);
      pick.forEach((i, k) => sfx("rushRocket", { delay: k * 0.12, pan: this.pan(this.cx(i)), rate: 1 + k * 0.03 }));
      this.coins += left; this.stageCoins += left;
      return;
    }
    this.finishRound();
  }
  private finishRound() {
    const rp = this.rp!;
    const coins = 10 + Math.floor(this.plan.n / 10) + (rp.boss ? 40 : 0) + (rp.duel ? 15 : 0);
    this.coins += coins; this.stageCoins += coins;
    this.mode = "clear"; this.modeT = 0;
    sfx("roundClear");
    this.confetti(70);
    this.opts.onEvent({ k: "roundClear", n: this.plan.n, r: rp.r, of: rp.of, coins, specials: this.roundSpecials, duel: !!rp.duel });
    this.attempt = 0;
    if (rp.r + 1 >= this.plan.rounds) {
      // the stage is done: the camera pulls back over the land
      if (this.opts.cine) this.startCine("clear", 2.6);
      sfx("stageClear", { delay: 0.4 });
      this.opts.onEvent({ k: "stageClear", n: this.plan.n, boss: !!rp.boss, coins: this.stageCoins, score: this.stageScore });
    }
  }
  private nextRound() {
    const rp = this.rp!;
    if (this.fever) { this.fever = false; this.music.fever(false); }
    if (rp.r + 1 < this.plan.rounds) { this.mode = "loading"; void this.beginRound(rp.r + 1); return; }
    // next stage starts by itself
    this.fade = 1;
    sfx("nextStage");
    void this.play(this.plan.n + 1, 0, { next: true });
  }
  private failRound() {
    const rp = this.rp!;
    this.mode = "fail"; this.modeT = 0;
    sfx(rp.duel ? "duelLose" : "outOfMoves");
    this.heroReact("worry", 4);
    if (rp.duel) { this.foePose = "happy"; this.foePoseT = 3; }
    this.opts.onEvent({ k: "fail", n: this.plan.n, r: rp.r, duel: !!rp.duel });
  }
  /** five more moves (bought with a booster) instead of replaying the round */
  moreMoves() {
    if (this.mode !== "fail" || !this.rp || this.rp.duel) return false;
    if (!this.opts.useBooster("moves")) return false;
    this.moves += 5; this.mode = "idle"; this.modeT = 0;
    sfx("buy"); this.opts.onEvent({ k: "booster", id: "moves", used: true });
    return true;
  }
  retryRound() {
    if (!this.rp) return;
    this.attempt++;
    this.mode = "loading";
    this.opts.onEvent({ k: "retry" });
    void this.beginRound(this.rp.r);
  }
  restartStage() { this.attempt = 0; void this.play(this.plan.n, 0); }

  // ---------------------------------------------------------------- boosters
  arm(b: Booster | null) { this.armed = this.armed === b ? null : b; this.sel = -1; sfx("select"); }
  private useArmed(i: number) {
    const b = this.armed; if (!b || this.mode !== "idle") return;
    if (b === "shuffle") return;
    if (!this.board.mask[i]) return;
    if (!this.opts.useBooster(b)) { this.armed = null; return; }
    this.armed = null;
    this.opts.onEvent({ k: "booster", id: b, used: true });
    const st = this.board.detonate([i], 0, b === "rocket" ? ROCKET_H : 0);
    this.turnSpecials = 0; this.cascadeWord = 0;
    this.mode = "resolve";
    if (b === "hammer") { this.addFx("bomb", i, i, -1, 0); sfx("crate", { rate: 0.8 }); this.shake(3); }
    this.playClear(st);
  }
  shuffleBooster() {
    if (this.mode !== "idle" || !this.opts.useBooster("shuffle")) return;
    const mv = this.board.shuffle();
    for (const m of mv) { const v = this.byId.get(m.id); if (v) this.tween(v, this.cx(m.to), this.cy(m.to), 0.45); }
    sfx("shuffle"); this.opts.onEvent({ k: "booster", id: "shuffle", used: true });
  }

  // ---------------------------------------------------------------- input
  private bindInput() {
    const cell = (e: PointerEvent) => {
      const r = this.cv.getBoundingClientRect();
      const ax = ((e.clientX - r.left) / r.width) * this.VW, ay = ((e.clientY - r.top) / r.height) * this.VH;
      // undo the camera
      const wx = (ax - this.focusX) / this.zoom + this.focusX, wy = (ay - this.focusY) / this.zoom + this.focusY;
      const x = Math.floor((wx - this.bx) / CELL), y = Math.floor((wy - this.by) / CELL);
      if (!this.board.n || x < 0 || y < 0 || x >= this.board.w || y >= this.board.h) return -1;
      const i = y * this.board.w + x;
      return this.board.mask[i] ? i : -1;
    };
    this.cv.addEventListener("pointerdown", (e) => {
      if (this.mode !== "idle" || this.bot) return;
      const i = cell(e);
      if (i < 0) { this.sel = -1; return; }
      if (this.armed) { this.useArmed(i); return; }
      try { this.cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
      this.downCell = i; this.downX = e.clientX; this.downY = e.clientY;
      if (this.sel >= 0 && this.sel !== i && this.board.adjacent(this.sel, i)) { const a = this.sel; this.sel = -1; this.downCell = -1; this.trySwap(a, i); return; }
      this.sel = this.board.swappable(i) ? i : -1;
      if (this.sel >= 0) sfx("select", { pan: this.pan(this.cx(i)) });
    });
    this.cv.addEventListener("pointermove", (e) => {
      if (this.downCell < 0 || this.mode !== "idle") return;
      const r = this.cv.getBoundingClientRect(), k = (CELL * r.width) / this.VW;
      const dx = e.clientX - this.downX, dy = e.clientY - this.downY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < k * 0.4) return;
      const a = this.downCell, w = this.board.w;
      let b = -1;
      if (Math.abs(dx) > Math.abs(dy)) b = dx > 0 ? ((a % w) < w - 1 ? a + 1 : -1) : ((a % w) > 0 ? a - 1 : -1);
      else b = dy > 0 ? (a + w < this.board.n ? a + w : -1) : (a - w >= 0 ? a - w : -1);
      this.downCell = -1;
      if (b >= 0 && this.board.mask[b]) { this.sel = -1; this.trySwap(a, b); }
    });
    const up = () => { this.downCell = -1; };
    this.cv.addEventListener("pointerup", up); this.cv.addEventListener("pointercancel", up);
  }
  /** keyboard: arrows move a cursor, Space/Enter picks and swaps */
  private cursor = -1;
  key(k: string) {
    if (this.mode !== "idle" || !this.board.n) return false;
    const w = this.board.w;
    if (this.cursor < 0) this.cursor = Math.floor(this.board.n / 2);
    const move = (d: number) => { const c = this.cursor + d; if (c < 0 || c >= this.board.n) return; if (Math.abs((c % w) - (this.cursor % w)) > 1) return; this.cursor = c; if (this.sel >= 0 && this.sel !== c && this.board.adjacent(this.sel, c)) { const a = this.sel; this.sel = -1; this.trySwap(a, c); } };
    if (k === "arrowleft" || k === "a") move(-1); else if (k === "arrowright" || k === "d") move(1); else if (k === "arrowup" || k === "w") move(-w); else if (k === "arrowdown" || k === "s") move(w);
    else if (k === " " || k === "enter") { if (this.armed) this.useArmed(this.cursor); else this.sel = this.sel === this.cursor ? -1 : this.cursor; }
    else return false;
    return true;
  }

  // ---------------------------------------------------------------- pieces
  private newVis(id: number, kind: number, col: number): Vis {
    let v = this.vis.find((x) => !x.on);
    if (!v) { v = { on: false, id: 0, kind: 0, col: 0, x: 0, y: 0, tx: 0, ty: 0, vy: 0, falling: false, tw: 0, twDur: 0, x0: 0, y0: 0, sx: 1, sy: 1, popAt: -1, pop: -1, madeAt: -1, grow: 1, wig: 0 }; this.vis.push(v); }
    v.on = true; v.id = id; v.kind = kind; v.col = col; v.vy = 0; v.falling = false; v.tw = 0; v.sx = v.sy = 1; v.popAt = -1; v.pop = -1; v.madeAt = -1; v.grow = 1; v.wig = 0;
    this.byId.set(id, v);
    return v;
  }
  private removeVisAt(i: number, burst = false) {
    const id = this.board.id[i];
    for (const v of this.vis) if (v.on && Math.abs(v.tx - this.cx(i)) < 1 && Math.abs(v.ty - this.cy(i)) < 1 && (id === 0 || v.id !== id)) {
      if (burst) this.burst(v.x, v.y, CANDY[v.col] ?? "#ffffff", 6, 50);
      v.on = false; this.byId.delete(v.id);
    }
  }
  private tween(v: Vis, x: number, y: number, dur: number, back = false) {
    v.x0 = v.x; v.y0 = v.y; v.tx = x; v.ty = y; v.tw = 1e-4; v.twDur = dur; v.falling = false;
    if (back) { v.wig = 1; }
  }
  private updateVis(dt: number) {
    for (const v of this.vis) {
      if (!v.on) continue;
      if (v.tw > 0) {
        v.tw += dt / v.twDur;
        const t = Math.min(1, v.tw);
        const e = v.wig > 0 ? Math.sin(t * Math.PI) : easeInOut(t);
        if (v.wig > 0) { v.x = lerp(v.x0, v.tx, e); v.y = lerp(v.y0, v.ty, e); if (t >= 1) { v.x = v.x0; v.y = v.y0; v.tx = v.x0; v.ty = v.y0; v.wig = 0; v.tw = 0; } }
        else { v.x = lerp(v.x0, v.tx, e); v.y = lerp(v.y0, v.ty, e); if (t >= 1) { v.x = v.tx; v.y = v.ty; v.tw = 0; } }
      } else if (v.falling) {
        v.vy += GRAV * dt; v.y += v.vy * dt;
        v.x += (v.tx - v.x) * Math.min(1, dt * 16);
        if (v.y >= v.ty) {
          v.y = v.ty; v.x = v.tx; v.falling = false;
          if (v.vy > 260) { v.sy = 0.74; v.sx = 1.2; }
          v.vy = 0;
        }
      }
      v.sx += (1 - v.sx) * Math.min(1, dt * 14); v.sy += (1 - v.sy) * Math.min(1, dt * 14);
      if (v.grow < 1) v.grow = Math.min(1, v.grow + dt * 5);
      if (v.pop >= 0) { v.pop += dt / 0.26; if (v.pop >= 1) { v.on = false; this.byId.delete(v.id); } }
    }
  }

  // ---------------------------------------------------------------- scheduled hits
  private later(type: number, delay: number, i: number, id: number, col: number, kind: number, left: number) {
    const d = this.delays.find((x) => !x.on); if (!d) return;
    d.on = true; d.at = this.clock + delay; d.type = type; d.i = i; d.id = id; d.col = col; d.kind = kind; d.left = left;
    if (type === D_POP) { const v = this.byId.get(id); if (v) v.popAt = d.at; }
  }
  private runDelays() {
    for (const d of this.delays) {
      if (!d.on || this.clock < d.at) continue;
      d.on = false;
      const x = this.cx(d.i), y = this.cy(d.i);
      if (d.type === D_POP) {
        const v = this.byId.get(d.id);
        if (v) { v.popAt = -1; v.pop = 0; }
        const c = d.col >= 0 ? CANDY[d.col] : "#ffffff";
        this.burst(x, y, c, d.kind === NORMAL ? 9 : 14, 90);
        this.sparkle(x, y, 2);
        if (d.col >= 0 && this.rp) {
          const goals = this.rp.goals;
          for (let gi = 0; gi < goals.length; gi++) if ((goals[gi].k === "color" || goals[gi].k === "duel") && goals[gi].c === d.col && !this.doneGoals.has(gi)) { this.flyTo(x, y, this.art.piece(NORMAL, d.col)); break; }
        }
      } else if (d.type === D_COVER) {
        const c = d.kind === FROST ? "#e8f6ff" : d.kind === CHOCO ? "#6a3a1e" : "#c88a48";
        this.burst(x, y, c, 12, 90, true);
        sfx(d.kind === FROST ? (d.left ? "frost" : "frostBreak") : d.kind === CHOCO ? "choco" : d.left ? "crate" : "crateBreak", { pan: this.pan(x) });
        if (d.left === 0 && this.rp?.wants[d.kind === FROST ? "frost" : d.kind === CHOCO ? "choco" : "crate"]) this.flyTo(x, y, d.kind === FROST ? this.art.frost[1] : d.kind === CHOCO ? this.art.choco : this.art.crate[1]);
      } else if (d.type === D_JELLY) {
        this.burst(x, y, "#ff7ac8", 8, 60);
        sfx("jelly", { pan: this.pan(x), rate: 0.9 + Math.random() * 0.2 });
      } else if (d.type === D_LOCK) {
        this.burst(x, y, "#ff2a4a", 8, 80); this.burst(x, y, "#2a1420", 6, 70);
        sfx("lockBreak", { pan: this.pan(x) });
      } else if (d.type === D_MADE) {
        let v = this.byId.get(d.id);
        // the candy at the cell becomes the special (new id)
        if (!v) { for (const o of this.vis) if (o.on && o.pop < 0 && o.popAt < 0 && Math.abs(o.tx - x) < 1 && Math.abs(o.ty - y) < 1) { this.byId.delete(o.id); o.id = d.id; this.byId.set(d.id, o); v = o; break; } }
        if (!v) { v = this.newVis(d.id, d.kind, d.col); v.x = v.tx = x; v.y = v.ty = y; }
        v.kind = d.kind; v.col = d.col; v.madeAt = this.clock; v.sx = v.sy = 1.45;
        this.ring(x, y, d.col >= 0 ? CANDY_LIGHT[d.col] : "#ffffff", 14);
        sfx(d.kind === PRISM ? "makePrism" : d.kind === BOMB ? "makeBomb" : d.kind === PIXIE ? "makePixie" : "makeRocket", { pan: this.pan(x) });
      }
    }
  }

  // ---------------------------------------------------------------- effects
  private addFx(type: Fx["type"], i: number, to: number, col: number, delay: number): Fx | null {
    const f = this.fx.find((x) => !x.on); if (!f) return null;
    f.on = true; f.type = type; f.at = this.clock + delay; f.t = 0; f.started = false; f.size = 1;
    f.x = i >= 0 ? this.cx(i) : 0; f.y = i >= 0 ? this.cy(i) : 0; f.tx = to >= 0 ? this.cx(to) : f.x; f.ty = to >= 0 ? this.cy(to) : f.y;
    f.c = col >= 0 ? CANDY_LIGHT[col] : "#ffffff";
    f.dur = type === "pixie" ? 0.5 : type === "rocketH" || type === "rocketV" ? 0.34 : type === "cross" || type === "triple" ? 0.4 : type === "prism" || type === "convert" ? 0.6 : type === "wipe" ? 0.8 : type === "megabomb" ? 0.55 : 0.4;
    return f;
  }
  private updateFx(dt: number) {
    for (const f of this.fx) {
      if (!f.on || this.clock < f.at) continue;
      if (!f.started) {
        f.started = true;
        const p = this.pan(f.x);
        switch (f.type) {
          case "rocketH": case "rocketV": sfx("rocket", { pan: p }); break;
          case "bomb": sfx("bomb", { pan: p }); this.ring(f.x, f.y, "#ffffff", 34); this.burst(f.x, f.y, "#ffd36f", 18, 150, true); this.shake(3); break;
          case "megabomb": sfx("megabomb", { pan: p }); this.ring(f.x, f.y, "#ffffff", 64); this.burst(f.x, f.y, "#ff8a1f", 36, 220, true); break;
          case "pixie": sfx("pixie", { pan: p }); break;
          case "prism": sfx("prism", { pan: p }); this.flash = Math.max(this.flash, 0.35); this.flashC = "#fff4ff"; break;
          case "convert": sfx("convert", { pan: p }); break;
          case "cross": case "triple": sfx("cross", { pan: p }); break;
          case "wipe": sfx("wipe"); this.flash = 0.8; this.flashC = "#ffffff"; this.shake(9); break;
          default: break;
        }
      }
      f.t += dt;
      const k = f.t / f.dur;
      if (f.type === "rocketH" || f.type === "rocketV" || f.type === "cross" || f.type === "triple") {
        // sparks shed along the streak
        const d = k * this.bw;
        if (f.type !== "rocketV") { this.spark(f.x + d, f.y, f.c); this.spark(f.x - d, f.y, f.c); }
        if (f.type !== "rocketH") { this.spark(f.x, f.y + d, f.c); this.spark(f.x, f.y - d, f.c); }
      } else if (f.type === "pixie" || f.type === "spark") {
        const t = Math.min(1, k), x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t) - Math.sin(t * Math.PI) * 28;
        this.spark(x, y, f.type === "spark" ? f.c : "#ffffff");
        if (k >= 1) { this.burst(f.tx, f.ty, f.type === "spark" ? f.c : "#ffe45f", 10, 90); if (f.type === "pixie") sfx("pixieHit", { pan: this.pan(f.tx) }); }
      }
      if (k >= 1) f.on = false;
    }
    for (const p of this.parts) {
      if (!p.on) continue;
      p.t += dt; if (p.t >= p.life) { p.on = false; continue; }
      p.vy += p.grav * dt; p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (const f of this.flies) {
      if (!f.on || this.clock < f.at) continue;
      f.t += dt / f.dur;
      if (f.t >= 1) { f.on = false; sfx("goalTick", { rate: 1 + Math.random() * 0.2 }); }
    }
    for (const t of this.txts) { if (!t.on) continue; t.t += dt; t.y += t.vy * dt; t.vy *= 1 - dt * 3; if (t.t >= t.life) t.on = false; }
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.fade = Math.max(0, this.fade - dt * 1.4);
    // weather
    const wt = this.plan?.world.weather;
    for (const p of this.weather) {
      p.t += dt;
      switch (wt) {
        case "snow": p.x += Math.sin(p.t + p.drag * 6) * 12 * dt; p.y += (18 + p.drag * 22) * dt; break;
        case "rain": p.x -= 40 * dt; p.y += 260 * dt; break;
        case "bubbles": p.y -= (14 + p.drag * 20) * dt; p.x += Math.sin(p.t * 2 + p.drag * 9) * 6 * dt; break;
        case "embers": case "ash": p.y -= (16 + p.drag * 18) * dt; p.x += Math.sin(p.t + p.drag * 5) * 10 * dt; break;
        case "petals": case "leaves": p.x += (14 + p.drag * 12) * dt; p.y += (12 + p.drag * 10) * dt; break;
        case "fireflies": case "motes": case "sparkles": case "pollen": p.x += Math.sin(p.t * 0.7 + p.drag * 7) * 8 * dt; p.y += Math.cos(p.t * 0.5 + p.drag * 5) * 6 * dt; break;
        case "stars": p.x -= (4 + p.drag * 8) * dt; break;
        default: break;
      }
      if (p.y > this.VH + 4) p.y = -4; if (p.y < -6) p.y = this.VH + 4; if (p.x > this.VW + 4) p.x = -4; if (p.x < -6) p.x = this.VW + 4;
    }
  }
  private part(): Part | null { for (const p of this.parts) if (!p.on) return p; return null; }
  private burst(x: number, y: number, c: string, n: number, sp: number, chunky = false) {
    const lite = n > 10 && isPhone() && this.quality === "low" ? Math.ceil(n / 2) : n;
    for (let k = 0; k < lite; k++) {
      const p = this.part(); if (!p) return;
      const a = Math.random() * TAU, s = sp * (0.3 + Math.random() * 0.8);
      p.on = true; p.x = x + (Math.random() - 0.5) * 6; p.y = y + (Math.random() - 0.5) * 6; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - 40;
      p.t = 0; p.life = 0.35 + Math.random() * 0.4; p.size = chunky ? 2 + (Math.random() * 2 | 0) : 1 + (Math.random() * 2 | 0);
      p.c = k % 4 === 0 ? "#ffffff" : c; p.grav = 300; p.drag = 1.5; p.shape = 0; p.add = false;
    }
  }
  private sparkle(x: number, y: number, n: number) {
    for (let k = 0; k < n; k++) {
      const p = this.part(); if (!p) return;
      p.on = true; p.x = x + (Math.random() - 0.5) * 16; p.y = y + (Math.random() - 0.5) * 16; p.vx = 0; p.vy = -20;
      p.t = 0; p.life = 0.45; p.size = 2; p.c = "#ffffff"; p.grav = 0; p.drag = 0; p.shape = 1; p.add = true;
    }
  }
  private spark(x: number, y: number, c: string) {
    const p = this.part(); if (!p) return;
    p.on = true; p.x = x; p.y = y; p.vx = (Math.random() - 0.5) * 60; p.vy = (Math.random() - 0.5) * 60;
    p.t = 0; p.life = 0.25 + Math.random() * 0.2; p.size = 2; p.c = Math.random() < 0.5 ? "#ffffff" : c; p.grav = 0; p.drag = 3; p.shape = 0; p.add = true;
  }
  private ring(x: number, y: number, c: string, r: number) {
    const f = this.fx.find((q) => !q.on); if (!f) return;
    f.on = true; f.type = "ring"; f.x = x; f.y = y; f.at = this.clock; f.t = 0; f.dur = 0.35; f.c = c; f.started = true; f.size = r;
  }
  private confetti(n: number) {
    for (let k = 0; k < n; k++) {
      const p = this.part(); if (!p) return;
      p.on = true; p.x = this.bx + Math.random() * this.bw; p.y = this.by - 10 - Math.random() * 30; p.vx = (Math.random() - 0.5) * 120; p.vy = -60 - Math.random() * 140;
      p.t = 0; p.life = 1.4 + Math.random() * 0.8; p.size = 2; p.c = CANDY[k % 6]; p.grav = 220; p.drag = 1.2; p.shape = 2; p.add = false;
    }
  }
  private flyTo(x: number, y: number, frame: number) {
    const f = this.flies.find((q) => !q.on); if (!f) return;
    f.on = true; f.x0 = x; f.y0 = y; f.x1 = this.goalX; f.y1 = this.goalY; f.t = 0; f.dur = 0.55 + Math.random() * 0.2; f.frame = frame; f.at = this.clock + 0.05;
  }
  private addWord(text: string, x: number, y: number, k: number) {
    const t = this.txts.find((q) => !q.on); if (!t) return;
    const pal = [["#fff4b0", "#ff8a1f"], ["#ffe0f0", "#ff3b8a"], ["#e0fff0", "#2fd27a"], ["#e8f0ff", "#2f9bff"], ["#f4e0ff", "#a04bff"], ["#fff4b0", "#ff3b5c"], ["#ffffff", "#ff2a6a"]][k % 7];
    t.on = true; t.x = x; t.y = y; t.t = 0; t.life = 1.1; t.w = word(text, pal[0], pal[1]); t.scale = Math.min(2.6, (this.bw - 16) / Math.max(1, word(text, pal[0], pal[1]).w)); t.vy = -16;
  }
  private addScore(n: number, x: number, y: number) {
    const t = this.txts.find((q) => !q.on); if (!t) return;
    t.on = true; t.x = clamp(x, this.bx + 18, this.bx + this.bw - 18); t.y = y; t.t = 0; t.life = 0.8; t.w = word(`+${n}`, "#ffffff", "#ffd36f"); t.scale = 1; t.vy = -30;
  }
  private shake(k: number) { if (this.opts.shake) this.shakeK = Math.max(this.shakeK, k); }
  private punch(z: number, x: number, y: number) { this.zoom = z; this.focusX = x; this.focusY = y; }

  // ---------------------------------------------------------------- camera and characters
  private startCine(kind: "stage" | "boss" | "clear" | "attack", dur: number) {
    this.cine = { t: 0, dur, kind };
    this.barsTo = kind === "attack" ? 0.5 : 1;
  }
  /** a fixed framing for the clip recorder (board and boss a little closer) */
  clipCam: { x: number; y: number; z: number } | null = null;
  private updateCamera(dt: number) {
    const c = this.cine;
    let zTarget = 1, fx = this.VW / 2, fy = this.VH / 2, camTarget = 0;
    if (this.clipCam && !c) { zTarget = this.clipCam.z; fx = this.clipCam.x; fy = this.clipCam.y; }
    if (c) {
      c.t += dt;
      const k = c.t / c.dur;
      if (c.kind === "stage") { const e = easeInOut(Math.min(1, k)); zTarget = lerp(1.3, 1, e); camTarget = lerp(-240, 0, e); fy = lerp(this.VH * 0.3, this.VH / 2, e); }
      else if (c.kind === "boss") { const e = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; zTarget = 1 + 0.28 * easeOut(Math.min(1, k * 3)) * e; fx = this.foeX; fy = this.foeY - 30; }
      else if (c.kind === "attack") { zTarget = 1 + 0.08 * Math.sin(Math.min(1, k) * Math.PI); fx = this.foeX; fy = this.foeY - 20; }
      else if (c.kind === "clear") { const e = easeInOut(Math.min(1, k)); zTarget = lerp(1, 0.86, e); camTarget = lerp(0, 160, e); }
      if (c.t >= c.dur) { this.cine = null; this.barsTo = 0; }
    }
    this.zoom += (zTarget - this.zoom) * Math.min(1, dt * (c ? 3 : 6));
    this.focusX += (fx - this.focusX) * Math.min(1, dt * 4); this.focusY += (fy - this.focusY) * Math.min(1, dt * 4);
    this.camX += (camTarget + (this.mode === "attract" ? this.time * 6 : 0) - this.camX) * Math.min(1, dt * (c ? 3 : 1.5));
    this.bars += (this.barsTo - this.bars) * Math.min(1, dt * 5);
    // the board waits below the screen while the camera shows the land, then rises into place
    const sk = c && c.kind === "stage" ? c.t / c.dur : 1;
    this.boardOff = sk < 0.45 ? 1 : sk < 0.85 ? 1 - easeBack((sk - 0.45) / 0.4) : 0;
    this.shakeK = Math.max(0, this.shakeK - dt * 20);
  }
  private heroReact(p: Pose, t: number) { this.heroPose = p; this.heroPoseT = t; }
  private updateChars(dt: number) {
    this.heroPoseT -= dt; if (this.heroPoseT <= 0 && this.heroPose !== "idle") this.heroPose = "idle";
    this.foePoseT -= dt; if (this.foePoseT <= 0 && this.foePose !== "idle") this.foePose = "idle";
    this.heroJump = Math.max(0, this.heroJump - dt * 2.4); this.foeJump = Math.max(0, this.foeJump - dt * 2.4); this.foeHit = Math.max(0, this.foeHit - dt);
    this.blinkT -= dt; if (this.blinkT < -0.12) this.blinkT = 2 + Math.random() * 3;
    if (this.mode === "fail" && this.heroPose === "idle") this.heroPose = "worry";
  }

  // ---------------------------------------------------------------- HUD
  private pushHud() {
    const rp = this.rp;
    this.opts.onHud({
      stage: this.plan?.n ?? 1, round: (rp?.r ?? 0) + 1, rounds: this.plan?.rounds ?? 1, moves: this.moves, maxMoves: rp?.moves ?? 0, score: this.score, coins: this.coins,
      goals: rp ? rp.goals.map((g) => ({ k: g.k, c: g.c, need: g.need, left: g.k === "duel" ? 0 : goalLeft(this.board, g, this.prog) })) : [],
      boss: rp?.boss ? { name: BOSSES[rp.boss.id].name, title: BOSSES[rp.boss.id].title, hp: this.bossHp, max: this.bossMax, next: rp.boss.every - (this.usedMoves % rp.boss.every) } : null,
      duel: rp?.duel ? { me: this.duelMe, rival: this.duelRival, c: rp.duel.c } : null,
      label: rp?.label ?? "", world: this.plan?.world.name ?? "", armed: this.armed, busy: this.mode !== "idle",
    });
  }

  // ---------------------------------------------------------------- the board's picture (frame and cells)
  private paintBoard(): HTMLCanvasElement {
    const b = this.board, W = b.w * CELL + FR * 2, H = b.h * CELL + FR * 2;
    const p = new Pix(W, H);
    const w = this.plan.world, body = C(w.frame[0]), trim = C(w.frame[1]), dark = C(shade(w.frame[0], -0.4)), lite = C(shade(w.frame[0], 0.3));
    const inside = (x: number, y: number) => { const cx = Math.floor((x - FR) / CELL), cy = Math.floor((y - FR) / CELL); return cx >= 0 && cy >= 0 && cx < b.w && cy < b.h && b.mask[cy * b.w + cx] === 1 && x >= FR && y >= FR; };
    // the frame: a rounded block round every playable cell, merged
    for (let i = 0; i < b.n; i++) if (b.mask[i]) p.rrect((i % b.w) * CELL, Math.floor(i / b.w) * CELL, CELL + FR * 2, CELL + FR * 2, FR, body);
    p.rim(lite, 0.6); p.shadow(dark, 0.5);
    // a trim line inside the frame and sugar dots on it
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (p.get(x, y) === 0 || inside(x, y)) continue;
      let d = 99; for (let k = 1; k <= 3; k++) if (inside(x + k, y) || inside(x - k, y) || inside(x, y + k) || inside(x, y - k)) { d = k; break; }
      if (d === 2) p.set(x, y, trim);
      else if (d > 3 && (x * 7 + y * 13) % 23 === 0) p.set(x, y, trim);
    }
    // the cells: a soft checker with an inner shadow at the top
    const c0 = C(w.cells[0], 238), c1 = C(w.cells[1], 238), sh = C(shade(w.cells[1], -0.12), 238);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!inside(x, y)) continue;
      const cx = Math.floor((x - FR) / CELL), cy = Math.floor((y - FR) / CELL);
      let c = (cx + cy) % 2 ? c1 : c0;
      if (!inside(x, y - 2) || !inside(x - 2, y)) c = sh;
      p.set(x, y, c);
    }
    p.outline(C(shade(w.frame[0], -0.6)));
    return p.toCanvas();
  }
  private paintMini() {
    const rv = this.rival; if (!rv) return;
    const m = this.miniImg; if (m.width !== rv.w * 3) { m.width = rv.w * 3; m.height = rv.h * 3; }
    const x = ctx2d(m);
    x.clearRect(0, 0, m.width, m.height);
    for (let i = 0; i < rv.n; i++) {
      if (!rv.mask[i]) continue;
      const k = rv.kind[i], col = rv.col[i];
      x.fillStyle = rv.cover[i] ? "#e8f0ff" : k === TREAT ? "#ff3b5c" : col >= 0 ? CANDY[col] : "#3a2a4a";
      x.fillRect((i % rv.w) * 3, Math.floor(i / rv.w) * 3, 3, 3);
    }
    this.miniDirty = false;
  }

  // ---------------------------------------------------------------- drawing
  private draw() {
    const g = this.g, S = this.S, VW = this.VW, VH = this.VH;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    if (!this.plan || !this.bd || !this.sky) { g.fillStyle = "#1a0a2a"; g.fillRect(0, 0, this.cv.width, this.cv.height); return; }
    const sh = this.shakeK > 0 ? this.shakeK : 0;
    const shx = sh ? (Math.random() - 0.5) * sh : 0, shy = sh ? (Math.random() - 0.5) * sh : 0;
    // the sky (no zoom) and the parallax layers (a little zoom, more for the near ones)
    g.setTransform(S, 0, 0, S, 0, 0);
    g.drawImage(this.sky, 0, 0, VW, VH);
    this.drawClouds();
    const bd = this.bd;
    // on phones held upright the land rises from behind the top of the board
    const groundY = this.portrait && this.mode !== "attract" ? Math.min(VH, this.by + this.bh * 0.3) : this.portrait ? VH * 0.86 : VH;
    for (let li = 0; li < bd.layers.length; li++) {
      const L = bd.layers[li];
      const z = 1 + (this.zoom - 1) * (0.3 + L.f), fx = this.focusX, fy = this.focusY;
      g.setTransform(S * z, 0, 0, S * z, S * (fx - fx * z + shx * L.f), S * (fy - fy * z + shy * L.f));
      const off = ((this.camX * L.f) % LW + LW) % LW;
      const y0 = groundY - LH + (L.float ? -VH * 0.12 * (1 - L.f) : 0) + (this.portrait ? 0 : 30 * (1 - L.f));
      for (let x = -off - LW; x < VW + LW; x += LW) g.drawImage(L.img, Math.round(x), Math.round(y0));
      if (li === bd.layers.length - 1 && groundY < VH) {
        g.fillStyle = bd.ground; g.fillRect(-20, Math.round(y0 + LH - 1), VW + 40, VH - groundY + 40);
        // the near layer's own ground texture, repeated down to the bottom of the screen
        for (let yy = Math.round(y0 + LH - 2); yy < VH; yy += 32) for (let x = -off - LW; x < VW + LW; x += LW) g.drawImage(L.img, 0, LH - 48, LW, 32, Math.round(x), yy, LW, 32);
      }
      // twinkling lights and shimmering falls
      if (L.glows.length && (bd.night || L.glows.length < 30)) {
        g.globalCompositeOperation = "lighter";
        for (const gl of L.glows) {
          g.globalAlpha = 0.18 + 0.14 * Math.sin(this.time * 2.3 + gl.x * 0.37 + li);
          g.fillStyle = gl.c;
          for (let x = -off - LW; x < VW + LW; x += LW) { const gx = x + gl.x, gy = y0 + gl.y; if (gx < -20 || gx > VW + 20) continue; g.fillRect(gx - gl.r, gy - gl.r * 0.6, gl.r * 2, gl.r * 1.2); g.fillRect(gx - gl.r * 0.6, gy - gl.r, gl.r * 1.2, gl.r * 2); }
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }
      if (L.falls.length) {
        g.fillStyle = "#ffffff"; g.globalAlpha = 0.55;
        for (const f of L.falls) for (let x = -off - LW; x < VW + LW; x += LW) for (let k = 0; k < 4; k++) { const yy = (this.time * 60 + k * f.h * 0.25) % f.h; g.fillRect(x + f.x + (k % f.w), y0 + f.y + yy, 1, 4); }
        g.globalAlpha = 1;
      }
    }
    g.setTransform(S, 0, 0, S, 0, 0);
    if (bd.tintA > 0) { g.fillStyle = rgba(bd.tint, bd.tintA * 0.35); g.fillRect(0, 0, VW, VH); }
    this.drawWeather(false);
    // the world (zoomed by the camera)
    const z = this.zoom, fx = this.focusX, fy = this.focusY;
    g.setTransform(S * z, 0, 0, S * z, S * (fx - fx * z + shx), S * (fy - fy * z + shy));
    if (this.mode === "attract") this.drawAttract();
    else {
      const off = this.boardOff * this.VH * 0.75;
      if (off) g.translate(0, off);
      this.drawChars();
      if (this.rp) this.drawBoard();
      this.drawFx();
    }
    // front weather, flash, fade and the letterbox bars (screen space)
    g.setTransform(S, 0, 0, S, 0, 0);
    this.drawWeather(true);
    if (!this.vignette) this.vignette = makeVignette(VW, VH);
    g.drawImage(this.vignette, 0, 0, VW, VH);
    if (this.flash > 0) { g.fillStyle = rgba(this.flashC, Math.min(0.8, this.flash)); g.fillRect(0, 0, VW, VH); }
    if (this.fade > 0) { g.fillStyle = rgba("#fff4fa", Math.min(1, this.fade)); g.fillRect(0, 0, VW, VH); }
    if (this.bars > 0.01) { const bh = Math.round(VH * 0.085 * this.bars); g.fillStyle = "#0a0410"; g.fillRect(0, 0, VW, bh); g.fillRect(0, VH - bh, VW, bh); }
  }
  private drawClouds() {
    const w = this.plan.world;
    if (["neon", "reef", "caverns", "cosmos", "volcano"].includes(w.id)) return;
    const g = this.g;
    g.globalAlpha = this.bd?.night ? 0.25 : 0.8;
    for (let k = 0; k < 5; k++) {
      const c = this.clouds[k % 3], sp = 4 + k * 2.2, y = this.VH * (0.06 + k * 0.07);
      const x = ((k * 173 + this.time * sp + this.camX * 0.03) % (this.VW + 140)) - 70;
      g.drawImage(c, Math.round(x), Math.round(y));
    }
    g.globalAlpha = 1;
  }
  private drawWeather(front: boolean) {
    const wt = this.plan.world.weather, g = this.g;
    const half = this.weather.length / 2;
    const col = wt === "snow" ? "#ffffff" : wt === "rain" ? "#bfe0ff" : wt === "bubbles" ? "#d8fbff" : wt === "embers" ? "#ffb347" : wt === "ash" ? "#8a8a9a" : wt === "petals" ? "#ffb3d1" : wt === "leaves" ? "#c86a9a" : wt === "fireflies" ? "#fff47a" : wt === "stars" ? "#ffffff" : wt === "pollen" ? "#fff4a0" : "#fff4d8";
    const lite = isPhone() && this.quality === "low";
    for (let k = front ? half : 0; k < (front ? this.weather.length : half); k++) {
      if (lite && k % 2) continue;
      const p = this.weather[k];
      if (wt === "fireflies" || wt === "sparkles" || wt === "motes") { g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(p.t * 2 + k)); }
      g.fillStyle = col;
      if (wt === "rain") g.fillRect(p.x, p.y, 1, 6);
      else if (wt === "bubbles") { g.fillRect(p.x - 1, p.y, 3, 1); g.fillRect(p.x - 1, p.y + 2, 3, 1); g.fillRect(p.x - 2, p.y + 1, 1, 1); g.fillRect(p.x + 2, p.y + 1, 1, 1); }
      else if (wt === "petals" || wt === "leaves") g.fillRect(p.x, p.y, 2, 1 + (k % 2));
      else g.fillRect(p.x, p.y, front ? 2 : 1, front ? 2 : 1);
      g.globalAlpha = 1;
    }
  }
  private drawAttract() {
    const g = this.g, VW = this.VW, VH = this.VH;
    // Pip and the land's friend on a candy ledge
    const gy = this.portrait ? VH * 0.54 : VH * 0.8, hx = this.portrait ? VW * 0.42 : VW * 0.72;
    this.drawLedge(hx - 34, gy, 92);
    this.drawChar(this.hero, hx, gy, this.blinkT < 0 ? "blink" : Math.sin(this.time * 1.3) > 0.85 ? "happy" : "idle", Math.abs(Math.sin(this.time * 2.2)) * 3, 1);
    this.drawChar(this.friend, hx + 36, gy, this.blinkT < -0.05 ? "blink" : "idle", Math.abs(Math.sin(this.time * 2.2 + 1.2)) * 2.5, 1);
    // a few candies floating up
    for (let k = 0; k < 7; k++) {
      const t = (this.time * 0.18 + k / 7) % 1, x = (k * 97 + 30) % VW, y = VH * (1 - t) - 20;
      g.globalAlpha = Math.sin(t * Math.PI) * 0.9;
      const f = this.art.frames[this.art.piece(NORMAL, k % 6)];
      g.drawImage(this.art.img, f.x, f.y, f.w, f.h, Math.round(x - 11), Math.round(y - 11), f.w, f.h);
    }
    g.globalAlpha = 1;
  }
  private drawLedge(x: number, y: number, w: number) {
    const g = this.g, top = this.plan.world.frame[0];
    g.fillStyle = shade(top, -0.45); g.fillRect(x, y, w, 7);
    g.fillStyle = top; g.fillRect(x, y - 1, w, 4);
    g.fillStyle = shade(top, 0.35); g.fillRect(x + 1, y - 1, w - 2, 1);
    g.fillStyle = this.plan.world.frame[1]; for (let k = 4; k < w - 2; k += 7) g.fillRect(x + k, y + 1, 2, 1);
  }
  private drawChar(a: CharArt, x: number, feet: number, pose: Pose, lift: number, scale: number, flash = 0) {
    const g = this.g, img = a.pose[pose];
    const sq = 1 + Math.sin(this.time * 3) * 0.02;
    const w = a.w * scale, h = a.h * scale * sq;
    g.drawImage(img, Math.round(x - w / 2), Math.round(feet - h - lift), Math.round(w), Math.round(h));
    if (flash > 0) { g.globalCompositeOperation = "lighter"; g.globalAlpha = flash; g.drawImage(img, Math.round(x - w / 2), Math.round(feet - h - lift), Math.round(w), Math.round(h)); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  }
  private drawChars() {
    const g = this.g;
    // the ledge the cast stands on
    if (!this.portrait) this.drawLedge(this.heroX - 26, this.heroY + 1, 92);
    const hp = this.blinkT < 0 && this.heroPose === "idle" ? "blink" : this.heroPose;
    const jump = Math.sin(this.heroJump * Math.PI) * 14 + Math.abs(Math.sin(this.time * 2.2)) * 2;
    this.drawChar(this.hero, this.heroX, this.heroY, hp, jump, 1);
    this.drawChar(this.friend, this.heroX + 36, this.heroY, this.heroPose === "happy" ? "happy" : this.blinkT < -0.05 ? "blink" : "idle", Math.sin(this.heroJump * Math.PI) * 10 + Math.abs(Math.sin(this.time * 2.2 + 1)) * 2, 1);
    if (this.foe && this.rp) {
      const boss = !!this.rp.boss;
      const fy = this.foeY, fx = this.foeX;
      const sc = boss ? (this.portrait ? 1 : 0.95) : 1;
      if (!boss && !this.portrait) this.drawLedge(fx - 30, fy + 1, 60);
      const lift = Math.sin(this.foeJump * Math.PI) * 10 + (boss ? Math.sin(this.time * 1.6) * 3 + 3 : Math.abs(Math.sin(this.time * 2.6)) * 2);
      const hitX = this.foeHit > 0 ? Math.sin(this.foeHit * 60) * 2 : 0;
      // the boss's shadow / the rival's mini board
      if (boss) { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(fx - 22, fy - 2, 44, 3); }
      this.drawChar(this.foe, fx + hitX, fy, this.foePose === "idle" && this.blinkT < -0.08 ? "blink" : this.foePose, lift, sc, this.foeHit * 1.6);
      if (this.rp.duel && this.rival) {
        if (this.miniDirty) this.paintMini();
        const m = this.miniImg, mx = this.portrait ? fx - m.width - 26 : fx - m.width / 2, my = this.portrait ? fy - m.height - 4 : fy + 8;
        g.fillStyle = "#1a0a2a"; g.fillRect(mx - 2, my - 2, m.width + 4, m.height + 4);
        g.drawImage(m, mx, my);
      }
    }
  }
  private drawBoard() {
    const g = this.g, b = this.board, art = this.art, bx = this.bx, by = this.by;
    // a soft shadow, the frame and cells
    g.fillStyle = "rgba(10,4,20,0.28)"; g.fillRect(bx - FR + 4, by - FR + 6, this.bw + FR * 2, this.bh + FR * 2);
    if (this.boardImg) g.drawImage(this.boardImg, bx - FR, by - FR);
    // jelly under the candies
    for (let i = 0; i < b.n; i++) {
      if (!b.jelly[i] || !b.mask[i]) continue;
      const f = art.frames[art.jelly[Math.min(2, b.jelly[i]) - 1]];
      g.drawImage(art.img, f.x, f.y, f.w, f.h, bx + (i % b.w) * CELL, by + Math.floor(i / b.w) * CELL, CELL, CELL);
    }
    // treat exits: little arrows under the bottom cells of each column
    if (this.rp?.wants.treat) {
      g.fillStyle = "#ff3b5c";
      for (let x = 0; x < b.w; x++) { const e = b.exitOf(x); if (e < 0) continue; const ex = this.cx(e), ey = this.cy(e) + CELL / 2 + FR - 1 + Math.sin(this.time * 5 + x) * 1; g.fillRect(ex - 2, ey, 5, 1); g.fillRect(ex - 1, ey + 1, 3, 1); g.fillRect(ex, ey + 2, 1, 1); }
    }
    // selection and hint
    if (this.sel >= 0) { const sx = bx + (this.sel % b.w) * CELL, sy = by + Math.floor(this.sel / b.w) * CELL; g.fillStyle = "rgba(255,255,255,0.45)"; g.fillRect(sx + 1, sy + 1, CELL - 2, CELL - 2); }
    if (this.cursor >= 0 && !this.opts.touch && this.mode === "idle") { const sx = bx + (this.cursor % b.w) * CELL, sy = by + Math.floor(this.cursor / b.w) * CELL; g.strokeStyle = "#ffffff"; g.lineWidth = 1; g.strokeRect(sx + 0.5, sy + 0.5, CELL - 1, CELL - 1); }
    // the candies (clipped to the board so new ones slide in from its top edge)
    g.save();
    g.beginPath(); g.rect(bx - FR + 2, by - 1, this.bw + FR * 2 - 4, this.bh + 2); g.clip();
    const hintOn = this.hintA >= 0;
    for (const v of this.vis) {
      if (!v.on || v.pop >= 0) continue;
      const fi = art.piece(v.kind, v.col), f = art.frames[fi];
      let sx = v.sx * v.grow, sy = v.sy * v.grow, ox = 0, oy = 0;
      if (hintOn && (this.board.id[this.hintA] === v.id || this.board.id[this.hintB] === v.id)) { const t = Math.sin(this.time * 14); ox = t * 1.4; sx *= 1 + Math.abs(t) * 0.06; }
      if (v.kind === PRISM || v.kind === BOMB || v.kind === PIXIE || v.kind === ROCKET_H || v.kind === ROCKET_V) { const pulse = 1 + Math.sin(this.time * 6 + v.id) * 0.05; sx *= pulse; sy *= pulse; if (v.kind === PIXIE) oy = Math.sin(this.time * 8 + v.id) * 1.2; }
      if (this.sel >= 0 && this.board.id[this.sel] === v.id) { sx *= 1.12; sy *= 1.12; }
      const w = f.w * sx, h = f.h * sy;
      g.drawImage(art.img, f.x, f.y, f.w, f.h, Math.round(v.x - w / 2 + ox), Math.round(v.y - h / 2 + (f.h - h) * 0.3 + oy), Math.round(w), Math.round(h));
      if (v.madeAt >= 0 && this.clock - v.madeAt < 0.3) { const fw = art.frames[art.white[Math.max(0, v.col)]]; g.globalAlpha = 1 - (this.clock - v.madeAt) / 0.3; g.drawImage(art.img, fw.x, fw.y, fw.w, fw.h, Math.round(v.x - w / 2), Math.round(v.y - h / 2), Math.round(w), Math.round(h)); g.globalAlpha = 1; }
    }
    g.restore();
    // popping candies (white flash, swell, shrink)
    for (const v of this.vis) {
      if (!v.on || v.pop < 0) continue;
      const t = v.pop, s = t < 0.35 ? 1 + t * 0.9 : 1.3 * (1 - (t - 0.35) / 0.65);
      const f = art.frames[art.piece(v.kind, v.col)], w = f.w * s, h = f.h * s;
      g.globalAlpha = 1 - t * 0.4;
      g.drawImage(art.img, f.x, f.y, f.w, f.h, Math.round(v.x - w / 2), Math.round(v.y - h / 2), Math.round(w), Math.round(h));
      if (t < 0.5 && v.col >= 0) { const fw = art.frames[art.white[v.col]]; g.globalAlpha = 1 - t * 2; g.drawImage(art.img, fw.x, fw.y, fw.w, fw.h, Math.round(v.x - w / 2), Math.round(v.y - h / 2), Math.round(w), Math.round(h)); }
      if (t < 0.45) { const L = 16 * (1 - t / 0.45) + 4; g.globalAlpha = 1 - t / 0.45; g.fillStyle = "#ffffff"; g.fillRect(Math.round(v.x - L), Math.round(v.y - 1), Math.round(L * 2), 2); g.fillRect(Math.round(v.x - 1), Math.round(v.y - L), 2, Math.round(L * 2)); }
      g.globalAlpha = 1;
    }
    // obstacles over the board
    for (let i = 0; i < b.n; i++) {
      if (!b.mask[i]) continue;
      const x = bx + (i % b.w) * CELL, y = by + Math.floor(i / b.w) * CELL;
      if (b.cover[i]) {
        const k = b.cover[i], fi = k === FROST ? art.frost[Math.min(3, b.hp[i]) - 1] : k === CRATE ? art.crate[Math.min(2, b.hp[i]) - 1] : art.choco;
        const f = art.frames[fi];
        g.drawImage(art.img, f.x, f.y, f.w, f.h, x, y, CELL, CELL);
      } else if (b.lock[i]) { const f = art.frames[art.lock]; g.drawImage(art.img, f.x, f.y, f.w, f.h, x, y, CELL, CELL); }
    }
  }
  private drawFx() {
    const g = this.g, art = this.art;
    g.globalCompositeOperation = "lighter";
    for (const f of this.fx) {
      if (!f.on || !f.started) continue;
      const k = Math.min(1, f.t / f.dur);
      const a = 1 - k;
      if (f.type === "rocketH" || f.type === "rocketV" || f.type === "cross" || f.type === "triple") {
        const d = easeOut(k) * (this.bw + 20);
        const thick = f.type === "triple" ? 3 : 1;
        for (let o = -thick + 1; o <= thick - 1; o += Math.max(1, thick - 1)) {
          const oo = o * CELL;
          const H = f.type !== "rocketV", V = f.type !== "rocketH";
          g.fillStyle = f.c;
          g.globalAlpha = a * 0.35;
          if (H) g.fillRect(f.x - d, f.y - 8 + oo, d * 2, 16);
          if (V) g.fillRect(f.x - 8 + oo, f.y - d, 16, d * 2);
          g.globalAlpha = a * 0.9;
          if (H) g.fillRect(f.x - d, f.y - 4 + oo, d * 2, 8);
          if (V) g.fillRect(f.x - 4 + oo, f.y - d, 8, d * 2);
          g.globalAlpha = a; g.fillStyle = "#ffffff";
          if (H) { g.fillRect(f.x - d, f.y - 1.5 + oo, d * 2, 3); g.fillRect(f.x - d - 3, f.y - 3 + oo, 6, 6); g.fillRect(f.x + d - 3, f.y - 3 + oo, 6, 6); }
          if (V) { g.fillRect(f.x - 1.5 + oo, f.y - d, 3, d * 2); g.fillRect(f.x - 3 + oo, f.y - d - 3, 6, 6); g.fillRect(f.x - 3 + oo, f.y + d - 3, 6, 6); }
        }
        g.globalAlpha = 1;
      } else if (f.type === "bomb" || f.type === "megabomb" || f.type === "ring") {
        const r = (f.type === "megabomb" ? 70 : f.type === "bomb" ? 40 : f.size) * easeOut(k);
        if (f.type !== "ring" && k < 0.35) { const fr = r * 0.8, fa = 1 - k / 0.35; g.globalAlpha = fa * 0.8; g.fillStyle = "#fff4d8"; g.fillRect(f.x - fr, f.y - fr * 0.7, fr * 2, fr * 1.4); g.fillRect(f.x - fr * 0.7, f.y - fr, fr * 1.4, fr * 2); }
        g.globalAlpha = a * 0.8; g.fillStyle = f.type === "ring" ? f.c : "#ffe8a0";
        ringPx(g, f.x, f.y, r, Math.max(1, 3 * a));
        g.globalAlpha = 1;
      } else if (f.type === "prism" || f.type === "convert" || f.type === "wipe") {
        g.globalAlpha = a * 0.5; g.fillStyle = f.c;
        const r = (f.type === "wipe" ? 200 : 120) * easeOut(k);
        ringPx(g, f.x, f.y, r, 3);
        for (let t = 0; t < 10; t++) { const an = t * (TAU / 10) + k * 2; g.fillRect(f.x + Math.cos(an) * r * 0.6 - 1, f.y + Math.sin(an) * r * 0.6 - 1, 3, 3); }
        g.globalAlpha = 1;
      } else if (f.type === "pixie") {
        const t = easeInOut(k), x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t) - Math.sin(t * Math.PI) * 28;
        g.globalCompositeOperation = "source-over";
        const fr = art.frames[art.piece(PIXIE, 0)];
        g.drawImage(art.img, fr.x, fr.y, fr.w, fr.h, Math.round(x - 8), Math.round(y - 8), 16, 16);
        g.globalCompositeOperation = "lighter";
      } else if (f.type === "spark") {
        const t = easeInOut(k), x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t) - Math.sin(t * Math.PI) * 24;
        g.globalAlpha = 0.9; g.fillStyle = f.c; g.fillRect(x - 2 * f.size, y - 2 * f.size, 4 * f.size, 4 * f.size); g.globalAlpha = 1;
        g.fillStyle = "#ffffff"; g.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    for (const p of this.parts) {
      if (!p.on || !p.add) continue;
      g.globalAlpha = 1 - p.t / p.life;
      g.fillStyle = p.c;
      if (p.shape === 1) { g.fillRect(p.x - 2, p.y, 5, 1); g.fillRect(p.x, p.y - 2, 1, 5); }
      else g.fillRect(p.x, p.y, p.size, p.size);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    for (const p of this.parts) {
      if (!p.on || p.add) continue;
      g.fillStyle = p.c;
      if (p.shape === 2) { const w = Math.abs(Math.sin(p.t * 9 + p.vx)) * 3 + 1; g.fillRect(p.x, p.y, w, 2); }
      else g.fillRect(p.x, p.y, p.size, p.size);
    }
    // candies flying to the targets
    for (const f of this.flies) {
      if (!f.on || this.clock < f.at) continue;
      const t = easeInOut(Math.min(1, f.t)), x = lerp(f.x0, f.x1, t) + Math.sin(t * Math.PI) * 30, y = lerp(f.y0, f.y1, t) - Math.sin(t * Math.PI) * 20;
      const fr = this.art.frames[f.frame], s = 1 - t * 0.4;
      g.drawImage(this.art.img, fr.x, fr.y, fr.w, fr.h, Math.round(x - fr.w * s / 2), Math.round(y - fr.h * s / 2), Math.round(fr.w * s), Math.round(fr.h * s));
    }
    // words
    for (const t of this.txts) {
      if (!t.on || !t.w) continue;
      const k = t.t / t.life, s = t.scale * (k < 0.15 ? easeBack(k / 0.15) : 1), a = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      const w = t.w.w * s, h = t.w.h * s;
      g.globalAlpha = a;
      g.drawImage(t.w.img, Math.round(t.x - w / 2), Math.round(t.y - h / 2), Math.round(w), Math.round(h));
      g.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- tests, the store art and the clip
  busy() { return this.mode !== "idle"; }
  /** a burst of real specials (rockets on n candies) — used for the store art */
  showcase(n = 5, word = "DIVINE!") {
    if (this.mode !== "idle") return false;
    const cand: number[] = [];
    for (let i = 0; i < this.board.n; i++) if (this.board.kind[i] === NORMAL && !this.board.lock[i]) cand.push(i);
    const pick: number[] = [];
    for (let k = 0; k < n && cand.length; k++) pick.push(cand.splice(Math.floor(Math.random() * cand.length), 1)[0]);
    const st = this.board.detonate(pick, 0.05, ROCKET_H);
    this.mode = "resolve"; this.turnSpecials = 0; this.cascadeWord = 0;
    this.playClear(st);
    this.addWord(word, this.bx + this.bw / 2, this.by + this.bh * 0.42, 4);
    return true;
  }
  /** pose the cast (store art) */
  poseCast(hero: Pose, foe: Pose, jump = 0) { this.heroPose = hero; this.heroPoseT = 99; this.foePose = foe; this.foePoseT = 99; this.heroJump = jump; this.foeJump = jump; }
  best() { return bestMove(this.board, 1); }
  skipIntro() { this.cine = null; this.bars = this.barsTo = 0; this.zoom = 1; this.camX = 0; for (const v of this.vis) if (v.on) { v.y = v.ty; v.x = v.tx; v.falling = false; } this.modeT = 99; }
  setFocus(x: number, y: number, z: number) { this.focusX = x; this.focusY = y; this.zoom = this.zoomTo = z; }
}

/** a pixel ring of radius r and thickness t (as filled rects; no anti-aliasing) */
function ringPx(g: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
  const n = Math.max(12, Math.floor(r * 1.6));
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU; g.fillRect(Math.round(x + Math.cos(a) * r - t / 2), Math.round(y + Math.sin(a) * r - t / 2), Math.ceil(t), Math.ceil(t)); }
}
function makeVignette(w: number, h: number) {
  const c = canvas(Math.ceil(w), Math.ceil(h)), x = ctx2d(c);
  const id = x.createImageData(c.width, c.height), d = id.data;
  for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) {
    const dx = (xx / c.width - 0.5) * 2, dy = (y / c.height - 0.5) * 2, r = Math.sqrt(dx * dx * 0.7 + dy * dy);
    const a = Math.max(0, r - 0.82) * 0.9;
    const q = Math.floor(a * 6 + dither(xx, y)) / 6;
    d[(y * c.width + xx) * 4 + 3] = Math.round(Math.min(0.42, q) * 255);
  }
  x.putImageData(id, 0, 0);
  return c;
}
