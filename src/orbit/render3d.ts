// Orbit Up — the 3D renderer: a bright, glossy space highway. The road is built in 64 m pieces as you go (a white
// painted top with chevrons, rails or kerbs, a thick coloured body, ramps lifting out of it, gaps cut into it), with
// floating islands, crystals, rings, gears or bubbles around it depending on the galaxy, a painted nebula sky with
// stars and giant planets on the horizon. On the road: your planet (its look changes as it evolves; an atmosphere
// glow, rings, a corona; a painted trail behind it), the rival planets with their green or red level tags, stardust,
// gold comets, power-ups, spinners, pendulums, sweepers, sliders, bars, flare vents, black holes, gates, warp pads,
// ice tunnels, checkpoint rings, guardians with eyes and the Star Tower's numbered crystal walls. Also glossy hearts,
// pits in the road (hazard-striped edges, a starry dark inside), solar wind arrows with fan pylons, pinball bumpers,
// asteroids falling onto red target rings, and speed streaks flying past as the road speeds up.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FrameGovernor, antialiasFor, pixelRatioFor, type Quality } from "@/lib/perf";
import type { OrbitCam } from "./camera";
import { Rng, clamp, hash, mix, shade } from "./core";
import { GALAXIES, type Galaxy } from "./galaxies";
import { R_OF, frameAt, type Frame, type Layout, type Obj } from "./level";
import { PLAYER_LOOK, RIVAL_SURF, fontFamily, glowCanvas, padCanvas, paintSurface, pitCanvas, roadCanvas, short, signCanvas, skyCanvas, stripeCanvas, swirlCanvas, tagCanvas, warnCanvas, windCanvas, type Surface } from "./planets";
import { PREP, ROW_GAP, gustPhase, rockFall, sliderU, spinHub, sweepAng, ventOn, ventWarn, rivalPos, type World } from "./world";

const CH = 64;
const AHEAD = 430, BEHIND = 50;
const _f: Frame = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, bank: 0, yaw: 0 };
const _v = new THREE.Vector3(), _u = new THREE.Vector3(), _l = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _p = { s: 0, u: 0 };
const COLS = ["#ffffff", "#ff4a8a", "#3ad0ff"];

/** a road point: s along, u across, h up */
export function roadPoint(L: Layout, s: number, u: number, h: number, out: THREE.Vector3) {
  frameAt(L, s, _f);
  const cb = Math.cos(_f.bank), sb = Math.sin(_f.bank);
  return out.set(_f.x + _f.rx * cb * u - _f.rx * sb * h, _f.y + sb * u + cb * h, _f.z + _f.rz * cb * u - _f.rz * sb * h);
}
/** the road's basis at s (right, up, back) as a rotation */
function roadQuat(L: Layout, s: number, out: THREE.Quaternion) {
  frameAt(L, s, _f);
  const cb = Math.cos(_f.bank), sb = Math.sin(_f.bank);
  _l.set(_f.rx * cb, sb, _f.rz * cb); _u.set(-_f.rx * sb, cb, -_f.rz * sb); _b.set(-_f.fx, 0, -_f.fz);
  _m.makeBasis(_l, _u, _b);
  return out.setFromRotationMatrix(_m);
}

/** merged vertex-coloured shapes (one draw per road piece's scenery) */
class Merge {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = [];
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: string, shadeTop = false) {
    const P = g.getAttribute("position"), N = g.getAttribute("normal"), I = g.getIndex();
    const base = this.pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m);
    _c.set(color);
    for (let i = 0; i < P.count; i++) {
      _v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m); this.pos.push(_v.x, _v.y, _v.z);
      _u.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize(); this.nor.push(_u.x, _u.y, _u.z);
      const k = shadeTop ? 0.75 + 0.35 * Math.max(0, _u.y) : 1;
      this.col.push(Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k));
    }
    if (I) for (let i = 0; i < I.count; i++) this.idx.push(base + I.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, col: string) {
    const base = this.pos.length / 3;
    _v.subVectors(b, a); _u.subVectors(d, a); _l.crossVectors(_v, _u).normalize();
    _c.set(col);
    for (const p of [a, b, c, d]) { this.pos.push(p.x, p.y, p.z); this.nor.push(_l.x, _l.y, _l.z); this.col.push(_c.r, _c.g, _c.b); }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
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

interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; on: boolean; g: number }
interface Txt { s: THREE.Sprite; x: number; y: number; z: number; t: number; on: boolean; big: boolean; follow: boolean }
interface OView { root: THREE.Object3D; parts: THREE.Object3D[]; tag?: THREE.Sprite; tagKey?: string; sign?: THREE.Mesh[]; signKey?: string; spin?: number; mats?: THREE.Material[] }
interface Streak { s: number; u: number; h: number; len: number }
const LONG = 160;

