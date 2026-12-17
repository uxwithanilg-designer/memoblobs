// Vaultstrike courses: a stage plan turned into a floating sky course (pure data, no three.js). Sectors follow one
// another along -z: parkour runs (stepping stones, bridges, jump pads, moving and crumbling blocks, laser gates, boost
// rings, stairs, spinning bars, skirmish islands), arenas with cover, ledges and glitch portals, climbs up sniper towers,
// conveyor gauntlets with pushers and turrets, defend-the-core islands and the round vault chamber of the boss. Every
// sector starts on a checkpoint pad; arenas, holds and the vault are sealed by a force field until they are won.
import type { FoeId, GunId, PowerId } from "./data";
import type { RoomPlan, StagePlan, Twist } from "./stages";

export type BlockStyle = "ground" | "stone" | "metal" | "crate" | "cover" | "pillar" | "trim" | "pad" | "bridge";
export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }
export interface Block extends Box { style: BlockStyle; solid: boolean; under?: boolean }
export interface Mover extends Box { axis: 0 | 1 | 2; amp: number; period: number; phase: number; off: number; dOff: number }
export interface Crumble extends Box { state: 0 | 1 | 2 | 3; t: number; vy: number; dy: number }
export interface Pad { x: number; y: number; z: number; vy: number; fwd: number; dx: number; dz: number }
export interface Laser { x0: number; x1: number; y: number; z: number; h: number; period: number; on: number; phase: number }
export interface Ring { x: number; y: number; z: number }
export interface Conveyor extends Box { dz: number }
export interface Spinner { x: number; y: number; z: number; len: number; speed: number; ang: number }
export interface Pusher extends Box { amp: number; period: number; phase: number; off: number }
export type PickKind = "coin" | "gem" | "heart" | "ammo" | "bomb" | "power" | "gun" | "medkit";
export interface Pickup { kind: PickKind; x: number; y: number; z: number; power?: PowerId; gun?: GunId; taken: boolean; room: number }
export interface Spawn { foe: FoeId; x: number; y: number; z: number; area: Box; wave: number; elite: boolean; room: number }
export interface Spot { x: number; y: number; z: number; area: Box }
export interface Decor { kind: string; x: number; y: number; z: number; s: number; r: number; v: number }
export interface Waypoint { x: number; y: number; z: number; mover?: number }
export interface Room {
  i: number; plan: RoomPlan; z0: number; z1: number; start: { x: number; y: number; z: number }; end: { x: number; y: number; z: number };
  gate: Block | null; spots: Spot[]; air: Spot[]; core: { x: number; y: number; z: number } | null; boss: { x: number; y: number; z: number; r: number } | null;
  floorY: number; waypoints: Waypoint[]; center: { x: number; y: number; z: number }; size: number;
}
export interface Course {
  blocks: Block[]; movers: Mover[]; crumbles: Crumble[]; pads: Pad[]; lasers: Laser[]; rings: Ring[]; conveyors: Conveyor[]; spinners: Spinner[]; pushers: Pusher[];
  pickups: Pickup[]; spawns: Spawn[]; rooms: Room[]; decor: Decor[]; falls: { x: number; y: number; z: number; h: number }[]; end: { x: number; y: number; z: number };
}

const rngOf = (seed: number) => { let s = seed % 2147483647 || 11; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };

class Gen {
  c: Course = { blocks: [], movers: [], crumbles: [], pads: [], lasers: [], rings: [], conveyors: [], spinners: [], pushers: [], pickups: [], spawns: [], rooms: [], decor: [], falls: [], end: { x: 0, y: 0, z: 0 } };
  r: () => number = Math.random; x = 0; y = 0; z = 0; room = 0; twist: Twist = "none"; foes: FoeId[] = ["grunt"]; n = 1; wps: Waypoint[] = [];
  /** a point on the line a good runner takes (the test bot and the clip recorder follow them) */
  wp(x: number, y: number, z: number, mover?: number) { this.wps.push(mover === undefined ? { x, y: y + 1.5, z } : { x, y: y + 1.5, z, mover }); }
  rnd(a: number, b: number) { return a + (b - a) * this.r(); }
  int(a: number, b: number) { return Math.floor(this.rnd(a, b + 1)); }
  chance(p: number) { return this.r() < p; }
  pickOf<T>(a: readonly T[]) { return a[Math.floor(this.r() * a.length) % a.length]; }

