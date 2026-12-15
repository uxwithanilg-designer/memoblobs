// Gloamwick Manor — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex so
// a whole floor's furniture is one mesh: beds with posts and pillows, wardrobes with carved doors, cabinets, chests,
// bookshelves full of books, tables, desks, chairs, the piano, the grandfather clock, fireplaces, sofas, barrels,
// crates, plants, marble busts, doll shelves, pews, the organ, coffins, stoves, bathtubs, easels, candelabras and the
// mask altar. Then the creatures, each in parts the renderer moves: the Gloam (tall and thin in a torn cloak, long
// arms, a pale cracked mask with eyes that glow), the porcelain dolls (lace dress, cracked face, glass eyes) and the
// Crawler (a pale thing on long limbs with no eyes and too many teeth). And the things you pick up: keys, fuses, masks,
// the music box, batteries, heart lanterns and moon shards.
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
      B(1.0, 0.95, 0.65, 0, 0.47, 0, P.stone);
      B(1.1, 0.07, 0.75, 0, 0.98, 0, shade(P.stone, 0.12));
      B(1.04, 0.6, 0.02, 0, 0.6, 0.34, "#5a1a2a");
      break;
    }
  }
}

// ---------------------------------------------------------------- the creatures
export interface Rig { root: THREE.Group; body: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; legs: THREE.Group[]; eyes: THREE.Mesh[]; mat: THREE.MeshLambertMaterial; eyeMat: THREE.MeshBasicMaterial; height: number }
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.castShadow = false; return x; };
const pivot = (x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };

/** the Gloam: 2.3 m, a torn black cloak, long arms, a pale mask */
export function gloamRig(eye: string, mask: string, elder: boolean): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const s = elder ? 1.12 : 1;
  const cloak = "#0c0a0e", dark = "#060508";
  let k = new Kit();
  // the cloak: a long cone to the floor with a ragged hem
  k.cyl(0.2, 0.5, 1.5, 0, 0.85, 0, cloak, 9);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.cone(0.12, 0.35, Math.sin(a) * 0.45, 0.1, Math.cos(a) * 0.45, dark, 4, Math.PI); }
  k.cyl(0.26, 0.2, 0.55, 0, 1.75, 0, cloak, 9);
  k.ball(0.3, 0, 1.98, 0, cloak, 1.25, 0.6, 0.9);
  if (elder) for (const sx of [-1, 1]) k.cone(0.06, 0.4, sx * 0.3, 2.15, -0.05, "#2a2028", 5, 0, -sx * 0.4);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 2.12, 0.02); body.add(head);
  k = new Kit();
  k.cyl(0.08, 0.1, 0.18, 0, -0.06, 0, dark, 8);
  k.ball(0.17, 0, 0.13, 0, dark, 1, 1.15, 1);
  // the hood
  k.cone(0.24, 0.55, 0, 0.2, -0.04, cloak, 9, -0.25);
  // the mask: long and pale, cracked
  // (a little greyed, so the lantern full on it doesn't burn it white)
  const mk = shade(mask, -0.32);
  k.ball(0.13, 0, 0.12, 0.1, mk, 0.95, 1.35, 0.55);
  for (const sx of [-0.045, 0.045]) k.ball(0.034, sx, 0.15, 0.155, "#050304", 1.2, 0.8, 0.4);
  k.box(0.005, 0.12, 0.01, 0.03, 0.17, 0.17, shade(mask, -0.75), 0, 0, 0.4);
  k.box(0.07, 0.008, 0.01, 0, 0.0, 0.165, "#100808");
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.045, 0.045]) { const e = mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeMat); e.position.set(sx, 0.15, 0.172); e.scale.set(1.3, 0.7, 0.5); head.add(e); eyes.push(e); }
  const arm = (sx: number) => {
    const g = pivot(sx * 0.27, 1.95, 0); body.add(g);
    const a = new Kit();
    a.cyl(0.07, 0.05, 0.75, 0, -0.38, 0, cloak, 7);
    a.cyl(0.04, 0.035, 0.6, 0, -1.02, 0.04, "#c8c0b8", 6);
    for (let f = 0; f < 4; f++) a.cyl(0.012, 0.006, 0.2, (f - 1.5) * 0.022, -1.4, 0.05, "#d0c8c0", 4, 0.1 * (f - 1.5), 0);
    g.add(mesh(a.build(), mat));
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  const legL = pivot(-0.12, 0.4, 0), legR = pivot(0.12, 0.4, 0);
  root.scale.setScalar(s);
  return { root, body, head, armL, armR, legL, legR, legs: [], eyes, mat, eyeMat, height: 2.3 * s };
}
/** a porcelain doll, about 1.1 m */
export function dollRig(dress: string, eye: string, v: number): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const porcelain = "#efe6dc", hair = ["#2a1a10", "#c8a050", "#5a2a14", "#101010"][v % 4];
  let k = new Kit();
  k.cone(0.3, 0.6, 0, 0.42, 0, dress, 12);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.ball(0.06, Math.sin(a) * 0.29, 0.13, Math.cos(a) * 0.29, "#efe8e0", 1, 0.6, 1); }
  k.cyl(0.11, 0.14, 0.3, 0, 0.82, 0, dress, 10);
  k.box(0.18, 0.05, 0.05, 0, 0.94, 0.1, "#efe8e0");
  for (const sx of [-0.07, 0.07]) { k.cyl(0.03, 0.03, 0.18, sx, 0.06, 0, porcelain, 6); k.box(0.06, 0.04, 0.1, sx, -0.0, 0.02, "#1a1010"); }
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 1.0, 0); body.add(head);
  k = new Kit();
  k.ball(0.16, 0, 0.12, 0, porcelain, 1, 1.05, 1);
  k.ball(0.17, 0, 0.17, -0.03, hair, 1.05, 0.9, 1.05);
  for (const sx of [-1, 1]) k.cyl(0.05, 0.03, 0.3, sx * 0.15, 0.0, -0.02, hair, 6, 0, sx * 0.15);
  k.box(0.004, 0.13, 0.005, 0.06, 0.12, 0.155, "#5a4a44", 0, 0, -0.5);
  k.box(0.05, 0.008, 0.005, 0, 0.04, 0.155, "#7a1a1a");
  for (const sx of [-0.06, 0.06]) k.ball(0.03, sx, 0.1, 0.13, "#d89090", 1, 0.6, 0.3);
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.055, 0.055]) { const e = mesh(new THREE.SphereGeometry(0.03, 8, 6), eyeMat); e.position.set(sx, 0.15, 0.135); e.scale.set(1, 1.1, 0.5); head.add(e); eyes.push(e); }
  const arm = (sx: number) => { const g = pivot(sx * 0.13, 0.93, 0); body.add(g); const a = new Kit(); a.cyl(0.035, 0.03, 0.32, 0, -0.16, 0, dress, 6); a.ball(0.035, 0, -0.34, 0, porcelain); g.add(mesh(a.build(), mat)); return g; };
  const armL = arm(-1), armR = arm(1);
  return { root, body, head, armL, armR, legL: pivot(0, 0, 0), legR: pivot(0, 0, 0), legs: [], eyes, mat, eyeMat, height: 1.15 };
}
/** the Crawler: low, pale, long limbs, no eyes */
export function crawlerRig(skin: string): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#ff3a2a" });
  const root = new THREE.Group(), body = pivot(0, 0.55, 0); root.add(body);
  let k = new Kit();
  k.ball(0.3, 0, 0, 0, skin, 0.8, 0.55, 1.6);
  for (let i = 0; i < 6; i++) k.ball(0.05, 0, 0.15, -0.35 + i * 0.13, shade(skin, -0.25), 1, 0.7, 1);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 0.08, 0.5); body.add(head);
  k = new Kit();
  k.ball(0.17, 0, 0, 0.08, skin, 0.95, 0.8, 1.2);
  k.ball(0.12, 0, -0.06, 0.2, "#2a0808", 1, 0.55, 0.5);
  for (let i = 0; i < 9; i++) k.cone(0.012, 0.06, -0.09 + i * 0.0225, -0.02, 0.24, "#f0ece0", 4, Math.PI);
  for (let i = 0; i < 8; i++) k.cone(0.012, 0.05, -0.08 + i * 0.023, -0.11, 0.23, "#f0ece0", 4);
  head.add(mesh(k.build(), mat));
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? 0.32 : -0.3;
    const g = pivot(sx * 0.2, 0, sz); body.add(g);
    const a = new Kit();
    // upper limb up and out, the lower limb down to the floor
    a.cyl(0.04, 0.035, 0.6, sx * 0.25, 0.18, 0, skin, 6, 0, -sx * 1.0);
    a.cyl(0.035, 0.02, 0.8, sx * 0.52, -0.2, 0, skin, 6, 0, sx * 0.25);
    for (let f = 0; f < 3; f++) a.cyl(0.01, 0.005, 0.12, sx * 0.62 + (f - 1) * 0.03, -0.58, 0.05, "#e0d8d0", 4, 0.6, 0);
    g.add(mesh(a.build(), mat)); legs.push(g);
  }
  return { root, body, head, armL: legs[0], armR: legs[1], legL: legs[2], legR: legs[3], legs, eyes: [], mat, eyeMat, height: 0.9 };
}

