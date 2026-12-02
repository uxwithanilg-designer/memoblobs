// Blockshot Rivals — everything beyond the stands. Each arena sits in a real voxel landscape built block by block from a
// height map in its own shape (rolling hills, snowy mountains, dunes, terraced canyons, sea cliffs, a cave under a stone
// ceiling, crystal spikes, islands in the sea) — or, for the city arenas, a skyline of block towers with lit floors,
// rooftop water tanks, billboards and neon. Trees and rocks dot the slopes, water or lava fills the low ground, islands
// float in the sky, and every arena has one landmark set piece, big and alive: a clock tower, a Ferris wheel, a radio
// mast, a pyramid, an ice castle, a lighthouse, a ziggurat, a pagoda, a lava fortress, a neon tower, a pirate galleon,
// a sky temple, a haunted manor, a giant geode, a gearworks, a rocket on its pad, a castle keep, a stone arch, a crystal
// tree and the Rift Gate. Near land uses 2 m blocks, far land 6 m blocks; static parts are merged into a few meshes.
import * as THREE from "three";
import { Vox, columns } from "./vox";
import { buildProp } from "./props";
import { fbm, makeRng, noise2, shade, type Rng } from "./util";
import type { Arena as World } from "./arenas";
import type { Quality } from "@/lib/perf";

export interface Anim { obj: THREE.Object3D; kind: "spinY" | "spinZ" | "spinX" | "blink" | "pulse" | "bob" | "slide" | "flicker" | "float" | "fall"; speed: number; amp?: number; base?: number; phase?: number }
export interface Backdrop { group: THREE.Group; anims: Anim[]; water: { y: number; color: string; lava: boolean } | null; heightAt: (x: number, z: number) => number }
interface Mats { lit: THREE.Material; glow: THREE.Material }

