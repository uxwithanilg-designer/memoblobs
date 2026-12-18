// Afterglow Drive's materials. All of them are three.js standard (lit, shadowed, fogged) materials with a little shader
// added: car paint reads the body / trim colour of each instance and flashes its siren lamps red and blue, glows its
// lights at night and flashes white when hit (or goes black when wrecked); buildings draw their windows from where
// they are in the world (glass curtain walls that reflect the sky, punched windows, ribbon windows, shop fronts on the
// ground floor, lit rooms and neon trims at night); the city floor draws its roads (asphalt, lane lines, double yellow,
// crosswalks, stop lines, wet shine in the rain) from the street grid; the sea moves; the sky has a gradient, a sun or
// moon, drifting clouds, stars and lightning.
import * as THREE from "three";

export interface Shared {
  uTime: { value: number }; uNight: { value: number }; uSkyTop: { value: THREE.Color }; uSkyMid: { value: THREE.Color }; uSkyHor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 }; uSunCol: { value: THREE.Color }; uGlass: { value: THREE.Color }; uWin: { value: THREE.Color }; uRoof: { value: THREE.Color };
  uNeonA: { value: THREE.Color }; uNeonB: { value: THREE.Color }; uNeon: { value: number }; uWet: { value: number }; uFlash: { value: number }; uStars: { value: number }; uCloud: { value: number };
  uSnow: { value: number };
}
export function shared(): Shared {
  return {
    uTime: { value: 0 }, uNight: { value: 0 }, uSkyTop: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunCol: { value: new THREE.Color() }, uGlass: { value: new THREE.Color() }, uWin: { value: new THREE.Color() }, uRoof: { value: new THREE.Color() },
    uNeonA: { value: new THREE.Color("#ff3ab0") }, uNeonB: { value: new THREE.Color("#2af0ff") }, uNeon: { value: 0 }, uWet: { value: 0 }, uFlash: { value: 0 }, uStars: { value: 0 }, uCloud: { value: 0.5 },
    uSnow: { value: 0 },
  };
}
const HASH = `
#define BX(lo, hi, x, w) (smoothstep((lo) - (w), (lo) + (w), (x)) * (1.0 - smoothstep((hi) - (w), (hi) + (w), (x))))
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

/** car paint: instanced (traffic, gang, bosses) or one car with its colours as uniforms (yours) */
export function vehicleMat(S: Shared, instanced: boolean, body = "#ffffff", trim = "#000000") {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.32, envMapIntensity: 1.1 });
  const own = { uBody: { value: new THREE.Color(body) }, uTrim: { value: new THREE.Color(trim) }, uFx: { value: new THREE.Vector4(0, 1, 0, 0) } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.uTime; sh.uniforms.uNight = S.uNight;
    if (!instanced) Object.assign(sh.uniforms, own);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute float tint; varying float vTint; varying vec4 vFx; varying vec3 vEm; uniform float uTime; uniform float uNight;
      ${instanced ? "attribute vec3 aBody; attribute vec3 aTrim; attribute vec4 aFx;" : "uniform vec3 uBody; uniform vec3 uTrim; uniform vec4 uFx;"}`)
      .replace("#include <color_vertex>", `#include <color_vertex>
      ${instanced ? "vec3 bodyC = aBody; vec3 trimC = aTrim; vec4 fx = aFx;" : "vec3 bodyC = uBody; vec3 trimC = uTrim; vec4 fx = uFx;"}
      vTint = tint; vFx = fx; vEm = vec3(0.0);
      if (tint > 0.5 && tint < 1.5) vColor.rgb = bodyC;
      else if (tint > 1.5 && tint < 2.5) vColor.rgb = trimC;
      else if (tint > 2.5 && tint < 3.5) vEm = vColor.rgb * (0.5 + uNight * 2.2);
      else if (tint > 3.5 && tint < 5.5) { float ph = tint < 4.5 ? 0.0 : 3.14159; float on = fx.y * step(0.0, sin(uTime * 13.0 + ph + fx.z)) * (0.55 + 0.45 * step(0.0, sin(uTime * 3.1 + ph))); vEm = vColor.rgb * (on * 4.0 + 0.12); }
      else if (tint > 5.5 && tint < 6.5) vEm = vColor.rgb * (0.45 + uNight * 1.4 + fx.z * 0.0);
      else if (tint > 8.5 && tint < 9.5) vEm = vColor.rgb * (1.2 + uNight * 1.2);
      else if (tint > 10.5) { vColor.rgb = trimC; vEm = trimC * (0.9 + uNight * 1.8); }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying float vTint; varying vec4 vFx; varying vec3 vEm;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.04), vFx.w);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      if (vTint > 6.5 && vTint < 7.5) roughnessFactor = 0.06; else if (vTint > 7.5 && vTint < 8.5) roughnessFactor = 0.18; else if (vTint > 9.5 && vTint < 10.5) roughnessFactor = 0.92; else if (vTint < 0.5) roughnessFactor = 0.55;
      roughnessFactor = mix(roughnessFactor, 0.95, vFx.w);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
      if (vTint > 6.5 && vTint < 7.5) metalnessFactor = 0.5; else if (vTint > 7.5 && vTint < 8.5) metalnessFactor = 1.0; else if ((vTint > 9.5 && vTint < 10.5) || vTint < 0.5) metalnessFactor = 0.05;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vEm * (1.0 - vFx.w) + vec3(1.0, 0.95, 0.9) * vFx.x;`);
  };
  m.customProgramCacheKey = () => (instanced ? "ag-veh-i" : "ag-veh-1");
  return { mat: m, own };
}

