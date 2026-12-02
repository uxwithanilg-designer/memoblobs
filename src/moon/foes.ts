// Moonblade Ninja — the Ashen Clan and the yokai that serve it. Each kind fights its own way: ashigaru thrust their
// yari and lunge, archers keep their distance and arc arrows onto you, teppo gunners trace a red aim line before a shot
// you must dodge or cut, shield samurai block anything from the front, kunoichi dash in and throw kunai, oni brutes
// smash the ground into shockwaves, bomb monks lob fused bombs, crows swoop, lantern ghosts spit fireballs and burst,
// shadow hounds leap, crystal spiders drop on their threads, and rival ninja combo, dash and parry. Lookouts carry
// lanterns and watch with a cone of sight; if they see you they ring the alarm. Elites glow and hit harder; generals flee
// in smoke until the last fight. Projectiles can be cut out of the air — and an arrow cut back flies home.
import { bake, soldier, NINJA, type Fig, type Look } from "./rig";
import { beastFigs, type BeastFig } from "./beasts";
import type { FoeId } from "./worlds";
import type { Role } from "./level";
import { clamp } from "./util";

export interface FoeDef { name: string; hp: number; speed: number; reach: number; sight: number; coins: number; w: number; h: number; fly?: boolean; armor?: boolean; look?: Look; beast?: keyof typeof beastFigs }
const L = (o: Partial<Look> & Pick<Look, "suit" | "suit2" | "head" | "weapon">): Look => ({ scale: 1, skin: "#e8bc94", accent: "#8a2a2a", trim: "#3a3a44", eye: "#ffd25a", body: "slim", ...o });
export const FOES: Record<FoeId, FoeDef> = {
  grunt: { name: "Ashigaru", hp: 3, speed: 36, reach: 34, sight: 150, coins: 3, w: 12, h: 26, look: L({ suit: "#5a5048", suit2: "#2a2622", head: "jingasa", weapon: "spear", accent: "#8a2a2a", trim: "#4a4440", body: "armor" }) },
  archer: { name: "Clan Archer", hp: 2, speed: 32, reach: 220, sight: 230, coins: 3, w: 12, h: 26, look: L({ suit: "#3e5a3a", suit2: "#22301e", head: "band", hair: "#1a1410", weapon: "bow", accent: "#c8a040" }) },
  gunner: { name: "Teppo Gunner", hp: 3, speed: 28, reach: 260, sight: 260, coins: 4, w: 12, h: 26, look: L({ suit: "#3a4a6a", suit2: "#1e2638", head: "kasa", trim: "#a88a5a", weapon: "gun", accent: "#c83a2a" }) },
  shield: { name: "Shield Samurai", hp: 6, speed: 26, reach: 32, sight: 140, coins: 6, w: 14, h: 28, armor: false, look: L({ suit: "#6a2a24", suit2: "#2e1412", head: "kabuto", body: "armor", trim: "#8a3a30", weapon: "katana", shield: "#4a2a22", metal: "#2e2e38", crest: "#e8c04a" }) },
  kunoichi: { name: "Kunoichi", hp: 3, speed: 112, reach: 30, sight: 190, coins: 5, w: 11, h: 25, look: L({ suit: "#5a2a6a", suit2: "#2a1234", head: "pony", hair: "#1a0a1a", weapon: "kunai", twin: true, accent: "#ff5ab8", eye: "#ff8ae8" }) },
  brute: { name: "Oni Brute", hp: 14, speed: 34, reach: 52, sight: 160, coins: 12, w: 24, h: 44, armor: true, look: L({ scale: 1.6, skin: "#c83a2a", suit: "#c83a2a", suit2: "#8a2218", head: "oni", body: "bulky", weapon: "club", accent: "#e8c04a", hair: "#1a1010", eye: "#ffe04a", metal: "#2a2a30" }) },
  monk: { name: "Bomb Monk", hp: 3, speed: 30, reach: 180, sight: 200, coins: 4, w: 12, h: 26, look: L({ suit: "#d8862a", suit2: "#8a4a1a", head: "bald", body: "robe", weapon: "bomb", skin: "#d8a880", accent: "#5a2a1a" }) },
  crow: { name: "Karasu", hp: 2, speed: 70, reach: 200, sight: 200, coins: 3, w: 16, h: 12, fly: true, beast: "crow" },
  wisp: { name: "Chōchin Ghost", hp: 2, speed: 30, reach: 160, sight: 190, coins: 3, w: 14, h: 18, fly: true, beast: "wisp" },
  hound: { name: "Shadow Hound", hp: 2, speed: 150, reach: 70, sight: 200, coins: 3, w: 20, h: 12, beast: "hound" },
  spider: { name: "Crystal Spider", hp: 2, speed: 60, reach: 22, sight: 120, coins: 3, w: 18, h: 12, beast: "spider" },
  ninja: { name: "Rival Ninja", hp: 6, speed: 112, reach: 32, sight: 220, coins: 8, w: 11, h: 26, look: L({ suit: "#2a1a1e", suit2: "#140c10", head: "hood", weapon: "katana", accent: "#ff3a3a", eye: "#ff4a4a", skin: "#d8a890", blade: "#ffd8d8" }) },
};
const GENERAL: Look = L({ scale: 1.25, suit: "#3a2a5a", suit2: "#1a1228", head: "kabuto", body: "armor", trim: "#6a4a9a", weapon: "nodachi", metal: "#22222e", crest: "#ffd84a", accent: "#ffd84a", eye: "#ff5a3a", blade: "#f0e0ff" });
const LOOKOUT: Look = L({ suit: "#5a5048", suit2: "#2a2622", head: "jingasa", weapon: "lantern", accent: "#8a2a2a", trim: "#4a4440", body: "armor" });

