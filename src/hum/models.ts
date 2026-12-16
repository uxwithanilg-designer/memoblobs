// Afterhum — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex so
// a whole floor's furniture is one mesh: beds with posts and pillows, wardrobes with carved doors, cabinets, chests,
// bookshelves full of books, tables, desks, chairs, the piano, the grandfather clock, fireplaces, sofas, barrels,
// crates, plants, marble busts, doll shelves, pews, the organ, coffins, stoves, bathtubs, easels, candelabras and the
// mask altar. Then the creatures, each in parts the renderer moves: the Faceless (tall and thin in an office shirt,
// arms to its knees, a smooth head with two pinpoint eyes), the Statics (hunched shapes with an old TV for a head) and
// the Skitter (a pale thing on long limbs with no eyes and too many teeth). And the things you pick up: keycards,
// fuses, tapes, the radio, batteries, first-aid kits and memory photos.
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
  const metal = "#8a8e90", steel = "#5a5e62", beige = "#c8c0a8", black = "#1a1a1c";
  switch (kind) {
    case "bed": {
      // a motel bed: a low base, a quilted cover, two flat pillows, a padded headboard on the wall (head at -x)
      const w = 1.3;
      B(1.95, 0.32, w, 0, 0.2, 0, "#3a2a20");
      B(1.9, 0.18, w - 0.04, 0.0, 0.44, 0, "#e8e0d0");
      B(1.35, 0.1, w + 0.02, 0.3, 0.55, 0, P.cloth);
      for (const sz of [-0.3, 0.3]) S(0.18, -0.7, 0.6, sz, "#f0ece0", 1.1, 0.35, 0.95);
      B(0.1, 1.1, w + 0.1, -0.99, 0.6, 0, shade(P.wood, -0.1));
      for (let i = 0; i < 4; i++) B(0.03, 0.8, 0.02, -0.93, 0.75, -0.45 + i * 0.3, shade(P.wood, -0.3));
      break;
    }
    case "cot": {
      // a clinic gurney / pool lounger: a steel frame on legs with a thin pale mattress
      const w = 0.78;
      B(1.95, 0.06, w, 0, 0.55, 0, steel);
      B(1.85, 0.1, w - 0.06, 0, 0.63, 0, r.chance(0.5) ? "#c8d4d0" : "#e0e4e0");
      B(0.6, 0.08, w - 0.08, -0.6, 0.73, 0, "#eef0ec");
      for (const sx of [-0.9, 0.9]) for (const sz of [-1, 1]) { B(0.04, 0.52, 0.04, sx, 0.27, sz * (w / 2 - 0.03), metal); C(0.05, 0.05, 0.04, sx, 0.03, sz * (w / 2 - 0.03), black, 8, Math.PI / 2); }
      B(1.9, 0.03, 0.03, 0, 0.25, w / 2 - 0.03, metal); B(1.9, 0.03, 0.03, 0, 0.25, -w / 2 + 0.03, metal);
      break;
    }
    case "wardrobe": {
      // a steel locker: two narrow doors with vent slots, a handle each (you can hide inside)
      const col = mix(r.pick(["#5a6a7a", "#6a7a6a", "#7a6a5a", "#5a5a6a"]), P.trim, 0.12);
      B(0.95, 2.05, 0.55, 0, 1.03, -0.2, col);
      B(0.97, 0.05, 0.57, 0, 2.07, -0.2, shade(col, -0.25));
      B(0.95, 0.1, 0.5, 0, 0.05, -0.2, shade(col, -0.45));
      for (const sx of [-0.235, 0.235]) {
        B(0.44, 1.86, 0.02, sx, 1.05, 0.08, shade(col, 0.08));
        for (let i = 0; i < 5; i++) B(0.26, 0.025, 0.01, sx, 1.75 - i * 0.05, 0.095, "#101214");
        for (let i = 0; i < 5; i++) B(0.26, 0.025, 0.01, sx, 0.4 - i * 0.05, 0.095, "#101214");
        B(0.03, 0.14, 0.03, sx + (sx < 0 ? 0.16 : -0.16), 1.05, 0.1, metal);
        B(0.08, 0.06, 0.012, sx, 1.95, 0.095, "#e8e0c8");
      }
      break;
    }
    case "cabinet": {
      // a filing cabinet: three drawers, label slots, a handle each
      const col = r.pick(["#7a7e78", "#8a8678", "#6a6e72", beige]);
      B(0.55, 1.05, 0.62, 0, 0.53, -0.18, col);
      for (let i = 0; i < 3; i++) { B(0.5, 0.3, 0.02, 0, 0.2 + i * 0.33, 0.135, shade(col, 0.08)); B(0.16, 0.035, 0.03, 0, 0.27 + i * 0.33, 0.15, metal); B(0.1, 0.05, 0.01, 0, 0.32 + i * 0.33, 0.148, "#e8e4d4"); }
      if (r.chance(0.5)) { B(0.3, 0.06, 0.24, 0.05, 1.09, -0.18, "#e8e0c8"); B(0.28, 0.04, 0.22, 0.03, 1.14, -0.2, "#d8d0b8"); }
      else if (r.chance(0.5)) C(0.06, 0.05, 0.12, -0.12, 1.12, -0.2, "#f0ece0", 8);
      break;
    }
    case "chest": {
      // a cardboard box, flaps half open, tape across
      const col = mix("#a8804a", "#8a6a3a", r.next());
      B(0.7, 0.5, 0.55, 0, 0.25, -0.15, col);
      B(0.7, 0.02, 0.08, 0, 0.51, -0.15, "#c8b080");
      B(0.32, 0.02, 0.5, -0.36, 0.56, -0.15, shade(col, 0.08), -0.5);
      B(0.32, 0.02, 0.5, 0.36, 0.56, -0.15, shade(col, 0.05), 0.4);
      B(0.18, 0.1, 0.01, 0.12, 0.3, 0.13, "#f0ece0");
      break;
    }
    case "crate": {
      // a stack of boxes
      const col = mix("#a8804a", "#8a6a3a", r.next());
      B(0.75, 0.55, 0.6, 0, 0.28, -0.15, col);
      B(0.75, 0.03, 0.1, 0, 0.56, -0.15, "#c8b080");
      if (r.chance(0.75)) { B(0.55, 0.42, 0.46, r.range(-0.08, 0.08), 0.77, -0.17, shade(col, 0.1), 0); B(0.55, 0.03, 0.08, 0, 0.99, -0.17, "#c8b080"); }
      if (r.chance(0.4)) B(0.4, 0.3, 0.34, r.range(-0.1, 0.1), 1.13, -0.18, shade(col, -0.05));
      B(0.2, 0.12, 0.01, -0.15, 0.32, 0.155, "#f0ece0");
      break;
    }
    case "bookshelf": {
      // steel shelving: four shelves of boxes, binders and paper
      B(0.04, 2.2, 0.04, -0.46, 1.1, -0.05, steel); B(0.04, 2.2, 0.04, 0.46, 1.1, -0.05, steel); B(0.04, 2.2, 0.04, -0.46, 1.1, -0.45, steel); B(0.04, 2.2, 0.04, 0.46, 1.1, -0.45, steel);
      for (let sh = 0; sh < 5; sh++) {
        const y = 0.1 + sh * 0.5;
        B(0.94, 0.03, 0.42, 0, y, -0.25, metal);
        if (sh === 4) break;
        let x = -0.43;
        while (x < 0.38) {
          if (r.chance(0.5)) { const bw = r.range(0.25, 0.4), bh = r.range(0.22, 0.38); B(bw, bh, 0.36, x + bw / 2, y + 0.02 + bh / 2, -0.25, mix("#a8804a", "#8a6a3a", r.next())); x += bw + 0.02; }
          else { const n = r.int(3, 7); for (let i = 0; i < n && x < 0.4; i++) { B(0.06, 0.3, 0.3, x + 0.03, y + 0.17, -0.26, r.pick(["#2a3a6a", "#6a1a1a", "#1a4a2a", "#3a3a3a", "#c8b030", "#e8e4d8"])); x += 0.065; } x += 0.03; }
        }
      }
      break;
    }
    case "table": {
      // a grey folding table
      const w = 1.2 * L, d = 0.7;
      B(w, 0.04, d, 0, 0.74, 0, "#c8c4b8");
      B(w, 0.04, 0.02, 0, 0.71, d / 2, "#8a8680");
      for (const sx of [-1, 1]) { B(0.03, 0.72, 0.03, sx * (w / 2 - 0.1), 0.36, -d / 2 + 0.08, steel); B(0.03, 0.72, 0.03, sx * (w / 2 - 0.1), 0.36, d / 2 - 0.08, steel); B(0.03, 0.03, d - 0.16, sx * (w / 2 - 0.1), 0.1, 0, steel); }
      if (r.chance(0.5)) B(0.3, 0.01, 0.22, r.range(-0.2, 0.2), 0.765, r.range(-0.15, 0.15), "#f0ece0");
      if (r.chance(0.5)) C(0.04, 0.035, 0.1, r.range(-0.3, 0.3), 0.81, r.range(-0.15, 0.15), r.pick(["#c82a2a", "#e8e4d8", "#2a6ac8"]), 8);
      break;
    }
    case "desk": {
      // an office desk: drawers one side, a beige monitor and a keyboard, papers
      B(1.6, 0.05, 0.75, 0, 0.75, -0.12, "#a8a090");
      B(0.45, 0.72, 0.7, 0.55, 0.36, -0.12, "#8a8478");
      for (let i = 0; i < 3; i++) { B(0.4, 0.2, 0.02, 0.55, 0.14 + i * 0.23, 0.235, "#9a9488"); B(0.12, 0.02, 0.02, 0.55, 0.2 + i * 0.23, 0.25, metal); }
      B(0.04, 0.72, 0.68, -0.76, 0.36, -0.12, "#8a8478");
      B(1.1, 0.5, 0.03, -0.1, 0.45, -0.47, "#7a7468");
      B(0.42, 0.34, 0.36, -0.1, 0.96, -0.26, beige); B(0.34, 0.26, 0.01, -0.1, 0.98, -0.075, "#141a18");
      B(0.2, 0.05, 0.2, -0.1, 0.79, -0.26, beige);
      B(0.44, 0.02, 0.15, -0.1, 0.785, 0.05, "#d0c8b4");
      if (r.chance(0.7)) B(0.24, 0.02, 0.3, 0.45, 0.785, -0.05, "#f0ece0");
      break;
    }
    case "chair": {
      // an office chair: a five-star base, a padded seat and back
      const col = r.pick(["#2a2a30", "#3a2a2a", "#2a3a4a", "#4a4a4a"]);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; B(0.3, 0.03, 0.04, Math.cos(a) * 0.15, 0.05, 0.05 + Math.sin(a) * 0.15, black); C(0.025, 0.025, 0.03, Math.cos(a) * 0.29, 0.02, 0.05 + Math.sin(a) * 0.29, black, 6); }
      C(0.03, 0.03, 0.35, 0, 0.25, 0.05, steel, 8);
      B(0.48, 0.08, 0.46, 0, 0.46, 0.05, col);
      B(0.44, 0.5, 0.06, 0, 0.8, -0.18, col, -0.12);
      break;
    }
    case "piano": {
      // a photocopier: a big beige box with a lid, a control panel and paper trays
      B(1.0, 0.9, 0.62, -0.3, 0.45, -0.15, beige);
      B(1.0, 0.06, 0.62, -0.3, 0.93, -0.15, shade(beige, -0.12));
      B(0.3, 0.04, 0.2, 0.0, 0.92, 0.12, "#3a3a3a");
      for (let i = 0; i < 4; i++) B(0.05, 0.02, 0.05, -0.05 + i * 0.06, 0.95, 0.12, i === 0 ? "#3aff6a" : "#e8e4d8");
      for (let i = 0; i < 2; i++) B(0.9, 0.18, 0.02, -0.3, 0.2 + i * 0.22, 0.165, shade(beige, -0.06));
      B(0.4, 0.05, 0.3, 0.42, 0.7, -0.15, "#e8e4d8");
      B(0.5, 0.6, 0.5, 0.55, 0.3, -0.15, "#8a8478");
      break;
    }
    case "clock": {
      // a water cooler: a blue bottle upside down on a white stand
      B(0.34, 1.0, 0.34, 0, 0.5, -0.2, "#e8e4dc");
      B(0.3, 0.04, 0.1, 0, 0.72, -0.02, "#c8c4bc");
      for (const sx of [-0.06, 0.06]) B(0.04, 0.05, 0.04, sx, 0.8, -0.02, sx < 0 ? "#3a6ac8" : "#c83a3a");
      C(0.14, 0.14, 0.4, 0, 1.25, -0.2, "#8ac8ff", 12); C(0.06, 0.14, 0.06, 0, 1.03, -0.2, "#7ab8f0", 12);
      C(0.04, 0.04, 0.12, 0.25, 0.5, -0.2, "#e8e4dc", 8);
      break;
    }
    case "fireplace": {
      // a vending machine: a lit glass front full of cans and snacks (its light is a lamp)
      const col = r.pick(["#a81a1a", "#1a3a8a", "#1a1a1a", "#2a6a3a"]);
      B(1.0, 1.85, 0.8, -0.1, 0.93, -0.1, col);
      B(0.68, 1.4, 0.02, -0.22, 1.05, 0.305, "#c8e8ff");
      for (let row = 0; row < 5; row++) for (let i = 0; i < 5; i++) B(0.1, 0.16, 0.08, -0.48 + i * 0.13, 0.5 + row * 0.27, 0.22, r.pick(["#e83a3a", "#3a8ae8", "#e8c83a", "#3ae86a", "#e8e4d8", "#ff8a3a"]));
      B(0.22, 0.5, 0.03, 0.24, 1.2, 0.31, "#2a2a2c");
      B(0.12, 0.06, 0.03, 0.24, 1.0, 0.32, "#3aff8a");
      B(0.6, 0.14, 0.04, -0.22, 0.2, 0.31, "#0a0a0a");
      B(0.8, 0.2, 0.04, 0.6, 0.85, 0.12, "#2a2a2a");
      break;
    }
    case "sofa": {
      // a waiting-room sofa, vinyl
      const w = 0.95 * L, col = r.pick(["#5a3a2a", "#2a3a4a", "#4a4a3a", "#6a2a2a"]);
      B(w, 0.38, 0.8, 0, 0.24, -0.05, col);
      B(w, 0.6, 0.18, 0, 0.62, -0.38, shade(col, -0.08));
      for (const sx of [-1, 1]) B(0.14, 0.58, 0.8, sx * (w / 2 - 0.07), 0.36, -0.05, shade(col, -0.12));
      for (let i = 0; i < L; i++) B(w / L - 0.08, 0.1, 0.62, -w / 2 + (i + 0.5) * (w / L), 0.47, 0.03, shade(col, 0.08));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.04, 0.06, 0.04, sx * (w / 2 - 0.08), 0.03, -0.05 + sz * 0.33, metal);
      break;
    }
    case "barrel": {
      // a trash can or an oil drum
      if (r.chance(0.5)) { C(0.24, 0.2, 0.62, 0, 0.31, -0.1, r.pick(["#4a5a4a", "#3a3a3e", "#5a4a3a"]), 12); C(0.26, 0.26, 0.04, 0, 0.63, -0.1, "#2a2a2c", 12); }
      else { const col = r.pick(["#2a4a8a", "#8a2a1a", "#3a5a2a", "#6a6a6a"]); C(0.29, 0.29, 0.88, 0, 0.44, -0.12, col, 14); for (const y of [0.18, 0.44, 0.7]) C(0.3, 0.3, 0.03, 0, y, -0.12, shade(col, -0.25), 14); }
      break;
    }
    case "plant": {
      // a dusty plastic office plant in a pot
      C(0.18, 0.14, 0.32, 0, 0.16, -0.1, r.pick(["#c8c0b0", "#3a3a3a", "#8a4a2a"]), 10);
      for (let i = 0; i < 9; i++) { const a = r.range(0, Math.PI * 2), h = r.range(0.4, 0.9); const [X, Y, Z] = at(Math.cos(a) * 0.08, 0.3 + h / 2, -0.1 + Math.sin(a) * 0.08); k.box(0.12, h, 0.02, X, Y, Z, mix("#3a6a3a", "#5a7a3a", r.next()), ry + a, r.range(-0.3, 0.3), r.range(-0.3, 0.3)); }
      break;
    }
    case "bust": {
      // a yellow wet-floor sign
      B(0.32, 0.6, 0.02, 0, 0.3, -0.05, "#f0c81a", 0.22); B(0.32, 0.6, 0.02, 0, 0.3, -0.33, "#e0b810", -0.22);
      B(0.18, 0.16, 0.01, 0, 0.32, 0.02, "#1a1a1a", 0.22);
      break;
    }
    case "dollshelf": {
      // a stack of old CRT televisions on a cart, screens grey with static
      B(0.9, 0.05, 0.6, 0, 0.3, -0.2, steel); for (const sx of [-0.4, 0.4]) for (const sz of [-0.45, 0.05]) B(0.03, 0.3, 0.03, sx, 0.15, sz, steel);
      const tv = (x: number, y: number, w: number, col: string) => { B(w, w * 0.8, w * 0.8, x, y + w * 0.4, -0.22, col); B(w * 0.78, w * 0.6, 0.01, x, y + w * 0.42, -0.22 + w * 0.4 + 0.005, "#6a7068"); };
      tv(-0.2, 0.33, 0.44, "#2a2a2a"); tv(0.24, 0.33, 0.38, beige); tv(0.0, 0.69, 0.48, "#3a3a3a"); if (r.chance(0.6)) tv(0.05, 1.08, 0.36, beige);
      break;
    }
    case "pew": {
      // a row of plastic waiting-room chairs on a steel beam
      const w = L * 0.95, col = r.pick(["#c84a2a", "#2a6ac8", "#e8c83a", "#4a8a4a"]);
      B(w, 0.05, 0.06, 0, 0.36, 0, steel);
      for (const sx of [-1, 1]) { B(0.05, 0.36, 0.05, sx * (w / 2 - 0.15), 0.18, 0, steel); B(0.05, 0.03, 0.5, sx * (w / 2 - 0.15), 0.02, 0, steel); }
      const n = Math.round(w / 0.55);
      for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * (w / n); B(0.46, 0.05, 0.44, x, 0.44, 0.02, col); B(0.46, 0.42, 0.05, x, 0.7, -0.2, col, -0.1); }
      break;
    }
    case "organ": {
      // a big electrical cabinet / boiler
      B(1.8, 1.9, 0.5, 0, 0.95, -0.25, "#6a6e6a");
      for (const sx of [-0.45, 0.45]) { B(0.8, 1.7, 0.02, sx, 0.95, 0.005, "#7a7e7a"); B(0.2, 0.1, 0.02, sx, 1.6, 0.02, "#f0c81a"); }
      break;
    }
    case "coffin": {
      // a big open shipping crate lying on its side (room enough to hide in)
      const col = "#8a6a3a";
      B(1.9, 0.08, 0.95, 0, 0.04, -0.02, shade(col, -0.2));
      B(1.9, 0.08, 0.95, 0, 0.92, -0.02, col);
      B(1.9, 0.92, 0.08, 0, 0.46, -0.46, shade(col, -0.1));
      for (const sx of [-0.92, 0.92]) B(0.08, 0.92, 0.95, sx, 0.46, -0.02, col);
      for (const sx of [-0.6, 0, 0.6]) B(0.12, 0.96, 0.04, sx, 0.48, 0.44, shade(col, 0.1));
      B(1.9, 0.12, 0.04, 0, 0.75, 0.44, shade(col, 0.05));
      break;
    }
    case "stove": {
      // a kitchenette counter with a sink and a microwave
      B(0.95, 0.88, 0.6, 0, 0.44, -0.2, "#e8e4dc");
      B(1.0, 0.04, 0.65, 0, 0.9, -0.2, "#8a8a80");
      B(0.42, 0.04, 0.34, -0.15, 0.9, -0.22, "#5a5e62");
      C(0.015, 0.015, 0.22, -0.15, 1.02, -0.42, metal, 6);
      B(0.4, 0.26, 0.32, 0.25, 1.05, -0.28, "#e8e4dc"); B(0.26, 0.18, 0.01, 0.2, 1.05, -0.115, "#1a1e1c");
      for (const sx of [-0.23, 0.23]) B(0.4, 0.7, 0.02, sx, 0.42, 0.105, "#d8d4cc");
      break;
    }
    case "tub": {
      // a tiled pool step / bath: white tiles round a pale blue water
      B(1.9, 0.5, 0.9, 0, 0.25, -0.05, "#e8f0f0");
      B(1.7, 0.02, 0.72, 0, 0.42, -0.05, "#5ab8d8");
      for (const sx of [-0.7, 0.7]) C(0.02, 0.02, 0.6, sx, 0.75, -0.42, metal, 6);
      break;
    }
    case "easel": {
      // a whiteboard on wheels, with marker scribbles
      B(1.1, 0.75, 0.03, 0, 1.25, -0.1, "#f4f4f0");
      B(1.14, 0.79, 0.02, 0, 1.25, -0.12, metal);
      for (let i = 0; i < 4; i++) B(r.range(0.2, 0.6), 0.015, 0.005, r.range(-0.25, 0.25), 1.05 + i * 0.12, -0.08, r.pick(["#2a2a2a", "#c82a2a", "#2a4ac8"]));
      for (const sx of [-0.45, 0.45]) { B(0.03, 0.9, 0.03, sx, 0.45, -0.1, metal); B(0.03, 0.03, 0.5, sx, 0.03, -0.1, metal); }
      break;
    }
    case "candelabra": {
      // a floor lamp: a round base, a tall pole and a pleated shade (switch it on in Lights On)
      C(0.18, 0.2, 0.04, 0, 0.02, 0, "#3a3a3a", 12);
      C(0.018, 0.018, 1.4, 0, 0.72, 0, "#8a8478", 8);
      C(0.14, 0.24, 0.3, 0, 1.52, 0, "#e8dcb8", 12);
      break;
    }
    case "altar": {
      // an old TV and a tape player on a rolling cart: play the tapes here
      B(0.9, 0.04, 0.6, 0, 0.72, 0, steel); B(0.9, 0.04, 0.6, 0, 0.3, 0, steel);
      for (const sx of [-0.42, 0.42]) for (const sz of [-0.27, 0.27]) B(0.03, 0.72, 0.03, sx, 0.36, sz, steel);
      B(0.5, 0.1, 0.36, 0, 0.37, 0, "#1a1a1a"); B(0.18, 0.02, 0.01, -0.05, 0.37, 0.18, "#3a3a3a");
      B(0.62, 0.5, 0.5, 0, 1.0, -0.02, "#2a2a2a"); B(0.5, 0.38, 0.01, 0, 1.02, 0.235, "#3a4a44");
      break;
    }
    case "car": {
      // a parked sedan, dusty
      const col = r.pick(["#6a2a24", "#2a3a5a", "#a8a8a0", "#2a2a2a", "#4a5a3a", "#c8b08a"]);
      B(1.95, 0.5, 0.95, 0, 0.42, -0.05, col);
      B(1.1, 0.42, 0.88, -0.1, 0.86, -0.05, shade(col, 0.05));
      B(1.0, 0.34, 0.9, -0.1, 0.86, -0.05, "#1a2028");
      B(1.98, 0.12, 0.98, 0, 0.24, -0.05, shade(col, -0.35));
      for (const sx of [-0.62, 0.62]) for (const sz of [-0.5, 0.4]) C(0.2, 0.2, 0.12, sx, 0.2, sz, "#141414", 12, Math.PI / 2);
      for (const sz of [-0.38, 0.28]) { B(0.03, 0.08, 0.16, 0.98, 0.5, sz, "#f0ecd8"); B(0.03, 0.08, 0.16, -0.98, 0.5, sz, "#a81a1a"); }
      break;
    }
    case "rack": {
      // a server rack: black, rows of blinking lights
      B(0.62, 2.0, 0.9, 0, 1.0, -0.05, "#16181c");
      for (let i = 0; i < 12; i++) { B(0.54, 0.1, 0.02, 0, 0.25 + i * 0.14, 0.405, "#22262c"); for (let j = 0; j < 3; j++) if (r.chance(0.6)) B(0.02, 0.02, 0.01, -0.2 + j * 0.05, 0.25 + i * 0.14, 0.42, r.pick(["#3aff6a", "#3ae8ff", "#ffb83a", "#ff3a3a"])); }
      break;
    }
    case "arcade": {
      // an arcade cabinet: a tall body, a slanted screen, a lit marquee, a joystick and buttons
      const col = r.pick(["#1a1a4a", "#4a1a3a", "#1a3a2a", "#2a2a2a"]);
      B(0.7, 1.8, 0.75, 0, 0.9, -0.12, col);
      B(0.6, 0.2, 0.04, 0, 1.68, 0.25, r.pick(["#ff5ad8", "#3ae8ff", "#ffd23a"]));
      B(0.55, 0.45, 0.03, 0, 1.3, 0.2, "#0a141a", -0.25);
      B(0.66, 0.06, 0.3, 0, 0.98, 0.32, shade(col, 0.15));
      C(0.015, 0.015, 0.08, -0.15, 1.04, 0.32, "#1a1a1a", 6); for (let i = 0; i < 3; i++) C(0.025, 0.025, 0.02, 0.05 + i * 0.07, 1.02, 0.34, r.pick(["#ff3a3a", "#3a8aff", "#ffd23a"]), 8);
      break;
    }
  }
}

