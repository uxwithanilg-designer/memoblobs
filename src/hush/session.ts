// Hushwater — the session: the loop, the stage flow, the cinematic camera and the sound.
// A stage opens on a fly-over: high over the waterslide at the far end, a long glide back low over the water past the
// columns, down into your eyes on the start deck — then you play in first person. When the Murk takes you the camera
// pulls out of your head: you see it rise behind you and drag you under, the screen goes dark and you wake on the last
// checkpoint. Reaching the slide rides you down the tube, a whoosh and a white flash — and the next stage starts by
// itself with a "STAGE N STARTED" banner: no menus between stages. Run out of breaths and the same stage starts over,
// a little easier after a few tries. In a Hunt you are the Murk: your eyes sit just over the water.
// Every sound is placed round you: drips, the Murk's growls and splashes, runners' footsteps, left or right, near or far.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import * as THREE from "three";
import { Eyes, HwCam, type Shot } from "./camera";
import { Rng, angDiff, clamp, hash } from "./core";
import { pcx, pcz, ptop } from "./course";
import { HwMusic } from "./music";
import * as P from "./physics";
import { HwRender } from "./render3d";
import { type Ev, Sim } from "./sim";
import { skinById, type Skin } from "./skins";
import { KIND_ICON, KIND_NAME, KIND_TIP, TWIST_NAME, goalText, stageDef, worldLabel, type Kind, type StageDef } from "./stages";
import { WORLDS, type Band } from "./worlds";

