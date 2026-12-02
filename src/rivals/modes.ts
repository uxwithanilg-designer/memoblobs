// Blockshot Rivals — the rules of every round. Free-for-All, Blades Only and Sniper Showdown race everyone to a kill
// count (if a rival gets there first, the round is a rematch); Gun Game climbs a ladder of guns, one kill each, ending on
// a blade; Team Deathmatch races two squads; King of the Hill counts seconds on a hill that moves every 50 s; Domination
// scores a point a second per flag held at A, B and C (capture by standing in the circle, faster with more of you);
// Capture the Flag runs the enemy flag back to your own (a dropped flag goes home after a while, or when its team
// touches it); Bomb Strike and Elimination are short rounds with no respawns (plant at site A or B and hold it for the
// timer, or defuse theirs; or wipe their squad); Bounty Hunt marks one tough rival at a time; VIP Escort walks your VIP
// from your base to the exit at theirs; and the Champion Duel brings the crew's champion. Every round tells the bots
// where to go for it, and keeps its own little models on the field: flags and their bases, zone rings with light
// beams, the bomb and its sites, the hill, the exit.
import * as THREE from "three";
import { bombModel, flagBaseModel, flagModel, siteModel, type Model } from "./objs";
import { SPOTS, type ArenaField } from "./arena";
import type { Bot, Bots, Body } from "./bots";
import type { Fx } from "./fx";
import type { Round, StagePlan } from "./stages";
import { GUN_LADDER } from "./gear";
import { sfx, sfxAt, type RivalsSfx } from "./sound";
import { clamp } from "./util";

export const BLUE = "#2E8CF0", RED = "#E8434A", GOLD = "#FFD23F";
export interface Me extends Body { kills: number; level: number; ggK: number; flag: number; hp: number; maxHp: number; deaths: number; heads: number; streak: number }
export interface Zone { x: number; z: number; r: number; owner: number; p: number; name: string }
export interface Flag { team: number; hx: number; hz: number; x: number; z: number; y: number; state: "home" | "carried" | "dropped"; carrier: Body | null; dropT: number }
export type MatchEvent =
  | { k: "toast"; text: string; color: string } | { k: "banner"; big: string; sub: string; color: string; kick?: string }
  | { k: "sfx"; s: RivalsSfx } | { k: "sub"; n: number; attack: boolean } | { k: "cheer"; v: number };
export interface MatchHost {
  field: ArenaField; fx: Fx; bots: Bots; me: Me; now: number; plan: StagePlan;
  event: (e: MatchEvent) => void;
  /** start a new sub-round (bomb / elimination): everyone back to base, alive */
  resetSub: () => void;
  /** pick who carries the bomb at the start of a sub-round */
  setVip: () => Bot | null;
}
export interface MatchInfo { us: number; them: number; target: number; mine: string; theirs: string; line: string; prog: number; lead: string; carry: string; plant: number; zoneOwners: number[] }

const _v = new THREE.Vector3();

export class Match {
  round: Round | null = null;
  us = 0; them = 0; sub = 0; subT = 0; subGap = 0; attack = true;
  zones: Zone[] = []; hillI = 0; hillT = 0; usHold = 0; themHold = 0;
  flags: Flag[] = [];
  bomb = { x: 0, z: 0, y: 0, state: "none" as "none" | "carried" | "dropped" | "planted", carrier: null as Body | null, site: -1, timer: 0, plant: 0, defuse: 0 };
  sites: { x: number; z: number }[] = [];
  vip: Bot | null = null; vipWay = 0; vipWait = 0;
  bountyT = 0; bounty: Bot | null = null;
  champ: Bot | null = null;
  lossCap = 0;
  private group = new THREE.Group();
  private meshes: { flag: THREE.Group[]; base: THREE.Group[]; zones: THREE.Group[]; beams: THREE.Mesh[]; bomb: THREE.Group | null; sites: THREE.Group[] } = { flag: [], base: [], zones: [], beams: [], bomb: null, sites: [] };
  private disposables: { dispose(): void }[] = [];
  private tickT = 0;

  constructor(private scene: THREE.Scene, private mats: { lit: THREE.Material; glow: THREE.Material }) { scene.add(this.group); }

