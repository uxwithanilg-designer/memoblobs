// Codefall Racer — the session: the loop, the stage flow, the cinematic camera and the sound.
// A stage opens on a crane shot high in front of the grid while the road rains down out of the code into place, then
// sweeps past the bikes and settles behind yours for the 3-2-1-GO. During the race the camera rides low behind you and
// widens with speed (wider again in OVERCLOCK), rolls into banked corners, and cuts to cinematic moments: a slow-motion
// side angle when you take the lead, an orbit round a takedown, a drone angle over jumps, a look back at the collapse
// wave, the Sentinel's reveal and its fall, and a photo-finish shot from in front at the line. Win and the camera
// tilts up into the falling code, the screen fills with glyphs and the next stage starts by itself with a "STAGE N
// STARTED" banner — no menus between stages. Lose and the system reboots the same stage after a moment (it eases off
// a little after a few tries). Every sound is panned by where it happens; rival engines move round you in stereo.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import type * as THREE from "three";
import { SKINS, type Skin } from "./bikes";
import { CfCam, type Aim } from "./camera";
import { Rng, clamp, hash } from "./core";
import { CfEngine } from "./engine";
import { CfMusic } from "./music";
import { MAX_HEARTS, Race, type REvent, type Rider } from "./race";
import { CF3D } from "./render3d";
import { TYPE_ICON, TYPE_NAME, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { frameAt, type Frame } from "./track";
import { WORLDS, type Band } from "./worlds";

export const CF_SFX = [
  "tap", "select", "count", "go", "pad", "oc", "oc_ready", "draft", "bit", "scrape", "bump", "takedown", "derez", "respawn",
  "block_warn", "block_land", "smash", "laser", "gate", "tick", "delete_warn", "delete", "overtake", "lose_place", "jump", "land",
  "ring", "wave", "boss_roar", "boss_hit", "boss_down", "boss_shot", "boss_bounce", "finish", "win", "fail", "next", "whoosh",
  "final", "glitch", "near", "tile", "start", "amb_data", "amb_hum", "amb_glitch", "amb_wind",
  "heart", "hurt", "out", "turbo", "mine", "virus",
] as const;
export type CfSfx = (typeof CF_SFX)[number];
export const cfSound = (k: CfSfx) => `a:codefall_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "count" | "fail"; dur: number; id: number }
export type Phase = "title" | "intro" | "count" | "play" | "finish" | "fail" | "dive";
export interface Dot { p: number; col: string; me: boolean }
export interface Hud {
  n: number; title: string; world: string; type: StageType; typeName: string; typeIcon: string; goal: string;
  place: number; field: number; dots: Dot[]; prog: number;
  kmh: number; speedK: number; meter: number; oc: number; ocReady: boolean; drafting: boolean;
  bits: number; target: number; clock: number; del: number; delMe: boolean; wave: number;
  hearts: number; maxHearts: number;
  boss: { name: string; hp: number; max: number; vuln: boolean } | null;
  rival: { name: string; gap: number } | null;
  phase: Phase; auto: boolean; final: boolean; remix: boolean;
}
export interface SessionOpts {
  stage: number; title: boolean; skin: () => Skin; assist: (n: number) => number;
  /** the hearts you carry into a stage, and where to keep them (saved when a stage is cleared or failed) */
  hearts?: () => number;
  onHearts?: (n: number) => void;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, bits: number, takedowns: number, place: number) => void;
  onFail?: (def: StageDef, bits: number, takedowns: number) => void;
  /** screen effects: hurt (red), boost (white edge), glitch (fail), dive (the code fills the screen) */
  onFlash?: (kind: "hurt" | "boost" | "glitch" | "dive") => void;
  onTip?: (key: string) => void;
}
const _f: Frame = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, bank: 0, yaw: 0, W: 6, k: 0 };
const BOSS_BAND: Band = "boss";

export class CfSession {
  private host: HTMLElement;
  readonly r: CF3D;
  readonly cam = new CfCam();
  private music = new CfMusic();
  private engine = new CfEngine();
  race!: Race;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0; private realDt = 0;
  private hudT = 0; private hudKey = "";
  private ro: ResizeObserver;
  private paused = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private bannerT = 0; private bannerDur = 0; private bannerId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false;
  private ambT = 5;
  private keys = 0;
  private count = 0;
  private momentT = 0;
  private jumps = 0; private overtakes = 0; private led = false;
  private draftT = 0; private waveT = 0; private bossIn = false;
  private song = -1;
  private skin!: Skin;
  private looker = { look: (p: THREE.Vector3, yaw: number) => this.cam.update(this.realDt, p, yaw, this.aim()) };

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new CF3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __codefall?: CfSession }).__codefall = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  /** the chase shot: low behind your bike, looking up the road; wider and lower the faster you go */
  aim(): Aim {
    const R = this.race, m = R.me, a = this.r.aspect, portrait = a < 0.85;
    const fast = clamp((m.v - m.top * 0.7) / (m.top * 0.55), 0, 1), oc = m.oc > 0 ? 1 : 0;
    frameAt(R.T, m.s, _f);
    const inTunnel = R.T.tunnels.some((t) => m.s > t.s0 && m.s < t.s1);
    let fov = Math.min(portrait ? 88 : 70, (portrait ? 67 : 45) + fast * (portrait ? 8 : 6) + oc * (portrait ? 10 : 8) + m.draft * 3);
    let dist = (portrait ? 8.0 : 5.2) + fast * (portrait ? 1.0 : 0.6) - oc * 0.6;
    let pitch = (portrait ? 0.33 : 0.26) - fast * 0.04;
    let look = (portrait ? 17 : 12) + fast * 5;
    const lift = portrait ? 1.1 : 1.0;
    let yaw = clamp(-(m.uT - m.u) * 0.018, -0.1, 0.1);
    let roll = _f.bank * 0.55 + m.lean * 0.07;
    if (inTunnel) { dist *= 0.88; pitch *= 0.75; }
    if (this.phase === "title") { yaw = 0.55 + Math.sin(performance.now() / 6000) * 0.65; pitch = 0.2; dist = portrait ? 8 : 7; look = 6; roll = 0; fov = portrait ? 70 : 56; }
    if (m.crash > 0 && this.phase === "play") { pitch = 0.5; dist = 10; look = 6; roll = 0; }
    if (this.phase === "fail") { pitch = 0.62; dist = 13; look = 4; roll = 0; fov = portrait ? 70 : 58; }
    return { yaw, pitch, dist, look, lift, fov, roll };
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
    this.race = new Race(d, { skin: this.skin.col, assist: title || this.autoAll ? 0 : this.o.assist(n), hearts: title || this.autoAll ? 3 : this.o.hearts?.() ?? 3 });
    const R = this.race;
    R.auto = title || this.autoAll; R.immortal = title || this.autoAll;
    this.r.setRace(R, this.skin, !title);
    this.jumps = 0; this.overtakes = 0; this.led = false; this.momentT = 3; this.bossIn = false; this.waveT = 0; this.draftT = 0;
    this.song = -1;
    this.cam.clearShots();
    frameAt(R.T, R.me.s, _f); this.cam.snapHeading(_f.yaw);
    this.keys = 0;
    this.playSong(title ? "title" : "play");
    if (title) { this.phase = "title"; R.active = true; this.cam.cut({ ...this.aim() }); this.setBanner(null); this.barsTo = 0; return; }
    // the crane shot: high in front of the grid as the road rains down, sweeping round to behind your bike
    const chase = this.aim();
    const side = d.n % 2 ? 1 : -1;
    this.cam.cut({ yaw: Math.PI - 0.5 * side, pitch: 0.62, dist: 34, look: 10, lift: 0, fov: 58, roll: 0 });
    this.cam.shot({ yaw: 1.5 * side, pitch: 0.16, dist: 10, look: 4, lift: 1, fov: 54, roll: 0.05 * side }, 1.9, 0.15);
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
    const W = WORLDS[mood === "final" && d.remix ? d.w2 : d.w], rr = new Rng(hash(d.n, k, 0x5017));
    if (mood === "final") { this.music.intensity(1); return; }
    this.music.play({
      seed: hash(d.n, k, 0xc0de), band: mood === "boss" ? BOSS_BAND : W.music.band, root: W.music.root + rr.pick([0, 2, -2, 3, -3, 5]),
      mode: mood === "boss" ? "phr" : W.music.mode, bpm: W.music.bpm + rr.int(-5, 7) + (mood === "boss" ? 10 : 0), mood: mood === "title" ? "title" : mood === "boss" ? "boss" : "play",
    });
    this.music.intensity(mood === "title" ? 0.3 : 0.55);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.boss ? "SENTINEL STAGE" : `STAGE ${n} STARTED`, sub2: this.label(d), sub: goalText(d, this.race.target), color: d.boss ? "#ff4a6a" : WORLDS[d.w].edge, kind: "start", dur: 3.6 });
    this.sfx("next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    const retry = this.o.assist(n) > 0;
    this.setBanner({ title: `STAGE ${n}`, sub2: this.label(d), sub: goalText(d, this.race.target), color: d.boss ? "#ff4a6a" : WORLDS[d.w].edge, kind: "start", dur: 3.6 });
    void retry;
    this.sfx("start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }

  // ---------------------------------------------------------------- input
  /** a horizontal drag (CSS px): moves your bike across the road */
  steer(dx: number) {
    if (this.phase !== "play" && this.phase !== "count") return;
    const R = this.race;
    frameAt(R.T, R.me.s, _f);
    const ref = Math.min(this.host.clientWidth || 400, 520);
    R.me.uT += (dx / ref) * _f.W * 1.45;
  }
  /** arrow keys / A D: -1, 0, 1 */
  key(dir: number) { this.keys = dir; }
  /** the OVERCLOCK button (or swipe up, Space, W) */
  boost(): boolean {
    if (this.phase !== "play") return false;
    const ok = this.race.overclock();
    if (!ok && this.race.me.meter < 1) this.sfx("tap", 0.3);
    return ok;
  }
  pause(on: boolean) { this.paused = on; this.music.pause(on); this.engine.pause(on); if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.paused) dt = 0;
    this.realDt = dt;
    this.update(dt * this.cam.slow, dt);
    if (this.disposed) return;
    this.r.render(this.race, this.cam, dt * this.cam.slow, this.looker.look);
    this.engine.update(this.race, dt, !this.paused && this.phase !== "title" && this.phase !== "dive");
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
          if (c > 0) { this.setBanner({ title: `${c}`, sub: "", color: c === 1 ? "#ffd23a" : "#ffffff", kind: "count", dur: 0.7 }); this.sfx("count", 0.7, undefined, c === 1 ? 1.12 : 1); }
          else { this.setBanner({ title: "GO!", sub: "", color: WORLDS[this.def.w].edge, kind: "count", dur: 0.9 }); this.sfx("go", 0.9); R.active = true; this.phase = "play"; this.phaseT = 0; this.cam.punchIn(0.4); }
        }
        break;
      }
      case "finish":
        if (this.phaseT > 3.5) {
          this.phase = "dive"; this.phaseT = 0; this.barsTo = 0;
          this.sfx("whoosh", 0.7);
          this.o.onFlash?.("dive");
          this.cam.clearShots();
          this.cam.shot({ yaw: 0, pitch: -0.05, dist: 3, look: 6, lift: 70, fov: 100, roll: 0 }, 0.9, 0.2);
        }
        break;
      case "dive": if (this.phaseT > 1.05) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 2.9) {
          this.o.onFail?.(this.def, R.me.bits, R.me.takedowns);
          // a fresh try comes with at least 3 hearts
          this.o.onHearts?.(Math.max(3, R.hearts));
          const n = this.def.n, a = this.o.assist(n);
          this.load(n);
          this.setBanner({ title: "REBOOTED", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The system eased off a little. You've got this!" : goalText(this.def, this.race.target), color: "#7affe0", kind: "start", dur: 3.2 });
          this.sfx("respawn", 0.7);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title" && R.over) { this.load(this.def.n, true); return; }
    // steering by keys
    if (this.keys && this.phase === "play") { frameAt(R.T, R.me.s, _f); R.me.uT += this.keys * _f.W * 1.5 * dt; }
    if (this.phase !== "dive") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) { R.step(1 / 60); this.acc -= 1 / 60; steps++; this.events(); if (this.disposed || this.race !== R) return; }
      if (steps === 4) this.acc = 0;
    }
    if (this.phase === "play") this.watch(realDt);
    // letterbox bars
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // the data world around you
    this.ambT -= realDt;
    if (this.ambT <= 0) {
      this.ambT = 4 + Math.random() * 6;
      const k = (["amb_data", "amb_hum", "amb_glitch", "amb_wind", "amb_data"] as const)[Math.floor(Math.random() * 5)];
      if (this.phase !== "title") audio.play(cfSound(k), { gain: 0.1 + Math.random() * 0.08, pan: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.55), rate: 0.9 + Math.random() * 0.2 });
    }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.1;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  /** things that build up during a race: the wave closing in, drafting, the music's energy */
  private watch(dt: number) {
    const R = this.race, m = R.me, d = this.def;
    if (d.type === "collapse") {
      const gap = m.s - R.wave;
      this.waveT -= dt;
      if (gap < 70 && this.waveT <= 0) {
        this.waveT = 2.2;
        this.sfx("wave", clamp(1.1 - gap / 80, 0.3, 0.9));
        if (gap < 45 && this.moment()) {
          const c = this.aim();
          this.cam.shot({ ...c, yaw: Math.PI - 0.35, pitch: 0.24, dist: 8, look: -14, lift: 2, fov: 70 }, 0.45, 0.8);
          this.cam.shot(c, 0.5, 0);
        }
      }
    }
    if (this.draftT > 0) this.draftT -= dt;
    const fast = m.oc > 0 ? 1 : 0.55 + clamp(m.draft, 0, 1) * 0.2 + (R.place === 1 ? 0.1 : 0);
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
  private bikeAt(rd: Rider, up = 2.4) { return this.r.at(rd.s, rd.u, rd.h + up); }
  private onEvent(e: REvent, R: Race) {
    const r = this.r, cam = this.cam, title = this.phase === "title", m = R.me, W = WORLDS[this.def.w2];
    switch (e.t) {
      case "pad":
        if (e.r.me) { this.sfx("pad", 0.6); r.text(this.bikeAt(m), "BOOST!", W.accent); if (!title) { cam.kick(0.14); cam.punchIn(0.3); this.o.onFlash?.("boost"); } }
        else this.sfx("pad", 0.35, e.r.u, e.r.s);
        break;
      case "bit": {
        const gold = !!e.o.a;
        this.sfx("bit", gold ? 0.5 : 0.3, e.o.u, undefined, 1 + Math.min(0.8, e.chain * 0.035));
        r.burst(r.at(e.o.s, e.o.u, 0.9), gold ? "#ffd23a" : W.accent, 4, 3, 0.1, 4);
        if (e.chain > 0 && e.chain % 10 === 0) r.text(this.bikeAt(m), `${e.chain} CHAIN`, gold ? "#ffd23a" : W.accent);
        break;
      }
      case "draft":
        if (e.on && this.draftT <= 0 && !title) { this.draftT = 5; this.sfx("draft", 0.5); r.text(this.bikeAt(m), "DRAFTING", "#bfefff"); this.o.onTip?.("draft"); }
        break;
      case "ocReady": if (!title) { this.sfx("oc_ready", 0.7); r.text(this.bikeAt(m), "OVERCLOCK READY!", "#ffffff"); this.o.onTip?.("oc"); } break;
      case "oc":
        if (e.r.me) {
          this.sfx("oc", 0.85);
          r.burst(r.bikePos, m.col, 26, 8, 0.18, 3); r.burst(r.bikePos, "#ffffff", 12, 6, 0.12, 2);
          r.text(this.bikeAt(m), "OVERCLOCK!", "#ffffff", true);
          if (!title) { cam.punchIn(0.85); cam.kick(0.3); if (!cam.busy) cam.slowMo(0.55, 0.22); this.o.onFlash?.("boost"); this.buzz(40); }
        } else this.sfx("oc", 0.35, e.r.u, e.r.s);
        break;
      case "scrape":
        this.sfx("scrape", 0.45, m.u + e.side * 3);
        r.burst(r.at(m.s, m.u + e.side * 0.5, 0.3), "#ffe0a0", 6, 4, 0.06, 7);
        if (!title) cam.kick(0.12);
        break;
      case "bump":
        this.sfx("bump", 0.6, (e.a.me ? e.b : e.a).u);
        r.burst(r.at(m.s, (e.a.u + e.b.u) / 2, 0.8), "#ffffff", 8, 4, 0.08, 6);
        if (!title) { cam.kick(0.22); this.buzz(25); }
        break;
      case "takedown":
        r.derez(e.v);
        if (e.by.me) {
          this.sfx("takedown", 0.9, e.v.u);
          r.text(this.bikeAt(m, 3), "TAKEDOWN!", "#ffd23a", true);
          if (this.moment()) { const c = this.aim(); cam.shot({ ...c, yaw: 2.3 * (e.v.u > m.u ? 1 : -1), pitch: 0.2, dist: 7, look: 2, lift: 1, fov: 60, roll: 0 }, 0.35, 0.7); cam.shot(c, 0.45, 0); cam.slowMo(0.33, 1.0); }
          else cam.kick(0.3);
        } else if (!e.v.me) this.sfx("derez", 0.4, e.v.u, e.v.s);
        break;
      case "crash":
        r.derez(e.r);
        if (e.r.me) {
          if (title) break;
          this.sfx("derez", 0.85); cam.kick(0.6); this.buzz(120);
          if (e.why === "Data mine!") this.sfx("mine", 0.8); else if (e.why === "Virus hit!") this.sfx("virus", 0.75);
          this.o.onFlash?.("hurt");
          r.text(this.r.at(m.s, m.u, m.h + 2.6), e.why.toUpperCase(), "#ff4a6a", true, false);
          cam.slowMo(0.45, 0.4);
        } else this.sfx("derez", 0.4, e.r.u, e.r.s);
        break;
      case "reroute": if (!title) { this.sfx("glitch", 0.6); r.text(this.bikeAt(e.r), "REROUTED", "#ff2e5a", false, false); } break;
      case "hurt":
        if (title) break;
        this.sfx(e.left > 0 ? "hurt" : "out", 0.8);
        if (e.left > 0) this.o.onTip?.("hurt");
        if (e.left === 1) this.r.text(this.r.at(m.s, m.u, m.h + 4.4), "LAST HEART!", "#ff4f8b", true, false);
        break;
      case "heart":
        this.sfx("heart", 0.8);
        r.burst(r.at(e.o.s, e.o.u, 1.2), "#ff4f8b", 18, 6, 0.14, 4); r.burst(r.at(e.o.s, e.o.u, 1.2), "#ffffff", 8, 4, 0.1, 3);
        r.text(this.bikeAt(m), e.full ? "HEARTS FULL · +OVERCLOCK" : "+1 HEART", "#ff7aa8", true);
        if (!title) this.buzz(30);
        break;
      case "incoming":
        // a rival in OVERCLOCK is coming through your lane from behind: steer out of the way
        if (title) break;
        this.sfx("delete_warn", 0.7, m.u + e.side * 3, undefined, 1.25);
        r.text(this.bikeAt(m, 3.4), `⚠ ${e.r.name} ${e.side < 0 ? "◀" : "▶"} MOVE!`, "#ff5a6a", true, true, "incoming");
        this.buzz(20);
        break;
      case "turbo":
        if (e.r.me) {
          this.sfx("turbo", 0.85);
          r.burst(r.bikePos, "#ffe14a", 20, 7, 0.14, 3);
          r.text(this.bikeAt(m), "TURBO!", "#ffe14a", true);
          this.o.onTip?.("turbo");
          if (!title) { cam.kick(0.2); cam.punchIn(0.6); this.o.onFlash?.("boost"); this.buzz(30); }
        } else this.sfx("turbo", 0.35, e.r.u, e.r.s);
        break;
      case "respawn": if (e.r.me && !title) { this.sfx("respawn", 0.55); r.burst(r.bikePos, "#ffffff", 14, 4, 0.1, 2); } break;
      case "blockFall": if (Math.abs(e.o.s - m.s) < 160) this.sfx("block_warn", 0.45, e.o.u, e.o.s); break;
      case "blockLand": {
        const near = Math.abs(e.o.s - m.s) < 40;
        if (Math.abs(e.o.s - m.s) < 160) this.sfx("block_land", near ? 0.75 : 0.4, e.o.u, e.o.s);
        r.burst(r.at(e.o.s, e.o.u, 0.4), "#ff4a6a", 14, 6, 0.16, 9);
        if (near && !title) cam.kick(0.3);
        break;
      }
      case "smash":
        this.sfx("smash", e.r.me ? 0.8 : 0.4, e.o.u, e.o.s);
        r.burst(r.at(e.o.s, e.o.u, 1), W.code, 22, 8, 0.2, 9);
        if (e.r.me) { r.text(this.bikeAt(m), "SMASH!", W.code, true); if (!title) cam.kick(0.25); }
        break;
      case "tile": if (Math.abs(e.s - m.s) < 90) this.sfx("tile", 0.25, e.u, e.s); break;
      case "jump":
        if (!e.r.me) break;
        this.sfx("jump", 0.55); this.jumps++;
        if (this.jumps % 2 === 1 && this.moment()) { const c = this.aim(); cam.shot({ ...c, yaw: 1.35 * (this.jumps % 4 === 1 ? 1 : -1), pitch: 0.1, dist: 9, look: 3, lift: 0.8, fov: 64, roll: 0 }, 0.3, 0.55); cam.shot(c, 0.45, 0); cam.slowMo(0.55, 0.7); }
        break;
      case "land": if (e.r.me) { this.sfx("land", e.hard ? 0.7 : 0.4); if (e.hard && !title) cam.kick(0.25); r.burst(r.at(m.s, m.u, 0.1), "#ffffff", e.hard ? 10 : 4, 3, 0.08, 6); } break;
      case "ring": this.sfx("ring", 0.3, undefined, undefined, 0.92 + Math.random() * 0.16); break;
      case "near": this.sfx("near", 0.45, e.o.u); if (!title) r.text(this.bikeAt(m), "CLOSE!", "#bfefff"); break;
      case "gate":
        this.sfx("gate", 0.75);
        r.text(this.bikeAt(m, 3), `+${e.add.toFixed(1)}s`, "#7affff", true);
        r.burst(r.bikePos, "#7affff", 16, 6, 0.12, 3);
        break;
      case "deleteWarn": {
        let last: Rider | null = null;
        for (const q of R.riders) if (!q.out && !q.done && (!last || q.s < last.s)) last = q;
        this.sfx("delete_warn", last?.me ? 0.8 : 0.45, undefined, undefined, e.sec === 1 ? 1.2 : 1);
        if (last?.me && !title) { this.o.onFlash?.("hurt"); r.text(this.bikeAt(m), `LAST! ${e.sec}`, "#ff4a6a", true); }
        break;
      }
      case "delete":
        r.derez(e.r);
        this.sfx("delete", e.r.me ? 0.9 : 0.6, e.r.u, e.r.s);
        if (!e.r.me && !title && this.def.type === "delete") r.text(this.bikeAt(m, 3.2), `${e.r.name} DELETED`, "#ff6a7a");
        break;
      case "place":
        if (title) break;
        if (e.to < e.from) {
          this.overtakes++;
          this.sfx("overtake", 0.55, undefined, undefined, 1 + (8 - e.to) * 0.03);
          r.text(this.bikeAt(m), e.to === 1 ? "P1!" : `P${e.to}`, e.to === 1 ? "#ffd23a" : "#ffffff", e.to === 1, true, "place");
          if (e.to === 1 && !this.led && this.moment()) {
            this.led = true;
            const c = this.aim();
            cam.shot({ ...c, yaw: 1.9, pitch: 0.06, dist: 5.5, look: 0, lift: 0.9, fov: 58, roll: 0 }, 0.3, 0.7);
            cam.shot(c, 0.5, 0);
            cam.slowMo(0.4, 0.9);
          }
        } else this.sfx("lose_place", 0.3);
        break;
      case "finish": if (!e.r.me && Math.abs(e.r.s - m.s) < 120) this.sfx("finish", 0.3, e.r.u); break;
      case "final":
        if (title) break;
        this.sfx("final", 0.7);
        this.setBanner({ title: "FINAL STRETCH", sub: this.finalLine(), color: "#ffd23a", kind: "info", dur: 2.2 });
        this.playSong("final");
        break;
      case "boss": this.onBoss(e.what, R); break;
      case "fail":
        if (title) break;
        this.phase = "fail"; this.phaseT = 0; this.barsTo = 0.6;
        this.sfx("fail", 0.85); this.sfx("glitch", 0.6); cam.kick(0.4); this.music.duck(2.6); this.buzz(200);
        this.o.onFlash?.("glitch");
        cam.slowMo(0.3, 1.4);
        this.setBanner({ title: "SYSTEM FAILURE", sub: e.why, sub2: `Rebooting stage ${this.def.n}…`, color: "#ff4a6a", kind: "fail", dur: 2.8 });
        break;
      case "win": if (!title) this.clearStage(); break;
      default: break;
    }
  }
  private finalLine() {
    const R = this.race, d = this.def;
    switch (d.type) {
      case "sprint": return R.place <= d.goal ? `You're P${R.place}. Hold it!` : `You're P${R.place}. Top ${d.goal} needed!`;
      case "heist": return `${R.me.bits}/${R.target} shards`;
      case "pursuit": return "Catch them before the exit!";
      case "duel": return R.place === 1 ? "You lead. Bring it home!" : "Pass them now!";
      case "boss": return R.boss && R.boss.hp > 0 ? "Hit the core before it escapes!" : "Bring it home!";
      default: return "Give it everything!";
    }
  }
  private onBoss(what: "arrive" | "attack" | "vuln" | "hit" | "down" | "bounce" | "drop" | "laser", R: Race) {
    const r = this.r, cam = this.cam, title = this.phase === "title", d = this.def, bo = R.boss!;
    const bossPos = () => r.at(bo.s, bo.u, bo.h + 3);
    switch (what) {
      case "arrive":
        this.bossIn = true;
        this.sfx("boss_roar", 0.9);
        if (title) break;
        this.playSong("boss");
        this.setBanner({ title: "SENTINEL INCOMING", sub2: d.bossName, sub: "Dodge its attacks. When the core glows, OVERCLOCK into it!", color: "#ff4a6a", kind: "info", dur: 3 });
        if (!cam.busy) { const c = this.aim(); cam.shot({ ...c, yaw: 0.12, pitch: 0.12, dist: 7.5, look: 44, lift: 5, fov: 48, roll: 0 }, 0.7, 1.4); cam.shot(c, 0.6, 0); cam.slowMo(0.5, 1.6); }
        this.o.onTip?.("boss");
        break;
      case "attack": break;
      case "drop": this.sfx("boss_shot", 0.55, bo.u); break;
      case "laser": this.sfx("laser", 0.6, bo.u); break;
      case "vuln":
        this.sfx("oc_ready", 0.8);
        if (!title) this.setBanner({ title: "CORE EXPOSED!", sub: R.me.meter >= 1 ? "OVERCLOCK now and ram it!" : "Hit the boost pads, then OVERCLOCK into it!", color: "#ffd23a", kind: "info", dur: 2.2 });
        break;
      case "hit":
        this.sfx("boss_hit", 0.9, bo.u);
        r.burst(bossPos(), "#ffd23a", 30, 10, 0.25, 6); r.burst(bossPos(), "#ffffff", 16, 8, 0.18, 4);
        if (title) break;
        r.text(this.bikeAt(R.me, 3), bo.hp > 0 ? `CORE HIT! ${bo.hp} LEFT` : "CORE DESTROYED!", "#ffd23a", true);
        cam.punchIn(0.8); cam.kick(0.5); if (!cam.busy) cam.slowMo(0.4, 0.6); this.buzz(80);
        break;
      case "bounce": this.sfx("boss_bounce", 0.7, bo.u); if (!title) r.text(this.bikeAt(R.me), "NEED OVERCLOCK!", "#ff6a7a"); break;
      case "down":
        this.bossIn = false;
        this.sfx("boss_down", 1);
        r.burst(bossPos(), "#ff4a6a", 40, 12, 0.3, 6);
        if (title) break;
        this.setBanner({ title: "SENTINEL DOWN!", sub: `${d.bossName} is offline`, color: "#ffd23a", kind: "info", dur: 2.4 });
        this.cam.clearShots();
        { const c = this.aim(); cam.shot({ ...c, yaw: 0.6, pitch: 0.12, dist: 8, look: 30, lift: 4, fov: 56, roll: 0 }, 0.5, 1.1); cam.shot(c, 0.6, 0); cam.slowMo(0.35, 1.5); }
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
    // the photo finish: swing round to the front of the bike in slow motion, then pull up and away
    this.cam.shot({ ...c, yaw: Math.PI - 0.45 * side, pitch: 0.08, dist: 6.5, look: 0, lift: 0.9, fov: 52, roll: 0 }, 0.55, 1.1);
    this.cam.shot({ ...c, yaw: Math.PI + 0.9 * side, pitch: 0.42, dist: 14, look: 0, lift: 1, fov: 56, roll: 0 }, 1.6, 0.6);
    this.cam.slowMo(0.3, 1.6);
    this.music.duck(3);
    this.sfx("win", 1);
    const bits = m.bits + 10 + Math.round(Math.min(1.3, d.d) * 20) + (R.place === 1 ? 15 : 0) + m.takedowns * 5 + (d.boss ? 40 : 0);
    const time = `${Math.floor(R.time / 60)}:${String(Math.floor(R.time % 60)).padStart(2, "0")}`;
    const pl = d.type === "heist" ? `${m.bits}/${R.target} shards` : d.type === "pursuit" ? "Rogue caught" : d.type === "boss" ? "Sentinel down" : d.type === "gates" ? `${R.clock.toFixed(1)}s left` : `P${R.place}`;
    this.setBanner({ title: "STAGE CLEAR!", sub2: `${pl} · ${time}`, sub: `+${bits} bits${m.takedowns ? ` · ${m.takedowns} takedown${m.takedowns > 1 ? "s" : ""}` : ""}`, color: "#ffd23a", kind: "clear", dur: 3.4 });
    for (let i = 0; i < 5; i++) window.setTimeout(() => { if (!this.disposed && this.phase === "finish") this.r.burst(this.r.at(m.s + 6, (Math.random() - 0.5) * 8, 4), [WORLDS[d.w].edge, "#ffd23a", m.col, "#ffffff", WORLDS[d.w].code2][i], 30, 9, 0.16, 7); }, i * 260);
    this.o.onClear?.(d, bits, m.takedowns, R.place);
    this.o.onHearts?.(R.hearts);
  }

  private sfx(k: CfSfx, gain: number, u?: number, s?: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < (k === "bit" ? 40 : 60)) return;
    this.sndT[k] = now;
    const m = this.race.me;
    const pan = u === undefined ? 0 : clamp((u - m.u) / 6, -1, 1) * 0.85;
    const far = s === undefined ? 1 : clamp(1 - Math.abs(s - m.s) / 180, 0.15, 1);
    audio.play(cfSound(k), { gain: gain * far, pan, rate, duck: k === "win" || k === "fail" || k === "boss_down" });
  }

  hud(): Hud {
    const R = this.race, d = this.def, m = R.me, T = R.T;
    const dots: Dot[] = R.riders.filter((q) => !q.out).map((q) => ({ p: Math.round(clamp(q.s / T.finish, 0, 1) * 200) / 200, col: q.col, me: q.me }));
    let last: Rider | null = null;
    for (const q of R.riders) if (!q.out && !q.done && (!last || q.s < last.s)) last = q;
    const rv = d.type === "duel" || d.type === "pursuit" ? R.riders[1] : null;
    return {
      n: d.n, title: d.title, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: goalText(d, R.target),
      place: R.place || R.riders.length, field: R.riders.filter((q) => !q.out).length, dots, prog: Math.round(clamp(m.s / T.finish, 0, 1) * 200) / 200,
      kmh: Math.round((m.v * 3.6) / 2) * 2, speedK: Math.round(clamp(m.v / (m.top * 1.5), 0, 1) * 20) / 20,
      hearts: R.hearts, maxHearts: MAX_HEARTS,
      meter: Math.round(m.meter * 40) / 40, oc: Math.round(clamp(m.oc / 3, 0, 1) * 20) / 20, ocReady: m.meter >= 1 && m.oc <= 0, drafting: m.drafting,
      bits: m.bits, target: R.target, clock: d.type === "gates" ? Math.ceil(R.clock * 10) / 10 : -1,
      del: d.type === "delete" && R.riders.filter((q) => !q.out).length > 3 ? Math.max(0, Math.ceil(R.delNext - R.time)) : -1, delMe: !!last?.me,
      wave: d.type === "collapse" ? Math.max(0, Math.round(m.s - R.wave)) : -1,
      boss: R.boss && R.boss.phase !== "away" ? { name: d.bossName, hp: R.boss.hp, max: R.boss.max, vuln: R.boss.phase === "vuln" } : null,
      rival: rv ? { name: rv.name, gap: Math.round(rv.s - m.s) } : null,
      phase: this.phase, auto: this.autoAll, final: m.s > T.finish - 480, remix: d.remix,
    };
  }
  /** the autopilot is driving (preview clips): no tips */
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.race.auto = on; this.race.immortal = on; }
  /** skins can change in the garage between races */
  get skinNow() { return this.skin; }
  static skins() { return SKINS; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.engine.dispose();
    this.r.dispose();
    const g = window as unknown as { __codefall?: CfSession };
    if (g.__codefall === this) delete g.__codefall;
  }
}
