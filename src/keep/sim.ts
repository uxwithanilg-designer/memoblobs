// Ashkeep — the game itself, with no drawing in it (so the balance sweep can play it in Node). You walk the
// castle (sneak, walk or run: running is fast but loud and tiring), your lantern shows the way but burns its oil and
// gives you away, doors open as you push into them (locked ones need their key, the Great Gate stays shut until the
// stage's task is done) and you can shut one behind you to slow a creature down — an open arch can't be shut. Hide in
// armoires, bunks and stone tombs; search chests, drawers and crates; pick up keys, rune scrolls, cogs, relics, oil,
// potions and gold. FLARE the lantern (it burns a gulp of oil) and whatever stands close in its light recoils and
// flees. The creatures:
//  - the Gaoler walks the halls, hears your steps and doors, sees you in its cone (further when your lantern is open or
//    you stand in torchlight, much less in the dark); a glimpse fills its suspicion, a full one starts a chase. Lose it
//    and it searches where it last saw you. If it sees you slip into a hiding place, it drags you out.
//  - the Hollow Knights, empty armour, only move while nobody is looking at them: keep them in view (and in light) and
//    they freeze; turn your back and they creep closer. They can't open doors.
//  - the Gnawer is blind: it hunts by sound, and rushes at every noise. Sneak and it never finds you.
// The traps never touch them, only you: spike floors (they click and glow before they shoot up), swinging blades,
// dart plates (a click, a breath, then darts across the plate) and falling gates (they rattle before they drop, and
// stay down a while: a gate down blocks the creatures too). A trap costs a heart and knocks you back; you stay where
// you are. The castle helps the creatures: when one hasn't found you for a while it is drawn towards where you are.
// Caught, you lose a heart and wake up back at the start of the floor (with what you carry); with no hearts left the
// stage starts over. The autopilot plays as a person would (explores room by room, searches, reads the Omen, times the
// traps, flares, runs and hides from what hunts it) for the title screen, the card preview and the balance sweep.
import { Rng, angDiff, clamp, hash } from "./core";
import { DOOR, FLOOR, PROP, WALL, buildHouse, type Door, type House, type Item, type Prop, type Trap } from "./house";
import { DIRS, bfs, clearLine } from "./path";
import type { StageDef, TrapKind } from "./stages";
import { WORLDS, type Stalker } from "./worlds";

export type Mode = "still" | "sneak" | "walk" | "run";
export interface Player {
  x: number; y: number; yaw: number; pitch: number;
  vx: number; vy: number; mode: Mode;
  stamina: number; tired: boolean; battery: number; light: boolean;
  hearts: number;
  hidden: number; searching: number; searchT: number;
  keys: boolean[]; notes: boolean[]; fuses: number; fusesIn: number; masks: number; masksIn: number; music: boolean;
  shards: number;
  stepT: number; still: number;
}
export type CState = "wait" | "patrol" | "hunt" | "search" | "chase" | "sleep" | "stalk" | "grab" | "flee";
export interface Creature {
  i: number; kind: Stalker; elder: boolean;
  x: number; y: number; yaw: number; v: number;
  state: CState; t: number;
  gx: number; gy: number; goal: number;
  df: Int32Array; dfT: number; dfGoal: number;
  /** suspicion 0..1 (1 = it has you), and what it knows */
  alert: number; sees: boolean; lostT: number; lx: number; ly: number;
  calm: number;
  /** the hiding place it watched you get into */
  sawHide: number;
  doorWait: number;
  /** dolls: frozen while watched; how long it has moved this burst */
  frozen: boolean; burst: number;
  walkPh: number;
  stuck: number; px: number; py: number;
  sx: number; sy: number;
  /** a fresh chase: it can't grab you for this long (s) */
  lunge: number;
  /** flared: it flees for this long (s) */
  scare: number;
}
export type Ev =
  | { t: "step"; loud: number; run: boolean }
  | { t: "door"; k: "open" | "close" | "bang" | "locked" | "unlock" | "sealed"; id: number; by: number }
  | { t: "pick"; kind: Item["kind"]; idx: number; id: number }
  | { t: "search"; id: number } | { t: "found"; id: number } | { t: "empty"; id: number }
  | { t: "hide"; id: number } | { t: "unhide"; id: number }
  | { t: "seen"; i: number } | { t: "heard"; i: number } | { t: "lost"; i: number } | { t: "glimpse"; i: number }
  | { t: "caught"; i: number } | { t: "seal" } | { t: "power" } | { t: "candle"; id: number; left: number }
  | { t: "fuseIn"; left: number } | { t: "maskIn"; left: number } | { t: "code"; ok: boolean }
  | { t: "dawn" } | { t: "escape" } | { t: "battery"; k: "low" | "dead" } | { t: "light"; on: boolean }
  | { t: "trap"; k: "warn" | "up" | "swing" | "click" | "dart" | "rattle" | "slam" | "rise"; id: number } | { t: "hurt"; kind: TrapKind; id: number }
  | { t: "flare"; n: number } | { t: "scared"; i: number }
  | { t: "knight"; i: number } | { t: "screech"; i: number } | { t: "growl"; i: number } | { t: "wake" } | { t: "sense" } | { t: "tired" } | { t: "lightsOut" } | { t: "lightsOn" };

const TRAP_FAIL: Record<TrapKind, string> = {
  spike: "The spikes took your last heart", blade: "A swinging blade took your last heart", plate: "The darts took your last heart", gate: "A falling gate took your last heart",
};
const cap = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

export interface SimOpts { hearts: number; assist: number; battery?: number; beam?: number; range?: number }
const R_P = 0.27, R_C = 0.3;
const SPEED: Record<Mode, number> = { still: 0, sneak: 1.35, walk: 2.45, run: 4.35 };
const LOUD: Record<Mode, number> = { still: 0, sneak: 1.2, walk: 4.6, run: 9.5 };

export class Sim {
  readonly h: House;
  readonly def: StageDef;
  readonly p: Player;
  readonly cs: Creature[] = [];
  readonly N: number;
  time = 0;
  over: null | "win" | "fail" = null;
  failWhy = "";
  /** the way out is unsealed (the task is done) */
  sealOpen = false;
  /** the escape has begun (the door is opening); caught: frozen while it has you */
  escaping = false; caughtT = 0; caughtBy = -1;
  events: Ev[] = [];
  /** input: move (x right, y forward, -1..1), run / sneak */
  mx = 0; my = 0; runOn = false; sneakOn = false;
  auto = false; autoSkill = 1; immortal = false;
  /** half the camera's view angle (rad), for the dolls */
  viewHalf = 0.6;
  senseCd = 0; senseT = 0; senseMax: number;
  graceT: number; woke = false;
  candlesLit = 0;
  lightsOutT = 0; private lightsOutDone = false;
  catches = 0; seenCount = 0; hidesUsed = 0; trapHits = 0; flares = 0;
  /** after a trap hit: a moment nothing else can hurt you (s) */
  hurtT = 0;
  /** the FLARE: its cooldown, and how long its burst still shows */
  flareCd = 0; flareT = 0; flareMax: number;
  /** door id → the falling gate in it (-1 none) */
  private gateOf: Int16Array;
  /** the rooms you've been in (the map) */
  visited: boolean[] = [];
  private assist: number;
  private easeOne = false;
  private q: Int32Array; private tmp: Int32Array;
  private r: Rng;
  private noiseList: { x: number; y: number; r: number }[] = [];
  readonly beamRange: number; readonly beamHalf: number; private drainK: number;
  // the autopilot's memory
  private botSeen = new Set<number>(); private botVisited = new Set<number>(); private botKnown = new Set<number>();
  private botGoal = -1; private botT = 0; private botReact = 0; private botLook = 0; private botHideT = 0; private botDf: Int32Array; private botDfGoal = -1; private botDfT = 0;
  private botCode = false;
  private botCandles = new Set<number>();
  private candleReach = new Map<number, number>();
  private candleSpot = new Map<number, { x: number; y: number }>();

  constructor(def: StageDef, o: SimOpts) {
    this.def = def;
    this.h = buildHouse(def);
    const h = this.h;
    this.N = h.W * h.H;
    this.q = new Int32Array(this.N); this.tmp = new Int32Array(this.N); this.botDf = new Int32Array(this.N);
    this.r = new Rng(hash(def.seed, 77));
    this.assist = clamp(o.assist, 0, 1);
    this.easeOne = o.assist > 1;
    this.beamRange = (o.range ?? 1) * 11; this.beamHalf = (o.beam ?? 1) * 0.42;
    this.drainK = (1 / (o.battery ?? 1)) * (1 - this.assist * 0.3);
    this.p = {
      x: h.start.x, y: h.start.y, yaw: h.start.yaw, pitch: 0, vx: 0, vy: 0, mode: "still",
      stamina: 1, tired: false, battery: 1, light: true, hearts: clamp(o.hearts + (this.assist > 0.5 ? 1 : 0) + (def.boss ? 1 : 0), 1, 5),
      hidden: -1, searching: -1, searchT: 0,
      keys: Array(h.keys).fill(false), notes: Array(def.digits).fill(false), fuses: 0, fusesIn: 0, masks: 0, masksIn: 0, music: false, shards: 0,
      stepT: 0, still: 0,
    };
    this.senseMax = def.senseCd * (1 - this.assist * 0.3);
    this.flareMax = def.flareCd * (1 - this.assist * 0.3);
    this.gateOf = new Int16Array(h.doors.length).fill(-1);
    for (const tr of h.traps) if (tr.kind === "gate") this.gateOf[tr.door] = tr.id;
    this.senseCd = 4;
    this.graceT = def.grace;
    // a Key Hunt's way out only needs its key; the Chase's is open from the start
    if (def.type === "chase" || def.type === "keys") this.sealOpen = true;
    this.visited = h.rooms.map((rm) => rm.id === h.startRoom);
    // a candelabra boxed in by other furniture: you reach over it (never a candle you can't light)
    for (const pr of h.props) if (pr.kind === "candelabra" && pr.lamp >= 0 && h.lamps[pr.lamp].ritual) {
      let best = 9, bx = pr.x, by = pr.y;
      for (let y = pr.y - 3; y <= pr.y + 3; y++) for (let x = pr.x - 3; x <= pr.x + 3; x++) {
        if (x < 0 || y < 0 || x >= h.W || y >= h.H) continue;
        const i = y * h.W + x; if (h.block[i] || h.t[i] !== FLOOR) continue;
        const dd = Math.hypot(x - pr.x, y - pr.y);
        if (dd < best) { best = dd; bx = x; by = y; }
      }
      this.candleReach.set(pr.id, Math.max(1.55, best + 0.45));
      this.candleSpot.set(pr.id, { x: bx + 0.5, y: by + 0.5 });
    }
    this.spawn();
    if (this.graceT <= 0) this.wake();
  }

