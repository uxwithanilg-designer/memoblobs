// Flarepoint Heroes — the match itself, with no drawing (so it can also be played out by bots alone, to test the
// stages). A fixed 60 steps a second. Everyone on the field is an Actor — you, your team, the rivals, the Warden's
// drones — moved by a command each step: a stick, where they look, and buttons (fire, aim, jump, the two powers,
// reload, swap guns, flip a card). The bots make their commands in bots.ts; yours come from the session (touch, keys,
// mouse). Bodies move on the map's height field: half a metre is a step, a metre is a jump, jump pads throw you onto
// rooftops. Guns fire instantly along the aim, spread by how steady you are, falling off with range, harder on the
// head; throws fly (the Boom Jar and Shock Orb arc and burst, the Star Blade and Hatchet fly straight). Health comes
// back after a few quiet seconds; a takedown sends you back to your spawn after three. Then the match type keeps
// score: takedowns, time on the Flare Point, relics brought to the altar, rungs of the Gun Ladder, the cart's road,
// or the Warden's health. Things that happen go out as events for the sound, the effects and the screen.
import { Rng, angDiff, clamp, hash } from "./core";
import { BOT_NAMES, CARDS, FLARE_MARKS, GUNS, HEROES, LADDER, PRIMARY, heroById, type CardId, type GunId, type HeroId, type ThrowKind } from "./gear";
import { ArenaMap, STEP } from "./map";
import type { MatchMode, StageDef } from "./stages";
import { Brain } from "./bots";

export const DT = 1 / 60;
export const R = 0.36;
export const EYE = 1.55;
const RUN = 6.3;
const JUMP_V = 7.6;
const RESPAWN = 3.5;

export interface Cmd { mx: number; mz: number; yaw: number; pitch: number; fire: boolean; ads: boolean; jump: boolean; q: boolean; e: boolean; reload: boolean; swap: boolean; flip: boolean }
export const noCmd = (): Cmd => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false, ads: false, jump: false, q: false, e: false, reload: false, swap: false, flip: false });

export interface Actor {
  id: number; team: number; name: string; hero: HeroId; skin: string; kind: "hero" | "drone";
  me: boolean; bot: boolean; gone: boolean;
  x: number; y: number; z: number; px: number; py: number; pz: number; vx: number; vy: number; vz: number;
  yaw: number; pitch: number; ground: boolean; airJumps: number; size: number;
  hp: number; maxHp: number; shield: number; shieldT: number; alive: boolean; respawnT: number; invT: number; hurtT: number;
  guns: [GunId, GunId]; slot: number; mag: [number, number]; reloadT: number; fireT: number; burst: number; spread: number; swapT: number;
  ads: boolean; adsK: number;
  qT: number; eT: number; slowT: number; stunT: number; markT: number;
  dashT: number; dashX: number; dashZ: number; dashHit: number[];
  grapT: number; gx: number; gy: number; gz: number;
  flare: number; marks: number; cards: CardId[]; ready: number;
  kills: number; deaths: number; assists: number; streak: number; multi: number; multiT: number; rung: number; rungK: number; carry: number;
  dmgBy: Map<number, number>;
  lastHitBy: number; koBy: number; koHow: string;
  cmd: Cmd; prevJump: boolean; prevQ: boolean; prevE: boolean; prevSwap: boolean; prevReload: boolean; prevFlip: boolean;
  brain: Brain | null;
  /** moved this step (for the footsteps) */
  moving: number;
}

export interface Proj { id: number; kind: ThrowKind | "bolt"; owner: number; team: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; grav: number; done: boolean }
export interface Relic { id: number; x: number; y: number; z: number; t: number; n: number }
export interface Strike { x: number; z: number; r: number; t: number; dmg: number; kind: "rocket" }
export interface Wave { r: number; speed: number; max: number; hit: Set<number>; y: number }
export interface Boss {
  x: number; z: number; yaw: number; hp: number; maxHp: number; phase: number; t: number; act: string; actT: number;
  laser: number; laserFrom: number; laserTo: number; laserHit: Set<number>; walkX: number; walkZ: number; hurtT: number; down: boolean;
}

export type Ev =
  | { k: "shot"; a: number; gun: GunId; x: number; y: number; z: number; tx: number; ty: number; tz: number; hit: number }
  | { k: "hit"; a: number; v: number; dmg: number; head: boolean; x: number; y: number; z: number; kill: boolean }
  | { k: "ko"; a: number; v: number; how: string; head: boolean; x: number; y: number; z: number; multi: number; streak: number }
  | { k: "spawn"; a: number } | { k: "reload"; a: number } | { k: "empty"; a: number } | { k: "swap"; a: number }
  | { k: "jump"; a: number; air: boolean } | { k: "land"; a: number; hard: boolean } | { k: "pad"; a: number }
  | { k: "throw"; a: number; kind: ThrowKind } | { k: "boom"; a: number; kind: ThrowKind | "rocket" | "drone"; x: number; y: number; z: number; r: number }
  | { k: "slam"; a: number; x: number; y: number; z: number } | { k: "dash"; a: number } | { k: "grapple"; a: number; x: number; y: number; z: number } | { k: "blink"; a: number; fx: number; fy: number; fz: number }
  | { k: "stun"; v: number } | { k: "slow"; v: number } | { k: "mark"; v: number } | { k: "projhit"; a: number; v: number; kind: ThrowKind | "bolt"; x: number; y: number; z: number }
  | { k: "card"; a: number; tier: number } | { k: "flip"; a: number; card: CardId }
  | { k: "zone"; who: number } | { k: "relic_drop"; x: number; y: number; z: number } | { k: "relic_pick"; a: number; n: number } | { k: "relic_bank"; a: number; n: number; team: number }
  | { k: "cart"; state: "move" | "stop" | "back" | "contest" } | { k: "checkpoint"; i: number }
  | { k: "rung"; a: number; rung: number } | { k: "lead"; team: number } | { k: "close"; team: number }
  | { k: "warn"; kind: "barrage" | "laser" | "stomp" | "drones"; x: number; z: number } | { k: "strike"; x: number; z: number; r: number } | { k: "stomp"; x: number; z: number } | { k: "boss_hit"; dmg: number; weak: boolean; x: number; y: number; z: number } | { k: "boss_phase"; phase: number } | { k: "boss_down" }
  | { k: "overtime" } | { k: "end"; win: boolean; why: string };

export interface SimOpts { hero: HeroId; skin: string; gun: GunId; assist: number; auto: boolean }

export class Sim {
  readonly def: StageDef;
  readonly mode: MatchMode;
  readonly m: ArenaMap;
  readonly rng: Rng;
  t = 0; time: number; overtime = false;
  actors: Actor[] = [];
  me!: Actor;
  projs: Proj[] = []; relics: Relic[] = []; strikes: Strike[] = []; waves: Wave[] = [];
  boss: Boss | null = null;
  score = [0, 0];
  cartS = 0; cartIdle = 0; cartState: "move" | "stop" | "back" | "contest" = "stop"; cartLen = 0; nextCheck = 0;
  zoneWho = -1;
  over: { win: boolean; why: string } | null = null;
  events: Ev[] = [];
  grav: number;
  private ids = 1;
  private lead = -1; private closeSaid = [false, false];
  private fields = new Map<number, Float32Array>();
  readonly opts: SimOpts;
  readonly foeDmg: number;
  readonly roofs: { x: number; y: number; z: number }[] = [];

