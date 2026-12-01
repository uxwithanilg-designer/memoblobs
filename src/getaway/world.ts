// Getaway Gunner's road and the country around it. Everything lives in world metres along the road (W) and slides
// past as the truck drives (the scenery group is moved back by the odometer). Things are laid ahead and recycled
// behind, from instanced pools: roadside props on both sides, landforms a little way off, and the set pieces of the
// stretch you're on — a gorge with a long bridge over it, a tunnel, canyon walls, a town's main street, a city of
// towers, the sea along the coast, crop fields and barns, the gang's camp walls and watchtowers — and the checkpoint
// arch at the end of every section. Above it all: a sky dome (gradient, a blocky sun or moon, stars, the aurora over
// the glacier), voxel clouds, a two-layer ring of far shapes on the horizon, fog, the weather, and a sun and sky light
// that move through the times of day. The road bends (see bend.ts).
import * as THREE from "three";
import { bent, bendU } from "./bend";
import { far, land, prop, setPiece, type Art } from "./scenery";
import { Vox } from "./vox";
import { hash, makeRng, mix, rgb, shade } from "./util";
import type { Quality } from "@/lib/perf";
import { worldOf, type SetKind, type TimeOfDay, type Weather, type World, type WorldId } from "./worlds";

export const ROAD_HALF = 8;       // four lanes, 4 m each
export const SHOULDER = 10.5;     // the paved edge
export const LANES = [-6, -2, 2, 6];

export interface Look { top: string; mid: string; bot: string; fog: string; sun: string; light: string; ground: string; lightI: number; hemiI: number; night: number; sunDir: THREE.Vector3; fogNear: number; fogFar: number; aurora: number }
export function lookFor(w: World, time: TimeOfDay, fogMod = false): Look {
  const s = w.sky;
  let top = s.top, mid = s.mid, bot = s.bot, fog = s.fog, sun = s.sun, light = s.light, ground = s.ground, lightI = 2.6, hemiI = 1.5, night = 0;
  const sunDir = new THREE.Vector3(0.35, 0.75, -0.55);
  if (time === "golden") { top = mix(s.top, "#5B6FD8", 0.25); mid = mix(s.mid, "#FFB27A", 0.45); bot = mix(s.bot, "#FFC88A", 0.65); fog = mix(fog, "#FFC08A", 0.45); light = mix(light, "#FFC07A", 0.55); sun = "#FFE0A0"; sunDir.set(-0.55, 0.3, -0.75); lightI = 2.4; }
  if (time === "dusk") { top = mix(s.top, "#1E2058", 0.55); mid = mix(s.mid, "#B0507A", 0.5); bot = mix(s.bot, "#FF8A5A", 0.6); fog = mix(fog, "#8A4E6A", 0.5); light = mix(light, "#FF9A7A", 0.5); sun = "#FFB08A"; ground = shade(ground, -0.25); sunDir.set(0.6, 0.18, -0.78); lightI = 1.7; hemiI = 1.2; night = 0.25; }
  if (time === "night") {
    const dark = /^#0|^#1/.test(s.top) ? 0 : 0.8;
    top = mix(s.top, "#050816", dark); mid = mix(s.mid, "#101A44", dark); bot = mix(s.bot, "#2A2E66", dark); fog = mix(fog, "#121836", dark * 0.85);
    light = mix(light, "#9DB4FF", 0.6); ground = shade(ground, -0.4); sunDir.set(-0.3, 0.6, -0.75); lightI = 1.35; hemiI = 1.3; sun = "#E8EEFF"; night = 1;
  }
  return { top, mid, bot, fog, sun, light, ground, lightI, hemiI, night, sunDir: sunDir.normalize(), fogNear: fogMod ? 18 : 70, fogFar: fogMod ? 110 : 330, aurora: w.id === "glacier" && time !== "day" ? 1 : w.id === "space" ? 0.6 : 0 };
}

/** what the road runs through at a world position */
export interface Zone { set: SetKind; world: WorldId; bridge: boolean; tunnel: boolean; canyon: boolean; town: boolean; city: boolean; coast: boolean; farm: boolean; forest: boolean; camp: boolean }
export type RouteAt = (W: number) => { set: SetKind; world: WorldId };

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();

