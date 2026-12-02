// Honk Out — every model, built in code from smooth shapes (rounded boxes, cylinders, spheres, capsules, cones) and
// merged into one mesh each, coloured per vertex, in a glossy toy look: vehicles with a paint-coloured roof (the colour
// you read from above), a glass cabin, chrome bumpers, head and tail lights, chunky tyres and big cartoon eyes on the
// windscreen, plus each one's own kit (a taxi sign, a police light bar, bus windows, an ice-cream cone, a fire ladder…);
// round little passengers in their colour's shirt with all sorts of hair and hats; district buildings with windows,
// doors, awnings and roofs; trees, street things, coins, keys and locks. Vehicles face +x, people and buildings face
// +z; everything stands on y = 0, in world units (a parking cell is 1).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Rng, mix, shade } from "./core";
import { VSPEC, type BStyle, type PStyle, type PropKind, type TreeKind, type VType } from "./models";

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** collects coloured, placed shapes and merges them into one geometry */
class Build {
  private parts: THREE.BufferGeometry[] = [];
  put(g: THREE.BufferGeometry, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    if (g.getAttribute("uv")) g.deleteAttribute("uv");
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz); _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    const n = g.getAttribute("position").count;
    if (!g.index) { const idx: number[] = []; for (let i = 0; i < n; i++) idx.push(i); g.setIndex(idx); }
    _c.set(col);
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }
  done(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false) ?? new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}
const rbox = (w: number, h: number, d: number, r = 0.06, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 14) => new THREE.ConeGeometry(r, h, seg);
const sph = (r: number, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const ico = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);
const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 3, 8);
const tor = (R: number, r: number) => new THREE.TorusGeometry(R, r, 8, 18);

const GLASS = "#2c3a58", TYRE = "#24242c", HUB = "#d2d6e0", CHROME = "#dfe3ea", HEAD = "#fff4b0", TAIL = "#ff3c3c", INK = "#16161e", WHITE = "#ffffff";
const BIG = new Set<VType>(["van", "ambulance", "icecream", "camper", "bus", "school"]);
const HAUL = new Set<VType>(["truck", "fire", "garbage", "pickup"]);