  block(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, style: BlockStyle = "ground", solid = true): Block {
    const b: Block = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1), style, solid };
    this.c.blocks.push(b); return b;
  }
  /** a floating island: a slab of ground with a rocky underside that tapers to a point */
  island(cx: number, top: number, cz: number, w: number, d: number, depth = 2, style: BlockStyle = "ground", under = true) {
    const b = this.block(cx - w / 2, top - depth, cz - d / 2, cx + w / 2, top, cz + d / 2, style);
    if (under && w >= 2.5 && d >= 2.5) {
      let ww = w, dd = d, yy = top - depth, k = 0;
      while (ww > 1.4 && dd > 1.4 && k < 5) {
        const sh = 0.55 + this.r() * 0.2; ww = Math.max(1, Math.round(ww * sh)); dd = Math.max(1, Math.round(dd * sh)); const hh = 1 + Math.round(this.r() * 1.5);
        const ox = (this.r() - 0.5) * (w - ww) * 0.4, oz = (this.r() - 0.5) * (d - dd) * 0.4;
        const u = this.block(cx + ox - ww / 2, yy - hh, cz + oz - dd / 2, cx + ox + ww / 2, yy, cz + oz + dd / 2, "stone", false); u.under = true;
        yy -= hh; k++;
      }
    }
    return b;
  }
  coin(x: number, y: number, z: number) { this.c.pickups.push({ kind: "coin", x, y: y + 1.1, z, taken: false, room: this.room }); }
  coinLine(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, n: number, arc = 0) {
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); this.coin(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * arc, z0 + (z1 - z0) * t); }
  }
  pick(kind: PickKind, x: number, y: number, z: number, extra: Partial<Pickup> = {}) { this.c.pickups.push({ kind, x, y: y + 1, z, taken: false, room: this.room, ...extra }); }
  foe(foe: FoeId, x: number, y: number, z: number, area: Box, wave = 0, elite = false) { this.c.spawns.push({ foe, x, y, z, area, wave, elite: elite || (this.twist === "elite" && this.chance(0.35)), room: this.room }); }
  decor(kind: string, x: number, y: number, z: number, s = 1) { this.c.decor.push({ kind, x, y, z, s, r: this.r() * Math.PI * 2, v: this.r() }); }
  dress(b: Box, n: number, kinds: string[]) {
    for (let i = 0; i < n; i++) {
      const x = this.rnd(b.x0 + 0.6, b.x1 - 0.6), z = this.rnd(b.z0 + 0.6, b.z1 - 0.6);
      if (Math.abs(x - this.pathX(z)) < 1.6) continue;
      this.decor(this.pickOf(kinds), x, b.y1, z, 0.8 + this.r() * 0.5);
    }
  }
  pathX(z: number) { void z; return this.x; }
  /** a side island with bots that shoot at the path */
  nest(foes: FoeId[], side = this.chance(0.5) ? 1 : -1, dist = 0) {
    const d = dist || this.rnd(11, 20), cx = this.x + side * d, cz = this.z - this.rnd(2, 8), top = this.y + this.rnd(0.5, 5), w = this.rnd(4, 7);
    const b = this.island(cx, top, cz, w, w, 2);
    for (const f of foes) this.foe(f, cx + this.rnd(-w / 3, w / 3), top, cz + this.rnd(-w / 3, w / 3), b);
    if (this.chance(0.5)) this.decor("antenna", cx + w / 2 - 0.6, top, cz - w / 2 + 0.6);
    if (this.chance(0.3)) this.pick("coin", cx, top, cz);
    return b;
  }
  landing(kind: "check" | "plain" = "check") {
    const w = 8, d = 8, b = this.island(this.x, this.y, this.z - d / 2, w, d, 3);
    if (kind === "check") this.decor("checkpoint", this.x, this.y, this.z - 1.2);
    this.dress(b, 3, ["prop"]);
    this.z -= d;
    return b;
  }

  // ------------------------------------------------------------ run beats
  stones() {
    const n = this.int(3, 5);
    for (let i = 0; i < n; i++) {
      const gap = this.rnd(1.8, 3.4), s = this.rnd(2.4, 3.6), dy = this.pickOf([0, 0, 0.8, -0.8, 1]);
      this.x += this.rnd(-1.6, 1.6); this.y += dy; this.z -= gap;
      this.coin(this.x, this.y, this.z - s / 2);
      this.island(this.x, this.y, this.z - s / 2, s, s, 1.5);
      this.wp(this.x, this.y, this.z - s / 2);
      this.z -= s;
    }
  }
  bridge() {
    const len = this.rnd(10, 18), w = this.rnd(2, 3);
    this.z -= 1.5;
    const b = this.block(this.x - w / 2, this.y - 0.8, this.z, this.x + w / 2, this.y, this.z - len, "bridge");
    this.coinLine(this.x, this.y, this.z - 1, this.x, this.y, this.z - len + 1, Math.round(len / 2.2));
    this.decor("post", this.x - w / 2 + 0.2, this.y, this.z - 0.3); this.decor("post", this.x + w / 2 - 0.2, this.y, this.z - 0.3);
    this.decor("post", this.x - w / 2 + 0.2, this.y, this.z - len + 0.3); this.decor("post", this.x + w / 2 - 0.2, this.y, this.z - len + 0.3);
    if (this.chance(0.55)) this.nest(this.foePick(this.int(1, 2), ["grunt", "turret", "sniper"]));
    this.z -= len; void b;
    this.island(this.x, this.y, this.z - 2.5, 5, 5, 2); this.z -= 5;
  }
  padJump() {
    this.pad(0);
    const gap = this.rnd(9, 14), dy = this.rnd(-1, 2.5);
    this.coinLine(this.x, this.y + 1.5, this.z - 1.5, this.x, this.y + dy + 0.5, this.z - gap, 6, 4.5);
    this.z -= gap; this.y += dy;
    const s = this.rnd(5, 7); const b = this.island(this.x, this.y, this.z - s / 2, s, s, 2.5); this.dress(b, 2, ["prop"]); this.z -= s;
  }
  pad(_dz: number, vy = 15.5, fwd = 9) {
    const s = 4, b = this.island(this.x, this.y, this.z - s / 2, s, s, 2); void b;
    this.c.pads.push({ x: this.x, y: this.y, z: this.z - s / 2, vy: vy * (this.twist === "lowgrav" ? 0.8 : 1), fwd, dx: 0, dz: -1 });
    this.wp(this.x, this.y, this.z - s / 2);
    this.z -= s;
  }
  mover() {
    const axis: 0 | 1 = this.chance(0.5) ? 0 : 1, gap = this.rnd(9, 14), s = 3.2;
    this.z -= 0.5;
    const mz = this.z - gap / 2;
    const m: Mover = { x0: this.x - s / 2, y0: this.y - 0.7, z0: mz - s / 2, x1: this.x + s / 2, y1: this.y, z1: mz + s / 2, axis, amp: axis === 0 ? this.rnd(3, 5) : this.rnd(1.5, 3), period: this.rnd(3.2, 5), phase: this.r() * 6, off: 0, dOff: 0 };
    this.c.movers.push(m);
    this.wp(this.x, this.y, mz, this.c.movers.length - 1);
    this.coin(this.x, this.y + 0.3, mz);
    this.z -= gap; this.y += axis === 1 ? this.rnd(0, 1.5) : 0;
    this.island(this.x, this.y, this.z - 2.5, 5, 5, 2); this.z -= 5;
  }
  crumble() {
    const n = this.int(5, 9), s = 2.2;
    this.z -= 0.3;
    for (let i = 0; i < n; i++) {
      this.x += this.rnd(-0.6, 0.6);
      this.c.crumbles.push({ x0: this.x - s / 2, y0: this.y - 0.8, z0: this.z - s, x1: this.x + s / 2, y1: this.y, z1: this.z, state: 0, t: 0, vy: 0, dy: 0 });
      this.coin(this.x, this.y, this.z - s / 2);
      if (i % 2) this.wp(this.x, this.y, this.z - s / 2);
      this.z -= s + (this.chance(0.3) ? 0.8 : 0.1);
    }
    this.island(this.x, this.y, this.z - 2.5, 5, 5, 2); this.z -= 5;
  }
  lasers() {
    const len = this.rnd(14, 22), w = 4;
    this.block(this.x - w / 2, this.y - 1, this.z, this.x + w / 2, this.y, this.z - len, "metal");
    const n = Math.max(2, Math.round(len / 6.5));
    for (let i = 0; i < n; i++) {
      const z = this.z - (i + 0.7) * (len / (n + 0.4));
      this.c.lasers.push({ x0: this.x - w / 2, x1: this.x + w / 2, y: this.y, z, h: 2.4, period: this.rnd(2.2, 3.2), on: 0.5, phase: i * 0.9 + this.r() });
      this.decor("laserpost", this.x - w / 2 + 0.15, this.y, z); this.decor("laserpost", this.x + w / 2 - 0.15, this.y, z);
    }
    this.coinLine(this.x, this.y, this.z - 1, this.x, this.y, this.z - len + 1, Math.round(len / 2.5));
    this.z -= len;
  }
  stairs() {
    const n = this.int(4, 7), dir = this.chance(0.7) ? 1 : -1;
    for (let i = 0; i < n; i++) {
      this.y += dir * 1; this.z -= this.rnd(1.2, 2.2); this.x += this.rnd(-1, 1);
      this.island(this.x, this.y, this.z - 1.5, 3, 3, 1.5, i % 2 ? "stone" : "ground", false);
      this.coin(this.x, this.y, this.z - 1.5);
      this.wp(this.x, this.y, this.z - 1.5);
      this.z -= 3;
    }
  }
  rings() {
    this.pad(0, 17, 15);
    const gap = this.rnd(15, 19);
    for (let i = 0; i < 3; i++) { const t = (i + 1) / 4; this.c.rings.push({ x: this.x, y: this.y + 3 + Math.sin(t * Math.PI) * 6, z: this.z - gap * t }); }
    this.coinLine(this.x, this.y + 2, this.z - 2, this.x, this.y + 1, this.z - gap + 2, 10, 6);
    this.z -= gap;
    const b = this.island(this.x, this.y, this.z - 4, 8, 8, 3); this.dress(b, 3, ["prop"]); this.z -= 8;
  }
  skirmish() {
    const w = this.rnd(12, 16), d = this.rnd(12, 16);
    const b = this.island(this.x, this.y, this.z - d / 2, w, d, 3);
    const cz = this.z - d / 2;
    for (let i = 0; i < 3; i++) { const cx = this.x + this.rnd(-w / 3, w / 3), czz = cz + this.rnd(-d / 3, d / 3); if (Math.abs(cx - this.x) > 1.5) this.block(cx - 0.75, this.y, czz - 0.75, cx + 0.75, this.y + 1.5, czz + 0.75, "crate"); }
    const n = this.int(2, 4) + (this.n > 30 ? 1 : 0);
    for (let i = 0; i < n; i++) this.foe(this.foePick(1, ["grunt", "rusher", "bomber", "grunt", "spider"])[0], this.x + this.rnd(-w / 3, w / 3), this.y, cz + this.rnd(-d / 2.5, 0), b);
    if (this.chance(0.5)) this.pick(this.chance(0.5) ? "ammo" : "medkit", this.x + w / 2 - 1.2, this.y, cz);
    if (this.chance(0.3)) this.pick("power", this.x - w / 2 + 1.2, this.y, cz, { power: this.pickOf(["overdrive", "shield", "haste", "magnet", "jetpack", "bullettime", "ghost", "ammo"] as PowerId[]) });
    this.dress(b, 4, ["tree", "prop", "prop"]);
    this.z -= d;
  }
  spinner() {
    const s = 9, b = this.island(this.x, this.y, this.z - s / 2, s, s, 2, "metal"); void b;
    this.c.spinners.push({ x: this.x, y: this.y + 0.55, z: this.z - s / 2, len: s * 0.48, speed: this.rnd(1.4, 2.4) * (this.chance(0.5) ? 1 : -1), ang: this.r() * 6 });
    this.decor("hub", this.x, this.y, this.z - s / 2);
    this.coin(this.x + 2.5, this.y, this.z - s / 2); this.coin(this.x - 2.5, this.y, this.z - s / 2);
    this.z -= s;
  }
  drop() {
    this.z -= this.rnd(1.5, 2.5); this.y -= this.rnd(3, 6);
    const b = this.island(this.x, this.y, this.z - 4, 8, 8, 2.5); this.dress(b, 2, ["tree", "prop"]); this.z -= 8;
  }
  beams() {
    const n = this.int(3, 5);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, len = this.rnd(5, 8);
      const x1 = this.x + side * this.rnd(2.5, 4);
      this.block(Math.min(this.x, x1) - 0.6, this.y - 0.6, this.z - 0.6, Math.max(this.x, x1) + 0.6, this.y, this.z - len, "bridge");
      this.coinLine(this.x, this.y, this.z - 0.5, x1, this.y, this.z - len + 0.5, 3);
      this.x = x1; this.z -= len;
      this.wp(this.x, this.y, this.z + 0.6);
    }
    this.island(this.x, this.y, this.z - 2.5, 5, 5, 2); this.z -= 5;
  }
  waterfall(b: Box) { if (this.chance(0.5)) this.c.falls.push({ x: this.chance(0.5) ? b.x0 : b.x1, y: b.y1 - 0.2, z: (b.z0 + b.z1) / 2, h: this.rnd(14, 30) }); }

  foePick(n: number, prefer: FoeId[]): FoeId[] {
    const pool = prefer.filter((f) => this.foes.includes(f));
    const out: FoeId[] = [];
    for (let i = 0; i < n; i++) {
      let f: FoeId = pool.length ? this.pickOf(pool) : "grunt";
      if (this.twist === "snipers" && this.chance(0.4) && this.foes.includes("sniper")) f = "sniper";
      if (this.twist === "turrets" && this.chance(0.4)) f = "turret";
      if (this.twist === "spiders" && this.chance(0.35) && this.foes.includes("spider")) f = "spider";
      out.push(f);
    }
    return out;
  }
  /** the mix of bots for one arena wave */
  waveMix(n: number, wave: number): FoeId[] {
    const out: FoeId[] = [];
    const heavy = this.foes.filter((f) => f === "bulwark" || f === "brute" || f === "bomber");
    for (let i = 0; i < n; i++) {
      let f: FoeId = this.pickOf(this.foes.filter((x) => x !== "turret"));
      if (i === 0 && this.twist === "brutes" && this.foes.includes("brute")) f = "brute";
      else if (this.twist === "swarm" && this.chance(0.45)) f = "drone";
      else if (this.twist === "medics" && this.chance(0.2) && this.foes.includes("medic")) f = "medic";
      else if (this.twist === "spiders" && this.chance(0.35) && this.foes.includes("spider")) f = "spider";
      else if (wave > 1 && heavy.length && this.chance(0.15 + wave * 0.03)) f = this.pickOf(heavy);
      out.push(f);
    }
    return out;
  }
}

