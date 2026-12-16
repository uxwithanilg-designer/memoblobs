// Hollowmere Grand — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex so
// a whole floor's furniture is one mesh: beds with posts and pillows, wardrobes, dressers, travel trunks, bookshelves,
// tables, the front desk, chairs, the piano, the grandfather clock, fireplaces, sofas, barrels, crates, potted palms,
// marble busts, pews, the organ, bathtubs, easels, candelabras, the luggage counter, slot machines, card tables, pool
// loungers, washing machines, laundry carts, the bar and the boilers. Then the haunts, each in parts the renderer
// moves: the Concierge (tall and thin in a long tailcoat, white gloves, a pale face with no features but its eyes),
// the tailor's mannequins (smooth heads, jointed limbs, a measuring tape) and the Drowned (a soaked guest on all fours,
// long wet hair over its face). And you: Ivy, a night photographer in a long coat and scarf with her camera, walking,
// running, sneaking. And the things you pick up: master keys, fuses, luggage tags, the gramophone, flash bulbs,
// heart lockets and silver.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Rng, mix, shade } from "./core";
import type { PropKind } from "./house";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();

/** collects coloured shapes and merges them into one geometry */
export class Kit {
  parts: THREE.BufferGeometry[] = [];
  private add(g: THREE.BufferGeometry, col: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng !== g) g.dispose();
    // tilt first (x, z), then turn (y)
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), _s.set(sx, sy, sz));
    ng.applyMatrix4(_m);
    const n = ng.attributes.position.count, cols = new Float32Array(n * 3);
    _c.set(col).convertSRGBToLinear();
    // a little shading baked in: darker underneath
    const pos = ng.attributes.position.array as Float32Array;
    for (let i = 0; i < n; i++) { const k = 0.82 + 0.18 * Math.min(1, Math.max(0, (pos[i * 3 + 1] + 0.2) / 1.6)); cols[i * 3] = _c.r * k; cols[i * 3 + 1] = _c.g * k; cols[i * 3 + 2] = _c.b * k; }
    ng.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    if (ng.attributes.uv) ng.deleteAttribute("uv");
    this.parts.push(ng);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, col: string, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz); }
  cyl(rt: number, rb: number, h: number, x: number, y: number, z: number, col: string, seg = 10, rx = 0, rz = 0, ry = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), col, x, y, z, rx, ry, rz); }
  ball(r: number, x: number, y: number, z: number, col: string, sx = 1, sy = 1, sz = 1, seg = 10) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 3)), col, x, y, z, 0, 0, 0, sx, sy, sz); }
  cone(r: number, h: number, x: number, y: number, z: number, col: string, seg = 8, rx = 0, rz = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), col, x, y, z, rx, 0, rz); }
  torus(r: number, t: number, x: number, y: number, z: number, col: string, rx = 0, ry = 0, arc = Math.PI * 2) { return this.add(new THREE.TorusGeometry(r, t, 6, 16, arc), col, x, y, z, rx, ry); }
  geo(g: THREE.BufferGeometry, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { return this.add(g, col, x, y, z, rx, ry, rz, sx, sy, sz); }
  build(): THREE.BufferGeometry {
    const g = this.parts.length ? mergeGeometries(this.parts, false)! : new THREE.BufferGeometry();
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeVertexNormals();
    return g;
  }
}

export interface Pal { wood: string; dark: string; cloth: string; metal: string; stone: string; trim: string }

/**
 * Adds one piece of furniture to the kit, in its own space: `len` tiles along x (centred on 0), its back against the
 * wall at z = -0.5 and its front towards +z, standing on y = 0. Then the caller moves and turns it into place.
 */
