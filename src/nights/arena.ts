// Last Block Standing — the arena a stage is fought in. A walled square (about 76 m across) with a painted floor in
// the world's style (roads and crossings, parking lines, plaza tiles, boardwalks, hazard stripes, lava cracks, hive
// veins…), cover laid out by the stage's seed, four to eight gates the horde pours in through, and beyond the walls
// the backdrop (scenery.ts), a sky dome with its sun or moon, stars and aurora, voxel clouds, the light of the hour,
// fog and the weather falling around the camera. It also answers the game's questions: where can you stand (circle
// against boxes), what does a bullet hit first, and which way should a zombie walk to reach you (a flow field over a
// 1 m grid, rebuilt as you move, so the horde flows around cover and through the gates instead of piling on walls).
import * as THREE from "three";
import { Vox } from "./vox";
import { buildProp, wallStyle } from "./props";
import { buildBackdrop, animate, type Anim } from "./scenery";
import { hash, makeRng, mix, rgb, shade, type Rng } from "./util";
import type { Quality } from "@/lib/perf";
import type { StagePlan } from "./stages";
import { worldOf, type TimeOfDay, type Weather, type World } from "./worlds";

export const HALF = 36;            // where heroes can go
export const WALL = 38.6;          // the wall line
const G = 50;                      // flow-field half size (m)
const N = G * 2;                   // cells per side

export interface Box { x0: number; z0: number; x1: number; z1: number; h: number; soft: boolean }
export interface Gate { x: number; z: number; nx: number; nz: number; ox: number; oz: number }
export interface Spot { x: number; z: number }
export interface Field { cx: number; cz: number; d: Uint16Array; t: number }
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
  let near = 60, far = 360;
  if (weather === "mist") { near = 22; far = 170; } else if (weather === "sand" || weather === "spores" || weather === "ash" || weather === "rain") { near = 38; far = 250; } else if (weather === "snow") { near = 36; far = 270; }
  if (time === "day" && base === "night") { fog = mix(fog, s.top, 0.35); hemiI = 1.25; }
  return { top, mid, bot, fog, sun, light, hemiI, lightI, night, sunDir: sunDir.normalize(), near, far, aurora: (w.id === "frost" && time !== "day") ? 1 : w.id === "moon" ? 0.5 : w.id === "hive" ? 0.35 : 0 };
}

