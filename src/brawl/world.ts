// The sky country a Skybrawl Aces stage is fought over: a 6 km square of faceted low-poly land built once per stage —
// islands of patchwork farms, atolls round lagoons, mesas and canyons, fjords, autumn hills, terraced valleys, dunes,
// a volcano, ice shelves, storm-beaten islets, harbour towns or plateaus above a sea of clouds — every face its own
// flat colour (fields, forests, sand, rock, snow). Round it: an animated faceted sea that is turquoise over the
// shallows with foam at the shore, puffy low-poly clouds that thin out as you fly through them, villages with
// windmills whose sails turn, lighthouses, trees and towers, a painted sky with the sun or the moon and stars, and
// the weather drifting past the camera. groundAt() is the very same ground in numbers, for crashes and low flying.
import * as THREE from "three";
import { glowTex, petalTex, rnd, sparkTex } from "./art/kit";
import { cloudGeo, sailsGeo, sceneryGeo } from "./art/models";
import { lookAt, skyOf, type Look, type PropKind, type Sky, type SkyId, type TimeOfDay } from "./skies";

export const HALF = 3000;
/** fly farther out than this and you're turned back to the fight */
export const ARENA = 2500;

const SKY_VS = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunC; uniform vec3 sunD; uniform float night; varying vec3 vP;
void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(smoothstep(0.0, 0.62, h), 0.8)) : mix(low, mid, smoothstep(-0.12, 0.0, h));
 float s = max(dot(vP, sunD), 0.0);
 c += sunC * (smoothstep(0.9993, 0.9996, s) * (1.6 - night * 0.6) + pow(s, 14.0) * 0.28 + pow(s, 3.0) * 0.1 * (1.0 - night));
 gl_FragColor = vec4(c, 1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const WATER_VS = `uniform float t; uniform float amp; varying vec3 vW;
#include <fog_pars_vertex>
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float d = length(position.xz);
  float a = amp * (1.0 - smoothstep(1100.0, 1700.0, d));
  wp.y += (sin(wp.x * 0.045 + t * 1.1) * 0.55 + sin(wp.z * 0.06 - t * 0.9) * 0.45 + sin((wp.x + wp.z) * 0.028 + t * 0.6) * 0.6) * a;
  vW = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = `uniform sampler2D hmap; uniform vec3 shallow; uniform vec3 deep; uniform vec3 foamC; uniform vec3 sunD; uniform vec3 sunC; uniform vec3 skyC; uniform float halfSize; uniform float t; uniform float clouds; varying vec3 vW;
#include <fog_pars_fragment>
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.y < 0.0) n = -n;
  vec2 uv = (vW.xz + halfSize) / (2.0 * halfSize);
  float g = texture2D(hmap, uv).r;
  float depth = 1.0 - smoothstep(0.35, 0.74, g);
  vec3 base = mix(shallow, deep, depth);
  vec3 V = normalize(cameraPosition - vW);
  float lam = max(dot(n, sunD), 0.0);
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 c = base * (0.6 + 0.55 * lam) + skyC * fres * 0.4;
  vec3 H = normalize(sunD + V); c += sunC * pow(max(dot(n, H), 0.0), 90.0) * 0.9 * (1.0 - clouds);
  float shore = smoothstep(0.72, 0.8, g) * (1.0 - smoothstep(0.83, 0.86, g));
  float wave = 0.55 + 0.45 * sin(t * 1.8 + (vW.x + vW.z) * 0.08);
  c = mix(c, foamC, clamp(shore * wave * (1.0 - clouds * 0.6), 0.0, 1.0));
  if (clouds > 0.5) { float puff = 0.5 + 0.5 * sin(vW.x * 0.01 + t * 0.1) * sin(vW.z * 0.012 - t * 0.08); c = mix(c, vec3(1.0), puff * 0.25); }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ---------------------------------------------------------------- noise (the same in the mesh and in groundAt)
function hash2(x: number, y: number, s: number) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number, s: number, oct: number, rough: number) {
  let h = 0, amp = 1, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { h += vnoise(x * f, z * f, s + o * 31) * amp; n += amp; amp *= rough; f *= 2.03; }
  return h / n;
}
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const tc = new THREE.Color(), tc2 = new THREE.Color();

