// Pulsewing GP — the hover-jets and the Titans, built from simple shapes merged into three meshes each: the painted
// body (livery colour), the dark trim (carbon, intakes, the canopy frame) and the glow (engine rings, stripes, nose
// light). Six frames — Falcon (needle nose, swept delta), Manta (wide flying wing), Striker (canards, three engines),
// Vortex (twin hulls), Raptor (split nose, tall fins) and Comet (teardrop with a ring engine) — in ten liveries in
// the garage; the rivals fly all six in their own colours. A ship faces -z and its belly sits at y = 0.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Hull = "falcon" | "manta" | "striker" | "vortex" | "raptor" | "comet";
export const HULLS: Hull[] = ["falcon", "manta", "striker", "vortex", "raptor", "comet"];
export interface Skin { id: string; name: string; hull: Hull; col: string; col2: string; glow: string; cost: number }
export const SKINS: Skin[] = [
  { id: "falcon-cyan", name: "Falcon Azure", hull: "falcon", col: "#1fa8ff", col2: "#f2f6ff", glow: "#4af0ff", cost: 0 },
  { id: "manta-orange", name: "Manta Blaze", hull: "manta", col: "#ff7a1a", col2: "#2a2a30", glow: "#ffd23a", cost: 500 },
  { id: "striker-lime", name: "Striker Lime", hull: "striker", col: "#8aff2a", col2: "#16181c", glow: "#eaff6a", cost: 1100 },
  { id: "vortex-violet", name: "Vortex Violet", hull: "vortex", col: "#9a4aff", col2: "#f0e8ff", glow: "#ff6ae0", cost: 1900 },
  { id: "raptor-red", name: "Raptor Crimson", hull: "raptor", col: "#ff2a3a", col2: "#1a1a1e", glow: "#ffb02e", cost: 2900 },
  { id: "comet-white", name: "Comet Pearl", hull: "comet", col: "#f4f6ff", col2: "#1a5aff", glow: "#3ad8ff", cost: 4200 },
  { id: "falcon-gold", name: "Falcon Gold", hull: "falcon", col: "#ffc21a", col2: "#141418", glow: "#fff0a0", cost: 5800 },
  { id: "manta-teal", name: "Manta Reef", hull: "manta", col: "#1affc8", col2: "#08303a", glow: "#7affff", cost: 7600 },
  { id: "raptor-black", name: "Raptor Shadow", hull: "raptor", col: "#22242c", col2: "#ff2a6a", glow: "#ff2a6a", cost: 9800 },
  { id: "comet-pink", name: "Comet Sakura", hull: "comet", col: "#ff6ab8", col2: "#ffffff", glow: "#ffd0f0", cost: 12500 },
];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
type Part = "body" | "trim" | "glow";
class Parts {
  g: Record<Part, THREE.BufferGeometry[]> = { body: [], trim: [], glow: [] };
  private make(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _s.set(sx, sy, sz); _p.set(x, y, z);
    _m.compose(_p, _q, _s);
    const c = geo.index ? geo.toNonIndexed() : geo.clone();
    c.deleteAttribute("uv"); c.deleteAttribute("normal");
    c.applyMatrix4(_m);
    return c;
  }
  add(to: Part, geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    this.g[to].push(this.make(geo, x, y, z, rx, ry, rz, sx, sy, sz));
  }
  /** this part and its mirror image on the other side (x → -x) */
  pair(to: Part, geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const a = this.make(geo, x, y, z, rx, ry, rz, sx, sy, sz);
    const b = a.clone(); b.scale(-1, 1, 1);
    // a mirror turns the triangles inside out: swap two corners of each
    const p = b.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i + 2 < p.count; i += 3) { const x1 = p.getX(i + 1), y1 = p.getY(i + 1), z1 = p.getZ(i + 1); p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, x1, y1, z1); }
    this.g[to].push(a, b);
  }
  build() {
    const out = {} as Record<Part, THREE.BufferGeometry>;
    for (const k of ["body", "trim", "glow"] as Part[]) { const m = mergeGeometries(this.g[k], false)!; m.computeVertexNormals(); out[k] = m; }
    return out;
  }
}
/** a streamlined fuselage: a lathe of a nose-to-tail profile, lying along z (nose at -z), squashed to an oval */
function fuselage(len: number, r: number, noseK = 0.45, tailK = 0.6, seg = 14): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let rr: number;
    if (t < noseK) rr = r * Math.sin((t / noseK) * Math.PI * 0.5) ** 0.8;
    else rr = r * (1 - ((t - noseK) / (1 - noseK)) ** 2 * (1 - tailK));
    pts.push(new THREE.Vector2(Math.max(0.001, rr), t * len - len / 2));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(Math.PI / 2); // the lathe's y axis → z: the nose (the start of the profile) ends up at -z
  g.scale(1, 0.62, 1);
  return g;
}
/** a flat swept wing: root chord at x = 0, tip at x = span (a thin extruded quad) */
function wing(span: number, root: number, tip: number, sweep: number, th = 0.09): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(0, -root / 2); sh.lineTo(span, -root / 2 + sweep); sh.lineTo(span, -root / 2 + sweep + tip); sh.lineTo(0, root / 2); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false });
  g.rotateX(Math.PI / 2); g.translate(0, th / 2, 0);
  return g;
}
const box = (w: number, h: number, l: number) => new THREE.BoxGeometry(w, h, l);
const cyl = (r1: number, r2: number, l: number, seg = 16) => new THREE.CylinderGeometry(r1, r2, l, seg).rotateX(Math.PI / 2);
const ring = (r: number, t: number, seg = 24) => new THREE.TorusGeometry(r, t, 6, seg);
const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);

