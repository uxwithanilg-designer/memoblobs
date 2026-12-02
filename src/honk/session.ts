// Honk Out — the session: the loop, the stage flow and the camera direction.
// A stage opens with a swoop: low on the street looking up the avenue at the district's skyline, then up and over
// onto the first lot, with a banner naming the stage and its goal. Clear a lot and the camera dollies up the avenue
// to the next one while its passengers walk up to the bus stop. When the goal is met: confetti, STAGE CLEAR, a slow
// orbit — then the next stage starts by itself with a "Stage N started" banner. No menus between stages. Losing the
// last heart starts the stage over. Every sound is panned by where it happens on the street, with the city murmuring
// around you (birds, far-off honks, crowds, crickets at night).
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import { Cam, fitDist, type View } from "./camera";
import { clamp, hash } from "./core";
import { COLORS, LANDS } from "./lands";
import { HonkMusic } from "./music";
import { VIP_COLOR } from "./puzzle";
import { Honk3D, colorOf } from "./render3d";
import { GOAL_INFO, goalLine, stageDef, type StageDef } from "./stages";
import { LANE, Q_DZ, World, type Car, type WorldEvent } from "./world";

export const HONK_SFX = ["tap", "honk", "honk_bus", "honk_tiny", "siren", "rev", "bump", "angry", "park", "board", "full", "leave", "coin", "unlock", "wake", "locked", "nobay", "jam", "crash", "tow", "heart", "lot", "clear", "next", "combo", "vip", "tick", "timeup", "whoosh", "start", "fail", "select", "restart", "amb_honk", "amb_birds", "amb_night", "amb_crowd", "amb_bell"] as const;
export type HonkSfx = (typeof HONK_SFX)[number];
export const honkSound = (k: HonkSfx) => `a:honk_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info"; dur: number; id: number }
export interface Hud {
  n: number; title: string; land: string; goalIcon: string; goalText: string;
  progress: number; target: number; hearts: number; maxHearts: number;
  moves: number; time: number; coins: number; lot: number; lots: number; combo: number; phase: Phase;
}
export type Phase = "title" | "intro" | "play" | "travel" | "dead" | "clear" | "warp";
export interface SessionOpts {
  stage: number; title: boolean;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onBars?: (k: number) => void;
  onClear?: (def: StageDef, coins: number, cars: number, riders: number) => void;
  onStageStart?: (def: StageDef) => void;
}

const BIG = new Set(["bus", "school", "truck", "fire", "garbage", "camper", "limo", "tractor"]);
const TINY = new Set(["mini", "tuktuk", "icecream"]);
const SIREN = new Set(["police", "ambulance", "fire"]);

export class HonkSession {
  private host: HTMLElement;
  readonly r: Honk3D;
  readonly cam = new Cam();
  private music = new HonkMusic();
  world!: World;
  def!: StageDef;
  private o: SessionOpts;
  phase: Phase = "intro";
  private phaseT = 0;
  private raf = 0; private last = 0; private acc = 0;
  private hudT = 0; private hudKey = "";
  private ro: ResizeObserver;
  private salt = 0;
  private paused = false;
  private disposed = false;
  private sndT: Record<string, number> = {};
  private bannerT = 0; private bannerDur = 0; private bannerId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false; private autoT = 0;
  private ambT = 3; private tickS = -1;
  private nextLotT = -1;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new Honk3D(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __honk?: HonkSession }).__honk = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- framing
  /** the camera that shows lot i whole: the lot, its ring road, the pickup bays and the queue */
  view(i: number, title = false): View {
    const w = this.world, L = w.lots[clamp(i, 0, w.lots.length - 1)];
    const ring = L.w / 2 + LANE * 2;
    const qx0 = L.bays[L.bays.length - 1].x + 1.6;
    const x0 = -ring - 0.3, x1 = Math.max(ring + 0.3, qx0 + 0.7);
    const zTop = L.oz - L.h / 2 - LANE - Q_DZ - 1.0, zBot = L.oz + L.h / 2 + LANE * 2 + 0.4;
    const a = this.r.aspect;
    const pitch = title ? 0.78 : a < 0.8 ? 0.93 : 0.88;
    const dist = fitDist((x1 - x0) / 2, zBot - zTop, 1.0, pitch, a, this.cam.fov) * (title ? 1.12 : 1);
    return { tx: (x0 + x1) / 2, tz: (zTop + zBot) / 2 - (zBot - zTop) * 0.05, dist, yaw: title ? 0.45 : 0, pitch };
  }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    this.world = new World(d, this.salt);
    this.world.auto = title || this.autoAll;
    this.r.setWorld(this.world);
    const L = LANDS[d.land2];
    this.music.play({ seed: hash(d.n, this.salt, 11), band: L.music.band, root: L.music.root, mode: L.music.mode, bpm: L.music.bpm, mood: title ? "title" : d.boss ? "boss" : "play" });
    this.cam.clearShots();
    this.nextLotT = -1;
    if (title) { this.phase = "title"; this.cam.cut(this.view(0, true)); this.setBanner(null); this.barsTo = 0; return; }
    // the swoop: low on the street looking up the avenue, then up and over onto the first lot
    const v = this.view(0);
    const side = d.n % 2 ? 1 : -1;
    this.cam.cut({ tx: v.tx + 1, tz: v.tz - 34, dist: Math.max(52, v.dist * 1.6), yaw: 0.13, pitch: 0.2 });
    this.cam.shot({ tx: v.tx + 0.5, tz: v.tz - 14, dist: v.dist * 1.35, yaw: 0.32 * side, pitch: 0.55 }, 1.5, 0.05);
    this.cam.shot(v, 1.2, 0);
    this.world.active = false;
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private label(d: StageDef) { return d.boss ? d.title : `${LANDS[d.land2].name} · ${d.title}`; }
  private nextStage() {
    this.salt = 0;
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: d.boss ? "MEGA JAM!" : `STAGE ${n} STARTED`, sub2: this.label(d), sub: goalLine(d), color: d.boss ? "#ff5a6a" : "#7affc8", kind: "start", dur: 3.6 });
    this.sfx("next", 0.8);
  }
  private restartStage() {
    this.load(this.def.n);
    this.setBanner({ title: "STAGE RESTARTED", sub2: "Out of hearts - try a new order!", sub: goalLine(this.def), color: "#ffd84a", kind: "start", dur: 3.2 });
    this.sfx("restart", 0.7);
  }
  start(n: number) {
    this.salt = 0;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: this.label(d), sub: goalLine(d), color: d.boss ? "#ff5a6a" : "#ffd84a", kind: "start", dur: 3.6 });
    this.sfx("start", 0.7);
  }
  private setBanner(b: Omit<Banner, "id"> | null) {
    if (!b) { this.bannerDur = 0; this.o.onBanner?.(null); return; }
    this.bannerId++; this.bannerT = 0; this.bannerDur = b.dur;
    this.o.onBanner?.({ ...b, id: this.bannerId });
  }

  // ---------------------------------------------------------------- input
  /** a tap on the screen (CSS px inside the host) */
  tap(sx: number, sy: number) {
    if (this.phase !== "play" && this.phase !== "travel") return;
    const w = this.world;
    if (!w.active) return;
    const c = this.r.pick(sx, sy, w);
    if (!c) return;
    w.tap(c);
    this.events();
  }
  pause(on: boolean) { this.paused = on; if (!on) this.last = performance.now(); }

  // ---------------------------------------------------------------- the loop
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    if (this.paused) dt = 0;
    this.update(dt * this.cam.slow, dt);
    this.r.render(this.world, this.cam, dt);
  };

  private update(dt: number, realDt: number) {
    const w = this.world;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy) { this.phase = "play"; this.barsTo = 0; w.active = true; }
        break;
      case "travel":
        if (this.nextLotT >= 0) { this.nextLotT -= realDt; if (this.nextLotT < 0) { w.nextLot(); this.r.extend(w); } }
        if (!this.cam.busy && this.nextLotT < 0) { this.phase = "play"; this.barsTo = 0; }
        break;
      case "dead": if (this.phaseT > 2.2) { this.restartStage(); return; } break;
      case "clear": if (this.phaseT > 3.0) { this.phase = "warp"; this.phaseT = 0; this.sfx("whoosh", 0.6); } break;
      case "warp": if (this.phaseT > 0.3) { this.nextStage(); return; } break;
    }
    if (this.paused) return;
    // the autopilot (title screen, preview clips)
    if (w.auto && (this.phase === "title" || this.phase === "play" || this.phase === "travel")) {
      this.autoT -= realDt;
      if (this.autoT <= 0) { this.autoT = this.phase === "title" ? 0.75 : 0.55; w.autoplay(); this.events(); }
      if (this.phase === "title" && w.done) { this.load(this.def.n, true); return; }
      if (this.phase === "title" && w.lot.cleared && w.lotI + 1 < w.lots.length) { w.nextLot(); this.cam.cut(this.view(w.lotI, true)); }
    }
    if (this.phase !== "warp") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 4) { w.step(1 / 60); this.acc -= 1 / 60; steps++; this.events(); }
      if (steps === 4) this.acc = 0;
    }
    // exhaust from cars on the move
    for (const c of w.lot.cars) if ((c.state === "drive" || c.state === "leave") && Math.random() < realDt * 6) { const b = Math.cos(c.yaw) * c.len * 0.5, s = -Math.sin(c.yaw) * c.len * 0.5; this.r.smoke(c.px - b, c.pz - s, 1); }
    // the camera
    const title = this.phase === "title";
    const want = this.view(w.lotI, title);
    if (title) want.yaw = 0.45 + Math.sin(performance.now() / 6000) * 0.35;
    if (this.phase === "clear") { want.dist *= 1.12; want.pitch = 0.82; }
    this.cam.update(realDt, want, this.phase === "play");
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    // the city around you
    this.ambT -= realDt;
    if (this.ambT <= 0) {
      this.ambT = 3 + Math.random() * 6;
      const night = this.def.night;
      const k: HonkSfx = night ? (Math.random() < 0.6 ? "amb_night" : "amb_honk") : (["amb_birds", "amb_honk", "amb_crowd", "amb_bell", "amb_birds"] as const)[Math.floor(Math.random() * 5)];
      if (this.phase !== "title") audio.play(honkSound(k), { gain: 0.16 + Math.random() * 0.1, pan: (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.45), rate: 0.9 + Math.random() * 0.2 });
    }
    // the clock
    if (w.timeMax && this.phase === "play") {
      const s = Math.ceil(w.time);
      if (s <= 10 && s !== this.tickS && s > 0) { this.tickS = s; this.sfx("tick", 0.35 + (10 - s) * 0.03, undefined, undefined, s <= 5 ? 1.2 : 1); }
    }
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.12;
      const h = this.hud(), key = JSON.stringify(h);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(h); }
    }
  }

  // ---------------------------------------------------------------- events → effects and sound
  private events() {
    const w = this.world;
    for (const e of w.events) this.onEvent(e, w);
    w.events.length = 0;
  }
  private honk(c: Car, gain: number, rate = 1) {
    this.sfx(BIG.has(c.type) ? "honk_bus" : TINY.has(c.type) ? "honk_tiny" : "honk", gain, c.px, c.pz, rate * (0.94 + (c.id % 5) * 0.03));
  }
  private onEvent(e: WorldEvent, w: World) {
    const r = this.r, cam = this.cam, d = this.def, title = this.phase === "title";
    switch (e.t) {
      case "tap": r.ripple(e.car.px, e.car.pz, "#ffffff"); r.flash(e.car, 0.8); this.sfx("tap", 0.35, e.car.px, e.car.pz); break;
      case "wake": this.sfx("wake", 0.6, e.car.px, e.car.pz); r.hop(e.car); r.text(e.car.px, 1.4, e.car.pz, "AWAKE!", "#bfe0ff"); break;
      case "locked": this.sfx("locked", 0.6, e.car.px, e.car.pz); r.ripple(e.car.px, e.car.pz, "#ff5a5a"); r.text(e.car.px, 1.4, e.car.pz, "LOCKED!", "#c8ccd8"); break;
      case "noBay": this.sfx("nobay", 0.6, e.car.px, e.car.pz); r.text(e.car.px, 1.4, e.car.pz, "NO FREE BAY!", "#ff8a5a", true); break;
      case "bump": {
        this.sfx("bump", 0.7, e.x, e.z); this.sfx("angry", 0.4, e.car.px, e.car.pz, BIG.has(e.car.type) ? 0.7 : TINY.has(e.car.type) ? 1.5 : 1);
        if (!title) cam.kick(0.18);
        r.burst(e.x, 0.4, e.z, "#ffffff", 6, 2.5, 0.07); r.smoke(e.x, e.z, 3);
        r.text(e.car.px, 1.3, e.car.pz, d.goal === "moves" ? `${Math.max(0, w.movesMax - w.moves)} MOVES LEFT` : "BLOCKED!", "#ff6a5a");
        break;
      }
      case "exit": {
        this.sfx("rev", 0.5, e.car.px, e.car.pz, 0.95 + Math.random() * 0.1);
        if (SIREN.has(e.car.type)) this.sfx("siren", 0.4, e.car.px, e.car.pz); else this.honk(e.car, 0.4, 1.1);
        r.smoke(e.car.px, e.car.pz, 4);
        break;
      }
      case "park": this.sfx("park", 0.35, e.car.px, e.car.pz); break;
      case "board": {
        const c = e.car;
        this.sfx("board", 0.32, c.px, c.pz, 0.9 + (c.riders / Math.max(1, c.seats)) * 0.4);
        r.hop(c); r.burst(c.px, 0.8, c.pz, colorOf(c.color), 3, 2, 0.06);
        if (c.color === VIP_COLOR) { this.sfx("vip", 0.5, c.px, c.pz); r.text(c.px, 1.6, c.pz, d.goal === "vip" ? `VIP ${Math.min(w.vips, d.target)}/${d.target}` : "VIP!", "#ffc83a"); }
        break;
      }
      case "full": {
        const c = e.car;
        this.sfx("full", 0.6, c.px, c.pz); this.honk(c, 0.5, 1.15);
        r.burst(c.px, 1, c.pz, colorOf(c.color), 14, 4, 0.09); r.burst(c.px, 1, c.pz, "#ffffff", 6, 3, 0.07);
        if (e.combo >= 2 && (d.goal === "combo" || e.combo % 3 === 0)) { r.text(c.px, 1.9, c.pz, `COMBO x${e.combo}`, e.combo >= 4 ? "#ff7af0" : "#ffd84a", e.combo >= 3); this.sfx("combo", 0.5, c.px, c.pz, 1 + Math.min(0.6, e.combo * 0.08)); }
        else r.text(c.px, 1.7, c.pz, "FULL!", "#7affc8");
        if (!title) cam.punchIn(0.3);
        window.setTimeout(() => { if (!this.disposed) this.sfx("leave", 0.4, c.px, c.pz); }, 450);
        break;
      }
      case "coin": this.sfx("coin", 0.4, e.x, e.z, 0.95 + (w.coinsGot % 6) * 0.05); r.burst(e.x, 0.5, e.z, "#ffd23f", 8, 3, 0.07); r.text(e.x, 1, e.z, d.goal === "coins" ? `${Math.min(w.coins, d.target)}/${d.target}` : "+1", "#ffd23f"); break;
      case "unlock": this.sfx("unlock", 0.6, e.car.px, e.car.pz); r.burst(e.car.px, 0.9, e.car.pz, "#ffd23f", 12, 3, 0.07); r.text(e.car.px, 1.5, e.car.pz, "UNLOCKED!", "#ffd23f"); r.hop(e.car); break;
      case "jam": {
        this.sfx("jam", 0.8); this.sfx("heart", 0.6);
        if (!title) { cam.kick(0.5); }
        const L = w.lot, bx = (L.bays[0].x + L.bays[L.bays.length - 1].x) / 2, bz = L.bays[0].z;
        r.text(bx, 1.8, bz, "JAM!", "#ff5a5a", true);
        if (e.car) { r.smoke(e.car.px, e.car.pz, 6); this.sfx("tow", 0.5, e.car.px, e.car.pz); }
        if (!title && w.hearts > 0) this.setBanner({ title: "JAM!", sub: e.car ? "No car for the next passenger - one car was towed back" : "No car for the next passenger", sub2: w.hearts === 1 ? "LAST HEART!" : `-1 heart · ${w.hearts} left`, color: "#ff6a5a", kind: "info", dur: 2.2 });
        break;
      }
      case "crash": {
        this.sfx("crash", 0.85, e.x, e.z); this.sfx("heart", 0.5);
        if (!title) { cam.kick(0.7); cam.slowMo(0.4, 0.4); }
        r.burst(e.x, 0.6, e.z, "#ffd23f", 16, 5, 0.08); r.burst(e.x, 0.6, e.z, "#ffffff", 10, 4, 0.08); r.smoke(e.x, e.z, 8, "#8a8a9a");
        r.text(e.x, 1.6, e.z, "CRASH!", "#ff5a5a", true);
        this.sfx("tow", 0.5, e.x, e.z);
        break;
      }
      case "lotClear": {
        const L = w.lots[e.lot];
        this.sfx("lot", 0.8);
        r.confetti(0, L.oz, 36);
        if (w.done || title) break;
        // dolly up the avenue to the next lot while its passengers walk up
        this.phase = "travel"; this.phaseT = 0;
        const a = this.view(e.lot), b = this.view(e.lot + 1);
        // the next lot may not be built yet (goals that keep the street going): aim a lot further on
        if (e.lot + 1 >= w.lots.length) b.tz = a.tz - 30;
        this.cam.shot({ tx: (a.tx + b.tx) / 2 + 1.2, tz: (a.tz + b.tz) / 2, dist: Math.max(a.dist, b.dist) * 1.18, yaw: -0.22, pitch: 0.8 }, 1.0, 0);
        this.cam.shot(b, 1.0, 0.05);
        this.nextLotT = 0.6;
        this.barsTo = 0.5;
        const total = d.goal === "coins" || d.goal === "vip" || d.goal === "combo" ? "" : `${Math.min(w.progress, d.target)}/${d.target}`;
        this.setBanner({ title: "LOT CLEAR!", sub: total ? `Lots ${total} · next lot up the street` : "Next lot up the street", color: "#7affc8", kind: "info", dur: 1.8 });
        this.sfx("whoosh", 0.4);
        break;
      }
      case "goal": this.clearStage(); break;
      case "outOfMoves": this.sfx("heart", 0.6); this.setBanner({ title: "OUT OF MOVES!", sub: `-1 heart · +${Math.max(4, Math.round(d.moves * 0.2))} moves`, color: "#ff8a5a", kind: "info", dur: 2.2 }); break;
      case "timeUp": this.sfx("timeup", 0.8); this.sfx("heart", 0.5); this.setBanner({ title: "TIME UP!", sub: `-1 heart · +${Math.round(Math.max(20, w.timeMax * 0.25))} seconds`, color: "#ff8a5a", kind: "info", dur: 2.2 }); break;
      case "dead":
        if (title) { this.load(this.def.n, true); return; }
        this.phase = "dead"; this.phaseT = 0;
        this.sfx("fail", 0.9); cam.kick(0.5); this.music.duck(2.2);
        this.setBanner({ title: "OUT OF HEARTS", sub: "The stage starts again", color: "#ff5a6a", kind: "info", dur: 2.1 });
        break;
      default: break;
    }
  }
  private clearStage() {
    if (this.phase === "clear" || this.phase === "title") return;
    const d = this.def, w = this.world;
    this.phase = "clear"; this.phaseT = 0;
    this.cam.spin(0.5, 2.8); this.cam.kick(0.2); this.barsTo = 1;
    this.music.duck(2.6);
    this.sfx("clear", 1);
    const coins = 5 + Math.round(d.d * 10) + w.coins + (d.boss ? 25 : 0) + w.hearts * 2;
    this.setBanner({ title: "STAGE CLEAR!", sub: `+${coins} coins · ${w.carsOut} cars, ${w.ridersOut} riders`, color: "#ffd84a", kind: "clear", dur: 2.8 });
    const L = w.lot;
    for (let i = 0; i < 3; i++) window.setTimeout(() => { if (!this.disposed) this.r.confetti((Math.random() - 0.5) * L.w, L.oz + (Math.random() - 0.5) * L.h, 40); }, i * 350);
    this.o.onClear?.(d, coins, w.carsOut, w.ridersOut);
  }

  private sfx(k: HonkSfx, gain: number, x?: number, z?: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 45) return;
    this.sndT[k] = now;
    let pan = 0, g = gain;
    if (x !== undefined && z !== undefined) {
      const dx = x - this.cam.tx, dz = z - this.cam.tz, half = this.cam.dist * 0.32 * Math.max(0.5, this.r.aspect);
      pan = clamp(dx / Math.max(1, half), -1, 1) * 0.85;
      g *= clamp(1 - Math.hypot(dx, dz) / 60, 0.25, 1);
    }
    audio.play(honkSound(k), { gain: g, pan, rate, duck: k === "clear" || k === "fail" });
  }

  hud(): Hud {
    const w = this.world, d = this.def, info = GOAL_INFO[d.goal];
    const progress = d.goal === "coins" ? w.coins : d.goal === "vip" ? w.vips : d.goal === "combo" ? w.progress : w.progress;
    return {
      n: d.n, title: d.title, land: LANDS[d.land2].name, goalIcon: info.icon, goalText: goalLine(d),
      progress: Math.min(d.target, progress), target: d.target, hearts: Math.max(0, w.hearts), maxHearts: w.maxHearts,
      moves: w.movesMax ? Math.max(0, w.movesMax - w.moves) : -1, time: w.timeMax ? Math.max(0, Math.ceil(w.time)) : -1,
      coins: w.coins, lot: Math.min(w.lotI + 1, Math.max(w.lots.length, d.lots.length)), lots: d.goal === "coins" || d.goal === "vip" || d.goal === "combo" ? 0 : d.lots.length, combo: w.combo, phase: this.phase,
    };
  }
  autopilot(on: boolean) { this.autoAll = on; this.world.auto = on; }
  /** the colour swatches of this stage's passengers (the HUD legend) */
  colors() { const set = new Set<number>(); for (const c of this.world.lot.cars) set.add(c.color); return [...set].map((c) => (c === VIP_COLOR ? "#ffc83a" : COLORS[c])); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.r.dispose();
    const g = window as unknown as { __honk?: HonkSession };
    if (g.__honk === this) delete g.__honk;
  }
}
