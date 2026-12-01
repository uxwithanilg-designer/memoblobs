// Every model in Horde Breakers, built from the faceted kit. Characters are rigged: each vertex knows its body part
// (torso, head, left / right arm, left / right leg) and that part's pivot, so the rig material swings arms and legs,
// nods heads and flaps wings on the graphics card — a whole horde animates as one instanced mesh. The soldiers wear
// their leader's helmet and trim, with "@a" uniform and "@b" skin per soldier; zombies wear "@a" shirts and "@b"
// trousers per zombie. Also here: the five bosses, the roadside world (houses, towers, barns, silos, corn, cacti,
// mesas, gas stations, pines, cabins, containers, cranes, cypress, shacks, tents, the big wheel, maples, labs, tanks,
// ruins, graves, crypts, dead trees, cars, buses, lamps, fences, billboards, rocks, hedges), barricades, cages,
// barrels, crates, gates, pickups and the special weapons' shells.
import * as THREE from "three";
import { box, cone, cyl, ico, merge, mirror, paint, plate, sph, tor, at, shadeY, type G } from "./kit";
import type { BossKind, Prop, Region } from "../regions";
import type { ZKind } from "../stages";

const P2 = Math.PI / 2;
const DARK = "#2A2C32", METAL = "#5A6068", WOOD = "#6A4A32";
/** parts: 0 torso (still), 1 head, 2 left arm, 3 right arm, 4 left leg, 5 right leg */
export function rig(g: G, part: number, px = 0, py = 0, pz = 0): G {
  const n = g.attributes.position.count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = part; a[i * 4 + 1] = px; a[i * 4 + 2] = py; a[i * 4 + 3] = pz; }
  g.setAttribute("rig", new THREE.BufferAttribute(a, 4));
  return g;
}
function rigAll(parts: G[]): G { for (const p of parts) if (!p.attributes.rig) rig(p, 0); return merge(parts); }

// ---------------------------------------------------------------- soldiers
export interface HeroLook { helmet: string; trim: string; skin?: string }
/** a soldier, facing +z, feet at y = 0, about 1.8 m tall, rifle held at the ready */
export function soldierGeo(h: HeroLook, leader = false): G {
  const p: G[] = [];
  const S = 1;
  // legs (pivot at the hips), boots
  for (const [s, part] of [[-1, 4], [1, 5]] as const) {
    p.push(rig(box(0.24, 0.78, 0.28, "@a", 0.15 * s, 0.5, 0, 0, 0, 0), part, 0.15 * s, 0.9, 0));
    p.push(rig(box(0.28, 0.18, 0.4, DARK, 0.15 * s, 0.09, 0.05), part, 0.15 * s, 0.9, 0));
    p.push(rig(box(0.26, 0.12, 0.3, h.trim, 0.15 * s, 0.68, 0.01), part, 0.15 * s, 0.9, 0));
  }
  // torso: belt, vest, pouches, backpack
  p.push(box(0.56, 0.6, 0.34, "@a", 0, 1.2, 0), box(0.6, 0.12, 0.38, DARK, 0, 0.92, 0), box(0.62, 0.48, 0.42, h.trim, 0, 1.24, 0.01));
  p.push(box(0.14, 0.14, 0.08, "#4A5034", -0.16, 1.1, 0.24), box(0.14, 0.14, 0.08, "#4A5034", 0.16, 1.1, 0.24), box(0.44, 0.5, 0.24, "#5A5034", 0, 1.26, -0.3), box(0.48, 0.12, 0.26, DARK, 0, 1.56, -0.3));
  // head, helmet with strap and goggles (pivot at the neck)
  p.push(rig(box(0.3, 0.3, 0.3, "@b", 0, 1.68, 0.02), 1, 0, 1.52, 0));
  p.push(rig(sph(0.25, h.helmet, 0, 1.8, 0, 1.15, 0.7, 1.2, 8), 1, 0, 1.52, 0), rig(box(0.52, 0.06, 0.56, h.helmet, 0, 1.73, 0), 1, 0, 1.52, 0));
  p.push(rig(box(0.32, 0.07, 0.06, DARK, 0, 1.69, 0.17), 1, 0, 1.52, 0), rig(box(0.12, 0.05, 0.03, "#9AE0FF", -0.07, 1.69, 0.2), 1, 0, 1.52, 0), rig(box(0.12, 0.05, 0.03, "#9AE0FF", 0.07, 1.69, 0.2), 1, 0, 1.52, 0));
  // arms (pivot at the shoulders), the rifle on the right arm, pointing forward when the arm is raised
  p.push(rig(box(0.18, 0.58, 0.2, "@a", -0.38, 1.18, 0), 2, -0.38, 1.46, 0), rig(box(0.17, 0.16, 0.17, "@b", -0.38, 0.86, 0.02), 2, -0.38, 1.46, 0));
  p.push(rig(box(0.18, 0.58, 0.2, "@a", 0.38, 1.18, 0), 3, 0.38, 1.46, 0), rig(box(0.17, 0.16, 0.17, "@b", 0.38, 0.86, 0.02), 3, 0.38, 1.46, 0));
  p.push(rig(box(0.1, 0.9, 0.14, "#2E3036", 0.3, 0.82, 0.1), 3, 0.38, 1.46, 0), rig(box(0.08, 0.32, 0.18, "#5A4030", 0.3, 1.18, 0.12), 3, 0.38, 1.46, 0), rig(box(0.06, 0.4, 0.06, "#2E3036", 0.3, 0.3, 0.08), 3, 0.38, 1.46, 0), rig(box(0.08, 0.14, 0.12, METAL, 0.3, 0.72, 0.2), 3, 0.38, 1.46, 0));
  if (leader) p.push(box(0.5, 0.06, 0.02, "#F2C230", 0, 1.38, 0.23), rig(cone(0.05, 0.3, h.trim, 0.14, 2.02, -0.06, -0.3), 1, 0, 1.52, 0));
  const g = rigAll(p);
  g.scale(S, S, S);
  return shadeY(g, 0, 1.6, 0.7);
}

