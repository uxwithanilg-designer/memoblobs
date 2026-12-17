// Grinjack's materials. The level material paints every wall, floor and ceiling of a floor in one draw: wallpaper
// stripes, concrete blocks, pool tiles, padded panels, brick, wood panelling, neon trim and the void's glowing seams;
// carpet, parking-lot concrete, tiles, rubber mats, wet brick, hotel carpet, checkerboards and void grids; drop-ceiling
// tiles and concrete beams — all worked out from the world position, with damp stains, grout and baseboards. Its light
// is baked into the vertices from the ceiling lamps (with the walls blocking it) and each lamp's live brightness is read
// from a small texture, so every lamp can flicker on its own. The flashlight is a real spot light. Props, creatures and
// pickups share one instanced material that takes the light at the spot where each one stands.
import * as THREE from "three";

export interface LevelU {
  uLampTex: { value: THREE.DataTexture }; uLampRows: { value: number }; uPower: { value: number }; uTime: { value: number };
  uLampC: { value: THREE.Color }; uAmbient: { value: THREE.Color };
  uWallA: { value: THREE.Color }; uWallB: { value: THREE.Color }; uTrim: { value: THREE.Color }; uFloorA: { value: THREE.Color }; uFloorB: { value: THREE.Color }; uCeil: { value: THREE.Color };
  uWallPat: { value: number }; uFloorPat: { value: number }; uCeilPat: { value: number }; uH: { value: number }; uSeed: { value: number }; uWet: { value: number };
}
export const LAMP_COLS = 256;
export function levelU(): LevelU {
  const tex = new THREE.DataTexture(new Uint8Array(LAMP_COLS * 4 * 4), LAMP_COLS, 4, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const C = (c = "#ffffff") => ({ value: new THREE.Color(c) });
  return {
    uLampTex: { value: tex }, uLampRows: { value: 4 }, uPower: { value: 1 }, uTime: { value: 0 }, uLampC: C(), uAmbient: C("#202020"),
    uWallA: C(), uWallB: C(), uTrim: C(), uFloorA: C(), uFloorB: C(), uCeil: C(),
    uWallPat: { value: 0 }, uFloorPat: { value: 0 }, uCeilPat: { value: 0 }, uH: { value: 3 }, uSeed: { value: 0 }, uWet: { value: 0 },
  };
}

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * 0.5 + vn(p * 2.07 + 7.1) * 0.3 + vn(p * 4.3 + 3.3) * 0.2; }
// 1 on a grid line of the given half-width (in cells), anti-aliased
float gline(vec2 p, float w){ vec2 g = abs(fract(p) - 0.5); vec2 fw = fwidth(p); vec2 l = smoothstep(vec2(0.5 - w) - fw, vec2(0.5 - w), g); return max(l.x, l.y); }
float sline(float x, float w){ float g = abs(fract(x) - 0.5); float fw = fwidth(x); return smoothstep(0.5 - w - fw, 0.5 - w, g); }
`;

const PATTERN = `
vec3 lvlColor(vec3 P, vec3 N, float surf, out vec3 em) {
  em = vec3(0.0);
  float seed = uSeed;
  if (surf < 0.5) {
    // ---------------- floors
    vec2 p = P.xz; int fp = int(uFloorPat + 0.5);
    float st = smoothstep(0.55, 0.8, fbm(p * 0.21 + seed));
    vec3 c = uFloorA;
    if (fp == 0) { // damp carpet: fibres, faint loops, stains
      c *= 0.9 + 0.12 * h21(floor(p * 60.0)) + 0.06 * vn(p * 3.0);
      c = mix(c, uFloorB, 0.35 * smoothstep(0.4, 0.7, vn(p * 0.6 + 9.0)));
      c *= 1.0 - st * 0.28;
    } else if (fp == 1) { // concrete with painted bay lines and oil stains
      c *= 0.82 + 0.25 * fbm(p * 0.8) + 0.05 * h21(floor(p * 40.0));
      float bay = 1.0 - sline(p.x / 2.8, 0.022); bay *= step(fract(p.y / 12.0), 0.42);
      c = mix(c, uFloorB, bay * 0.85);
      c *= 1.0 - st * 0.35;
    } else if (fp == 2) { // small tiles with grout
      vec2 q = p / 0.3; float gr = gline(q, 0.06);
      c *= 0.94 + 0.1 * h21(floor(q));
      c = mix(c, uFloorB * 0.8, gr);
    } else if (fp == 3) { // rubber play mats
      vec2 q = p / 1.0; float k = mod(floor(q.x) + floor(q.y), 2.0);
      c = mix(uFloorA, uFloorB, k) * (0.95 + 0.06 * vn(p * 5.0));
      c *= 1.0 - gline(q, 0.02) * 0.35;
      vec2 f = abs(fract(q) - 0.5); c *= 1.0 - smoothstep(0.38, 0.5, max(f.x, f.y)) * 0.18;
    } else if (fp == 4) { // wet brick
      vec2 q = vec2(p.x / 0.5, p.y / 0.25); q.x += mod(floor(q.y), 2.0) * 0.5;
      c *= 0.82 + 0.25 * h21(floor(q));
      c = mix(c, uFloorB * 0.7, gline(q, 0.07));
      c *= 1.0 - st * 0.3;
    } else if (fp == 5) { // hotel carpet: diamonds with a border
      vec2 q = p / 1.1; vec2 d = abs(fract(vec2(q.x + q.y, q.x - q.y) * 0.7071) - 0.5);
      float dia = smoothstep(0.2, 0.17, max(d.x, d.y)) - smoothstep(0.12, 0.09, max(d.x, d.y));
      c = mix(uFloorA, uFloorB, clamp(dia, 0.0, 1.0)) * (0.9 + 0.1 * h21(floor(p * 50.0)));
      c *= 1.0 - st * 0.2;
    } else if (fp == 6) { // checkerboard
      vec2 q = p / 0.6; float k = mod(floor(q.x) + floor(q.y), 2.0);
      c = mix(uFloorA, uFloorB, k) * (0.94 + 0.08 * vn(p * 2.0));
    } else { // the void's grid
      c = uFloorA * (0.8 + 0.4 * vn(p * 0.5));
      float g = gline(p / 2.0, 0.012);
      em += uFloorB * g * (0.55 + 0.25 * sin(uTime * 1.3 + p.x * 0.2 + p.y * 0.13));
    }
    return c;
  }
  if (surf < 1.5 || surf > 6.5) {
    // ---------------- walls and pillars (u runs along the wall, v is the height)
    float u = abs(N.x) > 0.5 ? P.z : P.x; float v = P.y; int wp = int(uWallPat + 0.5);
    if (surf > 6.5) u = P.x + P.z;
    vec3 c = uWallA;
    float damp = smoothstep(0.52, 0.8, fbm(vec2(u * 0.35, v * 0.55) + seed)) * (1.0 - smoothstep(0.2, 2.6, v));
    if (wp == 0) { // striped wallpaper with pinstripes and a faint repeat
      float s = step(0.5, fract(u * 2.3));
      c = mix(uWallA, uWallB, s * 0.55);
      float pin = 1.0 - smoothstep(0.0, 0.035, abs(fract(u * 2.3) - 0.5) - 0.0);
      c = mix(c, uWallB * 0.82, pin * 0.5);
      vec2 dq = vec2(u * 4.6, v * 3.0); vec2 dd = abs(fract(vec2(dq.x + dq.y, dq.x - dq.y) * 0.5) - 0.5);
      c *= 1.0 - smoothstep(0.08, 0.05, max(dd.x, dd.y)) * 0.06;
      c = mix(c, c * vec3(0.72, 0.64, 0.42), damp * 0.8);
    } else if (wp == 1) { // concrete blocks with a painted band
      vec2 q = vec2(u / 0.8, v / 0.4); q.x += mod(floor(q.y), 2.0) * 0.5;
      c *= 0.86 + 0.16 * h21(floor(q)) + 0.08 * vn(vec2(u, v) * 3.0);
      c *= 1.0 - gline(q, 0.035) * 0.28;
      float band = step(0.95, v) * step(v, 1.25);
      float hz = step(0.5, fract((u + v) * 1.6)) * step(1.25, v) * step(v, 1.45);
      c = mix(c, uTrim, band * 0.9); c = mix(c, uTrim * 0.15, hz * 0.85);
      c *= 1.0 - damp * 0.35;
    } else if (wp == 2) { // glazed tiles with an accent row
      vec2 q = vec2(u, v) / 0.25;
      c *= 0.95 + 0.08 * h21(floor(q));
      float row = step(1.1, v) * step(v, 1.35);
      c = mix(c, uTrim, row * 0.9);
      c = mix(c, uWallB, gline(q, 0.06) * 0.85);
      c *= 1.0 - damp * 0.2;
    } else if (wp == 3) { // padded panels in two colours
      vec2 q = vec2(u / 1.0, (v - 0.15) / 0.95); vec2 id = floor(q); vec2 f = abs(fract(q) - 0.5);
      c = mix(uWallA, uWallB, mod(id.x + id.y, 2.0));
      c *= 1.08 - smoothstep(0.25, 0.5, max(f.x, f.y)) * 0.32;
      c = mix(c, uTrim * 0.8, gline(q, 0.03));
    } else if (wp == 4) { // brick with moss and wet streaks
      vec2 q = vec2(u / 0.5, v / 0.24); q.x += mod(floor(q.y), 2.0) * 0.5;
      c *= 0.78 + 0.3 * h21(floor(q));
      c = mix(c, uTrim * 1.6, gline(q, 0.07) * 0.7);
      float moss = smoothstep(0.9, 0.0, v) * smoothstep(0.35, 0.7, vn(vec2(u * 1.3, v * 2.0)));
      c = mix(c, vec3(0.2, 0.36, 0.14), moss * 0.7);
      float streak = smoothstep(0.7, 0.95, vn(vec2(u * 6.0, v * 0.3 - uTime * 0.05))) * 0.25;
      c *= 1.0 - streak;
    } else if (wp == 5) { // wood planks over a wainscot
      float grain = vn(vec2(u * 40.0, v * 2.0)) * 0.12 + vn(vec2(floor(u / 0.18) * 7.0, v * 0.6)) * 0.1;
      c = uWallA * (0.88 + grain) * (0.92 + 0.12 * h21(vec2(floor(u / 0.18), 1.0)));
      c *= 1.0 - gline(vec2(u / 0.18, 0.5), 0.03) * 0.35;
      float low = step(v, 1.0);
      vec2 pq = vec2(u / 0.9, v / 0.9); vec2 pf = abs(fract(pq) - 0.5);
      vec3 w2 = uWallB * (0.95 + 0.1 * vn(vec2(u * 20.0, v * 3.0))) * (1.0 - smoothstep(0.32, 0.42, max(pf.x, pf.y)) * 0.15);
      c = mix(c, w2, low);
      c = mix(c, uTrim, step(0.98, v) * step(v, 1.08));
    } else if (wp == 6) { // dark arcade walls with neon strips
      c = uWallA * (0.85 + 0.3 * vn(vec2(u, v) * 2.0));
      c = mix(c, uWallB, gline(vec2(u / 1.2, v / 1.2), 0.02) * 0.6);
      float n1 = (1.0 - smoothstep(0.0, 0.045, abs(v - 1.2))) ;
      float n2 = (1.0 - smoothstep(0.0, 0.03, abs(v - (uH - 0.32))));
      em += uTrim * (n1 * 1.6 + n2 * 1.1) * (0.85 + 0.15 * sin(uTime * 2.0 + u * 0.3));
    } else { // the void: black with glowing seams
      c = uWallA * (0.8 + 0.4 * vn(vec2(u, v) * 0.8));
      float g = gline(vec2(u / 2.0, v / 2.0), 0.012);
      em += uTrim * g * (0.5 + 0.35 * sin(uTime * 0.9 + u * 0.15 + v));
    }
    // baseboard and crown
    c = mix(c, uTrim * 0.85, step(v, 0.13) * step(0.5, surf < 1.5 ? 1.0 : 0.0));
    c = mix(c, uTrim * 1.05, step(uH - 0.08, v) * step(v, uH + 0.1));
    return c;
  }
  if (surf < 2.5) {
    // ---------------- ceilings
    vec2 p = P.xz; int cp = int(uCeilPat + 0.5); vec3 c = uCeil;
    if (cp == 0) { // drop-ceiling tiles: metal grid, pinholes, stained tiles
      vec2 q = p / 0.6; vec2 id = floor(q);
      c *= 0.92 + 0.08 * h21(id) - (h21(floor(p * 55.0)) > 0.86 ? 0.07 : 0.0);
      float stain = step(h21(id + seed * 3.1), 0.1) * smoothstep(0.5, 0.1, length(fract(q) - 0.5));
      c = mix(c, c * vec3(0.7, 0.58, 0.36), stain * 0.85);
      c = mix(c, vec3(0.55, 0.55, 0.52) * uCeil, gline(q, 0.035));
    } else if (cp == 1) { // concrete with beams
      c *= 0.8 + 0.25 * fbm(p * 0.6);
      c *= 1.0 - (1.0 - sline(p.x / 2.0, 0.07)) * 0.35;
    } else { // ceiling tiles
      vec2 q = p / 0.4; c *= 0.95 + 0.06 * h21(floor(q)); c = mix(c, c * 0.8, gline(q, 0.04));
    }
    return c;
  }
  if (surf < 3.5) return uTrim; // trim strips
  if (surf < 4.5) return uTrim * 0.55; // door frames
  if (surf < 5.5) { em += uLampC * vLampI * 1.7; return mix(vec3(0.42), vec3(1.0), clamp(vLampI, 0.0, 1.0)); } // lamp panels
  return uWallB; // housings
}
`;

export function levelMat(U: LevelU) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute float aSurf; attribute vec4 aLight; attribute vec2 aLamp;
uniform sampler2D uLampTex; uniform float uLampRows; uniform float uPower;
varying float vSurf; varying vec3 vWP; varying vec3 vWN; varying float vBake; varying float vAo; varying float vLampI;
float lampI(float id) { if (id < 0.0) return 0.0; vec2 uv = vec2((mod(id, ${LAMP_COLS}.0) + 0.5) / ${LAMP_COLS}.0, (floor(id / ${LAMP_COLS}.0) + 0.5) / uLampRows); return texture2D(uLampTex, uv).r * 2.0; }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vSurf = aSurf; vWP = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal;
float i1 = lampI(aLamp.x), i2 = lampI(aLamp.y);
vBake = aLight.x * i1 + aLight.y * i2 + aLight.z * uPower; vAo = aLight.w; vLampI = i1;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform vec3 uLampC; uniform vec3 uAmbient; uniform vec3 uWallA; uniform vec3 uWallB; uniform vec3 uTrim; uniform vec3 uFloorA; uniform vec3 uFloorB; uniform vec3 uCeil;
uniform float uWallPat; uniform float uFloorPat; uniform float uCeilPat; uniform float uH; uniform float uSeed; uniform float uTime; uniform float uWet;
varying float vSurf; varying vec3 vWP; varying vec3 vWN; varying float vBake; varying float vAo; varying float vLampI;
${NOISE}
${PATTERN}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
vec3 gEm; diffuseColor.rgb = lvlColor(vWP, normalize(vWN), vSurf, gEm);`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEm;")
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
reflectedLight.indirectDiffuse += diffuseColor.rgb * (vBake * uLampC + vAo * uAmbient);`);
  };
  m.customProgramCacheKey = () => "grin-level";
  return m;
}

/** shared light for everything that moves or stands in the halls */
export interface LightU { uLampC: { value: THREE.Color }; uAmbient: { value: THREE.Color }; uTime: { value: number } }

/** instanced props, creatures and pickups: magenta is the body colour, cyan the trim, yellow glows; iFx = (hit flash, light here, frozen, glow boost) */
export function instMat(L: LightU) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLampC = L.uLampC; sh.uniforms.uAmbient = L.uAmbient; sh.uniforms.uTime = L.uTime;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
attribute vec3 iBody; attribute vec3 iTrim; attribute vec4 iFx; varying float vGlow; varying float vFlash; varying float vLit; varying float vFrost;`)
      .replace("#include <color_vertex>", `#include <color_vertex>
{ vec3 c = color.rgb; float isB = step(distance(c, vec3(1.0, 0.0, 1.0)), 0.03); float isT = step(distance(c, vec3(0.0, 1.0, 1.0)), 0.03); float isG = step(distance(c, vec3(1.0, 1.0, 0.0)), 0.03);
  vColor = mix(vColor, iBody, isB); vColor = mix(vColor, iTrim, clamp(isT + isG, 0.0, 1.0)); vGlow = isG * (0.85 + iFx.w); vFlash = iFx.x; vLit = iFx.y; vFrost = iFx.z; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uLampC; uniform vec3 uAmbient; varying float vGlow; varying float vFlash; varying float vLit; varying float vFrost;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.85, 1.0), vFrost * 0.6);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow + vec3(vFlash);")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * (vLit * uLampC + uAmbient * 1.2);");
  };
  m.customProgramCacheKey = () => "grin-inst";
  return m;
}

/** one character (Grinjack, the explorer, the guns in your hands): its own colours, light level and hit flash */
export interface CharU { uBody: { value: THREE.Color }; uTrim: { value: THREE.Color }; uGlowC: { value: THREE.Color }; uLit: { value: number }; uFlash: { value: number }; uGlow: { value: number } }
export function charU(body = "#ffffff", trim = "#ffffff", glow = "#ffe14a"): CharU {
  return { uBody: { value: new THREE.Color(body) }, uTrim: { value: new THREE.Color(trim) }, uGlowC: { value: new THREE.Color(glow) }, uLit: { value: 1 }, uFlash: { value: 0 }, uGlow: { value: 1 } };
}
export function charMat(L: LightU, C: CharU) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, C); sh.uniforms.uLampC = L.uLampC; sh.uniforms.uAmbient = L.uAmbient;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uBody; uniform vec3 uTrim; uniform vec3 uGlowC; varying float vGlow;")
      .replace("#include <color_vertex>", `#include <color_vertex>
{ vec3 c = color.rgb; float isB = step(distance(c, vec3(1.0, 0.0, 1.0)), 0.03); float isT = step(distance(c, vec3(0.0, 1.0, 1.0)), 0.03); float isG = step(distance(c, vec3(1.0, 1.0, 0.0)), 0.03);
  vColor = mix(vColor, uBody, isB); vColor = mix(vColor, uTrim, isT); vColor = mix(vColor, uGlowC, isG); vGlow = isG; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uLampC; uniform vec3 uAmbient; uniform float uLit; uniform float uFlash; uniform float uGlow; varying float vGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow * uGlow + vec3(uFlash);")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * (uLit * uLampC + uAmbient * 1.3);");
  };
  m.customProgramCacheKey = () => "grin-char";
  return m;
}

