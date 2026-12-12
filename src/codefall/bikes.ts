// Codefall Racer — the light bikes and the Sentinel bosses, built from simple shapes merged into two meshes each: a
// dark glossy body and its neon lines (wheel rings, side stripes, the rider's visor, the tail light). Five frames —
// Arrow (the long classic), Blade (sharp fins), Orb (big wheels), Hover (no wheels, glowing pods) and Brute (wide,
// twin rear wheel) — in ten colourways in the garage; the rivals ride Arrows and Blades in their own colours.
// A bike faces -z, its wheels touch y = 0.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Frame = "arrow" | "blade" | "orb" | "hover" | "brute";
export interface Skin { id: string; name: string; frame: Frame; col: string; col2: string; cost: number }
export const SKINS: Skin[] = [
  { id: "arrow-cyan", name: "Arrow Cyan", frame: "arrow", col: "#2ee6ff", col2: "#ffffff", cost: 0 },
  { id: "blade-lime", name: "Blade Lime", frame: "blade", col: "#9dff3a", col2: "#eaffd0", cost: 400 },
  { id: "orb-amber", name: "Orb Amber", frame: "orb", col: "#ffb02e", col2: "#fff0c8", cost: 900 },
  { id: "hover-violet", name: "Hover Violet", frame: "hover", col: "#b45aff", col2: "#ffd0ff", cost: 1600 },
  { id: "brute-red", name: "Brute Crimson", frame: "brute", col: "#ff3a4a", col2: "#ffd0c0", cost: 2500 },
  { id: "arrow-gold", name: "Arrow Gold", frame: "arrow", col: "#ffd23a", col2: "#ffffff", cost: 3600 },
  { id: "blade-pink", name: "Blade Rose", frame: "blade", col: "#ff5ad0", col2: "#ffe0f4", cost: 5000 },
  { id: "orb-ice", name: "Orb Glacier", frame: "orb", col: "#bff4ff", col2: "#ffffff", cost: 6800 },
  { id: "hover-toxic", name: "Hover Toxic", frame: "hover", col: "#e6ff2e", col2: "#ffffff", cost: 9000 },
  { id: "brute-white", name: "Brute Ghost", frame: "brute", col: "#f4f4ff", col2: "#7af0ff", cost: 12000 },
];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
class Parts {
  body: THREE.BufferGeometry[] = []; line: THREE.BufferGeometry[] = [];
  add(to: "body" | "line", g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _s.set(sx, sy, sz); _p.set(x, y, z);
    _m.compose(_p, _q, _s);
    const c = g.index ? g.toNonIndexed() : g.clone();
    c.deleteAttribute("uv");
    c.applyMatrix4(_m);
    (to === "body" ? this.body : this.line).push(c);
  }
  build(): { body: THREE.BufferGeometry; line: THREE.BufferGeometry } {
    return { body: mergeGeometries(this.body, false)!, line: mergeGeometries(this.line, false)! };
  }
}
const box = (w: number, h: number, l: number) => new THREE.BoxGeometry(w, h, l);
const wheel = (r: number, t = 0.05) => new THREE.TorusGeometry(r, t, 6, 28);
const disc = (r: number, l: number) => new THREE.CylinderGeometry(r, r, l, 20);

