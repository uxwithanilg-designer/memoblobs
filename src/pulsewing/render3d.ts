// Pulsewing GP — the 3D renderer. The world (sky, land, landmark, weather: scenery.ts) and the circuit (trackmesh.ts)
// are built once per stage; this draws everything that moves: the hover-jets (painted bodies, dark trim, glowing
// engines with jet flames, light trails, a shadow on the track, barrel rolls and leans), the pickups (energy orbs,
// repair rings, green boost arches, spiral roll gates), the hazards (geysers that bubble then blow, rocks whose
// shadows grow before they land, crushers slamming down, laser fences, mines, pylons), the Titan (a mechanical serpent
// flying backwards ahead of you with its core in its jaw), the meltdown wall, sparks and explosions, floating text and
// speed streaks. Neon is bright unlit cores plus soft additive halos, so it glows on phones too; desktops add bloom.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { disposeArt, glowTex, ringTex, shadowTex, smokeTex, sprayTex, stripeTex, textCanvas, trailTex } from "./art";
import type { Aim, PwCam } from "./camera";
import { clamp, hash, mix } from "./core";
import { ROLL_T, type Race, type Rider } from "./race";
import { FLOOR, buildLand, buildSky, buildWeather, type Land, type WeatherFx } from "./scenery";
import { HULLS, exhausts, shipGeo, titanGeo, type Hull, type Skin } from "./ships";
import { crusherH, crusherWarn, eachObj, frameAt, geyserState, laserSide, laserWarn, newFrame, pointAt, rockState, widthAt, type Frame, type TObj, type Track } from "./track";
import { buildTrackMeshes, type TrackMeshes } from "./trackmesh";
import { WORLDS, type World } from "./worlds";

const VIEW = 950, BEHIND = 80;
const DANGER = "#ff2e4a";
const _F: Frame = newFrame();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _p = { x: 0, y: 0, z: 0 };
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _e = new THREE.Euler(), _bm = new THREE.Matrix4();

interface ShipView {
  root: THREE.Group; tilt: THREE.Group;
  body: THREE.Mesh; trim: THREE.Mesh; glow: THREE.Mesh; glowMat: THREE.MeshBasicMaterial; bodyMat: THREE.Material;
  flames: THREE.Mesh[]; flameMat: THREE.MeshBasicMaterial;
  trail: THREE.Mesh; tGeo: THREE.BufferGeometry; tp: Float32Array; tn: number; tLast: number;
  shadow: THREE.Mesh; col: THREE.Color; gcol: THREE.Color; hull: Hull;
}
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; g: number; spin: number }
interface Txt { sp: THREE.Sprite; t: number; follow: boolean; big: boolean; x: number; y: number; z: number; ar: number; slot: number; key?: string }
interface LaserV { g: THREE.Group; beams: THREE.Mesh[]; glows: THREE.Mesh[]; posts: THREE.Mesh[] }
const TRAIL_N = 26;

/** an instanced pool that is refilled every frame */
class Pool {
  mesh: THREE.InstancedMesh; n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number, colors = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false;
    if (colors) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, c?: THREE.Color) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, m); if (c && this.mesh.instanceColor) this.mesh.setColorAt(this.n, c); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

