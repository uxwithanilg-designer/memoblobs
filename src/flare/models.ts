// Flarepoint Heroes — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex, so
// each part of a hero is one mesh and all the scenery of an arena is one. The four heroes — Brix (broad, plated, a
// crest on the helmet and a hammer on the back), Sora (slim, finned helmet, a scarf), Rook (a wide-brimmed hat over
// goggles, a hatchet at the belt) and Nova (a dome helmet with an antenna, a glowing pack) — with legs, arms, a head
// and a torso that move, a gun in the hands and team lights on the chest and visor. The eight guns (first and third
// person), your arms for the first-person view, the four throws, the relic gem, the cart and its rails, the Warden (a
// giant walker with a glowing core, cannon arms and rocket pods) and its drones, the jump pads, and every prop and tree
// the arenas use, plus the hills, mesas, cliffs, towers and icebergs beyond the walls.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Arena, Backdrop, Prop } from "./arenas";
import { Rng, mix, shade } from "./core";
import { GUNS, heroById, type GunId, type HeroId, type Skin } from "./gear";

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
  /** an already coloured geometry (a copy of it), placed */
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

// ==================================================================== heroes
export interface HeroRig {
  root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  gun: THREE.Group; gunId: GunId | ""; hero: HeroId;
  glows: THREE.Mesh[];
  scarf: THREE.Mesh | null;
}
const HIP = 0.92;
function mesh(g: THREE.BufferGeometry, m: THREE.Material, shadow = true) { const o = new THREE.Mesh(g, m); o.castShadow = shadow; return o; }

