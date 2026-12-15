// Skydart — the low-poly models, built from code with their colours baked into the vertices (flat shaded, like folded
// paper): the ten paper-plane folds, the obstacles in every world's style (trees, rock pillars, palms, bamboo, ice,
// crystals, spires, mushrooms, towers, lantern stacks, coral, blossom trees, origami columns, sea stacks), the beams
// across the canyon (logs, rope bridges, vines, girders, lantern cables, torii gates), the turning windmills, wheels,
// fans and pinwheels, birds, balloons, drones, falling rocks, the Origami Dragon, and the props on the rims.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Rng, mix, shade } from "./core";
import type { Fold } from "./planes";
import type { BarSkin, ColSkin, Prop, SpinSkin, World } from "./worlds";

type G = THREE.BufferGeometry;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** non-indexed, no uv, one colour (with a little per-face jitter so the facets read) */
function paint(g: G, col: string, jit = 0.05, seed = 1): G {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute("uv");
  const pos = n.getAttribute("position");
  const cols = new Float32Array(pos.count * 3);
  const r = new Rng(seed);
  _c.set(col);
  for (let i = 0; i < pos.count; i += 3) {
    const k = 1 + (r.next() - 0.5) * 2 * jit;
    for (let j = 0; j < 3; j++) { cols[(i + j) * 3] = _c.r * k; cols[(i + j) * 3 + 1] = _c.g * k; cols[(i + j) * 3 + 2] = _c.b * k; }
  }
  n.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  n.computeVertexNormals();
  return n;
}
function at(g: G, x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0): G {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)));
  return g;
}
function merge(parts: G[]): G {
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}
const cyl = (rt: number, rb: number, h: number, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg, 1).translate(0, h / 2, 0);
const cone = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg, 1).translate(0, h / 2, 0);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const dode = (r: number) => new THREE.DodecahedronGeometry(r, 0);

// ---------------------------------------------------------------- paper planes
interface FoldShape { L: number; outline: [number, number][]; dih: number; keel: number; tips: number; tail: [number, number][] | null }
/** each fold: the half-wing's outline (x out along the span, z from the nose +L/2 back to −L/2), its dihedral, the keel's
 *  depth and winglets */
export const FOLDS: Record<Fold, FoldShape> = {
  dart: { L: 1.7, outline: [[0, 0.85], [0.62, -0.85], [0.05, -0.75]], dih: 0.16, keel: 0.22, tips: 0, tail: null },
  glider: { L: 1.5, outline: [[0, 0.75], [0.25, 0.25], [0.95, -0.25], [0.9, -0.55], [0.05, -0.62]], dih: 0.12, keel: 0.16, tips: 0, tail: null },
  swift: { L: 1.85, outline: [[0, 0.93], [0.45, -0.9], [0.04, -0.8]], dih: 0.1, keel: 0.25, tips: 0, tail: null },
  stunt: { L: 1.35, outline: [[0, 0.68], [0.3, 0.1], [0.66, -0.45], [0.62, -0.66], [0.05, -0.6]], dih: 0.2, keel: 0.18, tips: 0.22, tail: null },
  kite: { L: 1.5, outline: [[0, 0.75], [0.7, 0.05], [0.0, -0.75]], dih: 0.14, keel: 0.12, tips: 0, tail: [[0, -0.75], [0.08, -1.25], [-0.08, -1.25]] },
  comet: { L: 1.8, outline: [[0, 0.9], [0.52, -0.6], [0.4, -0.9], [0.04, -0.75]], dih: 0.12, keel: 0.24, tips: 0, tail: null },
  falcon: { L: 1.7, outline: [[0, 0.85], [0.28, 0.0], [0.82, -0.5], [0.7, -0.62], [0.36, -0.5], [0.05, -0.85]], dih: 0.18, keel: 0.2, tips: 0.18, tail: null },
  manta: { L: 1.45, outline: [[0, 0.72], [0.35, 0.45], [0.92, -0.1], [0.8, -0.3], [0.3, -0.42], [0.06, -0.72]], dih: 0.08, keel: 0.1, tips: 0, tail: [[0, -0.7], [0.04, -1.3], [-0.04, -1.3]] },
  swallow: { L: 1.75, outline: [[0, 0.88], [0.6, -0.35], [0.5, -0.88], [0.32, -0.42], [0.04, -0.6]], dih: 0.14, keel: 0.2, tips: 0, tail: null },
  phoenix: { L: 1.9, outline: [[0, 0.95], [0.3, 0.2], [0.98, -0.45], [0.75, -0.5], [0.95, -0.8], [0.4, -0.62], [0.05, -0.92]], dih: 0.2, keel: 0.22, tips: 0.2, tail: null },
};
/** a paper plane: nose to +z, up +y; uv maps the span to u and nose → tail to v (for paperTex). Returns the wingtip
 *  offsets too (for the trails). */
