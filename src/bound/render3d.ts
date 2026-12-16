// Blockbound — the 3D renderer. A bright sky (a gradient dome with a soft sun, stars in the night worlds), drifting
// clouds, a sea of clouds, water, lava, snow or sand far below, and the course: every platform built of soft-edged
// blocks (instanced, one draw per block style) — turf on top, soil and a dripping lip on the sides, roots hanging
// under the islands — with movers gliding, crumble blocks shaking and dropping away, blink blocks fading to ghosts,
// conveyor chevrons scrolling and lava glowing. On them: coins, stars with light beams, hearts, lanterns, crates, flags,
// bounce pads, spinner bars, the golden portal, and the floating scenery islands. Kubo and the rivals, the Glooms,
// the guards and their beacon, the raiders at your core, the Golem with its shockwaves and boulders, the rising lava,
// little cube particles for every puff and sparkle, blob shadows under everyone (so a jump always shows where it
// lands), weather, and real soft shadows from the sun on better devices.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { beltTex, blobTex, blockTex, cloudTex, crateTex, disposeArt, flagTex, glowTex, labelTex, lavaTex, runeTex, seaTex, swirlTex, type BlockStyle } from "./art";
import type { BdCam } from "./camera";
import { Rng, clamp, h3, hash, mix, shade } from "./core";
import type { Plat } from "./course";
import { Kit, beaconGeo, crystalGeo, decor, heartGeo, makeGloom, makeGolem, makeGuard, makeKubo, makeRaider, poseKubo, starGeo, tuft, type GolemRig, type KuboParts, type Rig } from "./models";
import type { Body, Sim } from "./sim";
import { SKINS, type Skin } from "./skins";
import { WORLDS, type World } from "./worlds";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** a soft-edged block whose top samples the upper half of its atlas and whose sides sample the lower half */
function blockGeo(atlas: boolean, seg: number): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(1, 1, 1, seg, 0.075);
  if (!atlas) return g;
  const uv = g.attributes.uv as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute, pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ny = nor.getY(i);
    if (ny > 0.6) uv.setXY(i, pos.getX(i) + 0.5, 0.5 + (0.5 - pos.getZ(i)) * 0.5);
    else if (ny < -0.6) uv.setXY(i, pos.getX(i) + 0.5, (pos.getZ(i) + 0.5) * 0.5);
    else {
      const u = Math.abs(nor.getX(i)) > Math.abs(nor.getZ(i)) ? pos.getZ(i) * Math.sign(-nor.getX(i)) : pos.getX(i) * Math.sign(nor.getZ(i));
      uv.setXY(i, clamp(u + 0.5, 0.01, 0.99), clamp((pos.getY(i) + 0.5) * 0.5, 0.004, 0.496));
    }
  }
  uv.needsUpdate = true;
  return g;
}

interface Cell { plat: Plat; x: number; z: number; i: number; style: BlockStyle | "belt" | "lava"; jit: number }
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s: number; col: THREE.Color; grav: number; spin: number }
interface ItemView { kind: string; idx: number; spin: number; beam?: THREE.Mesh; glow?: THREE.Sprite }

const SKY_VS = /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = /* glsl */ `
uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cLow; uniform vec3 cSun; uniform vec3 sunDir; uniform float night;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(cLow, cMid, smoothstep(0.0, 0.22, h)) : cLow;
  c = mix(c, cTop, smoothstep(0.18, 0.85, h));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += cSun * (pow(s, 900.0) * 2.4 + pow(s, 60.0) * 0.35 + pow(s, 8.0) * 0.12 * (1.0 - night));
  gl_FragColor = vec4(c, 1.0);
}`;

