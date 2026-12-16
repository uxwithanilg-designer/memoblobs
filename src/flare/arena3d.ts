// Flarepoint Heroes — the arena in 3D, built once per stage from the map. Every block becomes real architecture: houses
// with tinted walls, a cornice, windows with shutters (lit at night), a door under an awning and a roof of clay tiles,
// slate, metal or gravel (flat with a little parapet lip, or pitched with gables); lookout towers; the buildings round
// the edge; stairs of cut stone; crates, stacked crates, shipping containers, sandbags, low stone walls, barrels,
// pillars and planters. Walls darken towards the ground like real shade. All of it merges into a handful of meshes
// (one per material), the windows and doors are instanced, and the trees, props, the cart's rails and the scenery
// beyond the walls are one coloured mesh — so a whole arena draws in about a dozen calls.
import * as THREE from "three";
import type { Arena } from "./arenas";
import { GROUND_TILE, WALL_TILE, containerTex, crateTex, doorTex, groundTex, roofTex, sandbagTex, stoneTex, wallTex, windowTex } from "./art";
import { Rng, hash, mix, shade } from "./core";
import type { ArenaMap, Block } from "./map";
import { Kit, backdropGeo, propGeo } from "./models";
import type { StageDef } from "./stages";

type V3 = [number, number, number];
const _c = new THREE.Color();

/** a growing list of faces for one material */
class Buf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = [];
  private push(p: V3, n: V3, u: [number, number], c: V3) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u[0], u[1]); this.col.push(c[0], c[1], c[2]); }
  /** a quad (wound to face along n), with its UVs and colours */
  quad(p: V3[], n: V3, uv: [number, number][], c: V3[]) {
    const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2];
    const bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const ok = cx * n[0] + cy * n[1] + cz * n[2] >= 0;
    const o = ok ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of o) this.push(p[i], n, uv[i], c[i]);
  }
  tri(p: V3[], n: V3, uv: [number, number][], c: V3[]) {
    const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2];
    const bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    const o = cx * n[0] + cy * n[1] + cz * n[2] >= 0 ? [0, 1, 2] : [0, 2, 1];
    for (const i of o) this.push(p[i], n, uv[i], c[i]);
  }
  get empty() { return this.pos.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const lin = (hex: string, k = 1): V3 => { _c.set(hex).convertSRGBToLinear(); return [_c.r * k, _c.g * k, _c.b * k]; };
const sc = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];

/**
 * a box's faces into a buffer (no bottom): the sides shade from `low` at the foot to full at the top, UVs in world
 * metres over `tile`; top goes to `topBuf` (or nowhere) and skip any side whose outside is buried (`skipSide`)
 */
function box(sides: Buf, topBuf: Buf | null, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: V3, tile: number, low = 0.7, topCol?: V3, skipSide?: (nx: number, nz: number) => boolean, tileTop = tile) {
  const cb = sc(col, low), ct = col;
  const vy = (y: number) => y / tile;
  const faces: [V3, V3[]][] = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[-1, 0, 0], [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]]],
    [[0, 0, 1], [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]]],
    [[0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]],
  ];
  for (const [n, p] of faces) {
    if (skipSide && skipSide(n[0], n[2])) continue;
    const uv = p.map((q) => [(n[0] !== 0 ? q[2] * -n[0] : q[0] * n[2]) / tile, vy(q[1])] as [number, number]);
    sides.quad(p, n, uv, p.map((q) => (q[1] <= y0 + 1e-3 ? cb : ct)));
  }
  if (topBuf) {
    const p: V3[] = [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    topBuf.quad(p, [0, 1, 0], p.map((q) => [q[0] / tileTop, q[2] / tileTop] as [number, number]), [topCol ?? ct, topCol ?? ct, topCol ?? ct, topCol ?? ct]);
  }
}

export interface ArenaView {
  group: THREE.Group;
  disposables: { dispose(): void }[];
  /** lamp and lantern spots (for glows at night) */
  lights: THREE.Vector3[];
}

