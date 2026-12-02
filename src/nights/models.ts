// Last Block Standing — the characters, built from voxels. Every body is six parts (head, torso, two arms, two legs)
// with its pivot at the joint, so the rig can walk, run, swing, flinch and fall them; faces, hair, hats, clothes,
// rips, ribs, goo stains, pouches and buckles are all little blocks on top. Heroes get their own look (hair style,
// head gear, shirt details, backpack / medbag / jetpack / cape…), zombies are dressed by their world (caps, hard hats,
// clown wigs, cowboy hats, mummy wraps, space helmets…) and shaped by their kind (thin runners, bloated boomers,
// riot armour, the screamer's huge jaw, the tank's giant arm). Bosses are the same kit, much bigger and much uglier.
// Guns are voxel models too.
import * as THREE from "three";
import { Vox } from "./vox";
import { mix, shade } from "./util";
import type { HeroLook, GunId } from "./gear";
import type { Build, ZType } from "./zombies";
import type { BossKind, World, ZHat } from "./worlds";

export interface Joints { hipY: number; hipX: number; torsoH: number; shX: number; shY: number; armL: number; legL: number; headS: number }
export interface Parts { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; armL: THREE.BufferGeometry; armR: THREE.BufferGeometry; legL: THREE.BufferGeometry; legR: THREE.BufferGeometry; j: Joints }
export const PART_KEYS = ["head", "torso", "armL", "armR", "legL", "legR"] as const;
export type PartKey = (typeof PART_KEYS)[number];

const BASE: Joints = { hipY: 0.8, hipX: 0.17, torsoH: 0.72, shX: 0.46, shY: 0.66, armL: 0.7, legL: 0.8, headS: 0.56 };
function joints(b: Build | "hero", big = 1): Joints {
  const j = { ...BASE };
  if (b === "thin") { j.shX = 0.41; j.hipX = 0.15; j.armL = 0.78; j.legL = 0.84; j.hipY = 0.84; }
  if (b === "fat") { j.shX = 0.6; j.hipX = 0.22; j.torsoH = 0.8; }
  if (b === "big") { j.shX = 0.7; j.hipX = 0.24; j.torsoH = 0.86; j.armL = 0.92; }
  if (big !== 1) { j.shX *= big; j.hipX *= big; }
  return j;
}

// ------------------------------------------------------------------ heads
function face(v: Vox, s: number, eye: string, skin: string, o: { zombie?: boolean; glow?: string; mouth?: string; jaw?: boolean } = {}) {
  const z = s / 2 + 0.005, ey = s * 0.52;
  if (o.zombie) {
    // one glowing eye, one dark socket, a jagged mouth with teeth
    v.box(-s * 0.32, ey, z - 0.02, -s * 0.1, ey + s * 0.16, z + 0.02, o.glow ?? eye, { ao: 0 });
    v.box(-s * 0.26, ey + s * 0.04, z, -s * 0.18, ey + s * 0.1, z + 0.035, "#FFFFFF", { ao: 0 });
    v.box(s * 0.1, ey - s * 0.02, z - 0.02, s * 0.32, ey + s * 0.14, z + 0.015, "#1A1418", { ao: 0 });
    v.box(s * 0.16, ey + s * 0.02, z, s * 0.24, ey + s * 0.08, z + 0.03, "#C83A2E", { ao: 0 });
    const my = s * (o.jaw ? 0.08 : 0.18), mh = s * (o.jaw ? 0.26 : 0.12);
    v.box(-s * 0.3, my, z - 0.02, s * 0.3, my + mh, z + 0.015, "#3A1418", { ao: 0 });
    for (let i = 0; i < 5; i++) { const x = -s * 0.24 + i * s * 0.12; v.box(x, my + mh - s * 0.06, z, x + s * 0.06, my + mh, z + 0.03, "#F4ECD0", { ao: 0 }); }
    for (let i = 0; i < 4; i++) { const x = -s * 0.18 + i * s * 0.12; v.box(x, my, z, x + s * 0.06, my + s * 0.05, z + 0.03, "#E8DCB8", { ao: 0 }); }
    // a scar and a dark stain
    v.box(s * 0.32, s * 0.3, z - 0.01, s * 0.36, s * 0.7, z + 0.02, shade(skin, -0.35), { ao: 0 });
    v.box(-s * 0.46, s * 0.12, z - 0.01, -s * 0.36, s * 0.3, z + 0.015, shade(skin, -0.25), { ao: 0 });
    return;
  }
  // a hero: two eyes with a highlight, brows, a small smile, rosy cheeks
  for (const sx of [-1, 1]) {
    v.box(sx * s * 0.14 - s * 0.07, ey, z - 0.01, sx * s * 0.14 + s * 0.07, ey + s * 0.16, z + 0.02, eye, { ao: 0 });
    v.box(sx * s * 0.14 - s * 0.05, ey + s * 0.08, z, sx * s * 0.14 - s * 0.01, ey + s * 0.14, z + 0.03, "#FFFFFF", { ao: 0 });
    v.box(sx * s * 0.14 - s * 0.09, ey + s * 0.22, z - 0.01, sx * s * 0.14 + s * 0.09, ey + s * 0.26, z + 0.02, shade(skin, -0.45), { ao: 0 });
    v.box(sx * s * 0.3 - s * 0.05, ey - s * 0.12, z - 0.01, sx * s * 0.3 + s * 0.05, ey - s * 0.06, z + 0.012, mix(skin, "#FF6A7A", 0.35), { ao: 0 });
  }
  v.box(-s * 0.12, s * 0.2, z - 0.01, s * 0.12, s * 0.25, z + 0.02, o.mouth ?? "#7A2A2A", { ao: 0 });
  v.box(-s * 0.16, s * 0.25, z - 0.01, -s * 0.12, s * 0.29, z + 0.02, o.mouth ?? "#7A2A2A", { ao: 0 });
  v.box(s * 0.12, s * 0.25, z - 0.01, s * 0.16, s * 0.29, z + 0.02, o.mouth ?? "#7A2A2A", { ao: 0 });
}

