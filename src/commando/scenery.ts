// Cubeland Commando — everything around the battlefield. The valley you fight in is ringed by a real voxel landscape,
// built block by block from a height map in the region's own shape: rolling hills, snowy mountains, rippling dunes,
// terraced mesas, sheer cliffs, cave walls under a stone ceiling, ice or crystal spikes, or islands in the sea. Its
// layers are coloured like the ground they're cut from (grass on top, then dirt, then stone, snow on the peaks), with
// trees, rocks and houses on the slopes, water or lava filling the low ground, floating islands with waterfalls in the
// sky, and one landmark set piece per region, big and alive: a giant oak with a treehouse, a waterfall with a rainbow,
// a pyramid, a jungle temple, an ice castle, a tower of glowing mushrooms, a stone arch, a pagoda, a giant geode, a
// witch's tower, a lighthouse with its beam turning, a lava fortress, an amethyst spire, a floating temple, a haunted
// manor, a pirate galleon, a sunken colossus, a clock tower with its hands turning, a frozen tree and the Rift Gate.
// Near land uses 2 m blocks, far land 6 m blocks (so the whole horizon is blocky but light); static parts are merged
// into a few meshes (lit + glowing); moving parts are their own meshes, animated in animate().
import * as THREE from "three";
import { Vox, columns } from "./vox";
import { buildProp } from "./props";
import { fbm, makeRng, noise2, shade, type Rng } from "./util";
import type { World } from "./worlds";
import type { Quality } from "@/lib/perf";

export interface Anim { obj: THREE.Object3D; kind: "spinY" | "spinZ" | "spinX" | "blink" | "pulse" | "bob" | "slide" | "flicker" | "float" | "fall"; speed: number; amp?: number; base?: number; phase?: number }
export interface Backdrop { group: THREE.Group; anims: Anim[]; water: { y: number; color: string; lava: boolean } | null; heightAt: (x: number, z: number) => number }
interface Mats { lit: THREE.Material; glow: THREE.Material }

const TAU = Math.PI * 2;
export const FIELD = 42;       // the battlefield's half size
const VALLEY = 47;             // where the land starts to rise

/** the land height (m) at a point, for a world's shape — shared by the near and far rings and the decorations */
function landFn(w: World, seed: number) {
  const n1 = noise2(seed), n2 = noise2(seed + 17), n3 = noise2(seed + 91);
  const L = w.land, H = L.height;
  return (x: number, z: number) => {
    const cheb = Math.max(Math.abs(x), Math.abs(z)), eu = Math.hypot(x, z);
    const d = cheb * 0.72 + eu * 0.28 - VALLEY;
    if (d < 0 && L.shape !== "islands") return 0;
    const f = fbm(n1, x * 0.018, z * 0.018, 3), g = fbm(n2, x * 0.05, z * 0.05, 2), rr = n3(x * 0.008, z * 0.008);
    const far = Math.min(1, Math.max(0, d) / 160);
    switch (L.shape) {
      case "hills": return Math.max(0, Math.min(H * 1.8, d * 0.32 + (f - 0.35) * H * 1.3 + g * 3) * (0.7 + far * 0.5));
      case "mountains": { const ridge = 1 - Math.abs(f * 2 - 1), ramp = Math.min(1, d / 50); return Math.max(0, Math.min(H * 2.4, d * 0.42 + ridge * H * (0.25 + ramp * 0.9 + far * 1.2) + g * 4 - 2)); }
      case "dunes": return Math.max(0, d * 0.12 + (Math.sin(x * 0.07 + f * 6) * 0.5 + 0.5) * H * 0.55 + (f - 0.4) * H * 0.6);
      case "canyon": { const raw = d * 0.9 + (f - 0.4) * H; const step = 7; const tier = Math.floor(raw / step) * step; return Math.max(0, Math.min(H * 1.6, tier + (rr > 0.62 ? -step : 0))); }
      case "cliffs": { if (d < 7) return Math.max(0, d * 0.45); const tier = Math.floor((d - 7 + (f - 0.4) * 14) / 16); return Math.max(0, Math.min(H * 2, 5 + tier * H * 0.42 + (f - 0.4) * 6 + g * 2 + (rr > 0.72 ? -5 : 0))); }
      case "spikes": return Math.max(0, Math.min(H * 1.4, d * 0.22 + (f - 0.4) * H * 0.9));
      case "cave": return Math.max(0, Math.min(48, d * 1.2 + (f - 0.4) * 14 + g * 4));
      case "islands": { const isl = (f - 0.52) * H * 5 + far * H * 1.2 + (d > 0 ? d * 0.05 : -20); return Math.max(0, Math.min(H * 2.2, isl)); }
    }
  };
}

/** run `fn` with boxes placed at bearing a (radians, 0 = north/−z), radius R, turned to face the valley */
const m4 = new THREE.Matrix4();
function at(v: Vox, x: number, y: number, z: number, ry: number, fn: () => void) {
  const prev = v.m;
  m4.makeRotationY(ry); m4.setPosition(x, y, z);
  v.m = m4.clone();
  fn();
  v.m = prev;
}
function meshOf(v: Vox, mat: THREE.Material) { const m = new THREE.Mesh(v.geometry(), mat); m.frustumCulled = false; return m; }

