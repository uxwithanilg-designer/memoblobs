// Hushwater — the simulation, at 120 steps a second. You (or, in a Hunt, the runners) move in first person: walk,
// sprint while your stamina lasts, jump (with a little grace after an edge and a remembered press), ride the moving
// tiles and the drifting mats, wade when a tile goes under, swim when you fall in, and climb out onto anything low
// enough. The tiles live: they slide, bob, sink when stood on, crack and break, come back. The water rises in a
// flood. The Murk lives in the water: it patrols between the columns, now and then shows its eyes in the fog, turns
// towards every sound you make (louder sounds carry further), comes for you the moment you're in the water, circles
// the low tiles you stand on and lunges if you stay. Flares scare it off. In a Hunt you are the Murk, and the runners
// cross by themselves — some slip. The Deep smashes the tile under you. Everything that should make a sound or a
// picture is sent out as an event.
import { Rng, angDiff, clamp } from "./core";
import { type Course, type PKind, type Plat, buildCourse, nearestIn, outside, pcx, pcz, prect, ptop, rectGap, routeOf } from "./course";
import * as P from "./physics";
import type { StageDef } from "./stages";

export type Ev =
  | { k: "jump"; x: number; y: number; z: number; who: number; board: boolean }
  | { k: "land"; x: number; y: number; z: number; who: number; hard: number; kind: PKind; wet: boolean }
  | { k: "step"; x: number; y: number; z: number; who: number; wet: boolean; kind: PKind; run: boolean }
  | { k: "splash"; x: number; z: number; big: boolean; who: number }
  | { k: "swim"; x: number; z: number; who: number }
  | { k: "climb"; x: number; y: number; z: number; who: number }
  | { k: "pearl"; x: number; y: number; z: number; n: number }
  | { k: "boost"; kind: "flare" | "glow" | "leap"; x: number; y: number; z: number }
  | { k: "check"; plat: number }
  | { k: "valve"; i: number; n: number; plat: number }
  | { k: "valveTurn"; plat: number }
  | { k: "gate" }
  | { k: "sink"; plat: number } | { k: "crack"; plat: number } | { k: "break"; plat: number } | { k: "rise"; plat: number }
  | { k: "growl"; m: number; near: number }
  | { k: "peek"; m: number }
  | { k: "hear"; m: number; x: number; z: number }
  | { k: "hunt"; m: number }
  | { k: "warn"; m: number; x: number; z: number }
  | { k: "lunge"; m: number; x: number; z: number; hit: boolean }
  | { k: "caught"; m: number; who: number; x: number; z: number }
  | { k: "respawn" }
  | { k: "flare"; x: number; z: number } | { k: "flee"; m: number }
  | { k: "glow" } | { k: "leap" }
  | { k: "dark"; on: boolean } | { k: "flicker" }
  | { k: "slamWarn"; plat: number } | { k: "slam"; plat: number; hit: boolean }
  | { k: "echo" } | { k: "dash" } | { k: "grab"; hit: boolean } | { k: "catch"; who: number; x: number; z: number } | { k: "escape"; who: number }
  | { k: "tip"; plat: number }
  | { k: "exit" }
  | { k: "wake"; x: number; z: number; s: number };

export interface Body {
  id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number;
  ground: number; mode: "dry" | "swim" | "climb"; wet: boolean;
  coyote: number; buf: number; stam: number; stamWait: number; sprinting: boolean;
  climb: { t: number; dur: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; plat: number } | null;
  inMx: number; inMz: number; inJump: boolean; inSprint: boolean;
  lastPlat: number; stepT: number; swimT: number; still: number; airT: number; under: number;
  out: "" | "caught" | "escaped"; start: number; noise: number; leap: boolean; board: boolean;
}
export type MurkSt = "roam" | "peek" | "seek" | "hunt" | "lurk" | "warn" | "lunge" | "dive" | "flee" | "grab" | "boss" | "slamWarn" | "slam" | "player";
export interface Murk {
  id: number; x: number; z: number; y: number; vx: number; vz: number; yaw: number;
  st: MurkSt; t: number; tx: number; tz: number; hide: number; cool: number; big: boolean;
  wantY: number; speed: number; slamPlat: number; slamCool: number; wakeT: number; seen: number;
  /** a Hunt: you are this one */
  dashT: number; dashCool: number; grabCool: number;
}

const SUP = 0.14;
const GRAB_R = 0.95, GRAB_R_BIG = 1.7, LOW = 0.42;

function newBody(id: number, x: number, y: number, z: number, yaw: number): Body {
  return {
    id, x, y, z, vx: 0, vy: 0, vz: 0, yaw, ground: -1, mode: "dry", wet: false, coyote: 0, buf: 0, stam: P.STAMINA, stamWait: 0, sprinting: false, climb: null,
    inMx: 0, inMz: 0, inJump: false, inSprint: false, lastPlat: -1, stepT: 0, swimT: 0, still: 0, airT: 0, under: 0, out: "", start: 0, noise: 0, leap: false, board: false,
  };
}

export class Sim {
  readonly c: Course; readonly def: StageDef; readonly r: Rng;
  t = 0; water = 0;
  /** the flood's own clock (a respawn winds it back a little) */
  floodClock = 0;
  /** runner stages: you are bodies[0]; a Hunt: the runners (bots) */
  bodies: Body[] = [];
  murks: Murk[] = [];
  readonly hunt: boolean; readonly deep: boolean;
  breaths: number; readonly maxBreaths: number;
  checkPlat: number; pearls = 0; pearlsAll: number;
  flares = 0; glows = 0; leaps = 0;
  valvesOn = 0; gateOpen: boolean; valveT = 0;
  dark = false; darkT = 0; flick = 0;
  glowT = 0; flareAt: { x: number; z: number; t: number } | null = null;
  over: "" | "win" | "fail" = "";
  caughtT = 0; caughtBy = -1;
  evs: Ev[] = [];
  inp = { mx: 0, mz: 0, jump: false, sprint: false, flare: false, glow: false, leap: false, echo: false, dash: false, grab: false, listen: false };
  auto = false; immortal = false; assist = 0;
  pilots: Pilot[] = [];
  // a Hunt
  caught = 0; escaped = 0; echoT = 0; echoCool = 0;
  danger = 0;
  private chaseSink: { plat: number; t: number }[] = [];
  readonly nav: Nav;
  private stillT = 0;

  constructor(def: StageDef, o: { breaths?: number; assist?: number } = {}) {
    this.def = def;
    this.r = new Rng(def.seed ^ 0x77);
    this.c = buildCourse(def);
    this.hunt = def.kind === "hunt"; this.deep = def.kind === "deep";
    this.assist = o.assist ?? 0;
    this.maxBreaths = o.breaths ?? def.breaths; this.breaths = this.maxBreaths;
    this.checkPlat = this.c.startPlat;
    this.nav = new Nav(this.c.room);
    this.pearlsAll = this.c.items.filter((i) => i.kind === "pearl").length;
    this.gateOpen = this.c.valves.length === 0;
    this.flares = def.n >= 6 && !this.hunt ? 1 : 0;
    const st = this.c.start;
    if (this.hunt) {
      for (let k = 0; k < def.runners; k++) {
        const b = newBody(k, st.x + (k % 3 - 1) * 1.1, st.y, st.z + 0.2 - Math.floor(k / 3) * 0.9, st.yaw);
        b.ground = this.c.startPlat; b.start = 2.5 + k * (3.2 + this.r.range(0, 2.2) - 1.2 * def.d);
        this.bodies.push(b);
        const pl = new Pilot(this, b, routeOf(this.c, false), 0.55 + 0.45 * def.d, def.slip * (1 + 0.6 * this.assist));
        pl.pace = 0.62 + 0.3 * def.d;
        this.pilots.push(pl);
      }
      // you: in the water, half way along
      const mid = this.c.plats[this.c.path[Math.floor(this.c.path.length * 0.45)]];
      const [hx, hz] = this.openWater(pcx(mid), pcz(mid));
      this.murks.push(this.newMurk(0, hx, hz, false));
      this.murks[0].st = "player"; this.murks[0].y = -0.15;
    } else {
      const me = newBody(0, st.x, st.y, st.z, st.yaw);
      me.ground = this.c.startPlat;
      this.bodies.push(me);
      this.pilots.push(new Pilot(this, me, routeOf(this.c, def.valves > 0), 1, 0));
      const n = this.deep ? 1 : def.murks;
      for (let k = 0; k < n; k++) {
        // it starts somewhere ahead, deep in the fog
        const h = this.c.hides.length ? this.c.hides[(k * 3 + this.r.int(0, 2)) % this.c.hides.length] : { x: 0, z: 12 };
        const m = this.newMurk(k, h.x, Math.max(h.z, 9), this.deep);
        if (this.deep) { m.st = "boss"; m.slamCool = 4; const mid = this.c.plats[this.c.path[Math.floor(this.c.path.length * 0.5)]]; [m.x, m.z] = this.openWater(pcx(mid) + 4, pcz(mid)); m.y = -1; }
        if (def.kind === "chase" && k === 0) { m.st = "lurk"; m.x = st.x + 1.5; m.z = st.z + 4; m.t = -99; }
        this.murks.push(m);
      }
    }
    if (def.litT > 0) this.darkT = def.litT;
  }
  private newMurk(id: number, x: number, z: number, big: boolean): Murk {
    return { id, x, z, y: -1.2, vx: 0, vz: 0, yaw: 0, st: "roam", t: 0, tx: x, tz: z, hide: 0, cool: 3, big, wantY: -1.2, speed: 0, slamPlat: -1, slamCool: 0, wakeT: 0, seen: 0, dashT: 0, dashCool: 0, grabCool: 0 };
  }
  /** a spot of open water near (x, z) */
  openWater(x: number, z: number): [number, number] {
    const R = this.c.room;
    for (let k = 0; k < 40; k++) {
      const a = k * 2.399, d = 1.6 + k * 0.25;
      const px = clamp(x + Math.cos(a) * d, R.x0 + 1, R.x1 - 1), pz = clamp(z + Math.sin(a) * d, R.z0 + 4, R.z1 - 1);
      if (this.blockedAt(px, pz, 0.9) === -1) return [px, pz];
    }
    return [x, z];
  }
  get me(): Body { return this.bodies[0]; }
  get player(): Murk { return this.murks[0]; }
  /** -1 if (x, z) is open water, else the platform (or -2 a column, -3 a wall) there (within pad) */
  blockedAt(x: number, z: number, pad: number): number {
    const R = this.c.room;
    if (x < R.x0 + pad || x > R.x1 - pad || z < R.z0 + 3.4 + pad || z > R.z1 - pad) return -3;
    for (const p of this.c.plats) if (p.solid && ptop(p) > this.water - 0.6 && outside(p, x, z) < pad) return p.id;
    for (const c of this.c.columns) if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return -2;
    return -1;
  }
  private ev(e: Ev) { this.evs.push(e); }

