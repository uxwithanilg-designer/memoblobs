// Emberwood Nights — the jobs a phase can give you, out in the clearing: the Ashen cult's totems (the old "nests"),
// ranger supply drops (crates), watch-fires (beacons) and the lost cubs in the cultists' cages, who follow you back to
// the campfire. The campfire itself is what you guard at night (see camp.ts). Built on Last Block Standing's jobs: Generators to power (stand by one and it
// cranks up, but not while zombies crowd it), the horde's nests (they keep spitting out zombies until you burn them
// down), supply crates under shafts of light, signal beacons (stand in the ring to light them — contested while the dead
// are in it), the radio van / evac bus / barricade the horde tries to tear apart, and survivor cages: open one and the
// survivor follows you, walk them to the evac flare and they're safe (lose one and they run back to their cage).
// Each job keeps its own count so a stage can be resumed part-way.
import * as THREE from "three";
import { beaconModel, cageModel, crateModel, defendModel, evacModel, generatorModel, nestModel, type Model } from "./objs";
import { heroParts, survivorLook } from "./models";
import { RigBatch, newPose, poseReset, poseRun, poseCheer, type Blobs } from "./rig";
import { sfx, sfxAt } from "./sound";
import { rayS } from "./horde";
import type { Phase, PhaseKind, StagePlan } from "./stages";
import type { Arena, Spot } from "./arena";
import type { Fx } from "./fx";
import { angleTo, damp } from "./util";

export interface OCtx {
  arena: Arena; fx: Fx; plan: StagePlan; now: number; accent: string;
  hero: { x: number; z: number; y: number; down: boolean };
  zombiesNear(x: number, z: number, r: number): number;
  spawnAt(x: number, z: number, rise: boolean): void;
  toast(text: string, color: string): void;
  objLost(): void;
}
interface Thing { x: number; z: number; g: THREE.Group; glowM: THREE.MeshBasicMaterial; t: number }
interface Gen extends Thing { charge: number; on: boolean }
interface Nest extends Thing { hp: number; max: number; dead: boolean; spawnT: number }
interface Crate extends Thing { alive: boolean }
interface Beacon extends Thing { charge: number; lit: boolean }
interface Cage extends Thing { state: "locked" | "opening" | "follow" | "safe"; open: number; sx: number; sz: number; syaw: number; hp: number; ph: number; look: number; fade: number }
interface Defend extends Thing { hp: number; max: number; r: number; kind: "van" | "bus" | "barricade"; alarm: number }

const RING_G = new THREE.RingGeometry(0.92, 1, 48, 1).rotateX(-Math.PI / 2);
const DISC_G = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const SHAFT_G = new THREE.BoxGeometry(0.9, 40, 0.9).translate(0, 20, 0);
const MARK_G = new THREE.OctahedronGeometry(0.55, 0);
const _pose = newPose();

