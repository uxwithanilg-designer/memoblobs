// Wishwater Isles' islands: a new island shape for every stage — a wavy coastline with sandy beaches, rolling grass
// with noise-painted meadows, rocky slopes, a hill or volcano, winding paths from the village to every zone, flattened
// play zones (village, pier, beach, grove, hill, farm, cove, ruins) — built as one vertex-coloured mesh with a height
// grid for walking, a soft procedural detail pattern, glowing lava on Ember Peak and the raccoons' gloom.
import * as THREE from "three";
import { GLOOM_GLSL, type WorldUniforms } from "./mat";
import type { Island } from "./islands";

export const SIZE = 300, HALF = SIZE / 2, GRID = 168;
export type ZoneTag = "village" | "pier" | "beach" | "grove" | "hill" | "farm" | "cove" | "ruins";
export interface Zone { tag: ZoneTag; x: number; z: number; r: number; y: number; ang: number; coastX: number; coastZ: number }

function hash(x: number, y: number, s: number) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, s: number, oct = 4) { let t = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); f *= 2.03; a *= 0.5; } return t; }
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Terrain {
  readonly heights = new Float32Array((GRID + 1) * (GRID + 1));
  mesh: THREE.Mesh | null = null; zones: Zone[] = []; seed = 1; R0 = 100;
  private lobes = [0, 0, 0, 0, 0, 0]; peak = { x: 0, z: 0, h: 0, crater: false };
  paths: [number, number, number, number][] = [];
  private mat: THREE.MeshLambertMaterial;
  constructor(private scene: THREE.Scene, private u: WorldUniforms, private shadows: boolean) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float glow; varying float vGlow; varying vec3 vWP2;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow; vWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform float uTime; uniform float uNight; varying float vGlow; varying vec3 vWP2;
${GLOOM_GLSL}
float tHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float tNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(tHash(i), tHash(i + vec2(1, 0)), f.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), f.x), f.y); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
  {
    // soft painted detail: blotches of light and dark, a grain, tiny flower specks on the grass
    float n = tNoise(vWP2.xz * 0.35) * 0.6 + tNoise(vWP2.xz * 1.7) * 0.4;
    diffuseColor.rgb *= 0.9 + n * 0.2;
    float speck = step(0.985, tHash(floor(vWP2.xz * 2.2))) * step(0.5, vWP2.y) * (1.0 - vGlow);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.85), speck * 0.35);
    float wEdge = 0.0;
    diffuseColor.rgb = wishGloom(diffuseColor.rgb, vWP2, wEdge);
    diffuseColor.rgb += uWave * wEdge * 0.35;
  }`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (vGlow > 0.01) totalEmissiveRadiance += vec3(1.0, 0.42, 0.1) * vGlow * (0.9 + 0.35 * sin(uTime * 2.0 + vWP2.x * 0.3 + vWP2.z * 0.2));`);
    };
    this.mat.customProgramCacheKey = () => "wish-terrain";
  }

  /** the coast's distance from the middle at angle a */
  coast(a: number) {
    const L = this.lobes;
    return this.R0 * (1 + 0.1 * Math.sin(2 * a + L[0]) + 0.07 * Math.sin(3 * a + L[1]) + 0.05 * Math.sin(5 * a + L[2]) + 0.03 * Math.sin(7 * a + L[3]));
  }
  private raw(x: number, z: number) {
    const d = Math.hypot(x, z), a = Math.atan2(z, x), rc = this.coast(a) + (fbm(x * 0.03, z * 0.03, this.seed + 5, 3) - 0.5) * 10, t = d / rc;
    if (t > 1) return Math.max(-9, -0.5 - (t - 1) * 70);
    let h = sstep(1.0, 0.86, t) * 1.5 + 0.0;
    h += (fbm(x * 0.022, z * 0.022, this.seed, 4) - 0.45) * 3.2 * sstep(0.95, 0.6, t);
    const pd = Math.hypot(x - this.peak.x, z - this.peak.z);
    let ph = this.peak.h * Math.exp(-(pd * pd) / (2 * 20 * 20));
    if (this.peak.crater) ph -= this.peak.h * 0.45 * Math.exp(-(pd * pd) / (2 * 6 * 6));
    h += ph * sstep(1.0, 0.75, t);
    return h - 0.5 * sstep(0.97, 1.0, t);
  }

  build(isl: Island, seed: number) {
    this.seed = seed; const R = mulberry(seed);
    this.R0 = 96 + R() * 14;
    for (let i = 0; i < this.lobes.length; i++) this.lobes[i] = R() * 6.28;
    const pa = R() * 6.28, pr = 30 + R() * 25;
    this.peak = { x: Math.cos(pa) * pr, z: Math.sin(pa) * pr, h: isl.lava ? 26 : isl.id === "frost" ? 20 : 12 + R() * 8, crater: !!isl.lava };
    // zones: the village near the middle, the others around a ring, away from the hill
    const tags: ZoneTag[] = ["pier", "beach", "grove", "farm", "cove", "ruins", "hill"];
    const zones: Zone[] = [];
    const vx = -Math.cos(pa) * 8, vz = -Math.sin(pa) * 8;
    zones.push({ tag: "village", x: vx, z: vz, r: 24, y: 0, ang: 0, coastX: 0, coastZ: 0 });
    const start = pa + Math.PI / 7 + R() * 0.3;
    for (let i = 0; i < tags.length; i++) {
      const tag = tags[i], a = start + (i / tags.length) * Math.PI * 2 * 0.86;
      const rc = this.coast(a), rr = tag === "pier" || tag === "beach" || tag === "cove" ? rc * 0.72 : tag === "hill" ? Math.min(rc * 0.55, pr) : rc * 0.56;
      const ang = tag === "hill" ? pa : a;
      zones.push({ tag, x: Math.cos(ang) * rr, z: Math.sin(ang) * rr, r: tag === "hill" ? 16 : 21, y: 0, ang, coastX: Math.cos(ang) * rc, coastZ: Math.sin(ang) * rc });
    }
    this.zones = zones;
    // zone floors: flattened to a comfortable height (the hill keeps its top)
    for (const zz of zones) { const h0 = this.raw(zz.x, zz.z); zz.y = zz.tag === "hill" ? Math.max(2, h0) : Math.min(2.6, Math.max(zz.tag === "pier" || zz.tag === "beach" || zz.tag === "cove" ? 0.7 : 1.2, h0)); }
    // winding paths from the village to every zone
    this.paths = [];
    for (let i = 1; i < zones.length; i++) {
      const a = zones[0], b = zones[i], steps = 10; let px = a.x, pz = a.z;
      for (let k = 1; k <= steps; k++) { const t = k / steps, w = Math.sin(t * Math.PI) * 9 * (R() - 0.5); const nx = a.x + (b.x - a.x) * t + (b.z - a.z) / 60 * w, nz = a.z + (b.z - a.z) * t - (b.x - a.x) / 60 * w; this.paths.push([px, pz, nx, nz]); px = nx; pz = nz; }
    }
    // the height grid
    const H = this.heights, step = SIZE / GRID;
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
      const x = -HALF + i * step, z = -HALF + j * step;
      let h = this.raw(x, z);
      for (const zz of zones) { const d = Math.hypot(x - zz.x, z - zz.z); if (d < zz.r * 1.5) { const w = sstep(zz.r * 1.5, zz.r * 0.7, d); h = h + (zz.y - h) * w; } }
      const pd = this.pathDist(x, z); if (pd < 4 && h > 0.6) h = h + (Math.min(h, 3) - h) * sstep(4, 0, pd) * 0.6;
      H[j * (GRID + 1) + i] = h;
    }
    this.buildMesh(isl);
  }
  pathDist(x: number, z: number) {
    let best = 1e9;
    for (const [ax, az, bx, bz] of this.paths) {
      const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
      const ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez; if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
  private buildMesh(isl: Island) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    const g = new THREE.PlaneGeometry(SIZE, SIZE, GRID, GRID); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute, n = pos.count, colors = new Float32Array(n * 3), glow = new Float32Array(n);
    for (let k = 0; k < n; k++) { const i = k % (GRID + 1), j = Math.floor(k / (GRID + 1)); pos.setY(k, this.heights[j * (GRID + 1) + i]); }
    g.computeVertexNormals();
    const nor = g.attributes.normal as THREE.BufferAttribute;
    const C = (s: string) => new THREE.Color(s);
    const sand = C(isl.sand), wetSand = C(isl.sand).multiplyScalar(0.78), grass = C(isl.grass), grass2 = C(isl.grass2), rock = C(isl.rock), cliff = C(isl.cliff), peak = C(isl.peak), path = C(isl.path), deep = C(isl.deep).lerp(C(isl.sand), 0.35);
    const c = new THREE.Color(), tmp = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const x = pos.getX(k), z = pos.getZ(k), h = pos.getY(k), ny = nor.getY(k);
      const m = fbm(x * 0.05, z * 0.05, this.seed + 3, 3);
      if (h < -0.3) c.copy(wetSand).lerp(deep, Math.min(1, (-h - 0.3) / 5));
      else if (h < 0.9) c.copy(sand).lerp(wetSand, sstep(0.5, -0.3, h));
      else { c.copy(grass).lerp(grass2, sstep(0.38, 0.62, m)); tmp.copy(sand); c.lerp(tmp, sstep(1.3, 0.9, h)); }
      if (h > 0.6 && ny < 0.86) c.lerp(h > 6 ? cliff : rock, sstep(0.86, 0.66, ny));
      if (h > 9) c.lerp(peak, sstep(9, 16, h) * 0.8);
      if (h > 0.8) { const pd = this.pathDist(x, z); if (pd < 2.2) c.lerp(path, sstep(2.2, 1.0, pd) * 0.9); }
      if (isl.lava && h > 0.8) {
        const lv = Math.abs(fbm(x * 0.03, z * 0.03, this.seed + 11, 3) - 0.5);
        const pdk = Math.hypot(x - this.peak.x, z - this.peak.z);
        let gl = sstep(0.035, 0.0, lv) * (1 - this.zoneCore(x, z));
        if (this.peak.crater && pdk < 7) gl = Math.max(gl, sstep(7, 3, pdk));
        glow[k] = gl; if (gl > 0) c.lerp(C("#FF6A1A"), gl * 0.8);
      }
      if (isl.snow && h > 1 && ny > 0.8) c.lerp(C("#FFFFFF"), 0.25);
      colors[k * 3] = c.r; colors[k * 3 + 1] = c.g; colors[k * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.setAttribute("glow", new THREE.BufferAttribute(glow, 1));
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.receiveShadow = this.shadows; mesh.frustumCulled = false;
    this.scene.add(mesh); this.mesh = mesh;
  }
  /** 1 inside a zone's flat floor, falling to 0 at its edge */
  zoneCore(x: number, z: number) { let w = 0; for (const zz of this.zones) w = Math.max(w, sstep(zz.r, zz.r * 0.6, Math.hypot(x - zz.x, z - zz.z))); return w; }
  /** ground height at x, z (bilinear over the grid) */
  height(x: number, z: number) {
    const fx = (x + HALF) / SIZE * GRID, fz = (z + HALF) / SIZE * GRID;
    if (fx < 0 || fz < 0 || fx >= GRID || fz >= GRID) return -9;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = GRID + 1, H = this.heights;
    const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  /** a texture of the heights for the sea's shallows and foam */
  heightTexture(): THREE.DataTexture {
    const W = GRID + 1, data = new Uint8Array(W * W * 4);
    for (let k = 0; k < W * W; k++) { const h = this.heights[k], v = Math.max(0, Math.min(255, Math.round((h + 10) / 14 * 255))); data[k * 4] = v; data[k * 4 + 1] = v; data[k * 4 + 2] = v; data[k * 4 + 3] = 255; }
    const t = new THREE.DataTexture(data, W, W, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  dispose() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } this.mat.dispose(); }
}
export function mulberry(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
