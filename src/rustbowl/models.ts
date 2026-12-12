// Rustbowl Derby — the 3D cars, built from code. Every derby car is a shell (lower body, hood, trunk, roof) and a glass
// cabin made of finely divided boxes, so the renderer can crumple it: each corner of the car dents in as it takes hits
// (the nose folds back, the doors cave in, the roof sags) and its bumpers, lights and extras go with it. On top: wheels
// that turn and steer, bumpers, grilles, head and tail lights, roof numbers and each body's own kit (a taxi sign, a
// police light bar, a hood scoop, a pickup bed and bull bar, a van's tall box, an SUV's roof rack, armour plates). The
// six Juggernauts (a school bus, a garbage truck, a bulldozer, a monster truck, a cement mixer and a snow plough) are
// built the same way at three times the size, with spikes and glowing eyes.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, h3 } from "./core";
import type { Body, BossBody } from "./cars";

export interface BodySpec {
  /** lower body height, ground clearance, wheel radius and width */
  h1: number; ride: number; wr: number; ww: number;
  /** cabin: length (fraction of the car), centre offset (fraction, + = forward), height, how much the top narrows */
  cabL: number; cabZ: number; cabH: number; cabIn: number;
  /** how far the front and rear windows lean */
  wsF: number; wsR: number;
  /** how far the hood drops at the nose */
  nose: number;
  extras: ("scoop" | "taxi" | "lightbar" | "pushbar" | "bed" | "bullbar" | "rack" | "armor" | "cage" | "exhaust")[];
}
export const SPECS: Record<Body, BodySpec> = {
  sedan: { h1: 0.6, ride: 0.3, wr: 0.36, ww: 0.26, cabL: 0.44, cabZ: -0.05, cabH: 0.52, cabIn: 0.14, wsF: 0.55, wsR: 0.45, nose: 0.12, extras: ["cage"] },
  hatch: { h1: 0.58, ride: 0.28, wr: 0.33, ww: 0.24, cabL: 0.5, cabZ: -0.14, cabH: 0.56, cabIn: 0.13, wsF: 0.55, wsR: 0.12, nose: 0.14, extras: [] },
  muscle: { h1: 0.56, ride: 0.26, wr: 0.38, ww: 0.32, cabL: 0.36, cabZ: -0.12, cabH: 0.46, cabIn: 0.16, wsF: 0.6, wsR: 0.55, nose: 0.06, extras: ["scoop", "exhaust"] },
  wagon: { h1: 0.62, ride: 0.3, wr: 0.36, ww: 0.26, cabL: 0.62, cabZ: -0.13, cabH: 0.54, cabIn: 0.1, wsF: 0.55, wsR: 0.1, nose: 0.12, extras: ["cage"] },
  taxi: { h1: 0.6, ride: 0.3, wr: 0.36, ww: 0.26, cabL: 0.44, cabZ: -0.05, cabH: 0.52, cabIn: 0.14, wsF: 0.55, wsR: 0.45, nose: 0.12, extras: ["taxi"] },
  pickup: { h1: 0.72, ride: 0.42, wr: 0.42, ww: 0.3, cabL: 0.27, cabZ: 0.1, cabH: 0.6, cabIn: 0.1, wsF: 0.45, wsR: 0.05, nose: 0.05, extras: ["bed", "bullbar"] },
  cruiser: { h1: 0.6, ride: 0.3, wr: 0.37, ww: 0.27, cabL: 0.44, cabZ: -0.05, cabH: 0.52, cabIn: 0.14, wsF: 0.55, wsR: 0.45, nose: 0.1, extras: ["lightbar", "pushbar"] },
  van: { h1: 0.95, ride: 0.32, wr: 0.38, ww: 0.28, cabL: 0.76, cabZ: -0.1, cabH: 0.92, cabIn: 0.04, wsF: 0.5, wsR: 0, nose: 0.1, extras: [] },
  suv: { h1: 0.8, ride: 0.46, wr: 0.44, ww: 0.32, cabL: 0.58, cabZ: -0.1, cabH: 0.62, cabIn: 0.08, wsF: 0.45, wsR: 0.08, nose: 0.06, extras: ["rack", "bullbar"] },
  armored: { h1: 0.95, ride: 0.42, wr: 0.46, ww: 0.36, cabL: 0.5, cabZ: -0.06, cabH: 0.6, cabIn: 0.12, wsF: 0.3, wsR: 0.2, nose: 0.04, extras: ["armor", "bullbar"] },
};

