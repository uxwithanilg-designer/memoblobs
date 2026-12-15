// The world around the island: a rolling stylised sea (turquoise shallows over the sand, deep blue further out, foam
// lines that run up the beach, sun glints, sky reflections at grazing angles, caustic shimmer, the gloom), a gradient
// sky dome with the sun or moon and twinkling stars, hazy islands on the horizon, and soft clouds drifting overhead.
import * as THREE from "three";
import { GLOOM_GLSL, type WorldUniforms } from "./mat";
import { HALF } from "./terrain";
import type { Island, Light } from "./islands";
import { MODELS } from "./models";
const UP = new THREE.Vector3(0, 1, 0);
import { mulberry } from "./terrain";

const WATER_V = `
uniform float uTime; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vec3 p = position;
  p.y += sin(p.x * 0.08 + uTime * 0.9) * 0.12 + sin(p.z * 0.11 - uTime * 1.1) * 0.1 + sin((p.x + p.z) * 0.21 + uTime * 1.7) * 0.05;
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_F = `
uniform float uTime; uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uFoam; uniform vec3 uSky; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uNight; uniform float uBright;
uniform sampler2D uHTex; uniform float uHalf;
varying vec3 vW;
${GLOOM_GLSL}
#include <fog_pars_fragment>
void main() {
  vec2 uv = (vW.xz + uHalf) / (2.0 * uHalf);
  float th = -9.0;
  if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) th = texture2D(uHTex, uv).r * 14.0 - 10.0;
  float depth = max(0.0, -th);
  vec3 col = mix(uShallow, uDeep, smoothstep(0.15, 7.5, depth));
  float caus = sin(vW.x * 0.9 + uTime * 1.3) * sin(vW.z * 0.8 - uTime * 1.1) + sin(vW.x * 0.37 - vW.z * 0.41 + uTime * 0.7) * 0.5;
  col += uShallow * 0.14 * caus * (1.0 - smoothstep(0.0, 3.5, depth));
  float foam = smoothstep(0.5, 0.0, depth) + step(0.8, sin(depth * 6.5 - uTime * 2.1)) * smoothstep(2.0, 0.3, depth) * 0.75;
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW))); if (N.y < 0.0) N = -N;
  N = normalize(N + vec3(sin(vW.x * 1.7 + uTime * 2.0), 0.0, cos(vW.z * 1.9 - uTime * 1.7)) * 0.06);
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col = mix(col, uSky, fres * 0.6);
  vec3 H = normalize(V + uSun);
  col += uSunCol * (pow(max(dot(N, H), 0.0), 140.0) * 1.4 + pow(max(dot(N, H), 0.0), 18.0) * 0.08);
  col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * 0.85);
  float edge = 0.0; col = wishGloom(col, vW, edge); col += uWave * edge * 0.4;
  col *= uBright;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const SKY_V = `varying vec3 vD; void main() { vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_F = `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uStars; uniform float uTime; uniform float uMoon;
