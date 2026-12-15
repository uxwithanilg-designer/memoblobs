// Featherbolt Wars: the lands themselves — the part you look at most. Every land is a long valley the flock marches
// along, one stretch per fort:
//  - a sky dome painted in the shader: the land's gradient, a sun with a halo (or a cratered moon), drifting clouds made
//    of noise, twinkling stars at night, lightning over the Citadel;
//  - three far ranges of real 3D terrain shaped by the land (rolling hills, flat-topped mesas, jagged snowy peaks, misty
//    karst spires, a smoking volcano, sea cliffs, rice terraces, crystal spires, cloud banks with floating islands, the
//    Citadel's towers), fading into the haze;
//  - the valley floor around the battle: a worn dirt lane where the forts stand, hills rising behind with rivers, lakes,
//    the sea, swamp or lava in the dips, a soft slope toward you in front, and the bridge forts' gorge cut right across;
//  - water that moves (waves, lava that flows and glows, ice, a glowing swamp, a sea of clouds far below);
//  - props scattered by the land's own list and its big landmarks, swaying in the wind, windmills turning, lanterns,
//    crystals and lava glowing at night.
// Stretches are built just ahead of the flock and dropped behind it. Everything static is merged: a few draw calls per
// stretch. Nothing is allocated per frame.
import * as THREE from "three";
import type { Land } from "./data";
import { rng } from "./stages";
import { propGeo, landmarkGeo, type Glow } from "./props";
import { merge, glowTex, puffTex } from "./kit";

export const SPAN = 72; // metres between one fort's launcher and the next
const SEG0 = -26, SEG1 = SEG0 + SPAN; // a stretch covers local x [SEG0, SEG1)