function heroHead(L: HeroLook): THREE.BufferGeometry {
  const v = new Vox(), s = 0.56, h = s / 2;
  v.box(-h, 0, -h, h, s, h, L.skin, { ao: 0.1 });
  v.box(-0.08, -0.06, -0.08, 0.08, 0.02, 0.08, L.skin);
  face(v, s, L.eye, L.skin);
  // ears
  v.box(-h - 0.05, s * 0.36, -0.06, -h, s * 0.56, 0.06, shade(L.skin, -0.06));
  v.box(h, s * 0.36, -0.06, h + 0.05, s * 0.56, 0.06, shade(L.skin, -0.06));
  const hc = L.hair, hd = shade(hc, -0.2);
  switch (L.hairStyle) {
    case "short": v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s + 0.06, h + 0.02, hc); v.box(-h - 0.03, s * 0.42, -h - 0.03, h + 0.03, s * 0.86, -h + 0.14, hd); v.box(-h - 0.03, s * 0.55, -h, -h + 0.04, s * 0.86, h - 0.1, hc); v.box(h - 0.04, s * 0.55, -h, h + 0.03, s * 0.86, h - 0.1, hc); break;
    case "buns": v.box(-h - 0.02, s * 0.78, -h - 0.02, h + 0.02, s + 0.05, h + 0.02, hc); v.box(-h - 0.03, s * 0.3, -h - 0.03, h + 0.03, s * 0.84, -h + 0.12, hd); for (const sx of [-1, 1]) v.box(sx * h * 0.62 - 0.13, s + 0.02, -0.13, sx * h * 0.62 + 0.13, s + 0.26, 0.13, hc); v.box(-h - 0.03, s * 0.5, -h, -h + 0.04, s * 0.84, h - 0.12, hc); v.box(h - 0.04, s * 0.5, -h, h + 0.03, s * 0.84, h - 0.12, hc); break;
    case "beard": v.box(-h - 0.02, s * 0.82, -h - 0.02, h + 0.02, s + 0.04, h + 0.02, hc); v.box(-h - 0.02, -0.04, h - 0.06, h + 0.02, s * 0.3, h + 0.07, hc); v.box(-h - 0.02, -0.04, -h + 0.04, -h + 0.06, s * 0.5, h + 0.02, hd); v.box(h - 0.06, -0.04, -h + 0.04, h + 0.02, s * 0.5, h + 0.02, hd); v.box(-s * 0.2, s * 0.26, h + 0.03, s * 0.2, s * 0.34, h + 0.08, hd); break;
    case "spiky": v.box(-h - 0.02, s * 0.78, -h - 0.02, h + 0.02, s + 0.03, h + 0.02, hc); for (let i = 0; i < 6; i++) { const x = -h + 0.06 + (i % 3) * 0.17, zz = i < 3 ? 0.06 : -0.16; v.rotated(x + 0.06, s, zz, 0, (i < 3 ? 0.35 : -0.25), (i % 3 - 1) * 0.3, () => v.box(x, s, zz - 0.07, x + 0.12, s + 0.2, zz + 0.07, i % 2 ? hc : shade(hc, 0.1))); } v.box(-h - 0.03, s * 0.5, -h - 0.03, h + 0.03, s * 0.84, -h + 0.1, hd); break;
    case "ponytail": v.box(-h - 0.02, s * 0.8, -h - 0.02, h + 0.02, s + 0.05, h + 0.02, hc); v.box(-h - 0.03, s * 0.4, -h - 0.03, h + 0.03, s * 0.86, -h + 0.1, hd); v.box(-0.09, s * 0.1, -h - 0.2, 0.09, s * 0.78, -h - 0.03, hc); v.box(-0.06, s * 0.66, -h - 0.08, 0.06, s * 0.8, -h, L.gearC); break;
    case "mop": v.box(-h - 0.04, s * 0.72, -h - 0.04, h + 0.04, s + 0.08, h + 0.04, hc); v.box(-h - 0.04, s * 0.66, h - 0.02, h + 0.04, s * 0.8, h + 0.06, shade(hc, 0.08)); v.box(-h - 0.05, s * 0.3, -h - 0.05, h + 0.05, s * 0.8, -h + 0.16, hd); break;
    case "bob": v.box(-h - 0.03, s * 0.8, -h - 0.03, h + 0.03, s + 0.05, h + 0.03, hc); v.box(-h - 0.05, s * 0.2, -h - 0.04, -h + 0.05, s * 0.85, h - 0.04, hc); v.box(h - 0.05, s * 0.2, -h - 0.04, h + 0.05, s * 0.85, h - 0.04, hc); v.box(-h - 0.04, s * 0.2, -h - 0.05, h + 0.04, s * 0.85, -h + 0.08, hd); v.box(-h, s * 0.78, h - 0.02, 0.05, s * 0.9, h + 0.04, hc); break;
    case "mohawk": v.box(-0.08, s, -h, 0.08, s + 0.24, h, hc); break;
    default: break;
  }
  const g = L.gearC;
  switch (L.gear) {
    case "cap": v.box(-h - 0.04, s * 0.84, -h - 0.04, h + 0.04, s + 0.1, h + 0.04, g); v.box(-h - 0.02, s * 0.84, h, h + 0.02, s * 0.9, h + 0.22, shade(g, -0.15)); v.box(-0.08, s * 0.92, h + 0.02, 0.08, s + 0.04, h + 0.05, "#F4F4F4"); break;
    case "capback": v.box(-h - 0.04, s * 0.84, -h - 0.04, h + 0.04, s + 0.1, h + 0.04, g); v.box(-h - 0.02, s * 0.82, -h - 0.22, h + 0.02, s * 0.88, -h, shade(g, -0.15)); break;
    case "hardhat": v.box(-h - 0.06, s * 0.82, -h - 0.06, h + 0.06, s * 0.88, h + 0.06, g); v.box(-h + 0.02, s * 0.88, -h + 0.02, h - 0.02, s + 0.14, h - 0.02, g); v.box(-0.04, s + 0.14, -h + 0.04, 0.04, s + 0.18, h - 0.04, shade(g, 0.2)); break;
    case "goggles": v.box(-h - 0.03, s * 0.7, -h - 0.03, h + 0.03, s * 0.8, h + 0.03, "#2E2E36"); for (const sx of [-1, 1]) { v.box(sx * 0.13 - 0.1, s * 0.68, h + 0.02, sx * 0.13 + 0.1, s * 0.86, h + 0.07, "#5A5A66"); v.box(sx * 0.13 - 0.07, s * 0.71, h + 0.06, sx * 0.13 + 0.07, s * 0.83, h + 0.08, g, { ao: 0 }); } break;
    case "headband": v.box(-h - 0.03, s * 0.72, -h - 0.03, h + 0.03, s * 0.82, h + 0.03, g); v.box(-0.05, s * 0.5, -h - 0.16, 0.05, s * 0.78, -h - 0.02, g); break;
    case "astro": v.box(-h - 0.1, -0.06, -h - 0.1, h + 0.1, s + 0.12, h + 0.1, "#E8ECF4", { skip: "pz" }); v.box(-h - 0.1, -0.06, h + 0.06, h + 0.1, s * 0.22, h + 0.1, "#E8ECF4"); v.box(-h - 0.1, s * 0.92, h + 0.06, h + 0.1, s + 0.12, h + 0.1, "#E8ECF4"); v.box(-h - 0.1, s * 0.22, h + 0.06, -h + 0.02, s * 0.92, h + 0.1, "#E8ECF4"); v.box(h - 0.02, s * 0.22, h + 0.06, h + 0.1, s * 0.92, h + 0.1, "#E8ECF4"); v.box(-0.04, s + 0.12, -0.04, 0.04, s + 0.3, 0.04, "#8A8A96"); v.box(-0.06, s + 0.3, -0.06, 0.06, s + 0.36, 0.06, g, { ao: 0 }); break;
    case "firehelm": v.box(-h - 0.05, s * 0.82, -h - 0.16, h + 0.05, s * 0.88, h + 0.08, g); v.box(-h + 0.01, s * 0.88, -h + 0.01, h - 0.01, s + 0.16, h - 0.01, g); v.box(-0.12, s * 0.9, h - 0.02, 0.12, s + 0.12, h + 0.04, "#FFD23F"); v.box(-0.04, s + 0.16, -h + 0.04, 0.04, s + 0.22, h - 0.04, shade(g, -0.2)); break;
    case "hood": v.box(-h - 0.06, s * 0.1, -h - 0.08, h + 0.06, s + 0.12, -h + 0.1, g); v.box(-h - 0.06, s * 0.1, -h - 0.08, -h + 0.04, s + 0.12, h + 0.02, g); v.box(h - 0.04, s * 0.1, -h - 0.08, h + 0.06, s + 0.12, h + 0.02, g); v.box(-h - 0.06, s * 0.86, -h - 0.08, h + 0.06, s + 0.12, h + 0.06, g); v.box(-h + 0.02, s * 0.16, h - 0.01, h - 0.02, s * 0.38, h + 0.03, L.accent === "#7CFF4F" ? "#1A1A24" : shade(L.skin, -0.1)); v.box(-h + 0.02, s * 0.36, h + 0.02, h - 0.02, s * 0.4, h + 0.04, L.accent, { ao: 0 }); break;
    default: break;
  }
  return v.geometry();
}

