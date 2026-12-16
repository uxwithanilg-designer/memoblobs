// Flarepoint Heroes — the 3D renderer. The sky (a gradient dome with a soft sun, stars at night, drifting clouds),
// fog and sunlight per arena with soft shadows baked from the buildings, the arena itself (arena3d.ts), and everything
// that moves: the heroes (running, jumping, aiming where they look, kicking with each shot, reloading, throwing, a rope
// when they grapple), their name tags and health bars, blob shadows, the Flare Point ring and its light column, the
// relic altar and the relics, the cart and its glowing core, the jump pads, the throws in flight, the Warden (walking,
// turning, its core pulsing, a laser sweeping at knee height, shockwave rings, red warning rings and the rockets that
// fall on them) and its drones. Effects: tracers, muzzle flashes, sparks, smoke, blasts, rings and confetti. And your
// own hands and gun in a second scene drawn on top (bobbing, swaying, kicking, aiming down the sights, reloading).
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { ARENAS, type Arena } from "./arenas";
import { buildArena } from "./arena3d";
import { beamTex, blobTex, cloudTex, disposeArt, flashTex, glowTex, labelTex, padTex, ringTex, smokeTex, sparkTex, warnTex, whiteTex, zoneTex } from "./art";
import type { FpCam, Shot } from "./camera";
import { Rng, clamp, hash, mix } from "./core";
import { GUNS, heroById, skinById, type GunId } from "./gear";
import { armsGeo, cartGeo, disposeModels, droneGeo, gunGeo, makeHero, makeWarden, relicGeo, throwGeo, type HeroRig, type WardenRig } from "./models";
import type { Actor, Ev, Sim } from "./sim";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
export const ALLY = "#3aa8ff", RIVAL = "#ff4a3a";

const SKY_VS = /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = /* glsl */ `
uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cLow; uniform vec3 cSun; uniform vec3 sunDir; uniform float night;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(cLow, cMid, smoothstep(0.0, 0.25, h)) : cLow;
  c = mix(c, cTop, smoothstep(0.2, 0.85, h));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += cSun * (pow(s, 900.0) * 2.4 + pow(s, 60.0) * 0.35 + pow(s, 8.0) * 0.14 * (1.0 - night));
  gl_FragColor = vec4(c, 1.0);
}`;

/** what the session tells the renderer about your view this frame */
export interface ViewState {
  fp: boolean; ads: number; gun: GunId; reload: number; swap: number; kick: number; throwT: number; slamT: number;
  swayX: number; swayY: number; speed: number; ground: boolean; scope: boolean; hero: string; skin: string;
  /** name tags and health bars (in play, not on the title screen or in the cinematics) */
  tags: boolean;
}

