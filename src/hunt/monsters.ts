// Stickman Cube Hunter's monsters and bosses, built from shaded blocks with glowing eyes. Thirteen monsters — mossy
// goblin Mosslings, crossbow Skulkers, bouncing Jelly cubes, walking Fuse Crates, Glimwing cube bats, stone Brutes,
// shielded Knights, floating Ember sprites, snowball Yetis, cube Spinner spiders, wrapped Mummies, teleporting Shades
// and Clacker crabs — and eight giant bosses (the Mossy Ogre King, the Slime Queen, the Sand Pharaoh, the Frost Titan,
// the Storm Wyvern, the Crystal Matriarch, the Magma Golem, the Hollow King). Each is made of up to seven parts (body,
// head, two arms, two legs, and one extra — wings, a tail, a cape, a shield or a fuse) drawn as one instanced mesh per
// part per kind and posed every frame from a handful of joint angles (walking, hopping, flapping, aiming, swinging,
// slamming, flinching, freezing, dying), so a whole crowd costs a few draw calls and nothing is allocated per frame.
import * as THREE from "three";
import { Vox, voxMaterial } from "./vox";
import type { BossKind, MonsterKind, World } from "./worlds";

export type Slot = "body" | "head" | "armL" | "armR" | "legL" | "legR" | "extra";
export const SLOTS: Slot[] = ["body", "head", "armL", "armR", "legL", "legR", "extra"];
export interface Joints { hipY: number; torsoH: number; shX: number; shY: number; shZ: number; hipZ: number; exX: number; exY: number; exZ: number }
export interface Build { parts: Partial<Record<Slot, THREE.BufferGeometry>>; j: Joints; flyer: boolean; /** body half-width, height (scale 1) */ w: number; h: number }

const J = (o: Partial<Joints>): Joints => ({ hipY: 0.6, torsoH: 0.8, shX: 0, shY: 0.7, shZ: 0.42, hipZ: 0.2, exX: 0, exY: 0.5, exZ: 0, ...o });
const geo = (f: (v: Vox) => void) => { const v = new Vox(); f(v); return v.geometry(); };
/** two glowing eyes on the front-facing side (+x), set at height y, spread dz */
function eyes(v: Vox, x: number, y: number, dz: number, s: number, col: string) { for (const z of [-dz, dz]) { v.box(x, y - s / 2, z - s / 2, x + 0.05, y + s / 2, z + s / 2, col, { glow: 1, ao: 0 }); } }