/** build the course of a stage */
export function buildCourse(st: StagePlan): Course {
  const g = new Gen();
  g.twist = st.twist; g.n = st.n;
  g.x = 0; g.y = 0; g.z = 0;
  const roomStart = (i: number, plan: RoomPlan): Room => {
    g.room = i; g.r = rngOf(plan.seed); g.foes = plan.foes;
    const z0 = g.z;
    const start = { x: g.x, y: g.y, z: g.z - 3 };
    const land = g.landing(); g.waterfall(land);
    const waypoints: Waypoint[] = []; g.wps = waypoints;
    return { i, plan, z0, z1: 0, start, end: { x: 0, y: 0, z: 0 }, gate: null, spots: [], air: [], core: null, boss: null, floorY: g.y, waypoints, center: { x: g.x, y: g.y, z: g.z }, size: 10 };
  };
  const finish = (room: Room) => {
    room.z1 = g.z; room.end = { x: g.x, y: g.y, z: g.z };
    room.waypoints.push({ x: g.x, y: g.y + 1.5, z: g.z });
    g.c.rooms.push(room);
  };
  const seal = (room: Room) => {
    // the force field across the bridge out of a sealed sector
    g.z -= 0.5;
    room.gate = g.block(g.x - 3, g.y, g.z, g.x + 3, g.y + 5, g.z - 0.6, "trim");
    g.block(g.x - 2, g.y - 1, g.z + 0.5, g.x + 2, g.y, g.z - 8, "bridge");
    g.decor("gatepost", g.x - 3.2, g.y, g.z - 0.3); g.decor("gatepost", g.x + 3.2, g.y, g.z - 0.3);
    g.z -= 8;
  };

  st.rooms.forEach((plan, i) => {
    const room = roomStart(i, plan);
    const lowMin = g.y - 30;
    switch (plan.kind) {
      case "run": case "gauntlet": {
        const beats: (() => void)[] = plan.kind === "run"
          ? [() => g.stones(), () => g.bridge(), () => g.padJump(), () => g.mover(), () => g.crumble(), () => g.lasers(), () => g.stairs(), () => g.rings(), () => g.skirmish(), () => g.spinner(), () => g.drop(), () => g.beams(), () => g.skirmish()]
          : [() => gauntletBelt(g), () => g.lasers(), () => gauntletPush(g), () => g.crumble(), () => g.spinner(), () => gauntletTurrets(g)];
        let last = -1;
        for (let k = 0; k < plan.beats; k++) {
          let b = Math.floor(g.r() * beats.length); if (b === last) b = (b + 1) % beats.length; last = b;
          if (plan.kind === "run" && g.twist === "crumble" && g.chance(0.3)) b = 4;
          beats[b]();
          room.waypoints.push({ x: g.x, y: g.y + 1.5, z: g.z });
          // the Legion watches the course: side islands of bots shooting at the path, more of them every world
          if (plan.kind === "run" && b !== 8 && b !== 12 && g.chance(Math.min(0.6, 0.34 + g.n * 0.003))) g.nest(g.foePick(g.int(1, 2) + (g.n > 25 && g.chance(0.5) ? 1 : 0), ["grunt", "sniper", "turret", "bomber", "grunt", "medic"]));
          if (g.y < lowMin) g.y = lowMin + 2;
          if (k % 5 === 4 && g.chance(0.6)) g.c.spawns.push({ foe: "drone", x: g.x + g.rnd(-6, 6), y: g.y + 5, z: g.z + 4, area: { x0: g.x - 12, y0: g.y, z0: g.z - 6, x1: g.x + 12, y1: g.y + 10, z1: g.z + 14 }, wave: 0, elite: false, room: i });
          if (k % 7 === 6) g.pick(g.chance(0.5) ? "ammo" : g.chance(0.5) ? "medkit" : "bomb", g.x, g.y, g.z + 2);
        }
        g.landing("plain");
        break;
      }
      case "climb": climbRoom(g, room, plan); break;
      case "arena": arenaRoom(g, room, plan, st); seal(room); break;
      case "defend": defendRoom(g, room, plan); seal(room); break;
      case "boss": bossRoom(g, room); break;
    }
    finish(room);
  });
  g.c.end = { x: g.x, y: g.y, z: g.z };
  return g.c;
}

