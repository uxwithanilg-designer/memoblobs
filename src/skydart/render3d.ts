// Skydart — the 3D renderer. The land comes from scenery.ts, built once per stage; this draws what flies and what's in
// the way: the paper planes (yours and the rivals', folded and striped, banking into turns, with ribbon trails off the
// wingtips, a glow when boosting, a shadow on the ground below and name tags over the rivals), the obstacles in the
// world's style (pillars, walls with a hole to thread, beams, turning windmills, sliding blocks, falling rocks,
// geysers and lava jets, lightning, birds, balloons, drones), the glints, clocks, gusts and hearts, the rings and
// slalom gates, the wind streams and updrafts, the finish arch, the Origami Dragon with its runes and fireballs, the
// storm wall, sparks, paper scraps and speed lines.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, pixelRatioFor, type Quality } from "@/lib/perf";
import { checkerTex, disposeArt, flagTex, glowTex, iconTex, paperTex, puffTex, ringTex, runeTex, scaleTex, shadowTex, streakTex, tagTex } from "./art";
import type { Aim, SdCam } from "./camera";
import { clamp, hash, mix, shade } from "./core";
import { DS, sampleAt, type Obs } from "./course";
import type { Flight, Plane } from "./flight";
import { barGeo, birdGeo, colGeo, dragonGeo, floatGeo, planeGeo, postGeo, rockGeo, spinGeo } from "./models";
import { buildLand, frameAt, worldAt, type Frame, type Land } from "./scenery";
import { WORLDS, type World } from "./worlds";

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const _F = new THREE.Vector3(), _U = new THREE.Vector3(), _R = new THREE.Vector3(), _basis = new THREE.Matrix4();
const fr: Frame = { x: 0, y: 0, z: 0, yaw: 0, W: 0, F: 0, C: 0 };
const VIEW = 560;

class Trail {
  readonly mesh: THREE.Mesh; private pts: THREE.Vector3[] = []; private geo: THREE.BufferGeometry; private pos: Float32Array; private col: Float32Array;
  private base = new THREE.Color();
  constructor(readonly n: number, col: string, readonly width: number, op = 1) {
    this.pos = new Float32Array(n * 2 * 3); this.col = new Float32Array(n * 2 * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.base.set(col);
  }
  reset() { this.pts.length = 0; }
  push(p: THREE.Vector3) { const last = this.pts[0]; if (last && last.distanceToSquared(p) < 0.04) { last.copy(p); return; } this.pts.unshift(p.clone()); if (this.pts.length > this.n) this.pts.pop(); }
  update(camPos: THREE.Vector3, k = 1) {
    const P = this.pts, n = P.length;
    for (let i = 0; i < this.n; i++) {
      const p = P[Math.min(i, n - 1)] ?? camPos;
      const q = P[Math.min(i + 1, n - 1)] ?? p;
      _v.subVectors(p, q); if (_v.lengthSq() < 1e-6) _v.set(0, 0, 1);
      _v2.subVectors(camPos, p);
      _v3.crossVectors(_v, _v2).normalize();
      // thin out and fade where the trail comes close to the camera, so it never smears across the screen
      const near = Math.min(1, Math.max(0, (_v2.length() - 2.5) / 6));
      const t = i / (this.n - 1), w = this.width * (1 - t) * (i < n ? 1 : 0) * (0.4 + 0.6 * near);
      this.pos.set([p.x + _v3.x * w, p.y + _v3.y * w, p.z + _v3.z * w, p.x - _v3.x * w, p.y - _v3.y * w, p.z - _v3.z * w], i * 6);
      const a = (1 - t) * (1 - t) * k * near;
      for (let j = 0; j < 2; j++) { this.col[i * 6 + j * 3] = this.base.r * a; this.col[i * 6 + j * 3 + 1] = this.base.g * a; this.col[i * 6 + j * 3 + 2] = this.base.b * a; }
    }
    (this.geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

interface PlaneView { p: Plane; root: THREE.Group; mesh: THREE.Mesh; mat: THREE.Material; tips: [THREE.Vector3, THREE.Vector3]; trails: [Trail, Trail]; glow: THREE.Sprite; shadow: THREE.Mesh; tag: THREE.Sprite | null; pos: THREE.Vector3; fwd: THREE.Vector3; blink: number }
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; c: THREE.Color; g: number }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; wx: number; wy: number; life: number; c: THREE.Color }
interface SpinView { o: Obs; g: THREE.Group; rotor: THREE.Group }
interface BurstView { o: Obs; col: THREE.Mesh; base: THREE.Sprite; mat: THREE.MeshBasicMaterial }
interface WallView { o: Obs; mesh: THREE.Mesh; ring: THREE.Mesh; faded: boolean }

class Pool {
  mesh: THREE.InstancedMesh; n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number, colors = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false;
    if (colors) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, c?: THREE.Color) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, m); if (c && this.mesh.instanceColor) this.mesh.setColorAt(this.n, c); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
const M = (x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => { _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); return _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)); };

