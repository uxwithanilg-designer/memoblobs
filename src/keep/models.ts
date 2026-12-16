// Ashkeep — the 3D models, built from simple shapes at load time (no model files) and coloured per vertex so a
// whole floor's furniture is one mesh: prison bunks and straw bunks, iron-banded armoires, chests with iron straps,
// crates, shelves of tomes, trestle tables, scribe desks, stools, weapon racks, stone pillars, hearths, benches, barrels,
// grain sacks, gargoyles, potion shelves, pews, the pipe organ, stone tombs, cauldrons, water troughs, lecterns,
// braziers, the relic altar, hay carts, iron cages and kings carved in stone. Then the creatures, each in parts the
// renderer moves: the Gaoler (a hooded jailer taller than a door, a ring of keys at its belt, two embers for eyes),
// the Hollow Knights (suits of armour with nobody inside, a glow in the visor) and the Gnawer (a pale, blind,
// dog-sized rat-thing with a long tail and too many teeth). And the things you pick up: old keys, cogs, relics, the
// silver bell, oil flasks, red potions and gold coins.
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
    for (let i = 0; i < n; i++) { const k = 0.8 + 0.2 * Math.min(1, Math.max(0, (pos[i * 3 + 1] + 0.2) / 1.6)); cols[i * 3] = _c.r * k; cols[i * 3 + 1] = _c.g * k; cols[i * 3 + 2] = _c.b * k; }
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
  const B = (w: number, h: number, d: number, x: number, y: number, z: number, col: string, rx = 0, rz = 0) => { const [X, Y, Z] = at(x, y, z); k.box(w, h, d, X, Y, Z, col, ry, rx, rz); };
  const C = (rt: number, rb: number, h: number, x: number, y: number, z: number, col: string, seg = 10, rx = 0, rz = 0) => { const [X, Y, Z] = at(x, y, z); k.cyl(rt, rb, h, X, Y, Z, col, seg, rx, rz, ry); };
  const S = (rad: number, x: number, y: number, z: number, col: string, sx = 1, sy = 1, sz = 1) => { const [X, Y, Z] = at(x, y, z); k.ball(rad, X, Y, Z, col, sx, sy, sz, 8); };
  const T = (rad: number, t: number, x: number, y: number, z: number, col: string, rx = 0, ryy = 0, arc = Math.PI * 2) => { const [X, Y, Z] = at(x, y, z); k.torus(rad, t, X, Y, Z, col, rx, ry + ryy, arc); };
  const iron = "#3a3836", rust = "#5a3a28", straw = "#b8964a", strawD = "#8a6a30", oak = P.wood, oakD = shade(P.wood, -0.3), stone = P.stone, stoneD = shade(P.stone, -0.25), gold = "#c89a3a";
  const plank = (w: number, h: number, d: number, x: number, y: number, z: number, col: string) => { B(w, h, d, x, y, z, col); B(w, 0.012, d + 0.004, x, y + h / 2 - 0.004, z, shade(col, -0.25)); };
  switch (kind) {
    case "bed": {
      // a soldier's bunk: a low plank frame, a straw mattress, a rough wool blanket (room to crawl under)
      const w = 0.95;
      for (const sx of [-0.92, 0.92]) for (const sz of [-1, 1]) B(0.08, 0.46, 0.08, sx, 0.23, sz * (w / 2 - 0.04), oakD);
      B(1.95, 0.08, w, 0, 0.46, 0, oak);
      B(1.85, 0.14, w - 0.08, 0, 0.56, 0, straw);
      for (let i = 0; i < 6; i++) B(r.range(0.1, 0.25), 0.02, 0.02, r.range(-0.8, 0.8), 0.64, r.range(-0.35, 0.35), strawD);
      B(1.1, 0.06, w - 0.02, 0.35, 0.65, 0, P.cloth);
      S(0.16, -0.7, 0.68, 0, shade(straw, 0.15), 1.4, 0.4, 1.6);
      B(0.08, 0.85, w, -0.98, 0.43, 0, oakD);
      break;
    }
    case "cot": {
      // a prison bunk: an iron shelf chained to the wall, a thin straw pallet, a filthy blanket (you can squeeze under)
      const w = 0.8;
      B(1.95, 0.05, w, 0, 0.5, 0, iron);
      B(1.95, 0.05, 0.05, 0, 0.5, w / 2, shade(iron, 0.1));
      for (const sx of [-0.85, 0.85]) C(0.012, 0.012, 1.05, sx, 0.95, -0.05, "#5a5650", 4, -0.75);
      for (const sx of [-0.85, 0.85]) B(0.06, 0.06, 0.06, sx, 1.4, -0.46, iron);
      B(1.8, 0.07, w - 0.1, 0, 0.56, 0, strawD);
      B(0.9, 0.04, w - 0.08, r.range(-0.3, 0.3), 0.61, 0, shade(P.cloth, -0.2));
      if (r.chance(0.5)) C(0.09, 0.07, 0.14, 0.7, 0.07, 0.25, "#6a5a44", 8);
      break;
    }
    case "wardrobe": {
      // an armoire of dark oak with iron bands and ring pulls (you can hide inside)
      const col = mix(oak, "#4a2e1c", 0.4);
      B(0.95, 2.0, 0.6, 0, 1.02, -0.18, col);
      B(1.02, 0.1, 0.66, 0, 2.06, -0.18, shade(col, -0.2));
      B(1.0, 0.12, 0.64, 0, 0.06, -0.18, shade(col, -0.35));
      for (const sx of [-0.235, 0.235]) {
        B(0.44, 1.75, 0.03, sx, 1.03, 0.125, shade(col, 0.08));
        B(0.36, 0.6, 0.01, sx, 1.45, 0.142, shade(col, -0.08)); B(0.36, 0.6, 0.01, sx, 0.65, 0.142, shade(col, -0.08));
        T(0.035, 0.008, sx + (sx < 0 ? 0.15 : -0.15), 1.05, 0.15, iron);
      }
      for (const y of [0.35, 1.05, 1.75]) B(0.97, 0.05, 0.02, 0, y, 0.145, iron);
      break;
    }
    case "cabinet": {
      // a chest of drawers with iron pulls; a jug or a candle stub on top
      const col = mix(oak, "#5a3a24", r.next() * 0.5);
      B(0.85, 0.95, 0.55, 0, 0.5, -0.2, col);
      B(0.9, 0.05, 0.6, 0, 0.99, -0.2, shade(col, -0.2));
      for (let i = 0; i < 3; i++) { B(0.78, 0.26, 0.02, 0, 0.2 + i * 0.29, 0.08, shade(col, 0.07)); B(0.14, 0.03, 0.03, 0, 0.22 + i * 0.29, 0.1, iron); }
      if (r.chance(0.5)) { C(0.07, 0.09, 0.2, 0.2, 1.12, -0.2, "#8a6a4a", 9); C(0.03, 0.05, 0.06, 0.2, 1.25, -0.2, "#7a5a3a", 8); }
      else C(0.035, 0.035, 0.09, -0.2, 1.06, -0.2, "#e8dcc0", 8);
      break;
    }
    case "chest": {
      // an iron-bound chest with a rounded lid and a lock plate
      const col = mix(oak, "#6a4228", r.next() * 0.6);
      B(0.8, 0.42, 0.52, 0, 0.21, -0.16, col);
      C(0.26, 0.26, 0.8, 0, 0.42, -0.16, shade(col, 0.06), 10, 0, Math.PI / 2);
      for (const sx of [-0.3, 0, 0.3]) { B(0.05, 0.44, 0.535, sx, 0.21, -0.16, iron); T(0.262, 0.022, sx, 0.42, -0.16, iron, 0, Math.PI / 2, Math.PI); }
      B(0.1, 0.12, 0.02, 0, 0.36, 0.11, gold);
      break;
    }
    case "crate": {
      // supply crates of rough planks, stacked
      const col = mix("#8a6a3a", "#6a5030", r.next());
      const crate = (w: number, h: number, x: number, y: number, z: number, c: string) => {
        B(w, h, w * 0.85, x, y + h / 2, z, c);
        for (const e of [-1, 1]) B(0.04, h + 0.01, 0.04, x + e * (w / 2 - 0.02), y + h / 2, z + w * 0.425, shade(c, -0.3));
        B(w, 0.04, 0.02, x, y + h - 0.03, z + w * 0.43, shade(c, -0.3)); B(w, 0.04, 0.02, x, y + 0.03, z + w * 0.43, shade(c, -0.3));
        B(Math.hypot(w, h) * 0.95, 0.04, 0.02, x, y + h / 2, z + w * 0.43, shade(c, -0.25), 0, Math.atan2(h, w));
      };
      crate(0.72, 0.6, 0, 0, -0.14, col);
      if (r.chance(0.75)) crate(0.55, 0.45, r.range(-0.08, 0.08), 0.6, -0.17, shade(col, 0.1));
      if (r.chance(0.35)) S(0.16, 0.25, 0.14, 0.24, "#a08a5a", 1.1, 0.8, 0.9);
      break;
    }
    case "bookshelf": {
      // oak shelves of old tomes and scrolls, sometimes a skull
      B(0.06, 2.25, 0.42, -0.46, 1.12, -0.28, oakD); B(0.06, 2.25, 0.42, 0.46, 1.12, -0.28, oakD); B(0.98, 2.25, 0.04, 0, 1.12, -0.48, shade(oakD, -0.2));
      B(1.0, 0.07, 0.46, 0, 2.27, -0.28, oakD);
      for (let sh = 0; sh < 5; sh++) {
        const y = 0.08 + sh * 0.5;
        B(0.9, 0.04, 0.4, 0, y, -0.28, oak);
        if (sh === 4) break;
        let x = -0.42;
        while (x < 0.38) {
          const roll = r.next();
          if (roll < 0.12) { C(0.04, 0.04, 0.3, x + 0.15, y + 0.06, -0.22, "#e0d4b0", 8, 0, Math.PI / 2); x += 0.32; }
          else if (roll < 0.16 && sh > 0) { S(0.08, x + 0.09, y + 0.1, -0.24, "#d8d0bc", 1, 1.1, 1.15); x += 0.2; }
          else { const n = r.int(3, 7); for (let i = 0; i < n && x < 0.4; i++) { const bh = r.range(0.26, 0.4), bw = r.range(0.05, 0.08); B(bw, bh, 0.3, x + bw / 2, y + 0.02 + bh / 2, -0.27, r.pick(["#5a1a14", "#2a3a1a", "#3a2a1a", "#1a2a3a", "#6a4a1a", "#4a1a2a"])); x += bw + 0.008; } x += 0.03; }
        }
      }
      break;
    }
    case "table": {
      // a heavy trestle table; a jug, a tankard, a loaf
      const w = 1.25 * L, d = 0.8;
      plank(w, 0.08, d, 0, 0.76, 0, oak);
      for (const sx of [-1, 1]) { B(0.1, 0.7, 0.1, sx * (w / 2 - 0.15), 0.36, 0, oakD); B(0.1, 0.06, d - 0.1, sx * (w / 2 - 0.15), 0.04, 0, oakD); }
      B(w - 0.3, 0.06, 0.06, 0, 0.3, 0, oakD);
      if (r.chance(0.6)) C(0.06, 0.07, 0.16, r.range(-0.3, 0.3), 0.88, r.range(-0.15, 0.15), "#7a5a3a", 9);
      if (r.chance(0.5)) C(0.04, 0.045, 0.1, r.range(-0.3, 0.3), 0.85, r.range(-0.2, 0.2), "#8a8a80", 8);
      if (r.chance(0.4)) S(0.09, r.range(-0.3, 0.3), 0.83, r.range(-0.2, 0.2), "#a87a3a", 1.4, 0.7, 1);
      break;
    }
    case "desk": {
      // a scribe's desk: a sloped top, drawers, an inkpot and a quill, parchment and a stack of books
      B(1.6, 0.06, 0.7, 0, 0.78, -0.14, oak);
      B(0.5, 0.75, 0.66, 0.52, 0.38, -0.14, oakD);
      for (let i = 0; i < 3; i++) { B(0.44, 0.2, 0.02, 0.52, 0.14 + i * 0.23, 0.2, shade(oakD, 0.08)); B(0.1, 0.02, 0.02, 0.52, 0.2 + i * 0.23, 0.215, iron); }
      B(0.06, 0.75, 0.66, -0.76, 0.38, -0.14, oakD);
      B(0.9, 0.04, 0.5, -0.2, 0.9, -0.2, shade(oak, 0.05), -0.25);
      B(0.4, 0.005, 0.3, -0.2, 0.93, -0.16, "#e8dcb8", -0.25);
      C(0.03, 0.035, 0.05, 0.25, 0.83, -0.25, "#141414", 8);
      B(0.012, 0.2, 0.03, 0.27, 0.92, -0.25, "#f0ece0", 0, 0.3);
      for (let i = 0, n = r.int(1, 3); i < n; i++) B(0.28, 0.06, 0.2, 0.55, 0.84 + i * 0.065, -0.3, r.pick(["#5a1a14", "#2a3a1a", "#3a2a1a"]));
      break;
    }
    case "chair": {
      // a three-legged stool, or a high-backed chair
      if (r.chance(0.55)) {
        C(0.2, 0.2, 0.06, 0, 0.47, 0.05, oak, 10);
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; C(0.025, 0.02, 0.48, Math.cos(a) * 0.12, 0.22, 0.05 + Math.sin(a) * 0.12, oakD, 5, Math.sin(a) * 0.18, -Math.cos(a) * 0.18); }
      } else {
        B(0.46, 0.06, 0.44, 0, 0.47, 0.05, oak);
        for (const sx of [-0.2, 0.2]) for (const sz of [-0.15, 0.25]) B(0.05, 0.47, 0.05, sx, 0.23, sz, oakD);
        for (const sx of [-0.2, 0.2]) B(0.05, 0.75, 0.05, sx, 0.85, -0.16, oakD);
        B(0.44, 0.4, 0.04, 0, 0.95, -0.16, shade(oak, -0.1));
        for (const sx of [-0.2, 0.2]) { const [X, Y, Z] = at(sx, 1.26, -0.16); k.cone(0.05, 0.08, X, Y, Z, oakD, 4); }
      }
      break;
    }
    case "piano": {
      // a weapon rack: spears and halberds leaning in a frame, a shield
      B(1.8, 0.08, 0.3, 0, 0.1, -0.3, oakD); B(1.8, 0.08, 0.1, 0, 1.3, -0.42, oakD);
      for (const sx of [-0.85, 0.85]) B(0.08, 1.45, 0.08, sx, 0.72, -0.42, oakD);
      for (let i = 0; i < 6; i++) {
        const x = -0.7 + i * 0.28;
        C(0.015, 0.015, 1.8, x, 0.95, -0.36, "#5a4028", 5, -0.08);
        if (i % 3 === 1) B(0.18, 0.2, 0.01, x, 1.92, -0.43, "#9a9ea4");
        else { const [X, Y, Z] = at(x, 1.92, -0.43); k.cone(0.03, 0.2, X, Y, Z, "#a8acb0", 4); }
      }
      if (r.chance(0.6)) { C(0.32, 0.32, 0.04, 0, 0.7, -0.22, r.pick(["#6a1a14", "#1a2a5a", "#2a4a2a"]), 12, Math.PI / 2); C(0.05, 0.05, 0.06, 0, 0.7, -0.2, gold, 8, Math.PI / 2); }
      break;
    }
    case "clock": {
      // a squat stone pillar against the wall, with a base and a capital
      B(0.62, 0.2, 0.62, 0, 0.1, -0.2, stoneD);
      B(0.48, 2.6, 0.48, 0, 1.4, -0.2, stone);
      for (let i = 0; i < 5; i++) B(0.5, 0.015, 0.5, 0, 0.5 + i * 0.5, -0.2, stoneD);
      B(0.66, 0.22, 0.66, 0, 2.8, -0.2, stoneD);
      break;
    }
    case "fireplace": {
      // a stone hearth: jambs, a mantel shelf, a black firebox with logs (its fire is a lamp)
      B(1.9, 0.12, 0.6, 0, 0.06, -0.2, stoneD);
      for (const sx of [-0.8, 0.8]) B(0.3, 1.25, 0.55, sx, 0.68, -0.22, stone);
      B(1.95, 0.25, 0.65, 0, 1.4, -0.2, stone);
      B(2.05, 0.08, 0.72, 0, 1.56, -0.18, stoneD);
      B(1.3, 1.2, 0.05, 0, 0.7, -0.47, "#0a0806");
      B(1.3, 0.05, 0.45, 0, 0.13, -0.24, "#1a1410");
      for (let i = 0; i < 3; i++) C(0.06, 0.06, 0.8, r.range(-0.1, 0.1), 0.2 + i * 0.07, -0.25 + (i - 1) * 0.08, "#4a3020", 7, 0, Math.PI / 2 + r.range(-0.3, 0.3));
      B(1.4, 1.3, 0.4, 0, 2.25, -0.3, stone);
      break;
    }
    case "sofa": {
      // a long oak bench with a back
      const w = 0.95 * L;
      plank(w, 0.07, 0.42, 0, 0.45, 0.02, oak);
      for (const sx of [-1, 1]) { B(0.08, 0.45, 0.38, sx * (w / 2 - 0.1), 0.22, 0.02, oakD); B(0.08, 0.6, 0.06, sx * (w / 2 - 0.1), 0.75, -0.2, oakD); }
      B(w, 0.3, 0.05, 0, 0.85, -0.2, shade(oak, -0.08));
      break;
    }
    case "barrel": {
      // an oak barrel with iron hoops (or two small ones)
      const wood = mix(oak, "#6a4a2a", 0.4);
      const one = (x: number, z: number, s: number) => {
        C(0.25 * s, 0.25 * s, 0.84 * s, x, 0.42 * s, z, wood, 14);
        S(0.28 * s, x, 0.42 * s, z, wood, 1, 1.25, 1);
        for (const y of [0.1, 0.32, 0.52, 0.74]) C(0.283 * s, 0.283 * s, 0.035 * s, x, y * s, z, iron, 14);
        C(0.25 * s, 0.25 * s, 0.02, x, 0.845 * s, z, shade(oak, -0.2), 14);
      };
      if (r.chance(0.7)) one(0, -0.12, 1); else { one(-0.2, -0.18, 0.7); one(0.22, -0.12, 0.65); }
      break;
    }
    case "plant": {
      // grain sacks slumped against the wall
      const col = r.pick(["#a08a5a", "#8a7a50", "#b09a6a"]);
      S(0.24, -0.1, 0.24, -0.18, col, 1.05, 1.0, 0.9);
      S(0.16, -0.1, 0.5, -0.2, shade(col, -0.08), 0.9, 0.6, 0.8);
      S(0.2, 0.22, 0.2, -0.05, shade(col, 0.06), 1.1, 0.95, 0.9);
      C(0.05, 0.08, 0.1, 0.22, 0.42, -0.05, shade(col, -0.2), 7);
      break;
    }
    case "bust": {
      // a gargoyle crouched on a stone pedestal, wings folded, horned
      const g = mix(stone, "#4a4a48", 0.4);
      B(0.5, 0.9, 0.5, 0, 0.45, -0.1, stoneD); B(0.58, 0.08, 0.58, 0, 0.92, -0.1, stone);
      S(0.2, 0, 1.15, -0.12, g, 1, 1.1, 0.9);
      S(0.14, 0, 1.42, 0.0, g, 1, 0.9, 1.05);
      for (const sx of [-1, 1]) { const [X, Y, Z] = at(sx * 0.08, 1.56, -0.02); k.cone(0.03, 0.14, X, Y, Z, shade(g, -0.2), 5, 0, -sx * 0.4); }
      for (const sx of [-1, 1]) { const [X, Y, Z] = at(sx * 0.18, 1.25, -0.25); k.cone(0.14, 0.5, X, Y, Z, shade(g, -0.12), 4, -0.5, sx * 0.4); }
      for (const sx of [-0.1, 0.1]) S(0.05, sx, 0.98, 0.08, g, 0.8, 1.2, 1.3);
      break;
    }
    case "dollshelf": {
      // an alchemist's shelf of bottles and jars
      B(0.06, 2.0, 0.36, -0.45, 1.0, -0.3, oakD); B(0.06, 2.0, 0.36, 0.45, 1.0, -0.3, oakD); B(0.96, 2.0, 0.03, 0, 1.0, -0.47, shade(oakD, -0.2));
      for (let sh = 0; sh < 4; sh++) {
        const y = 0.12 + sh * 0.55;
        B(0.9, 0.04, 0.34, 0, y, -0.3, oak);
        let x = -0.38;
        while (x < 0.34) {
          const col = r.pick(["#3a8a5a", "#8a2a3a", "#3a5a9a", "#c8a03a", "#6a3a8a", "#a8c8b8"]), h = r.range(0.1, 0.26), rad = r.range(0.035, 0.07);
          if (r.chance(0.5)) { C(rad, rad, h, x + rad, y + 0.02 + h / 2, -0.28, col, 8); C(rad * 0.4, rad * 0.4, 0.05, x + rad, y + 0.04 + h, -0.28, "#7a5a3a", 6); }
          else { S(rad * 1.2, x + rad, y + 0.02 + rad * 1.1, -0.28, col); C(rad * 0.35, rad * 0.35, 0.08, x + rad, y + 0.06 + rad * 2.2, -0.28, col, 6); }
          x += rad * 2 + 0.03;
        }
      }
      break;
    }
    case "pew": {
      // a chapel pew of dark oak
      const w = L * 0.95;
      plank(w, 0.06, 0.4, 0, 0.44, 0.02, oakD);
      B(w, 0.5, 0.05, 0, 0.8, -0.18, oakD);
      for (const sx of [-1, 1]) { B(0.07, 1.05, 0.5, sx * (w / 2 - 0.04), 0.52, 0, shade(oakD, -0.1)); S(0.05, sx * (w / 2 - 0.04), 1.06, 0.0, oakD); }
      B(w, 0.05, 0.14, 0, 0.62, -0.25, oakD);
      break;
    }
    case "organ": {
      // a pipe organ: an oak case, tin pipes rising in steps, the keyboard
      B(1.9, 1.0, 0.7, 0, 0.5, -0.15, oakD);
      B(1.6, 0.05, 0.3, 0, 1.0, 0.15, "#e8e0c8"); B(1.6, 0.04, 0.3, 0, 1.03, 0.12, "#1a1410");
      B(1.95, 1.9, 0.3, 0, 1.95, -0.38, shade(oakD, -0.1));
      for (let i = 0; i < 11; i++) { const x = -0.8 + i * 0.16, h = 0.9 + (1 - Math.abs(i - 5) / 5) * 0.9; C(0.05, 0.05, h, x, 1.12 + h / 2, -0.2, "#a8a8a0", 8); B(0.05, 0.04, 0.02, x, 1.25, -0.145, "#1a1a1a"); }
      break;
    }
    case "coffin": {
      // a stone tomb with a carved effigy on its lid, the lid slid aside (room enough to hide in)
      B(1.95, 0.72, 0.9, 0, 0.36, -0.05, stone);
      B(1.95, 0.08, 0.95, 0, 0.06, -0.05, stoneD);
      for (const sx of [-0.6, 0, 0.6]) B(0.4, 0.3, 0.01, sx, 0.4, 0.405, stoneD);
      const lx = r.range(0.12, 0.25);
      B(1.95, 0.12, 0.95, lx, 0.78, -0.12, shade(stone, 0.06));
      S(0.12, lx - 0.7, 0.9, -0.12, shade(stone, 0.12), 1, 0.7, 1.1);
      B(1.0, 0.1, 0.36, lx + 0.05, 0.88, -0.12, shade(stone, 0.12));
      B(0.12, 0.08, 0.06, lx - 0.25, 0.95, -0.12, shade(stone, 0.12));
      break;
    }
    case "stove": {
      // a stone fire pit with a big black cauldron, something bubbling in it
      B(0.95, 0.35, 0.8, 0, 0.17, -0.12, stoneD);
      for (let i = 0; i < 3; i++) C(0.04, 0.04, 0.6, 0, 0.38, -0.12 + (i - 1) * 0.15, "#3a2416", 6, 0, Math.PI / 2 + (i - 1) * 0.5);
      C(0.38, 0.28, 0.42, 0, 0.62, -0.12, "#1a1a1c", 14); S(0.36, 0, 0.6, -0.12, "#1a1a1c", 1, 0.7, 1);
      C(0.34, 0.34, 0.02, 0, 0.82, -0.12, r.pick(["#4a8a3a", "#8a3a1a", "#6a5a3a"]), 14);
      T(0.38, 0.025, 0, 0.84, -0.12, "#2a2a2c", Math.PI / 2);
      break;
    }
    case "tub": {
      // a stone water trough, dark water in it
      B(1.9, 0.6, 0.8, 0, 0.3, -0.08, stone);
      B(1.7, 0.02, 0.6, 0, 0.55, -0.08, "#1a2a30");
      B(1.95, 0.06, 0.85, 0, 0.6, -0.08, stoneD);
      break;
    }
    case "easel": {
      // a lectern with a great book lying open
      C(0.2, 0.26, 0.06, 0, 0.03, -0.05, oakD, 8);
      C(0.06, 0.07, 1.05, 0, 0.55, -0.05, oakD, 8);
      B(0.55, 0.05, 0.42, 0, 1.12, -0.05, oak, -0.45);
      B(0.5, 0.06, 0.36, 0, 1.16, -0.03, "#e8dcb8", -0.45);
      B(0.02, 0.07, 0.36, 0, 1.17, -0.03, "#5a1a14", -0.45);
      break;
    }
    case "candelabra": {
      // an iron brazier: three legs, a bowl of coals (its fire is a lamp)
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; C(0.02, 0.02, 0.86, Math.cos(a) * 0.16, 0.42, Math.sin(a) * 0.16, iron, 5, Math.sin(a) * 0.25, -Math.cos(a) * 0.25); }
      C(0.32, 0.18, 0.2, 0, 0.92, 0, iron, 12);
      T(0.32, 0.025, 0, 1.02, 0, "#2a2826", Math.PI / 2);
      for (let i = 0; i < 6; i++) S(0.07, r.range(-0.15, 0.15), 1.02, r.range(-0.15, 0.15), "#2a1a12", 1, 0.6, 1);
      break;
    }
    case "altar": {
      // a stone altar with a red runner and candle stubs: lay the relics here
      B(0.95, 0.9, 0.7, 0, 0.45, 0, stone);
      B(1.05, 0.08, 0.8, 0, 0.94, 0, stoneD);
      B(0.3, 0.92, 0.72, 0, 0.47, 0.01, "#6a1a1a");
      for (const sx of [-0.38, 0.38]) C(0.035, 0.035, 0.12, sx, 1.04, -0.25, "#e8dcc0", 8);
      for (const sx of [-0.25, 0, 0.25]) C(0.08, 0.1, 0.04, sx, 1.0, 0.05, gold, 10);
      break;
    }
    case "car": {
      // a hay cart: two big spoked wheels, a plank bed piled with hay
      plank(1.6, 0.08, 0.85, 0, 0.62, -0.05, oak);
      for (const sz of [-0.45, 0.35]) B(1.6, 0.3, 0.04, 0, 0.8, sz, oakD);
      S(0.45, 0, 0.85, -0.05, straw, 1.6, 0.55, 0.85);
      for (const sz of [-0.5, 0.42]) { T(0.4, 0.04, 0.05, 0.42, sz, oakD); for (let i = 0; i < 4; i++) B(0.78, 0.03, 0.03, 0.05, 0.42, sz, oakD, 0, (i / 4) * Math.PI); }
      for (const sz of [-0.3, 0.2]) B(1.0, 0.06, 0.06, 1.25, 0.32, sz, oakD, 0, -0.45);
      break;
    }
    case "rack": {
      // an iron cage, bars rusting, old bones in it
      B(0.9, 0.06, 0.8, 0, 0.03, -0.08, iron); B(0.9, 0.06, 0.8, 0, 2.0, -0.08, iron);
      for (let i = 0; i < 7; i++) { const x = -0.42 + i * 0.14; C(0.012, 0.012, 1.95, x, 1.0, 0.31, rust, 5); C(0.012, 0.012, 1.95, x, 1.0, -0.46, rust, 5); }
      for (let i = 0; i < 5; i++) { const z = -0.42 + i * 0.18; C(0.012, 0.012, 1.95, -0.44, 1.0, z, rust, 5); C(0.012, 0.012, 1.95, 0.44, 1.0, z, rust, 5); }
      B(0.9, 0.04, 0.8, 0, 1.0, -0.08, iron);
      if (r.chance(0.6)) { S(0.09, -0.15, 0.14, -0.1, "#d8d0bc", 1, 1.1, 1.15); C(0.02, 0.02, 0.4, 0.12, 0.1, -0.05, "#d8d0bc", 5, 0, 1.4); }
      break;
    }
    case "arcade": {
      // a king carved in stone on a plinth: a long robe, a crown, hands on a sword
      const st = mix(stone, "#8a8680", 0.3);
      B(0.8, 0.5, 0.8, 0, 0.25, -0.1, stoneD);
      C(0.22, 0.34, 1.3, 0, 1.15, -0.1, st, 10);
      C(0.2, 0.22, 0.4, 0, 1.95, -0.1, st, 10);
      for (const sx of [-1, 1]) S(0.1, sx * 0.24, 2.12, -0.1, st, 1, 0.8, 1);
      S(0.13, 0, 2.32, -0.08, st, 0.95, 1.1, 1);
      C(0.13, 0.12, 0.08, 0, 2.47, -0.08, shade(st, -0.1), 10);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const [X, Y, Z] = at(Math.cos(a) * 0.11, 2.55, -0.08 + Math.sin(a) * 0.11); k.cone(0.025, 0.08, X, Y, Z, shade(st, -0.1), 4); }
      B(0.05, 1.1, 0.02, 0, 1.2, 0.2, shade(st, 0.05)); B(0.24, 0.05, 0.05, 0, 1.72, 0.2, shade(st, 0.05));
      B(0.2, 0.12, 0.12, 0, 1.85, 0.18, st);
      break;
    }
  }
}

