// Cliffhanger Coach's materials: instanced painted models (each copy's colours, a hit flash, wind sway and night
// glow), the terrain (vertex-painted, with fine noise and rock strata on steep faces), the road (asphalt, edge and
// centre lines, gravel shoulders, wet sheen), the sea / lava / cloud sea, the sky (gradient, sun, drifting clouds,
// stars and aurora), the far horizon ring (hazed by distance) and the riders (one body, styles picked and limbs posed
// per copy in the vertex shader).
import * as THREE from "three";

export interface Shared { uTime: { value: number }; uNight: { value: number }; uWet: { value: number } }
export const shared = (): Shared => ({ uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 } });

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += vn(p) * a; p *= 2.03; a *= 0.5; } return s; }
`;

/** painted instanced models: aBody / aTrim colours replace the magenta / cyan keys; yellow glows in the trim colour */
export function instMat(S: Shared, opts: { sway?: boolean; emissiveKeys?: boolean } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.uTime; sh.uniforms.uNight = S.uNight;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec3 iBody; attribute vec3 iTrim; attribute vec4 iFx; uniform float uTime; uniform float uNight; varying float vGlow; varying float vFlash;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
${opts.sway ? "float sw = iFx.z * max(0.0, position.y - 1.2) * 0.022; transformed.x += sin(uTime * 1.4 + iFx.w) * sw; transformed.z += cos(uTime * 1.1 + iFx.w * 1.3) * sw * 0.6;" : ""}`)
      .replace("#include <color_vertex>", `#include <color_vertex>
{ vec3 c = color.rgb; float isB = step(distance(c, vec3(1.0, 0.0, 1.0)), 0.03); float isT = step(distance(c, vec3(0.0, 1.0, 1.0)), 0.03); float isG = step(distance(c, vec3(1.0, 1.0, 0.0)), 0.03);
  vColor = mix(vColor, iBody, isB); vColor = mix(vColor, iTrim, clamp(isT + isG, 0.0, 1.0)); vGlow = isG * (0.28 + uNight * 1.5) * iFx.y; vFlash = iFx.x; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow; varying float vFlash;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow + vec3(vFlash);");
  };
  m.customProgramCacheKey = () => `coach-inst-${opts.sway ? 1 : 0}`;
  return m;
}

/** the terrain: vertex colours from the builder plus fine noise and rock strata where it's steep */
export function terrainMat(S: Shared, strata: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uStrata = strata; sh.uniforms.uWet = S.uWet;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying float vUp;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vUp = normalize(mat3(modelMatrix) * objectNormal).y;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vWP; varying float vUp; uniform float uStrata; uniform float uWet;
${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ float n = vn(vWP.xz * 0.21) * 0.6 + vn(vWP.xz * 1.3) * 0.4;
  diffuseColor.rgb *= 0.88 + 0.22 * n;
  // crisp rock layers on the cliffs: dark seams, a sunlit lip on every ledge, each layer its own shade, and vertical cracks
  float steep = 1.0 - smoothstep(0.5, 0.78, vUp);
  float ly = vWP.y * 0.42 + vn(vWP.xz * 0.06) * 2.2, f = fract(ly);
  float seam = 1.0 - smoothstep(0.0, 0.07, f) * (1.0 - smoothstep(0.88, 1.0, f));
  float lip = smoothstep(0.07, 0.11, f) * (1.0 - smoothstep(0.14, 0.24, f));
  float layer = vn(vec2(floor(ly) * 3.1, 7.0)) - 0.5;
  float crack = smoothstep(0.64, 0.7, vn(vec2((vWP.x + vWP.z) * 0.8, vWP.y * 0.25)));
  diffuseColor.rgb *= 1.0 + steep * uStrata * (-0.34 * seam + 0.1 * lip + 0.26 * layer - 0.16 * crack - 0.04 * vn(vWP.xz * 3.0 + vWP.y));
  diffuseColor.rgb *= 1.0 - uWet * 0.18; }`);
  };
  m.customProgramCacheKey = () => "coach-terrain";
  return m;
}

