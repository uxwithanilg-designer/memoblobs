// Blockshot Rivals — the fighters and their weapons, built from voxels. Every body is six parts (head, torso, two arms,
// two legs) with its pivot at the joint, so the rig can run, slide, aim, swing, flinch and fall them. Looks come from
// one kit shared by your agents and every rival crew: twenty-one kinds of headgear (sport helmets with visors, caps,
// beanies, headsets, ninja wraps, astronaut bubbles, samurai kabuto, wolf hoods, bandanas, tricorns, horned helms,
// robot heads, boonie hats, crowns, pumpkin heads, shark helmets, void hoods, goggles, knight visors, gas masks and
// mohawks), seven outfits (hoodies, tactical vests, jackets, armour, numbered jerseys, suits, long coats) and back gear
// (packs, jetpacks, katanas, radios, capes, tanks, fins). Guns and blades are detailed voxel models seen up close in
// first person, and the first-person arms wear each agent's sleeves and gloves.
import * as THREE from "three";
import { Vox } from "./vox";
import { mix, shade } from "./util";
import type { BladeId, GunId, Look } from "./gear";

export interface Joints { hipY: number; hipX: number; torsoH: number; shX: number; shY: number; armL: number; legL: number; headS: number }
export interface Parts { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; armL: THREE.BufferGeometry; armR: THREE.BufferGeometry; legL: THREE.BufferGeometry; legR: THREE.BufferGeometry; j: Joints }
export const PART_KEYS = ["head", "torso", "armL", "armR", "legL", "legR"] as const;
export type PartKey = (typeof PART_KEYS)[number];

const BASE: Joints = { hipY: 0.8, hipX: 0.17, torsoH: 0.72, shX: 0.46, shY: 0.66, armL: 0.7, legL: 0.8, headS: 0.56 };

// a 3×5 pixel font for jersey numbers
const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
function number(v: Vox, n: number, cx: number, cy: number, z: number, px: number, c: string, back: boolean) {
  const s = String(Math.max(0, Math.min(99, n)));
  const w = s.length * 4 * px - px;
  for (let d = 0; d < s.length; d++) {
    const g = DIGITS[Number(s[d])];
    for (let i = 0; i < 15; i++) if (g[i] === "1") {
      const gx = i % 3, gy = Math.floor(i / 3);
      const x = cx - w / 2 + (d * 4 + gx) * px, y = cy + (4 - gy) * px;
      v.box(back ? -x - px : x, y, z - 0.01, back ? -x : x + px, y + px, z + 0.012, c, { ao: 0 });
    }
  }
}

function eyes(v: Vox, s: number, eye: string, skin: string) {
  const z = s / 2 + 0.005, ey = s * 0.48;
  for (const sx of [-1, 1]) {
    v.box(sx * s * 0.15 - s * 0.075, ey, z - 0.01, sx * s * 0.15 + s * 0.075, ey + s * 0.17, z + 0.02, "#FFFFFF", { ao: 0 });
    v.box(sx * s * 0.15 - s * (sx > 0 ? 0.075 : 0.0), ey, z, sx * s * 0.15 + s * (sx > 0 ? 0.0 : 0.075), ey + s * 0.17, z + 0.028, eye, { ao: 0 });
    v.box(sx * s * 0.15 - s * 0.1, ey + s * 0.22, z - 0.01, sx * s * 0.15 + s * 0.1, ey + s * 0.26, z + 0.02, shade(skin, -0.45), { ao: 0 });
  }
  v.box(-s * 0.04, ey - s * 0.08, z - 0.01, s * 0.04, ey + s * 0.02, z + 0.03, shade(skin, -0.12), { ao: 0 });
  v.box(-s * 0.13, s * 0.2, z - 0.01, s * 0.13, s * 0.25, z + 0.02, "#6A2A2A", { ao: 0 });
  v.box(s * 0.13, s * 0.25, z - 0.01, s * 0.17, s * 0.29, z + 0.02, "#6A2A2A", { ao: 0 });
}