export class Orbit3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.3, 2600);
  readonly q: Quality;
  private gov: FrameGovernor;
  private basePr = 1;
  private w = 1; private h = 1;
  private hemi = new THREE.HemisphereLight("#ffffff", "#8a7aa8", 1.0);
  private amb = new THREE.AmbientLight("#ffffff", 0.4);
  private sun = new THREE.DirectionalLight("#ffffff", 2.0);
  private fog = new THREE.Fog("#ffd6f2", 80, 380);
  private G!: Galaxy; private G2!: Galaxy;
  private L!: Layout;
  private world!: World;
  private root = new THREE.Group();
  private skyMesh: THREE.Mesh; private stars: THREE.Points; private far = new THREE.Group();
  private roadMat!: THREE.MeshStandardMaterial;
  private bodyMat: THREE.Material;
  private decoMat: THREE.Material;
  private chunks = new Map<number, THREE.Object3D[]>();
  private views = new Map<number, OView>();
  private geo: Record<string, THREE.BufferGeometry> = {};
  private mats = new Map<string, THREE.Material>();
  private texs = new Map<string, THREE.CanvasTexture>();
  private dustMesh: THREE.InstancedMesh;
  private player = new THREE.Group();
  private ball: THREE.Mesh; private atmo: THREE.Mesh; private pring: THREE.Mesh; private corona: THREE.Sprite; private bubble: THREE.Mesh; private pshadow: THREE.Mesh;
  private ballQ = new THREE.Quaternion();
  private lookTier = -1;
  private trail: THREE.Mesh; private trailPts: THREE.Vector3[] = []; private trailLat: THREE.Vector3[] = []; private trailT = 0;
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private texts: Txt[] = [];
  private streakMesh: THREE.InstancedMesh; private streaks: Streak[] = [];
  private time = 0;
  /** where the planet is on screen (for the level number over it) */
  readonly ballScreen = { x: 0, y: 0, r: 0, on: false };
  readonly ballPos = new THREE.Vector3();

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    const sc = this.scene;
    sc.fog = this.fog;
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    sc.add(this.hemi, this.amb, this.sun, this.sun.target, this.root, this.far, this.player);
    this.bodyMat = quality === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0, envMapIntensity: 0.5 });
    this.decoMat = quality === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, envMapIntensity: 0.3 });
    // sky, stars
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2200, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
    this.skyMesh.renderOrder = -10; sc.add(this.skyMesh);
    const sp = new Float32Array(1400 * 3), r = new Rng(9);
    for (let i = 0; i < 1400; i++) { const a = r.range(0, Math.PI * 2), y = r.range(-0.2, 1), k = Math.sqrt(1 - y * y); sp[i * 3] = Math.cos(a) * k * 2000; sp[i * 3 + 1] = y * 2000; sp[i * 3 + 2] = Math.sin(a) * k * 2000; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffffff", size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.6, fog: false, depthWrite: false }));
    sc.add(this.stars);
    // shared shapes
    this.geo.sphere = new THREE.SphereGeometry(1, 32, 22);
    this.geo.dust = new THREE.IcosahedronGeometry(0.2, 1);
    this.geo.box = new THREE.BoxGeometry(1, 1, 1);
    this.geo.cyl = new THREE.CylinderGeometry(1, 1, 1, 18);
    this.geo.cone = new THREE.ConeGeometry(1, 1, 18);
    this.geo.plane = new THREE.PlaneGeometry(1, 1);
    this.geo.disc = new THREE.CircleGeometry(1, 40);
    this.geo.star = new THREE.OctahedronGeometry(0.5, 0);
    this.geo.rock = new THREE.IcosahedronGeometry(1, 1);
    this.geo.arch = new THREE.TorusGeometry(1, 0.05, 10, 48, Math.PI);
    // low-poly shapes for the scenery (merged into one mesh per road piece)
    this.geo.lump = new THREE.SphereGeometry(1, 14, 9);
    this.geo.lcone = new THREE.ConeGeometry(1, 1, 9);
    this.geo.lcyl = new THREE.CylinderGeometry(1, 1, 1, 12);
    this.geo.halo = new THREE.TorusGeometry(1, 0.08, 6, 36);
    this.geo.gear = new THREE.TorusGeometry(1, 0.3, 6, 12);
    this.geo.bigArch = new THREE.TorusGeometry(1, 0.06, 8, 40, Math.PI);
    // a heart (the classic two-bump curve, extruded and bevelled)
    { const hs = new THREE.Shape(); hs.moveTo(5, 5); hs.bezierCurveTo(5, 5, 4, 0, 0, 0); hs.bezierCurveTo(-6, 0, -6, 7, -6, 7); hs.bezierCurveTo(-6, 11, -3, 15.4, 5, 19); hs.bezierCurveTo(12, 15.4, 16, 11, 16, 7); hs.bezierCurveTo(16, 7, 16, 0, 10, 0); hs.bezierCurveTo(7, 0, 5, 5, 5, 5);
      const hg = new THREE.ExtrudeGeometry(hs, { depth: 4, bevelEnabled: true, bevelThickness: 2, bevelSize: 1.6, bevelSegments: 4, curveSegments: 12 }); hg.center(); hg.rotateZ(Math.PI); hg.scale(0.05, 0.05, 0.05); hg.computeVertexNormals(); this.geo.heart = hg; }
    // stardust
    this.dustMesh = new THREE.InstancedMesh(this.geo.dust, quality === "low" ? new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#202020" }) : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.25, metalness: 0.1, emissive: "#262626", envMapIntensity: 0.9 }), 1400);
    this.dustMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1400 * 3), 3);
    this.dustMesh.frustumCulled = false; this.dustMesh.count = 0; sc.add(this.dustMesh);
    // your planet
    this.ball = new THREE.Mesh(this.geo.sphere, new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }));
    this.atmo = new THREE.Mesh(this.geo.sphere, new THREE.MeshBasicMaterial({ color: "#7ad8ff", transparent: true, opacity: 0.28, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.atmo.scale.setScalar(1.22);
    this.pring = new THREE.Mesh(new THREE.RingGeometry(1.35, 2.15, 64, 1), new THREE.MeshStandardMaterial({ map: this.tex("pring", ringCanvas), side: THREE.DoubleSide, transparent: true, opacity: 0.95, roughness: 0.5, depthWrite: false }));
    // the ring texture runs across the band: map it by radius
    { const g = this.pring.geometry, P = g.getAttribute("position"), UV = g.getAttribute("uv"); for (let i = 0; i < P.count; i++) { const rr = Math.hypot(P.getX(i), P.getY(i)); UV.setXY(i, (rr - 1.35) / 0.8, 0.5); } UV.needsUpdate = true; }
    this.pring.rotation.x = -Math.PI / 2 + 0.35;
    this.corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex("glow", () => glowCanvas("rgba(255,230,150,0.95)", "rgba(255,180,60,0)")), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.corona.scale.setScalar(4.4);
    this.bubble = new THREE.Mesh(this.geo.sphere, new THREE.MeshStandardMaterial({ color: "#7affff", transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }));
    this.bubble.scale.setScalar(1.45);
    const blob = this.tex("blob", () => glowCanvas("rgba(0,0,0,0.55)", "rgba(0,0,0,0)"));
    this.pshadow = new THREE.Mesh(this.geo.disc, new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
    this.player.add(this.ball, this.atmo, this.pring, this.corona, this.bubble);
    sc.add(this.pshadow);
    // the painted trail
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(42 * 2 * 3), 3));
    const ti: number[] = []; for (let i = 0; i < 41; i++) { const a = i * 2; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(ti);
    this.trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: "#3a8dff", transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.trail.frustumCulled = false; sc.add(this.trail);
    // particles and floating text
    this.partMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 320);
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(320 * 3), 3);
    this.partMesh.frustumCulled = false; this.partMesh.count = 0; sc.add(this.partMesh);
    for (let i = 0; i < 320; i++) this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, on: false, g: 0 });
    // speed streaks
    this.streakMesh = new THREE.InstancedMesh(this.geo.box, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), 44);
    this.streakMesh.frustumCulled = false; this.streakMesh.count = 0; sc.add(this.streakMesh);
    for (let i = 0; i < 44; i++) this.streaks.push({ s: -1e9, u: 0, h: 0, len: 3 });
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 20; sc.add(s); this.texts.push({ s, x: 0, y: 0, z: 0, t: 0, on: false, big: false, follow: false }); }
  }

  // ---------------------------------------------------------------- size
  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }

  // ---------------------------------------------------------------- caches
  private tex(key: string, make: () => HTMLCanvasElement, wrap = false) {
    let t = this.texs.get(key);
    if (!t) { t = new THREE.CanvasTexture(make()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; this.texs.set(key, t); }
    return t;
  }
  private mat(key: string, make: () => THREE.Material) { let m = this.mats.get(key); if (!m) { m = make(); this.mats.set(key, m); } return m; }
  private std(col: string, rough = 0.45, emissive = 0) {
    return this.mat(`s|${col}|${rough}|${emissive}`, () => this.q === "low" ? new THREE.MeshLambertMaterial({ color: col, emissive: emissive ? col : "#000000", emissiveIntensity: emissive }) : new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: 0.05, emissive: emissive ? col : "#000000", emissiveIntensity: emissive, envMapIntensity: 0.6 }));
  }
  private planetMat(surf: Surface, col: string, seed: number, emissive = 0) {
    return this.mat(`p|${surf}|${col}|${seed % 3}|${emissive}`, () => {
      const map = this.tex(`ps|${surf}|${col}|${seed % 3}`, () => paintSurface(surf, col, 1000 + (seed % 3) * 77 + col.charCodeAt(2)));
      return this.q === "low" ? new THREE.MeshLambertMaterial({ map, emissive: emissive ? "#ffffff" : "#000000", emissiveMap: emissive ? map : null, emissiveIntensity: emissive }) : new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0.02, emissive: emissive ? "#ffffff" : "#000000", emissiveMap: emissive ? map : null, emissiveIntensity: emissive * 0.9, envMapIntensity: 0.5 });
    });
  }

  // ---------------------------------------------------------------- a new stage
  setWorld(w: World) {
    this.clear();
    this.world = w; this.L = w.L;
    const d = w.def;
    this.G = GALAXIES[d.gal]; this.G2 = GALAXIES[d.gal2];
    const G = this.G, ecl = d.eclipse ? 1 : 0;
    // light and air
    const night = Math.min(1, G.night + ecl * 0.5);
    const low = ecl ? shade(G.sky[1], -0.55) : G.sky[1];
    this.fog.color.set(low);
    this.fog.near = ecl ? 26 : 90; this.fog.far = ecl ? 150 : 420;
    const sky = this.tex(`sky|${G.id}|${ecl}`, () => skyCanvas(ecl ? shade(G.sky[0], -0.6) : G.sky[0], low, ecl ? shade(G.sky[2], -0.5) : G.sky[2], G.neb, hash(d.gal, 3), night));
    const sm = this.skyMesh.material as THREE.MeshBasicMaterial; sm.map = sky; sm.needsUpdate = true;
    (this.stars.material as THREE.PointsMaterial).opacity = 0.15 + night * 0.85;
    this.hemi.color.set(mix(G.sky[0], "#ffffff", 0.6)); this.hemi.groundColor.set(shade(G.sky[2], -0.3));
    this.hemi.intensity = 1.0 - night * 0.35; this.sun.intensity = 2.1 - night * 0.8; this.amb.intensity = 0.42 - night * 0.12;
    this.sun.color.set(mix("#ffffff", G.sky[2], 0.25));
    // road paint
    const R = this.G2.road;
    const rt = this.tex(`road|${this.G2.id}`, () => roadCanvas(R[0], R[1], R[2]), true);
    this.roadMat = this.mat(`road|${this.G2.id}`, () => this.q === "low" ? new THREE.MeshLambertMaterial({ map: rt }) : new THREE.MeshStandardMaterial({ map: rt, roughness: 0.42, metalness: 0, envMapIntensity: 0.55 })) as THREE.MeshStandardMaterial;
    (this.trail.material as THREE.MeshBasicMaterial).color.set(G.dust);
    // giant planets on the horizon
    const fr = new Rng(hash(d.n, 5));
    G.far.forEach((c, i) => {
      const m = new THREE.Mesh(this.geo.sphere, this.mat(`far|${c}|${i}`, () => new THREE.MeshBasicMaterial({ map: this.tex(`farp|${c}|${i}`, () => paintSurface(i ? "bands" : "rock", c, 50 + i)), fog: false })));
      const a = fr.range(-0.9, 0.9) + (i ? 0.7 : -0.6), e = fr.range(0.06, 0.32), rad = fr.range(90, 190) * (i ? 0.7 : 1);
      m.position.set(Math.sin(a) * 1500 * Math.cos(e), Math.sin(e) * 1500, -Math.cos(a) * 1500 * Math.cos(e));
      m.scale.setScalar(rad); m.rotation.set(0.3, fr.range(0, 6), 0.2);
      this.far.add(m);
      if (i === 0) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.2, 64), new THREE.MeshBasicMaterial({ color: shade(c, 0.3), side: THREE.DoubleSide, transparent: true, opacity: 0.55, fog: false }));
        ring.position.copy(m.position); ring.scale.setScalar(rad); ring.rotation.set(-1.2, 0.3, 0.2);
        this.far.add(ring);
      }
    });
    this.trailPts.length = 0; this.trailLat.length = 0;
    this.lookTier = -1;
  }

  private clear() {
    for (const list of this.chunks.values()) for (const o of list) this.kill(o);
    this.chunks.clear();
    for (const v of this.views.values()) this.killView(v);
    this.views.clear();
    for (const m of [...this.far.children]) { this.far.remove(m); const mm = m as THREE.Mesh; if (mm.geometry !== this.geo.sphere) mm.geometry.dispose(); }
    for (const p of this.parts) p.on = false;
    for (const t of this.texts) { t.on = false; t.s.visible = false; }
  }
  private kill(o: THREE.Object3D) {
    o.parent?.remove(o);
    o.traverse((c) => { const m = c as THREE.Mesh; if (m.geometry && m.userData.own) m.geometry.dispose(); });
  }
  private killView(v: OView) {
    this.kill(v.root);
    for (const p of v.parts) if (p.userData.world) this.kill(p);
    if (v.tag) { this.root.remove(v.tag); (v.tag.material as THREE.Material).dispose(); }
    for (const m of v.sign ?? []) (m.material as THREE.Material).dispose();
    for (const m of v.mats ?? []) m.dispose();
  }
  /** a strip lying on the road from s0 for `len` metres, `w` wide round u (pits, solar wind) */
  private ribbon(s0: number, len: number, u: number, w: number, h: number, mat: THREE.Material, uvLen: number): THREE.Mesh {
    const L = this.L, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const n = Math.max(1, Math.ceil(len));
    for (let k = 0; k <= n; k++) {
      const s = s0 + (len * k) / n, y = (L.ramp[clamp(Math.round(s), 0, L.len)] ?? 0) + h;
      roadPoint(L, s, u - w / 2, y, _v); pos.push(_v.x, _v.y, _v.z);
      roadPoint(L, s, u + w / 2, y, _v); pos.push(_v.x, _v.y, _v.z);
      uv.push(0, (s - s0) / uvLen, 1, (s - s0) / uvLen);
      if (k > 0) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.userData.own = true; m.userData.world = true;
    return m;
  }

  // ---------------------------------------------------------------- road pieces
  private buildChunk(ci: number) {
    const L = this.L, G2 = this.G2, s0 = ci * CH, s1 = Math.min(L.len, s0 + CH);
    const out: THREE.Object3D[] = [];
    if (s0 >= L.len) { this.chunks.set(ci, out); return; }
    // road top
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
    const body = new Merge();
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
    const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), Q0 = new THREE.Vector3(), Q1 = new THREE.Vector3();
    let prev = -1;
    const edge = G2.road[2], under = G2.road[3], side = shade(G2.road[3], 0.12);
    const T = 0.9;
    for (let s = s0; s <= s1; s++) {
      const solid = L.gap[s] !== 1;
      if (!solid) { prev = -1; continue; }
      const W = L.wid[s] / 2, y = L.ramp[s];
      const vi = pos.length / 3;
      roadPoint(L, s, -W, y, A); roadPoint(L, s, W, y, B);
      pos.push(A.x, A.y, A.z, B.x, B.y, B.z);
      _u.set(0, 1, 0); frameAt(L, s, _f); const cb = Math.cos(_f.bank), sb = Math.sin(_f.bank);
      nor.push(-_f.rx * sb, cb, -_f.rz * sb, -_f.rx * sb, cb, -_f.rz * sb);
      uv.push(0, s / 7, 1, s / 7);
      if (prev >= 0 && s > s0) { idx.push(prev, prev + 1, vi, prev + 1, vi + 1, vi); }
      // body: sides, rails/kerbs and underside between s-1 and s
      if (prev >= 0 && s > s0) {
        const sp = s - 1, Wp = L.wid[sp] / 2, yp = L.ramp[sp], rail = L.rail[sp] === 1, lipH = rail ? 0.42 : 0.1, lipW = rail ? 0.32 : 0.22;
        for (const sg of [-1, 1]) {
          // top of the lip
          roadPoint(L, sp, sg * Wp, yp + lipH, P0); roadPoint(L, s, sg * W, y + lipH, P1);
          roadPoint(L, sp, sg * (Wp + lipW), yp + lipH, Q0); roadPoint(L, s, sg * (W + lipW), y + lipH, Q1);
          if (sg < 0) body.quad(P0, Q0, Q1, P1, edge); else body.quad(Q0, P0, P1, Q1, edge);
          // inner face of the lip
          roadPoint(L, sp, sg * Wp, yp, A); roadPoint(L, s, sg * W, y, B);
          if (sg < 0) body.quad(A, P0, P1, B, shade(edge, -0.1)); else body.quad(P0, A, B, P1, shade(edge, -0.1));
          // outer side, down to the underside
          roadPoint(L, sp, sg * (Wp + lipW), yp - T, C); roadPoint(L, s, sg * (W + lipW), y - T, D);
          if (sg < 0) body.quad(Q0, C, D, Q1, side); else body.quad(C, Q0, Q1, D, side);
        }
        roadPoint(L, sp, -(Wp + lipW), yp - T, A); roadPoint(L, sp, Wp + lipW, yp - T, B); roadPoint(L, s, W + lipW, y - T, C); roadPoint(L, s, -(W + lipW), y - T, D);
        body.quad(A, B, C, D, under);
      }
      // end caps where the road stops at a gap or the tower run-out
      const nextGap = s + 1 <= L.len && L.gap[s + 1] === 1, prevGap = s - 1 >= 0 && L.gap[s - 1] === 1;
      if (nextGap || prevGap) {
        const lw = 0.32;
        roadPoint(L, s, -(W + lw), y + 0.42, A); roadPoint(L, s, W + lw, y + 0.42, B); roadPoint(L, s, W + lw, y - T, C); roadPoint(L, s, -(W + lw), y - T, D);
        if (nextGap) body.quad(D, C, B, A, shade(under, 0.2)); else body.quad(A, B, C, D, shade(under, 0.2));
      }
      prev = vi;
    }
    if (idx.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.roadMat); m.userData.own = true; this.root.add(m); out.push(m);
    }
    const bg = body.build();
    if (bg) { const m = new THREE.Mesh(bg, this.bodyMat); m.userData.own = true; this.root.add(m); out.push(m); }
    // scenery around the road
    const dg = this.deco(ci, s0, s1);
    if (dg) { const m = new THREE.Mesh(dg, this.decoMat); m.userData.own = true; this.root.add(m); out.push(m); }
    this.chunks.set(ci, out);
  }

  /** floating scenery for one road piece, by the galaxy's kind */
  private deco(ci: number, s0: number, s1: number): THREE.BufferGeometry | null {
    const L = this.L, G = this.G, r = new Rng(hash(L.def.n, ci, 41)), M = new Merge();
    const [top, rock, acc] = G.land;
    const n = this.q === "low" ? 3 : 5;
    const put = (geo: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry: number, col: string, shadeTop = false) => {
      _q.setFromEuler(new THREE.Euler(0, ry, 0)); _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)); M.add(geo, _m, col, shadeTop);
    };
    for (let i = 0; i < n; i++) {
      const s = r.range(s0, s1), sideU = (r.chance(0.5) ? -1 : 1) * r.range(18, 75), hy = r.range(-30, 3) - Math.max(0, 30 - Math.abs(sideU)) * 0.3;
      roadPoint(L, s, sideU, hy, _b);
      const x = _b.x, y = _b.y, z = _b.z, k = r.range(0.6, 1.8), ry = r.range(0, 6.28);
      switch (G.deco) {
        case "clouds": case "storm": case "bubble": case "jelly": {
          const col = G.deco === "storm" ? shade(top, -0.2) : r.pick([top, acc, "#ffffff"]);
          for (let j = 0; j < 4; j++) put(this.geo.lump, x + r.range(-4, 4) * k, y + r.range(-1, 1.5) * k, z + r.range(-3, 3) * k, 2.6 * k * r.range(0.7, 1.2), 2.0 * k, 2.4 * k, 0, col, true);
          if (G.deco === "jelly") put(this.geo.lcone, x, y - 3 * k, z, 0.5 * k, 4 * k, 0.5 * k, 0, acc);
          break;
        }
        case "rings": case "gold": case "rainbow": {
          const col = G.deco === "rainbow" ? r.pick(["#ff5a5a", "#ffb03a", "#ffe03a", "#5aff8a", "#5ab0ff", "#c05aff"]) : acc;
          put(this.geo.lump, x, y, z, 3 * k, 3 * k, 3 * k, 0, r.pick(G.planets), true);
          _q.setFromEuler(new THREE.Euler(1.2 + r.range(-0.3, 0.3), ry, 0.2)); _m.compose(_v.set(x, y, z), _q, _s.set(6 * k, 6 * k, 6 * k)); M.add(this.geo.halo, _m, col);
          break;
        }
        default: {
          // a floating island: a rocky underside with a coloured top, with spires, crystals or lumps on it
          put(this.geo.lcone, x, y - 2.6 * k, z, 4.2 * k, 5.2 * k, 4.2 * k, ry, rock);
          put(this.geo.lcyl, x, y, z, 4.4 * k, 0.9 * k, 4.4 * k, ry, top, true);
          const m = r.int(1, 3);
          for (let j = 0; j < m; j++) {
            const ox = r.range(-2.5, 2.5) * k, oz = r.range(-2.5, 2.5) * k;
            if (G.deco === "crystal" || G.deco === "ice" || G.deco === "frost" || G.deco === "void") put(this.geo.lcone, x + ox, y + 2.2 * k, z + oz, 0.7 * k, 4 * k * r.range(0.6, 1.3), 0.7 * k, ry, acc);
            else if (G.deco === "garden" || G.deco === "coral") { put(this.geo.lcyl, x + ox, y + 1.4 * k, z + oz, 0.25 * k, 2.2 * k, 0.25 * k, 0, rock); put(this.geo.lump, x + ox, y + 3.0 * k, z + oz, 1.3 * k, 1.1 * k, 1.3 * k, 0, acc, true); }
            else if (G.deco === "gears") { _q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, ry)); _m.compose(_v.set(x + ox, y + 2.4 * k, z + oz), _q, _s.set(1.8 * k, 1.8 * k, 1.8 * k)); M.add(this.geo.gear, _m, acc); }
            else put(this.geo.rock, x + ox, y + 1.1 * k, z + oz, 1.2 * k, 1.0 * k, 1.2 * k, ry, G.deco === "lava" ? acc : shade(rock, 0.15));
          }
          if (G.deco === "sun" || G.deco === "core" || G.deco === "desert") put(this.geo.lump, x, y + 6 * k, z, 1.2 * k, 1.2 * k, 1.2 * k, 0, acc);
        }
      }
    }
    // now and then a big arch over the road
    if (ci % 4 === 1) {
      const s = s0 + CH / 2; frameAt(L, s, _f); roadPoint(L, s, 0, 0, _b);
      const W = L.wid[Math.round(s)] / 2 + 6;
      _q.setFromEuler(new THREE.Euler(0, -_f.yaw, 0)); _m.compose(_b, _q, _s.set(W, W * 0.9, W)); M.add(this.geo.bigArch, _m, acc);
    }
    return M.build();
  }

  // ---------------------------------------------------------------- objects
  private viewFor(o: Obj): OView {
    const L = this.L, G = this.G, root = new THREE.Group(), parts: THREE.Object3D[] = [];
    const W = L.wid[clamp(Math.round(o.s0), 0, L.len)] / 2;
    const add = (m: THREE.Object3D) => { root.add(m); parts.push(m); return m; };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); return q; };
    const dark = this.std("#3c4258", 0.35), frame = this.std("#8a90b8", 0.35), orange = this.std("#ff8a3a", 0.35), white = this.std("#ffffff", 0.3);
    const v: OView = { root, parts };
    switch (o.k) {
      case "rival": {
        const col = G.planets[o.style % G.planets.length];
        add(mesh(this.geo.sphere, this.planetMat(RIVAL_SURF[o.style % 8], col, o.id)));
        break;
      }
      case "guardian": case "boss": {
        const col = G.planets[o.style % G.planets.length];
        const body = add(mesh(this.geo.sphere, this.planetMat(o.k === "boss" ? "lava" : RIVAL_SURF[o.style % 8], o.k === "boss" ? "#ff5a3a" : col, o.id)));
        void body;
        // a face: eyes and angry brows
        const face = new THREE.Group(); add(face);
        for (const sx of [-0.36, 0.36]) {
          face.add(mesh(this.geo.sphere, white, sx, 0.25, 0.86, 0.22, 0.26, 0.12));
          face.add(mesh(this.geo.sphere, this.std("#1a1020", 0.3), sx * 0.92, 0.2, 0.96, 0.1, 0.12, 0.06));
          const brow = mesh(this.geo.box, this.std("#1a1020", 0.5), sx, 0.56, 0.86, 0.34, 0.07, 0.08); brow.rotation.z = sx > 0 ? 0.35 : -0.35; face.add(brow);
        }
        if (o.k === "boss") for (let k = 0; k < 5; k++) { const c = mesh(this.geo.cone, this.std("#ffd23f", 0.3, 0.2), Math.sin((k - 2) * 0.35) * 0.62, 1.05, 0, 0.16, 0.42, 0.16); c.rotation.z = -(k - 2) * 0.35; face.add(c); }
        break;
      }
      case "slab": add(mesh(this.geo.box, dark, 0, 0.4, 0, o.w, 0.8, 0.7)); add(mesh(this.geo.box, this.std(G.road[2], 0.3, 0.25), 0, 0.82, 0, o.w * 0.98, 0.06, 0.5)); break;
      case "post": add(mesh(this.geo.cyl, white, 0, 0.7, 0, 0.24, 1.4, 0.24)); add(mesh(this.geo.cyl, this.std("#ff3a5a", 0.35), 0, 0.9, 0, 0.26, 0.3, 0.26)); add(mesh(this.geo.cone, this.std("#ff3a5a", 0.35), 0, 1.6, 0, 0.3, 0.5, 0.3)); break;
      case "slider": { const b = add(mesh(this.geo.box, this.std("#ff6a4a", 0.3), 0, 0.5, 0, o.w, 1.0, 1.0)); b.userData.kind = "slide"; add(mesh(this.geo.box, dark, 0, 0.05, 0, W * 2, 0.08, 0.3)); break; }
      case "spinner": {
        const hub = spinHub(o), px = o.a + 0.5;
        for (const sx of [-px, px]) add(mesh(this.geo.box, frame, sx, (hub + 0.6) / 2, 0, 0.24, hub + 0.6, 0.24));
        add(mesh(this.geo.box, frame, 0, hub + 0.6, 0, px * 2 + 0.24, 0.2, 0.2));
        add(mesh(this.geo.cyl, orange, 0, hub, 0.2, 0.35, 0.6, 0.35)).rotation.x = Math.PI / 2;
        const arms = new THREE.Group(); arms.position.set(0, hub, 0.25); arms.userData.kind = "spin"; add(arms);
        for (let k = 0; k < o.b; k++) {
          const arm = new THREE.Group(); arm.rotation.z = (k / o.b) * Math.PI * 2;
          arm.add(mesh(this.geo.box, dark, 0, -o.a / 2, 0, 0.26, o.a, 0.26));
          const cap = mesh(this.geo.cyl, orange, 0, -o.a + 0.1, 0, 0.34, 0.7, 0.34); arm.add(cap);
          arms.add(arm);
        }
        break;
      }
      case "pendulum": {
        const hp = o.a + o.b + 0.15, px = W + 0.7;
        for (const sx of [-px, px]) add(mesh(this.geo.box, frame, sx, (hp + 0.5) / 2, 0, 0.22, hp + 0.5, 0.22));
        add(mesh(this.geo.box, frame, 0, hp + 0.5, 0, px * 2 + 0.22, 0.16, 0.16));
        const sw = new THREE.Group(); sw.position.set(0, hp, 0); sw.userData.kind = "swing"; add(sw);
        sw.add(mesh(this.geo.cyl, this.std("#8a8fa8", 0.4), 0, -o.a / 2, 0, 0.06, o.a, 0.06));
        const rock = mesh(this.geo.rock, this.std("#7a5a4a", 0.8), 0, -o.a, 0, o.b, o.b, o.b); sw.add(rock);
        for (let k = 0; k < 8; k++) { const sp = mesh(this.geo.cone, orange, 0, 0, 0, 0.18, 0.55, 0.18); const a = (k / 8) * Math.PI * 2; sp.position.set(Math.cos(a) * o.b, -o.a + Math.sin(a) * o.b, 0); sp.rotation.z = a - Math.PI / 2; sw.add(sp); }
        break;
      }
      case "sweeper": {
        add(mesh(this.geo.cyl, dark, 0, 0.9, 0, 0.3, 1.8, 0.3));
        const bar = new THREE.Group(); bar.position.set(0, 0.5, 0); bar.userData.kind = "sweep"; add(bar);
        bar.add(mesh(this.geo.box, this.std("#ff4a6a", 0.3), o.a / 2, 0, 0, o.a, 0.45, 0.32));
        bar.add(mesh(this.geo.box, white, o.a / 2, 0.24, 0, o.a, 0.05, 0.2));
        break;
      }
      case "vent": {
        add(mesh(this.geo.box, dark, 0, 0.03, 0, o.w - 0.15, 0.06, 1.1));
        const glow = add(mesh(this.geo.box, this.std("#ff7a2a", 0.4, 0.6), 0, 0.07, 0, o.w * 0.7, 0.03, 0.7)); glow.userData.kind = "ventglow";
        const fl = add(mesh(this.geo.cone, this.mat("flame", () => new THREE.MeshBasicMaterial({ color: "#ffb03a", transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })), 0, 1.5, 0, o.w * 0.42, 3, 0.5)); fl.rotation.x = Math.PI; fl.userData.kind = "flame";
        break;
      }
      case "hole": {
        const d = add(mesh(this.geo.disc, this.mat(`hole|${G.id}`, () => new THREE.MeshBasicMaterial({ map: this.tex(`swirl|${G.id}`, () => swirlCanvas(G.neb[0])), transparent: true, depthWrite: false })), 0, 0.04, 0, o.a * 1.5, o.a * 1.5, 1));
        d.rotation.x = -Math.PI / 2; d.userData.kind = "twirl";
        break;
      }
      case "gate": {
        for (const sx of [-W, 0, W]) add(mesh(this.geo.box, white, sx, 1.4, 0, 0.22, 2.8, 0.22));
        add(mesh(this.geo.box, white, 0, 2.85, 0, W * 2 + 0.2, 0.2, 0.22));
        v.sign = [];
        for (const sx of [-W / 2, W / 2]) { const p = mesh(this.geo.plane, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82, side: THREE.DoubleSide }), sx, 1.45, 0, W - 0.3, 2.5, 1); add(p); v.sign.push(p); }
        break;
      }
      case "pad": { const p = add(mesh(this.geo.plane, this.mat(`pad|${G.id}`, () => new THREE.MeshBasicMaterial({ map: this.tex(`padt|${G.id}`, () => padCanvas(G.dust)), transparent: true, opacity: 0.95 })), 0, 0.03, 0, o.w, 3.8, 1)); p.rotation.x = -Math.PI / 2; break; }
      case "tunnel": {
        // the ice wall, then a glass tube along the road
        v.sign = [add(mesh(this.geo.plane, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.78, side: THREE.DoubleSide }), 0, 1.8, 0, W * 2 + 0.6, 3.6, 1)) as THREE.Mesh];
        const tube = this.tubeMesh(o);
        if (tube) { this.root.add(tube); parts.push(tube); tube.userData.world = true; }
        break;
      }
      case "cgate": {
        const col = COLS[o.style];
        const a = add(mesh(this.geo.arch, this.std(col, 0.3, 0.6), 0, 0, 0, W + 0.6, W + 0.6, W + 0.6));
        void a;
        const film = add(mesh(this.geo.plane, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), 0, W * 0.5, 0, W * 2, W, 1));
        void film;
        break;
      }
      case "ring": add(mesh(this.geo.arch, this.std(G.dust, 0.25, 0.7), 0, 0, 0, W + 0.9, W + 0.9, W * 2)); break;
      case "comet": {
        add(mesh(this.geo.star, this.std("#ffd23f", 0.25, 0.8), 0, 0, 0, 1, 1, 1)).userData.kind = "spin2";
        const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex("glowg", () => glowCanvas("rgba(255,220,90,0.9)", "rgba(255,200,60,0)")), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        g.scale.setScalar(2.2); add(g);
        break;
      }
      case "heart": {
        add(mesh(this.geo.heart, this.std("#ff2a5a", 0.18, 0.35), 0, 0, 0, 1.15, 1.15, 1.15)).userData.kind = "spin2";
        const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex("glowh", () => glowCanvas("rgba(255,90,150,0.85)", "rgba(255,60,120,0)")), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        g.scale.setScalar(2.4); add(g);
        break;
      }
      case "pit": {
        const pm = this.mat(`pit|${G.id}`, () => new THREE.MeshBasicMaterial({ map: this.tex(`pitt|${G.id}`, () => pitCanvas(G.neb[0]), true), polygonOffset: true, polygonOffsetFactor: -3 }));
        const rb = this.ribbon(o.s0, o.a, o.u0, o.w, 0.025, pm, 2);
        this.root.add(rb); parts.push(rb);
        const st = this.mat("stripe", () => new THREE.MeshBasicMaterial({ map: this.tex("stripe", stripeCanvas), polygonOffset: true, polygonOffsetFactor: -4 }));
        for (const ss of [o.s0, o.s0 + o.a - 0.35]) { const e = this.ribbon(ss, 0.35, o.u0, o.w, 0.03, st, 0.35); this.root.add(e); parts.push(e); }
        break;
      }
      case "wind": {
        const dir = o.c > 0 ? 1 : -1;
        const wm = new THREE.MeshBasicMaterial({ map: this.tex(`wind|${dir}`, () => windCanvas(dir), true), color: "#bfefff", transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
        v.mats = [wm];
        const rb = this.ribbon(o.s0, o.a, 0, W * 2 - 0.3, 0.03, wm, W * 2 - 0.3);
        this.root.add(rb); parts.push(rb); rb.userData.kind = "windfx";
        // fan pylons on the windward side
        const fans: THREE.Object3D[] = [];
        for (const ss of [o.s0 + 2, o.s0 + o.a * 0.5]) {
          const g = new THREE.Group(); roadPoint(L, ss, -dir * (W + 1.0), 0, g.position); roadQuat(L, ss, g.quaternion);
          g.add(mesh(this.geo.cyl, frame, 0, 1.0, 0, 0.16, 2.0, 0.16));
          const hub = new THREE.Group(); hub.position.set(0, 2.0, 0); hub.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(hub);
          hub.add(mesh(this.geo.cyl, this.std("#5ad0ff", 0.3, 0.4), 0, 0, 0, 0.32, 0.4, 0.32));
          const rot = new THREE.Group(); rot.userData.kind = "fan"; hub.add(rot);
          for (let k = 0; k < 3; k++) { const b = mesh(this.geo.box, white, 0, 0.25, 0, 1.1, 0.06, 0.24); b.position.set(Math.cos((k / 3) * Math.PI * 2) * 0.6, 0.25, Math.sin((k / 3) * Math.PI * 2) * 0.6); b.rotation.y = -(k / 3) * Math.PI * 2; rot.add(b); }
          g.userData.world = true; this.root.add(g); parts.push(g); fans.push(rot);
        }
        v.root.userData.fans = fans;
        break;
      }
      case "bumper": {
        const col = "#ff4ad0";
        add(mesh(this.geo.cyl, this.std(shade(col, -0.35), 0.35), 0, 0.18, 0, o.a * 1.05, 0.36, o.a * 1.05));
        const top = add(mesh(this.geo.cyl, this.std(col, 0.2, 0.55), 0, 0.5, 0, o.a, 0.36, o.a)); top.userData.kind = "bump";
        add(mesh(this.geo.halo, this.std("#ffffff", 0.2, 0.6), 0, 0.7, 0, o.a * 0.85, o.a * 0.85, o.a * 0.85)).rotation.x = Math.PI / 2;
        break;
      }
      case "rock": {
        const shadow = add(mesh(this.geo.disc, this.mat("warn", () => new THREE.MeshBasicMaterial({ map: this.tex("warn", warnCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })), 0, 0.05, 0, 1, 1, 1));
        shadow.rotation.x = -Math.PI / 2; shadow.userData.kind = "shadow";
        const rock = add(mesh(this.geo.rock, this.std(mix("#7a5a4a", G.land[1], 0.4), 0.85), 0, 0, 0, o.a, o.a * 0.85, o.a)); rock.userData.kind = "rockbody";
        const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex("glowf", () => glowCanvas("rgba(255,170,70,0.95)", "rgba(255,90,40,0)")), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        fire.scale.setScalar(o.a * 3.4); fire.userData.kind = "fire"; add(fire);
        break;
      }
      case "power": {
        const col = ["#5aa8ff", "#5affff", "#ff8a3a"][o.style];
        add(mesh(this.geo.sphere, this.std(col, 0.15, 0.5), 0, 0, 0, 0.5, 0.5, 0.5));
        const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`pw|${o.style}`, () => signCanvas(["🧲", "🛡️", "⭐"][o.style], col, "#ffffff", 128, 128, 80)), transparent: true, depthWrite: false }));
        g.scale.setScalar(0.9); g.position.y = 1.0; add(g);
        break;
      }
      case "tower": {
        // the gold arch, then ten walls of crystal blocks with their numbers
        add(mesh(this.geo.arch, this.std("#ffd23f", 0.25, 0.4), 0, 0, 0, W + 1.4, W + 1.4, W * 3)).scale.z = 8;
        const rows: THREE.Group[] = [];
        L.tower.forEach((val, i) => {
          const row = new THREE.Group(); row.position.z = -(6 + i * ROW_GAP); row.userData.row = i;
          const hgt = 1.3 + i * 0.42, bw = (W * 2) / 3;
          const col = mix("#c03aff", "#ff3a8a", i / 9);
          for (let k = 0; k < 3; k++) {
            row.add(mesh(this.geo.box, this.std(col, 0.18, 0.12), -W + bw * (k + 0.5), hgt / 2, 0, bw - 0.12, hgt, 1.4));
            const lab = mesh(this.geo.plane, new THREE.MeshBasicMaterial({ map: this.tex(`tw|${short(val)}`, () => signCanvas(short(val), "#7a1a9a", "#ffffff", 256, 200, 110)), transparent: true }), -W + bw * (k + 0.5), Math.min(hgt * 0.55, 1.4), 0.71, bw * 0.8, Math.min(hgt * 0.7, bw * 0.62), 1);
            row.add(lab);
          }
          add(row); rows.push(row);
        });
        v.root.userData.rows = rows;
        break;
      }
      default: break;
    }
    // tags over rivals and guardians
    if (o.k === "rival" || o.k === "guardian" || o.k === "boss") {
      v.tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false }));
      v.tag.renderOrder = 5; this.root.add(v.tag);
    }
    this.root.add(root);
    return v;
  }

  /** an ice tunnel's glass tube, laid along the road */
  private tubeMesh(o: Obj): THREE.Mesh | null {
    const L = this.L, pos: number[] = [], idx: number[] = [], seg = 14;
    let rows = 0;
    for (let s = o.s0; s <= o.s0 + o.a; s += 2) {
      const W = L.wid[clamp(Math.round(s), 0, L.len)] / 2 + 0.45;
      for (let k = 0; k <= seg; k++) {
        const a = Math.PI * (k / seg);
        roadPoint(L, s, Math.cos(a) * W, Math.sin(a) * W * 0.95, _v);
        pos.push(_v.x, _v.y, _v.z);
      }
      if (rows > 0) { const b = (rows - 1) * (seg + 1), c = rows * (seg + 1); for (let k = 0; k < seg; k++) idx.push(b + k, b + k + 1, c + k, b + k + 1, c + k + 1, c + k); }
      rows++;
    }
    if (rows < 2) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mat("ice", () => new THREE.MeshStandardMaterial({ color: "#bfefff", transparent: true, opacity: 0.26, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false })));
    m.userData.own = true;
    return m;
  }

  private tagTex(text: string, good: boolean, big: boolean) {
    const key = `t|${text}|${good}|${big}`;
    let t = this.texs.get(key);
    if (!t) {
      if (this.texs.size > 400) for (const [k, v] of this.texs) if (k.startsWith("t|")) { v.dispose(); this.texs.delete(k); }
      t = new THREE.CanvasTexture(tagCanvas(text, good, big)); t.colorSpace = THREE.SRGBColorSpace; this.texs.set(key, t);
    }
    return t;
  }
  private signTex(text: string, bg: string) {
    const key = `g|${text}|${bg}`;
    let t = this.texs.get(key);
    if (!t) { t = new THREE.CanvasTexture(signCanvas(text, bg)); t.colorSpace = THREE.SRGBColorSpace; this.texs.set(key, t); }
    return t;
  }

  // ---------------------------------------------------------------- effects
  burst(p: THREE.Vector3, col: string, n: number, speed = 5, size = 0.12, grav = 9) {
    _c.set(col);
    for (let i = 0; i < n; i++) {
      const q = this.parts.find((x) => !x.on) ?? this.parts[(Math.random() * this.parts.length) | 0];
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 - 0.2, v = speed * (0.4 + Math.random() * 0.8);
      q.x = p.x; q.y = p.y; q.z = p.z; q.vx = Math.cos(a) * Math.cos(e) * v; q.vz = Math.sin(a) * Math.cos(e) * v; q.vy = Math.sin(e) * v + speed * 0.4;
      q.life = q.max = 0.45 + Math.random() * 0.6; q.col.copy(_c); q.s = size * (0.6 + Math.random() * 0.8); q.on = true; q.g = grav;
    }
  }
  /** floating text; `follow`: it rides along with your planet (stored as an offset from it) */
  text(p: THREE.Vector3, text: string, col: string, big = false, follow = true) {
    const t = this.texts.find((q) => !q.on) ?? this.texts[0];
    const key = `x|${text}|${col}`;
    let tx = this.texs.get(key);
    if (!tx) {
      if (this.texs.size > 400) for (const [k, v] of this.texs) if (k.startsWith("x|")) { v.dispose(); this.texs.delete(k); }
      tx = new THREE.CanvasTexture(floatText(text, col)); tx.colorSpace = THREE.SRGBColorSpace; this.texs.set(key, tx);
    }
    const mat = t.s.material as THREE.SpriteMaterial; mat.map = tx; mat.needsUpdate = true;
    const img = tx.image as HTMLCanvasElement;
    t.follow = follow;
    if (follow) { t.x = p.x - this.ballPos.x; t.y = p.y - this.ballPos.y; t.z = p.z - this.ballPos.z; } else { t.x = p.x; t.y = p.y; t.z = p.z; }
    t.t = 0; t.on = true; t.big = big;
    t.s.userData.aspect = img.width / img.height; t.s.visible = true;
  }
  /** the world point at road position (for effects) */
  at(s: number, u: number, h: number, out = new THREE.Vector3()) { return roadPoint(this.L, s, u, h, out); }

  // ---------------------------------------------------------------- the frame
  render(w: World, cam: OrbitCam, dt: number, want: { look: (ball: THREE.Vector3, yaw: number) => void }) {
    dt = clamp(dt, 0, 0.05);
    this.time += dt;
    const t = this.time, L = this.L, s = w.s;
    // road pieces in range
    const c0 = Math.max(0, Math.floor((s - BEHIND) / CH)), c1 = Math.floor((s + AHEAD) / CH);
    for (const [ci, list] of this.chunks) if (ci < c0 || ci > c1) { for (const o of list) this.kill(o); this.chunks.delete(ci); }
    let built = 0;
    for (let ci = c0; ci <= c1; ci++) if (!this.chunks.has(ci) && built < 2) { this.buildChunk(ci); built++; }
    // your planet
    const r = w.r;
    roadPoint(L, s, w.u, w.h + r, this.ballPos);
    this.player.position.copy(this.ballPos);
    this.player.scale.setScalar(r);
    const tier = w.tier;
    if (tier !== this.lookTier) {
      this.lookTier = tier;
      const look = PLAYER_LOOK[tier];
      this.ball.material = this.planetMat(look.surf, look.col, 7 + tier, look.emissive);
      (this.atmo.material as THREE.MeshBasicMaterial).color.set(look.glow);
      this.pring.visible = !!look.ring; if (look.ring) (this.pring.material as THREE.MeshStandardMaterial).color.set(look.ring);
      this.corona.visible = look.emissive > 0;
      (this.corona.material as THREE.SpriteMaterial).color.set(look.glow);
    }
    // the camera follows the road's heading a little ahead of you (read now: roadPoint below reuses _f)
    frameAt(L, s + 5, _f);
    const camYaw = _f.yaw;
    frameAt(L, s, _f);
    // rolling: turn round the road's right axis
    _l.set(_f.rx, 0, _f.rz);
    _q.setFromAxisAngle(_l, -(w.v * dt) / Math.max(0.3, r));
    this.ballQ.premultiply(_q);
    this.ball.quaternion.copy(this.ballQ);
    this.pring.rotation.z += dt * 0.2;
    this.bubble.visible = w.shield > 0 || w.giant > 0;
    if (this.bubble.visible) (this.bubble.material as THREE.MeshStandardMaterial).color.set(w.giant > 0 ? "#ffb03a" : "#7affff");
    (this.atmo.material as THREE.MeshBasicMaterial).opacity = w.inv > 0 && !w.done ? 0.15 + 0.3 * (Math.sin(t * 30) * 0.5 + 0.5) : w.boost > 0 ? 0.5 : 0.28;
    this.player.visible = !(w.falling && w.h < -4.5);
    // shadow under it
    roadPoint(L, s, w.u, Math.max(0, L.ramp[Math.round(s)] ?? 0) + 0.03, _v);
    this.pshadow.position.copy(_v);
    roadQuat(L, s, this.pshadow.quaternion); _q.setFromAxisAngle(_b.set(1, 0, 0), -Math.PI / 2); this.pshadow.quaternion.multiply(_q);
    const sh = clamp(1 - w.h / 6, 0.2, 1);
    this.pshadow.scale.setScalar(r * 1.3 * sh); this.pshadow.visible = !w.falling;
    // the trail
    this.trailT -= dt;
    if (this.trailT <= 0 && !w.falling && w.h < 0.2) {
      this.trailT = 0.04;
      this.trailPts.unshift(roadPoint(L, s, w.u, (L.ramp[Math.round(s)] ?? 0) + 0.02, new THREE.Vector3()));
      this.trailLat.unshift(new THREE.Vector3(_f.rx, 0, _f.rz).multiplyScalar(r * 0.55));
      if (this.trailPts.length > 42) { this.trailPts.pop(); this.trailLat.pop(); }
    }
    const tp = this.trail.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < 42; i++) {
      const p = this.trailPts[Math.min(i, this.trailPts.length - 1)], la = this.trailLat[Math.min(i, this.trailLat.length - 1)];
      if (!p) { tp.setXYZ(i * 2, 0, -9999, 0); tp.setXYZ(i * 2 + 1, 0, -9999, 0); continue; }
      const k = 1 - i / 42;
      tp.setXYZ(i * 2, p.x - la.x * k, p.y, p.z - la.z * k); tp.setXYZ(i * 2 + 1, p.x + la.x * k, p.y, p.z + la.z * k);
    }
    tp.needsUpdate = true;
    this.trail.visible = this.trailPts.length > 2;
    // objects in range
    const live = new Set<number>();
    const lo = s - 24, hi = s + 260;
    const list = L.objs;
    let i0 = 0, i1 = list.length;
    while (i0 < i1) { const m = (i0 + i1) >> 1; if (list[m].s0 < lo - LONG) i0 = m + 1; else i1 = m; }
    for (let i = i0; i < list.length; i++) {
      const o = list[i]; if (o.s0 > hi) break;
      if (o.s0 + (o.k === "tunnel" || o.k === "pit" || o.k === "wind" ? o.a : o.k === "tower" ? 60 : 0) < lo) continue;
      if (!o.alive && o.k !== "tower" && o.k !== "tunnel") continue;
      if (o.k === "rock" && !o.awake) continue;
      if (o.k === "rival" && o.move === 2 && o.awake && o.s < lo) continue;
      live.add(o.id);
      this.updateObj(o, w, t);
    }
    for (const o of w.dyn) if (o.alive) { live.add(o.id); this.updateObj(o, w, t); }
    for (const [id, v] of this.views) if (!live.has(id)) { this.killView(v); this.views.delete(id); }
    // stardust
    let n = 0;
    const D = L.dust;
    let d0 = 0, d1 = D.length;
    while (d0 < d1) { const m = (d0 + d1) >> 1; if (D[m].s < s - 6) d0 = m + 1; else d1 = m; }
    const base = _c.set(this.G.dust);
    const br = base.clone();
    for (let i = d0; i < D.length && n < 1400; i++) {
      const g = D[i]; if (g.s > s + 170) break;
      if (!g.alive) continue;
      roadPoint(L, g.s, g.u, g.h + 0.35 + Math.sin(t * 3 + g.s) * 0.07, _v);
      const sc = 1 + Math.sin(t * 5 + g.s * 1.7) * 0.15 + (g.v > 1 ? Math.min(0.6, Math.log10(g.v) * 0.25) : 0);
      _m.compose(_v, _q.identity(), _s.set(sc, sc, sc));
      this.dustMesh.setMatrixAt(n, _m);
      this.dustMesh.setColorAt(n, g.col ? _c.set(COLS[g.col]) : br);
      n++;
    }
    this.dustMesh.count = n; this.dustMesh.instanceMatrix.needsUpdate = true; if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    // speed streaks: thin lines beside and above the road, thicker as the road speeds up
    const fast = clamp((w.v - 19) / 13, 0, 1) * (w.boost > 0 ? 1.4 : 1);
    const sm = this.streakMesh.material as THREE.MeshBasicMaterial;
    sm.opacity = 0.42 * Math.min(1, fast);
    if (fast > 0.02 && !w.done) {
      const want = Math.round(10 + 34 * Math.min(1, fast));
      let k = 0;
      for (let i = 0; i < this.streaks.length && k < want; i++) {
        const q = this.streaks[i];
        if (q.s < s - 6 || q.s > s + 140) {
          const Wh = (L.wid[clamp(Math.round(s), 0, L.len)] ?? 6) / 2;
          q.s = s + 20 + Math.random() * 100; q.len = 2 + Math.random() * 4;
          if (Math.random() < 0.75) { q.u = (Math.random() < 0.5 ? -1 : 1) * (Wh + 0.8 + Math.random() * 6); q.h = -1 + Math.random() * 5; } else { q.u = (Math.random() - 0.5) * Wh * 2; q.h = 2.5 + Math.random() * 3; }
        }
        roadPoint(L, q.s, q.u, q.h, _v); roadQuat(L, q.s, _q);
        _m.compose(_v, _q, _s.set(0.035, 0.035, q.len));
        this.streakMesh.setMatrixAt(k++, _m);
      }
      this.streakMesh.count = k; this.streakMesh.instanceMatrix.needsUpdate = true;
    } else this.streakMesh.count = 0;
    // wind arrows scroll the way the wind blows
    for (const d of [-1, 1]) { const tx = this.texs.get(`wind|${d}`); if (tx) tx.offset.x = -((t * 1.6) % 1) * d; }
    // camera
    want.look(this.ballPos, camYaw);
    cam.apply(this.camera);
    this.skyMesh.position.copy(this.camera.position); this.stars.position.copy(this.camera.position); this.far.position.copy(this.camera.position);
    this.sun.position.set(this.ballPos.x + 30, this.ballPos.y + 60, this.ballPos.z + 20); this.sun.target.position.copy(this.ballPos); this.sun.target.updateMatrixWorld();
    // particles
    let pn = 0;
    for (const p of this.parts) {
      if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = p.s * Math.min(1, p.life / p.max * 2);
      _m.compose(_v.set(p.x, p.y, p.z), _q.identity(), _s.set(k, k, k));
      this.partMesh.setMatrixAt(pn, _m); this.partMesh.setColorAt(pn, p.col); pn++;
    }
    this.partMesh.count = pn; this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
    // floating text
    const dist = this.camera.position.distanceTo(this.ballPos);
    for (const x of this.texts) {
      if (!x.on) continue;
      x.t += dt;
      const life = x.big ? 1.4 : 0.9;
      if (x.t > life) { x.on = false; x.s.visible = false; continue; }
      const hgt = dist * (x.big ? 0.058 : 0.04) * (x.t < 0.12 ? 0.6 + x.t * 3.3 : 1);
      if (x.follow) x.s.position.set(this.ballPos.x + x.x, this.ballPos.y + x.y + x.t * 1.2, this.ballPos.z + x.z);
      else x.s.position.set(x.x, x.y + x.t * 1.2, x.z); x.s.scale.set(hgt * (x.s.userData.aspect as number), hgt, 1);
      (x.s.material as THREE.SpriteMaterial).opacity = x.t > life - 0.3 ? (life - x.t) / 0.3 : 1;
    }
    this.renderer.render(this.scene, this.camera);
    // where the ball is on screen (for the level number)
    _v.copy(this.ballPos); _v.y += r * 1.05;
    _v.project(this.camera);
    this.ballScreen.x = (_v.x * 0.5 + 0.5) * this.w; this.ballScreen.y = (-_v.y * 0.5 + 0.5) * this.h; this.ballScreen.on = _v.z < 1;
    _v.copy(this.ballPos); _v.project(this.camera);
    this.ballScreen.r = Math.abs((-_v.y * 0.5 + 0.5) * this.h - this.ballScreen.y);
  }

  private updateObj(o: Obj, w: World, t: number) {
    const L = this.L;
    let v = this.views.get(o.id);
    if (!v) { v = this.viewFor(o); this.views.set(o.id, v); }
    const root = v.root;
    let s = o.s, u = o.u, h = 0;
    if (o.k === "rival") { rivalPos(o, w.t, _p); s = _p.s; u = _p.u; }
    if (o.k === "comet") h = Math.max(0.6, o.a);
    if (o.k === "power") h = 0.7 + Math.sin(t * 3) * 0.15;
    if (o.k === "heart") h = Math.max(0.6, o.a) + Math.sin(t * 3 + o.id) * 0.12;
    if (o.k === "rock") {
      roadPoint(L, o.s0, o.u, L.ramp[Math.round(o.s0)] ?? 0, root.position); roadQuat(L, o.s0, root.quaternion);
      const k = rockFall(o, w.t);
      for (const p of v.parts) {
        const kind = p.userData.kind as string;
        if (kind === "shadow") { p.visible = k < 1; const sc = o.a * (0.8 + 1.0 * k); p.scale.set(sc * 1.4, sc * 1.4, 1); ((p as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.45 * Math.abs(Math.sin(t * 14)); }
        else if (kind === "rockbody") { p.position.y = k < 1 ? 30 * (1 - k) * (1 - k) + o.a * 0.5 : o.a * 0.5; p.rotation.x += k < 1 ? 0.12 : 0; p.rotation.z += k < 1 ? 0.07 : 0; }
        else if (kind === "fire") { p.visible = k < 1; p.position.y = 30 * (1 - k) * (1 - k) + o.a * 0.9; }
      }
      return;
    }
    const R = o.k === "rival" ? R_OF(o.L) : o.k === "guardian" || o.k === "boss" ? R_OF(o.L) * 1.6 : 1;
    if (o.k === "rival" || o.k === "guardian" || o.k === "boss") h = R;
    if (o.k === "comet" || o.k === "power" || o.k === "heart" || o.k === "rival" || o.k === "guardian" || o.k === "boss") {
      roadPoint(L, s, u, h, root.position);
      roadQuat(L, s, root.quaternion);
      if (o.k === "rival" || o.k === "guardian" || o.k === "boss") {
        root.scale.setScalar(R);
        const body = v.parts[0];
        if (o.move === 2 && o.awake) body.rotation.x -= 0.05; else body.rotation.y += 0.004;
        // tag: fades in as it comes into range, green if you can swallow it
        const tag = v.tag!;
        const near = s - w.s;
        const good = w.level >= o.L;
        const big = o.k !== "rival";
        const txt = big ? `${o.name} · L.${short(o.L)}` : `L.${short(o.L)}`;
        const key = `${txt}|${good}`;
        if (key !== v.tagKey) { v.tagKey = key; const m = tag.material as THREE.SpriteMaterial; m.map = this.tagTex(txt, good, big); m.needsUpdate = true; }
        const a = big ? 1 : clamp((PREP - 6 - near) / 10, 0, 1);
        (tag.material as THREE.SpriteMaterial).opacity = a;
        tag.visible = a > 0.02 && near > -2;
        const img = (tag.material as THREE.SpriteMaterial).map?.image as HTMLCanvasElement | undefined;
        const th = (big ? 0.9 : 0.55) + R * 0.22;
        tag.scale.set(th * (img ? img.width / img.height : 2.5), th, 1);
        roadPoint(L, s, u, h + R + 0.35 + th * 0.5, tag.position);
      }
      if (o.k === "comet" || o.k === "heart") v.parts[0].rotation.y += o.k === "heart" ? 0.045 : 0.06;
      return;
    }
    // things fixed to the road
    roadPoint(L, o.s0, o.k === "sweeper" ? o.u0 : o.k === "slider" || o.k === "spinner" || o.k === "pendulum" || o.k === "gate" || o.k === "tunnel" || o.k === "ring" || o.k === "tower" || o.k === "cgate" || o.k === "wind" || o.k === "pit" ? 0 : o.u0, L.ramp[Math.round(o.s0)] ?? 0, root.position);
    roadQuat(L, o.s0, root.quaternion);
    for (const p of v.parts) {
      const k = p.userData.kind as string | undefined;
      if (!k) continue;
      if (k === "spin") p.rotation.z = o.ph + o.c * w.t;
      else if (k === "swing") p.rotation.z = o.w * Math.sin(w.t * o.c + o.ph);
      else if (k === "sweep") { const a = sweepAng(o, w.t); p.rotation.y = o.b > 0 ? Math.PI - a : a; }
      else if (k === "slide") p.position.x = sliderU(o, w.t);
      else if (k === "flame") { const on = ventOn(o, w.t), warn = ventWarn(o, w.t); p.visible = on || warn; p.scale.y = on ? 3 * (0.9 + Math.random() * 0.2) : 0.5; p.position.y = on ? 1.5 : 0.25; }
      else if (k === "ventglow") ((p as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = ventWarn(o, w.t) ? 1.2 : 0.3;
      else if (k === "twirl") p.rotation.z -= 0.05;
      else if (k === "bump") { const a = o.awake ? clamp(1 - (w.t - o.awake) / 0.3, 0, 1) : 0; p.scale.set(o.a * (1 + a * 0.35), 0.36, o.a * (1 + a * 0.35)); }
      else if (k === "windfx") { const g = gustPhase(o, w.t); ((p as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = g < 0.32 ? 0.75 : g > 0.75 ? 0.35 + 0.35 * Math.abs(Math.sin(t * 16)) : 0.22; }
    }
    if (o.k === "wind") { const g = gustPhase(o, w.t), sp = g < 0.32 ? 0.9 : 0.15; for (const f of root.userData.fans as THREE.Object3D[]) f.rotation.y += sp * (o.c > 0 ? 1 : -1); }
    // signs: gate numbers (fitted to you as it comes into view), ice walls
    if (o.k === "gate" && v.sign) {
      const lt = o.op === "-" ? `-${o.L}%` : `+${short(o.L)}`, rt = o.op2 === "-" ? `-${o.L2}%` : `+${short(o.L2)}`;
      const key = `${lt}|${rt}`;
      if (key !== v.signKey) {
        v.signKey = key;
        const good = (op: string, val: number, other: number) => op !== "-" && val >= other;
        const lg = good(o.op, o.L, o.op2 === "-" ? -1 : o.L2), rg = good(o.op2, o.L2, o.op === "-" ? -1 : o.L);
        const ml = v.sign[0].material as THREE.MeshBasicMaterial, mr = v.sign[1].material as THREE.MeshBasicMaterial;
        ml.map = this.signTex(lt, o.op === "-" ? "#e0284a" : lg ? "#2fbf4f" : "#3a8aff"); ml.needsUpdate = true;
        mr.map = this.signTex(rt, o.op2 === "-" ? "#e0284a" : rg ? "#2fbf4f" : "#3a8aff"); mr.needsUpdate = true;
      }
      for (const sg of v.sign) sg.visible = !o.used || w.s - o.s0 < 6;
    }
    if (o.k === "tunnel" && v.sign) {
      const key = `ICE ${short(o.L)}|${w.level >= o.L}`;
      if (key !== v.signKey) { v.signKey = key; const m = v.sign[0].material as THREE.MeshBasicMaterial; m.map = this.signTex(`ICE ${short(o.L)}`, w.level >= o.L ? "#5ab8ff" : "#7a8ab8"); m.needsUpdate = true; }
      v.sign[0].visible = !o.used;
    }
    if (o.k === "tower") {
      const rows = root.userData.rows as THREE.Group[];
      rows.forEach((row, i) => { row.visible = i >= (w.tower ? w.towerRow : 0); });
    }
  }

  dispose() {
    this.clear();
    Object.values(this.geo).forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
    this.bodyMat.dispose(); this.decoMat.dispose();
    this.skyMesh.geometry.dispose(); (this.skyMesh.material as THREE.Material).dispose();
    this.stars.geometry.dispose(); (this.stars.material as THREE.Material).dispose();
    this.dustMesh.dispose(); this.partMesh.geometry.dispose(); (this.partMesh.material as THREE.Material).dispose();
    (this.streakMesh.material as THREE.Material).dispose(); this.streakMesh.dispose();
    this.trail.geometry.dispose(); (this.trail.material as THREE.Material).dispose();
    this.pring.geometry.dispose();
    for (const x of this.texts) (x.s.material as THREE.SpriteMaterial).dispose();
    this.gov.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** floating text: bold rounded letters with a dark outline */
function floatText(text: string, col: string): HTMLCanvasElement {
  const c = document.createElement("canvas"), px = 60;
  const g = c.getContext("2d")!;
  const font = `800 ${px}px ${fontFamily()}`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 28;
  c.width = w; c.height = px + 30;
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  g.lineWidth = 11; g.strokeStyle = "rgba(24,16,48,0.92)"; g.strokeText(text, w / 2, c.height / 2 + 2);
  g.fillStyle = col; g.fillText(text, w / 2, c.height / 2);
  return c;
}

/** a planet ring: bands of colour across its width (tinted by the look's ring colour) */
function ringCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = 128; c.height = 4;
  const g = c.getContext("2d")!;
  const bands = [0.55, 0.9, 0.35, 1, 0.75, 0.2, 0.95, 0.6, 0.85, 0.4];
  bands.forEach((k, i) => { const v = Math.round(150 + k * 105); g.fillStyle = `rgba(${v},${v},${v},${0.55 + k * 0.45})`; g.fillRect((i * 128) / bands.length, 0, 128 / bands.length + 1, 4); });
  return c;
}