/** an engine pod: a cylinder with an intake lip and a glowing exhaust ring and core at its back (+z) */
function engine(P: Parts, x: number, y: number, z: number, r: number, len: number, mirror = true) {
  const add = (mirror && x !== 0 ? P.pair : P.add).bind(P);
  add("trim", cyl(r * 0.9, r, len), x, y, z);
  add("body", cyl(r * 1.08, r * 1.02, len * 0.55), x, y, z - len * 0.12);
  add("glow", ring(r * 0.78, r * 0.13), x, y, z + len / 2 + 0.02);
  add("glow", new THREE.CircleGeometry(r * 0.62, 16), x, y, z + len / 2 + 0.03);
}

const built = new Map<Hull, Record<Part, THREE.BufferGeometry>>();
export function shipGeo(hull: Hull) {
  const hit = built.get(hull);
  if (hit) return hit;
  const P = new Parts();
  const canopy = (z: number, y: number, l: number, w: number) => {
    P.add("trim", ball(1), 0, y, z, 0, 0, 0, w * 1.04, w * 0.62, l * 1.02);
    P.add("glow", ball(1), 0, y + 0.03, z - l * 0.08, 0, 0, 0, w * 0.82, w * 0.5, l * 0.82);
  };
  switch (hull) {
    case "falcon": {
      P.add("body", fuselage(4.3, 0.5, 0.5, 0.55), 0, 0.5, 0);
      canopy(-0.5, 0.78, 0.9, 0.42);
      P.pair("body", wing(1.5, 1.9, 0.5, 1.2), 0.32, 0.38, 0.75);
      P.pair("glow", box(1.3, 0.03, 0.08), 1.0, 0.44, 1.05, 0, -0.62, 0);
      P.pair("trim", wing(0.55, 0.9, 0.35, 0.45, 0.07), 0.35, 0.7, 1.55, 0, 0, Math.PI / 2 - 0.35);
      engine(P, 0.5, 0.42, 1.6, 0.26, 1.1);
      P.add("glow", box(0.06, 0.04, 2.2), 0, 0.82, 0.3);
      P.add("glow", ball(0.07), 0, 0.5, -2.15);
      break;
    }
    case "manta": {
      P.add("body", fuselage(3.6, 0.55, 0.42, 0.7), 0, 0.46, 0.1);
      canopy(-0.35, 0.72, 0.8, 0.44);
      P.pair("body", wing(1.75, 2.8, 0.9, 1.5, 0.12), 0.35, 0.34, 0.45);
      P.pair("trim", box(0.5, 0.12, 1.3), 1.55, 0.34, 1.1);
      P.pair("glow", box(0.08, 0.05, 1.6), 1.95, 0.4, 0.95, 0, 0.25, 0);
      engine(P, 0, 0.46, 1.75, 0.38, 1.0, false);
      P.pair("trim", wing(0.45, 0.7, 0.3, 0.35, 0.06), 0.25, 0.75, 1.5, 0, 0, Math.PI / 2 - 0.15);
      P.pair("glow", ball(0.06), 2.1, 0.38, 0.4);
      break;
    }
    case "striker": {
      P.add("body", fuselage(4.4, 0.46, 0.55, 0.6), 0, 0.48, 0);
      canopy(-0.3, 0.74, 0.85, 0.4);
      P.pair("trim", wing(0.75, 0.6, 0.3, 0.35, 0.06), 0.3, 0.46, -1.35);
      P.pair("body", wing(1.25, 1.4, 0.55, 0.85), 0.35, 0.4, 1.0);
      engine(P, 0.62, 0.42, 1.55, 0.22, 1.0);
      engine(P, 0, 0.62, 1.7, 0.24, 0.9, false);
      P.pair("glow", box(1.0, 0.03, 0.07), 0.95, 0.46, 1.25, 0, -0.5, 0);
      P.pair("trim", wing(0.5, 0.8, 0.3, 0.45, 0.06), 0.18, 0.85, 1.45, 0, 0, Math.PI / 2 - 0.5);
      break;
    }
    case "vortex": {
      for (const x of [0.9, -0.9]) {
        P.add("body", fuselage(4.0, 0.36, 0.5, 0.5), x, 0.44, 0.05);
        engine(P, x, 0.44, 1.75, 0.27, 0.8, false);
        P.add("glow", box(0.05, 0.04, 2.6), x, 0.68, 0.0);
        P.add("trim", wing(0.5, 0.8, 0.35, 0.4, 0.06), x, 0.62, 1.3, 0, 0, x > 0 ? Math.PI / 2 - 0.2 : Math.PI / 2 + 0.2);
      }
      P.add("body", box(1.5, 0.16, 1.2), 0, 0.44, 0.4);
      P.add("body", fuselage(2.2, 0.36, 0.5, 0.6), 0, 0.56, -0.2);
      canopy(-0.45, 0.78, 0.7, 0.36);
      P.add("glow", box(1.5, 0.04, 0.06), 0, 0.53, 0.98);
      break;
    }
    case "raptor": {
      P.add("body", fuselage(3.8, 0.5, 0.4, 0.62), 0, 0.5, 0.25);
      for (const x of [0.32, -0.32]) P.add("body", fuselage(1.6, 0.2, 0.6, 0.8), x, 0.42, -1.75);
      canopy(-0.25, 0.8, 0.85, 0.42);
      P.pair("body", wing(1.35, 1.6, 0.4, 1.3, 0.1), 0.38, 0.38, 0.95);
      P.pair("trim", wing(0.85, 1.0, 0.3, 0.7, 0.07), 0.3, 0.75, 1.3, 0, 0, Math.PI / 2 - 0.12);
      P.pair("glow", box(0.05, 0.75, 0.05), 0.48, 1.12, 1.6, 0, 0, -0.12);
      engine(P, 0.42, 0.45, 1.85, 0.25, 0.95);
      P.pair("glow", ball(0.06), 0.32, 0.42, -2.55);
      P.pair("glow", box(1.1, 0.03, 0.07), 1.0, 0.44, 1.2, 0, -0.8, 0);
      break;
    }
    case "comet": {
      P.add("body", ball(1), 0, 0.55, -0.15, 0, 0, 0, 0.72, 0.5, 2.0);
      canopy(-0.6, 0.86, 0.85, 0.4);
      P.add("trim", ring(0.78, 0.12, 32), 0, 0.55, 1.55);
      P.add("glow", ring(0.66, 0.06, 32), 0, 0.55, 1.62);
      P.add("glow", new THREE.CircleGeometry(0.42, 20), 0, 0.55, 1.62);
      P.pair("body", wing(0.95, 1.2, 0.5, 0.6, 0.08), 0.5, 0.42, 0.75);
      P.pair("trim", box(0.08, 0.5, 0.6), 0.55, 0.62, 1.45, 0, 0, -0.5);
      P.add("glow", box(0.05, 0.04, 2.6), 0, 1.0, -0.1, -0.08, 0, 0);
      P.pair("glow", ball(0.06), 1.42, 0.42, 1.0);
      break;
    }
  }
  // the hover pads under every ship
  P.pair("glow", box(0.5, 0.04, 0.9), 0.45, 0.05, -0.4);
  P.pair("glow", box(0.5, 0.04, 0.9), 0.45, 0.05, 1.1);
  const out = P.build();
  built.set(hull, out);
  return out;
}