function heroTorso(L: HeroLook, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), w = j.shX - 0.12 + (L.big ? 0.04 : 0), H = j.torsoH, d = 0.19 * (L.big ?? 1);
  v.box(-w, 0, -d, w, H, d, L.shirt, { ao: 0.12 });
  // collar, a zip or stripes in the second colour, a logo, the belt
  v.box(-0.14, H - 0.06, -d - 0.01, 0.14, H, d + 0.01, shade(L.shirt, -0.12));
  if (L.extra === "vest") {
    v.box(-w - 0.02, 0.14, -d - 0.03, w + 0.02, H - 0.04, d + 0.03, L.extraC);
    v.box(-w - 0.03, 0.3, -d - 0.04, w + 0.03, 0.36, d + 0.04, L.shirt2, { ao: 0 }); v.box(-w - 0.03, 0.5, -d - 0.04, w + 0.03, 0.56, d + 0.04, L.shirt2, { ao: 0 });
  } else if (L.extra === "armor") {
    v.box(-w - 0.03, 0.12, d - 0.02, w + 0.03, H - 0.08, d + 0.05, L.extraC); for (let i = 0; i < 3; i++) v.box(-w, 0.18 + i * 0.16, d + 0.04, w, 0.24 + i * 0.16, d + 0.07, L.shirt);
    v.box(-w - 0.03, 0.12, -d - 0.05, w + 0.03, H - 0.08, -d + 0.02, L.extraC);
  } else {
    v.box(-0.03, 0.1, d - 0.01, 0.03, H - 0.06, d + 0.02, L.shirt2, { ao: 0 });
    v.box(-w - 0.01, 0.44, -d - 0.01, w + 0.01, 0.5, d + 0.01, L.shirt2, { ao: 0 });
    v.box(w * 0.3, 0.52, d, w * 0.7, 0.62, d + 0.02, L.accent, { ao: 0 });
  }
  v.box(-w - 0.01, 0, -d - 0.01, w + 0.01, 0.08, d + 0.01, "#2A2A30");
  v.box(-0.06, 0.01, d, 0.06, 0.07, d + 0.025, "#D8C060", { ao: 0 });
  switch (L.extra) {
    case "backpack": v.box(-w * 0.75, 0.12, -d - 0.24, w * 0.75, H - 0.06, -d, L.extraC); v.box(-w * 0.6, 0.16, -d - 0.3, w * 0.6, 0.42, -d - 0.22, shade(L.extraC, -0.15)); v.box(-w * 0.75, H - 0.14, -d - 0.26, w * 0.75, H - 0.06, -d - 0.2, shade(L.extraC, 0.15)); for (const sx of [-1, 1]) v.box(sx * w * 0.6 - 0.04, 0.1, d - 0.01, sx * w * 0.6 + 0.04, H, d + 0.025, shade(L.extraC, -0.3)); break;
    case "medbag": v.box(w - 0.02, 0.06, -0.16, w + 0.16, 0.36, 0.16, L.extraC); v.box(w + 0.15, 0.14, -0.05, w + 0.17, 0.28, 0.05, "#FFFFFF", { ao: 0 }); v.box(w + 0.15, 0.18, -0.09, w + 0.17, 0.24, 0.09, "#FFFFFF", { ao: 0 }); v.rotated(0, H / 2, 0, 0, 0, -0.7, () => v.box(-0.03, -H * 0.1, d, 0.03, H * 0.95, d + 0.03, shade(L.extraC, -0.3))); break;
    case "jetpack": for (const sx of [-1, 1]) { v.box(sx * 0.17 - 0.13, 0.08, -d - 0.3, sx * 0.17 + 0.13, H - 0.04, -d - 0.04, L.extraC); v.box(sx * 0.17 - 0.09, -0.08, -d - 0.26, sx * 0.17 + 0.09, 0.08, -d - 0.08, "#5A5A66"); v.box(sx * 0.17 - 0.06, -0.1, -d - 0.23, sx * 0.17 + 0.06, -0.06, -d - 0.11, L.accent, { ao: 0 }); } v.box(-0.06, 0.3, -d - 0.32, 0.06, 0.5, -d - 0.28, L.shirt2, { ao: 0 }); break;
    case "tank": v.box(-0.15, 0.06, -d - 0.32, 0.15, H, -d - 0.02, L.extraC); v.box(-0.06, H, -d - 0.22, 0.06, H + 0.1, -d - 0.12, "#8A8A96"); v.box(-0.15, 0.3, -d - 0.33, 0.15, 0.36, -d - 0.01, "#FFE14A", { ao: 0 }); break;
    case "toolbelt": for (let i = 0; i < 4; i++) { const x = -w + 0.04 + i * (w * 2 - 0.08) / 3.2; v.box(x, -0.1, d - 0.04, x + 0.14, 0.1, d + 0.1, L.extraC); } v.box(w * 0.4, -0.2, d + 0.02, w * 0.5, 0.06, d + 0.06, "#B8B8C0"); break;
    case "scarf": v.box(-w + 0.04, H - 0.14, -d - 0.04, w - 0.04, H + 0.02, d + 0.06, L.extraC); v.box(w * 0.2, H * 0.4, d + 0.02, w * 0.5, H - 0.04, d + 0.08, L.extraC); v.box(-0.12, H * 0.3, -d - 0.12, 0.04, H - 0.04, -d - 0.04, shade(L.extraC, -0.12)); break;
    case "cape": v.box(-w - 0.02, -0.5, -d - 0.08, w + 0.02, H, -d - 0.02, L.extraC); v.box(-w - 0.03, -0.52, -d - 0.09, w + 0.03, -0.46, -d - 0.01, L.shirt2, { ao: 0 }); break;
    default: break;
  }
  return v.geometry();
}