  constructor(def: StageDef, o: SimOpts) {
    this.def = def; this.mode = def.mode; this.opts = o;
    this.rng = new Rng(hash(def.seed, 0x51a));
    this.m = new ArenaMap(def);
    this.time = def.time;
    this.grav = def.mutators.includes("lowgrav") ? 11 : 22;
    this.foeDmg = (0.55 + 0.45 * clamp(def.skill / 0.6, 0, 1)) * (1 - o.assist * 0.25);
    // flat rooftops worth hooking onto
    const m = this.m;
    for (const b of m.blocks) if (b.flat && (b.kind === "house" || b.kind === "tower") && b.y1 >= 2.4) this.roofs.push({ x: (b.x0 + b.x1) / 2, y: b.y1, z: (b.z0 + b.z1) / 2 });
    this.setup();
    if (this.mode === "cart" || this.mode === "hold") { let L = 0; for (let i = 1; i < m.cart.length; i++) L += Math.hypot(m.cart[i].x - m.cart[i - 1].x, m.cart[i].z - m.cart[i - 1].z); this.cartLen = L; }
  }

  // ---------------------------------------------------------------- who's playing
  private setup() {
    const d = this.def, rng = this.rng, ffa = this.mode === "ffa" || this.mode === "ladder";
    const assist = this.opts.assist;
    const names = rng.shuffle([...BOT_NAMES]);
    let ni = 0;
    const mk = (team: number, me: boolean, hero: HeroId, gun: GunId, skill: number): Actor => {
      const H = heroById(hero);
      const a: Actor = {
        id: this.ids++, team, name: me ? "You" : names[ni++ % names.length], hero, skin: me ? this.opts.skin : hero, kind: "hero", me, bot: !me, gone: false,
        x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: true, airJumps: 0, size: 1,
        hp: H.hp, maxHp: H.hp, shield: 0, shieldT: 0, alive: true, respawnT: 0, invT: 1.2, hurtT: 9,
        guns: [gun, "cannon"], slot: 0, mag: [0, 0], reloadT: 0, fireT: 0, burst: 0, spread: 0, swapT: 0, ads: false, adsK: 0,
        qT: 2, eT: 2, slowT: 0, stunT: 0, markT: 0, dashT: 0, dashX: 0, dashZ: 0, dashHit: [], grapT: 0, gx: 0, gy: 0, gz: 0,
        flare: 0, marks: 0, cards: [], ready: 0, kills: 0, deaths: 0, assists: 0, streak: 0, multi: 0, multiT: 0, rung: 0, rungK: 0, carry: 0,
        dmgBy: new Map(), lastHitBy: -1, koBy: -1, koHow: "", cmd: noCmd(), prevJump: false, prevQ: false, prevE: false, prevSwap: false, prevReload: false, prevFlip: false,
        brain: null, moving: 0,
      };
      if (d.mutators.includes("snipers")) a.guns = ["longshot", "cannon"];
      if (d.mutators.includes("shotguns")) a.guns = ["thunder", "cannon"];
      if (this.mode === "ladder") a.guns = [LADDER[0], LADDER[0]];
      a.mag = [this.magOf(a, 0), this.magOf(a, 1)];
      if (!me || this.opts.auto) a.brain = new Brain(this, a, skill, hash(d.seed, a.id));
      this.actors.push(a);
      return a;
    };
    const heroes = HEROES.map((h) => h.id);
    const botGun = (hero: HeroId): GunId => {
      const r = rng.next();
      if (r < 0.5) return heroById(hero).gun;
      const pool = PRIMARY.filter((g) => GUNS[g].unlock <= Math.max(4, d.n));
      return rng.pick(pool);
    };
    const foeSkill = clamp(d.skill - assist * 0.28, 0.02, 1);
    const allySkill = clamp(d.ally + assist * 0.15, 0, 1);
    this.me = mk(ffa ? 0 : 0, true, this.opts.hero, this.opts.gun, allySkill);
    if (this.mode === "boss") {
      for (let i = 0; i < d.us - 1; i++) { const h = rng.pick(heroes); mk(0, false, h, botGun(h), allySkill); }
      const maxHp = Math.round(42000 * (1 + d.d * 1.1) * (1 + Math.min(40, d.boss) * 0.01));
      this.boss = { x: 0, z: -(this.m.half - 8), yaw: Math.PI, hp: maxHp, maxHp, phase: 1, t: 0, act: "walk", actT: 4, laser: 0, laserFrom: 0, laserTo: 0, laserHit: new Set(), walkX: 0, walkZ: -4, hurtT: 0, down: false };
    } else if (ffa) {
      for (let i = 0; i < d.them; i++) { const h = rng.pick(heroes); mk(i + 1, false, h, botGun(h), foeSkill); }
    } else if (this.mode === "duel") {
      const h = rng.pick(heroes);
      const c = mk(1, false, h, botGun(h), clamp(foeSkill + 0.1, 0, 1));
      c.name = "Champion " + c.name;
    } else {
      for (let i = 0; i < d.us - 1; i++) { const h = rng.pick(heroes); mk(0, false, h, botGun(h), allySkill); }
      for (let i = 0; i < d.them; i++) { const h = rng.pick(heroes); mk(1, false, h, botGun(h), foeSkill); }
    }
    if (d.mutators.includes("giants")) for (const a of this.actors) if (a.team !== this.me.team) { a.size = 1.3; a.maxHp = Math.round(a.maxHp * 1.5); a.hp = a.maxHp; }
    for (const a of this.actors) this.place(a, true);
  }

  magOf(a: Actor, slot: number) { const g = GUNS[a.guns[slot]]; return Math.round(g.mag * (a.cards.includes("deepmag") ? 1.5 : 1)); }
  gunOf(a: Actor) { return GUNS[a.guns[a.slot]]; }
  enemies(a: Actor, b: Actor) { return a.team !== b.team; }
  get ffa() { return this.mode === "ffa" || this.mode === "ladder"; }

  /** put someone at a spawn: their team's yard, or (free-for-all) the open spot furthest from anyone */
  place(a: Actor, first = false) {
    const m = this.m;
    let s: { x: number; z: number; yaw: number };
    if (this.ffa) {
      let best = m.ffa[0], bd = -1;
      for (const p of m.ffa) {
        let near = 1e9;
        for (const o of this.actors) if (o !== a && o.alive && !o.gone) near = Math.min(near, Math.hypot(o.x - p.x, o.z - p.z));
        const sc = near + this.rng.next() * 3;
        if (sc > bd) { bd = sc; best = p; }
      }
      s = best;
    } else {
      const list = m.spawns[a.team === 0 ? 0 : 1];
      s = first ? list[this.actors.filter((o) => o.team === a.team).indexOf(a) % list.length] : list[this.rng.int(0, list.length - 1)];
    }
    a.x = a.px = s.x; a.z = a.pz = s.z; a.y = a.py = m.groundAt(s.x, s.z, R);
    a.vx = a.vy = a.vz = 0; a.yaw = s.yaw; a.pitch = 0;
    a.cmd.yaw = a.yaw; a.cmd.pitch = 0;
    a.alive = true; a.hp = a.maxHp; a.shield = 0; a.invT = first ? 0 : 1.2; a.hurtT = 9;
    a.slowT = a.stunT = a.markT = a.dashT = a.grapT = 0; a.reloadT = 0; a.spread = 0; a.carry = 0;
    a.mag = [this.magOf(a, 0), this.magOf(a, 1)];
    a.ground = true; a.airJumps = 0;
    if (!first) this.events.push({ k: "spawn", a: a.id });
  }

  // ---------------------------------------------------------------- the step
  step() {
    if (this.over) return;
    const dt = DT;
    this.t += dt;
    this.time -= dt;
    for (const a of this.actors) {
      if (a.gone) continue;
      a.px = a.x; a.py = a.y; a.pz = a.z;
      if (!a.alive) {
        if (a.kind === "drone") { a.gone = true; continue; }
        a.respawnT -= dt;
        if (a.respawnT <= 0) this.place(a);
        continue;
      }
      if (a.brain) a.cmd = a.brain.tick(dt);
      this.act(a, dt);
    }
    this.updateProjs(dt);
    this.updateMode(dt);
    if (this.boss) this.updateBoss(dt);
    // the clock
    if (!this.over && this.time <= 0) this.timeUp();
  }