function head(L: Look): THREE.BufferGeometry {
  const v = new Vox(), s = 0.56, h = s / 2, c = L.headC, c2 = L.headC2;
  if (L.head === "robot") {
    v.box(-h - 0.02, 0, -h - 0.02, h + 0.02, s + 0.04, h + 0.02, L.skin, { ao: 0.1 });
    v.box(-0.09, -0.06, -0.09, 0.09, 0.02, 0.09, "#5A6A7A");
    v.box(-h + 0.04, s * 0.38, h, h - 0.04, s * 0.76, h + 0.06, "#1E2430");
    for (const sx of [-1, 1]) v.box(sx * 0.13 - 0.08, s * 0.5, h + 0.05, sx * 0.13 + 0.08, s * 0.64, h + 0.08, L.eye, { ao: 0 });
    v.box(-0.14, s * 0.16, h + 0.01, 0.14, s * 0.24, h + 0.05, c, { ao: 0 });
    for (const sx of [-1, 1]) { v.box(sx * (h + 0.02), s * 0.3, -0.12, sx * (h + 0.1), s * 0.62, 0.12, c); v.box(sx * (h + 0.06), s * 0.4, -0.05, sx * (h + 0.12), s * 0.52, 0.05, L.accent, { ao: 0 }); }
    v.box(-0.03, s + 0.04, -0.03, 0.03, s + 0.26, 0.03, "#8A98AC"); v.box(-0.06, s + 0.26, -0.06, 0.06, s + 0.36, 0.06, L.accent, { ao: 0 });
    return v.geometry();
  }
  if (L.head === "pumpkin") {
    v.box(-h - 0.06, -0.02, -h - 0.06, h + 0.06, s + 0.06, h + 0.06, "#E8742A", { ao: 0.12 });
    for (let i = 0; i < 4; i++) v.box(-h - 0.07 + i * 0.18, -0.02, -h - 0.07, -h - 0.02 + i * 0.18, s + 0.06, h + 0.07, "#D8642A", { ao: 0, skip: "py ny" });
    v.box(-0.04, s + 0.06, -0.04, 0.04, s + 0.2, 0.04, "#3A6A2A");
    for (const sx of [-1, 1]) v.box(sx * 0.14 - 0.07, s * 0.5, h + 0.05, sx * 0.14 + 0.07, s * 0.68, h + 0.08, "#FFD23F", { ao: 0 });
    v.box(-0.18, s * 0.2, h + 0.05, 0.18, s * 0.3, h + 0.08, "#FFD23F", { ao: 0 }); v.box(-0.04, s * 0.3, h + 0.05, 0.04, s * 0.36, h + 0.08, "#FFD23F", { ao: 0 });
    return v.geometry();
  }
  v.box(-h, 0, -h, h, s, h, L.skin, { ao: 0.1 });
  v.box(-0.08, -0.06, -0.08, 0.08, 0.02, 0.08, L.skin);
  const masked = L.head === "ninja" || L.head === "gasmask" || L.head === "astro" || L.head === "knight" || L.head === "void";
  if (!masked) eyes(v, s, L.eye, L.skin);
  v.box(-h - 0.05, s * 0.36, -0.06, -h, s * 0.56, 0.06, shade(L.skin, -0.06));
  v.box(h, s * 0.36, -0.06, h + 0.05, s * 0.56, 0.06, shade(L.skin, -0.06));
  const hc = L.hair, hd = shade(hc, -0.2);
  const capped = L.head !== "none" && L.head !== "bandana" && L.head !== "headset" && L.head !== "goggles";
  if (!capped || L.hairStyle === "ponytail" || L.hairStyle === "braids") switch (L.hairStyle) {
    case "short": v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s + 0.06, h + 0.02, hc); v.box(-h - 0.03, s * 0.42, -h - 0.03, h + 0.03, s * 0.86, -h + 0.14, hd); break;
    case "buzz": v.box(-h - 0.01, s * 0.86, -h - 0.01, h + 0.01, s + 0.02, h + 0.01, hc); break;
    case "spiky": v.box(-h - 0.02, s * 0.78, -h - 0.02, h + 0.02, s + 0.03, h + 0.02, hc); for (let i = 0; i < 6; i++) { const x = -h + 0.06 + (i % 3) * 0.17, zz = i < 3 ? 0.06 : -0.16; v.box(x, s, zz - 0.07, x + 0.12, s + 0.2, zz + 0.07, i % 2 ? hc : shade(hc, 0.12)); } break;
    case "ponytail": if (!capped) v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s + 0.05, h + 0.02, hc); v.box(-0.09, s * 0.05, -h - 0.22, 0.09, s * 0.78, -h - 0.03, hc); break;
    case "mop": v.box(-h - 0.04, s * 0.72, -h - 0.04, h + 0.04, s + 0.08, h + 0.04, hc); v.box(-h - 0.04, s * 0.66, h - 0.02, h + 0.04, s * 0.8, h + 0.06, shade(hc, 0.08)); break;
    case "bob": v.box(-h - 0.03, s * 0.8, -h - 0.03, h + 0.03, s + 0.05, h + 0.03, hc); v.box(-h - 0.05, s * 0.2, -h - 0.04, -h + 0.05, s * 0.85, h - 0.04, hc); v.box(h - 0.05, s * 0.2, -h - 0.04, h + 0.05, s * 0.85, h - 0.04, hc); break;
    case "braids": if (!capped) v.box(-h - 0.03, s * 0.8, -h - 0.03, h + 0.03, s + 0.05, h + 0.03, hc); for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) v.box(sx * h - 0.06, s * 0.6 - i * 0.14, -0.06 - 0.02 * i, sx * h + 0.06, s * 0.74 - i * 0.14, 0.06 - 0.02 * i, i % 2 ? hc : hd); break;
    case "curly": for (let i = 0; i < 9; i++) { const x = -h + (i % 3) * (s / 3), z = -h + Math.floor(i / 3) * (s / 3); v.box(x - 0.03, s * 0.82, z - 0.03, x + s / 3 + 0.03, s + 0.1 + (i % 2) * 0.04, z + s / 3 + 0.03, i % 2 ? hc : hd); } break;
    case "mohawk": v.box(-0.07, s * 0.8, -h - 0.04, 0.07, s + 0.24, h - 0.04, hc); v.box(-0.07, s + 0.24, -h, 0.07, s + 0.32, h - 0.14, shade(hc, 0.15)); break;
    default: break;
  }
  switch (L.head) {
    case "visor": v.box(-h - 0.05, s * 0.58, -h - 0.05, h + 0.05, s + 0.1, h + 0.05, c); v.box(-h - 0.06, s * 0.2, -h - 0.05, -h + 0.03, s * 0.7, h - 0.06, c); v.box(h - 0.03, s * 0.2, -h - 0.05, h + 0.06, s * 0.7, h - 0.06, c); v.box(-h - 0.02, s * 0.44, h - 0.02, h + 0.02, s * 0.72, h + 0.07, c2, { ao: 0 }); v.box(-0.05, s + 0.1, -h, 0.05, s + 0.14, h - 0.06, shade(c, 0.2)); break;
    case "cap": v.box(-h - 0.03, s * 0.78, -h - 0.03, h + 0.03, s + 0.08, h + 0.03, c); v.box(-h + 0.02, s * 0.76, h, h - 0.02, s * 0.83, h + 0.24, c2); v.box(-0.06, s * 0.88, h + 0.02, 0.06, s * 0.98, h + 0.04, L.accent, { ao: 0 }); break;
    case "beanie": v.box(-h - 0.04, s * 0.66, -h - 0.04, h + 0.04, s + 0.1, h + 0.04, c); v.box(-h - 0.05, s * 0.64, -h - 0.05, h + 0.05, s * 0.78, h + 0.05, c2); v.box(-0.08, s + 0.1, -0.08, 0.08, s + 0.22, 0.08, c2); break;
    case "headset": v.box(-h + 0.04, s + 0.02, -0.05, h - 0.04, s + 0.08, 0.05, "#2A2A34"); for (const sx of [-1, 1]) { v.box(sx * (h + 0.0), s * 0.3, -0.12, sx * (h + 0.1), s * 0.7, 0.12, c); v.box(sx * (h + 0.09), s * 0.38, -0.07, sx * (h + 0.12), s * 0.62, 0.07, c2, { ao: 0 }); } v.rotated(h, s * 0.4, 0, 0, 0.5, 0, () => v.box(h - 0.02, s * 0.36, 0.1, h + 0.02, s * 0.42, h + 0.12, "#3A3A44")); v.box(h - 0.1, s * 0.3, h + 0.06, h - 0.02, s * 0.38, h + 0.1, c2, { ao: 0 }); break;
    case "ninja": v.box(-h - 0.04, -0.04, -h - 0.04, h + 0.04, s + 0.06, h + 0.04, c, { skip: "pz" }); v.box(-h - 0.04, -0.04, h, h + 0.04, s * 0.44, h + 0.04, c); v.box(-h - 0.04, s * 0.68, h, h + 0.04, s + 0.06, h + 0.04, c); for (const sx of [-1, 1]) { v.box(sx * 0.15 - 0.07, s * 0.5, h + 0.03, sx * 0.15 + 0.07, s * 0.62, h + 0.05, "#FFFFFF", { ao: 0 }); v.box(sx * 0.15 - 0.03, s * 0.5, h + 0.04, sx * 0.15 + 0.03, s * 0.62, h + 0.06, L.eye, { ao: 0 }); } v.box(-h - 0.05, s * 0.72, -h - 0.05, h + 0.05, s * 0.8, h + 0.05, c2); v.box(-0.06, s * 0.6, -h - 0.3, 0.06, s * 0.78, -h - 0.04, c2); break;
    case "astro": v.box(-h - 0.12, -0.08, -h - 0.12, h + 0.12, s + 0.14, h + 0.12, c, { skip: "pz" }); v.box(-h - 0.12, -0.08, h + 0.1, h + 0.12, s * 0.12, h + 0.14, c); v.box(-h - 0.12, s * 0.92, h + 0.1, h + 0.12, s + 0.14, h + 0.14, c); v.box(-h - 0.06, s * 0.12, h + 0.11, h + 0.06, s * 0.92, h + 0.13, "#3A6AA8", { ao: 0 }); v.box(-h + 0.02, s * 0.6, h + 0.12, -h + 0.14, s * 0.84, h + 0.135, "#BFE8FF", { ao: 0 }); v.box(h + 0.12, s * 0.5, -0.05, h + 0.2, s + 0.3, 0.05, c2); break;
    case "samurai": v.box(-h - 0.06, s * 0.7, -h - 0.06, h + 0.06, s + 0.1, h + 0.06, c); for (const sx of [-1, 1]) { v.box(sx * (h + 0.02) - 0.06, s * 0.2, -h - 0.06, sx * (h + 0.02) + 0.06, s * 0.76, h - 0.1, c); v.rotated(sx * h, s * 0.7, 0, 0, 0, sx * 0.5, () => v.box(sx * h, s * 0.68, -h, sx * (h + 0.2), s * 0.76, h - 0.06, shade(c, -0.15))); } v.box(-h - 0.06, s * 0.2, -h - 0.08, h + 0.06, s * 0.76, -h + 0.04, c); for (const sx of [-1, 1]) v.rotated(0, s + 0.1, h, 0, 0, sx * 0.6, () => v.box(-0.03, s + 0.06, h - 0.02, 0.03, s + 0.4, h + 0.04, c2, { ao: 0 })); v.box(-0.06, s * 0.98, h + 0.02, 0.06, s + 0.12, h + 0.08, c2, { ao: 0 }); break;
    case "wolf": v.box(-h - 0.06, s * 0.1, -h - 0.08, h + 0.06, s + 0.12, -h + 0.1, c); v.box(-h - 0.06, s * 0.1, -h - 0.08, -h + 0.04, s + 0.12, h + 0.02, c); v.box(h - 0.04, s * 0.1, -h - 0.08, h + 0.06, s + 0.12, h + 0.02, c); v.box(-h - 0.06, s * 0.82, -h - 0.08, h + 0.06, s + 0.12, h + 0.12, c); for (const sx of [-1, 1]) { v.box(sx * 0.2 - 0.09, s + 0.12, -0.08, sx * 0.2 + 0.09, s + 0.32, 0.08, c); v.box(sx * 0.2 - 0.04, s + 0.12, 0.08, sx * 0.2 + 0.04, s + 0.26, 0.09, c2, { ao: 0 }); } v.box(-h - 0.07, s * 0.08, h - 0.02, h + 0.07, s * 0.2, h + 0.06, c2); break;
    case "bandana": v.box(-h - 0.02, s * 0.08, h - 0.04, h + 0.02, s * 0.38, h + 0.05, c); v.box(-h - 0.03, s * 0.08, -h - 0.02, h + 0.03, s * 0.38, h - 0.04, c); v.box(-0.12, -0.08, h - 0.02, 0.12, s * 0.1, h + 0.04, c); v.box(-h - 0.03, s * 0.8, -h - 0.03, h + 0.03, s + 0.05, h + 0.03, c2); break;
    case "tricorn": v.box(-h - 0.16, s * 0.84, -h - 0.12, h + 0.16, s * 0.94, h + 0.12, c); v.box(-h + 0.02, s * 0.94, -h + 0.02, h - 0.02, s + 0.18, h - 0.02, c); for (const sx of [-1, 1]) v.box(sx * (h + 0.04) - 0.08, s * 0.94, -h - 0.1, sx * (h + 0.04) + 0.08, s + 0.08, h + 0.1, c); v.box(-h - 0.16, s * 0.9, h + 0.1, h + 0.16, s * 0.94, h + 0.14, c2, { ao: 0 }); v.box(-0.05, s + 0.06, h + 0.12, 0.05, s + 0.14, h + 0.15, "#F4F4F4", { ao: 0 }); break;
    case "horns": v.box(-h - 0.05, s * 0.66, -h - 0.05, h + 0.05, s + 0.12, h + 0.05, c); v.box(-h - 0.06, s * 0.2, -h - 0.05, -h + 0.03, s * 0.7, h - 0.06, c); v.box(h - 0.03, s * 0.2, -h - 0.05, h + 0.06, s * 0.7, h - 0.06, c); v.box(-0.04, s * 0.3, h + 0.02, 0.04, s * 0.7, h + 0.08, shade(c, 0.1)); for (const sx of [-1, 1]) { v.box(sx * (h + 0.05), s * 0.84, -0.07, sx * (h + 0.22), s * 0.98, 0.07, c2); v.box(sx * (h + 0.16), s * 0.98, -0.06, sx * (h + 0.26), s + 0.3, 0.06, c2); v.box(sx * (h + 0.18), s + 0.3, -0.04, sx * (h + 0.24), s + 0.42, 0.04, shade(c2, 0.2)); } break;
    case "boonie": v.box(-h - 0.03, s * 0.78, -h - 0.03, h + 0.03, s + 0.1, h + 0.03, c); v.box(-h - 0.2, s * 0.76, -h - 0.2, h + 0.2, s * 0.84, h + 0.2, shade(c, -0.08)); v.box(-h - 0.04, s * 0.86, -h - 0.04, h + 0.04, s * 0.92, h + 0.04, c2); break;
    case "crown": v.box(-h - 0.02, s * 0.84, -h - 0.02, h + 0.02, s + 0.02, h + 0.02, L.hair); v.box(-h - 0.03, s + 0.0, -h - 0.03, h + 0.03, s + 0.12, h + 0.03, c); for (let i = 0; i < 4; i++) for (const zz of [-h - 0.03, h - 0.07]) v.box(-h - 0.03 + i * 0.19, s + 0.12, zz, -h + 0.07 + i * 0.19, s + 0.26, zz + 0.1, c); v.box(-0.05, s + 0.04, h + 0.02, 0.05, s + 0.1, h + 0.05, c2, { ao: 0 }); break;
    case "shark": v.box(-h - 0.05, s * 0.6, -h - 0.05, h + 0.05, s + 0.1, h + 0.05, c); v.box(-h - 0.06, s * 0.2, -h - 0.05, -h + 0.03, s * 0.7, h - 0.06, c); v.box(h - 0.03, s * 0.2, -h - 0.05, h + 0.06, s * 0.7, h - 0.06, c); v.box(-0.05, s + 0.1, -h + 0.04, 0.05, s + 0.42, -0.02, c); v.box(-0.05, s + 0.1, -0.02, 0.05, s + 0.26, 0.12, c); for (let i = 0; i < 5; i++) v.box(-h + 0.04 + i * 0.1, s * 0.56, h + 0.03, -h + 0.08 + i * 0.1, s * 0.62, h + 0.07, "#F4F4F4", { ao: 0 }); v.box(-h - 0.02, s * 0.58, h - 0.02, h + 0.02, s * 0.6, h + 0.05, c2); break;
    case "void": v.box(-h - 0.06, s * 0.1, -h - 0.08, h + 0.06, s + 0.14, -h + 0.1, c); v.box(-h - 0.06, s * 0.1, -h - 0.08, -h + 0.04, s + 0.14, h + 0.04, c); v.box(h - 0.04, s * 0.1, -h - 0.08, h + 0.06, s + 0.14, h + 0.04, c); v.box(-h - 0.06, s * 0.86, -h - 0.08, h + 0.06, s + 0.14, h + 0.08, c); v.box(-h + 0.02, s * 0.12, h - 0.01, h - 0.02, s * 0.84, h + 0.03, "#140E1E"); for (const sx of [-1, 1]) v.box(sx * 0.13 - 0.06, s * 0.5, h + 0.03, sx * 0.13 + 0.06, s * 0.58, h + 0.05, c2, { ao: 0 }); break;
    case "goggles": v.box(-h - 0.03, s * 0.66, -h - 0.03, h + 0.03, s * 0.76, h + 0.03, "#2E2E36"); for (const sx of [-1, 1]) { v.box(sx * 0.13 - 0.11, s * 0.62, h + 0.02, sx * 0.13 + 0.11, s * 0.84, h + 0.07, c); v.box(sx * 0.13 - 0.07, s * 0.66, h + 0.06, sx * 0.13 + 0.07, s * 0.8, h + 0.08, c2, { ao: 0 }); } break;
    case "knight": v.box(-h - 0.06, -0.04, -h - 0.06, h + 0.06, s + 0.1, h + 0.06, c, { skip: "pz" }); v.box(-h - 0.06, -0.04, h + 0.02, h + 0.06, s * 0.36, h + 0.06, c); v.box(-h - 0.06, s * 0.66, h + 0.02, h + 0.06, s + 0.1, h + 0.06, c); v.box(-h - 0.06, s * 0.36, h + 0.02, -h + 0.06, s * 0.66, h + 0.06, c); v.box(h - 0.06, s * 0.36, h + 0.02, h + 0.06, s * 0.66, h + 0.06, c); v.box(-h, s * 0.4, h + 0.0, h, s * 0.62, h + 0.03, "#1A1A22"); v.box(-0.03, s * 0.36, h + 0.02, 0.03, s * 0.66, h + 0.06, c); v.box(-0.04, s + 0.1, -h + 0.02, 0.04, s + 0.3, h - 0.02, c2); break;
    case "gasmask": v.box(-h - 0.05, s * 0.7, -h - 0.08, h + 0.05, s + 0.1, h + 0.04, c); v.box(-h - 0.05, s * 0.0, -h - 0.08, -h + 0.04, s + 0.1, h - 0.02, c); v.box(h - 0.04, s * 0.0, -h - 0.08, h + 0.05, s + 0.1, h - 0.02, c); v.box(-h + 0.02, s * 0.06, h - 0.02, h - 0.02, s * 0.72, h + 0.06, "#3A3E46"); for (const sx of [-1, 1]) v.box(sx * 0.13 - 0.08, s * 0.46, h + 0.05, sx * 0.13 + 0.08, s * 0.64, h + 0.08, c2, { ao: 0 }); v.box(-0.1, s * 0.04, h + 0.04, 0.1, s * 0.3, h + 0.2, "#2A2E36"); v.box(-0.07, s * 0.08, h + 0.2, 0.07, s * 0.26, h + 0.24, c2, { ao: 0 }); break;
    default: break;
  }
  return v.geometry();
}

