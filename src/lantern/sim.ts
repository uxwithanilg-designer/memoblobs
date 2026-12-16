// Lanternlost — the simulation: you, your lantern, what walks the halls, the floor's hazards and what the stage asks.
// You walk where you push the stick (a little: a silent sneak; all the way with SPRINT held: a loud run that tires
// you), and your lantern throws a cone of light the way you face (a small glow all round you). Its battery runs down;
// batteries fill it. Things in the halls see you down straight lines (further when you carry light, not through walls),
// hear you run, and chase: break the line of sight, hide in a cabinet (unless it saw you climb in), or burn a flare —
// a flash that stuns everything near and wakes everything far. Each kind is its own problem: the Hummer walks and
// hunts, the Grinner moves only when your light is off it (walk right up to it and it melts away), the blind Skitter
// hears, the Mimic pretends to be a glimmer, the Drifter floats through walls towards you (your light pushes it
// back), your Echo walks your path a few seconds behind, Watchers in the walls call everything to you, Howlers hunt
// in tiring pairs and the Warden charges in straight lines. Caught: a heart gone and you wake at the last safe lamp you
// passed. Out of hearts: the stage starts over. The autopilot (title screen, previews and the balance sweep) plays
// the same rules.
import { Rng, angDiff, clamp, hash } from "./core";
import { DOOR, FLOOR, WALL, WATER, buildLevel, type Haz, type Item, type Level, type Pt } from "./level";
import { DIRS, bfs, clearLine } from "./path";
import type { StageDef } from "./stages";
import type { MonKind } from "./worlds";

export type Mode = "still" | "sneak" | "walk" | "run";
export interface Player {
  x: number; y: number; vx: number; vy: number; face: number; mode: Mode;
  stamina: number; tired: boolean; hearts: number; battery: number; flares: number;
  hidden: number; hurtT: number;
  glimmers: number; keys: boolean[]; fuses: number; fusesIn: number; tokens: number; beacon: number; breakers: boolean[]; brk: number; brkT: number;
  safe: number; slide: number; stepT: number;
}
export type MState = "wait" | "patrol" | "hunt" | "search" | "chase" | "stun" | "rest" | "disguise" | "wind" | "charge" | "dazed" | "grab";
export interface Mon {
  i: number; kind: MonKind; x: number; y: number; sx: number; sy: number; face: number; state: MState; t: number;
  goal: number; gx: number; gy: number; df: Int32Array; dfGoal: number; dfT: number;
  alert: number; lx: number; ly: number; lostT: number; calm: number; sawHide: number; stunT: number; v: number; walkPh: number; sees: boolean; stuck: number; px: number; py: number;
  frozen: boolean; tire: number; ang: number; sweep: number; blindT: number; seeT: number; cdx: number; cdy: number; cT: number; lunge: number;
}
export type Ev =
  | { t: "step"; run: boolean; floor: "water" | "slip" | "dry" }
  | { t: "pick"; id: number; kind: Item["kind"]; idx: number }
  | { t: "door"; key: number }
  | { t: "locked"; key: number }
  | { t: "hide" } | { t: "unhide" }
  | { t: "seen"; i: number } | { t: "heard"; i: number } | { t: "lost"; i: number } | { t: "growl"; i: number } | { t: "glimpse"; i: number }
  | { t: "reveal"; i: number }
  | { t: "caught"; i: number }
  | { t: "hurt"; k: Haz["kind"] }
  | { t: "flare"; n: number }
  | { t: "open" } | { t: "escape" }
  | { t: "fuseIn"; left: number } | { t: "power" }
  | { t: "beacon"; k: number; left: number }
  | { t: "breaker"; k: number; left: number } | { t: "breaking"; k: number }
  | { t: "alarm"; i: number }
  | { t: "shiftWarn" } | { t: "shift" }
  | { t: "trainWarn"; id: number } | { t: "train"; id: number }
  | { t: "battery"; k: "low" | "dead" }
  | { t: "tired" } | { t: "safe"; k: number }
  | { t: "charge"; i: number } | { t: "slam"; i: number }
  | { t: "melt"; i: number } | { t: "mimic"; i: number } | { t: "rest"; i: number }
  | { t: "wake" } | { t: "hold" };

export interface SimOpts { hearts: number; assist: number; range?: number; cone?: number; battery?: number; flares?: number; drainK?: number }
const R_P = 0.28, R_M = 0.3;
const SPEED: Record<Mode, number> = { still: 0, sneak: 1.35, walk: 2.7, run: 4.5 };
const LOUD: Record<Mode, number> = { still: 0, sneak: 0.9, walk: 3.6, run: 8.5 };

export class Sim {
  readonly def: StageDef;
  readonly L: Level;
  readonly p: Player;
  readonly ms: Mon[] = [];
  readonly events: Ev[] = [];
  readonly r: Rng;
  readonly W: number; readonly H: number; readonly N: number;
  time = 0;
  over: "win" | "fail" | null = null;
  failWhy = "";
  escaping = false;
  open = false;
  catches = 0; seenCount = 0; hidesUsed = 0; flaresUsed = 0; hurts = 0;
  /** input: stick (x right, y down, -1..1), sprint held */
  mx = 0; my = 0; runOn = false;
  auto = false; immortal = false; autoSkill = 1;
  readonly assist: number;
  private drainK = 1;
  /** the lantern: cone half-angle, reach (tiles) at full battery */
  coneHalf = 0.62; range = 6.4;
  /** tiles you've seen (for the map and the autopilot) */
  readonly seen: Uint8Array;
  caughtT = 0; caughtBy = -1;
  graceT: number;
  woke = false;
  powerOn = true;
  flareT = 0;
  shiftPhase = 0; shiftT = 0; shiftWarned = false;
  /** the echo's record of where you walked */
  private trail: number[] = []; private trailT = 0; private echoClock = 0;
  private noiseList: { x: number; y: number; r: number }[] = [];
  private q: Int32Array; private tmp: Int32Array;
  private seenT = 0;
  private lowWarned = false; private deadWarned = false;
  private revealed = new Set<MonKind>();

  constructor(def: StageDef, o: SimOpts) {
    this.def = def;
    this.L = buildLevel(def);
    const L = this.L;
    this.W = L.W; this.H = L.H; this.N = L.W * L.H;
    this.r = new Rng(hash(def.seed, 0x51));
    this.assist = o.assist;
    this.q = new Int32Array(this.N); this.tmp = new Int32Array(this.N);
    this.seen = new Uint8Array(this.N);
    this.range = (o.range ?? 6.4) * (1 + o.assist * 0.1);
    this.coneHalf = o.cone ?? 0.62;
    this.drainK = o.drainK ?? 1;
    this.p = {
      x: L.start.x, y: L.start.y, vx: 0, vy: 0, face: -Math.PI / 2, mode: "still",
      stamina: 1, tired: false, hearts: clamp(o.hearts + (o.assist > 0.5 ? 1 : 0) + (def.type === "boss" ? 1 : 0), 1, 5), battery: o.battery ?? 1, flares: Math.min(3, (o.flares ?? 1) + (o.assist > 0.3 ? 1 : 0)),
      hidden: -1, hurtT: 0, glimmers: 0, keys: Array(L.keys).fill(false), fuses: 0, fusesIn: 0, tokens: 0, beacon: 0, breakers: Array(L.breakers.length).fill(false), brk: -1, brkT: 0,
      safe: 0, slide: 0, stepT: 0,
    };
    this.graceT = def.grace;
    this.powerOn = def.type !== "blackout";
    this.open = def.type === "chase" || (def.type === "keys" && this.L.keys === 0);
    this.shiftT = def.shiftT;
    this.spawn();
  }

  // ---------------------------------------------------------------- tiles
  tileAt(x: number, y: number) { const tx = Math.floor(x), ty = Math.floor(y); return tx < 0 || ty < 0 || tx >= this.W || ty >= this.H ? -1 : ty * this.W + tx; }
  private doorOpen(i: number) { const d = this.L.doors.find((q) => q.y * this.W + q.x === i); return !!d && d.open > 0.6; }
  /** walls, water, furniture, the lift and locked doors stop you */
  solidP = (tx: number, ty: number) => {
    if (tx < 0 || ty < 0 || tx >= this.W || ty >= this.H) return true;
    const i = ty * this.W + tx, t = this.L.t[i];
    if (t === WALL || t === WATER) return true;
    if (t === DOOR) return !this.doorOpen(i);
    return this.L.block[i] > 0;
  };
  /** what blocks sight: walls, tall furniture, closed doors */
  opaque = (tx: number, ty: number) => {
    if (tx < 0 || ty < 0 || tx >= this.W || ty >= this.H) return true;
    const i = ty * this.W + tx, t = this.L.t[i];
    if (t === WALL) return true;
    if (t === DOOR) return !this.doorOpen(i);
    const b = this.L.block[i];
    return b > 0 && this.L.props[b - 1].tall;
  };
  private passM = (i: number) => { const t = this.L.t[i]; if (t === WALL || t === WATER || this.L.block[i]) return false; if (t === DOOR) return this.doorOpen(i); return true; };
  /** a lamp burns over this point (and isn't flickering off right now) */
  litAt(x: number, y: number) {
    if (!this.powerOn) return false;
    for (const l of this.L.lamps) {
      if (!l.on) continue;
      if (x < l.clip[0] || y < l.clip[1] || x > l.clip[2] || y > l.clip[3]) continue;
      if (Math.hypot(x - l.x, y - l.y) > l.r * 0.85) continue;
      if (l.flick > 0 && this.flickOff(l.flick, l.x + l.y)) continue;
      return true;
    }
    return false;
  }
  flickOff(k: number, seed: number) { const t = this.time * (2 + k * 3) + seed * 13.1; return Math.sin(t) * Math.sin(t * 2.37 + 1.3) > 1 - k * 0.32; }
  /** how far your lantern reaches now (a dying battery shrinks it) */
  reach() { const b = this.p.battery; return b <= 0 ? 1.6 : this.range * (0.55 + 0.45 * Math.min(1, b / 0.35)); }
  /** is this point inside your lantern's cone (or right next to you), with nothing in between? */
  inBeam(x: number, y: number, pad = 0) {
    const p = this.p;
    if (p.hidden >= 0) return false;
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    const R = this.reach();
    if (d > R + pad) return false;
    if (d > 0.9 + pad) { if (p.battery <= 0) return false; if (Math.abs(angDiff(p.face, Math.atan2(dy, dx))) > this.coneHalf + pad * 0.2) return false; }
    return clearLine(p.x, p.y, x, y, this.opaque);
  }

