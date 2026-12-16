// Coilfeast — the 3D models, built from code: 36 foods (pizza slices, glazed donuts, sushi rolls, laddus, jalebis,
// burgers, boba cups …), the table props (cutlery, cups, plates, candles, lanterns, teapots, bowls), the power-ups,
// coins and hearts, and the snakes' hats. Every model is one merged geometry with vertex colours, about a unit across,
// standing on y = 0, so the renderer can draw hundreds of each with one instanced mesh.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FoodKind, Prop } from "./worlds";
import type { Hat } from "./skins";

type G = THREE.BufferGeometry;
const _c = new THREE.Color();

/** a part: non-indexed, with one vertex colour (optionally varied a little per vertex for a hand-made feel) */
function part(g: G, col: string, jitter = 0): G {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k);
  const cnt = n.getAttribute("position").count;
  const c = new Float32Array(cnt * 3);
  _c.set(col).convertSRGBToLinear();
  for (let i = 0; i < cnt; i++) {
    const j = jitter ? 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * jitter : 1;
    c[i * 3] = _c.r * j; c[i * 3 + 1] = _c.g * j; c[i * 3 + 2] = _c.b * j;
  }
  n.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return n;
}
function merge(parts: G[]): G {
  const m = mergeGeometries(parts, false);
  if (!m) throw new Error("merge");
  m.computeBoundingSphere();
  return m;
}
const T = (g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => {
  g.scale(sx, sy, sz);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};
const sph = (r: number, ws = 12, hs = 9) => new THREE.SphereGeometry(r, ws, hs);
const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const tor = (r: number, t: number, rs = 8, ts = 18, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg);
function tube(pts: [number, number, number][], r: number, seg = 24, rs = 7) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs, false);
}
/** small bits scattered over a surface (sprinkles, seeds, chips) */
function bits(n: number, seed: number, f: (i: number, r: () => number) => G | null): G[] {
  let s = seed >>> 0;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const out: G[] = [];
  for (let i = 0; i < n; i++) { const g = f(i, r); if (g) out.push(g); }
  return out;
}
/** bumpy: push the vertices of a sphere-ish geometry in and out a little */
function bumpy(g: G, amt: number, seed = 1): G {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + amt * Math.sin(v.x * 17.3 + seed) * Math.sin(v.y * 13.1 + seed * 2) * Math.sin(v.z * 15.7 + seed * 3);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

const SPRINK = ["#ff4a7a", "#4ac8ff", "#ffe04a", "#7aff6a", "#ffffff", "#b47aff"];

function food(k: FoodKind): G {
  switch (k) {
    case "pizza": {
      const th = 0.9;
      const base = T(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 10, 1, false, -th / 2 + Math.PI, th), 0.25, 0.05, 0);
      const crust = T(tor(0.55, 0.07, 6, 10, th), 0.25, 0.08, 0, Math.PI / 2, 0, Math.PI / 2 - th / 2 + Math.PI / 2);
      const pep = bits(4, 3, (i, r) => T(cyl(0.07, 0.07, 0.03, 10), -0.05 + r() * 0.4, 0.1, (r() - 0.5) * (0.1 + r() * 0.3)));
      return merge([part(base, "#ffd24a", 0.06), part(crust, "#e0963a", 0.05), ...pep.map((g) => part(g, "#d0302a"))]);
    }
    case "cheese": {
      const w = T(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 3), 0, 0.18, 0, 0, 0.3);
      const holes = bits(4, 5, (i, r) => T(sph(0.05, 6, 5), (r() - 0.5) * 0.4, 0.1 + r() * 0.2, 0.15 + r() * 0.05, 0, 0, 0, 1, 1, 0.4));
      return merge([part(w, "#ffd84a", 0.04), ...holes.map((g) => part(g, "#e0a820"))]);
    }
    case "pepper": {
      const body = tube([[-0.4, 0.12, 0], [-0.1, 0.16, 0.05], [0.2, 0.12, 0], [0.38, 0.06, -0.08]], 0.1, 18, 8);
      const tip = T(cone(0.07, 0.14, 8), 0.44, 0.05, -0.1, 0, 0, -Math.PI / 2 - 0.3);
      const stem = T(cyl(0.03, 0.04, 0.16, 6), -0.48, 0.16, 0, 0, 0, Math.PI / 2 + 0.4);
      return merge([part(body, "#e8301a", 0.05), part(tip, "#e8301a"), part(stem, "#3a9a2a")]);
    }
    case "mushroom": {
      const cap = T(new THREE.SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.26, 0, 0, 0, 0, 1, 0.8, 1);
      const under = T(cyl(0.34, 0.34, 0.03, 14), 0, 0.26, 0);
      const stem = T(cyl(0.12, 0.15, 0.3, 10), 0, 0.15, 0);
      const dots = bits(6, 9, (i, r) => { const a = (i / 6) * Math.PI * 2 + r(), e = 0.4 + r() * 0.5; return T(sph(0.05, 6, 5), Math.cos(a) * 0.3 * Math.cos(e), 0.26 + Math.sin(e) * 0.27, Math.sin(a) * 0.3 * Math.cos(e)); });
      return merge([part(cap, "#e8402a", 0.05), part(under, "#f4e4c8"), part(stem, "#f4ecd8"), ...dots.map((g) => part(g, "#ffffff"))]);
    }
    case "donut": {
      const dough = T(tor(0.3, 0.16, 10, 20), 0, 0.15, 0, Math.PI / 2);
      const icing = T(tor(0.3, 0.165, 10, 20, Math.PI * 2), 0, 0.19, 0, Math.PI / 2, 0, 0, 1, 1, 0.55);
      const sp = bits(14, 11, (i, r) => { const a = r() * Math.PI * 2, rr = 0.2 + r() * 0.2; return T(box(0.08, 0.025, 0.025), Math.cos(a) * rr, 0.29, Math.sin(a) * rr, 0, r() * 3); });
      return merge([part(dough, "#e0a060", 0.05), part(icing, "#ff8ac4", 0.03), ...sp.map((g, i) => part(g, SPRINK[i % SPRINK.length]))]);
    }
    case "cupcake": {
      const cup = T(cyl(0.3, 0.22, 0.32, 12), 0, 0.16, 0);
      const f1 = T(tor(0.24, 0.1, 8, 16), 0, 0.36, 0, Math.PI / 2);
      const f2 = T(tor(0.15, 0.09, 8, 14), 0, 0.46, 0, Math.PI / 2);
      const f3 = T(sph(0.12, 10, 8), 0, 0.55, 0);
      const cherry = T(sph(0.07, 8, 6), 0, 0.68, 0);
      return merge([part(cup, "#ff9ec6", 0.08), part(f1, "#fff4f8"), part(f2, "#fff4f8"), part(f3, "#fff4f8"), part(cherry, "#e8202a")]);
    }
    case "cookie": {
      const c = T(bumpy(cyl(0.4, 0.42, 0.1, 16), 0.04, 2), 0, 0.05, 0);
      const chips = bits(7, 13, (i, r) => { const a = r() * Math.PI * 2, rr = r() * 0.3; return T(sph(0.05, 6, 4), Math.cos(a) * rr, 0.1, Math.sin(a) * rr, 0, 0, 0, 1, 0.6, 1); });
      return merge([part(c, "#d8a058", 0.07), ...chips.map((g) => part(g, "#4a2410"))]);
    }
    case "macaron": {
      const a = T(sph(0.32, 14, 8), 0, 0.12, 0, 0, 0, 0, 1, 0.34, 1);
      const b = T(sph(0.32, 14, 8), 0, 0.32, 0, 0, 0, 0, 1, 0.34, 1);
      const cream = T(cyl(0.28, 0.28, 0.08, 14), 0, 0.22, 0);
      return merge([part(a, "#b8e8a8"), part(b, "#b8e8a8"), part(cream, "#fff8f0")]);
    }
    case "candy": {
      const c = T(sph(0.22, 12, 9), 0, 0.2, 0, 0, 0, 0, 1.3, 0.9, 0.9);
      const w1 = T(cone(0.14, 0.24, 8), 0.4, 0.2, 0, 0, 0, Math.PI / 2);
      const w2 = T(cone(0.14, 0.24, 8), -0.4, 0.2, 0, 0, 0, -Math.PI / 2);
      const stripe = T(tor(0.2, 0.035, 6, 16), 0, 0.2, 0, 0, Math.PI / 2, 0, 1, 0.95, 1.3);
      return merge([part(c, "#ff4a8a"), part(w1, "#ffd0e4"), part(w2, "#ffd0e4"), part(stripe, "#ffffff")]);
    }
    case "sushi": {
      const nori = T(cyl(0.3, 0.3, 0.34, 16), 0, 0.17, 0);
      const rice = T(cyl(0.26, 0.26, 0.02, 16), 0, 0.345, 0);
      const fish = T(cyl(0.11, 0.11, 0.03, 12), 0, 0.36, 0);
      const cuc = T(cyl(0.05, 0.05, 0.035, 8), 0.07, 0.362, 0.06);
      return merge([part(nori, "#1a2a22"), part(rice, "#fbfaf4", 0.04), part(fish, "#ff8a5a"), part(cuc, "#5ad05a")]);
    }
    case "onigiri": {
      const r = T(new THREE.CylinderGeometry(0.36, 0.38, 0.3, 3, 1), 0, 0.33, 0, Math.PI / 2, 0.5);
      const rr = T(sph(0.2, 10, 8), 0, 0.42, 0, 0, 0, 0, 1.3, 1.1, 0.9);
      const nori = T(box(0.3, 0.24, 0.32), 0, 0.16, 0);
      return merge([part(r, "#fbfaf4", 0.03), part(rr, "#fbfaf4", 0.03), part(nori, "#1a2a22")]);
    }
    case "dumpling": {
      const d = T(new THREE.SphereGeometry(0.38, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0, 0, 0, 0, 0, 1, 0.75, 0.8);
      const ridge = T(tor(0.22, 0.05, 6, 14, Math.PI), 0, 0.22, 0, 0, 0, 0, 1.3, 0.6, 1);
      const pleats = bits(5, 17, (i) => T(sph(0.05, 6, 4), -0.2 + i * 0.1, 0.26 + Math.sin(i) * 0.02, 0));
      return merge([part(d, "#f6ecd8", 0.04), part(ridge, "#f0e2c4"), ...pleats.map((g) => part(g, "#efe0c0"))]);
    }
    case "egg": {
      const w = T(bumpy(cyl(0.42, 0.44, 0.06, 18), 0.12, 4), 0, 0.03, 0);
      const y = T(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, 0.06, 0.02);
      return merge([part(w, "#ffffff"), part(y, "#ffb81a")]);
    }
    case "samosa": {
      const s = T(cone(0.42, 0.5, 3), 0, 0.25, 0, 0, 0.4);
      const dots = bits(5, 21, (i, r) => T(sph(0.03, 5, 4), (r() - 0.5) * 0.3, 0.12 + r() * 0.2, 0.18));
      return merge([part(bumpy(s, 0.06, 5), "#e0a040", 0.08), ...dots.map((g) => part(g, "#a86a1a"))]);
    }
    case "laddu": {
      const l = T(bumpy(new THREE.IcosahedronGeometry(0.3, 3), 0.07, 7), 0, 0.3, 0);
      const nut = T(sph(0.06, 6, 5), 0.05, 0.6, 0, 0, 0, 0.4, 1.4, 0.6, 0.8);
      return merge([part(l, "#ffa81a", 0.1), part(nut, "#f4e0b0")]);
    }
    case "jalebi": {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 40; i++) { const a = i * 0.42, r = 0.04 + i * 0.0085; pts.push([Math.cos(a) * r, 0.07 + Math.sin(i * 0.9) * 0.012, Math.sin(a) * r]); }
      return merge([part(tube(pts, 0.055, 80, 6), "#ff8a1a", 0.06)]);
    }
    case "idli": {
      const i1 = T(new THREE.SphereGeometry(0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0, 0, 0, 0, 0, 1, 0.45, 1);
      const chut = T(sph(0.08, 8, 5), 0.3, 0.04, 0.25, 0, 0, 0, 1, 0.5, 1);
      return merge([part(i1, "#fbf8ee", 0.03), part(chut, "#5ac04a")]);
    }
    case "banana": {
      const pts: [number, number, number][] = [[-0.42, 0.18, 0], [-0.2, 0.08, 0.04], [0.05, 0.06, 0.05], [0.28, 0.1, 0.02], [0.44, 0.22, 0]];
      const b = tube(pts, 0.1, 20, 8);
      const t1 = T(cyl(0.03, 0.05, 0.1, 6), -0.47, 0.22, 0, 0, 0, 0.8);
      const t2 = T(sph(0.04, 6, 4), 0.47, 0.25, 0);
      return merge([part(b, "#ffe04a", 0.05), part(t1, "#6a4a1a"), part(t2, "#4a3a1a")]);
    }
    case "lollipop": {
      const disc = T(cyl(0.3, 0.3, 0.08, 20), 0, 0.42, 0, Math.PI / 2 - 0.3);
      const swirl = T(tor(0.17, 0.04, 6, 20), 0, 0.42, 0.045, -0.3);
      const swirl2 = T(tor(0.08, 0.035, 6, 14), 0, 0.42, 0.045, -0.3);
      const stick = T(cyl(0.025, 0.025, 0.4, 6), 0, 0.12, -0.05, -0.3);
      return merge([part(disc, "#ff5aa8"), part(swirl, "#ffffff"), part(swirl2, "#ffe04a"), part(stick, "#ffffff")]);
    }
    case "cherry": {
      const a = T(sph(0.17, 12, 9), -0.12, 0.17, 0);
      const b = T(sph(0.17, 12, 9), 0.14, 0.17, 0.04);
      const s1 = tube([[-0.12, 0.3, 0], [-0.04, 0.5, 0], [0.02, 0.58, 0]], 0.018, 8, 5);
      const s2 = tube([[0.14, 0.3, 0.04], [0.08, 0.5, 0.02], [0.02, 0.58, 0]], 0.018, 8, 5);
      return merge([part(a, "#d8101e"), part(b, "#d8101e"), part(s1, "#5a8a2a"), part(s2, "#5a8a2a")]);
    }
    case "apple": {
      const a = T(sph(0.32, 16, 12), 0, 0.3, 0, 0, 0, 0, 1, 0.9, 1);
      const st = T(cyl(0.02, 0.03, 0.14, 6), 0.02, 0.6, 0, 0, 0, 0.3);
      const leaf = T(sph(0.08, 8, 5), 0.1, 0.62, 0, 0, 0, 0.5, 1.4, 0.3, 0.8);
      return merge([part(a, "#e8302a", 0.05), part(st, "#6a4a1a"), part(leaf, "#4ac04a")]);
    }
    case "strawberry": {
      const s = T(sph(0.26, 14, 10), 0, 0.26, 0, Math.PI, 0, 0, 1, 1.2, 1);
      const p = s.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 - Math.max(0, 0.26 - y) * 1.3; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      s.computeVertexNormals();
      const leaves = bits(5, 23, (i) => { const a = (i / 5) * Math.PI * 2; return T(cone(0.05, 0.16, 5), Math.cos(a) * 0.1, 0.52, Math.sin(a) * 0.1, 0, -a, Math.PI / 2 + 0.6); });
      const seeds = bits(12, 29, (i, r) => { const a = r() * Math.PI * 2, y = 0.12 + r() * 0.3, rr = 0.2 * (1 - Math.max(0, 0.26 - y) * 1.3); return T(sph(0.02, 4, 3), Math.cos(a) * rr, y, Math.sin(a) * rr); });
      return merge([part(s, "#ff2a3a", 0.05), ...leaves.map((g) => part(g, "#3ab04a")), ...seeds.map((g) => part(g, "#ffe86a"))]);
    }
    case "watermelon": {
      const rind = T(new THREE.CylinderGeometry(0.5, 0.5, 0.18, 14, 1, false, 0, Math.PI), 0, 0.5, 0, Math.PI / 2, 0, 0);
      const flesh = T(new THREE.CylinderGeometry(0.42, 0.42, 0.185, 14, 1, false, 0, Math.PI), 0, 0.5, 0, Math.PI / 2, 0, 0);
      const seeds = bits(6, 31, (i) => { const a = 0.4 + i * 0.45; return T(sph(0.03, 5, 4), Math.cos(a) * 0.25, 0.5 - Math.sin(a) * 0.25 * -1 - 0.0, 0.095, 0, 0, 0, 1, 1.5, 0.5); });
      const g = merge([part(rind, "#2a9a3a"), part(flesh, "#ff4a5a"), ...seeds.map((s) => part(s, "#1a1a1a"))]);
      g.rotateZ(Math.PI); g.translate(0, 1.0, 0);
      return g;
    }
    case "grapes": {
      const gs = bits(9, 37, (i) => { const row = i < 4 ? 0 : i < 7 ? 1 : 2; const k = row === 0 ? i : row === 1 ? i - 4 : i - 7; const n = row === 0 ? 4 : row === 1 ? 3 : 2; return T(sph(0.12, 10, 8), (k - (n - 1) / 2) * 0.2, 0.12 + row * 0.03, (row - 1) * 0.18); });
      const st = T(cyl(0.02, 0.02, 0.2, 5), 0, 0.3, -0.3, 0.9);
      return merge([...gs.map((g) => part(g, "#7a3ab8", 0.06)), part(st, "#6a4a1a")]);
    }
    case "burger": {
      const b0 = T(cyl(0.36, 0.34, 0.12, 16), 0, 0.06, 0);
      const pat = T(cyl(0.38, 0.38, 0.1, 16), 0, 0.17, 0);
      const ch = T(box(0.62, 0.025, 0.62), 0, 0.23, 0, 0, 0.6);
      const let_ = T(bumpy(cyl(0.4, 0.4, 0.03, 18), 0.1, 3), 0, 0.26, 0);
      const top = T(new THREE.SphereGeometry(0.37, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.28, 0, 0, 0, 0, 1, 0.65, 1);
      const ses = bits(8, 41, (i, r) => { const a = r() * Math.PI * 2, e = 0.4 + r() * 0.6; return T(sph(0.025, 4, 3), Math.cos(a) * 0.3 * Math.cos(e), 0.3 + Math.sin(e) * 0.2, Math.sin(a) * 0.3 * Math.cos(e), 0, 0, 0, 1.6, 0.6, 1); });
      return merge([part(b0, "#e0a050"), part(pat, "#6a3a1a", 0.06), part(ch, "#ffc82a"), part(let_, "#5ad04a"), part(top, "#e8a048", 0.04), ...ses.map((g) => part(g, "#fff4d0"))]);
    }
    case "taco": {
      const shell = T(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 14, 1, true, 0, Math.PI), 0, 0.3, 0, 0, 0, Math.PI / 2);
      shell.rotateY(Math.PI / 2);
      const fill = bits(10, 43, (i, r) => T(sph(0.07 + r() * 0.03, 6, 5), (r() - 0.5) * 0.45, 0.32 + r() * 0.12, (r() - 0.5) * 0.12));
      const cols = ["#8a4a2a", "#5ad04a", "#e8302a", "#ffd84a"];
      const g = merge([part(shell, "#ffc85a", 0.05), ...fill.map((f, i) => part(f, cols[i % cols.length]))]);
      return g;
    }
    case "icecream": {
      const c = T(cone(0.2, 0.5, 14), 0, 0.25, 0, Math.PI);
      const s1 = T(sph(0.2, 12, 9), 0, 0.56, 0);
      const s2 = T(sph(0.16, 12, 9), 0, 0.74, 0);
      const ch = T(sph(0.05, 8, 6), 0, 0.9, 0);
      const g = merge([part(c, "#e0a058", 0.06), part(s1, "#ffb8d0"), part(s2, "#fff4e8"), part(ch, "#e8202a")]);
      g.rotateZ(0.5); g.translate(0.2, -0.05, 0);
      return g;
    }
    case "cake": {
      const th = 0.9;
      const l1 = T(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 10, 1, false, Math.PI - th / 2, th), 0.25, 0.08, 0);
      const l2 = T(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 10, 1, false, Math.PI - th / 2, th), 0.25, 0.185, 0);
      const l3 = T(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 10, 1, false, Math.PI - th / 2, th), 0.25, 0.29, 0);
      const top = T(new THREE.CylinderGeometry(0.56, 0.56, 0.04, 10, 1, false, Math.PI - th / 2, th), 0.25, 0.39, 0);
      const ch = T(sph(0.06, 8, 6), -0.12, 0.45, 0);
      return merge([part(l1, "#ffe8c0"), part(l2, "#ff8ab8"), part(l3, "#ffe8c0"), part(top, "#ffffff"), part(ch, "#e8202a")]);
    }
    case "croissant": {
      const segs = bits(7, 47, (i) => { const t = (i - 3) / 3, a = t * 1.2; const s = 0.17 - Math.abs(t) * 0.09; return T(sph(s, 10, 8), Math.sin(a) * 0.32, s * 0.9, Math.cos(a) * 0.32 - 0.25, 0, a, 0, 1.15, 0.9, 1); });
      return merge(segs.map((g, i) => part(g, i % 2 ? "#d88a3a" : "#e8a650", 0.04)));
    }
    case "carrot": {
      const c = T(cone(0.13, 0.7, 12), 0.05, 0.13, 0, 0, 0, Math.PI / 2);
      const leaves = bits(4, 53, (i) => T(cone(0.04, 0.25, 5), -0.38, 0.17 + (i - 1.5) * 0.04, (i - 1.5) * 0.04, 0, 0, Math.PI / 2 + (i - 1.5) * 0.3));
      return merge([part(c, "#ff8a1a", 0.06), ...leaves.map((g) => part(g, "#3ab04a"))]);
    }
    case "popcorn": {
      const ks = bits(7, 59, (i, r) => T(bumpy(new THREE.IcosahedronGeometry(0.11 + r() * 0.04, 1), 0.25, i), (r() - 0.5) * 0.4, 0.1 + r() * 0.14, (r() - 0.5) * 0.4));
      return merge(ks.map((g, i) => part(g, i % 3 === 0 ? "#ffe07a" : "#fff8e0", 0.05)));
    }
    case "pancake": {
      const ls = [0, 1, 2].map((i) => T(cyl(0.38 - i * 0.01, 0.38, 0.08, 18), 0, 0.04 + i * 0.085, 0));
      const syr = T(bumpy(cyl(0.32, 0.34, 0.025, 18), 0.08, 2), 0, 0.27, 0);
      const but = T(box(0.12, 0.08, 0.12), 0, 0.31, 0, 0, 0.4);
      return merge([...ls.map((g) => part(g, "#e8b060", 0.05)), part(syr, "#a8501a"), part(but, "#fff0a0")]);
    }
    case "boba": {
      const cup = T(cyl(0.26, 0.2, 0.6, 14), 0, 0.3, 0);
      const lid = T(new THREE.SphereGeometry(0.26, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.6, 0, 0, 0, 0, 1, 0.3, 1);
      const straw = T(cyl(0.035, 0.035, 0.5, 8), 0.06, 0.8, 0, 0, 0, -0.2);
      const pearls = bits(9, 61, (i) => { const a = (i / 9) * Math.PI * 2; return T(sph(0.05, 6, 5), Math.cos(a) * 0.205, 0.07, Math.sin(a) * 0.205); });
      return merge([part(cup, "#e0c09a", 0.03), part(lid, "#ffffff"), part(straw, "#ff5aa8"), ...pearls.map((g) => part(g, "#2a1a10"))]);
    }
    case "pretzel": {
      const a = T(tor(0.18, 0.06, 7, 16), -0.14, 0.07, 0.05, Math.PI / 2);
      const b = T(tor(0.18, 0.06, 7, 16), 0.14, 0.07, 0.05, Math.PI / 2);
      const c = T(tor(0.3, 0.06, 7, 18, Math.PI), 0, 0.07, -0.08, Math.PI / 2, 0, 0);
      const salt = bits(8, 67, (i, r) => T(box(0.03, 0.03, 0.03), (r() - 0.5) * 0.6, 0.13, (r() - 0.5) * 0.4));
      return merge([part(a, "#a8602a", 0.05), part(b, "#a8602a", 0.05), part(c, "#a8602a", 0.05), ...salt.map((g) => part(g, "#ffffff"))]);
    }
    case "noodles": {
      const bowl = T(new THREE.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, 0.4, 0);
      const soup = T(cyl(0.37, 0.37, 0.02, 16), 0, 0.36, 0);
      const nd = bits(5, 71, (i, r) => T(tor(0.1 + r() * 0.06, 0.025, 5, 12), (r() - 0.5) * 0.3, 0.38, (r() - 0.5) * 0.3, Math.PI / 2 + (r() - 0.5) * 0.5));
      const egg = T(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.15, 0.37, 0.1);
      return merge([part(bowl, "#e8302a"), part(soup, "#e8b060"), ...nd.map((g) => part(g, "#ffe07a")), part(egg, "#ffffff")]);
    }
    case "corn": {
      const c = T(bumpy(new THREE.CapsuleGeometry(0.15, 0.45, 6, 12), 0.05, 9), 0, 0.17, 0, 0, 0, Math.PI / 2);
      const h1 = T(cone(0.12, 0.45, 6), -0.25, 0.15, 0.08, 0, 0, Math.PI / 2 - 0.2, 1, 1, 0.4);
      const h2 = T(cone(0.12, 0.45, 6), -0.25, 0.15, -0.08, 0, 0, Math.PI / 2 + 0.2, 1, 1, 0.4);
      return merge([part(c, "#ffd02a", 0.06), part(h1, "#7ac04a"), part(h2, "#6ab03a")]);
    }
  }
}