/** a hero: part meshes in a little skeleton of groups, coloured by their skin, with team lights */
export function makeHero(hero: HeroId, skin: Skin, team: string, mat: THREE.Material, glowMat: THREE.Material): HeroRig {
  const H = heroById(hero);
  const suit = skin.suit, plate = skin.plate, visor = skin.visor, skinC = H.skin, dark = shade(suit, -0.35), boot = shade(suit, -0.25);
  const wide = hero === "brix" ? 1.14 : hero === "sora" ? 0.92 : 1;
  const root = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  const armL = new THREE.Group(), armR = new THREE.Group(), legL = new THREE.Group(), legR = new THREE.Group(), gun = new THREE.Group();
  root.add(hips); hips.position.y = HIP; hips.add(torso, legL, legR);
  legL.position.set(-0.14 * wide, 0, 0); legR.position.set(0.14 * wide, 0, 0);
  torso.add(head, armL, armR, gun);
  head.position.set(0, 0.58, 0);
  armL.position.set(-0.34 * wide, 0.46, 0); armR.position.set(0.34 * wide, 0.46, 0);
  gun.position.set(0.1, 0.3, -0.36);
  const glows: THREE.Mesh[] = [];
  // legs
  for (const [leg, s] of [[legL, -1], [legR, 1]] as const) {
    const k = new Kit();
    k.rbox(0.21 * wide, 0.46, 0.23, 0.07, 0, -0.23, 0, suit);
    k.rbox(0.2 * wide, 0.42, 0.22, 0.07, 0, -0.62, 0.01, suit);
    k.rbox(0.18 * wide, 0.16, 0.08, 0.04, 0, -0.44, -0.12, plate);
    k.rbox(0.24 * wide, 0.16, 0.34, 0.06, 0, -0.85, -0.04, boot);
    k.box(0.24 * wide, 0.04, 0.34, 0, -0.92, -0.04, dark);
    leg.add(mesh(k.build(), mat));
    void s;
  }
  // torso: belt, chest, plates, shoulder pads, backpack
  {
    const k = new Kit();
    k.rbox(0.48 * wide, 0.18, 0.3, 0.06, 0, 0.02, 0, dark);
    k.box(0.12, 0.1, 0.04, 0, 0.02, -0.16, "#d8c060");
    k.rbox(0.52 * wide, 0.52, 0.34, 0.12, 0, 0.32, 0, suit);
    k.rbox(0.44 * wide, 0.3, 0.08, 0.06, 0, 0.36, -0.15, plate);
    k.rbox(0.2, 0.1, 0.12, 0.04, 0, 0.6, 0, skinC);
    for (const s of [-1, 1]) k.rbox(0.24 * wide, 0.14, 0.32, 0.06, s * 0.3 * wide, 0.56, 0, plate, 0, 0, s * 0.25);
    if (hero === "brix") {
      // the hammer on the back
      k.cyl(0.035, 0.035, 0.9, 0.08, 0.38, 0.24, "#6a4a2a", 8, 0, 0.5);
      k.rbox(0.26, 0.2, 0.2, 0.04, 0.3, 0.74, 0.24, "#8a8e96", 0, 0, 0.5);
      k.rbox(0.28, 0.32, 0.14, 0.05, -0.05, 0.3, 0.22, dark);
    } else if (hero === "sora") {
      k.rbox(0.2, 0.28, 0.1, 0.04, 0, 0.32, 0.2, dark);
      k.cyl(0.025, 0.025, 0.7, -0.12, 0.42, 0.24, "#e8e8f0", 6, 0, -0.7);
    } else if (hero === "rook") {
      k.rbox(0.32, 0.36, 0.16, 0.06, 0, 0.3, 0.22, "#7a5a3a");
      k.rbox(0.1, 0.3, 0.05, 0.02, -0.22, -0.02, -0.12, "#8a8e96", 0, 0, 0.3);
      k.cyl(0.02, 0.02, 0.26, -0.24, 0.02, -0.12, "#5a3a1a", 6, 0, 0.3);
      k.torus(0.08, 0.025, 0.32 * wide, 0.12, 0.06, "#5a5a60", 0, 1.57);
    } else {
      k.rbox(0.34, 0.4, 0.18, 0.08, 0, 0.32, 0.22, dark);
      k.cyl(0.05, 0.05, 0.22, -0.1, 0.34, 0.33, "#8a8e96", 8, 1.57);
      k.cyl(0.05, 0.05, 0.22, 0.1, 0.34, 0.33, "#8a8e96", 8, 1.57);
    }
    torso.add(mesh(k.build(), mat));
    // team light on the chest
    const gk = new Kit(); gk.rbox(0.2, 0.05, 0.03, 0.015, 0, 0.44, -0.196, team);
    if (hero === "nova") { gk.ball(0.07, -0.1, 0.34, 0.44, visor); gk.ball(0.07, 0.1, 0.34, 0.44, visor); }
    const gm = mesh(gk.build(), glowMat, false); torso.add(gm); glows.push(gm);
  }
  // head: helmet, face, visor
  {
    const k = new Kit();
    k.rbox(0.28, 0.16, 0.24, 0.06, 0, 0.0, -0.04, skinC);
    k.rbox(0.42, 0.36, 0.42, 0.14, 0, 0.15, 0, hero === "rook" ? suit : plate);
    k.rbox(0.36, 0.1, 0.06, 0.03, 0, 0.06, -0.2, dark);
    if (hero === "brix") { k.rbox(0.08, 0.16, 0.38, 0.03, 0, 0.36, 0.02, plate); k.rbox(0.48, 0.12, 0.3, 0.05, 0, 0.0, 0.04, plate); }
    if (hero === "sora") { for (const s of [-1, 1]) k.cone(0.05, 0.26, s * 0.2, 0.3, 0.06, plate, 4, -0.5, s * -0.5); k.torus(0.17, 0.05, 0, -0.06, 0.0, plate, 1.57); }
    if (hero === "rook") { k.cyl(0.38, 0.38, 0.04, 0, 0.3, 0, shade(suit, -0.1), 18); k.cyl(0.2, 0.22, 0.16, 0, 0.4, 0, shade(suit, -0.05), 14); k.torus(0.205, 0.022, 0, 0.34, 0, plate, 1.57); }
    if (hero === "nova") { k.cyl(0.012, 0.012, 0.3, 0.14, 0.42, 0.06, "#8a8e96", 5); }
    head.add(mesh(k.build(), mat));
    const gk = new Kit();
    if (hero === "nova") { gk.ball(0.12, 0, 0.14, -0.15, visor, 1.4, 0.8, 0.5); gk.ball(0.035, 0.14, 0.58, 0.06, visor); }
    else if (hero === "rook") { gk.rbox(0.13, 0.08, 0.04, 0.03, -0.08, 0.17, -0.21, visor); gk.rbox(0.13, 0.08, 0.04, 0.03, 0.08, 0.17, -0.21, visor); }
    else gk.rbox(0.34, 0.1, 0.05, 0.035, 0, 0.17, -0.2, visor);
    const gm = mesh(gk.build(), glowMat, false); head.add(gm); glows.push(gm);
  }
  // arms
  for (const [arm, s] of [[armL, -1], [armR, 1]] as const) {
    const k = new Kit();
    k.rbox(0.17 * wide, 0.34, 0.18, 0.07, 0, -0.17, 0, suit);
    k.rbox(0.16 * wide, 0.3, 0.17, 0.07, 0, -0.45, 0, suit);
    k.rbox(0.18 * wide, 0.12, 0.19, 0.05, 0, -0.38, 0, plate);
    k.rbox(0.17, 0.14, 0.18, 0.06, 0, -0.63, 0, hero === "brix" ? dark : shade(skinC, -0.1));
    arm.add(mesh(k.build(), mat));
    void s;
  }
  let scarf: THREE.Mesh | null = null;
  if (hero === "sora") {
    const k = new Kit(); k.rbox(0.1, 0.04, 0.5, 0.02, 0, 0, 0.25, plate);
    scarf = mesh(k.build(), mat); scarf.position.set(0.1, 0.52, 0.16); torso.add(scarf);
  }
  return { root, hips, torso, head, armL, armR, legL, legR, gun, gunId: "", hero, glows, scarf };
}

