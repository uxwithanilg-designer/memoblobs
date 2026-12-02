// Moonblade Ninja — the twelve bosses. Each is a fighter in its own arena with its own set of moves, every move shown
// before it lands (a glow and a wind-up, red markers on the ground or a thin aim line): dash cuts across the arena,
// leaps that slam into shockwaves, fans of shuriken / feathers / foxfire / ice / rockets / crescent waves, rain from the
// sky onto marked spots, ground spikes that chase you, sweeping beams, summoned minions, vanishing strikes from behind,
// flying swoops, a serpent's lunge from the water and gales that push you back. Below two-thirds and one-third health
// they speed up and add moves; the last blow slows time.
import { bake, NINJA, type Fig, type Look } from "./rig";
import { beastFigs, type BeastFig } from "./beasts";
import { BOSS_NAME } from "./stages";
import type { BossId, FoeId } from "./worlds";
import type { Host } from "./foes";
import { clamp } from "./util";

type Move = "dash" | "leap" | "fan" | "rain" | "spikes" | "beam" | "summon" | "teleport" | "swoop" | "bite" | "combo" | "gust";
interface BossDef { hp: number; look?: Look; beast?: "queen" | "serpent"; beastCol?: string; fly?: boolean; moves: Move[]; late: Move[]; proj: string; rain: string; minion: FoeId; w: number; h: number; tails?: string; dmg: number }
const K = (o: Partial<Look> & Pick<Look, "suit" | "suit2" | "head" | "weapon" | "scale">): Look => ({ skin: "#e8bc94", accent: "#8a2a2a", trim: "#3a3a44", eye: "#ff4a4a", body: "slim", ...o });
const DEFS: Record<BossId, BossDef> = {
  rival: { hp: 60, look: K({ scale: 1.35, suit: "#1a1418", suit2: "#0a080c", head: "hood", weapon: "katana", accent: "#ff2a4a", eye: "#ff3a5a", blade: "#ffd0dc" }), moves: ["combo", "dash", "fan", "teleport"], late: ["summon"], proj: "star", rain: "star", minion: "ninja", w: 16, h: 36, dmg: 1 },
  tengu: { hp: 80, look: K({ scale: 2.0, suit: "#3a4a8a", suit2: "#1a2244", head: "tengu", skin: "#d83a2a", hair: "#f2f2f2", weapon: "staff", wings: "#1a1a2a", accent: "#ffd84a", eye: "#ffe04a" }), fly: true, moves: ["swoop", "fan", "gust"], late: ["rain", "summon"], proj: "feather", rain: "feather", minion: "crow", w: 24, h: 54, dmg: 1 },
  oni: { hp: 110, look: K({ scale: 2.4, skin: "#b82a2a", suit: "#b82a2a", suit2: "#6a1a14", head: "oni", body: "bulky", weapon: "club", hair: "#1a1010", accent: "#e8c04a", eye: "#ffe04a", metal: "#2a2a34" }), moves: ["leap", "dash", "combo"], late: ["rain", "summon"], proj: "rock", rain: "rock", minion: "grunt", w: 36, h: 70, dmg: 2 },
  serpent: { hp: 80, beast: "serpent", beastCol: "#2a8a6a", moves: ["bite", "beam", "spikes"], late: ["rain"], proj: "water", rain: "water", minion: "spider", w: 40, h: 40, dmg: 1 },
  frost: { hp: 100, look: K({ scale: 2.1, suit: "#8ab0e0", suit2: "#3a5a8a", head: "kabuto", body: "armor", trim: "#c8e0ff", weapon: "nodachi", metal: "#5a7aa8", crest: "#e8f8ff", accent: "#5ab8ff", eye: "#5af0ff", blade: "#e8f8ff" }), moves: ["combo", "spikes", "fan", "dash"], late: ["rain"], proj: "ice", rain: "ice", minion: "hound", w: 30, h: 62, dmg: 1 },
  mech: { hp: 120, look: K({ scale: 2.4, suit: "#8a7a5a", suit2: "#4a3a2a", head: "helm", body: "armor", trim: "#c8a040", weapon: "club", metal: "#6a6a7a", crest: "#ff5a3a", eye: "#ff3a3a", accent: "#ffd04a" }), moves: ["beam", "fan", "leap"], late: ["summon", "rain"], proj: "rocket", rain: "rocket", minion: "gunner", w: 36, h: 70, dmg: 2 },
  kitsune: { hp: 100, look: K({ scale: 1.9, suit: "#f2e8f0", suit2: "#c83a5a", head: "fox", body: "robe", weapon: "none", hair: "#ffb04a", accent: "#ff5a3a", eye: "#ffd04a" }), tails: "#ffb04a", moves: ["teleport", "fan", "spikes"], late: ["summon", "rain"], proj: "foxfire", rain: "foxfire", minion: "wisp", w: 22, h: 52, dmg: 1 },
  queen: { hp: 110, beast: "queen", beastCol: "#7a3ac8", moves: ["leap", "fan", "dash"], late: ["summon"], proj: "web", rain: "web", minion: "spider", w: 60, h: 40, dmg: 1 },
  storm: { hp: 95, beast: "serpent", beastCol: "#2a5aa8", moves: ["bite", "beam", "rain"], late: ["spikes"], proj: "spark", rain: "bolt", minion: "crow", w: 40, h: 40, dmg: 1 },
  crowking: { hp: 110, look: K({ scale: 2.1, suit: "#1a1a2e", suit2: "#0a0a14", head: "tengu", skin: "#2a2a3a", hair: "#5a4aa8", weapon: "naginata", wings: "#0e0e1a", accent: "#c84aff", eye: "#ff4ae8", blade: "#e8d8ff" }), fly: true, moves: ["swoop", "fan", "summon"], late: ["gust", "rain"], proj: "feather", rain: "feather", minion: "crow", w: 24, h: 56, dmg: 1 },
  shogun: { hp: 140, look: K({ scale: 2.2, suit: "#2a2a34", suit2: "#121218", head: "kabuto", body: "armor", trim: "#5a1a1a", weapon: "nodachi", metal: "#1a1a22", crest: "#ffd04a", accent: "#ffd04a", eye: "#ff3a1a", blade: "#ffe8d0" }), moves: ["combo", "dash", "fan"], late: ["spikes", "summon"], proj: "crescent", rain: "orb", minion: "ninja", w: 30, h: 64, dmg: 2 },
  eclipse: { hp: 170, look: K({ scale: 2.5, suit: "#1a0e2a", suit2: "#08040e", head: "kabuto", body: "armor", trim: "#5a2a8a", weapon: "nodachi", metal: "#0e0a18", crest: "#c84aff", accent: "#c84aff", eye: "#ff4ae8", blade: "#e8c8ff" }), moves: ["combo", "dash", "fan", "teleport"], late: ["rain", "spikes", "summon"], proj: "crescent", rain: "orb", minion: "ninja", w: 34, h: 72, dmg: 2 },
};

