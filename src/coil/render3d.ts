// Coilfeast — the 3D renderer. Each stage builds its table: a giant plate with the world's floor painted on it, a
// raised rim, the table round it, giant cutlery, cups and foods standing about, the world's landmark dish towering
// over the far side, a sky and things floating in the air. Every frame it draws what moves: glossy snakes (bodies as
// instanced spheres in their skin's pattern, heads with eyes that look where they're going, hats, shields, team rings,
// name tags), every bite of food (36 food models, bobbing and spinning), glowing leftovers, golden dishes, coins,
// hearts and power-ups, the table hazards (syrup, speed pads, grills that heat up, pepper clouds, forks stabbing down),
// the royale zone wall, the golden plate, particles, shock rings and pop-up text.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { disposeArt, floorTex, glowTex, grillTex, padTex, pepperTex, ringTex, shadowTex, skyTex, syrupTex, tableTex, textCanvas, zoneTex } from "./art";
import type { CoilCam } from "./camera";
import { coinGeo, foodGeo, hatGeo, heartGeo, powerGeo, propGeo } from "./models";
import { clamp, hash, Rng } from "./rng";
import type { Skin } from "./skins";
import { FOOD_KINDS, WORLDS, type World as WorldDef } from "./worlds";
import { MAXSEG, POWER_COLORS, grillState, type PowerKind, type World } from "./world";

/** sim units → three units */
export const S = 1 / 16;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const M = (x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => { _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); return _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)); };

class Pool {
  mesh: THREE.InstancedMesh; n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number, colors = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false;
    if (colors) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, c?: THREE.Color) { if (this.n >= this.max) return; this.mesh.setMatrixAt(this.n, m); if (c && this.mesh.instanceColor) this.mesh.setColorAt(this.n, c); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; g: number }
interface Ring { mesh: THREE.Mesh; t: number; max: number; r: number }
interface Txt { sp: THREE.Sprite; t: number; x: number; z: number; big: boolean; ar: number }
interface Fork { g: THREE.Object3D; x: number; z: number; t: number }
interface Glow { pos: Float32Array; col: Float32Array; pts: THREE.Points; n: number; max: number }

/** per-segment colours of a skin's pattern (cached) */
const patCache = new Map<string, Float32Array>();
function skinColors(sk: Skin): Float32Array {
  let a = patCache.get(sk.id);
  if (a) return a;
  a = new Float32Array(MAXSEG * 3);
  const cols = sk.cols.map((c) => new THREE.Color(c));
  const n = cols.length;
  for (let i = 0; i < MAXSEG; i++) {
    let c = cols[0];
    const t = _c;
    switch (sk.pattern) {
      case "stripes": c = cols[Math.floor(i / 3) % n]; break;
      case "bands": c = cols[Math.floor(i / 7) % n]; break;
      case "spots": c = i % 9 === 4 || i % 9 === 5 ? cols[1 % n] : cols[0]; if (n > 2 && i % 9 === 0) c = cols[2]; break;
      case "zigzag": c = cols[(i % 4 < 2 ? 0 : 1) % n]; break;
      case "tips": c = i < 4 ? cols[1 % n] : i % 10 === 0 && n > 2 ? cols[2] : cols[0]; break;
      case "rainbow": { const f = (i / 5) % n, k = Math.floor(f); t.copy(cols[k]).lerp(cols[(k + 1) % n], f - k); c = t; break; }
      case "gradient": { const f = (Math.sin(i * 0.12) * 0.5 + 0.5) * (n - 1), k = Math.min(n - 2, Math.floor(f)); t.copy(cols[k]).lerp(cols[Math.min(n - 1, k + 1)], f - k); c = t; break; }
      case "solid": c = cols[0]; break;
    }
    a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b;
  }
  patCache.set(sk.id, a);
  return a;
}

interface SnakeView { hat: THREE.Mesh | null; hatKey: string; tag: THREE.Sprite | null; tagKey: string }