export function planeGeo(fold: Fold): { geo: G; tips: [THREE.Vector3, THREE.Vector3]; len: number } {
  const F = FOLDS[fold];
  const pos: number[] = [], uv: number[] = [];
  const span = Math.max(...F.outline.map((p) => p[0]));
  const P = (x: number, z: number, y: number) => { pos.push(x, y, z); uv.push(0.5 + x / (span * 2.1), 0.5 - z / F.L); };
  const yOf = (x: number) => Math.abs(x) * Math.tan(F.dih);
  // each wing: a fan from the root over the outline
  for (const s of [1, -1]) {
    const o = F.outline;
    for (let i = 1; i < o.length - 1; i++) {
      const a = o[0], b = o[i], c = o[i + 1];
      if (s > 0) { P(a[0], a[1], yOf(a[0])); P(b[0], b[1], yOf(b[0])); P(c[0], c[1], yOf(c[0])); }
      else { P(-a[0], a[1], yOf(a[0])); P(-c[0], c[1], yOf(c[0])); P(-b[0], b[1], yOf(b[0])); }
    }
    // a crease: the wing root folds down into the keel
    const n = F.outline[0], t = F.outline[F.outline.length - 1];
    P(0, n[1], 0); P(s * 0.001, t[1], -F.keel); P(s * t[0], t[1], yOf(t[0]));
    if (F.tips > 0) {
      // winglets
      const tip = F.outline.reduce((m, p) => (p[0] > m[0] ? p : m), F.outline[0]);
      const back = F.outline[F.outline.indexOf(tip) + 1] ?? tip;
      P(s * tip[0], tip[1], yOf(tip[0])); P(s * back[0], back[1], yOf(back[0])); P(s * tip[0], tip[1] - 0.12, yOf(tip[0]) + F.tips);
    }
  }
  // the keel
  P(0, F.outline[0][1], 0); P(0, F.outline[F.outline.length - 1][1], -F.keel); P(0, F.outline[F.outline.length - 1][1], 0);
  if (F.tail) { const [a, b, c] = F.tail; P(a[0], a[1], 0); P(b[0], b[1], 0.02); P(c[0], c[1], 0.02); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const tip = F.outline.reduce((m, p) => (p[0] > m[0] ? p : m), F.outline[0]);
  return { geo, tips: [new THREE.Vector3(tip[0], yOf(tip[0]), tip[1]), new THREE.Vector3(-tip[0], yOf(tip[0]), tip[1])], len: F.L };
}

// ---------------------------------------------------------------- obstacles (unit: radius 1, y 0..1)
/** a full-height obstacle column in the world's style */
export function colGeo(skin: ColSkin | "stalactite" | "stalagmite", W: World): G {
  const [r0, r1, r2] = W.rock, P: G[] = [];
  const rr = new Rng(skin.length * 7 + 3);
  switch (skin) {
    case "tree": {
      P.push(paint(cyl(0.2, 0.26, 0.14, 5), "#6a4a2a"));
      const g = ["#2a6a2a", "#3a7a2a", "#4a8a3a"];
      for (let k = 0; k < 6; k++) P.push(paint(at(cone(1 - k * 0.1, 0.24, 7), 0, 0.1 + k * 0.145, 0, k * 0.5), g[k % 3], 0.08, k));
      break;
    }
    case "rock": case "island": {
      const n = 6;
      for (let k = 0; k < n; k++) P.push(paint(at(dode(1), rr.range(-0.1, 0.1), (k + 0.5) / n, rr.range(-0.1, 0.1), rr.range(0, 6), 1 - k * 0.04, 0.6 / n * 1.6, 1 - k * 0.04), [r0, r1, r2][Math.floor((k / n) * 3)], 0.07, k));
      if (skin === "island") P.push(paint(at(cyl(1.05, 1.0, 0.05, 7), 0, 0.96, 0), W.rim));
      break;
    }
    case "palm": {
      for (let k = 0; k < 8; k++) P.push(paint(at(cyl(0.3, 0.36, 0.13, 6), Math.sin(k * 0.5) * 0.15, k * 0.12, 0), k % 2 ? "#8a6a3a" : "#a8804a"));
      for (let k = 0; k < 7; k++) P.push(paint(at(box(0.25, 0.012, 1.1), 0, 0.96, 0, (k / 7) * 6.28, 1, 1, 0.25), "#3aa83a"));
      break;
    }
    case "bamboo": {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * 6.28, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55;
        P.push(paint(at(cyl(0.24, 0.26, 1, 6), x, 0, z), k % 2 ? "#6ab84a" : "#5aa83a"));
        for (let j = 1; j < 9; j++) P.push(paint(at(cyl(0.28, 0.28, 0.01, 6), x, j / 9, z), "#3a7a2a"));
      }
      break;
    }
    case "icicle": {
      for (let k = 0; k < 5; k++) P.push(paint(at(cyl(0.7 - k * 0.04, 0.9 - k * 0.04, 0.2, 6), 0, k * 0.2, 0, k * 0.6), k % 2 ? "#bfe8ff" : "#8ad0f8", 0.1, k));
      break;
    }
    case "stalactite": P.push(paint(at(new THREE.ConeGeometry(1, 1, 7, 1).translate(0, 0.5, 0), 0, 1, 0, 0, 1, 1, 1, Math.PI), W.terrain === "cave" ? r2 : r1, 0.1)); break;
    case "stalagmite": P.push(paint(cone(1, 1, 7), r1, 0.1)); break;
    case "crystal": {
      P.push(paint(cyl(0.85, 1, 0.9, 6), W.glint, 0.12));
      P.push(paint(at(cone(0.85, 0.1, 6), 0, 0.9, 0), mix(W.glint, "#ffffff", 0.4)));
      for (let k = 0; k < 3; k++) P.push(paint(at(cyl(0.3, 0.35, 0.3, 6), Math.cos(k * 2.1) * 0.8, 0.1 + k * 0.25, Math.sin(k * 2.1) * 0.8, 0, 1, 1, 1, 0.4), mix(W.glint, "#ffffff", 0.2)));
      break;
    }
    case "spire": {
      for (let k = 0; k < 7; k++) P.push(paint(at(cyl(0.85 - k * 0.08, 1 - k * 0.08, 0.15, 5), 0, k * 0.143, 0, k * 0.4), k % 2 ? r1 : r2, 0.08, k));
      break;
    }
    case "mushroom": {
      P.push(paint(cyl(0.55, 0.7, 1, 7), "#e8e0f8"));
      for (let k = 0; k < 4; k++) P.push(paint(at(new THREE.SphereGeometry(1, 8, 3, 0, 6.28, 0, 1.2), 0, 0.2 + k * 0.24, 0, k, 1.05, 0.06, 1.05), [W.glint, "#ff6ad8", "#6affd8", W.glint][k]));
      break;
    }
    case "tower": {
      P.push(paint(box(1.8, 1, 1.8), shade(r1, -0.1)));
      for (let k = 0; k < 14; k++) P.push(paint(at(box(1.84, 0.012, 1.84), 0, 0.03 + k * 0.07, 0), k % 3 === 0 ? W.glint : shade(r0, 0.1)));
      break;
    }
    case "lantern": {
      P.push(paint(cyl(0.12, 0.12, 1, 5), "#2a1a1a"));
      for (let k = 0; k < 7; k++) {
        P.push(paint(at(new THREE.SphereGeometry(0.9, 8, 5), 0, 0.07 + k * 0.14, 0, 0, 1, 0.055, 1), k % 2 ? "#ff3a2a" : "#ffb02a"));
        P.push(paint(at(cyl(0.5, 0.5, 0.012, 8), 0, 0.12 + k * 0.14, 0), "#1a1a1a"));
      }
      break;
    }
    case "coral": {
      P.push(paint(cyl(0.45, 0.6, 1, 6), "#ff7a8a"));
      for (let k = 0; k < 8; k++) P.push(paint(at(cyl(0.18, 0.24, 0.15, 5), 0, 0.08 + k * 0.11, 0, k * 1.3, 1, 1, 1, 0.9), k % 2 ? "#ffb05a" : "#ff5a9a"));
      break;
    }
    case "sakura": {
      P.push(paint(cyl(0.28, 0.36, 0.5, 6), "#5a3a3a"));
      for (let k = 0; k < 5; k++) P.push(paint(at(ico(1, 0), 0, 0.42 + k * 0.12, 0, k, 1 - k * 0.1, 0.09, 1 - k * 0.1), k % 2 ? "#ffb8d8" : "#ff98c8", 0.08, k));
      break;
    }
    case "paper": {
      const pc = ["#fff4d8", "#ff6a8a", "#5ac8ff", "#ffd23a"];
      for (let k = 0; k < 8; k++) P.push(paint(at(cyl(0.85, 0.95, 0.125, 4), 0, k * 0.125, 0, k * 0.4), pc[k % 4], 0.05, k));
      break;
    }
  }
  return merge(P);
}
/** a beam across the canyon: unit along x (−0.5..0.5), radius 1 */
export function barGeo(skin: BarSkin, W: World): G {
  const P: G[] = [];
  const along = (g: G) => at(g, 0, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2);
  switch (skin) {
    case "log": P.push(paint(along(new THREE.CylinderGeometry(0.85, 0.9, 1, 8, 1)), "#7a5230", 0.1)); P.push(paint(along(new THREE.CylinderGeometry(0.88, 0.88, 0.004, 8, 1).translate(0, 0.2, 0)), "#5a3a1a")); break;
    case "bridge": {
      for (let k = 0; k < 40; k++) P.push(paint(at(new THREE.BoxGeometry(0.018, 0.22, 1.5), -0.5 + (k + 0.5) / 40, -0.1, 0), k % 2 ? "#a87a4a" : "#8a6038", 0.08, k));
      for (const z of [-0.7, 0.7]) P.push(paint(at(along(new THREE.CylinderGeometry(0.06, 0.06, 1, 4, 1)), 0, 0.8, z), "#c8a870"));
      for (let k = 0; k < 20; k++) for (const z of [-0.7, 0.7]) P.push(paint(at(new THREE.BoxGeometry(0.003, 0.9, 0.04), -0.5 + (k + 0.5) / 20, 0.35, z), "#c8a870"));
      break;
    }
    case "vine": P.push(paint(along(new THREE.CylinderGeometry(0.6, 0.6, 1, 6, 1)), "#3a7a2a", 0.15)); for (let k = 0; k < 30; k++) P.push(paint(at(new THREE.BoxGeometry(0.02, 0.5, 0.5), -0.5 + k / 30, Math.sin(k) * 0.4, Math.cos(k) * 0.4, k), k % 2 ? "#5aa83a" : "#4a9a2a")); break;
    case "beam": P.push(paint(new THREE.BoxGeometry(1, 0.2, 1.4).translate(0, 0.7, 0), "#e86a2a")); P.push(paint(new THREE.BoxGeometry(1, 0.2, 1.4).translate(0, -0.7, 0), "#e86a2a")); P.push(paint(new THREE.BoxGeometry(1, 1.3, 0.25), "#c8582a")); break;
    case "cable": {
      P.push(paint(along(new THREE.CylinderGeometry(0.08, 0.08, 1, 4, 1)).translate(0, 0.6, 0), "#1a1a1a"));
      for (let k = 0; k < 18; k++) P.push(paint(at(new THREE.SphereGeometry(0.45, 7, 5), -0.5 + (k + 0.5) / 18, 0, 0, 0, 0.012, 1, 1), k % 3 === 0 ? "#ffd23a" : k % 3 === 1 ? "#ff4a3a" : "#ff8ad8"));
      break;
    }
    case "torii": P.push(paint(new THREE.BoxGeometry(1, 0.7, 0.8), "#e8302a")); P.push(paint(new THREE.BoxGeometry(1, 0.3, 1.2).translate(0, 0.55, 0), "#1a1a1a")); break;
  }
  void W;
  return merge(P);
}
/** a turning blade (along +y from the hub, unit length) and the hub */
export function spinGeo(skin: SpinSkin): { blade: G; hub: G } {
  const P: G[] = [], H: G[] = [];
  switch (skin) {
    case "windmill": P.push(paint(new THREE.BoxGeometry(0.04, 1, 0.04).translate(0, 0.5, 0), "#6a4a2a")); P.push(paint(new THREE.BoxGeometry(0.17, 0.75, 0.01).translate(0.09, 0.58, 0), "#f4ece0", 0.03)); H.push(paint(ico(0.12, 0), "#5a3a2a")); break;
    case "wheel": P.push(paint(new THREE.BoxGeometry(0.05, 1, 0.05).translate(0, 0.5, 0), "#7a5a3a")); P.push(paint(new THREE.BoxGeometry(0.22, 0.16, 0.3).translate(0, 0.92, 0), "#8a6a40")); H.push(paint(new THREE.TorusGeometry(0.9, 0.04, 4, 16), "#6a4a2a")); H.push(paint(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 8).rotateX(Math.PI / 2), "#4a3a2a")); break;
    case "fan": P.push(paint(new THREE.BoxGeometry(0.16, 1, 0.02).translate(0, 0.5, 0).rotateY(0.3), "#b8c0c8", 0.06)); H.push(paint(new THREE.SphereGeometry(0.12, 8, 6), "#e8402a")); break;
    case "pinwheel": {
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.22, 0.7); sh.lineTo(0, 1); sh.closePath();
      P.push(paint(new THREE.ShapeGeometry(sh), "#ff5a8a", 0.04)); H.push(paint(ico(0.1, 0), "#ffd23a"));
      break;
    }
  }
  return { blade: merge(P), hub: merge(H) };
}
/** a post down from a hub (unit height, going down) */
export function postGeo(skin: SpinSkin): G {
  return paint(at(cyl(skin === "windmill" ? 0.5 : 0.25, skin === "windmill" ? 1 : 0.3, 1, 6), 0, -1, 0), skin === "windmill" ? "#e8dcc8" : skin === "wheel" ? "#6a4a2a" : "#8a8a96");
}
export function birdGeo(): { body: G; wing: G } {
  const body = merge([paint(at(new THREE.ConeGeometry(0.22, 1, 5).rotateX(Math.PI / 2), 0, 0, 0), "#2a2a3a"), paint(at(new THREE.ConeGeometry(0.12, 0.3, 4).rotateX(Math.PI / 2), 0, 0.03, 0.6), "#e8a82a")]);
  const sh = new THREE.Shape(); sh.moveTo(0, 0.2); sh.lineTo(1.0, -0.05); sh.lineTo(0.15, -0.3); sh.closePath();
  const wing = paint(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), "#3a3a4a", 0.05);
  return { body, wing };
}
export function floatGeo(kind: "balloon" | "drone"): G {
  if (kind === "drone") {
    const P: G[] = [paint(new THREE.BoxGeometry(0.9, 0.3, 0.9), "#2a2a34"), paint(new THREE.SphereGeometry(0.12, 6, 4).translate(0, -0.2, 0.4), "#ff2a2a")];
    for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + 0.785; P.push(paint(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 10).translate(Math.cos(a) * 0.75, 0.2, Math.sin(a) * 0.75), "#9aa4b0")); }
    return merge(P);
  }
  const cols = ["#ff4a6a", "#ffd23a", "#4ac8ff"];
  const P: G[] = [];
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.28; P.push(paint(at(new THREE.SphereGeometry(0.6, 10, 8), Math.cos(a) * 0.45, 0.25 + k * 0.08, Math.sin(a) * 0.45, 0, 1, 1.18, 1), cols[k], 0.03)); }
  P.push(paint(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 3).translate(0, -0.7, 0), "#ffffff"));
  return merge(P);
}
export function rockGeo(): G { return paint(dode(1), "#7a6a5a", 0.12); }

