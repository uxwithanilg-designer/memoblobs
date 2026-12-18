// Thunderback models, all built in code from coloured low-poly pieces: the silverback (a posable rig — knuckle-walk,
// punches left and right, the two-fisted slam, leaps, the overhead carry and throw, the chest-beating roar, the hit
// flinch and the knock-down), traffic (sedans, taxis, vans, buses, box trucks), the Vexcorp army (trooper and rocket
// bots, roof turrets, battle tanks with turning turrets, artillery trucks, armored gem trucks, gunships with spinning
// rotors, strike jets, swarm drones, spider walkers and battle mechs with walking legs), shield towers and street props.
import * as THREE from "three";
import { blob, box, capsule, cone, cyl, merge, rbox, shade, sphere, torus } from "@/fang/kit";
import type { ApeDef, FoeId } from "./data";

const piv = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------------------------------------------------------------- the silverback
export interface ApePose { run: number; phase: number; air: number; punch: number; side: number; slam: number; hold: number; throwT: number; roar: number; hurt: number; down: number; t: number; charge: number }
export class ApeRig {
  root = new THREE.Group(); hips = piv(0, 1.15, 0); body = piv(0, 0.05, 0); head = piv(0, 1.25, -0.62);
  armL = piv(-1.02, 0.95, -0.25); armR = piv(1.02, 0.95, -0.25); foreL = piv(0, -0.98, 0); foreR = piv(0, -0.98, 0);
  legL = piv(-0.5, 0, 0.2); legR = piv(0.5, 0, 0.2); shinL = piv(0, -0.55, 0); shinR = piv(0, -0.55, 0); jaw = piv(0, -0.1, -0.32);
  hand = piv(0, 3.6, -1.2); // where a carried car sits (above the head, between the fists)
  private mat: THREE.MeshLambertMaterial; private glow: THREE.MeshBasicMaterial;
  private eyes: THREE.Mesh;
  constructor(a: ApeDef) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.glow = new THREE.MeshBasicMaterial({ color: a.glow, toneMapped: false });
    const m = this.mat, f = a.fur, f2 = a.fur2, sk = a.skin;
    this.root.add(this.hips, this.hand); this.hips.add(this.body, this.legL, this.legR); this.body.add(this.head, this.armL, this.armR);
    this.armL.add(this.foreL); this.armR.add(this.foreR); this.legL.add(this.shinL); this.legR.add(this.shinR);
    // torso: a big barrel chest leaning forward, the silver saddle on the back, a belly and a chest plate
    this.body.add(mk(merge([
      blob(1, f, 0, 0.72, -0.1, 1.25, 1.02, 0.95, 2),
      blob(0.9, f2, 0, 0.35, 0.18, 1.05, 0.9, 0.85, 2),
      blob(0.82, a.back, 0, 0.92, 0.42, 1.08, 0.72, 0.62, 2),
      blob(0.62, sk, 0, 0.48, -0.86, 1.05, 0.95, 0.4, 1),
      blob(0.5, shade(f, 1.25), -0.98, 1.0, -0.2, 0.9, 0.8, 0.9, 1), blob(0.5, shade(f, 1.25), 0.98, 1.0, -0.2, 0.9, 0.8, 0.9, 1),
      rbox(0.9, 0.12, 0.2, 0.05, a.gaunt, 0, 0.95, -0.98, 0.35, 0, 0),
    ]), m));
    // head: the crested skull, heavy brow, muzzle, nostrils, ears and jaw
    this.head.add(mk(merge([
      blob(0.5, f, 0, 0.18, 0.05, 1.05, 1.08, 1.05, 2),
      blob(0.32, f, 0, 0.55, 0.12, 0.8, 0.7, 1.1, 1),
      blob(0.36, sk, 0, 0.1, -0.32, 1.12, 0.62, 0.55, 2),
      rbox(0.82, 0.16, 0.24, 0.07, shade(sk, 0.8), 0, 0.3, -0.38),
      sphere(0.06, "#1A1214", -0.1, 0.06, -0.62, 1, 0.7, 1, 6), sphere(0.06, "#1A1214", 0.1, 0.06, -0.62, 1, 0.7, 1, 6),
      blob(0.12, sk, -0.5, 0.18, 0.02, 0.5, 1, 1, 1), blob(0.12, sk, 0.5, 0.18, 0.02, 0.5, 1, 1, 1),
    ]), m));
    this.head.add(this.jaw);
    this.jaw.add(mk(merge([blob(0.3, sk, 0, -0.04, -0.06, 1.08, 0.5, 0.75, 1), box(0.36, 0.04, 0.06, "#F2EAD8", 0, 0.06, -0.26), box(0.4, 0.06, 0.2, "#5A1A22", 0, 0.03, -0.12)]), m));
    this.eyes = new THREE.Mesh(merge([sphere(0.075, "#FFFFFF", -0.17, 0.22, -0.52, 1, 0.75, 0.5, 8), sphere(0.075, "#FFFFFF", 0.17, 0.22, -0.52, 1, 0.75, 0.5, 8)]), this.glow);
    this.head.add(this.eyes);
    // arms: a shaggy upper arm, the storm gauntlet on the forearm and a huge fist
    const upper = () => merge([capsule(0.36, 0.7, f, 0, -0.45, 0, 0, 0, 0, 10), blob(0.4, f2, 0, -0.12, 0.08, 1, 0.9, 1, 1)]);
    const fore = (s: number) => merge([
      capsule(0.38, 0.62, f2, 0, -0.42, 0, 0, 0, 0, 10),
      rbox(0.86, 0.62, 0.86, 0.14, a.gaunt, 0, -0.66, 0),
      rbox(0.9, 0.12, 0.9, 0.05, shade(a.gaunt, 0.6), 0, -0.4, 0), rbox(0.9, 0.12, 0.9, 0.05, shade(a.gaunt, 0.6), 0, -0.92, 0),
      rbox(0.78, 0.6, 0.72, 0.2, sk, 0, -1.22, -0.05),
      rbox(0.82, 0.18, 0.2, 0.07, shade(sk, 0.75), 0, -1.32, -0.36),
      blob(0.16, sk, s * 0.42, -1.12, -0.18, 0.8, 1, 1, 1),
    ]);
    this.armL.add(mk(upper(), m)); this.armR.add(mk(upper(), m));
    this.foreL.add(mk(fore(-1), m)); this.foreR.add(mk(fore(1), m));
    // the gauntlets' glowing storm lines
    const lines = () => new THREE.Mesh(merge([box(0.92, 0.05, 0.92, "#FFFFFF", 0, -0.55, 0), box(0.92, 0.05, 0.92, "#FFFFFF", 0, -0.78, 0), box(0.06, 0.3, 0.92, "#FFFFFF", 0, -0.66, 0)]), this.glow);
    this.foreL.add(lines()); this.foreR.add(lines());
    // legs: short and thick with big feet
    const leg = () => merge([capsule(0.38, 0.35, f, 0, -0.25, 0, 0, 0, 0, 10)]);
    const shin = () => merge([capsule(0.33, 0.3, f2, 0, -0.18, 0, 0, 0, 0, 8), rbox(0.62, 0.3, 0.95, 0.12, sk, 0, -0.5, -0.18)]);
    this.legL.add(mk(leg(), m)); this.legR.add(mk(leg(), m)); this.shinL.add(mk(shin(), m)); this.shinR.add(mk(shin(), m));
    this.root.scale.setScalar(2.6);
  }
  setGlow(c: string) { this.glow.color.set(c); }
  /** pose the whole body; everything eases toward its target so moves blend */
  pose(p: ApePose, dt: number) {
    const s = Math.sin(p.phase), c = Math.cos(p.phase), run = p.run * (1 - p.hold * 0.6) * (1 - p.roar), k = 14;
    const stand = Math.max(p.roar, p.hold * 0.7, p.slam > 0 ? 0.4 : 0);
    // the body leans forward to knuckle-walk and rears up to roar, carry and slam
    const lean = 0.5 - stand * 0.75 + run * 0.12 - p.down * 1.2 + p.charge * 0.3;
    this.body.rotation.x = damp(this.body.rotation.x, lean, k, dt);
    this.body.rotation.y = damp(this.body.rotation.y, s * 0.12 * run + p.punch * p.side * -0.45 + p.throwT * 0.3, k, dt);
    this.body.rotation.z = damp(this.body.rotation.z, p.down * 0.9 + Math.sin(p.t * 1.4) * 0.02 * (1 - run), k * 0.5, dt);
    this.hips.position.y = damp(this.hips.position.y, 1.15 + Math.abs(c) * 0.16 * run - p.air * 0.1 - p.down * 0.7 + stand * 0.25 + Math.sin(p.t * 2) * 0.03 * (1 - run), k, dt);
    this.legL.rotation.x = damp(this.legL.rotation.x, s * 0.75 * run - p.air * 0.6 + stand * 0.1, k, dt);
    this.legR.rotation.x = damp(this.legR.rotation.x, -s * 0.75 * run - p.air * 0.3 + stand * 0.1, k, dt);
    this.shinL.rotation.x = damp(this.shinL.rotation.x, Math.max(0, -s) * 0.9 * run + p.air * 0.9, k, dt);
    this.shinR.rotation.x = damp(this.shinR.rotation.x, Math.max(0, s) * 0.9 * run + p.air * 0.5, k, dt);
    // arms: walking on the knuckles, then the moves layered on top
    let aLx = -s * 0.85 * run - 0.25, aRx = s * 0.85 * run - 0.25, aLz = -0.25, aRz = 0.25, fLx = -0.2 - Math.max(0, s) * 0.5 * run, fRx = -0.2 - Math.max(0, -s) * 0.5 * run;
    if (p.air > 0.2) { aLx = -0.9; aRx = -0.9; aLz = -0.9; aRz = 0.9; fLx = -0.4; fRx = -0.4; }
    if (p.hold > 0) { const h = p.hold; aLx = aLx * (1 - h) - 2.9 * h; aRx = aRx * (1 - h) - 2.9 * h; aLz = aLz * (1 - h) + 0.35 * h; aRz = aRz * (1 - h) - 0.35 * h; fLx = fLx * (1 - h) - 0.6 * h; fRx = fRx * (1 - h) - 0.6 * h; }
    if (p.throwT > 0) { const w = p.throwT; aLx = -2.9 + (1 - w) * 0; aRx = aLx; aLx = -0.6 - w * 1.2; aRx = aLx; fLx = -0.2; fRx = -0.2; }
    if (p.punch > 0) {
      const e = Math.sin(Math.min(1, p.punch) * Math.PI);
      if (p.side > 0) { aRx = -1.7 * e + aRx * (1 - e); aRz = 0.1; fRx = -0.05; } else { aLx = -1.7 * e + aLx * (1 - e); aLz = -0.1; fLx = -0.05; }
    }
    if (p.slam > 0) {
      // fists up, then down: slam goes 1 → 0
      const up = p.slam > 0.45 ? 1 : p.slam / 0.45;
      aLx = -3.0 * up - 0.6 * (1 - up); aRx = aLx; aLz = -0.2; aRz = 0.2; fLx = -0.4 * up; fRx = fLx;
    }
    if (p.roar > 0) {
      // the chest beat: fists drum on the chest in turn
      const b = Math.sin(p.t * 16);
      aLx = -1.2 + b * 0.25; aRx = -1.2 - b * 0.25; aLz = 0.5; aRz = -0.5; fLx = -1.6; fRx = -1.6;
      if (p.roar > 0.75) { aLx = -2.6; aRx = -2.6; aLz = -0.7; aRz = 0.7; fLx = -0.3; fRx = -0.3; }
    }
    if (p.down > 0) { aLz = -1.3; aRz = 1.3; aLx = -0.5; aRx = -0.4; }
    if (p.charge > 0) { aLx = 0.6; aRx = 0.6; aLz = -0.4; aRz = 0.4; }
    this.armL.rotation.x = damp(this.armL.rotation.x, aLx, k * 1.4, dt); this.armR.rotation.x = damp(this.armR.rotation.x, aRx, k * 1.4, dt);
    this.armL.rotation.z = damp(this.armL.rotation.z, aLz, k, dt); this.armR.rotation.z = damp(this.armR.rotation.z, aRz, k, dt);
    this.foreL.rotation.x = damp(this.foreL.rotation.x, fLx, k * 1.4, dt); this.foreR.rotation.x = damp(this.foreR.rotation.x, fRx, k * 1.4, dt);
    this.head.rotation.x = damp(this.head.rotation.x, -lean * 0.55 - p.roar * 0.35 + p.down * 0.4, k, dt);
    this.head.rotation.y = damp(this.head.rotation.y, Math.sin(p.t * 0.7) * 0.15 * (1 - run) * (1 - p.roar), k * 0.4, dt);
    this.jaw.rotation.x = damp(this.jaw.rotation.x, p.roar > 0 ? 0.55 : p.punch > 0 || p.slam > 0 ? 0.25 : 0.04, k, dt);
    this.hand.position.y = 3.6 + Math.sin(p.t * 3) * 0.05;
  }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.mat.dispose(); this.glow.dispose(); }
}