export function monsterModel(kind: MonsterKind, w: World): Build {
  switch (kind) {
    case "mossling": {
      const skin = w.id === "bayou" ? "#5a7a4a" : w.id === "frost" ? "#6a9a8a" : "#7ab04a", moss = w.id === "blossom" ? "#ff9cc8" : "#3f8a2a";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.32, 0, 0.62, 0.64, 0.5, skin); v.cube(0, 0.18, 0, 0.66, 0.2, 0.54, "#6a4a2a"); }),
          head: geo((v) => { v.cube(0.04, 0.36, 0, 0.72, 0.68, 0.66, skin, { top: moss }); v.cube(0, 0.74, 0, 0.6, 0.14, 0.56, moss); for (const z of [-0.42, 0.42]) v.cube(0, 0.46, z, 0.16, 0.28, 0.16, skin); eyes(v, 0.4, 0.42, 0.16, 0.14, "#ffe23a"); v.box(0.4, 0.16, -0.14, 0.42, 0.22, 0.14, "#3a2a1a"); }),
          armL: geo((v) => v.cube(0, -0.24, 0, 0.18, 0.5, 0.18, skin)),
          armR: geo((v) => { v.cube(0, -0.24, 0, 0.18, 0.5, 0.18, skin); v.box(-0.08, -0.85, -0.09, 0.1, -0.4, 0.09, "#6a4a2a"); v.cube(0, -0.95, 0, 0.3, 0.3, 0.3, "#7a5a3a"); }),
          legL: geo((v) => v.cube(0, -0.2, 0, 0.22, 0.42, 0.22, "#5a3e26")),
          legR: geo((v) => v.cube(0, -0.2, 0, 0.22, 0.42, 0.22, "#5a3e26")),
        }, j: J({ hipY: 0.42, torsoH: 0.62, shY: 0.5, shZ: 0.38, hipZ: 0.16 }), flyer: false, w: 0.4, h: 1.5,
      };
    }
    case "skulker": {
      const bone = "#ece6d6";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.06, 0, 0.16, 0.14, 0.14, bone); v.cube(0, 0.42, 0, 0.12, 0.62, 0.12, bone); for (let k = 0; k < 3; k++) v.cube(0, 0.36 + k * 0.14, 0, 0.42, 0.07, 0.36, bone); v.cube(0, 0.74, 0, 0.5, 0.1, 0.3, bone); }),
          head: geo((v) => { v.cube(0.02, 0.3, 0, 0.56, 0.52, 0.52, bone); v.cube(0.06, 0.02, 0, 0.42, 0.14, 0.4, "#d8d0bc"); for (const z of [-0.13, 0.13]) v.box(0.3, 0.26, z - 0.08, 0.31, 0.4, z + 0.08, "#1a1a1a"); eyes(v, 0.31, 0.33, 0.13, 0.06, "#ff4a3a"); }),
          armL: geo((v) => v.cube(0, -0.32, 0, 0.1, 0.66, 0.1, bone)),
          armR: geo((v) => { v.cube(0, -0.32, 0, 0.1, 0.66, 0.1, bone); v.box(-0.06, -0.86, -0.06, 0.06, -0.5, 0.06, "#5a3e26"); v.box(-0.05, -0.74, -0.32, 0.05, -0.66, 0.32, "#3a2a1a"); }),
          legL: geo((v) => v.cube(0, -0.38, 0, 0.11, 0.76, 0.11, bone)),
          legR: geo((v) => v.cube(0, -0.38, 0, 0.11, 0.76, 0.11, bone)),
        }, j: J({ hipY: 0.8, torsoH: 0.82, shY: 0.72, shZ: 0.26, hipZ: 0.12 }), flyer: false, w: 0.3, h: 2,
      };
    }
    case "jelly": {
      const c = w.id === "cinder" ? "#ff7a3a" : w.id === "glowcap" || w.id === "bayou" ? "#5cf2b0" : w.id === "frost" ? "#8ad8ff" : "#5ad84a";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.5, 0, 1, 1, 1, c, { ao: 0.1, glow: 0.15 }); v.cube(0, 0.45, 0, 0.5, 0.5, 0.5, "#ffffff", { glow: 0.2, lum: 0.7 }); eyes(v, 0.5, 0.66, 0.2, 0.16, "#1a2a1a"); v.box(0.5, 0.3, -0.2, 0.52, 0.38, 0.2, "#1a2a1a"); }),
        }, j: J({}), flyer: false, w: 0.5, h: 1,
      };
    }
    case "fuse": {
      return {
        parts: {
          body: geo((v) => {
            v.cube(0, 0.5, 0, 0.9, 0.9, 0.9, "#b5824a", { ao: 0.2 });
            for (const y of [0.08, 0.92]) v.cube(0, y, 0, 0.94, 0.12, 0.94, "#6a4426");
            v.box(0.45, 0.42, -0.4, 0.47, 0.58, 0.4, "#1c1c22"); for (let k = 0; k < 4; k++) v.box(0.47, 0.42, -0.4 + k * 0.2, 0.48, 0.58, -0.3 + k * 0.2, "#ffb21e");
            eyes(v, 0.45, 0.72, 0.18, 0.12, "#ff3a2a"); v.box(0.45, 0.78, -0.3, 0.46, 0.84, -0.06, "#1a1a1a"); v.box(0.45, 0.78, 0.06, 0.46, 0.84, 0.3, "#1a1a1a");
          }),
          legL: geo((v) => v.cube(0, -0.06, 0, 0.16, 0.18, 0.16, "#6a4426")),
          legR: geo((v) => v.cube(0, -0.06, 0, 0.16, 0.18, 0.16, "#6a4426")),
          extra: geo((v) => { v.cube(0, 0.15, 0, 0.06, 0.3, 0.06, "#3a3a3a"); v.cube(0, 0.34, 0, 0.14, 0.14, 0.14, "#ffd23a", { glow: 1.2 }); }),
        }, j: J({ hipY: 0.14, torsoH: 0.9, hipZ: 0.26, exX: 0, exY: 0.95 }), flyer: false, w: 0.45, h: 1,
      };
    }
    case "glimwing": {
      const c = w.id === "frost" ? "#5a6a8a" : w.id === "cinder" ? "#5a2a2a" : "#4a2a6a";
      const wing = (s: number) => geo((v) => { v.box(0, -0.04, 0, 0.9, 0.04, 0.5 * s, c, { lum: 0.85 }); v.box(0.5, -0.04, 0.5 * s, 0.9, 0.04, 0.75 * s, c, { lum: 0.7 }); v.box(0, -0.04, 0.5 * s, 0.3, 0.04, 0.62 * s, c, { lum: 0.7 }); });
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0, 0, 0.6, 0.55, 0.55, c); for (const z of [-0.18, 0.18]) v.cube(0.05, 0.36, z, 0.14, 0.24, 0.12, c); eyes(v, 0.3, 0.06, 0.13, 0.13, "#ffef5a"); v.box(0.3, -0.16, -0.1, 0.31, -0.1, 0.1, "#ffffff"); }),
          armL: wing(1), armR: wing(-1),
        }, j: J({ hipY: 0, torsoH: 0.5, shX: -0.4, shY: 0.04, shZ: 0.26 }), flyer: true, w: 0.35, h: 0.6,
      };
    }
    case "brute": {
      const st = w.id === "cinder" ? "#4a3434" : w.id === "frost" ? "#8a9ab0" : w.id === "citadel" ? "#2c2838" : "#7d8088", moss = w.id === "cinder" ? "#ff7a1a" : w.id === "citadel" ? "#b04aff" : "#4a9a3a";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.62, 0, 1.3, 1.24, 0.9, st, { ao: 0.25 }); v.cube(-0.1, 1.2, 0, 1.2, 0.2, 0.85, moss, { glow: w.id === "cinder" || w.id === "citadel" ? 0.8 : 0 }); v.cube(0.66, 0.6, 0.2, 0.02, 0.3, 0.12, moss, { glow: w.id === "cinder" ? 1 : 0 }); }),
          head: geo((v) => { v.cube(0.1, 0.22, 0, 0.62, 0.46, 0.6, st); eyes(v, 0.41, 0.26, 0.14, 0.12, w.id === "citadel" ? "#d08aff" : "#ffcf3a"); }),
          armL: geo((v) => { v.cube(0, -0.5, 0, 0.42, 1.1, 0.42, st); v.cube(0, -1.12, 0, 0.56, 0.4, 0.56, st, { lum: 0.9 }); }),
          armR: geo((v) => { v.cube(0, -0.5, 0, 0.42, 1.1, 0.42, st); v.cube(0, -1.12, 0, 0.56, 0.4, 0.56, st, { lum: 0.9 }); }),
          legL: geo((v) => v.cube(0, -0.32, 0, 0.46, 0.66, 0.46, st, { lum: 0.85 })),
          legR: geo((v) => v.cube(0, -0.32, 0, 0.46, 0.66, 0.46, st, { lum: 0.85 })),
        }, j: J({ hipY: 0.64, torsoH: 1.24, shY: 1.0, shZ: 0.7, hipZ: 0.3 }), flyer: false, w: 0.7, h: 2.3,
      };
    }
    case "knight": {
      const steel = w.id === "blossom" ? "#c83a2a" : w.id === "citadel" ? "#3a3050" : "#9aa6b8", trim = w.id === "blossom" ? "#2a2a2a" : "#ffd84a";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.42, 0, 0.6, 0.84, 0.5, steel); v.cube(0, 0.42, 0, 0.64, 0.1, 0.54, trim); }),
          head: geo((v) => { v.cube(0, 0.3, 0, 0.56, 0.6, 0.56, steel); v.box(0.28, 0.32, -0.2, 0.29, 0.4, 0.2, "#101018"); eyes(v, 0.29, 0.36, 0.1, 0.06, w.id === "citadel" ? "#c86aff" : "#7ae8ff"); v.cube(-0.05, 0.66, 0, 0.12, 0.16, 0.5, trim); }),
          armL: geo((v) => { v.cube(0, -0.26, 0, 0.18, 0.52, 0.18, steel); v.box(0.12, -1.05, -0.48, 0.24, 0.25, 0.48, steel, { lum: 1.05 }); v.box(0.24, -0.5, -0.06, 0.26, -0.2, 0.06, trim); }),
          armR: geo((v) => { v.cube(0, -0.26, 0, 0.18, 0.52, 0.18, steel); v.box(-0.04, -1.5, -0.04, 0.04, -0.45, 0.04, "#e8eef8", { glow: 0.2 }); v.box(-0.14, -0.5, -0.05, 0.14, -0.44, 0.05, trim); }),
          legL: geo((v) => v.cube(0, -0.28, 0, 0.22, 0.56, 0.22, steel, { lum: 0.85 })),
          legR: geo((v) => v.cube(0, -0.28, 0, 0.22, 0.56, 0.22, steel, { lum: 0.85 })),
        }, j: J({ hipY: 0.56, torsoH: 0.84, shY: 0.74, shZ: 0.38, hipZ: 0.14 }), flyer: false, w: 0.4, h: 2,
      };
    }
    case "ember": {
      const c = w.id === "frost" ? "#7ae8ff" : w.id === "citadel" ? "#b04aff" : "#ff7a1a";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0, 0, 0.7, 0.7, 0.7, "#3a1a12", { ao: 0 }); v.cube(0, 0, 0, 0.74, 0.3, 0.74, c, { glow: 1.1 }); eyes(v, 0.37, 0.12, 0.13, 0.12, "#fff3a0"); }),
          extra: geo((v) => { for (let k = 0; k < 5; k++) v.cube(Math.cos(k * 1.26) * 0.3, 0.2 + (k % 2) * 0.15, Math.sin(k * 1.26) * 0.3, 0.2, 0.35, 0.2, k % 2 ? "#ffd23a" : c, { glow: 1.4 }); }),
        }, j: J({ exY: 0.32 }), flyer: true, w: 0.38, h: 0.8,
      };
    }
    case "yeti": {
      const fur = "#f2f6fa", face = "#6a8ab8";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.55, 0, 1.1, 1.1, 0.8, fur, { ao: 0.15 }); v.cube(0.2, 0.5, 0, 0.75, 0.6, 0.6, "#dfe8f2"); }),
          head: geo((v) => { v.cube(0.06, 0.3, 0, 0.7, 0.6, 0.64, fur); v.box(0.34, 0.1, -0.24, 0.42, 0.44, 0.24, face); eyes(v, 0.42, 0.34, 0.12, 0.08, "#1a2a4a"); v.box(0.42, 0.14, -0.12, 0.44, 0.2, 0.12, "#ffffff"); }),
          armL: geo((v) => { v.cube(0, -0.5, 0, 0.32, 1, 0.32, fur); v.cube(0, -1.02, 0, 0.36, 0.2, 0.36, face); }),
          armR: geo((v) => { v.cube(0, -0.5, 0, 0.32, 1, 0.32, fur); v.cube(0, -1.02, 0, 0.36, 0.2, 0.36, face); }),
          legL: geo((v) => v.cube(0, -0.28, 0, 0.36, 0.56, 0.36, fur, { lum: 0.9 })),
          legR: geo((v) => v.cube(0, -0.28, 0, 0.36, 0.56, 0.36, fur, { lum: 0.9 })),
        }, j: J({ hipY: 0.56, torsoH: 1.08, shY: 0.95, shZ: 0.58, hipZ: 0.24 }), flyer: false, w: 0.6, h: 2.3,
      };
    }
    case "spinner": {
      const c = w.id === "mines" ? "#3a3f58" : w.id === "glowcap" ? "#4a2a6a" : w.id === "dunes" ? "#a8743a" : "#2a2a30", glowC = w.id === "mines" ? "#5ee8ff" : "#ff3a3a";
      const legs = (s: number) => geo((v) => { for (let k = 0; k < 4; k++) { const x = -0.45 + k * 0.3; v.box(x - 0.05, -0.05, 0, x + 0.05, 0.05, 0.5 * s, c); v.box(x - 0.05, -0.45, 0.5 * s - 0.05, x + 0.05, 0.05, 0.5 * s + 0.05, c); } });
      return {
        parts: {
          body: geo((v) => { v.cube(-0.35, 0.05, 0, 0.75, 0.55, 0.65, c); v.cube(0.25, 0, 0, 0.45, 0.42, 0.48, c, { lum: 1.1 }); if (w.id === "mines") v.cube(-0.4, 0.4, 0, 0.2, 0.3, 0.2, glowC, { glow: 1 }); eyes(v, 0.48, 0.08, 0.14, 0.09, glowC); eyes(v, 0.48, -0.05, 0.08, 0.06, glowC); }),
          legL: legs(1), legR: legs(-1),
        }, j: J({ hipY: 0.5, hipZ: 0.15 }), flyer: false, w: 0.6, h: 0.9,
      };
    }
    case "mummy": {
      const wrap = "#d8c8a0";
      const band = (v: Vox, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => { v.box(x0, y0, z0, x1, y1, z1, wrap); for (let y = y0 + 0.08; y < y1; y += 0.18) v.box(x0 - 0.01, y, z0 - 0.01, x1 + 0.01, y + 0.04, z1 + 0.01, "#b8a478"); };
      return {
        parts: {
          body: geo((v) => band(v, -0.26, 0, -0.24, 0.26, 0.84, 0.24)),
          head: geo((v) => { band(v, -0.25, 0, -0.25, 0.27, 0.54, 0.25); eyes(v, 0.27, 0.3, 0.1, 0.09, "#59e0ff"); }),
          armL: geo((v) => band(v, -0.09, -0.6, -0.09, 0.09, 0, 0.09)), armR: geo((v) => band(v, -0.09, -0.6, -0.09, 0.09, 0, 0.09)),
          legL: geo((v) => band(v, -0.1, -0.56, -0.1, 0.1, 0, 0.1)), legR: geo((v) => band(v, -0.1, -0.56, -0.1, 0.1, 0, 0.1)),
        }, j: J({ hipY: 0.56, torsoH: 0.84, shY: 0.76, shZ: 0.33, hipZ: 0.13 }), flyer: false, w: 0.35, h: 1.9,
      };
    }
    case "shade": {
      const c = w.id === "blossom" ? "#3a2a4a" : "#2a1a3a", g = w.id === "bayou" ? "#d8ff6a" : "#c86aff";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.5, 0, 0.6, 1, 0.5, c); v.cube(0, 0.05, 0, 0.4, 0.3, 0.36, c, { lum: 0.8 }); v.cube(0, -0.2, 0, 0.22, 0.3, 0.22, c, { lum: 0.6 }); }),
          head: geo((v) => { v.cube(0, 0.28, 0, 0.56, 0.56, 0.52, c); eyes(v, 0.28, 0.3, 0.13, 0.12, g); v.cube(-0.05, 0.6, 0, 0.42, 0.16, 0.42, c); }),
          armL: geo((v) => v.cube(0, -0.3, 0, 0.14, 0.62, 0.14, c)), armR: geo((v) => { v.cube(0, -0.3, 0, 0.14, 0.62, 0.14, c); v.cube(0, -0.66, 0, 0.2, 0.2, 0.2, g, { glow: 1.2 }); }),
        }, j: J({ hipY: 0.5, torsoH: 0.9, shY: 0.82, shZ: 0.34 }), flyer: true, w: 0.35, h: 1.6,
      };
    }
    case "clacker": {
      const c = w.id === "dunes" ? "#c8843a" : "#e0502a";
      const legs = (s: number) => geo((v) => { for (let k = 0; k < 3; k++) { const x = -0.3 + k * 0.3; v.box(x - 0.05, -0.36, 0.42 * s - 0.05, x + 0.05, 0.04, 0.42 * s + 0.05, c, { lum: 0.8 }); } });
      const claw = geo((v) => { v.cube(0.1, -0.18, 0, 0.18, 0.36, 0.16, c); v.cube(0.3, -0.38, 0, 0.42, 0.26, 0.24, c, { lum: 1.08 }); v.cube(0.42, -0.24, 0, 0.2, 0.12, 0.2, c); });
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.18, 0, 0.9, 0.42, 0.8, c, { top: "#ff7a4a" }); }),
          head: geo((v) => { for (const z of [-0.18, 0.18]) { v.cube(0, 0.15, z, 0.07, 0.3, 0.07, c); v.cube(0, 0.33, z, 0.14, 0.14, 0.14, "#1a1a1a", { glow: 0.1 }); v.cube(0.05, 0.35, z, 0.06, 0.06, 0.06, "#ffffff", { glow: 0.8 }); } }),
          armL: claw, armR: claw, legL: legs(1), legR: legs(-1),
        }, j: J({ hipY: 0.36, torsoH: 0.38, shX: 0.4, shY: 0.24, shZ: 0.4, hipZ: 0 }), flyer: false, w: 0.5, h: 0.8,
      };
    }
  }
}

