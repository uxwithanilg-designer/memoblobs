// Blockbound — the simulation, with no rendering (so node can play it for the balance sweeps). Kubo and every other
// body are boxes moving through the platforms with the same physics: run, jump (with coyote time and a jump buffer),
// ride movers and lifts, slide on ice, get carried by belts, launch off bounce pads, crumble blocks give way, blink
// blocks come and go, spinner bars knock you flying, lava burns, and falling into the void costs a heart and puts you
// back at the last flag. On top of that, each kind of stage: rivals racing the same course, Glooms hopping after you
// at night, crates of blocks and a bridge you lay as you walk, rival guards round their beacon, raiders marching on
// your core, the rising lava of a tower and the Golem with its shockwaves, boulders and switches. Everything that
// happens is pushed to `events` for the sound and the effects.
import { Nav, type NavOut } from "./bot";
import { Rng, clamp, hash } from "./core";
import { DIRS, blinkOn, buildCourse, jumpable, rectGap, type Course, type Item, type Plat } from "./course";
import { ACC_A, ACC_G, ACC_ICE, BELT, BOUNCE_V, BUFFER, COYOTE, DEC_G, DEC_ICE, G_DOWN, G_UP, HGT, JUMP_V, MAX_FALL, R, RUN, STEP } from "./physics";
import type { StageDef } from "./stages";

export interface Body {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  r: number; h: number;
  ground: number; lastPlat: number;
  coyote: number; buf: number; yaw: number;
  /** knocked: no control for a moment */
  stun: number;
}
export type Ev =
  | { t: "jump"; who: number } | { t: "land"; hard: boolean; kind: string } | { t: "bounce" } | { t: "coin"; x: number; y: number; z: number }
  | { t: "star"; left: number } | { t: "heart" } | { t: "lantern"; left: number } | { t: "crate"; n: number } | { t: "check"; plat: number }
  | { t: "fall" } | { t: "lava" } | { t: "hurt"; why: string } | { t: "respawn" } | { t: "crumble"; plat: number } | { t: "spin" }
  | { t: "build" } | { t: "noBlocks" } | { t: "bonk"; hit: boolean } | { t: "ko"; x: number; y: number; z: number; kind: string }
  | { t: "gloom"; x: number; z: number } | { t: "rivalBonk" } | { t: "beacon"; hp: number } | { t: "core"; hp: number } | { t: "coreLost" }
  | { t: "wave"; n: number } | { t: "waveClear"; n: number } | { t: "windup"; k: "slam" | "toss" } | { t: "slam" } | { t: "toss" } | { t: "boulder"; x: number; z: number }
  | { t: "switch"; left: number } | { t: "switchLit"; i: number } | { t: "bossDown" } | { t: "finish"; who: number; place: number } | { t: "place"; place: number }
  | { t: "needStars"; left: number } | { t: "portal" } | { t: "lavaNear" } | { t: "goal" } | { t: "blinkWarn" } | { t: "starBack" };

export interface Racer { id: number; b: Body; nav: Nav; pace: number; check: number; done: boolean; place: number; time: number; dead: number; out: NavOut; name: string; col: string }
export interface Gloom { b: Body; alive: boolean; hopT: number; nav: Nav; out: NavOut; dying: number; replan: number }
export interface Guard { b: Body; home: { x: number; y: number; z: number }; ko: number; cd: number; wind: number; state: "idle" | "chase" | "wind" }
export interface Raider { b: Body; lane: number; wp: number; brute: boolean; hp: number; hitT: number; ko: number; alive: boolean; stunT: number }
export interface Wave { r: number; speed: number; y: number; hit: boolean }
export interface Boulder { x0: number; z0: number; y0: number; x: number; z: number; y: number; tx: number; tz: number; ty: number; t: number; T: number; done: boolean }
export interface Golem { hp: number; max: number; state: "idle" | "windup" | "hurt" | "dead"; t: number; next: number; kind: "slam" | "toss" | "double"; yaw: number; anim: number }

const RIVAL_NAMES = ["Pip", "Moxie", "Bolt", "Juno", "Taffy", "Rook", "Zuzu", "Nib", "Kiwi", "Dot", "Bramble", "Fizz"];
// none of them orange: that is Kubo's own colour, so you never lose yourself in the pack
const RIVAL_COLS = ["#5ab0ff", "#ff6a8a", "#7ae05a", "#c08aff", "#f2f2fa", "#3ae0d0", "#4a62ff", "#e0e04a"];
export const CRUMBLE_BACK = 3.2;

export class Sim {
  readonly def: StageDef;
  readonly c: Course;
  t = 0; dt = STEP;
  events: Ev[] = [];
  readonly p: Body;
  hearts: number; maxHearts = 5;
  coins = 0; stars = 0; starsNeed = 0; lanterns = 0; lanternsNeed = 0;
  blocks = 0;
  inv = 0; dead = 0; deadWhy = "";
  respawn: { x: number; y: number; z: number; plat: number };
  checkIdx = 0;
  /** how far along the course each star / lantern is */
  readonly order = new Map<Item, number>();
  over: "win" | "fail" | null = null; failWhy = "";
  /** the player's input this step */
  inp = { mx: 0, mz: 0, jump: false, bonk: false, build: false };
  // bonk
  bonkT = 0; bonkCd = 0;
  // autopilot
  auto = false; autoSkill = 1; immortal = false;
  readonly nav: Nav;
  private navOut: NavOut = { mx: 0, mz: 0, jump: false };
  // stage kinds
  racers: Racer[] = [];
  finishOrder: number[] = [];
  glooms: Gloom[] = []; gloomT = 4;
  guards: Guard[] = [];
  beaconHp = 3;
  raiders: Raider[] = []; coreHp = 12; coreMax = 12; wave = 0; waveLeft = 0; waveT = 3; spawnT = 0; waveQ: { lane: number; brute: boolean }[] = [];
  waves: Wave[] = []; boulders: Boulder[] = []; golem: Golem | null = null; switches: boolean[] = [];
  lavaY = -1e9;
  falls = 0; hurts = 0;
  portalOpen = false;
  private grid = new Map<number, number[]>();
  private spinHitT = 0;
  private rr: Rng;
  constructor(def: StageDef, o: { hearts: number; assist: number }) {
    this.def = def;
    this.c = buildCourse(def);
    const c = this.c;
    this.rr = new Rng(hash(def.seed, 0x51a));
    this.hearts = Math.max(1, o.hearts);
    this.p = this.body(c.start.x, c.start.y, c.start.z, R, HGT);
    this.p.ground = c.startPlat; this.p.lastPlat = c.startPlat;
    this.respawn = { x: c.start.x, y: c.start.y, z: c.start.z, plat: c.startPlat };
    for (const p of c.plats) this.index(p);
    this.starsNeed = c.items.filter((i) => i.kind === "star").length;
    // where along the course each star sits (a star on a side spur counts as its fork)
    for (const it of c.items) {
      if (it.kind !== "star" && it.kind !== "lantern") continue;
      let k = c.path.indexOf(it.plat);
      if (k < 0) {
        let bd = 1e9;
        for (let j = 0; j < c.path.length; j++) { const q = c.plats[c.path[j]]; const dd = Math.hypot((q.x0 + q.x1) / 2 - it.x, (q.z0 + q.z1) / 2 - it.z) + Math.abs(q.y - it.y) * 0.5; if (dd < bd) { bd = dd; k = j; } }
      }
      this.order.set(it, k);
    }
    this.lanternsNeed = c.items.filter((i) => i.kind === "lantern").length;
    const assist = o.assist;
    this.nav = new Nav(hash(def.seed, 0xa0), RUN, 1);
    if (["run", "stars", "race", "tower"].includes(def.type)) this.nav.setPlan(c.path, 0);
    if (def.type === "race") {
      const pace = def.pace * (1 - 0.05 * assist);
      c.rivalsHome.forEach((h, i) => {
        const b = this.body(h.x, h.y, h.z, R, HGT);
        b.ground = c.startPlat;
        const nav = new Nav(hash(def.seed, i, 0x7ace), RUN, clamp(0.55 + 0.4 * def.d - 0.1 * i, 0.35, 0.97));
        nav.setPlan(c.path, 0);
        this.racers.push({ id: i + 1, b, nav, pace: clamp(pace + (i - 1) * 0.025, 0.6, 1), check: c.startPlat, done: false, place: 0, time: 0, dead: 0, out: { mx: 0, mz: 0, jump: false }, name: RIVAL_NAMES[(def.n + i * 5) % RIVAL_NAMES.length], col: RIVAL_COLS[(def.n + i * 3) % RIVAL_COLS.length] });
      });
    }
    if (def.type === "tower" && c.lava) this.lavaY = c.lava.y0;
    if (def.type === "bridge") {
      this.beaconHp = 3;
      for (const h of c.rivalsHome) this.guards.push({ b: this.body(h.x, h.y, h.z, R, HGT), home: h, ko: 0, cd: 1, wind: 0, state: "idle" });
    }
    if (def.type === "guard") { this.coreMax = Math.round(12 + 4 * assist); this.coreHp = this.coreMax; this.wave = 0; this.waveT = 3.5; }
    if (def.type === "boss" && c.boss) {
      const hp = c.boss.switches.length;
      this.golem = { hp, max: hp, state: "idle", t: 0, next: 4.5, kind: "slam", yaw: 0, anim: 0 };
      this.switches = c.boss.switches.map(() => true);
      this.lightNext();
    }
    this.assist = assist;
    if (assist >= 0.6) this.hearts = Math.max(this.hearts, 4);
  }
  private assist = 0;
  body(x: number, y: number, z: number, r: number, h: number): Body {
    return { x, y, z, vx: 0, vy: 0, vz: 0, r, h, ground: -1, lastPlat: -1, coyote: 0, buf: 0, yaw: 0, stun: 0 };
  }