// figures are baked once per stage, on first use
const figs = new Map<string, Fig | BeastFig>();
export function figFor(kind: FoeId, role: Role): Fig | BeastFig {
  const key = role === "general" ? "general" : role === "lookout" ? "lookout" : kind;
  let f = figs.get(key);
  if (!f) {
    const d = FOES[kind];
    if (role === "general") f = bake(GENERAL, NINJA);
    else if (role === "lookout") f = bake(LOOKOUT, soldier("lantern"));
    else if (d.beast) f = beastFigs[d.beast]();
    else f = bake(d.look!, kind === "ninja" || kind === "kunoichi" ? { ...soldier(d.look!.weapon), ...pickNinja() } : soldier(d.look!.weapon));
    figs.set(key, f);
  }
  return f;
}
const pickNinja = () => ({ slash1: NINJA.slash1, throw: NINJA.throw, jump: NINJA.jump, dash: NINJA.dash });
export function clearFigs() { figs.clear(); }

export type FoeState = "idle" | "patrol" | "chase" | "wind" | "atk" | "rec" | "hurt" | "dead" | "hang" | "flee";
export class Foe {
  x: number; y: number; vx = 0; vy = 0; face = -1; hp: number; maxHp: number;
  st: FoeState = "patrol"; t = 0; cd = 0.5 + Math.random(); flash = 0; seen = 0; alerted = false; home: number;
  anim = "idle"; at = 0; ground = false; deadT = 0; spin = 0; frozen = 0; burn = 0; aimA = 0; aiming = false; move = 0;
  active = true; parried = 0; struck = false; hitBy = 0; silent = true; fled = false; stage = 0;
  readonly def: FoeDef; readonly fig: Fig | BeastFig;
  constructor(public kind: FoeId, x: number, y: number, public elite: boolean, public role: Role, public sec: number, public id: number, public wave: number, public arena: number, d: number) {
    this.def = FOES[kind];
    this.x = x; this.y = y; this.home = x;
    const base = role === "general" ? 22 + d * 46 : role === "duel" ? 10 + d * 16 : this.def.hp * (1 + d * 0.9);
    this.hp = this.maxHp = Math.round(base * (elite && role !== "general" ? 2 : 1));
    this.fig = figFor(kind, role);
    if (kind === "spider" && y % 16 !== 0) this.st = "hang";
    if (role === "wave" || role === "duel" || role === "general") this.active = false;
    if (role === "lookout") this.st = "patrol";
  }
  get w() { return this.role === "general" ? 14 : this.def.w; }
  get h() { return this.role === "general" ? 32 : this.def.h; }
  get alive() { return this.st !== "dead"; }
  sheet(name: string) { const s = this.fig.sheets; return s[name] ?? s.idle ?? s.fly ?? s.walk ?? Object.values(s)[0]; }
}