function heroArm(L: HeroLook, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), a = 0.12 * (L.big ?? 1), len = j.armL;
  const sleeve = L.extra === "armor" ? L.extraC : L.extra === "vest" ? L.shirt : L.shirt;
  v.box(-a, -len * 0.55, -a, a, 0.04, a, sleeve, { ao: 0.08 });
  v.box(-a - 0.005, -len * 0.55, -a - 0.005, a + 0.005, -len * 0.49, a + 0.005, L.shirt2, { ao: 0 });
  const lower = L.gear === "astro" || L.gear === "firehelm" || L.extra === "armor" ? sleeve : L.skin;
  v.box(-a + 0.01, -len * 0.86, -a + 0.01, a - 0.01, -len * 0.55, a - 0.01, lower);
  const glove = L.gear === "astro" ? L.shirt2 : L.gear === "firehelm" ? "#5A4A2A" : L.extra === "armor" ? "#2A2A30" : L.skin;
  v.box(-a, -len, -a, a, -len * 0.86, a, glove);
  if (L.extra === "armor") v.box(-a - 0.04, -0.06, -a - 0.04, a + 0.04, 0.1, a + 0.04, side > 0 ? L.shirt : L.extraC);
  return v.geometry();
}
function heroLeg(L: HeroLook, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), a = 0.15 * (L.big ?? 1), len = j.legL;
  v.box(-a, -len + 0.14, -a, a, 0, a, L.pants, { ao: 0.12 });
  v.box(-a + 0.02, -len + 0.32, a - 0.01, a - 0.02, -len + 0.4, a + 0.02, shade(L.pants, -0.15));
  v.box(-a - 0.01, -len, -a - 0.02, a + 0.01, -len + 0.14, a + 0.08, L.shoes);
  v.box(-a - 0.015, -len, a - 0.02, a + 0.015, -len + 0.05, a + 0.09, shade(L.shoes, -0.3));
  return v.geometry();
}

export function heroParts(L: HeroLook): Parts {
  const j = joints("hero", L.big ?? 1);
  if (L.big) { j.torsoH *= 1.04; }
  return { head: heroHead(L), torso: heroTorso(L, j), armL: heroArm(L, j, -1), armR: heroArm(L, j, 1), legL: heroLeg(L, j), legR: heroLeg(L, j), j };
}

