// Lanternlost — the session: the loop, the stage flow, the cinematic camera and the sound.
// A floor opens on a slow glide: from the lift at the far end of the floor, past something waiting in the dark (its
// eyes catch the light), down to Wren and the lantern — then you play. The camera punches in when something sees you,
// snaps to its face when it catches you (and wakes you at the last safe lamp you passed), shakes when the halls shift
// or a breaker slams, pulls back when the lights come on, and when you reach the open lift it pushes in as you step
// inside and the doors close with a ding. Then the next floor starts by itself with a "STAGE N STARTED" banner — no
// menus between stages. Lose your last heart and the same stage starts over after a moment, a little easier after a
// few tries. Every sound is placed round you: steps, doors, things breathing left or right and muffled behind walls.
import { audio, type Sound } from "@/lib/audio";
import { FrameGovernor, autoQuality } from "@/lib/perf";
import { LnCam } from "./camera";
import { Rng, clamp, hash } from "./core";
import { LnEngine } from "./engine";
import { LnMusic } from "./music";
import { LnRender, drawMap } from "./render";
import { lanternById } from "./save";
import { type Ev, Sim } from "./sim";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { MON_NAME, WORLDS, type Band, type MonKind } from "./worlds";

export const LN_SFX = [
  "tap", "select", "buy", "start", "next",
  "step_soft", "step_hard", "step_water", "step_metal",
  "glimmer", "keycard", "door_open", "door_locked", "fuse", "fuse_in", "power_on", "breaker", "breaker_tick", "beacon", "radio_ping",
  "battery", "heart", "flare_pick", "flare", "token", "hide", "unhide",
  "lift_open", "lift_ding", "lift_close", "escape", "win", "fail", "hurt", "caught", "sting", "seen", "heard", "lost", "glimpse",
  "hummer_buzz", "grinner_giggle", "skitter_click", "mimic_bite", "drifter_moan", "echo_step", "watcher_alarm", "howler_howl", "howler_pant",
  "warden_charge", "warden_slam", "boss", "shift_warn", "shift", "train_horn", "train_pass", "steam_hiss", "spark_zap", "splash", "slip",
  "tired", "battery_low", "battery_dead", "journal", "reveal", "wake", "melt", "safe", "hold_done",
] as const;
export type LnSfx = (typeof LN_SFX)[number];
export const lnSound = (k: LnSfx) => `a:lantern_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "fail"; dur: number; id: number }
export interface Pop { text: string; color: string; big: boolean; id: number }
export type Phase = "title" | "intro" | "play" | "caught" | "escape" | "clear" | "fail";
export interface Hud {
  n: number; title: string; world: string; type: StageType; typeName: string; typeIcon: string; goal: string; remix: boolean;
  hearts: number; battery: number; stamina: number; tired: boolean; flares: number; tokens: number;
  got: number; need: number; holdLeft: number; keys: boolean[];
  action: string; hidden: boolean; open: boolean; threat: number; dark: boolean;
  boss: string; phase: Phase; auto: boolean; arrow: number | null;
}
export interface SessionOpts {
  stage: number; title: boolean; lantern: () => string; hearts: () => number; flares: () => number; assist: (n: number) => number;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onPop?: (p: Pop) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, tokens: number, hearts: number, flares: number, caught: number) => void;
  onFail?: (def: StageDef, tokens: number, caught: number) => void;
  onFlash?: (kind: "hurt" | "caught" | "seen" | "escape" | "flare") => void;
  onTip?: (key: string) => void;
  onMeet?: (k: MonKind) => void;
}

export class LnSession {
  private host: HTMLElement;
  readonly r: LnRender;
  readonly cam = new LnCam();
  private music = new LnMusic();
  private engine = new LnEngine();
  private gov: FrameGovernor;
  s!: Sim;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0; private hudKey = "";
  private ro: ResizeObserver;
  private paused = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private bannerT = 0; private bannerDur = 0; private bannerId = 0; private popId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false;
  private song = -1;
  private wasSeen = false; private calmT = 0;
  private escT = 0; private escStep = 0;
  private titleT = 0;
  private pingT = 0; private ambT = 4;
  private pullT = 0;
  /** a closer camera for the card clip (the recorder sets it); 1 in the game */
  viewZoom = 1;
  // input
  private stickX = 0; private stickY = 0; private keyX = 0; private keyY = 0; private keyRun = false; private keySneak = false; private runBtn = false;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new LnRender(host, autoQuality());
    this.gov = new FrameGovernor((sc) => this.r.setScale(sc), 0.6);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __lantern?: LnSession }).__lantern = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  /** where the camera wants to be in play: over you, a little ahead of your light */
  private follow() {
    const p = this.s.p, title = this.phase === "title";
    const lead = p.hidden >= 0 ? 0 : title ? 0.8 : 1.3;
    return { x: p.x + Math.cos(p.face) * lead, y: p.y - 0.35 + Math.sin(p.face) * lead * 0.85, zoom: (title ? 0.82 : p.hidden >= 0 ? 1.12 : this.pullT > 0 ? 0.84 : 1) * this.viewZoom, rot: 0 };
  }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    const Ln = lanternById(this.o.lantern());
    this.s = new Sim(d, { hearts: free ? 3 : this.o.hearts(), flares: free ? 1 : this.o.flares(), assist: free ? 0 : this.o.assist(n), range: 6.4 * Ln.range, cone: 0.62 * Ln.cone, drainK: Ln.battery });
    const s = this.s;
    s.auto = free; s.immortal = free; s.autoSkill = title ? 0.85 : 1;
    this.r.setSim(s);
    this.wasSeen = false; this.escT = 0; this.escStep = 0; this.titleT = 0; this.calmT = 0; this.pullT = 0;
    this.song = -1;
    this.cam.clearShots();
    this.playSong(title ? "title" : d.type === "boss" ? "boss" : "explore");
    const p = s.p, F = this.follow();
    if (title) { this.phase = "title"; this.cam.cut({ ...F, zoom: 0.82 }); this.setBanner(null); this.barsTo = 0; return; }
    // the opening: from the lift, past something in the dark, down to you
    const L = s.L;
    this.cam.cut({ x: L.lift.px + 0.5, y: L.lift.py, zoom: 0.7, rot: -0.03 });
    this.cam.shot({ x: L.lift.px + 0.5, y: L.lift.py + 0.3, zoom: 0.78, rot: -0.02 }, 1.1, 0.15);
    const boss = s.ms.find((m) => m.kind === "warden");
    const m = boss ?? s.ms.find((x) => x.kind !== "watcher" && x.kind !== "echo" && x.kind !== "mimic" && Math.hypot(x.x - p.x, x.y - p.y) > 6);
    if (m) {
      this.cam.shot({ x: m.x, y: m.y - 0.6, zoom: boss ? 1.45 : 1.25, rot: 0.035 }, 1.4, boss ? 1.1 : 0.7);
    }
    this.cam.shot({ x: F.x, y: F.y, zoom: 1.12, rot: 0 }, 1.4, 0.1);
    this.cam.shot(F, 0.5, 0);
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private playSong(mood: "title" | "explore" | "boss") {
    const d = this.def, k = mood === "title" ? 0 : mood === "boss" ? 2 : 1;
    if (k === this.song) return;
    this.song = k;
    const W = WORLDS[d.w], rr = new Rng(hash(d.n, k, 0x9e3));
    const band: Band = mood === "boss" ? rr.pick(["choir", "strings", "metal"] as Band[]) : d.remix && rr.chance(0.5) ? WORLDS[d.w2].band : W.band;
    this.music.play({ seed: hash(d.n, k, 0xbeef), band, root: W.root + rr.pick([0, 2, -2, 3, -3, 5]), mode: mood === "boss" ? "phr" : W.mode, bpm: W.bpm + rr.int(-6, 8), mood });
    this.music.intensity(mood === "boss" ? 0.6 : 0.25);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private color(d: StageDef) { return d.type === "boss" ? "#ff4a5a" : WORLDS[d.w].lamp; }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? d.bossName : `STAGE ${n} STARTED`, sub2: d.type === "boss" ? `WARDEN · Stage ${n} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.4 });
    this.sfx(d.type === "boss" ? "boss" : "next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? d.bossName : `STAGE ${n}`, sub2: d.type === "boss" ? `WARDEN · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.4 });
    this.sfx(d.type === "boss" ? "boss" : "start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }
  private pop(text: string, color = "#ffffff", big = false) {
    if (this.phase === "title" || (this.autoAll && !big)) return;
    this.o.onPop?.({ text, color, big, id: ++this.popId });
  }
  private tip(k: string) { if (this.phase !== "title" && !this.autoAll) this.o.onTip?.(k); }

  // ---------------------------------------------------------------- input
  /** the move stick: x right, y down (-1..1); a little sneaks, further walks */
  stick(x: number, y: number) { this.stickX = clamp(x, -1, 1); this.stickY = clamp(y, -1, 1); }
  keys(x: number, y: number, run: boolean, sneak: boolean) { this.keyX = x; this.keyY = y; this.keyRun = run; this.keySneak = sneak; }
  sprint(on: boolean) { this.runBtn = on; }
  act() { if (this.phase !== "play" || this.s.auto) return; this.s.act(); this.events(); }
  flare() {
    if (this.phase !== "play" || this.s.auto) return;
    if (!this.s.flare()) { this.sfx("tap", 0.3); this.pop(this.s.p.flares <= 0 ? "No flares left" : "", "#ffb060"); }
    this.events();
  }
  pause(on: boolean) { this.paused = on; this.music.pause(on); this.engine.pause(on); if (!on) this.last = performance.now(); }
  drawMap(g: CanvasRenderingContext2D, w: number, h: number) { const t = this.s.target(); drawMap(g, this.s, w, h, t); }

  private controls() {
    const s = this.s;
    if (s.auto) return;
    if (this.phase !== "play") { s.mx = 0; s.my = 0; s.runOn = false; return; }
    let mx = this.stickX + this.keyX, my = this.stickY + this.keyY;
    const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    const keyed = this.keyX !== 0 || this.keyY !== 0;
    if (keyed && !this.stickX && !this.stickY) { const k = this.keySneak ? 0.35 : 0.9; mx *= k; my *= k; }
    s.mx = mx; s.my = my; s.runOn = this.runBtn || (keyed && this.keyRun);
  }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt * this.cam.slow, dt);
    if (this.disposed) return;
    this.cam.update(dt, this.follow());
    const s = this.s;
    const lift = s.open ? (this.phase === "escape" && this.escStep >= 2 ? 0 : this.phase === "clear" ? 0 : 1) : 0;
    this.r.render(s, this.cam, dt * this.cam.slow, { phase: this.phase === "escape" && this.escStep >= 2 ? "escaped" : this.phase === "clear" ? "escaped" : this.phase, reveal: this.phase === "intro" && this.cam.busy, dim: this.phase === "clear" ? Math.min(0.85, this.phaseT * 0.5) : 0, hideFx: 0, lift });
    this.engine.update(s, this.cam.cur.rot, dt, !this.paused && this.phase !== "title");
  };

  private update(dt: number, realDt: number) {
    const s = this.s;
    this.phaseT += realDt;
    if (this.pullT > 0) this.pullT -= realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy || this.phaseT > 6) {
          this.cam.release(0.3);
          this.phase = "play"; this.phaseT = 0; this.barsTo = 0;
          if (s.def.type === "chase") { this.sfx("sting", 0.8); this.cam.kick(0.6); this.o.onFlash?.("seen"); this.pop("RUN!", "#ff4a3a", true); }
          this.tip("move");
        }
        break;
      case "escape": this.escape(realDt); break;
      case "clear": if (this.phaseT > 2.4) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 3.2) {
          this.o.onFail?.(this.def, s.p.tokens, s.catches);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The halls are a little kinder this time. You've got this!" : goalText(this.def), color: "#ffb02e", kind: "start", dur: 3.6 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title") {
      this.titleT += realDt;
      if (s.over || this.titleT > 70 || s.escaping) { this.load(this.def.n + 1, true); return; }
    }
    this.controls();
    if (this.phase === "play" || this.phase === "title" || this.phase === "caught") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) {
        s.step(1 / 60);
        this.acc -= 1 / 60; steps++;
        this.events();
        if (this.disposed || this.s !== s) return;
        if (this.phase === "play" && s.over === "fail") { this.failStage(); break; }
        if (this.phase !== "play" && this.phase !== "title" && this.phase !== "caught") break;
      }
      if (steps === 4) this.acc = 0;
    }
    if (this.phase === "caught" && (s.caughtT <= 0 || s.over === "fail")) {
      if (s.over === "fail") { if (this.phaseT > 1.3) this.failStage(); }
      else { this.phase = "play"; this.cam.clearShots(); this.afterCaught(); }
    }
    if (this.phase === "play") this.watch(realDt);
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    this.ambience(realDt);
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.1;
      const hd = this.hud(), key = JSON.stringify(hd);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(hd); }
    }
  }
  /** the halls themselves: a flicker, a distant door, the radio on Lost Signal */
  private ambience(dt: number) {
    if (this.phase === "title" || this.phase === "intro") return;
    const s = this.s, p = s.p;
    if (s.def.type === "signal" && p.beacon < s.L.beacons.length && this.phase === "play") {
      const b = s.L.beacons[p.beacon], d = Math.hypot(b.x - p.x, b.y - p.y);
      this.pingT -= dt;
      if (this.pingT <= 0) { this.pingT = clamp(0.18 + d * 0.07, 0.2, 2.2); this.sfxAt("radio_ping", 0.32, b.x, b.y, 1 + clamp(1 - d / 20, 0, 1) * 0.4); }
    }
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 5 + Math.random() * 8;
      const k: LnSfx = Math.random() < 0.5 ? "door_open" : Math.random() < 0.5 ? "spark_zap" : "echo_step";
      audio.play(lnSound(k), { gain: 0.05 + Math.random() * 0.04, pan: (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.45), rate: 0.6 + Math.random() * 0.3 });
    }
  }
  /** the danger: the music, the vignette */
  private watch(dt: number) {
    const s = this.s, p = s.p;
    let threat = 0;
    for (const m of s.ms) {
      if (m.kind === "watcher" || m.state === "wait" || m.state === "disguise") continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (m.state === "chase" || m.state === "charge" || m.state === "wind") threat = Math.max(threat, 0.92);
      else if ((m.state === "hunt" || m.state === "search") && d < 12) threat = Math.max(threat, 0.6);
      else if (d < 7) threat = Math.max(threat, 0.45);
    }
    if (s.def.type === "chase") threat = Math.max(threat, 0.85);
    const chasing = threat > 0.9;
    if (chasing) this.calmT = 0; else this.calmT += dt;
    if (!chasing && this.wasSeen && this.calmT > 3) this.wasSeen = false;
    this.music.intensity(this.def.type === "boss" ? Math.max(0.6, threat) : Math.max(0.22, threat));
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const s = this.s;
    if (!s.events.length) return;
    const list = s.events.splice(0);
    for (const e of list) { this.onEvent(e, s); if (this.s !== s) return; }
  }
  private buzz(ms: number | number[]) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private voiceOf(k: MonKind): LnSfx { return k === "hummer" ? "hummer_buzz" : k === "grinner" ? "grinner_giggle" : k === "skitter" ? "skitter_click" : k === "mimic" ? "mimic_bite" : k === "drifter" ? "drifter_moan" : k === "echo" ? "echo_step" : k === "watcher" ? "watcher_alarm" : k === "howler" ? "howler_howl" : "warden_charge"; }
  private onEvent(e: Ev, s: Sim) {
    const p = s.p, d = this.def, L = s.L;
    const fk = WORLDS[d.w].floor;
    switch (e.t) {
      case "step": this.sfx(e.floor === "water" ? "step_water" : e.floor === "slip" ? "slip" : fk === "grate" ? "step_metal" : fk === "carpet" || fk === "moss" || fk === "neon" ? "step_soft" : "step_hard", e.run ? 0.3 : 0.15, 0.9 + Math.random() * 0.2); break;
      case "pick": {
        switch (e.kind) {
          case "glimmer": { this.sfx("glimmer", 0.6, 1 + p.glimmers * 0.04); const left = d.glimmers - p.glimmers; this.pop(left > 0 ? `✨ ${p.glimmers}/${d.glimmers}` : "ALL GLIMMERS!", "#fff2a8", left === 0); this.buzz(15); break; }
          case "key": { this.sfx("keycard", 0.7); const got = p.keys.filter(Boolean).length; this.pop(L.keys > 1 ? `KEYCARD ${got}/${L.keys}` : "KEYCARD!", "#ffd23a", true); this.buzz(30); break; }
          case "fuse": this.sfx("fuse", 0.6); this.pop(`FUSE ${p.fuses + p.fusesIn}/${d.fuses}`, "#8ad8ff", true); break;
          case "battery": this.sfx("battery", 0.6); this.pop("Battery 🔋", "#7affb0"); break;
          case "heart": this.sfx("heart", 0.7); this.pop("+1 ❤", "#ff4a7a", true); break;
          case "flare": this.sfx("flare_pick", 0.6); this.pop("+1 flare", "#ff8a5a"); break;
          case "token": this.sfx("token", 0.4, 1 + Math.random() * 0.15); this.pop("+1 ◈", "#ffc84a"); break;
        }
        break;
      }
      case "door": this.sfxAt("door_open", 0.55, L.doors.find((q) => q.key === e.key)?.x ?? p.x, L.doors.find((q) => q.key === e.key)?.y ?? p.y); break;
      case "locked": this.sfx("door_locked", 0.5); this.pop("Locked — find its keycard 💳", "#ffb060"); break;
      case "hide": this.sfx("hide", 0.55); this.tip("hide"); break;
      case "unhide": this.sfx("unhide", 0.5); break;
      case "glimpse": { const m = s.ms[e.i]; this.sfxAt("glimpse", 0.45, m.x, m.y); this.pop("👁 It noticed something…", "#ffb060"); this.tip("sneak"); break; }
      case "seen": {
        const m = s.ms[e.i];
        this.sfxAt(m.kind === "howler" ? "howler_howl" : "seen", 0.75, m.x, m.y);
        if (!this.wasSeen) {
          this.wasSeen = true;
          this.sfx("sting", 0.7); this.music.duck(0.5);
          this.cam.punchIn(1); this.cam.kick(0.5); this.o.onFlash?.("seen"); this.buzz([40, 30, 60]);
          this.pop("IT SEES YOU — RUN!", "#ff3a2a", true);
          this.tip("chase");
        }
        break;
      }
      case "heard": { const m = s.ms[e.i]; this.sfxAt("heard", 0.4, m.x, m.y); this.tip("sneak"); break; }
      case "lost": { const m = s.ms[e.i]; this.sfxAt("lost", 0.35, m.x, m.y); break; }
      case "growl": { const m = s.ms[e.i]; this.sfxAt(this.voiceOf(m.kind), 0.45, m.x, m.y); break; }
      case "reveal": {
        const m = s.ms[e.i];
        this.sfxAt("reveal", 0.55, m.x, m.y);
        this.o.onMeet?.(m.kind);
        this.tip(`m:${m.kind}`);
        break;
      }
      case "mimic": { const m = s.ms[e.i]; this.sfxAt("mimic_bite", 0.8, m.x, m.y); this.cam.kick(0.4); this.pop("A MIMIC!", "#ff5a4a", true); this.tip("m:mimic"); break; }
      case "melt": { const m = s.ms[e.i]; this.sfxAt("melt", 0.6, m.x, m.y); this.pop("It melted away", "#c8d8ff"); break; }
      case "rest": { const m = s.ms[e.i]; this.sfxAt("howler_pant", 0.5, m.x, m.y); break; }
      case "alarm": { const m = s.ms[e.i]; this.sfxAt("watcher_alarm", 0.75, m.x, m.y); this.cam.kick(0.3); this.pop("THE WATCHER SAW YOU!", "#ff3a2a", true); this.tip("m:watcher"); this.buzz(60); break; }
      case "charge": { const m = s.ms[e.i]; this.sfxAt("warden_charge", 0.8, m.x, m.y); this.tip("charge"); break; }
      case "slam": { const m = s.ms[e.i]; this.sfxAt("warden_slam", 0.85, m.x, m.y); this.cam.kick(0.7); this.buzz(40); break; }
      case "caught": this.caught(e.i); break;
      case "hurt": {
        this.sfx(e.k === "train" ? "train_pass" : e.k === "steam" ? "steam_hiss" : "spark_zap", 0.8); this.sfx("hurt", 0.7);
        this.o.onFlash?.("hurt"); this.cam.kick(0.6); this.buzz([50, 30, 50]); this.r.hit();
        this.pop(p.hearts > 0 ? `OUCH! ${p.hearts} ❤ left` : "", "#ff4a3a", true);
        break;
      }
      case "flare": this.sfx("flare", 0.85); this.o.onFlash?.("flare"); this.cam.kick(0.3); if (e.n > 0) this.pop(e.n > 1 ? `${e.n} stunned!` : "Stunned!", "#ffd890"); this.tip("flare"); break;
      case "open": {
        this.sfx("lift_open", 0.7); this.sfx("lift_ding", 0.5);
        if (d.type !== "chase" && d.type !== "keys") this.setBanner({ title: "THE LIFT IS OPEN", sub: "Follow the arrow to it — go!", color: "#7aff9a", kind: "info", dur: 2.6 });
        else if (d.type === "keys") this.pop("THE LIFT IS OPEN!", "#7aff9a", true);
        break;
      }
      case "fuseIn": this.sfx("fuse_in", 0.7); if (e.left > 0) this.pop(`${e.left} more fuse${e.left > 1 ? "s" : ""}`, "#8ad8ff"); break;
      case "power": this.sfx("power_on", 0.85); this.pop("The lights are back!", "#ffe080", true); this.pullT = 1.6; this.cam.kick(0.2); break;
      case "beacon": this.sfx("beacon", 0.75); this.pop(e.left > 0 ? `BEACON ${e.k} · ${e.left} to go` : "SIGNAL FOUND!", "#ffd23a", true); this.buzz(25); break;
      case "breaking": this.sfx("breaker_tick", 0.4, 1 + e.k * 0.1); break;
      case "breaker": this.sfx("breaker", 0.85); this.cam.kick(0.45); this.pop(e.left > 0 ? `BREAKER! ${e.left} to go` : "ALL BREAKERS THROWN!", "#ffd23a", true); this.buzz(40); break;
      case "shiftWarn": this.sfx("shift_warn", 0.6); this.pop("The halls are shifting…", "#ff8ad8"); break;
      case "shift": this.sfx("shift", 0.8); this.cam.kick(0.55); this.buzz(50); break;
      case "trainWarn": { const h = L.haz[e.id]; this.sfxAt("train_horn", 0.6, h.x + h.w / 2, h.y); break; }
      case "train": { const h = L.haz[e.id]; this.sfxAt("train_pass", 0.55, h.x + h.w / 2, h.y); break; }
      case "battery": if (e.k === "low") { this.sfx("battery_low", 0.5); this.pop("Battery low 🔋", "#ffb060"); this.tip("battery"); } else { this.sfx("battery_dead", 0.6); this.pop("Your lantern died. Find a battery!", "#ff6a5a", true); } break;
      case "tired": this.sfx("tired", 0.5); this.pop("Out of breath!", "#a8c8ff"); break;
      case "safe": this.sfx("safe", 0.5); this.pop("Safe lamp ✓", "#a8ffb0"); this.tip("safe"); break;
      case "wake": if (d.n > 1) break; this.sfx("wake", 0.6); this.pop("Something is awake…", "#ff6a5a", true); break;
      case "hold": this.sfx("hold_done", 0.8); this.setBanner({ title: "THE LIFT IS HERE!", sub: "Get to it — go!", color: "#7aff9a", kind: "info", dur: 2.6 }); break;
      case "escape": this.beginEscape(); break;
    }
  }
  private caught(i: number) {
    const s = this.s, m = s.ms[i], p = s.p;
    this.phase = "caught"; this.phaseT = 0;
    this.sfx("caught", 0.95); this.sfxAt(this.voiceOf(m.kind), 0.8, m.x, m.y); this.music.duck(1.6);
    this.o.onFlash?.("caught"); this.buzz([60, 40, 140]);
    // the camera snaps to its face
    const fy = m.kind === "warden" ? 1.5 : m.kind === "hummer" ? 1.2 : 0.5;
    this.cam.clearShots();
    this.cam.shot({ x: (m.x + p.x) / 2, y: m.y - fy * 0.6, zoom: 1.5, rot: 0.05 }, 0.16, 0, "out");
    this.cam.shot({ x: m.x, y: m.y - fy, zoom: 2.1, rot: -0.07 }, 0.7, 0.55);
    this.cam.kick(1); this.cam.slowMo(0.35, 0.6);
    if (!s.over) this.pop(p.hearts > 0 ? `CAUGHT! ${p.hearts} ❤ left` : "", "#ff3a2a", true);
  }
  private afterCaught() {
    const s = this.s;
    this.o.onFlash?.("hurt");
    this.sfx("wake", 0.4);
    this.wasSeen = false;
    this.cam.snap(this.follow());
    if (s.p.hearts === 1) this.pop("LAST HEART — be careful!", "#ff4a6a", true);
    else this.pop("You woke at the safe lamp", "#a8ffb0");
  }
  private failStage() {
    if (this.phase === "fail") return;
    this.phase = "fail"; this.phaseT = 0;
    this.sfx("fail", 0.85);
    this.setBanner({ title: "OUT OF HEARTS", sub: this.s.failWhy, sub2: `Restarting stage ${this.def.n}…`, color: "#ff4a3a", kind: "fail", dur: 3.1 });
  }
  /** the lift: you step inside, the camera pushes in, the doors close, ding */
  private beginEscape() {
    this.phase = "escape"; this.phaseT = 0; this.escT = 0; this.escStep = 0;
    this.sfx("escape", 0.8); this.music.resolve();
    const L = this.s.L;
    this.cam.shot({ x: L.lift.x + 0.5, y: L.lift.y + 0.4, zoom: 1.55, rot: 0 }, 1.0, 2.2);
    this.barsTo = 1;
  }
  private escape(dt: number) {
    const s = this.s, p = s.p, L = s.L;
    this.escT += dt;
    // walk into the lift
    const tx = L.lift.x + 0.5, ty = L.lift.y + 0.75;
    const dx = tx - p.x, dy = ty - p.y, dl = Math.hypot(dx, dy);
    if (this.escStep === 0) {
      if (dl > 0.04) { const v = Math.min(dl, 2.2 * dt); p.x += (dx / dl) * v; p.y += (dy / dl) * v; p.vx = (dx / dl) * 2.2; p.vy = (dy / dl) * 2.2; p.face = Math.atan2(dy, dx); }
      else { p.vx = p.vy = 0; p.face = Math.PI / 2; }
      if (this.escT > 0.9) { this.escStep = 1; p.face = Math.PI / 2; p.vx = p.vy = 0; }
    }
    if (this.escStep === 1 && this.escT > 1.25) { this.escStep = 2; this.sfx("lift_close", 0.7); }
    if (this.escStep === 2 && this.escT > 1.9) { this.escStep = 3; this.sfx("lift_ding", 0.7); this.o.onFlash?.("escape"); s.win(); this.clearStage(); }
  }
  private clearStage() {
    const s = this.s, d = this.def;
    this.phase = "clear"; this.phaseT = 0;
    this.sfx("win", 0.85);
    const tokens = s.p.tokens + (d.type === "boss" ? 15 : 5);
    this.setBanner({ title: d.type === "boss" ? "WARDEN ESCAPED!" : "ESCAPED!", sub: `+${tokens} ◈  ·  ${"❤".repeat(Math.max(0, s.p.hearts))}`, sub2: s.catches === 0 && s.hurts === 0 ? "Not caught once!" : `Caught ${s.catches}×`, color: "#7aff9a", kind: "clear", dur: 2.3 });
    this.o.onClear?.(d, tokens, s.p.hearts, s.p.flares, s.catches);
  }

  /** a sound from you (centre) */
  private sfx(k: LnSfx, gain: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 55) return;
    this.sndT[k] = now;
    audio.play(lnSound(k), { gain, rate, duck: k === "caught" || k === "win" || k === "fail" || k === "sting" });
  }
  /** a sound somewhere on the floor: panned by where it is on screen, quieter far away and behind walls */
  private sfxAt(k: LnSfx, gain: number, x: number, y: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    const s = this.s, p = s.p, rot = this.cam.cur.rot;
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    const sx = dx * Math.cos(rot) + dy * Math.sin(rot);
    const pan = d < 0.5 ? 0 : clamp((sx / d) * Math.min(1, d / 3), -1, 1) * 0.9;
    const far = clamp(1 - d / 24, 0.08, 1);
    const wall = d < 1.5 || clearLineOk(s, p.x, p.y, x, y) ? 1 : 0.45;
    audio.play(lnSound(k), { gain: gain * far * wall, pan, rate });
  }

  hud(): Hud {
    const s = this.s, d = this.def, p = s.p, pr = s.progress();
    let threat = 0;
    for (const m of s.ms) { if (m.kind === "watcher" || m.state === "wait" || m.state === "disguise") continue; const dd = Math.hypot(m.x - p.x, m.y - p.y); if (m.state === "chase" || m.state === "charge") threat = Math.max(threat, clamp(1 - dd / 12, 0.4, 1)); else threat = Math.max(threat, clamp(1 - dd / 7, 0, 0.5)); }
    const t = s.target();
    const ctx = s.context();
    return {
      n: d.n, title: d.title, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: goalText(d), remix: d.remix,
      hearts: p.hearts, battery: Math.round(p.battery * 50) / 50, stamina: Math.round(p.stamina * 25) / 25, tired: p.tired, flares: p.flares, tokens: p.tokens,
      got: pr.got, need: pr.need, holdLeft: d.type === "holdout" ? Math.max(0, Math.ceil(d.hold - s.time)) : -1, keys: p.keys.slice(),
      action: ctx ? (ctx.k === "hide" ? "HIDE" : "LEAVE") : "", hidden: p.hidden >= 0, open: s.open, threat: Math.round(threat * 10) / 10, dark: !s.powerOn,
      boss: d.type === "boss" ? d.bossName : "", phase: this.phase, auto: this.autoAll,
      arrow: t && this.phase === "play" && Math.hypot(t.x - p.x, t.y - p.y) > 2.5 ? Math.round(Math.atan2(t.y - p.y, t.x - p.x) * 20) / 20 : null,
    };
  }
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.s.auto = on; this.s.immortal = on; }
  tipText(t: StageType) { return TYPE_TIP[t]; }
  monName(k: MonKind) { return MON_NAME[k]; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.gov.dispose?.();
    this.music.dispose();
    this.engine.dispose();
    this.r.dispose();
    const g = window as unknown as { __lantern?: LnSession };
    if (g.__lantern === this) delete g.__lantern;
  }
}
function clearLineOk(s: Sim, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) * 2);
  for (let i = 1; i < n; i++) { const tx = Math.floor(x0 + (dx * i) / n), ty = Math.floor(y0 + (dy * i) / n); if (s.opaque(tx, ty)) return false; }
  return true;
}
