// Umbra Legion's models, all faceted low-poly shapes with colours painted into the vertices. The Umbra Knight (a dark
// armoured knight with a violet visor, horned helm and a torn cape), the eight soldier types (grunt, spearman, brute,
// archer, wolf rider, hexer, giant, knight) in four looks (beast, bone, armoured, robed) so each realm's army is its
// own, the six bosses, the captives, all on the seven-part rig; the eight blades held in the hand; the trees, rocks,
// ruins and camp props of the twelve realms; the cages, war totems, the banner, the relic cart, chests and pickups.
// "@a" / "@b" parts take each unit's faction colours, and parts made with `gl()` light themselves (eyes, runes, fire).
import * as THREE from "three";
import { box, cone, cyl, ico, merge, sph, tor, type G } from "./kit";
import type { BladeId } from "./gear";
import type { BossKind, PropKind, TreeKind, UnitKind } from "./realms";

/** mark a part as self-lit (paint channel 3) */
export function gl(g: G): G { const p = g.attributes.paint as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setX(i, 3); return g; }

export type Slot = "body" | "head" | "armL" | "armR" | "legL" | "legR" | "extra";
export const SLOTS: Slot[] = ["body", "head", "armL", "armR", "legL", "legR", "extra"];
export interface Joints { hipY: number; hipX: number; neckY: number; shX: number; shY: number; arm: number; exY: number; exZ: number }
export interface Build { parts: Partial<Record<Slot, G>>; j: Joints; r: number; h: number; quad?: boolean }
export type Look = "beast" | "bone" | "armored" | "robed";
const J = (o: Partial<Joints>): Joints => ({ hipY: 0.55, hipX: 0.16, neckY: 0.62, shX: 0.34, shY: 0.52, arm: 0.5, exY: 0.45, exZ: -0.22, ...o });
const M = (parts: G[]) => merge(parts);
const STEEL = "#b8bcc8", DARK = "#2a2a32", WOOD = "#7a5232", LEATHER = "#5a3e26", GOLD = "#e0b04a", BONE = "#e8e2d0";

// ---------------------------------------------------------------- heads, by look
function head(look: Look, eye: string, big = 1): G {
  const k = big;
  switch (look) {
    case "beast": return M([
      sph(0.21 * k, "@a", 0, 0.17 * k, 0, 1.05, 0.95, 1, 8), box(0.16 * k, 0.1 * k, 0.14 * k, "@a", 0, 0.08 * k, 0.17 * k), box(0.12 * k, 0.03, 0.06, "#f0e8d0", 0, 0.03 * k, 0.24 * k),
      cone(0.06 * k, 0.3 * k, "@a", -0.2 * k, 0.26 * k, 0, 0, 0, 1.15), cone(0.06 * k, 0.3 * k, "@a", 0.2 * k, 0.26 * k, 0, 0, 0, -1.15),
      gl(box(0.06 * k, 0.04 * k, 0.02, eye, -0.08 * k, 0.2 * k, 0.2 * k)), gl(box(0.06 * k, 0.04 * k, 0.02, eye, 0.08 * k, 0.2 * k, 0.2 * k)),
      box(0.26 * k, 0.05, 0.24 * k, "@b", 0, 0.34 * k, -0.02, -0.1),
    ]);
    case "bone": return M([
      sph(0.2 * k, BONE, 0, 0.18 * k, 0, 1, 1.05, 1, 8), box(0.15 * k, 0.08 * k, 0.15 * k, "#d8d0bc", 0, 0.04 * k, 0.05 * k),
      box(0.07 * k, 0.07 * k, 0.03, "#141418", -0.075 * k, 0.19 * k, 0.18 * k), box(0.07 * k, 0.07 * k, 0.03, "#141418", 0.075 * k, 0.19 * k, 0.18 * k),
      gl(box(0.035 * k, 0.035 * k, 0.02, eye, -0.075 * k, 0.19 * k, 0.195 * k)), gl(box(0.035 * k, 0.035 * k, 0.02, eye, 0.075 * k, 0.19 * k, 0.195 * k)),
      cyl(0.22 * k, 0.24 * k, 0.1, "@b", 0, 0.31 * k, 0, 0, 0, 0, 9), cone(0.05 * k, 0.16 * k, "@b", 0, 0.42 * k, 0),
    ]);
    case "armored": return M([
      cyl(0.2 * k, 0.22 * k, 0.36 * k, "@a", 0, 0.18 * k, 0, 0, 0, 0, 9), sph(0.2 * k, "@a", 0, 0.36 * k, 0, 1, 0.55, 1, 9),
      box(0.3 * k, 0.05 * k, 0.03, "#141418", 0, 0.2 * k, 0.205 * k), gl(box(0.24 * k, 0.025 * k, 0.02, eye, 0, 0.2 * k, 0.215 * k)),
      box(0.04 * k, 0.16 * k, 0.03, "@b", 0, 0.1 * k, 0.215 * k), cone(0.08 * k, 0.34 * k, "@b", 0, 0.52 * k, -0.06 * k, -0.5, 0, 0, 6),
    ]);
    case "robed": return M([
      cone(0.24 * k, 0.48 * k, "@a", 0, 0.24 * k, -0.03, -0.18, 0, 0, 8), sph(0.15 * k, "#0c0814", 0, 0.14 * k, 0.07 * k),
      gl(box(0.05 * k, 0.03 * k, 0.02, eye, -0.055 * k, 0.15 * k, 0.2 * k)), gl(box(0.05 * k, 0.03 * k, 0.02, eye, 0.055 * k, 0.15 * k, 0.2 * k)),
      tor(0.18 * k, 0.025, "@b", 0, 0.05 * k, 0.02, Math.PI / 2 + 0.2, 0, 0, 12),
    ]);
  }
}
const skin = (look: Look) => (look === "bone" ? BONE : look === "beast" ? "@a" : look === "robed" ? "#2a1e30" : STEEL);

/** a standard biped's arms and legs (hanging from their pivots); the right arm can carry a weapon along -y */
function limbs(look: Look, k = 1, right: G[] = [], left: G[] = []) {
  const hand = skin(look), leg = look === "armored" ? "@a" : DARK, boot = look === "bone" ? BONE : "#1e1a18";
  const thin = look === "bone" ? 0.55 : 1;
  return {
    armL: M([cyl(0.085 * k * thin, 0.075 * k * thin, 0.36, look === "bone" ? BONE : "@a", 0, -0.18, 0), box(0.2 * k, 0.1, 0.2 * k, "@b", 0, -0.02, 0), sph(0.1 * k, hand, 0, -0.42, 0, 1, 1, 1, 6), ...left]),
    armR: M([cyl(0.085 * k * thin, 0.075 * k * thin, 0.36, look === "bone" ? BONE : "@a", 0, -0.18, 0), box(0.2 * k, 0.1, 0.2 * k, "@b", 0, -0.02, 0), sph(0.1 * k, hand, 0, -0.42, 0, 1, 1, 1, 6), ...right]),
    legL: M([cyl(0.1 * k * thin, 0.085 * k * thin, 0.4, leg, 0, -0.2, 0), box(0.18 * k, 0.12, 0.26 * k, boot, 0, -0.44, 0.04)]),
    legR: M([cyl(0.1 * k * thin, 0.085 * k * thin, 0.4, leg, 0, -0.2, 0), box(0.18 * k, 0.12, 0.26 * k, boot, 0, -0.44, 0.04)]),
  };
}
function torso(look: Look, k = 1): G[] {
  if (look === "robed") return [cone(0.32 * k, 0.72, "@a", 0, 0.26, 0, 0, 0, 0, 8), box(0.28 * k, 0.2, 0.2 * k, "@a", 0, 0.52, 0), gl(box(0.04, 0.4, 0.02, "@b", 0, 0.3, 0.2 * k))];
  if (look === "bone") return [cyl(0.06, 0.06, 0.44, BONE, 0, 0.24, 0), ...[0.2, 0.3, 0.4].map((y) => box(0.3 * k, 0.05, 0.18 * k, BONE, 0, y, 0)), box(0.36 * k, 0.07, 0.22 * k, "@b", 0, 0.5, 0), box(0.32 * k, 0.12, 0.2 * k, "@a", 0, 0.06, 0)];
  return [cyl(0.25 * k, 0.21 * k, 0.5, "@a", 0, 0.25, 0, 0, 0, 0, 8), box(0.38 * k, 0.28, 0.3 * k, look === "armored" ? "@a" : "@b", 0, 0.36, 0.03), box(0.44 * k, 0.08, 0.32 * k, LEATHER, 0, 0.05, 0), box(0.12, 0.08, 0.04, GOLD, 0, 0.05, 0.17 * k)];
}

