// Blockbound — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex, so each
// character is a few meshes and a whole stage's decoration is one. Kubo (a soft rounded cube with big eyes, a face
// patch, a scarf whose tail flies behind it, little feet and something on its head) and the rivals in other colours;
// the Glooms (dark wobbly blobs with glowing eyes), the rival guards (stone Kubos in helmets), the raiders and their
// brutes (horned red cubes), the Golem (a giant of rough blocks with glowing cracks); the beacon crystal and the core
// gem; and the scenery on the floating islands: trees, pines, blossom trees, cacti, mushrooms, crystals, coral, palms,
// lanterns, lollipops, gears, pumpkins, rocks, flowers, snowy pines, lamps, pillars, masts, spires and glowing orbs.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rng, mix, shade } from "./core";
import type { Hat, Skin } from "./skins";
import type { Decor } from "./worlds";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();

/** collects coloured shapes and merges them into one geometry (normals kept smooth) */
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  private add(g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, glow = 0) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng !== g) g.dispose();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), _s.set(sx, sy, sz));
    ng.applyMatrix4(_m);
    const n = ng.attributes.position.count, cols = new Float32Array(n * 3);
    _c.set(col).convertSRGBToLinear();
    const k = 1 + glow;
    for (let i = 0; i < n; i++) { cols[i * 3] = _c.r * k; cols[i * 3 + 1] = _c.g * k; cols[i * 3 + 2] = _c.b * k; }
    ng.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    if (ng.attributes.uv) ng.deleteAttribute("uv");
    if (ng.attributes.uv1) ng.deleteAttribute("uv1");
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
  get empty() { return this.parts.length === 0; }
  build(): THREE.BufferGeometry {
    const g = this.parts.length ? mergeGeometries(this.parts, false)! : new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------- shapes used in several places
export function starShape(R = 0.32, r = 0.14): THREE.Shape {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  sh.closePath();
  return sh;
}
export function starGeo(R = 0.32, r = 0.14, depth = 0.12): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(starShape(R, r), { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
export function heartGeo(): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.5);
  sh.bezierCurveTo(-0.15, -0.32, -0.55, -0.12, -0.55, 0.16);
  sh.bezierCurveTo(-0.55, 0.42, -0.3, 0.52, -0.15, 0.48);
  sh.bezierCurveTo(-0.05, 0.45, 0, 0.36, 0, 0.3);
  sh.bezierCurveTo(0, 0.36, 0.05, 0.45, 0.15, 0.48);
  sh.bezierCurveTo(0.3, 0.52, 0.55, 0.42, 0.55, 0.16);
  sh.bezierCurveTo(0.55, -0.12, 0.15, -0.32, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -0.11);
  return g;
}

// ---------------------------------------------------------------- Kubo
export interface KuboParts { root: THREE.Group; torso: THREE.Mesh; feet: THREE.Mesh[]; tail: THREE.Mesh; hat: THREE.Object3D | null }
function hatKit(k: Kit, hat: Hat, col: string, top: number) {
  switch (hat) {
    case "sprout": k.cyl(0.018, 0.022, 0.12, 0, top + 0.05, 0, "#4a9a3a", 6); k.ball(0.07, -0.06, top + 0.12, 0, col, 1.4, 0.45, 0.8); k.ball(0.07, 0.06, top + 0.13, 0, shade(col, 0.15), 1.4, 0.45, 0.8); break;
    case "cap": k.ball(0.3, 0, top - 0.02, 0.02, col, 1.08, 0.5, 1.08, 14); k.rbox(0.36, 0.04, 0.26, 0.02, 0, top - 0.02, 0.28, shade(col, -0.15)); break;
    case "crown": k.cyl(0.2, 0.2, 0.12, 0, top + 0.06, 0, col, 12); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cone(0.045, 0.12, Math.sin(a) * 0.19, top + 0.17, Math.cos(a) * 0.19, col, 5); } k.ball(0.04, 0, top + 0.07, -0.205, "#ff3a5a"); break;
    case "horns": k.cone(0.06, 0.2, -0.18, top + 0.07, 0, col, 8, 0, 0.45); k.cone(0.06, 0.2, 0.18, top + 0.07, 0, col, 8, 0, -0.45); break;
    case "phones": k.torus(0.33, 0.03, 0, top - 0.12, 0, col, 0, Math.PI / 2, Math.PI, 12); k.cyl(0.1, 0.1, 0.08, -0.34, top - 0.18, 0, col, 12, 0, Math.PI / 2); k.cyl(0.1, 0.1, 0.08, 0.34, top - 0.18, 0, col, 12, 0, Math.PI / 2); k.cyl(0.07, 0.07, 0.085, -0.35, top - 0.18, 0, "#ff5a8a", 12, 0, Math.PI / 2); k.cyl(0.07, 0.07, 0.085, 0.35, top - 0.18, 0, "#ff5a8a", 12, 0, Math.PI / 2); break;
    case "flower": for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.ball(0.06, 0.16 + Math.cos(a) * 0.07, top + 0.03, Math.sin(a) * 0.07 - 0.05, "#ffffff", 1, 0.6, 1); } k.ball(0.045, 0.16, top + 0.05, -0.05, col); break;
    case "antenna": k.cyl(0.012, 0.012, 0.22, 0, top + 0.11, 0, "#5a5a6a", 6); k.ball(0.055, 0, top + 0.24, 0, col, 1, 1, 1, 10, 0.4); break;
    case "tophat": k.cyl(0.24, 0.24, 0.02, 0, top + 0.01, 0, col, 16); k.cyl(0.15, 0.16, 0.24, 0, top + 0.13, 0, col, 16); k.cyl(0.162, 0.162, 0.04, 0, top + 0.05, 0, "#e83a4a", 16); break;
    case "halo": break;
    case "ears": k.ball(0.07, -0.13, top + 0.14, 0, col, 0.8, 2.2, 0.6); k.ball(0.07, 0.13, top + 0.14, 0, col, 0.8, 2.2, 0.6); k.ball(0.045, -0.13, top + 0.14, -0.03, "#ffb0c8", 0.7, 1.9, 0.4); k.ball(0.045, 0.13, top + 0.14, -0.03, "#ffb0c8", 0.7, 1.9, 0.4); break;
    case "star": k.geo(starGeo(0.12, 0.055, 0.05), col, 0, top + 0.12, 0); k.cyl(0.012, 0.012, 0.08, 0, top + 0.03, 0, "#8a8a9a", 6); break;
    case "none": break;
  }
}
export function makeKubo(skin: Skin, mat: THREE.Material, scale = 1): KuboParts {
  const root = new THREE.Group();
  const k = new Kit();
  const H = 0.6, top = 0.12 + H;
  // the body: a soft cube, the face patch, eyes with shine, cheeks, a little smile, the scarf
  k.rbox(0.64, H, 0.6, 0.17, 0, 0.12 + H / 2, 0, skin.body, 0, 0, 0, 3);
  k.rbox(0.5, 0.36, 0.06, 0.12, 0, 0.47, -0.285, skin.face, 0, 0, 0, 2);
  for (const sx of [-1, 1]) {
    k.ball(0.085, sx * 0.12, 0.52, -0.315, "#ffffff", 1, 1.12, 0.55);
    k.ball(0.052, sx * 0.115, 0.505, -0.352, "#1a1a2a", 1, 1.15, 0.5);
    k.ball(0.018, sx * 0.105 + 0.022, 0.54, -0.375, "#ffffff", 1, 1, 0.5);
    k.ball(0.035, sx * 0.2, 0.42, -0.31, mix(skin.face, "#ff6a8a", 0.55), 1.2, 0.7, 0.4);
  }
  k.torus(0.04, 0.012, 0, 0.415, -0.33, "#5a2a2a", 0, 0, Math.PI, 8);
  k.rbox(0.7, 0.11, 0.66, 0.05, 0, 0.22, 0, skin.scarf);
  k.rbox(0.14, 0.12, 0.1, 0.04, 0.16, 0.22, -0.34, shade(skin.scarf, -0.12));
  hatKit(k, skin.hat, skin.hatCol, top);
  const torso = new THREE.Mesh(k.build(), mat);
  torso.castShadow = true;
  root.add(torso);
  // the halo floats on its own
  let hat: THREE.Object3D | null = null;
  if (skin.hat === "halo") {
    const hk = new Kit(); hk.torus(0.2, 0.035, 0, 0, 0, skin.hatCol, Math.PI / 2, 0, Math.PI * 2, 20);
    hat = new THREE.Mesh(hk.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    hat.position.set(0, top + 0.16, 0);
    root.add(hat);
  }
  const fk = new Kit(); fk.rbox(0.19, 0.13, 0.25, 0.06, 0, 0.065, -0.02, shade(skin.body, -0.25));
  const fg = fk.build();
  const feet = [-1, 1].map((sx) => { const m = new THREE.Mesh(fg, mat); m.position.set(sx * 0.15, 0, 0); m.castShadow = true; root.add(m); return m; });
  const tk = new Kit(); tk.rbox(0.12, 0.06, 0.34, 0.03, 0, 0, 0.17, skin.scarf); tk.rbox(0.13, 0.065, 0.06, 0.02, 0, 0, 0.33, shade(skin.scarf, -0.15));
  const tail = new THREE.Mesh(tk.build(), mat);
  tail.position.set(-0.18, 0.24, 0.3);
  root.add(tail);
  root.scale.setScalar(scale);
  return { root, torso, feet, tail, hat };
}
/** run cycle, squash and stretch, the scarf flying */
export function poseKubo(K: KuboParts, t: number, speed: number, air: boolean, vy: number, squash: number) {
  const run = Math.min(1, speed / 6);
  const ph = t * (8 + run * 8);
  const sq = air ? Math.max(-0.12, Math.min(0.16, vy * 0.016)) : -squash;
  K.torso.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);
  K.torso.position.y = air ? 0.04 : Math.abs(Math.sin(ph)) * 0.05 * run;
  K.torso.rotation.x = -run * 0.12 + (air ? -vy * 0.008 : 0);
  K.torso.rotation.z = air ? 0 : Math.sin(ph) * 0.05 * run;
  for (let i = 0; i < 2; i++) {
    const f = K.feet[i], s = i ? 1 : -1;
    if (air) { f.position.z = s * 0.06; f.position.y = 0.04; f.rotation.x = 0.4 * s; }
    else { f.position.z = Math.sin(ph + i * Math.PI) * 0.14 * run; f.position.y = Math.max(0, Math.cos(ph + i * Math.PI)) * 0.07 * run; f.rotation.x = -Math.sin(ph + i * Math.PI) * 0.4 * run; }
  }
  K.tail.rotation.x = -0.2 - run * 0.9 - (air ? 0.4 : 0) + Math.sin(t * 13) * 0.12 * (0.3 + run);
  K.tail.rotation.y = Math.sin(t * 7) * 0.25;
  if (K.hat) { K.hat.position.y = 0.88 + Math.sin(t * 2.4) * 0.03; K.hat.rotation.y = t; }
}

