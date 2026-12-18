// Umbra Legion's battlefield: one long war road winding north through a realm. The ground is a grid that follows
// the knight, its heights from fractal noise (rolling fields, hills that rise into valley walls away from the road,
// lakes or lava in the hollows), flattened along the road and in every battle clearing; its colours are painted per
// vertex (two grass tones, the dirt road, bare rock on the steep slopes, shores, the trampled clearings). Trees and
// rocks are scattered on a hashed grid (the same spot always holds the same thing) and drawn as one instanced mesh per
// kind around the camera; enemy camps (tents, banners, torches, spikes) ring every clearing. Far away: two rings of
// mountains (or dunes, spires, cliffs), the realm's landmark on the horizon (a castle, a volcano, a pyramid, floating
// isles, a giant ribcage...), a sky dome with its sun, moon or eclipse, and the weather: snow, ash, petals, rain,
// embers, fireflies or sand.
import * as THREE from "three";
import { REALMS, type PropKind, type Realm, type TreeKind } from "./realms";
import { PROP_R, TREE_R, gl, propModel, treeModel, tuftModel } from "./models";
import { box, cone, cyl, ico, merge, sph, tor, type G } from "./kit";
import { farMat, groundMat, skyMat, skyU, swayMat, waterMat, type SkyU } from "./mat";
import { Batch } from "./rig";
import { Sprites } from "./fx";
import { glowTex, puffTex } from "./tex";
import { clamp, fbm, hash2, smooth } from "./rng";

export interface Zone { x: number; z: number; r: number; camp: boolean }
interface Fixed { kind: number; x: number; z: number; yaw: number; s: number; r: number }
const CELL = 7, SPAN = 86, GOLD = "#e0b04a";
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();

