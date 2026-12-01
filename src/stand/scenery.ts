// Last Block Standing — everything beyond the walls. A near ring of the world's own things (houses and gardens, lit
// towers and neon, quays and cranes, tents and rides, cabins in the pines, mesas, ice cliffs, malls, refinery tanks,
// rooftops, temples, shacks on stilts, hangars, graves, lava, elevated tracks, dunes, castle walls, craters, hive
// ruins), a far ring of big silhouettes that fade into the fog, and one landmark set piece per world, big and alive:
// the water tower, a blinking TV tower, the lighthouse beam sweeping the fog, a turning ferris wheel, the fire tower,
// a buzzing motel sign, radar domes, the mall's glass dome, flaring smokestacks, a helicopter with its rotor turning,
// a pagoda, a paddle steamer, a radar dish, a haunted mansion, an erupting volcano, a train crossing a bridge, the
// pyramids, a castle with flags, the Earth hanging in the sky and the Mother Spire pulsing over the ruins.
// Static parts are merged into two models (lit + glowing); moving parts are their own meshes, animated in update().
import * as THREE from "three";
import { Vox, columns } from "./vox";
import { makeRng, mix, shade, type Rng } from "./util";
import type { World } from "./worlds";

export interface Anim { obj: THREE.Object3D; kind: "spinY" | "spinZ" | "spinX" | "blink" | "pulse" | "bob" | "slide" | "flicker"; speed: number; amp?: number; base?: number; phase?: number; mat?: THREE.MeshBasicMaterial }
export interface Backdrop { group: THREE.Group; anims: Anim[]; water: { y: number; color: string; r0: number; side: number } | null }

const TAU = Math.PI * 2;
const m4 = new THREE.Matrix4();
/** run `fn` with boxes placed at bearing a (radians, 0 = north/−z), radius R, turned to face the arena */
function at(v: Vox, a: number, R: number, fn: () => void, face = true, y = 0) {
  const prev = v.m;
  const x = Math.sin(a) * R, z = -Math.cos(a) * R;
  m4.makeRotationY(face ? -a : 0); m4.setPosition(x, y, z);
  v.m = m4.clone();
  fn();
  v.m = prev;
}
const windows = (g: Vox, x0: number, x1: number, y0: number, y1: number, z: number, r: Rng, lit: string, dark: string, dens = 0.55, cw = 0.8, ch = 1.1, gap = 1.6) => {
  for (let y = y0 + 0.8; y + ch < y1 - 0.4; y += gap * 1.3) for (let x = x0 + 0.6; x + cw < x1 - 0.4; x += gap) g.box(x, y, z, x + cw, y + ch, z + 0.06, r() < dens ? lit : dark, { ao: 0 });
};