export interface CarGeo {
  /** the crumpling shell: group 0 paint, group 1 glass, group 2 dark trim */
  shell: THREE.BufferGeometry;
  /** its undented positions */
  rest: Float32Array;
  /** non-crumpling parts: dark trim (bumpers, grille, extras), chrome, lights, the roof number plate */
  trim: THREE.BufferGeometry; chrome: THREE.BufferGeometry | null;
  head: THREE.BufferGeometry; tail: THREE.BufferGeometry; roof: THREE.BufferGeometry | null; beacon: THREE.BufferGeometry | null;
  /** wheel centres (x, y, z) and their radius and width */
  wheels: [number, number, number][]; wr: number; ww: number;
  hl: number; hw: number; top: number;
}

const tmp = new THREE.Vector3();
function box(w: number, h: number, l: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) { const g = new THREE.BoxGeometry(w, h, l, sx, sy, sz); g.translate(x, y, z); return g; }
function clean(g: THREE.BufferGeometry) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") n.deleteAttribute(k); if (!n.getAttribute("uv")) n.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n.getAttribute("position").count * 2), 2)); return n; }
function merge(gs: THREE.BufferGeometry[], groups = false) { const m = mergeGeometries(gs.map(clean), groups); if (!m) throw new Error("merge"); return m; }
/** move the vertices of a box geometry by a function of their (local) position */
function shape(g: THREE.BufferGeometry, f: (v: THREE.Vector3) => void) {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { tmp.fromBufferAttribute(p, i); f(tmp); p.setXYZ(i, tmp.x, tmp.y, tmp.z); }
  p.needsUpdate = true; g.computeVertexNormals();
  return g;
}

/** the livery's UVs: the doors show the stripe and the number roundels (reading the right way on both sides), the
 *  hood, roof and trunk plain paint, the nose and tail the band above the stripe */
function paintUV(g: THREE.BufferGeometry, hl: number, hw: number, y0: number, h1: number) {
  const p = g.getAttribute("position") as THREE.BufferAttribute, n = g.getAttribute("normal") as THREE.BufferAttribute, uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i);
    const fy = Math.max(0, Math.min(1.3, (y - y0) / h1));
    if (Math.abs(nx) > 0.55) uv.setXY(i, 0.5 + (nx > 0 ? -1 : 1) * (z / (2 * hl)) * 0.96, 0.06 + fy * 0.66);
    else if (ny > 0.55) uv.setXY(i, 0.5 + (x / (2 * hw)) * 0.2, 0.7 + (z / (2 * hl)) * 0.16);
    else uv.setXY(i, 0.5 + (x / (2 * hw)) * 0.3, 0.62 + Math.min(1, fy) * 0.16);
  }
  uv.needsUpdate = true;
  return g;
}

