// Honk Out — the 3D renderer. The street is drawn in real 3D, then shown at a low resolution and scaled up with no
// smoothing, so every cube stays a crisp pixel ("3D pixel art"). Each lot sits in its own city block: a painted
// ground (grass, the ring road, parking stalls, the pickup bays, a tiled plaza for the queue, the avenue, cross
// streets, crossings and the shadows of everything standing on it), curbs, rows of district buildings facing the
// street, trees, lamps and street things, queue rails and a bus stop. Far up the avenue the district's skyline, hills
// and clouds close the view. On top: the vehicle characters (one mesh each, they lurch, bump, hop and get towed), the
// passengers (instanced per look), seat lights over cars in the bays, arrows, sleepy Zs, locks and keys, coins,
// traffic, avenue cars and walkers, weather, confetti, smoke and floating pixel text. Night districts light their
// windows, lamps and headlights.
import * as THREE from "three";
import { FrameGovernor, pixelRatioFor, type Quality } from "@/lib/perf";
import type { Cam } from "./camera";
import { Rng, clamp, hash, mix, shade } from "./core";
import { textCanvas } from "./font";
import { COLORS, VIP, type Land } from "./lands";
import { VSPEC, buildingGrid, itemGrid, personGrid, propGrid, treeGrid, vehicleGrid, type PStyle, type PropKind, type TreeKind, type VType } from "./models";
import { VIP_COLOR } from "./puzzle";
import { Grid, geometryOf } from "./voxel";
import { BAY_DZ, LANE, Q_DZ, SPACING, type Car, type Lot, type Person, type World } from "./world";

const PPU = 10;            // ground texture pixels per unit (one pixel = one voxel)
const SX = 24;             // half-width of a painted ground section
const RING = LANE * 2;     // the ring road's width
const WALK = 0.6;          // sidewalk width
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0);
const U = { uTime: { value: 0 }, uNight: { value: 0 } };
export const colorOf = (c: number) => (c === VIP_COLOR ? VIP : COLORS[c] ?? "#ffffff");