export function bossModel(kind: BossKind): Build {
  switch (kind) {
    case "ogre": {
      const sk = "#6a9a3a", bark = "#5a3e26";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.6, 0, 1.4, 1.3, 1.0, sk, { ao: 0.25 }); v.cube(0, 0.4, 0, 1.46, 0.36, 1.06, bark); v.cube(0.3, 0.9, 0.2, 0.5, 0.4, 0.62, "#4a8a2a"); }),
          head: geo((v) => { v.cube(0.1, 0.4, 0, 1, 0.86, 0.9, sk, { top: "#3f8a2a" }); eyes(v, 0.6, 0.5, 0.22, 0.16, "#ffcf3a"); v.box(0.6, 0.12, -0.26, 0.62, 0.22, 0.26, "#2a1a0a"); for (const z of [-0.2, 0.2]) v.cube(0.58, 0.18, z, 0.1, 0.2, 0.08, "#fff6d8"); for (let k = 0; k < 5; k++) v.cube(-0.3 + k * 0.15, 0.98, 0, 0.14, 0.3, 0.6, k % 2 ? "#ffd84a" : "#e8b83a", { glow: 0.3 }); }),
          armL: geo((v) => { v.cube(0, -0.55, 0, 0.44, 1.1, 0.44, sk); v.cube(0, -1.15, 0, 0.56, 0.4, 0.56, sk); }),
          armR: geo((v) => { v.cube(0, -0.55, 0, 0.44, 1.1, 0.44, sk); v.cube(0, -1.15, 0, 0.56, 0.4, 0.56, sk); v.box(-0.2, -2.9, -0.2, 0.2, -1.0, 0.2, bark); v.cube(0, -3.1, 0, 0.7, 0.8, 0.7, bark, { top: "#3f8a2a" }); }),
          legL: geo((v) => v.cube(0, -0.35, 0, 0.5, 0.7, 0.5, bark)), legR: geo((v) => v.cube(0, -0.35, 0, 0.5, 0.7, 0.5, bark)),
        }, j: J({ hipY: 0.7, torsoH: 1.3, shY: 1.05, shZ: 0.76, hipZ: 0.3 }), flyer: false, w: 0.8, h: 3,
      };
    }
    case "slimequeen": return {
      parts: {
        body: geo((v) => { v.cube(0, 0.5, 0, 1, 1, 1, "#4ad88a", { ao: 0.1, glow: 0.18 }); v.cube(0, 0.45, 0, 0.5, 0.5, 0.5, "#ffffff", { glow: 0.25, lum: 0.7 }); eyes(v, 0.5, 0.68, 0.2, 0.14, "#1a2a1a"); v.box(0.5, 0.3, -0.24, 0.52, 0.38, 0.24, "#1a2a1a"); for (let k = 0; k < 5; k++) v.cube(-0.3 + k * 0.15, 1.08, 0, 0.12, 0.2, 0.5, "#ffd84a", { glow: 0.4 }); }),
      }, j: J({}), flyer: false, w: 0.5, h: 1.1,
    };
    case "pharaoh": {
      const gold = "#e8b83a", blue = "#2a4ab8";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.6, 0, 1.1, 1.2, 0.7, gold); for (let k = 0; k < 4; k++) v.cube(0, 0.3 + k * 0.24, 0, 1.14, 0.08, 0.74, blue); }),
          head: geo((v) => { v.cube(0.05, 0.35, 0, 0.7, 0.7, 0.66, "#c89858"); v.box(-0.4, -0.2, -0.46, 0.2, 0.86, 0.46, gold); for (let y = -0.1; y < 0.8; y += 0.2) v.box(-0.41, y, -0.47, 0.21, y + 0.08, 0.47, blue); v.cube(0.4, 0.1, 0, 0.12, 0.3, 0.14, blue); eyes(v, 0.4, 0.45, 0.14, 0.1, "#59e0ff"); }),
          armL: geo((v) => v.cube(0, -0.5, 0, 0.3, 1, 0.3, "#c89858")),
          armR: geo((v) => { v.cube(0, -0.5, 0, 0.3, 1, 0.3, "#c89858"); v.box(-0.06, -2.6, -0.06, 0.06, 0.4, 0.06, gold); v.cube(0, 0.55, 0, 0.3, 0.3, 0.3, "#59e0ff", { glow: 1.2 }); }),
          legL: geo((v) => v.cube(0, -0.36, 0, 0.36, 0.72, 0.36, gold)), legR: geo((v) => v.cube(0, -0.36, 0, 0.36, 0.72, 0.36, gold)),
        }, j: J({ hipY: 0.72, torsoH: 1.2, shY: 1.0, shZ: 0.62, hipZ: 0.24 }), flyer: false, w: 0.6, h: 2.8,
      };
    }
    case "titan": {
      const ice = "#9fd8f4", deep = "#5a8ab8";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.65, 0, 1.4, 1.3, 1, ice, { ao: 0.2, glow: 0.12 }); for (const z of [-0.6, 0.6]) { v.cube(-0.1, 1.45, z, 0.3, 0.6, 0.3, "#e8f8ff", { glow: 0.5 }); v.cube(0.1, 1.3, z, 0.2, 0.4, 0.2, "#e8f8ff", { glow: 0.5 }); } }),
          head: geo((v) => { v.cube(0.1, 0.26, 0, 0.7, 0.52, 0.66, deep); eyes(v, 0.45, 0.3, 0.16, 0.12, "#e8f8ff"); }),
          armL: geo((v) => { v.cube(0, -0.6, 0, 0.5, 1.2, 0.5, ice); v.cube(0, -1.3, 0, 0.66, 0.5, 0.66, deep); }),
          armR: geo((v) => { v.cube(0, -0.6, 0, 0.5, 1.2, 0.5, ice); v.cube(0, -1.3, 0, 0.66, 0.5, 0.66, deep); }),
          legL: geo((v) => v.cube(0, -0.36, 0, 0.56, 0.72, 0.56, deep)), legR: geo((v) => v.cube(0, -0.36, 0, 0.56, 0.72, 0.56, deep)),
        }, j: J({ hipY: 0.72, torsoH: 1.3, shY: 1.1, shZ: 0.8, hipZ: 0.32 }), flyer: false, w: 0.8, h: 3,
      };
    }
    case "wyvern": {
      const sc = "#3a6ab8", belly = "#e8d08a";
      const wing = (s: number) => geo((v) => { v.box(-0.6, -0.05, 0, 0.9, 0.05, 1.15 * s, sc, { lum: 0.8 }); v.box(-0.2, -0.05, 1.15 * s, 0.6, 0.05, 1.7 * s, sc, { lum: 0.7 }); v.box(0.6, 0, 0, 0.75, 0.12, 1.7 * s, "#2a4a8a"); });
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0, 0, 1.6, 0.8, 0.8, sc); v.cube(0.1, -0.25, 0, 1.3, 0.3, 0.7, belly); for (let k = 0; k < 4; k++) v.cube(-0.6 + k * 0.4, 0.5, 0, 0.16, 0.25, 0.12, "#ffd84a"); }),
          head: geo((v) => { v.cube(0.3, 0.1, 0, 0.8, 0.5, 0.5, sc); v.cube(0.72, -0.05, 0, 0.5, 0.2, 0.42, sc, { lum: 1.1 }); eyes(v, 0.7, 0.22, 0.16, 0.08, "#ffef5a"); for (const z of [-0.15, 0.15]) v.cube(-0.05, 0.42, z, 0.36, 0.1, 0.08, "#e8e0cc"); }),
          armL: wing(1), armR: wing(-1),
          legL: geo((v) => v.cube(0, -0.3, 0, 0.2, 0.6, 0.2, sc)), legR: geo((v) => v.cube(0, -0.3, 0, 0.2, 0.6, 0.2, sc)),
          extra: geo((v) => { for (let k = 0; k < 5; k++) v.cube(-0.4 - k * 0.42, -k * 0.05, 0, 0.46, 0.34 - k * 0.05, 0.34 - k * 0.05, sc); v.cube(-2.4, -0.1, 0, 0.3, 0.3, 0.06, "#ffd84a"); }),
        }, j: J({ hipY: -0.3, torsoH: 0, shX: -0.1, shY: 0.1, shZ: 0.38, hipZ: 0.25, exX: -0.7, exY: 0 }), flyer: true, w: 0.9, h: 1.2,
      };
    }
    case "matriarch": {
      const c = "#3a3f58", cr = "#ff4fd8";
      const legs = (s: number) => geo((v) => { for (let k = 0; k < 4; k++) { const x = -0.6 + k * 0.4; v.box(x - 0.06, -0.06, 0, x + 0.06, 0.06, 0.7 * s, c); v.box(x - 0.06, -0.7, 0.7 * s - 0.06, x + 0.06, 0.06, 0.7 * s + 0.06, c); } });
      return {
        parts: {
          body: geo((v) => { v.cube(-0.45, 0.1, 0, 1.0, 0.75, 0.9, c); v.cube(0.35, 0, 0, 0.6, 0.55, 0.62, c, { lum: 1.1 }); for (let k = 0; k < 4; k++) v.cube(-0.7 + k * 0.2, 0.6 + (k % 2) * 0.15, (k % 2 ? 0.15 : -0.15), 0.14, 0.5, 0.14, cr, { glow: 1 }); eyes(v, 0.66, 0.1, 0.18, 0.1, cr); eyes(v, 0.66, -0.06, 0.1, 0.07, cr); }),
          legL: legs(1), legR: legs(-1),
        }, j: J({ hipY: 0.7, hipZ: 0.2 }), flyer: false, w: 0.8, h: 1.2,
      };
    }
    case "magma": {
      const rock = "#3a2420", lava = "#ff6a12";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.65, 0, 1.4, 1.3, 1, rock, { ao: 0.25 }); for (let k = 0; k < 5; k++) v.box(0.69, 0.2 + k * 0.22, -0.3 + (k % 3) * 0.2, 0.71, 0.3 + k * 0.22, -0.1 + (k % 3) * 0.2, lava, { glow: 1.2 }); v.cube(0, 1.32, 0, 1.2, 0.1, 0.8, lava, { glow: 1 }); }),
          head: geo((v) => { v.cube(0.1, 0.25, 0, 0.62, 0.5, 0.6, rock); eyes(v, 0.42, 0.28, 0.14, 0.12, "#ffd23a"); }),
          armL: geo((v) => { v.cube(0, -0.55, 0, 0.46, 1.1, 0.46, rock); v.cube(0, -1.2, 0, 0.6, 0.46, 0.6, lava, { glow: 1 }); }),
          armR: geo((v) => { v.cube(0, -0.55, 0, 0.46, 1.1, 0.46, rock); v.cube(0, -1.2, 0, 0.6, 0.46, 0.6, lava, { glow: 1 }); }),
          legL: geo((v) => v.cube(0, -0.36, 0, 0.52, 0.72, 0.52, rock)), legR: geo((v) => v.cube(0, -0.36, 0, 0.52, 0.72, 0.52, rock)),
        }, j: J({ hipY: 0.72, torsoH: 1.3, shY: 1.08, shZ: 0.78, hipZ: 0.3 }), flyer: false, w: 0.8, h: 3,
      };
    }
    case "hollow": {
      const a = "#1e1630", t = "#c86aff";
      return {
        parts: {
          body: geo((v) => { v.cube(0, 0.55, 0, 0.8, 1.1, 0.6, a); v.cube(0, 0.55, 0, 0.84, 0.12, 0.64, t, { glow: 0.8 }); v.cube(0, 1.05, 0, 1.1, 0.2, 0.7, "#2a2040"); }),
          head: geo((v) => { v.cube(0, 0.3, 0, 0.6, 0.6, 0.6, a); eyes(v, 0.3, 0.34, 0.12, 0.08, t); for (let k = 0; k < 5; k++) v.cube(-0.24 + k * 0.12, 0.72 + (k % 2) * 0.12, 0, 0.1, 0.3 + (k % 2) * 0.2, 0.5, t, { glow: 0.9 }); }),
          armL: geo((v) => v.cube(0, -0.4, 0, 0.24, 0.8, 0.24, a)),
          armR: geo((v) => { v.cube(0, -0.4, 0, 0.24, 0.8, 0.24, a); v.box(-0.06, -2.6, -0.06, 0.06, -0.7, 0.06, t, { glow: 1.1 }); v.box(-0.2, -0.82, -0.06, 0.2, -0.7, 0.06, "#2a2040"); }),
          legL: geo((v) => v.cube(0, -0.36, 0, 0.3, 0.72, 0.3, a)), legR: geo((v) => v.cube(0, -0.36, 0, 0.3, 0.72, 0.3, a)),
          extra: geo((v) => { v.box(-0.5, -1.7, -0.45, -0.38, 0.1, 0.45, "#3a1a5a"); }),
        }, j: J({ hipY: 0.72, torsoH: 1.1, shY: 0.95, shZ: 0.52, hipZ: 0.2, exX: -0.1, exY: 1.05 }), flyer: false, w: 0.5, h: 2.6,
      };
    }
  }
}