function torso(L: Look, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), w = j.shX - 0.12 + (L.big ? 0.04 : 0), H = j.torsoH, d = 0.19 * (L.big ?? 1);
  const c = L.topC, c2 = L.topC2;
  v.box(-w, 0, -d, w, H, d, c, { ao: 0.12 });
  switch (L.top) {
    case "hoodie": v.box(-w * 0.7, H - 0.12, -d - 0.12, w * 0.7, H + 0.04, -d + 0.02, shade(c, -0.1)); v.box(-w * 0.6, 0.12, d, w * 0.6, 0.32, d + 0.04, shade(c, -0.12)); for (const sx of [-1, 1]) v.box(sx * 0.08 - 0.015, H - 0.32, d, sx * 0.08 + 0.015, H - 0.06, d + 0.04, c2, { ao: 0 }); break;
    case "vest": v.box(-w - 0.03, 0.12, -d - 0.04, w + 0.03, H - 0.04, d + 0.04, c2); for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) v.box(sx * (w * 0.5) - 0.09, 0.16 + i * 0.2, d + 0.03, sx * (w * 0.5) + 0.09, 0.32 + i * 0.2, d + 0.09, shade(c2, -0.15)); v.box(-0.06, H - 0.3, d + 0.03, 0.06, H - 0.1, d + 0.07, L.accent, { ao: 0 }); break;
    case "jacket": v.box(-w - 0.02, 0.06, d - 0.01, -w * 0.25, H - 0.02, d + 0.03, c2); v.box(w * 0.25, 0.06, d - 0.01, w + 0.02, H - 0.02, d + 0.03, c2); v.box(-w - 0.02, 0.06, -d - 0.03, w + 0.02, H - 0.02, -d + 0.01, c2); v.box(-w * 0.6, H - 0.06, -d - 0.04, w * 0.6, H + 0.06, d + 0.04, shade(c2, -0.12)); break;
    case "armor": v.box(-w - 0.03, 0.14, -d - 0.04, w + 0.03, H - 0.06, d + 0.05, c2); v.box(-w * 0.7, 0.3, d + 0.04, w * 0.7, H - 0.12, d + 0.08, shade(c2, 0.12)); v.box(-0.05, 0.36, d + 0.07, 0.05, H - 0.18, d + 0.1, L.accent, { ao: 0 }); break;
    case "jersey": v.box(-w - 0.01, H - 0.1, -d - 0.01, w + 0.01, H, d + 0.01, c2); v.box(-w - 0.01, 0.06, -d - 0.01, w + 0.01, 0.12, d + 0.01, c2); number(v, L.num ?? 7, 0, 0.22, -d, 0.05, c2, true); number(v, L.num ?? 7, w * 0.45, 0.38, d + 0.012, 0.025, c2, false); break;
    case "suit": v.box(-w - 0.01, 0.06, -d - 0.01, w + 0.01, 0.14, d + 0.01, c2); v.box(-0.1, H * 0.5, d, 0.1, H * 0.5 + 0.2, d + 0.03, c2, { ao: 0 }); v.box(-w - 0.01, H * 0.62, -d - 0.01, w + 0.01, H * 0.68, d + 0.01, c2); break;
    case "coat": v.box(-w - 0.03, -0.5, -d - 0.03, w + 0.03, H, d - 0.04, c); v.box(-w - 0.03, -0.5, d - 0.06, -0.04, H, d + 0.03, c); v.box(0.04, -0.5, d - 0.06, w + 0.03, H, d + 0.03, c); v.box(-w * 0.7, H - 0.06, -d - 0.05, w * 0.7, H + 0.08, d + 0.05, c2); v.box(-w - 0.04, 0.0, -d - 0.04, w + 0.04, 0.08, d + 0.04, "#3A2A22"); break;
  }
  if (L.top !== "coat" && L.top !== "suit" && L.top !== "jersey") { v.box(-w - 0.01, 0, -d - 0.01, w + 0.01, 0.08, d + 0.01, "#2A2A30"); v.box(-0.06, 0.01, d, 0.06, 0.07, d + 0.025, "#D8C060", { ao: 0 }); }
  const e = L.backC;
  switch (L.back) {
    case "pack": v.box(-w * 0.7, 0.12, -d - 0.22, w * 0.7, H - 0.06, -d, e); v.box(-w * 0.6, 0.16, -d - 0.26, w * 0.6, 0.36, -d - 0.2, shade(e, -0.15)); for (const sx of [-1, 1]) v.box(sx * w * 0.45 - 0.04, H - 0.2, -d - 0.02, sx * w * 0.45 + 0.04, H, d + 0.02, shade(e, -0.3)); break;
    case "jetpack": for (const sx of [-1, 1]) { v.box(sx * 0.14 - 0.12, 0.0, -d - 0.32, sx * 0.14 + 0.12, H, -d - 0.02, e); v.box(sx * 0.14 - 0.08, -0.12, -d - 0.28, sx * 0.14 + 0.08, 0.0, -d - 0.06, "#3A3A44"); v.box(sx * 0.14 - 0.12, H - 0.08, -d - 0.32, sx * 0.14 + 0.12, H, -d - 0.02, L.accent, { ao: 0 }); } break;
    case "katana": v.rotated(0, H * 0.5, -d, 0, 0, 0.75, () => { v.box(-0.035, -0.32, -d - 0.1, 0.035, H + 0.4, -d - 0.04, "#1A1A22"); v.box(-0.06, H + 0.4, -d - 0.12, 0.06, H + 0.46, -d - 0.02, "#B8843A"); v.box(-0.03, H + 0.46, -d - 0.1, 0.03, H + 0.7, -d - 0.04, e); }); break;
    case "antenna": v.box(-w * 0.6, 0.12, -d - 0.18, w * 0.6, H - 0.08, -d, "#4A5260"); v.box(w * 0.3, H - 0.1, -d - 0.12, w * 0.36, H + 0.5, -d - 0.06, "#8A98AC"); v.box(w * 0.26, H + 0.5, -d - 0.14, w * 0.4, H + 0.58, -d - 0.04, L.accent, { ao: 0 }); break;
    case "cape": v.box(-w - 0.02, -0.6, -d - 0.08, w + 0.02, H, -d - 0.02, e); v.box(-w - 0.03, -0.62, -d - 0.09, w + 0.03, -0.56, -d - 0.01, L.accent, { ao: 0 }); break;
    case "tank": v.box(-0.13, 0.04, -d - 0.3, 0.13, H + 0.08, -d - 0.02, e); v.box(-0.06, H + 0.08, -d - 0.22, 0.06, H + 0.16, -d - 0.1, "#3A3A44"); v.box(-0.14, 0.3, -d - 0.31, 0.14, 0.38, -d - 0.01, "#F4F4F4", { ao: 0 }); break;
    case "fins": v.box(-0.05, 0.2, -d - 0.42, 0.05, H + 0.2, -d, e); break;
    default: break;
  }
  return v.geometry();
}