const TAU = Math.PI * 2;
export const FIELD = 42;       // the arena's half size
const VALLEY = 70;             // where the land starts to rise (outside the stands)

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
      case "city": return 0;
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
    case "ferris": {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) v.rotated(sx * 7, 0, sz * 3.5, 0, 0, sx * 0.2, () => v.box(sx * 7 - 0.9, 0, sz * 3.5 - 0.9, sx * 7 + 0.9, 36, sz * 3.5 + 0.9, "#F4F4F8", { ao: 0.06 }));
      v.box(-1.6, 33, -5, 1.6, 37, 5, "#C8CCD4"); v.box(-14, 0, -6, 14, 2, 6, "#E8E0D0");
      const wheel = new Vox(), wl = new Vox(), R = 27;
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; wheel.box(Math.cos(a) * R - 1, Math.sin(a) * R - 1, -0.7, Math.cos(a) * R + 1, Math.sin(a) * R + 1, 0.7, i % 2 ? A : "#F4F4F8"); if (i % 2 === 0) wl.box(Math.cos(a) * (R + 1.2) - 0.45, Math.sin(a) * (R + 1.2) - 0.45, -0.8, Math.cos(a) * (R + 1.2) + 0.45, Math.sin(a) * (R + 1.2) + 0.45, 0.8, i % 4 ? "#FFD27A" : G0); }
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; wheel.rotated(0, 0, 0, 0, 0, a, () => wheel.box(-0.35, 0, -0.35, 0.35, R, 0.35, "#E8E8F0")); const cx = Math.cos(a) * R, cy = Math.sin(a) * R; wheel.box(cx - 1.7, cy - 3.4, -1.5, cx + 1.7, cy - 0.8, 1.5, ["#FF6A5A", "#3AB8D8", "#FFD23F", "#8AF0D0"][k % 4]); wl.box(cx - 1.2, cy - 2.6, 1.5, cx + 1.2, cy - 1.5, 1.6, "#FFF0B0"); }
      wl.box(-2.2, -2.2, -1, 2.2, 2.2, 1, G0);
      const wm = new THREE.Group(); wm.add(meshOf(wheel, mats.lit), meshOf(wl, mats.glow)); wm.position.set(0, 36, 0); add(wm); anims.push({ obj: wm, kind: "spinZ", speed: 0.07 });
      break;
    }
    case "antenna": {
      const c = w.build.trim;
      for (let y = 0; y < 84; y += 4) { const f = 7 * (1 - y / 100); for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.box(sx * f - 0.45, y, sz * f - 0.45, sx * f + 0.45, y + 4, sz * f + 0.45, c, { ao: 0 }); if (y % 8 === 0) { v.box(-f, y, -f - 0.2, f, y + 0.45, -f + 0.2, c, { ao: 0 }); v.box(-f, y, f - 0.2, f, y + 0.45, f + 0.2, c, { ao: 0 }); v.box(-f - 0.2, y, -f, -f + 0.2, y + 0.45, f, c, { ao: 0 }); v.box(f - 0.2, y, -f, f + 0.2, y + 0.45, f, c, { ao: 0 }); } }
      v.box(-0.5, 84, -0.5, 0.5, 102, 0.5, c); for (const [y, R] of [[46, 7], [66, 5]] as [number, number][]) { v.box(-R, y, 2.6, R, y + R * 0.9, 3.4, "#E8F4FF"); v.box(-0.6, y + R * 0.4, 3.4, 0.6, y + R * 0.5, 6, c); }
      for (const y of [30, 60, 84, 102]) { const lt = new Vox(); lt.box(-0.9, -0.9, -0.9, 0.9, 0.9, 0.9, "#FF3A3A"); const m = add(meshOf(lt, mats.glow)); m.position.set(0, y, 0); anims.push({ obj: m, kind: "blink", speed: 0.8, phase: y * 0.01 }); }
      break;
    }
    case "neontower": {
      v.box(-12, 0, -12, 12, 120, 12, w.build.wall2, { ao: 0.05 }); v.box(-9, 120, -9, 9, 132, 9, w.build.wall); v.box(-1, 132, -1, 1, 160, 1, "#C8CCD8");
      for (let y = 6; y < 120; y += 6) for (const f of [-12.05, 12.05]) { g.box(-10, y, f - 0.05, 10, y + 2.4, f + 0.05, (y / 6) % 3 ? w.build.glass : w.build.neon[0]); g.box(f - 0.05, y, -10, f + 0.05, y + 2.4, 10, (y / 6) % 4 ? w.build.glass : w.build.neon[1] ?? w.build.neon[0]); }
      const sign = new Vox(); for (let i = 0; i < 4; i++) sign.rotated(0, 0, 0, (i * Math.PI) / 2, 0, 0, () => sign.box(-9, 0, 13.4, 9, 6, 14, w.build.neon[i % w.build.neon.length]));
      const sm = add(meshOf(sign, mats.glow)); sm.position.set(0, 100, 0); anims.push({ obj: sm, kind: "spinY", speed: 0.25 });
      const tip = new Vox(); tip.box(-1.4, -1.4, -1.4, 1.4, 1.4, 1.4, "#FF3A3A"); const tm = add(meshOf(tip, mats.glow)); tm.position.set(0, 161, 0); anims.push({ obj: tm, kind: "blink", speed: 0.7 });
      break;
    }
    case "gearworks": {
      for (const [x, h] of [[-20, 70], [-8, 86], [6, 64]] as [number, number][]) { v.box(x - 4, 0, -4, x + 4, h, 4, "#6A5A52", { ao: 0.05 }); for (let y = 8; y < h; y += 10) v.box(x - 4.3, y, -4.3, x + 4.3, y + 1.2, 4.3, "#4A3E38"); v.box(x - 4.6, h, -4.6, x + 4.6, h + 2, 4.6, "#3A302C"); }
      v.box(-30, 0, -10, 18, 26, 10, "#7A6A5A", { ao: 0.08 }); for (let i = 0; i < 6; i++) g.box(-28 + i * 7.6, 12, 10, -24 + i * 7.6, 18, 10.2, night ? "#FFD88A" : "#F4E0B0");
      for (const [x, y, R, sp] of [[-22, 34, 9, 0.3], [-4, 44, 7, -0.45], [12, 30, 8, 0.38], [24, 48, 5, -0.7]] as [number, number, number, number][]) { const gv = new Vox(); for (let t = 0; t < 12; t++) { const a = (t / 12) * TAU; gv.box(Math.cos(a) * R - 1.1, Math.sin(a) * R - 1.1, -0.8, Math.cos(a) * R + 1.1, Math.sin(a) * R + 1.1, 0.8, t % 2 ? "#B8843A" : "#9A6A2E"); gv.rotated(0, 0, 0, 0, 0, a, () => gv.box(-0.5, 0, -0.5, 0.5, R, 0.5, "#8A5A2A")); } gv.box(-1.6, -1.6, -1, 1.6, 1.6, 1, "#5A3A1E"); const gm = add(meshOf(gv, mats.lit)); gm.position.set(x, y, 12); anims.push({ obj: gm, kind: "spinZ", speed: sp }); }
      break;
    }
    case "rocket": {
      for (let y = 0; y < 70; y += 5) { for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) v.box(-14 + sx * 3 - 0.4, y, sz * 3 - 0.4, -14 + sx * 3 + 0.4, y + 5, sz * 3 + 0.4, "#C83A2A", { ao: 0 }); v.box(-17, y, -3.2, -11, y + 0.5, 3.2, "#C83A2A", { ao: 0 }); }
      v.box(-11, 52, -0.8, -4, 53.4, 0.8, "#C83A2A"); v.box(-18, 0, -18, 18, 3, 18, "#8A8A92");
      for (let y = 3; y < 64; y += 2) { const f = y > 54 ? 4.2 * (1 - (y - 54) / 12) : 4.2; v.box(-f, y, -f, f, y + 2, f, y % 14 < 2 ? "#FF8A2A" : "#F4F4F8", { ao: 0.02 }); }
      for (let k = 0; k < 4; k++) v.rotated(0, 0, 0, (k * Math.PI) / 2, 0, 0, () => v.box(-0.4, 3, 4, 0.4, 14, 8, "#3A3A44"));
      v.box(-1.6, 30, 4.2, 1.6, 34, 4.4, "#3A8AE8"); g.box(-1, 31, 4.4, 1, 33, 4.5, "#9ADCFF");
      const flame = new Vox(); flame.box(-3, -6, -3, 3, 0, 3, "#FFB03A"); flame.box(-1.8, -10, -1.8, 1.8, -6, 1.8, "#FF6A1E"); const fm = add(meshOf(flame, mats.glow)); fm.position.set(0, 3, 0); anims.push({ obj: fm, kind: "flicker", speed: 22 });
      break;
    }
    case "keep": {
      v.box(-14, 0, -14, 14, 46, 14, w.build.wall, { ao: 0.08 }); for (let i = -14; i < 14; i += 4) for (const f of [-14, 13]) { v.box(i, 46, f, i + 2, 49, f + 1, w.build.wall); v.box(f, 46, i, f + 1, 49, i + 2, w.build.wall); }
      for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14]] as [number, number][]) { v.box(x - 5, 0, z - 5, x + 5, 58, z + 5, w.build.wall2, { ao: 0.06 }); for (let s = 0; s < 5; s++) v.box(x - 5.5 + s * 1.1, 58 + s * 2.4, z - 5.5 + s * 1.1, x + 5.5 - s * 1.1, 60.4 + s * 2.4, z + 5.5 - s * 1.1, w.build.roof); v.box(x - 0.2, 70, z - 0.2, x + 0.2, 78, z + 0.2, "#5A4A3A"); const fl = new Vox(); fl.box(0, 0, -0.1, 5, 3, 0.1, w.build.trim); const flm = add(meshOf(fl, mats.lit)); flm.position.set(x, 75, z); anims.push({ obj: flm, kind: "bob", speed: 2.4, amp: 0.4, phase: x * 0.1 }); }
      for (let i = 0; i < 4; i++) g.box(-8 + i * 5, 26, 14, -6 + i * 5, 32, 14.2, night ? "#FFD88A" : "#3A3A44");
      v.box(-4, 0, 14, 4, 10, 14.4, "#5A3A22");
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
      const inner = new Vox(); for (let k = 0; k < 4; k++) { const rr = 19 - k * 4.4; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + k * 0.3; inner.box(Math.cos(a) * rr - 1.2, Math.sin(a) * rr - 1.2, -0.3 - k * 0.2, Math.cos(a) * rr + 1.2, Math.sin(a) * rr + 1.2, 0.3 - k * 0.2, k % 2 ? w.accent : "#C84AFF"); } }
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
    const nTrees = !w.trees.length ? 0 : q === "low" ? 50 : q === "medium" ? 80 : 120;
    for (let i = 0; i < nTrees; i++) {
      const a = r() * TAU, D = 78 + r() * 90, x = Math.sin(a) * D, z = -Math.cos(a) * D;
      const y = hf(x, z); if (water && y < 0.5) continue;
      const cell = 2, yb = Math.ceil(y / cell) * cell;
      const prevV = v.m, prevG = g.m; m4.makeRotationY(r() * TAU); m4.setPosition(x, yb, z); v.m = m4.clone(); g.m = v.m;
      const kind = r() < 0.15 ? "rock" : w.trees[Math.floor(r() * w.trees.length)];
      buildProp(kind, v, g, r, w, 1.4 + r() * 0.8);
      v.m = prevV; g.m = prevG;
    }
    if (w.houses) {
      for (let i = 0; i < 7; i++) {
        const a = r() * TAU, D = 84 + r() * 50, x = Math.sin(a) * D, z = -Math.cos(a) * D, y = Math.ceil(hf(x, z) / 2) * 2;
        m4.makeRotationY(-a + Math.PI); m4.setPosition(x, y, z); v.m = m4.clone(); g.m = v.m;
        const c = ["#E8D8B0", "#C8A070", "#F0E8D8"][i % 3], roof = ["#B84A2E", "#6A4A3A", "#3A5A8A"][i % 3];
        v.box(-3, 0, -3, 3, 4, 3, c, { ao: 0.15 }); for (let s = 0; s < 4; s++) v.box(-3.4 + s * 0.8, 4 + s * 0.9, -3.4, 3.4 - s * 0.8, 4.9 + s * 0.9, 3.4, roof);
        g.box(-0.8, 1.2, 3, 0.8, 2.6, 3.06, night ? "#FFD88A" : "#9AD0F0"); v.box(1.6, 4, -1, 2.4, 7.4, -0.2, "#7A7A80");
        if (i % 3 === 0) { v.box(4, 0, -1, 5, 9, 0, "#C8C0B0"); const sail = new Vox(); for (let b = 0; b < 4; b++) sail.rotated(0, 0, 0, 0, 0, b * Math.PI / 2, () => sail.box(-0.4, 0, -0.1, 0.4, 5, 0.1, "#F4ECD8")); const sm = meshOf(sail, mats.lit); sm.position.set(x, y + 9, z); sm.rotation.y = -a; group.add(sm); anims.push({ obj: sm, kind: "spinZ", speed: 0.8 }); }
        v.m = null; g.m = null;
      }
    }
    if (L.shape === "spikes") for (let i = 0; i < 40; i++) {
      const a = r() * TAU, D = 84 + r() * 120, x = Math.sin(a) * D, z = -Math.cos(a) * D, y = hf(x, z), Hs = 12 + r() * 30, c = w.glow[0];
      for (let s = 0; s < 6; s++) { const f = (3 + r()) * (1 - s / 6.5); g.box(x - f, y + (s * Hs) / 6, z - f, x + f, y + ((s + 1) * Hs) / 6, z + f, s % 2 ? c : shade(c, 0.15), { ao: 0.04 }); }
    }
    v.m = null; g.m = null;
    if (!v.empty) group.add(meshOf(v, mats.lit));
    if (!g.empty) group.add(meshOf(g, mats.glow));
  }
  // the city arenas: a skyline of block towers — lit floors, rooftop tanks and masts, billboards and neon
  if (L.shape === "city") {
    const v = new Vox(), g = new Vox();
    const B = w.build, night2 = night || w.time === "dusk";
    const n = q === "low" ? 70 : q === "medium" ? 110 : 150;
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, D = 80 + Math.pow(r(), 0.7) * 230, x = Math.sin(a) * D, z = -Math.cos(a) * D;
      const wd = 8 + r() * 14 + D * 0.03, dp = 8 + r() * 12 + D * 0.03, H = L.height * (0.35 + r() * 1.3) * (1 + D / 400);
      const tone = r(), col = tone < 0.4 ? B.wall : tone < 0.7 ? B.wall2 : shade(L.side[i % 2], (r() - 0.5) * 0.2);
      const rot = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
      m4.makeRotationY(rot); m4.setPosition(x, 0, z); v.m = m4.clone(); g.m = v.m;
      v.box(-wd / 2, 0, -dp / 2, wd / 2, H, dp / 2, col, { ao: 0.04 });
      // floors: a glowing strip per floor on the side facing the arena (lit windows at night, glass by day)
      const fl = Math.max(3.2, H / 24);
      for (let y = fl; y < H - 2; y += fl) {
        const lit = night2 ? r() < 0.72 : r() < 0.25;
        if (!lit && !night2) { v.box(-wd / 2 + 0.6, y, dp / 2, wd / 2 - 0.6, y + fl * 0.45, dp / 2 + 0.08, B.glass, { ao: 0 }); continue; }
        if (lit) g.box(-wd / 2 + 0.6, y, dp / 2, wd / 2 - 0.6, y + fl * 0.45, dp / 2 + 0.08, night2 ? (r() < 0.8 ? "#FFE0A0" : B.neon[i % B.neon.length]) : B.glass);
      }
      // the roof: a ledge, a water tank or a mast, sometimes a billboard
      v.box(-wd / 2 - 0.4, H, -dp / 2 - 0.4, wd / 2 + 0.4, H + 0.8, dp / 2 + 0.4, shade(col, -0.2));
      const k = r();
      if (k < 0.3) { v.box(-2, H + 0.8, -2, 2, H + 5, 2, "#8A6A4A"); v.box(-2.4, H + 5, -2.4, 2.4, H + 6, 2.4, "#5A4A3A"); }
      else if (k < 0.55) { v.box(-0.3, H + 0.8, -0.3, 0.3, H + 12, 0.3, "#C8CCD4"); g.box(-0.6, H + 12, -0.6, 0.6, H + 13.2, 0.6, "#FF3A3A"); }
      else if (k < 0.8 && D < 220) { v.box(-wd * 0.4, H + 0.8, dp / 2 - 0.6, -wd * 0.4 + 0.5, H + 6, dp / 2 - 0.1, "#3A3A44"); v.box(wd * 0.4 - 0.5, H + 0.8, dp / 2 - 0.6, wd * 0.4, H + 6, dp / 2 - 0.1, "#3A3A44"); g.box(-wd * 0.42, H + 4, dp / 2 - 0.2, wd * 0.42, H + 9.5, dp / 2 + 0.1, B.neon[(i + 1) % B.neon.length]); v.box(-wd * 0.36, H + 5, dp / 2 + 0.1, wd * 0.36, H + 8.5, dp / 2 + 0.2, shade(B.neon[(i + 1) % B.neon.length], -0.55)); }
      // a vertical neon sign down the side of some towers
      if (night2 && r() < 0.35) g.box(wd / 2 + 0.1, H * 0.3, -0.8, wd / 2 + 0.6, H * 0.85, 0.8, B.neon[i % B.neon.length]);
    }
    v.m = null; g.m = null;
    group.add(meshOf(v, mats.lit)); if (!g.empty) group.add(meshOf(g, mats.glow));
  }
  // the Moon's sky: the Earth hanging huge over the horizon
  if (w.id === "moonbase") {
    const v = new Vox(), R = 70;
    for (let y = -R; y < R; y += 7) for (let x = -R; x < R; x += 7) { const rr = Math.hypot(x + 3.5, y + 3.5); if (rr > R) continue; const land = noise2(77)(x * 0.03, y * 0.03) > 0.55; v.box(x, y, 0, x + 7, y + 7, Math.sqrt(R * R - rr * rr) * 0.3 + 1, land ? (rr > R * 0.85 ? "#8AC8F0" : "#4AA83A") : rr > R * 0.85 ? "#9AD8FF" : "#2A6AD8", { ao: 0 }); }
    const em = new THREE.Mesh(v.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })); em.frustumCulled = false;
    em.position.set(-260, 210, -560); em.lookAt(0, 0, 0); group.add(em);
  }
  // floating islands
  const nIsl = w.islands;
  if (nIsl && q !== "low") islands(w, r, mats, group, anims, nIsl);
  else if (nIsl) islands(w, r, mats, group, anims, Math.ceil(nIsl / 2));
  // the landmark sits out to the north-east, on the land
  const lg = new THREE.Group();
  landmark(w, r, mats, night, lg, anims);
  const la = 0.85, LR = w.landmark === "skytemple" ? 170 : w.landmark === "riftgate" || w.landmark === "neontower" || w.landmark === "antenna" ? 190 : w.landmark === "geode" ? 140 : 165;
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
