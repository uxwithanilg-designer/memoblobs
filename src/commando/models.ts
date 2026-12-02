// Cubeland Commando — the characters and guns, built from voxels. Every body is six parts (head, torso, two arms, two
// legs) with its pivot at the joint, so the rig can walk, run, swing, flinch and fall them. Commandos get their own
// look (a miner's lamp helmet, a leaf hood, a horned viking helm, goggles, fox ears, a tricorn, a knight's visor, a
// flame circlet, a robot head, a void hood) and kit on their backs. The Legion is the same kit bent into new shapes:
// mossy Mosslings, Bonepickers with bows, spider Skitterlings (eight legs on the six parts), Boomcaps with spotted
// caps, Gloopcubes, stone Cragbacks, bat-winged Emberwings, hooded Hexers, Burrowmoles, Shellbacks, lanky Blinkwraiths
// and tiny Riftmites. Bosses are the same bodies made huge. Guns are detailed voxel models (seen up close in your
// hands), and the first-person arms wear each commando's sleeves and gloves.
import * as THREE from "three";
import { Vox, merge } from "./vox";
import { mix, shade } from "./util";
import type { HeroLook, GunId } from "./gear";
import type { Body, MobType } from "./mobs";
import type { BossKind, World } from "./worlds";

export interface Joints { hipY: number; hipX: number; torsoH: number; shX: number; shY: number; armL: number; legL: number; headS: number }
export interface Parts { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; armL: THREE.BufferGeometry; armR: THREE.BufferGeometry; legL: THREE.BufferGeometry; legR: THREE.BufferGeometry; j: Joints }
export const PART_KEYS = ["head", "torso", "armL", "armR", "legL", "legR"] as const;
export type PartKey = (typeof PART_KEYS)[number];

const BASE: Joints = { hipY: 0.8, hipX: 0.17, torsoH: 0.72, shX: 0.46, shY: 0.66, armL: 0.7, legL: 0.8, headS: 0.56 };
const EMPTY = () => new Vox().box(-0.005, -0.005, -0.005, 0.005, 0.005, 0.005, "#000000").geometry();

// ------------------------------------------------------------------ commandos
function eyes(v: Vox, s: number, eye: string, skin: string, o: { lashes?: boolean } = {}) {
  const z = s / 2 + 0.005, ey = s * 0.5;
  for (const sx of [-1, 1]) {
    v.box(sx * s * 0.15 - s * 0.075, ey, z - 0.01, sx * s * 0.15 + s * 0.075, ey + s * 0.17, z + 0.02, "#FFFFFF", { ao: 0 });
    v.box(sx * s * 0.15 - s * (sx > 0 ? 0.075 : 0.0), ey, z, sx * s * 0.15 + s * (sx > 0 ? 0.0 : 0.075), ey + s * 0.17, z + 0.028, eye, { ao: 0 });
    v.box(sx * s * 0.15 - s * 0.1, ey + s * 0.22, z - 0.01, sx * s * 0.15 + s * 0.1, ey + s * 0.26, z + 0.02, shade(skin, -0.45), { ao: 0 });
    v.box(sx * s * 0.31 - s * 0.05, ey - s * 0.12, z - 0.01, sx * s * 0.31 + s * 0.05, ey - s * 0.06, z + 0.012, mix(skin, "#FF6A7A", 0.38), { ao: 0 });
    if (o.lashes) v.box(sx * s * 0.15 + sx * s * 0.07, ey + s * 0.15, z - 0.01, sx * s * 0.15 + sx * s * 0.11, ey + s * 0.2, z + 0.02, "#1E1E2A", { ao: 0 });
  }
  v.box(-s * 0.04, ey - s * 0.08, z - 0.01, s * 0.04, ey + s * 0.02, z + 0.03, shade(skin, -0.12), { ao: 0 });
  v.box(-s * 0.12, s * 0.2, z - 0.01, s * 0.12, s * 0.25, z + 0.02, "#7A2A2A", { ao: 0 });
  v.box(-s * 0.16, s * 0.25, z - 0.01, -s * 0.12, s * 0.29, z + 0.02, "#7A2A2A", { ao: 0 });
  v.box(s * 0.12, s * 0.25, z - 0.01, s * 0.16, s * 0.29, z + 0.02, "#7A2A2A", { ao: 0 });
}

