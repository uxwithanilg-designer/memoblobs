// Emberwood Nights — wheels. Your rides wait by the camp: a quad bike, a dirt bike and an open jeep, each built from
// voxels with spinning wheels, bouncing suspension and headlights that come on at night. Hop on and the camera drops
// behind you: throttle and steer with the stick or WASD, ram the creatures of the night (the heavier the ride, the
// harder the hit) and keep shooting while you drive. The Ashen raiders ride too — torch-lit bikes that circle the camp
// throwing firebombs and pickup trucks that roar in, dump their cultists and drive on. Shoot a ride to pieces and it
// goes up in a real blast: a fireball, wheels and panels flying, a shockwave that throws the creatures round it, and a
// burning wreck that smokes for a while. Your own rides can be wrecked too (you're thrown clear); they come back later.
import * as THREE from "three";
import type { Arena } from "./arena";
import type { Fx } from "./fx";
import type { Zombie } from "./horde";
import { rayS } from "./horde";
import { Vox } from "./vox";
import { sfxAt } from "./sound";
import { angleTo, clamp, damp } from "./util";

export type RideKind = "quad" | "bike" | "jeep";
export type RaiderKind = "rbike" | "rtruck";
type Kind = RideKind | RaiderKind;
interface Spec { name: string; icon: string; speed: number; acc: number; turn: number; r: number; hp: number; ram: number; seat: [number, number]; wheels: [number, number, number, number][] }
export const RIDES: Record<Kind, Spec> = {
  quad: { name: "Quad Bike", icon: "🏍️", speed: 21, acc: 16, turn: 2.5, r: 1.05, hp: 900, ram: 30, seat: [0.95, -0.2], wheels: [[-0.72, 0.42, 0.72, 0.42], [0.72, 0.42, 0.72, 0.42], [-0.72, 0.42, -0.72, 0.42], [0.72, 0.42, -0.72, 0.42]] },
  bike: { name: "Dirt Bike", icon: "🏍️", speed: 27, acc: 20, turn: 2.9, r: 0.8, hp: 600, ram: 22, seat: [1.0, -0.15], wheels: [[0, 0.42, 0.95, 0.42], [0, 0.42, -0.85, 0.42]] },
  jeep: { name: "Ranger Jeep", icon: "🚙", speed: 19, acc: 12, turn: 2.0, r: 1.45, hp: 1800, ram: 46, seat: [1.05, -0.35], wheels: [[-0.95, 0.5, 1.25, 0.5], [0.95, 0.5, 1.25, 0.5], [-0.95, 0.5, -1.2, 0.5], [0.95, 0.5, -1.2, 0.5]] },
  rbike: { name: "Ashen Rider", icon: "🔥", speed: 15, acc: 12, turn: 2.4, r: 0.9, hp: 520, ram: 0, seat: [1.0, -0.1], wheels: [[0, 0.42, 0.95, 0.42], [0, 0.42, -0.85, 0.42]] },
  rtruck: { name: "Ashen Hauler", icon: "🚚", speed: 12, acc: 7, turn: 1.4, r: 1.6, hp: 1700, ram: 0, seat: [1.3, 0.5], wheels: [[-1.0, 0.55, 1.5, 0.55], [1.0, 0.55, 1.5, 0.55], [-1.0, 0.55, -1.4, 0.55], [1.0, 0.55, -1.4, 0.55]] },
};