// ------------------------------------------------------------------ the near ring (48–90 m)
function house(v: Vox, g: Vox, r: Rng, w: World, night: boolean) {
  const c = [w.backdrop.a, w.backdrop.b, "#F0E8D8", "#E8C870", "#A8C8E8"][Math.floor(r() * 5)], roof = ["#6A3A2E", "#3A3A4A", "#5A4A3A"][Math.floor(r() * 3)];
  const W = 5 + r() * 3, D = 5 + r() * 2, H = 3.2 + (r() < 0.4 ? 3 : 0);
  v.box(-W / 2, 0, -D / 2, W / 2, H, D / 2, c, { ao: 0.2 });
  for (let i = 0; i < 5; i++) v.box(-W / 2 - 0.3 + i * 0.4, H + i * 0.6, -D / 2 - 0.3, W / 2 + 0.3 - i * 0.4, H + i * 0.6 + 0.6, D / 2 + 0.3, roof);
  windows(g, -W / 2, W / 2, 0, H, D / 2, r, night ? "#FFD88A" : "#9AD0F0", night ? "#2A2E44" : "#7AA8C8", night ? 0.55 : 1, 1, 1, 2.2);
  v.box(-0.6, 0, D / 2, 0.6, 2.2, D / 2 + 0.08, "#6A4A2E");
  v.box(W / 2 - 1.4, H + 0.6, -0.5, W / 2 - 0.8, H + 2.6, 0.1, "#8A6A5A");
}
function tower(v: Vox, g: Vox, r: Rng, w: World, night: boolean, H: number) {
  const c = mix(w.backdrop.a, "#8A8AA0", 0.25 + r() * 0.3), W = 8 + r() * 8;
  v.box(-W / 2, 0, -W / 2, W / 2, H, W / 2, c, { ao: 0.15, lum: 0.9 + r() * 0.2 });
  v.box(-W / 2 + 1, H, -W / 2 + 1, W / 2 - 1, H + 1.5, W / 2 - 1, shade(c, -0.2));
  windows(g, -W / 2, W / 2, 0, H, W / 2, r, night ? (r() < 0.5 ? "#FFE8A8" : "#A8E8FF") : "#BFE0F4", night ? "#1A1E30" : "#7A9AB8", night ? 0.4 : 0.8, 0.9, 1.2, 1.7);
  if (night && r() < 0.5) g.box(-W / 2 + 0.5, H * 0.7, W / 2 + 0.1, W / 2 - 0.5, H * 0.7 + 2.2, W / 2 + 0.3, w.glow[Math.floor(r() * w.glow.length)]);
  if (r() < 0.4) { v.box(-0.2, H + 1.5, -0.2, 0.2, H + 6, 0.2, "#8A8A96"); g.box(-0.4, H + 6, -0.4, 0.4, H + 6.6, 0.4, "#FF3A3A"); }
}
function pine(v: Vox, x: number, z: number, h: number, c: string, snow = false) {
  v.box(x - 0.3, 0, z - 0.3, x + 0.3, 1.5, z + 0.3, "#4A3020");
  for (let i = 0; i < 4; i++) { const s = (2.4 - i * 0.55) * h / 7, y = 1.2 + i * h / 5.2; v.box(x - s, y, z - s, x + s, y + h / 4.6, z + s, i % 2 ? c : shade(c, 0.08), { ao: 0.15 }); if (snow) v.box(x - s + 0.1, y + h / 4.6, z - s + 0.1, x + s - 0.1, y + h / 4.6 + 0.2, z + s - 0.1, "#F4F8FC"); }
}
function near(v: Vox, g: Vox, r: Rng, w: World, night: boolean) {
  const k = w.backdrop.kind, N = 26;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + (r() - 0.5) * 0.12, R = 52 + r() * 22;
    if (Math.abs(((a - 0.9 + Math.PI) % TAU) - Math.PI) < 0.22) continue; // keep the landmark's view clear
    at(v, a, R, () => at(g, a, R, () => {
      switch (k) {
        case "houses": house(v, g, r, w, night); if (r() < 0.6) { v.box(4, 0, -1, 4.6, 3.5, -0.4, "#6A4A2E"); v.box(2.6, 3, -2.4, 6, 6, 1, "#4E9A3A", { ao: 0.2 }); } break;
        case "city": case "towers": tower(v, g, r, w, night, k === "towers" ? 18 + r() * 30 : 10 + r() * 22); break;
        case "sea": if (i % 3 === 0) { v.box(-2, 0, -1.3, 2, 2.6, 1.3, ["#C8462E", "#2E6AB0", "#3E8A4A"][i % 3]); v.box(-2, 2.6, -1.3, 2, 5.2, 1.3, ["#E8A33A", "#C8462E", "#2E6AB0"][i % 3]); } else if (i % 3 === 1) { for (const x of [-3, 3]) v.box(x - 0.4, 0, -0.4, x + 0.4, 16, 0.4, "#E8A33A"); v.box(-3.4, 16, -0.6, 3.4, 17.2, 0.6, "#E8A33A"); v.box(-1, 16, -10, 1, 17, 6, "#E8A33A"); g.box(-0.3, 17.2, -0.3, 0.3, 17.6, 0.3, "#FF3A3A"); } else { v.box(-4, 0, -1, 4, 0.6, 1, "#6A5A4A"); v.box(-0.2, 0.6, -0.2, 0.2, 1.4, 0.2, "#4A4A50"); } break;
        case "fair": if (i % 4 === 0) { for (let s = 0; s < 6; s++) v.box(-3 + s * 0.6, 0, -3, -2.4 + s * 0.6, 3.6 - Math.abs(s - 2.5) * 0.5, 3, s % 2 ? "#E8343A" : "#F4F0E6"); g.box(-3, 3.8, -0.1, 3, 4, 0.1, "#FFD23F"); } else if (i % 4 === 2) { v.box(-2.5, 0, -2.5, 2.5, 0.6, 2.5, "#8A5A3A"); v.box(-0.2, 0.6, -0.2, 0.2, 4, 0.2, "#FFD23F"); v.box(-3, 4, -3, 3, 4.6, 3, "#E8343A"); for (let h = 0; h < 6; h++) { const aa = (h / 6) * TAU; g.box(Math.cos(aa) * 2.6 - 0.2, 4.2, Math.sin(aa) * 2.6 - 0.2, Math.cos(aa) * 2.6 + 0.2, 4.5, Math.sin(aa) * 2.6 + 0.2, w.glow[h % w.glow.length]); } } else { v.box(-1.6, 0, -1.2, 1.6, 2.4, 1.2, ["#3A8AE8", "#A04AE8", "#FFD23F"][i % 3]); g.box(-1.4, 2.4, 1.2, 1.4, 2.8, 1.3, "#FFE8A8"); } break;
        case "forest": for (let t = 0; t < 4; t++) pine(v, (r() - 0.5) * 10, (r() - 0.5) * 8, 7 + r() * 6, "#1E5A2E"); if (i % 5 === 0) { v.box(-2, 0, -2, 2, 3, 2, "#7A4E2A"); g.box(-1, 1, 2, 0, 2, 2.06, "#FFC86A"); } break;
        case "mesa": { const H = 6 + r() * 10; v.box(-5, 0, -4, 5, H, 4, w.backdrop.a, { ao: 0.2 }); v.box(-4, H, -3, 4, H + 2, 3, w.backdrop.c); v.box(-5.2, H * 0.4, -4.2, 5.2, H * 0.45, 4.2, w.backdrop.b); if (i % 4 === 0) { v.box(-0.15, 0, 5, 0.15, 7, 5.3, "#6A4A2E"); v.box(-1.2, 6.2, 5, 1.2, 6.4, 5.3, "#6A4A2E"); } break; }
        case "ice": { const H = 5 + r() * 12; v.box(-5, 0, -4, 5, H, 4, w.backdrop.a, { ao: 0.1 }); v.box(-3, H, -2.6, 4, H + 3, 3, w.backdrop.b); v.box(-5.1, H - 1, -4.1, 5.1, H, 4.1, "#F4F8FC"); if (i % 3 === 0) pine(v, 6, 2, 8, "#1E4A3A", true); break; }
        case "mall": { const H = 9 + r() * 8; v.box(-9, 0, -5, 9, H, 5, w.backdrop.a, { ao: 0.15 }); g.box(-8, 1, 5, 8, H - 2, 5.08, night ? "#BFE8FF" : "#9AD0F0"); g.box(-6, H - 1.8, 5.1, 6, H - 0.4, 5.3, w.glow[i % w.glow.length]); break; }
        case "plant": { const H = 8 + r() * 10; if (i % 2) { v.box(-3, 0, -3, 3, H, 3, "#C8C8C0", { ao: 0.15 }); v.box(-3.05, H * 0.5, -3.05, 3.05, H * 0.5 + 0.6, 3.05, "#FF8A2A"); } else { v.box(-1, 0, -1, 1, H * 1.6, 1, "#8A8478"); g.box(-1.1, H * 1.4, -1.1, 1.1, H * 1.45, 1.1, "#FF3A3A"); v.box(-6, 3, -0.6, 6, 4.2, 0.6, "#8A8A96"); } break; }
        case "mountains": { if (i % 3 === 0) { v.box(-3, 0, -3, 3, 2.4, 3, "#C8342E"); for (let t = 0; t < 3; t++) { const s = 4 - t; v.box(-s, 2.4 + t * 2, -s, s, 2.8 + t * 2, s, "#3A2A2A"); v.box(-s + 1, 2.8 + t * 2, -s + 1, s - 1, 4.4 + t * 2, s - 1, "#C8342E"); g.box(-0.3, 1.2 + t * 2, s - 0.9, 0.3, 1.8 + t * 2, s - 0.8, "#FF6A3A"); } } else { v.box(-0.3, 0, -0.3, 0.3, 3.2, 0.3, "#5A3A32"); v.box(-2.5, 2.8, -2.5, 2.5, 5, 2.5, "#FFB0C8", { ao: 0.2 }); } break; }
        case "swamp": { if (i % 3 === 0) { for (const x of [-2, 2]) for (const z of [-1.6, 1.6]) v.box(x - 0.15, 0, z - 0.15, x + 0.15, 2.4, z + 0.15, "#4A3E2E"); v.box(-2.4, 2.4, -2, 2.4, 5, 2, "#7A6A4E"); v.box(-2.8, 5, -2.4, 2.8, 5.4, 2.4, "#5A5A50"); g.box(-1, 3.2, 2, 0, 4, 2.06, "#FFC86A"); } else { v.box(-0.5, 0, -0.5, 0.5, 9, 0.5, "#4A3E2E"); v.box(-3.4, 7, -3.4, 3.4, 9, 3.4, "#3A5A2E", { ao: 0.2 }); v.box(-2.4, 9, -2.4, 2.4, 10.4, 2.4, "#456A36"); for (let m = 0; m < 4; m++) v.box(-3 + m * 1.8, 4.6, -0.1, -2.9 + m * 1.8, 7, 0.1, "#8A9A6A"); } break; }
        case "hangars": { if (i % 3 === 0) { for (let s = 0; s < 6; s++) v.box(-8 + s * 0.5, s * 1.1, -6, 8 - s * 0.5, s * 1.1 + 1.1, 6, "#7A7A6A", { ao: 0.1 }); v.box(-5, 0, 6, 5, 5, 6.1, "#4A4A42"); } else if (i % 3 === 1) { v.box(-3, 0, -0.6, 3, 1.2, 0.6, "#8A8A8A"); for (let s = 0; s < 4; s++) v.box(-0.3, 1.2 + s, -0.3, 0.3, 2.2 + s, 0.3, "#5A5A5A"); v.box(-1.5, 5.2, -1.5, 1.5, 6.4, 1.5, "#6A6A58"); g.box(-0.4, 6.4, -0.4, 0.4, 6.8, 0.4, "#FFE8A8"); } else { v.box(-4, 0, -2, 4, 2.6, 2, "#5A6A3A"); } break; }
        case "hills": { if (i % 2) { for (let t = 0; t < 4; t++) v.box(-3 + t * 2, 0, -1 + (t % 2), -2.2 + t * 2, 1.4 + (t % 3) * 0.3, -0.6 + (t % 2), "#8A8A90"); v.box(-0.3, 0, 3, 0.3, 5, 3.6, "#3E3028"); v.box(-2, 3.6, 3.1, 2, 3.8, 3.5, "#3E3028"); } else { v.box(-2, 0, -2, 2, 3.2, 2, "#6A6A70"); v.box(-2.3, 3.2, -2.3, 2.3, 3.6, 2.3, "#4A4A50"); g.box(-0.4, 2.2, 2, 0.4, 2.6, 2.06, "#8AFF6A"); } break; }
        case "lava": { const H = 3 + r() * 8; v.box(-4, 0, -3, 4, H, 3, w.backdrop.a, { ao: 0.2 }); v.box(-3, H, -2, 3, H + 2.4, 2, shade(w.backdrop.a, 0.06)); g.box(-6, 0.02, 3.5, 6, 0.1, 5.5, w.backdrop.c); if (i % 4 === 0) { v.box(-3, 0, -6, 3, 5, -2, "#D8DCE4"); g.box(-2, 2, -2, 2, 3, -1.94, "#3AF0FF"); } break; }
        case "elevated": { for (const x of [-5, 5]) v.box(x - 0.6, 0, -0.6, x + 0.6, 8, 0.6, "#5A5E66"); v.box(-7, 8, -2.4, 7, 9.2, 2.4, "#6A6E76"); v.box(-7, 9.2, -1.6, 7, 9.4, -1.4, "#8A8A8A"); v.box(-7, 9.2, 1.4, 7, 9.4, 1.6, "#8A8A8A"); if (i % 2) tower(v, g, r, w, night, 12 + r() * 14); break; }
        case "dunes": { const H = 2 + r() * 5; v.box(-8, 0, -5, 8, H, 5, w.backdrop.a, { ao: 0.1 }); v.box(-5, H, -3, 6, H + 2, 3, w.backdrop.b); if (i % 3 === 0) { for (let s = 0; s < 5; s++) v.box(-0.2 + s * 0.05, s * 1.1, -0.2, 0.2 + s * 0.05, s * 1.1 + 1.15, 0.2, "#8A6A3A"); v.box(-2, 5.4, -2, 2, 5.8, 2, "#3E9A3A"); } break; }
        case "kingdom": { if (i % 2) { v.box(-3.5, 0, -3, 3.5, 4, 3, "#E8DCC0", { ao: 0.2 }); for (let t = 0; t < 3; t++) v.box(-3.5, 0.5 + t * 1.3, 3, 3.5, 0.7 + t * 1.3, 3.1, "#6A4A2E"); for (let s = 0; s < 4; s++) v.box(-3.8 + s * 0.4, 4 + s * 0.8, -3.2, 3.8 - s * 0.4, 4.8 + s * 0.8, 3.2, "#8A3A2A"); g.box(-1, 1.6, 3, 0, 2.6, 3.08, "#FFC86A"); } else { v.box(-2.5, 0, -2.5, 2.5, 12, 2.5, w.backdrop.a, { ao: 0.15 }); v.box(-3, 12, -3, 3, 13.2, 3, shade(w.backdrop.a, -0.1)); v.box(-0.1, 13.2, -0.1, 0.1, 16, 0.1, "#5A4A3A"); v.box(0.1, 15, -0.05, 2, 16, 0.05, w.backdrop.c); } break; }
        case "craters": { const s = 4 + r() * 5; for (let t = 0; t < 8; t++) { const aa = (t / 8) * TAU; v.box(Math.cos(aa) * s - 1.2, 0, Math.sin(aa) * s - 1.2, Math.cos(aa) * s + 1.2, 1 + (t % 3) * 0.4, Math.sin(aa) * s + 1.2, w.backdrop.a); } if (i % 3 === 0) { for (let d = 0; d < 4; d++) { const ss = 3.4 - d * d * 0.18; v.box(-ss, d * 0.8, -ss, ss, d * 0.8 + 0.8, ss, "#D8DCE4"); } g.box(-0.4, 1, 3.3, 0.4, 2, 3.4, "#3AF0FF"); } break; }
        case "ruins": { const H = 6 + r() * 16; v.box(-4, 0, -4, 4, H, 4, w.backdrop.a, { ao: 0.15 }); v.box(-4, H, -4, 1, H + 3, 1, w.backdrop.a); windows(g, -4, 4, 0, H, 4, r, "#C84AFF", "#1A1220", 0.18, 0.8, 1.1, 1.7); v.box(-4.6, 0, 2, -1, H * 0.6, 4.6, "#6A2A5A"); g.box(-4.4, H * 0.3, 4.6, -3.6, H * 0.36, 4.7, "#7CFF4F"); break; }
      }
    }, true), true);
  }
}