// ---------------------------------------------------------------- traffic
export type CarKind = "sedan" | "taxi" | "van" | "bus" | "truck" | "hatch";
export const CAR_KINDS: CarKind[] = ["sedan", "taxi", "van", "bus", "truck", "hatch"];
export const CAR_SIZE: Record<CarKind, { l: number; w: number; h: number; mass: number }> = {
  sedan: { l: 4.4, w: 1.9, h: 1.5, mass: 1 }, taxi: { l: 4.4, w: 1.9, h: 1.6, mass: 1 }, van: { l: 5, w: 2.1, h: 2.3, mass: 1.3 },
  bus: { l: 10, w: 2.6, h: 3.2, mass: 2.6 }, truck: { l: 7.4, w: 2.5, h: 3.2, mass: 2 }, hatch: { l: 3.7, w: 1.8, h: 1.5, mass: 0.85 },
};
const wheel = (x: number, z: number, r = 0.38) => cyl(r, r, 0.3, 10, "#1E1E22", x, r, z, 0, 0, Math.PI / 2);
/** a vehicle facing -z, wheels on y=0; the body colour is tinted per instance (white parts stay white) */
export function carGeo(k: CarKind): THREE.BufferGeometry {
  const S = CAR_SIZE[k], l = S.l, w = S.w, W = "#FFFFFF", G = "#2A3442", D = "#1E1E22", L = "#FFF4C8", R = "#E8202A";
  const parts: THREE.BufferGeometry[] = [];
  const wheels = (zs: number[]) => { for (const z of zs) parts.push(wheel(-w / 2 + 0.12, z), wheel(w / 2 - 0.12, z)); };
  if (k === "bus") {
    parts.push(rbox(w, 2.6, l, 0.25, W, 0, 1.75, 0), box(w + 0.04, 0.9, l - 1.4, G, 0, 2.2, 0.3), box(w * 0.9, 1.2, 0.08, G, 0, 2, -l / 2 - 0.01), box(w + 0.02, 0.2, l, D, 0, 0.5, 0));
    parts.push(box(0.3, 0.2, 0.06, L, -0.8, 0.9, -l / 2 - 0.02), box(0.3, 0.2, 0.06, L, 0.8, 0.9, -l / 2 - 0.02), box(0.3, 0.2, 0.06, R, -0.8, 0.9, l / 2 + 0.02), box(0.3, 0.2, 0.06, R, 0.8, 0.9, l / 2 + 0.02));
    wheels([-l / 2 + 1.8, l / 2 - 1.8]);
  } else if (k === "truck") {
    parts.push(rbox(w, 1.9, 2.1, 0.2, W, 0, 1.45, -l / 2 + 1.05), box(w * 0.9, 0.8, 0.08, G, 0, 1.85, -l / 2 - 0.01), box(w + 0.1, 2.6, l - 2.3, "#E8E8EC", 0, 1.95, 1.05), box(w, 0.3, l, D, 0, 0.55, 0));
    wheels([-l / 2 + 1.1, l / 2 - 1.3, l / 2 - 2.4]);
  } else if (k === "van") {
    parts.push(rbox(w, 1.9, l, 0.25, W, 0, 1.3, 0), box(w + 0.02, 0.6, l * 0.3, G, 0, 1.75, -l * 0.28), box(w * 0.88, 0.7, 0.08, G, 0, 1.7, -l / 2 - 0.01), box(w + 0.02, 0.18, l, D, 0, 0.45, 0));
    wheels([-l / 2 + 0.9, l / 2 - 0.9]);
  } else {
    const hatch = k === "hatch";
    parts.push(rbox(w, 0.75, l, 0.22, W, 0, 0.75, 0));
    parts.push(rbox(w * 0.86, 0.62, hatch ? l * 0.62 : l * 0.5, 0.2, W, 0, 1.32, hatch ? l * 0.06 : l * 0.02));
    parts.push(box(w * 0.88, 0.48, hatch ? l * 0.6 : l * 0.48, G, 0, 1.33, hatch ? l * 0.06 : l * 0.02), box(w * 0.8, 0.44, 0.06, G, 0, 1.32, (hatch ? -l * 0.25 : -l * 0.23)));
    parts.push(box(0.36, 0.16, 0.06, L, -0.62, 0.82, -l / 2 - 0.01), box(0.36, 0.16, 0.06, L, 0.62, 0.82, -l / 2 - 0.01), box(0.36, 0.16, 0.06, R, -0.62, 0.86, l / 2 + 0.01), box(0.36, 0.16, 0.06, R, 0.62, 0.86, l / 2 + 0.01));
    parts.push(box(w + 0.02, 0.14, l * 0.96, D, 0, 0.42, 0));
    if (k === "taxi") parts.push(box(0.7, 0.22, 0.3, "#1E1E22", 0, 1.74, 0.1), box(0.6, 0.16, 0.32, "#FFE07A", 0, 1.74, 0.1));
    wheels([-l / 2 + 0.85, l / 2 - 0.85]);
  }
  return merge(parts);
}
export const CAR_COLORS: Record<CarKind, string[]> = {
  sedan: ["#E83A3A", "#2C6AE8", "#F2F2F2", "#3A3A44", "#2AA86A", "#E8A02A", "#8A3AE8", "#5AC8E8"], taxi: ["#FFD23A"], van: ["#F2F2F2", "#5A8AE8", "#E85A3A", "#8AC85A"],
  bus: ["#E83A3A", "#2C8CE8", "#FFB02A", "#2AA86A"], truck: ["#E8E8EC", "#C83A3A", "#2C6AE8"], hatch: ["#FF7AA8", "#7AE8C8", "#FFE07A", "#E8E8EC", "#5A5AE8"],
};