// ---------------------------------------------------------------- vehicles
export function vehicle(type: VType, paint: string): THREE.BufferGeometry {
  const len = VSPEC[type].len, L = len - 0.16, W = 0.74, b = new Build();
  const light = shade(paint, 0.38), dark = shade(paint, -0.3);
  const wr = len === 3 ? 0.15 : 0.13, y0 = wr * 0.85;
  const wheel = (x: number, r = wr) => { for (const z of [-1, 1]) { b.put(cyl(r, r, 0.12, 12), TYRE, x, r, z * (W / 2 - 0.05), Math.PI / 2); b.put(cyl(r * 0.52, r * 0.52, 0.125, 10), HUB, x, r, z * (W / 2 - 0.045), Math.PI / 2); } };
  const eyes = (x: number, y: number, s = 1, spread = 0.135) => {
    for (const z of [-1, 1]) {
      b.put(sph(0.085 * s, 12, 8), WHITE, x, y, z * spread * s, 0, 0, 0, 0.55, 1, 1);
      b.put(sph(0.046 * s, 10, 8), INK, x + 0.04 * s, y - 0.008, z * spread * s * 0.96);
      b.put(sph(0.016 * s, 6, 4), WHITE, x + 0.07 * s, y + 0.018 * s, z * spread * s * 0.9);
    }
  };
  const lights = (yl: number, len2: number) => {
    for (const z of [-1, 1]) { b.put(sph(0.05, 10, 8), HEAD, len2 / 2 - 0.01, yl, z * 0.25, 0, 0, 0, 0.6, 1, 1); b.put(rbox(0.04, 0.07, 0.12, 0.015), TAIL, -len2 / 2 + 0.005, yl, z * 0.25); }
  };
  if (BIG.has(type)) {
    const h = type === "bus" || type === "school" ? 0.64 : 0.6;
    b.put(rbox(L, h, W, 0.13, 2), paint, 0, y0 + h / 2, 0);
    b.put(rbox(L * 0.94, 0.17, W + 0.014, 0.05), GLASS, L * 0.01, y0 + h * 0.7, 0);
    b.put(rbox(L * 0.97, 0.05, W * 0.9, 0.024), light, 0, y0 + h + 0.012, 0);
    // window pillars along the sides
    for (let x = -L / 2 + 0.4; x < L / 2 - 0.3; x += type === "bus" || type === "school" ? 0.36 : 0.5) b.put(box(0.05, 0.18, W + 0.02), paint, x, y0 + h * 0.7, 0);
    b.put(rbox(0.06, 0.12, W * 0.92, 0.02), CHROME, L / 2 - 0.01, y0 + 0.07, 0); b.put(rbox(0.06, 0.12, W * 0.92, 0.02), CHROME, -L / 2 + 0.01, y0 + 0.07, 0);
    lights(y0 + 0.16, L);
    eyes(L / 2 - 0.01, y0 + h * 0.7, 1.15);
    if (type === "school") { b.put(box(L * 0.99, 0.04, W + 0.012), INK, 0, y0 + h * 0.42, 0); b.put(rbox(0.12, 0.2, 0.04, 0.02), "#ff3a3a", L / 2 - 0.25, y0 + h * 0.4, W / 2 + 0.02); }
    if (type === "ambulance") { b.put(rbox(0.36, 0.03, 0.36, 0.012), WHITE, -0.05, y0 + h + 0.05, 0); b.put(box(0.26, 0.035, 0.07), "#ff3a3a", -0.05, y0 + h + 0.06, 0); b.put(box(0.07, 0.035, 0.26), "#ff3a3a", -0.05, y0 + h + 0.06, 0); b.put(rbox(0.1, 0.07, 0.3, 0.02), "#5aa8ff", L / 2 - 0.15, y0 + h + 0.05, 0); }
    if (type === "icecream") { b.put(cone(0.13, 0.32, 14), "#e8b86a", -0.1, y0 + h + 0.2, 0, Math.PI); b.put(sph(0.15), "#ff9ad0", -0.1, y0 + h + 0.4, 0); b.put(sph(0.05), "#ff3a5a", -0.1, y0 + h + 0.55, 0); }
    if (type === "camper") { b.put(rbox(L * 0.5, 0.12, W * 0.8, 0.04), WHITE, -L * 0.15, y0 + h + 0.07, 0); b.put(box(L * 0.99, 0.05, W + 0.012), WHITE, 0, y0 + h * 0.38, 0); }
    if (type === "van") b.put(rbox(L * 0.6, 0.04, W * 0.7, 0.015), dark, -0.05, y0 + h + 0.04, 0);
    const n = len === 3 ? 3 : 2;
    for (let i = 0; i < n; i++) wheel(n === 3 ? [-L / 2 + 0.38, -L / 2 + 0.85, L / 2 - 0.4][i] : i ? L / 2 - 0.24 : -L / 2 + 0.24);
    return b.done();
  }
  if (HAUL.has(type)) {
    const cabL = 0.62, cx = L / 2 - cabL / 2;
    b.put(rbox(cabL, 0.5, W, 0.12, 2), paint, cx, y0 + 0.25, 0);
    b.put(rbox(cabL * 0.62, 0.17, W + 0.012, 0.05), GLASS, cx + 0.06, y0 + 0.36, 0);
    b.put(rbox(cabL * 0.7, 0.04, W * 0.88, 0.02), light, cx - 0.02, y0 + 0.51, 0);
    eyes(L / 2 - 0.005, y0 + 0.36, 1);
    b.put(rbox(0.06, 0.1, W * 0.92, 0.02), CHROME, L / 2 - 0.01, y0 + 0.06, 0);
    lights(y0 + 0.14, L);
    const bedL = L - cabL - 0.04, bx = -L / 2 + bedL / 2;
    if (type === "pickup") {
      b.put(rbox(bedL, 0.12, W, 0.04), dark, bx, y0 + 0.08, 0);
      for (const z of [-1, 1]) b.put(rbox(bedL, 0.16, 0.06, 0.02), paint, bx, y0 + 0.2, z * (W / 2 - 0.03));
      b.put(rbox(0.06, 0.16, W, 0.02), paint, -L / 2 + 0.03, y0 + 0.2, 0);
      b.put(rbox(0.3, 0.18, 0.3, 0.03), "#c08a4a", bx, y0 + 0.24, 0.1);
    } else if (type === "fire") {
      b.put(rbox(bedL, 0.46, W, 0.08), paint, bx, y0 + 0.23, 0);
      for (let x = bx - bedL / 2 + 0.2; x < bx + bedL / 2; x += 0.34) b.put(box(0.2, 0.1, 0.04), CHROME, x, y0 + 0.28, W / 2 + 0.01);
      for (const z of [-1, 1]) b.put(box(bedL + 0.3, 0.04, 0.04), "#c8ccd8", bx + 0.15, y0 + 0.56, z * 0.18);
      for (let x = bx - bedL / 2 + 0.05; x < bx + bedL / 2 + 0.3; x += 0.16) b.put(box(0.03, 0.03, 0.36), "#c8ccd8", x, y0 + 0.56, 0);
      b.put(rbox(0.1, 0.06, 0.32, 0.02), "#ff3a3a", cx, y0 + 0.55, 0); b.put(rbox(0.1, 0.06, 0.12, 0.02), "#5aa8ff", cx, y0 + 0.56, 0);
    } else {
      // truck and garbage truck: a big box
      const h = 0.62;
      b.put(rbox(bedL, h, W, 0.08), type === "garbage" ? paint : light, bx, y0 + h / 2 + 0.02, 0);
      if (type === "garbage") for (let x = bx - bedL / 2 + 0.15; x < bx + bedL / 2; x += 0.22) b.put(box(0.06, h * 0.8, W + 0.016), dark, x, y0 + h / 2 + 0.02, 0);
      else { b.put(box(bedL * 0.98, 0.1, W + 0.012), paint, bx, y0 + h * 0.55, 0); b.put(rbox(bedL * 0.96, 0.04, W * 0.92, 0.015), paint, bx, y0 + h + 0.03, 0); }
    }
    const n = len === 3 ? 3 : 2;
    for (let i = 0; i < n; i++) wheel(n === 3 ? [-L / 2 + 0.35, -L / 2 + 0.75, L / 2 - 0.32][i] : i ? L / 2 - 0.26 : -L / 2 + 0.26);
    return b.done();
  }
  if (type === "tractor") {
    b.put(rbox(L * 0.55, 0.26, W * 0.5, 0.07), paint, L * 0.18, y0 + 0.2, 0);
    b.put(rbox(L * 0.36, 0.2, W * 0.6, 0.06), dark, -L * 0.2, y0 + 0.16, 0);
    for (const x of [-L * 0.36, -L * 0.04]) for (const z of [-1, 1]) b.put(box(0.035, 0.36, 0.035), "#3a3a44", x, y0 + 0.44, z * 0.24);
    b.put(rbox(L * 0.42, 0.04, W * 0.7, 0.015), paint, -L * 0.2, y0 + 0.63, 0);
    b.put(cyl(0.03, 0.03, 0.22, 8), "#3a3a44", L * 0.3, y0 + 0.42, 0.08);
    eyes(L * 0.45, y0 + 0.24, 0.8, 0.1);
    for (const z of [-1, 1]) { b.put(cyl(0.24, 0.24, 0.14, 18), TYRE, -L * 0.28, 0.24, z * (W / 2 - 0.02), Math.PI / 2); b.put(cyl(0.12, 0.12, 0.145, 10), "#ffd23f", -L * 0.28, 0.24, z * (W / 2 - 0.02), Math.PI / 2); }
    for (const z of [-1, 1]) { b.put(cyl(0.12, 0.12, 0.1, 14), TYRE, L * 0.32, 0.12, z * (W / 2 - 0.08), Math.PI / 2); b.put(cyl(0.06, 0.06, 0.105, 8), "#ffd23f", L * 0.32, 0.12, z * (W / 2 - 0.08), Math.PI / 2); }
    return b.done();
  }
  if (type === "tuktuk") {
    b.put(rbox(L * 0.9, 0.24, W * 0.86, 0.1), paint, -0.02, y0 + 0.14, 0);
    b.put(rbox(L * 0.7, 0.05, W * 0.92, 0.025), light, -0.06, y0 + 0.6, 0);
    for (const x of [-L * 0.36, L * 0.22]) for (const z of [-1, 1]) b.put(box(0.03, 0.34, 0.03), "#3a3a44", x, y0 + 0.42, z * 0.3);
    b.put(rbox(0.06, 0.2, W * 0.6, 0.02), GLASS, L * 0.22, y0 + 0.38, 0);
    eyes(L * 0.26, y0 + 0.36, 0.85, 0.11);
    lights(y0 + 0.18, L * 0.92);
    for (const z of [-1, 1]) { b.put(cyl(wr, wr, 0.1, 14), TYRE, -L * 0.25, wr, z * (W / 2 - 0.08), Math.PI / 2); }
    b.put(cyl(wr, wr, 0.1, 14), TYRE, L * 0.3, wr, 0, Math.PI / 2);
    return b.done();
  }
  // cars: sedan, taxi, police, hatch, sport, mini, jeep, limo
  const bodyH = type === "sport" ? 0.21 : type === "jeep" ? 0.31 : type === "mini" ? 0.27 : 0.25;
  b.put(rbox(L, bodyH, W, type === "mini" ? 0.11 : 0.09, 2), paint, 0, y0 + bodyH / 2, 0);
  b.put(rbox(0.07, 0.1, W * 0.9, 0.03), CHROME, L / 2 - 0.02, y0 + 0.07, 0); b.put(rbox(0.07, 0.1, W * 0.9, 0.03), CHROME, -L / 2 + 0.02, y0 + 0.07, 0);
  const cl = L * (type === "sport" ? 0.42 : type === "mini" ? 0.6 : type === "hatch" ? 0.58 : type === "limo" ? 0.7 : type === "jeep" ? 0.55 : 0.5);
  const cx = type === "hatch" ? -L * 0.11 : type === "jeep" ? -L * 0.08 : -L * 0.04;
  const ch = type === "sport" ? 0.16 : type === "jeep" ? 0.25 : 0.21;
  const cy = y0 + bodyH + ch / 2 - 0.015;
  b.put(rbox(cl, ch, W * 0.84, 0.07, 2), GLASS, cx, cy, 0);
  b.put(rbox(cl * 0.92, 0.065, W * 0.82, 0.03), paint, cx - cl * 0.02, cy + ch / 2 - 0.005, 0);
  b.put(box(0.05, ch * 0.92, W * 0.85), paint, cx - cl * (type === "limo" ? 0.15 : 0.08), cy, 0);
  if (type === "limo") b.put(box(0.05, ch * 0.92, W * 0.85), paint, cx + cl * 0.2, cy, 0);
  eyes(cx + cl / 2 + 0.005, cy - 0.005, type === "sport" ? 0.8 : 1);
  lights(y0 + bodyH * 0.62, L);
  if (type === "taxi") { b.put(rbox(0.22, 0.09, 0.32, 0.025), "#ffd23f", cx, cy + ch / 2 + 0.07, 0); b.put(box(0.23, 0.03, 0.1), INK, cx, cy + ch / 2 + 0.07, 0); }
  if (type === "police") { b.put(rbox(0.12, 0.07, 0.2, 0.02), "#ff3a3a", cx, cy + ch / 2 + 0.06, -0.11); b.put(rbox(0.12, 0.07, 0.2, 0.02), "#3a7aff", cx, cy + ch / 2 + 0.06, 0.11); b.put(box(L * 0.98, 0.05, W + 0.01), WHITE, 0, y0 + bodyH * 0.55, 0); }
  if (type === "sport") { for (const z of [-1, 1]) b.put(box(0.03, 0.1, 0.03), INK, -L / 2 + 0.1, y0 + bodyH + 0.05, z * 0.22); b.put(rbox(0.12, 0.03, W * 0.86, 0.012), dark, -L / 2 + 0.1, y0 + bodyH + 0.11, 0); b.put(box(L * 0.6, 0.012, 0.08), WHITE, L * 0.1, y0 + bodyH + 0.002, 0); }
  if (type === "jeep") { b.put(cyl(0.11, 0.11, 0.08, 14), TYRE, -L / 2 - 0.03, y0 + 0.24, 0, 0, 0, Math.PI / 2); for (const z of [-1, 1]) b.put(box(cl * 0.8, 0.025, 0.025), "#3a3a44", cx, cy + ch / 2 + 0.05, z * 0.22); }
  if (type === "mini") b.put(box(L * 0.5, 0.012, 0.08), WHITE, L * 0.18, y0 + bodyH + 0.002, 0);
  const n = len === 3 ? 3 : 2;
  for (let i = 0; i < n; i++) wheel(n === 3 ? [-L / 2 + 0.3, -L / 2 + 0.7, L / 2 - 0.3][i] : i ? L / 2 - (len === 1 ? 0.2 : 0.25) : -L / 2 + (len === 1 ? 0.2 : 0.25));
  return b.done();
}