  private act(a: Actor, dt: number) {
    const c = a.cmd, m = this.m, H = heroById(a.hero);
    const stunned = a.stunT > 0;
    a.invT = Math.max(0, a.invT - dt); a.hurtT += dt;
    a.slowT = Math.max(0, a.slowT - dt); a.stunT = Math.max(0, a.stunT - dt); a.markT = Math.max(0, a.markT - dt);
    if (a.shieldT > 0) { a.shieldT -= dt; if (a.shieldT <= 0) a.shield = 0; }
    const cdK = (a.cards.includes("overcharge") ? 2 : 1) * (this.def.mutators.includes("rush") ? 2.2 : 1);
    a.qT = Math.max(0, a.qT - dt * cdK); a.eT = Math.max(0, a.eT - dt * cdK);
    if (a.multiT > 0) { a.multiT -= dt; if (a.multiT <= 0) a.multi = 0; }
    // look
    if (!stunned) { a.yaw = c.yaw; a.pitch = clamp(c.pitch, -1.35, 1.35); }
    // health back after a quiet spell
    const mend = a.cards.includes("mender");
    if (a.hurtT > (mend ? 2.5 : 4.5) && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + (mend ? 24 : 13) * dt);
    // buttons (edges)
    const jumpE = c.jump && !a.prevJump, qE = c.q && !a.prevQ, eE = c.e && !a.prevE, swapE = c.swap && !a.prevSwap, relE = c.reload && !a.prevReload, flipE = c.flip && !a.prevFlip;
    a.prevJump = c.jump; a.prevQ = c.q; a.prevE = c.e; a.prevSwap = c.swap; a.prevReload = c.reload; a.prevFlip = c.flip;
    if (flipE && a.ready > 0) this.flip(a);

    // ---- moving
    const g = this.gunOf(a);
    a.ads = c.ads && !stunned && a.reloadT <= 0 && a.kind === "hero";
    a.adsK += ((a.ads ? 1 : 0) - a.adsK) * Math.min(1, dt * 12);
    let speed = RUN * H.speed * g.move * (a.cards.includes("swift") ? 1.14 : 1) * (a.slowT > 0 ? 0.6 : 1) * (a.ads ? 0.72 : 1) * (a.carry > 0 ? 0.95 : 1);
    if (stunned) speed = 0;
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
    let wx = rx * c.mx + fx * c.mz, wz = rz * c.mx + fz * c.mz;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    if (a.dashT > 0) {
      a.dashT -= dt;
      a.vx = a.dashX * 30; a.vz = a.dashZ * 30; a.vy = Math.max(a.vy, 0);
      for (const o of this.actors) {
        if (!o.alive || o.gone || !this.enemies(a, o) || a.dashHit.includes(o.id)) continue;
        if (Math.hypot(o.x - a.x, o.z - a.z) < 1.5 && Math.abs(o.y - a.y) < 1.8) { a.dashHit.push(o.id); this.hurt(o, a, H.e.dmg, false, "Dash Cut"); }
      }
      if (this.boss && Math.hypot(this.boss.x - a.x, this.boss.z - a.z) < 3) { if (!a.dashHit.includes(-9)) { a.dashHit.push(-9); this.hurtBoss(a, H.e.dmg, false, a.x, a.y + 1, a.z); } }
    } else if (a.grapT > 0) {
      a.grapT -= dt;
      const dx = a.gx - a.x, dy = a.gy + 0.3 - a.y, dz = a.gz - a.z, L = Math.hypot(dx, dy, dz);
      if (L < 0.7 || a.grapT <= 0) { a.grapT = 0; a.vx *= 0.3; a.vz *= 0.3; a.vy = 3; }
      else { const sp = 24; a.vx = (dx / L) * sp; a.vy = (dy / L) * sp; a.vz = (dz / L) * sp; }
    } else {
      const k = a.ground ? 14 : 3.5;
      a.vx += (wx * speed - a.vx) * Math.min(1, dt * k);
      a.vz += (wz * speed - a.vz) * Math.min(1, dt * k);
    }
    // jumping (and a second jump in the air with the Spring card)
    if (jumpE && !stunned && a.kind === "hero") {
      if (a.ground) { a.vy = JUMP_V; a.ground = false; this.events.push({ k: "jump", a: a.id, air: false }); }
      else if (a.cards.includes("spring") && a.airJumps === 0) { a.vy = JUMP_V * 0.92; a.airJumps = 1; this.events.push({ k: "jump", a: a.id, air: true }); }
    }
    // gravity and moving (each way on its own, so you slide along walls)
    if (a.grapT <= 0 && a.kind === "hero") a.vy -= this.grav * dt;
    if (a.kind === "drone") a.vy = 0;
    const r = R * a.size;
    const nx = a.x + a.vx * dt;
    if (!m.blocked(nx, a.z, a.y, r)) a.x = nx; else { a.vx = 0; if (a.dashT > 0) a.dashT = 0; }
    const nz = a.z + a.vz * dt;
    if (!m.blocked(a.x, nz, a.y, r)) a.z = nz; else { a.vz = 0; if (a.dashT > 0) a.dashT = 0; }
    a.moving = a.ground ? Math.hypot(a.x - a.px, a.z - a.pz) / dt : 0;
    if (a.kind === "drone") { a.y = Math.max(a.y, m.groundAt(a.x, a.z, r) + 2.6); }
    else {
      const gy = m.groundAt(a.x, a.z, r * 0.8);
      const ny = a.y + a.vy * dt;
      if (ny <= gy && a.vy <= 0) {
        if (!a.ground) { this.events.push({ k: "land", a: a.id, hard: a.vy < -11 }); }
        a.y = gy; a.vy = 0; a.ground = true; a.airJumps = 0;
      } else if (a.ground && gy < a.y - 0.02 && gy > a.y - STEP && a.vy <= 0) {
        a.y = gy; // walking down a step
      } else { a.y = ny; a.ground = a.y <= gy + 0.001; }
      if (a.y < gy) a.y = gy;
      // a jump pad: off onto the roof it points at
      if (a.ground) {
        const pi = m.padIndex(a.x, a.z);
        if (pi >= 0) {
          const P = m.pads[pi];
          const up = 13.5 * (this.grav / 22) ** 0.5, dh = P.ty - a.y;
          const tf = (up + Math.sqrt(Math.max(0, up * up - 2 * this.grav * dh))) / this.grav;
          a.vy = up; a.vx = (P.tx - a.x) / tf; a.vz = (P.tz - a.z) / tf; a.ground = false;
          this.events.push({ k: "pad", a: a.id });
        }
      }
    }

    // ---- guns
    const slot = a.slot;
    if (swapE && this.mode !== "ladder" && a.swapT <= 0) { a.slot = 1 - a.slot; a.swapT = 0.35; a.reloadT = 0; a.burst = 0; this.events.push({ k: "swap", a: a.id }); }
    if (a.swapT > 0) a.swapT -= dt;
    if (a.reloadT > 0) { a.reloadT -= dt; if (a.reloadT <= 0) a.mag[slot] = this.magOf(a, slot); }
    a.fireT -= dt;
    const base = (a.ads ? g.ads : g.spread) + (a.ground ? 0 : 1.6) + (!a.ads && Math.hypot(a.vx, a.vz) > 2 ? 0.7 : 0);
    a.spread = Math.max(base, a.spread - 9 * dt);
    if (a.spread < base) a.spread = base;
    const wantReload = relE && a.mag[slot] < this.magOf(a, slot) && a.reloadT <= 0;
    if (wantReload) this.startReload(a);
    const firing = (c.fire || a.burst > 0) && !stunned && a.dashT <= 0 && a.grapT <= 0 && a.swapT <= 0 && a.reloadT <= 0;
    if (firing && a.fireT <= 0) {
      if (a.mag[slot] <= 0) { this.startReload(a); this.events.push({ k: "empty", a: a.id }); }
      else {
        this.fire(a, g);
        a.mag[slot]--;
        if (g.burst > 0) {
          if (a.burst <= 0) a.burst = g.burst;
          a.burst--;
          a.fireT = a.burst > 0 ? 0.075 : 1 / g.rate;
        } else a.fireT += 1 / g.rate;
        if (a.fireT < 0) a.fireT = 0;
        if (a.mag[slot] <= 0) a.burst = 0;
      }
    }
    if (a.fireT < -0.1) a.fireT = 0;
    if (a.mag[slot] <= 0 && a.reloadT <= 0 && !c.fire && a.burst <= 0) this.startReload(a);

    // ---- powers
    if (qE && a.qT <= 0 && !stunned && a.kind === "hero") this.throwIt(a);
    if (eE && a.eT <= 0 && !stunned && a.kind === "hero") this.move(a);
  }