/** what the foes need from the game */
export interface Host {
  hx: number; hy: number; hvis: number; d: number;
  floor(x: number, y: number): boolean;
  wall(x: number, y: number): boolean;
  shoot(kind: string, x: number, y: number, vx: number, vy: number, dmg: number): void;
  strike(f: { x: number; face: number }, x0: number, y0: number, x1: number, y1: number, dmg: number): void;
  wave(x: number, y: number, dir: number): void;
  alarm(f: Foe): void;
  sfx(name: string, x: number, y: number, gain?: number): void;
  smoke(x: number, y: number, n: number): void;
  fleeGeneral(f: Foe): void;
}

const G = 860;
export function updateFoe(f: Foe, dt: number, h: Host) {
  f.at += dt; f.flash = Math.max(0, f.flash - dt); f.cd -= dt;
  if (f.st === "dead") { f.deadT += dt; f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.spin += dt * 9 * Math.sign(f.vx || 1); return; }
  if (!f.active) return;
  if (f.frozen > 0) { f.frozen -= dt; gravity(f, dt, h); return; }
  const d = f.def, dx = h.hx - f.x, dy = h.hy - f.y, dist = Math.abs(dx), sp = d.speed * (f.elite ? 1.12 : 1) * (1 + h.d * 0.18);
  const sees = h.hvis > 0 && dist < d.sight * (f.role === "lookout" ? 0.75 : 1) && Math.abs(dy) < (d.fly ? 160 : 90) && (f.role === "lookout" ? Math.sign(dx) === f.face : Math.sign(dx) === f.face || dist < 50 || f.alerted);
  f.t += dt;
  if (f.st === "hurt") { if (f.t > 0.28) { f.st = "chase"; f.t = 0; } gravity(f, dt, h); return; }
  if (f.st === "hang") {
    f.anim = "idle";
    if (Math.abs(dx) < 34 && dy > 0) { f.st = "chase"; f.t = 0; f.vy = 0; h.sfx("spiderDrop", f.x, f.y); }
    return;
  }
  if (f.role === "lookout" && !f.alerted) {
    f.anim = "walk";
    f.vx = f.face * 18;
    if (Math.abs(f.x - f.home) > 40 || f.t > 3.5) { f.face = (f.x > f.home ? -1 : 1) as number; f.t = 0; }
    if (sees && h.hvis > 0.5) { f.seen += dt; if (f.seen > 0.42) { f.alerted = true; f.silent = false; h.alarm(f); f.st = "chase"; } } else f.seen = Math.max(0, f.seen - dt * 0.5);
    gravity(f, dt, h); return;
  }
  if (sees) f.alerted = true;
  if (f.role === "general" && !f.fled && f.stage < 2 && f.hp < f.maxHp * (f.stage === 0 ? 0.66 : 0.33) && f.arena && !f.fled) { f.fled = true; h.smoke(f.x, f.y - 12, 16); h.fleeGeneral(f); return; }

  switch (f.kind) {
    case "crow": case "wisp": return flyer(f, dt, h, dx, dy, dist, sp);
    default: break;
  }
  // ---------------------------------------------------------------- ground fighters
  switch (f.st) {
    case "idle": case "patrol": {
      f.anim = f.kind === "hound" ? "idle" : "walk";
      const pace = f.kind === "hound" ? 0 : sp * 0.5;
      f.vx = f.face * pace;
      if (pace && (Math.abs(f.x - f.home) > 60 || blocked(f, h))) f.face = -f.face;
      if (f.alerted) { f.st = "chase"; f.t = 0; h.sfx(f.kind === "hound" ? "growl" : "alert", f.x, f.y, 0.5); }
      break;
    }
    case "chase": {
      f.face = dx > 0 ? 1 : -1;
      f.anim = f.kind === "hound" ? "run" : dist > 90 && f.kind !== "brute" && f.kind !== "shield" ? "run" : "walk";
      const ranged = f.kind === "archer" || f.kind === "gunner" || f.kind === "monk";
      let want = sp;
      if (ranged) { want = dist < 90 ? -sp : dist > d.reach * 0.8 ? sp : 0; f.anim = want ? "walk" : "idle"; }
      else if (dist < d.reach * 0.8) want = 0;
      f.vx = f.face * want;
      if (blocked(f, h)) { f.vx = 0; if ((f.kind === "ninja" || f.kind === "kunoichi") && f.ground) { f.vy = -330; f.ground = false; } }
      if ((f.kind === "ninja" || f.kind === "kunoichi") && f.ground && dy < -50 && dist < 120 && f.cd < 0.5) { f.vy = -360; f.ground = false; }
      if (!f.alerted && f.t > 4) { f.st = "patrol"; f.t = 0; }
      if (f.cd <= 0 && Math.abs(dy) < (ranged ? 120 : 40) && dist < d.reach + (f.kind === "kunoichi" || f.kind === "ninja" ? 120 : 0)) { f.st = "wind"; f.t = 0; f.vx = 0; f.move = pickMove(f, dist); if (f.kind === "gunner") { f.aiming = true; h.sfx("cock", f.x, f.y, 0.6); } }
      break;
    }
    case "wind": {
      f.anim = "windup"; f.vx = 0;
      const wt = windTime(f, h.d);
      if (f.kind === "gunner") { if (f.t < wt * 0.7) f.aimA = Math.atan2(h.hy - 14 - (f.y - 18), h.hx - f.x); f.anim = "strike"; }
      if (f.kind === "archer") f.anim = "strike";
      if (f.t >= wt) { f.st = "atk"; f.t = 0; f.struck = false; attackStart(f, h, dx, dist); }
      break;
    }
    case "atk": {
      f.anim = f.kind === "hound" ? "strike" : f.move === 2 ? "throw" : "strike";
      if (!f.struck && f.t > 0.06) { f.struck = true; attackHit(f, h); }
      if (f.kind === "kunoichi" || f.kind === "ninja" || f.kind === "grunt" || f.kind === "hound") { if (f.t > 0.12 && f.kind !== "hound") f.vx *= 0.85; }
      const len = f.kind === "hound" ? 0.55 : f.kind === "brute" ? 0.35 : 0.3;
      if (f.t > len && (f.ground || f.kind !== "hound")) { f.st = "rec"; f.t = 0; f.aiming = false; f.vx = 0; }
      break;
    }
    case "rec": {
      f.anim = "idle"; f.vx = 0;
      if (f.t > recTime(f, h.d)) { f.st = "chase"; f.t = 0; f.cd = 0.4 + Math.random() * 0.8; if (f.kind === "ninja" && f.move === 0 && Math.random() < 0.5) { f.st = "wind"; f.move = 0; } }
      break;
    }
    default: break;
  }
  gravity(f, dt, h);
}