// ---------------------------------------------------------------- people
const SKIN = ["#ffd8b8", "#f0c090", "#c88a5a", "#8a5a3a", "#5a3a2a"];
const HAIR = ["#2a1a10", "#5a3a1a", "#e0b04a", "#c04a1a", "#1a1a1a", "#8a5a3a"];
export function person(style: PStyle, shirt: string, v: number): THREE.BufferGeometry {
  const r = new Rng(11 + v * 31), b = new Build();
  const skin = style === "robot" ? "#c0c6d2" : SKIN[r.int(0, SKIN.length - 1)];
  const hair = style === "granny" ? "#e8e8f0" : HAIR[r.int(0, HAIR.length - 1)];
  const pants = r.pick(["#2a3a6a", "#3a3a4a", "#5a4a3a", "#1a2a3a", "#4a2a4a"]);
  const k = style === "kid" ? 0.78 : 1;
  for (const x of [-1, 1]) b.put(cap(0.045, 0.1 * k), pants, x * 0.055, 0.095 * k, 0);
  b.put(cap(0.11, 0.12 * k), shirt, 0, 0.29 * k, 0);
  for (const x of [-1, 1]) b.put(cap(0.035, 0.12 * k), shirt, x * 0.135, 0.28 * k, 0, 0, 0, x * 0.18);
  const hy = 0.49 * k;
  if (style === "robot") { b.put(rbox(0.2, 0.18, 0.18, 0.04), skin, 0, hy, 0); b.put(box(0.13, 0.04, 0.02), "#5af0ff", 0, hy + 0.01, 0.09); b.put(cyl(0.012, 0.012, 0.1, 6), "#8a8a9a", 0, hy + 0.14, 0); b.put(sph(0.025), "#ff3a3a", 0, hy + 0.19, 0); return b.done(); }
  b.put(sph(0.1, 10, 7), skin, 0, hy, 0);
  for (const x of [-1, 1]) b.put(sph(0.017, 4, 3), INK, x * 0.035, hy + 0.01, 0.092);
  if (style === "astro") { b.put(sph(0.135), "#f4f6fa", 0, hy, 0, 0, 0, 0, 1, 1, 1); b.put(sph(0.1), "#3a5a8a", 0, hy, 0.05, 0, 0, 0, 1, 0.8, 0.6); return b.done(); }
  b.put(sph(0.104, 10, 6), hair, 0, hy + 0.035, -0.012, 0, 0, 0, 1, 0.66, 1);
  const top = hy + 0.09;
  switch (style) {
    case "cap": b.put(sph(0.105), shade(shirt, -0.25), 0, top - 0.03, 0, 0, 0, 0, 1, 0.5, 1); b.put(box(0.12, 0.015, 0.1), shade(shirt, -0.25), 0, top - 0.04, 0.09); break;
    case "beanie": b.put(sph(0.108), "#e84a4a", 0, top - 0.025, 0, 0, 0, 0, 1, 0.62, 1); b.put(sph(0.03), WHITE, 0, top + 0.045, 0); break;
    case "cowboy": b.put(cyl(0.17, 0.17, 0.015, 16), "#8a5a2a", 0, top - 0.03, 0); b.put(cyl(0.07, 0.085, 0.08, 12), "#8a5a2a", 0, top + 0.01, 0); break;
    case "king": b.put(cyl(0.08, 0.08, 0.06, 10), "#ffc83a", 0, top + 0.005, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.put(cone(0.018, 0.05, 4), "#ffc83a", Math.cos(a) * 0.07, top + 0.055, Math.sin(a) * 0.07); } break;
    case "witch": b.put(cyl(0.16, 0.16, 0.015, 16), "#3a1a4a", 0, top - 0.03, 0); b.put(cone(0.08, 0.22, 12), "#3a1a4a", 0, top + 0.08, 0, 0, 0, 0.15); break;
    case "chef": b.put(cyl(0.08, 0.07, 0.1, 12), WHITE, 0, top + 0.03, 0); b.put(sph(0.09), WHITE, 0, top + 0.09, 0, 0, 0, 0, 1, 0.6, 1); break;
    case "elf": b.put(cone(0.09, 0.2, 12), "#3ab04a", 0, top + 0.06, -0.02, -0.3); b.put(sph(0.025), WHITE, 0, top + 0.15, -0.08); break;
    case "worker": b.put(sph(0.108), "#ffd23f", 0, top - 0.025, 0, 0, 0, 0, 1, 0.55, 1); b.put(box(0.13, 0.015, 0.06), "#ffd23f", 0, top - 0.045, 0.1); break;
    case "tourist": b.put(cyl(0.15, 0.15, 0.012, 16), "#f0e0b0", 0, top - 0.03, 0); b.put(cyl(0.08, 0.09, 0.05, 12), "#f0e0b0", 0, top - 0.005, 0); break;
    case "bun": b.put(sph(0.045), hair, 0, top + 0.02, -0.06); break;
    case "punk": for (let i = 0; i < 4; i++) b.put(cone(0.025, 0.09, 6), "#ff3ab0", 0, top + 0.02, -0.06 + i * 0.04); break;
    case "granny": b.put(sph(0.04), hair, 0, top + 0.01, -0.07); break;
    default: break;
  }
  return b.done();
}