// ---------------------------------------------------------------- zombies
const ZSKIN: Record<ZKind, string> = { walker: "#8AA878", runner: "#9AB888", crawler: "#7A9A70", brute: "#6A8A5A", bloater: "#A8B870", spitter: "#8AA860", armored: "#8A9A80", crow: "#2A2A30" };
/** a zombie of each kind, facing +z (toward the squad they walk at -z: the instance turns them) */
export function zombieGeo(k: ZKind): G {
  const sk = ZSKIN[k], p: G[] = [];
  if (k === "crow") {
    // a ragged crow: wings flap (parts 2 / 3 about z), glowing eyes
    p.push(sph(0.32, "#2A2A30", 0, 0, 0, 0.8, 0.7, 1.4, 7), sph(0.2, "#2A2A30", 0, 0.12, 0.42, 1, 1, 1, 6), cone(0.08, 0.26, "#C8A030", 0, 0.1, 0.66, P2, 0, 0, 5), box(0.06, 0.05, 0.03, "#FF4A3A", -0.09, 0.18, 0.56), box(0.06, 0.05, 0.03, "#FF4A3A", 0.09, 0.18, 0.56));
    p.push(rig(plate([[0, 0.3], [1.1, 0.1], [1.3, -0.3], [0.2, -0.3]], 0.05, "#3A3A44", 0, 0.05, 0), 3, 0, 0.05, 0), rig(plate([[0, 0.3], [-1.1, 0.1], [-1.3, -0.3], [-0.2, -0.3]], 0.05, "#3A3A44", 0, 0.05, 0), 2, 0, 0.05, 0));
    p.push(plate([[-0.18, -0.4], [0.18, -0.4], [0.24, -0.8], [-0.24, -0.8]], 0.04, "#2A2A30"));
    return rigAll(p);
  }
  const big = k === "brute" ? 1.65 : k === "bloater" ? 1.25 : 1;
  const hip = 0.9;
  for (const [s, part] of [[-1, 4], [1, 5]] as const) {
    p.push(rig(box(0.24, 0.8, 0.26, "@b", 0.15 * s, 0.5, 0, 0, 0, 0.04 * s), part, 0.15 * s, hip, 0));
    p.push(rig(box(0.22, 0.12, 0.36, k === "armored" ? DARK : sk, 0.15 * s, 0.07, 0.05), part, 0.15 * s, hip, 0));
    if (s > 0) p.push(rig(box(0.2, 0.2, 0.22, sk, 0.15, 0.3, 0.02), part, 0.15 * s, hip, 0));
  }
  // torso: a torn shirt, ribs showing
  p.push(box(0.58, 0.62, 0.34, "@a", 0, 1.22, 0.02, 0.12), box(0.3, 0.2, 0.06, sk, 0.08, 1.04, 0.2), box(0.08, 0.3, 0.05, "#C8D0B8", -0.12, 1.3, 0.2), box(0.58, 0.14, 0.34, "@b", 0, 0.94, 0));
  if (k === "bloater") p.push(sph(0.62, "#B8C878", 0, 1.12, 0.26, 1, 0.9, 0.9, 8), sph(0.14, "#9AF05A", 0.24, 1.3, 0.62, 1, 1, 1, 6), sph(0.12, "#9AF05A", -0.3, 0.98, 0.58, 1, 1, 1, 6), sph(0.1, "#9AF05A", 0.1, 0.84, 0.66, 1, 1, 1, 6));
  if (k === "spitter") p.push(sph(0.34, "#7AE04A", 0, 1.42, -0.32, 1, 1.2, 0.8, 7), sph(0.08, "#C8FF6A", 0.12, 1.6, -0.5, 1, 1, 1, 5));
  if (k === "brute") p.push(box(0.9, 0.5, 0.5, sk, 0, 1.42, 0.02), sph(0.24, sk, -0.42, 1.52, 0, 1, 1, 1, 6), sph(0.24, sk, 0.42, 1.52, 0, 1, 1, 1, 6), box(0.6, 0.08, 0.4, "#5A4A3A", 0, 0.98, 0));
  if (k === "armored") p.push(box(0.66, 0.5, 0.4, "#3A4050", 0, 1.24, 0.03), box(0.7, 0.1, 0.44, "#F2F2F2", 0, 1.38, 0.03));
  // head: sunken eyes that glow, a jaw, torn ear (pivot at the neck)
  const hy = 1.66;
  p.push(rig(box(0.32, 0.34, 0.32, sk, 0, hy, 0.06), 1, 0, 1.52, 0));
  p.push(rig(box(0.08, 0.06, 0.04, "#FFE84A", -0.08, hy + 0.04, 0.22), 1, 0, 1.52, 0), rig(box(0.08, 0.06, 0.04, "#FFE84A", 0.08, hy + 0.04, 0.22), 1, 0, 1.52, 0), rig(box(0.2, 0.06, 0.04, "#3A1A1A", 0, hy - 0.1, 0.22), 1, 0, 1.52, 0));
  p.push(rig(box(0.12, 0.08, 0.16, "#5A4A3A", 0.05, hy + 0.18, 0.02), 1, 0, 1.52, 0));
  if (k === "armored") p.push(rig(sph(0.27, "#2A2E38", 0, hy + 0.1, 0.04, 1.1, 0.8, 1.15, 8), 1, 0, 1.52, 0), rig(box(0.4, 0.22, 0.04, "#7AC8F0", 0, hy + 0.02, 0.24), 1, 0, 1.52, 0));
  if (k === "runner") p.push(rig(box(0.34, 0.12, 0.34, "#C83A3A", 0, hy + 0.2, 0.04), 1, 0, 1.52, 0));
  // arms (pivot at the shoulders): long, reaching
  for (const [s, part] of [[-1, 2], [1, 3]] as const) {
    p.push(rig(box(0.17, 0.62, 0.18, s < 0 ? "@a" : sk, 0.38 * s, 1.18, 0.02), part, 0.38 * s, 1.46, 0));
    p.push(rig(box(0.15, 0.2, 0.16, sk, 0.38 * s, 0.82, 0.04), part, 0.38 * s, 1.46, 0), rig(box(0.05, 0.12, 0.05, "#D8D0B8", 0.38 * s + 0.05, 0.68, 0.08), part, 0.38 * s, 1.46, 0));
  }
  // the riot shield, held in the left hand
  if (k === "armored") p.push(rig(box(0.9, 1.3, 0.08, "#4A5A6A", -0.1, 1.0, 0.5), 0), rig(box(0.6, 0.12, 0.09, "#F2F2F2", -0.1, 1.25, 0.52), 0), rig(box(0.3, 0.18, 0.1, "#9AC8E8", -0.1, 1.48, 0.52), 0));
  let g = rigAll(p);
  if (k === "crawler") {
    // on its belly, pulling itself along: the body laid forward, arms reaching ahead
    g.rotateX(P2 * 0.92); g.translate(0, 0.25, 0.4);
    const r = g.attributes.rig; for (let i = 0; i < r.count; i++) { const v = new THREE.Vector3(r.getY(i), r.getZ(i), r.getW(i)).applyAxisAngle(new THREE.Vector3(1, 0, 0), P2 * 0.92).add(new THREE.Vector3(0, 0.25, 0.4)); r.setXYZW(i, r.getX(i), v.x, v.y, v.z); }
  }
  if (big !== 1) { g.scale(big, big, big); const r = g.attributes.rig; for (let i = 0; i < r.count; i++) r.setXYZW(i, r.getX(i), r.getY(i) * big, r.getZ(i) * big, r.getW(i) * big); }
  g = shadeY(g, 0, 1.7 * big, 0.68);
  return g;
}
export const ZRAD: Record<ZKind, number> = { walker: 0.55, runner: 0.5, crawler: 0.55, brute: 0.95, bloater: 0.85, spitter: 0.55, armored: 0.7, crow: 0.6 };
export const ZHEIGHT: Record<ZKind, number> = { walker: 1.0, runner: 1.0, crawler: 0.35, brute: 1.6, bloater: 1.2, spitter: 1.0, armored: 1.05, crow: 0 };