const foodCache = new Map<FoodKind, G>();
export function foodGeo(k: FoodKind): G {
  let g = foodCache.get(k);
  if (!g) { g = food(k); foodCache.set(k, g); }
  return g;
}

// ---------------------------------------------------------------- table props (giant, round the plate)
export function propGeo(p: Prop, col: string): G {
  switch (p) {
    case "fork": {
      const h = T(box(0.12, 0.04, 1.4), 0, 0.02, 0.5);
      const neck = T(box(0.22, 0.04, 0.3), 0, 0.02, -0.3);
      const tines = [-0.09, -0.03, 0.03, 0.09].map((x) => T(box(0.035, 0.04, 0.45), x, 0.02, -0.66));
      return merge([part(h, col), part(neck, col), ...tines.map((g) => part(g, col))]);
    }
    case "spoon": {
      const h = T(box(0.12, 0.04, 1.3), 0, 0.02, 0.5);
      const bowl = T(new THREE.SphereGeometry(0.22, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, 0.12, -0.38, 0, 0, 0, 1, 0.45, 1.4);
      return merge([part(h, col), part(bowl, col)]);
    }
    case "knife": {
      const h = T(box(0.14, 0.06, 0.7), 0, 0.03, 0.55);
      const bl = T(box(0.2, 0.02, 1.0), 0.03, 0.01, -0.3);
      return merge([part(h, "#4a3a3a"), part(bl, col)]);
    }
    case "cup": {
      const c = T(new THREE.CylinderGeometry(0.4, 0.3, 0.6, 18, 1, true), 0, 0.3, 0);
      const bottom = T(cyl(0.3, 0.3, 0.04, 18), 0, 0.02, 0);
      const handle = T(tor(0.16, 0.04, 6, 12, Math.PI * 1.2), 0.44, 0.32, 0, 0, 0, -Math.PI * 0.6);
      const tea = T(cyl(0.37, 0.37, 0.02, 18), 0, 0.5, 0);
      const plate = T(cyl(0.6, 0.55, 0.04, 20), 0, 0.0, 0);
      return merge([part(c, col), part(bottom, col), part(handle, col), part(tea, "#a86a3a"), part(plate, col)]);
    }
    case "plate": return merge([part(T(cyl(0.6, 0.45, 0.06, 24), 0, 0.03, 0), col), part(T(tor(0.56, 0.03, 6, 24), 0, 0.06, 0, Math.PI / 2), col)]);
    case "candle": {
      const c = T(cyl(0.12, 0.12, 0.9, 12), 0, 0.45, 0);
      const holder = T(cyl(0.25, 0.3, 0.08, 14), 0, 0.04, 0);
      const wick = T(cyl(0.01, 0.01, 0.06, 4), 0, 0.93, 0);
      return merge([part(c, "#fff4e0"), part(holder, col), part(wick, "#2a2a2a")]);
    }
    case "lantern": {
      const b = T(sph(0.4, 14, 10), 0, 0.5, 0, 0, 0, 0, 1, 1.15, 1);
      const t1 = T(cyl(0.18, 0.18, 0.08, 12), 0, 0.98, 0);
      const t2 = T(cyl(0.18, 0.18, 0.08, 12), 0, 0.04, 0);
      const bands = [0.3, 0.5, 0.7].map((y) => T(tor(0.4 * Math.sin(Math.acos((y - 0.5) / 0.46)), 0.012, 4, 20), 0, y, 0, Math.PI / 2));
      return merge([part(b, col), part(t1, "#2a1a1a"), part(t2, "#2a1a1a"), ...bands.map((g) => part(g, "#ffd84a"))]);
    }
    case "glass": {
      const g = T(new THREE.CylinderGeometry(0.28, 0.24, 0.9, 16, 1, true), 0, 0.45, 0);
      const juice = T(cyl(0.26, 0.24, 0.55, 16), 0, 0.3, 0);
      const straw = T(cyl(0.025, 0.025, 0.8, 6), 0.08, 0.8, 0, 0, 0, -0.25);
      return merge([part(g, "#e8f6ff"), part(juice, "#ff8a3a"), part(straw, "#ff4a7a")]);
    }
    case "teapot": {
      const b = T(sph(0.42, 16, 12), 0, 0.4, 0, 0, 0, 0, 1, 0.85, 1);
      const lid = T(sph(0.2, 12, 6), 0, 0.74, 0, 0, 0, 0, 1, 0.5, 1);
      const knob = T(sph(0.06, 8, 6), 0, 0.84, 0);
      const spout = T(cyl(0.05, 0.1, 0.45, 8), 0.5, 0.48, 0, 0, 0, -0.9);
      const handle = T(tor(0.2, 0.045, 6, 12, Math.PI * 1.2), -0.44, 0.46, 0, 0, 0, Math.PI * 0.4);
      return merge([part(b, col), part(lid, col), part(knob, "#ffd84a"), part(spout, col), part(handle, col)]);
    }
    case "bowl": {
      const b = T(new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, 0.45, 0);
      const rim = T(tor(0.5, 0.03, 6, 24), 0, 0.45, 0, Math.PI / 2);
      const fill = T(cyl(0.47, 0.47, 0.02, 18), 0, 0.4, 0);
      return merge([part(b, col), part(rim, col), part(fill, "#f0d8a0")]);
    }
  }
}

// ---------------------------------------------------------------- pickups
export function coinGeo(): G {
  const c = T(cyl(0.4, 0.4, 0.1, 20), 0, 0, 0, Math.PI / 2);
  const rim = T(tor(0.4, 0.05, 6, 20), 0, 0, 0);
  const star = T(cyl(0.2, 0.2, 0.12, 5), 0, 0, 0, Math.PI / 2);
  return merge([part(c, "#ffc82a"), part(rim, "#ffe07a"), part(star, "#fff4a0")]);
}
export function heartGeo(): G {
  const a = T(sph(0.24, 12, 10), -0.17, 0.1, 0);
  const b = T(sph(0.24, 12, 10), 0.17, 0.1, 0);
  const c = T(cone(0.38, 0.5, 14), 0, -0.2, 0, Math.PI);
  return merge([part(a, "#ff3a5a"), part(b, "#ff3a5a"), part(c, "#ff3a5a")]);
}
export function powerGeo(k: "magnet" | "turbo" | "shield" | "ghost" | "double"): G {
  switch (k) {
    case "magnet": {
      const u = T(tor(0.26, 0.1, 8, 16, Math.PI), 0, 0.05, 0, 0, 0, Math.PI);
      const t1 = T(cyl(0.1, 0.1, 0.16, 10), -0.26, 0.12, 0);
      const t2 = T(cyl(0.1, 0.1, 0.16, 10), 0.26, 0.12, 0);
      return merge([part(u, "#ff3a4a"), part(t1, "#e8eef4"), part(t2, "#e8eef4")]);
    }
    case "turbo": return food("pepper").rotateZ(0.6).scale(1.1, 1.1, 1.1);
    case "shield": {
      const s = sph(0.32, 16, 12);
      const c = T(tor(0.32, 0.03, 6, 24), 0, 0, 0, Math.PI / 2);
      return merge([part(s, "#7ae0ff"), part(c, "#ffffff")]);
    }
    case "ghost": {
      const b = T(new THREE.CapsuleGeometry(0.24, 0.2, 6, 12), 0, 0, 0);
      const e1 = T(sph(0.05, 6, 5), -0.08, 0.12, 0.22);
      const e2 = T(sph(0.05, 6, 5), 0.08, 0.12, 0.22);
      return merge([part(b, "#f4f0ff"), part(e1, "#2a2a4a"), part(e2, "#2a2a4a")]);
    }
    case "double": {
      const c = coinGeo().clone();
      const x1 = T(box(0.06, 0.32, 0.14), 0, 0, 0, 0, 0, 0.7);
      const x2 = T(box(0.06, 0.32, 0.14), 0, 0, 0, 0, 0, -0.7);
      return merge([c, part(x1, "#ff5a2a"), part(x2, "#ff5a2a")]);
    }
  }
}

// ---------------------------------------------------------------- hats (sized for a head of radius 1, facing +z)
export function hatGeo(h: Hat, col: string): G | null {
  switch (h) {
    case "none": return null;
    case "crown": {
      const band = T(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14, 1, true), 0, 0.95, 0);
      const spikes = bits(6, 3, (i) => { const a = (i / 6) * Math.PI * 2; return T(cone(0.1, 0.3, 6), Math.cos(a) * 0.48, 1.24, Math.sin(a) * 0.48); });
      const gems = bits(6, 5, (i) => { const a = (i / 6) * Math.PI * 2 + 0.5; return T(sph(0.06, 6, 5), Math.cos(a) * 0.5, 0.95, Math.sin(a) * 0.5); });
      return merge([part(band, col), ...spikes.map((g) => part(g, col)), ...gems.map((g) => part(g, "#ff3a6a"))]);
    }
    case "chef": {
      const b = T(cyl(0.42, 0.4, 0.35, 14), 0, 0.98, 0);
      const puff = T(sph(0.5, 12, 9), 0, 1.36, 0, 0, 0, 0, 1, 0.75, 1);
      return merge([part(b, col), part(puff, col)]);
    }
    case "horns": return merge([part(T(cone(0.13, 0.5, 8), -0.45, 1.0, -0.1, 0, 0, 0.5), col), part(T(cone(0.13, 0.5, 8), 0.45, 1.0, -0.1, 0, 0, -0.5), col)]);
    case "bow": {
      const a = T(cone(0.22, 0.4, 8), -0.24, 0.98, -0.1, 0, 0, Math.PI / 2, 1, 1, 0.6);
      const b = T(cone(0.22, 0.4, 8), 0.24, 0.98, -0.1, 0, 0, -Math.PI / 2, 1, 1, 0.6);
      const k = T(sph(0.1, 8, 6), 0, 0.98, -0.1);
      return merge([part(a, col), part(b, col), part(k, col)]);
    }
    case "shades": {
      const l = T(box(0.42, 0.24, 0.06), -0.3, 0.38, 0.86);
      const r = T(box(0.42, 0.24, 0.06), 0.3, 0.38, 0.86);
      const br = T(box(0.2, 0.05, 0.05), 0, 0.44, 0.88);
      return merge([part(l, col), part(r, col), part(br, col)]);
    }
    case "leaf": return merge([part(T(sph(0.3, 10, 6), 0.1, 1.05, -0.1, 0, 0.4, 0.5, 1.4, 0.25, 0.7), col), part(T(cyl(0.03, 0.04, 0.25, 5), 0, 0.92, -0.1), "#6a4a1a")]);
    case "antenna": return merge([part(T(cyl(0.03, 0.03, 0.6, 5), -0.25, 1.1, -0.1, 0, 0, 0.3), "#2a2a3a"), part(T(cyl(0.03, 0.03, 0.6, 5), 0.25, 1.1, -0.1, 0, 0, -0.3), "#2a2a3a"), part(T(sph(0.1, 8, 6), -0.34, 1.4, -0.1), col), part(T(sph(0.1, 8, 6), 0.34, 1.4, -0.1), col)]);
    case "halo": return merge([part(T(tor(0.45, 0.06, 6, 24), 0, 1.35, 0, Math.PI / 2), col)]);
  }
}
