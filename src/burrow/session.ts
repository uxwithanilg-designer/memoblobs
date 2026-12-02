// Burrow Worms — the session: the loop, the stage flow and the camera direction.
// A stage opens with a flyover: high over the land's sky, down to whatever the goal is about (the Glow Stone deep
// below, a buried chest, the first beacon, the nest…), then back to your worm, with a banner naming the stage and its
// target. Boss stages add the boss bursting out of the ground. When the goal is met: slow motion, STAGE CLEAR, a
// pull-back — then the next stage starts by itself with a "Stage N started" banner. No menus between stages, ever.
// Losing a heart puts you back close by; losing the last one starts the same stage over. Sounds are panned and
// faded by where they happen on screen, and the music gets muffled the deeper you dig.
import { audio, type Sound } from "@/lib/audio";
import { pixelRatioFor } from "@/lib/perf";
import { Camera } from "./camera";
import { clamp, hash } from "./core";
import { Fx } from "./fx";
import { HEROES } from "./heroes";
import { LANDS } from "./lands";
import { BurrowMusic } from "./music";
import { Renderer } from "./render";
import { ELIXIR_COLORS, ELIXIR_NAMES, type Elixir } from "./sprites";
import { GOAL_INFO, goalLine, stageDef, type StageDef } from "./stages";
import { SKY } from "./terrain";
import { PX_PER_M, World, type WorldEvent, type Worm } from "./world";

export const BURROW_SFX = ["eat", "eat_big", "gem", "coin", "elixir", "dig", "breach", "breach_big", "dive", "snatch", "kill", "die", "respawn", "clear", "next", "boss", "boss_hit", "boss_down", "chest", "baby", "deliver", "beacon", "reset", "crown", "warn", "rumble", "rockfall", "tap", "select", "restart", "whoosh", "bonk", "boost"] as const;
export type BurrowSfx = (typeof BURROW_SFX)[number];
export const burrowSound = (k: BurrowSfx) => `a:burrow_${k}` as Sound;

export interface Hud {
  n: number; title: string; land: string; goalIcon: string; goalText: string; goalLabel: string;
  progress: number; target: number; hearts: number; maxHearts: number; len: number; boosting: boolean; canBoost: boolean;
  timeLeft: number; leaders: { name: string; len: number; me: boolean }[]; powers: { kind: string; label: string; t: number; col: string }[];
  boss: { name: string; hp: number; max: number } | null; phase: Phase; depth: number; contested: boolean; carrying: number;
  /** the depth gauge: you, and the goal's things, as fractions from the surface (0) to the bottom (1) */
  gauge: { me: number; marks: { f: number; col: string }[]; flood: number };
}
export type Phase = "title" | "intro" | "play" | "dead" | "clear" | "warp";
export interface SessionOpts {
  hero: number; stage: number; title: boolean;
  onHud?: (h: Hud) => void;
  onClear?: (def: StageDef, kills: number, coins: number) => void;
  onStageStart?: (def: StageDef) => void;
}