// ---------------------------------------------------------------- buildings
/** a district building, front +z, standing on y = 0 at its centre; cols = wall, roof, accent */
export function building(style: BStyle, cols: string[], seed: number): THREE.BufferGeometry {
  const r = new Rng(seed), b = new Build();
  const [wall, roof, acc] = [cols[0], cols[1] ?? shade(cols[0], -0.3), cols[2] ?? "#ffd23f"];
  const W = r.range(3.0, 4.2), D = r.range(2.6, 3.4);
  const win = () => (r.chance(0.4) ? "#ffe8a0" : "#8ec4ea");
  const frame = shade(wall, -0.28);
  /** a row of windows on all four faces at height y */
  const windows = (w: number, d: number, y: number, h = 0.46, step = 0.78, col?: () => string) => {
    const nx = Math.max(1, Math.floor((w - 0.4) / step)), nz = Math.max(1, Math.floor((d - 0.4) / step));
    for (let i = 0; i < nx; i++) {
      const x = (i - (nx - 1) / 2) * step;
      b.put(box(0.42, h, 0.05), col ? col() : win(), x, y, d / 2 + 0.01); b.put(box(0.5, 0.05, 0.08), frame, x, y - h / 2 - 0.02, d / 2 + 0.02);
      b.put(box(0.42, h, 0.05), col ? col() : win(), x, y, -d / 2 - 0.01);
    }
    for (let i = 0; i < nz; i++) { const z = (i - (nz - 1) / 2) * step; for (const s of [-1, 1]) b.put(box(0.05, h, 0.42), col ? col() : win(), s * (w / 2 + 0.01), y, z); }
  };
  const door = (w = 0.55, h = 0.9, col = "#6a3a1a") => { b.put(rbox(w, h, 0.06, 0.03), col, 0, h / 2, D / 2 + 0.01); b.put(sph(0.03, 6, 4), "#ffd23f", w * 0.3, h * 0.48, D / 2 + 0.05); b.put(box(w + 0.16, 0.06, 0.3), shade(wall, -0.15), 0, 0.03, D / 2 + 0.15); };
  /** a hip roof: a four-sided pyramid over w × d */
  const hip = (w: number, d: number, y: number, h: number, col: string) => { const g = cone(Math.SQRT1_2, 1, 4); g.rotateY(Math.PI / 4); b.put(g, col, 0, y + h / 2, 0, 0, 0, 0, w * 1.08, h, d * 1.08); };
  switch (style) {
    case "house": case "cabin": case "barn": case "spooky": case "ginger": {
      const H = r.range(2.2, 3.0);
      b.put(rbox(W, H, D, 0.06), wall, 0, H / 2, 0);
      windows(W, D, H * 0.62);
      door();
      hip(W, D, H, r.range(1.1, 1.5), style === "cabin" ? WHITE : roof);
      if (style === "cabin") for (let y = 0.25; y < H; y += 0.32) b.put(box(W + 0.04, 0.06, D + 0.04), shade(wall, -0.18), 0, y, 0);
      if (style === "barn") { for (const s of [-1, 1]) b.put(box(0.06, 1.15, 0.04), WHITE, 0, 0.6, D / 2 + 0.05, 0, 0, s * 0.62); }
      if (style === "ginger") { b.put(box(W + 0.06, 0.1, D + 0.06), WHITE, 0, H, 0); for (let i = 0; i < 8; i++) b.put(sph(0.08), r.pick(["#ff5a8a", "#5ad0ff", "#ffd23f", "#7ae05a"]), r.range(-W / 2, W / 2), r.range(0.3, H - 0.3), D / 2 + 0.03); }
      if (style === "spooky") { b.put(rbox(0.5, 2.2, 0.5, 0.05), wall, W / 2 - 0.3, 1.1 + H * 0.4, D / 2 - 0.3); b.put(cone(0.42, 0.9, 4), roof, W / 2 - 0.3, H * 0.4 + 2.65, D / 2 - 0.3, 0, Math.PI / 4); }
      b.put(rbox(0.36, 0.7, 0.36, 0.04), shade(wall, -0.35), -W * 0.28, H + 0.7, -D * 0.15);
      break;
    }
    case "shop": {
      const H = r.range(2.4, 3.1);
      b.put(rbox(W, H, D, 0.05), wall, 0, H / 2, 0);
      b.put(rbox(W * 0.86, 1.0, 0.05, 0.03), "#9ad0f0", 0, 0.75, D / 2 + 0.01);
      for (let i = 0; i < 8; i++) b.put(box(W / 8 + 0.01, 0.08, 0.6), i % 2 ? WHITE : acc, -W / 2 + (i + 0.5) * (W / 8), 1.42, D / 2 + 0.28, 0.32);
      b.put(rbox(W * 0.6, 0.36, 0.08, 0.04), acc, 0, H - 0.4, D / 2 + 0.04);
      b.put(rbox(W * 0.5, 0.18, 0.04, 0.02), WHITE, 0, H - 0.4, D / 2 + 0.09);
      windows(W, D, H * 0.82, 0.3);
      b.put(rbox(W + 0.12, 0.12, D + 0.12, 0.04), roof, 0, H + 0.06, 0);
      break;
    }
    case "tower": case "apartment": case "neon": {
      const H = style === "tower" ? r.range(8, 13) : style === "neon" ? r.range(7, 11) : r.range(4.4, 6.4);
      b.put(rbox(W, H, D, 0.08), wall, 0, H / 2, 0);
      const neon = style === "neon" ? () => r.pick([acc, "#ff3ad0", "#3ae0ff", "#ffe04a", "#9a5aff"]) : undefined;
      // ribbon windows round every floor (one band per face: light on triangles for the tall ones)
      for (let y = 1.0; y < H - 0.5; y += 0.95) {
        const c = neon ? neon() : win();
        b.put(box(W * 0.86, 0.46, 0.05), c, 0, y, D / 2 + 0.01); b.put(box(W * 0.86, 0.46, 0.05), neon ? neon() : win(), 0, y, -D / 2 - 0.01);
        b.put(box(0.05, 0.46, D * 0.8), neon ? neon() : win(), W / 2 + 0.01, y, 0); b.put(box(0.05, 0.46, D * 0.8), c, -W / 2 - 0.01, y, 0);
        if (!neon) for (let x = -W * 0.43 + 0.74; x < W * 0.43; x += 0.74) b.put(box(0.06, 0.48, 0.07), wall, x, y, D / 2 + 0.02);
      }
      if (style === "apartment") for (let y = 1.6; y < H - 0.6; y += 1.9) b.put(rbox(W * 0.5, 0.06, 0.4, 0.02), shade(wall, -0.2), 0, y - 0.32, D / 2 + 0.2);
      door(0.8, 0.9, style === "neon" ? "#2a2a3a" : "#5a6a80");
      b.put(rbox(W + 0.1, 0.16, D + 0.1, 0.04), roof, 0, H + 0.08, 0);
      b.put(rbox(0.6, 0.35, 0.5, 0.05), "#a8b0bc", -W * 0.2, H + 0.32, 0); b.put(cyl(0.03, 0.03, 0.8, 6), "#8a8a9a", W * 0.25, H + 0.55, -0.3);
      if (style === "neon") b.put(rbox(W * 0.7, 0.4, 0.08, 0.06), acc, 0, H - 0.6, D / 2 + 0.05);
      break;
    }
    case "adobe": {
      const H = r.range(2.0, 2.6);
      b.put(rbox(W, H, D, 0.18), wall, 0, H / 2, 0);
      windows(W, D, H * 0.6, 0.4);
      door(0.6, 0.95, "#6a4a2a");
      for (let x = -W / 2 + 0.4; x < W / 2; x += 0.6) b.put(cyl(0.05, 0.05, 0.4, 6), "#6a4a2a", x, H - 0.3, D / 2 + 0.15, Math.PI / 2);
      b.put(rbox(W * 0.5, 0.7, D * 0.6, 0.15), shade(wall, 0.12), -W * 0.15, H + 0.35, -0.2);
      break;
    }
    case "pagoda": {
      let y = 0, w = W, d = D;
      for (let k = 0; k < 3; k++) {
        const h = 1.1 - k * 0.15;
        b.put(rbox(w, h, d, 0.05), wall, 0, y + h / 2, 0);
        windows(w, d, y + h * 0.55, 0.36);
        b.put(rbox(w + 0.8, 0.12, d + 0.8, 0.05), roof, 0, y + h + 0.06, 0);
        y += h + 0.12; w *= 0.78; d *= 0.78;
      }
      b.put(cone(0.2, 0.7, 8), acc, 0, y + 0.35, 0);
      door();
      break;
    }
    case "castle": {
      const H = r.range(4.5, 6);
      b.put(rbox(W, H, D, 0.04), wall, 0, H / 2, 0);
      for (let x = -W / 2 + 0.2; x <= W / 2; x += 0.5) for (const z of [-1, 1]) b.put(box(0.28, 0.3, 0.28), wall, x, H + 0.15, z * (D / 2 - 0.14));
      for (let y = 1.4; y < H - 0.5; y += 1.4) windows(W, D, y, 0.55, 1.0, () => "#2a2a3a");
      door(0.9, 1.3, "#5a3a1a");
      for (const s of [-1, 1]) { b.put(cyl(0.45, 0.5, H + 1, 14), shade(wall, -0.05), s * W / 2, (H + 1) / 2, D / 2 - 0.3); b.put(cone(0.6, 1.1, 14), roof, s * W / 2, H + 1.55, D / 2 - 0.3); }
      b.put(box(0.5, 0.3, 0.02), acc, W / 2 + 0.25, H + 2.3, D / 2 - 0.3);
      break;
    }
    case "lighthouse": {
      for (let k = 0; k < 6; k++) b.put(cyl(0.75 - (k + 1) * 0.06, 0.75 - k * 0.06, 1.0, 16), k % 2 ? WHITE : "#ff3a3a", 0, 0.5 + k, 0);
      b.put(cyl(0.45, 0.45, 0.7, 12), "#ffe8a0", 0, 6.35, 0);
      b.put(cone(0.55, 0.6, 12), "#2a2a3a", 0, 7.0, 0);
      b.put(cyl(0.6, 0.6, 0.08, 16), "#2a2a3a", 0, 6.0, 0);
      break;
    }
    case "dome": {
      const H = r.range(1.6, 2.2);
      b.put(cyl(W / 2, W / 2, H, 24), wall, 0, H / 2, 0);
      b.put(new THREE.SphereGeometry(W / 2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), "#bfe0ff", 0, H, 0);
      b.put(rbox(0.8, 1.0, 0.8, 0.1), acc, 0, 0.5, W / 2);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.put(rbox(0.3, 0.3, 0.05, 0.03), "#5ab4ff", Math.sin(a) * (W / 2 + 0.01), H * 0.6, Math.cos(a) * (W / 2 + 0.01), 0, a); }
      b.put(cyl(0.03, 0.03, 1.0, 6), "#c8ccd8", W * 0.2, H + W * 0.4, 0);
      break;
    }
    case "hut": {
      const H = r.range(1.4, 1.8);
      b.put(cyl(W * 0.42, W * 0.45, H, 16), wall, 0, H / 2, 0);
      b.put(cone(W * 0.62, 1.5, 16), "#d8b060", 0, H + 0.7, 0);
      b.put(cone(W * 0.66, 0.3, 16), "#c09a4a", 0, H + 0.1, 0);
      b.put(rbox(0.5, 0.9, 0.06, 0.03), "#5a3a1a", 0, 0.45, W * 0.44);
      break;
    }
  }
  return b.done();
}

