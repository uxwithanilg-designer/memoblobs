// Blockshot Rivals — the battlefield. An arena floor 84 m across made of real blocks (one instanced block per square
// metre: concrete slabs, planks, sand, snow, metal plates, cobbles, floor tiles, moon dust or blueprint grid, each with
// its own pixel texture), the team bases at the two ends (blue for your squad in the south, red for the rivals in the
// north), and in between a layout built fresh for every match night from the arena's own kit — mirrored so neither side
// has the better ground: buildings with doors, lit windows and outside stairs up to walkable rooftops, towers you reach
// by jump pad, cover walls, half walls, crate stacks, shipping containers, pillars and parked cars, the arena's own
// decorations, and open circles left for the objectives (the hill, the A/B/C flags, the bomb sites). Round it: the
// venue (venue.ts), the landscape (scenery.ts), a sky dome with sun or moon, stars and aurora, voxel clouds, fog and the
// weather. It also answers the game's questions in 3D: where can you stand (floors, steps and rooftops), what stops you
// (walls, from the side; ceilings, from below), what does a bullet hit first, and which way should a rival run to get
// somewhere (a flow field over a 1 m walk grid, cached per target).
import * as THREE from "three";
import { Vox } from "./vox";
import { buildProp } from "./props";
import { buildBackdrop, animate, FIELD, type Anim } from "./scenery";
import { Venue } from "./venue";
import { makeRng, mix, rgb, shade, type Rng } from "./util";
import type { Quality } from "@/lib/perf";
import type { StagePlan } from "./stages";
import { arenaOf, type Arena, type FloorStyle, type Layout, type TimeOfDay, type Weather } from "./arenas";
import { crewOf } from "./crews";

export const HALF = FIELD - 1.2;    // where fighters can go
export const STEP = 0.56;           // what you can step up onto
export const HEAD = 1.78;           // standing height (for ceilings)
const G = 50;                       // walk-grid half size (m)
const N = G * 2;                    // cells per side
const T = FIELD * 2;                // floor blocks per side

export interface Box { x0: number; z0: number; x1: number; z1: number; y0: number; h: number; soft: boolean }
export interface Pt { x: number; z: number }
export interface Perch { x0: number; z0: number; x1: number; z1: number; y: number }
export interface Pad { x: number; z: number; tx: number; tz: number; ty: number }
export interface Flow { cx: number; cz: number; d: Uint16Array; t: number; used: number }
export interface Look { top: string; mid: string; bot: string; fog: string; sun: string; light: string; hemiI: number; lightI: number; night: number; sunDir: THREE.Vector3; near: number; far: number; aurora: number }

export function lookFor(w: Arena, time: TimeOfDay, weather: Weather): Look {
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
  if (time === "night") { sunDir.set(-0.35, 0.65, -0.65); lightI = 1.7; hemiI = 1.85; night = 1; }
  let near = 110, far = 560;
  if (weather === "mist") { near = 40; far = 260; } else if (weather === "sand" || weather === "ash" || weather === "rain") { near = 60; far = 360; } else if (weather === "snow") { near = 60; far = 380; }
  if (w.land.shape === "cave") { near = 50; far = 280; }
  return { top, mid, bot, fog, sun, light, hemiI, lightI, night, sunDir: sunDir.normalize(), near, far, aurora: w.id === "aurora" ? 1.25 : w.id === "colosseum" ? 0.45 : w.id === "frostfort" && time === "night" ? 0.8 : 0 };
}

