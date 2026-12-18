// Brinefire Corsairs' materials. The sky is a gradient dome with a sun (or moon) disc, cloud bands and a storm that
// darkens it and lights it with lightning. The ocean is a grid around the camera that rolls with four travelling waves
// (the same waves the ships ride, in ocean.ts), its colour from deep to shallow by depth and crest, the sky reflected by
// a fresnel term, a hot sun glint, ripples and wind-blown foam on the crests, turquoise shallows and a ring of surf round
// every island. Islands and props are flat-shaded; leaves sway in the wind and glowing parts light themselves. Sails
// billow and flags ripple. Far islands and the sea's landmark sink into the haze.
import * as THREE from "three";
import { WAVES } from "./ocean";

export interface SkyU { uTop: { value: THREE.Color }; uMid: { value: THREE.Color }; uLow: { value: THREE.Color }; uSun: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uTime: { value: number }; uDisc: { value: number }; uStorm: { value: number }; uFlash: { value: number } }
export const skyU = (): SkyU => ({ uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uDisc: { value: 700 }, uStorm: { value: 0 }, uFlash: { value: 0 } });

export function skyMat(U: SkyU) {
  return new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uSun; uniform vec3 uSunDir; uniform float uTime; uniform float uDisc; uniform float uStorm; uniform float uFlash; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vD); float y = d.y;
        vec3 c = y > 0.14 ? mix(uMid, uTop, smoothstep(0.14, 0.8, y)) : mix(uLow, uMid, smoothstep(-0.03, 0.14, y));
        float s = max(0.0, dot(d, normalize(uSunDir)));
        float disc = smoothstep(1.0 - 3.0 / uDisc, 1.0 - 1.6 / uDisc, s);
        c += uSun * (disc * 1.6 + pow(s, 22.0) * 0.32 + pow(s, 5.0) * 0.12) * (1.0 - uStorm * 0.85);
        // cumulus bands drifting over the sea
        vec2 q = d.xz / max(0.08, y + 0.2) * 1.3 + vec2(uTime * 0.008, uTime * 0.003);
        float cl = smoothstep(0.48 - uStorm * 0.3, 0.84, n(q) * 0.6 + n(q * 2.3 + 3.1) * 0.3 + n(q * 5.1) * 0.1) * smoothstep(0.0, 0.16, y) * (1.0 - smoothstep(0.55, 0.9, y) * (1.0 - uStorm));
        vec3 lit = mix(uLow * 1.08 + vec3(0.08), uSun * 1.05, 0.22 + 0.5 * pow(s, 5.0));
        vec3 dark = mix(uLow, uMid, 0.5) * 0.55;
        float under = n(q * 1.7 + 9.0);
        vec3 cc = mix(lit, dark, under * 0.45 + uStorm * 0.5);
        c = mix(c, cc, cl * (0.7 + uStorm * 0.3));
        c = mix(c, c * vec3(0.32, 0.36, 0.44), uStorm * 0.65);
        c += vec3(0.75, 0.82, 1.0) * uFlash * (0.4 + cl * 0.9);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export interface OceanU {
  uTime: { value: number }; uAmp: { value: number }; uChop: { value: number };
  uDeep: { value: THREE.Color }; uShallow: { value: THREE.Color }; uFoam: { value: THREE.Color }; uSkyLow: { value: THREE.Color }; uSkyMid: { value: THREE.Color };
  uSun: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uIsl: { value: THREE.Vector4[] }; uNight: { value: number }; uFlash: { value: number }; uFar: { value: number };
}
export const oceanU = (): OceanU => ({
  uTime: { value: 0 }, uAmp: { value: 1 }, uChop: { value: 0.5 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() },
  uSkyLow: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uIsl: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 1e6)) }, uNight: { value: 0 }, uFlash: { value: 0 }, uFar: { value: 600 },
});

// the waves as GLSL: the same directions, lengths and speeds as ocean.ts, so the ships ride the water you see
const WAVE_GLSL = WAVES.map((w, i) => {
  const k = (Math.PI * 2) / w.len, sp = Math.sqrt(9.8 * k);
  return `{ float k = ${k.toFixed(5)}; float ph = k * dot(p, vec2(${w.dx.toFixed(4)}, ${w.dz.toFixed(4)})) - ${sp.toFixed(5)} * t; float a = ${w.amp.toFixed(4)} * (${i >= 2 ? "uChop" : "1.0"}) * amp;
   h += a * sin(ph); g += a * k * cos(ph) * vec2(${w.dx.toFixed(4)}, ${w.dz.toFixed(4)}); }`;
}).join("\n");