// ---------------------------------------------------------------- the Vexcorp army
const RED = "#FF2E3A";
/** a foe's meshes: `body` (whole), plus parts that move (turret, rotor, legs) */
export class FoeRig {
  root = new THREE.Group(); body = piv(); top = piv(); rotor = piv(); legs: THREE.Group[] = []; muzzle = new THREE.Vector3(0, 1, -1); height = 2; radius = 1.5;
  mat: THREE.MeshLambertMaterial; private glowM: THREE.MeshBasicMaterial;
  constructor(id: FoeId, tint: string, shared: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial }) {
    this.mat = shared.lit.clone(); this.glowM = shared.glow;
    const m = this.mat, g = this.glowM, A = (p: THREE.Object3D, geo: THREE.BufferGeometry, glow = false) => p.add(glow ? new THREE.Mesh(geo, g) : mk(geo, m));
    this.root.add(this.body); this.body.add(this.top);
    const steel = "#5A606A", dark = "#2A2C34", light = "#C8CCD4";
    switch (id) {
      case "trooper": case "rocketeer": {
        // a robot soldier about as tall as the silverback's shin
        A(this.body, merge([rbox(0.9, 1.0, 0.6, 0.15, light, 0, 1.55, 0), rbox(0.7, 0.6, 0.6, 0.18, tint, 0, 2.35, 0), box(0.5, 0.14, 0.08, dark, 0, 2.38, -0.31), capsule(0.17, 0.6, steel, -0.25, 0.6, 0), capsule(0.17, 0.6, steel, 0.25, 0.6, 0), capsule(0.14, 0.5, steel, -0.58, 1.5, 0), capsule(0.14, 0.5, steel, 0.58, 1.5, 0)]));
        A(this.body, box(0.44, 0.07, 0.04, "#FFFFFF", 0, 2.38, -0.34), true);
        if (id === "rocketeer") A(this.body, merge([cyl(0.2, 0.2, 1.4, 8, tint, 0.62, 2.0, 0, Math.PI / 2, 0, 0), cyl(0.24, 0.24, 0.2, 8, dark, 0.62, 2.0, -0.7, Math.PI / 2, 0, 0)]));
        else A(this.body, box(0.16, 0.2, 0.9, dark, 0.58, 1.4, -0.35));
        this.muzzle.set(0.6, 1.8, -1.2); this.height = 2.8; this.radius = 0.7;
        for (const x of [-0.25, 0.25]) { const l = piv(x, 0.9, 0); this.body.add(l); this.legs.push(l); }
        break;
      }
      case "turret": {
        A(this.body, merge([cyl(1.3, 1.5, 0.8, 10, dark, 0, 0.4, 0), cyl(0.5, 0.5, 0.4, 8, steel, 0, 0.95, 0)]));
        this.top.position.y = 1.4;
        A(this.top, merge([rbox(1.6, 1.0, 1.6, 0.2, tint, 0, 0, 0), cyl(0.18, 0.18, 1.8, 8, dark, -0.35, 0, -1.2, Math.PI / 2, 0, 0), cyl(0.18, 0.18, 1.8, 8, dark, 0.35, 0, -1.2, Math.PI / 2, 0, 0)]));
        A(this.top, box(0.9, 0.16, 0.05, RED, 0, 0.2, -0.82), true);
        this.muzzle.set(0, 1.4, -2.2); this.height = 2.4; this.radius = 1.5;
        break;
      }
      case "tank": {
        A(this.body, merge([rbox(4.2, 1.2, 6.4, 0.3, tint, 0, 1.15, 0), box(4.6, 0.9, 6.8, dark, 0, 0.55, 0), ...[-2.4, -0.8, 0.8, 2.4].flatMap((z) => [cyl(0.42, 0.42, 0.5, 10, steel, -2.1, 0.5, z, 0, 0, Math.PI / 2), cyl(0.42, 0.42, 0.5, 10, steel, 2.1, 0.5, z, 0, 0, Math.PI / 2)])]));
        this.top.position.set(0, 1.9, 0.3);
        A(this.top, merge([rbox(2.8, 1.0, 3.0, 0.3, shade(tint, 0.85), 0, 0.2, 0), cyl(0.24, 0.3, 4.2, 10, dark, 0, 0.25, -3.4, Math.PI / 2, 0, 0), cyl(0.36, 0.36, 0.6, 10, dark, 0, 0.25, -5.3, Math.PI / 2, 0, 0), box(0.5, 0.5, 0.5, steel, 0.8, 0.85, 0.6)]));
        A(this.top, box(1.6, 0.12, 0.05, RED, 0, 0.45, -1.52), true);
        this.muzzle.set(0, 2.15, -5.8); this.height = 3; this.radius = 3.4;
        break;
      }
      case "artillery": {
        A(this.body, merge([rbox(3, 2, 2.6, 0.25, tint, 0, 1.6, -2.6), box(3.1, 0.5, 8, dark, 0, 0.7, 0), box(3, 1.2, 4.6, shade(tint, 0.8), 0, 1.4, 1.4), ...[-2.8, 1.2, 2.8].flatMap((z) => [cyl(0.55, 0.55, 0.5, 10, "#1E1E22", -1.4, 0.55, z, 0, 0, Math.PI / 2), cyl(0.55, 0.55, 0.5, 10, "#1E1E22", 1.4, 0.55, z, 0, 0, Math.PI / 2)])]));
        this.top.position.set(0, 2.2, 1.8);
        A(this.top, merge([box(1.6, 0.8, 1.8, steel, 0, 0, 0), cyl(0.28, 0.34, 5, 10, dark, 0, 1.2, -1.6, Math.PI / 2 - 0.7, 0, 0)]));
        this.muzzle.set(0, 5, -1); this.height = 4; this.radius = 3.6;
        break;
      }
      case "chopper": {
        A(this.body, merge([rbox(2.6, 2.4, 6.2, 0.9, tint, 0, 0, 0), box(0.7, 0.7, 6, shade(tint, 0.85), 0, 0.5, 5.2), box(0.2, 1.8, 1.2, tint, 0, 1.2, 7.8), rbox(2.2, 1.3, 1.6, 0.5, "#2A3A4A", 0, 0.3, -2.6), box(4.6, 0.3, 1.0, dark, 0, -0.5, 0), cyl(0.3, 0.3, 1.6, 8, dark, -2.4, -0.8, -0.4, Math.PI / 2, 0, 0), cyl(0.3, 0.3, 1.6, 8, dark, 2.4, -0.8, -0.4, Math.PI / 2, 0, 0), box(0.16, 1.0, 0.16, steel, 0, 1.5, 0), box(0.2, 0.2, 4.4, dark, -1, -1.6, 0), box(0.2, 0.2, 4.4, dark, 1, -1.6, 0)]));
        A(this.body, box(1.2, 0.12, 0.05, RED, 0, 0.6, -3.42), true);
        this.rotor.position.set(0, 2.05, 0); this.body.add(this.rotor);
        A(this.rotor, merge([box(12, 0.08, 0.5, dark), box(0.5, 0.08, 12, dark), cyl(0.4, 0.4, 0.3, 8, steel)]));
        this.muzzle.set(0, -0.8, -3.6); this.height = 4.4; this.radius = 4;
        break;
      }
      case "jet": {
        A(this.body, merge([capsule(0.95, 8, tint, 0, 0, 0, Math.PI / 2, 0, 0, 10), cone(0.95, 2.2, 10, shade(tint, 0.8), 0, 0, -5.5, -Math.PI / 2, 0, 0), box(10, 0.18, 3.2, tint, 0, -0.1, 0.8), box(4, 0.15, 1.6, tint, 0, 0.1, 4.6), box(0.15, 2, 1.8, tint, 0, 1.1, 4.5), rbox(0.9, 0.6, 2.4, 0.3, "#2A4A6A", 0, 0.7, -2.2)]));
        A(this.body, merge([cyl(0.5, 0.7, 0.4, 10, "#FF9A3A", 0, 0, 5.1, Math.PI / 2, 0, 0)]), true);
        this.muzzle.set(0, -0.6, -3); this.height = 2; this.radius = 5;
        break;
      }
      case "drone": {
        A(this.body, merge([blob(0.8, tint, 0, 0, 0, 1, 0.7, 1, 1), box(3, 0.12, 0.3, dark, 0, 0.2, 0), box(0.3, 0.12, 3, dark, 0, 0.2, 0), ...[-1.4, 1.4].flatMap((x) => [cyl(0.5, 0.5, 0.06, 10, steel, x, 0.32, 0), cyl(0.5, 0.5, 0.06, 10, steel, 0, 0.32, x)])]));
        A(this.body, sphere(0.25, "#FFFFFF", 0, -0.1, -0.7, 1, 1, 0.5, 8), true);
        this.muzzle.set(0, 0, -1); this.height = 1.4; this.radius = 1.5;
        break;
      }
      case "walker": {
        A(this.body, merge([blob(2, tint, 0, 3.6, 0, 1.3, 0.7, 1.2, 1), rbox(2.4, 1.0, 2.4, 0.3, dark, 0, 3.0, 0), cyl(0.3, 0.3, 2.4, 8, dark, 0, 3.6, -2.6, Math.PI / 2, 0, 0)]));
        A(this.body, sphere(0.45, "#FFFFFF", 0, 3.9, -2.2, 1, 1, 0.6, 8), true);
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; const l = piv(Math.cos(a) * 1.6, 3.3, Math.sin(a) * 1.6); l.rotation.y = -a; this.body.add(l); this.legs.push(l); A(l, merge([box(2.6, 0.4, 0.4, steel, 1.2, 0.5, 0, 0, 0, 0.5), box(0.4, 3.6, 0.4, dark, 2.5, -1.2, 0)])); }
        this.muzzle.set(0, 3.6, -3.8); this.height = 5.4; this.radius = 3.4;
        break;
      }
      case "mech": {
        A(this.body, merge([rbox(4.4, 3.2, 3.4, 0.5, tint, 0, 8.4, 0), rbox(2.6, 1.4, 2, 0.4, dark, 0, 10.4, -0.6), box(5.8, 1.0, 1.6, steel, 0, 9.6, 0), rbox(1.8, 3.6, 1.8, 0.4, tint, -3.2, 8.2, -0.4), rbox(1.8, 3.6, 1.8, 0.4, tint, 3.2, 8.2, -0.4), cyl(0.4, 0.4, 2.6, 8, dark, -3.2, 6.8, -1.6, Math.PI / 2, 0, 0), box(1.6, 1.6, 2.2, dark, 3.2, 10.4, 0.2)]));
        A(this.body, box(1.8, 0.24, 0.06, RED, 0, 10.5, -1.62), true);
        for (const x of [-1.3, 1.3]) { const l = piv(x, 6.8, 0); this.body.add(l); this.legs.push(l); A(l, merge([rbox(1.4, 3.4, 1.6, 0.3, steel, 0, -1.7, 0), rbox(1.6, 3.4, 1.8, 0.3, tint, 0, -4.9, 0.3), rbox(2.2, 0.7, 3.2, 0.2, dark, 0, -6.5, -0.3)])); }
        this.muzzle.set(-3.2, 6.8, -3); this.height = 11.5; this.radius = 3.4;
        break;
      }
    }
  }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material !== this.glowM) (o as THREE.Mesh).geometry.dispose(); }); this.mat.dispose(); }
}
/** the armored gem truck of a convoy sector */
export function gemTruckGeo() {
  return merge([rbox(3.2, 2.6, 3, 0.3, "#3A3E48", 0, 2, -3.6), box(3, 1.0, 0.1, "#2A3442", 0, 2.4, -5.12), rbox(3.4, 3.4, 6.4, 0.3, "#4A4E58", 0, 2.6, 1.4), box(3.5, 0.5, 6.5, "#FFD23A", 0, 2.6, 1.4), box(3.4, 0.6, 10, "#1E1E22", 0, 0.8, 0),
    ...[-3.6, 0.4, 3.4].flatMap((z) => [cyl(0.7, 0.7, 0.6, 10, "#1E1E22", -1.6, 0.7, z, 0, 0, Math.PI / 2), cyl(0.7, 0.7, 0.6, 10, "#1E1E22", 1.6, 0.7, z, 0, 0, Math.PI / 2)]), cyl(1.0, 1.0, 0.3, 12, "#FFD23A", 0, 2.6, 4.66, Math.PI / 2, 0, 0)]);
}
/** a robot shield tower (siege sectors): a pylon with a spinning cap and a dome */
export function genGeo() {
  return merge([cyl(3.4, 3.8, 2, 10, "#2A2C34", 0, 1, 0), cyl(1.4, 2, 12, 8, "#3A3E48", 0, 8, 0), torus(2.2, 0.3, "#5A606A", 0, 6, 0, Math.PI / 2, 0, 0, 16), torus(2.0, 0.3, "#5A606A", 0, 11, 0, Math.PI / 2, 0, 0, 16), sphere(1.6, "#5A606A", 0, 14.5, 0, 1, 0.8, 1, 12)]);
}