function gauntletBelt(g: Gen) {
  const len = g.rnd(14, 22), w = 5;
  g.block(g.x - w / 2, g.y - 1, g.z, g.x + w / 2, g.y, g.z - len, "metal");
  g.c.conveyors.push({ x0: g.x - w / 2, y0: g.y - 0.1, z0: g.z - len, x1: g.x + w / 2, y1: g.y + 0.1, z1: g.z, dz: g.rnd(3, 5.5) });
  g.coinLine(g.x, g.y, g.z - 1, g.x, g.y, g.z - len + 1, 6);
  if (g.chance(0.5)) g.c.lasers.push({ x0: g.x - w / 2, x1: g.x + w / 2, y: g.y, z: g.z - len / 2, h: 2.4, period: 2.6, on: 0.45, phase: g.r() * 3 });
  g.z -= len;
}
function gauntletPush(g: Gen) {
  const len = g.rnd(16, 22), w = 6;
  g.block(g.x - w / 2, g.y - 1, g.z, g.x + w / 2, g.y, g.z - len, "metal");
  const n = Math.max(2, Math.round(len / 7));
  for (let i = 0; i < n; i++) {
    const z = g.z - (i + 0.6) * (len / (n + 0.2));
    g.c.pushers.push({ x0: g.x - w / 2 - 2.2, y0: g.y, z0: z - 1, x1: g.x - w / 2, y1: g.y + 2.2, z1: z + 1, amp: w + 1, period: g.rnd(2.2, 3.4), phase: i * 1.1, off: 0 });
  }
  g.coinLine(g.x, g.y, g.z - 1, g.x, g.y, g.z - len + 1, 6);
  g.z -= len;
}
function gauntletTurrets(g: Gen) {
  const len = g.rnd(18, 26), w = 5;
  const b = g.block(g.x - w / 2, g.y - 1, g.z, g.x + w / 2, g.y, g.z - len, "bridge"); void b;
  for (let i = 0; i < 3; i++) {
    const side = i % 2 ? 1 : -1, z = g.z - (i + 0.5) * (len / 3);
    const t = g.block(g.x + side * (w / 2 + 3) - 1.5, g.y - 1, z - 1.5, g.x + side * (w / 2 + 3) + 1.5, g.y + 3, z + 1.5, "pillar");
    g.foe("turret", g.x + side * (w / 2 + 3), g.y + 3, z, t);
    for (let k = 0; k < 2; k++) { const zz = z + (k ? 2 : -2); g.block(g.x - 0.8 + side * 1.2, g.y, zz - 0.5, g.x + 0.8 + side * 1.2, g.y + 1.3, zz + 0.5, "cover"); }
  }
  g.coinLine(g.x, g.y, g.z - 1, g.x, g.y, g.z - len + 1, 7);
  g.z -= len;
}

