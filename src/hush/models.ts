// Hushwater — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex. The
// Murk: a long eel-like swimmer, slick and dark, with a hooded head, two pale glowing eyes, a ridge of fins down its
// back, a row of glowing spots along each side, a flat tail, and two long arms with three hooked fingers it keeps
// folded back until it lunges. The Deep is the same thing, much bigger and older, with more spots and a crown of
// spines. The runners (and you, seen from outside): a raincoat, hoodie or wetsuit, a hood or goggles, and the
// glowstick. Your own arms for the first-person view. Every prop the worlds use, the pool ladder, the waterslide's
// mouth, the valve wheels, checkpoint lamps, pearls and boosts.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rng, mix, shade } from "./core";
import type { Skin } from "./skins";
import type { Prop, World } from "./worlds";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();

/** collects coloured shapes and merges them into one geometry */
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  private add(g: THREE.BufferGeometry, col: string | null, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, glow = 0) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng !== g) g.dispose();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), _s.set(sx, sy, sz));
    ng.applyMatrix4(_m);
    if (col !== null) {
      const n = ng.attributes.position.count, cols = new Float32Array(n * 3);
      _c.set(col).convertSRGBToLinear();
      const k = 1 + glow;
      for (let i = 0; i < n; i++) { cols[i * 3] = _c.r * k; cols[i * 3 + 1] = _c.g * k; cols[i * 3 + 2] = _c.b * k; }
      ng.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    }
    for (const a of ["uv", "uv1", "uv2"]) if (ng.attributes[a]) ng.deleteAttribute(a);
    this.parts.push(ng);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, col: string, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz); }
  rbox(w: number, h: number, d: number, r: number, x: number, y: number, z: number, col: string, ry = 0, rx = 0, rz = 0, seg = 2) { return this.add(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999), col, x, y, z, rx, ry, rz); }
  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, col: string, seg = 10, rx = 0, rz = 0, ry = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), col, x, y, z, rx, ry, rz); }
  ball(r: number, x: number, y: number, z: number, col: string, sx = 1, sy = 1, sz = 1, seg = 12, glow = 0) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)), col, x, y, z, 0, 0, 0, sx, sy, sz, glow); }
  cone(r: number, h: number, x: number, y: number, z: number, col: string, seg = 8, rx = 0, rz = 0, ry = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), col, x, y, z, rx, ry, rz); }
  torus(r: number, t: number, x: number, y: number, z: number, col: string, rx = 0, ry = 0, arc = Math.PI * 2, seg = 16) { return this.add(new THREE.TorusGeometry(r, t, 6, seg, arc), col, x, y, z, rx, ry); }
  geo(g: THREE.BufferGeometry, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, glow = 0) { return this.add(g, col, x, y, z, rx, ry, rz, sx, sy, sz, glow); }
  put(g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, s = 1) { return this.add(g.clone(), null, x, y, z, 0, ry, 0, s, s, s); }
  get empty() { return this.parts.length === 0; }
  build(): THREE.BufferGeometry {
    const g = this.parts.length ? mergeGeometries(this.parts, false)! : new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

// ==================================================================== the Murk
export interface MurkRig {
  root: THREE.Group; segs: THREE.Group[]; head: THREE.Group; jaw: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; foreL: THREE.Group; foreR: THREE.Group;
  eyes: THREE.Mesh; spots: THREE.Mesh; len: number; scale: number;
}
/** forward is -Z; the head at the front, five segments trailing back */
export function makeMurk(col: string, eye: string, spot: string, big: boolean, mat: THREE.Material, glowMat: THREE.Material): MurkRig {
  const root = new THREE.Group();
  const skin = col, belly = shade(col, 0.28), fin = shade(col, -0.25);
  const segs: THREE.Group[] = [];
  let spots: THREE.Mesh | null = null;
  const SEG = 0.62, n = 5;
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const r = 0.36 * (1 - i * 0.14), k = new Kit();
    k.ball(r, 0, 0, 0, skin, 1.05, 0.8, 1.35, 12);
    k.ball(r * 0.82, 0, -r * 0.28, 0, belly, 0.95, 0.55, 1.2, 10);
    // the fin ridge
    k.cone(r * 0.28, r * 1.1, 0, r * 0.85, 0.05, fin, 4, -0.5, 0, 0);
    if (i === n - 1) { k.box(0.9, 0.06, 0.7, 0, 0, SEG * 0.9, fin); k.box(0.5, 0.05, 0.45, 0, 0, SEG * 0.5, fin); }
    const mesh = new THREE.Mesh(k.build(), mat);
    g.add(mesh);
    root.add(g); segs.push(g);
    // glowing spots along each side
    const sk = new Kit();
    for (const sx of [-1, 1]) for (let s = 0; s < (big ? 3 : 2); s++) sk.ball(0.045 * (big ? 1.2 : 1), sx * r * 0.95, r * 0.05, -r * 0.6 + s * r * 0.6, spot, 1, 1, 1, 6);
    const sm = new THREE.Mesh(sk.build(), glowMat);
    g.add(sm); spots ??= sm;
  }
  // the head: a long wedge with a hood
  const head = new THREE.Group();
  const hk = new Kit();
  hk.ball(0.34, 0, 0.02, -0.1, skin, 1.0, 0.72, 1.25, 14);
  hk.ball(0.26, 0, -0.04, -0.42, skin, 0.9, 0.55, 1.1, 12);
  // the hood flaps
  for (const sx of [-1, 1]) hk.ball(0.3, sx * 0.3, 0.08, 0.12, fin, 0.25, 0.75, 0.9, 10);
  hk.cone(0.07, 0.35, 0, 0.3, 0.12, fin, 4, -0.9, 0, 0);
  if (big) for (let k = 0; k < 5; k++) hk.cone(0.06, 0.5, (k - 2) * 0.14, 0.32, 0.05 + Math.abs(k - 2) * 0.05, fin, 4, -0.7, (k - 2) * 0.2, 0);
  head.add(new THREE.Mesh(hk.build(), mat));
  const jaw = new THREE.Group();
  const jk = new Kit();
  jk.ball(0.22, 0, -0.06, -0.3, belly, 0.85, 0.35, 1.1, 10);
  for (let k = 0; k < 6; k++) jk.cone(0.018, 0.08, (k - 2.5) * 0.06, 0.02, -0.48 + Math.abs(k - 2.5) * 0.03, "#e8e4d8", 4, Math.PI, 0, 0);
  jaw.add(new THREE.Mesh(jk.build(), mat));
  jaw.position.set(0, -0.06, 0.06);
  head.add(jaw);
  const ek = new Kit();
  for (const sx of [-1, 1]) { ek.ball(0.055, sx * 0.13, 0.1, -0.44, eye, 1.2, 0.8, 0.7, 8); }
  const eyes = new THREE.Mesh(ek.build(), glowMat);
  head.add(eyes);
  root.add(head);
  // arms: from the first segment, folded back
  const arm = (sx: number) => {
    const sh = new THREE.Group(); sh.position.set(sx * 0.3, -0.08, -0.05);
    const ak = new Kit(); ak.cyl(0.05, 0.065, 0.75, 0, 0, -0.37, skin, 8, Math.PI / 2); ak.ball(0.075, 0, 0, 0, skin, 1, 1, 1, 8);
    sh.add(new THREE.Mesh(ak.build(), mat));
    const fore = new THREE.Group(); fore.position.set(0, 0, -0.74);
    const fk = new Kit(); fk.cyl(0.04, 0.05, 0.7, 0, 0, -0.35, skin, 8, Math.PI / 2); fk.ball(0.06, 0, 0, 0, skin, 1, 1, 1, 8);
    // the hand: three hooked fingers
    for (let f = 0; f < 3; f++) { const a = (f - 1) * 0.35; fk.cyl(0.016, 0.026, 0.32, Math.sin(a) * 0.12, -0.02, -0.82, "#d8d4c4", 6, Math.PI / 2 + 0.25, 0, a); fk.cone(0.018, 0.1, Math.sin(a) * 0.2, -0.08, -0.98, "#f0ece0", 5, Math.PI / 2 + 0.9, 0, a); }
    fore.add(new THREE.Mesh(fk.build(), mat));
    sh.add(fore);
    segs[0].add(sh);
    return { sh, fore };
  };
  const L = arm(-1), R = arm(1);
  const s = big ? 2.5 : 1;
  root.scale.setScalar(s);
  return { root, segs, head, jaw, armL: L.sh, armR: R.sh, foreL: L.fore, foreR: R.fore, eyes, spots: spots!, len: SEG * n, scale: s };
}
/** pose the Murk: swim (phase), how much it's reaching (0..1, the lunge/grab), how open the jaw is */
export function poseMurk(r: MurkRig, phase: number, speed: number, reach: number, jaw: number) {
  const n = r.segs.length, SEG = 0.62;
  const amp = 0.12 + Math.min(0.25, speed * 0.05);
  // the body follows a travelling wave; the head leads
  let px = 0, pz = 0, prevA = 0;
  r.head.position.set(Math.sin(phase) * amp * 0.3, reach * 0.35, -0.42);
  r.head.rotation.set(-reach * 0.5, Math.sin(phase + 0.6) * amp * 0.6, 0);
  for (let i = 0; i < n; i++) {
    const a = Math.sin(phase - (i + 1) * 0.95) * amp * (0.4 + i * 0.25);
    const seg = r.segs[i];
    seg.position.set(px, -reach * i * 0.12, pz);
    seg.rotation.set(reach * 0.25 * (i === 0 ? 1 : 0.3), a - prevA * 0.3, 0);
    px += Math.sin(a) * SEG * 0.4; pz += SEG;
    prevA = a;
  }
  // arms: folded along the body, swinging out and forward to reach
  const fold = 1 - reach;
  for (const [sh, fore, sx] of [[r.armL, r.foreL, -1], [r.armR, r.foreR, 1]] as [THREE.Group, THREE.Group, number][]) {
    sh.rotation.set(-0.3 * reach + fold * 0.1, sx * (fold * 2.7 + reach * 0.3) + Math.sin(phase * 0.5 + sx) * 0.08 * fold, sx * -0.2 * reach);
    fore.rotation.set(reach * 0.5 - fold * 0.2, sx * fold * 0.4, 0);
  }
  r.jaw.rotation.x = jaw * 0.6;
}