export class Coil3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 900);
  readonly q: Quality;
  private gov: FrameGovernor; private basePr = 1;
  private composer: EffectComposer | null = null;
  private w = 1; private h = 1;
  private time = 0;
  private world!: World; private W!: WorldDef;
  private stage = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#ffffff", "#806a5a", 1.15);
  private sun = new THREE.DirectionalLight("#ffffff", 1.7);
  private foodMat: THREE.Material; private goldMat: THREE.Material; private snakeMat: THREE.Material;
  private body: Pool; private eyes: Pool; private pupils: Pool; private shadows: Pool; private bubbles: Pool; private teamRings: Pool;
  private foods = new Map<number, Pool>();
  private golden = new Map<number, Pool>();
  private orbs: Pool; private orbGlow: Glow; private pickGlow: Glow;
  private coins: Pool; private hearts: Pool; private powers = new Map<PowerKind, Pool>();
  private padPool: Pool | null = null; private syrupPool: Pool | null = null; private pepperPool: Pool | null = null;
  private grillPool: Pool | null = null; private grillHeat: Pool | null = null;
  private stabRings: Pool; private forks: Fork[] = []; private forkGeo: THREE.BufferGeometry;
  private zoneWall: THREE.Mesh; private zoneShade: THREE.Mesh;
  private plateRing: THREE.Mesh; private plateFill: THREE.Mesh; private plateBeam: THREE.Mesh; private plateCrown: THREE.Sprite;
  private meArrow: THREE.Mesh;
  private air: THREE.Points | null = null; private airVel = new THREE.Vector3(); private airKind = "";
  private views = new Map<number, SnakeView>();
  private hatCache = new Map<string, THREE.BufferGeometry>();
  private tagCache = new Map<string, THREE.Texture>();
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private rings: Ring[] = [];
  private texts: Txt[] = [];
  private flash = 0;
  /** name tags over rivals (off for key art) */
  tags = true;
  /** view radius around the camera target (sim units), for culling */
  private viewR = 900;
  readonly target = new THREE.Vector3();

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none", display: "block" });
    this.sun.position.set(-40, 90, 30);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.stage);
    const low = quality === "low";
    if (!low) { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.foodMat = low ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.7 });
    this.goldMat = low ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#ffb020", emissiveIntensity: 0.35 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.35, emissive: "#ffb020", emissiveIntensity: 0.35, envMapIntensity: 1.2 });
    this.snakeMat = low ? new THREE.MeshLambertMaterial({ color: "#ffffff" }) : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.26, metalness: 0.04, envMapIntensity: 1.1 });
    const add = (c: string, op = 1, map: THREE.Texture | null = null) => new THREE.MeshBasicMaterial({ color: c, map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const segs = low ? 10 : 16;
    const ball = new THREE.SphereGeometry(1, segs, Math.round(segs * 0.7));
    const cap = low ? 3600 : 7000;
    this.body = new Pool(ball, this.snakeMat, cap, true);
    this.eyes = new Pool(new THREE.SphereGeometry(1, 12, 9), low ? new THREE.MeshLambertMaterial({ color: "#ffffff" }) : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.15 }), 160, true);
    this.pupils = new Pool(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 160, true);
    this.shadows = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.75 }), low ? 700 : 1400);
    this.bubbles = new Pool(new THREE.SphereGeometry(1, 16, 12), add("#5ad8ff", 0.28), 40);
    this.teamRings = new Pool(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), add("#ffffff", 0.75), 60, true);
    this.orbs = new Pool(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 1600, true);
    this.orbGlow = this.glowPoints(1600, 1.6);
    this.pickGlow = this.glowPoints(80, 3.2);
    this.coins = new Pool(coinGeo(), this.foodMat, 120);
    this.hearts = new Pool(heartGeo(), this.foodMat, 8);
    for (const k of ["magnet", "turbo", "shield", "ghost", "double"] as PowerKind[]) { const p = new Pool(powerGeo(k), this.foodMat, 8); this.powers.set(k, p); this.scene.add(p.mesh); }
    this.stabRings = new Pool(new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2), add("#ff3a4a", 0.85, null), 12);
    this.forkGeo = propGeo("fork", "#d8dce4").clone().rotateX(-Math.PI / 2);
    this.zoneWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), add("#ff4a8a", 0.7, (() => { const t = zoneTex().clone(); t.needsUpdate = true; t.repeat.set(24, 1); return t; })()));
    this.zoneWall.visible = false;
    this.zoneShade = new THREE.Mesh(new THREE.RingGeometry(1, 40, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#300818", transparent: true, opacity: 0.45, depthWrite: false }));
    this.zoneShade.visible = false; this.zoneShade.position.y = 0.06;
    this.plateRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2), add("#ffd84a", 0.95));
    this.plateFill = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), add("#ffb83a", 0.18));
    this.plateBeam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0), add("#ffd84a", 0.12));
    this.plateCrown = this.iconSprite("👑", 2.4);
    for (const o of [this.plateRing, this.plateFill, this.plateBeam, this.plateCrown]) o.visible = false;
    this.plateRing.position.y = this.plateFill.position.y = 0.07;
    this.meArrow = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), add("#ffffff", 0.55));
    this.meArrow.position.y = 0.05;
    const maxP = low ? 260 : 600;
    this.partMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), maxP); this.partMesh.count = 0; this.partMesh.frustumCulled = false;
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxP * 3), 3);
    for (const p of [this.body, this.eyes, this.pupils, this.shadows, this.bubbles, this.teamRings, this.orbs, this.coins, this.hearts, this.stabRings]) this.scene.add(p.mesh);
    this.scene.add(this.orbGlow.pts, this.pickGlow.pts, this.zoneWall, this.zoneShade, this.plateRing, this.plateFill, this.plateBeam, this.plateCrown, this.meArrow, this.partMesh);
    if (quality === "high" && !isPhone()) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.45, 0.9));
      this.composer.addPass(new OutputPass());
    }
  }

  private glowPoints(max: number, size: number): Glow {
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    pts.frustumCulled = false;
    return { pos, col, pts, n: 0, max };
  }
  private glowAdd(g: Glow, x: number, y: number, z: number, c: THREE.Color, k = 1) {
    if (g.n >= g.max) return;
    const i = g.n++ * 3;
    g.pos[i] = x; g.pos[i + 1] = y; g.pos[i + 2] = z; g.col[i] = c.r * k; g.col[i + 1] = c.g * k; g.col[i + 2] = c.b * k;
  }
  private glowEnd(g: Glow) {
    const geo = g.pts.geometry;
    geo.setDrawRange(0, g.n);
    (geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    g.n = 0;
  }
  private iconSprite(icon: string, size: number) {
    const C = document.createElement("canvas"); C.width = 128; C.height = 128; const g = C.getContext("2d")!;
    g.font = "100px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(icon, 64, 72);
    const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.scale.set(size, size, 1);
    return sp;
  }

  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); this.composer?.setSize(this.w, this.h); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h;
    this.camera.fov = this.camera.aspect < 1 ? 58 : 46;
    this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }
  /** the camera distance (sim units) that shows about this much table round your snake */
  baseDist() {
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    return Math.max(165 / t, 155 / (t * this.aspect));
  }

  // ---------------------------------------------------------------- a new stage: build the table
  setWorld(w: World) {
    this.world = w;
    const d = w.def;
    this.W = WORLDS[d.world];
    const W = this.W, W2 = WORLDS[d.world2];
    for (const c of [...this.stage.children]) { this.stage.remove(c); c.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && !(m.geometry as THREE.BufferGeometry & { keep?: boolean }).keep) m.geometry.dispose(); }); }
    for (const p of [...this.foods.values(), ...this.golden.values()]) { this.scene.remove(p.mesh); p.mesh.dispose(); }
    this.foods.clear(); this.golden.clear();
    for (const p of [this.padPool, this.syrupPool, this.pepperPool, this.grillPool, this.grillHeat]) if (p) { this.scene.remove(p.mesh); p.mesh.dispose(); }
    this.padPool = this.syrupPool = this.pepperPool = this.grillPool = this.grillHeat = null;
    for (const f of this.forks) this.scene.remove(f.g);
    this.forks = [];
    for (const v of this.views.values()) { if (v.hat) this.scene.remove(v.hat); if (v.tag) this.scene.remove(v.tag); }
    this.views.clear();
    this.parts.length = 0;
    for (const r of this.rings) this.scene.remove(r.mesh);
    this.rings = [];
    for (const t of this.texts) { this.scene.remove(t.sp); t.sp.material.dispose(); }
    this.texts = [];
    const low = this.q === "low";
    const R = w.R * S;
    const rng = new Rng(hash(d.n, 404));
    // light and air
    const night = w.mods.has("night");
    const dim = clamp(W.dim + (night ? 0.4 : 0), 0, 0.75);
    this.hemi.color.set(W.sky[1]); this.hemi.groundColor.set(W.table); this.hemi.intensity = 1.2 * (1 - dim * 0.75);
    this.sun.color.set(W.sun); this.sun.intensity = 1.8 * (1 - dim * 0.8);
    this.renderer.toneMappingExposure = 1.08 - dim * 0.2;
    this.scene.fog = new THREE.Fog(new THREE.Color(W.fog).multiplyScalar(1 - dim * 0.5), R * 1.6 + 60, R * 3.2 + 260);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex(night ? "#0a0a1e" : W.sky[0], night ? "#2a1a3a" : W.sky[1]), side: THREE.BackSide, fog: false, depthWrite: false }));
    this.stage.add(sky);
    // the table
    const tt = tableTex(W.table).clone(); tt.needsUpdate = true; tt.repeat.set(60, 60);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), low ? new THREE.MeshLambertMaterial({ map: tt }) : new THREE.MeshStandardMaterial({ map: tt, roughness: 0.85 }));
    table.position.y = -1.4;
    this.stage.add(table);
    // the plate: its floor, a thick edge and a raised rim
    const ft = floorTex(W.floor, W.floorCols).clone(); ft.needsUpdate = true;
    const rep = Math.max(4, Math.round((R * 2) / 14)); ft.repeat.set(rep, rep);
    const floorMat = low ? new THREE.MeshLambertMaterial({ map: ft }) : new THREE.MeshStandardMaterial({ map: ft, roughness: 0.62, metalness: 0, envMapIntensity: 0.35 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(R + 0.6, 128).rotateX(-Math.PI / 2), floorMat);
    // the floor UVs run across the whole disc
    this.stage.add(floor);
    const rimMat = low ? new THREE.MeshLambertMaterial({ color: W.rim[0] }) : new THREE.MeshStandardMaterial({ color: W.rim[0], roughness: 0.18, metalness: 0.05, envMapIntensity: 1.3 });
    const bandMat = low ? new THREE.MeshLambertMaterial({ color: W.rim[1] }) : new THREE.MeshStandardMaterial({ color: W.rim[1], roughness: 0.25, metalness: 0.1 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 1.3, 1.25, 14, 160).rotateX(Math.PI / 2), rimMat); rim.scale.y = 0.75; rim.position.y = 0.2;
    const band = new THREE.Mesh(new THREE.TorusGeometry(R + 0.55, 0.22, 8, 160).rotateX(Math.PI / 2), bandMat); band.position.y = 0.12;
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(R + 3.6, R + 2.2, 1.5, 128, 1, true), rimMat); outer.position.y = -0.65;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(R + 2.6, 0.6, 8, 160).rotateX(Math.PI / 2), rimMat); lip.position.y = 0.05; lip.scale.y = 0.6;
    this.stage.add(rim, band, outer, lip);
    // giant props and foods round the plate, the landmark dish on the far side
    const propMat = this.foodMat;
    const place = (geo: THREE.BufferGeometry, a: number, dist: number, sc: number, ry: number, keep = true) => {
      const m = new THREE.Mesh(geo, propMat);
      m.position.set(Math.cos(a) * dist, -1.4, Math.sin(a) * dist); m.rotation.y = ry; m.scale.setScalar(sc);
      if (keep) (geo as THREE.BufferGeometry & { keep?: boolean }).keep = true;
      this.stage.add(m);
      return m;
    };
    const nProps = low ? 8 : 14;
    for (let i = 0; i < nProps; i++) {
      const a = (i / nProps) * Math.PI * 2 + rng.next() * 0.3;
      const pk = W.props[i % W.props.length];
      const g = propGeo(pk, W.propCol);
      const flat = pk === "fork" || pk === "spoon" || pk === "knife" || pk === "plate";
      place(g, a, R + (flat ? 9 : 12) + rng.next() * 14, flat ? 16 + rng.next() * 6 : 9 + rng.next() * 7, flat ? -a + Math.PI / 2 + (rng.next() - 0.5) * 0.4 : rng.next() * 6, false);
    }
    const giant = [...W.foods, ...(d.remix ? W2.foods : [])];
    for (let i = 0; i < (low ? 6 : 10); i++) {
      const a = rng.next() * Math.PI * 2;
      place(foodGeo(rng.pick(giant)), a, R + 18 + rng.next() * 30, 8 + rng.next() * 9, rng.next() * 6);
    }
    const lm = place(foodGeo(W.landmark), -Math.PI / 2 + (rng.next() - 0.5) * 0.5, R + 70, 46, rng.next() * 6);
    lm.position.y = -1.6;
    if (d.remix) place(foodGeo(W2.landmark), -Math.PI / 2 + 0.9, R + 90, 38, rng.next() * 6);
    // floating air
    this.buildAir(W.air, W.airCol, night);
    // food models for this stage
    const kinds = new Set<number>([...W.foods, ...(d.remix ? W2.foods : [])].map((f) => FOOD_KINDS.indexOf(f)));
    for (const k of kinds) { const p = new Pool(foodGeo(FOOD_KINDS[k]), this.foodMat, 900); this.foods.set(k, p); this.scene.add(p.mesh); }
    const gk = FOOD_KINDS.indexOf(W.golden);
    const gp = new Pool(foodGeo(W.golden), this.goldMat, 12); this.golden.set(gk, gp); this.scene.add(gp.mesh);
    // hazards on the floor
    const has = (k: string) => w.pools.some((p) => p.kind === k);
    if (has("pad")) { this.padPool = new Pool(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), add2("#5affd8", 0.85, padTex()), 24, false); }
    if (has("syrup")) { const c = W.id === "choco" ? "#5a2a14" : W.id === "frosty" ? "#ff8ac4" : W.id === "biryani" ? "#e89a2a" : "#c8641a"; this.syrupPool = new Pool(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), low ? new THREE.MeshLambertMaterial({ map: syrupTex(c), transparent: true }) : new THREE.MeshStandardMaterial({ map: syrupTex(c), transparent: true, roughness: 0.08, metalness: 0.1, envMapIntensity: 1.4 }), 24); }
    if (has("pepper")) this.pepperPool = new Pool(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pepperTex(), transparent: true, depthWrite: false }), 24);
    if (has("grill")) {
      this.grillPool = new Pool(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: grillTex() }), 24);
      this.grillHeat = new Pool(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), add2("#ff4a1a", 1, glowTex()), 24, true);
    }
    for (const p of [this.padPool, this.syrupPool, this.pepperPool, this.grillPool, this.grillHeat]) if (p) this.scene.add(p.mesh);
    this.zoneWall.visible = this.zoneShade.visible = w.zone.on;
    for (const o of [this.plateRing, this.plateFill, this.plateBeam, this.plateCrown]) o.visible = d.kind === "plate";
    this.time = 0;
  }

  private buildAir(kind: string, col: string, night: boolean) {
    if (this.air) { this.scene.remove(this.air); this.air.geometry.dispose(); (this.air.material as THREE.Material).dispose(); this.air = null; }
    const n = this.q === "low" ? 90 : 220;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 120; pos[i * 3 + 1] = Math.random() * 30; pos[i * 3 + 2] = (Math.random() - 0.5) * 120; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const glowy = night || kind === "fireflies" || kind === "embers" || kind === "sparks" || kind === "stars";
    const size = kind === "snow" || kind === "petals" || kind === "leaves" || kind === "confetti" || kind === "popcorn" ? 0.55 : kind === "bubbles" ? 0.9 : 0.4;
    this.air = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: col, size, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: glowy ? 0.95 : 0.75, blending: glowy ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.air.frustumCulled = false;
    this.airKind = kind;
    const v: Record<string, [number, number, number]> = { steam: [0, 2.2, 0], sprinkles: [0.3, -2.2, 0.2], petals: [1.2, -1.1, 0.4], spice: [0.8, 0.4, 0.3], confetti: [0.4, -2.6, 0.2], leaves: [1.6, -1, 0.5], sparks: [0, 3, 0], snow: [0.3, -1.6, 0.1], flour: [0.2, -0.5, 0.2], fireflies: [0.2, 0.3, 0.2], embers: [0.3, 2.4, 0.1], pollen: [0.5, 0.2, 0.3], popcorn: [0, -3.2, 0], bubbles: [0.1, 1.6, 0], stars: [0, 0, 0] };
    this.airVel.set(...(v[kind] ?? [0, 0.5, 0]));
    this.scene.add(this.air);
  }

  // ---------------------------------------------------------------- effects (sim coordinates)
  burst(x: number, y: number, n: number, cols: string[], speed: number, life: number, size = 1, up = 0) {
    const max = this.partMesh.instanceMatrix.count;
    for (let i = 0; i < n && this.parts.length < max; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * speed * S;
      this.parts.push({ x: x * S, y: 0.4 + Math.random() * 0.4, z: y * S, vx: Math.cos(a) * v, vy: (2 + Math.random() * 4 + up * S * 0.6) * 0.9, vz: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), max: life, col: new THREE.Color(cols[i % cols.length]), s: (0.08 + Math.random() * 0.12) * size, g: 9 });
    }
  }
  ring(x: number, y: number, r: number, col: string) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, map: ringTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    m.position.set(x * S, 0.12, y * S);
    this.scene.add(m);
    this.rings.push({ mesh: m, t: 0, max: 0.55, r: r * S });
  }
  text(x: number, y: number, s: string, col: string, big = false) {
    let tex = this.tagCache.get(`t:${s}:${col}`);
    let ar = 1;
    const c = textCanvas(s, col, big ? 64 : 46);
    ar = c.width / c.height;
    if (!tex) { tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; if (this.tagCache.size < 120) this.tagCache.set(`t:${s}:${col}`, tex); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    sp.renderOrder = 10;
    this.scene.add(sp);
    this.texts.push({ sp, t: 0, x: x * S, z: y * S, big, ar });
    if (this.texts.length > 10) { const o = this.texts.shift()!; this.scene.remove(o.sp); o.sp.material.dispose(); }
  }
  flashScreen(k: number) { this.flash = Math.max(this.flash, k); }
  get flashLevel() { return this.flash; }

  // ---------------------------------------------------------------- the frame
  render(w: World, cam: CoilCam, dt: number) {
    this.time += dt;
    const t = this.time;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    // camera
    const tx = (cam.x + cam.ox) * S, tz = (cam.y + cam.oy) * S;
    const dist = cam.dist * S;
    this.target.set(tx, 0, tz);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    this.camera.position.set(tx + Math.sin(cam.yaw) * cp * dist, sp * dist, tz + Math.cos(cam.yaw) * cp * dist);
    this.camera.lookAt(tx, 0, tz);
    this.viewR = cam.dist * (this.aspect < 1 ? 1.25 : 1.6) + 120;
    this.sun.position.set(tx - 40, 90, tz + 30); this.sun.target.position.set(tx, 0, tz);
    this.drawSnakes(w, t);
    this.drawFood(w, t);
    this.drawPicks(w, t);
    this.drawHazards(w, t, dt);
    this.drawGoals(w, t);
    this.drawFx(dt);
    // air drifts round the camera
    if (this.air) {
      const p = this.air.geometry.getAttribute("position") as THREE.BufferAttribute, a = p.array as Float32Array;
      const v = this.airVel, wob = this.airKind === "fireflies" || this.airKind === "pollen" || this.airKind === "petals" || this.airKind === "leaves";
      for (let i = 0; i < a.length; i += 3) {
        a[i] += (v.x + (wob ? Math.sin(t * 1.3 + i) * 0.8 : 0)) * dt + w.wind.x * S * dt; a[i + 1] += v.y * dt; a[i + 2] += (v.z + (wob ? Math.cos(t * 1.1 + i) * 0.8 : 0)) * dt + w.wind.y * S * dt;
        if (a[i + 1] > 30) a[i + 1] = 0; if (a[i + 1] < 0) a[i + 1] = 30;
        const dx = a[i] - tx, dz = a[i + 2] - tz;
        if (dx > 60) a[i] -= 120; else if (dx < -60) a[i] += 120;
        if (dz > 60) a[i + 2] -= 120; else if (dz < -60) a[i + 2] += 120;
      }
      p.needsUpdate = true;
    }
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  private inView(x: number, y: number, pad = 0) {
    const dx = x * S - this.target.x, dz = y * S - this.target.z, r = (this.viewR + pad) * S;
    return dx * dx + dz * dz < r * r;
  }

  private drawSnakes(w: World, t: number) {
    const B = this.body, E = this.eyes, P = this.pupils, SH = this.shadows, BU = this.bubbles, TR = this.teamRings;
    B.begin(); E.begin(); P.begin(); SH.begin(); BU.begin(); TR.begin();
    const low = this.q === "low";
    const seen = new Set<number>();
    let tagsShown = 0;
    // nearest first (so tags go to the closest rivals)
    const list = w.snakes.filter((s) => s.alive);
    list.sort((a, b) => Math.hypot(a.x * S - this.target.x, a.y * S - this.target.z) - Math.hypot(b.x * S - this.target.x, b.y * S - this.target.z));
    for (const s of list) {
      seen.add(s.id);
      const view = this.views.get(s.id) ?? { hat: null, hatKey: "", tag: null, tagKey: "" };
      this.views.set(s.id, view);
      const blink = s.invuln > 0 && s.invuln < 50 && Math.floor(t * 10) % 2 === 0;
      const ghost = s.ghost > 0;
      const cols = skinColors(s.skin);
      const r = s.r * S;
      const hurt = s.boss && s.boss.hurt > 0 && Math.floor(t * 16) % 2 === 0;
      const visible = this.inView(s.x, s.y, s.n * s.spacing);
      if (visible && !blink) {
        // the body: tail first so the head draws over it
        const n = s.n, step = low || n > 240 ? 2 : 1;
        for (let i = n - 1; i >= 1; i -= step) {
          const x = s.seg[i * 2], y = s.seg[i * 2 + 1];
          if (!this.inView(x, y, 40)) continue;
          const f = i / n, taper = f > 0.7 ? 1 - (f - 0.7) * 1.8 : 1;
          const rr = r * taper * (s.gulp > 0 && Math.abs(i - s.gulp) < 3 ? 1.28 : 1);
          if (ghost && i % 2) continue;
          const bob = Math.sin(t * 7 - i * 0.45 + s.bob) * 0.04 * r;
          _c.setRGB(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]);
          if (ghost) _c.lerp(WHITE, 0.55);
          if (hurt) _c.set("#ffffff");
          B.add(M(x * S, rr * 0.86 + bob, y * S, 0, rr, rr * 0.92, rr), _c);
          if (i % 5 === 0) SH.add(M(x * S, 0.03, y * S, 0, rr * 3.2, 1, rr * 3.2));
        }
        // the head: a bit bigger, longer, with eyes
        const hx = s.x * S, hz = s.y * S, a = s.ang, ca = Math.cos(a), sa = Math.sin(a);
        const chomp = s.eatT > 0 ? 1 + Math.sin(s.eatT * 28) * 0.08 : 1;
        const hr = r * 1.2 * chomp;
        const hy = hr * 0.8;
        _c.setRGB(cols[0], cols[1], cols[2]); if (ghost) _c.lerp(WHITE, 0.55); if (hurt) _c.set("#ffffff");
        B.add(M(hx, hy, hz, -a + Math.PI / 2, hr, hr * 0.85, hr * 1.18), _c);
        SH.add(M(hx, 0.03, hz, 0, hr * 3.4, 1, hr * 3.4));
        // eyes: on top, toward the front; pupils look where the snake wants to go
        const look = s.want, lx = Math.cos(look), lz = Math.sin(look);
        const closed = s.blinkT < 0;
        for (const side of [-1, 1]) {
          const px = -sa * side, pz = ca * side;
          const ex = hx + ca * hr * 0.55 + px * hr * 0.5, ez = hz + sa * hr * 0.55 + pz * hr * 0.5, ey = hy + hr * 0.55;
          _c.set(s.skin.eye);
          E.add(M(ex, ey, ez, 0, hr * 0.36, closed ? hr * 0.06 : hr * 0.36, hr * 0.36), _c);
          if (!closed) { _c.set(s.skin.pupil); P.add(M(ex + lx * hr * 0.14, ey + hr * 0.12, ez + lz * hr * 0.14, 0, hr * 0.19, hr * 0.19, hr * 0.19), _c); }
        }
        // hat
        const hk = s.boss ? `crown:${s.skin.hatCol}` : `${s.skin.hat}:${s.skin.hatCol}`;
        if (view.hatKey !== hk) {
          if (view.hat) this.scene.remove(view.hat);
          view.hat = null; view.hatKey = hk;
          const [kind, col] = hk.split(":") as [Skin["hat"], string];
          let g = this.hatCache.get(hk);
          if (g === undefined) { g = hatGeo(kind, col) ?? undefined; if (g) this.hatCache.set(hk, g); }
          if (g) { view.hat = new THREE.Mesh(g, this.foodMat); this.scene.add(view.hat); }
        }
        if (view.hat) { view.hat.visible = true; view.hat.position.set(hx, hy - hr * 0.2, hz); view.hat.rotation.set(0, -a + Math.PI / 2, 0); view.hat.scale.setScalar(hr); }
        if (s.shield > 0 && (s.shield > 2 || Math.floor(t * 8) % 2 === 0)) BU.add(M(hx, hy, hz, t, hr * 2.1, hr * 2.1, hr * 2.1));
        if (s.team) TR.add(M(hx, 0.05, hz, 0, hr * 2.4, 1, hr * 2.4), _c.set(s.team === 1 ? "#3ab0ff" : "#ff4a5a"));
        if (s.player) { this.meArrow.visible = true; this.meArrow.position.set(hx, 0.05, hz); const k = 2.6 + Math.sin(t * 5) * 0.25; this.meArrow.scale.set(hr * k, 1, hr * k); }
        // name tags over the nearest rivals
        const showTag = this.tags && !s.player && !s.minion && (s.boss || tagsShown < 6);
        if (showTag) {
          tagsShown++;
          const key = s.boss ? `${s.name}` : s.name;
          const col = s.boss ? "#ff6a7a" : s.team === 1 ? "#8ad8ff" : s.team === 2 ? "#ff9aa8" : "#ffffff";
          if (view.tagKey !== key + col) {
            if (view.tag) { this.scene.remove(view.tag); view.tag.material.dispose(); }
            const c = textCanvas(key, col, s.boss ? 56 : 40);
            const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
            view.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.92 }));
            const h = s.boss ? 1.6 : 0.9; view.tag.scale.set((h * c.width) / c.height, h, 1);
            view.tagKey = key + col;
            this.scene.add(view.tag);
          }
          view.tag!.visible = true;
          view.tag!.position.set(hx, hy + hr * 2.2 + (s.boss ? 1.4 : 0.6), hz);
        } else if (view.tag) view.tag.visible = false;
      } else {
        if (view.hat) view.hat.visible = false;
        if (view.tag) view.tag.visible = false;
      }
    }
    if (!w.player.alive) this.meArrow.visible = false;
    // views of snakes that are gone
    for (const [id, v] of this.views) if (!seen.has(id)) { if (v.hat) this.scene.remove(v.hat); if (v.tag) { this.scene.remove(v.tag); v.tag.material.dispose(); } this.views.delete(id); }
    B.end(); E.end(); P.end(); SH.end(); BU.end(); TR.end();
  }

  private drawFood(w: World, t: number) {
    for (const p of this.foods.values()) p.begin();
    for (const p of this.golden.values()) p.begin();
    this.orbs.begin();
    const night = w.mods.has("night");
    for (const f of w.food) {
      if (f.v <= 0 || !this.inView(f.x, f.y)) continue;
      const pop = f.t < 0.3 ? Math.sin((f.t / 0.3) * Math.PI * 0.75) / 0.707 : 1;
      if (f.kind === 2) {
        // leftovers: glowing orbs in the snake's colours, fading at the end
        const fade = f.t > 34 ? clamp((40 - f.t) / 6, 0, 1) : 1;
        const rr = (0.2 + Math.min(4, f.v) * 0.05) * pop * fade;
        const y = 0.3 + Math.sin(t * 3 + f.spin) * 0.06;
        _c.set(f.col);
        this.orbs.add(M(f.x * S, y, f.y * S, 0, rr, rr, rr), _c);
        this.glowAdd(this.orbGlow, f.x * S, y, f.y * S, _c, (night ? 1 : 0.6) * fade);
        continue;
      }
      if (f.kind === 1) {
        const g = this.golden.values().next().value;
        if (!g) continue;
        const sc = 2.1 * pop + Math.sin(t * 3) * 0.08;
        g.add(M(f.x * S, 0.15 + Math.sin(t * 2) * 0.12, f.y * S, f.spin + t * 0.8, sc, sc, sc));
        this.glowAdd(this.pickGlow, f.x * S, 1.2, f.y * S, GOLD, 1.4);
        continue;
      }
      const pool = this.foods.get(f.m);
      if (!pool) continue;
      const sc = (f.v >= 2 ? 1.6 : 1.1) * pop;
      pool.add(M(f.x * S, 0.06 + Math.sin(t * 2.2 + f.spin) * 0.05 + 0.05, f.y * S, f.spin + t * 0.5, sc, sc, sc));
      if (night && f.v >= 2) this.glowAdd(this.orbGlow, f.x * S, 0.4, f.y * S, _c.set("#ffe8a0"), 0.5);
    }
    for (const p of this.foods.values()) p.end();
    for (const p of this.golden.values()) p.end();
    this.orbs.end();
    this.glowEnd(this.orbGlow);
  }

  private drawPicks(w: World, t: number) {
    this.coins.begin(); this.hearts.begin();
    for (const p of this.powers.values()) p.begin();
    for (const p of w.picks) {
      if (!this.inView(p.x, p.y)) continue;
      const pop = p.t < 0.35 ? clamp(p.t / 0.35, 0, 1) : 1;
      const x = p.x * S, z = p.y * S;
      if (p.kind === "coin") { this.coins.add(M(x, 0.55 + Math.sin(t * 3 + p.x) * 0.1, z, t * 3 + p.x * 0.1, 0.55 * pop, 0.55 * pop, 0.55 * pop)); this.glowAdd(this.pickGlow, x, 0.55, z, GOLD, 0.25); }
      else if (p.kind === "heart") { this.hearts.add(M(x, 0.9 + Math.sin(t * 3) * 0.15, z, t * 2, 1.1 * pop, 1.1 * pop, 1.1 * pop)); this.glowAdd(this.pickGlow, x, 0.9, z, _c.set("#ff4a6a"), 0.9); }
      else if (p.power) { const pp = this.powers.get(p.power)!; pp.add(M(x, 0.9 + Math.sin(t * 3 + 1) * 0.15, z, t * 1.6, 1.25 * pop, 1.25 * pop, 1.25 * pop)); this.glowAdd(this.pickGlow, x, 0.9, z, _c.set(POWER_COLORS[p.power]), 1); }
    }
    this.coins.end(); this.hearts.end();
    for (const p of this.powers.values()) p.end();
    this.glowEnd(this.pickGlow);
  }

  private drawHazards(w: World, t: number, dt: number) {
    const pad = this.padPool, syr = this.syrupPool, pep = this.pepperPool, gr = this.grillPool, gh = this.grillHeat;
    pad?.begin(); syr?.begin(); pep?.begin(); gr?.begin(); gh?.begin();
    for (const p of w.pools) {
      const r = p.r * S, x = p.x * S, z = p.y * S;
      if (p.kind === "pad" && pad) { const k = 1 + Math.sin(t * 6 + p.phase) * 0.06; pad.add(M(x, 0.04, z, -p.ang + Math.PI / 2, r * k, 1, r * k)); }
      else if (p.kind === "syrup" && syr) syr.add(M(x, 0.035, z, p.ang, r, 1, r * 0.92));
      else if (p.kind === "pepper" && pep) pep.add(M(x, 0.05 + Math.sin(t + p.phase) * 0.02, z, t * 0.4 + p.phase, r * (1 + Math.sin(t * 2 + p.phase) * 0.05), 1, r));
      else if (p.kind === "grill" && gr && gh) {
        gr.add(M(x, 0.03, z, p.ang, r, 1, r));
        const st = grillState(p, w.t), heat = st === 2 ? 1 : st === 1 ? 0.35 + Math.sin(t * 14) * 0.2 : 0;
        if (heat > 0) { _c.setRGB(heat, heat * 0.45, heat * 0.1); gh.add(M(x, 0.06, z, 0, r * 1.25, 1, r * 1.25), _c); }
      }
    }
    pad?.end(); syr?.end(); pep?.end(); gr?.end(); gh?.end();
    // fork stabs: a red ring that tightens, then the fork comes down
    this.stabRings.begin();
    for (const m of w.stabs) {
      const k = clamp(1 - m.t / 1.5, 0, 1), rr = m.r * S * (1.6 - k * 0.6);
      _c.setRGB(1, 0.2 + 0.2 * Math.sin(t * 20), 0.25);
      this.stabRings.add(M(m.x * S, 0.08, m.y * S, t, rr, 1, rr), _c);
      let f = this.forks.find((o) => Math.abs(o.x - m.x) < 1 && Math.abs(o.z - m.y) < 1);
      if (!f) { const g = new THREE.Mesh(this.forkGeo, this.foodMat); g.scale.setScalar(4.2); this.scene.add(g); f = { g, x: m.x, z: m.y, t: 0 }; this.forks.push(f); }
      f.t = m.t;
      f.g.position.set(m.x * S, 0.4 + Math.max(0, m.t - 0.05) * 22, m.y * S);
      f.g.visible = m.t < 0.9;
    }
    for (let i = this.forks.length - 1; i >= 0; i--) {
      const f = this.forks[i];
      if (!w.stabs.some((m) => Math.abs(f.x - m.x) < 1 && Math.abs(f.z - m.y) < 1)) {
        // after the stab the fork lifts away
        f.t -= dt;
        f.g.position.y = 0.4 + Math.max(0, -f.t - 0.25) * 30;
        if (f.t < -1.2) { this.scene.remove(f.g); this.forks.splice(i, 1); }
      }
    }
    this.stabRings.end();
    // the royale zone
    if (w.zone.on) {
      const r = w.zone.r * S;
      this.zoneWall.scale.set(r, 7 + Math.sin(t * 2) * 0.4, r);
      const mat = this.zoneWall.material as THREE.MeshBasicMaterial;
      if (mat.map) mat.map.offset.x = t * 0.05;
      this.zoneShade.scale.set(r, 1, r);
    }
  }

  private drawGoals(w: World, t: number) {
    if (w.def.kind === "plate") {
      const pl = w.plate, r = pl.r * S, x = pl.x * S, z = pl.y * S;
      const col = pl.inside ? (pl.contested ? "#ff8a3a" : "#7affa8") : "#ffd84a";
      for (const o of [this.plateRing, this.plateFill, this.plateBeam]) { o.position.x = x; o.position.z = z; ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(col); }
      this.plateRing.scale.set(r, 1, r); this.plateFill.scale.set(r, 1, r);
      this.plateBeam.scale.set(r * 0.98, 16 + Math.sin(t * 2) * 1, r * 0.98);
      this.plateCrown.position.set(x, 4 + Math.sin(t * 2.5) * 0.4, z);
    }
  }

  private drawFx(dt: number) {
    // particles
    const pm = this.partMesh;
    let n = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
      const k = clamp(p.life / p.max, 0, 1), s = p.s * (0.4 + k * 0.6);
      pm.setMatrixAt(n, M(p.x, p.y, p.z, p.life * 6, s, s, s, p.life * 4));
      pm.setColorAt(n, p.col);
      n++;
    }
    pm.count = n; pm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const k = r.t / r.max;
      if (k >= 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose(); this.rings.splice(i, 1); continue; }
      const s = r.r * (0.3 + k * 0.9);
      r.mesh.scale.set(s, 1, s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const x = this.texts[i];
      x.t += dt;
      const dur = x.big ? 1.4 : 1;
      if (x.t > dur) { this.scene.remove(x.sp); x.sp.material.dispose(); this.texts.splice(i, 1); continue; }
      const k = x.t / dur, h = x.big ? 2.2 : 1.4;
      const pop = k < 0.12 ? k / 0.12 * 1.2 : k < 0.2 ? 1.2 - (k - 0.12) * 2.5 : 1;
      x.sp.position.set(x.x, 3 + k * 3.2, x.z);
      x.sp.scale.set(h * x.ar * pop, h * pop, 1);
      x.sp.material.opacity = k > 0.75 ? (1 - k) / 0.25 : 1;
    }
  }

  /** where a sim point is on the screen (css px), and whether it's in front of the camera */
  project(x: number, y: number): { x: number; y: number; on: boolean } {
    _v.set(x * S, 0.5, y * S).project(this.camera);
    return { x: (_v.x * 0.5 + 0.5) * this.w, y: (-_v.y * 0.5 + 0.5) * this.h, on: _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1 };
  }

  dispose() {
    this.gov.dispose();
    this.composer?.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); });
    for (const t of this.tagCache.values()) t.dispose();
    disposeArt();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

const WHITE = new THREE.Color("#ffffff");
const GOLD = new THREE.Color("#ffc83a");
function add2(c: string, op: number, map: THREE.Texture | null) {
  return new THREE.MeshBasicMaterial({ color: c, map, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}