// ---------------------------------------------------------------- weapons carried by soldiers (along -y from the hand)
const club = () => [cyl(0.05, 0.09, 0.62, WOOD, 0, -0.62, 0.04), ...[0, 1, 2].map((i) => cone(0.035, 0.1, STEEL, 0.08 * Math.cos(i * 2.1), -0.78 - i * 0.06, 0.08 * Math.sin(i * 2.1), 0, 0, Math.PI / 2))];
const spear = () => [cyl(0.03, 0.03, 1.8, WOOD, 0, -0.5, 0), cone(0.07, 0.3, STEEL, 0, -1.52, 0, Math.PI, 0, 0, 6), box(0.1, 0.06, 0.06, "@b", 0, -1.3, 0)];
const axe = () => [cyl(0.045, 0.045, 1.2, WOOD, 0, -0.5, 0), box(0.5, 0.36, 0.05, STEEL, 0.2, -1.0, 0), box(0.08, 0.4, 0.07, DARK, 0, -1.0, 0)];
const bow = () => [tor(0.5, 0.025, WOOD, 0, -0.2, 0.05, Math.PI / 2, 0, Math.PI / 2, 12), cyl(0.006, 0.006, 0.98, "#f0e8d0", 0, -0.2, -0.2, Math.PI / 2)].map((g) => g);
const staff = (orb: string) => [cyl(0.03, 0.035, 1.6, "#3a2a1a", 0, -0.4, 0), gl(ico(0.11, orb, 0, -1.25, 0, 1, 1, 1, 1)), tor(0.12, 0.018, GOLD, 0, -1.25, 0, 0, 0, 0, 10)];
const sword = () => [cyl(0.035, 0.035, 0.18, LEATHER, 0, -0.02, 0), box(0.28, 0.05, 0.07, GOLD, 0, -0.12, 0), box(0.11, 0.76, 0.035, STEEL, 0, -0.54, 0), cone(0.055, 0.14, STEEL, 0, -0.99, 0, Math.PI, 0, 0, 4)];
const shield = (round: boolean) => round
  ? [cyl(0.3, 0.3, 0.06, "@b", 0, -0.3, 0.1, Math.PI / 2, 0, 0, 10), cyl(0.08, 0.08, 0.08, STEEL, 0, -0.3, 0.14, Math.PI / 2, 0, 0, 8)]
  : [box(0.5, 0.74, 0.07, "@b", 0, -0.32, 0.12), box(0.4, 0.62, 0.075, "@a", 0, -0.32, 0.125), gl(box(0.06, 0.4, 0.08, "@b", 0, -0.32, 0.13))];

export function unitModel(kind: UnitKind, look: Look, eye: string): Build {
  switch (kind) {
    case "grunt": return { parts: { body: M(torso(look, 0.95)), head: head(look, eye, 1.08), ...limbs(look, 0.95, look === "bone" ? sword() : club(), look === "armored" ? shield(true) : []) }, j: J({}), r: 0.4, h: 1.5 };
    case "spear": return { parts: { body: M(torso(look)), head: head(look, eye), ...limbs(look, 1, spear(), shield(true)) }, j: J({}), r: 0.42, h: 1.6 };
    case "brute": return { parts: {
      body: M([sph(0.42, "@a", 0, 0.34, 0, 1.05, 1, 0.9, 8), box(0.62, 0.22, 0.36, "@b", 0, 0.58, 0), box(0.5, 0.1, 0.4, LEATHER, 0, 0.06, 0), sph(0.16, "@b", -0.38, 0.66, 0, 1, 0.7, 1, 7), sph(0.16, "@b", 0.38, 0.66, 0, 1, 0.7, 1, 7)]),
      head: head(look, eye, 1.05), ...limbs(look, 1.3, axe()),
    }, j: J({ hipY: 0.5, neckY: 0.72, shX: 0.44, shY: 0.56 }), r: 0.55, h: 1.75 };
    case "archer": return { parts: {
      body: M(torso(look, 0.9)), head: head(look, eye), ...limbs(look, 0.9, [], bow()),
      extra: M([cyl(0.08, 0.08, 0.5, LEATHER, 0, -0.1, 0, 0.3), ...[-0.03, 0.03].map((x) => cyl(0.008, 0.008, 0.3, "#f0e8d0", x, 0.22, 0.04, 0.3)), box(0.05, 0.08, 0.05, "@b", 0, 0.38, 0.1)]),
    }, j: J({ exY: 0.42, exZ: -0.2 }), r: 0.4, h: 1.55 };
    case "mage": return { parts: {
      body: M([cone(0.34, 0.82, "@a", 0, 0.3, 0, 0, 0, 0, 8), box(0.28, 0.22, 0.22, "@a", 0, 0.56, 0), gl(box(0.05, 0.5, 0.02, "@b", 0, 0.3, 0.2)), tor(0.32, 0.03, "@b", 0, -0.02, 0, Math.PI / 2, 0, 0, 12)]),
      head: head("robed", eye), armL: M([cyl(0.07, 0.11, 0.36, "@a", 0, -0.17, 0), sph(0.08, skin(look), 0, -0.4, 0)]),
      armR: M([cyl(0.07, 0.11, 0.36, "@a", 0, -0.17, 0), sph(0.08, skin(look), 0, -0.4, 0), ...staff(eye)]),
    }, j: J({ neckY: 0.66 }), r: 0.4, h: 1.7 };
    case "knight": return { parts: { body: M(torso("armored", 1.05)), head: head("armored", eye, 1.02), ...limbs("armored", 1.05, sword(), shield(false)), extra: M([box(0.46, 0.66, 0.04, "@b", 0, -0.3, 0, 0.12)]) }, j: J({ exY: 0.5 }), r: 0.45, h: 1.7 };
    case "giant": return { parts: {
      body: M([sph(0.5, "@a", 0, 0.42, 0, 1.1, 1.05, 0.95, 9), sph(0.3, skin(look === "armored" ? "beast" : look), 0, 0.38, 0.22, 1, 1.1, 0.5, 7), box(0.7, 0.12, 0.5, LEATHER, 0, 0.08, 0), box(0.36, 0.3, 0.3, "@b", -0.42, 0.78, 0), box(0.36, 0.3, 0.3, "@b", 0.42, 0.78, 0), ...[-0.2, 0, 0.2].map((x) => cone(0.05, 0.2, BONE, x, 0.95, 0.12, -0.3))]),
      head: head(look, eye, 1.1),
      ...limbs(look === "armored" ? "beast" : look, 1.5, [cyl(0.09, 0.16, 1.4, WOOD, 0, -0.9, 0.05), ...[0, 1, 2, 3].map((i) => cone(0.045, 0.14, STEEL, 0.15 * Math.cos(i * 1.6), -1.35 - i * 0.05, 0.15 * Math.sin(i * 1.6), 0, i, Math.PI / 2))]),
    }, j: J({ hipY: 0.5, hipX: 0.22, neckY: 0.84, shX: 0.58, shY: 0.68 }), r: 0.7, h: 2 };
    case "rider": return { parts: {
      // a war wolf with its rider baked on its back
      body: M([box(0.44, 0.4, 0.92, "#5a5560", 0, 0, 0), box(0.46, 0.2, 0.36, "#3e3a44", 0, 0.2, -0.12), box(0.5, 0.1, 0.5, "@b", 0, 0.24, 0.04),
        cyl(0.18, 0.16, 0.42, "@a", 0, 0.5, 0.02, 0, 0, 0, 7), box(0.3, 0.2, 0.24, "@a", 0, 0.58, 0.04), sph(0.15, skin(look), 0, 0.86, 0.04, 1, 1, 1, 7),
        gl(box(0.05, 0.03, 0.02, eye, -0.05, 0.88, 0.18)), gl(box(0.05, 0.03, 0.02, eye, 0.05, 0.88, 0.18)), cone(0.12, 0.18, "@b", 0, 1.02, 0.02),
        cyl(0.025, 0.025, 1.5, WOOD, 0.26, 0.6, 0.3, 1.2), cone(0.05, 0.22, STEEL, 0.26, 0.9, 1.0, 1.2 + Math.PI / 2, 0, 0, 5)]),
      head: M([box(0.32, 0.32, 0.34, "#5a5560", 0, 0.04, 0.14), box(0.2, 0.16, 0.26, "#4a4650", 0, -0.03, 0.36), box(0.16, 0.04, 0.2, "#f0e8d0", 0, -0.1, 0.38), cone(0.07, 0.16, "#3e3a44", -0.11, 0.26, 0.08), cone(0.07, 0.16, "#3e3a44", 0.11, 0.26, 0.08), gl(box(0.05, 0.03, 0.02, "#ffcf3a", -0.09, 0.1, 0.31)), gl(box(0.05, 0.03, 0.02, "#ffcf3a", 0.09, 0.1, 0.31))]),
      legL: M([box(0.11, 0.4, 0.11, "#4a4650", 0, -0.2, 0.32), box(0.11, 0.4, 0.11, "#4a4650", 0, -0.2, -0.32)]), legR: M([box(0.11, 0.4, 0.11, "#4a4650", 0, -0.2, 0.32), box(0.11, 0.4, 0.11, "#4a4650", 0, -0.2, -0.32)]),
      extra: cone(0.09, 0.46, "#5a5560", 0, 0, -0.22, -2.2),
    }, j: J({ hipY: 0.46, hipX: 0.15, neckY: 0.14, exY: 0.1, exZ: -0.44 }), r: 0.6, h: 1.6, quad: true };
  }
}

