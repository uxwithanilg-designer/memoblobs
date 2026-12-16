// Cliffhanger Coach's world: the land along the road in 64 m tiles (fine near the coach, coarse far away, a few rows
// built per frame so phones never stutter), the road surface in 48 m pieces with its guard rails, bridges, pillars and
// reflector posts, the trees, rocks and towns scattered on the land, the sea / lava / cloud sea (or a valley floor)
// out to the horizon, the giant landmarks on the skyline, the sky, the sun, fog, rain and snow.
import * as THREE from "three";
import { farMat, instMat, roadMat, skyMat, staticMat, terrainMat, waterMat, type FarU, type RoadU, type Shared, type SkyU, type WaterU } from "./mat";
import { Builder } from "./geo";
import { Pool } from "./pool";
import { farModel, propModel } from "./props";
import { Sprites } from "./fx";
import { dropTex, glowTex } from "./kit";
import type { Light, PropKind, Region } from "./regions";
import { DS, EDGE, HW, INFL, Road, roadPt, type TerrainQ } from "./road";
import { clamp, hash2, lerp, pick, rng, wpick } from "./rng";

const TILE = 64, CHUNK = 24;
const TREES = new Set<PropKind>(["pine", "pineSnow", "palm", "maple", "sakura", "broadleaf", "birch", "cypress", "puffTree", "bush", "flowers", "lavender"]);
const BIGS = new Set<PropKind>(["house", "chalet", "barn", "windmill", "lighthouse", "tower", "shrine", "hut", "dome", "antenna", "neonSign"]);

interface Tile { key: string; ix: number; iz: number; step: number; mesh: THREE.Mesh | null; props: number[]; want: number; seen: number; dRoad: number }
interface Job { t: Tile; step: number; n: number; N: number; h: Float32Array; a: Float32Array; w: Float32Array; tw: Float32Array; dr: Float32Array; br: Float32Array; row: number }
interface Chunk { c: number; road: THREE.Mesh; struct: THREE.Mesh | null }

const C = (h: string) => new THREE.Color(h);
const tc = new THREE.Color(), tc2 = new THREE.Color();