/** buildings: one instanced box per tower tier; windows drawn from the world position */
export function buildingMat(S: Shared) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05, envMapIntensity: 0.6 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: S.uNight, uGlass: S.uGlass, uWin: S.uWin, uRoof: S.uRoof, uSkyTop: S.uSkyTop, uSkyHor: S.uSkyHor, uNeonA: S.uNeonA, uNeonB: S.uNeonB, uNeon: S.uNeon, uSunDir: S.uSunDir, uSunCol: S.uSunCol, uSnow: S.uSnow, uTime: S.uTime });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute vec3 aWall; attribute vec4 aStyle; varying vec3 vWP; varying vec3 vWN; varying vec3 vWall; varying vec4 vStyle;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      vec4 wpx = modelMatrix * instanceMatrix * vec4(position, 1.0); vWP = wpx.xyz; vWN = normalize((modelMatrix * instanceMatrix * vec4(normal, 0.0)).xyz); vWall = aWall; vStyle = aStyle;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWP; varying vec3 vWN; varying vec3 vWall; varying vec4 vStyle;
      uniform float uNight; uniform vec3 uGlass; uniform vec3 uWin; uniform vec3 uRoof; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uNeonA; uniform vec3 uNeonB; uniform float uNeon; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSnow; uniform float uTime;
      float bEm = 0.0; vec3 bEmC = vec3(0.0); float bGlass = 0.0;
      ${HASH}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec3 N = normalize(vWN); float st = floor(vStyle.x + 0.5), seed = floor(vStyle.y + 0.5), cw = vStyle.z, fh = vStyle.w;
        vec3 base = vWall;
        if (abs(N.y) < 0.5) {
          float u = abs(N.x) > 0.5 ? vWP.z : vWP.x;
          vec2 c = vec2(u / cw, (vWP.y - 0.4) / fh); vec2 id = floor(c); vec2 f = fract(c);
          // soft window edges that fade to the average far away (no shimmer, no speckle)
          vec2 fw = max(fwidth(c), vec2(1e-4)); float far = clamp(max(fw.x, fw.y) * 3.0 - 0.45, 0.0, 1.0);
          vec2 sid = mod(id, 257.0) + vec2(seed * 1.37, seed * 0.71);
          float h = h21(sid);
          float win = 0.0, avg = 0.5;
          if (st < 0.5) { win = BX(0.05, 0.95, f.x, fw.x) * BX(0.12, 0.93, f.y, fw.y); avg = 0.73; base *= 0.92; }
          else if (st < 1.5) { win = BX(0.26, 0.74, f.x, fw.x) * BX(0.28, 0.8, f.y, fw.y); avg = 0.25; float bnd = fract(vWP.y * 0.5); base *= 0.94 + 0.06 * mix(BX(0.5, 1.0, bnd, fwidth(vWP.y) * 0.5), 0.5, far); }
          else if (st < 2.5) { win = BX(0.32, 0.86, f.y, fw.y) * BX(0.02, 1.02, f.x, fw.x); avg = 0.53; }
          else if (st < 3.5) { win = BX(0.36, 0.64, f.x, fw.x) * BX(0.34, 0.74, f.y, fw.y) * step(0.42, h); avg = 0.07; }
          else { win = BX(0.62, 0.86, f.y, fw.y) * BX(0.14, 0.86, f.x, fw.x) * step(0.35, h); avg = 0.11; base *= 0.95; }
          win = mix(win, avg, far);
          // the ground floor: shop fronts
          float shop = step(vWP.y, 4.3) * step(1.0, vWP.y) * step(st, 3.5);
          if (shop > 0.5) { float su = u / 5.0; win = mix(BX(0.08, 0.92, fract(su), fwidth(su)), 0.84, far); h = h21(vec2(mod(floor(su), 257.0), seed * 0.37)); }
          vec3 V = normalize(cameraPosition - vWP); vec3 Rf = reflect(-V, N);
          vec3 sky = mix(uSkyHor, uSkyTop, clamp(Rf.y * 1.6, 0.0, 1.0));
          float fres = pow(1.0 - max(dot(V, N), 0.0), 2.0);
          vec3 glass = mix(uGlass * (0.7 + 0.45 * h), sky, 0.28 + 0.45 * fres);
          glass += uSunCol * pow(max(dot(Rf, uSunDir), 0.0), 60.0) * 1.5 * (1.0 - uNight);
          // window frames read darker than the wall: depth
          base *= 1.0 - 0.18 * (1.0 - win) * (1.0 - far) * BX(-0.06, 1.06, f.x, fw.x) * step(0.5, 1.0 - shop);
          float lit = step(1.0 - (0.28 + uNight * 0.4), fract(h * 7.13));
          base = mix(base, glass, win);
          bGlass = win;
          vec3 wc = uWin * (0.5 + 0.7 * fract(h * 3.7));
          if (shop > 0.5) { wc = mix(uWin, vec3(1.0, 0.92, 0.8), 0.55) * 1.05; lit = step(0.3, h); }
          bEmC += win * mix(lit, 0.42, far) * uNight * wc * 0.95;
          // neon trims along some floors at night
          if (uNeon > 0.01) { float line = BX(0.95, 1.0, f.y, fw.y) * (1.0 - far * 0.7) * step(1.0 - uNeon * 0.55, h21(vec2(mod(id.y, 257.0), seed))); bEmC += line * mix(uNeonA, uNeonB, step(0.5, fract(seed * 0.31 + id.y * 0.37))) * (0.6 + uNight * 2.0); }
          base *= 0.62 + 0.38 * clamp(vWP.y / 7.0, 0.0, 1.0);
        } else if (N.y > 0.5) {
          base = uRoof * (0.9 + 0.1 * h21(floor(vWP.xz * 0.5)));
          base = mix(base, vec3(0.95, 0.97, 1.0), uSnow * 0.85);
        }
        diffuseColor.rgb = base;
      }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.12, bGlass);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += bEmC;`);
  };
  m.customProgramCacheKey = () => "ag-bld";
  return m;
}

export interface GroundU { uOrigin: { value: THREE.Vector2 }; uSpace: { value: number }; uN: { value: number }; uRoadW: { value: number }; uRoad: { value: THREE.Color }; uOut: { value: THREE.Color }; uLine: { value: THREE.Color }; uRing: { value: number }; uSeaS: { value: number } }
/** the city floor: roads drawn from the street grid; outside the grid it's the land around the city */
export function groundMat(S: Shared) {
  const u: GroundU = { uOrigin: { value: new THREE.Vector2(-320, -320) }, uSpace: { value: 64 }, uN: { value: 10 }, uRoadW: { value: 8 }, uRoad: { value: new THREE.Color("#3a3f48") }, uOut: { value: new THREE.Color("#5aa860") }, uLine: { value: new THREE.Color("#f4f4f0") }, uRing: { value: 3 }, uSeaS: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0, envMapIntensity: 0.9 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uWet: S.uWet, uNight: S.uNight, uSnow: S.uSnow });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWP; uniform vec2 uOrigin; uniform float uSpace; uniform float uRing; uniform float uSeaS; uniform float uN; uniform float uRoadW; uniform vec3 uRoad; uniform vec3 uOut; uniform vec3 uLine; uniform float uWet; uniform float uNight; uniform float uSnow;
      float gWet = 0.0;
      ${HASH}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        vec2 p = vWP.xz - uOrigin; float S = uSpace, W = uRoadW, ext = S * uN;
        vec3 c = uOut * (0.88 + 0.12 * vnoise(vWP.xz * 0.08)) * (0.92 + 0.08 * vnoise(vWP.xz * 0.9));
        bool inside = p.x > -W && p.y > -W && p.x < ext + W && p.y < ext + W;
        if (inside) {
          float ox = mod(p.x + S * 0.5, S) - S * 0.5, oz = mod(p.y + S * 0.5, S) - S * 0.5;
          float ax = abs(ox), az = abs(oz);
          bool rx = ax < W, rz = az < W;
          if (rx || rz) {
            vec3 a = uRoad * (0.86 + 0.14 * vnoise(vWP.xz * 0.35)) * (0.94 + 0.06 * vnoise(vWP.xz * 3.1));
            float pch = step(0.72, vnoise(vWP.xz * 0.05 + 7.0)); a *= 1.0 - pch * 0.12;
            float line = 0.0; vec3 lc = uLine; float yel = 0.0;
            if (rx && !rz) {
              float t = mod(vWP.z, 9.0);
              if (ax > 0.1 && ax < 0.28) { line = 1.0; yel = 1.0; }
              if (abs(ax - 3.9) < 0.12 && t < 4.5) line = 1.0;
              if (abs(ax - 7.45) < 0.12) line = 1.0;
              if (az > W + 0.4 && az < W + 3.6 && ax < W - 0.6 && mod(ox, 1.3) < 0.7) line = 1.0;
              if (az > W + 4.0 && az < W + 4.45 && ax < W - 0.6 && ox * oz > 0.0) line = 1.0;
            } else if (rz && !rx) {
              float t = mod(vWP.x, 9.0);
              if (az > 0.1 && az < 0.28) { line = 1.0; yel = 1.0; }
              if (abs(az - 3.9) < 0.12 && t < 4.5) line = 1.0;
              if (abs(az - 7.45) < 0.12) line = 1.0;
              if (ax > W + 0.4 && ax < W + 3.6 && az < W - 0.6 && mod(oz, 1.3) < 0.7) line = 1.0;
              if (ax > W + 4.0 && ax < W + 4.45 && az < W - 0.6 && ox * oz < 0.0) line = 1.0;
            } else {
              // the box junction: a faint cross-hatch
              a *= 0.96;
            }
            lc = mix(lc, vec3(1.0, 0.78, 0.18), yel);
            line *= 0.82 + 0.18 * vnoise(vWP.xz * 2.0);
            c = mix(a, lc, line * 0.92);
            gWet = uWet * (0.6 + 0.4 * vnoise(vWP.xz * 0.12));
            c = mix(c, c * vec3(0.9, 0.94, 1.0), uSnow * 0.3);
          }
        }
        else {
          // the outskirts: the street grid runs on past the wall between low blocks, fading into the land
          float od = max(max(-W - p.x, p.x - ext - W), max(-W - p.y, p.y - ext - W)), fade = 1.0 - smoothstep(S * (uRing - 0.5), S * uRing + W, od);
          if (fade > 0.0 && !(uSeaS > 0.5 && p.y > ext + W)) {
            float ox = mod(p.x + S * 0.5, S) - S * 0.5, oz = mod(p.y + S * 0.5, S) - S * 0.5;
            float road = max(BX(-W * 0.8, W * 0.8, ox, 0.3), BX(-W * 0.8, W * 0.8, oz, 0.3));
            vec3 a = uRoad * (0.9 + 0.1 * vnoise(vWP.xz * 0.35));
            c = mix(c, mix(c * 0.84, a, road), fade);
          }
        }
        c *= 1.0 - gWet * 0.45;
        diffuseColor.rgb = c;
      }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.12, gWet);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, 0.35, gWet);`);
  };
  m.customProgramCacheKey = () => "ag-ground";
  return { mat: m, u };
}

