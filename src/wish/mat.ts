// Wishwater Isles' materials. One soft-toy Phong material for every instanced model (glossy highlight, a warm rim light
// so characters read against any background), which paints each instance's own colours into its "@a / @b / @c" parts,
// makes "!" and "@e" parts glow (brighter at night), swings the arms, legs and tails of walking villagers and raccoons
// (and throws their arms up when they cheer or panic), flashes white when something is hit, and sways palms, grass and
// flowers in the breeze. Everything outside a "restored" zone is drained of colour by the raccoons' gloom; every phase
// you win adds a zone whose edge sweeps outward as a glowing wave of colour (shared with the ground and the sea).
import * as THREE from "three";

export const MAX_ZONES = 14;
export interface WorldUniforms {
  uTime: { value: number }; uNight: { value: number }; uGloom: { value: number }; uGloomTint: { value: THREE.Color };
  uZones: { value: THREE.Vector4[] }; uWave: { value: THREE.Color }; uRim: { value: THREE.Color }; uWind: { value: number };
}
export function worldUniforms(): WorldUniforms {
  return {
    uTime: { value: 0 }, uNight: { value: 0 }, uGloom: { value: 0 }, uGloomTint: { value: new THREE.Color("#7a6a9a") },
    uZones: { value: Array.from({ length: MAX_ZONES }, () => new THREE.Vector4(0, 0, 0, 0)) }, uWave: { value: new THREE.Color("#fff3a8") },
    uRim: { value: new THREE.Color("#ffe8c8") }, uWind: { value: 1 },
  };
}

/** the gloom: desaturate and tint whatever lies outside every restored zone; the zones' edges glow while they grow */
export const GLOOM_GLSL = `
uniform vec4 uZones[${MAX_ZONES}]; uniform float uGloom; uniform vec3 uGloomTint; uniform vec3 uWave;
vec2 wishRestore(vec3 wp) {
  float r = 0.0, edge = 0.0;
  for (int i = 0; i < ${MAX_ZONES}; i++) {
    vec4 z = uZones[i];
    if (z.z <= 0.0) continue;
    float d = length(wp.xz - z.xy);
    r = max(r, 1.0 - smoothstep(z.z - 7.0, z.z, d));
    edge = max(edge, (1.0 - smoothstep(0.0, 3.0, abs(d - z.z))) * z.w);
  }
  return vec2(r, edge);
}
vec3 wishGloom(vec3 c, vec3 wp, out float edge) {
  vec2 re = wishRestore(wp); edge = re.y;
  float g = uGloom * (1.0 - re.x);
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 gray = mix(vec3(l), uGloomTint * (l * 1.5 + 0.04), 0.22) * 0.96;
  return mix(c, gray, g * 0.68);
}`;

export interface MatOpts { anim?: boolean; sway?: boolean; gloom?: boolean; glossy?: boolean }
export function worldMat(u: WorldUniforms, o: MatOpts = {}): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: o.glossy ? 60 : 22, specular: new THREE.Color(o.glossy ? 0x3a3a3a : 0x161616) });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    const defs: Record<string, number> = {};
    if (o.anim) defs.WISH_ANIM = 1;
    if (o.sway) defs.WISH_SWAY = 1;
    if (o.gloom) defs.WISH_GLOOM = 1;
    sh.defines = { ...(sh.defines ?? {}), ...defs };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute float paint; attribute vec3 limb;
uniform float uTime; uniform float uWind;
#ifdef USE_INSTANCING
attribute vec3 iA; attribute vec3 iB; attribute vec3 iC; attribute vec4 iAnim;
#endif
varying float vPaint; varying vec3 vWP; varying float vFlash;`)
      .replace("#include <color_vertex>", `#include <color_vertex>
vPaint = paint; vFlash = 0.0;
#ifdef USE_INSTANCING
  vColor.rgb *= paint < 0.5 ? vec3(1.0) : paint < 1.5 ? iA : paint < 2.5 ? iB : paint < 3.5 ? iC : paint < 6.5 ? vec3(1.0) : iA;
  vFlash = iAnim.w;
#endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#if defined(WISH_ANIM) && defined(USE_INSTANCING)
  float lk = limb.x;
  if (lk > 0.5 && lk < 4.5) {
    float isArm = step(2.5, lk);
    float side = (lk < 1.5 || (lk > 2.5 && lk < 3.5)) ? 1.0 : -1.0;
    float sw = sin(iAnim.x) * iAnim.y * 0.8 * side * (isArm > 0.5 ? -1.0 : 1.0);
    vec3 p = transformed; p.y -= limb.y;
    float c = cos(sw), s = sin(sw);
    p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
    if (isArm > 0.5 && iAnim.z > 0.01) {
      float r = -iAnim.z * (2.4 + 0.4 * sin(iAnim.x * 2.1 + side * 1.7)) * side;
      p.x -= limb.z; float c2 = cos(r), s2 = sin(r);
      p = vec3(p.x * c2 - p.y * s2, p.x * s2 + p.y * c2, p.z); p.x += limb.z;
    }
    p.y += limb.y; transformed = p;
  } else if (lk > 4.5 && lk < 5.5) {
    float wag = sin(iAnim.x * 1.3 + uTime * 6.0) * (0.35 + iAnim.y * 0.3);
    vec3 p = transformed; p.y -= limb.y; p.z -= limb.z;
    float c = cos(wag), s = sin(wag);
    p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
    p.y += limb.y; p.z += limb.z; transformed = p;
  } else if (lk > 5.5) {
    transformed.y += sin(iAnim.x * 2.0) * 0.04 * iAnim.y;
    transformed.x += sin(uTime * 1.7 + iAnim.x) * 0.02;
  }
  transformed.y += abs(sin(iAnim.x)) * 0.09 * iAnim.y;
  transformed.y *= 1.0 + sin(uTime * 3.0 + iAnim.x * 0.3) * 0.015 * (1.0 - min(1.0, iAnim.y));
#endif
#if defined(WISH_SWAY) && defined(USE_INSTANCING)
  {
    float seed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.53;
    float hh = max(0.0, position.y);
    float bend = hh * hh * 0.010 * uWind;
    transformed.x += sin(uTime * 1.3 + seed) * bend + sin(uTime * 3.1 + seed * 2.0) * bend * 0.25;
    transformed.z += cos(uTime * 1.1 + seed * 1.3) * bend * 0.6;
  }
#endif`)
      .replace("#include <project_vertex>", `#include <project_vertex>
#ifdef USE_INSTANCING
  vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float uNight; uniform vec3 uRim;
varying float vPaint; varying vec3 vWP; varying float vFlash;
${GLOOM_GLSL}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  float wEdge = 0.0;
#ifdef WISH_GLOOM
  diffuseColor.rgb = wishGloom(diffuseColor.rgb, vWP, wEdge);
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.92), vFlash * 0.75);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  if (vPaint > 5.5) totalEmissiveRadiance += vColor.rgb * (0.55 + uNight * 1.1);
  totalEmissiveRadiance += uWave * wEdge * 0.9 + vec3(1.0, 0.6, 0.5) * vFlash * 0.4;`)
      .replace("#include <opaque_fragment>", `{
  float rim = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
  outgoingLight += uRim * pow(rim, 3.0) * (0.32 + uNight * 0.25);
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `wish-${o.anim ? "a" : ""}${o.sway ? "s" : ""}${o.gloom ? "g" : ""}${o.glossy ? "y" : ""}`;
  return m;
}

/** the hero, bosses and other single models: the same soft-toy look on baked vertex colours, no gloom */
export function rigMat(u: WorldUniforms, glossy = true): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: glossy ? 70 : 24, specular: new THREE.Color(glossy ? 0x404040 : 0x181818) });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint;").replace("#include <color_vertex>", "#include <color_vertex>\nvPaint = paint;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight; uniform vec3 uRim; uniform float uFlash; varying float vPaint;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.92), uFlash * 0.7);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 5.5) totalEmissiveRadiance += vColor.rgb * (0.6 + uNight * 1.1);\n  totalEmissiveRadiance += vec3(1.0, 0.55, 0.45) * uFlash * 0.35;")
      .replace("#include <opaque_fragment>", `{
  float rim = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
  outgoingLight += uRim * pow(rim, 2.6) * (0.38 + uNight * 0.3);
}
#include <opaque_fragment>`);
    sh.uniforms.uFlash = m.userData.flash;
  };
  m.userData.flash = { value: 0 };
  m.customProgramCacheKey = () => `wish-rig${glossy ? "y" : ""}`;
  return m;
}