function arm(L: Look, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), a = 0.12 * (L.big ?? 1), len = j.armL;
  const sleeve = L.top === "vest" ? L.skin : L.topC;
  v.box(-a, -len * 0.55, -a, a, 0.04, a, L.top === "vest" ? L.topC : sleeve, { ao: 0.08 });
  v.box(-a - 0.005, -len * 0.55, -a - 0.005, a + 0.005, -len * 0.49, a + 0.005, L.topC2, { ao: 0 });
  const lower = L.head === "robot" || L.head === "knight" || L.top === "suit" || L.top === "armor" ? shade(L.topC, -0.1) : L.top === "hoodie" || L.top === "coat" || L.top === "jacket" ? L.topC : L.skin;
  v.box(-a + 0.01, -len * 0.86, -a + 0.01, a - 0.01, -len * 0.55, a - 0.01, lower);
  v.box(-a, -len, -a, a, -len * 0.86, a, L.glove);
  if (L.top === "armor" || L.head === "knight" || L.head === "horns") v.box(-a - 0.05, -0.08, -a - 0.05, a + 0.05, 0.12, a + 0.05, L.topC2);
  if (side < 0 && (L.top === "jersey" || L.top === "hoodie")) v.box(-a - 0.01, -len * 0.36, -a - 0.01, a + 0.01, -len * 0.28, a + 0.01, L.accent, { ao: 0 });
  return v.geometry();
}
function leg(L: Look, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), a = 0.15 * (L.big ?? 1), len = j.legL;
  v.box(-a, -len + 0.14, -a, a, 0, a, L.pants, { ao: 0.12 });
  if (L.top === "vest" || L.top === "armor") v.box(-a - 0.02, -len * 0.56, a - 0.02, a + 0.02, -len * 0.4, a + 0.05, shade(L.topC2, -0.1));
  else v.box(-a + 0.02, -len + 0.32, a - 0.01, a - 0.02, -len + 0.4, a + 0.02, shade(L.pants, -0.15));
  v.box(-a - 0.01, -len, -a - 0.02, a + 0.01, -len + 0.16, a + 0.08, L.shoes);
  v.box(-a - 0.015, -len, a - 0.02, a + 0.015, -len + 0.05, a + 0.09, "#F4F4F4");
  return v.geometry();
}
/** the six parts of a fighter in a look */
export function fighterParts(L: Look): Parts {
  const j = { ...BASE };
  if (L.big) { j.hipY *= L.big; j.torsoH *= L.big; j.shX *= L.big; j.legL *= L.big; j.armL *= L.big; }
  return { head: head(L), torso: torso(L, j), armL: arm(L, j, -1), armR: arm(L, j, 1), legL: leg(L, j), legR: leg(L, j), j };
}