function wheelGeo(r: number): THREE.BufferGeometry {
  const v = new Vox(), w = 0.22;
  v.box(-w, -r, -r * 0.55, w, r, r * 0.55, "#1E1E22"); v.box(-w, -r * 0.55, -r, w, r * 0.55, r, "#1E1E22");
  v.box(-w - 0.02, -r * 0.35, -r * 0.35, w + 0.02, r * 0.35, r * 0.35, "#8A8A96");
  v.box(-w - 0.03, -r * 0.9, -0.06, w + 0.03, -r * 0.7, 0.06, "#2E2E34");
  return v.geometry();
}
/** a hooded raider sitting on a ride */
function rider(v: Vox, g: Vox, x: number, y: number, z: number) {
  v.box(x - 0.28, y, z - 0.18, x + 0.28, y + 0.62, z + 0.18, "#3A2E2A"); v.box(x - 0.24, y + 0.6, z - 0.2, x + 0.24, y + 1.0, z + 0.2, "#2A2224");
  v.box(x - 0.27, y + 0.62, z - 0.24, x + 0.27, y + 1.08, z + 0.1, "#4A3A30"); g.box(x - 0.15, y + 0.78, z + 0.19, x - 0.05, y + 0.84, z + 0.22, "#FF5A2A"); g.box(x + 0.05, y + 0.78, z + 0.19, x + 0.15, y + 0.84, z + 0.22, "#FF5A2A");
  v.box(x - 0.42, y + 0.35, z, x - 0.28, y + 0.5, z + 0.55, "#3A2E2A"); v.box(x + 0.28, y + 0.35, z, x + 0.42, y + 0.5, z + 0.55, "#3A2E2A");
}
function bodyGeo(kind: Kind): { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const v = new Vox(), g = new Vox();
  switch (kind) {
    case "quad": {
      v.box(-0.55, 0.45, -0.95, 0.55, 0.8, 0.95, "#D8402A", { ao: 0.2 }); v.box(-0.75, 0.7, 0.55, 0.75, 0.82, 1.15, "#2A2A30"); v.box(-0.75, 0.7, -1.15, 0.75, 0.82, -0.55, "#2A2A30");
      v.box(-0.3, 0.8, -0.55, 0.3, 1.0, 0.2, "#1E1E22"); v.box(-0.32, 0.8, 0.2, 0.32, 1.1, 0.6, "#E8502E");
      v.box(-0.04, 1.0, 0.55, 0.04, 1.35, 0.65, "#3A3A40"); v.box(-0.5, 1.3, 0.55, 0.5, 1.38, 0.65, "#3A3A40");
      g.box(-0.35, 0.62, 0.96, -0.15, 0.78, 1.0, "#FFF4C0"); g.box(0.15, 0.62, 0.96, 0.35, 0.78, 1.0, "#FFF4C0"); g.box(-0.3, 0.5, -0.99, 0.3, 0.6, -0.95, "#FF2A2A");
      v.box(-0.55, 0.85, -1.15, 0.55, 1.05, -0.75, "#6A5A3A");
      break;
    }
    case "bike": case "rbike": {
      const c = kind === "bike" ? "#FF8A1A" : "#3A2E2A", c2 = kind === "bike" ? "#F2F2F2" : "#5A3A22";
      v.box(-0.12, 0.55, -0.7, 0.12, 0.75, 0.8, "#2A2A30"); v.box(-0.2, 0.8, 0.0, 0.2, 1.1, 0.6, c, { ao: 0.2 }); v.box(-0.16, 0.85, -0.7, 0.16, 1.0, 0.0, "#1E1E22");
      v.box(-0.16, 0.9, 0.75, 0.16, 1.2, 1.05, c2); v.box(-0.05, 0.6, 0.85, 0.05, 1.3, 0.95, "#8A8A96"); v.box(-0.45, 1.28, 0.8, 0.45, 1.35, 0.9, "#3A3A40");
      v.box(-0.12, 0.7, -1.1, 0.12, 0.85, -0.7, c2);
      g.box(-0.1, 1.0, 1.04, 0.1, 1.15, 1.08, kind === "bike" ? "#FFF4C0" : "#FF6A2A");
      if (kind === "rbike") { rider(v, g, 0, 0.95, -0.2); v.box(0.45, 1.1, -0.6, 0.55, 2.1, -0.5, "#4A3A2A"); g.box(0.4, 2.1, -0.65, 0.6, 2.4, -0.45, "#FFB03A"); v.box(-0.2, 1.0, -0.95, 0.2, 1.3, -0.7, "#6A2A1A"); }
      break;
    }
    case "jeep": {
      v.box(-1.05, 0.55, -1.9, 1.05, 1.15, 1.95, "#4A6A3A", { ao: 0.2 }); v.box(-1.05, 1.15, 0.7, 1.05, 1.25, 1.95, "#3E5C30");
      v.box(-1.0, 1.15, 0.6, 1.0, 1.75, 0.7, "#2A3A2A"); v.box(-0.95, 1.2, 0.64, 0.95, 1.7, 0.68, "#9AD8F0");
      v.box(-1.05, 1.15, -1.9, -0.95, 2.1, -1.8, "#2A2A30"); v.box(0.95, 1.15, -1.9, 1.05, 2.1, -1.8, "#2A2A30"); v.box(-1.05, 2.0, -1.9, 1.05, 2.1, -1.8, "#2A2A30");
      v.box(-0.85, 1.15, -0.6, -0.1, 1.55, -0.1, "#3A2E28"); v.box(0.1, 1.15, -0.6, 0.85, 1.55, -0.1, "#3A2E28");
      v.box(-0.4, 0.7, -2.05, 0.4, 1.5, -1.9, "#1E1E22"); v.box(-1.1, 0.5, 1.9, 1.1, 0.75, 2.05, "#2A2A30");
      g.box(-0.85, 0.85, 1.95, -0.55, 1.05, 2.0, "#FFF4C0"); g.box(0.55, 0.85, 1.95, 0.85, 1.05, 2.0, "#FFF4C0"); g.box(-1.0, 0.8, -1.96, -0.75, 0.95, -1.92, "#FF2A2A"); g.box(0.75, 0.8, -1.96, 1.0, 0.95, -1.92, "#FF2A2A");
      break;
    }
    case "rtruck": {
      v.box(-1.15, 0.6, -2.2, 1.15, 1.3, 2.3, "#6A3A2A", { ao: 0.2 }); v.box(-1.1, 1.3, 0.6, 1.1, 2.3, 1.7, "#5A2E22"); v.box(-1.0, 1.5, 1.68, 1.0, 2.1, 1.72, "#2A3A44");
      v.box(-1.2, 1.3, -2.2, -1.05, 2.0, 0.55, "#4A3A30"); v.box(1.05, 1.3, -2.2, 1.2, 2.0, 0.55, "#4A3A30"); v.box(-1.2, 1.3, -2.25, 1.2, 2.0, -2.1, "#4A3A30");
      for (let i = 0; i < 4; i++) v.box(-1.2 + i * 0.75, 2.0, -2.2, -1.1 + i * 0.75, 2.7, 0.5, "#3A3A40");
      v.box(-1.2, 0.5, 2.25, 1.2, 0.85, 2.45, "#3A3A40"); for (let i = 0; i < 5; i++) v.box(-1.0 + i * 0.5, 0.5, 2.45, -0.85 + i * 0.5, 0.9, 2.7, "#8A8A96");
      v.box(-0.95, 2.3, 1.2, -0.8, 3.0, 1.35, "#4A3A2A"); g.box(-1.02, 3.0, 1.12, -0.73, 3.4, 1.43, "#FFB03A"); v.box(0.8, 2.3, 1.2, 0.95, 3.0, 1.35, "#4A3A2A"); g.box(0.73, 3.0, 1.12, 1.02, 3.4, 1.43, "#FFB03A");
      g.box(-0.95, 0.9, 2.3, -0.65, 1.1, 2.35, "#FF8A3A"); g.box(0.65, 0.9, 2.3, 0.95, 1.1, 2.35, "#FF8A3A");
      rider(v, g, -0.5, 1.3, 1.0);
      v.box(-0.6, 1.3, -1.6, 0.6, 1.9, -0.6, "#7A5A3A"); g.box(-0.2, 1.9, -1.3, 0.2, 2.1, -0.9, "#FF6A2A");
      break;
    }
  }
  return { lit: v.geometry(), glow: g.geometry() };
}