// ==================================================================== runners (and you, from outside)
export interface RunnerRig { root: THREE.Group; torso: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; stick: THREE.Mesh }
// a runner faces +Z in its own space (the poses swing the limbs that way); placeRunner turns it to face where it goes
export function makeRunner(skin: Skin, mat: THREE.Material, glowMat: THREE.Material, tone: string): RunnerRig {
  const root = new THREE.Group();
  const coat = skin.coat, trim = skin.trim, pants = shade(skin.coat, -0.55);
  const leg = (sx: number) => {
    const g = new THREE.Group(); g.position.set(sx * 0.11, 0.86, 0);
    const k = new Kit(); k.cyl(0.07, 0.065, 0.78, 0, -0.39, 0, skin.style === "suit" ? coat : pants, 8); k.rbox(0.13, 0.08, 0.24, 0.03, 0, -0.8, -0.04, "#2a2a30");
    g.add(new THREE.Mesh(k.build(), mat)); root.add(g); return g;
  };
  const legL = leg(-1), legR = leg(1);
  const torso = new THREE.Group(); torso.position.set(0, 0.9, 0);
  const tk = new Kit();
  if (skin.style === "coat") { tk.cyl(0.21, 0.27, 0.72, 0, 0.3, 0, coat, 10); tk.cyl(0.18, 0.2, 0.08, 0, 0.66, 0, trim, 10); tk.box(0.02, 0.6, 0.02, 0, 0.32, 0.215, trim); }
  else if (skin.style === "hood") { tk.rbox(0.42, 0.6, 0.26, 0.1, 0, 0.32, 0, coat); tk.rbox(0.3, 0.12, 0.05, 0.02, 0, 0.18, 0.13, shade(coat, -0.15)); }
  else { tk.rbox(0.38, 0.62, 0.24, 0.1, 0, 0.32, 0, coat); tk.box(0.39, 0.06, 0.25, 0, 0.3, 0, trim); }
  tk.rbox(0.2, 0.28, 0.12, 0.04, 0, 0.38, -0.17, shade(coat, -0.3)); // a small backpack
  torso.add(new THREE.Mesh(tk.build(), mat));
  root.add(torso);
  const head = new THREE.Group(); head.position.set(0, 0.74, 0);
  const hk = new Kit();
  hk.ball(0.12, 0, 0.12, 0, tone, 1, 1.05, 1, 12);
  if (skin.style === "suit") { hk.ball(0.13, 0, 0.15, 0.01, coat, 1.02, 0.9, 1.02, 12); hk.rbox(0.2, 0.07, 0.06, 0.03, 0, 0.14, 0.11, "#1a2a3a"); hk.box(0.24, 0.02, 0.02, 0, 0.14, 0.08, trim); }
  else { hk.ball(0.155, 0, 0.15, -0.03, skin.style === "hood" ? coat : trim, 1, 1.02, 1.05, 12); hk.ball(0.12, 0, 0.12, 0.06, tone, 0.95, 1, 0.8, 10); }
  // two eyes, so you can tell which way it looks
  for (const ex of [-0.045, 0.045]) hk.ball(0.018, ex, 0.14, 0.165, "#1a1a2a", 1, 1, 0.6, 6);
  head.add(new THREE.Mesh(hk.build(), mat));
  torso.add(head);
  const arm = (sx: number) => {
    const g = new THREE.Group(); g.position.set(sx * 0.25, 0.6, 0);
    const k = new Kit(); k.cyl(0.055, 0.05, 0.6, 0, -0.3, 0, coat, 8); k.ball(0.055, 0, -0.62, 0, tone, 1, 1, 1, 8);
    g.add(new THREE.Mesh(k.build(), mat)); torso.add(g); return g;
  };
  const armL = arm(-1), armR = arm(1);
  const sk = new Kit(); sk.cyl(0.022, 0.022, 0.22, 0, 0, 0, skin.glow, 6, 0, 0, 0);
  const stick = new THREE.Mesh(sk.build(), glowMat);
  stick.position.set(0, -0.66, 0.05); stick.rotation.x = -0.6;
  armL.add(stick);
  return { root, torso, head, armL, armR, legL, legR, stick };
}
export function poseRunner(r: RunnerRig, run: number, phase: number, air: number, swim: number, climb: number) {
  const s = Math.sin(phase), c = Math.cos(phase);
  if (swim > 0.5) {
    r.legL.rotation.x = 0.4 + Math.sin(phase * 1.3) * 0.4; r.legR.rotation.x = 0.4 - Math.sin(phase * 1.3) * 0.4;
    r.armL.rotation.set(-2.4 + Math.sin(phase) * 0.6, 0, -0.4); r.armR.rotation.set(-2.4 - Math.sin(phase) * 0.6, 0, 0.4);
    r.torso.rotation.x = -0.7; r.root.position.y = 0;
    return;
  }
  if (climb > 0) { r.armL.rotation.set(-2.6, 0, -0.2); r.armR.rotation.set(-2.6, 0, 0.2); r.legL.rotation.x = -0.6; r.legR.rotation.x = 0.2; r.torso.rotation.x = 0.3; return; }
  const k = run * (1 - air);
  // in the air: a leap, the front leg reaching for the next tile, the back one trailing, the arms out for balance
  r.legL.rotation.x = s * 0.8 * k - air * 1.05; r.legR.rotation.x = -s * 0.8 * k + air * 0.75;
  r.armL.rotation.set(-s * 0.7 * k - air * 0.7 - 0.3, 0, -0.12 - air * 0.6); r.armR.rotation.set(s * 0.7 * k - air * 1.9, 0, 0.12 + air * 0.5);
  r.torso.rotation.x = 0.12 * k + air * 0.28;
  r.torso.position.y = 0.9 + Math.abs(c) * 0.04 * k;
}