  private startReload(a: Actor) {
    if (a.reloadT > 0) return;
    const g = this.gunOf(a);
    a.reloadT = g.reload * (a.cards.includes("quickhands") ? 0.6 : 1);
    a.burst = 0;
    this.events.push({ k: "reload", a: a.id });
  }

  /** the way someone is looking, as a unit vector */
  aimDir(a: Actor): [number, number, number] {
    const cp = Math.cos(a.pitch);
    return [-Math.sin(a.yaw) * cp, Math.sin(a.pitch), -Math.cos(a.yaw) * cp];
  }
  eye(a: Actor) { return a.y + (a.kind === "drone" ? 0.2 : EYE * a.size); }

  // ---------------------------------------------------------------- shooting
  private fire(a: Actor, g: typeof GUNS[GunId]) {
    const [dx0, dy0, dz0] = this.aimDir(a);
    const ox = a.x, oy = this.eye(a), oz = a.z;
    for (let p = 0; p < g.pellets; p++) {
      // a random direction inside the spread cone
      const sp = (a.spread * Math.PI) / 180;
      const ang = this.rng.next() * Math.PI * 2, rad = Math.sqrt(this.rng.next()) * Math.tan(sp / 2);
      // two axes across the aim
      let ux = -dz0, uz = dx0; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
      const vx = dy0 * uz - 0, vy = dz0 * ux - dx0 * uz, vz = -dy0 * ux;
      let dx = dx0 + (ux * Math.cos(ang) + vx * Math.sin(ang)) * rad, dy = dy0 + vy * Math.sin(ang) * rad, dz = dz0 + (uz * Math.cos(ang) + vz * Math.sin(ang)) * rad;
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      const wall = this.m.ray(ox, oy, oz, dx, dy, dz, g.range);
      let best = wall, hit: Actor | null = null, head = false, bossHit = false, bossWeak = false;
      for (const o of this.actors) {
        if (!o.alive || o.gone || !this.enemies(a, o)) continue;
        const h = rayActor(ox, oy, oz, dx, dy, dz, best, o);
        if (h) { best = h.t; hit = o; head = h.head; }
      }
      if (this.boss && !this.boss.down) {
        const h = rayBoss(ox, oy, oz, dx, dy, dz, best, this.boss);
        if (h) { best = h.t; hit = null; bossHit = true; bossWeak = h.weak; }
      }
      const tx = ox + dx * best, ty = oy + dy * best, tz = oz + dz * best;
      if (p === 0 || hit || bossHit) this.events.push({ k: "shot", a: a.id, gun: g.id, x: ox, y: oy, z: oz, tx, ty, tz, hit: hit ? hit.id : bossHit ? -9 : -1 });
      const fall = best <= g.near ? 1 : best >= g.far ? g.fall : 1 - ((best - g.near) / (g.far - g.near)) * (1 - g.fall);
      const mult = (a.cards.includes("ember") ? 1.2 : 1) * fall * (a.kind === "drone" ? 0.4 : 1);
      if (hit) {
        const hm = head ? g.head * (this.def.mutators.includes("headhunt") ? 1.5 : 1) : 1;
        this.hurt(hit, a, g.dmg * mult * hm, head, g.name);
      } else if (bossHit && this.boss) this.hurtBoss(a, g.dmg * mult * (bossWeak ? 1.8 : 1), bossWeak, tx, ty, tz);
    }
    a.spread = Math.min(g.maxSpread, a.spread + g.bloom);
  }

  /** damage someone; a takedown when it runs out */
  hurt(v: Actor, a: Actor | null, dmg: number, head: boolean, how: string) {
    if (!v.alive || v.invT > 0 || this.over) return;
    // the rivals hit softer in the early stages (and after a few tries at one)
    if (a && a.bot && a.team !== this.me.team) dmg *= this.foeDmg;
    if (a && a.cards.includes("leech") && a.alive) a.hp = Math.min(a.maxHp, a.hp + dmg * 0.25);
    let d = dmg;
    if (v.shield > 0) { const s = Math.min(v.shield, d); v.shield -= s; d -= s; }
    v.hp -= d; v.hurtT = 0;
    if (a) { v.dmgBy.set(a.id, this.t); v.lastHitBy = a.id; }
    const kill = v.hp <= 0;
    this.events.push({ k: "hit", a: a ? a.id : -1, v: v.id, dmg: Math.round(dmg), head, x: v.x, y: v.y + 1.2 * v.size, z: v.z, kill });
    if (a && v.brain) v.brain.hurtBy(a);
    if (kill) this.ko(v, a, how, head);
  }

  private ko(v: Actor, a: Actor | null, how: string, head: boolean) {
    v.alive = false; v.hp = 0; v.respawnT = RESPAWN; v.deaths++; v.streak = 0; v.koBy = a ? a.id : -1; v.koHow = how;
    v.dashT = 0; v.grapT = 0; v.vx = v.vz = 0;
    // relics: the one this takedown earns plus everything they were carrying
    if (this.mode === "relic" && v.kind === "hero") {
      const n = 1 + v.carry;
      v.carry = 0;
      this.relics.push({ id: this.ids++, x: v.x, y: v.y + 0.6, z: v.z, t: 30, n });
      this.events.push({ k: "relic_drop", x: v.x, y: v.y, z: v.z });
    }
    if (a && a !== v) {
      a.kills++; a.streak++; a.multi = a.multiT > 0 ? a.multi + 1 : 1; a.multiT = 4;
      this.gainFlare(a, 38);
      // assists: anyone else who hurt them in the last five seconds
      for (const [id, t] of v.dmgBy) if (id !== a.id && this.t - t < 5) { const o = this.byId(id); if (o) { o.assists++; this.gainFlare(o, 15); } }
      if (!this.ffa && this.mode !== "boss") {
        if (this.mode === "clash" || this.mode === "duel") { this.score[a.team === 0 ? 0 : 1]++; this.leadCheck(); }
      }
      if (this.mode === "ladder") {
        a.rungK++;
        if (a.rung >= LADDER.length - 1) { a.rung = LADDER.length; this.endFfa(); }
        else if (a.rungK >= 2) { a.rung++; a.rungK = 0; a.guns = [LADDER[a.rung], LADDER[a.rung]]; a.mag = [this.magOf(a, 0), this.magOf(a, 1)]; a.reloadT = 0; a.fireT = 0.2; this.events.push({ k: "rung", a: a.id, rung: a.rung }); }
      }
      if (this.mode === "ffa" && a.kills >= this.def.target) this.endFfa();
    }
    v.dmgBy.clear();
    this.events.push({ k: "ko", a: a ? a.id : -1, v: v.id, how, head, x: v.x, y: v.y, z: v.z, multi: a ? a.multi : 0, streak: a ? a.streak : 0 });
    if ((this.mode === "clash" || this.mode === "duel") && !this.over) {
      if (this.score[0] >= this.def.target) this.end(true, "score");
      else if (this.score[1] >= this.def.target) this.end(false, "score");
    }
  }

  byId(id: number) { return this.actors.find((a) => a.id === id) ?? null; }