export class BurrowSession {
  private host: HTMLElement;
  private cv: HTMLCanvasElement;
  readonly r: Renderer;
  readonly cam = new Camera();
  readonly fx = new Fx();
  private music = new BurrowMusic();
  world!: World;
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
  private stageKills = 0;
  private bossShown = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private digT = 0; private eatCombo = 0; private eatComboT = 0;
  private autoAll = false;
  private hudKey = "";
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
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __burrow?: BurrowSession }).__burrow = this;
  }

  private resize() {
    const b = this.host.getBoundingClientRect();
    this.r.resize(Math.max(1, b.width), Math.max(1, b.height), pixelRatioFor(this.r.quality));
  }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, this.hero, this.salt);
    this.world.auto = title || this.autoAll;
    this.world.immortal = title;
    this.r.setWorld(this.world);
    this.cam.box = { x0: 0, x1: d.W, y0: -SKY, y1: d.H + 30 };
    this.fx.clear();
    this.stageKills = 0;
    this.bossShown = false;
    const P = this.world.player, w = this.world;
    const L = LANDS[d.land];
    this.music.play({ seed: hash(d.n, this.salt, 7), band: L.music.band, root: L.music.root, mode: L.music.mode, bpm: L.music.bpm, mood: title ? "title" : d.boss ? "boss" : "play" });
    if (title) { this.phase = "title"; this.cam.clearShots(); this.cam.cut(P.x, P.y - 60, 0.95); this.r.banner = null; return; }
    // the flyover: the land from high up, then what the goal is about, then your worm
    this.cam.clearShots();
    this.cam.cut(P.x, -SKY + 120, 0.72);
    this.cam.shot(P.x, -SKY + 140, 0.72, 0.1, 0.7);
    const g = w.goalPoint();
    if (g && d.goal !== "breach" && d.goal !== "boss" && Math.abs(g.y - P.y) > 200) { this.cam.shot(g.x, g.y, 0.85, 1.3, 0.7); }
    if (d.goal === "flood") this.cam.shot(P.x, P.y + 60, 0.9, 1.2, 0.4);
    this.cam.shot(P.x, P.y, 1, 1.3, 0.2);
    this.cam.bars(true);
    this.phase = "intro"; this.phaseT = 0;
    P.speedK = 0;
    this.o.onStageStart?.(d);
  }
  private nextStage() {
    this.salt = 0;
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.r.banner = { title: d.boss ? "BOSS STAGE!" : `STAGE ${n} STARTED`, sub2: d.boss ? d.title : `${LANDS[d.land].name} · ${d.title}`, sub: goalLine(d), t: 0, dur: 3.6, color: d.boss ? "#ff5a6a" : "#7affc9", kind: "start" };
    this.sfx("next", 0.8);
  }
  private restartStage() {
    this.salt++;
    this.load(this.def.n);
    this.r.banner = { title: "STAGE RESTARTED", sub2: "Out of hearts - dig in again!", sub: goalLine(this.def), t: 0, dur: 3.2, color: "#ffd84a", kind: "start" };
    this.sfx("restart", 0.7);
  }
  start(n: number) {
    this.salt = 0;
    this.load(n);
    const d = this.def;
    this.r.banner = { title: `STAGE ${n}`, sub2: d.boss ? d.title : `${LANDS[d.land].name} · ${d.title}`, sub: goalLine(d), t: 0, dur: 3.6, color: d.boss ? "#ff5a6a" : "#ffd84a", kind: "start" };
    this.sfx("whoosh", 0.6);
  }
  setHero(i: number) { this.hero = i; }

  // ---------------------------------------------------------------- input
  setAim(a: number | null) { this.aim = a; }
  setBoost(on: boolean) { if (on && !this.boost && this.phase === "play") this.sfx("boost", 0.35); this.boost = on; }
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
  private onKeyUp = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === " ") this.setBoost(false); this.keys.delete(k); };
  pause(on: boolean) { this.paused = on; if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt * this.cam.slow, dt);
    this.r.render(this.world, this.cam, this.fx, dt, this.phase === "title");
  };

  private update(dt: number, realDt: number) {
    const w = this.world, P = w.player, d = this.def;
    this.phaseT += realDt;
    if (this.r.banner) { this.r.banner.t += realDt; if (this.r.banner.t > this.r.banner.dur) this.r.banner = null; }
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
            this.cam.shot(B.x, B.y, 1.05, 0.9, 1.4);
            this.cam.shot(P.x, P.y, 1, 0.8, 0.1);
            this.r.banner = { title: d.boss.name.toUpperCase(), sub: d.boss.tier === 2 ? `Warden of ${LANDS[d.land].name}` : `Guardian of ${LANDS[d.land].name}`, t: 0, dur: 2.4, color: "#ff5a6a", kind: "info" };
            this.sfx("boss", 0.9);
            this.cam.kick(0.6);
            for (let i = 0; i < 3; i++) this.fx.burst(B.x, B.y, 30, [...LANDS[d.land].soil[1], "#ffffff"], 120, 1, 2, 120);
          } else {
            this.phase = "play"; P.speedK = 1; this.cam.bars(false);
            if (!this.r.banner) this.r.banner = { title: "DIG!", sub: goalLine(d), t: 0, dur: 1.6, color: "#7affc9", kind: "info" };
          }
        }
        break;
      case "dead":
        if (this.phaseT > 1.7) {
          const res = w.respawnPlayer();
          if (res === "restart") { this.restartStage(); return; }
          this.phase = "play";
          this.cam.cut(P.x, P.y, this.cam.zoom);
          this.fx.burst(P.x, P.y, 26, ["#ffffff", P.hero.hatCol, P.hero.body], 90, 0.7, 1, 0, true);
          this.fx.ring(P.x, P.y, 46, "#ffffff");
          this.fx.text(P.x, P.y - 26, w.hearts === 1 ? "LAST HEART!" : `${w.hearts} HEARTS LEFT`, w.hearts === 1 ? "#ff6a7a" : "#ffffff", true);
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
    this.digFx(realDt);
    // camera
    const T = w.T;
    let want = clamp(1.06 - (P.r - 4) * 0.028, 0.84, 1.06);
    if (P.air) want *= 0.86;
    if (P.power.zoom > 0 || P.hero.perk === "sight") want *= 0.86;
    if (d.goal === "boss") want *= 0.92;
    if (this.phase === "clear") want = 0.74;
    const lead = P.alive ? (P.air ? 0.3 : 1) : 0;
    this.cam.update(realDt, P.x, P.y, Math.cos(P.ang) * 90 * lead, Math.sin(P.ang) * 90 * lead, this.phase === "title" ? 0.95 : want, this.r.bw, this.r.bh);
    // the music: muffled deep down, open in the sky
    const depth = (P.y - T.surfAt(P.x)) / w.H;
    this.music.setMuffle(P.air || depth < 0.02 ? 0 : clamp(0.15 + depth * 1.1, 0, 0.8));
    this.r.pointer = this.phase === "play" ? this.pointer() : null;
    // danger glow: the lava close below, the boss's jaws close by
    let danger = 0;
    if (w.floodOn && P.alive) danger = Math.max(danger, clamp(1 - (w.floodY - P.y) / 120, 0, 1));
    if (w.boss && w.boss.alive && P.alive) danger = Math.max(danger, clamp(1 - Math.hypot(w.boss.x - P.x, w.boss.y - P.y) / 90, 0, 0.8));
    this.r.danger += (danger - this.r.danger) * Math.min(1, realDt * 8);
    // the HUD a few times a second, and only when something on it changed
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.15;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  private pointer(): { x: number; y: number; col: string } | null {
    const w = this.world, g = w.goalPoint();
    if (!g) return null;
    const col: Record<string, string> = { deep: "#ffe07a", gems: "#7af0ff", rescue: "#ffb4c8", treasure: "#ffd23f", beacons: "#7affc9", boss: "#ff5a6a", breach: "#ffffff", flood: "#ff9a4a" };
    if (this.def.goal === "breach" && !w.player.air && w.player.y < w.T.surfAt(w.player.x) + 40) return null;
    return { x: g.x, y: g.y, col: col[this.def.goal] ?? "#ffffff" };
  }

  /** dirt flying off the head while digging, and the crunch of it */
  private digFx(dt: number) {
    const w = this.world, P = w.player;
    this.digT -= dt;
    this.eatComboT -= dt; if (this.eatComboT <= 0) this.eatCombo = 0;
    const soil = w.land.soil[w.T.layer(P.x, P.y)];
    if (P.alive && !P.air && P.digging > 0.5 && P.speed > 20 && this.phase === "play") {
      if (Math.random() < 0.7) {
        const a = P.ang + Math.PI + (Math.random() - 0.5) * 1.6, v = 30 + Math.random() * 40;
        this.fx.spark(P.x + Math.cos(P.ang) * P.r, P.y + Math.sin(P.ang) * P.r, Math.cos(a) * v, Math.sin(a) * v, 0.35, soil[Math.random() < 0.5 ? 0 : 2], 1, 120, 0.9);
      }
      if (this.digT <= 0) { this.digT = 0.1 + Math.random() * 0.06; this.sfx("dig", 0.16, undefined, undefined, 0.8 + Math.random() * 0.4); }
    }
    // rivals digging on screen kick up a little dirt too
    if (Math.random() < 0.3) for (const s of w.worms) {
      if (!s.alive || s.player || s.air || s.digging < 0.5) continue;
      if (Math.abs(s.x - this.cam.x) > this.r.view.w / 2 || Math.abs(s.y - this.cam.y) > this.r.view.h / 2) continue;
      const a = s.ang + Math.PI + (Math.random() - 0.5) * 1.4;
      this.fx.spark(s.x, s.y, Math.cos(a) * 40, Math.sin(a) * 40, 0.3, soil[0], 1, 100, 0.9);
    }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const w = this.world;
    for (const e of w.events) this.onEvent(e, w, w.player);
    w.events.length = 0;
  }
  private onEvent(e: WorldEvent, w: World, P: Worm) {
    const fx = this.fx, cam = this.cam, L = w.land;
    const dirt = [...L.soil[0], L.grass[1]];
    switch (e.t) {
      case "eat":
        if (e.player) { this.eatCombo++; this.eatComboT = 0.6; this.sfx(e.big ? "eat_big" : "eat", e.big ? 0.5 : 0.26, e.x, e.y, 0.9 + Math.min(0.5, this.eatCombo * 0.03)); if (e.big) fx.burst(e.x, e.y, 5, [L.crumbs[0], "#ffffff"], 40, 0.35); }
        else if (Math.random() < 0.12) this.sfx("eat", 0.1, e.x, e.y, 0.8);
        break;
      case "pickup":
        if (e.kind === "gem") { this.sfx("gem", 0.65, e.x, e.y); fx.burst(e.x, e.y, 16, ["#ffffff", "#7af0ff", "#ffd23f"], 70, 0.5, 1, 0, true); fx.text(e.x, e.y - 10, this.def.goal === "gems" ? `${w.progress}/${this.def.target}` : "+3", "#7af0ff", this.def.goal === "gems"); }
        else if (e.kind === "coin") { this.sfx("coin", 0.38, e.x, e.y, 0.95 + (w.coinsGot % 6) * 0.04); fx.burst(e.x, e.y, 4, ["#ffd23f", "#fff2a0"], 40, 0.3); }
        else if (e.kind === "elixir" && e.ex) { const ex: Elixir = e.ex; this.sfx("elixir", 0.7, e.x, e.y); fx.burst(e.x, e.y, 22, [ELIXIR_COLORS[ex], "#ffffff"], 90, 0.6, 1, 0, true); fx.ring(e.x, e.y, 40, ELIXIR_COLORS[ex]); fx.text(e.x, e.y - 14, ELIXIR_NAMES[ex].toUpperCase() + "!", ELIXIR_COLORS[ex], true); }
        else if (e.kind === "chest") { this.sfx("chest", 0.9, e.x, e.y); cam.kick(0.3); cam.punchIn(0.4); fx.burst(e.x, e.y, 30, ["#ffd23f", "#fff2a0", "#ffffff"], 110, 0.9, 1, -30, true); fx.text(e.x, e.y - 16, this.def.goal === "treasure" ? `CHEST ${w.progress}/${this.def.target}` : "TREASURE!", "#ffd23f", true); }
        else if (e.kind === "baby") { this.sfx("baby", 0.7, e.x, e.y); fx.burst(e.x, e.y, 12, ["#ffb4c8", "#ffffff"], 50, 0.5); fx.text(e.x, e.y - 12, "FOLLOW ME!", "#ffb4c8"); }
        else if (e.kind === "beacon") { this.sfx("beacon", 0.8, e.x, e.y); fx.ring(e.x, e.y, 50, L.glow); fx.burst(e.x, e.y, 20, [L.glow, "#ffffff"], 90, 0.6, 1, 0, true); fx.text(e.x, e.y - 18, `${e.n}/${this.def.target}`, "#7affc9", true); }
        break;
      case "kill": {
        const v = e.victim;
        if (e.player) {
          this.stageKills++;
          this.sfx("kill", 0.8, e.x, e.y);
          cam.punchIn(0.6); cam.kick(0.35); cam.slowMo(0.35, 0.35);
          fx.text(e.x, e.y - 16, this.def.goal === "hunt" ? `${w.progress}/${this.def.target}` : "KO!", "#ffd84a", true);
        } else if (Math.abs(e.x - P.x) < 260 && Math.abs(e.y - P.y) < 340) this.sfx("kill", 0.3, e.x, e.y, 1.2);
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
        fx.text(e.x, e.y - 20, e.cause === "lava" ? "TOO HOT!" : e.cause === "rock" ? "ROCKFALL!" : e.cause === "boss" ? "CHOMPED!" : "CRASH!", "#ff6a7a", true);
        break;
      case "breach":
        if (e.player) {
          this.sfx(e.big ? "breach_big" : "breach", e.big ? 0.9 : 0.5, e.x, e.y);
          fx.burst(e.x, e.y, e.big ? 34 : 14, dirt, e.big ? 130 : 70, 0.8, 2, 260);
          if (e.big) { cam.slowMo(0.5, 0.55); cam.kick(0.3); fx.ring(e.x, e.y, 40, "#ffffff"); }
        } else if (Math.abs(e.x - P.x) < 240 && Math.abs(e.y - P.y) < 300) { this.sfx("breach", 0.25, e.x, e.y, 1.1); fx.burst(e.x, e.y, 10, dirt, 60, 0.6, 1, 220); }
        break;
      case "dive":
        if (e.player) { this.sfx("dive", 0.6, e.x, e.y); cam.kick(0.25); fx.burst(e.x, e.y, 18, dirt, 80, 0.6, 2, 240); }
        else if (Math.abs(e.x - P.x) < 240 && Math.abs(e.y - P.y) < 300) { this.sfx("dive", 0.2, e.x, e.y, 1.1); fx.burst(e.x, e.y, 8, dirt, 50, 0.5, 1, 220); }
        break;
      case "snatch":
        this.sfx("snatch", 0.85, e.x, e.y); cam.punchIn(0.35);
        fx.burst(e.x, e.y, 18, [...w.sky.critterCol, "#ffffff"], 80, 0.6, 1, 0, true);
        fx.text(e.x, e.y - 12, this.def.goal === "breach" ? `${e.n}/${this.def.target}` : "SNATCH!", "#ffffff", this.def.goal === "breach");
        break;
      case "beaconsReset": this.sfx("reset", 0.7); this.r.banner = { title: "TOO SLOW!", sub: "The beacons went dark - start again from 1", t: 0, dur: 2.4, color: "#ff8a5a", kind: "info" }; break;
      case "deliver": this.sfx("deliver", 0.9, e.x, e.y); fx.burst(e.x, e.y, 30, ["#ffd84a", "#ffb4c8", "#ffffff"], 110, 0.8, 1, -40, true); fx.text(e.x, e.y - 22, `+${e.n} HOME!`, "#ffd84a", true); break;
      case "crown": this.sfx(e.mine ? "crown" : "warn", e.mine ? 0.7 : 0.4); this.r.banner = { title: e.mine ? "YOU WEAR THE CROWN!" : "CROWN LOST!", sub: e.mine ? "Stay the longest worm" : "Grow past the leader to take it back", t: 0, dur: 1.8, color: e.mine ? "#ffd84a" : "#ff8a5a", kind: "info" }; break;
      case "bossHit": this.sfx("boss_hit", 0.9, e.x, e.y); cam.kick(0.6); cam.punchIn(0.8); cam.slowMo(0.3, 0.45); fx.burst(e.x, e.y, 36, ["#ffffff", "#ffd84a", "#ff6a4a"], 150, 0.8, 2, 0, true); fx.text(e.x, e.y - 30, e.hp > 0 ? `HIT! ${e.hp} LEFT` : "DOWN!", "#ffd84a", true); break;
      case "bossDown": this.sfx("boss_down", 1); cam.kick(1); cam.slowMo(0.2, 1.1); for (let i = 0; i < 4; i++) fx.burst(e.x + (Math.random() - 0.5) * 60, e.y + (Math.random() - 0.5) * 60, 30, ["#ffffff", "#ffd84a", "#ff6a4a", "#7affc9"], 200, 1.1, 2, 0, true); fx.ring(e.x, e.y, 120, "#ffd84a"); break;
      case "dripWarn": this.sfx("rumble", 0.5, e.x, e.y); for (let i = 0; i < 6; i++) fx.spark(e.x + (Math.random() - 0.5) * 6, e.y, (Math.random() - 0.5) * 10, 20 + Math.random() * 20, 0.8, L.rock[2], 1, 160, 0.95); break;
      case "drip": this.sfx("rockfall", 0.7, e.x, e.y); cam.kick(0.25); fx.burst(e.x, e.y, 18, [...L.rock], 90, 0.6, 2, 260); break;
      case "near": this.sfx("warn", 0.3); break;
      case "bonk": this.sfx("bonk", 0.2, e.x, e.y, 0.9 + Math.random() * 0.2); break;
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

  private sfx(k: BurrowSfx, gain: number, x?: number, y?: number, rate = 1) {
    if (this.phase === "title" && k !== "tap" && k !== "select") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < (k === "dig" ? 60 : 40)) return;
    this.sndT[k] = now;
    let pan = 0, g = gain;
    if (x !== undefined && y !== undefined) {
      // surround: pan by where it is on screen, quieter further away
      const dx = x - this.cam.x, dy = y - this.cam.y, half = this.r.view.w / 2 || 160;
      pan = clamp(dx / half, -1, 1) * 0.8;
      g *= clamp(1 - Math.hypot(dx, dy) / 520, 0.1, 1);
    }
    audio.play(burrowSound(k), { gain: g, pan, rate, duck: k === "clear" || k === "boss_down" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, P = w.player, T = w.T;
    const top = w.worms.filter((s) => s.alive && !s.boss).sort((a, b) => b.len - a.len).slice(0, 5);
    if (!top.includes(P) && P.alive) top[top.length - 1] = P;
    const powers: Hud["powers"] = [];
    for (const k of Object.keys(P.power) as Elixir[]) if (P.power[k] > 0) powers.push({ kind: k, label: ELIXIR_NAMES[k], t: P.power[k], col: ELIXIR_COLORS[k] });
    const info = GOAL_INFO[d.goal];
    const span = w.H - T.surfMin;
    const f = (y: number) => clamp((y - T.surfMin) / span, 0, 1);
    const marks: Hud["gauge"]["marks"] = [];
    switch (d.goal) {
      case "deep": marks.push({ f: f(w.core.y), col: "#ffe07a" }); break;
      case "gems": for (const p of w.picks) if (p.kind === "gem") marks.push({ f: f(p.y), col: "#7af0ff" }); break;
      case "treasure": for (const c of w.chests) if (!c.open) marks.push({ f: f(c.y), col: "#ffd23f" }); break;
      case "rescue": for (const b of w.babies) if (!b.saved && !b.following) marks.push({ f: f(b.y), col: "#ffb4c8" }); marks.push({ f: 0, col: "#ff4a6a" }); break;
      case "beacons": { const b = w.beacons[w.beaconI]; if (b) marks.push({ f: f(b.y), col: "#7affc9" }); break; }
      case "boss": if (w.boss?.alive) marks.push({ f: f(w.boss.y), col: "#ff5a6a" }); break;
      case "flood": marks.push({ f: 0, col: "#7affc9" }); break;
    }
    return {
      n: d.n, title: d.title, land: LANDS[d.land].name, goalIcon: info.icon, goalText: goalLine(d), goalLabel: info.label,
      progress: Math.min(d.target, d.goal === "crown" ? Math.floor(w.progress) : w.progress), target: d.target,
      hearts: w.hearts, maxHearts: w.maxHearts, len: P.size, boosting: P.boosting || P.power.speed > 0, canBoost: P.len > 15 || P.power.speed > 0,
      timeLeft: d.goal === "beacons" && w.beaconI < w.beacons.length ? Math.max(0, Math.ceil(w.beaconT)) : 0,
      leaders: top.map((s) => ({ name: s.player ? "You" : s.name, len: s.size, me: s.player })),
      powers, boss: w.boss ? { name: w.boss.name, hp: Math.max(0, w.boss.boss!.hp), max: w.boss.boss!.max } : null,
      phase: this.phase, depth: Math.max(0, Math.round((P.y - T.surfAt(P.x)) / PX_PER_M)), contested: d.goal === "crown" && w.crownId !== P.id, carrying: w.train.length,
      gauge: { me: Math.round(f(P.y) * 200) / 200, marks: marks.map((m) => ({ f: Math.round(m.f * 200) / 200, col: m.col })), flood: w.floodOn ? Math.round(f(w.floodY) * 200) / 200 : 2 },
    };
  }

  /** dev / preview clips: the player's worm drives itself */
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    this.music.dispose();
    this.cv.remove();
    const g = window as unknown as { __burrow?: BurrowSession };
    if (g.__burrow === this) delete g.__burrow;
  }
}