// ---------------------------------------------------------------- bosses (rigged too, one at a time)
export function bossGeo(k: BossKind): G {
  const p: G[] = [];
  const sk = k === "colossus" ? "#E8E0C8" : k === "queen" ? "#B8C070" : k === "worm" ? "#C89878" : "#7A9A6A";
  switch (k) {
    case "brute": {
      for (const [s, part] of [[-1, 4], [1, 5]] as const) p.push(rig(box(1.3, 3.2, 1.4, "#4A4038", 1.0 * s, 1.7, 0), part, s, 3.4, 0), rig(box(1.5, 0.6, 1.9, "#2A2420", 1.0 * s, 0.3, 0.2), part, s, 3.4, 0));
      p.push(box(3.6, 3.0, 2.4, sk, 0, 4.8, 0, 0.15), box(3.8, 1.0, 2.6, "#5A3A2A", 0, 3.4, 0), sph(1.0, sk, -1.6, 6.0, 0, 1, 1, 1, 7), sph(1.0, sk, 1.6, 6.0, 0, 1, 1, 1, 7), box(1.4, 0.6, 0.2, "#C8B8A0", 0, 5.0, 1.25));
      p.push(rig(box(1.4, 1.5, 1.4, sk, 0, 7.0, 0.5), 1, 0, 6.3, 0), rig(box(0.3, 0.2, 0.1, "#FF4A2A", -0.35, 7.2, 1.22), 1, 0, 6.3, 0), rig(box(0.3, 0.2, 0.1, "#FF4A2A", 0.35, 7.2, 1.22), 1, 0, 6.3, 0), rig(box(1.0, 0.3, 0.1, "#2A1A1A", 0, 6.6, 1.22), 1, 0, 6.3, 0));
      for (const [s, part] of [[-1, 2], [1, 3]] as const) p.push(rig(box(1.1, 3.6, 1.2, sk, 2.4 * s, 4.4, 0.2), part, 2.4 * s, 6.0, 0), rig(box(1.5, 1.2, 1.5, sk, 2.4 * s, 2.4, 0.4), part, 2.4 * s, 6.0, 0), rig(box(1.6, 0.3, 1.6, METAL, 2.4 * s, 3.2, 0.4), part, 2.4 * s, 6.0, 0));
      break;
    }
    case "queen": {
      for (const [s, part] of [[-1, 4], [1, 5]] as const) p.push(rig(box(1.0, 2.6, 1.1, "#6A6A48", 0.9 * s, 1.4, 0), part, 0.9 * s, 2.8, 0));
      p.push(sph(2.8, sk, 0, 4.4, 0.4, 1, 0.95, 1, 10), sph(2.6, "#C8D088", 0, 4.0, 1.2, 0.9, 0.8, 0.6, 9));
      for (let i = 0; i < 7; i++) { const a = i * 0.9; p.push(sph(0.45, "#9AF05A", Math.cos(a) * 2.2, 4.4 + Math.sin(a * 1.7) * 1.4, 1.4 + Math.sin(a) * 1.2, 1, 1, 1, 6)); }
      p.push(rig(box(1.1, 1.1, 1.1, sk, 0, 7.3, 0.6), 1, 0, 6.8, 0), rig(box(0.25, 0.18, 0.08, "#FFE84A", -0.25, 7.4, 1.16), 1, 0, 6.8, 0), rig(box(0.25, 0.18, 0.08, "#FFE84A", 0.25, 7.4, 1.16), 1, 0, 6.8, 0), rig(cone(0.6, 1.0, "#5A2A4A", 0, 8.2, 0.5, 0, 0, 0, 5), 1, 0, 6.8, 0));
      for (const [s, part] of [[-1, 2], [1, 3]] as const) p.push(rig(box(0.7, 3.0, 0.8, sk, 2.9 * s, 4.6, 0.6), part, 2.9 * s, 6.0, 0));
      break;
    }
    case "colossus": {
      for (const [s, part] of [[-1, 4], [1, 5]] as const) p.push(rig(box(0.5, 4.6, 0.5, sk, 1.0 * s, 2.4, 0), part, s, 4.8, 0), rig(sph(0.45, sk, 1.0 * s, 2.5, 0.1, 1, 1, 1, 6), part, s, 4.8, 0));
      p.push(box(2.2, 0.6, 1.0, sk, 0, 5.0, 0));
      for (let i = 0; i < 6; i++) p.push(tor(1.3 - i * 0.05, 0.12, sk, 0, 5.8 + i * 0.6, 0, P2, 0, 0, 10));
      p.push(box(0.4, 4.2, 0.4, sk, 0, 7.2, -0.9), box(3.2, 0.5, 0.6, sk, 0, 9.4, 0));
      p.push(rig(sph(1.2, sk, 0, 10.8, 0.2, 1, 1.15, 1, 8), 1, 0, 9.8, 0), rig(sph(0.3, "#2A0A0A", -0.4, 10.9, 1.1, 1, 1, 1, 6), 1, 0, 9.8, 0), rig(sph(0.3, "#2A0A0A", 0.4, 10.9, 1.1, 1, 1, 1, 6), 1, 0, 9.8, 0), rig(sph(0.14, "#5AE8FF", -0.4, 10.9, 1.3, 1, 1, 1, 5), 1, 0, 9.8, 0), rig(sph(0.14, "#5AE8FF", 0.4, 10.9, 1.3, 1, 1, 1, 5), 1, 0, 9.8, 0));
      for (const [s, part] of [[-1, 2], [1, 3]] as const) p.push(rig(box(0.4, 5.0, 0.4, sk, 1.9 * s, 7.0, 0), part, 1.9 * s, 9.4, 0), rig(box(0.9, 0.9, 0.5, sk, 1.9 * s, 4.4, 0.2), part, 1.9 * s, 9.4, 0));
      break;
    }
    case "worm": {
      // a giant grave worm rearing out of the road: rings of hide, a round maw of teeth
      for (let i = 0; i < 9; i++) { const y = i * 1.2, r = 2.4 - i * 0.08, part = i < 5 ? 0 : 1; p.push(rig(cyl(r, r + 0.1, 1.15, i % 2 ? sk : "#A87858", 0, y + 0.6, i * 0.25, 0, 0, 0, 10), part, 0, 6, 0)); }
      p.push(rig(tor(1.9, 0.5, "#E8D8C0", 0, 11.2, 2.2, -0.3, 0, 0, 12), 1, 0, 6, 0), rig(cyl(1.6, 1.6, 0.4, "#3A0A12", 0, 11.2, 2.4, P2 - 0.3, 0, 0, 12), 1, 0, 6, 0));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.push(rig(cone(0.25, 0.8, "#F2EAD8", Math.cos(a) * 1.5, 11.2 + Math.sin(a) * 1.4, 2.6, -P2 - 0.3, 0, 0, 5), 1, 0, 6, 0)); }
      p.push(cyl(3.4, 3.8, 0.6, "#5A4A3A", 0, 0.1, 0, 0, 0, 0, 10));
      break;
    }
    case "dozer": {
      // a zombie at the wheel of a rusted bulldozer with a spiked blade
      p.push(box(4.6, 1.8, 6.0, "#C8A030", 0, 1.8, -0.5), box(4.8, 1.2, 6.4, "#3A3A3A", 0, 0.7, -0.5), box(3.0, 2.4, 2.4, "#B89028", 0, 3.8, -1.6), box(2.8, 1.4, 0.1, "#7AC8F0", 0, 4.2, -0.38));
      p.push(box(6.0, 2.6, 0.6, "#7A6A58", 0, 1.6, 3.2), ...[-2.4, -1.2, 0, 1.2, 2.4].map((x) => cone(0.3, 1.0, "#C8C8C8", x, 1.6, 3.9, P2, 0, 0, 5)));
      p.push(rig(box(0.7, 0.7, 0.7, "#8AA878", 0, 5.4, -1.0), 1, 0, 5.0, -1.0), rig(box(0.12, 0.1, 0.05, "#FFE84A", -0.15, 5.5, -0.63), 1, 0, 5.0, -1.0), rig(box(0.12, 0.1, 0.05, "#FFE84A", 0.15, 5.5, -0.63), 1, 0, 5.0, -1.0));
      p.push(cyl(0.3, 0.4, 2.0, DARK, 1.4, 5.2, -2.6, 0, 0, 0, 6));
      break;
    }
  }
  return shadeY(rigAll(p), 0, 6, 0.7);
}
/** where a boss's glowing weak spots sit (local, before the boss is placed) */
export const BOSS_SPOTS: Record<BossKind, [number, number, number][]> = {
  brute: [[0, 5.0, 1.4], [-1.6, 6.2, 0.9], [1.6, 6.2, 0.9], [0, 7.2, 1.3]],
  queen: [[0, 4.4, 3.1], [-1.8, 5.2, 2.2], [1.8, 5.2, 2.2], [-1.2, 3.0, 2.6], [1.2, 3.0, 2.6]],
  colossus: [[0, 10.9, 1.3], [0, 7.0, 1.2], [-1.0, 2.6, 0.6], [1.0, 2.6, 0.6]],
  worm: [[0, 11.2, 2.7], [-2.2, 6.0, 1.6], [2.2, 6.0, 1.6], [0, 3.6, 2.5]],
  dozer: [[0, 5.4, -0.5], [-1.6, 2.2, 2.6], [1.6, 2.2, 2.6], [1.4, 6.4, -2.6]],
};
export const BOSS_SIZE: Record<BossKind, number> = { brute: 3.2, queen: 3.4, colossus: 2.6, worm: 3.2, dozer: 3.4 };