// ---------------------------------------------------------------- the creatures
export interface Rig { root: THREE.Group; body: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; legs: THREE.Group[]; eyes: THREE.Mesh[]; mat: THREE.MeshLambertMaterial; eyeMat: THREE.MeshBasicMaterial; height: number; tail: THREE.Group[] }
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const x = new THREE.Mesh(g, m); x.castShadow = false; return x; };
const pivot = (x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };

/** the Gaoler: 2.4 m, a hunched jailer in a long hooded robe and a leather apron, heavy arms, a ring of keys and a
 *  chain at its belt, its face lost in the hood but for two embers; the Warden wears an iron crown over the hood */
export function gaolerRig(eye: string, hood: string, elder: boolean): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const s = elder ? 1.12 : 1;
  const robe = shade(hood, 0.1), robeD = shade(hood, -0.25), apron = "#4a3424", skin = "#6a5a4c", iron = "#4a4642";
  let k = new Kit();
  // the robe to the floor, the apron over it, broad shoulders, the belt with its keys and chain
  k.cone(0.46, 1.6, 0, 0.8, 0, robe, 12);
  k.cyl(0.22, 0.34, 0.7, 0, 1.55, 0, robe, 10);
  k.box(0.38, 1.0, 0.04, 0, 0.95, 0.27, apron, 0, -0.18);
  k.ball(0.3, 0, 1.92, -0.04, robeD, 1.45, 0.55, 0.95);
  k.cyl(0.25, 0.27, 0.07, 0, 1.25, 0, "#2a1e16", 12);
  k.torus(0.07, 0.008, 0.24, 1.15, 0.12, iron, 0, 1.2);
  for (let i = 0; i < 4; i++) k.box(0.015, 0.09, 0.01, 0.24 + (i - 1.5) * 0.025, 1.07, 0.14, "#8a7a4a", 0, 0, (i - 1.5) * 0.2);
  for (let i = 0; i < 6; i++) k.torus(0.03, 0.007, -0.24, 1.15 - i * 0.07, 0.08, iron, i % 2 ? 0 : Math.PI / 2, 0.3);
  if (elder) k.box(0.08, 0.9, 0.02, 0.12, 1.5, 0.27, "#7a1414", 0, -0.2, 0.5);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 2.12, 0.08); body.add(head);
  k = new Kit();
  // the hood, peaked behind, and the dark hollow inside it
  k.ball(0.22, 0, 0.06, -0.02, robeD, 1.0, 1.15, 1.05, 12);
  k.cone(0.14, 0.35, 0, 0.12, -0.24, robeD, 8, -1.2);
  k.ball(0.15, 0, 0.02, 0.1, "#060404", 0.95, 1.05, 0.6);
  if (elder) {
    k.cyl(0.19, 0.2, 0.06, 0, 0.26, -0.02, "#4a4642", 12);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; k.cone(0.025, 0.14, Math.cos(a) * 0.17, 0.32, -0.02 + Math.sin(a) * 0.17, "#5a5650", 4); }
  }
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.055, 0.055]) { const e = mesh(new THREE.SphereGeometry(0.024, 8, 6), eyeMat); e.position.set(sx, 0.05, 0.2); e.scale.set(1.3, 0.75, 0.5); head.add(e); eyes.push(e); }
  const arm = (sx: number) => {
    const g = pivot(sx * 0.36, 1.92, 0); body.add(g);
    const a = new Kit();
    a.cyl(0.09, 0.08, 0.6, 0, -0.3, 0, robe, 8);
    a.cyl(0.1, 0.085, 0.12, 0, -0.62, 0, robeD, 8);
    a.cyl(0.05, 0.045, 0.4, 0, -0.85, 0.02, skin, 7);
    a.ball(0.075, 0, -1.1, 0.03, skin, 1, 1.15, 0.8);
    for (let f = 0; f < 4; f++) a.cyl(0.014, 0.01, 0.14, (f - 1.5) * 0.026, -1.22, 0.05, shade(skin, -0.15), 4, 0.15, 0);
    g.add(mesh(a.build(), mat));
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  const legL = pivot(-0.12, 0.4, 0), legR = pivot(0.12, 0.4, 0);
  root.scale.setScalar(s);
  return { root, body, head, armL, armR, legL, legR, legs: [], eyes, mat, eyeMat, height: 2.4 * s, tail: [] };
}
/** a Hollow Knight: a suit of plate about 1.95 m tall with nobody inside — a dark slit in the helm with a faint glow,
 *  a tattered tabard, a longsword held low */