  // ---------------------------------------------------------------- the platform grid (8 m cells) for collisions
  private index(p: Plat) {
    const ex = p.mv?.ax === 0 ? p.mv.amp : 0, ez = p.mv?.ax === 2 ? p.mv.amp : 0;
    const gx0 = Math.floor((p.x0 - 0.5 - ex) / 8), gx1 = Math.floor((p.x1 + 0.5 + ex) / 8);
    const gz0 = Math.floor((p.z0 - 0.5 - ez) / 8), gz1 = Math.floor((p.z1 + 0.5 + ez) / 8);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
      const k = (gx + 4096) * 8192 + (gz + 4096);
      let l = this.grid.get(k);
      if (!l) { l = []; this.grid.set(k, l); }
      l.push(p.id);
    }
  }
  private near: number[] = [];
  private gather(x: number, z: number): number[] {
    const out = this.near; out.length = 0;
    const gx = Math.floor(x / 8), gz = Math.floor(z / 8);
    for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
      const l = this.grid.get((ix + 4096) * 8192 + (iz + 4096));
      if (l) for (const id of l) if (!out.includes(id)) out.push(id);
    }
    return out;
  }
  /** a solid block in the column at (x, z) with its top between `top - below` and `top + 1.2`? */
  occupied(x: number, z: number, top: number, below: number): boolean {
    for (const id of this.gather(x, z)) {
      const p = this.c.plats[id];
      if (!p.solid || p.deco) continue;
      if (x < p.x0 - 0.45 + p.ox || x > p.x1 + 0.45 + p.ox || z < p.z0 - 0.45 + p.oz || z > p.z1 + 0.45 + p.oz) continue;
      const t = p.y + p.oy;
      if (t >= top - below - 0.01 && t <= top + 1.2) return true;
    }
    return false;
  }
  /** the solid platform top under a point (within `below` blocks under `y`), or -1 */
  platUnder(x: number, z: number, y: number, below = 40): number {
    let best = -1, by = -1e9;
    for (const id of this.gather(x, z)) {
      const p = this.c.plats[id];
      if (!p.solid) continue;
      if (x < p.x0 - 0.5 + p.ox || x > p.x1 + 0.5 + p.ox || z < p.z0 - 0.5 + p.oz || z > p.z1 + 0.5 + p.oz) continue;
      const top = p.y + p.oy;
      if (top <= y + 0.05 && top > y - below && top > by) { by = top; best = id; }
    }
    return best;
  }

  // ---------------------------------------------------------------- physics for any body
  move(b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, isPlayer: boolean): void {
    const plats = this.c.plats;
    // ride the platform we stand on
    if (b.ground >= 0) {
      const g = plats[b.ground];
      if (g.solid) { b.x += g.dx; b.y += g.dy; b.z += g.dz; }
    }
    const g = b.ground >= 0 ? plats[b.ground] : null;
    const ice = g?.kind === "ice";
    let bx = 0, bz = 0;
    if (g?.kind === "conveyor") { bx = DIRS[g.dir][0] * BELT; bz = DIRS[g.dir][1] * BELT; }
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const tx = mx * speed, tz = mz * speed;
    if (b.stun > 0) { b.stun -= dt; }
    else if (b.ground >= 0) {
      const has = ml > 0.05;
      const acc = ice ? (has ? ACC_ICE : DEC_ICE) : has ? ACC_G : DEC_G;
      // velocity relative to the belt approaches what the stick asks
      let rx = b.vx - bx, rz = b.vz - bz;
      const ex = tx - rx, ez = tz - rz, el = Math.hypot(ex, ez), st = acc * dt;
      if (el <= st) { rx = tx; rz = tz; } else { rx += (ex / el) * st; rz += (ez / el) * st; }
      b.vx = rx + bx; b.vz = rz + bz;
    } else {
      const has = ml > 0.05;
      const ex = tx - b.vx, ez = tz - b.vz, el = Math.hypot(ex, ez);
      const st = (has ? ACC_A : 3) * dt;
      if (has || el > 0) { if (el <= st) { b.vx = tx; b.vz = tz; } else { b.vx += (ex / el) * st; b.vz += (ez / el) * st; } }
    }
    // jumping (buffered a moment; coyote time after walking off an edge)
    if (jump) b.buf = BUFFER;
    if (b.buf > 0) b.buf -= dt;
    if (b.ground < 0 && b.coyote > 0) b.coyote -= dt;
    if (b.buf > 0 && (b.ground >= 0 || b.coyote > 0) && b.stun <= 0) {
      b.vy = JUMP_V; b.buf = 0; b.coyote = 0;
      // a push in the stick's direction so a standing jump still carries
      if (ml > 0.2) {
        const along = (b.vx * mx + b.vz * mz) / Math.max(0.01, Math.min(1, ml));
        const want = speed * 0.72 * Math.min(1, ml);
        if (along < want) { b.vx += (mx / Math.max(1, ml)) * (want - along); b.vz += (mz / Math.max(1, ml)) * (want - along); }
      }
      if (g?.mv) { b.vx += g.dx / dt; b.vz += g.dz / dt; b.vy += Math.max(0, g.dy / dt); }
      b.ground = -1;
      this.events.push({ t: "jump", who: isPlayer ? 0 : 1 });
    }
    // gravity
    b.vy -= (b.vy > 0 ? G_UP : G_DOWN) * dt;
    if (b.vy < -MAX_FALL) b.vy = -MAX_FALL;
    if (Math.abs(b.vx) + Math.abs(b.vz) > 0.3) {
      const want = Math.atan2(-b.vx, -b.vz);
      let d = want - b.yaw; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      b.yaw += d * Math.min(1, dt * 14);
    }
    const wasGround = b.ground;
    const prevY = b.y;
    const near = this.gather(b.x, b.z);
    // X
    b.x += b.vx * dt;
    this.solveH(b, near, 0);
    b.z += b.vz * dt;
    this.solveH(b, near, 2);
    // Y
    b.y += b.vy * dt;
    let landed = -1;
    for (const id of near) {
      const p = plats[id];
      if (!p.solid) continue;
      const px0 = p.x0 - 0.5 + p.ox, px1 = p.x1 + 0.5 + p.ox, pz0 = p.z0 - 0.5 + p.oz, pz1 = p.z1 + 0.5 + p.oz;
      if (b.x + b.r <= px0 || b.x - b.r >= px1 || b.z + b.r <= pz0 || b.z - b.r >= pz1) continue;
      const top = p.y + p.oy, bot = top - p.th;
      if (b.vy <= 0 && b.y < top && prevY >= top - 0.06 - Math.max(0, p.dy) - Math.max(0, -b.vy * dt * 0.0)) {
        b.y = top; landed = id; b.vy = 0;
      } else if (b.vy > 0 && b.y + b.h > bot && prevY + b.h <= bot + 0.05) {
        b.y = bot - b.h; b.vy = 0;
      }
    }
    if (landed >= 0) {
      b.ground = landed; b.lastPlat = landed; b.coyote = COYOTE;
      const p = plats[landed];
      if (wasGround < 0) {
        if (p.kind === "bounce") {
          b.vy = BOUNCE_V; b.ground = -1; b.coyote = 0;
          if (isPlayer) this.events.push({ t: "bounce" });
        } else if (isPlayer) this.events.push({ t: "land", hard: prevY - b.y > 0 || b.vy < -12, kind: p.kind });
      }
      if (p.kind === "crumble" && p.crumbT < 0 && p.solid) { p.crumbT = 0.95 - 0.35 * Math.min(1, this.def.d); this.events.push({ t: "crumble", plat: p.id }); }
    } else if (b.ground >= 0) {
      // still standing? (a platform top right at our feet)
      const p = plats[b.ground];
      const top = p.y + p.oy;
      const on = p.solid && b.vy <= 0.01 && Math.abs(b.y - top) < 0.08 && b.x + b.r > p.x0 - 0.5 + p.ox && b.x - b.r < p.x1 + 0.5 + p.ox && b.z + b.r > p.z0 - 0.5 + p.oz && b.z - b.r < p.z1 + 0.5 + p.oz;
      if (on) { b.y = top; b.vy = 0; }
      else {
        // walked onto a neighbouring platform at the same height?
        const u = this.platUnder(b.x, b.z, b.y + 0.02, 0.1);
        if (u >= 0 && b.vy <= 0.01) { b.ground = u; b.lastPlat = u; b.y = plats[u].y + plats[u].oy; b.vy = 0; }
        else { b.ground = -1; b.coyote = COYOTE; }
      }
    }
  }
  private solveH(b: Body, near: number[], ax: 0 | 2) {
    const plats = this.c.plats;
    for (const id of near) {
      const p = plats[id];
      if (!p.solid) continue;
      const top = p.y + p.oy, bot = top - p.th;
      if (b.y >= top - 0.02 || b.y + b.h <= bot + 0.02) continue;
      const px0 = p.x0 - 0.5 + p.ox, px1 = p.x1 + 0.5 + p.ox, pz0 = p.z0 - 0.5 + p.oz, pz1 = p.z1 + 0.5 + p.oz;
      if (b.x + b.r <= px0 || b.x - b.r >= px1 || b.z + b.r <= pz0 || b.z - b.r >= pz1) continue;
      // a tiny lip (lava tiles, a lift a hair above): step up onto it
      if (top - b.y <= 0.26 && b.vy <= 1) { b.y = top; b.vy = 0; b.ground = id; b.lastPlat = id; continue; }
      if (ax === 0) {
        const cx = (px0 + px1) / 2;
        if (b.x < cx) b.x = px0 - b.r - 1e-4; else b.x = px1 + b.r + 1e-4;
        b.vx = 0;
      } else {
        const cz = (pz0 + pz1) / 2;
        if (b.z < cz) b.z = pz0 - b.r - 1e-4; else b.z = pz1 + b.r + 1e-4;
        b.vz = 0;
      }
    }
  }

  // ---------------------------------------------------------------- the world ticking
  private platforms(dt: number) {
    const t = this.t;
    for (const p of this.c.plats) {
      if (p.mv) {
        const o = p.mv.amp * Math.sin((t / p.mv.period) * Math.PI * 2 + p.mv.phase);
        const nx = p.mv.ax === 0 ? o : 0, ny = p.mv.ax === 1 ? o : 0, nz = p.mv.ax === 2 ? o : 0;
        p.dx = nx - p.ox; p.dy = ny - p.oy; p.dz = nz - p.oz;
        p.ox = nx; p.oy = ny; p.oz = nz;
      }
      if (p.blink) p.solid = blinkOn(p.blink, t);
      if (p.crumbT >= 0) {
        p.crumbT -= dt;
        if (p.crumbT < 0) { p.solid = false; p.downT = CRUMBLE_BACK; p.crumbT = -1; }
      } else if (!p.solid && p.kind === "crumble") {
        p.downT -= dt;
        if (p.downT <= 0) p.solid = true;
      }
    }
  }

  step(dt = STEP) {
    if (this.over) return;
    this.dt = dt;
    this.t += dt;
    this.platforms(dt);
    const p = this.p;
    if (this.inv > 0) this.inv -= dt;
    if (this.bonkCd > 0) this.bonkCd -= dt;
    if (this.bonkT > 0) this.bonkT -= dt;
    // ---- the player
    if (this.dead > 0) {
      this.dead -= dt;
      if (this.dead <= 0) this.doRespawn();
    } else {
      let mx = this.inp.mx, mz = this.inp.mz, jump = this.inp.jump, bonk = this.inp.bonk, build = this.inp.build;
      if (this.auto) { const o = this.autopilot(); mx = o.mx; mz = o.mz; jump = o.jump; bonk = o.bonk; build = o.build; }
      this.inp.jump = false; this.inp.bonk = false;
      this.move(p, mx, mz, jump, RUN, dt, true);
      if (bonk) this.doBonk();
      if (build) this.doBuild(mx, mz);
      this.hazards(dt);
      this.pickups();
      this.goals();
    }
    // ---- everyone else
    if (this.def.type === "race") this.raceStep(dt);
    if (this.def.type === "night") this.nightStep(dt);
    if (this.def.type === "bridge") {
      this.bridgeStep(dt);
      for (const cb of this.crateBack) { cb.t -= dt; if (cb.t <= 0) cb.it.taken = false; }
      this.crateBack = this.crateBack.filter((cb) => cb.t > 0);
    }
    if (this.def.type === "guard") this.guardStep(dt);
    if (this.def.type === "boss") this.bossStep(dt);
    if (this.def.type === "tower" && this.c.lava) this.lavaStep(dt);
  }

  // ---------------------------------------------------------------- hazards
  private hazards(dt: number) {
    const p = this.p, c = this.c;
    if (p.y < c.killY) { this.die("fall", "You fell into the void"); return; }
    // lava tiles: standing with your middle over one
    if (p.ground >= 0 && c.plats[p.ground].kind === "lava") { this.die("lava", "Burnt by lava"); return; }
    if (p.ground < 0 && p.vy <= 0) {
      const u = this.platUnder(p.x, p.z, p.y + 0.02, 0.05);
      if (u >= 0 && c.plats[u].kind === "lava") { this.die("lava", "Burnt by lava"); return; }
    }
    if (this.lavaY > -1e8 && p.y < this.lavaY + 0.05) { this.die("lava", "The lava caught you"); return; }
    // spinner bars
    if (this.spinHitT > 0) this.spinHitT -= dt;
    for (const s of c.spinners) {
      if (p.y > s.y + 0.72 || p.y + p.h < s.y + 0.12) continue;
      const dx = p.x - s.cx, dz = p.z - s.cz, dl = Math.hypot(dx, dz);
      if (dl > s.len + 0.5) continue;
      for (let k = 0; k < s.arms; k++) {
        const a = s.phase + s.speed * this.t + (k * Math.PI) / 2;
        const ux = Math.cos(a), uz = Math.sin(a);
        // distance from the bar's line (the bar runs through the hub both ways)
        const along = dx * ux + dz * uz, perp = -dx * uz + dz * ux;
        if (Math.abs(along) <= s.len + 0.15 && Math.abs(perp) < 0.2 + p.r && this.spinHitT <= 0) {
          // flung the way the bar is turning
          const dir = Math.sign(s.speed) * Math.sign(along || 1);
          const nx = -uz * dir, nz = ux * dir;
          p.vx = nx * 4.6; p.vz = nz * 4.6; p.vy = 5; p.ground = -1; p.stun = 0.2;
          this.spinHitT = 0.5;
          this.events.push({ t: "spin" });
        }
      }
    }
  }
  /** fell off or burnt: a heart, then back to the last flag */
  die(kind: "fall" | "lava", why: string) {
    if (this.dead > 0) return;
    this.falls++;
    this.events.push({ t: kind === "fall" ? "fall" : "lava" });
    if (!this.immortal) {
      this.hearts--;
      if (this.hearts <= 0) { this.over = "fail"; this.failWhy = why; return; }
    }
    this.dead = kind === "fall" ? 1.0 : 0.8;
    this.deadWhy = why;
  }
  hurt(why: string, fx: number, fz: number) {
    if (this.inv > 0 || this.dead > 0) return;
    this.hurts++;
    const p = this.p;
    p.vx = fx * 3.2; p.vz = fz * 3.2; p.vy = 5; p.ground = -1; p.stun = 0.12;
    this.inv = 1.6;
    this.events.push({ t: "hurt", why });
    if (!this.immortal) {
      this.hearts--;
      if (this.hearts <= 0) { this.over = "fail"; this.failWhy = why; }
    }
  }
  private doRespawn() {
    // a star left behind (past a drop you can't climb back up): come back at the flag before it, so it's never out of reach
    if (this.def.type === "stars") {
      let m = 1e9;
      for (const it of this.c.items) if (it.kind === "star" && !it.taken) m = Math.min(m, this.order.get(it) ?? 1e9);
      const here = this.c.path.indexOf(this.respawn.plat);
      if (m < 1e9 && here > m) {
        let best = this.c.startPlat, bk = 0;
        for (const id of this.c.checks) { const k = this.c.path.indexOf(id); if (k >= 0 && k <= m && k > bk) { bk = k; best = id; } }
        const g = this.c.plats[best];
        this.respawn = best === this.c.startPlat ? { x: this.c.start.x, y: this.c.start.y, z: this.c.start.z, plat: best } : { x: (g.x0 + g.x1) / 2, y: g.y, z: (g.z0 + g.z1) / 2, plat: best };
        this.checkIdx = bk;
        this.events.push({ t: "starBack" });
      }
    }
    const p = this.p, r = this.respawn;
    p.x = r.x; p.y = r.y + 0.02; p.z = r.z; p.vx = p.vy = p.vz = 0; p.ground = -1; p.stun = 0;
    this.inv = 1.4;
    // the plat we come back to must be there (a crumbled block comes back)
    const rp = this.c.plats[r.plat];
    if (rp && !rp.solid && rp.kind === "crumble") { rp.solid = true; rp.crumbT = -1; }
    if (this.lavaY > -1e8) this.lavaY = Math.min(this.lavaY, r.y - 5);
    this.nav.restartAt(r.plat);
    this.events.push({ t: "respawn" });
  }

  // ---------------------------------------------------------------- pickups, flags and goals
  private pickups() {
    const p = this.p, cy = p.y + p.h * 0.5;
    for (const it of this.c.items) {
      if (it.taken) continue;
      const dx = it.x - p.x, dy = it.y - cy, dz = it.z - p.z;
      const rad = it.kind === "crate" ? 1.0 : it.kind === "coin" ? 0.85 : 0.95;
      if (dx * dx + dy * dy + dz * dz > rad * rad) continue;
      this.take(it);
    }
    // a flag: touch its platform
    if (p.ground >= 0) {
      const g = this.c.plats[p.ground];
      if (g.kind === "check" && this.respawn.plat !== g.id) {
        const k = this.c.path.indexOf(g.id);
        if (k >= this.checkIdx) {
          this.checkIdx = k;
          this.respawn = { x: (g.x0 + g.x1) / 2, y: g.y, z: (g.z0 + g.z1) / 2, plat: g.id };
          this.events.push({ t: "check", plat: g.id });
          if (this.lavaY > -1e8) this.lavaY = Math.min(this.lavaY, g.y - 6);
        }
      }
      // the islands of a night or bridge stage are safe places to come back to
      if ((this.def.type === "bridge") && this.c.islands.includes(g.id) && g.id !== this.respawn.plat && g.kind !== "bridge") {
        const k = this.c.islands.indexOf(g.id), cur = this.c.islands.indexOf(this.respawn.plat);
        if (k > cur && k < this.c.islands.length - 1) this.respawn = { x: (g.x0 + g.x1) / 2, y: g.y, z: (g.z0 + g.z1) / 2, plat: g.id };
      }
    }
  }
  private take(it: Item) {
    it.taken = true;
    switch (it.kind) {
      case "coin": this.coins++; this.events.push({ t: "coin", x: it.x, y: it.y, z: it.z }); break;
      case "star": this.stars++; this.coins += 5; this.events.push({ t: "star", left: this.starsNeed - this.stars }); if (this.stars >= this.starsNeed) { this.portalOpen = true; this.events.push({ t: "portal" }); } break;
      case "heart": if (this.hearts < this.maxHearts) this.hearts++; else this.coins += 10; this.events.push({ t: "heart" }); break;
      case "lantern": this.lanterns++; this.coins += 3; this.events.push({ t: "lantern", left: this.lanternsNeed - this.lanterns }); if (this.lanterns >= this.lanternsNeed) { this.portalOpen = true; this.events.push({ t: "portal" }); } break;
      case "crate": this.blocks += it.n; this.events.push({ t: "crate", n: it.n }); this.crateBack.push({ it, t: 7 }); break;
    }
  }
  /** crates fill up again a while after you empty them (so you can never run out for good) */
  crateBack: { it: Item; t: number }[] = [];
  private needMsgT = 0;
  private goals() {
    const p = this.p, d = this.def;
    if (this.needMsgT > 0) this.needMsgT -= this.dt;
    if (p.ground !== this.c.goalPlat) return;
    if (d.type === "run" || d.type === "tower") return this.win();
    if (d.type === "stars") { if (this.stars >= this.starsNeed) this.win(); else if (this.needMsgT <= 0) { this.needMsgT = 3; this.events.push({ t: "needStars", left: this.starsNeed - this.stars }); } return; }
    if (d.type === "race") {
      const place = 1 + this.finishOrder.length;
      this.events.push({ t: "finish", who: 0, place });
      if (place <= d.place) this.win();
      else { this.over = "fail"; this.failWhy = `Finished ${ordinal(place)} — you needed top ${d.place}`; }
      return;
    }
    if (d.type === "night" && this.portalOpen) this.win();
  }
  win() { if (this.over) return; this.over = "win"; this.events.push({ t: "goal" }); }

  // ---------------------------------------------------------------- bonk and build
  private doBonk() {
    if (this.bonkCd > 0) return;
    this.bonkCd = 0.42; this.bonkT = 0.2;
    const p = this.p;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    // a little lunge
    if (p.ground >= 0 && p.stun <= 0) { p.vx += fx * 3; p.vz += fz * 3; }
    const hx = p.x + fx * 0.75, hz = p.z + fz * 0.75, hy = p.y + 0.4;
    let hit = false;
    const inRange = (b: Body, rad: number) => Math.hypot(b.x - hx, b.z - hz) < rad && Math.abs(b.y + b.h * 0.5 - hy) < 1.2;
    for (const g of this.glooms) if (g.alive && g.dying <= 0 && inRange(g.b, 1.05)) { g.dying = 0.6; g.b.vx = fx * 9; g.b.vz = fz * 9; g.b.vy = 6; this.coins += 2; hit = true; this.events.push({ t: "ko", x: g.b.x, y: g.b.y, z: g.b.z, kind: "gloom" }); }
    for (const g of this.guards) if (g.ko <= 0 && inRange(g.b, 1.1)) { g.ko = 5; g.b.vx = fx * 10; g.b.vz = fz * 10; g.b.vy = 7; g.b.stun = 5; g.state = "idle"; this.coins += 3; hit = true; this.events.push({ t: "ko", x: g.b.x, y: g.b.y, z: g.b.z, kind: "guard" }); }
    for (const r of this.raiders) if (r.alive && r.ko <= 0 && inRange(r.b, 1.15)) {
      hit = true;
      r.hp--;
      if (r.hp <= 0) { r.ko = 1.2; r.b.vx = fx * 10; r.b.vz = fz * 10; r.b.vy = 7; r.b.stun = 9; this.coins += r.brute ? 4 : 2; this.events.push({ t: "ko", x: r.b.x, y: r.b.y, z: r.b.z, kind: r.brute ? "brute" : "raider" }); }
      else { r.b.vx = fx * 5; r.b.vz = fz * 5; r.b.vy = 3; r.b.stun = 0.7; r.stunT = 0.7; }
    }
    const bc = this.c.beacon;
    if (bc && this.beaconHp > 0 && Math.hypot(bc.x - hx, bc.z - hz) < 1.4 && Math.abs(bc.y + 1 - hy) < 1.6) {
      this.beaconHp--; hit = true;
      this.events.push({ t: "beacon", hp: this.beaconHp });
      if (this.beaconHp <= 0) this.win();
    }
    // crates open with a bonk too
    for (const it of this.c.items) if (!it.taken && it.kind === "crate" && Math.hypot(it.x - hx, it.z - hz) < 1.2) { this.take(it); hit = true; }
    this.events.push({ t: "bonk", hit });
  }
  private buildCd = 0;
  private doBuild(mx: number, mz: number) {
    if (this.buildCd > 0) { this.buildCd -= this.dt; return; }
    const p = this.p;
    if (p.ground < 0 && p.vy > 0) return;
    // the way we're heading, snapped to a block axis
    let fx = mx, fz = mz;
    if (Math.hypot(fx, fz) < 0.2) { fx = -Math.sin(p.yaw); fz = -Math.cos(p.yaw); }
    const ax = Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx), 0] : [0, Math.sign(fz)];
    const top = p.ground >= 0 ? this.c.plats[p.ground].y + this.c.plats[p.ground].oy : Math.round(p.y);
    const cx = Math.round(p.x + ax[0] * 0.8), cz = Math.round(p.z + ax[1] * 0.8);
    // under our feet first (a step off an edge), then ahead — unless something's already there (or just below or above)
    for (const [x, z, below] of [[Math.round(p.x), Math.round(p.z), 1.6], [cx, cz, 1.6]]) {
      if (this.occupied(x, z, top, below)) continue;
      if (this.blocks <= 0) { this.events.push({ t: "noBlocks" }); this.buildCd = 0.8; return; }
      const nb: Plat = {
        id: this.c.plats.length, x0: x, x1: x, z0: z, z1: z, y: top, th: 1, kind: "bridge", mv: null, dir: 0, blink: null, deco: false, roots: 0,
        ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, solid: true, crumbT: -1, downT: 0,
      };
      this.c.plats.push(nb); this.index(nb);
      this.blocks--; this.buildCd = 0.07;
      this.events.push({ t: "build" });
      return;
    }
  }

  // ---------------------------------------------------------------- race
  private raceStep(dt: number) {
    for (const r of this.racers) {
      if (r.done) continue;
      r.time += dt;
      if (r.dead > 0) { r.dead -= dt; if (r.dead <= 0) { const cp = this.c.plats[r.check]; r.b.x = (cp.x0 + cp.x1) / 2; r.b.y = cp.y + 0.02; r.b.z = (cp.z0 + cp.z1) / 2; r.b.vx = r.b.vy = r.b.vz = 0; r.b.ground = -1; r.nav.restartAt(r.check); } continue; }
      const o = r.nav.step(this, r.b, r.out);
      // slower than you on the ground (their pace), as quick as you in the air (so every jump is theirs too)
      const k = r.b.ground >= 0 && !o.jump ? r.pace : 1;
      this.move(r.b, o.mx * k, o.mz * k, o.jump, RUN, dt, false);
      if (r.b.ground >= 0) {
        const g = this.c.plats[r.b.ground];
        if (g.kind === "check" || g.kind === "start") r.check = g.id;
        if (g.id === this.c.goalPlat) { r.done = true; this.finishOrder.push(r.id); r.place = this.finishOrder.length; this.events.push({ t: "finish", who: r.id, place: r.place }); }
        if (g.kind === "lava") r.dead = 0.8;
      }
      if (r.b.y < this.c.killY) r.dead = 1.0;
      // stuck far too long on one hop: put it back on its last flag
      if (r.nav.hopT > 12) { r.nav.hopT = 0; r.dead = 0.5; }
    }
  }
  /** your place right now (1 = leading) */
  racePlace(): number {
    const my = this.progressOf(this.p);
    let ahead = this.finishOrder.length;
    for (const r of this.racers) if (!r.done && this.progressOf(r.b) > my) ahead++;
    return ahead + 1;
  }
  private progressOf(b: Body): number {
    const plat = b.ground >= 0 ? b.ground : b.lastPlat;
    const k = this.c.path.indexOf(plat);
    return k < 0 ? 0 : k;
  }

  // ---------------------------------------------------------------- night: Glooms hop after you
  private nightStep(dt: number) {
    const d = this.def;
    this.gloomT -= dt;
    const alive = this.glooms.filter((g) => g.alive).length;
    if (this.gloomT <= 0 && alive < d.gloomMax && this.c.spawns.length) {
      this.gloomT = d.gloomEvery * (1 + 0.4 * this.assist);
      const sp = this.c.spawns[this.rr.int(0, this.c.spawns.length - 1)];
      if (Math.hypot(sp.x - this.p.x, sp.z - this.p.z) > 4) {
        const b = this.body(sp.x + this.rr.range(-0.6, 0.6), sp.y + 0.4, sp.z + this.rr.range(-0.6, 0.6), 0.32, 0.62);
        this.glooms.push({ b, alive: true, hopT: 1, nav: new Nav(hash(d.seed, this.glooms.length, 0x91), 3.6 + 1.2 * Math.min(1, d.d), 0.8), out: { mx: 0, mz: 0, jump: false }, dying: 0, replan: 0 });
        this.events.push({ t: "gloom", x: sp.x, z: sp.z });
      }
    }
    const p = this.p;
    for (const g of this.glooms) {
      if (!g.alive) continue;
      if (g.dying > 0) { g.dying -= dt; this.move(g.b, 0, 0, false, 0, dt, false); if (g.dying <= 0) g.alive = false; continue; }
      g.replan -= dt;
      const pg = p.ground >= 0 ? p.ground : p.lastPlat;
      // same platform: hop straight at you; else find the way over
      let mx = 0, mz = 0, jump = false;
      if (g.b.ground === pg || g.b.ground < 0 && g.b.lastPlat === pg) {
        const dx = p.x - g.b.x, dz = p.z - g.b.z, dl = Math.hypot(dx, dz) || 1;
        mx = dx / dl; mz = dz / dl;
        g.hopT -= dt;
        if (g.hopT <= 0 && g.b.ground >= 0) { jump = true; g.hopT = 0.55 + this.rr.next() * 0.4; }
      } else {
        if (g.replan <= 0 && g.b.ground >= 0) { g.replan = 1.2; const path = this.route(g.b.ground, pg, g.nav.speed); if (path) g.nav.setPlan(path, 0); }
        const o = g.nav.step(this, g.b, g.out);
        mx = o.mx; mz = o.mz; jump = o.jump;
      }
      this.move(g.b, mx, mz, jump, g.nav.speed, dt, false);
      if (g.b.y < this.c.killY) { g.alive = false; continue; }
      // touching you
      if (this.dead <= 0 && Math.hypot(g.b.x - p.x, g.b.z - p.z) < 0.62 && Math.abs(g.b.y - p.y) < 0.75) {
        const dx = p.x - g.b.x, dz = p.z - g.b.z, dl = Math.hypot(dx, dz) || 1;
        this.hurt("A Gloom got you", dx / dl, dz / dl);
        g.b.vx = -dx / dl * 4; g.b.vz = -dz / dl * 4; g.b.vy = 4; g.b.stun = 0.5; g.b.ground = -1;
      }
    }
    if (this.glooms.length > 40) this.glooms = this.glooms.filter((g) => g.alive);
  }

  // ---------------------------------------------------------------- bridge: rival guards round their beacon
  private bridgeStep(dt: number) {
    const p = this.p, bc = this.c.beacon;
    for (const g of this.guards) {
      if (g.ko > 0) {
        g.ko -= dt;
        this.move(g.b, 0, 0, false, 0, dt, false);
        if (g.ko <= 0 || g.b.y < this.c.killY - 20) {
          if (g.ko <= 0) { g.b.x = g.home.x; g.b.y = g.home.y + 0.02; g.b.z = g.home.z; g.b.vx = g.b.vy = g.b.vz = 0; g.b.stun = 0; g.ko = 0; }
          else g.b.vy = 0;
        }
        continue;
      }
      if (g.cd > 0) g.cd -= dt;
      const dx = p.x - g.b.x, dz = p.z - g.b.z, dist = Math.hypot(dx, dz);
      const near = bc ? Math.hypot(p.x - bc.x, p.z - bc.z) : 99;
      let mx = 0, mz = 0;
      if (g.state === "wind") {
        g.wind -= dt;
        if (g.wind <= 0) {
          g.state = "chase"; g.cd = 1.5 - 0.5 * Math.min(1, this.def.d);
          if (dist < 1.6 && this.dead <= 0 && this.inv <= 0) {
            p.vx = (dx / (dist || 1)) * 7; p.vz = (dz / (dist || 1)) * 7; p.vy = 4.5; p.ground = -1; p.stun = 0.4;
            this.events.push({ t: "rivalBonk" });
          }
        }
      } else if (near < 13 && this.dead <= 0) {
        g.state = "chase";
        if (dist < 1.35 && g.cd <= 0) { g.state = "wind"; g.wind = 0.45; }
        else if (dist > 1.0) {
          mx = dx / dist; mz = dz / dist;
          // don't walk off into the void
          const u = this.platUnder(g.b.x + mx * 0.7, g.b.z + mz * 0.7, g.b.y + 0.05, 1.2);
          if (u < 0) { mx = 0; mz = 0; }
        }
      } else {
        g.state = "idle";
        const hx = g.home.x - g.b.x, hz = g.home.z - g.b.z, hl = Math.hypot(hx, hz);
        if (hl > 0.4) { mx = hx / hl * 0.5; mz = hz / hl * 0.5; }
      }
      this.move(g.b, mx, mz, false, 3.6 + 1.2 * Math.min(1, this.def.d), dt, false);
      if (g.b.y < this.c.killY) { g.ko = 4; }
    }
  }

  // ---------------------------------------------------------------- guard: raiders march on your core
  private guardStep(dt: number) {
    const d = this.def, core = this.c.core!;
    if (this.waveLeft <= 0 && this.waveQ.length === 0 && this.raiders.every((r) => !r.alive)) {
      if (this.wave >= d.waves) { this.win(); return; }
      this.waveT -= dt;
      if (this.waveT <= 0) {
        this.wave++;
        const n = d.raiders + this.wave - 1, br = this.wave >= 2 ? Math.min(d.brutes, this.wave - 1) : 0;
        this.waveQ = [];
        for (let i = 0; i < n + br; i++) this.waveQ.push({ lane: this.rr.int(0, core.lanes.length - 1), brute: i >= n });
        this.rr.shuffle(this.waveQ);
        this.waveLeft = this.waveQ.length;
        this.spawnT = 0.6;
        this.events.push({ t: "wave", n: this.wave });
      }
    }
    if (this.waveQ.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const q = this.waveQ.shift()!;
        const s = core.lanes[q.lane][0];
        const b = this.body(s.x + this.rr.range(-0.5, 0.5), 0.02, s.z + this.rr.range(-0.5, 0.5), q.brute ? 0.42 : 0.32, q.brute ? 1.1 : 0.8);
        this.raiders.push({ b, lane: q.lane, wp: 1, brute: q.brute, hp: q.brute ? 2 : 1, hitT: 0.6, ko: 0, alive: true, stunT: 0 });
        this.spawnT = (1.7 - 0.7 * Math.min(1, d.d)) * (1 + 0.35 * this.assist);
      }
    }
    const p = this.p;
    for (const r of this.raiders) {
      if (!r.alive) continue;
      if (r.ko > 0) { r.ko -= dt; this.move(r.b, 0, 0, false, 0, dt, false); if (r.ko <= 0) { r.alive = false; this.waveLeft--; if (this.waveLeft <= 0) this.events.push({ t: "waveClear", n: this.wave }); this.waveT = 2.6; } continue; }
      if (r.stunT > 0) r.stunT -= dt;
      const lane = core.lanes[r.lane];
      const wp = lane[Math.min(r.wp, lane.length - 1)];
      const dx = wp.x - r.b.x, dz = wp.z - r.b.z, dl = Math.hypot(dx, dz);
      let mx = 0, mz = 0;
      const atCore = Math.hypot(r.b.x - core.x, r.b.z - core.z) < 1.9;
      if (atCore) {
        r.hitT -= dt;
        if (r.hitT <= 0) { r.hitT = r.brute ? 0.8 : 1.0; this.coreHp -= r.brute ? 2 : 1; this.events.push({ t: "core", hp: Math.max(0, this.coreHp) }); }
      } else if (dl < 0.35 && r.wp < lane.length - 1) r.wp++;
      else if (dl > 0.01) { mx = dx / dl; mz = dz / dl; }
      const sp = (r.brute ? 1.6 : 2.3 + 0.8 * Math.min(1, d.d)) * (1 - 0.15 * this.assist);
      this.move(r.b, r.stunT > 0 ? 0 : mx, r.stunT > 0 ? 0 : mz, false, sp, dt, false);
      if (r.b.y < this.c.killY) { r.alive = false; this.waveLeft--; if (this.waveLeft <= 0) { this.events.push({ t: "waveClear", n: this.wave }); this.waveT = 2.6; } continue; }
      // shoulder the player aside if in the way
      const px = p.x - r.b.x, pz = p.z - r.b.z, pl = Math.hypot(px, pz);
      if (pl < r.b.r + p.r && Math.abs(p.y - r.b.y) < 0.8 && pl > 0.01) { p.x += (px / pl) * 0.02; p.z += (pz / pl) * 0.02; }
    }
    if (this.coreHp <= 0) {
      this.events.push({ t: "coreLost" });
      this.coreHp = Math.round(this.coreMax * 0.6);
      // the blast throws every raider back
      for (const r of this.raiders) if (r.alive && r.ko <= 0) { const dx = r.b.x - core.x, dz = r.b.z - core.z, dl = Math.hypot(dx, dz) || 1; r.b.vx = (dx / dl) * 9; r.b.vz = (dz / dl) * 9; r.b.vy = 6; r.b.stun = 1; r.stunT = 1; }
      if (!this.immortal) { this.hearts--; this.hurts++; if (this.hearts <= 0) { this.over = "fail"; this.failWhy = "The raiders broke your core"; } }
    }
    if (this.raiders.length > 60) this.raiders = this.raiders.filter((r) => r.alive);
  }

  // ---------------------------------------------------------------- the Golem
  private bossStep(dt: number) {
    const G = this.golem!, c = this.c, B = c.boss!, d = this.def, p = this.p;
    G.anim += dt;
    // face the player
    const want = Math.atan2(-(p.x - B.cx), -(p.z - B.cz));
    let dy = want - G.yaw; dy = ((dy + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    G.yaw += dy * Math.min(1, dt * 2.5);
    // switches: stand on one
    if (G.state !== "dead" && p.ground >= 0) {
      const k = B.switches.findIndex((s) => s.plat === p.ground);
      if (k >= 0 && this.switches[k] && k === this.lit) {
        this.switches[k] = false; this.lit = -1;
        G.hp--; G.state = G.hp <= 0 ? "dead" : "hurt"; G.t = 0;
        this.waves.length = 0;
        this.events.push({ t: "switch", left: G.hp });
        if (G.hp <= 0) this.events.push({ t: "bossDown" });
      }
    }
    G.t += dt;
    if (G.state === "dead") { if (G.t > 2.4) this.win(); }
    else if (G.state === "hurt") { if (G.t > 1.8) { G.state = "idle"; G.t = 0; G.next = 1.6; this.lightNext(); } }
    else if (G.state === "idle") {
      G.next -= dt;
      if (G.next <= 0) {
        const r = this.rr.next();
        G.kind = r < 0.5 ? "slam" : r < 0.82 || d.d < 0.45 ? "toss" : "double";
        G.state = "windup"; G.t = 0;
        this.events.push({ t: "windup", k: G.kind === "toss" ? "toss" : "slam" });
      }
    } else if (G.state === "windup") {
      const wind = G.kind === "toss" ? 0.75 : 1.05;
      if (G.t >= wind) {
        const frac = 1 - (G.hp - 1) / Math.max(1, G.max);
        const sp = d.waveSpeed * (1 + 0.15 * frac);
        if (G.kind === "toss") {
          const lead = 0.55;
          const tx = p.x + p.vx * lead, tz = p.z + p.vz * lead;
          const ty = this.platUnder(tx, tz, p.y + 2, 30) >= 0 ? c.plats[this.platUnder(tx, tz, p.y + 2, 30)].y : B.floorY;
          this.boulders.push({ x0: B.cx, z0: B.cz, y0: B.cy + 4, x: B.cx, z: B.cz, y: B.cy + 4, tx, tz, ty, t: 0, T: 1.35 - 0.25 * Math.min(1, d.d), done: false });
          this.events.push({ t: "toss" });
          // later fights throw two
          if (frac > 0.5 && d.d > 0.5) this.boulders.push({ x0: B.cx, z0: B.cz, y0: B.cy + 4, x: B.cx, z: B.cz, y: B.cy + 4, tx: p.x + this.rr.range(-2.5, 2.5), tz: p.z + this.rr.range(-2.5, 2.5), ty: B.floorY, t: 0, T: 1.6, done: false });
        } else {
          this.waves.push({ r: 2.6, speed: sp, y: B.floorY, hit: false });
          this.events.push({ t: "slam" });
          if (G.kind === "double") { G.kind = "slam"; G.t = wind - 0.75; return; }
        }
        G.state = "idle"; G.next = d.bossEvery * (1 - 0.25 * frac) * (1 + 0.3 * this.assist);
      }
    }
    // shockwaves: rings racing outwards along the floor — jump them
    for (const w of this.waves) {
      w.r += w.speed * dt;
      if (w.hit || this.dead > 0) continue;
      const dist = Math.hypot(p.x - B.cx, p.z - B.cz);
      if (Math.abs(dist - w.r) < 0.32 + p.r && p.y < w.y + 0.5 && p.y > w.y - 0.5) {
        w.hit = true;
        const dx = (p.x - B.cx) / (dist || 1), dz = (p.z - B.cz) / (dist || 1);
        this.hurt("The shockwave hit you", dx * 0.5, dz * 0.5);
      }
    }
    this.waves = this.waves.filter((w) => w.r < 14);
    // boulders: an arc, then a crash where the red ring was
    for (const b of this.boulders) {
      if (b.done) continue;
      b.t += dt;
      const k = Math.min(1, b.t / b.T);
      b.x = b.x0 + (b.tx - b.x0) * k; b.z = b.z0 + (b.tz - b.z0) * k;
      b.y = b.y0 + (b.ty - b.y0) * k + Math.sin(k * Math.PI) * 5;
      if (k >= 1) {
        b.done = true;
        this.events.push({ t: "boulder", x: b.tx, z: b.tz });
        if (this.dead <= 0 && Math.hypot(p.x - b.tx, p.z - b.tz) < 1.35 && Math.abs(p.y - b.ty) < 1.6) {
          const dx = p.x - b.tx, dz = p.z - b.tz, dl = Math.hypot(dx, dz) || 1;
          this.hurt("A boulder hit you", dx / dl, dz / dl);
        }
      }
    }
    if (this.boulders.length > 12) this.boulders = this.boulders.filter((b) => !b.done);
  }

  /** light the next switch: the unpressed one farthest from you (so the fight moves round the arena) */
  lit = -1;
  private lightNext() {
    const B = this.c.boss!;
    let best = -1, bd = -1;
    B.switches.forEach((sw, i) => { if (!this.switches[i]) return; const d = Math.hypot(sw.x - this.p.x, sw.z - this.p.z); if (d > bd) { bd = d; best = i; } });
    this.lit = best;
    if (best >= 0) this.events.push({ t: "switchLit", i: best });
  }

  // ---------------------------------------------------------------- the rising lava of a tower
  private lavaWarnT = 0;
  private lavaStep(dt: number) {
    const L = this.c.lava!;
    // it slows as it nears you (so a careful wait at a blinking block isn't certain doom), less so on harder stages
    const gap = this.p.y - this.lavaY;
    const near = clamp((gap - 0.8) / 2.6, 0.22 + 0.2 * Math.min(1, this.def.d), 1);
    if (this.t > L.delay && this.dead <= 0) this.lavaY += L.speed * near * (1 - 0.25 * this.assist) * dt;
    if (this.lavaWarnT > 0) this.lavaWarnT -= dt;
    if (this.p.y - this.lavaY < 2.2 && this.lavaWarnT <= 0) { this.lavaWarnT = 3; this.events.push({ t: "lavaNear" }); }
  }

  // ---------------------------------------------------------------- the platform graph (for bots that need to find a way)
  /** the easiest route of platforms from a to b for a body with this speed (short hops over long ones), or null */
  route(a: number, b: number, speed = RUN): number[] | null {
    if (a === b) return [a];
    const adj = this.graph(speed);
    const N = this.c.plats.length;
    const dist = new Float64Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    dist[a] = 0;
    for (;;) {
      let x = -1, bd = 1e9;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; x = i; }
      if (x < 0 || x === b) break;
      done[x] = 1;
      for (const [y, w] of adj[x] ?? []) {
        // a crumbled block isn't there to stand on right now
        const q = this.c.plats[y];
        if (q.kind === "crumble" && (!q.solid || q.crumbT >= 0) && y !== b) continue;
        // a hop we gave up on costs a lot (another way is better), but it stays possible
        const wb = w + (this.banned.has(x * 4096 + y) ? 40 : 0);
        if (bd + wb < dist[y]) { dist[y] = bd + wb; prev[y] = x; }
      }
    }
    if (dist[b] >= 1e9) return null;
    const out: number[] = [];
    for (let x = b; x >= 0; x = prev[x]) out.push(x);
    return out.reverse();
  }
  /** hops the autopilot tried and couldn't make (it looks for another way) */
  private banned = new Set<number>();
  private graphs = new Map<number, [number, number][][]>();
  private graph(speed: number): [number, number][][] {
    const had = this.graphs.get(speed);
    if (had) return had;
    const P = this.c.plats.filter((p) => !p.deco && p.kind !== "lava" && p.kind !== "bridge");
    const adj: [number, number][][] = [];
    for (const a of P) {
      adj[a.id] = [];
      for (const b of P) {
        if (a === b) continue;
        const g = rectGap(a, b);
        // a hop you wait for (it moves, blinks or has a bar) starts from standing: count on less run-up
        const timed = !!(b.mv || b.blink || a.mv || this.c.spinners.some((q) => q.plat === b.id));
        if (g >= 6 + (a.mv?.amp ?? 0) + (b.mv?.amp ?? 0) || !jumpable(a, b, speed * (timed ? 0.85 : 0.9), timed ? -0.5 : R - 0.14)) continue;
        // a hop costs more the longer and trickier it is
        const tricky = (b.mv || b.blink ? 1.5 : 0) + (a.mv || a.blink ? 1 : 0) + (b.kind === "crumble" ? 0.5 : 0) + Math.max(0, b.y - a.y) * 0.3;
        adj[a.id].push([b.id, 1 + g * g * 0.35 + tricky]);
      }
    }
    this.graphs.set(speed, adj);
    return adj;
  }

  // ---------------------------------------------------------------- Kubo's autopilot
  private botPlanT = 0;
  private botTargets: number[] = [];
  private buildPhase = 0;
  autopilot(): { mx: number; mz: number; jump: boolean; bonk: boolean; build: boolean } {
    const p = this.p, d = this.def, nav = this.nav;
    const out = { mx: 0, mz: 0, jump: false, bonk: false, build: false };
    nav.skill = this.autoSkill;
    // dodges first: spinner bars, shockwaves, boulders
    if (p.ground >= 0) {
      for (const s of this.c.spinners) {
        if (s.plat !== p.ground) continue;
        const dx = p.x - s.cx, dz = p.z - s.cz, dl = Math.hypot(dx, dz);
        if (dl > Math.hypot(s.len + 0.2, 0.25 + p.r)) continue; // out of the bar's reach
        for (let k = 0; k < s.arms; k++) {
          const a = s.phase + s.speed * this.t + (k * Math.PI) / 2;
          // the bar is a line through the hub: our angle to it, either way round
          const mine = Math.atan2(dz, dx);
          let diff = mine - a; diff = ((diff % Math.PI) + Math.PI) % Math.PI; // 0..π: how far the bar has to turn (forward) to reach us
          const ang = Math.sign(s.speed) > 0 ? diff : (Math.PI - diff) % Math.PI;
          // it touches us a little before its middle line reaches us (the bar and Kubo have width)
          const half = Math.asin(Math.min(1, (0.2 + p.r + 0.12) / Math.max(0.01, dl)));
          const tHit = (ang - half) / Math.abs(s.speed);
          if (dl < 0.5 || tHit < 0.24 || ang > Math.PI - half) nav.hopNow = true;
        }
      }
      if (this.golem && this.c.boss) {
        const B = this.c.boss, dist = Math.hypot(p.x - B.cx, p.z - B.cz);
        for (const w of this.waves) { const gap = dist - w.r; if (gap > 0 && gap / w.speed < 0.2 && gap / w.speed > 0.05) nav.hopNow = true; }
      }
    }
    let dodge = false;
    for (const b of this.boulders) {
      if (b.done) continue;
      const left = b.T - b.t, dx = p.x - b.tx, dz = p.z - b.tz, dl = Math.hypot(dx, dz);
      if (left < 1.0 && dl < 1.9) {
        // step away from the red ring (staying on the floor)
        const ux = dl > 0.05 ? dx / dl : 1, uz = dl > 0.05 ? dz / dl : 0;
        const tx = p.x + ux * 2, tz = p.z + uz * 2;
        if (this.platUnder(tx, tz, p.y + 0.1, 0.5) >= 0) { out.mx = ux; out.mz = uz; dodge = true; }
        else { out.mx = -uz; out.mz = ux; dodge = true; }
      }
    }
    // what to do next, by kind of stage
    this.botPlanT -= this.dt;
    // where we stand (just launched off a bounce pad counts as standing on it)
    const at = p.ground >= 0 ? p.ground : this.c.plats[p.lastPlat]?.kind === "bounce" && p.vy > 4 ? p.lastPlat : -1;
    if (d.type === "stars" || d.type === "night" || d.type === "boss") {
      // stuck on one hop for a long while: find another way
      if (nav.hopT > 7 && at >= 0 && !nav.done) { this.banned.add(at * 4096 + nav.target); nav.hopT = 0; this.botPlanT = 0; }
      if (this.botPlanT <= 0 && at >= 0 || nav.done || nav.lost) {
        this.botPlanT = 1.5; nav.lost = false;
        let goal = -1;
        const keep = this.botItem && !this.botItem.taken ? this.botItem : null;
        this.botItem = null;
        if (d.type === "stars" || d.type === "night") {
          // stick with the item we're already going for (switching back and forth wastes the whole stage)
          this.botItem = keep && at >= 0 && this.route(at, keep.plat) ? keep : this.nearestItem(d.type === "stars" ? "star" : "lantern", at);
          goal = this.botItem ? this.botItem.plat : this.c.goalPlat;
        }
        else if (this.c.boss) {
          if (this.lit >= 0) goal = this.c.boss.switches[this.lit].plat;
          else goal = this.c.plats[this.c.path[0]].id;
        }
        if (goal >= 0 && at >= 0) { const r = this.route(at, goal); if (r) nav.setPlan(r, 0); }
      }
    }
    if (d.type === "night") {
      // bonk the nearest Gloom when it's close
      for (const g of this.glooms) {
        if (!g.alive || g.dying > 0) continue;
        const dx = g.b.x - p.x, dz = g.b.z - p.z, dl = Math.hypot(dx, dz);
        if (dl < 1.6 && Math.abs(g.b.y - p.y) < 1) {
          p.yaw = Math.atan2(-dx, -dz);
          out.bonk = true;
          break;
        }
      }
    }
    if (d.type === "guard") return this.botGuard(out);
    if (d.type === "bridge") return this.botBridge(out);
    const o = nav.step(this, p, this.navOut);
    if (!dodge) { out.mx = o.mx; out.mz = o.mz; }
    // on the item's platform: walk up to it
    const it = this.botItem;
    if (it && !it.taken && p.ground === it.plat && !o.jump) {
      const dx = it.x - p.x, dz = it.z - p.z, dl = Math.hypot(dx, dz);
      if (dl > 0.1) { out.mx = dx / dl; out.mz = dz / dl; }
    }
    out.jump = o.jump;
    // a simple player who's a bit slower to react: hesitate before some jumps
    return out;
  }
  private botItem: Item | null = null;
  private nearestItem(kind: string, at: number): Item | null {
    const p = this.p;
    let best = 1e9, id: Item | null = null;
    for (const it of this.c.items) {
      if (it.taken || it.kind !== kind) continue;
      const r = at >= 0 ? this.route(at, it.plat) : null;
      // stars go in course order (some drops can't be climbed back up); lanterns by distance
      const dd = (kind === "star" ? (this.order.get(it) ?? 0) * 100 : 0) + (r ? r.length * 3 + Math.hypot(it.x - p.x, it.z - p.z) * 0.2 : 1e6);
      if (dd < best) { best = dd; id = it; }
    }
    return id;
  }
  private botGuard(out: { mx: number; mz: number; jump: boolean; bonk: boolean; build: boolean }) {
    const p = this.p, core = this.c.core!;
    // the raider nearest the core
    let tgt: Raider | null = null, best = 1e9;
    for (const r of this.raiders) { if (!r.alive || r.ko > 0 || r.b.y < -1) continue; const dd = Math.hypot(r.b.x - core.x, r.b.z - core.z); if (dd < best) { best = dd; tgt = r; } }
    // which lane a point is on (-1: the core island)
    const laneOf = (x: number, z: number) => {
      if (Math.abs(x) <= 3.4 && Math.abs(z) <= 3.4) return -1;
      return core.lanes.findIndex((l) => { const w = l[1]; return Math.abs(w.x) > 0.5 ? Math.sign(w.x) === Math.sign(x) && Math.abs(z) < 1.5 : Math.sign(w.z) === Math.sign(z) && Math.abs(x) < 1.5; });
    };
    let tx = 0, tz = 0, lane = -1;
    if (tgt) {
      const dx = tgt.b.x - core.x, dz = tgt.b.z - core.z, dl = Math.hypot(dx, dz) || 1;
      tx = tgt.b.x - (dx / dl) * 0.85; tz = tgt.b.z - (dz / dl) * 0.85;
      lane = laneOf(tgt.b.x, tgt.b.z);
      const pd = Math.hypot(tgt.b.x - p.x, tgt.b.z - p.z);
      if (pd < 1.4 && Math.abs(tgt.b.y - p.y) < 1) { p.yaw = Math.atan2(-(tgt.b.x - p.x), -(tgt.b.z - p.z)); out.bonk = true; }
    } else {
      // wait by the lane the next raiders come down (or the middle)
      const q = this.waveQ[0];
      if (q) { const w = core.lanes[q.lane][1]; tx = w.x * 0.6; tz = w.z * 0.6; }
    }
    // the way there: along the lane's middle line, through the core when changing lanes
    const mine = laneOf(p.x, p.z);
    if (mine >= 0 && mine !== lane) {
      // back to the core first, along our bridge
      const w = core.lanes[mine][1];
      tx = w.x * 0.7; tz = w.z * 0.7;
    } else if (lane >= 0) {
      const w = core.lanes[lane][1];
      // stay on the bridge's middle line
      if (Math.abs(w.x) > 0.5) tz = 0; else tx = 0;
      // still on the core: head for the bridge's foot first if not lined up
      if (mine < 0 && (Math.abs(w.x) > 0.5 ? Math.abs(p.z) > 0.25 : Math.abs(p.x) > 0.25)) { tx = w.x * 0.8; tz = w.z * 0.8; }
    }
    const dx = tx - p.x, dz = tz - p.z, dl = Math.hypot(dx, dz);
    if (dl > 0.12) {
      const k = Math.min(1, dl / 0.5);
      out.mx = (dx / dl) * k; out.mz = (dz / dl) * k;
    }
    return out;
  }
  private botBridge(out: { mx: number; mz: number; jump: boolean; bonk: boolean; build: boolean }) {
    const p = this.p, isl = this.c.islands.map((i) => this.c.plats[i]);
    // which island are we on (or past)?
    let k = 0;
    for (let i = 0; i < isl.length; i++) { const q = isl[i]; if (p.z <= q.z1 + 0.6) k = i; }
    const here = isl[k];
    // first the crate on this island
    const crate = this.c.items.find((it) => it.kind === "crate" && !it.taken && it.plat === here.id);
    const go = (x: number, z: number, slow = false) => {
      const dx = x - p.x, dz = z - p.z, dl = Math.hypot(dx, dz);
      if (dl < 0.05) return dl;
      const kk = slow ? Math.min(1, dl / 0.5) : 1;
      out.mx = (dx / dl) * kk; out.mz = (dz / dl) * kk;
      return dl;
    };
    // guards close by: bonk them
    for (const g of this.guards) {
      if (g.ko > 0) continue;
      const dx = g.b.x - p.x, dz = g.b.z - p.z, dl = Math.hypot(dx, dz);
      if (dl < 1.45 && Math.abs(g.b.y - p.y) < 1) { p.yaw = Math.atan2(-dx, -dz); out.bonk = true; }
    }
    if (crate && p.ground >= 0) { go(crate.x, crate.z); return out; }
    // out of blocks mid-way: back to the nearest island behind with a crate, and wait for it to fill
    if (this.blocks <= 0 && k < isl.length - 1) {
      let back = here;
      for (let i = k; i >= 0; i--) if (this.c.items.some((it) => it.kind === "crate" && it.plat === isl[i].id)) { back = isl[i]; break; }
      const it = this.c.items.find((q) => q.kind === "crate" && q.plat === back.id)!;
      if (it) { go(it.x, it.z); return out; }
    }
    const bc = this.c.beacon!;
    if (k === isl.length - 1) {
      const dl = go(bc.x, bc.z + 1.1, true);
      if (dl < 0.45) { p.yaw = Math.atan2(-(bc.x - p.x), -(bc.z - p.z)); out.bonk = true; }
      return out;
    }
    // walk to the front edge in line with the next island, then build forwards
    const next = isl[k + 1];
    const lx = Math.round((next.x0 + next.x1) / 2);
    const onEdge = p.z <= here.z0 - 0.2;
    if (!onEdge && Math.abs(p.x - lx) > 0.25 && p.ground === here.id) { go(lx, here.z0 + 0.2, true); return out; }
    out.build = true;
    out.mz = -1; out.mx = clamp((lx - p.x) * 2, -0.4, 0.4);
    // the step up onto a higher island
    if (next.y > p.y + 0.5 && p.z < next.z1 + 1.4) out.jump = true;
    void this.buildPhase;
    return out;
  }

  /** for the HUD */
  progress() {
    const d = this.def;
    switch (d.type) {
      case "stars": return { got: this.stars, need: this.starsNeed };
      case "night": return { got: this.lanterns, need: this.lanternsNeed };
      case "guard": return { got: Math.max(0, this.wave - (this.waveLeft > 0 || this.waveQ.length ? 1 : 0)), need: d.waves };
      case "boss": return { got: this.golem ? this.golem.max - this.golem.hp : 0, need: this.golem?.max ?? 0 };
      case "bridge": return { got: 3 - this.beaconHp, need: 3 };
      default: {
        const k = Math.max(0, this.c.path.indexOf(this.p.ground >= 0 ? this.p.ground : this.p.lastPlat));
        return { got: k, need: this.c.path.length - 1 };
      }
    }
  }
}
export function ordinal(n: number) { return n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`; }
