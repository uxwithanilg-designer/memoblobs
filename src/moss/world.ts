// Mossblade — a stage in play. Pip runs, jumps (higher the longer you hold) and jumps again in mid-air, slides down
// walls and kicks off them, dash-slashes in eight directions and shoots his seed blaster. Any slash in the air — an
// enemy, a spirit lamp, a bomb flower, a mine, a cage — gives the dash and the double jump back and bounces Pip up, so
// a skilled player chains across whole pits without landing (the combo). Thorns, pits and crushers send you back to
// the last flag; enemies knock a heart off; out of hearts you start again from the last flag with full hearts. Each
// of the fourteen enemies has its own habit; the four kinds of boss each fight in their own way and are stunned by
// their own mistakes. Plain data: the renderer and the session read it.
import { Rng, clamp, hash } from "./core";
import { LANDS, type BossKind, type Foe, type Land } from "./lands";
import { CRUMBLE, E, PLAT, SOLID, SPIKE_D, SPIKE_L, SPIKE_R, SPIKE_U, TS, buildLevel, type Level } from "./level";
import type { StageDef } from "./stages";

// physics, in pixels and seconds
const RUN = 124, ACC = 1200, AIR_ACC = 900, FRICTION = 1400, GRAV = 760, JUMP = 292, AIR_JUMP = 272, MAXFALL = 390, WALL_FALL = 72;
const GUN_CD = 0.17, GUN_V = 430, GUN_LIFE = 0.62;
const DASH_V = 360, DASH_T = 0.155, COYOTE = 0.09, BUFFER = 0.13, WALLJ_X = 150, WALLJ_Y = 255, BOUNCE = 215;
export const PW = 10, PH = 14;

export interface Input { x: number; y: number; jump: boolean; jumpPress: boolean; dashPress: boolean; shoot: boolean }
export interface Player {
  x: number; y: number; vx: number; vy: number; face: 1 | -1;
  ground: boolean; coyote: number; buf: number; jumpHeld: boolean;
  dashes: number; maxDash: number; dashT: number; dx: number; dy: number;
  wall: -1 | 0 | 1; wallLock: number; inv: number; alive: boolean; deadT: number;
  combo: number; best: number; anim: number; land: number; trail: { x: number; y: number; t: number }[];
  /** jumps left in the air */
  jumps: number; gunCd: number; shotT: number; sx: number; sy: number;
}
export interface Bullet { x: number; y: number; vx: number; vy: number; life: number }
export interface FoeE { k: Foe; x: number; y: number; vx: number; vy: number; hp: number; max: number; t: number; cd: number; dir: number; state: number; alive: boolean; flash: number; hx: number; hy: number; w: number; h: number; respawn: number }
export interface Shot { x: number; y: number; vx: number; vy: number; life: number; grav: number; big: boolean }
export interface Thing { k: "lamp" | "bomb" | "spring" | "seed" | "cage" | "flag" | "door" | "crusher" | "mover"; x: number; y: number; x0: number; cd: number; on: boolean; a: number; b: number; t: number; px: number; py: number }
export interface Boss { kind: BossKind; name: string; x: number; y: number; vx: number; vy: number; w: number; h: number; hp: number; max: number; tier: number; state: string; t: number; dir: number; stun: number; inv: number; flash: number; alive: boolean; awake: boolean; phase2: boolean; cycle: number; tx: number; ground: boolean }
export type WEvent =
  | { t: "jump" } | { t: "walljump" } | { t: "land"; v: number } | { t: "dash"; dx: number; dy: number }
  | { t: "hit"; x: number; y: number; combo: number; kill: boolean; foe: string } | { t: "lamp"; x: number; y: number; combo: number } | { t: "bomb"; x: number; y: number }
  | { t: "spring"; x: number; y: number } | { t: "seed"; x: number; y: number } | { t: "cage"; x: number; y: number } | { t: "flag"; x: number; y: number }
  | { t: "hurt"; x: number; y: number; spike: boolean } | { t: "respawn" } | { t: "dead" } | { t: "door" } | { t: "locked" }
  | { t: "shoot"; x: number; y: number } | { t: "slam"; x: number; y: number } | { t: "crumble"; x: number; y: number }
  | { t: "bossWake" } | { t: "bossHit"; x: number; y: number; hp: number } | { t: "bossStun"; x: number; y: number } | { t: "bossDown"; x: number; y: number } | { t: "bossAttack"; x: number; y: number; k: string }
  | { t: "gate" } | { t: "timeUp" } | { t: "combo"; n: number } | { t: "airjump" } | { t: "gun"; x: number; y: number } | { t: "pop"; x: number; y: number } | { t: "heal" };

export class World {
  def: StageDef; land: Land; sky: Land; L: Level; r: Rng;
  t: Uint8Array; w: number; h: number;
  P: Player;
  foes: FoeE[] = []; shots: Shot[] = []; things: Thing[] = []; boss: Boss | null = null; bullets: Bullet[] = [];
  /** which flag the player last touched (−1: none yet) */
  cp = -1; private revive = false;
  crumbles: { i: number; t: number; gone: number }[] = [];
  events: WEvent[] = [];
  hearts: number; maxHearts: number;
  seeds = 0; rescued = 0; kills = 0; time: number; elapsed = 0;
  check = { x: 0, y: 0 };
  thorn = -9999; thornV = 0;
  done = false; active = true; immortal = false; auto = false;
  dirty = new Set<number>();
  input: Input = { x: 0, y: 0, jump: false, jumpPress: false, dashPress: false, shoot: false };
  private lockedT = 0; private bot = { stuck: 0, lastX: 0 };
  gateX = -1;