function heroHead(L: HeroLook): THREE.BufferGeometry {
  const v = new Vox(), s = 0.56, h = s / 2;
  if (L.gear === "robot") {
    // a boxy bot head: a visor, an antenna, bolts
    v.box(-h - 0.02, 0, -h - 0.02, h + 0.02, s + 0.04, h + 0.02, L.skin, { ao: 0.1 });
    v.box(-0.09, -0.06, -0.09, 0.09, 0.02, 0.09, "#5A6A7A");
    v.box(-h + 0.04, s * 0.38, h, h - 0.04, s * 0.76, h + 0.06, L.gearC2);
    for (const sx of [-1, 1]) v.box(sx * 0.13 - 0.07, s * 0.48, h + 0.05, sx * 0.13 + 0.07, s * 0.66, h + 0.08, L.gearC, { ao: 0 });
    v.box(-0.12, s * 0.16, h + 0.01, 0.12, s * 0.24, h + 0.05, "#5A6A7A", { ao: 0 });
    for (const sx of [-1, 1]) { v.box(sx * (h + 0.02), s * 0.3, -0.1, sx * (h + 0.09), s * 0.6, 0.1, "#8A98AC"); v.box(sx * (h + 0.06), s * 0.38, -0.05, sx * (h + 0.11), s * 0.52, 0.05, L.gearC, { ao: 0 }); }
    v.box(-0.03, s + 0.04, -0.03, 0.03, s + 0.28, 0.03, "#8A98AC"); v.box(-0.06, s + 0.28, -0.06, 0.06, s + 0.38, 0.06, L.extraC, { ao: 0 });
    return v.geometry();
  }
  v.box(-h, 0, -h, h, s, h, L.skin, { ao: 0.1 });
  v.box(-0.08, -0.06, -0.08, 0.08, 0.02, 0.08, L.skin);
  eyes(v, s, L.eye, L.skin, { lashes: L.hairStyle === "bob" || L.hairStyle === "braids" || L.hairStyle === "ponytail" || L.hairStyle === "flame" });
  v.box(-h - 0.05, s * 0.36, -0.06, -h, s * 0.56, 0.06, shade(L.skin, -0.06));
  v.box(h, s * 0.36, -0.06, h + 0.05, s * 0.56, 0.06, shade(L.skin, -0.06));
  const hc = L.hair, hd = shade(hc, -0.2);
  switch (L.hairStyle) {
    case "short": v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s + 0.06, h + 0.02, hc); v.box(-h - 0.03, s * 0.42, -h - 0.03, h + 0.03, s * 0.86, -h + 0.14, hd); v.box(-h - 0.03, s * 0.55, -h, -h + 0.04, s * 0.86, h - 0.1, hc); v.box(h - 0.04, s * 0.55, -h, h + 0.03, s * 0.86, h - 0.1, hc); break;
    case "beard": v.box(-h - 0.02, s * 0.82, -h - 0.02, h + 0.02, s + 0.04, h + 0.02, hc); v.box(-h - 0.02, -0.08, h - 0.06, h + 0.02, s * 0.3, h + 0.08, hc); v.box(-h * 0.6, -0.16, h - 0.02, h * 0.6, 0.0, h + 0.08, hd); v.box(-h - 0.02, -0.04, -h + 0.04, -h + 0.06, s * 0.5, h + 0.02, hd); v.box(h - 0.06, -0.04, -h + 0.04, h + 0.02, s * 0.5, h + 0.02, hd); v.box(-s * 0.22, s * 0.26, h + 0.03, s * 0.22, s * 0.34, h + 0.09, hd); break;
    case "spiky": v.box(-h - 0.02, s * 0.78, -h - 0.02, h + 0.02, s + 0.03, h + 0.02, hc); for (let i = 0; i < 6; i++) { const x = -h + 0.06 + (i % 3) * 0.17, zz = i < 3 ? 0.06 : -0.16; v.rotated(x + 0.06, s, zz, 0, (i < 3 ? 0.35 : -0.25), (i % 3 - 1) * 0.3, () => v.box(x, s, zz - 0.07, x + 0.12, s + 0.22, zz + 0.07, i % 2 ? hc : shade(hc, 0.12))); } v.box(-h - 0.03, s * 0.5, -h - 0.03, h + 0.03, s * 0.84, -h + 0.1, hd); break;
    case "ponytail": v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s + 0.05, h + 0.02, hc); v.box(-h - 0.03, s * 0.4, -h - 0.03, h + 0.03, s * 0.86, -h + 0.1, hd); v.box(-0.09, s * 0.05, -h - 0.22, 0.09, s * 0.78, -h - 0.03, hc); v.box(-0.06, s * 0.66, -h - 0.08, 0.06, s * 0.8, -h, L.accent); break;
    case "mop": v.box(-h - 0.04, s * 0.72, -h - 0.04, h + 0.04, s + 0.08, h + 0.04, hc); v.box(-h - 0.04, s * 0.66, h - 0.02, h + 0.04, s * 0.8, h + 0.06, shade(hc, 0.08)); v.box(-h - 0.05, s * 0.3, -h - 0.05, h + 0.05, s * 0.8, -h + 0.16, hd); break;
    case "bob": v.box(-h - 0.03, s * 0.8, -h - 0.03, h + 0.03, s + 0.05, h + 0.03, hc); v.box(-h - 0.05, s * 0.2, -h - 0.04, -h + 0.05, s * 0.85, h - 0.04, hc); v.box(h - 0.05, s * 0.2, -h - 0.04, h + 0.05, s * 0.85, h - 0.04, hc); v.box(-h - 0.04, s * 0.2, -h - 0.05, h + 0.04, s * 0.85, -h + 0.08, hd); v.box(-h, s * 0.78, h - 0.02, 0.05, s * 0.9, h + 0.04, hc); break;
    case "braids": v.box(-h - 0.03, s * 0.8, -h - 0.03, h + 0.03, s + 0.05, h + 0.03, hc); for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) v.box(sx * (h + 0.0) - 0.06, s * 0.6 - i * 0.14, -0.06 - 0.02 * i, sx * (h + 0.0) + 0.06, s * 0.74 - i * 0.14, 0.06 - 0.02 * i, i % 2 ? hc : hd); v.box(-h - 0.04, s * 0.3, -h - 0.05, h + 0.04, s * 0.84, -h + 0.08, hd); break;
    case "flame": v.box(-h - 0.02, s * 0.78, -h - 0.02, h + 0.02, s + 0.04, h + 0.02, hc); for (let i = 0; i < 7; i++) { const x = -h + 0.04 + i * 0.075, t = 0.12 + ((i * 37) % 5) * 0.05; v.box(x, s, -0.12 - (i % 2) * 0.1, x + 0.07, s + t, 0.06, i % 2 ? "#FFD23F" : hc, { ao: 0 }); } v.box(-0.1, s * 0.1, -h - 0.16, 0.1, s * 0.8, -h - 0.02, hc); break;
    default: break;
  }
  const g = L.gearC, g2 = L.gearC2;
  switch (L.gear) {
    case "minerlamp": v.box(-h - 0.06, s * 0.82, -h - 0.06, h + 0.06, s * 0.88, h + 0.06, g); v.box(-h + 0.01, s * 0.88, -h + 0.01, h - 0.01, s + 0.15, h - 0.01, g); v.box(-0.04, s + 0.15, -h + 0.04, 0.04, s + 0.2, h - 0.04, shade(g, 0.2)); v.box(-0.12, s * 0.86, h, 0.12, s + 0.06, h + 0.08, "#3A3A40"); v.box(-0.09, s * 0.89, h + 0.07, 0.09, s + 0.03, h + 0.1, g2, { ao: 0 }); break;
    case "leafhood": v.box(-h - 0.06, s * 0.1, -h - 0.08, h + 0.06, s + 0.12, -h + 0.1, g); v.box(-h - 0.06, s * 0.1, -h - 0.08, -h + 0.04, s + 0.12, h + 0.02, g); v.box(h - 0.04, s * 0.1, -h - 0.08, h + 0.06, s + 0.12, h + 0.02, g); v.box(-h - 0.06, s * 0.86, -h - 0.08, h + 0.06, s + 0.12, h + 0.06, g); for (let i = 0; i < 5; i++) v.box(-h + i * 0.13 - 0.04, s + 0.08, -0.1 + (i % 2) * 0.1, -h + i * 0.13 + 0.06, s + 0.22, 0.02 + (i % 2) * 0.1, i % 2 ? g2 : shade(g, 0.1)); v.box(-h + 0.1, s + 0.12, 0.08, -h + 0.22, s + 0.24, 0.2, L.accent, { ao: 0 }); break;
    case "viking": v.box(-h - 0.05, s * 0.7, -h - 0.05, h + 0.05, s + 0.12, h + 0.05, g); v.box(-h - 0.06, s * 0.66, -h - 0.06, h + 0.06, s * 0.74, h + 0.06, shade(g, -0.2)); v.box(-0.04, s * 0.4, h + 0.02, 0.04, s * 0.74, h + 0.08, shade(g, -0.1)); for (const sx of [-1, 1]) { v.box(sx * (h + 0.05), s * 0.82, -0.07, sx * (h + 0.2), s * 0.96, 0.07, g2); v.box(sx * (h + 0.14), s * 0.96, -0.06, sx * (h + 0.24), s + 0.26, 0.06, g2); v.box(sx * (h + 0.16), s + 0.26, -0.04, sx * (h + 0.22), s + 0.36, 0.04, shade(g2, -0.1)); } break;
    case "goggles": v.box(-h - 0.03, s * 0.7, -h - 0.03, h + 0.03, s * 0.8, h + 0.03, "#2E2E36"); for (const sx of [-1, 1]) { v.box(sx * 0.13 - 0.11, s * 0.66, h + 0.02, sx * 0.13 + 0.11, s * 0.88, h + 0.07, g); v.box(sx * 0.13 - 0.07, s * 0.7, h + 0.06, sx * 0.13 + 0.07, s * 0.84, h + 0.08, g2, { ao: 0 }); } break;
    case "foxhood": v.box(-h - 0.05, s * 0.74, -h - 0.05, h + 0.05, s + 0.1, h + 0.05, g); v.box(-h - 0.05, s * 0.2, -h - 0.05, -h + 0.05, s * 0.8, h - 0.1, g); v.box(h - 0.05, s * 0.2, -h - 0.05, h + 0.05, s * 0.8, h - 0.1, g); for (const sx of [-1, 1]) { v.box(sx * 0.2 - 0.1, s + 0.1, -0.06, sx * 0.2 + 0.1, s + 0.3, 0.08, g); v.box(sx * 0.2 - 0.05, s + 0.3, -0.03, sx * 0.2 + 0.05, s + 0.4, 0.05, g); v.box(sx * 0.2 - 0.05, s + 0.12, 0.08, sx * 0.2 + 0.05, s + 0.26, 0.09, g2, { ao: 0 }); } break;
    case "tricorn": v.box(-h - 0.16, s * 0.84, -h - 0.12, h + 0.16, s * 0.94, h + 0.12, g); v.box(-h + 0.02, s * 0.94, -h + 0.02, h - 0.02, s + 0.18, h - 0.02, g); for (const sx of [-1, 1]) v.box(sx * (h + 0.04) - 0.08, s * 0.94, -h - 0.1, sx * (h + 0.04) + 0.08, s + 0.08, h + 0.1, g); v.box(-h - 0.12, s * 0.94, h + 0.04, h + 0.12, s + 0.04, h + 0.13, g); v.box(-h - 0.16, s * 0.9, h + 0.1, h + 0.16, s * 0.94, h + 0.14, g2, { ao: 0 }); v.box(-0.05, s + 0.06, h + 0.12, 0.05, s + 0.14, h + 0.15, "#F4F4F4", { ao: 0 }); break;
    case "knight": v.box(-h - 0.06, -0.04, -h - 0.06, h + 0.06, s + 0.1, h + 0.06, g, { skip: "pz" }); v.box(-h - 0.06, -0.04, h + 0.02, h + 0.06, s * 0.36, h + 0.06, g); v.box(-h - 0.06, s * 0.66, h + 0.02, h + 0.06, s + 0.1, h + 0.06, g); v.box(-h - 0.06, s * 0.36, h + 0.02, -h + 0.06, s * 0.66, h + 0.06, g); v.box(h - 0.06, s * 0.36, h + 0.02, h + 0.06, s * 0.66, h + 0.06, g); v.box(-0.03, s * 0.36, h + 0.02, 0.03, s * 0.66, h + 0.06, g); v.box(-0.04, s + 0.1, -h + 0.02, 0.04, s + 0.34, h - 0.02, g2); v.box(-0.1, s + 0.2, -h - 0.1, 0.1, s + 0.3, -h + 0.04, L.extraC); break;
    case "circlet": v.box(-h - 0.03, s * 0.74, -h - 0.03, h + 0.03, s * 0.8, h + 0.03, g); v.box(-0.06, s * 0.7, h + 0.02, 0.06, s * 0.86, h + 0.06, g2, { ao: 0 }); break;
    case "voidhood": v.box(-h - 0.06, s * 0.1, -h - 0.08, h + 0.06, s + 0.14, -h + 0.1, g); v.box(-h - 0.06, s * 0.1, -h - 0.08, -h + 0.04, s + 0.14, h + 0.04, g); v.box(h - 0.04, s * 0.1, -h - 0.08, h + 0.06, s + 0.14, h + 0.04, g); v.box(-h - 0.06, s * 0.86, -h - 0.08, h + 0.06, s + 0.14, h + 0.08, g); v.box(-h + 0.02, s * 0.12, h - 0.01, h - 0.02, s * 0.36, h + 0.03, "#1A1228"); v.box(-h + 0.02, s * 0.34, h + 0.02, h - 0.02, s * 0.38, h + 0.04, g2, { ao: 0 }); v.box(-0.08, s + 0.14, -0.08, 0.08, s + 0.3, 0.08, g2, { ao: 0 }); break;
    default: break;
  }
  return v.geometry();
}

