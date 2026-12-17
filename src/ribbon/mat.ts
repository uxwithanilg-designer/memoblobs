// Ribbon Rush's materials: instanced painted models (each copy's colours, a hit flash, wind sway and night glow), the
// low-poly faceted terrain (vertex-painted, fine noise, rock layers on steep faces, snow caps), the track's racing
// surface (asphalt panels, red-and-white kerbs, glowing edge lines, a centre dash, animated boost chevrons, checkpoint
// light bands, the chequered start and finish and hazard stripes on ramp lips), the sea / lava / sea of clouds, the
// sky (gradient, sun, drifting clouds, stars and aurora), the far horizon ring and the gold ghost car.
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
  m.customProgramCacheKey = () => `ribbon-inst-${opts.sway ? 1 : 0}`;
  return m;
}

/** the terrain: flat-shaded low-poly facets, vertex colours from the builder, fine noise and rock layers where it's steep */
export function terrainMat(S: Shared, strata: { value: number }, dry: { value: number } = { value: 0.5 }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uStrata = strata; sh.uniforms.uWet = S.uWet; sh.uniforms.uDry = dry;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vWP; uniform float uStrata; uniform float uWet; uniform float uDry;
${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP)));
  float up = abs(fn.y);
  float big = vn(vWP.xz * 0.011 + 3.7), mid = vn(vWP.xz * 0.05), fine = vn(vWP.xz * 0.37), grain = vn(vWP.xz * 1.9);
  // broad meadow patches, mid clumps and a fine grain, so open ground never reads as one flat colour
  diffuseColor.rgb *= (0.8 + 0.3 * big) * (0.9 + 0.14 * mid) * (0.95 + 0.08 * fine) * (0.97 + 0.05 * grain);
  // warm dry patches on flat ground (none on snow, ash or moon rock)
  float dryK = smoothstep(0.58, 0.82, big + (mid - 0.5) * 0.3) * smoothstep(0.75, 0.95, up) * uDry;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.04, 0.78), dryK * 0.7);
  float steep = 1.0 - smoothstep(0.55, 0.8, up);
  float ly = vWP.y * 0.22 + vn(vWP.xz * 0.02) * 1.6, f = fract(ly);
  float seam = 1.0 - smoothstep(0.0, 0.08, f) * (1.0 - smoothstep(0.9, 1.0, f));
  float layer = vn(vec2(floor(ly) * 3.1, 7.0)) - 0.5;
  diffuseColor.rgb *= 1.0 + steep * uStrata * (-0.22 * seam + 0.22 * layer);
  diffuseColor.rgb *= 1.0 - uWet * 0.16; }`);
  };
  m.customProgramCacheKey = () => "ribbon-terrain";
  return m;
}

export interface TrackU {
  uRoad: { value: THREE.Color }; uRoad2: { value: THREE.Color }; uKerbA: { value: THREE.Color }; uKerbB: { value: THREE.Color }; uEdge: { value: THREE.Color };
  uBoost: { value: THREE.Color }; uHalf: { value: number };
}
/** the racing surface: aRoad = (metres from the centre line, metres along the track); aFlag = 0 road, 1 boost pad,
 *  2 checkpoint band, 3 chequered start / finish, 4 ramp lip, 5 tunnel floor */
export function trackMat(S: Shared, tu: TrackU) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, tu, { uWet: S.uWet, uNight: S.uNight, uTime: S.uTime });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aRoad; attribute float aFlag; varying vec2 vRoad; varying float vFlag;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoad = aRoad; vFlag = aFlag;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec2 vRoad; varying float vFlag; uniform vec3 uRoad; uniform vec3 uRoad2; uniform vec3 uKerbA; uniform vec3 uKerbB; uniform vec3 uEdge; uniform vec3 uBoost;
uniform float uHalf; uniform float uWet; uniform float uNight; uniform float uTime; vec3 gGlow;
${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ float u = vRoad.x, au = abs(u), v = vRoad.y, H = uHalf;
  gGlow = vec3(0.0);
  float n = vn(vec2(u * 2.0, v * 0.6)) * 0.5 + vn(vec2(u * 9.0, v * 9.0)) * 0.5;
  // big poured panels: alternate shades, thin dark seams
  float panel = mod(floor(v / 16.0) + step(0.0, u), 2.0);
  vec3 c = mix(uRoad, uRoad2, panel * 0.55) * (0.93 + 0.12 * n);
  float sd = abs(fract(v / 16.0 + 0.5) - 0.5) * 16.0;
  c *= 1.0 - 0.18 * (1.0 - smoothstep(0.02, 0.07, sd)) * step(au, H - 1.4);
  c *= 1.0 - 0.12 * (1.0 - smoothstep(0.02, 0.05, au));
  // tyre-worn racing line
  c *= 1.0 - 0.07 * (1.0 - smoothstep(0.0, 2.2, abs(au - H * 0.42)));
  // centre dashes
  float dash = step(fract(v / 14.0), 0.42) * (1.0 - smoothstep(0.1, 0.16, au));
  c = mix(c, vec3(0.92), dash * 0.85);
  // kerbs: alternating blocks with a darker groove
  float kerb = smoothstep(H - 1.32, H - 1.26, au);
  float stripe = step(0.5, fract(v / 4.0));
  vec3 kc = mix(uKerbA, uKerbB, stripe) * (0.9 + 0.1 * smoothstep(H - 0.4, H - 0.1, au));
  c = mix(c, kc, kerb);
  // a neon line inside each kerb
  float line = smoothstep(H - 1.62, H - 1.56, au) * (1.0 - smoothstep(H - 1.4, H - 1.34, au));
  c = mix(c, uEdge, line); gGlow += uEdge * line * (0.4 + uNight * 1.2);
  // at night the asphalt keeps a soft sheen from the track lights, and the centre dashes glow faintly
  gGlow += c * uNight * 0.16 + vec3(0.92) * dash * uNight * 0.12;
  float fl = vFlag;
  if (fl > 0.5 && fl < 1.5) {
    // boost pad: glowing chevrons racing forward
    float ch = fract((v - au * 0.9) / 3.2 - uTime * 2.6);
    float chev = smoothstep(0.42, 0.5, ch) * (1.0 - smoothstep(0.78, 0.86, ch)) * step(au, H - 1.7);
    vec3 pad = mix(c * 0.55, uBoost, chev);
    c = mix(c, pad, step(au, H - 1.6)); gGlow += uBoost * chev * step(au, H - 1.6) * 1.4;
  } else if (fl > 1.5 && fl < 2.5) {
    float b = 1.0 - smoothstep(0.0, 1.6, abs(fract(v / 6.0) - 0.5) * 6.0);
    c = mix(c, uEdge, b * 0.8); gGlow += uEdge * b * 1.2;
  } else if (fl > 2.5 && fl < 3.5) {
    float chk = mod(floor(u / 1.2) + floor(v / 1.2), 2.0);
    c = mix(vec3(0.05), vec3(0.95), chk);
  } else if (fl > 3.5 && fl < 4.5) {
    float hz = step(0.5, fract((u + v) / 1.6));
    c = mix(c, mix(vec3(0.06), vec3(1.0, 0.82, 0.12), hz), step(au, H - 1.3)); gGlow += vec3(1.0, 0.7, 0.1) * hz * uNight * 0.4;
  } else if (fl > 4.5) {
    float g = 1.0 - smoothstep(0.0, 0.12, abs(fract(v / 5.0) - 0.5) * 5.0);
    gGlow += uEdge * g * 0.7;
  }
  float wet = uWet * (1.0 - kerb);
  c *= 1.0 - wet * 0.3;
  diffuseColor.rgb = c; }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow;");
  };
  m.customProgramCacheKey = () => "ribbon-track";
  return m;
}

export interface WaterU { uDeep: { value: THREE.Color }; uShallow: { value: THREE.Color }; uSkyC: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uSunC: { value: THREE.Color }; uKind: { value: number } }
/** the sea (kind 0), lava (1), the sea of clouds (2) or a plain valley floor (3) */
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

/** merged static models (track sides, walls, gates, the car): pure yellow parts glow in the given colour, more at night */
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
  m.customProgramCacheKey = () => "ribbon-static";
  return m;
}


/** the gold ghost: a see-through glowing car that drives the gold-medal pace */
export function ghostMat() {
  return new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
}
