// Throttle Isles — everything around the road. The sky dome (its gradient, a blocky sun or moon, stars, an aurora), the
// light of the hour and fog, voxel clouds drifting by, the sea far below (a sea of clouds, an ocean, lava, a city's
// lights, dunes, a forest canopy, the void), a ring of big silhouettes on the horizon in the world's style (hills,
// mesas, ice peaks, towers, a volcano, candy hills, jungle, castles, pyramids, circuits, pagodas, storm clouds, planets,
// giant mushrooms…), the world's landmark (a turning windmill, hot-air balloons, the sky tower, the volcano, a galleon,
// a sky castle, the ring gate, a wind-up robot, the space station, the golden citadel…) and the weather. The far
// things travel with the camera (they're too far away for it to matter); the islands along the road are the game's.
import * as THREE from "three";
import { Vox, columns } from "./vox";
import { makeRng, mix, rgb, shade, type Rng } from "./util";
import type { Quality } from "@/lib/perf";
import type { StagePlan } from "./stages";
import type { TimeOfDay, Weather, World } from "./worlds";

export interface Look { top: string; mid: string; bot: string; fog: string; sun: string; light: string; hemiI: number; lightI: number; night: number; sunDir: THREE.Vector3; near: number; far: number; aurora: number }
export function lookFor(w: World, time: TimeOfDay, weather: Weather): Look {
  const s = w.sky;
  let top = s.top, mid = s.mid, bot = s.bot, fog = s.fog, sun = s.sun, light = s.light, lightI = 2.4, hemiI = 1.5, night = 0;
  const sunDir = new THREE.Vector3(0.45, 0.75, 0.4);
  if (time !== w.time) {
    if (time === "golden") { top = mix(s.top, "#4A6AD0", 0.4); mid = mix(s.mid, "#FFB07A", 0.55); bot = mix(s.bot, "#FFC88A", 0.7); fog = mix(fog, "#F0B888", 0.55); light = mix(light, "#FFC07A", 0.6); sun = "#FFE0A0"; }
    if (time === "dusk") { top = mix(s.top, "#1E2058", 0.6); mid = mix(s.mid, "#B0507A", 0.55); bot = mix(s.bot, "#FF8A5A", 0.6); fog = mix(fog, "#7A4A6A", 0.55); light = mix(light, "#FF9A7A", 0.5); sun = "#FFB08A"; }
    if (time === "night") { top = mix(s.top, "#050816", 0.85); mid = mix(s.mid, "#121A46", 0.85); bot = mix(s.bot, "#2A2E66", 0.8); fog = mix(fog, "#141A38", 0.8); light = mix(light, "#9DB4FF", 0.7); sun = "#E8EEFF"; }
    if (time === "day") { top = mix(s.top, "#3A86E8", 0.6); mid = mix(s.mid, "#9ACCF0", 0.6); bot = mix(s.bot, "#E4F0F8", 0.6); fog = mix(fog, "#CFE2F0", 0.55); light = mix(light, "#FFF6E8", 0.6); sun = "#FFFBE8"; }
  }
  if (time === "golden") { sunDir.set(-0.7, 0.32, 0.6); lightI = 2.3; }
  if (time === "dusk") { sunDir.set(0.75, 0.22, 0.6); lightI = 1.9; hemiI = 1.5; night = 0.3; }
  if (time === "night") { sunDir.set(-0.35, 0.65, 0.6); lightI = 1.6; hemiI = 1.75; night = 1; }
  let near = 130, far = 820;
  if (weather === "sand" || weather === "rain" || weather === "spores" || weather === "ash") { near = 80; far = 520; }
  return { top, mid, bot, fog, sun, light, hemiI, lightI, night, sunDir: sunDir.normalize(), near, far, aurora: w.id === "frost" && time !== "day" ? 1 : w.id === "orbit" || w.id === "crystal" ? 0.5 : 0 };
}