// ------------------------------------------------------------------ the painted floor
function floorTex(w: World, r: Rng, gates: Gate[]) {
  const S = 1024, PX = S / 80; // px per metre (the floor covers ±40 m)
  const c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d")!;
  const m = (v: number) => (v + 40) * PX;
  const blocks = (cols: string[], bs: number, jit: number) => { for (let j = 0; j < S; j += bs) for (let i = 0; i < S; i += bs) { x.fillStyle = shade(cols[Math.floor(r() * cols.length)], (r() - 0.5) * jit); x.fillRect(i, j, bs, bs); } };
  blocks(w.ground, 8, 0.1);
  const id = w.id;
  const path = (x0: number, z0: number, x1: number, z1: number, col = w.path) => { x.fillStyle = col; x.fillRect(m(x0), m(z0), (x1 - x0) * PX, (z1 - z0) * PX); for (let k = 0; k < (x1 - x0) * (z1 - z0) * 0.4; k++) { x.fillStyle = shade(col, (r() - 0.5) * 0.16); x.fillRect(m(x0) + Math.floor(r() * (x1 - x0) * PX / 8) * 8, m(z0) + Math.floor(r() * (z1 - z0) * PX / 8) * 8, 8, 8); } };
  const dash = (x0: number, z0: number, x1: number, z1: number, col: string, len = 2, gap = 2) => { x.fillStyle = col; const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L; for (let t = 0; t < L; t += len + gap) x.fillRect(m(x0 + ux * t) - 3, m(z0 + uz * t) - 3, Math.max(6, ux * len * PX), Math.max(6, uz * len * PX)); };
  const tiles = (x0: number, z0: number, x1: number, z1: number, a: string, b: string, s: number) => { for (let zz = z0; zz < z1; zz += s) for (let xx = x0; xx < x1; xx += s) { x.fillStyle = ((Math.floor(xx / s) + Math.floor(zz / s)) & 1) ? a : b; x.fillRect(m(xx), m(zz), s * PX - 2, s * PX - 2); } };
  void dash; void tiles; void path;
  // a forest floor: leaf litter and moss, winding dirt trails from every gate to the camp, and the trampled clearing
  for (let k = 0; k < 2600; k++) { x.fillStyle = shade(w.ground[k % 3], (r() - 0.5) * 0.3); const cx = m((r() - 0.5) * 80), cz = m((r() - 0.5) * 80); x.fillRect(cx, cz, PX * (0.2 + r() * 0.5), PX * (0.2 + r() * 0.5)); }
  for (let k = 0; k < 40; k++) { x.fillStyle = shade(w.ground[1], 0.08 + r() * 0.08); const cx = m((r() - 0.5) * 76), cz = m((r() - 0.5) * 76), rr = (1 + r() * 2.6) * PX; x.beginPath(); x.ellipse(cx, cz, rr, rr * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2); x.fill(); }
  const trail = (x0: number, z0: number) => {
    const L = Math.hypot(x0, z0), ph = r() * 6, amp = 2 + r() * 2.5;
    for (let t = 0; t <= 1.0001; t += 0.006) {
      const bx = x0 * (1 - t), bz = z0 * (1 - t), nx = -z0 / L, nz = x0 / L, wob = Math.sin(t * 9 + ph) * amp * Math.sin(t * Math.PI);
      const px = bx + nx * wob, pz = bz + nz * wob, wd = 1.5 + Math.sin(t * 23 + ph) * 0.3;
      x.fillStyle = shade(w.path, -0.12); x.beginPath(); x.arc(m(px), m(pz), (wd + 0.35) * PX, 0, Math.PI * 2); x.fill();
      x.fillStyle = shade(w.path, (r() - 0.5) * 0.08); x.beginPath(); x.arc(m(px), m(pz), wd * PX, 0, Math.PI * 2); x.fill();
    }
  };
  for (const g of gates) trail(g.x, g.z);
  // the clearing round the fire: trampled earth, a ring of footprints and ash
  x.fillStyle = shade(w.path, -0.1); x.beginPath(); x.arc(m(0), m(0), 7.6 * PX, 0, Math.PI * 2); x.fill();
  x.fillStyle = w.path; x.beginPath(); x.arc(m(0), m(0), 7 * PX, 0, Math.PI * 2); x.fill();
  for (let k = 0; k < 160; k++) { const a = r() * Math.PI * 2, rr = r() * 7; x.fillStyle = shade(w.path, (r() - 0.5) * 0.22); x.fillRect(m(Math.cos(a) * rr), m(Math.sin(a) * rr), PX * 0.4, PX * 0.4); }
  x.fillStyle = "#2A2420"; x.beginPath(); x.arc(m(0), m(0), 1.7 * PX, 0, Math.PI * 2); x.fill();
  for (let k = 0; k < 30; k++) { const a = r() * Math.PI * 2, rr = 1.5 + r() * 1.2; x.fillStyle = r() < 0.5 ? "#3A3430" : "#4A403A"; x.fillRect(m(Math.cos(a) * rr), m(Math.sin(a) * rr), PX * 0.3, PX * 0.3); }
  // stones and fallen leaves
  for (let k = 0; k < 70; k++) { x.fillStyle = r() < 0.5 ? "#7A7A80" : "#6A6A70"; const cx = m((r() - 0.5) * 76), cz = m((r() - 0.5) * 76); x.fillRect(cx, cz, PX * (0.4 + r() * 0.5), PX * (0.3 + r() * 0.4)); }
  // world flourishes
  // (a road-world flourish removed for the forest)
  // (a road-world flourish removed for the forest)
  // (a road-world flourish removed for the forest)
  // (a road-world flourish removed for the forest)
  if (id === "frost") { for (let k = 0; k < 18; k++) { x.fillStyle = "rgba(150,200,240,0.35)"; const cx = m((r() - 0.5) * 70), cz = m((r() - 0.5) * 70); x.fillRect(cx, cz, (2 + r() * 5) * PX, (1 + r() * 3) * PX); } x.strokeStyle = "#A8B8C8"; x.lineWidth = PX * 2.2; x.beginPath(); x.moveTo(m(0), m(-40)); x.lineTo(m(0), m(40)); x.moveTo(m(-40), m(0)); x.lineTo(m(40), m(0)); x.stroke(); }
  if (id === "moon") for (let k = 0; k < 16; k++) { const cx = m((r() - 0.5) * 66), cz = m((r() - 0.5) * 66), rr = (1.5 + r() * 4) * PX; x.fillStyle = "#7E7E88"; x.beginPath(); x.arc(cx, cz, rr, 0, Math.PI * 2); x.fill(); x.fillStyle = "#B4B4BE"; x.beginPath(); x.arc(cx - rr * 0.2, cz - rr * 0.2, rr * 0.75, 0, Math.PI * 2); x.fill(); }
  if (id === "volcano") { x.strokeStyle = "#FF6A1E"; x.lineWidth = PX * 0.5; for (let k = 0; k < 14; k++) { x.beginPath(); let px = m((r() - 0.5) * 70), pz = m((r() - 0.5) * 70); x.moveTo(px, pz); for (let s = 0; s < 6; s++) { px += (r() - 0.5) * 4 * PX; pz += (r() - 0.5) * 4 * PX; x.lineTo(px, pz); } x.stroke(); } }
  if (id === "hive") { x.strokeStyle = "#8A3A6A"; x.lineWidth = PX * 0.8; for (let k = 0; k < 26; k++) { x.beginPath(); let px = m((r() - 0.5) * 76), pz = m((r() - 0.5) * 76); x.moveTo(px, pz); for (let s = 0; s < 8; s++) { px += (r() - 0.5) * 5 * PX; pz += (r() - 0.5) * 5 * PX; x.lineTo(px, pz); } x.stroke(); } }
  // cracks, stains and scuffs everywhere
  for (let k = 0; k < 220; k++) { x.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; x.fillRect(Math.floor(r() * S / 8) * 8, Math.floor(r() * S / 8) * 8, 8 + Math.floor(r() * 3) * 8, 8); }
  for (let k = 0; k < 40; k++) { x.fillStyle = "rgba(40,70,20,0.18)"; const cx = r() * S, cz = r() * S; for (let s = 0; s < 5; s++) x.fillRect(Math.floor((cx + (r() - 0.5) * 40) / 8) * 8, Math.floor((cz + (r() - 0.5) * 40) / 8) * 8, 8, 8); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function groundTex(w: World, r: Rng) {
  const S = 128, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d")!;
  for (let j = 0; j < S; j += 4) for (let i = 0; i < S; i += 4) { x.fillStyle = shade(w.ground[Math.floor(r() * 3)], (r() - 0.5) * 0.12); x.fillRect(i, j, 4, 4); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(90, 90); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ the sky
const SKY_VS = "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }";
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunC; uniform vec3 sunD; uniform float moon; uniform float aur; uniform float t;
varying vec3 vP;
void main(){
  float h = vP.y;
  vec3 c = h > 0.06 ? mix(mid, top, smoothstep(0.06, 0.62, h)) : mix(bot, mid, smoothstep(-0.06, 0.06, h));
  float s = max(dot(vP, sunD), 0.0);
  vec3 ax = normalize(cross(sunD, vec3(0.0, 1.0, 0.0))); vec3 ay = cross(ax, sunD);
  vec2 q = vec2(dot(vP, ax), dot(vP, ay)) / (0.06 + moon * 0.02);
  float disc = step(abs(q.x), 1.0) * step(abs(q.y), 1.0) * step(0.0, s);
  float crater = moon * step(0.45, fract(q.x * 1.5 + 0.2)) * step(0.55, fract(q.y * 1.5 + 0.6)) * 0.35;
  c += sunC * (disc * (1.6 - crater) + pow(s, 18.0) * 0.55 + pow(s, 3.0) * 0.16);
  if (aur > 0.0) {
    float band = sin(vP.x * 6.0 + t * 0.15 + sin(vP.z * 4.0 + t * 0.1) * 1.5) * 0.5 + 0.5;
    float a = smoothstep(0.22, 0.42, h) * smoothstep(0.85, 0.5, h) * pow(band, 3.0);
    c += aur * a * mix(vec3(0.2, 1.0, 0.6), vec3(0.75, 0.3, 1.0), band) * 0.7;
  }
  gl_FragColor = vec4(c, 1.0);
}`;
const col = (h: string) => { const [r, g, b] = rgb(h); return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(); };

// ------------------------------------------------------------------ weather around the camera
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
  leaves: { n: 150, size: [0.22, 0.04, 0.18], color: "#E8903A", glow: false, fall: 1.6, drift: 1.8, wobble: 1.6, spin: true },
};

export class Arena {
  readonly group = new THREE.Group();
  readonly w: World; look: Look;
  /** the stage's day light and its night light; setNight() blends between them */
  private dayL: Look; private nightL: Look; private cloudM: THREE.MeshLambertMaterial | null = null; nightK = 0;
  readonly boxes: Box[] = []; readonly gates: Gate[] = []; readonly spots: Spot[] = [];
  readonly hemi: THREE.HemisphereLight; readonly sun: THREE.DirectionalLight;
  readonly gravity: number;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points | null = null; private clouds: THREE.InstancedMesh; private cloudD: Float32Array;
  private wx: THREE.InstancedMesh | null = null; private wxCfg: WeatherCfg | null = null; private wxD: Float32Array | null = null;
  private anims: Anim[] = []; private water: THREE.Mesh | null = null;
  private blocked = new Uint8Array(N * N);
  private fields: Field[] = [];
  private q: Quality; private phone: boolean;
  private disposables: { dispose(): void }[] = [];

  constructor(private scene: THREE.Scene, plan: StagePlan, q: Quality, shadows: boolean, phone: boolean, private mats: { lit: THREE.Material; glow: THREE.Material }) {
    this.q = q; this.phone = phone;
    const w = worldOf(plan.world); this.w = w;
    this.gravity = plan.mods.includes("lowgrav") ? 0.6 : w.gravity;
    const r = makeRng(plan.seed ^ 0x5bd1e995);
    const night = plan.time === "night" ? 1 : plan.time === "dusk" ? 0.4 : 0;
    this.dayL = lookFor(w, plan.time === "night" ? "dusk" : plan.time, plan.weather);
    this.nightL = lookFor(w, "night", plan.weather);
    this.nightL.hemiI = 0.95; this.nightL.lightI = 0.8; this.nightL.near = Math.min(this.nightL.near, 30); this.nightL.far = Math.min(this.nightL.far, 190);
    const L = this.dayL; this.look = L;
    scene.add(this.group);

    // light, fog and sky
    scene.fog = new THREE.Fog(L.fog, L.near, L.far);
    this.hemi = new THREE.HemisphereLight(L.light, shade(w.ground[0], -0.3), L.hemiI);
    this.sun = new THREE.DirectionalLight(L.light, L.lightI);
    this.sun.position.copy(L.sunDir).multiplyScalar(80); this.sun.target.position.set(0, 0, 0);
    if (shadows) {
      this.sun.castShadow = true; const sc = this.sun.shadow.camera; sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46; sc.near = 10; sc.far = 220;
      this.sun.shadow.mapSize.set(q === "high" ? 2048 : 1024, q === "high" ? 2048 : 1024); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    }
    this.group.add(this.hemi, this.sun, this.sun.target);
    const skyM = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: col(L.top) }, mid: { value: col(L.mid) }, bot: { value: col(L.bot) }, sunC: { value: col(L.sun) }, sunD: { value: L.sunDir.clone() }, moon: { value: night >= 1 ? 1 : 0 }, aur: { value: L.aurora }, t: { value: 0 } },
    });
    this.skyU = skyM.uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), skyM); this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    this.group.add(this.sky); this.disposables.push(this.sky.geometry, skyM);
    {
      const n = 900, P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, h = 0.08 + r() * 0.9, rr = Math.sqrt(1 - h * h); P[i * 3] = Math.cos(a) * rr * 560; P[i * 3 + 1] = h * 560; P[i * 3 + 2] = Math.sin(a) * rr * 560; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3));
      const m = new THREE.PointsMaterial({ color: "#FFFFFF", size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 });
      this.stars = new THREE.Points(g, m); this.stars.frustumCulled = false; this.group.add(this.stars); this.disposables.push(g, m);
    }
    // clouds: chunky voxel puffs drifting overhead
    const cv = new Vox();
    cv.box(-6, 0, -3, 6, 2.4, 3, "#FFFFFF", { ao: 0.25 }); cv.box(-3.6, 2.4, -2, 4, 4.2, 2.2, "#FFFFFF"); cv.box(-8, 0, -2, -5, 1.6, 2, "#FFFFFF"); cv.box(5, 0.4, -2.4, 8.6, 2, 1.6, "#FFFFFF");
    const cm = new THREE.MeshLambertMaterial({ vertexColors: true, color: mix(L.mid, "#FFFFFF", night >= 1 ? 0.15 : 0.75), transparent: true, opacity: w.id === "moon" ? 0 : night >= 1 ? 0.35 : 0.92, fog: true });
    this.clouds = new THREE.InstancedMesh(cv.geometry(), cm, 14); this.clouds.frustumCulled = false; this.cloudM = cm;
    this.cloudD = new Float32Array(14 * 4);
    for (let i = 0; i < 14; i++) { this.cloudD[i * 4] = (r() - 0.5) * 700; this.cloudD[i * 4 + 1] = 70 + r() * 60; this.cloudD[i * 4 + 2] = (r() - 0.5) * 700; this.cloudD[i * 4 + 3] = 1.6 + r() * 2.4; }
    this.group.add(this.clouds); this.disposables.push(this.clouds.geometry, cm, this.clouds);

    // ground: the country all round, the arena floor on top
    const gt = groundTex(w, r);
    const gm = new THREE.MeshLambertMaterial({ map: gt });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), gm); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = shadows;
    this.group.add(ground); this.disposables.push(ground.geometry, gm, gt);

    // gates (always the four sides; more as stages get harder)
    const nGates = plan.d > 0.55 ? 8 : plan.d > 0.22 ? 6 : 4;
    const gateAt = (side: number, along: number) => {
      const nx = side === 1 ? -1 : side === 3 ? 1 : 0, nz = side === 0 ? 1 : side === 2 ? -1 : 0; // inward
      const x = side === 1 ? WALL : side === 3 ? -WALL : along, z = side === 0 ? -WALL : side === 2 ? WALL : along;
      this.gates.push({ x, z, nx, nz, ox: x - nx * 9, oz: z - nz * 9 });
    };
    for (let s = 0; s < 4; s++) gateAt(s, 0);
    if (nGates > 4) { gateAt(0, -22); gateAt(2, 22); }
    if (nGates > 6) { gateAt(1, -22); gateAt(3, 22); }

    const ft = floorTex(w, r, this.gates);
    const fm = new THREE.MeshLambertMaterial({ map: ft });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), fm); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.005; floor.receiveShadow = shadows;
    this.group.add(floor); this.disposables.push(floor.geometry, fm, ft);

    // walls with gaps for the gates, posts either side, a warning lamp on each
    const lit = new Vox(), glow = new Vox();
    const style = wallStyle(w.wall.kind, w.wall.a, w.wall.b);
    const sideM = (s: number) => { const m = new THREE.Matrix4().makeRotationY(-s * Math.PI / 2); const p = new THREE.Vector3(0, 0, -WALL).applyMatrix4(m); m.setPosition(p); return m; };
    for (let s = 0; s < 4; s++) {
      const gs = this.gates.map((g) => (s === 0 && g.nz === 1 ? g.x : s === 2 && g.nz === -1 ? -g.x : s === 1 && g.nx === -1 ? g.z : s === 3 && g.nx === 1 ? -g.z : null)).filter((a): a is number => a !== null).sort((a, b) => a - b);
      const cuts: [number, number][] = []; let from = -WALL;
      for (const ga of gs) { cuts.push([from, ga - 3.6]); from = ga + 3.6; }
      cuts.push([from, WALL]);
      const m = sideM(s);
      lit.m = m; glow.m = m;
      let mi = 0;
      for (const [a, b] of cuts) {
        for (let x0 = a; x0 < b - 0.01; x0 += style.step) { style.module(lit, glow, x0, Math.min(b, x0 + style.step), mi++); }
        style.post(lit, glow, a + 0.5); style.post(lit, glow, b - 0.5);
        // a collider for this stretch
        const p0 = new THREE.Vector3(a, 0, 0).applyMatrix4(m), p1 = new THREE.Vector3(b, 0, 0).applyMatrix4(m);
        this.boxes.push({ x0: Math.min(p0.x, p1.x) - 0.8, z0: Math.min(p0.z, p1.z) - 0.8, x1: Math.max(p0.x, p1.x) + 0.8, z1: Math.max(p0.z, p1.z) + 0.8, h: style.h + 0.5, soft: false });
      }
      lit.m = null; glow.m = null;
    }

    // cover: props on a seeded 4 m grid, leaving the middle, the gate lanes and room for objectives
    const want = Math.round(24 * w.cover + plan.d * 6);
    const cells: [number, number][] = [];
    for (let gz = -8; gz < 8; gz++) for (let gx = -8; gx < 8; gx++) cells.push([gx * 4 + 2, gz * 4 + 2]);
    const lane = (x: number, z: number) => this.gates.some((g) => { const t = (x - g.x) * g.nx + (z - g.z) * g.nz, side = Math.abs((x - g.x) * g.nz - (z - g.z) * g.nx); return t > -2 && t < 18 && side < 4.6; });
    const sh = cells.map((c) => ({ c, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.c);
    let placed = 0;
    for (const [cx, cz] of sh) {
      if (placed >= want) break;
      if (Math.hypot(cx, cz) < 9 || lane(cx, cz) || Math.abs(cx) > 31 || Math.abs(cz) > 31) continue;
      if (Math.abs(cx) < 6 && Math.abs(cz) < 30 && r() < 0.6) continue; // keep the cross roads mostly open
      const kind = w.props[Math.floor(r() * w.props.length)];
      const rot = Math.floor(r() * 4), m = new THREE.Matrix4().makeRotationY(rot * Math.PI / 2); m.setPosition(cx + (r() - 0.5) * 1.2, 0, cz + (r() - 0.5) * 1.2);
      lit.m = m; glow.m = m;
      const o = buildProp(kind, lit, glow, r, w);
      lit.m = null; glow.m = null;
      const hx = rot % 2 ? o.hz : o.hx, hz = rot % 2 ? o.hx : o.hz, px = m.elements[12], pz = m.elements[14];
      this.boxes.push({ x0: px - hx, z0: pz - hz, x1: px + hx, z1: pz + hz, h: o.h, soft: !!o.soft });
      placed++;
    }
    // street lamps along the cross roads (they light up at night)
    for (const s of [-1, 1]) for (const k of [-24, -12, 12, 24]) {
      for (const [lx, lz] of [[s * 6.6, k], [k, s * 6.6]] as [number, number][]) {
        if (this.boxes.some((b) => lx > b.x0 - 1 && lx < b.x1 + 1 && lz > b.z0 - 1 && lz < b.z1 + 1)) continue;
        lit.box(lx - 0.14, 0, lz - 0.14, lx + 0.14, 3.2, lz + 0.14, "#5A3E28"); lit.box(lx - 0.5, 3.0, lz - 0.08, lx + 0.12, 3.15, lz + 0.08, "#5A3E28");
        lit.box(lx - 0.62, 2.35, lz - 0.2, lx - 0.3, 2.42, lz + 0.2, "#2A2420"); lit.box(lx - 0.62, 2.95, lz - 0.2, lx - 0.3, 3.02, lz + 0.2, "#2A2420");
        glow.box(lx - 0.58, 2.42, lz - 0.16, lx - 0.34, 2.95, lz + 0.16, "#FFC870");
        this.boxes.push({ x0: lx - 0.2, z0: lz - 0.2, x1: lx + 0.2, z1: lz + 0.2, h: 4.8, soft: true });
      }
    }
    const litM = new THREE.Mesh(lit.geometry(), mats.lit); litM.castShadow = shadows; litM.receiveShadow = shadows; litM.frustumCulled = false;
    const glowM = new THREE.Mesh(glow.geometry(), mats.glow); glowM.frustumCulled = false;
    this.group.add(litM, glowM); this.disposables.push(litM.geometry, glowM.geometry);

    // places for objectives: open ground, well apart
    for (let t = 0; t < 400 && this.spots.length < 14; t++) {
      const x = (r() - 0.5) * 60, z = (r() - 0.5) * 60;
      if (Math.hypot(x, z) < 8 || this.hitsBox(x, z, 3.2) || this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 11)) continue;
      this.spots.push({ x, z });
    }

    // the backdrop
    const bd = buildBackdrop(w, night >= 1, mats, plan.seed ^ 0x2468ace);
    this.group.add(bd.group); this.anims = bd.anims;
    bd.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.disposables.push((o as THREE.Mesh).geometry); });
    if (bd.water) {
      const wm = new THREE.MeshLambertMaterial({ color: bd.water.color, emissive: shade(bd.water.color, -0.5), transparent: true, opacity: 0.92 });
      const wg = new THREE.RingGeometry(bd.water.r0, 700, 48, 1); wg.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(wg, wm); this.water.position.y = bd.water.y + 0.04; this.group.add(this.water); this.disposables.push(wg, wm);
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

    // the walk grid
    this.buildGrid();
  }

  // ---------------------------------------------------------------- per frame
  private _o = new THREE.Object3D();
  update(dt: number, t: number, cam: THREE.Vector3) {
    this.skyU.t.value = t;
    this.sky.position.copy(cam); if (this.stars) this.stars.position.copy(cam);
    animate(this.anims, t);
    const o = this._o;
    for (let i = 0; i < 14; i++) {
      const D = this.cloudD; D[i * 4] += dt * 2.2; if (D[i * 4] > 380) D[i * 4] -= 760;
      o.position.set(D[i * 4], D[i * 4 + 1], D[i * 4 + 2]); o.rotation.set(0, 0, 0); o.scale.setScalar(D[i * 4 + 3]); o.updateMatrix(); this.clouds.setMatrixAt(i, o.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    if (this.water) this.water.position.y = Math.sin(t * 0.6) * 0.06 - 0.5;
    const wx = this.wx, D = this.wxD, cfg = this.wxCfg;
    if (wx && D && cfg) {
      const n = wx.count;
      for (let i = 0; i < n; i++) {
        const k = i * 5;
        D[k + 3] += dt;
        D[k] += (cfg.drift * 0.6 + Math.sin(D[k + 3] * 0.9 + i) * cfg.wobble) * dt;
        D[k + 1] -= cfg.fall * D[k + 4] * dt + (cfg.fall === 0 ? Math.sin(D[k + 3] * 1.3 + i * 0.7) * 0.4 * dt : 0);
        D[k + 2] += Math.cos(D[k + 3] * 0.7 + i) * cfg.wobble * 0.6 * dt;
        // wrap round the camera
        let x = D[k] - cam.x, y = D[k + 1], z = D[k + 2] - cam.z;
        if (x > 30) x -= 60; else if (x < -30) x += 60;
        if (z > 30) z -= 60; else if (z < -30) z += 60;
        if (y < 0) y += 26; else if (y > 26) y -= 26;
        // keep flakes, leaves and petals out of the lens (close up they'd fill the screen)
        if (cfg.fall < 20) { const d2 = x * x + z * z; if (d2 < 30 && Math.abs(y - cam.y) < 4) { const L = Math.sqrt(d2) || 1; x = x / L * 5.5; z = z / L * 5.5; } }
        D[k] = x + cam.x; D[k + 1] = y; D[k + 2] = z + cam.z;
        o.position.set(D[k], y, D[k + 2]);
        if (cfg.spin) o.rotation.set(D[k + 3] * 1.3, D[k + 3] * 0.9, 0); else o.rotation.set(0, 0, 0);
        o.scale.setScalar(D[k + 4]); o.updateMatrix(); wx.setMatrixAt(i, o.matrix);
      }
      wx.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- day and night
  private _c1 = new THREE.Color(); private _c2 = new THREE.Color();
  private lerpC(out: THREE.Color, a: string, b: string, k: number) { return out.copy(this._c1.set(a)).lerp(this._c2.set(b), k); }
  /** blend the light from the stage's day (0) to its night (1): sky, fog, sun and moon, stars, clouds */
  setNight(k: number) {
    k = Math.max(0, Math.min(1, k)); this.nightK = k;
    const A = this.dayL, B = this.nightL, f = this.scene.fog as THREE.Fog | null;
    if (f) { this.lerpC(f.color, A.fog, B.fog, k); f.near = A.near + (B.near - A.near) * k; f.far = A.far + (B.far - A.far) * k; }
    this.lerpC(this.hemi.color, A.light, B.light, k); this.hemi.intensity = A.hemiI + (B.hemiI - A.hemiI) * k;
    this.lerpC(this.sun.color, A.light, B.light, k); this.sun.intensity = A.lightI + (B.lightI - A.lightI) * k;
    this.sun.position.copy(A.sunDir).lerp(B.sunDir, k).normalize().multiplyScalar(80);
    const u = this.skyU;
    this.lerpC(u.top.value as THREE.Color, A.top, B.top, k); this.lerpC(u.mid.value as THREE.Color, A.mid, B.mid, k); this.lerpC(u.bot.value as THREE.Color, A.bot, B.bot, k); this.lerpC(u.sunC.value as THREE.Color, A.sun, B.sun, k);
    (u.sunD.value as THREE.Vector3).copy(A.sunDir).lerp(B.sunDir, k).normalize();
    u.moon.value = k > 0.55 ? 1 : 0; u.aur.value = A.aurora + (B.aurora - A.aurora) * k;
    if (this.stars) (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, k - 0.25) * 1.2;
    if (this.cloudM) { this.lerpC(this.cloudM.color, mix(A.mid, "#FFFFFF", 0.75), mix(B.mid, "#FFFFFF", 0.15), k); this.cloudM.opacity = 0.92 - 0.57 * k; }
  }

  /** take a box out (a felled tree) and let the horde path through where it stood */
  removeBox(b: Box) { const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1); this.blocked.fill(0); this.buildGrid(); this.fields.length = 0; }
  /** put a box in (and block it on the walk grid) */
  addBox(b: Box) { this.boxes.push(b); this.blocked.fill(0); this.buildGrid(); this.fields.length = 0; }

  // ---------------------------------------------------------------- collisions
  hitsBox(x: number, z: number, r: number) {
    for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return true;
    return false;
  }
  /** push a circle out of the boxes; `inside` keeps it within the arena */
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
  /** the distance a ray (in the ground plane, with height) travels before a hard box stops it */
  rayBlock(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number) {
    let best = maxD;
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
  /** rebuild the walk grid after boxes were added or taken away */
  rebuildGrid() { this.blocked.fill(0); this.buildGrid(); this.fields.length = 0; }
  private buildGrid() {
    const B = this.blocked;
    for (const b of this.boxes) {
      if (b.soft && b.x1 - b.x0 < 1.2) continue;
      for (let j = this.cell(b.z0 - 0.45); j <= this.cell(b.z1 + 0.45); j++) for (let i = this.cell(b.x0 - 0.45); i <= this.cell(b.x1 + 0.45); i++) B[j * N + i] = 1;
    }
  }
  private queue = new Int32Array(N * N);
  /** a flow field toward (x, z): rebuilt only when the target moves to another cell, at most every 0.2 s */
  field(slot: number, x: number, z: number, now: number): Field {
    const cx = this.cell(x), cz = this.cell(z);
    let f = this.fields[slot];
    if (f && f.cx === cx && f.cz === cz) return f;
    if (f && now - f.t < 0.2) return f;
    if (!f) { f = { cx, cz, d: new Uint16Array(N * N), t: now }; this.fields[slot] = f; }
    f.cx = cx; f.cz = cz; f.t = now;
    const d = f.d, B = this.blocked, Q = this.queue;
    d.fill(65535);
    let h = 0, tl = 0;
    const start = cz * N + cx; d[start] = 0; Q[tl++] = start;
    while (h < tl) {
      const c = Q[h++], ci = c % N, cj = (c / N) | 0, dc = d[c] + 1;
      for (let oj = -1; oj <= 1; oj++) for (let oi = -1; oi <= 1; oi++) {
        if (!oi && !oj) continue;
        const ni = ci + oi, nj = cj + oj;
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (B[n] || d[n] <= dc) continue;
        if (oi && oj && (B[cj * N + ni] || B[nj * N + ci])) continue; // no cutting corners
        d[n] = dc; Q[tl++] = n;
      }
    }
    return f;
  }
  /** which way to walk from (x, z) along a field; writes a unit vector into out */
  steer(f: Field, x: number, z: number, out: { x: number; z: number }) {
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
    const L = Math.hypot(sx, sz);
    if (L < 1e-4) { out.x = 0; out.z = 0; return false; }
    out.x = sx / L; out.z = sz / L; return true;
  }
  /** a random free point in the arena at least `minD` from (x, z) */
  freePoint(r: () => number, x: number, z: number, minD: number, out: { x: number; z: number }) {
    for (let t = 0; t < 60; t++) {
      const px = (r() - 0.5) * 64, pz = (r() - 0.5) * 64;
      if (Math.hypot(px - x, pz - z) < minD || this.hitsBox(px, pz, 1.6)) continue;
      out.x = px; out.z = pz; return out;
    }
    out.x = 0; out.z = 0; return out;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
    this.scene.fog = null;
    void hash; void this.q; void this.phone; void this.mats;
  }
}