function heroTorso(L: HeroLook, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), w = j.shX - 0.12 + (L.big ? 0.04 : 0), H = j.torsoH, d = 0.19 * (L.big ?? 1);
  v.box(-w, 0, -d, w, H, d, L.shirt, { ao: 0.12 });
  v.box(-0.14, H - 0.06, -d - 0.01, 0.14, H, d + 0.01, shade(L.shirt, -0.14));
  if (L.gear === "robot") {
    v.box(-w * 0.7, 0.2, d, w * 0.7, H - 0.12, d + 0.04, "#5A6A7A");
    for (let i = 0; i < 3; i++) v.box(-w * 0.5 + i * w * 0.42, 0.32, d + 0.03, -w * 0.5 + i * w * 0.42 + 0.1, 0.42, d + 0.06, i === 1 ? L.accent : L.extraC, { ao: 0 });
  } else if (L.gear === "knight") {
    v.box(-w - 0.03, 0.12, -d - 0.04, w + 0.03, H - 0.06, d + 0.05, L.gearC);
    v.box(-0.04, 0.16, d + 0.04, 0.04, H - 0.1, d + 0.07, L.gearC2); v.box(-w * 0.6, H * 0.55, d + 0.04, w * 0.6, H * 0.62, d + 0.07, L.gearC2);
  } else {
    // a vest / jacket in the second colour, a strap, a badge
    v.box(-w - 0.02, 0.14, d - 0.01, -w * 0.25, H - 0.04, d + 0.03, L.shirt2);
    v.box(w * 0.25, 0.14, d - 0.01, w + 0.02, H - 0.04, d + 0.03, L.shirt2);
    v.rotated(0, H / 2, 0, 0, 0, -0.65, () => v.box(-0.04, -H * 0.05, d + 0.02, 0.04, H * 0.95, d + 0.05, shade(L.pants, -0.2)));
    v.box(w * 0.35, 0.5, d + 0.03, w * 0.65, 0.6, d + 0.06, L.accent, { ao: 0 });
  }
  v.box(-w - 0.01, 0, -d - 0.01, w + 0.01, 0.08, d + 0.01, "#2A2A30");
  v.box(-0.06, 0.01, d, 0.06, 0.07, d + 0.025, "#D8C060", { ao: 0 });
  const e = L.extraC;
  switch (L.extra) {
    case "pickaxe": v.rotated(0, H * 0.5, -d - 0.06, 0, 0, 0.7, () => { v.box(-0.035, -0.2, -d - 0.09, 0.035, H + 0.25, -d - 0.03, "#8A5A32"); v.box(-0.32, H + 0.12, -d - 0.1, 0.32, H + 0.22, -d - 0.02, e); v.box(-0.36, H + 0.04, -d - 0.09, -0.26, H + 0.14, -d - 0.03, e); v.box(0.26, H + 0.04, -d - 0.09, 0.36, H + 0.14, -d - 0.03, e); }); break;
    case "quiver": v.rotated(0, H * 0.5, -d, 0, 0, -0.4, () => { v.box(-0.1, 0.1, -d - 0.2, 0.1, H + 0.05, -d - 0.02, e); for (let i = 0; i < 3; i++) { v.box(-0.07 + i * 0.06, H + 0.05, -d - 0.14, -0.04 + i * 0.06, H + 0.24, -d - 0.1, "#C8A070"); v.box(-0.08 + i * 0.06, H + 0.2, -d - 0.15, -0.03 + i * 0.06, H + 0.28, -d - 0.09, "#F4F4F4", { ao: 0 }); } }); break;
    case "hammer": v.rotated(0, H * 0.5, -d, 0, 0, -0.6, () => { v.box(-0.04, -0.1, -d - 0.12, 0.04, H + 0.2, -d - 0.04, "#6A4A2E"); v.box(-0.2, H + 0.08, -d - 0.22, 0.2, H + 0.34, -d + 0.04, e); }); break;
    case "battery": v.box(-w * 0.7, 0.1, -d - 0.26, w * 0.7, H - 0.04, -d, e); for (let i = 0; i < 3; i++) v.box(-w * 0.55, 0.2 + i * 0.16, -d - 0.28, w * 0.55, 0.28 + i * 0.16, -d - 0.25, L.accent, { ao: 0 }); v.box(-0.03, H - 0.04, -d - 0.14, 0.03, H + 0.4, -d - 0.08, "#8A8A96"); v.box(-0.07, H + 0.4, -d - 0.15, 0.07, H + 0.48, -d - 0.07, L.accent, { ao: 0 }); break;
    case "tail": v.rotated(0, 0.06, -d, 0, -0.5, 0, () => { v.box(-0.11, -0.08, -d - 0.55, 0.11, 0.14, -d, e); v.box(-0.12, -0.12, -d - 0.8, 0.12, 0.12, -d - 0.5, e); v.box(-0.1, -0.1, -d - 0.95, 0.1, 0.1, -d - 0.78, "#F4F0E6"); }); break;
    case "sash": v.rotated(0, H / 2, 0, 0, 0, 0.65, () => v.box(-0.07, -H * 0.05, -d - 0.03, 0.07, H * 0.95, d + 0.05, e)); v.box(-w - 0.01, 0.0, -d - 0.02, w + 0.01, 0.1, d + 0.02, e); break;
    case "cape": v.box(-w - 0.02, -0.55, -d - 0.08, w + 0.02, H, -d - 0.02, e); v.box(-w - 0.03, -0.57, -d - 0.09, w + 0.03, -0.51, -d - 0.01, L.gearC, { ao: 0 }); break;
    case "satchel": v.box(w - 0.04, 0.04, -0.16, w + 0.14, 0.34, 0.16, e); v.box(w + 0.13, 0.14, -0.06, w + 0.15, 0.24, 0.06, L.accent, { ao: 0 }); break;
    case "antenna": v.box(-w * 0.6, 0.12, -d - 0.18, w * 0.6, H - 0.08, -d, "#5A6A7A"); v.box(w * 0.3, H - 0.1, -d - 0.12, w * 0.38, H + 0.45, -d - 0.04, "#8A98AC"); v.box(w * 0.26, H + 0.45, -d - 0.16, w * 0.42, H + 0.55, -d, e, { ao: 0 }); break;
    case "shards": for (let i = 0; i < 3; i++) { const a = -0.5 + i * 0.5; v.rotated(0, H * 0.7, -d - 0.3, 0, 0, a, () => v.box(-0.05, H * 0.7, -d - 0.36, 0.05, H * 0.7 + 0.3, -d - 0.26, e, { ao: 0 })); } break;
  }
  return v.geometry();
}

function heroArm(L: HeroLook, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), a = 0.12 * (L.big ?? 1), len = j.armL;
  const sleeve = L.gear === "knight" ? L.gearC : L.shirt;
  v.box(-a, -len * 0.55, -a, a, 0.04, a, sleeve, { ao: 0.08 });
  v.box(-a - 0.005, -len * 0.55, -a - 0.005, a + 0.005, -len * 0.49, a + 0.005, L.shirt2, { ao: 0 });
  const lower = L.gear === "robot" || L.gear === "knight" ? L.glove : L.skin;
  v.box(-a + 0.01, -len * 0.86, -a + 0.01, a - 0.01, -len * 0.55, a - 0.01, lower);
  v.box(-a, -len, -a, a, -len * 0.86, a, L.glove);
  if (L.gear === "knight" || L.gear === "viking") v.box(-a - 0.04, -0.06, -a - 0.04, a + 0.04, 0.1, a + 0.04, side > 0 ? L.gearC : shade(L.gearC, -0.1));
  return v.geometry();
}
function heroLeg(L: HeroLook, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), a = 0.15 * (L.big ?? 1), len = j.legL;
  v.box(-a, -len + 0.14, -a, a, 0, a, L.pants, { ao: 0.12 });
  v.box(-a + 0.02, -len + 0.32, a - 0.01, a - 0.02, -len + 0.4, a + 0.02, shade(L.pants, -0.15));
  v.box(-a - 0.01, -len, -a - 0.02, a + 0.01, -len + 0.16, a + 0.08, L.shoes);
  v.box(-a - 0.015, -len, a - 0.02, a + 0.015, -len + 0.05, a + 0.09, shade(L.shoes, -0.3));
  return v.geometry();
}
export function heroParts(L: HeroLook): Parts {
  const j = { ...BASE };
  if (L.big) { j.shX *= L.big; j.hipX *= L.big; j.torsoH *= 1.04; }
  return { head: heroHead(L), torso: heroTorso(L, j), armL: heroArm(L, j, -1), armR: heroArm(L, j, 1), legL: heroLeg(L, j), legR: heroLeg(L, j), j };
}

// ------------------------------------------------------------------ villagers (rescue, the village)
export function villagerLook(i: number): HeroLook {
  const shirts = ["#E8A33A", "#3AA8E8", "#E8436A", "#7CC84A", "#B08AE8", "#F4F4F4"], skins = ["#F2C8A0", "#8A5A3A", "#D8A07A", "#E8C09A", "#6A4A32"], hairs = ["#3A2A1E", "#E8C84A", "#16161E", "#A84A2A", "#8A8A96"];
  return { skin: skins[i % skins.length], hair: hairs[(i * 3) % hairs.length], hairStyle: (["short", "bob", "mop", "ponytail", "beard"] as const)[i % 5], gear: "circlet", gearC: shirts[(i + 3) % shirts.length], gearC2: "#FFFFFF", shirt: shirts[i % shirts.length], shirt2: "#F4F0E6", pants: ["#3A4A7A", "#5A4A3A", "#2E2E38"][i % 3], shoes: "#3A3A48", glove: "#8A5A32", accent: "#FFD23F", extra: "satchel", extraC: shirts[(i + 2) % shirts.length], eye: "#1E1E2A" };
}

// ------------------------------------------------------------------ the Legion
export interface MobLook { type: MobType; body: Body; tint: string; k: number; eye: string; world: string }
const mt = (base: string, L: MobLook, k = 1) => mix(base, L.tint, L.k * k);

function mobJoints(body: Body): Joints {
  const j = { ...BASE };
  switch (body) {
    case "tall": j.shX = 0.42; j.hipX = 0.15; j.armL = 0.95; j.legL = 1.0; j.hipY = 1.0; j.torsoH = 0.82; break;
    case "short": j.hipY = 0.42; j.legL = 0.42; j.torsoH = 0.5; j.shY = 0.42; j.shX = 0.42; j.armL = 0.42; break;
    case "big": j.shX = 0.72; j.hipX = 0.26; j.torsoH = 0.9; j.armL = 0.96; break;
    case "spider": j.hipY = 0.55; j.hipX = 0.3; j.torsoH = 0.08; j.shX = 0.34; j.shY = 0.02; break;
    case "cube": j.hipY = 0; j.hipX = 0; j.torsoH = 0.3; j.shX = 0; j.shY = 0.3; break;
    case "flyer": j.hipY = 0.4; j.hipX = 0.1; j.torsoH = 0.6; j.shX = 0.22; j.shY = 0.42; j.legL = 0.3; break;
    case "mole": j.hipY = 0.55; j.legL = 0.55; j.torsoH = 0.7; j.shX = 0.52; j.shY = 0.5; j.armL = 0.55; break;
    case "beetle": j.shX = 0.5; j.hipX = 0.2; j.torsoH = 0.75; break;
    case "small": j.shX = 0.36; j.hipX = 0.14; break;
    default: break;
  }
  return j;
}