  // ================================================================== the step
  step(dt: number) {
    this.t += dt;
    const d = this.def;
    if (d.floodTo > 0) { this.floodClock += dt; this.water = d.floodTo * clamp((this.floodClock - 4) / d.floodT, 0, 1); }
    this.platforms(dt);
    this.lights(dt);
    if (this.glowT > 0) this.glowT -= dt;
    if (this.flareAt) { this.flareAt.t -= dt; if (this.flareAt.t <= 0) this.flareAt = null; }
    if (this.hunt) { this.huntStep(dt); return; }
    const me = this.me;
    if (this.caughtT > 0) {
      this.caughtT -= dt;
      for (const m of this.murks) this.murkMove(m, dt);
      if (this.caughtT <= 0) this.respawn();
      return;
    }
    if (this.over) return;
    if (this.auto) this.pilots[0].drive(dt); else this.applyInput(me);
    this.boosts(me);
    this.move(me, dt);
    this.items(me);
    this.progress(me, dt);
    for (const m of this.murks) this.murkAI(m, dt);
    // how close the danger is (for the music, the heartbeat and the vignette)
    let dg = 0;
    for (const m of this.murks) {
      const dist = Math.hypot(m.x - me.x, m.z - me.z);
      const k = m.st === "hunt" || m.st === "warn" || m.st === "lunge" || m.st === "slamWarn" ? 1 : m.st === "lurk" || m.st === "seek" ? 0.7 : m.st === "boss" ? 0.55 : 0.35;
      dg = Math.max(dg, k * clamp(1 - (dist - 2) / 14, 0, 1));
    }
    this.danger += (dg - this.danger) * Math.min(1, dt * 3);
  }

  private applyInput(b: Body) {
    const i = this.inp;
    b.inMx = i.mx; b.inMz = i.mz; b.inSprint = i.sprint;
    if (i.jump) { b.inJump = true; i.jump = false; }
  }
  private boosts(me: Body) {
    const i = this.inp;
    if (i.flare) { i.flare = false; if (this.flares > 0 || this.auto) { if (!this.auto) this.flares--; this.throwFlare(me); } }
    if (i.glow) { i.glow = false; if (this.glows > 0) { this.glows--; this.glowT = 9; this.ev({ k: "glow" }); } }
    if (i.leap) { i.leap = false; if (this.leaps > 0 && !me.leap) { this.leaps--; me.leap = true; this.ev({ k: "leap" }); } }
  }
  throwFlare(me: Body) {
    const fx = me.x - Math.sin(me.yaw) * 3.5, fz = me.z - Math.cos(me.yaw) * 3.5;
    this.flareAt = { x: fx, z: fz, t: 7 };
    this.ev({ k: "flare", x: fx, z: fz });
    for (const m of this.murks) {
      if (m.big || Math.hypot(m.x - fx, m.z - fz) > 16) continue;
      m.st = "flee"; m.t = 0; m.cool = 4; this.ev({ k: "flee", m: m.id });
    }
  }