export interface RoadU { uAsphalt: { value: THREE.Color }; uLine: { value: THREE.Color }; uDirt: { value: THREE.Color }; uHalf: { value: number } }
/** the road surface: u = metres from the centre line, v = metres along the road */
export function roadMat(S: Shared, ru: RoadU) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ru, { uWet: S.uWet, uNight: S.uNight });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aRoad; varying vec2 vRoad;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoad = aRoad;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec2 vRoad; uniform vec3 uAsphalt; uniform vec3 uLine; uniform vec3 uDirt; uniform float uHalf; uniform float uWet; uniform float uNight;
${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ float u = vRoad.x, au = abs(u), v = vRoad.y;
  float n = vn(vec2(u * 3.0, v * 0.8)) * 0.5 + vn(vec2(u * 11.0, v * 7.0)) * 0.5;
  vec3 c = uAsphalt * (0.9 + 0.18 * n);
  float edge = smoothstep(uHalf - 0.42, uHalf - 0.36, au) * (1.0 - smoothstep(uHalf - 0.22, uHalf - 0.16, au));
  c = mix(c, vec3(0.93), edge * 0.95);
  float dash = step(fract(v / 9.0), 0.5);
  float mid = 1.0 - smoothstep(0.06, 0.1, abs(au - 0.14));
  c = mix(c, uLine, mid * dash);
  float sh = smoothstep(uHalf - 0.05, uHalf + 0.15, au);
  vec3 dirt = uDirt * (0.8 + 0.3 * vn(vec2(u * 2.0, v * 2.0)));
  c = mix(c, dirt, sh);
  float wet = uWet * (1.0 - sh);
  c *= 1.0 - wet * 0.32;
  c += wet * 0.06 * vn(vec2(u * 0.7, v * 0.2 - 3.0));
  diffuseColor.rgb = c; }`);
  };
  m.customProgramCacheKey = () => "coach-road";
  return m;
}

export interface WaterU { uDeep: { value: THREE.Color }; uShallow: { value: THREE.Color }; uSkyC: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uSunC: { value: THREE.Color }; uKind: { value: number } }
/** the sea (kind 0), lava (1) or the sea of clouds (2) */
export function waterMat(S: Shared, wu: WaterU) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...wu, uTime: S.uTime, uNight: S.uNight },
    vertexShader: `varying vec3 vW; varying float vD;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; vD = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSkyC; uniform vec3 uSunDir; uniform vec3 uSunC; uniform float uKind; uniform float uTime; uniform float uNight;
varying vec3 vW; varying float vD;
#include <fog_pars_fragment>
${NOISE}
void main(){
  vec2 p = vW.xz;
  vec3 col; float a;
  if (uKind < 0.5) {
    float n1 = vn(p * 0.06 + vec2(uTime * 0.05, uTime * 0.03)), n2 = vn(p * 0.17 - vec2(uTime * 0.07, -uTime * 0.04)), n3 = vn(p * 0.6 + uTime * 0.2);
    vec3 nrm = normalize(vec3((n1 - 0.5) * 0.6 + (n2 - 0.5) * 0.4 + (n3 - 0.5) * 0.12, 1.0, (n2 - 0.5) * 0.6 - (n1 - 0.5) * 0.3));
    vec3 V = normalize(cameraPosition - vW);
    float fres = pow(1.0 - max(dot(V, nrm), 0.0), 3.0);
    col = mix(uShallow, uDeep, smoothstep(30.0, 260.0, vD) * 0.7 + n1 * 0.2);
    col = mix(col, uSkyC, fres * 0.55);
    vec3 H = normalize(V + uSunDir); float sp = pow(max(dot(nrm, H), 0.0), 140.0);
    col += uSunC * sp * (1.6 - uNight) + vec3(step(0.93, n3) * 0.12 * (1.0 - uNight));
    a = mix(0.78, 0.96, smoothstep(10.0, 140.0, vD));
  } else if (uKind < 1.5) {
    float f = fbm2(p * 0.05 + vec2(uTime * 0.02, uTime * 0.012)), g = fbm2(p * 0.19 - uTime * 0.05);
    float crack = smoothstep(0.42, 0.5, f) * (1.0 - smoothstep(0.5, 0.6, f));
    col = mix(uDeep, uShallow, g) * (1.4 + 0.6 * sin(uTime * 2.0 + f * 9.0) * 0.2);
    col = mix(col, vec3(0.08, 0.05, 0.05), crack * 0.85);
    a = 1.0;
  } else if (uKind < 2.5) {
    float f = fbm2(p * 0.012 + vec2(uTime * 0.006, 0.0)), g = fbm2(p * 0.04 - uTime * 0.01);
    col = mix(uShallow, uSkyC, 0.25) * (0.86 + 0.2 * f + 0.1 * g);
    col = mix(col, uDeep, (1.0 - f) * 0.35);
    a = 0.94;
  } else {
    float f = fbm2(p * 0.008), g = vn(p * 0.09);
    col = mix(uDeep, uShallow, f) * (0.86 + 0.18 * g) * (0.75 + 0.25 * max(dot(vec3(0.0, 1.0, 0.0), uSunDir), 0.0)) * (1.0 - uNight * 0.55);
    a = 1.0;
  }
  gl_FragColor = vec4(col, a);
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true,
  });
}