// ------------------------------------------------------------------ the rig
export interface MPose {
  x: number; y: number; z: number; yaw: number; s: number; sy: number; pitch: number; roll: number;
  lean: number; headYaw: number; headPitch: number; aL: number; aR: number; aLs: number; aRs: number; lL: number; lR: number; ex: number;
  r: number; g: number; b: number; crown: boolean;
}
export const newPose = (): MPose => ({ x: 0, y: 0, z: 0, yaw: 0, s: 1, sy: 1, pitch: 0, roll: 0, lean: 0, headYaw: 0, headPitch: 0, aL: 0, aR: 0, aLs: 0, aRs: 0, lL: 0, lR: 0, ex: 0, r: 1, g: 1, b: 1, crown: false });
export function poseReset(p: MPose) { p.sy = 1; p.pitch = 0; p.roll = 0; p.lean = 0; p.headYaw = 0; p.headPitch = 0; p.aL = 0; p.aR = 0; p.aLs = 0; p.aRs = 0; p.lL = 0; p.lR = 0; p.ex = 0; p.r = 1; p.g = 1; p.b = 1; p.crown = false; }

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const mRoot = new THREE.Matrix4(), mTorso = new THREE.Matrix4(), mL = new THREE.Matrix4(), mOut = new THREE.Matrix4();
function local(m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number) { _e.set(rx, ry, rz, "YXZ"); _q.setFromEuler(_e); return m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1)); }