/** a derby car of the given body, length and width (the model faces +z, the ground at y = 0) */
export function carGeo(body: Body, len: number, wid: number): CarGeo {
  const S = SPECS[body];
  const hl = len / 2, hw = wid / 2;
  const y0 = S.ride, y1 = S.ride + S.h1;
  // the lower body: rounded corners, the hood sloping to the nose, the trunk a little lower than the cabin's base
  const lower = shape(box(wid, S.h1, len, 0, (y0 + y1) / 2, 0, 6, 3, 14), (v) => {
    const fz = v.z / hl, fx = v.x / hw, fy = (v.y - y0) / S.h1;
    // round the plan view's corners
    const cr = Math.max(0, Math.abs(fz) - 0.82) / 0.18;
    v.x *= 1 - cr * cr * 0.16;
    // tumblehome: the top narrows, the sill tucks in
    v.x *= 1 - fy * fy * 0.06 - (1 - fy) * (1 - fy) * 0.04;
    // the nose drops, the tail a touch
    if (fy > 0.5) { if (fz > 0.3) v.y -= ((fz - 0.3) / 0.7) ** 1.5 * S.nose * S.h1 * 2.2; if (fz < -0.6) v.y -= ((-fz - 0.6) / 0.4) * S.nose * S.h1; }
    // wheel arches flare a little
    void fx;
  });
  // the cabin (glass) with the roof (paint) on top
  const cl = len * S.cabL, cz = len * S.cabZ, ch = S.cabH;
  const cab = shape(box(wid * 0.9, ch, cl, 0, y1 + ch / 2 - 0.02, cz, 4, 2, 8), (v) => {
    const fy = (v.y - y1) / ch;
    v.x *= 1 - fy * S.cabIn * 1.4;
    const fz = (v.z - cz) / (cl / 2);
    if (fz > 0) v.z -= fy * ch * S.wsF * fz; else v.z += fy * ch * S.wsR * -fz;
  });
  const roofL = cl - ch * (S.wsF + S.wsR);
  const roofZ = cz + (ch * (S.wsR - S.wsF)) / 2;
  const roofW = wid * 0.9 * (1 - S.cabIn * 1.4);
  const roof = box(roofW + 0.04, 0.07, Math.max(0.4, roofL + 0.06), 0, y1 + ch - 0.01, roofZ, 3, 1, 6);
  // pillars (paint): the A and C pillars as thin strips along the glass edges
  const pil: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    pil.push(shape(box(0.07, ch, 0.1, sx * (wid * 0.45 - 0.03), y1 + ch / 2, cz + cl / 2 - 0.05, 1, 3, 1), (v) => { const fy = (v.y - y1) / ch; v.z -= fy * ch * S.wsF; v.x *= 1 - fy * S.cabIn * 1.4; }));
    pil.push(shape(box(0.07, ch, 0.12, sx * (wid * 0.45 - 0.03), y1 + ch / 2, cz - cl / 2 + 0.06, 1, 3, 1), (v) => { const fy = (v.y - y1) / ch; v.z += fy * ch * S.wsR; v.x *= 1 - fy * S.cabIn * 1.4; }));
    if (S.cabL > 0.4) pil.push(box(0.06, ch * 0.92, 0.09, sx * (wid * 0.45 - 0.03) * (1 - 0.5 * S.cabIn * 1.4), y1 + ch * 0.46, cz + 0.05 * len, 1, 3, 1));
  }
  const paintParts = [lower, roof, ...pil];
  const glassParts = [cab];
  const darkShell: THREE.BufferGeometry[] = [];
  // body extras that crumple with the shell
  if (S.extras.includes("bed")) {
    // the pickup's bed: side walls and a tailgate behind the cab
    const bz0 = cz - cl / 2 - 0.05, bz1 = -hl + 0.05, bl = bz0 - bz1, bc = (bz0 + bz1) / 2;
    for (const sx of [-1, 1]) paintParts.push(box(0.1, 0.42, bl, sx * (hw - 0.06), y1 + 0.2, bc, 1, 2, 6));
    paintParts.push(box(wid - 0.1, 0.42, 0.1, 0, y1 + 0.2, bz1 + 0.05, 4, 2, 1));
    darkShell.push(box(wid - 0.22, 0.04, bl - 0.1, 0, y1 + 0.02, bc, 3, 1, 5));
  }
  if (S.extras.includes("scoop")) paintParts.push(shape(box(wid * 0.34, 0.16, len * 0.2, 0, y1 + 0.05, hl * 0.38, 2, 1, 3), (v) => { if (v.z > hl * 0.42) v.y -= 0.08; }));
  if (S.extras.includes("armor")) for (const sx of [-1, 1]) darkShell.push(box(0.08, S.h1 * 0.7, len * 0.7, sx * (hw + 0.03), y0 + S.h1 * 0.45, 0, 1, 2, 10));
  const shell = merge([paintUV(merge(paintParts), hl, hw, y0, S.h1), merge(glassParts), darkShell.length ? merge(darkShell) : box(0.01, 0.01, 0.01, 0, y0, 0)], true);
  shell.computeVertexNormals();
  const rest = new Float32Array((shell.getAttribute("position") as THREE.BufferAttribute).array);
  // ---- non-crumpling parts
  const trim: THREE.BufferGeometry[] = [];
  const chrome: THREE.BufferGeometry[] = [];
  const by = y0 + 0.12;
  // bumpers front and back, a grille, side skirts, mirrors
  const bump = S.extras.includes("armor") ? 0.32 : 0.2;
  trim.push(box(wid + 0.06, bump, 0.22, 0, by, hl + 0.06), box(wid + 0.06, bump, 0.22, 0, by, -hl - 0.06));
  trim.push(box(wid * 0.6, S.h1 * 0.36, 0.05, 0, y0 + S.h1 * 0.5, hl + 0.005));
  for (const sx of [-1, 1]) { trim.push(box(0.05, 0.12, len * 0.5, sx * (hw + 0.005), y0 + 0.06, 0)); trim.push(box(0.16, 0.1, 0.08, sx * (hw + 0.08), y1 + 0.15, cz + cl / 2 - 0.12)); }
  if (S.extras.includes("bullbar") || S.extras.includes("pushbar")) {
    const bw = S.extras.includes("pushbar") ? wid * 0.6 : wid * 0.92;
    for (const sx of [-1, 1]) trim.push(box(0.08, S.h1 * 1.05, 0.08, sx * bw * 0.45, y0 + S.h1 * 0.5, hl + 0.26));
    trim.push(box(bw, 0.09, 0.09, 0, y0 + S.h1 * 0.95, hl + 0.26), box(bw, 0.09, 0.09, 0, y0 + S.h1 * 0.35, hl + 0.26));
  }
  if (S.extras.includes("rack")) { for (const sx of [-1, 1]) trim.push(box(0.06, 0.06, roofL * 0.9, sx * roofW * 0.42, y1 + ch + 0.08, roofZ)); for (const k of [-0.3, 0, 0.3]) trim.push(box(roofW * 0.9, 0.05, 0.05, 0, y1 + ch + 0.1, roofZ + k * roofL)); }
  if (S.extras.includes("cage")) for (const sx of [-1, 1]) chrome.push(box(0.05, 0.05, cl * 0.7, sx * wid * 0.32, y1 + ch * 0.55, cz));
  if (S.extras.includes("exhaust")) for (const sx of [-1, 1]) chrome.push(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8).rotateX(Math.PI / 2).translate(sx * hw * 0.55, y0 + 0.08, -hl - 0.18));
  if (S.extras.includes("taxi")) { trim.push(box(0.6, 0.05, 0.22, 0, y1 + ch + 0.03, roofZ)); }
  // lights
  const head: THREE.BufferGeometry[] = [], tail: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    head.push(box(wid * 0.18, 0.12, 0.05, sx * hw * 0.68, y0 + S.h1 * (0.62 - S.nose), hl + 0.01));
    tail.push(box(wid * 0.2, 0.1, 0.05, sx * hw * 0.68, y0 + S.h1 * 0.72, -hl - 0.01));
  }
  let beacon: THREE.BufferGeometry | null = null;
  if (S.extras.includes("lightbar")) beacon = merge([box(0.36, 0.1, 0.18, -0.2, y1 + ch + 0.07, roofZ), box(0.36, 0.1, 0.18, 0.2, y1 + ch + 0.07, roofZ)]);
  if (S.extras.includes("taxi")) beacon = box(0.52, 0.2, 0.16, 0, y1 + ch + 0.15, roofZ);
  const roofPlate = roofL > 0.5 && !S.extras.includes("lightbar") && !S.extras.includes("taxi") && !S.extras.includes("rack")
    ? new THREE.PlaneGeometry(Math.min(roofW * 0.8, 0.9), Math.min(roofL * 0.7, 0.9)).rotateX(-Math.PI / 2).translate(0, y1 + ch + 0.035, roofZ) : null;
  const wx = hw - S.ww / 2 + 0.04, wz = hl * 0.66;
  return {
    shell, rest, trim: merge(trim), chrome: chrome.length ? merge(chrome) : null, head: merge(head), tail: merge(tail), roof: roofPlate, beacon,
    wheels: [[wx, S.wr, wz], [-wx, S.wr, wz], [wx, S.wr, -wz * 0.98], [-wx, S.wr, -wz * 0.98]], wr: S.wr, ww: S.ww,
    hl, hw, top: y1 + ch,
  };
}