// ------------------------------------------------------------------ guns (grip at the origin, barrel along +z)
export function gunGeo(id: GunId, color: string): THREE.BufferGeometry {
  const v = new Vox(), m = "#3A3A44", m2 = "#24242C", m3 = "#55555F", wood = "#8A5A32", wood2 = "#6A4426";
  const barrel = (len: number, r: number, y = 0, c = m2, z0 = 0.1) => v.box(-r, y - r, z0, r, y + r, z0 + len, c);
  const sight = (z: number, y: number) => { v.box(-0.012, y, z - 0.02, 0.012, y + 0.035, z + 0.02, m2); };
  switch (id) {
    case "pistol":
      v.box(-0.04, -0.03, -0.08, 0.04, 0.06, 0.24, m3); v.box(-0.041, 0.0, -0.06, 0.041, 0.055, 0.22, m2);
      v.box(-0.035, -0.2, -0.08, 0.035, -0.02, 0.02, m); v.box(-0.03, -0.12, 0.02, 0.03, -0.06, 0.06, m2);
      barrel(0.04, 0.018, 0.025, m2, 0.24); sight(0.2, 0.06); sight(-0.05, 0.06); v.box(-0.01, 0.062, 0.19, 0.01, 0.072, 0.21, color, { ao: 0 });
      break;
    case "cannon":
      v.box(-0.035, -0.22, -0.1, 0.035, -0.02, 0.0, wood); v.box(-0.04, -0.03, -0.08, 0.04, 0.07, 0.1, m3);
      v.box(-0.065, -0.04, 0.06, 0.065, 0.08, 0.2, m); for (let i = 0; i < 3; i++) v.box(-0.066, -0.02 + i * 0.03, 0.08, 0.066, -0.005 + i * 0.03, 0.18, m2);
      barrel(0.3, 0.026, 0.03, m3, 0.2); v.box(-0.035, 0.04, 0.2, 0.035, 0.07, 0.48, m3); sight(0.46, 0.07); v.box(-0.03, -0.12, 0.0, 0.03, -0.06, 0.06, m2);
      v.box(-0.012, 0.072, 0.44, 0.012, 0.085, 0.47, color, { ao: 0 });
      break;
    case "zip":
      v.box(-0.05, -0.05, -0.18, 0.05, 0.07, 0.3, m); v.box(-0.04, -0.3, 0.06, 0.04, -0.05, 0.14, m2); v.box(-0.035, -0.2, -0.16, 0.035, -0.04, -0.06, m2);
      v.box(-0.03, -0.02, -0.42, 0.03, 0.04, -0.18, m3); v.box(-0.04, -0.06, -0.44, 0.04, 0.06, -0.4, m2);
      barrel(0.16, 0.025, 0.01, m2, 0.3); for (let i = 0; i < 3; i++) v.box(-0.052, 0.0, 0.0 + i * 0.08, 0.052, 0.04, 0.03 + i * 0.08, m2);
      v.box(-0.03, 0.07, -0.08, 0.03, 0.1, 0.12, color, { ao: 0 });
      break;
    case "twins":
      v.box(-0.045, -0.04, -0.08, 0.045, 0.06, 0.24, m); v.box(-0.04, -0.22, -0.04, 0.04, -0.04, 0.06, m2); v.box(-0.035, -0.3, -0.02, 0.035, -0.22, 0.04, color, { ao: 0 });
      barrel(0.08, 0.022, 0.01, m2, 0.24); v.box(-0.03, 0.06, 0.0, 0.03, 0.08, 0.2, color, { ao: 0 });
      break;
    case "boom":
      v.box(-0.06, -0.06, -0.42, 0.06, 0.06, 0.12, wood); v.box(-0.065, -0.08, -0.24, 0.065, 0.065, -0.02, wood2);
      for (const x of [-0.035, 0.035]) v.box(x - 0.032, -0.03, 0.12, x + 0.032, 0.045, 0.78, m2);
      v.box(-0.07, -0.09, 0.28, 0.07, -0.03, 0.56, wood); v.box(-0.06, 0.045, 0.6, 0.06, 0.06, 0.76, m);
      v.box(-0.03, -0.16, -0.06, 0.03, -0.06, 0.02, m2); sight(0.74, 0.06);
      break;
    case "drum":
      v.box(-0.065, -0.07, -0.36, 0.065, 0.07, 0.3, m); v.box(-0.04, -0.22, -0.16, 0.04, -0.06, -0.06, m2);
      v.box(-0.12, -0.32, 0.02, 0.12, -0.06, 0.24, "#C83A2A"); for (let i = 0; i < 3; i++) v.box(-0.122, -0.28 + i * 0.08, 0.04, 0.122, -0.26 + i * 0.08, 0.22, "#8A2A1E");
      barrel(0.36, 0.04, 0.0, m2, 0.3); v.box(-0.05, -0.05, 0.6, 0.05, 0.05, 0.68, m3); v.box(-0.05, 0.07, -0.08, 0.05, 0.12, 0.2, m2); v.box(-0.02, 0.12, 0.06, 0.02, 0.15, 0.1, color, { ao: 0 });
      break;
    case "ar": case "burst": case "pulse":
      v.box(-0.055, -0.065, -0.2, 0.055, 0.07, 0.38, id === "pulse" ? "#2A2A3A" : m); v.box(-0.045, -0.3, 0.08, 0.045, -0.06, 0.2, id === "pulse" ? color : m2); v.rotated(0, -0.2, 0.14, 0, 0.25, 0, () => v.box(-0.04, -0.34, 0.1, 0.04, -0.2, 0.2, id === "pulse" ? color : m2));
      v.box(-0.035, -0.2, -0.18, 0.035, -0.05, -0.08, m2);
      if (id === "burst") { v.box(-0.06, -0.1, -0.58, 0.06, 0.07, -0.2, "#4A4A56"); v.box(-0.065, -0.12, -0.6, 0.065, 0.075, -0.54, color); }
      else { v.box(-0.05, -0.08, -0.56, 0.05, 0.06, -0.2, id === "pulse" ? "#3A3A4A" : "#5A4A3A"); v.box(-0.055, -0.14, -0.6, 0.055, 0.07, -0.54, m2); }
      v.box(-0.03, 0.07, -0.06, 0.03, 0.14, 0.2, m2); v.box(-0.04, 0.13, -0.02, 0.04, 0.17, 0.1, "#1A1A22"); v.box(-0.025, 0.135, 0.095, 0.025, 0.165, 0.105, color, { ao: 0 });
      barrel(0.3, 0.024, 0.01, m2, 0.38); v.box(-0.04, -0.04, 0.38, 0.04, 0.04, 0.5, id === "pulse" ? color : m3); v.box(-0.03, -0.03, 0.68, 0.03, 0.03, 0.74, m2);
      if (id === "pulse") for (let i = 0; i < 3; i++) v.box(-0.06, -0.07, -0.1 + i * 0.12, 0.06, 0.075, -0.06 + i * 0.12, color, { ao: 0 });
      break;
    case "kilo":
      v.box(-0.05, -0.06, -0.2, 0.05, 0.07, 0.36, m); v.box(-0.05, -0.08, -0.58, 0.05, 0.05, -0.2, wood); v.box(-0.055, -0.14, -0.6, 0.055, 0.06, -0.52, wood2);
      v.box(-0.035, -0.2, -0.16, 0.035, -0.05, -0.06, wood2); v.rotated(0, -0.12, 0.1, 0, 0.45, 0, () => v.box(-0.04, -0.36, 0.06, 0.04, -0.06, 0.18, m2));
      v.box(-0.06, -0.06, 0.2, 0.06, 0.04, 0.46, wood); barrel(0.34, 0.022, 0.03, m2, 0.36); v.box(-0.012, 0.03, 0.66, 0.012, 0.1, 0.69, m2); sight(0.0, 0.07);
      v.box(-0.02, 0.07, -0.04, 0.02, 0.09, 0.04, color, { ao: 0 });
      break;
    case "bolt": case "dmr":
      v.box(-0.05, -0.07, -0.62, 0.05, 0.05, 0.3, id === "dmr" ? "#3A3A44" : "#3A4A3A"); v.box(-0.055, -0.16, -0.5, 0.055, -0.04, -0.2, id === "dmr" ? "#3A3A44" : "#3A4A3A"); v.box(-0.04, -0.24, -0.12, 0.04, -0.06, -0.04, m2);
      v.box(-0.045, 0.05, -0.2, 0.045, 0.14, 0.24, m2); v.box(-0.055, 0.04, -0.24, 0.055, 0.15, -0.18, m); v.box(-0.055, 0.04, 0.18, 0.055, 0.15, 0.26, m);
      v.box(-0.035, 0.06, 0.255, 0.035, 0.13, 0.262, color, { ao: 0 }); barrel(id === "dmr" ? 0.44 : 0.62, 0.02, 0.0, m2, 0.3); v.box(-0.035, -0.035, id === "dmr" ? 0.7 : 0.88, 0.035, 0.035, id === "dmr" ? 0.78 : 0.96, m);
      if (id === "dmr") v.box(-0.04, -0.3, 0.0, 0.04, -0.06, 0.1, m2); else for (const x of [-0.06, 0.06]) v.rotated(x, -0.05, 0.5, 0, 0.3 * Math.sign(x), 0, () => v.box(x - 0.012, -0.24, 0.48, x + 0.012, -0.05, 0.5, m2));
      break;
    case "hammer":
      v.box(-0.075, -0.085, -0.4, 0.075, 0.085, 0.4, m); v.box(-0.12, -0.3, -0.02, 0.12, -0.06, 0.24, "#5A5A3A"); for (let i = 0; i < 4; i++) v.box(-0.122, -0.28 + i * 0.06, 0.0, 0.122, -0.26 + i * 0.06, 0.22, "#6A6A44");
      v.box(-0.04, -0.22, -0.2, 0.04, -0.06, -0.1, m2); v.box(-0.06, -0.1, -0.66, 0.06, 0.07, -0.4, m3);
      barrel(0.42, 0.034, 0.02, m2, 0.4); for (let i = 0; i < 5; i++) v.box(-0.05, -0.05, 0.42 + i * 0.07, 0.05, 0.09, 0.45 + i * 0.07, m3);
      v.box(-0.06, 0.085, -0.12, 0.06, 0.16, 0.12, m2); v.box(-0.02, 0.16, 0.02, 0.02, 0.2, 0.06, color, { ao: 0 });
      break;
    case "bow":
      v.box(-0.03, -0.12, -0.04, 0.03, 0.12, 0.04, "#2A2A34");
      for (const sy of [-1, 1]) { for (let i = 0; i < 6; i++) { const y0 = sy * (0.12 + i * 0.07), y1 = sy * (0.19 + i * 0.07), z = -0.01 - Math.pow(i / 5, 2) * 0.16; v.box(-0.025, Math.min(y0, y1), z - 0.03, 0.025, Math.max(y0, y1), z + 0.03, i % 2 ? color : "#E8F4FF", { ao: 0 }); } }
      v.box(-0.006, -0.54, -0.19, 0.006, 0.54, -0.18, "#F4F4F4", { ao: 0 });
      v.box(-0.01, -0.01, -0.2, 0.01, 0.01, 0.46, "#C8A070"); v.box(-0.025, -0.025, 0.46, 0.025, 0.025, 0.54, color, { ao: 0 });
      break;
    case "splat":
      v.box(-0.06, -0.07, -0.3, 0.06, 0.08, 0.3, "#F4F4F4"); v.box(-0.04, -0.24, -0.12, 0.04, -0.06, -0.02, m2); v.box(-0.04, -0.2, 0.06, 0.04, -0.06, 0.16, m2);
      v.box(-0.08, 0.08, -0.14, 0.08, 0.3, 0.08, color); v.box(-0.06, 0.3, -0.12, 0.06, 0.34, 0.06, shade(color, 0.3)); barrel(0.36, 0.03, 0.01, m3, 0.3);
      for (let i = 0; i < 3; i++) v.box(-0.035, -0.035, 0.36 + i * 0.1, 0.035, 0.035, 0.4 + i * 0.1, color, { ao: 0 });
      break;
    case "stars":
      for (let k = 0; k < 3; k++) v.rotated(0, 0.02 * k, 0.04 + k * 0.02, 0, 0, k * 0.3, () => { v.box(-0.11, -0.012, 0.0 + k * 0.012, 0.11, 0.012, 0.012 + k * 0.012, "#D8DCE4", { ao: 0 }); v.box(-0.012, -0.11, 0.0 + k * 0.012, 0.012, 0.11, 0.012 + k * 0.012, "#D8DCE4", { ao: 0 }); v.box(-0.03, -0.03, k * 0.012, 0.03, 0.03, 0.014 + k * 0.012, "#3A3A44"); });
      break;
    case "minigun":
      v.box(-0.12, -0.12, -0.3, 0.12, 0.12, 0.12, m); v.box(-0.05, -0.3, -0.12, 0.05, -0.12, -0.02, m2); v.box(-0.05, 0.12, -0.24, 0.05, 0.22, 0.0, m2);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; v.box(Math.cos(a) * 0.07 - 0.02, Math.sin(a) * 0.07 - 0.02, 0.12, Math.cos(a) * 0.07 + 0.02, Math.sin(a) * 0.07 + 0.02, 0.8, m2); }
      v.box(-0.1, -0.1, 0.5, 0.1, 0.1, 0.56, m); v.box(-0.1, -0.1, 0.76, 0.1, 0.1, 0.8, color);
      break;
    case "rocket":
      v.box(-0.12, -0.12, -0.5, 0.12, 0.12, 0.6, "#4A6A3A"); v.box(-0.04, -0.28, -0.06, 0.04, -0.12, 0.06, m2); v.box(-0.14, -0.14, 0.58, 0.14, 0.14, 0.64, m2);
      v.box(-0.07, -0.07, 0.62, 0.07, 0.07, 0.66, color, { ao: 0 }); v.box(-0.05, 0.12, -0.1, 0.05, 0.22, 0.1, m2); v.box(-0.13, -0.13, -0.52, 0.13, 0.13, -0.46, "#FFD23F");
      break;
    case "popper":
      v.box(-0.06, -0.08, -0.36, 0.06, 0.06, 0.1, "#FF8AC8"); v.box(-0.04, -0.22, -0.16, 0.04, -0.06, -0.06, m2);
      v.box(-0.11, -0.11, 0.06, 0.11, 0.11, 0.56, "#3A3A44"); for (let i = 0; i < 4; i++) v.box(-0.115, -0.115, 0.1 + i * 0.12, 0.115, 0.115, 0.14 + i * 0.12, ["#FF5A6A", "#FFD23F", "#3AF0FF", "#7CFF4F"][i]);
      v.box(-0.09, -0.09, 0.56, 0.09, 0.09, 0.6, color, { ao: 0 });
      break;
    case "laser":
      v.box(-0.08, -0.08, -0.3, 0.08, 0.08, 0.3, "#F0F0F4"); v.box(-0.11, -0.11, 0.06, 0.11, 0.11, 0.2, color, { ao: 0 });
      barrel(0.3, 0.04, 0, "#C8CCD8", 0.3); v.box(-0.03, -0.03, 0.6, 0.03, 0.03, 0.64, color, { ao: 0 }); v.box(-0.04, -0.24, -0.08, 0.04, -0.08, 0.02, m2);
      break;
  }
  return v.geometry();
}
/** where the muzzle is on each gun (z along the barrel) */
export const MUZZLE_Z: Record<GunId, number> = {
  ar: 0.76, burst: 0.76, pulse: 0.76, kilo: 0.72, zip: 0.48, boom: 0.8, drum: 0.68, bolt: 0.98, dmr: 0.8, hammer: 0.84, bow: 0.5, splat: 0.68,
  pistol: 0.3, cannon: 0.52, stars: 0.1, twins: 0.34, minigun: 0.82, rocket: 0.66, popper: 0.62, laser: 0.64,
};
/** how high each gun's sights sit above its grip (model units) — aiming lines them up with the cross-hairs */
export const SIGHT_Y: Partial<Record<GunId, number>> = {
  ar: 0.165, burst: 0.165, pulse: 0.165, kilo: 0.09, zip: 0.1, boom: 0.06, drum: 0.13, bolt: 0.14, dmr: 0.14, hammer: 0.2, bow: 0.0, splat: 0.2,
  pistol: 0.07, cannon: 0.08, stars: 0.0, twins: 0.08, minigun: 0.22, rocket: 0.22, popper: 0.16, laser: 0.11,
};

