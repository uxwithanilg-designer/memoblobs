// Orbit Up — the session: the loop, the stage flow, the camera direction and the sound.
// A stage opens with a drone shot sweeping in from in front of your planet and settling behind it, with a banner
// naming the stage, its galaxy and its bonus challenge. Every sector starts at a checkpoint ring (saved: leave and come
// back, you start there with the level you had). A guardian waiting at the end of a sector gets a slow reveal shot and
// a warning; evolving gets a slow-motion orbit; big gulps punch in; jumps cut to a low side angle; the Star Tower gets
// a wide shot as you smash its walls. Hits cost a heart; falling off costs a heart and puts you back at the last ring;
// out of hearts, back to the last guardian gate. The road speeds up every sector (SPEED UP!) to its top speed; the
// camera widens and speed streaks fly past as it does. Clear the tower: STAGE CLEAR,
// then the next stage starts by itself with a "Stage N started" banner. No menus between stages. Every sound is
// panned by where it happens on the road; the music changes song every few sectors and goes darker at bosses.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import type * as THREE from "three";
import { OrbitCam, type Aim } from "./camera";
import { Rng, clamp, hash } from "./core";
import { GALAXIES, type Band } from "./galaxies";
import { frameAt, type Frame, type Obj, type SectorKind } from "./level";
import { OrbitMusic } from "./music";
import { short } from "./planets";
import { Orbit3D } from "./render3d";
import type { Checkpoint } from "./save";
import { CHALLENGE_INFO, stageDef, stageLabel, type StageDef } from "./stages";
import { MAX_HEARTS, TIER_NAMES, World, type WEvent } from "./world";

export const ORBIT_SFX = ["tap", "dust", "gulp", "gulp_big", "bump", "evolve", "ring", "gate_good", "gate_bad", "pad", "jump", "land", "smash", "crack", "comet", "power", "shield", "cgate", "drain", "pass", "fall", "fail", "guardian", "roar", "meteor", "tower", "block", "block_fail", "clear", "next", "whoosh", "start", "select", "restart", "respawn", "bonus", "amb_hum", "amb_chime", "amb_comet", "amb_wind", "heart", "hurt", "bumper", "speedup", "whistle", "impact", "gust", "out"] as const;
export type OrbitSfx = (typeof ORBIT_SFX)[number];
export const orbitSound = (k: OrbitSfx) => `a:orbit_${k}` as Sound;