/** crumple a car's shell: dent[] = front, rear, left, right (0..1). Local +x is the car's left. */
export function crumple(geo: CarGeo, dent: readonly number[], seed: number) {
  const p = geo.shell.getAttribute("position") as THREE.BufferAttribute;
  const a = p.array as Float32Array, R = geo.rest, hl = geo.hl, hw = geo.hw, top = geo.top;
  const [df, dr, dl, dd] = dent;
  for (let i = 0; i < a.length; i += 3) {
    let x = R[i], y = R[i + 1], z = R[i + 2];
    const n = h3(Math.round(x * 6) + seed, Math.round(y * 6), Math.round(z * 6));
    const fz = z / hl, fx = x / hw, fy = y / top;
    if (df > 0 && fz > 0.3) { const k = ((fz - 0.3) / 0.7) ** 1.4 * df; z -= k * (0.55 + n * 0.35); y -= k * (0.12 + n * 0.12) * fy; x *= 1 - k * 0.07; }
    if (dr > 0 && fz < -0.3) { const k = ((-fz - 0.3) / 0.7) ** 1.4 * dr; z += k * (0.5 + n * 0.3); y -= k * (0.1 + n * 0.1) * fy; x *= 1 - k * 0.06; }
    const mid = 1 - fz * fz * 0.55;
    if (dl > 0 && fx > 0.25) { const k = ((fx - 0.25) / 0.75) ** 1.3 * dl * mid; x -= k * (0.32 + n * 0.28); y -= k * 0.06 * fy; }
    if (dd > 0 && fx < -0.25) { const k = ((-fx - 0.25) / 0.75) ** 1.3 * dd * mid; x += k * (0.32 + n * 0.28); y -= k * 0.06 * fy; }
    // a heavily hit car's roof sags
    const tot = df + dr + dl + dd;
    if (tot > 1.2 && fy > 0.8) y -= (tot - 1.2) * 0.07 * (0.6 + n * 0.4);
    a[i] = x; a[i + 1] = y; a[i + 2] = z;
  }
  p.needsUpdate = true;
  geo.shell.computeVertexNormals();
}