// ------------------------------------------------------------------ the sky
const SKY_VS = "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }";
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunC; uniform vec3 sunD; uniform float moon; uniform float aur; uniform float t; uniform float cave;
varying vec3 vP;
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
  gl_FragColor = vec4(c, 1.0);
}`;
const col = (h: string) => { const [r, g, b] = rgb(h); return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(); };

// ------------------------------------------------------------------ weather round the camera
interface WeatherCfg { n: number; size: [number, number, number]; color: string; glow: boolean; fall: number; drift: number; wobble: number; spin: boolean; multi?: string[] }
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
  confetti: { n: 240, size: [0.16, 0.02, 0.1], color: "#FFFFFF", glow: false, fall: 1.2, drift: 1.2, wobble: 1.8, spin: true, multi: ["#FF5A6A", "#FFD23F", "#3AF0FF", "#7CFF4F", "#FF8AC8", "#FFFFFF"] },
};

// ------------------------------------------------------------------ the floor blocks
/** a floor texture in the arena's style: the top of a block on the left, its side on the right (tinted per block) */
function tileTex(style: FloorStyle, r: Rng) {
  const W = 32, H = 16, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = (j * W + i) * 4, side = i >= 16, u = i % 16, n = (r() - 0.5);
    let v = 0.84 + n * 0.12;
    if (!side) {
      switch (style) {
        case "grass": v = 0.82 + n * 0.24; if (r() < 0.05) v = 1; break;
        case "concrete": v = 0.86 + n * 0.08; if (u === 0 || j === 0) v = 0.66; if (r() < 0.03) v = 0.72; break;
        case "sand": v = 0.86 + n * 0.1 + Math.sin((u + j * 0.6) * 0.9) * 0.03; break;
        case "snow": v = 0.93 + n * 0.06; break;
        case "plate": v = 0.8 + n * 0.05; if (u === 0 || j === 0) v = 0.55; if (u === 15 || j === 15) v = 0.95; if ((u === 2 || u === 13) && (j === 2 || j === 13)) v = 1.05; if ((u + j) % 6 === 0 && u > 3 && u < 12 && j > 3 && j < 12) v = 0.92; break;
        case "wood": v = 0.78 + n * 0.08 + Math.sin(u * 0.7 + Math.floor(j / 4) * 3) * 0.04; if (j % 4 === 0) v = 0.5; if (u === (Math.floor(j / 4) * 7) % 16) v = 0.58; break;
        case "grid": v = 0.8 + n * 0.02; if (u === 0 || j === 0) v = 1.5; if (u === 8 || j === 8) v = 0.95; break;
        case "stone": { const sx = Math.floor((u + (Math.floor(j / 8) % 2) * 4) / 8), cx = (u + (Math.floor(j / 8) % 2) * 4) % 8, cy = j % 8; v = 0.82 + ((sx * 7 + Math.floor(j / 8) * 3) % 5) * 0.03 + n * 0.06; if (cx === 0 || cy === 0) v = 0.52; break; }
        case "tile": v = 0.9 + n * 0.04; if (u % 8 === 0 || j % 8 === 0) v = 0.6; if (u % 8 === 1 && j % 8 === 1) v = 1.1; break;
        case "moon": v = 0.84 + n * 0.14; { const dx = u - 8, dy = j - 8; if (Math.abs(Math.hypot(dx, dy) - 4) < 0.7 && r() < 0.6) v = 0.68; } break;
      }
    } else { v = 0.7 + n * 0.2; if (j < 2) v = 0.85; }
    // grid lines stay white whatever the tint (a lower alpha tells the shader to skip the tint)
    const line = !side && style === "grid" && v > 1.2;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    img.data[k + 3] = line ? 150 : 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true;
  return t;
}
function tileGeo() {
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, -0.5, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute, nr = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) { const top = nr.getY(i) > 0.5; uv.setX(i, uv.getX(i) * 0.5 + (top ? 0 : 0.5)); }
  uv.needsUpdate = true;
  return g;
}

// ------------------------------------------------------------------ layout kits
interface Kit { bld: number; tower: number; walls: number; low: number; crates: number; cont: number; pillars: number; cars: number; decor: number; awning: boolean; signs: boolean; roofless: number }
const KITS: Record<Layout, Kit> = {
  city: { bld: 3, tower: 1, walls: 3, low: 4, crates: 4, cont: 0, pillars: 0, cars: 3, decor: 3, awning: true, signs: true, roofless: 0 },
  yard: { bld: 1, tower: 1, walls: 2, low: 3, crates: 6, cont: 6, pillars: 0, cars: 1, decor: 2, awning: false, signs: false, roofless: 0 },
  ruins: { bld: 2, tower: 1, walls: 6, low: 5, crates: 2, cont: 0, pillars: 6, cars: 0, decor: 4, awning: false, signs: false, roofless: 0.5 },
  fort: { bld: 2, tower: 2, walls: 5, low: 5, crates: 4, cont: 0, pillars: 0, cars: 0, decor: 3, awning: false, signs: false, roofless: 0 },
  lab: { bld: 2, tower: 1, walls: 5, low: 4, crates: 3, cont: 2, pillars: 4, cars: 0, decor: 1, awning: false, signs: true, roofless: 0 },
  temple: { bld: 1, tower: 1, walls: 4, low: 5, crates: 2, cont: 0, pillars: 7, cars: 0, decor: 4, awning: false, signs: false, roofless: 0.3 },
  deck: { bld: 3, tower: 1, walls: 2, low: 5, crates: 6, cont: 1, pillars: 0, cars: 0, decor: 4, awning: true, signs: true, roofless: 0 },
  station: { bld: 3, tower: 1, walls: 4, low: 4, crates: 4, cont: 2, pillars: 2, cars: 0, decor: 2, awning: false, signs: true, roofless: 0 },
  village: { bld: 4, tower: 1, walls: 3, low: 5, crates: 4, cont: 0, pillars: 0, cars: 0, decor: 4, awning: true, signs: false, roofless: 0 },
};

/** the objective spots every layout keeps clear (north half; the south half is the mirror image) */
export const SPOTS = {
  center: { x: 0, z: 0 },
  domA: { x: 0, z: 22 }, domB: { x: 0, z: 0 }, domC: { x: 0, z: -22 },
  hills: [{ x: 0, z: 0 }, { x: -22, z: -12 }, { x: 22, z: 12 }, { x: 24, z: -16 }, { x: -24, z: 16 }],
  bombN: [{ x: -20, z: -25 }, { x: 20, z: -25 }], bombS: [{ x: 20, z: 25 }, { x: -20, z: 25 }],
  baseN: { x: 0, z: -36 }, baseS: { x: 0, z: 36 },
};
const CLEAR: { x: number; z: number; r: number }[] = [
  { x: 0, z: 0, r: 7 }, { x: 0, z: -22, r: 5.5 }, { x: 0, z: 22, r: 5.5 },
  { x: -22, z: -12, r: 5.5 }, { x: 22, z: 12, r: 5.5 }, { x: 24, z: -16, r: 5.5 }, { x: -24, z: 16, r: 5.5 },
  { x: -20, z: -25, r: 5 }, { x: 20, z: -25, r: 5 }, { x: 20, z: 25, r: 5 }, { x: -20, z: 25, r: 5 },
];

export class ArenaField {
  readonly group = new THREE.Group();
  readonly w: Arena; readonly look: Look; readonly venue: Venue;
  readonly boxes: Box[] = [];
  readonly spawnsS: { x: number; z: number }[] = []; readonly spawnsN: { x: number; z: number }[] = []; readonly spawnsFFA: Pt[] = [];
  readonly perches: Perch[] = []; readonly pads: Pad[] = []; readonly heals: Pt[] = []; readonly covers: Pt[] = [];
  readonly hemi: THREE.HemisphereLight; readonly sun: THREE.DirectionalLight;
  readonly gravity: number;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private stars: THREE.Points | null = null; private clouds: THREE.InstancedMesh; private cloudD: Float32Array;
  private wx: THREE.InstancedMesh | null = null; private wxCfg: WeatherCfg | null = null; private wxD: Float32Array | null = null;
  private anims: Anim[] = []; private water: THREE.Mesh | null = null; private waterBase = 0;
  private padMesh: THREE.Mesh | null = null;
  private blocked = new Uint8Array(N * N);
  private flows: Flow[] = []; private flowUse = 0;
  private disposables: { dispose(): void }[] = [];

  constructor(private scene: THREE.Scene, plan: StagePlan, q: Quality, shadows: boolean, phone: boolean, mats: { lit: THREE.Material; glow: THREE.Material }) {
    const w = arenaOf(plan.arena); this.w = w;
    this.gravity = plan.mods.includes("lowgrav") ? 0.62 : w.gravity;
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
      this.sun.castShadow = true; const sc = this.sun.shadow.camera; sc.left = -52; sc.right = 52; sc.top = 52; sc.bottom = -52; sc.near = 10; sc.far = 240;
      this.sun.shadow.mapSize.set(q === "high" ? 2048 : 1024, q === "high" ? 2048 : 1024); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    }
    this.group.add(this.hemi, this.sun, this.sun.target);
    const cave = w.land.shape === "cave" ? 1 : 0;
    const skyM = new THREE.ShaderMaterial({
      vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: col(L.top) }, mid: { value: col(L.mid) }, bot: { value: col(L.bot) }, sunC: { value: col(L.sun) }, sunD: { value: L.sunDir.clone() }, moon: { value: night >= 1 ? 1 : 0 }, aur: { value: L.aurora }, t: { value: 0 }, cave: { value: cave } },
    });
    this.skyU = skyM.uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyM); this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    this.group.add(this.sky); this.disposables.push(this.sky.geometry, skyM);
    if ((night >= 0.4 || w.id === "moonbase" || w.id === "colosseum") && !cave) {
      const n = 900, P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, h = 0.06 + r() * 0.92, rr = Math.sqrt(1 - h * h); P[i * 3] = Math.cos(a) * rr * 850; P[i * 3 + 1] = h * 850; P[i * 3 + 2] = Math.sin(a) * rr * 850; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3));
      const m = new THREE.PointsMaterial({ color: "#FFFFFF", size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: night >= 1 ? 0.9 : 0.5 });
      this.stars = new THREE.Points(g, m); this.stars.frustumCulled = false; this.group.add(this.stars); this.disposables.push(g, m);
    }
    const cv = new Vox();
    cv.box(-6, 0, -3, 6, 2.4, 3, "#FFFFFF", { ao: 0.25 }); cv.box(-3.6, 2.4, -2, 4, 4.2, 2.2, "#FFFFFF"); cv.box(-8, 0, -2, -5, 1.6, 2, "#FFFFFF"); cv.box(5, 0.4, -2.4, 8.6, 2, 1.6, "#FFFFFF");
    const noClouds = cave || w.id === "moonbase";
    const cm = new THREE.MeshLambertMaterial({ vertexColors: true, color: mix(L.mid, "#FFFFFF", night >= 1 ? 0.15 : 0.75), transparent: true, opacity: noClouds ? 0 : night >= 1 ? 0.35 : 0.92, fog: true });
    this.clouds = new THREE.InstancedMesh(cv.geometry(), cm, 16); this.clouds.frustumCulled = false; this.clouds.visible = !noClouds;
    this.cloudD = new Float32Array(16 * 4);
    for (let i = 0; i < 16; i++) { this.cloudD[i * 4] = (r() - 0.5) * 900; this.cloudD[i * 4 + 1] = 90 + r() * 70; this.cloudD[i * 4 + 2] = (r() - 0.5) * 900; this.cloudD[i * 4 + 3] = 1.8 + r() * 2.6; }
    this.group.add(this.clouds); this.disposables.push(this.clouds.geometry, cm, this.clouds);

    // the landscape, the venue
    const bd = buildBackdrop(w, night >= 1, mats, plan.seed ^ 0x2468ace, q);
    this.group.add(bd.group); this.anims = bd.anims;
    bd.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.disposables.push((o as THREE.Mesh).geometry); });
    const under = new THREE.MeshLambertMaterial({ color: bd.water ? shade(bd.water.color, -0.45) : shade(w.land.top[0], -0.1) });
    const ug = new THREE.PlaneGeometry(2400, 2400); ug.rotateX(-Math.PI / 2);
    const um = new THREE.Mesh(ug, under); um.position.y = bd.water ? -4 : -0.05; this.group.add(um); this.disposables.push(ug, under);
    if (bd.water) {
      const wm = bd.water.lava ? new THREE.MeshBasicMaterial({ color: bd.water.color, toneMapped: false }) : new THREE.MeshLambertMaterial({ color: bd.water.color, emissive: shade(bd.water.color, -0.55), transparent: true, opacity: 0.9 });
      const wg = new THREE.PlaneGeometry(2400, 2400, 1, 1); wg.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(wg, wm); this.waterBase = bd.water.y; this.water.position.y = bd.water.y; this.group.add(this.water); this.disposables.push(wg, wm);
    }
    const home = crewOf(w.crew), foe = crewOf(plan.crew);
    this.venue = new Venue(w, mats, q, night >= 0.4, plan.seed, [home.name.toUpperCase(), foe.tag, "ROOKIES", foe.name.toUpperCase()]);
    this.group.add(this.venue.group);

    // the floor
    const tex = tileTex(w.floor, r);
    const tm = new THREE.MeshLambertMaterial({ map: tex });
    tm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#ifdef USE_COLOR\n  diffuseColor.rgb *= mix(vec3(1.0), vColor, smoothstep(0.7, 0.98, diffuseColor.a));\n  diffuseColor.a = 1.0;\n#endif"); };
    const tg = tileGeo();
    const tiles = new THREE.InstancedMesh(tg, tm, T * T); tiles.receiveShadow = shadows; tiles.frustumCulled = false;
    const o = new THREE.Object3D(), c = new THREE.Color();
    const blue = "#2E8CF0", red = "#E8434A";
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const x = i - FIELD + 0.5, z = j - FIELD + 0.5, k = j * T + i;
      o.position.set(x, 0, z); o.updateMatrix(); tiles.setMatrixAt(k, o.matrix);
      let cc = shade(w.ground[Math.floor(r() * 3)], (r() - 0.5) * 0.08);
      const rr = Math.hypot(x, z);
      if (Math.abs(rr - 6.5) < 0.5 || Math.abs(x) < 0.5 && Math.abs(z) < 6) cc = mix(cc, w.path, 0.75);
      if (Math.abs(z) > 32.5 && Math.abs(x) < 16) cc = mix(cc, z > 0 ? blue : red, 0.32);
      if (Math.abs(Math.abs(z) - 32.5) < 0.5 && Math.abs(x) < 16) cc = mix(cc, z > 0 ? blue : red, 0.7);
      if (Math.abs(z) < 0.5 && Math.abs(x) > 8) cc = mix(cc, w.path, 0.45);
      c.set(cc); tiles.setColorAt(k, c);
    }
    this.group.add(tiles); this.disposables.push(tg, tm, tex, tiles);

    // the layout
    const lit = new Vox(), glow = new Vox();
    this.build(plan, r, lit, glow, night >= 0.4);
    const litM = new THREE.Mesh(lit.geometry(), mats.lit); litM.castShadow = shadows; litM.receiveShadow = shadows; litM.frustumCulled = false;
    const glowM = new THREE.Mesh(glow.geometry(), mats.glow); glowM.frustumCulled = false;
    this.group.add(litM, glowM); this.disposables.push(litM.geometry, glowM.geometry);
    // jump pads pulse
    if (this.pads.length) {
      const pv = new Vox();
      for (const p of this.pads) { pv.box(p.x - 1, 0.02, p.z - 1, p.x + 1, 0.16, p.z + 1, w.accent, { ao: 0 }); pv.box(p.x - 0.6, 0.16, p.z - 0.6, p.x + 0.6, 0.22, p.z + 0.6, "#FFFFFF", { ao: 0 }); }
      this.padMesh = new THREE.Mesh(pv.geometry(), mats.glow); this.padMesh.frustumCulled = false; this.group.add(this.padMesh); this.disposables.push(this.padMesh.geometry);
    }

    // weather
    const cfg = WEATHER[plan.weather];
    if (cfg) {
      const n = Math.round(cfg.n * (phone ? 0.5 : q === "low" ? 0.6 : 1));
      const g = new THREE.BoxGeometry(cfg.size[0], cfg.size[1], cfg.size[2]);
      const m = cfg.glow ? new THREE.MeshBasicMaterial({ color: cfg.color, toneMapped: false, fog: false }) : new THREE.MeshLambertMaterial({ color: cfg.color, emissive: shade(cfg.color, -0.6) });
      this.wx = new THREE.InstancedMesh(g, m, n); this.wx.frustumCulled = false; this.wx.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (cfg.multi) for (let i = 0; i < n; i++) this.wx.setColorAt(i, c.set(cfg.multi[i % cfg.multi.length]));
      this.wxCfg = cfg; this.wxD = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) { this.wxD[i * 5] = (r() - 0.5) * 60; this.wxD[i * 5 + 1] = r() * 26; this.wxD[i * 5 + 2] = (r() - 0.5) * 60; this.wxD[i * 5 + 3] = r() * 100; this.wxD[i * 5 + 4] = 0.6 + r() * 0.8; }
      this.group.add(this.wx); this.disposables.push(g, m, this.wx);
    }
    this.buildGrid();
  }

  // ---------------------------------------------------------------- building the layout
  private add(b: Box) { this.boxes.push(b); }
  private free(x0: number, z0: number, x1: number, z1: number, pad: number) {
    if (Math.abs(x0) > 38 || Math.abs(x1) > 38 || Math.abs(z0) > 31 || Math.abs(z1) > 31) return false;
    for (const c of CLEAR) { const cx = Math.max(x0, Math.min(c.x, x1)), cz = Math.max(z0, Math.min(c.z, z1)); if (Math.hypot(cx - c.x, cz - c.z) < c.r) return false; }
    for (const b of this.boxes) if (x1 + pad > b.x0 && x0 - pad < b.x1 && z1 + pad > b.z0 && z0 - pad < b.z1) return false;
    // never block the middle lane line between the halves
    if (z0 < 1.5 && z1 > -1.5) return false;
    return true;
  }
  /** place a shape and its mirror (through the centre); `fn` builds it at (x, z) with a quarter-turn count */
  private pair(fn: (x: number, z: number, rot: number) => void, x: number, z: number, rot: number) { fn(x, z, rot); fn(-x, -z, (rot + 2) % 4); }

  private build(plan: StagePlan, r: Rng, v: Vox, g: Vox, night: boolean) {
    const w = this.w, B = w.build, kit = KITS[w.layout];
    const k = 1 + Math.min(0.5, plan.d * 0.6);
    const glassC = night ? B.glass : shade(B.glass, -0.05);
    // ---------- buildings (with outside stairs to the roof)
    const building = (cx: number, cz: number, rot: number, W: number, D: number, H: number, roofless: boolean, ci: number) => {
      const sw = rot % 2 ? D : W, sd = rot % 2 ? W : D;
      const x0 = cx - sw / 2, x1 = cx + sw / 2, z0 = cz - sd / 2, z1 = cz + sd / 2, t = 0.4;
      const wallC = ci % 2 ? B.wall : B.wall2, wallD = shade(wallC, -0.12);
      // doors: in the middle of the two long sides
      const longX = sw >= sd, door = 2.4;
      const wallsX = (zz: number, hasDoor: boolean) => { // wall along x at z = zz
        const out = zz < cz ? -1 : 1, face = zz + out * (t / 2);
        if (hasDoor) {
          const mx = (x0 + x1) / 2;
          this.add({ x0, z0: zz - t / 2, x1: mx - door / 2, z1: zz + t / 2, y0: 0, h: H, soft: false }); this.add({ x0: mx + door / 2, z0: zz - t / 2, x1, z1: zz + t / 2, y0: 0, h: H, soft: false }); this.add({ x0: mx - door / 2, z0: zz - t / 2, x1: mx + door / 2, z1: zz + t / 2, y0: 2.6, h: H, soft: false });
          v.box(x0, 0, zz - t / 2, mx - door / 2, H, zz + t / 2, wallC, { ao: 0.12 }); v.box(mx + door / 2, 0, zz - t / 2, x1, H, zz + t / 2, wallC, { ao: 0.12 }); v.box(mx - door / 2, 2.6, zz - t / 2, mx + door / 2, H, zz + t / 2, wallC);
          v.box(mx - door / 2 - 0.2, 0, zz - t / 2 - 0.05, mx - door / 2, 2.8, zz + t / 2 + 0.05, B.trim); v.box(mx + door / 2, 0, zz - t / 2 - 0.05, mx + door / 2 + 0.2, 2.8, zz + t / 2 + 0.05, B.trim); v.box(mx - door / 2 - 0.2, 2.6, zz - t / 2 - 0.05, mx + door / 2 + 0.2, 2.8, zz + t / 2 + 0.05, B.trim);
          if (kit.awning) { v.box(mx - door / 2 - 0.6, 3.0, face, mx + door / 2 + 0.6, 3.15, face + out * 1.3, B.neon[ci % B.neon.length], { ao: 0 }); for (let s = 0; s < 4; s++) v.box(mx - door / 2 - 0.6 + s * ((door + 1.2) / 4), 2.92, face + out * 1.2, mx - door / 2 - 0.6 + (s + 0.5) * ((door + 1.2) / 4), 3.0, face + out * 1.32, "#F4F4F4", { ao: 0 }); }
          if (kit.signs) g.box(mx - 1.2, 3.2, face, mx + 1.2, 3.7, face + out * 0.06, B.neon[(ci + 1) % B.neon.length]);
        } else { this.add({ x0, z0: zz - t / 2, x1, z1: zz + t / 2, y0: 0, h: H, soft: false }); v.box(x0, 0, zz - t / 2, x1, H, zz + t / 2, wallC, { ao: 0.12 }); }
        // windows on the outside face
        for (let x = x0 + 1.2; x < x1 - 1.6; x += 2.4) { const mx = (x0 + x1) / 2; if (hasDoor && Math.abs(x + 0.6 - mx) < door / 2 + 0.8) continue; (night ? g : v).box(x, 1.4, face, x + 1.2, 2.5, face + out * 0.05, glassC, { ao: 0 }); v.box(x - 0.08, 1.3, face, x + 1.28, 1.4, face + out * 0.12, B.trim, { ao: 0 }); }
      };
      const wallsZ = (xx: number, hasDoor: boolean) => {
        if (hasDoor) { const mz = (z0 + z1) / 2; this.add({ x0: xx - t / 2, z0, x1: xx + t / 2, z1: mz - door / 2, y0: 0, h: H, soft: false }); this.add({ x0: xx - t / 2, z0: mz + door / 2, x1: xx + t / 2, z1, y0: 0, h: H, soft: false }); this.add({ x0: xx - t / 2, z0: mz - door / 2, x1: xx + t / 2, z1: mz + door / 2, y0: 2.6, h: H, soft: false }); v.box(xx - t / 2, 0, z0, xx + t / 2, H, mz - door / 2, wallD, { ao: 0.12 }); v.box(xx - t / 2, 0, mz + door / 2, xx + t / 2, H, z1, wallD, { ao: 0.12 }); v.box(xx - t / 2, 2.6, mz - door / 2, xx + t / 2, H, mz + door / 2, wallD); v.box(xx - t / 2 - 0.05, 0, mz - door / 2 - 0.2, xx + t / 2 + 0.05, 2.8, mz - door / 2, B.trim); v.box(xx - t / 2 - 0.05, 0, mz + door / 2, xx + t / 2 + 0.05, 2.8, mz + door / 2 + 0.2, B.trim); v.box(xx - t / 2 - 0.05, 2.6, mz - door / 2 - 0.2, xx + t / 2 + 0.05, 2.8, mz + door / 2 + 0.2, B.trim); }
        else { this.add({ x0: xx - t / 2, z0, x1: xx + t / 2, z1, y0: 0, h: H, soft: false }); v.box(xx - t / 2, 0, z0, xx + t / 2, H, z1, wallD, { ao: 0.12 }); }
        const out = xx < cx ? -1 : 1;
        for (let z = z0 + 1.2; z < z1 - 1.6; z += 2.4) { const mz = (z0 + z1) / 2; if (hasDoor && Math.abs(z + 0.6 - mz) < door / 2 + 0.8) continue; (night ? g : v).box(xx + out * (t / 2), 1.4, z, xx + out * (t / 2 + 0.05), 2.5, z + 1.2, glassC, { ao: 0 }); }
      };
      wallsX(z0 + t / 2, longX); wallsX(z1 - t / 2, longX); wallsZ(x0 + t / 2, !longX); wallsZ(x1 - t / 2, !longX);
      // corner posts and the top band
      for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) v.box(px - 0.3, 0, pz - 0.3, px + 0.3, H + (roofless ? 0 : 0.9), pz + 0.3, B.trim, { ao: 0.08 });
      v.box(x0 - 0.05, H - 0.4, z0 - 0.05, x1 + 0.05, H - 0.15, z1 + 0.05, B.trim, { ao: 0 });
      if (roofless) return;
      // roof slab, parapet (open where the stairs arrive)
      this.add({ x0, z0, x1, z1, y0: H - 0.3, h: H, soft: false });
      v.box(x0, H - 0.3, z0, x1, H, z1, B.roof, { ao: 0 });
      // stairs: along the south (or north) wall, rising toward x1
      const sideZ = cz > 0 ? z0 : z1, out = sideZ === z0 ? -1 : 1, steps = Math.ceil(H / 0.52), run = steps * 0.62;
      const sx0 = x1 - run - 0.2;
      for (let s = 1; s <= steps; s++) {
        const hx0 = sx0 + (s - 1) * 0.62, hx1 = hx0 + 0.62, hy = Math.min(H, s * (H / steps));
        const za = sideZ + out * 0.0, zb = sideZ + out * 1.7;
        this.add({ x0: hx0, z0: Math.min(za, zb), x1: hx1, z1: Math.max(za, zb), y0: 0, h: hy, soft: false });
        v.box(hx0, hy - 0.22, Math.min(za, zb), hx1, hy, Math.max(za, zb), shade(B.trim, s % 2 ? 0.06 : 0), { ao: 0 });
        v.box(hx0, 0, Math.min(za, zb) + (out > 0 ? 1.5 : 0), hx1, hy - 0.22, Math.min(za, zb) + (out > 0 ? 1.7 : 0.2), shade(B.trim, -0.25));
      }
      // parapet: four sides, the stair side open over the top of the stairs
      const ph = H + 0.62;
      const par = (ax0: number, az0: number, ax1: number, az1: number) => { if (ax1 - ax0 < 0.05 || az1 - az0 < 0.05) return; this.add({ x0: ax0, z0: az0, x1: ax1, z1: az1, y0: H, h: ph, soft: false }); v.box(ax0, H, az0, ax1, ph, az1, wallC, { ao: 0.06 }); v.box(ax0, ph - 0.1, az0, ax1, ph, az1, B.trim, { ao: 0 }); };
      if (sideZ === z0) { par(x0, z0, x1 - run - 0.2, z0 + 0.3); } else par(x0, z0, x1, z0 + 0.3);
      if (sideZ === z1) { par(x0, z1 - 0.3, x1 - run - 0.2, z1); } else par(x0, z1 - 0.3, x1, z1);
      par(x0, z0 + 0.3, x0 + 0.3, z1 - 0.3); par(x1 - 0.3, z0 + 0.3, x1, z1 - 0.3);
      this.perches.push({ x0: x0 + 0.8, z0: z0 + 0.8, x1: x1 - 0.8, z1: z1 - 0.8, y: H });
      // a roof detail: vents / a water tank / a satellite dish (not solid)
      const d = r(); if (d < 0.4) { v.box(x0 + 1, H, z0 + 1, x0 + 2.2, H + 1, z0 + 2.2, "#8A8E96"); } else if (d < 0.7) { v.box(x0 + 1, H, z1 - 2.6, x0 + 2.6, H + 0.4, z1 - 1, "#6A6E76"); g.box(x0 + 1.4, H + 0.4, z1 - 2.2, x0 + 2.2, H + 0.5, z1 - 1.4, B.neon[0]); }
    };
    // ---------- a tower with a jump pad (roof at 8 m)
    const tower = (cx: number, cz: number, ci: number) => {
      const s = 2.8, H = 8.2, x0 = cx - s, x1 = cx + s, z0 = cz - s, z1 = cz + s, wallC = ci % 2 ? B.wall2 : B.wall;
      this.add({ x0, z0, x1, z1, y0: 0, h: H, soft: false });
      v.box(x0, 0, z0, x1, H, z1, wallC, { ao: 0.1 });
      for (let y = 2; y < H - 1; y += 2.6) for (const f of [z0 - 0.04, z1]) (night ? g : v).box(cx - 1, y, f, cx + 1, y + 1.1, f + 0.04, glassC, { ao: 0 });
      for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) v.box(px - 0.35, 0, pz - 0.35, px + 0.35, H + 1, pz + 0.35, B.trim, { ao: 0.05 });
      const ph = H + 0.7;
      for (const [a0, b0, a1, b1] of [[x0, z0, x1, z0 + 0.3], [x0, z1 - 0.3, x1, z1], [x0, z0, x0 + 0.3, z1], [x1 - 0.3, z0, x1, z1]]) { this.add({ x0: a0, z0: b0, x1: a1, z1: b1, y0: H, h: ph, soft: false }); v.box(a0, H, b0, a1, ph, b1, B.trim, { ao: 0 }); }
      v.box(cx - 0.12, H, cz - 0.12, cx + 0.12, H + 4.5, cz + 0.12, "#5A5E66"); v.box(cx + 0.12, H + 3, cz - 0.05, cx + 2.2, H + 4.3, cz + 0.05, w.accent);
      this.perches.push({ x0: x0 + 0.9, z0: z0 + 0.9, x1: x1 - 0.9, z1: z1 - 0.9, y: H });
      // the pad in front, toward the middle of the map
      const dz = cz > 0 ? -1 : 1, px = cx, pz = cz + dz * (s + 3.2);
      this.pads.push({ x: px, z: pz, tx: cx, tz: cz, ty: H });
    };
    // ---------- cover pieces
    const wall = (cx: number, cz: number, rot: number, len: number, h: number, c: string) => {
      const hx = rot % 2 ? 0.3 : len / 2, hz = rot % 2 ? len / 2 : 0.3;
      this.add({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, y0: 0, h, soft: false });
      v.box(cx - hx, 0, cz - hz, cx + hx, h, cz + hz, c, { ao: 0.14 }); v.box(cx - hx - 0.04, h - 0.12, cz - hz - 0.04, cx + hx + 0.04, h, cz + hz + 0.04, B.trim, { ao: 0 });
      if (h < 1.5) this.covers.push({ x: cx + (rot % 2 ? 0.9 : 0), z: cz + (rot % 2 ? 0 : 0.9) });
    };
    const crates = (cx: number, cz: number) => {
      const n = 1 + Math.floor(r() * 3), C = w.layout === "lab" ? B.wall : "#B8864A";
      for (let i = 0; i < n; i++) { const x = cx + (i === 1 ? 1.25 : 0), y = i === 2 ? 1.2 : 0, s = 0.6; this.add({ x0: x - s, z0: cz - s, x1: x + s, z1: cz + s, y0: y, h: y + 1.2, soft: false }); v.box(x - s, y, cz - s, x + s, y + 1.2, cz + s, C, { ao: 0.2 }); v.box(x - s - 0.02, y + 0.5, cz - s - 0.02, x + s + 0.02, y + 0.7, cz + s + 0.02, shade(C, -0.25)); v.box(x - s - 0.02, y, cz - s - 0.02, x - s + 0.14, y + 1.2, cz + s + 0.02, shade(C, -0.2)); v.box(x + s - 0.14, y, cz - s - 0.02, x + s + 0.02, y + 1.2, cz + s + 0.02, shade(C, -0.2)); }
      this.covers.push({ x: cx, z: cz + 1.4 });
    };
    const container = (cx: number, cz: number, rot: number, two: boolean) => {
      const hx = rot % 2 ? 1.3 : 3.1, hz = rot % 2 ? 3.1 : 1.3, cols = ["#C84A3A", "#2A7AB8", "#3A9A4A", "#E8A33A", "#8A4AB8"];
      for (let lv = 0; lv < (two ? 2 : 1); lv++) {
        const c = cols[Math.floor(r() * cols.length)], y = lv * 2.6;
        this.add({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, y0: y, h: y + 2.6, soft: false });
        v.box(cx - hx, y, cz - hz, cx + hx, y + 2.6, cz + hz, c, { ao: 0.12 });
        const long = rot % 2 ? hz : hx;
        for (let s = -long + 0.4; s < long; s += 0.5) { if (rot % 2) { v.box(cx - hx - 0.04, y + 0.15, cz + s, cx + hx + 0.04, y + 2.45, cz + s + 0.16, shade(c, -0.18), { ao: 0 }); } else v.box(cx + s, y + 0.15, cz - hz - 0.04, cx + s + 0.16, y + 2.45, cz + hz + 0.04, shade(c, -0.18), { ao: 0 }); }
      }
    };
    const pillar = (cx: number, cz: number) => { this.add({ x0: cx - 0.6, z0: cz - 0.6, x1: cx + 0.6, z1: cz + 0.6, y0: 0, h: 4.2, soft: false }); v.box(cx - 0.6, 0, cz - 0.6, cx + 0.6, 4.2, cz + 0.6, B.wall, { ao: 0.12 }); v.box(cx - 0.8, 0, cz - 0.8, cx + 0.8, 0.5, cz + 0.8, B.trim); v.box(cx - 0.8, 3.8, cz - 0.8, cx + 0.8, 4.3, cz + 0.8, B.trim); if (B.neon.length && w.layout === "lab") g.box(cx - 0.62, 1.6, cz - 0.62, cx + 0.62, 1.8, cz + 0.62, B.neon[0]); };
    const car = (cx: number, cz: number, rot: number) => {
      const hx = rot % 2 ? 1.05 : 2.2, hz = rot % 2 ? 2.2 : 1.05, c = ["#E8434A", "#2E8CF0", "#F4F4F4", "#FFD23F", "#3A3A44"][Math.floor(r() * 5)];
      this.add({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, y0: 0, h: 1.45, soft: false });
      v.box(cx - hx, 0.35, cz - hz, cx + hx, 1.0, cz + hz, c, { ao: 0.1 });
      const cx0 = rot % 2 ? hx * 0.9 : hx * 0.55, cz0 = rot % 2 ? hz * 0.55 : hz * 0.9;
      v.box(cx - cx0, 1.0, cz - cz0, cx + cx0, 1.6, cz + cz0, shade(c, -0.1)); v.box(cx - cx0 - 0.02, 1.08, cz - cz0 - 0.02, cx + cx0 + 0.02, 1.5, cz + cz0 + 0.02, "#2A3A4A", { ao: 0, skip: "py ny" });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.box(cx + sx * (hx - (rot % 2 ? 0.1 : 0.55)) - 0.32, 0, cz + sz * (hz - (rot % 2 ? 0.55 : 0.1)) - 0.32, cx + sx * (hx - (rot % 2 ? 0.1 : 0.55)) + 0.32, 0.6, cz + sz * (hz - (rot % 2 ? 0.55 : 0.1)) + 0.32, "#1E1E22");
      g.box(cx + (rot % 2 ? -0.7 : hx), 0.65, cz + (rot % 2 ? hz : -0.7), cx + (rot % 2 ? 0.7 : hx + 0.04), 0.85, cz + (rot % 2 ? hz + 0.04 : 0.7), "#FFF4C8");
      this.covers.push({ x: cx + (rot % 2 ? 1.8 : 0), z: cz + (rot % 2 ? 0 : 1.8) });
    };
    const decor = (cx: number, cz: number) => {
      if (!w.decor.length) return;
      const kind = w.decor[Math.floor(r() * w.decor.length)];
      const rot = Math.floor(r() * 4), m = new THREE.Matrix4().makeRotationY(rot * Math.PI / 2); m.setPosition(cx, 0, cz);
      v.m = m; g.m = m;
      const out = buildProp(kind, v, g, r, w, 1);
      v.m = null; g.m = null;
      const hx = rot % 2 ? out.hz : out.hx, hz = rot % 2 ? out.hx : out.hz;
      this.add({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz, y0: 0, h: Math.max(out.h, 1.2), soft: false });
    };
    // ---------- the bases first: spawn walls, spawn pads, banners
    for (const side of [-1, 1]) {
      const zc = side * 36, tc = side > 0 ? "#2E8CF0" : "#E8434A";
      for (const x of [-11, 0, 11]) { const z = side * 30; this.add({ x0: x - 2, z0: z - 0.3, x1: x + 2, z1: z + 0.3, y0: 0, h: 1.2, soft: false }); v.box(x - 2, 0, z - 0.3, x + 2, 1.2, z + 0.3, shade(tc, -0.35), { ao: 0.12 }); g.box(x - 2.02, 0.9, z - 0.32, x + 2.02, 1.05, z + 0.32, tc); }
      for (let i = 0; i < 8; i++) { const x = -14 + (i % 4) * 9.3, z = zc + (i < 4 ? -1.8 : 1.8) * side; (side > 0 ? this.spawnsS : this.spawnsN).push({ x, z }); g.box(x - 0.7, 0.01, z - 0.7, x + 0.7, 0.04, z + 0.7, tc); }
      for (const x of [-17, 17]) { v.box(x - 0.15, 0, zc - 0.15, x + 0.15, 6, zc + 0.15, "#5A5E66"); v.box(x + 0.15, 3.2, zc - 0.05, x + 2.6, 5.8, zc + 0.05, tc); }
    }
    // ---------- place: candidate cells over the north half, shuffled per match night
    const cells: [number, number][] = [];
    for (let gz = -5; gz <= -1; gz++) for (let gx = -6; gx <= 6; gx++) cells.push([gx * 6, gz * 6 + (gz === -1 ? -0.5 : 0)]);
    const shuffled = cells.map((cc) => ({ cc, k: r() })).sort((a, b) => a.k - b.k).map((o) => o.cc);
    let ci = 0;
    const tryPlace = (sw: number, sd: number, pad: number, fn: (x: number, z: number) => void, tries = 40) => {
      for (let t = 0; t < tries; t++) {
        const [bx, bz] = shuffled[(ci++) % shuffled.length];
        const x = bx + (r() - 0.5) * 2.4, z = bz + (r() - 0.5) * 2.4;
        if (!this.free(x - sw / 2, z - sd / 2, x + sw / 2, z + sd / 2, pad) || !this.free(-x - sw / 2, -z - sd / 2, -x + sw / 2, -z + sd / 2, pad)) continue;
        fn(x, z); return true;
      }
      return false;
    };
    const nB = Math.round(kit.bld * (0.8 + r() * 0.5));
    for (let i = 0; i < nB; i++) {
      const rot = Math.floor(r() * 2), W = 7 + Math.floor(r() * 5), D = 6 + Math.floor(r() * 3), H = r() < 0.25 ? 5.2 : 4.3;
      const sw = rot % 2 ? D : W, sd = rot % 2 ? W : D, roofless = r() < kit.roofless;
      tryPlace(sw + 2.2, sd + 3.8, 2.2, (x, z) => this.pair((xx, zz, rr) => building(xx, zz, rr, W, D, H, roofless, i), x, z, rot));
    }
    for (let i = 0; i < kit.tower; i++) tryPlace(5.6, 12, 2, (x, z) => this.pair((xx, zz) => tower(xx, zz, i), x, z, 0));
    for (let i = 0; i < Math.round(kit.cont * k); i++) { const rot = Math.floor(r() * 2), two = r() < 0.35; tryPlace(rot % 2 ? 2.6 : 6.2, rot % 2 ? 6.2 : 2.6, 1.8, (x, z) => this.pair((xx, zz, rr) => container(xx, zz, rr, two), x, z, rot)); }
    for (let i = 0; i < kit.walls; i++) { const rot = Math.floor(r() * 2), len = 4 + Math.floor(r() * 4); tryPlace(rot % 2 ? 0.6 : len, rot % 2 ? len : 0.6, 1.8, (x, z) => this.pair((xx, zz, rr) => wall(xx, zz, rr, len, 2.6, B.wall2), x, z, rot)); }
    for (let i = 0; i < Math.round(kit.low * k); i++) { const rot = Math.floor(r() * 2), len = 3 + Math.floor(r() * 3); tryPlace(rot % 2 ? 0.6 : len, rot % 2 ? len : 0.6, 1.6, (x, z) => this.pair((xx, zz, rr) => wall(xx, zz, rr, len, 1.15, B.wall), x, z, rot)); }
    for (let i = 0; i < kit.crates; i++) tryPlace(2.6, 1.3, 1.5, (x, z) => this.pair((xx, zz) => crates(xx, zz), x, z, 0));
    for (let i = 0; i < kit.pillars; i++) tryPlace(1.2, 1.2, 1.6, (x, z) => this.pair((xx, zz) => pillar(xx, zz), x, z, 0));
    for (let i = 0; i < kit.cars; i++) { const rot = Math.floor(r() * 2); tryPlace(rot % 2 ? 2.1 : 4.4, rot % 2 ? 4.4 : 2.1, 1.6, (x, z) => this.pair((xx, zz, rr) => car(xx, zz, rr), x, z, rot)); }
    for (let i = 0; i < kit.decor; i++) tryPlace(2.2, 2.2, 1.6, (x, z) => this.pair((xx, zz) => decor(xx, zz), x, z, 0));
    // ---------- the middle: four pieces of cover round the centre circle
    const midC = shade(B.wall2, -0.05);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, x = Math.cos(a) * 9.5, z = Math.sin(a) * 9.5; this.add({ x0: x - 1.1, z0: z - 1.1, x1: x + 1.1, z1: z + 1.1, y0: 0, h: 1.2, soft: false }); v.box(x - 1.1, 0, z - 1.1, x + 1.1, 1.2, z + 1.1, midC, { ao: 0.16 }); v.box(x - 1.15, 1.05, z - 1.15, x + 1.15, 1.2, z + 1.15, B.trim, { ao: 0 }); g.box(x - 0.9, 1.2, z - 0.9, x + 0.9, 1.24, z + 0.9, w.accent); this.covers.push({ x: x * 0.8, z: z * 0.8 }); }
    // the League emblem on the floor in the middle (a glowing ring of blocks)
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.box(Math.cos(a) * 3.2 - 0.2, 0.005, Math.sin(a) * 3.2 - 0.2, Math.cos(a) * 3.2 + 0.2, 0.03, Math.sin(a) * 3.2 + 0.2, i % 2 ? w.accent : "#FFFFFF"); }
    // health pads (mirrored)
    for (const [x, z] of [[-30, -6], [16, -14]] as [number, number][]) { for (const s of [1, -1]) { const px = x * s, pz = z * s; if (this.solidAt(px, 0.5, pz)) continue; this.heals.push({ x: px, z: pz }); g.box(px - 0.9, 0.01, pz - 0.9, px + 0.9, 0.05, pz + 0.9, "#3EE08F"); } }
    // free-for-all spawns: open ground, spread out
    for (let t = 0; t < 600 && this.spawnsFFA.length < 18; t++) {
      const x = (r() - 0.5) * 74, z = (r() - 0.5) * 74;
      if (this.hitsBox(x, z, 1.6) || this.spawnsFFA.some((s) => Math.hypot(s.x - x, s.z - z) < 12)) continue;
      this.spawnsFFA.push({ x, z });
    }
  }

  // ---------------------------------------------------------------- per frame
  private _o = new THREE.Object3D();
  update(dt: number, t: number, cam: THREE.Vector3) {
    this.skyU.t.value = t;
    this.sky.position.copy(cam); if (this.stars) this.stars.position.copy(cam);
    animate(this.anims, t);
    this.venue.update(dt, t);
    if (this.padMesh) this.padMesh.position.y = Math.abs(Math.sin(t * 3)) * 0.06;
    const o = this._o;
    if (this.clouds.visible) {
      for (let i = 0; i < 16; i++) {
        const D = this.cloudD; D[i * 4] += dt * 2.2; if (D[i * 4] > 460) D[i * 4] -= 920;
        o.position.set(D[i * 4], D[i * 4 + 1], D[i * 4 + 2]); o.rotation.set(0, 0, 0); o.scale.setScalar(D[i * 4 + 3]); o.updateMatrix(); this.clouds.setMatrixAt(i, o.matrix);
      }
      this.clouds.instanceMatrix.needsUpdate = true;
    }
    if (this.water) this.water.position.y = this.waterBase + Math.sin(t * 0.6) * 0.06;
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

  // ---------------------------------------------------------------- the 3D questions
  hitsBox(x: number, z: number, r: number) {
    for (const b of this.boxes) if (b.y0 < 1.6 && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) return true;
    return false;
  }
  solidAt(x: number, y: number, z: number) {
    for (const b of this.boxes) if (!b.soft && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.h) return true;
    return false;
  }
  /** the highest floor under a circle that you could stand on from height y (stepping up at most STEP) */
  floorAt(x: number, z: number, y: number, r = 0.3) {
    let best = 0;
    for (const b of this.boxes) {
      if (b.h > y + STEP || b.h <= best) continue;
      if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) best = b.h;
    }
    return best;
  }
  /** the lowest ceiling over a circle above height y */
  ceilAt(x: number, z: number, y: number, r = 0.3) {
    let best = 1e9;
    for (const b of this.boxes) {
      if (b.y0 < y + 0.4 || b.y0 >= best) continue;
      if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) best = b.y0;
    }
    return best;
  }
  /** push a standing circle (feet at y) out of anything it can't step onto or duck under; keep it in the arena */
  collide(p: { x: number; z: number }, r: number, y = 0) {
    for (const b of this.boxes) {
      if (b.h <= y + STEP || b.y0 >= y + HEAD) continue;
      if (p.x + r <= b.x0 || p.x - r >= b.x1 || p.z + r <= b.z0 || p.z - r >= b.z1) continue;
      const dl = p.x + r - b.x0, dr = b.x1 - (p.x - r), du = p.z + r - b.z0, dd = b.z1 - (p.z - r);
      const m = Math.min(dl, dr, du, dd);
      if (m === dl) p.x -= dl; else if (m === dr) p.x += dr; else if (m === du) p.z -= du; else p.z += dd;
    }
    p.x = Math.max(-HALF, Math.min(HALF, p.x)); p.z = Math.max(-HALF, Math.min(HALF, p.z));
  }
  /** how far a ray goes before the floor or a hard box stops it */
  rayBlock(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number) {
    let best = maxD;
    if (dy < -1e-4) { const tg = -oy / dy; if (tg > 0 && tg < best) best = tg; }
    for (const b of this.boxes) {
      if (b.soft) continue;
      let t0 = 0, t1 = best;
      if (Math.abs(dx) < 1e-6) { if (ox < b.x0 || ox > b.x1) continue; } else { let a = (b.x0 - ox) / dx, c = (b.x1 - ox) / dx; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (Math.abs(dz) < 1e-6) { if (oz < b.z0 || oz > b.z1) continue; } else { let a = (b.z0 - oz) / dz, c = (b.z1 - oz) / dz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (Math.abs(dy) < 1e-6) { if (oy < b.y0 || oy > b.h) continue; } else { let a = (b.y0 - oy) / dy, c = (b.h - oy) / dy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue; }
      if (t0 < best) best = t0;
    }
    return best;
  }
  /** can a point see another (eye to chest)? */
  sees(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    return this.rayBlock(ax, ay, az, dx / L, dy / L, dz / L, L) >= L - 0.35;
  }

  // ---------------------------------------------------------------- the walk grid and flow fields
  private cell(x: number) { return Math.max(0, Math.min(N - 1, Math.floor(x + G))); }
  private buildGrid() {
    const B = this.blocked;
    B.fill(0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - G + 0.5, z = j - G + 0.5; if (Math.abs(x) > HALF || Math.abs(z) > HALF) B[j * N + i] = 1; }
    for (const b of this.boxes) {
      if (b.y0 >= 1.6 || b.h <= STEP) continue;
      if (b.soft && b.x1 - b.x0 < 1.2) continue;
      for (let j = this.cell(b.z0 - 0.4); j <= this.cell(b.z1 + 0.4); j++) for (let i = this.cell(b.x0 - 0.4); i <= this.cell(b.x1 + 0.4); i++) B[j * N + i] = 1;
    }
  }
  walkable(x: number, z: number) { return !this.blocked[this.cell(z) * N + this.cell(x)]; }
  private queue = new Int32Array(N * N);
  /** a flow field toward (x, z); kept in a small cache (by cell) so many rivals share it */
  flowTo(x: number, z: number, now: number): Flow {
    const cx = this.cell(x), cz = this.cell(z);
    this.flowUse++;
    let oldest: Flow | null = null;
    for (const f of this.flows) { if (f.cx === cx && f.cz === cz) { f.used = this.flowUse; return f; } if (!oldest || f.used < oldest.used) oldest = f; }
    let f: Flow;
    if (this.flows.length < 14) { f = { cx, cz, d: new Uint16Array(N * N), t: now, used: this.flowUse }; this.flows.push(f); }
    else f = oldest!;
    f.cx = cx; f.cz = cz; f.t = now; f.used = this.flowUse;
    const d = f.d, B = this.blocked, Q = this.queue;
    d.fill(65535);
    let h = 0, tl = 0;
    const start = cz * N + cx;
    if (!B[start]) { d[start] = 0; Q[tl++] = start; }
    else {
      for (let oj = -4; oj <= 4; oj++) for (let oi = -4; oi <= 4; oi++) {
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
  /** a random open point at least `minD` from (x, z) */
  freePoint(r: () => number, x: number, z: number, minD: number, out: { x: number; z: number }, span = 70) {
    for (let t = 0; t < 60; t++) {
      const px = (r() - 0.5) * span, pz = (r() - 0.5) * span;
      if (Math.hypot(px - x, pz - z) < minD || this.hitsBox(px, pz, 1.4)) continue;
      out.x = px; out.z = pz; return out;
    }
    out.x = 0; out.z = 0; return out;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.venue.dispose();
    this.group.removeFromParent();
    this.scene.fog = null;
  }
}
