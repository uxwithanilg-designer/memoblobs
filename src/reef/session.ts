// Chomp Reef — the session: the loop, the stage flow and the camera direction.
// A stage opens with a swoop: from just under the waves, out to what the goal is about (a clam bed, the trench's
// beacon, the first ring…), then down to your fish, with a banner naming the stage and its target. Boss stages add
// the boss gliding past. Growing a size gets a slow half orbit round your fish. When the goal is met: slow motion,
// STAGE CLEAR, a pull-back — then the next stage starts by itself with a "Stage N started" banner. No menus between
// stages. Losing a heart puts you back close by; losing the last one starts the stage over. Sounds are panned by
// where they happen, and the music gets muffled the deeper you swim.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import { Cam3 } from "./camera";
import { clamp, hash } from "./core";
import { LANDS } from "./lands";
import { ReefMusic } from "./music";
import { Reef3D } from "./render3d";
import { HEROES, SPECIES } from "./species";
import { GOAL_INFO, TIERS, goalLine, speciesName, stageDef, type StageDef } from "./stages";
import { World, type WorldEvent } from "./world";

export const REEF_SFX = ["chomp", "chomp_big", "gulp", "levelup", "hurt", "die", "respawn", "pearl", "clam", "chest", "coin", "ring", "reset", "baby", "deliver", "wave", "dash", "puff", "ink", "zap", "lure", "shell", "sonar", "charge", "whirl", "golden", "freeze", "frenzy", "boss", "boss_aim", "boss_charge", "boss_stun", "boss_hit", "boss_down", "sting", "boom", "hook", "warn", "clear", "next", "select", "tap", "restart", "whoosh", "combo"] as const;
export type ReefSfx = (typeof REEF_SFX)[number];
export const reefSound = (k: ReefSfx) => `a:reef_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info"; dur: number; id: number }
export interface Hud {
  n: number; title: string; land: string; goalIcon: string; goalText: string;
  progress: number; target: number; hearts: number; maxHearts: number;
  tier: number; tiers: number; growth: number; combo: number; timeLeft: number;
  ability: { name: string; cd: number; max: number; active: boolean };
  boss: { name: string; hp: number; max: number } | null; phase: Phase; depth: number; carrying: number; prey: string;
}
export type Phase = "title" | "intro" | "play" | "dead" | "clear" | "warp";
export interface SessionOpts {
  hero: number; stage: number; title: boolean;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  /** the edge arrow toward the goal (CSS px), or null */
  onPointer?: (p: { x: number; y: number; a: number; col: string } | null) => void;
  onBars?: (k: number) => void;
  onClear?: (def: StageDef, coins: number) => void;
  onStageStart?: (def: StageDef) => void;
}

export class ReefSession {
  private host: HTMLElement;
  readonly r: Reef3D;
  readonly cam = new Cam3();
  private music = new ReefMusic();
  world!: World;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0; private hudKey = "";
  private ro: ResizeObserver;
  private stick = { x: 0, y: 0, on: false };
  private mouse: { x: number; y: number } | null = null;
  private abilityPress = false;
  private keys = new Set<string>();
  private salt = 0;
  private paused = false;
  private bossShown = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private bannerId = 0; private bannerT = 0; private bannerDur = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false;
  private bubbleT = 0;
  hero: number;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o; this.hero = o.hero;
    this.r = new Reef3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKeyUp);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __reef?: ReefSession }).__reef = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, this.hero, this.salt);
    this.world.auto = title || this.autoAll;
    this.world.immortal = title;
    this.r.setWorld(this.world, this.hero);
    let fl = 0; for (let x = 0; x < d.W; x += 4) fl = Math.min(fl, this.world.floor(x));
    this.cam.box = { x0: 0, x1: d.W, y0: fl - 3, y1: 1.5 };
    this.bossShown = false;
    const P = this.world.player, L = LANDS[d.land];
    this.music.play({ seed: hash(d.n, this.salt, 7), band: L.music.band, root: L.music.root, mode: L.music.mode, bpm: L.music.bpm, mood: title ? "title" : d.boss ? "boss" : "play" });
    this.cam.clearShots();
    if (title) { this.phase = "title"; this.cam.cut(P.x, P.y, this.titleDist(), 0.35, 0.12); this.setBanner(null); this.barsTo = 0; return; }
    // the swoop: just under the waves, to what the goal is about, down to your fish
    this.cam.cut(P.x - 10, -4, 34, 0.45, 0.05);
    this.cam.shot(P.x - 6, -6, 32, 0.1, 0.6, 0.35, 0.06);
    const g = this.world.goalPoint();
    if (g && d.goal !== "boss" && d.goal !== "hunt" && Math.hypot(g.x - P.x, g.y - P.y) > 14) this.cam.shot(g.x, g.y + 2, 22, 1.4, 0.8, -0.25, 0.12);
    this.cam.shot(P.x, P.y, this.wantDist(), 1.4, 0.2);
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private nextStage() {
    this.salt = 0;
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.boss ? "BOSS STAGE!" : `STAGE ${n} STARTED`, sub2: d.boss ? d.title : `${LANDS[d.land].name} · ${d.title}`, sub: goalLine(d), color: d.boss ? "#ff5a6a" : "#7afff0", kind: "start", dur: 3.6 });
    this.sfx("next", 0.8);
  }
  private restartStage() {
    this.salt++;
    this.load(this.def.n);
    this.setBanner({ title: "STAGE RESTARTED", sub2: "Out of hearts - swim again!", sub: goalLine(this.def), color: "#ffd84a", kind: "start", dur: 3.2 });
    this.sfx("restart", 0.7);
  }
  start(n: number) {
    this.salt = 0;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: d.boss ? d.title : `${LANDS[d.land].name} · ${d.title}`, sub: goalLine(d), color: d.boss ? "#ff5a6a" : "#ffd84a", kind: "start", dur: 3.6 });
    this.sfx("whoosh", 0.6);
  }
  private titleDist() { return 7 / Math.min(1, this.r.aspect) / (2 * Math.tan((this.cam.fov * Math.PI) / 360)); }
  setHero(i: number) { this.hero = i; this.r.setHero(i); this.world.player.hero = HEROES[i]; this.world.player.ability = HEROES[i].ability; }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }
  /** how far back the camera sits: the short side of the screen shows ~11 units at size 1, more as you grow */
  private wantDist() {
    const P = this.world.player;
    const units = (this.r.aspect > 1 ? 12 : 9) + P.size * 2.2 + (this.def.goal === "boss" ? 8 : 0) + (P.ability === "sonar" && P.active > 0 ? 4 : 0);
    return units / Math.min(1, this.r.aspect) / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
  }

  // ---------------------------------------------------------------- input
  /** the stick: a direction (−1..1) and whether a finger is down */
  setStick(x: number, y: number, on: boolean) { this.stick.x = x; this.stick.y = y; this.stick.on = on; }
  /** the mouse: swim toward the pointer (CSS px in the host) */
  setMouse(x: number | null, y?: number) { this.mouse = x === null ? null : { x, y: y ?? 0 }; }
  useAbility() { if (this.phase === "play") this.abilityPress = true; }
  private onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " "].includes(k)) {
      if (this.phase === "title") return;
      e.preventDefault();
      if (k === " ") { this.useAbility(); return; }
      this.keys.add(k);
    }
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(e.key.toLowerCase()); };
  pause(on: boolean) { this.paused = on; if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt * this.cam.slow, dt);
    this.r.render(this.world, this.cam, dt, this.phase === "title");
  };

  private input() {
    const inp = { x: 0, y: 0, on: false, ability: false };
    if (this.phase !== "play") return inp;
    const P = this.world.player;
    if (this.keys.size) {
      let x = 0, y = 0;
      if (this.keys.has("arrowleft") || this.keys.has("a")) x -= 1;
      if (this.keys.has("arrowright") || this.keys.has("d")) x += 1;
      if (this.keys.has("arrowup") || this.keys.has("w")) y += 1;
      if (this.keys.has("arrowdown") || this.keys.has("s")) y -= 1;
      if (x || y) { const l = Math.hypot(x, y); inp.x = x / l; inp.y = y / l; inp.on = true; }
    } else if (this.stick.on) { inp.x = this.stick.x; inp.y = this.stick.y; inp.on = Math.hypot(this.stick.x, this.stick.y) > 0.15; }
    else if (this.mouse) {
      const p = this.r.project(P.x, P.y);
      const dx = this.mouse.x - p.x, dy = -(this.mouse.y - p.y), l = Math.hypot(dx, dy);
      if (l > 14) { const k = Math.min(1, l / 120); inp.x = (dx / l) * k; inp.y = (dy / l) * k; inp.on = true; }
    }
    inp.ability = this.abilityPress; this.abilityPress = false;
    return inp;
  }

  private update(dt: number, realDt: number) {
    const w = this.world, P = w.player, d = this.def;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy) {
          if (d.boss && !this.bossShown && w.boss) {
            this.bossShown = true;
            const B = w.boss.f;
            this.cam.shot(B.x, B.y, B.size * 2.4 + 8, 1.0, 1.4, 0.4, 0.08);
            this.cam.shot(P.x, P.y, this.wantDist(), 0.9, 0.1);
            this.setBanner({ title: w.boss.name.toUpperCase(), sub: d.boss.tier === 2 ? `Warden of ${LANDS[d.land].name}` : `Guardian of ${LANDS[d.land].name}`, color: "#ff5a6a", kind: "info", dur: 2.6 });
            this.sfx("boss", 0.9); this.cam.kick(0.4);
          } else {
            this.phase = "play"; this.barsTo = 0;
            if (this.bannerDur <= 0) this.setBanner({ title: "GO!", sub: goalLine(d), color: "#7afff0", kind: "info", dur: 1.6 });
          }
        }
        break;
      case "dead":
        if (this.phaseT > 1.6) {
          const res = w.respawnPlayer();
          if (res === "restart") { this.restartStage(); return; }
          this.phase = "play";
          this.r.bubbles(P.x, P.y, 18, 1.2);
          this.r.text(P.x, P.y + P.size, w.hearts === 1 ? "LAST HEART!" : `${w.hearts} HEARTS LEFT`, w.hearts === 1 ? "#ff6a7a" : "#ffffff", true);
          this.sfx("respawn", 0.7);
        }
        break;
      case "clear": if (this.phaseT > 2.7) { this.phase = "warp"; this.phaseT = 0; this.sfx("whoosh", 0.6); } break;
      case "warp": if (this.phaseT > 0.35) { this.nextStage(); return; } break;
    }
    if (this.phase !== "warp") {
      this.acc += dt;
      let steps = 0;
      const inp = this.input();
      while (this.acc >= 1 / 60 && steps < 4) { w.step(1 / 60, inp); inp.ability = false; this.acc -= 1 / 60; steps++; this.events(); }
      if (steps === 4) this.acc = 0;
    }
    // bubbles off your tail while you swim
    this.bubbleT -= realDt;
    if (P.alive && this.bubbleT <= 0 && Math.hypot(P.vx, P.vy) > 3) { this.bubbleT = 0.18; this.r.bubbles(P.x - Math.cos(P.yaw) * P.size * 0.5, P.y, 1, 0.2); }
    // camera
    const want = this.phase === "title" ? this.titleDist() : this.phase === "clear" ? this.wantDist() * 1.35 : this.wantDist();
    this.cam.update(realDt, P.x, P.y, P.alive ? P.vx : 0, P.alive ? P.vy : 0, want, this.r.aspect);
    if (this.phase === "title") this.cam.yaw = 0.35 + Math.sin(performance.now() / 5000) * 0.25;
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // music: muffled deep down
    this.music.setMuffle(clamp((-P.y - 6) / Math.max(40, w.H) * 1.2, 0, 0.75));
    // the edge arrow toward the goal
    this.pointer();
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.15;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }
  private lastPtr = "";
  private pointer() {
    const w = this.world;
    const g = this.phase === "play" ? w.goalPoint() : null;
    let out: { x: number; y: number; a: number; col: string } | null = null;
    if (g) {
      const p = this.r.project(g.x, g.y), b = this.host.getBoundingClientRect();
      const m = 34;
      if (p.x < m || p.y < m + 60 || p.x > b.width - m || p.y > b.height - m) {
        const cx = b.width / 2, cy = b.height / 2, a = Math.atan2(p.y - cy, p.x - cx);
        const k = Math.min((cx - m) / Math.max(0.001, Math.abs(Math.cos(a))), (cy - m - 30) / Math.max(0.001, Math.abs(Math.sin(a))));
        out = { x: cx + Math.cos(a) * k, y: cy + Math.sin(a) * k, a, col: d2col(this.def.goal) };
      }
    }
    const key = out ? `${Math.round(out.x)}|${Math.round(out.y)}|${out.a.toFixed(2)}` : "";
    if (key !== this.lastPtr) { this.lastPtr = key; this.o.onPointer?.(out); }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const w = this.world;
    for (const e of w.events) this.onEvent(e, w);
    w.events.length = 0;
  }
  private onEvent(e: WorldEvent, w: World) {
    const r = this.r, cam = this.cam, P = w.player, d = this.def;
    switch (e.t) {
      case "eat": {
        const big = e.size > P.size * 0.6;
        this.sfx(big ? "chomp_big" : "chomp", big ? 0.6 : 0.35, e.x, e.y, 0.9 + Math.min(0.5, e.combo * 0.03) + (1 - Math.min(1, e.size / 3)) * 0.2);
        r.burst(e.x, e.y, "#ffffff", 4, 3); r.bubbles(e.x, e.y, big ? 6 : 3);
        if (big) cam.punchIn(0.35);
        if (e.combo >= 3) { r.text(e.x, e.y + 0.8, `COMBO ×${e.combo}`, e.combo >= 10 ? "#ff7af0" : "#ffd84a", e.combo >= 8); if (e.combo % 5 === 0) this.sfx("combo", 0.6); }
        else if (d.goal === "feast" || d.goal === "frenzy" || d.goal === "hunt") r.text(e.x, e.y + 0.6, `${Math.min(w.progress, d.target)}/${d.target}`, "#ffffff");
        break;
      }
      case "tierUp":
        this.sfx("levelup", 0.9); cam.spin(0.9, 1.7); cam.slowMo(0.45, 0.8); cam.punchIn(0.5);
        r.bubbles(P.x, P.y, 26, P.size); r.burst(P.x, P.y, "#ffd84a", 20, 6);
        this.setBanner({ title: e.tier >= TIERS.length ? "MAX SIZE!" : `SIZE ${e.tier}!`, sub: e.tier >= TIERS.length ? "Top of the food chain" : "Bigger fish are on the menu now", color: "#ffd84a", kind: "info", dur: 1.8 });
        break;
      case "dead":
        this.phase = "dead"; this.phaseT = 0;
        this.sfx("die", 0.9); cam.kick(0.7); cam.slowMo(0.3, 0.6);
        r.burst(e.x, e.y, P.hero.look.body, 26, 6, 0.16); r.bubbles(e.x, e.y, 20, 1);
        r.text(e.x, e.y + 1, e.cause === "jelly" ? "STUNG!" : e.cause === "urchin" ? "OUCH, SPIKES!" : e.cause === "mine" ? "BOOM!" : e.cause === "hook" || e.cause === "net" ? "CAUGHT!" : "CHOMPED!", "#ff6a7a", true);
        break;
      case "pearl": this.sfx("pearl", 0.7, e.x, e.y); r.burst(e.x, e.y, "#fff4fa", 12, 4); r.text(e.x, e.y + 0.6, d.goal === "pearls" ? `${w.progress}/${d.target}` : "+2", "#fff4fa", d.goal === "pearls"); break;
      case "clam": this.sfx("clam", 0.6, e.x, e.y); r.bubbles(e.x, e.y + 0.5, 8); break;
      case "chest": this.sfx("chest", 0.9, e.x, e.y); cam.kick(0.25); cam.punchIn(0.4); r.burst(e.x, e.y + 0.5, "#ffd23f", 26, 6); r.text(e.x, e.y + 1.5, d.goal === "treasure" ? `CHEST ${w.progress}/${d.target}` : "TREASURE!", "#ffd23f", true); break;
      case "coin": this.sfx("coin", 0.35, e.x, e.y, 0.95 + (w.coinsGot % 6) * 0.04); r.burst(e.x, e.y, "#ffd23f", 4, 2.5); break;
      case "ring": this.sfx("ring", 0.8, e.x, e.y, 1 + Math.min(0.5, e.n * 0.04)); r.burst(e.x, e.y, "#7afff0", 22, 7); r.text(e.x, e.y + 1.2, `${e.n}/${d.target}`, "#7afff0", true); break;
      case "ringsReset": this.sfx("reset", 0.7); this.setBanner({ title: "TOO SLOW!", sub: "The rings reset - start again from 1", color: "#ff8a5a", kind: "info", dur: 2.4 }); break;
      case "baby": this.sfx("baby", 0.7, e.x, e.y); r.text(e.x, e.y + 0.8, "FOLLOW ME!", "#ffd23f"); r.bubbles(e.x, e.y, 6); break;
      case "deliver": this.sfx("deliver", 0.9, e.x, e.y); r.burst(e.x, e.y + 1, "#ff9ad8", 30, 7); r.text(e.x, e.y + 2, `+${e.n} HOME!`, "#ffd84a", true); break;
      case "wave": this.sfx("wave", 0.7); this.setBanner({ title: `WAVE ${e.n}!`, sub: "Hunters incoming", color: "#ff8a5a", kind: "info", dur: 1.6 }); break;
      case "frenzyReset": this.sfx("reset", 0.7); this.setBanner({ title: "TIME UP!", sub: "The frenzy starts again", color: "#ff8a5a", kind: "info", dur: 2.2 }); break;
      case "ability": {
        const k = e.k;
        this.sfx(k, 0.8, e.x, e.y);
        const col: Record<string, string> = { dash: "#ffffff", puff: "#ffd23f", ink: "#3a1a4a", zap: "#ffe04a", lure: "#7affe0", shell: "#9ae07a", sonar: "#bfe8ff", charge: "#5af0ff", whirl: "#bfe8ff", golden: "#ffd23f", freeze: "#bfe8ff", frenzy: "#ff5a6a" };
        r.burst(e.x, e.y, col[k], k === "ink" ? 40 : 22, k === "zap" || k === "freeze" ? 9 : 5, k === "ink" ? 0.28 : 0.12);
        if (k === "zap" || k === "freeze" || k === "whirl") cam.kick(0.25);
        r.text(e.x, e.y + P.size, P.hero.abilityName.toUpperCase() + "!", col[k] === "#3a1a4a" ? "#c08aff" : col[k], true);
        break;
      }
      case "bossAim": this.sfx("boss_aim", 0.6, e.x, e.y); break;
      case "bossCharge": this.sfx("boss_charge", 0.8, e.x, e.y); cam.kick(0.25); break;
      case "bossStun": this.sfx("boss_stun", 0.9, e.x, e.y); cam.kick(0.6); cam.slowMo(0.4, 0.5); r.bubbles(e.x, e.y, 24, 3); r.text(e.x, e.y + 3, "STUNNED! BITE ITS TAIL!", "#ffd84a", true); break;
      case "bossHit": this.sfx("boss_hit", 0.9, e.x, e.y); cam.kick(0.6); cam.punchIn(0.7); cam.slowMo(0.3, 0.45); r.burst(e.x, e.y, "#ffd84a", 30, 8, 0.18); r.text(e.x, e.y + 2, e.hp > 0 ? `HIT! ${e.hp} LEFT` : "DOWN!", "#ffd84a", true); break;
      case "bossDown": this.sfx("boss_down", 1); cam.kick(1); cam.slowMo(0.2, 1.1); for (let i = 0; i < 4; i++) r.burst(e.x + (Math.random() - 0.5) * 6, e.y + (Math.random() - 0.5) * 4, ["#ffffff", "#ffd84a", "#ff6a4a", "#7afff0"][i], 26, 9, 0.2); r.bubbles(e.x, e.y, 40, 4); break;
      case "sting": this.sfx("sting", 0.7, e.x, e.y); r.burst(e.x, e.y, "#ff9ad8", 10, 4); break;
      case "boom": this.sfx("boom", 0.9, e.x, e.y); cam.kick(0.7); r.burst(e.x, e.y, "#ff8a2a", 30, 9, 0.2); r.bubbles(e.x, e.y, 30, 2); break;
      case "hooked": this.sfx("hook", 0.8, e.x, e.y); break;
      case "near": this.sfx("warn", 0.3); break;
      case "goal": this.clearStage(); break;
      default: break;
    }
  }
  private clearStage() {
    if (this.phase === "clear" || this.phase === "title") return;
    const d = this.def, w = this.world, P = w.player;
    this.phase = "clear"; this.phaseT = 0;
    this.cam.slowMo(0.3, 0.9); this.cam.kick(0.3); this.cam.spin(0.6, 2.4); this.barsTo = 1;
    this.music.duck(2.4);
    this.sfx("clear", 1);
    const coins = 5 + Math.round(d.d * 10) + Math.floor(w.coinsGot / 2) + (d.boss ? 25 : 0) + (P.ability === "golden" ? 5 : 0);
    this.setBanner({ title: "STAGE CLEAR!", sub: `+${coins} coins`, color: "#ffd84a", kind: "clear", dur: 2.6 });
    for (let i = 0; i < 5; i++) this.r.burst(P.x + (Math.random() - 0.5) * 6, P.y + (Math.random() - 0.5) * 4, ["#ffd84a", "#7afff0", "#ff9ad8", "#ffffff", "#7aff9a"][i], 22, 7);
    this.r.bubbles(P.x, P.y, 30, 3);
    P.invuln = 99;
    this.o.onClear?.(d, coins);
  }

  private sfx(k: ReefSfx, gain: number, x?: number, y?: number, rate = 1) {
    if (this.phase === "title" && k !== "tap" && k !== "select") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 40) return;
    this.sndT[k] = now;
    let pan = 0, g = gain;
    if (x !== undefined && y !== undefined) {
      const dx = x - this.cam.x, dy = y - this.cam.y, half = this.cam.dist * 0.4 * Math.max(0.5, this.r.aspect);
      pan = clamp(dx / Math.max(1, half), -1, 1) * 0.8;
      g *= clamp(1 - Math.hypot(dx, dy) / 40, 0.12, 1);
    }
    audio.play(reefSound(k), { gain: g, pan, rate, duck: k === "clear" || k === "boss_down" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, P = w.player, H = P.hero;
    const info = GOAL_INFO[d.goal];
    return {
      n: d.n, title: d.title, land: LANDS[d.land].name, goalIcon: info.icon, goalText: goalLine(d),
      progress: Math.min(d.target, Math.floor(w.progress)), target: d.target, hearts: w.hearts, maxHearts: w.maxHearts,
      tier: P.tier, tiers: TIERS.length, growth: Math.round(w.growth() * 40) / 40, combo: w.combo, timeLeft: d.goal === "rings" && w.ringI < w.rings.length ? Math.max(0, Math.ceil(w.ringT)) : d.goal === "frenzy" ? Math.max(0, Math.ceil(d.time - w.frenzyT)) : 0,
      ability: { name: H.abilityName, cd: Math.ceil(P.cd), max: H.cooldown, active: P.active > 0 || P.burst > 0 },
      boss: w.boss ? { name: w.boss.name, hp: Math.max(0, w.boss.hp), max: w.boss.max } : null,
      phase: this.phase, depth: Math.max(0, Math.round(-P.y)), carrying: w.train.length, prey: d.goal === "hunt" ? speciesName(d.prey) : "",
    };
  }
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; }
  /** the colour of the hunted species (the HUD badge) */
  preyColor() { return SPECIES[this.def.prey]?.look.body ?? "#ffffff"; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKeyUp);
    this.music.dispose();
    this.r.dispose();
    const g = window as unknown as { __reef?: ReefSession };
    if (g.__reef === this) delete g.__reef;
  }
}

function d2col(goal: string) {
  return ({ pearls: "#fff4fa", treasure: "#ffd23f", rescue: "#ffd23f", rings: "#7afff0", deep: "#7affe0", boss: "#ff5a6a", hunt: "#ff9a7a" } as Record<string, string>)[goal] ?? "#ffffff";
}