  constructor(def: StageDef, salt = 0) {
    this.def = def; this.land = LANDS[def.land]; this.sky = LANDS[def.sky];
    this.r = new Rng(hash(def.seed, salt, 5));
    this.L = buildLevel(def, this.land, salt);
    this.t = this.L.t; this.w = this.L.w; this.h = this.L.h;
    this.hearts = this.maxHearts = def.hearts;
    this.time = def.time;
    const sx = this.L.startX * TS, sy = (this.L.startY + 1) * TS;
    this.P = { x: sx, y: sy, vx: 0, vy: 0, face: 1, ground: true, coyote: 0, buf: 0, jumpHeld: false, dashes: 1, maxDash: 1, dashT: 0, dx: 1, dy: 0, wall: 0, wallLock: 0, inv: 0, alive: true, deadT: 0, combo: 0, best: 0, anim: 0, land: 0, trail: [], jumps: 1, gunCd: 0, shotT: 0, sx: 1, sy: 0 };
    this.check = { x: sx, y: sy };
    const up = Math.floor(def.d * 2.5);
    const size: Record<Foe, [number, number, number]> = {
      goblin: [12, 14, 1 + Math.floor(def.d * 1.5)], frog: [12, 10, 1], drone: [12, 10, 1 + Math.floor(def.d * 1.2)], mine: [12, 12, 1], turret: [12, 13, 2 + Math.floor(def.d)], bat: [12, 9, 1], knight: [14, 20, 3 + up], wisp: [11, 12, 2],
      slime: [14, 11, 2 + Math.floor(def.d * 2)], minislime: [9, 7, 1], hedgehog: [13, 11, 2 + Math.floor(def.d * 1.5)], archer: [12, 16, 2 + Math.floor(def.d * 1.5)], gunner: [16, 14, 3 + up], hornet: [12, 10, 1 + Math.floor(def.d * 1.2)], golem: [22, 26, 6 + up * 2],
    };
    const GROUND = new Set<Foe>(["goblin", "frog", "knight", "turret", "slime", "minislime", "hedgehog", "archer", "gunner", "golem"]);
    for (const e of this.L.ents) {
      const x = e.x * TS, y = e.y * TS;
      if (e.k in size) {
        const [w, h, hp] = size[e.k as Foe];
        const ground = GROUND.has(e.k as Foe);
        this.foes.push({ k: e.k as Foe, x, y: ground ? y + TS - h / 2 : y, vx: 0, vy: 0, hp, max: hp, t: this.r.next() * 3, cd: 1 + this.r.next() * 2, dir: this.r.chance(0.5) ? 1 : -1, state: 0, alive: true, flash: 0, hx: x, hy: ground ? y + TS - h / 2 : y, w, h, respawn: 0 });
      } else if (e.k === "boss") {
        const B = def.boss!, tier = e.a ?? 1;
        const dims: Record<BossKind, [number, number]> = { knight: [30, 40], queen: [40, 30], shroom: [40, 40], wyrm: [30, 30] };
        const [bw, bh] = dims[B.kind];
        const hp = 16 + tier * 6 + Math.round(def.d * 20);
        this.boss = { kind: B.kind, name: B.name, x, y: y + TS - bh / 2, vx: 0, vy: 0, w: bw, h: bh, hp, max: hp, tier, state: "idle", t: 0, dir: -1, stun: 0, inv: 0, flash: 0, alive: true, awake: false, phase2: false, cycle: 0, tx: x, ground: true };
      } else if (e.k === "gate") this.gateX = Math.round(e.x);
      else if (e.k !== "start") this.things.push({ k: e.k as Thing["k"], x, y, x0: x, cd: 0, on: e.k === "door", a: e.a ?? 0, b: e.b ?? 0, t: 0, px: x, py: y });
    }
    if (def.goal === "chase") { this.thorn = -6 * TS; this.thornV = (3.6 + def.d * 2) * TS; }
  }