export interface Mark { x: number; y: number; w: number; h: number; t: number }
export interface BossHost extends Host { summon(kind: FoeId, x: number, y: number): void; push(vx: number): void; shake(k: number): void }

export class Boss {
  readonly def: BossDef; readonly name: string; readonly title: string; readonly fig: Fig | BeastFig;
  x: number; y: number; vx = 0; vy = 0; face = -1; hp: number; maxHp: number; phase = 0;
  st: string = "intro"; move: Move = "dash"; t = 0; cd = 1.2; flash = 0; glow = 0; anim = "idle"; at = 0; ground = true; dead = false; deadT = 0;
  marks: Mark[] = []; beamA = 0; beamOn = 0; beamWarn = 0; hidden = false; count = 0; tx = 0;
  segs: { x: number; y: number }[] = []; hole = 0; under = true; tails: { x: number; y: number }[][] = [];
  constructor(public id: BossId, public x0: number, public x1: number, public floor: number, d: number) {
    this.def = DEFS[id];
    [this.name, this.title] = BOSS_NAME[id];
    this.hp = this.maxHp = Math.round(this.def.hp * (1 + d * 1.6));
    this.x = x1 - 70; this.y = this.def.fly ? floor - 80 : floor;
    this.fig = this.def.beast ? beastFigs[this.def.beast](this.def.beastCol) : bake(this.def.look!, NINJA);
    if (this.serpent) { this.hole = x1 - 110; this.x = this.hole; this.y = floor + 60; for (let i = 0; i < 10; i++) this.segs.push({ x: this.hole, y: floor + 60 + i * 10 }); }
    if (this.def.tails) for (let k = 0; k < 9; k++) { const c: { x: number; y: number }[] = []; for (let i = 0; i < 7; i++) c.push({ x: this.x, y: this.y - 20 }); this.tails.push(c); }
  }
  get serpent() { return this.def.beast === "serpent"; }
  get w() { return this.def.w; }
  get h() { return this.def.h; }
  get hitX() { return this.x; }
  get hitY() { return this.serpent ? this.y - 10 : this.y - this.h / 2; }
  /** can the ninja's blade reach it right now */
  get open() { return !this.dead && !this.hidden && this.st !== "intro" && !(this.serpent && this.under); }
  sheet(name: string) { const s = this.fig.sheets; return s[name] ?? s.idle ?? s.walk ?? s.head; }
  hurt(n: number) {
    if (!this.open) return false;
    this.hp = Math.max(0, this.hp - n); this.flash = 0.07;
    const ph = this.hp < this.maxHp * 0.33 ? 2 : this.hp < this.maxHp * 0.66 ? 1 : 0;
    if (ph > this.phase) { this.phase = ph; this.glow = 1.2; this.cd = Math.min(this.cd, 0.3); }
    if (this.hp <= 0) { this.dead = true; this.st = "dead"; this.t = 0; this.vy = -200; this.marks.length = 0; this.beamOn = 0; this.beamWarn = 0; this.hidden = false; }
    return true;
  }
  private pick() {
    const pool = this.phase > 0 ? [...this.def.moves, ...this.def.late] : this.def.moves;
    let m = pool[Math.floor(Math.random() * pool.length)];
    if (m === this.move && pool.length > 1) m = pool[(pool.indexOf(m) + 1) % pool.length];
    return m;
  }
  update(dt: number, h: BossHost) {
    this.at += dt; this.flash = Math.max(0, this.flash - dt); this.glow = Math.max(0, this.glow - dt);
    for (const m of this.marks) m.t -= dt;
    if (this.marks.length && this.marks[0].t < -0.4) this.marks = this.marks.filter((m) => m.t > -0.4);
    if (this.dead) { this.deadT += dt; if (!this.serpent && !this.def.fly) { this.vy += 600 * dt; this.y = Math.min(this.floor, this.y + this.vy * dt); } else this.y += 30 * dt; this.anim = "hurt"; return; }
    const spd = 1 + this.phase * 0.18;
    this.t += dt * spd;
    const dx = h.hx - this.x;
    if (this.st === "intro") { this.anim = this.serpent ? "head" : "idle"; return; }
    if (this.serpent) return this.updateSerpent(dt * spd, h, dx);
    if (this.def.tails) this.updateTails(dt);
    switch (this.st) {
      case "idle": {
        this.anim = this.def.fly ? "jump" : this.def.beast ? "walk" : "run";
        this.face = dx > 0 ? 1 : -1;
        const want = Math.abs(dx) > 90 ? this.face * (this.def.beast ? 60 : 90) : 0;
        this.vx = want;
        if (!want) this.anim = this.def.beast ? "idle" : "idle";
        if (this.def.fly) { this.vy += (this.floor - 90 + Math.sin(this.at * 1.6) * 16 - this.y) * 3 * dt; this.vy *= 0.92; }
        this.cd -= dt * spd;
        if (this.cd <= 0) { this.move = this.pick(); this.st = this.move; this.t = 0; this.count = 0; this.glow = 0.6; }
        break;
      }
      case "dash": {
        if (this.t < 0.55) { this.anim = this.def.beast ? "idle" : "skill"; this.vx = 0; this.face = dx > 0 ? 1 : -1; }
        else { if (this.count === 0) { this.count = 1; h.sfx("bossDash", this.x, this.y); } this.anim = this.def.beast ? "walk" : "dash"; this.vx = this.face * (360 + this.phase * 50); h.strike(this, this.x - this.w / 2, this.y - this.h, this.x + this.w / 2 + this.face * 16, this.y, this.def.dmg); }
        if (this.t > 1.3 || (this.t > 0.6 && (this.x < this.x0 + 40 || this.x > this.x1 - 40))) this.end(0.7);
        break;
      }
      case "leap": {
        if (this.count === 0) { this.anim = "skill"; this.vx = 0; if (this.t > 0.4) { this.count = 1; this.tx = clamp(h.hx, this.x0 + 40, this.x1 - 40); this.vy = -560; this.vx = (this.tx - this.x) / 0.95; this.ground = false; h.sfx("bossLeap", this.x, this.y); this.marks.push({ x: this.tx - 30, y: this.floor - 4, w: 60, h: 4, t: 0.9 }); } }
        else { this.anim = this.vy < 0 ? "jump" : "fall"; if (this.ground && this.count === 1) { this.count = 2; h.shake(0.9); h.wave(this.x + 20, this.floor, 1); h.wave(this.x - 20, this.floor, -1); h.strike(this, this.x - 40, this.floor - 30, this.x + 40, this.floor, this.def.dmg); h.sfx("slam", this.x, this.y); this.t = 0; } if (this.count === 2) { this.anim = "slash1"; this.vx = 0; if (this.t > 0.6) this.end(0.8); } }
        break;
      }
      case "combo": {
        this.face = dx > 0 ? 1 : -1;
        const step = Math.floor(this.t / 0.42);
        this.anim = step % 3 === 0 ? "slash1" : step % 3 === 1 ? "slash2" : "slash3";
        this.vx = this.face * (this.t % 0.42 < 0.15 ? 140 : 0);
        if (this.count <= step && this.t % 0.42 > 0.16) { this.count = step + 1; h.sfx("bossSlash", this.x, this.y); h.strike(this, this.x, this.y - this.h, this.x + this.face * (this.w + 34), this.y, this.def.dmg); }
        if (step >= 2 + this.phase) this.end(0.8);
        break;
      }
      case "fan": {
        this.anim = this.t < 0.5 ? "skill" : "throw"; this.vx = 0; this.face = dx > 0 ? 1 : -1;
        const volleys = 1 + this.phase;
        if (this.t > 0.5 && this.count < volleys && this.t > 0.5 + this.count * 0.55) {
          this.count++;
          const n = this.def.proj === "rocket" ? 3 : this.def.proj === "crescent" ? 3 : this.def.proj === "foxfire" ? 10 : 5 + this.phase;
          const a0 = Math.atan2(h.hy - 14 - (this.y - this.h * 0.6), h.hx - this.x);
          for (let i = 0; i < n; i++) {
            const a = this.def.proj === "foxfire" ? (i / n) * Math.PI * 2 + this.at : a0 + (i - (n - 1) / 2) * (this.def.proj === "crescent" ? 0.28 : 0.17);
            const sp = this.def.proj === "rocket" ? 150 : this.def.proj === "foxfire" ? 120 : this.def.proj === "web" ? 200 : 260;
            h.shoot(this.def.proj, this.x + Math.cos(a) * 14, this.y - this.h * 0.6 + Math.sin(a) * 14, Math.cos(a) * sp, Math.sin(a) * sp, 1);
          }
          h.sfx("bossFan", this.x, this.y);
        }
        if (this.t > 0.6 + volleys * 0.55) this.end(0.9);
        break;
      }
      case "rain": {
        this.anim = "win"; this.vx = 0;
        if (this.count === 0) { this.count = 1; h.sfx("bossCall", this.x, this.y); const n = 5 + this.phase * 2; for (let i = 0; i < n; i++) { const mx = i === 0 ? h.hx : this.x0 + 30 + Math.random() * (this.x1 - this.x0 - 60); this.marks.push({ x: mx - 10, y: this.floor - 3, w: 20, h: 3, t: 0.9 + i * 0.12 }); } }
        for (const m of this.marks) if (m.t <= 0 && m.t > -dt * 2 && m.h === 3) { m.h = 4; h.shoot(this.def.rain, m.x + 10, this.floor - 250, 0, 520, 1); }
        if (this.t > 2.2) this.end(0.8);
        break;
      }
      case "spikes": {
        this.anim = "skill"; this.vx = 0;
        const n = 3 + this.phase;
        if (this.count < n && this.t > this.count * 0.5) { this.count++; this.marks.push({ x: h.hx - 14, y: this.floor - 3, w: 28, h: 3, t: 0.65 }); }
        for (const m of this.marks) if (m.t <= 0 && m.t > -0.25) { if (m.h === 3) { m.h = 5; h.sfx("spikeUp", m.x, this.floor); } h.strike(this, m.x, this.floor - 40, m.x + m.w, this.floor, 1); }
        if (this.t > n * 0.5 + 1.1) this.end(0.7);
        break;
      }
      case "beam": {
        this.anim = "skill"; this.vx = 0; this.face = dx > 0 ? 1 : -1;
        if (this.t < 0.85) { this.beamWarn = 1; this.beamA = Math.atan2(h.hy - 12 - (this.y - this.h * 0.8), h.hx - this.x); if (this.count === 0) { this.count = 1; h.sfx("charge", this.x, this.y); } }
        else if (this.t < 1.6) { this.beamWarn = 0; if (this.count === 1) { this.count = 2; h.sfx("beam", this.x, this.y); } this.beamOn = 1; this.beamA += (h.hy - 12 > this.y - this.h * 0.8 ? 1 : -1) * 0.25 * dt; this.beamHit(h); }
        else { this.beamOn = 0; this.end(0.8); }
        break;
      }
      case "summon": {
        this.anim = "win"; this.vx = 0;
        if (this.count === 0 && this.t > 0.4) { this.count = 1; h.sfx("bossCall", this.x, this.y); const n = 2 + (this.phase > 1 ? 1 : 0); for (let i = 0; i < n; i++) { const sx = clamp(this.x + (i % 2 ? 90 : -90) + Math.random() * 30, this.x0 + 30, this.x1 - 30); h.smoke(sx, this.floor - 14, 10); h.summon(this.def.minion, sx, this.def.minion === "crow" || this.def.minion === "wisp" ? this.floor - 90 : this.floor); } }
        if (this.t > 1.2) this.end(1.1);
        break;
      }
      case "teleport": {
        if (this.count === 0) { this.count = 1; h.smoke(this.x, this.y - this.h / 2, 18); this.hidden = true; h.sfx("vanish", this.x, this.y); }
        if (this.count === 1 && this.t > 0.55) { this.count = 2; const side = h.hx > (this.x0 + this.x1) / 2 ? -1 : 1; this.x = clamp(h.hx + side * 36, this.x0 + 30, this.x1 - 30); this.face = -side; this.hidden = false; h.smoke(this.x, this.y - this.h / 2, 12); this.glow = 0.4; }
        if (this.count === 2) { this.anim = "slash3"; if (this.t > 0.85 && this.t < 0.95) h.strike(this, this.x, this.y - this.h, this.x + this.face * (this.w + 30), this.y, this.def.dmg); }
        if (this.t > 1.3) this.end(0.8);
        break;
      }
      case "swoop": {
        this.anim = this.t < 0.6 ? "jump" : "dash";
        if (this.t < 0.6) { this.vy += (this.floor - 170 - this.y) * 4 * dt; this.vy *= 0.9; this.vx *= 0.9; this.face = dx > 0 ? 1 : -1; }
        else { if (this.count === 0) { this.count = 1; this.tx = h.hx; const a = Math.atan2(h.hy - 20 - this.y, h.hx - this.x); this.vx = Math.cos(a) * 340; this.vy = Math.sin(a) * 340; h.sfx("bossDash", this.x, this.y); } h.strike(this, this.x - this.w / 2, this.y - this.h, this.x + this.w / 2, this.y, this.def.dmg); this.vy -= 260 * dt; }
        if (this.t > 1.6) { this.end(0.9); }
        break;
      }
      case "gust": {
        this.anim = "skill"; this.vx = 0;
        if (this.t > 0.4 && this.t < 2.0) { h.push(-Math.sign(dx || 1) * -1 * 0 + Math.sign(dx) * 150); if (this.count === 0) { this.count = 1; h.sfx("gust", this.x, this.y); } if (Math.random() < dt * 6) h.shoot(this.def.proj, this.x, this.y - this.h * 0.6, Math.sign(dx) * 240, (Math.random() - 0.5) * 120, 1); }
        if (this.t > 2.1) this.end(0.8);
        break;
      }
      default: this.end(0.5);
    }
    // move
    this.x += this.vx * dt; this.x = clamp(this.x, this.x0 + 24, this.x1 - 24);
    if (this.def.fly) { this.y += this.vy * dt; this.y = clamp(this.y, this.floor - 200, this.floor - 20); }
    else { this.vy += 900 * dt; this.y += this.vy * dt; if (this.y >= this.floor) { this.y = this.floor; this.vy = 0; this.ground = true; } else this.ground = false; }
  }
  private end(cd: number) { this.st = "idle"; this.t = 0; this.cd = cd * (1 - this.phase * 0.2); this.vx = 0; }
  private beamHit(h: BossHost) {
    const ox = this.x, oy = this.y - this.h * 0.8, ax = Math.cos(this.beamA), ay = Math.sin(this.beamA);
    const px = h.hx - ox, py = h.hy - 12 - oy, along = px * ax + py * ay, off = Math.abs(px * ay - py * ax);
    if (along > 0 && off < 9) h.strike(this, h.hx - 2, h.hy - 20, h.hx + 2, h.hy, 1);
  }
  // ---------------------------------------------------------------- the serpent rises from its pool at either end of the arena
  private updateSerpent(dt: number, h: BossHost, dx: number) {
    const base = this.floor + 70;
    const head = this.segs[0];
    switch (this.st) {
      case "idle": {
        this.under = true; this.anim = "head";
        this.y += (base - this.y) * 3 * dt;
        this.cd -= dt;
        if (this.cd <= 0) { this.hole = clamp(h.hx + (Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 50), this.x0 + 60, this.x1 - 60); this.x = this.hole; this.move = this.pick(); this.st = this.move === "dash" || this.move === "combo" ? "bite" : this.move; this.t = 0; this.count = 0; this.marks.push({ x: this.hole - 24, y: this.floor - 3, w: 48, h: 3, t: 0.7 }); h.sfx("bubble", this.x, this.floor); }
        break;
      }
      case "bite": {
        this.face = dx > 0 ? 1 : -1;
        if (this.t < 0.7) { this.under = true; this.y = base; }
        else if (this.t < 1.3) { this.under = false; this.anim = "head"; this.y += (this.floor - 70 - this.y) * 6 * dt; if (this.count === 0) { this.count = 1; h.sfx("roar", this.x, this.y); } }
        else if (this.t < 2.0) { this.anim = "bite"; this.x += this.face * 340 * dt; this.y += (h.hy - 20 - this.y) * 2 * dt; h.strike(this, this.x - 18, this.y - 20, this.x + 18, this.y + 4, 1); }
        else if (this.t < 2.8) { this.anim = "head"; this.x += (this.hole - this.x) * 3 * dt; }
        else { this.st = "idle"; this.cd = 0.8 - this.phase * 0.15; this.t = 0; }
        break;
      }
      case "beam": case "spikes": case "rain": case "fan": case "summon": {
        if (this.t < 0.7) { this.under = true; }
        else if (this.t < 1.2) { this.under = false; this.anim = "head"; this.y += (this.floor - 110 - this.y) * 6 * dt; this.face = dx > 0 ? 1 : -1; }
        else if (this.st === "beam") {
          if (this.t < 2.0) { this.beamWarn = 1; this.beamA = Math.atan2(h.hy - 12 - (this.y - 10), h.hx - this.x); }
          else if (this.t < 2.9) { if (this.count === 0) { this.count = 1; h.sfx("beam", this.x, this.y); } this.beamWarn = 0; this.beamOn = 1; this.anim = "bite"; this.beamA += 0.35 * dt * (this.face > 0 ? 1 : -1) * (h.hy - 12 > this.y ? 1 : -1); this.beamHitS(h); }
          else { this.beamOn = 0; this.st = "idle"; this.t = 0; this.cd = 0.7; }
        } else if (this.st === "spikes") {
          const n = 3 + this.phase;
          if (this.count < n && this.t > 1.2 + this.count * 0.5) { this.count++; this.marks.push({ x: h.hx - 14, y: this.floor - 3, w: 28, h: 3, t: 0.6 }); }
          for (const m of this.marks) if (m.t <= 0 && m.t > -0.25 && m.w === 28) { if (m.h === 3) { m.h = 5; h.sfx("splashUp", m.x, this.floor); } h.strike(this, m.x, this.floor - 44, m.x + m.w, this.floor, 1); }
          if (this.t > 1.2 + n * 0.5 + 1) { this.st = "idle"; this.t = 0; this.cd = 0.6; }
        } else {
          if (this.count === 0) { this.count = 1; this.anim = "bite"; h.sfx("roar", this.x, this.y); const n = 6 + this.phase * 2; for (let i = 0; i < n; i++) this.marks.push({ x: this.x0 + 30 + Math.random() * (this.x1 - this.x0 - 60), y: this.floor - 3, w: 20, h: 3, t: 0.8 + i * 0.12 }); }
          for (const m of this.marks) if (m.t <= 0 && m.t > -dt * 2 && m.h === 3 && m.w === 20) { m.h = 4; h.shoot(this.def.rain, m.x + 10, this.floor - 250, 0, 520, 1); }
          if (this.t > 3) { this.st = "idle"; this.t = 0; this.cd = 0.6; }
        }
        break;
      }
      default: this.st = "idle";
    }
    // the body follows the head down into the pool
    head.x = this.x; head.y = this.y;
    for (let i = 1; i < this.segs.length; i++) {
      const p = this.segs[i - 1], s = this.segs[i], tx = i > 6 ? this.hole : s.x, ty = i > 6 ? base + 20 : s.y;
      s.x += (tx - s.x) * 0.15; s.y += (ty - s.y) * 0.15;
      const ddx = s.x - p.x, ddy = s.y - p.y, d = Math.hypot(ddx, ddy) || 1, L = 13;
      s.x = p.x + (ddx / d) * L; s.y = p.y + (ddy / d) * L;
    }
  }
  private beamHitS(h: BossHost) {
    const ox = this.x, oy = this.y - 10, ax = Math.cos(this.beamA), ay = Math.sin(this.beamA);
    const px = h.hx - ox, py = h.hy - 12 - oy, along = px * ax + py * ay, off = Math.abs(px * ay - py * ax);
    if (along > 0 && off < 10) h.strike(this, h.hx - 2, h.hy - 20, h.hx + 2, h.hy, 1);
  }
  private updateTails(dt: number) {
    const bx = this.x - this.face * 8, by = this.y - this.h * 0.35;
    this.tails.forEach((c, k) => {
      const a = Math.PI + (k - 4) * 0.22 * -this.face + Math.sin(this.at * 2 + k) * 0.25;
      c[0].x = bx; c[0].y = by;
      for (let i = 1; i < c.length; i++) { const tx = c[i - 1].x + Math.cos(a) * 7 * -this.face * -1, ty = c[i - 1].y + Math.sin(a) * 7 - 2; c[i].x += (tx - c[i].x) * Math.min(1, dt * 12); c[i].y += (ty - c[i].y) * Math.min(1, dt * 12); }
    });
  }
}