  // ================================================================== moving (runners)
  private noise(b: Body, x: number, z: number, loud: number) {
    if (this.hunt || b.id !== 0) return;
    b.noise = Math.min(1, b.noise + loud * 0.6);
    const d = this.def;
    const range = d.hear * loud * (this.dark ? 1.35 : 1) * (1 - 0.15 * this.assist);
    for (const m of this.murks) {
      if (m.big || m.st === "flee" || m.st === "hunt" || m.st === "warn" || m.st === "lunge" || m.st === "grab") continue;
      if (Math.hypot(m.x - x, m.z - z) > range) continue;
      if (m.st !== "seek" && m.st !== "lurk") this.ev({ k: "hear", m: m.id, x, z });
      if (m.st !== "lurk" || Math.hypot(m.tx - x, m.tz - z) > 3) { m.st = "seek"; m.t = 0; m.tx = x; m.tz = z; }
    }
  }
  move(b: Body, dt: number) {
    const W = this.water;
    b.noise = Math.max(0, b.noise - dt * 0.5);
    if (b.mode === "climb" && b.climb) {
      const c = b.climb, p = this.c.plats[c.plat];
      c.x1 += p.dx; c.z1 += p.dz; c.y1 = ptop(p);
      c.t += dt;
      const k = clamp(c.t / c.dur, 0, 1), ky = 1 - Math.pow(1 - Math.min(1, k * 1.5), 2), kx = clamp((k - 0.35) / 0.65, 0, 1);
      b.x = c.x0 + (c.x1 - c.x0) * kx * kx * (3 - 2 * kx); b.z = c.z0 + (c.z1 - c.z0) * kx * kx * (3 - 2 * kx); b.y = c.y0 + (c.y1 + 0.02 - c.y0) * ky;
      if (k >= 1 || !p.solid) {
        b.mode = "dry"; b.climb = null; b.vx = b.vy = b.vz = 0;
        if (p.solid) { b.ground = p.id; b.y = ptop(p); b.lastPlat = p.id; b.wet = ptop(p) < W - 0.02; this.ev({ k: "climb", x: b.x, y: b.y, z: b.z, who: b.id }); this.noise(b, b.x, b.z, 0.3); }
        else b.ground = -1;
      }
      return;
    }
    // stamina
    const m = Math.hypot(b.inMx, b.inMz);
    const wantSprint = b.inSprint && m > 0.3;
    if (wantSprint && b.stam > 0) { b.sprinting = true; b.stam = Math.max(0, b.stam - dt); b.stamWait = P.STAM_WAIT; }
    else { b.sprinting = false; b.stamWait -= dt; if (b.stamWait <= 0) b.stam = Math.min(P.STAMINA, b.stam + P.STAM_REGEN * dt); }
    if (b.mode === "swim") { this.swim(b, dt, m); return; }

    // ---------------------------------------------------------------- on foot / in the air
    let gp = b.ground >= 0 ? this.c.plats[b.ground] : null;
    if (gp && !gp.solid) { b.ground = -1; gp = null; }
    if (gp) { b.x += gp.dx; b.z += gp.dz; b.y = ptop(gp); }
    const wade = !!gp && ptop(gp) < W - 0.02;
    b.wet = wade;
    // a tile sunk too deep under you: you're swimming
    if (gp && ptop(gp) < W - 0.55) { b.ground = -1; this.enterWater(b, false); return; }
    const max = (b.sprinting ? P.SPRINT : P.WALK) * (wade ? 0.55 : 1);
    const tvx = b.inMx * max, tvz = b.inMz * max;
    const acc = gp ? (m > 0.05 ? P.ACC_G : P.DEC_G) : P.ACC_A;
    let dvx = tvx - b.vx, dvz = tvz - b.vz;
    if (!gp && m < 0.05) { dvx = 0; dvz = 0; }
    const dl = Math.hypot(dvx, dvz), lim = acc * dt;
    if (dl > lim) { dvx *= lim / dl; dvz *= lim / dl; }
    b.vx += dvx; b.vz += dvz;
    // jump: remembered for a moment, allowed for a moment after an edge
    if (b.inJump) { b.buf = P.BUFFER; b.inJump = false; }
    b.buf -= dt;
    if (gp) b.coyote = P.COYOTE; else b.coyote -= dt;
    if (b.buf > 0 && b.coyote > 0) {
      const from = gp ?? (b.lastPlat >= 0 ? this.c.plats[b.lastPlat] : null);
      const board = !!from && from.kind === "board";
      let v = board ? P.BOARD_V : P.JUMP_V;
      if (b.leap) { v = P.BOARD_V; b.leap = false; }
      b.vy = v; b.ground = -1; b.coyote = 0; b.buf = 0; b.board = board;
      // a standing jump still carries you a little the way you're pushing
      if (m > 0.2 && Math.hypot(b.vx, b.vz) < 2) { b.vx = b.inMx * 2.2; b.vz = b.inMz * 2.2; }
      if (from && (from.kind === "float" || from.kind === "drift")) from.oy -= 0.05;
      this.ev({ k: "jump", x: b.x, y: b.y, z: b.z, who: b.id, board });
      if (wade) this.noise(b, b.x, b.z, 0.45);
      gp = null;
    }
    if (!gp) { b.vy -= (b.vy > 0 ? P.G_UP : P.G_DOWN) * dt; if (b.vy < -P.MAX_FALL) b.vy = -P.MAX_FALL; b.airT += dt; } else { b.vy = 0; b.airT = 0; }
    // move sideways, pushed out of anything taller than a step
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    [b.x, b.z] = this.collide(b, nx, nz, b.y);
    // then up and down
    const vyWas = b.vy;
    const ny = b.y + b.vy * dt;
    if (gp) {
      // still on it? (walked off the edge)
      if (outside(gp, b.x, b.z) > SUP + (gp.kind === "beam" ? 0.04 : 0)) { b.ground = -1; b.lastPlat = gp.id; }
      else {
        b.y = ptop(gp);
        // steps
        const sp = Math.hypot(b.vx, b.vz);
        if (sp > 0.6) {
          b.stepT -= dt * sp * (b.sprinting ? 0.58 : 0.5);
          if (b.stepT <= 0) {
            b.stepT = 1; this.ev({ k: "step", x: b.x, y: b.y, z: b.z, who: b.id, wet: wade, kind: gp.kind, run: b.sprinting });
            this.noise(b, b.x, b.z, wade ? 0.45 : b.sprinting ? 0.32 : gp.kind === "float" || gp.kind === "drift" || gp.kind === "beam" ? 0.14 : 0.06);
          }
        }
        gp.stood += dt * 2; // (decays at dt in platforms())
        // a narrow beam keeps you near its middle
        if (gp.kind === "beam") {
          const alongX = gp.x1 - gp.x0 > gp.z1 - gp.z0;
          if (alongX) b.z += (pcz(gp) - b.z) * Math.min(1, dt * 2.5); else b.x += (pcx(gp) - b.x) * Math.min(1, dt * 2.5);
        }
      }
    }
    if (b.ground < 0) {
      let landed = false;
      if (b.vy <= 0) {
        for (const p of this.c.plats) {
          if (!p.solid) continue;
          const top = ptop(p);
          if (b.y >= top - 0.08 && ny <= top + 0.001 && outside(p, b.x, b.z) <= SUP + (p.kind === "beam" ? 0.04 : 0)) {
            b.y = top; b.vy = 0; b.ground = p.id; b.lastPlat = p.id; b.coyote = P.COYOTE; landed = true; b.board = false;
            const hard = -vyWas, wet = top < W - 0.02;
            this.ev({ k: "land", x: b.x, y: b.y, z: b.z, who: b.id, hard, kind: p.kind, wet });
            this.noise(b, b.x, b.z, wet ? 0.5 : clamp(hard / 14, 0.04, 0.5) + (p.kind === "float" || p.kind === "drift" ? 0.12 : 0));
            if (p.kind === "float" || p.kind === "drift") p.oy -= 0.07;
            break;
          }
        }
      }
      if (!landed) {
        b.y = ny;
        if (b.y < W - 0.08) this.enterWater(b, vyWas < -5);
      }
    }
    // a still player (for the Chase): standing in one place too long
    b.still = Math.hypot(b.vx, b.vz) < 0.4 && b.ground >= 0 ? b.still + dt : 0;
  }
  private enterWater(b: Body, big: boolean) {
    b.mode = "swim"; b.wet = true; b.ground = -1; b.coyote = 0;
    b.vx *= 0.35; b.vz *= 0.35; b.vy = Math.min(b.vy, -1.5); b.under = 0.6;
    this.ev({ k: "splash", x: b.x, z: b.z, big, who: b.id });
    this.noise(b, b.x, b.z, big ? 1 : 0.75);
  }
  private swim(b: Body, dt: number, m: number) {
    const W = this.water;
    b.wet = true;
    // buoyancy: down with the plunge, then up until the eyes are just over the water
    const want = W + P.SWIM_FEET;
    b.vy += ((want - b.y) * 26 - b.vy * 6) * dt;
    b.y += b.vy * dt;
    if (b.under > 0) b.under -= dt;
    const flow = this.def.flow;
    const max = b.sprinting ? P.SWIM_FAST : P.SWIM;
    const tvx = b.inMx * max + (flow ? this.flowAt(b.z) : 0), tvz = b.inMz * max;
    b.vx += (tvx - b.vx) * Math.min(1, dt * 5); b.vz += (tvz - b.vz) * Math.min(1, dt * 5);
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    [b.x, b.z] = this.collide(b, nx, nz, b.y);
    if (m > 0.2) { b.swimT -= dt; if (b.swimT <= 0) { b.swimT = 0.75; this.ev({ k: "swim", x: b.x, z: b.z, who: b.id }); this.noise(b, b.x, b.z, 0.55); } }
    // climbing out: push towards something low enough (or press jump) when you're up against it
    const jump = b.inJump || b.buf > 0; b.inJump = false; b.buf = Math.max(0, b.buf - dt);
    if (b.under > 0.25) return;
    let best: Plat | null = null, bd = 1e9;
    for (const p of this.c.plats) {
      if (!p.solid) continue;
      const top = ptop(p);
      if (top - W > P.CLIMB_H || top < W - 0.25) continue;
      const o = outside(p, b.x, b.z);
      if (o > P.R + 0.3) continue;
      const [qx, qz] = nearestIn(p, b.x, b.z, 0);
      const ddx = qx - b.x, ddz = qz - b.z, dl = Math.hypot(ddx, ddz) || 1;
      const toward = m > 0.2 ? (b.inMx * ddx + b.inMz * ddz) / (dl * m) : 0;
      if (!jump && toward < 0.35) continue;
      if (o < bd) { bd = o; best = p; }
    }
    if (best) {
      const [tx, tz] = nearestIn(best, b.x, b.z, 0.5);
      const ladder = this.c.props.some((pr) => pr.kind === "ladder" && Math.hypot(pr.x - b.x, pr.z - b.z) < 1.4);
      b.mode = "climb";
      b.climb = { t: 0, dur: ladder ? P.LADDER_T * 0.6 : P.CLIMB_T, x0: b.x, y0: b.y, z0: b.z, x1: tx, y1: ptop(best), z1: tz, plat: best.id };
      b.vx = b.vy = b.vz = 0;
    }
  }
  flowAt(z: number) {
    // the current runs in the lanes and spreads a little round them
    let f = 0;
    for (const L of this.c.lanes) f += L.v * clamp(1 - (Math.abs(z - L.at) - 1) / 3, 0, 1);
    return f * 0.8;
  }
  /** push a body at feet height y out of everything taller than a step (and the walls) */
  collide(b: Body, x: number, z: number, y: number): [number, number] {
    const Rr = P.R;
    for (const p of this.c.plats) {
      if (!p.solid) continue;
      const top = ptop(p), bot = p.slab ? top - 0.32 : -99;
      if (y >= top - 0.26 && b.mode !== "swim") continue;
      if (y + P.HGT < bot) continue;
      const x0 = p.x0 + p.ox - Rr, x1 = p.x1 + p.ox + Rr, z0 = p.z0 + p.oz - Rr, z1 = p.z1 + p.oz + Rr;
      if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
      // step up onto it if it's only a little higher and you're walking
      if (b.mode === "dry" && b.ground >= 0 && top - y <= 0.26 && top - y > 0) { b.y = top; b.ground = p.id; b.lastPlat = p.id; continue; }
      const ox = Math.min(x - x0, x1 - x), oz = Math.min(z - z0, z1 - z);
      if (ox < oz) { x = x - x0 < x1 - x ? x0 : x1; b.vx *= 0.2; } else { z = z - z0 < z1 - z ? z0 : z1; b.vz *= 0.2; }
    }
    for (const c of this.c.columns) {
      if (y > c.top) continue;
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), rr = c.r + Rr;
      if (d < rr && d > 1e-4) { x = c.x + (dx / d) * rr; z = c.z + (dz / d) * rr; }
    }
    const R = this.c.room;
    x = clamp(x, R.x0 + Rr, R.x1 - Rr); z = clamp(z, R.z0 + Rr, R.z1 - Rr);
    return [x, z];
  }

  // ================================================================== the tiles
  private platforms(dt: number) {
    const W = this.water, d = this.def;
    for (const p of this.c.plats) {
      const ox = p.ox, oy = p.oy, oz = p.oz;
      if (p.mv) {
        const s = Math.sin((this.t / p.mv.period) * Math.PI * 2 + p.mv.phase) * p.mv.amp;
        if (p.mv.ax === 0) p.ox = s; else p.oz = s;
      }
      if (p.kind === "drift") {
        const L = this.c.lanes[p.lane], span = L.hi - L.lo;
        let u = (p.lanePh + this.t * L.v) % span; if (u < 0) u += span;
        const cx = L.lo + u;
        p.ox = cx - (p.x0 + p.x1) / 2;
        // under the wall it goes: it vanishes at the far side and comes back in at the near
        const near = L.v > 0 ? u : span - u;
        p.solid = near > L.size * 0.8 && near < span - L.size * 0.5;
      }
      if (p.kind === "float" || p.kind === "drift") {
        const bob = Math.sin(this.t * 1.7 + p.id * 1.3) * 0.025;
        const want = W + bob;
        p.oy += (want - p.oy) * Math.min(1, dt * 4);
      }
      if (p.kind === "sink" || p.kind === "crumble" || p.st > 0) this.platState(p, dt, W, d.twist === "quick" ? 0.45 : d.d > 0.5 ? 0.75 : 0.95);
      p.stood = Math.max(0, p.stood - dt);
      p.dx = p.ox - ox; p.dy = p.oy - oy; p.dz = p.oz - oz;
    }
    // a Chase: the tiles you left sink behind you
    for (let i = this.chaseSink.length - 1; i >= 0; i--) {
      const cs = this.chaseSink[i]; cs.t -= dt;
      if (cs.t <= 0) { const p = this.c.plats[cs.plat]; if (p.st === 0) { p.st = 1; p.t = 0; this.ev({ k: "sink", plat: p.id }); } this.chaseSink.splice(i, 1); }
    }
  }
  private platState(p: Plat, dt: number, W: number, delay: number) {
    p.t += dt;
    const down = -(p.top - W) - 0.75;
    if (p.kind === "crumble") {
      if (p.st === 0 && p.stood > 0.45) { p.st = 1; p.t = 0; this.ev({ k: "crack", plat: p.id }); }
      else if (p.st === 1 && p.t > 0.4) { p.st = 2; p.t = 0; p.solid = false; this.ev({ k: "break", plat: p.id }); }
      else if (p.st === 2 && p.t > 4.2) { p.st = 0; p.t = 0; p.solid = true; this.ev({ k: "rise", plat: p.id }); }
      return;
    }
    if (p.st === 0 && p.kind === "sink" && p.stood > delay) { p.st = 1; p.t = 0; this.ev({ k: "sink", plat: p.id }); }
    else if (p.st === 1) { p.oy = Math.sin(p.t * 60) * 0.015; if (p.t > 0.35) { p.st = 2; p.t = 0; } }
    else if (p.st === 2) { p.oy = Math.max(down, p.oy - dt * 0.55); if (p.t > (p.kind === "sink" ? 3.2 : 6.5)) { p.st = 3; p.t = 0; this.ev({ k: "rise", plat: p.id }); } }
    else if (p.st === 3) { p.oy = Math.min(0, p.oy + dt * 0.45); if (p.oy >= 0) { p.oy = 0; p.st = 0; p.t = 0; p.stood = 0; } }
  }
  private lights(dt: number) {
    const d = this.def;
    if (!d.litT) return;
    this.darkT -= dt;
    if (!this.dark) {
      if (this.darkT < 0.7 && this.darkT > 0) { this.flick += dt; if (this.flick > 0.18) { this.flick = 0; this.ev({ k: "flicker" }); } }
      if (this.darkT <= 0) { this.dark = true; this.darkT = d.darkT; this.ev({ k: "dark", on: true }); }
    } else if (this.darkT <= 0) { this.dark = false; this.darkT = d.litT; this.ev({ k: "dark", on: false }); }
  }

  // ================================================================== pickups, checkpoints, valves, the slide
  private items(b: Body) {
    for (const it of this.c.items) {
      if (it.got) continue;
      if (Math.hypot(it.x - b.x, it.z - b.z) > 0.75 || it.y < b.y - 0.3 || it.y > b.y + P.HGT + 0.3) continue;
      it.got = true;
      if (it.kind === "pearl") { this.pearls++; this.ev({ k: "pearl", x: it.x, y: it.y, z: it.z, n: this.pearls }); }
      else { if (it.kind === "flare") this.flares++; else if (it.kind === "glow") this.glows++; else this.leaps++; this.ev({ k: "boost", kind: it.kind, x: it.x, y: it.y, z: it.z }); }
    }
  }
  private progress(b: Body, dt: number) {
    const gp = b.ground >= 0 ? this.c.plats[b.ground] : null;
    if (!gp) return;
    if (gp.kind === "check" && this.checkPlat !== gp.id && gp.main > (this.checkPlat >= 0 ? this.c.plats[this.checkPlat].main : -1)) {
      this.checkPlat = gp.id; gp.lit = true; this.ev({ k: "check", plat: gp.id });
    }
    if (gp.valve >= 0 && !gp.lit) {
      this.valveT += dt;
      if (this.valveT > 0.15 && Math.floor(this.valveT * 4) !== Math.floor((this.valveT - dt) * 4)) this.ev({ k: "valveTurn", plat: gp.id });
      if (this.valveT > 0.9) {
        gp.lit = true; this.valvesOn++; this.valveT = 0;
        this.ev({ k: "valve", i: gp.valve, n: this.valvesOn, plat: gp.id });
        if (this.valvesOn >= this.c.valves.length && !this.gateOpen) { this.gateOpen = true; this.ev({ k: "gate" }); }
      }
    } else this.valveT = 0;
    // a Chase: the tile you just left goes down behind you
    if (this.def.kind === "chase" && b.lastPlat >= 0 && b.lastPlat !== gp.id) {
      const lp = this.c.plats[b.lastPlat];
      if (lp.kind !== "deck" && lp.kind !== "check" && lp.kind !== "exit" && !this.chaseSink.some((c) => c.plat === lp.id)) this.chaseSink.push({ plat: lp.id, t: 1.1 });
    }
    b.lastPlat = gp.id;
    if (gp.id === this.c.exitPlat && this.gateOpen) {
      const s = this.c.slide;
      if (Math.hypot(b.x - s.x, b.z - s.z) < 1.5 && !this.over) { this.over = "win"; this.ev({ k: "exit" }); }
    }
  }
  private respawn() {
    const me = this.me;
    if (!this.immortal && !this.auto) this.breaths--;
    if (this.breaths <= 0) { this.over = "fail"; return; }
    if (this.def.floodTo > 0) this.floodClock = Math.max(0, this.floodClock - 10);
    const p = this.c.plats[this.checkPlat];
    me.x = pcx(p); me.z = pcz(p); me.y = ptop(p); me.vx = me.vy = me.vz = 0;
    me.mode = "dry"; me.climb = null; me.ground = p.id; me.lastPlat = p.id; me.wet = false; me.out = ""; me.noise = 0;
    // face the way on
    const nx = this.c.plats[this.c.path[Math.min(this.c.path.length - 1, this.c.path.indexOf(p.id) + 1)]];
    if (nx) me.yaw = Math.atan2(-(pcx(nx) - me.x), -(pcz(nx) - me.z));
    this.pilots[0].resync();
    // it goes back into the fog, far away
    for (const m of this.murks) {
      if (m.big) { m.st = "boss"; m.slamCool = 3.5; m.slamPlat = -1; continue; }
      let best = this.c.hides[0] ?? { x: m.x, z: m.z }, bd = -1;
      for (const h of this.c.hides) { const dd = Math.hypot(h.x - me.x, h.z - me.z); if (dd > bd && dd < 30) { bd = dd; best = h; } }
      m.x = best.x; m.z = best.z; m.st = "roam"; m.y = -1.3; m.cool = 4; m.t = 0;
      if (this.def.kind === "chase") { m.st = "lurk"; m.t = -2; }
    }
    this.chaseSink = [];
    for (const p2 of this.c.plats) if (p2.st > 0 && p2.kind !== "crumble") { p2.st = 3; p2.t = 0; }
    this.ev({ k: "respawn" });
  }

  // ================================================================== the Murk
  private murkMove(m: Murk, dt: number) {
    // find the way to the target through the water (round the tiles and the columns), then swim it at the wanted speed
    let dx = m.tx - m.x, dz = m.tz - m.z;
    const dl = Math.hypot(dx, dz);
    let sp = m.speed;
    if (dl < 0.3) sp = 0;
    if (m.st !== "player" && dl > 0.8) {
      const aim = this.nav.aim(this, m, dt);
      if (aim) { dx = aim[0] - m.x; dz = aim[1] - m.z; }
    }
    const al = Math.hypot(dx, dz);
    const tvx = al > 1e-3 ? (dx / al) * sp : 0, tvz = al > 1e-3 ? (dz / al) * sp : 0;
    const k = Math.min(1, dt * (m.big ? 1.6 : m.st === "player" ? 5 : 3.5));
    m.vx += (tvx - m.vx) * k; m.vz += (tvz - m.vz) * k;
    // solid things: slide along them
    const pad = m.big ? 0.8 : 0.4;
    let nx = m.x + m.vx * dt, nz = m.z + m.vz * dt;
    if (this.blockedAt(nx, nz, pad) !== -1) {
      if (this.blockedAt(nx, m.z, pad) === -1) { nz = m.z; m.vz *= 0.6; }
      else if (this.blockedAt(m.x, nz, pad) === -1) { nx = m.x; m.vx *= 0.6; }
      else if (this.blockedAt(m.x, m.z, pad) === -1) { nx = m.x; nz = m.z; m.vx *= 0.3; m.vz *= 0.3; }
      // (already inside something that moved onto it: let it swim out)
    }
    const R = this.c.room;
    m.x = clamp(nx, R.x0 + pad, R.x1 - pad); m.z = clamp(nz, R.z0 + 3.4 + pad, R.z1 - pad);
    const v = Math.hypot(m.vx, m.vz);
    if (v > 0.25) m.yaw += angDiff(m.yaw, Math.atan2(-m.vx, -m.vz)) * Math.min(1, dt * 5);
    m.y += (m.wantY - m.y) * Math.min(1, dt * (m.st === "lunge" ? 9 : 2.2));
    // its wake on the water when it's near the top and moving
    m.wakeT -= dt;
    if (m.y > -0.75 && v > 1.2 && m.wakeT <= 0) { m.wakeT = 0.22; this.ev({ k: "wake", x: m.x, z: m.z, s: m.big ? 1.6 : 0.8 }); }
  }
  private pickHide(m: Murk, me: Body) {
    const hs = this.c.hides;
    if (!hs.length) return;
    // a hiding place near the path ahead of you, not the one it's at
    let best = 0, bs = -1e9;
    for (let i = 0; i < hs.length; i++) {
      if (i === m.hide) continue;
      const h = hs[i], d = Math.hypot(h.x - me.x, h.z - me.z);
      const s = -Math.abs(d - (8 - 2.5 * this.def.d)) + (h.z > me.z ? 3 : 0) + this.r.range(0, 5);
      if (s > bs) { bs = s; best = i; }
    }
    m.hide = best; m.tx = hs[best].x; m.tz = hs[best].z;
  }
  private murkAI(m: Murk, dt: number) {
    const me = this.me, d = this.def, W = this.water;
    const slow = (1 - 0.12 * this.assist) * (this.dark ? 1.15 : 1);
    m.t += dt; m.cool -= dt;
    if (m.big) { this.bossAI(m, dt); this.murkMove(m, dt); return; }
    const dist = Math.hypot(m.x - me.x, m.z - me.z);
    const gp = me.ground >= 0 ? this.c.plats[me.ground] : null;
    const low = me.wet || me.mode === "climb" || (!!gp && ptop(gp) - W < LOW && gp.kind !== "deck" && gp.kind !== "exit");
    const chase = d.kind === "chase";
    // in the water, it always knows where you are
    if (me.wet && m.st !== "flee" && m.st !== "hunt" && m.st !== "grab" && m.st !== "lunge" && m.st !== "warn") { m.st = "hunt"; m.t = 0; this.ev({ k: "hunt", m: m.id }); }
    switch (m.st) {
      case "roam": {
        // it stalks: keeps pace with you out in the fog, from hiding place to hiding place
        m.wantY = -1.2; m.speed = d.murkPatrol * slow * (dist > 11 ? 1.9 : 1);
        if (Math.hypot(m.tx - m.x, m.tz - m.z) < 1.2 || m.t > 10 || Math.hypot(m.tx - me.x, m.tz - me.z) > 13) { m.t = 0; this.pickHide(m, me); }
        if (dist > 5 && dist < 13 && m.cool < 0 && this.r.chance(dt * 0.07)) { m.st = "peek"; m.t = 0; m.cool = 9; this.ev({ k: "peek", m: m.id }); }
        break;
      }
      case "peek": m.wantY = -0.08; m.speed = 0.4; if (m.t > 2.6) { m.st = "roam"; m.t = 0; } break;
      case "seek": {
        m.wantY = -0.85; m.speed = ((d.murkPatrol + d.murkHunt) / 2) * slow;
        if (Math.hypot(m.tx - m.x, m.tz - m.z) < 1.4 || m.t > 9) { m.st = "lurk"; m.t = 0; }
        break;
      }
      case "hunt": {
        // the rush: it tears through the water for the first second, then keeps coming
        m.wantY = -0.4; m.speed = d.murkHunt * slow * (m.t < 1.3 ? 1.25 + 0.35 * d.d : 1);
        m.tx = me.x; m.tz = me.z;
        if (dist < GRAB_R + (me.mode === "climb" ? 0.25 : 0) && (me.wet || me.mode === "climb") && me.out === "") { this.grab(m); return; }
        if (!me.wet && me.mode !== "climb") { if (m.t > 0.6) { m.st = "lurk"; m.t = 0; } } else m.t = 0;
        break;
      }
      case "lurk": {
        // circle where you are, a couple of metres off
        m.wantY = -0.55; m.speed = (chase ? d.murkHunt * 0.85 : d.murkPatrol * 1.2) * slow;
        const a = this.t * 0.6 + m.id * 2;
        const [ox, oz] = this.openWater(me.x + Math.cos(a) * 2.2, me.z + Math.sin(a) * 2.2);
        m.tx = ox; m.tz = oz;
        const boldK = d.bold * (this.dark ? 1.3 : 1) * (1 - 0.2 * this.assist);
        const stillBad = chase && me.still > 1.6 && !!gp && gp.kind !== "deck" && gp.kind !== "check" && gp.kind !== "exit";
        if (m.cool <= 0 && dist < 2.8 && ((low && this.r.chance(dt * (0.5 + 1.6 * boldK))) || stillBad)) { m.st = "warn"; m.t = 0; this.ev({ k: "warn", m: m.id, x: m.x, z: m.z }); this.ev({ k: "growl", m: m.id, near: 1 }); }
        if (!chase && (m.t > 7 || dist > 14)) { m.st = "roam"; m.t = 0; this.pickHide(m, me); }
        break;
      }
      case "warn": {
        m.wantY = -0.05; m.speed = 0.6; m.tx = me.x; m.tz = me.z;
        if (m.t > 0.75 - 0.15 * d.d) { m.st = "lunge"; m.t = 0; }
        break;
      }
      case "lunge": {
        m.wantY = 0.35; m.speed = 5; m.tx = me.x; m.tz = me.z;
        if (m.t > 0.18) {
          const still = Math.hypot(m.x - me.x, m.z - me.z) < 1.75 && (low || (chase && me.still > 1.2)) && me.out === "";
          this.ev({ k: "lunge", m: m.id, x: m.x, z: m.z, hit: still });
          if (still) { this.grab(m); return; }
          m.st = "dive"; m.t = 0; m.cool = 3.2 - 1.2 * d.d;
        }
        break;
      }
      case "dive": m.wantY = -1.4; m.speed = d.murkPatrol * slow; if (m.t > 1.2) { m.st = chase ? "lurk" : "roam"; m.t = 0; if (!chase) this.pickHide(m, me); } break;
      case "flee": {
        m.wantY = -1.4; m.speed = d.murkHunt * 1.1;
        const f = this.flareAt;
        if (f) { const ex = m.x - f.x, ez = m.z - f.z, el = Math.hypot(ex, ez) || 1; m.tx = m.x + (ex / el) * 6; m.tz = m.z + (ez / el) * 6; }
        if (m.t > 6.5) { m.st = "roam"; m.t = 0; this.pickHide(m, me); }
        break;
      }
      case "grab": m.speed = 0; m.wantY = 0.2; break;
      default: m.st = "roam"; break;
    }
    // a growl now and then when it's close
    if (m.st !== "grab" && dist < 7 && m.y > -0.9 && this.r.chance(dt * 0.12)) this.ev({ k: "growl", m: m.id, near: clamp(1 - dist / 7, 0, 1) });
    this.murkMove(m, dt);
  }
  private grab(m: Murk) {
    const me = this.me;
    m.st = "grab"; m.t = 0; m.tx = me.x; m.tz = me.z; m.speed = 0;
    me.out = "caught"; me.vx = me.vz = 0;
    this.caughtT = this.immortal || this.auto ? 1.4 : 2.6; this.caughtBy = m.id;
    this.ev({ k: "caught", m: m.id, who: 0, x: me.x, z: me.z });
  }
  /** the Deep: it picks the tile you're on, a red ring glows round it, then it smashes it down */
  private bossAI(m: Murk, dt: number) {
    const me = this.me, d = this.def;
    const slow = 1 - 0.12 * this.assist;
    m.slamCool -= dt;
    const dist = Math.hypot(m.x - me.x, m.z - me.z);
    if (me.wet && m.st !== "grab" && m.st !== "slam") {
      m.st = "hunt"; m.wantY = -0.6; m.speed = d.murkHunt * 0.72 * slow; m.tx = me.x; m.tz = me.z;
      if (dist < GRAB_R_BIG && me.out === "") this.grab(m);
      return;
    }
    if (m.st === "hunt") { m.st = "boss"; m.t = 0; m.slamCool = Math.max(m.slamCool, 1.6); }
    if (m.st === "boss") {
      m.wantY = -1.3; m.speed = 2.2 * slow;
      // keep near you, in open water
      if (m.t > 1.5) { m.t = 0; const [ox, oz] = this.openWater(me.x + 3.5 * Math.sin(this.t * 0.4), me.z + 3 + 2 * Math.cos(this.t * 0.3)); m.tx = ox; m.tz = oz; }
      const gp = me.ground >= 0 ? this.c.plats[me.ground] : null;
      if (gp && m.slamCool <= 0 && gp.kind !== "deck" && gp.kind !== "exit" && gp.kind !== "check" && gp.st === 0) {
        m.st = "slamWarn"; m.t = 0; m.slamPlat = gp.id;
        const [ox, oz] = this.openWater(pcx(gp), pcz(gp)); m.tx = ox; m.tz = oz;
        this.ev({ k: "slamWarn", plat: gp.id });
      }
    } else if (m.st === "slamWarn") {
      m.wantY = -0.4; m.speed = 3.2;
      if (m.t > 1.45 - 0.3 * d.d) {
        const p = this.c.plats[m.slamPlat];
        const hit = me.ground === p.id || (me.ground < 0 && me.mode === "dry" && outside(p, me.x, me.z) < 0.2 && me.y < ptop(p) + 1.2);
        p.st = 2; p.t = 0; if (p.kind === "crumble") p.solid = false; else p.oy = -0.3;
        if (hit) { me.ground = -1; me.vy = 5.5; const ex = me.x - m.x, ez = me.z - m.z, el = Math.hypot(ex, ez) || 1; me.vx = (ex / el) * 2; me.vz = (ez / el) * 2; }
        this.ev({ k: "slam", plat: p.id, hit });
        m.st = "slam"; m.t = 0; m.slamCool = d.slamGap * (1 + 0.25 * this.assist);
      }
    } else if (m.st === "slam") { m.wantY = 0.6; m.speed = 0; if (m.t > 0.9) { m.st = "boss"; m.t = 0; } }
    else if (m.st === "grab") { m.speed = 0; m.wantY = 0.4; }
  }

  // ================================================================== a Hunt: you are the Murk
  private huntStep(dt: number) {
    const d = this.def, me = this.player, W = this.water;
    if (this.over) return;
    this.echoT = Math.max(0, this.echoT - dt); this.echoCool = Math.max(0, this.echoCool - dt);
    me.dashT = Math.max(0, me.dashT - dt); me.dashCool = Math.max(0, me.dashCool - dt); me.grabCool = Math.max(0, me.grabCool - dt);
    const i = this.inp;
    if (this.auto) this.huntPilot(dt);
    if (i.echo) { i.echo = false; if (this.echoCool <= 0) { this.echoT = 3.2; this.echoCool = 5.5; this.ev({ k: "echo" }); } }
    if (i.dash) { i.dash = false; if (me.dashCool <= 0) { me.dashT = 0.5; me.dashCool = 2.4; this.ev({ k: "dash" }); } }
    // swim: the stick (listening holds you still)
    const listen = i.listen && me.dashT <= 0;
    const sp = me.dashT > 0 ? 8.5 : listen ? 0 : (i.sprint ? 4.3 : 3.5);
    let mx = i.mx, mz = i.mz;
    if (me.dashT > 0 && Math.hypot(mx, mz) < 0.2) { mx = -Math.sin(me.yaw); mz = -Math.cos(me.yaw); }
    const ml = Math.hypot(mx, mz);
    me.tx = me.x + (ml > 0.05 ? mx / Math.max(1, ml) : 0) * 3; me.tz = me.z + (ml > 0.05 ? mz / Math.max(1, ml) : 0) * 3;
    me.speed = sp * Math.min(1, ml);
    me.wantY = me.dashT > 0 ? -0.55 : -0.12;
    const yawWas = me.yaw;
    this.murkMove(me, dt);
    if (!this.auto) me.yaw = yawWas;
    // dash into a tile someone's standing on: it tips them into the water
    if (me.dashT > 0) {
      for (const p of this.c.plats) {
        if (!p.solid || outside(p, me.x, me.z) > 0.95) continue;
        const tippy = p.kind === "float" || p.kind === "drift" || p.kind === "beam" || p.kind === "sink" || p.kind === "crumble" || p.kind === "move";
        if (!tippy) continue;
        let any = false;
        for (const b of this.bodies) if (b.out === "" && b.ground === p.id) {
          any = true; b.ground = -1; b.vy = 3.2;
          const ex = b.x - me.x, ez = b.z - me.z, el = Math.hypot(ex, ez) || 1; b.vx = (ex / el) * 2.4; b.vz = (ez / el) * 2.4;
        }
        if (p.kind === "sink" && p.st === 0) { p.st = 1; p.t = 0; }
        if (any || p.kind === "float" || p.kind === "drift") { p.oy -= 0.12; this.ev({ k: "tip", plat: p.id }); me.dashT = 0; }
        break;
      }
    }
    if (i.grab) {
      i.grab = false;
      if (me.grabCool <= 0) {
        me.grabCool = 0.7;
        let hitB: Body | null = null, bd = 1e9;
        for (const b of this.bodies) {
          if (b.out !== "" || b.start > 0) continue;
          const dd = Math.hypot(b.x - me.x, b.z - me.z);
          if (dd < 1.6 && this.grabbable(b) && dd < bd) { bd = dd; hitB = b; }
        }
        this.ev({ k: "grab", hit: !!hitB });
        if (hitB) { hitB.out = "caught"; this.caught++; this.ev({ k: "catch", who: hitB.id, x: hitB.x, z: hitB.z }); me.wantY = 0.3; me.y = 0.1; }
      }
    }
    // the runners
    for (let k = 0; k < this.bodies.length; k++) {
      const b = this.bodies[k];
      if (b.out !== "") continue;
      if (b.start > 0) { b.start -= dt; continue; }
      this.pilots[k].drive(dt);
      this.move(b, dt);
      // the slide: away they go
      const gp = b.ground >= 0 ? this.c.plats[b.ground] : null;
      if (gp && gp.id === this.c.exitPlat && Math.hypot(b.x - this.c.slide.x, b.z - this.c.slide.z) < 1.5) { b.out = "escaped"; this.escaped++; this.ev({ k: "escape", who: b.id }); }
    }
    if (this.caught >= d.need) { this.over = "win"; this.ev({ k: "exit" }); }
    else if (this.escaped >= d.escapes || this.bodies.every((b) => b.out !== "")) this.over = "fail";
    // the closest runner you could grab (for the GRAB button and the music)
    let dg = 0;
    for (const b of this.bodies) if (b.out === "" && b.start <= 0) dg = Math.max(dg, clamp(1 - (Math.hypot(b.x - me.x, b.z - me.z) - 1.5) / 10, 0, 1));
    this.danger += (dg - this.danger) * Math.min(1, dt * 3);
    void W;
  }
  grabbable(b: Body) {
    if (b.wet || b.mode === "climb" || b.mode === "swim") return true;
    const gp = b.ground >= 0 ? this.c.plats[b.ground] : null;
    return !!gp && ptop(gp) - this.water < 0.55 && gp.kind !== "deck" && gp.kind !== "exit";
  }
  /** the nearest runner in reach (for the GRAB button) */
  canGrab(): boolean {
    const me = this.player;
    return this.bodies.some((b) => b.out === "" && b.start <= 0 && Math.hypot(b.x - me.x, b.z - me.z) < 1.6 && this.grabbable(b));
  }
  /** the Murk playing by itself (the title screen, tests) */
  private huntPilot(dt: number) {
    const me = this.player, i = this.inp;
    let best: Body | null = null, bs = 1e9;
    for (const b of this.bodies) {
      if (b.out !== "" || b.start > 0) continue;
      const dd = Math.hypot(b.x - me.x, b.z - me.z) - (this.grabbable(b) ? 4 : 0);
      if (dd < bs) { bs = dd; best = b; }
    }
    if (!best) { i.mx = 0; i.mz = 0; return; }
    // lie in wait by the next low tile on its way (or go straight for it when it's in reach)
    let gx = best.x, gz = best.z;
    const pl = this.pilots[best.id];
    if (!this.grabbable(best) && pl) {
      for (let k = pl.i; k < Math.min(pl.route.length, pl.i + 4); k++) {
        const id = pl.route[k]; if (id === undefined || id < 0) continue;
        const p = this.c.plats[id];
        if (ptop(p) - this.water < 0.55 && p.kind !== "exit") { [gx, gz] = nearestIn(p, me.x, me.z, 0); break; }
      }
    }
    const ex = gx - me.x, ez = gz - me.z, el0 = Math.hypot(ex, ez), el = el0 || 1;
    const bx = best.x - me.x, bz = best.z - me.z, bl = Math.hypot(bx, bz);
    if (el0 > 0.6) { i.mx = ex / el; i.mz = ez / el; } else { i.mx = 0; i.mz = 0; }
    i.sprint = el > 3;
    void bz; const el2 = bl;
    me.yaw += angDiff(me.yaw, Math.atan2(-bx, -bz)) * Math.min(1, dt * 4);
    if (el2 < 1.5 && this.grabbable(best)) i.grab = true;
    const gp = best.ground >= 0 ? this.c.plats[best.ground] : null;
    if (gp && el2 < 3.2 && me.dashCool <= 0 && (gp.kind === "float" || gp.kind === "beam" || gp.kind === "sink" || gp.kind === "drift")) i.dash = true;
    if (this.echoCool <= 0 && this.r.chance(dt * 0.4)) i.echo = true;
  }
  /** the current rect of a platform (for the renderer and the pilot) */
  rect(id: number) { return prect(this.c.plats[id]); }
  gapTo(a: Plat, b: Plat) { return rectGap(prect(a), prect(b)); }
}