// ------------------------------------------------------------------ landmarks (with their moving parts)
function landmark(w: World, r: Rng, mats: Mats, night: boolean, root: THREE.Group, anims: Anim[]) {
  const v = new Vox(), g = new Vox();
  const add = (o: THREE.Object3D) => { root.add(o); return o; };
  const A = w.accent, G0 = w.glow[0];
  switch (w.landmark) {
    case "bigoak": {
      for (let i = 0; i < 4; i++) v.box(-3 + (i % 2) * 3, 0, -3 + Math.floor(i / 2) * 3, (i % 2) * 3, 34, Math.floor(i / 2) * 3, i % 2 ? "#6A4A2E" : "#5E4228", { ao: 0.15 });
      for (let k = 0; k < 4; k++) { const a = k * 1.7; v.rotated(0, 24, 0, a, 0, 0.9, () => v.box(-1, 22, -1, 1, 38, 1, "#5E4228")); }
      for (let i = 0; i < 70; i++) { const a = r() * TAU, rr = r() * 18, y = 30 + r() * 16 - rr * 0.25; const s = 3 + r() * 2.5; v.box(Math.cos(a) * rr - s, y, Math.sin(a) * rr - s, Math.cos(a) * rr + s, y + s * 1.2, Math.sin(a) * rr + s, shade("#4E9A32", (r() - 0.5) * 0.2), { ao: 0.05 }); }
      v.box(-6, 20, 2, 6, 21, 10, "#8A6A42"); v.box(-5, 21, 3, 5, 26, 9, "#C8A070", { ao: 0.12 }); for (let s = 0; s < 3; s++) v.box(-6 + s, 26 + s, 2 + s, 6 - s, 27 + s, 10 - s, "#B84A2E");
      g.box(-1, 22, 9, 1, 24, 9.1, night ? "#FFD88A" : "#9AD0F0"); for (let i = 0; i < 6; i++) { const lt = new Vox(); lt.box(-0.4, 0, -0.4, 0.4, 0.8, 0.4, "#FFD27A"); const m = add(meshOf(lt, mats.glow)); const a = i * 1.05; m.position.set(Math.cos(a) * 14, 28 + (i % 3) * 3, Math.sin(a) * 14); anims.push({ obj: m, kind: "float", speed: 1.2, amp: 0.5, phase: i }); }
      break;
    }
    case "waterfall": {
      for (let i = 0; i < 10; i++) v.box(-30 + i * 6, 0, -8, -24 + i * 6, 48 + (i % 3) * 6, 6, shade("#9A9AA0", (i % 3) * 0.04), { ao: 0.1 });
      for (let i = 0; i < 10; i++) v.box(-30 + i * 6, 48 + (i % 3) * 6, -8, -24 + i * 6, 50 + (i % 3) * 6, 6, "#6AB03C");
      const fall = new Vox(); for (let y = 0; y < 50; y += 2) fall.box(-5 + ((y / 2) % 2) * 0.4, y, 6, 5 - ((y / 2) % 2) * 0.4, y + 2, 7.6, y % 4 ? "#8AD8FF" : "#C8F0FF", { ao: 0 });
      const fm = add(meshOf(fall, mats.glow)); anims.push({ obj: fm, kind: "flicker", speed: 7 });
      for (let i = 0; i < 7; i++) { const cs = ["#FF5A5A", "#FFA03A", "#FFE04A", "#5AD85A", "#3AA8FF", "#6A5AE8", "#B05AE8"]; for (let k = 0; k < 14; k++) { const a = Math.PI * (k / 13), R = 26 - i * 1.2; g.box(Math.cos(a) * R - 0.8, Math.sin(a) * R + 8, 14, Math.cos(a) * R + 0.8, Math.sin(a) * R + 9, 14.6, cs[i]); } }
      const mist = new Vox(); for (let i = 0; i < 10; i++) mist.box(-7 + r() * 14, 0, 7 + r() * 5, -5 + r() * 14, 2 + r() * 3, 9 + r() * 5, "#E8F8FF", { ao: 0 }); const mm = add(meshOf(mist, mats.lit)); anims.push({ obj: mm, kind: "pulse", speed: 2, amp: 0.06 });
      break;
    }
    case "pyramid": {
      for (let s = 0; s < 16; s++) { const f = 30 * (1 - s / 16); v.box(-f, s * 3, -f, f, (s + 1) * 3, f, s % 2 ? "#E0BC80" : "#D8B47A", { ao: 0.05 }); }
      v.box(-4, 0, 28, 4, 12, 32, "#C8A060"); g.box(-2, 3, 31.9, 2, 9, 32.1, "#1A1418");
      g.box(-3, 38, 10, 3, 42, 10.2, "#3AE8FF"); g.box(-1, 39, 10.2, 1, 41, 10.4, "#FFFFFF");
      for (const x of [-48, 48]) { for (let s = 0; s < 9; s++) { const f = 14 * (1 - s / 9); v.box(x - f, s * 2.4, -f, x + f, (s + 1) * 2.4, f, "#D8B47A", { ao: 0.05 }); } }
      break;
    }
    case "ziggurat": {
      for (let s = 0; s < 8; s++) { const f = 26 - s * 3; v.box(-f, s * 5, -f, f, s * 5 + 5, f, s % 2 ? "#7A8A6A" : "#6E7E5E", { ao: 0.1 }); v.box(-f - 0.2, s * 5 + 4.2, -f - 0.2, f + 0.2, s * 5 + 5, f + 0.2, "#4E8A3A"); }
      v.box(-4, 0, 22, 4, 40, 28, "#8A8A7A"); for (let s = 0; s < 20; s++) v.box(-4, s * 2, 22 + 6 - s * 0.3, 4, s * 2 + 0.6, 28, "#9A9A8A");
      v.box(-5, 40, -5, 5, 48, 5, "#6E7E5E"); g.box(-2, 41, 5, 2, 46, 5.2, "#7CFF4F"); g.box(-6, 48, -6, 6, 49, 6, A);
      for (let i = 0; i < 12; i++) { const a = r() * TAU, rr = 10 + r() * 14; v.box(Math.cos(a) * rr - 0.2, 10 + r() * 20, Math.sin(a) * rr - 0.2, Math.cos(a) * rr + 0.2, 34, Math.sin(a) * rr + 0.2, "#3A7A2A"); }
      break;
    }
    case "icecastle": {
      v.box(-26, 0, -14, 26, 18, 14, "#B8E4F8", { ao: 0.08 }); for (let i = 0; i < 13; i++) v.box(-26 + i * 4, 18, 12, -24 + i * 4, 21, 14, "#D8F2FC");
      for (const x of [-28, 0, 28]) { const H = x === 0 ? 52 : 36; v.box(x - 5, 0, -5, x + 5, H, 5, "#C8ECFA", { ao: 0.06 }); for (let s = 0; s < 6; s++) v.box(x - 5.4 + s * 0.9, H + s * 2.6, -5.4 + s * 0.9, x + 5.4 - s * 0.9, H + 2.6 + s * 2.6, 5.4 - s * 0.9, "#8AC8F0"); for (let k = 0; k < 4; k++) g.box(x - 1.2, 12 + k * 8, 5, x + 1.2, 15 + k * 8, 5.2, night ? "#FFE8B0" : "#5AF0FF"); }
      const flag = new Vox(); flag.box(0, 0, -0.1, 5, 3, 0.1, A); const fm = add(meshOf(flag, mats.lit)); fm.position.set(0, 70, 0); anims.push({ obj: fm, kind: "bob", speed: 2.4, amp: 0.3 }); v.box(-0.2, 67.6, -0.2, 0.2, 74, 0.2, "#8A9AAA");
      break;
    }
    case "mushtower": {
      for (let k = 0; k < 4; k++) { const y = k * 14, R = 16 - k * 3, cap = k % 2 ? "#D8342E" : "#C84AFF"; v.box(-2.5 + k * 0.5, y, -2.5, 2.5 - k * 0.5, y + 14, 2.5, "#EEE4CE", { ao: 0.12 }); v.box(-R, y + 12, -R, R, y + 15, R, cap, { ao: 0.06 }); v.box(-R * 0.7, y + 15, -R * 0.7, R * 0.7, y + 17, R * 0.7, cap); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.box(Math.cos(a) * R * 0.8 - 0.8, y + 11.4, Math.sin(a) * R * 0.8 - 0.8, Math.cos(a) * R * 0.8 + 0.8, y + 12, Math.sin(a) * R * 0.8 + 0.8, k % 2 ? "#FFE07A" : "#7CFF4F"); } }
      for (let i = 0; i < 10; i++) { const sv = new Vox(); sv.box(-0.4, 0, -0.4, 0.4, 0.8, 0.4, i % 2 ? "#E8B0FF" : "#7CFF4F"); const m = add(meshOf(sv, mats.glow)); const a = i * 0.63; m.position.set(Math.cos(a) * 20, 30 + (i % 4) * 8, Math.sin(a) * 20); anims.push({ obj: m, kind: "float", speed: 0.8, amp: 2, phase: i }); }
      break;
    }
    case "arch": {
      const bands = ["#C8603A", "#E8A060", "#B8502E", "#E8C080", "#A84A2E"];
      for (const x of [-26, 26]) for (let y = 0; y < 44; y += 4) v.box(x - 7, y, -6, x + 7, y + 4, 6, bands[(y / 4) % bands.length], { ao: 0.06 });
      for (let i = 0; i < 16; i++) { const t = i / 15, x = -26 + t * 52, y = 44 + Math.sin(t * Math.PI) * 10; v.box(x - 2.4, y - 6, -6, x + 2.4, y + 4, 6, bands[i % bands.length]); }
      v.box(-34, 52, -6, 34, 54, 6, "#B8744A");
      break;
    }
    case "pagoda": {
      v.box(-14, 0, -14, 14, 3, 14, "#8A8478");
      for (let t = 0; t < 6; t++) { const s = 10 - t * 1.4, y = 3 + t * 6.5; v.box(-s + 1.5, y, -s + 1.5, s - 1.5, y + 4.6, s - 1.5, "#C8342E", { ao: 0.1 }); v.box(-s - 1.2, y + 4.6, -s - 1.2, s + 1.2, y + 5.4, s + 1.2, "#2A2A30"); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) v.box(sx * (s + 1.2) - 0.6, y + 4.8, sz * (s + 1.2) - 0.6, sx * (s + 1.2) + 0.6, y + 6, sz * (s + 1.2) + 0.6, "#2A2A30"); g.box(-s + 0.8, y + 3, -s + 0.8, -s + 1.6, y + 4, -s + 1.6, "#FF6A3A"); g.box(s - 1.6, y + 3, s - 1.6, s - 0.8, y + 4, s - 0.8, "#FF6A3A"); }
      v.box(-0.3, 42, -0.3, 0.3, 50, 0.3, "#D8A83A");
      for (let i = 0; i < 5; i++) { const lt = new Vox(); lt.box(-0.6, 0, -0.6, 0.6, 1.2, 0.6, "#FF6A3A"); const m = add(meshOf(lt, mats.glow)); m.position.set(-18 + i * 9, 6 + (i % 2) * 2, 18); anims.push({ obj: m, kind: "float", speed: 1, amp: 0.3, phase: i }); }
      break;
    }
    case "geode": {
      const R = 22;
      for (let i = -R; i <= R; i += 3) for (let j = 0; j <= R; j += 3) for (let k = -R; k <= R; k += 3) { const d = Math.hypot(i, j, k); if (d > R || d < R - 4 || (k > 4 && j > 6)) continue; v.box(i - 1.5, j - 1.5, k - 1.5, i + 1.5, j + 1.5, k + 1.5, d > R - 1.6 ? "#5A5A64" : "#8A6AC8"); }
      for (let i = 0; i < 26; i++) { const a = r() * TAU, e = r() * 1.2, rr = R - 5; const x = Math.cos(a) * Math.cos(e) * rr, y = Math.sin(e) * rr + 2, z = Math.sin(a) * Math.cos(e) * rr; g.box(x - 0.8, y - 2, z - 0.8, x + 0.8, y + 2.4, z + 0.8, i % 3 ? "#3AF0FF" : "#D89AFF"); }
      const core = new Vox(); core.box(-3, 0, -3, 3, 6, 3, "#E8FCFF"); const cm = add(meshOf(core, mats.glow)); cm.position.set(0, 4, 0); anims.push({ obj: cm, kind: "pulse", speed: 1.4, amp: 0.1 });
      break;
    }
    case "witchtower": {
      for (let s = 0; s < 12; s++) { const off = Math.sin(s * 0.5) * 2; v.box(-5 + off, s * 4, -5, 5 + off, s * 4 + 4, 5, s % 2 ? "#4A4A42" : "#56564C", { ao: 0.08 }); }
      for (let s = 0; s < 6; s++) { const off = Math.sin(12 * 0.5) * 2; v.box(-7 + s * 1.2 + off, 48 + s * 3, -7 + s * 1.2, 7 - s * 1.2 + off, 51 + s * 3, 7 - s * 1.2, "#3A2A4A"); }
      const win = new Vox(); for (let s = 1; s < 11; s += 2) win.box(-1 + Math.sin(s * 0.5) * 2, s * 4 + 1, 5, 1 + Math.sin(s * 0.5) * 2, s * 4 + 3, 5.2, s % 4 === 1 ? "#C8FF6A" : "#B08AFF"); const wm = add(meshOf(win, mats.glow)); anims.push({ obj: wm, kind: "flicker", speed: 3 });
      v.box(8, 0, 2, 12, 3, 6, "#2A2A30"); g.box(8.5, 3, 2.5, 11.5, 3.4, 5.5, "#7CFF4F");
      break;
    }
    case "lighthouse": {
      v.box(-16, 0, -12, 16, 4, 12, "#7A7A80", { ao: 0.2 });
      for (let i = 0; i < 10; i++) { const s = 4.8 - i * 0.25; v.box(-s, 4 + i * 4, -s, s, 8 + i * 4, s, i % 2 ? "#E8343A" : "#F4F4F4", { ao: 0.05 }); }
      v.box(-3.4, 44, -3.4, 3.4, 45, 3.4, "#2A2A30"); g.box(-2.4, 45, -2.4, 2.4, 48, 2.4, "#FFF4C0"); v.box(-3, 48, -3, 3, 50, 3, "#E8343A");
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 10, 100, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#FFF4C0", transparent: true, opacity: night ? 0.16 : 0.06, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      beam.geometry.translate(0, 50, 0); beam.geometry.rotateZ(Math.PI / 2);
      const pivot = new THREE.Group(); pivot.position.y = 46.5; pivot.add(beam); add(pivot); anims.push({ obj: pivot, kind: "spinY", speed: 0.6 });
      break;
    }
    case "fortress": {
      v.box(-34, 0, -16, 34, 22, 16, "#2A1A1A", { ao: 0.12 }); for (let i = 0; i < 17; i++) v.box(-34 + i * 4, 22, 14, -32 + i * 4, 25, 16, "#2A1A1A");
      for (const x of [-36, -12, 12, 36]) { const H = 40 + (Math.abs(x) < 20 ? 14 : 0); v.box(x - 5, 0, -5, x + 5, H, 5, "#341E1C", { ao: 0.1 }); for (let s = 0; s < 4; s++) v.box(x - 5.4 + s, H + s * 3, -5.4 + s, x + 5.4 - s, H + 3 + s * 3, 5.4 - s, "#1E1212"); for (let k = 0; k < 4; k++) g.box(x - 1, 8 + k * 9, 5, x + 1, 12 + k * 9, 5.2, "#FF8A2A"); }
      const lava = new Vox(); for (const x of [-24, 0, 24]) for (let y = 0; y < 22; y += 2) lava.box(x - 2 + ((y / 2) % 2) * 0.3, y, 16, x + 2 - ((y / 2) % 2) * 0.3, y + 2, 17.5, y % 4 ? "#FF6A1E" : "#FFB03A"); const lm = add(meshOf(lava, mats.glow)); anims.push({ obj: lm, kind: "flicker", speed: 6 });
      break;
    }
    case "spire": {
      for (let s = 0; s < 22; s++) { const f = 9 - s * 0.38, tw = Math.sin(s * 0.4) * 1.2; g.box(-f + tw, s * 4, -f, f + tw, s * 4 + 4.2, f, s % 2 ? "#B08AE8" : "#C8A0FF"); }
      g.box(-1, 88, -1, 1, 96, 1, "#FFFFFF");
      for (let i = 0; i < 8; i++) { const sv = new Vox(); sv.box(-1, 0, -1, 1, 4, 1, i % 2 ? "#D89AFF" : "#3AF0FF"); const m = add(meshOf(sv, mats.glow)); const a = i * 0.785; m.position.set(Math.cos(a) * 18, 30 + i * 6, Math.sin(a) * 18); m.rotation.set(0.4, a, 0.3); anims.push({ obj: m, kind: "float", speed: 0.7, amp: 2.5, phase: i }); }
      v.box(-14, 0, -14, 14, 4, 14, "#3A2E54");
      break;
    }
    case "skytemple": {
      const isl = new Vox(), ig = new Vox();
      for (let s = 0; s < 7; s++) { const f = 22 - s * 3; isl.box(-f, -s * 3 - 3, -f * 0.9, f, -s * 3, f * 0.9, s === 0 ? "#6ACB48" : shade("#8A6A48", -s * 0.03), { ao: 0.06 }); }
      isl.box(-14, 0, -10, 14, 2, 10, "#E8E4DA"); for (const x of [-12, -6, 0, 6, 12]) isl.box(x - 1, 2, 8, x + 1, 14, 10, "#F4F0E6"); isl.box(-15, 14, -11, 15, 16, 11, "#E8E4DA"); for (let s = 0; s < 4; s++) isl.box(-13 + s * 3, 16 + s * 2, -9 + s * 2, 13 - s * 3, 18 + s * 2, 9 - s * 2, "#D8C890");
      ig.box(-2, 4, 9, 2, 10, 10.2, "#FFD23F");
      for (let y = -24; y < 0; y += 2) ig.box(16 + ((y / 2) % 2) * 0.3, y, -2, 19, y + 2, 2, y % 4 ? "#8AD8FF" : "#C8F0FF");
      const grp = new THREE.Group(); grp.add(meshOf(isl, mats.lit)); grp.add(meshOf(ig, mats.glow)); grp.position.y = 58; add(grp); anims.push({ obj: grp, kind: "float", speed: 0.4, amp: 2.4 });
      break;
    }
    case "manor": {
      v.box(-18, 0, -10, 18, 16, 10, "#4A4256", { ao: 0.1 }); v.box(-8, 16, -8, 8, 24, 8, "#4A4256");
      for (let s = 0; s < 5; s++) v.box(-19 + s * 1.4, 16 + s * 1.6, -11, 19 - s * 1.4, 17.6 + s * 1.6, 11, "#2A2432");
      for (const x of [-20, 20]) { v.box(x - 4, 0, -4, x + 4, 30, 4, "#3E3848"); for (let s = 0; s < 4; s++) v.box(x - 4.4 + s, 30 + s * 2.4, -4.4 + s, x + 4.4 - s, 32.4 + s * 2.4, 4.4 - s, "#2A2432"); }
      const win = new Vox(); for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) win.box(-15 + i * 5, 3 + j * 6, 10, -13 + i * 5, 6.5 + j * 6, 10.2, "#FFB04A");
      const wm = add(meshOf(win, mats.glow)); anims.push({ obj: wm, kind: "flicker", speed: 2.5 });
      for (let i = 0; i < 4; i++) { const bat = new Vox(); bat.box(-1.2, 0, -0.2, 1.2, 0.3, 0.2, "#16161E"); bat.box(-0.3, -0.2, -0.3, 0.3, 0.3, 0.3, "#16161E"); const m = add(meshOf(bat, mats.lit)); const piv = new THREE.Group(); piv.position.set(0, 34 + i * 3, 0); m.position.set(14 + i * 3, 0, 0); piv.add(m); add(piv); anims.push({ obj: piv, kind: "spinY", speed: 0.5 + i * 0.12, phase: i }); }
      break;
    }
    case "ship": {
      const hull = new Vox(), sg = new Vox();
      for (let s = 0; s < 5; s++) hull.box(-7 + s * 0.8, s * 2, -26 + s * 1.5, 7 - s * 0.8, s * 2 + 2, 24 - s * 1.2, s % 2 ? "#6A4426" : "#5A3A22", { ao: 0.12 });
      hull.box(-7, 10, -26, 7, 11, 24, "#8A5A32"); hull.box(-7, 11, -26, 7, 16, -18, "#6A4426"); hull.box(-7, 11, 18, 7, 14, 24, "#6A4426");
      for (let i = 0; i < 6; i++) sg.box(-7.1, 6, -18 + i * 6, -6.9, 7.6, -16.6 + i * 6, "#FFD88A");
      for (const z of [-12, 4]) { hull.box(-0.6, 11, z - 0.6, 0.6, 46, z + 0.6, "#4A3020"); for (const [y, wdt] of [[20, 11], [32, 9]] as [number, number][]) hull.box(-wdt, y, z - 0.4, wdt, y + 10, z + 0.4, "#F4ECD8", { ao: 0.04 }); }
      const flag = new Vox(); flag.box(0, 0, -0.1, 6, 4, 0.1, "#16161E"); flag.box(2, 1.2, -0.12, 4, 2.8, 0.12, "#F4F4F4");
      const grp = new THREE.Group(); grp.add(meshOf(hull, mats.lit)); grp.add(meshOf(sg, mats.glow)); const fm = meshOf(flag, mats.lit); fm.position.set(0, 46, -12); grp.add(fm); grp.position.y = -3; grp.rotation.y = 0.5; add(grp); anims.push({ obj: grp, kind: "float", speed: 0.6, amp: 0.6 }); anims.push({ obj: fm, kind: "bob", speed: 2.2, amp: 0.3 });
      break;
    }
    case "colossus": {
      const c = "#8A8A7E";
      v.box(-12, 0, -8, 12, 30, 8, c, { ao: 0.08 }); v.box(-10, 30, -9, 10, 52, 9, shade(c, 0.05)); v.box(-12, 52, -10, 12, 58, 10, shade(c, -0.05));
      for (const sx of [-1, 1]) { v.box(sx * 12, 14, -6, sx * 22, 30, 6, c); v.rotated(sx * 22, 22, 0, 0, -0.6, 0, () => v.box(sx * 18, 22, -5, sx * 26, 30, 18, c)); }
      g.box(-6, 40, 9, -2, 43, 9.4, "#3AF0FF"); g.box(2, 40, 9, 6, 43, 9.4, "#3AF0FF");
      for (let i = 0; i < 18; i++) v.box(-12 + r() * 22, r() * 50, 8 - r(), -10 + r() * 22, r() * 50 + 4, 8.4, "#4E8A3A");
      break;
    }
    case "clocktower": {
      v.box(-8, 0, -8, 8, 60, 8, "#8A6A48", { ao: 0.08 }); for (let y = 10; y < 60; y += 12) v.box(-8.3, y, -8.3, 8.3, y + 1.4, 8.3, "#B8843A");
      for (let s = 0; s < 6; s++) v.box(-9 + s * 1.4, 60 + s * 3, -9 + s * 1.4, 9 - s * 1.4, 63 + s * 3, 9 - s * 1.4, "#3A6A6A");
      g.box(-6, 40, 8, 6, 52, 8.3, night ? "#FFE8B0" : "#F4ECD8");
      const hands = new Vox(); hands.box(-0.4, 0, 0, 0.4, 5, 0.3, "#2A2A30"); const hm = add(meshOf(hands, mats.lit)); hm.position.set(0, 46, 8.4); anims.push({ obj: hm, kind: "spinZ", speed: -0.3 });
      const hand2 = new Vox(); hand2.box(-0.5, 0, 0, 0.5, 3.4, 0.3, "#2A2A30"); const h2 = add(meshOf(hand2, mats.lit)); h2.position.set(0, 46, 8.5); anims.push({ obj: h2, kind: "spinZ", speed: -0.03 });
      for (const [x, y, R, sp] of [[-14, 20, 6, 0.4], [14, 30, 5, -0.5], [-12, 44, 4, 0.7]] as [number, number, number, number][]) { const gv = new Vox(); for (let t = 0; t < 10; t++) { const a = (t / 10) * TAU; gv.box(Math.cos(a) * R - 0.8, Math.sin(a) * R - 0.8, -0.5, Math.cos(a) * R + 0.8, Math.sin(a) * R + 0.8, 0.5, "#B8843A"); } gv.box(-R * 0.7, -R * 0.7, -0.4, R * 0.7, R * 0.7, 0.4, "#8A6A3A"); const gm = add(meshOf(gv, mats.lit)); gm.position.set(x, y, 9); anims.push({ obj: gm, kind: "spinZ", speed: sp }); }
      break;
    }
    case "icetree": {
      for (let i = 0; i < 4; i++) g.box(-2.5 + (i % 2) * 2.5, 0, -2.5 + Math.floor(i / 2) * 2.5, (i % 2) * 2.5, 30, Math.floor(i / 2) * 2.5, i % 2 ? "#9AD8F0" : "#B8E8FA");
      for (let k = 0; k < 6; k++) { const a = k * 1.05; g.rotated(0, 18, 0, a, 0, 0.8, () => g.box(-0.8, 16, -0.8, 0.8, 34, 0.8, "#C8F0FF")); }
      for (let i = 0; i < 60; i++) { const a = r() * TAU, rr = r() * 16, y = 28 + r() * 14 - rr * 0.3, s = 2 + r() * 2; v.box(Math.cos(a) * rr - s, y, Math.sin(a) * rr - s, Math.cos(a) * rr + s, y + s, Math.sin(a) * rr + s, i % 3 ? "#E4F4FC" : "#B8E0F4", { ao: 0.04 }); }
      for (let i = 0; i < 12; i++) { const lt = new Vox(); lt.box(-0.4, 0, -0.4, 0.4, 0.8, 0.4, i % 2 ? "#7CFF4F" : "#B08AFF"); const m = add(meshOf(lt, mats.glow)); const a = i * 0.52; m.position.set(Math.cos(a) * 13, 30 + (i % 4) * 3, Math.sin(a) * 13); anims.push({ obj: m, kind: "float", speed: 1, amp: 0.6, phase: i }); }
      break;
    }
    case "riftgate": {
      for (let s = 0; s < 6; s++) v.box(-16 + s * 2, s * 2, -6 + s, 16 - s * 2, s * 2 + 2, 6 - s, "#241C34");
      const ring = new Vox(); const R = 22; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; ring.box(Math.cos(a) * R - 1.6, Math.sin(a) * R - 1.6, -1.2, Math.cos(a) * R + 1.6, Math.sin(a) * R + 1.6, 1.2, i % 2 ? "#2E2440" : "#3A2E4E"); }
      const rgm = add(meshOf(ring, mats.lit)); rgm.position.set(0, 34, 0); anims.push({ obj: rgm, kind: "spinZ", speed: 0.1 });
      const inner = new Vox(); for (let k = 0; k < 4; k++) { const rr = 19 - k * 4.4; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + k * 0.3; inner.box(Math.cos(a) * rr - 1.2, Math.sin(a) * rr - 1.2, -0.3 - k * 0.2, Math.cos(a) * rr + 1.2, Math.sin(a) * rr + 1.2, 0.3 - k * 0.2, k % 2 ? w.rift : "#C84AFF"); } }
      const im = add(meshOf(inner, mats.glow)); im.position.set(0, 34, 0); anims.push({ obj: im, kind: "spinZ", speed: -0.6 });
      break;
    }
  }
  if (!v.empty) add(meshOf(v, mats.lit));
  if (!g.empty) add(meshOf(g, mats.glow));
  void G0;
}