/** your arms in first person: the right one empty, the left one holding the glowstick (its own mesh so it can glow) */
export function handsGeo(skin: Skin, tone: string): { right: THREE.BufferGeometry; left: THREE.BufferGeometry; stick: THREE.BufferGeometry } {
  const arm = (sx: number) => {
    const k = new Kit();
    k.cyl(0.05, 0.058, 0.34, 0, 0, 0.17, skin.coat, 10, Math.PI / 2);
    k.cyl(0.062, 0.062, 0.07, 0, 0, 0.02, skin.trim, 10, Math.PI / 2);
    k.rbox(0.085, 0.05, 0.1, 0.02, 0, 0, -0.04, tone);
    for (let f = 0; f < 4; f++) k.rbox(0.018, 0.02, 0.07, 0.008, -0.03 + f * 0.02, -0.005, -0.12, tone, 0, 0.15);
    k.rbox(0.022, 0.022, 0.06, 0.009, sx * 0.05, 0, -0.06, tone, sx * 0.6);
    return k.build();
  };
  const sk = new Kit(); sk.cyl(0.016, 0.016, 0.2, 0, 0, 0, skin.glow, 8); sk.cyl(0.018, 0.018, 0.02, 0, 0.1, 0, "#e8e8e8", 8);
  return { right: arm(1), left: arm(-1), stick: sk.build() };
}