  gainFlare(a: Actor, n: number) {
    if (a.kind !== "hero") return;
    a.flare += n;
    while (a.marks < FLARE_MARKS.length && a.flare >= FLARE_MARKS[a.marks]) {
      a.marks++; a.ready++;
      this.events.push({ k: "card", a: a.id, tier: a.marks });
      if (a.brain) this.flip(a);
    }
  }
  /** turn over the waiting card: a random perk of that mark's tier you don't have yet */
  flip(a: Actor) {
    if (a.ready <= 0) return;
    const tier = a.marks - a.ready + 1;
    const pool = CARDS.filter((c) => c.tier === tier && !a.cards.includes(c.id));
    a.ready--;
    if (!pool.length) return;
    const c = pool[this.rng.int(0, pool.length - 1)];
    a.cards.push(c.id);
    if (c.id === "titan") { a.maxHp += 40; a.hp += 40; }
    if (c.id === "deepmag") a.mag = [this.magOf(a, 0), this.magOf(a, 1)];
    this.events.push({ k: "flip", a: a.id, card: c.id });
  }

  // ---------------------------------------------------------------- powers
  private throwIt(a: Actor) {
    const H = heroById(a.hero), k = H.q.kind;
    const [dx, dy, dz] = this.aimDir(a);
    const ox = a.x + dx * 0.5, oy = this.eye(a) - 0.15, oz = a.z + dz * 0.5;
    const sp = k === "star" ? 38 : k === "hatchet" ? 30 : 19;
    const lift = k === "jar" || k === "orb" ? 3.5 : k === "hatchet" ? 1 : 0;
    this.projs.push({ id: this.ids++, kind: k, owner: a.id, team: a.team, x: ox, y: oy, z: oz, vx: dx * sp + a.vx * 0.3, vy: dy * sp + lift, vz: dz * sp + a.vz * 0.3, life: k === "star" ? 1.2 : 2.2, grav: k === "jar" || k === "orb" ? 20 : k === "hatchet" ? 7 : 0, done: false });
    a.qT = H.q.cd;
    this.events.push({ k: "throw", a: a.id, kind: k });
  }
  private move(a: Actor) {
    const H = heroById(a.hero), m = this.m;
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    switch (H.e.kind) {
      case "slam": {
        a.eT = H.e.cd;
        const cx = a.x + fx * 1.4, cz = a.z + fz * 1.4;
        this.events.push({ k: "slam", a: a.id, x: cx, y: a.y, z: cz });
        for (const o of this.actors) {
          if (!o.alive || o.gone || !this.enemies(a, o)) continue;
          const d = Math.hypot(o.x - cx, o.z - cz);
          if (d < 3.4 && Math.abs(o.y - a.y) < 2.2) {
            this.hurt(o, a, H.e.dmg * (1 - d / 6), false, "Hammer Slam");
            const L = Math.max(0.3, Math.hypot(o.x - a.x, o.z - a.z));
            o.vx += ((o.x - a.x) / L) * 9; o.vz += ((o.z - a.z) / L) * 9; o.vy = Math.max(o.vy, 5.5); o.ground = false;
          }
        }
        if (this.boss && Math.hypot(this.boss.x - cx, this.boss.z - cz) < 4.5) this.hurtBoss(a, H.e.dmg, false, cx, a.y + 1, cz);
        break;
      }
      case "dash": {
        a.eT = H.e.cd; a.dashT = 0.24; a.dashX = fx; a.dashZ = fz; a.dashHit = [];
        this.events.push({ k: "dash", a: a.id });
        break;
      }
      case "grapple": {
        const [dx, dy, dz] = this.aimDir(a);
        const oy = this.eye(a);
        const t = m.ray(a.x, oy, a.z, dx, dy, dz, 24);
        if (t >= 24 || t < 1.5) { a.eT = 1; break; }
        const hx = a.x + dx * t, hy = oy + dy * t, hz = a.z + dz * t;
        // hook the top of whatever it hit (step back off the wall onto the ledge)
        const top = Math.max(m.top(hx + dx * 0.3, hz + dz * 0.3), hy);
        const ex = hx + dx * 0.55, ez = hz + dz * 0.55;
        const ty = m.top(ex, ez) < 40 ? m.top(ex, ez) : top;
        a.gx = m.blocked(ex, ez, ty, R) ? hx - dx * 0.4 : ex; a.gz = m.blocked(ex, ez, ty, R) ? hz - dz * 0.4 : ez; a.gy = m.blocked(ex, ez, ty, R) ? hy : ty;
        a.grapT = Math.min(1.4, t / 22 + 0.3); a.eT = H.e.cd; a.ground = false;
        this.events.push({ k: "grapple", a: a.id, x: a.gx, y: a.gy, z: a.gz });
        break;
      }
      case "blink": {
        const fy = a.y;
        let ok = false;
        for (let d = 7; d >= 2; d -= 0.5) {
          const tx = a.x + fx * d, tz = a.z + fz * d;
          if (!m.inside(tx, tz)) continue;
          const gy = m.groundAt(tx, tz, R);
          if (gy > a.y + 1.2 || gy > 40) continue;
          // nothing solid on the way at chest height
          if (!m.sees(a.x, a.y + 1, a.z, tx, Math.max(gy, a.y) + 1, tz)) continue;
          const sx = a.x, sz = a.z;
          a.x = a.px = tx; a.z = a.pz = tz; a.y = a.py = gy; a.vy = 0; a.ground = true; ok = true;
          this.events.push({ k: "blink", a: a.id, fx: sx, fy, fz: sz });
          break;
        }
        a.eT = ok ? H.e.cd : 1;
        if (ok) { a.shield = 40; a.shieldT = 3; }
        break;
      }
    }
  }

  private updateProjs(dt: number) {
    const m = this.m;
    for (const p of this.projs) {
      if (p.done) continue;
      p.life -= dt;
      p.vy -= p.grav * dt;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt, nz = p.z + p.vz * dt;
      const sp = Math.hypot(p.vx, p.vy, p.vz) * dt;
      const t = m.ray(p.x, p.y, p.z, p.vx * dt / sp, p.vy * dt / sp, p.vz * dt / sp, sp);
      let hitA: Actor | null = null;
      if (p.kind === "star" || p.kind === "hatchet" || p.kind === "bolt") {
        for (const o of this.actors) {
          if (!o.alive || o.gone || o.team === p.team) continue;
          const dx = o.x - nx, dz = o.z - nz, dy = o.y + 1 * o.size - ny;
          if (dx * dx + dz * dz < (0.55 * o.size) ** 2 && Math.abs(dy) < 1 * o.size) { hitA = o; break; }
        }
        if (!hitA && p.team !== -1 && this.boss && !this.boss.down && Math.hypot(this.boss.x - nx, this.boss.z - nz) < 2 && ny < 7) {
          const own = this.byId(p.owner);
          this.hurtBoss(own, p.kind === "star" ? 42 : p.kind === "hatchet" ? 68 : 10, false, nx, ny, nz); p.done = true; continue;
        }
      }
      const own = this.byId(p.owner);
      if (hitA) {
        p.done = true;
        const H = own ? heroById(own.hero) : null;
        if (p.kind === "star") { this.hurt(hitA, own, H?.q.dmg ?? 42, false, "Star Blade"); hitA.slowT = 2.2; this.events.push({ k: "slow", v: hitA.id }); }
        else if (p.kind === "hatchet") { this.hurt(hitA, own, H?.q.dmg ?? 68, false, "Hatchet"); hitA.markT = 5; this.events.push({ k: "mark", v: hitA.id }); }
        else this.hurt(hitA, own, 9, false, "Drone");
        this.events.push({ k: "projhit", a: p.owner, v: hitA.id, kind: p.kind, x: nx, y: ny, z: nz });
        continue;
      }
      if (t < sp || p.life <= 0) {
        p.done = true;
        const hx = p.x + (p.vx * dt / sp) * t, hy = p.y + (p.vy * dt / sp) * t, hz = p.z + (p.vz * dt / sp) * t;
        if (p.kind === "jar" || p.kind === "orb") this.burst(own, p.kind, hx, hy, hz, p.team);
        else this.events.push({ k: "projhit", a: p.owner, v: -1, kind: p.kind, x: hx, y: hy, z: hz });
        continue;
      }
      p.x = nx; p.y = ny; p.z = nz;
    }
    this.projs = this.projs.filter((p) => !p.done);
  }
  private burst(own: Actor | null, kind: "jar" | "orb", x: number, y: number, z: number, team: number) {
    const H = own ? heroById(own.hero) : HEROES[0];
    const r = kind === "jar" ? 3.6 : 3.3, dmg = kind === "jar" ? 80 : 36;
    this.events.push({ k: "boom", a: own ? own.id : -1, kind, x, y, z, r });
    for (const o of this.actors) {
      if (!o.alive || o.gone || o.team === team) continue;
      const d = Math.hypot(o.x - x, o.y + 0.9 - y, o.z - z);
      if (d > r) continue;
      if (!this.m.sees(x, y + 0.3, z, o.x, o.y + 0.9, o.z)) continue;
      this.hurt(o, own, dmg * (1 - (d / r) * 0.55), false, kind === "jar" ? H.q.name : "Shock Orb");
      if (kind === "orb" && o.alive) { o.stunT = 1.3; this.events.push({ k: "stun", v: o.id }); }
    }
    if (this.boss && !this.boss.down && Math.hypot(this.boss.x - x, this.boss.z - z) < r + 2) this.hurtBoss(own, dmg, false, x, y, z);
  }

