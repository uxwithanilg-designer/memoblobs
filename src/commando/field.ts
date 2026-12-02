// Cubeland Commando — the battlefield. An open valley floor 84 m across made of real blocks (one instanced cube per
// square metre, grass, sand, snow or stone with dirt sides, dirt paths and flowers), cover laid out by the stage's seed,
// Rift portals round the edges that the Legion pours out of, and beyond it the region's landscape (scenery.ts) under
// a sky dome with its sun or moon, stars and aurora, voxel clouds, the light of the hour, fog, the weather falling
// round the camera — and the Rift itself, a glowing crack across the sky. Two things make this ground alive:
//  - the Blight: a purple corruption that spreads block by block from the portals and the mobs that walk it, glowing
//    in veins; mobs on it get faster, and it burns you. Purify it back (totems, kills on it, Ivy's bloom) and the land
//    turns green again. "Cubeland saved" is how much of the valley is clean.
//  - craters: big blasts knock blocks out of the ground.
// It also answers the game's questions: where can you stand (circle against boxes), what does a bullet hit first,
// and which way should a mob walk to reach you (a flow field over a 1 m grid, rebuilt as you move).
import * as THREE from "three";
import { Vox } from "./vox";
import { buildProp } from "./props";
import { buildBackdrop, animate, FIELD, type Anim } from "./scenery";
import { makeRng, mix, rgb, shade, type Rng } from "./util";
import type { Quality } from "@/lib/perf";
import type { StagePlan } from "./stages";
import { worldOf, type TimeOfDay, type Weather, type World } from "./worlds";

export const HALF = FIELD - 1.5;    // where commandos can go
const G = 50;                       // flow-field half size (m)
const N = G * 2;                    // cells per side
const T = FIELD * 2;                // tiles per side

export interface Box { x0: number; z0: number; x1: number; z1: number; h: number; soft: boolean }
export interface Portal { x: number; z: number; nx: number; nz: number; ox: number; oz: number }
export interface Spot { x: number; z: number }
export interface Flow { cx: number; cz: number; d: Uint16Array; t: number }
export interface Look { top: string; mid: string; bot: string; fog: string; sun: string; light: string; hemiI: number; lightI: number; night: number; sunDir: THREE.Vector3; near: number; far: number; aurora: number }

export function lookFor(w: World, time: TimeOfDay, weather: Weather): Look {
  const s = w.sky;
  let top = s.top, mid = s.mid, bot = s.bot, fog = s.fog, sun = s.sun, light = s.light, lightI = 2.5, hemiI = 1.45, night = 0;
  const sunDir = new THREE.Vector3(0.45, 0.8, 0.35);
  const base = w.time;
  if (time !== base) {
    if (time === "golden") { top = mix(s.top, "#4A6AD0", 0.4); mid = mix(s.mid, "#FFB07A", 0.55); bot = mix(s.bot, "#FFC88A", 0.7); fog = mix(fog, "#F0B888", 0.55); light = mix(light, "#FFC07A", 0.6); sun = "#FFE0A0"; }
    if (time === "dusk") { top = mix(s.top, "#1E2058", 0.6); mid = mix(s.mid, "#B0507A", 0.55); bot = mix(s.bot, "#FF8A5A", 0.6); fog = mix(fog, "#7A4A6A", 0.55); light = mix(light, "#FF9A7A", 0.5); sun = "#FFB08A"; }
    if (time === "night") { top = mix(s.top, "#050816", 0.85); mid = mix(s.mid, "#121A46", 0.85); bot = mix(s.bot, "#2A2E66", 0.8); fog = mix(fog, "#141A38", 0.8); light = mix(light, "#9DB4FF", 0.7); sun = "#E8EEFF"; }
    if (time === "day") { top = mix(s.top, "#3A86E8", 0.6); mid = mix(s.mid, "#9ACCF0", 0.6); bot = mix(s.bot, "#E4F0F8", 0.6); fog = mix(fog, "#CFE2F0", 0.55); light = mix(light, "#FFF6E8", 0.6); sun = "#FFFBE8"; }
  }
  if (time === "golden") { sunDir.set(-0.7, 0.32, -0.6); lightI = 2.4; }
  if (time === "dusk") { sunDir.set(0.75, 0.2, -0.6); lightI = 1.9; hemiI = 1.5; night = 0.3; }
  if (time === "night") { sunDir.set(-0.35, 0.65, -0.65); lightI = 1.7; hemiI = 1.75; night = 1; }
  let near = 90, far = 520;
  if (weather === "mist") { near = 30; far = 230; } else if (weather === "sand" || weather === "spores" || weather === "ash" || weather === "rain") { near = 50; far = 340; } else if (weather === "snow") { near = 50; far = 360; }
  if (w.land.shape === "cave") { near = 40; far = 260; }
  if (time === "day" && base === "night") { fog = mix(fog, s.top, 0.35); hemiI = 1.25; }
  return { top, mid, bot, fog, sun, light, hemiI, lightI, night, sunDir: sunDir.normalize(), near, far, aurora: (w.id === "aurora" && time !== "day") ? 1.2 : (w.id === "frostpeak" && time === "night") ? 0.8 : w.id === "crystal" ? 0.5 : w.id === "rift" ? 0.35 : 0 };
}