// ---------------------------------------------------------------- the Juggernauts
export interface BossGeo { body: THREE.BufferGeometry; dark: THREE.BufferGeometry; glass: THREE.BufferGeometry; steel: THREE.BufferGeometry; eyes: THREE.BufferGeometry; wheels: [number, number, number][]; wr: number; ww: number; drum: THREE.BufferGeometry | null; drumAt: THREE.Vector3; hl: number; hw: number; top: number; tracks: boolean }
function spikes(n: number, x0: number, x1: number, y: number, z: number, len: number, dir: 1 | -1): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const c = new THREE.ConeGeometry(0.16, len, 6); c.rotateX((dir * Math.PI) / 2); c.translate(x0 + ((x1 - x0) * (i + 0.5)) / n, y, z + (dir * len) / 2); out.push(c); }
  return out;
}
export function bossGeo(kind: BossBody, len: number, wid: number): BossGeo {
  const hl = len / 2, hw = wid / 2;
  const body: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], eyes: THREE.BufferGeometry[] = [];
  let wr = 0.62, ww = 0.42, ride = 0.5, tracks = false;
  let wheels: [number, number, number][] = [];
  let drum: THREE.BufferGeometry | null = null; const drumAt = new THREE.Vector3();
  let top = 3;
  const cab = (cl: number, ch: number, zc: number, y: number) => {
    body.push(box(wid, ch, cl, 0, y + ch / 2, zc, 2, 2, 2));
    glass.push(box(wid * 1.01, ch * 0.42, cl * 0.6, 0, y + ch * 0.68, zc + cl * 0.05));
    glass.push(box(wid * 0.9, ch * 0.42, 0.04, 0, y + ch * 0.68, zc + cl / 2 + 0.01));
  };
  switch (kind) {
    case "bus": {
      ride = 0.45; wr = 0.6;
      body.push(shape(box(wid, 2.3, len, 0, ride + 1.15, 0, 2, 2, 8), (v) => { if (v.y > ride + 2 && Math.abs(v.z) > hl - 0.4) v.z *= 0.97; }));
      glass.push(box(wid + 0.02, 0.7, len * 0.82, 0, ride + 1.55, -0.3));
      glass.push(box(wid * 0.86, 0.8, 0.04, 0, ride + 1.5, hl + 0.01));
      dark.push(box(wid + 0.04, 0.14, len, 0, ride + 1.0, 0), box(wid + 0.04, 0.1, len, 0, ride + 0.55, 0));
      steel.push(box(wid + 0.5, 0.9, 0.3, 0, ride + 0.4, hl + 0.2), ...spikes(6, -hw, hw, ride + 0.45, hl + 0.35, 0.8, 1));
      wheels = [[hw - 0.2, wr, hl - 1.6], [-hw + 0.2, wr, hl - 1.6], [hw - 0.2, wr, -hl + 2.2], [-hw + 0.2, wr, -hl + 2.2]];
      top = ride + 2.3;
      break;
    }
    case "garbage": {
      cab(2.4, 2.1, hl - 1.2, ride);
      body.push(shape(box(wid, 2.7, len - 2.6, 0, ride + 1.45, -1.3, 2, 2, 6), (v) => { if (v.y > ride + 2.5 && v.z < -hl + 1.5) v.y -= 0.4; }));
      dark.push(box(wid * 0.92, 1.6, 0.3, 0, ride + 1.2, -hl - 0.1));
      steel.push(box(wid + 0.4, 1.0, 0.35, 0, ride + 0.6, hl + 0.2), ...spikes(5, -hw, hw, ride + 0.6, hl + 0.38, 0.75, 1));
      wheels = [[hw - 0.15, wr, hl - 1.2], [-hw + 0.15, wr, hl - 1.2], [hw - 0.15, wr, -hl + 1.6], [-hw + 0.15, wr, -hl + 1.6], [hw - 0.15, wr, -hl + 3], [-hw + 0.15, wr, -hl + 3]];
      top = ride + 2.85;
      break;
    }
    case "dozer": {
      tracks = true; ride = 0.2; wr = 0.55;
      for (const sx of [-1, 1]) dark.push(box(0.8, 1.1, len * 0.78, sx * (hw - 0.4), 0.55, -0.3, 1, 1, 6));
      body.push(box(wid * 0.62, 1.2, len * 0.6, 0, 1.6, -0.5, 2, 2, 4));
      cab(1.8, 1.7, -1.0, 2.2);
      // the blade: a wide curved plate in front
      const blade = shape(box(wid + 1.0, 1.6, 0.25, 0, 0.95, hl + 0.1, 8, 3, 1), (v) => { const fx = v.x / ((wid + 1.0) / 2); v.z += (1 - fx * fx) * -0.35 + (v.y < 0.4 ? 0.25 : 0); });
      steel.push(blade, ...spikes(7, -hw - 0.4, hw + 0.4, 0.35, hl + 0.3, 0.6, 1));
      for (const sx of [-1, 1]) dark.push(box(0.18, 0.18, 2.0, sx * hw * 0.55, 1.2, hl - 1.0));
      wheels = [];
      top = 3.9;
      break;
    }
    case "monster": {
      ride = 1.5; wr = 1.25; ww = 0.95;
      body.push(shape(box(wid * 0.78, 0.9, len * 0.9, 0, ride + 0.75, 0, 3, 2, 6), (v) => { if (v.z > hl * 0.5 && v.y > ride + 0.9) v.y -= 0.25; }));
      glass.push(shape(box(wid * 0.68, 0.7, len * 0.36, 0, ride + 1.55, -0.2, 2, 1, 2), (v) => { if (v.y > ride + 1.6) { v.x *= 0.85; if (v.z > 0) v.z -= 0.3; } }));
      body.push(box(wid * 0.6, 0.06, len * 0.24, 0, ride + 1.92, -0.25));
      dark.push(box(wid * 0.9, 0.3, 0.3, 0, ride + 0.2, 0), box(0.3, 0.3, len * 0.8, 0, ride + 0.1, 0));
      steel.push(box(wid * 0.8, 0.5, 0.3, 0, ride + 0.4, hl * 0.92), ...spikes(4, -hw * 0.7, hw * 0.7, ride + 0.4, hl * 0.92 + 0.15, 0.7, 1));
      const wz = hl * 0.62;
      wheels = [[hw - ww / 2, wr, wz], [-hw + ww / 2, wr, wz], [hw - ww / 2, wr, -wz], [-hw + ww / 2, wr, -wz]];
      top = ride + 1.95;
      break;
    }
    case "mixer": {
      cab(2.2, 2.0, hl - 1.1, ride);
      dark.push(box(wid * 0.7, 0.4, len - 2.4, 0, ride + 0.4, -1.2));
      drum = new THREE.CylinderGeometry(1.3, 0.75, len - 3.2, 14, 3).rotateX(Math.PI / 2 - 0.16);
      drumAt.set(0, ride + 1.9, -1.4);
      steel.push(box(wid + 0.4, 0.9, 0.35, 0, ride + 0.55, hl + 0.2), ...spikes(5, -hw, hw, ride + 0.55, hl + 0.38, 0.75, 1));
      wheels = [[hw - 0.15, wr, hl - 1.1], [-hw + 0.15, wr, hl - 1.1], [hw - 0.15, wr, -hl + 1.4], [-hw + 0.15, wr, -hl + 1.4], [hw - 0.15, wr, -hl + 2.8], [-hw + 0.15, wr, -hl + 2.8]];
      top = ride + 3.2;
      break;
    }
    case "plow": {
      cab(2.6, 2.2, hl - 2.6, ride);
      body.push(box(wid, 1.6, len - 4.2, 0, ride + 1.0, -2.0, 2, 2, 4));
      // a huge wedge plough
      const plow = shape(box(wid + 1.6, 1.8, 0.3, 0, 1.0, hl - 0.4, 8, 3, 1), (v) => { const fx = v.x / ((wid + 1.6) / 2); v.z += fx * 0.9 * Math.sign(fx) * -1 + 0.5 + (v.y < 0.3 ? 0.3 : 0); });
      steel.push(plow);
      wheels = [[hw - 0.15, wr, hl - 2.6], [-hw + 0.15, wr, hl - 2.6], [hw - 0.15, wr, -hl + 1.4], [-hw + 0.15, wr, -hl + 1.4]];
      top = ride + 2.4;
      break;
    }
  }
  // glowing eyes (headlights) on the front
  const ey = kind === "monster" ? ride + 0.95 : kind === "dozer" ? 2.0 : ride + 0.9;
  const ez = kind === "dozer" ? hl - 1.0 : kind === "plow" ? hl - 1.25 : kind === "bus" ? hl + 0.02 : kind === "monster" ? hl * 0.9 : hl + 0.02;
  for (const sx of [-1, 1]) eyes.push(box(0.42, 0.16, 0.06, sx * hw * 0.62, ey, ez));
  return { body: merge(body), dark: merge(dark.length ? dark : [box(0.01, 0.01, 0.01, 0, 0, 0)]), glass: merge(glass.length ? glass : [box(0.01, 0.01, 0.01, 0, 0, 0)]), steel: merge(steel), eyes: merge(eyes), wheels, wr, ww, drum, drumAt, hl, hw, top, tracks };
}

/** a tyre (tread round the outside) with a rim: the x axis is the axle */
export function wheelGeo(r: number, w: number): { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry } {
  const tyre = new THREE.CylinderGeometry(r, r, w, 18, 1, false).rotateZ(Math.PI / 2);
  const rim = merge([new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 12).rotateZ(Math.PI / 2), ...[0, 1, 2, 3, 4].map((k) => box(w + 0.03, r * 0.9, 0.06, 0, 0, 0).rotateX((k / 5) * Math.PI))]);
  return { tyre, rim };
}
/** a chunk that flies off in a crash (a bumper, a door, a hood corner) */
export function debrisGeo(k: number): THREE.BufferGeometry {
  const r = (n: number) => 0.5 + h3(k, n, 3) * 0.6;
  return k % 3 === 0 ? box(1.2 * r(1), 0.12, 0.3 * r(2), 0, 0, 0) : k % 3 === 1 ? box(0.8 * r(1), 0.05, 0.7 * r(2), 0, 0, 0) : new THREE.DodecahedronGeometry(0.22 * r(1), 0);
}
export const clampDent = (v: number) => clamp(v, 0, 1);