// ==================================================================== props
const propCache = new Map<string, THREE.BufferGeometry>();
export function disposeModels() { for (const g of propCache.values()) g.dispose(); propCache.clear(); }
export function propGeo(kind: Prop | "door" | "valveBase" | "checkPost" | "slideMouth", W: World, seed: number): THREE.BufferGeometry {
  const key = `${kind}:${W.name}:${kind === "rock" || kind === "coral" || kind === "kelp" || kind === "plant" || kind === "statue" ? seed % 5 : 0}`;
  const hit = propCache.get(key);
  if (hit) return hit;
  const k = new Kit(), r = new Rng(seed % 5 + 3);
  const trim = W.trim, acc = W.accent;
  switch (kind) {
    case "column": { k.cyl(0.5, 0.5, 1, 0, 0.5, 0, mix(W.wallCol[0], W.wallCol[1], 0.5), 16); break; }
    case "ladder": {
      // a pool ladder: two bent rails and three steps going down into the water
      for (const sx of [-0.25, 0.25]) { k.cyl(0.025, 0.025, 2.4, sx, -0.6, 0.08, "#d8dcdc", 8); k.torus(0.16, 0.025, sx, 0.6, -0.08, "#d8dcdc", 0, Math.PI / 2, Math.PI, 10); k.cyl(0.025, 0.025, 0.3, sx, 0.45, -0.24, "#d8dcdc", 8); }
      for (let s = 0; s < 3; s++) k.box(0.48, 0.04, 0.1, 0, -0.35 - s * 0.45, 0.1, "#c8ccc8");
      break;
    }
    case "chair": {
      // a tall lifeguard chair
      for (const [sx, sz] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) k.cyl(0.035, 0.04, 2.0, sx, 1.0, sz, "#e8e8e0", 8);
      k.rbox(0.8, 0.08, 0.6, 0.03, 0, 1.75, 0, shade(acc, -0.1)); k.rbox(0.8, 0.6, 0.06, 0.03, 0, 2.08, 0.28, shade(acc, -0.1));
      for (let s = 0; s < 4; s++) k.box(0.7, 0.03, 0.05, 0, 0.35 + s * 0.38, -0.32, "#d0d0c8");
      break;
    }
    case "plant": {
      k.cyl(0.24, 0.18, 0.45, 0, 0.22, 0, shade(trim, -0.2), 12);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28 + r.range(0, 0.4), l = r.range(0.5, 0.9); k.box(0.12, 0.02, l, Math.sin(a) * l * 0.35, 0.55 + l * 0.35, Math.cos(a) * l * 0.35, i % 2 ? "#3a7a3a" : "#4a8a3a", a, -0.9); }
      break;
    }
    case "lantern": {
      k.cyl(0.006, 0.006, 1.6, 0, 0.8, 0, "#2a2a2a", 4);
      k.ball(0.22, 0, -0.05, 0, mix(W.lampCol, "#ffffff", 0.2), 1, 1.25, 1, 12, 0.6);
      k.cyl(0.12, 0.12, 0.05, 0, 0.24, 0, "#3a2a1a", 10); k.cyl(0.1, 0.1, 0.05, 0, -0.33, 0, "#3a2a1a", 10);
      break;
    }
    case "shelf": {
      // a bookcase standing in the water against the wall
      k.box(2.2, 3.4, 0.5, 0, 1.0, 0, shade(W.wallCol[0], -0.2));
      for (let s = 0; s < 4; s++) { k.box(2.0, 0.05, 0.45, 0, -0.4 + s * 0.8, 0.02, shade(W.wallCol[0], -0.05)); for (let b = 0; b < 12; b++) if (r.chance(0.85)) k.box(0.13, r.range(0.4, 0.6), 0.34, -0.9 + b * 0.16, -0.12 + s * 0.8, 0.02, r.pick(["#7a2a24", "#2a4a6a", "#3a5a2a", "#6a5a2a", "#4a2a4a", "#8a6a3a"])); }
      break;
    }
    case "bench": { k.rbox(1.6, 0.08, 0.45, 0.03, 0, 0.45, 0, shade(trim, 0.1)); for (const sx of [-0.65, 0.65]) k.box(0.08, 0.45, 0.4, sx, 0.22, 0, "#3a3a3a"); break; }
    case "sign": { k.box(1.4, 0.7, 0.06, 0, 2.6, 0, shade(trim, -0.3)); k.box(1.3, 0.6, 0.02, 0, 2.6, 0.035, acc); break; }
    case "pipe": { k.cyl(0.32, 0.32, 8, 0, 1.2, 0, shade(W.wallCol[0], -0.25), 14, 0, 0, 0); k.cyl(0.4, 0.4, 0.2, 0, 1.2, 0, shade(trim, -0.2), 14, 0, Math.PI / 2); break; }
    case "rock": { for (let i = 0; i < 4; i++) k.ball(r.range(0.35, 0.6), r.range(-0.3, 0.3), r.range(-0.2, 0.5), r.range(-0.3, 0.3), mix(W.wallCol[0], W.wallCol[1], r.range(0, 1)), 1, r.range(0.8, 1.4), 1, 7); break; }
    case "coral": { for (let i = 0; i < 7; i++) { const a = r.range(0, 6.28), d = r.range(0, 0.4); k.cyl(0.04, 0.08, r.range(0.4, 0.9), Math.cos(a) * d, 0.3, Math.sin(a) * d, i % 2 ? "#ff7ac8" : "#ffa05a", 6, r.range(-0.4, 0.4), r.range(-0.4, 0.4)); k.ball(0.09, Math.cos(a) * d, 0.75, Math.sin(a) * d, "#ffd0e8", 1, 1, 1, 6, 0.5); } break; }
    case "kelp": { for (let i = 0; i < 5; i++) { const x = r.range(-0.4, 0.4), z = r.range(-0.4, 0.4); for (let s = 0; s < 5; s++) k.box(0.14, 0.5, 0.02, x + Math.sin(s) * 0.06, 0.25 + s * 0.48, z, s % 2 ? "#3a7a4a" : "#4a8a3a", r.range(0, 3), 0, Math.sin(s * 1.3) * 0.2); } break; }
    case "buoy": { k.ball(0.28, 0, 0, 0, i2(acc, "#ff5a3a", seed), 1, 0.9, 1, 12); k.cyl(0.29, 0.29, 0.08, 0, 0, 0, "#ffffff", 14); break; }
    case "car": {
      // a subway car, half under the water along the wall
      k.rbox(2.8, 2.6, 12, 0.3, 0, 0.3, 0, "#c8ccd0");
      k.box(2.82, 0.3, 12.02, 0, 0.9, 0, W.trim);
      for (let w = 0; w < 6; w++) { k.box(2.84, 0.7, 1.2, 0, 1.35, -5 + w * 2, "#1a2228"); }
      break;
    }
    case "tank": { k.box(3, 2.6, 0.4, 0, 1.4, 0, "#1a2a3a"); k.box(2.7, 2.3, 0.05, 0, 1.4, 0.2, "#3ab8d8"); for (let f = 0; f < 5; f++) k.ball(0.12, r.range(-1, 1), r.range(0.6, 2.2), 0.24, r.pick(["#ffb04a", "#ff7ac8", "#7affc8"]), 1.6, 0.8, 0.4, 6, 0.4); break; }
    case "lily": { k.cyl(0.32, 0.32, 0.02, 0, 0.01, 0, "#4a8a3a", 12); k.ball(0.08, 0.1, 0.06, 0.05, "#ffd0e8", 1, 0.7, 1, 8, 0.2); break; }
    case "statue": { k.box(0.8, 0.9, 0.8, 0, 0.45, 0, shade(W.wallCol[0], 0.05)); k.ball(0.32, 0, 1.25, 0, mix(W.wallCol[0], "#ffffff", 0.3), 0.8, 1.2, 0.7, 10); k.ball(0.18, 0, 1.75, 0, mix(W.wallCol[0], "#ffffff", 0.3), 1, 1.1, 1, 10); break; }
    case "floe": { k.cyl(0.6, 0.7, 0.25, 0, 0.05, 0, "#eaf6fc", 7); break; }
    case "door": {
      k.box(2.2, 3, 0.3, 0, 1.5, 0, shade(W.wallCol[0], -0.2));
      k.box(1.5, 2.3, 0.32, 0, 1.15, 0, "#0a0c10");
      k.box(0.9, 0.3, 0.1, 0, 2.7, 0.2, "#2aff8a");
      break;
    }
    case "valveBase": { k.cyl(0.1, 0.1, 0.9, 0, 0.45, 0, "#8a8e90", 10); k.cyl(0.16, 0.16, 0.12, 0, 0.92, 0, "#6a6e70", 10); break; }
    case "checkPost": { k.cyl(0.05, 0.07, 1.6, 0, 0.8, 0, "#3a3e44", 8); k.cyl(0.18, 0.18, 0.06, 0, 1.62, 0, "#3a3e44", 10); break; }
    case "slideMouth": {
      // the platform at the top of the slide: a frame and two hand rails
      for (const sx of [-0.85, 0.85]) { k.cyl(0.04, 0.04, 1.1, sx, 0.55, -0.6, "#e8e8e0", 8); k.cyl(0.035, 0.035, 1.3, sx, 1.1, -0.0, "#e8e8e0", 8, Math.PI / 2); }
      k.box(1.9, 0.12, 0.5, 0, 0.06, -0.7, shade(acc, -0.2));
      break;
    }
  }
  const g = k.build();
  propCache.set(key, g);
  return g;
}
function i2(a: string, b: string, seed: number) { return seed % 2 ? a : b; }