// ------------------------------------------------------------------ the sky, with the Rift across it
const SKY_VS = "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }";
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunC; uniform vec3 sunD; uniform float moon; uniform float aur; uniform float t;
uniform vec3 riftC; uniform vec3 riftD; uniform float riftK; uniform float cave;
varying vec3 vP;
float hash(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float h = vP.y;
  vec3 c = h > 0.06 ? mix(mid, top, smoothstep(0.06, 0.62, h)) : mix(bot, mid, smoothstep(-0.06, 0.06, h));
  float s = max(dot(vP, sunD), 0.0);
  vec3 ax = normalize(cross(sunD, vec3(0.0, 1.0, 0.0))); vec3 ay = cross(ax, sunD);
  vec2 q = vec2(dot(vP, ax), dot(vP, ay)) / (0.06 + moon * 0.02);
  float disc = step(abs(q.x), 1.0) * step(abs(q.y), 1.0) * step(0.0, s);
  float crater = moon * step(0.45, fract(q.x * 1.5 + 0.2)) * step(0.55, fract(q.y * 1.5 + 0.6)) * 0.35;
  c += (1.0 - cave) * sunC * (disc * (1.6 - crater) + pow(s, 18.0) * 0.55 + pow(s, 3.0) * 0.16);
  if (aur > 0.0) {
    float band = sin(vP.x * 6.0 + t * 0.15 + sin(vP.z * 4.0 + t * 0.1) * 1.5) * 0.5 + 0.5;
    float a = smoothstep(0.22, 0.42, h) * smoothstep(0.85, 0.5, h) * pow(band, 3.0);
    c += aur * a * mix(vec3(0.2, 1.0, 0.6), vec3(0.75, 0.3, 1.0), band) * 0.7;
  }
  // the Rift: a jagged glowing crack, a halo round it, sparks drifting out of it
  vec3 rx = normalize(cross(riftD, vec3(0.0, 1.0, 0.0))); vec3 ry = cross(rx, riftD);
  float fw = max(dot(vP, riftD), 0.0);
  vec2 u = vec2(dot(vP, rx), dot(vP, ry));
  float path = sin(u.x * 9.0) * 0.05 + sin(u.x * 23.0 + 1.3) * 0.022 + sin(u.x * 51.0) * 0.008;
  float dist = abs(u.y - path);
  float len = smoothstep(0.62, 0.3, abs(u.x)) * step(0.2, fw);
  float pulse = 0.8 + 0.2 * sin(t * 1.7) + 0.08 * sin(t * 5.3);
  float core = smoothstep(0.0045 + riftK * 0.002, 0.0, dist) * len;
  float glow = pow(smoothstep(0.09 + riftK * 0.03, 0.0, dist), 2.0) * len;
  float halo = smoothstep(0.42, 0.0, dist) * smoothstep(0.75, 0.2, abs(u.x)) * step(0.2, fw);
  // little shards of the sky breaking away along the edges
  float shard = step(0.985, hash(floor(u.x * 60.0) * 3.1 + floor((u.y - path) * 40.0))) * smoothstep(0.06, 0.02, dist) * len;
  float spark = step(0.995, hash(floor(u.x * 90.0) + floor(t * 3.0))) * smoothstep(0.12, 0.0, abs(u.y - path - 0.04 * sin(t + u.x * 20.0))) * len;
  vec3 rift = riftC * (glow * 1.6 + halo * 0.28 + shard * 0.9 + spark * 1.2) * pulse + mix(vec3(1.0, 0.85, 1.0), riftC, 0.25) * core * 1.1;
  c = c * (1.0 - halo * 0.25 * riftK) + (1.0 - cave * 0.6) * rift * riftK;
  gl_FragColor = vec4(c, 1.0);
}`;
const col = (h: string) => { const [r, g, b] = rgb(h); return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(); };

// ------------------------------------------------------------------ weather round the camera
interface WeatherCfg { n: number; size: [number, number, number]; color: string; glow: boolean; fall: number; drift: number; wobble: number; spin: boolean }
const WEATHER: Partial<Record<Weather, WeatherCfg>> = {
  rain: { n: 520, size: [0.03, 0.9, 0.03], color: "#AEC8F0", glow: false, fall: 24, drift: 1.5, wobble: 0, spin: false },
  snow: { n: 420, size: [0.12, 0.12, 0.12], color: "#F4F8FF", glow: false, fall: 2.2, drift: 1.2, wobble: 1.2, spin: true },
  ash: { n: 300, size: [0.12, 0.12, 0.12], color: "#6A6A70", glow: false, fall: 1.4, drift: 1.6, wobble: 1, spin: true },
  embers: { n: 260, size: [0.1, 0.1, 0.1], color: "#FF8A2A", glow: true, fall: -1.6, drift: 1.4, wobble: 1.4, spin: true },
  fireflies: { n: 140, size: [0.12, 0.12, 0.12], color: "#D8FF6A", glow: true, fall: 0, drift: 0.6, wobble: 1.6, spin: false },
  sand: { n: 360, size: [0.5, 0.04, 0.04], color: "#E8C890", glow: false, fall: 0.6, drift: 11, wobble: 0.5, spin: false },
  spores: { n: 220, size: [0.12, 0.12, 0.12], color: "#C84AFF", glow: true, fall: -0.5, drift: 0.8, wobble: 1.4, spin: true },
  petals: { n: 200, size: [0.18, 0.04, 0.14], color: "#FFB0C8", glow: false, fall: 1.4, drift: 1.6, wobble: 1.6, spin: true },
  leaves: { n: 150, size: [0.22, 0.04, 0.18], color: "#8AC84A", glow: false, fall: 1.6, drift: 1.8, wobble: 1.6, spin: true },
  sparkles: { n: 160, size: [0.08, 0.08, 0.08], color: "#9AF4FF", glow: true, fall: -0.3, drift: 0.4, wobble: 1.2, spin: true },
};

// ------------------------------------------------------------------ the block tiles
/** one texture: the top of a block (grey detail, tinted per block) on the left, the side (dirt, with a fringe of the top) on the right */
function tileTex(r: Rng) {
  const W = 32, H = 16, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 4, side = i >= 16;
    let v = 0.82 + (r() - 0.5) * 0.22, a = 255;
    if (!side) { if (i === 0 || j === 0) v *= 0.9; if (i === 15 || j === 15) v *= 0.8; if (r() < 0.05) v = 1.0; }
    else { const fringe = j < 3 + (r() < 0.4 ? 1 : 0); a = fringe ? 255 : 0; v = fringe ? 0.85 + (r() - 0.5) * 0.18 : 0.78 + (r() - 0.5) * 0.3; if (!fringe && r() < 0.06) v = 0.55; }
    img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(Math.min(1, v) * 255); img.data[k + 3] = a;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  return t;
}
/** a 1 m block whose top uses the left half of the texture and whose sides use the right half (top of block at y = 0) */
function tileGeo() {
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, -0.5, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute, nr = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) { const top = nr.getY(i) > 0.5; uv.setX(i, uv.getX(i) * 0.5 + (top ? 0 : 0.5)); }
  uv.needsUpdate = true;
  return g;
}

export class Field {
  readonly group = new THREE.Group();
  readonly w: World; readonly look: Look;
  readonly boxes: Box[] = []; readonly portals: Portal[] = []; readonly spots: Spot[] = [];
  readonly hemi: THREE.HemisphereLight; readonly sun: THREE.DirectionalLight;
  readonly gravity: number;
  /** blight per tile, 0..1 */
  readonly blight = new Float32Array(T * T);
  /** how deep each tile has been blasted (0 or 1) */
  private dug = new Uint8Array(T * T);
  saved = 1;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points | null = null; private clouds: THREE.InstancedMesh; private cloudD: Float32Array;
  private wx: THREE.InstancedMesh | null = null; private wxCfg: WeatherCfg | null = null; private wxD: Float32Array | null = null;
  private anims: Anim[] = []; private water: THREE.Mesh | null = null; private waterBase = 0;
  private tiles: THREE.InstancedMesh; private bAttr: THREE.InstancedBufferAttribute; private tileU: { t: THREE.IUniform; pulse: THREE.IUniform };
  private flowers: THREE.InstancedMesh; private flowerCell: Int32Array; private flowerM: Float32Array;
  private blocked = new Uint8Array(N * N);
  private flows: Flow[] = [];
  private disposables: { dispose(): void }[] = [];
  private bDirty = true; private bT = 0; private spreadT = 0;
  private blightSrc: { x: number; z: number; r: number; k: number }[] = [];
  readonly heightAt: (x: number, z: number) => number;

  constructor(private scene: THREE.Scene, plan: StagePlan, q: Quality, shadows: boolean, phone: boolean, private mats: { lit: THREE.Material; glow: THREE.Material }) {
    const w = worldOf(plan.world); this.w = w;
    this.gravity = plan.mods.includes("lowgrav") ? 0.6 : w.gravity;
    const r = makeRng(plan.seed ^ 0x5bd1e995);
    const night = plan.time === "night" ? 1 : plan.time === "dusk" ? 0.4 : 0;
    const L = lookFor(w, plan.time, plan.weather); this.look = L;
    scene.add(this.group);

    // light, fog and sky
    scene.fog = new THREE.Fog(L.fog, L.near, L.far);
    this.hemi = new THREE.HemisphereLight(L.light, shade(w.ground[0], -0.3), L.hemiI);
    this.sun = new THREE.DirectionalLight(L.light, L.lightI);
    this.sun.position.copy(L.sunDir).multiplyScalar(90); this.sun.target.position.set(0, 0, 0);
    if (shadows) {
      this.sun.castShadow = true; const sc = this.sun.shadow.camera; sc.left = -50; sc.right = 50; sc.top = 50; sc.bottom = -50; sc.near = 10; sc.far = 240;
      this.sun.shadow.mapSize.set(q === "high" ? 2048 : 1024, q === "high" ? 2048 : 1024); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    }
    this.group.add(this.hemi, this.sun, this.sun.target);
    const riftA = (plan.seed % 628) / 100;
    const cave = w.land.shape === "cave" ? 1 : 0;
    const skyM = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: col(L.top) }, mid: { value: col(L.mid) }, bot: { value: col(L.bot) }, sunC: { value: col(L.sun) }, sunD: { value: L.sunDir.clone() }, moon: { value: night >= 1 ? 1 : 0 }, aur: { value: L.aurora }, t: { value: 0 },
        riftC: { value: col(w.rift) }, riftD: { value: new THREE.Vector3(Math.sin(riftA), 0.55, -Math.cos(riftA)).normalize() }, riftK: { value: 1 }, cave: { value: cave },
      },
    });
    this.skyU = skyM.uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyM); this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    this.group.add(this.sky); this.disposables.push(this.sky.geometry, skyM);
    if ((night >= 0.4 || w.id === "rift") && !cave) {
      const n = 900, P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, h = 0.08 + r() * 0.9, rr = Math.sqrt(1 - h * h); P[i * 3] = Math.cos(a) * rr * 850; P[i * 3 + 1] = h * 850; P[i * 3 + 2] = Math.sin(a) * rr * 850; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3));
      const m = new THREE.PointsMaterial({ color: "#FFFFFF", size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: night >= 1 ? 0.9 : 0.5 });
      this.stars = new THREE.Points(g, m); this.stars.frustumCulled = false; this.group.add(this.stars); this.disposables.push(g, m);
    }
    // clouds: chunky voxel puffs drifting overhead
    const cv = new Vox();
    cv.box(-6, 0, -3, 6, 2.4, 3, "#FFFFFF", { ao: 0.25 }); cv.box(-3.6, 2.4, -2, 4, 4.2, 2.2, "#FFFFFF"); cv.box(-8, 0, -2, -5, 1.6, 2, "#FFFFFF"); cv.box(5, 0.4, -2.4, 8.6, 2, 1.6, "#FFFFFF");
    const cm = new THREE.MeshLambertMaterial({ vertexColors: true, color: mix(L.mid, "#FFFFFF", night >= 1 ? 0.15 : 0.75), transparent: true, opacity: cave ? 0 : night >= 1 ? 0.35 : 0.92, fog: true });
    this.clouds = new THREE.InstancedMesh(cv.geometry(), cm, 16); this.clouds.frustumCulled = false;
    this.cloudD = new Float32Array(16 * 4);
    for (let i = 0; i < 16; i++) { this.cloudD[i * 4] = (r() - 0.5) * 900; this.cloudD[i * 4 + 1] = 80 + r() * 70; this.cloudD[i * 4 + 2] = (r() - 0.5) * 900; this.cloudD[i * 4 + 3] = 1.8 + r() * 2.6; }
    this.group.add(this.clouds); this.disposables.push(this.clouds.geometry, cm, this.clouds);

    // the landscape round the valley
    const bd = buildBackdrop(w, night >= 1, mats, plan.seed ^ 0x2468ace, q);
    this.group.add(bd.group); this.anims = bd.anims; this.heightAt = bd.heightAt;
    bd.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.disposables.push((o as THREE.Mesh).geometry); });
    // low ground under it all (or the sea / the lava)
    const under = new THREE.MeshLambertMaterial({ color: bd.water ? shade(bd.water.color, -0.45) : shade(w.land.top[0], -0.1) });
    const ug = new THREE.PlaneGeometry(2400, 2400); ug.rotateX(-Math.PI / 2);
    const um = new THREE.Mesh(ug, under); um.position.y = bd.water ? -4 : -0.05; this.group.add(um); this.disposables.push(ug, under);
    if (bd.water) {
      const wm = bd.water.lava ? new THREE.MeshBasicMaterial({ color: bd.water.color, toneMapped: false }) : new THREE.MeshLambertMaterial({ color: bd.water.color, emissive: shade(bd.water.color, -0.55), transparent: true, opacity: 0.9 });
      const wg = new THREE.PlaneGeometry(2400, 2400, 1, 1); wg.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(wg, wm); this.waterBase = bd.water.y; this.water.position.y = bd.water.y; this.group.add(this.water); this.disposables.push(wg, wm);
    }

    // the valley floor: a block per square metre
    const tex = tileTex(r);
    const tm = new THREE.MeshLambertMaterial({ map: tex });
    const tileU = { t: { value: 0 }, pulse: { value: 1 }, dirt: { value: col(w.dirt) }, rift: { value: col(w.rift) } };
    this.tileU = tileU;
    tm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: tileU.t, uPulse: tileU.pulse, uDirt: tileU.dirt, uRift: tileU.rift });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aB;\nvarying float vB;\nvarying float vSide;\nvarying vec2 vCell;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvB = aB;\nvSide = normal.y > 0.5 ? 0.0 : 1.0;\nvCell = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uT; uniform float uPulse; uniform vec3 uDirt; uniform vec3 uRift;\nvarying float vB;\nvarying float vSide;\nvarying vec2 vCell;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }")
        .replace("#include <color_fragment>", `float tintM = diffuseColor.a; diffuseColor.a = 1.0;