/** the Umbra Knight: you */
export function knightModel(): Build {
  const A = "@a", B = "@b", V = "#c38aff";
  return { parts: {
    body: M([cyl(0.27, 0.22, 0.52, A, 0, 0.26, 0, 0, 0, 0, 8), box(0.44, 0.32, 0.32, A, 0, 0.36, 0.03), box(0.3, 0.2, 0.04, B, 0, 0.38, 0.19),
      gl(box(0.05, 0.22, 0.02, V, 0, 0.36, 0.215)), gl(box(0.18, 0.04, 0.02, V, 0, 0.42, 0.215)),
      box(0.5, 0.09, 0.36, "#1a1622", 0, 0.05, 0), box(0.14, 0.09, 0.05, V, 0, 0.05, 0.19), sph(0.17, A, -0.32, 0.56, 0, 1.1, 0.7, 1, 7), sph(0.17, A, 0.32, 0.56, 0, 1.1, 0.7, 1, 7),
      cone(0.05, 0.2, B, -0.38, 0.68, 0, 0, 0, 0.6), cone(0.05, 0.2, B, 0.38, 0.68, 0, 0, 0, -0.6)]),
    head: M([cyl(0.21, 0.22, 0.36, A, 0, 0.18, 0, 0, 0, 0, 9), sph(0.21, A, 0, 0.36, 0, 1, 0.6, 1, 9), box(0.32, 0.05, 0.03, "#0a0810", 0, 0.2, 0.21), gl(box(0.27, 0.03, 0.02, V, 0, 0.2, 0.222)),
      box(0.04, 0.18, 0.03, B, 0, 0.09, 0.22), cone(0.06, 0.4, B, -0.2, 0.46, 0, -0.2, 0, 0.75, 6), cone(0.06, 0.4, B, 0.2, 0.46, 0, -0.2, 0, -0.75, 6), gl(cone(0.03, 0.12, V, 0, 0.58, -0.02, -0.2))]),
    armL: M([cyl(0.09, 0.08, 0.36, A, 0, -0.18, 0), box(0.24, 0.12, 0.24, A, 0, -0.02, 0), sph(0.11, "#1a1622", 0, -0.42, 0, 1, 1, 1, 6), gl(tor(0.09, 0.015, V, 0, -0.32, 0, Math.PI / 2))]),
    armR: M([cyl(0.09, 0.08, 0.36, A, 0, -0.18, 0), box(0.24, 0.12, 0.24, A, 0, -0.02, 0), sph(0.11, "#1a1622", 0, -0.42, 0, 1, 1, 1, 6), gl(tor(0.09, 0.015, V, 0, -0.32, 0, Math.PI / 2))]),
    legL: M([cyl(0.11, 0.09, 0.4, A, 0, -0.2, 0), box(0.2, 0.13, 0.28, "#1a1622", 0, -0.44, 0.04), box(0.14, 0.1, 0.06, B, 0, -0.2, 0.1)]),
    legR: M([cyl(0.11, 0.09, 0.4, A, 0, -0.2, 0), box(0.2, 0.13, 0.28, "#1a1622", 0, -0.44, 0.04), box(0.14, 0.1, 0.06, B, 0, -0.2, 0.1)]),
    extra: M([box(0.56, 0.86, 0.04, "#241a36", 0, -0.38, 0, 0.12), box(0.5, 0.12, 0.05, B, 0, 0.02, 0.01), ...[-0.2, 0, 0.2].map((x) => cone(0.08, 0.18, "#241a36", x, -0.86, 0.06, Math.PI, 0, 0, 3)), gl(box(0.04, 0.6, 0.045, V, 0, -0.38, -0.01, 0.12))]),
  }, j: J({ exY: 0.56, exZ: -0.2 }), r: 0.45, h: 1.8 };
}