  private model(m: Model) { const g = new THREE.Group(); g.add(new THREE.Mesh(m.lit, this.mats.lit), new THREE.Mesh(m.glow, this.mats.glow)); this.disposables.push(m.lit, m.glow); this.group.add(g); return g; }
  private beam(color: string, r: number) {
    const geo = new THREE.CylinderGeometry(r, r, 14, 16, 1, true), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat); m.position.y = 7; this.group.add(m); this.disposables.push(geo, mat); return m;
  }
  clear() {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.group.clear();
    this.meshes = { flag: [], base: [], zones: [], beams: [], bomb: null, sites: [] };
    this.zones = []; this.flags = []; this.sites = []; this.vip = null; this.bounty = null; this.champ = null;
    this.bomb.state = "none"; this.bomb.carrier = null;
  }
  dispose() { this.clear(); this.group.removeFromParent(); }

  /** set a round up (resuming its score if given) */
  setup(r: Round, plan: StagePlan, F: ArenaField, us = 0, them = 0, extra = 0) {
    this.clear();
    this.round = r; this.us = us; this.them = them; this.sub = extra; this.subT = 0; this.subGap = 0; this.attack = extra % 2 === 0;
    this.usHold = r.kind === "koth" ? us : 0; this.themHold = r.kind === "koth" ? them : 0; this.hillI = 0; this.hillT = 50;
    this.lossCap = r.kind === "ffa" || r.kind === "blades" || r.kind === "snipers" ? r.target : r.kind === "hunt" ? Math.max(6, 10 - Math.round(plan.d * 4)) : r.kind === "champion" ? Math.max(5, 9 - Math.round(plan.d * 4)) : r.kind === "vip" ? 3 : r.target;
    void F;
    switch (r.kind) {
      case "koth": {
        const h = SPOTS.hills[0];
        this.zones.push({ x: h.x, z: h.z, r: 5, owner: -1, p: 0, name: "HILL" });
        const g = this.model(siteModel("K", "#FFD23F")); g.position.set(h.x, 0, h.z); this.meshes.zones.push(g);
        this.meshes.beams.push(this.beam("#FFFFFF", 5)); this.meshes.beams[0].position.set(h.x, 7, h.z);
        break;
      }
      case "dom": {
        const pts: [{ x: number; z: number }, string][] = [[SPOTS.domA, "A"], [SPOTS.domB, "B"], [SPOTS.domC, "C"]];
        pts.forEach(([p, n], i) => {
          this.zones.push({ x: p.x, z: p.z, r: 4.5, owner: i === 0 ? 0 : i === 2 ? 1 : -1, p: i === 0 ? 1 : i === 2 ? -1 : 0, name: n });
          const g = this.model(siteModel(n as "A" | "B" | "C", "#FFFFFF")); g.position.set(p.x, 0, p.z); this.meshes.zones.push(g);
          const bm = this.beam("#FFFFFF", 4.5); bm.position.set(p.x, 7, p.z); this.meshes.beams.push(bm);
        });
        break;
      }
      case "ctf": {
        for (const team of [0, 1]) {
          const hz = team === 0 ? 35.5 : -35.5, col = team === 0 ? BLUE : RED;
          this.flags.push({ team, hx: 0, hz, x: 0, z: hz, y: 0, state: "home", carrier: null, dropT: 0 });
          const fg = this.model(flagModel(col)); fg.position.set(0, 0, hz); this.meshes.flag.push(fg);
          const bg = this.model(flagBaseModel(col)); bg.position.set(0, 0, hz); this.meshes.base.push(bg);
        }
        break;
      }
      case "bomb": {
        this.newBombSub();
        break;
      }
      default: break;
    }
  }
  private newBombSub() {
    // sites on the defenders' side
    for (const g of this.meshes.sites) { g.removeFromParent(); }
    this.meshes.sites = [];
    if (this.meshes.bomb) this.meshes.bomb.removeFromParent();
    this.sites = (this.attack ? SPOTS.bombN : SPOTS.bombS).map((p) => ({ x: p.x, z: p.z }));
    this.sites.forEach((p, i) => { const g = this.model(siteModel(i === 0 ? "A" : "B", this.attack ? RED : BLUE)); g.position.set(p.x, 0, p.z); this.meshes.sites.push(g); });
    this.meshes.bomb = this.model(bombModel());
    const bz = this.attack ? 34 : -34;
    Object.assign(this.bomb, { x: 0, z: bz, y: 0, state: "dropped", carrier: null, site: -1, timer: 0, plant: 0, defuse: 0 });
  }

  /** the team on attack in bomb rounds */
  get attackers() { return this.attack ? 0 : 1; }
  get respawns() { const k = this.round?.kind; return k !== "bomb" && k !== "elim"; }
  get ffa() { const k = this.round?.kind; return k === "ffa" || k === "gungame" || k === "blades" || k === "snipers"; }

  // ---------------------------------------------------------------- where bots go
  goal(b: Bot, out: { x: number; z: number }, host: MatchHost): boolean {
    const r = this.round; if (!r) return false;
    const mine = b.team, foe = mine === 0 ? 1 : 0;
    switch (r.kind) {
      case "koth": { const z = this.zones[0]; out.x = z.x + Math.sin(b.id * 2.4) * 2.5; out.z = z.z + Math.cos(b.id * 2.4) * 2.5; return true; }
      case "dom": {
        // go for the nearest zone we don't hold; a few hold what we have
        let best: Zone | null = null, bd = 1e9;
        for (const z of this.zones) { const own = (mine === 0 && z.owner === 0 && z.p >= 1) || (mine === 1 && z.owner === 1 && z.p <= -1); const d = Math.hypot(z.x - b.x, z.z - b.z) + (own ? (b.id % 3 === 0 ? -10 : 60) : 0); if (d < bd) { bd = d; best = z; } }
        if (best) { out.x = best.x + Math.sin(b.id) * 2; out.z = best.z + Math.cos(b.id) * 2; return true; }
        return false;
      }
      case "ctf": {
        const myFlag = this.flags[mine], theirFlag = this.flags[foe];
        if (b.flag >= 0) { out.x = myFlag.hx; out.z = myFlag.hz; return true; }
        // our flag is out: chase whoever has it
        if (myFlag.state === "carried" && myFlag.carrier) { out.x = myFlag.carrier.x; out.z = myFlag.carrier.z; return true; }
        if (myFlag.state === "dropped") { out.x = myFlag.x; out.z = myFlag.z; return true; }
        if (b.id % 4 === 0) { out.x = myFlag.hx + Math.sin(b.id) * 5; out.z = myFlag.hz - Math.sign(myFlag.hz) * 6; return true; }
        if (theirFlag.state === "carried" && theirFlag.carrier) { out.x = theirFlag.carrier.x + Math.sin(b.id) * 3; out.z = theirFlag.carrier.z + Math.cos(b.id) * 3; return true; }
        out.x = theirFlag.x; out.z = theirFlag.z; return true;
      }
      case "bomb": {
        const B = this.bomb, att = mine === this.attackers;
        if (B.state === "planted") { out.x = B.x + (att ? Math.sin(b.id) * 4 : 0); out.z = B.z + (att ? Math.cos(b.id) * 4 : 0); return true; }
        if (att) {
          if (B.carrier === b) { const s = this.sites[b.id % 2]; out.x = s.x; out.z = s.z; return true; }
          if (B.state === "dropped") { out.x = B.x; out.z = B.z; return true; }
          if (B.carrier) { out.x = B.carrier.x + Math.sin(b.id) * 3; out.z = B.carrier.z + Math.cos(b.id) * 3; return true; }
        } else { const s = this.sites[b.id % 2]; out.x = s.x + Math.sin(b.id) * 3; out.z = s.z + Math.cos(b.id) * 3 + (s.z > 0 ? -2 : 2); return true; }
        return false;
      }
      case "vip": {
        const V = this.vip; if (!V || !V.alive) return false;
        if (b === V) { const w = this.way(this.vipWay); out.x = w.x; out.z = w.z; return true; }
        if (mine === 0) { out.x = V.x + Math.sin(b.id * 1.7) * 3.5; out.z = V.z - 3 + Math.cos(b.id * 1.7) * 2; return true; }
        out.x = V.x; out.z = V.z; return true;
      }
      case "hunt": { if (mine === 0 && this.bounty && this.bounty.alive) { out.x = this.bounty.x; out.z = this.bounty.z; return true; } if (mine === 1 && b.bounty) { out.x = Math.sin(host.now * 0.1 + b.id) * 20; out.z = -20 + Math.cos(host.now * 0.13) * 10; return true; } return false; }
      case "champion": { if (mine === 1) { if (b.champ) { out.x = host.me.x; out.z = Math.min(12, host.me.z); return host.me.alive; } out.x = Math.sin(b.id * 1.9) * 20; out.z = 4 + Math.cos(b.id * 1.3) * 8; return true; } if (this.champ && this.champ.alive) { out.x = this.champ.x + Math.sin(b.id) * 6; out.z = this.champ.z + Math.cos(b.id) * 6; return true; } return false; }
      case "tdm": case "elim": { if (b.id % 3 === 0) return false; out.x = Math.sin(b.id * 1.3) * 22; out.z = mine === 0 ? -14 - (b.id % 4) * 4 : 14 + (b.id % 4) * 4; return true; }
      default: return false;
    }
  }
  /** the VIP's route: up the middle and out through the rivals' tunnel */
  private way(i: number) { const W = [{ x: 0, z: 30 }, { x: -14, z: 16 }, { x: -14, z: 4 }, { x: 0, z: -6 }, { x: 14, z: -16 }, { x: 8, z: -28 }, { x: 0, z: -37 }]; return W[Math.min(i, W.length - 1)]; }

  // ---------------------------------------------------------------- scoring
  /** someone was knocked out; returns a line for the kill feed's extra (e.g. "BOUNTY") */
  onKill(victim: Body, killer: Body | null, host: MatchHost): string {
    const r = this.round; if (!r) return "";
    const kt = killer ? killer.team : -1;
    let extra = "";
    // whoever carried a flag or the bomb drops it
    for (const f of this.flags) if (f.carrier === victim) { f.state = "dropped"; f.carrier = null; f.x = victim.x; f.z = victim.z; f.dropT = 18; host.event({ k: "sfx", s: "flagDrop" }); host.event({ k: "toast", text: f.team === 0 ? "Your flag was dropped!" : "Their flag is down!", color: f.team === 0 ? RED : BLUE }); }
    if (this.bomb.carrier === victim) { this.bomb.carrier = null; this.bomb.state = "dropped"; this.bomb.x = victim.x; this.bomb.z = victim.z; }
    switch (r.kind) {
      case "tdm": if (kt === 0) this.us++; else if (kt === 1) this.them++; break;
      case "hunt":
        if ((victim as Bot).bounty) { (victim as Bot).bounty = false; this.us++; extra = "BOUNTY"; this.bounty = null; this.bountyT = 9; host.event({ k: "sfx", s: "bounty" }); host.event({ k: "banner", big: "BOUNTY COLLECTED!", sub: `${this.us} of ${r.target}`, color: GOLD }); host.event({ k: "cheer", v: 0.9 }); }
        else if (victim === host.me) this.them++;
        break;
      case "vip":
        if ((victim as Bot).vip) { this.them++; this.vip = null; this.vipWait = 5; extra = "VIP DOWN"; host.event({ k: "sfx", s: "vipHurt" }); host.event({ k: "banner", big: "THE VIP IS DOWN!", sub: this.them >= this.lossCap ? "" : "A new VIP is on the way — protect them!", color: RED }); host.event({ k: "cheer", v: 0.2 }); }
        break;
      case "champion": if ((victim as Bot).champ && !(victim as Bot).clone) { this.us = 1; extra = "CHAMPION"; } else if (victim === host.me) this.them++; break;
      case "ffa": case "blades": case "snipers": break;
      default: break;
    }
    return extra;
  }
  /** per frame: zones, flags, the bomb, the VIP, bounties; returns 1 (round won), −1 (round lost) or 0 */
  update(dt: number, host: MatchHost): number {
    const r = this.round; if (!r) return 0;
    const me = host.me, bots = host.bots.list;
    const inside = (x: number, z: number, R: number, team: number) => { let n = 0; if (team === 0 && me.alive && Math.hypot(me.x - x, me.z - z) < R) n++; for (const b of bots) if (b.alive && b.team === team && !b.vip && Math.hypot(b.x - x, b.z - z) < R) n++; return n; };
    this.tickT -= dt;
    switch (r.kind) {
      case "ffa": case "blades": case "snipers": {
        if (me.kills >= r.target) return 1;
        for (const b of bots) if (b.kills >= this.lossCap) return -1;
        return 0;
      }
      case "gungame": {
        if (me.level > r.target) return 1;
        for (const b of bots) if (b.kills > r.target * 2) return -1;
        return 0;
      }
      case "tdm": return this.us >= r.target ? 1 : this.them >= r.target ? -1 : 0;
      case "koth": {
        const z = this.zones[0];
        this.hillT -= dt;
        if (this.hillT <= 0) {
          this.hillI = (this.hillI + 1) % SPOTS.hills.length; const h = SPOTS.hills[this.hillI]; z.x = h.x; z.z = h.z; this.hillT = 50;
          this.meshes.zones[0].position.set(h.x, 0, h.z); this.meshes.beams[0].position.set(h.x, 7, h.z);
          host.event({ k: "sfx", s: "hillMove" }); host.event({ k: "toast", text: "⛰ The hill moved!", color: "#FFFFFF" });
        }
        const a = inside(z.x, z.z, z.r, 0), b = inside(z.x, z.z, z.r, 1);
        z.owner = a > 0 && b === 0 ? 0 : b > 0 && a === 0 ? 1 : a > 0 && b > 0 ? 2 : -1;
        if (z.owner === 0) { this.usHold += dt; if (this.tickT <= 0) host.event({ k: "sfx", s: "zoneTick" }); }
        else if (z.owner === 1) this.themHold += dt;
        if (this.tickT <= 0) this.tickT = 1;
        this.us = Math.floor(this.usHold); this.them = Math.floor(this.themHold);
        this.tint(0, z.owner === 0 ? BLUE : z.owner === 1 ? RED : z.owner === 2 ? GOLD : "#FFFFFF");
        return this.us >= r.target ? 1 : this.them >= r.target ? -1 : 0;
      }
      case "dom": {
        let ownUs = 0, ownThem = 0;
        this.zones.forEach((z, i) => {
          const a = inside(z.x, z.z, z.r, 0), b = inside(z.x, z.z, z.r, 1), was = z.owner;
          const push = clamp(a, 0, 3) - clamp(b, 0, 3);
          if (push !== 0) z.p = clamp(z.p + push * 0.28 * dt, -1, 1);
          if (z.p >= 1) z.owner = 0; else if (z.p <= -1) z.owner = 1; else if (Math.abs(z.p) < 0.02) z.owner = -1;
          if (was !== z.owner && z.owner >= 0) { host.event({ k: "sfx", s: z.owner === 0 ? "zoneTaken" : "zoneLost" }); host.event({ k: "toast", text: z.owner === 0 ? `🔵 We took ${z.name}!` : `🔴 They took ${z.name}!`, color: z.owner === 0 ? BLUE : RED }); }
          if (z.owner === 0) ownUs++; else if (z.owner === 1) ownThem++;
          this.tint(i, z.owner === 0 ? BLUE : z.owner === 1 ? RED : "#FFFFFF");
        });
        this.usHold += ownUs * dt; this.themHold += ownThem * dt;
        this.us = Math.floor(this.usHold); this.them = Math.floor(this.themHold);
        return this.us >= r.target ? 1 : this.them >= r.target ? -1 : 0;
      }
      case "ctf": {
        for (const f of this.flags) {
          if (f.state === "carried" && f.carrier) { f.x = f.carrier.x; f.z = f.carrier.z; f.y = f.carrier.y + 0.4; if (!f.carrier.alive) { f.state = "dropped"; f.carrier = null; f.dropT = 18; } }
          else if (f.state === "dropped") { f.dropT -= dt; f.y = 0; if (f.dropT <= 0) { this.returnFlag(f, host); continue; } }
          // pick up / return
          const touch = (t: Body) => {
            if (!t.alive || f.state === "carried") return false;
            if (Math.hypot(t.x - f.x, t.z - f.z) > 1.7 || Math.abs(t.y - f.y) > 2) return false;
            if (t.team === f.team) { if (f.state === "dropped") { this.returnFlag(f, host); host.event({ k: "toast", text: f.team === 0 ? "🔵 Your flag is back home" : "🔴 Their flag went home", color: f.team === 0 ? BLUE : RED }); } return false; }
            f.state = "carried"; f.carrier = t; if (t === me) me.flag = f.team; else (t as Bot).flag = f.team;
            host.event({ k: "sfx", s: "flagTake" }); host.event({ k: "toast", text: t === me ? "🚩 You have their flag — run it home!" : t.team === 0 ? "🚩 We have their flag!" : "⚠ They took our flag!", color: t.team === 0 ? BLUE : RED });
            return true;
          };
          if (f.team !== 0 || f.state === "dropped") touch(me);
          for (const b of bots) if (touch(b)) break;
        }
        // captures: a carrier reaches their own flag's home while their flag is home
        for (const f of this.flags) {
          const c = f.carrier; if (!c || f.state !== "carried") continue;
          const home = this.flags[c.team]; if (!home || home.state !== "home") continue;
          if (Math.hypot(c.x - home.hx, c.z - home.hz) < 2.2) {
            if (c.team === 0) this.us++; else this.them++;
            if (c === me) me.flag = -1; else (c as Bot).flag = -1;
            this.returnFlag(f, host, true);
            host.event({ k: "sfx", s: "flagCapture" }); host.event({ k: "cheer", v: c.team === 0 ? 1 : 0.3 });
            host.event({ k: "banner", big: c.team === 0 ? "FLAG CAPTURED!" : "THEY CAPTURED OUR FLAG", sub: `${this.us} – ${this.them} · first to ${r.target}`, color: c.team === 0 ? BLUE : RED });
          }
        }
        this.flags.forEach((f, i) => { const g = this.meshes.flag[i]; g.position.set(f.x, f.y, f.z); g.rotation.y = host.now * 0.8; });
        return this.us >= r.target ? 1 : this.them >= r.target ? -1 : 0;
      }
      case "bomb": case "elim": return this.subRounds(dt, host);
      case "hunt": {
        if (!this.bounty || !this.bounty.alive) {
          this.bountyT -= dt;
          if (this.bountyT <= 0) {
            const cands = bots.filter((b) => b.alive && b.team === 1 && !b.champ && !b.perch);
            const pick = cands[Math.floor(Math.random() * cands.length)];
            if (pick) { this.bounty = pick; pick.bounty = true; pick.maxHp = pick.maxHp * 2.6; pick.hp = pick.maxHp; pick.armor = 0.25; host.event({ k: "sfx", s: "bounty" }); host.event({ k: "toast", text: `💰 Bounty on ${pick.name} — take them down!`, color: GOLD }); }
          }
        }
        return this.us >= r.target ? 1 : this.them >= this.lossCap ? -1 : 0;
      }
      case "vip": {
        if (!this.vip) { this.vipWait -= dt; if (this.vipWait <= 0) { this.vip = host.setVip(); this.vipWay = 0; if (this.vip) host.event({ k: "toast", text: "👑 The VIP is moving — keep them alive!", color: GOLD }); } }
        const V = this.vip;
        if (V && V.alive) {
          const w = this.way(this.vipWay);
          if (Math.hypot(V.x - w.x, V.z - w.z) < 2.2) { this.vipWay++; if (this.vipWay >= 7) { this.us++; V.alive = false; V.dead = true; V.deadT = 99; this.vip = null; this.vipWait = 4; host.event({ k: "sfx", s: "vipSafe" }); host.event({ k: "cheer", v: 1 }); host.event({ k: "banner", big: "VIP ESCORTED!", sub: `${this.us} of ${r.target}`, color: GOLD }); } }
        }
        return this.us >= r.target ? 1 : this.them >= this.lossCap ? -1 : 0;
      }
      case "champion": return this.us >= 1 ? 1 : this.them >= this.lossCap ? -1 : 0;
    }
    return 0;
  }
  private returnFlag(f: Flag, host: MatchHost, quiet = false) { f.state = "home"; f.carrier = null; f.x = f.hx; f.z = f.hz; f.y = 0; f.dropT = 0; if (!quiet) host.event({ k: "sfx", s: "flagReturn" }); }
  private tint(i: number, c: string) { const b = this.meshes.beams[i]; if (b) (b.material as THREE.MeshBasicMaterial).color.set(c); }

  /** bomb and elimination: short rounds, no respawns */
  private subRounds(dt: number, host: MatchHost): number {
    const r = this.round!, me = host.me, bots = host.bots.list;
    if (this.subGap > 0) {
      this.subGap -= dt;
      if (this.subGap <= 0) { this.sub++; this.attack = this.sub % 2 === 0; if (r.kind === "bomb") this.newBombSub(); host.resetSub(); host.event({ k: "sub", n: this.sub + 1, attack: this.attack }); }
      return 0;
    }
    this.subT += dt;
    const aliveUs = (me.alive ? 1 : 0) + host.bots.teamAlive(0), aliveThem = host.bots.teamAlive(1);
    let win = 0;
    if (r.kind === "bomb") {
      const B = this.bomb, att = this.attackers;
      // carrying, dropping, picking up
      if (B.state === "carried" && B.carrier) { B.x = B.carrier.x; B.z = B.carrier.z; B.y = B.carrier.y + 1.1; }
      if (B.state === "dropped") {
        B.y = 0;
        const grab = (t: Body) => t.alive && t.team === att && Math.hypot(t.x - B.x, t.z - B.z) < 1.6;
        if (grab(me)) { B.state = "carried"; B.carrier = me; host.event({ k: "toast", text: "💣 You have the bomb — plant it at A or B!", color: GOLD }); }
        else for (const b of bots) if (grab(b)) { B.state = "carried"; B.carrier = b; break; }
      }
      // planting
      if (B.state === "carried" && B.carrier) {
        let site = -1; this.sites.forEach((s, i) => { if (Math.hypot(B.carrier!.x - s.x, B.carrier!.z - s.z) < 3.2) site = i; });
        if (site >= 0) { B.plant += dt; if (Math.floor(B.plant * 4) !== Math.floor((B.plant - dt) * 4)) host.event({ k: "sfx", s: "beep" }); if (B.plant >= 3) { B.state = "planted"; B.site = site; B.timer = 32; B.carrier = null; B.defuse = 0; host.event({ k: "sfx", s: "plant" }); host.event({ k: "banner", big: "BOMB PLANTED", sub: att === 0 ? "Hold the site for 32 seconds!" : "Defuse it — stand on the bomb!", color: att === 0 ? BLUE : RED }); } }
        else B.plant = Math.max(0, B.plant - dt);
      }
      if (B.state === "planted") {
        B.timer -= dt; B.y = 0;
        if (Math.floor(B.timer) !== Math.floor(B.timer + dt)) host.event({ k: "sfx", s: B.timer < 8 ? "bombBeep" : "bombTick" });
        const def = 1 - att;
        const n = inside2(B.x, B.z, 2, def, me, bots), m = inside2(B.x, B.z, 2.6, att, me, bots);
        if (n > 0 && m === 0) { B.defuse += dt; if (B.defuse >= 5) { win = def === 0 ? 1 : -1; host.event({ k: "sfx", s: "defuse" }); host.event({ k: "banner", big: "BOMB DEFUSED", sub: "", color: def === 0 ? BLUE : RED }); } }
        else B.defuse = Math.max(0, B.defuse - dt * 0.5);
        if (!win && B.timer <= 0) { win = att === 0 ? 1 : -1; host.event({ k: "sfx", s: "bombBoom" }); host.fx.blast(B.x, 1, B.z, 3.5, "#FFB060"); host.fx.ring(B.x, B.z, 14, "#FF8A3D", 1); for (const b of bots) if (b.alive && Math.hypot(b.x - B.x, b.z - B.z) < 12) host.bots.down(b, B.x, B.z); host.event({ k: "banner", big: "BOOM!", sub: att === 0 ? "The site is gone" : "They blew the site", color: att === 0 ? BLUE : RED }); }
      }
      if (!win) {
        if (aliveThem === 0) win = 1; else if (aliveUs === 0 && B.state !== "planted") win = -1; else if (aliveUs === 0 && B.state === "planted") win = att === 0 ? 0 : -1;
        if (!win && aliveThem === 0 && B.state === "planted" && att === 1) win = 1;
        if (!win && this.subT > 120 && B.state !== "planted") win = att === 0 ? -1 : 1;
      }
      if (this.meshes.bomb) { this.meshes.bomb.position.set(B.x, B.y, B.z); this.meshes.bomb.visible = B.state !== "carried" || B.carrier !== me; }
    } else {
      if (aliveThem === 0) win = 1; else if (aliveUs === 0) win = -1;
    }
    if (win) {
      if (win > 0) this.us++; else this.them++;
      host.event({ k: "sfx", s: win > 0 ? "roundWin" : "roundLose" }); host.event({ k: "cheer", v: win > 0 ? 1 : 0.2 });
      host.event({ k: "banner", big: win > 0 ? "WE TAKE IT!" : "THEY TAKE IT", sub: `${this.us} – ${this.them} · first to ${r.target}`, color: win > 0 ? BLUE : RED, kick: `Round ${this.sub + 1}` });
      if (this.us >= r.target) return 1;
      if (this.them >= r.target) return -1;
      this.subGap = 4; this.subT = 0;
    }
    return 0;
  }

  info(host: MatchHost): MatchInfo {
    const r = this.round!, me = host.me, bots = host.bots.list;
    let lead = "", leadK = -1;
    if (this.ffa) for (const b of bots) if (b.kills > leadK) { leadK = b.kills; lead = b.name; }
    const k = r.kind;
    const carry = me.flag >= 0 ? "🚩 Carrying their flag" : this.bomb.carrier === me ? "💣 Carrying the bomb" : "";
    const us = k === "ffa" || k === "blades" || k === "snipers" ? me.kills : k === "gungame" ? Math.min(me.level, r.target) : this.us;
    const them = this.ffa ? Math.max(0, leadK) : this.them;
    const target = k === "gungame" ? r.target : k === "champion" ? 1 : r.target;
    const line = k === "koth" ? `Hill moves in ${Math.ceil(this.hillT)}s` : k === "bomb" ? (this.bomb.state === "planted" ? `Bomb: ${Math.ceil(this.bomb.timer)}s` : this.attack ? "You attack: plant at A or B" : "You defend A and B") : k === "elim" ? `Round ${this.sub + 1}` : k === "gungame" ? `Gun ${Math.min(me.level + 1, r.target + 1)}/${r.target + 1}` : k === "vip" ? (this.vip ? `VIP ${Math.round((this.vip.hp / this.vip.maxHp) * 100)}%` : "VIP on the way") : k === "hunt" ? `${this.bounty ? `Bounty: ${this.bounty.name}` : "Next bounty soon"} · Lives: ${Math.max(0, this.lossCap - this.them)}` : k === "champion" ? `Lives: ${Math.max(0, this.lossCap - this.them)}` : "";
    return {
      us, them, target, mine: this.ffa ? "YOU" : "BLUE", theirs: this.ffa ? (lead || "RIVALS").toUpperCase() : "RED", line,
      prog: clamp(us / Math.max(1, target), 0, 1), lead, carry,
      plant: this.bomb.state === "planted" ? this.bomb.defuse / 5 : this.bomb.carrier === me ? this.bomb.plant / 3 : 0,
      zoneOwners: this.zones.map((z) => z.owner),
    };
  }
  /** the objective spots to point at (arrows, radar) */
  targets(out: { x: number; z: number; c: string; label: string }[], me: Me) {
    out.length = 0;
    const r = this.round; if (!r) return;
    for (const z of this.zones) out.push({ x: z.x, z: z.z, c: z.owner === 0 ? BLUE : z.owner === 1 ? RED : "#FFFFFF", label: z.name });
    if (r.kind === "ctf") { const tf = this.flags[1], mf = this.flags[0]; if (me.flag >= 0) out.push({ x: mf.hx, z: mf.hz, c: BLUE, label: "HOME" }); else out.push({ x: tf.x, z: tf.z, c: RED, label: "FLAG" }); if (mf.state !== "home") out.push({ x: mf.x, z: mf.z, c: BLUE, label: "OUR FLAG" }); }
    if (r.kind === "bomb") { if (this.bomb.state === "planted") out.push({ x: this.bomb.x, z: this.bomb.z, c: GOLD, label: "BOMB" }); else if (this.attack) { if (this.bomb.carrier === me) this.sites.forEach((s, i) => out.push({ x: s.x, z: s.z, c: RED, label: i ? "B" : "A" })); else out.push({ x: this.bomb.x, z: this.bomb.z, c: GOLD, label: "BOMB" }); } else this.sites.forEach((s, i) => out.push({ x: s.x, z: s.z, c: BLUE, label: i ? "B" : "A" })); }
    if (r.kind === "vip" && this.vip) { out.push({ x: this.vip.x, z: this.vip.z, c: GOLD, label: "VIP" }); const w = this.way(6); out.push({ x: w.x, z: w.z, c: "#7CFF8A", label: "EXIT" }); }
    if (r.kind === "hunt" && this.bounty && this.bounty.alive) out.push({ x: this.bounty.x, z: this.bounty.z, c: GOLD, label: "BOUNTY" });
    if (r.kind === "champion" && this.champ && this.champ.alive) out.push({ x: this.champ.x, z: this.champ.z, c: GOLD, label: "CHAMP" });
  }
  /** the ladder gun for a Gun Game level */
  static ladder(level: number) { return GUN_LADDER[Math.min(level, GUN_LADDER.length - 1)]; }
  animate(t: number) { for (const b of this.meshes.beams) { const m = b.material as THREE.MeshBasicMaterial; m.opacity = 0.1 + Math.sin(t * 2.4) * 0.04; } for (const g of this.meshes.zones) g.rotation.y = 0; void _v; void sfx; void sfxAt; }
}
function inside2(x: number, z: number, R: number, team: number, me: Me, bots: Bot[]) { let n = 0; if (team === 0 && me.alive && Math.hypot(me.x - x, me.z - z) < R) n++; for (const b of bots) if (b.alive && b.team === team && Math.hypot(b.x - x, b.z - z) < R) n++; return n; }