// ------------------------------------------------------------------ the far ring (120–300 m): silhouettes
function far(v: Vox, g: Vox, r: Rng, w: World, night: boolean) {
  const k = w.backdrop.kind;
  const tall = k === "city" || k === "towers" || k === "elevated" || k === "ruins";
  const mount = k === "mountains" || k === "forest" || k === "ice" || k === "mesa" || k === "lava" || k === "hills" || k === "swamp" || k === "dunes" || k === "craters" || k === "kingdom";
  const N = tall ? 46 : 34;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU + r() * 0.1, R = 135 + r() * 110;
    at(v, a, R, () => at(g, a, R, () => {
      if (tall) {
        const H = 30 + r() * 80, W = 12 + r() * 16, c = mix(w.backdrop.b, w.sky.fog, 0.25);
        v.box(-W / 2, 0, -W / 2, W / 2, H, W / 2, c, { ao: 0.05, lum: 0.85 });
        if (r() < 0.6) v.box(-W / 3, H, -W / 3, W / 3, H + 6 + r() * 10, W / 3, shade(c, -0.08));
        windows(g, -W / 2, W / 2, 0, H, W / 2, r, night ? (r() < 0.6 ? "#FFE0A0" : "#9ADCFF") : shade(c, 0.12), night ? "#0E1020" : shade(c, -0.05), night ? 0.32 : 0.5, 1.4, 1.6, 3.2);
        if (night && r() < 0.35) g.box(-0.5, H + 6, -0.5, 0.5, H + 7, 0.5, "#FF3A3A");
      } else if (mount) {
        const H = 25 + r() * 55, W = 30 + r() * 40;
        const c = k === "ice" ? mix("#C8E0F4", w.sky.fog, 0.3) : k === "dunes" ? mix(w.backdrop.a, w.sky.fog, 0.35) : k === "mesa" ? mix(w.backdrop.b, w.sky.fog, 0.35) : mix(w.backdrop.b, w.sky.fog, 0.4);
        for (let s = 0; s < 5; s++) { const f = 1 - s * 0.19; v.box(-W / 2 * f, s * H / 5, -W / 3 * f, W / 2 * f, (s + 1) * H / 5, W / 3 * f, s === 4 && (k === "ice" || k === "mountains") ? "#F4F8FC" : shade(c, s * 0.03), { ao: 0.04, lum: 0.9 }); }
        if (k === "lava" && i % 4 === 0) g.box(-2, H, -2, 2, H + 1.2, 2, w.backdrop.c);
      } else {
        // low rows: houses, sheds, sheds and sea walls fading out
        const H = 8 + r() * 22, W = 18 + r() * 20, c = mix(w.backdrop.a, w.sky.fog, 0.45);
        v.box(-W / 2, 0, -6, W / 2, H, 6, c, { ao: 0.05, lum: 0.85 });
        if (night) windows(g, -W / 2, W / 2, 0, H, 6, r, "#FFD88A", shade(c, -0.1), 0.25, 1.4, 1.6, 3.6);
      }
    }), true);
  }
}