/** the sky dome: gradient, sun or moon with a glow, drifting clouds, stars, lightning */
export function skyMat(S: Shared) {
  return new THREE.ShaderMaterial({
    uniforms: { uTop: S.uSkyTop, uMid: S.uSkyMid, uHor: S.uSkyHor, uSunDir: S.uSunDir, uSunCol: S.uSunCol, uNight: S.uNight, uTime: S.uTime, uStars: S.uStars, uFlash: S.uFlash, uCloud: S.uCloud },
    vertexShader: "varying vec3 vD; void main() { vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 vD; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uNight; uniform float uTime; uniform float uStars; uniform float uFlash; uniform float uCloud;
      ${HASH}
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vD); float y = d.y;
        vec3 c = y > 0.0 ? mix(uHor, uMid, smoothstep(0.0, 0.18, y)) : uHor * 0.85;
        c = mix(c, uTop, smoothstep(0.18, 0.75, y));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        c += uSunCol * (pow(sd, 8.0) * 0.35 + pow(sd, 90.0) * 0.6) * (1.0 - uNight * 0.6);
        c += uSunCol * smoothstep(0.9993, 0.9997, sd) * (uNight > 0.8 ? 0.9 : 2.5);
        if (y > 0.0) {
          vec2 cp = d.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
          float cl = smoothstep(0.52 - uCloud * 0.2, 0.85, fbm(cp));
          vec3 cc = mix(vec3(1.0), uHor * 1.1, 0.35) * (1.0 - uNight * 0.75) + uSunCol * pow(sd, 4.0) * 0.4;
          c = mix(c, cc, cl * smoothstep(0.0, 0.12, y) * 0.85);
          float st = step(0.9965, h21(floor(d.xz / (y + 0.4) * 260.0))) * smoothstep(0.1, 0.4, y) * uStars * (1.0 - cl);
          c += vec3(st) * (0.6 + 0.4 * sin(uTime * 3.0 + h21(floor(d.xz * 300.0)) * 30.0));
        }
        c += vec3(0.75, 0.8, 1.0) * uFlash;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

/** the sea, a river or a lake: small moving waves that catch the sky and the sun */
export function waterMat(S: Shared, color: string) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.15, envMapIntensity: 1.2, transparent: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = S.uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP2;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWP2 = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWP2; uniform float uTime;\n${HASH}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { vec2 p = vWP2.xz; float e = 0.6;
        float h0 = vnoise(p * 0.18 + uTime * 0.25) + 0.5 * vnoise(p * 0.5 - uTime * 0.4);
        float hx = vnoise((p + vec2(e, 0.0)) * 0.18 + uTime * 0.25) + 0.5 * vnoise((p + vec2(e, 0.0)) * 0.5 - uTime * 0.4);
        float hz = vnoise((p + vec2(0.0, e)) * 0.18 + uTime * 0.25) + 0.5 * vnoise((p + vec2(0.0, e)) * 0.5 - uTime * 0.4);
        vec3 wn = normalize(vec3(-(hx - h0) * 1.4, 1.0, -(hz - h0) * 1.4));
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => "ag-water";
  return m;
}

/** people (you and the crowds): limbs swing from the hip and shoulder in the vertex shader, so a whole street of
 *  walkers is one instanced draw. fx: x = stride phase, y = stride amount (0 still → 1 sprint), z = pose (0 walk,
 *  1 panic with arms up, 2 aim a gun, 3 in the air, 4 sitting, 5 knocked down), w = hit flash. Crowd skin, hair and
 *  cap colours come from a hash of the instance; yours come from uniforms. */
export function personMat(S: Shared, instanced: boolean) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04, envMapIntensity: 0.7 });
  const own = { uBody: { value: new THREE.Color("#e8303a") }, uTrim: { value: new THREE.Color("#2a4a8a") }, uFx: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkin: { value: new THREE.Color("#e8b48c") }, uHair: { value: new THREE.Color("#2a1a12") }, uCap: { value: new THREE.Color("#16181e") }, uAcc: { value: new THREE.Color("#ffd23a") } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = S.uNight;
    if (!instanced) Object.assign(sh.uniforms, own);
    const pose = `
      float lk = limb.x, py = limb.y, ph = fx.x, sa = fx.y, ps = floor(fx.z + 0.5);
      float sw = sin(ph), cw = cos(ph);
      float aL = -sw * 0.85 * sa, aR = sw * 0.85 * sa, lL = sw * 0.95 * sa, lR = -sw * 0.95 * sa;
      if (ps > 0.5 && ps < 1.5) { aL = -2.7 + sin(ph * 2.0) * 0.35; aR = -2.7 - sin(ph * 2.0) * 0.35; }
      else if (ps > 1.5 && ps < 2.5) { aR = -1.5; aL = -1.15; }
      else if (ps > 2.5 && ps < 3.5) { lL = -0.9; lR = 0.35; aL = -2.2; aR = -2.4; }
      else if (ps > 3.5 && ps < 4.5) { lL = -1.45; lR = -1.45; aL = -1.0; aR = -1.0; }
      else if (ps > 4.5) { aL = -2.9; aR = -2.6; lL = 0.25; lR = -0.2; }
      float ang = lk < 0.5 ? 0.0 : lk < 1.5 ? lL : lk < 2.5 ? lR : lk < 3.5 ? aL : aR;
      float ca = cos(ang), sn = sin(ang);`;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
      attribute float tint; attribute vec3 limb; varying float vTint; varying vec3 vEm; varying float vFlash; uniform float uNight;
      ${instanced ? "attribute vec3 aBody; attribute vec3 aTrim; attribute vec4 aFx;" : "uniform vec3 uBody; uniform vec3 uTrim; uniform vec4 uFx; uniform vec3 uSkin; uniform vec3 uHair; uniform vec3 uCap; uniform vec3 uAcc;"}
      float ph21(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
      { vec4 fx = ${instanced ? "aFx" : "uFx"}; ${pose}
        objectNormal = vec3(objectNormal.x, objectNormal.y * ca - objectNormal.z * sn, objectNormal.y * sn + objectNormal.z * ca); }`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec4 fx = ${instanced ? "aFx" : "uFx"}; ${pose}
        float ry = transformed.y - py;
        if (lk > 0.5) transformed = vec3(transformed.x, py + ry * ca - transformed.z * sn, ry * sn + transformed.z * ca);
        transformed.y += abs(cw) * 0.07 * sa * step(ps, 0.5) + abs(cw) * 0.05 * sa * step(0.5, ps) * step(ps, 2.5); }`)
      .replace("#include <color_vertex>", `#include <color_vertex>
      {
        ${instanced
          ? `float hid = float(gl_InstanceID);
        vec3 skinC = mix(vec3(0.98, 0.78, 0.62), vec3(0.42, 0.26, 0.16), ph21(hid * 1.7));
        vec3 hairC = mix(vec3(0.08, 0.05, 0.03), vec3(0.62, 0.42, 0.2), step(0.72, ph21(hid * 3.1))) ;
        vec3 capC = aTrim * 0.8 + vec3(0.1); vec3 accC = aBody * 0.6 + 0.3; vec3 bodyC = aBody; vec3 trimC = aTrim; vec4 fx = aFx;`
          : `vec3 skinC = uSkin; vec3 hairC = uHair; vec3 capC = uCap; vec3 accC = uAcc; vec3 bodyC = uBody; vec3 trimC = uTrim; vec4 fx = uFx;`}
        vTint = tint; vEm = vec3(0.0); vFlash = fx.w;
        if (tint > 0.5 && tint < 1.5) vColor.rgb = bodyC;
        else if (tint > 1.5 && tint < 2.5) vColor.rgb = trimC;
        else if (tint > 11.5 && tint < 12.5) vColor.rgb = capC;
        else if (tint > 12.5 && tint < 13.5) { vColor.rgb = accC; vEm = accC * uNight * 0.6; }
        else if (tint > 13.5 && tint < 14.5) vColor.rgb = skinC;
        else if (tint > 14.5) vColor.rgb = hairC;
      }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying float vTint; varying vec3 vEm; varying float vFlash;`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      if (vTint > 13.5 && vTint < 14.5) roughnessFactor = 0.5; else if (vTint > 7.5 && vTint < 8.5) roughnessFactor = 0.2;`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
      if (vTint > 7.5 && vTint < 8.5) metalnessFactor = 0.9;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vEm + vec3(1.0, 0.9, 0.85) * vFlash;`);
  };
  m.customProgramCacheKey = () => (instanced ? "ag-man-i" : "ag-man-1");
  return { mat: m, own };
}