// ==================================================================== guns (pointing along -z, grip at the origin)
const gunCache = new Map<string, THREE.BufferGeometry>();
export function gunGeo(id: GunId): THREE.BufferGeometry {
  const hit = gunCache.get(id);
  if (hit) return hit;
  const G = GUNS[id], body = G.col, dark = "#26282e", metal = "#8a8e98", acc = id === "sunspark" ? "#fff0a0" : "#e8a030";
  const k = new Kit();
  const grip = (x = 0) => k.rbox(0.05, 0.14, 0.07, 0.015, x, -0.07, 0.02, dark, 0, 0.25);
  switch (id) {
    case "ranger":
      k.rbox(0.07, 0.11, 0.46, 0.02, 0, 0.03, -0.1, body);
      k.rbox(0.06, 0.07, 0.26, 0.02, 0, 0.03, -0.42, dark);
      k.cyl(0.014, 0.014, 0.2, 0, 0.04, -0.62, metal, 8, 1.57);
      k.rbox(0.05, 0.17, 0.08, 0.015, 0, -0.08, -0.16, dark, 0, -0.25);
      k.rbox(0.055, 0.09, 0.22, 0.02, 0, 0.0, 0.22, body);
      k.box(0.02, 0.04, 0.16, 0, 0.11, -0.12, dark);
      k.box(0.075, 0.02, 0.12, 0, 0.065, -0.32, acc);
      grip();
      break;
    case "striker":
      k.rbox(0.08, 0.13, 0.56, 0.025, 0, 0.03, -0.12, body);
      k.cyl(0.015, 0.015, 0.16, 0, 0.04, -0.48, metal, 8, 1.57);
      k.rbox(0.05, 0.15, 0.08, 0.015, 0, -0.08, 0.06, dark);
      k.cyl(0.03, 0.03, 0.16, 0, 0.14, -0.14, dark, 10, 1.57);
      k.box(0.07, 0.02, 0.06, 0, 0.12, -0.14, dark);
      k.box(0.085, 0.03, 0.2, 0, 0.03, -0.3, acc);
      grip(0);
      k.parts[k.parts.length - 1].translate(0, 0, -0.16);
      break;
    case "hornet":
      k.rbox(0.07, 0.1, 0.32, 0.02, 0, 0.03, -0.08, body);
      k.cyl(0.014, 0.014, 0.12, 0, 0.04, -0.29, metal, 8, 1.57);
      k.rbox(0.045, 0.24, 0.06, 0.012, 0, -0.12, -0.12, dark);
      k.box(0.03, 0.04, 0.2, 0, -0.0, 0.16, dark);
      k.box(0.075, 0.02, 0.1, 0, 0.065, -0.1, acc);
      grip();
      break;
    case "thunder":
      k.cyl(0.026, 0.026, 0.62, 0, 0.06, -0.32, metal, 10, 1.57);
      k.cyl(0.022, 0.022, 0.5, 0, 0.0, -0.26, dark, 10, 1.57);
      k.rbox(0.07, 0.07, 0.18, 0.02, 0, 0.005, -0.36, "#8a5a2a");
      k.rbox(0.07, 0.11, 0.2, 0.02, 0, 0.04, -0.02, body);
      k.rbox(0.06, 0.12, 0.3, 0.03, 0, -0.01, 0.22, "#8a5a2a", 0, -0.12);
      grip();
      break;
    case "longshot":
      k.rbox(0.07, 0.1, 0.42, 0.02, 0, 0.02, -0.06, body);
      k.cyl(0.016, 0.016, 0.62, 0, 0.04, -0.55, metal, 8, 1.57);
      k.cyl(0.026, 0.026, 0.08, 0, 0.04, -0.86, dark, 8, 1.57);
      k.cyl(0.032, 0.032, 0.3, 0, 0.13, -0.08, dark, 12, 1.57);
      k.cyl(0.04, 0.04, 0.05, 0, 0.13, -0.24, dark, 12, 1.57);
      k.box(0.02, 0.05, 0.03, 0, 0.08, -0.08, dark);
      k.rbox(0.06, 0.12, 0.3, 0.03, 0, -0.01, 0.28, body, 0, -0.1);
      k.rbox(0.04, 0.1, 0.06, 0.01, 0, -0.07, -0.1, dark);
      k.box(0.075, 0.02, 0.1, 0, 0.07, -0.2, acc);
      grip();
      break;
    case "brute":
      k.rbox(0.1, 0.15, 0.58, 0.03, 0, 0.03, -0.12, body);
      k.cyl(0.03, 0.03, 0.34, 0, 0.04, -0.56, dark, 10, 1.57);
      for (let i = 0; i < 4; i++) k.torus(0.033, 0.008, 0, 0.04, -0.45 - i * 0.06, metal, 0, 0);
      k.rbox(0.12, 0.14, 0.14, 0.02, 0.0, -0.1, -0.16, "#4a5a3a");
      k.torus(0.06, 0.012, 0, 0.16, -0.1, dark, 0, 1.57, Math.PI);
      k.rbox(0.07, 0.1, 0.24, 0.02, 0, 0.0, 0.26, body);
      k.box(0.105, 0.025, 0.14, 0, 0.09, -0.3, acc);
      grip();
      break;
    case "cannon": case "sunspark": {
      const c = id === "sunspark" ? "#ffcf3a" : body;
      k.rbox(0.06, 0.09, 0.2, 0.02, 0, 0.05, -0.08, c);
      k.cyl(0.02, 0.02, 0.2, 0, 0.07, -0.24, id === "sunspark" ? "#fff0a0" : metal, 8, 1.57);
      k.cyl(0.04, 0.04, 0.07, 0, 0.04, -0.06, id === "sunspark" ? "#e8a020" : dark, 8, 1.57);
      k.rbox(0.05, 0.14, 0.07, 0.02, 0, -0.06, 0.04, id === "sunspark" ? "#a8601a" : "#6a4a2a", 0, 0.35);
      if (id === "sunspark") k.ball(0.03, 0, 0.12, -0.04, "#ffffff", 1, 1, 1, 8, 1.5);
      break;
    }
  }
  const g = k.build();
  gunCache.set(id, g);
  return g;
}
/** your arms in the first-person view: sleeves, cuffs and gloves, reaching to the grip and the fore-end */
export function armsGeo(skin: Skin, hero: HeroId): { right: THREE.BufferGeometry; left: THREE.BufferGeometry } {
  const H = heroById(hero), glove = shade(skin.suit, -0.32), wrist = shade(H.skin, -0.05);
  const mk = () => {
    const k = new Kit();
    k.rbox(0.11, 0.11, 0.5, 0.04, 0, 0, 0.28, skin.suit);
    k.rbox(0.125, 0.125, 0.12, 0.04, 0, 0, 0.08, skin.plate);
    k.rbox(0.09, 0.08, 0.05, 0.02, 0, -0.005, 0.03, wrist);
    k.rbox(0.095, 0.085, 0.12, 0.035, 0, -0.01, -0.04, glove);
    return k.build();
  };
  return { right: mk(), left: mk() };
}