export function knightRig(metal: string, eye: string, v: number): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eye });
  const root = new THREE.Group(), body = pivot(0, 0, 0); root.add(body);
  const m = shade(metal, [0, -0.15, -0.3, 0.08][v % 4]), md = shade(m, -0.35), cloth = ["#6a1a1a", "#1a2a4a", "#2a3a1a", "#4a3a1a"][v % 4];
  let k = new Kit();
  for (const sx of [-0.11, 0.11]) { k.cyl(0.07, 0.06, 0.48, sx, 0.26, 0, m, 8); k.cyl(0.08, 0.07, 0.42, sx, 0.72, 0, m, 8); k.ball(0.075, sx, 0.5, 0.03, md); k.box(0.12, 0.06, 0.24, sx, 0.03, 0.05, md); }
  k.cyl(0.2, 0.17, 0.25, 0, 1.03, 0, md, 10);
  k.cyl(0.21, 0.24, 0.5, 0, 1.38, 0, m, 10);
  k.box(0.04, 0.4, 0.02, 0, 1.4, 0.22, shade(m, 0.2));
  k.box(0.34, 0.75, 0.03, 0, 0.9, 0.2, cloth, 0, 0.05);
  k.box(0.34, 0.6, 0.03, 0, 0.98, -0.2, shade(cloth, -0.2), 0, -0.05);
  for (const sx of [-1, 1]) k.ball(0.13, sx * 0.26, 1.62, 0, m, 1.1, 0.75, 1.1);
  k.cyl(0.07, 0.09, 0.1, 0, 1.68, 0, md, 8);
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 1.74, 0); body.add(head);
  k = new Kit();
  k.cyl(0.13, 0.14, 0.24, 0, 0.11, 0, m, 10);
  k.ball(0.13, 0, 0.23, 0, m, 1, 0.6, 1);
  k.box(0.2, 0.025, 0.02, 0, 0.12, 0.135, "#050505");
  k.box(0.02, 0.1, 0.02, 0, 0.06, 0.14, "#050505");
  if (v % 2 === 0) k.cone(0.03, 0.22, 0, 0.4, -0.04, cloth, 5, -0.4);
  head.add(mesh(k.build(), mat));
  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.045, 0.045]) { const e = mesh(new THREE.SphereGeometry(0.016, 6, 5), eyeMat); e.position.set(sx, 0.12, 0.12); e.scale.set(1.6, 0.6, 0.4); head.add(e); eyes.push(e); }
  const arm = (sx: number) => {
    const g = pivot(sx * 0.3, 1.58, 0); body.add(g);
    const a = new Kit();
    a.cyl(0.06, 0.055, 0.36, 0, -0.2, 0, m, 8); a.ball(0.065, 0, -0.4, 0, md); a.cyl(0.055, 0.05, 0.34, 0, -0.58, 0.02, m, 8);
    a.box(0.09, 0.11, 0.08, 0, -0.8, 0.03, md);
    if (sx > 0) { a.box(0.04, 0.2, 0.04, 0, -0.85, 0.1, "#3a2a1a"); a.box(0.22, 0.04, 0.05, 0, -0.76, 0.1, md); a.box(0.06, 1.05, 0.015, 0, -1.4, 0.1, "#b8bcc4"); }
    g.add(mesh(a.build(), mat));
    return g;
  };
  const armL = arm(-1), armR = arm(1);
  return { root, body, head, armL, armR, legL: pivot(0, 0, 0), legR: pivot(0, 0, 0), legs: [], eyes, mat, eyeMat, height: 1.95, tail: [] };
}
/** the Gnawer: low and pale, a hunched back with a ridge of bone, four clawed legs, a long naked tail, no eyes, a
 *  snout full of teeth */