// ---------------------------------------------------------------- the Origami Dragon
export function dragonGeo(a: string, b: string): { head: G; seg: G; tail: G } {
  const head = merge([
    paint(new THREE.BoxGeometry(1.6, 1.1, 2.0), a, 0.06),
    paint(at(new THREE.ConeGeometry(0.75, 1.6, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), 0, -0.05, 1.7), a, 0.06),
    paint(at(new THREE.ConeGeometry(0.6, 1.4, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4), 0, -0.55, 1.3, 0, 1, 0.5, 1), b),
    paint(at(cone(0.2, 1.6, 4), 0.5, 0.45, -0.4, 0, 1, 1, 1, -1.1, 0.35), b),
    paint(at(cone(0.2, 1.6, 4), -0.5, 0.45, -0.4, 0, 1, 1, 1, -1.1, -0.35), b),
    paint(at(cone(0.06, 2.2, 3), 0.55, -0.2, 1.9, 0, 1, 1, 1, 1.9, 0.9), b),
    paint(at(cone(0.06, 2.2, 3), -0.55, -0.2, 1.9, 0, 1, 1, 1, 1.9, -0.9), b),
    paint(at(new THREE.BoxGeometry(1.7, 0.12, 0.9), 0, 0.62, -0.3), b),
  ]);
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.5, 1.1); sh.lineTo(1.1, 0); sh.closePath();
  const seg = merge([
    paint(at(new THREE.OctahedronGeometry(1, 0), 0, 0, 0, 0, 0.85, 0.8, 1.25), a, 0.08),
    paint(at(new THREE.ShapeGeometry(sh), 0, 0.55, -0.55, Math.PI / 2, 1, 0.9, 1), b),
    paint(at(new THREE.ShapeGeometry(sh), 0.6, -0.1, -0.4, Math.PI / 2, 0.7, 0.6, 1, 0, -1.2), b),
    paint(at(new THREE.ShapeGeometry(sh), -0.6, -0.1, -0.4, Math.PI / 2, 0.7, 0.6, 1, 0, 1.2), b),
  ]);
  const tail = merge([0, 1, 2, 3, 4].map((k) => paint(at(new THREE.ShapeGeometry(sh), 0, 0, 0, Math.PI / 2, 1.2, 2.2, 1, 0, (k - 2) * 0.45), k % 2 ? a : b)));
  return { head, seg, tail };
}