// ---------------------------------------------------------------- the creatures
export interface Rig { root: THREE.Group; body: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; legs: THREE.Group[]; eyes: THREE.Mesh[]; mat: THREE.MeshLambertMaterial; eyeMat: THREE.MeshBasicMaterial; height: number }
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.castShadow = false; return x; };
const pivot = (x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };

/** the Faceless: 2.3 m, thin as a coat stand, in a stained office shirt and a loose tie, arms down to its knees, a
 *  smooth long head with no face, only two pinpoint eyes */
export function striderRig(eye: string, skin: string, elder: boolean): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const s = elder ? 1.12 : 1;
  const sk = shade(skin, -0.3), shirt = "#b8b4a4", stain = "#8a8270", pants = "#1e1e22", tie = elder ? "#6a0a0a" : "#2a2a3a";
  let k = new Kit();
  // legs and hips (the legs are part of the body: it glides more than it walks)
  for (const sx of [-0.09, 0.09]) { k.cyl(0.06, 0.05, 1.1, sx, 0.55, 0, pants, 7); k.box(0.1, 0.05, 0.22, sx, 0.03, 0.05, "#101012"); }
  k.box(0.3, 0.16, 0.18, 0, 1.12, 0, pants);
  // the long torso in a shirt, stained, the tie hanging loose
  k.cyl(0.14, 0.15, 0.85, 0, 1.6, 0, shirt, 9);
  k.cyl(0.152, 0.152, 0.2, 0, 1.35, 0, stain, 9);
  k.box(0.32, 0.08, 0.2, 0, 2.02, 0, shirt);
  k.box(0.05, 0.42, 0.02, 0.02, 1.72, 0.14, tie, 0, 0.05, 0.12);
  k.box(0.07, 0.05, 0.03, 0, 1.96, 0.14, tie);
  k.cyl(0.045, 0.05, 0.14, 0, 2.08, 0, sk, 8);
  if (elder) for (const sx of [-1, 1]) k.box(0.16, 0.02, 0.08, sx * 0.1, 1.85, 0.14, "#e8e4d8", 0, 0, sx * 0.3);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 2.14, 0.0); body.add(head);
  k = new Kit();
  // a smooth, egg-long head with no features at all
  k.ball(0.15, 0, 0.14, 0, shade(skin, -0.12), 0.9, 1.45, 0.95, 12);
  k.ball(0.06, 0, 0.02, 0.1, shade(sk, -0.15), 1.2, 0.5, 0.6);
  if (elder) k.box(0.18, 0.008, 0.01, 0, 0.08, 0.14, "#200808");
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.05, 0.05]) { const e = mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeMat); e.position.set(sx, 0.2, 0.132); e.scale.set(1.2, 0.8, 0.6); head.add(e); eyes.push(e); }
  const arm = (sx: number) => {
    const g = pivot(sx * 0.19, 2.0, 0); body.add(g);
    const a = new Kit();
    a.cyl(0.05, 0.045, 0.5, 0, -0.25, 0, shirt, 7);
    a.cyl(0.032, 0.028, 0.75, 0, -0.88, 0.02, sk, 6);
    a.box(0.06, 0.09, 0.03, 0, -1.3, 0.03, sk);
    for (let f = 0; f < 4; f++) a.cyl(0.009, 0.005, 0.24, (f - 1.5) * 0.016, -1.46, 0.04, sk, 4, 0.08 * (f - 1.5), 0);
    g.add(mesh(a.build(), mat));
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  const legL = pivot(-0.09, 0.4, 0), legR = pivot(0.09, 0.4, 0);
  root.scale.setScalar(s);
  return { root, body, head, armL, armR, legL, legR, legs: [], eyes, mat, eyeMat, height: 2.3 * s };
}
/** a Static: about 1.25 m, a hunched shape in a grey hoodie with an old television for a head, one eye on its screen */
export function humRig(screen: string, eye: string, v: number): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const cloth = ["#3a3c40", "#4a3a34", "#2e3436", "#3a3446"][v % 4], set = ["#2a2a2a", "#c8c0a8", "#3a3a3a", "#8a8478"][v % 4];
  let k = new Kit();
  k.cone(0.3, 0.85, 0, 0.42, 0, cloth, 10);
  k.cyl(0.16, 0.24, 0.35, 0, 0.82, 0, cloth, 10);
  k.ball(0.19, 0, 0.98, -0.02, cloth, 1.2, 0.7, 1.05);
  for (const sx of [-0.08, 0.08]) k.box(0.08, 0.05, 0.14, sx, 0.0, 0.04, "#141414");
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 1.02, 0.02); body.add(head);
  k = new Kit();
  k.box(0.34, 0.28, 0.3, 0, 0.14, 0, set);
  k.box(0.22, 0.18, 0.12, 0, 0.14, -0.18, shade(set, -0.15));
  for (const sx of [-0.06, 0.06]) k.cyl(0.004, 0.004, 0.22, sx, 0.36, -0.05, "#8a8a8a", 4, 0, sx * 4);
  head.add(mesh(k.build(), mat));
  // the screen glows faintly with snow, even in the dark
  { const sc = mesh(new THREE.PlaneGeometry(0.27, 0.21), new THREE.MeshBasicMaterial({ color: shade(screen, -0.45) })); sc.position.set(0, 0.15, 0.152); head.add(sc); }
  const eyes: THREE.Mesh[] = [];
  { const e = mesh(new THREE.SphereGeometry(0.035, 10, 8), eyeMat); e.position.set(0, 0.15, 0.16); e.scale.set(1.3, 1, 0.3); head.add(e); eyes.push(e); }
  const arm = (sx: number) => { const g = pivot(sx * 0.2, 0.96, 0); body.add(g); const a = new Kit(); a.cyl(0.045, 0.04, 0.42, 0, -0.21, 0, cloth, 6); a.ball(0.04, 0, -0.45, 0, "#c8c0b8", 1, 1.3, 0.8); g.add(mesh(a.build(), mat)); return g; };
  const armL = arm(-1), armR = arm(1);
  return { root, body, head, armL, armR, legL: pivot(0, 0, 0), legR: pivot(0, 0, 0), legs: [], eyes, mat, eyeMat, height: 1.3 };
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
    case "key": k.box(0.14, 0.09, 0.008, 0, 0, 0, col); k.box(0.1, 0.025, 0.01, 0, 0.02, 0, "#1a1a1a"); k.box(0.03, 0.03, 0.01, -0.04, -0.025, 0, "#e8d8a0"); k.cyl(0.006, 0.006, 0.12, 0, 0.09, 0, "#c8c8c8", 4); break;
    case "fuse": k.cyl(0.035, 0.035, 0.16, 0, 0, 0, "#e8f0ff", 10); for (const y of [-0.09, 0.09]) k.cyl(0.04, 0.04, 0.03, 0, y, 0, "#b8a070", 10); break;
    case "mask": k.box(0.19, 0.11, 0.025, 0, 0, 0, "#141414"); k.box(0.14, 0.05, 0.027, 0, 0.012, 0, col); for (const sx of [-0.035, 0.035]) k.cyl(0.014, 0.014, 0.03, sx, 0.012, 0, "#e8e4d8", 8, Math.PI / 2); break;
    case "musicbox": k.box(0.2, 0.12, 0.07, 0, 0, 0, "#2a2a2a"); k.box(0.12, 0.06, 0.01, -0.02, 0.01, 0.036, "#8a9a8a"); k.cyl(0.006, 0.006, 0.18, 0.08, 0.14, 0, "#c8c8c8", 4); k.cyl(0.018, 0.018, 0.02, 0.06, 0.0, 0.036, col, 8, Math.PI / 2); break;
    case "battery": k.cyl(0.04, 0.04, 0.14, 0, 0, 0, "#2a3a4a", 10); k.cyl(0.042, 0.042, 0.03, 0, 0.03, 0, col, 10); k.cyl(0.015, 0.015, 0.02, 0, 0.08, 0, "#c8c8c8", 6); break;
    case "heart": k.box(0.2, 0.14, 0.08, 0, 0, 0, "#f0ece4"); k.box(0.05, 0.02, 0.06, 0, 0.08, 0, "#c8c4bc"); k.box(0.1, 0.03, 0.01, 0, 0, 0.041, col); k.box(0.03, 0.1, 0.01, 0, 0, 0.041, col); break;
    case "shard": k.box(0.11, 0.13, 0.006, 0, 0, 0, "#f4f2ea"); k.box(0.09, 0.085, 0.007, 0, 0.012, 0, col); break;
  }
  return k.build();
}
