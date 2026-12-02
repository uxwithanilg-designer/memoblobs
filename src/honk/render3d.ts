// Honk Out — the 3D renderer: a bright, glossy toy-town look at full resolution. Each lot sits in its own city
// block: a painted ground (grass, the ring road, parking stalls, the pickup bays, a tiled plaza for the queue, the
// avenue, cross streets and crossings), curbs, rows of district buildings facing the street, trees, lamps and street
// things, queue rails and a bus stop. Far up the avenue the district's skyline, hills and clouds close the view. On
// top: the vehicle characters (one glossy mesh each; they lurch, bump, hop and get towed), the passengers (instanced
// per look), seat lights over cars in the bays, roof arrows, sleepy Zs, locks and keys, coins, traffic, avenue cars and
// walkers, weather, confetti, exhaust puffs and floating text. Soft real-time shadows follow the lot you are clearing
// (blob shadows on low-end phones); night districts light their windows, lamps and headlights.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FrameGovernor, antialiasFor, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import type { Cam } from "./camera";
import { Rng, clamp, hash, mix, shade } from "./core";
import { COLORS, VIP, type Land } from "./lands";
import { VSPEC, type PStyle, type PropKind, type TreeKind, type VType } from "./models";
import { VIP_COLOR } from "./puzzle";
import { building, busStop, cloud, item, person, prop, tree, vehicle } from "./shapes";
import { BAY_DZ, LANE, Q_DZ, SPACING, type Car, type Lot, type Person, type World } from "./world";

const PPU = 20;            // ground texture pixels per unit
const SX = 24;             // half-width of a painted ground section
const RING = LANE * 2;     // the ring road's width
const WALK = 0.6;          // sidewalk width
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);
const U = { uTime: { value: 0 }, uNight: { value: 0 } };
export const colorOf = (c: number) => (c === VIP_COLOR ? VIP : COLORS[c] ?? "#ffffff");