// ---------------------------------------------------------------- noise
function hash2(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x: number, y: number, o = 4) { let v = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { v += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return v; }
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the look of a land by day or night
export interface Look { skyTop: THREE.Color; skyHor: THREE.Color; sunCol: THREE.Color; fog: THREE.Color; light: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; sunI: number; hemiI: number; exp: number; night: number; clouds: number; cloudCol: THREE.Color }
export function lookFor(land: Land, night: boolean): Look {
  const c = (h: string) => new THREE.Color(h);
  const L: Look = { skyTop: c(land.skyTop), skyHor: c(land.skyHor), sunCol: c(land.sunCol), fog: c(land.fog), light: c(land.sun), hemiSky: c(land.hemiSky), hemiGround: c(land.hemiGround), sunI: land.night ? 1.25 : 2.2, hemiI: land.night ? 0.95 : 1.1, exp: land.night ? 1.15 : 1.0, night: land.night ? 1 : 0, clouds: land.id === "crystal" ? 0 : land.id === "cloud" ? 0.9 : land.id === "canyon" ? 0.25 : 0.6, cloudCol: c(land.night ? "#8A8AB8" : "#FFFFFF") };
  if (night && !land.night) {
    L.skyTop.lerp(c("#0A1236"), 0.82); L.skyHor.lerp(c("#2A3A6A"), 0.72); L.fog.lerp(c("#1A2448"), 0.72); L.sunCol.set("#DDE6FF"); L.light.set("#AFC0FF");
    L.hemiSky.lerp(c("#4A5A9A"), 0.7); L.hemiGround.lerp(c("#1A1A2A"), 0.6); L.sunI = 1.1; L.hemiI = 0.85; L.exp = 1.18; L.night = 1; L.cloudCol.set("#6A7AA8");
  }
  if (!night && land.night && land.id !== "crystal" && land.id !== "crater") {
    // a remix by day in a night land: dusk colours
    L.skyTop.lerp(c("#E87A5A"), 0.4); L.skyHor.lerp(c("#FFC08A"), 0.5); L.fog.lerp(c("#C88A7A"), 0.4); L.sunI = 1.8; L.night = 0.25; L.exp = 1.05;
  }
  return L;
}

// ---------------------------------------------------------------- the sky
const SKY_VS = `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = `uniform vec3 uTop, uHor, uSun, uSunDir, uFog, uCloudCol; uniform float uTime, uNight, uCloud, uFlash, uStarHue; varying vec3 vDir;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vn(p); p *= 2.07; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir); float e = d.y;
  vec3 col = mix(uHor, uTop, smoothstep(-0.02, 0.6, e));
  col = mix(col, uFog, smoothstep(0.08, -0.12, e));
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  if (uNight < 0.5) { col += uSun * (pow(sd, 1400.0) * 6.0 + pow(sd, 90.0) * 0.6 + pow(sd, 8.0) * 0.28); }
  else {
    // the moon: a soft disc with darker seas, and its glow
    float disc = smoothstep(0.99935, 0.99955, sd);
    vec2 mp = (d.xy - normalize(uSunDir).xy) * 420.0; float seas = vn(mp * 0.9) * 0.35;
    col = mix(col, uSun * (1.15 - seas), disc) + uSun * (pow(sd, 120.0) * 0.35 + pow(sd, 10.0) * 0.12);
    // stars
    vec3 sp = d * 260.0; float s = h21(floor(sp.xy) + floor(sp.z) * 17.0);
    float tw = 0.6 + 0.4 * sin(uTime * (1.5 + s * 4.0) + s * 40.0);
    float star = step(0.9965, s) * tw * smoothstep(0.02, 0.25, e);
    col += mix(vec3(1.0), vec3(0.8, 0.7, 1.0), uStarHue) * star * (1.0 - disc);
  }
  // clouds: noise on a dome, lit from the sun's side
  if (uCloud > 0.0 && e > -0.02) {
    vec2 cp = d.xz / (e + 0.18) * 1.4 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(cp), c2 = fbm(cp * 2.3 + 7.1);
    float cov = smoothstep(0.62 - uCloud * 0.22, 0.86, c + c2 * 0.18) * smoothstep(-0.02, 0.2, e);
    float lit = 0.75 + 0.35 * smoothstep(0.4, 0.95, sd) + 0.2 * (c2 - 0.5);
    col = mix(col, uCloudCol * lit + uSun * pow(sd, 6.0) * 0.25, cov * 0.88);
  }
  col += vec3(1.0, 0.92, 0.95) * uFlash * 0.7;
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------- water, lava, ice, swamp and the cloud sea
const WATER_VS = `varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = `uniform vec3 uCol, uHi, uSky; uniform float uTime, uKind; varying vec3 vW;
#include <fog_pars_fragment>
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vW.xz; vec3 col; float a = 0.88;
  if (uKind < 0.5) { // water: two layers of moving ripples, glints and a lighter edge toward the horizon
    float w = vn(p * 0.35 + vec2(uTime * 0.25, uTime * 0.1)) * 0.6 + vn(p * 0.9 - vec2(uTime * 0.4, -uTime * 0.2)) * 0.4;
    float glint = smoothstep(0.78, 0.92, vn(p * 2.2 + uTime * 0.6)) * 0.6;
    col = mix(uCol, uHi, smoothstep(0.35, 0.75, w)) + glint * uSky * 0.5;
    col = mix(col, uSky, 0.18);
  } else if (uKind < 1.5) { // lava: dark crust drifting over bright cracks
    float c = vn(p * 0.5 + vec2(uTime * 0.12, 0.0)) * 0.6 + vn(p * 1.4 - vec2(uTime * 0.2, uTime * 0.05)) * 0.4;
    float hot = smoothstep(0.42, 0.62, c);
    col = mix(vec3(0.18, 0.05, 0.03), uCol * 1.6 + uHi * 0.6 * (0.5 + 0.5 * sin(uTime * 2.0 + p.x)), hot); a = 1.0;
  } else if (uKind < 2.5) { // ice
    float c = vn(p * 0.6); col = mix(uCol, vec3(0.95, 0.99, 1.0), 0.35 + c * 0.35); col += smoothstep(0.9, 0.97, vn(p * 3.0)) * 0.3; a = 0.95;
  } else if (uKind < 3.5) { // a glowing swamp
    float w = vn(p * 0.5 + uTime * 0.08); col = uCol * (0.55 + w * 0.6) + uHi * smoothstep(0.75, 0.9, vn(p * 1.6 - uTime * 0.15)) * 0.8;
  } else { // the cloud sea far below
    float c = vn(p * 0.05 + uTime * 0.01) * 0.6 + vn(p * 0.13 - uTime * 0.02) * 0.4; col = mix(uSky, vec3(1.0), smoothstep(0.3, 0.7, c)); a = 1.0;
  }
  gl_FragColor = vec4(col, a);
  #include <fog_fragment>
}`;

// ---------------------------------------------------------------- glow points (lanterns, crystals, lava)
const GLOW_VS = `attribute vec4 aCol; attribute float aSize; uniform float uTime; varying vec4 vC;
void main() { vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); float pulse = 0.85 + 0.15 * sin(uTime * 2.0 + position.x * 1.7 + position.y); gl_PointSize = aSize * pulse * (520.0 / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }`;
const GLOW_FS = `uniform sampler2D uTex; varying vec4 vC; void main() { vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a); if (gl_FragColor.a < 0.01) discard; }`;

interface Seg { i: number; group: THREE.Group; spin: { m: THREE.Mesh; axis: "x" | "z"; sp: number }[]; geos: THREE.BufferGeometry[]; mats: THREE.Material[] }
interface WaterDef { y: number; kind: 0 | 1 | 2 | 3 | 4; zc: number; zw: number; col: string; hi: string }
const WATER: Record<string, WaterDef | null> = {
  meadow: { y: -0.7, kind: 0, zc: -15, zw: 4, col: "#3A98D8", hi: "#9AD8FF" }, canyon: null, jungle: { y: -0.7, kind: 0, zc: -12, zw: 3.5, col: "#2A8A7A", hi: "#7AD8C0" },
  frost: { y: -0.4, kind: 2, zc: -17, zw: 6, col: "#9AD0EA", hi: "#FFFFFF" }, cove: { y: -0.6, kind: 0, zc: -60, zw: 52, col: "#1A9AD0", hi: "#8AF0FF" },
  crater: { y: -0.9, kind: 1, zc: -12, zw: 3.2, col: "#FF5A1A", hi: "#FFD24A" }, autumn: { y: -0.7, kind: 0, zc: -19, zw: 5, col: "#4A7AA8", hi: "#A8C8E8" },
  bog: { y: -0.35, kind: 3, zc: -16, zw: 10, col: "#1A5A4A", hi: "#5AFFC8" }, blossom: { y: -0.5, kind: 0, zc: -12, zw: 3.5, col: "#5AB0D8", hi: "#C8F0FF" },
  crystal: { y: -0.7, kind: 3, zc: -14, zw: 5, col: "#2A5AA8", hi: "#6AE8FF" }, cloud: { y: -32, kind: 4, zc: 0, zw: 400, col: "#FFFFFF", hi: "#FFFFFF" },
  citadel: { y: -1.0, kind: 1, zc: -9, zw: 2.6, col: "#E8401A", hi: "#FF9A3A" },
};

export class Scenery {
  readonly group = new THREE.Group();
  look!: Look; land!: Land; night = false;
  private scene: THREE.Scene; private lite: boolean;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private far: THREE.Mesh[] = []; private farMat: THREE.MeshLambertMaterial;
  private terrMat: THREE.MeshLambertMaterial; private propMat: THREE.Material; private propU = { uTime: { value: 0 }, uWind: { value: 1 } };
  private waterMat: THREE.ShaderMaterial; private glowMat: THREE.ShaderMaterial;
  private segs = new Map<number, Seg>(); private seed = 1;
  private plume: { pts: THREE.Points; pos: Float32Array; life: Float32Array; x: number; y: number; z: number } | null = null; private plumeMat: THREE.ShaderMaterial;
  private farCloud: THREE.Mesh | null = null;
  private flashK = 0; private flashT = 4;
  constructor(scene: THREE.Scene, lite: boolean) {
    this.scene = scene; this.lite = lite; scene.add(this.group);
    this.skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0.5, 0.4, -0.6) }, uFog: { value: new THREE.Color() }, uCloudCol: { value: new THREE.Color() }, uTime: { value: 0 }, uNight: { value: 0 }, uCloud: { value: 0.6 }, uFlash: { value: 0 }, uStarHue: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);
    this.farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const detail = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; const img = g.createImageData(128, 128); for (let i = 0; i < 128 * 128; i++) { const x = i % 128, y = (i / 128) | 0; const v = 205 + fbm(x / 9, y / 9, 3) * 50 + (hash2(x, y) - 0.5) * 22; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = Math.min(255, v); img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.terrMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: detail });
    const pm = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    pm.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.propU.uTime; sh.uniforms.uWind = this.propU.uWind;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform float uWind;").replace("#include <begin_vertex>", `#include <begin_vertex>
        { float sw = uv.x; vec4 wp = modelMatrix * vec4(transformed, 1.0); transformed.x += sw * uWind * (sin(uTime * 1.7 + wp.x * 0.35 + wp.z * 0.2) * 0.22 + sin(uTime * 3.1 + wp.z) * 0.06); transformed.z += sw * uWind * sin(uTime * 1.3 + wp.x * 0.3) * 0.12; }`);
    };
    pm.customProgramCacheKey = () => `fb-prop-${lite ? 1 : 0}`;
    this.propMat = pm;
    this.waterMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCol: { value: new THREE.Color() }, uHi: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uTime: { value: 0 }, uKind: { value: 0 } }]), vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, fog: true, depthWrite: true });
    this.glowMat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: glowTex() }, uTime: this.propU.uTime }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.plumeMat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: puffTex() }, uTime: this.propU.uTime }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, depthWrite: false });
  }

  /** a new land (or the same land by night): rebuild the sky and the far ranges, drop every stretch */
  setLand(land: Land, night: boolean, seed: number) {
    for (const i of [...this.segs.keys()]) this.drop(i);
    this.land = land; this.night = night; this.seed = seed;
    const L = (this.look = lookFor(land, night));
    const u = this.skyU;
    (u.uTop.value as THREE.Color).copy(L.skyTop); (u.uHor.value as THREE.Color).copy(L.skyHor); (u.uSun.value as THREE.Color).copy(L.sunCol); (u.uFog.value as THREE.Color).copy(L.fog); (u.uCloudCol.value as THREE.Color).copy(L.cloudCol);
    u.uNight.value = L.night > 0.5 ? 1 : 0; u.uCloud.value = L.clouds; u.uStarHue.value = land.id === "crystal" ? 1 : 0;
    const el = land.sunAngle * (L.night > 0.5 ? 0.55 : 0.32) + 0.06;
    (u.uSunDir.value as THREE.Vector3).set(0.55, Math.sin(el), -0.82).normalize();
    this.scene.fog = new THREE.Fog(L.fog.getHex(), land.id === "crystal" || land.id === "crater" ? 45 : 70, land.id === "cloud" ? 620 : 470);
    // water material
    const wd = WATER[land.id];
    if (wd) { (this.waterMat.uniforms.uCol.value as THREE.Color).set(wd.col); (this.waterMat.uniforms.uHi.value as THREE.Color).set(wd.hi); (this.waterMat.uniforms.uSky.value as THREE.Color).copy(L.skyHor); this.waterMat.uniforms.uKind.value = wd.kind; this.waterMat.transparent = wd.kind !== 1 && wd.kind !== 4; }
    this.buildFar();
    this.propU.uWind.value = land.id === "cloud" ? 1.6 : land.id === "crystal" ? 0.2 : land.id === "cove" ? 1.3 : 1;
  }

  // ------------------------------------------------ the valley floor
  /** ground height at world (x, z) for this land; the gorge (in world x) cuts through */
  heightAt(x: number, z: number, gorge: { x0: number; x1: number; floor: number } | null = null): number {
    const id = this.land.id, az = Math.abs(z);
    let h = 0;
    const n = fbm(x * 0.045 + 3.1, z * 0.045 + this.seed % 97, 4);
    if (z < -2.4) {
      const t = -z - 2.4;
      const amp = id === "frost" ? 22 : id === "canyon" ? 15 : id === "jungle" ? 13 : id === "crystal" ? 16 : id === "meadow" ? 9 : id === "autumn" ? 9 : id === "bog" ? 3 : id === "blossom" ? 12 : id === "citadel" ? 9 : id === "crater" ? 13 : id === "cloud" ? 6 : 7;
      h = sstep(0, 9, t) * (0.6 + n * 1.6) + sstep(6, 55, t) * amp * (0.35 + n * 0.9);
      if (id === "canyon" || id === "blossom") { const step = id === "canyon" ? 3.2 : 1.6; const q = Math.floor(h / step) * step; h = q + sstep(0.75, 1, (h - q) / step) * step; }
      if (id === "cove" && t > 4) h = -2.6 + n * 1.2 - sstep(4, 14, t) * 1.5 + (t > 80 ? (t - 80) * 0.3 : 0);
      const wd = WATER[id];
      if (wd && wd.kind !== 4 && id !== "cove") { const dz = z - wd.zc; h = Math.min(h, h - sstep(wd.zw * 1.8, 0, Math.abs(dz)) * (h - wd.y + 1.4)); }
    } else if (z > 2.4) {
      const t = z - 2.4;
      // a gentle grassy bank in front of the lane (the cloud land drops away into the sky)
      h = id === "cloud" ? -sstep(0, 14, t) * 46 : -sstep(0, 10, t) * 0.9 + (fbm(x * 0.12, z * 0.12, 3) - 0.5) * 1.4 * sstep(2, 14, t) + sstep(18, 40, t) * 2.5;
    } else h = az > 2.0 ? (fbm(x * 0.3, z * 0.3, 2) - 0.5) * 0.1 * (az - 2) : 0;
    if (gorge && x > gorge.x0 && x < gorge.x1 && z > -45) h = Math.min(h, id === "cloud" ? -60 : gorge.floor + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.4);
    return h;
  }

  /** build the stretch for fort i (its gorge, if any, in the fort's own x) */
  ensure(i: number, gorge: { x0: number; x1: number; floor: number } | null) {
    if (this.segs.has(i)) return;
    const X = i * SPAN, land = this.land, r = rng(this.seed + i * 7919);
    const seg: Seg = { i, group: new THREE.Group(), spin: [], geos: [], mats: [] };
    const g = gorge ? { x0: gorge.x0 + X, x1: gorge.x1 + X, floor: gorge.floor } : null;
    // the grid: columns every ~1.2 m (exact at the gorge's walls), rows dense near the lane
    const xs: number[] = []; for (let x = X + SEG0; x <= X + SEG1 + 0.01; x += 1.2) xs.push(x);
    if (g) { xs.push(g.x0 - 0.02, g.x0 + 0.02, g.x1 - 0.02, g.x1 + 0.02); xs.sort((a, b) => a - b); }
    const zs: number[] = []; for (let z = -140; z < -40; z += 8) zs.push(z); for (let z = -40; z < -8; z += 2.4) zs.push(z); for (let z = -8; z < 6; z += 0.8) zs.push(z); for (let z = 6; z <= 60; z += 3) zs.push(z); for (let z = 67; z <= 160; z += 7) zs.push(z);
    const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
    for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) { const o = j * nx + k, x = xs[k], z = zs[j]; pos[o * 3] = x; pos[o * 3 + 1] = this.heightAt(x, z, g); pos[o * 3 + 2] = z; uv[o * 2] = x * 0.22; uv[o * 2 + 1] = z * 0.22; }
    const idx: number[] = []; for (let j = 0; j < nz - 1; j++) for (let k = 0; k < nx - 1; k++) { const a = j * nx + k, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); tg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); tg.setIndex(idx); tg.computeVertexNormals();
    // colours: grass, a worn lane, rock on slopes, sand by water, snow up high
    const nrm = tg.attributes.normal, col = new Float32Array(nx * nz * 3);
    const grass = new THREE.Color(land.grass), soil = new THREE.Color(land.soil), rock = new THREE.Color(land.rock), sand = new THREE.Color(land.id === "cove" ? "#F2DA9A" : land.id === "crater" || land.id === "citadel" ? "#2A1A1A" : "#C8B888"), snow = new THREE.Color("#F4FAFF"), tc = new THREE.Color();
    const wd = WATER[land.id];
    for (let o = 0; o < nx * nz; o++) {
      const x = pos[o * 3], y = pos[o * 3 + 1], z = pos[o * 3 + 2], slope = 1 - nrm.getY(o), n = fbm(x * 0.15, z * 0.15, 3);
      tc.copy(grass).offsetHSL((n - 0.5) * 0.03, 0, (n - 0.5) * 0.12);
      if (Math.abs(z) < 1.9) tc.lerp(soil, 0.32 + n * 0.25);
      if (wd && wd.kind !== 4 && z < 0 && y < wd.y + 0.5) tc.lerp(sand, sstep(wd.y + 0.5, wd.y + 0.05, y));
      tc.lerp(rock, sstep(0.28, 0.6, slope));
      if (y < -2.5 && z < 2.4) tc.lerp(soil.clone().multiplyScalar(0.6), sstep(-2.5, -5, y));
      if (z > 2.4) tc.offsetHSL(0, 0.04, (n - 0.5) * 0.06 - sstep(4, 30, z) * 0.04); // a lush bank in front
      if ((land.id === "frost" && y > 3) || (land.id === "meadow" && y > 14)) tc.lerp(snow, sstep(land.id === "frost" ? 3 : 14, land.id === "frost" ? 7 : 18, y) * (1 - sstep(0.45, 0.7, slope)));
      if (land.id === "autumn" && z < -6 && Math.sin(x * 0.4 + z * 0.1) > 0.6) tc.lerp(new THREE.Color("#D8A83A"), 0.35); // fields
      if (land.id === "blossom" && z < -5 && slope < 0.15) tc.lerp(new THREE.Color("#7AC85A"), 0.3);
      col[o * 3] = tc.r; col[o * 3 + 1] = tc.g; col[o * 3 + 2] = tc.b;
    }
    tg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const terr = new THREE.Mesh(tg, this.terrMat); terr.receiveShadow = true; seg.group.add(terr); seg.geos.push(tg);
    // water in the dips (and down in the gorge)
    if (wd) {
      const w = wd.kind === 4 ? new THREE.PlaneGeometry(SPAN + 0.5, 900) : new THREE.PlaneGeometry(SPAN + 0.5, wd.zw * 4 + 8);
      w.rotateX(-Math.PI / 2); w.translate(X + (SEG0 + SEG1) / 2, wd.y, wd.kind === 4 ? 0 : wd.zc);
      const wm = new THREE.Mesh(w, this.waterMat); seg.group.add(wm); seg.geos.push(w);
    }
    if (g && land.id !== "cloud") {
      const kind = land.id === "crater" || land.id === "citadel" ? 1 : 0;
      if (kind === 1 || wd) { const w = new THREE.PlaneGeometry(g.x1 - g.x0 + 0.4, 90); w.rotateX(-Math.PI / 2); w.translate((g.x0 + g.x1) / 2, g.floor + 0.9, 0); const wm = new THREE.Mesh(w, this.waterMat); seg.group.add(wm); seg.geos.push(w); }
    }
    // props
    const rigid: THREE.BufferGeometry[] = [], glows: Glow[] = [];
    const put = (kind: string, x: number, z: number, s: number, ry: number, landmark = false) => {
      const y = this.heightAt(x, z, g);
      if (wd && wd.kind !== 4 && z < 0 && y < wd.y + 0.15 && kind !== "reed") return;
      if (g && x > g.x0 - 1.5 && x < g.x1 + 1.5 && z > -46) return;
      if (land.id === "cloud" && z > 9) return;
      const out = landmark ? landmarkGeo(land, r, this.night) : propGeo(kind, land, r, this.night);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
      out.g.applyMatrix4(m); rigid.push(out.g);
      for (const gl of out.glows) { const v = new THREE.Vector3(gl.x, gl.y, gl.z).applyMatrix4(m); glows.push({ x: v.x, y: v.y, z: v.z, col: gl.col, size: gl.size * s }); }
      if (out.spin) { const sm = new THREE.Mesh(out.spin.g, this.propMat); const v = new THREE.Vector3(out.spin.x, out.spin.y, out.spin.z).applyMatrix4(m); sm.position.copy(v); sm.rotation.y = ry; sm.scale.setScalar(s); seg.group.add(sm); seg.spin.push({ m: sm, axis: out.spin.axis, sp: 0.6 + r() * 0.8 }); seg.geos.push(out.spin.g); }
    };
    const kinds = land.props, big = kinds.filter((k) => /tree|oak|pine|palm|willow|sakura|bamboo|windmill|temple|vine|shack|gate|arch|balloon|kite|banner|deadtree|cloudtree|autumntree/.test(k));
    const small = kinds.filter((k) => !big.includes(k) || k === "windmill");
    const n = this.lite ? 0.6 : 1;
    // the far back: big things in groves
    for (let k = 0; k < Math.round(26 * n); k++) { const x = X + SEG0 + r() * SPAN, z = -9 - r() * 38; let kk = big.length && r() < 0.75 ? big[Math.floor(r() * big.length)] : kinds[Math.floor(r() * kinds.length)]; if ((kk === "arch" || kk === "temple" || kk === "windmill") && r() < 0.7) kk = kinds.filter((q) => q !== kk)[Math.floor(r() * (kinds.length - 1))] ?? kk; put(kk, x, z, 0.9 + r() * 0.6, r() * 6.28); }
    // close behind the lane: smaller things, never in the way of the forts
    for (let k = 0; k < Math.round(34 * n); k++) { const x = X + SEG0 + r() * SPAN, z = -3.6 - r() * 7; const kk = small.length ? small[Math.floor(r() * small.length)] : kinds[0]; if (kk === "windmill" || kk === "temple" || kk === "shack") continue; put(kk, x, z, 0.7 + r() * 0.5, r() * 6.28); }
    // in front: low flowers, bushes and rocks
    const front = ["flower", "bush", "rock", "mushroom", "reed", "shell", "pumpkin", "snowrock", "crystal", "fern", "tumble", "skull", "stalag"].filter((k) => kinds.includes(k) || k === "rock");
    for (let k = 0; k < Math.round(16 * n); k++) { const x = X + SEG0 + r() * SPAN, z = 3.8 + r() * 6; put(front[Math.floor(r() * front.length)], x, z, 0.55 + r() * 0.4, r() * 6.28); }
    // the foreground: a deeper layer of low bushes, flowers and rocks between the camera and the battle, for depth
    const fore = front.concat(kinds.includes("bush") ? ["bush", "bush"] : []);
    for (let k = 0; k < Math.round(22 * n); k++) { const x = X + SEG0 + r() * SPAN, z = 10 + r() * 16; put(fore[Math.floor(r() * fore.length)], x, z, 0.8 + r() * 0.7, r() * 6.28); }
    // a landmark or two
    put("", X + 4 + r() * 40, -19 - r() * 14, 1 + r() * 0.3, -0.4 + r() * 0.8, true);
    if (r() < 0.45) put("", X + SEG0 + r() * SPAN, -30 - r() * 10, 1.1, r() * 6.28, true);
    if (rigid.length) { const pg = merge(rigid); const pm = new THREE.Mesh(pg, this.propMat); pm.castShadow = !this.lite; pm.receiveShadow = true; seg.group.add(pm); seg.geos.push(pg); }
    // the glow sprites
    if (glows.length) {
      const gg = new THREE.BufferGeometry(), p = new Float32Array(glows.length * 3), c = new Float32Array(glows.length * 4), s = new Float32Array(glows.length), cc = new THREE.Color();
      glows.forEach((q, k) => { p[k * 3] = q.x; p[k * 3 + 1] = q.y; p[k * 3 + 2] = q.z; cc.set(q.col); c[k * 4] = cc.r; c[k * 4 + 1] = cc.g; c[k * 4 + 2] = cc.b; c[k * 4 + 3] = this.look.night > 0.5 ? 0.9 : 0.45; s[k] = q.size; });
      gg.setAttribute("position", new THREE.BufferAttribute(p, 3)); gg.setAttribute("aCol", new THREE.BufferAttribute(c, 4)); gg.setAttribute("aSize", new THREE.BufferAttribute(s, 1));
      const pts = new THREE.Points(gg, this.glowMat); pts.frustumCulled = false; pts.renderOrder = 6; seg.group.add(pts); seg.geos.push(gg);
    }
    this.group.add(seg.group); this.segs.set(i, seg);
  }
  drop(i: number) { const s = this.segs.get(i); if (!s) return; this.group.remove(s.group); for (const g of s.geos) g.dispose(); this.segs.delete(i); }
  /** keep only the stretches from a to b */
  keep(a: number, b: number) { for (const i of [...this.segs.keys()]) if (i < a || i > b) this.drop(i); }

  // ------------------------------------------------ the far ranges
  private buildFar() {
    for (const m of this.far) { this.scene.remove(m); m.geometry.dispose(); }
    this.far = [];
    if (this.plume) { this.scene.remove(this.plume.pts); this.plume.pts.geometry.dispose(); this.plume = null; }
    if (this.farCloud) { this.scene.remove(this.farCloud); this.farCloud.geometry.dispose(); this.farCloud = null; }
    const land = this.land, L = this.look, r = rng(this.seed * 3 + 11);
    const layers = [{ z: -95, d: 50, hgt: 28 }, { z: -170, d: 70, hgt: 52 }, { z: -270, d: 90, hgt: 85 }];
    layers.forEach((ly, li) => {
      const W = 1600, segX = this.lite ? 160 : 260, segZ = 8;
      const g = new THREE.PlaneGeometry(W, ly.d, segX, segZ); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position, c = new Float32Array(p.count * 3), base = new THREE.Color(land.ridges[li]), top = base.clone().offsetHSL(0, -0.05, 0.08), fog = L.fog.clone(), tc = new THREE.Color();
      const off = r() * 1000;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), zl = p.getZ(i) / ly.d + 0.5; // 0 front .. 1 back
        const bump = Math.sin(zl * Math.PI);
        let h = this.profile(land.far, x + off, li) * ly.hgt * bump;
        if (land.id === "cove" && li === 0) h *= 0.5;
        p.setY(i, h - 6); p.setZ(i, p.getZ(i) + ly.z);
        const k = Math.max(0, h) / ly.hgt;
        tc.copy(base).lerp(top, k);
        if ((land.far === "peaks" && land.id === "frost") || (land.far === "peaks" && k > 0.75 && li > 0)) tc.lerp(new THREE.Color("#F4FAFF"), sstep(0.45, 0.8, k));
        if (land.far === "mesas") tc.offsetHSL(0, 0, Math.sin(h * 0.9) * 0.04);
        tc.lerp(fog, 0.18 + li * 0.2 + (1 - k) * 0.12);
        c[i * 3] = tc.r; c[i * 3 + 1] = tc.g; c[i * 3 + 2] = tc.b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.farMat); m.userData.par = [0.3, 0.55, 0.75][li]; m.frustumCulled = false; this.scene.add(m); this.far.push(m);
    });
    // special far things
    const extra: THREE.BufferGeometry[] = [];
    const glowList: Glow[] = [];
    if (land.far === "volcano") {
      const v = new THREE.ConeGeometry(70, 95, 28, 6, true); const p = v.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color("#3A2020"), b = new THREE.Color("#8A3A2A");
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); const n = fbm(p.getX(i) * 0.08, y * 0.08, 3); p.setX(i, p.getX(i) * (0.9 + n * 0.25)); p.setZ(i, p.getZ(i) * (0.9 + n * 0.25)); const t = (y + 47.5) / 95; const cc = a.clone().lerp(b, t * t); if (t > 0.9) cc.lerp(new THREE.Color("#FF6A1A"), (t - 0.9) * 8); c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; }
      v.setAttribute("color", new THREE.BufferAttribute(c, 3)); v.computeVertexNormals(); v.translate(140, 30, -210); extra.push(v);
      glowList.push({ x: 140, y: 78, z: -210, col: "#FF6A1A", size: 160 });
      // a smoke plume (pooled puffs that rise and grow)
      const N = 46, pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N), life = new Float32Array(N);
      for (let i = 0; i < N; i++) { life[i] = i / N; col[i * 4] = 0.35; col[i * 4 + 1] = 0.3; col[i * 4 + 2] = 0.32; col[i * 4 + 3] = 0.5; size[i] = 40; }
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); pg.setAttribute("aCol", new THREE.BufferAttribute(col, 4)); pg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
      const pts = new THREE.Points(pg, this.plumeMat); pts.frustumCulled = false; this.scene.add(pts);
      this.plume = { pts, pos, life, x: 140, y: 80, z: -210 };
    }
    if (land.far === "crystals") for (let k = 0; k < 14; k++) { const x = (r() - 0.5) * 900, z = -120 - r() * 160, h = 30 + r() * 70, c = r() < 0.5 ? "#8A4AE8" : "#3AC8E8"; const cg = new THREE.CylinderGeometry(4 + r() * 5, 6 + r() * 6, h, 6); cg.translate(0, h / 2 - 6, 0); const tip = new THREE.ConeGeometry(6 + r() * 5, 14, 6); tip.translate(0, h + 1, 0); const m = merge([colorize(cg, c), colorize(tip, c)]); m.rotateZ((r() - 0.5) * 0.4); m.translate(x, 0, z); extra.push(m); glowList.push({ x, y: h * 0.7, z, col: c, size: 50 + h * 0.6 }); }
    if (land.far === "towers") for (let k = 0; k < 12; k++) { const x = (r() - 0.5) * 900, z = -130 - r() * 140, h = 40 + r() * 60, w = 8 + r() * 8; const t = new THREE.BoxGeometry(w, h, w); t.translate(0, h / 2 - 6, 0); const top = new THREE.ConeGeometry(w * 0.8, w * 1.3, 4); top.rotateY(Math.PI / 4); top.translate(0, h - 6 + w * 0.65, 0); extra.push(merge([colorize(t, "#2A2024"), colorize(top, "#4A2020")]).translate(x, 0, z)); for (let wi = 0; wi < 3; wi++) glowList.push({ x: x + (r() - 0.5) * w * 0.5, y: h * (0.4 + wi * 0.18), z: z + w / 2 + 0.5, col: "#FF8A3A", size: 9 }); }
    if (land.far === "clouds") {
      for (let k = 0; k < 16; k++) { const x = (r() - 0.5) * 900, z = -90 - r() * 200, y = -10 + r() * 40; const isl = new THREE.ConeGeometry(10 + r() * 10, 20 + r() * 14, 9); isl.rotateX(Math.PI); isl.translate(0, -10, 0); const top = new THREE.CylinderGeometry(11 + r() * 10, 11, 2.4, 10); top.translate(0, 0.6, 0); extra.push(merge([colorize(isl, land.rock), colorize(top, land.grass)]).translate(x, y, z)); }
      const cl: THREE.BufferGeometry[] = []; for (let k = 0; k < 40; k++) { const x = (r() - 0.5) * 1100, z = -60 - r() * 260, y = -28 + r() * 12; for (let q = 0; q < 4; q++) { const s = new THREE.IcosahedronGeometry(8 + r() * 10, 1); s.scale(1.6, 0.7, 1); s.translate(x + q * 9 - 14, y + r() * 4, z + r() * 6); cl.push(colorize(s, "#FFFFFF")); } }
      const cm = merge(cl); this.farCloud = new THREE.Mesh(cm, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x8a8a9a })); this.farCloud.userData.par = 0.5; this.scene.add(this.farCloud);
    }
    if (land.far === "cliffs") for (let k = 0; k < 8; k++) { const x = (r() - 0.5) * 900, z = -110 - r() * 120; const sh = new THREE.BoxGeometry(14, 3, 4); sh.translate(0, -5, 0); const mast = new THREE.CylinderGeometry(0.5, 0.5, 14, 5); mast.translate(0, 2, 0); const sail = new THREE.BoxGeometry(8, 7, 0.2); sail.translate(1, 4, 0); extra.push(merge([colorize(sh, "#4A3A2A"), colorize(mast, "#3A2A1A"), colorize(sail, k % 2 ? "#F2EAD8" : "#2A2A2A")]).translate(x, 0, z)); }
    if (land.far === "terraces") for (let k = 0; k < 6; k++) { const x = (r() - 0.5) * 800, z = -120 - r() * 100; const tiers: THREE.BufferGeometry[] = []; for (let t = 0; t < 4; t++) { const b = new THREE.BoxGeometry(14 - t * 3, 4, 14 - t * 3); b.translate(0, t * 4.6 + 2, 0); tiers.push(colorize(b, "#C8302A")); const roof = new THREE.ConeGeometry(11 - t * 2.4, 3, 4); roof.rotateY(Math.PI / 4); roof.translate(0, t * 4.6 + 5, 0); tiers.push(colorize(roof, "#3A2A34")); } extra.push(merge(tiers).translate(x, 6, z)); glowList.push({ x, y: 9, z: z + 7, col: "#FFB04A", size: 18 }); }
    if (land.far === "hills" && (land.id === "meadow" || land.id === "autumn")) for (let k = 0; k < 10; k++) { const x = (r() - 0.5) * 900, z = -100 - r() * 60; const t = new THREE.CylinderGeometry(1.6, 2.6, 12, 8); t.translate(0, 6, 0); const bl = new THREE.BoxGeometry(1.2, 16, 0.3); bl.translate(0, 12, 2.5); const bl2 = bl.clone(); bl2.rotateZ(Math.PI / 2); extra.push(merge([colorize(t, "#E8E0D0"), colorize(bl, "#F2EAD8"), colorize(bl2, "#F2EAD8")]).translate(x, this.profile(land.far, x, 0) * 28 - 6, z)); }
    if (extra.length) { const g = merge(extra); const m = new THREE.Mesh(g, this.farMat); m.userData.par = 0.6; m.frustumCulled = false; this.scene.add(m); this.far.push(m); }
    if (glowList.length) {
      const gg = new THREE.BufferGeometry(), p = new Float32Array(glowList.length * 3), c = new Float32Array(glowList.length * 4), s = new Float32Array(glowList.length), cc = new THREE.Color();
      glowList.forEach((q, k) => { p[k * 3] = q.x; p[k * 3 + 1] = q.y; p[k * 3 + 2] = q.z; cc.set(q.col); c[k * 4] = cc.r; c[k * 4 + 1] = cc.g; c[k * 4 + 2] = cc.b; c[k * 4 + 3] = 0.55; s[k] = q.size; });
      gg.setAttribute("position", new THREE.BufferAttribute(p, 3)); gg.setAttribute("aCol", new THREE.BufferAttribute(c, 4)); gg.setAttribute("aSize", new THREE.BufferAttribute(s, 1));
      const pts = new THREE.Points(gg, this.glowMat) as unknown as THREE.Mesh; pts.userData.par = 0.6; pts.frustumCulled = false; this.scene.add(pts); this.far.push(pts);
    }
  }
  /** the far skyline's height (0..1) at x for a kind of land */
  private profile(kind: Land["far"], x: number, li: number): number {
    const f = 0.006 + li * 0.002, n = fbm(x * f, li * 13.7, 5);
    switch (kind) {
      case "hills": return 0.25 + n * 0.75;
      case "mesas": { const v = n * 1.2; return v > 0.55 ? 0.78 + (v - 0.55) * 0.12 : v * 0.6; }
      case "peaks": { const ridge = 1 - Math.abs(fbm(x * f * 1.4, li * 3.1, 4) * 2 - 1); return 0.15 + Math.pow(ridge, 1.6) * 0.95; }
      case "spires": return 0.2 + Math.pow(Math.abs(Math.sin(x * 0.03 + li)) * n, 0.7);
      case "volcano": return 0.2 + n * 0.55;
      case "cliffs": return 0.15 + Math.pow(n, 1.4) * 0.9;
      case "terraces": { const v = 0.2 + n * 0.8; return Math.floor(v * 7) / 7; }
      case "crystals": return 0.2 + n * 0.7;
      case "clouds": return 0.05 + n * 0.25;
      case "towers": return 0.15 + n * 0.5;
    }
    return n;
  }

  // ------------------------------------------------ per frame
  update(dt: number, t: number, cam: THREE.Camera, flashOn: boolean) {
    this.sky.position.copy(cam.position);
    this.skyU.uTime.value = t; this.propU.uTime.value = t; this.waterMat.uniforms.uTime.value = t;
    for (const m of this.far) { const par = m.userData.par as number; m.position.x = cam.position.x * par; }
    if (this.farCloud) this.farCloud.position.x = cam.position.x * 0.5 + Math.sin(t * 0.02) * 20;
    for (const s of this.segs.values()) for (const sp of s.spin) { if (sp.axis === "z") sp.m.rotateZ(dt * sp.sp); else sp.m.rotateX(dt * sp.sp); }
    // lightning over the Citadel (and in stormy remixes)
    if (flashOn) { this.flashT -= dt; if (this.flashT < 0) { this.flashK = 1; this.flashT = 3 + Math.random() * 6; } }
    this.flashK = Math.max(0, this.flashK - dt * 3.5);
    this.skyU.uFlash.value = this.flashK * (0.6 + 0.4 * Math.sin(t * 60));
    if (this.plume) {
      const p = this.plume, a = p.pts.geometry.attributes, s = a.aSize.array as Float32Array, c = a.aCol.array as Float32Array, par = cam.position.x * 0.6;
      for (let i = 0; i < p.life.length; i++) {
        let l = p.life[i] + dt * 0.05; if (l > 1) l -= 1; p.life[i] = l;
        p.pos[i * 3] = p.x + par + Math.sin(i * 1.7 + t * 0.2) * 6 + l * 60; p.pos[i * 3 + 1] = p.y + l * 140; p.pos[i * 3 + 2] = p.z + Math.cos(i) * 6;
        s[i] = 30 + l * 110; c[i * 4 + 3] = (1 - l) * 0.45 * Math.min(1, l * 8);
      }
      a.position.needsUpdate = true; a.aSize.needsUpdate = true; a.aCol.needsUpdate = true;
    }
  }
  get flash() { return this.flashK; }
  dispose() {
    for (const i of [...this.segs.keys()]) this.drop(i);
    for (const m of this.far) { this.scene.remove(m); m.geometry.dispose(); }
    if (this.plume) { this.scene.remove(this.plume.pts); this.plume.pts.geometry.dispose(); }
    if (this.farCloud) { this.scene.remove(this.farCloud); this.farCloud.geometry.dispose(); (this.farCloud.material as THREE.Material).dispose(); }
    this.scene.remove(this.sky); this.sky.geometry.dispose(); (this.sky.material as THREE.Material).dispose();
    this.scene.remove(this.group);
    for (const m of [this.farMat, this.terrMat, this.propMat, this.waterMat, this.glowMat, this.plumeMat]) m.dispose();
  }
}
function colorize(g: THREE.BufferGeometry, col: string): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g; const n = q.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col);
  for (let i = 0; i < n; i++) { const k = 0.85 + 0.15 * Math.sin(i * 0.37); c[i * 3] = cc.r * k; c[i * 3 + 1] = cc.g * k; c[i * 3 + 2] = cc.b * k; }
  q.setAttribute("color", new THREE.BufferAttribute(c, 3)); return q;
}