/** Lambert with vertex colours; at night lit windows, lamps and headlights glow (picked out by their warm colour) */
function voxMat(extra?: THREE.MeshLambertMaterialParameters) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...extra });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { float rr = max(vColor.r, 0.01); float gr = vColor.g / rr; float br = vColor.b / rr;
        float lit = step(0.62, vColor.r) * step(0.72, gr) * step(0.3, br) * step(br, 0.52);
        totalEmissiveRadiance += vColor.rgb * lit * uNight * 1.6; }`);
  };
  m.customProgramCacheKey = () => "honk-vox";
  return m;
}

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

interface CarView { car: Car; mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; top: number; flash: number; hop: number }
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
  private fullPr = 1;
  private w = 1; private h = 1;
  private stage = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#ffffff", "#6a7a5a", 1.5);
  private amb = new THREE.AmbientLight("#ffffff", 0.7);
  private sun = new THREE.DirectionalLight("#ffffff", 2.0);
  private fog = new THREE.Fog("#cfe8ff", 40, 160);
  private land!: Land;
  private landKey = "";
  private geoCache = new Map<string, THREE.BufferGeometry>();
  private statMat = voxMat();
  private cars: CarView[] = [];
  private traffic: THREE.Mesh[] = [];
  private deco: Deco[] = [];
  private walkers: Walker[] = [];
  private people = new Map<string, THREE.InstancedMesh>();
  private inst: Record<string, THREE.InstancedMesh> = {};
  private seatCol: THREE.InstancedBufferAttribute | null = null;
  private zs: THREE.Sprite[] = [];
  private ripples: { m: THREE.Mesh; t: number }[] = [];
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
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
    // pixel art: no anti-aliasing — the low-resolution buffer scaled up with crisp pixels is the look
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(pixelRatioFor(quality));
    this.fullPr = this.renderer.getPixelRatio();
    this.gov = new FrameGovernor((k) => { this.applySize(k); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none", imageRendering: "pixelated" });
    const sc = this.scene;
    sc.fog = this.fog;
    sc.add(this.hemi, this.amb, this.sun, this.sun.target, this.stage);
    this.sun.position.set(14, 30, 22);
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.partMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), 240);
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(240 * 3), 3);
    this.partMesh.frustumCulled = false; this.partMesh.count = 0;
    for (let i = 0; i < 240; i++) this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, on: false, g: 0, spin: 0 });
    sc.add(this.partMesh);
    for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 10; sc.add(s); this.texts.push({ s, x: 0, y: 0, z: 0, t: 0, on: false, big: false }); }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; sc.add(m); this.ripples.push({ m, t: 1 });
    }
  }

  // ---------------------------------------------------------------- size: a small buffer, scaled up crisp
  private applySize(k: number) {
    // a fixed pixel height whatever the screen: that's the pixel size of the art (taller than the action games,
    // so every car and passenger stays readable on a phone)
    const target = this.q === "low" ? 400 : this.q === "medium" ? 500 : 580;
    const pr = clamp(target / Math.max(1, this.h), 0.12, this.fullPr) * k;
    this.renderer.setPixelRatio(pr);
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
  private vehicleGeo(type: VType, paint: string) {
    return this.geo(`v|${type}|${paint}`, () => { const g = vehicleGrid(type, paint, hash(type.length, paint.length, 7)); return geometryOf(g, 0.1, [g.sx / 2, 0, g.sz / 2], 0.04); });
  }
  private personGeo(style: PStyle, shirt: string, v: number) {
    return this.geo(`p|${style}|${shirt}|${v}`, () => { const g = personGrid(style, shirt, 11 + v * 31); return geometryOf(g, 0.058, [g.sx / 2, 0, g.sz / 2], 0.05); });
  }
  private buildingGeo(bi: number, v: number) {
    const b = this.land.buildings[bi % this.land.buildings.length];
    return this.geo(`b|${this.land.id}|${bi}|${v}`, () => { const g = buildingGrid(b.s, b.cols, hash(bi, v, 31)); return geometryOf(g, 1, [g.sx / 2, 0, g.sz / 2], 0.06); });
  }
  private treeGeo(kind: TreeKind, v: number) { return this.geo(`t|${kind}|${v}`, () => { const g = treeGrid(kind, 5 + v * 17); return geometryOf(g, 1, [g.sx / 2, 0, g.sz / 2], 0.08); }); }
  private propGeo(kind: PropKind, accent: string) { return this.geo(`r|${kind}|${accent}`, () => { const g = propGrid(kind, accent, 3); return geometryOf(g, 1, [g.sx / 2, 0, g.sz / 2], 0.05); }); }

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
    this.hemi.intensity = this.night ? 1.2 : 1.5; this.amb.intensity = this.night ? 0.7 : 0.7;
    this.sun.color.set(this.night ? "#b8c4ff" : L.sun); this.sun.intensity = this.night ? 1.1 : 2.0;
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
    far.rotation.x = -Math.PI / 2; far.position.set(0, -0.03, -w.lots.length * SPACING / 2); this.stage.add(far);
    // the blocks: one before the first lot, one per lot, one past the last
    const n = w.lots.length;
    for (let i = -1; i <= n; i++) this.block(w, i, r);
    this.skyline(w, r);
    this.built = n; this.rng = r;
    // the cars
    for (const lot of w.lots) for (const c of lot.cars) this.addCar(c);
    // ring traffic (traffic stages)
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(this.vehicleGeo("sedan", ["#e8e8f0", "#8a8a9a", "#3a3a4a", "#c8a050"][i % 4]), this.statMat); m.visible = false; this.stage.add(m); this.traffic.push(m); }
    // avenue cars going the other way, and people out walking
    for (let i = 0; i < 5; i++) {
      const t = r.pick(L.vehicles.filter((v) => VSPEC[v].len < 3).length ? L.vehicles.filter((v) => VSPEC[v].len < 3) : ["sedan" as VType]);
      const m = new THREE.Mesh(this.vehicleGeo(t, r.pick(["#f0f0f4", "#9a9aa8", "#4a4a58", "#d8c8a0", "#a85a4a"])), this.statMat);
      m.rotation.y = -Math.PI / 2; this.stage.add(m); this.deco.push({ mesh: m, z: r.range(-30, 20), v: r.range(4.5, 6.5) });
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
    const mat = voxMat();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(c.px, 0, c.pz); mesh.rotation.y = c.yaw;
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
      const s = Math.min(0.26, maxH / gh, maxW / gw);
      const fw = (side ? gd : gw) * s, fd = (side ? gw : gd) * s;
      let x: number, z: number;
      if (!side) { x = a + fw / 2; z = back ? line + fd / 2 : line - fd / 2; }
      else { z = a + fd / 2; x = rot > 0 ? line - fw / 2 : line + fw / 2; }
      M.add(g, x, 0, z, rot, s);
      shadows.push({ x, z, w: fw, d: fd, h: gh * s });
      return side ? fd : fw;
    };
    const tree = (x: number, z: number, s = 0.13) => { const k = r.pick(L.trees), g = this.treeGeo(k, r.int(0, 2)); M.add(g, x, 0, z, r.int(0, 3) * Math.PI / 2, s * r.range(0.85, 1.15)); shadows.push({ x, z, w: 1.2, d: 1.2, h: 2.2 }); };
    const prop = (k: PropKind, x: number, z: number, rot = 0, s = 0.1) => M.add(this.propGeo(k, L.buildings[0].cols[2] ?? "#ff5a5a"), x, 0, z, rot, s);
    const extra = L.props.filter((p) => p !== "lamp" && p !== "bench" && p !== "hydrant");
    // --- the ground
    const cv = document.createElement("canvas"); cv.width = SX * 2 * PPU; cv.height = SPACING * PPU;
    const g = cv.getContext("2d")!;
    const X = (x: number) => Math.round((x + SX) * PPU), Z = (z: number) => Math.round((z - zN) * PPU);
    const rect = (x0: number, z0: number, x1: number, z1: number, col: string) => { g.fillStyle = col; g.fillRect(X(x0), Z(z0), X(x1) - X(x0), Z(z1) - Z(z0)); };
    g.fillStyle = L.grass; g.fillRect(0, 0, cv.width, cv.height);
    for (let k = 0; k < 2600; k++) { g.fillStyle = k % 3 ? shade(L.grass, -0.08) : shade(L.grass, 0.1); g.fillRect(r.int(0, cv.width - 1), r.int(0, cv.height - 1), 1 + (k % 2), 1); }
    const walk = L.walk, walkD = shade(L.walk, -0.12), asph = L.asphalt, line = L.line;
    const tiles = (x0: number, z0: number, x1: number, z1: number) => {
      rect(x0, z0, x1, z1, walk);
      g.fillStyle = walkD;
      for (let x = X(x0); x < X(x1); x += 5) g.fillRect(x, Z(z0), 1, Z(z1) - Z(z0));
      for (let z = Z(z0); z < Z(z1); z += 5) g.fillRect(X(x0), z, X(x1) - X(x0), 1);
    };
    // the avenue and its sidewalks
    tiles(xa - 1.1 - WALK, zN, xa - 1.1, zS); tiles(xa + 1.1, zN, xa + 1.1 + WALK, zS);
    rect(xa - 1.1, zN, xa + 1.1, zS, asph);
    g.fillStyle = shade(asph, 0.08); for (let k = 0; k < 160; k++) g.fillRect(X(xa - 1.1) + r.int(0, 21), r.int(0, cv.height - 1), 1, 1);
    for (let z = zN; z < zS; z += 1.2) rect(xa - 0.05, z, xa + 0.05, z + 0.6, line);
    rect(xa - 1.0, zN, xa - 0.95, zS, shade(line, -0.2)); rect(xa + 0.95, zN, xa + 1.0, zS, shade(line, -0.2));
    // curbs along the avenue
    const CURB = shade(walk, -0.25);
    const curbZ = (x: number, z0: number, z1: number) => { if (z1 > z0) M.box(x - 0.06, 0, z0, x + 0.06, 0.1, z1, CURB); };
    const curbX = (z: number, x0: number, x1: number) => { if (x1 > x0) M.box(x0, 0, z - 0.06, x1, 0.1, z + 0.06, CURB); };
    curbZ(xa + 1.1, zN, zS);
    // lamps and trees along the avenue
    for (let z = zN + 2; z < zS; z += 6) { prop("lamp", xa - 1.1 - WALK / 2, z, Math.PI, 0.1); prop("lamp", xa + 1.1 + WALK / 2, z + 3, 0, 0.1); }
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
      for (let k = 0; k < 4; k++) prop(r.pick(extra.length ? extra : ["bush" as PropKind]), r.range(-SX + 2, xa - 3), zc + r.pick([-9.5, 9.6]), 0, 0.1);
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
      g.fillStyle = shade(walk, -0.2);
      for (let x = rx0; x < xa - 2; x += 1) for (let z = pz0 + 0.5; z < pz1; z += 1) if (((x * 7 + z * 3) | 0) % 3 === 0) g.fillRect(X(x) + 1, Z(z) + 1, 3, 3);
      // the ring road, the connector to the avenue and the bay pocket
      rect(rx0, rz0, rx1, rz1, asph);
      rect(rx1, z0 - LANE, xa - 1.1, z0 + LANE, asph);
      rect(b0, bz, b1, z0 - LANE + 0.01, asph);
      g.fillStyle = shade(asph, 0.07); for (let k = 0; k < 500; k++) g.fillRect(X(rx0) + r.int(0, X(rx1) - X(rx0)), Z(rz0) + r.int(0, Z(rz1) - Z(rz0)), 1, 1);
      // the lane line round the ring
      const dash = (ax: number, az: number, bx: number, bz2: number) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz2 - az) / 0.8)); for (let k = 0; k < n; k += 2) { const t0 = k / n, t1 = Math.min(1, (k + 1) / n); const x0 = ax + (bx - ax) * t0, x1 = ax + (bx - ax) * t1, zz0 = az + (bz2 - az) * t0, zz1 = az + (bz2 - az) * t1; rect(Math.min(x0, x1) - 0.04, Math.min(zz0, zz1) - 0.04, Math.max(x0, x1) + 0.04, Math.max(zz0, zz1) + 0.04, shade(line, -0.1)); } };
      const lx0 = -hw - LANE, lx1 = hw + LANE, lz0 = z0, lz1 = oz + hh + LANE;
      dash(lx0, lz0, lx0, lz1); dash(lx0, lz1, lx1, lz1); dash(lx1, lz1, lx1, lz0); dash(lx1, lz0, lx0, lz0);
      dash(lx1 + 1, lz0, xa - 1.1, lz0);
      // the lot: a lighter surface, stall lines, a yellow edge
      const lotCol = mix(asph, "#ffffff", 0.1);
      rect(-hw, oz - hh, hw, oz + hh, lotCol);
      g.fillStyle = shade(lotCol, -0.08); for (let k = 0; k < 260; k++) g.fillRect(X(-hw) + r.int(0, lot.w * PPU - 1), Z(oz - hh) + r.int(0, lot.h * PPU - 1), 1, 1);
      g.fillStyle = mix(lotCol, line, 0.45);
      for (let x = 1; x < lot.w; x++) for (let z = 0; z < lot.h; z++) { g.fillRect(X(-hw + x), Z(oz - hh + z) + 1, 1, 2); g.fillRect(X(-hw + x), Z(oz - hh + z + 1) - 3, 1, 2); }
      for (let z = 1; z < lot.h; z++) for (let x = 0; x < lot.w; x++) { g.fillRect(X(-hw + x) + 1, Z(oz - hh + z), 2, 1); g.fillRect(X(-hw + x + 1) - 3, Z(oz - hh + z), 2, 1); }
      g.strokeStyle = "#ffd23f"; g.lineWidth = 1;
      g.strokeRect(X(-hw) + 0.5, Z(oz - hh) + 0.5, lot.w * PPU - 1, lot.h * PPU - 1);
      // the pickup bays
      for (const b of lot.bays) {
        g.strokeStyle = "#ffffff"; g.strokeRect(X(b.x - 0.6) + 0.5, Z(bz) + 0.5, X(b.x + 0.6) - X(b.x - 0.6) - 1, Z(z0 - LANE) - Z(bz) - 1);
        g.fillStyle = "#ffd23f"; for (let k = 0; k < 3; k++) { const cz = Z(z0 - LANE) - 6 - k * 5; g.fillRect(X(b.x) - 3 + 1, cz, 2, 1); g.fillRect(X(b.x) - 2 + 1, cz - 1, 1, 1); g.fillRect(X(b.x) + 1, cz - 1, 1, 1); g.fillRect(X(b.x) + 1, cz, 2, 1); }
      }
      const pick = textCanvas("PICK UP", "#ffd23f", 1);
      g.drawImage(pick, X((b0 + b1) / 2) - pick.width / 2, Z(z0 - LANE * 0.2) - pick.height / 2);
      // the cross street to the south
      const cz = rz1 + WALK;
      rect(-SX, cz, xa - 1.1, cz + 2, asph);
      for (let x = -SX; x < xa - 1.1; x += 1.2) rect(x, cz + 0.95, x + 0.6, cz + 1.05, line);
      for (let x = rx0 + 0.4; x < rx0 + 2.4; x += 0.4) rect(x, cz + 0.1, x + 0.22, cz + 1.9, "#f0f0f0");
      tiles(-SX, cz + 2, xa - 1.1 - WALK, cz + 2 + WALK);
      // curbs
      curbZ(rx0 - WALK, rz0 - 0.01, rz1 + WALK); curbX(cz, -SX, xa - 1.1); curbX(cz + 2, -SX, xa - 1.1 - WALK);
      curbZ(xa - 1.1, zN, z0 - LANE); curbZ(xa - 1.1, z0 + LANE, cz); curbZ(xa - 1.1, cz + 2, zS);
      curbX(z0 - LANE, rx0 - WALK, b0); curbX(z0 - LANE, b1, xa - 1.1);
      curbZ(b0, bz, z0 - LANE); curbZ(b1, bz, z0 - LANE); curbX(bz, b0, b1);
      curbX(z0 + LANE, rx1, xa - 1.1);
      // bollards between the bays, the queue rails and the bus stop
      for (let k = 0; k <= lot.bays.length; k++) { const x = lot.bays[0].x - 0.66 + k * 1.32; M.box(x - 0.05, 0, bz - 0.05, x + 0.05, 0.35, bz + 0.05, "#ffd23f"); }
      const qx0 = lot.bays[lot.bays.length - 1].x + 1.6, qz = z0 - Q_DZ;
      for (const [zr, x0, x1] of [[qz + 0.32, qx0 - 13 * 0.52 - 0.3, qx0 + 0.3], [qz - 0.31, qx0 - 13 * 0.52 + 0.4, qx0 + 0.3], [qz - 0.93, qx0 - 13 * 0.52 - 0.3, qx0 - 0.4]] as [number, number, number][]) {
        for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 6) M.box(x - 0.035, 0, zr - 0.035, x + 0.035, 0.42, zr + 0.035, "#c8ccd8");
        M.box(x0, 0.33, zr - 0.02, x1, 0.37, zr + 0.02, "#e83a4a");
      }
      this.busStop(M, qx0 + 0.95, qz - 0.3);
      prop("bench", qx0 - 13 * 0.52 - 1.4, pz0 + 0.5, 0, 0.1); prop("hydrant", rx0 - WALK / 2, z0 + 3, 0, 0.1);
      // trees and lamps round the ring
      for (let z = rz0 + 1.5; z < rz1; z += 3.2) { tree(rx0 - WALK - 1.0, z); if (z > z0 + LANE + 1) tree(rx1 + WALK + 0.7, z, 0.1); }
      for (let x = rx0 + 1; x < rx1; x += 3.4) prop("lamp", x, rz1 + WALK / 2, Math.PI / 2, 0.1);
      // the cones on the lot
      for (const c of lot.cones) M.add(this.propGeo("cone", "#ff7a1a"), -hw + c.x + 0.5, 0, oz - hh + c.y + 0.5, 0, 0.08);
      // the west side: two rows of buildings facing the lot, the second taller
      for (let z = pz0; z < cz - 1;) z += bld(Math.PI / 2, rx0 - WALK - 2.0, z, 8, 3.8) + 0.35;
      for (let z = pz0 - 1; z < zS - 1;) z += bld(Math.PI / 2, rx0 - WALK - 6.6, z, 16, 4.4) + 0.6;
      // behind the queue (the backdrop at the top of the screen): a row of shops facing the plaza
      for (let x = rx0 - WALK + 0.2; x < xa - 4.4;) x += bld(0, pz0 - 0.3, x, 9, 3.8) + 0.3;
      // houses south of the cross street (low, so they never hide the lot)
      for (let x = -SX + 1; x < xa - 5;) x += bld(0, cz + 2 + WALK + 0.4, x, 3.5, 3.8, true) + 0.6;
      for (let k = 0; k < 3; k++) prop(r.pick(extra.length ? extra : ["bush" as PropKind]), rx0 - WALK - 0.6, pz0 + 1 + k * 1.2, 0, 0.1);
      prop(r.pick(extra.length ? extra : ["flowers" as PropKind]), qx0 + 2.2, pz1 - 0.6, 0, 0.1);
    }
    // building shadows: painted once, softly, onto the ground (the sun is behind the camera, to the right)
    const sh = document.createElement("canvas"); sh.width = cv.width; sh.height = cv.height;
    const sg = sh.getContext("2d")!; sg.fillStyle = "#000000";
    for (const s of shadows) {
      const steps = 6, dx = -s.h * 0.22, dz = -s.h * 0.32;
      for (let k = 0; k <= steps; k++) { const t = k / steps; sg.fillRect(X(s.x - s.w / 2 + dx * t), Z(s.z - s.d / 2 + dz * t), Math.round(s.w * PPU), Math.round(s.d * PPU)); }
    }
    g.globalAlpha = this.night ? 0.18 : 0.26; g.drawImage(sh, 0, 0); g.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(SX * 2, SPACING), new THREE.MeshLambertMaterial({ map: tex }));
    plane.rotation.x = -Math.PI / 2; plane.position.set(0, 0, oz);
    this.stage.add(plane);
    const objs: THREE.Object3D[] = [plane];
    const geo = M.build();
    if (geo) { const m = new THREE.Mesh(geo, this.statMat); this.stage.add(m); objs.push(m); }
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
  private busStop(M: Merge, x: number, z: number) {
    const g = new Grid(12, 24, 9);
    g.box(0, 0, 0, 0, 20, 0, "#5a5a6a"); g.box(11, 0, 0, 11, 20, 0, "#5a5a6a");
    g.box(0, 21, 0, 11, 22, 8, "#3a7aff"); g.box(0, 23, 0, 11, 23, 8, "#2a5ad8");
    g.box(1, 4, 0, 10, 18, 0, "#bfe8ff"); g.box(1, 4, 0, 10, 4, 0, "#8ab0c8");
    g.box(2, 6, 4, 9, 6, 7, "#a8642a");
    g.box(5, 23, 9, 6, 23, 9, "#ffd23f");
    const geo = geometryOf(g, 1, [6, 0, 4.5], 0.04);
    M.add(geo, x, 0, z, -Math.PI / 2, 0.075);
    geo.dispose();
    // the sign
    M.box(x + 0.55, 0, z + 0.55, x + 0.6, 1.3, z + 0.6, "#5a5a6a");
    M.box(x + 0.42, 1.1, z + 0.55, x + 0.74, 1.4, z + 0.62, "#ffd23f");
  }
  /** far up the avenue: the district's towers, hills and a few clouds */
  private skyline(w: World, r: Rng) {
    const L = this.land, M = new Merge();
    const zTop = -(w.lots.length + 0.5) * SPACING;
    for (let k = 0; k < 26; k++) {
      const x = r.range(-60, 60), z = zTop - r.range(12, 70);
      const bi = r.int(0, L.buildings.length - 1), g = this.buildingGeo(bi, r.int(0, 3)), bb = g.boundingBox!;
      M.add(g, x, 0, z, r.int(0, 3) * Math.PI / 2, Math.min(0.55, 22 / bb.max.y) * r.range(0.7, 1.2));
    }
    // clouds
    const cg = new Grid(20, 6, 12);
    cg.blob(6, 2, 6, 6, 3, 5, "#ffffff"); cg.blob(12, 3, 6, 6, 3.5, 5, "#ffffff"); cg.blob(15, 2, 5, 4, 2.5, 4, "#f0f4ff");
    const cloud = geometryOf(cg, 1, [10, 0, 6], 0.02);
    for (let k = 0; k < 9; k++) M.add(cloud, r.range(-80, 80), r.range(26, 40), zTop - r.range(20, 120), 0, r.range(0.7, 1.4));
    cloud.dispose();
    const geo = M.build();
    this.sky = [];
    if (geo) { const m = new THREE.Mesh(geo, this.statMat); this.stage.add(m); this.sky.push(m); }
    // hills: a painted backdrop far away
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 48;
    const g = cv.getContext("2d")!;
    const hillA = this.night ? shade(L.grass, -0.65) : mix(L.grass, L.sky[1], 0.55), hillB = this.night ? shade(L.grass, -0.55) : mix(L.grass, L.sky[1], 0.3);
    for (const [col, amp, base, f] of [[hillA, 14, 22, 0.05], [hillB, 10, 32, 0.08]] as [string, number, number, number][]) {
      g.fillStyle = col;
      for (let x = 0; x < 256; x++) { const y = base - Math.sin(x * f + base) * amp * 0.5 - Math.sin(x * f * 2.3) * amp * 0.25; g.fillRect(x, Math.round(y), 1, 48); }
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(640, 64), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
    back.position.set(0, 8, zTop - 220); back.renderOrder = -5;
    this.stage.add(back); this.sky.push(back);
  }
  private overlays() {
    const mk = (key: string, geo: THREE.BufferGeometry, cap: number, mat?: THREE.Material) => {
      const m = new THREE.InstancedMesh(geo, mat ?? this.statMat, cap); m.count = 0; m.frustumCulled = false; this.stage.add(m); this.inst[key] = m; return m;
    };
    mk("coin", geometryOf(itemGrid("coin"), 0.07, [3.5, 3.5, 1.5]), 48);
    mk("key", geometryOf(itemGrid("key", "#ffd23f"), 0.06, [4.5, 2, 1]), 16);
    mk("lock", geometryOf(itemGrid("lock", "#8a8a9a"), 0.07, [3.5, 0, 1.5]), 16);
    mk("shadow", new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 96, new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.26, depthWrite: false }));
    // arrows on the parked cars
    const ac = document.createElement("canvas"); ac.width = ac.height = 16;
    const ax = ac.getContext("2d")!;
    ax.fillStyle = "#ffffff"; ax.fillRect(6, 7, 4, 8); for (let y = 1; y <= 6; y++) ax.fillRect(8 - y, y, y * 2, 1);
    const at = new THREE.CanvasTexture(ac); at.magFilter = THREE.NearestFilter; at.minFilter = THREE.NearestFilter;
    mk("arrow", new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2), 64, new THREE.MeshBasicMaterial({ map: at, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    // seat lights over cars in the bays
    const seat = mk("seat", new THREE.BoxGeometry(0.1, 0.1, 0.1), 80, new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false }));
    this.seatCol = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3); seat.instanceColor = this.seatCol;
    // glow on the free bays
    mk("free", new THREE.PlaneGeometry(1.1, 2.3).rotateX(-Math.PI / 2), 8, new THREE.MeshBasicMaterial({ color: "#7affc8", transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    // sleepy Zs
    const zt = this.tex("Z", "#bfe0ff");
    for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zt, transparent: true, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 9; this.stage.add(s); this.zs.push(s); }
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
  smoke(x: number, z: number, n = 3, col = "#d8d8e0") {
    _c.set(col);
    for (let i = 0; i < n; i++) {
      const p = this.parts.find((q) => !q.on); if (!p) return;
      p.x = x + (Math.random() - 0.5) * 0.3; p.y = 0.2; p.z = z + (Math.random() - 0.5) * 0.3; p.vx = (Math.random() - 0.5) * 0.6; p.vz = (Math.random() - 0.5) * 0.6; p.vy = 0.6 + Math.random() * 0.6;
      p.life = p.max = 0.6 + Math.random() * 0.5; p.col.copy(_c); p.s = 0.12 + Math.random() * 0.1; p.on = true; p.g = -0.5; p.spin = 0;
    }
  }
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
      const c = textCanvas(text, col, 2); t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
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
      // its shadow
      if (sh < 96) {
        _q.setFromAxisAngle(_up, c.yaw); _p.set(c.px, 0.015, c.pz); _s.set(c.len * 1.0 + 0.1, 1, 0.95);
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
      if (sh < 96) { _q.setFromAxisAngle(_up, tr.yaw); _p.set(tr.x, 0.015, tr.z); _s.set(2.1, 1, 0.95); _m.compose(_p, _q, _s); SH.setMatrixAt(sh++, _m); }
    }
    // avenue cars heading south past the lot
    for (const d of this.deco) {
      d.z += d.v * dt;
      if (d.z > cam.tz + 22) d.z = cam.tz - 34 - Math.random() * 8;
      d.mesh.position.set(this.xa + 0.5, 0, d.z);
      if (sh < 96) { _q.setFromAxisAngle(_up, -Math.PI / 2); _p.set(this.xa + 0.5, 0.015, d.z); _s.set(2.1, 1, 0.95); _m.compose(_p, _q, _s); SH.setMatrixAt(sh++, _m); }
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
      _e.set(p.spin * t, p.spin * t * 0.7, 0); _q.setFromEuler(_e); _p.set(p.x, p.y, p.z); _s.setScalar(p.s * k);
      _m.compose(_p, _q, _s); this.partMesh.setMatrixAt(n, _m); this.partMesh.setColorAt(n, p.col); n++;
    }
    this.partMesh.count = n; this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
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
    if (!m) { m = new THREE.InstancedMesh(this.personGeo(style, col, v), this.statMat, 72); m.count = 0; m.frustumCulled = false; this.stage.add(m); this.people.set(key, m); }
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
    for (const x of this.texts) (x.s.material as THREE.SpriteMaterial).dispose();
    for (const R of this.ripples) { R.m.geometry.dispose(); (R.m.material as THREE.Material).dispose(); }
    this.texCache.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