// ------------------------------------------------------------------ zombies
export interface ZLook { type: ZType; build: Build; skin: string; cloth: string; cloth2: string; pants: string; hat: ZHat; eye: string; world: string }
function zHat(v: Vox, hat: ZHat, s: number, c: string, skin: string) {
  const h = s / 2;
  switch (hat) {
    case "cap": v.box(-h - 0.03, s * 0.84, -h - 0.03, h + 0.03, s + 0.08, h + 0.03, c); v.rotated(0, s * 0.86, h, 0, 0.2, 0.15, () => v.box(-h, s * 0.84, h, h, s * 0.9, h + 0.2, shade(c, -0.2))); break;
    case "beanie": v.box(-h - 0.03, s * 0.74, -h - 0.03, h + 0.03, s + 0.1, h + 0.03, c); v.box(-h - 0.04, s * 0.72, -h - 0.04, h + 0.04, s * 0.82, h + 0.04, shade(c, -0.15)); v.box(-0.06, s + 0.1, -0.06, 0.06, s + 0.18, 0.06, shade(c, 0.3)); break;
    case "hardhat": v.box(-h - 0.06, s * 0.82, -h - 0.06, h + 0.06, s * 0.88, h + 0.06, "#FFC23A"); v.box(-h + 0.02, s * 0.88, -h + 0.02, h - 0.02, s + 0.12, h - 0.02, "#FFC23A"); break;
    case "helmet": v.box(-h - 0.05, s * 0.66, -h - 0.05, h + 0.05, s + 0.1, h + 0.05, "#4A5A32"); v.box(-h - 0.06, s * 0.64, -h - 0.06, h + 0.06, s * 0.72, h + 0.06, "#3A4A26"); v.box(-0.2, s * 0.8, h + 0.04, 0.2, s * 0.9, h + 0.07, "#2A2A30"); break;
    case "hood": v.box(-h - 0.06, s * 0.08, -h - 0.08, h + 0.06, s + 0.1, -h + 0.12, c); v.box(-h - 0.06, s * 0.08, -h, -h + 0.04, s + 0.1, h, c); v.box(h - 0.04, s * 0.08, -h, h + 0.06, s + 0.1, h, c); v.box(-h - 0.06, s * 0.84, -h, h + 0.06, s + 0.1, h + 0.04, c); break;
    case "clown": for (const sx of [-1, 1]) v.box(sx * h - 0.12, s * 0.5, -h, sx * h + 0.12, s * 0.95, h * 0.6, "#FF5A2A"); v.box(-0.07, s * 0.36, h, 0.07, s * 0.5, h + 0.1, "#FF2A2A", { ao: 0 }); v.box(-0.08, s + 0.0, -0.08, 0.08, s + 0.26, 0.08, "#3A8AE8"); v.box(-0.03, s + 0.26, -0.03, 0.03, s + 0.32, 0.03, "#FFD23F", { ao: 0 }); break;
    case "cowboy": v.box(-h - 0.16, s * 0.84, -h - 0.16, h + 0.16, s * 0.9, h + 0.16, "#7A5A3A"); v.box(-h + 0.04, s * 0.9, -h + 0.04, h - 0.04, s + 0.18, h - 0.04, "#7A5A3A"); v.box(-h + 0.03, s * 0.9, -h + 0.03, h - 0.03, s * 0.98, h - 0.03, "#3A2A1E"); break;
    case "bandana": v.box(-h - 0.03, s * 0.78, -h - 0.03, h + 0.03, s + 0.04, h + 0.03, c); v.box(-0.06, s * 0.6, -h - 0.14, 0.06, s * 0.86, -h - 0.02, c); break;
    case "crown": v.box(-h + 0.02, s, -h + 0.02, h - 0.02, s + 0.12, h - 0.02, "#FFC23A"); for (let i = 0; i < 4; i++) { const x = -h + 0.04 + i * (s - 0.08) / 3.4; v.box(x, s + 0.12, h - 0.06, x + 0.08, s + 0.22, h - 0.02, "#FFC23A"); } v.box(-0.04, s + 0.04, h - 0.03, 0.04, s + 0.1, h, "#E8343A", { ao: 0 }); break;
    case "wrap": for (let i = 0; i < 6; i++) { const y = s * (0.08 + i * 0.16); v.rotated(0, y, 0, 0, 0, (i % 2 ? 0.08 : -0.06), () => v.box(-h - 0.03, y, -h - 0.03, h + 0.03, y + s * 0.09, h + 0.03, i % 2 ? "#E8DCC0" : "#D0C4A4")); } break;
    case "fishbowl": v.box(-h - 0.1, -0.04, -h - 0.1, h + 0.1, s + 0.12, -h + 0.02, "#E8ECF4"); v.box(-h - 0.1, -0.04, -h - 0.1, -h - 0.02, s + 0.12, h + 0.1, "#E8ECF4"); v.box(h + 0.02, -0.04, -h - 0.1, h + 0.1, s + 0.12, h + 0.1, "#E8ECF4"); v.box(-h - 0.1, s + 0.04, -h - 0.1, h + 0.1, s + 0.12, h + 0.1, "#E8ECF4"); v.box(-h + 0.04, s * 0.7, h + 0.06, -h + 0.2, s * 0.86, h + 0.1, "#9AE8FF", { ao: 0 }); break;
    case "tophat": v.box(-h - 0.08, s * 0.88, -h - 0.08, h + 0.08, s * 0.94, h + 0.08, "#16161E"); v.box(-h + 0.06, s * 0.94, -h + 0.06, h - 0.06, s + 0.34, h - 0.06, "#16161E"); v.box(-h + 0.055, s * 1.0, -h + 0.055, h - 0.055, s * 1.06, h - 0.055, "#8A2E3A"); break;
    case "hazmat": v.box(-h - 0.06, -0.04, -h - 0.06, h + 0.06, s + 0.08, h + 0.04, "#FFD23F", { skip: "pz" }); v.box(-h + 0.02, s * 0.36, h + 0.03, h - 0.02, s * 0.86, h + 0.07, "#3A4A4A"); v.box(-0.1, s * 0.06, h + 0.04, 0.1, s * 0.3, h + 0.16, "#2A2A30"); break;
    case "straw": v.box(-h - 0.14, s * 0.86, -h - 0.14, h + 0.14, s * 0.92, h + 0.14, "#E8C870"); v.box(-h + 0.06, s * 0.92, -h + 0.06, h - 0.06, s + 0.1, h - 0.06, "#E8C870"); v.box(-h + 0.05, s * 0.92, -h + 0.05, h - 0.05, s * 0.98, h - 0.05, "#C8342E"); break;
    case "horns": for (const sx of [-1, 1]) { v.box(sx * h * 0.6 - 0.06, s, -0.06, sx * h * 0.6 + 0.06, s + 0.16, 0.06, "#E8DCC8"); v.box(sx * h * 0.75 - 0.04, s + 0.14, -0.04, sx * h * 0.75 + 0.04, s + 0.26, 0.04, "#F4ECDC"); } break;
    default: {
      // messy hair tufts and a patch of brain
      const hc = shade(skin, -0.55);
      v.box(-h - 0.02, s * 0.86, -h - 0.02, -0.04, s + 0.04, h - 0.1, hc); v.box(0.1, s * 0.9, -h - 0.02, h + 0.02, s + 0.03, 0.08, hc);
      v.box(-0.02, s * 0.95, 0.0, 0.2, s + 0.06, h - 0.04, "#E87A9A");
      v.box(0.04, s + 0.05, 0.04, 0.12, s + 0.08, h - 0.08, "#C84A6A");
    }
  }
}
function zombieHead(Z: ZLook): THREE.BufferGeometry {
  const v = new Vox(), s = Z.build === "small" ? 0.62 : 0.56, h = s / 2;
  const jaw = Z.type === "screamer";
  v.box(-h, jaw ? -0.1 : 0, -h, h, s, h, Z.skin, { ao: 0.12 });
  v.box(-0.08, -0.06, -0.08, 0.08, 0.02, 0.08, Z.skin);
  face(v, s, Z.eye, Z.skin, { zombie: true, glow: Z.eye, jaw });
  if (Z.type === "spitter") { v.box(-h - 0.05, 0.02, -h * 0.6, h + 0.05, s * 0.36, h * 0.9, mix(Z.skin, "#E8E83A", 0.4)); v.box(-0.08, -0.1, h - 0.02, 0.0, 0.08, h + 0.04, "#C8E83A", { ao: 0 }); }
  if (Z.type === "armored") { v.box(-h - 0.06, s * 0.5, -h - 0.06, h + 0.06, s + 0.1, h + 0.06, "#1E2A3A"); v.box(-h - 0.02, s * 0.46, h + 0.02, h + 0.02, s * 0.9, h + 0.08, "#5A8AB0", { ao: 0 }); v.box(-h - 0.07, s * 0.46, -h - 0.07, h + 0.07, s * 0.54, h + 0.07, "#121A26"); return v.geometry(); }
  zHat(v, Z.type === "tank" || Z.type === "brute" ? "none" : Z.hat, s, Z.cloth2, Z.skin);
  if (Z.type === "boomer") for (let i = 0; i < 3; i++) v.box(-h + 0.08 + i * 0.16, s * 0.1 + i * 0.12, h - 0.04, -h + 0.16 + i * 0.16, s * 0.18 + i * 0.12, h + 0.04, "#E8A83A", { ao: 0 });
  return v.geometry();
}
function zombieTorso(Z: ZLook, j: Joints): THREE.BufferGeometry {
  const v = new Vox(), w = j.shX - 0.12, H = j.torsoH, d = Z.build === "fat" || Z.build === "big" ? 0.28 : Z.build === "thin" ? 0.16 : 0.2;
  const torn = shade(Z.cloth, -0.25), goo = "#3A5A1E";
  v.box(-w, 0, -d, w, H, d, Z.cloth, { ao: 0.14 });
  // rips showing skin and ribs, stains, a dangling strip of cloth
  v.box(w * 0.1, H * 0.3, d - 0.01, w * 0.8, H * 0.7, d + 0.02, Z.skin, { ao: 0 });
  for (let i = 0; i < 3; i++) v.box(w * 0.18, H * 0.36 + i * 0.09, d + 0.01, w * 0.72, H * 0.4 + i * 0.09, d + 0.035, "#E8DCC0", { ao: 0 });
  v.box(-w * 0.8, H * 0.12, d - 0.01, -w * 0.3, H * 0.3, d + 0.015, goo, { ao: 0 });
  v.box(-w * 0.6, H * 0.6, -d - 0.02, -w * 0.1, H * 0.85, -d + 0.01, Z.skin, { ao: 0 });
  v.box(-w + 0.02, -0.12, d - 0.06, -w + 0.12, 0.04, d + 0.01, torn);
  v.box(-w - 0.01, H - 0.06, -d - 0.01, w + 0.01, H, d + 0.01, shade(Z.cloth, 0.12));
  if (Z.world === "neon") { v.box(-0.04, H * 0.25, d, 0.04, H - 0.05, d + 0.03, "#C8263A"); v.box(-0.06, H - 0.1, d, 0.06, H - 0.04, d + 0.035, "#8A1A2A"); }
  if (Z.world === "docks" || Z.world === "refinery") { v.box(-w - 0.01, H * 0.5, -d - 0.02, w + 0.01, H * 0.58, d + 0.02, "#E8E8E8", { ao: 0 }); }
  if (Z.world === "base") { v.box(-w - 0.02, H * 0.1, -d - 0.03, w + 0.02, H * 0.9, d + 0.03, "#4A5A32"); v.box(-w * 0.6, H * 0.2, d + 0.02, -w * 0.1, H * 0.42, d + 0.07, "#3A4A26"); v.box(w * 0.1, H * 0.2, d + 0.02, w * 0.6, H * 0.42, d + 0.07, "#3A4A26"); }
  if (Z.type === "boomer") { v.box(-w - 0.08, -0.06, d - 0.04, w + 0.08, H * 0.75, d + 0.22, mix(Z.skin, "#C8A83A", 0.25)); for (let i = 0; i < 5; i++) v.box(-w + i * w * 0.45, 0.06 + (i % 2) * 0.2, d + 0.2, -w + i * w * 0.45 + 0.1, 0.14 + (i % 2) * 0.2, d + 0.25, "#FF8A2A", { ao: 0 }); }
  if (Z.type === "armored") { v.box(-w - 0.04, 0.06, -d - 0.05, w + 0.04, H - 0.04, d + 0.06, "#1E2A3A"); v.box(-w * 0.8, H * 0.5, d + 0.05, w * 0.8, H * 0.64, d + 0.08, "#E8E8EE", { ao: 0 }); v.box(-w - 0.05, H - 0.16, -d - 0.06, w + 0.05, H, d + 0.07, "#121A26"); }
  if (Z.type === "tank" || Z.type === "brute") { v.box(-w - 0.14, H * 0.55, -d - 0.06, -w + 0.12, H + 0.1, d + 0.06, Z.skin); v.box(w - 0.12, H * 0.55, -d - 0.06, w + 0.14, H + 0.1, d + 0.06, Z.skin); for (let i = 0; i < 4; i++) v.box(-w * 0.6 + i * w * 0.4, H * 0.62, -d - 0.12, -w * 0.6 + i * w * 0.4 + 0.08, H * 0.9, -d - 0.04, "#E8DCC0"); }
  if (Z.type === "leaper") { for (let i = 0; i < 4; i++) v.box(-0.05, H * 0.2 + i * 0.12, -d - 0.08, 0.05, H * 0.28 + i * 0.12, -d, "#E8DCC0"); }
  return v.geometry();
}
function zombieArm(Z: ZLook, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), big = Z.type === "tank" && side > 0 ? 1.7 : 1, a = (Z.build === "thin" ? 0.1 : Z.build === "fat" || Z.build === "big" ? 0.15 : 0.12) * big, len = j.armL * (Z.type === "leaper" ? 1.15 : 1) * (big > 1 ? 1.15 : 1);
  const sleeve = Z.type === "armored" ? "#1E2A3A" : Z.cloth;
  v.box(-a, -len * 0.45, -a, a, 0.04, a, sleeve, { ao: 0.08 });
  v.box(-a + 0.01, -len * 0.88, -a + 0.01, a - 0.01, -len * 0.45, a - 0.01, Z.skin);
  v.box(-a + 0.02, -len * 0.62, a - 0.02, a - 0.02, -len * 0.56, a + 0.01, shade(Z.skin, -0.3), { ao: 0 });
  v.box(-a, -len, -a, a, -len * 0.88, a, shade(Z.skin, -0.08));
  // claws
  for (let i = 0; i < 3; i++) v.box(-a + 0.02 + i * a * 0.66, -len - 0.07, a - 0.06, -a + 0.06 + i * a * 0.66, -len, a, "#E8DCC0");
  if (side < 0) v.box(-a - 0.01, -len * 0.5, -a - 0.01, a + 0.01, -len * 0.4, a + 0.01, shade(sleeve, -0.25));
  if (Z.type === "armored") v.box(-a - 0.03, -0.1, -a - 0.03, a + 0.03, 0.08, a + 0.03, "#121A26");
  return v.geometry();
}
function zombieLeg(Z: ZLook, j: Joints, side: number): THREE.BufferGeometry {
  const v = new Vox(), a = Z.build === "thin" ? 0.13 : Z.build === "fat" || Z.build === "big" ? 0.18 : 0.15, len = j.legL;
  v.box(-a, -len + 0.14, -a, a, 0, a, Z.pants, { ao: 0.12 });
  if (side > 0) { v.box(-a + 0.01, -len + 0.1, -a + 0.01, a - 0.01, -len + 0.36, a - 0.01, Z.skin); v.box(-a - 0.01, -len, -a, a + 0.01, -len + 0.1, a + 0.06, shade(Z.skin, -0.1)); }
  else { v.box(-a - 0.01, -len, -a - 0.02, a + 0.01, -len + 0.14, a + 0.07, "#3A2E26"); v.box(-a + 0.02, -len + 0.3, a - 0.01, a, -len + 0.44, a + 0.02, shade(Z.pants, -0.3)); }
  return v.geometry();
}
export function zombieParts(Z: ZLook): Parts {
  const j = joints(Z.build);
  return { head: zombieHead(Z), torso: zombieTorso(Z, j), armL: zombieArm(Z, j, -1), armR: zombieArm(Z, j, 1), legL: zombieLeg(Z, j, -1), legR: zombieLeg(Z, j, 1), j };
}
/** a zombie look for a world: variant 0/1 changes the clothes */
export function zombieLook(type: ZType, w: World, variant: number, build: Build): ZLook {
  const z = w.zombie, k = variant * 3 + type.length;
  return {
    type, build, world: w.id,
    skin: type === "boomer" ? mix(z.skin[k % z.skin.length], "#C8C83A", 0.2) : type === "tank" ? shade(z.skin[0], -0.12) : z.skin[k % z.skin.length],
    cloth: z.cloth[k % z.cloth.length], cloth2: z.cloth[(k + 1) % z.cloth.length], pants: z.pants[k % z.pants.length],
    hat: z.hat[(k + variant) % z.hat.length], eye: z.eye,
  };
}