/** a light bike's geometry (shared by every bike of that frame) */
const built = new Map<Frame, { body: THREE.BufferGeometry; line: THREE.BufferGeometry }>();
export function bikeGeo(frame: Frame) {
  const hit = built.get(frame);
  if (hit) return hit;
  const P = new Parts();
  /** a rider crouched low over the tank: torso, helmet with a visor and a glowing stripe down the back, arms, legs */
  const rider = (z: number, y: number, lean: number) => {
    const L = lean * 1.35;
    P.add("body", box(0.4, 0.56, 0.28), 0, y - 0.06, z + 0.05, L, 0, 0);
    P.add("body", new THREE.SphereGeometry(0.15, 12, 8), 0, y + 0.12, z - 0.34, 0, 0, 0, 1, 0.95, 1.15);
    P.add("line", box(0.25, 0.045, 0.06), 0, y + 0.12, z - 0.5);
    P.add("line", box(0.05, 0.05, 0.3), 0, y + 0.26, z - 0.32);
    P.add("line", box(0.06, 0.04, 0.52), 0, y + 0.1, z + 0.08, L + Math.PI / 2, 0, 0);
    for (const sx of [1, -1]) {
      P.add("body", box(0.1, 0.1, 0.5), sx * 0.2, y - 0.1, z - 0.3, 0.5, 0, 0);
      P.add("body", box(0.13, 0.13, 0.55), sx * 0.2, y - 0.35, z + 0.32, -0.6, 0, 0);
      P.add("line", box(0.03, 0.03, 0.5), sx * 0.27, y - 0.33, z + 0.32, -0.6, 0, 0);
    }
  };
  switch (frame) {
    case "arrow": {
      for (const z of [-0.9, 0.9]) { P.add("line", wheel(0.42), 0, 0.42, z, 0, Math.PI / 2, 0); P.add("body", disc(0.36, 0.2), 0, 0.42, z, 0, 0, Math.PI / 2); P.add("line", wheel(0.2, 0.025), 0, 0.42, z, 0, Math.PI / 2, 0); }
      P.add("body", box(0.42, 0.34, 1.9), 0, 0.66, 0.05);
      P.add("body", box(0.38, 0.22, 0.7), 0, 0.62, -1.05, 0.25, 0, 0);
      P.add("body", box(0.46, 0.26, 0.5), 0, 0.84, 0.75, -0.2, 0, 0);
      P.add("line", box(0.03, 0.04, 1.95), 0.23, 0.78, 0); P.add("line", box(0.03, 0.04, 1.95), -0.23, 0.78, 0);
      P.add("line", box(0.03, 0.04, 1.2), 0.21, 0.52, 0.05); P.add("line", box(0.03, 0.04, 1.2), -0.21, 0.52, 0.05);
      P.add("line", box(0.34, 0.06, 0.04), 0, 0.88, 1.02);
      rider(-0.05, 1.02, -0.7);
      break;
    }
    case "blade": {
      for (const z of [-0.95, 0.85]) { P.add("line", wheel(0.4), 0, 0.4, z, 0, Math.PI / 2, 0); P.add("body", disc(0.34, 0.18), 0, 0.4, z, 0, 0, Math.PI / 2); }
      P.add("body", box(0.34, 0.3, 2.0), 0, 0.64, 0);
      P.add("body", new THREE.ConeGeometry(0.22, 0.9, 4), 0, 0.62, -1.3, -Math.PI / 2, Math.PI / 4, 0);
      for (const sx of [1, -1]) { P.add("body", box(0.04, 0.5, 0.9), sx * 0.2, 0.92, 0.55, -0.5, 0, sx * 0.25); P.add("line", box(0.03, 0.03, 0.95), sx * 0.24, 1.12, 0.6, -0.5, 0, sx * 0.25); }
      P.add("line", box(0.03, 0.04, 2.0), 0.19, 0.76, 0); P.add("line", box(0.03, 0.04, 2.0), -0.19, 0.76, 0);
      P.add("line", box(0.3, 0.05, 0.04), 0, 0.82, 1.01);
      rider(0, 1.0, -0.75);
      break;
    }
    case "orb": {
      for (const z of [-0.85, 0.85]) { P.add("line", wheel(0.55, 0.06), 0, 0.55, z, 0, Math.PI / 2, 0); P.add("line", wheel(0.42, 0.03), 0, 0.55, z, 0, Math.PI / 2, 0); P.add("body", disc(0.5, 0.26), 0, 0.55, z, 0, 0, Math.PI / 2); }
      P.add("body", box(0.4, 0.3, 1.2), 0, 0.82, 0);
      P.add("body", new THREE.SphereGeometry(0.32, 14, 10), 0, 0.9, -0.2, 0, 0, 0, 1, 0.7, 1.4);
      P.add("line", box(0.03, 0.04, 1.3), 0.22, 0.92, 0); P.add("line", box(0.03, 0.04, 1.3), -0.22, 0.92, 0);
      P.add("line", box(0.32, 0.06, 0.04), 0, 0.9, 0.62);
      rider(0.1, 1.2, -0.6);
      break;
    }
    case "hover": {
      for (const z of [-0.9, 0.85]) { P.add("body", new THREE.CylinderGeometry(0.42, 0.5, 0.18, 18), 0, 0.32, z); P.add("line", wheel(0.46, 0.05), 0, 0.24, z, Math.PI / 2, 0, 0); P.add("line", new THREE.CircleGeometry(0.38, 18), 0, 0.22, z, Math.PI / 2, 0, 0); }
      P.add("body", box(0.5, 0.28, 2.1), 0, 0.6, 0);
      P.add("body", box(0.36, 0.2, 0.6), 0, 0.58, -1.25, 0.3, 0, 0);
      P.add("line", box(0.03, 0.04, 2.2), 0.27, 0.66, 0); P.add("line", box(0.03, 0.04, 2.2), -0.27, 0.66, 0);
      P.add("line", box(0.44, 0.05, 0.04), 0, 0.68, 1.06);
      rider(0, 0.96, -0.7);
      break;
    }
    case "brute": {
      P.add("line", wheel(0.44, 0.06), 0, 0.44, -0.95, 0, Math.PI / 2, 0); P.add("body", disc(0.38, 0.26), 0, 0.44, -0.95, 0, 0, Math.PI / 2);
      for (const x of [0.22, -0.22]) { P.add("line", wheel(0.46, 0.06), x, 0.46, 0.85, 0, Math.PI / 2, 0); P.add("body", disc(0.4, 0.18), x, 0.46, 0.85, 0, 0, Math.PI / 2); }
      P.add("body", box(0.62, 0.42, 1.8), 0, 0.72, 0);
      P.add("body", box(0.5, 0.3, 0.6), 0, 0.68, -1.0, 0.3, 0, 0);
      P.add("line", box(0.03, 0.05, 1.85), 0.33, 0.86, 0); P.add("line", box(0.03, 0.05, 1.85), -0.33, 0.86, 0);
      P.add("line", box(0.03, 0.05, 1.5), 0.33, 0.56, 0); P.add("line", box(0.03, 0.05, 1.5), -0.33, 0.56, 0);
      P.add("line", box(0.5, 0.07, 0.04), 0, 0.88, 0.92);
      rider(0, 1.12, -0.6);
      break;
    }
  }
  const g = P.build();
  built.set(frame, g);
  return g;
}

/** the Sentinel: an armoured eye in an octagonal frame with code panels and two laser emitters (about 8 m wide) */
export function sentinelGeo() {
  const P = new Parts();
  P.add("line", new THREE.TorusGeometry(3.2, 0.16, 6, 8), 0, 0, 0, 0, 0, Math.PI / 8);
  P.add("line", new THREE.TorusGeometry(2.3, 0.08, 6, 8), 0, 0, 0.3, 0, 0, Math.PI / 8);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    P.add("body", box(1.6, 3.4, 0.5), Math.cos(a) * 4.2, Math.sin(a) * 3.2, 0.4, 0, 0, a + Math.PI / 2);
    P.add("line", box(0.08, 3.4, 0.08), Math.cos(a) * 4.9, Math.sin(a) * 3.8, 0.1, 0, 0, a + Math.PI / 2);
  }
  for (const sx of [1, -1]) { P.add("body", box(0.8, 0.8, 2.2), sx * 5.6, -0.8, -0.6); P.add("line", box(0.5, 0.5, 0.1), sx * 5.6, -0.8, -1.75); }
  P.add("body", new THREE.SphereGeometry(1.9, 20, 14), 0, 0, 0.9, 0, 0, 0, 1, 1, 0.6);
  return P.build();
}
