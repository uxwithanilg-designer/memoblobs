// Rustbowl Derby — the session: the loop, the stage flow, the cinematic camera and the sound.
// A stage opens on a crane shot high over the arena that sweeps down across the field of cars to a low angle beside
// your bumper, then settles behind you for the 3-2-1-SMASH. In the match the camera rides behind and above your car
// and swings round after it a little late, so spins and big turns read clearly; it pulls back while you boost. It cuts
// to cinematic moments: a slow-motion side angle on a big T-bone, an orbit round each takedown, a drone angle over a
// ramp jump, the Juggernaut's reveal and its fall, and a slow victory orbit. Win and the camera rises into the sky, and
// the next stage starts by itself with a "STAGE N STARTED" banner — no menus between stages. Get wrecked and the same
// stage restarts after a moment (it eases off a little after a few tries). Every sound is panned by where it happens
// round the camera; the rival engines move round you in stereo and the crowd roars at the big hits.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import * as THREE from "three";
import { RbCam, type Aim } from "./camera";
import { CARS } from "./cars";
import { Rng, clamp, hash } from "./core";
import { type Car, Match, type MEvent } from "./derby";
import { RbEngine } from "./engine";
import { RbMusic } from "./music";
import { RB3D } from "./render3d";
import { TYPE_ICON, TYPE_NAME, goalText, stageDef, worldLabel, type StageDef, type StageType } from "./stages";
import { WORLDS, type Band } from "./worlds";

