// Codefall Racer — the 3D renderer. A black data world under a dim gradient sky: towers covered in falling code (a
// shader writes the glyph columns, so thousands of them cost one draw), streams of glyphs raining through the air
// near the road, a curtain of code far away, a glowing grid floor deep below and each world's landmark on the
// horizon. The road is built in 40 m pieces that hang up in the rain and fall into place ahead of you: a near-black
// top with a faint grid, neon lane dashes, big glowing rails (red warning edges where there are none), deleted
// holes with hot outlines, ramps, ring tunnel arches, uplink gates and the finish. On it: data shards, boost pad
// chevrons, code blocks that drop from the sky onto red target squares, firewalls with a moving gap, laser fences,
// data pillars, drones, road tiles that flicker and fall away, the light bikes with their glowing light trails, the
// Sentinel boss, sparks and derez cubes, floating text and speed streaks. Neon is built from bright unlit cores plus
// soft additive halos, so it reads as glowing on phones too; desktops add real bloom.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { bannerTex, disposeArt, glowTex, glyphAtlas, hexTex, padTex, stripTex, targetTex, textCanvas } from "./art";
import { bikeGeo, sentinelGeo, type Skin } from "./bikes";
import type { CfCam } from "./camera";
import { Rng, clamp, hash, mix, shade } from "./core";
import { TRAIL_N, droneU, gapC, laserSide, laserWarn, type Race, type Rider } from "./race";
import { DS, TILE_DELAY, frameAt, type Frame, type Hole, type TObj, type Track } from "./track";
import { WORLDS, type World } from "./worlds";

const CH = 40;
const AHEAD = 640, BEHIND = 70, REVEAL = 380, HANG = 46, HAZ_N = 260;
/** a heart shape (for the heart pickups), about 1 m across, in the XY plane */
function heartGeo(): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.5);
  sh.bezierCurveTo(-0.15, -0.32, -0.55, -0.12, -0.55, 0.16);
  sh.bezierCurveTo(-0.55, 0.42, -0.3, 0.52, -0.15, 0.48);
  sh.bezierCurveTo(-0.05, 0.45, 0, 0.36, 0, 0.3);
  sh.bezierCurveTo(0, 0.36, 0.05, 0.45, 0.15, 0.48);
  sh.bezierCurveTo(0.3, 0.52, 0.55, 0.42, 0.55, 0.16);
  sh.bezierCurveTo(0.55, -0.12, 0.15, -0.32, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -0.11);
  return g;
}
const ZONE = 90, Z_AHEAD = 1500, Z_BEHIND = 260;
const DANGER = "#ff2e4a";
const _f: Frame = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, bank: 0, yaw: 0, W: 6, k: 0 };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _r = new THREE.Vector3(), _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _b = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _e = new THREE.Euler();

export function roadPoint(T: Track, s: number, u: number, h: number, out: THREE.Vector3) {
  frameAt(T, s, _f);
  const cb = Math.cos(_f.bank), sb = Math.sin(_f.bank);
  return out.set(_f.x + _f.rx * cb * u - _f.rx * sb * h, _f.y + sb * u + cb * h, _f.z + _f.rz * cb * u - _f.rz * sb * h);
}
export function roadQuat(T: Track, s: number, out: THREE.Quaternion) {
  frameAt(T, s, _f);
  const i = clamp(Math.floor(s / DS), 0, T.n - 2), sl = (T.y[i + 1] - T.y[i]) / DS;
  const cb = Math.cos(_f.bank), sb = Math.sin(_f.bank);
  _r.set(_f.rx * cb, sb, _f.rz * cb);
  _fw.set(_f.fx, sl, _f.fz).normalize();
  _up.crossVectors(_r, _fw).normalize();
  _r.crossVectors(_fw, _up).normalize();
  _b.copy(_fw).negate();
  _m.makeBasis(_r, _up, _b);
  return out.setFromRotationMatrix(_m);
}

// ---------------------------------------------------------------- shaders
const CODE_VS = /* glsl */ `
varying vec2 vCell; varying vec3 vCol; varying float vDepth; varying float vSeed; varying float vTop;
uniform float cell;
void main() {
  vec4 wp = vec4(position, 1.0);
  float sx = 1.0, sy = 1.0, sz = 1.0; vSeed = 0.37;
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  sx = length(instanceMatrix[0].xyz); sy = length(instanceMatrix[1].xyz); sz = length(instanceMatrix[2].xyz);
  vSeed = fract(instanceMatrix[3].x * 0.0137 + instanceMatrix[3].z * 0.0071 + instanceMatrix[3].y * 0.003);
#endif
  vec3 n = abs(normal);
  vec2 dim = n.z > 0.5 ? vec2(sx, sy) : n.x > 0.5 ? vec2(sz, sy) : vec2(sx, sz);
  vCell = uv * dim / cell;
  vTop = step(0.5, n.y);
  vec4 mv = viewMatrix * modelMatrix * wp;
  gl_Position = projectionMatrix * mv;
  vDepth = -mv.z;
#ifdef USE_INSTANCING_COLOR
  vCol = instanceColor;
#else
  vCol = vec3(1.0);
#endif
}`;
const CODE_FS = /* glsl */ `
uniform sampler2D atlas; uniform float time; uniform vec3 cA; uniform vec3 cB; uniform vec3 base; uniform vec3 fogColor;
uniform float fogNear; uniform float fogFar; uniform float bright; uniform float edge;
varying vec2 vCell; varying vec3 vCol; varying float vDepth; varying float vSeed; varying float vTop;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 cl = floor(vCell); vec2 f = fract(vCell);
  float col = cl.x + floor(vSeed * 997.0);
  float sp = 2.5 + h1(col) * 7.0;
  float len = 7.0 + h1(col + 3.7) * 20.0;
  float per = len + 8.0 + h1(col + 9.1) * 30.0;
  float head = h1(col + 1.3) * per - time * sp;
  float d = mod(cl.y - head, per);
  float b = d < len ? pow(1.0 - d / len, 1.7) : 0.0;
  float hd = step(d, 1.0) * step(0.001, b);
  float gi = floor(h2(cl + vec2(floor(time * (0.5 + h1(col + 5.0) * 2.5)), floor(vSeed * 31.0))) * 63.99);
  vec2 g = vec2(mod(gi, 8.0), floor(gi / 8.0));
  vec2 auv = vec2((g.x + 0.1 + f.x * 0.8) / 8.0, 1.0 - (g.y + 0.9 - f.y * 0.8) / 8.0);
  float gl = texture2D(atlas, auv).r;
  vec3 cc = mix(cA, cB, step(0.85, h1(col + 2.2)));
  vec3 c = base + cc * gl * (b * 1.3 + 0.05) * bright + vec3(0.9) * gl * hd * bright;
  // a faint outline round each face
  vec2 e = min(f, 1.0 - f);
  c *= vCol;
  c = mix(c, base * 0.6, vTop);
  c += cc * edge * (1.0 - vTop) * 0.0;
  float fg = smoothstep(fogNear, fogFar, vDepth);
  gl_FragColor = vec4(mix(c, fogColor, fg), 1.0);
}`;
const RAIN_VS = /* glsl */ `
attribute vec4 iRain;
varying vec2 vCell; varying vec4 vR; varying float vDepth;
uniform float cellH;
void main() {
  vec3 c = instanceMatrix[3].xyz;
  float H = length(instanceMatrix[1].xyz), Wd = length(instanceMatrix[0].xyz);
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  vec3 wp = c + right * position.x * Wd + vec3(0.0, (position.y + 0.5) * H, 0.0);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  vCell = vec2(position.x + 0.5, (position.y + 0.5) * H / cellH);
  vR = iRain; vDepth = -mv.z;
}`;
const RAIN_FS = /* glsl */ `
uniform sampler2D atlas; uniform float time; uniform vec3 cA; uniform vec3 cB; uniform float fogFar;
varying vec2 vCell; varying vec4 vR; varying float vDepth;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float row = floor(vCell.y), fy = fract(vCell.y);
  float head = vR.x * 300.0 - time * vR.y;
  float per = vR.z + 18.0 + vR.x * 20.0;
  float d = mod(row - head, per);
  float b = d < vR.z ? pow(1.0 - d / vR.z, 1.5) : 0.0;
  if (b <= 0.0) discard;
  float gi = floor(h2(vec2(row, floor(vR.x * 977.0) + floor(time * (1.0 + vR.x * 3.0)))) * 63.99);
  vec2 g = vec2(mod(gi, 8.0), floor(gi / 8.0));
  vec2 auv = vec2((g.x + 0.1 + vCell.x * 0.8) / 8.0, 1.0 - (g.y + 0.9 - fy * 0.8) / 8.0);
  float gl = texture2D(atlas, auv).r;
  float near = smoothstep(6.0, 20.0, vDepth) * (1.0 - smoothstep(fogFar * 0.5, fogFar, vDepth));
  vec3 cc = mix(cA, cB, step(0.8, vR.x));
  vec3 c = (cc * b + vec3(0.85) * step(d, 1.0)) * gl * vR.w * near;
  gl_FragColor = vec4(c, 1.0);
}`;
const FLOOR_VS = /* glsl */ `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLOOR_FS = /* glsl */ `
uniform vec3 gc; uniform vec3 cam; uniform float flash; varying vec3 vW;
void main() {
  vec2 p = vW.xz / 16.0;
  vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  float dist = length(vW.xz - cam.xz);
  float fade = 1.0 - smoothstep(120.0, 1100.0, dist);
  gl_FragColor = vec4(gc * line * fade * (0.55 + flash) + gc * 0.03 * fade, 1.0);
}`;
const SKY_VS = /* glsl */ `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const SKY_FS = /* glsl */ `
uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform float flash; varying vec3 vD;
void main() {
  float y = vD.y;
  vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, y)) : mix(mid, top * 0.5, smoothstep(0.0, -0.4, y));
  c = mix(c, hor, exp(-abs(y) * 9.0) * 0.85);
  gl_FragColor = vec4(c + vec3(0.55, 0.65, 1.0) * flash, 1.0);
}`;

function codeMaterial(atlas: THREE.Texture, a: string, b: string, base: string, fog: string, near: number, far: number, bright: number, cell: number) {
  return new THREE.ShaderMaterial({
    uniforms: { atlas: { value: atlas }, time: { value: 0 }, cA: { value: new THREE.Color(a) }, cB: { value: new THREE.Color(b) }, base: { value: new THREE.Color(base) }, fogColor: { value: new THREE.Color(fog) }, fogNear: { value: near }, fogFar: { value: far }, bright: { value: bright }, edge: { value: 0 }, cell: { value: cell } },
    vertexShader: CODE_VS, fragmentShader: CODE_FS,
  });
}

// ---------------------------------------------------------------- geometry builders
class Geo {
  pos: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  private n = 0;
  constructor(readonly hasUv: boolean, readonly hasCol: boolean) {}
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, col?: THREE.Color, uv?: number[], col2?: THREE.Color) {
    for (const p of [a, b, c, d]) this.pos.push(p.x, p.y, p.z);
    if (this.hasUv) this.uv.push(...(uv ?? [0, 0, 1, 0, 1, 1, 0, 1]));
    if (this.hasCol) { const k = col ?? _c, k2 = col2 ?? k; this.col.push(k.r, k.g, k.b, k.r, k.g, k.b, k2.r, k2.g, k2.b, k2.r, k2.g, k2.b); }
    const i = this.n; this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); this.n += 4;
  }
  addGeo(g: THREE.BufferGeometry, m: THREE.Matrix4, col: THREE.Color) {
    const P = g.getAttribute("position"), I = g.getIndex();
    const base = this.n;
    for (let i = 0; i < P.count; i++) { _v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m); this.pos.push(_v.x, _v.y, _v.z); if (this.hasUv) this.uv.push(0, 0); if (this.hasCol) this.col.push(col.r, col.g, col.b); }
    if (I) for (let i = 0; i < I.count; i++) this.idx.push(base + I.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    this.n += P.count;
  }
  get empty() { return this.n === 0; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    if (this.hasUv) g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.hasCol) g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