export class World {
  readonly root = new THREE.Group();
  readonly S: Shared;
  road!: Road; region!: Region;
  private tiles = new Map<string, Tile>(); private queue: Tile[] = []; private job: Job | null = null;
  private chunks = new Map<number, Chunk>();
  private tMat: THREE.Material; private rMat: THREE.Material; private sMat: THREE.Material; private pMat: THREE.Material;
  private strata = { value: 1 };
  private ru: RoadU = { uAsphalt: { value: C("#3a3f4a") }, uLine: { value: C("#ffd34a") }, uDirt: { value: C("#8a7a5a") }, uHalf: { value: HW } };
  private wu: WaterU = { uDeep: { value: C("#1a7fc4") }, uShallow: { value: C("#3fd6d0") }, uSkyC: { value: C("#d6eefc") }, uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() }, uSunC: { value: C("#fff4e0") }, uKind: { value: 0 } };
  private su: SkyU = { uTop: { value: C("#3f8fe8") }, uMid: { value: C("#7dbdf5") }, uHor: { value: C("#d6eefc") }, uSunDir: { value: this.wu.uSunDir.value }, uSunC: { value: C("#fff4e0") }, uClouds: { value: 0.6 }, uCloudC: { value: C("#ffffff") }, uStars: { value: 0 }, uAurora: { value: 0 } };
  private fu: FarU = { uHaze: { value: C("#d6eefc") }, uHazeK: { value: 0.5 }, uSunDir: { value: this.wu.uSunDir.value }, uLight: { value: C("#ffffff") }, uGlowC: { value: C("#ffd890") }, uFade: { value: 1 } };
  private glowC = { value: C("#ffcf7a") };
  private floor: THREE.Mesh; private sky: THREE.Mesh; private far: THREE.Mesh | null = null; private farGroup = new THREE.Group();
  readonly sun: THREE.DirectionalLight; readonly hemi: THREE.HemisphereLight; readonly fog: THREE.Fog;
  private pools = new Map<PropKind, Pool>(); private kinds: PropKind[] = [];
  private cols: Record<string, THREE.Color> = {};
  private Q: TerrainQ = { h: 0, a: 0, u: 0, wall: 0, town: 0, drop: 0, yq: 0, br: 0, near: false };
  private rp = roadPt(); private needAt = -1e9; private camX = 0; private camZ = 0;
  private idxCache = new Map<number, THREE.BufferAttribute>();
  private rain: Sprites; private wx = 0; private wetT = 0;
  light: Light | null = null;
  constructor(S: Shared, readonly low: boolean, readonly density: number, shadows: boolean, shadowSize: number) {
    this.S = S;
    this.tMat = terrainMat(S, this.strata); (this.tMat as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
    this.rMat = roadMat(S, this.ru); (this.rMat as THREE.MeshLambertMaterial).side = THREE.DoubleSide; this.sMat = staticMat(S, this.glowC); this.pMat = instMat(S, { sway: true });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2), waterMat(S, this.wu));
    this.floor.renderOrder = 2; this.floor.frustumCulled = false; this.floor.receiveShadow = false;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 16), skyMat(S, this.su)); this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.fog = new THREE.Fog(0xd6eefc, 180, 1000);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.sun.castShadow = shadows;
    if (shadows) {
      const sc = this.sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160;
      this.sun.shadow.mapSize.set(shadowSize, shadowSize); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    }
    this.hemi = new THREE.HemisphereLight(0xbcdcff, 0x5a5a48, 1.1);
    this.root.add(this.floor, this.farGroup, this.sun, this.sun.target, this.hemi);
    this.rain = new Sprites(this.root, dropTex(), low ? 300 : 700, false);
  }
  /** the sky follows the camera outside the world group */
  attachSky(scene: THREE.Scene) { scene.add(this.sky); scene.fog = this.fog; }
  // ---------------------------------------------------------------- a new stage
  reset(road: Road) {
    this.clearAll();
    this.road = road; this.region = road.region;
    const rg = this.region;
    this.cols = {
      grass: C(rg.grass), grass2: C(rg.grass2), rock: C(rg.rock), rock2: C(rg.rock2), sand: C(rg.sand), snow: C(rg.snow ?? "#ffffff"), dirt: C(rg.dirt),
      plaza: C(rg.floor === "cloud" ? "#e8e0f0" : "#cfc6b4"), basalt: C("#2a2628"),
    };
    this.ru.uAsphalt.value.set(rg.asphalt); this.ru.uLine.value.set(rg.line); this.ru.uDirt.value.set(rg.dirt);
    const kind = rg.floor === "sea" ? 0 : rg.floor === "lava" ? 1 : rg.floor === "cloud" ? 2 : 3;
    this.wu.uKind.value = kind;
    if (kind === 3) { this.wu.uDeep.value.set(rg.grass); this.wu.uShallow.value.set(rg.grass2); } else { this.wu.uDeep.value.set(rg.water[0]); this.wu.uShallow.value.set(rg.water[1]); }
    const fm = this.floor.material as THREE.ShaderMaterial;
    fm.transparent = kind !== 3 && kind !== 1; fm.depthWrite = kind === 3 || kind === 1; fm.needsUpdate = true;
    this.floor.position.y = kind === 3 ? road.floorY - 1.2 : kind === 2 ? -6 : 0;
    this.strata.value = rg.id === "canyon" ? 1.5 : rg.id === "lava" ? 1.2 : 0.8;
    // the props this region uses
    const want = new Set<PropKind>(rg.props.map(([k]) => k));
    want.add(rg.town); want.add(rg.townAlt); want.add(rg.landmark); want.add("rock");
    if (rg.floor === "sea") want.add(rg.id === "fjord" ? "iceberg" : "sailboat");
    for (const [k, p] of this.pools) if (!want.has(k)) { p.dispose(); this.pools.delete(k); }
    this.kinds = [...want];
    for (const k of this.kinds) if (!this.pools.has(k)) {
      const cap = BIGS.has(k) ? 260 : k === "sailboat" || k === "iceberg" ? 60 : 1500;
      const p = new Pool(propModel(k, this.low), this.pMat, cap, false);
      this.pools.set(k, p); this.root.add(p.mesh);
    }
    this.buildFar();
    this.needAt = -1e9;
  }
  private clearAll() {
    for (const t of this.tiles.values()) this.dropTile(t);
    this.tiles.clear(); this.queue.length = 0; this.job = null;
    for (const c of this.chunks.values()) this.dropChunk(c);
    this.chunks.clear();
    for (const p of this.pools.values()) p.clear();
    this.rain.clear();
  }
  private buildFar() {
    if (this.far) { this.far.geometry.dispose(); this.far.removeFromParent(); this.far = null; }
    const rg = this.region, parts: THREE.BufferGeometry[] = [], R = rng(this.road.seed + 99), n = this.low ? 10 : 16;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const g = farModel(rg.far, Math.floor(R() * 1e6), rg.farColor, rg.farColor2, this.low);
      const ang = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.3, rad = 1900 + R() * 600, s = 280 + R() * 340;
      q.setFromEuler(e.set(0, R() * 6.28, 0)); m.compose(v.set(Math.sin(ang) * rad, -8, Math.cos(ang) * rad), q, sc.set(s * (0.9 + R() * 0.5), s * (0.75 + R() * 0.55), s));
      g.applyMatrix4(m); parts.push(g);
    }
    const merged = mergeAll(parts);
    for (const p of parts) p.dispose();
    this.far = new THREE.Mesh(merged, farMat(this.S, this.fu)); this.far.frustumCulled = false; this.far.renderOrder = -5;
    this.farGroup.add(this.far);
  }
  // ---------------------------------------------------------------- light and weather
  setLight(L: Light, aurora: number) {
    this.light = L;
    const el = L.sunEl, az = L.sunAz + this.road.plan.axis;
    const d = this.wu.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.sun.userData.dir = d;
    this.hemi.color.set(L.hemiSky); this.hemi.groundColor.set(L.hemiGround); this.hemi.intensity = L.hemiI;
    this.fog.color.set(L.fog); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    this.su.uTop.value.set(L.sky[0]); this.su.uMid.value.set(L.sky[1]); this.su.uHor.value.set(L.sky[2]);
    this.su.uSunC.value.set(L.sun).multiplyScalar(L.night > 0.6 ? 0.25 : 1);
    this.su.uStars.value = L.stars; this.su.uAurora.value = aurora;
    this.su.uClouds.value = L.rain > 0 || L.snow > 0 ? 1 : L.night > 0.6 ? 0.35 : 0.6;
    this.su.uCloudC.value.set(L.night > 0.6 ? "#2a3460" : L.rain > 0 ? "#8a92a4" : "#ffffff").lerp(tc.set(L.sky[2]), 0.2);
    this.wu.uSkyC.value.set(L.sky[2]); this.wu.uSunC.value.set(L.sun);
    this.fu.uHaze.value.set(L.fog); this.fu.uHazeK.value = clamp(0.35 + (1000 - L.fogFar) / 1400, 0.3, 0.85); this.fu.uLight.value.set(L.sun).lerp(tc.set(L.hemiSky), 0.5).multiplyScalar(0.6 + L.sunI * 0.15);
    this.S.uNight.value = L.night; this.S.uWet.value = L.rain;
  }
  /** move the sky, floor, horizon and sun with the camera (camera given in world-group coordinates) */
  follow(cam: THREE.Vector3, focusX: number, focusY: number, focusZ: number, origin: THREE.Vector3) {
    this.camX = cam.x; this.camZ = cam.z;
    this.floor.position.x = Math.round(cam.x / 64) * 64; this.floor.position.z = Math.round(cam.z / 64) * 64;
    this.farGroup.position.set(cam.x, 0, cam.z);
    this.sky.position.set(cam.x - origin.x, cam.y, cam.z - origin.z);
    const d = this.wu.uSunDir.value;
    this.sun.position.set(focusX + d.x * 80, focusY + d.y * 80, focusZ + d.z * 80); this.sun.target.position.set(focusX, focusY, focusZ);
  }
  weather(dt: number, cam: THREE.Vector3, fwdX: number, fwdZ: number, speed: number) {
    const L = this.light; if (!L) { this.rain.update(dt); return; }
    this.wetT += dt;
    const rate = (L.rain > 0 ? 260 : L.snow > 0 ? 120 : 0) * (this.low ? 0.45 : 1);
    this.wx += rate * dt;
    while (this.wx >= 1) {
      this.wx--;
      const ax = cam.x + fwdX * 18 + (Math.random() - 0.5) * 50, az = cam.z + fwdZ * 18 + (Math.random() - 0.5) * 50, ay = cam.y + 8 + Math.random() * 14;
      if (L.rain > 0) this.rain.spawn(ax, ay, az, -fwdX * speed * 0.3, -26, -fwdZ * speed * 0.3, 1.0, 0.05, 0.05, 0xc8d8f0, 0.5, 0, 0, 14);
      else this.rain.spawn(ax, ay, az, (Math.random() - 0.5) * 1.5 - fwdX * speed * 0.2, -2.2, (Math.random() - 0.5) * 1.5 - fwdZ * speed * 0.2, 6, 0.16, 0.16, 0xffffff, 0.9, 0, 0, 0);
    }
    this.rain.update(dt);
  }
  // ---------------------------------------------------------------- streaming
  /** keep the tiles, road pieces and props around the coach (s = coach arc length) */
  update(s: number, budgetMs: number) {
    const road = this.road;
    road.ensure(s + 2300, s - 700);
    // road pieces
    const c0 = Math.floor((s - 160) / DS / CHUNK), c1 = Math.floor((s + 980) / DS / CHUNK);
    for (const [c, ch] of this.chunks) if (c < c0 - 1 || c > c1 + 1) { this.dropChunk(ch); this.chunks.delete(c); }
    for (let c = c0; c <= c1; c++) if (!this.chunks.has(c) && c * CHUNK >= road.first && (c + 1) * CHUNK < road.head) this.buildChunk(c);
    // which tiles are needed
    if (Math.abs(s - this.needAt) > 24) { this.needAt = s; this.need(s); }
    // build within the time budget
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
      if (!this.job) {
        const t = this.queue.shift(); if (!t) break;
        if (!this.tiles.has(t.key) || t.want === t.step) continue;
        this.startJob(t);
      }
      if (this.job && this.stepJob(t0, budgetMs)) { this.finishJob(); this.job = null; }
    }
    for (const p of this.pools.values()) p.commit();
  }
  /** build everything near the start at once (behind the stage-start fade) */
  warm(s: number) { this.update(s, 1e9); }
  get busy() { return this.queue.length + (this.job ? 1 : 0); }
  private need(s: number) {
    const road = this.road, rp = this.rp, R = INFL + 20, seen = ++this.stamp;
    for (let ss = Math.max(road.sFirst, s - 280); ss < Math.min(road.sHead, s + 1150); ss += 16) {
      road.at(ss, rp);
      const r = Math.ceil(R / TILE), cx = Math.floor(rp.x / TILE), cz = Math.floor(rp.z / TILE);
      for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
        const tx = (ix + 0.5) * TILE - rp.x, tz = (iz + 0.5) * TILE - rp.z, d = Math.sqrt(tx * tx + tz * tz);
        if (d > R + 45) continue;
        const key = ix + "," + iz;
        let t = this.tiles.get(key);
        if (!t) { t = { key, ix, iz, step: 0, mesh: null, props: [], want: 8, seen, dRoad: d }; this.tiles.set(key, t); }
        if (t.seen !== seen) { t.seen = seen; t.dRoad = d; } else if (d < t.dRoad) t.dRoad = d;
      }
    }
    const lowK = this.low ? 2 : 1;
    for (const [key, t] of this.tiles) {
      if (t.seen !== seen) { this.dropTile(t); this.tiles.delete(key); continue; }
      const tx = (t.ix + 0.5) * TILE - this.camX, tz = (t.iz + 0.5) * TILE - this.camZ, dc = Math.sqrt(tx * tx + tz * tz);
      t.want = Math.min(16, (t.dRoad < 80 && dc < 300 ? 2 : dc < 620 && t.dRoad < 170 ? 4 : 8) * lowK);
      if (t.step === 0 || t.want < t.step || t.want > t.step * 2) if (!this.queue.includes(t)) this.queue.push(t);
    }
    const cx = this.camX, cz = this.camZ;
    const pri = (t: Tile) => { const tx = (t.ix + 0.5) * TILE - cx, tz = (t.iz + 0.5) * TILE - cz; return (t.step === 0 ? 0 : 400) + Math.sqrt(tx * tx + tz * tz) + t.dRoad * 0.5; };
    this.queue.sort((a, b) => pri(a) - pri(b));
  }
  private stamp = 0;
  // ---------------------------------------------------------------- a tile of land
  private startJob(t: Tile) {
    const step = t.want, n = TILE / step + 1, N = n + 2, F = () => new Float32Array(N * N);
    this.job = { t, step, n, N, h: F(), a: F(), w: F(), tw: F(), dr: F(), br: F(), row: 0 };
    const x0 = t.ix * TILE, z0 = t.iz * TILE;
    this.road.prepare(x0 - step, z0 - step, x0 + TILE + step, z0 + TILE + step);
  }
  private stepJob(t0: number, budget: number) {
    const j = this.job!, road = this.road, Q = this.Q, x0 = j.t.ix * TILE - j.step, z0 = j.t.iz * TILE - j.step;
    road.prepare(x0, z0, x0 + TILE + j.step * 2, z0 + TILE + j.step * 2);
    while (j.row < j.N) {
      const r = j.row, z = z0 + r * j.step;
      for (let c = 0; c < j.N; c++) {
        road.terrain(x0 + c * j.step, z, Q);
        const k = r * j.N + c;
        j.h[k] = Q.h; j.a[k] = Q.a; j.w[k] = Q.wall; j.tw[k] = Q.town; j.dr[k] = Q.drop; j.br[k] = Q.br;
      }
      j.row++;
      if (performance.now() - t0 > budget) return j.row >= j.N;
    }
    return true;
  }
  private finishJob() {
    const j = this.job!, t = j.t, { n, N, step } = j, rg = this.region, cl = this.cols, seed = this.road.seed;
    const sea = rg.floor === "sea", lava = rg.floor === "lava";
    const nv = n * n + 4 * n;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const x0 = t.ix * TILE, z0 = t.iz * TILE;
    const H = (c: number, r: number) => j.h[(r + 1) * N + (c + 1)];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const v = r * n + c, k = (r + 1) * N + (c + 1), h = j.h[k];
      pos[v * 3] = c * step; pos[v * 3 + 1] = h; pos[v * 3 + 2] = r * step;
      let nx = H(c - 1, r) - H(c + 1, r), ny = 2 * step, nz = H(c, r - 1) - H(c, r + 1);
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
      nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
      // paint: grass, rock on steep faces and walls, sand at the water, snow up high, dirt in the ditches, paving in towns
      const wx = x0 + c * step, wz = z0 + r * step, nzv = hash2(Math.floor(wx / 6), Math.floor(wz / 6) + seed) * 0.5 + hash2(Math.floor(wx / 23), Math.floor(wz / 23)) * 0.5;
      tc.copy(cl.grass).lerp(cl.grass2, nzv);
      const a = j.a[k], wall = j.w[k], town = j.tw[k];
      const steep = clamp((0.82 - ny) / 0.22, 0, 1), rk = Math.max(steep, wall * clamp((a - 3) / 4, 0, 1) * clamp((0.95 - ny) / 0.2, 0, 1));
      if (rk > 0) {
        // layered rock: strata bands by height, cracks and lichen patches, and a craggy light across the face
        const band = hash2(Math.floor(h / 2.2), 7), crk = hash2(Math.floor(wx / 3.2) + 911, Math.floor(wz / 3.2) + Math.floor(h / 3) * 17), lic = hash2(Math.floor(wx / 9) + 41, Math.floor(wz / 9) + 77);
        tc2.copy(cl.rock).lerp(cl.rock2, band * 0.85 + crk * 0.15).multiplyScalar(0.8 + crk * 0.38);
        if (lic > 0.8) tc2.lerp(cl.grass2, (lic - 0.8) * 1.5);
        tc.lerp(tc2, rk);
        nx += (crk - 0.5) * 0.45 * rk; nz += (hash2(Math.floor(wz / 3.2) + 5, Math.floor(wx / 3.2) + 3) - 0.5) * 0.45 * rk;
        const l2 = Math.sqrt(nx * nx + ny * ny + nz * nz); nor[v * 3] = nx / l2; nor[v * 3 + 1] = ny / l2; nor[v * 3 + 2] = nz / l2;
      }
      if (sea && h < 2.4) tc.lerp(cl.sand, clamp((2.4 - h) / 1.6, 0, 1) * (1 - steep * 0.6));
      if (lava && h < 3) tc.lerp(cl.basalt, clamp((3 - h) / 2, 0, 1));
      if (rg.snow && h > rg.snowLine + (nzv - 0.5) * 16 && ny > 0.5) tc.lerp(cl.snow, clamp((h - rg.snowLine) / 10 + 0.4, 0, 1) * clamp((ny - 0.5) / 0.2, 0, 1));
      if (a < 0) tc.copy(cl.dirt);
      else if (a < 2.2 && town < 0.5) tc.lerp(cl.dirt, (1 - a / 2.2) * 0.8);
      if (town > 0.5 && a >= 0 && a < 13) tc.lerp(cl.plaza, clamp(town * 1.6 - 0.6, 0, 1) * (a < 11 ? 1 : (13 - a) / 2));
      col[v * 3] = tc.r; col[v * 3 + 1] = tc.g; col[v * 3 + 2] = tc.b;
    }
    // skirts hide the cracks between fine and coarse tiles
    let v = n * n;
    const edge = (c: number, r: number) => { const s = r * n + c; pos[v * 3] = pos[s * 3]; pos[v * 3 + 1] = pos[s * 3 + 1] - 8; pos[v * 3 + 2] = pos[s * 3 + 2]; nor.copyWithin(v * 3, s * 3, s * 3 + 3); col.copyWithin(v * 3, s * 3, s * 3 + 3); v++; };
    for (let c = 0; c < n; c++) edge(c, 0);
    for (let c = 0; c < n; c++) edge(c, n - 1);
    for (let r = 0; r < n; r++) edge(0, r);
    for (let r = 0; r < n; r++) edge(n - 1, r);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(this.gridIndex(n));
    g.computeBoundingSphere();
    if (t.mesh) { t.mesh.geometry.dispose(); t.mesh.geometry = g; }
    else { t.mesh = new THREE.Mesh(g, this.tMat); t.mesh.position.set(x0, 0, z0); t.mesh.receiveShadow = true; t.mesh.matrixAutoUpdate = false; t.mesh.updateMatrix(); this.root.add(t.mesh); }
    t.step = step;
    this.placeProps(t, j);
  }
  private gridIndex(n: number) {
    let idx = this.idxCache.get(n);
    if (idx) return idx;
    const a: number[] = [];
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const p = r * n + c; a.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); }
    const base = n * n, sk = (e: number, i: number) => base + e * n + i;
    const top = (e: number, i: number) => (e === 0 ? i : e === 1 ? (n - 1) * n + i : e === 2 ? i * n : i * n + n - 1);
    for (let e = 0; e < 4; e++) for (let i = 0; i < n - 1; i++) a.push(top(e, i), sk(e, i), top(e, i + 1), top(e, i + 1), sk(e, i), sk(e, i + 1));
    idx = new THREE.BufferAttribute(n * n + 4 * n > 65535 ? new Uint32Array(a) : new Uint16Array(a), 1);
    this.idxCache.set(n, idx);
    return idx;
  }
  private dropTile(t: Tile) {
    for (let i = 0; i < t.props.length; i += 2) this.pools.get(this.kinds[t.props[i]])?.put(t.props[i + 1]);
    t.props.length = 0;
    if (t.mesh) { t.mesh.geometry.dispose(); t.mesh.removeFromParent(); t.mesh = null; }
    if (this.job && this.job.t === t) this.job = null;
  }
  // ---------------------------------------------------------------- trees, rocks and towns
  private placeProps(t: Tile, j: Job) {
    for (let i = 0; i < t.props.length; i += 2) this.pools.get(this.kinds[t.props[i]])?.put(t.props[i + 1]);
    t.props.length = 0;
    const rg = this.region, { N, step } = j, R = rng(Math.floor(hash2(t.ix * 7 + 3, t.iz * 13 + this.road.seed) * 1e9));
    const sp = 10.5 / Math.sqrt(rg.density * this.density) * (step >= 8 ? 1.5 : 1), cells = Math.floor(TILE / sp);
    const x0 = t.ix * TILE, z0 = t.iz * TILE, water = rg.floor !== "dry";
    const sample = (lx: number, lz: number, arr: Float32Array) => {
      const fx = lx / step + 1, fz = lz / step + 1, c = Math.min(N - 2, Math.floor(fx)), r = Math.min(N - 2, Math.floor(fz)), u = fx - c, v = fz - r;
      return lerp(lerp(arr[r * N + c], arr[r * N + c + 1], u), lerp(arr[(r + 1) * N + c], arr[(r + 1) * N + c + 1], u), v);
    };
    for (let gz = 0; gz < cells; gz++) for (let gx = 0; gx < cells; gx++) {
      const lx = (gx + 0.15 + R() * 0.7) * sp, lz = (gz + 0.15 + R() * 0.7) * sp, roll = R(), roll2 = R(), ry = R() * 6.28, sc = 0.8 + R() * 0.55;
      const h = sample(lx, lz, j.h), a = sample(lx, lz, j.a), wall = sample(lx, lz, j.w), town = sample(lx, lz, j.tw), br = sample(lx, lz, j.br);
      if (a < 3.2 || br > 0.2) continue;
      const hx = sample(lx + 1.5, lz, j.h) - sample(lx - 1.5, lz, j.h), hz = sample(lx, lz + 1.5, j.h) - sample(lx, lz - 1.5, j.h), slope = Math.sqrt(hx * hx + hz * hz) / 3;
      let kind: PropKind | null = null, body = "", trim = "", s = sc, face = ry;
      if (water && h < 0.6) {
        if (rg.floor === "sea" && roll < 0.012 && a > 30 && h < -3) { kind = rg.id === "fjord" ? "iceberg" : "sailboat"; body = pick(R, ["#ffffff", "#ff5a3a", "#2f7fd0", "#ffd23a"]); trim = pick(R, ["#ff8a5a", "#3ad8c8", "#ffffff"]); s = kind === "iceberg" ? 0.6 + R() * 1.2 : 0.9 + R() * 0.4; }
        else continue;
        this.put(t, kind, x0 + lx, kind === "iceberg" ? -1.5 : -0.2, z0 + lz, face, s, body, trim, 0);
        continue;
      }
      if (slope > 0.9) { if (roll < 0.08) this.put(t, "rock", x0 + lx, h - 0.4, z0 + lz, ry, sc * 1.4, rg.rock, rg.rock2, 0); continue; }
      if (town > 0.5 && a < 46) {
        if (a < 8 || roll > 0.55) continue;
        kind = roll2 < 0.72 ? rg.town : rg.townAlt;
        if (kind === "sailboat" || kind === "iceberg") kind = rg.town;
        const ax = sample(lx + 1.5, lz, j.a) - sample(lx - 1.5, lz, j.a), az = sample(lx, lz + 1.5, j.a) - sample(lx, lz - 1.5, j.a);
        face = Math.atan2(-ax, -az);
        body = pick(R, rg.houseColors); trim = pick(R, rg.roofColors); s = 0.85 + R() * 0.3;
        this.put(t, kind, x0 + lx, h - 0.25, z0 + lz, face, s, body, trim, 0);
        continue;
      }
      if (wall > 0.6 && a > 4 && slope > 0.55) {
        if (roll < 0.35) this.put(t, roll2 < 0.6 ? "rock" : "boulder", x0 + lx, h - 0.5, z0 + lz, ry, sc * 1.2, rg.rock, rg.rock2, 0);
        else if (roll < 0.62 && slope < 0.88) { const tk = wpick(R, rg.props); if (TREES.has(tk) && !BIGS.has(tk)) { const [b2, t2] = this.propColors(tk, R); this.put(t, tk, x0 + lx, h - 0.35, z0 + lz, ry, sc * 0.75, b2, t2, 1); } } // trees cling to the cut
        continue;
      }
      if (roll < 0.012 && a > 14 && a < 70 && slope < 0.25) { kind = rg.landmark; s = 1; body = pick(R, rg.houseColors); trim = pick(R, rg.roofColors); }
      else if (roll > 0.78) continue;
      else kind = wpick(R, rg.props);
      if (BIGS.has(kind) && slope > 0.3) continue;
      if (!body) [body, trim] = this.propColors(kind, R);
      this.put(t, kind, x0 + lx, h - 0.15, z0 + lz, face, s, body, trim, TREES.has(kind) ? 1 : 0);
    }
  }
  private put(t: Tile, kind: PropKind, x: number, y: number, z: number, ry: number, s: number, body: string, trim: string, sway: number) {
    const ki = this.kinds.indexOf(kind), p = this.pools.get(kind);
    if (ki < 0 || !p) return;
    const i = p.take(); if (i < 0) return;
    p.place(i, x, y, z, ry, 0, 0, s); p.paint(i, body, trim); p.effects(i, 0, 1, sway, x * 0.13 + z * 0.07);
    t.props.push(ki, i);
  }
  private propColors(k: PropKind, R: () => number): [string, string] {
    const rg = this.region, id = rg.id;
    switch (k) {
      case "pine": return [pick(R, ["#2f6b3a", "#3a7a44", "#2a5e36"]), "#3a7a44"];
      case "pineSnow": return [pick(R, ["#2a5e3a", "#33683f"]), "#ffffff"];
      case "palm": return [pick(R, ["#3f9a3a", "#4aa83f", "#58b048"]), "#6ac04a"];
      case "maple": return [pick(R, ["#e8642a", "#f0a030", "#c8402a", "#e8c03a", "#d85a2a"]), "#f0b040"];
      case "sakura": return [pick(R, ["#ffb8d0", "#ffc8dc", "#f8a8c8", "#ffd0e4"]), "#ffffff"];
      case "broadleaf": return [pick(R, ["#2e8a3a", "#3a9a3f", "#2a7a34"]), "#5ab848"];
      case "cactus": return [pick(R, ["#4a9a4a", "#5aa850"]), pick(R, ["#ff6aa8", "#ffd23a", "#ff8a4a"])];
      case "birch": return [id === "maple" ? pick(R, ["#e8c03a", "#f0a030"]) : pick(R, ["#9ac84a", "#8ab840", "#b0d060"]), "#ffffff"];
      case "bush": return [id === "maple" ? pick(R, ["#c8642a", "#a8a03a"]) : id === "lava" ? "#4a4a3a" : pick(R, ["#4a9a3a", "#3f8a34", "#5aaa48"]), "#ffffff"];
      case "flowers": return [pick(R, ["#ff5a8a", "#ffd23a", "#ff8a3a", "#c86aff", "#ffffff"]), pick(R, ["#ff4a6a", "#ffe04a", "#8a6aff", "#5ad8ff"])];
      case "lavender": return [pick(R, ["#9a6ad8", "#8a5ac8", "#a87ae0"]), "#ffffff"];
      case "deadTree": return ["#2a2224", "#ff8a3a"];
      case "crystal": return id === "lava" ? [pick(R, ["#ff6a3a", "#ffb03a"]), "#ffd23a"] : id === "dunes" ? [pick(R, ["#5af0ff", "#8a8aff"]), "#5af0ff"] : [pick(R, ["#c08aff", "#8ae0ff", "#ff9ae0"]), "#ffffff"];
      case "puffTree": return id === "clouds" ? [pick(R, ["#ffb8e8", "#b8e8ff", "#d8c8ff", "#c8ffd8"]), "#ffffff"] : id === "lavender" ? ["#7a9a4a", "#ffffff"] : [pick(R, ["#7ac85a", "#5ab84a"]), "#ffffff"];
      case "cypress": return [pick(R, ["#2a5a32", "#33663a"]), "#ffffff"];
      case "rock": return [rg.rock, rg.rock2];
      case "boulder": return [rg.rock, rg.rock2];
      case "haybale": return ["#e8c870", "#ffffff"];
      case "lampPost": return ["#2a2c34", "#ffd890"];
      case "neonSign": return [pick(R, ["#ff3a8a", "#3affd8", "#ffd23a", "#8a6aff"]), pick(R, ["#ff8ad8", "#5af0ff", "#ffe08a"])];
      case "tower": return [pick(R, ["#8aa0c0", "#6a7a9a", "#a8b4cc", "#5a6a8a"]), pick(R, ["#ffd890", "#8ae0ff", "#ff9ae0"])];
      case "antenna": return ["#e8ecf4", "#ff8a4a"];
      case "dome": return [pick(R, ["#bfe8ff", "#e8f0ff", "#ffd8b0"]), "#5ad8ff"];
      default: return [pick(R, rg.houseColors), pick(R, rg.roofColors)];
    }
  }
  // ---------------------------------------------------------------- road pieces
  private buildChunk(c: number) {
    const road = this.road, i0 = c * CHUNK, rg = this.region, rp = this.rp;
    road.at(i0 * DS, rp);
    const ox = rp.x, oz = rp.z;
    const cols = [-EDGE - 0.6, -EDGE, -HW, -HW + 0.5, 0, HW - 0.5, HW, EDGE, EDGE + 0.6];
    const nC = cols.length, nR = CHUNK + 1;
    const pos = new Float32Array(nC * nR * 3), nor = new Float32Array(nC * nR * 3), aRoad = new Float32Array(nC * nR * 2);
    for (let r = 0; r < nR; r++) {
      const s = (i0 + r) * DS; road.at(s, rp);
      const rx = -Math.cos(rp.psi), rz = Math.sin(rp.psi);
      let ny = 1, nx = -rx * rp.bank, nz = -rz * rp.bank; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < nC; k++) {
        const u = cols[k], v = r * nC + k, drop = Math.abs(u) > EDGE + 0.1 ? -1.6 : 0;
        pos[v * 3] = rp.x + rx * u - ox; pos[v * 3 + 1] = rp.y + u * rp.bank + 0.03 + drop; pos[v * 3 + 2] = rp.z + rz * u - oz;
        nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
        aRoad[v * 2] = Math.max(-EDGE - 0.2, Math.min(EDGE + 0.2, u)); aRoad[v * 2 + 1] = s;
      }
    }
    const idx: number[] = [];
    for (let r = 0; r < nR - 1; r++) for (let k = 0; k < nC - 1; k++) {
      const a = r * nC + k, b = a + 1, d = a + nC, e = d + 1;
      // the road faces up: (a, d, b) is counter-clockwise seen from above when columns run right-to-left in x
      idx.push(a, b, d, b, e, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("aRoad", new THREE.BufferAttribute(aRoad, 2));
    g.setIndex(idx); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, this.rMat); mesh.position.set(ox, 0, oz); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    this.root.add(mesh);
    const struct = this.buildStruct(i0, ox, oz, rg);
    this.chunks.set(c, { c, road: mesh, struct });
  }
  /** guard rails, reflector posts, bridge decks and pillars for one road piece */
  private buildStruct(i0: number, ox: number, oz: number, rg: Region): THREE.Mesh | null {
    const road = this.road, b = new Builder(), rp = this.rp, rp2 = roadPt();
    const kind = rg.rail;
    const post = kind === "steel" ? "#9aa0aa" : kind === "neon" ? "#2a2e3a" : kind === "stone" ? "#c8bca8" : "#7a5a3a";
    const beam = kind === "steel" ? "#d8dce4" : kind === "neon" ? "#ffff00" : kind === "stone" ? "#d8ccb8" : kind === "rope" ? "#c8a870" : "#9a7048";
    const deck = kind === "steel" ? "#a8aab0" : kind === "neon" ? "#3a3e4a" : kind === "stone" ? "#c8b8a0" : "#7a5a3a";
    const bottom = rg.floor === "dry" ? road.floorY - 2 : road.bedY - 1;
    for (let r = 0; r < CHUNK; r++) {
      const i = i0 + r, s = i * DS;
      road.at(s, rp); road.at(s + DS, rp2);
      const mx = (rp.x + rp2.x) / 2 - ox, mz = (rp.z + rp2.z) / 2 - oz, my = (rp.y + rp2.y) / 2, ps = (rp.psi + rp2.psi) / 2;
      const rx = -Math.cos(ps), rz = Math.sin(ps), pitch = -Math.atan2(rp2.y - rp.y, DS), segL = DS + 0.06;
      const bridge = (rp.br + rp2.br) / 2;
      for (const dir of [-1, 1]) {
        const u = dir * (EDGE + 0.15), bank = rp.bank * u;
        const railed = road.rail(s, dir) || bridge > 0.5;
        if (railed) {
          if (kind === "stone") b.box(0.45, 0.75, segL, beam, { x: mx + rx * u, y: my + bank + 0.38, z: mz + rz * u, ry: ps, rx: pitch });
          else {
            b.box(0.12, kind === "steel" ? 0.32 : 0.16, segL, beam, { x: mx + rx * u, y: my + bank + (kind === "rope" ? 0.95 : 0.68), z: mz + rz * u, ry: ps, rx: pitch });
            if (kind === "wood" || kind === "rope") b.box(0.1, 0.12, segL, beam, { x: mx + rx * u, y: my + bank + 0.4, z: mz + rz * u, ry: ps, rx: pitch });
            if (i % 2 === 0) b.box(0.16, 1.0, 0.16, post, { x: rp.x - ox + rx * u, y: rp.y + bank + 0.45, z: rp.z - oz + rz * u, ry: ps });
            if (kind === "steel" && i % 6 === 0) b.box(0.14, 0.1, 0.05, "#ffff00", { x: rp.x - ox + rx * (u - dir * 0.08), y: rp.y + bank + 0.7, z: rp.z - oz + rz * (u - dir * 0.08), ry: ps });
          }
        } else if (i % 10 === 0 && !(dir > 0 && road.town(s, 1) > 0.5)) {
          const uu = dir * (EDGE + 0.5);
          b.box(0.14, 1.05, 0.14, "#f4f4f0", { x: rp.x - ox + rx * uu, y: rp.y + 0.5, z: rp.z - oz + rz * uu, ry: ps });
          b.box(0.15, 0.16, 0.15, "#ffff00", { x: rp.x - ox + rx * uu, y: rp.y + 0.92, z: rp.z - oz + rz * uu, ry: ps });
        }
      }
      if (bridge > 0.5) {
        b.box(EDGE * 2 + 0.6, 1.1, segL, deck, { x: mx, y: my - 0.62, z: mz, ry: ps, rx: pitch });
        if (i % 12 === 0 && bridge > 0.85) {
          const top = rp.y - 1.2, h = top - bottom;
          if (h > 2) {
            if (kind === "stone") { b.box(3.0, h, 2.6, deck, { x: rp.x - ox, y: bottom + h / 2, z: rp.z - oz, ry: ps }, 0); b.box(EDGE * 2 + 1.0, 0.8, 3.2, deck, { x: rp.x - ox, y: top - 0.2, z: rp.z - oz, ry: ps }); }
            else if (kind === "wood" || kind === "rope") { for (const d of [-1, 1]) b.box(0.5, h, 0.5, deck, { x: rp.x - ox + rx * d * 3.2, y: bottom + h / 2, z: rp.z - oz + rz * d * 3.2, ry: ps, rz: d * 0.06 }); b.box(EDGE * 2, 0.3, 0.4, deck, { x: rp.x - ox, y: top - h * 0.4, z: rp.z - oz, ry: ps }); }
            else { b.cyl(1.1, 1.3, h, deck, { x: rp.x - ox, y: bottom + h / 2, z: rp.z - oz }, 10); b.box(EDGE * 2 + 0.4, 0.9, 2.2, deck, { x: rp.x - ox, y: top - 0.1, z: rp.z - oz, ry: ps }); if (kind === "neon") b.box(0.2, h * 0.9, 0.2, "#ffff00", { x: rp.x - ox + rx * 1.15, y: bottom + h / 2, z: rp.z - oz + rz * 1.15 }); }
          }
        }
      }
    }
    if (b.empty) return null;
    const mesh = new THREE.Mesh(b.build(), this.sMat); mesh.position.set(ox, 0, oz); mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    this.root.add(mesh);
    return mesh;
  }
  private dropChunk(c: Chunk) {
    c.road.geometry.dispose(); c.road.removeFromParent();
    if (c.struct) { c.struct.geometry.dispose(); c.struct.removeFromParent(); }
  }
  /** the land height at a world point (slow: for spawning things off the road) */
  groundAt(x: number, z: number) {
    this.road.prepare(x - 1, z - 1, x + 1, z + 1);
    return this.road.terrain(x, z, this.Q).h;
  }
  dispose() {
    this.clearAll();
    for (const p of this.pools.values()) p.dispose();
    this.pools.clear();
    this.rain.dispose();
    if (this.far) this.far.geometry.dispose();
    this.floor.geometry.dispose(); this.sky.geometry.dispose(); this.sky.removeFromParent();
    for (const m of [this.tMat, this.rMat, this.sMat, this.pMat, this.floor.material as THREE.Material, this.sky.material as THREE.Material]) m.dispose();
    for (const i of this.idxCache.values()) void i;
    this.root.removeFromParent();
  }
  /** glow sprites for the night (lamps and windows are emissive already; this is a cheap hook for later) */
  static glow() { return glowTex(); }
}

/** merge painted geometries keeping their own colours */
function mergeAll(parts: THREE.BufferGeometry[]) {
  const count = parts.reduce((n, p) => n + p.attributes.position.count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array as Float32Array, o * 3); nor.set(g.attributes.normal.array as Float32Array, o * 3);
    if (g.attributes.color) col.set(g.attributes.color.array as Float32Array, o * 3); else col.fill(1, o * 3, (o + g.attributes.position.count) * 3);
    o += g.attributes.position.count;
    if (g !== p) g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}