function mobHead(L: MobLook): THREE.BufferGeometry {
  const v = new Vox(), T = L.type, e = L.eye;
  switch (T) {
    case "moss": {
      const s = 0.58, h = s / 2, c = mt("#5E9A3A", L), c2 = shade(c, -0.22);
      v.box(-h, 0, -h, h, s, h, c, { ao: 0.12, top: shade(c, 0.12) });
      v.box(-0.08, -0.06, -0.08, 0.08, 0.02, 0.08, c2);
      for (let i = 0; i < 6; i++) v.box(-h - 0.02 + (i % 3) * 0.2, s * 0.6 + (i > 2 ? 0.1 : 0), -h - 0.02 + (i > 2 ? 0.3 : 0), -h + 0.16 + (i % 3) * 0.2, s + 0.04, -h + 0.2 + (i > 2 ? 0.3 : 0), i % 2 ? c2 : shade(c, 0.18));
      v.box(-s * 0.32, s * 0.48, h - 0.02, -s * 0.08, s * 0.66, h + 0.02, "#16161E", { ao: 0 }); v.box(s * 0.08, s * 0.48, h - 0.02, s * 0.32, s * 0.66, h + 0.02, "#16161E", { ao: 0 });
      v.box(-s * 0.26, s * 0.52, h, -s * 0.14, s * 0.62, h + 0.035, e, { ao: 0 }); v.box(s * 0.14, s * 0.52, h, s * 0.26, s * 0.62, h + 0.035, e, { ao: 0 });
      v.box(-s * 0.26, s * 0.14, h - 0.02, s * 0.26, s * 0.3, h + 0.02, "#2A1418", { ao: 0 });
      for (let i = 0; i < 4; i++) v.box(-s * 0.22 + i * s * 0.13, s * 0.24, h, -s * 0.16 + i * s * 0.13, s * 0.3, h + 0.03, "#E8E0B0", { ao: 0 });
      // a sprout and a little flower on top
      v.box(0.08, s, -0.02, 0.12, s + 0.18, 0.02, "#3A7A2A"); v.box(0.02, s + 0.16, -0.06, 0.18, s + 0.24, 0.06, "#FF6A8A", { ao: 0 }); v.box(0.08, s + 0.18, -0.02, 0.12, s + 0.22, 0.02, "#FFD23F", { ao: 0 });
      return v.geometry();
    }
    case "bone": {
      const s = 0.54, h = s / 2, c = mt("#E8E2D0", L, 0.4), hood = mt("#4E6A3A", L, 0.5);
      v.box(-h, 0.04, -h, h, s, h, c, { ao: 0.14 });
      v.box(-h + 0.04, -0.06, -h + 0.08, h - 0.04, 0.08, h - 0.02, shade(c, -0.08));
      for (const sx of [-1, 1]) { v.box(sx * s * 0.2 - s * 0.12, s * 0.42, h - 0.02, sx * s * 0.2 + s * 0.12, s * 0.66, h + 0.015, "#1A1418", { ao: 0 }); v.box(sx * s * 0.2 - 0.03, s * 0.5, h, sx * s * 0.2 + 0.03, s * 0.58, h + 0.03, e, { ao: 0 }); }
      v.box(-0.04, s * 0.3, h - 0.02, 0.04, s * 0.4, h + 0.015, "#1A1418", { ao: 0 });
      for (let i = 0; i < 5; i++) v.box(-s * 0.26 + i * s * 0.12, s * 0.08, h, -s * 0.2 + i * s * 0.12, s * 0.2, h + 0.02, i % 2 ? "#1A1418" : c, { ao: 0 });
      // a ragged hood of moss-green cloth over the skull
      v.box(-h - 0.06, s * 0.5, -h - 0.07, h + 0.06, s + 0.12, -h + 0.14, hood); v.box(-h - 0.06, s * 0.4, -h - 0.07, -h + 0.05, s + 0.12, h - 0.06, hood); v.box(h - 0.05, s * 0.4, -h - 0.07, h + 0.06, s + 0.12, h - 0.06, hood); v.box(-h - 0.06, s * 0.84, -h - 0.07, h + 0.06, s + 0.12, h + 0.06, hood);
      for (let i = 0; i < 4; i++) v.box(-h - 0.06 + i * 0.16, s * 0.72 - (i % 2) * 0.08, h + 0.02, -h + 0.06 + i * 0.16, s * 0.86, h + 0.07, shade(hood, -0.12));
      v.box(-0.08, s + 0.12, -h - 0.2, 0.08, s + 0.2, -h + 0.02, shade(hood, -0.2));
      return v.geometry();
    }
    case "boomcap": {
      // a huge spotted mushroom cap over a little face
      const s = 0.5, h = s / 2, stem = mt("#F0E4C8", L, 0.2), cap = mt("#D8342E", L, 0.25);
      v.box(-h, 0, -h, h, s, h, stem, { ao: 0.12 });
      v.box(-s * 0.3, s * 0.36, h - 0.02, -s * 0.1, s * 0.6, h + 0.02, "#16161E", { ao: 0 }); v.box(s * 0.1, s * 0.36, h - 0.02, s * 0.3, s * 0.6, h + 0.02, "#16161E", { ao: 0 });
      v.box(-s * 0.26, s * 0.44, h, -s * 0.16, s * 0.54, h + 0.035, e, { ao: 0 }); v.box(s * 0.16, s * 0.44, h, s * 0.26, s * 0.54, h + 0.035, e, { ao: 0 });
      v.box(-s * 0.16, s * 0.12, h - 0.02, s * 0.16, s * 0.24, h + 0.02, "#3A1418", { ao: 0 });
      v.box(-0.62, s * 0.86, -0.62, 0.62, s + 0.22, 0.62, cap, { ao: 0.06 }); v.box(-0.48, s + 0.22, -0.48, 0.48, s + 0.42, 0.48, cap); v.box(-0.3, s + 0.42, -0.3, 0.3, s + 0.52, 0.3, cap);
      v.box(-0.6, s * 0.82, -0.6, 0.6, s * 0.88, 0.6, "#F4E8D0");
      const spots: [number, number, number][] = [[-0.36, s + 0.43, 0.1], [0.2, s + 0.43, -0.2], [0.05, s + 0.53, 0.05], [-0.1, s + 0.43, -0.34], [0.34, s + 0.43, 0.26]];
      for (const [x, y, z] of spots) v.box(x - 0.08, y - 0.01, z - 0.08, x + 0.08, y + 0.02, z + 0.08, "#FFFFFF", { ao: 0 });
      for (const sx of [-1, 1]) v.box(sx * 0.62 - 0.01, s + 0.02, -0.12, sx * 0.62 + 0.02, s + 0.16, 0.12, "#FFFFFF", { ao: 0 });
      v.box(-0.12, s + 0.02, 0.62 - 0.01, 0.12, s + 0.16, 0.64, "#FFFFFF", { ao: 0 });
      return v.geometry();
    }
    case "crag": {
      const s = 0.62, h = s / 2, c = mt("#4A4A54", L, 0.35), glow = "#FF9A3A";
      v.box(-h, 0, -h - 0.05, h, s * 0.9, h + 0.05, c, { ao: 0.15 });
      v.box(-h - 0.04, s * 0.55, -h - 0.06, h + 0.04, s * 0.95, h + 0.06, shade(c, -0.12));
      for (const sx of [-1, 1]) v.box(sx * s * 0.2 - 0.09, s * 0.48, h + 0.04, sx * s * 0.2 + 0.09, s * 0.6, h + 0.08, glow, { ao: 0 });
      v.box(-s * 0.3, s * 0.12, h + 0.04, s * 0.3, s * 0.22, h + 0.08, "#1A1418", { ao: 0 });
      v.box(-s * 0.26, s * 0.14, h + 0.06, s * 0.26, s * 0.2, h + 0.09, glow, { ao: 0 });
      // basalt plates and a ridge of crystals on the crown
      for (let i = 0; i < 3; i++) v.box(-0.1 + i * 0.1 - 0.04, s * 0.9, -0.12 - i * 0.08, -0.1 + i * 0.1 + 0.04, s * 0.9 + 0.16 + i * 0.05, -0.04 - i * 0.08, "#9AE8FF");
      v.box(-h - 0.02, s * 0.3, h + 0.02, -h + 0.08, s * 0.46, h + 0.06, glow, { ao: 0 });
      return v.geometry();
    }
    case "ember": {
      const s = 0.44, h = s / 2, c = mt("#3A2228", L, 0.2);
      v.box(-h, 0, -h, h, s, h, c, { ao: 0.12 });
      for (const sx of [-1, 1]) { v.box(sx * 0.12 - 0.06, s * 0.9, -0.06, sx * 0.12 + 0.06, s + 0.18, 0.06, c); v.box(sx * 0.12 - 0.03, s + 0.1, -0.03, sx * 0.12 + 0.03, s + 0.16, 0.03, "#FF8A2A", { ao: 0 }); v.box(sx * s * 0.18 - 0.05, s * 0.5, h - 0.01, sx * s * 0.18 + 0.05, s * 0.66, h + 0.03, e, { ao: 0 }); }
      v.box(-0.1, s * 0.12, h - 0.01, 0.1, s * 0.3, h + 0.03, "#FF5A1E", { ao: 0 });
      for (const sx of [-1, 1]) v.box(sx * 0.06 - 0.02, s * 0.06, h, sx * 0.06 + 0.02, s * 0.14, h + 0.04, "#F4F0E0", { ao: 0 });
      return v.geometry();
    }
    case "hexer": {
      const s = 0.54, h = s / 2, robe = mt("#3A2A5A", L, 0.3), skin = mt("#8AA87A", L, 0.4);
      v.box(-h, 0, -h, h, s, h, skin, { ao: 0.12 });
      v.box(-h - 0.06, s * 0.1, -h - 0.08, h + 0.06, s + 0.14, -h + 0.12, robe); v.box(-h - 0.06, s * 0.1, -h - 0.08, -h + 0.05, s + 0.14, h + 0.06, robe); v.box(h - 0.05, s * 0.1, -h - 0.08, h + 0.06, s + 0.14, h + 0.06, robe); v.box(-h - 0.06, s * 0.82, -h - 0.08, h + 0.06, s + 0.14, h + 0.08, robe);
      v.box(-0.18, s + 0.14, -0.18, 0.18, s + 0.34, 0.06, robe); v.box(-0.08, s + 0.34, -0.2, 0.08, s + 0.48, -0.04, robe);
      for (const sx of [-1, 1]) v.box(sx * s * 0.16 - 0.05, s * 0.5, h, sx * s * 0.16 + 0.05, s * 0.62, h + 0.03, e, { ao: 0 });
      v.box(-0.03, s * 0.24, h, 0.03, s * 0.46, h + 0.12, shade(skin, -0.1));
      return v.geometry();
    }
    case "mole": {
      const s = 0.54, h = s / 2, c = mt("#6A4A36", L, 0.3);
      v.box(-h, 0, -h, h, s * 0.9, h, c, { ao: 0.12 });
      v.box(-0.14, s * 0.14, h - 0.02, 0.14, s * 0.4, h + 0.22, shade(c, 0.12)); v.box(-0.08, s * 0.24, h + 0.2, 0.08, s * 0.36, h + 0.26, "#FF8AA8", { ao: 0 });
      for (const sx of [-1, 1]) v.box(sx * s * 0.2 - 0.04, s * 0.52, h - 0.01, sx * s * 0.2 + 0.04, s * 0.6, h + 0.03, e, { ao: 0 });
      v.box(-0.06, s * 0.02, h + 0.02, 0.06, s * 0.12, h + 0.08, "#F4F0E0", { ao: 0 });
      v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s * 0.9, h - 0.1, "#FFC21E"); v.box(-0.05, s * 0.7, h - 0.12, 0.05, s * 0.86, h - 0.02, "#FFF6C0", { ao: 0 });
      return v.geometry();
    }
    case "shell": {
      const s = 0.5, h = s / 2, c = mt("#3A4A6A", L, 0.35);
      v.box(-h, 0, -h, h, s * 0.86, h, c, { ao: 0.12 });
      v.box(-0.05, s * 0.6, h - 0.04, 0.05, s + 0.12, h + 0.2, shade(c, 0.3)); v.rotated(0, s + 0.1, h + 0.16, 0, -0.6, 0, () => v.box(-0.04, s + 0.04, h + 0.12, 0.04, s + 0.24, h + 0.2, shade(c, 0.3)));
      for (const sx of [-1, 1]) v.box(sx * s * 0.24 - 0.06, s * 0.44, h - 0.01, sx * s * 0.24 + 0.06, s * 0.56, h + 0.03, e, { ao: 0 });
      for (const sx of [-1, 1]) v.box(sx * 0.12 - 0.03, -0.02, h, sx * 0.12 + 0.03, s * 0.2, h + 0.1, "#2A2A30");
      return v.geometry();
    }
    case "blink": {
      // a white mask with violet slits under a ragged cowl
      const s = 0.5, h = s / 2, cowl = mt("#24304A", L, 0.2), mask = "#F0ECE4";
      v.box(-h, 0, -h, h, s * 1.05, h, "#121826", { ao: 0.08 });
      v.box(-h + 0.03, s * 0.08, h - 0.01, h - 0.03, s * 0.92, h + 0.05, mask);
      for (const sx of [-1, 1]) v.box(sx * s * 0.2 - 0.08, s * 0.52, h + 0.04, sx * s * 0.2 + 0.08, s * 0.6, h + 0.07, "#B04AFF", { ao: 0 });
      v.box(-0.06, s * 0.22, h + 0.04, 0.06, s * 0.3, h + 0.07, "#3A2A4A", { ao: 0 });
      v.box(-h - 0.07, s * 0.3, -h - 0.08, h + 0.07, s * 1.2, -h + 0.14, cowl); v.box(-h - 0.07, s * 0.2, -h - 0.08, -h + 0.04, s * 1.2, h + 0.08, cowl); v.box(h - 0.04, s * 0.2, -h - 0.08, h + 0.07, s * 1.2, h + 0.08, cowl); v.box(-h - 0.07, s * 1.0, -h - 0.08, h + 0.07, s * 1.2, h + 0.1, cowl);
      v.box(-0.06, s * 1.2, -h - 0.3, 0.06, s * 1.3, -h, shade(cowl, -0.15));
      return v.geometry();
    }
    case "mite": {
      const s = 0.62, h = s / 2, c = mt("#5A2A7A", L, 0.2);
      v.box(-h, 0, -h, h, s * 0.8, h, c, { ao: 0.1 });
      for (let i = 0; i < 4; i++) v.box(-h + i * 0.16, s * 0.8, -0.08 + (i % 2) * 0.08, -h + i * 0.16 + 0.1, s * 0.8 + 0.12 + (i % 2) * 0.08, 0.04 + (i % 2) * 0.08, "#C84AFF", { ao: 0 });
      for (const sx of [-1, 1]) v.box(sx * s * 0.2 - 0.06, s * 0.4, h - 0.01, sx * s * 0.2 + 0.06, s * 0.54, h + 0.03, e, { ao: 0 });
      v.box(-0.14, s * 0.1, h, 0.14, s * 0.18, h + 0.04, "#F4F0E0", { ao: 0 });
      return v.geometry();
    }
    case "skitter": {
      // the spider's head, out in front of the body: four amber eyes, pale fangs
      const c = mt("#2E2440", L, 0.25);
      v.box(-0.26, -0.22, 0.38, 0.26, 0.18, 0.86, c, { ao: 0.1 });
      for (let i = 0; i < 4; i++) v.box(-0.2 + i * 0.12, 0.02 + (i % 2) * 0.06, 0.85, -0.14 + i * 0.12, 0.08 + (i % 2) * 0.06, 0.88, i % 3 ? "#FFB03A" : e, { ao: 0 });
      for (const sx of [-1, 1]) v.box(sx * 0.1 - 0.04, -0.34, 0.76, sx * 0.1 + 0.04, -0.16, 0.88, "#E8DCC0");
      v.box(-0.27, 0.16, 0.4, 0.27, 0.2, 0.7, shade(c, 0.12));
      return v.geometry();
    }
    case "gloop": {
      // the face on the cube's front
      const z = 0.62;
      for (const sx of [-1, 1]) { v.box(sx * 0.22 - 0.1, 0.42, z - 0.02, sx * 0.22 + 0.1, 0.62, z + 0.02, "#0E2A3A", { ao: 0 }); v.box(sx * 0.22 - 0.04, 0.5, z, sx * 0.22 + 0.04, 0.58, z + 0.03, "#F4FFFF", { ao: 0 }); }
      v.box(-0.2, 0.18, z - 0.02, 0.2, 0.26, z + 0.02, "#0E2A3A", { ao: 0 }); v.box(-0.12, 0.14, z - 0.02, 0.12, 0.18, z + 0.02, "#0E2A3A", { ao: 0 });
      return v.geometry();
    }
  }
}