// ------------------------------------------------------------------ blades (handle at the origin, blade along +z)
export function bladeGeo(id: BladeId): THREE.BufferGeometry {
  const v = new Vox();
  switch (id) {
    case "karambit":
      v.box(-0.022, -0.03, -0.1, 0.022, 0.03, 0.04, "#2A2A34"); v.box(-0.035, -0.035, -0.14, 0.035, 0.035, -0.1, "#8A8A96");
      for (let i = 0; i < 6; i++) { const a = i * 0.22; v.rotated(0, 0, 0.04, 0, -a, 0, () => v.box(-0.008, -0.025 + i * 0.012, 0.04 + i * 0.035, 0.008, 0.025 + i * 0.012, 0.09 + i * 0.035, i % 2 ? "#D8DCE4" : "#F4F8FF", { ao: 0 })); }
      break;
    case "katana":
      v.box(-0.025, -0.03, -0.24, 0.025, 0.03, 0.02, "#1A1A22"); for (let i = 0; i < 4; i++) v.box(-0.027, -0.032, -0.22 + i * 0.06, 0.027, 0.032, -0.2 + i * 0.06, "#E8343A", { ao: 0 });
      v.box(-0.06, -0.06, 0.02, 0.06, 0.06, 0.05, "#B8843A");
      v.box(-0.008, -0.03, 0.05, 0.008, 0.035, 0.8, "#E8ECF4"); v.box(-0.009, 0.025, 0.05, 0.009, 0.035, 0.78, "#FFFFFF", { ao: 0 }); v.box(-0.008, -0.02, 0.8, 0.008, 0.03, 0.86, "#E8ECF4");
      break;
    case "axe":
      v.box(-0.025, -0.025, -0.2, 0.025, 0.025, 0.5, "#6A4A2E"); v.box(-0.03, -0.03, -0.22, 0.03, 0.03, -0.18, "#3A3A44");
      v.box(-0.03, -0.05, 0.36, 0.03, 0.2, 0.52, "#8A8A96"); v.box(-0.025, 0.2, 0.3, 0.025, 0.24, 0.58, "#D8DCE4", { ao: 0 }); v.box(-0.03, -0.12, 0.4, 0.03, -0.05, 0.48, "#5A5A64");
      break;
    case "scythe":
      v.box(-0.022, -0.022, -0.3, 0.022, 0.022, 0.62, "#2A1E36"); for (let i = 0; i < 3; i++) v.box(-0.026, -0.026, -0.1 + i * 0.25, 0.026, 0.026, -0.08 + i * 0.25, "#C84AFF", { ao: 0 });
      for (let i = 0; i < 7; i++) v.box(-0.01, 0.02 + i * 0.05, 0.6 - i * i * 0.006, 0.01, 0.07 + i * 0.05, 0.64 - i * i * 0.006 + 0.02, i % 2 ? "#D8C8FF" : "#F4ECFF", { ao: 0 });
      break;
  }
  return v.geometry();
}