  // ---------------------------------------------------------------- the match types
  private updateMode(dt: number) {
    const m = this.m;
    // free flare just for being in the match, more for playing the objective
    for (const a of this.actors) if (a.alive && !a.gone && a.kind === "hero") this.gainFlare(a, 1.2 * dt);
    switch (this.mode) {
      case "point": {
        const n = [0, 0];
        for (const a of this.actors) {
          if (!a.alive || a.gone || a.kind !== "hero") continue;
          if (Math.hypot(a.x - m.zone.x, a.z - m.zone.z) <= m.zone.r && a.y < 2.5) { n[a.team === 0 ? 0 : 1]++; this.gainFlare(a, 2.4 * dt); }
        }
        const who = n[0] > 0 && n[1] > 0 ? 2 : n[0] > 0 ? 0 : n[1] > 0 ? 1 : -1;
        if (who !== this.zoneWho) { this.zoneWho = who; this.events.push({ k: "zone", who }); }
        if (who === 0 || who === 1) {
          const rate = 1 + 0.22 * Math.min(2, n[who] - 1);
          this.score[who] += rate * dt;
          this.leadCheck();
          if (this.score[who] >= this.def.target) this.end(who === 0, "score");
        }
        break;
      }
      case "relic": {
        for (const r of this.relics) {
          r.t -= dt;
          if (r.n <= 0) continue;
          for (const a of this.actors) {
            if (!a.alive || a.gone || a.kind !== "hero" || a.carry >= 12) continue;
            if (Math.hypot(a.x - r.x, a.z - r.z) < 1.2 && Math.abs(a.y + 0.6 - r.y) < 1.6) {
              a.carry += r.n; this.events.push({ k: "relic_pick", a: a.id, n: r.n }); r.n = 0; break;
            }
          }
        }
        this.relics = this.relics.filter((r) => r.n > 0 && r.t > 0);
        for (const a of this.actors) {
          if (!a.alive || a.gone || a.carry <= 0) continue;
          if (Math.hypot(a.x - m.altar.x, a.z - m.altar.z) <= m.altar.r) {
            const team = a.team === 0 ? 0 : 1;
            this.score[team] += a.carry;
            this.gainFlare(a, 30 * a.carry);
            this.events.push({ k: "relic_bank", a: a.id, n: a.carry, team });
            a.carry = 0;
            this.leadCheck();
            if (this.score[team] >= this.def.target) this.end(team === 0, "score");
          }
        }
        break;
      }
      case "cart": case "hold": {
        const p = this.cartPos();
        const attackers = this.mode === "cart" ? 0 : 1;
        let att = 0, def = 0;
        for (const a of this.actors) {
          if (!a.alive || a.gone || a.kind !== "hero") continue;
          if (Math.hypot(a.x - p.x, a.z - p.z) < 3.6 && Math.abs(a.y - p.y) < 2.5) { if ((a.team === 0 ? 0 : 1) === attackers) { att++; this.gainFlare(a, 2.2 * dt); } else { def++; this.gainFlare(a, 1.6 * dt); } }
        }
        let st: typeof this.cartState = "stop";
        if (att > 0 && def === 0) { this.cartS += (1.45 + 0.22 * Math.min(2, att - 1)) * dt; this.cartIdle = 0; st = "move"; }
        else if (att > def) { this.cartS += 0.55 * dt; this.cartIdle = 0; st = "move"; }
        else if (att > 0 && def > 0) { st = "contest"; this.cartIdle = 0; }
        else { this.cartIdle += dt; if (this.cartIdle > 7) { const floor = this.nextCheck > 0 ? this.checkS(this.nextCheck - 1) : 0; if (this.cartS > floor) { this.cartS = Math.max(floor, this.cartS - 0.45 * dt); st = "back"; } } }
        if (st !== this.cartState) { this.cartState = st; this.events.push({ k: "cart", state: st }); }
        while (this.nextCheck < m.checkpoints.length && this.cartS >= this.checkS(this.nextCheck)) {
          this.events.push({ k: "checkpoint", i: this.nextCheck });
          this.nextCheck++;
          this.time += 45;
        }
        if (this.cartS >= this.cartLen) this.end(this.mode === "cart", "cart");
        break;
      }
    }
  }
  private checkS(i: number) { const m = this.m; let L = 0; for (let k = 1; k <= m.checkpoints[i]; k++) L += Math.hypot(m.cart[k].x - m.cart[k - 1].x, m.cart[k].z - m.cart[k - 1].z); return L; }
  /** where the cart is now (and which way it faces) */
  cartPos() {
    const c = this.m.cart;
    let s = this.cartS;
    for (let i = 1; i < c.length; i++) {
      const L = Math.hypot(c[i].x - c[i - 1].x, c[i].z - c[i - 1].z);
      if (s <= L || i === c.length - 1) {
        const k = L > 0 ? clamp(s / L, 0, 1) : 0;
        const x = c[i - 1].x + (c[i].x - c[i - 1].x) * k, z = c[i - 1].z + (c[i].z - c[i - 1].z) * k;
        return { x, y: this.m.top(x, z), z, yaw: Math.atan2(-(c[i].x - c[i - 1].x), -(c[i].z - c[i - 1].z)) };
      }
      s -= L;
    }
    const e = c[c.length - 1];
    return { x: e.x, y: this.m.top(e.x, e.z), z: e.z, yaw: 0 };
  }
  get cartK() { return this.cartLen > 0 ? clamp(this.cartS / this.cartLen, 0, 1) : 0; }

  private leadCheck() {
    if (this.ffa || this.mode === "boss" || this.mode === "cart" || this.mode === "hold") return;
    const l = this.score[0] > this.score[1] ? 0 : this.score[1] > this.score[0] ? 1 : -1;
    if (l !== this.lead && l >= 0) this.events.push({ k: "lead", team: l });
    this.lead = l;
    for (const t of [0, 1]) if (!this.closeSaid[t] && this.score[t] >= this.def.target * 0.8 && this.def.target >= 5) { this.closeSaid[t] = true; this.events.push({ k: "close", team: t }); }
  }

