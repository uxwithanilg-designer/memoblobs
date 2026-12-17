// Grinjack: turns a floor into the halls you walk. Floors, ceilings, walls with baseboards and crown trim, doorways
// with their frames, pillars and the ceiling lamps all go into one mesh with the lamp light baked into every vertex
// (walls cast it back, corners and skirting get darker); the lamps' own brightness lives in a small texture the game
// rewrites every frame, so each one hums, flickers, dies in a blackout and stutters when Grinjack walks under it. It
// also places the props, lays the water in the pools and sewers, hangs a soft halo under each working lamp, answers
// "how bright is it here?" for everything that moves, keeps the collision boxes and draws the floor plan for the map.
import * as THREE from "three";
import { CELL, E_DOOR, PROP_INFO, blocked, cellOf, edgeOf, hi, solid, vi, type Floor } from "./maze";
import { LAMP_COLS, haloMat, instMat, levelMat, levelU, waterMat, type LevelU, type LightU } from "./mat";
import { propModel } from "./models";
import { Pool } from "./pool";
import { glowTex } from "./kit";
import { hash2 } from "./rng";
import type { PropKind } from "./levels";

const T = 0.2, DOOR_W = 1.7, DOOR_H = 2.35;
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

class GB {
  pos: number[] = []; nor: number[] = []; surf: number[] = []; light: number[] = []; lamp: number[] = []; idx: number[] = []; n = 0;
  constructor(private bake: (x: number, y: number, z: number, nx: number, ny: number, nz: number, surf: number, out: number[]) => void) {}
  private o = [0, 0, 0, 0, 0, 0];
  /** a grid of nu x nv quads from origin o along u and v, facing n */
  quad(ox: number, oy: number, oz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, nu: number, nv: number, nx: number, ny: number, nz: number, surf: number, lampId = -1) {
    const base = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, b = j / nv, x = ox + ux * a + vx * b, y = oy + uy * a + vy * b, z = oz + uz * a + vz * b;
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.surf.push(surf);
      if (lampId >= 0) { this.light.push(0, 0, 0, 1); this.lamp.push(lampId, -1); }
      else { const o = this.o; this.bake(x, y, z, nx, ny, nz, surf, o); this.light.push(o[0], o[1], o[2], o[3]); this.lamp.push(o[4], o[5]); }
      this.n++;
    }
    // wind the triangles so they face along n
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, flip = cx * nx + cy * ny + cz * nz < 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (!flip) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d);
    }
  }
  /** an axis-aligned box (all six faces, or just the ones asked for) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, surf: number, faces = 63, nu = 1, nv = 1, lampId = -1) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (faces & 1) this.quad(x0, y0, z1, w, 0, 0, 0, h, 0, nu, nv, 0, 0, 1, surf, lampId); // +z
    if (faces & 2) this.quad(x1, y0, z0, -w, 0, 0, 0, h, 0, nu, nv, 0, 0, -1, surf, lampId); // -z
    if (faces & 4) this.quad(x1, y0, z1, 0, 0, -d, 0, h, 0, nu, nv, 1, 0, 0, surf, lampId); // +x
    if (faces & 8) this.quad(x0, y0, z0, 0, 0, d, 0, h, 0, nu, nv, -1, 0, 0, surf, lampId); // -x
    if (faces & 16) this.quad(x0, y1, z0, w, 0, 0, 0, 0, d, 1, 1, 0, 1, 0, surf, lampId); // top
    if (faces & 32) this.quad(x0, y0, z0, w, 0, 0, 0, 0, d, 1, 1, 0, -1, 0, surf, lampId); // bottom
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("aSurf", new THREE.Float32BufferAttribute(this.surf, 1));
    g.setAttribute("aLight", new THREE.Float32BufferAttribute(this.light, 4));
    g.setAttribute("aLamp", new THREE.Float32BufferAttribute(this.lamp, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export class World {
  readonly root = new THREE.Group();
  readonly U: LevelU = levelU();
  readonly L: LightU;
  f!: Floor; H = 3;
  private mesh: THREE.Mesh | null = null; private mat: THREE.Material; private halo: THREE.Mesh | null = null; private haloMatI: THREE.ShaderMaterial; private water: THREE.Mesh | null = null; private waterM: THREE.ShaderMaterial | null = null;
  readonly pmat: THREE.Material; private pools = new Map<PropKind, Pool>();
  // lamps
  nLamps = 0; lampX = new Float32Array(0); lampZ = new Float32Array(0); lampBase = new Float32Array(0); private lampV = new Float32Array(0); private flick = new Float32Array(0); private flickT = new Float32Array(0);
  power = 1; powerTarget = 1;
  // light at cell centres: the strongest lamp, its weight and the rest
  private cLamp = new Int16Array(0); private cW = new Float32Array(0); private cRest = new Float32Array(0);
  private vis = new Int8Array(0);
  // collision: per cell, a run of boxes (x0, z0, x1, z1) and circles (x, z, r)
  private boxes = new Float32Array(0); private bStart = new Int32Array(0); private circles = new Float32Array(0); private cStart = new Int32Array(0);
  mapCanvas: HTMLCanvasElement | null = null; mapScale = 6;

  constructor(private low: boolean) {
    this.L = { uLampC: this.U.uLampC, uAmbient: this.U.uAmbient, uTime: this.U.uTime };
    this.mat = levelMat(this.U); this.pmat = instMat(this.L); this.haloMatI = haloMat(this.U, glowTex());
  }

  build(f: Floor) {
    this.clear(); this.f = f;
    const lv = f.spec.level, U = this.U, H = (this.H = f.arena ? Math.max(lv.height, 7.6) : lv.height);
    U.uWallA.value.set(lv.wall); U.uWallB.value.set(lv.wall2); U.uTrim.value.set(lv.trim); U.uFloorA.value.set(lv.floor); U.uFloorB.value.set(lv.floor2); U.uCeil.value.set(lv.ceil);
    U.uWallPat.value = lv.wallPat; U.uFloorPat.value = lv.floorPat; U.uCeilPat.value = lv.ceilPat; U.uH.value = H; U.uSeed.value = (f.spec.seed % 1000) * 0.137;
    U.uLampC.value.set(lv.lamp); U.uAmbient.value.set(lv.fog).multiplyScalar(lv.ambient * 0.9).add(new THREE.Color(lv.lamp).multiplyScalar(lv.ambient * 0.12));
    const n = f.lamps.length / 2; this.nLamps = n;
    this.lampX = new Float32Array(n); this.lampZ = new Float32Array(n); this.lampBase = new Float32Array(n); this.lampV = new Float32Array(n); this.flick = new Float32Array(n); this.flickT = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.lampX[i] = f.lamps[i * 2]; this.lampZ[i] = f.lamps[i * 2 + 1]; this.lampBase[i] = f.lampOn[i] ? lv.bright : 0; this.lampV[i] = this.lampBase[i]; this.flick[i] = f.lampFlick[i]; }
    const rows = Math.max(1, Math.ceil(n / LAMP_COLS)); U.uLampRows.value = rows;
    if (U.uLampTex.value.image.height !== rows) { U.uLampTex.value.dispose(); const t = new THREE.DataTexture(new Uint8Array(LAMP_COLS * rows * 4), LAMP_COLS, rows, THREE.RGBAFormat); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; U.uLampTex.value = t; }
    this.writeLamps();
    // lamps by cell, and which cells each lamp can see (worked out lazily)
    const cells = f.w * f.h; this.vis = new Int8Array(n * cells).fill(-1);
    const byCell: number[][] = Array.from({ length: cells }, () => []);
    for (let i = 0; i < n; i++) byCell[cellOf(this.lampZ[i]) * f.w + cellOf(this.lampX[i])].push(i);
    const R = 11, RC = Math.ceil(R / CELL);
    const seeCell = (li: number, ci: number) => {
      const k = li * cells + ci; let v = this.vis[k];
      if (v < 0) { v = blocked(f, this.lampX[li], this.lampZ[li], (ci % f.w + 0.5) * CELL, (((ci / f.w) | 0) + 0.5) * CELL) ? 0 : 1; this.vis[k] = v; }
      return v;
    };
    const lampY = H - 0.06;
    const wallD = (x: number, z: number) => {
      const cx = Math.min(f.w - 1, Math.max(0, cellOf(x))), cz = Math.min(f.h - 1, Math.max(0, cellOf(z))), fx = x - cx * CELL, fz = z - cz * CELL;
      let d = 9;
      if (solid(edgeOf(f, cx, cz, 3))) d = Math.min(d, fx); if (solid(edgeOf(f, cx, cz, 1))) d = Math.min(d, CELL - fx);
      if (solid(edgeOf(f, cx, cz, 0))) d = Math.min(d, fz); if (solid(edgeOf(f, cx, cz, 2))) d = Math.min(d, CELL - fz);
      return d;
    };
    const bake = (x: number, y: number, z: number, nx: number, ny: number, nz: number, surf: number, out: number[]) => {
      const px = x + nx * 0.06, pz = z + nz * 0.06, cx = Math.min(f.w - 1, Math.max(0, cellOf(px))), cz = Math.min(f.h - 1, Math.max(0, cellOf(pz))), ci = cz * f.w + cx;
      let b1 = 0, i1 = -1, b2 = 0, i2 = -1, rest = 0;
      for (let dz = -RC; dz <= RC; dz++) for (let dx = -RC; dx <= RC; dx++) {
        const qx = cx + dx, qz = cz + dz; if (qx < 0 || qz < 0 || qx >= f.w || qz >= f.h) continue;
        for (const li of byCell[qz * f.w + qx]) {
          const lx = this.lampX[li] - x, ly = lampY - y, lz = this.lampZ[li] - z, d = Math.hypot(lx, ly, lz);
          if (d > R) continue;
          let wrap: number;
          if (ny < -0.5) wrap = 0.32; else { const ndl = (lx * nx + ly * ny + lz * nz) / Math.max(0.001, d); wrap = 0.22 + 0.78 * Math.max(0, ndl); }
          let c = (lv.bright * wrap) / (1 + 0.085 * d * d) * (1 - smooth(R * 0.55, R, d));
          if (c < 0.004) continue;
          if (!seeCell(li, ci)) c *= 0.06;
          if (c > b1) { b2 = b1; i2 = i1; b1 = c; i1 = li; } else if (c > b2) { b2 = c; i2 = li; } else rest += c;
        }
      }
      const base = (lv.bright || 1);
      let ao = 1;
      if (surf === 0 || surf === 2) ao = 0.5 + 0.5 * smooth(0, surf === 0 ? 1.0 : 0.7, wallD(x, z));
      else if (surf === 1 || surf === 7) ao = (0.5 + 0.5 * smooth(0, 1.0, y)) * (1 - 0.25 * smooth(H - 0.6, H, y));
      const k = ao;
      out[0] = (b1 / base) * k; out[1] = (b2 / base) * k; out[2] = rest * k; out[3] = ao; out[4] = i1; out[5] = i2;
    };
    const G = new GB(bake);
    const W = f.w * CELL, D = f.h * CELL, noCeil = lv.ceilPat === 3;
    // floors and ceilings, cell by cell (4 x 4 per cell so the light pools stay round)
    const sub = this.low ? 3 : 4;
    for (let cz = 0; cz < f.h; cz++) for (let cx = 0; cx < f.w; cx++) {
      const x0 = cx * CELL, z0 = cz * CELL;
      G.quad(x0, 0, z0, CELL, 0, 0, 0, 0, CELL, sub, sub, 0, 1, 0, 0);
      if (!noCeil) G.quad(x0, H, z0, CELL, 0, 0, 0, 0, CELL, sub, sub, 0, -1, 0, 2);
    }
    // walls: every solid edge, both faces, with skirting and crown strips; doorways leave a gap with a frame
    const wallSeg = (vertical: boolean, X: number, a0: number, a1: number, door: boolean) => {
      const nu = this.low ? 2 : 4, nv = this.low ? 2 : 3;
      const run = (b0: number, b1: number, y0: number, y1: number, uSub: number, vSub: number) => {
        const L = b1 - b0; if (L <= 0.01) return;
        if (vertical) {
          G.quad(X + T / 2, y0, b0, 0, 0, L, 0, y1 - y0, 0, uSub, vSub, 1, 0, 0, 1);
          G.quad(X - T / 2, y0, b0, 0, 0, L, 0, y1 - y0, 0, uSub, vSub, -1, 0, 0, 1);
        } else {
          G.quad(b0, y0, X + T / 2, L, 0, 0, 0, y1 - y0, 0, uSub, vSub, 0, 0, 1, 1);
          G.quad(b0, y0, X - T / 2, L, 0, 0, 0, y1 - y0, 0, uSub, vSub, 0, 0, -1, 1);
        }
      };
      const lo = a0 - T / 2, hiA = a1 + T / 2;
      if (!door) { run(lo, hiA, 0, H, nu, nv); }
      else {
        const m0 = (a0 + a1) / 2 - DOOR_W / 2, m1 = (a0 + a1) / 2 + DOOR_W / 2;
        run(lo, m0, 0, H, 1, nv); run(m1, hiA, 0, H, 1, nv); run(m0, m1, DOOR_H, H, 1, 1);
        // the frame: two jambs and a header, a little proud of the wall
        const fw = 0.08, fp = 0.04;
        if (vertical) {
          G.box(X - T / 2 - fp, 0, m0 - fw, X + T / 2 + fp, DOOR_H + fw, m0, 4, 4 | 8 | 1 | 2);
          G.box(X - T / 2 - fp, 0, m1, X + T / 2 + fp, DOOR_H + fw, m1 + fw, 4, 4 | 8 | 1 | 2);
          G.box(X - T / 2 - fp, DOOR_H, m0, X + T / 2 + fp, DOOR_H + fw, m1, 4, 4 | 8 | 32);
          G.box(X - T / 2, 0, m0, X + T / 2, DOOR_H, m0 + 0.001, 4, 1);
          G.box(X - T / 2, 0, m1 - 0.001, X + T / 2, DOOR_H, m1, 4, 2);
        } else {
          G.box(m0 - fw, 0, X - T / 2 - fp, m0, DOOR_H + fw, X + T / 2 + fp, 4, 1 | 2 | 4 | 8);
          G.box(m1, 0, X - T / 2 - fp, m1 + fw, DOOR_H + fw, X + T / 2 + fp, 4, 1 | 2 | 4 | 8);
          G.box(m0, DOOR_H, X - T / 2 - fp, m1, DOOR_H + fw, X + T / 2 + fp, 4, 1 | 2 | 32);
        }
      }
      // skirting (a few cm proud) and crown trim on both faces, and the wall's top for the crane shots
      const sk = 0.13, sp = 0.025;
      const strip = (b0: number, b1: number, y0: number, y1: number, p: number) => {
        if (b1 - b0 < 0.02) return;
        if (vertical) { G.box(X + T / 2, y0, b0, X + T / 2 + p, y1, b1, 3, 4 | 16); G.box(X - T / 2 - p, y0, b0, X - T / 2, y1, b1, 3, 8 | 16); }
        else { G.box(b0, y0, X + T / 2, b1, y1, X + T / 2 + p, 3, 1 | 16); G.box(b0, y0, X - T / 2 - p, b1, y1, X - T / 2, 3, 2 | 16); }
      };
      if (!door) strip(lo, hiA, 0, sk, sp);
      else { const m0 = (a0 + a1) / 2 - DOOR_W / 2, m1 = (a0 + a1) / 2 + DOOR_W / 2; strip(lo, m0 - 0.08, 0, sk, sp); strip(m1 + 0.08, hiA, 0, sk, sp); }
      if (!noCeil) strip(lo, hiA, H - 0.09, H, 0.04);
      if (vertical) G.quad(X - T / 2, H, lo, T, 0, 0, 0, 0, hiA - lo, 1, 1, 0, 1, 0, 3); else G.quad(lo, H, X - T / 2, hiA - lo, 0, 0, 0, 0, T, 1, 1, 0, 1, 0, 3);
    };
    for (let z = 0; z < f.h; z++) for (let x = 0; x <= f.w; x++) {
      const t = f.vE[vi(f, x, z)]; if (!(solid(t) || t === E_DOOR)) continue;
      wallSeg(true, x * CELL, z * CELL, (z + 1) * CELL, t !== 1);
    }
    for (let z = 0; z <= f.h; z++) for (let x = 0; x < f.w; x++) {
      const t = f.hE[hi(f, x, z)]; if (!(solid(t) || t === E_DOOR)) continue;
      wallSeg(false, z * CELL, x * CELL, (x + 1) * CELL, t !== 1);
    }
    // pillars
    for (let i = 0; i < f.pillars.length; i += 2) {
      const px = f.pillars[i], pz = f.pillars[i + 1], r = 0.32;
      G.box(px - r, 0, pz - r, px + r, H, pz + r, 7, 15, 1, this.low ? 2 : 3);
      G.box(px - r - 0.03, 0, pz - r - 0.03, px + r + 0.03, 0.14, pz + r + 0.03, 3, 31);
    }
    // ceiling lamps: a fluorescent panel in a housing
    for (let i = 0; i < n; i++) {
      const lx = this.lampX[i], lz = this.lampZ[i], rot = hash2(i, 7) < 0.5, hw = rot ? 0.34 : 0.68, hd = rot ? 0.68 : 0.34;
      const y1 = noCeil ? H : H - 0.005;
      G.box(lx - hw - 0.05, y1 - 0.07, lz - hd - 0.05, lx + hw + 0.05, y1, lz + hd + 0.05, 6, 15 | 32);
      G.box(lx - hw, y1 - 0.075, lz - hd, lx + hw, y1 - 0.07, lz + hd, 5, 32, 1, 1, i);
    }
    this.mesh = new THREE.Mesh(G.build(), this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.root.add(this.mesh);
    // halos under the working lamps
    {
      const ig = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1);
      ig.index = base.index; ig.setAttribute("position", base.attributes.position); ig.setAttribute("uv", base.attributes.uv);
      const P: number[] = [], I: number[] = [], S: number[] = [];
      for (let i = 0; i < n; i++) { if (!f.lampOn[i]) continue; P.push(this.lampX[i], H - 0.25, this.lampZ[i]); I.push(i); S.push(2.4); }
      ig.setAttribute("iPos", new THREE.InstancedBufferAttribute(new Float32Array(P), 3)); ig.setAttribute("iLamp", new THREE.InstancedBufferAttribute(new Float32Array(I), 1)); ig.setAttribute("iSize", new THREE.InstancedBufferAttribute(new Float32Array(S), 1));
      ig.instanceCount = I.length;
      this.halo = new THREE.Mesh(ig, this.haloMatI); this.halo.frustumCulled = false; this.halo.renderOrder = 7; this.root.add(this.halo);
    }
    // water
    if (lv.water > 0) {
      this.waterM = waterMat(this.L, new THREE.Color(lv.waterColor));
      const wg = new THREE.PlaneGeometry(W, D, 1, 1); wg.rotateX(-Math.PI / 2); wg.translate(W / 2, lv.water, D / 2);
      this.water = new THREE.Mesh(wg, this.waterM); this.water.renderOrder = 4; this.root.add(this.water);
    }
    // light at the cell centres, for things that move
    this.cLamp = new Int16Array(cells).fill(-1); this.cW = new Float32Array(cells); this.cRest = new Float32Array(cells);
    const tmp = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < cells; i++) {
      bake(((i % f.w) + 0.5) * CELL, 1.1, (((i / f.w) | 0) + 0.5) * CELL, 0, 1, 0, 9, tmp);
      this.cLamp[i] = tmp[4]; this.cW[i] = tmp[0] * 1.6; this.cRest[i] = (tmp[1] + tmp[2]) * 1.4;
    }
    // props
    for (const p of f.props) {
      let pool = this.pools.get(p.kind);
      if (!pool) { const count = f.props.filter((q) => q.kind === p.kind).length; pool = new Pool(propModel(p.kind, this.low), this.pmat, count, false); this.pools.set(p.kind, pool); this.root.add(pool.mesh); }
      const i = pool.take(); const h = hash2(Math.round(p.x * 10), Math.round(p.z * 10));
      pool.place(i, p.x, 0, p.z, p.ry, 0, 0, p.s);
      const pal = [lv.trim, lv.wall2, lv.floor2, "#d8d8d0", lv.bossColor];
      pool.paint(i, pal[Math.floor(h * pal.length) % pal.length], pal[Math.floor(h * 7) % pal.length]);
      pool.effects(i, 0, this.lightAt(p.x, p.z) * 0.9 + 0.15, 0, 0);
    }
    for (const pool of this.pools.values()) pool.commit();
    this.buildColliders();
    this.buildMap();
  }

  private writeLamps() {
    const d = this.U.uLampTex.value.image.data as unknown as Uint8Array;
    for (let i = 0; i < this.nLamps; i++) d[i * 4] = Math.max(0, Math.min(255, Math.round(this.lampV[i] * 127.5)));
    this.U.uLampTex.value.needsUpdate = true;
  }
  /** the lamps' live brightness: hum, flicker, blackouts, and a stutter wherever Grinjack is */
  update(dt: number, t: number, gx: number, gz: number, grinOn: boolean, panic: number) {
    this.U.uTime.value = t;
    this.power += (this.powerTarget - this.power) * Math.min(1, dt * (this.powerTarget > this.power ? 1.6 : 4));
    this.U.uPower.value = this.power;
    for (let i = 0; i < this.nLamps; i++) {
      const b = this.lampBase[i]; if (b <= 0) { this.lampV[i] = 0; continue; }
      let v = b * this.power;
      if (this.flick[i] || panic > 0) {
        this.flickT[i] -= dt;
        if (this.flickT[i] < 0) this.flickT[i] = Math.random() * (this.flick[i] ? 3 : 6);
        if (this.flickT[i] < 0.18) v *= 0.15 + 0.85 * (Math.sin(t * 60 + i) > 0.3 ? 1 : 0);
      }
      if (grinOn) {
        const d = Math.hypot(this.lampX[i] - gx, this.lampZ[i] - gz);
        if (d < 9) v *= 1 - (1 - d / 9) * (0.5 + 0.5 * Math.sin(t * 37 + i * 3)) * 0.85;
      }
      v *= 0.97 + 0.03 * Math.sin(t * 7 + i * 1.7);
      this.lampV[i] = v;
    }
    this.writeLamps();
  }
  /** a light-up flash at a spot (a flare, a bomb): the lamps nearby surge */
  surge(x: number, z: number, r: number) { for (let i = 0; i < this.nLamps; i++) if (Math.hypot(this.lampX[i] - x, this.lampZ[i] - z) < r && this.lampBase[i] > 0) this.flickT[i] = 0.1; }
  /** how bright it is at a spot (0 dark .. ~1.5 under a lamp), from the cell-centre light blended between cells */
  lightAt(x: number, z: number) {
    const f = this.f; if (!f) return 1;
    const gx = x / CELL - 0.5, gz = z / CELL - 0.5, x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
    const at = (cx: number, cz: number) => {
      cx = Math.min(f.w - 1, Math.max(0, cx)); cz = Math.min(f.h - 1, Math.max(0, cz)); const i = cz * f.w + cx, l = this.cLamp[i];
      return (l >= 0 ? this.cW[i] * this.lampV[l] : 0) + this.cRest[i] * this.power;
    };
    return (at(x0, z0) * (1 - fx) + at(x0 + 1, z0) * fx) * (1 - fz) + (at(x0, z0 + 1) * (1 - fx) + at(x0 + 1, z0 + 1) * fx) * fz;
  }

  // ---------------------------------------------------------------- collision
  private buildColliders() {
    const f = this.f, cells = f.w * f.h, B: number[][] = Array.from({ length: cells }, () => []), C: number[][] = Array.from({ length: cells }, () => []);
    const addBox = (x0: number, z0: number, x1: number, z1: number) => {
      const a = Math.max(0, cellOf(x0 - 0.01)), b = Math.min(f.w - 1, cellOf(x1 + 0.01)), c = Math.max(0, cellOf(z0 - 0.01)), d = Math.min(f.h - 1, cellOf(z1 + 0.01));
      for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) B[z * f.w + x].push(x0, z0, x1, z1);
    };
    const seg = (vertical: boolean, X: number, a0: number, a1: number, door: boolean) => {
      const lo = a0 - T / 2, hiA = a1 + T / 2, m0 = (a0 + a1) / 2 - DOOR_W / 2, m1 = (a0 + a1) / 2 + DOOR_W / 2;
      const put = (b0: number, b1: number) => { if (vertical) addBox(X - T / 2, b0, X + T / 2, b1); else addBox(b0, X - T / 2, b1, X + T / 2); };
      if (!door) put(lo, hiA); else { put(lo, m0); put(m1, hiA); }
    };
    for (let z = 0; z < f.h; z++) for (let x = 0; x <= f.w; x++) { const t = f.vE[vi(f, x, z)]; if (solid(t) || t === E_DOOR) seg(true, x * CELL, z * CELL, (z + 1) * CELL, t === E_DOOR); }
    for (let z = 0; z <= f.h; z++) for (let x = 0; x < f.w; x++) { const t = f.hE[hi(f, x, z)]; if (solid(t) || t === E_DOOR) seg(false, z * CELL, x * CELL, (x + 1) * CELL, t === E_DOOR); }
    for (let i = 0; i < f.pillars.length; i += 2) addBox(f.pillars[i] - 0.34, f.pillars[i + 1] - 0.34, f.pillars[i] + 0.34, f.pillars[i + 1] + 0.34);
    for (const p of f.props) {
      const r = p.r * p.s; if (r <= 0) continue;
      const cx = cellOf(p.x), cz = cellOf(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, z = cz + dz; if (x >= 0 && z >= 0 && x < f.w && z < f.h) C[z * f.w + x].push(p.x, p.z, r); }
    }
    const flat = (L: number[][]) => { const st = new Int32Array(cells + 1); let n = 0; for (let i = 0; i < cells; i++) { st[i] = n; n += L[i].length; } st[cells] = n; const out = new Float32Array(n); let k = 0; for (const l of L) for (const v of l) out[k++] = v; return [out, st] as const; };
    [this.boxes, this.bStart] = flat(B); [this.circles, this.cStart] = flat(C);
  }
  /** pushes a circle at (p.x, p.z) out of every wall, pillar and prop; returns true when it touched something */
  collide(p: { x: number; z: number }, r: number, props = true) {
    const f = this.f; let hit = false;
    const cx = Math.min(f.w - 1, Math.max(0, cellOf(p.x))), cz = Math.min(f.h - 1, Math.max(0, cellOf(p.z))), i = cz * f.w + cx;
    for (let pass = 0; pass < 2; pass++) {
      for (let k = this.bStart[i]; k < this.bStart[i + 1]; k += 4) {
        const x0 = this.boxes[k], z0 = this.boxes[k + 1], x1 = this.boxes[k + 2], z1 = this.boxes[k + 3];
        const qx = Math.max(x0, Math.min(p.x, x1)), qz = Math.max(z0, Math.min(p.z, z1)), dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k2 = (r - d) / d; p.x += dx * k2; p.z += dz * k2; }
        else { // inside the box: out the nearest side
          const l = p.x - x0, rr = x1 - p.x, t = p.z - z0, b = z1 - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = x0 - r; else if (m === rr) p.x = x1 + r; else if (m === t) p.z = z0 - r; else p.z = z1 + r;
        }
      }
      if (props) for (let k = this.cStart[i]; k < this.cStart[i + 1]; k += 3) {
        const dx = p.x - this.circles[k], dz = p.z - this.circles[k + 1], rr = r + this.circles[k + 2], d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), k2 = (rr - d) / d; p.x += dx * k2; p.z += dz * k2; hit = true;
      }
    }
    // never leave the floor
    p.x = Math.min(f.w * CELL - r, Math.max(r, p.x)); p.z = Math.min(f.h * CELL - r, Math.max(r, p.z));
    return hit;
  }

  // ---------------------------------------------------------------- the floor plan for the map
  private buildMap() {
    if (typeof document === "undefined") return;
    const f = this.f, s = this.mapScale, cv = this.mapCanvas ?? document.createElement("canvas");
    cv.width = f.w * CELL * s + 4; cv.height = f.h * CELL * s + 4;
    const c = cv.getContext("2d")!; c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = "rgba(255,255,255,.07)"; c.fillRect(2, 2, f.w * CELL * s, f.h * CELL * s);
    c.strokeStyle = "rgba(255,240,200,.92)"; c.lineWidth = 2.2; c.lineCap = "round";
    c.beginPath();
    for (let z = 0; z < f.h; z++) for (let x = 0; x <= f.w; x++) {
      const t = f.vE[vi(f, x, z)]; if (!(solid(t) || t === E_DOOR)) continue;
      const X = 2 + x * CELL * s, Z0 = 2 + z * CELL * s, Z1 = Z0 + CELL * s;
      if (t === E_DOOR) { const m = (Z0 + Z1) / 2, g = DOOR_W * s * 0.5; c.moveTo(X, Z0); c.lineTo(X, m - g); c.moveTo(X, m + g); c.lineTo(X, Z1); } else { c.moveTo(X, Z0); c.lineTo(X, Z1); }
    }
    for (let z = 0; z <= f.h; z++) for (let x = 0; x < f.w; x++) {
      const t = f.hE[hi(f, x, z)]; if (!(solid(t) || t === E_DOOR)) continue;
      const Z = 2 + z * CELL * s, X0 = 2 + x * CELL * s, X1 = X0 + CELL * s;
      if (t === E_DOOR) { const m = (X0 + X1) / 2, g = DOOR_W * s * 0.5; c.moveTo(X0, Z); c.lineTo(m - g, Z); c.moveTo(m + g, Z); c.lineTo(X1, Z); } else { c.moveTo(X0, Z); c.lineTo(X1, Z); }
    }
    c.stroke();
    c.fillStyle = "rgba(255,240,200,.85)";
    for (let i = 0; i < f.pillars.length; i += 2) c.fillRect(2 + f.pillars[i] * s - 2, 2 + f.pillars[i + 1] * s - 2, 4, 4);
    this.mapCanvas = cv;
  }

  clear() {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); this.mesh = null; }
    if (this.halo) { this.halo.geometry.dispose(); this.halo.removeFromParent(); this.halo = null; }
    if (this.water) { this.water.geometry.dispose(); this.water.removeFromParent(); this.water = null; this.waterM?.dispose(); this.waterM = null; }
    for (const p of this.pools.values()) p.dispose(); this.pools.clear();
  }
  dispose() { this.clear(); this.mat.dispose(); this.pmat.dispose(); this.haloMatI.dispose(); this.U.uLampTex.value.dispose(); }
}
export { PROP_INFO };