// ---------------------------------------------------------------- the others
export interface Rig { root: THREE.Group; body: THREE.Mesh; parts: THREE.Mesh[] }
/** a Gloom: a dark blob with a wavy skirt and glowing eyes */
export function makeGloom(mat: THREE.Material, glowMat: THREE.Material): Rig {
  const root = new THREE.Group();
  const k = new Kit();
  k.ball(0.42, 0, 0.5, 0, "#3a2a5a", 1, 1.05, 1, 14);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.cone(0.12, 0.26, Math.sin(a) * 0.3, 0.14, Math.cos(a) * 0.3, "#2e2048", 6, Math.PI); }
  const body = new THREE.Mesh(k.build(), mat);
  const ek = new Kit();
  ek.ball(0.075, -0.13, 0.58, -0.36, "#ffe14a", 1, 1.3, 0.5, 10, 0.6); ek.ball(0.075, 0.13, 0.58, -0.36, "#ffe14a", 1, 1.3, 0.5, 10, 0.6);
  const eyes = new THREE.Mesh(ek.build(), glowMat);
  root.add(body, eyes);
  body.castShadow = true;
  return { root, body, parts: [eyes] };
}
/** a rival guard: a stone Kubo in a helmet with a red visor */
export function makeGuard(mat: THREE.Material, col: string): Rig {
  const root = new THREE.Group();
  const k = new Kit();
  k.rbox(0.72, 0.68, 0.68, 0.16, 0, 0.46, 0, "#8a8a98", 0, 0, 0, 3);
  k.rbox(0.8, 0.26, 0.76, 0.1, 0, 0.82, 0, col);
  k.rbox(0.56, 0.1, 0.06, 0.04, 0, 0.6, -0.35, "#ff3a3a");
  k.cone(0.07, 0.24, 0, 1.04, 0, shade(col, 0.2), 6);
  const body = new THREE.Mesh(k.build(), mat); body.castShadow = true;
  const fk = new Kit(); fk.rbox(0.22, 0.14, 0.28, 0.06, 0, 0.07, 0, "#5a5a68");
  const fg = fk.build();
  const feet = [-1, 1].map((sx) => { const m = new THREE.Mesh(fg, mat); m.position.x = sx * 0.17; root.add(m); return m; });
  root.add(body);
  return { root, body, parts: feet };
}
/** a raider (and, bigger, its brute): a horned red cube with angry eyes */
export function makeRaider(mat: THREE.Material, brute: boolean): Rig {
  const root = new THREE.Group();
  const k = new Kit();
  const c = brute ? "#a82a3a" : "#e8483a";
  k.rbox(0.62, 0.56, 0.6, 0.12, 0, 0.4, 0, c, 0, 0, 0, 2);
  k.cone(0.07, 0.24, -0.2, 0.78, 0, "#fff0d8", 6, 0, 0.35); k.cone(0.07, 0.24, 0.2, 0.78, 0, "#fff0d8", 6, 0, -0.35);
  for (const sx of [-1, 1]) { k.ball(0.075, sx * 0.13, 0.46, -0.3, "#fff6c0", 1, 0.7, 0.5); k.ball(0.04, sx * 0.13, 0.45, -0.335, "#1a0a0a", 1, 0.8, 0.5); k.box(0.16, 0.035, 0.03, sx * 0.13, 0.54, -0.31, "#3a0a0a", 0, 0, sx * -0.35); }
  k.box(0.22, 0.04, 0.03, 0, 0.3, -0.31, "#3a0a0a");
  if (brute) for (let i = 0; i < 5; i++) k.cone(0.06, 0.16, -0.24 + i * 0.12, 0.72, 0.18, "#fff0d8", 5);
  const body = new THREE.Mesh(k.build(), mat); body.castShadow = true;
  const fk = new Kit(); fk.rbox(0.2, 0.14, 0.24, 0.05, 0, 0.07, 0, shade(c, -0.35));
  const fg = fk.build();
  const feet = [-1, 1].map((sx) => { const m = new THREE.Mesh(fg, mat); m.position.x = sx * 0.16; root.add(m); return m; });
  root.add(body);
  root.scale.setScalar(brute ? 1.45 : 1);
  return { root, body, parts: feet };
}
/** the Golem: a giant of rough blocks — body, head, arms (they swing) and legs — with glowing cracks and eyes */
export interface GolemRig { root: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; armL: THREE.Group; armR: THREE.Group; glow: THREE.Mesh }
export function makeGolem(mat: THREE.Material, glowMat: THREE.Material, stone: string, glowCol: string): GolemRig {
  const root = new THREE.Group();
  const k = new Kit(), r = new Rng(41);
  k.rbox(2.4, 2.2, 1.7, 0.25, 0, 3.0, 0, stone, 0, 0, 0, 2);
  for (let i = 0; i < 10; i++) k.rbox(r.range(0.5, 0.9), r.range(0.4, 0.7), 0.3, 0.1, r.range(-0.9, 0.9), r.range(2.1, 3.9), r.chance(0.5) ? -0.85 : 0.85, shade(stone, r.range(-0.12, 0.08)));
  k.rbox(0.9, 1.4, 0.9, 0.18, -0.65, 1.0, 0, shade(stone, -0.08)); k.rbox(0.9, 1.4, 0.9, 0.18, 0.65, 1.0, 0, shade(stone, -0.08));
  k.rbox(1.05, 0.4, 1.1, 0.12, -0.65, 0.2, -0.05, shade(stone, -0.18)); k.rbox(1.05, 0.4, 1.1, 0.12, 0.65, 0.2, -0.05, shade(stone, -0.18));
  for (let i = 0; i < 6; i++) k.ball(r.range(0.12, 0.22), r.range(-1.1, 1.1), r.range(3.8, 4.15), r.range(-0.6, 0.6), "#5ac84a", 1.4, 0.5, 1.2, 8);
  const body = new THREE.Mesh(k.build(), mat); body.castShadow = true;
  const hk = new Kit();
  hk.rbox(1.3, 1.05, 1.1, 0.2, 0, 0, 0, shade(stone, 0.06), 0, 0, 0, 2);
  hk.rbox(1.38, 0.24, 1.18, 0.08, 0, 0.18, 0, shade(stone, -0.12));
  const head = new THREE.Mesh(hk.build(), mat); head.position.set(0, 4.65, 0); head.castShadow = true;
  const gk = new Kit();
  gk.rbox(0.28, 0.16, 0.08, 0.04, -0.3, 4.62, -0.56, glowCol); gk.rbox(0.28, 0.16, 0.08, 0.04, 0.3, 4.62, -0.56, glowCol);
  for (let i = 0; i < 5; i++) gk.box(0.08, r.range(0.4, 0.8), 0.05, r.range(-0.8, 0.8), r.range(2.4, 3.6), -0.86, glowCol, 0, 0, r.range(-0.6, 0.6));
  gk.rbox(0.7, 0.7, 0.1, 0.12, 0, 3.1, -0.87, glowCol);
  const glow = new THREE.Mesh(gk.build(), glowMat);
  const arm = (sx: number) => {
    const g = new THREE.Group(); g.position.set(sx * 1.55, 3.7, 0);
    const ak = new Kit();
    ak.rbox(0.8, 0.8, 0.8, 0.15, 0, -0.1, 0, shade(stone, 0.04));
    ak.rbox(0.7, 1.4, 0.7, 0.15, sx * 0.05, -1.1, 0, stone);
    ak.rbox(0.95, 0.8, 0.95, 0.18, sx * 0.05, -2.1, 0, shade(stone, -0.1));
    const m = new THREE.Mesh(ak.build(), mat); m.castShadow = true;
    g.add(m);
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  root.add(body, head, glow, armL, armR);
  return { root, body, head, armL, armR, glow };
}
/** the rival beacon: a tall crystal on a stone stand */
export function beaconGeo(): THREE.BufferGeometry {
  const k = new Kit();
  k.rbox(1.2, 0.5, 1.2, 0.12, 0, 0.25, 0, "#8a8a98");
  k.rbox(0.9, 0.3, 0.9, 0.08, 0, 0.65, 0, "#a8a8b8");
  return k.build();
}
export function crystalGeo(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(0.5, 0);
  g.scale(0.7, 1.8, 0.7);
  return g;
}

// ---------------------------------------------------------------- scenery
/** one piece of scenery into the kit, standing at (x, y, z); glowing parts go to `glow` */
export function decor(k: Kit, glow: Kit, kind: Decor, x: number, y: number, z: number, r: Rng, accent: string, leaf: string) {
  const s = r.range(0.8, 1.25), ry = r.range(0, 6.28);
  switch (kind) {
    case "tree": { k.cyl(0.14 * s, 0.2 * s, 1.4 * s, x, y + 0.7 * s, z, "#8a5a34", 7); const c = r.pick([leaf, shade(leaf, 0.1), shade(leaf, -0.08)]); k.rbox(1.3 * s, 1.0 * s, 1.3 * s, 0.35 * s, x, y + 1.75 * s, z, c, ry); k.rbox(0.9 * s, 0.7 * s, 0.9 * s, 0.28 * s, x + 0.15 * s, y + 2.35 * s, z - 0.1 * s, shade(c, 0.12), ry + 0.5); break; }
    case "blossom": { k.cyl(0.12 * s, 0.18 * s, 1.3 * s, x, y + 0.65 * s, z, "#7a5048", 7); for (let i = 0; i < 4; i++) k.ball(0.55 * s, x + r.range(-0.4, 0.4) * s, y + r.range(1.5, 2.1) * s, z + r.range(-0.4, 0.4) * s, r.pick(["#ffb8d8", "#ffc8e0", "#ff9ac8"]), 1, 0.8, 1, 10); break; }
    case "pine": case "snowpine": { k.cyl(0.1 * s, 0.14 * s, 0.6 * s, x, y + 0.3 * s, z, "#6a4a30", 6); for (let i = 0; i < 3; i++) { k.cone((0.75 - i * 0.18) * s, 0.9 * s, x, y + (0.85 + i * 0.55) * s, z, kind === "snowpine" && i === 2 ? "#ffffff" : shade("#2e8a4a", i * 0.06), 8); if (kind === "snowpine") k.cone((0.55 - i * 0.16) * s, 0.35 * s, x, y + (1.15 + i * 0.55) * s, z, "#f4faff", 8); } break; }
    case "cactus": { k.cyl(0.2 * s, 0.22 * s, 1.5 * s, x, y + 0.75 * s, z, "#4ab05a", 8); k.ball(0.2 * s, x, y + 1.5 * s, z, "#4ab05a", 1, 1, 1, 8); k.cyl(0.12 * s, 0.12 * s, 0.5 * s, x + 0.32 * s, y + 0.95 * s, z, "#4ab05a", 7); k.cyl(0.12 * s, 0.12 * s, 0.3 * s, x + 0.2 * s, y + 0.75 * s, z, "#4ab05a", 7, 0, Math.PI / 2); if (r.chance(0.6)) k.ball(0.08 * s, x, y + 1.72 * s, z, "#ff6a9a", 1, 0.6, 1, 6); break; }
    case "mushroom": { const c = r.pick(["#ff4a4a", "#ff8a3a", "#c85aff"]); k.cyl(0.16 * s, 0.22 * s, 0.9 * s, x, y + 0.45 * s, z, "#fff0dc", 8); k.ball(0.62 * s, x, y + 0.95 * s, z, c, 1, 0.55, 1, 12); for (let i = 0; i < 5; i++) { const a = r.range(0, 6.28), d = r.range(0.15, 0.45) * s; k.ball(0.08 * s, x + Math.cos(a) * d, y + 1.2 * s - d * 0.3, z + Math.sin(a) * d, "#ffffff", 1, 0.5, 1, 6); } break; }
    case "crystal": { for (let i = 0; i < 3; i++) { const g = new THREE.OctahedronGeometry(0.3 * s, 0); g.scale(0.7, 2.2, 0.7); glow.geo(g, r.pick(["#b88aff", "#8ae0ff", "#ff9ae8"]), x + r.range(-0.3, 0.3), y + 0.55 * s, z + r.range(-0.3, 0.3), r.range(-0.3, 0.3), 0, r.range(-0.3, 0.3), 1, 1, 1, 0.2); } break; }
    case "coral": { const c = r.pick(["#ff7a9a", "#ffa05a", "#c87aff"]); for (let i = 0; i < 4; i++) k.cyl(0.07 * s, 0.1 * s, r.range(0.6, 1.1) * s, x + r.range(-0.25, 0.25), y + 0.4 * s, z + r.range(-0.25, 0.25), c, 6, r.range(-0.5, 0.5), r.range(-0.5, 0.5)); break; }
    case "palm": { for (let i = 0; i < 5; i++) k.cyl(0.13 * s, 0.15 * s, 0.5 * s, x + i * 0.06 * s, y + (0.25 + i * 0.45) * s, z, i % 2 ? "#a87a4a" : "#b88a58", 7, 0, -0.08); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + ry; k.rbox(1.2 * s, 0.05, 0.3 * s, 0.03, x + 0.3 * s + Math.cos(a) * 0.55 * s, y + 2.35 * s, z + Math.sin(a) * 0.55 * s, "#3ab04a", -a, 0, -0.35); } break; }
    case "lantern": case "lamp": { k.cyl(0.05, 0.06, 1.6 * s, x, y + 0.8 * s, z, "#4a4048", 6); k.box(0.5 * s, 0.05, 0.05, x + 0.2 * s, y + 1.58 * s, z, "#4a4048"); glow.ball(0.17 * s, x + 0.4 * s, y + 1.4 * s, z, kind === "lamp" ? accent : "#ffb04a", 1, kind === "lamp" ? 1 : 1.3, 1, 10, 0.4); break; }
    case "candy": { k.cyl(0.04, 0.04, 1.2 * s, x, y + 0.6 * s, z, "#ffffff", 6); k.cyl(0.42 * s, 0.42 * s, 0.12, x, y + 1.4 * s, z, r.pick(["#ff5aa8", "#5ac8ff", "#ffd23a"]), 16, Math.PI / 2, 0, ry); k.torus(0.26 * s, 0.05, x, y + 1.4 * s, z, "#ffffff", 0, ry); break; }
    case "gear": { const c = r.pick(["#c8a070", "#a8a8b8", "#e0b860"]); k.cyl(0.6 * s, 0.6 * s, 0.2, x, y + 0.75 * s, z, c, 14, Math.PI / 2, 0, ry); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; k.box(0.18 * s, 0.24 * s, 0.2, x + Math.cos(a) * 0.68 * s * Math.cos(ry), y + 0.75 * s + Math.sin(a) * 0.68 * s, z - Math.cos(a) * 0.68 * s * Math.sin(ry), c, ry, 0, a); } k.cyl(0.16 * s, 0.16 * s, 0.26, x, y + 0.75 * s, z, shade(c, -0.3), 8, Math.PI / 2, 0, ry); break; }
    case "pumpkin": { k.ball(0.42 * s, x, y + 0.34 * s, z, "#ff8a2a", 1.15, 0.8, 1.15, 12); k.cyl(0.05, 0.06, 0.2 * s, x, y + 0.72 * s, z, "#5a8a2a", 6); break; }
    case "rock": { const g = new THREE.DodecahedronGeometry(0.45 * s, 0); k.geo(g, r.pick(["#9a9aa8", "#8a8a96", "#a8a098"]), x, y + 0.25 * s, z, r.range(0, 3), r.range(0, 3), 0, 1.2, 0.75, 1); break; }
    case "flower": { for (let i = 0; i < 3; i++) { const fx = x + r.range(-0.4, 0.4), fz = z + r.range(-0.4, 0.4), c = r.pick(["#ff6a8a", "#ffd23a", "#ffffff", "#c87aff"]); k.cyl(0.02, 0.02, 0.4, fx, y + 0.2, fz, "#4aa83a", 4); k.ball(0.1, fx, y + 0.42, fz, c, 1, 0.5, 1, 8); k.ball(0.04, fx, y + 0.46, fz, "#ffe14a", 1, 1, 1, 6); } break; }
    case "pillar": { k.rbox(0.7 * s, 0.2, 0.7 * s, 0.05, x, y + 0.1, z, "#f0ece0"); k.cyl(0.24 * s, 0.26 * s, 2.0 * s, x, y + 1.1 * s, z, "#f4f0e8", 12); k.rbox(0.7 * s, 0.2, 0.7 * s, 0.05, x, y + 2.15 * s, z, "#f0ece0"); break; }
    case "mast": { k.cyl(0.07, 0.09, 2.6 * s, x, y + 1.3 * s, z, "#8a5a34", 6); k.box(1.2 * s, 0.06, 0.06, x, y + 2.2 * s, z, "#8a5a34", ry); k.box(0.04, 1.4 * s, 1.0 * s, x + 0.05, y + 1.45 * s, z, "#fffaf0", ry + Math.PI / 2); break; }
    case "spire": { k.cone(0.5 * s, 2.6 * s, x, y + 1.3 * s, z, r.pick(["#5a5a6a", "#6a5060", "#4a4a5a"]), 6); if (r.chance(0.5)) glow.ball(0.12 * s, x, y + 2.7 * s, z, accent, 1, 1, 1, 8, 0.5); break; }
    case "orb": { glow.ball(0.32 * s, x, y + 1.2 * s + r.range(0, 0.8), z, r.pick([accent, "#ffffff", "#8ae0ff"]), 1, 1, 1, 12, 0.3); k.cyl(0.18, 0.24, 0.3, x, y + 0.15, z, "#8a8aa8", 8); break; }
  }
}
/** little tufts and flowers on a course block (no collision, just life) */
export function tuft(k: Kit, x: number, y: number, z: number, r: Rng, leaf: string) {
  if (r.chance(0.6)) { for (let i = 0; i < 3; i++) k.cone(0.05, 0.18, x + r.range(-0.12, 0.12), y + 0.09, z + r.range(-0.12, 0.12), shade(leaf, r.range(-0.1, 0.15)), 4, r.range(-0.3, 0.3), r.range(-0.3, 0.3)); }
  else { const c = r.pick(["#ff6a8a", "#ffd23a", "#ffffff", "#c87aff", "#5ab4ff"]); k.cyl(0.015, 0.015, 0.2, x, y + 0.1, z, "#4aa83a", 4); k.ball(0.06, x, y + 0.22, z, c, 1, 0.55, 1, 7); }
}
