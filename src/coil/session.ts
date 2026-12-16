// Coilfeast — the session: the loop, the stage flow, the camera direction and the sound.
// A stage opens with a crane shot over the whole plate that swoops down to your snake, a 3-2-1 and its goal; boss
// stages add a low reveal of the Glutton. Takedowns get a slow-motion swing of the camera, the royale zone a pull-back,
// a crash a slow fall back. When the goal is met: slow motion, a victory orbit round your snake, STAGE CLEAR — then the
// next stage starts on its own with a "STAGE N STARTED" banner. No menus between stages, ever. Losing a heart
// respawns you; losing the last one (or the clock) starts the same stage over. Sounds are panned and faded by where
// they happen round the camera.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import { CoilCam } from "./camera";
import { CoilMusic } from "./music";
import { Coil3D } from "./render3d";
import { clamp, hash } from "./rng";
import { SKINS } from "./skins";
import { KIND_INFO, goalLine, stageDef, type StageDef } from "./stages";
import { WORLDS } from "./worlds";
import { POWER_COLORS, World, type WorldEvent } from "./world";

export const COIL_SFX = ["eat", "eat_big", "golden", "coin", "heart", "power", "boost", "takedown", "pop", "crash", "respawn", "clear", "next", "boss", "boss_hit", "boss_down", "fork_warn", "fork_stab", "zone", "plate", "plate_move", "sneeze", "pad", "grill", "shield_hit", "warn", "tap", "select", "restart", "whoosh", "countdown", "go", "timeup", "unlock", "rise", "impact", "grow"] as const;
export type CoilSfx = (typeof COIL_SFX)[number];
export const coilSound = (k: CoilSfx) => `a:coil_${k}` as Sound;

export type Phase = "title" | "intro" | "count" | "play" | "dead" | "clear" | "warp";
export interface Banner { title: string; sub?: string; sub2?: string; t: number; dur: number; color: string; kind: "start" | "info" | "clear" | "count" }
export interface Hud {
  n: number; world: string; kindIcon: string; kindLabel: string; goalText: string;
  progress: number; target: number; kind: StageDef["kind"];
  hearts: number; maxHearts: number; energy: number; boosting: boolean; len: number; rank: number; total: number;
  clock: number; leaders: { name: string; len: number; me: boolean; team: number }[];
  powers: { kind: string; t: number; col: string }[];
  boss: { name: string; hp: number; max: number } | null;
  team: [number, number] | null; plate: { inside: boolean; contested: boolean } | null;
  left: number; outside: boolean; danger: number; phase: Phase; remix: boolean;
  pointer: { x: number; y: number; a: number; col: string; icon: string } | null;
}
export interface SessionOpts {
  skin: number; stage: number; title: boolean; hearts?: number; fails?: number;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  /** a stage was completed (the session moves on by itself) */
  onClear?: (def: StageDef, takedowns: number, coins: number, hearts: number) => void;
  /** the stage was lost (out of hearts, or the clock) and starts over */
  onFail?: (def: StageDef) => void;
  onStageStart?: (def: StageDef) => void;
}

const DEATH_TEXT: Record<string, string> = { rim: "OFF THE PLATE!", body: "CRASH!", head: "HEAD-ON!", grill: "SIZZLED!", fork: "FORKED!", zone: "SQUEEZED OUT!", boss: "CHOMPED!" };
const assistFor = (fails: number) => (fails >= 4 ? 1.2 : Math.min(1, fails * 0.34));

