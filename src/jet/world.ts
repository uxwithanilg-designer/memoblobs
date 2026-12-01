// The battlefield of a Jetstorm Squadron operation: an 8 km square of the theater's country built once per operation —
// a heightfield (ridged noise for fjords and canyons, gentle hills, volcano cones with lava, islands in a reef sea, a
// city of lit towers, floating rocks above a sea of clouds) coloured by height and slope, a sea or lakes, trees, palms,
// cacti and rocks scattered over it, clouds to fly through, a painted sky with the sun (or the moon and stars, or an
// aurora), fog, and the weather around the camera. heightAt() is the same ground in numbers, for crashes and targets.
import * as THREE from "three";
import { box, cloudTex, cone, cyl, merge, puffTex, rnd, rock, sparkTex, sph, grainTex, worldUV, type G } from "./art/kit";
import { theaterOf, type Sky, type Theater, type TheaterId, type TimeOfDay } from "./theaters";

export const HALF = 4000;
const SKY_VS = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunC; uniform vec3 sunD; varying vec3 vP;
void main(){ float h = vP.y; vec3 c = h > 0.05 ? mix(mid, top, smoothstep(0.05, 0.55, h)) : mix(low, mid, smoothstep(-0.1, 0.05, h));
 float s = max(dot(vP, sunD), 0.0); c += sunC * (pow(s, 700.0) * 2.5 + pow(s, 10.0) * 0.3); gl_FragColor = vec4(c, 1.0); }`;

// ---------------------------------------------------------------- noise (the same in the mesh and in heightAt)
function hash2(x: number, y: number, s: number) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class World {
  readonly th: Theater;
  private seed: number;
  scene: THREE.Scene;
  group = new THREE.Group();
  hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points; private clouds: THREE.Points; private weather: THREE.Points; private aurora: THREE.Mesh | null = null;
  private wPos: Float32Array; private wVel: Float32Array;
  water: number;
  /** where our base and the boss's anchorage are (flattened ground / open sea) */
  base = new THREE.Vector3(); anchor = new THREE.Vector3();
  private quality: "low" | "medium" | "high";
  private disposables: { dispose(): void }[] = [];
  readonly cur: Sky; private tgt: Sky;

  constructor(scene: THREE.Scene, theater: TheaterId, seed: number, time: TimeOfDay, quality: "low" | "medium" | "high", shadows: boolean) {
    this.scene = scene; this.th = theaterOf(theater); this.seed = seed; this.quality = quality;
    scene.add(this.group);
    const th = this.th;
    this.water = th.height * th.water;
    this.cur = { ...th.skies[time] }; this.tgt = th.skies[time];
    const R = rnd(seed);
    // the base sits on flat ground near one edge; the anchorage across the map (a deep bay in the sea theaters)
    const ba = R() * Math.PI * 2;
    this.base.set(Math.cos(ba) * 1500, 0, Math.sin(ba) * 1500);
    this.anchor.set(-Math.cos(ba) * 1700, 0, -Math.sin(ba) * 1700);
    this.base.y = this.heightAt(this.base.x, this.base.z);

    // ---- sky, stars, clouds
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0.4, 0.4, 0.8).normalize() } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 24, 14), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);
    const spark = sparkTex(), puff = puffTex(), cloud = cloudTex(); this.disposables.push(spark, puff, cloud);
    const sp = new Float32Array(1200 * 3);
    for (let i = 0; i < 1200; i++) { const a = R() * Math.PI * 2, h = 0.06 + R() * 0.94, r = 8500; sp[i * 3] = Math.cos(a) * r * Math.sqrt(1 - h * h); sp[i * 3 + 1] = h * r; sp[i * 3 + 2] = Math.sin(a) * r * Math.sqrt(1 - h * h); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ map: spark, size: 6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; scene.add(this.stars);
    // cloud banks: a few dozen big cumulus, each built from overlapping puffs along a flat base
    const NC = quality === "low" ? 34 : 60, PER = 9, cp = new Float32Array(NC * PER * 3);
    for (let i = 0; i < NC; i++) {
      const cx = (R() - 0.5) * HALF * 2.2, cz = (R() - 0.5) * HALF * 2.2, cy = 320 + R() * 560 + th.height * 0.45, w = 260 + R() * 420, a = R() * Math.PI;
      for (let k = 0; k < PER; k++) {
        const j = (i * PER + k) * 3, along = (R() - 0.5) * w, across = (R() - 0.5) * w * 0.35;
        cp[j] = cx + Math.cos(a) * along - Math.sin(a) * across; cp[j + 1] = cy + R() * 70 * (1 - Math.abs(along) / w); cp[j + 2] = cz + Math.sin(a) * along + Math.cos(a) * across;
      }
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute("position", new THREE.BufferAttribute(cp, 3));
    this.clouds = new THREE.Points(cg, new THREE.PointsMaterial({ map: cloud, size: 520, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: th.id === "storm" ? 0.9 : 0.72, color: th.id === "storm" ? 0x8a9098 : 0xffffff }));
    // a cloud thins out as the camera nears it: flying through one never hides your jet
    (this.clouds.material as THREE.PointsMaterial).onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vCamD;").replace("#include <project_vertex>", "#include <project_vertex>\nvCamD = -mvPosition.z;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vCamD;").replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.a *= smoothstep(60.0, 320.0, vCamD);");
    };
    this.clouds.renderOrder = 4; scene.add(this.clouds);
    // the weather around the camera
    const WN = quality === "low" ? 260 : 520;
    this.wPos = new Float32Array(WN * 3); this.wVel = new Float32Array(WN * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(this.wPos, 3));
    const wk = th.weather[0];
    const wc: Record<string, [number, number, number]> = { snow: [0xffffff, 2.2, 0.9], ash: [0x8a7a70, 2.0, 0.8], rain: [0xa8c8f0, 1.2, 0.7], storm: [0xa8c8f0, 1.2, 0.75], sand: [0xe8c8a0, 1.8, 0.6], aurora: [0xe8f0ff, 1.6, 0.6], sparks: [0xffb060, 1.4, 0.9], clear: [0xffffff, 1, 0] };
    const [col, size, op] = wc[wk] ?? wc.clear;
    this.weather = new THREE.Points(wg, new THREE.PointsMaterial({ map: spark, size, transparent: true, depthWrite: false, opacity: op, color: col }));
    this.weather.frustumCulled = false; scene.add(this.weather);
    for (let i = 0; i < WN; i++) this.spawnW(i, new THREE.Vector3(), true);
    if (wk === "aurora") {
      const g = new THREE.PlaneGeometry(9000, 1400, 40, 1); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.002) * 600);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { t: { value: 0 } },
        vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform float t; varying vec2 vU; void main(){ float w = sin(vU.x * 18.0 + t * 0.6) * 0.5 + 0.5; float a = smoothstep(0.0, 0.35, vU.y) * (1.0 - vU.y) * (0.35 + 0.65 * w); vec3 c = mix(vec3(0.2, 1.0, 0.6), vec3(0.6, 0.3, 1.0), vU.y); gl_FragColor = vec4(c * a * 0.8, a * 0.6); }" });
      this.aurora = new THREE.Mesh(g, m); this.aurora.position.set(0, 2400, -3000); this.aurora.rotation.x = -0.2; this.aurora.renderOrder = -8; scene.add(this.aurora);
    }
    // ---- light
    this.hemi = new THREE.HemisphereLight(0xffffff, new THREE.Color(th.colors[2]), 0.9);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = shadows;
    if (shadows) { this.sun.shadow.mapSize.set(1024, 1024); const c = this.sun.shadow.camera; c.left = -40; c.right = 40; c.top = 40; c.bottom = -40; c.near = 1; c.far = 400; this.sun.shadow.bias = -0.0008; }
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog(new THREE.Color(this.cur.fog), 900, quality === "low" ? 4200 : 6000);

    // ---- the ground, the water, the things on the ground
    this.buildTerrain();
    this.buildWater();
    this.buildProps(R);
    this.light(1, 0, new THREE.Vector3());
  }

  // ---------------------------------------------------------------- the ground in numbers
  heightAt(x: number, z: number) {
    const th = this.th, s = this.seed, H = th.height;
    const f = 1 / 900;
    let h = 0, amp = 1, fr = f, norm = 0;
    for (let o = 0; o < 5; o++) {
      let n = vnoise(x * fr, z * fr, s + o * 17);
      if (o < 3 && th.ridge > 0) n = n * (1 - th.ridge) + (1 - Math.abs(n * 2 - 1)) * th.ridge;
      h += n * amp; norm += amp; amp *= th.rough; fr *= 2.03;
    }
    h /= norm;
    // archipelagos and oceans: mostly sea with islands; canyons: flat-topped mesas cut by gorges
    if (th.id === "canyons" || th.id === "mesa") h = h > 0.55 ? 0.55 + (h - 0.55) * 0.25 : h * 0.85;
    if (th.id === "volcano") { const r = Math.hypot(x - 600, z + 400) / 900; h = Math.max(h * 0.7, r < 1 ? (1 - r) * 1.2 - (r < 0.12 ? (0.12 - r) * 3 : 0) : 0); }
    let y = (h - 0.2) * H * 1.6;
    // the base: flat land around it
    const db = Math.hypot(x - this.base.x, z - this.base.z);
    if (db < 700) y = y + (Math.max(this.water + 12, this.base.y || y) - y) * Math.min(1, (700 - db) / 300);
    // the anchorage: a deep bay where the fleets sail (sea theaters)
    if (th.sea) { const da = Math.hypot(x - this.anchor.x, z - this.anchor.z); if (da < 1300) y = y + (Math.min(y, this.water - 45) - y) * Math.min(1, (1300 - da) / 450); }
    // fade to sea at the edges of the map
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > HALF * 0.82) y = y + (this.water - 60 - y) * Math.min(1, (edge - HALF * 0.82) / (HALF * 0.18));
    return y;
  }

  private buildTerrain() {
    const th = this.th, N = this.quality === "low" ? 128 : this.quality === "medium" ? 176 : 224;
    const g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, N, N); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    const C = th.colors.map((c) => new THREE.Color(c)), tmp = new THREE.Color();
    const H = th.height * 1.3, W = this.water;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = this.heightAt(x, z);
      p.setY(i, y);
      const k = (y - W) / Math.max(1, H - W);
      let c: THREE.Color;
      if (y < W - 2) c = C[0]; else if (y < W + 8) c = C[1];
      else if (k < 0.3) c = tmp.copy(C[2]).lerp(C[3], k / 0.3);
      else if (k < 0.6) c = tmp.copy(C[3]).lerp(C[4], (k - 0.3) / 0.3);
      else c = tmp.copy(C[4]).lerp(C[5], Math.min(1, (k - 0.6) / 0.3));
      const n = vnoise(x / 60, z / 60, 7) * 0.16 + 0.92;
      col[i * 3] = c.r * n; col[i * 3 + 1] = c.g * n; col[i * 3 + 2] = c.b * n;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    // steep slopes show rock
    const nrm = g.attributes.normal, rockC = new THREE.Color(th.colors[4]).multiplyScalar(0.7);
    for (let i = 0; i < p.count; i++) { const s = 1 - nrm.getY(i); if (s > 0.25 && p.getY(i) > W + 6) { const t = Math.min(1, (s - 0.25) * 2.2); col[i * 3] += (rockC.r - col[i * 3]) * t; col[i * 3 + 1] += (rockC.g - col[i * 3 + 1]) * t; col[i * 3 + 2] += (rockC.b - col[i * 3 + 2]) * t; } }
    const tex = grainTex();
    this.disposables.push(tex, g);
    const mat = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.95, metalness: 0, emissive: th.id === "volcano" ? 0x2a0800 : 0x000000 }), 0.025);
    this.disposables.push(mat);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = this.sun.castShadow;
    this.group.add(m);
  }
  private buildWater() {
    const th = this.th;
    const g = new THREE.PlaneGeometry(HALF * 6, HALF * 6, 1, 1); g.rotateX(-Math.PI / 2);
    const cloudSea = th.id === "citadel";
    const mat = new THREE.MeshStandardMaterial({ color: th.waterColor, roughness: cloudSea ? 1 : 0.18, metalness: cloudSea ? 0 : 0.15, emissive: cloudSea ? 0x606878 : th.id === "volcano" ? 0x1a0800 : 0x000000, transparent: false });
    this.disposables.push(g, mat);
    const m = new THREE.Mesh(g, mat); m.position.y = this.water; m.renderOrder = -1;
    this.group.add(m);
    if (th.id === "volcano") {
      // lava rivers: glowing ribbons down the cone
      const lg: G[] = [];
      for (let k = 0; k < 6; k++) { const a = k * 1.05; for (let s = 0; s < 14; s++) { const r = 60 + s * 55, x = 600 + Math.cos(a + s * 0.08) * r, z = -400 + Math.sin(a + s * 0.08) * r; lg.push(sph(24 - s, "#FF6A1A", x, this.heightAt(x, z) + 1, z, 1, 0.12, 1, 8)); } }
      const lm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }); const lmesh = new THREE.Mesh(merge(lg), lm); this.disposables.push(lm, lmesh.geometry); this.group.add(lmesh);
    }
  }
  private buildProps(R: () => number) {
    const th = this.th, n = this.quality === "low" ? 500 : this.quality === "medium" ? 900 : 1400;
    const mat = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: grainTex(), roughness: 0.85 }), 0.3);
    this.disposables.push(mat);
    const kinds = th.ground;
    for (const k of kinds) {
      if (k === "none") continue;
      const geo = propGeo(k, th, R);
      const count = k === "city" ? 420 : Math.round(n / kinds.length);
      const im = new THREE.InstancedMesh(geo, k === "city" ? cityMat(this.disposables) : mat, count);
      this.disposables.push(geo);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
      let placed = 0, tries = 0;
      while (placed < count && tries < count * 8) {
        tries++;
        const x = (R() - 0.5) * HALF * 1.6, z = (R() - 0.5) * HALF * 1.6, y = this.heightAt(x, z);
        if (y < this.water + 4) continue;
        if (Math.hypot(x - this.base.x, z - this.base.z) < 420) continue;
        const sc = k === "city" ? 1 : 0.7 + R() * 0.9;
        const sh = k === "city" ? 0.6 + R() * 2.6 : sc;
        q.setFromEuler(e.set(0, R() * 6, 0));
        m4.compose(v.set(x, y - 0.5, z), q, s.set(sc * (k === "rocks" ? 3 : 1), sh * (k === "rocks" ? 2 : 1), sc * (k === "rocks" ? 3 : 1)));
        im.setMatrixAt(placed++, m4);
      }
      im.count = placed;
      im.receiveShadow = false; im.castShadow = false;
      this.group.add(im);
    }
  }

  // ---------------------------------------------------------------- per frame
  setTime(t: TimeOfDay) { this.tgt = this.th.skies[t]; }
  flash = 0;
  light(dt: number, t: number, cam: THREE.Vector3) {
    const c = this.cur, g = this.tgt, k = Math.min(1, dt * 0.3);
    for (const key of ["top", "mid", "low", "sun", "fog"] as const) { const a = tc.set(c[key]); a.lerp(tc2.set(g[key]), k); c[key] = "#" + a.getHexString(); }
    c.light += (g.light - c.light) * k; c.amb += (g.amb - c.amb) * k;
    this.flash = Math.max(0, this.flash - dt * 3);
    const f = this.flash;
    (this.skyU.top.value as THREE.Color).set(c.top).multiplyScalar(1 + f * 0.6);
    (this.skyU.mid.value as THREE.Color).set(c.mid).multiplyScalar(1 + f * 0.6);
    (this.skyU.low.value as THREE.Color).set(c.low).multiplyScalar(1 + f * 0.6);
    (this.skyU.sunC.value as THREE.Color).set(c.sun);
    (this.scene.fog as THREE.Fog).color.set(c.fog).multiplyScalar(1 + f * 0.4);
    this.hemi.color.set(c.top).lerp(tc.set("#ffffff"), 0.55); this.hemi.intensity = c.amb + f;
    this.sun.color.set(c.sun); this.sun.intensity = c.light + f;
    const night = c.light < 1.3 ? Math.min(1, (1.3 - c.light) / 0.45) : 0;
    (this.stars.material as THREE.PointsMaterial).opacity = night;
    (this.clouds.material as THREE.PointsMaterial).color.set(c.low).lerp(tc.set(this.th.id === "storm" ? "#9098a0" : "#ffffff"), 0.6);
    const sd = this.skyU.sunD.value as THREE.Vector3;
    sd.set(0.5, 0.12 + c.light * 0.12, 0.7).normalize();
    this.sky.position.copy(cam); this.stars.position.copy(cam);
    this.sun.position.set(cam.x + sd.x * 200, cam.y + sd.y * 200, cam.z + sd.z * 200); this.sun.target.position.copy(cam);
    if (this.aurora) { (this.aurora.material as THREE.ShaderMaterial).uniforms.t.value = t; this.aurora.position.x = cam.x; this.aurora.position.z = cam.z - 3000; }
    // weather
    const P = this.wPos, V = this.wVel, n = P.length / 3;
    if ((this.weather.material as THREE.PointsMaterial).opacity > 0.01) {
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        if (Math.abs(P[j] - cam.x) > 90 || Math.abs(P[j + 1] - cam.y) > 60 || Math.abs(P[j + 2] - cam.z) > 90) this.spawnW(i, cam, false);
      }
      (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }
  private spawnW(i: number, c: THREE.Vector3, any: boolean) {
    const P = this.wPos, V = this.wVel, j = i * 3, R = Math.random, k = this.th.weather[0];
    P[j] = c.x + (R() - 0.5) * 170; P[j + 1] = c.y + (R() - 0.5) * 110 + (any ? 0 : 30); P[j + 2] = c.z + (R() - 0.5) * 170;
    V[j] = k === "sand" ? 14 : (R() - 0.5) * 2; V[j + 1] = k === "rain" || k === "storm" ? -40 : k === "snow" ? -5 : k === "ash" ? -2 : k === "sparks" ? 3 : -1; V[j + 2] = (R() - 0.5) * 2;
  }
  dispose() {
    for (const d of this.disposables) d.dispose();
    for (const o of [this.sky, this.stars, this.clouds, this.weather, this.aurora]) if (o) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); this.scene.remove(o); }
    this.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.scene.remove(this.group, this.hemi, this.sun, this.sun.target);
  }
}
const tc = new THREE.Color(), tc2 = new THREE.Color();

function propGeo(k: Theater["ground"][number], th: Theater, R: () => number): G {
  const leaf = th.colors[3], leaf2 = th.colors[2];
  switch (k) {
    // hundreds of each are drawn, seen from the air: low-poly outlines (tens of triangles each)
    case "pines": return merge([cyl(0.6, 0.9, 4, "#4A3424", 0, 2, 0, 0, 0, 0, 6), cone(5, 9, leaf, 0, 7, 0, 0, 0, 0, 8), cone(3.8, 7, leaf2, 0, 11, 0, 0, 0, 0, 8), cone(2.4, 5, th.id === "fjords" || th.id === "aurora" ? "#F2F6FA" : leaf, 0, 14.5, 0, 0, 0, 0, 8)]);
    case "palms": return merge([cyl(0.5, 0.7, 12, "#8A6A4A", 0.8, 6, 0, 0, 0, -0.12, 5), ...[0, 1, 2, 3, 4, 5].map((i) => cone(1, 7.5, i % 2 ? leaf : leaf2, 1.6 + Math.cos(i) * 3, 12, Math.sin(i) * 3, Math.sin(i) * 1.1, 0, Math.cos(i) * 1.1, 4))]);
    case "cacti": return merge([cyl(1.1, 1.1, 10, "#4A8A4A", 0, 5, 0, 0, 0, 0, 6), cyl(0.8, 0.8, 3.4, "#4A8A4A", 2.2, 6, 0, 0, 0, 0, 5), cyl(0.8, 0.8, 3.4, "#4A8A4A", -2.2, 4.5, 0, 0, 0, 0, 5), cyl(0.7, 0.7, 2.2, "#4A8A4A", 1.4, 5, 0, 0, 0, Math.PI / 2, 5), cyl(0.7, 0.7, 2.2, "#4A8A4A", -1.4, 3.6, 0, 0, 0, Math.PI / 2, 5)]);
    case "broadleaf": return merge([cyl(0.6, 0.9, 6, "#5A3E28", 0, 3, 0, 0, 0, 0, 5), sph(4.6, leaf, 0, 8, 0, 1, 0.85, 1, 7), sph(3.4, leaf2, 2, 9.5, 1, 1, 0.8, 1, 6), sph(3, leaf, -2, 9, -1.4, 1, 0.8, 1, 6)]);
    case "rocks": return rock(3, th.colors[4], th.colors[3], Math.floor(R() * 999), 0.6, 1);
    case "city": return merge([box(30, 60, 30, "#4A5064", 0, 30, 0), box(26, 4, 26, "#3A3E4E", 0, 62, 0), box(6, 8, 6, "#5A607A", 6, 68, -4)]);
    default: return merge([sph(1, "#888888")]);
  }
}
/** city towers: lit windows that glow at night */
function cityMat(d: { dispose(): void }[]) {
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 128;
  const x = cv.getContext("2d")!, R = rnd(31);
  x.fillStyle = "#2A2E3E"; x.fillRect(0, 0, 64, 128);
  for (let r = 0; r < 32; r++) for (let c = 0; c < 8; c++) if (R() < 0.6) { x.fillStyle = R() < 0.7 ? "#FFE8A0" : "#9AD8FF"; x.fillRect(c * 8 + 2, r * 4 + 1, 4, 2); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  const m = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.6 }), 0.06);
  d.push(t, m);
  return m;
}