export function furnish(k: Kit, kind: PropKind, len: number, P: Pal, v: number, at: (x: number, y: number, z: number) => [number, number, number], ry: number) {
  const r = new Rng(v * 131 + kind.length * 17);
  const L = len;
  // every shape goes through `at` (the prop's place in the world) and turns with it
  const B = (w: number, h: number, d: number, x: number, y: number, z: number, col: string, rx = 0) => { const [X, Y, Z] = at(x, y, z); k.box(w, h, d, X, Y, Z, col, ry, rx); };
  const C = (rt: number, rb: number, h: number, x: number, y: number, z: number, col: string, seg = 10, rx = 0, rz = 0) => { const [X, Y, Z] = at(x, y, z); k.cyl(rt, rb, h, X, Y, Z, col, seg, rx, rz, ry); };
  const S = (rad: number, x: number, y: number, z: number, col: string, sx = 1, sy = 1, sz = 1) => { const [X, Y, Z] = at(x, y, z); k.ball(rad, X, Y, Z, col, sx, sy, sz, 8); };
  const legs = (w: number, d: number, h: number, z: number, col: string, t = 0.06) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(t, h, t, sx * (w / 2 - t), h / 2, z + sz * (d / 2 - t), col); };
  const wood = mix(P.wood, P.dark, r.range(0, 0.4));
  switch (kind) {
    case "bed": case "cot": {
      // it lies along the wall: the head at -x, the foot at +x
      const cot = kind === "cot", w = cot ? 0.82 : 0.98, frame = cot ? "#6a6a66" : shade(wood, -0.15), y0 = cot ? 0.45 : 0.36;
      B(1.95, 0.3, w, 0, y0, 0, frame);
      B(1.85, 0.2, w - 0.08, 0.02, y0 + 0.24, 0, cot ? "#c8c4b8" : "#d8d0c0");
      B(1.15, 0.12, w - 0.04, 0.38, y0 + 0.36, 0, cot ? "#9aa4a8" : P.cloth);
      S(0.2, -0.68, y0 + 0.4, 0, "#e8e0d0", 0.75, 0.45, cot ? 1.6 : 1.9);
      if (cot) { for (const sx of [-0.94, 0.94]) for (const sz of [-1, 1]) B(0.05, 0.45, 0.05, sx, 0.22, sz * (w / 2 - 0.03), "#5a5a56"); B(0.05, 0.85, w, -0.97, 0.45, 0, "#7a7a76"); }
      else {
        B(0.08, 1.3, w + 0.04, -0.98, 0.65, 0, wood); B(0.04, 0.5, w - 0.2, -0.95, 0.95, 0, shade(wood, 0.12));
        B(0.08, 0.75, w + 0.04, 0.98, 0.37, 0, wood);
        for (const sz of [-1, 1]) { C(0.045, 0.045, 1.85, -0.98, 0.92, sz * (w / 2 + 0.01), shade(wood, -0.2), 6); C(0.045, 0.045, 1.15, 0.98, 0.58, sz * (w / 2 + 0.01), shade(wood, -0.2), 6); S(0.06, -0.98, 1.87, sz * (w / 2 + 0.01), shade(wood, -0.25)); }
      }
      break;
    }
    case "wardrobe": {
      B(0.95, 2.2, 0.6, 0, 1.1, -0.2, wood);
      B(1.05, 0.1, 0.68, 0, 2.25, -0.2, shade(wood, -0.2));
      B(0.9, 0.08, 0.64, 0, 0.06, -0.2, shade(wood, -0.3));
      for (const sx of [-0.225, 0.225]) { B(0.4, 1.85, 0.03, sx, 1.15, 0.11, shade(wood, 0.08)); B(0.3, 0.75, 0.02, sx, 1.55, 0.13, shade(wood, -0.12)); B(0.3, 0.6, 0.02, sx, 0.65, 0.13, shade(wood, -0.12)); }
      for (const sx of [-0.04, 0.04]) S(0.025, sx, 1.15, 0.15, P.metal);
      break;
    }
    case "cabinet": {
      B(0.9, 0.95, 0.5, 0, 0.5, -0.24, wood);
      B(0.96, 0.05, 0.56, 0, 0.99, -0.24, shade(wood, -0.2));
      for (let i = 0; i < 3; i++) { B(0.8, 0.24, 0.02, 0, 0.22 + i * 0.29, 0.02, shade(wood, 0.1)); S(0.025, 0, 0.22 + i * 0.29, 0.04, P.metal); }
      if (r.chance(0.6)) { C(0.05, 0.07, 0.25, -0.25, 1.13, -0.3, P.stone, 8); }
      break;
    }
    case "chest": {
      B(0.85, 0.45, 0.5, 0, 0.25, -0.15, wood);
      { const [X, Y, Z] = at(0, 0.48, -0.15); k.cyl(0.25, 0.25, 0.85, X, Y, Z, shade(wood, -0.1), 10, 0, Math.PI / 2, ry); }
      for (const sx of [-0.3, 0.3]) B(0.05, 0.5, 0.54, sx, 0.3, -0.15, P.metal);
      B(0.1, 0.12, 0.03, 0, 0.42, 0.11, P.metal);
      break;
    }
    case "bookshelf": {
      B(0.96, 2.3, 0.38, 0, 1.15, -0.3, shade(wood, -0.25));
      for (let s = 0; s < 5; s++) {
        const y = 0.12 + s * 0.44;
        B(0.9, 0.04, 0.34, 0, y, -0.28, wood);
        let x = -0.42;
        while (x < 0.4) { const bw = r.range(0.04, 0.09), bh = r.range(0.24, 0.36); if (r.chance(0.08)) { x += bw * 2; continue; } B(bw, bh, r.range(0.22, 0.28), x + bw / 2, y + 0.02 + bh / 2, -0.26, r.pick(["#5a1a1a", "#1a2a4a", "#2a4a2a", "#4a3a1a", "#3a1a3a", "#6a5a3a", "#2a2a2a"])); x += bw + 0.005; }
      }
      break;
    }
    case "table": {
      const w = 0.9 * L, d = 0.8;
      B(w, 0.06, d, 0, 0.76, 0, wood);
      legs(w, d, 0.74, 0, shade(wood, -0.2));
      if (r.chance(0.5)) B(w * 0.6, 0.01, d * 0.7, 0, 0.795, 0, "#d8d0c0");
      if (r.chance(0.6)) C(0.04, 0.05, 0.12, r.range(-0.2, 0.2), 0.85, r.range(-0.2, 0.2), "#e8e4dc", 8);
      break;
    }
    case "desk": {
      B(1.8, 0.06, 0.75, 0, 0.78, -0.12, wood);
      for (const sx of [-0.65, 0.65]) { B(0.45, 0.74, 0.7, sx, 0.38, -0.12, shade(wood, -0.1)); for (let i = 0; i < 3; i++) { B(0.4, 0.2, 0.02, sx, 0.15 + i * 0.23, 0.24, shade(wood, 0.08)); S(0.02, sx, 0.15 + i * 0.23, 0.26, P.metal); } }
      B(0.5, 0.02, 0.35, 0, 0.82, -0.05, "#e8dcb8");
      C(0.03, 0.04, 0.08, 0.5, 0.86, -0.3, "#202020", 8);
      break;
    }
    case "chair": {
      B(0.46, 0.06, 0.46, 0, 0.46, 0.05, wood);
      legs(0.46, 0.46, 0.45, 0.05, shade(wood, -0.2), 0.045);
      B(0.46, 0.6, 0.05, 0, 0.78, -0.16, wood);
      B(0.36, 0.42, 0.02, 0, 0.8, -0.13, P.cloth);
      break;
    }
    case "piano": {
      B(1.7, 1.2, 0.6, 0, 0.6, -0.2, "#0e0c0c");
      B(1.6, 0.06, 0.25, 0, 0.75, 0.2, "#f0ece0");
      for (let i = 0; i < 22; i++) if (i % 7 !== 2 && i % 7 !== 6) B(0.03, 0.05, 0.14, -0.73 + i * 0.07 + 0.035, 0.79, 0.15, "#0a0a0a");
      B(1.7, 0.1, 0.35, 0, 0.7, 0.22, "#151212");
      for (const sx of [-0.78, 0.78]) B(0.08, 0.7, 0.08, sx, 0.35, 0.3, "#0e0c0c");
      B(1.2, 0.5, 0.02, 0, 1.0, 0.11, "#1a1616");
      break;
    }
    case "clock": {
      B(0.55, 2.1, 0.4, 0, 1.05, -0.25, wood);
      B(0.62, 0.2, 0.46, 0, 2.15, -0.25, shade(wood, -0.2));
      C(0.2, 0.2, 0.03, 0, 1.75, -0.04, "#e8e0c8", 16, Math.PI / 2);
      B(0.02, 0.15, 0.01, 0, 1.79, -0.02, "#101010"); B(0.12, 0.02, 0.01, 0.05, 1.75, -0.02, "#101010");
      B(0.3, 0.9, 0.02, 0, 0.95, -0.04, "#1a1410");
      C(0.07, 0.07, 0.02, 0, 0.62, -0.03, P.metal, 12, Math.PI / 2);
      break;
    }
    case "fireplace": {
      const st = P.stone;
      B(1.9, 1.2, 0.5, 0, 0.6, -0.3, st);
      B(2.1, 0.12, 0.6, 0, 1.26, -0.28, shade(st, 0.1));
      B(1.1, 0.8, 0.52, 0, 0.42, -0.28, "#0a0806");
      B(0.9, 0.06, 0.3, 0, 0.12, -0.2, "#2a1a10");
      for (let i = 0; i < 3; i++) { const [X, Y, Z] = at(-0.2 + i * 0.2, 0.2, -0.2); k.cyl(0.05, 0.05, 0.7, X, Y, Z, "#3a2414", 6, 0, Math.PI / 2 + r.range(-0.3, 0.3), ry + 0.4); }
      B(1.5, 1.2, 0.15, 0, 2.0, -0.42, shade(st, -0.1));
      if (r.chance(0.6)) for (const sx of [-0.6, 0.6]) C(0.05, 0.07, 0.3, sx, 1.47, -0.3, "#c8b070", 8);
      break;
    }
    case "sofa": {
      const w = 0.95 * L;
      B(w, 0.4, 0.75, 0, 0.3, -0.05, P.cloth);
      B(w, 0.6, 0.2, 0, 0.75, -0.38, shade(P.cloth, -0.1));
      for (const sx of [-1, 1]) B(0.16, 0.55, 0.75, sx * (w / 2 - 0.08), 0.5, -0.05, shade(P.cloth, -0.15));
      for (let i = 0; i < L; i++) B(w / L - 0.08, 0.1, 0.55, -w / 2 + (i + 0.5) * (w / L), 0.55, 0, shade(P.cloth, 0.08));
      for (const sx of [-1, 1]) for (const sz of [-0.36, 0.28]) B(0.06, 0.12, 0.06, sx * (w / 2 - 0.08), 0.06, sz, P.dark);
      break;
    }
    case "barrel": {
      C(0.33, 0.33, 0.9, 0, 0.45, -0.05, "#5a3a20", 12);
      S(0.36, 0, 0.45, -0.05, "#5a3a20", 1, 1.15, 1);
      for (const y of [0.15, 0.75]) C(0.37, 0.37, 0.05, 0, y, -0.05, "#2a2420", 12);
      break;
    }
    case "crate": {
      const s = r.range(0.6, 0.8);
      B(s, s, s, 0, s / 2, -0.1, "#7a5a34", r.range(-0.2, 0.2));
      B(s + 0.02, 0.08, s + 0.02, 0, s * 0.85, -0.1, "#5a3e20");
      B(s + 0.02, 0.08, s + 0.02, 0, s * 0.15, -0.1, "#5a3e20");
      if (r.chance(0.5)) B(s * 0.7, s * 0.6, s * 0.7, r.range(-0.05, 0.05), s + s * 0.3, -0.1, "#6a4a2a", r.range(-0.5, 0.5));
      break;
    }
    case "plant": {
      C(0.22, 0.16, 0.4, 0, 0.2, -0.1, "#6a3a24", 10);
      const dead = r.chance(0.5);
      for (let i = 0; i < 9; i++) { const a = r.range(0, Math.PI * 2), h = r.range(0.4, 1.1); const [X, Y, Z] = at(Math.cos(a) * 0.12, 0.4 + h / 2, -0.1 + Math.sin(a) * 0.12); k.cone(0.06, h, X, Y, Z, dead ? r.pick(["#4a4024", "#3a3420", "#5a4a2a"]) : r.pick(["#1e4a24", "#2a5a2a", "#245030"]), 4, Math.cos(a) * 0.35, Math.sin(a) * 0.35); }
      break;
    }
    case "bust": {
      B(0.36, 1.0, 0.36, 0, 0.5, -0.1, P.stone);
      B(0.44, 0.06, 0.44, 0, 1.03, -0.1, shade(P.stone, 0.1));
      S(0.2, 0, 1.25, -0.1, "#d8d4cc", 1.3, 0.8, 0.9);
      S(0.13, 0, 1.5, -0.08, "#e0dcd4", 0.9, 1.15, 1);
      B(0.08, 0.14, 0.08, 0, 1.36, -0.1, "#d8d4cc");
      break;
    }
    case "dollshelf": {
      B(0.95, 2.0, 0.34, 0, 1.0, -0.32, shade(wood, -0.2));
      for (let s = 0; s < 4; s++) {
        const y = 0.2 + s * 0.48; B(0.88, 0.03, 0.3, 0, y, -0.3, wood);
        for (let i = 0; i < 3; i++) { const x = -0.28 + i * 0.28; B(0.12, 0.16, 0.08, x, y + 0.1, -0.28, r.pick(["#7a2a3a", "#2a3a6a", "#e8e0d0", "#3a2a1a"])); S(0.07, x, y + 0.25, -0.28, "#f0e8e0"); }
      }
      break;
    }
    case "pew": {
      const w = 0.95 * L;
      B(w, 0.06, 0.45, 0, 0.45, 0, wood);
      B(w, 0.6, 0.05, 0, 0.75, -0.22, wood);
      for (const sx of [-1, 1]) B(0.06, 0.95, 0.5, sx * (w / 2 - 0.03), 0.48, -0.02, shade(wood, -0.2));
      break;
    }
    case "organ": {
      B(1.9, 1.0, 0.7, 0, 0.5, -0.15, "#1a1210");
      B(1.6, 0.05, 0.25, 0, 0.82, 0.25, "#e8e0d0");
      for (let i = 0; i < 11; i++) { const h = 1.2 + Math.sin(i / 10 * Math.PI) * 1.0; C(0.06, 0.06, h, -0.8 + i * 0.16, 1.0 + h / 2, -0.35, "#b8a070", 8); }
      break;
    }
    case "coffin": {
      const [X, Y, Z] = at(0, 0.32, 0);
      const shape = new THREE.Shape(); shape.moveTo(-0.95, -0.2); shape.lineTo(-0.95, 0.2); shape.lineTo(0.45, 0.32); shape.lineTo(0.95, 0.22); shape.lineTo(0.95, -0.22); shape.lineTo(0.45, -0.32); shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false }); g.translate(0, 0, -0.25); g.rotateX(-Math.PI / 2);
      k.geo(g, "#2a1a12", X, Y, Z, 0, ry);
      const g2 = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false }); g2.translate(0, 0, -0.03); g2.rotateX(-Math.PI / 2); g2.scale(1.02, 1, 1.04);
      k.geo(g2, "#3a2418", X, Y + 0.28, Z, 0, ry);
      B(0.4, 0.03, 0.05, 0.25, 0.63, 0, P.metal); B(0.05, 0.03, 0.25, 0.33, 0.63, 0, P.metal);
      break;
    }
    case "stove": {
      B(0.95, 0.85, 0.65, 0, 0.43, -0.15, "#2a2a2c");
      B(1.0, 0.05, 0.7, 0, 0.87, -0.15, "#3a3a3c");
      B(0.5, 0.35, 0.02, 0, 0.4, 0.18, "#1a1a1a");
      C(0.08, 0.08, 1.4, 0.3, 1.6, -0.35, "#2a2a2c", 8);
      C(0.14, 0.12, 0.16, -0.2, 0.97, -0.1, "#4a4a4a", 10);
      break;
    }
    case "tub": {
      B(1.65, 0.55, 0.78, 0, 0.36, 0, "#e8e4dc");
      B(1.5, 0.02, 0.62, 0, 0.62, 0, r.chance(0.4) ? "#3a2a1a" : "#a8b4b0");
      for (const sx of [-0.7, 0.7]) for (const sz of [-0.3, 0.3]) S(0.06, sx, 0.06, sz, P.metal);
      C(0.02, 0.02, 0.35, -0.78, 0.75, 0, P.metal, 6);
      break;
    }
    case "easel": {
      for (const sx of [-0.25, 0.25]) { const [X, Y, Z] = at(sx, 0.85, 0); k.box(0.04, 1.75, 0.04, X, Y, Z, wood, ry, -0.12, sx > 0 ? -0.1 : 0.1); }
      B(0.7, 0.85, 0.03, 0, 1.15, 0.1, "#e8dcc8", -0.12);
      B(0.6, 0.7, 0.01, 0, 1.15, 0.12, r.pick(["#3a2020", "#20283a", "#2a3a2a"]), -0.12);
      break;
    }
    case "candelabra": {
      C(0.18, 0.22, 0.06, 0, 0.03, 0, "#b8964a", 10);
      C(0.03, 0.04, 1.3, 0, 0.68, 0, "#b8964a", 8);
      for (const sx of [-0.2, 0, 0.2]) { B(0.025, 0.025, Math.abs(sx) * 2 + 0.01, sx / 2, 1.3, 0, "#b8964a"); C(0.03, 0.03, 0.2, sx, 1.42, 0, "#efe8d8", 8); }
      break;
    }
    case "altar": {
      // the luggage counter: polished wood, a brass bell, a ledger
      B(1.0, 0.98, 0.62, 0, 0.49, 0, shade(wood, -0.05));
      B(1.1, 0.06, 0.72, 0, 1.0, 0, "#2a1810");
      B(1.0, 0.7, 0.02, 0, 0.55, 0.32, shade(wood, 0.12));
      C(0.09, 0.11, 0.03, 0.28, 1.045, 0.05, "#c8a04a", 12); S(0.08, 0.28, 1.08, 0.05, "#d8b05a", 1, 0.75, 1); S(0.015, 0.28, 1.15, 0.05, "#d8b05a");
      B(0.32, 0.03, 0.24, -0.2, 1.045, 0, "#5a1a1a"); B(0.3, 0.005, 0.22, -0.2, 1.062, 0, "#e8dcc0");
      break;
    }
    case "slot": {
      B(0.62, 1.55, 0.55, 0, 0.78, -0.18, "#2a1e2e");
      B(0.66, 0.12, 0.6, 0, 1.6, -0.18, P.trim);
      B(0.5, 0.36, 0.02, 0, 1.22, 0.1, "#0e1a2a");
      for (const sx of [-0.15, 0, 0.15]) B(0.13, 0.26, 0.01, sx, 1.22, 0.115, r.pick(["#ffd25a", "#ff4a5a", "#7aff9a", "#e8e8f0"]));
      B(0.56, 0.08, 0.2, 0, 0.88, 0.1, "#1a121e");
      C(0.02, 0.02, 0.45, 0.36, 1.05, -0.05, P.metal, 6); S(0.05, 0.36, 1.3, -0.05, "#ff2a3a");
      B(0.5, 0.18, 0.02, 0, 1.75, -0.1, "#ff8a3a");
      break;
    }
    case "cardtable": {
      const w = 0.95 * L;
      C(0.08, 0.14, 0.72, 0, 0.36, 0, P.dark, 8);
      B(w, 0.08, 1.0, 0, 0.76, 0, "#3a2414");
      B(w - 0.12, 0.02, 0.86, 0, 0.81, 0, "#0e5a32");
      for (let i = 0; i < 6; i++) B(0.06, 0.012, 0.09, r.range(-w / 3, w / 3), 0.825, r.range(-0.3, 0.3), r.pick(["#f0ece0", "#e8e0d0"]), 0);
      for (let i = 0; i < 4; i++) C(0.03, 0.03, 0.04 + r.next() * 0.08, r.range(-w / 3, w / 3), 0.84, r.range(-0.3, 0.3), r.pick(["#ff3a3a", "#2a2a2a", "#3a6aff", "#f0f0f0"]), 10);
      break;
    }
    case "lounger": {
      B(1.8, 0.08, 0.66, 0, 0.32, 0, "#e8e4dc");
      B(0.7, 0.08, 0.66, -0.78, 0.6, 0, "#e8e4dc", 0);
      { const [X, Y, Z] = at(-0.7, 0.55, 0); k.box(0.7, 0.07, 0.62, X, Y, Z, r.pick(["#3a7a8a", "#d8d0c0", "#8a3a3a"]), ry, 0, 0.6); }
      B(1.15, 0.05, 0.6, 0.25, 0.38, 0, r.pick(["#3a7a8a", "#d8d0c0", "#8a3a3a"]));
      for (const sx of [-0.8, 0.8]) for (const sz of [-0.28, 0.28]) B(0.04, 0.3, 0.04, sx, 0.15, sz, P.metal);
      if (r.chance(0.4)) B(0.5, 0.02, 0.4, 0.4, 0.42, 0, "#f0f0f0");
      break;
    }
    case "washer": {
      B(0.78, 0.92, 0.7, 0, 0.46, -0.12, "#d8d8d0");
      B(0.8, 0.06, 0.72, 0, 0.94, -0.12, "#bcbcb4");
      C(0.26, 0.26, 0.03, 0, 0.48, 0.23, "#3a3a3a", 18, Math.PI / 2);
      C(0.2, 0.2, 0.03, 0, 0.48, 0.245, r.chance(0.3) ? "#4a6a8a" : "#1a2026", 18, Math.PI / 2);
      for (const sx of [-0.22, -0.1, 0.25]) S(0.03, sx, 0.84, 0.23, sx > 0 ? "#ff5a3a" : "#e8e8e8");
      break;
    }
    case "cart": {
      B(0.82, 0.65, 0.62, 0, 0.5, -0.05, "#e8e4dc");
      B(0.86, 0.04, 0.66, 0, 0.84, -0.05, P.metal);
      for (const sx of [-0.36, 0.36]) for (const sz of [-0.27, 0.17]) { C(0.06, 0.06, 0.04, sx, 0.06, sz, "#1a1a1a", 10, Math.PI / 2); B(0.03, 0.12, 0.03, sx, 0.14, sz, P.metal); }
      for (let i = 0; i < 3; i++) S(0.2, r.range(-0.25, 0.25), 0.8, r.range(-0.2, 0.1), r.pick(["#f0f0f0", "#e8e0d0", "#c8d8e8"]), 1.2, 0.6, 1);
      B(0.04, 0.5, 0.04, -0.4, 1.05, -0.32, P.metal); B(0.04, 0.5, 0.04, 0.4, 1.05, -0.32, P.metal); B(0.84, 0.04, 0.04, 0, 1.3, -0.32, P.metal);
      break;
    }
    case "bar": {
      const w = 0.98 * L;
      B(w, 1.05, 0.6, 0, 0.52, -0.1, shade(wood, -0.1));
      B(w + 0.06, 0.06, 0.72, 0, 1.08, -0.08, "#2a1810");
      B(w, 0.06, 0.06, 0, 0.12, 0.24, P.metal);
      for (let i = 0; i < Math.round(w * 3); i++) { const x = -w / 2 + 0.2 + i * 0.33; C(0.035, 0.04, 0.26, x, 1.24, -0.25, r.pick(["#2a5a2a", "#5a2a1a", "#c8a050", "#3a3a5a"]), 8); }
      B(w * 0.8, 0.02, 0.3, 0, 1.112, -0.05, "#3a2418");
      break;
    }
    case "boilertank": {
      { const [X, Y, Z] = at(0, 0.75, -0.1); k.cyl(0.62, 0.62, 1.7, X, Y, Z, "#5a4a3a", 14, 0, Math.PI / 2, ry); }
      for (const sx of [-0.6, 0, 0.6]) { const [X, Y, Z] = at(sx, 0.75, -0.1); k.cyl(0.65, 0.65, 0.06, X, Y, Z, "#3a2a1e", 14, 0, Math.PI / 2, ry); }
      for (const sx of [-0.5, 0.5]) B(0.12, 0.2, 0.9, sx, 0.08, -0.1, "#2a2420");
      C(0.08, 0.08, 1.5, 0.4, 2.0, -0.3, "#6a4a32", 8); C(0.08, 0.08, 1.5, -0.4, 2.0, -0.3, "#6a4a32", 8);
      C(0.14, 0.14, 0.03, 0, 1.0, 0.53, "#e8e0c8", 14, Math.PI / 2);
      B(0.4, 0.3, 0.05, 0, 0.45, 0.52, "#2a1a10"); B(0.32, 0.18, 0.02, 0, 0.45, 0.55, "#ff6a1a");
      break;
    }

  }
}