// ------------------------------------------------------------------ floating islands with waterfalls
function islands(w: World, r: Rng, mats: Mats, root: THREE.Group, anims: Anim[], n: number) {
  for (let i = 0; i < n; i++) {
    const v = new Vox(), g = new Vox();
    const R = 7 + r() * 12, top = w.land.top[0], side = w.land.side[0];
    for (let s = 0; s < 6; s++) { const f = R * (1 - s / 6.5); v.box(-f, -s * 2.4 - 2, -f * 0.85, f, -s * 2.4, f * 0.85, s === 0 ? top : shade(side, -s * 0.04), { ao: 0.06 }); }
    for (let t = 0; t < 2 + Math.floor(r() * 3); t++) { at(v, (r() - 0.5) * R, 0, (r() - 0.5) * R * 0.8, r() * 6, () => buildProp(w.trees[Math.floor(r() * w.trees.length)], v, g, r, w, 1.2)); }
    if (r() < 0.6) for (let y = -30; y < -2; y += 2) g.box(R * 0.6 + ((y / 2) % 2) * 0.2, y, -1.2, R * 0.6 + 2.2, y + 2, 1.2, y % 4 ? "#8AD8FF" : "#C8F0FF");
    const grp = new THREE.Group(); grp.add(meshOf(v, mats.lit)); if (!g.empty) grp.add(meshOf(g, mats.glow));
    const a = r() * TAU, D = 130 + r() * 150;
    grp.position.set(Math.sin(a) * D, 34 + r() * 46, -Math.cos(a) * D); grp.rotation.y = r() * TAU;
    root.add(grp); anims.push({ obj: grp, kind: "float", speed: 0.25 + r() * 0.2, amp: 1.5 + r() * 2, phase: i });
  }
}