export class World {
  readonly root = new THREE.Group();
  realm: Realm = REALMS[0]; seed = 1; zones: Zone[] = [];
  readonly time = { value: 0 };
  waterY = -1e9; lava = false;
  private sky: THREE.Mesh; private skyU: SkyU = skyU();
  private ground: THREE.Mesh; private gGeo: THREE.BufferGeometry; private gN: number; private gStep: number; private gx = 1e9; private gz = 1e9;
  private water: THREE.Mesh | null = null;
  private far: THREE.Mesh[] = []; private landmark: THREE.Mesh | null = null; private farHaze = new THREE.Color();
  private kinds: { geo: G; batch: Batch; r: number; tree: boolean; cap: number }[] = [];
  private tuft: Batch | null = null;
  private fixed: Fixed[] = [];
  private sway = swayMat(this.time);
  private lastX = 1e9; private lastZ = 1e9;
  private a1 = 22; private f1 = 0.009; private p1 = 0; private a2 = 9; private f2 = 0.023; private p2 = 0; private x0 = 0;
  weatherA: Sprites; weatherN: Sprites;
  readonly sun: THREE.DirectionalLight; readonly hemi: THREE.HemisphereLight;
  constructor(scene: THREE.Scene, private low: boolean) {
    this.root.name = "world"; scene.add(this.root);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 14), skyMat(this.skyU)); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.root.add(this.sky);
    this.gN = low ? 70 : 100; this.gStep = 2.2;
    const size = this.gN * this.gStep;
    this.gGeo = new THREE.PlaneGeometry(size, size, this.gN, this.gN); this.gGeo.rotateX(-Math.PI / 2);
    this.gGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.gGeo.attributes.position.count * 3), 3));
    this.ground = new THREE.Mesh(this.gGeo, groundMat()); this.ground.receiveShadow = false; this.ground.frustumCulled = false; this.root.add(this.ground);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.7); this.hemi = new THREE.HemisphereLight(0xffffff, 0x445533, 0.9);
    this.root.add(this.sun, this.sun.target, this.hemi);
    this.weatherA = new Sprites(this.root, glowTex(), low ? 90 : 220, true);
    this.weatherN = new Sprites(this.root, puffTex(), low ? 120 : 280, false);
  }

  // ---------------------------------------------------------------- the road and the land's shape
  roadX(z: number) { return this.a1 * Math.sin(z * this.f1 + this.p1) + this.a2 * Math.sin(z * this.f2 + this.p2) - this.x0; }
  /** the road's heading at z (radians, 0 = north / +z) */
  roadYaw(z: number) { const d = this.a1 * this.f1 * Math.cos(z * this.f1 + this.p1) + this.a2 * this.f2 * Math.cos(z * this.f2 + this.p2); return Math.atan2(d, 1); }
  height(x: number, z: number) {
    const rd = Math.abs(x - this.roadX(z)), R = this.realm;
    let h = fbm(x * 0.016, z * 0.016, 3, this.seed) * 5.5 * R.hills;
    h += smooth(26, 90, rd) * (8 + fbm(x * 0.03, z * 0.03, 2, this.seed + 9) * 6) * R.hills;
    let f = smooth(3.5, 14, rd);
    for (let i = 0; i < this.zones.length; i++) { const Z = this.zones[i], dz = z - Z.z; if (dz > 70 || dz < -70) continue; const d = Math.hypot(x - Z.x, dz); f = Math.min(f, smooth(Z.r + 2, Z.r + 16, d)); }
    return h * f + (1 - f) * 0.05;
  }
  /** pushes a circle at (x, z) out of trees and rocks; returns true when it moved */
  solid(x: number, z: number, r: number, out: { x: number; z: number }) {
    out.x = x; out.z = z; let hit = false;
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const it = this.cellItem(i, j); if (it < 0 || this.kinds[it].r <= 0) continue;
      const px = this.cx, pz = this.cz, rr = this.kinds[it].r * this.cs + r;
      const dx = out.x - px, dz = out.z - pz, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; out.x += dx * k; out.z += dz * k; hit = true; }
    }
    for (const f of this.fixed) {
      if (f.r <= 0) continue;
      const dx = out.x - f.x, dz = out.z - f.z; if (dz > 12 || dz < -12 || dx > 12 || dx < -12) continue;
      const rr = f.r + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; out.x += dx * k; out.z += dz * k; hit = true; }
    }
    return hit;
  }
  private cx = 0; private cz = 0; private cs = 1; private cy = 0;
  /** what stands in grid cell (i, j): a kind index or -1; its place goes to cx / cz / cs / cy */
  private cellItem(i: number, j: number) {
    const h = hash2(i * 92821 + this.seed, j * 68917 - this.seed);
    const nT = this.treeKinds, nP = this.kinds.length - nT;
    const dens = this.realm.treeDensity;
    let k = -1;
    if (h < 0.4 * dens && nT > 0) k = Math.floor(hash2(i + 7, j * 3 + this.seed) * nT) % nT;
    else if (h > 0.9 && nP > 0) k = nT + (Math.floor(hash2(i * 5 + 1, j + this.seed) * nP) % nP);
    if (k < 0) return -1;
    const x = (i + 0.2 + hash2(i * 13, j * 7 + 1) * 0.6) * CELL, z = (j + 0.2 + hash2(i * 3 + 9, j * 11) * 0.6) * CELL;
    const rd = Math.abs(x - this.roadX(z));
    if (rd < (k < nT ? 7 : 6)) return -1;
    for (const Z of this.zones) { const dz = z - Z.z; if (dz > Z.r + 12 || dz < -Z.r - 12) continue; if (Math.hypot(x - Z.x, dz) < Z.r + 5) return -1; }
    this.cx = x; this.cz = z; this.cs = 0.8 + hash2(i * 17, j * 19) * 0.55;
    return k;
  }
  private treeKinds = 0;

  // ---------------------------------------------------------------- building a stage's land
  /** the road's winding for a stage (set before the battle clearings are placed on it) */
  setRoad(seed: number) {
    const R = (k: number) => hash2(seed, k);
    this.a1 = 16 + R(1) * 14; this.f1 = 0.006 + R(2) * 0.005; this.p1 = R(3) * 6.28; this.a2 = 5 + R(4) * 7; this.f2 = 0.018 + R(5) * 0.012; this.p2 = R(6) * 6.28;
    this.x0 = 0; this.x0 = this.roadX(0);
  }
  build(realm: Realm, seed: number, zones: Zone[]) {
    this.realm = realm; this.seed = seed; this.zones = zones;
    this.setRoad(seed);
    // sky and light
    const S = this.skyU; S.uTop.value.set(realm.skyTop); S.uMid.value.set(realm.skyMid); S.uLow.value.set(realm.skyLow); S.uSun.value.set(realm.sun);
    S.uSunDir.value.set(realm.sunDir[0], realm.sunDir[1], realm.sunDir[2]).normalize();
    S.uDisc.value = realm.id === "marsh" ? 140 : realm.id === "citadel" ? 120 : 700; S.uEclipse.value = realm.id === "citadel" ? 1 : 0;
    this.sun.color.set(realm.sun); this.sun.intensity = 1.45 * realm.ambient + 0.2;
    this.hemi.color.set(realm.skyMid); this.hemi.groundColor.set(realm.ground); this.hemi.intensity = 0.85 * realm.ambient;
    // water or lava
    if (this.water) { this.water.geometry.dispose(); (this.water.material as THREE.Material).dispose(); this.water.removeFromParent(); this.water = null; }
    this.lava = realm.id === "forge"; this.waterY = realm.water ? (realm.id === "marsh" ? -0.9 : this.lava ? -1.4 : -1.7) : -1e9;
    if (realm.water) {
      const g = new THREE.PlaneGeometry(this.gN * this.gStep * 1.6, this.gN * this.gStep * 1.6); g.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(g, waterMat(realm.water, this.lava, this.time)); this.water.position.y = this.waterY; this.water.renderOrder = 1; this.root.add(this.water);
    }
    // far mountains and the landmark
    for (const m of this.far) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); }
    this.far = [];
    if (this.landmark) { this.landmark.geometry.dispose(); (this.landmark.material as THREE.Material).dispose(); this.landmark.removeFromParent(); this.landmark = null; }
    this.farHaze.set(realm.fog).lerp(tmpC.set(realm.skyLow), 0.5);
    this.far.push(this.ring(330, 70, realm.far, 0.42, seed + 1, 1), this.ring(220, 40, realm.cliff, 0.22, seed + 2, 0.7));
    for (const m of this.far) this.root.add(m);
    this.landmark = this.makeLandmark(realm); if (this.landmark) this.root.add(this.landmark);
    // scattered trees and props
    for (const k of this.kinds) { k.batch.dispose(); }
    this.kinds = [];
    if (this.tuft) { this.tuft.dispose(); this.tuft = null; }
    const trees = [...new Set(realm.trees)] as TreeKind[];
    const leaf = this.leafColors(realm);
    for (const [i, t] of trees.entries()) {
      const geo = treeModel(t, 0.5, i % 2 ? leaf[1] : leaf[0], i % 2 ? leaf[0] : leaf[1]);
      this.kinds.push({ geo, batch: new Batch(geo, this.sway, this.low ? 220 : 420, this.root), r: TREE_R[t], tree: true, cap: this.low ? 220 : 420 });
    }
    this.treeKinds = this.kinds.length;
    const props = [...new Set([...realm.props, "tent", "banner", "torch", "spike"])] as PropKind[];
    for (const p of props) {
      const geo = propModel(p, realm.faction.trim, realm.cliff);
      this.kinds.push({ geo, batch: new Batch(geo, this.sway, 160, this.root), r: PROP_R[p], tree: false, cap: 160 });
    }
    this.propIndex = new Map(props.map((p, i) => [p, this.treeKinds + i]));
    const tg = tuftModel(realm.grass, realm.id === "bloom" ? "#ff9ad0" : realm.id === "frost" ? "#e8f4ff" : realm.id === "forge" ? "#ff8a3a" : "#ffe14a");
    this.tuft = new Batch(tg, this.sway, this.low ? 260 : 700, this.root);
    // camps around the clearings and torches along the road
    this.fixed = [];
    const P = (k: PropKind) => this.propIndex.get(k) ?? -1;
    zones.forEach((Z, zi) => {
      if (!Z.camp) return;
      const n = 9 + (zi % 3) * 2;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + hash2(zi, i) * 0.3, rr = Z.r * (0.86 + hash2(i, zi * 3) * 0.12);
        const kinds: PropKind[] = ["tent", "banner", "torch", "tent", "spike", "torch", "crate", "banner"];
        const k = P(kinds[i % kinds.length]); if (k < 0) continue;
        const x = Z.x + Math.sin(a) * rr, z = Z.z + Math.cos(a) * rr;
        if (Math.abs(x - this.roadX(z)) < 4.2) continue;
        this.fixed.push({ kind: k, x, z, yaw: a + Math.PI, s: 1, r: this.kinds[k].r });
      }
    });
    const torch = P("torch");
    if (torch >= 0) for (let z = 20; z < (zones[zones.length - 1]?.z ?? 400) + 60; z += 26) {
      const side = (Math.floor(z / 26) % 2) * 2 - 1, x = this.roadX(z) + side * 4.6;
      if (zones.some((Z) => Math.hypot(x - Z.x, z - Z.z) < Z.r + 3)) continue;
      this.fixed.push({ kind: torch, x, z, yaw: 0, s: 0.9, r: 0 });
    }
    this.gx = 1e9; this.lastX = 1e9;
    this.weatherA.clear(); this.weatherN.clear();
  }
  private propIndex = new Map<PropKind, number>();
  private leafColors(r: Realm): [string, string] {
    switch (r.id) {
      case "vale": return ["#d8542a", "#f0a030"];
      case "frost": return ["#3a6a5a", "#e8f0fa"];
      case "dunes": return ["#6a9a3a", "#8ab04a"];
      case "marsh": return ["#5a3aa8", "#7ae8c8"];
      case "bloom": return ["#ffb0d8", "#ff7ab8"];
      case "forge": return ["#ff6a2a", "#ffb84a"];
      case "crystal": return ["#7ae8ff", "#e84aff"];
      case "bone": return ["#7a6a5a", "#5a4a42"];
      case "citadel": return ["#8a4aff", "#e8a83a"];
      default: return [tmpC.set(r.grass).offsetHSL(0, 0.05, -0.08).getStyle(), tmpC2.set(r.grass).offsetHSL(0.03, 0.05, 0.04).getStyle()];
    }
  }

  /** a ring of far mountains (radius, peak height, colour, haze, seed, roughness) */
  private ring(rad: number, peak: number, color: string, haze: number, seed: number, k: number) {
    const R = this.realm, N = this.low ? 96 : 160;
    const pos: number[] = [], col: number[] = [], paint: number[] = [];
    const c0 = new THREE.Color(color), cTop = new THREE.Color(R.id === "frost" || R.farKind === "peaks" ? "#f4f8ff" : color).lerp(c0, R.id === "frost" || R.farKind === "peaks" ? 0 : 0.5);
    const hAt = (a: number) => {
      const t = a / (Math.PI * 2) * 16;
      let h = (fbm(t, seed * 0.13, 4, seed) * 0.5 + 0.55);
      if (R.farKind === "dunes") h = 0.25 + Math.abs(Math.sin(t * 1.6 + seed)) * 0.25 + fbm(t * 0.5, 3, 2, seed) * 0.08;
      if (R.farKind === "cliffs") h = Math.round(h * 4) / 4 + 0.1;
      if (R.farKind === "spires") h = h * 0.6 + Math.pow(Math.max(0, Math.sin(t * 7.3 + seed)), 12) * 0.9;
      return Math.max(0.12, h) * peak * k;
    };
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, h0 = hAt(a0), h1 = hAt(a1);
      const x0 = Math.sin(a0) * rad, z0 = Math.cos(a0) * rad, x1 = Math.sin(a1) * rad, z1 = Math.cos(a1) * rad;
      // a quad from the foot (below the horizon) to the ridge
      pos.push(x0, -30, z0, x1, -30, z1, x1, h1, z1, x0, -30, z0, x1, h1, z1, x0, h0, z0);
      for (const y of [-30, -30, h1, -30, h1, h0]) { const top = clamp((y - peak * k * 0.55) / (peak * k * 0.4), 0, 1); tmpC.copy(c0).lerp(cTop, top * top); col.push(tmpC.r, tmpC.g, tmpC.b); paint.push(0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3)); g.setAttribute("paint", new THREE.BufferAttribute(new Float32Array(paint), 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, farMat(this.farHaze, haze)); m.frustumCulled = false; m.renderOrder = -5;
    return m;
  }
  /** the realm's landmark, far out on the horizon ahead of the march */
  private makeLandmark(R: Realm): THREE.Mesh | null {
    const P: G[] = [], st = R.cliff, dk = "#2a2632";
    const castle = (x: number, s: number, c: string, glowC: string) => {
      P.push(box(60 * s, 30 * s, 20 * s, c, x, 15 * s, 0), box(64 * s, 4 * s, 22 * s, c, x, 31 * s, 0));
      for (const tx of [-30, -10, 10, 30]) { P.push(cyl(6 * s, 7 * s, 52 * s, c, x + tx * s, 26 * s, 0, 0, 0, 0, 8), cone(8 * s, 18 * s, dk, x + tx * s, 61 * s, 0, 0, 0, 0, 8)); P.push(gl(box(1.6 * s, 4 * s, 0.6, glowC, x + tx * s, 38 * s, 7.2 * s))); }
      P.push(cyl(9 * s, 10 * s, 80 * s, c, x, 40 * s, -8 * s, 0, 0, 0, 8), cone(12 * s, 26 * s, dk, x, 93 * s, -8 * s, 0, 0, 0, 8), gl(box(2.4 * s, 6 * s, 0.6, glowC, x, 60 * s, 1.2 * s)));
    };
    switch (R.id) {
      case "vale": castle(0, 0.6, "#a89a8a", "#ffd27a"); P.push(cyl(3, 5, 60, "#6a4a2a", -70, 30, 10), ico(30, "#d8542a", -70, 70, 10, 1.2, 0.8, 1.1, 1), ico(20, "#f0a030", -52, 62, 18, 1, 0.8, 1, 0)); break;
      case "frost": for (const [x, h] of [[-30, 90], [0, 130], [26, 100], [50, 70], [-56, 64]]) P.push(cone(9, h, "#e8f4ff", x, h / 2, 0, 0, 0, 0, 6), gl(cone(2.4, h * 0.7, "#9ae8ff", x, h * 0.36, 7, 0, 0, 0, 5))); break;
      case "dunes": P.push(cone(70, 80, "#e8b870", 0, 40, 0, 0, Math.PI / 4, 0, 4), gl(box(6, 6, 2, "#ffd27a", 0, 76, 0)), cone(36, 42, "#d8a060", 90, 21, 30, 0, Math.PI / 4, 0, 4), cone(26, 30, "#d8a060", -80, 15, 20, 0, Math.PI / 4, 0, 4)); break;
      case "marsh": P.push(cyl(8, 12, 90, "#2a2a3a", 0, 45, 0, 0.06, 0, 0.05, 7), cone(16, 30, "#4a2a6a", 4, 100, 0, 0, 0, -0.15, 7), gl(box(4, 6, 1, "#c8ff4a", 2, 70, 10)), gl(box(3, 4, 1, "#c8ff4a", -3, 50, 11))); break;
      case "bloom": for (let i = 0; i < 6; i++) { const s = 1 - i * 0.12; P.push(box(36 * s, 10, 36 * s, "#c8384a", 0, 12 + i * 14, 0), cone(30 * s, 8, "#2a2a3a", 0, 20 + i * 14, 0, 0, Math.PI / 4, 0, 4)); } P.push(cone(6, 20, GOLD, 0, 106, 0), ico(50, "#a88a7a", 0, -10, 0, 1.4, 0.5, 1.2, 0)); break;
      case "forge": P.push(cone(110, 130, "#3a2420", 0, 50, 0, 0, 0, 0, 12), gl(cyl(18, 24, 8, "#ff6a1a", 0, 112, 0, 0, 0, 0, 12)), ...[0, 1, 2].map((i) => gl(box(4, 60, 2, "#ff8a2a", -20 + i * 22, 70, 50 - i * 4, 0.3 - i * 0.2, 0, 0.1)))); break;
      case "coast": P.push(cyl(6, 9, 70, "#e8e0d8", 0, 35, 0, 0, 0, 0, 10), ...[0, 1, 2].map((i) => cyl(9.2, 9.2, 6, "#c83a3a", 0, 12 + i * 22, 0, 0, 0, 0, 10)), gl(cyl(7, 7, 8, "#fff0a8", 0, 74, 0, 0, 0, 0, 10)), cone(9, 10, "#3a3a3a", 0, 83, 0), ico(30, st, 0, 0, 0, 1.6, 0.6, 1.2, 0), tor(30, 9, st, 90, 0, 10, 0, 0.3, 0, 10)); break;
      case "crystal": for (const [x, h, c] of [[-40, 110, "#7ae8ff"], [0, 150, "#e84aff"], [36, 120, "#7ae8ff"], [70, 80, "#b48aff"]] as [number, number, string][]) P.push(gl(cone(14, h, c, x, h / 2 - 10, 0, 0, 0, (x / 200), 5))); break;
      case "jungle": for (let i = 0; i < 7; i++) P.push(box(80 - i * 11, 9, 80 - i * 11, i % 2 ? "#8a8a6a" : "#7a7a5a", 0, 4.5 + i * 9, 0)); P.push(gl(box(10, 10, 10, "#7affb0", 0, 68, 0)), box(10, 64, 4, "#6a6a52", 0, 30, 42, -0.6)); break;
      case "storm": for (const [x, y, s] of [[0, 60, 1], [-70, 90, 0.6], [80, 40, 0.7], [30, 110, 0.4]]) { P.push(cone(22 * s, 40 * s, "#7a6a5a", x, y - 20 * s, 0, Math.PI, 0, 0, 7), cyl(23 * s, 23 * s, 6 * s, "#7ac86a", x, y + 2 * s, 0, 0, 0, 0, 9), cone(5 * s, 22 * s, "#3a7a3a", x - 8 * s, y + 14 * s, 0, 0, 0, 0, 6), gl(box(3 * s, 60 * s, 1, "#c8ecff", x + 14 * s, y - 30 * s, 10 * s))); } break;
      case "bone": for (let i = 0; i < 8; i++) P.push(tor(40 - Math.abs(i - 3.5) * 4, 2.2, "#d8d0bc", (i - 3.5) * 13, 6, 0, 0, Math.PI / 2, 0, 18)); P.push(cyl(3, 3, 110, "#d8d0bc", 0, 6, 0, 0, 0, Math.PI / 2), sph(22, "#d8d0bc", 64, 22, 0, 1, 0.9, 1, 8), gl(box(6, 6, 2, "#ff3a5a", 70, 26, 20)), gl(box(6, 6, 2, "#ff3a5a", 58, 26, 20))); castle(-120, 0.45, "#3a2a3a", "#ff3a5a"); break;
      case "citadel": castle(0, 1.0, "#2a2232", "#ffb84a"); P.push(...[-1, 1].map((sg) => cone(10, 160, "#1a141e", sg * 80, 80, -20, 0, 0, 0, 6)), gl(box(130, 2, 2, "#e8a83a", 0, 32, 10.5))); break;
      default: return null;
    }
    const g = merge(P);
    const m = new THREE.Mesh(g, farMat(this.farHaze, 0.32)); m.frustumCulled = false; m.renderOrder = -4;
    return m;
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, cam: THREE.Camera, fx: number, fz: number, weather = true) {
    this.time.value += dt;
    const cp = cam.position;
    this.sky.position.copy(cp);
    for (const m of this.far) m.position.set(cp.x, 0, cp.z);
    if (this.landmark) { const z = cp.z + 300, x = this.roadX(z); this.landmark.position.set(cp.x + (x - cp.x) * 0.1, -6, z); }
    if (this.water) this.water.position.set(Math.round(fx / 8) * 8, this.waterY, Math.round(fz / 8) * 8);
    this.skyU.uTime.value = this.time.value;
    const d = this.realm.sunDir; this.sun.position.set(fx + d[0] * 60, d[1] * 60, fz + d[2] * 60); this.sun.target.position.set(fx, 0, fz);
    // the ground follows the knight in whole grid steps (colours never swim)
    const st = this.gStep, gx = Math.round(fx / st) * st, gz = Math.round(fz / st) * st;
    if (Math.abs(gx - this.gx) > st * 5 || Math.abs(gz - this.gz) > st * 5) this.rebuildGround(gx, gz);
    if (Math.abs(fx - this.lastX) > 6 || Math.abs(fz - this.lastZ) > 6) this.rescatter(fx, fz);
    if (weather) this.weather(dt, cp.y, fx, fz);
    this.weatherA.update(dt); this.weatherN.update(dt);
  }
  private rebuildGround(gx: number, gz: number) {
    this.gx = gx; this.gz = gz;
    this.ground.position.set(gx, 0, gz);
    const p = this.gGeo.attributes.position as THREE.BufferAttribute, c = this.gGeo.attributes.color as THREE.BufferAttribute, n = p.count, R = this.realm;
    const g1 = tmpC.set(R.ground), g2 = tmpC2.set(R.ground2), path = new THREE.Color(R.path), cliff = new THREE.Color(R.cliff), shore = new THREE.Color(R.path).lerp(new THREE.Color("#f0e0b0"), 0.3), out = new THREE.Color();
    const W = this.gN + 1;
    const hs = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = p.getX(i) + gx, z = p.getZ(i) + gz; hs[i] = this.height(x, z); p.setY(i, hs[i]); }
    for (let i = 0; i < n; i++) {
      const x = p.getX(i) + gx, z = p.getZ(i) + gz, h = hs[i];
      const ix = i % W, iz = Math.floor(i / W);
      const hx = ix < W - 1 ? hs[i + 1] : hs[i - 1], hz = iz < W - 1 ? hs[i + W] : hs[i - W];
      const slope = Math.hypot(hx - h, hz - h) / this.gStep;
      const nz = fbm(x * 0.06, z * 0.06, 2, this.seed + 3) * 0.5 + 0.5;
      out.copy(g1).lerp(g2, smooth(0.35, 0.7, nz));
      const rd = Math.abs(x - this.roadX(z)) + fbm(x * 0.3, z * 0.3, 1, this.seed) * 0.8;
      let pk = 1 - smooth(2.4, 3.6, rd);
      for (const Z of this.zones) { const dz = z - Z.z; if (dz > Z.r + 4 || dz < -Z.r - 4) continue; const d = Math.hypot(x - Z.x, dz) + fbm(x * 0.2, z * 0.2, 1, 5) * 2; pk = Math.max(pk, (1 - smooth(Z.r * 0.55, Z.r * 0.9, d)) * 0.75); }
      out.lerp(path, pk);
      out.lerp(cliff, smooth(0.5, 0.95, slope));
      if (this.waterY > -1e8) { const k = 1 - smooth(this.waterY + 0.1, this.waterY + 0.9, h); out.lerp(this.lava ? cliff : shore, k * 0.85); }
      c.setXYZ(i, out.r, out.g, out.b);
    }
    p.needsUpdate = true; c.needsUpdate = true; this.gGeo.computeVertexNormals();
  }
  private rescatter(fx: number, fz: number) {
    this.lastX = fx; this.lastZ = fz;
    for (const k of this.kinds) k.batch.begin();
    const ci = Math.floor(fx / CELL), cj = Math.floor(fz / CELL), span = Math.ceil(SPAN / CELL), span2 = this.low ? span - 3 : span;
    for (let i = ci - span2; i <= ci + span2; i++) for (let j = cj - span2; j <= cj + span2 + 2; j++) {
      const k = this.cellItem(i, j); if (k < 0) continue;
      const K = this.kinds[k]; if (K.batch.n >= K.cap) continue;
      const x = this.cx, z = this.cz, y = this.height(x, z);
      if (y < this.waterY + 0.2) continue;
      K.batch.add(x, y - 0.1, z, this.cs, hash2(i * 31, j) * 6.28);
    }
    for (const f of this.fixed) {
      if (Math.abs(f.x - fx) > SPAN || Math.abs(f.z - fz) > SPAN) continue;
      const K = this.kinds[f.kind]; if (K.batch.n >= K.cap) continue;
      K.batch.add(f.x, this.height(f.x, f.z), f.z, f.s, f.yaw);
    }
    for (const k of this.kinds) k.batch.end();
    // grass tufts close around
    const T = this.tuft!; T.begin();
    const tc = this.low ? 2.6 : 2.0, tr = this.low ? 26 : 34;
    for (let x = Math.floor((fx - tr) / tc) * tc; x < fx + tr; x += tc) for (let z = Math.floor((fz - tr) / tc) * tc; z < fz + tr + 10; z += tc) {
      const h = hash2(Math.round(x * 7), Math.round(z * 13)); if (h > 0.34) continue;
      const px = x + h * 3 * tc, pz = z + hash2(Math.round(z * 3), Math.round(x)) * tc;
      if (Math.abs(px - this.roadX(pz)) < 2.6) continue;
      const y = this.height(px, pz); if (y < this.waterY + 0.1) continue;
      T.add(px, y, pz, 0.8 + h * 1.4, h * 40);
    }
    T.end();
  }
  private wT = 0;
  private weather(dt: number, cy: number, fx: number, fz: number) {
    const w = this.realm.weather; if (w === "none") return;
    this.wT += dt;
    const rate = (this.low ? 0.5 : 1) * (w === "rain" ? 90 : w === "snow" ? 50 : w === "motes" ? 14 : w === "embers" ? 30 : 36);
    let n = Math.floor(this.wT * rate); if (n <= 0) return; this.wT -= n / rate; n = Math.min(n, 8);
    for (let i = 0; i < n; i++) {
      const x = fx + (Math.random() - 0.5) * 50, z = fz + (Math.random() - 0.3) * 50, y = cy * 0.5 + 4 + Math.random() * 14;
      switch (w) {
        case "snow": this.weatherN.spawn(x, y, z, 0.6, -1.4, 0.2, 6, 0.14, 0.14, 0xffffff, 0.9); break;
        case "ash": this.weatherN.spawn(x, y, z, 0.8, -0.8, 0.1, 6, 0.12, 0.1, 0x8a8078, 0.7); break;
        case "petals": this.weatherN.spawn(x, y, z, 1.4, -0.9, 0.5, 6, 0.16, 0.14, 0xffa8d0, 0.95); break;
        case "rain": this.weatherA.spawn(x, y, z, 1.2, -22, 0.4, 0.7, 0.05, 0.05, 0xa8c8e8, 0.4, 0, 0, 14); break;
        case "embers": this.weatherA.spawn(x, this.height(x, z) + Math.random() * 2, z, (Math.random() - 0.5), 1.6 + Math.random(), 0.3, 3.5, 0.18, 0.05, 0xff8a3a, 1); break;
        case "motes": this.weatherA.spawn(x, this.height(x, z) + 0.6 + Math.random() * 2.5, z, (Math.random() - 0.5) * 0.6, 0.15, (Math.random() - 0.5) * 0.6, 5, 0.22, 0.22, this.realm.id === "marsh" ? 0xc8ff6a : this.realm.id === "crystal" ? 0x8ae8ff : 0xfff0a8, 0.9); break;
        case "sand": this.weatherN.spawn(x - 20, this.height(x, z) + Math.random() * 3, z, 9, 0.2, 1, 3, 0.4, 1.2, 0xe8c890, 0.3); break;
      }
    }
  }
  dispose() {
    for (const k of this.kinds) k.batch.dispose();
    this.tuft?.dispose();
    for (const m of [...this.far, this.sky, this.ground, ...(this.water ? [this.water] : []), ...(this.landmark ? [this.landmark] : [])]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); }
    this.sway.dispose(); this.weatherA.dispose(); this.weatherN.dispose();
    this.root.removeFromParent();
  }
}
