// Cubeland Commando — the jobs a phase can give you, out in the valley. Rift crystals (each keeps pumping mobs out of
// its portal until you shoot it to pieces — and sealing it purifies the land round it), purifier totems (stand by one
// and it wakes, but not while mobs crowd it; lit, it blasts the Blight back in a wave of green), villager cages (open
// one and the villager follows you — walk them to the village bell and they're safe; lose one and they run back), ore
// crystals to mine (they shine up out of the ground three at a time), the village's houses (the Legion picks a house
// and tears at it — lose them all and the phase starts over), lanterns (stand in the ring to light them — contested
// while mobs are in it), the minecart (it rolls down the rails while you're near it and no mob is on it; it stops at
// each station; lose it and that run starts over) and TNT the Boomcaps planted (stand by a block to cut its fuse
// before it blows — if it blows, another gets planted). Each job keeps its own count so a stage can be resumed.
import * as THREE from "three";
import { bellModel, cageModel, cartModel, houseModel, lanternModel, oreModel, railModel, riftModel, tntModel, totemModel, type Model } from "./objs";
import { heroParts, villagerLook } from "./models";
import { RigBatch, newPose, poseReset, poseRun, poseCheer, type Blobs } from "./rig";
import { sfx, sfxAt } from "./sound";
import { rayS } from "./legion";
import type { Phase, PhaseKind, StagePlan } from "./stages";
import type { Field, Box, Spot } from "./field";
import type { Fx } from "./fx";
import { angleTo, makeRng } from "./util";

export interface OCtx {
  field: Field; fx: Fx; plan: StagePlan; now: number; accent: string; night: boolean;
  hero: { x: number; z: number; y: number; down: boolean };
  mobsNear(x: number, z: number, r: number): number;
  spawnAt(x: number, z: number, rise: boolean): void;
  toast(text: string, color: string): void;
  objLost(what: string): void;
  boom(x: number, z: number, r: number, dmg: number, dig: boolean): void;
  purifyWave(x: number, z: number, r: number): void;
}
interface Thing { x: number; z: number; g: THREE.Group; glowM: THREE.MeshBasicMaterial; t: number }
interface Rift extends Thing { hp: number; max: number; dead: boolean; spawnT: number }
interface Totem extends Thing { charge: number; on: boolean }
interface Ore extends Thing { alive: boolean }
interface Lantern extends Thing { charge: number; lit: boolean }
interface Cage extends Thing { state: "locked" | "opening" | "follow" | "safe"; open: number; sx: number; sz: number; syaw: number; hp: number; ph: number; look: number; fade: number }
interface House extends Thing { hp: number; max: number; r: number; box: Box; alarm: number; down: boolean }
interface Tnt extends Thing { fuse: number; max: number; cut: number; done: boolean }
interface Cart { g: THREE.Group; path: { x: number; z: number }[]; seg: number; u: number; x: number; z: number; yaw: number; hp: number; max: number; stations: number[]; next: number; rolling: boolean; alarm: number; t: number; railMesh: THREE.InstancedMesh | null }

const RING_G = new THREE.RingGeometry(0.92, 1, 48, 1).rotateX(-Math.PI / 2);
const DISC_G = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const SHAFT_G = new THREE.BoxGeometry(0.9, 40, 0.9).translate(0, 20, 0);
const MARK_G = new THREE.OctahedronGeometry(0.55, 0);
const ORE_COLORS = ["#3AF0FF", "#FFD23F", "#7CFF4F", "#FF4A6A", "#C84AFF"];
const _pose = newPose();
const _o = new THREE.Object3D();

