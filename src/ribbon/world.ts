// Ribbon Rush's world for one track: low-poly faceted land that follows the course (the road skims hilltops, crosses
// valleys on pillars and leaps over chasms carved under every jump), lakes and seas (or lava, a sea of clouds, a moon
// plain) out to the horizon, giant shapes on the skyline, trees, rocks and buildings scattered through the land, two or
// three landmarks towering beside the track, the track itself with its gates, light tunnels, flag posts and grandstands,
// the sky, the sun and its shadow following the car, fog and weather.
import * as THREE from "three";
import { farMat, instMat, skyMat, staticMat, terrainMat, trackMat, waterMat, type FarU, type Shared, type SkyU, type TrackU, type WaterU } from "./mat";
import { Pool } from "./pool";
import { farModel, landmarkModel, propModel } from "./props";
import { archModel, cpGateModel, gantryModel, pillarCapModel, pillarModel, pillarFootModel, postModel, standModel } from "./models";
import { buildTrackMeshes, type TrackMeshes } from "./trackmesh";
import { F_SURF, type Track } from "./track";
import { Sprites } from "./fx";
import { dropTex, glowTex } from "./kit";
import type { Light, PropKind, Theme } from "./themes";
import { clamp, fbm, rng, wpick } from "./rng";

const C = (h: string) => new THREE.Color(h);
const tM = new THREE.Matrix4(), tX = new THREE.Vector3(), tY = new THREE.Vector3(), tZ = new THREE.Vector3(), tC = new THREE.Color(), tC2 = new THREE.Color();
const TALL: Partial<Record<PropKind, number>> = { tower: 40, turbine: 28, windmill: 12, neon: 11, antenna: 13, pagoda: 12, pyramid: 10, obelisk: 14, jungle: 10, pine: 8, snowpine: 8, palm: 9, birch: 8, maple: 7, sakura: 7, oak: 6, cactus: 5, house: 8, barn: 8, dome: 6 };