  // ---------------------------------------------------------------- set-up
  private mkCreature(kind: Stalker, elder: boolean, x: number, y: number): Creature {
    return {
      i: this.cs.length, kind, elder, x, y, yaw: this.r.range(-Math.PI, Math.PI), v: 0, state: kind === "knight" ? "sleep" : "wait", t: this.r.range(0, 2),
      gx: x, gy: y, goal: -1, df: new Int32Array(this.N), dfT: 0, dfGoal: -2, alert: 0, sees: false, lostT: 99, lx: x, ly: y, calm: 0, sawHide: -1, doorWait: 0,
      frozen: false, burst: 0, walkPh: 0, stuck: 0, px: x, py: y, sx: x, sy: y, lunge: 0, scare: 0,
    };
  }
  private spawn() {
    const h = this.h, d = this.def;
    let k = 0;
    // a stage that has beaten you many times in a row lets one of its creatures sleep through it
    const list = this.easeOne && d.stalkers.length > 1 ? d.stalkers.slice(0, 1) : d.stalkers;
    for (const s of list) {
      for (let j = 0; j < s.count; j++) {
        let at = h.spawns[k++ % h.spawns.length];
        if (d.type === "chase" && s.kind !== "knight") {
          // the Chase: it comes out of the dark at the back of the first room
          at = this.chaseSpawn();
        }
        if (s.kind === "knight") at = this.dollSpot(j) ?? at;
        const c = this.mkCreature(s.kind, s.elder, at.x, at.y);
        c.sx = at.x; c.sy = at.y;
        this.cs.push(c);
      }
    }
  }
  private chaseSpawn() {
    const h = this.h, rm = h.rooms[h.startRoom];
    let best = { x: h.start.x, y: h.start.y }, bd = -1;
    const fx = -Math.sin(h.start.yaw), fy = -Math.cos(h.start.yaw);
    for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) {
      const i = y * h.W + x; if (h.block[i] || h.t[i] !== FLOOR) continue;
      const dx = x + 0.5 - h.start.x, dy = y + 0.5 - h.start.y;
      const back = -(dx * fx + dy * fy) + Math.hypot(dx, dy) * 0.3;
      if (back > bd) { bd = back; best = { x: x + 0.5, y: y + 0.5 }; }
    }
    // never closer than 3.5 m
    const dd = Math.hypot(best.x - h.start.x, best.y - h.start.y);
    if (dd < 3.5) { this.p.x = h.start.x + fx * (3.5 - dd) * 0.8; this.p.y = h.start.y + fy * (3.5 - dd) * 0.8; this.unstick(this.p, R_P); }
    return best;
  }
  /** dolls stand in rooms at a middle distance, not too close to the start */
  private dollSpot(j: number): { x: number; y: number } | null {
    const h = this.h;
    const rooms = h.rooms.filter((rm) => rm.id !== h.startRoom && rm.dist >= 1);
    if (!rooms.length) return null;
    const rm = rooms[hash(this.def.seed, j, 31) % rooms.length];
    for (let k = 0; k < 30; k++) {
      const x = rm.x + this.r.int(0, rm.w - 1), y = rm.y + this.r.int(0, rm.h - 1), i = y * h.W + x;
      if (h.block[i] || h.t[i] !== FLOOR) continue;
      if (Math.hypot(x + 0.5 - h.start.x, y + 0.5 - h.start.y) < 7) continue;
      return { x: x + 0.5, y: y + 0.5 };
    }
    return null;
  }

  // ---------------------------------------------------------------- the grid
  tileAt(x: number, y: number) { const tx = Math.floor(x), ty = Math.floor(y); return tx < 0 || ty < 0 || tx >= this.h.W || ty >= this.h.H ? -1 : ty * this.h.W + tx; }
  doorOf(i: number): Door | null { const d = this.h.doorAt[i]; return d ? this.h.doors[d - 1] : null; }
  roomOf(x: number, y: number) { const i = this.tileAt(x, y); return i < 0 ? -1 : this.h.room[i]; }
  litAt(x: number, y: number) { const rm = this.roomOf(x, y); return rm >= 0 && this.h.rooms[rm].lit; }
  private solidP = (tx: number, ty: number) => {
    const h = this.h;
    if (tx < 0 || ty < 0 || tx >= h.W || ty >= h.H) return true;
    const i = ty * h.W + tx, t = h.t[i];
    if (t === WALL) return true;
    if (h.block[i]) return true;
    if (t === DOOR) { const d = h.doors[h.doorAt[i] - 1]; return d.barred || d.open < 0.8 || this.gateDown(d); }
    return false;
  };
  /** is a falling gate down in this doorway? */
  gateDown(d: Door) { const g = this.gateOf[d.id]; return g >= 0 && this.h.traps[g].v > 0.45; }
  private solidC(c: Creature) {
    return (tx: number, ty: number) => {
      const h = this.h;
      if (tx < 0 || ty < 0 || tx >= h.W || ty >= h.H) return true;
      const i = ty * h.W + tx, t = h.t[i];
      if (t === WALL || h.block[i]) return true;
      if (t === DOOR) { const d = h.doors[h.doorAt[i] - 1]; if (d.barred || d.exit || this.gateDown(d)) return true; if (d.lock >= 0 && c.kind !== "knight") return false; return d.open < 0.8; }
      return false;
    };
  }
  /** what blocks sight: walls, tall furniture, closed doors */
  sightSolid = (tx: number, ty: number) => {
    const h = this.h;
    if (tx < 0 || ty < 0 || tx >= h.W || ty >= h.H) return true;
    const i = ty * h.W + tx, t = h.t[i];
    if (t === WALL) return true;
    const b = h.block[i]; if (b && PROP[h.props[b - 1].kind].tall) return true;
    if (t === DOOR) { const d = h.doors[h.doorAt[i] - 1]; return d.barred || d.open < 0.45; }
    return false;
  };
  /** push a circle out of the solid tiles around it */
  private collide(o: { x: number; y: number }, rad: number, solid: (tx: number, ty: number) => boolean) {
    for (let it = 0; it < 2; it++) {
      const tx0 = Math.floor(o.x - rad), tx1 = Math.floor(o.x + rad), ty0 = Math.floor(o.y - rad), ty1 = Math.floor(o.y + rad);
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if (!solid(tx, ty)) continue;
        const cx = clamp(o.x, tx, tx + 1), cy = clamp(o.y, ty, ty + 1);
        let dx = o.x - cx, dy = o.y - cy;
        const d = Math.hypot(dx, dy);
        if (d >= rad) continue;
        if (d < 1e-6) { // inside: push out the shortest way
          const l = o.x - tx, r = tx + 1 - o.x, u = o.y - ty, b = ty + 1 - o.y, m = Math.min(l, r, u, b);
          if (m === l) o.x = tx - rad; else if (m === r) o.x = tx + 1 + rad; else if (m === u) o.y = ty - rad; else o.y = ty + 1 + rad;
          continue;
        }
        dx /= d; dy /= d;
        o.x = cx + dx * rad; o.y = cy + dy * rad;
      }
    }
  }
  private unstick(o: { x: number; y: number }, rad: number) { this.collide(o, rad, this.solidP); }
  private noise(x: number, y: number, r: number) { if (r > 0.3) this.noiseList.push({ x, y, r }); }

  // ---------------------------------------------------------------- the loop
  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    const p = this.p;
    if (this.caughtT > 0) {
      this.caughtT -= dt;
      if (this.caughtT <= 0) this.respawn();
      this.updateDoors(dt);
      this.updateTraps(dt);
      return;
    }
    if (this.auto) this.bot(dt);
    this.updatePlayer(dt);
    this.updateDoors(dt);
    this.updateTraps(dt);
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.flareCd > 0) this.flareCd -= dt;
    if (this.flareT > 0) this.flareT -= dt;
    this.updateTask(dt);
    if (this.graceT > 0) { this.graceT -= dt; if (this.graceT <= 0) this.wake(); }
    for (const c of this.cs) this.updateCreature(c, dt);
    this.noiseList.length = 0;
    if (this.senseCd > 0) this.senseCd -= dt;
    if (this.senseT > 0) this.senseT -= dt;
    if (this.lightsOutT > 0) { this.lightsOutT -= dt; if (this.lightsOutT <= 0) this.lightsBack(); }
    void p;
  }
  private wake() {
    if (this.woke) return;
    this.woke = true; this.graceT = 0;
    for (const c of this.cs) if (c.state === "wait") { c.state = "patrol"; c.goal = -1; }
    if (this.def.type === "chase") for (const c of this.cs) if (c.kind !== "knight") { c.state = "chase"; c.alert = 1; c.lostT = 0; c.lx = this.p.x; c.ly = this.p.y; }
    this.events.push({ t: "wake" });
  }

  // ---------------------------------------------------------------- you
  private updatePlayer(dt: number) {
    const p = this.p, h = this.h;
    // the light
    if (p.light && p.hidden < 0) {
      const before = p.battery;
      p.battery = Math.max(0, p.battery - this.def.drain * this.drainK * dt);
      if (before > 0.15 && p.battery <= 0.15) this.events.push({ t: "battery", k: "low" });
      if (p.battery <= 0) { p.light = false; this.events.push({ t: "battery", k: "dead" }); }
    }
    if (p.searching >= 0) {
      p.searchT -= dt;
      p.mode = "still"; p.vx = p.vy = 0;
      if (p.searchT <= 0) this.finishSearch();
      return;
    }
    if (p.hidden >= 0) { p.mode = "still"; p.vx = p.vy = 0; p.stamina = Math.min(1, p.stamina + dt * 0.18); return; }
    { const rm = this.roomOf(p.x, p.y); if (rm >= 0) this.visited[rm] = true; }
    const m = Math.min(1, Math.hypot(this.mx, this.my));
    let mode: Mode = m < 0.08 ? "still" : this.sneakOn || m < 0.5 ? "sneak" : this.runOn || m > 0.96 ? "run" : "walk";
    const chase = this.def.type === "chase";
    if (mode === "run" && (p.tired || p.stamina <= 0.02)) mode = "walk";
    if (mode === "run") { p.stamina = Math.max(0, p.stamina - dt * (chase ? 0.035 : 0.13)); if (p.stamina <= 0.02) { p.tired = true; this.events.push({ t: "tired" }); } }
    else p.stamina = Math.min(1, p.stamina + dt * (mode === "still" ? 0.2 : mode === "sneak" ? 0.15 : 0.1));
    if (p.tired && p.stamina > 0.35) p.tired = false;
    p.mode = mode;
    const sp = SPEED[mode] * (mode === "sneak" ? Math.max(0.6, m / 0.5) : 1);
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    // forward = (-sin, -cos); right = (cos, -sin)
    let wx = 0, wy = 0;
    if (m > 0.08) { const k = 1 / Math.max(m, 1e-6); const lx = this.mx * k, ly = this.my * k; wx = -s * ly + c * lx; wy = -c * ly - s * lx; }
    const a = Math.min(1, dt * 12);
    p.vx += (wx * sp - p.vx) * a; p.vy += (wy * sp - p.vy) * a;
    const ox = p.x, oy = p.y;
    // doors open as you push into them
    if (m > 0.08) this.pushDoors(wx, wy);
    p.x += p.vx * dt; p.y += p.vy * dt;
    this.collide(p, R_P, this.solidP);
    const moved = Math.hypot(p.x - ox, p.y - oy);
    if (moved < 0.002) p.still += dt; else p.still = 0;
    // footsteps
    if (moved > 0.0005 && mode !== "still") {
      p.stepT -= moved;
      const stride = mode === "run" ? 1.25 : mode === "walk" ? 0.85 : 0.6;
      if (p.stepT <= 0) {
        p.stepT = stride;
        const fk = WORLDS[this.def.w].floor;
        const loud = LOUD[mode] * (fk === "carpet" || fk === "moss" ? 0.75 : fk === "stone" || fk === "tiles" ? 1.1 : 1);
        this.noise(p.x, p.y, loud);
        this.events.push({ t: "step", loud, run: mode === "run" });
      }
    }
    // pick-ups at your feet
    for (const it of h.items) {
      if (it.taken || it.prop >= 0) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d < (it.face >= 0 ? 0.95 : 0.75)) this.take(it);
    }
    // the fuse box, the altar, the candelabras: walk up to them
    const seal = h.seal;
    if (seal.kind === "fusebox" && p.fuses > 0 && Math.hypot(seal.x + 0.5 - p.x, seal.y + 0.5 - p.y) < 1.4) {
      p.fusesIn += p.fuses; p.fuses = 0; this.noise(p.x, p.y, 3);
      this.events.push({ t: "fuseIn", left: this.def.fuses - p.fusesIn });
    }
    if (seal.kind === "altar" && p.masks > 0 && Math.hypot(seal.x + 0.5 - p.x, seal.y + 0.5 - p.y) < 1.45) {
      p.masksIn += p.masks; p.masks = 0; this.noise(p.x, p.y, 6);
      this.events.push({ t: "maskIn", left: this.def.masks - p.masksIn });
      this.anger(0.3);
    }
    if (this.def.candles > 0) for (const pr of h.props) {
      if (pr.kind !== "candelabra" || pr.lamp < 0) continue;
      const L = h.lamps[pr.lamp];
      if (!L.ritual || L.on) continue;
      if (Math.hypot(pr.x + 0.5 - p.x, pr.y + 0.5 - p.y) < (this.candleReach.get(pr.id) ?? 1.55)) {
        L.on = true; this.candlesLit++; h.rooms[L.room].lit = true; this.noise(p.x, p.y, 5);
        this.events.push({ t: "candle", id: pr.id, left: this.def.candles - this.candlesLit });
        this.anger(0.1);
      }
    }
  }
  private pushDoors(wx: number, wy: number) {
    const p = this.p, h = this.h;
    const ax = p.x + wx * 0.62, ay = p.y + wy * 0.62;
    const i = this.tileAt(ax, ay);
    if (i < 0 || h.t[i] !== DOOR) return;
    const d = this.doorOf(i)!;
    if (d.open > 0.05 && d.want === 1 && !d.exit) return;
    if (d.barred) { this.doorEv("locked", d, -1, 1.2); return; }
    if (d.exit) {
      const keyOk = d.lock < 0 || p.keys[d.lock];
      if (this.sealOpen && keyOk) this.escape(d);
      else this.doorEv("sealed", d, -1, 1.6);
      return;
    }
    if (d.lock >= 0) {
      if (p.keys[d.lock]) { d.lock = -1; this.doorEv("unlock", d, -1, 0); this.openDoor(d, -1); }
      else this.doorEv("locked", d, -1, 1.4);
      return;
    }
    if (d.want === 0) this.openDoor(d, -1);
  }
  private evT = new Map<string, number>();
  private doorEv(k: "open" | "close" | "bang" | "locked" | "unlock" | "sealed", d: Door, by: number, gap: number) {
    const key = k + d.id;
    if (gap > 0 && this.time - (this.evT.get(key) ?? -99) < gap) return;
    this.evT.set(key, this.time);
    this.events.push({ t: "door", k, id: d.id, by });
  }
  private openDoor(d: Door, by: number) {
    const p = this.p;
    d.want = 1;
    // swing away from whoever opens it
    const ox = by < 0 ? p.x : this.cs[by].x, oy = by < 0 ? p.y : this.cs[by].y;
    d.swing = (d.ax === 0 ? ox < d.x + 0.5 : oy < d.y + 0.5) ? 1 : -1;
    this.doorEv(by >= 0 && this.cs[by].kind !== "knight" ? "bang" : "open", d, by, 0.3);
    this.noise(d.x + 0.5, d.y + 0.5, by >= 0 ? 0 : 3.6);
  }
  private updateDoors(dt: number) {
    for (const d of this.h.doors) {
      if (d.open !== d.want) d.open = d.want > d.open ? Math.min(d.want, d.open + dt * (d.exit ? 0.8 : 3.2)) : Math.max(d.want, d.open - dt * 3.6);
    }
  }
  private escape(d: Door) {
    if (this.escaping) return;
    this.escaping = true;
    d.want = 1; d.swing = 1;
    this.events.push({ t: "escape" });
  }
  /** called by the session when the escape shot is done */
  win() { if (!this.over) this.over = "win"; }

  // ---------------------------------------------------------------- things you do
  /** what the action button would do now */
  /** close enough to the keypad to use it */
  nearKeypad() { const h = this.h; return h.seal.kind === "keypad" && !this.sealOpen && Math.hypot(h.seal.x + 0.5 - this.p.x, h.seal.y + 0.5 - this.p.y) < 1.5; }
  context(): { k: "hide" | "unhide" | "search" | "close" | "code" | "read"; id: number; label: string } | null {
    const p = this.p, h = this.h;
    if (this.caughtT > 0 || this.escaping) return null;
    if (p.hidden >= 0) return { k: "unhide", id: p.hidden, label: "LEAVE" };
    if (p.searching >= 0) return null;
    const fx = -Math.sin(p.yaw), fy = -Math.cos(p.yaw);
    let best: { k: "hide" | "search"; id: number; label: string } | null = null, bs = 1e9, bf = -1;
    for (const pr of h.props) {
      if (!(pr.hide || (pr.search && !pr.searched))) continue;
      const fr = this.frontOf(pr);
      const d = Math.hypot(fr.x - p.x, fr.y - p.y);
      if (d > 1.25) continue;
      const cx = fr.cx - p.x, cy = fr.cy - p.y, cl = Math.hypot(cx, cy) || 1;
      const facing = (cx * fx + cy * fy) / cl;
      const score = d - facing * 0.6;
      if (facing < -0.2) continue;
      if (score < bs) { bs = score; bf = facing; best = pr.search && !pr.searched ? { k: "search", id: pr.id, label: "SEARCH" } : { k: "hide", id: pr.id, label: "HIDE" }; }
    }
    // the keypad, when you're by it — unless you're facing a drawer or a hiding place beside it more than the keypad
    // (else furniture next to the keypad could never be searched, and a code note in it could never be found)
    if (this.nearKeypad()) {
      const kd = h.decos.find((q) => q.kind === "keypad");
      const [kdx, kdy] = kd ? DIRS[kd.face] : [0, 0];
      const kx = h.seal.x + 0.5 + kdx * 0.5 - p.x, ky = h.seal.y + 0.5 + kdy * 0.5 - p.y, kl = Math.hypot(kx, ky) || 1;
      // (a drawer right under the keypad wins a tie until it's been searched; a hiding place there never does)
      if (!best || (kx * fx + ky * fy) / kl > bf + (best.k === "search" ? 0.02 : -0.02)) return { k: "code", id: -1, label: "CODE" };
    }
    if (best) return best;
    // shut an open door you're next to (not standing in)
    let door: Door | null = null, dd = 1e9;
    for (const d of h.doors) {
      if (d.exit || d.barred || d.arch || d.want !== 1 || d.open < 0.7) continue;
      const dist = Math.hypot(d.x + 0.5 - p.x, d.y + 0.5 - p.y);
      if (dist < 0.65 || dist > 1.7) continue;
      if (dist < dd) { dd = dist; door = d; }
    }
    if (door) return { k: "close", id: door.id, label: "CLOSE" };
    return null;
  }
  /** the spot in front of a prop where you stand to use it, and its centre */
  frontOf(pr: Prop) {
    const [fx, fy] = DIRS[pr.face];
    const ax = pr.face % 2 === 0 ? 1 : 0, ay = 1 - ax;
    const cx = pr.x + 0.5 + ax * (pr.len - 1) * 0.5, cy = pr.y + 0.5 + ay * (pr.len - 1) * 0.5;
    return { x: cx + fx * 0.95, y: cy + fy * 0.95, cx, cy };
  }
  /** do what the action button says; returns what happened */
  act(): string | null {
    const c = this.context();
    if (!c) return null;
    const p = this.p, h = this.h;
    if (c.k === "unhide") {
      const pr = h.props[p.hidden]; const fr = this.frontOf(pr);
      p.hidden = -1; p.x = fr.x; p.y = fr.y; this.unstick(p, R_P);
      p.yaw = Math.atan2(-(fr.x - fr.cx), -(fr.y - fr.cy));
      this.noise(p.x, p.y, 2); this.events.push({ t: "unhide", id: pr.id });
      return "unhide";
    }
    if (c.k === "hide") {
      const pr = h.props[c.id];
      p.hidden = pr.id; this.hidesUsed++;
      // anything that has you in sight sees where you went
      for (const cr of this.cs) if (cr.kind === "gaoler" && cr.sees && cr.alert >= 1) cr.sawHide = pr.id;
      const fr = this.frontOf(pr); p.x = fr.cx; p.y = fr.cy; p.vx = p.vy = 0;
      p.yaw = Math.atan2(-(fr.x - fr.cx), -(fr.y - fr.cy));
      this.noise(p.x, p.y, 2.5); this.events.push({ t: "hide", id: pr.id });
      return "hide";
    }
    if (c.k === "search") {
      p.searching = c.id; p.searchT = 0.85;
      this.noise(p.x, p.y, 3.2); this.events.push({ t: "search", id: c.id });
      return "search";
    }
    if (c.k === "close") {
      const d = h.doors[c.id];
      // not while something stands in it
      if (this.cs.some((cr) => Math.floor(cr.x) === d.x && Math.floor(cr.y) === d.y)) return null;
      d.want = 0; this.doorEv("close", d, -1, 0); this.noise(d.x + 0.5, d.y + 0.5, 4);
      return "close";
    }
    if (c.k === "code") return "code";
    return null;
  }
  private finishSearch() {
    const p = this.p, pr = this.h.props[p.searching];
    p.searching = -1;
    pr.searched = true;
    if (pr.item >= 0) { const it = this.h.items[pr.item]; this.events.push({ t: "found", id: pr.id }); this.take(it); }
    else this.events.push({ t: "empty", id: pr.id });
  }
  /** type the code into the cipher lock */
  enterCode(digits: number[]): boolean {
    const h = this.h;
    const ok = digits.length === h.code.dig.length && digits.every((v, i) => v === h.code.dig[i]);
    this.events.push({ t: "code", ok });
    if (ok) this.codeDone = true; else { this.noise(this.p.x, this.p.y, 9); this.anger(0.25); }
    return ok;
  }
  codeDone = false;
  toggleLight(on?: boolean) {
    const p = this.p;
    const want = on ?? !p.light;
    if (want && p.battery <= 0) return;
    if (want === p.light) return;
    p.light = want; this.events.push({ t: "light", on: want });
  }
  /** the Whisper: for a few seconds what you need (and the creatures) shows through the walls */
  sense(): boolean {
    if (this.senseCd > 0 || this.caughtT > 0) return false;
    this.senseCd = this.senseMax; this.senseT = 3.6;
    this.events.push({ t: "sense" });
    for (const id of this.wanted()) this.botKnown.add(id);
    if (this.def.candles > 0) for (const pr of this.h.props) if (pr.kind === "candelabra") this.botCandles.add(pr.id);
    return true;
  }
  private take(it: Item) {
    const p = this.p;
    it.taken = true;
    switch (it.kind) {
      case "key": p.keys[it.idx] = true; break;
      case "note": p.notes[it.idx] = true; break;
      case "fuse": p.fuses++; break;
      case "mask": p.masks++; break;
      case "musicbox": p.music = true; break;
      case "battery": p.battery = 1; if (!p.light) { p.light = true; this.events.push({ t: "light", on: true }); } break;
      case "heart": p.hearts = Math.min(5, p.hearts + 1); break;
      case "shard": p.shards++; break;
    }
    this.noise(p.x, p.y, it.kind === "shard" || it.kind === "note" ? 1 : 2);
    this.events.push({ t: "pick", kind: it.kind, idx: it.idx, id: it.id });
    // the first night: the creature wakes when you pick up the key
    if (!this.woke && (this.def.n === 1 ? it.kind === "key" : this.def.grace > 100)) this.wake();
  }
  /** items you still need */
  wanted(): number[] {
    const p = this.p, out: number[] = [];
    for (const it of this.h.items) {
      if (it.taken) continue;
      if (it.kind === "key" || it.kind === "note" || it.kind === "fuse" || it.kind === "mask" || it.kind === "musicbox") out.push(it.id);
      else if (it.kind === "battery" && p.battery < 0.4) out.push(it.id);
      else if (it.kind === "heart" && p.hearts < 3) out.push(it.id);
    }
    return out;
  }
  /** what's left to do, as numbers (for the HUD) */
  progress(): { got: number; need: number } {
    const p = this.p, d = this.def;
    switch (d.type) {
      case "keys": return { got: p.keys.filter(Boolean).length, need: this.h.keys };
      case "code": return { got: p.notes.filter(Boolean).length, need: d.digits };
      case "fuses": return { got: p.fusesIn + p.fuses, need: d.fuses };
      case "candles": return { got: this.candlesLit, need: d.candles };
      case "masks": return { got: p.masksIn + p.masks, need: d.masks };
      case "survive": return { got: Math.min(d.dawn, Math.floor(this.time)), need: d.dawn };
      case "echo": return { got: p.music ? 1 : 0, need: 1 };
      case "chase": return { got: 0, need: 0 };
      case "boss": return { got: p.keys.filter(Boolean).length + p.notes.filter(Boolean).length, need: this.h.keys + d.digits };
    }
  }
  private updateTask(dt: number) {
    void dt;
    if (this.sealOpen) return;
    const p = this.p, d = this.def;
    let done = false;
    switch (d.type) {
      case "code": done = this.codeDone; break;
      case "fuses": done = p.fusesIn >= d.fuses; if (done) this.powerOn(); break;
      case "candles": done = this.candlesLit >= d.candles; break;
      case "masks": done = p.masksIn >= d.masks; break;
      case "survive": done = this.time >= d.dawn; if (done) this.events.push({ t: "dawn" }); break;
      case "echo": done = p.music; break;
      case "boss":
        done = this.codeDone;
        // halfway through the Masquerade every light dies for a while
        if (!this.lightsOutDone && p.keys.filter(Boolean).length >= 1) { this.lightsOutDone = true; this.lightsOut(14); }
        break;
      default: done = true;
    }
    if (done) { this.sealOpen = true; this.events.push({ t: "seal" }); }
  }
  private powerOn() {
    for (const rm of this.h.rooms) if (rm.power) rm.lit = true;
    for (const l of this.h.lamps) if (this.h.rooms[l.room].lit && !l.ritual) l.on = true;
    this.events.push({ t: "power" });
  }
  private saved: boolean[] = [];
  private lightsOut(sec: number) {
    this.saved = this.h.lamps.map((l) => l.on);
    for (const l of this.h.lamps) l.on = false;
    for (const rm of this.h.rooms) rm.lit = false;
    this.lightsOutT = sec;
    this.events.push({ t: "lightsOut" });
    this.anger(0.4);
  }
  private lightsBack() {
    this.h.lamps.forEach((l, i) => { l.on = this.saved[i] ?? l.on; });
    for (const l of this.h.lamps) if (l.on) this.h.rooms[l.room].lit = true;
    this.events.push({ t: "lightsOn" });
  }
  /** something loud happened: every creature gets a pull towards you */
  private anger(k: number) {
    for (const c of this.cs) c.calm += 30 * k * this.def.director;
  }

  // ---------------------------------------------------------------- the lantern's flare
  /** flare the lantern: a burst of light that drives back whatever stands close in it (a Hollow Knight crumbles and
   *  is gone for a while); it burns a gulp of oil and needs a while to come back */
  canFlare() { const p = this.p; return this.flareCd <= 0 && this.caughtT <= 0 && p.hidden < 0 && p.searching < 0 && !this.escaping && p.battery >= this.def.flareCost * 0.5; }
  flare(): boolean {
    if (!this.canFlare()) return false;
    const p = this.p;
    p.battery = Math.max(0, p.battery - this.def.flareCost);
    this.flareCd = this.flareMax; this.flareT = 1.1; this.flares++;
    this.noise(p.x, p.y, 4);
    let n = 0;
    for (const c of this.cs) {
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      if (d > 5.8 || c.state === "grab" || !clearLine(p.x, p.y, c.x, c.y, this.sightSolid)) continue;
      n++;
      this.events.push({ t: "scared", i: c.i });
      if (c.kind === "knight") { if (c.state !== "sleep") this.sendAway(c); continue; }
      c.state = "flee"; c.scare = 2.8 + (1 - Math.min(1, this.def.d)) * 1.4 + this.assist; c.goal = -1; c.lunge = 0; c.sawHide = -1;
      this.fleeGoal(c);
    }
    this.events.push({ t: "flare", n });
    if (p.battery <= 0) { p.light = false; this.events.push({ t: "battery", k: "dead" }); }
    return true;
  }
  private fleeGoal(c: Creature) {
    const p = this.p, h = this.h;
    // the far side of where it stands, away from you
    const ax = c.x - p.x, ay = c.y - p.y, al = Math.hypot(ax, ay) || 1;
    let best: { x: number; y: number } | null = null, bs = -1e9;
    for (let k = 0; k < 24; k++) {
      const x = this.r.int(1, h.W - 2), y = this.r.int(1, h.H - 2), i = y * h.W + x;
      if (h.t[i] !== FLOOR || h.block[i]) continue;
      const dx = x + 0.5 - c.x, dy = y + 0.5 - c.y, dl = Math.hypot(dx, dy) || 1;
      const s = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) + ((dx * ax + dy * ay) / (dl * al)) * 4 - dl * 0.15;
      if (s > bs) { bs = s; best = { x: x + 0.5, y: y + 0.5 }; }
    }
    if (best) this.goTo(c, best.x, best.y);
  }

  // ---------------------------------------------------------------- the traps
  private onTrap(tr: Trap, m = 0.45) {
    const p = this.p;
    if (tr.kind === "plate") m = 0.4;
    return p.hidden < 0 && Math.abs(p.x - (tr.x + 0.5)) < m && Math.abs(p.y - (tr.y + 0.5)) < m;
  }
  private trapEv(tr: Trap, k: "warn" | "up" | "swing" | "click" | "dart" | "rattle" | "slam" | "rise", near = 12) {
    if (Math.hypot(tr.x + 0.5 - this.p.x, tr.y + 0.5 - this.p.y) < near) this.events.push({ t: "trap", k, id: tr.id });
  }
  /** the spike cycle: how long the spikes stay up, and warn first */
  spikeTimes() { return { up: 1.15, warn: 0.95 - 0.3 * this.def.trapK }; }
  /** a falling gate's cycle: up, rattling, down, rising */
  gateTimes(tr: Trap) {
    const tk = this.def.trapK, warn = 1.5 - 0.45 * tk, down = 3.4 + 3 * tk, rise = 1.3;
    return { warn, down, rise, up: Math.max(3, tr.per - warn - down - rise) };
  }
  private updateTraps(dt: number) {
    const h = this.h, p = this.p;
    for (const tr of h.traps) {
      tr.t += dt;
      switch (tr.kind) {
        case "spike": {
          const T = this.spikeTimes(), c = (this.time + tr.ph) % tr.per;
          const st = c < tr.per - T.up - T.warn ? 0 : c < tr.per - T.up ? 1 : 2;
          if (st !== tr.st) { if (st === 1) this.trapEv(tr, "warn", 9); else if (st === 2) this.trapEv(tr, "up", 12); }
          tr.st = st;
          tr.v = st === 2 ? Math.min(1, (c - (tr.per - T.up)) / 0.07, (tr.per - c) / 0.22) : st === 1 ? 0.1 : 0;
          if (st === 2 && tr.v > 0.5 && this.onTrap(tr)) this.trapHit(tr);
          break;
        }
        case "blade": {
          const th = Math.sin(((this.time + tr.ph) / tr.per) * Math.PI * 2) * 1.05;
          if (Math.sign(th) !== Math.sign(tr.v) && tr.t > 0.3) { tr.t = 0; this.trapEv(tr, "swing", 9); }
          tr.v = th;
          if (Math.abs(th) < 0.32 && this.onTrap(tr, 0.42)) this.trapHit(tr);
          break;
        }
        case "plate": {
          if (tr.st === 0) {
            if (this.onTrap(tr) && this.caughtT <= 0 && !this.escaping) { tr.st = 1; tr.t = 0; this.trapEv(tr, "click", 14); this.noise(tr.x + 0.5, tr.y + 0.5, 3); }
          } else if (tr.st === 1) {
            if (tr.t >= tr.per) { tr.st = 2; tr.t = 0; tr.v = tr.a; this.trapEv(tr, "dart", 14); }
          } else if (tr.st === 2) {
            const dir = Math.sign(tr.b - tr.a), was = tr.v;
            tr.v += dir * 11 * dt;
            const done = dir > 0 ? tr.v >= tr.b : tr.v <= tr.b;
            if (done) tr.v = tr.b;
            // the darts fly across the plate's line: anyone standing in it as they pass is hit
            const along = tr.ax === 0 ? p.x : p.y, across = tr.ax === 0 ? p.y : p.x, mid = (tr.ax === 0 ? tr.x : tr.y) + 0.5;
            const lo = Math.min(was, tr.v) - 0.3, hi = Math.max(was, tr.v) + 0.3;
            if (p.hidden < 0 && Math.abs(along - mid) < 0.42 && across > lo && across < hi) this.trapHit(tr);
            if (done) { tr.st = 3; tr.t = 0; }
          } else if (tr.t > 1.4) tr.st = 0;
          break;
        }
        case "gate": {
          const T = this.gateTimes(tr), c = (this.time + tr.ph) % tr.per;
          const st = c < T.up ? 0 : c < T.up + T.warn ? 1 : c < T.up + T.warn + T.down ? 2 : 3;
          const was = tr.v;
          if (st !== tr.st) { if (st === 1) this.trapEv(tr, "rattle", 12); else if (st === 2) this.trapEv(tr, "slam", 16); else if (st === 3) this.trapEv(tr, "rise", 12); }
          tr.st = st;
          tr.v = st === 0 ? 0 : st === 1 ? 0.04 : st === 2 ? Math.min(1, (c - T.up - T.warn) / 0.2) : Math.max(0, 1 - (c - T.up - T.warn - T.down) / T.rise);
          // caught under it as it drops
          if (was <= 0.45 && tr.v > 0.45 && Math.abs(p.x - (tr.x + 0.5)) < 0.75 && Math.abs(p.y - (tr.y + 0.5)) < 0.75 && p.hidden < 0) {
            this.trapHit(tr);
            // thrown clear to the nearer side
            if (tr.ax === 0) p.x = tr.x + 0.5 + (p.x < tr.x + 0.5 ? -0.85 : 0.85); else p.y = tr.y + 0.5 + (p.y < tr.y + 0.5 ? -0.85 : 0.85);
            this.collide(p, R_P, this.solidP);
          }
          break;
        }
      }
    }
  }
  private trapHit(tr: Trap) {
    if (this.hurtT > 0 || this.caughtT > 0 || this.escaping || this.over) return;
    const p = this.p;
    this.hurtT = 1.4;
    this.events.push({ t: "hurt", kind: tr.kind, id: tr.id });
    this.noise(p.x, p.y, 5);
    if (this.immortal) return;
    this.trapHits++;
    p.hearts--;
    p.searching = -1;
    // knocked back off it
    if (tr.kind !== "gate") {
      let nx = p.x - (tr.x + 0.5), ny = p.y - (tr.y + 0.5);
      if (tr.kind === "blade") { if (tr.ax === 0) { nx = 0; ny = -Math.sign(tr.v) || 1; } else { nx = -Math.sign(tr.v) || 1; ny = 0; } }
      if (tr.kind === "plate") { if (tr.ax === 0) { nx = 0; ny = Math.sign(tr.b - tr.a); } else { nx = Math.sign(tr.b - tr.a); ny = 0; } }
      const l = Math.hypot(nx, ny);
      if (l < 0.05) { nx = Math.sin(p.yaw); ny = Math.cos(p.yaw); } else { nx /= l; ny /= l; }
      p.x += nx * 0.5; p.y += ny * 0.5; p.vx = nx * 2; p.vy = ny * 2;
      this.collide(p, R_P, this.solidP);
    }
    if (p.hearts <= 0) { this.over = "fail"; this.failWhy = TRAP_FAIL[tr.kind]; }
  }

  // ---------------------------------------------------------------- the creatures
  private speedOf(c: Creature, run: boolean) {
    const d = this.def, a = 1 - this.assist * 0.15;
    let v = run ? d.rush : d.walk;
    if (c.kind === "gnawer") v *= run ? 1.02 : 0.8;
    if (c.kind === "knight") v = (1.9 + Math.min(1, d.d) * 2.1) * a;
    if (c.elder) v *= 1.08;
    return v * a;
  }
  private catchR(c: Creature) { return c.kind === "knight" ? 0.72 : c.elder ? 0.95 : 0.82; }
  private goTo(c: Creature, x: number, y: number) {
    const i = this.tileAt(x, y);
    if (i < 0) return;
    c.gx = x; c.gy = y; c.goal = i;
  }
  private field(c: Creature) {
    if (c.goal === c.dfGoal && c.dfT > 0) return;
    const h = this.h, sol = this.solidC(c);
    const W = h.W;
    bfs(h.W, h.H, (i) => {
      const t = h.t[i];
      if (t === WALL || h.block[i]) return false;
      if (t === DOOR) { const d = h.doors[h.doorAt[i] - 1]; if (d.barred || d.exit || this.gateDown(d)) return false; if (c.kind === "knight") return d.open >= 0.8 && d.lock < 0; }
      return !sol(i % W, (i / W) | 0) || t === DOOR;
    }, c.goal, c.df, this.q);
    c.dfGoal = c.goal; c.dfT = c.kind === "knight" ? 0.3 : 0.5;
  }
  /** walk a creature along its distance field towards its goal */
  private walk(c: Creature, dt: number, v: number): boolean {
    const h = this.h, W = h.W;
    if (c.goal < 0) return true;
    this.field(c);
    c.dfT -= dt;
    const ci = this.tileAt(c.x, c.y);
    if (ci < 0 || c.df[ci] < 0) { c.goal = -1; return true; }
    let tx: number, ty: number;
    if (c.df[ci] === 0) {
      // the last bit to the goal point (kept off the tile's edges, where a closed door or a wall would stop its body short)
      c.doorWait = 0;
      const gx0 = ci % W, gy0 = (ci / W) | 0;
      tx = clamp(c.gx, gx0 + 0.34, gx0 + 0.66); ty = clamp(c.gy, gy0 + 0.34, gy0 + 0.66);
      if (Math.hypot(tx - c.x, ty - c.y) < 0.15) return true;
    }
    else {
      // follow the descent a few tiles ahead while the way is clear
      let k = ci, aim = -1;
      for (let s = 0; s < 5; s++) {
        const x = k % W, y = (k / W) | 0, dk = c.df[k];
        let nx = -1;
        for (const [ddx, ddy] of DIRS) { const xx = x + ddx, yy = y + ddy; if (xx < 0 || yy < 0 || xx >= W || yy >= h.H) continue; const j = yy * W + xx; if (c.df[j] === dk - 1) { nx = j; break; } }
        if (nx < 0) break;
        if (s === 0) {
          // a closed door in the way
          if (h.t[nx] === DOOR) {
            const d = this.doorOf(nx)!;
            if (d.open < 0.8 && !(d.lock >= 0 && c.kind !== "knight")) {
              if (c.kind === "knight") { c.goal = -1; return true; }
              const dcx = d.x + 0.5, dcy = d.y + 0.5;
              if (Math.hypot(dcx - c.x, dcy - c.y) < 1.15) {
                c.doorWait += dt;
                c.yaw += angDiff(c.yaw, Math.atan2(-(dcx - c.x), -(dcy - c.y))) * Math.min(1, dt * 6);
                if (c.doorWait >= this.def.doorT * (c.kind === "gnawer" ? 0.5 : 1) * (1 + this.assist * 0.4)) { c.doorWait = 0; this.openDoor(d, c.i); }
                return false;
              }
            }
          }
          // not waiting at a door (any more): a wait left over from a door it turned away from must not hide it being stuck
          c.doorWait = 0;
          aim = nx;
        }
        const cx = (nx % W) + 0.5, cy = ((nx / W) | 0) + 0.5;
        if (s > 0 && !this.fatClear(c.x, c.y, cx, cy, c)) break;
        aim = nx; k = nx;
        if (c.df[nx] === 0) break;
      }
      if (aim < 0) { c.goal = -1; return true; }
      tx = (aim % W) + 0.5; ty = ((aim / W) | 0) + 0.5;
      if (c.df[aim] === 0) { tx = c.gx; ty = c.gy; }
    }
    const dx = tx - c.x, dy = ty - c.y, dl = Math.hypot(dx, dy) || 1;
    const step = Math.min(dl, v * dt);
    c.x += (dx / dl) * step; c.y += (dy / dl) * step;
    this.collide(c, R_C, this.solidC(c));
    c.yaw += angDiff(c.yaw, Math.atan2(-dx, -dy)) * Math.min(1, dt * 7);
    c.v = v; c.walkPh += step;
    return false;
  }
  private fatClear(x0: number, y0: number, x1: number, y1: number, c: Creature) {
    const s = this.solidC(c);
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * 0.28, ny = (dx / l) * 0.28;
    return clearLine(x0 + nx, y0 + ny, x1 + nx, y1 + ny, s) && clearLine(x0 - nx, y0 - ny, x1 - nx, y1 - ny, s);
  }
  /** can creature c see you right now? */
  private sees(c: Creature): boolean {
    const p = this.p;
    if (p.hidden >= 0 && c.sawHide !== p.hidden) return false;
    const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (c.kind === "gnawer") return d < 1.5;
    let R = 9.5 * this.def.sight * (1 - this.assist * 0.2) * (c.elder ? 1.15 : 1);
    const lit = this.litAt(p.x, p.y);
    if (p.light) R *= 1.22; else if (!lit) R *= 0.55;
    if (lit) R *= 1.15;
    if (p.mode === "sneak" || p.mode === "still") R *= 0.85;
    if (this.lightsOutT > 0 && !p.light) R *= 0.7;
    if (d > R) return false;
    if (d > 2.0) { const fx = -Math.sin(c.yaw), fy = -Math.cos(c.yaw); if ((dx * fx + dy * fy) / d < Math.cos(1.05)) return false; }
    return clearLine(c.x, c.y, p.x, p.y, this.sightSolid);
  }
  /** is the player looking at doll c (and can see it)? */
  private watched(c: Creature): boolean {
    const p = this.p;
    if (p.hidden >= 0) return false;
    const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy);
    if (d > 17) return false;
    const fx = -Math.sin(p.yaw), fy = -Math.cos(p.yaw);
    const cos = (dx * fx + dy * fy) / (d || 1);
    if (cos < Math.cos(this.viewHalf)) return false;
    const inBeam = p.light && cos > Math.cos(this.beamHalf * 1.1) && d < this.beamRange * 1.1;
    if (!(inBeam || this.litAt(c.x, c.y) || d < 2.4)) return false;
    return clearLine(p.x, p.y, c.x, c.y, this.sightSolid);
  }
  private randomGoal(c: Creature) {
    const h = this.h, r = this.r;
    let rid: number;
    const pr = this.roomOf(this.p.x, this.p.y);
    // the halls draws it towards you when it hasn't found you in a while
    const pull = clamp((c.calm - (22 - this.def.director * 12)) / 20, 0, 1) * this.def.director;
    if (pr >= 0 && this.woke && r.chance(0.04 + this.def.director * 0.14 + pull * 0.7)) rid = pr;
    else rid = r.int(0, h.rooms.length - 1);
    const rm = h.rooms[rid];
    for (let k = 0; k < 12; k++) {
      const x = rm.x + r.int(0, rm.w - 1), y = rm.y + r.int(0, rm.h - 1), i = y * h.W + x;
      if (h.block[i] || h.t[i] !== FLOOR) continue;
      this.goTo(c, x + 0.5, y + 0.5);
      if (rid === pr) c.calm *= 0.6;
      return;
    }
  }
  private updateCreature(c: Creature, dt: number) {
    const p = this.p;
    c.t -= dt;
    c.calm += dt;
    if (c.kind === "knight") { this.updateDoll(c, dt); return; }
    if (c.state === "wait") return;
    if (c.state === "flee") {
      // flared: it shrinks from the light and backs off into the dark until the glare wears off
      c.scare -= dt; c.sees = false; c.alert = Math.min(c.alert, 0.5);
      if (c.goal < 0 || this.walk(c, dt, this.speedOf(c, true) * 0.9)) this.fleeGoal(c);
      if (c.scare <= 0) { c.state = "patrol"; c.goal = -1; c.t = this.r.range(1, 2.5); c.calm = 0; c.alert = 0.2; }
      c.px = c.x; c.py = c.y;
      return;
    }
    // perception
    const see = this.sees(c);
    const wasChasing = c.state === "chase";
    if (see) {
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      const R = 9.5 * this.def.sight * (c.elder ? 1.3 : 1);
      const was = c.alert;
      c.alert = Math.min(1, c.alert + dt * (0.9 + 2.6 * clamp(1 - d / Math.max(1, R), 0, 1)) * (p.light ? 1.25 : 1) * (this.def.type === "chase" ? 3 : 0.42 + 0.58 * Math.min(1, this.def.d)) * (1 - this.assist * 0.3));
      if (was < 0.35 && c.alert >= 0.35 && c.state !== "chase") this.events.push({ t: "glimpse", i: c.i });
      c.lx = p.x; c.ly = p.y; c.lostT = 0; c.calm = 0;
      if (c.alert >= 1 && c.state !== "chase") { c.state = "chase"; c.lunge = 0.55; this.seenCount++; this.events.push({ t: "seen", i: c.i }); }
      else if (c.state !== "chase" && c.alert > 0.35) { c.state = "hunt"; this.goTo(c, p.x, p.y); }
    } else {
      c.alert = Math.max(0, c.alert - dt * (c.state === "chase" ? 0.12 : 0.3));
      c.lostT += dt;
    }
    c.sees = see;
    // hearing
    for (const n of this.noiseList) {
      const k = c.kind === "gnawer" ? 1.3 : 1;
      const d = Math.hypot(n.x - c.x, n.y - c.y);
      if (d > n.r * this.def.hear * k * (1 - this.assist * 0.2)) continue;
      if (c.state === "chase" && see) continue;
      c.calm = 0;
      const jit = c.kind === "gnawer" ? 0.3 : Math.min(2.5, d * 0.15);
      if (c.state !== "hunt" || this.r.chance(0.5)) {
        if (c.kind === "gnawer" && c.state !== "hunt") this.events.push({ t: "screech", i: c.i });
        else if (c.state === "patrol" || c.state === "search") this.events.push({ t: "heard", i: c.i });
      }
      c.state = c.kind === "gnawer" && d < 3.5 ? "chase" : "hunt";
      c.lx = n.x; c.ly = n.y;
      this.goTo(c, n.x + this.r.range(-jit, jit), n.y + this.r.range(-jit, jit));
      if (c.kind === "gnawer") c.lostT = 0;
    }
    // what it does
    switch (c.state) {
      case "patrol": {
        if (c.goal < 0) { if (c.t <= 0) this.randomGoal(c); else c.yaw += Math.sin(this.time * 1.3 + c.i) * dt * 0.8; }
        else if (this.walk(c, dt, this.speedOf(c, false))) { c.goal = -1; c.t = this.r.range(0.8, 2.6); }
        break;
      }
      case "hunt": {
        if (this.walk(c, dt, this.speedOf(c, false) * 1.35)) { c.state = "search"; c.t = this.r.range(3, 6); c.goal = -1; }
        break;
      }
      case "search": {
        // look around where it lost you; check the hiding place it saw you take
        if (c.sawHide >= 0 && p.hidden === c.sawHide) {
          const fr = this.frontOf(this.h.props[c.sawHide]);
          this.goTo(c, fr.x, fr.y);
          if (this.walk(c, dt, this.speedOf(c, true))) { this.caught(c); return; }
          break;
        }
        if (c.goal < 0 || this.walk(c, dt, this.speedOf(c, false) * 0.9)) {
          const a = this.r.range(0, Math.PI * 2), rr = this.r.range(1, 3.5);
          const nx = c.lx + Math.cos(a) * rr, ny = c.ly + Math.sin(a) * rr;
          const i = this.tileAt(nx, ny);
          if (i >= 0 && this.h.t[i] === FLOOR && !this.h.block[i]) this.goTo(c, nx, ny);
        }
        if (c.t <= 0) { c.state = "patrol"; c.goal = -1; c.t = 1; c.sawHide = -1; this.events.push({ t: "lost", i: c.i }); }
        break;
      }
      case "chase": {
        if (c.sawHide >= 0 && p.hidden === c.sawHide) { c.state = "search"; c.t = 8; break; }
        const lost = c.kind === "gnawer" ? c.lostT > 2.2 : c.lostT > 1.4;
        if (lost) {
          c.state = "hunt"; this.goTo(c, c.lx, c.ly);
          if (c.kind !== "gnawer") this.events.push({ t: "lost", i: c.i });
          break;
        }
        if (c.kind === "gnawer" && !see) this.goTo(c, c.lx, c.ly); else this.goTo(c, p.x, p.y);
        this.walk(c, dt, this.speedOf(c, true));
        if (this.r.chance(dt * 0.25)) this.events.push({ t: "growl", i: c.i });
        break;
      }
    }
    if (wasChasing && c.state !== "chase") c.alert = Math.min(c.alert, 0.6);
    // stuck? (wedged on a corner) pick another goal
    if (Math.hypot(c.x - c.px, c.y - c.py) < 0.002 && c.goal >= 0 && c.doorWait === 0) { c.stuck += dt; if (c.stuck > 1.5) { c.stuck = 0; c.goal = -1; c.dfT = 0; if (c.state === "patrol") c.t = 0; } } else c.stuck = 0;
    c.px = c.x; c.py = c.y;
    // caught? (bumping into one that hadn't noticed you turns it on you first)
    if (c.lunge > 0) c.lunge -= dt;
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < this.catchR(c) && (p.hidden < 0 || c.sawHide === p.hidden) && this.graceT <= 0) {
      if (c.state !== "chase" && c.state !== "search") { c.state = "chase"; c.alert = 1; c.lunge = 0.5; c.lx = p.x; c.ly = p.y; c.lostT = 0; this.seenCount++; this.events.push({ t: "seen", i: c.i }); }
      else if (c.lunge <= 0) this.caught(c);
    }
  }
  private updateDoll(c: Creature, dt: number) {
    const p = this.p;
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    const watched = this.watched(c);
    c.frozen = watched;
    if (c.state === "sleep") {
      // a doll wakes when you come near, or once you've seen it
      if (this.graceT <= 0 && (d < 6.5 || (watched && d < 11)) && this.cs.filter((x) => x.kind === "knight" && x.state === "stalk").length < 1) { c.state = "stalk"; c.t = 0.5; }
      return;
    }
    if (watched) {
      c.burst = 0; c.v = 0;
      // stare one down and walk right up to it: it slips back into the dark (and never blocks a corridor)
      if (d < 0.95) { this.sendAway(c); this.events.push({ t: "knight", i: c.i }); }
      return;
    }
    if (d > 22 && c.t <= 0) { c.state = "sleep"; return; }
    // turn your back and it moves, in little bursts
    c.burst += dt;
    if (c.burst > 0.75) { if (c.burst > 1.0) c.burst = 0; c.v = 0; return; }
    if (this.r.chance(dt * 2.2) && d < 12) this.events.push({ t: "knight", i: c.i });
    if (p.hidden >= 0) { c.goal = -1; return; }
    this.goTo(c, p.x, p.y);
    this.walk(c, dt, this.speedOf(c, true));
    if (d < this.catchR(c) && this.graceT <= 0) this.caught(c);
  }
  private caught(c: Creature) {
    if (this.caughtT > 0 || this.immortal) { if (this.immortal) { this.sendAway(c); } return; }
    const p = this.p;
    this.catches++;
    p.hearts--;
    this.caughtBy = c.i;
    c.state = "grab";
    this.events.push({ t: "caught", i: c.i });
    p.searching = -1;
    if (p.hearts <= 0) { this.over = "fail"; this.failWhy = `${c.kind === "knight" ? "A Hollow Knight" : c.kind === "gnawer" ? "The Gnawer" : c.elder ? cap(this.def.bossName) : "The Gaoler"} took your last heart`; return; }
    this.caughtT = 1.9;
  }
  private sendAway(c: Creature) {
    const p = this.p, far = this.h.spawns.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) > 9);
    const pool = far.length ? far : this.h.spawns;
    const s = pool[this.r.int(0, pool.length - 1)];
    c.x = s.x; c.y = s.y; c.state = c.kind === "knight" ? "sleep" : "patrol"; c.goal = -1; c.alert = 0; c.sees = false; c.sawHide = -1; c.calm = 0; c.scare = 0;
  }
  private respawn() {
    const p = this.p, h = this.h;
    p.x = h.start.x; p.y = h.start.y; p.yaw = h.start.yaw; p.pitch = 0; p.vx = p.vy = 0; p.hidden = -1; p.searching = -1;
    p.stamina = 1; p.tired = false;
    // every creature goes back to the far rooms; a short breather
    const far = h.spawns.slice().sort((a, b) => Math.hypot(b.x - p.x, b.y - p.y) - Math.hypot(a.x - p.x, a.y - p.y));
    this.cs.forEach((c, k) => {
      const s = c.kind === "knight" ? { x: c.sx, y: c.sy } : far[k % Math.max(1, Math.ceil(far.length / 2))];
      c.x = s.x; c.y = s.y; c.state = c.kind === "knight" ? "sleep" : this.woke ? "patrol" : "wait"; c.goal = -1; c.alert = 0; c.sees = false; c.sawHide = -1; c.calm = 0; c.t = 2; c.scare = 0;
    });
    if (this.def.type === "chase") { const sp = this.chaseSpawn(); for (const c of this.cs) if (c.kind !== "knight") { c.x = sp.x; c.y = sp.y; c.state = "chase"; c.lostT = 0; c.alert = 1; } }
    this.graceT = this.def.type === "chase" ? 1.2 : 4;
    this.caughtBy = -1;
  }

  // ---------------------------------------------------------------- the autopilot (title screen, previews, the sweep)
  private botField(goal: number) {
    if (goal === this.botDfGoal && this.botDfT > 0) return;
    const h = this.h, p = this.p, pi = this.tileAt(p.x, p.y);
    // around the traps when there's another way, else through them
    const pass = (avoid: boolean) => (i: number) => {
      const t = h.t[i];
      if (t === WALL || h.block[i]) return false;
      if (avoid && i !== pi && h.trapAt[i] && h.traps[h.trapAt[i] - 1].kind !== "gate") return false;
      if (t === DOOR) { const d = h.doors[h.doorAt[i] - 1]; if (d.barred || this.gateDown(d)) return false; if (d.exit) return this.sealOpen && (d.lock < 0 || p.keys[d.lock]); if (d.lock >= 0) return p.keys[d.lock]; }
      return true;
    };
    bfs(h.W, h.H, pass(true), goal, this.botDf, this.q);
    if (h.traps.length && pi >= 0 && this.botDf[pi] < 0) bfs(h.W, h.H, pass(false), goal, this.botDf, this.q);
    this.botDfGoal = goal; this.botDfT = 0.4;
  }
  private botCareful = true; private botCarefulT = 0;
  private botLine = (tx: number, ty: number) => {
    if (this.solidP(tx, ty)) return true;
    const h = this.h, i = ty * h.W + tx, k = h.trapAt[i];
    return k > 0 && h.traps[k - 1].kind !== "gate" && this.tileAt(this.p.x, this.p.y) !== i;
  };
  /** should it hold back before stepping onto this tile? (spikes about to rise, a blade about to swing through, a gate about to drop) */
  private trapWait(i: number, fleeing: boolean): boolean {
    const h = this.h;
    if (i < 0 || !h.trapAt[i] || !this.botCareful) return false;
    const tr = h.traps[h.trapAt[i] - 1];
    switch (tr.kind) {
      case "gate": return tr.st === 1 || tr.st === 2 || (tr.st === 3 && tr.v > 0.3);
      case "spike": { if (fleeing) return false; const T = this.spikeTimes(), c = (this.time + tr.ph) % tr.per; return c > tr.per - T.up - T.warn - 0.75; }
      case "blade": {
        if (fleeing) return false;
        const u = (((this.time + tr.ph) / tr.per) * Math.PI * 2) % Math.PI;
        if (u < 0.31 || u > Math.PI - 0.31) return true;
        return ((Math.PI - 0.31 - u) / (Math.PI * 2)) * tr.per < 0.62;
      }
      default: return false;
    }
  }
  private reach(i: number) { this.botField(i); const pi = this.tileAt(this.p.x, this.p.y); return pi >= 0 && this.botDf[pi] >= 0; }
  private bot(dt: number) {
    const p = this.p, h = this.h, sk = this.autoSkill, W = h.W;
    this.botT -= dt; this.botDfT -= dt; this.botReact -= dt; this.botLook -= dt;
    this.mx = 0; this.my = 0; this.runOn = false; this.sneakOn = false;
    if (this.caughtT > 0 || this.escaping) return;
    const pi = this.tileAt(p.x, p.y);
    const rmNow = this.roomOf(p.x, p.y);
    if (rmNow >= 0) this.botVisited.add(rmNow);
    // what it can see from here: things in this room, in reach of its light
    for (const it of h.items) if (!it.taken && it.prop < 0 && !this.botSeen.has(it.id)) {
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d < (p.light || this.litAt(it.x, it.y) ? 9 : 3) && clearLine(p.x, p.y, it.x, it.y, this.sightSolid)) this.botSeen.add(it.id);
    }
    // the threat
    let threat: Creature | null = null, td = 1e9;
    for (const c of this.cs) {
      if (c.state === "wait" || c.state === "flee") continue;
      const d = Math.hypot(c.x - p.x, c.y - p.y);
      const visible = d < (p.light ? 9 : 5) && clearLine(p.x, p.y, c.x, c.y, this.sightSolid);
      const hunting = c.kind === "knight" ? c.state === "stalk" && d < 9 : c.state === "chase" || ((c.state === "hunt" || c.state === "search") && d < 7) || (visible && d < 5.5 && this.autoSkill > 0.3);
      if (hunting && d < td) { td = d; threat = c; }
    }
    // use the Omen now and then
    if (this.senseCd <= 0 && this.r.chance(dt * (0.25 + sk * 0.5))) this.sense();
    this.botCarefulT -= dt;
    if (this.botCarefulT <= 0) { this.botCarefulT = 1.5; this.botCareful = this.r.chance(0.55 + sk * 0.45); }
    // flare the lantern at what's about to grab it
    if (threat && p.hidden < 0 && this.canFlare()) {
      const close = threat.kind === "knight" ? td < 2.2 : td < 2.4 + sk * 1.4 && (threat.state === "chase" || threat.state === "hunt");
      if (close && this.r.chance(dt * (1.5 + sk * 7))) this.flare();
    }
    if (p.battery < 0.25 && this.litAt(p.x, p.y) && p.light) this.toggleLight(false);
    if (!p.light && p.battery > 0.05 && (!this.litAt(p.x, p.y) || p.battery > 0.6)) this.toggleLight(true);
    // hiding: stay until it's gone
    if (p.hidden >= 0) {
      this.botHideT -= dt;
      const near = this.cs.some((c) => c.kind !== "knight" && (c.state === "chase" || c.state === "hunt" || c.state === "search") && Math.hypot(c.x - p.x, c.y - p.y) < 9);
      if ((!near && this.botHideT <= 0) || this.botHideT < -14) this.act();
      return;
    }
    if (p.searching >= 0) return;
    // dolls: turn round and stare it down — and keep going, walking backwards or sideways while it's close
    let faceDoll: number | null = null;
    if (threat && threat.kind === "knight" && this.botStuckT <= 3) {
      const dx = threat.x - p.x, dy = threat.y - p.y;
      const want = Math.atan2(-dx, -dy);
      if (this.botLook > -0.6 * sk || td < 3.5) {
        p.yaw += angDiff(p.yaw, want) * Math.min(1, dt * (4 + sk * 6));
        if (this.botLook <= -1.4) this.botLook = 1.2 + (1 - sk) * 1.5;
        if (td < 4) faceDoll = want;
      }
    }
    const fleeing = threat && threat.kind !== "knight" && (threat.state === "chase" ? td < 12 : td < 5.5);
    if (fleeing && this.botReact <= 0) {
      this.botReact = 0.25 + (1 - sk) * 0.6;
      // hide if it lost sight of us and a hiding place is close
      if (!threat!.sees && threat!.kind === "gaoler") {
        const c = this.context();
        if (c && c.k === "hide") { this.act(); this.botHideT = 3 + this.r.range(0, 3); return; }
      }
      // run to the reachable tile that puts the most distance between us
      this.field(threat!);
      bfs(h.W, h.H, (i) => !this.solidP(i % W, (i / W) | 0) || h.t[i] === DOOR && !this.doorOf(i)!.barred && !this.doorOf(i)!.exit && (this.doorOf(i)!.lock < 0 || p.keys[this.doorOf(i)!.lock]), pi, this.tmp, this.q, 14);
      let best = -1, bs = -1e9;
      const cdf = (i: number) => { const v = threat!.df[i]; return v < 0 ? 0 : v; };
      for (let i = 0; i < this.N; i++) {
        const md = this.tmp[i]; if (md < 2) continue;
        const cd = Math.hypot((i % W) + 0.5 - threat!.x, ((i / W) | 0) + 0.5 - threat!.y);
        const s = cd * 1.2 - md * 0.45 + (h.t[i] === DOOR ? 1.5 : 0) + cdf(i) * 0.1;
        if (s > bs) { bs = s; best = i; }
      }
      this.botGoal = best >= 0 ? best : this.botGoal;
    }
    // shut the door behind us when it's chasing
    if (fleeing && td > 2.5) { const c = this.context(); if (c && c.k === "close") { this.act(); } }
    if (!fleeing) {
      // chores
      if (this.botT <= 0 || this.botGoal < 0) this.botPlan();
      const c = this.context();
      if (c && c.k === "search" && this.botGoalProp === c.id) { this.act(); this.botGoalProp = -1; this.botGoal = -1; this.botStuckT = 0; return; }
      if (this.nearKeypad() && this.p.notes.every(Boolean) && !this.botCode && this.p.hidden < 0 && this.p.searching < 0) { this.botCode = true; this.enterCode(h.code.dig); return; }
    }
    if (this.botGoal < 0) return;
    // walk the field towards the goal
    this.botField(this.botGoal);
    if (pi < 0 || this.botDf[pi] < 0) { this.botGoal = -1; this.botT = 0; return; }
    let aimI = pi;
    if (this.botDf[pi] > 0) {
      let k = pi;
      for (let s = 0; s < 4; s++) {
        const x = k % W, y = (k / W) | 0;
        let nx = -1;
        for (const [ddx, ddy] of DIRS) { const xx = x + ddx, yy = y + ddy; if (xx < 0 || yy < 0 || xx >= W || yy >= h.H) continue; const j = yy * W + xx; if (this.botDf[j] === this.botDf[k] - 1) { nx = j; break; } }
        if (nx < 0) break;
        // (never a short cut across a trap: it aims at a trap tile only when the way itself runs over it)
        if (s > 0 && (h.trapAt[nx] || !clearLine(p.x, p.y, (nx % W) + 0.5, ((nx / W) | 0) + 0.5, this.botLine))) break;
        aimI = nx; k = nx;
        if (this.botDf[nx] === 0) break;
      }
    }
    // the next tile on the way: a trap there? time it
    let nextI = -1;
    if (this.botDf[pi] > 0) {
      const x = pi % W, y = (pi / W) | 0;
      for (const [ddx, ddy] of DIRS) { const xx = x + ddx, yy = y + ddy; if (xx < 0 || yy < 0 || xx >= W || yy >= h.H) continue; const j = yy * W + xx; if (this.botDf[j] === this.botDf[pi] - 1) { nextI = j; break; } }
    }
    if (this.trapWait(nextI, !!fleeing)) {
      const tx = (nextI % W) + 0.5, ty = ((nextI / W) | 0) + 0.5;
      p.yaw += angDiff(p.yaw, Math.atan2(-(tx - p.x), -(ty - p.y))) * Math.min(1, dt * 6);
      return;
    }
    const overTrap = (nextI >= 0 && h.trapAt[nextI] > 0) || (pi >= 0 && h.trapAt[pi] > 0);
    let ax = (aimI % W) + 0.5, ay = ((aimI / W) | 0) + 0.5;
    if (aimI === pi && this.botGoalXY) { ax = this.botGoalXY.x; ay = this.botGoalXY.y; }
    const dx = ax - p.x, dy = ay - p.y, dl = Math.hypot(dx, dy);
    // at the thing it came to search: look at it (a person turns to search, even with something across the room)
    // (a Static staring it out can't keep it there for ever: after a few seconds it turns its back and searches anyway)
    const stared = threat !== null && threat.kind === "knight" && td < 3.5;
    if (this.botGoalProp >= 0 && dl < 0.4 && this.botDf[pi] === 0) this.botStuckT += stared ? dt : 0; else this.botStuckT = 0;
    if (this.botGoalProp >= 0 && dl < 0.4 && this.botDf[pi] === 0 && (!stared || this.botStuckT > 3)) {
      const pr = h.props.find((q) => q.id === this.botGoalProp);
      if (pr) p.yaw += angDiff(p.yaw, Math.atan2(-(pr.x + 0.5 - p.x), -(pr.y + 0.5 - p.y))) * Math.min(1, dt * 8);
    }
    if (dl < 0.12 && this.botDf[pi] === 0) { this.botGoal = -1; this.botT = 0; return; }
    // a person turns their head to where they're going (with a little wobble)
    const want = Math.atan2(-dx, -dy) + Math.sin(this.time * 1.7) * 0.12 * (1 - sk);
    if (faceDoll === null) p.yaw += angDiff(p.yaw, want) * Math.min(1, dt * (5 + sk * 5));
    const off = angDiff(p.yaw, Math.atan2(-dx, -dy));
    const gnawerNear = this.cs.some((c) => c.kind === "gnawer" && Math.hypot(c.x - p.x, c.y - p.y) < 9 && c.state !== "chase");
    const gaolerNear = this.cs.some((c) => c.kind === "gaoler" && c.state !== "chase" && Math.hypot(c.x - p.x, c.y - p.y) < 7);
    const sp = fleeing || this.def.type === "chase" || (overTrap && this.botCareful && !p.tired) ? 1 : gnawerNear && sk > 0.4 ? 0.4 : gaolerNear && sk > 0.6 ? 0.45 : 0.85;
    this.my = Math.cos(off) * sp; this.mx = -Math.sin(off) * sp * 0.6;
    if (sp >= 1) this.runOn = true;
    if (faceDoll !== null) { this.my = Math.cos(off) * 0.6; this.mx = -Math.sin(off) * 0.6; this.runOn = false; return; }
    if (Math.abs(off) > 1.2) { this.my *= 0.2; this.mx *= 0.2; }
  }
  private botGoalProp = -1;
  private botStuckT = 0;
  private botGoalXY: { x: number; y: number } | null = null;
  private setBotGoal(x: number, y: number, prop = -1) { this.botGoal = this.tileAt(x, y); this.botGoalXY = { x, y }; this.botGoalProp = prop; this.botT = 3; }
  private botPlan() {
    const p = this.p, h = this.h;
    this.botT = 2.5;
    // the way out, when it's open
    const ed = h.doors[h.exitDoor];
    const keyOk = ed.lock < 0 || p.keys[ed.lock];
    if (this.sealOpen && keyOk) { this.setBotGoal(h.exitIn.x + 0.5, h.exitIn.y + 0.5); this.botGoal = h.exitDoor >= 0 ? ed.y * h.W + ed.x : this.botGoal; this.botGoalXY = null; return; }
    // carrying fuses or masks: to the box / the altar once they're all found
    if (h.seal.kind === "fusebox" && p.fuses > 0 && p.fuses + p.fusesIn >= this.def.fuses) { this.setBotGoal(h.seal.x + 0.5, h.seal.y + 0.5); return; }
    if (h.seal.kind === "altar" && p.masks > 0 && p.masks + p.masksIn >= this.def.masks) { this.setBotGoal(h.seal.x + 0.5, h.seal.y + 0.5); return; }
    if (h.seal.kind === "keypad" && p.notes.every(Boolean) && !this.codeDone) { this.setBotGoal(h.seal.x + 0.5, h.seal.y + 0.5); return; }
    // unlit candelabras it has seen
    let best: { x: number; y: number; prop: number } | null = null, bd = 1e9;
    const consider = (x: number, y: number, prop = -1) => {
      const i = this.tileAt(x, y); if (i < 0 || !this.reach(i)) return;
      const pi = this.tileAt(p.x, p.y); const d = this.botDf[pi];
      if (d >= 0 && d < bd) { bd = d; best = { x, y, prop }; }
    };
    if (this.def.candles > 0) for (const pr of h.props) if (pr.kind === "candelabra" && pr.lamp >= 0 && h.lamps[pr.lamp].ritual && !h.lamps[pr.lamp].on && (this.botVisited.has(pr.room) || this.botCandles.has(pr.id))) { const fr = this.candleSpot.get(pr.id) ?? this.frontOf(pr); consider(fr.x, fr.y); }
    for (const id of this.wanted()) {
      const it = h.items[id];
      if (!(this.botSeen.has(id) || this.botKnown.has(id))) continue;
      if (it.prop >= 0) { const pr = h.props[it.prop]; if (!pr.searched) { const fr = this.frontOf(pr); consider(fr.x, fr.y, pr.id); } }
      else consider(it.x, it.y);
    }
    if (best) { const b = best as { x: number; y: number; prop: number }; this.setBotGoal(b.x, b.y, b.prop); return; }
    // search a container in this room it hasn't looked in (if it still needs things)
    const rm = this.roomOf(p.x, p.y);
    if (this.wanted().length && rm >= 0) {
      const box = h.props.find((pr) => pr.room === rm && pr.search && !pr.searched && this.r.chance(0.35 + this.autoSkill * 0.4));
      if (box) { const fr = this.frontOf(box); this.setBotGoal(fr.x, fr.y, box.id); return; }
    }
    // survive: keep moving between rooms away from the creatures
    // explore: the nearest room it hasn't been in
    let target = -1, tdist = 1e9;
    const pi = this.tileAt(p.x, p.y);
    this.botField(pi);
    for (const r2 of h.rooms) {
      if (this.botVisited.has(r2.id) && this.def.type !== "survive") continue;
      const cx = Math.floor(r2.x + r2.w / 2), cy = Math.floor(r2.y + r2.h / 2);
      let ci = cy * h.W + cx;
      if (h.block[ci]) { let ok = false; for (let yy = r2.y; yy < r2.y + r2.h && !ok; yy++) for (let xx = r2.x; xx < r2.x + r2.w; xx++) if (!h.block[yy * h.W + xx]) { ci = yy * h.W + xx; ok = true; break; } }
      const d = this.botDf[ci];
      if (d < 0) continue;
      const danger = this.cs.reduce((s, c) => s + (c.kind !== "knight" && Math.hypot(c.x - cx, c.y - cy) < 6 ? 12 : 0), 0);
      // (it keeps to the room it set out for, unless another is clearly better: no dithering between two)
      const score = d + danger + (this.botVisited.has(r2.id) ? 25 : 0) + this.r.range(0, 4) - (ci === this.botGoal ? 8 : 0);
      if (score < tdist) { tdist = score; target = ci; }
    }
    if (target >= 0) { this.botGoal = target; this.botGoalXY = null; this.botGoalProp = -1; return; }
    // everything seen: forget the visits and look again (things inside drawers)
    this.botVisited.clear();
  }
}
