// The road a Horde Breakers stage is fought along, endless: the ground is one faceted mesh that travels with the
// camera and shapes itself from world positions on the graphics card — a four-lane road with dashed lines and an
// edge line, kerbs and pavement, then rolling low-poly fields, dunes, snow or ash rising to far hills (or the sea on
// the harbour and swamp side). Beside it, the region's buildings, trees, cars, lamps and fences stand in rows that
// recycle as the squad advances (each comes back further on, moved and turned, so the street never repeats exactly);
// a painted sky with the sun or the moon and stars, drifting clouds, fog, lamps that glow after dark and the weather
// blowing past the camera. heightAt() is the same ground in numbers.
import * as THREE from "three";
import { glowTex, petalTex, rnd, sparkTex } from "./art/kit";
import { cloudGeo, propGeo } from "./art/models";
import { lookAt, regionOf, type Look, type Prop, type Region, type RegionId, type TimeOfDay } from "./regions";

/** the road's half width (the squad and the horde stay on it) */
export const ROAD = 9;
const AHEAD = 340, BEHIND = 40, SPAN = AHEAD + BEHIND;

const SKY_VS = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunC; uniform vec3 sunD; uniform float night; varying vec3 vP;
void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(smoothstep(0.0, 0.62, h), 0.8)) : mix(low, mid, smoothstep(-0.12, 0.0, h));
 float s = max(dot(vP, sunD), 0.0);
 c += sunC * (smoothstep(0.9992, 0.9995, s) * (1.6 - night * 0.5) + pow(s, 14.0) * 0.28 + pow(s, 3.0) * 0.1 * (1.0 - night));
 gl_FragColor = vec4(c, 1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
// the ground's shape, shared by the shader and heightAt
const NOISE = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
float groundH(vec2 w, float hill, float water){
  float ax = abs(w.x);
  if (ax < 12.0) return ax < 9.0 ? 0.0 : 0.18;
  float k = smoothstep(13.0, 46.0, ax);
  float h = (vn(w * 0.035) * 0.7 + vn(w * 0.09) * 0.3) * hill * k + smoothstep(70.0, 160.0, ax) * hill * 1.6 * vn(w * 0.012);
  if (water > 0.5 && w.x > 26.0) h = mix(h, -1.2, smoothstep(26.0, 34.0, w.x));
  return h;
}`;

export class World {
  readonly region: Region;
  scene: THREE.Scene;
  group = new THREE.Group();
  hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points; private weather: THREE.Points; private glows: THREE.Points | null = null; private glowPos: Float32Array | null = null;
  private ground: THREE.Mesh; private groundU: Record<string, THREE.IUniform>;
  private clouds = new THREE.Group(); private cloudMat: THREE.MeshStandardMaterial;
  private wPos: Float32Array; private wVel: Float32Array;
  private rows: { im: THREE.InstancedMesh; slots: { x: number; z: number; yaw: number; s: number; glow: number }[]; kind: Prop }[] = [];
  private R: () => number;
  private disposables: { dispose(): void }[] = [];
  cur: Look; private tgt: Look;
  flash = 0;
  readonly hill: number;

  constructor(scene: THREE.Scene, region: RegionId, seed: number, time: TimeOfDay, quality: "low" | "medium" | "high", shadows: boolean) {
    this.scene = scene; this.region = regionOf(region);
    const Rg = this.region;
    this.R = rnd(seed);
    this.cur = lookAt(Rg, time); this.tgt = lookAt(Rg, time);
    this.hill = Rg.id === "desert" ? 7 : Rg.id === "snow" ? 9 : Rg.id === "woods" ? 8 : Rg.id === "downtown" ? 0.5 : Rg.id === "harbor" ? 1 : Rg.id === "farm" ? 3 : 5;
    scene.add(this.group);
    // ---- sky, stars
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0.4, 0.4, 0.8).normalize() }, night: { value: 0 } };
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
    this.skyMesh.renderOrder = -10; this.skyMesh.frustumCulled = false; scene.add(this.skyMesh);
    const spark = sparkTex(), glow = glowTex(), petal = petalTex(); this.disposables.push(spark, glow, petal);
    const sp = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) { const a = this.R() * Math.PI * 2, h = 0.05 + this.R() * 0.95, r = 3800; sp[i * 3] = Math.cos(a) * r * Math.sqrt(1 - h * h); sp[i * 3 + 1] = h * r; sp[i * 3 + 2] = Math.sin(a) * r * Math.sqrt(1 - h * h); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ map: spark, size: 7, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; scene.add(this.stars);
    // ---- light
    this.hemi = new THREE.HemisphereLight(0xffffff, new THREE.Color(Rg.colors[3]).lerp(new THREE.Color("#ffffff"), 0.5), 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = shadows;
    if (shadows) { this.sun.shadow.mapSize.set(1024, 1024); const c = this.sun.shadow.camera; c.left = -18; c.right = 18; c.top = 26; c.bottom = -14; c.near = 1; c.far = 120; this.sun.shadow.bias = -0.0008; }
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog(new THREE.Color(this.cur.fog), 60, quality === "low" ? 240 : 320);
    // ---- the ground (shaped on the graphics card)
    const nx = quality === "low" ? 60 : 90, nz = quality === "low" ? 70 : 110;
    const gg = new THREE.PlaneGeometry(360, SPAN, nx, nz); gg.rotateX(-Math.PI / 2); gg.translate(0, 0, (AHEAD - BEHIND) / 2);
    const water = Rg.water ? 1 : 0;
    this.groundU = { uRoad: { value: new THREE.Color(Rg.colors[0]) }, uLine: { value: new THREE.Color(Rg.colors[1]) }, uWalk: { value: new THREE.Color(Rg.colors[2]) }, uG1: { value: new THREE.Color(Rg.colors[3]) }, uG2: { value: new THREE.Color(Rg.colors[4]) }, uHill: { value: new THREE.Color(Rg.colors[5]) }, uWater: { value: new THREE.Color(Rg.id === "bayou" ? "#3A5A48" : "#2A5A7A") }, uH: { value: this.hill }, uWet: { value: water }, uT: { value: 0 } };
    const gm = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92, metalness: 0 });
    const U = this.groundU;
    gm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\nuniform float uH; uniform float uWet; varying vec3 vW;${NOISE}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n{ vec4 wp0 = modelMatrix * vec4(transformed, 1.0); transformed.y = groundH(wp0.xz, uH, uWet); vW = (modelMatrix * vec4(transformed, 1.0)).xyz; }`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nuniform vec3 uRoad; uniform vec3 uLine; uniform vec3 uWalk; uniform vec3 uG1; uniform vec3 uG2; uniform vec3 uHill; uniform vec3 uWater; uniform float uWet; uniform float uT; varying vec3 vW;
float h21f(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
{
  float ax = abs(vW.x); vec3 c;
  if (ax < 9.0) {
    vec2 cell = floor(vW.xz * 1.5);
    c = uRoad * (0.92 + 0.1 * h21f(cell));
    float lane = abs(ax - 4.5);
    if (lane < 0.13 && fract(vW.z / 7.0) < 0.5) c = vec3(0.92, 0.92, 0.9);
    if (ax > 8.45 && ax < 8.7) c = uLine;
    if (ax < 0.24 && ax > 0.08) c = uLine;
    // patches and cracks
    if (h21f(floor(vW.xz * vec2(0.12, 0.08))) > 0.86) c *= 0.82;
  } else if (ax < 12.0) {
    c = uWalk * (fract(vW.z / 2.4) < 0.05 || fract(vW.x / 2.4) < 0.05 ? 0.84 : 1.0);
    if (ax < 9.35) c = uWalk * 1.08;
  } else {
    float p = h21f(floor(vW.xz / vec2(9.0, 12.0)));
    c = mix(uG1, uG2, step(0.55, p)) * (0.9 + 0.12 * h21f(floor(vW.xz * 0.5)));
    c = mix(c, uHill, smoothstep(60.0, 140.0, ax));
    if (uWet > 0.5 && vW.x > 26.0) { float w = smoothstep(26.0, 30.0, vW.x); c = mix(c, uWater * (0.9 + 0.15 * sin(vW.z * 0.3 + uT) * sin(vW.x * 0.2 - uT * 0.7)), w); }
  }
  diffuseColor.rgb = c;
}`);
    };
    gm.customProgramCacheKey = () => "horde-ground";
    this.ground = new THREE.Mesh(gg, gm); this.ground.receiveShadow = shadows; this.ground.frustumCulled = false;
    this.disposables.push(gg, gm);
    this.group.add(this.ground);
    // ---- the roadside: rows of the region's props that recycle as you advance
    this.buildRows(quality, glow);
    // ---- clouds
    this.cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55 });
    this.disposables.push(this.cloudMat);
    for (let k = 0; k < 5; k++) {
      const geo = cloudGeo(seed + k * 11); this.disposables.push(geo);
      const im = new THREE.InstancedMesh(geo, this.cloudMat, 6); im.frustumCulled = false;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
      for (let i = 0; i < 6; i++) { const sc = 1 + this.R() * 1.6; q.setFromEuler(e.set(0, this.R() * 6, 0)); m4.compose(v.set((this.R() - 0.5) * 900, 110 + this.R() * 160, this.R() * 900), q, s.set(sc, sc * 0.9, sc)); im.setMatrixAt(i, m4); }
      this.clouds.add(im);
    }
    scene.add(this.clouds);
    // ---- weather
    const WN = quality === "low" ? 220 : 420;
    this.wPos = new Float32Array(WN * 3); this.wVel = new Float32Array(WN * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(this.wPos, 3));
    const wk = Rg.weather;
    const wc: Record<string, [number, number, number]> = { snow: [0xffffff, 0.35, 0.9], ash: [0x6a5a54, 0.3, 0.8], rain: [0xa8c8f0, 0.18, 0.6], dust: [0xe8c898, 0.25, 0.5], leaves: [0xe8803a, 0.5, 0.95], fireflies: [0xffe28a, 0.35, 0.95], spores: [0x9af0c8, 0.3, 0.8], fog: [0xdde4ee, 1.4, 0.18], clear: [0xffffff, 0.1, 0] };
    const [col, size, op] = wc[wk] ?? wc.clear;
    this.weather = new THREE.Points(wg, new THREE.PointsMaterial({ map: wk === "leaves" ? petal : wk === "fireflies" || wk === "spores" || wk === "fog" ? glow : spark, size, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: op, color: col, blending: wk === "fireflies" || wk === "spores" ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.weather.frustumCulled = false; scene.add(this.weather);
    for (let i = 0; i < WN; i++) this.spawnW(i, new THREE.Vector3(), true);
    this.light(10, 0, new THREE.Vector3(), 0);
  }

  heightAt(x: number, z: number) {
    const ax = Math.abs(x);
    if (ax < 12) return ax < 9 ? 0 : 0.18;
    const vn = (px: number, pz: number) => { const ix = Math.floor(px), iz = Math.floor(pz), fx = px - ix, fz = pz - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz), h = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }; return (h(ix, iz) * (1 - ux) + h(ix + 1, iz) * ux) * (1 - uz) + (h(ix, iz + 1) * (1 - ux) + h(ix + 1, iz + 1) * ux) * uz; };
    const k = Math.min(1, Math.max(0, (ax - 13) / 33)), kk = k * k * (3 - 2 * k);
    const kf = Math.min(1, Math.max(0, (ax - 70) / 90)), kff = kf * kf * (3 - 2 * kf);
    let h = (vn(x * 0.035, z * 0.035) * 0.7 + vn(x * 0.09, z * 0.09) * 0.3) * this.hill * kk + kff * this.hill * 1.6 * vn(x * 0.012, z * 0.012);
    if (this.region.water && x > 26) h = h + (-1.2 - h) * Math.min(1, (x - 26) / 8);
    return h;
  }

  private buildRows(quality: "low" | "medium" | "high", glowT: THREE.Texture) {
    const Rg = this.region, R = this.R;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }); this.disposables.push(mat);
    const big: Prop[] = ["house", "tower", "barn", "silo", "mesa", "station", "cabin", "container", "crane", "shack", "tent", "wheel", "lab", "tank", "ruin", "crypt", "billboard"];
    const kinds = Rg.props;
    const glows: number[] = [];
    // the roadside rows: big things set back, small things near the kerb; always lamps or fences along the road
    const plan: [Prop, number, number, number][] = [];
    for (const k of kinds) { const isBig = big.includes(k); plan.push([k, isBig ? (quality === "low" ? 7 : 10) : (quality === "low" ? 12 : 18), isBig ? 20 : 14, isBig ? 55 : 40]); }
    if (!kinds.includes("lamp")) plan.push(["lamp", 8, 10.6, 10.6]);
    plan.push(["car", quality === "low" ? 4 : 6, 70, 120], ["rock", 6, 60, 140]);
    for (const [k, n, x0, x1] of plan) {
      const variants = k === "house" || k === "car" || k === "container" || k === "tent" || k === "maple" || k === "tower" || k === "billboard" ? 3 : 1;
      for (let v = 0; v < variants; v++) {
        const geo = propGeo(k, Rg, v + (k === "car" ? 2 : 0)); this.disposables.push(geo);
        const cnt = Math.max(2, Math.round(n / variants));
        const im = new THREE.InstancedMesh(geo, mat, cnt); im.frustumCulled = false;
        im.castShadow = false; im.receiveShadow = false;
        const slots: { x: number; z: number; yaw: number; s: number; glow: number }[] = [];
        for (let i = 0; i < cnt; i++) {
          const side = i % 2 ? 1 : -1;
          const x = side * (x0 + R() * (x1 - x0)) + (k === "lamp" ? 0 : 0);
          const z = -BEHIND + R() * SPAN;
          const yaw = k === "lamp" ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI / 2 + (R() - 0.5) * 0.3 : Math.PI / 2 + (R() - 0.5) * 0.3;
          const s = k === "lamp" || k === "fence" ? 1 : 0.85 + R() * 0.35;
          let glow = -1;
          if (k === "lamp" || k === "house" || k === "cabin" || k === "shack" || k === "tent" || k === "tower" || k === "station" || k === "lab") { glow = glows.length / 3; glows.push(0, -999, 0); }
          slots.push({ x, z, yaw, s, glow });
        }
        this.rows.push({ im, slots, kind: k });
        this.group.add(im);
      }
    }
    if (glows.length) {
      this.glowPos = new Float32Array(glows);
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(this.glowPos, 3));
      this.glows = new THREE.Points(lg, new THREE.PointsMaterial({ map: glowT, size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd27a, opacity: 0 }));
      this.glows.frustumCulled = false; this.group.add(this.glows);
      this.disposables.push(lg, this.glows.material as THREE.Material);
    }
  }
  /** move the rows along: anything behind the camera comes back far ahead, re-placed */
  private scroll(camZ: number) {
    const m4 = tm, q = tq, e = te, v = tv, s = ts, R = this.R;
    for (const row of this.rows) {
      let dirty = false;
      for (let i = 0; i < row.slots.length; i++) {
        const sl = row.slots[i];
        let moved = false;
        while (sl.z < camZ - BEHIND) { sl.z += SPAN; moved = true; }
        if (moved || !row.im.userData.placed) {
          if (moved && row.kind !== "lamp" && row.kind !== "fence") { const side = sl.x > 0 ? 1 : -1, ax = Math.abs(sl.x); sl.x = side * Math.max(10, ax + (R() - 0.5) * 6); sl.s = 0.85 + R() * 0.35; }
          q.setFromEuler(e.set(0, sl.yaw, 0));
          m4.compose(v.set(sl.x, this.heightAt(sl.x, sl.z) - 0.2, sl.z), q, s.set(sl.s, sl.s, sl.s));
          row.im.setMatrixAt(i, m4); dirty = true;
          if (sl.glow >= 0 && this.glowPos) { const j = sl.glow * 3, lamp = row.kind === "lamp"; this.glowPos[j] = sl.x + (lamp ? -Math.sign(sl.x) * 1.4 : 0); this.glowPos[j + 1] = lamp ? 5.8 : 3.2 * sl.s; this.glowPos[j + 2] = sl.z + (lamp ? 0 : -Math.sign(sl.x) * 0); }
        }
      }
      row.im.userData.placed = true;
      if (dirty) row.im.instanceMatrix.needsUpdate = true;
    }
    if (this.glows) (this.glows.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  setTime(t: TimeOfDay) { this.tgt = lookAt(this.region, t); }
  get night() { return Math.min(1, Math.max(0, (1.6 - this.cur.light) / 0.6)); }
  light(dt: number, t: number, cam: THREE.Vector3, camZ: number) {
    const c = this.cur, g = this.tgt, k = Math.min(1, dt * 0.35);
    for (const key of ["top", "mid", "low", "sun", "fog"] as const) { const a = tc.set(c[key]); a.lerp(tc2.set(g[key]), k); c[key] = "#" + a.getHexString(); }
    c.light += (g.light - c.light) * k; c.amb += (g.amb - c.amb) * k;
    this.flash = Math.max(0, this.flash - dt * 3);
    const f = this.flash, night = this.night;
    (this.skyU.top.value as THREE.Color).set(c.top).multiplyScalar(1 + f * 0.8);
    (this.skyU.mid.value as THREE.Color).set(c.mid).multiplyScalar(1 + f * 0.8);
    (this.skyU.low.value as THREE.Color).set(c.low).multiplyScalar(1 + f * 0.6);
    (this.skyU.sunC.value as THREE.Color).set(c.sun);
    this.skyU.night.value = night;
    (this.scene.fog as THREE.Fog).color.set(c.fog).multiplyScalar(1 + f * 0.5);
    this.hemi.color.set(c.top).lerp(tc.set("#ffffff"), 0.6); this.hemi.intensity = c.amb + f * 0.8;
    this.sun.color.set(c.sun); this.sun.intensity = c.light + f;
    (this.stars.material as THREE.PointsMaterial).opacity = night;
    const cl = 0.45 + Math.min(1, c.light / 2.6) * 0.55;
    this.cloudMat.color.set("#ffffff").multiplyScalar(0.5 * cl);
    this.cloudMat.emissive.set("#ffffff").lerp(tc.set(c.low), 0.35).multiplyScalar(0.55 * cl + f * 0.5);
    if (this.glows) (this.glows.material as THREE.PointsMaterial).opacity = Math.max(night, this.region.id === "carnival" || this.region.id === "downtown" ? 0.5 : 0);
    const sd = this.skyU.sunD.value as THREE.Vector3;
    sd.set(-0.45, 0.12 + Math.min(1, c.light / 2.8) * 0.45, 0.85).normalize();
    this.skyMesh.position.copy(cam); this.stars.position.copy(cam);
    this.sun.position.set(cam.x + sd.x * 60, sd.y * 60, camZ + 8 + sd.z * 60); this.sun.target.position.set(0, 0, camZ + 8);
    // the ground travels with the camera, snapped to its grid so the facets don't swim
    const cell = SPAN / (this.ground.geometry as THREE.PlaneGeometry).parameters.heightSegments;
    this.ground.position.z = Math.round(camZ / cell) * cell;
    this.groundU.uT.value = t;
    this.clouds.position.z = camZ - ((camZ * 0.6 + t * 3) % 900) + 200;
    this.scroll(camZ);
    // weather round the camera
    const P = this.wPos, V = this.wVel, n = P.length / 3;
    if ((this.weather.material as THREE.PointsMaterial).opacity > 0.01) {
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        if (Math.abs(P[j] - cam.x) > 30 || P[j + 1] < -1 || P[j + 1] > cam.y + 20 || P[j + 2] < camZ - 5 || P[j + 2] > camZ + 70) this.spawnW(i, cam, false, camZ);
      }
      (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
  private spawnW(i: number, c: THREE.Vector3, any: boolean, camZ = 0) {
    const P = this.wPos, V = this.wVel, j = i * 3, R = Math.random, k = this.region.weather;
    P[j] = c.x + (R() - 0.5) * 56; P[j + 1] = any ? R() * 22 : 4 + R() * 18; P[j + 2] = camZ + R() * 70;
    V[j] = k === "dust" ? 4 : k === "leaves" ? 1.5 + R() : (R() - 0.5) * 0.6;
    V[j + 1] = k === "rain" ? -22 : k === "snow" ? -2.4 : k === "ash" ? -1 : k === "leaves" ? -1.4 - R() : k === "fireflies" || k === "spores" || k === "fog" ? (R() - 0.5) * 0.6 : -0.5;
    V[j + 2] = k === "fog" ? -0.6 : (R() - 0.5) * 0.8;
  }
  dispose() {
    for (const d of this.disposables) d.dispose();
    for (const o of [this.skyMesh, this.stars, this.weather]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); this.scene.remove(o); }
    for (const row of this.rows) row.im.dispose();
    this.clouds.removeFromParent();
    this.scene.remove(this.group, this.hemi, this.sun, this.sun.target);
  }
}
const tc = new THREE.Color(), tc2 = new THREE.Color();
const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler(), tv = new THREE.Vector3(), ts = new THREE.Vector3();