export const RB_SFX = [
  "tap", "select", "count", "go", "start", "next", "whoosh",
  "hit_light", "hit_med", "hit_heavy", "tbone", "wall", "scrape", "tyres", "metal", "glass", "part",
  "wreck", "takedown", "boom", "boom_big", "fall", "splash", "sizzle",
  "pick_repair", "pick_nitro", "pick_armor", "pick_power", "boost", "jump", "land", "slam", "skid", "horn", "spawn",
  "fire", "crush", "spikes", "ball", "rock_warn", "rock",
  "bomb_tick", "bomb_you", "bomb_pass", "crown_take", "crown_lost", "zone", "ring_fire",
  "lap", "finish", "win", "fail", "low_hp",
  "boss_roar", "boss_aim", "boss_charge", "boss_stun", "boss_hit", "boss_down",
  "crowd_cheer", "crowd_ooh", "crowd_amb", "amb_wind", "thunder",
] as const;
export type RbSfx = (typeof RB_SFX)[number];
export const rbSound = (k: RbSfx) => `a:rustbowl_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "count" | "fail"; dur: number; id: number }
export type Phase = "title" | "intro" | "count" | "play" | "finish" | "fail" | "climb";
export interface Pip { col: string; hp: number; alive: boolean; boss: boolean }
export interface Blip { x: number; y: number; k: "car" | "boss" | "hunter" | "bomb" | "pick" | "zone" | "target" }
export interface Hud {
  n: number; title: string; world: string; type: StageType; typeName: string; typeIcon: string; goal: string; remix: boolean;
  hp: number; hpLow: boolean; fuel: number; boosting: boolean; kmh: number; armor: boolean; power: boolean;
  left: number; field: number; pips: Pip[]; takedowns: number; target: number;
  clock: number; crown: { me: number; best: number; bestName: string; owner: "me" | "rival" | "none" } | null;
  bomb: { me: boolean; t: number; name: string } | null;
  place: number; lap: number; laps: number;
  boss: { name: string; hp: number; stun: boolean; charging: boolean } | null;
  rival: { name: string; hp: number } | null;
  hunted: boolean; ring: boolean; radar: Blip[]; radarR: number;
  phase: Phase; auto: boolean; reverse: boolean;
}
export interface SessionOpts {
  stage: number; title: boolean; car: () => number; assist: (n: number) => number;
  paint?: () => [string, string] | null;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, cash: number, takedowns: number) => void;
  onFail?: (def: StageDef, cash: number) => void;
  /** screen effects: hurt (red), boost (white edge), takedown (gold), fail (dark), climb (the sky fills the screen) */
  onFlash?: (kind: "hurt" | "boost" | "takedown" | "fail" | "climb" | "lightning") => void;
  onTip?: (key: string) => void;
}
const STORMY = new Set(["rain", "sparks"]);
const SIDE_NAMES = ["FRONT", "REAR", "LEFT", "RIGHT"];
const _p = new THREE.Vector3(), _r = new THREE.Vector3();

export class RbSession {
  private host: HTMLElement;
  readonly r: RB3D;
  readonly cam = new RbCam();
  private music = new RbMusic();
  private engine = new RbEngine();
  m!: Match;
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
  private ambT = 5; private boltT = 8; private crowdT = 3; private tickT = 0; private lowT = 0;
  private count = 0;
  private momentT = 0;
  private jumps = 0;
  private song = -1;
  private focusT = 0;
  private cash = 0;
  private hz = new Map<number, number>();
  private rockSeen = new Set<object>();
  // input: steer -1..1, gas/reverse, boost held
  private inSteer = 0; private keySteer = 0; private keyGas = 0; private manual = false;
  private rev = false; private boostHeld = false; private keyBoost = false;
  private firstIn = true;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new RB3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __rustbowl?: RbSession }).__rustbowl = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  /** the chase shot: behind and above your car, wider and further back while you boost */
  aim(): Aim {
    const m = this.m, me = m.me, a = this.r.aspect, portrait = a < 0.85;
    const sp = Math.hypot(me.vx, me.vz), fast = clamp(sp / 30, 0, 1), boost = me.boosting ? 1 : 0;
    const big = this.def.type === "boss" ? 1 : 0;
    let fov = (portrait ? 68 : 56) + fast * 5 + boost * 7;
    let dist = (portrait ? 12.5 : 10) + fast * 1.5 + boost * 1.5 + big * 1.5;
    let pitch = (portrait ? 0.4 : 0.32) - fast * 0.04;
    let look = (portrait ? 5 : 6) + fast * 4;
    let lift = 0.6;
    let yaw = 0;
    if (me.air) { pitch += 0.06; }
    if (this.rev && me.alive) { pitch += 0.08; dist += 1; }
    if (this.phase === "title") { yaw = 0.5 + Math.sin(performance.now() / 7000) * 0.9; pitch = 0.3; dist = portrait ? 15 : 12; look = 2; fov = portrait ? 66 : 54; }
    if (this.phase === "fail" || (!me.alive && this.phase === "play")) { pitch = 0.75; dist = 20; look = 0; lift = 0; fov = portrait ? 66 : 56; }
    return { yaw, pitch, dist, look, lift, fov, roll: 0, upK: 0 };
  }
  /** a cinematic moment, unless one played recently or the camera is busy */
  private moment(gap = 6): boolean {
    if (this.phase !== "play" || this.cam.busy || this.momentT > 0 || this.autoAll) return false;
    this.momentT = gap;
    return true;
  }
  /** the camera watches another car for a moment (a takedown, the boss) */
  private watchCar(c: Car | null, sec: number) { this.r.focus = c; this.focusT = sec; }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    this.m = new Match(d, { car: this.o.car(), assist: free ? 0 : this.o.assist(n) });
    const m = this.m;
    m.auto = free; m.immortal = free; m.autoSkill = title ? 0.8 : 1;
    this.r.setMatch(m, title ? null : this.o.paint?.() ?? null);
    this.jumps = 0; this.momentT = 3; this.cash = 0;
    this.hz.clear(); this.rockSeen.clear();
    this.song = -1;
    this.watchCar(null, 0);
    this.cam.clearShots(); this.cam.snap();
    this.inSteer = 0; this.rev = false; this.boostHeld = false;
    this.playSong(title ? "title" : d.type === "boss" ? "boss" : "play");
    if (title) { this.phase = "title"; m.active = true; this.cam.cut({ ...this.aim() }); this.setBanner(null); this.barsTo = 0; return; }
    // the crane shot: high over the arena, sweeping down across the cars to a low angle beside your bumper
    const chase = this.aim();
    const side = d.n % 2 ? 1 : -1;
    const high = Math.max(38, m.A.ext * 0.9);
    this.cam.cut({ yaw: Math.PI - 0.7 * side, pitch: 0.95, dist: high, look: 0, lift: 0, fov: 58, roll: 0, upK: 0 });
    this.cam.shot({ yaw: Math.PI * 0.6 * side, pitch: 0.45, dist: high * 0.55, look: 0, lift: 0, fov: 56, roll: 0, upK: 0 }, 1.5, 0);
    this.cam.shot({ yaw: 1.35 * side, pitch: 0.06, dist: 7, look: 3, lift: 0.3, fov: 54, roll: 0.03 * side, upK: 0 }, 1.1, 0.25);
    this.cam.shot({ ...chase, pitch: chase.pitch - 0.1, dist: chase.dist * 0.75 }, 0.8, 0);
    if (d.type === "boss" && m.boss) {
      // the Juggernaut's reveal: a low angle in front of it
      this.cam.clearShots();
      this.cam.cut({ yaw: Math.PI - 0.7 * side, pitch: 0.9, dist: high, look: 0, lift: 0, fov: 58, roll: 0, upK: 0 });
      this.cam.shot({ yaw: Math.PI * 0.6 * side, pitch: 0.4, dist: high * 0.5, look: 0, lift: 0, fov: 56, roll: 0, upK: 0 }, 1.3, 0);
      this.cam.shot({ ...chase, pitch: chase.pitch - 0.1, dist: chase.dist * 0.75 }, 0.8, 0);
      window.setTimeout(() => {
        if (this.disposed || this.m !== m || this.phase !== "intro") return;
        this.watchCar(m.boss, 2.4);
        this.cam.clearShots();
        this.cam.cut({ yaw: Math.PI + 0.35 * side, pitch: 0.05, dist: 13, look: 2, lift: 2.5, fov: 50, roll: 0, upK: 0 });
        this.cam.shot({ yaw: Math.PI + 0.6 * side, pitch: 0.12, dist: 16, look: 2, lift: 2.5, fov: 52, roll: 0, upK: 0 }, 2.2, 0.1);
        this.sfx("boss_roar", 1);
        window.setTimeout(() => {
          if (this.disposed || this.m !== m || this.phase !== "intro") return;
          this.watchCar(null, 0);
          this.cam.clearShots();
          this.cam.cut({ ...this.aim(), pitch: 0.55, dist: 18 });
          this.cam.shot({ ...this.aim(), pitch: this.aim().pitch - 0.08, dist: this.aim().dist * 0.8 }, 0.9, 0);
        }, 2400);
      }, 1500);
    }
    m.active = false;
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
    // a remix stage takes the floor-plan arena's band half the time
    const band: Band = mood === "boss" ? "boss" : d.remix && rr.chance(0.5) ? WORLDS[d.w2].music.band : W.music.band;
    this.music.play({
      seed: hash(d.n, k, 0xc0de), band, root: W.music.root + rr.pick([0, 2, -2, 3, -3, 5]),
      mode: mood === "boss" ? "phr" : W.music.mode, bpm: W.music.bpm + rr.int(-6, 8) + (mood === "boss" ? 6 : 0), mood: mood === "title" ? "title" : mood === "boss" ? "boss" : "play",
    });
    this.music.intensity(mood === "title" ? 0.3 : 0.55);
  }
  private label(d: StageDef) { return `${worldLabel(d)} · ${TYPE_ICON[d.type]} ${TYPE_NAME[d.type]}`; }
  private goal() { return goalText(this.def); }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? "JUGGERNAUT STAGE" : `STAGE ${n} STARTED`, sub2: d.type === "boss" ? `${d.bossName} · ${worldLabel(d)}` : this.label(d), sub: this.goal(), color: d.type === "boss" ? "#ff4a3a" : WORLDS[d.w].accent, kind: "start", dur: 3.8 });
    this.sfx("next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.type === "boss" ? "JUGGERNAUT" : `STAGE ${n}`, sub2: d.type === "boss" ? `${d.bossName} · ${worldLabel(d)}` : this.label(d), sub: this.goal(), color: d.type === "boss" ? "#ff4a3a" : WORLDS[d.w].accent, kind: "start", dur: 3.8 });
    this.sfx("start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }

  // ---------------------------------------------------------------- input
  /** the touch stick: x -1..1 steers; pulling down past the dead zone backs up */
  stick(x: number, down: boolean) { this.inSteer = clamp(x, -1, 1); this.rev = down; if (this.firstIn && Math.abs(x) > 0.3) { this.firstIn = false; this.o.onTip?.("steer"); } }
  release() { this.inSteer = 0; this.rev = false; }
  /** keys: steer -1/0/1; gas 1 / reverse -1 / 0 */
  keys(steer: number, gas: number) { this.keySteer = steer; this.keyGas = gas; if (steer || gas) this.manual = true; }
  /** hold the BOOST button / Shift / Space */
  boost(on: boolean) { this.boostHeld = on; if (on && this.phase === "play" && this.m.me.fuel < 0.05) this.sfx("tap", 0.3); }
  keyBoostOn(on: boolean) { this.keyBoost = on; }
  /** hold the REVERSE button */
  reverse(on: boolean) { this.rev = on; }
  pause(on: boolean) { this.paused = on; this.music.pause(on); this.engine.pause(on); if (!on) this.last = performance.now(); }

  private controls() {
    const me = this.m.me;
    if (this.m.auto) return;
    const play = this.phase === "play";
    if (!play || !me.alive) { me.thr = 0; me.steer = 0; me.boostOn = false; return; }
    const steer = this.keySteer || this.inSteer;
    me.steer = steer;
    if (this.keyGas !== 0) me.thr = this.keyGas;
    else if (this.rev) me.thr = -1;
    else me.thr = this.manual && this.inSteer === 0 && !this.boostHeld ? 0 : 1;
    // backing up flips the steering so the stick points where the car's nose swings
    me.boostOn = (this.boostHeld || this.keyBoost) && me.thr >= 0;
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
    this.r.render(this.m, this.cam, dt * this.cam.slow, this.aim());
    this.engine.update(this.m, this.r.camera, dt, !this.paused && this.phase !== "title" && this.phase !== "climb");
  };

  private update(dt: number, realDt: number) {
    const m = this.m;
    this.phaseT += realDt;
    if (this.momentT > 0) this.momentT -= realDt;
    if (this.focusT > 0) { this.focusT -= realDt; if (this.focusT <= 0) this.r.focus = null; }
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy && this.phaseT > 1) { this.phase = "count"; this.phaseT = 0; this.count = 4; this.barsTo = 0; }
        break;
      case "count": {
        const c = 3 - Math.floor(this.phaseT / 0.72);
        if (c !== this.count) {
          this.count = c;
          if (c > 0) { this.setBanner({ title: `${c}`, sub: "", color: c === 1 ? "#ffd23a" : "#ffffff", kind: "count", dur: 0.7 }); this.sfx("count", 0.7, undefined, c === 1 ? 1.12 : 1); this.sfx("horn", 0.15, m.cars[1 + (c % Math.max(1, m.cars.length - 1))]); }
          else {
            this.setBanner({ title: this.def.type === "race" ? "GO!" : "SMASH!", sub: "", color: WORLDS[this.def.w].accent, kind: "count", dur: 0.9 });
            this.sfx("go", 0.9); this.sfx("crowd_cheer", 0.45);
            m.active = true; this.phase = "play"; this.phaseT = 0; this.cam.punchIn(0.4); this.r.cheer = 1;
          }
        }
        break;
      }
      case "finish":
        if (this.phaseT > 3.6) {
          // the rise into the sky between stages
          this.phase = "climb"; this.phaseT = 0; this.barsTo = 0;
          this.sfx("whoosh", 0.7);
          this.o.onFlash?.("climb");
          this.cam.clearShots();
          this.cam.shot({ yaw: 0.3, pitch: 1.3, dist: 80, look: 0, lift: 0, fov: 80, roll: 0, upK: 0 }, 1.0, 0.2);
        }
        break;
      case "climb": if (this.phaseT > 1.15) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 3.1) {
          this.o.onFail?.(this.def, this.cash);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The rivals eased off a little. You've got this!" : this.goal(), color: "#ffb02e", kind: "start", dur: 3.4 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title" && m.over) { this.load(this.def.n, true); return; }
    if (this.phase === "title" && m.time > 70) { this.load(this.def.n + 1, true); return; }
    this.controls();
    if (this.phase !== "climb") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) {
        m.step(1 / 60); this.acc -= 1 / 60; steps++;
        this.events();
        if (this.disposed || this.m !== m) return;
        if (this.phase === "play" && m.over) { if (m.over === "win") this.clearStage(); else this.failStage(); break; }
      }
      if (steps === 4) this.acc = 0;
    }
    if (this.phase === "play") this.watch(realDt);
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // the world around you: the crowd, the wind; lightning in the storm arenas
    this.ambT -= realDt;
    if (this.ambT <= 0) {
      this.ambT = 5 + Math.random() * 6;
      if (this.phase !== "title") audio.play(rbSound(Math.random() < 0.6 ? "crowd_amb" : "amb_wind"), { gain: 0.08 + Math.random() * 0.06, pan: (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.55), rate: 0.9 + Math.random() * 0.2 });
    }
    if (STORMY.has(WORLDS[this.def.w].weather) && this.phase === "play") {
      this.boltT -= realDt;
      if (this.boltT <= 0) {
        this.boltT = 8 + Math.random() * 10;
        this.r.flashSky(); this.o.onFlash?.("lightning");
        window.setTimeout(() => { if (!this.disposed) audio.play(rbSound("thunder"), { gain: 0.3, pan: Math.random() * 1.6 - 0.8 }); }, 300 + Math.random() * 700);
      }
    }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.1;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  /** what builds up during a match: the hazards' sounds, the bomb's ticking, a low-health alarm, the music's energy */
  private watch(dt: number) {
    const m = this.m, me = m.me;
    // hazards changing state near you
    for (const h of m.A.haz) {
      if (h.k !== "fire" && h.k !== "crusher") continue;
      const st = m.hazState(h), prev = this.hz.get(h.id);
      this.hz.set(h.id, st);
      if (prev === undefined || prev === st) continue;
      const d = Math.hypot(h.x - me.x, h.z - me.z);
      if (d > 70) continue;
      const near = clamp(1 - d / 70, 0.15, 1);
      if (h.k === "fire" && st === 2) this.sfxAt("fire", 0.5 * near, h.x, h.z);
      if (h.k === "crusher" && st === 1) this.sfxAt("rock_warn", 0.3 * near, h.x, h.z, 1.3);
      if (h.k === "crusher" && st === 2) { this.sfxAt("crush", 0.75 * near, h.x, h.z); if (d < 30) this.cam.kick(0.2); }
    }
    for (const k of m.rocks) {
      if (this.rockSeen.has(k)) continue;
      this.rockSeen.add(k);
      const d = Math.hypot(k.x - me.x, k.z - me.z);
      if (d < 50) this.sfxAt("rock_warn", 0.5, k.x, k.z);
    }
    if (this.rockSeen.size > 200) this.rockSeen.clear();
    // the bomb ticks faster as it runs down
    if (this.def.type === "bomb") {
      const carrier = m.cars.find((c) => c.bomb && c.alive && !c.out);
      if (carrier) {
        const frac = m.bomb.t / Math.max(1, m.bomb.max);
        this.tickT -= dt;
        if (this.tickT <= 0) { this.tickT = 0.18 + frac * 0.6; this.sfxAt("bomb_tick", carrier.me ? 0.7 : 0.35, carrier.x, carrier.z, 1 + (1 - frac) * 0.4); }
      }
    }
    // a heartbeat alarm when your car is nearly done
    const frac = me.hp / me.max;
    if (me.alive && frac < 0.25) { this.lowT -= dt; if (this.lowT <= 0) { this.lowT = 0.9; this.sfx("low_hp", 0.45); } }
    // the crowd roars now and then when the action is close
    this.crowdT -= dt;
    // music energy: hotter with a rival on you, while boosting, near the end
    const close = m.hunter ? 1 : 0;
    const end = this.def.type === "derby" || this.def.type === "bomb" || this.def.type === "duel" ? (m.rivalsLeft <= 1 ? 1 : 0) : this.def.type === "hunt" ? (m.clock < 15 || me.takedowns >= this.def.goal - 1 ? 1 : 0) : this.def.type === "survive" ? (m.clock < 12 ? 1 : 0) : this.def.type === "race" ? (me.lap >= this.def.laps - 1 ? 1 : 0) : this.def.type === "boss" ? (m.boss && m.boss.hp / m.boss.max < 0.35 ? 1 : 0) : 0;
    if (end && this.song !== 3 && this.song !== 2) { this.song = 3; this.music.intensity(1); this.onFinalPush(); }
    if (this.song !== 3) this.music.intensity(this.def.type === "boss" ? 0.85 : clamp(0.55 + close * 0.2 + (me.boosting ? 0.15 : 0) + (m.ring.on ? 0.15 : 0), 0, 1));
  }
  private onFinalPush() {
    const d = this.def, m = this.m;
    const line = d.type === "derby" || d.type === "bomb" ? "ONE LEFT!" : d.type === "duel" ? "FINISH IT!" : d.type === "hunt" ? (m.me.takedowns >= d.goal - 1 ? "ONE MORE WRECK!" : "TIME'S RUNNING OUT!") : d.type === "survive" ? "HOLD ON!" : d.type === "race" ? "FINAL LAP" : d.type === "boss" ? "IT'S BREAKING!" : "";
    if (!line) return;
    this.setBanner({ title: line, sub: d.type === "race" ? (m.me.place <= d.goal ? `You're P${m.me.place}. Hold it!` : `You're P${m.me.place}. Top ${d.goal} needed!`) : "", color: "#ffd23a", kind: "info", dur: 1.8 });
    this.sfx(d.type === "race" ? "lap" : "crowd_cheer", 0.6);
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const m = this.m;
    if (!m.events.length) return;
    const list = m.events.splice(0);
    for (const e of list) { this.onEvent(e, m); if (this.m !== m) return; }
  }
  private buzz(ms: number) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private above(c: Car, up = 2.8) { return this.r.posOf(c, new THREE.Vector3()).setY(Math.max(c.y, c.onRamp) + up); }
  private onEvent(e: MEvent, m: Match) {
    const r = this.r, cam = this.cam, title = this.phase === "title", me = m.me;
    switch (e.t) {
      case "hit": {
        const mine = e.a.me || e.b.me;
        const other = e.a.me ? e.b : e.b.me ? e.a : null;
        r.crash(e.x, e.z, e.v, e.a, e.b);
        const heavy = e.v > 17, med = e.v > 9;
        this.sfxAt(heavy ? "hit_heavy" : med ? "hit_med" : "hit_light", clamp(0.35 + e.v * 0.025, 0.3, 1) * (mine ? 1 : 0.6), e.x, e.z, 0.92 + Math.random() * 0.16);
        if (e.v > 12) this.sfxAt("glass", 0.3, e.x, e.z);
        if (heavy) { r.cheer = Math.min(1, r.cheer + 0.4); if (this.crowdT <= 0) { this.crowdT = 4; this.sfx("crowd_ooh", 0.35); } }
        if (!mine || title || !other) break;
        // what you did to them, and what they did to you
        const myZone = e.a.me ? e.zoneA : e.zoneB, theirZone = e.a.me ? e.zoneB : e.zoneA;
        const gave = e.a.me ? e.dmgB : e.dmgA, took = e.a.me ? e.dmgA : e.dmgB;
        cam.kick(clamp(e.v * 0.03, 0.12, 0.6)); this.buzz(Math.round(clamp(e.v * 3, 20, 90)));
        if (took > 8) this.o.onFlash?.("hurt");
        if (gave > 6 && myZone === 0) {
          const kind = theirZone === 0 ? "HEAD-ON!" : theirZone === 1 ? "REAR SLAM!" : "T-BONE!";
          if (gave > 14 || theirZone >= 2) {
            r.text(this.above(other), `${kind} −${Math.round(gave)}`, theirZone >= 2 ? "#ffd23a" : "#ffffff", gave > 20, false);
            if (theirZone >= 2 && gave > 18) this.sfxAt("tbone", 0.8, e.x, e.z);
          }
          if (theirZone >= 2 && gave > 22 && this.moment()) {
            // the big T-bone: a slow side angle
            const c = this.aim(), side = theirZone === 2 ? -1 : 1;
            cam.shot({ ...c, yaw: 1.5 * side, pitch: 0.12, dist: 8, look: 1, lift: 0.4, fov: 54 }, 0.25, 0.55);
            cam.shot(c, 0.45, 0); cam.slowMo(0.3, 0.9);
            this.sfx("crowd_cheer", 0.5);
          }
        } else if (took > 10) r.text(this.above(me), `−${Math.round(took)} ${SIDE_NAMES[myZone]}`, "#ff6a5a", false, true, "took");
        if (took > 6 && myZone === 0) this.o.onTip?.("front");
        if (took > 6 && myZone >= 2) this.o.onTip?.("sides");
        break;
      }
      case "wall":
        if (e.v > 6) { r.burst(_p.set(e.x, 0.7, e.z), "#ffd27a", Math.round(clamp(e.v, 4, 18)), 5, 0.08, 3, 18); this.sfxAt(e.v > 14 ? "hit_med" : "wall", clamp(0.25 + e.v * 0.02, 0.2, 0.7) * (e.c.me ? 1 : 0.5), e.x, e.z); }
        else if (e.c.me && e.v > 2.5) this.sfxAt("scrape", 0.25, e.x, e.z);
        if (e.c.me && e.v > 10 && !title) { cam.kick(0.2); this.buzz(30); }
        break;
      case "obs": {
        const k = e.o.k;
        this.sfxAt(k === "tyres" || k === "bale" || k === "bank" ? "tyres" : k === "barrel" ? "metal" : e.v > 12 ? "hit_med" : "metal", clamp(0.25 + e.v * 0.02, 0.2, 0.7) * (e.c.me ? 1 : 0.5), e.x, e.z);
        if (k === "tyres" || k === "bale") r.burst(_p.set(e.x, 0.9, e.z), k === "bale" ? "#e8c860" : "#2a2a2a", 8, 4, 0.12, 4);
        else r.burst(_p.set(e.x, 0.8, e.z), "#ffd27a", 8, 5, 0.08, 3, 18);
        if (e.c.me && e.v > 10 && !title) cam.kick(0.18);
        break;
      }
      case "wreck": {
        const c = e.c;
        r.boom(c.x, c.z, c.boss);
        this.sfxAt(c.boss ? "boss_down" : "wreck", c.boss ? 1 : 0.85, c.x, c.z);
        if (title) break;
        if (c.me) break;
        const mine = e.by?.me;
        this.cash += c.boss ? 120 : 25;
        if (mine) {
          this.sfx("takedown", 0.9); this.sfx("crowd_cheer", 0.7);
          r.text(this.above(me, 3.2), c.boss ? "JUGGERNAUT DOWN!" : "TAKEDOWN!", "#ffd23a", true, true, "td");
          this.o.onFlash?.("takedown"); this.buzz(70);
          this.cash += 15;
          if (c.boss) {
            this.setBanner({ title: "JUGGERNAUT DOWN!", sub: `${this.def.bossName} is scrap`, color: "#ffd23a", kind: "info", dur: 2.4 });
            cam.clearShots();
            this.watchCar(c, 2.2);
            cam.shot({ ...this.aim(), yaw: 0.9, pitch: 0.2, dist: 16, look: 0, lift: 1, fov: 56 }, 0.4, 0.4);
            cam.shot({ ...this.aim(), yaw: 2.6, pitch: 0.28, dist: 18, look: 0, lift: 1, fov: 56 }, 1.4, 0);
            cam.slowMo(0.3, 1.8);
          } else if (this.moment(5)) {
            // the takedown orbit: the camera swings round the wreck in slow motion
            const c0 = this.aim(), side = Math.random() < 0.5 ? 1 : -1;
            this.watchCar(c, 1.5);
            cam.shot({ ...c0, yaw: 0.9 * side, pitch: 0.22, dist: 10, look: 0, lift: 0.6, fov: 56 }, 0.2, 0.2);
            cam.shot({ ...c0, yaw: 2.4 * side, pitch: 0.3, dist: 12, look: 0, lift: 0.6, fov: 56 }, 1.1, 0);
            cam.shot(c0, 0.4, 0);
            cam.slowMo(0.35, 1.1);
          } else cam.punchIn(0.6);
        } else {
          r.text(this.above(me, 3.2), `${c.name} IS OUT`, "#ffb07a", false, true, "out");
          if (this.crowdT <= 0) { this.crowdT = 3; this.sfx("crowd_ooh", 0.3); }
        }
        break;
      }
      case "fall": {
        const c = e.c, edge = m.A.edge;
        this.sfxAt(edge === "water" ? "splash" : edge === "lava" ? "sizzle" : "fall", 0.7, c.x, c.z);
        if (!title && !c.me && c.lastBy?.me) r.text(this.above(me, 3.2), "RING OUT!", "#7affff", true, true, "td");
        break;
      }
      case "boom": {
        const d = Math.hypot(e.x - me.x, e.z - me.z);
        if (!e.c) r.boom(e.x, e.z, e.big);
        this.sfxAt(e.big ? "boom_big" : "boom", e.big ? 1 : 0.75, e.x, e.z);
        if (d < 30 && !title) { cam.kick(clamp(1 - d / 30, 0.15, 0.7)); this.buzz(60); }
        break;
      }
      case "pickup": {
        const c = e.c;
        if (!c.me) { this.sfxAt("tap", 0.2, c.x, c.z); break; }
        const col = { repair: "#3aff7a", nitro: "#3ab8ff", armor: "#ffd23a", power: "#ff4a2a" }[e.k];
        const txt = { repair: "+REPAIR", nitro: "NITRO FULL!", armor: "ARMOR UP!", power: "POWER RAM!" }[e.k];
        this.sfx(`pick_${e.k}` as RbSfx, 0.8);
        r.burst(r.posOf(c, _p), col, 18, 6, 0.14, 4); r.burst(_p, "#ffffff", 8, 4, 0.1, 3);
        if (!title) { r.text(this.above(c), txt, col, true, true, "pick"); this.buzz(25); this.o.onTip?.(`p:${e.k}`); }
        break;
      }
      case "boost":
        if (e.c.me) { this.sfx("boost", 0.8); if (!title) { cam.punchIn(0.5); cam.kick(0.12); this.o.onFlash?.("boost"); } }
        else this.sfxAt("boost", 0.3, e.c.x, e.c.z);
        break;
      case "jump":
        if (!e.c.me) { this.sfxAt("jump", 0.3, e.c.x, e.c.z); break; }
        this.sfx("jump", 0.6); this.jumps++;
        if (this.jumps % 2 === 1 && this.moment(5)) {
          // a drone angle from the side and above
          const c = this.aim(), side = this.jumps % 4 === 1 ? 1 : -1;
          cam.shot({ ...c, yaw: 1.4 * side, pitch: 0.25, dist: 13, look: 3, lift: 0.5, fov: 58 }, 0.25, 0.5);
          cam.shot(c, 0.45, 0); cam.slowMo(0.45, 0.7);
          this.sfx("crowd_cheer", 0.4);
        }
        break;
      case "land": {
        const c = e.c;
        if (c.me) { this.sfx("land", clamp(e.v * 0.06, 0.3, 0.8)); if (e.v > 7 && !title) cam.kick(0.25); }
        else if (e.v >= 12) this.sfxAt("spawn", 0.5, c.x, c.z);
        r.smoke(r.posOf(c, _p).setY(0.4), WORLDS[this.def.w2].floor[1], e.v > 9 ? 3 : 1, 2.2, 0.45, 1);
        break;
      }
      case "slam":
        this.sfxAt("slam", 0.9, e.b.x, e.b.z);
        r.crash(e.b.x, e.b.z, 20, e.a, e.b);
        if (e.a.me && !title) { r.text(this.above(e.b), "AIR SLAM!", "#ffd23a", true, false); cam.kick(0.5); this.sfx("crowd_cheer", 0.6); this.buzz(80); }
        if (e.b.me && !title) { cam.kick(0.5); this.o.onFlash?.("hurt"); this.buzz(80); }
        break;
      case "haz": {
        const c = e.c;
        const snd: Record<string, RbSfx> = { oil: "skid", mud: "skid", fire: "fire", crusher: "crush", spikes: "spikes", ball: "ball", conveyor: "scrape", ring: "fire", rock: "rock" };
        this.sfxAt(snd[e.k] ?? "metal", c.me ? 0.8 : 0.4, c.x, c.z);
        if (!c.me || title) break;
        const why: Record<string, string> = { fire: "BURNING!", crusher: "CRUSHED!", spikes: "SHREDDED!", ball: "WRECKING BALL!", ring: "RING OF FIRE!", rock: "FLATTENED!" };
        if (why[e.k]) r.text(this.above(c), Math.round(e.dmg) >= 1 ? `${why[e.k]} −${Math.round(e.dmg)}` : why[e.k], "#ff5a3a", e.dmg > 20, true, "haz");
        if (e.dmg > 6) { this.o.onFlash?.("hurt"); cam.kick(clamp(e.dmg * 0.015, 0.15, 0.6)); this.buzz(60); }
        this.o.onTip?.(`h:${e.k}`);
        break;
      }
      case "spin":
        this.sfxAt("skid", e.c.me ? 0.7 : 0.35, e.c.x, e.c.z);
        if (e.c.me && !title) { r.text(this.above(e.c), "OIL SLICK!", "#c8c8ff", false, true, "haz"); this.o.onTip?.("h:oil"); }
        break;
      case "spawn":
        this.sfxAt("horn", 0.35, e.c.x, e.c.z, 0.9 + Math.random() * 0.2);
        break;
      case "bomb": {
        if (title) break;
        if (e.c.me) {
          this.sfx("bomb_you", 0.9); this.buzz(120);
          this.setBanner({ title: "YOU'VE GOT THE BOMB!", sub: "Ram another car to pass it on!", color: "#ff3a3a", kind: "info", dur: 2 });
          this.o.onFlash?.("hurt");
        } else if (e.from?.me) {
          this.sfx("bomb_pass", 0.8);
          r.text(this.above(me, 3.2), `PASSED TO ${e.c.name}!`, "#7affa0", true, true, "bomb");
          this.sfx("crowd_cheer", 0.4);
        } else this.sfxAt("bomb_pass", 0.4, e.c.x, e.c.z);
        break;
      }
      case "crown":
        if (title) break;
        if (e.c?.me) { this.sfx("crown_take", 0.7); r.text(this.above(me, 3.4), "YOU'VE GOT THE CROWN!", "#ffd23a", false, true, "crown"); }
        else if (e.c) this.sfxAt("crown_lost", 0.45, e.c.x, e.c.z);
        break;
      case "zone":
        if (title) break;
        this.sfx("zone", 0.7);
        this.setBanner({ title: "THE ZONE MOVED!", sub: "Race to the new crown zone", color: "#ffd23a", kind: "info", dur: 1.8 });
        break;
      case "ring":
        if (title) break;
        this.sfx("ring_fire", 0.85);
        this.setBanner({ title: "RING OF FIRE!", sub: "The arena is closing in. Stay inside the flames!", color: "#ff6a1a", kind: "info", dur: 2.2 });
        this.o.onTip?.("ring");
        break;
      case "rock": {
        const d = Math.hypot(e.x - me.x, e.z - me.z);
        this.sfxAt("rock", 0.7 * clamp(1 - d / 80, 0.2, 1), e.x, e.z);
        r.burst(_p.set(e.x, 0.6, e.z), "#a89078", 14, 7, 0.22, 5); r.smoke(_p, WORLDS[this.def.w2].floor[1], 2, 3, 0.5, 1.2);
        if (d < 25 && !title) cam.kick(0.3);
        break;
      }
      case "lap":
        if (!e.c.me || title) break;
        this.sfx("lap", 0.7);
        if (e.lap < this.def.laps) this.setBanner({ title: `LAP ${e.lap}/${this.def.laps}`, sub: `You're P${me.place}`, color: "#ffffff", kind: "info", dur: 1.6 });
        break;
      case "finish":
        if (e.c.me) this.sfx("finish", 0.8);
        else if (!title) this.sfxAt("finish", 0.3, e.c.x, e.c.z);
        break;
      case "boss": this.onBoss(e.k, e.v, m); break;
      case "part": {
        const c = e.c;
        r.addDebris(c, c.x + Math.sin(c.a) * (e.zone % 4 === 0 ? c.hl : e.zone % 4 === 1 ? -c.hl : 0), c.z + Math.cos(c.a) * (e.zone % 4 === 0 ? c.hl : e.zone % 4 === 1 ? -c.hl : 0), 16 + (e.zone >= 4 ? 8 : 0));
        this.sfxAt("part", c.me ? 0.6 : 0.35, c.x, c.z);
        if (c.me && !title && e.zone >= 4) r.text(this.above(c), `${SIDE_NAMES[e.zone % 4]} SMASHED!`, "#ff8a5a", false, true, "part");
        break;
      }
      case "wave":
        if (title) break;
        this.sfx("horn", 0.6);
        this.setBanner({ title: "NEW WAVE!", sub: `${e.n} more ${e.n > 1 ? "cars drive" : "car drives"} in`, color: "#ffb02e", kind: "info", dur: 1.6 });
        break;
      default: break;
    }
  }
  private onBoss(k: "roar" | "aim" | "charge" | "stun" | "hit" | "down", v: number, m: Match) {
    const r = this.r, cam = this.cam, title = this.phase === "title", B = m.boss;
    if (!B) return;
    switch (k) {
      case "aim":
        this.sfxAt("boss_aim", 0.8, B.x, B.z);
        if (!title) r.text(this.above(m.me, 3.4), "IT'S LINING YOU UP — DODGE!", "#ff4a3a", false, true, "boss");
        this.o.onTip?.("boss");
        break;
      case "charge": this.sfxAt("boss_charge", 0.9, B.x, B.z); if (!title) cam.kick(0.2); break;
      case "stun":
        this.sfxAt("boss_stun", 0.9, B.x, B.z);
        if (title) break;
        this.setBanner({ title: "STUNNED!", sub: "Slam its back or sides now!", color: "#ffd23a", kind: "info", dur: 1.8 });
        this.sfx("crowd_cheer", 0.5);
        if (this.moment(4)) { const c = this.aim(); this.watchCar(B, 1); cam.shot({ ...c, yaw: 2.6, pitch: 0.2, dist: 14, look: 0, lift: 1.5, fov: 54 }, 0.3, 0.4); cam.shot(c, 0.4, 0); cam.slowMo(0.45, 0.8); }
        break;
      case "hit":
        this.sfxAt("boss_hit", 0.85, B.x, B.z);
        if (!title && v > 4) { r.text(this.above(B, 5), `−${Math.round(v)}`, B.stunT > 0 ? "#ffd23a" : "#ffffff", v > 30, false); cam.punchIn(0.4); }
        break;
      default: break;
    }
  }

  private clearStage() {
    if (this.phase === "finish" || this.phase === "title") return;
    const d = this.def, m = this.m, me = m.me;
    this.phase = "finish"; this.phaseT = 0;
    this.barsTo = 1;
    this.cam.clearShots();
    this.watchCar(null, 0);
    const c = this.aim(), side = d.n % 2 ? 1 : -1;
    // the victory orbit: swing round to the front of your car in slow motion, then pull up and away
    this.cam.shot({ ...c, yaw: Math.PI - 0.5 * side, pitch: 0.1, dist: 9, look: 0, lift: 0.6, fov: 52 }, 0.6, 0.9);
    this.cam.shot({ ...c, yaw: Math.PI + 1.1 * side, pitch: 0.42, dist: 20, look: 0, lift: 0.6, fov: 56 }, 1.8, 0.6);
    this.cam.slowMo(0.35, 1.4);
    this.music.duck(3);
    this.sfx("win", 1); this.sfx("crowd_cheer", 0.8);
    this.r.cheer = 1;
    const cash = Math.round(this.cash + 40 + Math.min(1.3, d.d) * 60 + me.takedowns * 10 + (d.type === "boss" ? 150 : 0) + (me.hp / me.max) * 30);
    const time = `${Math.floor(m.time / 60)}:${String(Math.floor(m.time % 60)).padStart(2, "0")}`;
    const res = d.type === "race" ? `P${me.place}` : d.type === "hunt" ? `${me.takedowns}/${d.goal} wrecks` : d.type === "crown" ? "Crown held" : d.type === "survive" ? "Survived" : d.type === "boss" ? "Juggernaut down" : "Last car standing";
    const extra = [me.takedowns ? `${me.takedowns} takedown${me.takedowns > 1 ? "s" : ""}` : "", `${Math.round((me.hp / me.max) * 100)}% car left`].filter(Boolean).join(" · ");
    this.setBanner({ title: "STAGE CLEAR!", sub2: `${res} · ${time}`, sub: `+${cash} scrap${extra ? ` · ${extra}` : ""}`, color: "#ffd23a", kind: "clear", dur: 3.5 });
    const W = WORLDS[d.w];
    for (let i = 0; i < 5; i++) window.setTimeout(() => { if (!this.disposed && this.phase === "finish") this.r.burst(_r.set(me.x + (Math.random() - 0.5) * 8, 4, me.z + (Math.random() - 0.5) * 8), [W.accent, "#ffd23a", me.col, "#ffffff", W.edge][i], 30, 9, 0.16, 7); }, i * 260);
    this.o.onClear?.(d, cash, me.takedowns);
  }
  private failStage() {
    if (this.phase !== "play") return;
    const m = this.m;
    this.phase = "fail"; this.phaseT = 0; this.barsTo = 0.6;
    this.sfx("fail", 0.85); this.cam.kick(0.4); this.music.duck(2.8); this.buzz(200);
    this.o.onFlash?.("fail");
    this.cam.clearShots();
    this.cam.slowMo(0.3, 1.4);
    this.setBanner({ title: m.me.alive ? "STAGE LOST" : "WRECKED!", sub: m.failWhy || "Your car is scrap", sub2: `Restarting stage ${this.def.n}…`, color: "#ff4a3a", kind: "fail", dur: 3 });
  }

  /** a sound from your car (centre) */
  private sfx(k: RbSfx, gain: number, at?: Car, rate = 1) {
    if (at) { this.sfxAt(k, gain, at.x, at.z, rate); return; }
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 60) return;
    this.sndT[k] = now;
    audio.play(rbSound(k), { gain, rate, duck: k === "win" || k === "fail" || k === "boss_down" });
  }
  /** a sound somewhere in the arena: panned round the camera, quieter far away */
  private sfxAt(k: RbSfx, gain: number, x: number, z: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    const cam = this.r.camera, me = this.m.me;
    _r.setFromMatrixColumn(cam.matrixWorld, 0);
    const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    const pan = d < 0.5 ? 0 : clamp(((dx * _r.x + dz * _r.z) / d) * Math.min(1, d / 8), -1, 1) * 0.85;
    const far = clamp(1 - d / 110, 0.12, 1);
    audio.play(rbSound(k), { gain: gain * far, pan, rate });
  }

  hud(): Hud {
    const m = this.m, d = this.def, me = m.me;
    const rivals = m.cars.filter((c) => !c.me);
    const pips: Pip[] = rivals.filter((c) => !c.out || !c.alive).slice(-12).map((c) => ({ col: c.col, hp: Math.round(clamp(c.hp / c.max, 0, 1) * 20) / 20, alive: c.alive && !c.out, boss: c.boss }));
    const left = m.rivalsLeft;
    // the crown: you vs the best rival
    let crown: Hud["crown"] = null;
    if (d.type === "crown") {
      let best: Car | null = null;
      for (const c of rivals) if (!best || c.crown > best.crown) best = c;
      crown = { me: Math.floor(me.crown * 10) / 10, best: Math.floor((best?.crown ?? 0) * 10) / 10, bestName: best?.name ?? "", owner: m.crown.owner ? (m.crown.owner.me ? "me" : "rival") : "none" };
    }
    let bomb: Hud["bomb"] = null;
    if (d.type === "bomb") { const c = m.cars.find((q) => q.bomb && q.alive && !q.out); if (c) bomb = { me: c.me, t: Math.ceil(m.bomb.t * 10) / 10, name: c.name }; }
    const B = m.boss;
    const rv = d.type === "duel" ? rivals[0] : null;
    // the radar: everything within reach, turned so your nose points up
    const R = 55, ca = Math.cos(me.a), sa = Math.sin(me.a);
    const blips: Blip[] = [];
    const put = (x: number, z: number, k: Blip["k"]) => {
      const dx = x - me.x, dz = z - me.z;
      // forward (sin a, cos a) → up; right (−cos a, sin a) → +x
      let fx = (dx * -ca + dz * sa) / R, fy = -(dx * sa + dz * ca) / R;
      const l = Math.hypot(fx, fy); if (l > 1) { fx /= l; fy /= l; }
      blips.push({ x: Math.round(fx * 50) / 50, y: Math.round(fy * 50) / 50, k });
    };
    const hunter = m.hunter;
    for (const c of rivals) if (c.alive && !c.out) put(c.x, c.z, c.boss ? "boss" : c.bomb ? "bomb" : c === hunter ? "hunter" : me.ai.target === c ? "target" : "car");
    for (const p of m.pickups) if (p.on && p.k === "repair") put(p.x, p.z, "pick");
    if (d.type === "crown") put(m.crown.x, m.crown.z, "zone");
    return {
      n: d.n, title: d.title, world: worldLabel(d), type: d.type, typeName: TYPE_NAME[d.type], typeIcon: TYPE_ICON[d.type], goal: this.goal(), remix: d.remix,
      hp: Math.round(clamp(me.hp / me.max, 0, 1) * 100) / 100, hpLow: me.hp / me.max < 0.25, fuel: Math.round(me.fuel * 40) / 40, boosting: me.boosting,
      kmh: Math.round(Math.hypot(me.vx, me.vz) * 3.6), armor: me.armorT > 0, power: me.powerT > 0,
      left, field: rivals.length, pips, takedowns: me.takedowns, target: d.goal,
      clock: d.type === "hunt" || d.type === "survive" ? Math.max(0, Math.ceil(m.clock)) : -1,
      crown, bomb, place: me.place, lap: Math.min(d.laps, me.lap + 1), laps: d.laps,
      boss: B ? { name: d.bossName, hp: Math.round(clamp(B.hp / B.max, 0, 1) * 100) / 100, stun: B.stunT > 0, charging: m.bossAi.phase === "aim" || m.bossAi.phase === "charge" } : null,
      rival: rv ? { name: rv.name, hp: Math.round(clamp(rv.hp / rv.max, 0, 1) * 100) / 100 } : null,
      hunted: !!hunter, ring: m.ring.on, radar: blips, radarR: R,
      phase: this.phase, auto: this.autoAll, reverse: me.thr < 0 && me.alive,
    };
  }
  /** the autopilot is driving (preview clips): no tips */
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.m.auto = on; this.m.immortal = on; }
  get carName() { return CARS[clamp(this.o.car(), 0, CARS.length - 1)].name; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.engine.dispose();
    this.r.dispose();
    const g = window as unknown as { __rustbowl?: RbSession };
    if (g.__rustbowl === this) delete g.__rustbowl;
  }
}