export class RigBatch {
  readonly meshes: Partial<Record<Slot, THREE.InstancedMesh>> = {};
  n = 0;
  readonly head = new THREE.Matrix4();
  constructor(readonly b: Build, readonly cap: number, mat: THREE.Material, parent: THREE.Object3D, cast = false) {
    for (const k of SLOTS) {
      const g = b.parts[k]; if (!g) continue;
      const im = new THREE.InstancedMesh(g, mat, cap);
      im.frustumCulled = false; im.castShadow = cast; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, _c.setRGB(1, 1, 1)); im.instanceColor!.setUsage(THREE.DynamicDrawUsage); im.count = 0; im.visible = false;
      parent.add(im); this.meshes[k] = im;
    }
  }
  begin() { this.n = 0; }
  add(p: MPose) {
    if (this.n >= this.cap) return;
    const i = this.n++, j = this.b.j, M = this.meshes;
    _e.set(p.pitch, p.yaw, p.roll, "YXZ"); _q.setFromEuler(_e);
    mRoot.compose(_p.set(p.x, p.y, p.z), _q, _s.set(p.s, p.s * p.sy, p.s * (p.sy < 1 ? 2 - p.sy : 1 / Math.max(0.6, p.sy))));
    _c.setRGB(p.r, p.g, p.b);
    const put = (k: Slot, m: THREE.Matrix4) => { const im = M[k]; if (!im) return; im.setMatrixAt(i, m); im.setColorAt(i, _c); };
    if (M.legL) { mOut.multiplyMatrices(mRoot, local(mL, 0, j.hipY, j.hipZ, 0, 0, p.lL)); put("legL", mOut); }
    if (M.legR) { mOut.multiplyMatrices(mRoot, local(mL, 0, j.hipY, -j.hipZ, 0, 0, p.lR)); put("legR", mOut); }
    mTorso.multiplyMatrices(mRoot, local(mL, 0, j.hipY, 0, 0, 0, -p.lean)); put("body", mTorso);
    if (M.head) { mOut.multiplyMatrices(mTorso, local(mL, 0, j.torsoH, 0, 0, p.headYaw, -p.headPitch)); put("head", mOut); this.head.copy(mOut); } else this.head.copy(mTorso);
    if (M.armL) { mOut.multiplyMatrices(mTorso, local(mL, j.shX, j.shY, j.shZ, p.aLs, 0, p.aL)); put("armL", mOut); }
    if (M.armR) { mOut.multiplyMatrices(mTorso, local(mL, j.shX, j.shY, -j.shZ, -p.aRs, 0, p.aR)); put("armR", mOut); }
    if (M.extra) { mOut.multiplyMatrices(mTorso, local(mL, j.exX, j.exY, j.exZ, 0, 0, p.ex)); put("extra", mOut); }
  }
  end() {
    for (const k of SLOTS) { const m = this.meshes[k]; if (!m) continue; m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  dispose() { for (const k of SLOTS) { const m = this.meshes[k]; if (!m) continue; m.geometry.dispose(); m.dispose(); m.removeFromParent(); } }
}

/** crowns for elites (gold) — placed on a head matrix */
export function crownGeo() { return geo((v) => { v.box(-0.3, 0, -0.3, 0.3, 0.14, 0.3, "#ffd84a", { glow: 0.5 }); for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24], [0, 0]]) v.cube(x, 0.24, z, 0.1, 0.22, 0.1, "#ffd84a", { glow: 0.6 }); v.cube(0.3, 0.07, 0, 0.04, 0.1, 0.1, "#ff3a6a", { glow: 1 }); }); }
export const monsterMaterial = () => voxMaterial({}, "hunt-monster");