// ---------------------------------------------------------------- the creatures
export interface Rig { root: THREE.Group; body: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; legs: THREE.Group[]; eyes: THREE.Mesh[]; mat: THREE.MeshLambertMaterial; eyeMat: THREE.MeshBasicMaterial; height: number }
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.castShadow = false; return x; };
const pivot = (x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };

/** the Concierge: 2.2 m, a long black tailcoat, white gloves, a pale face with nothing on it but its eyes */
export function conciergeRig(eye: string, face: string, elder: boolean): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const s = elder ? 1.12 : 1;
  const coat = "#0e0c12", dark = "#060508", shirt = "#c8c4bc", glove = "#e8e4dc";
  let k = new Kit();
  // trousers, the tailcoat (two long tails behind), the shirt front, a bow tie, the waistcoat buttons
  for (const sx of [-0.1, 0.1]) { k.cyl(0.075, 0.065, 0.95, sx, 0.5, 0, dark, 7); k.box(0.12, 0.06, 0.26, sx, 0.03, 0.05, "#020202"); }
  k.cyl(0.21, 0.19, 0.75, 0, 1.38, 0, coat, 10);
  k.box(0.36, 0.08, 0.22, 0, 1.02, 0, coat);
  for (const sx of [-0.09, 0.09]) k.box(0.14, 0.75, 0.04, sx, 0.62, -0.16, coat, 0, 0.12);
  k.box(0.16, 0.5, 0.02, 0, 1.48, 0.19, shirt);
  k.box(0.12, 0.05, 0.03, 0, 1.72, 0.2, "#7a0e14");
  for (let i = 0; i < 3; i++) k.ball(0.014, 0, 1.36 - i * 0.1, 0.205, "#c8a04a");
  for (const sx of [-1, 1]) k.box(0.1, 0.36, 0.03, sx * 0.13, 1.56, 0.17, shade(coat, 0.1), 0, 0, sx * 0.25);
  k.ball(0.26, 0, 1.76, 0, coat, 1.3, 0.45, 0.85);
  if (elder) { k.box(0.5, 0.06, 0.24, 0, 1.82, 0, "#c8a04a"); for (const sx of [-1, 1]) k.ball(0.05, sx * 0.25, 1.83, 0, "#ffd25a"); }
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 1.92, 0.02); body.add(head);
  k = new Kit();
  k.cyl(0.07, 0.08, 0.16, 0, -0.04, 0, shade(face, -0.45), 8);
  // the face: long, smooth and pale (greyed a little so a lamp full on it doesn't burn it white), slick dark hair
  const fc = shade(face, -0.3);
  k.ball(0.14, 0, 0.14, 0.02, fc, 0.92, 1.3, 0.95);
  k.ball(0.15, 0, 0.2, -0.03, "#0a0808", 1.0, 0.95, 1.02);
  for (const sx of [-0.05, 0.05]) k.ball(0.032, sx, 0.16, 0.13, "#050304", 1.25, 0.75, 0.4);
  k.box(0.08, 0.006, 0.01, 0, 0.02, 0.14, "#2a1a1a");
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.05, 0.05]) { const e = mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeMat); e.position.set(sx, 0.16, 0.148); e.scale.set(1.3, 0.7, 0.5); head.add(e); eyes.push(e); }
  const arm = (sx: number) => {
    const g = pivot(sx * 0.27, 1.72, 0); body.add(g);
    const a = new Kit();
    a.cyl(0.065, 0.055, 0.72, 0, -0.36, 0, coat, 7);
    a.cyl(0.05, 0.045, 0.06, 0, -0.73, 0, shirt, 7);
    a.cyl(0.045, 0.04, 0.12, 0, -0.82, 0.02, glove, 6);
    for (let f = 0; f < 4; f++) a.cyl(0.013, 0.008, 0.22, (f - 1.5) * 0.022, -1.0, 0.04, glove, 4, 0.1 * (f - 1.5), 0);
    if (sx > 0) { a.cyl(0.045, 0.06, 0.06, 0, -1.12, 0.06, "#c8a04a", 10); a.ball(0.02, 0, -1.08, 0.06, "#ffd25a"); }
    g.add(mesh(a.build(), mat));
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  const legL = pivot(-0.1, 0.95, 0), legR = pivot(0.1, 0.95, 0);
  root.scale.setScalar(s);
  return { root, body, head, armL, armR, legL, legR, legs: [], eyes, mat, eyeMat, height: 2.2 * s };
}
/** a tailor's mannequin, about 1.8 m: a smooth egg of a head, jointed limbs, a measuring tape round its neck */
export function mannequinRig(cloth: string, eye: string, v: number): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const skin = ["#d8c8b0", "#e8e0d4", "#c8b8a0", "#bcb4a8"][v % 4], joint = shade(skin, -0.25);
  let k = new Kit();
  // the dress form: a fitted torso, a draped half-made garment pinned to it
  k.cyl(0.16, 0.13, 0.55, 0, 1.25, 0, skin, 10);
  k.ball(0.17, 0, 1.5, 0, skin, 1.25, 0.55, 0.8);
  k.ball(0.15, 0, 0.98, 0, skin, 1.1, 0.6, 0.85);
  k.cyl(0.18, 0.24, 0.45, 0, 1.12, 0, cloth, 10);
  for (let i = 0; i < 5; i++) k.ball(0.012, -0.12 + i * 0.06, 1.33, 0.15, "#d8d8d8");
  k.torus(0.075, 0.012, 0, 1.62, 0, "#e8c84a", Math.PI / 2);
  k.box(0.03, 0.4, 0.008, 0.06, 1.42, 0.15, "#e8c84a");
  k.cyl(0.05, 0.05, 0.12, 0, 1.66, 0, skin, 8);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 1.74, 0); body.add(head);
  k = new Kit();
  k.ball(0.13, 0, 0.12, 0, skin, 0.9, 1.25, 1);
  k.box(0.005, 0.1, 0.005, 0.04, 0.15, 0.12, joint, 0, 0, -0.4);
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.045, 0.045]) { const e = mesh(new THREE.SphereGeometry(0.018, 8, 6), eyeMat); e.position.set(sx, 0.15, 0.112); e.scale.set(1.2, 0.5, 0.4); head.add(e); eyes.push(e); }
  const arm = (sx: number) => {
    const g = pivot(sx * 0.22, 1.54, 0); body.add(g);
    const a = new Kit();
    a.ball(0.05, 0, 0, 0, joint); a.cyl(0.04, 0.035, 0.32, 0, -0.18, 0, skin, 7); a.ball(0.038, 0, -0.36, 0, joint);
    a.cyl(0.035, 0.03, 0.3, 0, -0.53, 0.02, skin, 7); a.ball(0.045, 0, -0.72, 0.03, skin, 0.7, 1.1, 0.5);
    g.add(mesh(a.build(), mat)); return g;
  };
  const armL = arm(-1), armR = arm(1);
  const leg = (sx: number) => {
    const g = pivot(sx * 0.09, 0.92, 0); body.add(g);
    const a = new Kit();
    a.ball(0.055, 0, 0, 0, joint); a.cyl(0.06, 0.045, 0.44, 0, -0.24, 0, skin, 7); a.ball(0.045, 0, -0.47, 0, joint);
    a.cyl(0.045, 0.035, 0.4, 0, -0.68, 0, skin, 7); a.box(0.08, 0.05, 0.2, 0, -0.9, 0.04, skin);
    g.add(mesh(a.build(), mat)); return g;
  };
  const legL = leg(-1), legR = leg(1);
  return { root, body, head, armL, armR, legL, legR, legs: [legL, legR], eyes, mat, eyeMat, height: 1.85 };
}
/** the Drowned: a soaked guest on all fours, long wet hair hanging over its face, a torn nightgown */
export function drownedRig(skin: string): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#7affe8" });
  const root = new THREE.Group(), body = pivot(0, 0.55, 0); root.add(body);
  const gown = "#9aa8a8", hair = "#050608";
  let k = new Kit();
  k.ball(0.3, 0, 0, 0, gown, 0.75, 0.5, 1.5);
  for (let i = 0; i < 7; i++) k.cone(0.06, 0.25, Math.sin(i) * 0.18, -0.2, -0.3 + i * 0.09, shade(gown, -0.2), 4, Math.PI);
  for (let i = 0; i < 5; i++) k.ball(0.045, 0, 0.13, -0.3 + i * 0.13, shade(skin, -0.25), 1, 0.7, 1);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 0.06, 0.48); body.add(head);
  k = new Kit();
  k.ball(0.15, 0, 0, 0.06, skin, 0.95, 0.85, 1.1);
  // the hair: a black curtain down over the face to the floor
  k.ball(0.17, 0, 0.04, 0.02, hair, 1.05, 0.9, 1.15);
  for (let i = 0; i < 11; i++) { const x = -0.13 + i * 0.026; k.cyl(0.022, 0.012, 0.5 + (i % 3) * 0.08, x, -0.24, 0.16 + Math.sin(i) * 0.02, hair, 4, 0.15); }
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.04, 0.04]) { const e = mesh(new THREE.SphereGeometry(0.015, 6, 5), eyeMat); e.position.set(sx, 0.0, 0.2); head.add(e); eyes.push(e); }
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? 0.3 : -0.28;
    const g = pivot(sx * 0.18, 0, sz); body.add(g);
    const a = new Kit();
    a.cyl(0.045, 0.04, 0.55, sx * 0.2, 0.12, 0, i < 2 ? skin : gown, 6, 0, -sx * 0.85);
    a.cyl(0.04, 0.025, 0.7, sx * 0.42, -0.22, 0, skin, 6, 0, sx * 0.2);
    for (let f = 0; f < 4; f++) a.cyl(0.01, 0.005, 0.12, sx * 0.5 + (f - 1.5) * 0.025, -0.56, 0.05, shade(skin, -0.1), 4, 0.6, 0);
    g.add(mesh(a.build(), mat)); legs.push(g);
  }
  return { root, body, head, armL: legs[0], armR: legs[1], legL: legs[2], legR: legs[3], legs, eyes, mat, eyeMat, height: 0.9 };
}

