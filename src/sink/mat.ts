// Sinkhole Havoc's world material: one flat-shaded Lambert material for every instanced model. It paints each
// instance's own colours into the "@a / @b / @c" parts (shirts, trousers and skin; car paint; wall tints), draws the
// windows of "@w" walls and the glass of "@g" curtain walls (a sky reflection by day, warm lights scattered over the
// floors at night), makes "!" and "@e" parts glow, swings the arms and legs of walking people and animals (and throws
// their arms up when they panic or fall), and darkens anything that drops into a sinkhole the deeper it goes.
import * as THREE from "three";

export interface WorldUniforms { uCam: { value: THREE.Vector3 }; uFocus: { value: THREE.Vector3 }; uCutR: { value: number }; uNight: { value: number }; uGlassA: { value: THREE.Color }; uGlassB: { value: THREE.Color }; uLit: { value: THREE.Color } }
export function worldUniforms(): WorldUniforms {
  return { uCam: { value: new THREE.Vector3() }, uFocus: { value: new THREE.Vector3() }, uCutR: { value: 0 }, uNight: { value: 0 }, uGlassA: { value: new THREE.Color("#3a5a7a") }, uGlassB: { value: new THREE.Color("#a8d4f0") }, uLit: { value: new THREE.Color("#ffd890") } };
}

export function worldMat(u: WorldUniforms, anim: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    if (anim) sh.defines = { ...(sh.defines ?? {}), SINK_ANIM: 1 };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute float paint; attribute vec3 limb;
#ifdef USE_INSTANCING
attribute vec3 iA; attribute vec3 iB; attribute vec3 iC;
#ifdef SINK_ANIM
attribute vec3 iAnim;
#endif
#endif
varying float vPaint; varying vec3 vLP; varying vec3 vLN; varying float vSeed; varying vec3 vWP;`)
      .replace("#include <color_vertex>", `#include <color_vertex>
vPaint = paint; vLP = position; vLN = normal; vSeed = 0.0;
#ifdef USE_INSTANCING
  vColor.rgb *= paint < 0.5 ? vec3(1.0) : paint < 1.5 ? iA : paint < 2.5 ? iB : paint < 3.5 ? iC : paint < 5.5 ? iA : paint < 6.5 ? vec3(1.0) : iA;
  vSeed = mod(floor(instanceMatrix[3].x * 0.731 + instanceMatrix[3].z * 0.377), 61.0);
#endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#if defined(SINK_ANIM) && defined(USE_INSTANCING)
  if (limb.x > 0.5) {
    float k = limb.x, isArm = step(2.5, k);
    float side = (k < 1.5 || (k > 2.5 && k < 3.5)) ? 1.0 : -1.0;
    float sw = sin(iAnim.x) * iAnim.y * 0.75 * side * (isArm > 0.5 ? -1.0 : 1.0);
    vec3 p = transformed; p.y -= limb.y;
    float c = cos(sw), s = sin(sw);
    p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
    if (isArm > 0.5 && iAnim.z > 0.01) {
      float r = -iAnim.z * (2.5 + 0.35 * sin(iAnim.x * 2.3 + side)) * side;
      p.x -= limb.z; float c2 = cos(r), s2 = sin(r);
      p = vec3(p.x * c2 - p.y * s2, p.x * s2 + p.y * c2, p.z); p.x += limb.z;
    }
    p.y += limb.y; transformed = p;
  }
  transformed.y += abs(sin(iAnim.x)) * 0.07 * iAnim.y;
#endif`)
      .replace("#include <project_vertex>", `#include <project_vertex>
#ifdef USE_INSTANCING
  vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float uNight; uniform vec3 uGlassA; uniform vec3 uGlassB; uniform vec3 uLit; uniform vec3 uCam; uniform vec3 uFocus; uniform float uCutR;
varying float vPaint; varying vec3 vLP; varying vec3 vLN; varying float vSeed; varying vec3 vWP;
float sinkHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
  // x-ray: whatever stands between the camera and your hole thins out to a dither, so the hole is never hidden
  if (uCutR > 0.0 && vWP.y > 0.5) {
    vec3 seg = uFocus - uCam; float tt = clamp(dot(vWP - uCam, seg) / max(1.0, dot(seg, seg)), 0.0, 1.0);
    float dd = length(vWP - (uCam + seg * tt)), rr = uCutR * (0.35 + 0.65 * tt);
    if (tt > 0.03 && tt < 0.96 && dd < rr) {
      vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
      float bay = (mod(q.x + q.y * 2.0, 4.0) * 4.0 + mod(q.x * 2.0 + q.y * 3.0, 4.0)) / 16.0;
      if (bay < smoothstep(rr, rr * 0.55, dd) * 0.8) discard;
    }
  }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  float winLit = 0.0, winH = 0.0;
  if (vPaint > 3.5 && vPaint < 5.5 && abs(vLN.y) < 0.5) {
    vec2 nn = normalize(vLN.xz + 1e-5);
    float u = dot(vLP.xz, vec2(-nn.y, nn.x));
    float gw = step(4.5, vPaint);
    vec2 cell = vec2(u / mix(2.2, 1.7, gw), (vLP.y - 0.3) / 3.0);
    vec2 f = fract(cell);
    float win = gw > 0.5 ? step(0.08, f.x) * step(0.12, f.y) * step(f.y, 0.9) : step(0.2, f.x) * step(f.x, 0.8) * step(0.26, f.y) * step(f.y, 0.8);
    if (vLP.y < 0.7) win = 0.0;
    // far away the window grid would shimmer: fade it to an even glassy tint
    float fw = fwidth(cell.x) + fwidth(cell.y); win = mix(win, 0.5, smoothstep(0.18, 0.5, fw));
    float sd = floor(vSeed + 0.5);
    winH = sinkHash(floor(cell) + vec2(sd * 3.0, sd * 7.0));
    vec3 glass = mix(uGlassA, uGlassB, clamp(f.y * 0.75 + winH * 0.35, 0.0, 1.0));
    if (gw > 0.5) glass = mix(glass, glass * vColor.rgb * 1.3, 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
    winLit = win * step(0.42, winH) * uNight;
  }
  float sinkDeep = smoothstep(0.05, -7.0, vWP.y);
  diffuseColor.rgb *= 1.0 - sinkDeep * 0.93;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  totalEmissiveRadiance += winLit * uLit * (0.6 + 0.5 * winH);
  if (vPaint > 5.5) totalEmissiveRadiance += vColor.rgb * (0.5 + uNight * 0.9);
  totalEmissiveRadiance *= 1.0 - sinkDeep * 0.9;`);
  };
  m.customProgramCacheKey = () => (anim ? "sink-world-anim" : "sink-world");
  return m;
}