  /** where you stand among everyone (free-for-all: takedowns; Gun Ladder: rung, then takedowns) */
  placeOf(a: Actor) {
    let p = 1;
    for (const o of this.actors) {
      if (o === a || o.kind !== "hero") continue;
      if (this.mode === "ladder" ? o.rung > a.rung || (o.rung === a.rung && o.kills > a.kills) : o.kills > a.kills || (o.kills === a.kills && o.deaths < a.deaths)) p++;
    }
    return p;
  }
  private endFfa() { const p = this.placeOf(this.me); this.end(p <= this.def.place, p <= this.def.place ? "place" : "place_lost"); }

  private timeUp() {
    switch (this.mode) {
      case "cart": this.end(false, "time"); return;
      case "hold": this.end(true, "time"); return;
      case "boss": this.end(false, "time"); return;
      case "ffa": case "ladder": this.endFfa(); return;
      default: {
        if (Math.floor(this.score[0]) === Math.floor(this.score[1]) && !this.overtime) { this.overtime = true; this.time = 30; this.events.push({ k: "overtime" }); return; }
        this.end(this.score[0] >= this.score[1], "time");
      }
    }
  }
  end(win: boolean, why: string) {
    if (this.over) return;
    this.over = { win, why };
    this.events.push({ k: "end", win, why });
  }

  // ---------------------------------------------------------------- the Warden
  hurtBoss(a: Actor | null, dmg: number, weak: boolean, x: number, y: number, z: number) {
    const B = this.boss;
    if (!B || B.down || this.over) return;
    B.hp -= dmg; B.hurtT = 0.12;
    if (a) this.gainFlare(a, dmg * 0.04);
    this.events.push({ k: "boss_hit", dmg: Math.round(dmg), weak, x, y, z });
    const ph = B.hp < B.maxHp * 0.34 ? 3 : B.hp < B.maxHp * 0.67 ? 2 : 1;
    if (ph !== B.phase) { B.phase = ph; this.events.push({ k: "boss_phase", phase: ph }); }
    if (B.hp <= 0) {
      B.hp = 0; B.down = true;
      this.events.push({ k: "boss_down" });
      for (const o of this.actors) if (o.kind === "drone" && o.alive) { o.alive = false; o.gone = true; }
      this.end(true, "boss");
    }
  }
  private updateBoss(dt: number) {
    const B = this.boss!, m = this.m;
    if (B.down) return;
    B.t += dt; B.actT -= dt; B.hurtT = Math.max(0, B.hurtT - dt);
    const heroes = this.actors.filter((a) => a.alive && !a.gone && a.team === 0 && a.kind === "hero");
    // face the nearest hero
    let tgt = heroes[0];
    for (const h of heroes) if (Math.hypot(h.x - B.x, h.z - B.z) < Math.hypot(tgt.x - B.x, tgt.z - B.z)) tgt = h;
    if (tgt) { const want = Math.atan2(-(tgt.x - B.x), -(tgt.z - B.z)); B.yaw += angDiff(B.yaw, want) * Math.min(1, dt * 1.5); }
    const fury = 1 + (B.phase - 1) * 0.3 + this.def.d * 0.4;
    // walk about the middle
    if (B.act === "walk") {
      const dx = B.walkX - B.x, dz = B.walkZ - B.z, L = Math.hypot(dx, dz);
      if (L > 0.5) { B.x += (dx / L) * 1.3 * dt; B.z += (dz / L) * 1.3 * dt; }
      if (B.actT <= 0) {
        const acts = ["barrage", "stomp", "laser", "barrage", "drones"];
        if (B.phase >= 2) acts.push("laser", "stomp");
        const drones = this.actors.filter((a) => a.kind === "drone" && a.alive).length;
        let act = acts[this.rng.int(0, acts.length - 1)];
        if (act === "drones" && drones >= 2 + B.phase) act = "barrage";
        B.act = act;
        B.actT = act === "barrage" ? 2.6 : act === "stomp" ? 1.6 : act === "laser" ? 3.2 : 1.4;
        this.events.push({ k: "warn", kind: act as "barrage", x: B.x, z: B.z });
        if (act === "barrage") {
          const n = Math.round(3 + B.phase * 1.5 + this.def.d * 2);
          for (let i = 0; i < n; i++) {
            const h = heroes[i % Math.max(1, heroes.length)];
            const px = h ? h.x + h.vx * 0.8 + this.rng.range(-3, 3) : this.rng.range(-8, 8), pz = h ? h.z + h.vz * 0.8 + this.rng.range(-3, 3) : this.rng.range(-8, 8);
            this.strikes.push({ x: clamp(px, -m.half + 3, m.half - 3), z: clamp(pz, -m.half + 3, m.half - 3), r: 2.4, t: 1.5 + i * 0.12, dmg: 34 * fury, kind: "rocket" });
          }
        }
        if (act === "laser") { const base = B.yaw + Math.PI; B.laserFrom = base - 1.2; B.laserTo = base + 1.2; if (this.rng.chance(0.5)) [B.laserFrom, B.laserTo] = [B.laserTo, B.laserFrom]; B.laser = 0; B.laserHit = new Set(); }
      }
    } else {
      if (B.act === "stomp" && B.actT <= 0.4 && !this.waves.length) { this.waves.push({ r: 2, speed: 10, max: 26, hit: new Set(), y: 0.7 }); this.events.push({ k: "stomp", x: B.x, z: B.z }); }
      if (B.act === "laser") B.laser = clamp(1 - (B.actT - 0.4) / 2.4, 0, 1);
      if (B.act === "drones" && B.actT <= 0.3) {
        const n = 1 + Math.min(2, B.phase);
        for (let i = 0; i < n; i++) this.spawnDrone(B.x + this.rng.range(-3, 3), B.z + this.rng.range(1, 3));
        B.actT = 0;
      }
      if (B.actT <= 0) {
        B.act = "walk"; B.actT = this.rng.range(2.2, 3.6) / fury; B.laser = 0;
        B.walkX = this.rng.range(-8, 8); B.walkZ = this.rng.range(-m.half + 9, -2);
      }
    }
    // the laser sweep: knee height from the Warden's eye, jump it
    if (B.act === "laser" && B.laser > 0 && B.laser < 1) {
      const ang = B.laserFrom + (B.laserTo - B.laserFrom) * B.laser;
      const lx = -Math.sin(ang), lz = -Math.cos(ang);
      for (const h of heroes) {
        if (B.laserHit.has(h.id)) continue;
        const rx = h.x - B.x, rz = h.z - B.z, along = rx * lx + rz * lz;
        if (along < 1 || along > 30) continue;
        const across = Math.abs(rx * lz - rz * lx);
        if (across < 0.8 && h.y < 0.9) { B.laserHit.add(h.id); this.hurt(h, null, 26 * fury, false, "Warden laser"); }
      }
    }
    // shockwaves
    for (const w of this.waves) {
      w.r += w.speed * dt;
      for (const h of heroes) {
        if (w.hit.has(h.id)) continue;
        const d = Math.hypot(h.x - B.x, h.z - B.z);
        if (Math.abs(d - w.r) < 0.7 && h.y < w.y) { w.hit.add(h.id); this.hurt(h, null, 30 * fury, false, "Warden stomp"); h.vy = 5; h.ground = false; }
      }
    }
    this.waves = this.waves.filter((w) => w.r < w.max);
    // rockets falling on the red rings
    for (const s of this.strikes) {
      s.t -= dt;
      if (s.t <= 0) {
        this.events.push({ k: "strike", x: s.x, z: s.z, r: s.r });
        for (const h of heroes) if (Math.hypot(h.x - s.x, h.z - s.z) < s.r && h.y < m.top(s.x, s.z) + 2.5) this.hurt(h, null, s.dmg, false, "Warden rockets");
      }
    }
    this.strikes = this.strikes.filter((s) => s.t > 0);
    // walking into the Warden pushes you off
    for (const h of heroes) {
      const dx = h.x - B.x, dz = h.z - B.z, d = Math.hypot(dx, dz);
      if (d < 2.2 && d > 0.01) { const nx = B.x + (dx / d) * 2.2, nz = B.z + (dz / d) * 2.2; if (!m.blocked(nx, nz, h.y, R)) { h.x = nx; h.z = nz; } }
    }
  }
  private spawnDrone(x: number, z: number) {
    const a: Actor = {
      ...this.actors[0], id: this.ids++, team: 1, name: "Drone", hero: "nova", skin: "nova", kind: "drone", me: false, bot: true, gone: false,
      x, y: this.m.top(x, z) + 3.5, z, px: x, py: 3.5, pz: z, vx: 0, vy: 0, vz: 0, size: 0.8, hp: 55 + this.def.d * 30, maxHp: 55 + this.def.d * 30, shield: 0, shieldT: 0, alive: true, invT: 0, hurtT: 9,
      guns: ["hornet", "hornet"], slot: 0, mag: [40, 40], reloadT: 0, fireT: 1, burst: 0, spread: 0, cards: [], flare: 0, marks: 0, ready: 0, dmgBy: new Map(), cmd: noCmd(), brain: null,
      kills: 0, deaths: 0, assists: 0, streak: 0, multi: 0, multiT: 0, rung: 0, rungK: 0, carry: 0, dashT: 0, grapT: 0, qT: 99, eT: 99, dashHit: [],
    };
    a.brain = new Brain(this, a, clamp(this.def.skill * 0.7, 0.05, 0.6), hash(this.def.seed, a.id));
    this.actors.push(a);
  }

