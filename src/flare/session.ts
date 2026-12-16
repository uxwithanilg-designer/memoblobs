// Flarepoint Heroes — the session: the loop, your controls, the stage flow, the cinematic camera and the sound.
// A match opens on a fly-over: high across the arena, down over what you're fighting for (the Flare Point, the relic
// altar, the cart, the Warden stepping in), then over your hero's shoulder and into your eyes — then you play in first
// person. Taken down, the camera shows who did it while you wait to drop back in. Win, and time slows while the
// camera swings out round your hero; then the next stage starts by itself under a "STAGE N STARTED" banner — no
// menus between matches. Lose, and the same stage starts again, a little easier after a few tries. On a phone a soft
// aim assist pulls a little towards a rival near your sights, and auto-fire shoots when one is under them.
// Every sound is placed round you: rival shots, footsteps, blasts and the Warden, left or right, near or far.
import { audio, type Sound } from "@/lib/audio";
import { autoQuality } from "@/lib/perf";
import * as THREE from "three";
import { ARENAS, type Band } from "./arenas";
import { Brain } from "./bots";
import { Eyes, FpCam, type Shot } from "./camera";
import { Rng, angDiff, clamp, hash } from "./core";
import { CARDS, FLARE_MARKS, GUNS, LADDER, cardById, heroById, type CardId, type GunId, type HeroId } from "./gear";
import { FpMusic } from "./music";
import { FpRender, type ViewState } from "./render3d";
import { DT, EYE, Sim, noCmd, type Actor, type Ev } from "./sim";
import { MODE_ICON, MODE_NAME, MODE_TIP, MUT_ICON, MUT_NAME, bossName, goalText, ordinal, stageDef, type MatchMode, type StageDef } from "./stages";

export const FL_SFX = [
  "tap", "select", "buy", "start", "next",
  "shot_ranger", "shot_striker", "shot_hornet", "shot_thunder", "shot_longshot", "shot_brute", "shot_cannon", "shot_sunspark",
  "reload", "empty", "swap", "hit", "head", "hurt", "ko", "ko_far", "down", "spawn", "multi", "streak", "whiz",
  "step", "jump", "land", "pad", "throw", "jar", "orb", "star", "hatchet", "slam", "dash", "grapple", "blink",
  "card", "flip", "zone_tick", "zone_take", "zone_lost", "relic", "bank", "cart", "checkpoint", "rung", "lead", "behind",
  "warn", "laser", "stomp", "rocket", "boss_hit", "boss_phase", "boss_down", "boss", "overtime", "win", "fail", "whoosh",
  "wind", "birds", "count",
] as const;
export type FlSfx = (typeof FL_SFX)[number];
export const flSound = (k: FlSfx) => `a:flare_${k}` as Sound;

export interface Banner { title: string; sub: string; sub2?: string; color: string; kind: "start" | "clear" | "info" | "fail"; dur: number; id: number }
export interface Pop { text: string; color: string; big: boolean; id: number }
export interface Feed { id: number; killer: string; victim: string; how: string; head: boolean; kc: string; vc: string; me: boolean }
export type Phase = "title" | "intro" | "play" | "clear" | "fail";
export interface Hud {
  n: number; arena: string; remix: boolean; mode: MatchMode; modeName: string; modeIcon: string; goal: string; muts: string;
  phase: Phase; auto: boolean; acc: string;
  us: number; them: number; target: number; time: number; overtime: boolean;
  place: number; places: number; kills: number; lead: number; rung: number; rungs: number; rungK: number; carry: number;
  zone: number; cart: number; cartState: string; boss: number; bossName: string; bossPhase: number;
  hp: number; maxHp: number; shield: number; alive: boolean; back: number; killer: string;
  gun: string; gunIcon: string; mag: number; magMax: number; reload: number; gun2: string; canSwap: boolean;
  q: number; qIcon: string; qName: string; e: number; eIcon: string; eName: string;
  flare: number; marks: number; ready: number; cards: string[];
  ads: boolean; scope: boolean; sniper: boolean; carried: number;
  obj: { x: number; y: number; front: boolean; d: number; col: string; icon: string } | null;
}
export interface SessionOpts {
  stage: number; title: boolean;
  hero: () => HeroId; skin: () => string; gun: () => GunId; assist: (n: number) => number;
  sens: () => number; autoFire: () => boolean; aimAssist: () => boolean;
  onHud?: (h: Hud) => void;
  onBanner?: (b: Banner | null) => void;
  onPop?: (p: Pop) => void;
  onFeed?: (f: Feed) => void;
  onHit?: (head: boolean, kill: boolean, dmg: number) => void;
  onHurt?: (ang: number) => void;
  onBars?: (k: number) => void;
  onStageStart?: (def: StageDef) => void;
  onClear?: (def: StageDef, coins: number, kills: number) => void;
  onFail?: (def: StageDef, coins: number) => void;
  onFlash?: (kind: "hurt" | "win" | "white") => void;
  onTip?: (key: string) => void;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const _r = new THREE.Vector3();
export const ALLY_C = "#3aa8ff", RIVAL_C = "#ff5a4a";

export class FlSession {
  private host: HTMLElement;
  readonly r: FpRender;
  readonly cam = new FpCam();
  private eyes = new Eyes();
  private music = new FpMusic();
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
  private bannerT = 0; private bannerDur = 0; private bannerId = 0; private popId = 0; private feedId = 0;
  private bars = 0; private barsTo = 0; private lastBars = -1;
  private autoAll = false;
  private song = -1;
  private ambT = 6;
  private titleT = 0;
  // your controls
  yaw = 0; pitch = 0;
  private stickX = 0; private stickY = 0; private keyX = 0; private keyY = 0;
  private fireHeld = false; private adsOn = false; private adsHold = false;
  private pulse = { jump: false, q: false, e: false, reload: false, swap: false, flip: false };
  private lookActive = 0;
  private swayX = 0; private swayY = 0;
  private kick = 0; private throwT = 0; private slamT = 0;
  private stepT = 0; private stepSide = 0;
  // the camera between
  private killAt: { x: number; y: number; z: number; yaw: number } | null = null;
  private killer = -1; private killerName = "";
  private killLook = new THREE.Vector3();
  private orbitA = 0; private orbitAt = new THREE.Vector3();
  private seenT = 0; private seen = new Set<number>();
  private zoneWas = -1; private zoneTick = 0;
  private lastHp = 0;
  private won = false;

  constructor(host: HTMLElement, o: SessionOpts) {
    this.host = host; this.o = o;
    this.r = new FpRender(host, autoQuality());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.load(o.stage, o.title);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    if (process.env.NODE_ENV !== "production" || /[?&]autoplay=1/.test(location.search)) (window as unknown as { __flarepoint?: FlSession }).__flarepoint = this;
  }
  private resize() { const b = this.host.getBoundingClientRect(); this.r.resize(b.width, b.height); }