function climbRoom(g: Gen, room: Room, plan: RoomPlan) {
  const cx = g.x, cz = g.z - 14, R = 9, baseY = g.y;
  g.island(cx, baseY, cz, 26, 26, 3);
  room.center = { x: cx, y: baseY, z: cz }; room.size = 13;
  let ang = Math.PI / 2, y = baseY;
  for (let k = 0; k < plan.beats; k++) {
    ang -= 0.62 + g.r() * 0.2; y += 1.3 + g.r() * 0.35;
    const px = cx + Math.cos(ang) * R, pz = cz + Math.sin(ang) * R;
    if (k % 4 === 3) {
      const b = g.island(px, y, pz, 6, 6, 1.6);
      for (const f of g.foePick(g.int(1, 2), ["sniper", "grunt", "bomber", "turret"])) g.foe(f, px + g.rnd(-1.5, 1.5), y, pz + g.rnd(-1.5, 1.5), b);
      g.pick(g.chance(0.5) ? "ammo" : "medkit", px, y, pz);
    } else if (k % 5 === 2) {
      // a jump pad a little below the line: it throws you up past the next step
      const py = y - 2.2;
      g.island(px, py, pz, 3.6, 3.6, 1.2, "metal", false);
      g.c.pads.push({ x: px, y: py, z: pz, vy: 17, fwd: 0, dx: 0, dz: 0 });
      g.coinLine(px, py + 1.5, pz, px, py + 4.5, pz, 3);
      room.waypoints.push({ x: px, y: py + 1.5, z: pz });
      y += 1;
      continue;
    } else g.island(px, y, pz, 3.6, 3.6, 1.2, k % 2 ? "stone" : "ground", false);
    g.coin(px, y, pz);
    room.waypoints.push({ x: px, y: y + 1.5, z: pz });
    if (k % 3 === 1) g.c.spawns.push({ foe: "drone", x: cx + g.rnd(-8, 8), y: y + 3, z: cz + g.rnd(-8, 8), area: { x0: cx - 14, y0: y - 4, z0: cz - 14, x1: cx + 14, y1: y + 8, z1: cz + 14 }, wave: 0, elite: false, room: room.i });
  }
  // the top deck on the tower, and the bridge out
  y += 1.3;
  g.block(cx - 3, baseY - 4, cz - 3, cx + 3, y - 2, cz + 3, "pillar");
  const top = g.island(cx, y, cz, 10, 10, 2, "metal");
  g.decor("flag", cx + 4, y, cz + 4);
  g.pick("bomb", cx - 3, y, cz + 3);
  g.wps.push({ x: cx, y: y + 1.5, z: cz });
  g.x = cx; g.y = y; g.z = cz - 5;
  g.block(g.x - 1.5, g.y - 0.8, g.z, g.x + 1.5, g.y, g.z - 12, "bridge");
  g.wps.push({ x: cx, y: y + 1.5, z: g.z - 6 });
  g.z -= 12;
  g.landing("plain");
  void top;
}

