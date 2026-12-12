// Pulsewing GP — the session: the loop, the stage flow, the cinematic camera and the sound.
// A stage opens on a crane flyover high in front of the grid that sweeps down past the ships to a low side angle and
// settles behind yours for the 3-2-1-GO. During the race the camera rides behind you in the track's own frame — it
// banks through corners and rolls with you up the wall rides and round the corkscrews — and widens with speed (wider
// again while boosting). It cuts to cinematic moments: a slow-motion side angle for a PERFECT roll or taking the lead,
// an orbit round a knockout, a drone angle over the lava jumps, a look back at the meltdown, the Titan's reveal and
// its fall, and a photo-finish shot from in front at the line. Win and the camera climbs into the sky, and the next
// stage starts by itself with a "STAGE N STARTED" banner — no menus between stages. Lose and the same stage restarts
// after a moment (it eases off a little after a few tries). Every sound is panned by where it happens; rival engines
// move round you in stereo.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import type * as THREE from "three";
import { PwCam, type Aim } from "./camera";
import { Rng, clamp, hash } from "./core";
import { PwEngine } from "./engine";
import { PwMusic } from "./music";
import { MAX_HULL, Race, type REvent, type Rider } from "./race";
import { PW3D } from "./render3d";
import { SKINS, type Skin } from "./ships";
import { TYPE_ICON, TYPE_NAME, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { crusherH, eachObj, geyserState, laserSide, rockState, widthAt, type TObj } from "./track";
import { WORLDS, type Band } from "./worlds";

export const PW_SFX = [
  "tap", "select", "count", "go", "start", "next", "whoosh",
  "pad", "arch", "orb", "cell", "boost", "boost_ready", "roll", "perfect", "slip", "scrape", "bump", "knock", "crash", "respawn",
  "hurt", "repair", "strip", "slide", "near", "jump", "land",
  "geyser", "rock_warn", "rock", "crush", "laser", "mine", "check", "ko_warn", "ko", "lap", "final", "overtake", "lose_place",
  "finish", "win", "fail",
  "titan_roar", "titan_hit", "titan_down", "titan_shot", "titan_bounce", "thunder",
  "amb_wind", "amb_rumble", "amb_hum", "amb_far",
] as const;
export type PwSfx = (typeof PW_SFX)[number];
export const pwSound = (k: PwSfx) => `a:pulsewing_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "count" | "fail"; dur: number; id: number }
export type Phase = "title" | "intro" | "count" | "play" | "finish" | "fail" | "climb";
export interface Dot { p: number; col: string; me: boolean }
export interface Hud {
  n: number; title: string; world: string; type: StageType; typeName: string; typeIcon: string; goal: string;
  place: number; field: number; dots: Dot[]; lap: number; laps: number; prog: number;
  kmh: number; speedK: number; energy: number; cells: number; boosting: boolean; slip: boolean; rollReady: boolean;
  hull: number; maxHull: number;
  score: number; target: number; clock: number; ko: number; koMe: boolean; wave: number;
  boss: { name: string; hp: number; max: number; vuln: boolean } | null;
  rival: { name: string; gap: number } | null;
  phase: Phase; auto: boolean; final: boolean; remix: boolean;
}
export interface SessionOpts {
  stage: number; title: boolean; skin: () => Skin; assist: (n: number) => number;
  /** the hull bars you carry into a stage, and where to keep them (saved when a stage is cleared or failed) */
  hull?: () => number;
  onHull?: (n: number) => void;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, credits: number, knocks: number, perfects: number, place: number) => void;
  onFail?: (def: StageDef, credits: number) => void;
  /** screen effects: hurt (red), boost (white edge), perfect (gold), fail (dark), climb (the sky fills the screen) */
  onFlash?: (kind: "hurt" | "boost" | "perfect" | "fail" | "climb" | "lightning") => void;
  onTip?: (key: string) => void;
}
const BOSS_BAND: Band = "boss";
const STORMY = new Set(["rain", "sparks"]);

export class PwSession {
  private host: HTMLElement;
  readonly r: PW3D;
  readonly cam = new PwCam();
  private music = new PwMusic();
  private engine = new PwEngine();
  race!: Race;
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
  private bannerT = 0; private bannerDur = 0; private bannerId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false;
  private ambT = 5; private boltT = 8;
  private keys = 0;
  private count = 0;
  private momentT = 0;
  private jumps = 0; private led = false;
  private slipT = 0; private waveT = 0; private bossIn = false;
  private song = -1;
  private skin!: Skin;
  /** the hazards near you and what state each was in last frame (for their sounds) */
  private hz = new Map<number, number>();

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new PW3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __pulsewing?: PwSession }).__pulsewing = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  /** the chase shot: behind your ship, looking up the track; further back and wider the faster you go */
  aim(): Aim {
    const R = this.race, m = R.me, a = this.r.aspect, portrait = a < 0.85;
    const fast = clamp((m.v - m.top * 0.7) / (m.top * 0.55), 0, 1), boost = R.boosting(m) ? 1 : 0;
    let fov = Math.min(portrait ? 92 : 76, (portrait ? 70 : 52) + fast * (portrait ? 8 : 7) + boost * (portrait ? 9 : 8));
    let dist = (portrait ? 10.5 : 7.4) + fast * (portrait ? 1.2 : 0.8) - boost * 0.8;
    let pitch = (portrait ? 0.24 : 0.19) - fast * 0.03;
    let look = (portrait ? 24 : 18) + fast * 8;
    const lift = portrait ? 1.6 : 1.3;
    let yaw = clamp(-(m.uT - m.u) * 0.012, -0.08, 0.08);
    let roll = m.lean * 0.05;
    let upK = 0.86;
    if (m.air) { pitch += 0.05; look -= 4; }
    if (this.phase === "title") { yaw = 0.6 + Math.sin(performance.now() / 6000) * 0.7; pitch = 0.16; dist = portrait ? 11 : 9; look = 6; roll = 0; fov = portrait ? 70 : 54; upK = 0.7; }
    if (m.crash > 0 && this.phase === "play") { pitch = 0.45; dist = 14; look = 6; roll = 0; upK = 0.5; }
    if (this.phase === "fail") { pitch = 0.6; dist = 16; look = 4; roll = 0; fov = portrait ? 70 : 58; upK = 0.4; }
    return { yaw, pitch, dist, look, lift, fov, roll, upK };
  }
  /** a cinematic moment, unless one played recently or the camera is busy */
  private moment(): boolean {
    if (this.phase !== "play" || this.cam.busy || this.momentT > 0 || this.autoAll) return false;
    this.momentT = 7;
    return true;
  }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.skin = this.o.skin();
    const free = title || this.autoAll;
    this.race = new Race(d, { skin: this.skin.col, ship: Math.max(0, SKINS.indexOf(this.skin)), assist: free ? 0 : this.o.assist(n), hull: free ? 3 : this.o.hull?.() ?? 3 });
    const R = this.race;
    R.auto = free; R.immortal = free;
    this.r.setRace(R, this.skin);
    this.jumps = 0; this.led = false; this.momentT = 3; this.bossIn = false; this.waveT = 0; this.slipT = 0;
    this.hz.clear();
    this.song = -1;
    this.cam.clearShots(); this.cam.snap();
    this.keys = 0;
    this.playSong(title ? "title" : "play");
    if (title) { this.phase = "title"; R.active = true; this.cam.cut({ ...this.aim() }); this.setBanner(null); this.barsTo = 0; return; }
    // the crane flyover: high in front of the grid, sweeping down past the ships to a low side angle, then behind yours
    const chase = this.aim();
    const side = d.n % 2 ? 1 : -1;
    this.cam.cut({ yaw: Math.PI - 0.55 * side, pitch: 0.55, dist: 46, look: 12, lift: 0, fov: 56, roll: 0, upK: 0.5 });
    this.cam.shot({ yaw: 1.45 * side, pitch: 0.1, dist: 12, look: 4, lift: 1.2, fov: 52, roll: 0.05 * side, upK: 0.8 }, 2.0, 0.15);
    this.cam.shot({ ...chase, roll: 0 }, 0.9, 0);
    R.active = false;
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private playSong(mood: "title" | "play" | "boss" | "final") {
    const d = this.def, k = mood === "title" ? 0 : mood === "boss" ? 2 : mood === "final" ? 3 : 1;
    if (k === this.song) return;
    this.song = k;
    if (mood === "final") { this.music.intensity(1); return; }
    const W = WORLDS[d.w], rr = new Rng(hash(d.n, k, 0x5017));
    // a remix stage takes the track world's style half the time
    const band = mood === "boss" ? BOSS_BAND : d.remix && rr.chance(0.5) ? WORLDS[d.w2].music.band : W.music.band;
    this.music.play({
      seed: hash(d.n, k, 0xc0de), band, root: W.music.root + rr.pick([0, 2, -2, 3, -3, 5]),
      mode: mood === "boss" ? "phr" : W.music.mode, bpm: W.music.bpm + rr.int(-5, 7) + (mood === "boss" ? 8 : 0), mood: mood === "title" ? "title" : mood === "boss" ? "boss" : "play",
    });
    this.music.intensity(mood === "title" ? 0.3 : 0.55);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private goal() { return goalText(this.def, this.race.target); }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "titan" ? "TITAN STAGE" : `STAGE ${n} STARTED`, sub2: this.label(d), sub: this.goal(), color: d.type === "titan" ? "#ff4a5a" : WORLDS[d.w].accent, kind: "start", dur: 3.6 });
    this.sfx("next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: this.label(d), sub: this.goal(), color: d.type === "titan" ? "#ff4a5a" : WORLDS[d.w].accent, kind: "start", dur: 3.6 });
    this.sfx("start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }

  // ---------------------------------------------------------------- input
  /** a horizontal drag (CSS px): moves your ship across the track */
  steer(dx: number) {
    if (this.phase !== "play" && this.phase !== "count") return;
    const R = this.race, W = widthAt(R.T, R.me.s);
    const ref = Math.min(this.host.clientWidth || 400, 520);
    R.me.uT = clamp(R.me.uT + (dx / ref) * W * 1.5, -W - 1, W + 1);
  }
  /** arrow keys / A D: -1, 0, 1 */
  key(dir: number) { this.keys = dir; }
  /** BOOST (the button, Space, W, swipe up) */
  boost(): boolean {
    if (this.phase !== "play") return false;
    const ok = this.race.boost();
    if (!ok && this.race.cells < 1) this.sfx("tap", 0.3);
    return ok;
  }
  /** a barrel roll to one side (the roll buttons, Q / E, a quick flick) */
  roll(dir: number): boolean {
    if (this.phase !== "play") return false;
    return this.race.roll(dir < 0 ? -1 : 1);
  }
  pause(on: boolean) { this.paused = on; this.music.pause(on); this.engine.pause(on); if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt * this.cam.slow, dt);
    if (this.disposed) return;
    this.r.render(this.race, this.cam, dt * this.cam.slow, this.aim());
    this.engine.update(this.race, dt, !this.paused && this.phase !== "title" && this.phase !== "climb");
  };

  private update(dt: number, realDt: number) {
    const R = this.race;
    this.phaseT += realDt;
    if (this.momentT > 0) this.momentT -= realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy) { this.phase = "count"; this.phaseT = 0; this.count = 4; this.barsTo = 0; }
        break;
      case "count": {
        const c = 3 - Math.floor(this.phaseT / 0.72);
        if (c !== this.count) {
          this.count = c;
          if (c > 0) { this.setBanner({ title: `${c}`, sub: "", color: c === 1 ? "#ffd23a" : "#ffffff", kind: "count", dur: 0.7 }); this.sfx("count", 0.7, undefined, undefined, c === 1 ? 1.12 : 1); }
          else { this.setBanner({ title: "GO!", sub: "", color: WORLDS[this.def.w].accent, kind: "count", dur: 0.9 }); this.sfx("go", 0.9); R.active = true; this.phase = "play"; this.phaseT = 0; this.cam.punchIn(0.4); }
        }
        break;
      }
      case "finish":
        if (this.phaseT > 3.5) {
          // the climb into the sky between stages
          this.phase = "climb"; this.phaseT = 0; this.barsTo = 0;
          this.sfx("whoosh", 0.7);
          this.o.onFlash?.("climb");
          this.cam.clearShots();
          this.cam.shot({ yaw: 0.2, pitch: 1.25, dist: 70, look: 30, lift: 0, fov: 84, roll: 0, upK: 0.2 }, 1.0, 0.2);
        }
        break;
      case "climb": if (this.phaseT > 1.15) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 2.9) {
          this.o.onFail?.(this.def, R.me.score);
          // a fresh try comes with at least 3 hull bars
          this.o.onHull?.(Math.max(3, R.hull));
          const n = this.def.n, a = this.o.assist(n);
          this.load(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The rivals eased off a little. You've got this!" : this.goal(), color: "#7affe0", kind: "start", dur: 3.2 });
          this.sfx("respawn", 0.7);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title" && R.over) { this.load(this.def.n, true); return; }
    if (this.keys && this.phase === "play") { const W = widthAt(R.T, R.me.s); R.me.uT = clamp(R.me.uT + this.keys * W * 1.6 * dt, -W - 1, W + 1); }
    if (this.phase !== "climb") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) { R.step(1 / 60); this.acc -= 1 / 60; steps++; this.events(); if (this.disposed || this.race !== R) return; }
      if (steps === 4) this.acc = 0;
    }
    if (this.phase === "play" || this.phase === "title") this.hazardSounds();
    if (this.phase === "play") this.watch(realDt);
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // the world around you: wind, far rumbles; lightning in the storm worlds
    this.ambT -= realDt;
    if (this.ambT <= 0) {
      this.ambT = 4 + Math.random() * 6;
      const k = (["amb_wind", "amb_rumble", "amb_hum", "amb_far", "amb_wind"] as const)[Math.floor(Math.random() * 5)];
      if (this.phase !== "title") audio.play(pwSound(k), { gain: 0.1 + Math.random() * 0.08, pan: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.55), rate: 0.9 + Math.random() * 0.2 });
    }
    if (STORMY.has(WORLDS[this.def.w].weather) && this.phase === "play") {
      this.boltT -= realDt;
      if (this.boltT <= 0) {
        this.boltT = 7 + Math.random() * 9;
        this.r.lightning(); this.o.onFlash?.("lightning");
        window.setTimeout(() => { if (!this.disposed) audio.play(pwSound("thunder"), { gain: 0.3, pan: Math.random() * 1.6 - 0.8 }); }, 300 + Math.random() * 700);
      }
    }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.1;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  /** the hazards ahead make their sounds as they change: a geyser blowing, a rock's warning and impact, a crusher
   *  slamming, a laser fence switching sides */
  private hazardSounds() {
    const R = this.race, m = R.me, t = R.time;
    eachObj(R.T, m.s - 10, m.s + 170, (o: TObj, s: number) => {
      let st = -1;
      if (o.k === "geyser") st = geyserState(o, t);
      else if (o.k === "rock") st = rockState(o, t).st;
      else if (o.k === "crusher") st = crusherH(o, t) < 0.05 ? 1 : 0;
      else if (o.k === "laser") st = laserSide(o, t) + 2;
      else return;
      const prev = this.hz.get(o.id);
      this.hz.set(o.id, st);
      if (prev === undefined || prev === st) return;
      const near = clamp(1 - Math.abs(s - m.s) / 170, 0.15, 1);
      if (o.k === "geyser" && st === 2) this.sfx("geyser", 0.55 * near, o.u);
      else if (o.k === "rock" && st === 1) this.sfx("rock_warn", 0.55 * near, o.u);
      else if (o.k === "rock" && st === 3) { this.sfx("rock", 0.7 * near, o.u); if (Math.abs(s - m.s) < 50) { this.cam.kick(0.25); this.r.burst(this.r.at(s, o.u, 0.5), "#c8a888", 12, 7, 0.22, 6); } }
      else if (o.k === "crusher" && st === 1) { this.sfx("crush", 0.6 * near, o.u); if (Math.abs(s - m.s) < 40) this.cam.kick(0.18); }
      else if (o.k === "laser") this.sfx("laser", 0.4 * near, o.u);
    });
    if (this.hz.size > 400) this.hz.clear();
  }

  /** things that build up during a race: the meltdown closing in, the slipstream, the music's energy */
  private watch(dt: number) {
    const R = this.race, m = R.me, d = this.def;
    if (d.type === "melt") {
      const gap = m.s - R.wave;
      this.waveT -= dt;
      if (gap < 90 && this.waveT <= 0) {
        this.waveT = 2.2;
        this.sfx("amb_rumble", clamp(1.2 - gap / 90, 0.3, 0.9));
        if (gap < 60 && this.moment()) {
          const c = this.aim();
          this.cam.shot({ ...c, yaw: Math.PI - 0.35, pitch: 0.2, dist: 10, look: -18, lift: 2, fov: 72 }, 0.45, 0.8);
          this.cam.shot(c, 0.5, 0);
        }
      }
    }
    if (this.slipT > 0) this.slipT -= dt;
    const fast = R.boosting(m) ? 1 : 0.55 + (m.slipping ? 0.15 : 0) + (R.place === 1 ? 0.1 : 0);
    if (this.song !== 3) this.music.intensity(this.bossIn ? 0.9 : fast);
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const R = this.race;
    if (!R.events.length) return;
    const list = R.events.splice(0);
    for (const e of list) { this.onEvent(e, R); if (this.race !== R) return; }
  }
  private buzz(ms: number) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private shipAt(rd: Rider, up = 2.6) { return this.r.at(rd.s, rd.u, rd.h + up); }
  private onEvent(e: REvent, R: Race) {
    const r = this.r, cam = this.cam, title = this.phase === "title", m = R.me, W = WORLDS[this.def.w2];
    switch (e.t) {
      case "pad":
        if (e.r.me) { this.sfx("pad", 0.6); if (!title) { cam.kick(0.12); cam.punchIn(0.3); this.o.onFlash?.("boost"); } }
        else this.sfx("pad", 0.3, e.r.u, e.r.s);
        break;
      case "arch":
        if (e.r.me) {
          this.sfx("arch", 0.7);
          r.burst(r.shipPos, W.accent, 16, 6, 0.14, 3);
          r.text(this.shipAt(m), "BOOST ARCH!", W.accent, false, true, "arch");
          if (!title) { cam.kick(0.18); cam.punchIn(0.55); this.o.onFlash?.("boost"); }
        } else this.sfx("arch", 0.3, e.r.u, e.r.s);
        break;
      case "orb":
        this.sfx("orb", 0.28, e.o.u, undefined, 1 + Math.min(0.8, e.chain * 0.03));
        r.burst(r.at(e.o.s, e.o.u, 1.3), W.strip, 4, 3, 0.1, 4);
        if (e.chain > 0 && e.chain % 10 === 0) r.text(this.shipAt(m), `${e.chain} CHAIN`, W.strip);
        break;
      case "cell":
        if (title) break;
        this.sfx(e.n >= 3 ? "boost_ready" : "cell", e.n >= 3 ? 0.7 : 0.45, undefined, undefined, 1 + e.n * 0.08);
        if (e.n === 1) this.o.onTip?.("boost");
        if (e.n >= 3) r.text(this.shipAt(m), "ENERGY FULL!", "#ffffff", false, true, "cell");
        break;
      case "slip":
        if (e.on && this.slipT <= 0 && !title) { this.slipT = 5; this.sfx("slip", 0.5); r.text(this.shipAt(m), "SLIPSTREAM", "#bfefff", false, true, "slip"); this.o.onTip?.("slip"); }
        break;
      case "boost":
        if (e.r.me) {
          this.sfx("boost", 0.85);
          r.burst(r.shipPos, m.col, 22, 8, 0.16, 3); r.burst(r.shipPos, "#ffffff", 10, 6, 0.12, 2);
          r.text(this.shipAt(m), "BOOST!", "#ffffff", true, true, "boost");
          if (!title) { cam.punchIn(0.85); cam.kick(0.25); if (!cam.busy) cam.slowMo(0.6, 0.18); this.o.onFlash?.("boost"); this.buzz(35); }
        } else this.sfx("boost", 0.3, e.r.u, e.r.s);
        break;
      case "roll":
        this.sfx("roll", e.r.me ? 0.6 : 0.3, e.r.me ? m.u + e.dir * 3 : e.r.u, e.r.me ? undefined : e.r.s);
        if (e.r.me && !title) this.o.onTip?.("roll");
        break;
      case "perfect":
        if (e.r.me) {
          this.sfx("perfect", 0.85);
          r.burst(r.shipPos, "#ff6ad8", 22, 8, 0.15, 3); r.burst(r.shipPos, "#ffd23a", 14, 6, 0.12, 3);
          r.text(this.shipAt(m, 3), "PERFECT ROLL!", "#ffd23a", true, true, "perfect");
          if (!title) {
            this.o.onFlash?.("perfect"); this.buzz(30);
            if (this.moment()) { const c = this.aim(); cam.shot({ ...c, yaw: 1.7 * (m.rollDir || 1), pitch: 0.08, dist: 7, look: 2, lift: 1, fov: 58, roll: 0 }, 0.28, 0.5); cam.shot(c, 0.45, 0); cam.slowMo(0.35, 0.8); }
            else cam.punchIn(0.6);
          }
        }
        break;
      case "scrape":
        this.sfx("scrape", 0.45, m.u + e.side * 3);
        r.sparks(r.at(m.s, m.u + e.side * 0.9, 0.4), 6);
        if (!title) cam.kick(0.1);
        break;
      case "bump":
        this.sfx("bump", 0.6, (e.a.me ? e.b : e.a).u);
        r.sparks(r.at(m.s, (e.a.u + e.b.u) / 2, 0.9), 10);
        if (!title) { cam.kick(0.2); this.buzz(25); }
        break;
      case "knock":
        if (e.by.me) {
          this.sfx("knock", 0.9, e.v.u);
          r.sparks(r.at(e.v.s, e.v.u, 1), 14);
          r.text(this.shipAt(m, 3), "KNOCKED!", "#ffd23a", true, true, "knock");
          if (this.moment()) { const c = this.aim(); cam.shot({ ...c, yaw: 2.2 * (e.v.u > m.u ? 1 : -1), pitch: 0.18, dist: 9, look: 2, lift: 1, fov: 60, roll: 0 }, 0.35, 0.7); cam.shot(c, 0.45, 0); cam.slowMo(0.33, 1.0); }
          else cam.kick(0.3);
        } else if (e.v.me) {
          this.sfx("knock", 0.8, e.by.u);
          r.text(this.shipAt(m, 3), `${e.by.name} ROLLED YOU!`, "#ff6a7a", false, true, "knock");
          if (!title) { cam.kick(0.4); this.buzz(60); }
        }
        break;
      case "crash":
        r.boom(e.r);
        if (e.r.me) {
          if (title) break;
          this.sfx("crash", 0.9); cam.kick(0.6); this.buzz(120);
          if (e.why === "Mine!") this.sfx("mine", 0.8);
          this.o.onFlash?.("hurt");
          r.text(r.at(m.s, m.u, m.h + 2.8), e.why.toUpperCase(), "#ff4a5a", true, false);
          cam.slowMo(0.45, 0.45);
        } else this.sfx("crash", 0.35, e.r.u, e.r.s);
        break;
      case "hurt":
        if (title) break;
        this.sfx(e.left > 0 ? "hurt" : "fail", 0.75);
        if (e.left > 0) this.o.onTip?.("hull");
        if (e.left === 1) r.text(r.at(m.s, m.u, m.h + 4.6), "HULL CRITICAL!", "#ff4f6b", true, false);
        break;
      case "repair":
        this.sfx("repair", 0.8);
        r.burst(r.at(e.o.s, e.o.u, 1.5), "#3aff7a", 18, 6, 0.14, 4); r.burst(r.at(e.o.s, e.o.u, 1.5), "#ffffff", 8, 4, 0.1, 3);
        r.text(this.shipAt(m), e.full ? "HULL FULL · +ENERGY" : "+1 HULL", "#5aff8a", true, true, "repair");
        if (!title) this.buzz(30);
        break;
      case "respawn": if (e.r.me && !title) { this.sfx("respawn", 0.55); r.burst(r.shipPos, "#ffffff", 14, 4, 0.1, 2); } break;
      case "strip": if (e.on && !title) { this.sfx("strip", 0.5); this.o.onTip?.("strip"); } break;
      case "slide": if (e.on && !title) { this.sfx("slide", 0.55); r.text(this.shipAt(m), "SLIPPERY!", "#bff8ff", false, true, "slide"); } break;
      case "near": this.sfx("near", 0.45, e.o.u); if (!title) r.text(this.shipAt(m), "CLOSE CALL!", "#bfefff", false, true, "near"); break;
      case "jump":
        if (!e.r.me) break;
        this.sfx("jump", 0.6); this.jumps++;
        if (this.jumps % 2 === 1 && this.moment()) {
          // a drone angle from the side and above, over the lava
          const c = this.aim();
          cam.shot({ ...c, yaw: 1.3 * (this.jumps % 4 === 1 ? 1 : -1), pitch: 0.32, dist: 14, look: 6, lift: 0.5, fov: 64, roll: 0, upK: 0.6 }, 0.3, 0.6);
          cam.shot(c, 0.45, 0); cam.slowMo(0.5, 0.7);
        }
        break;
      case "land": if (e.r.me) { this.sfx("land", e.hard ? 0.7 : 0.4); if (e.hard && !title) cam.kick(0.25); r.burst(r.at(m.s, m.u, 0.2), "#ffffff", e.hard ? 10 : 4, 3, 0.08, 6); } break;
      case "check":
        this.sfx("check", 0.75);
        r.text(this.shipAt(m, 3), `+${e.add.toFixed(1)}s`, "#7affff", true, true, "check");
        r.burst(r.shipPos, "#7affff", 16, 6, 0.12, 3);
        break;
      case "koWarn":
        this.sfx("ko_warn", e.last ? 0.8 : 0.4, undefined, undefined, e.sec === 1 ? 1.2 : 1);
        if (e.last && !title) { this.o.onFlash?.("hurt"); r.text(this.shipAt(m), `LAST PLACE! ${e.sec}`, "#ff4a5a", true, true, "ko"); }
        break;
      case "ko":
        r.boom(e.r);
        this.sfx("ko", e.r.me ? 0.9 : 0.6, e.r.u, e.r.s);
        if (!e.r.me && !title) r.text(this.shipAt(m, 3.2), `${e.r.name} KNOCKED OUT`, "#ff6a7a", false, true, "kout");
        break;
      case "lap":
        if (title) break;
        this.sfx("lap", 0.7);
        if (e.n < this.def.laps) this.setBanner({ title: `LAP ${e.n}/${this.def.laps}`, sub: R.place ? `You're P${R.place}` : "", color: "#ffffff", kind: "info", dur: 1.6 });
        break;
      case "place":
        if (title) break;
        if (e.to < e.from) {
          this.sfx("overtake", 0.55, undefined, undefined, 1 + (8 - e.to) * 0.03);
          r.text(this.shipAt(m), e.to === 1 ? "P1!" : `P${e.to}`, e.to === 1 ? "#ffd23a" : "#ffffff", e.to === 1, true, "place");
          if (e.to === 1 && !this.led && this.moment()) {
            this.led = true;
            const c = this.aim();
            cam.shot({ ...c, yaw: 1.9, pitch: 0.06, dist: 6.5, look: 0, lift: 1, fov: 56, roll: 0 }, 0.3, 0.7);
            cam.shot(c, 0.5, 0);
            cam.slowMo(0.4, 0.9);
          }
        } else this.sfx("lose_place", 0.3);
        break;
      case "finish": if (!e.r.me && Math.abs(e.r.s - m.s) < 140) this.sfx("finish", 0.3, e.r.u); break;
      case "final":
        if (title) break;
        this.sfx("final", 0.7);
        this.setBanner({ title: "FINAL LAP", sub: this.finalLine(), color: "#ffd23a", kind: "info", dur: 2.2 });
        this.playSong("final");
        break;
      case "boss": this.onBoss(e.what, R); break;
      case "fail":
        if (title) break;
        this.phase = "fail"; this.phaseT = 0; this.barsTo = 0.6;
        this.sfx("fail", 0.85); cam.kick(0.4); this.music.duck(2.6); this.buzz(200);
        this.o.onFlash?.("fail");
        cam.slowMo(0.3, 1.4);
        this.setBanner({ title: "RACE OVER", sub: e.why, sub2: `Restarting stage ${this.def.n}…`, color: "#ff4a5a", kind: "fail", dur: 2.8 });
        break;
      case "win": if (!title) this.clearStage(); break;
      default: break;
    }
  }
  private finalLine() {
    const R = this.race, d = this.def;
    switch (d.type) {
      case "gp": return R.place <= d.goal ? `You're P${R.place}. Hold it!` : `You're P${R.place}. Top ${d.goal} needed!`;
      case "gauntlet": return R.place <= d.goal ? `P${R.place}. Fly clean!` : `P${R.place}. Top ${d.goal} needed!`;
      case "rings": return `${R.me.score}/${R.target} points`;
      case "duel": return R.place === 1 ? "You lead. Bring it home!" : "Pass them now!";
      case "rush": return `${Math.ceil(R.clock)}s on the clock`;
      case "melt": return "Don't let the meltdown catch you!";
      case "titan": return R.boss && R.boss.hp > 0 ? "Hit the core before it escapes!" : "Bring it home!";
      default: return "Give it everything!";
    }
  }
  private onBoss(what: "arrive" | "attack" | "vuln" | "hit" | "down" | "bounce" | "rock" | "laser" | "mines", R: Race) {
    const r = this.r, cam = this.cam, title = this.phase === "title", d = this.def, bo = R.boss!;
    const bossPos = () => r.at(bo.s, bo.u, bo.h + 3);
    switch (what) {
      case "arrive":
        this.bossIn = true;
        this.sfx("titan_roar", 0.9);
        if (title) break;
        this.playSong("boss");
        this.setBanner({ title: "TITAN INCOMING", sub2: d.bossName, sub: "Dodge its attacks. When its core drops and glows, BOOST through it!", color: "#ff4a5a", kind: "info", dur: 3 });
        if (!cam.busy) { const c = this.aim(); cam.shot({ ...c, yaw: 0.14, pitch: 0.1, dist: 9, look: 60, lift: 8, fov: 46, roll: 0 }, 0.7, 1.4); cam.shot(c, 0.6, 0); cam.slowMo(0.5, 1.6); }
        this.o.onTip?.("titan");
        break;
      case "attack": break;
      case "rock": this.sfx("titan_shot", 0.55, bo.u); break;
      case "mines": this.sfx("titan_shot", 0.5, bo.u, undefined, 0.8); break;
      case "laser": this.sfx("laser", 0.6, bo.u); break;
      case "vuln":
        this.sfx("boost_ready", 0.8);
        if (!title) this.setBanner({ title: "CORE EXPOSED!", sub: R.cells >= 1 ? "BOOST into the glowing core!" : "Hit the boost pads and fly into the core!", color: "#ffd23a", kind: "info", dur: 2.2 });
        break;
      case "hit":
        this.sfx("titan_hit", 0.9, bo.u);
        r.burst(bossPos(), "#ffd23a", 30, 10, 0.25, 6); r.burst(bossPos(), "#ffffff", 16, 8, 0.18, 4);
        if (title) break;
        r.text(this.shipAt(R.me, 3), bo.hp > 0 ? `CORE HIT! ${bo.hp} LEFT` : "CORE DESTROYED!", "#ffd23a", true, true, "boss");
        cam.punchIn(0.8); cam.kick(0.5); if (!cam.busy) cam.slowMo(0.4, 0.6); this.buzz(80);
        break;
      case "bounce": this.sfx("titan_bounce", 0.7, bo.u); if (!title) r.text(this.shipAt(R.me), "BOOST INTO IT!", "#ff6a7a", false, true, "boss"); break;
      case "down":
        this.bossIn = false;
        this.sfx("titan_down", 1);
        r.burst(bossPos(), "#ff4a5a", 40, 12, 0.3, 6); r.smoke(bossPos(), "#3a3436", 6, 8);
        if (title) break;
        this.setBanner({ title: "TITAN DOWN!", sub: `${d.bossName} is beaten`, color: "#ffd23a", kind: "info", dur: 2.4 });
        cam.clearShots();
        { const c = this.aim(); cam.shot({ ...c, yaw: 0.6, pitch: 0.14, dist: 10, look: 34, lift: 5, fov: 56, roll: 0 }, 0.5, 1.1); cam.shot(c, 0.6, 0); cam.slowMo(0.35, 1.5); }
        this.music.intensity(1);
        break;
    }
  }

  private clearStage() {
    if (this.phase === "finish" || this.phase === "title") return;
    const d = this.def, R = this.race, m = R.me;
    this.phase = "finish"; this.phaseT = 0;
    this.barsTo = 1;
    this.cam.clearShots();
    const c = this.aim(), side = d.n % 2 ? 1 : -1;
    // the photo finish: swing round to the front of the ship in slow motion, then pull up and away
    this.cam.shot({ ...c, yaw: Math.PI - 0.45 * side, pitch: 0.08, dist: 8, look: 0, lift: 1, fov: 52, roll: 0, upK: 0.7 }, 0.55, 1.1);
    this.cam.shot({ ...c, yaw: Math.PI + 0.9 * side, pitch: 0.4, dist: 18, look: 0, lift: 1, fov: 56, roll: 0, upK: 0.6 }, 1.6, 0.6);
    this.cam.slowMo(0.3, 1.6);
    this.music.duck(3);
    this.sfx("win", 1);
    const credits = Math.round(m.orbs * 2 + 20 + Math.min(1.3, d.d) * 30 + (R.place === 1 ? 20 : 0) + m.knocks * 8 + m.perfects * 6 + (d.type === "titan" ? 60 : 0));
    const time = `${Math.floor(R.time / 60)}:${String(Math.floor(R.time % 60)).padStart(2, "0")}`;
    const pl = d.type === "rings" ? `${m.score}/${R.target} points` : d.type === "titan" ? "Titan down" : d.type === "rush" ? `${R.clock.toFixed(1)}s left` : d.type === "melt" ? "Outran the meltdown" : `P${R.place}`;
    const extra = [m.perfects ? `${m.perfects} perfect` : "", m.knocks ? `${m.knocks} knock${m.knocks > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
    this.setBanner({ title: "STAGE CLEAR!", sub2: `${pl} · ${time}`, sub: `+${credits} credits${extra ? ` · ${extra}` : ""}`, color: "#ffd23a", kind: "clear", dur: 3.4 });
    const W = WORLDS[d.w];
    for (let i = 0; i < 5; i++) window.setTimeout(() => { if (!this.disposed && this.phase === "finish") this.r.burst(this.r.at(m.s + 8, (Math.random() - 0.5) * 10, 5), [W.accent, "#ffd23a", m.col, "#ffffff", W.edge][i], 30, 9, 0.16, 7); }, i * 260);
    this.o.onClear?.(d, credits, m.knocks, m.perfects, R.place);
    this.o.onHull?.(R.hull);
  }

  private sfx(k: PwSfx, gain: number, u?: number, s?: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < (k === "orb" ? 40 : 60)) return;
    this.sndT[k] = now;
    const m = this.race.me;
    const pan = u === undefined ? 0 : clamp((u - m.u) / 7, -1, 1) * 0.85;
    const far = s === undefined ? 1 : clamp(1 - Math.abs(s - m.s) / 200, 0.15, 1);
    audio.play(pwSound(k), { gain: gain * far, pan, rate, duck: k === "win" || k === "fail" || k === "titan_down" });
  }

  hud(): Hud {
    const R = this.race, d = this.def, m = R.me, T = R.T;
    const total = T.L * d.laps;
    const dots: Dot[] = R.riders.filter((q) => !q.out).map((q) => ({ p: Math.round(clamp(q.s / total, 0, 1) * 200) / 200, col: q.col, me: q.me }));
    let last: Rider | null = null;
    for (const q of R.riders) if (!q.out && !q.done && (!last || q.s < last.s)) last = q;
    let lead: Rider | null = null;
    for (const q of R.riders) if (!q.out && (!lead || q.s > lead.s)) lead = q;
    const alive = R.riders.filter((q) => !q.out).length;
    const koSec = d.type === "ko" && alive > 3 && lead ? Math.max(0, Math.ceil(((R.koDone + 1) * T.L - lead.s) / Math.max(30, lead.v))) : -1;
    const rv = d.type === "duel" ? R.riders[1] : null;
    return {
      n: d.n, title: d.title, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: this.goal(),
      place: R.place || R.riders.length, field: alive, dots, lap: R.lapOf(m), laps: d.laps, prog: Math.round(clamp(m.s / total, 0, 1) * 200) / 200,
      kmh: Math.round((m.v * 3.6) / 2) * 2, speedK: Math.round(clamp(m.v / (m.top * 1.5), 0, 1) * 20) / 20,
      energy: Math.round(m.energy * 60) / 60, cells: R.cells, boosting: R.boosting(m), slip: m.slipping, rollReady: m.rollCd <= 0,
      hull: R.hull, maxHull: MAX_HULL,
      score: m.score, target: R.target, clock: d.type === "rush" ? Math.ceil(R.clock * 10) / 10 : -1,
      ko: koSec, koMe: !!last?.me,
      wave: d.type === "melt" ? Math.max(0, Math.round(m.s - R.wave)) : -1,
      boss: R.boss && R.boss.phase !== "away" ? { name: d.bossName, hp: R.boss.hp, max: R.boss.max, vuln: R.boss.phase === "vuln" } : null,
      rival: rv ? { name: rv.name, gap: Math.round(rv.s - m.s) } : null,
      phase: this.phase, auto: this.autoAll, final: R.lapOf(m) === d.laps && d.laps > 1, remix: d.remix,
    };
  }
  /** the autopilot is flying (preview clips): no tips */
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.race.auto = on; this.race.immortal = on; }
  get skinNow() { return this.skin; }
  /** where your ship is on screen (for the UI) */
  get shipPos(): THREE.Vector3 { return this.r.shipPos; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.engine.dispose();
    this.r.dispose();
    const g = window as unknown as { __pulsewing?: PwSession };
    if (g.__pulsewing === this) delete g.__pulsewing;
  }
}