export function gnawerRig(skin: string): Rig {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#ff3a2a" });
  const root = new THREE.Group(), body = pivot(0, 0.5, 0); root.add(body);
  let k = new Kit();
  k.ball(0.32, 0, 0.02, -0.05, skin, 0.85, 0.7, 1.5);
  k.ball(0.24, 0, 0.1, 0.32, shade(skin, 0.05), 0.85, 0.75, 0.9);
  for (let i = 0; i < 7; i++) k.cone(0.03, 0.09, 0, 0.26 - Math.abs(i - 3) * 0.015, -0.4 + i * 0.12, shade(skin, -0.3), 4);
  for (let i = 0; i < 5; i++) k.box(0.5, 0.012, 0.03, 0, -0.08, -0.25 + i * 0.12, shade(skin, -0.12));
  body.add(mesh(k.build(), mat));
  const head = pivot(0, 0.05, 0.56); body.add(head);
  k = new Kit();
  k.ball(0.15, 0, 0, 0.05, skin, 0.95, 0.85, 1.1);
  k.cone(0.1, 0.3, 0, -0.02, 0.28, shade(skin, 0.06), 8, Math.PI / 2);
  k.ball(0.04, 0, -0.01, 0.43, "#d8a0a0");
  for (const sx of [-1, 1]) k.cone(0.06, 0.14, sx * 0.1, 0.13, -0.02, shade(skin, -0.1), 5, -0.3, -sx * 0.5);
  for (let i = 0; i < 6; i++) k.cone(0.01, 0.06, -0.05 + i * 0.02, -0.08, 0.3, "#f0ece0", 4, Math.PI);
  k.box(0.012, 0.07, 0.01, -0.012, -0.08, 0.41, "#f0e8a0"); k.box(0.012, 0.07, 0.01, 0.012, -0.08, 0.41, "#f0e8a0");
  head.add(mesh(k.build(), mat));
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? 0.3 : -0.32;
    const g = pivot(sx * 0.22, 0, sz); body.add(g);
    const a = new Kit();
    a.cyl(0.06, 0.045, 0.32, sx * 0.08, -0.14, 0, skin, 6, 0, -sx * 0.4);
    a.cyl(0.04, 0.025, 0.34, sx * 0.12, -0.38, 0.04, skin, 6, 0.3, sx * 0.1);
    for (let f = 0; f < 3; f++) a.cone(0.012, 0.08, sx * 0.13 + (f - 1) * 0.03, -0.52, 0.1, "#2a2420", 4, Math.PI / 2 + 0.3, 0);
    g.add(mesh(a.build(), mat)); legs.push(g);
  }
  // the tail: a chain of pieces the renderer sways
  const tail: THREE.Group[] = [];
  let parent: THREE.Group = body;
  for (let i = 0; i < 6; i++) {
    const g = pivot(0, 0, i === 0 ? -0.5 : -0.2); parent.add(g);
    const tk = new Kit(); tk.cyl(0.04 - i * 0.005, 0.035 - i * 0.005, 0.22, 0, 0, -0.1, shade(skin, -0.05 - i * 0.03), 5, Math.PI / 2); g.add(mesh(tk.build(), mat));
    tail.push(g); parent = g;
  }
  return { root, body, head, armL: legs[0], armR: legs[1], legL: legs[2], legR: legs[3], legs, eyes: [], mat, eyeMat, height: 0.85, tail };
}