// ------------------------------------------------------------------ landmarks (with their moving parts)
interface Mats { lit: THREE.Material; glow: THREE.Material }
function meshOf(v: Vox, mat: THREE.Material) { const m = new THREE.Mesh(v.geometry(), mat); m.frustumCulled = false; return m; }
function landmark(w: World, r: Rng, mats: Mats, night: boolean, root: THREE.Group, anims: Anim[]) {
  const v = new Vox(), g = new Vox();
  const add = (o: THREE.Object3D) => { root.add(o); return o; };
  const L = w.landmark, A = w.accent;
  switch (L) {
    case "watertower": {
      for (const x of [-4, 4]) for (const z of [-4, 4]) v.box(x - 0.5, 0, z - 0.5, x + 0.5, 22, z + 0.5, "#8A8A96");
      for (let y = 4; y < 22; y += 6) { v.box(-4, y, -4.3, 4, y + 0.4, -3.7, "#8A8A96"); v.box(-4, y, 3.7, 4, y + 0.4, 4.3, "#8A8A96"); }
      for (let i = 0; i < 6; i++) { const s = 7 - Math.abs(i - 2.5) * 0.6; v.box(-s, 22 + i * 1.6, -s, s, 23.6 + i * 1.6, s, i === 2 ? "#F4F0E6" : "#9AB8D8", { ao: 0.05 }); }
      v.box(-2, 31.6, -2, 2, 33, 2, "#6A7A8A"); g.box(-0.4, 33, -0.4, 0.4, 33.6, 0.4, "#FF3A3A");
      for (let i = 0; i < 5; i++) v.box(-5.4 + i * 2.2, 25.4, 6.4, -4 + i * 2.2, 26.4, 6.8, "#3A6FD0");
      break;
    }
    case "tvtower": {
      for (let i = 0; i < 12; i++) { const s = 3.2 - i * 0.2; v.box(-s, i * 9, -s, s, i * 9 + 9, s, i % 2 ? "#C8CCD8" : "#B0B4C0", { ao: 0.05 }); }
      v.box(-9, 70, -9, 9, 78, 9, "#8A8AA0"); g.box(-9.2, 73, -9.2, 9.2, 75, 9.2, A);
      v.box(-0.5, 108, -0.5, 0.5, 130, 0.5, "#E8343A");
      for (let i = 0; i < 4; i++) { const blink = new Vox(); blink.box(-0.8, 0, -0.8, 0.8, 1.2, 0.8, "#FF3A3A"); const m = add(meshOf(blink, mats.glow)); m.position.set(0, 50 + i * 26, 0); anims.push({ obj: m, kind: "blink", speed: 1.2, phase: i * 0.7 }); }
      const ring = new Vox(); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; ring.box(Math.cos(a) * 10.5 - 0.5, -0.5, Math.sin(a) * 10.5 - 0.5, Math.cos(a) * 10.5 + 0.5, 0.5, Math.sin(a) * 10.5 + 0.5, w.glow[i % w.glow.length]); }
      const rm = add(meshOf(ring, mats.glow)); rm.position.y = 79; anims.push({ obj: rm, kind: "spinY", speed: 0.5 });
      break;
    }
    case "lighthouse": {
      v.box(-14, 0, -10, 14, 4, 10, "#6A6A70", { ao: 0.2 });
      for (let i = 0; i < 9; i++) { const s = 4.6 - i * 0.25; v.box(-s, 4 + i * 4, -s, s, 8 + i * 4, s, i % 2 ? "#E8343A" : "#F4F4F4", { ao: 0.05 }); }
      v.box(-3.4, 40, -3.4, 3.4, 41, 3.4, "#2A2A30"); g.box(-2.4, 41, -2.4, 2.4, 44, 2.4, "#FFF4C0"); v.box(-3, 44, -3, 3, 46, 3, "#E8343A");
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 9, 90, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#FFF4C0", transparent: true, opacity: night ? 0.16 : 0.07, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      beam.geometry.translate(0, 45, 0); beam.geometry.rotateZ(Math.PI / 2);
      const pivot = new THREE.Group(); pivot.position.y = 42.5; pivot.add(beam); add(pivot); anims.push({ obj: pivot, kind: "spinY", speed: 0.6 });
      break;
    }
    case "ferris": {
      for (const z of [-3, 3]) { v.rotated(0, 0, z, 0, 0, 0.35, () => v.box(-0.8, 0, z - 0.6, 0.8, 30, z + 0.6, "#8A8A96")); v.rotated(0, 0, z, 0, 0, -0.35, () => v.box(-0.8, 0, z - 0.6, 0.8, 30, z + 0.6, "#8A8A96")); }
      const wheel = new Vox(), glowW = new Vox(), Rw = 22;
      for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; wheel.box(Math.cos(a) * Rw - 1, Math.sin(a) * Rw - 1, -0.5, Math.cos(a) * Rw + 1, Math.sin(a) * Rw + 1, 0.5, "#E8E8EE"); glowW.box(Math.cos(a) * (Rw + 0.8) - 0.4, Math.sin(a) * (Rw + 0.8) - 0.4, -0.7, Math.cos(a) * (Rw + 0.8) + 0.4, Math.sin(a) * (Rw + 0.8) + 0.4, 0.7, w.glow[i % w.glow.length]); }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; wheel.rotated(0, 0, 0, 0, 0, a, () => wheel.box(-0.3, 0, -0.3, 0.3, Rw, 0.3, "#C8C8D0")); wheel.box(Math.cos(a) * Rw - 1.6, Math.sin(a) * Rw - 3.4, -1.6, Math.cos(a) * Rw + 1.6, Math.sin(a) * Rw - 0.6, 1.6, w.glow[(i + 1) % w.glow.length]); }
      const hub = new THREE.Group(); hub.position.y = 31; hub.add(meshOf(wheel, mats.lit)); hub.add(meshOf(glowW, mats.glow)); add(hub); anims.push({ obj: hub, kind: "spinZ", speed: 0.12 });
      v.box(-2, 29, -4, 2, 33, 4, "#5A5A66");
      break;
    }
    case "firetower": {
      const hill = columns(16, 16, 3, (i, j) => Math.max(0, 6 - Math.hypot(i - 7.5, j - 7.5) * 0.85), (_i, _j, y, top) => (top ? "#2E5A2A" : shade("#4A3A2A", y * 0.03)), 1);
      add(new THREE.Mesh(hill, mats.lit));
      for (const x of [-2.5, 2.5]) for (const z of [-2.5, 2.5]) v.box(x - 0.3, 18, z - 0.3, x + 0.3, 36, z + 0.3, "#7A4E2E");
      for (let y = 22; y < 36; y += 5) v.box(-2.8, y, -2.8, 2.8, y + 0.3, 2.8, "#5A3A22");
      v.box(-3.5, 36, -3.5, 3.5, 40, 3.5, "#7A4E2E"); g.box(-3.6, 37, -3.6, 3.6, 39, 3.6, "#FFB04A"); v.box(-4.5, 40, -4.5, 4.5, 41, 4.5, "#5A3A22");
      break;
    }
    case "motelsign": {
      v.box(-1, 0, -1, 1, 26, 1, "#8A8A96"); v.box(-12, 20, -1, 4, 30, 1, "#2E2E3A");
      const letters = ["#FF4A3A", "#FFD23F", "#3AF0FF", "#FF4A3A", "#FFD23F"];
      for (let i = 0; i < 5; i++) g.box(-11 + i * 3, 23, 1, -9 + i * 3, 28, 1.3, letters[i]);
      const arrow = new Vox(); for (let i = 0; i < 6; i++) arrow.box(i * 1.4, -i * 0.5, 0, i * 1.4 + 1, -i * 0.5 + 1, 0.4, "#3AF0FF"); arrow.box(8, -4, 0, 10, -1, 0.4, "#3AF0FF");
      const am = add(meshOf(arrow, mats.glow)); am.position.set(4, 22, 1); anims.push({ obj: am, kind: "blink", speed: 1.6 });
      v.box(-6, 0, -8, 18, 4, -2, "#E8C870"); for (let i = 0; i < 6; i++) g.box(-5 + i * 4, 1, -2, -3.4 + i * 4, 2.6, -1.9, night ? "#FFD88A" : "#9AD0F0");
      break;
    }
    case "radar": case "dish": {
      for (let k = 0; k < (L === "radar" ? 3 : 1); k++) {
        const x = L === "radar" ? (k - 1) * 16 : 0;
        if (L === "radar") { for (let d = 0; d < 6; d++) { const s = 6 - d * d * 0.16; v.box(x - s, d * 1.2, -s, x + s, d * 1.2 + 1.2, s, "#E8ECF4", { ao: 0.05 }); } }
        else { for (let i = 0; i < 4; i++) v.box(-1.2, i * 4, -1.2, 1.2, i * 4 + 4, 1.2, "#C8C8C0"); }
      }
      const dish = new Vox(); dish.box(-0.6, -2, -0.6, 0.6, 1, 0.6, "#8A8A96");
      for (let i = 0; i < 7; i++) { const s = 2 + i * 1.3; dish.box(-s, 1 + i * 0.5, -0.6 - i * 0.25, s, 1.6 + i * 0.5, -0.1 - i * 0.25, "#F0F0F4"); }
      dish.box(-0.3, 1, -0.3, 0.3, 6, 0.3, "#8A8A96"); dish.box(-0.6, 6, -0.6, 0.6, 6.8, 0.6, "#FF3A3A");
      const dm = add(meshOf(dish, mats.lit)); dm.position.set(0, L === "radar" ? 9 : 17, 0); dm.scale.setScalar(L === "radar" ? 1 : 2.2);
      anims.push({ obj: dm, kind: "spinY", speed: 0.35 });
      break;
    }
    case "malldome": {
      v.box(-26, 0, -12, 26, 14, 12, "#E8E4DC", { ao: 0.1 });
      for (let i = 0; i < 6; i++) { const s = 11 - i * i * 0.35; g.box(-s, 14 + i * 1.8, -s, s, 15.8 + i * 1.8, s, night ? "#9AD8FF" : "#B8E4FF"); }
      g.box(-14, 9, 12, 14, 12.4, 12.4, "#E8436A"); for (let i = 0; i < 8; i++) g.box(-24 + i * 6.4, 2, 12, -20 + i * 6.4, 7, 12.1, night ? "#FFE8A8" : "#9AD0F0");
      break;
    }
    case "stacks": {
      for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 10, H = 34 + (k % 2) * 12; v.box(x - 2.4, 0, -2.4, x + 2.4, H, 2.4, k % 2 ? "#8A8478" : "#C8C0B0", { ao: 0.08 }); for (let y = 8; y < H; y += 10) v.box(x - 2.5, y, -2.5, x + 2.5, y + 1.5, 2.5, "#E8343A"); const fl = new Vox(); fl.box(-1.4, 0, -1.4, 1.4, 4, 1.4, "#FF8A2A"); fl.box(-0.8, 4, -0.8, 0.8, 7, 0.8, "#FFD23F"); const fm = add(meshOf(fl, mats.glow)); fm.position.set(x, H, 0); anims.push({ obj: fm, kind: "flicker", speed: 9, phase: k }); }
      v.box(-22, 0, -8, 22, 10, -2, "#6A6A60");
      break;
    }
    case "helicopter": {
      v.box(-8, 0, -8, 8, 0.6, 8, "#5A5A66"); g.box(-5, 0.6, -0.4, 5, 0.66, 0.4, "#FFD23F"); g.box(-0.4, 0.6, -5, 0.4, 0.66, 5, "#FFD23F");
      const heli = new Vox(); heli.box(-2, 1, -4, 2, 4.4, 3, "#2E3A2E", { ao: 0.15 }); heli.box(-1.8, 2.2, 3, 1.8, 4, 4.6, "#9AD0F0"); heli.box(-0.6, 2.6, -11, 0.6, 3.6, -4, "#2E3A2E"); heli.box(-0.2, 3, -11.5, 0.2, 6, -10, "#2E3A2E"); for (const x of [-1.8, 1.8]) heli.box(x - 0.2, 0, -3, x + 0.2, 0.3, 3, "#1A1A20"); heli.box(-0.4, 4.4, -0.4, 0.4, 5.4, 0.4, "#1A1A20");
      const hm = add(meshOf(heli, mats.lit)); hm.position.y = 0.6; hm.rotation.y = 0.6;
      const rot = new Vox(); rot.box(-9, 0, -0.4, 9, 0.2, 0.4, "#1A1A20"); rot.box(-0.4, 0, -9, 0.4, 0.2, 9, "#1A1A20");
      const rm = add(meshOf(rot, mats.lit)); rm.position.set(0, 6.0, 0); anims.push({ obj: rm, kind: "spinY", speed: 1.4 });
      for (let i = 0; i < 4; i++) { const t = new Vox(); t.box(-0.4, 0, -0.4, 0.4, 0.4, 0.4, "#FF3A3A"); const tm = add(meshOf(t, mats.glow)); tm.position.set(i % 2 ? 7.5 : -7.5, 0.6, i < 2 ? 7.5 : -7.5); anims.push({ obj: tm, kind: "blink", speed: 1, phase: i * 0.25 }); }
      break;
    }
    case "pagoda": {
      v.box(-12, 0, -12, 12, 3, 12, "#8A8478");
      for (let t = 0; t < 6; t++) { const s = 9 - t * 1.3, y = 3 + t * 6; v.box(-s + 1.5, y, -s + 1.5, s - 1.5, y + 4.4, s - 1.5, "#C8342E", { ao: 0.1 }); v.box(-s - 1, y + 4.4, -s - 1, s + 1, y + 5.2, s + 1, "#2A2A30"); v.box(-s - 1.6, y + 4.6, -s - 1.6, -s - 0.6, y + 5.6, -s - 0.6, "#2A2A30"); v.box(s + 0.6, y + 4.6, s + 0.6, s + 1.6, y + 5.6, s + 1.6, "#2A2A30"); g.box(-s + 0.6, y + 3, -s + 0.6, -s + 1.4, y + 4, -s + 1.4, "#FF6A3A"); g.box(s - 1.4, y + 3, s - 1.4, s - 0.6, y + 4, s - 0.6, "#FF6A3A"); }
      v.box(-0.3, 39, -0.3, 0.3, 46, 0.3, "#D8A83A");
      break;
    }
    case "steamer": {
      v.box(-6, 0, -22, 6, 6, 18, "#F4F0E6", { ao: 0.1 }); v.box(-6.2, 0, -22, 6.2, 2, 18, "#C8342E"); v.box(-5, 6, -16, 5, 10, 10, "#F4F0E6"); v.box(-4, 10, -12, 4, 13, 6, "#E8E4DC");
      for (const z of [-8, 2]) { v.box(-1.2, 13, z - 1.2, 1.2, 24, z + 1.2, "#2A2A30"); v.box(-1.6, 24, z - 1.6, 1.6, 25, z + 1.6, "#C8342E"); }
      for (let i = 0; i < 8; i++) g.box(5, 7, -14 + i * 3, 5.06, 9, -12.6 + i * 3, night ? "#FFD88A" : "#9AD0F0");
      const wheelV = new Vox(); for (let i = 0; i < 10; i++) wheelV.rotated(0, 0, 0, 0, (i / 10) * TAU, 0, () => wheelV.box(-1.6, 0, -0.3, 1.6, 7, 0.3, "#C8342E"));
      const wm = add(meshOf(wheelV, mats.lit)); wm.position.set(0, 4, -24); anims.push({ obj: wm, kind: "spinX", speed: 0.5 });
      break;
    }
    case "mansion": {
      const hill = columns(20, 20, 3.4, (i, j) => Math.max(0, 7 - Math.hypot(i - 9.5, j - 9.5) * 0.8), (_i, _j, _y, top) => (top ? "#2E3A26" : "#3A3030"), 1);
      add(new THREE.Mesh(hill, mats.lit));
      v.box(-14, 21, -8, 14, 34, 8, "#4A4256", { ao: 0.1 }); v.box(-6, 34, -6, 6, 40, 6, "#4A4256");
      for (let s = 0; s < 5; s++) v.box(-15 + s * 1.2, 34 + s * 1.4, -9, 15 - s * 1.2, 35.4 + s * 1.4, 9, "#2A2432");
      for (const x of [-16, 16]) { v.box(x - 3, 21, -3, x + 3, 44, 3, "#3E3848"); for (let s = 0; s < 4; s++) v.box(x - 3.4 + s * 0.8, 44 + s * 2, -3.4 + s * 0.8, x + 3.4 - s * 0.8, 46 + s * 2, 3.4 - s * 0.8, "#2A2432"); }
      const win = new Vox(); for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) win.box(-12 + i * 4.4, 24 + j * 5, 8, -10 + i * 4.4, 27 + j * 5, 8.2, "#FFB04A");
      const wm = add(meshOf(win, mats.glow)); anims.push({ obj: wm, kind: "flicker", speed: 2.5 });
      break;
    }
    case "volcano": {
      const cone = columns(34, 34, 4, (i, j) => Math.max(0, 22 - Math.hypot(i - 16.5, j - 16.5) * 1.5) - (Math.hypot(i - 16.5, j - 16.5) < 3 ? 4 : 0), (_i, _j, y, top) => (top && y > 14 ? "#5A2A22" : shade("#2E2424", y * 0.012)), 2);
      const cm = add(new THREE.Mesh(cone, mats.lit)); cm.position.z = -30;
      const lava = new Vox(); lava.box(-12, 0, -12, 12, 1.2, 12, "#FF6A1E"); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; lava.box(Math.cos(a) * 14 - 1.4, -i * 6 - 6, Math.sin(a) * 14 - 1.4, Math.cos(a) * 14 + 1.4, -i * 6, Math.sin(a) * 14 + 1.4, "#FF8A2A"); }
      const lm = add(meshOf(lava, mats.glow)); lm.position.set(0, 76, -30); anims.push({ obj: lm, kind: "pulse", speed: 1.4, amp: 0.08 });
      break;
    }
    case "trainbridge": {
      for (let i = -6; i <= 6; i++) { v.box(i * 16 - 1, 0, -1, i * 16 + 1, 18, 1, "#5A5E66"); }
      v.box(-110, 18, -3, 110, 20, 3, "#6A6E76"); v.box(-110, 20, -2.4, 110, 20.4, -2.2, "#8A8A8A"); v.box(-110, 20, 2.2, 110, 20.4, 2.4, "#8A8A8A");
      const train = new Vox(), tg = new Vox();
      for (let c = 0; c < 5; c++) { const x0 = c * 15; train.box(x0, 0, -1.8, x0 + 14, 4.4, 1.8, c === 0 ? "#E8343A" : "#C8CCD8", { ao: 0.1 }); for (let k = 0; k < 6; k++) tg.box(x0 + 1 + k * 2.2, 1.8, 1.8, x0 + 2.6 + k * 2.2, 3.2, 1.86, "#FFE8A8"); }
      const tr = new THREE.Group(); tr.add(meshOf(train, mats.lit)); tr.add(meshOf(tg, mats.glow)); tr.position.y = 20.4; add(tr); anims.push({ obj: tr, kind: "slide", speed: 18, amp: 240, base: -150 });
      break;
    }
    case "pyramid": {
      for (let k = 0; k < 3; k++) { const x = (k - 1) * 46, S = k === 1 ? 26 : 18; for (let s = 0; s < 14; s++) { const f = S * (1 - s / 14); v.box(x - f, s * (S / 10), -f, x + f, (s + 1) * (S / 10), f, k === 1 ? "#E0BC80" : "#D8B47A", { ao: 0.06 }); } }
      v.box(-6, 0, 30, 6, 8, 44, "#D8B47A"); v.box(-4, 8, 38, 4, 14, 46, "#D8B47A"); g.box(-2, 11, 45.9, -0.8, 12, 46.1, "#3AE8FF"); g.box(0.8, 11, 45.9, 2, 12, 46.1, "#3AE8FF");
      break;
    }
    case "castle": {
      v.box(-22, 0, -12, 22, 16, 12, "#A8A090", { ao: 0.1 });
      for (let i = 0; i < 11; i++) v.box(-22 + i * 4, 16, 10, -20 + i * 4, 18, 12, "#A8A090");
      for (const x of [-24, 24]) { v.box(x - 5, 0, -5, x + 5, 30, 5, "#B0A898", { ao: 0.1 }); for (let s = 0; s < 5; s++) v.box(x - 5.4 + s * 1, 30 + s * 2.4, -5.4 + s * 1, x + 5.4 - s * 1, 32.4 + s * 2.4, 5.4 - s * 1, "#5A6A8A"); }
      v.box(-7, 16, -7, 7, 40, 7, "#B8B0A0"); for (let s = 0; s < 6; s++) v.box(-7.6 + s * 1.2, 40 + s * 2.6, -7.6 + s * 1.2, 7.6 - s * 1.2, 42.6 + s * 2.6, 7.6 - s * 1.2, "#5A6A8A");
      for (let i = 0; i < 4; i++) g.box(-5 + i * 3, 26, 7, -4 + i * 3, 29, 7.1, "#FFC86A");
      for (const x of [-24, 0, 24]) { const f = new Vox(); f.box(0, 0, -0.1, 5, 3, 0.1, w.backdrop.c); const fm = add(meshOf(f, mats.lit)); fm.position.set(x, x === 0 ? 58 : 43, 0); anims.push({ obj: fm, kind: "bob", speed: 2.4, amp: 0.25, phase: x }); v.box(x - 0.15, x === 0 ? 55 : 40, -0.15, x + 0.15, x === 0 ? 61 : 46, 0.15, "#5A4A3A"); }
      break;
    }
    case "earth": {
      const e = new Vox(), Rr = 9;
      for (let i = -Rr; i <= Rr; i++) for (let j = -Rr; j <= Rr; j++) for (let k = -Rr; k <= Rr; k++) {
        const d = Math.hypot(i, j, k); if (d > Rr || d < Rr - 1.6) continue;
        const land = Math.sin(i * 0.7 + k * 0.3) + Math.cos(j * 0.6 - k * 0.5) > 0.6;
        e.box(i - 0.5, j - 0.5, k - 0.5, i + 0.5, j + 0.5, k + 0.5, j > Rr - 2.5 || j < -Rr + 2.5 ? "#F4F8FC" : land ? "#4E9A3A" : "#2E6AD0", { ao: 0 });
      }
      const em = add(meshOf(e, mats.glow)); em.position.set(0, 95, -40); em.scale.setScalar(2.2); anims.push({ obj: em, kind: "spinY", speed: 0.05 });
      break;
    }
    case "spire": {
      for (let s = 0; s < 18; s++) { const f = 10 - s * 0.5, wob = Math.sin(s * 0.8) * 1.6; v.box(-f + wob, s * 5, -f, f + wob, s * 5 + 5.2, f, s % 2 ? "#6A2A5A" : "#8A3A6A", { ao: 0.08 }); }
      const vein = new Vox(); for (let s = 0; s < 16; s++) { const f = 10 - s * 0.5, wob = Math.sin(s * 0.8) * 1.6; vein.box(f + wob - 0.2, s * 5 + 1, -1, f + wob + 0.4, s * 5 + 3, 1, "#C84AFF"); vein.box(-f + wob - 0.4, s * 5 + 2, -1.4, -f + wob + 0.2, s * 5 + 3.6, 0.6, "#7CFF4F"); }
      vein.box(-3, 90, -3, 3, 96, 3, "#FF3A8A");
      const vm = add(meshOf(vein, mats.glow)); anims.push({ obj: vm, kind: "pulse", speed: 1.1, amp: 0.04 });
      break;
    }
  }
  if (!v.empty) add(meshOf(v, mats.lit));
  if (!g.empty) add(meshOf(g, mats.glow));
  void r;
}