/** the captives in the cages: plain villagers who cheer when freed */
export function villagerModel(): Build {
  return { parts: {
    body: M([cyl(0.22, 0.26, 0.5, "@a", 0, 0.25, 0, 0, 0, 0, 7), box(0.4, 0.08, 0.3, "@b", 0, 0.1, 0)]),
    head: M([sph(0.2, "#f0c8a0", 0, 0.16, 0, 1, 1, 1, 8), sph(0.21, "#5a3a2a", 0, 0.22, -0.04, 1, 0.8, 1, 7), box(0.04, 0.04, 0.02, "#2a1a1a", -0.07, 0.16, 0.19), box(0.04, 0.04, 0.02, "#2a1a1a", 0.07, 0.16, 0.19)]),
    armL: M([cyl(0.07, 0.06, 0.34, "@a", 0, -0.17, 0), sph(0.08, "#f0c8a0", 0, -0.38, 0)]), armR: M([cyl(0.07, 0.06, 0.34, "@a", 0, -0.17, 0), sph(0.08, "#f0c8a0", 0, -0.38, 0)]),
    legL: M([cyl(0.08, 0.07, 0.4, "#4a3a2a", 0, -0.2, 0), box(0.14, 0.1, 0.22, "#2a1e14", 0, -0.44, 0.03)]), legR: M([cyl(0.08, 0.07, 0.4, "#4a3a2a", 0, -0.2, 0), box(0.14, 0.1, 0.22, "#2a1e14", 0, -0.44, 0.03)]),
  }, j: J({}), r: 0.35, h: 1.4 };
}