export class World {
  readonly sky: Sky;
  private seed: number;
  scene: THREE.Scene;
  group = new THREE.Group();
  hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points; private weather: THREE.Points; private glows: THREE.Points | null = null;
  private clouds: THREE.Group = new THREE.Group(); private cloudMat: THREE.MeshStandardMaterial;
  private water: THREE.Mesh; private waterU: Record<string, THREE.IUniform>; private farWater: THREE.Mesh;
  private wPos: Float32Array; private wVel: Float32Array;
  private sails: THREE.InstancedMesh | null = null; private sailAt: THREE.Matrix4[] = [];
  /** the sea's height */
  sea: number;
  /** the height grid (the terrain mesh's vertices) */
  private N: number; private seg: number; private H: Float32Array;
  private quality: "low" | "medium" | "high";
  private disposables: { dispose(): void }[] = [];
  cur: Look; private tgt: Look;
  /** places on open water (for ships) and on open flat land (for ground targets) */
  seaSpots: THREE.Vector3[] = []; landSpots: THREE.Vector3[] = [];
  /** a moment of lightning */
  flash = 0;
  private lavaY = -1; private lava: THREE.Mesh | null = null; private glowT!: THREE.Texture;
  /** a good height for the fight: well above most of the ground */
  battleY = 200;