/** the whole backdrop for a world */
export function buildBackdrop(w: World, night: boolean, mats: Mats, seed: number): Backdrop {
  const r = makeRng(seed);
  const group = new THREE.Group(), anims: Anim[] = [];
  const v = new Vox(), g = new Vox();
  near(v, g, r, w, night);
  far(v, g, r, w, night);
  if (!v.empty) { const m = new THREE.Mesh(v.geometry(), mats.lit); m.frustumCulled = false; m.receiveShadow = false; group.add(m); }
  if (!g.empty) { const m = new THREE.Mesh(g.geometry(), mats.glow); m.frustumCulled = false; group.add(m); }
  // the landmark sits out to the north-east, big
  const lg = new THREE.Group();
  landmark(w, r, mats, night, lg, anims);
  const la = 0.9, LR = w.landmark === "earth" ? 60 : w.landmark === "trainbridge" ? 92 : w.landmark === "volcano" || w.landmark === "pyramid" ? 150 : 104;
  lg.position.set(Math.sin(la) * LR, 0, -Math.cos(la) * LR); lg.rotation.y = -la;
  group.add(lg);
  const k = w.backdrop.kind;
  const water = k === "sea" ? { y: -0.6, color: "#2A5A8A", r0: 60, side: 1 } : k === "swamp" ? { y: -0.3, color: "#3A4A2A", r0: 50, side: 0 } : k === "forest" ? { y: -0.4, color: "#1E3A5A", r0: 70, side: 1 } : null;
  return { group, anims, water };
}

export function animate(anims: Anim[], t: number) {
  for (const a of anims) {
    const ph = a.phase ?? 0;
    switch (a.kind) {
      case "spinY": a.obj.rotation.y = t * a.speed + ph; break;
      case "spinZ": a.obj.rotation.z = t * a.speed + ph; break;
      case "spinX": a.obj.rotation.x = t * a.speed + ph; break;
      case "blink": a.obj.visible = Math.sin(t * a.speed * TAU + ph * TAU) > 0; break;
      case "flicker": a.obj.scale.y = 0.85 + Math.sin(t * a.speed + ph) * 0.1 + Math.sin(t * a.speed * 2.3 + ph) * 0.06; break;
      case "pulse": { const s = 1 + Math.sin(t * a.speed + ph) * (a.amp ?? 0.05); a.obj.scale.set(s, 1, s); break; }
      case "bob": a.obj.rotation.y = Math.sin(t * a.speed + ph) * (a.amp ?? 0.2); break;
      case "slide": { const span = a.amp ?? 200; a.obj.position.x = (a.base ?? 0) + ((t * a.speed) % (span + 120)) - 60; break; }
    }
  }
}