varying vec3 vD;
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(vD);
  float y = d.y;
  vec3 col = y > 0.18 ? mix(uMid, uTop, smoothstep(0.18, 0.75, y)) : mix(uHor, uMid, smoothstep(-0.02, 0.18, y));
  float s = max(dot(d, uSun), 0.0);
  col += uSunCol * (pow(s, 8.0) * 0.25 + pow(s, 64.0) * 0.4);
  float disc = smoothstep(0.9993 - uMoon * 0.0004, 0.9997 - uMoon * 0.0004, s);
  col = mix(col, uMoon > 0.5 ? vec3(0.95, 0.96, 1.0) : vec3(1.0, 0.98, 0.9), disc);
  if (uStars > 0.01 && y > 0.05) {
    vec3 c = floor(d * 260.0); float st = h3(c);
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 40.0);
    col += vec3(1.0) * step(0.9965, st) * uStars * tw * smoothstep(0.05, 0.3, y);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sea {
  water: THREE.Mesh; sky: THREE.Mesh; private wu: Record<string, THREE.IUniform>; private su: Record<string, THREE.IUniform>;
  private far: THREE.InstancedMesh; private clouds: THREE.InstancedMesh; private cloudPos: { x: number; y: number; z: number; s: number; sp: number; ry: number }[] = [];
  private farMat: THREE.MeshLambertMaterial; private cloudMat: THREE.MeshLambertMaterial;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(private scene: THREE.Scene, u: WorldUniforms, lite: boolean) {
    this.wu = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uNight: { value: 0 }, uBright: { value: 1 },
      uHTex: { value: null }, uHalf: { value: HALF },
    }]);
    Object.assign(this.wu, { uTime: u.uTime, uZones: u.uZones, uGloom: u.uGloom, uGloomTint: u.uGloomTint, uWave: u.uWave });
    const wg = new THREE.PlaneGeometry(1400, 1400, lite ? 90 : 140, lite ? 90 : 140); wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: this.wu, vertexShader: WATER_V, fragmentShader: WATER_F, fog: true }));
    this.water.frustumCulled = false; this.water.renderOrder = -1; scene.add(this.water);
    this.su = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uStars: { value: 0 }, uTime: u.uTime, uMoon: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 16), new THREE.ShaderMaterial({ uniforms: this.su, vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, depthTest: false }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);
    // islands on the horizon
    const fg = new THREE.LatheGeometry([[0, -2], [60, -2], [58, 3], [44, 10], [26, 22], [8, 30], [0.1, 31]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
    const cc = new Float32Array(fg.attributes.position.count * 3); for (let i = 0; i < fg.attributes.position.count; i++) { const y = fg.attributes.position.getY(i); const k = y < 4 ? 1.0 : 0.62 + Math.min(1, y / 30) * 0.2; cc[i * 3] = k; cc[i * 3 + 1] = k; cc[i * 3 + 2] = k; }
    fg.setAttribute("color", new THREE.BufferAttribute(cc, 3));
    this.farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.far = new THREE.InstancedMesh(fg, this.farMat, 9); this.far.frustumCulled = false; scene.add(this.far);
    this.cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(0x707070) });
    this.clouds = new THREE.InstancedMesh(MODELS.cloud.build(), this.cloudMat, lite ? 10 : 16); this.clouds.frustumCulled = false; scene.add(this.clouds);
  }
  // targets the sky and water colours ease toward (a new time of day blends in over a couple of seconds)
  private tg = { top: new THREE.Color(), mid: new THREE.Color(), hor: new THREE.Color(), sunCol: new THREE.Color(), sun: new THREE.Vector3(0, 1, 0), sky: new THREE.Color(), stars: 0, moon: 0, night: 0, bright: 1 };
  /** aim the sky and water at a time of day; snap = jump there at once */
  light(L: Light, snap = false) {
    const t = this.tg;
    t.top.set(L.sky[0]); t.mid.set(L.sky[1]); t.hor.set(L.sky[2]); t.sunCol.set(L.sun);
    t.sun.set(Math.cos(L.sunAz) * Math.cos(L.sunEl), Math.sin(L.sunEl), Math.sin(L.sunAz) * Math.cos(L.sunEl)).normalize();
    t.sky.set(L.sky[1]).lerp(t.hor, 0.6); t.stars = L.stars; t.moon = L.night > 0.6 ? 1 : 0; t.night = L.night; t.bright = L.water;
    if (snap) this.blend(1);
  }
  /** ease the sky and water toward the target (k = 0..1 of the way this frame) */
  blend(k: number) {
    const t = this.tg, w = this.wu, s = this.su;
    (s.uTop.value as THREE.Color).lerp(t.top, k); (s.uMid.value as THREE.Color).lerp(t.mid, k); (s.uHor.value as THREE.Color).lerp(t.hor, k);
    (s.uSunCol.value as THREE.Color).lerp(t.sunCol, k); (w.uSunCol.value as THREE.Color).lerp(t.sunCol, k); (w.uSky.value as THREE.Color).lerp(t.sky, k);
    (s.uSun.value as THREE.Vector3).lerp(t.sun, k).normalize(); (w.uSun.value as THREE.Vector3).copy(s.uSun.value as THREE.Vector3);
    s.uStars.value += (t.stars - s.uStars.value) * k; s.uMoon.value = k >= 1 || Math.abs(s.uStars.value - t.stars) < 0.3 ? t.moon : s.uMoon.value;
    w.uNight.value += (t.night - w.uNight.value) * k; w.uBright.value += (t.bright - w.uBright.value) * k;
    this.cloudMat.emissive.lerp(this.cE.set(w.uNight.value > 0.6 ? 0x1a2040 : 0x707070), k); this.cloudMat.color.lerp(this.cC.set(w.uNight.value > 0.6 ? 0x8090c0 : t.sun.y < 0.4 ? 0xffd8c8 : 0xffffff), k);
  }
  private cE = new THREE.Color(); private cC = new THREE.Color();
  setup(isl: Island, L: Light, htex: THREE.DataTexture, seed: number) {
    const w = this.wu;
    const old = w.uHTex.value as THREE.DataTexture | null; if (old && old !== htex) old.dispose();
    w.uHTex.value = htex;
    (w.uShallow.value as THREE.Color).set(isl.shallow); (w.uDeep.value as THREE.Color).set(isl.deep); (w.uFoam.value as THREE.Color).set(isl.foam);
    this.light(L, true);
    // horizon islands in the colours of neighbouring isles, hazed by the fog
    const R = mulberry(seed * 3 + 1), col = new THREE.Color(), tint = new THREE.Color(isl.grass2);
    for (let i = 0; i < this.far.count; i++) {
      const a = (i / this.far.count) * Math.PI * 2 + R() * 0.5, r = 380 + R() * 320, sc = 0.6 + R() * 1.4;
      this.m.compose(this.v.set(Math.cos(a) * r, -1, Math.sin(a) * r), this.q.setFromAxisAngle(UP, R() * 6), this.s.set(sc * (1 + R()), sc * (0.6 + R() * 0.9), sc));
      this.far.setMatrixAt(i, this.m); this.far.setColorAt(i, col.copy(tint).offsetHSL((R() - 0.5) * 0.08, 0, (R() - 0.5) * 0.1));
    }
    this.far.instanceMatrix.needsUpdate = true; if (this.far.instanceColor) this.far.instanceColor.needsUpdate = true;
    this.cloudPos = [];
    for (let i = 0; i < this.clouds.count; i++) { const a = R() * 6.28, r = 90 + R() * 420; this.cloudPos.push({ x: Math.cos(a) * r, y: 55 + R() * 45, z: Math.sin(a) * r, s: 1.2 + R() * 2.2, sp: 0.6 + R() * 1.2, ry: R() * 6 }); }
  }
  update(dt: number, cam: THREE.Vector3) {
    this.sky.position.copy(cam);
    for (let i = 0; i < this.cloudPos.length; i++) {
      const c = this.cloudPos[i]; c.x += c.sp * dt * 1.5; if (c.x > 520) c.x = -520;
      this.m.compose(this.v.set(c.x, c.y, c.z), this.q.setFromAxisAngle(UP, c.ry), this.s.set(c.s, c.s * 0.8, c.s));
      this.clouds.setMatrixAt(i, this.m);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    for (const o of [this.water, this.sky]) { this.scene.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    for (const o of [this.far, this.clouds]) { this.scene.remove(o); o.geometry.dispose(); o.dispose(); }
    this.farMat.dispose(); this.cloudMat.dispose();
    (this.wu.uHTex.value as THREE.DataTexture | null)?.dispose();
  }
}
