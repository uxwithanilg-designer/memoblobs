// Rustbowl Derby — the 3D renderer. The arena and the world round it come from scenery.ts, built once per stage; this
// draws everything that moves: the derby cars (painted shells that crumple where they're hit, wheels that turn and
// steer, head and tail lights, light bars, smoke and then fire as they fall apart, nitro flames, blob shadows, rival
// name tags with health bars), the Juggernauts, the obstacles (tyre stacks, blocks, explosive barrels, wrecks, bales,
// containers, rocks), the hazards (oil slicks, mud, fire vents, crushers, spike strips, conveyors, wrecking balls,
// falling rocks with their warning shadows, the closing ring of fire), the pickups, the crown zone and the hot bomb.
// Crashes throw sparks, glass, chunks of bodywork and dust; tyres leave skid marks; explosions flash and smoke.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { conveyorTex, disposeArt, drawTag, flameTex, glassTex, glowTex, liveryTex, mudTex, oilTex, ringTex, roofTex, shadowTex, smokeTex, spikeTex, stripeTex, tagCanvas, textCanvas, tyreTex } from "./art";
import type { Aim, RbCam } from "./camera";
import { BOSS_BODIES, type Body, type BossBody } from "./cars";
import { clamp, hash, mix, shade } from "./core";
import type { Car, Match } from "./derby";
import { bossGeo, carGeo, crumple, debrisGeo, wheelGeo, type BossGeo, type CarGeo } from "./models";
import { buildArenaScene, buildSky, buildWeather, type ArenaScene, type WeatherFx } from "./scenery";
import { GRIP, WORLDS, type World } from "./worlds";

const DANGER = "#ff2e4a";
const PICK_COL = { repair: "#3aff7a", nitro: "#3ab8ff", armor: "#ffd23a", power: "#ff4a2a" } as const;
const PICK_ICON = { repair: "🔧", nitro: "⚡", armor: "🛡", power: "💥" } as const;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

interface CarView {
  car: Car; root: THREE.Group; tilt: THREE.Group;
  shell: THREE.Mesh | null; geo: CarGeo | null; bg: BossGeo | null; mats: THREE.Material[];
  paint: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; glassOk: THREE.Material; glassBroken: THREE.Material;
  wheels: THREE.Group[]; wr: number; head: THREE.Mesh | null; headMat: THREE.MeshBasicMaterial; tailMat: THREE.MeshBasicMaterial;
  beacon: THREE.Mesh | null; beaconMat: THREE.MeshBasicMaterial | null; drum: THREE.Mesh | null;
  shadow: THREE.Mesh; flames: THREE.Mesh[]; flameMat: THREE.MeshBasicMaterial; fire: THREE.Sprite; fireMat: THREE.SpriteMaterial;
  tag: THREE.Sprite | null; tagC: HTMLCanvasElement | null; tagTex: THREE.CanvasTexture | null; tagKey: string;
  dentKey: number; spin: number; pitch: number; roll: number; smokeT: number; dustT: number; skidT: number; splashed: boolean; hl: number; hw: number; top: number; base: THREE.Color;
}
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; g: number; spin: number }
interface Smoke { sp: THREE.Sprite; t: number; max: number; vx: number; vy: number; vz: number; s0: number; s1: number; op: number }
interface Debris { mesh: THREE.Mesh; vx: number; vy: number; vz: number; wx: number; wz: number; t: number; rest: boolean }
interface Txt { sp: THREE.Sprite; t: number; follow: boolean; big: boolean; x: number; y: number; z: number; ar: number; slot: number; key?: string }
interface HazView { k: string; g: THREE.Group; a?: THREE.Object3D; b?: THREE.Object3D; c?: THREE.Object3D; d?: THREE.Object3D; mat?: THREE.MeshBasicMaterial; tex?: THREE.Texture; prev: number; occ?: THREE.Material; occObjs?: THREE.Object3D[]; occR?: number }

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
const M = (x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => { _e.set(rx, ry, rz); _q.setFromEuler(_e); return _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)); };