export class Objectives {
  kind: PhaseKind | null = null; count = 0; done = 0;
  gens: Gen[] = []; nests: Nest[] = []; crates: Crate[] = []; beacons: Beacon[] = []; cages: Cage[] = []; defend: Defend | null = null;
  evac: { x: number; z: number; g: THREE.Group } | null = null;
  private group = new THREE.Group();
  private models = new Map<string, Model>();
  private ringMats: THREE.MeshBasicMaterial[] = [];
  private shaftMat = new THREE.MeshBasicMaterial({ color: "#FFE8A0", transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  private markMat = new THREE.MeshBasicMaterial({ color: "#FFD23F", toneMapped: false });
  private people: RigBatch[] = [];
  private cratePool: Spot[] = [];
  private nextCrate = 0;
  constructor(private scene: THREE.Scene, private mats: { lit: THREE.Material }, private charMat: THREE.Material) {
    scene.add(this.group);
    for (let i = 0; i < 3; i++) { const b = new RigBatch(heroParts(survivorLook(i * 2 + 1)), 4, charMat, false); b.addTo(scene); this.people.push(b); }
  }
  private model(key: string, make: () => Model) { let m = this.models.get(key); if (!m) { m = make(); this.models.set(key, m); } return m; }
  private thing(m: Model, x: number, z: number, ry = 0, scale = 1): { g: THREE.Group; glowM: THREE.MeshBasicMaterial } {
    const g = new THREE.Group();
    const lit = new THREE.Mesh(m.lit, this.mats.lit); lit.castShadow = true;
    const glowM = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const glow = new THREE.Mesh(m.glow, glowM);
    g.add(lit, glow); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(scale);
    this.group.add(g);
    return { g, glowM };
  }
  private ring(g: THREE.Group, r: number, color: string, disc = false) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: disc ? 0.28 : 0.75, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.ringMats.push(m);
    const mesh = new THREE.Mesh(disc ? DISC_G : RING_G, m); mesh.scale.setScalar(r); mesh.position.y = 0.06; mesh.renderOrder = 2;
    g.add(mesh); return mesh;
  }
  private marker(g: THREE.Group, y: number) { const m = new THREE.Mesh(MARK_G, this.markMat); m.position.y = y; m.name = "mark"; g.add(m); return m; }

  clear() {
    for (const c of [...this.group.children]) { this.group.remove(c); c.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm && mm !== this.mats.lit && mm !== this.shaftMat && mm !== this.markMat) mm.dispose(); }); }
    this.ringMats = [];
    this.gens = []; this.nests = []; this.crates = []; this.beacons = []; this.cages = []; this.defend = null; this.evac = null; this.kind = null; this.count = 0; this.done = 0;
  }

  /** lay out a phase's job; `done` of them already finished (resuming) */
  setup(ph: Phase, plan: StagePlan, arena: Arena, done: number, accent: string, seed: number) {
    this.clear();
    this.kind = ph.kind; this.count = ph.count; this.done = 0;
    const spots = [...arena.spots];
    // shuffle the spots for this phase
    let s = seed;
    for (let i = spots.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
    const take = (n: number) => spots.splice(0, Math.min(n, spots.length));
    switch (ph.kind) {
      case "power": {
        const m = this.model(`gen:${accent}`, () => generatorModel(accent));
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, Math.atan2(-p.x, -p.z));
          this.ring(g, 3.4, accent); this.ring(g, 0.001, accent, true).name = "fill"; this.marker(g, 4.2);
          const on = this.gens.length < done;
          this.gens.push({ x: p.x, z: p.z, g, glowM, t: 0, charge: on ? 1 : 0, on });
        }
        this.done = Math.min(done, this.gens.length); this.count = this.gens.length;
        break;
      }
      case "nests": {
        const m = this.model("nest", nestModel);
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, Math.random() * 6);
          this.marker(g, 5.2);
          const max = Math.round(2600 * plan.hpK * 0.9);
          const dead = this.nests.length < done;
          if (dead) g.visible = false;
          this.nests.push({ x: p.x, z: p.z, g, glowM, t: Math.random() * 6, hp: dead ? 0 : max, max, dead, spawnT: 2 + Math.random() * 3 });
        }
        this.done = Math.min(done, this.nests.length); this.count = this.nests.length;
        break;
      }
      case "supply": {
        this.cratePool = take(10); this.nextCrate = 0; this.done = Math.min(done, ph.count);
        for (let i = 0; i < 3 && this.done + this.crates.length < this.count; i++) this.addCrate(arena);
        break;
      }
      case "beacon": {
        const m = this.model("beacon", beaconModel);
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, 0);
          this.ring(g, 4.2, accent); this.ring(g, 0.001, accent, true).name = "fill"; this.marker(g, 6);
          const lit = this.beacons.length < done;
          this.beacons.push({ x: p.x, z: p.z, g, glowM, t: 0, charge: lit ? 1 : 0, lit });
        }
        this.done = Math.min(done, this.beacons.length); this.count = this.beacons.length;
        break;
      }
      case "rescue": {
        const m = this.model("cage", cageModel);
        // home is the campfire
        const eg = new THREE.Group(); const mk = new THREE.Group(); mk.name = "mark"; eg.add(mk); this.group.add(eg);
        this.evac = { x: 0, z: 0, g: eg };
        void evacModel;
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, Math.random() * 6);
          this.marker(g, 4);
          const safe = this.cages.length < done;
          if (safe) g.visible = false;
          this.cages.push({ x: p.x, z: p.z, g, glowM, t: 0, state: safe ? "safe" : "locked", open: 0, sx: p.x, sz: p.z, syaw: 0, hp: 1, ph: 0, look: this.cages.length % 3, fade: safe ? 1 : 0 });
        }
        this.done = Math.min(done, this.cages.length); this.count = this.cages.length;
        break;
      }
      case "chop": case "wreck": { this.done = Math.min(done, ph.count); break; }
      case "defend": {
        if (!ph.obj) break;
        const kind = ph.obj ?? "van";
        const m = this.model(`def:${kind}:${accent}`, () => defendModel(kind, accent));
        const p = { x: 0, z: -4 };
        const { g, glowM } = this.thing(m, p.x, p.z, kind === "barricade" ? 0 : Math.PI / 2);
        const max = Math.round((2600 + plan.d * 5200) * (kind === "bus" ? 1.25 : kind === "barricade" ? 0.9 : 1));
        this.defend = { x: p.x, z: p.z, g, glowM, t: 0, hp: max, max, r: kind === "bus" ? 2.4 : kind === "barricade" ? 2.2 : 1.8, kind, alarm: 0 };
        // it's solid: add a box the horde and the hero walk round (removed when the phase ends)
        const hx = kind === "barricade" ? 4.8 : kind === "bus" ? 5.2 : 2.6, hz = kind === "barricade" ? 0.9 : 1.4;
        arena.boxes.push({ x0: p.x - hx, z0: p.z - hz, x1: p.x + hx, z1: p.z + hz, h: 2.6, soft: true });
        (this.defend as Defend & { box?: number }).box = arena.boxes.length - 1;
        break;
      }
      default: break;
    }
  }
  private addCrate(arena: Arena) {
    const p = this.cratePool[this.nextCrate++ % Math.max(1, this.cratePool.length)] ?? { x: (Math.random() - 0.5) * 50, z: (Math.random() - 0.5) * 50 };
    const off = { x: p.x + (Math.random() - 0.5) * 3, z: p.z + (Math.random() - 0.5) * 3 };
    if (arena.hitsBox(off.x, off.z, 1)) { off.x = p.x; off.z = p.z; }
    const m = this.model("crate", crateModel);
    const { g, glowM } = this.thing(m, off.x, off.z, Math.random() * 6);
    const shaft = new THREE.Mesh(SHAFT_G, this.shaftMat); g.add(shaft);
    this.marker(g, 2.4);
    this.crates.push({ x: off.x, z: off.z, g, glowM, t: Math.random() * 6, alive: true });
  }
  /** the defend box comes out of the arena when the phase is over */
  removeDefendBox(arena: Arena) { const d = this.defend as (Defend & { box?: number }) | null; if (d?.box !== undefined) { arena.boxes.splice(d.box, 1); d.box = undefined; } }

  complete() { return this.kind !== null && this.kind !== "hold" && this.kind !== "purge" && this.kind !== "elite" && this.kind !== "boss" && this.kind !== "defend" && this.done >= this.count; }
  /** where to point the player: the nearest unfinished job */
  targets(out: { x: number; z: number }[]) {
    out.length = 0;
    for (const g of this.gens) if (!g.on) out.push(g);
    for (const n of this.nests) if (!n.dead) out.push(n);
    for (const c of this.crates) if (c.alive) out.push(c);
    for (const b of this.beacons) if (!b.lit) out.push(b);
    const following = this.cages.some((c) => c.state === "follow");
    if (following && this.evac) out.push(this.evac);
    for (const c of this.cages) if (c.state === "locked" || c.state === "opening") out.push(c);
    if (this.defend) out.push(this.defend);
    return out;
  }
  objTarget() { const d = this.defend; return d && d.hp > 0 ? d : null; }
  hurtObj(dmg: number, c: OCtx) {
    const d = this.defend; if (!d || d.hp <= 0) return;
    d.hp -= dmg;
    if (d.alarm <= 0) { sfxAt("alarm", d.x, 2, d.z, { gain: 0.7 }); d.alarm = 3; }
    if (Math.random() < 0.3) c.fx.spark(d.x + (Math.random() - 0.5) * 2, 1.5, d.z + (Math.random() - 0.5) * 2, 4, "#FFD27A", 4);
    if (d.hp <= 0) { d.hp = 0; c.fx.blast(d.x, 1.5, d.z, 2.2); sfx("objDown"); c.objLost(); }
  }
  private near = { x: 0, z: 0 };
  survivorNear(x: number, z: number, r: number) { for (const c of this.cages) if (c.state === "follow" && Math.abs(c.sx - x) < r && Math.abs(c.sz - z) < r) { this.near.x = c.sx; this.near.z = c.sz; return this.near; } return null; }
  hurtSurvivor(x: number, z: number, dmg: number, c: OCtx) {
    for (const s of this.cages) {
      if (s.state !== "follow" || Math.abs(s.sx - x) > 0.6 || Math.abs(s.sz - z) > 0.6) continue;
      s.hp -= dmg / 160;
      c.fx.goo(s.sx, 1.2, s.sz, 3, "#E8343A", "#E8343A", 2, 0, 0, false);
      if (s.hp <= 0) { s.state = "locked"; s.open = 0; s.hp = 1; s.sx = s.x; s.sz = s.z; c.toast("A survivor was lost — they ran back to their cage!", "#FF5A3A"); sfx("objDown", { gain: 0.6 }); }
      return;
    }
  }
  /** shots and blasts on nests */
  rayNest(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number): Nest | null {
    let best: Nest | null = null, bt = maxD;
    for (const n of this.nests) { if (n.dead) continue; const t = rayS(ox, oy, oz, dx, dy, dz, n.x, 1.5, n.z, 2.1); if (t > 0 && t < bt) { bt = t; best = n; } }
    return best;
  }
  lastT = 0;
  hitNest(n: Nest, dmg: number, c: OCtx) {
    if (n.dead) return;
    n.hp -= dmg; n.t += 0.4;
    if (Math.random() < 0.25) sfxAt("nestHit", n.x, 1.5, n.z);
    if (n.hp <= 0) {
      n.dead = true; n.g.visible = false; this.done++;
      c.fx.blast(n.x, 1.5, n.z, 2.4, "#C84AFF"); c.fx.goo(n.x, 2, n.z, 40, "#7A3A4A", "#C84AFF", 9, 0, 0);
      sfxAt("nestPop", n.x, 1, n.z, { gain: 1.3 });
      c.toast(`Nest destroyed! ${this.done}/${this.count}`, "#C84AFF");
    }
  }
  blastNests(x: number, z: number, r: number, dmg: number, c: OCtx) { for (const n of this.nests) if (!n.dead && Math.hypot(n.x - x, n.z - z) < r + 2) this.hitNest(n, dmg, c); }

  // ---------------------------------------------------------------- per frame
  update(dt: number, c: OCtx) {
    const h = c.hero;
    for (const g of this.gens) {
      g.t += dt;
      const fill = g.g.getObjectByName("fill"), mark = g.g.getObjectByName("mark");
      if (g.on) { g.glowM.color.setRGB(1, 1, 1); if (mark) mark.visible = false; if (Math.random() < dt * 3) c.fx.puff(g.x + 0.65, 2.4, g.z, 0.25, 0.4); continue; }
      g.glowM.color.setRGB(0.5 + Math.sin(g.t * 6) * 0.2, 0.15, 0.15);
      const near = !h.down && Math.hypot(h.x - g.x, h.z - g.z) < 3.4;
      const crowd = c.zombiesNear(g.x, g.z, 3.4);
      if (near && crowd === 0) {
        if (g.charge === 0) { sfxAt("genStart", g.x, 1, g.z); }
        g.charge = Math.min(1, g.charge + dt / (32 + c.plan.d * 22));
        if (Math.random() < dt * 6) c.fx.spark(g.x, 1.8, g.z, 1, c.accent, 3);
      } else g.charge = Math.max(0, g.charge - dt * (crowd ? 0.02 : 0.008));
      if (fill) fill.scale.setScalar(Math.max(0.001, g.charge * 3.4));
      if (g.charge >= 1) {
        g.on = true; this.done++;
        sfxAt("genOn", g.x, 1, g.z, { gain: 1.3 }); c.fx.ring(g.x, g.z, 7, c.accent, 0.6); c.fx.spark(g.x, 2.6, g.z, 30, "#FFE8A8", 7);
        c.toast(`Generator running! ${this.done}/${this.count}`, c.accent);
      }
    }
    for (const n of this.nests) {
      if (n.dead) continue;
      n.t += dt; const pul = 1 + Math.sin(n.t * 3) * 0.04 + (n.hp / n.max) * 0.08;
      n.g.scale.set(pul, 1 + Math.sin(n.t * 3 + 1) * 0.05, pul);
      n.glowM.color.setRGB(0.8 + Math.sin(n.t * 5) * 0.2, 0.8, 0.8 + Math.cos(n.t * 4) * 0.2);
      n.spawnT -= dt;
      if (n.spawnT <= 0) { n.spawnT = (7 - c.plan.d * 3) * (0.8 + Math.random() * 0.4); const a = Math.random() * Math.PI * 2; c.spawnAt(n.x + Math.cos(a) * 3.2, n.z + Math.sin(a) * 3.2, true); }
    }
    for (let i = this.crates.length - 1; i >= 0; i--) {
      const k = this.crates[i]; k.t += dt;
      k.g.position.y = Math.abs(Math.sin(k.t * 2)) * 0.15;
      if (!h.down && Math.hypot(h.x - k.x, h.z - k.z) < 1.8 && h.y < 1.5) {
        k.alive = false; this.group.remove(k.g); k.glowM.dispose(); this.crates.splice(i, 1); this.done++;
        sfx("grab"); c.fx.spark(k.x, 1, k.z, 18, "#FFD23F", 5);
        c.toast(`Supply crate ${this.done}/${this.count}`, "#FFD23F");
        if (this.done + this.crates.length < this.count) this.addCrate(c.arena);
      }
    }
    for (const b of this.beacons) {
      b.t += dt;
      const fill = b.g.getObjectByName("fill"), mark = b.g.getObjectByName("mark");
      if (b.lit) { b.glowM.color.setRGB(1, 1, 1); if (mark) mark.visible = false; if (Math.random() < dt * 20) c.fx.flame(b.x, 4.6, b.z, 0.5); continue; }
      b.glowM.color.setRGB(0.3, 0.3, 0.3);
      const near = !h.down && Math.hypot(h.x - b.x, h.z - b.z) < 4.2;
      const crowd = c.zombiesNear(b.x, b.z, 4.2);
      if (near && crowd === 0) b.charge = Math.min(1, b.charge + dt / (34 + c.plan.d * 18));
      else b.charge = Math.max(0, b.charge - dt * 0.01);
      if (fill) fill.scale.setScalar(Math.max(0.001, b.charge * 4.2));
      if (b.charge >= 1) {
        b.lit = true; this.done++;
        sfxAt("beacon", b.x, 3, b.z, { gain: 1.3 }); c.fx.blast(b.x, 4.6, b.z, 0.8, "#FF8A2A"); c.fx.ring(b.x, b.z, 8, c.accent, 0.7);
        c.toast(`Beacon lit! ${this.done}/${this.count}`, "#FF8A2A");
      }
    }
    // survivors
    let followers = 0;
    for (const s of this.cages) {
      s.t += dt;
      if (s.state === "locked" || s.state === "opening") {
        const near = !h.down && Math.hypot(h.x - s.x, h.z - s.z) < 2.6;
        if (near) { s.state = "opening"; s.open += dt / 1.6; if (Math.random() < dt * 5) c.fx.spark(s.x, 1.5, s.z, 2, "#FFD23F", 3); }
        else { s.state = "locked"; s.open = Math.max(0, s.open - dt); }
        if (s.open >= 1) { s.state = "follow"; s.hp = 1; s.sx = s.x; s.sz = s.z + 1.6; sfxAt("free", s.x, 1, s.z, { gain: 1.2 }); c.toast("Survivor freed! Walk them to the flare", "#5AB8FF"); }
      } else if (s.state === "follow") {
        // trail behind the hero in a little line
        const k = followers++, back = 1.8 + k * 1.3;
        const tx = h.x - Math.sin(Math.atan2(h.x - s.sx, h.z - s.sz)) * back, tz = h.z - Math.cos(Math.atan2(h.x - s.sx, h.z - s.sz)) * back;
        const dx = tx - s.sx, dz = tz - s.sz, d = Math.hypot(dx, dz);
        const sp = d > 0.4 ? Math.min(6.4, d * 2.5) : 0;
        if (d > 0.01) { s.sx += dx / d * sp * dt; s.sz += dz / d * sp * dt; }
        const p = { x: s.sx, z: s.sz }; c.arena.collide(p, 0.38, true); s.sx = p.x; s.sz = p.z;
        if (sp > 0.2) s.syaw += angleTo(s.syaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
        s.ph += dt * sp * 1.6;
        if (this.evac && Math.hypot(s.sx - this.evac.x, s.sz - this.evac.z) < 3.6) {
          s.state = "safe"; s.fade = 0; this.done++; sfx("safe"); c.fx.spark(s.sx, 1.5, s.sz, 30, "#5AB8FF", 6); c.fx.ring(s.sx, s.sz, 5, "#5AB8FF", 0.6);
          c.toast(`Survivor safe! ${this.done}/${this.count}`, "#5AB8FF");
        }
      } else if (s.state === "safe" && s.fade < 1) s.fade += dt;
      s.g.visible = s.state !== "safe";
      const mark = s.g.getObjectByName("mark"); if (mark) mark.visible = s.state === "locked" || s.state === "opening";
    }
    if (this.evac) {
      const m = this.evac.g.getObjectByName("mark"); if (m) m.visible = followers > 0;
      if (Math.random() < dt * 14) { c.fx.flame(this.evac.x, 1.9, this.evac.z, 0.3, 0, 0); }
      if (Math.random() < dt * 3) c.fx.spark(this.evac.x, 2.1, this.evac.z, 2, "#FF3A3A", 4);
    }
    if (this.defend) { this.defend.alarm -= dt; const d = this.defend; if (d.hp < d.max * 0.35 && Math.random() < dt * 4) c.fx.puff(d.x, 2.6, d.z, 0.5, 0.25); }
    // the floating markers bob and spin
    for (const o of this.group.children) { const m = o.getObjectByName("mark"); if (m) { m.rotation.y = c.now * 2.4; m.position.y += (Math.sin(c.now * 3) * 0.004); } }
  }
  /** survivors are drawn with the people rigs */
  draw(blobs: Blobs, now: number) {
    for (const b of this.people) b.begin();
    for (const s of this.cages) {
      if (s.state === "safe" && s.fade >= 1) continue;
      const p = _pose; poseReset(p);
      const inCage = s.state === "locked" || s.state === "opening";
      p.x = inCage ? s.x : s.sx; p.z = inCage ? s.z : s.sz; p.y = 0; p.yaw = inCage ? Math.sin(now * 0.7 + s.look) * 0.8 : s.syaw; p.s = 0.62;
      if (inCage) { p.aLx = -2.4 + Math.sin(now * 6 + s.look) * 0.4; p.aRx = -2.4 - Math.sin(now * 6 + s.look) * 0.4; p.aLz = 0.3; p.aRz = 0.3; }
      else if (s.state === "safe") poseCheer(p, now);
      else poseRun(p, s.ph, 0.9);
      this.people[s.look].add(p);
      blobs.add(p.x, p.z, 0.45);
    }
    for (const b of this.people) b.end();
    void damp;
  }
  dispose() { this.clear(); for (const b of this.people) b.dispose(); this.shaftMat.dispose(); this.markMat.dispose(); for (const m of this.models.values()) { m.lit.dispose(); m.glow.dispose(); } this.group.removeFromParent(); }
}
