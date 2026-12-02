// The country the runaway train rattles through. Everything here lives in world metres along the line and slides past
// (the group is moved back by the train's odometer), drawn as a few instanced meshes that are recycled ahead as they
// fall behind: the main line under the train and the side tracks, telegraph posts, the region's landforms (with an
// arch over the line now and then) and the small things by the line, and the set pieces of each leg — rock walls in a
// canyon, a gorge with a river far below a timber trestle, tunnel rings with lanterns, a frontier town with its
// platforms, yard cranes, a stampede of toy bison keeping pace. Above it all: a painted sky that moves from morning
// to night, a sun with soft shadows, fog, clouds, stars, and the weather (dust, snow, rain, fireflies, embers, sparkles).
import * as THREE from "three";
import { groundTex, grainTex, puffTex, rnd, sparkTex, strataTex, worldUV, type G } from "./art/kit";
import { archGeo, beamGeo, bisonGeo, buildingGeo, gantryGeo, landformGeo, platformGeo, propGeo, towerGeo, trackGeo, trestleGeo, tunnelGeo, yardCraneGeo } from "./art/props";
import { lowPoly, rock } from "./art/kit";
import { regionOf, type Region, type RegionId, type Sky, type TimeOfDay } from "./regions";
import type { SetKind } from "./stages";
import { DECK } from "./const";