export function bossModel(k: BossKind): Build {
  const A = "@a", B = "@b", EYE = "#ffe14a";
  switch (k) {
    case "warlord": return { parts: {
      body: M([cyl(0.48, 0.4, 0.9, A, 0, 0.45, 0, 0, 0, 0, 9), box(0.86, 0.5, 0.56, B, 0, 0.62, 0.04), box(0.9, 0.14, 0.6, LEATHER, 0, 0.08, 0), gl(box(0.3, 0.3, 0.04, EYE, 0, 0.6, 0.33)),
        sph(0.32, B, -0.56, 0.96, 0, 1.1, 0.7, 1, 8), sph(0.32, B, 0.56, 0.96, 0, 1.1, 0.7, 1, 8), ...[-0.6, 0.6].flatMap((x) => [cone(0.07, 0.36, BONE, x, 1.24, 0, 0, 0, x > 0 ? -0.4 : 0.4)])]),
      head: M([cyl(0.3, 0.34, 0.5, A, 0, 0.25, 0, 0, 0, 0, 9), sph(0.3, A, 0, 0.5, 0, 1, 0.6, 1, 9), box(0.46, 0.07, 0.04, "#0a0810", 0, 0.28, 0.32), gl(box(0.38, 0.04, 0.03, EYE, 0, 0.28, 0.335)),
        cone(0.09, 0.6, BONE, -0.32, 0.66, 0, -0.2, 0, 0.8, 6), cone(0.09, 0.6, BONE, 0.32, 0.66, 0, -0.2, 0, -0.8, 6), gl(cone(0.06, 0.24, EYE, 0, 0.84, -0.04, -0.3))]),
      armL: M([cyl(0.17, 0.15, 0.64, A, 0, -0.32, 0), sph(0.18, "#1a1622", 0, -0.72, 0), box(0.9, 1.3, 0.1, B, 0, -0.6, 0.24), gl(box(0.12, 0.8, 0.11, EYE, 0, -0.6, 0.25))]),
      armR: M([cyl(0.17, 0.15, 0.64, A, 0, -0.32, 0), sph(0.18, "#1a1622", 0, -0.72, 0), cyl(0.06, 0.06, 2.3, WOOD, 0, -1.3, 0), box(1.1, 0.7, 0.08, STEEL, 0.4, -2.2, 0), box(0.12, 0.72, 0.1, DARK, 0, -2.2, 0), gl(box(0.8, 0.04, 0.09, EYE, 0.48, -2.0, 0))]),
      legL: M([cyl(0.2, 0.17, 0.54, A, 0, -0.27, 0), box(0.34, 0.16, 0.44, "#1a1622", 0, -0.56, 0.06)]), legR: M([cyl(0.2, 0.17, 0.54, A, 0, -0.27, 0), box(0.34, 0.16, 0.44, "#1a1622", 0, -0.56, 0.06)]),
      extra: M([box(1.0, 1.4, 0.05, B, 0, -0.62, 0, 0.14), box(0.9, 0.16, 0.06, A, 0, 0.04, 0.01)]),
    }, j: J({ hipY: 0.62, hipX: 0.26, neckY: 1.02, shX: 0.62, shY: 0.92, arm: 0.76, exY: 0.96, exZ: -0.32 }), r: 0.8, h: 2.6 };
    case "lich": return { parts: {
      body: M([cone(0.6, 1.5, A, 0, 0.62, 0, 0, 0, 0, 9), box(0.6, 0.42, 0.4, A, 0, 1.1, 0), gl(box(0.1, 1.0, 0.02, B, 0, 0.62, 0.34)), tor(0.6, 0.05, B, 0, -0.06, 0, Math.PI / 2, 0, 0, 14), sph(0.3, A, -0.36, 1.3, 0, 1, 0.6, 1), sph(0.3, A, 0.36, 1.3, 0, 1, 0.6, 1)]),
      head: M([sph(0.28, BONE, 0, 0.2, 0.04, 1, 1.05, 1, 8), box(0.2, 0.1, 0.2, "#d8d0bc", 0, 0.04, 0.1), box(0.1, 0.09, 0.03, "#0a0810", -0.1, 0.22, 0.29), box(0.1, 0.09, 0.03, "#0a0810", 0.1, 0.22, 0.29),
        gl(box(0.06, 0.06, 0.02, B, -0.1, 0.22, 0.305)), gl(box(0.06, 0.06, 0.02, B, 0.1, 0.22, 0.305)), ...[0, 1, 2, 3, 4].map((i) => gl(cone(0.05, 0.3 + (i === 2 ? 0.14 : 0), B, (i - 2) * 0.12, 0.5, 0, 0, 0, (i - 2) * -0.18, 5)))]),
      armL: M([cyl(0.12, 0.18, 0.6, A, 0, -0.28, 0), sph(0.1, BONE, 0, -0.64, 0), gl(sph(0.16, B, 0, -0.78, 0.06, 1, 1, 1, 7))]),
      armR: M([cyl(0.12, 0.18, 0.6, A, 0, -0.28, 0), sph(0.1, BONE, 0, -0.64, 0), cyl(0.04, 0.05, 2.4, "#2a1e2a", 0, -0.6, 0.1), gl(ico(0.24, B, 0, -1.9, 0.1, 1, 1.3, 1, 1)), tor(0.26, 0.03, GOLD, 0, -1.9, 0.1, 0, 0, 0, 12)]),
    }, j: J({ hipY: 0.4, neckY: 1.32, shX: 0.46, shY: 1.18, arm: 0.7 }), r: 0.7, h: 2.6 };
    case "golem": return { parts: {
      body: M([ico(0.7, A, 0, 0.62, 0, 1.15, 1, 0.9, 0), ico(0.3, A, -0.5, 1.06, -0.1), ico(0.3, A, 0.5, 1.06, -0.1), gl(box(0.36, 0.1, 0.06, B, 0, 0.7, 0.6)), gl(box(0.1, 0.36, 0.06, B, 0, 0.6, 0.6)), ...[-0.4, 0, 0.4].map((x) => gl(cone(0.08, 0.3, B, x, 1.3, -0.2, -0.3, 0, 0, 4)))]),
      head: M([ico(0.3, A, 0, 0.16, 0.14), gl(box(0.09, 0.07, 0.04, B, -0.11, 0.18, 0.42)), gl(box(0.09, 0.07, 0.04, B, 0.11, 0.18, 0.42))]),
      armL: M([ico(0.28, A, 0, -0.24, 0), ico(0.24, A, 0, -0.7, 0.02), ico(0.36, B, 0, -1.08, 0.04)]), armR: M([ico(0.28, A, 0, -0.24, 0), ico(0.24, A, 0, -0.7, 0.02), ico(0.36, B, 0, -1.08, 0.04)]),
      legL: M([ico(0.3, A, 0, -0.26, 0), box(0.42, 0.2, 0.5, "#2a2a30", 0, -0.56, 0.06)]), legR: M([ico(0.3, A, 0, -0.26, 0), box(0.42, 0.2, 0.5, "#2a2a30", 0, -0.56, 0.06)]),
    }, j: J({ hipY: 0.62, hipX: 0.34, neckY: 1.2, shX: 0.86, shY: 1.0, arm: 1.0 }), r: 1.0, h: 3 };
    case "dragon": return { parts: {
      body: M([sph(0.7, A, 0, 0, 0, 0.9, 0.8, 1.6, 9), sph(0.44, B, 0, -0.26, 0.2, 0.8, 0.5, 1.4, 8), ...[-0.7, -0.35, 0, 0.35, 0.7].map((z) => cone(0.1, 0.34, B, 0, 0.58, z, -0.3, 0, 0, 5))]),
      head: M([box(0.56, 0.46, 0.66, A, 0, 0.14, 0.38), box(0.42, 0.24, 0.56, A, 0, 0.02, 0.8), box(0.36, 0.06, 0.48, "#f0e8d0", 0, -0.12, 0.82), cone(0.08, 0.5, BONE, -0.2, 0.46, 0.18, -0.8, 0, 0.2), cone(0.08, 0.5, BONE, 0.2, 0.46, 0.18, -0.8, 0, -0.2),
        gl(box(0.08, 0.07, 0.03, EYE, -0.2, 0.24, 0.72)), gl(box(0.08, 0.07, 0.03, EYE, 0.2, 0.24, 0.72)), gl(box(0.2, 0.05, 0.06, "#ff8a3a", 0, -0.06, 1.08))]),
      armL: M([box(2.0, 0.05, 1.1, B, -1.0, 0, -0.1), box(0.9, 0.05, 0.7, B, -2.2, 0, -0.36), cyl(0.05, 0.05, 2.2, A, -1.1, 0.04, 0.4, 0, 0, Math.PI / 2)]),
      armR: M([box(2.0, 0.05, 1.1, B, 1.0, 0, -0.1), box(0.9, 0.05, 0.7, B, 2.2, 0, -0.36), cyl(0.05, 0.05, 2.2, A, 1.1, 0.04, 0.4, 0, 0, Math.PI / 2)]),
      legL: M([box(0.22, 0.7, 0.22, A, 0, -0.35, 0.5), box(0.22, 0.7, 0.22, A, 0, -0.35, -0.5)]), legR: M([box(0.22, 0.7, 0.22, A, 0, -0.35, 0.5), box(0.22, 0.7, 0.22, A, 0, -0.35, -0.5)]),
      extra: M([cone(0.32, 2.4, A, 0, 0, -1.2, -Math.PI / 2, 0, 0, 8), cone(0.2, 0.4, B, 0, 0, -2.5, -Math.PI / 2, 0, 0, 4)]),
    }, j: J({ hipY: 0.72, hipX: 0.36, neckY: 0.3, shX: 0.4, shY: 0.3, exY: 0, exZ: -0.9 }), r: 1.3, h: 2, quad: true };
    case "serpent": return { parts: {
      body: M([0, 1, 2, 3, 4].map((i) => sph(0.62 - i * 0.07, i % 2 ? B : A, Math.sin(i * 1.3) * 0.5, 0.3 + i * 0.05, -i * 0.66, 1, 0.8, 1.2, 9))),
      head: M([box(0.66, 0.52, 0.82, A, 0, 0.4, 0.5), box(0.5, 0.2, 0.62, B, 0, 0.14, 0.62), ...[-0.24, 0, 0.24].map((x) => cone(0.07, 0.4, B, x, 0.74, 0.3, -0.5, 0, 0, 4)),
        gl(box(0.1, 0.08, 0.03, EYE, -0.24, 0.52, 0.92)), gl(box(0.1, 0.08, 0.03, EYE, 0.24, 0.52, 0.92)), ...[-0.2, 0.2].map((x) => cone(0.04, 0.2, BONE, x, 0.12, 0.96, Math.PI))]),
      armL: M([box(0.9, 0.05, 0.5, B, -0.45, 0, 0, 0, 0, 0.3)]), armR: M([box(0.9, 0.05, 0.5, B, 0.45, 0, 0, 0, 0, -0.3)]),
      extra: M([cone(0.34, 2.0, A, 0, 0, -1.0, -Math.PI / 2, 0, 0, 8), gl(cone(0.12, 0.5, B, 0, 0, -2.1, -Math.PI / 2, 0, 0, 4))]),
    }, j: J({ hipY: 0.5, neckY: 0.9, shX: 0.6, shY: 0.5, exY: 0.4, exZ: -3.0 }), r: 1.2, h: 2.2 };
    case "spider": return { parts: {
      body: M([sph(0.62, A, 0, 0.14, -0.5, 1, 0.8, 1.2, 9), sph(0.36, A, 0, 0.06, 0.32, 1, 0.8, 1, 8), gl(box(0.3, 0.04, 0.24, B, 0, 0.62, -0.56)), gl(box(0.06, 0.04, 0.4, B, 0, 0.62, -0.56)),
        ...[[-0.12, 0.12], [0.12, 0.12], [-0.2, 0.04], [0.2, 0.04]].map(([x, y]) => gl(sph(0.06, EYE, x, y + 0.14, 0.66)))]),
      head: M([cone(0.06, 0.4, BONE, -0.12, -0.2, 0.62, 0.6), cone(0.06, 0.4, BONE, 0.12, -0.2, 0.62, 0.6)]),
      legL: M([-0.6, -0.2, 0.2, 0.5].map((z) => M([box(1.2, 0.08, 0.08, B, -0.6, 0.2, z, 0, 0, -0.5), box(0.08, 0.9, 0.08, A, -1.16, -0.2, z)]))),
      legR: M([-0.6, -0.2, 0.2, 0.5].map((z) => M([box(1.2, 0.08, 0.08, B, 0.6, 0.2, z, 0, 0, 0.5), box(0.08, 0.9, 0.08, A, 1.16, -0.2, z)]))),
    }, j: J({ hipY: 0.7, hipX: 0.1, neckY: 0.2 }), r: 1.3, h: 1.6, quad: true };
  }
}

