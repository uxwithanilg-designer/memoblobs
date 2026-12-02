// Pixel Snake Saga — the session: the loop, the stage flow and the camera direction.
// A stage opens with a flyover (the whole arena, then a swoop down to your snake) and a banner with its goal; boss
// stages add a boss reveal. When the goal is met: slow motion, STAGE CLEAR, a pull-back — then the next stage starts
// on its own with a "Next stage started" banner. No menus between stages, ever. Losing a heart respawns you; losing
// the last one starts the same stage over. Sounds are panned and faded by where they happen on screen.
import { audio, type Sound } from "@/lib/audio";
import { pixelRatioFor } from "@/lib/perf";
import { Camera } from "./camera";
import { Fx } from "./fx";
import { Ground } from "./ground";
import { HEROES } from "./heroes";
import { LANDS } from "./lands";
import { SagaMusic } from "./music";
import { POWER_COLORS } from "./pixel";
import { Renderer } from "./render";
import { clamp, hash } from "./rng";
import { GOAL_INFO, goalLine, stageDef, type StageDef } from "./stages";
import { World, type WorldEvent } from "./world";

export const SAGA_SFX = ["eat", "eat_big", "gem", "coin", "power", "boost", "kill", "die", "respawn", "clear", "next", "boss", "boss_hit", "boss_down", "ring", "baby", "deliver", "lasso", "meteor_warn", "meteor", "warn", "tap", "select", "crown", "restart", "whoosh"] as const;
export type SagaSfx = (typeof SAGA_SFX)[number];
export const sagaSound = (k: SagaSfx) => `a:saga_${k}` as Sound;

export interface Hud {
  n: number; title: string; land: string; goalIcon: string; goalText: string; goalLabel: string;
  progress: number; target: number; hearts: number; maxHearts: number; energy: number; boosting: boolean;
  timeLeft: number; leaders: { name: string; len: number; me: boolean }[]; powers: { kind: string; t: number; col: string }[];
  boss: { name: string; hp: number; max: number } | null; phase: Phase; len: number; contested: boolean; carrying: number;
}
export type Phase = "title" | "intro" | "play" | "dead" | "clear" | "warp";
export interface SessionOpts {
  hero: number; stage: number; title: boolean;
  onHud?: (h: Hud) => void;
  /** a stage was completed (the session moves on by itself) */
  onClear?: (def: StageDef, kills: number, coins: number) => void;
  onStageStart?: (def: StageDef) => void;
}