// ---------------------------------------------------------------- the road's furniture
export function barrelGeo(): G { return merge([cyl(0.5, 0.5, 1.2, "#C83A2A", 0, 0.6, 0, 0, 0, 0, 10), cyl(0.52, 0.52, 0.1, "#2A2A2A", 0, 0.35, 0, 0, 0, 0, 10), cyl(0.52, 0.52, 0.1, "#2A2A2A", 0, 0.9, 0, 0, 0, 0, 10), box(0.5, 0.3, 0.02, "#F2D24A", 0, 0.62, 0.5)]); }
export function crateGeo(): G { return merge([box(1.2, 1.2, 1.2, "#B8884A", 0, 0.6, 0), box(1.24, 0.14, 1.24, "#7A5A30", 0, 0.1, 0), box(1.24, 0.14, 1.24, "#7A5A30", 0, 1.1, 0), box(0.12, 1.24, 1.24, "#7A5A30", 0, 0.6, 0), box(0.5, 0.5, 0.02, "#F2F2F2", 0, 0.6, 0.62), box(0.14, 0.4, 0.03, "#4AC86A", 0, 0.6, 0.63), box(0.4, 0.14, 0.03, "#4AC86A", 0, 0.6, 0.63)]); }
export function cageGeo(): G {
  const p: G[] = [box(2.2, 0.2, 2.2, "#5A5A5A", 0, 0.1, 0), box(2.2, 0.2, 2.2, "#5A5A5A", 0, 2.3, 0)];
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { p.push(cyl(0.05, 0.05, 2.1, "#9A9A9A", -0.9 + i * 0.36, 1.2, 1.05 * s, 0, 0, 0, 5), cyl(0.05, 0.05, 2.1, "#9A9A9A", 1.05 * s, 1.2, -0.9 + i * 0.36, 0, 0, 0, 5)); }
  // a waving survivor inside
  p.push(box(0.4, 0.7, 0.3, "#3A8AD8", 0, 0.95, 0), box(0.3, 0.3, 0.3, "#E8B48C", 0, 1.5, 0), box(0.14, 0.6, 0.14, "#E8B48C", 0.32, 1.6, 0, 0, 0, -0.5), box(0.3, 0.6, 0.26, "#4A4A5A", 0, 0.35, 0));
  return merge(p);
}
export function barricadeGeo(): G {
  const p: G[] = [];
  for (let i = 0; i < 9; i++) p.push(box(1.6, 0.9, 0.9, i % 2 ? "#C8B888" : "#B8A878", -7 + i * 1.75, 0.45, 0), box(1.5, 0.8, 0.8, i % 2 ? "#B8A878" : "#C8B888", -6.2 + i * 1.75, 1.3, 0.05));
  for (let i = 0; i < 5; i++) p.push(box(0.12, 1.4, 0.12, METAL, -7 + i * 3.5, 1.0, 0.5, 0.5, 0, 0), box(3.5, 0.08, 0.08, "#E84A3A", -5.25 + i * 3.5, 1.6, 0.52));
  return merge(p);
}
/** a gate across half the road: two posts and a glowing panel (its sign is drawn on the HUD layer) */
export function gateGeo(): G { return merge([box(0.3, 3.4, 0.3, "#E8E8F0", -3.3, 1.7, 0), box(0.3, 3.4, 0.3, "#E8E8F0", 3.3, 1.7, 0), box(6.9, 0.3, 0.3, "#E8E8F0", 0, 3.4, 0)]); }
export function panelGeo(): G { return paint(new THREE.PlaneGeometry(6.4, 3.0), "#FFFFFF"); }
export type PickKind = "coin" | "life" | "medkit" | "bomb" | "rapid" | "double" | "shield" | "magnet" | "recruit";
export const PICK_COLOR: Record<PickKind, string> = { coin: "#FFC930", life: "#FF4A6A", medkit: "#4AE07A", bomb: "#8ACB4A", rapid: "#FFE04A", double: "#FF6A2A", shield: "#5AB8FF", magnet: "#FF5A8A", recruit: "#5AE8D8" };
export function pickGeo(k: PickKind): G {
  if (k === "coin") return merge([cyl(0.5, 0.5, 0.14, "#E8A818", 0, 0, 0, P2, 0, 0, 12), cyl(0.38, 0.38, 0.17, "#FFD44A", 0, 0, 0, P2, 0, 0, 12), box(0.14, 0.4, 0.18, "#FFF0A0", 0, 0, 0)]);
  if (k === "life") return merge([sph(0.32, "#FF3A5A", -0.2, 0.12, 0, 1, 1, 0.7, 8), sph(0.32, "#FF3A5A", 0.2, 0.12, 0, 1, 1, 0.7, 8), cone(0.46, 0.6, "#FF3A5A", 0, -0.26, 0, Math.PI, 0, 0, 8)]);
  const c = PICK_COLOR[k];
  const core = k === "medkit" ? [box(0.7, 0.5, 0.4, "#F2F2F2"), box(0.14, 0.34, 0.42, "#E83A3A"), box(0.34, 0.14, 0.42, "#E83A3A")]
    : k === "bomb" ? [sph(0.3, "#3A5A2A", 0, 0, 0, 1, 1.2, 1, 8), box(0.1, 0.16, 0.1, METAL, 0, 0.36, 0)]
      : k === "recruit" ? [box(0.3, 0.4, 0.2, "#5A7A3A", 0, -0.05, 0), box(0.22, 0.22, 0.22, "#E8B48C", 0, 0.3, 0), sph(0.16, "#4A5A34", 0, 0.4, 0, 1.1, 0.6, 1.1, 6)]
        : [ico(0.34, c, 0, 0, 0, 1, 1, 1, 0)];
  return merge([...core, tor(0.6, 0.05, c, 0, 0, 0, 0, 0, 0, 12), tor(0.6, 0.05, c, 0, 0, 0, P2, 0, 0, 12)]);
}
export function shellGeo(): G { return merge([cyl(0.16, 0.16, 0.7, "#4A5A34", 0, 0, 0, P2), cone(0.16, 0.3, "#3A4A2A", 0, 0, 0.5, P2), box(0.4, 0.04, 0.2, METAL, 0, 0, -0.4)]); }
export function puddleGeo(): G { return paint(new THREE.CircleGeometry(1, 10).rotateX(-P2), "#7AE04A"); }

