// Brinefire Corsairs' sea. One long sea lane winds north through a sea per stage; the missions wait at points along it.
// Islands line the lane on both sides, each one shaped from a radial height profile (palm-fringed beaches, coral
// cays, grey sea stacks, ice floes, smoking volcanoes, jungle hills, cliffs with lighthouses, golden lagoon isles,
// red monsoon cliffs, crystal reefs, fortress rocks) with its props merged in: palms, pines, huts, pagodas, ruins,
// lanterns, crystals, docks. Islands are built when they come near and freed when far behind. The water calms and turns
// turquoise round them. On the horizon: two rings of far island silhouettes, the sea's landmark ahead (a giant
// lighthouse, a skull rock, a wrecked galleon, a palace, a volcano...), clouds, and the weather: rain, snow, ash,
// mist, fireflies, petals and lightning storms.
import * as THREE from "three";
import type { IsleKind, Landmark, Sea } from "./seas";
import { SEAS } from "./seas";
import { box, cone, cyl, ico, merge, sph, tor, type G } from "./kit";
import { broadTree, crystalModel, deadTree, dock, gl, hut, lanternPost, leaf, lighthouse, pagoda, palm, pine, rockModel, ruin } from "./models";
import { farMat, landMat, skyMat, skyU, type SkyU } from "./mat";
import { Ocean } from "./ocean";
import { Sprites } from "./fx";
import { dropTex, glowTex, puffTex } from "./tex";
import { clamp, fbm, hash2, lerp, rng, smooth } from "./rng";

export interface Zone { x: number; z: number; r: number; fort: boolean }
export interface Isle { x: number; z: number; r: number; kind: IsleKind; seed: number; peak: number; fort: boolean; mesh: THREE.Mesh | null; top: number }
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tP = new THREE.Vector3(), tS = new THREE.Vector3();