// ---------------------------------------------------------------- props on the rims (real size, metres)
export function propGeo(p: Prop, W: World, seed: number): G {
  const r = new Rng(seed), P: G[] = [];
  const [r0, r1, r2] = W.rock;
  switch (p) {
    case "trees": P.push(paint(cyl(0.4, 0.55, 3, 5), "#6a4a2a")); P.push(paint(at(ico(3, 0), 0, 5, 0, 0, 1, 0.9, 1), r.pick(["#3a8a2a", "#4a9a3a", "#2a7a2a"]), 0.1)); P.push(paint(at(ico(2.2, 0), 1, 7, 0.5), "#5aaa3a", 0.1)); break;
    case "pines": P.push(paint(cyl(0.35, 0.45, 2, 5), "#5a3a2a")); for (let k = 0; k < 3; k++) P.push(paint(at(cone(3 - k * 0.8, 4.5, 7), 0, 1.8 + k * 3, 0), W.terrain === "cave" || W.weather === "snow" ? (k === 2 ? "#ffffff" : "#2a5a4a") : "#2a6a3a", 0.08, k)); break;
    case "palms": for (let k = 0; k < 7; k++) P.push(paint(at(cyl(0.35, 0.42, 1.5, 6), k * 0.25, k * 1.45, 0, 0, 1, 1, 1, 0, -0.08 * k), k % 2 ? "#8a6a3a" : "#a8804a")); for (let k = 0; k < 7; k++) P.push(paint(at(box(0.9, 0.08, 5), 1.75, 10, 0, (k / 7) * 6.28, 1, 1, 1, 0.35), "#3aa83a")); break;
    case "cacti": P.push(paint(cyl(0.7, 0.8, 7, 7), "#4a8a3a")); P.push(paint(at(cyl(0.45, 0.5, 2.5, 6), 1.2, 3, 0), "#4a8a3a")); P.push(paint(at(cyl(0.45, 0.5, 2, 6), -1.2, 4, 0), "#5a9a4a")); P.push(paint(at(box(1.5, 0.5, 0.5), 0.6, 2.8, 0), "#4a8a3a")); break;
    case "bamboo": for (let k = 0; k < 7; k++) P.push(paint(at(cyl(0.22, 0.26, 14 + r.range(-3, 4), 6), r.range(-2, 2), 0, r.range(-2, 2), 0, 1, 1, 1, r.range(-0.08, 0.08), r.range(-0.08, 0.08)), k % 2 ? "#6ab84a" : "#5aa83a")); break;
    case "mesas": P.push(paint(at(cyl(26, 34, 40, 9), 0, -8, 0), r1, 0.06)); P.push(paint(at(cyl(24, 26, 10, 9), 0, 30, 0), r2, 0.05)); P.push(paint(at(cyl(30, 34, 8, 9), 0, 6, 0), r0, 0.05)); break;
    case "windmills": P.push(paint(cyl(1.2, 2.4, 14, 8), "#f0e6d8")); P.push(paint(at(cone(1.8, 3, 8), 0, 14, 0), "#a83a2a")); for (let k = 0; k < 4; k++) P.push(paint(at(box(1.4, 8, 0.15), 0, 14, 2.3, 0, 1, 1, 1, 0, (k / 4) * 6.28), "#e8dcc8")); break;
    case "houses": P.push(paint(box(6, 4, 5), r.pick(["#f4e8d0", "#e8d8c0", "#fff4e0", "#d8e8f0"]))); P.push(paint(at(new THREE.CylinderGeometry(0, 4.4, 3, 4, 1).translate(0, 5.5, 0), 0, 0, 0, Math.PI / 4, 1, 1, 0.8), r.pick(["#c84a3a", "#3a6ab8", "#5a8a3a"]))); break;
    case "lanterns": P.push(paint(cyl(0.15, 0.15, 6, 5), "#2a1a1a")); P.push(paint(at(new THREE.SphereGeometry(1, 8, 6), 0, 6.5, 0, 0, 1, 1.2, 1), r.pick(["#ff3a2a", "#ffb02a"]))); break;
    case "crystals": for (let k = 0; k < 5; k++) P.push(paint(at(cyl(0.8, 1.1, 5 + r.range(0, 7), 6), r.range(-2, 2), -1, r.range(-2, 2), 0, 1, 1, 1, r.range(-0.4, 0.4), r.range(-0.4, 0.4)), mix(W.glint, "#ffffff", r.range(0, 0.4)), 0.1)); break;
    case "mushrooms": P.push(paint(cyl(1.2, 1.6, 10, 7), "#e8e0f0")); P.push(paint(at(new THREE.SphereGeometry(5, 9, 5, 0, 6.28, 0, 1.4), 0, 9, 0, 0, 1, 0.6, 1), r.pick(["#ff5ad8", "#5affd8", W.glint]))); break;
    case "towers": { const h = r.range(30, 80); P.push(paint(box(14, h, 14), shade(r1, r.range(-0.2, 0)))); for (let k = 0; k < h / 6; k++) P.push(paint(at(box(14.3, 0.8, 14.3), 0, 3 + k * 6, 0), r.chance(0.5) ? W.glint : shade(r2, -0.2))); break; }
    case "icespikes": for (let k = 0; k < 5; k++) P.push(paint(at(cone(1.5, 8 + r.range(0, 8), 5), r.range(-3, 3), -1, r.range(-3, 3), 0, 1, 1, 1, r.range(-0.3, 0.3), r.range(-0.3, 0.3)), k % 2 ? "#bfe8ff" : "#e8f8ff", 0.1)); break;
    case "sakura": P.push(paint(cyl(0.45, 0.6, 4, 6), "#5a3a3a")); P.push(paint(at(ico(3.4, 0), 0, 6, 0, 0, 1, 0.8, 1), "#ffb8d8", 0.1)); P.push(paint(at(ico(2.4, 0), 1.6, 7.2, 0.6), "#ff98c8", 0.1)); break;
    case "spires": P.push(paint(cyl(1.5, 6, 60, 6), r1, 0.06)); P.push(paint(at(cone(1.5, 12, 6), 0, 60, 0), W.glint)); break;
    case "craters": P.push(paint(at(new THREE.TorusGeometry(10, 2.5, 5, 12).rotateX(Math.PI / 2), 0, 0.5, 0), r2, 0.08)); break;
    case "paperhouses": P.push(paint(box(6, 4, 6), r.pick(["#fff4d8", "#ffe0e8", "#e0f0ff"]))); P.push(paint(at(new THREE.ConeGeometry(4.8, 4, 4).translate(0, 6, 0), 0, 0, 0, Math.PI / 4), r.pick(["#ff6a8a", "#5ac8ff", "#ffd23a", "#7ae86a"]))); break;
    case "islands": P.push(paint(at(dode(9), 0, -3, 0, 0, 1, 0.5, 1), r1, 0.08)); P.push(paint(at(cyl(8, 9, 1, 8), 0, 1, 0), W.rim)); P.push(paint(at(cyl(0.3, 0.4, 7, 5), 1, 1.5, 0), "#8a6a3a")); P.push(paint(at(ico(2.4, 0), 1, 9, 0, 0, 1, 0.4, 1), "#3aa83a")); break;
    case "rocks": P.push(paint(at(dode(3 + r.range(0, 3)), 0, 1, 0, r.range(0, 6), 1, r.range(0.5, 1), 1), r.pick([r0, r1, r2]), 0.1)); break;
    case "kites": {
      const sh = new THREE.Shape(); sh.moveTo(0, 2.2); sh.lineTo(1.4, 0); sh.lineTo(0, -2.6); sh.lineTo(-1.4, 0); sh.closePath();
      P.push(paint(new THREE.ShapeGeometry(sh), r.pick(["#ff4a6a", "#ffd23a", "#4ac8ff", "#7ae86a"]), 0.02));
      for (let k = 0; k < 5; k++) P.push(paint(at(new THREE.BoxGeometry(0.5, 0.3, 0.05), Math.sin(k) * 0.4, -3.2 - k * 1.2, 0, 0, 1, 1, 1, 0, k * 0.5), k % 2 ? "#ffffff" : "#ff4a6a"));
      break;
    }
  }
  return merge(P);
}