// ==================================================================== throws, relic, cart, drones, the Warden
export function throwGeo(kind: "jar" | "star" | "hatchet" | "orb"): THREE.BufferGeometry {
  const k = new Kit();
  if (kind === "jar") { k.ball(0.16, 0, 0, 0, "#c8783e", 1, 1.1, 1, 12); k.cyl(0.07, 0.09, 0.08, 0, 0.17, 0, "#a85a2a", 10); k.cyl(0.012, 0.012, 0.12, 0, 0.26, 0, "#3a2a1a", 5); k.ball(0.035, 0, 0.33, 0, "#ffd23a", 1, 1, 1, 8, 1.5); k.torus(0.16, 0.02, 0, 0.02, 0, "#ffcf5a", 1.57); }
  else if (kind === "star") { for (let i = 0; i < 4; i++) k.cone(0.07, 0.3, Math.cos(i * 1.571) * 0.14, 0, Math.sin(i * 1.571) * 0.14, "#e8eef8", 4, 1.571, 0, -i * 1.571 + 1.571); k.cyl(0.06, 0.06, 0.03, 0, 0, 0, "#ff4a8a", 10); }
  else if (kind === "hatchet") { k.cyl(0.02, 0.02, 0.46, 0, 0, 0, "#6a4a2a", 6); k.rbox(0.03, 0.16, 0.18, 0.01, 0, 0.16, -0.06, "#a8aeb8"); k.box(0.032, 0.18, 0.02, 0, 0.16, -0.15, "#e8eef8"); }
  else { k.ball(0.15, 0, 0, 0, "#3ae0ff", 1, 1, 1, 14, 1.2); k.torus(0.2, 0.018, 0, 0, 0, "#ffffff", 1.2, 0.4); k.torus(0.2, 0.018, 0, 0, 0, "#ffffff", -0.6, 1.4); }
  return k.build();
}
export function relicGeo(): THREE.BufferGeometry {
  const k = new Kit();
  k.geo(new THREE.OctahedronGeometry(0.24, 0), "#5affd0", 0, 0, 0, 0, 0, 0, 1, 1.45, 1, 0.4);
  k.torus(0.2, 0.025, 0, 0, 0, "#ffcf3a", 1.57);
  return k.build();
}
/** the cart: a heavy wagon carrying the glowing Flare core */
export function cartGeo(accent: string): { body: THREE.BufferGeometry; core: THREE.BufferGeometry } {
  const k = new Kit();
  k.rbox(1.5, 0.5, 2.3, 0.08, 0, 0.55, 0, "#5a5e6a");
  k.rbox(1.6, 0.12, 2.4, 0.04, 0, 0.82, 0, "#3a3e48");
  for (const s of [-1, 1]) k.rbox(0.08, 0.6, 2.2, 0.03, s * 0.78, 0.95, 0, "#e8a030");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.cyl(0.28, 0.28, 0.16, sx * 0.72, 0.3, sz * 0.75, "#2a2a30", 14, 0, 1.571); k.cyl(0.12, 0.12, 0.18, sx * 0.72, 0.3, sz * 0.75, "#a8aeb8", 8, 0, 1.571); }
  k.cyl(0.42, 0.48, 0.2, 0, 0.98, 0, "#3a3e48", 16);
  for (let i = 0; i < 4; i++) k.box(0.08, 1.1, 0.08, Math.cos(i * 1.571 + 0.785) * 0.4, 1.55, Math.sin(i * 1.571 + 0.785) * 0.4, "#8a8e98");
  k.cyl(0.46, 0.46, 0.12, 0, 2.12, 0, "#3a3e48", 16);
  k.box(0.3, 0.3, 0.06, 0, 0.62, -1.17, "#ffd23a");
  const c = new Kit();
  c.cyl(0.3, 0.3, 0.95, 0, 1.58, 0, accent, 16);
  return { body: k.build(), core: c.build() };
}
export function droneGeo(): { body: THREE.BufferGeometry; eye: THREE.BufferGeometry } {
  const k = new Kit();
  k.rbox(0.5, 0.2, 0.5, 0.08, 0, 0, 0, "#4a4e5a");
  k.rbox(0.36, 0.14, 0.36, 0.06, 0, 0.14, 0, "#c83a2a");
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; k.box(0.5, 0.04, 0.06, Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3, "#3a3e48", -a); k.cyl(0.18, 0.18, 0.02, Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52, "#8a8e98", 12); }
  const e = new Kit(); e.ball(0.09, 0, -0.02, -0.25, "#ff3a2a", 1, 1, 0.6, 10);
  return { body: k.build(), eye: e.build() };
}
export interface WardenRig { root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; core: THREE.Mesh; eye: THREE.Mesh; glows: THREE.Mesh[] }
export function makeWarden(col: string, mat: THREE.Material, glowMat: THREE.Material, coreMat: THREE.Material): WardenRig {
  const body = col, dark = shade(col, -0.45), metal = "#8a8e98", trim = "#ffcf3a";
  const root = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  const armL = new THREE.Group(), armR = new THREE.Group(), legL = new THREE.Group(), legR = new THREE.Group();
  root.add(hips); hips.position.y = 3.2; hips.add(torso, legL, legR);
  legL.position.set(-0.95, 0, 0); legR.position.set(0.95, 0, 0);
  torso.add(head, armL, armR);
  head.position.set(0, 2.35, -0.2); armL.position.set(-1.75, 1.85, 0); armR.position.set(1.75, 1.85, 0);
  for (const leg of [legL, legR]) {
    const k = new Kit();
    k.rbox(0.8, 1.5, 0.9, 0.2, 0, -0.7, 0, dark);
    k.rbox(0.9, 0.5, 0.6, 0.15, 0, -0.2, -0.3, body);
    k.ball(0.38, 0, -1.45, -0.1, metal);
    k.rbox(0.7, 1.4, 0.8, 0.2, 0, -2.15, 0.05, body);
    k.rbox(0.6, 0.6, 0.18, 0.08, 0, -1.9, -0.42, trim);
    k.rbox(1.1, 0.4, 1.5, 0.15, 0, -2.98, -0.15, dark);
    leg.add(mesh(k.build(), mat));
  }
  {
    const k = new Kit();
    k.rbox(1.8, 0.7, 1.4, 0.25, 0, 0.1, 0, dark);
    k.rbox(2.8, 2.1, 2.1, 0.45, 0, 1.3, 0, body);
    k.rbox(2.2, 1.2, 0.3, 0.2, 0, 1.15, -1.0, dark);
    k.torus(0.72, 0.1, 0, 1.4, -1.1, trim, 0, 0);
    for (const s of [-1, 1]) { k.rbox(0.9, 0.5, 1.2, 0.18, s * 1.45, 2.3, 0, body, 0, 0, s * -0.2); k.rbox(0.7, 0.9, 0.9, 0.15, s * 0.75, 2.75, 0.75, dark); for (let i = 0; i < 4; i++) k.cyl(0.11, 0.11, 0.2, s * 0.75 + ((i % 2) - 0.5) * 0.34, 3.2, 0.75 + (Math.floor(i / 2) - 0.5) * 0.34, "#c83a2a", 10); }
    k.rbox(2.4, 0.2, 1.8, 0.08, 0, 2.42, 0, trim);
    torso.add(mesh(k.build(), mat));
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 14), coreMat);
  core.position.set(0, 1.4, -1.1); torso.add(core);
  {
    const k = new Kit();
    k.rbox(1.1, 0.75, 1.0, 0.22, 0, 0.3, 0, body);
    k.rbox(1.2, 0.18, 1.1, 0.06, 0, 0.7, 0, dark);
    k.cone(0.12, 0.5, 0, 0.95, 0.2, trim, 6);
    head.add(mesh(k.build(), mat));
  }
  const ek = new Kit(); ek.rbox(0.8, 0.18, 0.08, 0.05, 0, 0.35, -0.5, "#ff5a2a");
  const eye = mesh(ek.build(), glowMat, false); head.add(eye);
  for (const [arm, s] of [[armL, -1], [armR, 1]] as const) {
    const k = new Kit();
    k.ball(0.55, 0, 0, 0, dark);
    k.rbox(0.7, 1.2, 0.7, 0.18, s * 0.1, -0.7, 0, body);
    k.rbox(0.8, 0.8, 1.6, 0.2, s * 0.1, -1.55, -0.35, dark);
    k.cyl(0.22, 0.26, 1.2, s * 0.1, -1.55, -1.5, metal, 12, 1.571);
    k.torus(0.26, 0.06, s * 0.1, -1.55, -2.1, trim, 0, 0);
    arm.add(mesh(k.build(), mat));
  }
  return { root, hips, torso, head, armL, armR, legL, legR, core, eye, glows: [eye] };
}