function mobTorso(L: MobLook, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), T = L.type, H = j.torsoH;
  const w = j.shX - 0.12;
  switch (T) {
    case "moss": {
      const c = mt("#5E9A3A", L), d = 0.21;
      v.box(-w, 0, -d, w, H, d, shade(c, -0.08), { ao: 0.14 });
      for (let i = 0; i < 5; i++) v.box(-w - 0.02 + (i % 3) * w * 0.7, 0.1 + i * 0.12, d - 0.02, -w + 0.16 + (i % 3) * w * 0.7, 0.24 + i * 0.12, d + 0.03, i % 2 ? shade(c, 0.15) : shade(c, -0.25));
      v.box(-w * 0.5, H * 0.3, -d - 0.03, w * 0.6, H * 0.8, -d + 0.01, shade(c, 0.12));
      v.box(-w + 0.04, H * 0.4, d + 0.02, -w + 0.12, H * 0.48, d + 0.05, "#FF6A8A", { ao: 0 });
      return v.geometry();
    }
    case "bone": {
      const c = mt("#E8E2D0", L, 0.4), d = 0.14, hood = mt("#4E6A3A", L, 0.5);
      v.box(-0.05, 0, -0.05, 0.05, H, 0.05, c);
      for (let i = 0; i < 4; i++) v.box(-w, 0.24 + i * 0.12, -d, w, 0.3 + i * 0.12, d, c);
      v.box(-w - 0.02, H - 0.08, -d, w + 0.02, H, d, shade(c, -0.1));
      v.box(-w * 0.6, 0, -d * 0.8, w * 0.6, 0.12, d * 0.8, shade(c, -0.12));
      // a ragged cape over the shoulders and a quiver of arrows
      v.box(-w - 0.04, H * 0.3, -d - 0.06, w + 0.04, H + 0.02, -d + 0.01, hood);
      for (let i = 0; i < 4; i++) v.box(-w - 0.04 + i * w * 0.62, H * 0.16, -d - 0.06, -w + 0.1 + i * w * 0.62, H * 0.3, -d - 0.02, shade(hood, -0.12));
      v.rotated(0, H * 0.5, -d - 0.04, 0, 0, 0.5, () => { v.box(-0.09, 0.1, -d - 0.2, 0.09, H, -d - 0.06, "#6A4A2E"); for (let i = 0; i < 3; i++) { v.box(-0.06 + i * 0.05, H, -d - 0.16, -0.03 + i * 0.05, H + 0.18, -d - 0.12, "#C8A070"); v.box(-0.07 + i * 0.05, H + 0.14, -d - 0.17, -0.02 + i * 0.05, H + 0.22, -d - 0.11, "#F4F4F4", { ao: 0 }); } });
      return v.geometry();
    }
    case "boomcap": {
      const c = mt("#F0E4C8", L, 0.2), d = 0.24;
      v.box(-w, 0, -d, w, H, d, c, { ao: 0.12 });
      v.box(-w - 0.01, H * 0.2, d - 0.01, w + 0.01, H * 0.36, d + 0.02, "#C8342E", { ao: 0 });
      for (let i = 0; i < 3; i++) v.box(-w + 0.06 + i * w * 0.6, H * 0.5, d, -w + 0.16 + i * w * 0.6, H * 0.7, d + 0.06, "#8A3A1E");
      v.box(-0.04, H * 0.7, d, 0.04, H + 0.08, d + 0.05, "#3A3A3A"); v.box(-0.05, H + 0.06, d + 0.01, 0.05, H + 0.14, d + 0.06, "#FF8A2A", { ao: 0 });
      return v.geometry();
    }
    case "crag": {
      const c = mt("#4A4A54", L, 0.35), d = 0.32, glow = "#FF9A3A";
      v.box(-w, 0, -d, w, H, d, c, { ao: 0.15 });
      v.box(-w - 0.16, H * 0.55, -d - 0.08, -w + 0.16, H + 0.12, d + 0.08, shade(c, 0.08)); v.box(w - 0.16, H * 0.55, -d - 0.08, w + 0.16, H + 0.12, d + 0.08, shade(c, 0.08));
      // crystal spikes on the shoulders and down the back, magma glowing through the cracks
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) v.box(sx * w - 0.05 + sx * (i - 1) * 0.1, H + 0.12, -0.05 + (i - 1) * 0.12, sx * w + 0.05 + sx * (i - 1) * 0.1, H + 0.32 + (i % 2) * 0.14, 0.05 + (i - 1) * 0.12, i % 2 ? "#9AE8FF" : "#C8F4FF");
      for (let i = 0; i < 4; i++) v.box(-0.06, H * 0.25 + i * H * 0.2, -d - 0.12, 0.06, H * 0.35 + i * H * 0.2, -d, "#9AE8FF");
      for (let i = 0; i < 4; i++) v.box(-w * 0.7 + i * w * 0.45, H * 0.2 + (i % 2) * 0.24, d - 0.01, -w * 0.7 + i * w * 0.45 + 0.05, H * 0.48 + (i % 2) * 0.24, d + 0.03, glow, { ao: 0 });
      v.box(-w * 0.5, H * 0.6, d - 0.01, w * 0.2, H * 0.64, d + 0.03, glow, { ao: 0 });
      return v.geometry();
    }
    case "ember": {
      const c = mt("#3A2228", L, 0.2);
      v.box(-0.2, 0, -0.24, 0.2, H, 0.22, c, { ao: 0.1 });
      v.box(-0.14, 0.1, 0.2, 0.14, H - 0.12, 0.26, "#FF8A2A", { ao: 0 });
      v.box(-0.06, -0.1, -0.5, 0.06, 0.12, -0.2, c);
      return v.geometry();
    }
    case "hexer": {
      const robe = mt("#3A2A5A", L, 0.3), d = 0.2;
      v.box(-w, -0.5, -d - 0.04, w, H, d + 0.04, robe, { ao: 0.12 });
      v.box(-w - 0.01, -0.5, d + 0.03, w + 0.01, -0.4, d + 0.06, "#C84AFF", { ao: 0 });
      v.box(-0.06, 0.1, d + 0.04, 0.06, H - 0.06, d + 0.07, "#C84AFF", { ao: 0 });
      for (let i = 0; i < 3; i++) v.box(-w * 0.6 + i * w * 0.5, H * 0.66, d + 0.04, -w * 0.6 + i * w * 0.5 + 0.08, H * 0.74, d + 0.08, "#E8DCC0");
      return v.geometry();
    }
    case "mole": {
      const c = mt("#6A4A36", L, 0.3), d = 0.3;
      v.box(-w, 0, -d, w, H, d, c, { ao: 0.14 });
      v.box(-w * 0.7, 0.1, d - 0.01, w * 0.7, H * 0.7, d + 0.03, shade(c, 0.18));
      v.rotated(0, H / 2, 0, 0, 0, -0.65, () => v.box(-0.05, -H * 0.05, d + 0.02, 0.05, H * 0.95, d + 0.05, "#3A2A1E"));
      return v.geometry();
    }
    case "shell": {
      const c = mt("#3A4A6A", L, 0.35), sh = mt("#2E6A8A", L, 0.4), d = 0.22;
      v.box(-w, 0, -d, w, H, d, c, { ao: 0.12 });
      // the big shell on the back (and over the shoulders): body shots bounce off it
      v.box(-w - 0.12, -0.05, -d - 0.32, w + 0.12, H + 0.2, -d + 0.04, sh, { ao: 0.08 });
      v.box(-w - 0.06, H * 0.2, -d - 0.38, w + 0.06, H + 0.1, -d - 0.3, shade(sh, 0.15));
      v.box(-0.03, -0.05, -d - 0.39, 0.03, H + 0.2, -d - 0.36, shade(sh, -0.3));
      v.box(-w - 0.14, H - 0.08, -d - 0.1, w + 0.14, H + 0.14, d + 0.08, sh);
      return v.geometry();
    }
    case "blink": {
      // a long ragged robe that hangs down to where the legs would be: it floats
      const c = mt("#24304A", L, 0.2), d = 0.18;
      v.box(-w, -0.95, -d, w, H, d, c, { ao: 0.08 });
      for (let i = 0; i < 5; i++) v.box(-w + i * w * 0.48, -1.2 + (i % 2) * 0.14, -d, -w + i * w * 0.48 + w * 0.36, -0.9, d, shade(c, -0.12));
      v.box(-w - 0.03, H * 0.45, -d - 0.03, w + 0.03, H * 0.52, d + 0.03, "#B04AFF", { ao: 0 });
      for (let i = 0; i < 3; i++) v.box(-0.04, -0.6 + i * 0.4, d - 0.01, 0.04, -0.4 + i * 0.4, d + 0.03, "#B04AFF", { ao: 0 });
      return v.geometry();
    }
    case "mite": {
      const c = mt("#5A2A7A", L, 0.2), d = 0.2;
      v.box(-w, 0, -d, w, H, d, c, { ao: 0.1 });
      v.box(-w * 0.5, H * 0.4, d - 0.01, w * 0.5, H * 0.7, d + 0.03, "#C84AFF", { ao: 0 });
      return v.geometry();
    }
    case "skitter": {
      const c = mt("#2E2440", L, 0.25), c2 = mt("#4A2A5A", L, 0.25);
      // thorax, then the big abdomen behind with a glowing amber mark
      v.box(-0.36, -0.22, -0.2, 0.36, 0.26, 0.42, c, { ao: 0.12 });
      v.box(-0.5, -0.18, -1.12, 0.5, 0.48, -0.18, c2, { ao: 0.1 });
      v.box(-0.42, 0.48, -1.0, 0.42, 0.56, -0.3, shade(c2, 0.1));
      v.box(-0.12, 0.5, -0.82, 0.12, 0.58, -0.44, "#FFB03A", { ao: 0 }); v.box(-0.24, 0.5, -0.7, 0.24, 0.58, -0.6, "#FFB03A", { ao: 0 });
      return v.geometry();
    }
    case "gloop": {
      const c = mt("#3AC8E8", L, 0.25);
      v.box(-0.6, 0, -0.6, 0.6, 1.2, 0.6, c, { ao: 0.05, top: shade(c, 0.2) });
      v.box(-0.32, 0.3, -0.32, 0.32, 0.8, 0.32, shade(c, -0.35));
      v.box(-0.61, 0.9, -0.61, -0.4, 1.12, 0.61, shade(c, 0.3), { ao: 0 });
      v.box(0.3, 0.12, -0.61, 0.5, 0.32, 0.61, shade(c, 0.12), { ao: 0 });
      return v.geometry();
    }
  }
}