export function oceanMat(U: OceanU, fogOn = true) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...(U as unknown as Record<string, THREE.IUniform>) }, fog: fogOn,
    vertexShader: `uniform float uTime; uniform float uAmp; uniform float uChop; uniform vec4 uIsl[12]; varying vec3 vWP; varying float vH; varying vec2 vG; varying float vShore;
      #include <fog_pars_vertex>
      float shoreK(vec2 p, out float sh){ float k = 1.0; sh = 1e6; for (int i = 0; i < 12; i++){ vec4 s = uIsl[i]; float d = length(p - s.xy) - s.z; sh = min(sh, d); k = min(k, smoothstep(-2.0, 26.0, d)); } return k; }
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 p = wp.xz; float t = uTime; float sh; float amp = uAmp * (0.25 + 0.75 * shoreK(p, sh));
        float dist = length(p - cameraPosition.xz); amp *= 1.0 - smoothstep(380.0, 620.0, dist) * 0.7;
        float h = 0.0; vec2 g = vec2(0.0);
        ${WAVE_GLSL}
        wp.y += h; vWP = wp.xyz; vH = h / max(0.2, uAmp); vG = g; vShore = sh;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam; uniform vec3 uSkyLow; uniform vec3 uSkyMid; uniform vec3 uSun; uniform vec3 uSunDir; uniform float uNight; uniform float uFlash; uniform float uChop;
      varying vec3 vWP; varying float vH; varying vec2 vG; varying float vShore;
      #include <fog_pars_fragment>
      float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 p = vWP.xz; float t = uTime;
        // fine ripples on top of the big waves
        vec2 r = vec2(sin(p.x * 1.3 + t * 2.1 + sin(p.y * 0.7)) + sin((p.x + p.y) * 2.7 - t * 2.9) * 0.5, cos(p.y * 1.1 - t * 1.7 + sin(p.x * 0.9)) + cos((p.x - p.y) * 2.3 + t * 3.3) * 0.5) * 0.06;
        vec3 n = normalize(vec3(-vG.x - r.x, 1.0, -vG.y - r.y));
        vec3 v = normalize(cameraPosition - vWP);
        float fres = 0.03 + 0.97 * pow(1.0 - max(0.0, dot(n, v)), 5.0);
        float shore = 1.0 - smoothstep(0.0, 34.0, vShore);
        vec3 water = mix(uDeep, uShallow, clamp(shore * 0.95 + smoothstep(-0.2, 1.0, vH) * 0.28, 0.0, 1.0));
        // light through the crest (subsurface glow toward the sun)
        float sss = pow(max(0.0, dot(-v, normalize(vec3(uSunDir.x, 0.0, uSunDir.z)) * -1.0)), 3.0) * smoothstep(0.1, 1.0, vH) * 0.35;
        water += uShallow * sss;
        vec3 R = reflect(-v, n);
        vec3 sky = mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.5, R.y));
        vec3 c = mix(water, sky, fres * 0.75);
        vec3 L = normalize(uSunDir);
        float spec = pow(max(0.0, dot(R, L)), 220.0) * 3.2 + pow(max(0.0, dot(R, L)), 24.0) * 0.18;
        c += uSun * spec * (1.0 - uNight * 0.55);
        c *= 0.72 + 0.28 * max(0.0, dot(n, L));
        // foam on the windward crests, broken up by noise
        float fn = vn(p * 0.35 + vec2(t * 0.4, t * 0.1)) * 0.6 + vn(p * 1.1 - t * 0.3) * 0.4;
        float crest = smoothstep(0.62 - uChop * 0.12, 1.05, vH + fn * 0.35) * 0.85;
        // surf on the beach and shallows
        float surf = (1.0 - smoothstep(0.0, 6.0, vShore + fn * 4.0)) + (1.0 - smoothstep(3.0, 9.0, abs(vShore - 9.0 - sin(t * 1.2 + fn * 6.0) * 2.5))) * 0.35 * shore;
        c = mix(c, uFoam, clamp(crest + surf, 0.0, 1.0) * 0.9);
        c += vec3(0.6, 0.7, 0.9) * uFlash * 0.25;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** islands, props, forts and loot: flat-shaded, vertex coloured; leaves (paint 4) sway, glowing parts (paint 3) light themselves */
export function landMat(time: { value: number }, key = "brine-land") {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint; uniform float uT;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
if (paint > 3.5) { vec4 wq = modelMatrix * vec4(position, 1.0);
#ifdef USE_INSTANCING
  wq = modelMatrix * instanceMatrix * vec4(position, 1.0);
#endif
  float k = 0.18 + max(0.0, position.y) * 0.02; transformed.x += sin(uT * 1.4 + wq.x * 0.21 + wq.z * 0.13) * k; transformed.z += cos(uT * 1.2 + wq.z * 0.19) * k * 0.7; }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vPaint;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5 && vPaint < 3.5) totalEmissiveRadiance += diffuseColor.rgb * 1.5;");
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** ship hulls, masts and guns: "@a" / "@b" parts take the instance's colours (iA hull, iB trim); glow parts light themselves;
 *  a ghost amount (iG) turns a ship into a translucent green phantom with a glowing rim */
export function shipMat(key = "brine-ship") {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.08 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; attribute vec3 iA; attribute vec3 iB; attribute float iG; varying float vPaint; varying float vGhost;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint; vGhost = iG;\n  vColor.rgb *= (paint < 0.5 || paint > 2.5) ? vec3(1.0) : (paint < 1.5 ? iA : iB);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPaint; varying float vGhost;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (vPaint > 2.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;
  if (vGhost > 0.01) { float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.5, 0.42), vGhost * 0.7); totalEmissiveRadiance += vec3(0.3, 1.0, 0.7) * fr * vGhost * 1.4; }`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** sails and flags: double sided, billowing forward with the wind and fluttering at the edges (paint 4 = a flag) */