function pickMove(f: Foe, dist: number) {
  if (f.kind === "ninja") return dist > 90 ? (Math.random() < 0.5 ? 2 : 1) : Math.random() < 0.7 ? 0 : 1;
  if (f.kind === "kunoichi") return dist > 70 ? (Math.random() < 0.5 ? 2 : 1) : 0;
  return 0;
}
function windTime(f: Foe, d: number) {
  const k = 1 - d * 0.25;
  switch (f.kind) { case "gunner": return 1.05 * k; case "archer": return 0.75 * k; case "brute": return 0.8 * k; case "monk": return 0.55; case "hound": return 0.3; case "kunoichi": case "ninja": return (f.move === 1 ? 0.3 : 0.26) * k; case "shield": return 0.5 * k; default: return 0.45 * k; }
}
function recTime(f: Foe, d: number) {
  const k = 1 - d * 0.3;
  switch (f.kind) { case "gunner": return 1.8 * k; case "archer": return 1.3 * k; case "brute": return 1.1 * k; case "monk": return 1.8 * k; case "ninja": return 0.45 * k; case "kunoichi": return 0.6 * k; default: return 0.65 * k; }
}
function attackStart(f: Foe, h: Host, dx: number, dist: number) {
  const k = f.kind;
  if (k === "grunt") { f.vx = f.face * 170; h.sfx("thrust", f.x, f.y); }
  else if (k === "kunoichi" || k === "ninja") {
    if (f.move === 1) { f.vx = f.face * 320; h.sfx("dashFoe", f.x, f.y); }
    else if (f.move === 0) { f.vx = f.face * 120; h.sfx("foeSlash", f.x, f.y); }
  } else if (k === "hound") { f.vy = -230; f.vx = f.face * Math.min(260, dist * 2.4 + 60); f.ground = false; h.sfx("bark", f.x, f.y); }
  else if (k === "shield") { f.vx = f.face * 60; h.sfx("foeSlash", f.x, f.y); }
  void dx;
}
function attackHit(f: Foe, h: Host) {
  const k = f.kind, x = f.x, y = f.y, fc = f.face;
  switch (k) {
    case "grunt": h.strike(f, x + fc * 6, y - 22, x + fc * 40, y - 10, 1); break;
    case "shield": h.strike(f, x + fc * 4, y - 26, x + fc * 34, y - 4, 1); break;
    case "spider": h.strike(f, x + fc * 2, y - 12, x + fc * 22, y, 1); h.sfx("bite", x, y); break;
    case "hound": h.strike(f, x - 10, y - 14, x + fc * 20, y, 1); break;
    case "brute": h.strike(f, x + fc * 8, y - 40, x + fc * 56, y, 2); h.wave(x + fc * 40, y, fc); h.wave(x + fc * 30, y, -fc); h.sfx("slam", x, y); break;
    case "archer": { const tx = h.hx - x, ty = h.hy - 14 - (y - 20), t = Math.max(0.35, Math.abs(tx) / 240); h.shoot("arrow", x + fc * 10, y - 20, tx / t, ty / t - 0.5 * 300 * t, 1); h.sfx("bow", x, y); break; }
    case "gunner": h.shoot("bullet", x + Math.cos(f.aimA) * 16, y - 18 + Math.sin(f.aimA) * 16, Math.cos(f.aimA) * 430, Math.sin(f.aimA) * 430, 1); h.sfx("gun", x, y); break;
    case "monk": { const tx = h.hx - x, t = 0.85; h.shoot("bomb", x + fc * 6, y - 26, tx / t, -330, 2); h.sfx("throwFoe", x, y); break; }
    case "kunoichi": case "ninja":
      if (f.move === 2) { const a = Math.atan2(h.hy - 14 - (y - 18), h.hx - x); for (let i = -1; i <= (k === "ninja" ? 1 : 0); i++) h.shoot(k === "ninja" ? "star" : "kunai", x + fc * 8, y - 18, Math.cos(a + i * 0.16) * 300, Math.sin(a + i * 0.16) * 300, 1); h.sfx("throwFoe", x, y); }
      else h.strike(f, x + fc * 2, y - 24, x + fc * (f.move === 1 ? 30 : 34), y - 4, 1);
      break;
    default: break;
  }
}