/** the valve wheel (turns when you stand on it) */
export function valveWheelGeo(): THREE.BufferGeometry {
  const k = new Kit();
  k.torus(0.32, 0.045, 0, 0, 0, "#d83a2a", 0, 0, Math.PI * 2, 20);
  for (let s = 0; s < 4; s++) k.box(0.62, 0.04, 0.04, 0, 0, 0, "#b82a1a", 0, 0, (s / 4) * Math.PI);
  k.cyl(0.07, 0.07, 0.1, 0, 0, 0, "#8a8e90", 10, Math.PI / 2);
  return k.build();
}
export function pickupGeo(kind: "pearl" | "flare" | "glow" | "leap"): THREE.BufferGeometry {
  const k = new Kit();
  if (kind === "pearl") k.ball(0.13, 0, 0, 0, "#fff8f0", 1, 1, 1, 14);
  else if (kind === "flare") { k.cyl(0.05, 0.05, 0.4, 0, 0, 0, "#e83a2a", 10); k.cyl(0.055, 0.055, 0.08, 0, 0.18, 0, "#ffffff", 10); }
  else if (kind === "glow") { k.cyl(0.045, 0.045, 0.36, 0, 0, 0, "#5ae8ff", 10); k.ball(0.05, 0, 0.18, 0, "#5ae8ff", 1, 1, 1, 8); k.ball(0.05, 0, -0.18, 0, "#5ae8ff", 1, 1, 1, 8); }
  else { for (let s = 0; s < 4; s++) k.torus(0.12, 0.025, 0, -0.15 + s * 0.1, 0, "#ffcf3a", Math.PI / 2); }
  return k.build();
}