export class Objectives {
  kind: PhaseKind | null = null; count = 0; done = 0;
  rifts: Rift[] = []; totems: Totem[] = []; ores: Ore[] = []; lanterns: Lantern[] = []; cages: Cage[] = []; houses: House[] = []; tnts: Tnt[] = [];
  cart: Cart | null = null;
  bell: { x: number; z: number; g: THREE.Group } | null = null;
  /** the defended things the Legion goes for (houses, the cart) — handed to the mobs every frame */
  readonly objs: { x: number; z: number; r: number; hp: number }[] = [];
  private group = new THREE.Group();
  private models = new Map<string, Model>();
  private ringMats: THREE.MeshBasicMaterial[] = [];
  private shaftMat = new THREE.MeshBasicMaterial({ color: "#FFE8A0", transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  private markMat = new THREE.MeshBasicMaterial({ color: "#FFD23F", toneMapped: false });
  private people: RigBatch[] = [];
  private orePool: Spot[] = []; private nextOre = 0; private tntPool: Spot[] = []; private nextTnt = 0;
  private field: Field | null = null;
  constructor(private scene: THREE.Scene, private mats: { lit: THREE.Material }, charMat: THREE.Material) {
    scene.add(this.group);
    for (let i = 0; i < 3; i++) { const b = new RigBatch(heroParts(villagerLook(i * 2 + 1)), 4, charMat, false); b.addTo(scene); this.people.push(b); }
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
    if (this.field) this.removeSolids(this.field);
    for (const c of [...this.group.children]) { this.group.remove(c); c.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm && mm !== this.mats.lit && mm !== this.shaftMat && mm !== this.markMat) mm.dispose(); if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); }); }
    this.ringMats = [];
    this.rifts = []; this.totems = []; this.ores = []; this.lanterns = []; this.cages = []; this.houses = []; this.tnts = []; this.cart = null; this.bell = null; this.kind = null; this.count = 0; this.done = 0;
    this.objs.length = 0;
  }

  /** lay out a phase's job; `done` of them already finished (resuming) */
  setup(ph: Phase, plan: StagePlan, field: Field, done: number, accent: string, seed: number, night: boolean) {
    this.clear();
    this.field = field;
    this.kind = ph.kind; this.count = ph.count; this.done = 0;
    const spots = [...field.spots];
    let s = seed;
    for (let i = spots.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); const t = spots[i]; spots[i] = spots[j]; spots[j] = t; }
    const take = (n: number) => spots.splice(0, Math.min(n, spots.length));
    const r = makeRng(seed);
    switch (ph.kind) {
      case "rifts": {
        const m = this.model(`rift:${field.w.rift}`, () => riftModel(field.w.rift));
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, r() * 6);
          this.marker(g, 6.2);
          const max = Math.round(2500 * plan.hpK * 0.9);
          const dead = this.rifts.length < done;
          if (dead) g.visible = false; else field.addBlight(p.x, p.z, 6, 1);
          this.rifts.push({ x: p.x, z: p.z, g, glowM, t: r() * 6, hp: dead ? 0 : max, max, dead, spawnT: 2 + r() * 3 });
        }
        this.done = Math.min(done, this.rifts.length); this.count = this.rifts.length;
        break;
      }
      case "cleanse": {
        const m = this.model(`totem:${accent}`, () => totemModel("#7CFF8A"));
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, Math.atan2(-p.x, -p.z));
          this.ring(g, 3.6, "#7CFF8A"); this.ring(g, 0.001, "#7CFF8A", true).name = "fill"; this.marker(g, 6.4);
          const on = this.totems.length < done;
          if (!on) field.addBlight(p.x, p.z, 9 + plan.d * 4, 1);
          this.totems.push({ x: p.x, z: p.z, g, glowM, t: 0, charge: on ? 1 : 0, on });
        }
        this.done = Math.min(done, this.totems.length); this.count = this.totems.length;
        break;
      }
      case "ore": {
        this.orePool = take(10); this.nextOre = 0; this.done = Math.min(done, ph.count);
        for (let i = 0; i < 3 && this.done + this.ores.length < this.count; i++) this.addOre(field);
        break;
      }
      case "beacon": {
        const m = this.model("lantern", lanternModel);
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, 0);
          this.ring(g, 4.2, accent); this.ring(g, 0.001, accent, true).name = "fill"; this.marker(g, 6);
          const lit = this.lanterns.length < done;
          this.lanterns.push({ x: p.x, z: p.z, g, glowM, t: 0, charge: lit ? 1 : 0, lit });
        }
        this.done = Math.min(done, this.lanterns.length); this.count = this.lanterns.length;
        break;
      }
      case "rescue": {
        const m = this.model("cage", cageModel);
        const ev = take(1)[0] ?? { x: 0, z: 22 };
        const em = this.model(`bell:${accent}`, () => bellModel(accent));
        const eg = this.thing(em, ev.x, ev.z, 0).g; this.marker(eg, 5.4);
        this.bell = { x: ev.x, z: ev.z, g: eg };
        for (const p of take(ph.count)) {
          const { g, glowM } = this.thing(m, p.x, p.z, r() * 6);
          this.marker(g, 4);
          const safe = this.cages.length < done;
          if (safe) g.visible = false;
          this.cages.push({ x: p.x, z: p.z, g, glowM, t: 0, state: safe ? "safe" : "locked", open: 0, sx: p.x, sz: p.z, syaw: 0, hp: 1, ph: 0, look: this.cages.length % 3, fade: safe ? 1 : 0 });
        }
        this.done = Math.min(done, this.cages.length); this.count = this.cages.length;
        break;
      }
      case "village": {
        // three or four houses round the middle, facing in
        const n = plan.d > 0.4 ? 4 : 3, R = 9;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.4, x = Math.sin(a) * R, z = Math.cos(a) * R;
          const m = this.model(`house:${i}:${night}`, () => houseModel(i, night));
          const { g, glowM } = this.thing(m, x, z, a + Math.PI);
          const max = Math.round((3600 + plan.d * 6400));
          const box: Box = { x0: x - 2.6, z0: z - 2.6, x1: x + 2.6, z1: z + 2.6, h: 4, soft: false };
          field.addSolid(box);
          this.houses.push({ x, z, g, glowM, t: 0, hp: max, max, r: 3, box, alarm: 0, down: false });
        }
        break;
      }
      case "cart": {
        // a winding track across the valley with a station at the end of each leg
        const legs = ph.count, path: { x: number; z: number }[] = [];
        const z0 = (r() - 0.5) * 20;
        path.push({ x: -36, z: z0 });
        for (let i = 0; i < legs; i++) {
          const x1 = -36 + ((i + 1) / legs) * 72, zz = (r() - 0.5) * 50;
          const prev = path[path.length - 1];
          path.push({ x: (prev.x + x1) / 2, z: prev.z }); path.push({ x: (prev.x + x1) / 2, z: zz }); path.push({ x: x1, z: zz });
        }
        const stations = []; for (let i = 0; i < legs; i++) stations.push(3 + i * 3);
        const cm = this.model(`cart:${accent}`, () => cartModel(accent));
        const { g } = this.thing(cm, path[0].x, path[0].z, Math.PI / 2);
        this.marker(g, 3.4);
        const rm = railModel();
        let total = 0; for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
        const rails = new THREE.InstancedMesh(rm.lit, this.mats.lit, Math.ceil(total) + 8); rails.receiveShadow = true;
        let k = 0;
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i], L = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z);
          for (let t = 0; t < L; t += 1) { _o.position.set(a.x + (b.x - a.x) * (t / L), 0.0, a.z + (b.z - a.z) * (t / L)); _o.rotation.set(0, yaw, 0); _o.scale.setScalar(1); _o.updateMatrix(); rails.setMatrixAt(k++, _o.matrix); }
        }
        rails.count = k; this.group.add(rails);
        // stations: a flag at the end of each leg
        for (let i = 0; i < legs; i++) { const p = path[stations[i]]; const { g: sg } = this.thing(this.model("lantern", lanternModel), p.x + 2, p.z + 2, 0, 0.8); this.ring(sg, 2.5, accent); }
        const max = Math.round(3600 + plan.d * 6000);
        // resume: start from the station reached
        const from = Math.min(done, legs - 1), seg = from > 0 ? stations[from - 1] : 0;
        this.cart = { g, path, seg, u: 0, x: path[seg].x, z: path[seg].z, yaw: 0, hp: max, max, stations, next: from, rolling: false, alarm: 0, t: 0, railMesh: rails };
        this.done = from; this.count = legs;
        break;
      }
      case "tnt": {
        this.tntPool = take(12); this.nextTnt = 0; this.done = Math.min(done, ph.count);
        for (let i = 0; i < 3 && this.done + this.tnts.length < this.count; i++) this.addTnt(plan);
        break;
      }
      default: break;
    }
    this.syncObjs();
  }
  private addOre(field: Field) {
    const p = this.orePool[this.nextOre++ % Math.max(1, this.orePool.length)] ?? { x: (Math.random() - 0.5) * 50, z: (Math.random() - 0.5) * 50 };
    const off = { x: p.x + (Math.random() - 0.5) * 3, z: p.z + (Math.random() - 0.5) * 3 };
    if (field.hitsBox(off.x, off.z, 1)) { off.x = p.x; off.z = p.z; }
    const c = ORE_COLORS[this.nextOre % ORE_COLORS.length];
    const m = this.model(`ore:${c}`, () => oreModel(c));
    const { g, glowM } = this.thing(m, off.x, off.z, Math.random() * 6, 1.3);
    const shaft = new THREE.Mesh(SHAFT_G, this.shaftMat); g.add(shaft);
    this.marker(g, 2.4);
    this.ores.push({ x: off.x, z: off.z, g, glowM, t: Math.random() * 6, alive: true });
  }
  private addTnt(plan: StagePlan) {
    const p = this.tntPool[this.nextTnt++ % Math.max(1, this.tntPool.length)] ?? { x: (Math.random() - 0.5) * 50, z: (Math.random() - 0.5) * 50 };
    const m = this.model("tnt", tntModel);
    const { g, glowM } = this.thing(m, p.x, p.z, Math.random() * 6);
    this.ring(g, 2.2, "#FF5A3A"); this.ring(g, 0.001, "#FF5A3A", true).name = "fill"; this.marker(g, 2.6);
    const max = 75 - plan.d * 25 + Math.random() * 15;
    this.tnts.push({ x: p.x, z: p.z, g, glowM, t: 0, fuse: max, max, cut: 0, done: false });
  }
  /** houses and the cart come out of the walk grid when the phase is over */
  removeSolids(field: Field) { for (const h of this.houses) field.removeSolid(h.box); }
  private syncObjs() {
    const o = this.objs; o.length = 0;
    for (const h of this.houses) o.push({ x: h.x, z: h.z, r: h.r, hp: h.hp });
    if (this.cart) o.push({ x: this.cart.x, z: this.cart.z, r: 1.4, hp: this.cart.hp });
  }

  complete() {
    const k = this.kind;
    if (k === "village") return false;
    return k !== null && k !== "waves" && k !== "smash" && k !== "champ" && k !== "boss" && this.done >= this.count;
  }
  /** where to point the player: the unfinished jobs */
  targets(out: { x: number; z: number }[]) {
    out.length = 0;
    for (const t of this.totems) if (!t.on) out.push(t);
    for (const n of this.rifts) if (!n.dead) out.push(n);
    for (const c of this.ores) if (c.alive) out.push(c);
    for (const b of this.lanterns) if (!b.lit) out.push(b);
    for (const t of this.tnts) if (!t.done) out.push(t);
    const following = this.cages.some((c) => c.state === "follow");
    if (following && this.bell) out.push(this.bell);
    for (const c of this.cages) if (c.state === "locked" || c.state === "opening") out.push(c);
    for (const h of this.houses) if (!h.down) out.push(h);
    if (this.cart) out.push(this.cart);
    return out;
  }
  /** a hit on a house or the cart (i: index into objs) */
  hurtObj(i: number, dmg: number, c: OCtx) {
    if (i < this.houses.length) {
      const h = this.houses[i]; if (h.down) return;
      h.hp -= dmg;
      if (h.alarm <= 0) { sfxAt("alarm", h.x, 2, h.z, { gain: 0.6 }); h.alarm = 3; }
      if (Math.random() < 0.3) c.fx.chunks(h.x + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, h.z + (Math.random() - 0.5) * 3, 3, "#C8A070", 3, 0.15);
      if (h.hp <= 0) {
        h.hp = 0; h.down = true; h.g.scale.set(1, 0.45, 1); c.fx.blast(h.x, 2, h.z, 2.2); c.fx.chunks(h.x, 2, h.z, 40, "#C8A070", 7, 0.22); sfx("objDown");
        c.field.removeSolid(h.box);
        const left = this.houses.filter((x) => !x.down).length;
        if (left === 0) c.objLost("The whole village");
        else c.toast(`A house fell! ${left} left standing`, "#FF5A3A");
      }
      this.syncObjs();
      return;
    }
    const k = this.cart; if (!k || k.hp <= 0) return;
    k.hp -= dmg;
    if (k.alarm <= 0) { sfxAt("alarm", k.x, 1.5, k.z, { gain: 0.6 }); k.alarm = 3; }
    if (Math.random() < 0.3) c.fx.spark(k.x + (Math.random() - 0.5) * 1.5, 1.3, k.z + (Math.random() - 0.5) * 1.5, 4, "#FFD27A", 4);
    if (k.hp <= 0) { k.hp = 0; c.fx.blast(k.x, 1.2, k.z, 2); sfx("objDown"); c.objLost("The minecart"); }
    this.syncObjs();
  }
  defendInfo(): { name: string; hp: number } | null {
    if (this.houses.length) { let hp = 0, max = 0; for (const h of this.houses) { hp += h.hp; max += h.max; } return { name: `Village · ${this.houses.filter((h) => !h.down).length}/${this.houses.length} houses`, hp: hp / Math.max(1, max) }; }
    if (this.cart) return { name: `Minecart · station ${Math.min(this.cart.next + 1, this.cart.stations.length)}/${this.cart.stations.length}`, hp: this.cart.hp / this.cart.max };
    return null;
  }
  private near = { x: 0, z: 0 };
  survivorNear(x: number, z: number, r: number) { for (const c of this.cages) if (c.state === "follow" && Math.abs(c.sx - x) < r && Math.abs(c.sz - z) < r) { this.near.x = c.sx; this.near.z = c.sz; return this.near; } return null; }
  hurtSurvivor(x: number, z: number, dmg: number, c: OCtx) {
    for (const s of this.cages) {
      if (s.state !== "follow" || Math.abs(s.sx - x) > 0.6 || Math.abs(s.sz - z) > 0.6) continue;
      s.hp -= dmg / 160;
      c.fx.chunks(s.sx, 1.2, s.sz, 3, "#E8343A", 2, 0.1);
      if (s.hp <= 0) { s.state = "locked"; s.open = 0; s.hp = 1; s.sx = s.x; s.sz = s.z; c.toast("A villager was lost — they ran back to their cage!", "#FF5A3A"); sfx("objDown", { gain: 0.6 }); }
      return;
    }
  }
  /** shots and blasts on Rift crystals */
  rayRift(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number): Rift | null {
    let best: Rift | null = null, bt = maxD;
    for (const n of this.rifts) { if (n.dead) continue; const t = rayS(ox, oy, oz, dx, dy, dz, n.x, 2.2, n.z, 1.6); if (t > 0 && t < bt) { bt = t; best = n; } }
    return best;
  }
  hitRift(n: Rift, dmg: number, c: OCtx) {
    if (n.dead) return;
    n.hp -= dmg; n.t += 0.4;
    if (Math.random() < 0.25) sfxAt("riftHit", n.x, 2, n.z);
    if (n.hp <= 0) {
      n.dead = true; n.g.visible = false; this.done++;
      c.fx.blast(n.x, 2, n.z, 2.4, c.field.w.rift); c.fx.burst(n.x, 2.4, n.z, 40, "#342848", c.field.w.rift, 9, 0, 0);
      sfxAt("riftSeal", n.x, 1, n.z, { gain: 1.3 });
      c.purifyWave(n.x, n.z, 9);
      c.toast(`Rift sealed! ${this.done}/${this.count}`, "#C84AFF");
    }
  }
  blastRifts(x: number, z: number, r: number, dmg: number, c: OCtx) { for (const n of this.rifts) if (!n.dead && Math.hypot(n.x - x, n.z - z) < r + 2) this.hitRift(n, dmg, c); }
  /** a carried-over phase ending: unfinished TNT and the cart stop */
  get cartPos() { return this.cart; }

  // ---------------------------------------------------------------- per frame
  update(dt: number, c: OCtx) {
    const h = c.hero;
    for (const n of this.rifts) {
      if (n.dead) continue;
      n.t += dt; const pul = 1 + Math.sin(n.t * 3) * 0.04 + (n.hp / n.max) * 0.06;
      n.g.scale.set(pul, 1 + Math.sin(n.t * 3 + 1) * 0.05, pul); n.g.rotation.y += dt * 0.4;
      n.glowM.color.setRGB(0.8 + Math.sin(n.t * 5) * 0.2, 0.8, 0.8 + Math.cos(n.t * 4) * 0.2);
      n.spawnT -= dt;
      if (n.spawnT <= 0) { n.spawnT = (7 - c.plan.d * 3) * (0.8 + Math.random() * 0.4); const a = Math.random() * Math.PI * 2; c.spawnAt(n.x + Math.cos(a) * 3.2, n.z + Math.sin(a) * 3.2, true); }
      if (Math.random() < dt * 2) c.field.addBlight(n.x, n.z, 5, 0.25);
    }
    for (const g of this.totems) {
      g.t += dt;
      const fill = g.g.getObjectByName("fill"), mark = g.g.getObjectByName("mark");
      if (g.on) { g.glowM.color.setRGB(1, 1, 1); if (mark) mark.visible = false; if (Math.random() < dt * 6) c.fx.bloom(g.x, g.z, 1); continue; }
      g.glowM.color.setRGB(0.25 + Math.sin(g.t * 4) * 0.1, 0.25, 0.3);
      const near = !h.down && Math.hypot(h.x - g.x, h.z - g.z) < 3.6;
      const crowd = c.mobsNear(g.x, g.z, 3.6);
      if (near && crowd === 0) {
        if (g.charge === 0) sfxAt("totemStart", g.x, 1, g.z);
        g.charge = Math.min(1, g.charge + dt / (30 + c.plan.d * 20));
        if (Math.random() < dt * 8) c.fx.bloom(g.x, g.z, 1);
      } else g.charge = Math.max(0, g.charge - dt * (crowd ? 0.02 : 0.008));
      if (fill) fill.scale.setScalar(Math.max(0.001, g.charge * 3.6));
      if (g.charge >= 1) {
        g.on = true; this.done++;
        sfxAt("totemOn", g.x, 1, g.z, { gain: 1.3 }); c.fx.ring(g.x, g.z, 9, "#7CFF8A", 0.8); c.fx.spark(g.x, 4.6, g.z, 30, "#E8FFB0", 7);
        c.purifyWave(g.x, g.z, 16);
        c.toast(`Totem lit — the land is healing! ${this.done}/${this.count}`, "#7CFF8A");
      }
    }
    for (let i = this.ores.length - 1; i >= 0; i--) {
      const k = this.ores[i]; k.t += dt;
      k.g.position.y = Math.abs(Math.sin(k.t * 2)) * 0.15; k.g.rotation.y += dt * 0.8;
      if (!h.down && Math.hypot(h.x - k.x, h.z - k.z) < 1.9 && h.y < 1.5) {
        k.alive = false; this.group.remove(k.g); k.glowM.dispose(); this.ores.splice(i, 1); this.done++;
        sfx("grab"); c.fx.spark(k.x, 1, k.z, 18, "#FFD23F", 5);
        c.toast(`Ore mined ${this.done}/${this.count}`, "#FFD23F");
        if (this.done + this.ores.length < this.count) this.addOre(c.field);
      }
    }
    for (const b of this.lanterns) {
      b.t += dt;
      const fill = b.g.getObjectByName("fill"), mark = b.g.getObjectByName("mark");
      if (b.lit) { b.glowM.color.setRGB(1, 1, 1); if (mark) mark.visible = false; if (Math.random() < dt * 10) c.fx.flame(b.x, 4.2, b.z, 0.25); continue; }
      b.glowM.color.setRGB(0.25, 0.22, 0.2);
      const near = !h.down && Math.hypot(h.x - b.x, h.z - b.z) < 4.2;
      const crowd = c.mobsNear(b.x, b.z, 4.2);
      if (near && crowd === 0) b.charge = Math.min(1, b.charge + dt / (32 + c.plan.d * 18));
      else b.charge = Math.max(0, b.charge - dt * 0.01);
      if (fill) fill.scale.setScalar(Math.max(0.001, b.charge * 4.2));
      if (b.charge >= 1) {
        b.lit = true; this.done++;
        sfxAt("lantern", b.x, 3, b.z, { gain: 1.3 }); c.fx.blast(b.x, 4.2, b.z, 0.6, "#FFD27A"); c.fx.ring(b.x, b.z, 8, c.accent, 0.7);
        c.purifyWave(b.x, b.z, 8);
        c.toast(`Lantern lit! ${this.done}/${this.count}`, "#FFD27A");
      }
    }
    // TNT: fuses burn down; stand by one to cut it
    for (const t of this.tnts) {
      if (t.done) continue;
      t.t += dt; t.fuse -= dt;
      const fill = t.g.getObjectByName("fill");
      if (Math.random() < dt * 14) c.fx.spark(t.x, 1.6, t.z, 1, "#FFD23F", 2);
      if (Math.floor(t.fuse) !== Math.floor(t.fuse + dt) && t.fuse < 10) sfxAt("tntTick", t.x, 1, t.z, { rate: 1 + (10 - t.fuse) * 0.05 });
      const near = !h.down && Math.hypot(h.x - t.x, h.z - t.z) < 2.2;
      if (near) { t.cut += dt / 4.5; if (Math.random() < dt * 10) c.fx.spark(t.x, 1.3, t.z, 1, "#FFFFFF", 3); } else t.cut = Math.max(0, t.cut - dt * 0.5);
      if (fill) fill.scale.setScalar(Math.max(0.001, t.cut * 2.2));
      t.glowM.color.setRGB(1, 0.6 + Math.sin(t.t * (t.fuse < 10 ? 18 : 6)) * 0.4, 0.4);
      if (t.cut >= 1) {
        t.done = true; t.g.visible = false; this.done++;
        sfx("defuse"); c.fx.spark(t.x, 1.2, t.z, 20, "#FFFFFF", 4);
        c.toast(`TNT defused! ${this.done}/${this.count}`, "#FFD23F");
      } else if (t.fuse <= 0) {
        t.done = true; t.g.visible = false;
        c.boom(t.x, t.z, 5.5, 90 * c.plan.dmgK, true); c.field.addBlight(t.x, t.z, 7, 1);
        c.toast("The TNT blew! The Legion plants another…", "#FF5A3A");
      } else continue;
      if (this.done + this.tnts.filter((x) => !x.done).length < this.count) this.addTnt(c.plan);
    }
    // the minecart rolls while you're near it and it's clear
    const k = this.cart;
    if (k && k.hp > 0 && k.next < k.stations.length) {
      k.t += dt; k.alarm -= dt;
      const near = !h.down && Math.hypot(h.x - k.x, h.z - k.z) < 9, crowd = c.mobsNear(k.x, k.z, 3.2);
      // it rolls while you're with it — slowly when the Legion is on it, at full speed when it's clear
      const roll = near;
      if (roll && !k.rolling) sfxAt("cartRoll", k.x, 1, k.z);
      k.rolling = roll;
      if (roll) {
        let left = (2.0 + c.plan.d * 0.3) * (crowd === 0 ? 1 : crowd < 3 ? 0.45 : 0.2) * dt;
        while (left > 0 && k.seg < k.path.length - 1) {
          const a = k.path[k.seg], b = k.path[k.seg + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
          const rem = (1 - k.u) * L;
          if (left < rem) { k.u += left / L; left = 0; }
          else { left -= rem; k.seg++; k.u = 0; if (k.seg === k.stations[k.next]) { k.next++; this.done++; sfx("cartArrive"); c.fx.ring(b.x, b.z, 6, c.accent, 0.7); c.purifyWave(b.x, b.z, 8); c.toast(k.next >= k.stations.length ? "The minecart made it to the depot!" : `Station ${k.next} reached! ${k.next}/${k.stations.length}`, c.accent); if (k.next >= k.stations.length) break; left = 0; } }
        }
        if (Math.random() < dt * 4) c.fx.puff(k.x, 1.6, k.z, 0.25, 0.4);
      }
      const a = k.path[Math.min(k.seg, k.path.length - 1)], b = k.path[Math.min(k.seg + 1, k.path.length - 1)];
      k.x = a.x + (b.x - a.x) * k.u; k.z = a.z + (b.z - a.z) * k.u;
      if (b !== a) k.yaw += angleTo(k.yaw, Math.atan2(b.x - a.x, b.z - a.z)) * Math.min(1, dt * 6);
      k.g.position.set(k.x, Math.abs(Math.sin(k.t * 14)) * (roll ? 0.04 : 0), k.z); k.g.rotation.y = k.yaw;
      const mark = k.g.getObjectByName("mark"); if (mark) mark.visible = !near;
      this.syncObjs();
    }
    // houses smoke and burn when hurt
    for (const hs of this.houses) { hs.alarm -= dt; if (!hs.down && hs.alarm < -4 && hs.hp < hs.max) hs.hp = Math.min(hs.max, hs.hp + hs.max * 0.01 * dt); if (!hs.down && hs.hp < hs.max * 0.4 && Math.random() < dt * 4) c.fx.flame(hs.x + (Math.random() - 0.5) * 2, 3.6, hs.z + (Math.random() - 0.5) * 2, 0.5); if (hs.down && Math.random() < dt * 2) c.fx.puff(hs.x, 2, hs.z, 0.6, 0.25); }
    // villagers
    let followers = 0;
    for (const s of this.cages) {
      s.t += dt;
      if (s.state === "locked" || s.state === "opening") {
        const near = !h.down && Math.hypot(h.x - s.x, h.z - s.z) < 2.6;
        if (near) { s.state = "opening"; s.open += dt / 2.6; if (Math.random() < dt * 5) c.fx.spark(s.x, 1.5, s.z, 2, "#FFD23F", 3); }
        else { s.state = "locked"; s.open = Math.max(0, s.open - dt); }
        if (s.open >= 1) { s.state = "follow"; s.hp = 1; s.sx = s.x; s.sz = s.z + 1.6; sfxAt("free", s.x, 1, s.z, { gain: 1.2 }); c.toast("Villager freed! Walk them to the bell", "#5AB8FF"); }
      } else if (s.state === "follow") {
        const kk = followers++, back = 1.8 + kk * 1.3;
        const ang = Math.atan2(h.x - s.sx, h.z - s.sz);
        const tx = h.x - Math.sin(ang) * back, tz = h.z - Math.cos(ang) * back;
        const dx = tx - s.sx, dz = tz - s.sz, d = Math.hypot(dx, dz);
        const sp = d > 0.4 ? Math.min(6.4, d * 2.5) : 0;
        if (d > 0.01) { s.sx += dx / d * sp * dt; s.sz += dz / d * sp * dt; }
        const p = { x: s.sx, z: s.sz }; c.field.collide(p, 0.38, true); s.sx = p.x; s.sz = p.z;
        if (sp > 0.2) s.syaw += angleTo(s.syaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
        s.ph += dt * sp * 1.6;
        if (this.bell && Math.hypot(s.sx - this.bell.x, s.sz - this.bell.z) < 3.6) {
          s.state = "safe"; s.fade = 0; this.done++; sfx("bell"); c.fx.spark(s.sx, 1.5, s.sz, 30, "#5AB8FF", 6); c.fx.ring(s.sx, s.sz, 5, "#5AB8FF", 0.6);
          c.toast(`Villager safe! ${this.done}/${this.count}`, "#5AB8FF");
        }
      } else if (s.state === "safe" && s.fade < 1) s.fade += dt;
      s.g.visible = s.state !== "safe";
      const mark = s.g.getObjectByName("mark"); if (mark) mark.visible = s.state === "locked" || s.state === "opening";
    }
    if (this.bell) { const m = this.bell.g.getObjectByName("mark"); if (m) m.visible = followers > 0; if (Math.random() < dt * 3) c.fx.spark(this.bell.x, 2.2, this.bell.z, 1, "#FFE07A", 2); }
    for (const o of this.group.children) { const m = o.getObjectByName("mark"); if (m) { m.rotation.y = c.now * 2.4; } }
  }
  /** villagers are drawn with the people rigs */
  draw(blobs: Blobs, now: number) {
    for (const b of this.people) b.begin();
    for (const s of this.cages) {
      if (s.state === "safe" && s.fade >= 1) continue;
      const p = _pose; poseReset(p);
      const inCage = s.state === "locked" || s.state === "opening";
      p.x = inCage ? s.x : s.sx; p.z = inCage ? s.z : s.sz; p.y = 0; p.yaw = inCage ? Math.sin(now * 0.7 + s.look) * 0.8 : s.syaw; p.s = 0.92;
      if (inCage) { p.aLx = -2.4 + Math.sin(now * 6 + s.look) * 0.4; p.aRx = -2.4 - Math.sin(now * 6 + s.look) * 0.4; p.aLz = 0.3; p.aRz = 0.3; }
      else if (s.state === "safe") poseCheer(p, now);
      else poseRun(p, s.ph, 0.9);
      this.people[s.look].add(p);
      blobs.add(p.x, p.z, 0.45);
    }
    for (const b of this.people) b.end();
  }
  dispose() { this.clear(); for (const b of this.people) b.dispose(); this.shaftMat.dispose(); this.markMat.dispose(); for (const m of this.models.values()) { m.lit.dispose(); m.glow.dispose(); } this.group.removeFromParent(); }
}