function mobArm(L: MobLook, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), T = L.type, len = j.armL;
  switch (T) {
    case "skitter": {
      // two legs out to this side (the front pair), splayed and bent down
      const c = mt("#2A2A34", L, 0.25), sx = side;
      for (const z of [0.3, 0.05]) { v.box(sx * 0.0, 0.04, z - 0.05, sx * 0.62, 0.14, z + 0.05, c); v.box(sx * 0.56, -0.56, z - 0.05, sx * 0.68, 0.14, z + 0.05, shade(c, -0.1)); v.box(sx * 0.58, -0.6, z - 0.04, sx * 0.66, -0.5, z + 0.04, "#E8DCC0"); }
      return v.geometry();
    }
    case "gloop": return EMPTY();
    case "ember": {
      // a bat wing out to this side
      const c = mt("#3A2228", L, 0.2), m = "#8A2A1E", sx = side;
      v.box(sx * 0.0, -0.04, -0.06, sx * 1.15, 0.04, 0.06, c);
      for (let i = 0; i < 4; i++) v.box(sx * (0.15 + i * 0.25), -0.5 + Math.abs(i - 1.5) * 0.1, -0.03, sx * (0.38 + i * 0.25), 0.0, 0.03, i % 2 ? m : shade(m, 0.2), { ao: 0 });
      v.box(sx * 1.1, -0.06, -0.06, sx * 1.22, 0.12, 0.06, "#FF8A2A", { ao: 0 });
      return v.geometry();
    }
    default: break;
  }
  const a = T === "crag" ? 0.2 : T === "mole" ? 0.15 : T === "blink" || T === "bone" ? 0.08 : T === "mite" ? 0.1 : 0.12;
  const skin = T === "moss" ? mt("#5E9A3A", L) : T === "bone" ? mt("#E8E2D0", L, 0.4) : T === "boomcap" ? mt("#F0E4C8", L, 0.2) : T === "crag" ? mt("#4A4A54", L, 0.35) : T === "hexer" ? mt("#3A2A5A", L, 0.3) : T === "mole" ? mt("#6A4A36", L, 0.3) : T === "shell" ? mt("#3A4A6A", L, 0.35) : T === "blink" ? mt("#24304A", L, 0.2) : mt("#5A2A7A", L, 0.2);
  v.box(-a, -len * 0.5, -a, a, 0.04, a, skin, { ao: 0.08 });
  v.box(-a + 0.01, -len * 0.9, -a + 0.01, a - 0.01, -len * 0.5, a - 0.01, shade(skin, T === "bone" ? 0 : -0.06));
  v.box(-a, -len, -a, a, -len * 0.9, a, shade(skin, -0.12));
  if (T === "moss") { v.box(-a - 0.02, -len * 0.35, -a - 0.02, a + 0.02, -len * 0.28, a + 0.02, shade(skin, 0.18)); v.box(-a, -len * 0.75, a - 0.01, -a + 0.05, -len * 0.4, a + 0.03, "#3A7A2A"); }
  if (T === "crag") { v.box(-a - 0.06, -len - 0.1, -a - 0.06, a + 0.06, -len * 0.75, a + 0.06, shade(skin, -0.05)); v.box(-a - 0.07, -len * 0.4, a - 0.02, a + 0.07, -len * 0.34, a + 0.07, "#FF9A3A", { ao: 0 }); v.box(-0.04, -0.1, -a - 0.1, 0.04, 0.1, -a, "#9AE8FF"); }
  if (T === "mole") for (let i = 0; i < 3; i++) v.box(-a + 0.02 + i * a * 0.66, -len - 0.12, a - 0.08, -a + 0.07 + i * a * 0.66, -len, a + 0.04, "#F4F0E0");
  if (T === "blink" || T === "moss" || T === "mite") for (let i = 0; i < 3; i++) v.box(-a + 0.02 + i * a * 0.66, -len - 0.07, a - 0.06, -a + 0.05 + i * a * 0.66, -len, a, T === "blink" ? "#C84AFF" : "#E8DCC0");
  if (T === "bone" && side < 0) {
    // the bow in the left hand
    v.box(-0.03, -len - 0.5, 0.06, 0.03, -len + 0.4, 0.12, "#8A5A32");
    v.box(-0.03, -len + 0.36, 0.12, 0.03, -len + 0.42, 0.22, "#8A5A32"); v.box(-0.03, -len - 0.46, 0.12, 0.03, -len - 0.4, 0.22, "#8A5A32");
    v.box(-0.01, -len - 0.42, 0.2, 0.01, -len + 0.38, 0.22, "#E8E2D0", { ao: 0 });
  }
  if (T === "hexer" && side > 0) {
    // the staff with a glowing orb
    v.box(-0.03, -len - 0.5, 0.06, 0.03, -len + 0.7, 0.12, "#4A3A2E");
    v.box(-0.09, -len + 0.7, 0.0, 0.09, -len + 0.88, 0.18, "#C84AFF", { ao: 0 });
  }
  return v.geometry();
}