export interface SkyU {
  uTop: { value: THREE.Color }; uMid: { value: THREE.Color }; uHor: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uSunC: { value: THREE.Color };
  uClouds: { value: number }; uCloudC: { value: THREE.Color }; uStars: { value: number }; uAurora: { value: number };
}
export function skyMat(S: Shared, su: SkyU) {
  return new THREE.ShaderMaterial({
    uniforms: { ...su, uTime: S.uTime },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunC; uniform float uClouds; uniform vec3 uCloudC; uniform float uStars; uniform float uAurora; uniform float uTime;
varying vec3 vP;
${NOISE}
void main(){
  vec3 d = normalize(vP); float h = d.y;
  vec3 col = mix(uMid, uTop, smoothstep(0.05, 0.75, h));
  col = mix(uHor, col, smoothstep(-0.02, 0.22, h));
  if (h < 0.0) col = mix(uHor, uHor * 0.82, smoothstep(0.0, -0.3, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunC * (smoothstep(0.9993, 0.9997, s) * 3.0 + pow(s, 9.0) * 0.28 + pow(s, 2.5) * 0.08);
  if (uStars > 0.0 && h > 0.0) { vec2 g = floor(d.xz / (h + 0.4) * 260.0); float st = step(0.9965, h21(g)) * (0.6 + 0.4 * sin(uTime * 3.0 + h21(g + 3.0) * 30.0)); col += vec3(st) * uStars * smoothstep(0.0, 0.3, h); }
  if (uAurora > 0.0 && h > 0.05) { float x = d.x / (h + 0.3) * 1.6 + uTime * 0.03; float band = sin(x * 3.0 + sin(x * 1.7 + uTime * 0.2) * 2.0) * 0.5 + 0.5; float a = smoothstep(0.08, 0.35, h) * (1.0 - smoothstep(0.35, 0.8, h)) * band; col += mix(vec3(0.1, 1.0, 0.55), vec3(0.6, 0.3, 1.0), smoothstep(0.2, 0.6, h)) * a * uAurora * 0.55; }
  if (uClouds > 0.0 && h > 0.0) { vec2 p = d.xz / (h + 0.12) * 1.4 + vec2(uTime * 0.004, uTime * 0.002); float c = fbm2(p * 1.6); c = smoothstep(0.5 - uClouds * 0.12, 0.78, c) * smoothstep(0.0, 0.18, h); vec3 cc = uCloudC + uSunC * pow(s, 4.0) * 0.25; col = mix(col, cc, c * 0.85); }
  gl_FragColor = vec4(col, 1.0);
}`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

export interface FarU { uHaze: { value: THREE.Color }; uHazeK: { value: number }; uSunDir: { value: THREE.Vector3 }; uLight: { value: THREE.Color }; uGlowC: { value: THREE.Color }; uFade: { value: number } }
/** the horizon ring: soft light, hazed into the sky colour, glows at night */
export function farMat(S: Shared, fu: FarU) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fu, uNight: S.uNight },
    vertexShader: `attribute vec3 color; varying vec3 vC; varying vec3 vN; varying float vY;
void main(){ vC = color; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uHaze; uniform float uHazeK; uniform vec3 uSunDir; uniform vec3 uLight; uniform vec3 uGlowC; uniform float uNight; uniform float uFade;
varying vec3 vC; varying vec3 vN; varying float vY;
void main(){
  float isG = step(distance(vC, vec3(1.0, 1.0, 0.0)), 0.03);
  float l = 0.62 + 0.38 * max(dot(vN, uSunDir), 0.0) + 0.1 * vN.y;
  vec3 c = vC * l * uLight;
  c = mix(c, uHaze, uHazeK * clamp(1.0 - vY * 0.6, 0.35, 1.0));
  c = mix(c, uGlowC * (0.5 + uNight * 1.8), isG);
  gl_FragColor = vec4(mix(uHaze, c, uFade), 1.0);
}`,
    fog: false,
  });
}

/** merged static models (rails, bridges, posts, stops): pure yellow parts glow in the given colour, more at night */
export function staticMat(S: Shared, glow: { value: THREE.Color }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = S.uNight; sh.uniforms.uGlowC = glow;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vG;")
      .replace("#include <color_vertex>", "#include <color_vertex>\nvG = step(distance(color.rgb, vec3(1.0, 1.0, 0.0)), 0.03);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vG; uniform float uNight; uniform vec3 uGlowC;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uGlowC, vG);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlowC * vG * (0.35 + uNight * 1.6);");
  };
  m.customProgramCacheKey = () => "coach-static";
  return m;
}

/** riders: per-copy skin / top / bottom / hat / accent colours, hat, eyes, mouth and extras, and arm, leg and head poses */
export function riderMat(S: Shared) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec4 iCol; attribute float iAcc;
attribute vec4 iStyle; attribute vec4 iPose; attribute vec4 iPose2; uniform float uTime; varying float vGlowR;
vec3 unpackC(float v){ vec3 c = vec3(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0; return pow(c, vec3(2.2)); }
mat3 rX(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rZ(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
mat3 rY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
float pt = color.x; mat3 R = mat3(1.0); vec3 piv = vec3(0.0); float hide = 0.0;
if (pt > 1.5 && pt < 3.5) { float sd = pt < 2.5 ? -1.0 : 1.0; vec2 a = pt < 2.5 ? iPose.xy : iPose.zw; piv = vec3(0.29 * sd, 0.92, 0.0); R = rZ(a.y * sd) * rX(a.x); }
else if (pt > 3.5 && pt < 5.5) { float a = pt < 4.5 ? iPose2.x : iPose2.y; piv = vec3(0.0, 0.47, 0.0); R = rX(a); }
else if (pt > 0.5 && pt < 1.5 || pt > 9.5 && pt < 39.5) { piv = vec3(0.0, 0.98, 0.0); R = rY(iPose2.w) * rZ(iPose2.z); }
if (pt > 9.5 && pt < 29.5 && abs(pt - 10.0 - iStyle.x) > 0.5) hide = 1.0;
if (pt > 29.5 && pt < 34.5 && abs(pt - 30.0 - iStyle.y) > 0.5) hide = 1.0;
if (pt > 34.5 && pt < 39.5 && abs(pt - 35.0 - iStyle.z) > 0.5) hide = 1.0;
if (pt > 39.5 && pt < 40.5 && mod(iStyle.w, 2.0) < 0.5) hide = 1.0;
if (pt > 40.5 && pt < 41.5 && mod(floor(iStyle.w / 2.0), 2.0) < 0.5) hide = 1.0;
objectNormal = R * objectNormal;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
transformed = R * (transformed - piv) + piv;
if (hide > 0.5) transformed = vec3(0.0, 0.7, 0.0);`)
      .replace("#include <color_vertex>", `#include <color_vertex>
{ float sl = color.y; vec3 c = unpackC(iCol.x);
  if (sl > 0.5 && sl < 1.5) c = unpackC(iCol.y); else if (sl > 1.5 && sl < 2.5) c = unpackC(iCol.z); else if (sl > 2.5 && sl < 3.5) c = unpackC(iCol.w); else if (sl > 3.5 && sl < 4.5) c = unpackC(iAcc);
  else if (sl > 4.5 && sl < 5.5) c = vec3(0.02); else if (sl > 5.5 && sl < 6.5) c = vec3(0.95); else if (sl > 6.5 && sl < 7.5) c = vec3(0.06, 0.06, 0.08);
  else if (sl > 7.5 && sl < 8.5) c = vec3(1.0, 0.38, 0.45); else if (sl > 8.5 && sl < 9.5) c = vec3(0.35, 0.04, 0.06); else if (sl > 9.5) c = vec3(0.1, 0.25, 0.6);
  vColor = c; vGlowR = 0.0; }`);
  };
  m.customProgramCacheKey = () => "coach-rider";
  return m;
}