// ---------------------------------------------------------------- trees and street things
export function tree(kind: TreeKind, v: number): THREE.BufferGeometry {
  const r = new Rng(5 + v * 17), b = new Build();
  const trunk = "#8a5a32", g1 = "#4cb848", g2 = "#3a9a3c";
  const ball = (c1: string, c2: string, h = 1.3) => { b.put(cyl(0.08, 0.11, h, 8), trunk, 0, h / 2, 0); b.put(ico(0.6, 1), c1, 0, h + 0.35, 0); b.put(ico(0.42, 1), c2, r.range(0.25, 0.4), h + 0.15, r.range(-0.2, 0.2)); b.put(ico(0.4, 1), c1, -0.3, h + 0.2, r.range(-0.25, 0.25)); b.put(ico(0.34, 1), shade(c1, 0.12), 0.05, h + 0.75, 0.1); };
  switch (kind) {
    case "round": ball(g1, g2); break;
    case "blossom": ball("#ffb0d0", "#ff8ab8"); break;
    case "autumn": ball(r.pick(["#ff8a2a", "#e85a2a", "#ffc23a"]), "#d84a2a"); break;
    case "candy": b.put(cyl(0.05, 0.05, 1.4, 8), WHITE, 0, 0.7, 0); b.put(cyl(0.45, 0.45, 0.14, 20), r.pick(["#ff5a8a", "#5ad0ff", "#b45aff"]), 0, 1.6, 0, Math.PI / 2); b.put(tor(0.28, 0.06), WHITE, 0, 1.6, 0.075); break;
    case "pine": case "snow": {
      b.put(cyl(0.07, 0.1, 0.6, 8), trunk, 0, 0.3, 0);
      for (let k = 0; k < 3; k++) { b.put(cone(0.62 - k * 0.15, 0.8, 10), "#2e8a4a", 0, 0.75 + k * 0.5, 0); if (kind === "snow") b.put(cone(0.4 - k * 0.1, 0.36, 10), WHITE, 0, 1.0 + k * 0.5, 0); }
      break;
    }
    case "palm": {
      let x = 0, y = 0;
      for (let k = 0; k < 6; k++) { b.put(cyl(0.07, 0.085, 0.36, 8), k % 2 ? "#a8784a" : "#8a6038", x, y + 0.18, 0, 0, 0, -0.08 * k); x += 0.04 * k; y += 0.34; }
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; b.put(rbox(0.9, 0.04, 0.22, 0.02), i % 2 ? "#3ab04a" : "#2e9a3e", x + Math.cos(a) * 0.4, y - 0.08, Math.sin(a) * 0.4, 0, -a, -0.45); }
      b.put(sph(0.08), "#6a4a2a", x + 0.06, y - 0.06, 0.05); b.put(sph(0.08), "#6a4a2a", x - 0.06, y - 0.06, -0.04);
      break;
    }
    case "cactus": b.put(cap(0.16, 1.0), "#4aa84a", 0, 0.66, 0); b.put(cap(0.09, 0.35), "#4aa84a", 0.28, 0.85, 0); b.put(cap(0.09, 0.3), "#4aa84a", -0.26, 0.75, 0); b.put(cap(0.08, 0.2), "#4aa84a", 0.18, 0.62, 0, 0, 0, Math.PI / 2); b.put(sph(0.06), "#ff6ab0", 0, 1.33, 0); break;
    case "dead": b.put(cyl(0.07, 0.12, 1.6, 8), "#5a4a3a", 0, 0.8, 0); for (let i = 0; i < 4; i++) { const a = i * 1.7; b.put(cyl(0.03, 0.05, 0.6, 6), "#5a4a3a", Math.cos(a) * 0.2, 1.2 + i * 0.15, Math.sin(a) * 0.2, Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7); } break;
    case "crystal": b.put(new THREE.OctahedronGeometry(0.5, 0), "#8af0ff", 0, 0.75, 0, 0, 0, 0, 0.6, 1.4, 0.6); b.put(new THREE.OctahedronGeometry(0.28, 0), "#c08aff", 0.35, 0.4, 0.1, 0, 0, 0.3, 0.6, 1.3, 0.6); break;
  }
  return b.done();
}