export interface Zone { set: SetKind; tunnel: boolean; bridge: boolean; town: boolean; yard: boolean; canyon: boolean; stampede: boolean; storm: boolean }
export type OverKind = "gantry" | "spout" | "beam";

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/** a ring of instances of one model, oldest reused first */
class Pool {
  mesh: THREE.InstancedMesh; next = 0; W: Float64Array;
  constructor(geo: G, mat: THREE.Material, public cap: number, cast = false, recv = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.frustumCulled = false; this.mesh.castShadow = cast; this.mesh.receiveShadow = recv;
    this.W = new Float64Array(cap).fill(-1e9);
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, HIDE);
  }
  add(x: number, y: number, W: number, ry = 0, s = 1, sy = s, sz = s, rx = 0, rz = 0) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    q.setFromEuler(e.set(rx, ry, rz));
    m4.compose(p3.set(x, y, W), q, s3.set(s, sy, sz));
    this.mesh.setMatrixAt(i, m4); this.W[i] = W;
    this.mesh.instanceMatrix.needsUpdate = true;
    return i;
  }
  move(i: number, x: number, y: number, W: number, ry = 0, s = 1, rx = 0, rz = 0) {
    q.setFromEuler(e.set(rx, ry, rz)); m4.compose(p3.set(x, y, W), q, s3.set(s, s, s));
    this.mesh.setMatrixAt(i, m4); this.W[i] = W; this.mesh.instanceMatrix.needsUpdate = true;
  }
  hide(i: number) { this.mesh.setMatrixAt(i, HIDE); this.W[i] = -1e9; this.mesh.instanceMatrix.needsUpdate = true; }
  clear() { for (let i = 0; i < this.cap; i++) this.mesh.setMatrixAt(i, HIDE); this.W.fill(-1e9); this.next = 0; this.mesh.instanceMatrix.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

const SKY_VS = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunC; uniform vec3 sunD; varying vec3 vP;
void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(low, mid, smoothstep(-0.05, 0.08, h));
 float s = max(dot(vP, sunD), 0.0); c += sunC * (pow(s, 600.0) * 2.2 + pow(s, 12.0) * 0.28); gl_FragColor = vec4(c, 1.0); }`;
const GROUND_FS_HEAD = `uniform vec4 uGorge[3]; varying vec3 vWorldG;`;

export class World {
  group = new THREE.Group();
  region!: Region;
  private regionB: Region | null = null;
  private scene: THREE.Scene;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points; private clouds: THREE.Points; private weather: THREE.Points;
  private wPos: Float32Array; private wVel: Float32Array; private wKind = "clear";
  hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight;
  private ground: THREE.Mesh; private groundMat: THREE.MeshStandardMaterial; private gorgeU: THREE.Vector4[]; private groundOdo = { value: 0 };
  private river: THREE.Mesh;
  private matRock: THREE.MeshStandardMaterial; private matProp: THREE.MeshStandardMaterial; private matGlow: THREE.MeshBasicMaterial;
  private pools: Record<string, Pool[]> = {};
  private over: Record<OverKind, Pool>;
  private bison: { slot: number; x: number; W: number; ph: number; v: number }[] = [];
  /** how far ahead each kind of thing has been laid */
  private laid = { track: 0, prop: 0, land: 0, post: 0, set: 0, wall: 0, arch: 0, bison: 0 };
  /** the sky shown now, eased towards the target */
  private cur: Sky; private tgt: Sky; private dark = 0; private flash = 0;
  private gorges: [number, number][] = [];
  private tex: { ground: THREE.Texture; puff: THREE.Texture; spark: THREE.Texture; strata: THREE.Texture; grain: THREE.Texture };
  private quality: "low" | "medium" | "high";

  constructor(scene: THREE.Scene, quality: "low" | "medium" | "high", shadows: boolean) {
    this.scene = scene; this.quality = quality;
    scene.add(this.group);
    this.tex = { ground: groundTex(), puff: puffTex(), spark: sparkTex(), strata: strataTex(), grain: grainTex() };
    this.cur = { ...regionOf("mesa").skies.morning }; this.tgt = this.cur;
    // the sky
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0.3, 0.5, 0.8).normalize() } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    scene.add(this.sky);
    // stars
    const sp = new Float32Array(900 * 3), R = rnd(4);
    for (let i = 0; i < 900; i++) { const a = R() * Math.PI * 2, h = 0.08 + R() * 0.9, r = 850; sp[i * 3] = Math.cos(a) * r * Math.sqrt(1 - h * h); sp[i * 3 + 1] = h * r; sp[i * 3 + 2] = Math.sin(a) * r * Math.sqrt(1 - h * h); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ map: this.tex.spark, size: 7, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, color: 0xffffff, opacity: 0 }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; scene.add(this.stars);
    // clouds: soft puffs far out
    const cp = new Float32Array(160 * 3);
    for (let i = 0; i < 40; i++) { const a = R() * Math.PI * 2, r = 380 + R() * 260, y = 90 + R() * 80; for (let k = 0; k < 4; k++) { const j = (i * 4 + k) * 3; cp[j] = Math.cos(a) * r + (R() - 0.5) * 50; cp[j + 1] = y + (R() - 0.5) * 12; cp[j + 2] = Math.sin(a) * r + (R() - 0.5) * 50; } }
    const cg = new THREE.BufferGeometry(); cg.setAttribute("position", new THREE.BufferAttribute(cp, 3));
    this.clouds = new THREE.Points(cg, new THREE.PointsMaterial({ map: this.tex.puff, size: 120, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.85, fog: false }));
    this.clouds.frustumCulled = false; this.clouds.renderOrder = -8; scene.add(this.clouds);
    // the weather around the camera
    const WN = quality === "low" ? 220 : 420;
    this.wPos = new Float32Array(WN * 3); this.wVel = new Float32Array(WN * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(this.wPos, 3));
    this.weather = new THREE.Points(wg, new THREE.PointsMaterial({ map: this.tex.spark, size: 0.25, transparent: true, depthWrite: false, opacity: 0.8 }));
    this.weather.frustumCulled = false; scene.add(this.weather);
    // light
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a6a4a, 0.9);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = shadows;
    if (shadows) {
      this.sun.shadow.mapSize.set(quality === "high" ? 2048 : 1024, quality === "high" ? 2048 : 1024);
      const c = this.sun.shadow.camera; c.left = -18; c.right = 18; c.top = 22; c.bottom = -14; c.near = 1; c.far = 120;
      this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    }
    scene.add(this.hemi, this.sun, this.sun.target);
    // the ground: follows the camera; its texture slides with the world; gorges are cut out of it
    this.gorgeU = [new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, -1, 0, 0)];
    this.tex.ground.repeat.set(1, 1);
    this.groundMat = new THREE.MeshStandardMaterial({ map: this.tex.ground, roughness: 0.95, metalness: 0 });
    this.groundMat.onBeforeCompile = (sh) => {
      sh.uniforms.uGorge = { value: this.gorgeU }; sh.uniforms.uOdo = this.groundOdo;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWorldG;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWorldG = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uOdo;").replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\nvec4 gwp = modelMatrix * vec4(position, 1.0);\nvMapUv = vec2(gwp.x, gwp.z + uOdo) * 0.125;\n#endif");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + GROUND_FS_HEAD).replace("void main() {", "void main() {\n for (int i = 0; i < 3; i++) { vec4 g = uGorge[i]; if (vWorldG.z > g.x && vWorldG.z < g.y && abs(vWorldG.x) < g.z) discard; }");
    };
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2), this.groundMat);
    this.ground.receiveShadow = shadows; this.ground.renderOrder = -5;
    scene.add(this.ground);
    this.river = new THREE.Mesh(new THREE.PlaneGeometry(60, 1, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a8ac8, roughness: 0.25, metalness: 0.1, emissive: 0x0a2a4a }));
    this.river.visible = false; scene.add(this.river);
    // materials for the scenery
    this.matRock = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: this.tex.strata, roughness: 0.92, metalness: 0 }), 0.06);
    this.matProp = worldUV(new THREE.MeshStandardMaterial({ vertexColors: true, map: this.tex.grain, roughness: 0.8, metalness: 0.02 }), 0.35);
    this.matGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    // the overhead hazards (built once; they're the same everywhere)
    this.over = lowPoly(() => ({
      gantry: new Pool(gantryGeo(DECK), this.matProp, 6, true),
      spout: new Pool(towerGeo(DECK), this.matProp, 6, true),
      beam: new Pool(beamGeo(DECK), this.matProp, 8, true),
    }));
    for (const p of Object.values(this.over)) this.group.add(p.mesh);
  }

  // ---------------------------------------------------------------- region and light
  /** build the region's models (and a second region's, for remix legs) */
  setRegion(id: RegionId, second: RegionId | null = null) {
    if (this.region?.id === id && (this.regionB?.id ?? null) === second) return;
    for (const list of Object.values(this.pools)) for (const p of list) { this.group.remove(p.mesh); p.dispose(); }
    this.pools = {};
    this.region = regionOf(id); this.regionB = second ? regionOf(second) : null;
    const r = this.region, low = this.quality === "low";
    const mk = (key: string, geos: G[], mat: THREE.Material, cap: number, cast = false) => { this.pools[key] = geos.map((g) => { const p = new Pool(g, mat, cap, cast); this.group.add(p.mesh); return p; }); };
    // (models drawn by the dozen use the low-detail round parts; the big landforms keep theirs)
    mk("track", lowPoly(() => [trackGeo(r)]), this.matProp, 260);
    mk("land", [0, 1, 2, 3].map((k) => landformGeo(k < 2 ? r.landform : r.landform2, r, 100 + k)), this.matRock, low ? 10 : 14);
    mk("arch", [archGeo(r, 7, 34), archGeo(r, 9, 40)], this.matRock, 3);
    const kinds = [...new Set(r.props)];
    mk("prop", lowPoly(() => kinds.map((k, i) => propGeo(k, r, 200 + i))), this.matProp, low ? 36 : 56);
    mk("wall", [0, 1, 2].map((k) => { const g = rock(1, r.rock, r.rock2, 300 + k, 1.6, 2); g.scale(9, 16, 7); return g; }), this.matRock, 44);
    mk("cliff", [0, 1].map((k) => { const g = rock(1, r.rock2, r.rock, 400 + k, 2.2, 2); g.scale(9, 26, 8); g.translate(0, -26, 0); return g; }), this.matRock, 60);
    mk("post", lowPoly(() => [propGeo("post", r, 9)]), this.matProp, 16);
    mk("tunnel", lowPoly(() => [tunnelGeo(r, 1), tunnelGeo(r, 2)]), this.matRock, 60);
    mk("trestle", lowPoly(() => [trestleGeo()]), this.matProp, 70);
    mk("building", lowPoly(() => [0, 1, 2, 3, 4, 5].map((i) => buildingGeo(i, r))), this.matProp, 8);
    mk("platform", lowPoly(() => [platformGeo()]), this.matProp, 5);
    mk("crane", lowPoly(() => [yardCraneGeo()]), this.matProp, 6);
    mk("bison", lowPoly(() => [bisonGeo(r)]), this.matProp, 14, true);
    mk("lamp", [new THREE.SphereGeometry(0.16, 8, 6).toNonIndexed()].map((g) => { const c = new Float32Array(g.attributes.position.count * 3).fill(1); c.forEach((_, i) => { c[i] = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.82 : 0.45; }); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; }), this.matGlow, 60);
    if (this.regionB) { const b = this.regionB; mk("landB", [0, 1].map((k) => landformGeo(k === 0 ? b.landform : b.landform2, b, 500 + k)), this.matRock, 10); mk("propB", lowPoly(() => [...new Set(b.props)].map((k, i) => propGeo(k, b, 600 + i))), this.matProp, 40); }
    this.groundMat.color.set(r.ground);
    this.hemi.groundColor.set(r.ground2);
    this.laid = { track: 0, prop: 0, land: 0, post: 0, set: 0, wall: 0, arch: 0, bison: 0 };
    this.bison = [];
    this.wKind = "";
  }
  /** the leg's sky (eased in over a few seconds) */
  setTime(t: TimeOfDay, region: RegionId = this.region.id, now = false) {
    this.tgt = regionOf(region).skies[t];
    if (now) this.cur = { ...this.tgt };
  }
  /** forget everything laid (a new train: the odometer starts again) */
  reset() {
    for (const list of Object.values(this.pools)) for (const p of list) p.clear();
    for (const p of Object.values(this.over)) p.clear();
    this.laid = { track: -60, prop: -60, land: -200, post: -60, set: -60, wall: -60, arch: 120, bison: 0 };
    this.bison = []; this.gorges = [];
  }
  flashLightning() { this.flash = 1; }

  // ---------------------------------------------------------------- overhead hazards
  addOver(kind: OverKind, W: number) { return this.over[kind].add(0, 0, W); }
  hideOver(kind: OverKind, slot: number) { this.over[kind].hide(slot); }

  // ---------------------------------------------------------------- per frame
  /**
   * lay the world ahead and light it.
   * @param Wp the player's world position, @param odo the train's odometer, @param zone what the line is doing at a
   * world position, @param cam the camera (sky, weather and ground follow it)
   */
  update(dt: number, t: number, Wp: number, odo: number, zone: (W: number) => Zone, cam: THREE.Camera, trainV: number) {
    this.group.position.z = -odo;
    const ahead = Wp + (this.quality === "low" ? 420 : 520);
    const r = this.region, R = Math.random;
    // the main line and the side tracks
    while (this.laid.track < ahead) {
      const W = (this.laid.track += 6), z = zone(W);
      this.pools.track[0].add(0, 0, W);
      if (!z.bridge && !z.tunnel) { this.pools.track[0].add(7.6, 0, W); if (!z.town) this.pools.track[0].add(-7.6, 0, W); }
      if (z.bridge) { this.pools.trestle[0].add(0, 0, W); if (mod(Math.floor(W / 6), 2) === 0) { this.pools.cliff[mod(Math.floor(W), 2)].add(30 + R() * 4, 0, W, R() * 6, 1, 1.1, 1); this.pools.cliff[mod(Math.floor(W + 1), 2)].add(-30 - R() * 4, 0, W, R() * 6, 1, 1.1, 1); } }
      if (z.tunnel) { this.pools.tunnel[mod(Math.floor(W / 6), 2)].add(0, 0, W); if (mod(Math.floor(W / 6), 3) === 0) { this.pools.lamp[0].add(5.2, 6.15, W + 0.3); this.pools.lamp[0].add(-5.2, 6.15, W + 0.3); } }
    }
    // gorges under the bridges: cut out of the ground, river below
    this.trackGorges(Wp, zone);
    // telegraph posts
    while (this.laid.post < ahead) { const W = (this.laid.post += 40 + R() * 6), z = zone(W); if (!z.tunnel && !z.bridge && !z.town) this.pools.post[0].add(11, 0, W, Math.PI / 2); }
    // canyon walls close by
    while (this.laid.wall < ahead) {
      const W = (this.laid.wall += 7 + R() * 4), z = zone(W);
      if (z.canyon) for (const s of [-1, 1]) this.pools.wall[Math.floor(R() * 3)].add(s * (15 + R() * 5), -2, W, R() * 6, 0.9 + R() * 0.5, 0.8 + R() * 0.9, 1);
    }
    // small things by the line
    while (this.laid.prop < ahead) {
      const W = (this.laid.prop += 7 + R() * 9), z = zone(W);
      if (z.tunnel || z.bridge) continue;
      const B = !!this.regionB && mod(Math.floor(W / 400), 2) === 1;
      const list = B ? this.pools.propB : this.pools.prop;
      for (const s of [-1, 1]) {
        if (R() < 0.25) continue;
        const near = z.town || z.canyon ? 22 + R() * 20 : 10.5 + R() * 34;
        list[Math.floor(R() * list.length)].add(s * near, 0, W + R() * 6, R() * 6, 0.8 + R() * 0.6);
      }
    }
    // the big landforms out on the horizon, and an arch over the line now and then
    while (this.laid.land < ahead + 300) {
      const W = (this.laid.land += 45 + R() * 50), z = zone(W);
      if (z.tunnel) continue;
      const B = !!this.regionB && mod(Math.floor(W / 400), 2) === 1;
      const list = B ? this.pools.landB : this.pools.land;
      const s = R() < 0.5 ? -1 : 1;
      const far = z.bridge ? 70 + R() * 120 : 60 + R() * 170;
      list[Math.floor(R() * list.length)].add(s * far, z.bridge ? -46 : -1, W, R() * 6, 0.8 + R() * 0.6);
    }
    while (this.laid.arch < ahead) {
      const W = (this.laid.arch += 280 + R() * 320), z = zone(W);
      if ((r.landform === "arches" || r.landform2 === "arches" || r.landform === "caves") && !z.tunnel && !z.bridge && !z.town && !z.yard) this.pools.arch[Math.floor(R() * 2)].add(0, -2, W, 0, 1);
    }
    // the set pieces
    while (this.laid.set < ahead) {
      const W = (this.laid.set += 14), z = zone(W);
      if (z.town) {
        if (R() < 0.8) this.pools.building[Math.floor(R() * 6)].add(18 + R() * 4, 0, W, Math.PI, 1);
        if (mod(Math.floor(W / 14), 3) === 0 && R() < 0.7) this.pools.building[Math.floor(R() * 6)].add(-20 - R() * 4, 0, W, 0, 1);
        if (mod(Math.floor(W / 14), 4) === 0) this.pools.platform[0].add(-5.4, 0, W);
      }
      if (z.yard && mod(Math.floor(W / 14), 4) === 0) this.pools.crane[0].add(0, 0, W);
      if (z.stampede && this.bison.length < 14 && R() < 0.6) {
        const side = R() < 0.5 ? -1 : 1;
        const slot = this.pools.bison[0].add(side * (11 + R() * 7), 0, W);
        this.bison.push({ slot, x: side * (11 + R() * 7), W, ph: R() * 6, v: trainV * (0.9 + R() * 0.12) });
      }
    }
    // the bison gallop along beside the train
    for (let i = this.bison.length - 1; i >= 0; i--) {
      const b = this.bison[i];
      b.W += b.v * dt; b.ph += dt * 9;
      if (b.W < Wp - 80) { this.pools.bison[0].hide(b.slot); this.bison.splice(i, 1); continue; }
      this.pools.bison[0].move(b.slot, b.x, Math.abs(Math.sin(b.ph)) * 0.6, b.W, 0, 1, Math.sin(b.ph) * 0.12);
    }
    this.light(dt, t, Wp, zone, cam);
  }

  private trackGorges(Wp: number, zone: (W: number) => Zone) {
    // find up to three bridge stretches near the player and pass them to the ground shader (in render space)
    let n = 0, inG = false, g0 = 0;
    for (let W = Wp - 120; W < Wp + 560 && n < 3; W += 6) {
      const b = zone(W).bridge;
      if (b && !inG) { inG = true; g0 = W; }
      if ((!b || W + 6 >= Wp + 560) && inG) { inG = false; this.gorges[n] = [g0 - 3, W + 3]; n++; }
    }
    this.gorges.length = n;
    const odo = -this.group.position.z;
    for (let i = 0; i < 3; i++) {
      const g = this.gorges[i];
      if (g) this.gorgeU[i].set(g[0] - odo, g[1] - odo, 27, 0); else this.gorgeU[i].set(0, -1, 0, 0);
    }
    if (n) { const g = this.gorges[0]; this.river.visible = true; this.river.scale.set(1, 1, g[1] - g[0] + 40); this.river.position.set(0, -44, (g[0] + g[1]) / 2 - odo); }
    else this.river.visible = false;
  }

  private light(dt: number, t: number, Wp: number, zone: (W: number) => Zone, cam: THREE.Camera) {
    const k = Math.min(1, dt * 0.35), c = this.cur, g = this.tgt;
    // ease every colour of the sky towards the target
    for (const key of ["top", "mid", "low", "sun", "fog"] as const) { const a = tmpC.set(c[key]), b = tmpC2.set(g[key]); a.lerp(b, k); c[key] = "#" + a.getHexString(); }
    c.light += (g.light - c.light) * k; c.amb += (g.amb - c.amb) * k;
    const z = zone(Wp);
    const darkT = z.tunnel ? 0.72 : z.storm ? 0.45 : 0;
    this.dark += (darkT - this.dark) * Math.min(1, dt * (z.tunnel ? 3 : 1));
    this.flash = Math.max(0, this.flash - dt * 3);
    const d = this.dark, f = this.flash;
    (this.skyU.top.value as THREE.Color).set(c.top).multiplyScalar(1 - d * 0.55 + f * 0.6);
    (this.skyU.mid.value as THREE.Color).set(c.mid).multiplyScalar(1 - d * 0.5 + f * 0.6);
    (this.skyU.low.value as THREE.Color).set(c.low).multiplyScalar(1 - d * 0.45 + f * 0.6);
    (this.skyU.sunC.value as THREE.Color).set(c.sun).multiplyScalar(1 - d);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(c.fog).multiplyScalar(1 - d * 0.75 + f * 0.5);
    fog.near = z.tunnel ? 12 : 60; fog.far = z.tunnel ? 150 : this.quality === "low" ? 420 : 520;
    this.hemi.color.set(c.top).lerp(tmpC.set("#ffffff"), 0.55);
    this.hemi.intensity = c.amb * (1 - d * 0.45) + f * 1.2 + (z.tunnel ? 0.25 : 0);
    this.sun.color.set(c.sun);
    this.sun.intensity = c.light * (1 - d * 0.85) + f;
    const night = c.light < 1.3 ? 1 - (c.light - 0.85) / 0.45 : 0;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.min(1, Math.max(0, night)) * (1 - d);
    (this.clouds.material as THREE.PointsMaterial).color.set(c.low).lerp(tmpC.set("#ffffff"), 0.5).multiplyScalar(1 - d * 0.6);
    // the sun sits low ahead-left in the morning, high at noon, low at dusk, the moon at night
    const sd = this.skyU.sunD.value as THREE.Vector3;
    sd.set(0.45, 0.18 + c.light * 0.12, 0.7).normalize();
    // follow the camera
    const cp = cam.position;
    this.sky.position.copy(cp); this.stars.position.copy(cp); this.clouds.position.set(cp.x, 0, cp.z);
    this.ground.position.set(cp.x, 0, cp.z);
    this.groundOdo.value = (-this.group.position.z) % 8;
    this.sun.position.set(cp.x + sd.x * 60, cp.y + sd.y * 60, cp.z + sd.z * 60);
    this.sun.target.position.set(cp.x, cp.y - 3, cp.z + 8);
    // weather
    this.weatherTick(dt, t, z, cam);
  }

  private weatherTick(dt: number, t: number, z: Zone, cam: THREE.Camera) {
    const r = this.region;
    const want = z.tunnel ? (r.id === "crystal" ? "sparkle" : "dust") : z.storm ? "rain" : r.weather[0];
    const P = this.wPos, n = P.length / 3, cp = cam.position, V = this.wVel;
    const mat = this.weather.material as THREE.PointsMaterial;
    if (want !== this.wKind) {
      this.wKind = want;
      const cfg: Record<string, [string, number, number]> = { clear: ["#FFFFFF", 0.0, 0.1], dust: ["#E8C8A0", 0.35, 0.5], snow: ["#FFFFFF", 0.9, 0.35], rain: ["#A8C8F0", 0.75, 0.16], storm: ["#A8C8F0", 0.75, 0.16], fireflies: ["#D8FF7A", 1, 0.32], embers: ["#FF8A3A", 1, 0.26], sparkle: ["#FFF0FF", 0.9, 0.3], stars: ["#E8F0FF", 0.7, 0.22] };
      const [col, op, size] = cfg[want] ?? cfg.clear;
      mat.color.set(col); mat.opacity = op; mat.size = size;
      for (let i = 0; i < n; i++) this.spawnW(i, cp, true);
    }
    if (mat.opacity <= 0.01) return;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      if (this.wKind === "fireflies" || this.wKind === "sparkle") { P[j] += Math.sin(t * 2 + i) * dt * 0.6; P[j + 1] += Math.cos(t * 1.7 + i) * dt * 0.4; }
      if (P[j + 1] < cp.y - 8 || P[j + 1] > cp.y + 16 || P[j + 2] < cp.z - 12 || Math.abs(P[j] - cp.x) > 30) this.spawnW(i, cp, false);
    }
    (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  private spawnW(i: number, cp: THREE.Vector3, any: boolean) {
    const P = this.wPos, V = this.wVel, j = i * 3, R = Math.random, k = this.wKind;
    P[j] = cp.x + (R() - 0.5) * 50; P[j + 2] = cp.z + (any ? R() * 70 - 8 : 40 + R() * 30);
    P[j + 1] = cp.y + (k === "rain" || k === "snow" ? 6 + R() * 10 : (R() - 0.3) * 12);
    const fall = k === "rain" ? -22 : k === "snow" ? -2.2 : k === "embers" ? 1.6 : k === "dust" ? -0.2 : 0.1;
    V[j] = k === "dust" ? -3 - R() * 3 : (R() - 0.5) * 0.6; V[j + 1] = fall * (0.8 + R() * 0.4); V[j + 2] = -14 - R() * 6;
  }

  dispose() {
    for (const list of Object.values(this.pools)) for (const p of list) p.dispose();
    for (const p of Object.values(this.over)) p.dispose();
    for (const m of [this.sky, this.ground, this.river]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    for (const pts of [this.stars, this.clouds, this.weather]) { pts.geometry.dispose(); (pts.material as THREE.Material).dispose(); }
    for (const t of Object.values(this.tex)) t.dispose();
    this.matRock.dispose(); this.matProp.dispose(); this.matGlow.dispose(); this.groundMat.dispose();
    this.scene.remove(this.group, this.sky, this.stars, this.clouds, this.weather, this.ground, this.river, this.hemi, this.sun, this.sun.target);
  }
}
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const mod = (a: number, n: number) => ((a % n) + n) % n;