// ------------------------------------------------------------------ survivors (rescue) and the boss
export function survivorLook(i: number): HeroLook {
  const shirts = ["#E8A33A", "#3AA8E8", "#E8436A", "#7CC84A", "#B08AE8", "#F4F4F4"], skins = ["#F2C8A0", "#8A5A3A", "#D8A07A", "#E8C09A", "#6A4A32"], hairs = ["#3A2A1E", "#E8C84A", "#16161E", "#A84A2A", "#8A8A96"];
  return { skin: skins[i % skins.length], hair: hairs[(i * 3) % hairs.length], hairStyle: (["short", "bob", "mop", "ponytail", "short"] as const)[i % 5], gear: "none", gearC: "#FFFFFF", shirt: shirts[i % shirts.length], shirt2: "#F4F4F4", pants: ["#3A4A7A", "#5A4A3A", "#2E2E38"][i % 3], shoes: "#3A3A48", accent: "#FFD23F", extra: i % 3 === 0 ? "backpack" : "scarf", extraC: shirts[(i + 2) % shirts.length], eye: "#1E1E2A" };
}
export function bossParts(kind: BossKind, w: World): Parts {
  const Z = zombieLook("tank", w, 1, "big");
  Z.skin = shade(w.boss.color, 0.1); Z.cloth = shade(w.boss.color, -0.35); Z.cloth2 = w.accent; Z.pants = shade(w.boss.color, -0.5);
  const p = zombieParts(Z);
  // extra horror on top: spikes, glowing pustules, a crown for queens
  const v = new Vox(), s = 0.56, h = s / 2;
  v.box(-h, 0, -h, h, s, h, Z.skin, { ao: 0.12 });
  face(v, s, w.accent, Z.skin, { zombie: true, glow: w.accent, jaw: kind === "abom" || kind === "queen" });
  if (kind === "queen") zHat(v, "crown", s, w.accent, Z.skin);
  else if (kind === "colossus" || kind === "titan") zHat(v, "horns", s, w.accent, Z.skin);
  else for (let i = 0; i < 5; i++) v.box(-h + 0.04 + i * 0.1, s, -0.04 - (i % 2) * 0.1, -h + 0.1 + i * 0.1, s + 0.1 + (i % 2) * 0.08, 0.04, "#E8DCC0");
  p.head.dispose(); p.head = v.geometry();
  const t = new Vox(), j = p.j, W = j.shX - 0.12, H = j.torsoH;
  t.box(-W, 0, -0.3, W, H, 0.3, Z.cloth, { ao: 0.14 });
  t.box(-W * 0.7, H * 0.2, 0.28, W * 0.7, H * 0.8, 0.34, Z.skin, { ao: 0 });
  for (let i = 0; i < 6; i++) t.box(-W + 0.06 + (i % 3) * W * 0.66, H * 0.3 + Math.floor(i / 3) * H * 0.35, 0.33, -W + 0.18 + (i % 3) * W * 0.66, H * 0.42 + Math.floor(i / 3) * H * 0.35, 0.38, w.accent, { ao: 0 });
  for (let i = 0; i < 5; i++) t.box(-W * 0.8 + i * W * 0.4, H * 0.7, -0.42, -W * 0.8 + i * W * 0.4 + 0.1, H + 0.16, -0.3, "#E8DCC0");
  t.box(-W - 0.16, H * 0.5, -0.32, -W + 0.14, H + 0.12, 0.32, Z.skin); t.box(W - 0.14, H * 0.5, -0.32, W + 0.16, H + 0.12, 0.32, Z.skin);
  p.torso.dispose(); p.torso = t.geometry();
  return p;
}