// ---------------------------------------------------------------- street props (on y=0, facing -z)
export function propGeo(kind: string, reg: { glow: string; trim: string }): THREE.BufferGeometry {
  switch (kind) {
    case "tree": return merge([cyl(0.35, 0.5, 4, 7, "#6A4A2A", 0, 2, 0), blob(2.4, "#4A983A", 0, 5.4, 0, 1, 0.9, 1, 1), blob(1.8, "#5AB84A", 0.9, 6.4, 0.3, 1, 0.9, 1, 1), blob(1.6, "#3A8A2E", -1, 5.9, -0.4, 1, 0.9, 1, 1)]);
    case "palm": return merge([cyl(0.3, 0.42, 7, 7, "#8A6A4A", 0.3, 3.5, 0, 0, 0, -0.08), ...[0, 1, 2, 3, 4, 5].map((k) => box(4, 0.1, 1.0, "#3AA84A", 0.6 + Math.cos(k) * 1.8, 6.9, Math.sin(k) * 1.8, 0, -k, -0.35)), blob(0.5, "#6A4A2A", 0.6, 7, 0, 1, 1, 1, 0)]);
    case "pine": return merge([cyl(0.3, 0.4, 2, 7, "#5A3A22", 0, 1, 0), cone(2.4, 3.6, 8, "#2A6A3A", 0, 3.4, 0), cone(1.9, 3, 8, "#3A7A4A", 0, 5, 0), cone(1.3, 2.4, 8, "#F4FAFF", 0, 6.6, 0)]);
    case "lamp": return merge([cyl(0.14, 0.2, 6.4, 6, "#3A3E48", 0, 3.2, 0), box(0.14, 0.14, 1.6, "#3A3E48", 0, 6.3, -0.7), box(0.5, 0.25, 0.8, "#2A2C34", 0, 6.15, -1.4), box(0.4, 0.06, 0.6, reg.glow === "#FF2E3A" ? "#FFB0A0" : "#FFF4C8", 0, 6.0, -1.4)]);
    case "light": return merge([cyl(0.14, 0.18, 5.6, 6, "#2A2C34", 0, 2.8, 0), box(0.14, 0.14, 4, "#2A2C34", 0, 5.5, -2), rbox(0.6, 1.6, 0.5, 0.1, "#2A2C34", 0, 4.7, -3.6), sphere(0.2, "#E8202A", 0, 5.2, -3.86, 1, 1, 0.5, 6), sphere(0.2, "#FFB02A", 0, 4.7, -3.86, 1, 1, 0.5, 6), sphere(0.2, "#2AE85A", 0, 4.2, -3.86, 1, 1, 0.5, 6)]);
    case "bench": return merge([box(2.4, 0.12, 0.7, "#8A5A3A", 0, 0.6, 0), box(2.4, 0.6, 0.1, "#8A5A3A", 0, 1, 0.32), box(0.1, 0.6, 0.6, "#2A2C34", -1.1, 0.3, 0), box(0.1, 0.6, 0.6, "#2A2C34", 1.1, 0.3, 0)]);
    case "hydrant": return merge([cyl(0.28, 0.32, 0.9, 8, "#E83A2A", 0, 0.45, 0), sphere(0.3, "#E83A2A", 0, 0.95, 0, 1, 0.7, 1, 8), cyl(0.12, 0.12, 0.7, 6, "#E83A2A", 0, 0.6, 0, 0, 0, Math.PI / 2)]);
    case "stop": return merge([box(3.2, 0.1, 1.4, "#3A3E48", 0, 2.6, 0), box(0.1, 2.6, 0.1, "#3A3E48", -1.5, 1.3, 0.6), box(0.1, 2.6, 0.1, "#3A3E48", 1.5, 1.3, 0.6), box(3, 1.8, 0.06, "#9AC8E8", 0, 1.4, 0.66), box(2.4, 0.12, 0.5, "#8A5A3A", 0, 0.55, 0.3)]);
    case "billboard": return merge([box(0.3, 7, 0.3, "#3A3E48", 0, 3.5, 0), box(6, 3.2, 0.3, "#2A2C34", 0, 8.4, 0), box(5.6, 2.8, 0.1, reg.trim, 0, 8.4, -0.18), box(3.6, 0.8, 0.12, "#FFFFFF", 0, 8.7, -0.22), box(2.2, 0.5, 0.12, reg.glow, 0, 7.8, -0.22)]);
    case "kiosk": return merge([rbox(2.2, 2.2, 1.8, 0.1, "#E8E0D0", 0, 1.1, 0), box(2.6, 0.2, 2.2, reg.trim, 0, 2.3, 0), box(1.8, 0.9, 0.1, "#3A4A5A", 0, 1.4, -0.92), box(2.6, 0.6, 0.1, reg.glow, 0, 2.7, -0.6)]);
    case "lantern": return merge([cyl(0.1, 0.12, 4.5, 6, "#3A2A20", 0, 2.25, 0), rbox(0.8, 1.1, 0.8, 0.2, "#E83A3A", 0, 4.6, 0), box(0.9, 0.12, 0.9, "#2A1A14", 0, 5.2, 0), box(0.9, 0.12, 0.9, "#2A1A14", 0, 4.05, 0)]);
    case "crate": return merge([rbox(2.2, 2.2, 2.2, 0.12, "#3A6AE8", 0, 1.1, 0), box(2.3, 0.3, 2.3, "#FFD23A", 0, 1.1, 0), box(0.3, 2.3, 2.3, "#FFD23A", 0, 1.1, 0), box(1.0, 1.0, 0.1, "#FFFFFF", 0, 1.1, -1.16)]);
  }
  return box(1, 1, 1, "#FF00FF");
}