export interface Ride {
  kind: Kind; spec: Spec; g: THREE.Group; wheels: THREE.Mesh[]; lit: THREE.Mesh;
  x: number; z: number; yaw: number; speed: number; vy: number; bounce: number; spin: number; hp: number; max: number; alive: boolean;
  burn: number; respawn: number; px: number; pz: number; pyaw: number; hit: number;
  // raiders only
  state: "in" | "circle" | "unload" | "charge"; t: number; orbit: number; throwT: number; unloaded: boolean; slot: number;
}
export interface VCtx {
  arena: Arena; fx: Fx; now: number; night: number; hpK: number; dmgK: number;
  hero: { x: number; y: number; z: number; down: boolean };
  zombies: Zombie[];
  ramZombie(z: Zombie, dmg: number, dx: number, dz: number): void;
  hurtHero(dmg: number, fx: number, fz: number, big: boolean): void;
  explode(x: number, y: number, z: number, r: number, dmg: number, player: boolean): void;
  throwBomb(x: number, y: number, z: number, tx: number, tz: number): void;
  unload(x: number, z: number, n: number): void;
  raiderDown(r: Ride): void;
  rideWrecked(r: Ride): void;
}

const CHAR = "#2A2422";
export class Garage {
  readonly rides: Ride[] = []; readonly raiders: Ride[] = [];
  riding: Ride | null = null;
  private geos = new Map<Kind, { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry; wheel: THREE.BufferGeometry }>();
  private group = new THREE.Group();
  private charM: THREE.MeshLambertMaterial;
  private _d = { x: 0, z: 0 };
  input = { throttle: 0, steer: 0 };
  constructor(private scene: THREE.Scene, private mats: { lit: THREE.Material; glow: THREE.Material }, private shadows: boolean) {
    this.charM = new THREE.MeshLambertMaterial({ color: CHAR }); scene.add(this.group);
  }
  private build(kind: Kind): Ride {
    let gm = this.geos.get(kind);
    if (!gm) { const b = bodyGeo(kind); gm = { ...b, wheel: wheelGeo(RIDES[kind].wheels[0][3]) }; this.geos.set(kind, gm); }
    const spec = RIDES[kind], g = new THREE.Group();
    const lit = new THREE.Mesh(gm.lit, this.mats.lit); lit.castShadow = this.shadows;
    const glow = new THREE.Mesh(gm.glow, this.mats.glow);
    g.add(lit, glow);
    const wheels: THREE.Mesh[] = [];
    for (const [x, y, z] of spec.wheels) { const w = new THREE.Mesh(gm.wheel, this.mats.lit); w.position.set(x, y, z); w.castShadow = this.shadows; g.add(w); wheels.push(w); }
    this.group.add(g);
    return { kind, spec, g, wheels, lit, x: 0, z: 0, yaw: 0, speed: 0, vy: 0, bounce: 0, spin: 0, hp: spec.hp, max: spec.hp, alive: true, burn: 0, respawn: 0, px: 0, pz: 0, pyaw: 0, hit: 0, state: "in", t: 0, orbit: 1, throwT: 3, unloaded: false, slot: 0 };
  }
  /** park the stage's rides by the camp */
  park(kinds: RideKind[]) {
    this.clear();
    const spots: [number, number, number][] = [[6.5, -5.5, 2.4], [-7.5, 1.0, -1.7], [5.0, 7.0, 0.6]];
    kinds.forEach((k, i) => { const r = this.build(k); const [x, z, yaw] = spots[i % spots.length]; Object.assign(r, { x, z, yaw, px: x, pz: z, pyaw: yaw }); this.rides.push(r); });
  }
  /** the free ride within reach of (x, z) */
  near(x: number, z: number, reach = 3.2): Ride | null { let best: Ride | null = null, bd = reach; for (const r of this.rides) { if (!r.alive || r === this.riding) continue; const d = Math.hypot(r.x - x, r.z - z); if (d < bd) { bd = d; best = r; } } return best; }
  enter(r: Ride) { this.riding = r; r.speed = 0; sfxAt("ride", r.x, 1, r.z); sfxAt("engine", r.x, 1, r.z, { gain: 0.9 }); }
  exit(): Ride | null { const r = this.riding; this.riding = null; if (r) { r.speed *= 0.3; sfxAt("ride", r.x, 1, r.z, { gain: 0.6 }); } return r; }
  /** the seat in world space */
  seat(r: Ride, out: { x: number; y: number; z: number }) { const [h, back] = r.spec.seat; out.x = r.x + Math.sin(r.yaw) * back; out.z = r.z + Math.cos(r.yaw) * back; out.y = h + r.bounce * 0.12; return out; }
  /** an Ashen raid: a bike or a truck roars in through a gate */
  spawnRaider(kind: RaiderKind, gx: number, gz: number, nx: number, nz: number, hpK: number) {
    if (this.raiders.filter((r) => r.alive).length >= 8) return null;
    let r = this.raiders.find((q) => !q.alive && q.burn <= 0 && q.kind === kind) ?? null;
    if (r) { this.group.add(r.g); r.lit.material = this.mats.lit; } else { r = this.build(kind); this.raiders.push(r); }
    const max = Math.round(r.spec.hp * hpK);
    Object.assign(r, { x: gx - nx * 6, z: gz - nz * 6, yaw: Math.atan2(nx, nz), speed: r.spec.speed * 0.8, hp: max, max, alive: true, burn: 0, state: "in", t: 0, orbit: Math.random() < 0.5 ? 1 : -1, throwT: 2 + Math.random() * 2, unloaded: false, hit: 0 });
    r.g.visible = true; r.g.rotation.set(0, r.yaw, 0);
    sfxAt(kind === "rtruck" ? "horn" : "rev", r.x, 1, r.z, { gain: 1, far: 90 });
    return r;
  }
  /** a bullet along a ray: the nearest ride it hits (raiders, and not your own) */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number): { r: Ride; t: number } | null {
    let best: Ride | null = null, bt = maxD;
    for (const r of this.raiders) { if (!r.alive) continue; const t = rayS(ox, oy, oz, dx, dy, dz, r.x, 1.0, r.z, r.spec.r + 0.35); if (t > 0 && t < bt) { bt = t; best = r; } }
    return best ? { r: best, t: bt } : null;
  }
  /** damage a ride; returns true when it blows up */
  hurt(r: Ride, dmg: number, c: VCtx): boolean {
    if (!r.alive) return false;
    r.hp -= dmg; r.hit = 1;
    if (Math.random() < 0.35) c.fx.spark(r.x + (Math.random() - 0.5), 1.1, r.z + (Math.random() - 0.5), 4, "#FFD27A", 4);
    if (r.hp > 0) return false;
    this.blowUp(r, c); return true;
  }
  private blowUp(r: Ride, c: VCtx) {
    r.alive = false; r.hp = 0; r.burn = 9; r.speed = 0; r.vy = 6;
    const raider = r.kind === "rbike" || r.kind === "rtruck", big = r.kind === "rtruck" || r.kind === "jeep";
    c.explode(r.x, 1, r.z, big ? 8 : 6, big ? 900 : 600, raider);
    // the ride comes apart: panels, wheels and a column of fire
    const cols = r.kind === "quad" ? ["#D8402A", "#2A2A30", "#E8502E"] : r.kind === "jeep" ? ["#4A6A3A", "#2A2A30", "#3E5C30"] : r.kind === "bike" ? ["#FF8A1A", "#2A2A30", "#F2F2F2"] : ["#6A3A2A", "#3A3A40", "#4A3A30"];
    for (const col of cols) c.fx.chunks(r.x, 1.2, r.z, big ? 14 : 9, col, big ? 11 : 9, big ? 0.32 : 0.24);
    c.fx.chunks(r.x, 1, r.z, r.spec.wheels.length, "#1E1E22", 12, 0.5);
    for (let k = 0; k < (big ? 6 : 4); k++) c.fx.blast(r.x + (Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 1.6, r.z + (Math.random() - 0.5) * 2.4, 0.7 + Math.random() * 0.6, "#FF8A3A");
    c.fx.ring(r.x, r.z, big ? 11 : 8, "#FFB060", 0.7);
    sfxAt("carBoom", r.x, 1, r.z, { gain: 1.3, far: 140 });
    r.lit.material = this.charM;
    for (const w of r.wheels) w.visible = false;
    if (raider) c.raiderDown(r); else { if (this.riding === r) this.riding = null; r.respawn = 40; c.rideWrecked(r); }
  }
  update(dt: number, c: VCtx) {
    const a = c.arena;
    // your rides
    for (const r of this.rides) {
      if (!r.alive) {
        this.wreck(r, dt, c);
        r.respawn -= dt;
        if (r.respawn <= 0 && r.burn <= 0) { Object.assign(r, { alive: true, hp: r.max, x: r.px, z: r.pz, yaw: r.pyaw, speed: 0 }); r.lit.material = this.mats.lit; for (const w of r.wheels) w.visible = true; r.g.visible = true; }
        continue;
      }
      const driven = this.riding === r;
      const s = r.spec;
      if (driven) {
        const th = this.input.throttle, st = this.input.steer;
        const want = th >= 0 ? th * s.speed : th * s.speed * 0.45;
        r.speed = damp(r.speed, want, th === 0 ? 0.55 : Math.abs(want) > Math.abs(r.speed) ? s.speed / s.acc * 0.3 : 0.2, dt);
        const grip = clamp(Math.abs(r.speed) / 6, 0, 1) * (r.speed >= 0 ? 1 : -1);
        r.yaw -= st * s.turn * grip * dt;
        if (Math.abs(st) > 0.6 && Math.abs(r.speed) > s.speed * 0.7 && Math.random() < dt * 3) { sfxAt("skid", r.x, 0.5, r.z, { gain: 0.5 }); c.fx.puff(r.x - Math.sin(r.yaw) * 1.2, 0.3, r.z - Math.cos(r.yaw) * 1.2, 0.7, 0.05); }
      } else r.speed = damp(r.speed, 0, 0.3, dt);
      this.move(r, dt, a, c, driven);
      if (driven) this.ram(r, c);
    }
    // the raiders
    const cf = a.field(7, 0, 0, c.now);
    for (const r of this.raiders) {
      if (!r.alive) { this.wreck(r, dt, c); continue; }
      r.t += dt; r.hit = Math.max(0, r.hit - dt * 4);
      const d = Math.hypot(r.x, r.z), s = r.spec;
      let tx = 0, tz = 0, want = s.speed;
      if (r.state === "in") {
        if (a.steer(cf, r.x, r.z, this._d)) { tx = this._d.x; tz = this._d.z; } else { tx = -r.x / (d || 1); tz = -r.z / (d || 1); }
        if (d < 17) r.state = r.kind === "rtruck" && !r.unloaded ? "unload" : "circle";
      } else if (r.state === "unload") {
        want = 0; tx = Math.sin(r.yaw); tz = Math.cos(r.yaw);
        if (Math.abs(r.speed) < 1 && !r.unloaded) { r.unloaded = true; r.t = 0; c.unload(r.x - Math.sin(r.yaw) * 2.5, r.z - Math.cos(r.yaw) * 2.5, 3); sfxAt("horn", r.x, 1, r.z, { gain: 0.8 }); }
        if (r.unloaded && r.t > 2.2) r.state = "circle";
      } else {
        // circle the camp at 11–17 m, now and then charging at you
        const R = 13 + Math.sin(r.t * 0.3 + r.slot) * 3;
        const ox = -r.z / (d || 1) * r.orbit, oz = r.x / (d || 1) * r.orbit;
        tx = ox + (-r.x / (d || 1)) * (d - R) * 0.15; tz = oz + (-r.z / (d || 1)) * (d - R) * 0.15;
        const hd = Math.hypot(c.hero.x - r.x, c.hero.z - r.z);
        if (r.kind === "rbike" && !c.hero.down && hd < 14 && r.state === "circle" && Math.random() < dt * 0.15) { r.state = "charge"; r.t = 0; sfxAt("rev", r.x, 1, r.z, { gain: 1 }); }
        if (r.state === "charge") { tx = c.hero.x - r.x; tz = c.hero.z - r.z; want = s.speed * 1.5; if (r.t > 2.5) r.state = "circle"; }
        r.throwT -= dt;
        if (r.throwT <= 0 && !c.hero.down && hd < 26) { r.throwT = (r.kind === "rtruck" ? 2.6 : 3.6) + Math.random() * 2; const aim = Math.random() < 0.6; c.throwBomb(r.x, 2, r.z, aim ? c.hero.x : 0, aim ? c.hero.z : 0); }
      }
      const L = Math.hypot(tx, tz) || 1;
      const wantYaw = Math.atan2(tx / L, tz / L);
      r.yaw += clamp(angleTo(r.yaw, wantYaw), -s.turn * dt, s.turn * dt);
      r.speed = damp(r.speed, want, 0.4, dt);
      this.move(r, dt, a, c, false);
      // ride into you
      const hd = Math.hypot(c.hero.x - r.x, c.hero.z - r.z);
      if (hd < s.r + 0.7 && r.speed > 4 && !c.hero.down) c.hurtHero((r.kind === "rtruck" ? 90 : 55) * c.dmgK, r.x, r.z, true);
    }
  }
  private move(r: Ride, dt: number, a: Arena, c: VCtx, driven: boolean) {
    const px = r.x, pz = r.z;
    r.x += Math.sin(r.yaw) * r.speed * dt; r.z += Math.cos(r.yaw) * r.speed * dt;
    a.collide(r, r.spec.r, true, 0.3);
    const moved = Math.hypot(r.x - px, r.z - pz), wanted = Math.abs(r.speed) * dt;
    if (wanted > 0.15 && moved < wanted * 0.45) {
      // hit something solid
      if (Math.abs(r.speed) > 9) { sfxAt("crash", r.x, 0.8, r.z, { gain: 0.9 }); c.fx.spark(r.x + Math.sin(r.yaw) * r.spec.r, 0.9, r.z + Math.cos(r.yaw) * r.spec.r, 8, "#FFD27A", 6); if (driven) this.hurt(r, Math.abs(r.speed) * 6, c); }
      r.speed *= -0.25;
    }
    r.spin += r.speed * dt / 0.45;
    r.bounce = damp(r.bounce, Math.sin(c.now * 9 + r.x) * Math.min(1, Math.abs(r.speed) / 10), 0.1, dt);
    if (driven && Math.abs(r.speed) > 6 && Math.random() < dt * 6) c.fx.puff(r.x - Math.sin(r.yaw) * r.spec.r, 0.25, r.z - Math.cos(r.yaw) * r.spec.r, 0.55, 0.05);
  }
  private ram(r: Ride, c: VCtx) {
    const sp = Math.abs(r.speed); if (sp < 5) return;
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), reach = r.spec.r + 0.8;
    for (const z of c.zombies) {
      if (!z.alive) continue;
      const dx = z.x - r.x, dz = z.z - r.z; if (Math.abs(dx) > reach + 1 || Math.abs(dz) > reach + 1) continue;
      const d = Math.hypot(dx, dz); if (d > reach + z.r) continue;
      if ((dx * fx + dz * fz) < -0.4) continue;
      const big = z.def.scale > 1.4;
      c.ramZombie(z, r.spec.ram * sp * (big ? 0.6 : 1), dx, dz);
      if (!big) { z.vx += fx * sp * 0.9 + dx / (d || 1) * 4; z.vz += fz * sp * 0.9 + dz / (d || 1) * 4; }
      r.speed *= big ? 0.5 : 0.92;
      if (big) this.hurt(r, 30, c);
    }
    for (const q of this.raiders) {
      if (!q.alive) continue;
      const d = Math.hypot(q.x - r.x, q.z - r.z); if (d > r.spec.r + q.spec.r) continue;
      this.hurt(q, r.spec.ram * sp * 1.4, c); this.hurt(r, 40 + sp * 3, c); r.speed *= -0.3; sfxAt("crash", r.x, 1, r.z);
    }
  }
  private wreck(r: Ride, dt: number, c: VCtx) {
    if (r.burn > 0) {
      r.burn -= dt;
      r.vy -= 18 * dt; r.g.position.y = Math.max(0, r.g.position.y + r.vy * dt); if (r.g.position.y <= 0) r.vy = 0;
      if (Math.random() < dt * 9) c.fx.flame(r.x + (Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 0.6, r.z + (Math.random() - 0.5) * 1.6, 0.5);
      if (Math.random() < dt * 4) c.fx.puff(r.x, 1.8, r.z, 1.2, 0.5);
      if (r.burn <= 0 && (r.kind === "rbike" || r.kind === "rtruck")) r.g.removeFromParent();
    }
  }
  /** pose every ride's model (call once per frame) */
  draw(night: number) {
    void night;
    for (const r of [...this.rides, ...this.raiders]) {
      if (!r.g.parent) continue;
      const tilt = r.alive ? 0 : 0.35;
      r.g.position.set(r.x, r.alive ? 0 : r.g.position.y, r.z);
      r.g.rotation.set(r.alive ? -r.bounce * 0.03 : tilt, r.yaw, r.alive ? (this.riding === r ? -this.input.steer * clamp(Math.abs(r.speed) / 20, 0, 1) * (r.kind === "bike" ? 0.35 : 0.08) : 0) : tilt * 0.7);
      for (const w of r.wheels) w.rotation.x = r.spin;
      if (r.hit > 0) r.g.position.y += Math.random() * 0.04;
    }
  }
  clear() {
    for (const r of [...this.rides, ...this.raiders]) r.g.removeFromParent();
    this.rides.length = 0; this.raiders.length = 0; this.riding = null;
  }
  dispose() { this.clear(); for (const g of this.geos.values()) { g.lit.dispose(); g.glow.dispose(); g.wheel.dispose(); } this.charM.dispose(); this.group.removeFromParent(); void this.scene; }
}