export class CoilSession {
  private host: HTMLElement;
  readonly r: Coil3D;
  readonly cam = new CoilCam();
  private music = new CoilMusic();
  world!: World;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0;
  private ro: ResizeObserver;
  /** aim in screen space (radians, 0 = right, + = down) */
  private aim: number | null = null;
  private boost = false;
  private keys = new Set<string>();
  private salt = 0;
  private fails = 0;
  private paused = false;
  private nearT = 0; private grillT = 0;
  private stageKills = 0;
  private bossShown = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private banner: Banner | null = null;
  private countN = 0;
  private pull = 0;
  private lastGrow = 0;
  private autoAll = false;
  skin: number;
  hearts: number;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o; this.r = new Coil3D(host, autoQuality()); this.skin = o.skin; this.hearts = o.hearts ?? 3; this.fails = o.fails ?? 0;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __coil?: CoilSession }).__coil = this;
  }

  private resize() {
    const b = this.host.getBoundingClientRect();
    this.r.resize(Math.max(1, b.width), Math.max(1, b.height));
    this.cam.base = this.r.baseDist();
  }

  private setBanner(b: Banner | null) { this.banner = b; this.o.onBanner?.(b); }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, this.skin, { salt: this.salt, assist: title ? 0 : assistFor(this.fails), hearts: title ? 3 : this.hearts });
    this.world.auto = title || this.autoAll;
    this.world.immortal = title;
    this.world.autoSkill = 0.9;
    this.r.setWorld(this.world);
    this.stageKills = 0; this.bossShown = false; this.pull = 0; this.lastGrow = 0;
    this.aim = null;
    const P = this.world.player, W = WORLDS[d.world];
    this.music.play({ seed: hash(d.n, this.salt, 7), band: W.music.band, root: W.music.root, mode: W.music.mode, bpm: W.music.bpm, mood: title ? "title" : d.boss ? "boss" : "play" });
    this.cam.clearShots();
    if (title) {
      this.phase = "title";
      this.cam.drift = 0.08;
      this.cam.cut({ x: P.x, y: P.y, dist: this.cam.base * 1.1, pitch: 0.82, yaw: 0 });
      this.setBanner(null);
      return;
    }
    this.cam.drift = 0;
    // the crane: high over the whole plate, turning, then a swoop down behind your snake
    const R = d.arena;
    this.cam.cut({ x: 0, y: -R * 0.1, dist: R * 2.5 + 400, pitch: 1.18, yaw: -0.7 });
    this.cam.shot({ x: 0, y: 0, dist: R * 2.3 + 380, pitch: 1.1, yaw: 0.25 }, 1.5, 0.15);
    this.cam.shot({ x: P.x, y: P.y, dist: this.cam.base * 0.75, pitch: 0.72, yaw: 0 }, 1.25, 0.1);
    this.cam.bars(true);
    this.phase = "intro"; this.phaseT = 0;
    P.speedK = 0;
    this.world.live = false;
    for (const s of this.world.snakes) if (!s.player) s.speedK = 0.25;
    this.sfx("rise", 0.55);
    this.o.onStageStart?.(d);
  }

  private nextStage() {
    this.salt = 0; this.fails = 0;
    this.hearts = Math.max(3, this.world.hearts);
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.boss ? "BOSS STAGE!" : `STAGE ${n} STARTED`, sub2: d.remix ? `${WORLDS[d.world].name} × ${WORLDS[d.world2].name} · REMIX` : WORLDS[d.world].name, sub: `${KIND_INFO[d.kind].icon} ${goalLine(d)}`, t: 0, dur: 3.6, color: d.boss ? "#ff5a6a" : "#7affc9", kind: "start" });
    this.sfx("next", 0.8);
  }
  private restartStage(why: string) {
    this.salt++; this.fails++;
    this.hearts = 3;
    this.o.onFail?.(this.def);
    this.load(this.def.n);
    this.setBanner({ title: "STAGE RESTARTED", sub2: why, sub: `${KIND_INFO[this.def.kind].icon} ${goalLine(this.def)}`, t: 0, dur: 3.2, color: "#ffd84a", kind: "start" });
    this.sfx("restart", 0.7);
  }
  /** start playing from the title screen (or jump to a stage) */
  start(n: number) {
    this.salt = 0;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: d.remix ? `${WORLDS[d.world].name} × ${WORLDS[d.world2].name} · REMIX` : WORLDS[d.world].name, sub: `${KIND_INFO[d.kind].icon} ${goalLine(d)}`, t: 0, dur: 3.4, color: d.boss ? "#ff5a6a" : "#ffd84a", kind: "start" });
    this.sfx("whoosh", 0.6);
  }
  setSkin(i: number) { this.skin = i; this.world.player.skinI = i; this.world.player.skin = SKINS[i]; }

  // ---------------------------------------------------------------- input
  /** steer: an angle on the screen (0 = right, + = down), or null to keep going */
  setAim(a: number | null) { this.aim = a; }
  setBoost(on: boolean) { if (on && !this.boost && this.world.player.energy > 0.1 && this.phase === "play") this.sfx("boost", 0.45); this.boost = on; }
  /** aim at a point on the screen (mouse): the angle from the snake's head */
  aimAt(cssX: number, cssY: number) {
    const P = this.world.player, p = this.r.project(P.x, P.y), b = this.host.getBoundingClientRect();
    const dx = cssX - b.left - p.x, dy = cssY - b.top - p.y;
    if (dx * dx + dy * dy > 100) this.aim = Math.atan2(dy, dx);
  }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "shift"].includes(k)) {
      if (this.phase === "title") return;
      e.preventDefault();
      if (k === " " || k === "shift") { if (!this.boost) this.setBoost(true); return; }
      this.keys.add(k);
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (k === " " || k === "shift") this.setBoost(false);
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
    this.r.render(this.world, this.cam, dt);
  };

  private update(dt: number, realDt: number) {
    const w = this.world, P = w.player, d = this.def;
    this.phaseT += realDt;
    if (this.banner) { this.banner.t += realDt; if (this.banner.t > this.banner.dur) this.setBanner(null); }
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
            // a low reveal from in front of the boss, then back to you
            this.cam.shot({ x: B.x + Math.cos(B.ang) * 40, y: B.y + Math.sin(B.ang) * 40, dist: 300, pitch: 0.42, yaw: Math.atan2(Math.cos(B.ang), Math.sin(B.ang)) }, 1.0, 1.5);
            this.cam.shot({ x: P.x, y: P.y, dist: this.cam.base * 0.75, pitch: 0.72, yaw: 0 }, 0.9, 0.1);
            this.setBanner({ title: d.boss.name.toUpperCase(), sub: d.boss.tier === 2 ? `Glutton King of ${WORLDS[d.world].name}` : `Glutton of ${WORLDS[d.world].name}`, sub2: "Make it crash into your body!", t: 0, dur: 2.6, color: "#ff5a6a", kind: "info" });
            this.sfx("boss", 0.9);
            this.cam.kick(0.5);
          } else {
            this.phase = "count"; this.phaseT = 0; this.countN = 3;
            this.sfx("impact", 0.45);
            this.setBanner({ title: "3", t: 0, dur: 0.9, color: "#ffffff", kind: "count" });
            this.sfx("countdown", 0.6);
          }
        }
        break;
      case "count": {
        const k = 3 - Math.floor(this.phaseT / 0.75);
        if (k !== this.countN) {
          this.countN = k;
          if (k > 0) { this.setBanner({ title: String(k), t: 0, dur: 0.9, color: "#ffffff", kind: "count" }); this.sfx("countdown", 0.6); }
          else {
            this.phase = "play"; this.phaseT = 0; P.speedK = 1; this.cam.bars(false);
            w.go();
            for (const s of w.snakes) s.speedK = 1;
            this.setBanner({ title: "GO!", sub: `${KIND_INFO[d.kind].icon} ${goalLine(d)}`, t: 0, dur: 1.6, color: "#7affc9", kind: "count" });
            this.sfx("go", 0.7);
          }
        }
        break;
      }
      case "dead":
        if (this.phaseT > 1.8) {
          const res = w.respawnPlayer();
          if (res === "restart") { this.restartStage("Out of hearts — go again!"); return; }
          this.phase = "play";
          this.cam.cut({ x: P.x, y: P.y });
          this.r.burst(P.x, P.y, 26, ["#ffffff", ...P.skin.cols], 90, 0.7, 1, 20);
          this.r.ring(P.x, P.y, 60, "#ffffff");
          const left = w.hearts;
          this.r.text(P.x, P.y, left === 1 ? "LAST HEART!" : `${left} HEARTS LEFT`, left === 1 ? "#ff6a7a" : "#ffffff", true);
          this.sfx("respawn", 0.7);
        }
        break;
      case "clear":
        if (this.phaseT > 3.0) { this.phase = "warp"; this.phaseT = 0; this.sfx("whoosh", 0.6); }
        break;
      case "warp":
        if (this.phaseT > 0.35) { this.nextStage(); return; }
        break;
    }
    if (w.failed && this.phase === "play") { this.restartStage("Time up — try again!"); return; }
    // steer: the screen angle turned by the camera's yaw
    const input = { ang: this.phase === "play" && this.aim !== null ? this.aim - this.cam.yaw : null, boost: this.phase === "play" && this.boost };
    if (this.phase !== "warp") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) { w.step(1 / 60, input); this.acc -= 1 / 60; steps++; this.events(); }
      if (steps === 4) this.acc = 0;
    }
    // camera: farther as you grow, a touch more when boosting and when the zone closes
    this.pull = Math.max(0, this.pull - realDt * 0.35);
    const zoomK = (1 + clamp(P.r - 5, 0, 12) * 0.055) * (P.boosting || P.turbo > 0 ? 1.07 : 1) * (1 + this.pull * 0.6) * (d.boss ? 1.12 : 1);
    if (this.phase === "title") this.cam.update(realDt, P.x, P.y, Math.cos(P.ang) * 60, Math.sin(P.ang) * 60, 1.05);
    else this.cam.update(realDt, P.x, P.y, P.alive ? Math.cos(P.ang) * 120 : 0, P.alive ? Math.sin(P.ang) * 120 : 0, this.phase === "dead" ? zoomK * 1.25 : zoomK);
    // the music follows the match
    this.music.intensity = this.phase === "play" ? this.heat() : 0;
    this.nearT -= realDt; this.grillT -= realDt;
    this.hudT -= realDt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.o.onHud?.(this.hud()); }
  }

  /** how hot the match is (music layers, danger glow) */
  private heat(): number {
    const w = this.world, d = this.def;
    let h = 0;
    if (d.kind === "royale") h = clamp(w.zone.phase / 4, 0, 1);
    if ((d.kind === "arena" || d.kind === "team") && w.clock < 20) h = Math.max(h, 0.6 + (20 - w.clock) / 50);
    if (d.kind === "boss" && w.boss?.boss) h = Math.max(h, 1 - w.boss.boss.hp / w.boss.boss.max + 0.3);
    if (d.kind === "plate" && w.plate.contested) h = Math.max(h, 0.5);
    if (w.progress >= w.target * 0.8 && (d.kind === "grow" || d.kind === "feast" || d.kind === "takedown" || d.kind === "plate")) h = Math.max(h, 0.65);
    return clamp(h, 0, 1);
  }

  private pointer(): Hud["pointer"] {
    const w = this.world, P = w.player, d = this.def;
    let tgt: { x: number; y: number; col: string; icon: string } | null = null;
    if (d.kind === "plate") tgt = { x: w.plate.x, y: w.plate.y, col: "#ffd84a", icon: "👑" };
    else if (d.kind === "boss" && w.boss?.alive) tgt = { x: w.boss.x, y: w.boss.y, col: "#ff5a6a", icon: "💀" };
    else if (d.kind === "feast") { let best = 1e9; for (const f of w.food) if (f.kind === 1) { const dd = Math.hypot(f.x - P.x, f.y - P.y); if (dd < best) { best = dd; tgt = { x: f.x, y: f.y, col: "#ffc83a", icon: "⭐" }; } } }
    else if (w.zone.on && Math.hypot(P.x, P.y) > w.zone.r - 60) tgt = { x: 0, y: 0, col: "#ff8ac4", icon: "🌀" };
    if (!tgt) return null;
    const p = this.r.project(tgt.x, tgt.y);
    const W = this.host.clientWidth, H = this.host.clientHeight;
    if (p.on && p.x > 30 && p.y > 90 && p.x < W - 30 && p.y < H - 140) return null;
    // pin it to the screen edge, pointing at the goal
    const cx = W / 2, cy = H / 2, a = Math.atan2(p.y - cy, p.x - cx);
    const k = Math.min((W / 2 - 34) / Math.max(0.01, Math.abs(Math.cos(a))), (H / 2 - 120) / Math.max(0.01, Math.abs(Math.sin(a))));
    return { x: cx + Math.cos(a) * k, y: cy + Math.sin(a) * k, a, col: tgt.col, icon: tgt.icon };
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const w = this.world;
    for (const e of w.events) this.onEvent(e);
    w.events.length = 0;
  }
  private onEvent(e: WorldEvent) {
    const w = this.world, P = w.player, cam = this.cam, r = this.r, d = this.def;
    switch (e.t) {
      case "eat":
        if (e.player) {
          if (e.golden) {
            this.sfx("golden", 0.8, e.x, e.y);
            r.burst(e.x, e.y, 26, ["#ffd84a", "#fff4b0", "#ffffff"], 120, 0.8, 1.2, 40);
            r.ring(e.x, e.y, 70, "#ffd84a");
            if (d.kind === "feast") r.text(e.x, e.y, `${Math.min(w.progress, d.target)}/${d.target}`, "#ffd84a", true);
            cam.punchIn(0.4);
          } else this.sfx(e.big ? "eat_big" : "eat", e.big ? 0.45 : 0.22, e.x, e.y, 0.9 + Math.random() * 0.25);
          // a little ding every 50 length
          const L = Math.floor(P.len / 50);
          if (L > this.lastGrow) { this.lastGrow = L; if (P.len > 40) { this.sfx("grow", 0.5); r.text(P.x, P.y, `LENGTH ${L * 50}!`, "#7affc9"); } }
        } else if (Math.random() < 0.12) this.sfx("eat", 0.08, e.x, e.y, 0.8);
        break;
      case "pickup":
        if (e.kind === "coin") { this.sfx("coin", 0.35, e.x, e.y, 0.95 + (w.coinsGot % 6) * 0.04); r.burst(e.x, e.y, 5, ["#ffd23f", "#fff2a0"], 40, 0.35); }
        else if (e.kind === "heart") { this.sfx("heart", 0.8, e.x, e.y); r.burst(e.x, e.y, 18, ["#ff4a6a", "#ffb0c0", "#ffffff"], 80, 0.6, 1, 30); r.text(e.x, e.y, "+1 ❤", "#ff6a8a", true); }
        else if (e.power) { this.sfx("power", 0.7, e.x, e.y); r.burst(e.x, e.y, 22, [POWER_COLORS[e.power], "#ffffff"], 100, 0.6, 1, 30); r.ring(e.x, e.y, 50, POWER_COLORS[e.power]); r.text(e.x, e.y, POWER_NAME[e.power], POWER_COLORS[e.power], true); }
        break;
      case "kill": {
        const v = e.victim;
        if (e.player) {
          this.stageKills++;
          this.sfx("takedown", 0.9, e.x, e.y);
          cam.punchIn(0.7); cam.kick(0.35); cam.slowMo(0.3, 0.45);
          // a quick swing of the camera round the takedown (it swings back by itself)
          if (Math.hypot(e.x - P.x, e.y - P.y) < 300) cam.yaw += (Math.random() < 0.5 ? -1 : 1) * 0.22;
          r.text(e.x, e.y, d.kind === "takedown" ? `TAKEDOWN ${Math.min(w.progress, d.target)}/${d.target}` : v.boss ? "BOSS DOWN!" : "TAKEDOWN!", "#ffd84a", true);
          r.flashScreen(0.25);
        } else if (Math.hypot(e.x - P.x, e.y - P.y) < 500) this.sfx("pop", 0.35, e.x, e.y, 0.9 + Math.random() * 0.2);
        r.burst(e.x, e.y, 30, [...v.skin.cols, "#ffffff"], 130, 0.8, 1.1, 30);
        r.ring(e.x, e.y, 60, v.skin.cols[0]);
        break;
      }
      case "dead":
        this.phase = "dead"; this.phaseT = 0;
        this.sfx("crash", 0.9);
        cam.kick(0.8); cam.slowMo(0.3, 0.7);
        r.burst(e.x, e.y, 46, [...P.skin.cols, "#ffffff", "#ff4a5a"], 150, 1, 1.4, 50);
        r.ring(e.x, e.y, 90, "#ff4a5a");
        r.text(e.x, e.y, DEATH_TEXT[e.cause] ?? "CRASH!", "#ff6a7a", true);
        r.flashScreen(0.5);
        break;
      case "respawn": break;
      case "bossHit": this.sfx("boss_hit", 0.9, e.x, e.y); cam.kick(0.6); cam.punchIn(0.8); cam.slowMo(0.3, 0.5); r.burst(e.x, e.y, 36, ["#ffffff", "#ffd84a", "#ff6a4a"], 160, 0.8, 1.4, 50); r.text(e.x, e.y, e.hp > 0 ? `HIT! ${e.hp} LEFT` : "DOWN!", "#ffd84a", true); r.flashScreen(0.3); break;
      case "bossDown": this.sfx("boss_down", 1); cam.kick(1); cam.slowMo(0.2, 1.2); for (let i = 0; i < 4; i++) r.burst(e.x + (Math.random() - 0.5) * 80, e.y + (Math.random() - 0.5) * 80, 30, ["#ffffff", "#ffd84a", "#ff6a4a", "#7affc9"], 220, 1.1, 1.6, 60); r.ring(e.x, e.y, 160, "#ffd84a"); break;
      case "stabWarn": if (Math.hypot(e.x - P.x, e.y - P.y) < 520) this.sfx("fork_warn", 0.4, e.x, e.y); break;
      case "stab": if (Math.hypot(e.x - P.x, e.y - P.y) < 600) { this.sfx("fork_stab", 0.7, e.x, e.y); cam.kick(0.25); r.burst(e.x, e.y, 14, ["#d8dce4", "#ffffff"], 90, 0.5, 1, 20); } break;
      case "zone": this.sfx("zone", 0.8); this.pull = 1; this.setBanner({ title: e.phase >= 4 ? "FINAL CIRCLE!" : "THE PLATE SHRINKS!", sub: "Stay inside the pink wall", t: 0, dur: 2, color: "#ff8ac4", kind: "info" }); break;
      case "plateMove": this.sfx("plate_move", 0.7); this.setBanner({ title: "THE PLATE MOVED!", sub: "Follow the crown", t: 0, dur: 1.8, color: "#ffd84a", kind: "info" }); break;
      case "sneeze": this.sfx("sneeze", 0.7, e.x, e.y); r.text(e.x, e.y, "ACHOO!", "#ff8a5a"); r.burst(e.x, e.y, 12, ["#6a3a20", "#c84a2a"], 80, 0.5); break;
      case "pad": this.sfx("pad", 0.35, e.x, e.y); break;
      case "timeup": this.sfx(e.won ? "clear" : "timeup", 0.8); break;
      case "out": if (d.kind === "royale") r.text(P.x, P.y, `${e.left + 1} LEFT`, "#ff8ac4"); break;
      case "near": if (this.nearT <= 0) { this.nearT = 1.6; this.sfx("warn", 0.35); } break;
      case "bump": this.sfx("shield_hit", 0.45, e.x, e.y); this.cam.kick(0.25); this.r.burst(e.x, e.y, 8, ["#ffffff", "#ffe8a0"], 60, 0.4); break;
      case "goal": this.clearStage(); break;
    }
  }

  private clearStage() {
    if (this.phase === "clear" || this.phase === "title") return;
    const d = this.def, w = this.world, P = w.player;
    this.phase = "clear"; this.phaseT = 0;
    this.cam.slowMo(0.3, 1); this.cam.kick(0.4); this.cam.bars(true);
    // the victory orbit round your snake
    this.cam.shot({ x: P.x, y: P.y, dist: this.cam.base * 0.5, pitch: 0.5, yaw: this.cam.yaw }, 1.0, 2.2, 0.9);
    this.music.duck(2.6);
    this.sfx("clear", 1);
    const coins = 5 + Math.round(d.d * 12) + Math.floor(w.coinsGot / 2) + this.stageKills * 2 + (d.boss ? 25 : 0);
    this.setBanner({ title: "STAGE CLEAR!", sub: `+${coins} coins`, t: 0, dur: 2.8, color: "#ffd84a", kind: "clear" });
    for (let i = 0; i < 5; i++) this.r.burst(P.x + (Math.random() - 0.5) * 140, P.y + (Math.random() - 0.5) * 140, 26, ["#ffd84a", "#7affc9", "#ff8ac4", "#7af0ff", "#ffffff"], 150, 1.3, 1.4, 80);
    P.invuln = 99;
    this.o.onClear?.(d, this.stageKills, coins, w.hearts);
  }

  private sfx(k: CoilSfx, gain: number, x?: number, y?: number, rate = 1) {
    if (this.phase === "title" && k !== "tap" && k !== "select" && k !== "unlock") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 40) return;
    this.sndT[k] = now;
    let pan = 0, g = gain;
    if (x !== undefined && y !== undefined) {
      // surround: pan by where it is left/right of the camera, quieter further away
      const dx = x - this.cam.x, dy = y - this.cam.y;
      const rx = dx * Math.cos(this.cam.yaw) - dy * Math.sin(this.cam.yaw);
      pan = clamp(rx / 320, -1, 1) * 0.8;
      g *= clamp(1 - Math.hypot(dx, dy) / 900, 0.12, 1);
    }
    audio.play(coilSound(k), { gain: g, pan, rate, duck: k === "clear" || k === "boss_down" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, P = w.player;
    const top = w.ranked.filter((s) => s.alive || s.player).slice(0, 5);
    if (!top.includes(P)) top[top.length - 1] = P;
    const powers: Hud["powers"] = [];
    if (P.shield > 0) powers.push({ kind: "shield", t: P.shield, col: POWER_COLORS.shield });
    if (P.magnet > 0) powers.push({ kind: "magnet", t: P.magnet, col: POWER_COLORS.magnet });
    if (P.ghost > 0) powers.push({ kind: "ghost", t: P.ghost, col: POWER_COLORS.ghost });
    if (P.double > 0) powers.push({ kind: "double", t: P.double, col: POWER_COLORS.double });
    if (P.turbo > 0) powers.push({ kind: "turbo", t: P.turbo, col: POWER_COLORS.turbo });
    const info = KIND_INFO[d.kind];
    const outside = w.zone.on && P.alive && Math.hypot(P.x, P.y) > w.zone.r;
    const wallNear = P.alive ? clamp(1 - (w.R - Math.hypot(P.x, P.y)) / 90, 0, 1) : 0;
    return {
      n: d.n, world: d.remix ? `${WORLDS[d.world].name} × ${WORLDS[d.world2].name}` : WORLDS[d.world].name, kindIcon: info.icon, kindLabel: info.label, goalText: goalLine(d),
      progress: d.kind === "plate" ? Math.floor(w.progress) : w.progress, target: w.target, kind: d.kind,
      hearts: w.hearts, maxHearts: w.maxHearts, energy: P.energy, boosting: P.boosting || P.turbo > 0, len: P.size, rank: w.rank, total: w.ranked.length,
      clock: Math.ceil(w.clock),
      leaders: top.map((s) => ({ name: s.player ? "You" : s.name, len: s.size, me: s.player, team: s.team })),
      powers, boss: w.boss ? { name: w.boss.name, hp: Math.max(0, w.boss.boss!.hp), max: w.boss.boss!.max } : null,
      team: d.kind === "team" ? [Math.round(w.teamLen[1]), Math.round(w.teamLen[2])] : null,
      plate: d.kind === "plate" ? { inside: w.plate.inside, contested: w.plate.contested } : null,
      left: w.aliveRivals() + (P.alive ? 1 : 0), outside, danger: Math.max(wallNear * 0.8, outside ? 0.9 : 0, this.r.flashLevel),
      phase: this.phase, remix: d.remix, pointer: this.phase === "play" ? this.pointer() : null,
    };
  }

  /** preview clips: your snake drives itself in every stage */
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; }
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    this.music.dispose();
    this.r.dispose();
    const w = window as unknown as { __coil?: CoilSession };
    if (w.__coil === this) delete w.__coil;
  }
}

const POWER_NAME: Record<string, string> = { magnet: "MAGNET!", turbo: "CHILI TURBO!", shield: "SHIELD!", ghost: "GHOST!", double: "DOUBLE BITES!" };