/** the blades in the knight's hand, built along -y from the grip */
export function bladeModel(id: BladeId, color: string, glowC: string): G {
  const g = glowC;
  switch (id) {
    case "raven": return M([cyl(0.04, 0.04, 1.2, "#2a1e1a", 0, -0.5, 0), box(0.62, 0.46, 0.05, color, 0.24, -1.0, 0), gl(box(0.6, 0.03, 0.06, g, 0.26, -0.78, 0)), cone(0.06, 0.2, color, 0, -1.2, 0, Math.PI)]);
    case "moon": return M([cyl(0.03, 0.03, 2.2, "#3a3a4a", 0, -0.8, 0), cone(0.09, 0.5, color, 0, -2.1, 0, Math.PI, 0, 0, 4), gl(tor(0.14, 0.02, g, 0, -1.82, 0, 0, 0, 0, 10)), gl(box(0.04, 0.4, 0.04, g, 0, -2.05, 0))]);
    case "grave": return M([cyl(0.035, 0.035, 2.0, "#2a2a32", 0, -0.7, 0), box(0.9, 0.12, 0.04, color, 0.4, -1.66, 0, 0, 0, -0.35), cone(0.06, 0.4, color, 0.84, -1.84, 0, 0, 0, 1.2, 4), gl(box(0.8, 0.025, 0.05, g, 0.4, -1.6, 0, 0, 0, -0.35))]);
    case "titan": return M([cyl(0.05, 0.05, 1.3, "#4a3a2a", 0, -0.55, 0), box(0.6, 0.42, 0.42, color, 0, -1.22, 0), box(0.64, 0.08, 0.44, GOLD, 0, -1.22, 0), gl(box(0.14, 0.14, 0.45, g, 0, -1.22, 0))]);
    case "void": return M([cyl(0.03, 0.03, 0.26, "#3a1a3a", 0, -0.04, 0), tor(0.07, 0.02, GOLD, 0, -0.18, 0, Math.PI / 2, 0, 0, 8), box(0.07, 1.1, 0.025, color, 0, -0.76, 0, 0, 0, 0.04), gl(box(0.025, 1.08, 0.03, g, 0.025, -0.76, 0, 0, 0, 0.04))]);
    case "sun": return M([cyl(0.045, 0.045, 0.32, "#5a3a1a", 0, -0.06, 0), box(0.5, 0.08, 0.1, GOLD, 0, -0.24, 0), box(0.2, 1.36, 0.05, color, 0, -0.96, 0), cone(0.1, 0.24, color, 0, -1.76, 0, Math.PI, 0, 0, 4), gl(box(0.07, 1.3, 0.06, g, 0, -0.96, 0))]);
    case "abyss": return M([cyl(0.03, 0.03, 0.2, "#2a1a2a", 0, -0.02, 0), box(0.24, 0.04, 0.06, "#5a2a6a", 0, -0.12, 0), box(0.08, 0.8, 0.03, color, 0, -0.56, 0, 0, 0, -0.08), gl(box(0.03, 0.78, 0.04, g, 0.02, -0.56, 0, 0, 0, -0.08)), cone(0.045, 0.14, color, -0.06, -1.0, 0, Math.PI, 0, 0, 4)]);
    default: return M([...sword().slice(0, 2), box(0.11, 0.86, 0.035, color, 0, -0.58, 0), cone(0.055, 0.16, color, 0, -1.09, 0, Math.PI, 0, 0, 4), gl(box(0.03, 0.8, 0.04, g, 0, -0.58, 0))]);
  }
}
/** the second blade of the Abyss Twinblades, in the left hand */
export const offhandModel = (color: string, glowC: string) => bladeModel("abyss", color, glowC);

// ---------------------------------------------------------------- the land
/** trees: trunk and canopy; canopy vertices sway in the wind (height above 1.2 m) */
export function treeModel(k: TreeKind, v: number, leaf: string, leaf2: string): G {
  const s = 0.85 + v * 0.4;
  switch (k) {
    case "pine": return M([cyl(0.14 * s, 0.2 * s, 1.4 * s, "#5a3e26", 0, 0.7 * s, 0, 0, 0, 0, 6), cone(1.3 * s, 1.7 * s, leaf, 0, 1.9 * s, 0, 0, 0, 0, 7), cone(1.0 * s, 1.5 * s, leaf2, 0, 2.8 * s, 0, 0, 0.3, 0, 7), cone(0.66 * s, 1.3 * s, leaf, 0, 3.6 * s, 0, 0, 0.6, 0, 7)]);
    case "oak": return M([cyl(0.2 * s, 0.3 * s, 1.8 * s, "#6a4a2a", 0, 0.9 * s, 0, 0, 0, 0, 6), cyl(0.08 * s, 0.12 * s, 1.0 * s, "#6a4a2a", 0.4 * s, 1.9 * s, 0, 0, 0, -0.7, 5), ico(1.25 * s, leaf, 0, 2.8 * s, 0, 1.1, 0.85, 1.05, 1), ico(0.9 * s, leaf2, 0.8 * s, 2.5 * s, 0.3 * s, 1, 0.8, 1, 0), ico(0.85 * s, leaf2, -0.7 * s, 2.6 * s, -0.4 * s, 1, 0.8, 1, 0), ico(0.7 * s, leaf, 0.1 * s, 3.5 * s, -0.2 * s, 1, 0.8, 1, 0)]);
    case "palm": return M([...[0, 1, 2, 3, 4].map((i) => cyl(0.13 * s, 0.16 * s, 0.85 * s, i % 2 ? "#8a6a3a" : "#7a5a32", Math.sin(i * 0.35) * 0.3 * s, (0.42 + i * 0.8) * s, 0, 0, 0, -0.08)), ...[0, 1, 2, 3, 4, 5].map((i) => box(0.42 * s, 0.05, 2.2 * s, i % 2 ? leaf : leaf2, Math.cos(i * 1.05) * 0.9 * s + 0.35 * s, 4.0 * s, Math.sin(i * 1.05) * 0.9 * s, -0.25, -i * 1.05 + Math.PI / 2, 0)), sph(0.22 * s, "#5a3a1a", 0.35 * s, 3.9 * s, 0)]);
    case "dead": return M([cyl(0.12 * s, 0.24 * s, 2.6 * s, "#4a3a32", 0, 1.3 * s, 0, 0, 0, 0.06, 5), cyl(0.05 * s, 0.09 * s, 1.3 * s, "#4a3a32", 0.45 * s, 2.3 * s, 0, 0, 0, -0.9, 4), cyl(0.04 * s, 0.08 * s, 1.1 * s, "#4a3a32", -0.4 * s, 2.0 * s, 0.1, 0.2, 0, 0.9, 4), cyl(0.03 * s, 0.06 * s, 0.8 * s, "#4a3a32", 0.1 * s, 2.9 * s, -0.3 * s, -0.6, 0, 0.2, 4)]);
    case "crystal": return M([gl(cone(0.5 * s, 3.2 * s, leaf, 0, 1.6 * s, 0, 0, 0, 0.08, 5)), gl(cone(0.32 * s, 2.0 * s, leaf2, 0.5 * s, 1.0 * s, 0.2 * s, 0, 0.5, -0.4, 5)), cone(0.3 * s, 1.7 * s, leaf, -0.46 * s, 0.8 * s, -0.2 * s, 0.2, 0.9, 0.5, 5), ico(0.5 * s, "#3a3a52", 0, 0.1, 0, 1.4, 0.5, 1.4, 0)]);
    case "mushroom": return M([cyl(0.22 * s, 0.32 * s, 2.0 * s, "#e8dcc0", 0, 1.0 * s, 0, 0, 0, 0, 7), sph(1.3 * s, leaf, 0, 2.2 * s, 0, 1, 0.5, 1, 10), ...[0, 1, 2, 3, 4].map((i) => gl(sph(0.16 * s, leaf2, Math.cos(i * 1.3) * 0.8 * s, 2.55 * s, Math.sin(i * 1.3) * 0.8 * s, 1, 0.5, 1, 5))), cyl(0.9 * s, 1.2 * s, 0.1, "#c8b8a0", 0, 1.95 * s, 0, 0, 0, 0, 10)]);
    case "blossom": return M([cyl(0.16 * s, 0.24 * s, 1.8 * s, "#5a3a32", 0, 0.9 * s, 0, 0, 0, 0.1, 6), cyl(0.07 * s, 0.11 * s, 1.1 * s, "#5a3a32", -0.5 * s, 1.9 * s, 0, 0, 0, 0.8, 5), ico(1.2 * s, leaf, 0.1 * s, 2.7 * s, 0, 1.15, 0.8, 1.1, 1), ico(0.85 * s, leaf2, -0.9 * s, 2.5 * s, 0.2 * s, 1, 0.75, 1, 0), ico(0.75 * s, leaf2, 0.9 * s, 2.4 * s, -0.3 * s, 1, 0.75, 1, 0)]);
    case "cactus": return M([cyl(0.32 * s, 0.36 * s, 2.6 * s, leaf, 0, 1.3 * s, 0, 0, 0, 0, 8), sph(0.32 * s, leaf, 0, 2.6 * s, 0, 1, 0.8, 1, 8), cyl(0.18 * s, 0.2 * s, 0.9 * s, leaf2, 0.6 * s, 1.6 * s, 0, 0, 0, 0, 7), cyl(0.18 * s, 0.18 * s, 0.6 * s, leaf2, 0.38 * s, 1.2 * s, 0, 0, 0, Math.PI / 2, 7), cyl(0.16 * s, 0.18 * s, 0.7 * s, leaf2, -0.55 * s, 1.9 * s, 0, 0, 0, 0, 7), cyl(0.16 * s, 0.16 * s, 0.5 * s, leaf2, -0.36 * s, 1.55 * s, 0, 0, 0, Math.PI / 2, 7), gl(sph(0.12 * s, "#ff7ab0", 0, 2.9 * s, 0, 1, 0.7, 1, 6))]);
  }
}
export const TREE_R: Record<TreeKind, number> = { pine: 0.5, oak: 0.6, palm: 0.4, dead: 0.35, crystal: 0.6, mushroom: 0.45, blossom: 0.55, cactus: 0.45 };