function arenaRoom(g: Gen, room: Room, plan: RoomPlan, st: StagePlan) {
  const W = 34 + Math.min(10, Math.floor(st.n / 60)), D = 34 + Math.min(10, Math.floor(st.n / 60));
  g.block(g.x - 2, g.y - 0.6, g.z + 0.5, g.x + 2, g.y, g.z - 2.5, "bridge");
  g.z -= 2;
  const cx = g.x, cz = g.z - D / 2, y = g.y;
  const floor = g.island(cx, y, cz, W, D, 4);
  room.center = { x: cx, y, z: cz }; room.size = W / 2;
  // cover: crates, walls and pillars on a loose grid, the middle lane mostly open
  for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) {
    if (g.chance(0.45)) continue;
    const x = cx + gx * (W / 6) + g.rnd(-1.5, 1.5), z = cz + gz * (D / 6) + g.rnd(-1.5, 1.5);
    const k = g.r();
    if (k < 0.45) g.block(x - 0.8, y, z - 0.8, x + 0.8, y + 1.6, z + 0.8, "crate");
    else if (k < 0.75) { const along = g.chance(0.5); g.block(x - (along ? 2.4 : 0.5), y, z - (along ? 0.5 : 2.4), x + (along ? 2.4 : 0.5), y + 1.4, z + (along ? 0.5 : 2.4), "cover"); }
    else g.block(x - 1, y, z - 1, x + 1, y + 4 + g.r() * 3, z + 1, "pillar");
  }
  // raised ledges on the sides with stairs and pads
  for (const side of [-1, 1]) {
    const lx = cx + side * (W / 2 - 3), lz = cz - D / 6;
    const ledge = g.block(lx - 3, y, lz - 7, lx + 3, y + 3.5, lz + 7, "stone");
    for (let s = 0; s < 3; s++) g.block(lx - side * (4 + s * 1.2) - 0.6, y, lz + 7 - 1.2, lx - side * (4 + s * 1.2) + 0.6, y + 3.5 - s * 1.1, lz + 7 + 0.2, "stone");
    room.spots.push({ x: lx, y: y + 3.5, z: lz, area: ledge });
    g.pick(g.chance(0.5) ? "ammo" : "medkit", lx, y + 3.5, lz + 5);
  }
  g.c.pads.push({ x: cx, y, z: cz + D / 2 - 3, vy: 14, fwd: 4, dx: 0, dz: -1 });
  // glitch portals: where the waves come in
  const farZ = cz - D / 2 + 4;
  for (const px of [-W / 3, 0, W / 3]) { room.spots.push({ x: cx + px, y, z: farZ, area: floor }); g.decor("portal", cx + px, y, farZ - 1.5); }
  room.spots.push({ x: cx - W / 2 + 4, y, z: cz + D / 4, area: floor }, { x: cx + W / 2 - 4, y, z: cz + D / 4, area: floor });
  room.air.push({ x: cx, y: y + 9, z: cz - D / 4, area: { x0: cx - W / 2, y0: y + 4, z0: cz - D / 2, x1: cx + W / 2, y1: y + 14, z1: cz + D / 2 } });
  for (let w = 0; w < plan.waves; w++) {
    const mix = g.waveMix(plan.perWave + w * 2, w);
    mix.forEach((f, k) => {
      const s = f === "drone" ? g.pickOf(room.air) : g.pickOf(room.spots);
      g.c.spawns.push({ foe: f, x: s.x + g.rnd(-2.5, 2.5), y: s.y, z: s.z + g.rnd(-2.5, 2.5), area: s.area, wave: w + 1, elite: (w >= 2 && k === 0) || (g.twist === "elite" && g.chance(0.3)), room: room.i });
    });
  }
  // loot: a gun crate, a power orb, health and ammo
  g.pick("gun", cx + g.rnd(-6, 6), y, cz + D / 4);
  g.pick("power", cx, y, cz, { power: g.pickOf(["overdrive", "shield", "haste", "bullettime", "ammo", "ghost"] as PowerId[]) });
  g.pick("medkit", cx - W / 4, y, cz + D / 3); g.pick("ammo", cx + W / 4, y, cz + D / 3);
  g.pick("bomb", cx, y, cz - D / 4);
  if (g.chance(0.4)) g.pick("heart", cx + g.rnd(-8, 8), y, cz - D / 3);
  if (g.chance(0.35)) g.pick("gem", cx + g.rnd(-10, 10), y, cz + g.rnd(-10, 10));
  g.dress(floor, 8, ["tree", "prop", "lamp"]);
  room.waypoints.push({ x: cx, y: y + 1.5, z: cz });
  g.z = cz - D / 2; g.x = cx;
}