// ------------------------------------------------------------------ poses
export function poseWalk(p: MPose, ph: number, k: number) {
  const s = Math.sin(ph); p.lL = s * 0.7 * k; p.lR = -s * 0.7 * k; p.aL = -s * 0.6 * k; p.aR = s * 0.6 * k; p.y += Math.abs(Math.cos(ph)) * 0.05 * k; p.lean = 0.08 * k;
}
export function poseScuttle(p: MPose, ph: number) { const s = Math.sin(ph * 2); p.lL = s * 0.35; p.lR = -s * 0.35; p.y += Math.abs(s) * 0.04; p.roll = s * 0.03; }
export function poseHop(p: MPose, t: number, air: number) { const sq = air > 0 ? 1.18 : 0.82 + Math.abs(Math.sin(t * 5)) * 0.12; p.sy = sq; }
export function poseFlap(p: MPose, t: number, speed = 14, amp = 0.9, bias = 0) { const f = Math.sin(t * speed); p.aLs = f * amp + bias; p.aRs = f * amp + bias; p.y += Math.sin(t * speed) * 0.06; }
export function poseAim(p: MPose, k: number) { p.aR = Math.PI / 2 * k + (1 - k) * p.aR; p.aL = Math.PI / 2.4 * k + (1 - k) * p.aL; }
export function poseSwing(p: MPose, t: number) { const e = Math.sin(Math.min(1, t) * Math.PI); p.aR = -2.2 + e * 3.6; p.lean += e * 0.3; }
export function poseSlam(p: MPose, t: number) { const k = Math.min(1, t); const up = k < 0.6 ? k / 0.6 : 1 - (k - 0.6) / 0.4; p.aL = p.aR = Math.PI * 0.95 * up - 0.2; p.lean = -0.25 * up + (k > 0.6 ? 0.5 : 0); }
export function poseThrow(p: MPose, t: number) { const k = Math.min(1, t); p.aR = k < 0.5 ? Math.PI * 0.9 * (k / 0.5) : Math.PI * 0.9 - (k - 0.5) * 5; p.lean = k < 0.5 ? -0.2 : 0.3; }
export function poseShamble(p: MPose, ph: number) { const s = Math.sin(ph); p.lL = s * 0.45; p.lR = -s * 0.45; p.aL = Math.PI / 2 + Math.sin(ph * 0.5) * 0.12; p.aR = Math.PI / 2 - Math.cos(ph * 0.5) * 0.12; p.roll = s * 0.06; p.lean = 0.12; }
export function poseFlinch(p: MPose, k: number) { p.lean -= k * 0.4; p.headPitch -= k * 0.4; }
export function poseDie(p: MPose, t: number) { const k = Math.min(1, t / 0.35); p.pitch = -k * 0.6; p.s *= 1 + k * 0.2; p.sy = 1 - k * 0.3; }