/** where a hull's exhausts are (x, y, z), for the flames and the trails */
export function exhausts(hull: Hull): [number, number, number][] {
  switch (hull) {
    case "falcon": return [[0.5, 0.42, 2.2], [-0.5, 0.42, 2.2]];
    case "manta": return [[0, 0.46, 2.3]];
    case "striker": return [[0.62, 0.42, 2.1], [-0.62, 0.42, 2.1], [0, 0.62, 2.2]];
    case "vortex": return [[0.9, 0.44, 2.2], [-0.9, 0.44, 2.2]];
    case "raptor": return [[0.42, 0.45, 2.35], [-0.42, 0.45, 2.35]];
    case "comet": return [[0, 0.55, 1.7]];
  }
}

/** a Titan: a giant mechanical serpent head with a glowing core in its open jaw, and the body segments that trail it */
let titanBuilt: { head: Record<Part, THREE.BufferGeometry>; seg: Record<Part, THREE.BufferGeometry> } | null = null;
export function titanGeo() {
  if (titanBuilt) return titanBuilt;
  const H = new Parts();
  H.add("body", ball(1), 0, 0, 0, 0, 0, 0, 3.2, 2.2, 4.6);
  H.add("trim", box(5.6, 0.8, 5.5), 0, 1.6, 0.4, 0.12, 0, 0);
  H.add("body", box(4.4, 1.1, 3.4), 0, -1.7, -1.6, -0.35, 0, 0);
  H.pair("trim", new THREE.ConeGeometry(0.5, 3.2, 6).rotateX(-Math.PI / 2 - 0.5), 2.4, 2.2, 1.2, 0, 0.3, 0);
  H.pair("trim", new THREE.ConeGeometry(0.4, 2.4, 6).rotateX(-Math.PI / 2 - 0.3), 3.0, 1.0, 2.2, 0, 0.6, 0);
  H.pair("glow", ball(0.42), 1.9, 1.0, -3.0);
  H.pair("glow", box(0.15, 0.15, 3.2), 2.9, 0.2, -0.6, 0, 0.12, 0);
  for (let i = 0; i < 6; i++) H.pair("trim", new THREE.ConeGeometry(0.22, 0.9, 5).rotateX(Math.PI), 0.6 + i * 0.45, -0.75, -3.4 + i * 0.25);
  const S = new Parts();
  S.add("body", ball(1), 0, 0, 0, 0, 0, 0, 2.4, 2.0, 2.6);
  S.add("trim", ring(2.2, 0.3, 20), 0, 0, 0);
  S.add("glow", ring(2.45, 0.1, 20), 0, 0, 0.3);
  S.add("trim", new THREE.ConeGeometry(0.35, 1.8, 5), 0, 2.2, 0);
  titanBuilt = { head: H.build(), seg: S.build() };
  return titanBuilt;
}