/** Ivy, the night photographer: a long coat, a red scarf, her hair up, the camera on its strap and a small lamp in her
 *  left hand. Parts the renderer moves: hips (bob and crouch), torso (lean), head, arms and legs (the walk cycle). */
export interface Hero { root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; shinL: THREE.Group; shinR: THREE.Group; cam: THREE.Group; lamp: THREE.Object3D; mat: THREE.MeshLambertMaterial }
export function heroRig(): Hero {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const coat = "#9a7448", coatD = "#7a5834", scarf = "#b8282c", skin = "#e8c0a0", hair = "#8a3a1a", boot = "#2a1a12", trouser = "#2a2a34";
  const root = new THREE.Group(), hips = pivot(0, 0.92, 0); root.add(hips);
  const torso = pivot(0, 0.06, 0); hips.add(torso);
  let k = new Kit();
  // the coat from the hips up (its skirt hangs from the hips), the scarf, the camera strap
  k.cyl(0.17, 0.2, 0.62, 0, 0.3, 0, coat, 12);
  k.ball(0.19, 0, 0.6, 0, coat, 1.22, 0.5, 0.82);
  k.cyl(0.21, 0.18, 0.08, 0, 0.0, 0, coatD, 12);
  for (let i = 0; i < 3; i++) k.ball(0.016, 0.03, 0.42 - i * 0.13, 0.175, "#c8a04a");
  k.torus(0.12, 0.045, 0, 0.66, 0, scarf, Math.PI / 2);
  k.box(0.08, 0.32, 0.03, 0.06, 0.48, 0.2, scarf, 0, 0.1);
  k.box(0.025, 0.5, 0.012, -0.08, 0.42, 0.18, "#1a1210", 0, 0, -0.45);
  body2(k);
  torso.add(mesh(k.build(), mat));
  function body2(kk: Kit) { kk.cyl(0.2, 0.26, 0.5, 0, -0.27, 0, coat, 12); kk.box(0.06, 0.5, 0.02, 0, -0.27, 0.22, coatD); }
  const cam = pivot(0, 0.32, 0.22); torso.add(cam);
  k = new Kit();
  k.box(0.16, 0.1, 0.07, 0, 0, 0, "#1a1a1e"); k.box(0.16, 0.025, 0.07, 0, 0.06, 0, "#c8c8c8");
  k.cyl(0.035, 0.04, 0.06, 0.02, -0.005, 0.06, "#2a2a30", 12, Math.PI / 2); k.cyl(0.026, 0.026, 0.012, 0.02, -0.005, 0.093, "#4a6a8a", 12, Math.PI / 2);
  k.box(0.04, 0.03, 0.03, -0.05, 0.075, 0, "#e8e8f0");
  cam.add(mesh(k.build(), mat));
  const head = pivot(0, 0.72, 0); torso.add(head);
  k = new Kit();
  k.cyl(0.05, 0.055, 0.1, 0, 0.0, 0, skin, 8);
  k.ball(0.11, 0, 0.14, 0.01, skin, 0.92, 1.08, 1);
  k.ball(0.118, 0, 0.17, -0.02, hair, 1.0, 0.95, 1.02);
  k.ball(0.07, 0, 0.24, -0.11, hair, 1, 0.9, 1);
  for (const sx of [-0.035, 0.035]) k.ball(0.012, sx, 0.15, 0.1, "#1a1210");
  k.box(0.04, 0.006, 0.01, 0, 0.09, 0.105, "#a85a50");
  head.add(mesh(k.build(), mat));
  const limb = (x: number, y: number, len: number, col: string, r0: number, r1: number) => { const g = pivot(x, y, 0); const a = new Kit(); a.cyl(r0, r1, len, 0, -len / 2, 0, col, 8); g.add(mesh(a.build(), mat)); return g; };
  const armL = limb(-0.24, 0.58, 0.32, coat, 0.055, 0.05), armR = limb(0.24, 0.58, 0.32, coat, 0.055, 0.05);
  torso.add(armL, armR);
  const fore = (arm: THREE.Group, lamp: boolean) => { const g = pivot(0, -0.32, 0); arm.add(g); const a = new Kit(); a.cyl(0.048, 0.04, 0.28, 0, -0.14, 0, coat, 8); a.ball(0.042, 0, -0.31, 0.01, skin); if (lamp) { a.cyl(0.006, 0.006, 0.08, 0, -0.37, 0.02, "#3a3a3a", 4); a.cyl(0.045, 0.05, 0.12, 0, -0.47, 0.02, "#3a2a1a", 8); a.ball(0.035, 0, -0.47, 0.02, "#ffe0a0"); } g.add(mesh(a.build(), mat)); g.rotation.x = -0.25; return g; };
  const lowL = fore(armL, true); fore(armR, false);
  const lamp = new THREE.Object3D(); lamp.position.set(0, -0.47, 0.02); lowL.add(lamp);
  const legL = limb(-0.1, -0.02, 0.44, trouser, 0.07, 0.06), legR = limb(0.1, -0.02, 0.44, trouser, 0.07, 0.06);
  hips.add(legL, legR);
  const shin = (leg: THREE.Group) => { const g = pivot(0, -0.44, 0); leg.add(g); const a = new Kit(); a.cyl(0.058, 0.05, 0.4, 0, -0.2, 0, trouser, 8); a.box(0.1, 0.09, 0.22, 0, -0.42, 0.04, boot); a.cyl(0.06, 0.06, 0.16, 0, -0.32, 0, boot, 8); g.add(mesh(a.build(), mat)); return g; };
  const shinL = shin(legL), shinR = shin(legR);
  return { root, hips, torso, head, armL, armR, legL, legR, shinL, shinR, cam, lamp, mat };
}