function defendRoom(g: Gen, room: Room, plan: RoomPlan) {
  const W = 30, D = 30;
  g.block(g.x - 2, g.y - 0.6, g.z + 0.5, g.x + 2, g.y, g.z - 2.5, "bridge");
  g.z -= 2;
  const cx = g.x, cz = g.z - D / 2, y = g.y;
  const floor = g.island(cx, y, cz, W, D, 4);
  room.center = { x: cx, y, z: cz }; room.size = W / 2;
  room.core = { x: cx, y, z: cz };
  g.block(cx - 2, y, cz - 2, cx + 2, y + 0.8, cz + 2, "metal");
  // a ring of low walls around the core, gaps on four sides
  for (let k = 0; k < 8; k++) {
    if (k % 2 === 0) continue;
    const a = (k / 8) * Math.PI * 2, x = cx + Math.cos(a) * 7, z = cz + Math.sin(a) * 7;
    g.block(x - 1.6, y, z - 1.6, x + 1.6, y + 1.3, z + 1.6, "cover");
  }
  // three approach islands the Legion comes from, joined by bridges
  for (const [ox, oz] of [[-1, -0.2], [1, -0.2], [0, -1]] as const) {
    const ix = cx + ox * (W / 2 + 9), iz = cz + oz * (D / 2 + 9);
    const isl = g.island(ix, y + 1, iz, 9, 9, 3);
    g.decor("portal", ix, y + 1, iz);
    const bx0 = Math.min(cx + ox * (W / 2), ix - ox * 4.5), bx1 = Math.max(cx + ox * (W / 2), ix - ox * 4.5);
    if (ox !== 0) g.block(bx0, y - 0.6, iz - 1.5, bx1, y + 0.4, iz + 1.5, "bridge");
    else g.block(ix - 1.5, y - 0.6, cz - D / 2, ix + 1.5, y + 0.4, iz + 4.5, "bridge");
    room.spots.push({ x: ix, y: y + 1, z: iz, area: isl });
  }
  room.air.push({ x: cx, y: y + 10, z: cz, area: { x0: cx - W / 2, y0: y + 5, z0: cz - D / 2, x1: cx + W / 2, y1: y + 14, z1: cz + D / 2 } });
  for (let w = 0; w < plan.waves; w++) {
    const mix = g.waveMix(plan.perWave + w, w);
    mix.forEach((f) => {
      const s = f === "drone" ? room.air[0] : g.pickOf(room.spots);
      g.c.spawns.push({ foe: f === "turret" ? "grunt" : f, x: s.x + g.rnd(-2, 2), y: s.y, z: s.z + g.rnd(-2, 2), area: s.area, wave: w + 1, elite: w >= 3 && g.chance(0.2), room: room.i });
    });
  }
  g.pick("medkit", cx - 9, y, cz + 9); g.pick("ammo", cx + 9, y, cz + 9); g.pick("ammo", cx - 9, y, cz - 9); g.pick("bomb", cx + 9, y, cz - 9);
  g.pick("power", cx, y, cz + 11, { power: "shield" });
  g.dress(floor, 6, ["lamp", "prop"]);
  room.waypoints.push({ x: cx, y: y + 1.5, z: cz });
  g.z = cz - D / 2; g.x = cx;
}

