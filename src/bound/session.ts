// Blockbound — the session: the loop, the stage flow, the cinematic camera and the sound.
// A stage opens on a fly-over: high over the goal (or the Golem, the rival beacon, your core), a sweep back along the
// course and down behind Kubo — then you play, with the chase camera. Clearing a stage slows time for a moment while
// the camera circles Kubo, then the next stage starts by itself with a "STAGE N STARTED" banner — no menus between
// stages. Lose your last heart and the same stage starts over after a moment, a little easier after a few tries.
// Every sound is placed round you: rivals' jumps, Glooms appearing, the Golem's slams and boulders, left or right.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import * as THREE from "three";
import { BdCam, Chase, type Shot } from "./camera";
import { Rng, clamp, hash } from "./core";
import { BdMusic } from "./music";
import { BdRender } from "./render3d";
import { type Ev, Sim, ordinal } from "./sim";
import { skinById, type Skin } from "./skins";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { WORLDS, type Band } from "./worlds";

export const BD_SFX = [
  "tap", "select", "buy", "start", "next", "jump", "land", "land_hard", "bounce", "coin", "star", "heart", "lantern", "crate",
  "check", "fall", "lava", "hurt", "respawn", "crumble", "spin", "build", "noblocks", "bonk", "hit", "ko", "gloom", "shove",
  "beacon", "beacon_down", "core_hit", "core_lost", "wave", "wave_clear", "windup", "slam", "toss", "boulder", "switch",
  "switch_lit", "boss_down", "finish", "rival_finish", "need", "portal", "lava_near", "goal", "win", "fail", "boss", "whoosh",
  "wind", "chirp",
] as const;
export type BdSfx = (typeof BD_SFX)[number];
export const bdSound = (k: BdSfx) => `a:bound_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "fail"; dur: number; id: number }
export interface Pop { text: string; color: string; big: boolean; id: number }
export type Phase = "title" | "intro" | "play" | "clear" | "fail";
export interface Hud {
  n: number; world: string; type: StageType; typeName: string; typeIcon: string; goal: string; remix: boolean;
  hearts: number; coins: number; got: number; need: number; place: number; places: number; racers: number;
  blocks: number; lava: number; core: number; beacon: number; wave: number; waves: number; boss: string;
  open: boolean; canBonk: boolean; canBuild: boolean; phase: Phase; auto: boolean; acc: string;
}
export interface SessionOpts {
  stage: number; title: boolean; skin: () => string; hearts: () => number; assist: (n: number) => number;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onPop?: (p: Pop) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, coins: number, hearts: number, stars: number) => void;
  onFail?: (def: StageDef, coins: number) => void;
  onFlash?: (kind: "hurt" | "win" | "white") => void;
  onTip?: (key: string) => void;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const _r = new THREE.Vector3(), _t = new THREE.Vector3();

export class BdSession {
  private host: HTMLElement;
  readonly r: BdRender;
  readonly cam = new BdCam();
  readonly chase = new Chase();
  private music = new BdMusic();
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
  private ambT = 6;
  private titleT = 0;
  private coinStreak = 0; private coinT = 0;
  private stickX = 0; private stickY = 0; private keyX = 0; private keyY = 0;
  private buildHeld = false;
  private deadAt: { x: number; y: number; z: number } | null = null;
  private skin: Skin;
  private noBlocksT = 0;
  private lastPlace = 0;
  private clearOrbit = 0;
  private bestK = 0;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.skin = skinById(o.skin());
    this.r = new BdRender(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __blockbound?: BdSession }).__blockbound = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    this.s = new Sim(d, { hearts: free ? 3 : this.o.hearts(), assist: free ? 0 : this.o.assist(n) });
    const s = this.s;
    s.auto = free; s.immortal = free; s.autoSkill = 1;
    this.skin = skinById(this.o.skin());
    this.r.load(s, this.skin);
    const st = s.c.start;
    this.chase.snap(st.x, st.y, st.z, st.yaw);
    this.deadAt = null; this.titleT = 0; this.coinStreak = 0; this.lastPlace = 0; this.bestK = 0;
    this.song = -1;
    this.cam.clearShots();
    this.playSong(title ? "title" : d.type === "boss" ? "boss" : "play");
    if (title) { this.phase = "title"; this.titleAt.set(st.x, st.y, st.z); this.cam.cut(this.titleShot()); this.setBanner(null); this.barsTo = 0; return; }
    this.intro();
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  /** the fly-over: the goal (or the Golem / the beacon / the core), back along the course, down behind Kubo */
  private intro() {
    const s = this.s, c = s.c, p = s.p, d = this.def;
    let fx: number, fy: number, fz: number;
    if (c.boss) { fx = c.boss.cx; fy = c.boss.cy + 4; fz = c.boss.cz; }
    else if (c.beacon) { fx = c.beacon.x; fy = c.beacon.y + 2; fz = c.beacon.z; }
    else if (c.core) { fx = c.core.x; fy = c.core.y + 1.5; fz = c.core.z; }
    else { const g = c.plats[c.goalPlat]; fx = (g.x0 + g.x1) / 2; fy = g.y + 1.4; fz = (g.z0 + g.z1) / 2; }
    const dx = fx - p.x, dz = fz - p.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    const eyes = this.chase.update(0.016, p.x, p.y, p.z, 0, 0, true, this.r.aspect, false);
    const fov = eyes.fov;
    if (c.boss) {
      // the Golem rises into view
      this.cam.cut({ pos: V(fx - ux * 7 + uz * 2, fy - 1.5, fz - uz * 7 - ux * 2), look: V(fx, fy + 0.5, fz), fov: 52, roll: 0.04 });
      this.cam.shot({ pos: V(fx - ux * 10 + uz * 4, fy + 0.5, fz - uz * 10 - ux * 4), look: V(fx, fy, fz), fov: 56, roll: 0 }, 1.8, 0.2);
    } else {
      this.cam.cut({ pos: V(fx - ux * 5 + uz * 3, fy + 4.5, fz - uz * 5 - ux * 3), look: V(fx, fy, fz), fov: 58, roll: 0.03 });
      this.cam.shot({ pos: V(fx - ux * 7 - uz * 3, fy + 6, fz - uz * 7 + ux * 3), look: V(fx, fy, fz), fov: 58, roll: -0.02 }, 1.3, 0);
      // half-way back along the course, high
      const mid = c.path[Math.floor(c.path.length * (d.type === "tower" ? 0.4 : 0.55))] ?? c.goalPlat, m = c.plats[mid];
      const mx = (m.x0 + m.x1) / 2, mz = (m.z0 + m.z1) / 2;
      this.cam.shot({ pos: V(mx + uz * 9, m.y + 11, mz - ux * 9), look: V((mx + p.x) / 2, (m.y + p.y) / 2, (mz + p.z) / 2), fov: 62, roll: 0 }, 1.5, 0);
    }
    this.cam.shot({ pos: eyes.pos.clone().add(V(0, 2.2, 0)), look: eyes.look.clone(), fov, roll: 0 }, 1.3, 0.1);
  }
  private playSong(mood: "title" | "play" | "boss") {
    const d = this.def, k = mood === "title" ? 0 : mood === "boss" ? 2 : 1;
    if (k === this.song) return;
    this.song = k;
    const W = WORLDS[d.w], rr = new Rng(hash(d.n, k, 0x9e3));
    const band: Band = mood === "boss" ? "boss" : d.remix && rr.chance(0.5) ? WORLDS[d.w2].band : W.band;
    this.music.play({ seed: hash(d.n, k, 0xb0b), band, root: W.key + rr.pick([0, 2, -2, 3, -3, 5]), mode: W.mode, bpm: W.bpm + rr.int(-6, 8), mood });
    this.music.intensity(mood === "title" ? 0.45 : mood === "boss" ? 0.8 : 0.5);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private color(d: StageDef) { return d.type === "boss" ? "#ff5a4a" : WORLDS[d.w].accent; }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n} STARTED`, sub2: d.type === "boss" ? `${TYPE_ICON.boss} ${d.bossName} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.2 });
    this.sfx(d.type === "boss" ? "boss" : "next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: d.type === "boss" ? `${TYPE_ICON.boss} ${d.bossName} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 4.2 });
    this.sfx(d.type === "boss" ? "boss" : "start", 0.75);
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
  /** the move stick: x right, y forward (-1..1), relative to the camera */
  stick(x: number, y: number) { this.stickX = clamp(x, -1, 1); this.stickY = clamp(y, -1, 1); }
  keys(x: number, y: number) { this.keyX = x; this.keyY = y; }
  /** a drag on the right of the screen (pixels): orbit the camera */
  look(dx: number, dy: number, mouse = false) { if (this.phase === "play" || this.phase === "intro") this.chase.drag(dx, dy, mouse); }
  jump() {
    if (this.phase === "intro") { this.skipIntro(); return; }
    if (this.phase !== "play" || this.s.auto) return;
    this.s.inp.jump = true;
  }
  bonk() { if (this.phase === "play" && !this.s.auto) this.s.inp.bonk = true; }
  build(on: boolean) { this.buildHeld = on; }
  private skipIntro() { if (this.phase === "intro" && this.phaseT > 0.4) { this.cam.release(0.4); this.beginPlay(); } }
  setSkin(id: string) { this.skin = skinById(id); this.r.setSkin(this.skin); }
  pause(on: boolean) { this.paused = on; this.music.pause(on); if (!on) this.last = performance.now(); }

  private controls() {
    const s = this.s;
    if (s.auto) return;
    if (this.phase !== "play") { s.inp.mx = 0; s.inp.mz = 0; s.inp.build = false; return; }
    let mx = this.stickX + this.keyX, my = this.stickY + this.keyY;
    const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    // a tiny dead zone, then a curve so small pushes walk slowly
    const k = m < 0.12 ? 0 : Math.min(1, (Math.min(1, m) - 0.12) / 0.7);
    const sc = m > 0 ? k / Math.min(1, m) : 0;
    const [wx, wz] = this.chase.toWorld(mx * sc, my * sc);
    s.inp.mx = wx; s.inp.mz = wz;
    s.inp.build = this.buildHeld;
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
    this.r.render(this.s, this.cam, this.eyes(dt), dt * this.cam.slow);
  };
  private eyes(dt: number): Shot {
    const s = this.s, p = s.p;
    if (this.phase === "title") return this.titleShot();
    if (this.phase === "clear") return this.clearShot(dt);
    // while falling into the void the camera stays where you went over
    if (s.dead > 0 && p.y < (this.deadAt?.y ?? p.y) - 1) {
      const a = this.deadAt!;
      return this.chase.update(dt, a.x, a.y, a.z, 0, 0, true, this.r.aspect, false);
    }
    return this.chase.update(dt, p.x, p.y, p.z, p.vx, p.vz, p.ground >= 0, this.r.aspect, this.phase === "play" && (Math.abs(this.stickX) + Math.abs(this.stickY) + Math.abs(this.keyX) + Math.abs(this.keyY) > 0.1 || s.auto));
  }
  /** the title screen: a slow circle round Kubo as it plays the stage by itself */
  private titleAt = new THREE.Vector3();
  private titleShot(): Shot {
    const s = this.s, a = performance.now() / 9000;
    // follow Kubo smoothly, but not down into the void when the demo misses a jump
    if (s.dead <= 0 && s.p.y > s.c.killY + 3) this.titleAt.lerp(_t.set(s.p.x, s.p.y, s.p.z), this.titleAt.lengthSq() === 0 || this.phase !== "title" ? 1 : 0.08);
    const p = this.titleAt;
    const dist = this.r.aspect < 1 ? 8.5 : 7;
    return { pos: V(p.x + Math.sin(a) * dist, p.y + 3.4, p.z + Math.cos(a) * dist), look: V(p.x, p.y + 0.9 - (this.r.aspect < 1 ? 0.8 : 0), p.z), fov: this.r.aspect < 1 ? 64 : 54, roll: 0 };
  }
  private clearShot(dt: number): Shot {
    const p = this.s.p;
    this.clearOrbit += dt * 0.9;
    const a = this.chase.yaw + Math.PI * 0.7 + this.clearOrbit;
    const k = clamp(this.phaseT / 2.4, 0, 1);
    const dist = 6 + k * 2.2;
    return { pos: V(p.x + Math.sin(a) * dist, p.y + 2.6 + k * 1.8, p.z + Math.cos(a) * dist), look: V(p.x, p.y + 0.9, p.z), fov: this.r.aspect < 1 ? 60 : 50, roll: 0 };
  }
  private beginPlay() {
    this.phase = "play"; this.phaseT = 0; this.barsTo = 0;
    this.tip("move");
    this.tip(`t:${this.def.type}`);
  }

  private update(dt: number, realDt: number) {
    const s = this.s;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy || this.phaseT > 6.5) { this.cam.release(0.3); this.beginPlay(); }
        break;
      case "clear": if (this.phaseT > 3.0) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 3.2) {
          this.o.onFail?.(this.def, s.coins);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "A little easier this time. You've got this!" : goalText(this.def), color: "#ffb02e", kind: "start", dur: 3.6 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title") {
      this.titleT += realDt;
      if (s.over || this.titleT > 70) { this.load(this.def.n + (s.over === "win" ? 1 : 0), true); return; }
    }
    this.controls();
    if (this.phase === "play" || this.phase === "title" || this.phase === "clear") {
      this.acc += dt;
      let steps = 0;
      const STEP = 1 / 120;
      while (this.acc >= STEP && steps < 8) {
        if (this.phase === "clear") { s.inp.mx = 0; s.inp.mz = 0; }
        s.step(STEP);
        this.acc -= STEP; steps++;
        this.events();
        if (this.disposed || this.s !== s) return;
        if (this.phase === "play" && s.over === "win") { this.clearStage(); break; }
        if (this.phase === "play" && s.over === "fail") { this.failStage(); break; }
      }
      if (steps === 8) this.acc = 0;
    }
    if (s.dead > 0 && !this.deadAt) this.deadAt = { x: s.p.x, y: s.p.y, z: s.p.z };
    if (s.dead <= 0) this.deadAt = null;
    if (this.coinT > 0) { this.coinT -= realDt; if (this.coinT <= 0) this.coinStreak = 0; }
    if (this.noBlocksT > 0) this.noBlocksT -= realDt;
    if (this.phase === "play") this.watch();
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
      const W = WORLDS[this.def.w];
      this.ambT = 7 + Math.random() * 8;
      const chirp = !W.night && (W.turf === "grass" || W.turf === "moss" || W.turf === "sand") && Math.random() < 0.55;
      audio.play(bdSound(chirp ? "chirp" : "wind"), { gain: chirp ? 0.1 : 0.12, pan: (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.6), rate: 0.9 + Math.random() * 0.25 });
    }
  }
  /** the music follows the stage: the last stretch, a race's end, the lava, the waves, the Golem */
  private watch() {
    const s = this.s, d = this.def, pr = s.progress();
    let k = 0.5 + 0.4 * clamp(pr.need ? pr.got / pr.need : 0, 0, 1);
    if (d.type === "tower" && s.lavaY > -1e8) k = Math.max(k, clamp(1 - (s.p.y - s.lavaY - 2) / 10, 0.55, 1));
    if (d.type === "race") k = Math.max(0.65, k);
    if (d.type === "guard") k = s.waveLeft > 0 || s.waveQ.length ? 0.85 : 0.55;
    if (d.type === "boss") k = 0.85;
    if (d.type === "night") k = Math.max(0.55, k - 0.1);
    this.music.intensity(k);
    // a race: tell when you move up or down
    if (d.type === "race" && s.p.ground >= 0) {
      const pl = s.racePlace();
      if (this.lastPlace && pl !== this.lastPlace && !s.over) this.pop(pl < this.lastPlace ? `▲ ${ordinal(pl)}!` : `▼ ${ordinal(pl)}`, pl < this.lastPlace ? "#7aff9a" : "#ffb02e");
      this.lastPlace = pl;
    }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const s = this.s;
    if (!s.events.length) return;
    const list = s.events.splice(0);
    for (const e of list) { this.onEvent(e, s); if (this.s !== s) return; }
  }
  private buzz(ms: number | number[]) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private onEvent(e: Ev, s: Sim) {
    const p = s.p, d = this.def, c = s.c;
    switch (e.t) {
      case "jump":
        if (e.who === 0) { this.sfx("jump", 0.42, 0.95 + Math.random() * 0.12); this.r.fx("jump", p.x, p.y, p.z); }
        else { const rc = s.racers.find((r) => r.id === e.who); if (rc) this.sfxPos("jump", 0.22, rc.b.x, rc.b.y, rc.b.z, 1.1 + Math.random() * 0.1); }
        break;
      case "land": this.sfx(e.hard ? "land_hard" : "land", e.hard ? 0.45 : 0.22, 0.95 + Math.random() * 0.1); this.r.fx("land", p.x, p.y, p.z, e.hard ? 1 : 0); if (e.hard) this.cam.kick(0.12); break;
      case "bounce": this.sfx("bounce", 0.6); this.r.fx("bounce", p.x, p.y, p.z, p.lastPlat); this.cam.kick(0.1); break;
      case "coin": {
        this.coinStreak = Math.min(12, this.coinStreak + 1); this.coinT = 1.1;
        this.sfx("coin", 0.36, 1 + this.coinStreak * 0.045);
        this.r.fx("coin", e.x, e.y, e.z);
        break;
      }
      case "star": {
        this.sfx("star", 0.75); this.r.fx("star", p.x, p.y + 0.9, p.z); this.music.duck(0.8); this.buzz(20);
        this.pop(e.left > 0 ? `⭐ STAR!  ${e.left} to go` : "⭐ ALL STARS!", "#ffe14a", true);
        break;
      }
      case "heart": this.sfx("heart", 0.6); this.r.fx("heart", p.x, p.y + 0.9, p.z); this.pop(s.hearts >= s.maxHearts ? "+1 ❤" : "+1 ❤", "#ff6a9a"); break;
      case "lantern": this.sfx("lantern", 0.65); this.r.fx("lantern", p.x, p.y + 0.9, p.z); this.pop(e.left > 0 ? `🏮 LIT!  ${e.left} to go` : "🏮 ALL LIT — get home!", "#ffc060", true); break;
      case "crate": this.sfx("crate", 0.55); this.r.fx("crate", p.x, p.y + 0.5, p.z); this.pop(`+${e.n} blocks`, "#f0c070"); this.tip("build"); break;
      case "check": { const g = c.plats[e.plat]; this.sfx("check", 0.6); this.r.fx("check", g.x0 - 0.3, g.y, g.z1 + 0.3); this.pop("🚩 CHECKPOINT", "#7aff9a"); break; }
      case "fall":
        this.sfx("fall", 0.6); this.buzz(40);
        if (!s.over && !s.immortal) this.pop(s.hearts > 0 ? `-1 ❤  ·  ${s.hearts} left` : "", "#ff5a6a", true);
        break;
      case "lava": this.sfx("lava", 0.65); this.r.fx("lava", p.x, p.y, p.z); this.buzz(50); this.o.onFlash?.("hurt"); if (!s.over && !s.immortal) this.pop(`Too hot!  ${s.hearts} ❤ left`, "#ff7a2a", true); break;
      case "hurt": this.sfx("hurt", 0.6); this.cam.kick(0.5); this.cam.punchIn(0.4); this.buzz([30, 30, 60]); this.o.onFlash?.("hurt"); this.r.fx("hit", p.x, p.y, p.z); if (!s.over && !s.immortal) this.pop(`OUCH!  ${s.hearts} ❤ left`, "#ff5a6a", true); break;
      case "respawn": this.sfx("respawn", 0.5); this.r.fx("respawn", p.x, p.y, p.z); this.chase.snap(p.x, p.y, p.z, this.chase.yaw); if (s.hearts === 1 && !s.immortal) this.pop("LAST HEART — careful!", "#ff4a6a", true); break;
      case "crumble": { const g = c.plats[e.plat]; this.sfxPos("crumble", 0.45, (g.x0 + g.x1) / 2, g.y, (g.z0 + g.z1) / 2); this.r.fx("crumble", (g.x0 + g.x1) / 2, g.y - 0.3, (g.z0 + g.z1) / 2); this.tip("crumble"); break; }
      case "spin": this.sfx("spin", 0.6); this.r.fx("spin", p.x, p.y, p.z); this.cam.kick(0.35); this.buzz(30); this.tip("spin"); break;
      case "build": this.sfx("build", 0.4, 0.9 + Math.random() * 0.25); break;
      case "noBlocks": if (this.noBlocksT <= 0) { this.noBlocksT = 2.5; this.sfx("noblocks", 0.4); this.pop("No blocks — grab a crate 📦", "#ffb02e"); } break;
      case "bonk": this.sfx(e.hit ? "hit" : "bonk", e.hit ? 0.6 : 0.35, 0.95 + Math.random() * 0.1); this.r.fx("bonk", p.x, p.y, p.z); if (e.hit) this.cam.kick(0.18); break;
      case "ko": this.sfxPos("ko", 0.6, e.x, e.y, e.z); this.r.fx("ko", e.x, e.y, e.z); break;
      case "gloom": this.sfxPos("gloom", 0.45, e.x, p.y, e.z); this.tip("gloom"); break;
      case "rivalBonk": this.sfx("shove", 0.6); this.cam.kick(0.35); this.buzz(30); this.pop("SHOVED!", "#ffb02e"); break;
      case "beacon": {
        const B = c.beacon!;
        this.sfxPos(e.hp <= 0 ? "beacon_down" : "beacon", 0.75, B.x, B.y, B.z);
        this.r.fx(e.hp <= 0 ? "boom" : "hit", B.x, B.y + 1.5, B.z);
        if (e.hp <= 0) { this.cam.kick(0.8); this.cam.slowMo(0.35, 1.0); } else this.pop(`💥 BEACON ${3 - e.hp}/3`, "#ff7a9a", true);
        break;
      }
      case "core": this.sfx("core_hit", 0.55); this.o.onFlash?.("hurt"); if (e.hp % 3 === 0) this.pop(`💎 Core ${e.hp}/${s.coreMax}`, e.hp < s.coreMax * 0.35 ? "#ff5a5a" : "#5af0ff"); break;
      case "coreLost": this.sfx("core_lost", 0.7); this.cam.kick(0.6); this.pop("The core is cracking!", "#ff5a5a", true); break;
      case "wave": this.sfx("wave", 0.65); this.setBanner({ title: `WAVE ${e.n}`, sub: e.n === d.waves ? "The last wave!" : "Raiders are coming — bonk them!", color: "#ff7a5a", kind: "info", dur: 2.2 }); break;
      case "waveClear": this.sfx("wave_clear", 0.6); this.pop(`WAVE ${e.n} CLEARED`, "#7aff9a", true); break;
      case "windup": if (c.boss) this.sfxPos("windup", 0.55, c.boss.cx, c.boss.cy + 3, c.boss.cz); break;
      case "slam": if (c.boss) { this.sfxPos("slam", 0.85, c.boss.cx, c.boss.cy, c.boss.cz); this.r.fx("slam", c.boss.cx, c.boss.floorY, c.boss.cz); this.cam.kick(0.7); this.buzz(40); this.tip("wave"); } break;
      case "toss": if (c.boss) this.sfxPos("toss", 0.6, c.boss.cx, c.boss.cy + 4, c.boss.cz); break;
      case "boulder": this.sfxPos("boulder", 0.7, e.x, p.y, e.z); this.r.fx("boulder", e.x, p.y, e.z); this.cam.kick(0.25); break;
      case "switch": this.sfx("switch", 0.7); this.cam.punchIn(0.3); this.cam.kick(0.3); if (e.left > 0) this.pop(`🗿 HIT!  ${e.left} to go`, "#ffe14a", true); break;
      case "switchLit": { if (c.boss) { const w = c.boss.switches[e.i]; this.sfxPos("switch_lit", 0.5, w.x, w.y, w.z); } this.pop("A switch lights up — go!", "#ffe14a"); break; }
      case "bossDown": if (c.boss) { this.sfx("boss_down", 0.85); this.r.fx("boom", c.boss.cx, c.boss.cy + 3, c.boss.cz); this.cam.slowMo(0.3, 1.6); this.cam.kick(1); this.pop(`${d.bossName} is down!`, "#ffe14a", true); } break;
      case "finish":
        if (e.who === 0) { this.sfx("finish", 0.7); this.pop(`🏁 Finished ${ordinal(e.place)}!`, e.place <= d.place ? "#7aff9a" : "#ffb02e", true); }
        else { const rc = s.racers.find((r) => r.id === e.who); if (rc) { this.sfx("rival_finish", 0.4); this.pop(`${rc.name} finished ${ordinal(e.place)}`, rc.col); } }
        break;
      case "needStars": this.sfx("need", 0.5); this.pop(`Need ${e.left} more ⭐`, "#ffe14a", true); break;
      case "portal": { this.sfx("portal", 0.7); const g = c.plats[c.goalPlat]; this.r.fx("portal", (g.x0 + g.x1) / 2, g.y, (g.z0 + g.z1) / 2); this.pop("✨ The portal is open!", "#ffe14a", true); break; }
      case "lavaNear": this.sfx("lava_near", 0.55); this.pop("🌋 LAVA RISING — climb!", "#ff7a2a", true); break;
      case "goal": this.sfx("goal", 0.8); this.r.fx("goal", p.x, p.y, p.z); break;
      case "starBack": this.pop("Back for the star you missed ⭐", "#ffe14a"); break;
      case "place": case "blinkWarn": break;
    }
  }
  private clearStage() {
    const s = this.s, d = this.def;
    this.phase = "clear"; this.phaseT = 0; this.clearOrbit = 0;
    this.sfx("win", 0.85); this.music.duck(2.4);
    this.cam.slowMo(0.4, 1.0);
    this.o.onFlash?.("win");
    const bonus = d.type === "boss" ? 40 : d.type === "guard" || d.type === "bridge" ? 15 : 8;
    const coins = s.coins + bonus;
    const sub2 = d.type === "race" ? `Finished ${ordinal(s.racePlace())}` : s.falls === 0 && s.hurts === 0 ? "Flawless — not a single slip!" : s.falls === 0 ? "No falls!" : "";
    this.setBanner({ title: d.type === "boss" ? "GOLEM TOPPLED!" : "STAGE CLEAR!", sub: `+${coins} coins  ·  ${"❤".repeat(Math.max(0, s.hearts))}`, sub2, color: "#ffe14a", kind: "clear", dur: 2.9 });
    this.o.onClear?.(d, coins, s.hearts, s.stars);
  }
  private failStage() {
    if (this.phase === "fail") return;
    this.phase = "fail"; this.phaseT = 0;
    this.sfx("fail", 0.85); this.music.duck(3);
    this.setBanner({ title: "OUT OF HEARTS", sub: this.s.failWhy, sub2: `Restarting stage ${this.def.n}…`, color: "#ff5a4a", kind: "fail", dur: 3.1 });
  }

  private sfx(k: BdSfx, gain: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 55) return;
    this.sndT[k] = now;
    audio.play(bdSound(k), { gain, rate, duck: k === "win" || k === "fail" || k === "boss_down" });
  }
  /** a sound somewhere on the course: panned by where it is from the camera, quieter far away */
  private sfxPos(k: BdSfx, gain: number, x: number, y: number, z: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    const p = this.s.p;
    _r.setFromMatrixColumn(this.r.camera.matrixWorld, 0);
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz, (y - p.y) * 0.5);
    const pan = d < 0.5 ? 0 : clamp(((dx * _r.x + dz * _r.z) / Math.max(0.01, Math.hypot(dx, dz))) * Math.min(1, d / 3), -1, 1) * 0.85;
    const far = clamp(1 - d / 34, 0.1, 1);
    audio.play(bdSound(k), { gain: gain * far, pan, rate });
  }

  hud(): Hud {
    const s = this.s, d = this.def, pr = s.progress();
    if (d.type === "run" || d.type === "race" || d.type === "tower") { this.bestK = Math.max(this.bestK, pr.got); pr.got = this.bestK; }
    return {
      n: d.n, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: goalText(d), remix: d.remix,
      hearts: Math.max(0, s.hearts), coins: s.coins, got: pr.got, need: pr.need,
      place: d.type === "race" ? s.racePlace() : 0, places: d.place, racers: s.racers.length,
      blocks: s.blocks, lava: s.lavaY > -1e8 ? Math.max(0, Math.round((s.p.y - s.lavaY) * 2) / 2) : -1,
      core: s.c.core ? Math.round((s.coreHp / s.coreMax) * 20) / 20 : -1, beacon: s.c.beacon ? s.beaconHp : -1,
      wave: s.wave, waves: d.waves, boss: d.type === "boss" ? d.bossName : "",
      open: d.type === "stars" || d.type === "night" ? s.portalOpen : false,
      canBonk: d.type === "night" || d.type === "bridge" || d.type === "guard",
      canBuild: d.type === "bridge",
      phase: this.phase, auto: this.autoAll, acc: this.color(d),
    };
  }
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.s.auto = on; this.s.immortal = on; }
  tipText(t: StageType) { return TYPE_TIP[t]; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.r.dispose();
    const g = window as unknown as { __blockbound?: BdSession };
    if (g.__blockbound === this) delete g.__blockbound;
  }
}