export const KIND_NAME: Record<SectorKind, string> = {
  highway: "Stardust Highway", field: "Planet Field", gates: "Gate Run", spinners: "Spinner Alley", bars: "Barrier Belt", warp: "Warp Lane",
  jumps: "Jump Gaps", pendulums: "Pendulum Pass", ice: "Ice Tunnels", narrow: "Narrow Orbit", rollers: "Rolling Moons", void: "Black Hole Belt",
  moons: "Moon Swarm", flares: "Solar Flares", colors: "Colour Gates", pits: "Pothole Run", split: "Split Road", wind: "Solar Wind",
  bumpers: "Bumper Belt", asteroids: "Asteroid Rain", guardian: "Guardian Gate", boss: "Boss Arena",
};
export const KIND_TIP: Partial<Record<SectorKind, { icon: string; text: string }>> = {
  gates: { icon: "🚪", text: "Gates: roll through the side with the bigger number. Red ones take levels away." },
  spinners: { icon: "🌀", text: "Spinning arms knock levels off you. Roll through when the gap comes round." },
  bars: { icon: "🧱", text: "Barriers and sliders block the road. Steer round them." },
  warp: { icon: "⚡", text: "Warp pads boost your speed. Hold your line!" },
  jumps: { icon: "🛹", text: "Ramps launch you over gaps in the road. Land back on it!" },
  pendulums: { icon: "🪨", text: "Swinging rocks: wait for the gap, then go." },
  ice: { icon: "🧊", text: "Ice walls show a level. Be at least that big to smash through for a bonus." },
  narrow: { icon: "〰️", text: "A narrow road with no rails. Stay in the middle." },
  rollers: { icon: "🌕", text: "Moons roll down the road at you. Swallow the green ones, dodge the red ones." },
  void: { icon: "🕳️", text: "Black holes pull you in and drain your level. Steer wide round them." },
  moons: { icon: "🌙", text: "Moons orbit round a point. Swallow the small ones as they swing past." },
  flares: { icon: "🔥", text: "Solar flares burst from the vents. Cross while they are dark." },
  colors: { icon: "🎨", text: "Colour gates paint your planet. Only stardust of your colour helps you grow." },
  pits: { icon: "🕳️", text: "Holes in the road! Steer round the dark pits or you drop into space." },
  split: { icon: "🔀", text: "The road splits round a hole. Read the tags early and pick your lane." },
  wind: { icon: "💨", text: "Solar wind! When the arrows light up, a gust shoves you sideways. Steer against it." },
  bumpers: { icon: "🔴", text: "Bumpers bounce you sideways. Mind the edges: no rails here." },
  asteroids: { icon: "☄️", text: "Asteroid rain! Rocks land on the red shadows. Get out of the way." },
  guardian: { icon: "👾", text: "A guardian waits at the end of this sector. Be bigger than its level to swallow it." },
  boss: { icon: "☄️", text: "Boss arena! The boss throws meteors at you. Swallow the small ones to grow." },
};
const SISTER: Record<Band, Band> = {
  citypop: "funk", lofi: "jazz", funk: "citypop", surf: "latin", jazz: "swing", bossa: "lofi", synthwave: "electro", country: "folk", folk: "baroque",
  spooky: "space", bubble: "jingle", baroque: "folk", space: "synthwave", latin: "bossa", jingle: "bubble", tribal: "latin", electro: "synthwave", swing: "jazz", epic: "space",
};
const COL_NAME = ["", "PINK!", "BLUE!"];
const POWER_TEXT = { magnet: "MAGNET!", shield: "SHIELD!", giant: "GIANT!" } as const;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info"; dur: number; id: number }
export type Phase = "title" | "intro" | "play" | "fail" | "tower" | "clear" | "warp";
export interface Hud {
  n: number; title: string; galaxy: string; level: number; tier: number; tierName: string;
  sector: number; sectors: number; prog: number; kind: string;
  chIcon: string; chText: string; chNow: number; chTarget: number; chDone: boolean; chBroken: boolean;
  power: "magnet" | "shield" | "giant" | null; powerT: number;
  guard: { name: string; L: number; ok: boolean; boss: boolean } | null;
  phase: Phase; boss: boolean; auto: boolean;
  hearts: number; maxHearts: number;
  /** speed in km/h, how far from the stage's start speed to its top (0..1), at the top */
  kmh: number; speedK: number; topSpeed: boolean;
}
export interface SessionOpts {
  stage: number; title: boolean;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onBars?: (k: number) => void;
  onClear?: (def: StageDef, coins: number, w: World, rows: number) => void;
  onStageStart?: (def: StageDef) => void;
  onCheckpoint?: (cp: Checkpoint) => void;
  onSector?: (kind: SectorKind) => void;
  /** a screen flash: hurt (red), heart (pink), out of hearts */
  onFlash?: (kind: "hurt" | "heart" | "out") => void;
}

const _f: Frame = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, bank: 0, yaw: 0 };