/** a first-person forearm (sleeve, cuff, glove with a thumb), pointing along +z from the elbow */
export function fpArmGeo(L: Look, side: number): THREE.BufferGeometry {
  const v = new Vox(), a = 0.07;
  const sleeve = L.top === "vest" ? L.skin : L.topC;
  v.box(-a, -a, -0.36, a, a, 0.02, sleeve, { ao: 0.06 });
  v.box(-a - 0.006, -a - 0.006, -0.02, a + 0.006, a + 0.006, 0.04, L.topC2, { ao: 0 });
  const wrist = L.head === "robot" || L.top === "suit" || L.top === "armor" ? L.glove : L.skin;
  v.box(-a + 0.008, -a + 0.008, 0.04, a - 0.008, a - 0.008, 0.12, wrist);
  v.box(-a - 0.004, -a - 0.01, 0.12, a + 0.004, a + 0.004, 0.24, L.glove);
  v.box(side * (a - 0.01), -0.02, 0.14, side * (a + 0.03), 0.04, 0.22, shade(L.glove, -0.1));
  for (let i = 0; i < 4; i++) v.box(-a + i * 0.036, a - 0.006, 0.2, -a + i * 0.036 + 0.03, a + 0.012, 0.25, shade(L.glove, 0.1));
  if (L.top === "armor") v.box(-a - 0.02, -a - 0.02, -0.12, a + 0.02, a + 0.02, -0.04, L.topC2);
  if (side < 0) v.box(-a - 0.004, a - 0.004, -0.2, a + 0.004, a + 0.01, -0.1, mix(L.accent, "#FFFFFF", 0.1), { ao: 0 });
  return v.geometry();
}