// ==================================================================== props and trees (coloured geometry to place with Kit.put)
const propCache = new Map<string, THREE.BufferGeometry>();
export function propGeo(kind: Prop | "tree", A: Arena): THREE.BufferGeometry {
  const key = `${kind}:${A.name}`;
  const hit = propCache.get(key);
  if (hit) return hit;
  const k = new Kit(), r = new Rng(kind.length * 31 + A.name.length);
  const leaf = A.night ? "#2a6a4a" : "#4aa040", acc = A.accent, trim = A.trim;
  switch (kind) {
    case "palm": {
      for (let i = 0; i < 7; i++) k.cyl(0.12 - i * 0.008, 0.14 - i * 0.008, 0.7, Math.sin(i * 0.25) * 0.12 * i * 0.2, 0.35 + i * 0.68, 0, i % 2 ? "#a87a4a" : "#946a3e", 8, 0, i * 0.03);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; k.geo(new THREE.ConeGeometry(0.36, 2.2, 4), i % 2 ? "#3a9a3a" : "#5ab84a", Math.cos(a) * 0.9, 4.75, Math.sin(a) * 0.9, 0, -a, 1.25, 1, 1, 0.25); }
      k.ball(0.14, 0.1, 4.65, 0.05, "#6a4a2a"); k.ball(0.14, -0.08, 4.6, -0.08, "#6a4a2a");
      break;
    }
    case "cactus": {
      k.cyl(0.32, 0.36, 2.6, 0, 1.3, 0, "#4a9a4a", 10); k.ball(0.32, 0, 2.6, 0, "#4a9a4a", 1, 0.9, 1, 10);
      for (const s of [-1, 1]) { k.cyl(0.2, 0.2, 0.7, s * 0.55, 1.3, 0, "#4a9a4a", 8, 0, 1.571); k.cyl(0.2, 0.2, 0.9, s * 0.86, 1.75, 0, "#4a9a4a", 8); k.ball(0.2, s * 0.86, 2.2, 0, "#4a9a4a", 1, 1, 1, 8); }
      k.ball(0.12, 0, 2.95, 0, "#ff7ab0", 1, 1, 1, 8);
      break;
    }
    case "pine": case "snowpine": case "tree": case "maple": case "blossom": {
      const snow = kind === "snowpine";
      k.cyl(0.16, 0.22, 1.8, 0, 0.9, 0, "#6a4a2a", 8);
      if (kind === "pine" || snow) {
        for (let i = 0; i < 4; i++) { k.cone(1.5 - i * 0.3, 1.5, 0, 1.6 + i * 0.85, 0, snow ? (i % 2 ? "#3a6a4a" : "#4a7a5a") : i % 2 ? "#2a7a3a" : "#3a8a42", 9); if (snow) k.cone(1.2 - i * 0.28, 0.5, 0, 2.15 + i * 0.85, 0, "#f4f8ff", 9); }
      } else {
        const c1 = kind === "blossom" ? "#ffb0d0" : kind === "maple" ? "#e8702a" : leaf, c2 = kind === "blossom" ? "#ff8ab8" : kind === "maple" ? "#d8502a" : shade(leaf, 0.12);
        for (let i = 0; i < 7; i++) k.ball(r.range(0.7, 1.05), r.range(-0.7, 0.7), 2.6 + r.range(-0.3, 0.6), r.range(-0.7, 0.7), i % 2 ? c1 : c2, 1, 0.85, 1, 10);
      }
      break;
    }
    case "lantern": {
      k.cyl(0.04, 0.04, 2.6, 0, 1.3, 0, "#3a2a2a", 6);
      k.box(0.8, 0.06, 0.06, 0.38, 2.55, 0, "#3a2a2a");
      k.ball(0.26, 0.7, 2.2, 0, "#ff4a2a", 1, 1.25, 1, 12, 0.6);
      k.cyl(0.14, 0.14, 0.06, 0.7, 2.53, 0, "#ffcf3a", 10); k.cyl(0.14, 0.14, 0.06, 0.7, 1.87, 0, "#ffcf3a", 10);
      break;
    }
    case "lamp": {
      k.cyl(0.06, 0.08, 3, 0, 1.5, 0, "#2a2e3a", 8);
      k.cyl(0.14, 0.14, 0.2, 0, 0.1, 0, "#2a2e3a", 8);
      k.box(0.6, 0.05, 0.05, 0.25, 2.95, 0, "#2a2e3a");
      k.cone(0.2, 0.22, 0.5, 2.85, 0, "#2a2e3a", 8);
      k.ball(0.11, 0.5, 2.72, 0, "#fff0c0", 1, 1, 1, 8, A.night ? 1.6 : 0.4);
      break;
    }
    case "barrel": {
      k.cyl(0.36, 0.36, 1.0, 0, 0.5, 0, "#c83a2a", 14); k.torus(0.365, 0.025, 0, 0.2, 0, "#8a8e98", 1.571); k.torus(0.365, 0.025, 0, 0.8, 0, "#8a8e98", 1.571);
      k.cyl(0.33, 0.33, 0.02, 0, 1.0, 0, "#a82a1a", 14);
      break;
    }
    case "rock": {
      k.geo(new THREE.DodecahedronGeometry(0.8, 0), shade(A.cover, -0.1), 0, 0.5, 0, 0.3, 0.5, 0, 1.2, 0.8, 1);
      k.geo(new THREE.DodecahedronGeometry(0.5, 0), shade(A.cover, 0.05), 0.7, 0.3, 0.3, 0.6, 0.2, 0, 1, 0.8, 1);
      break;
    }
    case "bush": {
      for (let i = 0; i < 4; i++) k.ball(r.range(0.4, 0.55), r.range(-0.4, 0.4), 0.4, r.range(-0.4, 0.4), i % 2 ? leaf : shade(leaf, 0.15), 1, 0.8, 1, 9);
      break;
    }
    case "flowers": {
      k.rbox(1.2, 0.4, 0.6, 0.06, 0, 0.2, 0, "#8a5a3a");
      for (let i = 0; i < 9; i++) { k.cyl(0.015, 0.015, 0.25, -0.45 + (i % 5) * 0.22, 0.5, i < 5 ? -0.12 : 0.12, "#3a8a3a", 4); k.ball(0.07, -0.45 + (i % 5) * 0.22, 0.65, i < 5 ? -0.12 : 0.12, r.pick(["#ff5a7a", "#ffd23a", "#ffffff", "#c86aff"]), 1, 1, 1, 6); }
      break;
    }
    case "crystal": {
      for (let i = 0; i < 5; i++) { const a = r.range(0, 6.28), t = r.range(0, 0.5); k.geo(new THREE.OctahedronGeometry(0.4, 0), i % 2 ? acc : shade(acc, 0.25), Math.cos(a) * t, 0.8 + r.range(0, 0.6), Math.sin(a) * t, r.range(-0.3, 0.3), r.range(0, 3), r.range(-0.3, 0.3), 0.8, r.range(2, 3.4), 0.8, 0.5); }
      break;
    }
    case "mushroom": {
      k.cyl(0.18, 0.24, 1.6, 0, 0.8, 0, "#f0e8d8", 10);
      k.ball(0.9, 0, 1.7, 0, "#e84a4a", 1, 0.5, 1, 14);
      for (let i = 0; i < 6; i++) { const a = r.range(0, 6.28), t = r.range(0.2, 0.7); k.ball(0.1, Math.cos(a) * t, 1.95 + (0.7 - t) * 0.3, Math.sin(a) * t, "#ffffff", 1, 0.5, 1, 6); }
      break;
    }
    case "banner": {
      k.cyl(0.05, 0.05, 3.6, 0, 1.8, 0, "#3a2a2a", 6);
      k.ball(0.09, 0, 3.65, 0, "#ffcf3a", 1, 1, 1, 8);
      k.box(0.05, 1.6, 0.9, 0, 2.6, 0.48, acc);
      k.box(0.06, 0.2, 0.9, 0, 3.3, 0.48, trim);
      break;
    }
    case "umbrella": {
      k.cyl(0.03, 0.03, 2.3, 0, 1.15, 0, "#e8e8e8", 6);
      for (let i = 0; i < 8; i++) k.geo(new THREE.ConeGeometry(1.2, 0.5, 8, 1, true, (i / 8) * 6.283, 6.283 / 8), i % 2 ? "#ffffff" : acc, 0, 2.45, 0);
      k.cyl(0.6, 0.6, 0.08, 0, 0.75, 0, "#e8e8e8", 14); k.cyl(0.05, 0.05, 0.75, 0, 0.375, 0, "#a8a8a8", 6);
      break;
    }
    case "tent": {
      k.geo(new THREE.ConeGeometry(1.4, 2.2, 6), acc, 0, 1.1, 0);
      k.cyl(0.03, 0.03, 0.5, 0, 2.4, 0, "#3a2a2a", 5);
      k.box(0.02, 0.3, 0.4, 0, 2.6, 0.2, "#ffffff");
      break;
    }
    case "antenna": {
      k.cyl(0.05, 0.05, 4, 0, 2, 0, "#c8ccd8", 6);
      for (let i = 0; i < 4; i++) k.box(0.9 - i * 0.18, 0.04, 0.04, 0, 1.4 + i * 0.7, 0, "#c8ccd8");
      k.ball(0.09, 0, 4.05, 0, "#ff3a2a", 1, 1, 1, 8, 1.2);
      k.cyl(0.45, 0.2, 0.3, 0.3, 3, 0, "#e8ecf4", 12, 0, -0.8);
      break;
    }
    case "pylon": {
      k.box(0.3, 3.4, 0.3, 0, 1.7, 0, "#4a4e5a");
      k.box(1.4, 0.12, 0.12, 0, 3.2, 0, "#4a4e5a");
      for (const s of [-1, 1]) k.ball(0.1, s * 0.6, 3.05, 0, acc, 1, 1, 1, 8, 1.2);
      break;
    }
    case "statue": {
      k.rbox(1.0, 0.9, 1.0, 0.06, 0, 0.45, 0, "#c8c4bc");
      k.rbox(0.5, 0.9, 0.35, 0.12, 0, 1.4, 0, "#d8d4cc"); k.ball(0.24, 0, 2.05, 0, "#d8d4cc");
      k.rbox(0.14, 0.7, 0.14, 0.05, 0.36, 1.75, 0, "#d8d4cc", 0, 0, -0.5); k.rbox(0.14, 0.6, 0.14, 0.05, -0.32, 1.3, 0, "#d8d4cc");
      k.geo(new THREE.OctahedronGeometry(0.16, 0), acc, 0.56, 2.15, 0, 0, 0, 0, 1, 1.4, 1, 0.6);
      break;
    }
  }
  const g = k.build();
  propCache.set(key, g);
  return g;
}
export function disposeModels() { for (const g of propCache.values()) g.dispose(); propCache.clear(); for (const g of gunCache.values()) g.dispose(); gunCache.clear(); }