  constructor(scene: THREE.Scene, sky: SkyId, seed: number, time: TimeOfDay, quality: "low" | "medium" | "high", shadows: boolean) {
    this.scene = scene; this.sky = skyOf(sky); this.seed = seed; this.quality = quality;
    scene.add(this.group);
    const S = this.sky;
    this.sea = 0;
    this.cur = lookAt(S, time); this.tgt = lookAt(S, time);
    const R = rnd(seed);

    // ---- the sky dome, the stars
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0.4, 0.4, 0.8).normalize() }, night: { value: 0 } };
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
    this.skyMesh.renderOrder = -10; this.skyMesh.frustumCulled = false; scene.add(this.skyMesh);
    const spark = sparkTex(), glow = glowTex(), petal = petalTex(); this.disposables.push(spark, glow, petal); this.glowT = glow;
    const sp = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) { const a = R() * Math.PI * 2, h = 0.04 + R() * 0.96, r = 8500; sp[i * 3] = Math.cos(a) * r * Math.sqrt(1 - h * h); sp[i * 3 + 1] = h * r; sp[i * 3 + 2] = Math.sin(a) * r * Math.sqrt(1 - h * h); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ map: spark, size: 7, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; scene.add(this.stars);

    // ---- light
    this.hemi = new THREE.HemisphereLight(0xffffff, new THREE.Color(S.ground[1]), 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = shadows;
    if (shadows) { this.sun.shadow.mapSize.set(1024, 1024); const c = this.sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.near = 1; c.far = 300; this.sun.shadow.bias = -0.0006; }
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog(new THREE.Color(this.cur.fog), 700, quality === "low" ? 3400 : 4600);

    // ---- the ground, the sea, the clouds, the things on the ground, the weather
    this.N = quality === "low" ? 104 : quality === "medium" ? 136 : 168;
    this.seg = (HALF * 2) / this.N;
    this.H = new Float32Array((this.N + 1) * (this.N + 1));
    this.buildTerrain(R);
    const { water, far, u } = this.buildWater();
    this.water = water; this.farWater = far; this.waterU = u;
    this.cloudMat = this.buildClouds(R);
    this.buildProps(R);
    const WN = quality === "low" ? 220 : 480;
    this.wPos = new Float32Array(WN * 3); this.wVel = new Float32Array(WN * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(this.wPos, 3));
    const wk = S.weather;
    const wc: Record<string, [number, number, number]> = { snow: [0xffffff, 2.4, 0.9], ash: [0x6a5a54, 2.2, 0.8], rain: [0xa8c8f0, 1.3, 0.65], sand: [0xe8c898, 1.8, 0.55], petals: [0xffb8d0, 3.2, 0.95], leaves: [0xe8803a, 3.0, 0.95], fireflies: [0xffe28a, 2.2, 0.95], sparkles: [0xfff4c8, 2.4, 0.8], clear: [0xffffff, 1, 0] };
    const [col, size, op] = wc[wk] ?? wc.clear;
    this.weather = new THREE.Points(wg, new THREE.PointsMaterial({ map: wk === "petals" || wk === "leaves" ? petal : wk === "fireflies" ? glow : spark, size, transparent: true, depthWrite: false, opacity: op, color: col, blending: wk === "fireflies" || wk === "sparkles" ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.weather.frustumCulled = false; scene.add(this.weather);
    for (let i = 0; i < WN; i++) this.spawnW(i, new THREE.Vector3(), true);
    this.light(10, 0, new THREE.Vector3());
  }

  // ---------------------------------------------------------------- the ground in numbers
  /** the land's shape at (x, z) before it is laid on the grid */
  private shape(x: number, z: number) {
    const S = this.sky, s = this.seed, f = 1 / 760;
    let h = fbm(x * f, z * f, s, 5, S.rough);
    switch (S.terrain) {
      case "isles": h = h * 1.05; break;
      case "atoll": {
        // rings of sand and palms round lagoons, plus the odd sandbar
        let r = 0, lag = 0;
        for (let k = 0; k < 4; k++) { const ax = (hash2(k, 1, s) - 0.5) * 3600, az = (hash2(k, 2, s) - 0.5) * 3600, R0 = 260 + hash2(k, 3, s) * 300; const d = Math.hypot(x - ax, z - az); r = Math.max(r, Math.exp(-(((d - R0) / 80) ** 2)) * (0.75 + 0.25 * vnoise(x / 90, z / 90, s + 5))); lag = Math.max(lag, Math.exp(-((d / (R0 * 1.15)) ** 4))); }
        h = 0.3 + lag * 0.13 + r * 0.36 + (h - 0.5) * 0.2; break;
      }
      case "mesa": { const c = 1 - Math.abs(vnoise(x / 520, z / 520, s + 9) * 2 - 1); h = h > 0.5 ? 0.62 + Math.floor((h - 0.5) * 14) * 0.035 : h * 0.9; if (c > 0.86) h -= (c - 0.86) * 3.2; break; }
      case "fjord": { const r = 1 - Math.abs(fbm(x / 1100, z / 1100, s + 3, 3, 0.5) * 2 - 1); h = h * 0.55 + r * 0.6; if (r > 0.82) h -= (r - 0.82) * 2.4; break; }
      case "hills": h = 0.3 + h * 0.62; break;
      case "terraces": { const q = 0.055; const t = h / q, i = Math.floor(t), fr = t - i; h = (i + sstep(0.82, 1, fr)) * q; break; }
      case "dunes": { const w = Math.sin(x * 0.006 + vnoise(x / 400, z / 400, s) * 4) * 0.5 + 0.5; h = 0.34 + w * w * 0.12 + h * 0.22; const o = vnoise(x / 900, z / 900, s + 7); if (o < 0.22) h -= (0.22 - o) * 1.6; break; }
      case "volcano": { const d = Math.hypot(x - 300, z + 200) / 1100; h = Math.max(h * 0.85, d < 1 ? (1 - d) * 0.8 - (d < 0.14 ? (0.14 - d) * 2.6 : 0) + 0.2 : 0); break; }
      case "glacier": { h = h > 0.5 ? 0.56 + Math.floor((h - 0.5) * 8) * 0.03 : h; break; }
      case "stormsea": h = 0.2 + Math.pow(h, 2.4) * 1.5; break;
      case "city": h = h > 0.52 ? 0.54 + (h - 0.52) * 0.35 : h; break;
      case "floating": { const k = sstep(0.5, 0.56, h); h = -0.1 + k * (0.56 + (h - 0.5) * 0.9 + vnoise(x / 120, z / 120, s + 4) * 0.04); break; }
    }
    let y = (h - S.sea) * S.height * 1.8;
    // fade to sea at the far edges
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > HALF * 0.86) y += (-40 - y) * Math.min(1, (edge - HALF * 0.86) / (HALF * 0.14));
    return y;
  }
  /** the ground's height at (x, z), exactly as the faceted mesh has it */
  groundAt(x: number, z: number) {
    const N = this.N, g = this.seg;
    const fx = (x + HALF) / g, fz = (z + HALF) / g;
    if (fx < 0 || fz < 0 || fx >= N || fz >= N) return -40;
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, W = N + 1, H = this.H;
    const a = H[iz * W + ix], b = H[(iz + 1) * W + ix], c = H[(iz + 1) * W + ix + 1], d = H[iz * W + ix + 1];
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }
  /** ground or sea, whichever is higher */
  floorAt(x: number, z: number) { const g = this.groundAt(x, z); return g > this.sea ? g : this.sea; }

  private buildTerrain(R: () => number) {
    const S = this.sky, N = this.N, W = N + 1, g = this.seg, H = this.H;
    for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++) H[iz * W + ix] = this.shape(ix * g - HALF, iz * g - HALF);
    // the fight happens above the high ground of the middle of the map
    const mid: number[] = [];
    for (let iz = Math.floor(N * 0.15); iz <= N * 0.85; iz += 2) for (let ix = Math.floor(N * 0.15); ix <= N * 0.85; ix += 2) mid.push(Math.max(this.sea, H[iz * W + ix]));
    mid.sort((a, b) => a - b);
    this.battleY = mid[Math.floor(mid.length * 0.9)] + 170;
    // a non-indexed grid: every triangle its own flat colour
    const tris = N * N * 2, pos = new Float32Array(tris * 9), colA = new Float32Array(tris * 9);
    const C = S.ground.map((c) => new THREE.Color(c)), F = S.fields.map((c) => new THREE.Color(c));
    const top = S.height * 1.8 * (1 - S.sea);
    const ang = R() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang), cell = 110 + R() * 60;
    let k = 0;
    const put = (x: number, y: number, z: number) => { pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; k += 3; };
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3();
    const face = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number) => {
      const ya = H[az * W + ax], yb = H[bz * W + bx], yc = H[cz * W + cx];
      const x0 = ax * g - HALF, z0 = az * g - HALF, x1 = bx * g - HALF, z1 = bz * g - HALF, x2 = cx * g - HALF, z2 = cz * g - HALF;
      const start = k;
      put(x0, ya, z0); put(x1, yb, z1); put(x2, yc, z2);
      e1.set(x1 - x0, yb - ya, z1 - z0); e2.set(x2 - x0, yc - ya, z2 - z0); nn.crossVectors(e1, e2).normalize(); if (nn.y < 0) nn.negate();
      const mx = (x0 + x1 + x2) / 3, mz = (z0 + z1 + z2) / 3, my = (ya + yb + yc) / 3, slope = 1 - nn.y, kk = (my - this.sea) / Math.max(1, top);
      let c: THREE.Color;
      if (my < this.sea - 1.5) c = tc.copy(C[0]).multiplyScalar(0.8);
      else if (my < this.sea + 3 && S.terrain !== "floating") c = C[0];
      else if (slope > 0.42) c = tc.copy(C[4]).lerp(C[2], Math.max(0, 0.6 - slope));
      else if (kk > 0.72 && S.terrain !== "dunes" && S.terrain !== "atoll") c = C[5];
      else if (kk > 0.46) c = tc.copy(C[2]).lerp(C[4], (kk - 0.46) * 1.6);
      else {
        const forest = vnoise(mx / 240, mz / 240, this.seed + 11);
        const fx = (mx * ca - mz * sa) / cell, fz = (mx * sa + mz * ca) / (cell * 0.7);
        const fh = hash2(Math.floor(fx), Math.floor(fz), this.seed + 3);
        if (forest > 0.62 && S.terrain !== "dunes") c = C[3];
        else if (slope < 0.14 && fh < 0.7 && S.fields.length) c = F[Math.floor(fh / 0.7 * F.length) % F.length];
        else c = C[1];
      }
      // lava in the volcano's crater and down its flanks
      if (S.terrain === "volcano") { const d = Math.hypot(mx - 300, mz + 200); if (d < 150 && my > top * 0.5) c = tc2.set("#FF6A1A"); else if (d < 700 && vnoise(Math.atan2(mz + 200, mx - 300) * 3, d / 300, this.seed) > 0.78 && my > this.sea + 10) c = tc2.set("#E8501A"); }
      const j = 0.94 + hash2(Math.floor(mx), Math.floor(mz), 7) * 0.12;
      for (let q = 0; q < 3; q++) { colA[start + q * 3] = c.r * j; colA[start + q * 3 + 1] = c.g * j; colA[start + q * 3 + 2] = c.b * j; }
    };
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      // the same split as groundAt: (a, b, d) and (b, c, d)
      face(ix, iz, ix, iz + 1, ix + 1, iz); face(ix, iz + 1, ix + 1, iz + 1, ix + 1, iz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colA, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0, emissive: S.terrain === "volcano" ? 0x2a0800 : 0x000000 });
    this.disposables.push(geo, mat);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = this.sun.castShadow;
    this.group.add(m);
    if (S.terrain === "volcano") {
      this.lavaY = this.groundAt(300, -200) + 2;
      const lm = new THREE.MeshBasicMaterial({ color: 0xff7a2a, fog: true });
      this.lava = new THREE.Mesh(new THREE.CircleGeometry(150, 12).rotateX(-Math.PI / 2), lm); this.lava.position.set(300, this.lavaY, -200);
      this.disposables.push(lm, this.lava.geometry); this.group.add(this.lava);
    }
    // where things can go
    for (let i = 0; i < 900 && (this.landSpots.length < 60 || this.seaSpots.length < 40); i++) {
      const x = (R() - 0.5) * HALF * 1.5, z = (R() - 0.5) * HALF * 1.5, y = this.groundAt(x, z);
      if (y < this.sea - 25 && this.seaSpots.length < 40 && this.minGround(x, z, 160) < this.sea - 6) this.seaSpots.push(new THREE.Vector3(x, this.sea, z));
      else if (y > this.sea + 6 && this.landSpots.length < 60 && this.rough(x, z) < 18) this.landSpots.push(new THREE.Vector3(x, y, z));
    }
  }
  private minGround(x: number, z: number, r: number) { let m = this.groundAt(x, z); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; m = Math.max(m, this.groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return m; }
  /** how uneven the ground is round (x, z) */
  rough(x: number, z: number) { const c = this.groundAt(x, z); let d = 0; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; d = Math.max(d, Math.abs(this.groundAt(x + Math.cos(a) * 40, z + Math.sin(a) * 40) - c)); } return d; }

  private buildWater() {
    const S = this.sky, N = this.N, W = N + 1, H = this.H;
    // the ground under the sea as a small height map: shallows glow turquoise, the shore gets foam
    const tex = new Uint8Array(W * W * 4);
    for (let i = 0; i < W * W; i++) { const v = Math.max(0, Math.min(255, Math.round(((H[i] - this.sea + 60) / 80) * 255))); tex[i * 4] = v; tex[i * 4 + 1] = v; tex[i * 4 + 2] = v; tex[i * 4 + 3] = 255; }
    const dt = new THREE.DataTexture(tex, W, W, THREE.RGBAFormat); dt.magFilter = THREE.LinearFilter; dt.minFilter = THREE.LinearFilter; dt.needsUpdate = true;
    const clouds = S.terrain === "floating" ? 1 : 0;
    const u: Record<string, THREE.IUniform> = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      hmap: { value: dt }, shallow: { value: new THREE.Color(S.shallow) }, deep: { value: new THREE.Color(S.deep) }, foamC: { value: new THREE.Color(clouds ? "#FFFFFF" : "#F4FBFF") },
      sunD: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, sunC: { value: new THREE.Color() }, skyC: { value: new THREE.Color() }, halfSize: { value: HALF }, t: { value: 0 }, amp: { value: clouds ? 3.2 : S.weather === "rain" ? 2.6 : 1.5 }, clouds: { value: clouds },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: WATER_VS, fragmentShader: WATER_FS, fog: true });
    const n = this.quality === "low" ? 72 : 110;
    const g = new THREE.PlaneGeometry(3600, 3600, n, n); g.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(g, mat); water.position.y = this.sea; water.frustumCulled = false;
    const fg = new THREE.PlaneGeometry(40000, 40000, 1, 1); fg.rotateX(-Math.PI / 2);
    const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color(S.deep), fog: true });
    const far = new THREE.Mesh(fg, fm); far.position.y = this.sea - 1.2; far.renderOrder = -2;
    this.disposables.push(dt, mat, g, fg, fm);
    this.group.add(water, far);
    return { water, far, u };
  }
  private buildClouds(R: () => number) {
    const S = this.sky;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, color: new THREE.Color(S.cloud), emissive: new THREE.Color(S.cloud), emissiveIntensity: 1 });
    // a cloud thins out (dithered) as the camera nears it, so flying through one never hides your plane
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vCamD;").replace("#include <project_vertex>", "#include <project_vertex>\nvCamD = -mvPosition.z;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vCamD;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n{ float fa = smoothstep(30.0, 150.0, vCamD); float dz = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (dz > fa) discard; }");
    };
    mat.customProgramCacheKey = () => "brawl-cloud";
    this.disposables.push(mat);
    const shapes = 6, per = this.quality === "low" ? 9 : this.quality === "medium" ? 13 : 16;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const base = S.terrain === "floating" ? 60 : Math.max(120, S.height * 0.9);
    for (let k = 0; k < shapes; k++) {
      const geo = cloudGeo(this.seed + k * 13); this.disposables.push(geo);
      const im = new THREE.InstancedMesh(geo, mat, per); im.frustumCulled = false;
      for (let i = 0; i < per; i++) {
        const sc = 0.8 + R() * 1.6;
        q.setFromEuler(e.set(0, R() * Math.PI * 2, 0));
        m4.compose(v.set((R() - 0.5) * HALF * 2.2, base + R() * 620 + (i % 4 === 0 ? 320 : 0), (R() - 0.5) * HALF * 2.2), q, s.set(sc, sc * (0.8 + R() * 0.4), sc));
        im.setMatrixAt(i, m4);
      }
      this.clouds.add(im);
    }
    this.scene.add(this.clouds);
    return mat;
  }
  private buildProps(R: () => number) {
    const S = this.sky, q = this.quality;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 }); this.disposables.push(mat);
    const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    type Spot = THREE.Vector3 & { w?: number };
    const placeOn = (spots: Spot[], k: PropKind, variants: number) => {
      for (let vi = 0; vi < variants; vi++) {
        const mine = spots.filter((_, i) => i % variants === vi);
        if (!mine.length) continue;
        const geo = sceneryGeo(k, S, vi); this.disposables.push(geo);
        const im = new THREE.InstancedMesh(geo, mat, mine.length);
        mine.forEach((p, i) => { const sc = p.w || 1; qq.setFromEuler(e.set(0, R() * Math.PI * 2, 0)); m4.compose(v.set(p.x, p.y - 0.4, p.z), qq, s.set(sc, sc, sc)); im.setMatrixAt(i, m4); });
        im.count = mine.length; this.group.add(im);
      }
    };
    const spot = (x: number, y: number, z: number, w = 1) => { const p = new THREE.Vector3(x, y, z) as Spot; p.w = w; return p; };
    const land = (x: number, z: number) => { const y = this.groundAt(x, z); return y > this.sea + 2.5 ? y : null; };
    // trees in the forests and scattered over the fields
    const trees = S.props.filter((k) => ["pine", "oak", "palm", "cactus", "maple", "blossom", "birch"].includes(k));
    const nTrees = q === "low" ? 420 : q === "medium" ? 760 : 1100;
    const byKind = new Map<PropKind, Spot[]>();
    for (let i = 0, tries = 0; i < nTrees && tries < nTrees * 6; tries++) {
      const x = (R() - 0.5) * HALF * 1.75, z = (R() - 0.5) * HALF * 1.75, y = land(x, z);
      if (y === null || this.rough(x, z) > 26) continue;
      const forest = vnoise(x / 240, z / 240, this.seed + 11);
      if (forest < 0.5 && R() > 0.18) continue;
      const k = trees[Math.floor(R() * trees.length)] ?? "oak";
      if (!byKind.has(k)) byKind.set(k, []);
      byKind.get(k)!.push(spot(x, y, z, 0.8 + R() * 0.7)); i++;
    }
    for (const [k, l] of byKind) placeOn(l, k, k === "maple" || k === "blossom" ? 3 : 1);
    // villages: houses round a green, a barn and a windmill or a tower
    const built = S.props.filter((k) => !trees.includes(k) && k !== "rock" && k !== "iceberg" && k !== "rig" && k !== "lighthouse");
    const nVil = q === "low" ? 7 : 11;
    const homes: Spot[] = [], others = new Map<PropKind, Spot[]>(), mills: Spot[] = [];
    for (let i = 0, tries = 0; i < nVil && tries < 300; tries++) {
      const cx = (R() - 0.5) * HALF * 1.5, cz = (R() - 0.5) * HALF * 1.5, cy = land(cx, cz);
      if (cy === null || this.rough(cx, cz) > 14) continue;
      i++;
      const n = 5 + Math.floor(R() * 8);
      for (let h = 0; h < n; h++) {
        const a = R() * Math.PI * 2, r = 28 + R() * 70, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = land(x, z);
        if (y === null || this.rough(x, z) > 12) continue;
        const kind = built.length ? built[Math.floor(R() * built.length)] : "house";
        if (kind === "house" || kind === "hut" || R() < 0.55) homes.push(spot(x, y, z, 0.9 + R() * 0.4));
        else if (kind === "windmill") mills.push(spot(x, y, z, 1));
        else { if (!others.has(kind)) others.set(kind, []); others.get(kind)!.push(spot(x, y, z, 0.9 + R() * 0.5)); }
      }
    }
    const homeKind: PropKind = S.props.includes("hut") && !S.props.includes("house") ? "hut" : "house";
    placeOn(homes, homeKind, 3);
    for (const [k, l] of others) placeOn(l, k, k === "dome" || k === "tent" ? 3 : 1);
    if (mills.length) {
      placeOn(mills, "windmill", 1);
      const sg = sailsGeo(); this.disposables.push(sg);
      this.sails = new THREE.InstancedMesh(sg, mat, mills.length);
      mills.forEach((p) => { const yaw = R() * Math.PI * 2; this.sailAt.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x + Math.sin(yaw) * 3.2, p.y + 11.6, p.z + Math.cos(yaw) * 3.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1))); });
      this.group.add(this.sails);
    }
    // lighthouses on the coasts, rocks, icebergs and rigs out at sea
    const coast: Spot[] = [], rocks: Spot[] = [], bergs: Spot[] = [], rigs: Spot[] = [];
    for (let i = 0; i < 1600; i++) {
      const x = (R() - 0.5) * HALF * 1.8, z = (R() - 0.5) * HALF * 1.8, y = this.groundAt(x, z);
      if (S.props.includes("lighthouse") && coast.length < 6 && y > this.sea + 2 && y < this.sea + 14 && this.minGround(x, z, 90) < this.sea - 4) coast.push(spot(x, y, z, 1.2));
      else if (S.props.includes("rock") && rocks.length < 90 && y > this.sea - 2 && this.rough(x, z) > 8) rocks.push(spot(x, y, z, 1 + R() * 2));
      else if (S.props.includes("iceberg") && bergs.length < 40 && y < this.sea - 20) bergs.push(spot(x, this.sea, z, 1 + R() * 2.2));
      else if (S.props.includes("rig") && rigs.length < 6 && y < this.sea - 30) rigs.push(spot(x, this.sea - 10, z, 1.3));
    }
    placeOn(coast, "lighthouse", 1); placeOn(rocks, "rock", 3); placeOn(bergs, "iceberg", 1); placeOn(rigs, "rig", 1);
    // lights that glow after dark: lamps, lighthouse lanterns, windows
    const lights: number[] = [];
    for (const p of coast) lights.push(p.x, p.y + 19.8 * 1.2, p.z);
    for (const p of homes) if (R() < 0.6) lights.push(p.x, p.y + 3, p.z);
    for (const [k, l] of others) if (k === "lamp" || k === "pagoda" || k === "tower" || k === "dome") for (const p of l) lights.push(p.x, p.y + (k === "lamp" ? 8.6 : 6), p.z);
    for (const p of rigs) lights.push(p.x, p.y + 30, p.z);
    if (lights.length) {
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lights), 3));
      this.glows = new THREE.Points(lg, new THREE.PointsMaterial({ map: this.glowT, size: 26, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd27a, opacity: 0 }));
      this.glows.frustumCulled = false; this.group.add(this.glows);
      this.disposables.push(lg, this.glows.material as THREE.Material);
    }
  }

  // ---------------------------------------------------------------- per frame
  setTime(t: TimeOfDay) { this.tgt = lookAt(this.sky, t); }
  get night() { return Math.min(1, Math.max(0, (1.6 - this.cur.light) / 0.6)); }
  light(dt: number, t: number, cam: THREE.Vector3) {
    const c = this.cur, g = this.tgt, k = Math.min(1, dt * 0.35);
    for (const key of ["top", "mid", "low", "sun", "fog"] as const) { const a = tc.set(c[key]); a.lerp(tc2.set(g[key]), k); c[key] = "#" + a.getHexString(); }
    c.light += (g.light - c.light) * k; c.amb += (g.amb - c.amb) * k;
    this.flash = Math.max(0, this.flash - dt * 3);
    const f = this.flash, night = this.night;
    (this.skyU.top.value as THREE.Color).set(c.top).multiplyScalar(1 + f * 0.8);
    (this.skyU.mid.value as THREE.Color).set(c.mid).multiplyScalar(1 + f * 0.8);
    (this.skyU.low.value as THREE.Color).set(c.low).multiplyScalar(1 + f * 0.6);
    (this.skyU.sunC.value as THREE.Color).set(c.sun);
    this.skyU.night.value = night;
    (this.scene.fog as THREE.Fog).color.set(c.fog).multiplyScalar(1 + f * 0.5);
    this.hemi.color.set(c.top).lerp(tc.set("#ffffff"), 0.6); this.hemi.groundColor.set(this.sky.ground[1]).lerp(tc2.set("#ffffff"), 0.55).multiplyScalar(0.6); this.hemi.intensity = c.amb + f * 0.8;
    this.sun.color.set(c.sun); this.sun.intensity = c.light + f;
    (this.stars.material as THREE.PointsMaterial).opacity = night;
    // clouds are mostly their own light: white by day, tinted by the sky at dawn, dusk and night
    const cl = 0.45 + Math.min(1, c.light / 2.6) * 0.55;
    this.cloudMat.color.set(this.sky.cloud).multiplyScalar(0.5 * cl);
    this.cloudMat.emissive.set(this.sky.cloud).lerp(tc.set(c.low), 0.3).multiplyScalar(0.55 * cl + f * 0.5);
    if (this.glows) (this.glows.material as THREE.PointsMaterial).opacity = Math.max(night, this.sky.id === "lantern" ? 0.6 : 0);
    // the sun (or the moon) goes down through the day
    const sd = this.skyU.sunD.value as THREE.Vector3;
    sd.set(0.55, 0.1 + Math.min(1, c.light / 2.8) * 0.5, 0.65).normalize();
    this.skyMesh.position.copy(cam); this.stars.position.copy(cam);
    this.sun.position.set(cam.x + sd.x * 150, cam.y + sd.y * 150, cam.z + sd.z * 150); this.sun.target.position.copy(cam);
    // the sea follows the camera (snapped to its grid so the waves don't slide)
    const cell = 3600 / (this.quality === "low" ? 72 : 110);
    this.water.position.x = Math.round(cam.x / cell) * cell; this.water.position.z = Math.round(cam.z / cell) * cell;
    const U = this.waterU;
    U.t.value = t; (U.sunD.value as THREE.Vector3).copy(sd); (U.sunC.value as THREE.Color).set(c.sun).multiplyScalar(1 - night * 0.6); (U.skyC.value as THREE.Color).set(c.mid);
    (this.farWater.material as THREE.MeshBasicMaterial).color.set(this.sky.deep).lerp(tc.set(c.fog), 0.35);
    // drifting clouds, turning sails, glowing lava
    this.clouds.position.x = ((t * 4) % 800) - 400;
    if (this.sails) { for (let i = 0; i < this.sailAt.length; i++) { m4.copy(this.sailAt[i]).multiply(rz.makeRotationZ(t * 0.9 + i)); this.sails.setMatrixAt(i, m4); } this.sails.instanceMatrix.needsUpdate = true; }
    if (this.lava) (this.lava.material as THREE.MeshBasicMaterial).color.setRGB(1, 0.42 + Math.sin(t * 2) * 0.06, 0.12);
    // weather round the camera
    const P = this.wPos, V = this.wVel, n = P.length / 3;
    if ((this.weather.material as THREE.PointsMaterial).opacity > 0.01) {
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        if (Math.abs(P[j] - cam.x) > 110 || Math.abs(P[j + 1] - cam.y) > 70 || Math.abs(P[j + 2] - cam.z) > 110) this.spawnW(i, cam, false);
      }
      (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
  private spawnW(i: number, c: THREE.Vector3, any: boolean) {
    const P = this.wPos, V = this.wVel, j = i * 3, R = Math.random, k = this.sky.weather;
    P[j] = c.x + (R() - 0.5) * 210; P[j + 1] = c.y + (R() - 0.5) * 130 + (any ? 0 : 40); P[j + 2] = c.z + (R() - 0.5) * 210;
    V[j] = k === "sand" ? 16 : k === "petals" || k === "leaves" ? 4 + R() * 3 : (R() - 0.5) * 2;
    V[j + 1] = k === "rain" ? -55 : k === "snow" ? -6 : k === "ash" ? -2.5 : k === "petals" || k === "leaves" ? -3 - R() * 2 : k === "fireflies" || k === "sparkles" ? (R() - 0.5) * 2 : -1;
    V[j + 2] = (R() - 0.5) * 3;
  }
  dispose() {
    for (const d of this.disposables) d.dispose();
    for (const o of [this.skyMesh, this.stars, this.weather]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); this.scene.remove(o); }
    this.clouds.removeFromParent();
    this.scene.remove(this.group, this.hemi, this.sun, this.sun.target);
  }
}
const m4 = new THREE.Matrix4(), rz = new THREE.Matrix4();