#ifdef USE_COLOR
  vec3 tint = vColor;
#else
  vec3 tint = vec3(1.0);
#endif
  float lum = diffuseColor.r;
  diffuseColor.rgb = vSide > 0.5 && tintM < 0.5 ? uDirt * lum * 1.15 : tint * lum * 1.18;
  float bl = smoothstep(0.05, 0.95, vB);
  vec3 blc = mix(vec3(0.11, 0.05, 0.18), vec3(0.32, 0.1, 0.42), lum * lum);
  diffuseColor.rgb = mix(diffuseColor.rgb, blc, bl * (vSide > 0.5 && tintM < 0.5 ? 0.5 : 1.0));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  float vein = step(0.9, lum) + step(0.97, h21(floor(vCell * 1.0) + floor(vMapUv * 16.0)));
  totalEmissiveRadiance += uRift * vein * smoothstep(0.35, 1.0, vB) * (0.55 + 0.45 * sin(uT * 2.2 + vCell.x * 0.4 + vCell.y * 0.3)) * uPulse * 0.9;`);
    };
    const tg = tileGeo();
    this.tiles = new THREE.InstancedMesh(tg, tm, T * T); this.tiles.receiveShadow = shadows; this.tiles.frustumCulled = false;
    this.bAttr = new THREE.InstancedBufferAttribute(this.blight, 1); this.bAttr.setUsage(THREE.DynamicDrawUsage);
    tg.setAttribute("aB", this.bAttr);
    const o = new THREE.Object3D(), c = new THREE.Color();
    // paths: a cross and a ring of dirt-path blocks, worn in
    const pathAt = (x: number, z: number) => { const ax = Math.abs(x), az = Math.abs(z), rr = Math.hypot(x, z); return (ax < 1.6 && az > 6) || (az < 1.6 && ax > 6) || Math.abs(rr - 15) < 1.1; };
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const x = i - FIELD + 0.5, z = j - FIELD + 0.5, k = j * T + i;
      o.position.set(x, 0, z); o.updateMatrix(); this.tiles.setMatrixAt(k, o.matrix);
      const path = pathAt(x, z) && r() < 0.86;
      c.set(path ? shade(w.path, (r() - 0.5) * 0.12) : shade(w.ground[Math.floor(r() * 3)], (r() - 0.5) * 0.1));
      this.tiles.setColorAt(k, c);
    }
    this.group.add(this.tiles); this.disposables.push(tg, tm, tex);

    // flowers and tufts on the clean grass (they wilt on the Blight)
    const fv = new Vox(); fv.box(-0.03, 0, -0.03, 0.03, 0.3, 0.03, "#3A8A2A"); fv.box(-0.1, 0.26, -0.1, 0.1, 0.4, 0.1, "#FFFFFF", { ao: 0 }); fv.box(-0.04, 0.4, -0.04, 0.04, 0.44, 0.04, "#FFE87A", { ao: 0 });
    const nF = phone ? 260 : 520;
    this.flowers = new THREE.InstancedMesh(fv.geometry(), mats.lit, nF); this.flowers.frustumCulled = false;
    this.flowerCell = new Int32Array(nF); this.flowerM = new Float32Array(nF * 4);
    let fi = 0;
    for (let t = 0; t < nF * 4 && fi < nF; t++) {
      const x = (r() - 0.5) * (FIELD * 2 - 2), z = (r() - 0.5) * (FIELD * 2 - 2);
      if (pathAt(x, z)) continue;
      const s = 0.8 + r() * 0.6; o.position.set(x, 0, z); o.rotation.set(0, r() * 6, 0); o.scale.setScalar(s); o.updateMatrix();
      this.flowers.setMatrixAt(fi, o.matrix); this.flowers.setColorAt(fi, c.set(w.flowers[Math.floor(r() * w.flowers.length)]));
      this.flowerCell[fi] = this.tileIndex(x, z); this.flowerM[fi * 4] = x; this.flowerM[fi * 4 + 1] = z; this.flowerM[fi * 4 + 2] = s; this.flowerM[fi * 4 + 3] = o.rotation.y;
      fi++;
    }
    this.flowers.count = fi; this.group.add(this.flowers); this.disposables.push(this.flowers.geometry);

    // Rift portals round the edges (always the four sides; more as stages get harder)
    const nP = plan.d > 0.55 ? 8 : plan.d > 0.22 ? 6 : 4;
    const pAt = (side: number, along: number) => {
      const nx = side === 1 ? -1 : side === 3 ? 1 : 0, nz = side === 0 ? 1 : side === 2 ? -1 : 0; // inward
      const E = FIELD - 2.5;
      const x = side === 1 ? E : side === 3 ? -E : along, z = side === 0 ? -E : side === 2 ? E : along;
      this.portals.push({ x, z, nx, nz, ox: x - nx * 4, oz: z - nz * 4 });
    };
    for (let s = 0; s < 4; s++) pAt(s, 0);
    if (nP > 4) { pAt(0, -24); pAt(2, 24); }
    if (nP > 6) { pAt(1, -24); pAt(3, 24); }
    const lit = new Vox(), glow = new Vox();
    for (const p of this.portals) {
      const ry = Math.atan2(p.nx, p.nz);
      const m = new THREE.Matrix4().makeRotationY(ry); m.setPosition(p.x - p.nx * 1.5, 0, p.z - p.nz * 1.5);
      lit.m = m; glow.m = m;
      // a broken frame of dark blocks round a glowing doorway
      for (const sx of [-1, 1]) for (let y = 0; y < 5; y++) lit.box(sx * 2.4 - 0.5, y, -0.5, sx * 2.4 + 0.5, y + 1, 0.5, y % 2 ? "#2A2038" : "#342848", { ao: 0.1 });
      for (let x = -2; x <= 2; x++) lit.box(x - 0.5, 5, -0.5, x + 0.5, 6, 0.5, "#2A2038");
      glow.box(-1.9, 0, -0.15, 1.9, 5, 0.15, w.rift); glow.box(-1.2, 0.6, -0.2, 1.2, 4.4, 0.2, "#F4E8FF");
      for (const sx of [-1, 1]) glow.box(sx * 2.4 - 0.2, 6, -0.2, sx * 2.4 + 0.2, 6.5, 0.2, w.rift);
      lit.m = null; glow.m = null;
      this.boxes.push({ x0: p.x - p.nx * 1.5 - (p.nz ? 2.9 : 0.6), z0: p.z - p.nz * 1.5 - (p.nx ? 2.9 : 0.6), x1: p.x - p.nx * 1.5 + (p.nz ? -1.9 : 0.6), z1: p.z - p.nz * 1.5 + (p.nx ? -1.9 : 0.6), h: 6, soft: false });
      this.boxes.push({ x0: p.x - p.nx * 1.5 + (p.nz ? 1.9 : -0.6), z0: p.z - p.nz * 1.5 + (p.nx ? 1.9 : -0.6), x1: p.x - p.nx * 1.5 + (p.nz ? 2.9 : 0.6), z1: p.z - p.nz * 1.5 + (p.nx ? 2.9 : 0.6), h: 6, soft: false });
      this.blightSrc.push({ x: p.x, z: p.z, r: 3.5, k: 1 });
    }

    // cover: props on a seeded 4 m grid, leaving the middle, the portal lanes and room for jobs
    const want = Math.round(26 * w.cover + plan.d * 6);
    const cells: [number, number][] = [];
    for (let gz = -9; gz < 9; gz++) for (let gx = -9; gx < 9; gx++) cells.push([gx * 4 + 2, gz * 4 + 2]);
    const lane = (x: number, z: number) => this.portals.some((p) => { const t = (x - p.x) * p.nx + (z - p.z) * p.nz, side = Math.abs((x - p.x) * p.nz - (z - p.z) * p.nx); return t > -3 && t < 16 && side < 4.6; });
    const sh = cells.map((cc) => ({ cc, k: r() })).sort((a, b) => a.k - b.k).map((oo) => oo.cc);
    let placed = 0;
    for (const [cx, cz] of sh) {
      if (placed >= want) break;
      if (Math.hypot(cx, cz) < 9 || lane(cx, cz) || Math.abs(cx) > 35 || Math.abs(cz) > 35) continue;
      if (Math.abs(cx) < 5 && Math.abs(cz) < 34 && r() < 0.7) continue;
      if (Math.abs(cz) < 5 && Math.abs(cx) < 34 && r() < 0.7) continue;
      const kind = w.props[Math.floor(r() * w.props.length)];
      const rot = Math.floor(r() * 4), m = new THREE.Matrix4().makeRotationY(rot * Math.PI / 2); m.setPosition(cx + (r() - 0.5) * 1.2, 0, cz + (r() - 0.5) * 1.2);
      lit.m = m; glow.m = m;
      const out = buildProp(kind, lit, glow, r, w);
      lit.m = null; glow.m = null;
      const hx = rot % 2 ? out.hz : out.hx, hz = rot % 2 ? out.hx : out.hz, px = m.elements[12], pz = m.elements[14];
      this.boxes.push({ x0: px - hx, z0: pz - hz, x1: px + hx, z1: pz + hz, h: out.h, soft: !!out.soft });
      placed++;
    }
    const litM = new THREE.Mesh(lit.geometry(), mats.lit); litM.castShadow = shadows; litM.receiveShadow = shadows; litM.frustumCulled = false;
    const glowM = new THREE.Mesh(glow.geometry(), mats.glow); glowM.frustumCulled = false;
    this.group.add(litM, glowM); this.disposables.push(litM.geometry, glowM.geometry);

    // places for jobs: open ground, well apart
    for (let t = 0; t < 500 && this.spots.length < 16; t++) {
      const x = (r() - 0.5) * 64, z = (r() - 0.5) * 64;
      if (Math.hypot(x, z) < 8 || this.hitsBox(x, z, 3.2) || this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 11)) continue;
      this.spots.push({ x, z });
    }

    // weather
    const cfg = WEATHER[plan.weather];
    if (cfg) {
      const n = Math.round(cfg.n * (phone ? 0.5 : q === "low" ? 0.6 : 1));
      const g = new THREE.BoxGeometry(cfg.size[0], cfg.size[1], cfg.size[2]);
      const m = cfg.glow ? new THREE.MeshBasicMaterial({ color: cfg.color, toneMapped: false, fog: false }) : new THREE.MeshLambertMaterial({ color: cfg.color, emissive: shade(cfg.color, -0.6) });
      this.wx = new THREE.InstancedMesh(g, m, n); this.wx.frustumCulled = false; this.wx.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.wxCfg = cfg; this.wxD = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) { this.wxD[i * 5] = (r() - 0.5) * 60; this.wxD[i * 5 + 1] = r() * 26; this.wxD[i * 5 + 2] = (r() - 0.5) * 60; this.wxD[i * 5 + 3] = r() * 100; this.wxD[i * 5 + 4] = 0.6 + r() * 0.8; }
      this.group.add(this.wx); this.disposables.push(g, m, this.wx);
    }

    // a little Blight to start with round the portals (more on harder stages)
    for (const p of this.portals) this.addBlight(p.x + p.nx * 3, p.z + p.nz * 3, 3 + plan.d * 4, 1);
    this.buildGrid();
  }

  // ---------------------------------------------------------------- the Blight
  tileIndex(x: number, z: number) { const i = Math.floor(x + FIELD), j = Math.floor(z + FIELD); if (i < 0 || j < 0 || i >= T || j >= T) return -1; return j * T + i; }
  blightAt(x: number, z: number) { const k = this.tileIndex(x, z); return k < 0 ? 0 : this.blight[k]; }
  /** spread the Blight over a disc (amount per call, falling off to the edge) */
  addBlight(x: number, z: number, r: number, amount: number) {
    const B = this.blight;
    for (let j = Math.max(0, Math.floor(z + FIELD - r)); j <= Math.min(T - 1, Math.floor(z + FIELD + r)); j++) for (let i = Math.max(0, Math.floor(x + FIELD - r)); i <= Math.min(T - 1, Math.floor(x + FIELD + r)); i++) {
      const dx = i - FIELD + 0.5 - x, dz = j - FIELD + 0.5 - z, d = Math.hypot(dx, dz); if (d > r) continue;
      const k = j * T + i; B[k] = Math.min(1, B[k] + amount * (1 - (d / r) * 0.6));
    }
    this.bDirty = true;
  }
  /** cleanse a disc; returns how many blocks turned clean */
  purify(x: number, z: number, r: number, amount: number) {
    const B = this.blight; let n = 0;
    for (let j = Math.max(0, Math.floor(z + FIELD - r)); j <= Math.min(T - 1, Math.floor(z + FIELD + r)); j++) for (let i = Math.max(0, Math.floor(x + FIELD - r)); i <= Math.min(T - 1, Math.floor(x + FIELD + r)); i++) {
      const dx = i - FIELD + 0.5 - x, dz = j - FIELD + 0.5 - z; if (dx * dx + dz * dz > r * r) continue;
      const k = j * T + i; if (B[k] <= 0) continue;
      const was = B[k]; B[k] = Math.max(0, B[k] - amount); if (was > 0.5 && B[k] <= 0.5) n++;
    }
    this.bDirty = true;
    return n;
  }
  /** wipe a share of all Blight (phase cleared) */
  purifyAll(k: number) { const B = this.blight; for (let i = 0; i < B.length; i++) B[i] = Math.max(0, B[i] - k); this.bDirty = true; }
  /** the Blight creeps: blocks next to blighted blocks catch it, slowly */
  private spread(dt: number, rate: number) {
    const B = this.blight, r = rate * dt;
    for (const s of this.blightSrc) this.addBlight(s.x, s.z, s.r, 0.05 * s.k * dt * rate);
    for (let n = 0; n < 70; n++) {
      const k = (Math.random() * B.length) | 0;
      if (B[k] < 0.6) continue;
      const i = k % T, j = (k / T) | 0, di = Math.floor(Math.random() * 3) - 1, dj = Math.floor(Math.random() * 3) - 1;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= T || nj >= T) continue;
      const nk = nj * T + ni; B[nk] = Math.min(1, B[nk] + r * 0.35);
    }
    this.bDirty = true;
  }
  /** a portal that stops being a portal (sealed / phase over) */
  setSourceOn(i: number, on: boolean) { if (this.blightSrc[i]) this.blightSrc[i].k = on ? 1 : 0; }
  get sourceCount() { return this.blightSrc.length; }

  // ---------------------------------------------------------------- craters
  /** knock the blocks out of the ground in a small radius */
  dig(x: number, z: number, r: number) {
    const o = new THREE.Object3D(); let any = false;
    for (let j = Math.max(0, Math.floor(z + FIELD - r)); j <= Math.min(T - 1, Math.floor(z + FIELD + r)); j++) for (let i = Math.max(0, Math.floor(x + FIELD - r)); i <= Math.min(T - 1, Math.floor(x + FIELD + r)); i++) {
      const tx = i - FIELD + 0.5, tz = j - FIELD + 0.5; if (Math.hypot(tx - x, tz - z) > r) continue;
      const k = j * T + i; if (this.dug[k]) continue;
      if (this.hitsBox(tx, tz, 0.4)) continue;
      this.dug[k] = 1; any = true;
      o.position.set(tx, -0.85, tz); o.updateMatrix(); this.tiles.setMatrixAt(k, o.matrix);
    }
    if (any) this.tiles.instanceMatrix.needsUpdate = true;
    return any;
  }
  groundAt(x: number, z: number) { const k = this.tileIndex(x, z); return k >= 0 && this.dug[k] ? -0.85 : 0; }

  // ---------------------------------------------------------------- per frame
  private _o = new THREE.Object3D();
  update(dt: number, t: number, cam: THREE.Vector3, blightRate: number, wisp: (x: number, z: number) => void) {
    this.skyU.t.value = t; this.tileU.t.value = t;
    this.sky.position.copy(cam); if (this.stars) this.stars.position.copy(cam);
    animate(this.anims, t);
    const o = this._o;
    for (let i = 0; i < 16; i++) {
      const D = this.cloudD; D[i * 4] += dt * 2.2; if (D[i * 4] > 460) D[i * 4] -= 920;
      o.position.set(D[i * 4], D[i * 4 + 1], D[i * 4 + 2]); o.rotation.set(0, 0, 0); o.scale.setScalar(D[i * 4 + 3]); o.updateMatrix(); this.clouds.setMatrixAt(i, o.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    if (this.water) this.water.position.y = this.waterBase + Math.sin(t * 0.6) * 0.06;
    // the Blight creeps and glows; its wisps rise near you
    this.spreadT -= dt;
    if (this.spreadT <= 0 && blightRate > 0) { this.spreadT = 0.25; this.spread(0.25, blightRate); }
    this.bT -= dt;
    if (this.bDirty && this.bT <= 0) {
      this.bT = 0.12; this.bDirty = false; this.bAttr.needsUpdate = true;
      let sum = 0; for (let i = 0; i < this.blight.length; i++) sum += this.blight[i];
      this.saved = 1 - sum / this.blight.length;
      // wilted flowers
      for (let i = 0; i < this.flowers.count; i++) {
        const b = this.blight[this.flowerCell[i]], s = b > 0.45 ? 0.001 : this.flowerM[i * 4 + 2];
        o.position.set(this.flowerM[i * 4], 0, this.flowerM[i * 4 + 1]); o.rotation.set(0, this.flowerM[i * 4 + 3], 0); o.scale.setScalar(s); o.updateMatrix(); this.flowers.setMatrixAt(i, o.matrix);
      }
      this.flowers.instanceMatrix.needsUpdate = true;
    }
    for (let n = 0; n < 3; n++) { const x = cam.x + (Math.random() - 0.5) * 30, z = cam.z + (Math.random() - 0.5) * 30; if (this.blightAt(x, z) > 0.6) wisp(x, z); }
    // weather
    const wx = this.wx, D = this.wxD, cfg = this.wxCfg;
    if (wx && D && cfg) {
      const n = wx.count;
      for (let i = 0; i < n; i++) {
        const k = i * 5;
        D[k + 3] += dt;
        D[k] += (cfg.drift * 0.6 + Math.sin(D[k + 3] * 0.9 + i) * cfg.wobble) * dt;
        D[k + 1] -= cfg.fall * D[k + 4] * dt + (cfg.fall === 0 ? Math.sin(D[k + 3] * 1.3 + i * 0.7) * 0.4 * dt : 0);
        D[k + 2] += Math.cos(D[k + 3] * 0.7 + i) * cfg.wobble * 0.6 * dt;
        let x = D[k] - cam.x, y = D[k + 1]; let z = D[k + 2] - cam.z;
        if (x > 30) x -= 60; else if (x < -30) x += 60;
        if (z > 30) z -= 60; else if (z < -30) z += 60;
        if (y < 0) y += 26; else if (y > 26) y -= 26;
        if (cfg.fall < 20) { const d2 = x * x + z * z; if (d2 < 30 && Math.abs(y - cam.y) < 4) { const Ln = Math.sqrt(d2) || 1; x = x / Ln * 5.5; z = z / Ln * 5.5; } }
        D[k] = x + cam.x; D[k + 1] = y; D[k + 2] = z + cam.z;
        o.position.set(D[k], y, D[k + 2]);
        if (cfg.spin) o.rotation.set(D[k + 3] * 1.3, D[k + 3] * 0.9, 0); else o.rotation.set(0, 0, 0);
        o.scale.setScalar(D[k + 4]); o.updateMatrix(); wx.setMatrixAt(i, o.matrix);
      }
      wx.instanceMatrix.needsUpdate = true;
    }
  }
  /** brighten the Rift in the sky (bosses, surges) */
  setRift(k: number) { this.skyU.riftK.value = k; this.tileU.pulse.value = 0.6 + k * 0.4; }

  // ---------------------------------------------------------------- collisions
  hitsBox(x: number, z: number, r: number) {
    for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return true;
    return false;
  }
  /** push a circle out of the boxes; `inside` keeps it within the valley */
  collide(p: { x: number; z: number }, r: number, inside: boolean, y = 0) {
    for (const b of this.boxes) {
      if (y > b.h - 0.2) continue;
      if (p.x + r <= b.x0 || p.x - r >= b.x1 || p.z + r <= b.z0 || p.z - r >= b.z1) continue;
      const dl = p.x + r - b.x0, dr = b.x1 - (p.x - r), du = p.z + r - b.z0, dd = b.z1 - (p.z - r);
      const m = Math.min(dl, dr, du, dd);
      if (m === dl) p.x -= dl; else if (m === dr) p.x += dr; else if (m === du) p.z -= du; else p.z += dd;
    }
    if (inside) { p.x = Math.max(-HALF, Math.min(HALF, p.x)); p.z = Math.max(-HALF, Math.min(HALF, p.z)); }
    else { p.x = Math.max(-G + 1, Math.min(G - 1, p.x)); p.z = Math.max(-G + 1, Math.min(G - 1, p.z)); }
  }
  /** the distance a ray travels before a hard box stops it */
  rayBlock(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number) {
    let best = maxD;
    // the ground
    if (dy < -1e-4) { const tg = (this.groundAt(ox, oz) - oy) / dy; if (tg > 0 && tg < best) best = tg; }
    for (const b of this.boxes) {
      if (b.soft) continue;
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-6) { if (ox < b.x0 || ox > b.x1) continue; } else { let a = (b.x0 - ox) / dx, c = (b.x1 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) continue; }
      if (Math.abs(dz) < 1e-6) { if (oz < b.z0 || oz > b.z1) continue; } else { let a = (b.z0 - oz) / dz, c = (b.z1 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) continue; }
      if (oy + dy * t0 > b.h) continue;
      if (t0 < best) best = t0;
    }
    return best;
  }

  // ---------------------------------------------------------------- the walk grid and flow fields
  private cell(x: number) { return Math.max(0, Math.min(N - 1, Math.floor(x + G))); }
  private buildGrid() {
    const B = this.blocked;
    for (const b of this.boxes) {
      if (b.soft && b.x1 - b.x0 < 1.2) continue;
      for (let j = this.cell(b.z0 - 0.45); j <= this.cell(b.z1 + 0.45); j++) for (let i = this.cell(b.x0 - 0.45); i <= this.cell(b.x1 + 0.45); i++) B[j * N + i] = 1;
    }
  }
  private queue = new Int32Array(N * N);
  /** a flow field toward (x, z): rebuilt only when the target moves to another cell, at most every 0.2 s */
  flow(slot: number, x: number, z: number, now: number): Flow {
    const cx = this.cell(x), cz = this.cell(z);
    let f = this.flows[slot];
    if (f && f.cx === cx && f.cz === cz) return f;
    if (f && now - f.t < 0.2) return f;
    if (!f) { f = { cx, cz, d: new Uint16Array(N * N), t: now }; this.flows[slot] = f; }
    f.cx = cx; f.cz = cz; f.t = now;
    const d = f.d, B = this.blocked, Q = this.queue;
    d.fill(65535);
    let h = 0, tl = 0;
    const start = cz * N + cx;
    if (!B[start]) { d[start] = 0; Q[tl++] = start; }
    else {
      // the target is inside something solid (a house): walk to its walls instead — seed every open cell next to it
      for (let oj = -7; oj <= 7; oj++) for (let oi = -7; oi <= 7; oi++) {
        const ci = cx + oi, cj = cz + oj; if (ci < 1 || cj < 1 || ci >= N - 1 || cj >= N - 1) continue;
        const c = cj * N + ci; if (B[c]) continue;
        if (B[c - 1] || B[c + 1] || B[c - N] || B[c + N]) { d[c] = 0; Q[tl++] = c; }
      }
      if (!tl) { d[start] = 0; Q[tl++] = start; }
    }
    while (h < tl) {
      const c = Q[h++], ci = c % N, cj = (c / N) | 0, dc = d[c] + 1;
      for (let oj = -1; oj <= 1; oj++) for (let oi = -1; oi <= 1; oi++) {
        if (!oi && !oj) continue;
        const ni = ci + oi, nj = cj + oj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (B[n] || d[n] <= dc) continue;
        if (oi && oj && (B[cj * N + ni] || B[nj * N + ci])) continue;
        d[n] = dc; Q[tl++] = n;
      }
    }
    return f;
  }
  /** which way to walk from (x, z) along a field; writes a unit vector into out */
  steer(f: Flow, x: number, z: number, out: { x: number; z: number }) {
    const ci = this.cell(x), cj = this.cell(z), d = f.d, d0 = d[cj * N + ci];
    let sx = 0, sz = 0;
    for (let oj = -1; oj <= 1; oj++) for (let oi = -1; oi <= 1; oi++) {
      if (!oi && !oj) continue;
      const ni = ci + oi, nj = cj + oj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const dn = d[nj * N + ni];
      if (dn >= d0 || dn === 65535) continue;
      const k = (d0 - dn) / (oi && oj ? 1.41 : 1);
      sx += oi * k; sz += oj * k;
    }
    const Ln = Math.hypot(sx, sz);
    if (Ln < 1e-4) { out.x = 0; out.z = 0; return false; }
    out.x = sx / Ln; out.z = sz / Ln; return true;
  }
  /** a random free point in the valley at least `minD` from (x, z) */
  freePoint(r: () => number, x: number, z: number, minD: number, out: { x: number; z: number }) {
    for (let t = 0; t < 60; t++) {
      const px = (r() - 0.5) * 68, pz = (r() - 0.5) * 68;
      if (Math.hypot(px - x, pz - z) < minD || this.hitsBox(px, pz, 1.6)) continue;
      out.x = px; out.z = pz; return out;
    }
    out.x = 0; out.z = 0; return out;
  }
  /** mark a box solid for the walkers (objective structures added after the field was built) */
  addSolid(b: Box) { this.boxes.push(b); const B = this.blocked; for (let j = this.cell(b.z0 - 0.45); j <= this.cell(b.z1 + 0.45); j++) for (let i = this.cell(b.x0 - 0.45); i <= this.cell(b.x1 + 0.45); i++) B[j * N + i] = 1; this.flows.length = 0; }
  removeSolid(b: Box) {
    const i = this.boxes.indexOf(b); if (i < 0) return;
    this.boxes.splice(i, 1);
    this.blocked.fill(0); this.buildGrid(); this.flows.length = 0;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.tiles.dispose(); this.flowers.dispose();
    this.group.removeFromParent();
    this.scene.fog = null;
    void this.mats;
  }
}