function mobLeg(L: MobLook, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), T = L.type, len = j.legL;
  switch (T) {
    case "skitter": {
      const c = mt("#2A2A34", L, 0.25), sx = side;
      for (const z of [-0.05, -0.32]) { v.box(0, 0.04, z - 0.05, sx * 0.66, 0.14, z + 0.05, c); v.box(sx * 0.6, -0.56, z - 0.05, sx * 0.72, 0.14, z + 0.05, shade(c, -0.1)); }
      return v.geometry();
    }
    case "gloop": return EMPTY();
    case "ember": { const c = "#3A2A1E"; v.box(-0.04, -len, -0.04, 0.04, 0, 0.04, c); v.box(-0.06, -len - 0.04, -0.02, 0.06, -len + 0.02, 0.1, "#E8DCC0"); return v.geometry(); }
    case "blink": return EMPTY();
    default: break;
  }
  const a = T === "crag" ? 0.2 : T === "bone" ? 0.08 : T === "boomcap" ? 0.13 : T === "mole" ? 0.16 : T === "mite" ? 0.11 : 0.15;
  const c = T === "moss" ? shade(mt("#5E9A3A", L), -0.15) : T === "bone" ? mt("#E8E2D0", L, 0.4) : T === "boomcap" ? mt("#E8DCC0", L, 0.2) : T === "crag" ? mt("#3E3E48", L, 0.35) : T === "hexer" ? mt("#2E2048", L, 0.3) : T === "mole" ? mt("#5A3E2E", L, 0.3) : T === "shell" ? mt("#2E3A54", L, 0.35) : mt("#4A2266", L, 0.2);
  v.box(-a, -len + 0.12, -a, a, 0, a, c, { ao: 0.12 });
  v.box(-a - 0.01, -len, -a - 0.02, a + 0.01, -len + 0.14, a + 0.06, shade(c, -0.2));
  if (T === "crag") v.box(-a - 0.05, -len, -a - 0.05, a + 0.05, -len + 0.22, a + 0.1, shade(c, -0.1));
  if (T === "moss" && side > 0) v.box(-a, -len * 0.5, a - 0.01, a, -len * 0.4, a + 0.03, "#3A7A2A");
  return v.geometry();
}

export function mobParts(L: MobLook): Parts {
  const j = mobJoints(L.body);
  return { head: mobHead(L), torso: mobTorso(L, j), armL: mobArm(L, j, -1), armR: mobArm(L, j, 1), legL: mobLeg(L, j, -1), legR: mobLeg(L, j, 1), j };
}
export function mobLook(type: MobType, body: Body, w: World): MobLook {
  return { type, body, tint: w.mob.tint, k: w.mob.k, eye: type === "blink" ? "#E08AFF" : w.mob.eye, world: w.id };
}

// ------------------------------------------------------------------ bosses: the same bodies, huge, crowned and glowing
export function bossParts(kind: BossKind, w: World): { parts: Parts; body: Body } {
  const base: Record<BossKind, [MobType, Body]> = { golem: ["crag", "big"], queen: ["skitter", "spider"], colossus: ["crag", "big"], monarch: ["gloop", "cube"], herald: ["blink", "tall"] };
  const [type, body] = base[kind];
  const L: MobLook = { type, body, tint: w.boss.color, k: 0.7, eye: w.accent, world: w.id };
  const p = mobParts(L);
  // a crown, horns or a halo of crystals on top
  const v = new Vox(), A = w.accent, c = w.boss.color;
  const top = kind === "queen" ? 0.2 : kind === "monarch" ? 1.2 : kind === "herald" ? 0.6 : 0.64;
  const zc = kind === "queen" ? 0.62 : 0;
  if (kind === "monarch" || kind === "golem") {
    for (let i = 0; i < 5; i++) v.box(-0.4 + i * 0.18, top, zc - 0.05, -0.32 + i * 0.18, top + 0.24 + (i % 2) * 0.12, zc + 0.05, "#FFC23A");
    v.box(-0.42, top - 0.02, zc - 0.07, 0.42, top + 0.08, zc + 0.07, "#FFC23A"); v.box(-0.06, top + 0.04, zc + 0.04, 0.06, top + 0.14, zc + 0.09, A, { ao: 0 });
  } else if (kind === "colossus" || kind === "herald") {
    for (const sx of [-1, 1]) { v.box(sx * 0.3 - 0.07, top, -0.07, sx * 0.3 + 0.07, top + 0.22, 0.07, shade(c, 0.4)); v.box(sx * 0.4 - 0.05, top + 0.18, -0.05, sx * 0.4 + 0.05, top + 0.42, 0.05, shade(c, 0.5)); v.box(sx * 0.46 - 0.03, top + 0.4, -0.03, sx * 0.46 + 0.03, top + 0.54, 0.03, A, { ao: 0 }); }
  } else {
    for (let i = 0; i < 5; i++) v.box(-0.24 + i * 0.12, top + 0.18, 0.5 + (i % 2) * 0.05, -0.18 + i * 0.12, top + 0.3 + (i % 2) * 0.08, 0.58 + (i % 2) * 0.05, A, { ao: 0 });
  }
  p.head = merge([p.head, v.geometry()]);
  return { parts: p, body };
}