export class OrbitSession {
  private host: HTMLElement;
  readonly r: Orbit3D;
  readonly cam = new OrbitCam();
  private music = new OrbitMusic();
  world!: World;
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
  private ambT = 4;
  private keys = 0;
  private announced = new Set<number>();
  private songK = -1;
  private chDone = false;
  private jumps = 0;
  private topShown = false;
  private failOut = false;
  private tag: HTMLElement | null = null; private tagLevel = -1; private tagX = -1; private tagY = -1; private tagOn = false;
  private looker = { look: (ball: THREE.Vector3, yaw: number) => this.cam.update(this.realDt, ball, yaw, this.aim()) };

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new Orbit3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __orbit?: OrbitSession }).__orbit = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }
  /** the level number that floats over your planet (a DOM element the app owns) */
  setBallTag(el: HTMLElement | null) { this.tag = el; this.tagLevel = -1; this.tagOn = false; }

  // ---------------------------------------------------------------- framing
  /** the chase shot: behind and above your planet, far enough back to see the whole road */
  aim(): Aim {
    const w = this.world, r = w.r, a = this.r.aspect, portrait = a < 0.85;
    const fast = clamp((w.v - 16) / 18, 0, 1);
    const fov = (portrait ? 66 : 56) + fast * 7 + (w.boost > 0 ? 7 : 0);
    const hh = Math.atan(Math.tan((fov * Math.PI) / 360) * a);
    const fit = (w.W / 2 + 1.4) / Math.tan(hh);
    let dist = Math.max(portrait ? 8.5 + r * 5.5 : 6.8 + r * 5.2, fit * (portrait ? 0.78 : 0.62));
    let yaw = clamp(-w.u * 0.025, -0.14, 0.14), pitch = (portrait ? 0.4 : 0.3) - fast * 0.04, look = 9 + r * 4 + fast * 5, lift = r * 0.55;
    if (this.phase === "title") { yaw = 0.55 + Math.sin(performance.now() / 5200) * 0.5; pitch = 0.3; dist *= 1.05; }
    if (this.phase === "tower" || this.phase === "clear" || this.phase === "warp") { yaw = 0.62; pitch = 0.26; dist *= 1.55; look = 7; lift = 2.4; }
    if (this.phase === "fail") { pitch = 0.7; dist *= 1.25; look = 2; }
    return { yaw, pitch, dist, look, lift, fov };
  }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false, cp: Checkpoint | null = null) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, 0);
    const w = this.world;
    if (title) {
      const sec = Math.min(2, w.L.sectors.length - 1);
      w.restoreRing(sec, Math.max(1, Math.round(w.L.sectors[sec].E0)));
    } else if (cp && cp.stage === n && cp.sector > 0) {
      // level 0: the level the stage expects at that ring (the preview clips start mid-stage)
      const sec = Math.min(cp.sector, w.L.sectors.length - 1);
      w.restoreRing(sec, cp.level > 0 ? cp.level : Math.max(1, Math.round(w.L.sectors[sec].E0)), cp, cp.hearts, cp.gate);
    }
    w.auto = title || this.autoAll; w.immortal = title || this.autoAll;
    if (w.auto) w.setSkill(title ? 0.85 : 1, d.n);
    this.r.setWorld(w);
    this.announced.clear(); this.chDone = false; this.jumps = 0; this.topShown = false; this.failOut = false;
    for (const S of w.L.sectors) if (S.i < w.sector) this.announced.add(S.i);
    this.songK = -1;
    this.song(title ? "title" : null);
    this.cam.clearShots();
    frameAt(w.L, w.s, _f); this.cam.snapHeading(_f.yaw);
    this.keys = 0;
    if (title) { this.phase = "title"; w.active = true; this.cam.cut({ ...this.aim() }); this.setBanner(null); this.barsTo = 0; return; }
    // the drone shot: high above the road looking down it, swooping down behind your planet
    const chase = this.aim();
    const side = d.n % 2 ? 1 : -1;
    this.cam.cut({ yaw: 0.95 * side, pitch: 0.7, dist: 30, look: 14, lift: 0, fov: 54 });
    this.cam.shot({ yaw: 0.42 * side, pitch: 0.3, dist: chase.dist * 1.15, look: 14, lift: 1, fov: 56 }, 1.7, 0.1);
    this.cam.shot(chase, 0.9, 0);
    w.active = false;
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  /** a new song: every 4 sectors, a darker take for the boss arena */
  private song(force: "title" | null) {
    const d = this.def, w = this.world;
    const last = w.L.sectors[w.L.sectors.length - 1];
    const boss = !!d.boss && w.sector === last.i;
    const k = force ? -2 : boss ? 999 : Math.floor(w.sector / 4);
    if (k === this.songK) return;
    this.songK = k;
    const G = GALAXIES[k % 2 && d.remix ? d.gal2 : d.gal];
    const rr = new Rng(hash(d.n, k, 77));
    const band = k >= 0 && k % 2 === 1 ? SISTER[G.music.band] : G.music.band;
    this.music.play({ seed: hash(d.n, k + 5, 0x0b17), band: boss ? "epic" : band, root: G.music.root + rr.pick([0, 2, -3, 5, -2]), mode: boss ? "hmin" : G.music.mode, bpm: G.music.bpm + rr.int(-6, 8) + (boss ? 12 : 0), mood: force ?? (boss ? "boss" : "play") });
  }
  private extra(d: StageDef) { return d.eclipse ? " · Eclipse: low light" : d.lowGrav ? " · Low gravity" : ""; }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.boss ? "BOSS STAGE!" : `STAGE ${n} STARTED`, sub2: `${stageLabel(d)} · ${d.title}${this.extra(d)}`, sub: this.chLine(), color: d.boss ? "#ff6a7a" : "#7affe0", kind: "start", dur: 3.8 });
    this.sfx("next", 0.8);
  }
  start(n: number, cp: Checkpoint | null = null) {
    this.load(n, false, cp);
    const d = this.def, back = !!cp && cp.stage === n && cp.sector > 0;
    this.setBanner({ title: back ? `SECTOR ${this.world.sector + 1}` : `STAGE ${n}`, sub2: back ? `Stage ${n} · welcome back!` : `${stageLabel(d)} · ${d.title}${this.extra(d)}`, sub: this.chLine(), color: d.boss ? "#ff6a7a" : "#ffd84a", kind: "start", dur: 3.8 });
    this.sfx("start", 0.7);
  }
  private chLine() {
    const d = this.def, info = CHALLENGE_INFO[d.challenge];
    return `${info.icon} Bonus: ${info.text(this.chTarget())}`;
  }
  private chTarget() { return this.def.challenge === "level" ? this.world.L.levelTarget : this.def.target; }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }

  // ---------------------------------------------------------------- input
  /** a horizontal drag (CSS px): moves your planet across the road */
  steer(dx: number) {
    if (this.phase !== "play" && this.phase !== "intro") return;
    const w = this.world;
    const ref = Math.min(this.host.clientWidth || 400, 560);
    w.uT += (dx / ref) * w.W * 1.25;
  }
  /** arrow keys / A D: -1, 0, 1 */
  key(dir: number) { this.keys = dir; }
  pause(on: boolean) { this.paused = on; if (!on) this.last = performance.now(); }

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
    this.r.render(this.world, this.cam, dt * this.cam.slow, this.looker);
    this.placeTag();
  };

  private placeTag() {
    const el = this.tag; if (!el) return;
    const b = this.r.ballScreen, w = this.world;
    const on = b.on && this.phase !== "title" && this.phase !== "intro" && !(w.falling && w.h < -1);
    if (on !== this.tagOn) { this.tagOn = on; el.style.opacity = on ? "1" : "0"; }
    if (!on) return;
    const x = Math.round(b.x), y = Math.round(b.y - 4);
    if (x !== this.tagX || y !== this.tagY) { this.tagX = x; this.tagY = y; el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; }
    if (w.level !== this.tagLevel) { this.tagLevel = w.level; el.textContent = short(w.level); }
  }

  private update(dt: number, realDt: number) {
    const w = this.world;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy) { this.phase = "play"; this.barsTo = 0; w.active = true; }
        break;
      case "fail":
        if (this.phaseT > (this.failOut ? 2.9 : 2.1)) {
          const back = this.failOut;
          w.respawn(); w.active = true;
          if (back) { this.songK = -1; this.setBanner({ title: `SECTOR ${w.sector + 1}`, sub2: "Back at the guardian gate", sub: `${"❤️".repeat(w.hearts)} Fresh hearts. You can do it!`, color: "#ffd84a", kind: "info", dur: 2.4 }); }
          this.phase = "play"; this.cam.clearShots(); this.barsTo = 0;
          for (const S of w.L.sectors) if (S.i >= w.sector) this.announced.delete(S.i);
          frameAt(w.L, w.s, _f); this.cam.snapHeading(_f.yaw);
          this.sfx("respawn", 0.6);
          this.r.burst(this.r.ballPos, "#ffffff", 16, 4, 0.1, 2);
        }
        break;
      case "clear": if (this.phaseT > 3.6) { this.phase = "warp"; this.phaseT = 0; this.sfx("whoosh", 0.6); this.barsTo = 1; } break;
      case "warp": if (this.phaseT > 0.45) { this.nextStage(); return; } break;
    }
    if (this.paused) return;
    if (this.phase === "title" && w.done) { this.load(this.def.n, true); return; }
    // steering by keys
    if (this.keys && this.phase === "play") w.uT += this.keys * 9 * dt;
    if (this.phase !== "warp" && this.phase !== "clear") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) { w.step(1 / 60); this.acc -= 1 / 60; steps++; this.events(); if (this.disposed || this.world !== w) return; }
      if (steps === 4) this.acc = 0;
    } else this.events();
    // a guardian or boss waiting at the end of this sector: the reveal
    const S = w.L.sectors[w.sector];
    if (S?.guard && S.guard.alive && !this.announced.has(S.i) && w.s > S.guard.s - 85 && (this.phase === "play" || this.phase === "title")) {
      this.announced.add(S.i);
      if (this.phase === "play") this.reveal(S.guard);
    }
    if (this.phase === "play") this.song(null);
    // letterbox bars
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // space around you
    this.ambT -= realDt;
    if (this.ambT <= 0) {
      this.ambT = 4 + Math.random() * 6;
      const k = (["amb_hum", "amb_chime", "amb_comet", "amb_wind", "amb_chime"] as const)[Math.floor(Math.random() * 5)];
      if (this.phase !== "title") audio.play(orbitSound(k), { gain: 0.12 + Math.random() * 0.08, pan: (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.5), rate: 0.9 + Math.random() * 0.2 });
    }
    // the bonus challenge
    if (!this.chDone && this.phase === "play" && this.chNow() >= this.chTarget() && this.def.challenge !== "careful" && this.def.challenge !== "smash") {
      this.chDone = true;
      this.sfx("bonus", 0.7);
      this.setBanner({ title: "BONUS DONE!", sub: `${CHALLENGE_INFO[this.def.challenge].icon} ${CHALLENGE_INFO[this.def.challenge].text(this.chTarget())}`, color: "#ffd84a", kind: "info", dur: 2.2 });
    }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.12;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  private reveal(g: Obj) {
    const w = this.world, ok = w.level >= g.L, boss = g.k === "boss";
    this.sfx("roar", 0.8, g.u);
    this.setBanner({
      title: boss ? "BOSS AHEAD!" : "GUARDIAN AHEAD",
      sub2: `${g.name} · level ${short(g.L)}`,
      sub: ok ? "You're big enough. Swallow it!" : `Grow past ${short(g.L)} before you reach it!`,
      color: ok ? "#7affa0" : "#ff6a7a", kind: "info", dur: 2.8,
    });
    if (!this.cam.busy) {
      const c = this.aim();
      this.cam.shot({ yaw: 0.22, pitch: 0.2, dist: c.dist * 0.9, look: 40, lift: 2.6, fov: 48 }, 0.6, 0.9);
      this.cam.slowMo(0.55, 1.3);
    }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const w = this.world;
    if (!w.events.length) return;
    const list = w.events.splice(0);
    for (const e of list) { this.onEvent(e, w); if (this.world !== w) return; }
  }
  private buzz(ms: number) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private onEvent(e: WEvent, w: World) {
    const r = this.r, cam = this.cam, title = this.phase === "title", ball = r.ballPos, G = GALAXIES[this.def.gal];
    const top = (k = 1.4) => r.at(w.s + 1, w.u, w.h + w.r * 2 + k);
    switch (e.t) {
      case "dust":
        if (e.wrong) { this.sfx("gate_bad", 0.35, e.g.u); r.text(top(), "WRONG COLOUR", "#ff6a7a"); }
        else { this.sfx("dust", 0.2, e.g.u, 1 + Math.min(0.9, e.chain * 0.03)); if (e.chain % 3 === 0) r.burst(r.at(e.g.s, e.g.u, e.g.h + 0.4), G.dust, 2, 2, 0.08, 4); if (e.chain > 0 && e.chain % 25 === 0) r.text(top(), `x${e.chain} STARDUST`, "#bfefff"); }
        break;
      case "gulp": {
        const p = r.at(e.o.s, e.o.u, 0.6);
        this.sfx(e.big ? "gulp_big" : "gulp", e.big ? 0.8 : 0.5, e.o.u, 0.92 + Math.random() * 0.16);
        r.burst(p, G.planets[e.o.style % G.planets.length], e.big ? 22 : 12, e.big ? 6 : 4, 0.14, 8);
        r.text(top(), `+${short(e.o.L)}`, "#7affa0", e.big);
        if (e.big && !title) { cam.punchIn(0.55); cam.kick(0.14); if (!cam.busy) cam.slowMo(0.5, 0.28); }
        break;
      }
      case "bump":
        this.sfx(e.shield ? "shield" : "bump", 0.7, e.o?.u);
        r.burst(ball, e.shield ? "#7affff" : "#ff4a6a", 12, 4, 0.1, 6);
        if (!e.shield) {
          this.sfx("hurt", 0.75, e.o?.u);
          r.text(top(), `-1 ❤ · -${short(e.lost)}`, "#ff6a7a", true);
          if (!title) { cam.kick(0.55); this.buzz(60); this.o.onFlash?.("hurt"); }
        } else r.text(top(), "BLOCKED!", "#7affff");
        break;
      case "heart":
        this.sfx("heart", 0.8, e.o.u);
        r.burst(r.at(e.o.s, e.o.u, Math.max(0.6, e.o.a)), "#ff4a8a", 22, 5, 0.13, 3);
        r.text(top(), e.full ? `+${short(e.bonus)}` : "+1 ❤", "#ff7ab0", true);
        if (!title && !e.full) this.o.onFlash?.("heart");
        break;
      case "bumper": this.sfx("bumper", 0.7, e.o.u, 0.9 + Math.random() * 0.2); r.burst(r.at(e.o.s, e.o.u, 0.8), "#ff5ad0", 10, 4, 0.1, 4); if (!title) cam.kick(0.18); break;
      case "whistle": this.sfx("whistle", 0.45, e.o.u); break;
      case "impact":
        this.sfx("impact", e.near ? 0.8 : 0.45, e.o.u);
        r.burst(r.at(e.o.s, e.o.u, 0.4), "#ffb070", 16, 6, 0.14, 9); r.burst(r.at(e.o.s, e.o.u, 0.3), "#8a6a5a", 10, 4, 0.18, 12);
        if (e.near && !title) cam.kick(0.3);
        break;
      case "gust": this.sfx("gust", 0.6, (e.o.c > 0 ? -1 : 1) * 4 + w.u); if (!title) r.text(top(), e.o.c > 0 ? "WIND ▶" : "◀ WIND", "#bfefff"); break;
      case "speed":
        if (title) break;
        this.sfx("speedup", 0.6);
        if (e.top && !this.topShown) { this.topShown = true; r.text(top(1.8), `TOP SPEED ${Math.round(e.v * 3.6)} km/h!`, "#ffd84a", true); }
        else r.text(top(1.8), "SPEED UP!", "#ffd84a", true);
        cam.kick(0.12);
        break;
      case "evolve": {
        this.sfx("evolve", 0.85);
        r.burst(ball, "#ffffff", 30, 7, 0.14, 2); r.burst(ball, G.dust, 20, 5, 0.12, 2);
        if (title) break;
        this.setBanner({ title: `${TIER_NAMES[e.tier].toUpperCase()}!`, sub: "Your planet evolved", color: "#7ad8ff", kind: "info", dur: 2.0 });
        if (!cam.busy) {
          const c = this.aim();
          cam.shot({ yaw: 2.1, pitch: 0.16, dist: Math.max(5.5, c.dist * 0.62), look: -1.5, lift: w.r * 0.35, fov: 52 }, 0.5, 0.65);
          cam.slowMo(0.33, 1.15);
        }
        this.music.duck(1.6);
        break;
      }
      case "ring":
        if (title || e.sector === 0) break;
        this.sfx("ring", 0.6);
        r.burst(top(0.5), G.dust, 14, 5, 0.1, 3);
        {
          const S = w.L.sectors[e.sector];
          if (this.bannerDur <= 0 || this.bannerT > 1.2) this.setBanner({ title: `SECTOR ${e.sector + 1}/${w.L.sectors.length}`, sub2: KIND_NAME[S.kind], sub: `${e.sector % 5 === 0 ? "Guardian gate" : "Checkpoint"} saved · ${Math.round(S.v * 3.6)} km/h`, color: "#bfefff", kind: "info", dur: 1.8 });
          const s = w.ringSnap, g = w.gateSnap;
          if (!this.autoAll) this.o.onCheckpoint?.({ stage: this.def.n, sector: e.sector, level: s.level, gulps: s.gulps, dust: s.dust, comets: s.comets, bumps: s.bumps, hearts: w.hearts, gate: { sector: g.sector, level: g.level } });
          this.o.onSector?.(S.kind);
        }
        break;
      case "gate":
        this.sfx(e.good ? "gate_good" : "gate_bad", 0.6, w.u);
        r.text(top(), e.text, e.good ? "#7affa0" : "#ff6a7a", true);
        r.burst(ball, e.good ? "#7affa0" : "#ff6a7a", 12, 4, 0.1, 4);
        break;
      case "pad": this.sfx("pad", 0.6); r.text(top(), "WARP!", "#ffd84a"); if (!title) cam.kick(0.12); break;
      case "jump":
        this.sfx("jump", 0.5); this.jumps++;
        if (!title && !cam.busy && this.jumps % 2 === 1) { const c = this.aim(); cam.shot({ yaw: 1.4 * (this.jumps % 4 === 1 ? 1 : -1), pitch: 0.12, dist: c.dist * 0.85, look: 4, lift: 0.6, fov: 58 }, 0.35, 0.45); cam.slowMo(0.6, 0.6); }
        break;
      case "land": this.sfx("land", e.hard ? 0.7 : 0.4); if (e.hard && !title) cam.kick(0.25); r.burst(r.at(w.s, w.u, 0.1), "#ffffff", e.hard ? 10 : 4, 3, 0.08, 6); break;
      case "smash": this.sfx("smash", 0.8); r.burst(ball, "#bfefff", 26, 7, 0.14, 8); r.text(top(), "SMASH!", "#bfefff", true); if (!title) cam.kick(0.3); break;
      case "crack": this.sfx("crack", 0.7); r.text(top(), "TOO SMALL!", "#ff6a7a", true); break;
      case "comet": this.sfx("comet", 0.6, e.o.u); r.burst(r.at(e.o.s, e.o.u, 1), "#ffd23f", 18, 5, 0.12, 4); r.text(top(), `+${short(e.o.L)}`, "#ffd23f", true); break;
      case "power": this.sfx("power", 0.7, e.o.u); r.burst(ball, "#7affff", 16, 5, 0.12, 3); r.text(top(), POWER_TEXT[e.p], "#7affff", true); break;
      case "cgate": this.sfx("cgate", 0.6); if (e.col) r.text(top(), COL_NAME[e.col], e.col === 1 ? "#ff4a8a" : "#3ad0ff", true); break;
      case "drain": this.sfx("drain", 0.45, e.o.u); break;
      case "pass": this.sfx("pass", 0.28, e.o.u, 0.9 + Math.random() * 0.25); break;
      case "fall": this.sfx("fall", 0.6); break;
      case "fail":
        if (title) break;
        this.phase = "fail"; this.phaseT = 0; this.barsTo = 0.5; this.failOut = e.out;
        this.sfx(e.out ? "out" : "fail", 0.85); cam.kick(0.4); this.music.duck(e.out ? 3.2 : 2.4); this.buzz(e.out ? 300 : 120);
        if (e.out) {
          this.o.onFlash?.("out");
          this.setBanner({ title: "OUT OF HEARTS!", sub: e.why === "Out of hearts!" ? "Every hit costs a heart. Collect ❤ on the road!" : e.why, sub2: `Back to the guardian gate · sector ${w.gateSnap.sector + 1}`, color: "#ff6a7a", kind: "start", dur: 2.9 });
        } else {
          this.o.onFlash?.("hurt");
          this.setBanner({ title: "OOPS! -1 ❤", sub: e.why, sub2: `${e.hearts} ${e.hearts === 1 ? "heart" : "hearts"} left · back to the last ring`, color: "#ff6a7a", kind: "info", dur: 2.1 });
        }
        break;
      case "guardian":
        this.sfx("guardian", 0.9, e.o.u);
        r.burst(r.at(e.o.s, e.o.u, 1.5), "#ffd23f", 34, 8, 0.16, 6); r.burst(ball, "#ffffff", 20, 6, 0.12, 4);
        if (title) break;
        cam.punchIn(0.7); cam.kick(0.3); if (!cam.busy) cam.slowMo(0.4, 0.8);
        this.setBanner({ title: e.o.k === "boss" ? "BOSS DEFEATED!" : "GUARDIAN DOWN!", sub: `You swallowed ${e.o.name} · +1 ❤`, color: "#ffd84a", kind: "info", dur: 2.2 });
        break;
      case "meteor": this.sfx("meteor", 0.45, e.o.u); break;
      case "tower":
        if (title) break;
        this.phase = "tower"; this.phaseT = 0; this.barsTo = 0.6;
        this.sfx("tower", 0.8);
        this.setBanner({ title: "STAR TOWER!", sub: "Smash through as many crystal walls as you can", color: "#ff9af0", kind: "start", dur: 2.4 });
        break;
      case "block": {
        const rowS = w.L.towerS + 6 + e.i * 4.2;
        if (e.ok) {
          this.sfx("block", 0.8, 0, 1 + e.i * 0.06);
          r.burst(r.at(rowS, 0, 1.2), e.i % 2 ? "#ff3a8a" : "#c03aff", 26, 7, 0.16, 9);
          r.text(r.at(rowS, 0, 3.2), short(w.L.tower[e.i]), "#ffffff", true, false);
          if (!title) { cam.kick(0.25); cam.punchIn(0.3); }
        } else { this.sfx("block_fail", 0.8); if (!title) cam.kick(0.35); }
        break;
      }
      case "towerEnd":
        if (title) break;
        this.clearStage(e.rows);
        break;
      default: break;
    }
  }

  private chNow(): number {
    const w = this.world;
    switch (this.def.challenge) {
      case "gulp": return w.gulps;
      case "dust": return w.dust;
      case "comets": return w.comets;
      case "level": return w.level;
      case "careful": return w.bumps;
      case "smash": return w.towerRow;
    }
  }
  private chOk() {
    const c = this.def.challenge, t = this.chTarget(), now = this.chNow();
    return c === "careful" ? now <= t : now >= t;
  }

  private clearStage(rows: number) {
    if (this.phase === "clear" || this.phase === "title") return;
    const d = this.def, w = this.world, ok = this.chOk();
    this.phase = "clear"; this.phaseT = 0;
    this.barsTo = 1;
    const c = this.aim();
    this.cam.clearShots();
    this.cam.shot({ yaw: 1.5, pitch: 0.3, dist: c.dist * 0.85, look: 4, lift: 2, fov: 56 }, 1.4, 0);
    this.cam.shot({ yaw: 2.9, pitch: 0.36, dist: c.dist * 0.9, look: 2, lift: 2, fov: 56 }, 1.6, 0.6);
    this.music.duck(3);
    this.sfx("clear", 1);
    const coins = 8 + Math.round(Math.min(1.3, d.d) * 12) + rows * 2 + (ok ? 15 : 0) + (d.boss ? 25 : 0);
    this.setBanner({ title: "STAGE CLEAR!", sub2: `Star Tower ${rows}/${w.L.tower.length} · level ${short(w.level)}`, sub: `+${coins} coins${ok ? ` · ${CHALLENGE_INFO[d.challenge].icon} bonus done` : ""}`, color: "#ffd84a", kind: "clear", dur: 3.4 });
    for (let i = 0; i < 4; i++) window.setTimeout(() => { if (!this.disposed && this.phase === "clear") this.r.burst(this.r.at(w.s + 2, (Math.random() - 0.5) * 6, 3), ["#ffd23f", "#ff4a8a", "#3ad0ff", "#7affa0"][i], 30, 8, 0.14, 7); }, i * 300);
    this.o.onClear?.(d, coins, w, rows);
  }

  private sfx(k: OrbitSfx, gain: number, u?: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < (k === "dust" ? 35 : 50)) return;
    this.sndT[k] = now;
    const pan = u === undefined ? 0 : clamp((u - this.world.u) / 5, -1, 1) * 0.85;
    audio.play(orbitSound(k), { gain, pan, rate, duck: k === "clear" || k === "fail" || k === "evolve" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, info = CHALLENGE_INFO[d.challenge], L = w.L;
    const S = L.sectors[w.sector], g = S?.guard && S.guard.alive ? S.guard : null;
    const t = this.chTarget(), now = this.chNow();
    return {
      n: d.n, title: d.title, galaxy: stageLabel(d), level: w.level, tier: w.tier, tierName: TIER_NAMES[w.tier],
      sector: Math.min(w.sector + 1, L.sectors.length), sectors: L.sectors.length, prog: Math.round(clamp(w.s / L.towerS, 0, 1) * 200) / 200, kind: S ? KIND_NAME[S.kind] : "",
      chIcon: info.icon, chText: info.text(t), chNow: Math.min(now, d.challenge === "careful" ? 999 : t), chTarget: t,
      chDone: d.challenge === "careful" ? false : now >= t, chBroken: d.challenge === "careful" && now > t,
      power: w.giant > 0 ? "giant" : w.magnet > 0 ? "magnet" : w.shield > 0 ? "shield" : null, powerT: Math.ceil(w.giant > 0 ? w.giant : w.magnet),
      guard: g ? { name: g.name, L: g.L, ok: w.level >= g.L, boss: g.k === "boss" } : null,
      phase: this.phase, boss: !!d.boss, auto: this.autoAll,
      hearts: w.hearts, maxHearts: MAX_HEARTS,
      kmh: Math.round(w.v * 3.6 / 2) * 2, speedK: Math.round(clamp((w.v - w.v0) / Math.max(1, w.top - w.v0), 0, 1) * 20) / 20, topSpeed: w.v >= w.top - 0.3,
    };
  }
  /** the autopilot is driving (title screen, preview clips): no tips */
  get isAuto() { return this.autoAll; }
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; this.world.immortal = on; if (on) this.world.setSkill(1, this.def.n); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.r.dispose();
    const g = window as unknown as { __orbit?: OrbitSession };
    if (g.__orbit === this) delete g.__orbit;
  }
}
