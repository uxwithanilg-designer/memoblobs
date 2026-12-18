// Umbra Legion's materials. The sky is a gradient dome with a sun (or moon, or eclipse) disc and drifting cloud bands.
// The ground is vertex coloured with a fine grain. Water and lava shimmer. Trees and props sway in the wind and their
// glowing parts light themselves. The far mountains and the realm's landmark sink into the haze by distance.
import * as THREE from "three";

export interface SkyU { uTop: { value: THREE.Color }; uMid: { value: THREE.Color }; uLow: { value: THREE.Color }; uSun: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uTime: { value: number }; uDisc: { value: number }; uEclipse: { value: number } }
export const skyU = (): SkyU => ({ uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uDisc: { value: 900 }, uEclipse: { value: 0 } });

export function skyMat(U: SkyU) {
  return new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uLow; uniform vec3 uSun; uniform vec3 uSunDir; uniform float uTime; uniform float uDisc; uniform float uEclipse; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vD); float y = d.y;
        vec3 c = y > 0.16 ? mix(uMid, uTop, smoothstep(0.16, 0.8, y)) : mix(uLow, uMid, smoothstep(-0.04, 0.16, y));
        float s = max(0.0, dot(d, normalize(uSunDir)));
        float disc = smoothstep(1.0 - 3.0 / uDisc, 1.0 - 1.6 / uDisc, s);
        if (uEclipse > 0.5) { float ring = smoothstep(1.0 - 4.4 / uDisc, 1.0 - 3.0 / uDisc, s) * (1.0 - disc); c = mix(c, vec3(0.02, 0.0, 0.04), disc); c += uSun * (ring * 2.4 + pow(s, 30.0) * 0.5); }
        else c += uSun * (disc * 1.5 + pow(s, 24.0) * 0.3 + pow(s, 5.0) * 0.1);
        // soft cloud bands drifting across the low sky
        vec2 q = d.xz / max(0.1, y + 0.22) * 1.4 + vec2(uTime * 0.01, uTime * 0.004);
        float cl = smoothstep(0.52, 0.86, n(q) * 0.62 + n(q * 2.4 + 3.1) * 0.38) * smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.5, 0.85, y));
        vec3 cc = mix(uLow * 1.05 + vec3(0.06), uSun, 0.25 + 0.4 * pow(s, 6.0));
        c = mix(c, cc, cl * 0.6);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** the ground: vertex coloured, with a faint grain so wide fields don't look flat */
export function groundMat() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nfloat gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }")
      .replace("#include <color_fragment>", "#include <color_fragment>\n{ float g = gh(floor(vWP.xz * 2.0)) * 0.07 - 0.035; float g2 = gh(floor(vWP.xz * 0.4)) * 0.06 - 0.03; diffuseColor.rgb *= 1.0 + g + g2; }");
  };
  m.customProgramCacheKey = () => "umbra-ground";
  return m;
}

/** water and lava: a moving shimmer; lava glows */
export function waterMat(color: string, lava: boolean, time: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ color, transparent: !lava, opacity: lava ? 1 : 0.84, emissive: lava ? new THREE.Color(color).multiplyScalar(0.9) : new THREE.Color(0) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; uniform float uT;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
{ float w = sin(vWP.x * 0.32 + uT * 1.2) * sin(vWP.z * 0.27 - uT * 0.9) * 0.5 + 0.5; float w2 = sin((vWP.x + vWP.z) * 0.8 + uT * 1.8) * sin(vWP.x * 1.3 - uT) * 0.5 + 0.5;
  totalEmissiveRadiance += vec3(${lava ? "0.9, 0.35, 0.05" : "0.22, 0.3, 0.34"}) * smoothstep(0.8, 1.0, w2) + diffuseColor.rgb * w * ${lava ? "0.4" : "0.12"}; }`);
  };
  m.customProgramCacheKey = () => (lava ? "umbra-lava" : "umbra-water");
  return m;
}

/** trees and props: flat-shaded, vertex coloured, canopies sway in the wind, glowing parts light themselves */
export function swayMat(time: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint; uniform float uT;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
{ vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]); float k = max(0.0, position.y - 1.2); k = k * k * 0.012;
  transformed.x += sin(uT * 1.3 + ip.x * 0.21 + ip.z * 0.13) * k; transformed.z += cos(uT * 1.1 + ip.z * 0.19) * k * 0.6; }
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vPaint;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5) totalEmissiveRadiance += diffuseColor.rgb * 1.4;");
  };
  m.customProgramCacheKey = () => "umbra-sway";
  return m;
}

/** the far mountains and landmarks: lit by the sun, sunk into the haze colour by `k` (more at their feet), glowing parts light themselves */
export function farMat(haze: THREE.Color, k: number) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = { value: haze }; sh.uniforms.uHK = { value: k };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint; varying float vH;")
      .replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint; vH = position.y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPaint; varying float vH; uniform vec3 uHaze; uniform float uHK;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;")
      .replace("#include <opaque_fragment>", "float hz = clamp(uHK + (1.0 - smoothstep(0.0, 60.0, vH)) * 0.28, 0.0, 0.95); outgoingLight = mix(outgoingLight, uHaze, vPaint > 2.5 ? hz * 0.4 : hz);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => `umbra-far-${k}`;
  return m;
}