export function buildArena(m: ArenaMap, def: StageDef, A: Arena, night: boolean, q: "low" | "medium" | "high", shadows: boolean): ArenaView {
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const lights: THREE.Vector3[] = [];
  const r = new Rng(hash(def.seed, 0x3d));
  const std = (map: THREE.Texture | null, o: { rough?: number; metal?: number; side?: THREE.Side; emissive?: string; ei?: number; alphaTest?: number; transparent?: boolean; vc?: boolean } = {}) => {
    const mt = q === "low"
      ? new THREE.MeshLambertMaterial({ map, vertexColors: o.vc ?? true, side: o.side ?? THREE.FrontSide, emissive: o.emissive ?? "#000000", emissiveIntensity: o.ei ?? 1, alphaTest: o.alphaTest ?? 0, transparent: o.transparent ?? false })
      : new THREE.MeshStandardMaterial({ map, vertexColors: o.vc ?? true, roughness: o.rough ?? 0.86, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, emissive: o.emissive ?? "#000000", emissiveIntensity: o.ei ?? 1, alphaTest: o.alphaTest ?? 0, transparent: o.transparent ?? false, envMapIntensity: 0.45 });
    if (map && o.emissive) (mt as THREE.MeshStandardMaterial).emissiveMap = map;
    disposables.push(mt);
    return mt;
  };
  const add = (g: THREE.BufferGeometry, mt: THREE.Material, cast = true, recv = true) => {
    const o = new THREE.Mesh(g, mt);
    o.castShadow = shadows && cast; o.receiveShadow = shadows && recv;
    group.add(o); disposables.push(g);
    return o;
  };

  const walls = new Buf(), roofs = new Buf(), trim = new Buf(), crates = new Buf(), conts = new Buf(), bags = new Buf(), stones = new Buf();
  const deco = new Kit();
  const wallTint = (v: number) => lin(A.wallCols[v % A.wallCols.length]);
  const trimC = lin(A.trim), coverC = lin(A.cover);
  const outsideLow = (b: Block, nx: number, nz: number) => {
    // a side is worth drawing unless something at least as tall stands right against it (or it's the map's edge)
    const L = b.x1 - b.x0, D = b.z1 - b.z0;
    const samples = nx !== 0 ? Math.max(1, D) : Math.max(1, L);
    let hidden = 0;
    for (let k = 0; k < samples; k++) {
      const x = nx > 0 ? b.x1 + 0.5 : nx < 0 ? b.x0 - 0.5 : b.x0 + Math.min(L - 0.5, k + 0.5);
      const z = nz > 0 ? b.z1 + 0.5 : nz < 0 ? b.z0 - 0.5 : b.z0 + Math.min(D - 0.5, k + 0.5);
      const t = m.inside(x, z) ? m.top(x, z) : 99;
      if (t >= b.y1 - 0.01) hidden++;
    }
    return hidden === samples;
  };

  // windows and doors: instanced quads on the walls that face the open
  const winM: THREE.Matrix4[] = [], doorM: THREE.Matrix4[] = [];
  const _o = new THREE.Object3D();
  const placeOn = (list: THREE.Matrix4[], x: number, y: number, z: number, nx: number, nz: number, sx: number, sy: number) => {
    _o.position.set(x + nx * 0.03, y, z + nz * 0.03);
    _o.rotation.set(0, Math.atan2(nx, nz), 0);
    _o.scale.set(sx, sy, 1);
    _o.updateMatrix();
    list.push(_o.matrix.clone());
  };
  const facade = (b: Block, door: boolean) => {
    const H = b.y1;
    const floors = H >= 6 ? [1.5, 3.9] : H >= 3.4 ? [1.55] : H >= 2.4 ? [Math.max(1.2, H * 0.5)] : [];
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (outsideLow(b, nx, nz)) continue;
      // what's in front: open ground (the street side) gets the door
      const len = nx !== 0 ? b.z1 - b.z0 : b.x1 - b.x0;
      const n = Math.floor((len - 0.6) / 2.1);
      if (n <= 0) continue;
      const fx = nx > 0 ? b.x1 : nx < 0 ? b.x0 : 0, fz = nz > 0 ? b.z1 : nz < 0 ? b.z0 : 0;
      const doorAt = door && floors.length ? Math.floor(n / 2) : -1;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * (len / n);
        const x = nx !== 0 ? fx : b.x0 + t, z = nz !== 0 ? fz : b.z0 + t;
        // only where the ground in front is open (not a wall of the next building)
        const ox = x + nx * 0.6, oz = z + nz * 0.6;
        const front = m.inside(ox, oz) ? m.top(ox, oz) : 99;
        for (let f = 0; f < floors.length; f++) {
          const y = floors[f];
          if (front > y - 0.4) continue;
          if (f === 0 && k === doorAt) { placeOn(doorM, x, 0.95, z, nx, nz, 1.05, 1.9); trimBox(x, z, nx, nz); continue; }
          if (r.chance(0.12)) continue;
          placeOn(winM, x, y, z, nx, nz, 0.95, 1.2);
        }
      }
      door = door && doorAt < 0;
    }
  };
  // an awning over a door
  const trimBox = (x: number, z: number, nx: number, nz: number) => {
    const w = 1.5, d = 0.7, y = 2.15;
    const cx = x + nx * d * 0.5, cz = z + nz * d * 0.5;
    const hw = nx !== 0 ? d / 2 : w / 2, hd = nx !== 0 ? w / 2 : d / 2;
    box(trim, trim, cx - hw, y, cz - hd, cx + hw, y + 0.12, cz + hd, lin(A.accent), 1, 1);
  };

  for (const b of m.blocks) {
    const skip = (nx: number, nz: number) => outsideLow(b, nx, nz);
    switch (b.kind) {
      case "perim": case "house": {
        const tint = wallTint(b.v + (b.kind === "perim" ? 3 : 0));
        const flatTop = b.flat || !b.roofH;
        box(walls, flatTop ? roofs : null, b.x0, 0, b.z0, b.x1, b.y1, b.z1, tint, WALL_TILE, 0.62, lin("#ffffff", 0.92), skip);
        // cornice
        const t = 0.08;
        box(trim, trim, b.x0 - t, b.y1 - 0.16, b.z0 - t, b.x1 + t, b.y1, b.z1 + t, trimC, 1, 0.9, undefined, skip);
        if (flatTop) {
          // the roof's lip
          const l = 0.14, hgt = 0.18;
          box(trim, trim, b.x0 - t, b.y1, b.z0 - t, b.x1 + t, b.y1 + hgt, b.z0 - t + l, trimC, 1, 0.85);
          box(trim, trim, b.x0 - t, b.y1, b.z1 + t - l, b.x1 + t, b.y1 + hgt, b.z1 + t, trimC, 1, 0.85);
          box(trim, trim, b.x0 - t, b.y1, b.z0 - t, b.x0 - t + l, b.y1 + hgt, b.z1 + t, trimC, 1, 0.85);
          box(trim, trim, b.x1 + t - l, b.y1, b.z0 - t, b.x1 + t, b.y1 + hgt, b.z1 + t, trimC, 1, 0.85);
          // a few things on the roof
          if ((b.x1 - b.x0) * (b.z1 - b.z0) > 12 && r.chance(0.6)) { const cx = r.range(b.x0 + 0.8, b.x1 - 1.6), cz = r.range(b.z0 + 0.8, b.z1 - 1.6); box(stones, stones, cx, b.y1, cz, cx + 0.8, b.y1 + 0.5, cz + 0.8, lin("#b8b8c0"), 1, 0.8); }
        } else if (b.roofH) {
          gable(b, tint);
        }
        facade(b, b.kind === "house");
        break;
      }
      case "tower": {
        const tint = mix(A.wallCols[b.v % A.wallCols.length], A.cover, 0.4);
        box(walls, null, b.x0, 0, b.z0, b.x1, b.y1, b.z1, lin(tint), WALL_TILE, 0.6, undefined, skip);
        box(trim, null, b.x0 - 0.06, b.y1 - 0.2, b.z0 - 0.06, b.x1 + 0.06, b.y1, b.z1 + 0.06, trimC, 1, 0.9);
        // a plank deck
        box(crates, crates, b.x0, b.y1, b.z0, b.x1, b.y1 + 0.02, b.z1, lin("#d8b890"), 1, 1);
        break;
      }
      case "parapet": box(walls, trim, b.x0, 0, b.z0, b.x1, b.y1, b.z1, wallTint(b.v + 1), WALL_TILE, 0.65, trimC, skip); break;
      case "step": box(stones, stones, b.x0, 0, b.z0, b.x1, b.y1, b.z1, lin(mix(A.cover, "#d8d4cc", 0.5)), 1, 0.7, undefined, skip); break;
      case "crate": case "stack": {
        const s = b.kind === "stack" ? 1 : b.x1 - b.x0 >= 2 ? 2 : 1;
        box(crates, crates, b.x0 + 0.02, 0, b.z0 + 0.02, b.x1 - 0.02, b.y1, b.z1 - 0.02, lin(mix("#ffffff", A.cover, 0.18), 1), b.kind === "stack" ? 1 : s, 0.75);
        break;
      }
      case "container": {
        const pal = ["#d84a3a", "#3a7ad8", "#3aa860", "#e8a030", "#8a5ad8", "#e8e8e8"];
        box(conts, conts, b.x0, 0, b.z0, b.x1, b.y1, b.z1, lin(pal[b.v % pal.length]), 2.5, 0.7);
        break;
      }
      case "sandbag": box(bags, bags, b.x0 + 0.04, 0, b.z0 + 0.04, b.x1 - 0.04, b.y1, b.z1 - 0.04, lin("#ffffff"), 1, 0.8); break;
      case "low": case "pedestal": case "fill": case "altar": {
        const c = b.kind === "altar" ? lin("#e8e4dc") : b.kind === "fill" ? lin(shade(A.cover, -0.1)) : coverC;
        box(stones, stones, b.x0, 0, b.z0, b.x1, b.y1, b.z1, c, 1, 0.72, undefined, skip);
        if (b.kind === "low" || b.kind === "altar") box(trim, trim, b.x0 - 0.05, b.y1 - 0.1, b.z0 - 0.05, b.x1 + 0.05, b.y1 + 0.02, b.z1 + 0.05, b.kind === "altar" ? lin("#ffcf3a") : sc(coverC, 1.15), 1, 0.9);
        break;
      }
      case "pillar": {
        box(stones, stones, b.x0 + 0.1, 0, b.z0 + 0.1, b.x1 - 0.1, b.y1, b.z1 - 0.1, lin(mix(A.cover, "#e8e4dc", 0.4)), 1, 0.7);
        box(trim, trim, b.x0, b.y1 - 0.3, b.z0, b.x1, b.y1, b.z1, trimC, 1, 0.9);
        box(trim, null, b.x0, 0, b.z0, b.x1, 0.3, b.z1, trimC, 1, 0.8);
        break;
      }
      case "barrel": {
        const pal = ["#c83a2a", "#3a6ac8", "#e8a030", "#4a8a4a"];
        const c = pal[b.v % pal.length];
        deco.cyl(0.4, 0.4, 1.15, (b.x0 + b.x1) / 2, 0.575, (b.z0 + b.z1) / 2, c, 14);
        deco.torus(0.405, 0.03, (b.x0 + b.x1) / 2, 0.25, (b.z0 + b.z1) / 2, "#8a8e98", 1.571);
        deco.torus(0.405, 0.03, (b.x0 + b.x1) / 2, 0.9, (b.z0 + b.z1) / 2, "#8a8e98", 1.571);
        deco.cyl(0.37, 0.37, 0.02, (b.x0 + b.x1) / 2, 1.16, (b.z0 + b.z1) / 2, shade(c, -0.2), 14);
        break;
      }
      case "trunk": {
        const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
        box(stones, stones, b.x0, 0, b.z0, b.x1, 0.45, b.z1, lin(mix(A.cover, "#c8c4bc", 0.5)), 1, 0.75);
        deco.cyl(0.36, 0.44, 2.4, cx, 1.65, cz, "#7a5a3a", 9);
        deco.cyl(0.46, 0.46, 0.04, cx, 0.47, cz, "#5a4030", 12);
        break;
      }
      case "rock": deco.put(propGeo("rock", A), (b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2, b.v); break;
      case "crystal": deco.put(propGeo("crystal", A), (b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2, b.v); break;
      case "roof": box(roofs, roofs, b.x0, 0, b.z0, b.x1, b.y1, b.z1, lin("#ffffff", 0.9), WALL_TILE, 0.8); break;
    }
  }
  /** a pitched roof (the ridge along x or z) with the gable ends in the wall */
  function gable(b: Block, tint: V3) {
    const ov = 0.32, h = b.roofH!, y1 = b.y1, drop = 0.2;
    const rc = lin("#ffffff", 0.95);
    if (b.pitch === "x" || b.pitch === undefined) {
      const zc = (b.z0 + b.z1) / 2, X0 = b.x0 - ov, X1 = b.x1 + ov, Z0 = b.z0 - ov, Z1 = b.z1 + ov, top = y1 + h;
      const slope = Math.hypot(zc - Z0, h + drop);
      for (const [za, s] of [[Z0, -1], [Z1, 1]] as const) {
        const p: V3[] = [[X0, y1 - drop, za], [X1, y1 - drop, za], [X1, top, zc], [X0, top, zc]];
        const nl = Math.hypot(h + drop, zc - Z0);
        const n: V3 = [0, (zc - Z0) / nl, (s * (h + drop)) / nl];
        roofs.quad(p, n, [[X0 / 2, 0], [X1 / 2, 0], [X1 / 2, slope / 2], [X0 / 2, slope / 2]], [rc, rc, rc, rc]);
        // underside, darker
        roofs.quad(p, [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], [sc(rc, 0.35), sc(rc, 0.35), sc(rc, 0.35), sc(rc, 0.35)]);
      }
      for (const [x, s] of [[b.x0, -1], [b.x1, 1]] as const) walls.tri([[x, y1, b.z0], [x, y1, b.z1], [x, top - (h * ov) / (zc - Z0), zc]], [s, 0, 0], [[b.z0 / 2, y1 / 2], [b.z1 / 2, y1 / 2], [zc / 2, top / 2]], [tint, tint, tint]);
      box(trim, trim, X0 - 0.02, top - 0.08, zc - 0.12, X1 + 0.02, top + 0.1, zc + 0.12, trimC, 1, 0.9);
    } else {
      const xc = (b.x0 + b.x1) / 2, X0 = b.x0 - ov, X1 = b.x1 + ov, Z0 = b.z0 - ov, Z1 = b.z1 + ov, top = y1 + h;
      const slope = Math.hypot(xc - X0, h + drop);
      for (const [xa, s] of [[X0, -1], [X1, 1]] as const) {
        const p: V3[] = [[xa, y1 - drop, Z0], [xa, y1 - drop, Z1], [xc, top, Z1], [xc, top, Z0]];
        const nl = Math.hypot(h + drop, xc - X0);
        const n: V3 = [(s * (h + drop)) / nl, (xc - X0) / nl, 0];
        roofs.quad(p, n, [[Z0 / 2, 0], [Z1 / 2, 0], [Z1 / 2, slope / 2], [Z0 / 2, slope / 2]], [rc, rc, rc, rc]);
        roofs.quad(p, [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], [sc(rc, 0.35), sc(rc, 0.35), sc(rc, 0.35), sc(rc, 0.35)]);
      }
      for (const [z, s] of [[b.z0, -1], [b.z1, 1]] as const) walls.tri([[b.x0, y1, z], [b.x1, y1, z], [xc, top - (h * ov) / (xc - X0), z]], [0, 0, s], [[b.x0 / 2, y1 / 2], [b.x1 / 2, y1 / 2], [xc / 2, top / 2]], [tint, tint, tint]);
      box(trim, trim, xc - 0.12, top - 0.08, Z0 - 0.02, xc + 0.12, top + 0.1, Z1 + 0.02, trimC, 1, 0.9);
    }
  }

  // ---- the props, trees and lamps
  for (const d of m.decor) {
    deco.put(propGeo(d.kind, A), d.x, d.y, d.z, d.ry, d.s);
    if (d.kind === "lamp" || d.kind === "lantern") lights.push(new THREE.Vector3(d.x + Math.cos(d.ry) * (d.kind === "lamp" ? 0.5 : 0.7), d.y + (d.kind === "lamp" ? 2.72 : 2.2), d.z - Math.sin(d.ry) * (d.kind === "lamp" ? 0.5 : 0.7)));
  }
  // ---- the cart's road: rails on sleepers, posts at the checkpoints, gates at both ends
  if (m.cart.length > 1) {
    const sleeper = "#6a4a30", rail = "#9aa0aa";
    for (let i = 0; i + 1 < m.cart.length; i++) {
      const a = m.cart[i], b = m.cart[i + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      if (L < 0.01) continue;
      const yaw = Math.atan2(dx, dz), px = -dz / L, pz = dx / L;
      deco.box(1.7, 0.08, 0.22, a.x, 0.04, a.z, sleeper, yaw);
      for (const s of [-1, 1]) deco.box(0.08, 0.1, L + 0.02, (a.x + b.x) / 2 + px * s * 0.6, 0.12, (a.z + b.z) / 2 + pz * s * 0.6, rail, yaw);
    }
    const ends = [m.cart[0], m.cart[m.cart.length - 1], ...m.checkpoints.map((i) => m.cart[i])];
    ends.forEach((p, k) => {
      const j = k === 0 ? 1 : k === 1 ? m.cart.length - 2 : m.checkpoints[k - 2] + 1;
      const q2 = m.cart[Math.min(m.cart.length - 1, Math.max(0, j))];
      const dx = q2.x - p.x, dz = q2.z - p.z, L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L;
      const c = k === 1 ? "#ff5a4a" : k === 0 ? "#4aa8ff" : "#ffcf3a";
      for (const s of [-1, 1]) { deco.cyl(0.09, 0.11, 3.2, p.x + px * s * 1.7, 1.6, p.z + pz * s * 1.7, "#3a3e48", 8); deco.ball(0.16, p.x + px * s * 1.7, 3.3, p.z + pz * s * 1.7, c, 1, 1, 1, 8, 0.8); }
      deco.box(3.6, 0.16, 0.16, p.x, 3.15, p.z, c, Math.atan2(px, pz) + Math.PI / 2);
    });
  }
  // ---- the spawn yards: a coloured apron and a striped line at each side's edge
  const I = m.half - 2;
  for (const [s, c] of [[1, "#3a9aff"], [-1, "#ff4a3a"]] as const) {
    const z = s * (I - 7);
    for (let x = -7.5; x < 7.5; x += 1) deco.box(0.5, 0.02, 0.2, x + 0.25, 0.012, z, c);
  }
  // ---- beyond the walls
  const bgk = backdropGeo(A.backdrop, A.backCol, m.half, def.seed);
  add(bgk, std(null, { rough: 0.95 }), false, false);
  if (!deco.empty) add(deco.build(), std(null, { rough: 0.7 }), true, true);

  // ---- materials and meshes
  const wallM = std(wallTex(A.wall), { rough: A.wall === "metal" || A.wall === "glass" ? 0.5 : 0.88, metal: A.wall === "metal" ? 0.25 : 0 });
  const roofM = std(roofTex(A.roof), { rough: A.roof === "metal" ? 0.5 : 0.8, metal: A.roof === "metal" ? 0.3 : 0, side: THREE.DoubleSide });
  (roofM as THREE.MeshStandardMaterial).color?.set(A.roofCol);
  (roofM as THREE.MeshLambertMaterial).color?.set(A.roofCol);
  if (!walls.empty) add(walls.build(), wallM);
  if (!roofs.empty) add(roofs.build(), roofM);
  if (!trim.empty) add(trim.build(), std(null, { rough: 0.7, emissive: night ? A.trim : undefined, ei: night ? (A.night ? 0.85 : 0.35) : 0 }));
  if (!crates.empty) add(crates.build(), std(crateTex(), { rough: 0.9 }));
  if (!conts.empty) add(conts.build(), std(containerTex(), { rough: 0.55, metal: 0.25 }));
  if (!bags.empty) add(bags.build(), std(sandbagTex(), { rough: 1 }));
  if (!stones.empty) add(stones.build(), std(stoneTex(), { rough: 0.9 }));

  // windows (lit at night) and doors
  if (winM.length) {
    const g = new THREE.PlaneGeometry(1, 1); disposables.push(g);
    const wt = windowTex(night, A.wallCols.length > 2 ? shade(A.accent, -0.1) : "#3a6a8a", "#f4f0e8");
    const mt = std(wt, { vc: false, alphaTest: 0.5, rough: 0.35, metal: 0.1, emissive: night ? "#ffffff" : undefined, ei: night ? 0.9 : 0 });
    const im = new THREE.InstancedMesh(g, mt, winM.length);
    winM.forEach((mx, i) => im.setMatrixAt(i, mx));
    im.receiveShadow = shadows;
    group.add(im);
  }
  if (doorM.length) {
    const g = new THREE.PlaneGeometry(1, 1); disposables.push(g);
    const im = new THREE.InstancedMesh(g, std(doorTex(shade(A.trim, 0.1)), { vc: false, alphaTest: 0.5 }), doorM.length);
    doorM.forEach((mx, i) => im.setMatrixAt(i, mx));
    group.add(im);
  }

  // ---- the ground: the square itself (subtly patched) and the land beyond under the scenery
  {
    const N = m.N, seg = Math.min(64, N);
    const g = new THREE.PlaneGeometry(N, N, seg, seg).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const rr = new Rng(hash(def.seed, 7));
    const blotch: [number, number, number][] = []; for (let i = 0; i < 14; i++) blotch.push([rr.range(-m.half, m.half), rr.range(-m.half, m.half), rr.range(3, 8)]);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, x / GROUND_TILE, -z / GROUND_TILE);
      let k = 1;
      for (const [bx, bz, br] of blotch) { const d = Math.hypot(x - bx, z - bz) / br; if (d < 1) k -= (1 - d) * (1 - d) * 0.1; }
      // a touch darker along the walls (their shade)
      const edge = Math.max(Math.abs(x), Math.abs(z)) / m.half;
      if (edge > 0.82) k -= (edge - 0.82) * 0.8;
      cols[i * 3] = k; cols[i * 3 + 1] = k; cols[i * 3 + 2] = k;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    const gm = std(groundTex(A.ground, A.groundCol[0], A.groundCol[1]), { rough: A.ground === "metal" || A.ground === "gold" ? 0.45 : 0.95, metal: A.ground === "metal" ? 0.2 : 0 });
    add(g, gm, false, true);
    const far = new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2);
    const fuv = far.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 150, fuv.getY(i) * 150);
    const fm = std(groundTex(A.ground, A.groundCol[0], A.groundCol[1]), { vc: false });
    (fm as THREE.MeshStandardMaterial).color.set(mix(A.groundCol[1], A.backCol, 0.35));
    const fo = add(far, fm, false, false); fo.position.y = -0.03;
  }
  return { group, disposables, lights };
}