export function sailMat(time: { value: number }, wind: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time; sh.uniforms.uW = wind;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; attribute vec3 iA; attribute vec3 iB; attribute float iG; attribute vec2 sail; uniform float uT; uniform float uW; varying float vGhost; varying float vPaint;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vGhost = iG; vPaint = paint;\n  vColor.rgb *= (paint < 0.5 || paint > 2.5) ? vec3(1.0) : (paint < 1.5 ? iA : iB);")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
{ float ip = 0.0;
#ifdef USE_INSTANCING
  ip = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.07;
#endif
  if (paint > 3.5) { float k = sail.x; transformed.x += sin(uT * 9.0 + k * 6.0 + ip) * 0.18 * k; transformed.y += cos(uT * 7.0 + k * 5.0 + ip) * 0.06 * k; }
  else { float bx = 1.0 - pow(sail.x * 2.0 - 1.0, 2.0), by = 1.0 - pow(sail.y * 2.0 - 1.0, 2.0); transformed.z += bx * by * (0.5 + uW * 1.1 + sin(uT * 2.3 + ip + sail.y * 3.0) * 0.08) * (0.6 + 0.4 * sail.y); } }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGhost; varying float vPaint;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * 0.12;
  if (vPaint > 2.5 && vPaint < 3.5) totalEmissiveRadiance += diffuseColor.rgb * 1.4;
  if (vGhost > 0.01) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.9, 0.75), vGhost * 0.6); totalEmissiveRadiance += vec3(0.25, 0.85, 0.6) * vGhost * 0.7; }`);
  };
  m.customProgramCacheKey = () => "brine-sail";
  return m;
}

/** the far islands and the landmark: lit by the sun, sunk into the haze colour by `k` (more at their feet) */
export function farMat(haze: THREE.Color, k: number) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = { value: haze }; sh.uniforms.uHK = { value: k };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint; varying float vH;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint; vH = position.y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPaint; varying float vH; uniform vec3 uHaze; uniform float uHK;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5 && vPaint < 3.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;")
      .replace("#include <opaque_fragment>", "float hz = clamp(uHK + (1.0 - smoothstep(0.0, 50.0, vH)) * 0.3, 0.0, 0.95); outgoingLight = mix(outgoingLight, uHaze, (vPaint > 2.5 && vPaint < 3.5) ? hz * 0.4 : hz);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => `brine-far-${k}`;
  return m;
}