  // ---------------------------------------------------------------- for the bots and the aim help
  /** the reverse route map to a square: how far every square is from it, walking */
  fieldTo(cell: number): Float32Array {
    let f = this.fields.get(cell);
    if (f) { this.fields.delete(cell); this.fields.set(cell, f); return f; }
    f = routeField(this.m, cell);
    this.fields.set(cell, f);
    if (this.fields.size > 72) { const k = this.fields.keys().next().value as number; this.fields.delete(k); }
    return f;
  }
  /** what's under the middle of your sights: the first rival the aim line meets before a wall */
  underSights(a: Actor, range = 90): Actor | null {
    const [dx, dy, dz] = this.aimDir(a);
    const oy = this.eye(a);
    const wall = this.m.ray(a.x, oy, a.z, dx, dy, dz, range);
    let best = wall, hit: Actor | null = null;
    for (const o of this.actors) {
      if (!o.alive || o.gone || !this.enemies(a, o)) continue;
      const h = rayActor(a.x, oy, a.z, dx, dy, dz, best, o, 1.25);
      if (h) { best = h.t; hit = o; }
    }
    return hit;
  }
  bossUnderSights(a: Actor) {
    if (!this.boss || this.boss.down) return false;
    const [dx, dy, dz] = this.aimDir(a);
    const oy = this.eye(a);
    const wall = this.m.ray(a.x, oy, a.z, dx, dy, dz, 120);
    return !!rayBoss(a.x, oy, a.z, dx, dy, dz, wall, this.boss);
  }
}

/** a ray against someone standing: a sphere for the head, an upright cylinder for the body */
export function rayActor(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, o: Actor, grow = 1): { t: number; head: boolean } | null {
  const s = o.size * grow;
  if (o.kind === "drone") {
    const t = raySphere(ox, oy, oz, dx, dy, dz, o.x, o.y + 0.1, o.z, 0.55 * s);
    return t >= 0 && t < max ? { t, head: false } : null;
  }
  // head
  const th = raySphere(ox, oy, oz, dx, dy, dz, o.x, o.y + 1.58 * o.size, o.z, 0.27 * s);
  // body: vertical cylinder
  let tb = -1;
  const rr = 0.4 * s, px = ox - o.x, pz = oz - o.z;
  const a = dx * dx + dz * dz, b = 2 * (px * dx + pz * dz), c = px * px + pz * pz - rr * rr;
  if (a > 1e-9) {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t < 0) continue;
        const y = oy + dy * t - o.y;
        if (y > 0.05 * o.size && y < 1.36 * o.size) { tb = t; break; }
      }
    }
  }
  let best = -1, head = false;
  if (th >= 0 && th < max) { best = th; head = true; }
  if (tb >= 0 && tb < max && (best < 0 || tb < best)) { best = tb; head = false; }
  return best >= 0 ? { t: best, head } : null;
}
function raySphere(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, cx: number, cy: number, cz: number, r: number) {
  const px = ox - cx, py = oy - cy, pz = oz - cz;
  const b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : c < 0 ? 0 : -1;
}
/** the Warden: a tall body you can hit anywhere, and the glowing core in its chest that takes double */
export function rayBoss(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, B: Boss): { t: number; weak: boolean } | null {
  const fx = -Math.sin(B.yaw), fz = -Math.cos(B.yaw);
  const tw = raySphere(ox, oy, oz, dx, dy, dz, B.x + fx * 1.15, 4.6, B.z + fz * 1.15, 0.75);
  const tb = raySphere(ox, oy, oz, dx, dy, dz, B.x, 4.4, B.z, 1.9);
  const tl = raySphere(ox, oy, oz, dx, dy, dz, B.x, 1.4, B.z, 1.5);
  if (tw >= 0 && tw < max) return { t: tw, weak: true };
  const t = Math.min(tb >= 0 ? tb : 1e9, tl >= 0 ? tl : 1e9);
  return t < max ? { t, weak: false } : null;
}

/** how far every square is from the goal square, walking (Dijkstra backwards over the step rules, jump pads included) */
export function routeField(m: ArenaMap, goal: number): Float32Array {
  const N = m.N, n = N * N;
  const dist = new Float32Array(n).fill(1e9);
  // a binary heap of (cost, cell)
  const hc = new Float32Array(n * 9 + 64), hi = new Int32Array(n * 9 + 64);
  let hn = 0;
  const push = (c: number, i: number) => { let k = hn++; while (k > 0) { const p = (k - 1) >> 1; if (hc[p] <= c) break; hc[k] = hc[p]; hi[k] = hi[p]; k = p; } hc[k] = c; hi[k] = i; };
  const pop = () => { const c = hc[0], i = hi[0]; const lc = hc[--hn], li = hi[hn]; let k = 0; for (;;) { let ch = 2 * k + 1; if (ch >= hn) break; if (ch + 1 < hn && hc[ch + 1] < hc[ch]) ch++; if (hc[ch] >= lc) break; hc[k] = hc[ch]; hi[k] = hi[ch]; k = ch; } hc[k] = lc; hi[k] = li; return [c, i] as const; };
  // pads lead into their target square: when working backwards, the target's cost passes to the pad
  const padsInto = new Map<number, number[]>();
  m.pads.forEach((p) => { const t = m.idx(p.tx, p.tz), s = m.idx(p.x, p.z); const l = padsInto.get(t); if (l) l.push(s); else padsInto.set(t, [s]); });
  dist[goal] = 0; push(0, goal);
  while (hn > 0) {
    const [c, v] = pop();
    if (c > dist[v]) continue;
    const i = v % N, j = (v - i) / N;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ui = i + di, uj = j + dj;
      if (ui < 0 || uj < 0 || ui >= N || uj >= N) continue;
      const u = uj * N + ui;
      const diag = di !== 0 && dj !== 0;
      if (diag) {
        // no cutting corners: both squares beside the diagonal must be walkable at about the same height
        const s1 = j * N + ui, s2 = uj * N + i;
        const hu = m.h[u];
        if (Math.abs(m.h[s1] - hu) > STEP || Math.abs(m.h[s2] - hu) > STEP || Math.abs(m.h[v] - hu) > STEP) continue;
      }
      const sc = m.stepCost(u, v, diag);
      if (sc < 0) continue;
      const nc = c + sc;
      if (nc < dist[u]) { dist[u] = nc; push(nc, u); }
    }
    const pl = padsInto.get(v);
    if (pl) for (const u of pl) { const nc = c + 3; if (nc < dist[u]) { dist[u] = nc; push(nc, u); } }
  }
  return dist;
}