export class SD3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(66, 1, 0.25, 1500);
  readonly q: Quality;
  private gov: FrameGovernor; private basePr = 1;
  private composer: EffectComposer | null = null;
  private w = 1; private h = 1;
  private W!: World; private P!: World;
  private f!: Flight;
  private time = 0;
  private land: Land | null = null;
  private hemi = new THREE.HemisphereLight("#ffffff", "#444444", 1.0);
  private sun = new THREE.DirectionalLight("#ffffff", 1.6);
  private planes: PlaneView[] = [];
  private stage = new THREE.Group();
  private disposables: { dispose: () => void }[] = [];
  private colPools: { skin: string; pool: Pool; list: Obs[]; dyn: boolean }[] = [];
  private barPool: Pool | null = null; private bars: Obs[] = [];
  private walls: WallView[] = []; private wallSolid: THREE.MeshLambertMaterial | null = null; private wallFade: THREE.MeshLambertMaterial | null = null;
  private spins: SpinView[] = [];
  private bursts: BurstView[] = [];
  private rocks: Pool | null = null; private drops: Obs[] = [];
  private warn: Pool;
  private bolts: Obs[] = []; private boltMesh: THREE.Mesh; private boltT = 9; private boltAt = new THREE.Vector3();
  private birdBody: Pool | null = null; private birdWing: Pool | null = null; private birds: Obs[] = [];
  private floats: Pool | null = null; private floatList: Obs[] = [];
  private glints: Pool; private glintGlow: THREE.Points; private glintPos: Float32Array;
  private icons: THREE.Sprite[] = [];
  private rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; glow: THREE.Sprite }[] = [];
  private gotRing = new Map<number, number>();
  private gates: { g: THREE.Group; mats: THREE.MeshBasicMaterial[] }[] = [];
  private windTex: THREE.Texture | null = null; private draftTex: THREE.Texture | null = null;
  private finish: THREE.Group | null = null;
  private dragon: { head: THREE.Mesh; segs: THREE.InstancedMesh; tail: THREE.Mesh; mats: THREE.MeshLambertMaterial[]; eyes: THREE.Sprite[]; hist: THREE.Vector3[]; fall: number; vy: number } | null = null;
  private fires: THREE.Sprite[] = []; private runes: { g: THREE.Group; ring: THREE.Mesh; disc: THREE.Mesh }[] = [];
  private storm: THREE.Group | null = null; private stormMats: THREE.MeshBasicMaterial[] = [];
  private sparks: Spark[] = []; private sparkPts: THREE.Points; private sparkPos: Float32Array; private sparkCol: Float32Array;
  private bits: Bit[] = []; private bitPool: Pool;
  private puffs: Spark[] = []; private puffPts: THREE.Points; private puffPos: Float32Array; private puffCol: Float32Array;
  private speed: Pool; private speedK = 0;
  private hidden = new Set<string>();
  /** name tags over the rivals (off for key art) */
  tags = true;
  /** what the camera follows: your plane, the dragon, or a point */
  focus: "me" | "dragon" = "me";
  readonly shipPos = new THREE.Vector3();
  /** where the chase camera hangs: it follows your plane across and up a moment behind, so a turn
   * shows as the plane sliding across the screen instead of the whole world swinging round it */
  private camU = 0; private camH = 0; private camSet = false;
  readonly shipT = new THREE.Vector3(0, 0, 1);

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    this.scene.add(this.hemi, this.sun, this.sun.target, this.stage);
    const add = <M extends THREE.Material & { color: THREE.Color }>(x: M, c = "#ffffff", op = 1): M => { x.color.set(c); x.transparent = true; x.opacity = op; x.depthWrite = false; x.blending = THREE.AdditiveBlending; return x; };
    // glints: spinning gems + glows
    this.glints = new Pool(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 260, true);
    this.glintPos = new Float32Array(260 * 3);
    const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.BufferAttribute(this.glintPos, 3));
    this.glintGlow = new THREE.Points(gg, add(new THREE.PointsMaterial({ map: glowTex(), size: 2.6, sizeAttenuation: true }), "#ffd23a", 0.8));
    this.glintGlow.frustumCulled = false;
    this.scene.add(this.glints.mesh, this.glintGlow);
    for (let i = 0; i < 18; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sp.visible = false; this.icons.push(sp); this.scene.add(sp); }
    // rings
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: "#ffd23a", transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 6, 40), mat); mesh.visible = false;
      const glow = new THREE.Sprite(add(new THREE.SpriteMaterial({ map: ringTex() }), "#ffd23a", 0.5)); glow.visible = false;
      this.rings.push({ mesh, mat, glow }); this.scene.add(mesh, glow);
    }
    // slalom gates: two flagged poles and a band between them
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group(); const mats: THREE.MeshBasicMaterial[] = [];
      for (const s of [-1, 1]) {
        const pm = new THREE.MeshBasicMaterial({ color: "#ffffff" }); mats.push(pm);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 14, 6), pm); pole.position.set(s, 0, 0); pole.name = s < 0 ? "L" : "R"; g.add(pole);
        const fm = new THREE.MeshBasicMaterial({ map: flagTex("#3a8aff"), side: THREE.DoubleSide, transparent: true }); mats.push(fm);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), fm); flag.position.set(s, 6.3, 0); flag.name = s < 0 ? "FL" : "FR"; g.add(flag);
      }
      const bm = add(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), "#3a8aff", 0.18) as THREE.MeshBasicMaterial; mats.push(bm);
      const band = new THREE.Mesh(new THREE.PlaneGeometry(1, 14), bm); band.name = "band"; g.add(band);
      g.visible = false; this.gates.push({ g, mats }); this.scene.add(g);
    }
    // warning rings on the ground (falling rocks, lightning)
    this.warn = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), add(new THREE.MeshBasicMaterial({ map: ringTex(), side: THREE.DoubleSide }), "#ff3a3a", 0.9), 24, true);
    this.scene.add(this.warn.mesh);
    // the lightning bolt
    this.boltMesh = new THREE.Mesh(new THREE.BufferGeometry(), add(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), "#e8f0ff", 1));
    this.boltMesh.frustumCulled = false; this.boltMesh.visible = false; this.scene.add(this.boltMesh);
    // fireballs and runes (the dragon)
    for (let i = 0; i < 12; i++) { const sp = new THREE.Sprite(add(new THREE.SpriteMaterial({ map: glowTex() }), "#ff7a2a", 1)); sp.visible = false; sp.scale.set(4, 4, 1); this.fires.push(sp); this.scene.add(sp); }
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 6, 36), new THREE.MeshBasicMaterial({ color: "#c88aff" }));
      const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), add(new THREE.MeshBasicMaterial({ map: runeTex(), side: THREE.DoubleSide }), "#e0b0ff", 0.9));
      g.add(ring, disc); g.visible = false; this.runes.push({ g, ring, disc }); this.scene.add(g);
    }
    // sparks, paper scraps, puffs, speed lines
    this.sparkPos = new Float32Array(500 * 3); this.sparkCol = new Float32Array(500 * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkPts = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTex(), size: 0.7, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.sparkPts.frustumCulled = false; this.scene.add(this.sparkPts);
    this.puffPos = new Float32Array(120 * 3); this.puffCol = new Float32Array(120 * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(this.puffPos, 3)); pg.setAttribute("color", new THREE.BufferAttribute(this.puffCol, 3));
    this.puffPts = new THREE.Points(pg, new THREE.PointsMaterial({ map: puffTex(), size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, vertexColors: true, opacity: 0.8 }));
    this.puffPts.frustumCulled = false; this.scene.add(this.puffPts);
    const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.Float32BufferAttribute([-0.18, 0, -0.12, 0.18, 0, -0.12, 0, 0, 0.2], 3)); tri.computeVertexNormals();
    this.bitPool = new Pool(tri, new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }), 90, true);
    this.scene.add(this.bitPool.mesh);
    this.speed = new Pool(new THREE.PlaneGeometry(0.05, 7).rotateX(Math.PI / 2), add(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), "#ffffff", 0.35), 40);
    this.scene.add(this.speed.mesh);
    if (quality === "high") {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.82));
      this.composer.addPass(new OutputPass());
    }
  }
  get aspect() { return this.w / Math.max(1, this.h); }
  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); this.composer?.setSize(this.w, this.h); }
  resize(w: number, h: number) {
    this.w = Math.max(1, Math.round(w)); this.h = Math.max(1, Math.round(h));
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }

  // ---------------------------------------------------------------- a new stage
  setFlight(f: Flight, myPaint: [string, string, string] | null) {
    this.clearStage();
    this.f = f; this.camSet = false;
    const d = f.def;
    this.W = WORLDS[d.remix ? d.w2 : d.w]; this.P = WORLDS[d.w];
    const W = this.W, P = this.P, c = f.c;
    // light and fog
    this.scene.fog = new THREE.Fog(P.fog, 40, (W.terrain === "cave" ? 300 : 620) / Math.max(0.6, P.fogK));
    this.camera.far = W.terrain === "cave" ? 600 : 1500; this.camera.updateProjectionMatrix();
    const night = P.light === "night", storm = P.light === "storm";
    // night stays a night, but the land must read clearly: a moonlit blue-white sky light and a brighter moon
    this.hemi.color.set(night ? mix(mix(P.sky[1], P.sun, 0.3), "#ffffff", 0.45) : storm ? "#c8d0e0" : mix(P.sky[1], "#ffffff", 0.5));
    this.hemi.groundColor.set(shade(W.floor[1], night ? -0.12 : -0.2));
    this.hemi.intensity = night ? 1.55 : storm ? 1.1 : 1.15;
    this.sun.color.set(P.sun); this.sun.intensity = (night ? 1.0 : storm ? 0.75 : 1.55) * P.sunK;
    this.land = buildLand(c, W, P, this.q, d.seed);
    this.stage.add(this.land.group);
    this.sun.position.copy(this.land.sky.sunDir).multiplyScalar(100);
    this.renderer.toneMappingExposure = night ? 1.25 : storm ? 1.1 : 1.0;
    // planes
    for (const p of f.planes) this.addPlane(p, p.me ? myPaint : null);
    // obstacles
    const objMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const bySkin = new Map<string, { list: Obs[]; dyn: boolean }>();
    for (const o of f.obs) {
      if (o.k === "col" || o.k === "slide") { const key = `${o.skin}:${o.k === "slide" ? 1 : 0}`; if (!bySkin.has(key)) bySkin.set(key, { list: [], dyn: o.k === "slide" }); bySkin.get(key)!.list.push(o); }
      else if (o.k === "bar") this.bars.push(o);
      else if (o.k === "wall") this.addWall(o);
      else if (o.k === "spin") this.addSpin(o);
      else if (o.k === "burst") this.addBurst(o);
      else if (o.k === "drop") this.drops.push(o);
      else if (o.k === "bolt") this.bolts.push(o);
      else if (o.k === "birds") this.birds.push(o);
      else if (o.k === "float") this.floatList.push(o);
    }
    for (const [key, v] of bySkin) {
      const skin = key.split(":")[0];
      const geo = colGeo(skin as Parameters<typeof colGeo>[0], W);
      const pool = new Pool(geo, objMat(), v.list.length);
      this.colPools.push({ skin, pool, list: v.list, dyn: v.dyn });
      this.stage.add(pool.mesh);
      if (!v.dyn) { pool.begin(); for (const o of v.list) pool.add(this.colMatrix(o, o.u)); pool.end(); }
    }
    if (this.bars.length) {
      this.barPool = new Pool(barGeo(W.bar, W), objMat(), this.bars.length);
      this.stage.add(this.barPool.mesh);
      this.barPool.begin(); for (const o of this.bars) this.barPool.add(this.barMatrix(o)); this.barPool.end();
    }
    if (this.drops.length) { this.rocks = new Pool(rockGeo(), objMat(), this.drops.length); this.stage.add(this.rocks.mesh); }
    if (this.birds.length) { const bg = birdGeo(); this.birdBody = new Pool(bg.body, objMat(), this.birds.length); this.birdWing = new Pool(bg.wing, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.birds.length * 2); this.stage.add(this.birdBody.mesh, this.birdWing.mesh); }
    if (this.floatList.length) { this.floats = new Pool(floatGeo(this.floatList[0].skin === "drone" ? "drone" : "balloon"), new THREE.MeshLambertMaterial({ vertexColors: true }), this.floatList.length); this.stage.add(this.floats.mesh); }
    // wind streams and updrafts
    this.buildWinds();
    // the finish arch
    this.buildFinish();
    // the dragon
    if (f.dragon) this.buildDragon(d.bossCol);
    if (f.storm) this.buildStorm();
    (this.glintGlow.material as THREE.PointsMaterial).color.set(W.glint);
    this.sparks.length = 0; this.bits.length = 0; this.puffs.length = 0;
    this.gotRing.clear(); this.hidden.clear();
    this.focus = "me";
  }
  private clearStage() {
    for (const v of this.planes) { this.scene.remove(v.root, v.trails[0].mesh, v.trails[1].mesh, v.glow, v.shadow); if (v.tag) this.scene.remove(v.tag); v.mesh.geometry.dispose(); v.mat.dispose(); v.trails.forEach((t) => t.dispose()); v.glow.material.dispose(); (v.shadow.material as THREE.Material).dispose(); v.shadow.geometry.dispose(); v.tag?.material.dispose(); }
    this.planes = [];
    if (this.land) { this.stage.remove(this.land.group); this.land.dispose(); this.land = null; }
    for (const p of this.colPools) { this.stage.remove(p.pool.mesh); p.pool.dispose(); }
    this.colPools = [];
    for (const p of [this.barPool, this.rocks, this.birdBody, this.birdWing, this.floats]) if (p) { this.stage.remove(p.mesh); p.dispose(); }
    this.barPool = this.rocks = this.birdBody = this.birdWing = this.floats = null;
    this.bars = []; this.drops = []; this.bolts = []; this.birds = []; this.floatList = [];
    const drop = (o: THREE.Object3D) => { this.stage.remove(o); o.traverse((x) => { const me = x as THREE.Mesh; if (me.geometry) me.geometry.dispose(); const mt = me.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mt)) mt.forEach((y) => y.dispose()); else mt?.dispose(); }); };
    for (const w of this.walls) { this.stage.remove(w.mesh, w.ring); w.mesh.geometry.dispose(); w.ring.geometry.dispose(); (w.ring.material as THREE.Material).dispose(); }
    this.walls = [];
    this.wallSolid?.dispose(); this.wallFade?.dispose(); this.wallSolid = this.wallFade = null;
    for (const s of this.spins) drop(s.g);
    this.spins = [];
    for (const b of this.bursts) { drop(b.col); this.stage.remove(b.base); b.base.material.dispose(); }
    this.bursts = [];
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    for (const o of [...this.stage.children]) if (o.userData.stage) drop(o);
    this.finish = null; this.dragon = null; this.storm = null; this.stormMats = [];
    this.windTex?.dispose(); this.draftTex?.dispose(); this.windTex = this.draftTex = null;
  }
  private addPlane(p: Plane, paint: [string, string, string] | null) {
    const g = planeGeo(p.model.fold);
    const col = paint?.[0] ?? p.col, col2 = paint?.[1] ?? p.col2, trail = paint?.[2] ?? p.trail;
    const map = paperTex(col, col2, p.model.fold);
    const mat = this.q === "low" ? new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, flatShading: true });
    const mesh = new THREE.Mesh(g.geo, mat);
    const s = p.me ? 1 : 1.15;
    mesh.scale.setScalar(s);
    const root = new THREE.Group(); root.add(mesh);
    const trails: [Trail, Trail] = [new Trail(p.me ? 20 : 22, trail, p.me ? 0.06 : 0.08, p.me ? 0.6 : 0.85), new Trail(p.me ? 20 : 22, trail, p.me ? 0.06 : 0.08, p.me ? 0.6 : 0.85)];
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: trail, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(2.6, 2.6, 1);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.5 }));
    let tag: THREE.Sprite | null = null;
    if (!p.me) { tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex(p.name, mix(p.col2, "#ffffff", 0.35)), transparent: true, depthWrite: false, depthTest: false })); tag.scale.set(3.2, 0.8, 1); tag.renderOrder = 5; this.scene.add(tag); }
    this.scene.add(root, trails[0].mesh, trails[1].mesh, glow, shadow);
    this.planes.push({ p, root, mesh, mat, tips: [g.tips[0].multiplyScalar(s), g.tips[1].multiplyScalar(s)], trails, glow, shadow, tag, pos: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, 1), blink: 0 });
  }
  private colMatrix(o: Obs, u: number) {
    const c = this.f.c;
    frameAt(c, o.s, fr);
    const x = fr.x - Math.cos(fr.yaw) * u, z = fr.z + Math.sin(fr.yaw) * u;
    const h0 = Math.max(o.h0, -fr.F - 3), h1 = Math.min(o.h1, fr.C + (this.W.terrain === "cave" ? 3 : 40));
    return M(x, fr.y + h0, z, fr.yaw + (o.id % 7), o.r, Math.max(0.5, h1 - h0), o.r);
  }
  private barMatrix(o: Obs) {
    frameAt(this.f.c, o.s, fr);
    return M(fr.x, fr.y + o.h, fr.z, fr.yaw, (fr.W + 8) * 2, o.r, o.r);
  }
  private addWall(o: Obs) {
    const c = this.f.c, W = this.W;
    if (!this.wallSolid) {
      const col = W.terrain === "cave" ? mix(W.rock[1], "#ffffff", 0.15) : mix(W.rock[1], "#fff4e0", 0.35);
      this.wallSolid = new THREE.MeshLambertMaterial({ color: col, flatShading: true, side: THREE.DoubleSide });
      this.wallFade = new THREE.MeshLambertMaterial({ color: col, flatShading: true, side: THREE.DoubleSide, transparent: true, opacity: 0.25, depthWrite: false });
    }
    frameAt(c, o.s, fr);
    const w = fr.W + 6, bot = -fr.F - 4, top = W.terrain === "cave" ? fr.C + 4 : W.terrain === "canyon" ? 46 : W.terrain === "city" ? 26 : 18;
    const sh = new THREE.Shape();
    sh.moveTo(-w, bot); sh.lineTo(w, bot); sh.lineTo(w, top); sh.lineTo(-w, top); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(-o.u, o.h, o.r, 0, Math.PI * 2, true); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: false, curveSegments: 28 });
    geo.translate(0, 0, -0.4);
    const mesh = new THREE.Mesh(geo, this.wallSolid!);
    // the shape is drawn in (−u, h): x = −u maps to the right vector after the yaw turn
    mesh.position.set(fr.x, fr.y, fr.z); mesh.rotation.set(0, fr.yaw, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(o.r, 0.16, 6, 40), new THREE.MeshBasicMaterial({ color: W.glint }));
    worldAt(c, o.s, o.u, o.h, ring.position); ring.rotation.set(0, fr.yaw, 0);
    this.stage.add(mesh, ring);
    this.walls.push({ o, mesh, ring, faded: false });
  }
  private addSpin(o: Obs) {
    const c = this.f.c, W = this.W;
    const g = new THREE.Group(), rotor = new THREE.Group();
    const sg = spinGeo(W.spin);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    for (let b = 0; b < o.n; b++) { const m = new THREE.Mesh(sg.blade, mat); m.scale.set(o.R, o.R, o.R); m.rotation.z = (b / o.n) * Math.PI * 2; rotor.add(m); }
    const hub = new THREE.Mesh(sg.hub, mat); hub.scale.setScalar(Math.max(4, o.R * 0.8)); rotor.add(hub);
    g.add(rotor);
    frameAt(c, o.s, fr);
    const post = new THREE.Mesh(postGeo(W.spin), mat); post.scale.set(1, o.h + fr.F + 2, 1); g.add(post);
    worldAt(c, o.s, o.u, o.h, g.position); g.rotation.set(0, fr.yaw, 0);
    g.userData.stage = true;
    this.stage.add(g);
    this.spins.push({ o, g, rotor });
  }
  private addBurst(o: Obs) {
    const c = this.f.c;
    const col = o.skin === "lava" ? "#ff6a1a" : o.skin === "spores" ? "#b86aff" : "#d8f4ff";
    const mat = new THREE.MeshBasicMaterial({ color: col, map: streakTex(), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.8, o.r * 1.1, 1, 10, 1, true).translate(0, 0.5, 0), mat);
    frameAt(c, o.s, fr);
    worldAt(c, o.s, o.u, -fr.F, m.position);
    m.userData.stage = true;
    const base = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
    base.position.copy(m.position); base.scale.set(5, 5, 1);
    this.stage.add(m, base);
    this.bursts.push({ o, col: m, base, mat });
  }
  private buildWinds() {
    const c = this.f.c;
    if (c.winds.length) {
      const tex = streakTex().clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; this.windTex = tex;
      const pos: number[] = [], uv: number[] = [];
      for (const w of c.winds) {
        for (let k = 0; k < 6; k++) {
          const a0 = (k / 6) * Math.PI * 2;
          let prevL: THREE.Vector3 | null = null, prevR: THREE.Vector3 | null = null, prevS = 0;
          for (let s = w.s0; s <= w.s1; s += 4) {
            const u0 = c.su[Math.min(c.n - 1, Math.round(s / DS))], h0 = c.sh[Math.min(c.n - 1, Math.round(s / DS))];
            const a = a0 + s * 0.035, rr = w.r * 0.85;
            const L = worldAt(c, s, u0 + Math.cos(a) * rr - Math.sin(a) * 0.14, h0 + Math.sin(a) * rr + Math.cos(a) * 0.14, new THREE.Vector3());
            const R = worldAt(c, s, u0 + Math.cos(a) * rr + Math.sin(a) * 0.14, h0 + Math.sin(a) * rr - Math.cos(a) * 0.14, new THREE.Vector3());
            if (prevL && prevR) {
              for (const v of [prevL, L, R, prevL, R, prevR]) pos.push(v.x, v.y, v.z);
              const u1 = prevS / 24, u2 = s / 24;
              uv.push(u1, 0, u2, 0, u2, 1, u1, 0, u2, 1, u1, 1);
            }
            prevL = L; prevR = R; prevS = s;
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: "#c8f4ff", transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.userData.stage = true; m.frustumCulled = false;
      this.stage.add(m);
    }
    if (c.drafts.length) {
      const tex = streakTex().clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1); tex.rotation = Math.PI / 2; this.draftTex = tex;
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: "#fff4c8", transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      for (const d of c.drafts) {
        frameAt(c, d.s, fr);
        const hgt = d.h1 - d.h0 + 6;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * 0.8, hgt, 14, 1, true).translate(0, hgt / 2, 0), mat);
        worldAt(c, d.s, d.u, d.h0, m.position);
        m.userData.stage = true;
        this.stage.add(m);
      }
      this.disposables.push(mat);
    }
  }
  private buildFinish() {
    const c = this.f.c, g = new THREE.Group();
    frameAt(c, c.finish, fr);
    const w = fr.W + 2, top = this.W.terrain === "cave" ? fr.C - 1 : 14;
    const pm = new THREE.MeshLambertMaterial({ color: "#f4f0e8", flatShading: true });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, top + fr.F + 2, 1.2), pm); p.position.set(s * w, (top - fr.F - 2) / 2, 0); g.add(p); }
    const ct = checkerTex().clone(); ct.needsUpdate = true; ct.repeat.set(Math.round(w / 2), 1);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 1.2, 2.2, 0.4), new THREE.MeshBasicMaterial({ map: ct }));
    banner.position.set(0, top, 0); g.add(banner);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, top + fr.F), new THREE.MeshBasicMaterial({ color: this.W.glint, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    glow.position.set(0, (top - fr.F) / 2, 0); g.add(glow);
    g.position.set(fr.x, fr.y, fr.z); g.rotation.set(0, fr.yaw, 0);
    g.userData.stage = true; this.disposables.push(ct);
    this.stage.add(g); this.finish = g;
  }
  private buildDragon(col: [string, string]) {
    const dg = dragonGeo(col[0], col[1]);
    const mk = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, map: scaleTex("#ffffff", "#e8e8e8"), emissive: "#000000" });
    const mats = [mk(), mk(), mk()];
    const head = new THREE.Mesh(dg.head, mats[0]), tail = new THREE.Mesh(dg.tail, mats[2]);
    const segs = new THREE.InstancedMesh(dg.seg, mats[1], 16); segs.frustumCulled = false;
    const eyes: THREE.Sprite[] = [];
    for (const s of [-1, 1]) { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#fff04a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); e.position.set(s * 0.55, 0.25, 1.0); e.scale.set(0.9, 0.9, 1); head.add(e); eyes.push(e); }
    const S = 2.2;
    head.scale.setScalar(S); tail.scale.setScalar(S);
    head.userData.stage = true; tail.userData.stage = true; segs.userData.stage = true;
    this.stage.add(head, segs, tail);
    this.dragon = { head, segs, tail, mats, eyes, hist: [], fall: 0, vy: 0 };
  }
  private buildStorm() {
    const g = new THREE.Group(), P = this.P;
    const col = P.stormCol ?? "#3a4a6a";
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshBasicMaterial({ map: puffTex(), color: k % 2 ? col : shade(col, -0.3), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(140, 110), m); p.position.set((k - 2) * 8, 20, -k * 6); p.userData.spin = (k % 2 ? 1 : -1) * (0.1 + k * 0.05);
      g.add(p); this.stormMats.push(m);
    }
    g.userData.stage = true;
    this.stage.add(g); this.storm = g;
  }

  // ---------------------------------------------------------------- effects the session asks for
  burst(at: THREE.Vector3, col: string, n: number, speed: number, life = 0.7, grav = 0) {
    _c.set(col);
    for (let i = 0; i < n && this.sparks.length < 500; i++) {
      const a = Math.random() * 6.283, b = Math.acos(Math.random() * 2 - 1), v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({ x: at.x, y: at.y, z: at.z, vx: Math.sin(b) * Math.cos(a) * v, vy: Math.cos(b) * v, vz: Math.sin(b) * Math.sin(a) * v, life: 0, max: life * (0.6 + Math.random() * 0.6), c: _c.clone(), g: grav });
    }
  }
  puff(at: THREE.Vector3, col: string, n: number, speed = 2) {
    _c.set(col);
    for (let i = 0; i < n && this.puffs.length < 120; i++) this.puffs.push({ x: at.x + (Math.random() - 0.5), y: at.y + (Math.random() - 0.5), z: at.z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed * 0.6, vz: (Math.random() - 0.5) * speed, life: 0, max: 0.8 + Math.random() * 0.6, c: _c.clone(), g: 0 });
  }
  /** paper scraps flying off a crumpled plane */
  scraps(at: THREE.Vector3, cols: string[], n = 24) {
    for (let i = 0; i < n; i++) {
      if (this.bits.length > 88) this.bits.shift();
      const a = Math.random() * 6.283, v = 4 + Math.random() * 8;
      this.bits.push({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vy: Math.random() * 6 - 1, vz: Math.sin(a) * v, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 18, wy: (Math.random() - 0.5) * 18, life: 1.6 + Math.random(), c: new THREE.Color(cols[i % cols.length]) });
    }
  }
  flashSky(k = 1) { this.land?.flash(k); }
  ringGot(id: number) { this.gotRing.set(id, this.time); }
  /** the world position of a point of the course */
  at(s: number, u: number, h: number, out = new THREE.Vector3()) { return worldAt(this.f.c, s, u, h, out); }
  planePos(p: Plane, out = new THREE.Vector3()) { const v = this.planes.find((x) => x.p === p); return out.copy(v ? v.pos : this.at(p.s, p.u, p.h)); }
  blink(p: Plane) { const v = this.planes.find((x) => x.p === p); if (v) v.blink = 2; }
  trailReset() { for (const v of this.planes) v.trails.forEach((t) => t.reset()); }

  // ---------------------------------------------------------------- the frame
  render(f: Flight, cam: SdCam, dt: number, want: Aim) {
    this.time += dt;
    const t = this.time;
    this.updatePlanes(dt);
    // the camera
    const me = this.planes[0];
    if (this.focus === "dragon" && this.dragon && f.dragon) { this.shipPos.copy(this.dragon.head.position); this.shipT.copy(me.fwd); }
    else {
      const p = f.me, c = f.c;
      if (!this.camSet) { this.camU = p.u; this.camH = p.h; this.camSet = true; }
      // a moment behind, but never so far that the plane leaves a narrow phone screen
      const k = Math.min(1, dt * 4);
      this.camU = clamp(this.camU + (p.u - this.camU) * k, p.u - 0.9, p.u + 0.9);
      this.camH = clamp(this.camH + (p.h - this.camH) * k, p.h - 0.8, p.h + 0.8);
      worldAt(c, p.s, this.camU, this.camH, this.shipPos);
      // the course's heading (a little of the plane's): the view doesn't swing with every turn of the nose
      frameAt(c, p.s, fr);
      const a = Math.atan((sampleAt(c.y, p.s + 1) - sampleAt(c.y, p.s - 1)) / 2);
      this.shipT.set(Math.sin(fr.yaw) * Math.cos(a), Math.sin(a), Math.cos(fr.yaw) * Math.cos(a)).lerp(me.fwd, 0.2).normalize();
    }
    _U.set(0, 1, 0);
    _F.copy(this.shipT); _F.y *= 0.45; _F.normalize();
    cam.update(dt, this.shipPos, _F, _U, want);
    this.keepCamInside(cam);
    cam.apply(this.camera);
    if (Math.abs(cam.cur.roll) < 0.001 && this.focus === "me") { this.camera.rotateZ(clamp(-f.me.roll * 0.18, -0.2, 0.2)); }
    const cp = this.camera.position;
    this.land?.tick(t, cp);
    this.updateWorld(dt, cp);
    this.updateFx(dt, cp);
    for (const v of this.planes) {
      for (let k = 0; k < 2; k++) v.trails[k].update(cp, v.p.boosting ? 1.4 : v.p.inWind ? 1.15 : 0.85);
    }
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
  /** keep the camera out of the canyon walls, the floor and the cave's ceiling */
  private keepCamInside(cam: SdCam) {
    const c = this.f.c, me = this.f.me;
    const s = me.s - 4;
    frameAt(c, s, fr);
    const cx = -Math.cos(fr.yaw), cz = Math.sin(fr.yaw);
    const dx = cam.pos.x - fr.x, dy = cam.pos.y - fr.y, dz = cam.pos.z - fr.z;
    const u = dx * cx + dz * cz;
    const lim = this.W.terrain === "valley" || this.W.terrain === "sea" ? fr.W + 6 : fr.W + 0.4;
    const uc = clamp(u, -lim, lim);
    const top = this.W.terrain === "cave" ? fr.C - 0.4 : 80;
    const yc = clamp(dy, -fr.F + 0.8, top);
    cam.pos.x += (uc - u) * cx; cam.pos.z += (uc - u) * cz; cam.pos.y += yc - dy;
  }

  private updatePlanes(dt: number) {
    const f = this.f, c = f.c;
    for (const v of this.planes) {
      const p = v.p;
      frameAt(c, p.s, fr);
      worldAt(c, p.s, p.u, p.h, v.pos, fr);
      // heading: the path's yaw turned by the plane's yaw offset, then pitched
      const yaw = fr.yaw + p.dl;
      _F.set(Math.sin(yaw) * Math.cos(p.th), Math.sin(p.th), Math.cos(yaw) * Math.cos(p.th)).normalize();
      v.fwd.copy(_F);
      _R.crossVectors(new THREE.Vector3(0, 1, 0), _F).normalize();
      _U.crossVectors(_F, _R).normalize();
      _basis.makeBasis(_R, _U, _F);
      v.root.position.copy(v.pos);
      v.root.quaternion.setFromRotationMatrix(_basis);
      v.root.rotateZ(-p.roll * 0.9 + Math.sin(this.time * 2.2 + p.i) * 0.03);
      // blink while invulnerable
      if (v.blink > 0) v.blink -= dt;
      v.root.visible = !(p.inv > 0 && Math.floor(this.time * 12) % 2 === 0);
      // trails from the wingtips
      for (let k = 0; k < 2; k++) { _v2.copy(v.tips[k]).applyQuaternion(v.root.quaternion).add(v.pos); v.trails[k].push(_v2); }
      // boost glow behind
      const gk = p.boosting ? 1 : p.inWind ? 0.45 : 0;
      v.glow.material.opacity += (gk * 0.85 - v.glow.material.opacity) * Math.min(1, dt * 8);
      v.glow.position.copy(v.pos).addScaledVector(_F, -1.1);
      v.glow.scale.setScalar(2 + gk * 1.4 + Math.sin(this.time * 30) * 0.2);
      // the shadow on the ground (or the water)
      const floorY = fr.y - fr.F + 0.25, hgt = v.pos.y - floorY;
      v.shadow.visible = hgt < 30;
      v.shadow.position.set(v.pos.x, floorY, v.pos.z);
      const ss = 1.2 + hgt * 0.06; v.shadow.scale.set(ss, 1, ss);
      (v.shadow.material as THREE.MeshBasicMaterial).opacity = clamp(0.55 - hgt * 0.017, 0.05, 0.55);
      if (v.tag) {
        const d = v.pos.distanceTo(this.camera.position);
        v.tag.visible = this.tags && d > 9 && d < 140;
        v.tag.position.copy(v.pos).add(_v.set(0, 1.4 + d * 0.012, 0));
        v.tag.scale.set(2.2 + d * 0.03, 0.55 + d * 0.0075, 1);
      }
    }
  }

  private updateWorld(dt: number, cp: THREE.Vector3) {
    const f = this.f, c = f.c, t = f.time, me = f.me;
    const s0 = me.s - 60, s1 = me.s + VIEW;
    // sliding blocks
    for (const p of this.colPools) {
      if (!p.dyn) continue;
      p.pool.begin();
      for (const o of p.list) { if (o.s < s0 || o.s > s1) continue; p.pool.add(this.colMatrix(o, o.u + o.R * Math.sin(t * o.w * 6.283 + o.ph))); }
      p.pool.end();
    }
    // hide pillars and beams right at the camera
    this.hideNearCamera(cp);
    // walls: see-through when the camera is about to pass
    const camS = me.s - 5;
    for (const w of this.walls) {
      const near = Math.abs(w.o.s - camS) < 7 || (w.o.s > camS && w.o.s < me.s + 1.5);
      if (near !== w.faded) { w.faded = near; w.mesh.material = near ? this.wallFade! : this.wallSolid!; }
      const pulse = 0.75 + Math.sin(this.time * 4 + w.o.id) * 0.25;
      (w.ring.material as THREE.MeshBasicMaterial).color.set(this.W.glint).multiplyScalar(pulse * 1.3);
      w.mesh.visible = w.ring.visible = w.o.s > me.s - 40 && w.o.s < me.s + VIEW;
    }
    // windmills
    for (const s of this.spins) { const on = s.o.s > s0 && s.o.s < s1; s.g.visible = on; if (on) s.rotor.rotation.z = -(s.o.ph + s.o.w * t); }
    // geysers / lava jets: a bubbling glow before, then the column
    for (const b of this.bursts) {
      const on = b.o.s > s0 && b.o.s < s1;
      b.col.visible = b.base.visible = on;
      if (!on) continue;
      const ph = (t + b.o.ph) % b.o.w;
      const live = ph < 1.05, warn = b.o.w - ph < 0.75;
      const k = live ? Math.min(1, ph / 0.12) * (ph > 0.9 ? (1.05 - ph) / 0.15 : 1) : 0;
      b.col.scale.set(1, Math.max(0.01, (b.o.h1 + 8 + (c.F[Math.round(b.o.s / DS)] ?? 10)) * k), 1);
      b.col.visible = k > 0.01;
      b.mat.opacity = 0.8;
      if (b.mat.map) b.mat.map.offset.y = -t * 2;
      b.base.material.opacity = live ? 0.9 : warn ? 0.4 + Math.sin(this.time * 30) * 0.3 : 0.15;
      b.base.scale.setScalar(live ? 7 : warn ? 5.5 : 4);
    }
    // falling rocks and their warning rings; lightning warnings
    this.warn.begin();
    if (this.rocks) {
      this.rocks.begin();
      for (const o of this.drops) {
        if (o.s < s0 || o.s > s1) continue;
        frameAt(c, o.s, fr);
        let hy = o.h;
        if (o.at >= 0) hy = o.h - 0.5 * 34 * (t - o.at) ** 2;
        if (hy < -fr.F - 4) continue;
        worldAt(c, o.s, o.u, hy, _v3, fr);
        this.rocks.add(M(_v3.x, _v3.y, _v3.z, o.id + t * 2, o.r, o.r, o.r, t * 3));
        if (o.at >= 0) { worldAt(c, o.s, o.u, -fr.F + 0.3, _v3, fr); _c.set("#ff3a3a"); this.warn.add(M(_v3.x, _v3.y, _v3.z, 0, o.r * 2.8, 1, o.r * 2.8), _c); }
      }
      this.rocks.end();
    }
    this.boltT += dt;
    for (const o of this.bolts) {
      if (o.at < 0 || o.s < s0 || o.s > s1) continue;
      const k = t - o.at;
      if (k < 0.95) { frameAt(c, o.s, fr); worldAt(c, o.s, o.u, -fr.F + 0.3, _v3, fr); _c.set(Math.floor(this.time * 14) % 2 ? "#ffe84a" : "#ffffff"); this.warn.add(M(_v3.x, _v3.y, _v3.z, 0, 4 + k * 2, 1, 4 + k * 2), _c); }
      else if (k < 1.0 + dt && this.boltT > 0.3) { frameAt(c, o.s, fr); this.strikeBolt(worldAt(c, o.s, o.u, -fr.F, _v3, fr), fr.C + 40 + fr.F); }
    }
    this.warn.end();
    if (this.boltMesh.visible) { (this.boltMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - this.boltT / 0.4); if (this.boltT > 0.4) this.boltMesh.visible = false; }
    // birds
    if (this.birdBody && this.birdWing) {
      this.birdBody.begin(); this.birdWing.begin();
      for (const o of this.birds) {
        if (o.s < s0 || o.s > s1) continue;
        const span = o.R * 2, bu = ((((o.u + o.w * t + o.R) % span) + span) % span) - o.R, bh = o.h + Math.sin(t * 3 + o.ph) * 0.4;
        frameAt(c, o.s, fr);
        worldAt(c, o.s, bu, bh, _v3, fr);
        const dir = o.w > 0 ? -Math.PI / 2 : Math.PI / 2, ry = fr.yaw + dir;
        this.birdBody.add(M(_v3.x, _v3.y, _v3.z, ry, 1.4, 1.4, 1.4));
        const flap = Math.sin(t * 14 + o.ph) * 0.7;
        this.birdWing.add(M(_v3.x, _v3.y, _v3.z, ry, 1.4, 1.4, 1.4, 0, flap));
        this.birdWing.add(M(_v3.x, _v3.y, _v3.z, ry, -1.4, 1.4, 1.4, 0, -flap));
      }
      this.birdBody.end(); this.birdWing.end();
    }
    if (this.floats) {
      this.floats.begin();
      for (const o of this.floatList) {
        if (o.s < s0 || o.s > s1) continue;
        worldAt(c, o.s, o.u, o.h + Math.sin(t * o.w + o.ph) * o.R, _v3);
        this.floats.add(M(_v3.x, _v3.y, _v3.z, o.id + t * 0.4, o.r * 1.15, o.r * 1.15, o.r * 1.15));
      }
      this.floats.end();
    }
    // glints and pickups
    this.glints.begin();
    let gi = 0, ii = 0;
    _c.set(this.W.glint);
    for (const q of f.picks) {
      if (q.s < me.s - 8) continue;
      if (q.s > s1) break;
      if (q.got) continue;
      worldAt(c, q.s, q.u, q.h, _v3);
      if (q.k === "glint") {
        if (gi < 260) { this.glints.add(M(_v3.x, _v3.y, _v3.z, this.time * 3 + q.id, 1, 1.3, 1), _c); this.glintPos.set([_v3.x, _v3.y, _v3.z], gi * 3); gi++; }
      } else if (ii < this.icons.length) {
        const sp = this.icons[ii++];
        const key = q.k;
        if (sp.userData.k !== key) { sp.material.map = iconTex(key === "clock" ? "⏱️" : key === "gust" ? "🌀" : "❤️", key === "clock" ? "#7affd8" : key === "gust" ? "#7ad8ff" : "#ff6a9a"); sp.material.needsUpdate = true; sp.userData.k = key; }
        sp.visible = true; sp.position.copy(_v3); sp.position.y += Math.sin(this.time * 3 + q.id) * 0.25;
        const sc = 2.3 + Math.sin(this.time * 5 + q.id) * 0.15; sp.scale.set(sc, sc, 1);
      }
    }
    this.glints.end();
    this.glintGlow.geometry.setDrawRange(0, gi);
    (this.glintGlow.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    for (; ii < this.icons.length; ii++) this.icons[ii].visible = false;
    // rings (and the dragon's runes)
    let ri = 0;
    let nextFound = false;
    for (const g of c.rings) {
      if (ri >= this.rings.length) break;
      const gt = this.gotRing.get(g.id);
      if (g.s < me.s - 30 || g.s > s1) continue;
      if (g.got && (gt === undefined || this.time - gt > 0.5)) continue;
      const R = this.rings[ri++];
      frameAt(c, g.s, fr);
      worldAt(c, g.s, g.u, g.h, R.mesh.position, fr);
      R.mesh.rotation.set(0, fr.yaw, this.time * 0.6);
      let sc = g.r, col = "#ffd23a", op = 1;
      if (g.got) { const k = (this.time - (gt ?? 0)) / 0.5; sc *= 1 + k * 0.8; op = 1 - k; col = "#ffffff"; }
      else if (g.miss) { col = "#ff4a4a"; op = 0.35; }
      else if (!nextFound) { nextFound = true; col = "#ffe86a"; sc *= 1 + Math.sin(this.time * 6) * 0.04; }
      else op = 0.7;
      R.mesh.scale.setScalar(sc); R.mat.color.set(col); R.mat.opacity = op;
      R.glow.position.copy(R.mesh.position); R.glow.scale.setScalar(sc * 2.7); (R.glow.material as THREE.SpriteMaterial).color.set(col); (R.glow.material as THREE.SpriteMaterial).opacity = op * 0.4;
      R.mesh.visible = R.glow.visible = true;
    }
    for (; ri < this.rings.length; ri++) { this.rings[ri].mesh.visible = false; this.rings[ri].glow.visible = false; }
    // slalom gates
    let gti = 0;
    for (const g of c.gates) {
      if (gti >= this.gates.length) break;
      if (g.s < me.s - 30 || g.s > s1) continue;
      const G = this.gates[gti++];
      frameAt(c, g.s, fr);
      worldAt(c, g.s, g.u, g.h, G.g.position, fr);
      G.g.rotation.set(0, fr.yaw, 0);
      for (const ch of G.g.children) {
        if (ch.name === "L" || ch.name === "FL") ch.position.x = g.w + 0.15;
        if (ch.name === "R" || ch.name === "FR") ch.position.x = -g.w - 0.15;
        if (ch.name === "band") ch.scale.x = g.w * 2;
        if (ch.name === "FL" || ch.name === "FR") ch.rotation.y = Math.sin(this.time * 6 + g.id) * 0.3;
      }
      const col = g.got ? "#3aff7a" : g.miss ? "#ff3a3a" : "#3a8aff";
      G.mats[1].map = flagTex(col); G.mats[3].map = flagTex(col); G.mats[4].color.set(col); G.mats[4].opacity = g.got || g.miss ? 0.1 : 0.2;
      G.g.visible = true;
    }
    for (; gti < this.gates.length; gti++) this.gates[gti].g.visible = false;
    // the wind streams' streaks and the updrafts
    if (this.windTex) this.windTex.offset.x = -this.time * 1.6;
    if (this.draftTex) this.draftTex.offset.x = -this.time * 0.8;
    // the dragon
    this.updateDragon(dt);
    // the storm wall
    if (this.storm && f.storm) {
      frameAt(c, f.storm.s, fr);
      this.storm.position.set(fr.x, fr.y, fr.z); this.storm.rotation.set(0, fr.yaw, 0);
      for (const ch of this.storm.children) ch.rotation.z += (ch.userData.spin as number) * dt;
      const gap = me.s - f.storm.s;
      for (const m of this.stormMats) m.opacity = 0.85;
      this.storm.visible = gap < 260;
    }
  }
  private hideNearCamera(cp: THREE.Vector3) {
    const f = this.f, c = f.c, me = f.me;
    const want = new Set<string>();
    for (const p of this.colPools) {
      if (p.dyn) continue;
      p.list.forEach((o, i) => {
        if (o.s < me.s - 14 || o.s > me.s + 2) return;
        worldAt(c, o.s, o.u, 0, _v3);
        const d = Math.hypot(_v3.x - cp.x, _v3.z - cp.z);
        frameAt(c, o.s, fr);
        const hy = cp.y - fr.y;
        if (d < o.r + 2.2 && hy > o.h0 - 1 && hy < o.h1 + 1) want.add(`${p.skin}:${i}`);
      });
    }
    if (this.barPool) this.bars.forEach((o, i) => { if (Math.abs(o.s - (me.s - 5)) < 5) { frameAt(c, o.s, fr); if (Math.abs(cp.y - (fr.y + o.h)) < o.r + 1.6) want.add(`bar:${i}`); } });
    // restore what's no longer near, hide what is
    for (const k of this.hidden) if (!want.has(k)) this.setHidden(k, false);
    for (const k of want) if (!this.hidden.has(k)) this.setHidden(k, true);
  }
  private setHidden(key: string, on: boolean) {
    const [skin, si] = key.split(":"), i = Number(si);
    if (skin === "bar") { if (!this.barPool) return; this.barPool.mesh.setMatrixAt(i, on ? _m.makeScale(0, 0, 0) : this.barMatrix(this.bars[i])); this.barPool.mesh.instanceMatrix.needsUpdate = true; }
    else { const p = this.colPools.find((x) => x.skin === skin && !x.dyn); if (!p) return; p.pool.mesh.setMatrixAt(i, on ? _m.makeScale(0, 0, 0) : this.colMatrix(p.list[i], p.list[i].u)); p.pool.mesh.instanceMatrix.needsUpdate = true; }
    if (on) this.hidden.add(key); else this.hidden.delete(key);
  }
  private strikeBolt(at: THREE.Vector3, height: number) {
    const pos: number[] = [];
    let x = at.x, y = at.y + height, z = at.z;
    const seg = 14;
    for (let k = 0; k < seg; k++) {
      const nx = at.x + (Math.random() - 0.5) * 5 * (1 - k / seg), ny = at.y + height * (1 - (k + 1) / seg), nz = at.z + (Math.random() - 0.5) * 5 * (1 - k / seg);
      const w = 0.5;
      pos.push(x - w, y, z, x + w, y, z, nx + w, ny, nz, x - w, y, z, nx + w, ny, nz, nx - w, ny, nz);
      pos.push(x, y, z - w, x, y, z + w, nx, ny, nz + w, x, y, z - w, nx, ny, nz + w, nx, ny, nz - w);
      x = nx; y = ny; z = nz;
    }
    this.boltMesh.geometry.dispose();
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.boltMesh.geometry = g; this.boltMesh.visible = true; this.boltT = 0; this.boltAt.copy(at);
    this.flashSky(0.8);
    this.burst(at, "#e8f0ff", 30, 14, 0.5);
  }
  private updateDragon(dt: number) {
    const f = this.f, D = f.dragon, G = this.dragon;
    if (!D || !G) { for (const s of this.fires) s.visible = false; for (const r of this.runes) r.g.visible = false; return; }
    const c = f.c;
    worldAt(c, D.s, D.u, D.h, _v3);
    if (D.down) { G.vy -= 14 * dt; G.fall += G.vy * dt; _v3.y += G.fall; }
    const prev = G.hist[0];
    if (!prev || prev.distanceToSquared(_v3) > 0.25) { G.hist.unshift(_v3.clone()); if (G.hist.length > 200) G.hist.pop(); }
    G.head.position.copy(_v3);
    const nxt = G.hist[3] ?? _v3;
    // the head faces where it's going: away from its trail
    _v.subVectors(_v3, nxt); if (_v.lengthSq() < 1e-4) _v.copy(this.planes[0].fwd);
    G.head.lookAt(_v2.copy(_v3).add(_v));
    if (D.down) G.head.rotateZ(G.fall * 0.05);
    // segments along the trail, spaced by distance
    const S = 2.2, gap = 2.3 * S;
    let k = 0, rem = gap, pi = 0;
    const last = _v3.clone();
    const roll = new THREE.Quaternion();
    for (pi = 0; pi < G.hist.length - 1 && k < 16; pi++) {
      const a = G.hist[pi], b = G.hist[pi + 1], l = a.distanceTo(b);
      let pos = 0;
      while (l - pos >= rem && k < 16) {
        pos += rem;
        _v.lerpVectors(a, b, pos / l);
        _v2.subVectors(last, _v); if (_v2.lengthSq() < 1e-6) _v2.set(0, 0, 1); _v2.normalize();
        _q.setFromUnitVectors(_s.set(0, 0, 1), _v2);
        roll.setFromAxisAngle(_s.set(0, 0, 1), Math.sin(this.time * 3 + k * 0.6) * 0.25);
        _q.multiply(roll);
        const sc = S * (1 - k * 0.035);
        G.segs.setMatrixAt(k, _m.compose(_v, _q, _s.set(sc, sc, sc)));
        last.copy(_v);
        k++; rem = gap;
      }
      rem -= l - pos;
    }
    G.segs.count = k;
    G.segs.instanceMatrix.needsUpdate = true;
    G.tail.position.copy(last);
    const back = G.hist[Math.min(G.hist.length - 1, pi + 3)] ?? last;
    _v.subVectors(last, back); if (_v.lengthSq() < 1e-4) _v.copy(this.planes[0].fwd);
    G.tail.lookAt(_v2.copy(last).add(_v));
    const hurt = D.hurtT > 0 ? D.hurtT / 0.6 : 0;
    for (const m of G.mats) m.emissive.setRGB(hurt, hurt * 0.4, hurt * 0.2);
    for (const e of G.eyes) e.material.opacity = D.down ? 0.2 : 0.9 + Math.sin(this.time * 8) * 0.1;
    // fireballs
    let fi = 0;
    for (const fb of f.fires) {
      if (fb.dead || fi >= this.fires.length) continue;
      const sp = this.fires[fi++];
      worldAt(c, fb.s, fb.u, fb.h, sp.position);
      sp.visible = true; const sc = 3.6 + Math.sin(this.time * 20 + fb.id) * 0.5; sp.scale.set(sc, sc, 1);
      if (Math.random() < 0.5) this.puff(sp.position, "#ff9a4a", 1, 1);
    }
    for (; fi < this.fires.length; fi++) this.fires[fi].visible = false;
    // runes
    let ri = 0;
    for (const g of f.runes) {
      if (ri >= this.runes.length) break;
      if (g.s < f.me.s - 20 || g.got) continue;
      const R = this.runes[ri++];
      frameAt(c, g.s, fr);
      worldAt(c, g.s, g.u, g.h, R.g.position, fr);
      const born = Math.min(1, (f.time - g.born) / 0.6);
      R.g.rotation.set(0, fr.yaw, 0); R.disc.rotation.z = this.time * 1.5; R.ring.rotation.z = -this.time;
      R.g.scale.setScalar(g.r * (0.3 + 0.7 * born));
      (R.ring.material as THREE.MeshBasicMaterial).color.set(g.miss ? "#5a4a6a" : "#d8a0ff");
      R.g.visible = true;
    }
    for (; ri < this.runes.length; ri++) this.runes[ri].g.visible = false;
  }
  private updateFx(dt: number, cp: THREE.Vector3) {
    // sparks
    let n = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]; s.life += dt;
      if (s.life > s.max) { this.sparks.splice(i, 1); continue; }
      s.vy -= s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vx *= 1 - dt * 1.5; s.vy *= 1 - dt * 1.5; s.vz *= 1 - dt * 1.5;
    }
    for (const s of this.sparks) { const a = 1 - s.life / s.max; this.sparkPos.set([s.x, s.y, s.z], n * 3); this.sparkCol.set([s.c.r * a, s.c.g * a, s.c.b * a], n * 3); n++; }
    this.sparkPts.geometry.setDrawRange(0, n);
    (this.sparkPts.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkPts.geometry.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    // puffs
    n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) { const s = this.puffs[i]; s.life += dt; if (s.life > s.max) { this.puffs.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
    for (const s of this.puffs) { const a = 1 - s.life / s.max; this.puffPos.set([s.x, s.y, s.z], n * 3); this.puffCol.set([s.c.r * a, s.c.g * a, s.c.b * a], n * 3); n++; }
    this.puffPts.geometry.setDrawRange(0, n);
    (this.puffPts.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.puffPts.geometry.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    // paper scraps tumbling down
    this.bitPool.begin();
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; b.life -= dt;
      if (b.life <= 0) { this.bits.splice(i, 1); continue; }
      b.vy -= 4 * dt; b.vx *= 1 - dt * 1.2; b.vz *= 1 - dt * 1.2; b.vy *= 1 - dt * 0.8;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt;
      this.bitPool.add(M(b.x, b.y, b.z, b.ry, 1.4, 1.4, 1.4, b.rx), b.c);
    }
    this.bitPool.end();
    // speed lines round the camera when you're flying fast
    const me = this.f.me, fast = clamp((me.v / this.f.vc - 1.05) / 0.4, 0, 1) + (me.boosting ? 0.5 : 0);
    this.speedK += (Math.min(1, fast) - this.speedK) * Math.min(1, dt * 4);
    this.speed.begin();
    if (this.speedK > 0.05) {
      const fw = this.planes[0].fwd;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 6.283 + i * 1.7, rr = 3 + ((i * 37) % 7);
        const z = ((i * 13.7 - this.time * me.v * 1.2) % 30 + 30) % 30 - 6;
        _R.crossVectors(fw, _U.set(0, 1, 0)).normalize(); _U.crossVectors(_R, fw).normalize();
        _v.copy(cp).addScaledVector(fw, z).addScaledVector(_R, Math.cos(a) * rr).addScaledVector(_U, Math.sin(a) * rr * 0.7);
        _q.setFromUnitVectors(_s.set(0, 0, 1), fw);
        this.speed.add(_m.compose(_v, _q, _s.set(1, 1, this.speedK)));
      }
    }
    this.speed.end();
    (this.speed.mesh.material as THREE.MeshBasicMaterial).opacity = 0.3 * this.speedK;
    void hash;
  }

  dispose() {
    this.gov.dispose();
    this.clearStage();
    this.scene.traverse((o) => { const me = o as THREE.Mesh; if (me.geometry) me.geometry.dispose(); const mt = me.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose(); });
    this.composer?.dispose();
    disposeArt();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
