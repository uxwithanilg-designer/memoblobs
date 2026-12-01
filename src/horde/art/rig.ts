// The rig material: animates rigged characters on the graphics card. Every vertex carries its body part and that
// part's pivot (attribute "rig"); every instance carries its colours (iA, iB) and its animation (iAnim: phase, speed,
// strength, mode). Modes: 0 a zombie's shamble (arms out front, swaying), 1 a zombie's sprint (arms pumping),
// 2 a soldier marching with the rifle up (a little recoil), 3 a crow's wingbeat, 4 a crawler dragging itself, 5 a
// boss's heavy stomp, 6 still (fallen). The hit flash is the instance colour.
import * as THREE from "three";

export function rigMat(opts: THREE.MeshStandardMaterialParameters = {}) {
  const u = { uT: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.05, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = u.uT;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
uniform float uT;
attribute float paint;
attribute vec4 rig;
#ifdef USE_INSTANCING
attribute vec3 iA;
attribute vec3 iB;
attribute vec4 iAnim;
#endif
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 rotZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float part = rig.x; vec3 pv = rig.yzw;
  float mode = iAnim.w, amp = iAnim.z;
  float t = uT * iAnim.y + iAnim.x;
  float sw = sin(t), side = (part < 2.5 || (part > 3.5 && part < 4.5)) ? 1.0 : -1.0;
  vec3 q = transformed - pv;
  if (mode > 5.5) { }
  else if (mode > 4.5) {
    // a boss: slow heavy stomps, arms swinging, the head rolling
    if (part > 3.5) q = rotX(q, sw * side * 0.35 * amp);
    else if (part > 1.5) q = rotX(q, -0.4 + sw * side * 0.5 * amp);
    else if (part > 0.5) q = rotZ(q, sin(t * 0.5) * 0.12);
  } else if (mode > 3.5) {
    // crawling: arms reach and pull in turn, legs drag
    if (part > 3.5) q = rotX(q, 0.15 + sw * side * 0.12);
    else if (part > 1.5) q = rotX(q, -1.9 + sw * side * 0.6 * amp);
  } else if (mode > 2.5) {
    // a wingbeat
    if (part > 1.5 && part < 3.5) q = rotZ(q, (part < 2.5 ? -1.0 : 1.0) * sin(t * 1.6) * 0.8 * amp);
  } else if (mode > 1.5) {
    // a soldier: marching legs, the rifle up and kicking
    if (part > 3.5) q = rotX(q, sw * side * 0.55 * amp);
    else if (part > 1.5) q = rotX(q, (part > 2.5 ? -1.45 : -1.25) + sin(uT * 31.0 + iAnim.x) * 0.04);
    else if (part > 0.5) q = rotX(q, 0.08);
  } else {
    // a zombie: shambling (mode 0) or sprinting (mode 1)
    float run = mode;
    if (part > 3.5) q = rotX(q, sw * side * mix(0.45, 0.9, run) * amp);
    else if (part > 1.5) q = rotX(q, mix(-1.35 + sw * side * 0.18, -0.6 + sw * side * 0.9, run) * amp);
    else if (part > 0.5) q = rotZ(rotX(q, mix(0.15, -0.25, run)), sin(t * 0.5) * 0.2 * amp);
  }
  transformed = q + pv;
  if (mode < 2.5) transformed.y += abs(sw) * 0.06 * amp;
}
#endif`)
      .replace("#include <color_vertex>", `#include <color_vertex>
#ifdef USE_INSTANCING
  vColor.rgb *= paint < 0.5 ? vec3(1.0) : (paint < 1.5 ? iA : iB);
#endif`);
  };
  m.customProgramCacheKey = () => "horde-rig";
  return { mat: m, uniforms: u };
}