// ---------------------------------------------------------------- the things you pick up
export function itemGeo(kind: "key" | "fuse" | "mask" | "musicbox" | "battery" | "heart" | "shard", col: string): THREE.BufferGeometry {
  const k = new Kit();
  switch (kind) {
    case "key": k.torus(0.05, 0.012, 0, 0.1, 0, col); k.cyl(0.01, 0.01, 0.17, 0, -0.03, 0, col, 6); k.box(0.04, 0.012, 0.012, 0.02, -0.08, 0, col); k.box(0.03, 0.012, 0.012, 0.016, -0.11, 0, col); break;
    case "fuse": k.cyl(0.035, 0.035, 0.16, 0, 0, 0, "#e8f0ff", 10); for (const y of [-0.09, 0.09]) k.cyl(0.04, 0.04, 0.03, 0, y, 0, "#b8a070", 10); break;
    case "mask": k.ball(0.11, 0, 0, 0, col, 1, 1.2, 0.45); k.box(0.2, 0.012, 0.01, 0, 0.12, -0.02, "#b8964a"); break;
    case "musicbox": k.box(0.2, 0.12, 0.14, 0, 0, 0, "#5a2a1a"); k.box(0.22, 0.03, 0.16, 0, 0.075, 0, "#7a3a24"); k.cyl(0.008, 0.008, 0.08, 0.13, 0, 0, "#c8a860", 6, 0, Math.PI / 2); k.box(0.012, 0.05, 0.012, 0.17, 0.02, 0, "#c8a860"); k.ball(0.025, 0, 0.11, 0, "#f0e0c0"); break;
    case "battery": k.cyl(0.04, 0.04, 0.14, 0, 0, 0, "#2a3a4a", 10); k.cyl(0.042, 0.042, 0.03, 0, 0.03, 0, col, 10); k.cyl(0.015, 0.015, 0.02, 0, 0.08, 0, "#c8c8c8", 6); break;
    case "heart": k.cyl(0.07, 0.08, 0.02, 0, -0.1, 0, "#3a2a1a", 8); k.cyl(0.07, 0.07, 0.02, 0, 0.1, 0, "#3a2a1a", 8); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.cyl(0.006, 0.006, 0.2, Math.cos(a) * 0.065, 0, Math.sin(a) * 0.065, "#3a2a1a", 4); } k.ball(0.05, -0.02, 0.01, 0, col); k.ball(0.05, 0.02, 0.01, 0, col); k.cone(0.06, 0.07, 0, -0.04, 0, col, 8, Math.PI); k.torus(0.03, 0.006, 0, 0.14, 0, "#3a2a1a"); break;
    case "shard": k.geo(new THREE.OctahedronGeometry(0.08, 0), col, 0, 0, 0, 0, 0, 0, 0.7, 1.4, 0.7); break;
  }
  return k.build();
}