  // ---------------------------------------------------------------- stages
  load(n: number, title = false) {
    this.def = stageDef(n);
    const d = this.def;
    const free = title || this.autoAll;
    this.s = new Sim(d, { hero: this.o.hero(), skin: this.o.skin(), gun: this.gunFor(d), assist: free ? 0 : this.o.assist(n), auto: free });
    const s = this.s;
    if (free && s.me.brain) s.me.brain.skill = 0.85;
    this.r.load(s);
    this.yaw = s.me.yaw; this.pitch = 0;
    this.killAt = null; this.killer = -1; this.titleT = 0; this.zoneWas = -1; this.lastHp = s.me.hp; this.won = false;
    this.fireHeld = false; this.adsOn = false; this.adsHold = false; this.acc = 0;
    this.song = -1;
    this.cam.clearShots();
    this.orbitAt.set(s.me.x, s.me.y, s.me.z); this.orbitA = s.me.yaw + 2.4; this.orbitSnap = true;
    this.playSong(title ? "title" : d.mode === "boss" ? "boss" : "play");
    if (title) { this.phase = "title"; this.setBanner(null); this.barsTo = 0; this.cam.cut(this.titleShot(0)); return; }
    this.intro();
    this.barsTo = 1;
    this.phase = "intro"; this.phaseT = 0;
    this.o.onStageStart?.(d);
  }
  private gunFor(d: StageDef): GunId {
    const g = this.o.gun();
    return GUNS[g] && GUNS[g].unlock <= Math.max(d.n, 1) ? g : "ranger";
  }
  /** the fly-over: across the arena from high up, down over the objective, then over your shoulder into your eyes */
  private intro() {
    const s = this.s, m = s.m, me = s.me, h = m.half;
    const side = me.z > 0 ? 1 : -1;
    // what we're fighting for
    let ox = 0, oy = 1, oz = 0;
    if (s.mode === "point") { ox = m.zone.x; oz = m.zone.z; }
    else if (s.mode === "cart" || s.mode === "hold") { const p = s.cartPos(); ox = p.x; oy = p.y + 1; oz = p.z; }
    else if (s.boss) { ox = s.boss.x; oy = 4; oz = s.boss.z; }
    const ex = me.x, ey = me.y + EYE, ez = me.z;
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
    const r = new Rng(hash(this.def.seed, 0x1c));
    const sw = r.chance(0.5) ? 1 : -1;
    // 1. high and wide, drifting across
    this.cam.cut({ pos: V(sw * h * 0.95, 26, -side * h * 0.2), look: V(0, 0, side * h * 0.1), fov: 58, roll: sw * 0.03 });
    this.cam.shot({ pos: V(sw * h * 0.35, 21, side * h * 0.85), look: V(ox * 0.5, 0, oz * 0.5), fov: 56, roll: 0 }, 2.0, 0);
    // 2. low over the objective (the Warden from below, looking up at it)
    if (s.boss) {
      this.cam.shot({ pos: V(ox + 3, 1.6, oz + 11), look: V(ox, 5.5, oz), fov: 50, roll: -0.04 }, 1.6, 0.6);
    } else {
      this.cam.shot({ pos: V(ox + sw * 7, 4.5, oz + side * 6), look: V(ox, oy, oz), fov: 54, roll: 0.02 }, 1.5, 0.15);
    }
    // 3. over your hero's shoulder, then into your eyes
    this.cam.shot({ pos: V(ex - fx * 3.2 + fz * 1.1, ey + 0.9, ez - fz * 3.2 - fx * 1.1), look: V(ex + fx * 8, ey - 0.4, ez + fz * 8), fov: 60, roll: 0 }, 1.3, 0.25);
    const fov = this.r.aspect < 1 ? 82 : this.r.aspect < 1.5 ? 76 : 72;
    this.cam.shot({ pos: V(ex, ey, ez), look: V(ex + fx * 8, ey, ez + fz * 8), fov, roll: 0 }, 0.55, 0, "out");
  }
  private playSong(mood: "title" | "play" | "boss") {
    const d = this.def, k = mood === "title" ? 0 : mood === "boss" ? 2 : 1;
    if (k === this.song) return;
    this.song = k;
    const A = ARENAS[d.a], rr = new Rng(hash(d.n, k, 0x9e3));
    const other = ARENAS[(d.a + 1 + rr.int(0, ARENAS.length - 2)) % ARENAS.length];
    const band: Band = mood === "boss" ? "boss" : d.remix && rr.chance(0.5) ? other.band : A.band;
    this.music.play({ seed: hash(d.n, k, 0xb0b), band, root: A.key + rr.pick([0, 2, -2, 3, -3, 5]), mode: A.mode, bpm: rr.int(A.bpm[0], A.bpm[1]), mood });
    this.music.intensity(mood === "title" ? 0.45 : mood === "boss" ? 0.8 : 0.55);
  }
  label(d: StageDef) { return `${ARENAS[d.a].name} · ${MODE_ICON[d.mode]} ${MODE_NAME[d.mode]}${d.mutators.length ? " · " + d.mutators.map((m) => MUT_ICON[m]).join(" ") : ""}`; }
  private color(d: StageDef) { return d.mode === "boss" ? "#ff5a4a" : ARENAS[d.a].accent; }
  private sub2(d: StageDef) { return d.mode === "boss" ? `🤖 ${bossName(d.boss)} · ${ARENAS[d.a].name}` : this.label(d); }
  private nextStage() {
    const n = this.def.n + 1;
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n} STARTED`, sub2: this.sub2(d), sub: goalText(d) + (d.mutators.length ? ` · ${d.mutators.map((m) => MUT_NAME[m]).join(", ")}` : ""), color: this.color(d), kind: "start", dur: 4.6 });
    this.sfx(d.mode === "boss" ? "boss" : "next", 0.8);
  }
  start(n: number) {
    this.load(n);
    const d = this.def;
    this.setBanner({ title: `STAGE ${n}`, sub2: this.sub2(d), sub: goalText(d) + (d.mutators.length ? ` · ${d.mutators.map((m) => MUT_NAME[m]).join(", ")}` : ""), color: this.color(d), kind: "start", dur: 4.6 });
    this.sfx(d.mode === "boss" ? "boss" : "start", 0.75);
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
  /** the move stick: x right, y forward (-1..1) */
  stick(x: number, y: number) { this.stickX = clamp(x, -1, 1); this.stickY = clamp(y, -1, 1); }
  keys(x: number, y: number) { this.keyX = x; this.keyY = y; }
  /** a look drag (pixels) */
  look(dx: number, dy: number, mouse = false) {
    if (this.phase === "intro" && this.phaseT > 0.5 && !mouse && Math.hypot(dx, dy) > 30) { this.skipIntro(); return; }
    if (this.phase !== "play" || !this.s.me.alive || this.s.me.brain) return;
    const g = this.s.gunOf(this.s.me), z = 1 + (g.zoom - 1) * this.s.me.adsK;
    const base = (mouse ? 0.0023 : 0.0058) * this.o.sens();
    // slower across a rival when the assist is on (it's easier to stay on them)
    const fr = !mouse && this.o.aimAssist() && this.nearTarget() ? 0.62 : 1;
    const k = (base * fr) / z;
    this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k, -1.3, 1.3);
    this.swayX = clamp(this.swayX + dx * 0.02, -1.5, 1.5); this.swayY = clamp(this.swayY + dy * 0.02, -1.5, 1.5);
    this.lookActive = 0.25;
  }
  fire(on: boolean) { this.fireHeld = on; if (on && this.phase === "intro") this.skipIntro(); }
  ads(on?: boolean) { if (on === undefined) this.adsOn = !this.adsOn; else this.adsHold = on; if (this.adsOn || on) this.tip("scope"); }
  jump() { if (this.phase === "intro") { this.skipIntro(); return; } this.pulse.jump = true; }
  power(k: "q" | "e") { this.pulse[k] = true; }
  reload() { this.pulse.reload = true; }
  swap() { this.pulse.swap = true; }
  flip() { this.pulse.flip = true; }
  private skipIntro() { if (this.phase === "intro" && this.phaseT > 0.5) { this.cam.release(0.3); this.beginPlay(); } }
  setLoadout() {
    if (this.phase !== "title") return;
    const me = this.s.me, h = this.o.hero();
    me.hero = h; me.skin = this.o.skin();
    const H = heroById(h); me.maxHp = H.hp; me.hp = H.hp;
    this.r.refreshHero(me);
  }
  pause(on: boolean) { this.paused = on; this.music.pause(on); if (!on) this.last = performance.now(); if (on) { this.fireHeld = false; this.stickX = this.stickY = 0; } }

  /** is a rival close to the middle of your sights (and in sight)? */
  private nearTarget(): boolean { return !!this.assistTarget(0.1); }
  private assistTarget(cone: number): { dy: number; dp: number } | null {
    const s = this.s, me = s.me;
    let best: { dy: number; dp: number } | null = null, bd = cone;
    const ey = s.eye(me);
    for (const o of s.actors) {
      if (!o.alive || o.gone || !s.enemies(me, o) || !this.seen.has(o.id)) continue;
      const dx = o.x - me.x, dz = o.z - me.z, L = Math.hypot(dx, dz);
      if (L < 0.5 || L > GUNS[me.guns[me.slot]].range) continue;
      const ty = o.y + (o.kind === "drone" ? 0.1 : 1.15 * o.size);
      const yawTo = Math.atan2(-dx, -dz), pitTo = Math.atan2(ty - ey, L);
      const dy = angDiff(this.yaw, yawTo), dp = pitTo - this.pitch;
      // a cone a little wider for close targets (they fill more of the screen)
      const c = Math.hypot(dy, dp) * Math.min(1, L / 10 + 0.4);
      if (c < bd) { bd = c; best = { dy, dp }; }
    }
    return best;
  }
  private controls(dt: number) {
    const s = this.s, me = s.me;
    if (me.brain) return;
    const c = noCmd();
    if (this.phase === "play" && me.alive) {
      let mx = this.stickX + this.keyX, my = this.stickY + this.keyY;
      const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
      const k = m < 0.12 ? 0 : Math.min(1, (Math.min(1, m) - 0.12) / 0.72);
      const sc = m > 0 ? k / Math.min(1, m) : 0;
      c.mx = mx * sc; c.mz = my * sc;
      c.yaw = this.yaw; c.pitch = this.pitch;
      c.ads = this.adsOn || this.adsHold;
      const g = GUNS[me.guns[me.slot]];
      const auto = this.o.autoFire() && (g.id !== "longshot" || me.adsK > 0.8) && (!!s.underSights(me, g.range) || s.bossUnderSights(me));
      c.fire = this.fireHeld || auto;
      c.jump = this.pulse.jump; c.q = this.pulse.q; c.e = this.pulse.e; c.reload = this.pulse.reload; c.swap = this.pulse.swap; c.flip = this.pulse.flip;
    } else { c.yaw = this.yaw; c.pitch = this.pitch; }
    this.pulse = { jump: false, q: false, e: false, reload: false, swap: false, flip: false };
    me.cmd = c;
    void dt;
  }
  /** the soft aim assist: while you're moving, looking or shooting, the sights drift towards a rival near them */
  private assist(dt: number) {
    const s = this.s, me = s.me;
    if (this.phase !== "play" || !me.alive || me.brain || !this.o.aimAssist()) return;
    const active = this.lookActive > 0 || this.fireHeld || Math.hypot(this.stickX, this.stickY) > 0.2;
    if (!active) return;
    const t = this.assistTarget(0.16);
    if (!t) return;
    const k = Math.min(1, dt * (this.fireHeld ? 3.2 : 1.8) * (1 + this.o.assist(this.def.n) * 0.6));
    this.yaw += t.dy * k * 0.9; this.pitch = clamp(this.pitch + t.dp * k * 0.7, -1.3, 1.3);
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
    const vs = this.view(dt);
    this.r.frame(this.s, this.cam, this.eyeShot(dt), dt * this.cam.slow, clamp(this.acc / DT, 0, 1), vs);
  };
  private view(dt: number): ViewState {
    const me = this.s.me;
    this.swayX *= Math.exp(-dt * 8); this.swayY *= Math.exp(-dt * 8);
    this.kick = Math.max(0, this.kick - dt * 9);
    this.throwT = Math.max(0, this.throwT - dt * 2.8); this.slamT = Math.max(0, this.slamT - dt * 3);
    const g = GUNS[me.guns[me.slot]];
    const rl = me.reloadT > 0 ? 1 - me.reloadT / (g.reload * (me.cards.includes("quickhands") ? 0.6 : 1)) : 0;
    return {
      fp: this.phase === "play" && me.alive,
      ads: me.adsK, gun: me.guns[me.slot], reload: me.reloadT > 0 ? clamp(rl, 0.001, 1) : 0, swap: Math.max(0, me.swapT / 0.35), kick: this.kick,
      throwT: this.throwT, slamT: this.slamT, swayX: this.swayX, swayY: this.swayY, speed: Math.hypot(me.vx, me.vz), ground: me.ground,
      scope: g.id === "longshot" && me.adsK > 0.85, hero: me.hero, skin: me.skin, tags: this.phase === "play",
    };
  }
  private eyeShot(dt: number): Shot {
    const s = this.s, me = s.me;
    if (this.phase === "title") return this.titleShot(dt);
    if (this.phase === "clear") return this.orbit(dt, me, 0.6, clamp(this.phaseT / 2.6, 0, 1) * 0.6);
    if (this.phase === "fail") {
      const k = clamp(this.phaseT / 3, 0, 1), p = this.orbitAt;
      if (me.alive) p.lerp(_r.set(me.x, me.y, me.z), Math.min(1, dt * 3));
      return { pos: V(p.x + Math.sin(this.orbitA) * (4 + k * 5), p.y + 3 + k * 9, p.z + Math.cos(this.orbitA) * (4 + k * 5)), look: V(p.x, p.y + 0.6, p.z), fov: 60, roll: 0 };
    }
    // taken down: look at who did it, from where you fell
    if (!me.alive && this.killAt) {
      const a = this.killAt, k = this.s.byId(this.killer);
      const tx = k && k.alive ? k.x : a.x - Math.sin(a.yaw) * 4, ty = (k && k.alive ? k.y : a.y) + 1.2, tz = k && k.alive ? k.z : a.z - Math.cos(a.yaw) * 4;
      this.killLook.lerp(_r.set(tx, ty, tz), this.killLook.lengthSq() === 0 ? 1 : Math.min(1, dt * 4));
      const up = clamp((RESPAWN_T - me.respawnT) / 1.2, 0, 1);
      const dx = this.killLook.x - a.x, dz = this.killLook.z - a.z, L = Math.hypot(dx, dz) || 1;
      const px = a.x - (dx / L) * (1.5 + up * 2), pz = a.z - (dz / L) * (1.5 + up * 2), py = a.y + 1.4 + up * 2.6;
      return { pos: V(px, py, pz), look: this.killLook.clone(), fov: clamp(62 - Math.min(L, 30) * 0.6, 40, 62), roll: 0.03 };
    }
    const g = GUNS[me.guns[me.slot]];
    const zoom = 1 + (g.zoom - 1) * me.adsK;
    const ax = me.px + (me.x - me.px) * clamp(this.acc / DT, 0, 1), ay = me.py + (me.y - me.py) * clamp(this.acc / DT, 0, 1), az = me.pz + (me.z - me.pz) * clamp(this.acc / DT, 0, 1);
    const strafe = this.stickX + this.keyX;
    return this.eyes.update(dt, ax, ay + EYE * me.size, az, me.brain ? me.yaw : this.yaw, me.brain ? me.pitch : this.pitch, Math.hypot(me.vx, me.vz), me.ground, zoom, strafe, this.r.aspect);
  }
  /** a slow circle round someone: it swings faster past walls rather than diving into them */
  private orbitPos = new THREE.Vector3(); private orbitLook = new THREE.Vector3(); private orbitSnap = true;
  private orbit(dt: number, a: Actor, speed: number, out: number, side = 0): Shot {
    this.orbitAt.lerp(_r.set(a.x, a.y, a.z), Math.min(1, dt * 4));
    const p = this.orbitAt;
    const portrait = this.r.aspect < 1;
    const dist0 = (portrait ? 6.2 : 5.4) + out * 2.6, h0 = 1.9 + out * 1.8;
    const lx = p.x, ly = p.y + 1.15, lz = p.z, L = Math.hypot(dist0, h0);
    const clear = (ang: number) => { const dx = Math.sin(ang), dz = Math.cos(ang); return this.s.m.ray(lx, ly, lz, (dx * dist0) / L, h0 / L, (dz * dist0) / L, L) / L; };
    let k = clear(this.orbitA);
    if (k < 0.85) { for (let i = 1; i <= 8; i++) { const c = clear(this.orbitA + i * 0.35); if (c > 0.85) { k = c; break; } } }
    this.orbitA += dt * (k < 0.85 ? speed + 1.4 : speed);
    k = Math.max(0.35, Math.min(1, clear(this.orbitA) - 0.06));
    const dx = Math.sin(this.orbitA), dz = Math.cos(this.orbitA);
    // wide screens: the hero stands left of the menu
    const rx = Math.cos(this.orbitA), rz = -Math.sin(this.orbitA), sh = side * dist0 * 0.2;
    const pos = _r.set(lx + dx * dist0 * k, ly + h0 * k, lz + dz * dist0 * k);
    const look = new THREE.Vector3(lx + rx * sh, ly - (portrait ? 0.15 : 0), lz + rz * sh);
    if (this.orbitSnap) { this.orbitPos.copy(pos); this.orbitLook.copy(look); this.orbitSnap = false; }
    else { const f = Math.min(1, dt * 3); this.orbitPos.lerp(pos, f); this.orbitLook.lerp(look, f); }
    return { pos: this.orbitPos.clone(), look: this.orbitLook.clone(), fov: portrait ? 62 : 50, roll: 0 };
  }
  /** the title screen: your hero playing a match by itself, the camera circling round */
  private titleShot(dt: number): Shot {
    const me = this.s.me, side = this.r.aspect > 1.3 ? 1 : 0;
    if (!me.alive) { const k = this.s.actors.find((a) => a.alive && a.kind === "hero" && a.team === me.team) ?? me; return this.orbit(dt, k, 0.14, 0, side); }
    return this.orbit(dt, me, 0.14, 0, side);
  }
  private beginPlay() {
    this.phase = "play"; this.phaseT = 0; this.barsTo = 0;
    this.yaw = this.s.me.yaw; this.pitch = 0;
    this.tip("move");
    this.tip(`m:${this.def.mode}`);
    this.sfx("count", 0.55);
  }

  private update(dt: number, realDt: number) {
    const s = this.s;
    this.phaseT += realDt;
    if (this.bannerDur > 0) { this.bannerT += realDt; if (this.bannerT > this.bannerDur) this.setBanner(null); }
    this.lookActive = Math.max(0, this.lookActive - realDt);
    switch (this.phase) {
      case "intro":
        if (!this.cam.busy || this.phaseT > 9) { this.cam.release(0.25); this.beginPlay(); }
        break;
      case "clear": if (this.phaseT > 3.4) { this.nextStage(); return; } break;
      case "fail":
        if (this.phaseT > 3.4) {
          const kills = s.me.kills;
          this.o.onFail?.(this.def, kills * 2);
          const n = this.def.n;
          this.load(n);
          const a = this.o.assist(n);
          this.setBanner({ title: "TRY AGAIN", sub2: `Stage ${n} · ${this.label(this.def)}`, sub: a > 0 ? "The rivals ease off a little this time. You've got this!" : goalText(this.def), color: "#ffb02e", kind: "start", dur: 4 });
          this.sfx("start", 0.6);
          return;
        }
        break;
    }
    if (this.paused) return;
    if (this.phase === "title") {
      this.titleT += realDt;
      if (s.over || this.titleT > 80) { this.load(this.def.n, true); return; }
    }
    this.assist(realDt);
    this.seenT -= realDt;
    if (this.seenT <= 0 && this.phase === "play") {
      this.seenT = 0.12;
      this.seen.clear();
      const me = s.me, ey = s.eye(me);
      for (const o of s.actors) if (o.alive && !o.gone && s.enemies(me, o) && s.m.sees(me.x, ey, me.z, o.x, o.y + 1.1 * o.size, o.z)) this.seen.add(o.id);
    }
    if (this.phase === "play" || this.phase === "title" || this.phase === "clear" || this.phase === "fail") {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= DT && steps < 6) {
        if (this.phase === "play" || this.phase === "title") this.controls(DT);
        else { s.me.cmd = noCmd(); s.me.cmd.yaw = this.yaw; s.me.cmd.pitch = this.pitch; }
        s.step();
        this.acc -= DT; steps++;
        this.events();
        if (this.disposed || this.s !== s) return;
        if (this.phase === "play" && s.over) { if (s.over.win) this.clearStage(); else this.failStage(); break; }
      }
      if (steps === 6) this.acc = Math.min(this.acc, DT);
    }
    if (this.phase === "play") { this.watch(realDt); this.footsteps(realDt); }
    this.bars += (this.barsTo - this.bars) * Math.min(1, realDt * 4);
    const bk = Math.round(this.bars * 50) / 50;
    if (bk !== this.lastBars) { this.lastBars = bk; this.o.onBars?.(bk); }
    this.ambience(realDt);
    this.hudT -= realDt;
    if (this.hudT <= 0 && this.o.onHud) {
      this.hudT = 0.08;
      const hd = this.hud(), key = JSON.stringify(hd);
      if (key !== this.hudKey) { this.hudKey = key; this.o.onHud(hd); }
    }
  }
  private ambience(dt: number) {
    if (this.phase === "title" || this.phase === "intro") return;
    this.ambT -= dt;
    if (this.ambT <= 0) {
      const A = ARENAS[this.def.a];
      this.ambT = 8 + Math.random() * 9;
      const birds = !A.night && !this.def.mutators.includes("night") && (A.ground === "grass" || A.ground === "sand" || A.ground === "cobble" || A.ground === "planks") && Math.random() < 0.5;
      audio.play(flSound(birds ? "birds" : "wind"), { gain: birds ? 0.1 : 0.12, pan: (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.6), rate: 0.9 + Math.random() * 0.25 });
    }
  }
  /** the music follows the match: who's ahead, the clock, the cart's last stretch, the Warden */
  private watch(dt: number) {
    const s = this.s, d = this.def;
    let k = 0.55;
    const t = d.target || 1;
    if (s.mode === "clash" || s.mode === "duel" || s.mode === "point" || s.mode === "relic") k = 0.55 + 0.4 * clamp(Math.max(s.score[0], s.score[1]) / t, 0, 1);
    if (s.mode === "cart" || s.mode === "hold") k = 0.55 + 0.4 * clamp(s.cartS / Math.max(1, s.cartLen), 0, 1);
    if (s.mode === "ffa" || s.mode === "ladder") { let top = 0; for (const a of s.actors) top = Math.max(top, s.mode === "ladder" ? a.rung / LADDER.length : a.kills / t); k = 0.55 + 0.4 * clamp(top, 0, 1); }
    if (s.boss) k = s.boss.phase >= 3 ? 1 : s.boss.phase === 2 ? 0.9 : 0.8;
    if (s.time < 30 || s.overtime) k = Math.max(k, 0.9);
    this.music.intensity(k);
    // the Flare Point's tick while your side is scoring
    if (s.mode === "point") {
      const us = s.me.team === 0 ? 0 : 1;
      if (s.zoneWho === us) { this.zoneTick -= dt; if (this.zoneTick <= 0) { this.zoneTick = 1; this.sfxPos("zone_tick", 0.22, s.m.zone.x, 0.5, s.m.zone.z, 1.2); } }
      if (s.zoneWho !== this.zoneWas) {
        if (s.zoneWho === us) { this.sfx("zone_take", 0.6); this.pop("🔥 YOUR TEAM HOLDS THE POINT", ALLY_C, true); }
        else if (s.zoneWho === 1 - us && this.zoneWas === us) { this.sfx("zone_lost", 0.6); this.pop("The rivals took the point!", RIVAL_C, true); }
        else if (s.zoneWho === 2 && this.zoneWas >= 0) this.pop("⚔️ CONTESTED", "#ffd23a");
        this.zoneWas = s.zoneWho;
      }
    }
  }
  private footsteps(dt: number) {
    const s = this.s, me = s.me;
    if (me.alive && me.ground && me.moving > 1 && !me.brain) {
      this.stepT -= dt * (me.moving / 6.3);
      if (this.stepT <= 0) { this.stepT = 0.34; this.stepSide = 1 - this.stepSide; this.sfx("step", 0.13, 0.9 + Math.random() * 0.2, (this.stepSide ? 1 : -1) * 0.08); }
    }
  }

  // ---------------------------------------------------------------- events → effects, camera and sound
  private events() {
    const s = this.s;
    if (!s.events.length) return;
    const list = s.events.splice(0);
    for (const e of list) { this.onEvent(e, s); if (this.s !== s) return; }
  }
  private buzz(ms: number | number[]) { if (this.phase !== "title" && !this.autoAll) try { navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  private who(a: Actor | null) { return a ? (a.me ? "You" : a.name) : "The Warden"; }
  private colOf(a: Actor | null) { const s = this.s; return !a ? "#ff8a3a" : a.me ? "#ffd23a" : !s.ffa && a.team === s.me.team ? ALLY_C : RIVAL_C; }
  private onEvent(e: Ev, s: Sim) {
    const me = s.me, fp = this.phase === "play" && me.alive && !me.brain;
    this.r.event(e, fp);
    switch (e.k) {
      case "shot": {
        const a = s.byId(e.a);
        if (!a) break;
        const key = `shot_${e.gun}` as FlSfx;
        if (a.me) {
          this.sfx(key, e.gun === "longshot" || e.gun === "sunspark" ? 0.62 : e.gun === "thunder" ? 0.6 : 0.42, 0.96 + Math.random() * 0.08);
          if (!me.brain) {
            const g = GUNS[e.gun];
            this.kick = Math.min(1, this.kick + 0.35 + g.recoil * 0.2);
            this.eyes.kick(g.recoil * 0.006 * (1 - me.adsK * 0.5), (Math.random() - 0.5) * g.recoil * 0.004);
            if (g.recoil > 1.5) this.cam.kick(0.06);
          }
        } else {
          this.sfxPos(key, a.kind === "drone" ? 0.22 : 0.32, a.x, a.y + 1.3, a.z, 0.95 + Math.random() * 0.1);
          // a near miss whizzes past your ear
          if (a.team !== me.team && me.alive && e.hit !== me.id) {
            const dx = e.tx - e.x, dy = e.ty - e.y, dz = e.tz - e.z, L = Math.hypot(dx, dy, dz) || 1;
            const t = clamp(((me.x - e.x) * dx + (me.y + 1.4 - e.y) * dy + (me.z - e.z) * dz) / (L * L), 0, 1);
            const d = Math.hypot(e.x + dx * t - me.x, e.y + dy * t - me.y - 1.4, e.z + dz * t - me.z);
            if (d < 1.4 && t > 0.1) this.sfxPos("whiz", 0.3, e.x + dx * t, e.y + dy * t, e.z + dz * t, 0.9 + Math.random() * 0.3);
          }
        }
        break;
      }
      case "hit": {
        const a = s.byId(e.a), v = s.byId(e.v);
        if (a && a.me) { this.sfx(e.head ? "head" : "hit", e.head ? 0.55 : 0.38, e.kill ? 0.85 : 1 + Math.random() * 0.06); this.o.onHit?.(e.head, e.kill, e.dmg); }
        if (v && v.me) {
          this.sfx("hurt", 0.5, 0.95 + Math.random() * 0.1); this.buzz(25); this.o.onFlash?.("hurt");
          this.cam.kick(0.08);
          if (a) { const ang = angDiff(this.yaw, Math.atan2(-(a.x - me.x), -(a.z - me.z))); this.o.onHurt?.(ang); }
        }
        break;
      }
      case "ko": {
        const a = s.byId(e.a), v = s.byId(e.v);
        if (!v) break;
        this.o.onFeed?.({ id: ++this.feedId, killer: this.who(a), victim: this.who(v), how: e.how, head: e.head, kc: this.colOf(a), vc: this.colOf(v), me: !!(a?.me || v.me) });
        if (a && a.me) {
          this.sfx("ko", 0.7); this.buzz(30); this.cam.punchIn(0.25);
          const msg = e.multi >= 4 ? "RAMPAGE!" : e.multi === 3 ? "TRIPLE TAKEDOWN!" : e.multi === 2 ? "DOUBLE TAKEDOWN!" : e.head ? "HEADSHOT!" : "TAKEDOWN";
          this.pop(`${msg}  ✖ ${v.name}`, e.multi >= 2 ? "#ff8a3a" : e.head ? "#ffd23a" : "#ffffff", true);
          if (e.multi >= 2) this.sfx("multi", 0.6, 0.9 + e.multi * 0.08);
          if (e.streak === 3 || e.streak === 5 || e.streak === 8) { this.sfx("streak", 0.6); this.pop(e.streak === 3 ? "🔥 ON FIRE — 3 in a row" : e.streak === 5 ? "⚡ UNSTOPPABLE — 5 in a row" : "👑 LEGENDARY — 8 in a row", "#ffb03a", true); }
        } else this.sfxPos("ko_far", 0.4, e.x, e.y + 1, e.z);
        if (v.me) {
          this.sfx("down", 0.7); this.buzz([40, 40, 80]); this.music.duck(1.2);
          this.killAt = { x: e.x, y: e.y, z: e.z, yaw: this.yaw }; this.killer = e.a; this.killerName = a ? a.name : "the Warden"; this.killLook.set(0, 0, 0);
          this.fireHeld = false;
          this.tip("down");
        }
        break;
      }
      case "spawn": { const a = s.byId(e.a); if (a?.me) { this.sfx("spawn", 0.5); this.yaw = a.yaw; this.pitch = 0; this.killAt = null; } break; }
      case "reload": { const a = s.byId(e.a); if (a?.me) this.sfx("reload", 0.4); break; }
      case "empty": { const a = s.byId(e.a); if (a?.me) this.sfx("empty", 0.4); break; }
      case "swap": { const a = s.byId(e.a); if (a?.me) this.sfx("swap", 0.4); break; }
      case "jump": { const a = s.byId(e.a); if (a?.me) this.sfx("jump", 0.28, e.air ? 1.2 : 1); break; }
      case "land": { const a = s.byId(e.a); if (a?.me) { this.sfx("land", e.hard ? 0.4 : 0.22); this.eyes.land(e.hard ? 1.6 : 0.7); } break; }
      case "pad": { const a = s.byId(e.a); if (a) { if (a.me) { this.sfx("pad", 0.6); this.tip("pad"); } else this.sfxPos("pad", 0.35, a.x, a.y, a.z); } break; }
      case "throw": { const a = s.byId(e.a); if (a) { if (a.me) { this.sfx("throw", 0.5); this.throwT = 1; } else this.sfxPos("throw", 0.3, a.x, a.y + 1.3, a.z); } break; }
      case "boom": {
        const near = Math.hypot(e.x - me.x, e.z - me.z);
        this.sfxPos(e.kind === "orb" ? "orb" : e.kind === "rocket" ? "rocket" : "jar", 0.75, e.x, e.y, e.z);
        if (near < 12) this.cam.kick(clamp(0.7 - near * 0.05, 0.1, 0.6));
        break;
      }
      case "projhit": this.sfxPos(e.kind === "hatchet" ? "hatchet" : "star", 0.45, e.x, e.y, e.z); break;
      case "slam": { const a = s.byId(e.a); this.sfxPos("slam", 0.75, e.x, e.y, e.z); if (a?.me) { this.slamT = 1; this.cam.kick(0.45); } break; }
      case "dash": { const a = s.byId(e.a); if (a) { if (a.me) { this.sfx("dash", 0.6); this.cam.punchIn(0.3); } else this.sfxPos("dash", 0.4, a.x, a.y + 1, a.z); } break; }
      case "grapple": { const a = s.byId(e.a); if (a) { if (a.me) this.sfx("grapple", 0.6); else this.sfxPos("grapple", 0.35, a.x, a.y + 1, a.z); } break; }
      case "blink": { const a = s.byId(e.a); if (a) { if (a.me) { this.sfx("blink", 0.6); this.cam.punchIn(0.2); } else this.sfxPos("blink", 0.35, a.x, a.y + 1, a.z); } break; }
      case "stun": { const v = s.byId(e.v); if (v?.me) { this.pop("⚡ STUNNED", "#ffe03a", true); this.buzz(60); } break; }
      case "slow": { const v = s.byId(e.v); if (v?.me) this.pop("Slowed!", "#7ac8ff"); break; }
      case "mark": { const v = s.byId(e.v); if (v?.me) this.pop("🪓 You're marked — they can see you!", RIVAL_C); break; }
      case "card": { const a = s.byId(e.a); if (a?.me && !a.brain) { this.sfx("card", 0.6); this.pop(`🃏 CARD ${e.tier} READY — tap CARD`, "#ffd23a", true); this.tip("card"); } break; }
      case "flip": { const a = s.byId(e.a); if (a?.me) { const c = cardById(e.card); this.sfx("flip", 0.6); this.pop(`${c.icon} ${c.name.toUpperCase()} — ${c.desc}`, c.col, true); } break; }
      case "relic_pick": { const a = s.byId(e.a); if (a?.me) { this.sfx("relic", 0.55, 1 + Math.min(6, a.carry) * 0.05); this.pop(`💎 +${e.n} — carrying ${a.carry}. Bring them to the altar!`, ARENAS[this.def.a].accent); this.tip("relic"); } break; }
      case "relic_bank": {
        const a = s.byId(e.a), ours = e.team === (me.team === 0 ? 0 : 1);
        this.sfx("bank", ours ? 0.7 : 0.45, ours ? 1 : 0.8);
        this.pop(ours ? `💎 +${e.n} FOR YOUR TEAM${a?.me ? " — nice run!" : ""}` : `The rivals banked ${e.n}`, ours ? ALLY_C : RIVAL_C, ours);
        break;
      }
      case "cart": if (e.state === "contest") this.pop("⚔️ The cart is contested!", "#ffd23a"); else if (e.state === "move" && s.mode === "cart") this.sfx("cart", 0.4); break;
      case "checkpoint": this.sfx("checkpoint", 0.75); this.pop(s.mode === "cart" ? "🚩 CHECKPOINT! +45 seconds" : "The rivals reached a checkpoint!", s.mode === "cart" ? "#7aff9a" : RIVAL_C, true); break;
      case "rung": { const a = s.byId(e.a); if (a?.me) { this.sfx("rung", 0.65, 0.9 + e.rung * 0.04); const g = GUNS[LADDER[Math.min(LADDER.length - 1, e.rung)]]; this.pop(`🪜 NEXT GUN: ${g.icon} ${g.name.toUpperCase()}${e.rung === LADDER.length - 1 ? " — one takedown wins!" : ""}`, e.rung === LADDER.length - 1 ? "#ffd23a" : "#ffffff", true); } break; }
      case "lead": { const ours = e.team === (me.team === 0 ? 0 : 1); this.sfx(ours ? "lead" : "behind", 0.55); this.pop(ours ? "▲ YOUR TEAM TAKES THE LEAD" : "▼ THE RIVALS TAKE THE LEAD", ours ? "#7aff9a" : "#ffb02e", true); break; }
      case "close": { const ours = e.team === (me.team === 0 ? 0 : 1); this.pop(ours ? "Almost there — finish it!" : "The rivals are close — hold on!", ours ? "#7aff9a" : "#ffb02e", true); break; }
      case "warn":
        if (e.kind === "laser") { this.sfx("laser", 0.6); this.pop("JUMP THE LASER!", RIVAL_C, true); this.tip("laser"); }
        else if (e.kind === "barrage") { this.sfx("warn", 0.55); this.tip("rings"); }
        else if (e.kind === "stomp") { this.sfx("warn", 0.5, 0.8); }
        else if (e.kind === "drones") { this.sfx("warn", 0.5, 1.2); this.pop("🛸 Drones incoming!", "#ffb03a"); }
        break;
      case "strike": this.sfxPos("rocket", 0.6, e.x, 0, e.z); { const d = Math.hypot(e.x - me.x, e.z - me.z); if (d < 9) this.cam.kick(0.4 - d * 0.03); } break;
      case "stomp": if (s.boss) { this.sfxPos("stomp", 0.9, s.boss.x, 0, s.boss.z); this.cam.kick(0.7); this.buzz(50); this.tip("wave"); } break;
      case "boss_hit": if (e.weak) this.sfx("boss_hit", 0.3, 1 + Math.random() * 0.1); break;
      case "boss_phase": this.sfx("boss_phase", 0.8); this.cam.kick(0.6); this.setBanner({ title: `PHASE ${e.phase}`, sub: e.phase === 2 ? "Drones join the fight — the Warden speeds up!" : "Last phase — everything at once!", color: "#ff5a4a", kind: "info", dur: 2.6 }); break;
      case "boss_down": this.sfx("boss_down", 0.9); this.cam.slowMo(0.3, 1.8); this.cam.kick(1); break;
      case "overtime": this.sfx("overtime", 0.7); this.setBanner({ title: "OVERTIME", sub: "Tied! 30 more seconds — next score wins it.", color: "#ffd23a", kind: "info", dur: 2.6 }); break;
    }
  }
  private clearStage() {
    const s = this.s, d = this.def, me = s.me;
    this.phase = "clear"; this.phaseT = 0; this.won = true;
    this.orbitA = this.yaw + Math.PI * 0.75; this.orbitAt.set(me.x, me.y, me.z); this.orbitPos.copy(this.cam.cur.pos); this.orbitLook.copy(this.cam.cur.look); this.orbitSnap = false;
    this.fireHeld = false;
    this.sfx("win", 0.85); this.music.duck(2.6);
    this.cam.slowMo(0.35, 1.2);
    this.o.onFlash?.("win");
    const coins = (d.mode === "boss" ? 60 : 20) + me.kills * 2 + Math.floor(d.n / 50) * 2;
    const title = d.mode === "boss" ? "WARDEN DOWN!" : s.mode === "ffa" || s.mode === "ladder" ? (s.placeOf(me) === 1 ? "1ST PLACE!" : "STAGE CLEAR!") : "VICTORY!";
    const line = s.mode === "ffa" || s.mode === "ladder" ? `Finished ${ordinal(s.placeOf(me))}` : s.mode === "cart" ? "The cart made it!" : s.mode === "hold" ? "You held the line!" : s.boss ? "" : `${Math.floor(s.score[0])} – ${Math.floor(s.score[1])}`;
    this.setBanner({ title, sub: `+${coins} coins · ${me.kills} takedown${me.kills === 1 ? "" : "s"}${me.deaths === 0 ? " · not taken down once!" : ""}`, sub2: line, color: "#ffe14a", kind: "clear", dur: 3.3 });
    this.o.onClear?.(d, coins, me.kills);
  }
  private failStage() {
    if (this.phase === "fail") return;
    const s = this.s;
    this.phase = "fail"; this.phaseT = 0; this.fireHeld = false;
    this.orbitAt.set(s.me.x, s.me.y, s.me.z); this.orbitA = this.yaw + Math.PI;
    this.sfx("fail", 0.85); this.music.duck(3);
    const why = s.over?.why === "time" ? (s.mode === "cart" ? "The clock ran out before the cart got there" : s.mode === "boss" ? "The Warden outlasted the clock" : "Time's up") : s.mode === "ffa" || s.mode === "ladder" ? `Finished ${ordinal(s.placeOf(s.me))} — needed top ${this.def.place}` : s.mode === "hold" ? "Their cart reached the gate" : "The rivals got there first";
    this.setBanner({ title: "MATCH LOST", sub: why, sub2: `Restarting stage ${this.def.n}…`, color: "#ff5a4a", kind: "fail", dur: 3.3 });
  }

  private sfx(k: FlSfx, gain: number, rate = 1, pan = 0) {
    if (this.phase === "title") return;
    const now = performance.now();
    if (now - (this.sndT[k] ?? 0) < 40) return;
    this.sndT[k] = now;
    audio.play(flSound(k), { gain, rate, pan, duck: k === "win" || k === "fail" || k === "boss_down" });
  }
  /** a sound somewhere in the arena: panned by where it is from the camera, quieter far away */
  private sfxPos(k: FlSfx, gain: number, x: number, y: number, z: number, rate = 1) {
    if (this.phase === "title") return;
    const now = performance.now(), key = "p:" + k;
    if (now - (this.sndT[key] ?? 0) < 35) return;
    this.sndT[key] = now;
    const c = this.r.camera.position;
    _r.setFromMatrixColumn(this.r.camera.matrixWorld, 0);
    const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz, (y - c.y) * 0.5);
    const pan = d < 0.5 ? 0 : clamp(((dx * _r.x + dz * _r.z) / Math.max(0.01, Math.hypot(dx, dz))) * Math.min(1, d / 3), -1, 1) * 0.85;
    const far = clamp(1 - d / 60, 0.08, 1);
    audio.play(flSound(k), { gain: gain * far * far, pan, rate });
  }

  hud(): Hud {
    const s = this.s, d = this.def, me = s.me, H = heroById(me.hero), g = GUNS[me.guns[me.slot]];
    const us = me.team === 0 ? 0 : 1, them = 1 - us;
    let lead = 0; for (const a of s.actors) if (a !== me && a.kind === "hero") lead = Math.max(lead, s.mode === "ladder" ? a.rung : a.kills);
    const qcd = H.q.cd, ecd = H.e.cd;
    const nextMark = FLARE_MARKS[Math.min(me.marks, FLARE_MARKS.length - 1)], prevMark = me.marks > 0 ? FLARE_MARKS[me.marks - 1] : 0;
    const flare = me.marks >= FLARE_MARKS.length ? 1 : clamp((me.flare - prevMark) / (nextMark - prevMark), 0, 1);
    // the objective marker on screen
    let obj: Hud["obj"] = null;
    if (this.phase === "play") {
      let ox = 0, oy = 0, oz = 0, icon = "", col = "#ffffff", show = false;
      if (s.mode === "point") { ox = s.m.zone.x; oy = 2.5; oz = s.m.zone.z; icon = "🔥"; col = s.zoneWho === us ? ALLY_C : s.zoneWho === them ? RIVAL_C : "#ffd23a"; show = true; }
      else if (s.mode === "relic" && me.carry > 0) { ox = s.m.altar.x; oy = 3; oz = s.m.altar.z; icon = "💎"; col = ARENAS[d.a].accent; show = true; }
      else if (s.mode === "cart" || s.mode === "hold") { const p = s.cartPos(); ox = p.x; oy = p.y + 2.2; oz = p.z; icon = "🛒"; col = s.cartState === "contest" ? "#ffd23a" : s.mode === "cart" ? ALLY_C : RIVAL_C; show = true; }
      else if (s.boss && !s.boss.down) { ox = s.boss.x; oy = 5; oz = s.boss.z; icon = "🎯"; col = "#ffb03a"; show = true; }
      if (show) { const p = this.r.project(ox, oy, oz); obj = { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000, front: p.front, d: Math.round(Math.hypot(ox - me.x, oz - me.z)), col, icon }; }
    }
    const ffa = s.mode === "ffa" || s.mode === "ladder";
    return {
      n: d.n, arena: ARENAS[d.a].name, remix: d.remix, mode: d.mode, modeName: MODE_NAME[d.mode], modeIcon: MODE_ICON[d.mode], goal: goalText(d),
      muts: d.mutators.map((m) => MUT_ICON[m]).join(" "), phase: this.phase, auto: this.autoAll, acc: this.color(d),
      us: Math.floor(s.score[us]), them: Math.floor(s.score[them]), target: d.target, time: Math.max(0, Math.ceil(s.time)), overtime: s.overtime,
      place: ffa ? s.placeOf(me) : 0, places: d.place, kills: me.kills, lead, rung: me.rung, rungs: LADDER.length, rungK: me.rungK, carry: me.carry,
      zone: s.zoneWho === us ? 1 : s.zoneWho === them ? -1 : s.zoneWho === 2 ? 2 : 0,
      cart: s.cartLen > 0 ? Math.round((s.cartS / s.cartLen) * 200) / 200 : 0, cartState: s.cartState,
      boss: s.boss ? Math.round((Math.max(0, s.boss.hp) / s.boss.maxHp) * 200) / 200 : -1, bossName: s.boss ? bossName(d.boss) : "", bossPhase: s.boss?.phase ?? 0,
      hp: Math.ceil(Math.max(0, me.hp)), maxHp: me.maxHp, shield: Math.ceil(me.shield), alive: me.alive, back: me.alive ? 0 : Math.ceil(me.respawnT), killer: this.killerName,
      gun: g.name, gunIcon: g.icon, mag: me.mag[me.slot], magMax: s.magOf(me, me.slot), reload: me.reloadT > 0 ? Math.round((1 - me.reloadT / (g.reload * (me.cards.includes("quickhands") ? 0.6 : 1))) * 20) / 20 : 0,
      gun2: GUNS[me.guns[1 - me.slot]].name, canSwap: s.mode !== "ladder",
      q: Math.round((1 - me.qT / qcd) * 20) / 20, qIcon: H.q.icon, qName: H.q.name, e: Math.round((1 - me.eT / ecd) * 20) / 20, eIcon: H.e.icon, eName: H.e.name,
      flare: Math.round(flare * 40) / 40, marks: me.marks, ready: me.ready, cards: me.cards.map((c: CardId) => CARDS.find((k) => k.id === c)?.icon ?? ""),
      ads: me.ads, scope: g.id === "longshot" && me.adsK > 0.85, sniper: g.id === "longshot", carried: me.carry,
      obj,
    };
  }
  get isAuto() { return this.autoAll; }
  /** let the game play itself (for the preview clip and tests) */
  autopilot(on: boolean, skill = 0.8) {
    this.autoAll = on;
    const me = this.s.me;
    if (on && !me.brain) me.brain = new Brain(this.s, me, skill, hash(this.def.seed, 99));
    if (!on && me.brain && this.phase !== "title") me.brain = null;
  }
  tipText(m: MatchMode) { return MODE_TIP[m]; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.music.dispose();
    this.r.dispose();
    const g = window as unknown as { __flarepoint?: FlSession };
    if (g.__flarepoint === this) delete g.__flarepoint;
  }
}
const RESPAWN_T = 3.5;