// ---------------------------------------------------------------- the things you pick up
export function itemGeo(kind: "key" | "fuse" | "mask" | "musicbox" | "battery" | "heart" | "shard", col: string): THREE.BufferGeometry {
  const k = new Kit();
  switch (kind) {
    // a brass master key with a room fob
    case "key": k.torus(0.045, 0.012, 0, 0.1, 0, col); k.cyl(0.01, 0.01, 0.17, 0, -0.03, 0, col, 6); k.box(0.04, 0.012, 0.012, 0.02, -0.08, 0, col); k.box(0.03, 0.012, 0.012, 0.016, -0.11, 0, col); k.box(0.07, 0.1, 0.02, -0.05, 0.19, 0, "#7a1a1a"); break;
    case "fuse": k.cyl(0.035, 0.035, 0.16, 0, 0, 0, "#e8f0ff", 10); for (const y of [-0.09, 0.09]) k.cyl(0.04, 0.04, 0.03, 0, y, 0, "#b8a070", 10); break;
    // a lost luggage tag on its string
    case "mask": k.box(0.12, 0.2, 0.012, 0, 0, 0, "#c8a070"); k.box(0.1, 0.06, 0.014, 0, -0.04, 0, col); k.torus(0.015, 0.004, 0, 0.085, 0.008, "#e8e0d0"); k.cyl(0.003, 0.003, 0.14, 0, 0.16, 0, "#e8e0d0", 4); break;
    // the gramophone
    case "musicbox": k.box(0.2, 0.1, 0.18, 0, 0, 0, "#5a2a1a"); k.cyl(0.08, 0.08, 0.01, 0, 0.055, 0, "#101010", 16); k.cyl(0.006, 0.006, 0.12, 0.06, 0.1, -0.05, "#c8a860", 6); k.cone(0.1, 0.18, 0.06, 0.22, -0.02, "#c8a04a", 12, -0.9); break;
    // a flash bulb
    case "battery": k.ball(0.05, 0, 0.04, 0, "#e8f4ff", 1, 1.2, 1); k.cyl(0.025, 0.03, 0.05, 0, -0.03, 0, "#c8c8c8", 10); k.cyl(0.012, 0.012, 0.02, 0, -0.065, 0, col, 6); break;
    // a heart locket
    case "heart": k.ball(0.05, -0.022, 0.01, 0, col); k.ball(0.05, 0.022, 0.01, 0, col); k.cone(0.065, 0.07, 0, -0.04, 0, col, 8, Math.PI); k.torus(0.02, 0.005, 0, 0.08, 0, "#d8b05a"); k.cyl(0.003, 0.003, 0.12, 0, 0.16, 0, "#d8b05a", 4); break;
    // a silver coin
    case "shard": k.cyl(0.06, 0.06, 0.012, 0, 0, 0, col, 16, Math.PI / 2); k.cyl(0.045, 0.045, 0.014, 0, 0, 0, shade(col, 0.15), 16, Math.PI / 2); break;
  }
  return k.build();
}