export class PW3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(66, 1, 0.4, 9000);
  readonly q: Quality;
  private gov: FrameGovernor; private basePr = 1;
  private composer: EffectComposer | null = null; private bloom: UnrealBloomPass | null = null;
  private w = 1; private h = 1;
  private W!: World; private R!: World;
  private race!: Race; private T!: Track;
  private time = 0;
  private seed = 0;
  // the world and the circuit
  private sky: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; sunDir: THREE.Vector3 } | null = null;
  private land: Land | null = null; private weather: WeatherFx | null = null; private tmesh: TrackMeshes | null = null;
  private worldKey = "";
  private hemi = new THREE.HemisphereLight("#ffffff", "#000000", 1.0);
  private sun = new THREE.DirectionalLight("#ffffff", 1.6);
  private shipTrim: THREE.Material;
  // objects
  private orbs: Pool; private orbGlow: THREE.Points; private orbPos: Float32Array; private orbCol: Float32Array; private nOrbGlow = 0;
  private hazGlow: THREE.Points; private hazPos: Float32Array; private hazCol: Float32Array; private nHaz = 0;
  private repairs: Pool; private arches: Pool; private archFill: Pool; private gates: Pool; private gateCoil: Pool;
  private vents: Pool; private sprays: Pool; private rocks: Pool; private shadows: Pool; private warns: Pool;
  private crushers: Pool; private crushPosts: Pool; private mines: Pool; private mineRings: Pool; private pylons: Pool; private pylonRings: Pool;
  private lasers: LaserV[] = [];
  private ships: ShipView[] = [];
  private boss: { g: THREE.Group; head: THREE.Group; segs: THREE.Group[]; core: THREE.Mesh; coreMat: THREE.MeshBasicMaterial; glow: THREE.Sprite; lineMat: THREE.MeshBasicMaterial } | null = null;
  private wave: THREE.Group | null = null;
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private smokes: { sp: THREE.Sprite; t: number; max: number; vx: number; vy: number; vz: number }[] = [];
  private texts: Txt[] = [];
  private streaks: THREE.InstancedMesh; private streakP: { s: number; u: number; h: number; len: number }[] = [];
  private flash = 0;
  /** where your ship is, and the track's frame there (for the camera and the texts) */
  readonly shipPos = new THREE.Vector3();
  readonly shipT = new THREE.Vector3(0, 0, -1);
  readonly shipN = new THREE.Vector3(0, 1, 0);

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    this.scene.add(this.hemi, this.sun, this.sun.target);
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.shipTrim = quality === "low" ? new THREE.MeshLambertMaterial({ color: "#16171d" }) : new THREE.MeshStandardMaterial({ color: "#14151b", metalness: 0.7, roughness: 0.38, envMapIntensity: 0.8 });
    const add = (g: THREE.BufferGeometry, c: string, op = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op, blending: op < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: op >= 1 });
    void add;
    const additive = (map: THREE.Texture | null, c = "#ffffff", op = 1) => new THREE.MeshBasicMaterial({ map, color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.orbs = new Pool(new THREE.IcosahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 220, true);
    this.orbPos = new Float32Array(240 * 3); this.orbCol = new Float32Array(240 * 3);
    const og = new THREE.BufferGeometry(); og.setAttribute("position", new THREE.BufferAttribute(this.orbPos, 3)); og.setAttribute("color", new THREE.BufferAttribute(this.orbCol, 3));
    this.orbGlow = new THREE.Points(og, new THREE.PointsMaterial({ map: glowTex(), size: 2.8, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.orbGlow.frustumCulled = false;
    this.hazPos = new Float32Array(300 * 3); this.hazCol = new Float32Array(300 * 3);
    const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.BufferAttribute(this.hazPos, 3)); hg.setAttribute("color", new THREE.BufferAttribute(this.hazCol, 3));
    this.hazGlow = new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex(), size: 6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.hazGlow.frustumCulled = false;
    // repair rings: a green ring with a plus inside
    const rep = new THREE.TorusGeometry(0.95, 0.13, 6, 28);
    this.repairs = new Pool(rep, new THREE.MeshBasicMaterial({ color: "#3aff7a" }), 12);
    // boost arches: a half ring standing over part of the track, its inside filled with a soft glow
    this.arches = new Pool(new THREE.TorusGeometry(1, 0.06, 6, 28, Math.PI), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 24, true);
    const fill = new THREE.CircleGeometry(1, 24, 0, Math.PI);
    this.archFill = new Pool(fill, additive(glowTex(), "#ffffff", 0.45), 24, true);
    // roll gates: a ring wound with a spiral coil
    this.gates = new Pool(new THREE.TorusGeometry(1, 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: "#ff4ad8" }), 16);
    this.gateCoil = new Pool(new THREE.TorusKnotGeometry(1, 0.025, 160, 4, 1, 12), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 16);
    // geysers: a vent ring on the track and the spray column
    this.vents = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), additive(ringTex()), 64, true);
    const col = new THREE.CylinderGeometry(1, 0.55, 1, 14, 1, true); col.translate(0, 0.5, 0);
    this.sprays = new Pool(col, additive(sprayTex(), "#ffffff", 0.9), 64, true);
    // rocks, their shadows and the warning rings
    this.rocks = new Pool(new THREE.DodecahedronGeometry(1, 0), quality === "low" ? new THREE.MeshLambertMaterial({ color: "#5a4a44" }) : new THREE.MeshStandardMaterial({ color: "#5a4a44", roughness: 0.9 }), 48, true);
    this.shadows = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false }), 80);
    this.warns = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), additive(ringTex(), DANGER), 80, true);
    // crushers: a heavy striped block on two posts
    const st = stripeTex().clone(); st.needsUpdate = true; st.repeat.set(2, 1);
    this.crushers = new Pool(box, quality === "low" ? new THREE.MeshLambertMaterial({ map: st }) : new THREE.MeshStandardMaterial({ map: st, metalness: 0.4, roughness: 0.5 }), 24);
    this.crushPosts = new Pool(box, new THREE.MeshLambertMaterial({ color: "#2a2a34" }), 48);
    // mines: a spiked core and a pulsing ring
    const mg: THREE.BufferGeometry[] = [new THREE.IcosahedronGeometry(0.55, 0).toNonIndexed()];
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.7, 0.7, 0], [-0.7, 0.7, 0]]) { const c = new THREE.ConeGeometry(0.13, 0.5, 5).toNonIndexed(); c.translate(0, 0.6, 0); _q.setFromUnitVectors(_v.set(0, 1, 0), _v2.set(x, y, z).normalize()); c.applyQuaternion(_q); mg.push(c); }
    for (const g of mg) { g.deleteAttribute("uv"); g.deleteAttribute("normal"); }
    const mineG = mergeAll(mg);
    this.mines = new Pool(mineG, new THREE.MeshBasicMaterial({ color: "#ff3d1f" }), 160);
    this.mineRings = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), additive(ringTex(), "#ff5a2a"), 160, true);
    // pylons: tall dark pillars with glowing bands
    const pyl = new THREE.CylinderGeometry(1, 1, 1, 8); pyl.translate(0, 0.5, 0);
    this.pylons = new Pool(pyl, quality === "low" ? new THREE.MeshLambertMaterial({ color: "#1c1c26" }) : new THREE.MeshStandardMaterial({ color: "#1c1c26", metalness: 0.6, roughness: 0.4 }), 90);
    this.pylonRings = new Pool(new THREE.TorusGeometry(1.08, 0.09, 4, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 270, true);
    const maxP = quality === "low" ? 320 : 700;
    this.partMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), maxP); this.partMesh.count = 0; this.partMesh.frustumCulled = false;
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxP * 3), 3);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }), 48);
    this.streaks.count = 0; this.streaks.frustumCulled = false;
    for (let i = 0; i < 48; i++) this.streakP.push({ s: 0, u: 0, h: 0, len: 0 });
    for (const p of [this.orbs, this.repairs, this.arches, this.archFill, this.gates, this.gateCoil, this.vents, this.sprays, this.rocks, this.shadows, this.warns, this.crushers, this.crushPosts, this.mines, this.mineRings, this.pylons, this.pylonRings]) this.scene.add(p.mesh);
    this.scene.add(this.orbGlow, this.hazGlow, this.partMesh, this.streaks);
    // laser fences: a small pool of groups
    for (let i = 0; i < 10; i++) {
      const lg = new THREE.Group(); lg.visible = false;
      const beams: THREE.Mesh[] = [], glows: THREE.Mesh[] = [], posts: THREE.Mesh[] = [];
      for (let k = 0; k < 2; k++) {
        const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" })); beams.push(b); lg.add(b);
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(glowTex(), DANGER, 0.9)); glows.push(gl); lg.add(gl);
      }
      for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ff5a70" })); posts.push(p); lg.add(p); }
      this.lasers.push({ g: lg, beams, glows, posts }); this.scene.add(lg);
    }
    if (quality === "high" && !isPhone()) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.5, 0.72);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
  }

  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); this.composer?.setSize(this.w, this.h); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }
  /** a world position on the track */
  at(s: number, u: number, h: number, out = new THREE.Vector3()) { pointAt(this.T, s, u, h, _p); return out.set(_p.x, _p.y, _p.z); }

  // ---------------------------------------------------------------- a new race
  setRace(race: Race, skin: Skin) {
    const d = race.def;
    this.race = race; this.T = race.T;
    this.W = WORLDS[d.w]; this.R = WORLDS[d.w2];
    this.seed = hash(d.seed, 0x1a4d);
    for (const p of this.parts) p.life = 0;
    for (const t of this.texts) { this.scene.remove(t.sp); t.sp.material.map?.dispose(); t.sp.material.dispose(); }
    this.texts = [];
    for (const s of this.smokes) { this.scene.remove(s.sp); s.sp.material.dispose(); }
    this.smokes = [];
    // the world (sky, light, fog) when it changes; the land and the circuit every stage (the circuit is new)
    const key = `${d.w}:${d.w2}`;
    if (key !== this.worldKey) {
      this.worldKey = key;
      if (this.sky) { this.scene.remove(this.sky.mesh); this.sky.mesh.geometry.dispose(); this.sky.mat.dispose(); }
      this.sky = buildSky(this.W); this.scene.add(this.sky.mesh);
      const fog = new THREE.Color(this.W.fog);
      this.scene.fog = new THREE.Fog(fog, 380, 3400);
      this.scene.background = new THREE.Color(this.W.sky[1]);
      this.hemi.color.set(mix(this.W.sky[1], "#ffffff", 0.55)); this.hemi.groundColor.set(mix(this.W.ground[0], "#000000", 0.3)); this.hemi.intensity = 1.1;
      this.sun.color.set(this.W.sun); this.sun.intensity = 1.5 * this.W.sunK;
      if (this.weather) { this.scene.remove(this.weather.points); this.weather.dispose(); }
      this.weather = buildWeather(this.W, this.q); if (this.weather) this.scene.add(this.weather.points);
      // hazard colours that belong to the track's world
      (this.sprays.mesh.material as THREE.MeshBasicMaterial).color.set(this.R.spray);
      (this.repairs.mesh.material as THREE.MeshBasicMaterial).color.set("#3aff7a");
    }
    if (this.land) { this.scene.remove(this.land.group); this.land.dispose(); }
    this.land = buildLand(this.T, this.W, this.q, this.seed); this.scene.add(this.land.group);
    if (this.tmesh) { this.scene.remove(this.tmesh.group); this.tmesh.dispose(); }
    this.tmesh = buildTrackMeshes(this.T, this.R, this.q, FLOOR[this.W.landmark], this.seed); this.scene.add(this.tmesh.group);
    // ships
    for (const s of this.ships) this.dropShip(s);
    this.ships = race.riders.map((rd) => this.makeShip(rd, rd.me ? skin : null));
    // the Titan
    if (this.boss) { this.scene.remove(this.boss.g); this.boss = null; }
    if (race.boss) this.makeBoss();
    if (this.wave) { this.scene.remove(this.wave); this.wave = null; }
    if (d.type === "melt") this.makeWave();
  }

  private makeShip(rd: Rider, skin: Skin | null): ShipView {
    const hull: Hull = skin?.hull ?? HULLS[rd.ship % HULLS.length];
    const geo = shipGeo(hull);
    const col = new THREE.Color(skin?.col ?? rd.col), gcol = new THREE.Color(skin?.glow ?? mix(rd.col, "#ffffff", 0.45));
    const bodyMat = this.q === "low" ? new THREE.MeshLambertMaterial({ color: col }) : new THREE.MeshStandardMaterial({ color: col, metalness: 0.55, roughness: 0.28, envMapIntensity: 1.1 });
    const glowMat = new THREE.MeshBasicMaterial({ color: gcol });
    const root = new THREE.Group(), tilt = new THREE.Group();
    const body = new THREE.Mesh(geo.body, bodyMat), trim = new THREE.Mesh(geo.trim, this.shipTrim), glow = new THREE.Mesh(geo.glow, glowMat);
    tilt.add(body, trim, glow);
    root.add(tilt);
    // jet flames out of every exhaust
    const flameMat = new THREE.MeshBasicMaterial({ map: trailTex(), color: gcol, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const fg = new THREE.ConeGeometry(0.2, 1.2, 10, 1, true); fg.rotateX(Math.PI / 2); fg.translate(0, 0, 0.6);
    // the trail texture fades along u; the cone's uv runs round it (u) and along it (v): swap so it fades along the flame
    const uv = fg.getAttribute("uv") as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) { const a = uv.getX(i), b = uv.getY(i); uv.setXY(i, 1 - b, a); }
    const flames: THREE.Mesh[] = [];
    for (const [x, y, z] of exhausts(hull)) { const f = new THREE.Mesh(fg, flameMat); f.position.set(x, y, z); tilt.add(f); flames.push(f); }
    // the light trail (a ribbon of recent exhaust positions, facing the camera)
    const tGeo = new THREE.BufferGeometry();
    const tp = new Float32Array(TRAIL_N * 3);
    tGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
    tGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
    const tuv = new Float32Array(TRAIL_N * 2 * 2); for (let i = 0; i < TRAIL_N; i++) { tuv[i * 4] = i / (TRAIL_N - 1); tuv[i * 4 + 1] = 0; tuv[i * 4 + 2] = i / (TRAIL_N - 1); tuv[i * 4 + 3] = 1; }
    tGeo.setAttribute("uv", new THREE.BufferAttribute(tuv, 2));
    const idx: number[] = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    tGeo.setIndex(idx); tGeo.setDrawRange(0, 0);
    // the ribbon moves every frame: give it a huge fixed bound so three never measures it
    tGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    const trail = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    trail.frustumCulled = false;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.85 }));
    this.scene.add(root, trail, shadow);
    return { root, tilt, body, trim, glow, glowMat, bodyMat, flames, flameMat, trail, tGeo, tp, tn: 0, tLast: 0, shadow, col, gcol, hull };
  }
  private dropShip(s: ShipView) {
    this.scene.remove(s.root, s.trail, s.shadow);
    s.bodyMat.dispose(); s.glowMat.dispose(); s.flameMat.dispose(); s.tGeo.dispose(); (s.trail.material as THREE.Material).dispose();
    s.shadow.geometry.dispose(); (s.shadow.material as THREE.Material).dispose();
    if (s.flames[0]) s.flames[0].geometry.dispose();
  }

  private makeBoss() {
    const tg = titanGeo(), W = this.W;
    const g = new THREE.Group();
    const bodyMat = this.q === "low" ? new THREE.MeshLambertMaterial({ color: "#2a2a34" }) : new THREE.MeshStandardMaterial({ color: "#2a2a34", metalness: 0.7, roughness: 0.35 });
    const lineMat = new THREE.MeshBasicMaterial({ color: W.accent });
    const mk = (geo: { body: THREE.BufferGeometry; trim: THREE.BufferGeometry; glow: THREE.BufferGeometry }) => { const gg = new THREE.Group(); gg.add(new THREE.Mesh(geo.body, bodyMat), new THREE.Mesh(geo.trim, this.shipTrim), new THREE.Mesh(geo.glow, lineMat)); return gg; };
    const head = mk(tg.head);
    const coreMat = new THREE.MeshBasicMaterial({ color: DANGER });
    const core = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), coreMat); core.position.set(0, -0.6, -3.6);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(14, 14, 1); glow.position.copy(core.position);
    head.add(core, glow);
    g.add(head);
    const segs: THREE.Group[] = [];
    for (let i = 0; i < 11; i++) { const s = mk(tg.seg); s.scale.setScalar(1 - i * 0.055); g.add(s); segs.push(s); }
    g.traverse((o) => { o.frustumCulled = false; });
    this.boss = { g, head, segs, core, coreMat, glow, lineMat };
    this.scene.add(g);
  }
  private makeWave() {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ map: sprayTex(), color: "#ff5a12", transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); wall.position.y = 0.5; g.add(wall);
    const m2 = new THREE.MeshBasicMaterial({ map: glowTex(), color: "#ffb02e", transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const base = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m2); base.position.z = 0.3; g.add(base);
    g.traverse((o) => { o.frustumCulled = false; });
    this.wave = g; this.scene.add(g);
  }

  // ---------------------------------------------------------------- effects
  burst(p: THREE.Vector3, color: string, n: number, speed: number, size: number, up = 3, g = 12) {
    const max = this.partMesh.instanceMatrix.count;
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      let slot = this.parts.find((q) => q.life <= 0);
      if (!slot) { if (this.parts.length >= max) break; slot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, g, spin: 0 }; this.parts.push(slot); }
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1;
      slot.x = p.x; slot.y = p.y; slot.z = p.z;
      slot.vx = Math.cos(a) * speed * e; slot.vz = Math.sin(a) * speed * e; slot.vy = up * (0.4 + Math.random());
      slot.life = slot.max = 0.5 + Math.random() * 0.6; slot.col.copy(c); slot.s = size * (0.6 + Math.random() * 0.8); slot.g = g; slot.spin = Math.random() * 6;
    }
  }
  smoke(p: THREE.Vector3, color: string, n: number, size: number) {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color, transparent: true, opacity: 0.7, depthWrite: false }));
      sp.position.copy(p); sp.scale.setScalar(size);
      this.scene.add(sp);
      this.smokes.push({ sp, t: 0, max: 1 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 6 });
    }
    while (this.smokes.length > 40) { const o = this.smokes.shift()!; this.scene.remove(o.sp); o.sp.material.dispose(); }
  }
  /** a ship blowing up */
  boom(rd: Rider) {
    const s = this.ships[rd.i]; if (!s) return;
    const p = s.root.position.clone();
    this.burst(p, mix(`#${s.col.getHexString()}`, "#ffffff", 0.2), 30, 9, 0.32, 5, 10); this.burst(p, "#ffb02e", 18, 12, 0.22, 6, 8); this.burst(p, "#ffffff", 10, 6, 0.16, 4, 6);
    this.smoke(p, "#3a3436", 5, 5);
  }
  /** sparks off a rail or another ship */
  sparks(p: THREE.Vector3, n = 8) { this.burst(p, "#ffd27a", n, 7, 0.1, 3, 18); }
  /** a floating text; one with a key replaces the last one with the same key */
  text(p: THREE.Vector3, s: string, color: string, big = false, follow = true, key?: string) {
    if (key) for (let i = this.texts.length - 1; i >= 0; i--) { const o = this.texts[i]; if (o.key !== key) continue; this.scene.remove(o.sp); o.sp.material.map?.dispose(); o.sp.material.dispose(); this.texts.splice(i, 1); }
    const cv = textCanvas(s, color, big), ar = cv.width / cv.height;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    sp.renderOrder = 20; sp.scale.set((big ? 1.1 : 0.85) * ar, big ? 1.1 : 0.85, 1);
    sp.position.copy(p); this.scene.add(sp);
    // at most two texts follow your ship at once (the oldest goes)
    if (follow) {
      const live = this.texts.filter((q) => q.follow);
      while (live.length >= 2) { const o = live.shift()!; const k = this.texts.indexOf(o); this.scene.remove(o.sp); o.sp.material.map?.dispose(); o.sp.material.dispose(); this.texts.splice(k, 1); }
    }
    const used = new Set(this.texts.filter((q) => q.follow).map((q) => q.slot));
    let slot = 0; while (used.has(slot) && slot < 2) slot++;
    this.texts.push({ sp, t: 0, follow, big, x: p.x, y: p.y, z: p.z, ar, slot, key });
    if (this.texts.length > 8) { const o = this.texts.shift()!; this.scene.remove(o.sp); o.sp.material.map?.dispose(); o.sp.material.dispose(); }
  }
  lightning() { this.flash = 1; }
  shipOf(i: number) { return this.ships[i]?.root.position; }

  // ---------------------------------------------------------------- the frame
  render(race: Race, cam: PwCam, dt: number, want: Aim) {
    this.time += dt;
    const T = this.T, me = race.me, t = race.time;
    // your ship's spot and the track's frame there (smoothed by the camera)
    frameAt(T, me.s, _F);
    this.shipT.set(_F.tx, _F.ty, _F.tz); this.shipN.set(_F.ux, _F.uy, _F.uz);
    this.at(me.s, me.u, me.h + 0.9, this.shipPos);
    cam.update(dt, this.shipPos, this.shipT, this.shipN, want);
    cam.apply(this.camera);
    if (this.sky) { this.sky.mesh.position.copy(this.camera.position); const u = this.sky.mat.uniforms; u.time.value = this.time; u.flash.value = this.flash; }
    this.flash = Math.max(0, this.flash - dt * 3);
    this.sun.position.copy(this.camera.position).addScaledVector(this.sky?.sunDir ?? _v.set(0, 1, 0), 400); this.sun.target.position.copy(this.camera.position);
    this.land?.tick(this.time, this.camera.position);
    this.tmesh?.tick(this.time);
    if (this.weather) this.weather.tick(dt, this.camera.position, this.shipT, me.v);
    this.updateObjects(race, me.s, t);
    this.updateShips(race, dt);
    this.updateBoss(race);
    this.updateWave(race);
    this.updateParts(dt);
    this.updateTexts(dt);
    this.updateStreaks(race, dt);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  /** the matrix for an object at track position (s, u), h above it, scaled, turned `spin` round the track's up */
  private place(s: number, u: number, h: number, sx: number, sy: number, sz: number, spin = 0, out = _m) {
    pointAt(this.T, s, u, h, _p, _F);
    _X.set(_F.rx, _F.ry, _F.rz); _Y.set(_F.ux, _F.uy, _F.uz); _Z.set(-_F.tx, -_F.ty, -_F.tz);
    out.makeBasis(_X, _Y, _Z);
    if (spin) { _bm.makeRotationY(spin); out.multiply(_bm); }
    _s.set(sx, sy, sz); out.scale(_s);
    out.setPosition(_p.x, _p.y, _p.z);
    return out;
  }
  private haz(x: number, y: number, z: number, c: THREE.Color, k: number) {
    if (this.nHaz >= 300) return;
    const i = this.nHaz++ * 3;
    this.hazPos[i] = x; this.hazPos[i + 1] = y; this.hazPos[i + 2] = z;
    this.hazCol[i] = c.r * k; this.hazCol[i + 1] = c.g * k; this.hazCol[i + 2] = c.b * k;
  }
  private updateObjects(race: Race, camS: number, t: number) {
    const T = this.T, time = this.time;
    for (const p of [this.orbs, this.repairs, this.arches, this.archFill, this.gates, this.gateCoil, this.vents, this.sprays, this.rocks, this.shadows, this.warns, this.crushers, this.crushPosts, this.mines, this.mineRings, this.pylons, this.pylonRings]) p.begin();
    this.nHaz = 0; this.nOrbGlow = 0;
    let li = 0;
    const cOrb = new THREE.Color(this.R.strip), cAcc = new THREE.Color(this.R.accent), cDanger = new THREE.Color(DANGER), cSpray = new THREE.Color(this.R.spray), cEdge = new THREE.Color(this.R.edge2), cWhite = new THREE.Color("#ffffff");
    const cRock = new THREE.Color(mix(this.W.ground[0], "#6a5a54", 0.6));
    eachObj(T, camS - BEHIND, camS + VIEW, (o, s) => {
      switch (o.k) {
        case "orb": {
          if (!o.alive) break;
          const bob = Math.sin(time * 3 + o.id) * 0.25;
          this.place(s, o.u, 1.3 + bob, 1, 1, 1, time * 2 + o.id); this.orbs.add(_m, cOrb);
          if (this.nOrbGlow < 240) { const i = this.nOrbGlow++ * 3; this.orbPos[i] = _p.x; this.orbPos[i + 1] = _p.y; this.orbPos[i + 2] = _p.z; this.orbCol[i] = cOrb.r; this.orbCol[i + 1] = cOrb.g; this.orbCol[i + 2] = cOrb.b; }
          break;
        }
        case "repair": {
          if (!o.alive) break;
          this.place(s, o.u, 1.5, 1, 1, 1, time * 2.4); this.repairs.add(_m);
          this.haz(_p.x, _p.y, _p.z, _c.set("#3aff7a"), 0.8);
          break;
        }
        case "arch": {
          const w = o.w, pulse = 1 + Math.sin(time * 6 + o.id) * 0.03;
          this.place(s, o.u, 0, w * pulse, w * 0.9 * pulse, w * pulse); this.arches.add(_m, cAcc);
          this.archFill.add(_m, _c.copy(cAcc).multiplyScalar(0.6 + Math.sin(time * 5) * 0.15));
          this.haz(_p.x, _p.y + w * 0.9, _p.z, cAcc, 0.6);
          break;
        }
        case "rollgate": {
          this.place(s, o.u, o.w + 0.3, o.w, o.w, o.w);
          // the gate faces you: a ring in the plane across the track
          _bm.makeRotationX(0); this.gates.add(_m);
          this.place(s, o.u, o.w + 0.3, o.w, o.w, o.w); _bm.makeRotationZ(time * 3); _m.multiply(_bm); this.gateCoil.add(_m);
          this.haz(_p.x, _p.y, _p.z, _c.set("#ff4ad8"), 0.5);
          break;
        }
        case "geyser": {
          const st = geyserState(o, t);
          this.place(s, o.u, 0.06, o.w * 2.6, 1, o.w * 2.6); this.vents.add(_m, st === 1 ? _c.copy(cSpray).multiplyScalar(1.2 + Math.sin(time * 30) * 0.4) : _c.copy(cSpray).multiplyScalar(0.55));
          if (st === 2) {
            const ph = ((t / o.a + o.ph) % 1 + 1) % 1, on = o.b / o.a, k = Math.min(1, ph / (on * 0.25)) * Math.min(1, (on - ph) / (on * 0.2));
            this.place(s, o.u, 0, o.w * 1.05, 2 + 13 * k, o.w * 1.05, time * 4); this.sprays.add(_m, cSpray);
            this.haz(_p.x, _p.y + 4, _p.z, cSpray, 0.9);
          } else if (st === 1) this.haz(_p.x, _p.y + 0.5, _p.z, cSpray, 0.5);
          break;
        }
        case "rock": {
          const st = rockState(o, t);
          if (st.st === 0 || st.st === 4) break;
          const sc = o.w * 0.95;
          if (st.st === 1 || st.st === 2) {
            const k = st.st === 1 ? st.k * 0.85 : 0.85 + st.k * 0.15;
            this.place(s, o.u, 0.08, sc * 2.4 * k, 1, sc * 2.4 * k); this.shadows.add(_m);
            this.place(s, o.u, 0.1, sc * 3, 1, sc * 3, time * 2); this.warns.add(_m, _c.copy(cDanger).multiplyScalar(0.6 + Math.sin(time * 20) * 0.4));
            if (st.st === 2) { this.place(s, o.u, sc + 60 * (1 - st.k) * (1 - st.k), sc, sc, sc, time * 3); this.rocks.add(_m, cRock); this.haz(_p.x, _p.y, _p.z, _c.set("#ff7a2a"), 0.5); }
          } else {
            const fade = st.k > 0.85 ? 1 - (st.k - 0.85) / 0.15 : 1;
            this.place(s, o.u, sc * 0.75 * fade, sc * fade, sc * 0.8 * fade, sc * fade, o.id); this.rocks.add(_m, cRock);
          }
          break;
        }
        case "crusher": {
          const hgt = crusherH(o, t), warn = crusherWarn(o, t);
          const y = 0.9 + hgt * 9;
          this.place(s, o.u, y, o.w * 2, 1.8, o.l * 2); this.crushers.add(_m);
          for (const sd of [-1, 1]) { this.place(s, o.u + sd * (o.w + 0.4), 6, 0.6, 12, 0.6); this.crushPosts.add(_m); }
          this.place(s, o.u, 0.07, o.w * 2.2, 1, o.l * 2.4); this.warns.add(_m, _c.copy(cDanger).multiplyScalar(0.25 + warn * 0.9 + (hgt < 0.4 ? 0.6 : 0)));
          if (warn > 0 || hgt < 1) this.haz(_p.x, _p.y + y, _p.z, cDanger, 0.3 + warn * 0.6);
          break;
        }
        case "mine": {
          if (!o.alive) break;
          if (o.once && t > o.t + 3.5) break;
          this.place(s, o.u, 0.75 + Math.sin(time * 4 + o.id) * 0.08, 1.15, 1.15, 1.15, time * 1.5 + o.id); this.mines.add(_m);
          const pk = (time * 1.6 + o.id * 0.37) % 1;
          this.place(s, o.u, 0.06, 2.2 + pk * 2.2, 1, 2.2 + pk * 2.2); this.mineRings.add(_m, _c.set("#ff5a2a").multiplyScalar(1 - pk));
          this.haz(_p.x, _p.y + 0.75, _p.z, _c.set("#ff4a1a"), 0.55);
          break;
        }
        case "pylon": {
          this.place(s, o.u, 0, o.w, 9, o.w); this.pylons.add(_m);
          for (let k = 0; k < 3; k++) { this.place(s, o.u, 2 + k * 3, o.w, o.w, o.w); this.pylonRings.add(_m, k === 1 ? cDanger : cEdge); }
          this.place(s, o.u, 9.4, 1, 1, 1); this.haz(_p.x, _p.y, _p.z, cDanger, 0.8 + Math.sin(time * 6 + o.id) * 0.2);
          break;
        }
        case "laser": {
          if (o.once && t > o.t + 3.5) break;
          if (li < this.lasers.length) this.showLaser(this.lasers[li++], o, s, t);
          break;
        }
      }
    });
    for (let i = li; i < this.lasers.length; i++) this.lasers[i].g.visible = false;
    for (const p of [this.orbs, this.repairs, this.arches, this.archFill, this.gates, this.gateCoil, this.vents, this.sprays, this.rocks, this.shadows, this.warns, this.crushers, this.crushPosts, this.mines, this.mineRings, this.pylons, this.pylonRings]) p.end();
    const og = this.orbGlow.geometry; (og.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (og.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true; og.setDrawRange(0, this.nOrbGlow);
    const hg = this.hazGlow.geometry; (hg.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (hg.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true; hg.setDrawRange(0, this.nHaz);
    void cWhite;
  }
  private showLaser(v: LaserV, o: TObj, s: number, t: number) {
    const T = this.T, W = widthAt(T, s);
    v.g.visible = true;
    this.place(s, 0, 0, 1, 1, 1); v.g.matrixAutoUpdate = false; v.g.matrix.copy(_m);
    const side = laserSide(o, t), warn = laserWarn(o, t), H = 1.4;
    for (let k = 0; k < 3; k++) { const p = v.posts[k]; p.position.set((k - 1) * W, H / 2 + 0.4, 0); p.scale.set(0.35, H + 0.8, 0.35); }
    for (let k = 0; k < 2; k++) {
      const half = k === 0 ? -1 : 1;
      const on = side === 0 || side === half, flick = warn === half && Math.sin(this.time * 40) > 0;
      const b = v.beams[k], g = v.glows[k];
      b.visible = on || flick; g.visible = on || flick;
      b.position.set(half * W / 2, H * 0.55, 0); b.scale.set(W, on ? 0.12 : 0.05, 0.12);
      g.position.set(half * W / 2, H * 0.55, 0); g.scale.set(W * 1.05, on ? 2.4 : 1, 1);
      (g.material as THREE.MeshBasicMaterial).opacity = on ? 0.9 : 0.35;
      (b.material as THREE.MeshBasicMaterial).color.set(on ? "#ffffff" : "#ff8a9a");
    }
  }

  private updateShips(race: Race, dt: number) {
    const T = this.T, t = this.time, camP = this.camera.position;
    for (const rd of race.riders) {
      const sv = this.ships[rd.i];
      if (!sv) continue;
      const alive = !rd.out && rd.crash <= 0;
      const show = alive && !(rd.ghost > 0 && Math.sin(t * 40) > 0.3);
      sv.root.visible = show; sv.shadow.visible = alive;
      if (!alive) { sv.tn = 0; sv.tGeo.setDrawRange(0, 0); continue; }
      const hover = 0.75 + Math.sin(t * 3.1 + rd.i) * 0.08;
      pointAt(T, rd.s, rd.u, rd.h + hover, _p, _F);
      sv.root.position.set(_p.x, _p.y, _p.z);
      _X.set(_F.rx, _F.ry, _F.rz); _Y.set(_F.ux, _F.uy, _F.uz); _Z.set(-_F.tx, -_F.ty, -_F.tz);
      _m.makeBasis(_X, _Y, _Z); sv.root.quaternion.setFromRotationMatrix(_m);
      // a rival passing right through the camera is hidden for that moment
      if (!rd.me && sv.root.position.distanceToSquared(camP) < 4 * 4) sv.root.visible = false;
      const steer = clamp((rd.uT - rd.u) * 0.06, -0.3, 0.3);
      const rollA = rd.roll > 0 ? rd.rollDir * -(1 - rd.roll / ROLL_T) * Math.PI * 2 : 0;
      _e.set(rd.air ? -0.12 : 0, -steer, rd.lean * 0.7 + rollA); sv.tilt.quaternion.setFromEuler(_e);
      // flames: longer when boosting
      const boost = rd.burst > 0 || rd.arch > 0 || rd.pad > 0;
      const fk = (boost ? 1.9 : 1) * (0.9 + Math.random() * 0.2) * clamp(rd.v / rd.top, 0.3, 1.3);
      for (const f of sv.flames) f.scale.set(boost ? 1.5 : 1, boost ? 1.5 : 1, fk);
      sv.flameMat.color.copy(sv.gcol); if (rd.burst > 0) sv.flameMat.color.lerp(_c.set("#ffffff"), 0.35);
      sv.glowMat.color.copy(sv.gcol); if (boost) sv.glowMat.color.lerp(_c.set("#ffffff"), 0.4);
      // the shadow on the track
      pointAt(T, rd.s, rd.u, 0.05, _p, _F);
      sv.shadow.position.set(_p.x, _p.y, _p.z); sv.shadow.quaternion.copy(sv.root.quaternion);
      const sh = clamp(1 - rd.h / 12, 0.2, 1); sv.shadow.scale.setScalar(sh);
      // the light trail: sample the exhaust position, build a ribbon facing the camera
      _v.set(0, 0.5, 2.2).applyQuaternion(sv.root.quaternion).add(sv.root.position);
      if (sv.tn === 0 || t - sv.tLast > 0.022) {
        sv.tLast = t;
        sv.tp.copyWithin(3, 0, (TRAIL_N - 1) * 3);
        sv.tp[0] = _v.x; sv.tp[1] = _v.y; sv.tp[2] = _v.z;
        sv.tn = Math.min(TRAIL_N, sv.tn + 1);
      } else { sv.tp[0] = _v.x; sv.tp[1] = _v.y; sv.tp[2] = _v.z; }
      const pos = sv.tGeo.getAttribute("position") as THREE.BufferAttribute, col = sv.tGeo.getAttribute("color") as THREE.BufferAttribute;
      const wd = (rd.me ? 0.55 : 0.45) * (boost ? 1.5 : 1);
      if (sv.tn < 2) { sv.tGeo.setDrawRange(0, 0); continue; }
      for (let i = 0; i < sv.tn; i++) {
        const j = Math.min(sv.tn - 1, i + 1), a = i === sv.tn - 1 ? Math.max(0, i - 1) : i;
        _v.set(sv.tp[j * 3] - sv.tp[a * 3], sv.tp[j * 3 + 1] - sv.tp[a * 3 + 1], sv.tp[j * 3 + 2] - sv.tp[a * 3 + 2]);
        _v2.set(camP.x - sv.tp[i * 3], camP.y - sv.tp[i * 3 + 1], camP.z - sv.tp[i * 3 + 2]);
        // fade out where the ribbon comes close to the camera (it would fill the screen)
        const near = clamp((_v2.length() - 5) / 14, 0, 1);
        _v.cross(_v2).normalize().multiplyScalar(wd * (1 - (i / TRAIL_N) * 0.6));
        pos.setXYZ(i * 2, sv.tp[i * 3] + _v.x, sv.tp[i * 3 + 1] + _v.y, sv.tp[i * 3 + 2] + _v.z);
        pos.setXYZ(i * 2 + 1, sv.tp[i * 3] - _v.x, sv.tp[i * 3 + 1] - _v.y, sv.tp[i * 3 + 2] - _v.z);
        const f = (1 - i / TRAIL_N) ** 1.6 * (boost ? 1.3 : 0.9) * near * (rd.me ? 0.7 : 1);
        col.setXYZ(i * 2, sv.gcol.r * f, sv.gcol.g * f, sv.gcol.b * f); col.setXYZ(i * 2 + 1, sv.gcol.r * f, sv.gcol.g * f, sv.gcol.b * f);
      }
      pos.needsUpdate = true; col.needsUpdate = true;
      sv.tGeo.setDrawRange(0, Math.max(0, (sv.tn - 1) * 6));
    }
    void dt;
  }

  private updateBoss(race: Race) {
    const bo = race.boss, B = this.boss;
    if (!B || !bo) return;
    const T = this.T, t = this.time;
    B.g.visible = bo.phase !== "away" && bo.dead < 3;
    if (!B.g.visible) return;
    // the head looks back at you; the body snakes on up the track ahead of it
    const hs = bo.s;
    pointAt(T, hs, bo.u, bo.h + 3, _p, _F);
    B.head.position.set(_p.x, _p.y, _p.z);
    _X.set(-_F.rx, -_F.ry, -_F.rz); _Y.set(_F.ux, _F.uy, _F.uz); _Z.set(_F.tx, _F.ty, _F.tz);
    _m.makeBasis(_X, _Y, _Z); B.head.quaternion.setFromRotationMatrix(_m);
    _e.set(Math.sin(t * 1.3) * 0.08, 0, Math.sin(t * 0.9) * 0.1); _q.setFromEuler(_e); B.head.quaternion.multiply(_q);
    const W = widthAt(T, hs);
    B.segs.forEach((sg, i) => {
      const s = hs + 7 + i * 6.5;
      const u = clamp(bo.u + Math.sin(t * 2.2 - i * 0.6) * (2 + i * 0.35), -W - 4, W + 4);
      const h = bo.h + 4 + Math.sin(t * 1.7 - i * 0.5) * 1.5 + i * 0.5;
      pointAt(T, s, u, h, _p, _F);
      sg.position.set(_p.x, _p.y, _p.z);
      _X.set(_F.rx, _F.ry, _F.rz); _Y.set(_F.ux, _F.uy, _F.uz); _Z.set(-_F.tx, -_F.ty, -_F.tz);
      _m.makeBasis(_X, _Y, _Z); sg.quaternion.setFromRotationMatrix(_m);
    });
    const vuln = bo.phase === "vuln";
    B.coreMat.color.set(vuln ? (Math.sin(t * 14) > 0 ? "#ffffff" : "#ffe14a") : bo.flash > 0 ? "#ffffff" : DANGER);
    B.glow.material.color.set(vuln ? "#ffe14a" : DANGER);
    B.glow.scale.setScalar(vuln ? 20 + Math.sin(t * 10) * 3 : 12);
    B.lineMat.color.set(bo.flash > 0 ? "#ffffff" : this.W.accent);
    if (bo.phase === "down") { B.g.position.y = 0; B.head.rotation.z += 0.02; }
  }
  private updateWave(race: Race) {
    const g = this.wave;
    if (!g) return;
    const T = this.T, s = race.wave;
    if (s < race.me.s - 400) { g.visible = false; return; }
    g.visible = true;
    const W = widthAt(T, s) + 6;
    this.place(s, 0, 0, 1, 1, 1); g.matrixAutoUpdate = false; g.matrix.copy(_m);
    const wall = g.children[0] as THREE.Mesh, base = g.children[1] as THREE.Mesh;
    wall.scale.set(W * 2, 22 + Math.sin(this.time * 6) * 2, 1); wall.position.y = 11;
    base.scale.set(W * 2.6, 1, 60); base.position.z = 25;
  }
  private updateParts(dt: number) {
    let n = 0;
    const ic = this.partMesh.instanceColor!;
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = Math.max(0, p.life / p.max);
      _v.set(p.x, p.y, p.z); _e.set(p.spin * p.life, p.spin * 0.7 * p.life, 0); _q.setFromEuler(_e); _s.setScalar(p.s * (0.4 + 0.6 * k));
      _m.compose(_v, _q, _s); this.partMesh.setMatrixAt(n, _m);
      ic.setXYZ(n, p.col.r * (0.4 + k), p.col.g * (0.4 + k), p.col.b * (0.4 + k));
      n++;
    }
    this.partMesh.count = n; this.partMesh.instanceMatrix.needsUpdate = true; ic.needsUpdate = true;
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const o = this.smokes[i]; o.t += dt;
      o.sp.position.x += o.vx * dt; o.sp.position.y += o.vy * dt; o.sp.position.z += o.vz * dt;
      const k = o.t / o.max; o.sp.material.opacity = 0.7 * (1 - k); o.sp.scale.setScalar(4 + k * 10);
      if (o.t > o.max) { this.scene.remove(o.sp); o.sp.material.dispose(); this.smokes.splice(i, 1); }
    }
  }
  private updateTexts(dt: number) {
    const wide = this.aspect > 1;
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt;
      if (t.follow) {
        // above your ship (in the track's up), a little ahead on wide screens
        const ah = wide ? 5 : 1.5, up = (wide ? 2.1 : 2.8) + t.slot * (wide ? 1.15 : 1.25) + t.t * (wide ? 0.6 : 0.8);
        t.sp.position.copy(this.shipPos).addScaledVector(this.shipT, ah).addScaledVector(this.shipN, up);
      } else t.sp.position.set(t.x, t.y + t.t * 2, t.z);
      const life = t.big ? 1.5 : 1.1;
      t.sp.material.opacity = t.t < life - 0.3 ? 1 : Math.max(0, (life - t.t) / 0.3);
      const pop = t.t < 0.12 ? 0.6 + (t.t / 0.12) * 0.5 : 1.1 - Math.min(0.1, t.t - 0.12);
      const hh = Math.min(t.big ? 1.1 : 0.85, (wide ? 9 : 6.5) / t.ar);
      t.sp.scale.set(hh * t.ar * pop, hh * pop, 1);
      if (t.t > life) { this.scene.remove(t.sp); t.sp.material.map?.dispose(); t.sp.material.dispose(); this.texts.splice(i, 1); }
    }
  }
  private updateStreaks(race: Race, dt: number) {
    const me = race.me, T = this.T;
    const k = clamp((me.v - me.top * 1.02) / (me.top * 0.3), 0, 1) * 0.6 + (me.burst > 0 ? 0.6 : 0) + (me.arch > 0 ? 0.4 : 0);
    let n = 0;
    for (const p of this.streakP) {
      if (p.len <= 0 || p.s < me.s - 6) {
        if (Math.random() > k * 0.5) { p.len = 0; continue; }
        const W = widthAt(T, me.s);
        p.s = me.s + 20 + Math.random() * 60; p.u = (Math.random() * 2 - 1) * (W + 3); p.h = 0.3 + Math.random() * 5; p.len = 4 + Math.random() * 8;
      }
      this.place(p.s, p.u, p.h, 1, 1, p.len);
      this.streaks.setMatrixAt(n++, _m);
    }
    this.streaks.count = n; this.streaks.instanceMatrix.needsUpdate = true;
    (this.streaks.material as THREE.MeshBasicMaterial).opacity = 0.2 + k * 0.4;
    void dt;
  }

  dispose() {
    this.gov.dispose();
    for (const s of this.ships) this.dropShip(s);
    this.land?.dispose(); this.tmesh?.dispose(); this.weather?.dispose();
    if (this.sky) { this.sky.mesh.geometry.dispose(); this.sky.mat.dispose(); }
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose(); });
    this.composer?.dispose();
    disposeArt();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

function mergeAll(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0; for (const g of gs) n += g.getAttribute("position").count;
  const p = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { const a = g.getAttribute("position").array as Float32Array; p.set(a, o); o += a.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.BufferAttribute(p, 3)); out.computeVertexNormals();
  return out;
}