/** a ring of instances of one model (lit + glow), oldest reused first */
class Pool {
  lit: THREE.InstancedMesh; glow: THREE.InstancedMesh | null; next = 0;
  constructor(a: Art, mLit: THREE.Material, mGlow: THREE.Material, public cap: number, cast = false) {
    this.lit = new THREE.InstancedMesh(a.lit, mLit, cap); this.lit.frustumCulled = false; this.lit.castShadow = cast; this.lit.receiveShadow = false;
    this.glow = a.glow ? new THREE.InstancedMesh(a.glow, mGlow, cap) : null;
    if (this.glow) this.glow.frustumCulled = false;
    for (let i = 0; i < cap; i++) { this.lit.setMatrixAt(i, HIDE); this.glow?.setMatrixAt(i, HIDE); }
  }
  add(x: number, y: number, W: number, ry = 0, s = 1, sy = s, sz = s) {
    const i = this.next; this.next = (this.next + 1) % this.cap;
    q.setFromEuler(e.set(0, ry, 0)); m4.compose(p3.set(x, y, W), q, s3.set(s, sy, sz));
    this.lit.setMatrixAt(i, m4); this.lit.instanceMatrix.needsUpdate = true;
    if (this.glow) { this.glow.setMatrixAt(i, m4); this.glow.instanceMatrix.needsUpdate = true; }
    return i;
  }
  clear() { for (let i = 0; i < this.cap; i++) { this.lit.setMatrixAt(i, HIDE); this.glow?.setMatrixAt(i, HIDE); } this.lit.instanceMatrix.needsUpdate = true; if (this.glow) this.glow.instanceMatrix.needsUpdate = true; this.next = 0; }
  addTo(g: THREE.Object3D) { g.add(this.lit); if (this.glow) g.add(this.glow); }
  dispose() { this.lit.geometry.dispose(); this.lit.dispose(); this.lit.removeFromParent(); if (this.glow) { this.glow.geometry.dispose(); this.glow.dispose(); this.glow.removeFromParent(); } }
}