export class World {
  readonly root = new THREE.Group();
  readonly S: Shared; readonly low: boolean;
  tr!: Track; theme!: Theme;
  private tMat: THREE.MeshLambertMaterial; private kMat: THREE.Material; private bMat: THREE.Material; private pMat: THREE.Material; private lMat: THREE.Material;
  private strata = { value: 1 };
  private dry = { value: 0.5 };
  private tu: TrackU = { uRoad: { value: C("#5b6170") }, uRoad2: { value: C("#666c7c") }, uKerbA: { value: C("#ff3b3b") }, uKerbB: { value: C("#ffffff") }, uEdge: { value: C("#ffd23a") }, uBoost: { value: C("#2af0ff") }, uHalf: { value: 8 } };
  private wu: WaterU = { uDeep: { value: C("#1a7fc4") }, uShallow: { value: C("#3fd6d0") }, uSkyC: { value: C("#d6eefc") }, uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() }, uSunC: { value: C("#fff4e0") }, uKind: { value: 0 } };
  private su: SkyU = { uTop: { value: C("#3f8fe8") }, uMid: { value: C("#7dbdf5") }, uHor: { value: C("#d6eefc") }, uSunDir: { value: this.wu.uSunDir.value }, uSunC: { value: C("#fff4e0") }, uClouds: { value: 0.6 }, uCloudC: { value: C("#ffffff") }, uStars: { value: 0 }, uAurora: { value: 0 } };
  private fu: FarU = { uHaze: { value: C("#d6eefc") }, uHazeK: { value: 0.5 }, uSunDir: { value: this.wu.uSunDir.value }, uLight: { value: C("#ffffff") }, uGlowC: { value: C("#ffd890") }, uFade: { value: 1 } };
  private glowC = { value: C("#ffcf7a") }; private lmGlow = { value: C("#ffcf7a") };
  private floor: THREE.Mesh; private skirt: THREE.Mesh; private sky: THREE.Mesh; readonly sun: THREE.DirectionalLight; readonly hemi: THREE.HemisphereLight; readonly fog: THREE.Fog;
  private terrain: THREE.Mesh | null = null; private far: THREE.Mesh | null = null; private top: THREE.Mesh | null = null; private body: THREE.Mesh | null = null;
  private pools: Pool[] = []; private lms: { mesh: THREE.Mesh; spin: THREE.Mesh[]; axis: "y" | "z"; speed: number }[] = [];
  private gates: Pool | null = null; private gateIdx: number[] = []; private gantry: Pool | null = null;
  meshes: TrackMeshes | null = null;
  // the land grid
  private gx0 = 0; private gz0 = 0; private cell = 22; private nx = 2; private nz = 2; private hgt = new Float32Array(4);
  floorY = -10; private hasFloor = true;
  private weather: Sprites; private flakes: Sprites; private wxT = 0; light: Light | null = null;
  constructor(S: Shared, low: boolean, shadows: boolean, shadowSize: number) {
    this.S = S; this.low = low;
    this.tMat = terrainMat(S, this.strata, this.dry);
    this.kMat = trackMat(S, this.tu); (this.kMat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    this.bMat = staticMat(S, this.glowC); (this.bMat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    this.lMat = staticMat(S, this.lmGlow);
    this.pMat = instMat(S, { sway: true });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2), waterMat(S, this.wu));
    this.floor.renderOrder = 2; this.floor.frustumCulled = false;
    this.skirt = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4a8a3a }));
    this.skirt.frustumCulled = false;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 16), skyMat(S, this.su)); this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.fog = new THREE.Fog(0xd6eefc, 300, 2400);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.sun.castShadow = shadows;
    if (shadows) {
      const sc = this.sun.shadow.camera; sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 140;
      this.sun.shadow.mapSize.set(shadowSize, shadowSize); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    }
    this.hemi = new THREE.HemisphereLight(0xbcdcff, 0x5a5a48, 1.1);
    this.root.add(this.floor, this.skirt, this.sun, this.sun.target, this.hemi);
    this.weather = new Sprites(this.root, dropTex(), low ? 260 : 600, false);
    this.flakes = new Sprites(this.root, glowTex(), low ? 260 : 600, false);
  }
  attachSky(scene: THREE.Scene) { scene.add(this.sky); scene.fog = this.fog; }

  // ---------------------------------------------------------------- a new track
  build(tr: Track, theme: Theme) {
    this.clear();
    this.tr = tr; this.theme = theme;
    const th = theme, R = rng(tr.seed + 4242);
    this.tu.uRoad.value.set(th.road); this.tu.uRoad2.value.set(th.road2); this.tu.uKerbA.value.set(th.kerbA); this.tu.uKerbB.value.set(th.kerbB); this.tu.uEdge.value.set(th.edge); this.tu.uHalf.value = tr.half;
    this.tu.uBoost.value.set(th.id === "volcano" || th.id === "canyon" ? "#ffd23a" : "#2af0ff");
    this.glowC.value.set(th.edge); this.lmGlow.value.set(th.id === "volcano" ? "#ff7a2a" : th.id === "neon" ? "#ff4ae0" : "#ffcf7a");
    this.strata.value = th.id === "canyon" ? 1.6 : th.id === "volcano" ? 1.3 : th.id === "alpine" ? 1.1 : 0.8;
    this.dry.value = ({ meadow: 0.75, autumn: 0.85, sakura: 0.45, jungle: 0.3, canyon: 0.5, dunes: 0.55, coast: 0.55, skyland: 0.5, alpine: 0, neon: 0.15, volcano: 0, cosmic: 0 } as Record<string, number>)[th.id] ?? 0.4;
    // the floor: sea, lava, clouds, a lake level, or nothing on the moon
    const kind = th.floor === "lava" ? 1 : th.floor === "clouds" ? 2 : th.floor === "space" ? 3 : 0;
    this.wu.uKind.value = kind; this.wu.uDeep.value.set(th.water[0]); this.wu.uShallow.value.set(th.water[1]);
    const fm = this.floor.material as THREE.ShaderMaterial; fm.transparent = kind === 0 || kind === 2; fm.depthWrite = !fm.transparent; fm.needsUpdate = true;
    this.hasFloor = kind !== 3;
    const deepFloor = th.floor === "sea" || th.floor === "lava" || th.floor === "clouds";
    this.floorY = tr.minY - (deepFloor ? 6 + th.floorDrop * 0.12 : 9);
    this.floor.visible = this.hasFloor; this.floor.position.y = this.floorY;
    (this.skirt.material as THREE.MeshLambertMaterial).color.set(th.floor === "space" ? th.grass2 : th.grass2).multiplyScalar(0.92);
    this.buildLand(tr, th, R, deepFloor);
    this.skirt.position.y = this.edgeY - 0.4; this.skirt.visible = !deepFloor;
    // the track
    const m = buildTrackMeshes(tr, { under: th.under, wall: th.wall }, this.low);
    this.meshes = m;
    this.top = new THREE.Mesh(m.top, this.kMat); this.top.receiveShadow = this.sun.castShadow; this.top.frustumCulled = false;
    this.body = new THREE.Mesh(m.body, this.bMat); this.body.frustumCulled = false;
    this.root.add(this.top, this.body);
    this.furnish(tr, th, m, R);
    this.scatter(tr, th, R);
    this.landmarks(tr, th, R);
    this.buildFar(th, tr, R);
    this.weather.clear(); this.flakes.clear();
  }
  clear() {
    for (const o of [this.terrain, this.top, this.body, this.far]) if (o) { o.geometry.dispose(); o.removeFromParent(); }
    this.terrain = this.top = this.body = this.far = null;
    for (const p of this.pools) p.dispose(); this.pools = [];
    for (const l of this.lms) { l.mesh.geometry.dispose(); l.mesh.removeFromParent(); for (const s of l.spin) s.removeFromParent(); if (l.spin[0]) l.spin[0].geometry.dispose(); }
    this.lms = []; this.gates = null; this.gantry = null; this.gateIdx = [];
  }
  private edgeY = 0;
  /** the land: a base of noise hills pulled toward the track's height near the course, carved under it, chasms under jumps */
  private buildLand(tr: Track, th: Theme, R: () => number, deep: boolean) {
    const margin = this.low ? 560 : 700;
    const x0 = tr.x0 - margin, x1 = tr.x1 + margin, z0 = tr.z0 - margin, z1 = tr.z1 + margin;
    const maxN = this.low ? 84 : 124;
    const cell = Math.max(this.low ? 26 : 20, (Math.max(x1 - x0, z1 - z0)) / (maxN - 1));
    const nx = Math.ceil((x1 - x0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, N = nx * nz;
    this.gx0 = x0; this.gz0 = z0; this.cell = cell; this.nx = nx; this.nz = nz;
    const sumY = new Float32Array(N), sumW = new Float32Array(N), allow = new Float32Array(N).fill(1e9);
    this.dTrack = new Float32Array(N).fill(1e9); this.yTrack = new Float32Array(N).fill(1e9);
    const { P, n, flags, half } = tr;
    const sig = 150, rInf = 330, rCarve = half + 60;
    for (let i = 0; i < n; i += 3) {
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2], gap = !(flags[i] & F_SURF), infl = i % 9 === 0, r = infl ? rInf : rCarve;
      const ix0 = Math.max(0, Math.floor((px - r - x0) / cell)), ix1 = Math.min(nx - 1, Math.ceil((px + r - x0) / cell));
      const iz0 = Math.max(0, Math.floor((pz - r - z0) / cell)), iz1 = Math.min(nz - 1, Math.ceil((pz + r - z0) / cell));
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const v = iz * nx + ix, dx = x0 + ix * cell - px, dz = z0 + iz * cell - pz, d2 = dx * dx + dz * dz;
        if (infl && d2 < rInf * rInf) { const w = Math.exp(-d2 / (sig * sig)); sumY[v] += w * (py - 4); sumW[v] += w; }
        if (d2 < rCarve * rCarve) {
          const d = Math.sqrt(d2);
          const a = gap ? py - 26 - Math.max(0, d - half - 6) * 0.2 : py - 2.4 - Math.max(0, d - half - 2) * 0.42;
          if (a < allow[v]) allow[v] = a;
          if (d < this.dTrack[v]) this.dTrack[v] = d;
          if (d < half + 14 && py < this.yTrack[v]) this.yTrack[v] = py;
        }
      }
    }
    const seed = tr.seed % 9973, hills = th.hills, rough = th.rough;
    const base = deep ? this.floorY - 10 - th.floorDrop * 0.4 : tr.minY - 8;
    this.edgeY = deep ? this.floorY - 20 : base;
    const hgt = new Float32Array(N), col = new Float32Array(N * 3), pos = new Float32Array(N * 3);
    const cG = C(th.grass), cG2 = C(th.grass2), cR = C(th.rock), cP = C(th.peak), cS = C(th.sand);
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const v = iz * nx + ix, wx = x0 + ix * cell, wz = z0 + iz * cell;
      const n1 = fbm(wx * 0.0028, wz * 0.0028, 4, seed), n2 = fbm(wx * 0.011 + 40, wz * 0.011, 2, seed + 3);
      const ridge = 1 - Math.abs(fbm(wx * 0.0019 + 9, wz * 0.0019, 3, seed + 7) * 2 - 1);
      let h = base + (n1 - 0.38) * hills * 1.5 + ridge * ridge * hills * rough * 0.9 + (n2 - 0.5) * 6;
      if (th.floor === "space") h -= Math.max(0, 0.12 - Math.abs(fbm(wx * 0.01, wz * 0.01, 2, seed + 11) - 0.5)) * 60;
      const w = Math.min(1, sumW[v] * 1.4);
      if (w > 0.001) { const g = sumY[v] / Math.max(1e-4, sumW[v]); h = h * (1 - w) + (g + (n1 - 0.45) * hills * 0.55 + (n2 - 0.5) * 4) * w; }
      // fade to the plain at the edges
      const ex = Math.min(ix, nx - 1 - ix) / (nx * 0.12), ez = Math.min(iz, nz - 1 - iz) / (nz * 0.12), e = clamp(Math.min(ex, ez), 0, 1);
      h = this.edgeY + (h - this.edgeY) * (e * e * (3 - 2 * e));
      h = Math.min(h, allow[v]);
      hgt[v] = h; pos[v * 3] = wx; pos[v * 3 + 1] = h; pos[v * 3 + 2] = wz;
    }
    this.hgt = hgt;
    // paint: grass shades, sand at the shore, rock on slopes, snow / peak colour up high
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const v = iz * nx + ix, h = hgt[v];
      const hx = hgt[iz * nx + Math.min(nx - 1, ix + 1)] - hgt[iz * nx + Math.max(0, ix - 1)], hz = hgt[Math.min(nz - 1, iz + 1) * nx + ix] - hgt[Math.max(0, iz - 1) * nx + ix];
      const slope = Math.hypot(hx, hz) / (2 * cell);
      const n = fbm(pos[v * 3] * 0.02, pos[v * 3 + 2] * 0.02, 2, seed + 5);
      tC.copy(cG).lerp(cG2, clamp(n * 1.4 - 0.2, 0, 1));
      if (this.hasFloor && h < this.floorY + 2.2) tC.lerp(cS, clamp((this.floorY + 2.2 - h) / 2.2, 0, 1));
      tC.lerp(cR, clamp((slope - 0.45) * 2.2, 0, 1));
      const peakH = tr.maxY + 10 + (1 - rough) * 20;
      tC.lerp(cP, clamp((h - peakH) / 22, 0, 1) * (th.peak === th.grass ? 0 : 1));
      col[v * 3] = tC.r; col[v * 3 + 1] = tC.g; col[v * 3 + 2] = tC.b;
    }
    const idx: number[] = [];
    for (let iz = 0; iz < nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix, b = a + 1, c = a + nx, d = c + 1;
      if ((ix + iz) % 2) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeVertexNormals(); g.computeBoundingSphere();
    this.terrain = new THREE.Mesh(g, this.tMat); this.terrain.frustumCulled = false;
    this.root.add(this.terrain);
  }
  private dTrack = new Float32Array(1); private yTrack = new Float32Array(1);
  /** land height (bilinear) at a point; the floor if below it */
  groundAt(x: number, z: number) {
    const fx = (x - this.gx0) / this.cell, fz = (z - this.gz0) / this.cell;
    if (fx < 0 || fz < 0 || fx >= this.nx - 1 || fz >= this.nz - 1) return Math.max(this.edgeY, this.hasFloor ? this.floorY : -1e9);
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, w = fz - iz, n = this.nx, H = this.hgt;
    const h = H[iz * n + ix] * (1 - u) * (1 - w) + H[iz * n + ix + 1] * u * (1 - w) + H[(iz + 1) * n + ix] * (1 - u) * w + H[(iz + 1) * n + ix + 1] * u * w;
    return this.hasFloor ? Math.max(h, this.floorY) : h;
  }
  landAt(x: number, z: number) { const fx = (x - this.gx0) / this.cell, fz = (z - this.gz0) / this.cell; if (fx < 0 || fz < 0 || fx >= this.nx - 1 || fz >= this.nz - 1) return this.edgeY; const ix = Math.round(fx), iz = Math.round(fz); return this.hgt[iz * this.nx + ix]; }
  private gridNear(x: number, z: number) { const ix = Math.round((x - this.gx0) / this.cell), iz = Math.round((z - this.gz0) / this.cell); if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return -1; return iz * this.nx + ix; }

  private placeBasis(p: Pool, i: number, x: number, y: number, z: number, ax: THREE.Vector3, ay: THREE.Vector3, az: THREE.Vector3, sx = 1, sy = 1, sz = 1) {
    tM.makeBasis(tX.copy(ax).multiplyScalar(sx), tY.copy(ay).multiplyScalar(sy), tZ.copy(az).multiplyScalar(sz)); tM.setPosition(x, y, z); p.placeM(i, tM);
  }
  /** the frame at sample i as model axes: x = -B (left), y = N, z = T */
  private axes(i: number, flip = false) {
    const { T, N, B } = this.tr, s = flip ? -1 : 1;
    const ax = new THREE.Vector3(-B[i * 3] * s, -B[i * 3 + 1] * s, -B[i * 3 + 2] * s), ay = new THREE.Vector3(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]), az = new THREE.Vector3(T[i * 3] * s, T[i * 3 + 1] * s, T[i * 3 + 2] * s);
    return [ax, ay, az] as const;
  }
  private pool(geo: THREE.BufferGeometry, cap: number, mat = this.pMat) { const p = new Pool(geo, mat, Math.max(1, cap)); this.pools.push(p); this.root.add(p.mesh); return p; }
  private furnish(tr: Track, th: Theme, m: TrackMeshes, R: () => number) {
    const { P, N } = tr, W = tr.width;
    // pillars down to the land
    const shaft = this.pool(pillarModel(), m.pillars.length), foot = this.pool(pillarFootModel(), m.pillars.length), capP = this.pool(pillarCapModel(), m.pillars.length);
    // a pillar must never stand on a lower piece of the course that passes underneath
    const CP = 16, cells = new Map<number, number[]>(), ck = (x: number, z: number) => ((Math.floor(x / CP) + 4096) << 13) | (Math.floor(z / CP) + 4096);
    for (let j = 0; j < tr.n; j += 2) { const k = ck(P[j * 3], P[j * 3 + 2]); let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(j); }
    const r2 = (tr.half + 2.5) * (tr.half + 2.5);
    const blocked = (x: number, z: number, top: number, bot: number, i: number) => {
      const ix = Math.floor(x / CP), iz = Math.floor(z / CP);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = cells.get(((ix + a + 4096) << 13) | (iz + b + 4096)); if (!l) continue;
        for (const j of l) {
          if (Math.abs(j - i) < 40) continue;
          const dx = P[j * 3] - x, dz = P[j * 3 + 2] - z, jy = P[j * 3 + 1];
          if (dx * dx + dz * dz < r2 && jy < top - 1 && jy > bot - 6) return true;
        }
      }
      return false;
    };
    for (const i of m.pillars) {
      const x = P[i * 3] - N[i * 3] * 1.5, y = P[i * 3 + 1] - N[i * 3 + 1] * 1.5, z = P[i * 3 + 2] - N[i * 3 + 2] * 1.5;
      const gy = this.groundAt(x, z), h = y - gy;
      if (h < 1.4 || h > 160 || blocked(x, z, y, gy, i)) continue;
      const yaw = Math.atan2(tr.T[i * 3], tr.T[i * 3 + 2]);
      const a = shaft.take(); shaft.place(a, x, y, z, yaw, 0, 0, 1, h + 0.5, 1); shaft.paint(a, th.pillar, th.edge);
      const b = foot.take(); foot.place(b, x, gy, z, yaw); foot.paint(b, "#ffffff", th.edge);
      const c = capP.take(); capP.place(c, x, y, z, yaw); capP.paint(c, th.pillar, th.edge);
    }
    // light tunnels
    if (m.arches.length) {
      const ar = this.pool(archModel(W), m.arches.length);
      for (const i of m.arches) { const [ax, ay, az] = this.axes(i); const k = ar.take(); this.placeBasis(ar, k, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], ax, ay, az); ar.paint(k, th.wall, th.edge); }
    }
    // checkpoint gates and the start / finish gantry
    this.gates = this.pool(cpGateModel(W), tr.cps.length);
    this.gateIdx = tr.cps.map((i) => { const [ax, ay, az] = this.axes(i); const k = this.gates!.take(); this.placeBasis(this.gates!, k, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], ax, ay, az); this.gates!.paint(k, th.wall, th.edge); return k; });
    this.gantry = this.pool(gantryModel(W), 2);
    for (const i of [tr.startS, tr.finishS]) { const [ax, ay, az] = this.axes(i); const k = this.gantry.take(); this.placeBasis(this.gantry, k, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], ax, ay, az); this.gantry.paint(k, i === tr.startS ? "#2a7bff" : "#ff3a5a", th.edge); }
    // flag and lamp posts
    if (m.posts.length) {
      const po = this.pool(postModel(), m.posts.length), crew = th.crewColors;
      for (const s of m.posts) {
        const i = s.i, [ax, ay, az] = this.axes(i, s.side < 0), u = s.side * (tr.half + 1.4);
        const k = po.take(); this.placeBasis(po, k, P[i * 3] + tr.B[i * 3] * u, P[i * 3 + 1] + tr.B[i * 3 + 1] * u, P[i * 3 + 2] + tr.B[i * 3 + 2] * u, ax, ay, az);
        po.paint(k, crew[Math.floor(R() * crew.length)], th.edge); po.effects(k, 0, 1, 0.6, R() * 6);
      }
    }
    // grandstands by the start and the finish, where the land is close under the road
    const st = this.pool(standModel(this.low), 4);
    for (const [i, side] of [[tr.startS + 6, 1], [tr.startS - 18, -1], [tr.finishS - 10, 1], [tr.finishS + 12, -1]] as const) {
      const u = side * (tr.half + 8), x = P[i * 3] + tr.B[i * 3] * u, z = P[i * 3 + 2] + tr.B[i * 3 + 2] * u;
      const gy = this.landAt(x, z), y = P[i * 3 + 1];
      const sy = Math.max(gy, y - 3);
      const fx = -tr.B[i * 3] * side, fz = -tr.B[i * 3 + 2] * side, l = Math.hypot(fx, fz) || 1;
      tZ.set(fx / l, 0, fz / l); tY.set(0, 1, 0); tX.crossVectors(tY, tZ);
      const k = st.take(); tM.makeBasis(tX, tY, tZ); tM.setPosition(x, sy, z); st.placeM(k, tM); st.paint(k, th.kerbA, th.edge);
    }
  }
  /** light a passed checkpoint gate green */
  passGate(n: number) { if (!this.gates || n < 0 || n >= this.gateIdx.length) return; this.gates.paint(this.gateIdx[n], "#2aff8a", "#2aff8a"); this.gates.effects(this.gateIdx[n], 0.6, 2); }
  flashGate(n: number, f: number) { if (!this.gates || n < 0 || n >= this.gateIdx.length) return; this.gates.effects(this.gateIdx[n], f, 2); }
  private scatter(tr: Track, th: Theme, R: () => number) {
    const kinds = th.props.map(([k]) => k), want = new Map<PropKind, number[][]>();
    for (const k of kinds) want.set(k, []);
    const budget = Math.round((this.low ? 950 : 2000) * th.density);
    const nx = this.nx, nz = this.nz, cell = this.cell, half = tr.half;
    let placed = 0;
    /** one prop, if the spot is clear of the track and above the floor */
    const put = (x: number, z: number, k: PropKind, s: number) => {
      const v = this.gridNear(x, z); if (v < 0) return false;
      const d = this.dTrack[v];
      if (d < half + 9) return false;
      const gy = this.landAt(x, z);
      if (this.hasFloor && gy < this.floorY + 0.6) return false;
      const tall = (TALL[k] ?? 4) * s;
      if (d < half + 14 && gy + tall > this.yTrack[v] - 2) return false;
      want.get(k)!.push([x, gy, z, R() * 6.28, s]);
      placed++;
      return true;
    };
    for (let t = 0; t < budget * 5 && placed < budget; t++) {
      const fx = R() * (nx - 1), fz = R() * (nz - 1), x = this.gx0 + fx * cell, z = this.gz0 + fz * cell;
      const v = this.gridNear(x, z); if (v < 0) continue;
      const d = this.dTrack[v];
      // most of the scenery sits where the camera looks: close to the ribbon
      const near = d < 90 ? 1 : d < 200 ? 0.62 : d < 420 ? 0.26 : 0.08;
      if (R() > near) continue;
      const k = wpick(R, th.props);
      if (!put(x, z, k, 0.75 + R() * 0.6)) continue;
      // trees and bushes grow in clumps: a few smaller ones around the first
      const clump = (TALL[k] ?? 4) >= 6 && k !== "tower" && k !== "turbine" && k !== "windmill" && k !== "house" && k !== "barn" && k !== "pagoda" && k !== "pyramid" && k !== "obelisk" && k !== "dome" && k !== "antenna" && k !== "neon";
      if (clump || k === "bush" || k === "flowers" || k === "rock") {
        const m = 2 + Math.floor(R() * (k === "flowers" ? 6 : 4));
        for (let j = 0; j < m && placed < budget; j++) {
          const a = R() * 6.28, r = 3 + R() * (k === "flowers" ? 9 : 12);
          put(x + Math.cos(a) * r, z + Math.sin(a) * r, R() < 0.7 ? k : wpick(R, th.props), 0.55 + R() * 0.5);
        }
      }
    }
    for (const [k, list] of want) {
      if (!list.length) continue;
      const p = this.pool(propModel(k, this.low), list.length);
      const pal = this.propPaint(k, th);
      for (const [x, y, z, ry, s] of list) { const i = p.take(); p.place(i, x, y - 0.2, z, ry, 0, 0, s); const c = pal[Math.floor(R() * pal.length)]; p.paint(i, c[0], c[1]); p.effects(i, 0, 1, k === "palm" || k === "jungle" || k === "sakura" || k === "oak" || k === "maple" || k === "birch" ? 1 : 0.2, R() * 6); }
    }
  }
  private propPaint(k: PropKind, th: Theme): [string, string][] {
    switch (k) {
      case "oak": case "bush": return [[th.grass2, th.grass], ["#4f9a3a", "#6cc24a"], ["#3f8a3a", "#8ad05a"]];
      case "pine": return [["#2f6a3a", "#3f8a4a"], ["#285a32", "#2f6a3a"]];
      case "snowpine": return [["#2f5a4a", "#e8f0f8"], ["#3a6a5a", "#ffffff"]];
      case "palm": return [["#3faa4a", "#6ad05a"], ["#4ab84a", "#8ae06a"]];
      case "sakura": return [["#ffb0d0", "#ffd8e8"], ["#ff90c0", "#ffe0f0"], ["#ffc8e0", "#ffffff"]];
      case "maple": return [["#ff7a2a", "#ffb02a"], ["#e8482a", "#ff8a3a"], ["#ffb02a", "#ffd23a"]];
      case "jungle": return [["#2f8a3a", "#4ab84a"], ["#227a32", "#3a9a3a"]];
      case "birch": return [["#9ad05a", "#c8e070"], ["#ffd23a", "#ffe46a"]];
      case "cactus": return [["#4a9a4a", "#ff6aa8"], ["#3f8a3f", "#ffd23a"]];
      case "flowers": return [["#ff5a8a", "#ffd23a"], ["#b06aff", "#ffffff"], ["#ff8a3a", "#ff3a5a"]];
      case "rock": case "boulder": return [[th.rock, th.peak], [th.rock, th.rock]];
      case "crystal": return [[th.edge, "#ffffff"], [th.kerbA, th.edge]];
      case "basalt": return [["#2a2626", "#3a3434"], ["#342e2e", "#ff6a1a"]];
      case "tower": return [["#2a3048", th.edge], ["#3a4060", th.kerbB], ["#1e2234", th.kerbA]];
      case "neon": return [[th.kerbA, th.edge], [th.kerbB, th.kerbA], [th.edge, "#ffffff"]];
      case "house": return [["#f4e8d8", "#c84a3a"], ["#e8f0f4", "#3a6aa8"], ["#fff4c8", "#5a8a3a"]];
      case "barn": return [["#c83a2a", "#f4f0e8"], ["#a83020", "#ffffff"]];
      case "pagoda": return [["#e8484a", "#3a3a48"], ["#c83a3a", "#2a2a38"]];
      case "lantern": return [["#9a9aa2", "#ffcf7a"]];
      case "windmill": return [["#f4f0e8", "#c84a3a"], ["#e8e0d0", "#3a6aa8"]];
      case "pyramid": case "obelisk": case "ruin": return [[th.sand, th.rock], [th.peak, th.sand]];
      case "dome": case "antenna": return [["#c8d0e0", th.edge], ["#e8ecf4", th.kerbA]];
      case "ice": return [["#d8ecff", "#a8d0f0"]];
      default: return [[th.grass2, th.grass]];
    }
  }
  private landmarks(tr: Track, th: Theme, R: () => number) {
    const list = [...th.landmarks];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    const take = this.low ? 2 : 3;
    const c1 = th.id === "neon" ? "#2a3048" : th.rock, c2 = th.kerbA;
    let made = 0;
    for (const k of list) {
      if (made >= take) break;
      const lm = landmarkModel(k, k === "lighthouse" ? th.kerbA : c1, k === "planetRing" ? th.edge : c2, this.low, tr.seed + made);
      let x = 0, y = 0, z = 0, yaw = 0, ok = false;
      if (k === "planetRing") {
        const a = R() * 6.28, d = 2600; x = Math.sin(a) * d; z = Math.cos(a) * d; y = tr.maxY + 650; yaw = R() * 6; ok = true;
      } else if (k === "arch") {
        // over a calm, low piece of road
        for (let t = 0; t < 60 && !ok; t++) {
          const i = Math.floor(tr.startS + 200 + R() * (tr.finishS - tr.startS - 400));
          if (!(tr.flags[i] & F_SURF) || tr.N[i * 3 + 1] < 0.97 || Math.abs(tr.kLat[i]) > 1 / 200) continue;
          const gy = this.landAt(tr.P[i * 3], tr.P[i * 3 + 2]);
          if (tr.P[i * 3 + 1] - gy > 14) continue;
          x = tr.P[i * 3]; z = tr.P[i * 3 + 2]; y = gy; yaw = Math.atan2(tr.T[i * 3], tr.T[i * 3 + 2]); ok = true;
        }
      } else {
        for (let t = 0; t < 80 && !ok; t++) {
          const i = Math.floor(tr.startS + R() * (tr.finishS - tr.startS));
          const side = R() < 0.5 ? -1 : 1, off = lm.r + tr.half + 40 + R() * 120;
          x = tr.P[i * 3] + tr.B[i * 3] * side * off; z = tr.P[i * 3 + 2] + tr.B[i * 3 + 2] * side * off;
          const v = this.gridNear(x, z); if (v < 0) continue;
          if (this.dTrack[v] < lm.r + tr.half + 20) continue;
          y = this.landAt(x, z); if (this.hasFloor && y < this.floorY) y = this.floorY - 2;
          yaw = Math.atan2(tr.P[i * 3] - x, tr.P[i * 3 + 2] - z); ok = true;
        }
      }
      if (!ok) { lm.geo.dispose(); if (lm.spin) lm.spin.geo.dispose(); continue; }
      const mesh = new THREE.Mesh(lm.geo, this.lMat); mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.frustumCulled = false; this.root.add(mesh);
      const spins: THREE.Mesh[] = [];
      if (lm.spin) {
        const sp = lm.spin, at = k === "windfarm" ? [-45, -15, 15, 45] : [sp.x];
        for (const ox of at) { const sm = new THREE.Mesh(sp.geo, this.lMat); sm.position.set(ox, sp.y, sp.z); sm.rotation.z = Math.random() * 6; mesh.add(sm); spins.push(sm); }
      }
      this.lms.push({ mesh, spin: spins, axis: lm.spin?.axis ?? "z", speed: lm.spin?.speed ?? 0 });
      made++;
    }
  }
  private buildFar(th: Theme, tr: Track, R: () => number) {
    const parts: THREE.BufferGeometry[] = [], n = this.low ? 12 : 18;
    const ext = Math.max(-tr.x0, tr.x1, -tr.z0, tr.z1);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const snow = th.id === "alpine" || th.id === "skyland";
    for (let i = 0; i < n; i++) {
      const g = farModel(th.far, Math.floor(R() * 1e6), th.farColor, th.farColor2, this.low, snow);
      const ang = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.3, rad = ext + 1500 + R() * 700, s = 360 + R() * 420;
      q.setFromEuler(e.set(0, R() * 6.28, 0)); m.compose(v.set(Math.sin(ang) * rad, this.edgeY - 10, Math.cos(ang) * rad), q, sc.set(s * (0.9 + R() * 0.5), s * (0.7 + R() * 0.6), s));
      g.applyMatrix4(m); parts.push(g);
    }
    let count = 0; for (const p of parts) count += p.attributes.position.count;
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
    let o = 0;
    for (const p of parts) {
      const P = p.attributes.position, Nn = p.attributes.normal, Cc = p.attributes.color;
      for (let k = 0; k < P.count; k++) { pos[o * 3] = P.getX(k); pos[o * 3 + 1] = P.getY(k); pos[o * 3 + 2] = P.getZ(k); nor[o * 3] = Nn.getX(k); nor[o * 3 + 1] = Nn.getY(k); nor[o * 3 + 2] = Nn.getZ(k); col[o * 3] = Cc.getX(k); col[o * 3 + 1] = Cc.getY(k); col[o * 3 + 2] = Cc.getZ(k); o++; }
      p.dispose();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.far = new THREE.Mesh(g, farMat(this.S, this.fu)); this.far.frustumCulled = false; this.far.renderOrder = -5;
    this.root.add(this.far);
  }

  // ---------------------------------------------------------------- light, weather, motion
  setLight(L: Light) {
    this.light = L;
    const el = L.sunEl, az = L.sunAz;
    const d = this.wu.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    this.sun.color.set(L.sunC); this.sun.intensity = L.sunI; this.sun.userData.dir = d;
    this.hemi.color.set(L.hemiSky); this.hemi.groundColor.set(L.hemiGround); this.hemi.intensity = L.hemiI;
    const far = clamp(1 / L.fogDensity, 1100, 3600);
    this.fog.color.set(L.fog); this.fog.near = far * 0.14; this.fog.far = far;
    this.su.uTop.value.set(L.sky[0]); this.su.uMid.value.set(L.sky[1]); this.su.uHor.value.set(L.sky[2]);
    this.su.uSunC.value.set(L.sunC).multiplyScalar(L.night > 0.6 ? 0.3 : 1);
    this.su.uStars.value = L.stars; this.su.uAurora.value = L.aurora; this.su.uClouds.value = L.clouds;
    this.su.uCloudC.value.set(L.night > 0.6 ? "#2a3460" : L.clouds > 0.85 ? "#9aa2b4" : "#ffffff").lerp(tC2.set(L.sky[2]), 0.2);
    this.wu.uSkyC.value.set(L.sky[2]); this.wu.uSunC.value.set(L.sunC);
    this.fu.uHaze.value.set(L.fog); this.fu.uHazeK.value = clamp(0.3 + (2400 - far) / 3600, 0.25, 0.8); this.fu.uLight.value.set(L.sunC).lerp(tC2.set(L.hemiSky), 0.5).multiplyScalar(0.6 + L.sunI * 0.15);
    this.fu.uGlowC.value.set(this.lmGlow.value);
    this.S.uNight.value = L.night; this.S.uWet.value = this.theme?.weather === "rain" ? 0.7 : 0;
    (this.skirt.material as THREE.MeshLambertMaterial).color.set(this.theme?.grass2 ?? "#4a8a3a").multiplyScalar(0.9);
  }
  /** keep the sky on the camera and the sun's shadow box on the car */
  follow(cam: THREE.Vector3, fx: number, fy: number, fz: number) {
    this.sky.position.copy(cam);
    const d = (this.sun.userData.dir as THREE.Vector3 | undefined) ?? this.wu.uSunDir.value;
    this.sun.position.set(fx + d.x * 70, fy + d.y * 70, fz + d.z * 70); this.sun.target.position.set(fx, fy, fz); this.sun.target.updateMatrixWorld();
    this.floor.position.x = cam.x; this.floor.position.z = cam.z; this.skirt.position.x = cam.x; this.skirt.position.z = cam.z;
  }
  update(dt: number, cam: THREE.Vector3, vx: number, vy: number, vz: number) {
    for (const l of this.lms) for (const s of l.spin) { if (l.axis === "z") s.rotation.z += l.speed * dt; else s.rotation.y += l.speed * dt; }
    for (const p of this.pools) p.commit();
    // weather around the camera, carried along with the car
    const wx = this.theme?.weather ?? "none";
    if (wx !== "none") {
      this.wxT += dt;
      const rate = this.low ? 60 : 140, n = Math.floor(this.wxT * rate); this.wxT -= n / rate;
      for (let k = 0; k < n; k++) {
        const x = cam.x + vx * 0.6 + (Math.random() - 0.5) * 70, z = cam.z + vz * 0.6 + (Math.random() - 0.5) * 70, y = cam.y + 8 + Math.random() * 26;
        switch (wx) {
          case "rain": this.weather.spawn(x, y, z, vx * 0.2, -38, vz * 0.2, 1.1, 0.12, 0.12, 0xbfd8ff, 0.5, 0, 0, 1.2); break;
          case "snow": this.flakes.spawn(x, y, z, Math.random() * 2 - 1, -3.5, Math.random() * 2 - 1, 5, 0.22, 0.22, 0xffffff, 0.9); break;
          case "ash": this.flakes.spawn(x, y, z, Math.random() * 3 - 1.5, -2.2, Math.random() * 3 - 1.5, 5, 0.2, 0.14, Math.random() < 0.3 ? 0xff7a2a : 0x3a3434, 0.8); break;
          case "petals": this.flakes.spawn(x, y, z, 2 + Math.random() * 2, -2, Math.random() * 2, 6, 0.28, 0.22, 0xffb8d8, 0.95); break;
          case "leaves": this.flakes.spawn(x, y, z, 2 + Math.random() * 2, -2.5, Math.random() * 2, 6, 0.3, 0.24, Math.random() < 0.5 ? 0xff8a2a : 0xffc02a, 0.95); break;
          case "sand": this.flakes.spawn(x, y - 18, z, 9 + Math.random() * 4, 0.3, Math.random() * 2, 2.2, 0.5, 1.4, 0xf0d090, 0.22); break;
          case "sparkle": this.flakes.spawn(x, y - 10, z, 0, 0.6, 0, 2.5, 0.16, 0.05, 0xffffff, 0.8); break;
        }
      }
    }
    this.weather.update(dt); this.flakes.update(dt);
  }
  get weatherKind() { return this.theme?.weather ?? "none"; }
}