// ---------------------------------------------------------------- the things you pick up
export function itemGeo(kind: "key" | "fuse" | "mask" | "musicbox" | "battery" | "heart" | "shard", col: string): THREE.BufferGeometry {
  const k = new Kit();
  switch (kind) {
    case "key": k.torus(0.04, 0.012, 0, 0.07, 0, col); k.cyl(0.011, 0.011, 0.16, 0, -0.04, 0, col, 6); k.box(0.05, 0.022, 0.01, 0.022, -0.1, 0, col); k.box(0.03, 0.018, 0.01, 0.018, -0.07, 0, col); break;
    case "fuse": k.cyl(0.07, 0.07, 0.03, 0, 0, 0, col, 14, Math.PI / 2); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.box(0.03, 0.03, 0.03, Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0, col, 0, 0, a); } k.cyl(0.02, 0.02, 0.04, 0, 0, 0, "#1a1a1a", 8, Math.PI / 2); break;
    case "mask": k.cyl(0.05, 0.06, 0.02, 0, -0.08, 0, col, 10); k.cyl(0.012, 0.012, 0.08, 0, -0.03, 0, col, 6); k.cyl(0.06, 0.025, 0.08, 0, 0.04, 0, col, 10); k.ball(0.014, 0, 0.0, 0.05, "#d81a3a"); k.ball(0.012, 0.04, 0.03, 0.03, "#2a8ad8"); break;
    case "musicbox": k.cyl(0.04, 0.08, 0.12, 0, 0, 0, col, 12); k.cyl(0.085, 0.085, 0.015, 0, -0.06, 0, col, 12); k.ball(0.018, 0, -0.07, 0, "#8a8a8a"); k.cyl(0.012, 0.016, 0.1, 0, 0.11, 0, "#5a3a24", 6); break;
    case "battery": k.ball(0.06, 0, -0.02, 0, "#d8a040", 1, 1.1, 1); k.cyl(0.02, 0.025, 0.06, 0, 0.06, 0, "#c8b080", 6); k.cyl(0.024, 0.024, 0.025, 0, 0.1, 0, "#7a5a3a", 6); k.torus(0.06, 0.006, 0, -0.02, 0, col, Math.PI / 2); break;
    case "heart": k.ball(0.055, 0, -0.02, 0, "#c8142a"); k.cyl(0.016, 0.022, 0.06, 0, 0.055, 0, "#e8d8d8", 6); k.cyl(0.02, 0.02, 0.02, 0, 0.09, 0, "#7a5a3a", 6); k.ball(0.02, 0.02, 0.0, 0.04, "#ff8a9a"); break;
    case "shard": k.cyl(0.055, 0.055, 0.012, 0, 0, 0, col, 14, Math.PI / 2); k.cyl(0.045, 0.045, 0.014, 0, 0, 0, shade(col, 0.15), 14, Math.PI / 2); k.box(0.03, 0.03, 0.016, 0, 0, 0, shade(col, -0.2), 0, 0, Math.PI / 4); break;
  }
  return k.build();
}