// ==================================================================== beyond the walls
/** the scenery past the arena's edge: rings of mesas, peaks, towers, dunes, trees or ice, fading into the fog */
export function backdropGeo(kind: Backdrop, col: string, half: number, seed: number): THREE.BufferGeometry {
  const k = new Kit(), r = new Rng(seed);
  const ring = (R0: number, R1: number, n: number, f: (x: number, z: number, s: number, a: number) => void) => {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r.range(-0.1, 0.1), R = r.range(R0, R1); f(Math.cos(a) * R, Math.sin(a) * R, r.range(0.7, 1.3), a); }
  };
  const near = half + 14, far = half + 70;
  switch (kind) {
    case "mesa": case "dunes":
      ring(near, far, 22, (x, z, s) => {
        if (kind === "mesa") { const h = r.range(8, 22) * s; k.cyl(r.range(6, 12) * s, r.range(8, 15) * s, h, x, h / 2 - 1, z, mix(col, "#ffd0a0", r.range(0, 0.3)), 7); k.cyl(r.range(6, 11) * s, r.range(6, 11) * s, 1.2, x, h - 0.6, z, shade(col, 0.15), 7); }
        else k.ball(r.range(12, 22) * s, x, -4, z, mix(col, "#ffffff", r.range(0, 0.2)), 1.6, 0.45, 1, 12);
      });
      break;
    case "mountains": case "ice":
      ring(near + 10, far + 20, 18, (x, z, s) => {
        const h = r.range(18, 38) * s, rr = r.range(12, 20) * s;
        k.cone(rr, h, x, h / 2 - 2, z, shade(col, r.range(-0.12, 0.05)), 6, 0, 0, r.range(0, 3));
        k.cone(rr * 0.42, h * 0.42, x, h - h * 0.21 - 2, z, kind === "ice" ? "#e8f4ff" : "#f8fbff", 6, 0, 0, r.range(0, 3));
      });
      break;
    case "sea": case "clouds":
      ring(near + 30, far + 30, 9, (x, z, s) => { k.ball(r.range(6, 12) * s, x, -2, z, kind === "clouds" ? "#ffffff" : "#5a9a4a", 1.4, 0.6, 1, 10); if (kind === "sea" && r.chance(0.35)) { k.cyl(0.8, 1, 8, x + 3, 4, z, "#f4f0e8", 10); k.cyl(1.1, 1.1, 1, x + 3, 8.4, z, "#c83a2a", 10); } });
      break;
    case "city": case "space":
      ring(near, far, 40, (x, z, s) => {
        const h = r.range(10, 40) * s, w = r.range(4, 9);
        k.box(w, h, w, x, h / 2 - 1, z, shade(col, r.range(-0.2, 0.15)), r.range(0, 1.5));
        if (r.chance(0.4)) k.box(w * 0.6, 3, w * 0.6, x, h + 0.5, z, shade(col, 0.2));
        if (kind === "space" && r.chance(0.3)) k.ball(w * 0.5, x, h + 2, z, "#c8d0e0", 1, 0.6, 1, 10);
      });
      break;
    case "jungle": case "hills":
      ring(near, far, 30, (x, z, s) => {
        if (kind === "jungle") { const h = r.range(10, 18) * s; k.cyl(0.6, 0.8, h, x, h / 2, z, "#4a3a2a", 6); k.ball(r.range(5, 8) * s, x, h, z, shade(col, r.range(-0.1, 0.12)), 1, 0.7, 1, 9); }
        else { k.ball(r.range(14, 24) * s, x, -6, z, shade(col, r.range(-0.1, 0.1)), 1.5, 0.5, 1, 12); if (r.chance(0.25)) { k.cyl(0.4, 0.6, 9, x * 0.92, 4, z * 0.92, "#f4f0e8", 8); for (let i = 0; i < 4; i++) k.box(0.4, 5, 0.1, x * 0.92, 8.5, z * 0.92 - 0.6, "#ffffff", 0, 0, i * 1.571); } }
      });
      break;
    case "cave":
      ring(near - 4, near + 18, 40, (x, z, s) => { const h = r.range(12, 30) * s; k.cone(r.range(3, 6), h, x, h / 2 - 1, z, shade(col, r.range(-0.1, 0.1)), 6); if (r.chance(0.4)) k.geo(new THREE.OctahedronGeometry(1.4, 0), "#8ae0ff", x * 0.97, r.range(1, 4), z * 0.97, 0, r.range(0, 3), 0.3, 1, 2.5, 1, 0.5); });
      break;
  }
  return k.build();
}