// ---------------------------------------------------------------- roadside props (hundreds: tens of triangles each)
export function propGeo(k: Prop, r: Region, v = 0): G {
  const g = r.colors;
  switch (k) {
    case "house": {
      const wall = ["#F4EEE0", "#E8D8C0", "#D8E4EC", "#F2E2C8"][v % 4], roof = ["#C83A2A", "#3A5A8A", "#5A4A3A", "#4A6A4A"][v % 4];
      return merge([box(9, 5.5, 8, wall, 0, 2.75, 0), at(paint(new THREE.CylinderGeometry(6.2, 6.2, 9.6, 3, 1), roof), 0, 7.2, 0, -P2, 0, 0, 1, 1, 0.62), box(1.6, 2.6, 0.2, "#6A4A32", 0, 1.3, 4.05), box(1.8, 1.4, 0.2, "#9AD0F0", -2.8, 3.2, 4.05), box(1.8, 1.4, 0.2, "#9AD0F0", 2.8, 3.2, 4.05), box(1, 2.4, 1, "#8A6A5A", 2.6, 8.6, -1), box(9.4, 0.3, 1.6, "#E8E4DC", 0, 0.15, 4.8)]);
    }
    case "tower": { const h = [26, 38, 50][v % 3], c = ["#5A6478", "#6A6A80", "#4A5A6A"][v % 3]; return merge([box(14, h, 14, c, 0, h / 2, 0), box(14.4, 1.2, 14.4, "#3A3E4E", 0, h + 0.6, 0), box(4, 3, 4, "#7A808A", 3, h + 2.7, -3), box(13.4, 4, 0.2, "#2A3A5A", 0, 2, 7.05)]); }
    case "barn": return merge([box(12, 7, 14, "#B83228", 0, 3.5, 0), at(paint(new THREE.CylinderGeometry(7.6, 7.6, 14.4, 4, 1), "#5A5A62"), 0, 8.6, 0, P2, 0, 0, 1, 1, 0.6), box(4.4, 5, 0.2, "#F2EEE4", 0, 2.5, 7.05), box(0.4, 5, 0.22, "#F2EEE4", 0, 2.5, 7.1)]);
    case "silo": return merge([cyl(2.6, 2.6, 13, "#C8CCD4", 0, 6.5, 0, 0, 0, 0, 10), cone(2.8, 2.2, "#9AA0A8", 0, 14.1, 0, 0, 0, 0, 10), cyl(2.64, 2.64, 0.4, "#8A3A2A", 0, 4, 0, 0, 0, 0, 10)]);
    case "corn": { const p: G[] = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) p.push(cone(0.5, 2.6 + ((i * 7 + j * 3) % 4) * 0.2, i % 2 ? "#8AB84A" : "#9AC858", (i - 2) * 1.2, 1.3, (j - 1) * 1.2, 0, 0, 0, 4), sph(0.16, "#F2C84A", (i - 2) * 1.2 + 0.2, 1.9, (j - 1) * 1.2, 1, 2, 1, 4)); return merge(p); }
    case "cactus": return merge([cyl(0.6, 0.7, 6, "#4A8A4A", 0, 3, 0, 0, 0, 0, 6), cyl(0.42, 0.42, 2.2, "#4A8A4A", 1.4, 3.8, 0, 0, 0, 0, 5), cyl(0.42, 0.42, 1.6, "#4A8A4A", 0.8, 2.8, 0, 0, 0, P2, 5), cyl(0.42, 0.42, 2, "#4A8A4A", -1.3, 3, 0, 0, 0, 0, 5), cyl(0.42, 0.42, 1.4, "#4A8A4A", -0.7, 2.2, 0, 0, 0, P2, 5)]);
    case "mesa": return merge([cyl(10, 13, 14 + v * 4, g[4], 0, 7 + v * 2, 0, 0, 0, 0, 7), cyl(10.2, 10.2, 1.2, g[3], 0, 14.4 + v * 4, 0, 0, 0, 0, 7)]);
    case "station": return merge([box(10, 4.6, 7, "#F2EEE4", 0, 2.3, 0), box(16, 0.6, 10, "#E8402A", 2, 6, 4), box(0.5, 5.6, 0.5, "#E8E4DC", -3, 2.8, 7.4), box(0.5, 5.6, 0.5, "#E8E4DC", 7, 2.8, 7.4), box(1.2, 2.2, 0.9, "#E8402A", 0, 1.1, 5.5), box(1.2, 2.2, 0.9, "#E8402A", 4, 1.1, 5.5), box(5, 1.4, 0.3, "#F2C24A", 0, 7.2, 9)]);
    case "pine": return merge([cyl(0.4, 0.6, 2.5, "#4A3424", 0, 1.25, 0, 0, 0, 0, 5), cone(3.2, 5.2, r.id === "snow" ? "#3A6A4A" : "#2F6A3C", 0, 4.4, 0, 0, v, 0, 6), cone(2.3, 4.2, r.id === "snow" ? "#F2F6FA" : "#3A7A44", 0, 7.2, 0, 0, v, 0, 6)]);
    case "cabin": return merge([box(7, 3.8, 6, "#8A5A3A", 0, 1.9, 0), at(paint(new THREE.CylinderGeometry(4.6, 4.6, 7.4, 3, 1), r.id === "snow" ? "#F2F6FA" : "#4A3A2A"), 0, 5, 0, -P2, 0, 0, 1, 1, 0.6), box(1.3, 2.2, 0.2, "#4A3020", 0, 1.1, 3.05), box(1.2, 1.2, 0.2, "#FFD27A", 2, 2.2, 3.05), box(1, 3, 1, "#6A6A6A", 2.4, 5.6, -1.2)]);
    case "container": { const c = ["#C83A2A", "#2A6AB8", "#3A8A4A", "#E8A030", "#8A3A8A"][v % 5]; return merge([box(12, 5.2, 4.8, c, 0, 2.6 + (v % 2) * 5.2, 0), ...[-5, -2.5, 0, 2.5, 5].map((x) => box(0.2, 5, 4.9, "#2A2A2A", x, 2.6 + (v % 2) * 5.2, 0))]); }
    case "crane": return merge([box(1.4, 26, 1.4, "#E8A030", 0, 13, 0), box(26, 1.4, 1.4, "#E8A030", 8, 26, 0), box(3, 3, 3, "#3A3A3A", -4, 25, 0), cyl(0.08, 0.08, 14, DARK, 18, 19, 0, 0, 0, 0, 4), box(2.4, 1, 2.4, "#C83A2A", 18, 12, 0)]);
    case "cypress": return merge([cyl(0.9, 1.6, 9, "#5A4A3A", 0, 4.5, 0, 0, 0, 0, 6), ico(3.4, "#3A5A3A", 0, 10, 0, 1.2, 0.6, 1.2), ico(2.6, "#4A6A44", 1.6, 11.4, 0.8, 1.2, 0.5, 1.2), cyl(0.06, 0.06, 4, "#8A9A7A", 2.2, 7.6, 1, 0, 0, 0, 3), cyl(0.06, 0.06, 3, "#8A9A7A", -2, 8.2, -1, 0, 0, 0, 3)]);
    case "shack": return merge([box(6, 3.4, 5, "#7A6A50", 0, 3.4, 0), at(paint(new THREE.CylinderGeometry(4, 4, 6.4, 3, 1), "#5A5A62"), 0, 6.2, 0, -P2, 0, 0, 1, 1, 0.5), ...[[-2.6, -2], [2.6, -2], [-2.6, 2], [2.6, 2]].map(([x, z]) => box(0.3, 2, 0.3, WOOD, x, 1, z)), box(1.2, 1, 0.2, "#FFD27A", 1.4, 3.8, 2.55)]);
    case "tent": { const c = ["#E84A4A", "#F2F2F2", "#4A8AE8", "#F2C24A"][v % 4]; return merge([cyl(5, 5, 4, c, 0, 2, 0, 0, 0, 0, 10), cone(5.4, 4.6, v % 2 ? "#F2F2F2" : c, 0, 6.3, 0, 0, 0, 0, 10), cyl(0.12, 0.12, 2, DARK, 0, 9.4, 0, 0, 0, 0, 4), box(1.4, 0.8, 0.05, "#F2C24A", 0, 9.8, 0.4)]); }
    case "wheel": {
      const p: G[] = [tor(9, 0.35, "#E8E8F0", 0, 11, 0, 0, P2, 0, 24), tor(5, 0.25, "#E84A4A", 0, 11, 0, 0, P2, 0, 18), box(0.5, 12, 0.5, "#C8C8D0", 0, 5.6, -1.5, 0.15), box(0.5, 12, 0.5, "#C8C8D0", 0, 5.6, 1.5, -0.15)];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; p.push(box(0.2, 9, 0.2, "#E8E8F0", 0, 11 + Math.sin(a) * 4.5, Math.cos(a) * 4.5, a), box(1.4, 1.4, 1.2, ["#E84A4A", "#F2C24A", "#4A8AE8", "#4AC86A"][i % 4], 0, 11 + Math.sin(a) * 9 - 1, Math.cos(a) * 9)); }
      return merge(p);
    }
    case "maple": return merge([cyl(0.5, 0.8, 3.6, "#4A3424", 0, 1.8, 0, 0, 0, 0, 5), ico(3.6, ["#E8602A", "#D83A2A", "#F2A030", "#C8A030"][v % 4], 0, 6, 0, 1, 0.85, 1), ico(2.4, "#F2B848", 1.8, 7.4, -0.8, 1, 0.8, 1)]);
    case "lab": return merge([box(16, 9, 12, "#E8EEF2", 0, 4.5, 0), box(16.2, 3, 12.2, "#5AB8C8", 0, 6.5, 0), box(16.4, 0.6, 12.4, "#8A98A8", 0, 9.3, 0), box(4, 4, 4, "#C8D0D8", -4, 11.2, -2), cyl(1.2, 1.2, 3, "#5AE8D8", 4, 10.8, 2, 0, 0, 0, 8)]);
    case "tank": return merge([cyl(3, 3, 7, "#D8DCE0", 0, 3.5, 0, 0, 0, 0, 10), cone(3.1, 1.4, "#B8BCC0", 0, 7.7, 0, 0, 0, 0, 10), cyl(3.04, 3.04, 1.2, r.id === "lab" ? "#5AE8D8" : "#E84A3A", 0, 4.6, 0, 0, 0, 0, 10)]);
    case "ruin": return merge([box(10, 8 + v * 3, 1.2, "#6A5E58", 0, 4 + v * 1.5, 0), box(1.2, 6, 8, "#5A4E48", -4.4, 3, 4), box(3, 2, 3, "#4A3E38", 3, 1, 3, 0.3, 0.4), box(7, 0.8, 6, "#3A302C", 1, 6.4 + v, 2, 0.1, 0, 0.2)]);
    case "grave": return merge([box(1.2, 1.8, 0.4, "#8A8A90", 0, 0.9, 0), cyl(0.6, 0.6, 0.4, "#8A8A90", 0, 1.8, 0, P2, 0, 0, 8), box(1.6, 0.3, 2.4, "#3A4A3A", 0, 0.15, 1.2), box(1.4, 1.2, 0.4, "#7A7A80", 3, 0.6, 0.4), box(0.3, 1.8, 0.2, "#9A9AA0", -3, 0.9, -0.5), box(1.1, 0.3, 0.2, "#9A9AA0", -3, 1.3, -0.5)]);
    case "crypt": return merge([box(8, 6, 8, "#7A7A80", 0, 3, 0), cone(6.2, 3.6, "#5A5A62", 0, 7.8, 0, 0, Math.PI / 4, 0, 4), box(2.4, 3.6, 0.2, "#2A2A30", 0, 1.8, 4.05), box(0.5, 2, 0.5, "#9A9AA0", -3.4, 1, 4.4), box(0.5, 2, 0.5, "#9A9AA0", 3.4, 1, 4.4)]);
    case "deadtree": return merge([cyl(0.4, 0.7, 6, "#4A3A30", 0, 3, 0, 0, 0, 0.1, 5), cyl(0.2, 0.3, 3, "#4A3A30", 1.2, 5.4, 0, 0, 0, -0.8, 4), cyl(0.2, 0.3, 2.6, "#4A3A30", -1, 6, 0.3, 0.3, 0, 0.9, 4), cyl(0.12, 0.2, 1.8, "#4A3A30", 0.4, 7, -0.4, -0.5, 0, 0.3, 4)]);
    case "car": {
      const c = ["#C83A2A", "#2A6AB8", "#E8E4DC", "#3A3A3A", "#E8A030", "#4A8A4A"][v % 6], burnt = r.id === "wasteland";
      const body = burnt ? "#3A3230" : c;
      return merge([box(2.1, 0.9, 4.4, body, 0, 0.75, 0), box(1.8, 0.75, 2.2, body, 0, 1.55, -0.3), box(1.82, 0.55, 2.0, burnt ? "#1A1A1A" : "#5A7A9A", 0, 1.6, -0.3), ...[[-1, 1.4], [1, 1.4], [-1, -1.4], [1, -1.4]].map(([x, z]) => cyl(0.38, 0.38, 0.3, "#1E1E22", x, 0.38, z, 0, 0, P2, 8)), box(0.5, 0.18, 0.05, "#FFE89A", -0.6, 0.85, 2.21), box(0.5, 0.18, 0.05, "#FFE89A", 0.6, 0.85, 2.21)]);
    }
    case "bus": return merge([box(2.6, 2.6, 10, "#F2C24A", 0, 1.7, 0), box(2.62, 0.9, 9.4, "#3A4A5A", 0, 2.3, 0.2), box(2.62, 0.3, 10.02, "#2A2A2A", 0, 0.9, 0), ...[[-1.2, 3.4], [1.2, 3.4], [-1.2, -3.4], [1.2, -3.4]].map(([x, z]) => cyl(0.5, 0.5, 0.3, "#1E1E22", x, 0.5, z, 0, 0, P2, 8))]);
    case "lamp": return merge([cyl(0.12, 0.16, 6, "#3A3E48", 0, 3, 0, 0, 0, 0, 5), box(1.6, 0.14, 0.14, "#3A3E48", 0.7, 6, 0), box(0.6, 0.2, 0.4, "#FFE89A", 1.4, 5.85, 0)]);
    case "fence": return merge([...[-3, -1.5, 0, 1.5, 3].map((x) => box(0.16, 1.2, 0.16, r.id === "cemetery" ? "#2A2A30" : "#F2F0E8", x, 0.6, 0)), box(6.4, 0.12, 0.08, r.id === "cemetery" ? "#2A2A30" : "#F2F0E8", 0, 0.9, 0), box(6.4, 0.12, 0.08, r.id === "cemetery" ? "#2A2A30" : "#F2F0E8", 0, 0.4, 0)]);
    case "billboard": { const c = ["#E84A4A", "#4AB8E8", "#F2C24A", "#B84AE8"][v % 4]; return merge([box(0.5, 7, 0.5, METAL, -3, 3.5, 0), box(0.5, 7, 0.5, METAL, 3, 3.5, 0), box(9, 4.4, 0.4, "#F2F2F2", 0, 8.6, 0), box(8.4, 3.8, 0.42, c, 0, 8.6, 0), box(4, 1, 0.44, "#FFFFFF", -1.4, 9.2, 0)]); }
    case "rock": return ico(2.2 + v * 0.6, g[4], 0, 0.8, 0, 1.3, 0.7, 1.1, 0);
    case "hedge": return merge([box(6, 1.4, 1.4, "#3A7A3A", 0, 0.7, 0), ico(0.9, "#4A8A44", -2, 1.4, 0, 1, 0.7, 1), ico(0.9, "#4A8A44", 1.6, 1.4, 0, 1, 0.7, 1)]);
  }
}
/** a puffy low-poly cloud: overlapping faceted blobs on a flat base */
export function cloudGeo(seed: number): G {
  let s = seed * 9301 + 49297; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const p: G[] = [];
  const n = 4 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 14 + (R() - 0.5) * 6, r = 10 + R() * 8; p.push(ico(r, "#FFFFFF", x, r * 0.35, (R() - 0.5) * 10, 1.2, 0.75, 1, 1)); }
  const g = merge(p);
  const pos = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < pos.count; i++) { if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) * 0.25); const t = Math.min(1, Math.max(0, (pos.getY(i) + 3) / 20)); const f = 0.8 + 0.2 * t; c.setXYZ(i, f, f, f); }
  g.computeVertexNormals();
  return g;
}
export { mirror };