export class SagaSession {
  private host: HTMLElement;
  private cv: HTMLCanvasElement;
  readonly r: Renderer;
  readonly cam = new Camera();
  readonly fx = new Fx();
  private music = new SagaMusic();
  world!: World;
  private ground!: Ground;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0;
  private ro: ResizeObserver;
  private aim: number | null = null;
  private boost = false;
  private keys = new Set<string>();
  private salt = 0;
  private paused = false;
  private nearT = 0;
  private stageKills = 0;
  private bossShown = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  /** preview clips: the player's snake drives itself in every stage */
  private autoAll = false;
  hero: number;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o; this.hero = o.hero;
    this.cv = document.createElement("canvas");
    this.cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;image-rendering:pixelated";
    host.appendChild(this.cv);
    this.r = new Renderer(this.cv);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __saga?: SagaSession }).__saga = this;
  }

  private resize() {
    const b = this.host.getBoundingClientRect();
    this.r.resize(Math.max(1, b.width), Math.max(1, b.height), pixelRatioFor(this.r.quality));
    this.cam.base = 1;
  }

  // ---------------------------------------------------------------- stages
  /** build a stage; title = the menu backdrop (autopilot, no banners) */
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, this.hero, this.salt);
    this.world.auto = title || this.autoAll;
    this.world.immortal = title;
    this.ground = new Ground({ land: LANDS[d.land], land2: LANDS[d.land2], arena: d.arena, seed: hash(d.n, 99) });
    this.r.setWorld(this.world, this.ground);
    this.fx.clear();
    this.stageKills = 0;
    this.bossShown = false;
    const P = this.world.player;
    // paint the ground round the start now; the rest comes a few chunks a frame
    const vw = this.r.bw / 0.8, vh = this.r.bh / 0.8;
    this.ground.prefill(P.x - vw / 2 - 64, P.y - vh / 2 - 64, P.x + vw / 2 + 64, P.y + vh / 2 + 64);
    const L = LANDS[d.land];
    this.music.play({ seed: hash(d.n, this.salt, 7), band: L.music.band, root: L.music.root, mode: L.music.mode, bpm: L.music.bpm, mood: title ? "title" : d.boss ? "boss" : "play" });
    if (title) {
      this.phase = "title";
      this.cam.cut(P.x, P.y, 0.9);
      this.r.banner = null;
      return;
    }
    // the flyover: the whole arena, then down to the snake
    const fit = clamp(Math.min(this.r.bw, this.r.bh) / (d.arena * 2 + 160), 0.12, 0.4);
    this.cam.clearShots();
    this.cam.cut(0, 0, fit);
    this.cam.shot(0, 0, fit, 0.1, 0.9);
    this.cam.shot(P.x, P.y, 1, 1.5, 0.2);
    this.cam.bars(true);
    this.phase = "intro"; this.phaseT = 0;
    P.speedK = 0;
    this.o.onStageStart?.(d);
  }

  /** the next stage, straight away (no menu in between) */
  private nextStage() {
    this.salt = 0;
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.r.banner = { title: d.boss ? "BOSS STAGE!" : `STAGE ${n} STARTED`, sub2: d.boss ? d.title : LANDS[d.land].name, sub: goalLine(d), t: 0, dur: 3.4, color: d.boss ? "#ff5a6a" : "#7affc9", kind: "start" };
    this.sfx("next", 0.8);
  }
  private restartStage() {
    this.salt++;
    this.load(this.def.n);
    this.r.banner = { title: "STAGE RESTARTED", sub2: "Out of hearts - go again!", sub: goalLine(this.def), t: 0, dur: 3.2, color: "#ffd84a", kind: "start" };
    this.sfx("restart", 0.7);
  }
  /** jump to a stage (menus, dev hooks) */
  start(n: number) {
    this.salt = 0;
    this.load(n);
    const d = this.def;
    this.r.banner = { title: `STAGE ${n}`, sub2: d.boss ? d.title : LANDS[d.land].name, sub: goalLine(d), t: 0, dur: 3.4, color: d.boss ? "#ff5a6a" : "#ffd84a", kind: "start" };
    this.sfx("whoosh", 0.6);
  }
  setHero(i: number) { this.hero = i; }

  // ---------------------------------------------------------------- input
  setAim(a: number | null) { this.aim = a; }
  setBoost(on: boolean) { if (on && !this.boost && this.world.player.energy > 0.1) this.sfx("boost", 0.4); this.boost = on; }
  /** aim at a point on the screen (mouse): the angle from the snake's head */
  aimAt(cssX: number, cssY: number) {
    const P = this.world.player, v = this.r.view, b = this.host.getBoundingClientRect();
    const hx = ((P.x - v.x) * v.z) * (b.width / this.r.bw), hy = ((P.y - v.y) * v.z) * (b.height / this.r.bh);
    const dx = cssX - hx, dy = cssY - hy;
    if (dx * dx + dy * dy > 64) this.aim = Math.atan2(dy, dx);
  }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " "].includes(k)) {
      if (this.phase === "title") return;
      e.preventDefault();
      if (k === " ") { if (!this.boost) this.setBoost(true); return; }
      this.keys.add(k);
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === " ") this.setBoost(false);
    this.keys.delete(k);
  };
  pause(on: boolean) { this.paused = on; if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) dt = 0;
    const sdt = dt * this.cam.slow;
    this.update(sdt, dt);
    this.ground.work(this.phase === "intro" ? 7 : 3.5);
    this.r.render(this.world, this.cam, this.fx, dt, this.phase === "title");
  };

  private update(dt: number, realDt: number) {
    const w = this.world, P = w.player, d = this.def;
    this.phaseT += realDt;
    if (this.r.banner) { this.r.banner.t += realDt; if (this.r.banner.t > this.r.banner.dur) this.r.banner = null; }
    // keyboard aim
    if (this.keys.size) {
      let x = 0, y = 0;
      if (this.keys.has("arrowleft") || this.keys.has("a")) x -= 1;
      if (this.keys.has("arrowright") || this.keys.has("d")) x += 1;
      if (this.keys.has("arrowup") || this.keys.has("w")) y -= 1;
      if (this.keys.has("arrowdown") || this.keys.has("s")) y += 1;
      if (x || y) this.aim = Math.atan2(y, x);
    }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy) {
          if (d.boss && !this.bossShown && w.boss) {
            this.bossShown = true;
            const B = w.boss;
            this.cam.shot(B.x, B.y, 1.1, 0.9, 1.3);
            this.cam.shot(P.x, P.y, 1, 0.8, 0.1);
            this.r.banner = { title: d.boss.name.toUpperCase(), sub: d.boss.tier === 2 ? `Warden of ${LANDS[d.land].name}` : `Guardian of ${LANDS[d.land].name}`, t: 0, dur: 2.4, color: "#ff5a6a", kind: "info" };
            this.sfx("boss", 0.9);
            this.cam.kick(0.5);
          } else {
            this.phase = "play"; P.speedK = 1; this.cam.bars(false);
            if (!this.r.banner) this.r.banner = { title: "GO!", sub: goalLine(d), t: 0, dur: 1.6, color: "#7affc9", kind: "info" };
          }
        }
        break;
      case "dead":
        if (this.phaseT > 1.7) {
          const res = w.respawnPlayer();
          if (res === "restart") { this.restartStage(); return; }
          this.phase = "play";
          this.cam.cut(P.x, P.y, this.cam.zoom);
          this.fx.burst(P.x, P.y, 26, ["#ffffff", P.hero.acc, P.hero.body], 90, 0.7, 1, 0, true);
          this.fx.ring(P.x, P.y, 46, "#ffffff");
          const left = w.hearts;
          this.fx.text(P.x, P.y - 26, left === 1 ? "LAST HEART!" : `${left} HEARTS LEFT`, left === 1 ? "#ff6a7a" : "#ffffff", true);
          this.sfx("respawn", 0.7);
        }
        break;
      case "clear":
        if (this.phaseT > 2.6) { this.phase = "warp"; this.phaseT = 0; this.sfx("whoosh", 0.6); }
        break;
      case "warp":
        if (this.phaseT > 0.35) { this.nextStage(); return; }
        break;
    }
    // the world
    const input = { ang: this.phase === "play" ? this.aim : null, boost: this.phase === "play" && this.boost };
    if (this.phase !== "warp") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) { w.step(1 / 60, input); this.acc -= 1 / 60; steps++; this.events(); }
      if (steps === 4) this.acc = 0;
    }
    this.fx.update(dt);
    // camera
    const big = clamp(1.08 - (P.r - 5) * 0.03, 0.74, 1.08) * (P.boosting || P.boostFree > 0 ? 0.94 : 1);
    if (this.phase === "title") this.cam.update(realDt, P.x, P.y, Math.cos(P.ang) * 60, Math.sin(P.ang) * 60, 0.95);
    else this.cam.update(realDt, P.x, P.y, P.alive ? Math.cos(P.ang) * 110 : 0, P.alive ? Math.sin(P.ang) * 110 : 0, this.phase === "clear" ? 0.62 : big);
    // the edge arrow toward the goal's target
    this.r.pointer = this.phase === "play" ? this.goalPoint() : null;
    // danger glow
    const wallNear = P.alive ? Math.max(0, 1 - (w.R - Math.hypot(P.x, P.y)) / 90) : 0;
    const storm = w.stormOut > 0 ? clamp(w.stormOut / 3, 0.3, 1) : 0;
    this.r.danger += (Math.max(wallNear * 0.8, storm) - this.r.danger) * Math.min(1, realDt * 8);
    this.nearT -= realDt;
    // HUD a few times a second
    this.hudT -= realDt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.o.onHud?.(this.hud()); }
  }

  private goalPoint(): { x: number; y: number; col: string } | null {
    const w = this.world, P = w.player;
    switch (this.def.goal) {
      case "rings": { const r = w.rings[w.ringI]; return r ? { x: r.x, y: r.y, col: "#7affff" } : null; }
      case "crown": return { x: w.crown.x, y: w.crown.y, col: "#ffd84a" };
      case "rescue": return w.train.length ? { x: w.nest.x, y: w.nest.y, col: "#ffb47a" } : null;
      case "boss": return w.boss && w.boss.alive ? { x: w.boss.x, y: w.boss.y, col: "#ff5a6a" } : null;
      case "survive": return Math.hypot(P.x, P.y) > w.storm.r - 40 ? { x: 0, y: 0, col: "#d4b4ff" } : null;
      default: return null;
    }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const w = this.world, P = w.player, fx = this.fx, cam = this.cam;
    for (const e of w.events) this.onEvent(e, w, P, fx, cam);
    w.events.length = 0;
  }
  private onEvent(e: WorldEvent, w: World, P: World["player"], fx: Fx, cam: Camera) {
    const L = LANDS[this.def.land];
    switch (e.t) {
      case "eat":
        if (e.player) { this.sfx(e.big ? "eat_big" : "eat", e.big ? 0.5 : 0.28, e.x, e.y, 0.92 + Math.random() * 0.16); if (e.big) fx.burst(e.x, e.y, 5, [L.fruit.colors[0], "#ffffff"], 40, 0.35); }
        else if (Math.random() < 0.15) this.sfx("eat", 0.12, e.x, e.y, 0.8);
        break;
      case "pickup": {
        if (e.kind === "gem") { this.sfx("gem", 0.6, e.x, e.y); fx.burst(e.x, e.y, 14, ["#ffffff", "#7af0ff", "#ffd23f"], 70, 0.5, 1, 0, true); fx.text(e.x, e.y - 10, "+1", "#7af0ff"); }
        else if (e.kind === "coin") { this.sfx("coin", 0.4, e.x, e.y, 0.95 + (w.coinsGot % 6) * 0.04); fx.burst(e.x, e.y, 4, ["#ffd23f", "#fff2a0"], 40, 0.3); }
        else if (e.kind === "power" && e.power) { this.sfx("power", 0.7, e.x, e.y); fx.burst(e.x, e.y, 22, [POWER_COLORS[e.power], "#ffffff"], 90, 0.6, 1, 0, true); fx.ring(e.x, e.y, 40, POWER_COLORS[e.power]); fx.text(e.x, e.y - 14, e.power.toUpperCase() + "!", POWER_COLORS[e.power], true); }
        break;
      }
      case "kill": {
        const v = e.victim;
        if (e.player) {
          this.stageKills++;
          this.sfx("kill", 0.8, e.x, e.y);
          cam.punchIn(0.6); cam.kick(0.35); cam.slowMo(0.35, 0.35);
          fx.text(e.x, e.y - 16, this.def.goal === "hunt" ? `${w.progress}/${this.def.target}` : "KO!", "#ffd84a", true);
        } else if (Math.hypot(e.x - P.x, e.y - P.y) < 380) this.sfx("kill", 0.3, e.x, e.y, 1.2);
        fx.burst(e.x, e.y, 30, [v.hero.body, v.hero.body2, "#ffffff"], 120, 0.8, 1, 0, true);
        fx.ring(e.x, e.y, 50, v.hero.body);
        break;
      }
      case "dead":
        this.phase = "dead"; this.phaseT = 0;
        this.sfx("die", 0.9);
        cam.kick(0.8); cam.slowMo(0.3, 0.6);
        fx.burst(e.x, e.y, 46, [P.hero.body, P.hero.body2, "#ffffff", "#ff4a5a"], 150, 1, 2, 0, true);
        fx.ring(e.x, e.y, 70, "#ff4a5a");
        fx.text(e.x, e.y - 20, e.cause === "wall" ? "OUCH! THE WALL" : e.cause === "storm" ? "LOST IN THE STORM" : e.cause === "lava" ? "TOO HOT!" : e.cause === "meteor" ? "METEOR HIT!" : e.cause === "spikes" ? "SPIKED!" : "CRASH!", "#ff6a7a", true);
        break;
      case "ring": this.sfx("ring", 0.7, e.x, e.y, 1 + Math.min(0.5, e.n * 0.03)); fx.ring(e.x, e.y, 46, "#7affff"); fx.burst(e.x, e.y, 18, ["#7affff", "#ffffff"], 100, 0.5, 1, 0, true); break;
      case "ringsReset": this.sfx("warn", 0.7); this.r.banner = { title: "TIME UP!", sub: "The rings moved — start the run again", t: 0, dur: 2.4, color: "#ff8a5a", kind: "info" }; break;
      case "baby": this.sfx("baby", 0.6, e.x, e.y); fx.burst(e.x, e.y, 8, ["#ffe08a", "#ffffff"], 40, 0.4); break;
      case "deliver": this.sfx("deliver", 0.8, e.x, e.y); fx.burst(e.x, e.y, 30, ["#ffd84a", "#ff8ac4", "#ffffff"], 110, 0.8, 1, -40, true); fx.text(e.x, e.y - 22, `+${e.n} SAVED!`, "#ffd84a", true); break;
      case "lasso": this.sfx("lasso", 0.8, e.x, e.y); fx.ring(e.x, e.y, 60, "#b48aff"); fx.burst(e.x, e.y, 26, ["#b48aff", "#7af0ff", "#ffffff"], 110, 0.7, 1, 0, true); fx.text(e.x, e.y - 16, "LOOPED!", "#b48aff", true); break;
      case "crownMove": this.sfx("crown", 0.6); this.r.banner = { title: "THE CROWN MOVED!", sub: "Follow the golden arrow", t: 0, dur: 1.8, color: "#ffd84a", kind: "info" }; break;
      case "bossHit": this.sfx("boss_hit", 0.9, e.x, e.y); cam.kick(0.6); cam.punchIn(0.8); cam.slowMo(0.3, 0.45); fx.burst(e.x, e.y, 36, ["#ffffff", "#ffd84a", "#ff6a4a"], 150, 0.8, 2, 0, true); fx.text(e.x, e.y - 30, e.hp > 0 ? `HIT! ${e.hp} LEFT` : "DOWN!", "#ffd84a", true); break;
      case "bossDown": this.sfx("boss_down", 1); cam.kick(1); cam.slowMo(0.2, 1.1); for (let i = 0; i < 4; i++) fx.burst(e.x + (Math.random() - 0.5) * 60, e.y + (Math.random() - 0.5) * 60, 30, ["#ffffff", "#ffd84a", "#ff6a4a", "#7affc9"], 200, 1.1, 2, 0, true); fx.ring(e.x, e.y, 120, "#ffd84a"); break;
      case "meteorWarn": if (Math.random() < 0.6) this.sfx("meteor_warn", 0.4, e.x, e.y); break;
      case "meteor": this.sfx("meteor", 0.7, e.x, e.y); cam.kick(0.3); fx.burst(e.x, e.y, 24, ["#ff8a2a", "#ffd04a", "#6a4a3a"], 120, 0.7, 2, 0, true); fx.ring(e.x, e.y, 40, "#ff8a2a"); break;
      case "near": if (this.nearT <= 0) { this.nearT = 1.6; this.sfx("warn", 0.35); } break;
      case "goal": this.clearStage(); break;
      default: break;
    }
  }

  private clearStage() {
    if (this.phase === "clear" || this.phase === "title") return;
    const d = this.def, w = this.world, P = w.player;
    this.phase = "clear"; this.phaseT = 0;
    this.cam.slowMo(0.3, 0.9); this.cam.kick(0.4); this.cam.bars(true);
    this.music.duck(2.4);
    this.sfx("clear", 1);
    const coins = 5 + Math.round(d.d * 10) + Math.floor(w.coinsGot / 2) + (d.boss ? 25 : 0) + (HEROES[this.hero].perk === "lucky" || HEROES[this.hero].perk === "royal" ? 5 : 0);
    this.r.banner = { title: "STAGE CLEAR!", sub: `+${coins} coins`, t: 0, dur: 2.5, color: "#ffd84a", kind: "clear" };
    for (let i = 0; i < 5; i++) this.fx.burst(P.x + (Math.random() - 0.5) * 140, P.y + (Math.random() - 0.5) * 140, 26, ["#ffd84a", "#7affc9", "#ff8ac4", "#7af0ff", "#ffffff"], 140, 1.3, 2, 30, true);
    P.invuln = 99;
    this.o.onClear?.(d, this.stageKills, coins);
  }

  private sfx(k: SagaSfx, gain: number, x?: number, y?: number, rate = 1) {
    if (this.phase === "title" && k !== "tap" && k !== "select") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 40) return;
    this.sndT[k] = now;
    let pan = 0, g = gain;
    if (x !== undefined && y !== undefined) {
      // surround: pan by where it is on screen, quieter further away
      const dx = x - this.cam.x, dy = y - this.cam.y, half = this.r.view.w / 2 || 200;
      pan = clamp(dx / half, -1, 1) * 0.75;
      g *= clamp(1 - Math.hypot(dx, dy) / 700, 0.12, 1);
    }
    audio.play(sagaSound(k), { gain: g, pan, rate, duck: k === "clear" || k === "boss_down" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, P = w.player;
    const top = w.snakes.filter((s) => s.alive && !s.minion).sort((a, b) => b.len - a.len).slice(0, 5);
    if (!top.includes(P) && P.alive) top[top.length - 1] = P;
    const powers: Hud["powers"] = [];
    if (P.shield > 0) powers.push({ kind: "shield", t: P.shield, col: POWER_COLORS.shield });
    if (P.magnet > 0) powers.push({ kind: "magnet", t: P.magnet, col: POWER_COLORS.magnet });
    if (P.ghost > 0) powers.push({ kind: "ghost", t: P.ghost, col: POWER_COLORS.ghost });
    if (P.double > 0) powers.push({ kind: "double", t: P.double, col: POWER_COLORS.double });
    if (P.boostFree > 0) powers.push({ kind: "boost", t: P.boostFree, col: POWER_COLORS.boost });
    if (w.frozen > 0) powers.push({ kind: "freeze", t: w.frozen, col: POWER_COLORS.freeze });
    const info = GOAL_INFO[d.goal];
    return {
      n: d.n, title: d.title, land: LANDS[d.land].name, goalIcon: info.icon, goalText: goalLine(d), goalLabel: info.label,
      progress: Math.min(d.target, d.goal === "crown" || d.goal === "survive" || d.goal === "king" ? Math.floor(w.progress) : w.progress), target: d.target,
      hearts: w.hearts, maxHearts: w.maxHearts, energy: P.energy, boosting: P.boosting || P.boostFree > 0,
      timeLeft: d.goal === "rings" ? Math.max(0, Math.ceil(w.ringT)) : 0,
      leaders: top.map((s) => ({ name: s.player ? "You" : s.name, len: s.size, me: s.player })),
      powers, boss: w.boss ? { name: w.boss.name, hp: Math.max(0, w.boss.boss!.hp), max: w.boss.boss!.max } : null,
      phase: this.phase, len: P.size, contested: d.goal === "crown" && w.crown.contested, carrying: w.train.length,
    };
  }

  /** dev / preview clips: the player's snake drives itself */
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    this.music.dispose();
    this.cv.remove();
    const w = window as unknown as { __saga?: SagaSession };
    if (w.__saga === this) delete w.__saga;
  }
}