/** the whole landscape for a region */
export function buildBackdrop(w: World, night: boolean, mats: Mats, seed: number, q: Quality): Backdrop {
  const r = makeRng(seed);
  const group = new THREE.Group(), anims: Anim[] = [];
  const hf = landFn(w, seed % 9973);
  const L = w.land;
  const water = L.water ? { y: -0.6, color: L.water, lava: false } : L.lava ? { y: -0.7, color: "#FF5A1E", lava: true } : null;
  const colorAt = (topC: string, y: number, top: boolean, hm: number, jit: number) => {
    if (top) { if (L.snow && hm > L.height * 1.1) return L.snow; return shade(topC, jit); }
    if (y >= hm - 4) return shade(L.side[0], jit * 0.6);
    return shade(y % 8 < 4 ? L.side[1] : L.deep, jit * 0.5);
  };
  // the near ring: 2 m blocks out to 130 m; the far ring: 6 m blocks out to 420 m
  const rings: { cell: number; half: number; inner: number }[] = q === "low" ? [{ cell: 3, half: 132, inner: 0 }, { cell: 9, half: 414, inner: 126 }] : [{ cell: 2, half: 130, inner: 0 }, { cell: 6, half: 420, inner: 124 }];
  for (const ring of rings) {
    const N = Math.round((ring.half * 2) / ring.cell), c = ring.cell;
    const H = (i: number, j: number) => {
      const x = (i + 0.5) * c - ring.half, z = (j + 0.5) * c - ring.half;
      if (Math.max(Math.abs(x), Math.abs(z)) < ring.inner) return 0;
      return hf(x, z) / c;
    };
    const geo = columns(N, N, c, H, (i, j, y, top) => {
      const x = (i + 0.5) * c - ring.half, z = (j + 0.5) * c - ring.half, hm = hf(x, z), jit = (((i * 73856093) ^ (j * 19349663)) % 100) / 100 * 0.14 - 0.07;
      return colorAt(L.top[(i + j) % 2], y * c, top, hm, jit);
    }, 1);
    const m = new THREE.Mesh(geo, mats.lit); m.frustumCulled = false; m.receiveShadow = false;
    group.add(m);
  }
  // the cave's stone ceiling with stalactites and glowing crystals
  if (L.shape === "cave") {
    const v = new Vox(), g = new Vox();
    v.box(-420, 52, -420, 420, 60, 420, L.deep);
    for (let i = 0; i < 160; i++) { const x = (r() - 0.5) * 300, z = (r() - 0.5) * 300; if (Math.max(Math.abs(x), Math.abs(z)) < 20) continue; const len = 4 + r() * 18, s = 1 + r() * 2.5; v.box(x - s, 52 - len, z - s, x + s, 52, z + s, shade(L.side[0], (r() - 0.5) * 0.2)); if (r() < 0.3) g.box(x - s * 0.5, 52 - len - 1.5, z - s * 0.5, x + s * 0.5, 52 - len, z + s * 0.5, w.glow[i % w.glow.length]); }
    for (let i = 0; i < 6; i++) { const a = r() * TAU, D = 60 + r() * 80; g.box(Math.sin(a) * D - 0.6, 0, -Math.cos(a) * D - 0.6, Math.sin(a) * D + 0.6, 52, -Math.cos(a) * D + 0.6, "#8AD8FF"); }
    group.add(meshOf(v, mats.lit)); group.add(meshOf(g, mats.glow));
  }
  // decorations on the slopes: the region's trees and rocks, a few houses in the green valleys
  {
    const v = new Vox(), g = new Vox();
    const nTrees = q === "low" ? 50 : q === "medium" ? 80 : 120;
    for (let i = 0; i < nTrees; i++) {
      const a = r() * TAU, D = 52 + r() * 70, x = Math.sin(a) * D, z = -Math.cos(a) * D;
      const y = hf(x, z); if (water && y < 0.5) continue;
      const cell = 2, yb = Math.ceil(y / cell) * cell;
      const prevV = v.m, prevG = g.m; m4.makeRotationY(r() * TAU); m4.setPosition(x, yb, z); v.m = m4.clone(); g.m = v.m;
      const kind = r() < 0.15 ? "rock" : w.trees[Math.floor(r() * w.trees.length)];
      buildProp(kind, v, g, r, w, 1.4 + r() * 0.8);
      v.m = prevV; g.m = prevG;
    }
    if (w.id === "meadow" || w.id === "birch" || w.id === "blossom" || w.id === "pumpkin" || w.id === "jungle") {
      for (let i = 0; i < 7; i++) {
        const a = r() * TAU, D = 58 + r() * 40, x = Math.sin(a) * D, z = -Math.cos(a) * D, y = Math.ceil(hf(x, z) / 2) * 2;
        m4.makeRotationY(-a + Math.PI); m4.setPosition(x, y, z); v.m = m4.clone(); g.m = v.m;
        const c = ["#E8D8B0", "#C8A070", "#F0E8D8"][i % 3], roof = ["#B84A2E", "#6A4A3A", "#3A5A8A"][i % 3];
        v.box(-3, 0, -3, 3, 4, 3, c, { ao: 0.15 }); for (let s = 0; s < 4; s++) v.box(-3.4 + s * 0.8, 4 + s * 0.9, -3.4, 3.4 - s * 0.8, 4.9 + s * 0.9, 3.4, roof);
        g.box(-0.8, 1.2, 3, 0.8, 2.6, 3.06, night ? "#FFD88A" : "#9AD0F0"); v.box(1.6, 4, -1, 2.4, 7.4, -0.2, "#7A7A80");
        if (i % 3 === 0) { v.box(4, 0, -1, 5, 9, 0, "#C8C0B0"); const sail = new Vox(); for (let b = 0; b < 4; b++) sail.rotated(0, 0, 0, 0, 0, b * Math.PI / 2, () => sail.box(-0.4, 0, -0.1, 0.4, 5, 0.1, "#F4ECD8")); const sm = meshOf(sail, mats.lit); sm.position.set(x, y + 9, z); sm.rotation.y = -a; group.add(sm); anims.push({ obj: sm, kind: "spinZ", speed: 0.8 }); }
        v.m = null; g.m = null;
      }
    }
    if (L.shape === "spikes") for (let i = 0; i < 40; i++) {
      const a = r() * TAU, D = 56 + r() * 120, x = Math.sin(a) * D, z = -Math.cos(a) * D, y = hf(x, z), Hs = 12 + r() * 30, c = w.id === "crystal" ? "#B08AE8" : "#B8E4F8";
      for (let s = 0; s < 6; s++) { const f = (3 + r()) * (1 - s / 6.5); (w.id === "crystal" ? g : v).box(x - f, y + (s * Hs) / 6, z - f, x + f, y + ((s + 1) * Hs) / 6, z + f, s % 2 ? c : shade(c, 0.15), { ao: 0.04 }); }
    }
    v.m = null; g.m = null;
    if (!v.empty) group.add(meshOf(v, mats.lit));
    if (!g.empty) group.add(meshOf(g, mats.glow));
  }
  // floating islands
  const nIsl = w.id === "skyisles" ? 9 : w.id === "rift" ? 8 : w.id === "mushroom" || w.id === "crystal" ? 4 : w.id === "meadow" || w.id === "blossom" || w.id === "birch" ? 2 : 0;
  if (nIsl && q !== "low") islands(w, r, mats, group, anims, nIsl);
  else if (nIsl) islands(w, r, mats, group, anims, Math.ceil(nIsl / 2));
  // the landmark sits out to the north-east, on the land
  const lg = new THREE.Group();
  landmark(w, r, mats, night, lg, anims);
  const la = 0.85, LR = w.landmark === "skytemple" ? 150 : w.landmark === "spire" || w.landmark === "riftgate" ? 170 : w.landmark === "geode" ? 120 : 140;
  const lx = Math.sin(la) * LR, lz = -Math.cos(la) * LR;
  lg.position.set(lx, w.landmark === "ship" ? 0 : Math.max(0, hf(lx, lz) - 4), lz); lg.rotation.y = -la;
  lg.scale.setScalar(w.landmark === "geode" ? 1.4 : 1.25);
  group.add(lg);
  return { group, anims, water, heightAt: hf };
}