/** at night lit windows, lamps and headlights glow (picked out by their warm colour) */
function nightGlow<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float rr = max(vColor.r, 0.01); float gr = vColor.g / rr; float br = vColor.b / rr;
        float lit = step(0.62, vColor.r) * step(0.72, gr) * step(0.3, br) * step(br, 0.52);
        totalEmissiveRadiance += vColor.rgb * lit * uNight * 1.6; }`);
  };
  m.customProgramCacheKey = () => "honk-glow";
  return m;
}
/** the city: matte; the vehicles: glossy toy paint */
const cityMat = (q: Quality) => nightGlow(q === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.35 }));
const paintMat = (q: Quality) => nightGlow(q === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, envMapIntensity: 0.45 }));

/** many models merged into one mesh (the static street: one draw per block) */
class Merge {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, rot = 0, s = 1) {
    const P = g.getAttribute("position"), N = g.getAttribute("normal"), C = g.getAttribute("color"), I = g.getIndex();
    if (!I) return;
    const base = this.pos.length / 3, c = Math.cos(rot), sn = Math.sin(rot);
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i) * s, py = P.getY(i) * s, pz = P.getZ(i) * s;
      this.pos.push(x + px * c + pz * sn, y + py, z - px * sn + pz * c);
      const nx = N.getX(i), nz = N.getZ(i);
      this.nor.push(nx * c + nz * sn, N.getY(i), -nx * sn + nz * c);
      this.col.push(C.getX(i), C.getY(i), C.getZ(i));
    }
    for (let i = 0; i < I.count; i++) this.idx.push(base + I.getX(i));
  }
  /** an axis-aligned box in one colour (curbs, rails, posts) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: string) {
    _c.set(col);
    const F: [number, number, number, number[][]][] = [
      [0, 1, 0, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      [0, 0, 1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [0, 0, -1, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
      [1, 0, 0, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [-1, 0, 0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
    ];
    for (const [nx, ny, nz, v] of F) {
      const b = this.pos.length / 3, k = ny ? 1.05 : nz ? 0.95 : 0.85;
      for (const p of v) { this.pos.push(p[0], p[1], p[2]); this.nor.push(nx, ny, nz); this.col.push(Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k)); }
      this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

interface CarView { car: Car; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; top: number; flash: number; hop: number }
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; on: boolean; g: number; spin: number }
interface Txt { s: THREE.Sprite; x: number; y: number; z: number; t: number; on: boolean; big: boolean }
interface Shadow { x: number; z: number; w: number; d: number; h: number }
interface Walker { style: PStyle; col: string; x: number; z: number; dir: number; v: number; lane: number; hop: number }
interface Deco { mesh: THREE.Mesh; z: number; v: number }

export class Honk3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.5, 420);
  private gov: FrameGovernor;
  private basePr = 1;
  readonly shadows: boolean;
  private w = 1; private h = 1;
  private stage = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#ffffff", "#6a7a5a", 1.1);
  private amb = new THREE.AmbientLight("#ffffff", 0.35);
  private sun = new THREE.DirectionalLight("#ffffff", 2.4);
  private fog = new THREE.Fog("#cfe8ff", 40, 160);
  private land!: Land;
  private landKey = "";
  private geoCache = new Map<string, THREE.BufferGeometry>();
  private statMat: THREE.Material;
  private cars: CarView[] = [];
  private traffic: THREE.Mesh[] = [];
  private deco: Deco[] = [];
  private walkers: Walker[] = [];
  private people = new Map<string, THREE.InstancedMesh>();
  private inst: Record<string, THREE.InstancedMesh> = {};
  private seatCol: THREE.InstancedBufferAttribute | null = null;
  private zs: THREE.Sprite[] = [];
  private ripples: { m: THREE.Mesh; t: number }[] = [];
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh; private puffMesh: THREE.InstancedMesh;
  private texts: Txt[] = []; private texCache = new Map<string, THREE.CanvasTexture>();
  private weather: THREE.Points | null = null; private wPos: Float32Array | null = null; private wVel: Float32Array | null = null;
  private skyTex: THREE.CanvasTexture | null = null;
  private time = 0;
  private night = false;
  private xa = 8;
  private blocks = new Map<number, THREE.Object3D[]>();
  private sky: THREE.Object3D[] = [];
  private built = 0;
  private pool: THREE.Mesh | null = null;
  private rng = new Rng(1);
  readonly q: Quality;

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => { this.applySize(k); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.shadows = shadowsFor(quality);
    this.renderer.shadowMap.enabled = this.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    const sc = this.scene;
    sc.fog = this.fog;
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.statMat = cityMat(quality);
    sc.add(this.hemi, this.amb, this.sun, this.sun.target, this.stage);
    this.sun.position.set(10, 22, 14);
    this.sun.castShadow = this.shadows;
    if (this.shadows) {
      const S = this.sun.shadow; S.mapSize.set(quality === "high" ? 2048 : 1024, quality === "high" ? 2048 : 1024);
      Object.assign(S.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 70 }); S.camera.updateProjectionMatrix();
      S.bias = -0.0006; S.normalBias = 0.03; S.radius = 3;
    }
    const box = new THREE.BoxGeometry(1, 0.22, 0.6);
    this.partMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), 240);
    this.puffMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }), 120);
    this.puffMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(120 * 3), 3);
    this.puffMesh.frustumCulled = false; this.puffMesh.count = 0; sc.add(this.puffMesh);
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(240 * 3), 3);
    this.partMesh.frustumCulled = false; this.partMesh.count = 0;
    for (let i = 0; i < 240; i++) this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, on: false, g: 0, spin: 0 });
    sc.add(this.partMesh);
    for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false, toneMapped: false })); s.visible = false; s.renderOrder = 10; sc.add(s); this.texts.push({ s, x: 0, y: 0, z: 0, t: 0, on: false, big: false }); }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; sc.add(m); this.ripples.push({ m, t: 1 });
    }
  }

  // ---------------------------------------------------------------- size
  private applySize(k: number) {
    this.renderer.setPixelRatio(this.basePr * k);
    this.renderer.setSize(this.w, this.h, false);
  }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }

  // ---------------------------------------------------------------- cached models
  private geo(key: string, make: () => THREE.BufferGeometry) {
    let g = this.geoCache.get(key);
    if (!g) { g = make(); g.computeBoundingBox(); this.geoCache.set(key, g); }
    return g;
  }
  private vehicleGeo(type: VType, paint: string) { return this.geo(`v|${type}|${paint}`, () => vehicle(type, paint)); }
  private personGeo(style: PStyle, shirt: string, v: number) { return this.geo(`p|${style}|${shirt}|${v}`, () => person(style, shirt, v)); }
  private buildingGeo(bi: number, v: number) {
    const b = this.land.buildings[bi % this.land.buildings.length];
    return this.geo(`b|${this.land.id}|${bi}|${v}`, () => building(b.s, b.cols, hash(bi, v, 31)));
  }
  private treeGeo(kind: TreeKind, v: number) { return this.geo(`t|${kind}|${v}`, () => tree(kind, v)); }
  private propGeo(kind: PropKind, accent: string) { return this.geo(`r|${kind}|${accent}`, () => prop(kind, accent)); }

  // ---------------------------------------------------------------- building a stage
  setWorld(w: World) {
    this.clearStage();
    if (this.landKey !== w.street.id) { this.geoCache.forEach((g) => g.dispose()); this.geoCache.clear(); this.landKey = w.street.id; }
    this.land = w.street;
    this.xa = w.xa;
    const L = this.land, r = new Rng(hash(w.def.n, 0x51ee7));
    this.night = w.def.night;
    // light and air
    const skyTop = this.night ? shade(L.sky[0], -0.55) : L.sky[0], skyLow = this.night ? shade(L.sky[1], -0.6) : L.sky[1];
    this.fog.color.set(skyLow);
    const cv = document.createElement("canvas"); cv.width = 2; cv.height = 256;
    const cx = cv.getContext("2d")!; const gr = cx.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, skyTop); gr.addColorStop(0.75, skyLow); gr.addColorStop(1, skyLow);
    cx.fillStyle = gr; cx.fillRect(0, 0, 2, 256);
    this.skyTex = new THREE.CanvasTexture(cv); this.skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.skyTex;
    this.hemi.color.set(this.night ? "#8a9ad8" : mix("#ffffff", L.sky[0], 0.15)); this.hemi.groundColor.set(this.night ? "#2a2a4a" : mix("#8a8a7a", L.grass, 0.3));
    const low = this.q === "low";
    this.hemi.intensity = (this.night ? 0.85 : 1.0) * (low ? 1.4 : 1); this.amb.intensity = (this.night ? 0.4 : 0.22) * (low ? 1.8 : 1);
    this.sun.color.set(this.night ? "#b8c4ff" : L.sun); this.sun.intensity = this.night ? 1.0 : 2.1;
    // at night the lot you are clearing sits under warm floodlights
    const pc = document.createElement("canvas"); pc.width = pc.height = 64;
    const px = pc.getContext("2d")!; const pg = px.createRadialGradient(32, 32, 4, 32, 32, 32);
    pg.addColorStop(0, "rgba(255,236,190,1)"); pg.addColorStop(0.6, "rgba(255,226,170,0.55)"); pg.addColorStop(1, "rgba(255,220,160,0)");
    px.fillStyle = pg; px.fillRect(0, 0, 64, 64);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.pool.visible = this.night; this.pool.renderOrder = 1; this.stage.add(this.pool);
    U.uNight.value = this.night ? 1 : 0;
    // the far ground under everything
    const far = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: shade(L.grass, -0.06) }));
    far.rotation.x = -Math.PI / 2; far.position.set(0, -0.03, -w.lots.length * SPACING / 2); far.receiveShadow = this.shadows; this.stage.add(far);
    // the blocks: one before the first lot, one per lot, one past the last
    const n = w.lots.length;
    for (let i = -1; i <= n; i++) this.block(w, i, r);
    this.skyline(w, r);
    this.built = n; this.rng = r;
    // the cars
    for (const lot of w.lots) for (const c of lot.cars) this.addCar(c);
    // ring traffic (traffic stages)
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(this.vehicleGeo("sedan", ["#e8e8f0", "#8a8a9a", "#3a3a4a", "#c8a050"][i % 4]), this.statMat); m.visible = false; m.castShadow = this.shadows; this.stage.add(m); this.traffic.push(m); }
    // avenue cars going the other way, and people out walking
    for (let i = 0; i < 5; i++) {
      const t = r.pick(L.vehicles.filter((v) => VSPEC[v].len < 3).length ? L.vehicles.filter((v) => VSPEC[v].len < 3) : ["sedan" as VType]);
      const m = new THREE.Mesh(this.vehicleGeo(t, r.pick(["#f0f0f4", "#9a9aa8", "#4a4a58", "#d8c8a0", "#a85a4a"])), this.statMat);
      m.rotation.y = -Math.PI / 2; m.castShadow = this.shadows; this.stage.add(m); this.deco.push({ mesh: m, z: r.range(-30, 20), v: r.range(4.5, 6.5) });
    }
    for (let i = 0; i < 8; i++) this.walkers.push({ style: r.pick(L.people), col: r.pick(["#e8e8f0", "#8a9ab0", "#c8a888", "#7a8a6a", "#5a5a6a", "#d8b0a0"]), x: 0, z: r.range(-25, 15), dir: r.chance(0.5) ? 1 : -1, v: r.range(0.9, 1.4), lane: i % 3, hop: r.next() * 6 });
    // overlays
    this.overlays();
    this.weatherFx(r);
  }
  private clearStage() {
    const kill = (o: THREE.Object3D) => { o.traverse((c) => { const m = c as THREE.Mesh; if (m.geometry && !this.isCached(m.geometry)) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (mat && mat !== this.statMat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { const mm = x as THREE.MeshBasicMaterial; mm.map?.dispose(); x.dispose(); }); }); };
    for (const c of [...this.stage.children]) { this.stage.remove(c); kill(c); }
    this.cars = []; this.traffic = []; this.deco = []; this.blocks.clear(); this.sky = []; this.walkers = []; this.people.clear(); this.inst = {}; this.zs = []; this.weather = null; this.seatCol = null; this.pool = null;
    this.skyTex?.dispose(); this.skyTex = null;
  }
  private isCached(g: THREE.BufferGeometry) { for (const v of this.geoCache.values()) if (v === g) return true; return false; }

  private addCar(c: Car) {
    const geo = this.vehicleGeo(c.type, colorOf(c.color));
    const mat = paintMat(this.q);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(c.px, 0, c.pz); mesh.rotation.y = c.yaw;
    mesh.castShadow = this.shadows; mesh.receiveShadow = this.shadows;
    this.stage.add(mesh);
    this.cars.push({ car: c, mesh, mat, top: geo.boundingBox!.max.y, flash: 0, hop: 0 });
  }

  /** one city block: painted ground, curbs, buildings, trees, lamps and street things round lot i (or none) */
  private block(w: World, i: number, r: Rng) {
    const L = this.land, oz = -i * SPACING, lot: Lot | null = i >= 0 && i < w.lots.length ? w.lots[i] : null, xa = this.xa;
    const M = new Merge(), shadows: Shadow[] = [];
    const zN = oz - SPACING / 2, zS = oz + SPACING / 2;
    /** a building with its front on a line (rot 0 faces south, π/2 east, −π/2 west), starting at `a` along the row;
     *  `back` puts its back on the line instead. Returns how much of the row it takes. */
    const bld = (rot: number, line: number, a: number, maxH: number, maxW: number, back = false) => {
      const bi = r.int(0, L.buildings.length - 1), g = this.buildingGeo(bi, r.int(0, 3)), bb = g.boundingBox!;
      const gw = bb.max.x - bb.min.x, gd = bb.max.z - bb.min.z, gh = bb.max.y;
      const side = rot !== 0;
      const s = Math.min(1, maxH / gh, maxW / gw);
      const fw = (side ? gd : gw) * s, fd = (side ? gw : gd) * s;
      let x: number, z: number;
      if (!side) { x = a + fw / 2; z = back ? line + fd / 2 : line - fd / 2; }
      else { z = a + fd / 2; x = rot > 0 ? line - fw / 2 : line + fw / 2; }
      M.add(g, x, 0, z, rot, s);
      shadows.push({ x, z, w: fw, d: fd, h: gh * s });
      return side ? fd : fw;
    };
    const tree = (x: number, z: number, s = 1) => { const k = r.pick(L.trees), g = this.treeGeo(k, r.int(0, 2)); M.add(g, x, 0, z, r.next() * Math.PI * 2, s * r.range(0.85, 1.15)); shadows.push({ x, z, w: 1.2, d: 1.2, h: 2.2 }); };
    const prop = (k: PropKind, x: number, z: number, rot = 0, s = 1) => M.add(this.propGeo(k, L.buildings[0].cols[2] ?? "#ff5a5a"), x, 0, z, rot, s);
    const extra = L.props.filter((p) => p !== "lamp" && p !== "bench" && p !== "hydrant");
    // --- the ground
    const cv = document.createElement("canvas"); cv.width = SX * 2 * PPU; cv.height = SPACING * PPU;
    const g = cv.getContext("2d")!;
    const X = (x: number) => Math.round((x + SX) * PPU), Z = (z: number) => Math.round((z - zN) * PPU);
    const rect = (x0: number, z0: number, x1: number, z1: number, col: string) => { g.fillStyle = col; g.fillRect(X(x0), Z(z0), X(x1) - X(x0), Z(z1) - Z(z0)); };
    g.fillStyle = L.grass; g.fillRect(0, 0, cv.width, cv.height);
    // soft patches in the grass
    for (let k = 0; k < 70; k++) { const gx = r.int(0, cv.width), gz = r.int(0, cv.height), gr = r.int(18, 60); const rg = g.createRadialGradient(gx, gz, 0, gx, gz, gr); rg.addColorStop(0, k % 2 ? shade(L.grass, 0.07) + "aa" : shade(L.grass, -0.06) + "aa"); rg.addColorStop(1, L.grass + "00"); g.fillStyle = rg; g.fillRect(gx - gr, gz - gr, gr * 2, gr * 2); }
    const walk = L.walk, walkD = shade(L.walk, -0.12), asph = L.asphalt, line = L.line;
    const tiles = (x0: number, z0: number, x1: number, z1: number) => {
      rect(x0, z0, x1, z1, walk);
      g.fillStyle = walkD + "66";
      for (let x = X(x0); x < X(x1); x += PPU) g.fillRect(x, Z(z0), 1, Z(z1) - Z(z0));
      for (let z = Z(z0); z < Z(z1); z += PPU) g.fillRect(X(x0), z, X(x1) - X(x0), 1);
    };
    // the avenue and its sidewalks
    tiles(xa - 1.1 - WALK, zN, xa - 1.1, zS); tiles(xa + 1.1, zN, xa + 1.1 + WALK, zS);
    rect(xa - 1.1, zN, xa + 1.1, zS, asph);
    for (let z = zN; z < zS; z += 1.2) rect(xa - 0.05, z, xa + 0.05, z + 0.6, line);
    rect(xa - 1.0, zN, xa - 0.95, zS, shade(line, -0.2)); rect(xa + 0.95, zN, xa + 1.0, zS, shade(line, -0.2));
    // curbs along the avenue
    const CURB = shade(walk, -0.25);
    const curbZ = (x: number, z0: number, z1: number) => { if (z1 > z0) M.box(x - 0.06, 0, z0, x + 0.06, 0.1, z1, CURB); };
    const curbX = (z: number, x0: number, x1: number) => { if (x1 > x0) M.box(x0, 0, z - 0.06, x1, 0.1, z + 0.06, CURB); };
    curbZ(xa + 1.1, zN, zS);
    // lamps and trees along the avenue
    for (let z = zN + 2; z < zS; z += 6) { prop("lamp", xa - 1.1 - WALK / 2, z, 0, 1); prop("lamp", xa + 1.1 + WALK / 2, z + 3, Math.PI, 1); }
    for (let z = zN + 4.5; z < zS; z += 6) tree(xa + 1.1 + WALK + 0.9, z);
    // east of the avenue: two rows of buildings facing it
    for (let z = zN + 0.3; z < zS - 1;) z += bld(-Math.PI / 2, xa + 1.1 + WALK + 2.0, z, 7.5, 3.8) + 0.35;
    for (let z = zN + 0.8; z < zS - 1;) z += bld(-Math.PI / 2, xa + 1.1 + WALK + 6.8, z, 15, 4.4) + 0.6;
    if (!lot) {
      // a block with no lot: a park, a cross street and houses
      const zc = oz;
      rect(-SX, zc - 1, xa - 1.1, zc + 1, asph);
      for (let x = -SX; x < xa - 1.1; x += 1.2) rect(x, zc - 0.05, x + 0.6, zc + 0.05, line);
      tiles(-SX, zc + 1, xa - 1.1 - WALK, zc + 1.6); tiles(-SX, zc - 1.6, xa - 1.1 - WALK, zc - 1);
      curbZ(xa - 1.1, zN, zc - 1); curbZ(xa - 1.1, zc + 1, zS);
      for (let x = -SX + 1; x < xa - 5;) x += bld(0, zc - 1.9, x, i < 0 ? 4 : 9, 3.8) + 0.5;
      for (let x = -SX + 2; x < xa - 5;) x += bld(0, zc + 1.9, x, i < 0 ? 4 : 9, 3.8, true) + 0.5;
      for (let x = -SX + 3; x < xa - 3; x += 3.4) { tree(x, zc - 7.6); tree(x + 1.6, zc + 7.8); }
      for (let k = 0; k < 4; k++) prop(r.pick(extra.length ? extra : ["bush" as PropKind]), r.range(-SX + 2, xa - 3), zc + r.pick([-9.5, 9.6]), 0, 1);
    } else {
      const hw = lot.w / 2, hh = lot.h / 2, z0 = oz - hh - LANE;
      const rx0 = -hw - RING, rx1 = hw + RING, rz0 = oz - hh - RING, rz1 = oz + hh + RING;
      const b0 = lot.bays[0].x - 0.66, b1 = lot.bays[lot.bays.length - 1].x + 0.66, bz = z0 - BAY_DZ - 1.55;
      const pz0 = z0 - Q_DZ - 2.3, pz1 = z0 - LANE;
      // sidewalks and the plaza
      tiles(rx0 - WALK, rz0, rx0, rz1 + WALK); tiles(rx0 - WALK, rz1, rx1 + WALK, rz1 + WALK); tiles(rx1, z0 + LANE, rx1 + WALK, rz1 + WALK);
      tiles(rx0 - WALK, pz0, xa - 1.1 - WALK, pz1);
      tiles(xa - 1.1 - WALK, zN, xa - 1.1, zS);
      // a pattern on the plaza
      g.fillStyle = shade(walk, -0.1);
      for (let x = rx0; x < xa - 2; x += 1) for (let z = pz0 + 0.5; z < pz1; z += 1) if (((x * 7 + z * 3) | 0) % 3 === 0) { g.beginPath(); g.arc(X(x + 0.5), Z(z + 0.5), PPU * 0.32, 0, Math.PI * 2); g.fill(); }
      // the ring road, the connector to the avenue and the bay pocket
      rect(rx0, rz0, rx1, rz1, asph);
      rect(rx1, z0 - LANE, xa - 1.1, z0 + LANE, asph);
      rect(b0, bz, b1, z0 - LANE + 0.01, asph);
      // the lane line round the ring
      const dash = (ax: number, az: number, bx: number, bz2: number) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz2 - az) / 0.8)); for (let k = 0; k < n; k += 2) { const t0 = k / n, t1 = Math.min(1, (k + 1) / n); const x0 = ax + (bx - ax) * t0, x1 = ax + (bx - ax) * t1, zz0 = az + (bz2 - az) * t0, zz1 = az + (bz2 - az) * t1; rect(Math.min(x0, x1) - 0.04, Math.min(zz0, zz1) - 0.04, Math.max(x0, x1) + 0.04, Math.max(zz0, zz1) + 0.04, shade(line, -0.1)); } };
      const lx0 = -hw - LANE, lx1 = hw + LANE, lz0 = z0, lz1 = oz + hh + LANE;
      dash(lx0, lz0, lx0, lz1); dash(lx0, lz1, lx1, lz1); dash(lx1, lz1, lx1, lz0); dash(lx1, lz0, lx0, lz0);
      dash(lx1 + 1, lz0, xa - 1.1, lz0);
      // the lot: a lighter surface, stall lines, a yellow edge
      const lotCol = mix(asph, "#ffffff", 0.14);
      g.fillStyle = lotCol; g.beginPath(); g.roundRect(X(-hw), Z(oz - hh), lot.w * PPU, lot.h * PPU, PPU * 0.35); g.fill();
      // soft corner ticks where the stalls meet (the grid you plan on)
      g.fillStyle = mix(lotCol, "#ffffff", 0.2);
      for (let x = 1; x < lot.w; x++) for (let z = 1; z < lot.h; z++) { const cx = X(-hw + x), cz = Z(oz - hh + z); g.fillRect(cx - 3, cz - 1, 6, 2); g.fillRect(cx - 1, cz - 3, 2, 6); }
      g.strokeStyle = "#ffd23f"; g.lineWidth = 3;
      g.beginPath(); g.roundRect(X(-hw) + 1.5, Z(oz - hh) + 1.5, lot.w * PPU - 3, lot.h * PPU - 3, PPU * 0.35); g.stroke();
      // the pickup bays
      for (const b of lot.bays) {
        g.fillStyle = mix(asph, "#ffffff", 0.08); g.beginPath(); g.roundRect(X(b.x - 0.56), Z(bz) + 4, X(b.x + 0.56) - X(b.x - 0.56), Z(z0 - LANE) - Z(bz) - 8, 8); g.fill();
        g.strokeStyle = "#ffffff"; g.lineWidth = 2.5; g.stroke();
        g.strokeStyle = "#ffd23f"; g.lineWidth = 3; g.lineCap = "round";
        for (let k = 0; k < 2; k++) { const cz = Z(z0 - LANE) - 12 - k * 9; g.beginPath(); g.moveTo(X(b.x) - 7, cz); g.lineTo(X(b.x), cz - 6); g.lineTo(X(b.x) + 7, cz); g.stroke(); }
      }
      g.font = `900 ${Math.round(PPU * 0.62)}px ${fontFamily()}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 4; g.strokeStyle = shade(asph, -0.3); g.strokeText("PICK UP", X((b0 + b1) / 2), Z(z0 - LANE * 0.25));
      g.fillStyle = "#ffd23f"; g.fillText("PICK UP", X((b0 + b1) / 2), Z(z0 - LANE * 0.25));
      // the cross street to the south
      const cz = rz1 + WALK;
      rect(-SX, cz, xa - 1.1, cz + 2, asph);
      for (let x = -SX; x < xa - 1.1; x += 1.2) rect(x, cz + 0.95, x + 0.6, cz + 1.05, line);
      for (let x = rx0 + 0.4; x < rx0 + 2.4; x += 0.4) rect(x, cz + 0.15, x + 0.24, cz + 1.85, "#f4f4f4");
      tiles(-SX, cz + 2, xa - 1.1 - WALK, cz + 2 + WALK);
      // curbs
      curbZ(rx0 - WALK, rz0 - 0.01, rz1 + WALK); curbX(cz, -SX, xa - 1.1); curbX(cz + 2, -SX, xa - 1.1 - WALK);
      curbZ(xa - 1.1, zN, z0 - LANE); curbZ(xa - 1.1, z0 + LANE, cz); curbZ(xa - 1.1, cz + 2, zS);
      curbX(z0 - LANE, rx0 - WALK, b0); curbX(z0 - LANE, b1, xa - 1.1);
      curbZ(b0, bz, z0 - LANE); curbZ(b1, bz, z0 - LANE); curbX(bz, b0, b1);
      curbX(z0 + LANE, rx1, xa - 1.1);
      // bollards between the bays, the queue rails and the bus stop
      for (let k = 0; k <= lot.bays.length; k++) { const x = lot.bays[0].x - 0.66 + k * 1.32; M.box(x - 0.06, 0, bz - 0.06, x + 0.06, 0.4, bz + 0.06, "#ffd23f"); M.box(x - 0.065, 0.28, bz - 0.065, x + 0.065, 0.33, bz + 0.065, "#2a2a34"); }
      const qx0 = lot.bays[lot.bays.length - 1].x + 1.6, qz = z0 - Q_DZ;
      for (const [zr, x0, x1] of [[qz + 0.32, qx0 - 13 * 0.52 - 0.3, qx0 + 0.3], [qz - 0.31, qx0 - 13 * 0.52 + 0.4, qx0 + 0.3], [qz - 0.93, qx0 - 13 * 0.52 - 0.3, qx0 - 0.4]] as [number, number, number][]) {
        for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 6) { M.box(x - 0.035, 0, zr - 0.035, x + 0.035, 0.44, zr + 0.035, "#c8ccd8"); M.box(x - 0.08, 0, zr - 0.08, x + 0.08, 0.04, zr + 0.08, "#9aa0ac"); }
        M.box(x0, 0.35, zr - 0.025, x1, 0.4, zr + 0.025, "#e83a4a");
      }
      M.add(this.geo("busstop", busStop), qx0 + 1.0, 0, qz - 0.3, -Math.PI / 2);
      prop("bench", qx0 - 13 * 0.52 - 1.4, pz0 + 0.5, 0, 1); prop("hydrant", rx0 - WALK / 2, z0 + 3, 0, 1);
      // trees and lamps round the ring
      for (let z = rz0 + 1.5; z < rz1; z += 3.2) { tree(rx0 - WALK - 1.0, z); if (z > z0 + LANE + 1) tree(rx1 + WALK + 0.7, z, 0.8); }
      for (let x = rx0 + 1; x < rx1; x += 3.4) prop("lamp", x, rz1 + WALK / 2, Math.PI / 2, 1);
      // the cones on the lot
      for (const c of lot.cones) M.add(this.propGeo("cone", "#ff7a1a"), -hw + c.x + 0.5, 0, oz - hh + c.y + 0.5, 0, 1.1);
      // the west side: two rows of buildings facing the lot, the second taller
      for (let z = pz0; z < cz - 1;) z += bld(Math.PI / 2, rx0 - WALK - 2.0, z, 8, 3.8) + 0.35;
      for (let z = pz0 - 1; z < zS - 1;) z += bld(Math.PI / 2, rx0 - WALK - 6.6, z, 16, 4.4) + 0.6;
      // behind the queue (the backdrop at the top of the screen): a row of shops facing the plaza
      for (let x = rx0 - WALK + 0.2; x < xa - 4.4;) x += bld(0, pz0 - 0.3, x, 9, 3.8) + 0.3;
      // houses south of the cross street (low, so they never hide the lot)
      for (let x = -SX + 1; x < xa - 5;) x += bld(0, cz + 2 + WALK + 0.4, x, 3.5, 3.8, true) + 0.6;
      for (let k = 0; k < 3; k++) prop(r.pick(extra.length ? extra : ["bush" as PropKind]), rx0 - WALK - 0.6, pz0 + 1 + k * 1.2, 0, 1);
      prop(r.pick(extra.length ? extra : ["flowers" as PropKind]), qx0 + 2.2, pz1 - 0.6, 0, 1);
    }
    // building shadows: painted once, softly, onto the ground (the sun is behind the camera, to the right)
    if (!this.shadows) {
      const sh = document.createElement("canvas"); sh.width = cv.width; sh.height = cv.height;
      const sg = sh.getContext("2d")!; sg.fillStyle = "#000000";
      for (const s of shadows) {
        const steps = 8, dx = -s.h * 0.22, dz = -s.h * 0.32;
        for (let k = 0; k <= steps; k++) { const t = k / steps; sg.fillRect(X(s.x - s.w / 2 + dx * t), Z(s.z - s.d / 2 + dz * t), Math.round(s.w * PPU), Math.round(s.d * PPU)); }
      }
      g.globalAlpha = this.night ? 0.16 : 0.22; g.filter = "blur(3px)"; g.drawImage(sh, 0, 0); g.filter = "none"; g.globalAlpha = 1;
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(SX * 2, SPACING), new THREE.MeshLambertMaterial({ map: tex }));
    plane.rotation.x = -Math.PI / 2; plane.position.set(0, 0, oz); plane.receiveShadow = this.shadows;
    this.stage.add(plane);
    const objs: THREE.Object3D[] = [plane];
    const geo = M.build();
    if (geo) { const m = new THREE.Mesh(geo, this.statMat); m.castShadow = this.shadows; m.receiveShadow = this.shadows; this.stage.add(m); objs.push(m); }
    this.blocks.set(i, objs);
  }
  private drop(objs: THREE.Object3D[] | undefined) {
    for (const o of objs ?? []) {
      this.stage.remove(o);
      const m = o as THREE.Mesh;
      if (m.geometry && !this.isCached(m.geometry)) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat && mat !== this.statMat) { (mat as THREE.MeshBasicMaterial).map?.dispose(); mat.dispose(); }
    }
  }
  /** the stage grew (a goal that needs more lots): build the new blocks, their cars and a new skyline past them */
  extend(w: World) {
    const n = w.lots.length;
    if (n <= this.built) return;
    for (let i = this.built; i < n; i++) { this.drop(this.blocks.get(i)); this.block(w, i, this.rng); for (const c of w.lots[i].cars) this.addCar(c); }
    this.block(w, n, this.rng);
    this.drop(this.sky); this.skyline(w, this.rng);
    this.built = n;
  }
  /** far up the avenue: the district's towers, hills and a few clouds */
  private skyline(w: World, r: Rng) {
    const L = this.land, M = new Merge();
    const zTop = -(w.lots.length + 0.5) * SPACING;
    for (let k = 0; k < 16; k++) {
      const x = r.range(-60, 60), z = zTop - r.range(12, 70);
      const bi = r.int(0, L.buildings.length - 1), g = this.buildingGeo(bi, r.int(0, 3)), bb = g.boundingBox!;
      M.add(g, x, 0, z, r.int(0, 3) * Math.PI / 2, Math.min(2.2, 22 / bb.max.y) * r.range(0.7, 1.2));
    }
    // clouds
    const cl = cloud();
    for (let k = 0; k < 9; k++) M.add(cl, r.range(-80, 80), r.range(26, 40), zTop - r.range(20, 120), r.range(0, 3), r.range(1.4, 2.6));
    cl.dispose();
    const geo = M.build();
    this.sky = [];
    if (geo) { const m = new THREE.Mesh(geo, this.statMat); m.receiveShadow = false; this.stage.add(m); this.sky.push(m); }
    // hills: a painted backdrop far away
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 48;
    const g = cv.getContext("2d")!;
    const hillA = this.night ? shade(L.grass, -0.65) : mix(L.grass, L.sky[1], 0.55), hillB = this.night ? shade(L.grass, -0.55) : mix(L.grass, L.sky[1], 0.3);
    for (const [col, amp, base, f] of [[hillA, 14, 22, 0.05], [hillB, 10, 32, 0.08]] as [string, number, number, number][]) {
      g.fillStyle = col;
      g.beginPath(); g.moveTo(0, 48);
      for (let x = 0; x <= 256; x += 2) g.lineTo(x, base - Math.sin(x * f + base) * amp * 0.5 - Math.sin(x * f * 2.3) * amp * 0.25);
      g.lineTo(256, 48); g.closePath(); g.fill();
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(640, 64), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
    back.position.set(0, 8, zTop - 220); back.renderOrder = -5;
    this.stage.add(back); this.sky.push(back);
  }
  private overlays() {
    const mk = (key: string, geo: THREE.BufferGeometry, cap: number, mat?: THREE.Material) => {
      const m = new THREE.InstancedMesh(geo, mat ?? this.statMat, cap); m.count = 0; m.frustumCulled = false; this.stage.add(m); this.inst[key] = m; return m;
    };
    const pm = paintMat(this.q);
    mk("coin", item("coin"), 48, pm);
    mk("key", item("key"), 16, pm);
    mk("lock", item("lock"), 16, pm);
    mk("shadow", new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 96, new THREE.MeshBasicMaterial({ map: blobTex(), color: "#000000", transparent: true, opacity: 0.5, depthWrite: false }));
    // arrows on the parked cars
    const ac = document.createElement("canvas"); ac.width = ac.height = 64;
    const ax = ac.getContext("2d")!;
    ax.beginPath(); ax.moveTo(32, 6); ax.lineTo(56, 32); ax.lineTo(41, 32); ax.lineTo(41, 58); ax.lineTo(23, 58); ax.lineTo(23, 32); ax.lineTo(8, 32); ax.closePath();
    ax.lineJoin = "round"; ax.lineWidth = 6; ax.strokeStyle = "rgba(20,20,40,0.35)"; ax.stroke(); ax.fillStyle = "#ffffff"; ax.fill();
    const at = new THREE.CanvasTexture(ac); at.colorSpace = THREE.SRGBColorSpace;
    mk("arrow", new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), 64, new THREE.MeshBasicMaterial({ map: at, transparent: true, opacity: 0.95, depthWrite: false, fog: false, toneMapped: false }));
    // seat lights over cars in the bays
    const seat = mk("seat", new THREE.SphereGeometry(0.055, 12, 8), 80, new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }));
    this.seatCol = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3); seat.instanceColor = this.seatCol;
    // glow on the free bays
    mk("free", new THREE.PlaneGeometry(1.1, 2.3).rotateX(-Math.PI / 2), 8, new THREE.MeshBasicMaterial({ color: "#7affc8", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    // sleepy Zs
    const zt = this.tex("Z", "#bfe0ff");
    for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zt, transparent: true, depthTest: false, fog: false, toneMapped: false })); s.visible = false; s.renderOrder = 9; this.stage.add(s); this.zs.push(s); }
  }
  private weatherFx(r: Rng) {
    const kind = this.land.weather;
    if (kind === "none") return;
    const lite = this.q === "low" ? 0.5 : this.q === "medium" ? 0.75 : 1;
    const n = Math.round((kind === "rain" ? 420 : 260) * lite);
    this.wPos = new Float32Array(n * 3); this.wVel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.wPos[i * 3] = r.range(-16, 16); this.wPos[i * 3 + 1] = r.range(0, 14); this.wPos[i * 3 + 2] = r.range(-18, 14);
      const v = kind === "rain" ? [-0.6, -16, 0.3] : kind === "embers" || kind === "sparkles" || kind === "stars" ? [r.range(-0.3, 0.3), r.range(0.3, 0.9), 0] : [r.range(-0.6, 0.6), -r.range(0.6, 1.4), r.range(-0.2, 0.2)];
      this.wVel.set(v, i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.wPos, 3));
    const col = { snow: "#ffffff", rain: "#bfe0ff", leaves: "#ff8a3a", petals: "#ffb0d0", sparkles: "#ffe88a", stars: "#e8f0ff", embers: "#ff9a3a", none: "#ffffff" }[kind];
    this.weather = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: kind === "rain" ? 0.07 : 0.13, transparent: true, opacity: kind === "rain" ? 0.6 : 0.9, depthWrite: false }));
    this.weather.frustumCulled = false;
    this.stage.add(this.weather);
  }

  // ---------------------------------------------------------------- effects
  burst(x: number, y: number, z: number, col: string, n: number, speed = 4, size = 0.1, grav = 9) {
    _c.set(col);
    for (let i = 0; i < n; i++) {
      const p = this.parts.find((q) => !q.on) ?? this.parts[(Math.random() * this.parts.length) | 0];
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
      p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * v * 0.6; p.vz = Math.sin(a) * v * 0.6; p.vy = v * (0.6 + Math.random() * 0.6);
      p.life = p.max = 0.5 + Math.random() * 0.6; p.col.copy(_c); p.s = size * (0.6 + Math.random() * 0.8); p.on = true; p.g = grav; p.spin = Math.random() * 6;
    }
  }
  confetti(x: number, z: number, n = 40) {
    const cols = ["#ff4a4a", "#3a7aff", "#3ad05a", "#ffd23f", "#b45aff", "#ff7ab8", "#ffffff"];
    for (let i = 0; i < n; i++) this.burst(x + (Math.random() - 0.5) * 3, 0.5, z + (Math.random() - 0.5) * 3, cols[i % cols.length], 1, 7, 0.09, 6);
  }
  smoke(x: number, z: number, n = 3, col = "#eef0f6") {
    _c.set(col);
    for (let i = 0; i < n; i++) {
      const p = this.puffs.find((q) => !q.on); if (!p) return;
      p.x = x + (Math.random() - 0.5) * 0.3; p.y = 0.2; p.z = z + (Math.random() - 0.5) * 0.3; p.vx = (Math.random() - 0.5) * 0.5; p.vz = (Math.random() - 0.5) * 0.5; p.vy = 0.5 + Math.random() * 0.5;
      p.life = p.max = 0.6 + Math.random() * 0.5; p.col.copy(_c); p.s = 0.1 + Math.random() * 0.08; p.on = true; p.g = 0; p.spin = 0;
    }
  }
  private puffs: Part[] = Array.from({ length: 120 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, on: false, g: 0, spin: 0 }));
  ripple(x: number, z: number, col: string) {
    const R = this.ripples.find((q) => q.t >= 1) ?? this.ripples[0];
    R.t = 0; R.m.position.set(x, 0.05, z); R.m.visible = true; (R.m.material as THREE.MeshBasicMaterial).color.set(col);
  }
  flash(c: Car, k = 1) { const v = this.cars.find((q) => q.car === c); if (v) v.flash = k; }
  hop(c: Car) { const v = this.cars.find((q) => q.car === c); if (v) v.hop = 1; }
  private tex(text: string, col: string) {
    const key = `${text}|${col}`;
    let t = this.texCache.get(key);
    if (!t) {
      const c = smoothText(text, col); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      if (this.texCache.size > 90) { this.texCache.forEach((v, k) => { if (k !== "Z|#bfe0ff") v.dispose(); }); const z = this.texCache.get("Z|#bfe0ff"); this.texCache.clear(); if (z) this.texCache.set("Z|#bfe0ff", z); }
      this.texCache.set(key, t);
    }
    return t;
  }
  text(x: number, y: number, z: number, text: string, col: string, big = false) {
    const t = this.texts.find((q) => !q.on) ?? this.texts[0];
    const tex = this.tex(text, col);
    const mat = t.s.material as THREE.SpriteMaterial; mat.map = tex; mat.needsUpdate = true;
    const img = tex.image as HTMLCanvasElement;
    t.x = x; t.y = y; t.z = z; t.t = 0; t.on = true; t.big = big;
    t.s.userData.aspect = img.width / img.height; t.s.visible = true;
  }

  /** the parked car under a screen point (CSS px), by its model */
  pick(sx: number, sy: number, w: World): Car | null {
    _p.set((sx / this.w) * 2 - 1, -(sy / this.h) * 2 + 1, 0.5);
    this.ray.setFromCamera(new THREE.Vector2(_p.x, _p.y), this.camera);
    const list: THREE.Object3D[] = [];
    for (const v of this.cars) if (v.car.lot === w.lotI && (v.car.state === "parked" || v.car.state === "bump") && v.mesh.visible) list.push(v.mesh);
    const hit = this.ray.intersectObjects(list, false)[0];
    if (hit) return this.cars.find((v) => v.mesh === hit.object)?.car ?? null;
    // a forgiving fallback: the ground point under the finger, a little above the ground
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    if (Math.abs(d.y) < 1e-4) return null;
    const t = (0.35 - o.y) / d.y;
    return w.carAt(o.x + d.x * t, o.z + d.z * t);
  }
  private ray = new THREE.Raycaster();

  // ---------------------------------------------------------------- the frame
  render(w: World, cam: Cam, dt: number) {
    dt = clamp(dt, 0, 0.05);
    this.time += dt;
    const t = this.time;
    U.uTime.value = t;
    cam.apply(this.camera);
    this.fog.near = cam.dist * 1.25; this.fog.far = cam.dist * 4.2 + 30;
    const lot = w.lot;
    if (this.pool) { this.pool.position.set(0.5, 0.04, lot.oz - 1.5); this.pool.scale.set(lot.w + 9, 1, lot.h + 12); }
    // the sun (and its shadow box) follows what the camera looks at
    this.sun.target.position.set(cam.tx, 0, cam.tz); this.sun.position.set(cam.tx + 10, 22, cam.tz + 14); this.sun.target.updateMatrixWorld();
    // the cars
    let sh = 0;
    const SH = this.inst.shadow, AR = this.inst.arrow, SE = this.inst.seat, KE = this.inst.key, LO = this.inst.lock;
    let ar = 0, se = 0, ke = 0, lo = 0, zi = 0;
    for (const v of this.cars) {
      const c = v.car;
      const show = c.state !== "gone" && Math.abs(c.lot - w.lotI) <= 1;
      v.mesh.visible = show;
      if (!show) continue;
      v.flash = Math.max(0, v.flash - dt * 3); v.hop = Math.max(0, v.hop - dt * 3.2);
      const moving = c.state === "drive" || c.state === "leave";
      const jig = c.shake > 0 ? Math.sin(t * 70) * c.shake * 0.08 : 0;
      const hopY = Math.sin(v.hop * Math.PI) * 0.18;
      const bob = moving ? Math.abs(Math.sin(t * 18 + c.id)) * 0.03 : 0;
      v.mesh.position.set(c.px + jig, c.py + hopY + bob, c.pz + jig * 0.6);
      const tilt = moving ? (c.reverse ? -0.03 : 0.04) : c.state === "bump" ? Math.sin(c.t * Math.PI * 2) * 0.12 : 0;
      v.mesh.rotation.set(0, c.yaw, tilt + (c.state === "tow" ? Math.sin(t * 9) * 0.15 : 0));
      const breathe = c.state === "parked" && c.awake ? 1 + Math.sin(t * 2.4 + c.id * 1.7) * 0.015 : 1;
      const sq = v.hop > 0 ? Math.sin(v.hop * Math.PI * 2) * 0.08 : 0;
      v.mesh.scale.set(1 + sq, breathe - sq, 1 + sq);
      // tint: sleepy and locked cars look dim; flashes and anger glow
      const dim = c.locked ? 0.6 : !c.awake ? 0.78 : 1;
      v.mat.color.setRGB(dim, dim, c.locked ? 0.7 : dim);
      const angry = c.mood === "angry" ? 0.22 + Math.sin(t * 16) * 0.12 : 0;
      v.mat.emissive.setRGB(v.flash * 0.55 + angry, v.flash * 0.55, v.flash * 0.45);
      // its shadow (a soft blob when there are no real shadows)
      if (!this.shadows && sh < 96) {
        _q.setFromAxisAngle(_up, c.yaw); _p.set(c.px + 0.08, 0.015, c.pz - 0.1); _s.set(c.len * 1.0 + 0.3, 1, 1.15);
        _m.compose(_p, _q, _s); SH.setMatrixAt(sh++, _m);
      }
      if (c.lot !== w.lotI) continue;
      // the arrow on its roof
      if (c.state === "parked" && ar < 64 && !c.locked) {
        _q.setFromAxisAngle(_up, c.yaw - Math.PI / 2); _p.set(c.px, v.top + 0.03, c.pz); _s.set(1, 1, 1);
        _m.compose(_p, _q, _s); AR.setMatrixAt(ar++, _m);
      }
      // the seat lights over a car in a bay
      if ((c.state === "bay" || (c.state === "drive" && c.bay >= 0)) && this.seatCol) {
        const n = c.seats, col = colorOf(c.color), gap = 0.13;
        for (let k = 0; k < n && se < 80; k++) {
          const row = n > 4 ? Math.floor(k / Math.ceil(n / 2)) : 0, per = n > 4 ? Math.ceil(n / 2) : n, kk = n > 4 ? k % per : k;
          _q.identity(); _p.set(c.px + (kk - (per - 1) / 2) * gap, v.top + 0.22 + row * gap, c.pz); _s.set(1, 1, 1);
          _m.compose(_p, _q, _s); SE.setMatrixAt(se, _m);
          if (k < c.riders) _c.set(col); else _c.setRGB(0.25, 0.25, 0.3);
          this.seatCol.setXYZ(se, _c.r, _c.g, _c.b); se++;
        }
      }
      // a sleepy driver, a lock, a key
      if (!c.awake && c.state === "parked" && zi < this.zs.length) {
        const s = this.zs[zi++], k = (t * 0.6 + c.id * 0.37) % 1;
        s.visible = true; s.position.set(c.px + 0.2 + k * 0.3, v.top + 0.2 + k * 0.7, c.pz);
        const hgt = cam.dist * 0.022 * (0.6 + k * 0.6); s.scale.set(hgt, hgt, 1); (s.material as THREE.SpriteMaterial).opacity = 1 - k;
      }
      if (c.locked && c.state === "parked" && lo < 16) {
        _q.setFromAxisAngle(_up, Math.sin(t * 2 + c.id) * 0.3); _p.set(c.px, v.top + 0.12 + Math.sin(t * 3 + c.id) * 0.04, c.pz); _s.set(1, 1, 1);
        _m.compose(_p, _q, _s); LO.setMatrixAt(lo++, _m);
      }
      if (c.key && c.state === "parked" && ke < 16) {
        _e.set(0, t * 2 + c.id, 0.6); _q.setFromEuler(_e); _p.set(c.px, v.top + 0.3 + Math.sin(t * 3 + c.id) * 0.06, c.pz); _s.set(1, 1, 1);
        _m.compose(_p, _q, _s); KE.setMatrixAt(ke++, _m);
      }
    }
    for (let i = zi; i < this.zs.length; i++) this.zs[i].visible = false;
    // ring traffic
    for (let i = 0; i < this.traffic.length; i++) {
      const m = this.traffic[i], tr = w.traffic[i];
      m.visible = !!tr;
      if (!tr) continue;
      m.position.set(tr.x, Math.abs(Math.sin(t * 16 + i)) * 0.02, tr.z); m.rotation.set(0, tr.yaw, 0);
      if (!this.shadows && sh < 96) { _q.setFromAxisAngle(_up, tr.yaw); _p.set(tr.x, 0.015, tr.z); _s.set(2.1, 1, 0.95); _m.compose(_p, _q, _s); SH.setMatrixAt(sh++, _m); }
    }
    // avenue cars heading south past the lot
    for (const d of this.deco) {
      d.z += d.v * dt;
      if (d.z > cam.tz + 22) d.z = cam.tz - 34 - Math.random() * 8;
      d.mesh.position.set(this.xa + 0.5, 0, d.z);
      if (!this.shadows && sh < 96) { _q.setFromAxisAngle(_up, -Math.PI / 2); _p.set(this.xa + 0.5, 0.015, d.z); _s.set(2.1, 1, 0.95); _m.compose(_p, _q, _s); SH.setMatrixAt(sh++, _m); }
    }
    SH.count = sh; SH.instanceMatrix.needsUpdate = true;
    AR.count = ar; AR.instanceMatrix.needsUpdate = true;
    SE.count = se; SE.instanceMatrix.needsUpdate = true; if (this.seatCol) this.seatCol.needsUpdate = true;
    LO.count = lo; LO.instanceMatrix.needsUpdate = true;
    KE.count = ke; KE.instanceMatrix.needsUpdate = true;
    // free bays glow
    const FR = this.inst.free; let fr = 0;
    if (w.active) for (const b of lot.bays) if (!b.car && fr < 8) { _q.identity(); _p.set(b.x, 0.03, b.z); const k = 0.9 + Math.sin(t * 4) * 0.08; _s.set(k, 1, k); _m.compose(_p, _q, _s); FR.setMatrixAt(fr++, _m); }
    FR.count = fr; FR.instanceMatrix.needsUpdate = true;
    // coins
    const CO = this.inst.coin; let co = 0;
    for (const q of lot.coins) {
      if (q.got || co >= 48) continue;
      _e.set(0, t * 2.5 + q.x, 0); _q.setFromEuler(_e); _p.set(q.x - lot.w / 2 + 0.5, 0.35 + Math.sin(t * 3 + q.y) * 0.06, lot.oz + q.y - lot.h / 2 + 0.5); _s.set(1, 1, 1);
      _m.compose(_p, _q, _s); CO.setMatrixAt(co++, _m);
    }
    CO.count = co; CO.instanceMatrix.needsUpdate = true;
    // the people: the queue, those walking to a car, and passers-by
    this.people.forEach((m) => { m.count = 0; });
    let qi = 0;
    for (const p of lot.queue) { if (qi++ > 70) break; this.person(p, 0, t); }
    for (const p of lot.boarding) this.person(p, 1, t);
    for (const wk of this.walkers) {
      wk.z += wk.v * wk.dir * dt; wk.hop += dt * 9;
      if (wk.z > cam.tz + 20) wk.z = cam.tz - 30; if (wk.z < cam.tz - 30) wk.z = cam.tz + 20;
      wk.x = wk.lane === 0 ? this.xa + 1.1 + WALK / 2 : wk.lane === 1 ? this.xa - 1.1 - WALK / 2 : this.xa + 1.1 + WALK / 2 + 0.25;
      this.place(`${wk.style}|${wk.col}|0`, wk.style, wk.col, 0, wk.x, Math.abs(Math.sin(wk.hop)) * 0.05, wk.z, wk.dir > 0 ? 0 : Math.PI);
    }
    this.people.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    // particles
    let n = 0;
    for (const p of this.parts) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02 && p.g > 0) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const k = p.g < 0 ? 0.5 + (1 - p.life / p.max) : Math.min(1, (p.life / p.max) * 2.5);
      _e.set(p.spin * t, p.spin * t * 0.7, 0); _q.setFromEuler(_e); _p.set(p.x, p.y, p.z); _s.setScalar(p.s * k * 1.4);
      _m.compose(_p, _q, _s); this.partMesh.setMatrixAt(n, _m); this.partMesh.setColorAt(n, p.col); n++;
    }
    this.partMesh.count = n; this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
    // exhaust puffs: grow and fade as they rise
    let pn = 0;
    for (const p of this.puffs) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = 1 - p.life / p.max;
      _q.identity(); _p.set(p.x, p.y, p.z); _s.setScalar(p.s * (0.6 + k * 1.6) * (k > 0.7 ? (1 - k) / 0.3 : 1));
      _m.compose(_p, _q, _s); this.puffMesh.setMatrixAt(pn, _m); this.puffMesh.setColorAt(pn, p.col); pn++;
    }
    this.puffMesh.count = pn; this.puffMesh.instanceMatrix.needsUpdate = true; if (this.puffMesh.instanceColor) this.puffMesh.instanceColor.needsUpdate = true;
    // tap ripples
    for (const R of this.ripples) {
      if (R.t >= 1) continue;
      R.t = Math.min(1, R.t + dt * 2.2);
      const s = 0.3 + R.t * 0.9; R.m.scale.set(s, s, s); (R.m.material as THREE.MeshBasicMaterial).opacity = (1 - R.t) * 0.8;
      if (R.t >= 1) R.m.visible = false;
    }
    // weather round the camera
    if (this.weather && this.wPos && this.wVel) {
      const P = this.wPos, V = this.wVel, cx = cam.tx, cz = cam.tz;
      for (let i = 0; i < P.length; i += 3) {
        P[i] += (V[i] + Math.sin(t * 0.8 + i) * 0.3) * dt; P[i + 1] += V[i + 1] * dt; P[i + 2] += V[i + 2] * dt;
        if (P[i + 1] < 0) P[i + 1] += 14; if (P[i + 1] > 14) P[i + 1] -= 14;
        if (P[i] < cx - 16) P[i] += 32; if (P[i] > cx + 16) P[i] -= 32;
        if (P[i + 2] < cz - 18) P[i + 2] += 32; if (P[i + 2] > cz + 14) P[i + 2] -= 32;
      }
      (this.weather.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }
    // floating text
    for (const x of this.texts) {
      if (!x.on) continue;
      x.t += dt; x.y += dt * (x.big ? 0.6 : 0.9);
      const life = x.big ? 1.5 : 1.0;
      if (x.t > life) { x.on = false; x.s.visible = false; continue; }
      const hgt = cam.dist * (x.big ? 0.05 : 0.032) * (x.t < 0.15 ? 0.6 + x.t * 2.6 : 1);
      x.s.position.set(x.x, x.y, x.z); x.s.scale.set(hgt * (x.s.userData.aspect as number), hgt, 1);
      (x.s.material as THREE.SpriteMaterial).opacity = x.t > life - 0.3 ? (life - x.t) / 0.3 : 1;
    }
    this.renderer.render(this.scene, this.camera);
  }
  private person(p: Person, walking: number, t: number) {
    const style = p.style, col = colorOf(p.color);
    const moving = Math.hypot(p.tx - p.x, p.tz - p.z) > 0.05;
    const face = moving ? Math.atan2(p.tx - p.x, p.tz - p.z) : walking ? 0 : Math.PI / 2;
    const y = moving ? Math.abs(Math.sin(p.hop)) * 0.07 : Math.max(0, Math.sin(t * 3 + p.id)) * 0.015;
    this.place(`${style}|${col}|${p.seed % 3}`, style, col, p.seed % 3, p.x, y, p.z, face);
  }
  private place(key: string, style: PStyle, col: string, v: number, x: number, y: number, z: number, face: number) {
    let m = this.people.get(key);
    if (!m) { m = new THREE.InstancedMesh(this.personGeo(style, col, v), this.statMat, 72); m.count = 0; m.frustumCulled = false; m.castShadow = this.shadows; this.stage.add(m); this.people.set(key, m); }
    if (m.count >= 72) return;
    _q.setFromAxisAngle(_up, face); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s); m.setMatrixAt(m.count++, _m);
  }

  dispose() {
    this.clearStage();
    this.geoCache.forEach((g) => g.dispose()); this.geoCache.clear();
    this.statMat.dispose();
    this.gov.dispose();
    this.partMesh.geometry.dispose(); (this.partMesh.material as THREE.Material).dispose();
    this.puffMesh.geometry.dispose(); (this.puffMesh.material as THREE.Material).dispose();
    this.scene.environment?.dispose();
    for (const x of this.texts) (x.s.material as THREE.SpriteMaterial).dispose();
    for (const R of this.ripples) { R.m.geometry.dispose(); (R.m.material as THREE.Material).dispose(); }
    this.texCache.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** the site's rounded display font (falls back to the system UI font) */
function fontFamily() {
  const v = typeof document !== "undefined" ? getComputedStyle(document.body).getPropertyValue("--font-fredoka").trim() : "";
  return v ? `${v}, system-ui, sans-serif` : "system-ui, sans-serif";
}
/** floating text: bold rounded letters with a dark outline */
function smoothText(text: string, col: string): HTMLCanvasElement {
  const c = document.createElement("canvas"), px = 56;
  const g = c.getContext("2d")!;
  const font = `700 ${px}px ${fontFamily()}`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 24;
  c.width = w; c.height = px + 28;
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  g.lineWidth = 10; g.strokeStyle = "rgba(24,16,48,0.92)"; g.strokeText(text, w / 2, c.height / 2 + 2);
  g.fillStyle = col; g.fillText(text, w / 2, c.height / 2);
  return c;
}
/** a soft round shadow */
function blobTex() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d")!; const rg = g.createRadialGradient(32, 32, 6, 32, 32, 32);
  rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