// ------------------------------------------------------------------ guns (held in the right hand, barrel along +z)
export function gunGeo(id: GunId, color: string): THREE.BufferGeometry {
  const v = new Vox(), m = "#3A3A44", m2 = "#24242C", wood = "#8A5A32";
  const barrel = (len: number, r: number, y = 0, c = m2) => v.box(-r, y - r, 0.1, r, y + r, 0.1 + len, c);
  switch (id) {
    case "blaster": v.box(-0.05, -0.05, -0.08, 0.05, 0.06, 0.26, m); v.box(-0.045, -0.2, -0.06, 0.045, -0.04, 0.04, m2); barrel(0.2, 0.03, 0.01); v.box(-0.02, 0.06, 0.1, 0.02, 0.08, 0.14, color, { ao: 0 }); break;
    case "rattler": v.box(-0.06, -0.06, -0.12, 0.06, 0.07, 0.34, m); v.box(-0.04, -0.3, 0.02, 0.04, -0.05, 0.1, m2); v.box(-0.04, -0.18, -0.14, 0.04, -0.04, -0.04, m2); barrel(0.16, 0.03, 0.0); break;
    case "boomstick": v.box(-0.06, -0.06, -0.3, 0.06, 0.06, 0.2, wood); for (const x of [-0.035, 0.035]) v.box(x - 0.03, -0.03, 0.2, x + 0.03, 0.04, 0.72, m2); v.box(-0.05, -0.08, 0.26, 0.05, -0.03, 0.5, wood); break;
    case "ranger": v.box(-0.06, -0.07, -0.34, 0.06, 0.07, 0.36, m); v.box(-0.04, -0.28, 0.06, 0.04, -0.06, 0.16, m2); v.box(-0.03, 0.07, -0.02, 0.03, 0.14, 0.18, m2); barrel(0.34, 0.025, 0.01); v.box(-0.05, -0.05, 0.36, 0.05, 0.03, 0.5, m2); break;
    case "twins": v.box(-0.05, -0.05, -0.06, 0.05, 0.06, 0.24, m); v.box(-0.04, -0.22, -0.02, 0.04, -0.04, 0.06, m2); barrel(0.1, 0.025); v.box(-0.03, 0.06, 0.0, 0.03, 0.08, 0.2, color, { ao: 0 }); break;
    case "hammer": v.box(-0.08, -0.09, -0.36, 0.08, 0.09, 0.4, m); v.box(-0.1, -0.26, -0.02, 0.1, -0.06, 0.2, "#5A5A3A"); barrel(0.42, 0.035, 0.02); for (let i = 0; i < 4; i++) v.box(-0.05, -0.06, 0.42 + i * 0.08, 0.05, 0.1, 0.45 + i * 0.08, m); v.box(-0.06, 0.09, -0.1, 0.06, 0.16, 0.1, m2); break;
    case "thumper": v.box(-0.07, -0.08, -0.24, 0.07, 0.06, 0.12, wood); v.box(-0.11, -0.11, 0.06, 0.11, 0.11, 0.56, m); v.box(-0.08, -0.08, 0.56, 0.08, 0.08, 0.6, color, { ao: 0 }); break;
    case "arc": v.box(-0.07, -0.08, -0.22, 0.07, 0.08, 0.3, "#3A4A6A"); for (let i = 0; i < 3; i++) v.box(-0.1, -0.1, 0.06 + i * 0.1, 0.1, 0.1, 0.1 + i * 0.1, "#B88A3A"); v.box(-0.03, -0.03, 0.3, 0.03, 0.03, 0.5, color, { ao: 0 }); break;
    case "frost": v.box(-0.07, -0.08, -0.22, 0.07, 0.08, 0.32, "#D8E8F4"); v.box(-0.05, 0.08, -0.12, 0.05, 0.2, 0.12, "#5AB8E8"); barrel(0.18, 0.05, 0, "#8AF0FF"); break;
    case "flamer": v.box(-0.07, -0.08, -0.24, 0.07, 0.08, 0.3, "#C8342E"); v.box(-0.07, -0.26, -0.1, 0.07, -0.08, 0.1, "#FFD23F"); barrel(0.22, 0.045, 0, m2); v.box(-0.02, -0.02, 0.5, 0.02, 0.02, 0.54, "#FF8A2A", { ao: 0 }); break;
    case "rail": v.box(-0.06, -0.08, -0.36, 0.06, 0.08, 0.3, "#2A2A3A"); for (const x of [-0.05, 0.05]) v.box(x - 0.02, -0.04, 0.2, x + 0.02, 0.04, 0.86, "#5A5A6A"); v.box(-0.02, -0.02, 0.2, 0.02, 0.02, 0.84, color, { ao: 0 }); v.box(-0.03, 0.08, -0.06, 0.03, 0.14, 0.2, m2); break;
    case "plasma": v.box(-0.09, -0.09, -0.24, 0.09, 0.09, 0.36, "#2A3A2A"); v.box(-0.06, 0.09, -0.1, 0.06, 0.18, 0.2, color, { ao: 0 }); barrel(0.16, 0.06, 0, "#3A5A3A"); v.box(-0.04, -0.04, 0.5, 0.04, 0.04, 0.53, color, { ao: 0 }); break;
    case "minigun": v.box(-0.12, -0.12, -0.3, 0.12, 0.12, 0.12, m); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; v.box(Math.cos(a) * 0.07 - 0.02, Math.sin(a) * 0.07 - 0.02, 0.12, Math.cos(a) * 0.07 + 0.02, Math.sin(a) * 0.07 + 0.02, 0.8, m2); } v.box(-0.1, -0.1, 0.5, 0.1, 0.1, 0.56, m); break;
    case "rocket": v.box(-0.12, -0.12, -0.5, 0.12, 0.12, 0.6, "#4A5A32"); v.box(-0.04, -0.26, -0.06, 0.04, -0.12, 0.06, m2); v.box(-0.14, -0.14, 0.58, 0.14, 0.14, 0.64, m2); v.box(-0.07, -0.07, 0.62, 0.07, 0.07, 0.66, color, { ao: 0 }); break;
    case "laser": v.box(-0.08, -0.08, -0.3, 0.08, 0.08, 0.3, "#F0F0F4"); v.box(-0.11, -0.11, 0.06, 0.11, 0.11, 0.2, color, { ao: 0 }); barrel(0.3, 0.04, 0, "#C8CCD8"); v.box(-0.03, -0.03, 0.6, 0.03, 0.03, 0.64, color, { ao: 0 }); break;
    case "doom": v.box(-0.15, -0.15, -0.36, 0.15, 0.15, 0.5, "#2A1A3A"); for (let i = 0; i < 3; i++) v.box(-0.17, -0.17, -0.1 + i * 0.2, 0.17, 0.17, -0.04 + i * 0.2, color, { ao: 0 }); v.box(-0.1, -0.1, 0.5, 0.1, 0.1, 0.62, m2); break;
  }
  return v.geometry();
}