export function animate(anims: Anim[], t: number) {
  for (const a of anims) {
    const ph = a.phase ?? 0;
    switch (a.kind) {
      case "spinY": a.obj.rotation.y = t * a.speed + ph; break;
      case "spinZ": a.obj.rotation.z = t * a.speed + ph; break;
      case "spinX": a.obj.rotation.x = t * a.speed + ph; break;
      case "blink": a.obj.visible = Math.sin(t * a.speed * TAU + ph * TAU) > 0; break;
      case "flicker": a.obj.scale.y = 0.94 + Math.sin(t * a.speed + ph) * 0.04 + Math.sin(t * a.speed * 2.3 + ph) * 0.03; break;
      case "pulse": { const s = 1 + Math.sin(t * a.speed + ph) * (a.amp ?? 0.05); a.obj.scale.set(s, 1, s); break; }
      case "bob": a.obj.rotation.y = Math.sin(t * a.speed + ph) * (a.amp ?? 0.2); break;
      case "slide": { const span = a.amp ?? 200; a.obj.position.x = (a.base ?? 0) + ((t * a.speed) % (span + 120)) - 60; break; }
      case "float": { if (a.base === undefined) a.base = a.obj.position.y; a.obj.position.y = a.base + Math.sin(t * a.speed + ph) * (a.amp ?? 1); break; }
      case "fall": break;
    }
  }
}