  // ---------------------------------------------------------------- what walks the halls
  private mk(kind: MonKind, x: number, y: number): Mon {
    return {
      i: this.ms.length, kind, x, y, sx: x, sy: y, face: this.r.range(0, Math.PI * 2), state: "wait", t: this.r.range(0, 2),
      goal: -1, gx: x, gy: y, df: new Int32Array(this.N), dfGoal: -2, dfT: 0, alert: 0, lx: x, ly: y, lostT: 0, calm: 0, sawHide: -1, stunT: 0, v: 0, walkPh: 0, sees: false, stuck: 0, px: x, py: y,
      frozen: false, tire: 1, ang: 0, sweep: 0, blindT: 0, seeT: 0, cdx: 0, cdy: 0, cT: 0, lunge: 0,
    };
  }
  private spawn() {
    const L = this.L, p = this.p;
    const far = L.spawns.slice().sort((a, b) => Math.hypot(b.x - p.x, b.y - p.y) - Math.hypot(a.x - p.x, a.y - p.y));
    let k = 0;
    const next = () => far[k++ % Math.max(1, far.length)] ?? { x: p.x + 8, y: p.y };
    // after a few tries the halls are kinder: packs and pairs come one fewer, and the last thing to join the floor stays away
    const kinds = this.def.mons.length;
    for (let mi = 0; mi < kinds; mi++) {
      const md = this.def.mons[mi];
      let count = md.count;
      if (this.assist >= 0.6 && count > 1 && md.kind !== "watcher") count--;
      if (this.assist >= 0.95 && kinds >= 3 && mi === kinds - 1 && this.def.type !== "boss") count = 0;
      for (let j = 0; j < count; j++) {
        if (md.kind === "watcher") { const w = this.watcherSpot(); if (w) { const m = this.mk("watcher", w.x, w.y); m.ang = w.a; m.face = w.a; m.state = "patrol"; m.sweep = this.r.range(0, 6); this.ms.push(m); } continue; }
        if (md.kind === "echo") { const m = this.mk("echo", p.x, p.y); m.state = "wait"; this.ms.push(m); continue; }
        if (md.kind === "mimic") { const s = this.mimicSpot(); const m = this.mk("mimic", s.x, s.y); m.state = "disguise"; this.ms.push(m); continue; }
        if (this.def.type === "chase") { const m = this.mk(md.kind, p.x, p.y); m.state = "wait"; this.ms.push(m); continue; }
        const s = next(), m = this.mk(md.kind, s.x, s.y);
        // a pair of howlers starts together
        if (md.kind === "howler" && j > 0) { const a = this.ms[this.ms.length - 1]; m.x = a.x; m.y = a.y; m.sx = a.sx; m.sy = a.sy; }
        this.ms.push(m);
      }
    }
  }
  /** a wall facing into a room, away from the start */
  private watcherSpot(): { x: number; y: number; a: number } | null {
    const L = this.L, W = this.W, p = this.p;
    for (let k = 0; k < 200; k++) {
      const c = L.cells[this.r.int(0, L.cells.length - 1)];
      if (c.hall) continue;
      const x = c.x0 + this.r.int(0, c.x1 - c.x0), y = c.y0 - 1;
      if (L.t[y * W + x] !== WALL || L.t[(y + 1) * W + x] !== FLOOR || L.block[(y + 1) * W + x]) continue;
      if (x === L.lift.x && y === L.lift.y) continue;
      if (Math.hypot(x - p.x, y - p.y) < 8) continue;
      if (this.ms.some((m) => m.kind === "watcher" && Math.hypot(m.x - x, m.y - y) < 6)) continue;
      return { x: x + 0.5, y: y + 0.95, a: Math.PI / 2 };
    }
    return null;
  }
  /** somewhere open in a room: never in a doorway or a corridor you'd have to squeeze past it in */
  private mimicSpot(): Pt {
    const L = this.L, W = this.W, H = this.H, p = this.p;
    const base = (i: number) => { const t = L.t[i]; return t !== WALL && t !== WATER && !L.block[i]; };
    const pi = this.tileAt(p.x, p.y);
    bfs(W, H, base, pi, this.tmp, this.q);
    let reach = 0; for (let i = 0; i < this.N; i++) if (this.tmp[i] >= 0) reach++;
    let fallback: Pt | null = null;
    for (let k = 0; k < 160; k++) {
      const x = this.r.int(1, W - 2), y = this.r.int(1, H - 2), i = y * W + x;
      if (L.t[i] !== FLOOR || L.block[i] || L.hazAt[i] || this.tmp[i] < 0) continue;
      if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 9) continue;
      if (L.items.some((it) => !it.taken && Math.hypot(it.x - x - 0.5, it.y - y - 0.5) < 2)) continue;
      if (this.ms.some((m) => m.kind === "mimic" && Math.hypot(m.x - x - 0.5, m.y - y - 0.5) < 5)) continue;
      fallback ??= { x: x + 0.5, y: y + 0.5 };
      // the tiles it would bite you on: everything else must still join up
      const near = (j: number) => Math.abs((j % W) - x) <= 1 && Math.abs(((j / W) | 0) - y) <= 1;
      let blocked = 0;
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (this.tmp[yy * W + xx] >= 0) blocked++;
      const q2 = new Int32Array(this.N);
      bfs(W, H, (j) => base(j) && !near(j), pi, q2, this.q);
      let got = 0; for (let j = 0; j < this.N; j++) if (q2[j] >= 0) got++;
      if (got < reach - blocked) continue;
      return { x: x + 0.5, y: y + 0.5 };
    }
    return fallback ?? { x: p.x + 9, y: p.y };
  }

  // ---------------------------------------------------------------- the step
  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    this.noiseList.length = 0;
    if (this.flareT > 0) this.flareT -= dt;
    if (this.caughtT > 0) { this.caughtT -= dt; if (this.caughtT <= 0) this.respawn(); return; }
    if (this.graceT > 0) { this.graceT -= dt; if (this.graceT <= 0) this.wake(); }
    if (!this.woke && this.def.n === 1 && (this.p.glimmers >= 1 || this.time > 30)) this.wake();
    if (this.auto) this.bot(dt);
    this.updatePlayer(dt);
    this.updateDoors(dt);
    this.updateHaz(dt);
    this.updateTask(dt);
    this.updateMons(dt);
    this.seenT -= dt;
    if (this.seenT <= 0) { this.seenT = 0.15; this.markSeen(); }
  }
  private wake() {
    if (this.woke) return;
    this.woke = true;
    for (const m of this.ms) {
      if (m.state !== "wait") continue;
      if (m.kind === "echo") continue;
      m.state = this.def.type === "chase" ? "chase" : "patrol";
      if (this.def.type === "chase") { m.alert = 1; m.lx = this.p.x; m.ly = this.p.y; this.events.push({ t: "seen", i: m.i }); }
    }
    this.events.push({ t: "wake" });
  }
  private noise(x: number, y: number, r: number) { this.noiseList.push({ x, y, r }); }

  private updatePlayer(dt: number) {
    const p = this.p, L = this.L;
    p.hurtT = Math.max(0, p.hurtT - dt);
    // the lantern
    if (!this.escaping) {
      const was = p.battery;
      p.battery = Math.max(0, p.battery - (this.def.drain * dt * (1 - this.assist * 0.35) * (this.powerOn ? 1 : 1.15)) / this.drainK);
      if (was > 0.2 && p.battery <= 0.2 && !this.lowWarned) { this.lowWarned = true; this.events.push({ t: "battery", k: "low" }); }
      if (was > 0 && p.battery <= 0 && !this.deadWarned) { this.deadWarned = true; this.events.push({ t: "battery", k: "dead" }); }
      if (p.battery > 0.3) { this.lowWarned = false; this.deadWarned = false; }
    }
    if (p.hidden >= 0) {
      p.vx = p.vy = 0; p.mode = "still";
      p.stamina = Math.min(1, p.stamina + dt * 0.3); if (p.tired && p.stamina > 0.35) p.tired = false;
      return;
    }
    if (this.escaping) return;
    let mx = this.mx, my = this.my;
    const m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; }
    const mag = Math.min(1, m);
    let mode: Mode = mag < 0.08 ? "still" : mag < 0.45 ? "sneak" : "walk";
    if (mode !== "still" && this.runOn && !p.tired && p.stamina > 0) mode = "run";
    p.mode = mode;
    if (mode === "run") { p.stamina -= dt * 0.2 * (1 - this.assist * 0.3) * (this.def.type === "chase" ? 0.45 : 1); if (p.stamina <= 0) { p.stamina = 0; p.tired = true; this.events.push({ t: "tired" }); } }
    else { p.stamina = Math.min(1, p.stamina + dt * (mode === "still" ? 0.3 : 0.18)); if (p.tired && p.stamina > 0.35) p.tired = false; }
    const sp = mode === "still" ? 0 : mode === "sneak" ? SPEED.sneak * Math.max(0.5, mag / 0.45) : SPEED[mode] * (mode === "walk" ? Math.max(0.75, mag) : 1) * (p.tired ? 0.9 : 1);
    if (mag > 0.08) p.face += angDiff(p.face, Math.atan2(my, mx)) * Math.min(1, dt * 14);
    // the floor: puddles slip, ice slides, belts carry
    const hi = L.hazAt[this.tileAt(p.x, p.y)] ?? 0, hz = hi ? L.haz[hi - 1] : null;
    const slip = hz?.kind === "ice" ? 0.12 : hz?.kind === "puddle" ? 0.35 : 1;
    const tx = mag > 0.08 ? (mx / (mag || 1)) * sp : 0, ty = mag > 0.08 ? (my / (mag || 1)) * sp : 0;
    const k = Math.min(1, dt * 14 * slip);
    p.vx += (tx - p.vx) * k; p.vy += (ty - p.vy) * k;
    let bx = 0, by = 0;
    if (hz?.kind === "conveyor") { const [dx, dy] = DIRS[hz.dir]; bx = dx * 1.7; by = dy * 1.7; }
    p.x += (p.vx + bx) * dt; p.y += (p.vy + by) * dt;
    this.collide(p, R_P, this.solidP);
    // steps (and their noise)
    const v = Math.hypot(p.vx, p.vy);
    if (v > 0.4) {
      p.stepT -= dt * v;
      if (p.stepT <= 0) { p.stepT = 0.72; this.events.push({ t: "step", run: mode === "run", floor: hz?.kind === "puddle" ? "water" : hz?.kind === "ice" ? "slip" : "dry" }); }
      this.noise(p.x, p.y, LOUD[mode] * (hz?.kind === "puddle" ? 1.4 : 1));
    }
    // safe lamps
    L.safes.forEach((s, k2) => { if (k2 !== p.safe && Math.hypot(s.x - p.x, s.y - p.y) < 1.2) { p.safe = k2; if (k2 > 0) this.events.push({ t: "safe", k: k2 }); } });
    // pickups
    for (const it of L.items) if (!it.taken && Math.hypot(it.x - p.x, it.y - p.y) < 0.62) this.take(it);
    // the doors that open for your cards
    for (const d of L.doors) if (d.open === 0 && Math.hypot(d.x + 0.5 - p.x, d.y + 0.5 - p.y) < 1.15 && !p.keys[d.key] && !this.lockedNote.has(d.key)) { this.lockedNote.add(d.key); this.events.push({ t: "locked", key: d.key }); }
    // the lift
    if (this.open && !this.escaping && Math.hypot(L.lift.px + 0.5 - p.x, L.lift.py + 0.4 - p.y) < 0.62) { this.escaping = true; this.events.push({ t: "escape" }); }
  }
  private lockedNote = new Set<number>();
  private collide(o: { x: number; y: number }, rad: number, solid: (tx: number, ty: number) => boolean) {
    for (let it = 0; it < 2; it++) {
      const tx = Math.floor(o.x), ty = Math.floor(o.y);
      for (let yy = ty - 1; yy <= ty + 1; yy++) for (let xx = tx - 1; xx <= tx + 1; xx++) {
        if (!solid(xx, yy)) continue;
        const cx = clamp(o.x, xx, xx + 1), cy = clamp(o.y, yy, yy + 1);
        const dx = o.x - cx, dy = o.y - cy, d = Math.hypot(dx, dy);
        if (d < rad) {
          if (d < 1e-5) { o.y += rad; continue; }
          const push = rad - d; o.x += (dx / d) * push; o.y += (dy / d) * push;
        }
      }
    }
  }
  private take(it: Item) {
    const p = this.p, d = this.def;
    switch (it.kind) {
      case "glimmer": p.glimmers++; break;
      case "key": p.keys[it.idx] = true; for (const dr of this.L.doors) if (dr.key === it.idx) dr.open = Math.max(dr.open, 0.01); this.events.push({ t: "door", key: it.idx }); this.noise(p.x, p.y, 3); if (p.keys.every(Boolean)) { it.taken = true; this.events.push({ t: "pick", id: it.id, kind: it.kind, idx: it.idx }); this.openLift(); return; } break;
      case "fuse": p.fuses++; break;
      case "battery": p.battery = Math.min(1, p.battery + 0.7); break;
      case "heart": if (p.hearts >= 5) return; p.hearts++; break;
      case "flare": if (p.flares >= 3) return; p.flares++; break;
      case "token": p.tokens++; break;
    }
    it.taken = true;
    this.events.push({ t: "pick", id: it.id, kind: it.kind, idx: it.idx });
    if (it.kind === "glimmer" && p.glimmers >= d.glimmers && !this.open) this.openLift();
  }
  private openLift() { if (this.open) return; this.open = true; this.events.push({ t: "open" }); }
  private updateDoors(dt: number) { for (const d of this.L.doors) if (d.open > 0 && d.open < 1) d.open = Math.min(1, d.open + dt * 1.8); }

  // ---------------------------------------------------------------- hazards
  private updateHaz(dt: number) {
    const p = this.p, L = this.L;
    for (const h of L.haz) {
      if (h.kind === "puddle" || h.kind === "ice" || h.kind === "conveyor") continue;
      const ph = (this.time + h.phase) % h.period;
      const wasOn = h.on, wasWarn = h.warn;
      if (h.kind === "train") {
        h.warn = ph > h.period - 1.7; h.on = ph < h.dur; h.t = h.on ? ph / h.dur : 0;
        if (h.warn && !wasWarn) this.events.push({ t: "trainWarn", id: h.id });
        if (h.on && !wasOn) this.events.push({ t: "train", id: h.id });
      } else { h.warn = ph > h.period - 0.8; h.on = ph < h.dur; }
      void dt;
      if (!h.on || p.hidden >= 0 || this.escaping || p.hurtT > 0 || this.caughtT > 0) continue;
      // a graze of a corner doesn't count: you have to be on it
      const pad = h.kind === "train" ? 0.25 : -0.12;
      if (p.x > h.x - pad && p.x < h.x + h.w + pad && p.y > h.y - pad && p.y < h.y + h.h + pad) this.hurt(h);
      // a train knocks things over too
      if (h.kind === "train") for (const m of this.ms) if (m.kind !== "drifter" && m.kind !== "watcher" && m.kind !== "echo" && m.state !== "stun" && m.x > h.x && m.x < h.x + h.w && m.y > h.y - 0.2 && m.y < h.y + h.h + 0.2) { m.state = "stun"; m.stunT = 2.5; }
    }
  }
  private hurt(h: Haz) {
    const p = this.p;
    this.hurts++;
    if (this.immortal) { p.hurtT = 1; return; }
    p.hearts--;
    p.hurtT = 2;
    this.events.push({ t: "hurt", k: h.kind });
    // knocked off it
    const cx = h.x + h.w / 2, cy = h.y + h.h / 2;
    let dx = p.x - cx, dy = p.y - cy;
    if (h.kind === "train") { dx = 0; dy = p.y < cy ? -1 : 1; }
    const dl = Math.hypot(dx, dy) || 1;
    p.vx = (dx / dl) * 6; p.vy = (dy / dl) * 6;
    for (let k = 0; k < 8; k++) { p.x += (dx / dl) * 0.1; p.y += (dy / dl) * 0.1; this.collide(p, R_P, this.solidP); }
    if (p.hearts <= 0) { this.over = "fail"; this.failWhy = h.kind === "train" ? "A train took your last heart" : h.kind === "steam" ? "The steam took your last heart" : "The sparks took your last heart"; }
  }

  // ---------------------------------------------------------------- the task
  private updateTask(dt: number) {
    const p = this.p, L = this.L, d = this.def;
    if (d.type === "blackout" && L.box && p.fuses > 0 && Math.hypot(L.box.x - p.x, L.box.y - p.y) < 1.1) {
      p.fusesIn += p.fuses; p.fuses = 0;
      const left = d.fuses - p.fusesIn;
      this.events.push({ t: "fuseIn", left: Math.max(0, left) });
      if (left <= 0 && !this.powerOn) { this.powerOn = true; for (const l of L.lamps) if (!l.dead || this.r.chance(0.5)) l.on = true; this.events.push({ t: "power" }); this.openLift(); }
    }
    if (d.type === "signal" && p.beacon < L.beacons.length) {
      const b = L.beacons[p.beacon];
      if (Math.hypot(b.x - p.x, b.y - p.y) < 1.0) { p.beacon++; this.events.push({ t: "beacon", k: p.beacon, left: L.beacons.length - p.beacon }); if (p.beacon >= L.beacons.length) this.openLift(); }
    }
    if (d.type === "boss") {
      let on = -1;
      L.breakers.forEach((b, k) => { if (!p.breakers[k] && p.hidden < 0 && Math.hypot(b.x - p.x, b.y - p.y) < 0.85) on = k; });
      if (on >= 0) {
        if (p.brk !== on) { p.brk = on; p.brkT = 0; }
        p.brkT += dt;
        this.noise(p.x, p.y, 7);
        if (Math.floor((p.brkT - dt) * 3) !== Math.floor(p.brkT * 3)) this.events.push({ t: "breaking", k: on });
        if (p.brkT >= 1.6) { p.breakers[on] = true; p.brk = -1; p.brkT = 0; const left = p.breakers.filter((x) => !x).length; this.events.push({ t: "breaker", k: on, left }); this.noise(p.x, p.y, 14); if (left === 0) this.openLift(); }
      } else { p.brk = -1; p.brkT = 0; }
    }
    if (d.type === "holdout" && !this.open && this.time >= d.hold) { this.events.push({ t: "hold" }); this.openLift(); }
    if (d.type === "shift") {
      this.shiftT -= dt;
      if (this.shiftT < 1.6 && !this.shiftWarned) { this.shiftWarned = true; this.events.push({ t: "shiftWarn" }); }
      if (this.shiftT <= 0) { this.shift(); this.shiftT = d.shiftT; this.shiftWarned = false; }
    }
    // the echo walks where you walked
    const echo = this.ms.find((m) => m.kind === "echo");
    if (echo && !this.escaping) {
      this.trailT -= dt;
      if (this.trailT <= 0) { this.trailT = 1 / 20; this.trail.push(p.x, p.y); if (this.trail.length > 20 * 2 * 30) this.trail.splice(0, 2); }
    }
  }
  private shift() {
    const L = this.L, W = this.W, p = this.p;
    this.shiftPhase = 1 - this.shiftPhase;
    const closing = this.shiftPhase === 1 ? L.shiftA : L.shiftB, opening = this.shiftPhase === 1 ? L.shiftB : L.shiftA;
    for (const i of opening) L.t[i] = FLOOR;
    for (const i of closing) {
      const x = (i % W) + 0.5, y = ((i / W) | 0) + 0.5;
      if (Math.hypot(x - p.x, y - p.y) < 1.1 || this.ms.some((m) => m.kind !== "drifter" && Math.hypot(x - m.x, y - m.y) < 1.1)) continue;
      L.t[i] = WALL;
    }
    for (const m of this.ms) { m.dfT = 0; m.dfGoal = -2; }
    this.botDfT = 0; this.botDfGoal = -2;
    this.events.push({ t: "shift" });
  }

  /** the action button: hide in / leave a hiding place */
  context(): { k: "hide" | "leave"; id: number } | null {
    const p = this.p;
    if (p.hidden >= 0) return { k: "leave", id: p.hidden };
    // no time to hide on The Chase: it's right behind you
    if (this.def.type === "chase") return null;
    let best = -1, bd = 0.95;
    for (const pr of this.L.props) if (pr.nook) { const d = Math.hypot(pr.fx - p.x, pr.fy - p.y); if (d < bd) { bd = d; best = pr.id; } }
    return best >= 0 ? { k: "hide", id: best } : null;
  }
  act() {
    const c = this.context(), p = this.p;
    if (!c || this.caughtT > 0 || this.escaping) return;
    if (c.k === "hide") {
      const pr = this.L.props[c.id];
      p.hidden = c.id; p.x = pr.x + 0.5; p.y = pr.y + 0.5; p.vx = p.vy = 0;
      this.hidesUsed++;
      for (const m of this.ms) if (m.sees && (m.state === "chase" || m.state === "hunt") && Math.hypot(m.x - p.x, m.y - p.y) < 10) m.sawHide = c.id;
      this.events.push({ t: "hide" });
    } else this.leave();
  }
  leave() {
    const p = this.p;
    if (p.hidden < 0) return;
    const pr = this.L.props[p.hidden];
    p.hidden = -1; p.x = pr.fx; p.y = pr.fy;
    this.events.push({ t: "unhide" });
  }
  /** a flare: everything near and in sight is stunned, everything far hears it */
  flare(): boolean {
    const p = this.p;
    if (p.flares <= 0 || p.hidden >= 0 || this.caughtT > 0 || this.escaping) return false;
    p.flares--; this.flaresUsed++;
    this.flareT = 0.7;
    let n = 0;
    for (const m of this.ms) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (m.kind === "watcher") { if (d < 8 && clearLine(p.x, p.y, m.x, m.y - 0.5, this.opaque)) { m.blindT = 6; n++; } continue; }
      if (m.kind === "echo") { if (m.state !== "wait") { m.stunT = 3; m.state = "stun"; n++; } continue; }
      if (d > 6.8) continue;
      if (m.kind !== "drifter" && !clearLine(p.x, p.y, m.x, m.y, this.opaque)) continue;
      n++;
      if (m.kind === "grinner") { this.events.push({ t: "melt", i: m.i }); this.sendAway(m); continue; }
      if (m.kind === "mimic") { this.sendAway(m); continue; }
      if (m.kind === "drifter") { this.sendAway(m); continue; }
      m.state = "stun"; m.stunT = m.kind === "warden" ? 1.8 : 3.2; m.alert = 0.5;
    }
    this.noise(p.x, p.y, 11);
    this.events.push({ t: "flare", n });
    return true;
  }

  // ---------------------------------------------------------------- the things
  private speedOf(m: Mon, run: boolean) {
    const d = this.def, a = 1 - this.assist * 0.15;
    let v = run ? d.rush : d.walk;
    switch (m.kind) {
      case "skitter": v *= run ? 1.04 : 0.85; break;
      case "howler": v *= run ? 0.98 : 1.1; break;
      case "grinner": v = run ? d.rush * 1.08 : d.walk; break;
      case "mimic": v = run ? d.rush * 1.05 : d.walk; break;
      case "warden": v = run ? 2.4 + Math.min(1, d.d) * 0.7 : 1.5 + Math.min(1, d.d) * 0.5; break;
      case "drifter": v = 0.85 + Math.min(1, d.d) * 0.6 + Math.max(0, d.d - 1) * 0.3; break;
      default: break;
    }
    return v * a;
  }
  private catchR(m: Mon) { return m.kind === "warden" ? 0.95 : m.kind === "echo" ? 0.55 : m.kind === "drifter" ? 0.7 : 0.75; }
  private goTo(m: Mon, x: number, y: number) { const i = this.tileAt(x, y); if (i < 0) return; m.gx = x; m.gy = y; m.goal = i; }
  private field(m: Mon) {
    if (m.goal === m.dfGoal && m.dfT > 0) return;
    bfs(this.W, this.H, this.passM, m.goal, m.df, this.q);
    m.dfGoal = m.goal; m.dfT = 0.5;
  }
  /** walk along the distance field towards the goal; true when there (or stuck) */
  private walk(m: Mon, dt: number, v: number): boolean {
    const W = this.W;
    if (m.goal < 0) return true;
    this.field(m);
    m.dfT -= dt;
    const ci = this.tileAt(m.x, m.y);
    if (ci < 0 || m.df[ci] < 0) { m.goal = -1; return true; }
    let tx: number, ty: number;
    if (m.df[ci] === 0) { tx = m.gx; ty = m.gy; if (Math.hypot(tx - m.x, ty - m.y) < 0.15) return true; }
    else {
      let k = ci, aim = -1;
      for (let s = 0; s < 5; s++) {
        const x = k % W, y = (k / W) | 0, dk = m.df[k];
        let nx = -1;
        for (const [ddx, ddy] of DIRS) { const xx = x + ddx, yy = y + ddy; if (xx < 0 || yy < 0 || xx >= W || yy >= this.H) continue; const j = yy * W + xx; if (m.df[j] === dk - 1) { nx = j; break; } }
        if (nx < 0) break;
        const cx = (nx % W) + 0.5, cy = ((nx / W) | 0) + 0.5;
        if (s > 0 && !this.fatClear(m.x, m.y, cx, cy)) break;
        aim = nx; k = nx;
        if (m.df[nx] === 0) break;
      }
      if (aim < 0) { m.goal = -1; return true; }
      tx = (aim % W) + 0.5; ty = ((aim / W) | 0) + 0.5;
      if (m.df[aim] === 0) { tx = m.gx; ty = m.gy; }
    }
    this.moveM(m, tx - m.x, ty - m.y, v, dt);
    return false;
  }
  private moveM(m: Mon, dx: number, dy: number, v: number, dt: number) {
    const dl = Math.hypot(dx, dy) || 1, step = Math.min(dl, v * dt);
    m.x += (dx / dl) * step; m.y += (dy / dl) * step;
    if (m.kind !== "drifter") this.collide(m, m.kind === "warden" ? 0.42 : R_M, (x, y) => { const i = y * this.W + x; return x < 0 || y < 0 || x >= this.W || y >= this.H || !this.passM(i); });
    m.face += angDiff(m.face, Math.atan2(dy, dx)) * Math.min(1, dt * 8);
    m.v = v; m.walkPh += step;
  }
  private fatClear(x0: number, y0: number, x1: number, y1: number) {
    const s = (x: number, y: number) => { const i = y * this.W + x; return x < 0 || y < 0 || x >= this.W || y >= this.H || !this.passM(i); };
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * 0.3, ny = (dx / l) * 0.3;
    return clearLine(x0 + nx, y0 + ny, x1 + nx, y1 + ny, s) && clearLine(x0 - nx, y0 - ny, x1 - nx, y1 - ny, s);
  }
  /** can it see you right now? */
  sees(m: Mon): boolean {
    const p = this.p;
    if (p.hidden >= 0 && m.sawHide !== p.hidden) return false;
    if (m.kind === "skitter" || m.kind === "drifter" || m.kind === "echo" || m.kind === "mimic") return false;
    const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
    let R = 7.6 * this.def.sight * (1 - this.assist * 0.2);
    if (m.kind === "warden") R *= 1.3;
    if (m.kind === "grinner") R = 11;
    if (p.battery > 0) R *= 1.12;
    if (this.litAt(p.x, p.y)) R *= 1.15; else if (p.battery <= 0) R *= 0.6;
    if (p.mode === "sneak" || p.mode === "still") R *= 0.82;
    if (!this.powerOn) R *= 0.85;
    if (d > R) return false;
    if (d > 2 && m.kind !== "grinner" && m.state !== "chase") { if (Math.abs(angDiff(m.face, Math.atan2(dy, dx))) > (m.kind === "warden" ? 0.85 : 1.05)) return false; }
    return clearLine(m.x, m.y, p.x, p.y, this.opaque);
  }
  private randomGoal(m: Mon) {
    const L = this.L, r = this.r, p = this.p;
    const pull = clamp((m.calm - (22 - this.def.director * 12)) / 20, 0, 1) * this.def.director;
    const pc = L.cellOf[this.tileAt(p.x, p.y)] ?? -1;
    let c = r.int(0, L.cells.length - 1);
    if (pc >= 0 && this.woke && r.chance(0.04 + this.def.director * 0.14 + pull * 0.7)) { c = pc; m.calm *= 0.6; }
    const cell = L.cells[c];
    for (let k = 0; k < 14; k++) {
      const x = cell.x0 + r.int(0, cell.x1 - cell.x0), y = cell.y0 + r.int(0, cell.y1 - cell.y0);
      if (!this.passM(y * this.W + x)) continue;
      this.goTo(m, x + 0.5, y + 0.5);
      return;
    }
  }
  private updateMons(dt: number) {
    for (const m of this.ms) {
      m.t -= dt; m.calm += dt;
      if (m.stunT > 0) { m.stunT -= dt; if (m.stunT <= 0 && m.state === "stun") { m.state = m.kind === "echo" ? "chase" : "search"; m.t = 3; m.lx = this.p.x; m.ly = this.p.y; } continue; }
      if (m.state === "wait" && m.kind !== "echo") continue;
      switch (m.kind) {
        case "grinner": this.updGrinner(m, dt); break;
        case "mimic": this.updMimic(m, dt); break;
        case "drifter": this.updDrifter(m, dt); break;
        case "echo": this.updEcho(m, dt); break;
        case "watcher": this.updWatcher(m, dt); break;
        case "warden": this.updWarden(m, dt); break;
        default: this.updHunter(m, dt);
      }
      if (this.caughtT > 0 || this.over) return;
    }
  }
  private firstSight(m: Mon) { if (!this.revealed.has(m.kind)) { this.revealed.add(m.kind); this.events.push({ t: "reveal", i: m.i }); } }
  /** Hummer, Skitter, Howler: walk, hear, see, hunt, chase */
  private updHunter(m: Mon, dt: number) {
    const p = this.p, d = this.def;
    const see = this.sees(m);
    if (see) {
      const dd = Math.hypot(p.x - m.x, p.y - m.y);
      const was = m.alert;
      m.alert = Math.min(1, m.alert + dt * (0.9 + 2.6 * clamp(1 - dd / 9, 0, 1)) * (d.type === "chase" ? 3 : 0.45 + 0.55 * Math.min(1, d.d)) * (1 - this.assist * 0.3));
      if (was < 0.35 && m.alert >= 0.35 && m.state !== "chase") { this.events.push({ t: "glimpse", i: m.i }); this.firstSight(m); }
      m.lx = p.x; m.ly = p.y; m.lostT = 0; m.calm = 0;
      if (m.alert >= 1 && m.state !== "chase" && m.state !== "rest") { m.state = "chase"; m.lunge = 0.5; this.seenCount++; this.events.push({ t: "seen", i: m.i }); this.firstSight(m); if (m.kind === "howler") this.packCall(m); }
      else if (m.state !== "chase" && m.state !== "rest" && m.alert > 0.35) { m.state = "hunt"; this.goTo(m, p.x, p.y); }
    } else { m.alert = Math.max(0, m.alert - dt * (m.state === "chase" ? 0.12 : 0.3)); m.lostT += dt; }
    m.sees = see;
    // hearing
    for (const n of this.noiseList) {
      const k = m.kind === "skitter" ? 1.35 : 1;
      const dd = Math.hypot(n.x - m.x, n.y - m.y);
      if (dd > n.r * d.hear * k * (1 - this.assist * 0.2)) continue;
      if ((m.state === "chase" && see) || m.state === "rest") continue;
      m.calm = 0;
      if (m.state === "patrol" || m.state === "search") this.events.push({ t: "heard", i: m.i });
      const jit = m.kind === "skitter" ? 0.3 : Math.min(2.5, dd * 0.15);
      m.state = m.kind === "skitter" && dd < 3.2 ? "chase" : "hunt";
      if (m.kind === "skitter") { m.lostT = 0; this.firstSight(m); }
      m.lx = n.x; m.ly = n.y;
      this.goTo(m, n.x + this.r.range(-jit, jit), n.y + this.r.range(-jit, jit));
    }
    // on The Chase it never lets you go: lose it for a moment and it picks up your trail again
    if (d.type === "chase" && p.hidden < 0 && (m.state === "hunt" || m.state === "search" || m.state === "patrol")) { m.state = "chase"; m.alert = 1; m.lx = p.x; m.ly = p.y; m.lostT = 0; }
    switch (m.state) {
      case "patrol":
        if (m.goal < 0) { if (m.t <= 0) this.randomGoal(m); else m.face += Math.sin(this.time * 1.3 + m.i) * dt * 0.8; }
        else if (this.walk(m, dt, this.speedOf(m, false))) { m.goal = -1; m.t = this.r.range(0.6, 2.4); }
        break;
      case "hunt":
        if (this.walk(m, dt, this.speedOf(m, false) * 1.35)) { m.state = "search"; m.t = this.r.range(3, 6); m.goal = -1; }
        break;
      case "search": {
        if (m.sawHide >= 0 && p.hidden === m.sawHide) {
          const pr = this.L.props[m.sawHide];
          this.goTo(m, pr.fx, pr.fy);
          if (this.walk(m, dt, this.speedOf(m, true)) || Math.hypot(pr.fx - m.x, pr.fy - m.y) < 0.6) { this.caught(m); return; }
          break;
        }
        if (m.goal < 0 || this.walk(m, dt, this.speedOf(m, false) * 0.9)) {
          const a = this.r.range(0, Math.PI * 2), rr = this.r.range(1, 3.5);
          const nx = m.lx + Math.cos(a) * rr, ny = m.ly + Math.sin(a) * rr, i = this.tileAt(nx, ny);
          if (i >= 0 && this.passM(i)) this.goTo(m, nx, ny);
        }
        if (m.t <= 0) { m.state = "patrol"; m.goal = -1; m.t = 1; m.sawHide = -1; this.events.push({ t: "lost", i: m.i }); }
        break;
      }
      case "chase": {
        if (m.sawHide >= 0 && p.hidden === m.sawHide) { m.state = "search"; m.t = 8; break; }
        const lost = d.type !== "chase" && (m.kind === "skitter" ? m.lostT > 2.4 : m.lostT > 1.5);
        if (lost) { m.state = "hunt"; this.goTo(m, m.lx, m.ly); this.events.push({ t: "lost", i: m.i }); break; }
        // howlers tire after a sprint
        if (m.kind === "howler") { m.tire -= dt / (2.9 + Math.min(1, this.def.d) * 1.0); if (m.tire <= 0) { m.state = "rest"; m.t = 2.2 - Math.min(1, this.def.d) * 0.6; m.tire = 0; this.events.push({ t: "rest", i: m.i }); break; } }
        if (m.kind === "skitter" && !see) this.goTo(m, m.lx, m.ly); else this.goTo(m, p.x, p.y);
        // on The Chase it closes the gap when it falls far behind (never faster than its sprint when it's close)
        const gap = Math.hypot(p.x - m.x, p.y - m.y), band = d.type === "chase" ? (gap > 7 ? 1.25 : gap > 4.5 ? 1.1 : 1) : 1;
        this.walk(m, dt, this.speedOf(m, true) * band);
        if (this.r.chance(dt * 0.3)) this.events.push({ t: "growl", i: m.i });
        break;
      }
      case "rest":
        m.v = 0;
        if (m.t <= 0) { m.tire = 1; m.state = "hunt"; this.goTo(m, m.lx, m.ly); }
        break;
    }
    if (m.kind === "howler" && m.state !== "chase") m.tire = Math.min(1, m.tire + dt * 0.25);
    this.unstick(m, dt);
    this.touch(m, dt);
  }
  private packCall(m: Mon) {
    for (const o of this.ms) if (o !== m && o.kind === "howler" && o.state !== "stun" && o.state !== "rest") { o.state = "chase"; o.alert = 1; o.lx = this.p.x; o.ly = this.p.y; o.lostT = 0; }
  }
  private unstick(m: Mon, dt: number) {
    if (Math.hypot(m.x - m.px, m.y - m.py) < 0.002 && m.goal >= 0) { m.stuck += dt; if (m.stuck > 1.4) { m.stuck = 0; m.goal = -1; m.dfT = 0; if (m.state === "patrol") m.t = 0; } } else m.stuck = 0;
    m.px = m.x; m.py = m.y;
  }
  /** bumping into one that hadn't noticed you turns it on you; one that's after you catches you */
  private touch(m: Mon, dt: number) {
    const p = this.p;
    if (m.lunge > 0) m.lunge -= dt;
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d < this.catchR(m) && (p.hidden < 0 || m.sawHide === p.hidden) && this.graceT <= 0 && p.hurtT <= 0) {
      if (m.state !== "chase" && m.state !== "search" && m.state !== "charge") { m.state = "chase"; m.alert = 1; m.lunge = 0.45; m.lx = p.x; m.ly = p.y; m.lostT = 0; this.seenCount++; this.events.push({ t: "seen", i: m.i }); this.firstSight(m); }
      else if (m.lunge <= 0) this.caught(m);
    }
  }
  /** the Grinner: moves only while your light is off it; walk right up to it and it melts away */
  private updGrinner(m: Mon, dt: number) {
    const p = this.p;
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    const lit = this.inBeam(m.x, m.y, 0.2) || this.flareT > 0;
    m.frozen = lit;
    if (lit) {
      m.v = 0; if (d < 9) this.firstSight(m);
      if (d < 1.0 && m.state === "chase") { this.events.push({ t: "melt", i: m.i }); this.sendAway(m); }
      return;
    }
    if (p.hidden >= 0 && m.sawHide !== p.hidden) {
      if (m.state === "chase") { m.state = "patrol"; m.goal = -1; }
      if (m.goal < 0 || this.walk(m, dt, this.speedOf(m, false))) this.randomGoal(m);
      return;
    }
    if (m.state !== "chase") {
      if (m.goal < 0 || this.walk(m, dt, this.speedOf(m, false))) { this.randomGoal(m); }
      if (d < 8.5 && clearLine(m.x, m.y, p.x, p.y, this.opaque)) { m.state = "chase"; this.events.push({ t: "growl", i: m.i }); }
      return;
    }
    if (d > 16) { m.state = "patrol"; m.goal = -1; return; }
    this.goTo(m, p.x, p.y);
    this.walk(m, dt, this.speedOf(m, true));
    if (this.r.chance(dt * 1.2) && d < 9) this.events.push({ t: "growl", i: m.i });
    if (d < this.catchR(m) && this.graceT <= 0 && p.hurtT <= 0) this.caught(m);
  }
  /** the Mimic: a glimmer that bites */
  private updMimic(m: Mon, dt: number) {
    const p = this.p, d = Math.hypot(p.x - m.x, p.y - m.y);
    if (m.state === "disguise") {
      if (d < 1.55 && p.hidden < 0 && this.graceT <= 0) { m.state = "chase"; m.t = 4 + Math.min(1, this.def.d) * 2; m.lunge = 0.35; this.events.push({ t: "mimic", i: m.i }); this.firstSight(m); }
      return;
    }
    if (m.t <= 0 || (p.hidden >= 0 && m.sawHide !== p.hidden)) { this.sendAway(m); return; }
    this.goTo(m, p.x, p.y);
    this.walk(m, dt, this.speedOf(m, true));
    if (m.lunge > 0) m.lunge -= dt;
    if (d < this.catchR(m) && m.lunge <= 0 && p.hurtT <= 0 && this.graceT <= 0) this.caught(m);
  }
  /** the Drifter: through the walls, slowly, always towards you; your light pushes it back */
  private updDrifter(m: Mon, dt: number) {
    const p = this.p, dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
    if (d < 10) this.firstSight(m);
    if (p.hidden >= 0) { m.calm += dt; if (m.goal < 0 || Math.hypot(m.gx - m.x, m.gy - m.y) < 0.4) { const a = this.r.range(0, Math.PI * 2); m.gx = m.x + Math.cos(a) * 4; m.gy = m.y + Math.sin(a) * 4; m.goal = 1; } this.moveM(m, m.gx - m.x, m.gy - m.y, this.speedOf(m, false) * 0.6, dt); return; }
    m.goal = -1;
    const lit = this.inBeam(m.x, m.y, 0.3);
    m.frozen = lit;
    const v = this.speedOf(m, false) * (d > 14 ? 1.6 : 1);
    if (lit) this.moveM(m, -dx, -dy, 0.7, dt);
    else this.moveM(m, dx, dy, v, dt);
    m.x = clamp(m.x, 0.5, this.W - 0.5); m.y = clamp(m.y, 0.5, this.H - 0.5);
    if (d < this.catchR(m) && this.graceT <= 0 && p.hurtT <= 0) this.caught(m);
  }
  /** your Echo: walks your path a few seconds behind */
  private updEcho(m: Mon, dt: number) {
    const p = this.p, delay = this.def.echoDelay * (1 + this.assist * 0.3);
    this.echoClock += dt;
    if (m.state === "wait") { if (this.echoClock > delay && this.trail.length >= 2) { m.state = "chase"; m.x = this.trail[0]; m.y = this.trail[1]; this.firstSight(m); } return; }
    // play the trail back at the pace it was recorded (a little quicker to catch up after a flare)
    let want = Math.max(0, this.trail.length / 2 - Math.round(delay * 20));
    want = Math.min(want, Math.ceil(dt * 20 * 1.5) + 1);
    const ox = m.x, oy = m.y;
    while (want > 0 && this.trail.length > 2) { m.x = this.trail[0]; m.y = this.trail[1]; this.trail.splice(0, 2); want--; }
    const mv = Math.hypot(m.x - ox, m.y - oy);
    if (mv > 1e-4) m.face += angDiff(m.face, Math.atan2(m.y - oy, m.x - ox)) * Math.min(1, dt * 10);
    m.v = mv / Math.max(1e-4, dt); m.walkPh += mv;
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d < this.catchR(m) && p.hurtT <= 0 && this.graceT <= 0) this.caught(m);
  }
  /** a Watcher in the wall: sweeps its gaze; seeing you calls everything here to you */
  private updWatcher(m: Mon, dt: number) {
    const p = this.p;
    m.sweep += dt * (0.9 + Math.min(1, this.def.d) * 0.5);
    m.face = m.ang + Math.sin(m.sweep) * 0.95;
    if (m.blindT > 0) { m.blindT -= dt; m.sees = false; m.seeT = 0; return; }
    let see = false;
    if (p.hidden < 0) {
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
      if (d < 7.5 * this.def.sight + 1 && Math.abs(angDiff(m.face, Math.atan2(dy, dx))) < 0.42 && clearLine(m.x, m.y + 0.1, p.x, p.y, this.opaque)) see = true;
    }
    m.sees = see;
    if (see) { m.seeT += dt; if (m.seeT > 0.25) this.firstSight(m); } else m.seeT = Math.max(0, m.seeT - dt * 2);
    if (m.seeT > 0.65 && m.t <= 0) {
      m.t = 7; m.seeT = 0;
      this.events.push({ t: "alarm", i: m.i });
      this.noise(p.x, p.y, 30);
      for (const o of this.ms) {
        if (o.kind === "watcher" || o.kind === "echo" || o.kind === "mimic" || o.kind === "drifter") continue;
        if (o.state === "wait" || o.state === "stun") continue;
        o.lx = p.x; o.ly = p.y; o.calm = 0;
        if (o.state !== "chase") { o.state = "hunt"; this.goTo(o, p.x, p.y); }
      }
    }
  }
  /** the Warden: hunts like the others, and charges in a straight line when it sees you */
  private updWarden(m: Mon, dt: number) {
    const p = this.p;
    if (m.state === "wind") {
      m.v = 0; m.face += angDiff(m.face, Math.atan2(p.y - m.y, p.x - m.x)) * Math.min(1, dt * 6);
      if (m.t <= 0) { m.state = "charge"; m.cT = 1.5; const dx = p.x - m.x, dy = p.y - m.y, dl = Math.hypot(dx, dy) || 1; m.cdx = dx / dl; m.cdy = dy / dl; m.face = Math.atan2(dy, dx); }
      return;
    }
    if (m.state === "charge") {
      m.cT -= dt;
      const v = 7.5 + Math.min(1, this.def.d) * 1.5;
      const ox = m.x, oy = m.y;
      m.x += m.cdx * v * dt; m.y += m.cdy * v * dt;
      this.collide(m, 0.42, (x, y) => { const i = y * this.W + x; return x < 0 || y < 0 || x >= this.W || y >= this.H || !this.passM(i); });
      const moved = Math.hypot(m.x - ox, m.y - oy);
      m.v = v; m.walkPh += moved;
      if (moved < v * dt * 0.45) { m.state = "dazed"; m.t = 1.7; this.events.push({ t: "slam", i: m.i }); return; }
      if (Math.hypot(p.x - m.x, p.y - m.y) < 0.95 && (p.hidden < 0 || m.sawHide === p.hidden) && p.hurtT <= 0) { this.caught(m); return; }
      if (m.cT <= 0) { m.state = "hunt"; this.goTo(m, p.x, p.y); }
      return;
    }
    if (m.state === "dazed") { m.v = 0; if (m.t <= 0) { m.state = "search"; m.t = 4; m.lx = p.x; m.ly = p.y; } return; }
    const see = this.sees(m);
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (see) this.firstSight(m);
    if (see && d < 9 && d > 1.6 && m.cT <= -2.2 + Math.min(1, this.def.d) * 1.0) {
      m.state = "wind"; m.t = 0.75 - Math.min(1, this.def.d) * 0.2; m.cT = 0; this.events.push({ t: "charge", i: m.i });
      return;
    }
    m.cT -= dt;
    this.updHunter(m, dt);
  }
  private caught(m: Mon) {
    if (this.caughtT > 0) return;
    if (this.immortal) { this.sendAway(m); return; }
    const p = this.p;
    this.catches++;
    p.hearts--;
    this.caughtBy = m.i;
    m.state = "grab";
    this.events.push({ t: "caught", i: m.i });
    if (p.hidden >= 0) this.leave();
    if (p.hearts <= 0) { this.over = "fail"; this.failWhy = `${m.kind === "warden" ? titleCase(this.def.bossName) : m.kind === "echo" ? "Your echo" : m.kind === "howler" ? "A howler" : "The " + m.kind[0].toUpperCase() + m.kind.slice(1)} took your last heart`; return; }
    this.caughtT = 1.6;
  }
  sendAway(m: Mon) {
    const p = this.p;
    if (m.kind === "mimic") { const s = this.mimicSpot(); m.x = s.x; m.y = s.y; m.state = "disguise"; m.goal = -1; return; }
    if (m.kind === "echo") { m.state = "stun"; m.stunT = 2; return; }
    const far = this.L.spawns.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) > 10);
    const pool = far.length ? far : this.L.spawns;
    const s = pool[this.r.int(0, pool.length - 1)] ?? { x: m.sx, y: m.sy };
    m.x = s.x; m.y = s.y; m.state = "patrol"; m.goal = -1; m.alert = 0; m.sees = false; m.sawHide = -1; m.calm = 0; m.frozen = false; m.t = 1;
  }
  private respawn() {
    const p = this.p, L = this.L;
    const s = L.safes[p.safe] ?? L.start;
    p.x = s.x; p.y = s.y; p.vx = p.vy = 0; p.hidden = -1; p.stamina = 1; p.tired = false; p.hurtT = 1.2;
    for (const m of this.ms) {
      if (m.kind === "watcher") continue;
      if (m.kind === "echo") { m.state = "wait"; this.trail.length = 0; this.echoClock = 0; m.x = p.x; m.y = p.y; continue; }
      if (m.kind === "mimic") { this.sendAway(m); continue; }
      this.sendAway(m);
      if (this.def.type === "chase") {
        // the chaser starts again a little way back
        const back = L.safes[Math.max(0, p.safe - 1)] ?? L.start;
        m.x = back.x; m.y = back.y; m.state = "chase"; m.alert = 1; m.lx = p.x; m.ly = p.y; m.lostT = 0;
        if (Math.hypot(m.x - p.x, m.y - p.y) < 6) { const far = L.spawns.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) > 9); if (far.length) { const f = far[0]; m.x = f.x; m.y = f.y; } }
      }
    }
    this.graceT = this.def.type === "chase" ? 1.6 : 3;
    this.caughtBy = -1;
  }
  win() { this.over = "win"; }

  /** mark what your light shows (the map, and what the autopilot knows) */
  private markSeen() {
    const p = this.p, W = this.W, R = Math.max(9, Math.ceil(this.reach()) + 1);
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    const cell = this.L.cellOf[ty * W + tx] ?? -1;
    for (let y = Math.max(0, ty - R); y <= Math.min(this.H - 1, ty + R); y++) for (let x = Math.max(0, tx - R); x <= Math.min(W - 1, tx + R); x++) {
      const i = y * W + x;
      if (this.seen[i]) continue;
      const cx = x + 0.5, cy = y + 0.5, d = Math.hypot(cx - p.x, cy - p.y);
      const near = d < 2.2, beam = d <= this.reach() + 1 && this.inBeam(cx, cy, 0.6);
      const lit = !near && !beam && this.litAt(cx, cy) && ((cell >= 0 && this.L.cellOf[i] === cell) || clearLine(p.x, p.y, cx, cy, (a, b) => (a !== x || b !== y) && this.opaque(a, b)));
      if (near || beam || lit) {
        if (d < 2.2 && !clearLine(p.x, p.y, cx, cy, (a, b) => (a !== x || b !== y) && this.opaque(a, b))) continue;
        this.seen[i] = 1;
      }
    }
  }

  /** what's left to do, as numbers */
  progress(): { got: number; need: number } {
    const p = this.p, d = this.def;
    switch (d.type) {
      case "glimmer": case "echo": case "shift": return { got: p.glimmers, need: d.glimmers };
      case "keys": return { got: p.keys.filter(Boolean).length, need: this.L.keys };
      case "blackout": return { got: p.fusesIn + p.fuses, need: d.fuses };
      case "signal": return { got: p.beacon, need: this.L.beacons.length };
      case "boss": return { got: p.breakers.filter(Boolean).length, need: this.L.breakers.length };
      case "holdout": return { got: Math.min(d.hold, Math.floor(this.time)), need: d.hold };
      default: return { got: 0, need: 0 };
    }
  }
  /** where the stage wants you to go next (for the arrow): the lift when it's open, else the nearest thing you need */
  target(): Pt | null {
    const L = this.L, p = this.p, d = this.def;
    if (this.open) return { x: L.lift.px + 0.5, y: L.lift.py + 0.5 };
    if (d.type === "signal") return L.beacons[p.beacon] ?? null;
    if (d.type === "boss") { let best: Pt | null = null, bd = 1e9; L.breakers.forEach((b, k) => { if (p.breakers[k]) return; const dd = Math.hypot(b.x - p.x, b.y - p.y); if (dd < bd) { bd = dd; best = b; } }); return best; }
    if (d.type === "blackout" && L.box && p.fuses + p.fusesIn >= d.fuses) return L.box;
    return null;
  }

  // ---------------------------------------------------------------- the autopilot (title screen, previews, the sweep)
  private botDf = new Int32Array(1); private botDfGoal = -2; private botDfT = 0; private botHere = -1; private botPlanning = false;
  private botGoal = -1; private botT = 0; private botReact = 0; private botHideT = 0; private botWander = 0;
  private botKnown = new Set<number>();
  private botVisited = new Set<number>();
  private botPass = (i: number) => {
    const L = this.L, t = L.t[i];
    if (t === WALL || t === WATER || L.block[i]) return false;
    if (t === DOOR && !this.doorOpen(i)) { const d = L.doors.find((q) => q.y * this.W + q.x === i); return !!d && this.p.keys[d.key]; }
    const h = i === this.botHere || this.botPlanning ? 0 : L.hazAt[i];
    if (h) { const hz = L.haz[h - 1]; if (hz.kind === "sparks" || hz.kind === "steam" || hz.kind === "train") { const ph = (this.time + hz.phase) % hz.period; if (hz.on || hz.warn || ph > hz.period - (hz.kind === "train" ? 2.6 : 1.4) || ph < hz.dur + 0.15) return false; } }
    if (this.autoSkill > 0.6) for (const m of this.ms) if (m.kind === "mimic" && m.state === "disguise" && Math.abs((i % this.W) + 0.5 - m.x) < 1.6 && Math.abs(((i / this.W) | 0) + 0.5 - m.y) < 1.6) return false;
    return true;
  };
  private botField(goal: number) {
    if (this.botDf.length !== this.N) this.botDf = new Int32Array(this.N);
    if (goal === this.botDfGoal && this.botDfT > 0) return;
    bfs(this.W, this.H, this.botPass, goal, this.botDf, this.q);
    this.botDfGoal = goal; this.botDfT = this.L.haz.length ? 0.12 : 0.3;
  }
  private bot(dt: number) {
    const p = this.p, L = this.L, sk = this.autoSkill, W = this.W;
    this.botT -= dt; this.botDfT -= dt; this.botReact -= dt; this.botWander -= dt;
    this.mx = 0; this.my = 0; this.runOn = false;
    if (this.caughtT > 0 || this.escaping) return;
    const pi = this.tileAt(p.x, p.y);
    if (pi !== this.botHere) { this.botHere = pi; this.botDfT = 0; }
    // a room counts as looked at once it has been near its middle
    const cNow = L.cellOf[pi] ?? -1;
    if (cNow >= 0) { const c = L.cells[cNow]; if (Math.hypot((c.x0 + c.x1 + 1) / 2 - p.x, (c.y0 + c.y1 + 1) / 2 - p.y) < Math.max(1.8, (c.x1 - c.x0) * 0.4)) this.botVisited.add(cNow); }
    // what it knows: what its light has shown it, and things near
    // items glow: one in plain sight within ~9 tiles is noticed even outside the lantern's cone
    for (const it of L.items) if (!it.taken && !this.botKnown.has(it.id)) { const ti = this.tileAt(it.x, it.y), dd = Math.hypot(it.x - p.x, it.y - p.y); if (this.seen[ti] || (dd < 9 && clearLine(p.x, p.y, it.x, it.y, this.opaque))) this.botKnown.add(it.id); }
    // the threat
    let threat: Mon | null = null, td = 1e9;
    for (const m of this.ms) {
      if (m.kind === "watcher" || m.state === "stun" || m.state === "wait" || m.state === "disguise" || m.state === "rest" || m.state === "dazed") continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      const hunting = m.kind === "echo" ? d < 2.2 : m.kind === "drifter" ? d < 3.2 : m.kind === "grinner" ? m.state === "chase" && d < 7 : m.state === "chase" || m.state === "charge" || m.state === "wind" || ((m.state === "hunt" || m.state === "search") && d < 6 && clearLine(m.x, m.y, p.x, p.y, this.opaque));
      if (hunting && d < td) { td = d; threat = m; }
    }
    if (p.hidden >= 0) {
      this.botHideT -= dt;
      const near = this.ms.some((m) => (m.state === "chase" || m.state === "hunt" || m.state === "search") && m.kind !== "echo" && Math.hypot(m.x - p.x, m.y - p.y) < 8);
      const echoNear = this.ms.some((m) => m.kind === "echo" && m.state === "chase" && Math.hypot(m.x - p.x, m.y - p.y) < 4);
      if ((!near && this.botHideT <= 0) || this.botHideT < -12 || echoNear) this.act();
      return;
    }
    // standing on a hazard that's about to fire: step off it now
    const hh = L.hazAt[pi];
    if (hh) {
      const hz = L.haz[hh - 1];
      if (hz.kind === "sparks" || hz.kind === "steam" || hz.kind === "train") {
        const ph = (this.time + hz.phase) % hz.period;
        if (hz.warn || ph > hz.period - 0.9) {
          let bx = 0, by = 0, bd = 1e9;
          for (let yy = -2; yy <= 2; yy++) for (let xx = -2; xx <= 2; xx++) {
            const tx = Math.floor(p.x) + xx, ty = Math.floor(p.y) + yy;
            if (tx < 0 || ty < 0 || tx >= W || ty >= this.H) continue;
            const j = ty * W + tx;
            if (L.hazAt[j] || !this.botPass(j)) continue;
            const dd = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y);
            if (dd < bd) { bd = dd; bx = tx + 0.5 - p.x; by = ty + 0.5 - p.y; }
          }
          if (bd < 1e9) { const l = Math.hypot(bx, by) || 1; this.mx = bx / l; this.my = by / l; this.runOn = true; return; }
        }
      }
    }
    // a flare when it's about to get us
    if (threat && p.flares > 0 && td < 1.9 + sk * 0.6 && threat.kind !== "drifter" && this.r.chance(dt * (2 + sk * 6))) { this.flare(); return; }
    if (threat && threat.kind === "drifter" && p.flares > 0 && td < 1.6 && this.r.chance(dt * 3 * sk)) { this.flare(); return; }
    // the grinner: turn and walk into it
    if (threat && threat.kind === "grinner" && td < 6 && sk > 0.3) {
      const dx = threat.x - p.x, dy = threat.y - p.y;
      if (this.botClear(p.x, p.y, threat.x, threat.y)) { this.mx = dx / (td || 1) * 0.5; this.my = dy / (td || 1) * 0.5; }
      else p.face += angDiff(p.face, Math.atan2(dy, dx)) * Math.min(1, dt * 10);
      return;
    }
    // the warden winding up: step aside
    if (threat && threat.kind === "warden" && (threat.state === "wind" || threat.state === "charge") && this.botReact <= 0) {
      const dx = p.x - threat.x, dy = p.y - threat.y, dl = Math.hypot(dx, dy) || 1;
      let sx = -dy / dl, sy = dx / dl;
      if (this.solidP(Math.floor(p.x + sx * 0.8), Math.floor(p.y + sy * 0.8))) { sx = -sx; sy = -sy; }
      this.mx = sx; this.my = sy; this.runOn = true;
      if (threat.state === "charge") this.botReact = 0.1 + (1 - sk) * 0.35;
      return;
    }
    // on The Chase there is only one way to run: to the lift
    const fleeing = threat && this.def.type !== "chase" && threat.kind !== "echo" && threat.kind !== "grinner" && (threat.state === "chase" ? td < 11 : td < 5.5);
    if (fleeing && this.botReact <= 0) {
      this.botReact = 0.25 + (1 - sk) * 0.65;
      if (!threat!.sees && threat!.kind !== "skitter" && threat!.kind !== "drifter") { const c = this.context(); if (c && c.k === "hide") { this.act(); this.botHideT = 3 + this.r.range(0, 3); return; } }
      bfs(this.W, this.H, this.botPass, pi, this.tmp, this.q, 14);
      let best = -1, bs = -1e9;
      for (let i = 0; i < this.N; i++) {
        const md = this.tmp[i]; if (md < 2) continue;
        const cd = Math.hypot((i % W) + 0.5 - threat!.x, ((i / W) | 0) + 0.5 - threat!.y);
        const s = cd * 1.2 - md * 0.45;
        if (s > bs) { bs = s; best = i; }
      }
      if (best >= 0) { this.botGoal = best; this.botT = 1.2; }
    }
    if (!fleeing && (this.botT <= 0 || this.botGoal < 0)) this.botPlan();
    // the echo: never stand still
    const echo = this.ms.find((m) => m.kind === "echo" && m.state === "chase");
    if (this.botGoal < 0 && (echo || this.def.type === "holdout")) { if (this.botWander <= 0) { this.botWander = 2.5; this.botGoal = this.wanderGoal(); } }
    if (this.botGoal < 0) return;
    this.botField(this.botGoal);
    // the way is shut for now (a hazard firing in a doorway): wait for it, unless that goes on too long
    if (pi >= 0 && this.botDf[pi] < 0 && this.def.type === "chase") { this.botPlanning = true; this.botDfT = 0; this.botField(this.botGoal); this.botPlanning = false; this.botDfT = 0.25; }
    if (pi < 0 || this.botDf[pi] < 0) { if (this.botT <= -3) { this.botGoal = -1; this.botT = 0; } return; }
    let aimI = pi;
    if (this.botDf[pi] > 0) {
      let k = pi;
      for (let s = 0; s < 4; s++) {
        const x = k % W, y = (k / W) | 0;
        let nx = -1;
        for (const [ddx, ddy] of DIRS) { const xx = x + ddx, yy = y + ddy; if (xx < 0 || yy < 0 || xx >= W || yy >= this.H) continue; const j = yy * W + xx; if (this.botDf[j] === this.botDf[k] - 1) { nx = j; break; } }
        if (nx < 0) break;
        if (s > 0 && !this.botClear(p.x, p.y, (nx % W) + 0.5, ((nx / W) | 0) + 0.5)) break;
        aimI = nx; k = nx;
        if (this.botDf[nx] === 0) break;
      }
    }
    let ax = (aimI % W) + 0.5, ay = ((aimI / W) | 0) + 0.5;
    if (aimI === pi && this.botGoalXY) { ax = this.botGoalXY.x; ay = this.botGoalXY.y; }
    const dx = ax - p.x, dy = ay - p.y, dl = Math.hypot(dx, dy);
    if (dl < 0.1 && this.botDf[pi] === 0) { this.botGoal = -1; this.botT = 0; return; }
    // wobble (a person isn't a laser)
    const wob = Math.sin(this.time * 1.7) * 0.14 * (1 - sk);
    const a = Math.atan2(dy, dx) + wob;
    const skitNear = this.ms.some((m) => m.kind === "skitter" && m.state !== "chase" && m.state !== "stun" && Math.hypot(m.x - p.x, m.y - p.y) < 7);
    const sp = fleeing || this.def.type === "chase" || (echo && Math.hypot(echo.x - p.x, echo.y - p.y) < 3) ? 1 : skitNear && sk > 0.4 ? 0.4 : 0.9;
    this.mx = Math.cos(a) * sp; this.my = Math.sin(a) * sp;
    if (sp >= 1 && (p.stamina > 0.25 || fleeing)) this.runOn = true;
  }
  /** a straight walk that stays off walls and live hazards (with the body's width) */
  private botClear(x0: number, y0: number, x1: number, y1: number) {
    const s = (x: number, y: number) => x < 0 || y < 0 || x >= this.W || y >= this.H || !this.botPass(y * this.W + x);
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * 0.32, ny = (dx / l) * 0.32;
    return clearLine(x0 + nx, y0 + ny, x1 + nx, y1 + ny, s) && clearLine(x0 - nx, y0 - ny, x1 - nx, y1 - ny, s);
  }
  private botGoalXY: Pt | null = null;
  private setBotGoal(x: number, y: number) { this.botGoal = this.tileAt(x, y); this.botGoalXY = { x, y }; this.botT = 3; }
  private wanderGoal() {
    const p = this.p;
    for (let k = 0; k < 30; k++) { const a = this.r.range(0, Math.PI * 2), d = this.r.range(3, 8), i = this.tileAt(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); if (i >= 0 && this.botPass(i)) { this.botGoalXY = null; return i; } }
    return -1;
  }
  private botPlan() {
    const p = this.p, L = this.L, d = this.def;
    this.botT = 2.2;
    const tg = this.target();
    if (tg) { this.setBotGoal(tg.x, tg.y); return; }
    // the nearest thing it knows it needs
    const need = (it: Item) => !it.taken && (it.kind === "glimmer" || (it.kind === "key" && !p.keys[it.idx]) || it.kind === "fuse" || (it.kind === "battery" && p.battery < 0.5) || (it.kind === "heart" && p.hearts < 3) || (it.kind === "flare" && p.flares < 2) || (it.kind === "token" && this.autoSkill > 0.5 && Math.hypot(it.x - p.x, it.y - p.y) < 4));
    const pi = this.tileAt(p.x, p.y);
    this.botPlanning = true; this.botDfT = 0;
    this.botField(pi);
    this.botPlanning = false; this.botDfGoal = -2;
    let best: Item | null = null, bd = 1e9;
    for (const it of L.items) {
      if (!need(it) || !(this.botKnown.has(it.id))) continue;
      const v = this.botDf[this.tileAt(it.x, it.y)];
      if (v < 0) continue;
      const s = v - (it.kind === "key" || it.kind === "glimmer" || it.kind === "fuse" ? 4 : 0);
      if (s < bd) { bd = s; best = it; }
    }
    if (best) { this.setBotGoal(best.x, best.y); return; }
    // explore: the nearest cell it hasn't been in
    let target = -1, ts = 1e9;
    for (let ci = 0; ci < L.cells.length; ci++) {
      const c = L.cells[ci];
      if (this.botVisited.has(ci) && d.type !== "holdout") continue;
      let ti = -1, tb = 1e9;
      const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2;
      for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) { const i = y * this.W + x; if (this.botDf[i] < 0) continue; const dd = Math.abs(x - mx) + Math.abs(y - my); if (dd < tb) { tb = dd; ti = i; } }
      if (ti < 0) continue;
      const danger = this.ms.reduce((s, m) => s + (m.kind !== "watcher" && m.kind !== "mimic" && m.state !== "wait" && Math.hypot(m.x - (c.x0 + c.x1) / 2, m.y - (c.y0 + c.y1) / 2) < 5 ? 14 : 0), 0);
      const s = this.botDf[ti] + danger + (this.botVisited.has(ci) ? 30 : 0) + this.r.range(0, 5);
      if (s < ts) { ts = s; target = ti; }
    }
    if (target >= 0) { this.botGoal = target; this.botGoalXY = null; return; }
    this.botVisited.clear();
    this.botGoal = this.wanderGoal();
  }
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