function bossRoom(g: Gen, room: Room) {
  const R = 24;
  g.block(g.x - 2.5, g.y - 0.6, g.z + 0.5, g.x + 2.5, g.y, g.z - 4, "bridge");
  g.z -= 3;
  const cx = g.x, cz = g.z - R, y = g.y;
  // a round floor made of rings of blocks
  for (let gx = -R; gx < R; gx += 4) for (let gz = -R; gz < R; gz += 4) {
    const dx = gx + 2, dz = gz + 2; if (dx * dx + dz * dz > R * R) continue;
    g.block(cx + gx, y - 4, cz + gz, cx + gx + 4, y, cz + gz + 4, "ground").under = false;
  }
  for (let k = 0; k < 6; k++) { const s = 6 - k; g.block(cx - s * 2.5, y - 4 - (k + 1) * 2, cz - s * 2.5, cx + s * 2.5, y - 4 - k * 2, cz + s * 2.5, "stone", false).under = true; }
  room.center = { x: cx, y, z: cz }; room.size = R;
  // pillars to hide behind, ledges with pads, and a trim ring
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3, x = cx + Math.cos(a) * R * 0.62, z = cz + Math.sin(a) * R * 0.62;
    g.block(x - 1.3, y, z - 1.3, x + 1.3, y + 5, z + 1.3, "pillar");
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4, x = cx + Math.cos(a) * (R - 3), z = cz + Math.sin(a) * (R - 3);
    const l = g.block(x - 2.5, y, z - 2.5, x + 2.5, y + 4, z + 2.5, "stone");
    g.c.pads.push({ x: x - Math.cos(a) * 4.5, y, z: z - Math.sin(a) * 4.5, vy: 13, fwd: 0, dx: 0, dz: 0 });
    g.pick(k % 2 ? "ammo" : "medkit", x, y + 4, z); void l;
  }
  g.pick("power", cx, y, cz + R * 0.5, { power: "overdrive" });
  g.pick("bomb", cx - 6, y, cz + R * 0.6);
  room.boss = { x: cx, y, z: cz - R * 0.25, r: R };
  room.spots.push({ x: cx, y, z: cz, area: { x0: cx - R * 0.7, y0: y, z0: cz - R * 0.7, x1: cx + R * 0.7, y1: y + 1, z1: cz + R * 0.7 } });
  room.air.push({ x: cx, y: y + 9, z: cz, area: { x0: cx - R * 0.7, y0: y + 5, z0: cz - R * 0.7, x1: cx + R * 0.7, y1: y + 12, z1: cz + R * 0.7 } });
  room.waypoints.push({ x: cx, y: y + 1.5, z: cz });
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.decor("brazier", cx + Math.cos(a) * (R - 0.8), y, cz + Math.sin(a) * (R - 0.8)); }
  g.z = cz - R; g.x = cx;
}

/** does a point stand on / inside a box (with a margin) */
export const inBox = (b: Box, x: number, y: number, z: number, m = 0) => x >= b.x0 - m && x <= b.x1 + m && y >= b.y0 - m && y <= b.y1 + m && z >= b.z0 - m && z <= b.z1 + m;