const SKY_VS = "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }";
const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunC; uniform vec3 sunD; uniform float moon; uniform float aur; uniform float t;
varying vec3 vP;
void main(){
  float h = vP.y;
  vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(bot, mid, smoothstep(-0.3, 0.0, h));
  float s = max(dot(vP, sunD), 0.0);
  vec3 ax = normalize(cross(sunD, vec3(0.0, 1.0, 0.0))); vec3 ay = cross(ax, sunD);
  vec2 q = vec2(dot(vP, ax), dot(vP, ay)) / (0.06 + moon * 0.02);
  float disc = step(abs(q.x), 1.0) * step(abs(q.y), 1.0) * step(0.0, s);
  float crater = moon * step(0.45, fract(q.x * 1.5 + 0.2)) * step(0.55, fract(q.y * 1.5 + 0.6)) * 0.35;
  c += sunC * (disc * (1.6 - crater) + pow(s, 18.0) * 0.55 + pow(s, 3.0) * 0.16);
  if (aur > 0.0) {
    float band = sin(vP.x * 6.0 + t * 0.15 + sin(vP.z * 4.0 + t * 0.1) * 1.5) * 0.5 + 0.5;
    float a = smoothstep(0.2, 0.4, h) * smoothstep(0.85, 0.5, h) * pow(band, 3.0);
    c += aur * a * mix(vec3(0.2, 1.0, 0.6), vec3(0.75, 0.3, 1.0), band) * 0.7;
  }
  gl_FragColor = vec4(c, 1.0);
}`;
const col = (h: string) => { const [r, g, b] = rgb(h); return new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(); };

interface WeatherCfg { n: number; size: [number, number, number]; color: string; glow: boolean; fall: number; drift: number; wobble: number; spin: boolean }
const WEATHER: Partial<Record<Weather, WeatherCfg>> = {
  rain: { n: 480, size: [0.03, 0.9, 0.03], color: "#AEC8F0", glow: false, fall: 26, drift: 1.5, wobble: 0, spin: false },
  snow: { n: 380, size: [0.12, 0.12, 0.12], color: "#F4F8FF", glow: false, fall: 2.4, drift: 1.2, wobble: 1.2, spin: true },
  ash: { n: 280, size: [0.12, 0.12, 0.12], color: "#6A6A70", glow: false, fall: 1.4, drift: 1.6, wobble: 1, spin: true },
  embers: { n: 240, size: [0.1, 0.1, 0.1], color: "#FF8A2A", glow: true, fall: -1.8, drift: 1.4, wobble: 1.4, spin: true },
  fireflies: { n: 130, size: [0.12, 0.12, 0.12], color: "#D8FF6A", glow: true, fall: 0, drift: 0.6, wobble: 1.6, spin: false },
  sand: { n: 320, size: [0.5, 0.04, 0.04], color: "#E8C890", glow: false, fall: 0.6, drift: 11, wobble: 0.5, spin: false },
  spores: { n: 200, size: [0.12, 0.12, 0.12], color: "#C84AFF", glow: true, fall: -0.5, drift: 0.8, wobble: 1.4, spin: true },
  petals: { n: 180, size: [0.18, 0.04, 0.14], color: "#FFB0C8", glow: false, fall: 1.4, drift: 1.6, wobble: 1.6, spin: true },
  leaves: { n: 140, size: [0.22, 0.04, 0.18], color: "#E8903A", glow: false, fall: 1.6, drift: 1.8, wobble: 1.6, spin: true },
  sparkle: { n: 160, size: [0.08, 0.08, 0.08], color: "#FFF4C0", glow: true, fall: 0.3, drift: 0.5, wobble: 1.2, spin: true },
};

export interface Anim { obj: THREE.Object3D; kind: "spinY" | "spinZ" | "spinX" | "blink" | "bob" | "pulse" | "flicker"; speed: number; amp?: number; phase?: number }
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ the far ring
function at(v: Vox, a: number, R: number, y: number, fn: () => void) {
  const prev = v.m, m = new THREE.Matrix4().makeRotationY(-a); m.setPosition(Math.sin(a) * R, y, -Math.cos(a) * R); v.m = m; fn(); v.m = prev;
}
function farRing(w: World, night: boolean, r: Rng, v: Vox, g: Vox, seaY: number) {
  const k = w.backdrop.kind, A = w.backdrop.a, B = w.backdrop.b, C = w.backdrop.c, fogc = w.sky.fog;
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + r() * 0.08, R = 440 + r() * 150, base = seaY;
    at(v, a, R, base, () => at(g, a, R, base, () => {
      const H = 40 + r() * 90, W = 50 + r() * 60;
      const c1 = mix(A, fogc, 0.2), c2 = mix(B, fogc, 0.2);
      switch (k) {
        case "towers": case "circuit": case "golden": {
          const th = H * 1.6; v.box(-W / 6, 0, -W / 6, W / 6, th, W / 6, c1, { ao: 0.04, lum: 0.9 });
          for (let y = 6; y < th - 6; y += 7) for (let x = -W / 6 + 2; x < W / 6 - 3; x += 4) if (r() < (night ? 0.45 : 0.25)) g.box(x, y, W / 6, x + 2, y + 3, W / 6 + 0.3, night ? (r() < 0.5 ? "#FFE0A0" : C) : shade(c1, 0.15), { ao: 0 });
          if (r() < 0.4) g.box(-1, th, -1, 1, th + 3, 1, C);
          break;
        }
        case "volcano": case "peaks": case "hills": case "mesas": case "autumn": case "jungle": case "spooky": case "pagodas": case "pyramids": case "candy": {
          const layers = k === "mesas" ? 3 : 6;
          for (let s = 0; s < layers; s++) { const f = k === "mesas" ? 1 - s * 0.08 : 1 - s * 0.16; v.box(-W / 2 * f, s * H / layers, -W / 3 * f, W / 2 * f, (s + 1) * H / layers, W / 3 * f, s === layers - 1 && (k === "peaks") ? "#F4F8FC" : s % 2 ? c1 : c2, { ao: 0.04, lum: 0.92 }); }
          if (k === "volcano" && i % 5 === 0) g.box(-4, H, -4, 4, H + 3, 4, C);
          if (k === "pyramids" && i % 6 === 0) for (let s = 0; s < 12; s++) { const f = 30 * (1 - s / 12); v.box(-f, H + s * 3, -f, f, H + s * 3 + 3, f, mix(C, fogc, 0.3)); }
          if (k === "candy" && i % 3 === 0) g.box(-3, H, -3, 3, H + 12, 3, C);
          if (k === "pagodas" && i % 4 === 0) for (let s = 0; s < 4; s++) { const f = 8 - s * 1.6; v.box(-f, H + s * 7, -f, f, H + s * 7 + 2, f, "#3A2A2A"); v.box(-f + 2, H + s * 7 + 2, -f + 2, f - 2, H + s * 7 + 7, f - 2, C); }
          if (k === "spooky" && i % 5 === 0) g.box(-2, H * 0.6, W / 3, 2, H * 0.6 + 3, W / 3 + 0.3, C);
          break;
        }
        case "sea": case "stormclouds": {
          v.box(-W / 2, 0, -W / 4, W / 2, H * 0.4, W / 4, c1, { ao: 0.04 });
          if (k === "stormclouds") { v.box(-W / 1.5, H * 1.4, -W / 3, W / 1.5, H * 1.8, W / 3, c2, { ao: 0.02 }); if (i % 4 === 0) g.box(-0.6, H * 0.4, -0.6, 0.6, H * 1.4, 0.6, C); }
          break;
        }
        case "crystals": g.box(-4, 0, -4, 4, H * 1.2, 4, i % 2 ? C : mix(C, "#3AF0FF", 0.5)); v.box(-W / 3, 0, -W / 4, W / 3, H * 0.4, W / 4, c1); break;
        case "castles": { v.box(-W / 2, 0, -W / 5, W / 2, H * 0.3, W / 5, mix("#FFFFFF", fogc, 0.3)); for (const x of [-W / 3, 0, W / 3]) { v.box(x - 5, H * 0.3, -5, x + 5, H * 0.9, 5, c1); v.box(x - 6, H * 0.9, -6, x + 6, H, 6, mix(B, fogc, 0.3)); g.box(x - 0.3, H, -0.3, x + 0.3, H + 10, 0.3, C); } break; }
        case "toys": { v.box(-12, 0, -12, 12, H * 0.5, 12, i % 3 === 0 ? A : i % 3 === 1 ? B : C, { ao: 0.04 }); v.box(-8, H * 0.5, -8, 8, H * 0.8, 8, i % 3 === 0 ? C : A); break; }
        case "planets": { if (i % 4 === 0) { const R2 = 20 + r() * 30; for (let s = 0; s < 5; s++) { const f = Math.sin(((s + 0.5) / 5) * Math.PI); v.box(-R2 * f, H + s * R2 * 0.4, -R2 * f, R2 * f, H + (s + 1) * R2 * 0.4, R2 * f, i % 8 === 0 ? "#C87A5A" : "#7A8AC8"); } } break; }
        case "mushrooms": { v.box(-3, 0, -3, 3, H, 3, "#E8DCC8"); g.box(-W / 3, H, -W / 3, W / 3, H + 10, W / 3, i % 2 ? C : mix(C, "#FF6AD8", 0.6)); break; }
        default: v.box(-W / 2, 0, -W / 4, W / 2, H, W / 4, c1);
      }
    }));
  }
}

// ------------------------------------------------------------------ the landmark
function landmark(w: World, mats: { lit: THREE.Material; glow: THREE.Material }, root: THREE.Group, anims: Anim[], night: boolean) {
  const v = new Vox(), g = new Vox();
  const add = (vv: Vox, mat: THREE.Material) => { const m = new THREE.Mesh(vv.geometry(), mat); m.frustumCulled = false; root.add(m); return m; };
  const A = w.accent;
  const isle = (R: number) => { for (let k = 0; k < 7; k++) { const s = R * (1 - k * 0.13); v.box(-s, -k * 6 - 6, -s, s, -k * 6, s, k % 2 ? w.island.rock : w.island.rock2, { ao: 0.1 }); } v.box(-R, 0, -R, R, 2, R, w.island.top); };
  switch (w.landmark) {
    case "windmill": {
      isle(30); v.box(-6, 2, -6, 6, 40, 6, "#F4F0E6", { ao: 0.1 }); for (let s = 0; s < 4; s++) v.box(-7 + s * 1.5, 40 + s * 3, -7 + s * 1.5, 7 - s * 1.5, 43 + s * 3, 7 - s * 1.5, "#8A3A2A");
      const bl = new Vox(); for (let k = 0; k < 4; k++) bl.rotated(0, 0, 0, 0, 0, (k / 4) * TAU, () => { bl.box(-0.8, 0, -0.4, 0.8, 26, 0.4, "#8A6A4A"); bl.box(0.8, 6, -0.3, 6, 25, 0.3, "#F4F0E6"); });
      const bm = add(bl, mats.lit); bm.position.set(0, 36, 7); anims.push({ obj: bm, kind: "spinZ", speed: 0.5 }); break;
    }
    case "balloons": for (let k = 0; k < 5; k++) { const b = new Vox(), c = ["#E8343A", "#FFD23F", "#3A6FD0", "#3E9A5A", "#FF8A2A"][k]; for (let s = 0; s < 6; s++) { const f = Math.sin(((s + 0.5) / 6) * Math.PI) * 9; b.box(-f, s * 3, -f, f, s * 3 + 3, f, s % 2 ? c : "#F4F0E6", { ao: 0.06 }); } b.box(-2, -8, -2, 2, -5, 2, "#8A6A4A"); const m = add(b, mats.lit); m.position.set((k - 2) * 40, 20 + k * 12, k % 2 * 30); anims.push({ obj: m, kind: "bob", speed: 0.4 + k * 0.1, amp: 4, phase: k }); } break;
    case "icepeak": for (let s = 0; s < 14; s++) { const f = 70 * (1 - s / 14); v.box(-f, s * 12 - 40, -f * 0.8, f, s * 12 - 28, f * 0.8, s > 9 ? "#F4F8FC" : s % 2 ? "#C8E0F4" : "#A8C8E8", { ao: 0.05 }); } break;
    case "skytower": { for (let i = 0; i < 14; i++) { const s = 6 - i * 0.3; v.box(-s, i * 14 - 40, -s, s, i * 14 - 26, s, i % 2 ? "#3A3A5A" : "#2A2A44", { ao: 0.05 }); } v.box(-16, 110, -16, 16, 122, 16, "#4A4A6A"); g.box(-16.4, 114, -16.4, 16.4, 118, 16.4, A); v.box(-0.8, 150, -0.8, 0.8, 190, 0.8, "#E8343A"); const bl = new Vox(); bl.box(-1.5, 0, -1.5, 1.5, 2, 1.5, "#FF3A3A"); const bm = add(bl, mats.glow); bm.position.y = 190; anims.push({ obj: bm, kind: "blink", speed: 1 }); break; }
    case "volcano": { const cone = columns(30, 30, 9, (i, j) => Math.max(0, 22 - Math.hypot(i - 14.5, j - 14.5) * 1.55) - (Math.hypot(i - 14.5, j - 14.5) < 3 ? 4 : 0), (_i, _j, y, top) => (top && y > 14 ? "#5A2A22" : shade("#2E2424", y * 0.012)), 2); const cm = new THREE.Mesh(cone, mats.lit); cm.position.y = -80; cm.frustumCulled = false; root.add(cm); const lv = new Vox(); lv.box(-24, 0, -24, 24, 4, 24, "#FF6A1E"); for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; lv.box(Math.cos(a) * 30 - 4, -k * 16 - 16, Math.sin(a) * 30 - 4, Math.cos(a) * 30 + 4, -k * 16, Math.sin(a) * 30 + 4, "#FF8A2A"); } const lm = add(lv, mats.glow); lm.position.y = 115; anims.push({ obj: lm, kind: "pulse", speed: 1.4, amp: 0.08 }); break; }
    case "lollipop": for (let k = 0; k < 3; k++) { const l = new Vox(); l.box(-1.5, -60, -1.5, 1.5, 40, 1.5, "#F4F4F4"); for (let s = 0; s < 8; s++) l.box(-20 + s * 2.5, 40 + s * 2.5, -4, 20 - s * 2.5, 45 + s * 2.5, 4, s % 2 ? "#FF6AA8" : "#FFE14A"); const m = add(l, mats.glow); m.position.set((k - 1) * 70, 0, k === 1 ? -30 : 0); anims.push({ obj: m, kind: "spinY", speed: 0.15 + k * 0.05 }); } break;
    case "templeface": { isle(36); for (let s = 0; s < 6; s++) { const f = 26 - s * 4; v.box(-f, 2 + s * 8, -f, f, 10 + s * 8, f, s % 2 ? "#7A8A6A" : "#6A7A5A", { ao: 0.08 }); } v.box(-8, 50, 10, 8, 66, 12, "#8A9A76"); g.box(-6, 58, 12, -2, 62, 12.4, "#C8FF6A"); g.box(2, 58, 12, 6, 62, 12.4, "#C8FF6A"); break; }
    case "galleon": { v.box(-12, -6, -40, 12, 8, 40, "#6A4A32", { ao: 0.1 }); v.box(-13, 6, -40, 13, 8, 40, "#8A6A4A"); for (const z of [-20, 5, 28]) { v.box(-0.8, 8, z - 0.8, 0.8, 60, z + 0.8, "#5A3A22"); v.box(-14, 22, z - 0.4, 14, 46, z + 0.4, "#F4F0E6"); } for (let k = 0; k < 8; k++) g.box(12.1, 0, -30 + k * 8, 12.4, 3, -27 + k * 8, night ? "#FFD88A" : "#2A2A30"); break; }
    case "geode": for (let k = 0; k < 9; k++) { const c = new Vox(), h = 40 + k * 9; c.box(-4, 0, -4, 4, h, 4, k % 2 ? "#C84AFF" : "#3AF0FF"); c.box(-2, h, -2, 2, h + 8, 2, "#FFFFFF"); const m = add(c, mats.glow); const a = (k / 9) * TAU; m.position.set(Math.cos(a) * 50, -40, Math.sin(a) * 40); m.rotation.set(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3); anims.push({ obj: m, kind: "pulse", speed: 0.8 + k * 0.1, amp: 0.05, phase: k }); } break;
    case "skycastle": { isle(40); v.box(-30, 2, -20, 30, 30, 20, "#E8E4DC", { ao: 0.08 }); for (const x of [-32, 32]) { v.box(x - 7, 2, -7, x + 7, 60, 7, "#F4F0E8"); for (let s = 0; s < 5; s++) v.box(x - 7.4 + s * 1.4, 60 + s * 4, -7.4 + s * 1.4, x + 7.4 - s * 1.4, 64 + s * 4, 7.4 - s * 1.4, "#3A6AB0"); } v.box(-9, 30, -9, 9, 80, 9, "#F4F0E8"); for (let s = 0; s < 6; s++) v.box(-9.5 + s * 1.5, 80 + s * 4.5, -9.5 + s * 1.5, 9.5 - s * 1.5, 84.5 + s * 4.5, 9.5 - s * 1.5, "#3A6AB0"); for (const x of [-32, 0, 32]) { const f = new Vox(); f.box(0, 0, -0.2, 10, 5, 0.2, A); const fm = add(f, mats.lit); fm.position.set(x, x === 0 ? 112 : 84, 0); anims.push({ obj: fm, kind: "bob", speed: 2.4, amp: 0.25, phase: x }); } break; }
    case "pyramid": for (let k = 0; k < 3; k++) { const x = (k - 1) * 110, S = k === 1 ? 70 : 50; for (let s = 0; s < 16; s++) { const f = S * (1 - s / 16); v.box(x - f, -50 + s * (S / 11), -f, x + f, -50 + (s + 1) * (S / 11), f, k === 1 ? "#E0BC80" : "#D8B47A", { ao: 0.05 }); } } break;
    case "ringgate": { const ring = new Vox(); for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; ring.box(Math.cos(a) * 60 - 4, Math.sin(a) * 60 - 4, -3, Math.cos(a) * 60 + 4, Math.sin(a) * 60 + 4, 3, k % 2 ? "#3AF0FF" : "#7CFF4F"); } const rm = add(ring, mats.glow); rm.position.y = 60; anims.push({ obj: rm, kind: "spinZ", speed: 0.12 }); break; }
    case "bigtree": { isle(34); v.box(-6, 2, -6, 6, 70, 6, "#6A4A2E", { ao: 0.08 }); for (let s = 0; s < 5; s++) { const f = 40 - s * 7; v.box(-f, 50 + s * 9, -f, f, 60 + s * 9, f, s % 2 ? "#C8602A" : "#E8903A", { ao: 0.1 }); } break; }
    case "manor": { const hill = columns(20, 20, 6, (i, j) => Math.max(0, 7 - Math.hypot(i - 9.5, j - 9.5) * 0.8), (_i, _j, _y, top) => (top ? "#2E3A26" : "#3A3030"), 1); const hm = new THREE.Mesh(hill, mats.lit); hm.position.y = -20; hm.frustumCulled = false; root.add(hm); v.box(-28, 20, -16, 28, 46, 16, "#4A4256", { ao: 0.1 }); for (let s = 0; s < 5; s++) v.box(-30 + s * 2.4, 46 + s * 2.8, -18, 30 - s * 2.4, 48.8 + s * 2.8, 18, "#2A2432"); for (const x of [-32, 32]) { v.box(x - 6, 20, -6, x + 6, 70, 6, "#3E3848"); for (let s = 0; s < 4; s++) v.box(x - 6.8 + s * 1.6, 70 + s * 4, -6.8 + s * 1.6, x + 6.8 - s * 1.6, 74 + s * 4, 6.8 - s * 1.6, "#2A2432"); } const win = new Vox(); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) win.box(-24 + i * 8.8, 26 + j * 10, 16, -20 + i * 8.8, 32 + j * 10, 16.4, "#FFB04A"); const wm = add(win, mats.glow); anims.push({ obj: wm, kind: "flicker", speed: 2.5 }); break; }
    case "pagoda": { isle(30); for (let t = 0; t < 7; t++) { const s = 18 - t * 2.4, y = 2 + t * 12; v.box(-s + 3, y, -s + 3, s - 3, y + 9, s - 3, "#C8342E", { ao: 0.1 }); v.box(-s - 2, y + 9, -s - 2, s + 2, y + 10.6, s + 2, "#2A2A30"); g.box(-s + 1, y + 6, -s + 1, -s + 2.6, y + 8, -s + 2.6, "#FF6A3A"); g.box(s - 2.6, y + 6, s - 2.6, s - 1, y + 8, s - 1, "#FF6A3A"); } v.box(-0.6, 86, -0.6, 0.6, 100, 0.6, "#D8A83A"); break; }
    case "stormeye": { const ring = new Vox(); for (let k = 0; k < 30; k++) { const a = (k / 30) * TAU; ring.box(Math.cos(a) * 80 - 10, -6, Math.sin(a) * 80 - 10, Math.cos(a) * 80 + 10, 6, Math.sin(a) * 80 + 10, k % 2 ? "#3A4458" : "#2A3040"); } const rm = add(ring, mats.lit); rm.position.y = 90; anims.push({ obj: rm, kind: "spinY", speed: 0.08 }); const bolt = new Vox(); for (let k = 0; k < 8; k++) bolt.box(-1 + (k % 2) * 3, k * 10, -1, 1 + (k % 2) * 3, k * 10 + 11, 1, "#9AE8FF"); const bm = add(bolt, mats.glow); bm.position.set(30, 0, 0); anims.push({ obj: bm, kind: "blink", speed: 0.7 }); break; }
    case "robot": { isle(28); v.box(-12, 2, -8, 12, 34, 8, "#C8CCD8", { ao: 0.1 }); v.box(-9, 34, -7, 9, 50, 7, "#B8BCC8"); g.box(-6, 42, 7, -2, 46, 7.4, "#FFD23F"); g.box(2, 42, 7, 6, 46, 7.4, "#FFD23F"); for (const sx of [-1, 1]) v.box(sx * 12, 14, -4, sx * 18, 32, 4, "#E8343A"); const key = new Vox(); key.box(-1, 0, -1, 1, 1, 12, "#D8A83A"); key.box(-6, -1, 12, 6, 2, 14, "#D8A83A"); const km = add(key, mats.lit); km.position.set(0, 24, -8); km.rotation.y = Math.PI; anims.push({ obj: km, kind: "spinZ", speed: 1.2 }); break; }
    case "station": { const e = new Vox(), Rr = 9; for (let i = -Rr; i <= Rr; i++) for (let j = -Rr; j <= Rr; j++) for (let k = -Rr; k <= Rr; k++) { const dd = Math.hypot(i, j, k); if (dd > Rr || dd < Rr - 1.6) continue; const land = Math.sin(i * 0.7 + k * 0.3) + Math.cos(j * 0.6 - k * 0.5) > 0.6; e.box(i - 0.5, j - 0.5, k - 0.5, i + 0.5, j + 0.5, k + 0.5, j > Rr - 2.5 || j < -Rr + 2.5 ? "#F4F8FC" : land ? "#4E9A3A" : "#2E6AD0", { ao: 0 }); } const em = add(e, mats.glow); em.position.set(0, -60, 0); em.scale.setScalar(9); anims.push({ obj: em, kind: "spinY", speed: 0.02 }); const st = new Vox(); for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; st.box(Math.cos(a) * 40 - 3, -2, Math.sin(a) * 40 - 3, Math.cos(a) * 40 + 3, 2, Math.sin(a) * 40 + 3, "#C8CCD8"); } st.box(-2, -40, -2, 2, 40, 2, "#8A8A96"); const sm = add(st, mats.lit); sm.position.set(80, 120, 0); anims.push({ obj: sm, kind: "spinY", speed: 0.1 }); break; }
    case "megashroom": { v.box(-6, -60, -6, 6, 60, 6, "#E8DCC8", { ao: 0.08 }); const cap = new Vox(); for (let s = 0; s < 5; s++) { const f = 50 - s * 9; cap.box(-f, s * 5, -f, f, s * 5 + 5, f, s % 2 ? "#FF6AD8" : "#C84AFF"); } const cm = add(cap, mats.glow); cm.position.y = 60; anims.push({ obj: cm, kind: "pulse", speed: 0.8, amp: 0.03 }); break; }
    case "citadel": { isle(50); for (let k = 0; k < 7; k++) { const x = (k - 3) * 14, h = 40 + (3 - Math.abs(k - 3)) * 22; v.box(x - 6, 2, -6, x + 6, h, 6, k % 2 ? "#F4F0E6" : "#E8E0D0", { ao: 0.08 }); for (let s = 0; s < 4; s++) v.box(x - 6.4 + s * 1.6, h + s * 5, -6.4 + s * 1.6, x + 6.4 - s * 1.6, h + s * 5 + 5, 6.4 - s * 1.6, "#D8A83A"); } g.box(-3, 120, -3, 3, 126, 3, "#FFE8A0"); break; }
  }
  if (!v.empty) add(v, mats.lit);
  if (!g.empty) add(g, mats.glow);
}

export class Sky {
  readonly hemi: THREE.HemisphereLight; readonly sun: THREE.DirectionalLight; readonly look: Look;
  readonly group = new THREE.Group(); private follow = new THREE.Group(); private land = new THREE.Group();
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>; private stars: THREE.Points | null = null;
  private clouds: THREE.InstancedMesh; private cloudD: Float32Array;
  private sea: THREE.Mesh; private seaTex: THREE.CanvasTexture;
  private wx: THREE.InstancedMesh | null = null; private wxCfg: WeatherCfg | null = null; private wxD: Float32Array | null = null;
  private anims: Anim[] = []; private disposables: { dispose(): void }[] = [];
  private landA: number;
  constructor(private scene: THREE.Scene, w: World, plan: StagePlan, q: Quality, shadows: boolean, phone: boolean, mats: { lit: THREE.Material; glow: THREE.Material }, private seaY: number) {
    const r = makeRng(plan.seed ^ 0x51f15e);
    const L = lookFor(w, plan.time, plan.weather); this.look = L;
    const night = plan.time === "night";
    scene.add(this.group); this.group.add(this.follow, this.land);
    scene.fog = new THREE.Fog(L.fog, L.near, L.far);
    this.hemi = new THREE.HemisphereLight(L.light, shade(w.island.top, -0.3), L.hemiI);
    this.sun = new THREE.DirectionalLight(L.light, L.lightI);
    if (shadows) { this.sun.castShadow = true; const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 160; this.sun.shadow.mapSize.set(q === "high" ? 2048 : 1024, q === "high" ? 2048 : 1024); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04; }
    this.group.add(this.hemi, this.sun, this.sun.target);
    const skyM = new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: col(L.top) }, mid: { value: col(L.mid) }, bot: { value: col(L.bot) }, sunC: { value: col(L.sun) }, sunD: { value: L.sunDir.clone() }, moon: { value: night ? 1 : 0 }, aur: { value: L.aurora }, t: { value: 0 } } });
    this.skyU = skyM.uniforms;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyM); this.sky.frustumCulled = false; this.sky.renderOrder = -1; this.follow.add(this.sky); this.disposables.push(this.sky.geometry, skyM);
    if (night || L.night > 0.2 || w.id === "orbit") {
      const n = 1000, P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = r() * TAU, h = -0.2 + r() * 1.15, rr = Math.sqrt(Math.max(0, 1 - h * h)); P[i * 3] = Math.cos(a) * rr * 850; P[i * 3 + 1] = h * 850; P[i * 3 + 2] = Math.sin(a) * rr * 850; }
      const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.BufferAttribute(P, 3));
      const m = new THREE.PointsMaterial({ color: "#FFFFFF", size: 1.8, sizeAttenuation: false, fog: false, transparent: true, opacity: night ? 0.95 : 0.5 });
      this.stars = new THREE.Points(gg, m); this.stars.frustumCulled = false; this.follow.add(this.stars); this.disposables.push(gg, m);
    }
    // clouds drifting at the road's height and above
    const cv = new Vox();
    cv.box(-7, 0, -3.5, 7, 2.6, 3.5, "#FFFFFF", { ao: 0.25 }); cv.box(-4, 2.6, -2.4, 4.6, 4.6, 2.6, "#FFFFFF"); cv.box(-9, 0, -2.4, -6, 1.8, 2.4, "#FFFFFF"); cv.box(6, 0.4, -2.8, 10, 2.2, 2, "#FFFFFF");
    const cm = new THREE.MeshLambertMaterial({ vertexColors: true, color: mix(L.mid, "#FFFFFF", night ? 0.2 : 0.8), transparent: true, opacity: w.id === "orbit" ? 0 : night ? 0.45 : 0.95 });
    const nc = phone ? 18 : 30;
    this.clouds = new THREE.InstancedMesh(cv.geometry(), cm, nc); this.clouds.frustumCulled = false;
    this.cloudD = new Float32Array(nc * 4);
    for (let i = 0; i < nc; i++) { this.cloudD[i * 4] = (r() - 0.5) * 700; this.cloudD[i * 4 + 1] = seaY + 20 + r() * 110; this.cloudD[i * 4 + 2] = (r() - 0.5) * 700; this.cloudD[i * 4 + 3] = 1.4 + r() * 2.8; }
    this.group.add(this.clouds); this.disposables.push(this.clouds.geometry, cm, this.clouds);
    // the sea below
    this.seaTex = seaTexture(w, r);
    const sm = new THREE.MeshLambertMaterial({ map: this.seaTex, emissive: w.sea === "lava" ? "#FF4A1E" : w.sea === "city" ? "#1A1030" : "#000000", emissiveIntensity: w.sea === "lava" ? 0.9 : 0.6, emissiveMap: w.sea === "lava" || w.sea === "city" ? this.seaTex : null });
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), sm); this.sea.rotation.x = -Math.PI / 2; this.sea.position.y = seaY; this.sea.receiveShadow = false;
    this.follow.add(this.sea); this.disposables.push(this.sea.geometry, sm, this.seaTex);
    // the far ring and the landmark travel with the camera
    const v = new Vox(), g = new Vox();
    farRing(w, night, r, v, g, seaY - 10);
    const fm = new THREE.Mesh(v.geometry(), mats.lit); fm.frustumCulled = false; this.follow.add(fm); this.disposables.push(fm.geometry);
    if (!g.empty) { const gm = new THREE.Mesh(g.geometry(), mats.glow); gm.frustumCulled = false; this.follow.add(gm); this.disposables.push(gm.geometry); }
    landmark(w, mats, this.land, this.anims, night);
    this.landA = 0.6 + r() * 0.6;
    this.land.traverse((o) => { if ((o as THREE.Mesh).isMesh) this.disposables.push((o as THREE.Mesh).geometry); });
    // weather
    const cfg = WEATHER[plan.weather];
    if (cfg) {
      const n = Math.round(cfg.n * (phone ? 0.5 : q === "low" ? 0.6 : 1));
      const gg = new THREE.BoxGeometry(cfg.size[0], cfg.size[1], cfg.size[2]);
      const m = cfg.glow ? new THREE.MeshBasicMaterial({ color: cfg.color, toneMapped: false, fog: false }) : new THREE.MeshLambertMaterial({ color: cfg.color, emissive: shade(cfg.color, -0.6) });
      this.wx = new THREE.InstancedMesh(gg, m, n); this.wx.frustumCulled = false; this.wx.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.wxCfg = cfg; this.wxD = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) { this.wxD[i * 5] = (r() - 0.5) * 60; this.wxD[i * 5 + 1] = (r() - 0.5) * 30; this.wxD[i * 5 + 2] = (r() - 0.5) * 60; this.wxD[i * 5 + 3] = r() * 100; this.wxD[i * 5 + 4] = 0.6 + r() * 0.8; }
      this.group.add(this.wx); this.disposables.push(gg, m, this.wx);
    }
  }
  private _o = new THREE.Object3D();
  update(dt: number, t: number, cam: THREE.Vector3, heading: number) {
    this.skyU.t.value = t;
    this.follow.position.set(cam.x, 0, cam.z);
    if (this.stars) this.stars.position.y = cam.y;
    this.sky.position.y = cam.y;
    // the landmark sits far off to one side of the way you're heading, and turns with the road a little
    const a = heading + this.landA;
    this.land.position.set(cam.x + Math.sin(a) * 300, this.seaY - 10, cam.z + Math.cos(a) * 300);
    this.land.rotation.y = a + Math.PI;
    for (const an of this.anims) {
      const ph = an.phase ?? 0;
      switch (an.kind) {
        case "spinY": an.obj.rotation.y = t * an.speed + ph; break;
        case "spinZ": an.obj.rotation.z = t * an.speed + ph; break;
        case "spinX": an.obj.rotation.x = t * an.speed + ph; break;
        case "blink": an.obj.visible = Math.sin(t * an.speed * TAU + ph) > 0; break;
        case "flicker": an.obj.scale.y = 0.9 + Math.sin(t * an.speed + ph) * 0.06; break;
        case "pulse": { const s = 1 + Math.sin(t * an.speed + ph) * (an.amp ?? 0.05); an.obj.scale.set(s, s, s); break; }
        case "bob": an.obj.position.y += Math.sin(t * an.speed + ph) * (an.amp ?? 1) * dt; break;
      }
    }
    this.sun.position.set(cam.x + this.look.sunDir.x * 80, cam.y + this.look.sunDir.y * 80, cam.z + this.look.sunDir.z * 80);
    this.sun.target.position.set(cam.x, cam.y - 4, cam.z); this.sun.target.updateMatrixWorld();
    this.seaTex.offset.set((t * 0.004) % 1, (t * 0.002) % 1);
    const o = this._o;
    for (let i = 0; i < this.clouds.count; i++) {
      const D = this.cloudD; D[i * 4] += dt * 3;
      let x = D[i * 4] - cam.x, z = D[i * 4 + 2] - cam.z;
      if (x > 350) x -= 700; else if (x < -350) x += 700; if (z > 350) z -= 700; else if (z < -350) z += 700;
      // never drift through the camera: push close clouds out to the side
      const d2 = x * x + z * z;
      if (d2 < 4900 && Math.abs(D[i * 4 + 1] - cam.y) < 34) { const L = Math.sqrt(d2) || 1; x = x / L * 70; z = z / L * 70; }
      D[i * 4] = x + cam.x; D[i * 4 + 2] = z + cam.z;
      o.position.set(D[i * 4], D[i * 4 + 1], D[i * 4 + 2]); o.rotation.set(0, i, 0); o.scale.setScalar(D[i * 4 + 3]); o.updateMatrix(); this.clouds.setMatrixAt(i, o.matrix);
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    const wx = this.wx, D = this.wxD, cfg = this.wxCfg;
    if (wx && D && cfg) {
      for (let i = 0; i < wx.count; i++) {
        const k = i * 5;
        D[k + 3] += dt;
        D[k] += (cfg.drift * 0.6 + Math.sin(D[k + 3] * 0.9 + i) * cfg.wobble) * dt;
        D[k + 1] -= cfg.fall * D[k + 4] * dt + (cfg.fall === 0 ? Math.sin(D[k + 3] * 1.3 + i * 0.7) * 0.4 * dt : 0);
        D[k + 2] += Math.cos(D[k + 3] * 0.7 + i) * cfg.wobble * 0.6 * dt;
        let x = D[k] - cam.x, y = D[k + 1] - cam.y, z = D[k + 2] - cam.z;
        if (x > 30) x -= 60; else if (x < -30) x += 60; if (z > 30) z -= 60; else if (z < -30) z += 60; if (y < -15) y += 30; else if (y > 15) y -= 30;
        if (cfg.fall < 20) { const d2 = x * x + z * z; if (d2 < 72 && Math.abs(y) < 5) { const Lr = Math.sqrt(d2) || 1; x = x / Lr * 8.5; z = z / Lr * 8.5; } }
        D[k] = x + cam.x; D[k + 1] = y + cam.y; D[k + 2] = z + cam.z;
        o.position.set(D[k], D[k + 1], D[k + 2]);
        if (cfg.spin) o.rotation.set(D[k + 3] * 1.3, D[k + 3] * 0.9, 0); else o.rotation.set(0, 0, 0);
        o.scale.setScalar(D[k + 4]); o.updateMatrix(); wx.setMatrixAt(i, o.matrix);
      }
      wx.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() { for (const d of this.disposables) d.dispose(); this.group.removeFromParent(); this.scene.fog = null; }
}

function seaTexture(w: World, r: Rng) {
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d")!, base = w.seaColor;
  const px = (cx: number, cy: number, s: number, col: string) => { x.fillStyle = col; x.fillRect(cx, cy, s, s); };
  for (let j = 0; j < S; j += 8) for (let i = 0; i < S; i += 8) px(i, j, 8, shade(base, (r() - 0.5) * 0.08));
  switch (w.sea) {
    case "clouds": for (let k = 0; k < 60; k++) { const cx = r() * S, cy = r() * S, R = 10 + r() * 26; x.fillStyle = shade(base, r() < 0.5 ? -0.06 : 0.04); x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill(); } break;
    case "ocean": for (let k = 0; k < 120; k++) px(Math.floor(r() * S / 8) * 8, Math.floor(r() * S / 8) * 8, 8, shade(base, 0.18 + r() * 0.15)); break;
    case "lava": for (let k = 0; k < 90; k++) px(Math.floor(r() * S / 8) * 8, Math.floor(r() * S / 8) * 8, 8 + Math.floor(r() * 2) * 8, r() < 0.5 ? "#FFD23F" : "#3A1A14"); break;
    case "city": for (let k = 0; k < 260; k++) px(Math.floor(r() * S / 4) * 4, Math.floor(r() * S / 4) * 4, 4, w.glow[Math.floor(r() * w.glow.length)] ?? "#FFE08A"); break;
    case "void": for (let k = 0; k < 80; k++) px(Math.floor(r() * S), Math.floor(r() * S), 2, "#FFFFFF"); break;
    case "sand": for (let j = 0; j < S; j += 16) for (let i = 0; i < S; i += 4) px(i, j + Math.round(Math.sin(i * 0.08) * 4), 4, shade(base, -0.1)); break;
    case "forest": for (let k = 0; k < 140; k++) { const cx = r() * S, cy = r() * S, R = 4 + r() * 10; x.fillStyle = shade(base, (r() - 0.4) * 0.3); x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill(); } break;
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