export function prop(kind: PropKind, accent = "#ff5a5a"): THREE.BufferGeometry {
  const b = new Build();
  switch (kind) {
    case "lamp": b.put(cyl(0.04, 0.06, 1.9, 8), "#3a3a4a", 0, 0.95, 0); b.put(cyl(0.025, 0.025, 0.4, 6), "#3a3a4a", 0.18, 1.88, 0, 0, 0, Math.PI / 2); b.put(sph(0.12), "#fff4b0", 0.36, 1.82, 0); b.put(cone(0.16, 0.12, 10), "#3a3a4a", 0.36, 1.93, 0); break;
    case "bench": b.put(rbox(1.0, 0.06, 0.32, 0.02), "#b0703a", 0, 0.34, 0); b.put(rbox(1.0, 0.24, 0.05, 0.02), "#b0703a", 0, 0.52, -0.15); for (const x of [-0.42, 0.42]) b.put(box(0.05, 0.34, 0.3), "#3a3a4a", x, 0.17, 0); break;
    case "hydrant": b.put(cyl(0.08, 0.09, 0.36, 10), "#ff3a3a", 0, 0.18, 0); b.put(sph(0.09), "#e02a2a", 0, 0.38, 0); b.put(cyl(0.04, 0.04, 0.26, 8), "#e02a2a", 0, 0.24, 0, 0, 0, Math.PI / 2); break;
    case "cone": b.put(rbox(0.5, 0.05, 0.5, 0.02), "#ff7a1a", 0, 0.025, 0); b.put(cone(0.2, 0.55, 14), "#ff7a1a", 0, 0.32, 0); b.put(cyl(0.1, 0.13, 0.1, 14), WHITE, 0, 0.3, 0); break;
    case "barrier": for (let i = 0; i < 5; i++) b.put(box(0.2, 0.16, 0.08), i % 2 ? WHITE : "#ff3a3a", -0.4 + i * 0.2, 0.42, 0); for (const x of [-0.42, 0.42]) b.put(box(0.06, 0.4, 0.06), "#3a3a4a", x, 0.2, 0); break;
    case "bush": b.put(ico(0.36, 1), "#45b04a", 0, 0.3, 0); b.put(ico(0.26, 1), "#3a9a40", 0.28, 0.22, 0.05); b.put(ico(0.24, 1), "#4cb848", -0.26, 0.2, -0.05); b.put(sph(0.05), accent, 0.1, 0.55, 0.2); break;
    case "flowers": { b.put(rbox(0.8, 0.14, 0.8, 0.04), "#7a5a3a", 0, 0.07, 0); const r = new Rng(9); for (let i = 0; i < 9; i++) { const x = r.range(-0.3, 0.3), z = r.range(-0.3, 0.3); b.put(cyl(0.01, 0.01, 0.16, 4), "#3a9a40", x, 0.22, z); b.put(sph(0.05, 8, 6), r.pick(["#ff5a8a", "#ffd23f", WHITE, "#b45aff"]), x, 0.31, z); } break; }
    case "trash": b.put(cyl(0.18, 0.15, 0.5, 12), "#4a8a4a", 0, 0.25, 0); b.put(cyl(0.2, 0.2, 0.05, 12), "#3a6a3a", 0, 0.52, 0); break;
    case "mailbox": b.put(box(0.06, 0.6, 0.06), "#3a3a4a", 0, 0.3, 0); b.put(rbox(0.3, 0.26, 0.4, 0.08), "#3a5aff", 0, 0.72, 0); break;
    case "fountain": b.put(cyl(0.8, 0.85, 0.3, 24), "#c8ccd8", 0, 0.15, 0); b.put(cyl(0.68, 0.68, 0.04, 24), "#5ac0ff", 0, 0.29, 0); b.put(cyl(0.1, 0.14, 0.7, 10), "#c8ccd8", 0, 0.5, 0); b.put(cyl(0.3, 0.2, 0.1, 16), "#c8ccd8", 0, 0.85, 0); b.put(sph(0.16), "#9ae0ff", 0, 1.0, 0); break;
    case "pumpkin": b.put(sph(0.3, 14, 10), "#ff8a1a", 0, 0.24, 0, 0, 0, 0, 1, 0.78, 1); b.put(cyl(0.03, 0.04, 0.12, 6), "#3a7a3a", 0, 0.5, 0); for (const x of [-1, 1]) b.put(cone(0.05, 0.07, 3), "#ffe04a", x * 0.1, 0.3, 0.27, Math.PI / 2); break;
    case "snowman": b.put(sph(0.34), WHITE, 0, 0.32, 0); b.put(sph(0.25), WHITE, 0, 0.8, 0); b.put(sph(0.18), WHITE, 0, 1.15, 0); b.put(cone(0.04, 0.16, 8), "#ff8a1a", 0, 1.15, 0.22, Math.PI / 2); b.put(cyl(0.13, 0.13, 0.18, 12), INK, 0, 1.38, 0); b.put(cyl(0.2, 0.2, 0.03, 12), INK, 0, 1.3, 0); break;
    case "umbrella": b.put(cyl(0.025, 0.025, 1.7, 6), "#e8e8f0", 0, 0.85, 0); b.put(cone(0.85, 0.36, 12), accent, 0, 1.72, 0); b.put(sph(0.04), WHITE, 0, 1.92, 0); break;
    case "crate": b.put(rbox(0.6, 0.6, 0.6, 0.03), "#c08a4a", 0, 0.3, 0); for (const s of [-1, 1]) b.put(box(0.62, 0.06, 0.62), "#8a5a2a", 0, 0.3 + s * 0.2, 0); break;
    case "planter": b.put(rbox(0.6, 0.36, 0.6, 0.05), "#b8b8c8", 0, 0.18, 0); b.put(ico(0.36, 1), "#45b04a", 0, 0.6, 0); b.put(sph(0.06), accent, 0.1, 0.9, 0.15); break;
    case "sign": b.put(box(0.06, 1.1, 0.06), "#8a8a9a", 0, 0.55, 0); b.put(rbox(0.6, 0.4, 0.06, 0.04), accent, 0, 1.15, 0.03); b.put(rbox(0.46, 0.26, 0.02, 0.02), WHITE, 0, 1.15, 0.07); break;
  }
  return b.done();
}

