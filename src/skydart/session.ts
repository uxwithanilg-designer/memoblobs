// Skydart — the session: the loop, the stage flow, the cinematic camera and the sound.
// A stage opens on a crane shot high over the course that sweeps back and down to a low angle beside your plane, then
// settles in behind it for the 3-2-1-FLY. In flight the camera rides just behind and above your plane and swings after
// it a little late, so turns, dives and climbs read clearly; it widens as you speed up and punches in on every ring.
// It cuts to cinematic moments: a slow-motion side angle on a near miss, a look back at the storm closing in, the
// Origami Dragon's reveal (a low angle in front of it as it roars) and its fall, and a slow orbit through the finish.
// Clear a stage and the camera rises into the clouds, and the next stage starts by itself with a "STAGE N STARTED"
// banner — no menus between stages. Crumple your last heart (or run out of time, or get caught by the storm) and the
// same stage restarts after a moment; it eases off a little after a few tries. Every sound is panned by where it
// happens round the camera, and rival planes whoosh past you in stereo.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import * as THREE from "three";
import { SdCam, type Aim } from "./camera";
import { Rng, clamp, hash } from "./core";
import { type Ev, Flight, type Plane } from "./flight";
import { SdEngine } from "./engine";
import { SdMusic } from "./music";
import { PLANES } from "./planes";
import { SD3D } from "./render3d";
import { TYPE_ICON, TYPE_NAME, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { WORLDS, type Band } from "./worlds";

export const SD_SFX = [
  "tap", "select", "buy", "count", "go", "start", "next", "whoosh", "climb",
  "glint", "clock", "gust", "heart", "ring", "ring_miss", "streak", "gate", "gate_miss", "near",
  "boost", "wind_in", "draft", "stall", "scrape", "bounce", "crash", "crumple",
  "rock_fall", "rock", "geyser", "lava", "spores", "bolt_warn", "bolt", "birds",
  "storm", "storm_near", "dragon_roar", "fire", "rune", "rune_hit", "rune_miss", "dragon_down",
  "place_up", "place_down", "low_time", "low_heart", "finish", "win", "fail",
  "amb_wind", "amb_birds", "amb_water", "thunder",
] as const;
export type SdSfx = (typeof SD_SFX)[number];
export const sdSound = (k: SdSfx) => `a:skydart_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "count" | "fail"; dur: number; id: number }
export interface Pop { text: string; color: string; big: boolean; id: number }
export type Phase = "title" | "intro" | "count" | "play" | "finish" | "fail" | "climb";
export interface Hud {
  n: number; title: string; world: string; type: StageType; typeName: string; typeIcon: string; goal: string; remix: boolean;
  hearts: number; kmh: number; gust: number; boosting: boolean; inWind: boolean; stalled: boolean;
  clock: number; clockLow: boolean;
  rings: { got: number; goal: number; total: number; missed: number } | null;
  glints: number; glintGoal: number;
  place: number; field: number;
  boss: { name: string; hp: number; max: number } | null;
  storm: number;
  prog: number;
  phase: Phase; auto: boolean;
}
export interface SessionOpts {
  stage: number; title: boolean; plane: () => number; assist: (n: number) => number;
  paint?: () => [string, string, string] | null;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onPop?: (p: Pop) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, glints: number, rings: number) => void;
  onFail?: (def: StageDef, glints: number) => void;
  /** screen effects: hurt (red), boost (white edge), ring (gold), fail (dark), climb (the clouds fill the screen) */
  onFlash?: (kind: "hurt" | "boost" | "ring" | "fail" | "climb" | "lightning") => void;
  onTip?: (key: string) => void;
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3();

export class SdSession {
  private host: HTMLElement;
  readonly r: SD3D;
  readonly cam = new SdCam();
  private music = new SdMusic();
  private engine = new SdEngine();
  f!: Flight;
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
  private ambT = 4; private boltT = 9; private lowT = 0;
  private count = 0;
  private momentT = 0;
  private song = -1;
  private focusT = 0;
  private streak = 0; private combo = 0; private comboT = 0;
  private burstOn = new Map<number, boolean>();
  private heard = new Set<number>();
  private finalPush = false;
  // input: a drag moves the spot your plane flies to (it follows your thumb), keys slide it; the boost
  private touching = false; private keyX = 0; private keyY = 0;
  private boostHeld = false; private keyBoost = false;
  private firstIn = true; private dragged = 0;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new SD3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __skydart?: SdSession }).__skydart = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  /** the chase shot: just behind and above your plane, wider and further back as it speeds up */
  aim(): Aim {
    const f = this.f, me = f.me, portrait = this.r.aspect < 0.85;
    const fast = clamp((me.v / f.vc - 0.8) / 0.8, 0, 1), boost = me.boosting ? 1 : 0;
    let fov = (portrait ? 74 : 60) + fast * 6 + boost * 6;
    let dist = (portrait ? 5.6 : 4.8) + fast * 1.1 + boost * 0.8;
    let pitch = (portrait ? 0.2 : 0.16) - fast * 0.03;
    let look = 9 + fast * 4;
    let lift = portrait ? 0.9 : 0.6;
    let yaw = clamp(-me.dl * 0.35, -0.25, 0.25);
    if (this.def.type === "boss" && f.dragon && !f.dragon.down) { dist += 0.6; pitch += 0.02; look += 2; }
    if (this.phase === "title") { yaw = 0.55 + Math.sin(performance.now() / 6000) * 0.85; pitch = 0.22; dist = portrait ? 7.5 : 6.5; look = 1; lift = 0.3; fov = portrait ? 70 : 56; }
    if (this.phase === "fail") { yaw = 0.9; pitch = 0.45; dist = 9; look = 0; lift = 0; fov = portrait ? 70 : 58; }
    return { yaw, pitch, dist, look, lift, fov, roll: 0, upK: 0 };
  }
  /** a cinematic moment, unless one played recently or the camera is busy */
  private moment(gap = 7): boolean {
    if (this.phase !== "play" || this.cam.busy || this.momentT > 0 || this.autoAll) return false;
    this.momentT = gap;
    return true;
  }
  private watchDragon(sec: number) { this.r.focus = sec > 0 ? "dragon" : "me"; this.focusT = sec; }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    this.f = new Flight(d, { plane: this.o.plane(), assist: free ? 0 : this.o.assist(n) });
    const f = this.f;
    f.auto = free; f.immortal = free; f.autoSkill = title ? 0.85 : 1;
    this.r.setFlight(f, title ? null : this.o.paint?.() ?? null);
    this.momentT = 3; this.streak = 0; this.combo = 0; this.finalPush = false;
    this.burstOn.clear(); this.heard.clear();
    this.song = -1;
    this.watchDragon(0);
    this.cam.clearShots(); this.cam.snap();
    this.touching = false; this.boostHeld = false; f.aimU = f.me.u; f.aimH = f.me.h;
    this.playSong(title ? "title" : d.type === "boss" ? "boss" : "play");
    if (title) { this.phase = "title"; f.active = true; this.cam.cut({ ...this.aim() }); this.setBanner(null); this.barsTo = 0; return; }
    // the crane shot: high in front of your plane, sweeping back and down to a low angle at its side, then in behind
    const chase = this.aim();
    const side = d.n % 2 ? 1 : -1;
    this.cam.cut({ yaw: Math.PI - 0.5 * side, pitch: 0.75, dist: 46, look: 0, lift: 0, fov: 60, roll: 0, upK: 0 });
    this.cam.shot({ yaw: Math.PI * 0.55 * side, pitch: 0.35, dist: 16, look: 0, lift: 0, fov: 58, roll: 0, upK: 0 }, 1.6, 0);
    this.cam.shot({ yaw: 1.4 * side, pitch: 0.04, dist: 3.6, look: 2, lift: 0.2, fov: 56, roll: 0.05 * side, upK: 0 }, 1.0, 0.3);
    this.cam.shot({ ...chase, pitch: chase.pitch - 0.05, dist: chase.dist * 0.8 }, 0.8, 0);
    if (d.type === "boss" && f.dragon) {
      // the dragon's reveal: a low angle in front of it as it roars
      const fl = f;
      window.setTimeout(() => {
        if (this.disposed || this.f !== fl || this.phase !== "intro") return;
        this.watchDragon(2.6);
        this.cam.clearShots();
        this.cam.cut({ yaw: Math.PI + 0.4 * side, pitch: 0.06, dist: 16, look: 0, lift: 1, fov: 52, roll: 0, upK: 0 });
        this.cam.shot({ yaw: Math.PI + 0.75 * side, pitch: 0.14, dist: 20, look: 0, lift: 1, fov: 54, roll: 0, upK: 0 }, 2.4, 0.1);
        this.sfx("dragon_roar", 1); this.cam.kick(0.3);
        window.setTimeout(() => {
          if (this.disposed || this.f !== fl || this.phase !== "intro") return;
          this.watchDragon(0);
          this.cam.clearShots();
          this.cam.cut({ ...this.aim(), pitch: 0.45, dist: 14 });
          this.cam.shot({ ...this.aim(), dist: this.aim().dist * 0.85 }, 0.9, 0);
        }, 2600);
      }, 1700);
    }
    f.active = false;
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
    // a remix stage takes its land's band half the time
    const band: Band = mood === "boss" ? "boss" : d.remix && rr.chance(0.5) ? WORLDS[d.w2].band : W.band;
    this.music.play({
      seed: hash(d.n, k, 0xc0de), band, root: W.root + rr.pick([0, 2, -2, 3, -3, 5]),
      mode: mood === "boss" ? "phr" : W.mode, bpm: W.bpm + rr.int(-6, 8) + (mood === "boss" ? 6 : 0), mood: mood === "title" ? "title" : mood === "boss" ? "boss" : "play",
    });
    this.music.intensity(mood === "title" ? 0.3 : 0.55);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private color(d: StageDef) { return d.type === "boss" ? d.bossCol[0] : WORLDS[d.w].glint; }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? "DRAGON STAGE" : `STAGE ${n} STARTED`, sub2: d.type === "boss" ? `${d.bossName} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 3.8 });
    this.sfx("next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? "ORIGAMI DRAGON" : `STAGE ${n}`, sub2: d.type === "boss" ? `${d.bossName} · ${worldLabel(d)}` : this.label(d), sub: goalText(d), color: this.color(d), kind: "start", dur: 3.8 });
    this.sfx("start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }
  private pop(text: string, color = "#ffffff", big = false) {
    if (this.phase === "title" || this.autoAll && !big) return;
    this.o.onPop?.({ text, color, big, id: ++this.popId });
  }

  // ---------------------------------------------------------------- input
  /** a finger (or the mouse) goes down: from now on it steers */
  touch() { this.touching = true; }
  /** the finger moved by (dx, dy) screen pixels since the last move: the plane's spot moves with it (right and up) */
  drag(dx: number, dy: number) {
    if (!this.touching || this.phase !== "play" || this.f.auto) return;
    const f = this.f;
    // about 24 m of sky across a phone's width: a short swipe crosses the course
    const k = clamp(24 / Math.max(320, Math.min(window.innerWidth, 900)), 0.026, 0.075);
    f.aimU += dx * k; f.aimH -= dy * k * 0.85;
    this.dragged += Math.hypot(dx, dy);
    if (this.firstIn && this.dragged > 40) { this.firstIn = false; this.o.onTip?.("stick"); }
  }
  release() { this.touching = false; }
  /** the old stick (-1..1): kept for tools; it nudges the spot the way a drag would */
  stick(x: number, y: number) { this.touching = true; this.f.aimU = this.f.me.u + clamp(x, -1, 1) * 5; this.f.aimH = this.f.me.h + clamp(y, -1, 1) * 4; }
  /** keys: x -1/0/1, y -1/0/1 (up = climb) */
  keys(x: number, y: number) { this.keyX = x; this.keyY = y; }
  /** hold the BOOST button / Shift / Space */
  boost(on: boolean) { this.boostHeld = on; if (on && this.phase === "play" && this.f.me.gust < 0.03) this.sfx("tap", 0.3); }
  keyBoostOn(on: boolean) { this.keyBoost = on; }
  pause(on: boolean) { this.paused = on; this.music.pause(on); this.engine.pause(on); if (!on) this.last = performance.now(); }

  private controls(dt: number) {
    const f = this.f, me = f.me;
    if (f.auto) return;
    if (this.phase !== "play") { me.inX = 0; me.inY = 0; me.boostOn = false; f.steering = false; return; }
    const keyed = this.keyX !== 0 || this.keyY !== 0;
    // keys slide the spot at a steady rate
    if (keyed) { f.aimU = clamp(f.aimU, me.u - 6, me.u + 6) + this.keyX * 11 * dt; f.aimH = clamp(f.aimH, me.h - 5, me.h + 5) + this.keyY * 8 * dt; }
    f.steering = this.touching || keyed;
    me.boostOn = this.boostHeld || this.keyBoost;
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
    this.r.render(this.f, this.cam, dt * this.cam.slow, this.aim());
    this.engine.update(this.f, this.r.camera, dt, !this.paused && this.phase !== "title" && this.phase !== "climb", (p) => this.r.planePos(p, _q));
  };

  private update(dt: number, realDt: number) {
    const f = this.f;
    this.phaseT += realDt;
    if (this.momentT > 0) this.momentT -= realDt;
    if (this.comboT > 0) { this.comboT -= realDt; if (this.comboT <= 0) this.combo = 0; }
    if (this.focusT > 0) { this.focusT -= realDt; if (this.focusT <= 0) this.r.focus = "me"; }
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy && this.phaseT > 1) { this.phase = "count"; this.phaseT = 0; this.count = 4; this.barsTo = 0; }
        break;
      case "count": {
        const c = 3 - Math.floor(this.phaseT / 0.7);
        if (c !== this.count) {
          this.count = c;
          if (c > 0) { this.setBanner({ title: `${c}`, sub: "", color: c === 1 ? "#ffd23a" : "#ffffff", kind: "count", dur: 0.68 }); this.sfx("count", 0.7, c === 1 ? 1.12 : 1); }
          else {
            this.setBanner({ title: "FLY!", sub: "", color: this.color(this.def), kind: "count", dur: 0.9 });
            this.sfx("go", 0.9);
            f.active = true; this.phase = "play"; this.phaseT = 0; this.cam.punchIn(0.4);
            if (this.def.type === "storm") this.sfx("storm", 0.6);
          }
        }
        break;
      }
      case "finish":
        if (this.phaseT > 3.4) {
          // the climb into the clouds between stages
          this.phase = "climb"; this.phaseT = 0; this.barsTo = 0;
          this.sfx("climb", 0.8);
          this.o.onFlash?.("climb");
          this.cam.clearShots();
          this.cam.shot({ yaw: 0.2, pitch: 1.25, dist: 34, look: 0, lift: 0, fov: 82, roll: 0, upK: 0 }, 1.0, 0.2);
        }
        break;
      case "climb": if (this.phaseT > 1.15) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 3.1) {
          this.o.onFail?.(this.def, f.glints);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The course opened up a little. You've got this!" : goalText(this.def), color: "#ffb02e", kind: "start", dur: 3.4 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title" && (f.over || f.me.s > f.c.finish - 5)) { this.load(this.def.n + 1, true); return; }
    this.controls(dt);
    if (this.phase !== "climb") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) {
        if (f.over || (this.phase !== "play" && this.phase !== "title")) f.coast(1 / 60); else f.step(1 / 60);
        this.acc -= 1 / 60; steps++;
        this.events();
        if (this.disposed || this.f !== f) return;
        if (this.phase === "play" && f.over) { if (f.over === "win") this.clearStage(); else this.failStage(); break; }
      }
      if (steps === 4) this.acc = 0;
    }
    if (this.phase === "play") this.watch(realDt);
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // the world around you: wind, birdsong, waves; lightning in the stormy worlds
    const W = WORLDS[this.def.w], W2 = WORLDS[this.def.w2];
    this.ambT -= realDt;
    if (this.ambT <= 0) {
      this.ambT = 5 + Math.random() * 6;
      if (this.phase !== "title") {
        const k: SdSfx = W2.water && Math.random() < 0.5 ? "amb_water" : W.light === "day" && Math.random() < 0.4 ? "amb_birds" : "amb_wind";
        audio.play(sdSound(k), { gain: 0.07 + Math.random() * 0.06, pan: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.55), rate: 0.9 + Math.random() * 0.2 });
      }
    }
    if ((W.light === "storm" || W.weather === "rain") && this.phase === "play") {
      this.boltT -= realDt;
      if (this.boltT <= 0) {
        this.boltT = 8 + Math.random() * 10;
        this.r.flashSky(); this.o.onFlash?.("lightning");
        window.setTimeout(() => { if (!this.disposed) audio.play(sdSound("thunder"), { gain: 0.3, pan: Math.random() * 1.6 - 0.8 }); }, 300 + Math.random() * 700);
      }
    }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.1;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  /** what builds up during a flight: the hazards' sounds, a low-heart heartbeat, the music's energy */
  private watch(dt: number) {
    const f = this.f, me = f.me, d = this.def, t = f.time;
    // geysers, lava jets and spore clouds bursting near you; flocks of birds ahead
    for (const o of f.obs) {
      if (o.s < me.s - 10) continue;
      if (o.s > me.s + 80) break;
      if (o.k === "burst") {
        const on = (t + o.ph) % o.w < 1.05, was = this.burstOn.get(o.id);
        this.burstOn.set(o.id, on);
        if (on && was === false) this.sfxAt(o.skin === "lava" ? "lava" : o.skin === "spores" ? "spores" : "geyser", 0.55, o.s, o.u, 0);
      } else if (o.k === "birds" && !this.heard.has(o.id) && o.s < me.s + 50) { this.heard.add(o.id); this.sfxAt("birds", 0.5, o.s, o.u, o.h); }
    }
    // a heartbeat when you're down to your last heart
    if (me.hearts === 1 && !f.immortal) { this.lowT -= dt; if (this.lowT <= 0) { this.lowT = 1.1; this.sfx("low_heart", 0.4); } }
    // the music: hotter in a wind stream, while boosting, with the storm close and in the last stretch
    const stormGap = f.storm ? me.s - f.storm.s : 999;
    const end = d.type === "boss" ? !!f.dragon && f.dragon.hp / f.dragon.max <= 0.35 : me.s > f.c.finish - (d.type === "race" ? 420 : 300);
    if (end && !this.finalPush) { this.finalPush = true; this.song = 3; this.music.intensity(1); this.onFinalPush(); }
    if (this.song !== 3) this.music.intensity(d.type === "boss" ? 0.85 : clamp(0.55 + (me.inWind ? 0.15 : 0) + (me.boosting ? 0.15 : 0) + (stormGap < 60 ? 0.3 : 0), 0, 1));
  }
  private onFinalPush() {
    const d = this.def, f = this.f;
    let title = "", sub = "";
    switch (d.type) {
      case "race": title = "FINAL STRETCH!"; sub = f.me.place <= d.goal ? `You're P${f.me.place}. Hold it!` : `You're P${f.me.place}. Top ${d.goal} needed — dive!`; break;
      case "storm": title = "ALMOST OUT!"; sub = "Keep your speed up!"; break;
      case "rings": { const need = f.ringGoal - f.rings; title = need > 0 ? `${need} MORE RING${need > 1 ? "S" : ""}!` : "RINGS DONE!"; sub = need > 0 ? "Don't miss now!" : "Glide it home"; break; }
      case "glints": { const need = d.goal - f.glints; title = need > 0 ? `${need} MORE GLINTS!` : "GLINTS DONE!"; break; }
      case "boss": title = "IT'S TEARING!"; sub = "A few more runes!"; break;
      default: title = "FINAL STRETCH!"; break;
    }
    this.setBanner({ title, sub, color: "#ffd23a", kind: "info", dur: 1.8 });
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const f = this.f;
    if (!f.events.length) return;
    const list = f.events.splice(0);
    for (const e of list) { this.onEvent(e, f); if (this.f !== f) return; }
  }
  private buzz(ms: number) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private onEvent(e: Ev, f: Flight) {
    const r = this.r, cam = this.cam, title = this.phase === "title", me = f.me, d = this.def;
    const W = WORLDS[d.w], W2 = WORLDS[d.w2];
    const at = () => r.at(e.s, e.u, e.h, _p);
    switch (e.t) {
      case "glint": {
        this.combo++; this.comboT = 0.9;
        this.sfx("glint", 0.45, 1 + Math.min(10, this.combo) * 0.045);
        r.burst(at(), W.glint, 8, 4, 0.4);
        if (this.combo === 8) this.pop("GLINT COMBO ×8!", W.glint);
        break;
      }
      case "clock": this.sfx("clock", 0.6); r.burst(at(), "#7affc8", 10, 5, 0.5); this.pop("+3s", "#7affc8"); break;
      case "gust": this.sfx("gust", 0.6); r.burst(at(), "#bfe8ff", 12, 5, 0.5); this.o.onTip?.("boost"); break;
      case "heart": this.sfx("heart", 0.7); r.burst(at(), "#ff5a8a", 14, 5, 0.6); this.pop("+1 ❤", "#ff7aa0", true); break;
      case "ring": {
        this.streak++;
        r.ringGot(e.id ?? -1);
        this.sfx("ring", 0.65, 1 + Math.min(6, this.streak) * 0.03);
        cam.punchIn(0.3);
        this.o.onFlash?.("ring");
        if (this.streak >= 3 && this.streak % 3 === 0) { this.sfx("streak", 0.6); this.pop(`RING STREAK ×${this.streak}!`, "#ffd23a", true); }
        this.o.onTip?.("ring");
        break;
      }
      case "ringMiss": this.streak = 0; this.sfx("ring_miss", 0.5); if (d.type === "rings") this.pop("RING MISSED", "#ff8a7a"); break;
      case "gate": this.sfx("gate", 0.55); r.burst(at(), "#ffffff", 8, 4, 0.4); break;
      case "gateMiss": this.sfx("gate_miss", 0.6); this.pop("GATE MISSED −3s", "#ff6a5a", true); this.buzz(40); break;
      case "crash": {
        if (e.p && !e.p.me) break;
        const pos = r.planePos(me, _p);
        r.scraps(pos, [me.col, me.col2, "#ffffff"], 26);
        r.puff(pos, "#ffffff", 8, 3);
        r.blink(me);
        const last = me.hearts <= 0 && !f.immortal;
        this.sfx(last ? "crumple" : "crash", 0.85);
        cam.kick(0.55); this.buzz(last ? 220 : 90);
        if (!title) {
          this.o.onFlash?.("hurt");
          if (!last) this.pop(me.hearts === 1 ? "CRUMPLED! LAST HEART!" : "CRUMPLED! −1 ❤", "#ff6a5a", true);
          if (!last) this.o.onTip?.("crash");
        }
        this.streak = 0;
        break;
      }
      case "scrape": this.sfx("scrape", 0.35); r.puff(r.planePos(me, _p), W2.rock[1], 3, 2); cam.kick(0.12); this.o.onTip?.("walls"); break;
      case "bounce": this.sfx("bounce", 0.4); r.puff(r.planePos(me, _p), W2.floor[0], 4, 2); cam.kick(0.15); break;
      case "near": {
        this.sfx("near", 0.6);
        this.pop("CLOSE CALL! +gust", "#bfe8ff");
        if (this.moment(9)) {
          // a slow side angle as you slip through
          const c = this.aim(), side = e.u > 0 ? -1 : 1;
          cam.shot({ ...c, yaw: 1.45 * side, pitch: 0.05, dist: 3.8, look: 1.5, lift: 0.2, fov: 56 }, 0.18, 0.5);
          cam.shot(c, 0.4, 0); cam.slowMo(0.35, 0.7);
        }
        break;
      }
      case "wind": this.sfx("wind_in", 0.65); cam.punchIn(0.25); this.o.onFlash?.("boost"); this.o.onTip?.("wind"); break;
      case "draft": this.sfx("draft", 0.55); this.o.onTip?.("draft"); break;
      case "stall": if (!title) { this.sfx("stall", 0.6); this.pop("STALL! DIVE TO SPEED UP", "#ffb02e", true); this.o.onTip?.("stall"); } break;
      case "drop": this.sfxAt("rock_fall", 0.7, e.s, e.u, e.h); break;
      case "boltWarn": this.sfxAt("bolt_warn", 0.6, e.s, e.u, 4); if (!title) this.o.onTip?.("bolt"); break;
      case "bolt":
        this.sfxAt("bolt", 0.9, e.s, e.u, 0); r.flashSky(1.2); r.burst(at(), "#e8f4ff", 24, 9, 0.35);
        if (!title) { this.o.onFlash?.("lightning"); if (Math.abs(e.s - me.s) < 40) cam.kick(0.3); }
        break;
      case "place":
        if (title) break;
        this.sfx(e.k === "up" ? "place_up" : "place_down", 0.5);
        this.pop(`P${e.n}`, e.k === "up" ? "#7affa0" : "#ff8a7a", e.k === "up" && e.n === 1);
        break;
      case "rune": {
        const D = f.dragon;
        this.sfx("rune_hit", 0.85); r.burst(at(), d.bossCol[1], 30, 9, 0.6);
        cam.punchIn(0.45); cam.kick(0.25); this.buzz(50);
        if (D && D.hp > 0 && this.moment(6)) {
          // a quick look at the dragon tearing
          this.watchDragon(0.9);
          const c = this.aim();
          cam.shot({ ...c, yaw: Math.PI + 0.5, pitch: 0.12, dist: 18, look: 0, lift: 1, fov: 54 }, 0.2, 0.45);
          cam.shot(c, 0.35, 0); cam.slowMo(0.45, 0.7);
        }
        break;
      }
      case "dragonHit": {
        const D = f.dragon;
        if (D) this.pop(D.hp > 0 ? `${d.bossName.split(" ").slice(-1)[0]} TORN! ${D.max - D.hp}/${D.max}` : "", d.bossCol[0], true);
        this.sfx("dragon_roar", 0.35, 1.25);
        break;
      }
      case "runeMiss": this.sfx("rune_miss", 0.5); break;
      case "fire": this.sfxAt("fire", 0.7, e.s, e.u, e.h); if (!title) this.o.onTip?.("fire"); break;
      case "dragonDown": {
        this.sfx("dragon_down", 1);
        this.music.duck(3);
        this.watchDragon(2.6);
        cam.clearShots();
        const c = this.aim();
        cam.shot({ ...c, yaw: Math.PI + 0.6, pitch: 0.2, dist: 22, look: 0, lift: 0, fov: 56 }, 0.4, 1.6);
        cam.shot(c, 0.6, 0); cam.slowMo(0.35, 1.6);
        this.setBanner({ title: "DRAGON DOWN!", sub: `${d.bossName} is torn to confetti`, color: d.bossCol[0], kind: "info", dur: 2.2 });
        break;
      }
      case "finish": this.sfx("finish", 0.8); break;
      case "lowTime": if (!title) { this.sfx("low_time", 0.5, e.n && e.n <= 3 ? 1.2 : 1); } break;
      case "stormNear": {
        if (title) break;
        this.sfx("storm_near", 0.7);
        this.pop(`${WORLDS[d.remix ? d.w2 : d.w].storm.toUpperCase()} CLOSING IN!`, "#ff8a5a", true);
        if (this.moment(10)) {
          // look back past your plane at the storm
          const c = this.aim();
          cam.shot({ ...c, yaw: Math.PI - 0.25, pitch: 0.1, dist: 6, look: 0, lift: 0.5, fov: 64 }, 0.3, 0.9);
          cam.shot(c, 0.5, 0);
        }
        this.o.onTip?.("storm");
        break;
      }
      case "rivalDone": if (!title && e.p) this.sfxPlane("finish", 0.25, e.p); break;
      default: break;
    }
  }

  private clearStage() {
    if (this.phase === "finish" || this.phase === "title") return;
    const d = this.def, f = this.f, me = f.me;
    this.phase = "finish"; this.phaseT = 0;
    this.barsTo = 1;
    this.cam.clearShots();
    this.watchDragon(0);
    const c = this.aim(), side = d.n % 2 ? 1 : -1;
    // the finish orbit: swing round to the front of your plane in slow motion, then up and away
    this.cam.shot({ ...c, yaw: Math.PI - 0.55 * side, pitch: 0.1, dist: 5, look: 0, lift: 0.3, fov: 54 }, 0.6, 0.8);
    this.cam.shot({ ...c, yaw: Math.PI + 1.1 * side, pitch: 0.38, dist: 11, look: 0, lift: 0.3, fov: 58 }, 1.7, 0.4);
    this.cam.slowMo(0.35, 1.3);
    this.music.duck(3);
    this.sfx("win", 1);
    const bonus = Math.round(10 + Math.min(1.3, d.d) * 25 + me.hearts * 4 + f.rings * 2 + (d.type === "boss" ? 60 : 0));
    const time = `${Math.floor(f.time / 60)}:${String(Math.floor(f.time % 60)).padStart(2, "0")}`;
    const res = d.type === "race" ? `P${me.place}` : d.type === "rings" ? `${f.rings}/${f.ringGoal} rings` : d.type === "glints" ? `${f.glints} glints` : d.type === "boss" ? "Dragon down" : d.type === "storm" ? "Outflew it" : d.type === "slalom" ? `${f.gates} gates` : "Landed it";
    this.setBanner({ title: "STAGE CLEAR!", sub2: `${res} · ${time}`, sub: `+${f.glints + bonus} glints · ${me.hearts} ❤ left`, color: "#ffd23a", kind: "clear", dur: 3.4 });
    const W = WORLDS[d.w];
    for (let i = 0; i < 5; i++) window.setTimeout(() => { if (!this.disposed && this.phase === "finish") { const p = this.r.planePos(this.f.me, _r); this.r.burst(p.set(p.x + (Math.random() - 0.5) * 8, p.y + 2 + Math.random() * 3, p.z + (Math.random() - 0.5) * 8), [W.glint, "#ffd23a", me.col, "#ffffff", me.col2][i], 30, 8, 0.9, 2); } }, i * 240);
    this.o.onClear?.(d, f.glints + bonus, f.rings);
  }
  private failStage() {
    if (this.phase !== "play") return;
    const f = this.f;
    this.phase = "fail"; this.phaseT = 0; this.barsTo = 0.6;
    this.sfx("fail", 0.85); this.cam.kick(0.4); this.music.duck(2.8); this.buzz(200);
    this.o.onFlash?.("fail");
    this.cam.clearShots();
    this.cam.slowMo(0.35, 1.3);
    const t = f.me.hearts <= 0 ? "CRUMPLED!" : this.def.type === "storm" ? "CAUGHT!" : f.clock <= 0 && this.def.timed ? "TIME'S UP!" : "STAGE LOST";
    this.setBanner({ title: t, sub: f.failWhy, sub2: `Restarting stage ${this.def.n}…`, color: "#ff4a3a", kind: "fail", dur: 3 });
  }

  /** a sound from your plane (centre) */
  private sfx(k: SdSfx, gain: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 55) return;
    this.sndT[k] = now;
    audio.play(sdSound(k), { gain, rate, duck: k === "win" || k === "fail" || k === "dragon_down" });
  }
  /** a sound somewhere on the course: panned round the camera, quieter far away */
  private sfxAt(k: SdSfx, gain: number, s: number, u: number, h: number, rate = 1) {
    this.sfxPos(k, gain, this.r.at(s, u, h, _r), rate);
  }
  private sfxPlane(k: SdSfx, gain: number, p: Plane) { this.sfxPos(k, gain, this.r.planePos(p, _r)); }
  private sfxPos(k: SdSfx, gain: number, pos: THREE.Vector3, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    const me = this.r.planePos(this.f.me, _q);
    const R = new THREE.Vector3().setFromMatrixColumn(this.r.camera.matrixWorld, 0);
    const dx = pos.x - me.x, dy = pos.y - me.y, dz = pos.z - me.z, d = Math.hypot(dx, dy, dz);
    const pan = d < 0.5 ? 0 : clamp(((dx * R.x + dy * R.y + dz * R.z) / d) * Math.min(1, d / 8), -1, 1) * 0.85;
    const far = clamp(1 - d / 140, 0.12, 1);
    audio.play(sdSound(k), { gain: gain * far, pan, rate });
  }

  hud(): Hud {
    const f = this.f, d = this.def, me = f.me, D = f.dragon;
    return {
      n: d.n, title: d.title, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: goalText(d), remix: d.remix,
      hearts: me.hearts, kmh: Math.round(me.v * 3.6), gust: Math.round(me.gust * 40) / 40, boosting: me.boosting, inWind: me.inWind, stalled: me.stalled,
      clock: d.timed ? Math.max(0, Math.ceil(f.clock)) : -1, clockLow: d.timed && f.clock < 10,
      rings: d.type === "rings" ? { got: f.rings, goal: f.ringGoal, total: f.c.rings.length, missed: f.ringsMissed } : null,
      glints: f.glints, glintGoal: d.type === "glints" ? d.goal : 0,
      place: me.place, field: d.type === "race" ? f.planes.length : 0,
      boss: D ? { name: d.bossName, hp: Math.max(0, D.hp), max: D.max } : null,
      storm: f.storm ? Math.round(clamp(1 - (me.s - f.storm.s) / 170, 0, 1) * 40) / 40 : -1,
      prog: Math.round(clamp(me.s / f.c.finish, 0, 1) * 200) / 200,
      phase: this.phase, auto: this.autoAll,
    };
  }
  /** the autopilot is flying (preview clips): no tips */
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.f.auto = on; this.f.immortal = on; }
  get planeName() { return PLANES[clamp(this.o.plane(), 0, PLANES.length - 1)].name; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.engine.dispose();
    this.r.dispose();
    const g = window as unknown as { __skydart?: SdSession };
    if (g.__skydart === this) delete g.__skydart;
  }
}