// ==================================================================== finding the way through the water
/** A grid over the room's water (half-metre cells): what's blocked (tiles, columns, walls) is redrawn twice a second
 *  (the tiles move), and each Murk keeps a distance map to where it's going (a breadth-first flood from the target),
 *  refreshed when the target moves. It swims towards a cell a few steps down the map. */
class Nav {
  readonly x0: number; readonly z0: number; readonly nx: number; readonly nz: number; readonly cs = 0.5;
  private blocked: Uint8Array; private q: Int32Array;
  private maps = new Map<number, { d: Int32Array; tx: number; tz: number; t: number }>();
  private builtAt = -1;
  constructor(room: { x0: number; x1: number; z0: number; z1: number }) {
    this.x0 = room.x0; this.z0 = room.z0 + 3.4;
    this.nx = Math.max(1, Math.ceil((room.x1 - this.x0) / this.cs)); this.nz = Math.max(1, Math.ceil((room.z1 - this.z0) / this.cs));
    this.blocked = new Uint8Array(this.nx * this.nz); this.q = new Int32Array(this.nx * this.nz);
  }
  private build(s: Sim) {
    const b = this.blocked, cs = this.cs, pad = 0.42;
    b.fill(0);
    for (let i = 0; i < this.nx; i++) { b[i] = 1; b[i + (this.nz - 1) * this.nx] = 1; }
    for (let j = 0; j < this.nz; j++) { b[j * this.nx] = 1; b[this.nx - 1 + j * this.nx] = 1; }
    const mark = (x0: number, x1: number, z0: number, z1: number) => {
      const i0 = Math.max(0, Math.floor((x0 - pad - this.x0) / cs)), i1 = Math.min(this.nx - 1, Math.floor((x1 + pad - this.x0) / cs));
      const j0 = Math.max(0, Math.floor((z0 - pad - this.z0) / cs)), j1 = Math.min(this.nz - 1, Math.floor((z1 + pad - this.z0) / cs));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) b[i + j * this.nx] = 1;
    };
    for (const p of s.c.plats) if (p.solid && ptop(p) > s.water - 0.6 && p.kind !== "drift") { const r = prect(p); mark(r.x0, r.x1, r.z0, r.z1); }
    for (const c of s.c.columns) mark(c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r);
    this.builtAt = s.t;
  }
  private cell(x: number, z: number): number {
    const i = clamp(Math.floor((x - this.x0) / this.cs), 0, this.nx - 1), j = clamp(Math.floor((z - this.z0) / this.cs), 0, this.nz - 1);
    return i + j * this.nx;
  }
  /** the free cell nearest to c */
  private free(c: number): number {
    if (!this.blocked[c]) return c;
    const ci = c % this.nx, cj = (c / this.nx) | 0;
    for (let r = 1; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
      const k = i + j * this.nx;
      if (!this.blocked[k]) return k;
    }
    return c;
  }
  private flood(d: Int32Array, from: number) {
    d.fill(-1);
    const q = this.q, b = this.blocked, nx = this.nx, n = nx * this.nz;
    let h = 0, t = 0;
    d[from] = 0; q[t++] = from;
    while (h < t) {
      const c = q[h++], dc = d[c] + 1, i = c % nx;
      if (i > 0 && d[c - 1] < 0 && !b[c - 1]) { d[c - 1] = dc; q[t++] = c - 1; }
      if (i < nx - 1 && d[c + 1] < 0 && !b[c + 1]) { d[c + 1] = dc; q[t++] = c + 1; }
      if (c >= nx && d[c - nx] < 0 && !b[c - nx]) { d[c - nx] = dc; q[t++] = c - nx; }
      if (c + nx < n && d[c + nx] < 0 && !b[c + nx]) { d[c + nx] = dc; q[t++] = c + nx; }
    }
  }
  /** a point a few cells along the way to the murk's target (null: no way, swim straight) */
  aim(s: Sim, m: Murk, dt: number): [number, number] | null {
    void dt;
    if (s.t - this.builtAt > 0.5 || this.builtAt < 0) { this.build(s); this.maps.clear(); }
    let mp = this.maps.get(m.id);
    if (!mp || Math.hypot(mp.tx - m.tx, mp.tz - m.tz) > 0.8 || s.t - mp.t > 0.6) {
      const d = mp?.d ?? new Int32Array(this.nx * this.nz);
      this.flood(d, this.free(this.cell(m.tx, m.tz)));
      mp = { d, tx: m.tx, tz: m.tz, t: s.t };
      this.maps.set(m.id, mp);
    }
    const d = mp.d, nx = this.nx;
    let c = this.cell(m.x, m.z);
    if (d[c] < 0) { c = this.free(c); if (d[c] < 0) return null; }
    // walk down the map a few steps (diagonals allowed when both sides are open)
    for (let k = 0; k < 4; k++) {
      const i = c % nx, j = (c / nx) | 0;
      let best = c, bd = d[c];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= this.nz) continue;
        const cc = ii + jj * nx;
        if (d[cc] < 0) continue;
        if (di && dj && (d[i + di + j * nx] < 0 || d[i + (j + dj) * nx] < 0)) continue;
        if (d[cc] < bd) { bd = d[cc]; best = cc; }
      }
      if (best === c) break;
      c = best;
    }
    if (d[c] === 0) return [m.tx, m.tz];
    return [this.x0 + ((c % nx) + 0.5) * this.cs, this.z0 + (((c / nx) | 0) + 0.5) * this.cs];
  }
}