/** a bus stop: posts, a glass back, a bench, a roof and a sign (front +z) */
export function busStop(): THREE.BufferGeometry {
  const b = new Build();
  for (const x of [-0.6, 0.6]) b.put(box(0.06, 1.5, 0.06), "#5a5a6a", x, 0.75, -0.25);
  b.put(rbox(1.5, 0.08, 0.8, 0.03), "#3a7aff", 0, 1.52, 0);
  b.put(rbox(1.2, 1.0, 0.04, 0.02), "#bfe8ff", 0, 0.75, -0.26);
  b.put(rbox(1.0, 0.06, 0.28, 0.02), "#b0703a", 0, 0.42, -0.1);
  b.put(box(0.06, 1.7, 0.06), "#5a5a6a", 0.85, 0.85, 0.3);
  b.put(rbox(0.36, 0.36, 0.05, 0.08), "#ffd23f", 0.85, 1.75, 0.3);
  b.put(rbox(0.2, 0.2, 0.02, 0.04), "#3a7aff", 0.85, 1.75, 0.335);
  return b.done();
}
export function cloud(): THREE.BufferGeometry {
  const b = new Build();
  b.put(sph(1.6, 14, 10), WHITE, 0, 0, 0); b.put(sph(1.2, 14, 10), "#f4f8ff", 1.6, -0.2, 0.2); b.put(sph(1.1, 14, 10), "#f4f8ff", -1.5, -0.3, -0.1); b.put(sph(1.0, 14, 10), WHITE, 0.6, 0.8, 0);
  return b.done();
}
export function item(kind: "coin" | "key" | "lock"): THREE.BufferGeometry {
  const b = new Build();
  if (kind === "coin") { b.put(cyl(0.2, 0.2, 0.06, 20), "#ffc83a", 0, 0, 0, Math.PI / 2); b.put(cyl(0.13, 0.13, 0.07, 16), "#ffe07a", 0, 0, 0, Math.PI / 2); }
  else if (kind === "key") { b.put(tor(0.09, 0.035), "#ffd23f", -0.15, 0, 0); b.put(cyl(0.03, 0.03, 0.32, 8), "#ffd23f", 0.08, 0, 0, 0, 0, Math.PI / 2); b.put(box(0.03, 0.08, 0.04), "#ffd23f", 0.18, -0.05, 0); b.put(box(0.03, 0.06, 0.04), "#ffd23f", 0.1, -0.04, 0); }
  else { b.put(rbox(0.28, 0.22, 0.12, 0.04), "#9aa2b0", 0, 0.11, 0); b.put(tor(0.09, 0.025), "#c8ccd8", 0, 0.26, 0); b.put(sph(0.03, 6, 4), INK, 0, 0.12, 0.065); }
  return b.done();
}
export { mix };