// ------------------------------------------------------------------ guns (grip at the origin, barrel along +z)
export function gunGeo(id: GunId, color: string): THREE.BufferGeometry {
  const v = new Vox(), m = "#3A3A44", m2 = "#24242C", m3 = "#55555F", wood = "#8A5A32", wood2 = "#6A4426";
  const barrel = (len: number, r: number, y = 0, c = m2, z0 = 0.1) => v.box(-r, y - r, z0, r, y + r, z0 + len, c);
  const sight = (z: number, y: number) => { v.box(-0.012, y, z - 0.02, 0.012, y + 0.035, z + 0.02, m2); };
  switch (id) {
    case "pebble":
      v.box(-0.04, -0.03, -0.08, 0.04, 0.06, 0.24, m3); v.box(-0.041, 0.0, -0.06, 0.041, 0.055, 0.22, m2);
      v.box(-0.035, -0.2, -0.08, 0.035, -0.02, 0.02, wood); v.box(-0.03, -0.12, 0.02, 0.03, -0.06, 0.06, m2);
      barrel(0.04, 0.018, 0.025, m2, 0.24); sight(0.2, 0.06); sight(-0.05, 0.06); v.box(-0.01, 0.062, 0.19, 0.01, 0.072, 0.21, color, { ao: 0 });
      break;
    case "buzz":
      v.box(-0.05, -0.05, -0.18, 0.05, 0.07, 0.3, m); v.box(-0.04, -0.3, 0.06, 0.04, -0.05, 0.14, m2); v.box(-0.035, -0.2, -0.16, 0.035, -0.04, -0.06, m2);
      v.box(-0.03, -0.02, -0.42, 0.03, 0.04, -0.18, m3); v.box(-0.04, -0.06, -0.44, 0.04, 0.06, -0.4, m2);
      barrel(0.16, 0.025, 0.01, m2, 0.3); for (let i = 0; i < 3; i++) v.box(-0.052, 0.0, 0.0 + i * 0.08, 0.052, 0.04, 0.03 + i * 0.08, m2);
      v.box(-0.03, 0.07, -0.08, 0.03, 0.1, 0.12, color, { ao: 0 });
      break;
    case "blockbuster":
      v.box(-0.06, -0.06, -0.42, 0.06, 0.06, 0.12, wood); v.box(-0.065, -0.08, -0.24, 0.065, 0.065, -0.02, wood2);
      for (const x of [-0.035, 0.035]) v.box(x - 0.032, -0.03, 0.12, x + 0.032, 0.045, 0.78, m2);
      v.box(-0.07, -0.09, 0.28, 0.07, -0.03, 0.56, wood); v.box(-0.06, 0.045, 0.6, 0.06, 0.06, 0.76, m);
      v.box(-0.03, -0.16, -0.06, 0.03, -0.06, 0.02, m2); sight(0.74, 0.06);
      break;
    case "cobble":
      v.box(-0.055, -0.065, -0.2, 0.055, 0.07, 0.38, m); v.box(-0.045, -0.3, 0.08, 0.045, -0.06, 0.2, m2); v.rotated(0, -0.2, 0.14, 0, 0.25, 0, () => v.box(-0.04, -0.34, 0.1, 0.04, -0.2, 0.2, m2));
      v.box(-0.035, -0.2, -0.18, 0.035, -0.05, -0.08, m2); v.box(-0.05, -0.08, -0.56, 0.05, 0.06, -0.2, "#5A4A3A"); v.box(-0.055, -0.14, -0.6, 0.055, 0.07, -0.54, m2);
      v.box(-0.03, 0.07, -0.06, 0.03, 0.14, 0.2, m2); v.box(-0.04, 0.13, -0.02, 0.04, 0.17, 0.1, "#1A1A22"); v.box(-0.025, 0.135, 0.095, 0.025, 0.165, 0.105, color, { ao: 0 });
      barrel(0.3, 0.024, 0.01, m2, 0.38); v.box(-0.04, -0.04, 0.38, 0.04, 0.04, 0.5, m3); v.box(-0.03, -0.03, 0.68, 0.03, 0.03, 0.74, m2);
      break;
    case "twins":
      v.box(-0.045, -0.04, -0.08, 0.045, 0.06, 0.24, m); v.box(-0.04, -0.22, -0.04, 0.04, -0.04, 0.06, m2); v.box(-0.035, -0.3, -0.02, 0.035, -0.22, 0.04, color, { ao: 0 });
      barrel(0.08, 0.022, 0.01, m2, 0.24); v.box(-0.03, 0.06, 0.0, 0.03, 0.08, 0.2, color, { ao: 0 });
      break;
    case "longshot":
      v.box(-0.05, -0.07, -0.62, 0.05, 0.05, 0.3, "#3A4A3A"); v.box(-0.055, -0.16, -0.5, 0.055, -0.04, -0.2, "#3A4A3A"); v.box(-0.04, -0.24, -0.12, 0.04, -0.06, -0.04, m2);
      v.box(-0.045, 0.05, -0.2, 0.045, 0.14, 0.24, m2); v.box(-0.055, 0.04, -0.24, 0.055, 0.15, -0.18, m); v.box(-0.055, 0.04, 0.18, 0.055, 0.15, 0.26, m);
      v.box(-0.035, 0.06, 0.255, 0.035, 0.13, 0.262, "#3AF0FF", { ao: 0 }); barrel(0.62, 0.02, 0.0, m2, 0.3); v.box(-0.035, -0.035, 0.88, 0.035, 0.035, 0.96, m);
      for (const x of [-0.06, 0.06]) v.rotated(x, -0.05, 0.5, 0, 0.3 * Math.sign(x), 0, () => v.box(x - 0.012, -0.24, 0.48, x + 0.012, -0.05, 0.5, m2));
      break;
    case "drum":
      v.box(-0.075, -0.085, -0.4, 0.075, 0.085, 0.4, m); v.box(-0.12, -0.3, -0.02, 0.12, -0.06, 0.24, "#5A5A3A"); for (let i = 0; i < 4; i++) v.box(-0.122, -0.28 + i * 0.06, 0.0, 0.122, -0.26 + i * 0.06, 0.22, "#6A6A44");
      v.box(-0.04, -0.22, -0.2, 0.04, -0.06, -0.1, m2); v.box(-0.06, -0.1, -0.66, 0.06, 0.07, -0.4, wood);
      barrel(0.42, 0.034, 0.02, m2, 0.4); for (let i = 0; i < 5; i++) v.box(-0.05, -0.05, 0.42 + i * 0.07, 0.05, 0.09, 0.45 + i * 0.07, m3);
      v.box(-0.06, 0.085, -0.12, 0.06, 0.16, 0.12, m2); v.box(-0.02, 0.16, 0.02, 0.02, 0.2, 0.06, color, { ao: 0 });
      break;
    case "pumpkin":
      v.box(-0.06, -0.08, -0.36, 0.06, 0.06, 0.1, wood); v.box(-0.04, -0.22, -0.16, 0.04, -0.06, -0.06, m2);
      v.box(-0.11, -0.11, 0.06, 0.11, 0.11, 0.56, m); v.box(-0.12, -0.12, 0.1, 0.12, 0.12, 0.16, "#3A7A2A"); v.box(-0.12, -0.12, 0.44, 0.12, 0.12, 0.5, "#3A7A2A");
      v.box(-0.09, -0.09, 0.56, 0.09, 0.09, 0.6, "#FF8A2A", { ao: 0 }); v.box(-0.03, 0.11, 0.2, 0.03, 0.16, 0.4, m2);
      break;
    case "crystal":
      v.box(-0.07, -0.08, -0.26, 0.07, 0.08, 0.28, "#3A2A5A"); v.box(-0.04, -0.24, -0.08, 0.04, -0.06, 0.02, m2);
      for (let i = 0; i < 3; i++) v.box(-0.1, -0.1, 0.06 + i * 0.1, 0.1, 0.1, 0.1 + i * 0.1, "#B88A3A");
      v.box(-0.035, -0.035, 0.28, 0.035, 0.035, 0.44, color, { ao: 0 }); v.box(-0.06, -0.06, 0.44, 0.06, 0.06, 0.52, "#F4E8FF", { ao: 0 });
      v.rotated(0, 0.1, 0.0, 0, 0, 0.4, () => v.box(-0.03, 0.08, -0.12, 0.03, 0.2, 0.04, color, { ao: 0 }));
      break;
    case "frost":
      v.box(-0.07, -0.08, -0.26, 0.07, 0.08, 0.32, "#D8E8F4"); v.box(-0.05, 0.08, -0.14, 0.05, 0.2, 0.12, "#5AB8E8"); v.box(-0.04, -0.24, -0.08, 0.04, -0.06, 0.02, m2);
      barrel(0.18, 0.05, 0, "#8AF0FF", 0.32); v.box(-0.07, -0.07, 0.5, 0.07, 0.07, 0.54, "#F4FCFF", { ao: 0 });
      break;
    case "lava":
      v.box(-0.07, -0.08, -0.26, 0.07, 0.08, 0.3, "#5A2A1E"); v.box(-0.08, -0.28, -0.12, 0.08, -0.08, 0.1, "#FFD23F"); v.box(-0.04, -0.22, -0.22, 0.04, -0.06, -0.12, m2);
      barrel(0.22, 0.045, 0, m2, 0.3); v.box(-0.02, -0.02, 0.52, 0.02, 0.02, 0.56, "#FF8A2A", { ao: 0 }); v.box(-0.06, 0.08, -0.04, 0.06, 0.12, 0.2, "#FF5A1E", { ao: 0 });
      break;
    case "thunder":
      v.box(-0.06, -0.08, -0.4, 0.06, 0.08, 0.3, "#2A2A3A"); v.box(-0.04, -0.24, -0.12, 0.04, -0.06, -0.02, m2);
      for (const x of [-0.05, 0.05]) v.box(x - 0.02, -0.04, 0.2, x + 0.02, 0.04, 0.88, "#5A5A6A");
      v.box(-0.02, -0.02, 0.2, 0.02, 0.02, 0.86, color, { ao: 0 }); v.box(-0.03, 0.08, -0.06, 0.03, 0.14, 0.2, m2);
      for (let i = 0; i < 3; i++) v.box(-0.065, -0.085, -0.3 + i * 0.12, 0.065, 0.085, -0.26 + i * 0.12, color, { ao: 0 });
      break;
    case "minigun":
      v.box(-0.12, -0.12, -0.3, 0.12, 0.12, 0.12, m); v.box(-0.05, -0.3, -0.12, 0.05, -0.12, -0.02, m2); v.box(-0.05, 0.12, -0.24, 0.05, 0.22, 0.0, m2);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; v.box(Math.cos(a) * 0.07 - 0.02, Math.sin(a) * 0.07 - 0.02, 0.12, Math.cos(a) * 0.07 + 0.02, Math.sin(a) * 0.07 + 0.02, 0.8, m2); }
      v.box(-0.1, -0.1, 0.5, 0.1, 0.1, 0.56, m); v.box(-0.1, -0.1, 0.76, 0.1, 0.1, 0.8, m);
      break;
    case "bazooka":
      v.box(-0.12, -0.12, -0.5, 0.12, 0.12, 0.6, "#4A6A3A"); v.box(-0.04, -0.28, -0.06, 0.04, -0.12, 0.06, m2); v.box(-0.14, -0.14, 0.58, 0.14, 0.14, 0.64, m2);
      v.box(-0.07, -0.07, 0.62, 0.07, 0.07, 0.66, color, { ao: 0 }); v.box(-0.05, 0.12, -0.1, 0.05, 0.22, 0.1, m2); v.box(-0.13, -0.13, -0.52, 0.13, 0.13, -0.46, "#FFD23F");
      break;
    case "star":
      v.box(-0.08, -0.08, -0.3, 0.08, 0.08, 0.3, "#F0F0F4"); v.box(-0.11, -0.11, 0.06, 0.11, 0.11, 0.2, color, { ao: 0 });
      barrel(0.3, 0.04, 0, "#C8CCD8", 0.3); v.box(-0.03, -0.03, 0.6, 0.03, 0.03, 0.64, color, { ao: 0 }); v.box(-0.04, -0.24, -0.08, 0.04, -0.08, 0.02, m2);
      break;
    case "tnt":
      v.box(-0.15, -0.15, -0.36, 0.15, 0.15, 0.5, "#C8342E"); for (let i = 0; i < 3; i++) v.box(-0.155, -0.04, -0.2 + i * 0.24, 0.155, 0.04, -0.08 + i * 0.24, "#F4F0E6");
      v.box(-0.1, -0.1, 0.5, 0.1, 0.1, 0.62, m2); v.box(-0.05, -0.3, -0.06, 0.05, -0.15, 0.04, m2); v.box(-0.04, 0.15, 0.0, 0.04, 0.24, 0.08, "#FFD23F", { ao: 0 });
      break;
  }
  return v.geometry();
}
/** where the muzzle is on each gun (z along the barrel) */
export const MUZZLE_Z: Record<GunId, number> = {
  pebble: 0.3, buzz: 0.48, blockbuster: 0.8, cobble: 0.76, twins: 0.34, longshot: 0.98, drum: 0.84, pumpkin: 0.62, crystal: 0.52, frost: 0.54, lava: 0.56, thunder: 0.9,
  minigun: 0.82, bazooka: 0.66, star: 0.64, tnt: 0.64,
};

/** a first-person forearm (sleeve, cuff, glove with a thumb), pointing along +z from the elbow */
export function fpArmGeo(L: HeroLook, side: number): THREE.BufferGeometry {
  const v = new Vox(), a = 0.07;
  const sleeve = L.gear === "knight" ? L.gearC : L.shirt;
  v.box(-a, -a, -0.36, a, a, 0.02, sleeve, { ao: 0.06 });
  v.box(-a - 0.006, -a - 0.006, -0.02, a + 0.006, a + 0.006, 0.04, L.shirt2, { ao: 0 });
  const wrist = L.gear === "robot" || L.gear === "knight" ? L.glove : L.skin;
  v.box(-a + 0.008, -a + 0.008, 0.04, a - 0.008, a - 0.008, 0.12, wrist);
  v.box(-a - 0.004, -a - 0.01, 0.12, a + 0.004, a + 0.004, 0.24, L.glove);
  v.box(side * (a - 0.01), -0.02, 0.14, side * (a + 0.03), 0.04, 0.22, shade(L.glove, -0.1));
  for (let i = 0; i < 4; i++) v.box(-a + i * 0.036, a - 0.006, 0.2, -a + i * 0.036 + 0.03, a + 0.012, 0.25, shade(L.glove, 0.1));
  if (L.gear === "knight" || L.gear === "viking") v.box(-a - 0.02, -a - 0.02, -0.12, a + 0.02, a + 0.02, -0.04, L.gearC);
  if (L.gear === "robot") v.box(-a - 0.01, a - 0.01, -0.2, a + 0.01, a + 0.02, -0.12, L.accent, { ao: 0 });
  return v.geometry();
}
/** the knife in the right hand (first person) */
export function knifeGeo(): THREE.BufferGeometry {
  const v = new Vox();
  v.box(-0.022, -0.03, -0.1, 0.022, 0.03, 0.04, "#3A2A1E");
  v.box(-0.04, -0.04, 0.04, 0.04, 0.04, 0.06, "#8A8A96");
  v.box(-0.008, -0.03, 0.06, 0.008, 0.035, 0.32, "#D8DCE4");
  v.box(-0.009, 0.025, 0.06, 0.009, 0.035, 0.28, "#F4F8FF", { ao: 0 });
  v.box(-0.008, -0.03, 0.3, 0.008, 0.0, 0.34, "#D8DCE4");
  return v.geometry();
}