interface HeroView { rig: HeroRig; tag: THREE.Sprite; tagKey: string; run: number; kick: number; throwT: number; hurtT: number; lastHp: number; seen: boolean; seenT: number; skin: string; rope: THREE.Mesh | null }
/** a pool of camera-facing quads (one draw call): sparks, flashes, smoke */
class Quads {
  readonly mesh: THREE.InstancedMesh;
  private p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s0: number; s1: number; c: THREE.Color; grav: number; drag: number; fade: boolean }[] = [];
  constructor(tex: THREE.Texture, max: number, additive: boolean) {
    const mt = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mt, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, col: string | THREE.Color, grav = 0, drag = 0, fade = true) {
    const max = this.mesh.instanceMatrix.count;
    if (this.p.length >= max) this.p.shift();
    this.p.push({ x, y, z, vx, vy, vz, life, max: life, s0, s1, c: new THREE.Color(col), grav, drag, fade });
  }
  update(dt: number, cam: THREE.Camera) {
    let n = 0;
    _q.copy(cam.quaternion);
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.life -= dt;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.vy -= q.grav * dt;
      const dk = Math.exp(-q.drag * dt); q.vx *= dk; q.vy *= dk; q.vz *= dk;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    }
    for (const q of this.p) {
      const k = 1 - q.life / q.max, s = q.s0 + (q.s1 - q.s0) * k;
      _m.compose(_p.set(q.x, q.y, q.z), _q, _s.set(s, s, s));
      this.mesh.setMatrixAt(n, _m);
      const f = q.fade ? 1 - k * k : 1;
      _c.copy(q.c).multiplyScalar(f);
      this.mesh.setColorAt(n, _c);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.p = []; this.mesh.count = 0; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

export class FpRender {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(74, 1, 0.05, 900);
  private vmScene = new THREE.Scene();
  private vmCam = new THREE.PerspectiveCamera(52, 1, 0.01, 10);
  private gov: FrameGovernor;
  private basePr: number;
  private w = 1; private h = 1;
  private q: Quality;
  private shadows: boolean;
  private root = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#ffffff", "#666666", 1.1);
  private sun = new THREE.DirectionalLight("#ffffff", 1.6);
  private vmHemi = new THREE.HemisphereLight("#ffffff", "#666666", 1.2);
  private vmSun = new THREE.DirectionalLight("#ffffff", 1.4);
  private sunDir = new THREE.Vector3(0.4, 0.6, -0.5);
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points | null = null;
  private clouds: THREE.Sprite[] = [];
  private weather: THREE.Points | null = null; private wKind = "none"; private wVel = new Float32Array(0);
  private stageObjs: THREE.Object3D[] = [];
  private disposables: { dispose(): void }[] = [];
  private charMat: THREE.Material;
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private heroes = new Map<number, HeroView>();
  private drones = new Map<number, THREE.Group>();
  private droneGeo: { body: THREE.BufferGeometry; eye: THREE.BufferGeometry } | null = null;
  private warden: WardenRig | null = null; private wardenWalk = 0; private coreMat: THREE.MeshBasicMaterial | null = null;
  private laser: THREE.Mesh | null = null;
  private warn: THREE.InstancedMesh | null = null; private rockets: THREE.InstancedMesh | null = null;
  private waveMs: THREE.Mesh[] = [];
  private zone: { disc: THREE.Mesh; col: THREE.Mesh; dm: THREE.MeshBasicMaterial; cm: THREE.MeshBasicMaterial } | null = null;
  private altar: { gem: THREE.Mesh; ring: THREE.Mesh; beam: THREE.Mesh; bm: THREE.MeshBasicMaterial } | null = null;
  private cart: { g: THREE.Group; core: THREE.Mesh; cm: THREE.MeshBasicMaterial; beam: THREE.Mesh } | null = null;
  private padMs: { m: THREE.Mesh; glow: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  private relicM: THREE.InstancedMesh | null = null;
  private projMs = new Map<number, THREE.Mesh>();
  private throwGeos = new Map<string, THREE.BufferGeometry>();
  private blobs: THREE.InstancedMesh;
  private bars: THREE.InstancedMesh;
  private sparks: Quads; private smoke: Quads; private flashes: Quads;
  private tracers: THREE.InstancedMesh; private tr: { a: THREE.Vector3; b: THREE.Vector3; life: number; max: number; c: THREE.Color; w: number }[] = [];
  private rings: THREE.InstancedMesh; private rg: { x: number; y: number; z: number; r0: number; r1: number; life: number; max: number; c: THREE.Color }[] = [];
  private cubes: THREE.InstancedMesh; private cb: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s: number; c: THREE.Color; rx: number; ry: number; sp: number }[] = [];
  private glowSprites: THREE.Sprite[] = [];
  // the first-person hands and gun
  private vm: { hold: THREE.Group; gun: THREE.Mesh; armR: THREE.Mesh; armL: THREE.Mesh; flash: THREE.Sprite; item: THREE.Mesh; gunId: GunId | ""; skin: string; flashT: number; bob: number } | null = null;
  private A: Arena = ARENAS[0];
  private night = false;
  private time = 0;
  private shadowFrames = 0;
  private sim: Sim | null = null;

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    this.shadows = shadowsFor(quality);
    this.renderer.shadowMap.enabled = this.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // the buildings don't move: the shadow map is drawn once per stage, not every frame
    this.renderer.shadowMap.autoUpdate = false;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.vmScene.environment = this.scene.environment; pm.dispose(); }
    this.scene.add(this.root, this.hemi, this.sun, this.sun.target);
    this.vmScene.add(this.vmHemi, this.vmSun, this.vmCam);
    this.vmSun.position.set(1, 2, 1);
    if (this.shadows) {
      this.sun.castShadow = true;
      const s = this.sun.shadow; s.mapSize.set(isPhone() ? 1024 : 2048, isPhone() ? 1024 : 2048);
      s.bias = -0.0005; s.normalBias = 0.04; s.radius = 2.5;
    }
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cLow: { value: new THREE.Color() }, cSun: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.6) }, night: { value: 0 } } });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), this.skyMat);
    this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.charMat = quality === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.7 });
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 40);
    this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.renderOrder = 2;
    this.bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: whiteTex(), transparent: true, depthWrite: false, toneMapped: false }), 64);
    this.bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3);
    this.bars.count = 0; this.bars.frustumCulled = false; this.bars.renderOrder = 6;
    const lowP = quality === "low";
    this.sparks = new Quads(sparkTex(), lowP ? 160 : 320, true);
    this.smoke = new Quads(smokeTex(), lowP ? 50 : 100, false);
    this.flashes = new Quads(flashTex(), 40, true);
    this.tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 80);
    this.tracers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(80 * 3), 3);
    this.tracers.count = 0; this.tracers.frustumCulled = false;
    this.rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 24);
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(24 * 3), 3);
    this.rings.count = 0; this.rings.frustumCulled = false;
    const cmax = lowP ? 140 : 260;
    this.cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#ffffff" }), cmax);
    this.cubes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cmax * 3), 3);
    this.cubes.count = 0; this.cubes.frustumCulled = false;
    this.scene.add(this.blobs, this.bars, this.sparks.mesh, this.smoke.mesh, this.flashes.mesh, this.tracers, this.rings, this.cubes);
  }

  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.vmCam.aspect = this.camera.aspect;
    // a narrow portrait screen: a wider lens for the hands so the gun isn't cut off
    this.vmCam.fov = this.camera.aspect < 1 ? 64 : 52;
    this.vmCam.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }

  // ---------------------------------------------------------------- a new stage
  private clearStage() {
    for (const o of this.stageObjs) { this.root.remove(o); this.scene.remove(o); }
    this.stageObjs = [];
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.heroes.clear(); this.drones.clear(); this.projMs.clear();
    this.warden = null; this.laser = null; this.warn = null; this.rockets = null; this.waveMs = []; this.coreMat = null;
    this.zone = null; this.altar = null; this.cart = null; this.padMs = []; this.relicM = null;
    this.clouds = []; this.weather = null; this.stars = null; this.glowSprites = [];
    this.sparks.clear(); this.smoke.clear(); this.flashes.clear(); this.tr = []; this.rg = []; this.cb = [];
  }
  private add<T extends THREE.Object3D>(o: T): T { this.root.add(o); this.stageObjs.push(o); return o; }
  private keep<T extends { dispose(): void }>(d: T): T { this.disposables.push(d); return d; }

  load(sim: Sim) {
    this.clearStage();
    this.sim = sim;
    const def = sim.def, A = ARENAS[def.a], m = sim.m;
    this.A = A;
    const night = (this.night = A.night || def.mutators.includes("night"));
    // ---- sky, light and fog
    const dim = night && !A.night ? 0.42 : 1;
    const sk = night && !A.night ? ["#0a1030", "#1a2a5a", "#3a4a7a"] : A.sky;
    this.skyMat.uniforms.cTop.value.set(sk[0]); this.skyMat.uniforms.cMid.value.set(sk[1]); this.skyMat.uniforms.cLow.value.set(sk[2]);
    this.skyMat.uniforms.cSun.value.set(night && !A.night ? "#c8d8ff" : A.sun).multiplyScalar(night ? 0.5 : 1);
    this.skyMat.uniforms.night.value = night ? 1 : 0;
    const el = (A.sunAt[0] * Math.PI) / 180, az = (A.sunAt[1] * Math.PI) / 180;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    this.skyMat.uniforms.sunDir.value.copy(this.sunDir);
    this.scene.fog = new THREE.Fog(night && !A.night ? "#1a2240" : A.fog, 30, A.fogFar * (night ? 0.8 : 1));
    this.hemi.color.set(A.hemi[0]); this.hemi.groundColor.set(A.hemi[1]); this.hemi.intensity = (this.q === "low" ? 1.45 : 1.05) * dim * (night ? (A.night ? 1.55 : 1.3) : 1);
    this.sun.color.set(night && !A.night ? "#b8c8ff" : A.sun); this.sun.intensity = A.light * dim * (this.q === "low" ? 0.85 : 1);
    this.vmHemi.color.set(A.hemi[0]); this.vmHemi.groundColor.set(A.hemi[1]); this.vmHemi.intensity = 1.1 * Math.max(0.6, dim);
    this.vmSun.color.copy(this.sun.color); this.vmSun.intensity = 1.2 * Math.max(0.6, dim);
    const half = m.half;
    this.sun.position.copy(this.sunDir).multiplyScalar(60);
    this.sun.target.position.set(0, 0, 0);
    if (this.shadows) {
      const C = this.sun.shadow.camera as THREE.OrthographicCamera;
      const R = half + 4;
      C.left = -R; C.right = R; C.top = R; C.bottom = -R; C.near = 1; C.far = 140; C.updateProjectionMatrix();
    }
    // ---- the arena
    const view = buildArena(m, def, A, night, this.q, this.shadows);
    this.add(view.group);
    for (const d of view.disposables) this.keep(d);
    if (night) for (const p of view.lights) { const s = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffd890", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); s.position.copy(p); s.scale.set(1.6, 1.6, 1); this.add(s); this.glowSprites.push(s); }
    // ---- clouds and stars
    if (!night) {
      const r = new Rng(hash(def.seed, 5));
      for (let i = 0; i < 10; i++) {
        const s = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: cloudTex(), color: mix("#ffffff", A.sky[2], 0.25), transparent: true, depthWrite: false, opacity: 0.9, fog: false })));
        const a = r.range(0, 6.28), d = r.range(90, 180);
        s.position.set(Math.cos(a) * d, r.range(40, 75), Math.sin(a) * d); s.scale.set(r.range(40, 70), r.range(16, 26), 1);
        this.add(s); this.clouds.push(s);
      }
    } else {
      const n = 900, pos = new Float32Array(n * 3), r = new Rng(3);
      for (let i = 0; i < n; i++) { const u = r.range(0.05, 1), a = r.range(0, 6.283), rr = 420; const y = u, c = Math.sqrt(1 - y * y); pos[i * 3] = Math.cos(a) * c * rr; pos[i * 3 + 1] = y * rr; pos[i * 3 + 2] = Math.sin(a) * c * rr; }
      const g = this.keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(g, this.keep(new THREE.PointsMaterial({ size: 1.6, color: "#ffffff", fog: false, sizeAttenuation: false, transparent: true, opacity: 0.85 })));
      this.stars.frustumCulled = false; this.add(this.stars);
    }
    this.buildWeather(A.weather, night);
    // ---- objectives
    const accent = A.accent;
    if (sim.mode === "point") {
      const dm = this.keep(new THREE.MeshBasicMaterial({ map: zoneTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffffff", toneMapped: false }));
      const disc = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(m.zone.r * 2.2, m.zone.r * 2.2).rotateX(-Math.PI / 2)), dm);
      disc.position.set(m.zone.x, 0.03, m.zone.z); disc.renderOrder = 3; this.add(disc);
      const cm = this.keep(new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: "#ffffff", toneMapped: false }));
      const col = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(m.zone.r, m.zone.r, 7, 40, 1, true)), cm);
      col.position.set(m.zone.x, 3.5, m.zone.z); this.add(col);
      this.zone = { disc, col, dm, cm };
    }
    if (sim.mode === "relic") {
      const gem = new THREE.Mesh(this.keep(new THREE.OctahedronGeometry(0.55, 0)), this.keep(new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })));
      gem.scale.set(1, 1.5, 1); gem.position.set(m.altar.x, 2.2, m.altar.z); this.add(gem);
      const ring = new THREE.Mesh(this.keep(new THREE.TorusGeometry(0.95, 0.06, 8, 40)), this.keep(new THREE.MeshBasicMaterial({ color: "#ffcf3a", toneMapped: false })));
      ring.position.copy(gem.position); this.add(ring);
      const bm = this.keep(new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: accent, toneMapped: false }));
      const beam = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(m.altar.r, m.altar.r, 6, 32, 1, true)), bm);
      beam.position.set(m.altar.x, 3.3, m.altar.z); this.add(beam);
      const disc = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(m.altar.r * 2.3, m.altar.r * 2.3).rotateX(-Math.PI / 2)), this.keep(new THREE.MeshBasicMaterial({ map: zoneTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: accent, toneMapped: false })));
      disc.position.set(m.altar.x, 0.33, m.altar.z); this.add(disc);
      this.altar = { gem, ring, beam, bm };
      this.relicM = new THREE.InstancedMesh(this.keep(relicGeo()), this.glowMat, 48); this.relicM.count = 0; this.relicM.frustumCulled = false; this.add(this.relicM);
    }
    if (sim.mode === "cart" || sim.mode === "hold") {
      const ours = sim.mode === "cart";
      const cg = cartGeo(ours ? ALLY : RIVAL);
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.keep(cg.body), this.charMat); body.castShadow = false;
      const cm = this.keep(new THREE.MeshBasicMaterial({ color: ours ? ALLY : RIVAL, toneMapped: false }));
      const core = new THREE.Mesh(this.keep(cg.core), cm);
      g.add(body, core);
      const beam = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(3.6, 3.6, 0.6, 40, 1, true)), this.keep(new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: ours ? ALLY : RIVAL, opacity: 0.5, toneMapped: false })));
      beam.position.y = 0.3; g.add(beam);
      this.add(g);
      this.cart = { g, core, cm, beam };
    }
    // jump pads
    for (const p of m.pads) {
      const mat = this.keep(new THREE.MeshBasicMaterial({ map: padTex(), transparent: true, color: accent, toneMapped: false }));
      const pm = new THREE.Mesh(this.keep(new THREE.CircleGeometry(0.62, 24).rotateX(-Math.PI / 2)), mat);
      pm.position.set(p.x, 0.05, p.z); pm.rotation.y = Math.atan2(-(p.tx - p.x), -(p.tz - p.z)); this.add(pm);
      const glow = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 24, 1, true)), this.keep(new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: accent, toneMapped: false })));
      glow.position.set(p.x, 0.7, p.z); this.add(glow);
      this.padMs.push({ m: pm, glow, mat });
    }
    // ---- the Warden
    if (sim.boss) {
      this.coreMat = this.keep(new THREE.MeshBasicMaterial({ color: "#ffb03a", toneMapped: false }));
      this.warden = makeWarden(mix("#6a7080", A.accent, 0.15), this.charMat, this.glowMat, this.coreMat);
      this.warden.root.traverse((o) => { if ((o as THREE.Mesh).geometry) this.disposables.push((o as THREE.Mesh).geometry); });
      this.add(this.warden.root);
      this.laser = new THREE.Mesh(this.keep(new THREE.BoxGeometry(0.16, 0.16, 1).translate(0, 0, -0.5)), this.keep(new THREE.MeshBasicMaterial({ color: "#ff3a2a", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
      this.laser.visible = false; this.add(this.laser);
      this.warn = new THREE.InstancedMesh(this.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), this.keep(new THREE.MeshBasicMaterial({ map: warnTex(), transparent: true, depthWrite: false, toneMapped: false })), 40);
      this.warn.count = 0; this.warn.frustumCulled = false; this.warn.renderOrder = 3; this.add(this.warn);
      const rk = new THREE.ConeGeometry(0.16, 0.8, 8).rotateX(Math.PI);
      this.rockets = new THREE.InstancedMesh(this.keep(rk), this.keep(new THREE.MeshBasicMaterial({ color: "#ffb03a", toneMapped: false })), 40);
      this.rockets.count = 0; this.rockets.frustumCulled = false; this.add(this.rockets);
      for (let i = 0; i < 3; i++) {
        const w = new THREE.Mesh(this.keep(new THREE.TorusGeometry(1, 0.12, 6, 64).rotateX(Math.PI / 2)), this.keep(new THREE.MeshBasicMaterial({ color: "#ffb03a", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
        w.visible = false; this.add(w); this.waveMs.push(w);
      }
      this.droneGeo = this.droneGeo ?? droneGeo();
    }
    // ---- the heroes
    for (const a of sim.actors) if (a.kind === "hero") this.heroView(a);
    // ---- shadows: draw the map once (a couple of frames, so it's there once things are placed)
    this.shadowFrames = 2;
  }

  private heroView(a: Actor): HeroView {
    const sim = this.sim!;
    const skin = skinById(a.me ? a.skin : a.skin === a.hero ? a.hero : a.skin);
    const ally = !sim.ffa && a.team === sim.me.team;
    const rig = makeHero(a.hero, skin, ally ? ALLY : RIVAL, this.charMat, this.glowMat);
    rig.root.traverse((o) => { if ((o as THREE.Mesh).geometry) this.disposables.push((o as THREE.Mesh).geometry); });
    for (const g of [rig.armL, rig.armR]) g.rotation.order = "YXZ";
    rig.root.scale.setScalar(a.size);
    this.add(rig.root);
    const tagKey = `${a.name}:${ally ? 1 : 0}`;
    const tag = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: labelTex(a.name, ally ? ALLY : RIVAL), transparent: true, depthWrite: false, depthTest: ally || a.me, fog: false })));
    tag.scale.set(1.4, 0.35, 1); tag.renderOrder = 8;
    this.add(tag);
    const v: HeroView = { rig, tag, tagKey, run: 0, kick: 0, throwT: 0, hurtT: 9, lastHp: a.hp, seen: false, seenT: 0, skin: skin.id, rope: null };
    this.heroes.set(a.id, v);
    return v;
  }
  /** rebuild someone's look (a new hero or skin picked on the title screen) */
  refreshHero(a: Actor) {
    const v = this.heroes.get(a.id);
    if (v) { this.root.remove(v.rig.root); this.root.remove(v.tag); if (v.rope) this.root.remove(v.rope); this.heroes.delete(a.id); }
    this.heroView(a);
  }
  private setGun(v: HeroView, id: GunId) {
    if (v.rig.gunId === id) return;
    v.rig.gun.clear();
    const m = new THREE.Mesh(gunGeo(id), this.charMat);
    m.scale.setScalar(1.05);
    v.rig.gun.add(m);
    v.rig.gunId = id;
  }

  // ---------------------------------------------------------------- weather
  private buildWeather(kind: string, night: boolean) {
    this.wKind = kind;
    if (kind === "none") return;
    const n = isPhone() ? 240 : 480;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    this.wVel = new Float32Array(n * 3);
    const r = new Rng(77);
    const C: Record<string, string[]> = { petals: ["#ffb8d8", "#ffd0e4", "#ff9ac8"], snow: ["#ffffff"], dust: ["#f0d098", "#e8c080"], embers: ["#ffb040", "#ff7020", "#ffe080"], fireflies: ["#e8ff7a", "#c8ff5a"], rain: ["#a8c8ff"], leaves: ["#ff9a3a", "#e8c040", "#d86a2a"], sparks: ["#ffffff", "#ffe8a0", "#a8f0ff"], spores: ["#c8ff9a", "#a8e8ff"] };
    for (let i = 0; i < n; i++) {
      pos[i * 3] = r.range(-24, 24); pos[i * 3 + 1] = r.range(-4, 16); pos[i * 3 + 2] = r.range(-24, 24);
      _c.set(r.pick(C[kind] ?? ["#ffffff"])); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      const fall = kind === "rain" ? -16 : kind === "snow" ? -1.3 : kind === "petals" || kind === "leaves" ? -1 : kind === "embers" || kind === "spores" ? 0.9 : kind === "dust" ? -0.2 : 0;
      this.wVel[i * 3] = kind === "dust" ? r.range(2.5, 5) : r.range(-0.4, 0.4); this.wVel[i * 3 + 1] = fall * r.range(0.7, 1.3); this.wVel[i * 3 + 2] = r.range(-0.4, 0.4);
    }
    const g = this.keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const size = kind === "rain" ? 0.09 : kind === "fireflies" || kind === "sparks" || kind === "embers" ? 0.26 : 0.18;
    const m = this.keep(new THREE.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, opacity: night ? 0.95 : 0.8, blending: kind === "snow" || kind === "petals" || kind === "leaves" || kind === "dust" ? THREE.NormalBlending : THREE.AdditiveBlending }));
    this.weather = new THREE.Points(g, m); this.weather.frustumCulled = false;
    this.add(this.weather);
  }
  private updateWeather(dt: number) {
    const w = this.weather!, pos = w.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array, v = this.wVel;
    const cx = this.camera.position.x, cy = this.camera.position.y, cz = this.camera.position.z, T = this.time;
    for (let i = 0; i < pos.count; i++) {
      let x = a[i * 3] + v[i * 3] * dt, y = a[i * 3 + 1] + v[i * 3 + 1] * dt, z = a[i * 3 + 2] + v[i * 3 + 2] * dt;
      if (this.wKind === "fireflies" || this.wKind === "sparks" || this.wKind === "spores") { x += Math.sin(T * 1.3 + i) * dt * 0.6; y += Math.cos(T * 1.1 + i * 0.7) * dt * 0.4; }
      if (this.wKind === "petals" || this.wKind === "leaves") x += Math.sin(T * 2 + i) * dt * 0.8;
      if (x - cx > 24) x -= 48; else if (x - cx < -24) x += 48;
      if (z - cz > 24) z -= 48; else if (z - cz < -24) z += 48;
      if (y - cy > 16) y -= 20; else if (y - cy < -4) y += 20;
      a[i * 3] = x; a[i * 3 + 1] = y; a[i * 3 + 2] = z;
    }
    pos.needsUpdate = true;
  }

  // ---------------------------------------------------------------- effects
  burst(x: number, y: number, z: number, n: number, col: string, speed = 4, up = 2, size = 0.12, life = 0.7, grav = 9) {
    const max = this.cubes.instanceMatrix.count;
    for (let i = 0; i < n; i++) {
      if (this.cb.length >= max) this.cb.shift();
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.8);
      this.cb.push({ x, y, z, vx: Math.cos(a) * s, vy: up * (0.5 + Math.random()), vz: Math.sin(a) * s, life: life * (0.6 + Math.random() * 0.6), max: life, s: size * (0.6 + Math.random() * 0.8), c: new THREE.Color(col), rx: Math.random() * 6, ry: Math.random() * 6, sp: (Math.random() - 0.5) * 14 });
      this.cb[this.cb.length - 1].life = Math.min(this.cb[this.cb.length - 1].life, life * 1.2);
      void grav;
    }
  }
  sparkle(x: number, y: number, z: number, n: number, col: string, speed = 4, size = 0.22, life = 0.45, grav = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = speed * (0.3 + Math.random() * 0.9), c = Math.sqrt(1 - b * b);
      this.sparks.add(x, y, z, Math.cos(a) * c * s, b * s + speed * 0.2, Math.sin(a) * c * s, life * (0.5 + Math.random() * 0.7), size, size * 0.3, col, grav, 2.5);
    }
  }
  puff(x: number, y: number, z: number, n: number, col: string, size = 0.8, life = 0.9, rise = 0.6) {
    for (let i = 0; i < n; i++) this.smoke.add(x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.6, rise * (0.5 + Math.random()), (Math.random() - 0.5) * 1.6, life * (0.7 + Math.random() * 0.6), size * 0.6, size * 1.8, col, 0, 1.6, false);
  }
  ring(x: number, y: number, z: number, r0: number, r1: number, col: string, life = 0.5) {
    if (this.rg.length >= this.rings.instanceMatrix.count) this.rg.shift();
    this.rg.push({ x, y, z, r0, r1, life, max: life, c: new THREE.Color(col) });
  }
  flash(x: number, y: number, z: number, size: number, col = "#ffffff", life = 0.07) { this.flashes.add(x, y, z, 0, 0, 0, life, size, size * 1.3, col, 0, 0, true); }
  tracer(a: THREE.Vector3, b: THREE.Vector3, col: string, w = 0.03, life = 0.07) {
    if (this.tr.length >= this.tracers.instanceMatrix.count) this.tr.shift();
    this.tr.push({ a: a.clone(), b: b.clone(), life, max: life, c: new THREE.Color(col), w });
  }
  blast(x: number, y: number, z: number, r: number, col: string, smokeCol = "#7a7a7a") {
    this.flash(x, y + 0.4, z, r * 2.2, "#ffd890", 0.22);
    this.flash(x, y + 0.8, z, r * 1.4, col, 0.3);
    this.ring(x, y + 0.1, z, 0.4, r * 1.1, col, 0.45);
    this.sparkle(x, y + 0.5, z, 18, "#ffd070", 9, 0.3, 0.6, 9);
    this.burst(x, y + 0.3, z, 14, "#5a4a3a", 6, 6, 0.14, 1, 14);
    this.puff(x, y + 0.4, z, 7, smokeCol, r * 0.5, 1.3, 1.2);
  }

  /** where a hero's gun muzzle is in the world (for tracers and flashes); for you in first person it's by the camera */
  muzzle(a: Actor, out: THREE.Vector3, fp: boolean): THREE.Vector3 {
    if (fp && a.me) {
      return out.set(0.16, -0.13, -0.7).applyMatrix4(this.camera.matrixWorld);
    }
    const v = this.heroes.get(a.id);
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
    const cp = Math.cos(a.pitch), sp = Math.sin(a.pitch);
    const len = a.kind === "drone" ? 0.3 : 0.95;
    void v;
    return out.set(a.x + rx * 0.12 + fx * cp * len, a.y + (a.kind === "drone" ? 0.1 : 1.3 * a.size) + sp * len, a.z + rz * 0.12 + fz * cp * len);
  }

  /** what an event looks like */
  event(e: Ev, fp: boolean) {
    const sim = this.sim;
    if (!sim) return;
    switch (e.k) {
      case "shot": {
        const a = sim.byId(e.a);
        if (!a) break;
        const from = this.muzzle(a, _v, fp);
        const g = GUNS[e.gun];
        const col = e.gun === "sunspark" ? "#ffe060" : a.team === sim.me.team && !sim.ffa ? "#fff0b0" : "#ffd0a0";
        const thick = e.gun === "longshot" ? 0.05 : e.gun === "thunder" ? 0.018 : 0.03;
        this.tracer(from, _v2.set(e.tx, e.ty, e.tz), col, thick, e.gun === "longshot" ? 0.16 : 0.06);
        if (!(fp && a.me)) this.flash(from.x, from.y, from.z, g.pellets > 1 ? 0.7 : 0.5);
        else if (this.vm) this.vm.flashT = 0.06;
        if (e.hit === -1) {
          const d = Math.hypot(e.tx - e.x, e.ty - e.y, e.tz - e.z);
          if (d < g.range - 0.5) { this.sparkle(e.tx, e.ty, e.tz, g.pellets > 1 ? 1 : 3, "#ffe0a0", 3, 0.16, 0.25, 6); if (Math.random() < 0.35) this.puff(e.tx, e.ty, e.tz, 1, "#c8c0b0", 0.25, 0.5, 0.3); }
        }
        const v = this.heroes.get(a.id); if (v) v.kick = 1;
        break;
      }
      case "hit": {
        const v = sim.byId(e.v);
        this.sparkle(e.x, e.y, e.z, e.head ? 10 : 5, e.head ? "#ffd23a" : "#ffffff", e.head ? 5 : 3.5, e.head ? 0.3 : 0.22, 0.35, 5);
        if (v) { const hv = this.heroes.get(v.id); if (hv) hv.hurtT = 0; }
        break;
      }
      case "ko": {
        const v = sim.byId(e.v);
        if (!v) break;
        const skin = skinById(v.skin === v.hero ? v.hero : v.skin);
        const y = e.y + 1;
        this.sparkle(e.x, y, e.z, 26, "#ffffff", 7, 0.36, 0.7, 6);
        this.sparkle(e.x, y, e.z, 16, skin.plate, 6, 0.4, 0.8, 4);
        this.burst(e.x, y, e.z, 22, skin.plate, 5, 5, 0.16, 1.1, 12);
        this.burst(e.x, y, e.z, 12, skin.suit, 4, 4, 0.14, 1.1, 12);
        this.flash(e.x, y, e.z, 2.4, v.kind === "drone" ? "#ff6a3a" : "#ffffff", 0.18);
        this.ring(e.x, e.y + 0.1, e.z, 0.3, 2.4, skin.plate, 0.5);
        this.puff(e.x, y, e.z, 4, "#ffffff", 0.6, 0.8, 0.8);
        break;
      }
      case "spawn": { const a = sim.byId(e.a); if (a) { const c = !sim.ffa && a.team === sim.me.team ? ALLY : RIVAL; this.ring(a.x, a.y + 0.05, a.z, 0.2, 1.6, c, 0.6); this.sparkle(a.x, a.y + 1, a.z, 12, c, 2, 0.25, 0.7, -2); } break; }
      case "land": { const a = sim.byId(e.a); if (a && e.hard && !(fp && a.me)) this.puff(a.x, a.y + 0.1, a.z, 3, "#d8d0c0", 0.4, 0.6, 0.2); break; }
      case "pad": { const a = sim.byId(e.a); if (a) { this.ring(a.x, a.y + 0.06, a.z, 0.3, 1.6, this.A.accent, 0.4); this.sparkle(a.x, a.y + 0.3, a.z, 12, this.A.accent, 3, 0.25, 0.6, -6); } break; }
      case "throw": { const v = this.heroes.get(e.a); if (v) v.throwT = 1; break; }
      case "boom": {
        if (e.kind === "orb") { this.flash(e.x, e.y + 0.3, e.z, e.r * 1.6, "#7ae8ff", 0.25); this.ring(e.x, e.y + 0.1, e.z, 0.3, e.r, "#3ae0ff", 0.5); this.sparkle(e.x, e.y + 0.4, e.z, 26, "#a8f4ff", 8, 0.3, 0.5, 2); }
        else this.blast(e.x, e.y, e.z, e.r, "#ff8a2a");
        break;
      }
      case "slam": { this.ring(e.x, e.y + 0.08, e.z, 0.4, 3.4, "#ffcf7a", 0.45); this.burst(e.x, e.y + 0.2, e.z, 16, this.A.groundCol[1], 6, 6, 0.16, 0.9, 14); this.puff(e.x, e.y + 0.2, e.z, 5, "#d8d0c0", 0.7, 0.9, 0.5); break; }
      case "dash": { const a = sim.byId(e.a); if (a) for (let i = 0; i < 10; i++) this.sparks.add(a.x + (Math.random() - 0.5) * 0.6, a.y + 0.4 + Math.random() * 1.2, a.z + (Math.random() - 0.5) * 0.6, -a.dashX * 6, 0, -a.dashZ * 6, 0.3, 0.3, 0.05, "#7affee", 0, 3); break; }
      case "blink": { const a = sim.byId(e.a); this.flash(e.fx, e.fy + 1, e.fz, 2, "#c08aff", 0.2); this.sparkle(e.fx, e.fy + 1, e.fz, 14, "#c08aff", 4, 0.3, 0.5, 0); if (a) { this.flash(a.x, a.y + 1, a.z, 2, "#c08aff", 0.2); this.ring(a.x, a.y + 0.05, a.z, 0.2, 1.4, "#c08aff", 0.4); } break; }
      case "projhit": { if (e.kind === "star" || e.kind === "hatchet") this.sparkle(e.x, e.y, e.z, 8, "#ffffff", 4, 0.25, 0.35, 6); break; }
      case "stun": { const v = sim.byId(e.v); if (v) this.sparkle(v.x, v.y + 1.9, v.z, 10, "#ffe03a", 1.6, 0.22, 1.2, 0); break; }
      case "slow": { const v = sim.byId(e.v); if (v) this.sparkle(v.x, v.y + 1, v.z, 10, "#7ac8ff", 1.6, 0.22, 0.9, -1); break; }
      case "mark": { const v = sim.byId(e.v); if (v) this.sparkle(v.x, v.y + 2.2, v.z, 8, "#ff4a3a", 1.2, 0.3, 1.2, 0); break; }
      case "relic_drop": this.sparkle(e.x, e.y + 0.8, e.z, 10, this.A.accent, 3, 0.25, 0.6, -2); break;
      case "relic_pick": { const a = sim.byId(e.a); if (a) this.sparkle(a.x, a.y + 1, a.z, 12, this.A.accent, 3, 0.28, 0.6, -3); break; }
      case "relic_bank": { const m = sim.m; this.flash(m.altar.x, 2.2, m.altar.z, 4, this.A.accent, 0.3); this.ring(m.altar.x, 0.4, m.altar.z, 0.5, 4, e.team === (sim.me.team === 0 ? 0 : 1) ? ALLY : RIVAL, 0.6); this.sparkle(m.altar.x, 2.2, m.altar.z, 24, this.A.accent, 6, 0.32, 0.9, -2); break; }
      case "checkpoint": { const p = sim.cartPos(); this.sparkle(p.x, p.y + 2, p.z, 30, "#ffcf3a", 6, 0.35, 0.9, 2); this.ring(p.x, p.y + 0.1, p.z, 0.5, 5, "#ffcf3a", 0.7); break; }
      case "strike": this.blast(e.x, this.sim!.m.top(e.x, e.z), e.z, e.r, "#ff6a2a", "#5a5050"); break;
      case "stomp": this.puff(e.x, 0.2, e.z, 8, "#d8c8b0", 1.2, 1.2, 0.4); break;
      case "boss_hit": this.sparkle(e.x, e.y, e.z, e.weak ? 6 : 3, e.weak ? "#ffb03a" : "#ffffff", 4, e.weak ? 0.36 : 0.22, 0.3, 5); break;
      case "boss_down": { const B = sim.boss!; for (let i = 0; i < 6; i++) this.blast(B.x + (Math.random() - 0.5) * 3, 1 + Math.random() * 4, B.z + (Math.random() - 0.5) * 3, 3, "#ffb03a", "#4a4a4a"); break; }
      case "end": if (e.win) { const a = sim.me; for (const c of ["#ff5a7a", "#ffd23a", "#3ae0ff", "#7ae05a", "#c08aff"]) this.burst(a.x, a.y + 3, a.z, 12, c, 5, 6, 0.12, 2.2, 6); } break;
    }
  }

  /** a point in the world to the screen (0..1), and whether it's in front */
  project(x: number, y: number, z: number): { x: number; y: number; front: boolean } {
    _v.set(x, y, z).project(this.camera);
    return { x: (_v.x + 1) / 2, y: (1 - _v.y) / 2, front: _v.z < 1 };
  }

  // ---------------------------------------------------------------- every frame
  frame(sim: Sim, cam: FpCam, eyes: Shot, dt: number, alpha: number, vs: ViewState) {
    this.time += dt;
    const T = this.time;
    cam.update(dt, eyes, this.camera);
    this.camera.updateMatrixWorld();
    const cx = this.camera.position.x, cy = this.camera.position.y, cz = this.camera.position.z;
    this.sky.position.copy(this.camera.position);
    if (this.stars) this.stars.position.copy(this.camera.position);
    if (this.shadows && this.shadowFrames > 0) { this.shadowFrames--; this.renderer.shadowMap.needsUpdate = true; }
    for (let i = 0; i < this.clouds.length; i++) { const c = this.clouds[i]; c.position.x += dt * (0.8 + (i % 4) * 0.2); if (c.position.x > 200) c.position.x -= 400; }
    if (this.weather) this.updateWeather(dt);
    const lerpA = (a: Actor) => [a.px + (a.x - a.px) * alpha, a.py + (a.y - a.py) * alpha, a.pz + (a.z - a.pz) * alpha] as const;
    const inFp = vs.fp && !cam.busy;

    // ---- heroes
    let nb = 0, nbar = 0;
    const me = sim.me;
    for (const a of sim.actors) {
      if (a.kind !== "hero") continue;
      const v = this.heroes.get(a.id) ?? this.heroView(a);
      const R = v.rig;
      // you, in first person (and while a shot flies through your own head)
      // you (in first person) and anyone squeezed right up against the camera
      const hideMe = a.me ? inFp || Math.hypot(a.x - cx, a.y + 1.4 - cy, a.z - cz) < 1.5 : Math.hypot(a.x - cx, a.z - cz) < 0.85 && cy > a.y - 0.2 && cy < a.y + 2.2;
      R.root.visible = a.alive && !hideMe;
      v.tag.visible = false;
      if (v.rope) v.rope.visible = false;
      if (!a.alive) continue;
      const [x, y, z] = lerpA(a);
      R.root.position.set(x, y, z);
      R.root.rotation.y = a.yaw;
      this.setGun(v, a.guns[a.slot]);
      // the pose
      const sp = Math.hypot(a.vx, a.vz);
      v.run += dt * sp * 1.55;
      const run = Math.min(1, sp / 5.5), air = !a.ground && a.grapT <= 0;
      const sw = Math.sin(v.run) * run * 0.85;
      R.legL.rotation.x = air ? -0.55 : sw; R.legR.rotation.x = air ? 0.35 : -sw;
      R.hips.position.y = 0.92 + Math.abs(Math.cos(v.run)) * 0.05 * run;
      const p = a.pitch;
      R.torso.rotation.set(p * 0.3 - run * 0.08, 0, Math.sin(v.run) * 0.04 * run);
      R.head.rotation.x = p * 0.5;
      v.kick = Math.max(0, v.kick - dt * 10);
      v.throwT = Math.max(0, v.throwT - dt * 2.6);
      const reload = a.reloadT > 0 ? 1 : 0;
      R.armR.rotation.set(1.3 + p * 0.7 - reload * 0.4, 0.22, 0);
      R.armL.rotation.set(1.2 + p * 0.7 - reload * 0.8 + (v.throwT > 0 ? Math.sin((1 - v.throwT) * Math.PI) * 1.4 : 0), -0.55, 0);
      R.gun.position.set(0.1, 0.3 - reload * 0.12, -0.36 + v.kick * 0.07);
      R.gun.rotation.set(p * 0.7 + v.kick * 0.15 - reload * 0.5, 0, reload * 0.4);
      if (R.scarf) R.scarf.rotation.x = 0.4 + Math.sin(T * 9 + a.id) * 0.12 + run * 0.6;
      // a hurt flash: the lights go white for a moment
      v.hurtT += dt;
      // the grapple rope
      if (a.grapT > 0) {
        if (!v.rope) { v.rope = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.02, 0.02, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2)), this.keep(new THREE.MeshBasicMaterial({ color: "#d8c8a0" }))); this.add(v.rope); }
        v.rope.visible = !hideMe;
        const from = _v.set(x, y + 1.2, z), to = _v2.set(a.gx, a.gy, a.gz);
        v.rope.position.copy(from); v.rope.lookAt(to); v.rope.scale.set(1, 1, from.distanceTo(to));
      }
      if (hideMe) continue;
      // blob shadow
      const gy = sim.m.groundAt(x, z, 0.3);
      if (nb < this.blobs.instanceMatrix.count && y - gy < 6) {
        const s = (0.9 - Math.min(0.5, (y - gy) * 0.1)) * a.size;
        _m.compose(_p.set(x, gy + 0.02, z), _q.identity(), _s.set(s, 1, s));
        this.blobs.setMatrixAt(nb++, _m);
      }
      // name tag (rivals only when you can see them, or when marked), health bar when hurt
      const ally = !sim.ffa && a.team === me.team;
      const d = Math.hypot(x - cx, y + 2 - cy, z - cz);
      if (!a.me && vs.tags) {
        v.seenT -= dt;
        if (v.seenT <= 0) { v.seenT = 0.15; v.seen = ally || a.markT > 0 || sim.m.sees(cx, cy, cz, x, y + 1.6, z); }
        if (v.seen && d < 60) {
          v.tag.visible = true;
          const k = Math.max(1, d / 12);
          v.tag.position.set(x, y + 2.15 * a.size + 0.08 * k, z);
          v.tag.scale.set(1.25 * k, 0.31 * k, 1);
          (v.tag.material as THREE.SpriteMaterial).depthTest = !(ally || a.markT > 0);
          if (a.hp < a.maxHp && nbar + 2 <= this.bars.instanceMatrix.count && d < 40) {
            const w = 0.9 * k, hgt = 0.09 * k, f = clamp(a.hp / a.maxHp, 0, 1);
            const by = y + 1.96 * a.size + 0.04 * k;
            _q.copy(this.camera.quaternion);
            _m.compose(_p.set(x, by, z), _q, _s.set(w + 0.04 * k, hgt + 0.04 * k, 1)); this.bars.setMatrixAt(nbar, _m); this.bars.setColorAt(nbar++, _c.set("#101018"));
            const right = _v.set(1, 0, 0).applyQuaternion(_q);
            _m.compose(_p.set(x - right.x * (w * (1 - f)) / 2, by - right.y * (w * (1 - f)) / 2, z - right.z * (w * (1 - f)) / 2).addScaledVector(_v2.set(0, 0, 0), 0), _q, _s.set(w * f, hgt, 1));
            // nudge the fill just towards the camera so it sits on the background
            _p.addScaledVector(_v2.set(cx - x, cy - by, cz - z).normalize(), 0.01); _m.setPosition(_p);
            this.bars.setMatrixAt(nbar, _m); this.bars.setColorAt(nbar++, _c.set(ally ? ALLY : f > 0.5 ? "#5aff7a" : f > 0.25 ? "#ffd23a" : "#ff4a3a"));
          }
        }
      }
    }
    // drones
    for (const a of sim.actors) {
      if (a.kind !== "drone") continue;
      let g = this.drones.get(a.id);
      if (!g && this.droneGeo && a.alive) {
        g = new THREE.Group();
        g.add(new THREE.Mesh(this.droneGeo.body, this.charMat), new THREE.Mesh(this.droneGeo.eye, this.glowMat));
        this.add(g); this.drones.set(a.id, g);
      }
      if (!g) continue;
      g.visible = a.alive && !a.gone;
      if (!g.visible) continue;
      const [x, y, z] = lerpA(a);
      g.position.set(x, y + Math.sin(T * 3 + a.id) * 0.08, z); g.rotation.set(Math.sin(T * 2 + a.id) * 0.08, a.yaw, 0);
      g.scale.setScalar(a.size * 1.4);
    }
    this.blobs.count = nb; this.blobs.instanceMatrix.needsUpdate = true;
    this.bars.count = nbar; this.bars.instanceMatrix.needsUpdate = true; if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;

    // ---- objectives
    if (this.zone) {
      const c = sim.zoneWho === 2 ? "#ffd23a" : sim.zoneWho === -1 ? "#ffffff" : sim.zoneWho === (me.team === 0 ? 0 : 1) ? ALLY : RIVAL;
      this.zone.dm.color.lerp(_c.set(c), Math.min(1, dt * 6)); this.zone.cm.color.copy(this.zone.dm.color);
      this.zone.disc.rotation.y = T * 0.15;
      this.zone.cm.opacity = 0.55 + Math.sin(T * 3) * 0.12;
    }
    if (this.altar) { this.altar.gem.rotation.y = T * 1.2; this.altar.gem.position.y = 2.2 + Math.sin(T * 2) * 0.15; this.altar.ring.rotation.x = T * 0.9; this.altar.ring.rotation.y = T * 0.6; this.altar.bm.opacity = 0.5 + Math.sin(T * 2.4) * 0.15; }
    if (this.relicM) {
      let n = 0;
      for (const r of sim.relics) { if (n >= 48) break; _q.setFromAxisAngle(UP, T * 2 + r.id); _m.compose(_p.set(r.x, r.y + 0.2 + Math.sin(T * 3 + r.id) * 0.12, r.z), _q, _s.set(1, 1, 1)); this.relicM.setMatrixAt(n++, _m); }
      // carried relics bob over the carrier's head
      for (const a of sim.actors) if (a.alive && a.carry > 0 && n < 48 && !(a.me && inFp)) { const [x, y, z] = lerpA(a); _q.setFromAxisAngle(UP, T * 3); _m.compose(_p.set(x, y + 2.5 * a.size, z), _q, _s.set(0.8, 0.8, 0.8)); this.relicM.setMatrixAt(n++, _m); }
      this.relicM.count = n; this.relicM.instanceMatrix.needsUpdate = true;
    }
    if (this.cart) {
      const p = sim.cartPos();
      this.cart.g.position.set(p.x, p.y, p.z); this.cart.g.rotation.y = p.yaw;
      this.cart.core.rotation.y = T * (sim.cartState === "move" ? 3 : 0.6);
      this.cart.cm.color.set(sim.cartState === "contest" ? "#ffd23a" : sim.mode === "cart" ? ALLY : RIVAL);
      (this.cart.beam.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(T * 4) * 0.12;
    }
    for (const p of this.padMs) { (p.glow.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(T * 5) * 0.2; p.mat.color.set(this.A.accent).multiplyScalar(0.8 + Math.sin(T * 6) * 0.2); }
    for (const s of this.glowSprites) { const k = 1.5 + Math.sin(T * 3 + s.position.x) * 0.1; s.scale.set(k, k, 1); }

    // ---- throws in flight
    const live = new Set<number>();
    for (const pj of sim.projs) {
      live.add(pj.id);
      let mm = this.projMs.get(pj.id);
      if (!mm) {
        let g = this.throwGeos.get(pj.kind);
        if (!g) { g = throwGeo(pj.kind === "bolt" ? "orb" : pj.kind); this.throwGeos.set(pj.kind, g); }
        mm = new THREE.Mesh(g, pj.kind === "orb" ? this.glowMat : this.charMat);
        this.add(mm); this.projMs.set(pj.id, mm);
      }
      mm.position.set(pj.x, pj.y, pj.z);
      // a throw leaving your own hand never fills the lens
      const near = Math.hypot(pj.x - cx, pj.y - cy, pj.z - cz);
      mm.scale.setScalar(clamp((near - 0.7) / 1.3, 0, 1));
      mm.visible = near > 0.75;
      if (pj.kind === "star") mm.rotation.set(0, T * 30, 0);
      else if (pj.kind === "hatchet") { mm.rotation.set(-T * 18, Math.atan2(pj.vx, pj.vz), 0, "YXZ"); }
      else mm.rotation.set(T * 4, T * 3, 0);
      if (Math.random() < 0.5) this.sparks.add(pj.x, pj.y, pj.z, 0, 0, 0, 0.25, pj.kind === "orb" ? 0.4 : 0.2, 0.05, pj.kind === "orb" ? "#3ae0ff" : pj.kind === "jar" ? "#ffb03a" : "#ffffff");
    }
    for (const [id, mm] of this.projMs) if (!live.has(id)) { this.root.remove(mm); this.projMs.delete(id); }

    // ---- the Warden
    if (this.warden && sim.boss) {
      const B = sim.boss, W = this.warden;
      W.root.visible = !B.down;
      W.root.position.set(B.x, 0, B.z); W.root.rotation.y = B.yaw;
      const walking = B.act === "walk";
      this.wardenWalk += dt * (walking ? 2.4 : 0.5);
      const s = Math.sin(this.wardenWalk) * (walking ? 0.35 : 0.05);
      W.legL.rotation.x = s; W.legR.rotation.x = -s;
      W.hips.position.y = 3.2 + Math.abs(Math.cos(this.wardenWalk)) * 0.15;
      const charge = B.act === "stomp" ? Math.max(0, 1 - B.actT / 1.6) : 0;
      W.torso.rotation.x = -charge * 0.25 + (B.act === "laser" ? 0.15 : 0);
      W.armL.rotation.x = B.act === "barrage" ? -0.9 : 0.2 * Math.sin(this.wardenWalk);
      W.armR.rotation.x = B.act === "barrage" ? -0.9 : -0.2 * Math.sin(this.wardenWalk);
      W.head.rotation.y = B.act === "laser" ? (B.laserFrom + (B.laserTo - B.laserFrom) * B.laser) - B.yaw - Math.PI : 0;
      const hurt = B.hurtT > 0 ? 1 : 0;
      this.coreMat!.color.set(hurt ? "#ffffff" : B.phase === 3 ? "#ff3a2a" : B.phase === 2 ? "#ff7a2a" : "#ffb03a");
      W.core.scale.setScalar(1 + Math.sin(T * 6) * 0.06 + hurt * 0.15);
      // the laser
      if (this.laser) {
        const on = B.act === "laser" && B.laser > 0 && B.laser < 1;
        this.laser.visible = on || (B.act === "laser" && B.actT > 2.6);
        if (this.laser.visible) {
          const ang = B.act === "laser" && B.laser > 0 ? B.laserFrom + (B.laserTo - B.laserFrom) * B.laser : B.laserFrom;
          this.laser.position.set(B.x, 0.5, B.z); this.laser.rotation.set(0, ang, 0); this.laser.scale.set(on ? 1.6 : 0.3, on ? 1.6 : 0.3, 30);
          if (on && Math.random() < 0.6) { const L = 4 + Math.random() * 24; this.sparks.add(B.x - Math.sin(ang) * L, 0.5, B.z - Math.cos(ang) * L, 0, 1, 0, 0.3, 0.4, 0.1, "#ff5a3a"); }
        }
      }
      // red warning rings, and rockets falling on them
      if (this.warn && this.rockets) {
        let n = 0, nr = 0;
        for (const st of sim.strikes) {
          const gy = sim.m.top(st.x, st.z);
          const pulse = 1 + Math.sin(T * 12) * 0.04;
          _m.compose(_p.set(st.x, gy + 0.05, st.z), _q.identity(), _s.set(st.r * 2 * pulse, 1, st.r * 2 * pulse));
          this.warn.setMatrixAt(n++, _m);
          if (st.t < 0.6) { _m.compose(_p.set(st.x, gy + st.t * 30, st.z), _q.identity(), _s.set(1, 1, 1)); this.rockets.setMatrixAt(nr++, _m); }
        }
        this.warn.count = n; this.warn.instanceMatrix.needsUpdate = true;
        this.rockets.count = nr; this.rockets.instanceMatrix.needsUpdate = true;
      }
      this.waveMs.forEach((w, i) => { const wv = sim.waves[i]; w.visible = !!wv; if (wv) { w.position.set(B.x, 0.35, B.z); w.scale.set(wv.r, 1.5, wv.r); (w.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - wv.r / wv.max); } });
    }

    // ---- effects
    this.sparks.update(dt, this.camera); this.smoke.update(dt, this.camera); this.flashes.update(dt, this.camera);
    this.updateTracers(dt); this.updateRings(dt); this.updateCubes(dt);

    // ---- draw
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    // ---- your hands and gun on top
    if (inFp && me.alive && !vs.scope) {
      this.updateVm(dt, vs);
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCam);
    }
  }

  private updateTracers(dt: number) {
    let n = 0;
    for (let i = this.tr.length - 1; i >= 0; i--) { this.tr[i].life -= dt; if (this.tr[i].life <= 0) this.tr.splice(i, 1); }
    for (const t of this.tr) {
      const k = t.life / t.max;
      // the bright bit travels from the gun to where it hit
      const head = 1 - k;
      const a = _v.copy(t.a).lerp(t.b, Math.max(0, head - 0.5)), b = _v2.copy(t.a).lerp(t.b, Math.min(1, head + 0.5));
      const L = a.distanceTo(b);
      if (L < 0.01) continue;
      _m.lookAt(a, b, UP); _q.setFromRotationMatrix(_m);
      _m.compose(a, _q, _s.set(t.w, t.w, L));
      this.tracers.setMatrixAt(n, _m);
      this.tracers.setColorAt(n++, _c.copy(t.c).multiplyScalar(0.4 + k * 0.8));
    }
    this.tracers.count = n; this.tracers.instanceMatrix.needsUpdate = true; if (this.tracers.instanceColor) this.tracers.instanceColor.needsUpdate = true;
  }
  private updateRings(dt: number) {
    let n = 0;
    for (let i = this.rg.length - 1; i >= 0; i--) { this.rg[i].life -= dt; if (this.rg[i].life <= 0) this.rg.splice(i, 1); }
    for (const r of this.rg) {
      const k = 1 - r.life / r.max, s = (r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k))) * 2;
      _m.compose(_p.set(r.x, r.y, r.z), _q.identity(), _s.set(s, 1, s));
      this.rings.setMatrixAt(n, _m); this.rings.setColorAt(n++, _c.copy(r.c).multiplyScalar(1 - k));
    }
    this.rings.count = n; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }
  private updateCubes(dt: number) {
    let n = 0;
    const m = this.sim?.m;
    for (let i = this.cb.length - 1; i >= 0; i--) {
      const c = this.cb[i];
      c.life -= dt;
      if (c.life <= 0) { this.cb.splice(i, 1); continue; }
      c.vy -= 14 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      const gy = m ? m.top(c.x, c.z) : 0;
      if (c.y < gy + c.s / 2 && gy < 40) { c.y = gy + c.s / 2; c.vy *= -0.35; c.vx *= 0.6; c.vz *= 0.6; c.sp *= 0.6; }
      c.rx += c.sp * dt; c.ry += c.sp * dt * 0.7;
    }
    const kx = this.camera.position.x, ky = this.camera.position.y, kz = this.camera.position.z;
    for (const c of this.cb) {
      const near = Math.hypot(c.x - kx, c.y - ky, c.z - kz);
      const s = c.s * Math.min(1, c.life / (c.max * 0.3)) * Math.min(1, Math.max(0, (near - 0.5) / 1.2));
      _q.setFromEuler(new THREE.Euler(c.rx, c.ry, 0));
      _m.compose(_p.set(c.x, c.y, c.z), _q, _s.set(s, s, s));
      this.cubes.setMatrixAt(n, _m); this.cubes.setColorAt(n++, c.c);
    }
    this.cubes.count = n; this.cubes.instanceMatrix.needsUpdate = true; if (this.cubes.instanceColor) this.cubes.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- your hands and gun
  private buildVm(vs: ViewState) {
    const skin = skinById(vs.skin);
    if (this.vm && this.vm.skin === vs.skin && this.vm.gunId === vs.gun) return;
    if (this.vm) { this.vmCam.remove(this.vm.hold); this.vm.armR.geometry.dispose(); this.vm.armL.geometry.dispose(); }
    const hold = new THREE.Group();
    const gun = new THREE.Mesh(gunGeo(vs.gun), this.charMat);
    const arms = armsGeo(skin, vs.hero as never);
    const armR = new THREE.Mesh(arms.right, this.charMat), armL = new THREE.Mesh(arms.left, this.charMat);
    armR.position.set(0.0, -0.08, 0.05); armR.rotation.set(0.25, -0.1, 0.2);
    const G = GUNS[vs.gun];
    const fore = vs.gun === "cannon" || vs.gun === "sunspark" ? -0.02 : vs.gun === "hornet" ? -0.16 : vs.gun === "thunder" ? -0.36 : -0.32;
    armL.position.set(-0.04, -0.04, fore); armL.rotation.set(0.35, 0.75, -0.25);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex(), color: G.id === "sunspark" ? "#fff0a0" : "#ffd890", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    const muz = vs.gun === "longshot" ? -0.92 : vs.gun === "thunder" ? -0.64 : vs.gun === "brute" ? -0.74 : vs.gun === "ranger" ? -0.73 : vs.gun === "striker" ? -0.57 : vs.gun === "hornet" ? -0.36 : -0.35;
    flash.position.set(0, 0.05, muz); flash.scale.set(0.3, 0.3, 1); flash.visible = false;
    const item = new THREE.Mesh(throwGeo(vs.hero === "brix" ? "jar" : vs.hero === "sora" ? "star" : vs.hero === "rook" ? "hatchet" : "orb"), vs.hero === "nova" ? this.glowMat : this.charMat);
    item.visible = false;
    hold.add(gun, armR, armL, flash);
    this.vmCam.add(hold, item);
    this.vm = { hold, gun, armR, armL, flash, item, gunId: vs.gun, skin: vs.skin, flashT: this.vm?.flashT ?? 0, bob: this.vm?.bob ?? 0 };
  }
  private updateVm(dt: number, vs: ViewState) {
    this.buildVm(vs);
    const v = this.vm!;
    const ads = vs.ads;
    v.bob += dt * (vs.ground ? 7 + vs.speed * 0.9 : 0) * (vs.speed > 0.5 ? 1 : 0);
    const run = vs.ground ? Math.min(1, vs.speed / 6) * (1 - ads * 0.85) : 0;
    const bx = Math.cos(v.bob) * 0.012 * run, by = -Math.abs(Math.sin(v.bob)) * 0.016 * run;
    const sight = vs.gun === "longshot" ? 0.13 : vs.gun === "thunder" ? 0.075 : vs.gun === "cannon" || vs.gun === "sunspark" ? 0.085 : 0.11;
    // hip: down and to the right; aimed: the sights on the middle of the screen
    const hx = 0.2, hy = -0.2, hz = -0.43, ax = 0, ay = -sight, az = -0.32;
    const reload = vs.reload, swap = vs.swap, throwK = vs.throwT, slam = vs.slamT;
    const drop = Math.sin(Math.min(1, reload) * Math.PI) * 0.12 + swap * 0.3 + slam * 0.15;
    v.hold.position.set(hx + (ax - hx) * ads + bx - vs.swayX * 0.02, hy + (ay - hy) * ads + by - drop + vs.swayY * 0.015, hz + (az - hz) * ads + vs.kick * 0.06);
    v.hold.rotation.set(vs.kick * 0.09 - Math.sin(Math.min(1, reload) * Math.PI) * 0.5 - slam * 0.4, -vs.swayX * 0.03 + (1 - ads) * 0.04, Math.sin(Math.min(1, reload) * Math.PI) * 0.6 + vs.swayX * 0.04);
    v.armL.visible = throwK <= 0;
    // the throw: the item swings from low left out across the screen
    v.item.visible = throwK > 0;
    if (throwK > 0) { const k = 1 - throwK; v.item.position.set(-0.22 + k * 0.2, -0.2 + Math.sin(k * Math.PI) * 0.22, -0.35 - k * 0.6); v.item.rotation.set(k * 8, k * 4, 0); }
    v.flashT -= dt;
    v.flash.visible = v.flashT > 0;
    if (v.flash.visible) { const s = 0.22 + Math.random() * 0.14; v.flash.scale.set(s, s, 1); v.flash.material.rotation = Math.random() * 6; }
  }

  capture(q = 0.9) { this.renderer.clear(); this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL("image/jpeg", q); }
  dispose() {
    this.gov.dispose();
    this.clearStage();
    if (this.vm) { this.vm.armR.geometry.dispose(); this.vm.armL.geometry.dispose(); (this.vm.flash.material as THREE.Material).dispose(); }
    for (const g of this.throwGeos.values()) g.dispose();
    if (this.droneGeo) { this.droneGeo.body.dispose(); this.droneGeo.eye.dispose(); }
    this.sky.geometry.dispose(); this.skyMat.dispose();
    for (const o of [this.blobs, this.bars, this.tracers, this.rings, this.cubes]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.sparks.dispose(); this.smoke.dispose(); this.flashes.dispose();
    this.charMat.dispose(); this.glowMat.dispose();
    this.scene.environment?.dispose();
    disposeModels();
    disposeArt();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
export { heroById };