/** shallow water over the floor: ripples, caustic glints and a soft surface glow */
export function waterMat(L: LightU, color: THREE.Color) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: L.uTime, uC: { value: color }, uLampC: L.uLampC },
    vertexShader: `varying vec3 vWP;
#include <fog_pars_vertex>
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uTime; uniform vec3 uC; uniform vec3 uLampC; varying vec3 vWP;
${NOISE}
#include <fog_pars_fragment>
void main(){
  vec2 p = vWP.xz;
  float r = vn(p * 1.3 + vec2(uTime * 0.3, uTime * 0.21)) + vn(p * 2.7 - vec2(uTime * 0.25, -uTime * 0.17)) * 0.6;
  float caust = pow(1.0 - abs(sin(r * 6.2832)), 6.0);
  vec3 c = uC * (0.55 + 0.3 * r) + uLampC * caust * 0.35;
  gl_FragColor = vec4(c, 0.5 + caust * 0.25);
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true,
  });
}

/** soft halos around the ceiling lamps, each as bright as its lamp is right now */
export function haloMat(U: LevelU, tex: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: tex }, uLampC: U.uLampC, uLampTex: U.uLampTex, uLampRows: U.uLampRows },
    vertexShader: `attribute vec3 iPos; attribute float iLamp; attribute float iSize; uniform sampler2D uLampTex; uniform float uLampRows; varying vec2 vUv; varying float vI;
#include <fog_pars_vertex>
void main(){ vUv = uv; vec2 luv = vec2((mod(iLamp, ${LAMP_COLS}.0) + 0.5) / ${LAMP_COLS}.0, (floor(iLamp / ${LAMP_COLS}.0) + 0.5) / uLampRows); vI = texture2D(uLampTex, luv).r * 2.0;
  vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0); mvPosition.xy += position.xy * iSize; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uLampC; varying vec2 vUv; varying float vI;
#include <fog_pars_fragment>
void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(uLampC * vI, t.a * 0.55 * clamp(vI, 0.0, 1.2));
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true,
  });
}