export class BdRender {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
  private gov: FrameGovernor;
  private basePr: number;
  private w = 1; private h = 1;
  private q: Quality;
  private shadows: boolean;
  private root = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#ffffff", "#666666", 1.1);
  private sun = new THREE.DirectionalLight("#ffffff", 1.6);
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points | null = null;
  private sea: THREE.Mesh | null = null;
  private clouds: THREE.Sprite[] = [];
  private weather: THREE.Points | null = null; private wKind = "none"; private wVel: Float32Array = new Float32Array(0);
  // blocks
  private geoA: THREE.BufferGeometry; private geoB: THREE.BufferGeometry;
  private mats = new Map<string, THREE.Material>();
  private meshes = new Map<string, THREE.InstancedMesh>();
  private dyn: Cell[] = [];
  private ghost: THREE.InstancedMesh | null = null;
  private bridgeMesh: THREE.InstancedMesh | null = null; private bridgeN = 0; private knownPlats = 0;
  private beltMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | null = null;
  private lavaMat: THREE.MeshBasicMaterial | null = null;
  private stageObjs: THREE.Object3D[] = [];
  private disposables: { dispose(): void }[] = [];
  // items
  private coinMesh: THREE.InstancedMesh | null = null; private starMesh: THREE.InstancedMesh | null = null; private heartMesh: THREE.InstancedMesh | null = null;
  private lanternMesh: THREE.InstancedMesh | null = null; private crateMesh: THREE.InstancedMesh | null = null;
  private itemView: ItemView[] = [];
  private pads: { mesh: THREE.InstancedMesh; cells: { x: number; y: number; z: number; plat: number }[] } | null = null;
  private padSquash = new Map<number, number>();
  private spinners: { g: THREE.Group; s: Sim["c"]["spinners"][number] }[] = [];
  private flags: { plat: number; cloth: THREE.Mesh; mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; base: Float32Array; reached: boolean }[] = [];
  private portal: { g: THREE.Group; swirl: THREE.Mesh; ring: THREE.Mesh; ringMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; open: boolean } | null = null;
  private switchesV: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; glow: THREE.Sprite }[] = [];
  // characters
  private charMat: THREE.Material;
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private kubo: KuboParts | null = null; private kuboSkin = "";
  private rivals: { k: KuboParts; tag: THREE.Sprite }[] = [];
  private glooms: Rig[] = []; private guards: Rig[] = []; private raiders: Rig[] = []; private brutes: Rig[] = [];
  private golem: GolemRig | null = null;
  private beacon: { g: THREE.Group; crystal: THREE.Mesh; mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial } | null = null;
  private core: { g: THREE.Group; gem: THREE.Mesh; mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial } | null = null;
  private blobs: THREE.InstancedMesh;
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private waves: THREE.Mesh[] = []; private boulderMs: THREE.Mesh[] = []; private rings: THREE.Mesh[] = [];
  private lavaPlane: THREE.Mesh | null = null;
  private swoosh: THREE.Mesh;
  private W: World = WORLDS[0];
  private sim: Sim | null = null;
  private squash = 0; private wasAir = false; private lastVy = 0;
  private time = 0;
  readonly kuboPos = new THREE.Vector3();

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    // the soft block edges: two rounding steps on a strong desktop, one (a smooth bevel) elsewhere
    const seg = quality === "high" && !isPhone() ? 2 : 1;
    this.geoA = blockGeo(true, seg); this.geoB = blockGeo(false, seg);
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.shadows = shadowsFor(quality);
    this.renderer.shadowMap.enabled = this.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.scene.add(this.root, this.hemi, this.sun, this.sun.target);
    if (this.shadows) {
      this.sun.castShadow = true;
      const s = this.sun.shadow; s.mapSize.set(isPhone() ? 1024 : 2048, isPhone() ? 1024 : 2048);
      const C = s.camera as THREE.OrthographicCamera; C.left = -16; C.right = 16; C.top = 16; C.bottom = -16; C.near = 1; C.far = 90;
      s.bias = -0.0006; s.normalBias = 0.03; s.radius = 3;
    }
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cLow: { value: new THREE.Color() }, cSun: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.6) }, night: { value: 0 } } });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), this.skyMat);
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.charMat = quality === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.7 });
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 48);
    this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.renderOrder = 2;
    const maxP = quality === "low" ? 220 : 420;
    this.partMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), maxP);
    this.partMesh.count = 0; this.partMesh.frustumCulled = false;
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxP * 3), 3);
    this.swoosh = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 4, 20, Math.PI * 0.9), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.swoosh.rotation.x = Math.PI / 2;
    this.scene.add(this.blobs, this.partMesh, this.swoosh);
  }

  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }

  private mat(key: string, make: () => THREE.Material) {
    let m = this.mats.get(key);
    if (!m) { m = make(); this.mats.set(key, m); }
    return m;
  }
  private std(map: THREE.Texture | null, o: { color?: string; rough?: number; metal?: number; emissive?: string; ei?: number; transparent?: boolean; opacity?: number } = {}) {
    if (this.q === "low") return new THREE.MeshLambertMaterial({ map, color: o.color ?? "#ffffff", emissive: o.emissive ?? "#000000", emissiveIntensity: o.ei ?? 1, transparent: o.transparent ?? false, opacity: o.opacity ?? 1 });
    return new THREE.MeshStandardMaterial({ map, color: o.color ?? "#ffffff", roughness: o.rough ?? 0.82, metalness: o.metal ?? 0, emissive: o.emissive ?? "#000000", emissiveIntensity: o.ei ?? 1, transparent: o.transparent ?? false, opacity: o.opacity ?? 1, envMapIntensity: 0.55 });
  }

  // ---------------------------------------------------------------- a new stage
  private clearStage() {
    for (const o of this.stageObjs) { this.root.remove(o); this.scene.remove(o); }
    this.stageObjs = [];
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    for (const m of this.meshes.values()) { this.root.remove(m); m.dispose(); }
    this.meshes.clear();
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
    this.dyn = []; this.itemView = []; this.spinners = []; this.flags = []; this.portal = null; this.switchesV = [];
    this.rivals = []; this.glooms = []; this.guards = []; this.raiders = []; this.brutes = []; this.golem = null; this.beacon = null; this.core = null;
    this.waves = []; this.boulderMs = []; this.rings = []; this.lavaPlane = null; this.pads = null; this.padSquash.clear();
    this.coinMesh = this.starMesh = this.heartMesh = this.lanternMesh = this.crateMesh = null;
    this.ghost = null; this.bridgeMesh = null; this.bridgeN = 0;
    this.clouds = []; this.sea = null; this.weather = null; this.stars = null;
    if (this.kubo) { this.root.remove(this.kubo.root); }
    this.parts = []; this.partMesh.count = 0;
  }
  private add<T extends THREE.Object3D>(o: T): T { this.root.add(o); this.stageObjs.push(o); return o; }

  load(sim: Sim, skin: Skin) {
    this.clearStage();
    this.sim = sim;
    const d = sim.def, c = sim.c;
    const W = WORLDS[d.w];
    this.W = W;
    const r = new Rng(hash(d.seed, 0xb10c));
    // ---- the light and the sky (twists change the time of day)
    let top = W.skyTop, midc = W.skyMid, low = W.skyLow, fog = W.fog, sunCol = W.sunCol, light = W.light, night = W.night;
    let fogNear = W.fogNear, fogFar = W.fogFar;
    if (d.twist === "sunset") { top = mix(top, "#4a3a8a", 0.5); midc = mix(midc, "#ff9a6a", 0.6); low = mix(low, "#ffd08a", 0.6); fog = mix(fog, "#ffc08a", 0.5); sunCol = "#ffc890"; }
    if ((d.twist === "night" || d.type === "night") && !night) { top = "#0a1030"; midc = "#2a3a7a"; low = "#5a6aa8"; fog = "#283464"; sunCol = "#c8d4ff"; light *= 0.78; night = true; }
    if (d.twist === "fog") { fog = mix(fog, "#e8eef4", 0.5); fogNear *= 0.5; fogFar *= 0.55; low = mix(low, fog, 0.6); }
    if (d.twist === "storm") { top = mix(top, "#2a3040", 0.6); midc = mix(midc, "#6a7088", 0.6); low = mix(low, "#9aa0b0", 0.5); fog = mix(fog, "#5a6070", 0.55); light *= 0.82; fogFar *= 0.8; }
    this.skyMat.uniforms.cTop.value.set(top); this.skyMat.uniforms.cMid.value.set(midc); this.skyMat.uniforms.cLow.value.set(low);
    this.skyMat.uniforms.cSun.value.set(W.sun); this.skyMat.uniforms.night.value = night ? 1 : 0;
    const sa = r.range(0, Math.PI * 2);
    const sunDir = new THREE.Vector3(Math.sin(sa) * 0.6, night ? 0.55 : 0.45, Math.cos(sa) * 0.6 - 0.4).normalize();
    this.skyMat.uniforms.sunDir.value.copy(sunDir);
    this.sunDir.copy(sunDir);
    this.scene.fog = new THREE.Fog(fog, fogNear, fogFar);
    this.scene.background = new THREE.Color(low);
    const forcedNight = night && !W.night;
    this.hemi.color.set(forcedNight ? mix(W.hemiSky, "#7a8ad8", 0.7) : W.hemiSky); this.hemi.groundColor.set(forcedNight ? mix(W.hemiGround, "#1a2040", 0.7) : W.hemiGround);
    this.hemi.intensity = 1.05 * light * (night ? 0.95 : 1);
    this.sun.color.set(sunCol); this.sun.intensity = (night ? 1.0 : 1.55) * light;
    if (night) {
      const n = 700, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const u = r.range(-1, 1), a = r.range(0, 6.28), y = Math.abs(u) * 0.9 + 0.08; const rr = Math.sqrt(1 - y * y); pos[i * 3] = Math.cos(a) * rr * 420; pos[i * 3 + 1] = y * 420; pos[i * 3 + 2] = Math.sin(a) * rr * 420; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
      this.stars.frustumCulled = false; this.stars.renderOrder = -9;
      this.scene.add(this.stars); this.stageObjs.push(this.stars); this.disposables.push(g, this.stars.material as THREE.Material);
    }
    // ---- the course bounds
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of c.plats) { x0 = Math.min(x0, p.x0); x1 = Math.max(x1, p.x1); z0 = Math.min(z0, p.z0); z1 = Math.max(z1, p.z1); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, span = Math.max(x1 - x0, z1 - z0) / 2 + 60;
    this.bounds = { x0, x1, z0, z1, minY: c.minY, maxY: c.maxY };
    // ---- the sea far below
    {
      const sea = W.sea, y = c.minY - 34;
      const tx = seaTex(sea, W.seaCol); tx.repeat.set(40, 40);
      const m = new THREE.MeshBasicMaterial({ map: tx, color: night && !W.night ? "#4a5488" : d.twist === "sunset" ? "#ffd8b8" : d.twist === "storm" ? "#9aa0b0" : "#ffffff", fog: sea !== "void", transparent: sea === "void", opacity: sea === "void" ? 0.7 : 1 });
      this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), m);
      this.sea.position.set(cx, y, cz);
      this.add(this.sea); this.disposables.push(this.sea.geometry, m);
      if (sea === "void") this.sea.visible = true;
    }
    // ---- clouds
    {
      const ct = cloudTex();
      const n = isPhone() ? 16 : 26;
      for (let i = 0; i < n; i++) {
        const m = new THREE.SpriteMaterial({ map: ct, color: night ? "#8a90b8" : d.twist === "sunset" ? "#ffe0c8" : "#ffffff", transparent: true, opacity: night ? 0.35 : 0.92, depthWrite: false, fog: true });
        const sp = new THREE.Sprite(m);
        const a = r.range(0, 6.28), dist = span * r.range(0.55, 1.35);
        const below = r.chance(0.45);
        sp.position.set(cx + Math.cos(a) * dist, below ? c.minY - r.range(6, 26) : c.maxY + r.range(-4, 30), cz + Math.sin(a) * dist);
        const s = r.range(26, 56); sp.scale.set(s, s * 0.5, 1);
        this.clouds.push(sp); this.add(sp); this.disposables.push(m);
      }
    }
    // ---- blocks
    this.buildBlocks(sim, W, r);
    // ---- items, pads, spinners, flags, the portal
    this.buildItems(sim, W);
    this.buildMechs(sim, W);
    // ---- scenery
    this.buildScenery(sim, W, r);
    // ---- characters
    this.setSkin(skin, true);
    const rivalSkins = sim.racers.map((rc, i) => ({ ...SKINS[(i * 3 + 1) % SKINS.length], body: rc.col, face: shade(rc.col, 0.75), hat: (["cap", "phones", "antenna", "horns"] as const)[i % 4], hatCol: shade(rc.col, -0.35), scarf: shade(rc.col, -0.3) }));
    for (let i = 0; i < sim.racers.length; i++) {
      const k = makeKubo(rivalSkins[i], this.charMat);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(sim.racers[i].name, sim.racers[i].col), transparent: true, depthWrite: false, depthTest: false }));
      tag.scale.set(1.6, 0.4, 1); tag.position.y = 1.35; tag.renderOrder = 5;
      k.root.add(tag);
      this.add(k.root); this.rivals.push({ k, tag });
      this.disposables.push(tag.material, k.torso.geometry, k.feet[0].geometry, k.tail.geometry);
    }
    if (d.type === "night") for (let i = 0; i < d.gloomMax; i++) { const g = makeGloom(this.charMat, this.glowMat); g.root.visible = false; this.add(g.root); this.glooms.push(g); this.disposables.push(g.body.geometry, g.parts[0].geometry); }
    if (d.type === "bridge") for (let i = 0; i < sim.guards.length; i++) { const g = makeGuard(this.charMat, W.accent); this.add(g.root); this.guards.push(g); this.disposables.push(g.body.geometry, g.parts[0].geometry); }
    if (d.type === "guard") {
      for (let i = 0; i < 10; i++) { const g = makeRaider(this.charMat, false); g.root.visible = false; this.add(g.root); this.raiders.push(g); this.disposables.push(g.body.geometry, g.parts[0].geometry); }
      for (let i = 0; i < 5; i++) { const g = makeRaider(this.charMat, true); g.root.visible = false; this.add(g.root); this.brutes.push(g); this.disposables.push(g.body.geometry, g.parts[0].geometry); }
    }
    if (c.beacon) {
      const g = new THREE.Group(); g.position.set(c.beacon.x, c.beacon.y, c.beacon.z);
      const bg = beaconGeo(); const base = new THREE.Mesh(bg, this.std(null, { color: "#ffffff", rough: 0.6 })); base.castShadow = true;
      const mat = this.std(null, { color: "#ff5a7a", emissive: "#ff2a5a", ei: 0.7, rough: 0.2, metal: 0.1 });
      const crystal = new THREE.Mesh(crystalGeo(), mat); crystal.position.y = 1.9; crystal.castShadow = true;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ff5a8a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
      glow.scale.set(4, 4, 1); glow.position.y = 1.9;
      g.add(base, crystal, glow);
      this.add(g); this.beacon = { g, crystal, mat };
      this.disposables.push(bg, crystal.geometry, mat, base.material as THREE.Material, glow.material);
    }
    if (c.core) {
      const g = new THREE.Group(); g.position.set(c.core.x, c.core.y, c.core.z);
      const bg = beaconGeo(); const base = new THREE.Mesh(bg, this.std(null, { color: "#e0e8ff", rough: 0.6 })); base.castShadow = true;
      const mat = this.std(null, { color: "#5af0ff", emissive: "#2ac8ff", ei: 0.75, rough: 0.15, metal: 0.1 });
      const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), mat); gem.position.y = 1.7; gem.castShadow = true;
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex(), color: "#5af0ff", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
      rune.position.y = 0.82;
      g.add(base, gem, rune);
      this.add(g); this.core = { g, gem, mat };
      this.disposables.push(bg, gem.geometry, mat, base.material as THREE.Material, rune.geometry, rune.material as THREE.Material);
    }
    if (c.boss) {
      const stone = mix(W.side, "#9a9aa6", 0.72);
      const glowCol = W.night ? W.accent : "#ff8a2a";
      const gl = new THREE.MeshBasicMaterial({ vertexColors: true, color: "#ffffff" });
      this.golem = makeGolem(this.charMat, gl, stone, glowCol);
      this.golem.root.position.set(c.boss.cx, c.boss.cy, c.boss.cz); this.golem.root.rotation.y = Math.atan2(-(c.start.x - c.boss.cx), -(c.start.z - c.boss.cz));
      this.add(this.golem.root);
      this.disposables.push(gl);
      this.golem.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) this.disposables.push(m.geometry); });
    }
    if (c.lava) {
      const lt = lavaTex(); const lm = new THREE.MeshBasicMaterial({ map: lt, color: "#ffffff", fog: true });
      lt.repeat.set(30, 30);
      this.lavaPlane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), lm);
      this.lavaPlane.position.set(cx, c.lava.y0, cz);
      this.add(this.lavaPlane); this.disposables.push(this.lavaPlane.geometry, lm);
    }
    // ---- weather
    this.buildWeather(d.twist === "storm" ? "rain" : W.weather, night);
    // ---- the sun's shadow box follows Kubo
    this.knownPlats = c.plats.length;
    this.time = 0;
  }
  private sunDir = new THREE.Vector3(0.4, 0.6, -0.5);
  private bounds = { x0: 0, x1: 0, z0: 0, z1: 0, minY: 0, maxY: 0 };

  setSkin(skin: Skin, force = false) {
    if (!force && skin.id === this.kuboSkin && this.kubo) return;
    if (this.kubo) { this.root.remove(this.kubo.root); this.kubo.torso.geometry.dispose(); this.kubo.feet[0].geometry.dispose(); this.kubo.tail.geometry.dispose(); }
    this.kubo = makeKubo(skin, this.charMat);
    this.kuboSkin = skin.id;
    this.root.add(this.kubo.root);
  }

  private styleOf(p: Plat): BlockStyle | "belt" | "lava" {
    switch (p.kind) {
      case "ground": case "start": return "ground";
      case "path": case "stone": return "path";
      case "check": return "check";
      case "goal": case "gold": return "goal";
      case "ice": return "ice";
      case "bounce": return "bounce";
      case "crumble": return "crumble";
      case "blinkA": return "blinkA";
      case "blinkB": return "blinkB";
      case "mover": return "mover";
      case "conveyor": return "belt";
      case "lava": return "lava";
      case "bridge": return "bridge";
    }
  }
  private blockMat(style: BlockStyle | "belt" | "lava", W: World): THREE.Material {
    return this.mat(`b:${style}`, () => {
      if (style === "belt") { const t = beltTex().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; const m = this.std(t, { rough: 0.7 }); this.beltMat = m as THREE.MeshStandardMaterial; this.disposables.push(t); return m; }
      if (style === "lava") { const t = lavaTex().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; const m = new THREE.MeshBasicMaterial({ map: t }); this.lavaMat = m; this.disposables.push(t); return m; }
      const tx = blockTex(style, W);
      if (style === "ice") return this.std(tx, { rough: 0.18, metal: 0.05 });
      if (style === "blinkA" || style === "blinkB") return this.std(tx, { rough: 0.3, emissive: style === "blinkA" ? "#ff2a4a" : "#2a6aff", ei: 0.25 });
      if (style === "goal") return this.std(tx, { rough: 0.35, metal: 0.3, emissive: "#ffb020", ei: 0.12 });
      if (W.turf === "neon" && style === "ground") return this.std(tx, { rough: 0.5, emissive: "#3a3aff", ei: 0.08 });
      return this.std(tx, { rough: 0.86 });
    });
  }

  private buildBlocks(sim: Sim, W: World, r: Rng) {
    const c = sim.c;
    // count first
    const counts = new Map<string, number>();
    const cells: Cell[] = [];
    const roots: { x: number; y: number; z: number; s: number }[] = [];
    for (const p of c.plats) {
      const style = this.styleOf(p);
      const dynamic = !!(p.mv || p.blink || p.kind === "crumble");
      for (let x = p.x0; x <= p.x1; x++) for (let z = p.z0; z <= p.z1; z++) {
        const cell: Cell = { plat: p, x, z, i: 0, style, jit: 0.95 + h3(x, p.y, z) * 0.08 };
        if (dynamic) { this.dyn.push(cell); continue; }
        cells.push(cell);
        counts.set(style, (counts.get(style) ?? 0) + 1);
      }
      // roots hang under the islands, narrowing
      if (p.roots > 0 && !dynamic && p.kind !== "lava") {
        const w = p.x1 - p.x0 + 1, dd = p.z1 - p.z0 + 1;
        for (let k = 1; k <= Math.min(p.roots, p.deco ? 6 : 2); k++) {
          const shrink = k * (p.deco ? 0.75 : 0.9);
          for (let x = p.x0; x <= p.x1; x++) for (let z = p.z0; z <= p.z1; z++) {
            const ex = (x - (p.x0 + p.x1) / 2) / Math.max(0.5, w / 2 - shrink * 0.5), ez = (z - (p.z0 + p.z1) / 2) / Math.max(0.5, dd / 2 - shrink * 0.5);
            if (ex * ex + ez * ez > 1.05) continue;
            if (h3(x * 7 + k, p.y, z * 3) < 0.12 * k) continue;
            roots.push({ x, y: p.y - p.th - k + 0.5, z, s: 1 - k * 0.07 });
          }
        }
      }
    }
    const mk = (key: string, geo: THREE.BufferGeometry, mat: THREE.Material, n: number) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
      m.count = 0;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
      m.receiveShadow = this.shadows;
      m.castShadow = this.shadows && !isPhone();
      this.meshes.set(key, m); this.root.add(m);
      return m;
    };
    for (const [style, n] of counts) mk(`s:${style}`, style === "belt" || style === "lava" ? this.geoB : this.geoA, this.blockMat(style as BlockStyle, W), n);
    if (roots.length) mk("roots", this.geoA, this.blockMat("root" as BlockStyle, W), roots.length);
    for (const cl of cells) {
      const m = this.meshes.get(`s:${cl.style}`)!;
      const p = cl.plat;
      _m.compose(_p.set(cl.x, p.y - p.th / 2, cl.z), cl.style === "belt" ? _q.setFromAxisAngle(UP, -p.dir * Math.PI / 2) : _q.identity(), _s.set(1, p.th, 1));
      m.setMatrixAt(m.count, _m);
      _c.setScalar(cl.jit); m.setColorAt(m.count, _c);
      m.count++;
    }
    const rm = this.meshes.get("roots");
    if (rm) for (const rt of roots) { _m.compose(_p.set(rt.x, rt.y, rt.z), _q.identity(), _s.set(rt.s, 1, rt.s)); rm.setMatrixAt(rm.count, _m); _c.setScalar(0.85 + h3(rt.x, rt.y, rt.z) * 0.15); rm.setColorAt(rm.count, _c); rm.count++; }
    for (const m of this.meshes.values()) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
    // the moving / blinking / crumbling blocks: their own meshes, updated every frame
    const dcount = new Map<string, number>();
    for (const cl of this.dyn) dcount.set(cl.style, (dcount.get(cl.style) ?? 0) + 1);
    for (const [style, n] of dcount) { const m = mk(`d:${style}`, this.geoA, this.blockMat(style as BlockStyle, W), n); m.frustumCulled = false; m.castShadow = this.shadows; }
    const blinkN = (dcount.get("blinkA") ?? 0) + (dcount.get("blinkB") ?? 0);
    if (blinkN) {
      const gm = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.16, depthWrite: false, wireframe: false });
      this.ghost = new THREE.InstancedMesh(this.geoB, gm, blinkN); this.ghost.count = 0; this.ghost.frustumCulled = false;
      this.ghost.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(blinkN * 3), 3);
      this.root.add(this.ghost); this.stageObjs.push(this.ghost); this.disposables.push(gm);
    }
    if (sim.def.type === "bridge") { const m = mk("bridge", this.geoA, this.blockMat("bridge", W), 400); m.frustumCulled = false; this.bridgeMesh = m; }
    void r;
  }

  private buildItems(sim: Sim, W: World) {
    const items = sim.c.items;
    const n = (k: string) => items.filter((i) => i.kind === k).length;
    const im = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.count = count; m.frustumCulled = false; m.castShadow = this.shadows;
      this.add(m); this.disposables.push(geo, mat);
      return m;
    };
    const coinG = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 18).rotateX(Math.PI / 2);
    this.coinMesh = im(coinG, this.std(null, { color: "#ffd23a", metal: 0.55, rough: 0.28, emissive: "#c88a00", ei: 0.35 }), n("coin"));
    this.starMesh = im(starGeo(0.34, 0.15, 0.14), this.std(null, { color: "#ffe14a", metal: 0.25, rough: 0.3, emissive: "#ffb000", ei: 0.55 }), n("star"));
    const hg = heartGeo(); hg.scale(0.62, 0.62, 0.62);
    this.heartMesh = im(hg, this.std(null, { color: "#ff4f8b", rough: 0.35, emissive: "#ff2a6a", ei: 0.3 }), n("heart"));
    const lk = new Kit(); lk.cyl(0.2, 0.2, 0.34, 0, 0, 0, "#ffb04a", 12); lk.cyl(0.13, 0.13, 0.06, 0, 0.2, 0, "#4a3a3a", 10); lk.cyl(0.13, 0.13, 0.06, 0, -0.2, 0, "#4a3a3a", 10); lk.torus(0.08, 0.015, 0, 0.27, 0, "#4a3a3a", 0, 0, Math.PI, 8);
    this.lanternMesh = im(lk.build(), new THREE.MeshBasicMaterial({ vertexColors: true }), n("lantern"));
    this.crateMesh = im(new RoundedBoxGeometry(0.72, 0.72, 0.72, 2, 0.06), this.std(crateTex(), { rough: 0.8 }), n("crate"));
    const counters: Record<string, number> = { coin: 0, star: 0, heart: 0, lantern: 0, crate: 0 };
    for (const it of items) {
      const v: ItemView = { kind: it.kind, idx: counters[it.kind]++, spin: h3(it.x, it.y, it.z) * 6.28 };
      if (it.kind === "star") {
        const bm = new THREE.MeshBasicMaterial({ color: "#ffe680", transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 26, 10, 1, true), bm);
        beam.position.set(it.x, it.y + 13, it.z);
        this.add(beam); this.disposables.push(beam.geometry, bm); v.beam = beam;
      }
      if (it.kind === "star" || it.kind === "lantern" || it.kind === "heart") {
        const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: it.kind === "star" ? "#ffd84a" : it.kind === "lantern" ? "#ffb04a" : "#ff6a9a", transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
        gs.scale.setScalar(it.kind === "star" ? 2.2 : 1.6); gs.position.set(it.x, it.y, it.z);
        this.add(gs); this.disposables.push(gs.material); v.glow = gs;
      }
      this.itemView.push(v);
    }
    void W;
  }

  private buildMechs(sim: Sim, W: World) {
    const c = sim.c;
    // bounce pads on top of every bounce block
    const padCells: { x: number; y: number; z: number; plat: number }[] = [];
    for (const p of c.plats) if (p.kind === "bounce") for (let x = p.x0; x <= p.x1; x++) for (let z = p.z0; z <= p.z1; z++) padCells.push({ x, y: p.y, z, plat: p.id });
    if (padCells.length) {
      const k = new Kit();
      k.cyl(0.34, 0.38, 0.1, 0, 0.05, 0, "#ff5aa8", 18); k.cyl(0.26, 0.3, 0.06, 0, 0.12, 0, "#ffffff", 18); k.cyl(0.2, 0.2, 0.04, 0, 0.16, 0, "#ff5aa8", 16);
      const g = k.build();
      const m = new THREE.InstancedMesh(g, this.charMat, padCells.length); m.frustumCulled = false; m.castShadow = this.shadows;
      this.add(m); this.disposables.push(g);
      this.pads = { mesh: m, cells: padCells };
    }
    // spinners: a hub and one or two bars
    for (const s of c.spinners) {
      const g = new THREE.Group(); g.position.set(s.cx, s.y, s.cz);
      const k = new Kit();
      k.cyl(0.2, 0.26, 0.62, 0, 0.31, 0, "#5a5a6a", 12); k.ball(0.17, 0, 0.66, 0, "#ffd23a", 1, 1, 1, 10);
      for (let a = 0; a < s.arms; a++) {
        const L = s.len * 2;
        k.rbox(L, 0.22, 0.22, 0.06, 0, 0.42, 0, "#ff4a4a", (a * Math.PI) / 2);
        for (const e of [-1, 1]) k.rbox(0.26, 0.26, 0.26, 0.06, a ? 0 : (e * L) / 2, 0.42, a ? (-e * L) / 2 : 0, "#ffffff");
        for (let i = 1; i < 4; i++) for (const e of [-1, 1]) { const d = (e * (L / 2) * i) / 4; k.rbox(0.1, 0.24, 0.24, 0.03, a ? 0 : d, 0.42, a ? -d : 0, "#ffffff", (a * Math.PI) / 2); }
      }
      const geo = k.build();
      const mesh = new THREE.Mesh(geo, this.charMat); mesh.castShadow = this.shadows;
      g.add(mesh);
      this.add(g); this.disposables.push(geo);
      this.spinners.push({ g, s });
    }
    // flags on the checkpoints
    const ft = flagTex();
    for (const id of c.checks) {
      const p = c.plats[id];
      const g = new THREE.Group(); g.position.set(p.x0 - 0.3, p.y, p.z1 + 0.3);
      const pk = new Kit(); pk.cyl(0.04, 0.05, 1.9, 0, 0.95, 0, "#f4f4f4", 8); pk.ball(0.08, 0, 1.92, 0, "#ffd23a", 1, 1, 1, 8); pk.cyl(0.18, 0.2, 0.08, 0, 0.04, 0, "#6a6a7a", 10);
      const pg = pk.build();
      const pole = new THREE.Mesh(pg, this.charMat); pole.castShadow = this.shadows;
      const cg = new THREE.PlaneGeometry(0.9, 0.62, 8, 1); cg.translate(0.45, 1.52, 0);
      const mat = this.std(ft, { color: "#ff5a5a", rough: 0.9 }) as THREE.MeshStandardMaterial;
      (mat as THREE.Material).side = THREE.DoubleSide;
      const cloth = new THREE.Mesh(cg, mat); cloth.castShadow = this.shadows;
      g.add(pole, cloth);
      this.add(g); this.disposables.push(pg, cg, mat);
      this.flags.push({ plat: id, cloth, mat, base: (cg.attributes.position.array as Float32Array).slice(), reached: false });
    }
    // the portal on the goal
    const t = sim.def.type;
    if (t === "run" || t === "stars" || t === "race" || t === "tower" || t === "night") {
      const p = c.plats[c.goalPlat];
      const prev = c.plats[c.path[Math.max(0, c.path.length - 2)]];
      const gx = (p.x0 + p.x1) / 2, gz = (p.z0 + p.z1) / 2;
      const yaw = Math.atan2(gx - (prev.x0 + prev.x1) / 2, gz - (prev.z0 + prev.z1) / 2);
      const g = new THREE.Group(); g.position.set(gx, p.y, gz); g.rotation.y = yaw;
      const ringMat = this.std(null, { color: "#ffd23a", metal: 0.5, rough: 0.3, emissive: "#ff9a00", ei: 0.4 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.14, 12, 40), ringMat); ring.position.y = 1.35; ring.castShadow = this.shadows;
      const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.MeshBasicMaterial({ map: swirlTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      swirl.position.y = 1.35;
      const bk = new Kit(); bk.rbox(0.5, 0.3, 0.5, 0.08, -1.05, 0.15, 0, "#f0e0b0"); bk.rbox(0.5, 0.3, 0.5, 0.08, 1.05, 0.15, 0, "#f0e0b0");
      const bg = bk.build(); const base = new THREE.Mesh(bg, this.charMat);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffd84a", transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(5, 5, 1); glow.position.y = 1.35;
      g.add(ring, swirl, base, glow);
      this.add(g); this.disposables.push(ring.geometry, ringMat, swirl.geometry, swirl.material as THREE.Material, bg, glow.material);
      this.portal = { g, swirl, ring, ringMat: ringMat as THREE.MeshStandardMaterial, open: true };
    }
    // the Golem's switches
    if (c.boss) for (const s of c.boss.switches) {
      const k = new Kit(); k.cyl(0.55, 0.62, 0.16, 0, 0.08, 0, "#6a6a7a", 18);
      const bg = k.build(); const base = new THREE.Mesh(bg, this.charMat); base.position.set(s.x, s.y, s.z);
      const mat = new THREE.MeshBasicMaterial({ color: "#5a5a6a" });
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.14, 18), mat); btn.position.set(s.x, s.y + 0.22, s.z);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffe14a", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(3, 3, 1); glow.position.set(s.x, s.y + 0.6, s.z);
      this.add(base); this.add(btn); this.add(glow); this.disposables.push(bg, btn.geometry, mat, glow.material);
      this.switchesV.push({ m: btn, mat, glow });
    }
    void W;
  }

  private buildScenery(sim: Sim, W: World, r: Rng) {
    const k = new Kit(), gk = new Kit();
    const leaf = W.turf === "sand" || W.turf === "coral" ? "#5ac04a" : W.turf === "snow" ? "#3a9a5a" : W.turf === "candy" ? "#ff9ac8" : W.top[0];
    for (const p of sim.c.plats) {
      if (p.deco) {
        for (let x = p.x0; x <= p.x1; x++) for (let z = p.z0; z <= p.z1; z++) {
          if (!r.chance(0.42)) continue;
          decor(k, gk, r.pick(W.decor), x + r.range(-0.25, 0.25), p.y, z + r.range(-0.25, 0.25), r, W.accent, leaf);
        }
      } else if ((p.kind === "ground") && !p.mv && (W.turf === "grass" || W.turf === "moss" || W.turf === "sand" || W.turf === "snow" || W.turf === "candy" || W.turf === "coral")) {
        const area = (p.x1 - p.x0 + 1) * (p.z1 - p.z0 + 1);
        if (area < 4) continue;
        for (let x = p.x0; x <= p.x1; x++) for (let z = p.z0; z <= p.z1; z++) {
          const edge = x === p.x0 || x === p.x1 || z === p.z0 || z === p.z1;
          if (!edge || !r.chance(0.35)) continue;
          tuft(k, x + r.range(-0.38, 0.38), p.y, z + r.range(-0.38, 0.38), r, W.turf === "snow" ? "#ffffff" : leaf);
        }
      }
    }
    if (!k.empty) {
      const g = k.build();
      const m = new THREE.Mesh(g, this.q === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.5 }));
      m.castShadow = this.shadows && !isPhone(); m.receiveShadow = this.shadows;
      this.add(m); this.disposables.push(g, m.material as THREE.Material);
    }
    if (!gk.empty) { const g = gk.build(); const m = new THREE.Mesh(g, this.glowMat); this.add(m); this.disposables.push(g); }
  }

  private buildWeather(kind: string, night: boolean) {
    this.wKind = kind;
    if (kind === "none") return;
    const n = isPhone() ? 260 : 520;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    this.wVel = new Float32Array(n * 3);
    const r = new Rng(77);
    const C: Record<string, string[]> = { petals: ["#ffb8d8", "#ffd0e4", "#ff9ac8"], snow: ["#ffffff"], sand: ["#f0d098", "#e8c080"], embers: ["#ffb040", "#ff7020", "#ffe080"], fireflies: ["#e8ff7a", "#c8ff5a"], rain: ["#a8c8ff"], stars: ["#ffffff", "#c8d0ff"], leaves: ["#ff9a3a", "#e8c040", "#d86a2a"], bubbles: ["#c8f8ff", "#ffffff"], aurora: ["#7affc8", "#8ac8ff"], sparks: ["#ffffff", "#ffe8a0", "#ffc8f0"] };
    for (let i = 0; i < n; i++) {
      pos[i * 3] = r.range(-24, 24); pos[i * 3 + 1] = r.range(-10, 18); pos[i * 3 + 2] = r.range(-24, 24);
      _c.set(r.pick(C[kind] ?? ["#ffffff"])); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      const fall = kind === "rain" ? -18 : kind === "snow" ? -1.4 : kind === "petals" || kind === "leaves" ? -1.1 : kind === "embers" || kind === "bubbles" ? 1.2 : kind === "sand" ? -0.3 : 0;
      this.wVel[i * 3] = kind === "sand" ? r.range(3, 6) : r.range(-0.4, 0.4); this.wVel[i * 3 + 1] = fall * r.range(0.7, 1.3); this.wVel[i * 3 + 2] = r.range(-0.4, 0.4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const size = kind === "rain" ? 0.1 : kind === "fireflies" || kind === "sparks" || kind === "embers" ? 0.32 : kind === "stars" ? 0.18 : 0.22;
    const m = new THREE.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, opacity: night ? 0.95 : 0.85, blending: kind === "snow" || kind === "petals" || kind === "leaves" || kind === "sand" ? THREE.NormalBlending : THREE.AdditiveBlending, sizeAttenuation: true });
    this.weather = new THREE.Points(g, m); this.weather.frustumCulled = false;
    this.add(this.weather); this.disposables.push(g, m);
  }

  // ---------------------------------------------------------------- effects
  burst(x: number, y: number, z: number, n: number, col: string, speed = 3, up = 2, size = 0.12, life = 0.7, grav = 9) {
    const max = this.partMesh.instanceMatrix.count;
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= max) this.parts.shift();
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.6);
      this.parts.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.5), max: life, s: size * (0.6 + Math.random() * 0.7), col: new THREE.Color(col), grav, spin: Math.random() * 6 });
    }
  }
  ring(x: number, y: number, z: number, col: string, r1 = 2) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(x, y + 0.06, z); m.userData = { t: 0, r1 };
    this.root.add(m); this.rings.push(m);
  }
  fx(kind: string, x: number, y: number, z: number, extra = 0) {
    const W = this.W;
    switch (kind) {
      case "jump": this.burst(x, y + 0.05, z, 4, "#ffffff", 1.6, 0.8, 0.09, 0.4, 3); break;
      case "land": this.burst(x, y + 0.05, z, extra ? 10 : 5, W.turf === "snow" || W.turf === "cloud" ? "#ffffff" : mix(W.top[0], "#ffffff", 0.5), extra ? 3 : 2, 0.7, 0.1, 0.45, 4); this.squash = extra ? 0.26 : 0.16; break;
      case "bounce": this.burst(x, y + 0.2, z, 10, "#ff7ac0", 2.6, 2, 0.11, 0.6, 7); this.ring(x, y, z, "#ff7ac0", 1.6); this.padSquash.set(extra, 0.3); break;
      case "coin": this.burst(x, y, z, 6, "#ffe14a", 1.8, 1.6, 0.08, 0.45, 5); break;
      case "star": this.burst(x, y, z, 18, "#ffe14a", 3.4, 3, 0.13, 0.9, 6); this.ring(x, y - 0.8, z, "#ffd23a", 2.6); break;
      case "heart": this.burst(x, y, z, 12, "#ff6a9a", 2.6, 2.4, 0.12, 0.8, 5); break;
      case "lantern": this.burst(x, y, z, 12, "#ffc060", 2.4, 2.6, 0.12, 0.9, 3); break;
      case "crate": this.burst(x, y, z, 12, "#d89a50", 3, 3, 0.14, 0.7, 10); break;
      case "check": this.burst(x, y + 1.2, z, 22, W.accent, 3.2, 4, 0.12, 1.1, 7); this.burst(x, y + 1.2, z, 10, "#ffffff", 2.6, 3.4, 0.1, 1, 7); break;
      case "respawn": for (let i = 0; i < 3; i++) this.burst(x, y + 0.3 + i * 0.4, z, 6, "#ffffff", 1.2, 1.5, 0.1, 0.7, -1); this.ring(x, y, z, "#ffffff", 1.8); break;
      case "crumble": this.burst(x, y, z, 10, mix(W.side, "#d8b070", 0.5), 2, 1, 0.14, 0.9, 10); break;
      case "spin": this.burst(x, y + 0.6, z, 10, "#ffe14a", 3, 2.4, 0.1, 0.6, 6); break;
      case "build": this.burst(x, y + 0.5, z, 8, "#f0c070", 2, 1.6, 0.1, 0.5, 8); break;
      case "bonk": this.swooshT = 0.22; break;
      case "ko": this.burst(x, y + 0.5, z, 16, "#8a5aff", 3, 2.6, 0.13, 0.7, 4); this.burst(x, y + 0.5, z, 8, "#ffe14a", 2.4, 2, 0.09, 0.6, 4); break;
      case "hit": this.burst(x, y + 0.5, z, 10, "#ffffff", 2.8, 2, 0.1, 0.5, 6); break;
      case "boom": this.burst(x, y + 1, z, 40, "#ffd23a", 6, 6, 0.18, 1.4, 8); this.burst(x, y + 1, z, 24, "#ffffff", 5, 5, 0.14, 1.2, 8); this.ring(x, y, z, "#ffd23a", 5); break;
      case "portal": this.burst(x, y + 1.3, z, 30, "#ffe14a", 3.5, 3, 0.12, 1.2, 2); this.ring(x, y, z, "#ffe14a", 3.2); break;
      case "slam": this.burst(x, y + 0.2, z, 26, mix(W.side, "#c8b8a0", 0.5), 6, 2, 0.2, 0.9, 10); break;
      case "boulder": this.burst(x, y + 0.3, z, 22, "#8a8a8a", 4.5, 4, 0.2, 0.9, 12); this.ring(x, y, z, "#ffffff", 2.2); break;
      case "lava": this.burst(x, y, z, 20, "#ff7a20", 3, 4, 0.14, 0.8, 8); break;
      case "goal": this.burst(x, y + 1, z, 50, W.accent, 5, 6, 0.15, 1.6, 6); this.burst(x, y + 1, z, 30, "#ffe14a", 4, 5, 0.12, 1.5, 6); break;
    }
  }
  private swooshT = 0;

  // ---------------------------------------------------------------- per frame
  /** a rival right up against the camera, or standing between it and Kubo, is hidden so Kubo is always in view */
  private blocksView(b: { x: number; y: number; z: number }, p: { x: number; y: number; z: number }) {
    const c = this.camera.position;
    const rx = b.x - c.x, ry = b.y + 0.5 - c.y, rz = b.z - c.z;
    if (rx * rx + ry * ry + rz * rz < 2.2 * 2.2) return true;
    const kx = p.x - c.x, ky = p.y + 0.5 - c.y, kz = p.z - c.z, kk = kx * kx + ky * ky + kz * kz;
    const t = (rx * kx + ry * ky + rz * kz) / kk;
    if (t <= 0 || t >= 0.8) return false;
    const dx = rx - kx * t, dy = ry - ky * t, dz = rz - kz * t;
    return dx * dx + dy * dy + dz * dz < 0.6 * 0.6;
  }

  render(sim: Sim, cam: BdCam, eyes: { pos: THREE.Vector3; look: THREE.Vector3; fov: number; roll: number }, dt: number) {
    this.time += dt;
    const t = sim.t, T = this.time, c = sim.c, p = sim.p;
    // camera
    cam.update(dt, eyes, this.camera);
    this.sky.position.copy(this.camera.position);
    if (this.stars) this.stars.position.copy(this.camera.position);
    // the sun's shadow box follows Kubo
    if (this.shadows) {
      this.sun.position.set(p.x + this.sunDir.x * 40, p.y + this.sunDir.y * 40, p.z + this.sunDir.z * 40);
      this.sun.target.position.set(p.x, p.y, p.z);
    } else this.sun.position.copy(this.sunDir).multiplyScalar(60);
    // sea and clouds drift
    if (this.sea) { const mp = (this.sea.material as THREE.MeshBasicMaterial).map; if (mp) { mp.offset.x = T * 0.004; mp.offset.y = T * 0.002; } }
    for (let i = 0; i < this.clouds.length; i++) { const cl = this.clouds[i]; cl.position.x += dt * (0.6 + (i % 5) * 0.15); }
    if (this.beltMat?.map) this.beltMat.map.offset.y = -(t * 2.2) % 1;
    if (this.lavaMat?.map) { this.lavaMat.map.offset.x = T * 0.05; this.lavaMat.map.offset.y = T * 0.03; }
    this.updateBlocks(sim, T);
    this.updateItems(sim, T);
    this.updateMechs(sim, T);
    this.updateChars(sim, dt, T);
    this.updateFx(dt);
    if (this.weather) this.updateWeather(dt);
    if (this.lavaPlane) { this.lavaPlane.visible = sim.lavaY > -1e8; this.lavaPlane.position.y = sim.lavaY; const mp = (this.lavaPlane.material as THREE.MeshBasicMaterial).map; if (mp) { mp.offset.x = T * 0.03; mp.offset.y = T * 0.02; } }
    void c;
    this.renderer.render(this.scene, this.camera);
  }

  private updateBlocks(sim: Sim, T: number) {
    const counts = new Map<string, number>();
    if (this.ghost) this.ghost.count = 0;
    for (const cl of this.dyn) {
      const p = cl.plat;
      let x = cl.x + p.ox, y = p.y - p.th / 2 + p.oy, z = cl.z + p.oz, s = 1;
      let solid = true;
      if (p.blink) {
        solid = p.solid;
        // a flicker just before it goes
        const k = (((sim.t + p.blink.phase) % p.blink.period) + p.blink.period) % p.blink.period;
        if (solid && p.blink.on - k < 0.55) { const f = Math.sin(T * 40) > 0 ? 1 : 0.92; s = f; }
      }
      if (p.kind === "crumble") {
        if (p.crumbT >= 0) { x += (Math.random() - 0.5) * 0.08; z += (Math.random() - 0.5) * 0.08; y += (Math.random() - 0.5) * 0.04; }
        else if (!p.solid) {
          const gone = 3.2 - p.downT; // CRUMBLE_BACK - time left
          if (gone < 1.1) { y -= gone * gone * 5; s = 1 - gone * 0.5; } else solid = false;
          if (p.downT < 0.35) { solid = true; s = 1 - p.downT / 0.35 * 0.8; y = p.y - p.th / 2; }
        }
      }
      if (!solid) {
        if (this.ghost && p.blink) { _m.compose(_p.set(x, y, z), _q.identity(), _s.set(0.98, p.th * 0.98, 0.98)); this.ghost.setMatrixAt(this.ghost.count, _m); _c.set(cl.style === "blinkA" ? "#ff6a8a" : "#6aa0ff"); this.ghost.setColorAt(this.ghost.count, _c); this.ghost.count++; }
        continue;
      }
      const key = `d:${cl.style}`, m = this.meshes.get(key)!;
      const i = counts.get(key) ?? 0; counts.set(key, i + 1);
      _m.compose(_p.set(x, y, z), _q.identity(), _s.set(s, p.th * s, s));
      m.setMatrixAt(i, _m); _c.setScalar(cl.jit); m.setColorAt(i, _c);
    }
    for (const [key, m] of this.meshes) {
      if (!key.startsWith("d:")) continue;
      m.count = counts.get(key) ?? 0;
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (this.ghost) { this.ghost.instanceMatrix.needsUpdate = true; if (this.ghost.instanceColor) this.ghost.instanceColor.needsUpdate = true; }
    // blocks you've laid on a bridge stage
    if (this.bridgeMesh && sim.c.plats.length > this.knownPlats) {
      for (let i = this.knownPlats; i < sim.c.plats.length; i++) {
        const p = sim.c.plats[i];
        if (p.kind !== "bridge" || this.bridgeN >= 400) continue;
        _m.compose(_p.set(p.x0, p.y - 0.5, p.z0), _q.identity(), _s.set(1, 1, 1));
        this.bridgeMesh.setMatrixAt(this.bridgeN, _m); _c.setScalar(0.94 + h3(p.x0, p.y, p.z0) * 0.1); this.bridgeMesh.setColorAt(this.bridgeN, _c);
        this.bridgeN++;
        this.fx("build", p.x0, p.y - 0.5, p.z0);
      }
      this.knownPlats = sim.c.plats.length;
      this.bridgeMesh.count = this.bridgeN;
      this.bridgeMesh.instanceMatrix.needsUpdate = true; if (this.bridgeMesh.instanceColor) this.bridgeMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateItems(sim: Sim, T: number) {
    const items = sim.c.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], v = this.itemView[i];
      const mesh = it.kind === "coin" ? this.coinMesh : it.kind === "star" ? this.starMesh : it.kind === "heart" ? this.heartMesh : it.kind === "lantern" ? this.lanternMesh : this.crateMesh;
      if (!mesh || !v) continue;
      // items ride their platform
      const pl = sim.c.plats[it.plat];
      const ox = pl ? pl.ox : 0, oy = pl ? pl.oy : 0, oz = pl ? pl.oz : 0;
      const hidden = it.taken || (pl && pl.blink && !pl.solid);
      if (hidden) _m.makeScale(0, 0, 0);
      else {
        const bob = it.kind === "crate" ? 0 : Math.sin(T * 2.6 + v.spin) * 0.1;
        const rot = it.kind === "crate" ? 0 : T * (it.kind === "coin" ? 3 : 1.6) + v.spin;
        const sc = it.kind === "lantern" ? 1 + Math.sin(T * 3 + v.spin) * 0.05 : 1;
        _m.compose(_p.set(it.x + ox, it.y + oy + bob, it.z + oz), _q.setFromAxisAngle(UP, rot), _s.setScalar(sc));
      }
      mesh.setMatrixAt(v.idx, _m);
      if (v.beam) { v.beam.visible = !it.taken; v.beam.position.set(it.x + ox, it.y + oy + 13, it.z + oz); (v.beam.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(T * 2 + v.spin) * 0.06; }
      if (v.glow) { v.glow.visible = !hidden; v.glow.position.set(it.x + ox, it.y + oy, it.z + oz); }
    }
    for (const m of [this.coinMesh, this.starMesh, this.heartMesh, this.lanternMesh, this.crateMesh]) if (m) m.instanceMatrix.needsUpdate = true;
  }

  private updateMechs(sim: Sim, T: number) {
    for (const sp of this.spinners) { sp.g.rotation.y = -(sp.s.phase + sp.s.speed * sim.t); }
    if (this.pads) {
      const m = this.pads.mesh;
      for (let i = 0; i < this.pads.cells.length; i++) {
        const cl = this.pads.cells[i];
        let sq = this.padSquash.get(cl.plat) ?? 0;
        if (sq > 0) { sq = Math.max(0, sq - 1 / 60); this.padSquash.set(cl.plat, sq); }
        const k = sq > 0 ? 1 + Math.sin((0.3 - sq) * 30) * sq * 1.2 : 1;
        _m.compose(_p.set(cl.x, cl.y, cl.z), _q.identity(), _s.set(1, k, 1));
        m.setMatrixAt(i, _m);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    for (const f of this.flags) {
      const reached = sim.c.path.indexOf(f.plat) <= sim.checkIdx && sim.respawn.plat === f.plat || f.reached || sim.c.path.indexOf(f.plat) < sim.checkIdx;
      if (reached && !f.reached) { f.reached = true; f.mat.color.set("#5ae05a"); }
      const pos = f.cloth.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const bx = f.base[i * 3]; pos.setZ(i, Math.sin(T * 6 + bx * 4) * 0.08 * bx); }
      pos.needsUpdate = true;
    }
    if (this.portal) {
      const open = sim.def.type === "stars" || sim.def.type === "night" ? sim.portalOpen : true;
      if (open !== this.portal.open) { this.portal.open = open; this.portal.swirl.visible = open; this.portal.ringMat.color.set(open ? "#ffd23a" : "#9a9aa8"); this.portal.ringMat.emissive.set(open ? "#ff9a00" : "#000000"); }
      this.portal.swirl.rotation.z = -T * 2.2;
      this.portal.ring.rotation.z = Math.sin(T * 1.3) * 0.08;
      const s = 1 + Math.sin(T * 3) * 0.04; this.portal.swirl.scale.set(s, s, 1);
    }
    for (let i = 0; i < this.switchesV.length; i++) {
      const v = this.switchesV[i], lit = sim.lit === i, up = sim.switches[i];
      v.mat.color.set(lit ? "#ffe14a" : up ? "#8a8a9a" : "#5ad04a");
      v.m.position.y = sim.c.boss!.switches[i].y + (lit ? 0.22 + Math.sin(T * 8) * 0.03 : up ? 0.2 : 0.1);
      (v.glow.material as THREE.SpriteMaterial).opacity = lit ? 0.55 + Math.sin(T * 6) * 0.2 : 0;
    }
  }

  private blobN = 0;
  private blob(sim: Sim, x: number, y: number, z: number, size: number) {
    if (this.blobN >= 48) return;
    const k = sim.platUnder(x, z, y + 0.05, 30);
    if (k < 0) return;
    const pl = sim.c.plats[k];
    if (pl.blink && !pl.solid) return;
    const gy = pl.y + pl.oy;
    const h = y - gy;
    const s = size * clamp(1 - h * 0.08, 0.45, 1);
    _m.compose(_p.set(x, gy + 0.015, z), _q.identity(), _s.set(s, 1, s));
    this.blobs.setMatrixAt(this.blobN++, _m);
  }
  private placeBody(root: THREE.Object3D, b: Body, yaw?: number) {
    root.position.set(b.x, b.y, b.z);
    const ry = yaw ?? b.yaw;
    const d = ((ry - root.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    root.rotation.y += d * 0.35;
  }
  private updateChars(sim: Sim, dt: number, T: number) {
    this.blobN = 0;
    const p = sim.p, K = this.kubo;
    if (K) {
      const air = p.ground < 0;
      if (this.wasAir && !air && this.lastVy < -4) this.squash = Math.max(this.squash, Math.min(0.28, -this.lastVy * 0.02));
      this.wasAir = air; this.lastVy = p.vy;
      this.squash = Math.max(0, this.squash - dt * 1.6);
      this.placeBody(K.root, p);
      const sp = Math.hypot(p.vx, p.vz);
      poseKubo(K, T, sp, air, p.vy, this.squash);
      // bonk: a lunge and a swish
      if (sim.bonkT > 0) { K.torso.position.z = -Math.sin((sim.bonkT / 0.2) * Math.PI) * 0.18; K.torso.rotation.x = -0.35 * Math.sin((sim.bonkT / 0.2) * Math.PI); }
      K.root.visible = !(sim.dead > 0 && p.y < sim.c.killY + 4) && !(sim.inv > 0 && sim.dead <= 0 && Math.floor(T * 14) % 2 === 0);
      this.kuboPos.set(p.x, p.y, p.z);
      if (K.root.visible) this.blob(sim, p.x, p.y, p.z, 0.95);
    }
    if (this.swooshT > 0) {
      this.swooshT -= dt;
      const m = this.swoosh.material as THREE.MeshBasicMaterial;
      m.opacity = Math.max(0, this.swooshT / 0.22) * 0.9;
      this.swoosh.position.set(p.x - Math.sin(p.yaw) * 0.45, p.y + 0.45, p.z - Math.cos(p.yaw) * 0.45);
      this.swoosh.rotation.set(Math.PI / 2, 0, -p.yaw + Math.PI * 0.05 + (0.22 - this.swooshT) * 8);
    } else (this.swoosh.material as THREE.MeshBasicMaterial).opacity = 0;
    for (let i = 0; i < this.rivals.length; i++) {
      const rv = this.rivals[i], r = sim.racers[i];
      if (!r) continue;
      this.placeBody(rv.k.root, r.b);
      rv.k.root.visible = (r.dead <= 0 || r.b.y > sim.c.killY + 4) && !this.blocksView(r.b, p);
      // a rival right by the camera fades its name tag out first, then steps out of the shot
      (rv.tag.material as THREE.SpriteMaterial).opacity = clamp((this.camera.position.distanceTo(_v.set(r.b.x, r.b.y + 0.6, r.b.z)) - 2.2) / 1.6, 0, 1);
      poseKubo(rv.k, T + i, Math.hypot(r.b.vx, r.b.vz), r.b.ground < 0, r.b.vy, 0);
      if (rv.k.root.visible) this.blob(sim, r.b.x, r.b.y, r.b.z, 0.85);
    }
    for (let i = 0; i < this.glooms.length; i++) {
      const g = this.glooms[i], s = sim.glooms[i];
      if (!s || (!s.alive && s.dying <= 0)) { g.root.visible = false; continue; }
      g.root.visible = true;
      this.placeBody(g.root, s.b, Math.atan2(-(p.x - s.b.x), -(p.z - s.b.z)));
      const wob = 1 + Math.sin(T * 7 + i) * 0.06;
      const k = s.dying > 0 ? Math.max(0.01, s.dying / 0.5) : 1;
      g.root.scale.set(wob * k, (2 - wob) * k, wob * k);
      g.body.rotation.y = Math.sin(T * 3 + i) * 0.2;
      this.blob(sim, s.b.x, s.b.y, s.b.z, 0.9);
    }
    for (let i = 0; i < this.guards.length; i++) {
      const g = this.guards[i], s = sim.guards[i];
      if (!s) continue;
      this.placeBody(g.root, s.b, s.state === "idle" ? undefined : Math.atan2(-(p.x - s.b.x), -(p.z - s.b.z)));
      const ko = s.ko > 0;
      g.body.rotation.x = ko ? -1.4 : s.state === "wind" ? 0.35 : -Math.min(0.25, Math.hypot(s.b.vx, s.b.vz) * 0.05);
      g.body.position.y = ko ? -0.25 : 0;
      for (let k = 0; k < 2; k++) g.parts[k].position.z = Math.sin(T * 12 + k * Math.PI) * 0.1 * Math.min(1, Math.hypot(s.b.vx, s.b.vz) / 3);
      this.blob(sim, s.b.x, s.b.y, s.b.z, 1);
    }
    if (this.raiders.length) {
      let ri = 0, bi = 0;
      for (const r of this.raiders) r.root.visible = false;
      for (const b of this.brutes) b.root.visible = false;
      for (const s of sim.raiders) {
        if (!s.alive && s.ko <= 0) continue;
        const rig = s.brute ? this.brutes[bi++] : this.raiders[ri++];
        if (!rig) continue;
        rig.root.visible = true;
        this.placeBody(rig.root, s.b);
        rig.body.rotation.x = s.ko > 0 ? -1.4 : 0;
        rig.body.position.y = s.ko > 0 ? -0.2 : Math.abs(Math.sin(T * 9 + s.lane)) * 0.06;
        if (s.hitT > 0) rig.body.scale.setScalar(1 + s.hitT * 0.4); else rig.body.scale.setScalar(1);
        for (let k = 0; k < 2; k++) rig.parts[k].position.z = Math.sin(T * 11 + k * Math.PI) * 0.1;
        this.blob(sim, s.b.x, s.b.y, s.b.z, s.brute ? 1.4 : 0.95);
      }
    }
    if (this.golem && sim.golem) {
      const G = sim.golem, R = this.golem;
      // it turns to face Kubo (slowly; it is very heavy)
      const want = Math.atan2(-(p.x - sim.c.boss!.cx), -(p.z - sim.c.boss!.cz)) + G.yaw;
      const dy = ((want - R.root.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      R.root.rotation.y += dy * Math.min(1, dt * (G.state === "windup" ? 3 : 1.4));
      const wind = G.state === "windup" ? Math.min(1, G.t / 0.8) : 0;
      const slam = G.state === "idle" && G.next > 0 ? Math.max(0, 1 - (G.t || 0)) : 0;
      void slam;
      const lift = wind * (G.kind === "toss" ? 2.6 : 2.2);
      R.armL.rotation.x = -lift + Math.sin(T * 1.4) * 0.05; R.armR.rotation.x = -lift + Math.sin(T * 1.4 + 1) * 0.05;
      R.armL.rotation.z = -0.1 - wind * 0.2; R.armR.rotation.z = 0.1 + wind * 0.2;
      R.head.rotation.x = wind * 0.2; R.head.position.y = 4.65 + Math.sin(T * 1.5) * 0.04;
      R.root.position.y = sim.c.boss!.cy + (G.state === "hurt" ? Math.sin(G.t * 30) * 0.05 : 0);
      if (G.state === "hurt") { R.glow.visible = Math.floor(G.t * 10) % 2 === 0; } else R.glow.visible = true;
      if (G.state === "dead") { const k = Math.min(1, G.t / 2.2); R.root.scale.set(1 + k * 0.1, Math.max(0.05, 1 - k), 1 + k * 0.1); R.root.position.y = sim.c.boss!.cy - k * 0.5; }
      else R.root.scale.setScalar(1);
    }
    if (this.beacon) {
      this.beacon.crystal.rotation.y = T * 0.8;
      this.beacon.crystal.position.y = 1.9 + Math.sin(T * 2) * 0.12;
      const k = sim.beaconHp / 3;
      this.beacon.crystal.scale.setScalar(0.6 + 0.4 * k);
      (this.beacon.mat as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 + 0.6 * k;
      this.beacon.g.visible = sim.beaconHp > 0;
    }
    if (this.core) {
      this.core.gem.rotation.y = T * 0.9; this.core.gem.rotation.x = Math.sin(T * 0.7) * 0.3;
      this.core.gem.position.y = 1.7 + Math.sin(T * 2.2) * 0.1;
      const k = sim.coreHp / sim.coreMax;
      (this.core.mat as THREE.MeshStandardMaterial).color.set(k > 0.5 ? "#5af0ff" : k > 0.25 ? "#ffd23a" : "#ff5a5a");
      (this.core.mat as THREE.MeshStandardMaterial).emissive.set(k > 0.5 ? "#2ac8ff" : k > 0.25 ? "#ff9a00" : "#ff2a2a");
    }
    // shockwaves and boulders
    if (sim.golem && sim.c.boss) {
      const B = sim.c.boss;
      while (this.waves.length < sim.waves.length) {
        const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 6, 64), new THREE.MeshBasicMaterial({ color: "#ffb03a", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.rotation.x = Math.PI / 2; this.root.add(m); this.waves.push(m); this.stageObjs.push(m); this.disposables.push(m.geometry, m.material as THREE.Material);
      }
      for (let i = 0; i < this.waves.length; i++) {
        const m = this.waves[i], w = sim.waves[i];
        if (!w) { m.visible = false; continue; }
        m.visible = true; m.position.set(B.cx, w.y + 0.22, B.cz); m.scale.set(w.r, w.r, 3.2);
        (m.material as THREE.MeshBasicMaterial).opacity = clamp(1 - w.r / 14, 0, 0.9);
      }
      const live = sim.boulders.filter((b) => !b.done);
      while (this.boulderMs.length < live.length * 2) {
        const isRock = this.boulderMs.length % 2 === 0;
        const m = isRock ? new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), this.std(null, { color: mix(this.W.side, "#8a8a92", 0.5), rough: 0.9 })) : new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff3a3a", transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
        if (isRock) m.castShadow = this.shadows;
        this.root.add(m); this.boulderMs.push(m); this.stageObjs.push(m); this.disposables.push(m.geometry, m.material as THREE.Material);
      }
      for (let i = 0; i < this.boulderMs.length; i += 2) {
        const b = live[i / 2], rock = this.boulderMs[i], tgt = this.boulderMs[i + 1];
        if (!b) { rock.visible = tgt.visible = false; continue; }
        rock.visible = tgt.visible = true;
        rock.position.set(b.x, b.y, b.z); rock.rotation.set(T * 3, T * 2, 0);
        tgt.position.set(b.tx, b.ty + 0.04, b.tz);
        const k = b.t / b.T; tgt.scale.setScalar(1.2 - k * 0.3); (tgt.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.5 * Math.abs(Math.sin(T * 10));
      }
    }
    this.blobs.count = this.blobN;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  private updateFx(dt: number) {
    let n = 0;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.life -= dt;
      if (q.life <= 0) { this.parts.splice(i, 1); continue; }
      q.vy -= q.grav * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.vx *= 1 - dt * 1.5; q.vz *= 1 - dt * 1.5;
    }
    for (const q of this.parts) {
      const k = Math.min(1, q.life / (q.max * 0.5));
      _m.compose(_p.set(q.x, q.y, q.z), _q.setFromEuler(_e.set(q.spin * q.life, q.spin * 0.7 * q.life, 0)), _s.setScalar(q.s * k));
      this.partMesh.setMatrixAt(n, _m); this.partMesh.setColorAt(n, q.col); n++;
    }
    this.partMesh.count = n;
    this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const m = this.rings[i], u = m.userData as { t: number; r1: number };
      u.t += dt;
      const k = u.t / 0.6;
      if (k >= 1) { this.root.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); this.rings.splice(i, 1); continue; }
      const s = 1 + k * u.r1 * 2; m.scale.set(s, 1, s); (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
  }
  private updateWeather(dt: number) {
    const w = this.weather!, pos = w.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array, v = this.wVel;
    const cx = this.camera.position.x, cy = this.camera.position.y, cz = this.camera.position.z;
    const T = this.time;
    for (let i = 0; i < pos.count; i++) {
      let x = a[i * 3] + v[i * 3] * dt, y = a[i * 3 + 1] + v[i * 3 + 1] * dt, z = a[i * 3 + 2] + v[i * 3 + 2] * dt;
      if (this.wKind === "fireflies" || this.wKind === "sparks" || this.wKind === "aurora") { x += Math.sin(T * 1.3 + i) * dt * 0.6; y += Math.cos(T * 1.1 + i * 0.7) * dt * 0.4; }
      if (this.wKind === "petals" || this.wKind === "leaves") x += Math.sin(T * 2 + i) * dt * 0.8;
      // wrap round the camera
      if (x - cx > 24) x -= 48; else if (x - cx < -24) x += 48;
      if (z - cz > 24) z -= 48; else if (z - cz < -24) z += 48;
      if (y - cy > 18) y -= 28; else if (y - cy < -10) y += 28;
      a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
    }
    pos.needsUpdate = true;
  }

  capture(q = 0.9) { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL("image/jpeg", q); }
  dispose() {
    this.gov.dispose();
    this.clearStage();
    if (this.kubo) { this.kubo.torso.geometry.dispose(); this.kubo.feet[0].geometry.dispose(); this.kubo.tail.geometry.dispose(); }
    this.geoA.dispose(); this.geoB.dispose();
    this.sky.geometry.dispose(); this.skyMat.dispose();
    this.blobs.geometry.dispose(); (this.blobs.material as THREE.Material).dispose();
    this.partMesh.geometry.dispose(); (this.partMesh.material as THREE.Material).dispose();
    this.swoosh.geometry.dispose(); (this.swoosh.material as THREE.Material).dispose();
    this.charMat.dispose(); this.glowMat.dispose();
    this.scene.environment?.dispose();
    disposeArt();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