export class RB3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.3, 4000);
  readonly q: Quality;
  private gov: FrameGovernor; private basePr = 1;
  private composer: EffectComposer | null = null;
  private w = 1; private h = 1;
  private W!: World; private P!: World;
  private m!: Match;
  private time = 0;
  private sky: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; sunDir: THREE.Vector3 } | null = null;
  private arena: ArenaScene | null = null; private weather: WeatherFx | null = null;
  private skyKey = "";
  private hemi = new THREE.HemisphereLight("#ffffff", "#000000", 1.0);
  private sun = new THREE.DirectionalLight("#ffffff", 1.6);
  private trim: THREE.Material; private chrome: THREE.Material; private glass: THREE.Material; private broken: THREE.Material; private tyre: THREE.Material; private rim: THREE.Material;
  private cars: CarView[] = [];
  private obsPools = new Map<string, Pool>();
  private obsKey = "";
  private haz: HazView[] = [];
  private hazGroup = new THREE.Group();
  private pickups: Pool; private pickGlow: THREE.Points; private pickPos: Float32Array; private pickCol: Float32Array; private pickIcons: THREE.Sprite[] = [];
  private rockMesh: Pool; private rockShadow: Pool; private rockWarn: Pool;
  private ringFire: Pool; private ringGlow: THREE.Mesh;
  private crown: THREE.Group; private crownRing: THREE.Mesh; private crownBeam: THREE.Mesh; private crownIcon: THREE.Sprite;
  private bomb: THREE.Group; private bombLight: THREE.MeshBasicMaterial; private bombGlow: THREE.Sprite;
  private chevrons: THREE.Mesh[] = [];
  private meRing: THREE.Mesh;
  private skids: Pool; private skidI = 0; private skidM: THREE.Matrix4[] = [];
  /** name tags over the rivals (off for key art) */
  tags = true;
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private smokes: Smoke[] = [];
  private debris: Debris[] = [];
  private texts: Txt[] = [];
  private flashSp: THREE.Sprite; private flashT = 0;
  private shock: THREE.Mesh; private shockT = 9;
  private lightning = 0;
  cheer = 0;
  /** the car the camera follows (null = you) */
  focus: Car | null = null;
  readonly carPos = new THREE.Vector3();
  readonly carT = new THREE.Vector3(0, 0, 1);
  private camUp = new THREE.Vector3(0, 1, 0);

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
    this.scene.add(this.hemi, this.sun, this.sun.target, this.hazGroup);
    const low = quality === "low";
    if (!low) { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    const std = (o: THREE.MeshStandardMaterialParameters) => (low ? new THREE.MeshLambertMaterial({ color: o.color, map: o.map ?? null }) : new THREE.MeshStandardMaterial(o));
    this.trim = std({ color: "#17171b", metalness: 0.45, roughness: 0.55 });
    this.chrome = std({ color: "#c8ccd4", metalness: 0.95, roughness: 0.22 });
    this.glass = std({ map: glassTex(), color: "#ffffff", metalness: 0.7, roughness: 0.12, envMapIntensity: 1.4 });
    this.broken = std({ color: "#0c0c0e", metalness: 0.2, roughness: 0.9 });
    const tt = tyreTex().clone(); tt.needsUpdate = true; tt.repeat.set(3, 1);
    this.tyre = std({ map: tt, color: "#ffffff", roughness: 0.95, metalness: 0 });
    this.rim = std({ color: "#a0a4ac", metalness: 0.8, roughness: 0.3 });
    const additive = (map: THREE.Texture | null, c = "#ffffff", op = 1) => new THREE.MeshBasicMaterial({ map, color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    // pickups: a spinning crate, a glow and an icon
    this.pickups = new Pool(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 16, true);
    this.pickPos = new Float32Array(16 * 3); this.pickCol = new Float32Array(16 * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(this.pickPos, 3)); pg.setAttribute("color", new THREE.BufferAttribute(this.pickCol, 3));
    this.pickGlow = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowTex(), size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.pickGlow.frustumCulled = false;
    for (let i = 0; i < 16; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sp.visible = false; sp.scale.set(1.3, 1.3, 1); this.pickIcons.push(sp); this.scene.add(sp); }
    // falling rocks
    this.rockMesh = new Pool(new THREE.DodecahedronGeometry(1.4, 0), low ? new THREE.MeshLambertMaterial({ color: "#6a5a4a" }) : new THREE.MeshStandardMaterial({ color: "#6a5a4a", roughness: 0.95 }), 24);
    this.rockShadow = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false }), 24);
    this.rockWarn = new Pool(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), additive(ringTex(), DANGER), 24, true);
    // the ring of fire: flame cards round the closing circle
    const card = new THREE.PlaneGeometry(2.8, 4.2).translate(0, 2.1, 0);
    this.ringFire = new Pool(card, additive(flameTex(), "#ffffff", 0.95), 260, true);
    this.ringGlow = new THREE.Mesh(new THREE.RingGeometry(0.97, 1.05, 96).rotateX(-Math.PI / 2), additive(glowTex(), "#ff6a1a", 0.8)); this.ringGlow.visible = false; this.ringGlow.position.y = 0.05;
    // the crown zone
    this.crown = new THREE.Group(); this.crown.visible = false;
    this.crownRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), additive(null, "#ffd23a", 0.9)); this.crownRing.position.y = 0.06;
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48).rotateX(-Math.PI / 2), additive(glowTex(), "#ffd23a", 0.22)); fill.position.y = 0.05;
    const beamG = new THREE.CylinderGeometry(1, 1, 16, 32, 1, true).translate(0, 8, 0);
    const bt = document.createElement("canvas"); bt.width = 4; bt.height = 64; const bg = bt.getContext("2d")!; const gr = bg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(255,255,255,0.6)"); bg.fillStyle = gr; bg.fillRect(0, 0, 4, 64);
    const btex = new THREE.CanvasTexture(bt);
    this.crownBeam = new THREE.Mesh(beamG, additive(btex, "#ffd23a", 0.5));
    this.crown.add(this.crownRing, fill, this.crownBeam);
    this.crownIcon = this.iconSprite("👑", 2.2); this.crownIcon.visible = false;
    // the hot bomb (rides above whoever has it)
    this.bomb = new THREE.Group(); this.bomb.visible = false;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshStandardMaterial({ color: "#141418", metalness: 0.6, roughness: 0.3 }));
    this.bombLight = new THREE.MeshBasicMaterial({ color: DANGER });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), this.bombLight); lamp.position.y = 0.58;
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6), new THREE.MeshBasicMaterial({ color: "#c8a060" })); fuse.position.set(0.25, 0.65, 0); fuse.rotation.z = -0.6;
    this.bombGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.bombGlow.scale.setScalar(3);
    this.bomb.add(ball, lamp, fuse, this.bombGlow);
    // warning chevrons round your car (pointing at a rival lining you up) and your marker ring
    const chev = new THREE.Shape([new THREE.Vector2(0, 0.9), new THREE.Vector2(0.7, -0.3), new THREE.Vector2(0, 0.1), new THREE.Vector2(-0.7, -0.3)]);
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ShapeGeometry(chev).rotateX(-Math.PI / 2), additive(null, DANGER, 0.9)); c.visible = false; this.chevrons.push(c); this.scene.add(c); }
    this.meRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), additive(null, "#3ad8ff", 0.5)); this.meRing.position.y = 0.04;
    // skid marks
    this.skids = new Pool(new THREE.PlaneGeometry(0.28, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 700);
    for (let i = 0; i < 700; i++) this.skidM.push(new THREE.Matrix4().makeScale(0, 0, 0));
    const maxP = low ? 300 : 700;
    this.partMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), maxP); this.partMesh.count = 0; this.partMesh.frustumCulled = false;
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxP * 3), 3);
    this.flashSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffb04a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); this.flashSp.visible = false;
    this.shock = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), additive(null, "#ffe0a0", 0.8)); this.shock.visible = false;
    for (const p of [this.pickups, this.rockMesh, this.rockShadow, this.rockWarn, this.ringFire, this.skids]) this.scene.add(p.mesh);
    this.scene.add(this.pickGlow, this.ringGlow, this.crown, this.crownIcon, this.bomb, this.meRing, this.partMesh, this.flashSp, this.shock);
    if (quality === "high" && !isPhone()) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.4, 0.86));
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
  private iconSprite(icon: string, size: number) {
    const C = document.createElement("canvas"); C.width = 128; C.height = 128; const g = C.getContext("2d")!;
    g.font = "96px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(icon, 64, 70);
    const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.scale.set(size, size, 1);
    return sp;
  }

  // ---------------------------------------------------------------- a new match
  setMatch(m: Match, paint: [string, string] | null) {
    const d = m.def;
    this.m = m;
    this.W = WORLDS[d.w]; this.P = WORLDS[d.w2];
    this.focus = null;
    for (const p of this.parts) p.life = 0;
    for (const t of this.texts) this.dropText(t);
    this.texts = [];
    for (const s of this.smokes) { this.scene.remove(s.sp); s.sp.material.dispose(); }
    this.smokes = [];
    for (const b of this.debris) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); (b.mesh.material as THREE.Material).dispose(); }
    this.debris = [];
    for (const k of this.skidM) k.makeScale(0, 0, 0);
    this.skidI = 0;
    // sky, light and fog follow the look world
    const W = this.W;
    if (W.name !== this.skyKey) {
      this.skyKey = W.name;
      if (this.sky) { this.scene.remove(this.sky.mesh); this.sky.mesh.geometry.dispose(); this.sky.mat.dispose(); }
      this.sky = buildSky(W); this.scene.add(this.sky.mesh);
      if (this.weather) { this.scene.remove(this.weather.points); this.weather.dispose(); }
      this.weather = buildWeather(W, this.q); if (this.weather) this.scene.add(this.weather.points);
    }
    const night = W.light === "night" || W.light === "indoor";
    this.scene.background = new THREE.Color(W.sky[1]);
    this.scene.fog = new THREE.Fog(new THREE.Color(W.fog), m.A.ext * 1.6, m.A.ext * 7.5);
    this.hemi.color.set(mix(W.sky[1], "#ffffff", night ? 0.35 : 0.55)); this.hemi.groundColor.set(shade(W.floor[0], -0.35));
    this.hemi.intensity = night ? 0.95 : W.light === "storm" ? 1.0 : 1.15;
    this.sun.color.set(night ? mix(W.sun, "#ffffff", 0.4) : W.sun); this.sun.intensity = (night ? 1.25 : 1.6) * W.sunK;
    (this.skids.mesh.material as THREE.MeshBasicMaterial).color.set(this.P.marks);
    (this.skids.mesh.material as THREE.MeshBasicMaterial).opacity = this.P.ground === "ice" || this.P.ground === "snow" ? 0.3 : 0.45;
    // the arena
    if (this.arena) { this.scene.remove(this.arena.group); this.arena.dispose(); }
    this.arena = buildArenaScene(d, m.A, W, this.P, this.q); this.scene.add(this.arena.group);
    this.buildObstacles(true);
    this.buildHazards();
    // cars
    for (const c of this.cars) this.dropCar(c);
    this.cars = m.cars.map((c) => this.makeCar(c, c.me ? paint : null));
    this.meRing.visible = true;
    this.crown.visible = d.type === "crown";
    this.ringGlow.visible = false;
  }
  /** a rival that drove in during the match */
  addCar(c: Car) { this.cars.push(this.makeCar(c, null)); }

  private makeCar(c: Car, paint: [string, string] | null): CarView {
    const root = new THREE.Group(), tilt = new THREE.Group();
    root.add(tilt);
    const low = this.q === "low";
    const mats: THREE.Material[] = [];
    const col = paint?.[0] ?? c.col, col2 = paint?.[1] ?? c.col2;
    const num = c.me ? 1 : 2 + (hash(c.i, c.name.length, 7) % 97);
    const liv = liveryTex(col, col2, num, c.me ? 0.3 : 0.6 + (c.i % 3) * 0.2);
    const paintMat = low ? new THREE.MeshLambertMaterial({ map: liv, color: "#ffffff" }) : new THREE.MeshStandardMaterial({ map: liv, color: "#ffffff", metalness: 0.06, roughness: 0.45, envMapIntensity: 0.55 });
    mats.push(paintMat);
    const headMat = new THREE.MeshBasicMaterial({ color: "#fff6d8" }), tailMat = new THREE.MeshBasicMaterial({ color: "#c81818" });
    mats.push(headMat, tailMat);
    let shell: THREE.Mesh | null = null, geo: CarGeo | null = null, bg: BossGeo | null = null, head: THREE.Mesh | null = null, beacon: THREE.Mesh | null = null, beaconMat: THREE.MeshBasicMaterial | null = null, drum: THREE.Mesh | null = null;
    const wheels: THREE.Group[] = [];
    let wr = 0.36, hl = c.hl, hw = c.hw, top = 1.5;
    if (!c.boss) {
      geo = carGeo(c.model.body as Body, c.model.len, c.model.wid);
      shell = new THREE.Mesh(geo.shell, [paintMat, this.glass, this.trim]);
      tilt.add(shell, new THREE.Mesh(geo.trim, this.trim));
      if (geo.chrome) tilt.add(new THREE.Mesh(geo.chrome, this.chrome));
      head = new THREE.Mesh(geo.head, headMat); tilt.add(head, new THREE.Mesh(geo.tail, tailMat));
      if (geo.roof) { const rm = new THREE.MeshBasicMaterial({ map: roofTex(num, col2), color: "#e8e8e8", polygonOffset: true, polygonOffsetFactor: -2 }); mats.push(rm); tilt.add(new THREE.Mesh(geo.roof, rm)); }
      if (geo.beacon) { beaconMat = new THREE.MeshBasicMaterial({ color: c.model.body === "taxi" ? "#ffd23a" : "#ff2a3a" }); mats.push(beaconMat); beacon = new THREE.Mesh(geo.beacon, beaconMat); tilt.add(beacon); }
      wr = geo.wr; hl = geo.hl; hw = geo.hw; top = geo.top;
      const wg = wheelGeo(geo.wr, geo.ww);
      for (const [x, y, z] of geo.wheels) { const w = new THREE.Group(); w.rotation.order = "YXZ"; w.position.set(x, y, z); w.add(new THREE.Mesh(wg.tyre, this.tyre), new THREE.Mesh(wg.rim, this.rim)); tilt.add(w); wheels.push(w); }
    } else {
      const B = BOSS_BODIES[c.model.body as BossBody];
      bg = bossGeo(c.model.body as BossBody, B.len, B.wid);
      const bodyMat = low ? new THREE.MeshLambertMaterial({ color: B.col }) : new THREE.MeshStandardMaterial({ color: B.col, metalness: 0.08, roughness: 0.5, envMapIntensity: 0.6 });
      const steel = low ? new THREE.MeshLambertMaterial({ color: "#8a8e96" }) : new THREE.MeshStandardMaterial({ color: "#8a8e96", metalness: 0.85, roughness: 0.35 });
      const dark = low ? new THREE.MeshLambertMaterial({ color: B.col2 }) : new THREE.MeshStandardMaterial({ color: B.col2, metalness: 0.4, roughness: 0.6 });
      mats.push(bodyMat, steel, dark);
      tilt.add(new THREE.Mesh(bg.body, bodyMat), new THREE.Mesh(bg.steel, steel), new THREE.Mesh(bg.dark, dark), new THREE.Mesh(bg.glass, this.glass));
      headMat.color.set(DANGER);
      head = new THREE.Mesh(bg.eyes, headMat); tilt.add(head);
      const eg = new THREE.SpriteMaterial({ map: glowTex(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); mats.push(eg);
      for (const sx of [-1, 1]) { const s = new THREE.Sprite(eg); s.scale.setScalar(2.2); const ep = bg.eyes.getAttribute("position") as THREE.BufferAttribute; s.position.set(sx * bg.hw * 0.62, ep.getY(0), bg.hl + 0.4); head.add(s); }
      if (bg.drum) { drum = new THREE.Mesh(bg.drum, steel); drum.position.copy(bg.drumAt); tilt.add(drum); }
      wr = bg.wr; hl = bg.hl; hw = bg.hw; top = bg.top;
      const wg = wheelGeo(bg.wr, bg.ww);
      for (const [x, y, z] of bg.wheels) { const w = new THREE.Group(); w.rotation.order = "YXZ"; w.position.set(x, y, z); w.add(new THREE.Mesh(wg.tyre, this.tyre), new THREE.Mesh(wg.rim, this.rim)); tilt.add(w); wheels.push(w); }
    }
    // nitro flames out the back
    const flameMat = new THREE.MeshBasicMaterial({ map: flameTex(), color: "#7ac8ff", transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    mats.push(flameMat);
    const fg = new THREE.PlaneGeometry(0.5, 1.6).rotateX(Math.PI / 2).translate(0, 0, -0.8);
    const flames: THREE.Mesh[] = [];
    for (const sx of c.boss ? [-0.5, 0.5] : [-0.3, 0.3]) for (const rot of [0, Math.PI / 2]) { const f = new THREE.Mesh(fg, flameMat); f.position.set(sx * hw, (c.boss ? 1.0 : 0.35), -hl - 0.1); f.rotation.z = rot; f.visible = false; tilt.add(f); flames.push(f); }
    // fire on a dying car
    const fireMat = new THREE.SpriteMaterial({ map: flameTex(), color: "#ffffff", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mats.push(fireMat);
    const fire = new THREE.Sprite(fireMat); fire.visible = false; fire.position.set(0, top * 0.75, hl * 0.55); fire.scale.set(1.6, 2.4, 1); tilt.add(fire);
    // a soft shadow
    const sm = new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.85 }); mats.push(sm);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 + 0.9, hl * 2 + 0.9).rotateX(-Math.PI / 2), sm);
    this.scene.add(root, shadow);
    let tag: THREE.Sprite | null = null, tagC: HTMLCanvasElement | null = null, tagTex: THREE.CanvasTexture | null = null;
    if (!c.me) { tagC = tagCanvas(); tagTex = new THREE.CanvasTexture(tagC); tagTex.colorSpace = THREE.SRGBColorSpace; const tm = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthWrite: false, depthTest: false }); mats.push(tm); tag = new THREE.Sprite(tm); tag.renderOrder = 15; tag.scale.set(c.boss ? 5 : 3.2, c.boss ? 1.25 : 0.8, 1); this.scene.add(tag); }
    const base = new THREE.Color("#ffffff");
    if (c.boss) base.set(BOSS_BODIES[c.model.body as BossBody].col);
    return {
      car: c, root, tilt, shell, geo, bg, mats, paint: (c.boss ? mats[3] : paintMat) as THREE.MeshStandardMaterial, glassOk: this.glass, glassBroken: this.broken,
      wheels, wr, head, headMat, tailMat, beacon, beaconMat, drum, shadow, flames, flameMat, fire, fireMat, tag, tagC, tagTex, tagKey: "",
      dentKey: 0, spin: 0, pitch: 0, roll: 0, smokeT: 0, dustT: 0, skidT: 0, splashed: false, hl, hw, top, base,
    };
  }
  private dropCar(v: CarView) {
    this.scene.remove(v.root, v.shadow); if (v.tag) this.scene.remove(v.tag);
    v.root.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh && me.geometry) me.geometry.dispose(); });
    v.shadow.geometry.dispose();
    for (const m of v.mats) m.dispose();
    v.tagTex?.dispose();
  }

  private buildObstacles(force: boolean) {
    const A = this.m.A;
    const key = A.obs.map((o) => (o.alive ? 1 : 0)).join("");
    if (!force && key === this.obsKey) return;
    this.obsKey = key;
    for (const p of this.obsPools.values()) { this.scene.remove(p.mesh); p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
    this.obsPools.clear();
    const low = this.q === "low";
    const mat = (o: THREE.MeshStandardMaterialParameters) => (low ? new THREE.MeshLambertMaterial({ color: o.color, map: o.map ?? null, emissive: o.emissive ?? "#000000" }) : new THREE.MeshStandardMaterial({ roughness: 0.8, ...o }));
    const P = this.P;
    const pool = (k: string, make: () => [THREE.BufferGeometry, THREE.Material]) => { let p = this.obsPools.get(k); if (!p) { const [g, m] = make(); p = new Pool(g, m, 64, true); this.obsPools.set(k, p); this.scene.add(p.mesh); p.begin(); } return p; };
    for (const o of A.obs) {
      if (!o.alive) continue;
      switch (o.k) {
        case "tyres": { const p = pool("tyres", () => [new THREE.TorusGeometry(0.42, 0.2, 6, 12).rotateX(Math.PI / 2), mat({ color: "#ffffff", roughness: 0.95 })]); const n = Math.max(1, Math.round(o.r / 0.55)); for (let a = 0; a < n * 2; a++) for (let j = 0; j < 3; j++) { const t = (a / (n * 2)) * 6.28; p.add(M(o.x + Math.cos(t) * (o.r - 0.45), 0.2 + j * 0.38, o.z + Math.sin(t) * (o.r - 0.45), 0, 1, 1, 1), _c.set((a + j) % 2 ? P.wallCol[1] : "#1a1a1c")); } break; }
        case "block": { const p = pool("block", () => [new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat({ map: stripeTex("#e8e8e8", "#c81e2e"), color: "#ffffff" })]); p.add(M(o.x, 0, o.z, o.rot, o.hw * 2, o.h, o.hd * 2)); break; }
        case "container": { const p = pool("container", () => [new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat({ color: "#ffffff", metalness: 0.3, roughness: 0.6 })]); p.add(M(o.x, 0, o.z, o.rot, o.hw * 2, o.h, o.hd * 2), _c.set(P.wallCol[o.id % 2])); break; }
        case "barrel": { const p = pool("barrel", () => [new THREE.CylinderGeometry(0.5, 0.5, 1.2, 12).translate(0, 0.6, 0), mat({ map: stripeTex("#d81e1e", "#ffd23a"), color: "#ffffff", emissive: "#3a0000" })]); p.add(M(o.x, 0, o.z, o.id, 1, 1, 1)); break; }
        case "pillar": case "post": { const p = pool("pillar", () => [new THREE.CylinderGeometry(1, 1, 1, 10).translate(0, 0.5, 0), mat({ map: stripeTex(), color: "#ffffff" })]); p.add(M(o.x, 0, o.z, 0, o.r, o.h, o.r)); break; }
        case "wreck": { const p = pool("wreck", () => [mergeCarHulk(), mat({ color: "#ffffff", roughness: 0.9, metalness: 0.2 })]); p.add(M(o.x, 0, o.z, o.rot, o.r / 2, o.r / 2, o.r / 2, 0, (o.id % 3) * 0.08), _c.set(["#6a4a3a", "#4a4a52", "#7a5a2a"][o.id % 3])); break; }
        case "bale": { const p = pool("bale", () => [new THREE.CylinderGeometry(1, 1, 1.4, 14).rotateZ(Math.PI / 2).translate(0, 1, 0), mat({ color: "#e0c060", roughness: 1 })]); p.add(M(o.x, 0, o.z, o.rot, o.r, o.r, o.r)); break; }
        case "rock": { const p = pool("rock", () => [new THREE.DodecahedronGeometry(1, 0), mat({ color: shade(P.floor[0], -0.2), roughness: 1 })]); p.add(M(o.x, o.r * 0.4, o.z, o.rot, o.r * 1.1, o.r * 0.85, o.r * 1.1)); break; }
        case "bank": { const p = pool("bank", () => [new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat({ color: P.ground === "snow" || P.ground === "ice" ? "#f4f8fc" : P.floor[1], roughness: 1 })]); p.add(M(o.x, 0, o.z, o.rot, o.r, 1.3, o.r)); break; }
        case "island": { const p = pool("island", () => [new THREE.CylinderGeometry(1, 1.06, 1, 40).translate(0, 0.5, 0), mat({ map: stripeTex(P.wallCol[0], P.wallCol[1]), color: "#ffffff" })]); p.add(M(o.x, 0, o.z, 0, o.r, o.h, o.r)); const q = pool("islandTop", () => [new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), mat({ color: shade(P.floor[0], -0.1) })]); q.add(M(o.x, o.h + 0.01, o.z, 0, o.r, 1, o.r)); break; }
      }
    }
    for (const p of this.obsPools.values()) p.end();
  }

  private buildHazards() {
    for (const h of this.haz) { this.hazGroup.remove(h.g); h.g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh || (o as THREE.Sprite).isSprite) { me.geometry?.dispose(); const mt = me.material as THREE.Material | THREE.Material[]; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose(); } }); h.tex?.dispose(); }
    this.haz = [];
    const low = this.q === "low";
    const decal = (tex: THREE.Texture, w: number, l: number, op = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.y = 0.03; return m; };
    const add = (g: THREE.Group) => { this.hazGroup.add(g); return g; };
    for (const h of this.m.A.haz) {
      const g = add(new THREE.Group()); g.position.set(h.x, 0, h.z);
      switch (h.k) {
        case "oil": g.add(decal(oilTex(), h.r * 2.2, h.r * 2.2)); this.haz.push({ k: "oil", g, prev: 0 }); break;
        case "mud": g.add(decal(mudTex(), h.r * 2.2, h.r * 2.2)); this.haz.push({ k: "mud", g, prev: 0 }); break;
        case "fire": {
          const grate = new THREE.Mesh(new THREE.CylinderGeometry(h.r, h.r, 0.12, 20), low ? new THREE.MeshLambertMaterial({ color: "#1a1a1c" }) : new THREE.MeshStandardMaterial({ color: "#1a1a1c", metalness: 0.7, roughness: 0.4 })); grate.position.y = 0.06; g.add(grate);
          const ringM = new THREE.MeshBasicMaterial({ map: ringTex(), color: "#ff6a1a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
          const ring = new THREE.Mesh(new THREE.PlaneGeometry(h.r * 2.8, h.r * 2.8).rotateX(-Math.PI / 2), ringM); ring.position.y = 0.14; g.add(ring);
          const col = new THREE.Group(); g.add(col);
          for (let k = 0; k < 4; k++) { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: "#ffffff", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); f.position.set(Math.cos(k * 1.6) * 0.6, 1.5 + k * 0.9, Math.sin(k * 1.6) * 0.6); f.scale.set(2.4, 3.6, 1); col.add(f); }
          this.haz.push({ k: "fire", g, a: ring, b: col, mat: ringM, prev: 0 });
          break;
        }
        case "crusher": {
          g.rotation.y = h.rot;
          const st = stripeTex().clone(); st.needsUpdate = true; st.repeat.set(2, 1);
          const block = new THREE.Mesh(new THREE.BoxGeometry(h.hw * 2, 1.6, h.hd * 2), low ? new THREE.MeshLambertMaterial({ map: st }) : new THREE.MeshStandardMaterial({ map: st, metalness: 0.5, roughness: 0.45 }));
          g.add(block);
          const pm = low ? new THREE.MeshLambertMaterial({ color: "#2a2a30", transparent: true }) : new THREE.MeshStandardMaterial({ color: "#2a2a30", metalness: 0.6, roughness: 0.4, transparent: true });
          const posts: THREE.Object3D[] = [];
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 10, 0.5), pm); p.position.set(sx * (h.hw + 0.4), 5, sz * (h.hd + 0.4)); g.add(p); posts.push(p); }
          const top = new THREE.Mesh(new THREE.BoxGeometry(h.hw * 2 + 1.4, 0.8, h.hd * 2 + 1.4), pm); top.position.y = 10.2; g.add(top);
          const wm = new THREE.MeshBasicMaterial({ color: DANGER, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 });
          const warn = new THREE.Mesh(new THREE.PlaneGeometry(h.hw * 2, h.hd * 2).rotateX(-Math.PI / 2), wm); warn.position.y = 0.04; g.add(warn);
          this.haz.push({ k: "crusher", g, a: block, b: warn, mat: wm, tex: st, prev: 0, occ: pm, occObjs: [...posts, top], occR: 1.3 });
          break;
        }
        case "spikes": {
          g.rotation.y = h.rot;
          const t = spikeTex().clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(h.hw / 1.5)), 1);
          const m = new THREE.Mesh(new THREE.BoxGeometry(h.hw * 2, 0.12, h.hd * 2), new THREE.MeshBasicMaterial({ map: t })); m.position.y = 0.06; g.add(m);
          this.haz.push({ k: "spikes", g, tex: t, prev: 0 });
          break;
        }
        case "conveyor": {
          g.rotation.y = h.rot;
          const t = conveyorTex().clone(); t.needsUpdate = true; t.repeat.set(1, (h.hd * 2) / 4);
          const belt = new THREE.Mesh(new THREE.PlaneGeometry(h.hw * 2, h.hd * 2).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -3 })); belt.position.y = 0.035; g.add(belt);
          const rail = low ? new THREE.MeshLambertMaterial({ color: "#ffc21a" }) : new THREE.MeshStandardMaterial({ color: "#ffc21a", metalness: 0.4 });
          for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, h.hd * 2), rail); r.position.set(sx * (h.hw + 0.1), 0.06, 0); g.add(r); }
          this.haz.push({ k: "conveyor", g, tex: t, prev: 0 });
          break;
        }
        case "ball": {
          const py = h.len + h.r + 0.4;
          const pm = low ? new THREE.MeshLambertMaterial({ color: "#e8b020", transparent: true }) : new THREE.MeshStandardMaterial({ color: "#e8b020", metalness: 0.5, roughness: 0.5, transparent: true });
          const dx = Math.cos(h.rot), dz = Math.sin(h.rot), px = -dz, pz = dx;
          const posts: THREE.Object3D[] = [];
          for (const sd of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, py + 0.6, 0.6), pm); post.position.set(px * sd * 6.5, (py + 0.6) / 2, pz * sd * 6.5); g.add(post); posts.push(post);
          }
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 13.6), pm); beam.position.set(0, py + 0.3, 0); beam.rotation.y = Math.atan2(px, pz); g.add(beam);
          const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1, 6).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: "#3a3a40" })); chain.position.y = py; g.add(chain);
          const ball = new THREE.Mesh(new THREE.SphereGeometry(h.r, 18, 14), low ? new THREE.MeshLambertMaterial({ color: "#2a2a2e" }) : new THREE.MeshStandardMaterial({ color: "#2a2a2e", metalness: 0.8, roughness: 0.35 }));
          g.add(ball);
          const sh = decal(shadowTex(), h.r * 2.6, h.r * 2.6, 0.8); g.add(sh);
          this.haz.push({ k: "ball", g, a: ball, b: chain, c: sh, prev: 0, occ: pm, occObjs: posts, occR: 1.4 });
          break;
        }
      }
    }
  }

  // ---------------------------------------------------------------- effects
  burst(p: THREE.Vector3, color: string, n: number, speed: number, size: number, up = 3, g = 14) {
    const max = this.partMesh.instanceMatrix.count;
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      let slot = this.parts.find((q) => q.life <= 0);
      if (!slot) { if (this.parts.length >= max) break; slot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, g, spin: 0 }; this.parts.push(slot); }
      const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1;
      slot.x = p.x; slot.y = p.y; slot.z = p.z;
      slot.vx = Math.cos(a) * speed * e; slot.vz = Math.sin(a) * speed * e; slot.vy = up * (0.4 + Math.random());
      slot.life = slot.max = 0.45 + Math.random() * 0.6; slot.col.copy(c); slot.s = size * (0.6 + Math.random() * 0.8); slot.g = g; slot.spin = Math.random() * 6;
    }
  }
  smoke(p: THREE.Vector3, color: string, n: number, size: number, op = 0.65, rise = 3) {
    for (let i = 0; i < n; i++) {
      if (this.smokes.length > (this.q === "low" ? 40 : 80)) { const o = this.smokes.shift()!; this.scene.remove(o.sp); o.sp.material.dispose(); }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color, transparent: true, opacity: op, depthWrite: false }));
      sp.position.copy(p); sp.scale.setScalar(size);
      this.scene.add(sp);
      this.smokes.push({ sp, t: 0, max: 1 + Math.random() * 0.8, vx: (Math.random() - 0.5) * 3, vy: rise * (0.6 + Math.random() * 0.6), vz: (Math.random() - 0.5) * 3, s0: size, s1: size * 3, op });
    }
  }
  /** sparks, glass and a puff where two cars meet */
  crash(x: number, z: number, v: number, a?: Car, b?: Car) {
    const p = _v2.set(x, 0.8, z);
    const n = Math.round(clamp(v, 4, 30));
    this.burst(p, "#ffd27a", n, 6 + v * 0.3, 0.09, 4, 18);
    if (v > 10) this.burst(p, "#bfe8ff", Math.round(n * 0.5), 5, 0.12, 4, 16);
    if (v > 7) this.smoke(p, GRIP[this.P.ground].dust, 1, 2.2, 0.45, 1.5);
    if (v > 14 && (a || b)) { const c = a && !a.me ? a : b; if (c) this.addDebris(c, x, z, v); }
  }
  addDebris(c: Car, x: number, z: number, v: number) {
    if (this.debris.length > 22) { const o = this.debris.shift()!; this.scene.remove(o.mesh); o.mesh.geometry.dispose(); (o.mesh.material as THREE.Material).dispose(); }
    const k = Math.floor(Math.random() * 9);
    const mat = this.q === "low" ? new THREE.MeshLambertMaterial({ color: k % 3 === 2 ? "#202024" : c.col }) : new THREE.MeshStandardMaterial({ color: k % 3 === 2 ? "#202024" : c.col, metalness: 0.4, roughness: 0.5 });
    const mesh = new THREE.Mesh(debrisGeo(k), mat);
    mesh.position.set(x, 0.9, z);
    this.scene.add(mesh);
    const a = Math.random() * 6.28;
    this.debris.push({ mesh, vx: Math.cos(a) * v * 0.3 + c.vx * 0.4, vy: 4 + v * 0.2, vz: Math.sin(a) * v * 0.3 + c.vz * 0.4, wx: (Math.random() - 0.5) * 14, wz: (Math.random() - 0.5) * 14, t: 0, rest: false });
  }
  /** an explosion: fireball, flash, a shock ring, smoke and flying bits */
  boom(x: number, z: number, big: boolean) {
    const p = _v2.set(x, 1, z);
    this.burst(p, "#ffb02e", big ? 40 : 22, big ? 14 : 9, 0.3, 7, 10);
    this.burst(p, "#ff4a1a", big ? 26 : 14, big ? 10 : 7, 0.25, 6, 9);
    this.burst(p, "#3a3436", 16, 8, 0.2, 5, 14);
    this.smoke(p, "#2a2426", big ? 6 : 3, big ? 5 : 3.4, 0.75, 4);
    this.flashSp.position.set(x, 2, z); this.flashSp.visible = true; this.flashT = 0; this.flashSp.scale.setScalar(big ? 22 : 13);
    this.shock.position.set(x, 0.15, z); this.shock.visible = true; this.shockT = 0;
    this.cheer = Math.min(1, this.cheer + 0.7);
  }
  splash(x: number, z: number, lava: boolean) {
    const p = _v2.set(x, -1.4, z);
    this.burst(p, lava ? "#ffb02e" : "#d8f4ff", 36, 7, 0.22, 10, 16);
    this.smoke(p, lava ? "#ff6a1a" : "#ffffff", 4, 3.5, 0.6, 3);
  }
  text(p: THREE.Vector3, s: string, color: string, big = false, follow = true, key?: string) {
    if (key) for (let i = this.texts.length - 1; i >= 0; i--) { const o = this.texts[i]; if (o.key !== key) continue; this.dropText(o); this.texts.splice(i, 1); }
    const cv = textCanvas(s, color, big), ar = cv.width / cv.height;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    sp.renderOrder = 20; sp.position.copy(p); this.scene.add(sp);
    if (follow) {
      const live = this.texts.filter((q) => q.follow);
      while (live.length >= 2) { const o = live.shift()!; const k = this.texts.indexOf(o); this.dropText(o); this.texts.splice(k, 1); }
    }
    const used = new Set(this.texts.filter((q) => q.follow).map((q) => q.slot));
    let slot = 0; while (used.has(slot) && slot < 2) slot++;
    this.texts.push({ sp, t: 0, follow, big, x: p.x, y: p.y, z: p.z, ar, slot, key });
    if (this.texts.length > 8) { const o = this.texts.shift()!; this.dropText(o); }
  }
  private dropText(o: Txt) { this.scene.remove(o.sp); o.sp.material.map?.dispose(); o.sp.material.dispose(); }
  flashSky() { this.lightning = 1; }
  posOf(c: Car, out = new THREE.Vector3()) { return out.set(c.x, Math.max(c.y, c.onRamp) + 1, c.z); }

  // ---------------------------------------------------------------- the frame
  render(m: Match, cam: RbCam, dt: number, want: Aim) {
    this.time += dt;
    const me = this.focus ?? m.me;
    this.carPos.set(me.x, Math.max(me.y, me.onRamp) + 0.9, me.z);
    if (me.falling) this.carPos.y = Math.max(-4, me.y + 0.9);
    this.carT.set(Math.sin(me.a), 0, Math.cos(me.a));
    cam.update(dt, this.carPos, this.carT, this.camUp, want);
    cam.apply(this.camera);
    if (this.sky) { this.sky.mesh.position.copy(this.camera.position); const u = this.sky.mat.uniforms; u.time.value = this.time; u.flash.value = this.lightning; }
    this.lightning = Math.max(0, this.lightning - dt * 3);
    if (this.W.light === "storm" && Math.random() < dt * 0.06) this.lightning = 1;
    this.sun.position.copy(this.carPos).addScaledVector(this.sky?.sunDir ?? _v.set(0, 1, 0), 200); this.sun.target.position.copy(this.carPos);
    this.cheer = Math.max(0, this.cheer - dt * 0.4);
    this.arena?.tick(this.time, this.cheer);
    if (this.weather) this.weather.tick(dt, this.camera.position);
    this.buildObstacles(false);
    this.updateHazards(m, dt);
    this.updatePickups(m);
    this.updateModes(m);
    this.updateCars(m, dt);
    this.cutaway(dt);
    this.updateParts(dt);
    this.updateTexts(dt);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  private updateHazards(m: Match, dt: number) {
    const t = m.time, time = this.time;
    const A = m.A;
    for (let i = 0; i < this.haz.length; i++) {
      const v = this.haz[i], h = A.haz[i];
      if (!h) continue;
      switch (v.k) {
        case "fire": {
          const st = m.hazState(h);
          v.mat!.color.set(st === 2 ? "#ffb02e" : st === 1 ? "#ff5a1a" : "#5a2a10");
          v.mat!.opacity = st === 1 ? 0.6 + Math.sin(time * 26) * 0.4 : st === 2 ? 1 : 0.5;
          const col = v.b as THREE.Group; col.visible = st === 2;
          if (st === 2) col.children.forEach((f, k) => { f.scale.set(2.2 + Math.sin(time * 18 + k) * 0.4, 3.4 + Math.sin(time * 13 + k * 2) * 0.8, 1); f.position.y = 1.4 + k * 0.95 + Math.sin(time * 9 + k) * 0.2; });
          if (st === 2 && v.prev !== 2) this.burst(_v2.set(h.x, 0.5, h.z), "#ff8a2a", 14, 4, 0.2, 9, 4);
          v.prev = st;
          break;
        }
        case "crusher": {
          const hh = m.crusherH(h), st = m.hazState(h);
          (v.a as THREE.Mesh).position.y = 0.8 + hh * 8.2;
          v.mat!.opacity = st === 1 ? 0.35 + (Math.sin(time * 24) * 0.5 + 0.5) * 0.5 : st === 2 ? 0.7 : 0.18;
          if (st === 2 && v.prev !== 2) { this.burst(_v2.set(h.x, 0.4, h.z), "#c8b8a0", 26, 9, 0.22, 3, 14); this.smoke(_v2, GRIP[this.P.ground].dust, 3, 4, 0.55, 1.2); this.cheer = Math.min(1, this.cheer + 0.3); }
          v.prev = st;
          break;
        }
        case "conveyor": v.tex!.offset.y = -t * 0.55; break;
        case "ball": {
          const b = m.ballPos(h);
          const py = h.len + h.r + 0.4;
          const bx = b.x - h.x, bz = b.z - h.z, by = h.r + 0.1 + b.lift;
          (v.a as THREE.Mesh).position.set(bx, by, bz);
          const ch = v.b as THREE.Mesh; const dx = bx, dy = by - py, dz = bz, L = Math.hypot(dx, dy, dz);
          ch.scale.set(1, L, 1); _v.set(dx, dy, dz).normalize(); _q.setFromUnitVectors(_v2.set(0, -1, 0), _v); ch.quaternion.copy(_q);
          (v.c as THREE.Mesh).position.set(bx, 0.03, bz); (v.c as THREE.Mesh).scale.setScalar(1 - Math.min(0.5, b.lift / 12));
          break;
        }
      }
    }
    void dt;
    // falling rocks: the shadow grows, a warning ring flashes, then the rock drops and settles
    for (const p of [this.rockMesh, this.rockShadow, this.rockWarn]) p.begin();
    for (const k of m.rocks) {
      if (k.t < 1.15) {
        const f = k.t / 1.15;
        this.rockShadow.add(M(k.x, 0.04, k.z, 0, 1 + f * 3.2, 1, 1 + f * 3.2));
        this.rockWarn.add(M(k.x, 0.05, k.z, time * 2, 6, 1, 6), _c.set(DANGER).multiplyScalar(0.5 + Math.sin(time * 22) * 0.5));
        if (f > 0.55) this.rockMesh.add(M(k.x, 1.4 + (1 - f) * 60, k.z, time * 3, 1, 1, 1, time * 2));
      } else {
        const fade = k.t > 2 ? 1 - (k.t - 2) / 0.4 : 1;
        this.rockMesh.add(M(k.x, 1.1 * fade, k.z, k.x, fade, fade * 0.8, fade));
      }
    }
    for (const p of [this.rockMesh, this.rockShadow, this.rockWarn]) p.end();
    // the ring of fire
    const R = m.ring;
    this.ringGlow.visible = R.on;
    this.ringFire.begin();
    if (R.on) {
      this.ringGlow.scale.setScalar(R.r);
      const n = Math.min(250, Math.round((Math.PI * 2 * R.r) / 2.2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + time * 0.05;
        const fl = 0.8 + Math.sin(time * 12 + i * 1.7) * 0.2;
        this.ringFire.add(M(Math.cos(a) * R.r, 0, Math.sin(a) * R.r, Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI / 2, 1, fl, 1), _c.setRGB(1, 0.6 + Math.sin(i) * 0.2, 0.3));
      }
    }
    this.ringFire.end();
  }
  private updatePickups(m: Match) {
    this.pickups.begin();
    let n = 0;
    m.pickups.forEach((p, i) => {
      const sp = this.pickIcons[i];
      if (!p.on) { if (sp) sp.visible = false; return; }
      const bob = Math.sin(this.time * 3 + i) * 0.2;
      const col = PICK_COL[p.k];
      this.pickups.add(M(p.x, 1.1 + bob, p.z, this.time * 1.8 + i, 0.9, 0.9, 0.9, 0.5, 0.3), _c.set(col).multiplyScalar(0.55));
      if (n < 16) { const k = n++ * 3; this.pickPos[k] = p.x; this.pickPos[k + 1] = 1.2 + bob; this.pickPos[k + 2] = p.z; _c.set(col); this.pickCol[k] = _c.r; this.pickCol[k + 1] = _c.g; this.pickCol[k + 2] = _c.b; }
      if (sp) {
        if ((sp.userData.k as string) !== p.k) { sp.material.map?.dispose(); const src = this.iconSprite(PICK_ICON[p.k], 1.3); sp.material.map = (src.material as THREE.SpriteMaterial).map; sp.material.needsUpdate = true; src.material.dispose(); sp.userData.k = p.k; }
        sp.visible = true; sp.position.set(p.x, 2.5 + bob, p.z);
      }
    });
    this.pickups.end();
    const pg = this.pickGlow.geometry; (pg.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (pg.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true; pg.setDrawRange(0, n);
  }
  /** tall posts standing between the camera and your car fade to a ghost, so they never block the view */
  private cutaway(dt: number) {
    const cp = this.camera.position, cx = cp.x, cz = cp.z, dx = this.carPos.x - cx, dz = this.carPos.z - cz, L2 = dx * dx + dz * dz || 1;
    for (const v of this.haz) {
      if (!v.occ || !v.occObjs) continue;
      const R2 = (v.occR ?? 1.3) ** 2;
      let hit = false;
      for (const o of v.occObjs) {
        o.getWorldPosition(_v2);
        const t = Math.max(0, Math.min(1, ((_v2.x - cx) * dx + (_v2.z - cz) * dz) / L2));
        const ex = cx + dx * t - _v2.x, ez = cz + dz * t - _v2.z;
        if (ex * ex + ez * ez < R2) { hit = true; break; }
      }
      const mt = v.occ as THREE.MeshStandardMaterial, to = hit ? 0.14 : 1;
      mt.opacity += (to - mt.opacity) * Math.min(1, dt * 9);
      mt.depthWrite = mt.opacity > 0.95;
    }
  }
  private updateModes(m: Match) {
    const time = this.time;
    // crown
    if (m.def.type === "crown") {
      const c = m.crown;
      this.crown.visible = true; this.crown.position.set(c.x, 0, c.z); this.crown.scale.set(c.r, 1, c.r);
      const own = c.owner;
      const col = own ? (own.me ? "#3aff7a" : DANGER) : "#ffd23a";
      (this.crownRing.material as THREE.MeshBasicMaterial).color.set(col);
      (this.crownBeam.material as THREE.MeshBasicMaterial).color.set(col);
      const cd = Math.hypot(this.camera.position.x - c.x, this.camera.position.z - c.z), inK = Math.max(0, Math.min(1, (cd - c.r) / 4));
      (this.crownBeam.material as THREE.MeshBasicMaterial).opacity = (0.35 + Math.sin(time * 4) * 0.12) * (0.12 + 0.88 * inK);
      this.crownIcon.visible = !!own;
      if (own) this.crownIcon.position.set(own.x, Math.max(own.y, 0) + 4.2 + Math.sin(time * 4) * 0.2, own.z);
    } else { this.crown.visible = false; this.crownIcon.visible = false; }
    // bomb
    const carrier = m.def.type === "bomb" ? m.cars.find((c) => c.bomb && c.alive && !c.out) : null;
    this.bomb.visible = !!carrier;
    if (carrier) {
      const frac = m.bomb.t / Math.max(1, m.bomb.max);
      const rate = frac < 0.3 ? 16 : frac < 0.6 ? 8 : 4;
      const on = Math.sin(time * rate) > 0;
      this.bombLight.color.set(on ? "#ff2e4a" : "#3a0a0a");
      this.bombGlow.material.opacity = on ? 1 : 0.25; this.bombGlow.scale.setScalar(2.5 + (1 - frac) * 3);
      this.bomb.position.set(carrier.x, Math.max(carrier.y, 0) + 3.3 + Math.sin(time * 6) * 0.15, carrier.z);
      this.bomb.scale.setScalar(1 + (on ? 0.08 : 0));
    }
  }

  private updateCars(m: Match, dt: number) {
    if (this.cars.length < m.cars.length) for (let i = this.cars.length; i < m.cars.length; i++) this.addCar(m.cars[i]);
    const camPos = this.camera.position;
    const me = m.me;
    const ground = GRIP[this.P.ground];
    const edge = m.A.edge;
    for (const v of this.cars) {
      const c = v.car;
      const hide = c.out && (c.falling ? c.y < -6 : true) && (!c.alive || c.y < -6);
      const lens = c !== this.focus && !c.me && Math.hypot(c.x - camPos.x, Math.max(c.y, 0) + 0.8 - camPos.y, c.z - camPos.z) < c.hl + 1.4;
      v.root.visible = !hide && !lens; v.shadow.visible = !hide && !c.falling && c.y < 6;
      if (v.tag) v.tag.visible = false;
      if (hide) continue;
      const y = Math.max(c.y, c.onRamp);
      v.root.position.set(c.x, c.falling ? c.y : y, c.z);
      v.root.rotation.y = c.a;
      // body lean: pitch with acceleration and ramps, roll with turning; tumble when wrecked or falling
      const sp = Math.hypot(c.vx, c.vz);
      const vf = c.vx * Math.sin(c.a) + c.vz * Math.cos(c.a);
      let pt = clamp(-c.thr * (c.alive ? 0.03 : 0), -0.05, 0.05);
      if (c.onRamp > 0) { const ramp = m.A.ramps.find((q) => Math.hypot(q.x - c.x, q.z - c.z) < q.hl + 2); if (ramp) pt -= Math.atan2(ramp.h, ramp.hl * 2) * Math.cos(c.a - ramp.rot); }
      if (c.air) pt += clamp(-c.vy * 0.02, -0.25, 0.3);
      const rl = clamp(c.w * vf * 0.012, -0.09, 0.09);
      v.pitch += (pt - v.pitch) * Math.min(1, dt * 8); v.roll += (rl - v.roll) * Math.min(1, dt * 6);
      v.tilt.rotation.set(v.pitch + (c.falling ? (c.y * -0.06) : 0), 0, v.roll + (c.falling ? c.y * 0.04 : 0) + (!c.alive ? 0.06 : 0));
      // a little bounce on hard hits
      const kick = c.hitT < 0.3 ? Math.sin(c.hitT * 30) * (1 - c.hitT / 0.3) * c.hitK * 0.12 : 0;
      v.tilt.position.y = kick;
      // wheels
      v.spin += (vf / Math.max(0.2, v.wr)) * dt;
      v.wheels.forEach((w, i) => { w.rotation.x = v.spin; if (i < 2 && !c.boss) w.rotation.y = -c.steer * 0.42; });
      if (v.drum) v.drum.rotation.z += dt * 1.6;
      // crumple when the dents change
      if (v.geo && v.shell) {
        const key = Math.round((c.dent[0] * 1000 + c.dent[1] * 100 + c.dent[2] * 10 + c.dent[3]) * 20);
        if (key !== v.dentKey) { v.dentKey = key; crumple(v.geo, c.dent, c.i * 13); }
      }
      // paint: dirtier with damage, charred when wrecked, a white flash on a hit
      const frac = c.hp / Math.max(1, c.max);
      const pm = v.paint;
      if (!c.alive) pm.color.set("#2a2624");
      else pm.color.copy(v.base).lerp(_c.set("#6a5040"), (1 - frac) * 0.45);
      if ("emissive" in pm) { const f = c.hitT < 0.1 && c.alive && c.hitK > 0.3 ? (1 - c.hitT / 0.1) * 0.35 : 0; pm.emissive.setRGB(f, f * 0.9, f * 0.8); }
      if (v.shell && Array.isArray(v.shell.material)) v.shell.material[1] = c.alive && c.dent[0] + c.dent[2] + c.dent[3] < 1.6 ? v.glassOk : v.glassBroken;
      // lights: brake lights, broken headlights, flashing light bar
      v.tailMat.color.set(c.alive ? (c.thr < -0.1 && vf > 1 ? "#ff3a2a" : "#8a1010") : "#200606");
      if (v.head) v.head.visible = c.alive && (c.boss || c.dent[0] < 0.65);
      if (c.boss) { const ai = m.bossAi; v.headMat.color.set(ai.phase === "aim" ? (Math.sin(this.time * 30) > 0 ? "#ffffff" : DANGER) : c.stunT > 0 ? "#ffd23a" : DANGER); }
      if (v.beaconMat) { const ph = Math.sin(this.time * 14) > 0; v.beaconMat.color.set(c.model.body === "taxi" ? "#ffd23a" : ph ? "#ff2a3a" : "#2a6aff"); if (!c.alive) v.beaconMat.color.set("#202020"); }
      // nitro flames
      const boost = c.boosting && c.alive;
      for (const f of v.flames) { f.visible = boost; if (boost) f.scale.set(1, 0.8 + Math.random() * 0.5, 1); }
      // fire and smoke on a dying car
      const burning = c.alive ? frac < 0.3 : c.wreckT < 6;
      v.fire.visible = burning || c.burnT > 0;
      if (v.fire.visible) { v.fire.scale.set(1.5 + Math.sin(this.time * 17 + c.i) * 0.3, 2.2 + Math.sin(this.time * 11 + c.i) * 0.5, 1); v.fireMat.opacity = 0.9; }
      v.smokeT -= dt;
      if (v.smokeT <= 0 && (frac < 0.6 || !c.alive) && !c.falling) {
        v.smokeT = !c.alive ? 0.35 : frac < 0.3 ? 0.18 : 0.4;
        this.smoke(_v.set(c.x + Math.sin(c.a) * v.hl * 0.5, y + v.top * 0.8, c.z + Math.cos(c.a) * v.hl * 0.5), frac < 0.3 || !c.alive ? "#2a2628" : "#9a9a9a", 1, 1.4, 0.55, 2.5);
      }
      // dust, mud or snow thrown up by the wheels, and skid marks when sliding
      const lat = Math.abs(c.vx * Math.cos(c.a) - c.vz * Math.sin(c.a));
      if (c.alive && !c.air && y < 0.3 && !c.falling) {
        v.dustT -= dt;
        if (v.dustT <= 0 && (sp > 9 || lat > 4) && ground.dust && this.P.ground !== "asphalt" && this.P.ground !== "concrete" && this.P.ground !== "metal") {
          v.dustT = c.me ? 0.08 : 0.16;
          this.smoke(_v.set(c.x - Math.sin(c.a) * v.hl, 0.4, c.z - Math.cos(c.a) * v.hl), ground.dust, 1, 1.0 + sp * 0.03, 0.4, 0.8);
        }
        v.skidT -= dt;
        if (v.skidT <= 0 && (lat > 3.2 || (c.thr < -0.5 && vf > 6) || c.oilT > 0)) {
          v.skidT = 0.05;
          for (const sx of [-1, 1]) {
            const wx = c.x - Math.sin(c.a) * v.hl * 0.66 + Math.cos(c.a) * sx * v.hw * 0.8, wz = c.z - Math.cos(c.a) * v.hl * 0.66 - Math.sin(c.a) * sx * v.hw * 0.8;
            this.skidM[this.skidI].compose(_v.set(wx, 0.025, wz), _q.setFromEuler(_e.set(0, Math.atan2(c.vx, c.vz), 0)), _s.set(1, 1, Math.max(0.6, sp * 0.06)));
            this.skidI = (this.skidI + 1) % this.skidM.length;
          }
        }
      }
      // into the water or lava
      if (c.falling && !v.splashed && (edge === "water" || edge === "lava") && c.y < -1.4) { v.splashed = true; this.splash(c.x, c.z, edge === "lava"); }
      // the shadow
      v.shadow.position.set(c.x, 0.03, c.z); v.shadow.rotation.y = c.a;
      const sk = 1 - Math.min(0.6, y / 8); v.shadow.scale.setScalar(sk); (v.shadow.material as THREE.MeshBasicMaterial).opacity = 0.85 * sk;
      // the name tag
      if (v.tag && v.tagC && v.tagTex && c.alive && !c.out) {
        const d = camPos.distanceTo(v.root.position);
        const show = this.tags && d < (c.boss ? 90 : 48) && d > (c.boss ? 6 : 8.5);
        v.tag.visible = show;
        if (show) {
          v.tag.position.set(c.x, y + v.top + (c.boss ? 1.6 : 1.1), c.z);
          const tgt = me.ai.target === c || c.ai.target === me;
          const key = `${Math.round(frac * 40)}:${tgt}`;
          if (key !== v.tagKey) { v.tagKey = key; drawTag(v.tagC, c.name, frac, c.boss ? DANGER : "#3aff7a", c.ai.target === me && c.ai.mode === "fight"); v.tagTex.needsUpdate = true; }
          const s = clamp(d / 22, 0.7, 1.8);
          v.tag.scale.set((c.boss ? 5 : 3.2) * s, (c.boss ? 1.25 : 0.8) * s, 1);
        }
      }
    }
    // the skid marks
    this.skids.begin(); for (const k of this.skidM) this.skids.add(k); this.skids.end();
    // your marker ring
    const mc = m.me;
    this.meRing.visible = this.tags && mc.alive && !mc.out && !mc.falling;
    this.meRing.position.set(mc.x, 0.04, mc.z); this.meRing.scale.setScalar(Math.max(mc.hl, 2.4) + 0.6 + Math.sin(this.time * 4) * 0.08);
    // chevrons pointing at rivals lining you up
    let ci = 0;
    if (mc.alive && !mc.out) {
      const threats = m.cars.filter((o) => !o.me && o.alive && !o.out && (o.ai.target === mc || o.boss) && Math.hypot(o.x - mc.x, o.z - mc.z) < 28)
        .filter((o) => { const dx = mc.x - o.x, dz = mc.z - o.z, d = Math.hypot(dx, dz) || 1; return (o.vx * dx + o.vz * dz) / d > 8; })
        .slice(0, 3);
      for (const o of threats) {
        const ch = this.chevrons[ci++];
        const a = Math.atan2(o.x - mc.x, o.z - mc.z);
        ch.visible = true; ch.position.set(mc.x + Math.sin(a) * (mc.hl + 2.6), 0.06, mc.z + Math.cos(a) * (mc.hl + 2.6)); ch.rotation.y = a + Math.PI;
        (ch.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.time * 18) * 0.35;
      }
    }
    for (let i = ci; i < this.chevrons.length; i++) this.chevrons[i].visible = false;
  }

  private updateParts(dt: number) {
    let n = 0;
    const ic = this.partMesh.instanceColor!;
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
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
      const k = o.t / o.max; o.sp.material.opacity = o.op * (1 - k); o.sp.scale.setScalar(o.s0 + (o.s1 - o.s0) * k);
      if (o.t > o.max) { this.scene.remove(o.sp); o.sp.material.dispose(); this.smokes.splice(i, 1); }
    }
    for (const b of this.debris) {
      b.t += dt;
      if (!b.rest) {
        b.vy -= 22 * dt; b.mesh.position.x += b.vx * dt; b.mesh.position.y += b.vy * dt; b.mesh.position.z += b.vz * dt;
        b.mesh.rotation.x += b.wx * dt; b.mesh.rotation.z += b.wz * dt;
        if (b.mesh.position.y < 0.08) { b.mesh.position.y = 0.08; b.vy *= -0.3; b.vx *= 0.55; b.vz *= 0.55; b.wx *= 0.5; b.wz *= 0.5; if (Math.abs(b.vy) < 1.2) { b.rest = true; b.mesh.rotation.x = Math.round(b.mesh.rotation.x / Math.PI) * Math.PI; b.mesh.rotation.z = 0; } }
      }
      if (b.t > 9) b.mesh.position.y -= dt * 0.3;
    }
    this.flashT += dt;
    if (this.flashSp.visible) { const k = this.flashT / 0.35; this.flashSp.material.opacity = Math.max(0, 1 - k); if (k > 1) this.flashSp.visible = false; }
    this.shockT += dt;
    if (this.shock.visible) { const k = this.shockT / 0.5; this.shock.scale.setScalar(1 + k * 14); (this.shock.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - k)); if (k > 1) this.shock.visible = false; }
  }
  private updateTexts(dt: number) {
    const wide = this.aspect > 1;
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt;
      if (t.follow) {
        const up = (wide ? 3.2 : 3.8) + t.slot * (wide ? 1.2 : 1.35) + t.t * 0.7;
        t.sp.position.copy(this.carPos).addScaledVector(this.carT, wide ? 3 : 1).setY(this.carPos.y + up);
      } else t.sp.position.set(t.x, t.y + t.t * 2, t.z);
      const life = t.big ? 1.5 : 1.1;
      t.sp.material.opacity = t.t < life - 0.3 ? 1 : Math.max(0, (life - t.t) / 0.3);
      const pop = t.t < 0.12 ? 0.6 + (t.t / 0.12) * 0.5 : 1.1 - Math.min(0.1, t.t - 0.12);
      const hh = Math.min(t.big ? 1.25 : 0.95, (wide ? 10 : 7) / t.ar);
      t.sp.scale.set(hh * t.ar * pop, hh * pop, 1);
      if (t.t > life) { this.dropText(t); this.texts.splice(i, 1); }
    }
  }

  dispose() {
    this.gov.dispose();
    for (const c of this.cars) this.dropCar(c);
    this.arena?.dispose(); this.weather?.dispose();
    if (this.sky) { this.sky.mesh.geometry.dispose(); this.sky.mat.dispose(); }
    this.scene.traverse((o) => { const me = o as THREE.Mesh; if (me.geometry) me.geometry.dispose(); const mt = me.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mt)) mt.forEach((x) => x.dispose()); else mt?.dispose(); });
    this.composer?.dispose();
    disposeArt();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** an old wrecked car shell (an obstacle): a squashed box body with a crushed cabin */
function mergeCarHulk(): THREE.BufferGeometry {
  const g = carGeo("sedan", 4.4, 1.9);
  crumple(g, [0.7, 0.5, 0.6, 0.3], 9);
  const out = g.shell.clone(); out.clearGroups();
  g.trim.dispose(); g.head.dispose(); g.tail.dispose(); g.roof?.dispose(); g.beacon?.dispose(); g.chrome?.dispose(); g.shell.dispose();
  return out;
}