export class World {
  readonly root = new THREE.Group();
  sea: Sea = SEAS[0]; seed = 1; zones: Zone[] = []; isles: Isle[] = [];
  readonly time = { value: 0 };
  readonly ocean: Ocean; storm = 0; private stormT = 0; flash = 0; private flashT = 3;
  private sky: THREE.Mesh; readonly skyU: SkyU = skyU();
  private far: THREE.Mesh[] = []; private landmark: THREE.Mesh | null = null; private farHaze = new THREE.Color();
  private land = landMat(this.time); private props = new Map<string, G>();
  private a1 = 70; private f1 = 0.003; private p1 = 0; private a2 = 24; private f2 = 0.009; private p2 = 0; private x0 = 0; end = 2000;
  weatherA: Sprites; weatherN: Sprites; clouds: Sprites; private cloudG = new THREE.Group();
  readonly sun: THREE.DirectionalLight; readonly hemi: THREE.HemisphereLight;
  constructor(scene: THREE.Scene, private low: boolean) {
    this.root.name = "world"; scene.add(this.root);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), skyMat(this.skyU)); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.root.add(this.sky);
    this.ocean = new Ocean(this.root, low);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.7); this.hemi = new THREE.HemisphereLight(0xffffff, 0x2a4a5a, 0.9);
    this.root.add(this.sun, this.sun.target, this.hemi);
    this.weatherA = new Sprites(this.root, dropTex(), low ? 120 : 260, true);
    this.weatherN = new Sprites(this.root, glowTex(), low ? 120 : 260, false);
    this.root.add(this.cloudG);
    this.clouds = new Sprites(this.cloudG, puffTex(), low ? 40 : 70, false, false);
  }

  // ---------------------------------------------------------------- the lane
  laneX(z: number) { return this.a1 * Math.sin(z * this.f1 + this.p1) + this.a2 * Math.sin(z * this.f2 + this.p2) - this.x0; }
  laneYaw(z: number) { const d = this.a1 * this.f1 * Math.cos(z * this.f1 + this.p1) + this.a2 * this.f2 * Math.cos(z * this.f2 + this.p2); return Math.atan2(d, 1); }
  setLane(seed: number) {
    const R = (k: number) => hash2(seed, k);
    this.a1 = 50 + R(1) * 60; this.f1 = 0.0018 + R(2) * 0.0016; this.p1 = R(3) * 6.28; this.a2 = 14 + R(4) * 20; this.f2 = 0.006 + R(5) * 0.005; this.p2 = R(6) * 6.28;
    this.x0 = 0; this.x0 = this.laneX(0);
  }
  /** water height under (x, z) */
  waterY(x: number, z: number) { return this.ocean.height(x, z); }

  // ---------------------------------------------------------------- building a stage's sea
  build(sea: Sea, seed: number, zones: Zone[], end: number) {
    this.sea = sea; this.seed = seed; this.zones = zones; this.end = end;
    this.setLane(seed);
    const S = this.skyU; S.uTop.value.set(sea.skyTop); S.uMid.value.set(sea.skyMid); S.uLow.value.set(sea.skyLow); S.uSun.value.set(sea.sun);
    S.uSunDir.value.set(sea.sunDir[0], sea.sunDir[1], sea.sunDir[2]).normalize(); S.uDisc.value = sea.night ? 260 : 650; S.uStorm.value = 0;
    this.sun.color.set(sea.sun); this.sun.intensity = sea.night ? 0.9 : 1.75; this.hemi.color.set(sea.skyMid); this.hemi.groundColor.set(sea.deep); this.hemi.intensity = sea.night ? 0.75 : 0.95;
    const O = this.ocean, U = O.U;
    O.amp = sea.wave; O.chop = sea.chop;
    U.uDeep.value.set(sea.deep); U.uShallow.value.set(sea.shallow); U.uFoam.value.set(sea.foam); U.uSkyLow.value.set(sea.skyLow); U.uSkyMid.value.set(sea.skyMid);
    U.uSun.value.set(sea.sun); U.uSunDir.value.copy(S.uSunDir.value); U.uNight.value = sea.night ? 1 : 0;
    this.storm = 0; this.stormT = 0;
    // far islands and the landmark
    for (const m of this.far) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); }
    this.far = [];
    if (this.landmark) { this.landmark.geometry.dispose(); (this.landmark.material as THREE.Material).dispose(); this.landmark.removeFromParent(); this.landmark = null; }
    this.farHaze.set(sea.fog).lerp(tmpC.set(sea.skyLow), 0.4);
    this.far.push(this.ring(560, 46, seed + 1, 0.5), this.ring(400, 30, seed + 2, 0.3));
    for (const m of this.far) this.root.add(m);
    this.landmark = this.makeLandmark(sea.landmark); if (this.landmark) this.root.add(this.landmark);
    // islands along the lane
    for (const I of this.isles) this.freeIsle(I);
    for (const g of this.props.values()) g.dispose();
    this.props.clear();
    this.isles = [];
    const R = rng(seed + 77);
    for (let z = -120; z < end + 400; z += 55 + R() * 70) {
      for (const side of [-1, 1]) {
        if (R() < 0.3) continue;
        const r = 12 + R() * 30, off = 62 + r + R() * 130, x = this.laneX(z) + side * off;
        if (zones.some((Zn) => Math.hypot(x - Zn.x, z - Zn.z) < Zn.r + r + 22)) continue;
        if (this.isles.some((I) => Math.hypot(I.x - x, I.z - z) < I.r + r + 14)) continue;
        this.isles.push(this.makeIsle(x, z, r, sea.isle, Math.floor(R() * 1e6), false));
      }
      // now and then a small cay near the lane
      if (R() < 0.14) { const x = this.laneX(z) + (R() < 0.5 ? -1 : 1) * (34 + R() * 16), r = 6 + R() * 5; if (!zones.some((Zn) => Math.hypot(x - Zn.x, z - Zn.z) < Zn.r + 20)) this.isles.push(this.makeIsle(x, z, r, sea.isle === "ice" ? "ice" : "tropic", Math.floor(R() * 1e6), false)); }
    }
    // fort islands in the fort battles
    for (const Zn of zones) if (Zn.fort) this.isles.push(this.makeIsle(Zn.x, Zn.z + Zn.r * 0.25, 26, "fortress", Math.floor(R() * 1e6), true));
    this.weatherA.clear(); this.weatherN.clear();
    this.makeClouds(seed);
  }
  private makeIsle(x: number, z: number, r: number, kind: IsleKind, seed: number, fort: boolean): Isle {
    const peak = fort ? 3.2 : kind === "volcano" ? r * 0.9 : kind === "cliff" || kind === "monsoon" || kind === "fortress" ? r * 0.45 : kind === "rock" ? r * 0.7 : kind === "ice" ? 1.4 : kind === "crystal" ? r * 0.3 : r * 0.22 + 2;
    return { x, z, r, kind: fort ? "fortress" : kind, seed, peak, fort, mesh: null, top: peak };
  }
  /** the island's height at a distance d and angle a from its centre */
  isleH(I: Isle, d: number, a: number) {
    const s = I.seed % 997, wob = fbm(Math.cos(a) * 1.7 + s, Math.sin(a) * 1.7 - s, 2, s) * 0.16;
    const u = d / I.r * (1 + wob), n = fbm(Math.cos(a) * d * 0.08 + s, Math.sin(a) * d * 0.08, 2, s + 3);
    if (u > 1.25) return -3;
    const beach = (top: number, from: number) => lerp(top, -1.6, smooth(from, 1.08, u));
    switch (I.kind) {
      case "volcano": { const h = I.peak * Math.pow(Math.max(0, 1 - u / 0.95), 1.25) * (0.9 + n * 0.12); const crater = u < 0.16 ? (0.16 - u) * I.peak * 1.3 : 0; return u > 0.9 ? beach(Math.max(0.8, h), 0.9) : Math.max(0.8, h - crater); }
      case "cliff": case "monsoon": case "fortress": case "rock": {
        const top = I.peak * (0.85 + n * 0.25), edge = I.fort ? 0.86 : 0.78, h = u < edge ? top : lerp(top, 0.7, smooth(edge, edge + 0.1, u));
        return u > 0.9 ? beach(0.7, 0.9) : h;
      }
      case "ice": return u > 0.85 ? beach(1.1, 0.85) : 1.1 + n * 0.2;
      default: { const inner = 0.9 + Math.pow(Math.max(0, 1 - u / 0.8), 1.5) * I.peak * (0.7 + n * 0.5); return u > 0.74 ? beach(inner, 0.74) : inner; }
    }
  }
  private buildIsle(I: Isle) {
    const S = this.sea, RG = 10, SG = this.low ? 26 : 34;
    const pts: number[][][] = [];
    for (let i = 0; i <= RG; i++) {
      const row: number[][] = [];
      for (let j = 0; j < SG; j++) { const a = (j / SG) * Math.PI * 2, d = (i / RG) * I.r * 1.22 + 0.01; row.push([Math.sin(a) * d, this.isleH(I, d, a), Math.cos(a) * d]); }
      pts.push(row);
    }
    const pos: number[] = [], col: number[] = [], pnt: number[] = [];
    const sand = tmpC.set(S.sand), wet = new THREE.Color(S.sand).multiplyScalar(0.72), grass = new THREE.Color(S.grass), rock = new THREE.Color(S.rock), snow = new THREE.Color("#f4f8ff"), lava = new THREE.Color("#ff6a1a"), c = new THREE.Color();
    const face = (A: number[], B: number[], C: number[]) => {
      const y = (A[1] + B[1] + C[1]) / 3, dy = Math.max(Math.abs(A[1] - B[1]), Math.abs(B[1] - C[1]), Math.abs(A[1] - C[1])), dl = Math.max(0.5, Math.hypot(A[0] - B[0], A[2] - B[2]));
      const slope = dy / dl;
      let glow = 0;
      if (y < 0.25) c.copy(wet); else if (y < 1.3) c.copy(sand); else c.copy(I.kind === "ice" ? snow : I.kind === "volcano" || I.kind === "rock" || I.kind === "fortress" ? rock : grass);
      if (slope > 0.9 && y > 0.6) c.copy(rock);
      if (I.kind === "volcano" && y > I.peak * 0.7) { c.copy(rock).multiplyScalar(0.6); if (y > I.peak * 0.86) { c.copy(lava); glow = 3; } }
      if (I.kind === "ice" && y > 0.6) c.copy(snow);
      if (I.kind === "crystal" && y > 1.2) c.set("#4a3a7a");
      const h = hash2(Math.round(A[0] * 7 + C[2] * 3), Math.round(B[2] * 5)) * 0.08 - 0.04; c.offsetHSL(0, 0, h);
      for (const P of [A, B, C]) { pos.push(P[0], P[1], P[2]); col.push(c.r, c.g, c.b); pnt.push(glow); }
    };
    const ctr = [0, this.isleH(I, 0, 0), 0];
    for (let j = 0; j < SG; j++) face(ctr, pts[0][(j + 1) % SG], pts[0][j]);
    for (let i = 0; i < RG; i++) for (let j = 0; j < SG; j++) { const a = pts[i][j], b = pts[i][(j + 1) % SG], cc = pts[i + 1][(j + 1) % SG], d = pts[i + 1][j]; face(a, b, cc); face(a, cc, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3)); g.setAttribute("paint", new THREE.BufferAttribute(new Float32Array(pnt), 1));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.computeVertexNormals();
    const parts: G[] = [g];
    // props
    const R = rng(I.seed);
    const n = I.fort ? 8 : Math.round(clamp(I.r * (I.kind === "jungle" ? 0.9 : 0.55), 2, 26));
    for (let k = 0; k < n; k++) {
      const a = R() * Math.PI * 2, u = I.fort ? 0.25 + R() * 0.25 : 0.12 + R() * 0.62, d = u * I.r, y = this.isleH(I, d, a);
      if (y < 0.9) continue;
      const key = this.propFor(I, R, d);
      if (!key) continue;
      const base = this.prop(key); const s = 0.8 + R() * 0.5;
      tQ.setFromEuler(tE.set(0, R() * 6.28, 0)); tM.compose(tP.set(Math.sin(a) * d, y - 0.15, Math.cos(a) * d), tQ, tS.set(s, s, s));
      const p = base.clone(); p.applyMatrix4(tM); parts.push(p);
    }
    if (!I.fort && I.r > 18 && R() < 0.45) { const a = R() * 6.28, d = I.r * 1.02; const p = this.prop("dock").clone(); tQ.setFromEuler(tE.set(0, a, 0)); tM.compose(tP.set(Math.sin(a) * d, 0, Math.cos(a) * d), tQ, tS.set(1, 1, 1)); p.applyMatrix4(tM); parts.push(p); }
    if (I.kind === "cliff" && I.r > 22) { const a = R() * 6.28, d = I.r * 0.5; const p = this.prop("lighthouse").clone(); tM.makeTranslation(Math.sin(a) * d, this.isleH(I, d, a) - 0.2, Math.cos(a) * d); p.applyMatrix4(tM); parts.push(p); }
    const geo = merge(parts);
    const m = new THREE.Mesh(geo, this.land); m.position.set(I.x, 0, I.z); m.frustumCulled = true; geo.computeBoundingSphere();
    this.root.add(m); I.mesh = m;
  }
  private propFor(I: Isle, R: () => number, d: number): string | null {
    const r = R();
    switch (I.kind) {
      case "tropic": return r < 0.62 ? "palm" : r < 0.78 ? "hut" : r < 0.92 ? "rock" : "bush";
      case "coral": return r < 0.55 ? "palm" : r < 0.85 ? "coralrock" : "hut";
      case "rock": return r < 0.5 ? "rock" : r < 0.85 ? "pine" : null;
      case "ice": return r < 0.5 ? "snowpine" : r < 0.8 ? "icerock" : null;
      case "volcano": return d > I.r * 0.5 ? (r < 0.5 ? "rock" : r < 0.8 ? "dead" : "palm") : null;
      case "ghost": return r < 0.45 ? "dead" : r < 0.7 ? "lantern" : r < 0.88 ? "ruin" : "rock";
      case "jungle": return r < 0.55 ? "broad" : r < 0.8 ? "palm" : r < 0.92 ? "ruin" : "hut";
      case "cliff": return r < 0.6 ? "pine" : r < 0.85 ? "rock" : "hut";
      case "gold": return r < 0.55 ? "palm" : r < 0.75 ? "goldhut" : r < 0.9 ? "goldruin" : "rock";
      case "monsoon": return r < 0.4 ? "broad" : r < 0.6 ? "pagoda" : r < 0.8 ? "pine" : "lantern";
      case "crystal": return r < 0.6 ? "crystal" : "rock";
      case "fortress": return I.fort ? (r < 0.6 ? "rock" : "ruin") : r < 0.5 ? "ruin" : r < 0.8 ? "rock" : "lantern";
    }
    return null;
  }
  private prop(key: string): G {
    let g = this.props.get(key);
    if (g) return g;
    const S = this.sea;
    switch (key) {
      case "palm": g = palm(7, 0.35, S.leaf, S.trunk); break;
      case "hut": g = hut("#c8a050"); break;
      case "goldhut": g = hut("#ffd23a"); break;
      case "rock": g = rockModel(S.rock); break;
      case "coralrock": g = rockModel("#ff8aa8"); break;
      case "icerock": g = rockModel("#bfe4ff"); break;
      case "bush": g = merge([leaf(ico(1.1, S.leaf, 0, 0.7, 0, 1.3, 0.8, 1.2, 0)), leaf(ico(0.8, "#ff7a9a", 0.7, 0.9, 0.3, 1, 1, 1, 0))]); break;
      case "pine": g = pine(8, S.leaf); break;
      case "snowpine": g = pine(7, "#e8f4ff"); break;
      case "broad": g = broadTree(8, S.leaf); break;
      case "dead": g = deadTree(6); break;
      case "lantern": g = lanternPost(S.night ? "#7affc0" : "#ffcf6a"); break;
      case "ruin": g = ruin(S.rock); break;
      case "goldruin": g = ruin("#e8c87a"); break;
      case "pagoda": g = pagoda("#c83a2a"); break;
      case "crystal": g = crystalModel(S.leaf); break;
      case "dock": g = dock(); break;
      case "lighthouse": g = lighthouse(); break;
      default: g = rockModel(S.rock);
    }
    this.props.set(key, g);
    return g;
  }
  private freeIsle(I: Isle) { if (I.mesh) { I.mesh.geometry.dispose(); I.mesh.removeFromParent(); I.mesh = null; } }
  /** pushes a ship's circle out of the islands; returns the island it touched */
  solid(x: number, z: number, r: number, out: { x: number; z: number }) {
    out.x = x; out.z = z; let hit: Isle | null = null;
    for (const I of this.isles) {
      const dx = out.x - I.x, dz = out.z - I.z; if (Math.abs(dz) > I.r + 40 || Math.abs(dx) > I.r + 40) continue;
      const rr = I.r * 0.92 + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; out.x += dx * k; out.z += dz * k; hit = I; }
    }
    return hit;
  }
  /** true when a straight shot from a to b would hit an island */
  blocked(ax: number, az: number, bx: number, bz: number) {
    for (const I of this.isles) {
      if (I.top < 2) continue;
      const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1, t = clamp(((I.x - ax) * vx + (I.z - az) * vz) / l2, 0, 1);
      if (Math.hypot(ax + vx * t - I.x, az + vz * t - I.z) < I.r * 0.7) return true;
    }
    return false;
  }

  /** two rings of far island silhouettes */
  private ring(rad: number, peak: number, seed: number, haze: number) {
    const S = this.sea, N = this.low ? 120 : 200, R = rng(seed);
    const bumps: { a: number; w: number; h: number; flat: boolean }[] = [];
    for (let i = 0; i < 16; i++) bumps.push({ a: R() * Math.PI * 2, w: 0.05 + R() * 0.16, h: (0.35 + R() * 0.65) * peak * (S.isle === "ice" ? 0.4 : 1), flat: S.isle === "cliff" || S.isle === "fortress" || S.isle === "monsoon" || R() < 0.25 });
    const hAt = (a: number) => {
      let h = -6;
      for (const b of bumps) { let d = Math.abs(a - b.a); d = Math.min(d, Math.PI * 2 - d); const t = d / b.w; if (t > 1) continue; const v = b.flat ? b.h * smooth(1, 0.7, t) : b.h * Math.pow(1 - t, S.isle === "volcano" || S.isle === "crystal" ? 1.6 : 0.8) * (0.9 + fbm(a * 30, b.h, 2, seed) * 0.15); h = Math.max(h, v); }
      return h;
    };
    const pos: number[] = [], col: number[] = [], paint: number[] = [];
    const c0 = new THREE.Color(S.rock).lerp(tmpC2.set(S.grass), 0.5), cTop = new THREE.Color(S.isle === "ice" ? "#f4f8ff" : S.grass);
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, h0 = hAt(a0), h1 = hAt(a1);
      if (h0 < 0 && h1 < 0) continue;
      const x0 = Math.sin(a0) * rad, z0 = Math.cos(a0) * rad, x1 = Math.sin(a1) * rad, z1 = Math.cos(a1) * rad;
      pos.push(x0, -8, z0, x1, -8, z1, x1, h1, z1, x0, -8, z0, x1, h1, z1, x0, h0, z0);
      for (const y of [-8, -8, h1, -8, h1, h0]) { const top = clamp(y / peak, 0, 1); tmpC.copy(c0).lerp(cTop, top); col.push(tmpC.r, tmpC.g, tmpC.b); paint.push(0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(col), 3)); g.setAttribute("paint", new THREE.BufferAttribute(new Float32Array(paint), 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, farMat(this.farHaze, haze)); m.frustumCulled = false; m.renderOrder = -5;
    return m;
  }
  /** the sea's landmark, far out on the horizon ahead */
  private makeLandmark(L: Landmark): THREE.Mesh | null {
    const P: G[] = [], S = this.sea, st = S.rock;
    const isle = (r: number, h: number, c: string) => P.push(ico(r, c, 0, h * 0.3 - r * 0.25, 0, 1.4, h / r * 0.55, 1.2, 1));
    switch (L) {
      case "lighthouse": isle(40, 30, st); P.push(cyl(7, 11, 80, "#f4f0e8", 0, 52, 0, 0, 0, 0, 12), ...[0, 1, 2].map((k) => cyl(8.2 - k * 0.8, 9.6 - k * 0.8, 9, "#d83a3a", 0, 22 + k * 24, 0, 0, 0, 0, 12)), cyl(9.5, 9.5, 2, "#2a2a2a", 0, 93, 0, 0, 0, 0, 12), gl(cyl(5.5, 5.5, 9, "#fff0a8", 0, 98, 0, 0, 0, 0, 12)), cone(7, 8, "#2a2a2a", 0, 107, 0, 0, 0, 0, 12)); break;
      case "arch": P.push(tor(60, 14, "#ff9ab0", 0, 0, 0, 0, 0, 0, 14), ico(26, "#f08aa0", -62, 6, 0, 1, 1.3, 1, 1), ico(26, "#f08aa0", 62, 6, 0, 1, 1.3, 1, 1), leaf(ico(10, S.leaf, -10, 72, 0, 2.4, 0.5, 1.4, 0))); for (let k = 0; k < 5; k++) P.push(cyl(1, 1.4, 16, S.trunk, -30 + k * 14, 70, 0, 0, 0, 0.2 - k * 0.1, 5), leaf(cone(8, 3, S.leaf, -30 + k * 14 + 2, 79, 0, 0, 0, 0, 6))); break;
      case "skullrock": isle(50, 20, st); P.push(sph(46, "#b8b4a8", 0, 50, 0, 1, 0.95, 0.9, 9), box(46, 18, 30, "#a8a498", 0, 18, 10), ...[-1, 1].map((sd) => sph(11, "#1a1a1e", sd * 18, 56, 34, 1, 1.2, 0.6, 7)), ...[-1, 1].map((sd) => gl(sph(4, "#7affc0", sd * 18, 56, 38, 1, 1, 0.4, 6))), cone(7, 14, "#1a1a1e", 0, 38, 38, Math.PI, 0, 0, 3)); break;
      case "iceberg": for (const [x, h, r] of [[0, 120, 34], [-50, 80, 26], [44, 90, 24], [90, 50, 18], [-96, 46, 16]]) P.push(cone(r, h, "#eef6ff", x, h / 2 - 12, 0, 0, x * 0.01, 0, 6), cone(r * 0.6, h * 0.6, "#a8d8f0", x + r * 0.3, h * 0.3 - 10, r * 0.4, 0, 0.4, 0, 5)); break;
      case "volcano": P.push(cone(140, 150, "#3a2e2e", 0, 60, 0, 0, 0, 0, 14), gl(cyl(22, 30, 8, "#ff6a1a", 0, 134, 0, 0, 0, 0, 14)), ...[0, 1, 2, 3].map((i) => gl(box(5, 80, 2, "#ff8a2a", -36 + i * 24, 80, 60 - i * 5, 0.4 - i * 0.25, 0, 0.12)))); break;
      case "wreck": P.push(box(26, 22, 120, "#3a3430", 0, 14, 0, 0.18, 0.3, 0.32), box(28, 4, 122, "#2a5a4a", 0, 25, 0, 0.18, 0.3, 0.32), cyl(2, 3, 90, "#3a3430", 6, 60, -10, 0.3, 0, 0.5, 6), cyl(2, 3, 70, "#3a3430", -6, 40, 30, -0.2, 0, 0.6, 6), ...[0, 1, 2, 3].map((k) => gl(sph(2.4, "#7affc0", 13, 18 + k * 3, -40 + k * 24, 1, 1, 1, 5)))); break;
      case "temple": isle(70, 24, S.grass); for (let i = 0; i < 7; i++) P.push(box(90 - i * 12, 11, 90 - i * 12, i % 2 ? "#9a9a7a" : "#8a8a6a", 0, 8 + i * 11, 0)); P.push(gl(box(12, 12, 12, "#7affb0", 0, 88, 0)), box(12, 80, 6, "#7a7a5a", 0, 36, 48, -0.6)); break;
      case "spire": for (const [x, h, w] of [[0, 160, 18], [-40, 110, 14], [38, 130, 12], [80, 80, 10], [-80, 70, 9]]) { P.push(cone(w, h, st, x, h / 2 - 10, 0, 0, x * 0.02, 0, 6)); P.push(gl(box(1.6, h * 0.6, 0.8, "#c8ecff", x + w * 0.35, h * 0.45, w * 0.3, 0, 0, 0.1))); } break;
      case "palace": isle(70, 20, S.sand); P.push(box(120, 30, 50, "#f0d8a8", 0, 22, 0), sph(26, "#ffd23a", 0, 46, 0, 1, 1.1, 1, 10), cone(6, 26, "#ffd23a", 0, 82, 0, 0, 0, 0, 8)); for (const x of [-58, -30, 30, 58]) P.push(cyl(6, 7, 64, "#f0d8a8", x, 38, 0, 0, 0, 0, 8), sph(8, "#ffd23a", x, 72, 0, 1, 1.2, 1, 8), gl(box(2, 6, 0.6, "#ffcf6a", x, 46, 6.8))); break;
      case "pagoda": P.push(box(60, 70, 50, "#b85a3a", 0, 20, 0), box(80, 30, 70, "#a84a2a", 30, 0, 10)); for (let k = 0; k < 6; k++) { const s = 1 - k * 0.12; P.push(cone(30 * s, 8, "#2a2a2a", 0, 66 + k * 14, 0, 0, Math.PI / 4, 0, 4), box(22 * s, 9, 22 * s, "#c83a2a", 0, 72 + k * 14, 0), gl(box(6 * s, 4, 0.6, "#ffcf6a", 0, 72 + k * 14, 11.4 * s))); } P.push(cone(2, 18, "#ffd23a", 0, 158, 0, 0, 0, 0, 6)); break;
      case "crystal": for (const [x, h, c] of [[-50, 120, "#7ae8ff"], [0, 170, "#b48aff"], [40, 130, "#7ae8ff"], [86, 90, "#e84aff"], [-96, 70, "#b48aff"]] as [number, number, string][]) P.push(gl(cone(16, h, c, x, h / 2 - 12, 0, 0, 0, x / 220, 5))); break;
      case "citadel": isle(80, 30, st); P.push(box(150, 34, 40, "#4a4a52", 0, 26, 0), box(156, 5, 44, "#3a3a42", 0, 44, 0)); for (const x of [-72, -36, 0, 36, 72]) { P.push(cyl(9, 11, x === 0 ? 100 : 70, "#4a4a52", x, x === 0 ? 50 : 36, -4, 0, 0, 0, 9), cone(12, 20, "#2a2a32", x, x === 0 ? 110 : 81, -4, 0, 0, 0, 9), gl(box(3, 6, 0.6, "#ffb84a", x, 46, 6.6))); } P.push(gl(box(150, 2, 2, "#ff8a3a", 0, 34, 20.5))); break;
    }
    if (!P.length) return null;
    const m = new THREE.Mesh(merge(P), farMat(this.farHaze, 0.3)); m.frustumCulled = false; m.renderOrder = -4;
    return m;
  }
  private makeClouds(seed: number) {
    const C = this.clouds, R = rng(seed + 5); C.clear();
    const col = new THREE.Color(this.sea.skyLow).lerp(tmpC.set("#ffffff"), this.sea.night ? 0.1 : 0.65).getHex();
    const n = this.low ? 26 : 46;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = 300 + R() * 260, cx = Math.sin(a) * d, cz = Math.cos(a) * d, cy = 70 + R() * 90;
      for (let k = 0; k < 1; k++) C.spawn(cx + (R() - 0.5) * 30, cy + (R() - 0.5) * 8, cz, 0, 0, 0, 2e8, 50 + R() * 70, 50, col, this.sea.night ? 0.35 : 0.6);
    }
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, cam: THREE.Camera, fx: number, fz: number) {
    this.time.value += dt;
    const cp = cam.position;
    this.sky.position.copy(cp);
    for (const m of this.far) m.position.set(cp.x, 0, cp.z);
    this.cloudG.position.set(cp.x, 0, cp.z);
    if (this.landmark) { const z = cp.z + 470, x = this.laneX(z); this.landmark.position.set(cp.x + (x - cp.x) * 0.15 + 140, -4, z); }
    this.skyU.uTime.value = this.time.value;
    const d = this.sea.sunDir; this.sun.position.set(fx + d[0] * 80, d[1] * 80, fz + d[2] * 80); this.sun.target.position.set(fx, 0, fz);
    // the storm: darker sky, taller waves, lightning
    const target = this.stormT; this.storm += (target - this.storm) * Math.min(1, dt * 0.6);
    this.skyU.uStorm.value = this.storm;
    this.ocean.amp = this.sea.wave * (1 + this.storm * 1.1); this.ocean.chop = Math.min(1, this.sea.chop + this.storm * 0.4);
    const stormy = this.storm > 0.3 || this.sea.weather === "storm";
    this.flash = Math.max(0, this.flash - dt * 3.5);
    if (stormy) { this.flashT -= dt; if (this.flashT <= 0) { this.flashT = 2.5 + Math.random() * 6; this.flash = 1; this.onThunder?.(fx + (Math.random() - 0.5) * 300, fz + 80 + Math.random() * 300); } }
    this.skyU.uFlash.value = this.flash; this.ocean.U.uFlash.value = this.flash;
    this.hemi.intensity = (this.sea.night ? 0.75 : 0.95) * (1 - this.storm * 0.35) + this.flash * 0.8;
    // islands: build the near ones, free the far ones; the nearest calm the water
    const near: Isle[] = [];
    for (const I of this.isles) {
      const dd = Math.hypot(I.x - cp.x, I.z - cp.z);
      if (dd < 640 && !I.mesh) this.buildIsle(I);
      else if (dd > 900 && I.mesh) this.freeIsle(I);
      if (dd < 420) near.push(I);
    }
    near.sort((a, b) => Math.hypot(a.x - fx, a.z - fz) - a.r - (Math.hypot(b.x - fx, b.z - fz) - b.r));
    this.ocean.isl = near.length > 12 ? near.slice(0, 12) : near;
    this.ocean.update(dt, cp.x, cp.z);
    this.weather(dt, cp.y, fx, fz);
    this.weatherA.update(dt); this.weatherN.update(dt); this.clouds.update(0);
  }
  /** lightning strikes somewhere: the game draws the bolt and plays the thunder */
  onThunder: ((x: number, z: number) => void) | null = null;
  setStorm(k: number) { this.stormT = k; }
  private wT = 0;
  private weather(dt: number, cy: number, fx: number, fz: number) {
    const w = this.storm > 0.3 ? "storm" : this.sea.weather; if (w === "none") return;
    this.wT += dt;
    const rate = (this.low ? 0.5 : 1) * (w === "rain" || w === "storm" ? 110 : w === "snow" ? 50 : w === "motes" ? 16 : w === "mist" ? 8 : 34);
    let n = Math.floor(this.wT * rate); if (n <= 0) return; this.wT -= n / rate; n = Math.min(n, 10);
    for (let i = 0; i < n; i++) {
      const x = fx + (Math.random() - 0.5) * 70, z = fz + (Math.random() - 0.3) * 70, y = cy * 0.6 + 6 + Math.random() * 16;
      switch (w) {
        case "snow": this.weatherN.spawn(x, y, z, 0.8, -1.6, 0.2, 6, 0.16, 0.16, 0xffffff, 0.9); break;
        case "ash": this.weatherN.spawn(x, y, z, 0.8, -0.8, 0.1, 6, 0.14, 0.12, 0x8a8078, 0.7); break;
        case "petals": this.weatherN.spawn(x, y, z, 1.6, -1.0, 0.5, 6, 0.2, 0.18, 0xffa8d0, 0.95); break;
        case "rain": case "storm": this.weatherA.spawn(x, y, z, w === "storm" ? 5 : 1.2, -26, 0.6, 0.7, 0.07, 0.07, 0xb8d0e8, 0.45, 0, 0, 16); break;
        case "motes": this.weatherN.spawn(x, 1 + Math.random() * 5, z, (Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.6, 5, 0.25, 0.25, this.sea.id === "ghost" ? 0x7affc0 : this.sea.id === "abyss" ? 0xc8a8ff : 0xffe8a0, 0.9); break;
        case "mist": this.weatherN.spawn(x, 2 + Math.random() * 4, z, 1.2, 0, 0.3, 7, 6, 12, 0xd8dee2, 0.12); break;
      }
    }
  }
  dispose() {
    for (const I of this.isles) this.freeIsle(I);
    for (const g of this.props.values()) g.dispose();
    for (const m of [...this.far, this.sky, ...(this.landmark ? [this.landmark] : [])]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); }
    this.ocean.dispose(); this.land.dispose(); this.weatherA.dispose(); this.weatherN.dispose(); this.clouds.dispose();
    this.root.removeFromParent();
  }
}