function flyer(f: Foe, dt: number, h: Host, dx: number, dy: number, dist: number, sp: number) {
  f.anim = "fly";
  const hoverY = Math.min(f.y, h.hy - 70);
  switch (f.st) {
    case "idle": case "patrol": case "chase": {
      if (f.kind === "crow") {
        const tx = f.alerted ? h.hx - Math.sign(dx || 1) * 60 : f.home + Math.sin(f.t * 0.8) * 40;
        f.vx += clamp(tx - f.x, -1, 1) * 300 * dt; f.vx *= 0.96;
        f.vy += clamp(hoverY - f.y, -1, 1) * 200 * dt + Math.sin(f.t * 5) * 20 * dt; f.vy *= 0.94;
        f.face = f.vx > 0 ? 1 : -1;
        if (f.alerted && f.cd <= 0 && dist < 180) { f.st = "wind"; f.t = 0; h.sfx("caw", f.x, f.y); }
      } else {
        const tx = h.hx - Math.sign(dx || 1) * 110, ty = h.hy - 60 + Math.sin(f.t * 1.7) * 14;
        if (f.alerted) { f.vx += clamp(tx - f.x, -1, 1) * 60 * dt; f.vy += clamp(ty - f.y, -1, 1) * 60 * dt; }
        f.vx *= 0.97; f.vy *= 0.97; f.y += Math.sin(f.t * 2.4) * 8 * dt;
        f.face = dx > 0 ? 1 : -1;
        if (f.alerted && f.cd <= 0 && dist < 200) { f.st = "wind"; f.t = 0; }
      }
      break;
    }
    case "wind": {
      f.vx *= 0.9; f.vy *= 0.9;
      if (f.kind === "crow") { f.vy -= 60 * dt; if (f.t > 0.45) { const a = Math.atan2(h.hy - 12 - f.y, h.hx - f.x); f.vx = Math.cos(a) * 230; f.vy = Math.sin(a) * 230; f.st = "atk"; f.t = 0; f.face = f.vx > 0 ? 1 : -1; } }
      else { f.anim = "strike"; if (f.t > 0.6) { const a = Math.atan2(h.hy - 14 - f.y, h.hx - f.x); h.shoot("fireball", f.x + Math.cos(a) * 8, f.y + Math.sin(a) * 8, Math.cos(a) * 125, Math.sin(a) * 125, 1); h.sfx("fireball", f.x, f.y); f.st = "rec"; f.t = 0; } }
      break;
    }
    case "atk": {
      f.anim = "dive";
      h.strike(f, f.x - 8, f.y - 6, f.x + 8, f.y + 6, 1);
      if (f.t > 0.85 || h.floor(f.x, f.y + 8)) { f.st = "rec"; f.t = 0; }
      break;
    }
    case "rec": {
      f.vx *= 0.95; f.vy += (hoverY - 20 - f.y) * 2 * dt; f.vy *= 0.95;
      if (f.t > 1.2) { f.st = "chase"; f.t = 0; f.cd = 0.8 + Math.random() * 1.2; }
      break;
    }
    default: break;
  }
  void dy; void sp;
  f.x += f.vx * dt; f.y += f.vy * dt;
  if (h.wall(f.x, f.y)) { f.x -= f.vx * dt; f.vx = -f.vx * 0.5; }
}

function blocked(f: Foe, h: Host) {
  const ahead = f.x + f.face * (f.w / 2 + 3);
  if (h.wall(ahead, f.y - 6)) return true;
  if (f.ground && !h.floor(ahead + f.face * 4, f.y + 4) && f.kind !== "ninja" && f.kind !== "kunoichi") return true;
  return false;
}
function gravity(f: Foe, dt: number, h: Host) {
  f.vy = Math.min(520, f.vy + G * dt);
  const nx = f.x + f.vx * dt;
  if (!h.wall(nx + Math.sign(f.vx) * f.w / 2, f.y - 6) && !h.wall(nx + Math.sign(f.vx) * f.w / 2, f.y - f.h + 4)) f.x = nx; else f.vx = 0;
  const ny = f.y + f.vy * dt;
  f.ground = false;
  if (f.vy >= 0 && h.floor(f.x, ny)) { f.y = Math.floor(ny / 16) * 16; f.vy = 0; f.ground = true; }
  else f.y = ny;
}