// ------------------------------------------------------------------ painted textures
function groundTex(w: World) {
  const S = 128, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d")!, r = makeRng(hash(w.id.length, 77) * 1e9);
  const cols = w.ground;
  for (let j = 0; j < S; j += 4) for (let i = 0; i < S; i += 4) { x.fillStyle = shade(cols[(r() * 2.2) | 0], (r() - 0.5) * 0.1); x.fillRect(i, j, 4, 4); }
  for (let k = 0; k < 90; k++) { x.fillStyle = shade(cols[1], -0.15 - r() * 0.1); x.fillRect(((r() * S) / 4 | 0) * 4, ((r() * S) / 4 | 0) * 4, 4, 4); }
  for (let k = 0; k < 40; k++) { x.fillStyle = shade(cols[2] ?? cols[0], 0.12); x.fillRect(((r() * S) / 4 | 0) * 4, ((r() * S) / 4 | 0) * 4, 4, 8); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function roadTex(w: World) {
  const W = 84, H = 256, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!, r = makeRng(hash(w.id.length, 91) * 1e9), R = w.road;
  // 21 m wide → 4 px per metre; 64 m long → 4 px per metre
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const sh = i < 10 || i >= W - 10; x.fillStyle = shade(sh ? R.shoulder : R.asphalt, (r() - 0.5) * (sh ? 0.12 : 0.08)); x.fillRect(i, j, 2, 2); }
  for (let k = 0; k < 60; k++) { x.fillStyle = shade(R.asphalt, -0.12); x.fillRect(10 + ((r() * (W - 20)) | 0), (r() * H) | 0, 4, 2); }
  // edge lines, the lane dashes, the middle line
  x.fillStyle = R.edge; x.fillRect(10, 0, 2, H); x.fillRect(W - 12, 0, 2, H);
  if (R.dashes !== "none") {
    for (const lx of [-4, 4]) for (let j = 0; j < H; j += 48) { x.fillStyle = "#F0F0EC"; x.fillRect(42 + lx * 4 - 1, j, 2, 22); }
    x.fillStyle = R.line; if (R.dashes === "yellow") { x.fillRect(39, 0, 2, H); x.fillRect(43, 0, 2, H); } else for (let j = 0; j < H; j += 48) x.fillRect(41, j, 2, 26);
  } else { x.fillStyle = shade(R.asphalt, 0.12); for (const lx of [-4, 0, 4]) for (let j = 0; j < H; j += 12) x.fillRect(42 + lx * 4 - 1, j, 2, 4); }
  // reflectors on the edge lines
  for (let j = 0; j < H; j += 64) { x.fillStyle = "#FFD23F"; x.fillRect(12, j, 2, 2); x.fillRect(W - 14, j, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const SKY_VS = "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }";
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunC; uniform vec3 sunD; uniform float moon; uniform float aur; uniform float t;
varying vec3 vP;
void main(){
  float h = vP.y;
  vec3 c = h > 0.1 ? mix(mid, top, smoothstep(0.1, 0.65, h)) : mix(bot, mid, smoothstep(-0.04, 0.1, h));
  float s = max(dot(vP, sunD), 0.0);
  vec3 ax = normalize(cross(sunD, vec3(0.0, 1.0, 0.0))); vec3 ay = cross(ax, sunD);
  vec2 q = vec2(dot(vP, ax), dot(vP, ay)) / (0.055 + moon * 0.01);
  float disc = step(abs(q.x), 1.0) * step(abs(q.y), 1.0) * step(0.0, s);
  float crater = moon * step(0.4, fract(q.x * 1.5 + 0.2)) * step(0.55, fract(q.y * 1.5 + 0.6)) * 0.3;
  c += sunC * (disc * (1.7 - crater) + pow(s, 16.0) * 0.5 + pow(s, 3.0) * 0.14);
  if (aur > 0.0) {
    float band = sin(vP.x * 6.0 + t * 0.15 + sin(vP.z * 4.0 + t * 0.1) * 1.5) * 0.5 + 0.5;
    float a = smoothstep(0.25, 0.45, h) * smoothstep(0.85, 0.5, h) * pow(band, 3.0);
    c += aur * a * mix(vec3(0.2, 1.0, 0.6), vec3(0.7, 0.3, 1.0), band) * 0.6;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export class World3D {
  readonly group = new THREE.Group();
  hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight; fill: THREE.DirectionalLight;
  look: Look;
  private scene: THREE.Scene; private q: Quality;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points; private clouds: THREE.InstancedMesh;
  private weather: THREE.Points; private wPos: Float32Array; private wVel: Float32Array; private wKind: Weather | "" = "";
  private ground: THREE.Mesh; private groundMat: THREE.MeshLambertMaterial; private gTex: THREE.Texture | null = null;
  private road: THREE.Mesh; private roadMat: THREE.MeshLambertMaterial; private rTex: THREE.Texture | null = null;
  private water: THREE.Mesh; private waterMat: THREE.MeshLambertMaterial;
  private gorgeU = { value: [new THREE.Vector4(0, -1, 0, 0), new THREE.Vector4(0, -1, 0, 0)] };
  private odoU = { value: 0 };
  readonly matLit: THREE.MeshLambertMaterial; readonly matGlow: THREE.MeshBasicMaterial;
  private farLit: THREE.MeshLambertMaterial; private farGlow: THREE.MeshBasicMaterial;
  private farRings: THREE.Mesh[] = [];
  private pools: Record<string, Pool[]> = {};
  private worlds: WorldId[] = [];
  private laid = { prop: 0, land: 0, set: 0, rail: 0, deck: 0 };
  private gates: { W: number; slot: number }[] = [];
  private cur: Look; private tgt: Look;
  private dark = 0; private flash = 0;
  private bendT = { x: 0, y: 0 }; private bendSeed = 0;
  private route: RouteAt = () => ({ set: "open", world: "mesa" });

  constructor(scene: THREE.Scene, quality: Quality, shadows: boolean) {
    this.scene = scene; this.q = quality; const lowQ = quality === "low", highQ = quality === "high";
    scene.add(this.group);
    scene.fog = new THREE.Fog("#ffffff", 70, 330);
    const w0 = worldOf("mesa");
    this.look = lookFor(w0, "day"); this.cur = { ...this.look, sunDir: this.look.sunDir.clone() }; this.tgt = this.cur;
    // sky
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3(0, 0.3, -1) }, moon: { value: 0 }, aur: { value: 0 }, t: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);
    { const n = 800, p = new Float32Array(n * 3), r = makeRng(99); for (let i = 0; i < n; i++) { const u = r() * 0.95 + 0.05, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); p[i * 3] = Math.cos(a) * s * 700; p[i * 3 + 1] = u * 700; p[i * 3 + 2] = Math.sin(a) * s * 700; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: "#ffffff", size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false })); this.stars.frustumCulled = false; this.stars.renderOrder = -9; scene.add(this.stars); }
    // voxel clouds: flat stacks of blocks drifting high up
    {
      // a puffy voxel cloud: a wide flat base, rounder blocks stacked on top
      const v = new Vox(), r = makeRng(5);
      for (let k = 0; k < 9; k++) { const x = (r() - 0.5) * 34, z = (r() - 0.5) * 16, w = 10 + r() * 14, d = 7 + r() * 9, y = k < 4 ? 0 : 2 + r() * 3; v.box(x - w / 2, y, z - d / 2, x + w / 2, y + 3 + r() * 3, z + d / 2, "#FFFFFF", { ao: 0.05 }); }
      for (let k = 0; k < 5; k++) { const x = (r() - 0.5) * 18, z = (r() - 0.5) * 8, w = 6 + r() * 8; v.box(x - w / 2, 5 + r() * 2, z - w / 2, x + w / 2, 9 + r() * 3, z + w / 2, "#FFFFFF", { ao: 0.04 }); }
      const cg = v.geometry();
      this.clouds = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.94 }), 26);
      for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, rad = 260 + r() * 260; m4.compose(p3.set(Math.cos(a) * rad, 110 + r() * 90, Math.sin(a) * rad), q.setFromEuler(e.set(0, r() * 6, 0)), s3.set(1 + r(), 0.8 + r() * 0.5, 1 + r())); this.clouds.setMatrixAt(i, m4); }
      this.clouds.frustumCulled = false; this.clouds.renderOrder = -8; scene.add(this.clouds);
    }
    // weather: a box of bits around the camera
    { const n = lowQ ? 260 : 520; this.wPos = new Float32Array(n * 3); this.wVel = new Float32Array(n * 3); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.wPos, 3)); this.weather = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.18, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false })); this.weather.frustumCulled = false; scene.add(this.weather); }
    // lights
    this.hemi = new THREE.HemisphereLight("#ffffff", "#886644", 1.5);
    this.sun = new THREE.DirectionalLight("#ffffff", 2.6);
    this.fill = new THREE.DirectionalLight("#ffffff", 0.5);
    scene.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    if (shadows) {
      this.sun.castShadow = true;
      const s = this.sun.shadow; s.mapSize.set(highQ ? 2048 : 1024, highQ ? 2048 : 1024);
      const c = s.camera; c.left = -26; c.right = 26; c.top = 26; c.bottom = -26; c.near = 1; c.far = 140; s.bias = -0.0008; s.normalBias = 0.05;
    }
    // ground: a big subdivided plane under the camera; its texture scrolls with the odometer; gorges are cut out
    this.groundMat = bent(new THREE.MeshLambertMaterial({ color: "#ffffff" }), (sh) => {
      sh.uniforms.uOdo = this.odoU; sh.uniforms.uGorge = this.gorgeU;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uOdo;\nvarying vec3 vGW;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvec4 gw0 = modelMatrix * vec4(position, 1.0);\nvGW = gw0.xyz;\n#ifdef USE_MAP\nvMapUv = vec2(gw0.x, gw0.z + uOdo) * 0.0625;\n#endif");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec4 uGorge[2];\nvarying vec3 vGW;").replace("void main() {", "void main() {\n for (int i = 0; i < 2; i++) { vec4 g = uGorge[i]; if (vGW.z > g.x && vGW.z < g.y && abs(vGW.x) < g.z) discard; }");
    });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 900, 40, 120).rotateX(-Math.PI / 2), this.groundMat);
    this.ground.receiveShadow = shadows; this.ground.renderOrder = -5; scene.add(this.ground);
    // the road: a strip that follows the camera, its paint scrolling
    this.roadMat = bent(new THREE.MeshLambertMaterial({ color: "#ffffff", polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), (sh) => {
      sh.uniforms.uOdo = this.odoU;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uOdo;").replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\nvec4 rw0 = modelMatrix * vec4(position, 1.0);\nvMapUv = vec2((position.x + 10.5) / 21.0, (rw0.z + uOdo) / 64.0);\n#endif");
    });
    this.road = new THREE.Mesh(new THREE.PlaneGeometry(SHOULDER * 2, 900, 2, 220).rotateX(-Math.PI / 2), this.roadMat);
    this.road.receiveShadow = shadows; this.road.position.y = 0.02; this.road.renderOrder = -4; scene.add(this.road);
    // water: the sea off the coast, the river far down a gorge
    this.waterMat = bent(new THREE.MeshLambertMaterial({ color: "#3A8AC8", emissive: "#0A2A4A", transparent: true, opacity: 0.94 }));
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 30, 120).rotateX(-Math.PI / 2), this.waterMat);
    this.water.visible = false; scene.add(this.water);
    // the scenery materials
    this.matLit = bent(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.matGlow = bent(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.farLit = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
    this.farGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  }

  // ---------------------------------------------------------------- worlds
  /** build the models of the worlds this run passes through (one or two) */
  setWorlds(ids: WorldId[], route: RouteAt) {
    this.route = route;
    const same = ids.length === this.worlds.length && ids.every((x, i) => x === this.worlds[i]);
    if (!same) {
      for (const list of Object.values(this.pools)) for (const p of list) p.dispose();
      this.pools = {};
      for (const m of this.farRings) { m.geometry.dispose(); m.removeFromParent(); }
      this.farRings = [];
      this.worlds = [...ids];
      const low = this.q === "low";
      for (const id of ids) {
        const w = worldOf(id);
        const mk = (key: string, arts: Art[], cap: number, cast = false) => { this.pools[`${id}:${key}`] = arts.map((a) => { const p = new Pool(a, this.matLit, this.matGlow, cap, cast); p.addTo(this.group); return p; }); };
        mk("prop", [...new Set(w.near)].map((k, i) => prop(k, w, 100 + i)), low ? 30 : 46);
        mk("land", [...new Set(w.land)].flatMap((k, i) => [land(k, w, 200 + i), land(k, w, 260 + i)]), low ? 7 : 10);
        mk("canyon", [0, 1, 2].map((k) => setPiece("canyon", w, 300 + k)), 70);
        mk("bridge", [setPiece("bridge", w, 1)], 40); mk("pier", [setPiece("pier", w, 2)], 14);
        mk("tunnel", [setPiece("tunnel", w, 3)], 90);
        mk("town", [0, 1, 2, 3, 4, 5].map((k) => setPiece(k % 2 ? "townB" : "townA", w, 400 + k)), 16);
        mk("city", [0, 1, 2, 3, 4, 5].map((k) => setPiece("city", w, 500 + k)), 14);
        mk("crops", [setPiece("crops", w, 6)], 60);
        mk("camp", [setPiece("camp", w, 7)], 40); mk("tower", [setPiece("tower", w, 8)], 10);
        mk("gate", [setPiece("gate", w, 9)], 3); mk("guard", [setPiece("guard", w, 10)], 70);
        mk("treeline", (w.near.filter((k) => /pine|tree|palm|bamboo|mangrove|acacia|birch|fern/.test(k)).slice(0, 3) as typeof w.near).map((k, i) => prop(k, w, 700 + i)), low ? 40 : 70);
      }
      // the horizon ring of the run's first world
      const w = worldOf(ids[0]);
      for (let layer = 0; layer < 2; layer++) {
        const a = far(w.far, w, layer, layer === 0 ? 560 : 430);
        const m = new THREE.Mesh(a.lit, this.farLit); m.frustumCulled = false; m.renderOrder = -7 + layer; this.scene.add(m); this.farRings.push(m);
        if (a.glow) { const gm = new THREE.Mesh(a.glow, this.farGlow); gm.frustumCulled = false; this.scene.add(gm); this.farRings.push(gm); }
      }
      this.bendSeed = ids[0].length * 13;
    }
    this.paint(worldOf(ids[0]));
  }
  /** the ground and road paint of a world */
  private paint(w: World) {
    this.gTex?.dispose(); this.rTex?.dispose();
    this.gTex = groundTex(w); this.rTex = roadTex(w);
    this.groundMat.map = this.gTex; this.groundMat.needsUpdate = true;
    this.roadMat.map = this.rTex; this.roadMat.needsUpdate = true;
    this.waterMat.color.set(w.water); this.waterMat.emissive.set(shade(w.water, -0.6));
  }
  /** the sky for a time of day (eased in over a few seconds unless `now`) */
  setTime(w: World, t: TimeOfDay, fogMod: boolean, now = false) {
    this.tgt = lookFor(w, t, fogMod);
    if (now) this.cur = { ...this.tgt, sunDir: this.tgt.sunDir.clone() };
  }
  /** forget everything laid (a new run: the odometer starts again) */
  reset(W0: number) {
    for (const list of Object.values(this.pools)) for (const p of list) p.clear();
    this.laid = { prop: W0 - 340, land: W0 - 420, set: W0 - 340, rail: W0 - 340, deck: W0 - 340 };
    this.gates = [];
  }
  /** the checkpoint arch over the road at W */
  addGate(W: number, world: WorldId) {
    const pool = this.pools[`${world}:gate`]?.[0] ?? this.pools[`${this.worlds[0]}:gate`][0];
    this.gates.push({ W, slot: pool.add(0, 0, W) });
  }
  flashSky(k: number) { this.flash = Math.max(this.flash, k); }

  /** the features of the road at W */
  zone(W: number): Zone {
    const r = this.route(W), s = r.set;
    const seg = Math.floor(W / 1500), u = W - seg * 1500, hsh = hash(seg, 17);
    // a section's set piece comes around every 1.5 km (an open stretch may have one too, now and then)
    const bridge = (s === "bridge" && u > 380 && u < 380 + 200 + hsh * 120) || (s === "open" && hsh > 0.8 && u > 700 && u < 860);
    const tunnel = s === "tunnel" && u > 500 && u < 500 + 260 + hsh * 140;
    return {
      set: s, world: r.world, bridge, tunnel, canyon: s === "canyon" && !bridge, town: s === "town" && u > 200 && u < 1200, city: s === "city", coast: s === "coast",
      farm: s === "farm", forest: s === "forest", camp: s === "camp",
    };
  }

  // ---------------------------------------------------------------- per frame
  update(dt: number, t: number, odo: number, cam: THREE.Camera) {
    this.group.position.z = -odo;
    this.odoU.value = odo;
    const ahead = odo + (this.q === "low" ? 200 : 260);
    const R = Math.random;
    const P = (world: WorldId, key: string) => this.pools[`${world}:${key}`] ?? this.pools[`${this.worlds[0]}:${key}`];
    // the set pieces at the road, every few metres
    while (this.laid.set < ahead) {
      const W = (this.laid.set += 6), z = this.zone(W), wid = z.world;
      const k6 = Math.floor(W / 6);
      if (z.tunnel) { P(wid, "tunnel")[0].add(0, 0, W); continue; }
      if (z.bridge) { P(wid, "bridge")[0].add(0, 0, W); if (k6 % 6 === 0) { P(wid, "pier")[0].add(-6, 0, W); P(wid, "pier")[0].add(6, 0, W); } continue; }
      if (z.canyon) for (const s of [-1, 1]) if (k6 % 2 === (s > 0 ? 0 : 1)) { const list = P(wid, "canyon"); list[Math.floor(R() * list.length)].add(s * (18 + R() * 6), 0, W, s > 0 ? Math.PI / 2 : -Math.PI / 2, 1, 0.9 + R() * 0.5); }
      if (z.town && k6 % 2 === 0) for (const s of [-1, 1]) { const list = P(wid, "town"); list[Math.floor(R() * list.length)].add(s * (SHOULDER + 5.5), 0, W, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
      if (z.city && k6 % 3 === 0) for (const s of [-1, 1]) { const list = P(wid, "city"); list[Math.floor(R() * list.length)].add(s * (SHOULDER + 7 + R() * 4), 0, W, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
      if (z.farm && k6 % 4 === 0) for (const s of [-1, 1]) P(wid, "crops")[0].add(s * (SHOULDER + 14), 0, W, 0);
      if (z.camp && k6 % 3 === 0) for (const s of [-1, 1]) { P(wid, "camp")[0].add(s * (SHOULDER + 4 + R() * 2), 0, W, s > 0 ? -Math.PI / 2 : Math.PI / 2); if (k6 % 24 === 0) P(wid, "tower")[0].add(s * (SHOULDER + 12), 0, W, R() * 6); }
      if ((z.canyon || z.coast || z.camp) && k6 % 2 === 0) for (const s of [-1, 1]) P(wid, "guard")[0].add(s * (SHOULDER - 0.3), 0, W, Math.PI / 2);
      if (z.forest && k6 % 1 === 0) { const list = P(wid, "treeline"); if (list.length) for (const s of [-1, 1]) if (R() < 0.85) list[Math.floor(R() * list.length)].add(s * (SHOULDER + 3 + R() * 14), 0, W + R() * 4, R() * 6, 0.8 + R() * 0.5); }
    }
    // the small things by the road
    while (this.laid.prop < ahead) {
      const W = (this.laid.prop += 5 + R() * 7), z = this.zone(W);
      if (z.tunnel || z.bridge || z.city) continue;
      const list = P(z.world, "prop");
      for (const s of [-1, 1]) {
        if (R() < (z.town || z.camp ? 0.7 : 0.25)) continue;
        if (z.coast && s < 0) continue;
        const near = z.canyon ? SHOULDER + 1.5 + R() * 4 : z.town ? SHOULDER + 0.8 + R() * 1.5 : SHOULDER + 1.2 + R() * 30;
        const pk = list[Math.floor(R() * list.length)];
        pk.add(s * near, 0, W + R() * 4, s > 0 ? -Math.PI / 2 + (R() - 0.5) * 0.6 : Math.PI / 2 + (R() - 0.5) * 0.6, 0.85 + R() * 0.4);
      }
    }
    // the big things a little way off
    while (this.laid.land < ahead + 120) {
      const W = (this.laid.land += 34 + R() * 46), z = this.zone(W);
      if (z.tunnel || z.city) continue;
      const list = P(z.world, "land");
      const s = z.coast ? 1 : R() < 0.5 ? -1 : 1;
      const dist = z.canyon ? 60 + R() * 120 : z.bridge ? 70 + R() * 110 : 46 + R() * 150;
      list[Math.floor(R() * list.length)].add(s * dist, z.bridge ? -30 : 0, W, R() * 6, 0.8 + R() * 0.6);
    }
    // the gorges under the bridges are cut out of the ground; a river far below
    this.gorges(odo);
    // the sea along the coast
    const zc = this.zone(odo - 40);
    if (zc.coast) { this.water.visible = true; this.water.position.set(-SHOULDER - 456, 0.08, -200); }
    // old checkpoint gates are forgotten
    for (let i = this.gates.length - 1; i >= 0; i--) if (this.gates[i].W < odo - 400) this.gates.splice(i, 1);
    this.light(dt, t, odo, cam);
  }

  private gorges(odo: number) {
    let n = 0, inG = false, g0 = 0;
    const list = this.gorgeU.value;
    for (let W = odo - 420; W < odo + 300 && n < 2; W += 6) {
      const b = this.zone(W).bridge;
      if (b && !inG) { inG = true; g0 = W; }
      if ((!b || W + 6 >= odo + 300) && inG) { inG = false; list[n].set(g0 - 3 - odo, W + 3 - odo, 600, 0); n++; }
    }
    for (let i = n; i < 2; i++) list[i].set(0, -1, 0, 0);
    if (n > 0) {
      if (!this.zone(odo - 40).coast) { const g = list[0]; this.water.visible = true; this.water.position.set(0, -34, (g.x + g.y) / 2 - 300); }
    } else if (!this.zone(odo - 40).coast) this.water.visible = false;
  }

  private light(dt: number, t: number, odo: number, cam: THREE.Camera) {
    const k = Math.min(1, dt * 0.25), c = this.cur, g = this.tgt;
    for (const key of ["top", "mid", "bot", "fog", "sun", "light", "ground"] as const) { tmpC.set(c[key]).lerp(tmpC2.set(g[key]), k); c[key] = "#" + tmpC.getHexString(); }
    c.lightI += (g.lightI - c.lightI) * k; c.hemiI += (g.hemiI - c.hemiI) * k; c.night += (g.night - c.night) * k; c.aurora += (g.aurora - c.aurora) * k;
    c.fogNear += (g.fogNear - c.fogNear) * k; c.fogFar += (g.fogFar - c.fogFar) * k; c.sunDir.lerp(g.sunDir, k).normalize();
    this.look = c;
    const z = this.zone(odo - 6);
    this.dark += ((z.tunnel ? 0.7 : 0) - this.dark) * Math.min(1, dt * 2.5);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    const d = this.dark, f = this.flash;
    (this.skyU.top.value as THREE.Color).set(c.top).multiplyScalar(1 - d * 0.5 + f * 0.3);
    (this.skyU.mid.value as THREE.Color).set(c.mid).multiplyScalar(1 - d * 0.5 + f * 0.3);
    (this.skyU.bot.value as THREE.Color).set(c.bot).multiplyScalar(1 - d * 0.4 + f * 0.3);
    (this.skyU.sunC.value as THREE.Color).set(c.sun).multiplyScalar((1 - d) * (c.night > 0.5 ? 0.7 : 1));
    (this.skyU.sunD.value as THREE.Vector3).copy(c.sunDir);
    this.skyU.moon.value = c.night > 0.5 ? 1 : 0; this.skyU.aur.value = c.aurora; this.skyU.t.value = t;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(c.fog).multiplyScalar(1 - d * 0.7 + f * 0.35);
    fog.near = z.tunnel ? 14 : c.fogNear; fog.far = z.tunnel ? 160 : c.fogFar * (this.q === "low" ? 0.85 : 1);
    this.hemi.color.set(c.top).lerp(tmpC.set("#ffffff"), 0.6); this.hemi.groundColor.set(c.ground);
    this.hemi.intensity = c.hemiI * (1 - d * 0.35) + f * 1.6;
    this.sun.color.set(c.light); this.sun.intensity = c.lightI * (1 - d * 0.85) + f * 1.2;
    this.fill.color.set(c.mid); this.fill.intensity = 0.45 + c.night * 0.3;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, c.night - 0.2) * (1 - d);
    (this.clouds.material as THREE.MeshBasicMaterial).color.set(c.bot).lerp(tmpC.set("#ffffff"), 0.5).lerp(tmpC.set(c.mid), 0.15).multiplyScalar(1 - c.night * 0.62 - d * 0.4);
    this.matGlow.color.setScalar(0.6 + c.night * 0.4 + d * 0.3);
    this.farGlow.color.setScalar(0.5 + c.night * 0.5);
    this.farLit.color.set(c.fog).lerp(tmpC.set("#ffffff"), 0.55);
    // follow the camera
    const cp = cam.position;
    this.sky.position.copy(cp); this.stars.position.copy(cp);
    this.clouds.position.set(cp.x, 0, cp.z); this.clouds.rotation.y = t * 0.003;
    for (const m of this.farRings) m.position.set(cp.x, 0, cp.z);
    this.ground.position.set(0, 0, cp.z - 300);
    this.road.position.z = cp.z - 330;
    this.sun.position.set(cp.x + c.sunDir.x * 60, cp.y + c.sunDir.y * 60, cp.z + c.sunDir.z * 60);
    this.sun.target.position.set(cp.x, 0, cp.z - 8);
    this.fill.position.set(cp.x - c.sunDir.x * 40, 30, cp.z - c.sunDir.z * 40); this.fill.target.position.set(cp.x, 0, cp.z);
    // the road bends: gently, always changing
    const s = this.bendSeed, u = odo / 1000;
    this.bendT.x = (Math.sin(u * 0.9 + s) * 0.6 + Math.sin(u * 2.3 + s * 2) * 0.4) * 0.00034 * (z.tunnel ? 0.3 : 1);
    this.bendT.y = (Math.sin(u * 1.4 + s * 3) * 0.6 + Math.sin(u * 3.1) * 0.4) * 0.00016 - 0.00004;
    const bu = bendU.value; bu.x += (this.bendT.x - bu.x) * Math.min(1, dt * 0.5); bu.y += (this.bendT.y - bu.y) * Math.min(1, dt * 0.5); bu.z = cp.z;
    this.weatherTick(dt, t, cam, z);
  }

  setWeather(kind: Weather) {
    if (kind === this.wKind) return;
    this.wKind = kind;
    const mat = this.weather.material as THREE.PointsMaterial;
    const cfg: Record<Weather, [string, number, number]> = {
      clear: ["#ffffff", 0, 0.1], dust: ["#E8C8A0", 0.5, 0.16], snow: ["#FFFFFF", 0.95, 0.2], rain: ["#A8C8F0", 0.7, 0.1], leaves: ["#E8A83A", 0.95, 0.22], petals: ["#FFC8DC", 0.95, 0.18],
      embers: ["#FF8A3A", 1, 0.14], ash: ["#8A8A8A", 0.8, 0.16], fireflies: ["#D8FF7A", 1, 0.16], spores: ["#B8FF5A", 0.9, 0.14], sparks: ["#FFD23F", 1, 0.12], stars: ["#E8F0FF", 0.8, 0.12],
    };
    const [col, op, size] = cfg[kind];
    mat.color.set(col); mat.opacity = op; mat.size = size;
    const n = this.wPos.length / 3;
    for (let i = 0; i < n; i++) this.spawnW(i, true);
  }
  private camP = new THREE.Vector3();
  private weatherTick(dt: number, t: number, cam: THREE.Camera, z: Zone) {
    const mat = this.weather.material as THREE.PointsMaterial;
    this.weather.visible = mat.opacity > 0.01 && !z.tunnel;
    if (!this.weather.visible) return;
    this.camP.copy(cam.position);
    const P = this.wPos, V = this.wVel, n = P.length / 3, k = this.wKind, cp = this.camP;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      if (k === "fireflies" || k === "spores" || k === "leaves" || k === "petals") { P[j] += Math.sin(t * 2 + i) * dt * 0.8; P[j + 1] += Math.cos(t * 1.7 + i) * dt * 0.4; }
      if (P[j + 1] < cp.y - 6 || P[j + 1] > cp.y + 18 || P[j + 2] < cp.z - 60 || P[j + 2] > cp.z + 14 || Math.abs(P[j] - cp.x) > 26) this.spawnW(i, false);
    }
    (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  private spawnW(i: number, any: boolean) {
    const P = this.wPos, V = this.wVel, j = i * 3, R = Math.random, k = this.wKind, cp = this.camP;
    P[j] = cp.x + (R() - 0.5) * 50; P[j + 2] = cp.z + (any ? -R() * 70 + 12 : 10 + R() * 4);
    P[j + 1] = cp.y + (k === "rain" || k === "snow" || k === "ash" ? 4 + R() * 12 : (R() - 0.4) * 14);
    const fall = k === "rain" ? -20 : k === "snow" ? -2.4 : k === "ash" ? -1.2 : k === "embers" || k === "sparks" ? 1.8 : k === "leaves" || k === "petals" ? -1.4 : 0.05;
    // the truck drives forward: everything streams back past the camera
    V[j] = (R() - 0.5) * 1.2 + (k === "dust" ? -4 : 0); V[j + 1] = fall * (0.8 + R() * 0.4); V[j + 2] = -24 - R() * 8;
  }

  dispose() {
    for (const list of Object.values(this.pools)) for (const p of list) p.dispose();
    for (const m of this.farRings) { m.geometry.dispose(); m.removeFromParent(); }
    for (const m of [this.sky, this.ground, this.road, this.water]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); }
    this.clouds.geometry.dispose(); (this.clouds.material as THREE.Material).dispose(); this.clouds.removeFromParent();
    for (const pts of [this.stars, this.weather]) { pts.geometry.dispose(); (pts.material as THREE.Material).dispose(); pts.removeFromParent(); }
    this.gTex?.dispose(); this.rTex?.dispose();
    this.matLit.dispose(); this.matGlow.dispose(); this.farLit.dispose(); this.farGlow.dispose();
    this.scene.remove(this.group, this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
  }
}
export const roadRgb = (w: World) => rgb(w.road.asphalt);