export const HU_SFX = [
  "tap", "select", "buy", "start", "next", "step", "step_wet", "jump", "land", "land_wet", "splash", "splash_big", "swim", "climb",
  "pearl", "boost", "flare", "glow", "leap", "check", "valve", "valve_turn", "gate", "sink", "crack", "break", "rise", "growl", "peek",
  "hear", "hunt", "warn", "lunge", "caught", "respawn", "flee", "dark", "flicker", "slam_warn", "slam", "echo", "dash", "grab", "miss",
  "catch", "escape", "tip", "exit", "win", "fail", "boss", "drip", "whoosh", "heartbeat", "last_breath", "wake", "board",
] as const;
export type HuSfx = (typeof HU_SFX)[number];
export const huSound = (k: HuSfx) => `a:hush_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "fail"; dur: number; id: number }
export interface Pop { text: string; color: string; big: boolean; id: number }
export type Phase = "title" | "intro" | "play" | "caught" | "clear" | "fail";
export interface Hud {
  n: number; world: string; kind: Kind; kindName: string; kindIcon: string; twist: string; goal: string; remix: boolean;
  breaths: number; maxBreaths: number; stam: number; sprinting: boolean; pearls: number; pearlsAll: number;
  flares: number; glows: number; leaps: number; valvesOn: number; valves: number; gate: boolean;
  flood: number; dark: boolean; danger: number; boss: string;
  hunt: boolean; caught: number; need: number; escaped: number; escapes: number; left: number; echo: number; dash: number; canGrab: boolean;
  phase: Phase; auto: boolean; acc: string; wet: boolean;
}
export interface SessionOpts {
  stage: number; title: boolean; skin: () => string; sens: () => number; autoSprint: () => boolean; assist: (n: number) => number;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onPop?: (p: Pop) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, pearls: number) => void;
  onFail?: (def: StageDef, pearls: number) => void;
  onCaught?: () => void;
  onFlash?: (kind: "hurt" | "win" | "white" | "dark") => void;
  onTip?: (key: string) => void;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const _r = new THREE.Vector3();

export class HwSession {
  private host: HTMLElement;
  readonly r: HwRender;
  readonly cam = new HwCam();
  readonly eyesCam = new Eyes();
  private music = new HwMusic();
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
  private ambT = 5; private beatT = 0; private dripN = 0;
  private titleT = 0;
  private pearlStreak = 0; private pearlT = 0;
  private stickX = 0; private stickY = 0; private keyX = 0; private keyY = 0;
  private keySprint = false; private listenHeld = false;
  /** where you are looking (first person) */
  yaw = Math.PI; pitch = -0.08;
  private skin: Skin;
  private caughtAt: { x: number; y: number; z: number; mx: number; mz: number } | null = null;
  private clearK = 0;
  private lastBreathShown = false;
  private landK = 0;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.skin = skinById(o.skin());
    this.r = new HwRender(host, autoQuality());
    this.r.dropHit = (x, z) => this.drip(x, z);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __hushwater?: HwSession }).__hushwater = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    this.s = new Sim(d, { assist: free ? 0 : this.o.assist(n) });
    const s = this.s;
    s.auto = free; s.immortal = free;
    this.skin = skinById(this.o.skin());
    this.r.load(s, this.skin);
    // the fly-over shows you on the start deck; first person once you play
    this.r.firstPerson = false;
    this.caughtAt = null; this.titleT = 0; this.pearlStreak = 0; this.lastBreathShown = false;
    this.song = -1;
    this.cam.clearShots();
    // face along the course
    const st = s.c.start;
    if (s.hunt) { const me = s.player; const ex = s.c.plats[s.c.startPlat]; this.yaw = Math.atan2(-(pcx(ex) - me.x), -(pcz(ex) - me.z)); me.yaw = this.yaw; this.pitch = -0.05; }
    else { this.yaw = st.yaw; this.pitch = -0.12; }
    this.playSong(title ? "title" : d.kind === "deep" ? "boss" : "explore");
    if (title) { this.phase = "title"; this.cam.cut(this.titleShot(0)); this.setBanner(null); this.barsTo = 0; return; }
    this.intro();
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  /** your eye point right now (first person) */
  private eyePoint(): Shot {
    const s = this.s, aspect = this.r.aspect;
    if (s.hunt) {
      const m = s.player;
      const y = s.water + (m.dashT > 0 ? 0.08 : this.listenHeld ? 0.1 : 0.2) + Math.sin(performance.now() / 700) * 0.025;
      return this.eyesCam.update(0.016, m.x, y, m.z, this.yaw, this.pitch, Math.hypot(m.vx, m.vz), false, 1, false, 0, aspect);
    }
    const b = s.me;
    const swim = b.mode === "swim" ? 1 : 0;
    let y = b.y + P.EYE;
    if (swim) y = s.water + (b.under > 0 ? -0.35 : 0.16);
    else if (b.mode === "climb") y = b.y + P.EYE * 0.82;
    return this.eyesCam.update(0.016, b.x, y, b.z, this.yaw, this.pitch, Math.hypot(b.vx, b.vz), b.ground >= 0, swim, b.sprinting, this.stickX + this.keyX, aspect);
  }
  /** the fly-over: the waterslide, a glide back low over the water, down into your eyes */
  private intro() {
    const s = this.s, c = s.c, d = this.def, sl = c.slide, R = c.room;
    const eyes = this.eyePoint();
    const ex = { pos: eyes.pos.clone(), look: eyes.look.clone(), fov: eyes.fov, roll: 0 };
    const st = c.start;
    if (s.hunt) {
      // the runners gathering on the start deck, seen from the water; then down to your eyes at the surface
      this.cam.cut({ pos: V(st.x + 4, 3.2, st.z + 6), look: V(st.x, st.y + 1, st.z), fov: 54, roll: 0.03 });
      this.cam.shot({ pos: V(st.x - 3, 1.6, st.z + 5), look: V(st.x, st.y + 1, st.z), fov: 50, roll: -0.02 }, 1.7, 0.2);
      this.cam.shot({ pos: ex.pos.clone().add(V(0, 0.9, 0)), look: ex.look, fov: ex.fov, roll: 0 }, 1.4, 0);
      return;
    }
    if (d.kind === "deep") {
      // something huge under the water: a low shot over it as it rises
      const m = s.murks[0];
      this.cam.cut({ pos: V(m.x - 5, 1.6, m.z - 6), look: V(m.x, 0.2, m.z), fov: 50, roll: 0.04 });
      this.cam.shot({ pos: V(m.x - 7, 3.6, m.z - 8), look: V(m.x, 0.8, m.z), fov: 56, roll: 0 }, 2.2, 0.3);
      this.cam.shot({ pos: ex.pos.clone().add(V(0, 1.2, 1.5)), look: ex.look, fov: ex.fov, roll: 0 }, 1.5, 0);
      return;
    }
    const cx = (R.x0 + R.x1) / 2;
    // high over the water before the slide, looking at it
    this.cam.cut({ pos: V(sl.x + 3.5, R.ceil - 0.5, sl.z - 7), look: V(sl.x, sl.y + 0.4, sl.z), fov: 58, roll: 0.03 });
    this.cam.shot({ pos: V(sl.x - 3, R.ceil - 0.7, sl.z - 8.5), look: V(sl.x, sl.y + 0.6, sl.z + 0.5), fov: 58, roll: -0.02 }, 1.4, 0);
    // a glide back low over the water, past the middle of the course
    const mid = c.plats[c.path[Math.floor(c.path.length * 0.5)]] ?? c.plats[c.exitPlat];
    const mx = pcx(mid), mz = pcz(mid);
    this.cam.shot({ pos: V(mx + (mx < cx ? 2.5 : -2.5), 0.55, mz + 2), look: V(st.x, st.y + 1, st.z), fov: 62, roll: 0.05 }, 1.8, 0, "lin");
    // behind you on the start deck, then into your eyes
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const bp = ex.pos.clone().add(V(-fx * 2.2 + fz * 0.6, 0.75, -fz * 2.2 - fx * 0.6));
    bp.x = clamp(bp.x, R.x0 + 0.5, R.x1 - 0.5); bp.z = clamp(bp.z, R.z0 + 0.5, R.z1 - 0.5);
    this.cam.shot({ pos: bp, look: ex.look.clone().add(V(fx * 3, -0.4, fz * 3)), fov: ex.fov - 8, roll: 0 }, 1.3, 0.2);
  }
  private playSong(mood: "title" | "explore" | "boss") {
    const d = this.def, k = mood === "title" ? 0 : mood === "boss" ? 2 : 1;
    if (k === this.song) return;
    this.song = k;
    const W = WORLDS[d.w], rr = new Rng(hash(d.n, k, 0x5a1));
    const band: Band = mood === "boss" ? (d.n % 50 === 0 ? "choir" : "synth") : d.remix && rr.chance(0.5) ? WORLDS[d.w2].band : d.kind === "hunt" ? rr.pick(["harp", "strings", W.band] as Band[]) : W.band;
    const bpm = W.bpm[0] + rr.range(0, W.bpm[1] - W.bpm[0]) + (d.kind === "chase" ? 10 : 0);
    this.music.play({ seed: hash(d.n, k, 0x3c3), band, root: W.key + rr.pick([0, 2, -2, 3, -3, 5]), mode: W.mode, bpm, mood });
    this.music.intensity(mood === "title" ? 0.3 : mood === "boss" ? 0.8 : 0.25);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${KIND_ICON[d.kind]} ${KIND_NAME[d.kind]}${d.twist ? ` · ${TWIST_NAME[d.twist]}` : ""}`; }
  private color(d: StageDef) { return d.kind === "deep" ? "#ff5a4a" : d.kind === "hunt" ? "#c87aff" : WORLDS[d.w].accent; }
  private startBanner(title: string) {
    const d = this.def;
    this.setBanner({ title, sub2: d.kind === "deep" ? `${KIND_ICON.deep} ${d.boss} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.2 });
  }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    this.startBanner(`STAGE ${n} STARTED`);
    this.sfx(this.def.kind === "deep" ? "boss" : "next", 0.8);
  }
  start(n: number) {
    this.load(n);
    this.startBanner(`STAGE ${n}`);
    this.sfx(this.def.kind === "deep" ? "boss" : "start", 0.75);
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
  /** the move stick: x right, y forward (-1..1), relative to where you look */
  stick(x: number, y: number) { this.stickX = clamp(x, -1, 1); this.stickY = clamp(y, -1, 1); }
  keys(x: number, y: number, sprint: boolean) { this.keyX = x; this.keyY = y; this.keySprint = sprint; }
  /** a drag (pixels) or mouse movement: look round */
  look(dx: number, dy: number, mouse = false) {
    if (this.phase !== "play" && this.phase !== "intro") return;
    const k = (mouse ? 0.0024 : 0.0058) * this.o.sens();
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch - dy * k * 0.85, -1.25, 1.1);
  }
  jump() {
    if (this.phase === "intro") { this.skipIntro(); return; }
    if (this.phase !== "play" || this.s.auto) return;
    this.s.inp.jump = true;
  }
  flare() { if (this.phase === "play" && !this.s.auto) this.s.inp.flare = true; }
  glow() { if (this.phase === "play" && !this.s.auto) this.s.inp.glow = true; }
  leap() { if (this.phase === "play" && !this.s.auto) this.s.inp.leap = true; }
  echo() { if (this.phase === "play" && !this.s.auto) this.s.inp.echo = true; }
  dash() { if (this.phase === "play" && !this.s.auto) this.s.inp.dash = true; }
  grab() { if (this.phase === "play" && !this.s.auto) this.s.inp.grab = true; }
  listen(on: boolean) { this.listenHeld = on; }
  private skipIntro() { if (this.phase === "intro" && this.phaseT > 0.4) { this.cam.release(0.4); this.beginPlay(); } }
  setSkin(id: string) { this.skin = skinById(id); this.r.setSkin(this.skin); }
  pause(on: boolean) { this.paused = on; this.music.pause(on); if (!on) this.last = performance.now(); }

  private controls() {
    const s = this.s;
    if (s.auto) {
      // the camera follows where the pilot looks
      if (!s.hunt) { this.yaw += angDiff(this.yaw, s.me.yaw) * 0.08; this.pitch += (-0.12 - this.pitch) * 0.05; }
      else { this.yaw += angDiff(this.yaw, s.player.yaw) * 0.08; }
      return;
    }
    if (this.phase !== "play") { s.inp.mx = 0; s.inp.mz = 0; s.inp.sprint = false; s.inp.listen = false; return; }
    let mx = this.stickX + this.keyX, my = this.stickY + this.keyY;
    const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    const k = m < 0.12 ? 0 : Math.min(1, (Math.min(1, m) - 0.12) / 0.7);
    const sc = m > 0 ? k / Math.min(1, m) : 0;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    s.inp.mx = (rx * mx + fx * my) * sc; s.inp.mz = (rz * mx + fz * my) * sc;
    // push the stick all the way (or hold Shift) to sprint
    s.inp.sprint = this.keySprint || (this.stickX !== 0 || this.stickY !== 0 ? Math.hypot(this.stickX, this.stickY) > 0.93 : false) || (this.o.autoSprint() && m > 0.5);
    s.inp.listen = this.listenHeld;
    if (s.hunt) s.player.yaw = this.yaw; else s.me.yaw = this.yaw;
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
    const s = this.s;
    const b = s.hunt ? null : s.me;
    this.r.echo = s.hunt ? Math.max(s.echoT > 0 ? Math.min(1, s.echoT) : 0, this.listenHeld ? 0.7 : 0) : 0;
    this.r.render(s, this.cam, this.view(dt), dt * this.cam.slow, {
      phase: this.phase, swim: b && b.mode === "swim" ? 1 : 0, sprint: !!b?.sprinting, speed: b ? Math.hypot(b.vx, b.vz) : 0, ground: !!b && b.ground >= 0,
      climb: b && b.mode === "climb" && b.climb ? b.climb.t / b.climb.dur : 0, caught: this.phase === "caught" ? this.phaseT : 0, hunt: s.hunt,
      grab: s.hunt ? Math.max(0, 0.7 - s.player.grabCool) / 0.7 * (s.player.grabCool > 0 ? 1 : 0) : 0, dash: s.hunt && s.player.dashT > 0,
    });
  };
  private view(dt: number): Shot {
    if (this.phase === "title") return this.titleShot(dt);
    if (this.phase === "clear") return this.clearShot(dt);
    if (this.phase === "caught" && this.caughtAt) return this.caughtShot();
    if (this.phase === "fail") {
      const e = this.eyePoint();
      const k = clamp(this.phaseT / 1.6, 0, 1);
      e.pos.y = e.pos.y + (this.s.water - 1.2 - e.pos.y) * k; e.look.y = e.pos.y + 0.6;
      return e;
    }
    const e = this.eyePoint();
    // land: a dip; the leap and board: a small kick up in the lens
    if (this.landK > 0) { this.landK = Math.max(0, this.landK - dt * 3); }
    return e;
  }
  /** the title screen: a slow cinematic drift round the runner playing the stage by itself */
  private titleShot(dt: number): Shot {
    const s = this.s;
    this.titleT += dt;
    const a = this.titleT * 0.11;
    let px: number, py: number, pz: number;
    if (s.hunt) { const m = s.player; px = m.x; py = s.water; pz = m.z; }
    else { const b = s.me; px = b.x; py = b.mode === "swim" ? s.water : b.y; pz = b.z; }
    const dist = this.r.aspect < 1 ? 6.2 : 5.2;
    return { pos: V(px + Math.sin(a) * dist, py + 2.1 + Math.sin(a * 0.7) * 0.5, pz + Math.cos(a) * dist), look: V(px, py + 1.0 - (this.r.aspect < 1 ? 0.35 : 0), pz), fov: this.r.aspect < 1 ? 66 : 54, roll: Math.sin(a * 0.5) * 0.03 };
  }
  /** caught: the camera leaves your head — the Murk rises behind you and pulls you under */
  private caughtShot(): Shot {
    const a = this.caughtAt!, s = this.s, k = this.phaseT;
    const m = s.murks[s.caughtBy] ?? s.murks[0];
    const dx = a.x - (m?.x ?? a.mx), dz = a.z - (m?.z ?? a.mz), dl = Math.hypot(dx, dz) || 1;
    const ux = dx / dl, uz = dz / dl;
    // to the side of the grab, low over the water, slowly pulling back
    const side = 2.6 + k * 0.5;
    const pos = V(a.x + ux * side - uz * 1.8, s.water + 1.3 + k * 0.25, a.z + uz * side + ux * 1.8);
    if (k > 1.3) pos.y = s.water + 1.3 + 0.32 - (k - 1.3) * 1.4;
    return { pos, look: V((a.x + (m?.x ?? a.x)) / 2, s.water + 0.6 - k * 0.3, (a.z + (m?.z ?? a.z)) / 2), fov: 52 - k * 4, roll: 0.06 * Math.sin(k * 2) };
  }
  /** clear: down the waterslide */
  private clearShot(dt: number): Shot {
    const s = this.s;
    if (s.hunt) {
      // circle the Murk as it slips back under
      this.clearK += dt * 0.6;
      const m = s.player, a = this.yaw + Math.PI + this.clearK;
      return { pos: V(m.x + Math.sin(a) * 4.5, s.water + 2 + this.clearK * 0.6, m.z + Math.cos(a) * 4.5), look: V(m.x, s.water, m.z), fov: 54, roll: 0 };
    }
    this.clearK = clamp(this.clearK + dt / 2.1, 0, 1);
    const k = this.clearK * this.clearK;
    const at = this.r.slideAt(k);
    if (!at) return this.eyePoint();
    return { pos: at.pos, look: at.look, fov: 78 + k * 14, roll: Math.sin(k * 9) * 0.12 };
  }
  private beginPlay() {
    this.phase = "play"; this.phaseT = 0; this.barsTo = 0;
    this.r.firstPerson = true;
    this.tip(this.s.hunt ? "huntmove" : "move");
    this.tip(`k:${this.def.kind}`);
  }

  private update(dt: number, realDt: number) {
    const s = this.s;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (s.deep) { const m = s.murks[0]; m.y = -1.6 + clamp(this.phaseT / 2.4, 0, 1) * 1.9 - clamp((this.phaseT - 3) / 1.2, 0, 1) * 1.3; }
        if (!this.cam.busy || this.phaseT > 6.5) { this.cam.release(0.3); this.beginPlay(); }
        break;
      case "clear":
        if (this.phaseT > (s.hunt ? 2.8 : 2.3)) { this.o.onFlash?.("white"); this.nextStage(); return; }
        if (!s.hunt && this.phaseT > 1.9 && this.phaseT - realDt <= 1.9) this.o.onFlash?.("white");
        break;
      case "fail":
        if (this.phaseT > 3.2) {
          this.o.onFail?.(this.def, s.pearls);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "It's a little slower this time. Go!" : goalText(this.def), color: "#ffb02e", kind: "start", dur: 3.6 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title" && (s.over || this.titleT > 80)) { this.load(this.def.n + (s.over === "win" ? 1 : 0), true); return; }
    this.controls();
    if (this.phase === "play" || this.phase === "title" || this.phase === "caught" || this.phase === "clear") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= P.STEP && steps < 8) {
        if (this.phase === "clear" || this.phase === "caught") { s.inp.mx = 0; s.inp.mz = 0; }
        if (this.phase === "clear" && !s.hunt) { this.acc -= P.STEP; steps++; continue; }
        s.step(P.STEP);
        this.acc -= P.STEP; steps++;
        this.events();
        if (this.disposed || this.s !== s) return;
        if ((this.phase === "play" || this.phase === "caught") && s.over === "win") { this.clearStage(); break; }
        if ((this.phase === "play" || this.phase === "caught") && s.over === "fail") { this.failStage(); break; }
      }
      if (steps === 8) this.acc = 0;
    }
    if (this.pearlT > 0) { this.pearlT -= realDt; if (this.pearlT <= 0) this.pearlStreak = 0; }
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
  private ambience(dt: number) {
    if (this.phase === "title" || this.phase === "intro") return;
    this.ambT -= dt;
    if (this.ambT <= 0) {
      this.ambT = 6 + Math.random() * 9;
      // something far off in the fog: a slow splash, a growl, the room creaking
      const s = this.s, R = s.c.room, cam = this.r.camera.position;
      const x = clamp(cam.x + (Math.random() - 0.5) * 30, R.x0, R.x1), z = clamp(cam.z + 8 + Math.random() * 14, R.z0, R.z1);
      const k = Math.random();
      if (k < 0.45) this.sfxPos("splash", 0.18, x, 0, z, 0.7 + Math.random() * 0.2);
      else if (k < 0.7 && !s.hunt) this.sfxPos("wake", 0.25, x, 0, z);
      else this.sfxPos("drip", 0.3, x, 3, z, 0.6 + Math.random() * 0.3);
    }
  }
  private drip(x: number, z: number) {
    if (this.phase === "title" || ++this.dripN % 2) return;
    this.sfxPos("drip", 0.22, x, 0, z, 0.85 + Math.random() * 0.4);
  }
  /** the music and the heartbeat follow the danger */
  private watch(dt: number) {
    const s = this.s, d = this.def;
    let k: number;
    if (s.hunt) k = 0.35 + s.danger * 0.45;
    else {
      const huntingMe = s.murks.some((m) => m.st === "hunt" || m.st === "lunge" || m.st === "warn");
      k = 0.22 + s.danger * 0.6 + (huntingMe ? 0.35 : 0);
      if (d.kind === "chase") k = Math.max(k, 0.82);
      if (d.kind === "deep") k = Math.max(k, 0.8);
      if (d.kind === "flood" && d.floodTo > 0) k = Math.max(k, 0.3 + 0.4 * clamp(s.water / d.floodTo, 0, 1));
    }
    this.music.intensity(k);
    // the heartbeat: faster as it gets closer
    if (!s.hunt && s.danger > 0.42) {
      this.beatT -= dt;
      if (this.beatT <= 0) { this.beatT = 1.05 - s.danger * 0.55; this.sfx("heartbeat", 0.25 + s.danger * 0.35); }
    }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const s = this.s;
    if (!s.evs.length) return;
    const list = s.evs.splice(0);
    for (const e of list) { this.onEvent(e, s); if (this.s !== s) return; }
  }
  private buzz(ms: number | number[]) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private onEvent(e: Ev, s: Sim) {
    const c = s.c, d = this.def;
    const mine = (who: number) => !s.hunt && who === 0;
    switch (e.k) {
      case "jump":
        if (mine(e.who)) { this.sfx(e.board ? "board" : "jump", e.board ? 0.6 : 0.32, 0.95 + Math.random() * 0.12); if (e.board) { this.cam.kick(0.25); this.tip("board"); } }
        else this.sfxPos("jump", 0.25, e.x, e.y, e.z, 1.05 + Math.random() * 0.1);
        break;
      case "land":
        if (mine(e.who)) { this.sfx(e.wet ? "land_wet" : "land", e.hard ? 0.5 : 0.3, 0.92 + Math.random() * 0.12); this.eyesCam.land(e.hard ? 0.9 : 0.45); if (e.hard) this.cam.kick(0.12); if (e.kind === "sink") this.tip("sink"); if (e.kind === "crumble") this.tip("glass"); if (e.kind === "float" || e.kind === "drift") this.tip("float"); }
        else this.sfxPos(e.wet ? "land_wet" : "land", 0.3, e.x, e.y, e.z);
        if (e.wet) this.r.ring(e.x, e.z, 0.6);
        break;
      case "step":
        if (mine(e.who)) this.sfx(e.wet ? "step_wet" : "step", e.run ? 0.2 : 0.13, 0.9 + Math.random() * 0.25);
        else this.sfxPos(e.wet ? "step_wet" : "step", (this.listenHeld ? 0.5 : 0.22) * (e.run ? 1.2 : 1), e.x, e.y, e.z, 0.9 + Math.random() * 0.25);
        if (e.wet) this.r.ring(e.x, e.z, 0.35);
        break;
      case "splash":
        this.r.splash(e.x, e.z, e.big); this.r.bubbles(e.x, e.z, 10, 0.8);
        if (mine(e.who)) { this.sfx(e.big ? "splash_big" : "splash", 0.75); this.cam.kick(0.35); this.buzz(40); this.o.onFlash?.("dark"); this.music.duck(0.6); this.tip("water"); this.pop("SPLASH! Climb out — fast!", "#5ad8ff", true); }
        else this.sfxPos(e.big ? "splash_big" : "splash", 0.6, e.x, 0, e.z);
        break;
      case "swim": if (mine(e.who)) this.sfx("swim", 0.3, 0.9 + Math.random() * 0.2); else this.sfxPos("swim", 0.3, e.x, 0, e.z); this.r.ring(e.x, e.z, 0.5); break;
      case "climb": if (mine(e.who)) { this.sfx("climb", 0.45); this.r.splash(e.x, e.z, false); } else this.sfxPos("climb", 0.35, e.x, e.y, e.z); break;
      case "pearl":
        this.pearlStreak = Math.min(10, this.pearlStreak + 1); this.pearlT = 1.4;
        this.sfx("pearl", 0.38, 1 + this.pearlStreak * 0.05); this.r.sparkle(e.x, e.y, e.z, "#fff0e0", 10);
        break;
      case "boost": {
        this.sfx("boost", 0.6); this.r.sparkle(e.x, e.y, e.z, e.kind === "flare" ? "#ff5a3a" : e.kind === "glow" ? "#5ae8ff" : "#ffcf3a", 16);
        this.pop(e.kind === "flare" ? "🔥 +1 FLARE — throw it to scare it off" : e.kind === "glow" ? "💡 +1 GLOW — see its eyes through anything" : "⤴ +1 LEAP — one big jump", "#ffe8a0", true);
        this.tip(e.kind);
        break;
      }
      case "check": { const p = c.plats[e.plat]; this.sfx("check", 0.6); this.r.sparkle(p.x1 - 0.3, ptop(p) + 1.75, p.z1 - 0.3, WORLDS[d.w].accent, 18); this.pop("💡 CHECKPOINT", "#7affc8"); break; }
      case "valveTurn": { const p = c.plats[e.plat]; this.sfxPos("valve_turn", 0.45, pcx(p), ptop(p) + 1, pcz(p)); this.tip("valve"); break; }
      case "valve": { const p = c.plats[e.plat]; this.sfxPos("valve", 0.7, pcx(p), ptop(p) + 1, pcz(p)); this.cam.punchIn(0.25); this.pop(e.n >= d.valves ? "🔧 ALL VALVES — the gate is opening!" : `🔧 VALVE ${e.n}/${d.valves}`, "#ff8a5a", true); break; }
      case "gate": this.sfxPos("gate", 0.8, c.slide.x, c.slide.y + 1, c.slide.z); this.cam.kick(0.2); break;
      case "sink": { const p = c.plats[e.plat]; this.sfxPos("sink", 0.4, pcx(p), ptop(p), pcz(p)); this.r.bubbles(pcx(p), pcz(p), 6, 1.2); break; }
      case "crack": { const p = c.plats[e.plat]; this.sfxPos("crack", 0.5, pcx(p), ptop(p), pcz(p)); break; }
      case "break": { const p = c.plats[e.plat]; this.sfxPos("break", 0.6, pcx(p), ptop(p), pcz(p)); this.r.splash(pcx(p), pcz(p), false); this.r.sparkle(pcx(p), ptop(p), pcz(p), "#d8f4ff", 18); break; }
      case "rise": break;
      case "growl": { const m = s.murks[e.m]; if (m) this.sfxPos("growl", 0.25 + e.near * 0.45, m.x, 0, m.z, m.big ? 0.7 : 0.95 + Math.random() * 0.1); break; }
      case "peek": { const m = s.murks[e.m]; if (m) { this.sfxPos("peek", 0.4, m.x, 0, m.z); this.r.ring(m.x, m.z, 1.2); } this.tip("peek"); break; }
      case "hear": { const m = s.murks[e.m]; if (m) this.sfxPos("hear", 0.45, m.x, 0, m.z); this.tip("hear"); break; }
      case "hunt": { const m = s.murks[e.m]; if (m) { this.sfxPos("hunt", 0.7, m.x, 0, m.z); this.r.splash(m.x, m.z, false); } this.cam.punchIn(0.2); break; }
      case "warn": { const m = s.murks[e.m]; this.sfxPos("warn", 0.7, e.x, 0, e.z); this.r.warn(-1, e.m, e.x, e.z, false); if (m) this.r.ring(m.x, m.z, 1); this.buzz(25); break; }
      case "lunge": this.sfxPos("lunge", 0.85, e.x, 0, e.z); this.r.splash(e.x, e.z, true); this.cam.kick(e.hit ? 0.6 : 0.3); break;
      case "caught": this.caught(e.x, e.z); break;
      case "respawn": {
        this.sfx("respawn", 0.5);
        const b = s.me;
        this.yaw = b.yaw; this.pitch = -0.1;
        this.cam.clearShots();
        this.cam.cut(this.eyePoint());
        this.r.firstPerson = true;
        if (this.phase === "caught") { this.phase = "play"; this.phaseT = 0; this.barsTo = 0; }
        if (s.breaths === 1 && !s.immortal && !this.lastBreathShown) { this.lastBreathShown = true; this.sfx("last_breath", 0.6); this.pop("LAST BREATH — careful!", "#ff5a6a", true); }
        else if (!s.immortal) this.pop(`${s.breaths} breaths left`, "#9ad8ff");
        break;
      }
      case "flare": this.sfx("flare", 0.7); this.r.flare(e.x, e.z); break;
      case "flee": { const m = s.murks[e.m]; if (m) this.sfxPos("flee", 0.6, m.x, 0, m.z); this.pop("It's backing off!", "#ff8a5a"); break; }
      case "glow": this.sfx("glow", 0.6); this.pop("💡 GLOW — you can see its eyes", "#5ae8ff"); break;
      case "leap": this.sfx("leap", 0.6); this.pop("⤴ LEAP READY — jump!", "#ffcf3a"); break;
      case "dark": if (e.on) { this.sfx("dark", 0.6); this.o.onFlash?.("dark"); this.tip("dark"); } else this.sfx("flicker", 0.4, 1.2); break;
      case "flicker": this.sfx("flicker", 0.3, 0.9 + Math.random() * 0.3); this.r.flicker(); break;
      case "slamWarn": { const p = c.plats[e.plat]; this.sfxPos("slam_warn", 0.75, pcx(p), 0, pcz(p)); this.r.warn(e.plat, -1, pcx(p), pcz(p), true); this.buzz(30); this.tip("deep"); break; }
      case "slam": { const p = c.plats[e.plat]; this.sfxPos("slam", 0.95, pcx(p), 0, pcz(p)); this.r.splash(pcx(p), pcz(p), true); this.r.splash(pcx(p) + 1, pcz(p) - 1, true); this.cam.kick(e.hit ? 0.9 : 0.55); this.buzz(e.hit ? [40, 30, 60] : 40); break; }
      case "echo": {
        this.sfx("echo", 0.6);
        const m = s.player;
        for (let k = 0; k < 3; k++) this.r.ring(m.x, m.z, 3 + k, k * 0.25);
        this.tip("listen");
        break;
      }
      case "dash": this.sfx("dash", 0.6); this.cam.punchIn(0.3); this.r.splash(s.player.x, s.player.z, false); break;
      case "grab": this.sfx(e.hit ? "grab" : "miss", 0.65); this.cam.kick(e.hit ? 0.4 : 0.1); break;
      case "catch": {
        this.sfx("catch", 0.8); this.r.splash(e.x, e.z, true); this.buzz([30, 40, 50]); this.cam.slowMo(0.4, 0.6);
        const left = d.need - s.caught;
        this.pop(left > 0 ? `🫳 CAUGHT ONE!  ${left} more` : "🫳 CAUGHT THEM!", "#c87aff", true);
        break;
      }
      case "escape": { this.sfxPos("escape", 0.6, c.slide.x, c.slide.y, c.slide.z); const left = d.escapes - s.escaped; this.pop(left > 0 ? `One got away — ${left} more and they win` : "They got away!", "#ffb02e", true); break; }
      case "tip": { const p = c.plats[e.plat]; this.sfxPos("tip", 0.6, pcx(p), 0, pcz(p)); this.r.splash(pcx(p), pcz(p), false); break; }
      case "exit": break;
      case "wake": if (Math.random() < 0.35) this.r.ring(e.x, e.z, e.s); break;
    }
  }
  private caught(x: number, z: number) {
    const s = this.s, m = s.murks[s.caughtBy] ?? s.murks[0];
    this.phase = "caught"; this.phaseT = 0; this.barsTo = 1;
    this.caughtAt = { x, y: s.me.y, z, mx: m?.x ?? x, mz: m?.z ?? z };
    this.r.firstPerson = false;
    this.cam.clearShots();
    this.sfx("caught", 0.9); this.music.duck(2.2);
    this.cam.kick(0.8); this.cam.slowMo(0.45, 0.9);
    this.buzz([60, 40, 120]);
    this.o.onFlash?.("hurt");
    this.o.onCaught?.();
    this.r.splash(x, z, true); this.r.bubbles(x, z, 24, 1);
  }
  private clearStage() {
    const s = this.s, d = this.def;
    this.phase = "clear"; this.phaseT = 0; this.clearK = 0; this.barsTo = 1;
    this.r.firstPerson = !s.hunt;
    this.sfx("win", 0.85); this.music.duck(2.4); this.music.resolve();
    if (!s.hunt) this.sfx("whoosh", 0.7);
    this.o.onFlash?.("win");
    const bonus = d.kind === "deep" ? 40 : d.kind === "hunt" ? 15 : 8;
    const pearls = s.pearls + bonus;
    const full = !s.hunt && s.breaths === s.maxBreaths;
    const sub2 = s.hunt ? `Caught ${s.caught} of ${s.bodies.length}` : full ? "Not a single splash!" : "";
    this.setBanner({ title: d.kind === "deep" ? `${d.boss.toUpperCase()} ESCAPED!` : s.hunt ? "HUNT WON!" : "STAGE CLEAR!", sub: `+${pearls} pearls`, sub2, color: "#ffe14a", kind: "clear", dur: 2.6 });
    this.o.onClear?.(d, pearls);
  }
  private failStage() {
    if (this.phase === "fail") return;
    this.phase = "fail"; this.phaseT = 0; this.barsTo = 1;
    this.r.firstPerson = true;
    this.sfx("fail", 0.85); this.music.duck(3);
    const s = this.s;
    this.setBanner({ title: s.hunt ? "THEY GOT AWAY" : "OUT OF BREATH", sub: s.hunt ? `You caught ${s.caught} of ${this.def.need}` : "The Murk pulled you under one too many times.", sub2: `Restarting stage ${this.def.n}…`, color: "#ff5a4a", kind: "fail", dur: 3.1 });
  }

  private sfx(k: HuSfx, gain: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 55) return;
    this.sndT[k] = now;
    audio.play(huSound(k), { gain, rate, duck: k === "win" || k === "fail" || k === "caught" });
  }
  /** a sound somewhere in the room: panned by where it is from the camera, quieter far away */
  private sfxPos(k: HuSfx, gain: number, x: number, y: number, z: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    const cp = this.r.camera.position;
    _r.setFromMatrixColumn(this.r.camera.matrixWorld, 0);
    const dx = x - cp.x, dz = z - cp.z, d = Math.hypot(dx, dz, (y - cp.y) * 0.5);
    const pan = d < 0.5 ? 0 : clamp(((dx * _r.x + dz * _r.z) / Math.max(0.01, Math.hypot(dx, dz))) * Math.min(1, d / 3), -1, 1) * 0.85;
    const far = clamp(1 - d / 30, 0.08, 1);
    audio.play(huSound(k), { gain: gain * far, pan, rate });
  }

  hud(): Hud {
    const s = this.s, d = this.def;
    const b = s.hunt ? null : s.me;
    return {
      n: d.n, world: worldLabel(d), kind: d.kind, kindName: KIND_NAME[d.kind], kindIcon: KIND_ICON[d.kind], twist: d.twist ? TWIST_NAME[d.twist] : "", goal: goalText(d), remix: d.remix,
      breaths: Math.max(0, s.breaths), maxBreaths: s.maxBreaths, stam: b ? Math.round((b.stam / P.STAMINA) * 20) / 20 : 1, sprinting: !!b?.sprinting,
      pearls: s.pearls, pearlsAll: s.pearlsAll, flares: s.flares, glows: s.glows, leaps: s.leaps,
      valvesOn: s.valvesOn, valves: s.c.valves.length, gate: s.gateOpen,
      flood: d.floodTo > 0 ? Math.round(clamp(s.water / d.floodTo, 0, 1) * 20) / 20 : -1, dark: s.dark,
      danger: Math.round(s.danger * 20) / 20, boss: d.kind === "deep" ? d.boss : "",
      hunt: s.hunt, caught: s.caught, need: d.need, escaped: s.escaped, escapes: d.escapes, left: s.bodies.filter((x) => x.out === "").length,
      echo: s.hunt ? Math.round((1 - s.echoCool / 5.5) * 10) / 10 : 0, dash: s.hunt ? Math.round((1 - s.player.dashCool / 2.4) * 10) / 10 : 0, canGrab: s.hunt && s.canGrab(),
      phase: this.phase, auto: this.autoAll, acc: this.color(d), wet: !!b && (b.mode === "swim" || b.wet),
    };
  }
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.s.auto = on; this.s.immortal = on; }
  tipText(k: Kind) { return KIND_TIP[k]; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.r.dispose();
    const g = window as unknown as { __hushwater?: HwSession };
    if (g.__hushwater === this) delete g.__hushwater;
  }
}