  // ---------------------------------------------------------------- tiles
  tile(tx: number, ty: number) { return tx < 0 || tx >= this.w || ty < 0 ? SOLID : ty >= this.h ? E : this.t[ty * this.w + tx]; }
  solidAt(px: number, py: number) { const v = this.tile(Math.floor(px / TS), Math.floor(py / TS)); return v === SOLID || v === CRUMBLE; }
  /** does a box overlap solid tiles */
  private hitsSolid(x0: number, y0: number, x1: number, y1: number) {
    for (let ty = Math.floor(y0 / TS); ty <= Math.floor((y1 - 0.01) / TS); ty++) for (let tx = Math.floor(x0 / TS); tx <= Math.floor((x1 - 0.01) / TS); tx++) { const v = this.tile(tx, ty); if (v === SOLID || v === CRUMBLE) return true; }
    return false;
  }
  private spikeHit(x0: number, y0: number, x1: number, y1: number) {
    for (let ty = Math.floor(y0 / TS); ty <= Math.floor((y1 - 0.01) / TS); ty++) for (let tx = Math.floor(x0 / TS); tx <= Math.floor((x1 - 0.01) / TS); tx++) {
      const v = this.tile(tx, ty), X = tx * TS, Y = ty * TS;
      let a: [number, number, number, number] | null = null;
      if (v === SPIKE_U) a = [X + 2, Y + 8, X + 14, Y + 16]; else if (v === SPIKE_D) a = [X + 2, Y, X + 14, Y + 8];
      else if (v === SPIKE_L) a = [X + 8, Y + 2, X + 16, Y + 14]; else if (v === SPIKE_R) a = [X, Y + 2, X + 8, Y + 14];
      if (a && x1 > a[0] && x0 < a[2] && y1 > a[1] && y0 < a[3]) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the step
  step(dt: number) {
    this.elapsed += dt;
    if (this.auto) this.botInput();
    const P = this.P;
    if (P.alive) this.movePlayer(dt);
    else { P.deadT -= dt; if (P.deadT <= 0) this.respawn(); }
    this.stepThings(dt);
    this.stepFoes(dt);
    this.stepShots(dt);
    this.stepBullets(dt);
    if (this.boss) this.stepBoss(dt);
    this.stepCrumbles(dt);
    if (this.thornV && this.active && !this.done && this.elapsed > 2) {
      this.thorn += this.thornV * dt;
      if (P.alive && P.x < this.thorn + 10) { this.hurt(P.x, P.y, true); }
    }
    this.input.jumpPress = false; this.input.dashPress = false;
  }

  private movePlayer(dt: number) {
    const P = this.P, I = this.input;
    P.inv = Math.max(0, P.inv - dt); P.wallLock = Math.max(0, P.wallLock - dt); P.land = Math.max(0, P.land - dt * 4);
    P.anim += dt;
    if (I.jumpPress) P.buf = BUFFER; else P.buf = Math.max(0, P.buf - dt);
    P.coyote = P.ground ? COYOTE : Math.max(0, P.coyote - dt);
    // dash
    if (I.dashPress && P.dashes > 0 && P.dashT <= 0) {
      let dx = I.x, dy = I.y;
      if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) { dx = P.face; dy = 0; }
      const l = Math.hypot(dx, dy); dx /= l; dy /= l;
      // snap to eight directions
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      P.dx = Math.cos(a); P.dy = Math.sin(a);
      if (Math.abs(P.dx) > 0.1) P.face = P.dx > 0 ? 1 : -1;
      P.dashT = DASH_T; P.dashes--;
      this.events.push({ t: "dash", dx: P.dx, dy: P.dy });
    }
    if (P.dashT > 0) {
      P.dashT -= dt;
      P.vx = P.dx * DASH_V; P.vy = P.dy * DASH_V;
      P.trail.push({ x: P.x, y: P.y, t: 0.22 });
      if (P.dashT <= 0) { P.vx *= 0.45; P.vy = P.dy < 0 ? P.vy * 0.35 : P.vy * 0.5; }
    } else {
      // run
      const want = clamp(I.x, -1, 1) * RUN;
      if (P.wallLock <= 0) {
        const acc = Math.abs(want) > 1 ? (P.ground ? ACC : AIR_ACC) : P.ground ? FRICTION : AIR_ACC * 0.4;
        P.vx += clamp(want - P.vx, -acc * dt, acc * dt);
      }
      if (Math.abs(I.x) > 0.3 && P.wallLock <= 0) P.face = I.x > 0 ? 1 : -1;
      // wall slide
      P.wall = 0;
      if (!P.ground) {
        if (this.hitsSolid(P.x + PW / 2, P.y - PH + 2, P.x + PW / 2 + 2, P.y - 2)) P.wall = 1;
        else if (this.hitsSolid(P.x - PW / 2 - 2, P.y - PH + 2, P.x - PW / 2, P.y - 2)) P.wall = -1;
      }
      const sliding = P.wall !== 0 && P.vy > 0 && I.x * P.wall > 0.3;
      P.vy = Math.min(sliding ? WALL_FALL : MAXFALL, P.vy + GRAV * dt * (P.vy < 0 && !I.jump ? 1.6 : 1));
      // jump: from the ground (or just off it), or off a wall
      if (P.buf > 0) {
        if (P.coyote > 0) { P.vy = -JUMP; P.ground = false; P.coyote = 0; P.buf = 0; this.events.push({ t: "jump" }); }
        else if (P.wall !== 0) { P.vy = -WALLJ_Y; P.vx = -P.wall * WALLJ_X; P.face = (-P.wall) as 1 | -1; P.wallLock = 0.14; P.buf = 0; this.events.push({ t: "walljump" }); }
        else if (P.jumps > 0 && I.jumpPress) { P.vy = -AIR_JUMP; P.jumps--; P.buf = 0; this.events.push({ t: "airjump" }); }
      }
    }
    if (P.trail.length) { for (const q of P.trail) q.t -= dt; while (P.trail.length && P.trail[0].t <= 0) P.trail.shift(); }
    P.gunCd -= dt; P.shotT = Math.max(0, P.shotT - dt);
    if (I.shoot && P.gunCd <= 0) {
      let ax = I.x, ay = I.y;
      if (Math.abs(ax) < 0.3 && Math.abs(ay) < 0.3) { ax = P.face; ay = 0; }
      const a = Math.round(Math.atan2(ay, ax) / (Math.PI / 4)) * (Math.PI / 4);
      P.sx = Math.cos(a); P.sy = Math.sin(a);
      if (Math.abs(P.sx) > 0.1) P.face = P.sx > 0 ? 1 : -1;
      const bx = P.x + P.sx * 9, by = P.y - PH / 2 - 1 + P.sy * 7;
      this.bullets.push({ x: bx, y: by, vx: P.sx * GUN_V, vy: P.sy * GUN_V, life: GUN_LIFE });
      P.gunCd = GUN_CD; P.shotT = 0.12;
      this.events.push({ t: "gun", x: bx, y: by });
    }
    // move and collide, one axis at a time
    const wasGround = P.ground, vy0 = P.vy;
    P.x += P.vx * dt;
    if (this.hitsSolid(P.x - PW / 2, P.y - PH, P.x + PW / 2, P.y)) {
      if (P.vx > 0) P.x = Math.floor((P.x + PW / 2) / TS) * TS - PW / 2 - 0.01; else P.x = Math.ceil((P.x - PW / 2) / TS) * TS + PW / 2 + 0.01;
      if (P.dashT > 0 && Math.abs(P.dy) < 0.2) P.dashT = 0;
      P.vx = 0;
    }
    const oldY = P.y;
    P.y += P.vy * dt;
    P.ground = false;
    if (this.hitsSolid(P.x - PW / 2, P.y - PH, P.x + PW / 2, P.y)) {
      if (P.vy > 0) { P.y = Math.floor(P.y / TS) * TS - 0.01; P.ground = true; } else P.y = Math.ceil((P.y - PH) / TS) * TS + PH + 0.01;
      P.vy = 0;
    } else if (P.vy >= 0) {
      // one-way ledges and moving platforms: only from above
      const ty = Math.floor(P.y / TS);
      if (Math.floor(oldY / TS) < ty || oldY <= ty * TS + 0.5) {
        for (const tx of [Math.floor((P.x - PW / 2 + 1) / TS), Math.floor((P.x + PW / 2 - 1) / TS)]) if (this.tile(tx, ty) === PLAT && I.y < 0.6 && oldY <= ty * TS + 1) { P.y = ty * TS - 0.01; P.vy = 0; P.ground = true; break; }
      }
      for (const m of this.things) if (m.k === "mover" && P.x > m.x - 2 && P.x < m.x + 3 * TS + 2 && oldY <= m.y + 1 && P.y >= m.y) { P.y = m.y - 0.01; P.vy = 0; P.ground = true; P.x += m.px; }
    }
    if (P.ground) {
      if (!wasGround) { P.land = 1; this.events.push({ t: "land", v: vy0 }); }
      P.dashes = P.maxDash; P.jumps = 1;
      if (P.combo >= 2) this.events.push({ t: "combo", n: P.combo });
      P.combo = 0;
      // crumbling ground
      for (const tx of [Math.floor((P.x - PW / 2 + 1) / TS), Math.floor((P.x + PW / 2 - 1) / TS)]) {
        const ty = Math.floor((P.y + 1) / TS), i = ty * this.w + tx;
        if (this.tile(tx, ty) === CRUMBLE && !this.crumbles.some((c) => c.i === i)) { this.crumbles.push({ i, t: 0.45, gone: 0 }); this.events.push({ t: "crumble", x: tx * TS + 8, y: ty * TS }); }
      }
    }
    // hazards
    if (P.inv <= 0 && this.spikeHit(P.x - PW / 2 + 1, P.y - PH + 2, P.x + PW / 2 - 1, P.y)) this.hurt(P.x, P.y, true);
    if (P.y > this.h * TS + 40) this.hurt(P.x, P.y, true);
    if (P.x < 6) { P.x = 6; P.vx = 0; }
  }

  // ---------------------------------------------------------------- hits
  private dashing() { return this.P.dashT > 0 || this.P.trail.length > 0 && this.P.dashT > -0.04; }
  /** a successful slash: the dash comes back and Pip bounces */
  private refresh(x: number, y: number, bounce = true) {
    const P = this.P;
    P.dashes = P.maxDash; P.jumps = 1;
    if (!P.ground) P.combo++;
    P.best = Math.max(P.best, P.combo);
    if (bounce) { P.dashT = 0; P.vy = -BOUNCE; P.vx = P.vx * 0.6; }
    void x; void y;
  }
  private overlap(x: number, y: number, w: number, h: number, pad = 0) {
    const P = this.P;
    return P.x + PW / 2 + pad > x - w / 2 && P.x - PW / 2 - pad < x + w / 2 && P.y + pad > y - h / 2 && P.y - PH - pad < y + h / 2;
  }
  hurt(x: number, y: number, spike: boolean) {
    const P = this.P;
    if (!P.alive || P.inv > 0 || this.done) return;
    if (this.immortal) { if (spike) { P.x = this.check.x; P.y = this.check.y; P.vx = P.vy = 0; this.safeAhead(); } P.inv = 0.8; return; }
    this.events.push({ t: "hurt", x, y, spike });
    this.loseHeart();
    P.combo = 0;
    if (spike || this.hearts <= 0) { P.alive = false; P.deadT = this.hearts <= 0 ? 1.3 : 0.75; P.vx = 0; P.vy = 0; }
    else { P.inv = 1.3; P.vx = (P.x < x ? -1 : 1) * 160; P.vy = -200; P.dashT = 0; }
  }
  private loseHeart() {
    if (this.done) return;
    this.hearts--;
    if (this.hearts <= 0) { this.revive = true; this.events.push({ t: "dead" }); }
  }
  private respawn() {
    const P = this.P;
    if (this.revive) { this.revive = false; this.hearts = this.maxHearts; }
    P.alive = true; P.x = this.check.x; P.y = this.check.y; P.vx = P.vy = 0; P.inv = 1.4; P.dashes = P.maxDash; P.trail.length = 0;
    if (this.thornV && this.thorn > P.x - 6 * TS) this.thorn = P.x - 7 * TS;
    this.events.push({ t: "respawn" });
  }
  /** the autopilot never dies: after a fall it is put back on the ground a little ahead */
  private safeAhead() {
    const P = this.P;
    const stop = this.boss && this.boss.alive && this.gateX > 0 && P.x < this.gateX * TS ? this.gateX - 1 : this.w - 1;
    for (let tx = Math.floor(P.x / TS) + 1; tx < stop; tx++) for (let ty = 4; ty < this.h - 1; ty++) {
      if (this.tile(tx, ty) === SOLID && this.tile(tx, ty - 1) === E && this.tile(tx, ty - 2) === E && this.tile(tx + 1, ty) === SOLID && this.tile(tx + 1, ty - 1) === E) { P.x = tx * TS + TS; P.y = ty * TS - 0.01; this.check = { x: P.x, y: P.y }; return; }
    }
  }

  // ---------------------------------------------------------------- the stage's things
  private stepThings(dt: number) {
    const P = this.P, dash = this.dashing();
    for (const k of this.things) {
      if (k.k !== "door" && Math.abs(k.x - P.x) > 440) continue;
      k.cd = Math.max(0, k.cd - dt); k.t += dt;
      switch (k.k) {
        case "lamp":
          if (k.cd <= 0 && P.alive && this.overlap(k.x, k.y, 12, 12, 6)) { k.cd = 1.1; this.refresh(k.x, k.y, dash); this.events.push({ t: "lamp", x: k.x, y: k.y, combo: P.combo }); }
          break;
        case "bomb":
          if (k.cd <= 0 && P.alive && this.overlap(k.x, k.y, 14, 14, 5)) {
            k.cd = 3; this.refresh(k.x, k.y, false); P.dashT = 0; P.vy = -340; P.vx *= 0.5;
            this.events.push({ t: "bomb", x: k.x, y: k.y });
            for (const f of this.foes) if (f.alive && Math.hypot(f.x - k.x, f.y - k.y) < 48) this.damageFoe(f, 3);
          }
          break;
        case "spring":
          if (P.alive && P.vy > 0 && this.overlap(k.x, k.y + 4, 14, 8)) { P.vy = -430; P.dashes = P.maxDash; P.dashT = 0; k.cd = 0.3; this.events.push({ t: "spring", x: k.x, y: k.y }); }
          break;
        case "seed":
          if (!k.on && P.alive && this.overlap(k.x, k.y, 10, 10, 3)) { k.on = true; this.seeds++; this.events.push({ t: "seed", x: k.x, y: k.y }); }
          break;
        case "cage":
          if (!k.on && P.alive && this.overlap(k.x, k.y, 14, 14, 2) && (dash || !P.ground)) { k.on = true; this.rescued++; this.refresh(k.x, k.y, dash); this.events.push({ t: "cage", x: k.x, y: k.y }); }
          break;
        case "flag":
          if (!k.on && P.alive && this.overlap(k.x, k.y, 12, 30)) {
            k.on = true; this.check = { x: k.x, y: k.y + TS - 0.01 }; this.cp = this.things.filter((q) => q.k === "flag").indexOf(k);
            this.events.push({ t: "flag", x: k.x, y: k.y });
            if (this.hearts < this.maxHearts) { this.hearts++; this.events.push({ t: "heal" }); }
          }
          break;
        case "door":
          if (P.alive && !this.done && this.overlap(k.x, k.y, 20, 30)) {
            if (this.doorOpen()) { this.done = true; this.active = false; this.events.push({ t: "door" }); }
            else if (this.elapsed - this.lockedT > 2.5) { this.lockedT = this.elapsed; this.events.push({ t: "locked" }); }
          }
          break;
        case "crusher": {
          // wait up, slam down, wait, rise
          const per = Math.max(1.2, k.a), ph = ((k.t + k.b) % per) / per;
          const top = k.y, bottom = k.y + 3 * TS + 2;
          let y = top;
          if (ph < 0.45) y = top; else if (ph < 0.55) y = top + (bottom - top) * ((ph - 0.45) / 0.1) ** 2; else if (ph < 0.7) y = bottom; else y = bottom - (bottom - top) * ((ph - 0.7) / 0.3);
          if (k.py < bottom - 1 && y >= bottom - 1 && Math.abs(k.x - P.x) < 220) this.events.push({ t: "slam", x: k.x, y: bottom });
          k.py = y;
          if (P.alive && this.overlap(k.x, y + 8, 26, 30)) this.hurt(k.x, y, true);
          break;
        }
        case "mover": {
          const span = k.a * TS, sp = k.b * TS, ph = (k.t * sp) % (span * 2), nx = k.x0 + (ph < span ? ph : span * 2 - ph);
          k.px = nx - k.x; k.x = nx;
          break;
        }
      }
    }
  }
  /** resume at flag i (the save remembers the last one touched) */
  restoreFlag(i: number) {
    const flags = this.things.filter((q) => q.k === "flag");
    if (i < 0 || i >= flags.length) return;
    for (let k = 0; k <= i; k++) flags[k].on = true;
    const f = flags[i];
    this.cp = i; this.check = { x: f.x, y: f.y + TS - 0.01 };
    this.P.x = this.check.x; this.P.y = this.check.y; this.P.vx = this.P.vy = 0;
    if (this.thornV) this.thorn = this.P.x - 9 * TS;
  }
  doorOpen() {
    const d = this.def;
    switch (d.goal) {
      case "seeds": return this.seeds >= d.target;
      case "rescue": return this.rescued >= d.target;
      case "combo": return this.P.best >= d.target;
      case "hunt": return this.kills >= d.target;
      case "boss": return !!this.boss && !this.boss.alive;
      default: return true;
    }
  }
  progress() {
    const d = this.def;
    switch (d.goal) {
      case "seeds": return this.seeds;
      case "rescue": return this.rescued;
      case "combo": return this.P.best;
      case "hunt": return this.kills;
      case "boss": return this.boss && !this.boss.alive ? 1 : 0;
      default: return this.done ? 1 : 0;
    }
  }
  private stepCrumbles(dt: number) {
    for (let i = this.crumbles.length - 1; i >= 0; i--) {
      const c = this.crumbles[i];
      if (c.t > 0) { c.t -= dt; if (c.t <= 0) { this.t[c.i] = E; c.gone = 4; this.dirty.add(c.i); } }
      else { c.gone -= dt; if (c.gone <= 0) { const P = this.P, tx = c.i % this.w, ty = Math.floor(c.i / this.w); if (!(P.x + PW / 2 > tx * TS && P.x - PW / 2 < tx * TS + TS && P.y > ty * TS && P.y - PH < ty * TS + TS)) { this.t[c.i] = CRUMBLE; this.dirty.add(c.i); this.crumbles.splice(i, 1); } } }
    }
  }

  // ---------------------------------------------------------------- enemies
  private damageFoe(f: FoeE, n = 1) {
    f.hp -= n; f.flash = 0.15;
    if (f.hp <= 0) {
      f.alive = false; this.kills++;
      if (f.k === "mine") f.respawn = 3.5;
      // a big slime splits in two
      if (f.k === "slime") for (const dir of [-1, 1]) this.foes.push({ k: "minislime", x: f.x + dir * 4, y: f.y, vx: dir * 70, vy: -170, hp: 1, max: 1, t: 0, cd: 0.6, dir, state: 0, alive: true, flash: 0, hx: f.x, hy: f.y, w: 9, h: 7, respawn: 0 });
    }
  }
  private shoot(x: number, y: number, vx: number, vy: number, grav = 0, big = false) { this.shots.push({ x, y, vx, vy, life: 3.5, grav, big }); this.events.push({ t: "shoot", x, y }); }
  /** a hopping body that lands on the ground (frogs and slimes) */
  private hopper(f: FoeE, dt: number, dx: number, jump: number, run: number, wait: number) {
    f.vy = Math.min(MAXFALL, f.vy + GRAV * dt);
    if (f.cd <= 0 && f.vy >= 0 && this.solidAt(f.x, f.y + f.h / 2 + 2)) { f.cd = wait + this.r.next() * 0.6; f.dir = Math.abs(dx) < 160 ? (dx > 0 ? 1 : -1) : -f.dir; f.vy = -jump; f.vx = f.dir * run; }
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (this.solidAt(f.x + Math.sign(f.vx) * f.w / 2, f.y)) { f.x -= f.vx * dt; f.vx = -f.vx; }
    if (this.solidAt(f.x, f.y + f.h / 2)) { f.y = Math.floor((f.y + f.h / 2) / TS) * TS - f.h / 2; f.vy = 0; f.vx *= 0.5; }
    if (f.y > this.h * TS) f.alive = false;
  }
  /** walk along the ground, turning at edges and walls; returns false if it had to turn */
  private walker(f: FoeE, dt: number, sp: number) {
    const nx = f.x + f.dir * sp * dt, foot = f.y + f.h / 2 + 2, ahead = nx + f.dir * (f.w / 2 + 1);
    if (!this.solidAt(ahead, foot) || this.solidAt(ahead, f.y)) { f.dir = -f.dir; return false; }
    f.x = nx; return true;
  }
  private stepFoes(dt: number) {
    const P = this.P, dash = this.dashing(), d = this.def.d;
    for (const f of this.foes) {
      if (!f.alive) { if (f.respawn > 0) { f.respawn -= dt; if (f.respawn <= 0) { f.alive = true; f.hp = f.max; } } continue; }
      f.t += dt; f.cd -= dt; f.flash = Math.max(0, f.flash - dt);
      const dx = P.x - f.x, dy = P.y - PH / 2 - f.y, dist = Math.hypot(dx, dy), near = Math.abs(f.x - P.x) < 260;
      if (!near && f.k !== "wisp") continue;
      switch (f.k) {
        case "goblin": case "knight": {
          let sp = f.k === "goblin" ? 32 + d * 22 : 28;
          if (f.k === "knight") {
            if (f.state === 0 && Math.abs(dx) < 96 && Math.abs(dy) < 30 && f.cd <= 0) { f.state = 1; f.t = 0; f.dir = dx > 0 ? 1 : -1; }
            if (f.state === 1) { sp = 0; if (f.t > 0.45) { f.state = 2; f.t = 0; } }
            else if (f.state === 2) { sp = 165; if (f.t > 0.75) { f.state = 0; f.cd = 1.6; } }
          }
          const nx = f.x + f.dir * sp * dt, foot = f.y + f.h / 2 + 2, ahead = nx + f.dir * (f.w / 2 + 1);
          if (!this.solidAt(ahead, foot) || this.solidAt(ahead, f.y)) { f.dir = -f.dir; if (f.state === 2) { f.state = 0; f.cd = 1.2; } }
          else f.x = nx;
          break;
        }
        case "frog": this.hopper(f, dt, dx, 230 + d * 40, 70 + d * 30, 1.3 - d * 0.4); break;
        case "slime": this.hopper(f, dt, dx, 260, 60 + d * 30, 1.1 - d * 0.3); break;
        case "minislime": this.hopper(f, dt, dx, 200, 90, 0.5); break;
        case "hedgehog":
          // walks slowly; when Pip is level with it, curls up and rolls at him
          if (f.state === 0) { this.walker(f, dt, 22); if (Math.abs(dx) < 130 && Math.abs(dy) < 24 && f.cd <= 0) { f.state = 1; f.t = 0; f.dir = dx > 0 ? 1 : -1; } }
          else if (f.state === 1) { if (f.t > 0.35) { f.state = 2; f.t = 0; } }
          else { if (!this.walker(f, dt, 190 + d * 60) || f.t > 1.3) { f.state = 0; f.cd = 1.4; } }
          break;
        case "archer":
          // keeps its distance and shoots straight arrows
          f.dir = dx > 0 ? 1 : -1;
          if (Math.abs(dx) < 56 && Math.abs(dy) < 30) { f.dir = -f.dir; this.walker(f, dt, 40); f.dir = dx > 0 ? 1 : -1; }
          if (f.cd <= 0 && Math.abs(dx) < 230 && Math.abs(dy) < 70) { f.cd = 2.3 - d * 0.9; this.shoot(f.x + f.dir * 8, f.y - 3, f.dir * (190 + d * 70), 0); }
          break;
        case "gunner":
          // a beetle with a cannon: three-shot bursts
          f.dir = dx > 0 ? 1 : -1;
          if (f.state === 0 && f.cd <= 0 && dist < 210) { f.state = 3; f.t = 0; }
          if (f.state > 0 && f.t > 0.14) { f.t = 0; f.state--; const v = 150 + d * 60; this.shoot(f.x + f.dir * 9, f.y - 2, (dx / dist) * v, (dy / dist) * v); if (f.state === 0) f.cd = 2.6 - d * 0.9; }
          break;
        case "hornet":
          // hovers, winds up, then dives in a straight line
          if (f.state === 0) { f.x = f.hx + Math.sin(f.t * 2.4) * 10; f.y = f.hy + Math.sin(f.t * 4) * 4; if (dist < 160 && f.cd <= 0) { f.state = 1; f.t = 0; } }
          else if (f.state === 1) { if (f.t > 0.42 - d * 0.15) { f.state = 2; f.t = 0; f.vx = (dx / dist) * (250 + d * 80); f.vy = (dy / dist) * (250 + d * 80); } }
          else if (f.state === 2) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.t > 0.65 || this.solidAt(f.x, f.y)) { f.state = 3; } }
          else { const hx = f.hx - f.x, hy = f.hy - f.y, l = Math.hypot(hx, hy); if (l < 4) { f.state = 0; f.cd = 1.2; } else { f.x += (hx / l) * 90 * dt; f.y += (hy / l) * 90 * dt; } }
          f.dir = (f.state === 2 ? f.vx : dx) > 0 ? 1 : -1;
          break;
        case "golem":
          // slow and heavy: stomps a shockwave along the ground when Pip is close
          if (f.state === 0) { f.dir = dx > 0 ? 1 : -1; this.walker(f, dt, 18 + d * 10); if (Math.abs(dx) < 70 && Math.abs(dy) < 40 && f.cd <= 0) { f.state = 1; f.t = 0; } }
          else if (f.t > 0.5) { f.state = 0; f.cd = 2.4 - d * 0.7; for (const dir of [-1, 1]) this.shots.push({ x: f.x + dir * 12, y: f.y + f.h / 2 - 5, vx: dir * (140 + d * 40), vy: 0, life: 1.6, grav: 0, big: true }); this.events.push({ t: "slam", x: f.x, y: f.y + f.h / 2 }); }
          break;
        case "turret":
          if (f.cd <= 0 && dist < 200) { f.cd = 2.4 - d * 0.6; const tt = 0.9; this.shots.push({ x: f.x, y: f.y - 6, vx: dx / tt, vy: dy / tt - GRAV * 0.5 * tt * 0.5, life: 3, grav: GRAV * 0.5, big: false }); this.events.push({ t: "shoot", x: f.x, y: f.y }); }
          f.dir = dx > 0 ? 1 : -1;
          break;
        case "drone":
          f.x = f.hx + Math.sin(f.t * 1.3) * 26; f.y = f.hy + Math.sin(f.t * 2.6) * 10;
          if (f.cd <= 0 && dist < 180) { f.cd = 2.6 - d * 0.6; const v = 85 + d * 40; this.shots.push({ x: f.x, y: f.y, vx: (dx / dist) * v, vy: (dy / dist) * v, life: 3.5, grav: 0, big: false }); this.events.push({ t: "shoot", x: f.x, y: f.y }); }
          f.dir = dx > 0 ? 1 : -1;
          break;
        case "bat":
          if (f.state === 0) { f.y = f.hy + Math.sin(f.t * 3) * 2; if (dist < 90 && f.cd <= 0) { f.state = 1; f.vx = (dx / dist) * 120; f.vy = (dy / dist) * 120; f.t = 0; } }
          else if (f.state === 1) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.t > 0.9) f.state = 2; }
          else { const hx = f.hx - f.x, hy = f.hy - f.y, l = Math.hypot(hx, hy); if (l < 4) { f.state = 0; f.cd = 1.5; } else { f.x += (hx / l) * 70 * dt; f.y += (hy / l) * 70 * dt; } }
          break;
        case "wisp":
          if (dist < 220) { f.x += (dx / dist) * (22 + d * 16) * dt; f.y += (dy / dist) * (22 + d * 16) * dt; }
          f.y += Math.sin(f.t * 2) * 6 * dt;
          break;
        case "mine": f.y = f.hy + Math.sin(f.t * 2) * 3; break;
      }
      // contact with Pip
      if (P.alive && this.overlap(f.x, f.y, f.w, f.h, dash ? 5 : 0)) {
        if (dash || (P.vy > 60 && P.y < f.y - f.h / 4 && f.k !== "mine" && f.k !== "turret" && f.k !== "hedgehog" && f.k !== "golem")) {
          const kill = f.hp <= 1;
          this.damageFoe(f);
          this.refresh(f.x, f.y);
          if (!kill) f.x += (f.x > P.x ? 1 : -1) * 8;
          this.events.push({ t: "hit", x: f.x, y: f.y, combo: P.combo, kill, foe: f.k });
        } else if (f.k === "mine") { this.damageFoe(f); this.hurt(f.x, f.y, false); this.events.push({ t: "bomb", x: f.x, y: f.y }); }
        else this.hurt(f.x, f.y, false);
      }
    }
  }
  /** Pip's seed-blaster shots */
  private stepBullets(dt: number) {
    const B = this.boss;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
      let gone = b.life <= 0;
      if (!gone && this.solidAt(b.x, b.y)) { gone = true; this.events.push({ t: "pop", x: b.x, y: b.y }); }
      if (!gone) for (const f of this.foes) {
        if (!f.alive || Math.abs(f.x - b.x) > f.w / 2 + 3 || Math.abs(f.y - b.y) > f.h / 2 + 3) continue;
        const kill = f.hp <= 1;
        this.damageFoe(f);
        f.x += Math.sign(b.vx) * 3;
        this.events.push({ t: "hit", x: b.x, y: b.y, combo: 0, kill, foe: f.k });
        gone = true; break;
      }
      if (!gone && B && B.alive && B.awake && !(B.kind === "wyrm" && B.state === "under") && Math.abs(B.x - b.x) < B.w / 2 + 2 && Math.abs(B.y - b.y) < B.h / 2 + 2) {
        gone = true;
        if (B.inv <= 0) { B.inv = 0.08; this.damageBoss(B.stun > 0 ? 2 : 1); }
      }
      if (gone) this.bullets.splice(i, 1);
    }
  }
  private damageBoss(n: number) {
    const B = this.boss!;
    B.hp -= n; B.flash = 0.15;
    if (B.hp <= 0) { B.alive = false; this.kills++; this.events.push({ t: "bossDown", x: B.x, y: B.y }); this.openGate(); }
    else this.events.push({ t: "bossHit", x: B.x, y: B.y, hp: B.hp });
  }
  private stepShots(dt: number) {
    const P = this.P, dash = this.dashing();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt; s.vy += s.grav * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      let gone = s.life <= 0 || this.solidAt(s.x, s.y);
      if (!gone && P.alive && this.overlap(s.x, s.y, s.big ? 10 : 6, s.big ? 10 : 6)) {
        if (dash && !s.big) { this.refresh(s.x, s.y, false); this.events.push({ t: "hit", x: s.x, y: s.y, combo: P.combo, kill: false, foe: "shot" }); }
        else this.hurt(s.x, s.y, false);
        gone = true;
      }
      if (gone) this.shots.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- the boss
  private stepBoss(dt: number) {
    const B = this.boss!, P = this.P, ar = this.L.arena!;
    if (!B.alive) return;
    const x0 = ar[0] * TS + B.w / 2 + 4, x1 = ar[1] * TS - B.w / 2 - 4, floor = 20 * TS;
    if (!B.awake) { if (P.x > ar[0] * TS + 3 * TS) { B.awake = true; B.t = 0; B.state = "intro"; this.events.push({ t: "bossWake" }); } return; }
    B.t += dt; B.inv = Math.max(0, B.inv - dt); B.flash = Math.max(0, B.flash - dt);
    if (B.stun > 0) B.stun -= dt;
    B.phase2 = B.hp <= B.max / 2;
    const fast = B.phase2 ? 1.3 : 1;
    const toward = P.x > B.x ? 1 : -1;
    const shoot = (vx: number, vy: number, grav = 0, big = false) => this.shots.push({ x: B.x, y: B.y, vx, vy, life: 4, grav, big });
    const wave = (dir: number) => this.shots.push({ x: B.x + dir * B.w / 2, y: floor - 6, vx: dir * 150 * fast, vy: 0, life: 2.4, grav: 0, big: true });
    if (B.state === "intro") { if (B.t > 1.6) { B.state = "think"; B.t = 0; } }
    else if (B.stun > 0) { B.vx *= 0.9; }
    else switch (B.kind) {
      case "knight":
        if (B.state === "think") { B.dir = toward; B.vx = B.dir * 55 * fast; if (B.t > 1.0) { B.cycle++; B.state = B.cycle % 3 === 0 ? "leap" : "wind"; B.t = 0; } }
        else if (B.state === "wind") { B.vx = 0; if (B.t > 0.55 / fast) { B.state = "charge"; B.t = 0; this.events.push({ t: "bossAttack", x: B.x, y: B.y, k: "charge" }); } }
        else if (B.state === "charge") { B.vx = B.dir * 230 * fast; if (B.x <= x0 + 1 || B.x >= x1 - 1) { B.stun = 1.6; B.state = "think"; B.t = 0; this.events.push({ t: "bossStun", x: B.x, y: B.y }); this.events.push({ t: "slam", x: B.x, y: floor }); } }
        else if (B.state === "leap") { if (B.t < 0.05) { B.vy = -380; B.tx = P.x; B.ground = false; } B.vx = clamp((B.tx - B.x) * 1.6, -200, 200); if (B.ground && B.t > 0.3) { wave(-1); wave(1); if (B.phase2) { shoot(-90, -200, GRAV * 0.6); shoot(90, -200, GRAV * 0.6); } this.events.push({ t: "slam", x: B.x, y: floor }); B.state = "think"; B.t = 0; B.stun = 0.5; } }
        break;
      case "queen": {
        if (B.state === "think" || B.state === "fly") {
          B.state = "fly"; B.ground = false;
          const cx = (x0 + x1) / 2, hx = cx + Math.sin(B.t * 0.9 * fast) * (x1 - x0) * 0.4, hy = floor - 7 * TS + Math.sin(B.t * 1.8 * fast) * 20;
          B.vx = (hx - B.x) * 3; B.vy = (hy - B.y) * 3;
          if (B.t % (2.4 / fast) < dt) { for (let k = -2; k <= 2; k++) { const a = Math.atan2(P.y - 8 - B.y, P.x - B.x) + k * 0.22; shoot(Math.cos(a) * 110, Math.sin(a) * 110); } this.events.push({ t: "bossAttack", x: B.x, y: B.y, k: "fan" }); }
          if (B.phase2 && B.t % 7 < dt && this.foes.filter((f) => f.alive && f.k === "drone").length < 3) this.foes.push({ k: "drone", x: B.x, y: B.y, vx: 0, vy: 0, hp: 1, max: 1, t: 0, cd: 2, dir: 1, state: 0, alive: true, flash: 0, hx: B.x, hy: B.y + 20, w: 12, h: 10, respawn: 0 });
          if (B.t > 6) { B.state = "dive"; B.t = 0; B.tx = P.x; this.events.push({ t: "bossAttack", x: B.x, y: B.y, k: "dive" }); }
        } else if (B.state === "dive") { B.vx = (B.tx - B.x) * 2.5; B.vy = 330 * fast; if (B.y >= floor - B.h / 2 - 1) { B.stun = 1.5; B.state = "fly"; B.t = 0; B.vy = 0; this.events.push({ t: "bossStun", x: B.x, y: B.y }); this.events.push({ t: "slam", x: B.x, y: floor }); } }
        break;
      }
      case "shroom":
        if (B.state === "think") { if (B.t > 0.6 / fast) { B.cycle++; if (B.cycle % 4 === 0) { B.stun = 1.5; this.events.push({ t: "bossStun", x: B.x, y: B.y }); } else { B.state = "hop"; B.t = 0; B.vy = -360; B.ground = false; B.tx = clamp(P.x + (this.r.next() - 0.5) * 60, x0, x1); } } }
        else if (B.state === "hop") { B.vx = clamp((B.tx - B.x) * 1.4, -220, 220); if (B.ground && B.t > 0.3) { wave(-1); wave(1); for (let k = 0; k < (B.phase2 ? 6 : 4); k++) this.shots.push({ x: x0 + this.r.next() * (x1 - x0), y: 3 * TS + 8, vx: 0, vy: 40, life: 5, grav: 200, big: false }); this.events.push({ t: "slam", x: B.x, y: floor }); B.state = "think"; B.t = 0; } }
        break;
      case "wyrm":
        if (B.state === "think") { B.state = "under"; B.t = 0; B.ground = false; }
        if (B.state === "under") { B.y = floor + B.h; B.vx = 0; B.vy = 0; if (B.t < 0.1) B.tx = clamp(P.x, x0, x1); if (B.t > 0.85 / fast) { B.state = "burst"; B.t = 0; B.x = B.tx; B.y = floor; B.vy = -420; B.dir = P.x > B.x ? 1 : -1; this.events.push({ t: "bossAttack", x: B.x, y: floor, k: "burst" }); if (B.phase2) for (let k = -1; k <= 1; k++) shoot(k * 80, -220, GRAV * 0.6); } }
        else if (B.state === "burst") { B.vx = B.dir * 70; if (B.vy > 0 && B.y >= floor - B.h / 2) { B.state = "out"; B.t = 0; B.vy = 0; B.stun = 1.3; this.events.push({ t: "bossStun", x: B.x, y: B.y }); } }
        else if (B.state === "out") { if (B.t > 1.4) { B.state = "under"; B.t = 0; } }
        break;
    }
    // physics (the queen flies)
    const flying = B.kind === "queen" && B.state !== "dive" || B.kind === "wyrm" && B.state === "under";
    if (!flying) B.vy = Math.min(MAXFALL * 1.4, B.vy + GRAV * 1.2 * dt);
    B.x = clamp(B.x + B.vx * dt, x0, x1); B.y += B.vy * dt;
    if (!(B.kind === "wyrm" && B.state === "under") && B.y >= floor - B.h / 2) { B.y = floor - B.h / 2; if (B.vy > 0) B.vy = 0; B.ground = true; }
    // contact
    const hidden = B.kind === "wyrm" && B.state === "under";
    if (P.alive && !hidden && this.overlap(B.x, B.y, B.w, B.h, 2)) {
      if (this.dashing() || (P.vy > 60 && P.y < B.y - B.h / 4)) {
        if (B.inv <= 0) {
          B.inv = 0.3;
          this.refresh(B.x, B.y); P.vx = (P.x < B.x ? -1 : 1) * 170;
          this.damageBoss(B.stun > 0 ? 3 : 2);
        }
      } else if (B.stun <= 0) this.hurt(B.x, B.y, false);
    }
  }
  private openGate() {
    if (this.gateX < 0) return;
    for (let y = 0; y < this.h; y++) { const i = y * this.w + this.gateX; if (this.t[i] === SOLID && y < 20) { this.t[i] = E; this.dirty.add(i); } }
    this.events.push({ t: "gate" });
  }

  // ---------------------------------------------------------------- the autopilot (title screen and preview clips)
  private botInput() {
    const P = this.P, I = this.input;
    I.x = 1; I.y = 0; I.jump = false;
    const fx = P.x + 10, fy = P.y;
    const groundAhead = (d: number) => { for (let k = 1; k <= 4; k++) if (this.solidAt(P.x + d, fy + k * TS - 4) && !this.spikeHit(P.x + d - 3, fy + (k - 1) * TS, P.x + d + 3, fy + k * TS)) return true; return false; };
    const spikeAhead = this.spikeHit(P.x + 4, fy - 10, P.x + 26, fy + 2);
    const wallAhead = this.solidAt(fx + 4, fy - 6) || this.solidAt(fx + 4, fy - 20);
    if (P.ground && (!groundAhead(22) || spikeAhead || wallAhead)) { I.jumpPress = true; I.jump = true; }
    if (!P.ground) I.jump = P.vy < 0;
    if (!P.ground && P.vy > 40 && P.jumps > 0 && !groundAhead(14)) { I.jumpPress = true; I.jump = true; }
    I.shoot = this.foes.some((f) => f.alive && f.x > P.x && f.x - P.x < 150 && Math.abs(f.y - (P.y - PH / 2)) < 18) || !!(this.boss && this.boss.awake && this.boss.alive);
    if (P.wall === 1) {
      // a wall with a way under it: let go and drop; otherwise climb it
      let under = false;
      for (let k = 1; k <= 6 && !under; k++) if (!this.solidAt(P.x + PW / 2 + 4, P.y + k * TS - 2) && this.solidAt(P.x + PW / 2 + 4, P.y - PH)) under = true;
      if (under) { I.x = 0; I.jump = false; } else { I.jumpPress = P.vy > -40; I.jump = true; }
    }
    // enemies, lamps, bombs and cages ahead: dash at them
    let tgt: { x: number; y: number } | null = null;
    for (const f of this.foes) if (f.alive && f.x > P.x - 4 && f.x - P.x < 70 && Math.abs(f.y - P.y) < 60) { tgt = f; break; }
    if (!tgt && !P.ground) for (const k of this.things) if ((k.k === "lamp" || k.k === "bomb") && k.cd <= 0 && k.x > P.x && k.x - P.x < 70 && Math.abs(k.y - P.y) < 64) { tgt = k; break; }
    if (this.boss && this.boss.awake && this.boss.alive && Math.abs(this.boss.x - P.x) < 90) tgt = this.boss;
    if (tgt && P.dashes > 0 && (!P.ground || Math.abs(tgt.y - P.y) < 24)) { I.x = tgt.x - P.x; I.y = (tgt.y - (P.y - PH / 2)) / 40; I.dashPress = true; }
    else if (!P.ground && P.vy > 120 && P.dashes > 0 && P.jumps <= 0 && !groundAhead(10)) { I.x = 1; I.y = -1; I.dashPress = true; }
    // stuck: hop
    if (Math.abs(P.x - this.bot.lastX) < 0.5) { this.bot.stuck += 1 / 60; if (this.bot.stuck > 1.2) { I.jumpPress = true; this.bot.stuck = 0; if (this.immortal) this.safeAhead(); } } else this.bot.stuck = 0;
    this.bot.lastX = P.x;
  }
}