// ==================================================================== the pilot: crosses the stage by itself
/** It walks the route platform by platform: runs to the edge nearest the next one, jumps with the right timing, steers in
 *  the air, waits for moving tiles and drifting mats to come by, turns the valves, climbs out if it falls in. The
 *  runners in a Hunt use it too, with a little hesitation and a chance to slip. */
export class Pilot {
  route: number[]; i = 1; wait = 0; stuck = 0; private lastI = -1; private slipNow = false; private slipAir = false; private hes = 0;
  readonly s: Sim; readonly b: Body; readonly skill: number; slip: number;
  /** how fast it walks between jumps (the runners in a Hunt are careful; the run-up is always full speed) */
  pace = 1;
  /** a moment of panic after a fall before it swims (a person needs one; the tests use it) */
  react = 0; private reactT = 0;
  constructor(s: Sim, b: Body, route: number[], skill: number, slip: number) { this.s = s; this.b = b; this.route = route; this.skill = skill; this.slip = slip; }
  resync() {
    // after a respawn: find our place on the route again
    const g = this.b.ground;
    const at = this.route.indexOf(g);
    if (at >= 0) this.i = at + 1;
  }
  private plat(id: number) { return this.s.c.plats[id]; }
  /** the platform the route aims at now (a lane: the best mat in it) */
  private targetPlat(): Plat | null {
    const id = this.route[this.i];
    if (id === undefined) return null;
    if (id >= 0) return this.plat(id);
    const L = this.s.c.lanes[-1 - id];
    const b = this.b;
    let best: Plat | null = null, bs = 1e9;
    for (const mid of L.mats) {
      const p = this.plat(mid);
      if (!p.solid) continue;
      // where it'll be in ~0.6 s
      const fx = pcx(p) + L.v * 0.6, dd = Math.abs(fx - b.x);
      if (L.v > 0 ? pcx(p) > b.x + 1.2 : pcx(p) < b.x - 1.2) continue;
      if (dd < bs) { bs = dd; best = p; }
    }
    return best;
  }
  private reached(gid: number): boolean {
    const id = this.route[this.i];
    if (id === undefined) return false;
    if (id >= 0) return gid === id;
    const p = this.plat(gid);
    return p.kind === "drift" && p.lane === -1 - id;
  }
  drive(dt: number) {
    const s = this.s, b = this.b;
    b.inMx = 0; b.inMz = 0; b.inSprint = false;
    if (b.mode === "climb") return;
    if (b.ground >= 0 || b.mode === "swim") this.slipAir = false;
    if (b.mode !== "swim") this.reactT = 0;
    // advance along the route
    if (b.ground >= 0) {
      while (this.i < this.route.length && this.reached(b.ground)) this.i++;
      // landed further along (or back): jump the index there
      const at = this.route.indexOf(b.ground, Math.max(0, this.i - 3));
      if (at >= this.i) this.i = at + 1;
    }
    if (this.i !== this.lastI) { this.lastI = this.i; this.stuck = 0; this.slipNow = this.slip > 0 && s.r.chance(this.slip); this.hes = this.slip > 0 ? s.r.range(0, 0.5) * (1 - this.skill) : 0; }
    this.stuck += dt;
    const gp = b.ground >= 0 ? this.plat(b.ground) : null;
    // a valve to turn: stand on it
    if (gp && gp.valve >= 0 && !gp.lit && !s.hunt) return;
    // at the end: walk into the slide
    if (gp && gp.id === s.c.exitPlat) { this.toward(s.c.slide.x, s.c.slide.z, 1); return; }
    const t = this.targetPlat();
    if (b.mode === "swim") {
      if (this.reactT < this.react) { this.reactT += dt; return; }
      // climb out onto the nearest place on the route
      const cands = [this.route[this.i - 1], this.route[this.i], this.route[this.i + 1]].filter((id) => id !== undefined && id >= 0).map((id) => this.plat(id!));
      let best: Plat | null = null, bd = 1e9;
      for (const p of cands) { if (!p.solid || ptop(p) - s.water > P.CLIMB_H) continue; const o = outside(p, b.x, b.z); if (o < bd) { bd = o; best = p; } }
      if (!best) for (const p of s.c.plats) { if (!p.solid || ptop(p) - s.water > P.CLIMB_H || ptop(p) < s.water - 0.2) continue; const o = outside(p, b.x, b.z); if (o < bd) { bd = o; best = p; } }
      if (best) { const [qx, qz] = nearestIn(best, b.x, b.z, 0.3); this.toward(qx, qz, 1); b.inSprint = true; if (bd < 0.5) b.inJump = true; }
      return;
    }
    if (!t) {
      // a lane with no mat coming: wait at the edge facing it
      const id = this.route[this.i];
      if (id !== undefined && id < 0 && gp) { const L = s.c.lanes[-1 - id]; const [qx, qz] = nearestIn(gp, b.x, L.at, 0.45); this.toward(qx, qz, 0.6); }
      return;
    }
    if (!gp) {
      if (this.slipAir) return;
      // in the air: steer for a safe spot on the target (or wherever we're coming down)
      const tgt = b.vy > 0 || outside(t, b.x, b.z) > 0.2 ? t : t;
      const [qx, qz] = nearestIn(tgt, b.x + b.vx * 0.15, b.z + b.vz * 0.15, 0.55);
      this.toward(qx, qz, 1);
      return;
    }
    const gap = s.gapTo(gp, t), dh = ptop(t) - ptop(gp);
    // walking across (touching pieces)
    const [lx, lz] = nearestIn(t, b.x, b.z, 0.6);
    if (gap < 0.05) { this.toward(lx, lz, 1); return; }
    // a mover (or a drifting mat): wait until it's in reach
    const v = gp.kind === "board" ? P.BOARD_V : b.leap ? P.BOARD_V : P.JUMP_V;
    const reach = P.maxGap(dh, P.WALK * 0.95, 0, v);
    const cur = this.route[this.i];
    const moving = !!t.mv || t.kind === "drift" || (cur !== undefined && cur < 0);
    const onMat = gp.kind === "drift";
    // the take-off: the point of our piece nearest the target, a little inside the edge
    const [tx, tz] = nearestIn(gp, lx, lz, 0.12);
    const dx = lx - b.x, dz = lz - b.z, dl = Math.hypot(dx, dz) || 1;
    const toEdge = Math.hypot(tx - b.x, tz - b.z);
    const ok = gap < reach * (moving ? 0.82 : 0.97) && dh < P.APEX - 0.15;
    // a sinking tile, a chase, the Deep's red ring: no waiting
    const hurry = gp.st > 0 || gp.kind === "sink" || gp.kind === "crumble" || s.def.kind === "chase" || (s.murks.some((m) => m.st === "slamWarn" && m.slamPlat === gp.id));
    if (!ok && (moving || onMat) && !hurry) {
      // stand at the edge and wait for it
      if (toEdge > 0.35) this.toward(tx, tz, 0.55);
      if (this.stuck > 25) this.i++;
      return;
    }
    if (this.hes > 0 && toEdge < 0.6) { this.hes -= dt; return; }
    const far = gap > 1.9 || dh > 0.5;
    b.inSprint = far && b.stam > 0.6;
    // run at the target through the take-off point; jump at the edge
    const aimX = toEdge > 0.4 ? tx : lx, aimZ = toEdge > 0.4 ? tz : lz;
    this.toward(aimX, aimZ, toEdge > 1.6 ? this.pace : 1);
    const sp = Math.hypot(b.vx, b.vz);
    const facing = (b.vx * dx + b.vz * dz) / (dl * Math.max(0.01, sp));
    const edgeNow = outside(gp, b.x + (b.vx * 0.05), b.z + (b.vz * 0.05)) > 0.0 || toEdge < 0.18;
    if (edgeNow && (facing > 0.6 || sp < 0.5) && (sp > P.WALK * 0.7 || gap < 1.2)) {
      b.inJump = true;
      // a slip: a slow, half-hearted jump that doesn't steer
      if (this.slipNow && gap > 0.8) { this.slipNow = false; this.slipAir = true; b.inMx = 0; b.inMz = 0; b.vx *= 0.3; b.vz *= 0.3; }
    }
    if (this.stuck > 30) { this.stuck = 0; this.i++; }
  }
  private toward(x: number, z: number, k: number) {
    const b = this.b, dx = x - b.x, dz = z - b.z, dl = Math.hypot(dx, dz);
    if (dl < 0.05) return;
    const m = Math.min(1, dl / 0.25) * k;
    b.inMx = (dx / dl) * m; b.inMz = (dz / dl) * m;
    b.yaw += angDiff(b.yaw, Math.atan2(-dx, -dz)) * 0.12;
  }
}