export function propModel(k: PropKind, accent: string, stone: string): G {
  switch (k) {
    case "rock": return M([ico(1.1, stone, 0, 0.45, 0, 1.3, 0.75, 1, 0), ico(0.6, stone, 0.9, 0.2, 0.4, 1, 0.7, 1, 0), ico(0.4, stone, -0.8, 0.12, -0.3, 1, 0.6, 1, 0)]);
    case "ruin": return M([box(0.8, 3.2, 0.8, stone, 0, 1.6, 0), box(1.1, 0.3, 1.1, stone, 0, 3.3, 0), box(0.8, 1.6, 0.8, stone, 2.6, 0.8, 0.2), box(3.4, 0.5, 0.9, stone, 1.3, 3.55, 0, 0, 0, -0.06), box(0.9, 0.4, 0.7, stone, 1.6, 0.2, 1.1, 0.3, 0.5, 0.2), gl(box(0.2, 0.5, 0.82, accent, 0, 2.2, 0))]);
    case "tent": return M([cone(1.8, 2.6, accent, 0, 1.3, 0, 0, Math.PI / 4, 0, 4), cyl(0.05, 0.05, 3.0, WOOD, 0, 1.5, 0), box(0.6, 1.1, 0.05, "#1a1410", 0, 0.55, 1.15, -0.28), box(0.4, 0.3, 0.02, "#f0e8d0", 0, 2.9, 0.1)]);
    case "banner": return M([cyl(0.06, 0.07, 4.2, WOOD, 0, 2.1, 0), box(1.0, 1.8, 0.04, accent, 0.5, 3.1, 0), box(1.0, 0.16, 0.05, GOLD, 0.5, 4.0, 0), cone(0.1, 0.24, GOLD, 0, 4.3, 0)]);
    case "crate": return M([box(1, 1, 1, "#8a6a3a", 0, 0.5, 0), box(1.04, 0.12, 1.04, "#5a4026", 0, 0.94, 0), box(1.04, 0.12, 1.04, "#5a4026", 0, 0.06, 0), box(0.7, 0.7, 0.7, "#8a6a3a", 0.3, 1.35, 0.1, 0, 0.5, 0)]);
    case "statue": return M([box(1.4, 0.6, 1.4, stone, 0, 0.3, 0), cyl(0.36, 0.42, 1.6, stone, 0, 1.4, 0, 0, 0, 0, 8), sph(0.36, stone, 0, 2.5, 0, 1, 1, 1, 8), box(1.4, 0.2, 0.3, stone, 0, 1.9, 0, 0, 0, 0.4), cone(0.2, 0.5, stone, 0, 2.95, 0), gl(box(0.24, 0.05, 0.04, accent, 0, 2.52, 0.34))]);
    case "spike": return M([...[0, 1, 2, 3, 4].map((i) => cone(0.18, 1.4 + (i % 3) * 0.4, "#3a3236", Math.cos(i * 1.25) * 0.6, 0.7, Math.sin(i * 1.25) * 0.6, Math.cos(i) * 0.3, 0, Math.sin(i) * 0.3, 5)), box(2.0, 0.2, 0.2, WOOD, 0, 0.5, 0, 0, 0.4, 0)]);
    case "bones": return M([sph(0.34, BONE, 0, 0.26, 0, 1, 1, 1.1, 7), box(0.1, 0.1, 0.05, "#141418", -0.1, 0.3, 0.32), box(0.1, 0.1, 0.05, "#141418", 0.1, 0.3, 0.32), cyl(0.05, 0.05, 1.1, BONE, 0.6, 0.06, 0.2, 0, 0.7, Math.PI / 2), cyl(0.05, 0.05, 0.9, BONE, -0.5, 0.06, -0.3, 0, -0.5, Math.PI / 2), ...[0, 1, 2].map((i) => tor(0.36, 0.04, BONE, 0.2, 0.2, -0.6 - i * 0.18, 0, Math.PI / 2, 0, 10))]);
    case "torch": return M([cyl(0.07, 0.09, 1.8, WOOD, 0, 0.9, 0), cyl(0.18, 0.12, 0.24, "#3a3236", 0, 1.86, 0, 0, 0, 0, 7), gl(cone(0.14, 0.5, "#ffb84a", 0, 2.2, 0, 0, 0, 0, 6)), gl(cone(0.08, 0.32, "#fff0a8", 0, 2.16, 0, 0, 0, 0, 5))]);
    case "crystal": return M([gl(cone(0.32, 1.8, accent, 0, 0.9, 0, 0, 0, 0.12, 5)), gl(cone(0.22, 1.2, accent, 0.36, 0.6, 0.1, 0, 0, -0.5, 5)), cone(0.2, 1.0, accent, -0.3, 0.5, -0.1, 0.3, 0, 0.5, 5)]);
    case "pillar": return M([box(1.1, 0.4, 1.1, stone, 0, 0.2, 0), cyl(0.38, 0.42, 4.0, stone, 0, 2.4, 0, 0, 0, 0, 8), box(1.0, 0.36, 1.0, stone, 0, 4.5, 0), gl(tor(0.44, 0.04, accent, 0, 3.6, 0, Math.PI / 2, 0, 0, 12))]);
    case "fence": return M([...[-1.5, -0.5, 0.5, 1.5].map((x) => box(0.14, 1.2, 0.14, WOOD, x, 0.6, 0)), box(3.2, 0.12, 0.08, WOOD, 0, 0.9, 0), box(3.2, 0.12, 0.08, WOOD, 0, 0.45, 0)]);
  }
}
export const PROP_R: Record<PropKind, number> = { rock: 1.4, ruin: 1.4, tent: 1.6, banner: 0.2, crate: 0.8, statue: 0.9, spike: 0.9, bones: 0, torch: 0.15, crystal: 0.4, pillar: 0.6, fence: 0 };