interface Chunk { i: number; g: THREE.Group; wait: number; drop: number; landed: boolean; gone: number }
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; g: number; spin: number }
interface Txt { sp: THREE.Sprite; t: number; follow: boolean; big: boolean; x: number; y: number; z: number; ar: number; slot: number; key?: string }
interface BikeView { root: THREE.Group; body: THREE.Mesh; line: THREE.Mesh; lineMat: THREE.MeshBasicMaterial; glow: THREE.Mesh; shell: THREE.Mesh; trail: THREE.Mesh; tGeo: THREE.BufferGeometry; col: THREE.Color; was: boolean }
interface Bld { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; tint: number }
interface WallV { g: THREE.Group; segs: THREE.Mesh[]; bars: THREE.Mesh[]; o: TObj | null }
interface LaserV { g: THREE.Group; beams: THREE.Mesh[]; glows: THREE.Mesh[]; posts: THREE.Mesh[]; o: TObj | null }

export class CF3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 0.3, 4200);
  readonly q: Quality;
  private gov: FrameGovernor; private basePr = 1;
  private composer: EffectComposer | null = null; private bloom: UnrealBloomPass | null = null;
  private w = 1; private h = 1;
  private W!: World; private R!: World;
  private race!: Race; private T!: Track;
  private time = 0;
  // shared materials
  private atlas!: THREE.Texture;
  private codeTower!: THREE.ShaderMaterial; private codeBlock!: THREE.ShaderMaterial; private codePillar!: THREE.ShaderMaterial;
  private rainMat!: THREE.ShaderMaterial; private curtainMat: THREE.ShaderMaterial | null = null;
  private floorMat!: THREE.ShaderMaterial; private skyMat!: THREE.ShaderMaterial;
  private roadMat!: THREE.MeshBasicMaterial; private lineMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private haloMat!: THREE.MeshBasicMaterial; private padMat!: THREE.MeshBasicMaterial; private padTexR!: THREE.Texture;
  private bikeBody!: THREE.Material;
  // the world
  private root = new THREE.Group();
  private chunks = new Map<number, Chunk>();
  private sky!: THREE.Mesh; private floor!: THREE.Mesh; private curtain: THREE.Mesh | null = null;
  private landmark = new THREE.Group();
  private blds: THREE.InstancedMesh; private zones = new Map<number, Bld[]>(); private bldDirty = true;
  private rain!: THREE.InstancedMesh; private rainP: { x: number; y: number; z: number; h: number }[] = [];
  private weather: THREE.Points | null = null; private wv: Float32Array | null = null;
  // objects
  private bits: THREE.InstancedMesh; private bitGlow: THREE.Points; private bitGlowPos: Float32Array; private bitGlowCol: Float32Array;
  private hazGlow: THREE.Points; private hazPos: Float32Array; private hazCol: Float32Array; private nHaz = 0;
  private blocks: THREE.InstancedMesh; private blockFrames: THREE.InstancedMesh; private targets: THREE.InstancedMesh;
  private pillars: THREE.InstancedMesh; private pillarCaps: THREE.InstancedMesh;
  private drones: THREE.InstancedMesh; private droneRings: THREE.InstancedMesh;
  private mines: THREE.InstancedMesh; private mineRings: THREE.InstancedMesh;
  private viruses: THREE.InstancedMesh; private virusShells: THREE.InstancedMesh;
  private hearts: THREE.InstancedMesh; private turbos: THREE.InstancedMesh; private turboInner: THREE.InstancedMesh;
  private tiles: THREE.InstancedMesh; private tileList: Hole[] = [];
  private walls: WallV[] = []; private lasers: LaserV[] = [];
  private bikes: BikeView[] = [];
  private boss: THREE.Group | null = null; private bossCore!: THREE.Mesh; private bossCoreMat!: THREE.MeshBasicMaterial; private bossGlow!: THREE.Sprite; private bossLines!: THREE.MeshBasicMaterial;
  private wave: THREE.Mesh | null = null;
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private texts: Txt[] = [];
  private streaks: THREE.InstancedMesh; private streakP: { s: number; u: number; h: number; len: number }[] = [];
  private flash = 0; private boltT = 4;
  readonly bikePos = new THREE.Vector3();
  bikeYaw = 0;
  private hemi = new THREE.HemisphereLight("#ffffff", "#000000", 1.2);
  private key = new THREE.DirectionalLight("#ffffff", 1.4);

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
    sc.add(this.root, this.hemi, this.key, this.key.target, this.landmark);
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.bikeBody = quality === "low" ? new THREE.MeshLambertMaterial({ color: "#0d1118" }) : new THREE.MeshStandardMaterial({ color: "#0b0e14", metalness: 0.75, roughness: 0.3, envMapIntensity: 0.9 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    // instanced pools (the materials are set per world)
    this.blds = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), 1100); this.blds.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1100 * 3), 3); this.blds.count = 0; this.blds.frustumCulled = false;
    this.bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 160); this.bits.count = 0; this.bits.frustumCulled = false;
    this.bits.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(160 * 3), 3);
    this.bitGlowPos = new Float32Array(160 * 3); this.bitGlowCol = new Float32Array(160 * 3);
    const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(this.bitGlowPos, 3)); bg.setAttribute("color", new THREE.BufferAttribute(this.bitGlowCol, 3));
    this.bitGlow = new THREE.Points(bg, new THREE.PointsMaterial({ map: glowTex(), size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.bitGlow.frustumCulled = false;
    this.hazPos = new Float32Array(HAZ_N * 3); this.hazCol = new Float32Array(HAZ_N * 3);
    const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.BufferAttribute(this.hazPos, 3)); hg.setAttribute("color", new THREE.BufferAttribute(this.hazCol, 3));
    this.hazGlow = new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex(), size: 4.2, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.hazGlow.frustumCulled = false;
    this.blocks = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), 64); this.blocks.count = 0; this.blocks.frustumCulled = false;
    this.blockFrames = new THREE.InstancedMesh(frameGeo(), new THREE.MeshBasicMaterial({ color: DANGER }), 64); this.blockFrames.count = 0; this.blockFrames.frustumCulled = false;
    this.targets = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: targetTex(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 64);
    this.targets.count = 0; this.targets.frustumCulled = false; this.targets.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3);
    this.pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshBasicMaterial(), 48); this.pillars.count = 0; this.pillars.frustumCulled = false;
    this.pillarCaps = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.07, 4, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 96); this.pillarCaps.count = 0; this.pillarCaps.frustumCulled = false;
    this.drones = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshBasicMaterial({ color: "#ff3a55" }), 32); this.drones.count = 0; this.drones.frustumCulled = false;
    this.droneRings = new THREE.InstancedMesh(new THREE.TorusGeometry(1.05, 0.1, 6, 24), new THREE.MeshBasicMaterial({ color: "#ffd0d8" }), 32); this.droneRings.count = 0; this.droneRings.frustumCulled = false;
    // data mines: a hot red-orange core with spikes, and a warning ring on the road that pulses
    this.mines = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial({ color: "#ff3d1f" }), 64); this.mines.count = 0; this.mines.frustumCulled = false;
    this.mineRings = new THREE.InstancedMesh(new THREE.RingGeometry(0.78, 0.98, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 64); this.mineRings.count = 0; this.mineRings.frustumCulled = false;
    this.mineRings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3);
    // viruses: a violet core inside a spinning wire shell
    this.viruses = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: "#b02cff" }), 24); this.viruses.count = 0; this.viruses.frustumCulled = false;
    this.virusShells = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.0, 1), new THREE.MeshBasicMaterial({ color: "#f2b0ff", wireframe: true }), 24); this.virusShells.count = 0; this.virusShells.frustumCulled = false;
    // hearts to pick up, and turbo rings to fly through
    this.hearts = new THREE.InstancedMesh(heartGeo(), new THREE.MeshBasicMaterial({ color: "#ff4f8b" }), 10); this.hearts.count = 0; this.hearts.frustumCulled = false;
    this.turbos = new THREE.InstancedMesh(new THREE.TorusGeometry(2.25, 0.17, 8, 48), new THREE.MeshBasicMaterial({ color: "#ffe14a" }), 14); this.turbos.count = 0; this.turbos.frustumCulled = false;
    this.turboInner = new THREE.InstancedMesh(new THREE.TorusGeometry(1.85, 0.07, 4, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 14); this.turboInner.count = 0; this.turboInner.frustumCulled = false;
    this.tiles = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), 400); this.tiles.count = 0; this.tiles.frustumCulled = false;
    this.tiles.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3), 3);
    const maxP = quality === "low" ? 320 : 640;
    this.partMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), maxP); this.partMesh.count = 0; this.partMesh.frustumCulled = false;
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxP * 3), 3);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.018, 1), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), 40); this.streaks.count = 0; this.streaks.frustumCulled = false;
    this.root.add(this.blds, this.bits, this.bitGlow, this.hazGlow, this.blocks, this.blockFrames, this.targets, this.pillars, this.pillarCaps, this.drones, this.droneRings, this.mines, this.mineRings, this.viruses, this.virusShells, this.hearts, this.turbos, this.turboInner, this.tiles, this.partMesh, this.streaks);
    // walls and lasers: small pools
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group(); g.visible = false;
      const segs: THREE.Mesh[] = [], bars: THREE.Mesh[] = [];
      for (let k = 0; k < 2; k++) { const mt = new THREE.MeshBasicMaterial({ map: hexTex().clone(), color: "#ff3a55", transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }); mt.map!.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mt); segs.push(m); g.add(m); }
      for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: k % 2 ? "#ffffff" : "#ffb0bc" })); bars.push(m); g.add(m); }
      this.walls.push({ g, segs, bars, o: null }); this.root.add(g);
      const lg = new THREE.Group(); lg.visible = false;
      const beams: THREE.Mesh[] = [], glows: THREE.Mesh[] = [], posts: THREE.Mesh[] = [];
      for (let k = 0; k < 2; k++) {
        const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" })); beams.push(b); lg.add(b);
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: stripTex(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); glows.push(gl); lg.add(gl);
      }
      for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: "#ff5a70" })); posts.push(p); lg.add(p); }
      this.lasers.push({ g: lg, beams, glows, posts, o: null }); this.root.add(lg);
    }
    for (let i = 0; i < 40; i++) this.streakP.push({ s: 0, u: 0, h: 0, len: 0 });
    if (quality === "high" && !isPhone()) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.45, 0.55);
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
  at(s: number, u: number, h: number) { return roadPoint(this.T, s, u, h, new THREE.Vector3()); }

  // ---------------------------------------------------------------- a new race
  private introDrop = false; private intro0 = 0;
  setRace(race: Race, skin: Skin, intro = false) {
    const d = race.def;
    const newWorld = !this.W || this.W !== WORLDS[d.w] || this.R !== WORLDS[d.w2];
    this.race = race; this.T = race.T;
    this.W = WORLDS[d.w]; this.R = WORLDS[d.w2];
    for (const c of this.chunks.values()) this.dropChunk(c);
    this.chunks.clear(); this.zones.clear(); this.bldDirty = true;
    this.tileList = race.T.holes.filter((h) => h.kind === "tile");
    for (const p of this.parts) p.life = 0;
    for (const t of this.texts) { this.root.remove(t.sp); (t.sp.material as THREE.SpriteMaterial).map?.dispose(); t.sp.material.dispose(); }
    this.texts = [];
    if (newWorld) this.buildWorld();
    // bikes
    for (const b of this.bikes) { this.root.remove(b.root, b.trail); b.lineMat.dispose(); b.tGeo.dispose(); (b.trail.material as THREE.Material).dispose(); }
    this.bikes = race.riders.map((rd) => this.makeBike(rd, rd.me ? skin : null));
    // the boss
    if (this.boss) { this.root.remove(this.boss); this.boss = null; }
    if (race.boss) this.makeBoss();
    if (this.wave) { this.root.remove(this.wave); this.wave = null; }
    if (d.type === "collapse") {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), codeMaterial(this.atlas, DANGER, "#ffb0a0", "#140205", this.W.fog, 400, 1800, 1.6, 1.2));
      this.wave = m; this.root.add(m);
    }
    // the road in sight is built now; at a stage start it rains down into place piece by piece
    const s = race.me.s, c0 = Math.max(0, Math.floor((s - BEHIND) / CH)), c1 = Math.floor((s + AHEAD) / CH);
    this.introDrop = intro; this.intro0 = c0;
    for (let i = c0; i <= c1 && i * CH < this.T.len; i++) this.chunks.set(i, this.buildChunk(i));
    this.introDrop = false;
    this.updateZones(s); this.updateZones(s); this.updateZones(s);
  }

  private buildWorld() {
    const W = this.W, R = this.R, q = this.q;
    // tear down the last world's pieces
    for (const o of [this.sky, this.floor, this.curtain, this.rain, this.weather]) if (o) { this.scene.remove(o); this.root.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.landmark.clear();
    this.codeTower?.dispose(); this.codeBlock?.dispose(); this.codePillar?.dispose(); this.roadMat?.dispose(); this.haloMat?.dispose(); this.padMat?.dispose();
    this.atlas = glyphAtlas(R.glyph);
    const far = q === "low" ? 1300 : 1700;
    this.codeTower = codeMaterial(this.atlas, W.code, W.code2, shade(W.body, 0.05), W.fog, 260, far, 1.05, 2.2);
    this.codeBlock = codeMaterial(this.atlas, DANGER, "#ffd0c0", "#1a0306", W.fog, 200, 900, 1.5, 0.5);
    this.codePillar = codeMaterial(this.atlas, DANGER, "#ffd0c0", "#16040a", W.fog, 260, 1100, 1.9, 0.55);
    this.blds.material = this.codeTower; this.blocks.material = this.codeBlock; this.pillars.material = this.codePillar;
    this.scene.fog = new THREE.Fog(W.fog, 120, AHEAD + 40);
    this.scene.background = new THREE.Color(W.sky[0]);
    this.hemi.color.set(mix(R.edge, "#ffffff", 0.5)); this.hemi.groundColor.set(W.sky[0]);
    this.roadMat = new THREE.MeshBasicMaterial({ map: roadTexFor(R.road, R.grid), color: "#ffffff" });
    this.haloMat = new THREE.MeshBasicMaterial({ map: stripTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.padTexR = padTex().clone(); this.padTexR.needsUpdate = true; this.padTexR.wrapS = this.padTexR.wrapT = THREE.RepeatWrapping;
    this.padMat = new THREE.MeshBasicMaterial({ map: this.padTexR, color: R.accent, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    (this.tiles.material as THREE.MeshBasicMaterial).map = tileTex(R.road, R.grid); (this.tiles.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (this.pillarCaps.material as THREE.MeshBasicMaterial).color.set("#ff6a80");
    // sky, floor, far curtain of code
    this.skyMat = new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color(W.sky[0]) }, mid: { value: new THREE.Color(W.sky[1]) }, hor: { value: new THREE.Color(W.sky[2]) }, flash: { value: 0 } }, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3800, 32, 16), this.skyMat); this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.floorMat = new THREE.ShaderMaterial({ uniforms: { gc: { value: new THREE.Color(W.code) }, cam: { value: new THREE.Vector3() }, flash: { value: 0 } }, vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, depthWrite: false });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400).rotateX(-Math.PI / 2), this.floorMat); this.floor.renderOrder = -9; this.scene.add(this.floor);
    if (q !== "low") {
      const cm = new THREE.ShaderMaterial({ uniforms: { atlas: { value: this.atlas }, time: { value: 0 }, cA: { value: new THREE.Color(W.code) }, cB: { value: new THREE.Color(W.code2) }, base: { value: new THREE.Color("#000000") }, fogColor: { value: new THREE.Color("#000000") }, fogNear: { value: 99999 }, fogFar: { value: 100000 }, bright: { value: 0.32 }, edge: { value: 0 }, cell: { value: 9 } }, vertexShader: CODE_VS, fragmentShader: CODE_FS, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      this.curtainMat = cm;
      this.curtain = new THREE.Mesh(new THREE.CylinderGeometry(1900, 1900, 2400, 48, 1, true), cm); this.curtain.renderOrder = -8; this.scene.add(this.curtain);
    } else { this.curtain = null; this.curtainMat = null; }
    // rain columns near the road
    const nRain = q === "low" ? 46 : q === "medium" ? 90 : 140;
    this.rainMat = new THREE.ShaderMaterial({ uniforms: { atlas: { value: this.atlas }, time: { value: 0 }, cA: { value: new THREE.Color(W.code) }, cB: { value: new THREE.Color(W.code2) }, cellH: { value: 0.95 }, fogFar: { value: 260 } }, vertexShader: RAIN_VS, fragmentShader: RAIN_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const rg = new THREE.PlaneGeometry(1, 1);
    const rain = new THREE.InstancedMesh(rg, this.rainMat, nRain);
    const ir = new Float32Array(nRain * 4), rr = new Rng(hash(this.race.def.n, 0x4a1));
    for (let i = 0; i < nRain; i++) { ir[i * 4] = rr.next(); ir[i * 4 + 1] = rr.range(5, 14); ir[i * 4 + 2] = rr.range(6, 22); ir[i * 4 + 3] = rr.range(0.45, 1.0); }
    rg.setAttribute("iRain", new THREE.InstancedBufferAttribute(ir, 4));
    rain.frustumCulled = false; this.rain = rain; this.root.add(rain);
    this.rainP = Array.from({ length: nRain }, () => ({ x: 0, y: -9999, z: 0, h: 30 }));
    // weather
    this.makeWeather();
    this.makeLandmark();
  }

  private makeWeather() {
    const W = this.W, n = this.q === "low" ? 160 : 320;
    if (W.weather === "none" || W.weather === "bolts" || W.weather === "glyphs") { this.weather = null; this.wv = null; return; }
    const pos = new Float32Array(n * 3), rr = new Rng(77);
    for (let i = 0; i < n; i++) { pos[i * 3] = rr.range(-60, 60); pos[i * 3 + 1] = rr.range(-10, 40); pos[i * 3 + 2] = rr.range(-60, 60); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const col = W.weather === "snow" ? "#e8f8ff" : W.weather === "embers" ? "#ff8a3a" : W.weather === "petals" ? "#ffb0e0" : W.weather === "bubbles" ? "#7affe8" : W.weather === "fireflies" ? "#d8ff5a" : W.weather === "dust" ? "#ffcf8a" : W.weather === "pixels" ? "#ff7af0" : W.weather === "drips" ? "#d8ff3a" : W.code;
    const size = W.weather === "bubbles" ? 0.9 : W.weather === "petals" ? 0.7 : W.weather === "fireflies" ? 0.8 : 0.45;
    this.weather = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), color: col, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
    this.weather.frustumCulled = false; this.wv = pos; this.root.add(this.weather);
  }

  private makeLandmark() {
    const W = this.W, T = this.T, g = this.landmark;
    const mid = Math.floor(T.n * 0.5), yaw = T.yaw[mid];
    const add = (o: THREE.Object3D) => { g.add(o); return o; };
    const lineM = (c: string, op = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op, fog: false, depthWrite: op >= 1, blending: op < 1 ? THREE.AdditiveBlending : THREE.NormalBlending });
    const wire = (geo: THREE.BufferGeometry, c: string) => new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: c, fog: false }));
    const glow = (c: string, s: number) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); sp.scale.set(s, s, 1); return sp; };
    switch (W.landmark) {
      case "core": add(wire(new THREE.IcosahedronGeometry(260, 1), W.code)); add(glow(W.code, 900)); add(new THREE.Mesh(new THREE.IcosahedronGeometry(120, 1), lineM(shade(W.code, -0.6)))); break;
      case "sun": { const m = new THREE.Mesh(new THREE.CircleGeometry(420, 48), new THREE.MeshBasicMaterial({ map: sunTex(W.accent, W.code), transparent: true, fog: false, depthWrite: false })); add(m); add(glow(W.accent, 1500)); break; }
      case "moon": add(new THREE.Mesh(new THREE.CircleGeometry(300, 48), lineM(mix(W.code2, "#000000", 0.55)))); add(glow(W.code2, 1100)); break;
      case "spire": for (let k = 0; k < 5; k++) add(new THREE.Mesh(new THREE.TorusGeometry(90 - k * 14, 3, 6, 40), lineM(W.code))).position.y = -200 + k * 90; add(new THREE.Mesh(new THREE.CylinderGeometry(8, 30, 900, 6), lineM(shade(W.body, 0.2)))); add(glow(W.code, 600)).position.y = 260; break;
      case "pyramid": add(wire(new THREE.ConeGeometry(420, 520, 4), W.code)); add(new THREE.Mesh(new THREE.ConeGeometry(410, 510, 4), lineM("#070402"))); add(glow(W.accent, 300)).position.y = 270; break;
      case "ring": { const t = add(new THREE.Mesh(new THREE.TorusGeometry(520, 14, 8, 80), lineM(W.code))); t.rotation.x = 0.4; add(glow(W.code2, 700)); break; }
      case "hole": add(new THREE.Mesh(new THREE.CircleGeometry(240, 48), lineM("#000000"))); { const t = add(new THREE.Mesh(new THREE.RingGeometry(250, 420, 64), lineM(W.accent, 0.6))); t.rotation.x = 0; } add(glow("#ffffff", 400)); break;
      case "prism": add(wire(new THREE.CylinderGeometry(300, 300, 560, 3), "#ffffff")); add(glow("#ff7af0", 700)).position.x = -120; add(glow("#5affd0", 700)).position.x = 120; break;
      case "tree": { const tr = add(wire(new THREE.ConeGeometry(300, 700, 7, 4), W.code)); tr.position.y = 120; add(new THREE.Mesh(new THREE.CylinderGeometry(20, 30, 300, 6), lineM(shade(W.body, 0.3)))).position.y = -300; add(glow(W.code2, 800)); break; }
      case "tower": add(new THREE.Mesh(new THREE.BoxGeometry(160, 900, 160), this.codeTower)); add(glow(W.code, 700)).position.y = 420; break;
      case "eye": add(new THREE.Mesh(new THREE.TorusGeometry(380, 10, 6, 64), lineM(W.code))); add(new THREE.Mesh(new THREE.CircleGeometry(140, 40), lineM(W.accent))); add(new THREE.Mesh(new THREE.CircleGeometry(60, 30), lineM("#000000"))).position.z = 1; add(glow(W.code, 1000)); break;
    }
    g.position.set(T.x[mid] + Math.sin(yaw) * 2400, T.y[mid] + 300, T.z[mid] - Math.cos(yaw) * 2400);
    g.lookAt(T.x[mid], T.y[mid] + 300, T.z[mid]);
    g.traverse((o) => { o.renderOrder = -7; o.frustumCulled = false; });
  }

  private makeBike(rd: Rider, skin: Skin | null): BikeView {
    const frame = skin?.frame ?? (rd.i % 2 ? "blade" : "arrow");
    const geo = bikeGeo(frame);
    const col = new THREE.Color(rd.col);
    const lineMat = new THREE.MeshBasicMaterial({ color: col });
    const root = new THREE.Group();
    const body = new THREE.Mesh(geo.body, this.bikeBody), line = new THREE.Mesh(geo.line, lineMat);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex(), color: col, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = 0.04;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 10).scale(0.8, 0.75, 1.7), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, wireframe: true }));
    shell.position.y = 0.8; shell.visible = false;
    root.add(body, line, glow, shell);
    const n = TRAIL_N + 2;
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    tGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    const uv = new Float32Array(n * 2 * 2); for (let i = 0; i < n; i++) { uv[i * 4] = 0; uv[i * 4 + 1] = i; uv[i * 4 + 2] = 1; uv[i * 4 + 3] = i; }
    tGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const idx: number[] = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    tGeo.setIndex(idx); tGeo.setDrawRange(0, 0);
    const trail = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ map: stripTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    trail.frustumCulled = false;
    this.root.add(root, trail);
    return { root, body, line, lineMat, glow, shell, trail, tGeo, col, was: true };
  }

  private makeBoss() {
    const g = sentinelGeo(), W = this.W;
    const grp = new THREE.Group();
    this.bossLines = new THREE.MeshBasicMaterial({ color: W.accent === W.code ? DANGER : W.accent });
    grp.add(new THREE.Mesh(g.body, this.bikeBody), new THREE.Mesh(g.line, this.bossLines));
    this.bossCoreMat = new THREE.MeshBasicMaterial({ color: DANGER });
    this.bossCore = new THREE.Mesh(new THREE.SphereGeometry(1.1, 18, 12), this.bossCoreMat); this.bossCore.position.z = -0.6;
    this.bossGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: DANGER, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.bossGlow.scale.set(9, 9, 1); this.bossGlow.position.z = -1;
    grp.add(this.bossCore, this.bossGlow);
    this.boss = grp; this.root.add(grp);
  }

  // ---------------------------------------------------------------- road pieces
  private buildChunk(i: number): Chunk {
    const T = this.T, R = this.R, s0 = i * CH, s1 = Math.min(T.len - DS, s0 + CH);
    const g = new THREE.Group();
    const surf = new Geo(true, false), lines = new Geo(false, true), halo = new Geo(true, true), pads = new Geo(true, false);
    const edge = new THREE.Color(R.edge), laneDim = new THREE.Color(R.lane).multiplyScalar(0.62), body = new THREE.Color(R.body), danger = new THREE.Color(DANGER), gridC = new THREE.Color(R.grid);
    const edgeDim = edge.clone().multiplyScalar(0.62), haloE = edge.clone().multiplyScalar(0.5), haloD = danger.clone().multiplyScalar(0.55), black = new THREE.Color(0, 0, 0);
    const holes = T.holes.filter((h) => h.s1 > s0 && h.s0 < s1);
    const staticHole = (s: number, u: number) => holes.some((h) => s > h.s0 && s < h.s1 && u > h.u0 && u < h.u1);
    // rows along s (break at hole ends)
    const rows: number[] = [];
    for (let s = s0; s < s1; s += DS) rows.push(s);
    for (const h of holes) for (const e of [h.s0, h.s1]) if (e > s0 && e < s1) rows.push(e);
    rows.push(s1); rows.sort((a, b) => a - b);
    const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const p = (s: number, f: number, h: number, o: THREE.Vector3) => { frameAt(T, s, _f); return roadPoint(T, s, f * _f.W, h, o); };
    const wAt = (s: number) => { frameAt(T, s, _f); return _f.W; };
    for (let ri = 0; ri < rows.length - 1; ri++) {
      const sa = rows[ri], sb = rows[ri + 1];
      if (sb - sa < 0.05) continue;
      const sm = (sa + sb) / 2, Wm = wAt(sm);
      // across: 10 strips plus the hole edges (as fractions of the width)
      const fr: number[] = [];
      for (let k = 0; k <= 10; k++) fr.push(-1 + k * 0.2);
      for (const h of holes) if (sm > h.s0 && sm < h.s1) for (const e of [h.u0, h.u1]) if (Math.abs(e) < Wm) fr.push(e / Wm);
      fr.sort((a, b) => a - b);
      for (let k = 0; k < fr.length - 1; k++) {
        const fa = fr[k], fb = fr[k + 1];
        if (fb - fa < 0.002) continue;
        if (staticHole(sm, ((fa + fb) / 2) * Wm)) continue;
        const ua = fa * wAt(sa), ub = fb * wAt(sa), uc = fb * wAt(sb), ud = fa * wAt(sb);
        p(sa, fa, 0, P[0]); p(sa, fb, 0, P[1]); p(sb, fb, 0, P[2]); p(sb, fa, 0, P[3]);
        surf.quad(P[0], P[1], P[2], P[3], undefined, [ua / 4, sa / 4, ub / 4, sa / 4, uc / 4, sb / 4, ud / 4, sb / 4]);
      }
      // the rails (or red edges), the body under the road, the lane dashes
      for (const side of [-1, 1]) {
        const ia = Math.round(sa / DS), on = side < 0 ? T.railL[clamp(ia, 0, T.n - 1)] === 1 : T.railR[clamp(ia, 0, T.n - 1)] === 1;
        const edgeHole = holes.some((h) => sm > h.s0 && sm < h.s1 && (side < 0 ? h.u0 <= -Wm + 0.2 : h.u1 >= Wm - 0.2));
        if (edgeHole) continue;
        const f = side;
        if (on) {
          const wa = wAt(sa), wb = wAt(sb), k1 = (wa - 0.05) / wa, k2 = (wa + 0.26) / wa;
          void wb;
          // inner face, top, outer face
          p(sa, f * k1, 0, P[0]); p(sb, f * k1, 0, P[1]); p(sb, f * k1, 0.46, P[2]); p(sa, f * k1, 0.46, P[3]); lines.quad(P[0], P[1], P[2], P[3], edgeDim);
          p(sa, f * k1, 0.46, P[0]); p(sb, f * k1, 0.46, P[1]); p(sb, f * k2, 0.46, P[2]); p(sa, f * k2, 0.46, P[3]); lines.quad(P[0], P[1], P[2], P[3], edge);
          p(sa, f * k2, 0.46, P[0]); p(sb, f * k2, 0.46, P[1]); p(sb, f * k2, -0.3, P[2]); p(sa, f * k2, -0.3, P[3]); lines.quad(P[0], P[1], P[2], P[3], edgeDim);
          // glow on the road and up off the rail
          const g1 = (wa - 2.6) / wa, g2 = (wa + 0.3) / wa;
          p(sa, f * g1, 0.02, P[0]); p(sa, f * g2, 0.02, P[1]); p(sb, f * g2, 0.02, P[2]); p(sb, f * g1, 0.02, P[3]);
          halo.quad(P[0], P[1], P[2], P[3], side < 0 ? black : haloE, [0, 0, 0.5, 0, 0.5, 1, 0, 1], side < 0 ? haloE : black);
          // (a gradient that is brightest at the rail: colour at the rail end, black inside)
          p(sa, f * k2, -0.6, P[0]); p(sa, f * k2, 1.7, P[1]); p(sb, f * k2, 1.7, P[2]); p(sb, f * k2, -0.6, P[3]);
          halo.quad(P[0], P[1], P[2], P[3], haloE.clone().multiplyScalar(0.8), [0, 0, 1, 0, 1, 1, 0, 1]);
        } else {
          const wa = wAt(sa), k1 = (wa - 0.18) / wa;
          p(sa, f * k1, 0.02, P[0]); p(sa, f, 0.02, P[1]); p(sb, f, 0.02, P[2]); p(sb, f * k1, 0.02, P[3]); lines.quad(P[0], P[1], P[2], P[3], danger);
          const g1 = (wa - 1.4) / wa;
          p(sa, f * g1, 0.03, P[0]); p(sa, f * 1.04, 0.03, P[1]); p(sb, f * 1.04, 0.03, P[2]); p(sb, f * g1, 0.03, P[3]); halo.quad(P[0], P[1], P[2], P[3], haloD, [0, 0, 1, 0, 1, 1, 0, 1]);
        }
        // the body: the side face and the line under it
        p(sa, f * 1.0, -0.3, P[0]); p(sb, f * 1.0, -0.3, P[1]); p(sb, f * 1.0, -1.7, P[2]); p(sa, f * 1.0, -1.7, P[3]); lines.quad(P[0], P[1], P[2], P[3], body);
        p(sa, f * 1.0, -1.62, P[0]); p(sb, f * 1.0, -1.62, P[1]); p(sb, f * 1.0, -1.74, P[2]); p(sa, f * 1.0, -1.74, P[3]); lines.quad(P[0], P[1], P[2], P[3], gridC);
      }
      // the bottom of the slab
      p(sa, -1, -1.7, P[0]); p(sa, 1, -1.7, P[1]); p(sb, 1, -1.7, P[2]); p(sb, -1, -1.7, P[3]); lines.quad(P[0], P[3], P[2], P[1], body);
      // lane dashes (3 m on, 3 m off) at a third of the way across
      if (Math.floor(sa / 3) % 2 === 0) for (const f of [-1 / 3, 1 / 3]) {
        if (staticHole(sm, f * Wm)) continue;
        const ww = 0.045 / Wm;
        p(sa, f - ww, 0.015, P[0]); p(sa, f + ww, 0.015, P[1]); p(sb, f + ww, 0.015, P[2]); p(sb, f - ww, 0.015, P[3]); lines.quad(P[0], P[1], P[2], P[3], laneDim);
      }
    }
    // hot outlines round the holes
    for (const h of holes) {
      if (h.kind === "tile") continue;
      const a = Math.max(s0, h.s0), b = Math.min(s1, h.s1);
      for (const u of [h.u0, h.u1]) {
        if (Math.abs(u) >= wAt((a + b) / 2) - 0.05) continue;
        for (let s = a; s < b; s += DS) {
          const e = Math.min(b, s + DS);
          roadPoint(T, s, u - 0.09, 0.03, P[0]); roadPoint(T, s, u + 0.09, 0.03, P[1]); roadPoint(T, e, u + 0.09, 0.03, P[2]); roadPoint(T, e, u - 0.09, 0.03, P[3]); lines.quad(P[0], P[1], P[2], P[3], danger);
          roadPoint(T, s, u - 0.9, 0.04, P[0]); roadPoint(T, s, u + 0.9, 0.04, P[1]); roadPoint(T, e, u + 0.9, 0.04, P[2]); roadPoint(T, e, u - 0.9, 0.04, P[3]); halo.quad(P[0], P[1], P[2], P[3], haloD, [0, 0, 1, 0, 1, 1, 0, 1]);
          roadPoint(T, s, u, 0.03, P[0]); roadPoint(T, s, u, -3.5, P[1]); roadPoint(T, e, u, -3.5, P[2]); roadPoint(T, e, u, 0.03, P[3]); halo.quad(P[0], P[1], P[2], P[3], haloD.clone().multiplyScalar(0.6), [0.5, 0, 1, 0, 1, 1, 0.5, 1]);
        }
      }
      for (const s of [h.s0, h.s1]) {
        if (s < s0 || s > s1) continue;
        const W2 = wAt(s), ua = Math.max(-W2, h.u0), ub = Math.min(W2, h.u1);
        roadPoint(T, s - 0.09, ua, 0.03, P[0]); roadPoint(T, s - 0.09, ub, 0.03, P[1]); roadPoint(T, s + 0.09, ub, 0.03, P[2]); roadPoint(T, s + 0.09, ua, 0.03, P[3]); lines.quad(P[0], P[1], P[2], P[3], danger);
        roadPoint(T, s, ua, 0.03, P[0]); roadPoint(T, s, ub, 0.03, P[1]); roadPoint(T, s, ub, -3.5, P[2]); roadPoint(T, s, ua, -3.5, P[3]); halo.quad(P[0], P[1], P[2], P[3], haloD.clone().multiplyScalar(0.6), [0.5, 0, 0.5, 0, 1, 1, 1, 1]);
      }
    }
    // ramps
    for (const rp of T.ramps) {
      if (rp.s1 < s0 || rp.s0 > s1) continue;
      for (let s = Math.max(s0, rp.s0); s < Math.min(s1, rp.s1); s += DS) {
        const e = Math.min(rp.s1, s + DS), ha = rp.h * (s - rp.s0) / (rp.s1 - rp.s0), hb = rp.h * (e - rp.s0) / (rp.s1 - rp.s0), Wr = wAt(s);
        roadPoint(T, s, -Wr, ha, P[0]); roadPoint(T, s, Wr, ha, P[1]); roadPoint(T, e, Wr, hb, P[2]); roadPoint(T, e, -Wr, hb, P[3]);
        pads.quad(P[0], P[1], P[2], P[3], undefined, [0, s / 4, 4, s / 4, 4, e / 4, 0, e / 4]);
        for (const side of [-1, 1]) { roadPoint(T, s, side * Wr, 0, P[0]); roadPoint(T, e, side * Wr, 0, P[1]); roadPoint(T, e, side * Wr, hb, P[2]); roadPoint(T, s, side * Wr, ha, P[3]); lines.quad(P[0], P[1], P[2], P[3], edgeDim); }
      }
      if (rp.s1 >= s0 && rp.s1 <= s1) { const Wr = wAt(rp.s1); roadPoint(T, rp.s1, -Wr, 0, P[0]); roadPoint(T, rp.s1, Wr, 0, P[1]); roadPoint(T, rp.s1, Wr, rp.h, P[2]); roadPoint(T, rp.s1, -Wr, rp.h, P[3]); lines.quad(P[0], P[1], P[2], P[3], edge); }
    }
    // pads, ring arches, gates and the finish
    const accent = new THREE.Color(R.accent), white = new THREE.Color("#ffffff");
    for (const b of [Math.floor(s0 / 20), Math.floor(s0 / 20) + 1]) for (const oi of T.buckets[b] ?? []) {
      const o = T.objs[oi];
      if (o.s < s0 || o.s >= s1) continue;
      if (o.k === "pad") {
        for (let s = o.s - o.l; s < o.s + o.l; s += DS) {
          const e = Math.min(o.s + o.l, s + DS);
          roadPoint(T, s, o.u - o.w, 0.04, P[0]); roadPoint(T, s, o.u + o.w, 0.04, P[1]); roadPoint(T, e, o.u + o.w, 0.04, P[2]); roadPoint(T, e, o.u - o.w, 0.04, P[3]);
          pads.quad(P[0], P[1], P[2], P[3], undefined, [0, (s - o.s) / 4, 1, (s - o.s) / 4, 1, (e - o.s) / 4, 0, (e - o.s) / 4]);
        }
        for (const sd of [-1, 1]) for (let s = o.s - o.l; s < o.s + o.l; s += DS) { const e = Math.min(o.s + o.l, s + DS); roadPoint(T, s, o.u + sd * o.w - 0.06, 0.05, P[0]); roadPoint(T, s, o.u + sd * o.w + 0.06, 0.05, P[1]); roadPoint(T, e, o.u + sd * o.w + 0.06, 0.05, P[2]); roadPoint(T, e, o.u + sd * o.w - 0.06, 0.05, P[3]); lines.quad(P[0], P[1], P[2], P[3], accent); }
      } else if (o.k === "ring") {
        const Wr = wAt(o.s) + 1.4, segs = 22;
        roadQuat(T, o.s, _q); roadPoint(T, o.s, 0, 0, _v2);
        const ringC = o.c % 4 === 0 ? white : edge;
        for (let k = 0; k < segs; k++) {
          const a0 = (k / segs) * Math.PI, a1 = ((k + 1) / segs) * Math.PI;
          const pt = (a: number, rr: number, o2: THREE.Vector3) => o2.set(Math.cos(a) * rr, Math.sin(a) * rr * 0.82, 0).applyQuaternion(_q).add(_v2);
          pt(a0, Wr - 0.12, P[0]); pt(a1, Wr - 0.12, P[1]); pt(a1, Wr + 0.12, P[2]); pt(a0, Wr + 0.12, P[3]); lines.quad(P[0], P[1], P[2], P[3], ringC);
          pt(a0, Wr - 1.0, P[0]); pt(a1, Wr - 1.0, P[1]); pt(a1, Wr + 1.0, P[2]); pt(a0, Wr + 1.0, P[3]); halo.quad(P[0], P[1], P[2], P[3], ringC.clone().multiplyScalar(0.45), [0, 0, 0, 1, 1, 1, 1, 0]);
        }
      } else if (o.k === "gate") {
        this.frameAt(lines, halo, o.s, wAt(o.s) + 0.6, 6.5, new THREE.Color("#7affff"));
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: bannerTex("UPLINK", "#7affff"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        roadPoint(T, o.s, 0, 7.6, ban.position); roadQuat(T, o.s, ban.quaternion); g.add(ban);
      }
    }
    if (T.finish >= s0 && T.finish < s1) {
      this.frameAt(lines, halo, T.finish, wAt(T.finish) + 0.6, 7.5, white);
      const Wf = wAt(T.finish);
      for (let k = 0; k < 16; k++) for (let j = 0; j < 2; j++) {
        if ((k + j) % 2) continue;
        const ua = -Wf + (k / 16) * Wf * 2, ub = ua + (Wf * 2) / 16, sa = T.finish - 1.2 + j * 1.2, sb = sa + 1.2;
        roadPoint(T, sa, ua, 0.03, P[0]); roadPoint(T, sa, ub, 0.03, P[1]); roadPoint(T, sb, ub, 0.03, P[2]); roadPoint(T, sb, ua, 0.03, P[3]); lines.quad(P[0], P[1], P[2], P[3], white);
      }
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.2), new THREE.MeshBasicMaterial({ map: bannerTex("FINISH", R.edge), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      roadPoint(T, T.finish, 0, 8.8, ban.position); roadQuat(T, T.finish, ban.quaternion); g.add(ban);
    }
    if (!surf.empty) g.add(new THREE.Mesh(surf.build(), this.roadMat));
    if (!lines.empty) g.add(new THREE.Mesh(lines.build(), this.lineMat));
    if (!halo.empty) { const m = new THREE.Mesh(halo.build(), this.haloMat); m.renderOrder = 2; g.add(m); }
    if (!pads.empty) { const m = new THREE.Mesh(pads.build(), this.padMat); m.renderOrder = 1; g.add(m); }
    this.root.add(g);
    const ch: Chunk = { i, g, wait: Infinity, drop: 0, landed: false, gone: 0 };
    if (this.introDrop && i * CH > this.race.me.s + 30) { ch.wait = 0.2 + (i * CH - this.race.me.s) * 0.0028; g.position.y = HANG; }
    else if (this.introDrop) { ch.landed = true; ch.drop = 1; }
    // pieces close to you when they are built (after a respawn, the title screen) are already in place
    else if (i * CH - this.race.me.s < REVEAL * 0.6) { ch.landed = true; ch.drop = 1; }
    else g.position.y = HANG;
    return ch;
  }
  /** a gate frame across the road at s */
  private frameAt(lines: Geo, halo: Geo, s: number, half: number, hgt: number, col: THREE.Color) {
    const T = this.T, P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const hc = col.clone().multiplyScalar(0.45);
    for (const u of [-half, half]) {
      roadPoint(T, s, u - 0.18, 0, P[0]); roadPoint(T, s, u + 0.18, 0, P[1]); roadPoint(T, s, u + 0.18, hgt, P[2]); roadPoint(T, s, u - 0.18, hgt, P[3]); lines.quad(P[0], P[1], P[2], P[3], col);
      roadPoint(T, s, u - 1.0, 0, P[0]); roadPoint(T, s, u + 1.0, 0, P[1]); roadPoint(T, s, u + 1.0, hgt, P[2]); roadPoint(T, s, u - 1.0, hgt, P[3]); halo.quad(P[0], P[1], P[2], P[3], hc, [0, 0, 1, 0, 1, 1, 0, 1]);
    }
    roadPoint(T, s, -half, hgt - 0.18, P[0]); roadPoint(T, s, half, hgt - 0.18, P[1]); roadPoint(T, s, half, hgt + 0.18, P[2]); roadPoint(T, s, -half, hgt + 0.18, P[3]); lines.quad(P[0], P[1], P[2], P[3], col);
    roadPoint(T, s, -half, hgt - 1, P[0]); roadPoint(T, s, half, hgt - 1, P[1]); roadPoint(T, s, half, hgt + 1, P[2]); roadPoint(T, s, -half, hgt + 1, P[3]); halo.quad(P[0], P[3], P[2], P[1], hc, [0, 0, 1, 0, 1, 1, 0, 1]);
  }
  private dropChunk(c: Chunk) {
    this.root.remove(c.g);
    c.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { const m = o as THREE.Mesh; m.geometry.dispose(); const mat = m.material as THREE.MeshBasicMaterial; if (mat !== this.roadMat && mat !== this.lineMat && mat !== this.haloMat && mat !== this.padMat) { mat.map?.dispose?.(); mat.dispose(); } } });
  }

  // ---------------------------------------------------------------- towers along the road
  private zone(z: number): Bld[] {
    const T = this.T, W = this.W, r = new Rng(hash(this.race.def.seed, z, 0xb1d));
    const out: Bld[] = [];
    const per = this.q === "low" ? 3 : 5;
    const sk = W.skyline;
    for (let k = 0; k < per * 2; k++) {
      const s = z * ZONE + r.range(0, ZONE);
      if (s < 0 || s > T.len) continue;
      frameAt(T, s, _f);
      const side = k % 2 ? 1 : -1, lat = _f.W + 24 + Math.pow(r.next(), 1.6) * 260;
      let sx = r.range(10, 34), sz = r.range(10, 34), sy = r.range(40, 220) * (sk === "void" ? 1.6 : sk === "desert" ? 0.5 : sk === "ocean" ? 0.45 : 1);
      if (sk === "jungle" || sk === "storm") { sx *= 0.5; sz *= 0.5; sy *= 1.3; }
      if (sk === "arcade" || sk === "prism") { sx = sz = r.range(12, 22); }
      if (sk === "void" && r.chance(0.6)) continue;
      const x = _f.x + _f.rx * side * lat, zz = _f.z + _f.rz * side * lat;
      // keep clear of the road everywhere nearby
      let ok = true;
      const rad = Math.max(sx, sz) * 0.75 + 16;
      for (let q = Math.max(0, s - 900); q < Math.min(T.len, s + 900); q += 12) {
        const i = Math.floor(q / DS), dx = T.x[i] - x, dz = T.z[i] - zz;
        if (dx * dx + dz * dz < (rad + T.W[i]) ** 2) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({ x, y: _f.y - 90 + sy / 2, z: zz, sx, sy: sy + 90, sz, ry: _f.yaw + r.range(-0.3, 0.3), tint: r.range(0.55, 1.15) });
    }
    return out;
  }
  private updateZones(s: number) {
    const z0 = Math.floor((s - Z_BEHIND) / ZONE), z1 = Math.floor((s + Z_AHEAD) / ZONE);
    let changed = false;
    for (const k of this.zones.keys()) if (k < z0 || k > z1) { this.zones.delete(k); changed = true; }
    let built = 0;
    for (let z = z0; z <= z1 && built < 3; z++) if (!this.zones.has(z)) { this.zones.set(z, this.zone(z)); changed = true; built++; }
    if (!changed && !this.bldDirty) return;
    this.bldDirty = false;
    let n = 0;
    const ic = this.blds.instanceColor!;
    for (const list of this.zones.values()) for (const b of list) {
      if (n >= 1100) break;
      _e.set(0, b.ry, 0); _q.setFromEuler(_e); _s.set(b.sx, b.sy, b.sz); _v.set(b.x, b.y, b.z);
      _m.compose(_v, _q, _s); this.blds.setMatrixAt(n, _m);
      ic.setXYZ(n, b.tint, b.tint, b.tint);
      n++;
    }
    this.blds.count = n; this.blds.instanceMatrix.needsUpdate = true; ic.needsUpdate = true;
  }

  // ---------------------------------------------------------------- effects
  burst(p: THREE.Vector3, color: string, n: number, speed: number, size: number, up = 3, g = 9) {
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
  /** a bike breaking into cubes */
  derez(rd: Rider) {
    const b = this.bikes[rd.i]; if (!b) return;
    const p = b.root.position.clone(); p.y += 0.7;
    this.burst(p, rd.col, 34, 6, 0.24, 4, 6); this.burst(p, "#ffffff", 12, 4, 0.14, 3, 4);
  }
  /** a floating text; one with a key replaces the last one with the same key (P5, P4, P3... shows one at a time) */
  text(p: THREE.Vector3, s: string, color: string, big = false, follow = true, key?: string) {
    if (key) for (let i = this.texts.length - 1; i >= 0; i--) { const o = this.texts[i]; if (o.key !== key) continue; this.root.remove(o.sp); o.sp.material.map?.dispose(); o.sp.material.dispose(); this.texts.splice(i, 1); }
    const cv = textCanvas(s, color, big), ar = cv.width / cv.height;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    sp.renderOrder = 20; sp.scale.set((big ? 1.4 : 1.1) * ar, big ? 1.4 : 1.1, 1);
    sp.position.copy(p); this.root.add(sp);
    // stack over the ones still rising so they never sit on top of each other
    const used = new Set(this.texts.filter((q) => q.follow && q.t < 0.9).map((q) => q.slot));
    let slot = 0; while (used.has(slot) && slot < 4) slot++;
    this.texts.push({ sp, t: 0, follow, big, x: p.x, y: p.y, z: p.z, ar, slot, key });
    if (this.texts.length > 8) { const o = this.texts.shift()!; this.root.remove(o.sp); o.sp.material.map?.dispose(); o.sp.material.dispose(); }
  }
  lightning() { this.flash = 1; }

  // ---------------------------------------------------------------- the frame
  render(race: Race, cam: CfCam, dt: number, look: (p: THREE.Vector3, yaw: number) => void) {
    this.time += dt;
    const T = this.T, me = race.me, t = race.time, tw = this.time % 1000;
    // where you are
    roadPoint(T, me.s, me.u, me.h, this.bikePos);
    frameAt(T, me.s, _f); this.bikeYaw = _f.yaw;
    look(this.bikePos, this.bikeYaw);
    cam.apply(this.camera);
    const cp = this.camera.position;
    // road pieces
    const camS = me.s;
    const c0 = Math.floor((camS - BEHIND) / CH), c1 = Math.floor((camS + AHEAD) / CH);
    for (const [k, c] of this.chunks) if (k < c0 || k > c1) { this.dropChunk(c); this.chunks.delete(k); }
    let built = 0;
    for (let i = Math.max(0, c0); i <= c1 && built < 2; i++) if (!this.chunks.has(i) && i * CH < T.len) { this.chunks.set(i, this.buildChunk(i)); built++; }
    const waveS = race.def.type === "collapse" ? race.wave : -1e9;
    for (const c of this.chunks.values()) {
      if (!c.landed) {
        if (c.wait > 0) {
          c.g.position.y = HANG + Math.sin(this.time * 0.8 + c.i) * 1.5;
          if (c.wait === Infinity) { if (c.i * CH - camS < REVEAL) c.wait = 0; } else c.wait -= dt;
        } else {
          c.drop += dt / 0.85;
          const k = Math.min(1, c.drop), e = 1 - Math.pow(1 - k, 3);
          c.g.position.y = HANG * (1 - e) + Math.sin(k * Math.PI) * 0.6 * (1 - k);
          if (k >= 1) {
            c.landed = true; c.g.position.y = 0;
            if (c.i * CH - camS < 260) this.burst(roadPoint(T, c.i * CH + CH / 2, (Math.random() - 0.5) * 8, 0.3, _v.clone()), this.R.code, 8, 5, 0.18, 4, 6);
          }
        }
      }
      if ((c.i + 1) * CH < waveS) { c.gone += dt; c.g.position.y = -c.gone * c.gone * 14; }
    }
    this.updateZones(camS);
    // shader clocks
    this.codeTower.uniforms.time.value = tw; this.codeBlock.uniforms.time.value = tw; this.codePillar.uniforms.time.value = tw; this.rainMat.uniforms.time.value = tw;
    if (this.curtainMat) this.curtainMat.uniforms.time.value = tw * 0.6;
    if (this.wave) (this.wave.material as THREE.ShaderMaterial).uniforms.time.value = tw * 2;
    this.padTexR.offset.y = -(this.time * 2.2) % 1;
    // sky, floor, curtain follow you
    this.sky.position.copy(cp);
    this.floor.position.set(cp.x, this.bikePos.y - 120, cp.z);
    this.floorMat.uniforms.cam.value.copy(cp);
    if (this.curtain) this.curtain.position.set(cp.x, this.bikePos.y + 200, cp.z);
    // lightning in the storm world
    if (this.W.weather === "bolts") { this.boltT -= dt; if (this.boltT <= 0) { this.boltT = 3 + Math.random() * 6; this.flash = 0.8; } }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    this.skyMat.uniforms.flash.value = this.flash * 0.5; this.floorMat.uniforms.flash.value = this.flash;
    this.updateRain(cp, dt);
    this.updateWeather(cp, dt);
    this.updateObjects(race, camS, t);
    this.updateBikes(race, dt);
    this.updateBoss(race);
    if (this.wave) {
      const s = Math.max(0, race.wave);
      roadPoint(T, s, 0, 10, this.wave.position); roadQuat(T, s, this.wave.quaternion);
      frameAt(T, s, _f); this.wave.scale.set(_f.W * 2 + 18, 26, 1);
      this.wave.visible = race.wave > me.s - 200;
      if (Math.random() < dt * 30 && race.wave > me.s - 120) this.burst(roadPoint(T, s, (Math.random() - 0.5) * 14, Math.random() * 6, _v.clone()), DANGER, 2, 4, 0.3, 2, -2);
    }
    this.updateParts(dt);
    this.updateTexts(dt);
    this.updateStreaks(race, dt);
    this.key.position.set(cp.x + 30, cp.y + 60, cp.z + 20); this.key.target.position.copy(this.bikePos);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  private updateRain(cp: THREE.Vector3, dt: number) {
    const fx = -Math.sin(this.camera.rotation.y), fz = -Math.cos(this.camera.rotation.y);
    this.camera.getWorldDirection(_v2);
    const dx = _v2.x, dz = _v2.z, dl = Math.hypot(dx, dz) || 1;
    void fx; void fz; void dt;
    const by = this.bikePos.y;
    for (let i = 0; i < this.rainP.length; i++) {
      const p = this.rainP[i];
      const rx = p.x - cp.x, rz = p.z - cp.z, dist = Math.hypot(rx, rz), front = (rx * dx + rz * dz) / dl;
      if (p.y < -9000 || dist > 190 || (front < -10 && dist > 30)) {
        // respawn ahead of the camera, spread across the view
        const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 1.6, r = 16 + Math.pow(Math.random(), 0.7) * 170;
        p.x = cp.x + Math.cos(a) * r; p.z = cp.z + Math.sin(a) * r; p.h = 18 + Math.random() * 46; p.y = by - 14 - Math.random() * 10;
        // not on the road itself
        if (r < 30 && Math.abs(Math.cos(a - Math.atan2(dz, dx))) > 0.9) p.x += (Math.random() < 0.5 ? -1 : 1) * 12;
      }
      _s.set(0.95, p.h, 1); _v.set(p.x, p.y, p.z); _m.compose(_v, _q2.identity(), _s); this.rain.setMatrixAt(i, _m);
    }
    this.rain.instanceMatrix.needsUpdate = true;
  }
  private updateWeather(cp: THREE.Vector3, dt: number) {
    if (!this.weather || !this.wv) return;
    const W = this.W.weather, a = this.wv, n = a.length / 3;
    const fall = W === "snow" ? -2.5 : W === "petals" ? -1.6 : W === "embers" || W === "bubbles" ? 2.2 : W === "drips" ? -6 : W === "dust" ? -0.3 : 0.4;
    for (let i = 0; i < n; i++) {
      a[i * 3 + 1] += fall * dt; a[i * 3] += Math.sin(this.time * 0.7 + i) * dt * 0.8;
      if (a[i * 3 + 1] < -12) a[i * 3 + 1] += 52; if (a[i * 3 + 1] > 40) a[i * 3 + 1] -= 52;
    }
    this.weather.position.set(Math.round(cp.x / 120) * 120, this.bikePos.y, Math.round(cp.z / 120) * 120);
    // keep the cloud round the camera: wrap the points
    for (let i = 0; i < n; i++) {
      const wx = a[i * 3] + this.weather.position.x - cp.x, wz = a[i * 3 + 2] + this.weather.position.z - cp.z;
      if (wx > 60) a[i * 3] -= 120; else if (wx < -60) a[i * 3] += 120;
      if (wz > 60) a[i * 3 + 2] -= 120; else if (wz < -60) a[i * 3 + 2] += 120;
    }
    (this.weather.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateObjects(race: Race, camS: number, t: number) {
    const T = this.T, R = this.R;
    const lo = camS - 12, hi = camS + REVEAL - 20;
    let nb = 0, nbl = 0, nt = 0, np = 0, npc = 0, nd = 0, nm = 0, nv = 0, nh = 0, nr = 0;
    this.nHaz = 0;
    const bitCol = new THREE.Color(race.def.type === "heist" ? "#ffd23a" : R.accent), heistCol = new THREE.Color("#ffd23a");
    let wi = 0, li = 0;
    const b0 = Math.max(0, Math.floor(lo / 20)), b1 = Math.min(T.buckets.length - 1, Math.floor(hi / 20));
    const seen = new Set<number>();
    for (let b = b0; b <= b1; b++) for (const oi of T.buckets[b]) {
      if (seen.has(oi)) continue; seen.add(oi);
      const o = T.objs[oi];
      if (o.s < lo || o.s > hi) continue;
      if (!o.alive && o.k !== "wall" && o.k !== "laser") continue;
      // things pop in just after the road under them has landed
      const pop = clamp((hi - o.s) / 25, 0, 1);
      switch (o.k) {
        case "bit": {
          if (nb >= 160) break;
          roadPoint(T, o.s, o.u, 0.85 + Math.sin(t * 3 + o.s) * 0.12, _v);
          roadQuat(T, o.s, _q); _q2.setFromAxisAngle(_up.set(0, 1, 0), t * 2.4 + o.s); _q.multiply(_q2);
          _s.setScalar(pop * (o.a ? 1.25 : 1)); _m.compose(_v, _q, _s); this.bits.setMatrixAt(nb, _m);
          const c = o.a ? heistCol : bitCol; this.bits.instanceColor!.setXYZ(nb, c.r, c.g, c.b);
          this.bitGlowPos[nb * 3] = _v.x; this.bitGlowPos[nb * 3 + 1] = _v.y; this.bitGlowPos[nb * 3 + 2] = _v.z;
          this.bitGlowCol[nb * 3] = c.r * 0.6 * pop; this.bitGlowCol[nb * 3 + 1] = c.g * 0.6 * pop; this.bitGlowCol[nb * 3 + 2] = c.b * 0.6 * pop;
          nb++;
          break;
        }
        case "block": {
          if (nbl >= 64) break;
          const fall = o.t < 0 ? 0 : Math.min(1, o.t / o.b), hgt = o.t < 0 ? 42 : 42 * (1 - fall * fall);
          if (o.t >= 0 || o.s - camS < 200) {
            roadPoint(T, o.s, o.u, hgt + o.w, _v); roadQuat(T, o.s, _q);
            if (o.t < 0) { _q2.setFromAxisAngle(_up.set(0, 1, 0), t * 0.8 + o.id); _q.multiply(_q2); }
            _s.setScalar(o.w * 2 * pop); _m.compose(_v, _q, _s); this.blocks.setMatrixAt(nbl, _m);
            _s.setScalar(o.w * 2 * pop * 1.02); _m.compose(_v, _q, _s); this.blockFrames.setMatrixAt(nbl, _m);
            nbl++;
          }
          if (fall < 1 && nt < 64) {
            roadPoint(T, o.s, o.u, 0.06, _v); roadQuat(T, o.s, _q); _s.set(o.w * 2.4, 1, o.w * 2.4); _m.compose(_v, _q, _s); this.targets.setMatrixAt(nt, _m);
            const k = o.t < 0 ? 0.35 : 0.6 + 0.4 * Math.sin(t * 22); this.targets.instanceColor!.setXYZ(nt, k, k, k); nt++;
          }
          break;
        }
        case "pillar": {
          if (np >= 48) break;
          roadPoint(T, o.s, o.u, 3.2 * pop, _v); roadQuat(T, o.s, _q); _s.set(o.w, 6.4 * pop, o.w); _m.compose(_v, _q, _s); this.pillars.setMatrixAt(np, _m); np++;
          for (const hh of [0.15, 2.2, 4.3, 6.3]) { if (npc >= 96) break; roadPoint(T, o.s, o.u, hh * pop, _v); _s.set(o.w * 1.06, 1, o.w * 1.06); _m.compose(_v, _q, _s); this.pillarCaps.setMatrixAt(npc, _m); npc++; }
          this.haz(roadPoint(T, o.s, o.u, 6.6 * pop, _v2), 1, 0.25, 0.35, 1);
          break;
        }
        case "drone": {
          if (nd >= 32) break;
          const u = droneU(o, t);
          roadPoint(T, o.s, u, 1.1, _v); roadQuat(T, o.s, _q);
          this.haz(_v, 1, 0.2, 0.3, 1.2);
          _q2.setFromAxisAngle(_up.set(0, 1, 0), t * 3); _m.compose(_v, _q.clone().multiply(_q2), _s.setScalar(pop)); this.drones.setMatrixAt(nd, _m);
          _q2.setFromAxisAngle(_up.set(0, 0, 1), Math.PI / 2 + Math.sin(t * 5 + o.id) * 0.3); _m.compose(_v, _q.multiply(_q2), _s.setScalar(pop)); this.droneRings.setMatrixAt(nd, _m);
          nd++;
          break;
        }
        case "mine": {
          if (nm >= 64) break;
          roadPoint(T, o.s, o.u, 0.62 + Math.sin(t * 4 + o.id) * 0.08, _v); roadQuat(T, o.s, _q);
          _q2.setFromAxisAngle(_up.set(0, 1, 0), t * 2.2 + o.id); _m.compose(_v, _q.clone().multiply(_q2), _s.set(pop, pop * 1.35, pop)); this.mines.setMatrixAt(nm, _m);
          roadPoint(T, o.s, o.u, 0.05, _v2); _m.compose(_v2, _q, _s.setScalar(pop)); this.mineRings.setMatrixAt(nm, _m);
          const k = 0.45 + 0.55 * Math.max(0, Math.sin(t * 7 + o.id * 1.7)); this.mineRings.instanceColor!.setXYZ(nm, k, k * 0.45, k * 0.12);
          this.haz(_v, 1, 0.35, 0.1, 0.9);
          nm++;
          break;
        }
        case "virus": {
          if (nv >= 24) break;
          const u = droneU(o, t);
          roadPoint(T, o.s, u, 1.25 + Math.sin(t * 3 + o.id) * 0.15, _v); roadQuat(T, o.s, _q);
          const sc = o.w * pop * (1 + Math.sin(t * 9 + o.id) * 0.06);
          _q2.setFromAxisAngle(_up.set(0.3, 1, 0.2).normalize(), t * 1.6 + o.id); _m.compose(_v, _q.clone().multiply(_q2), _s.setScalar(sc)); this.viruses.setMatrixAt(nv, _m);
          _q2.setFromAxisAngle(_up.set(-0.4, 1, 0.1).normalize(), -t * 2.4); _m.compose(_v, _q.clone().multiply(_q2), _s.setScalar(sc * 1.08)); this.virusShells.setMatrixAt(nv, _m);
          this.haz(_v, 0.75, 0.2, 1, 1.4);
          nv++;
          break;
        }
        case "heart": {
          if (nh >= 10) break;
          roadPoint(T, o.s, o.u, 1.3 + Math.sin(t * 3.2 + o.id) * 0.18, _v); roadQuat(T, o.s, _q);
          _q2.setFromAxisAngle(_up.set(0, 1, 0), t * 2.6); _m.compose(_v, _q.clone().multiply(_q2), _s.setScalar(1.7 * pop)); this.hearts.setMatrixAt(nh, _m);
          this.haz(_v, 1, 0.3, 0.55, 1.3);
          nh++;
          break;
        }
        case "boost": {
          if (nr >= 14) break;
          roadPoint(T, o.s, o.u, 2.3, _v); roadQuat(T, o.s, _q);
          _m.compose(_v, _q, _s.setScalar(pop)); this.turbos.setMatrixAt(nr, _m);
          _q2.setFromAxisAngle(_up.set(0, 0, 1), t * 3 + o.id); _m.compose(_v, _q.clone().multiply(_q2), _s.setScalar(pop * (1 + 0.06 * Math.sin(t * 10)))); this.turboInner.setMatrixAt(nr, _m);
          for (let a = 0; a < 6.28; a += Math.PI / 3) this.haz(roadPoint(T, o.s, o.u + Math.cos(a) * 2.25, 2.3 + Math.sin(a) * 2.25, _v2), 1, 0.85, 0.25, 0.75);
          nr++;
          break;
        }
        case "wall": if (wi < this.walls.length) this.showWall(this.walls[wi++], o, t, pop); break;
        case "laser": if (li < this.lasers.length) this.showLaser(this.lasers[li++], o, t, pop); break;
      }
    }
    const hp = this.hazGlow.geometry; hp.setDrawRange(0, this.nHaz); (hp.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (hp.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    for (; wi < this.walls.length; wi++) this.walls[wi].g.visible = false;
    for (; li < this.lasers.length; li++) this.lasers[li].g.visible = false;
    this.bits.count = nb; this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor!.needsUpdate = true;
    const gp = this.bitGlow.geometry; gp.setDrawRange(0, nb); (gp.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true; (gp.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    this.blocks.count = nbl; this.blocks.instanceMatrix.needsUpdate = true; this.blockFrames.count = nbl; this.blockFrames.instanceMatrix.needsUpdate = true;
    this.targets.count = nt; this.targets.instanceMatrix.needsUpdate = true; this.targets.instanceColor!.needsUpdate = true;
    this.pillars.count = np; this.pillars.instanceMatrix.needsUpdate = true; this.pillarCaps.count = npc; this.pillarCaps.instanceMatrix.needsUpdate = true;
    this.drones.count = nd; this.drones.instanceMatrix.needsUpdate = true; this.droneRings.count = nd; this.droneRings.instanceMatrix.needsUpdate = true;
    this.mines.count = nm; this.mines.instanceMatrix.needsUpdate = true; this.mineRings.count = nm; this.mineRings.instanceMatrix.needsUpdate = true; this.mineRings.instanceColor!.needsUpdate = true;
    this.viruses.count = nv; this.viruses.instanceMatrix.needsUpdate = true; this.virusShells.count = nv; this.virusShells.instanceMatrix.needsUpdate = true;
    this.hearts.count = nh; this.hearts.instanceMatrix.needsUpdate = true;
    this.turbos.count = nr; this.turbos.instanceMatrix.needsUpdate = true; this.turboInner.count = nr; this.turboInner.instanceMatrix.needsUpdate = true;
    // road tiles: flicker red when they start to go, then fall away
    let n = 0;
    const tileC = new THREE.Color(R.edge);
    for (const h of this.tileList) {
      if (h.s1 < camS - 20 || h.s0 > hi || n >= 400) continue;
      const sm = (h.s0 + h.s1) / 2, um = (h.u0 + h.u1) / 2;
      let drop = 0, k = 1;
      if (h.t >= 0) { if (h.t < TILE_DELAY) k = Math.sin(h.t * 60) > 0 ? 2 : 1; else drop = h.t - TILE_DELAY; }
      if (drop > 2.5) continue;
      roadPoint(T, sm, um, -0.14 - drop * drop * 9, _v); roadQuat(T, sm, _q);
      if (drop > 0) { _q2.setFromAxisAngle(_up.set(1, 0, 0), drop * 0.8 * (h.u0 < 0 ? 1 : -1)); _q.multiply(_q2); }
      _s.set(h.u1 - h.u0 - 0.12, 0.28, h.s1 - h.s0 - 0.12); _m.compose(_v, _q, _s); this.tiles.setMatrixAt(n, _m);
      if (k === 2) this.tiles.instanceColor!.setXYZ(n, 1.0, 0.25, 0.3); else this.tiles.instanceColor!.setXYZ(n, 0.75 + tileC.r * 0.25, 0.75 + tileC.g * 0.25, 0.75 + tileC.b * 0.25);
      n++;
    }
    this.tiles.count = n; this.tiles.instanceMatrix.needsUpdate = true; this.tiles.instanceColor!.needsUpdate = true;
  }
  /** a soft glow on a hazard (so it reads from far away on a phone) */
  private haz(p: THREE.Vector3, r: number, g: number, b: number, k: number) {
    const i = this.nHaz; if (i >= HAZ_N) return;
    this.hazPos[i * 3] = p.x; this.hazPos[i * 3 + 1] = p.y; this.hazPos[i * 3 + 2] = p.z;
    this.hazCol[i * 3] = r * 0.7 * k; this.hazCol[i * 3 + 1] = g * 0.7 * k; this.hazCol[i * 3 + 2] = b * 0.7 * k;
    this.nHaz++;
  }
  private showWall(v: WallV, o: TObj, t: number, pop: number) {
    const T = this.T;
    v.g.visible = true; v.o = o;
    roadPoint(T, o.s, 0, 0, v.g.position); roadQuat(T, o.s, v.g.quaternion);
    frameAt(T, o.s, _f);
    const W = _f.W + 0.3, H = 4.4 * pop;
    const g = o.gaps![0], c = gapC(g, t), a = c - g.hw, b = c + g.hw;
    for (const x of [a, b]) for (const y of [0.4, H]) this.haz(roadPoint(T, o.s, x, y, _v2), 0.45, 1, 0.75, 1);
    const segs = [[-W, a], [b, W]];
    for (let k = 0; k < 2; k++) {
      const [x0, x1] = segs[k], wd = Math.max(0.01, x1 - x0);
      const m = v.segs[k]; m.visible = x1 > x0 + 0.05;
      m.position.set((x0 + x1) / 2, H / 2, 0); m.scale.set(wd, H, 1);
      const mat = m.material as THREE.MeshBasicMaterial; mat.map!.repeat.set(wd / 3, H / 3);
      v.bars[k * 2].position.set((x0 + x1) / 2, H, 0); v.bars[k * 2].scale.set(wd, 0.2, 0.2); v.bars[k * 2].visible = m.visible;
      v.bars[k * 2 + 1].position.set(k === 0 ? a : b, H / 2, 0); v.bars[k * 2 + 1].scale.set(0.26, H, 0.26); v.bars[k * 2 + 1].visible = m.visible;
    }
  }
  private showLaser(v: LaserV, o: TObj, t: number, pop: number) {
    const T = this.T;
    v.g.visible = true; v.o = o;
    roadPoint(T, o.s, 0, 0, v.g.position); roadQuat(T, o.s, v.g.quaternion);
    frameAt(T, o.s, _f);
    const W = _f.W + 0.2, side = laserSide(o, t), warn = laserWarn(o, t);
    for (let k = 0; k < 2; k++) {
      const half = k === 0 ? -1 : 1;
      const hot = side === 0 || side === half, warning = warn === half && Math.sin(t * 40) > 0;
      const x0 = half < 0 ? -W : 0, x1 = half < 0 ? 0 : W;
      const beam = v.beams[k], gl = v.glows[k];
      beam.visible = (hot || warning) && pop > 0.5; gl.visible = beam.visible;
      beam.position.set((x0 + x1) / 2, 0.95, 0); beam.scale.set(x1 - x0, hot ? 0.16 : 0.06, hot ? 0.16 : 0.06);
      (beam.material as THREE.MeshBasicMaterial).color.set(hot ? "#ffffff" : "#ff8a9a");
      gl.position.set((x0 + x1) / 2, 0.95, 0); gl.scale.set(x1 - x0, hot ? 2.4 : 0.9, 1); gl.rotation.set(0, 0, 0);
      (gl.material as THREE.MeshBasicMaterial).opacity = hot ? 1 : 0.5;
    }
    const xs = [-W, 0, W];
    for (let k = 0; k < 3; k++) {
      const p = v.posts[k]; p.position.set(xs[k], 1.1 * pop, 0); p.scale.set(0.34, 2.2 * pop, 0.34); p.visible = k !== 1 || o.b === 1 || o.c !== 0;
      if (p.visible) this.haz(roadPoint(T, o.s, xs[k], 2.3 * pop, _v2), 1, 0.2, 0.3, 0.8);
    }
  }

  private updateBikes(race: Race, dt: number) {
    const T = this.T, t = this.time;
    for (const rd of race.riders) {
      const b = this.bikes[rd.i];
      if (!b) continue;
      const show = !rd.out && rd.crash <= 0 && !(rd.ghost > 0 && Math.sin(t * 40) > 0.3);
      b.root.visible = show;
      if (!rd.out && rd.crash <= 0) {
        roadPoint(T, rd.s, rd.u, rd.h, b.root.position); roadQuat(T, rd.s, b.root.quaternion);
        // a rival passing right through the camera is hidden for that moment (no black blob filling the screen)
        if (!rd.me && b.root.position.distanceToSquared(this.camera.position) < 3.4 * 3.4) b.root.visible = false;
        const steer = clamp((rd.uT - rd.u) * 0.08, -0.25, 0.25);
        _e.set(rd.air ? 0.1 : 0, -steer, rd.lean * 0.9); _q.setFromEuler(_e); b.root.quaternion.multiply(_q);
        const oc = rd.oc > 0;
        b.shell.visible = oc; if (oc) { b.shell.scale.setScalar(1 + Math.sin(t * 30) * 0.06); }
        b.lineMat.color.copy(b.col); if (oc) b.lineMat.color.lerp(_c.set("#ffffff"), 0.6);
        (b.glow.material as THREE.MeshBasicMaterial).opacity = rd.air ? 0.3 : 0.75 + (oc ? 0.25 : 0);
      }
      // the light trail: from its oldest point to the back wheel
      const pos = b.tGeo.getAttribute("position") as THREE.BufferAttribute, col = b.tGeo.getAttribute("color") as THREE.BufferAttribute;
      const n = rd.tn;
      let k = 0;
      const width = 0.34 * (rd.me ? 1.15 : 1) * (rd.oc > 0 ? 1.4 : 1);
      const push = (s: number, u: number, h: number, fade: number) => {
        frameAt(T, s, _f);
        const cb = Math.cos(_f.bank), sb = Math.sin(_f.bank);
        const hx = h + 0.08;
        for (const sd of [-1, 1]) {
          const uu = u + sd * width;
          pos.setXYZ(k * 2 + (sd > 0 ? 1 : 0), _f.x + _f.rx * cb * uu - _f.rx * sb * hx, _f.y + sb * uu + cb * hx, _f.z + _f.rz * cb * uu - _f.rz * sb * hx);
          col.setXYZ(k * 2 + (sd > 0 ? 1 : 0), b.col.r * fade, b.col.g * fade, b.col.b * fade);
        }
        k++;
      };
      if (n >= 1 && rd.crash <= 0 && !rd.out) {
        for (let j = n - 1; j >= 0; j--) {
          const idx = ((rd.th - 1 - j) % TRAIL_N + TRAIL_N) % TRAIL_N;
          const fade = 1 - j / TRAIL_N;
          push(rd.trail[idx * 3], rd.trail[idx * 3 + 1], rd.trail[idx * 3 + 2], fade * fade * 1.1);
        }
        push(rd.s - 1.0, rd.u, rd.h, 1.2);
      }
      pos.needsUpdate = true; col.needsUpdate = true;
      b.tGeo.setDrawRange(0, Math.max(0, (k - 1) * 6));
      if (b.was && !show && rd.crash > 0 && !rd.out) { /* the session plays the derez */ }
      b.was = show;
    }
    void dt;
  }

  private updateBoss(race: Race) {
    const bo = race.boss, g = this.boss;
    if (!g || !bo) return;
    const T = this.T, t = this.time;
    g.visible = bo.phase !== "away" && !(bo.phase === "down" && bo.dead > 3);
    if (!g.visible) return;
    const s = clamp(bo.s, 0, T.len - 4);
    roadPoint(T, s, bo.u, bo.h + 3.2 + Math.sin(t * 2) * 0.3, g.position); roadQuat(T, s, g.quaternion);
    _q.setFromAxisAngle(_up.set(0, 1, 0), Math.PI); g.quaternion.multiply(_q);
    _q.setFromAxisAngle(_up.set(0, 0, 1), Math.sin(t * 0.9) * 0.08 + (bo.phase === "down" ? bo.dead * 1.5 : 0)); g.quaternion.multiply(_q);
    const vuln = bo.phase === "vuln";
    const c = vuln ? (Math.sin(t * 12) > 0 ? "#ffffff" : "#ffd23a") : bo.flash > 0 ? "#ffffff" : DANGER;
    this.bossCoreMat.color.set(c); this.bossGlow.material.color.set(vuln ? "#ffd23a" : DANGER);
    this.bossGlow.scale.setScalar(vuln ? 12 + Math.sin(t * 10) * 1.5 : 8);
    this.bossCore.scale.setScalar(vuln ? 1.25 : 1);
    if (bo.phase === "down" && Math.random() < 0.4) this.burst(g.position, Math.random() < 0.5 ? DANGER : "#ffd23a", 6, 9, 0.35, 6, 8);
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
  }
  private updateTexts(dt: number) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.t += dt;
      if (t.follow) {
        // on a wide screen the camera sits closer and lower: the texts float lower and a little ahead so they stay in view
        const wide = this.aspect > 1, ah = wide ? 4.5 : 0;
        t.sp.position.set(this.bikePos.x + Math.sin(this.bikeYaw) * ah, this.bikePos.y + (wide ? 1.7 : 2.6) + t.slot * (wide ? 1.0 : 1.35) + t.t * (wide ? 0.8 : 1.3), this.bikePos.z - Math.cos(this.bikeYaw) * ah);
      }
      else t.sp.position.set(t.x, t.y + t.t * 2, t.z);
      const life = t.big ? 1.5 : 1.1;
      t.sp.material.opacity = t.t < life - 0.3 ? 1 : Math.max(0, (life - t.t) / 0.3);
      const pop = t.t < 0.12 ? 0.6 + (t.t / 0.12) * 0.5 : 1.1 - Math.min(0.1, (t.t - 0.12));
      const hh = Math.min(t.big ? 1.4 : 1.1, 7.5 / t.ar);
      t.sp.scale.set(hh * t.ar * pop, hh * pop, 1);
      if (t.t > life) { this.root.remove(t.sp); t.sp.material.map?.dispose(); t.sp.material.dispose(); this.texts.splice(i, 1); }
    }
  }
  private updateStreaks(race: Race, dt: number) {
    const me = race.me, T = this.T;
    const k = clamp((me.v - me.top * 1.05) / (me.top * 0.3), 0, 1) * 0.5 + (me.oc > 0 ? 0.7 : 0) + (me.pad > 0 ? 0.3 : 0);
    const n = Math.round(Math.min(1, k) * this.streakP.length);
    (this.streaks.material as THREE.MeshBasicMaterial).color.set(me.oc > 0 ? "#ffffff" : this.R.edge);
    for (let i = 0; i < n; i++) {
      const p = this.streakP[i];
      if (p.len <= 0 || p.s < me.s - 6) { p.s = me.s + 15 + Math.random() * 45; const sd = Math.random() < 0.5 ? -1 : 1; p.u = me.u + sd * (2.5 + Math.random() * 7); p.h = 0.4 + Math.random() * 4.5; p.len = 3 + Math.random() * 5; }
      p.s -= me.v * dt * 0.25;
      roadPoint(T, p.s, p.u, p.h, _v); roadQuat(T, p.s, _q); _s.set(1, 1, p.len); _m.compose(_v, _q, _s); this.streaks.setMatrixAt(i, _m);
    }
    this.streaks.count = n; this.streaks.instanceMatrix.needsUpdate = true;
  }

  capture(q = 0.9) { if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL("image/jpeg", q); }

  dispose() {
    this.gov.dispose();
    for (const c of this.chunks.values()) this.dropChunk(c);
    this.chunks.clear();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); });
    this.composer?.dispose();
    disposeArt();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

// ---------------------------------------------------------------- small helpers
/** a box frame (the 12 edges of a unit cube as thin bars) */
function frameGeo() {
  const parts: THREE.BufferGeometry[] = [];
  const e = 0.06;
  for (const [sx, sy, sz] of [[1 + e, e, e], [e, 1 + e, e], [e, e, 1 + e]] as const) {
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      if (sx > 1) g.translate(0, a, b); else if (sy > 1) g.translate(a, 0, b); else g.translate(a, b, 0);
      parts.push(g.toNonIndexed());
    }
  }
  const pos: number[] = [];
  for (const p of parts) pos.push(...(p.getAttribute("position").array as Float32Array));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
const texCache = new Map<string, THREE.CanvasTexture>();
function roadTexFor(road: string, grid: string): THREE.CanvasTexture {
  const key = `r:${road}:${grid}`;
  const hit = texCache.get(key); if (hit) return hit;
  const C = document.createElement("canvas"); C.width = 256; C.height = 256;
  const g = C.getContext("2d")!;
  g.fillStyle = road; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = grid; g.globalAlpha = 0.22; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  g.globalAlpha = 0.7; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 1.5); g.lineTo(256, 1.5); g.stroke();
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}
function tileTex(road: string, grid: string): THREE.CanvasTexture {
  const key = `t:${road}:${grid}`;
  const hit = texCache.get(key); if (hit) return hit;
  const C = document.createElement("canvas"); C.width = 128; C.height = 128;
  const g = C.getContext("2d")!;
  g.fillStyle = road; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = grid; g.lineWidth = 6; g.strokeRect(4, 4, 120, 120);
  g.globalAlpha = 0.35; g.lineWidth = 2; g.strokeRect(20, 20, 88, 88);
  const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
function sunTex(a: string, b: string): THREE.CanvasTexture {
  const key = `sun:${a}:${b}`;
  const hit = texCache.get(key); if (hit) return hit;
  const C = document.createElement("canvas"); C.width = 256; C.height = 256;
  const g = C.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, a); gr.addColorStop(1, b);
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 9; i++) { const y = 140 + i * 13, h = 2 + i * 1.1; g.fillRect(0, y, 256, h); }
  const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