/** grass tufts and flowers scattered near the camera */
export function tuftModel(grass: string, flower: string): G {
  return M([...[0, 1, 2, 3, 4].map((i) => cone(0.05, 0.42 + (i % 2) * 0.16, grass, Math.cos(i * 1.3) * 0.12, 0.2, Math.sin(i * 1.3) * 0.12, Math.cos(i) * 0.25, 0, Math.sin(i) * 0.25, 3)), sph(0.06, flower, 0.14, 0.42, 0.04, 1, 0.7, 1, 5)]);
}

// ---------------------------------------------------------------- battlefield objects
export function cageModel(): G {
  return M([box(2.0, 0.2, 2.0, "#3a3236", 0, 0.1, 0), box(2.0, 0.2, 2.0, "#3a3236", 0, 2.1, 0), ...[-0.9, -0.3, 0.3, 0.9].flatMap((v) => [box(0.08, 2.0, 0.08, "#6a6a72", v, 1.1, 0.95), box(0.08, 2.0, 0.08, "#6a6a72", v, 1.1, -0.95), box(0.08, 2.0, 0.08, "#6a6a72", 0.95, 1.1, v), box(0.08, 2.0, 0.08, "#6a6a72", -0.95, 1.1, v)]), box(0.3, 0.36, 0.1, GOLD, 0, 1.2, 1.0), gl(box(0.12, 0.12, 0.11, "#ff5a5a", 0, 1.2, 1.01))]);
}
/** a war totem: a drum on a tower of skulls and the faction's banners; while it stands, soldiers keep coming */
export function totemModel(): G {
  return M([cyl(1.2, 1.4, 0.5, "#3a3236", 0, 0.25, 0, 0, 0, 0, 8), cyl(0.5, 0.6, 3.4, WOOD, 0, 2.2, 0, 0, 0, 0, 8), ...[0.9, 1.8, 2.7].map((y) => tor(0.56, 0.08, "@b", 0, y, 0, Math.PI / 2, 0, 0, 10)), cyl(0.9, 0.9, 0.9, "@a", 0, 4.3, 0, 0, 0, 0, 10), cyl(0.92, 0.92, 0.1, "#f0e8d0", 0, 4.78, 0, 0, 0, 0, 10),
    sph(0.36, BONE, 0, 5.2, 0.1, 1, 1, 1, 7), gl(box(0.1, 0.1, 0.04, "#ff4a3a", -0.12, 5.24, 0.44)), gl(box(0.1, 0.1, 0.04, "#ff4a3a", 0.12, 5.24, 0.44)), box(0.06, 2.0, 0.06, WOOD, 1.0, 4.4, 0), box(0.9, 1.3, 0.04, "@a", 1.46, 4.8, 0), box(0.06, 2.0, 0.06, WOOD, -1.0, 4.4, 0), box(0.9, 1.3, 0.04, "@a", -1.46, 4.8, 0)]);
}
/** your war banner (hold missions) */
export function bannerModel(): G {
  return M([cyl(0.08, 0.1, 6.2, "#2a1e2a", 0, 3.1, 0), box(1.6, 2.6, 0.05, "#2a1440", 0.8, 4.6, 0), gl(box(0.6, 0.6, 0.06, "#c38aff", 0.8, 4.9, 0, 0, 0, Math.PI / 4)), gl(box(1.6, 0.12, 0.06, "#c38aff", 0.8, 3.36, 0)), box(1.8, 0.16, 0.08, GOLD, 0.8, 5.9, 0), cone(0.16, 0.4, GOLD, 0, 6.4, 0), cyl(0.7, 0.9, 0.3, "#3a3236", 0, 0.15, 0, 0, 0, 0, 8)]);
}
/** the relic cart (escort missions): a wagon with a glowing soul crystal */
export function cartModel(): G {
  return M([box(1.8, 0.5, 2.8, "#6a4a2a", 0, 0.8, 0), box(1.9, 0.12, 2.9, "#3a2a1a", 0, 1.08, 0), ...[-1, 1].flatMap((x) => [-0.9, 0.9].map((z) => cyl(0.5, 0.5, 0.14, "#4a3420", x, 0.5, z, 0, 0, Math.PI / 2, 10))), gl(ico(0.6, "#c38aff", 0, 1.9, 0, 0.8, 1.5, 0.8, 0)), tor(0.6, 0.05, GOLD, 0, 1.5, 0, Math.PI / 2, 0, 0, 12), box(0.12, 0.12, 1.4, WOOD, 0, 0.7, 2.0)]);
}
export function chestModel(): G {
  return M([box(1.1, 0.6, 0.8, "#7a4a22", 0, 0.3, 0), box(1.14, 0.3, 0.84, "#8a5a2a", 0, 0.72, 0), box(1.16, 0.08, 0.86, GOLD, 0, 0.58, 0), box(0.18, 0.24, 0.06, GOLD, 0, 0.56, 0.42), gl(box(0.08, 0.08, 0.07, "#ffe14a", 0, 0.56, 0.44))]);
}
export const coinModel = () => M([cyl(0.28, 0.28, 0.07, "#e0a020", 0, 0, 0, Math.PI / 2, 0, 0, 10), gl(cyl(0.2, 0.2, 0.08, "#ffd23a", 0, 0, 0, Math.PI / 2, 0, 0, 8))]);
export const heartModel = () => M([gl(sph(0.22, "#ff4d6d", -0.14, 0.1, 0, 1, 1, 0.7, 7)), gl(sph(0.22, "#ff4d6d", 0.14, 0.1, 0, 1, 1, 0.7, 7)), gl(cone(0.3, 0.42, "#ff4d6d", 0, -0.18, 0, Math.PI, 0, 0, 8))]);
export const orbModel = () => M([gl(ico(0.3, "#ffffff", 0, 0, 0, 1, 1, 1, 1)), tor(0.42, 0.03, GOLD, 0, 0, 0, Math.PI / 2, 0, 0, 14)]);
/** a bolt, an orb or a fireball in flight (pointing +z) */
export const boltModel = () => M([gl(cone(0.08, 0.7, "#ffffff", 0, 0, 0, Math.PI / 2, 0, 0, 5))]);
export const arrowModel = () => M([cyl(0.02, 0.02, 0.9, "#8a6a3a", 0, 0, 0, Math.PI / 2), cone(0.05, 0.14, "#c8ccd8", 0, 0, 0.5, Math.PI / 2, 0, 0, 4), box(0.12, 0.02, 0.16, "#e8e0d0", 0, 0, -0.4)]);
