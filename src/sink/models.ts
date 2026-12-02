// Sinkhole Havoc's models: everything in the cities is built here from low-poly primitives with colours painted into
// the vertices — people with swinging arms and legs (shirt, trousers and skin tone per person), dogs, cows, sheep,
// pigs, chickens, camels, penguins and reindeer; cars, taxis, police cars, vans, pickups, buses, trucks, fire engines,
// ice-cream vans, tractors, jeeps, moon rovers, forklifts, airport tugs, boats, sailboats, a cargo ship, planes and
// trains; street things (cones, hydrants, bins, benches, lamps, traffic lights, signs, bikes, vending machines, phone
// boxes, bus stops, stalls, fountains, statues, billboards, lanterns, neon signs…), trees and plants, and buildings
// whose walls get their windows (lit at night) from the material. Every model is merged into one geometry, so a whole
// city draws as a few dozen instanced meshes. Front is +z; the ground is y = 0; one unit is a metre.
import * as THREE from "three";
import { at, box, cone, cyl, ico, limb, merge, paint, sph, tor, type G } from "./kit";

export type Cat = "person" | "animal" | "prop" | "plant" | "vehicle" | "building" | "landmark" | "pickup" | "rubble" | "train" | "drop" | "boat";
/** how a model's instance colours are picked: shirts, car paint, wall tints, leaves, bright toys, pastel, wood or fixed */
export type Pal = "person" | "car" | "wall" | "leaf" | "bright" | "pastel" | "wood" | "fixed" | "metal";
export interface ModelDef { cat: Cat; pal: Pal; anim?: boolean; name: string; build: () => G }

const PI = Math.PI;
const DARK = "#22232a", GLASS = "#27323f", STEEL = "#8a929c", WOOD = "#8a5a34", WHITE = "#f2f2ee", TIRE = "#1c1c22";
const wheel = (x: number, y: number, z: number, r: number, w = 0.26) => cyl(r, r, w, TIRE, x, y, z, 0, 0, PI / 2, 8);
const wheels4 = (wx: number, r: number, zf: number, zb: number) => [wheel(-wx, r, zf, r), wheel(wx, r, zf, r), wheel(-wx, r, zb, r), wheel(wx, r, zb, r)];
/** a triangular prism (a gable roof) along z: base w, height h, length len */
export function roof(w: number, h: number, len: number, c: string, x = 0, y = 0, z = 0, ry = 0): G {
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2);
  return at(paint(g, c), x, y, z, 0, ry, 0);
}
/** a stepped pile of boxes (pyramids, temples, cakes) */
function steps(n: number, w0: number, w1: number, h: number, c: string | string[], y0 = 0): G[] {
  const P: G[] = [];
  for (let i = 0; i < n; i++) { const w = w0 + ((w1 - w0) * i) / Math.max(1, n - 1); P.push(box(w, h, w, Array.isArray(c) ? c[i % c.length] : c, 0, y0 + h * (i + 0.5))); }
  return P;
}

// ---------------------------------------------------------------- people
type Hair = "short" | "cap" | "long" | "bun" | "hat" | "helmet" | "beanie" | "space" | "chef";
function human(hair: Hair, hc: string, coat = false): G {
  const P: G[] = [];
  P.push(limb(box(0.18, 0.72, 0.2, "@b", -0.11, 0.44, 0), 1, 0.8), limb(box(0.18, 0.72, 0.2, "@b", 0.11, 0.44, 0), 2, 0.8));
  P.push(box(0.5, coat ? 0.78 : 0.62, 0.31, "@a", 0, coat ? 1.02 : 1.1, 0), box(0.46, 0.1, 0.29, "@b", 0, 0.78, 0));
  P.push(limb(box(0.13, 0.52, 0.15, "@a", -0.33, 1.12, 0), 3, 1.36, -0.27), limb(box(0.13, 0.52, 0.15, "@a", 0.33, 1.12, 0), 4, 1.36, 0.27));
  P.push(sph(0.21, "@c", 0, 1.64, 0, 1, 1.06, 1, 6));
  P.push(box(0.05, 0.07, 0.02, "#1a1418", -0.075, 1.66, 0.205), box(0.05, 0.07, 0.02, "#1a1418", 0.075, 1.66, 0.205));
  switch (hair) {
    case "short": P.push(sph(0.225, hc, 0, 1.7, -0.03, 1, 0.75, 1, 5)); break;
    case "long": P.push(sph(0.23, hc, 0, 1.7, -0.03, 1, 0.8, 1, 5), box(0.4, 0.42, 0.14, hc, 0, 1.46, -0.15)); break;
    case "bun": P.push(sph(0.225, hc, 0, 1.7, -0.03, 1, 0.75, 1, 5), sph(0.11, hc, 0, 1.9, -0.12, 1, 1, 1, 4)); break;
    case "cap": P.push(sph(0.225, "@b", 0, 1.72, -0.02, 1, 0.7, 1, 5), box(0.3, 0.04, 0.2, "@b", 0, 1.76, 0.2)); break;
    case "hat": P.push(cyl(0.38, 0.38, 0.04, hc, 0, 1.79, 0, 0, 0, 0, 8), cyl(0.18, 0.21, 0.2, hc, 0, 1.9, 0, 0, 0, 0, 6)); break;
    case "helmet": P.push(sph(0.24, "#ffc81a", 0, 1.74, 0, 1, 0.72, 1, 5), box(0.5, 0.04, 0.5, "#ffc81a", 0, 1.7, 0.04)); break;
    case "beanie": P.push(sph(0.235, "@b", 0, 1.73, -0.01, 1, 0.82, 1, 5), sph(0.07, WHITE, 0, 1.95, 0, 1, 1, 1, 4)); break;
    case "chef": P.push(cyl(0.2, 0.17, 0.3, WHITE, 0, 1.92, 0, 0, 0, 0, 6), sph(0.22, WHITE, 0, 2.06, 0, 1, 0.6, 1, 5)); break;
    case "space": P.push(sph(0.3, "#e8eef2", 0, 1.64, 0, 1, 1, 1, 9), box(0.36, 0.2, 0.06, "!#7ad8ff", 0, 1.66, 0.27), box(0.4, 0.5, 0.22, "#d0d6dc", 0, 1.15, -0.25)); break;
  }
  return merge(P);
}
// ---------------------------------------------------------------- animals (legs: 1 and 2 swing opposite; a quadruped's diagonals move together)
function quad(o: { len: number; wid: number; hgt: number; leg: number; body: string; head: string; legc: string; neck?: number; extra?: (P: G[]) => void }): G {
  const { len, wid, hgt, leg, body, head, legc } = o, P: G[] = [];
  const lx = wid * 0.36, lz = len * 0.36, ly = leg / 2, lw = Math.max(0.08, wid * 0.22);
  P.push(limb(box(lw, leg, lw, legc, -lx, ly, lz), 1, leg), limb(box(lw, leg, lw, legc, lx, ly, lz), 2, leg));
  P.push(limb(box(lw, leg, lw, legc, -lx, ly, -lz), 2, leg), limb(box(lw, leg, lw, legc, lx, ly, -lz), 1, leg));
  P.push(box(wid, hgt, len, body, 0, leg + hgt / 2, 0));
  const ny = leg + hgt * (o.neck ? 0.9 + o.neck : 0.85), hz = len / 2 + hgt * 0.25;
  P.push(box(wid * 0.72, hgt * 0.72, hgt * 0.8, head, 0, ny, hz));
  P.push(box(0.05, 0.06, 0.02, "#141014", -wid * 0.2, ny + hgt * 0.12, hz + hgt * 0.41), box(0.05, 0.06, 0.02, "#141014", wid * 0.2, ny + hgt * 0.12, hz + hgt * 0.41));
  o.extra?.(P);
  return merge(P);
}
function biped(o: { body: string; belly: string; beak: string; legc: string; h: number; wings?: string; extra?: (P: G[]) => void }): G {
  const { h } = o, P: G[] = [];
  P.push(limb(box(0.06 * h, 0.3 * h, 0.06 * h, o.legc, -0.09 * h, 0.15 * h, 0), 1, 0.3 * h), limb(box(0.06 * h, 0.3 * h, 0.06 * h, o.legc, 0.09 * h, 0.15 * h, 0), 2, 0.3 * h));
  P.push(limb(box(0.12 * h, 0.04 * h, 0.16 * h, o.legc, -0.09 * h, 0.02 * h, 0.05 * h), 1, 0.3 * h), limb(box(0.12 * h, 0.04 * h, 0.16 * h, o.legc, 0.09 * h, 0.02 * h, 0.05 * h), 2, 0.3 * h));
  P.push(sph(0.26 * h, o.body, 0, 0.55 * h, 0, 1, 1.15, 1, 8), sph(0.2 * h, o.belly, 0, 0.5 * h, 0.1 * h, 1, 1.1, 0.8, 7));
  P.push(sph(0.15 * h, o.body, 0, 0.92 * h, 0.04 * h, 1, 1, 1, 7), cone(0.05 * h, 0.14 * h, o.beak, 0, 0.9 * h, 0.22 * h, PI / 2, 0, 0, 5));
  P.push(box(0.03 * h, 0.04 * h, 0.02 * h, "#141014", -0.06 * h, 0.96 * h, 0.17 * h), box(0.03 * h, 0.04 * h, 0.02 * h, "#141014", 0.06 * h, 0.96 * h, 0.17 * h));
  if (o.wings) P.push(limb(box(0.05 * h, 0.32 * h, 0.2 * h, o.wings, -0.27 * h, 0.58 * h, 0), 3, 0.72 * h, -0.24 * h), limb(box(0.05 * h, 0.32 * h, 0.2 * h, o.wings, 0.27 * h, 0.58 * h, 0), 4, 0.72 * h, 0.24 * h));
  o.extra?.(P);
  return merge(P);
}

// ---------------------------------------------------------------- vehicles
function car(body: string, top?: (P: G[]) => void): G {
  const P: G[] = [box(1.84, 0.6, 4.2, body, 0, 0.66, 0), box(1.9, 0.2, 4.28, "@b", 0, 0.4, 0), box(1.62, 0.56, 2.1, GLASS, 0, 1.22, -0.25), box(1.68, 0.1, 1.95, body, 0, 1.53, -0.28)];
  P.push(box(1.7, 0.18, 0.9, body, 0, 1.0, 1.35, -0.25), ...wheels4(0.86, 0.36, 1.35, -1.35));
  P.push(box(0.36, 0.14, 0.05, "!#fff4c8", -0.6, 0.72, 2.12), box(0.36, 0.14, 0.05, "!#fff4c8", 0.6, 0.72, 2.12), box(0.36, 0.14, 0.05, "!#ff2a2a", -0.6, 0.74, -2.12), box(0.36, 0.14, 0.05, "!#ff2a2a", 0.6, 0.74, -2.12));
  top?.(P);
  return merge(P);
}
function van(body: string, top?: (P: G[]) => void): G {
  const P: G[] = [box(1.98, 1.75, 4.7, body, 0, 1.25, -0.1), box(2.02, 0.25, 4.8, "@b", 0, 0.42, -0.1), box(1.9, 0.62, 0.06, GLASS, 0, 1.6, 2.16), box(2.0, 0.5, 2.4, GLASS, 0, 1.62, -0.6)];
  P.push(box(1.9, 0.6, 0.7, body, 0, 0.9, 2.3), ...wheels4(0.92, 0.4, 1.5, -1.6));
  P.push(box(0.36, 0.16, 0.05, "!#fff4c8", -0.66, 0.92, 2.66), box(0.36, 0.16, 0.05, "!#fff4c8", 0.66, 0.92, 2.66));
  top?.(P);
  return merge(P);
}
function bus(body: string, len = 10): G {
  const P: G[] = [box(2.5, 2.7, len, body, 0, 1.72, 0), box(2.54, 0.95, len - 0.8, GLASS, 0, 2.3, -0.2), box(2.3, 1.2, 0.06, GLASS, 0, 2.1, len / 2 + 0.01), box(2.52, 0.3, len + 0.04, "@b", 0, 0.5, 0)];
  P.push(box(1.4, 0.3, 0.06, "!#ffd23a", 0, 3.05, len / 2 + 0.02), box(2.2, 0.16, len * 0.7, "#d8dce0", 0, 3.12, 0));
  for (const z of [len / 2 - 1.8, -len / 2 + 1.6, -len / 2 + 3]) P.push(wheel(-1.1, 0.5, z, 0.5, 0.3), wheel(1.1, 0.5, z, 0.5, 0.3));
  return merge(P);
}
function truck(cab: string, cargo: string, extra?: (P: G[]) => void): G {
  const P: G[] = [box(2.4, 2.1, 2.3, cab, 0, 1.55, 3.0), box(2.3, 0.8, 0.06, GLASS, 0, 2.05, 4.16), box(2.56, 2.9, 6.4, cargo, 0, 2.1, -1.4), box(2.4, 0.35, 9.2, DARK, 0, 0.62, 0.2)];
  for (const z of [3.1, -1.0, -3.4]) P.push(wheel(-1.08, 0.55, z, 0.55, 0.34), wheel(1.08, 0.55, z, 0.55, 0.34));
  P.push(box(0.4, 0.2, 0.05, "!#fff4c8", -0.8, 1.0, 4.17), box(0.4, 0.2, 0.05, "!#fff4c8", 0.8, 1.0, 4.17));
  extra?.(P);
  return merge(P);
}
function plane(len: number, body: string, tail: string): G {
  const s = len / 36, P: G[] = [];
  P.push(cyl(2.0 * s, 2.0 * s, 26 * s, body, 0, 3.6 * s, 0, PI / 2, 0, 0, 10), cone(2.0 * s, 6 * s, body, 0, 3.6 * s, 16 * s, PI / 2, 0, 0, 10), cone(2.0 * s, 5 * s, body, 0, 4.2 * s, -15.5 * s, -PI / 2, 0, 0, 10));
  P.push(box(32 * s, 0.4 * s, 5.5 * s, body, 0, 3.0 * s, 0.5 * s), box(11 * s, 0.35 * s, 3 * s, body, 0, 4.6 * s, -15 * s), box(0.4 * s, 6 * s, 4 * s, tail, 0, 7.4 * s, -15.2 * s));
  P.push(cyl(0.9 * s, 0.9 * s, 3.6 * s, STEEL, -6 * s, 2.2 * s, 1.5 * s, PI / 2, 0, 0, 8), cyl(0.9 * s, 0.9 * s, 3.6 * s, STEEL, 6 * s, 2.2 * s, 1.5 * s, PI / 2, 0, 0, 8));
  P.push(box(4.05 * s, 0.6 * s, 22 * s, GLASS, 0, 4.4 * s, 0), box(1.8 * s, 0.6 * s, 0.6 * s, GLASS, 0, 4.4 * s, 17.4 * s));
  P.push(cyl(0.2 * s, 0.2 * s, 2.4 * s, DARK, 0, 1.2 * s, 12 * s), wheel(0, 0.6 * s, 12 * s, 0.6 * s, 0.5 * s), cyl(0.25 * s, 0.25 * s, 2 * s, DARK, -2.5 * s, 1.2 * s, -1 * s), cyl(0.25 * s, 0.25 * s, 2 * s, DARK, 2.5 * s, 1.2 * s, -1 * s));
  P.push(box(0.6 * s, 0.4 * s, 0.6 * s, "!#ff3a3a", -16 * s, 3.1 * s, 0.5 * s), box(0.6 * s, 0.4 * s, 0.6 * s, "!#3aff6a", 16 * s, 3.1 * s, 0.5 * s));
  return merge(P);
}

// ---------------------------------------------------------------- buildings (walls "@w" get windows, "@g" is a glass curtain wall)
function shop(w: number, d: number, h: number, sign = "!#ffd23a"): G {
  const P: G[] = [box(w, h, d, "@w", 0, h / 2, 0), box(w + 0.3, 0.4, d + 0.3, "@b", 0, h + 0.2, 0), box(w * 0.86, 1.0, 0.5, "@b", 0, 3.6, d / 2 + 0.3, -0.35)];
  P.push(box(w * 0.5, 0.7, 0.15, sign, 0, h - 0.6, d / 2 + 0.08), box(1.2, 2.2, 0.1, "#3a2a22", w * 0.3, 1.1, d / 2 + 0.05));
  P.push(box(1.4, 0.8, 1.0, STEEL, -w * 0.25, h + 0.8, -d * 0.2));
  return merge(P);
}
function house(w: number, d: number, floors: number, roofC = "@b"): G {
  const h = floors * 3, P: G[] = [box(w, h, d, "@w", 0, h / 2, 0), roof(w + 0.8, w * 0.42, d + 0.8, roofC, 0, h, 0)];
  P.push(box(1.1, 2.1, 0.12, "#6a4028", 0, 1.05, d / 2 + 0.06), box(1.6, 0.18, 1.0, "#c8c0b4", 0, 0.09, d / 2 + 0.5), box(0.7, 2.2, 0.7, "#8a4a3a", w * 0.28, h + w * 0.3, -d * 0.2));
  return merge(P);
}
function apartment(w: number, d: number, floors: number): G {
  const h = floors * 3, P: G[] = [box(w, h, d, "@w", 0, h / 2, 0), box(w + 0.4, 0.5, d + 0.4, "@b", 0, h + 0.25, 0), box(w + 0.2, 0.4, d + 0.2, "@b", 0, 3.0, 0)];
  for (let f = 1; f < floors; f += 2) P.push(box(w * 0.7, 0.18, 0.9, "@b", 0, f * 3 + 0.2, d / 2 + 0.45), box(w * 0.7, 0.6, 0.06, "#dfe4e8", 0, f * 3 + 0.6, d / 2 + 0.88));
  P.push(cyl(1.0, 1.0, 1.8, STEEL, w * 0.25, h + 1.4, d * 0.2, 0, 0, 0, 8), box(1.6, 1.0, 1.6, STEEL, -w * 0.25, h + 1.0, -d * 0.2));
  return merge(P);
}
function office(w: number, d: number, floors: number, crown = "@b"): G {
  const h = floors * 3, P: G[] = [box(w, h, d, "@g", 0, h / 2, 0), box(w + 0.6, 3.2, d + 0.6, "@b", 0, 1.6, 0), box(w + 0.3, 1.2, d + 0.3, crown, 0, h + 0.6, 0)];
  P.push(box(w * 0.5, 2.4, d * 0.5, STEEL, 0, h + 2.4, 0), box(0.3, 4, 0.3, STEEL, w * 0.3, h + 3.2, d * 0.3), box(0.4, 0.4, 0.4, "!#ff3a3a", w * 0.3, h + 5.3, d * 0.3));
  return merge(P);
}
function tower(w: number, floors: number, spire = true): G {
  const h1 = floors * 3, h2 = Math.round(floors * 0.35) * 3, h3 = Math.round(floors * 0.18) * 3, P: G[] = [];
  P.push(box(w, h1, w, "@g", 0, h1 / 2, 0), box(w + 0.8, 4, w + 0.8, "@b", 0, 2, 0), box(w * 0.78, h2, w * 0.78, "@g", 0, h1 + h2 / 2, 0), box(w * 0.82, 0.8, w * 0.82, "@b", 0, h1 + 0.4, 0));
  P.push(box(w * 0.55, h3, w * 0.55, "@g", 0, h1 + h2 + h3 / 2, 0), box(w * 0.6, 0.8, w * 0.6, "@b", 0, h1 + h2 + 0.4, 0));
  const top = h1 + h2 + h3;
  if (spire) P.push(cyl(0.12, 0.5, 12, STEEL, 0, top + 6, 0, 0, 0, 0, 6), sph(0.5, "!#ff3a3a", 0, top + 12.2, 0));
  else P.push(box(w * 0.4, 3, w * 0.4, "@b", 0, top + 1.5, 0));
  return merge(P);
}

// ---------------------------------------------------------------- the catalogue
const M: Record<string, ModelDef> = {};
const def = (id: string, cat: Cat, pal: Pal, name: string, build: () => G, anim = false) => { M[id] = { cat, pal, anim, name, build }; };

// people
def("man", "person", "person", "person", () => human("short", "#2a1e18"), true);
def("woman", "person", "person", "person", () => human("long", "#5a3418"), true);
def("blonde", "person", "person", "person", () => human("bun", "#e8c070"), true);
def("redhead", "person", "person", "person", () => human("short", "#b4481e"), true);
def("capper", "person", "person", "person", () => human("cap", "#2a1e18"), true);
def("hatter", "person", "person", "person", () => human("hat", "#e8d8a8"), true);
def("worker", "person", "person", "worker", () => human("helmet", "#2a1e18"), true);
def("chef", "person", "person", "chef", () => human("chef", "#2a1e18"), true);
def("skier", "person", "person", "person", () => human("beanie", "#2a1e18", true), true);
def("astronaut", "person", "fixed", "astronaut", () => human("space", "#fff"), true);
// animals
def("dog", "animal", "fixed", "dog", () => quad({ len: 0.7, wid: 0.3, hgt: 0.3, leg: 0.32, body: "#c88a4a", head: "#c88a4a", legc: "#a8703a", extra: (P) => P.push(box(0.08, 0.08, 0.3, "#a8703a", 0, 0.62, -0.45, 0.6), box(0.08, 0.14, 0.06, "#7a4a2a", -0.1, 0.8, 0.48), box(0.08, 0.14, 0.06, "#7a4a2a", 0.1, 0.8, 0.48)) }), true);
def("cow", "animal", "fixed", "cow", () => quad({ len: 1.8, wid: 0.85, hgt: 0.8, leg: 0.75, body: WHITE, head: WHITE, legc: "#e8e4dc", extra: (P) => P.push(box(0.5, 0.5, 0.6, "#2a2428", 0.2, 1.3, 0.2), box(0.4, 0.4, 0.5, "#2a2428", -0.25, 1.2, -0.5), box(0.5, 0.25, 0.2, "#f0a8a8", 0, 1.3, 1.4), cone(0.06, 0.25, "#e8dcc0", -0.25, 1.9, 1.15, 0, 0, 0.6, 5), cone(0.06, 0.25, "#e8dcc0", 0.25, 1.9, 1.15, 0, 0, -0.6, 5)) }), true);
def("sheep", "animal", "fixed", "sheep", () => quad({ len: 0.9, wid: 0.6, hgt: 0.55, leg: 0.4, body: "#f4f0e6", head: "#2a2428", legc: "#2a2428", extra: (P) => P.push(ico(0.42, "#f8f4ea", 0, 0.72, 0, 1.15, 0.9, 1.3, 1)) }), true);
def("pig", "animal", "fixed", "pig", () => quad({ len: 1.0, wid: 0.62, hgt: 0.55, leg: 0.3, body: "#f2a8b0", head: "#f2a8b0", legc: "#e898a0", extra: (P) => P.push(box(0.22, 0.16, 0.08, "#e88890", 0, 0.66, 0.92)) }), true);
def("camel", "animal", "fixed", "camel", () => quad({ len: 1.7, wid: 0.7, hgt: 0.75, leg: 1.2, body: "#d8a868", head: "#d8a868", legc: "#c8985a", neck: 0.9, extra: (P) => P.push(sph(0.45, "#d0a060", 0, 2.25, -0.1, 1, 0.8, 1, 7), box(0.3, 0.8, 0.3, "#d8a868", 0, 2.3, 0.9, 0.3)) }), true);
def("reindeer", "animal", "fixed", "reindeer", () => quad({ len: 1.3, wid: 0.55, hgt: 0.6, leg: 0.8, body: "#8a5a3a", head: "#7a4a2a", legc: "#6a4028", neck: 0.4, extra: (P) => P.push(box(0.06, 0.5, 0.06, "#e8dcc0", -0.18, 2.0, 0.8, 0, 0, 0.4), box(0.06, 0.5, 0.06, "#e8dcc0", 0.18, 2.0, 0.8, 0, 0, -0.4), sph(0.07, "!#ff3a3a", 0, 1.55, 1.2)) }), true);
def("chicken", "animal", "fixed", "chicken", () => biped({ body: "#f8f4ec", belly: "#f0ece0", beak: "#ffb020", legc: "#ffa020", h: 0.6, wings: "#ece6d8", extra: (P) => P.push(box(0.04, 0.1, 0.1, "!#e82a2a", 0, 0.66, 0.04)) }), true);
def("penguin", "animal", "fixed", "penguin", () => biped({ body: "#1e2230", belly: "#f6f6f2", beak: "#ffa020", legc: "#ff9a20", h: 1.0, wings: "#1e2230" }), true);
// vehicles
def("car", "vehicle", "car", "car", () => car("@a"));
def("taxi", "vehicle", "fixed", "taxi", () => car("#ffc61a", (P) => P.push(box(0.7, 0.24, 0.34, "!#fff0a0", 0, 1.7, -0.3), box(1.86, 0.12, 4.22, "#2a2a2a", 0, 0.82, 0))));
def("police", "vehicle", "fixed", "police car", () => car("#f2f4f6", (P) => P.push(box(1.86, 0.36, 1.8, "#1e2a5a", 0, 0.74, 0), box(0.5, 0.18, 0.3, "!#ff2a3a", -0.3, 1.66, -0.3), box(0.5, 0.18, 0.3, "!#2a6aff", 0.3, 1.66, -0.3))));
def("van", "vehicle", "car", "van", () => van("@a"));
def("icecream", "vehicle", "fixed", "ice-cream van", () => van("#f6f2ea", (P) => P.push(cone(0.45, 1.1, "#d8a868", 0, 2.6, 0, PI, 0, 0, 8), sph(0.5, "#ff9ac8", 0, 3.25, 0), box(2.04, 0.3, 4.4, "#ff8ab8", 0, 1.0, -0.2))));
def("pickup", "vehicle", "car", "pickup truck", () => merge([box(1.9, 0.75, 4.8, "@a", 0, 0.8, 0), box(1.8, 0.7, 1.7, "@a", 0, 1.5, 0.6), box(1.7, 0.5, 1.68, GLASS, 0, 1.52, 0.62), box(1.7, 0.3, 1.9, DARK, 0, 1.12, -1.3), ...wheels4(0.9, 0.42, 1.5, -1.5), box(0.36, 0.14, 0.05, "!#fff4c8", -0.62, 0.9, 2.41), box(0.36, 0.14, 0.05, "!#fff4c8", 0.62, 0.9, 2.41)]));
def("bus", "vehicle", "fixed", "bus", () => bus("#ffb81a"));
def("citybus", "vehicle", "car", "bus", () => bus("@a", 11));
def("truck", "vehicle", "car", "truck", () => truck("@b", "@a"));
def("firetruck", "vehicle", "fixed", "fire engine", () => truck("#e82a2a", "#e82a2a", (P) => P.push(box(0.5, 0.25, 6.6, STEEL, 0, 3.7, -1.2), box(1.2, 0.2, 0.4, "!#2a6aff", 0, 2.75, 3.0))));
def("tractor", "vehicle", "fixed", "tractor", () => merge([box(1.3, 1.0, 2.6, "#3aa83a", 0, 1.2, 0.3), box(1.3, 1.4, 1.3, GLASS, 0, 2.3, -0.4), box(1.5, 0.12, 1.5, "#3aa83a", 0, 3.05, -0.4), wheel(-0.95, 0.85, -0.6, 0.85, 0.5), wheel(0.95, 0.85, -0.6, 0.85, 0.5), wheel(-0.75, 0.48, 1.3, 0.48, 0.3), wheel(0.75, 0.48, 1.3, 0.48, 0.3), cyl(0.08, 0.08, 1.2, DARK, 0.4, 2.2, 1.1)]));
def("jeep", "vehicle", "fixed", "jeep", () => merge([box(1.8, 0.8, 3.8, "#6a7a4a", 0, 0.95, 0), box(1.7, 0.08, 1.9, "#4a5a3a", 0, 2.05, -0.5), box(0.08, 0.7, 0.08, DARK, -0.8, 1.7, 0.4), box(0.08, 0.7, 0.08, DARK, 0.8, 1.7, 0.4), box(1.6, 0.5, 0.06, GLASS, 0, 1.6, 0.5), ...wheels4(0.9, 0.45, 1.2, -1.2), wheel(0, 1.1, -2.0, 0.45)]));
def("rover", "vehicle", "fixed", "moon rover", () => merge([box(2.2, 0.7, 3.6, "#e8eaec", 0, 1.1, 0), box(1.8, 0.9, 1.5, GLASS, 0, 1.8, 0.8), cyl(0.5, 0.05, 0.3, STEEL, 0, 2.6, -1.0, 0.5), box(0.06, 0.5, 0.06, STEEL, 0, 2.3, -1.0), ...[-1.3, 0, 1.3].flatMap((z) => [wheel(-1.2, 0.5, z, 0.5, 0.4), wheel(1.2, 0.5, z, 0.5, 0.4)]), box(0.3, 0.15, 0.05, "!#7ad8ff", -0.7, 1.2, 1.81), box(0.3, 0.15, 0.05, "!#7ad8ff", 0.7, 1.2, 1.81)]));
def("forklift", "vehicle", "fixed", "forklift", () => merge([box(1.2, 1.0, 2.0, "#ffb81a", 0, 0.9, 0), box(1.1, 1.3, 0.08, DARK, 0, 2.0, -0.4), box(1.2, 0.08, 1.2, DARK, 0, 2.7, 0), box(0.1, 2.6, 0.1, DARK, -0.4, 1.4, 1.1), box(0.1, 2.6, 0.1, DARK, 0.4, 1.4, 1.1), box(0.12, 0.06, 1.0, STEEL, -0.3, 0.3, 1.6), box(0.12, 0.06, 1.0, STEEL, 0.3, 0.3, 1.6), ...wheels4(0.55, 0.35, 0.7, -0.7)]));
def("tug", "vehicle", "fixed", "airport tug", () => merge([box(1.6, 0.6, 2.6, "#ffb81a", 0, 0.7, 0), box(1.2, 0.8, 0.9, GLASS, 0, 1.4, -0.6), box(0.6, 0.15, 0.3, "!#ffd23a", 0, 1.9, -0.6), ...wheels4(0.75, 0.32, 0.8, -0.8), box(1.4, 0.4, 2.4, "#4a6a8a", 0, 0.6, -2.9), box(1.3, 0.8, 1.0, "#d84a3a", 0, 1.2, -2.6)]));
def("snowmobile", "vehicle", "car", "snowmobile", () => merge([box(0.9, 0.5, 2.0, "@a", 0, 0.55, 0), box(0.7, 0.4, 0.06, GLASS, 0, 1.0, 0.6, -0.4), box(0.2, 0.08, 2.2, STEEL, -0.4, 0.1, 0), box(0.2, 0.08, 2.2, STEEL, 0.4, 0.1, 0), box(0.6, 0.3, 0.7, DARK, 0, 0.9, -0.4)]));
def("plane_small", "vehicle", "fixed", "prop plane", () => merge([cyl(0.6, 0.4, 7, "#f2f2ee", 0, 1.3, 0, PI / 2, 0, 0, 8), box(10, 0.16, 1.6, "#e82a2a", 0, 1.7, 0.6), box(3.4, 0.12, 1.0, "#e82a2a", 0, 1.5, -3.2), box(0.12, 1.4, 1.0, "#e82a2a", 0, 2.1, -3.2), cone(0.25, 0.5, DARK, 0, 1.3, 3.75, PI / 2), box(2.6, 0.12, 0.2, DARK, 0, 1.3, 3.9), box(0.9, 0.5, 1.3, GLASS, 0, 1.95, 0.8), wheel(-0.8, 0.3, 1.0, 0.3), wheel(0.8, 0.3, 1.0, 0.3)]));
def("jet", "landmark", "fixed", "jumbo jet", () => plane(36, "#f4f6f8", "#2a6ae8"));
// boats
def("boat", "boat", "car", "boat", () => merge([box(2.2, 0.9, 5.2, "@a", 0, 0.45, 0), roof(2.2, 1.4, 0.9, "@a", 0, 0, 3.0, 0), box(1.4, 0.9, 1.8, WHITE, 0, 1.3, -0.4), box(1.3, 0.4, 0.06, GLASS, 0, 1.5, 0.52), box(2.24, 0.12, 5.24, "@b", 0, 0.9, 0)]));
def("sailboat", "boat", "car", "sailboat", () => merge([box(1.8, 0.8, 4.6, "@a", 0, 0.4, 0), box(0.12, 6, 0.12, WOOD, 0, 3.8, 0.4), at(paint(new THREE.ConeGeometry(1.6, 5.2, 3, 1), WHITE), 0.0, 3.8, -0.4, 0, PI / 2, 0, 0.14, 1, 1), box(1.84, 0.1, 4.64, "@b", 0, 0.82, 0)]));
def("ship", "landmark", "fixed", "cargo ship", () => {
  const P: G[] = [box(7, 4, 30, "#2a3a5a", 0, 2, 0), box(7.1, 0.6, 30.1, "#d83a2a", 0, 0.3, 0), roof(7, 5, 2.4, "#2a3a5a", 0, 0, 16.2), box(6, 6, 4, WHITE, 0, 7, -12), box(6.2, 1.0, 4.2, GLASS, 0, 9, -12), cyl(0.7, 0.7, 4, "#e8b82a", 0, 11, -13)];
  const cols = ["#e84a3a", "#3a8ae8", "#3ac86a", "#e8b82a", "#a84ae8", "#3ac8c8"];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) P.push(box(2.8, 2.4, 3.6, cols[(i * 2 + j * 3) % 6], j * 3 - 1.5, 5.2 + (i % 2) * 2.4 * 0, i * 3.9 - 6));
  for (let i = 0; i < 6; i += 2) P.push(box(2.8, 2.4, 3.6, cols[(i + 4) % 6], -1.5, 7.6, i * 3.9 - 6));
  return merge(P);
});
// trains
def("loco", "train", "fixed", "locomotive", () => merge([box(2.6, 2.6, 8.4, "#e83a2a", 0, 2.1, 0), box(2.62, 0.8, 7.6, "#f2f2ee", 0, 2.6, 0), box(2.4, 1.0, 1.6, GLASS, 0, 3.0, 3.4), roof(2.6, 0.9, 8.2, "#2a2a32", 0, 3.4, 0), box(2.7, 0.5, 8.8, DARK, 0, 0.6, 0), box(0.8, 0.3, 0.05, "!#fff4c8", 0, 1.6, 4.22), ...[-3, -1.6, 1.6, 3].flatMap((z) => [wheel(-1.0, 0.45, z, 0.45, 0.24), wheel(1.0, 0.45, z, 0.45, 0.24)])]));
def("wagon", "train", "car", "train car", () => merge([box(2.6, 2.5, 8.4, "@a", 0, 2.05, 0), box(2.64, 0.8, 7.4, GLASS, 0, 2.5, 0), roof(2.6, 0.6, 8.2, "@b", 0, 3.3, 0), box(2.7, 0.5, 8.8, DARK, 0, 0.6, 0), ...[-3, -1.6, 1.6, 3].flatMap((z) => [wheel(-1.0, 0.45, z, 0.45, 0.24), wheel(1.0, 0.45, z, 0.45, 0.24)])]));
def("freight", "train", "bright", "freight car", () => merge([box(2.6, 2.6, 8.0, "@a", 0, 2.25, 0), box(2.64, 0.2, 8.04, "@b", 0, 3.5, 0), box(2.7, 0.5, 8.8, DARK, 0, 0.6, 0), ...[-3, -1.6, 1.6, 3].flatMap((z) => [wheel(-1.0, 0.45, z, 0.45, 0.24), wheel(1.0, 0.45, z, 0.45, 0.24)])]));
// street things
def("cone", "prop", "fixed", "traffic cone", () => merge([cone(0.2, 0.62, "#ff7a1a", 0, 0.35, 0, 0, 0, 0, 8), box(0.46, 0.06, 0.46, "#ff7a1a", 0, 0.03, 0), cyl(0.13, 0.15, 0.1, WHITE, 0, 0.36, 0, 0, 0, 0, 8)]));
def("hydrant", "prop", "fixed", "fire hydrant", () => merge([cyl(0.16, 0.18, 0.6, "#e82a2a", 0, 0.3, 0), sph(0.17, "#e82a2a", 0, 0.62, 0), cyl(0.07, 0.07, 0.42, "#c81a1a", 0, 0.42, 0, 0, 0, PI / 2)]));
def("bin", "prop", "fixed", "trash can", () => merge([cyl(0.28, 0.24, 0.85, "#3a6a4a", 0, 0.42, 0, 0, 0, 0, 8), cyl(0.3, 0.3, 0.08, "#2a4a3a", 0, 0.88, 0, 0, 0, 0, 8)]));
def("bench", "prop", "wood", "bench", () => merge([box(1.8, 0.08, 0.5, "@a", 0, 0.46, 0), box(1.8, 0.4, 0.07, "@a", 0, 0.72, -0.24, -0.15), box(0.08, 0.46, 0.46, DARK, -0.8, 0.23, 0), box(0.08, 0.46, 0.46, DARK, 0.8, 0.23, 0)]));
def("lamp", "prop", "fixed", "street lamp", () => merge([cyl(0.07, 0.1, 4.6, "#3a3e48", 0, 2.3, 0, 0, 0, 0, 6), box(0.08, 0.08, 1.0, "#3a3e48", 0, 4.55, 0.45), box(0.4, 0.14, 0.6, "#3a3e48", 0, 4.5, 0.9), box(0.32, 0.06, 0.5, "!#fff0c0", 0, 4.42, 0.9), cyl(0.18, 0.22, 0.2, "#3a3e48", 0, 0.1, 0)]));
def("lights", "prop", "fixed", "traffic light", () => merge([cyl(0.08, 0.08, 3.4, "#3a3e48", 0, 1.7, 0, 0, 0, 0, 6), box(0.36, 1.0, 0.3, "#2a2a30", 0, 3.3, 0.1), box(0.18, 0.18, 0.06, "!#ff2a2a", 0, 3.62, 0.26), box(0.18, 0.18, 0.06, "!#ffb81a", 0, 3.3, 0.26), box(0.18, 0.18, 0.06, "!#2aff5a", 0, 2.98, 0.26)]));
def("stopsign", "prop", "fixed", "sign", () => merge([cyl(0.04, 0.04, 2.2, STEEL, 0, 1.1, 0), cyl(0.36, 0.36, 0.04, "#e82a2a", 0, 2.2, 0.03, PI / 2, 0, 0, 8)]));
def("mailbox", "prop", "fixed", "mailbox", () => merge([box(0.45, 0.6, 0.45, "#2a5ae8", 0, 0.65, 0), cyl(0.225, 0.225, 0.45, "#2a5ae8", 0, 0.95, 0, 0, 0, PI / 2, 8), box(0.1, 0.36, 0.1, DARK, -0.15, 0.18, 0), box(0.1, 0.36, 0.1, DARK, 0.15, 0.18, 0)]));
def("dumpster", "prop", "fixed", "dumpster", () => merge([box(1.8, 1.1, 1.1, "#2a7a4a", 0, 0.65, 0), box(1.9, 0.12, 1.2, "#1e5a3a", 0, 1.26, -0.05, 0.15), ...wheels4(0.7, 0.1, 0.4, -0.4)]));
def("bike", "prop", "car", "bicycle", () => merge([cyl(0.33, 0.33, 0.06, TIRE, 0, 0.36, 0.55, 0, 0, PI / 2, 8), cyl(0.33, 0.33, 0.06, TIRE, 0, 0.36, -0.55, 0, 0, PI / 2, 8), box(0.06, 0.06, 1.0, "@a", 0, 0.6, 0, 0.3), box(0.06, 0.5, 0.06, "@a", 0, 0.62, -0.25, 0.3), box(0.26, 0.06, 0.12, DARK, 0, 0.92, -0.3), box(0.5, 0.05, 0.05, DARK, 0, 0.98, 0.42)]));
def("scooter", "prop", "car", "scooter", () => merge([box(0.5, 0.5, 1.4, "@a", 0, 0.55, -0.1), box(0.4, 0.2, 0.6, DARK, 0, 0.9, -0.3), box(0.08, 0.8, 0.08, STEEL, 0, 1.0, 0.55, 0.2), box(0.6, 0.05, 0.05, DARK, 0, 1.4, 0.62), wheel(0, 0.25, 0.6, 0.25, 0.12), wheel(0, 0.25, -0.65, 0.25, 0.12)]));
def("vending", "prop", "bright", "vending machine", () => merge([box(1.0, 1.9, 0.8, "@a", 0, 0.95, 0), box(0.62, 1.2, 0.05, "!#bfe8ff", -0.1, 1.15, 0.41), box(0.2, 0.5, 0.05, DARK, 0.34, 1.2, 0.41)]));
def("phonebox", "prop", "fixed", "phone booth", () => merge([box(1.0, 2.4, 1.0, "#d82a2a", 0, 1.2, 0), box(0.8, 1.5, 1.02, GLASS, 0, 1.35, 0), box(1.02, 1.5, 0.8, GLASS, 0, 1.35, 0), box(1.1, 0.2, 1.1, "#b81a1a", 0, 2.5, 0), box(0.8, 0.15, 0.05, "!#fff8e0", 0, 2.25, 0.51)]));
def("busstop", "prop", "fixed", "bus stop", () => merge([box(3.2, 0.12, 1.4, "#3a4a5a", 0, 2.5, 0), box(3.0, 2.3, 0.06, GLASS, 0, 1.25, -0.6), box(0.1, 2.5, 0.1, "#3a4a5a", -1.5, 1.25, 0.6), box(0.1, 2.5, 0.1, "#3a4a5a", 1.5, 1.25, 0.6), box(2.4, 0.08, 0.4, WOOD, 0, 0.5, -0.4), box(0.9, 1.6, 0.08, "!#e8f4ff", 1.45, 1.3, -0.2, 0, PI / 2)]));
def("parasol", "prop", "bright", "café table", () => merge([cyl(0.04, 0.04, 2.2, STEEL, 0, 1.1, 0), cone(1.3, 0.6, "@a", 0, 2.35, 0, 0, 0, 0, 8), cyl(0.45, 0.45, 0.05, WHITE, 0, 0.75, 0, 0, 0, 0, 10), cyl(0.05, 0.05, 0.75, STEEL, 0, 0.37, 0), box(0.4, 0.45, 0.4, "@b", 0.75, 0.22, 0), box(0.4, 0.45, 0.4, "@b", -0.75, 0.22, 0)]));
def("stall", "prop", "bright", "food stall", () => merge([box(2.6, 1.1, 1.4, "@b", 0, 0.55, 0), box(2.8, 0.1, 1.8, WOOD, 0, 1.15, 0.1), box(0.08, 1.4, 0.08, WOOD, -1.3, 1.8, 0.7), box(0.08, 1.4, 0.08, WOOD, 1.3, 1.8, 0.7), box(0.08, 1.4, 0.08, WOOD, -1.3, 1.8, -0.6), box(0.08, 1.4, 0.08, WOOD, 1.3, 1.8, -0.6), roof(3.0, 0.7, 1.8, "@a", 0, 2.5, 0.05, PI / 2), box(1.4, 0.4, 0.06, "!#fff2c0", 0, 2.2, 0.75), ...wheels4(1.1, 0.25, 0.4, -0.4)]));
def("kiosk", "prop", "bright", "kiosk", () => merge([box(2.2, 2.4, 2.2, "@a", 0, 1.2, 0), box(1.8, 0.9, 0.06, GLASS, 0, 1.5, 1.11), cone(1.8, 1.2, "@b", 0, 3.0, 0, 0, PI / 4, 0, 4), box(1.4, 0.4, 0.06, "!#ffe8a0", 0, 2.25, 1.12)]));
def("fountain", "prop", "fixed", "fountain", () => merge([cyl(2.3, 2.4, 0.6, "#c8c0b0", 0, 0.3, 0, 0, 0, 0, 12), cyl(2.0, 2.0, 0.08, "!#5ac8ff", 0, 0.58, 0, 0, 0, 0, 12), cyl(0.3, 0.45, 1.6, "#c8c0b0", 0, 1.2, 0, 0, 0, 0, 8), cyl(1.0, 0.8, 0.3, "#c8c0b0", 0, 1.9, 0, 0, 0, 0, 10), cone(0.35, 1.2, "!#bfefff", 0, 2.6, 0, 0, 0, 0, 8)]));
def("statue", "prop", "fixed", "statue", () => merge([box(1.8, 1.4, 1.8, "#c8c0b0", 0, 0.7, 0), box(1.4, 0.2, 1.4, "#b0a898", 0, 1.5, 0), at(human("short", "#d8d2c4"), 0, 1.6, 0, 0, 0, 0, 1.4)]));
def("flowers", "plant", "bright", "flower bed", () => merge([box(1.8, 0.4, 0.9, "#8a5a3a", 0, 0.2, 0), ...[-0.6, -0.2, 0.2, 0.6].flatMap((x, i) => [ico(0.22, i % 2 ? "@a" : "@b", x, 0.55, 0.1), ico(0.2, "#3a9a3a", x + 0.1, 0.48, -0.2)])]));
def("billboard", "prop", "bright", "billboard", () => merge([box(0.3, 5, 0.3, STEEL, -2.2, 2.5, 0), box(0.3, 5, 0.3, STEEL, 2.2, 2.5, 0), box(6, 3, 0.3, "@a", 0, 5.8, 0), box(5.6, 2.6, 0.08, "@e", 0, 5.8, 0.2), box(6.2, 0.2, 0.6, STEEL, 0, 4.25, 0.2)]));
def("hay", "prop", "fixed", "hay bale", () => merge([cyl(0.7, 0.7, 1.1, "#e8c058", 0, 0.7, 0, 0, 0, PI / 2, 10), cyl(0.5, 0.5, 1.12, "#d8a848", 0, 0.7, 0, 0, 0, PI / 2, 10)]));
def("barrel", "prop", "bright", "barrel", () => merge([cyl(0.36, 0.36, 1.0, "@a", 0, 0.5, 0, 0, 0, 0, 10), cyl(0.38, 0.38, 0.06, DARK, 0, 0.3, 0, 0, 0, 0, 10), cyl(0.38, 0.38, 0.06, DARK, 0, 0.7, 0, 0, 0, 0, 10)]));
def("crate", "prop", "wood", "crate", () => merge([box(1.0, 1.0, 1.0, "@a", 0, 0.5, 0), box(1.02, 0.12, 1.02, "#6a4028", 0, 0.5, 0), box(0.12, 1.02, 1.02, "#6a4028", 0, 0.5, 0)]));
def("container", "prop", "bright", "shipping container", () => merge([box(2.5, 2.6, 6.0, "@a", 0, 1.3, 0), ...[-2, -1, 0, 1, 2].map((z) => box(2.56, 2.4, 0.12, "@b", 0, 1.3, z * 1.2))]));
def("cactus", "plant", "fixed", "cactus", () => merge([cyl(0.3, 0.35, 2.6, "#4a9a4a", 0, 1.3, 0, 0, 0, 0, 8), sph(0.3, "#4a9a4a", 0, 2.6, 0, 1, 1, 1, 8), cyl(0.18, 0.18, 0.9, "#4a9a4a", 0.5, 1.6, 0, 0, 0, 0, 7), cyl(0.18, 0.18, 0.5, "#4a9a4a", 0.32, 1.2, 0, 0, 0, PI / 2, 6), sph(0.18, "#4a9a4a", 0.5, 2.05, 0, 1, 1, 1, 6), sph(0.12, "!#ff6ab0", 0, 2.92, 0)]));
def("snowman", "prop", "fixed", "snowman", () => merge([sph(0.7, WHITE, 0, 0.62, 0, 1, 0.9, 1, 9), sph(0.5, WHITE, 0, 1.45, 0, 1, 1, 1, 9), sph(0.36, WHITE, 0, 2.1, 0, 1, 1, 1, 8), cone(0.07, 0.4, "#ff8a1a", 0, 2.1, 0.48, PI / 2, 0, 0, 6), cyl(0.3, 0.3, 0.4, DARK, 0, 2.55, 0), cyl(0.45, 0.45, 0.04, DARK, 0, 2.38, 0), box(0.7, 0.12, 0.12, "#e82a2a", 0, 1.78, 0.1)]));
def("rock", "prop", "fixed", "rock", () => merge([ico(0.9, "#8a8a92", 0, 0.5, 0, 1.2, 0.75, 1, 0), ico(0.5, "#7a7a82", 0.7, 0.3, 0.3, 1, 0.8, 1, 0)]));
def("lantern", "prop", "bright", "lantern", () => merge([cyl(0.06, 0.08, 3.2, "#3a2a2a", 0, 1.6, 0), box(0.06, 0.06, 1.0, "#3a2a2a", 0, 3.15, 0.45), sph(0.36, "@e", 0, 2.7, 0.9, 1, 1.25, 1, 8), cyl(0.2, 0.2, 0.1, "#2a1a1a", 0, 3.05, 0.9)]));
def("neon", "prop", "bright", "neon sign", () => merge([box(0.2, 3.6, 0.2, "#2a2a32", 0, 1.8, 0), box(2.4, 1.4, 0.3, "#16161e", 0, 3.6, 0), box(2.1, 0.22, 0.08, "@e", 0, 3.9, 0.16), box(2.1, 0.22, 0.08, "@e", 0, 3.3, 0.16), box(0.22, 0.8, 0.08, "@e", -0.95, 3.6, 0.16), box(0.22, 0.8, 0.08, "@e", 0.95, 3.6, 0.16)]));
def("dish", "prop", "fixed", "satellite dish", () => merge([cyl(0.15, 0.2, 1.8, STEEL, 0, 0.9, 0), at(paint(new THREE.SphereGeometry(1.4, 10, 5, 0, PI * 2, 0, PI / 3.2), "#e8eaee"), 0, 2.0, 0, -0.9), cyl(0.04, 0.04, 1.2, STEEL, 0, 2.4, 0.4, -0.9), sph(0.12, "!#ff3a3a", 0, 2.75, 0.85)]));
def("watertower", "prop", "fixed", "water tower", () => merge([...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => cyl(0.12, 0.14, 6, STEEL, x * 1.2, 3, z * 1.2, 0, 0, 0, 6)), cyl(1.9, 1.9, 3, "#5a8ac8", 0, 7.4, 0, 0, 0, 0, 12), cone(2.1, 1.2, "#4a7ab8", 0, 9.5, 0, 0, 0, 0, 12)]));
def("tiki", "prop", "fixed", "tiki statue", () => merge([box(1.0, 3.2, 0.9, "#8a6a48", 0, 1.6, 0), box(1.1, 0.4, 1.0, "#7a5a38", 0, 2.6, 0.06), box(0.7, 0.25, 0.1, "#2a2018", 0, 1.6, 0.46), box(0.2, 0.3, 0.1, "!#ffb03a", -0.25, 2.2, 0.46), box(0.2, 0.3, 0.1, "!#ffb03a", 0.25, 2.2, 0.46), box(1.3, 0.3, 1.2, "#3a8a3a", 0, 3.35, 0)]));
def("umbrella", "prop", "bright", "beach umbrella", () => merge([cyl(0.05, 0.05, 2.4, WHITE, 0, 1.2, 0, 0.1), cone(1.4, 0.5, "@a", 0.1, 2.45, 0, 0, 0, 0, 10), box(0.7, 0.1, 1.8, "@b", 0.9, 0.05, 0.3)]));
def("tent", "prop", "bright", "tent", () => merge([roof(2.6, 2.0, 3.0, "@a", 0, 0, 0), box(0.9, 1.3, 0.05, "#2a2a2a", 0, 0.65, 1.5)]));
def("igloo", "prop", "fixed", "igloo", () => merge([at(paint(new THREE.SphereGeometry(1.8, 12, 6, 0, PI * 2, 0, PI / 2), "#eef6fc"), 0, 0, 0), cyl(0.7, 0.7, 1.2, "#e0eef8", 0, 0.6, 1.7, PI / 2, 0, 0, 8), cyl(0.5, 0.5, 0.1, "#2a3a4a", 0, 0.6, 2.3, PI / 2, 0, 0, 8)]));
def("slide", "prop", "bright", "playground slide", () => merge([box(1.4, 0.1, 1.4, "@a", 0, 2.0, -1), ...[[-0.6, -1.6], [0.6, -1.6], [-0.6, -0.4], [0.6, -0.4]].map(([x, z]) => box(0.1, 2.0, 0.1, "@b", x, 1.0, z)), box(1.0, 0.08, 3.2, "@a", 0, 1.1, 1.0, 0.62), box(0.1, 2.4, 0.4, "@b", 0, 1.2, -2.0, 0.3)]));
def("carousel", "prop", "bright", "carousel", () => merge([cyl(3.2, 3.3, 0.5, "@b", 0, 0.25, 0, 0, 0, 0, 12), cyl(0.3, 0.3, 4.2, "#f2d24a", 0, 2.4, 0), cone(3.6, 1.6, "@a", 0, 5.2, 0, 0, 0, 0, 12), cyl(3.5, 3.5, 0.5, "#f2d24a", 0, 4.3, 0, 0, 0, 0, 12), ...[0, 1, 2, 3, 4, 5].flatMap((k) => { const a = (k / 6) * PI * 2; return [cyl(0.05, 0.05, 3.6, "#f2d24a", Math.cos(a) * 2.4, 2.4, Math.sin(a) * 2.4), box(0.35, 0.7, 1.1, k % 2 ? WHITE : "#c88a4a", Math.cos(a) * 2.4, 1.6, Math.sin(a) * 2.4, 0, -a)]; }), sph(0.3, "!#fff0a0", 0, 6.1, 0)]));
def("balloons", "prop", "bright", "balloon cart", () => merge([box(1.2, 0.9, 0.8, "@b", 0, 0.7, 0), wheel(-0.5, 0.25, 0, 0.25), wheel(0.5, 0.25, 0, 0.25), box(0.05, 1.6, 0.05, WHITE, 0, 2.0, 0), sph(0.3, "@a", 0, 3.0, 0, 1, 1.2, 1, 6), sph(0.3, "#ff5a8a", 0.4, 2.8, 0.1, 1, 1.2, 1, 6), sph(0.3, "#5ac8ff", -0.4, 2.85, -0.1, 1, 1.2, 1, 6), sph(0.3, "#ffd23a", 0.1, 3.4, -0.2, 1, 1.2, 1, 6)]));
def("solar", "prop", "fixed", "solar panel", () => merge([box(0.12, 1.0, 0.12, STEEL, 0, 0.5, 0), box(2.6, 0.08, 1.6, "#1e3a6a", 0, 1.1, 0, -0.5), box(2.62, 0.04, 0.04, STEEL, 0, 1.14, 0, -0.5)]));
def("moonrock", "prop", "fixed", "moon rock", () => merge([ico(1.1, "#9a9aa2", 0, 0.6, 0, 1.3, 0.7, 1.1, 0), ico(0.5, "#b0b0b8", 0.9, 0.3, -0.3, 1, 0.7, 1, 0)]));
def("flag", "prop", "bright", "flag pole", () => merge([cyl(0.06, 0.08, 6, STEEL, 0, 3, 0), box(1.6, 1.0, 0.04, "@a", 0.8, 5.4, 0), box(1.6, 0.33, 0.05, "@b", 0.8, 5.4, 0)]));
def("pumpkin", "prop", "fixed", "pumpkin", () => merge([sph(0.55, "#ff8a1a", 0, 0.45, 0, 1.2, 0.85, 1.2, 9), cyl(0.06, 0.08, 0.3, "#3a6a2a", 0, 0.95, 0)]));
def("drum", "prop", "bright", "oil drum", () => merge([cyl(0.32, 0.32, 0.95, "@a", 0, 0.47, 0, 0, 0, 0, 9), cyl(0.33, 0.33, 0.05, DARK, 0, 0.66, 0, 0, 0, 0, 9)]));
def("pipes", "prop", "fixed", "pipe stack", () => merge([...[[-0.6, 0.4], [0, 0.4], [0.6, 0.4], [-0.3, 0.92], [0.3, 0.92]].map(([x, y]) => cyl(0.3, 0.3, 4, "#a8acb4", x, y, 0, PI / 2, 0, 0, 8))]));
// plants
def("tree", "plant", "leaf", "tree", () => merge([cyl(0.2, 0.28, 2.0, "#7a5034", 0, 1.0, 0, 0, 0, 0, 6), ico(1.3, "@a", 0, 2.9, 0, 1, 0.95, 1, 1), ico(0.9, "@b", 0.6, 2.4, 0.3, 1, 1, 1, 0), ico(0.85, "@a", -0.6, 2.5, -0.3, 1, 1, 1, 0)]));
def("oak", "plant", "leaf", "big tree", () => merge([cyl(0.35, 0.5, 3.2, "#6a4428", 0, 1.6, 0, 0, 0, 0, 7), ico(2.2, "@a", 0, 4.6, 0, 1.1, 0.85, 1.1, 1), ico(1.4, "@b", 1.4, 4.0, 0.6, 1, 1, 1, 1), ico(1.4, "@a", -1.3, 4.2, -0.5, 1, 1, 1, 1)]));
def("pine", "plant", "leaf", "pine tree", () => merge([cyl(0.18, 0.24, 1.2, "#6a4428", 0, 0.6, 0, 0, 0, 0, 6), cone(1.4, 2.0, "@a", 0, 2.0, 0, 0, 0, 0, 8), cone(1.1, 1.7, "@b", 0, 3.1, 0, 0, 0, 0, 8), cone(0.75, 1.4, "@a", 0, 4.1, 0, 0, 0, 0, 8)]));
def("snowpine", "plant", "fixed", "snowy pine", () => merge([cyl(0.18, 0.24, 1.2, "#6a4428", 0, 0.6, 0, 0, 0, 0, 6), cone(1.5, 2.0, "#2a6a4a", 0, 2.0, 0, 0, 0, 0, 8), cone(1.3, 0.6, WHITE, 0, 2.75, 0, 0, 0, 0, 8), cone(1.1, 1.7, "#2a6a4a", 0, 3.2, 0, 0, 0, 0, 8), cone(0.9, 0.5, WHITE, 0, 3.85, 0, 0, 0, 0, 8), cone(0.7, 1.2, WHITE, 0, 4.4, 0, 0, 0, 0, 8)]));
def("palm", "plant", "fixed", "palm tree", () => {
  const P: G[] = []; for (let i = 0; i < 6; i++) P.push(cyl(0.2 - i * 0.012, 0.22 - i * 0.012, 0.9, "#a8784a", i * 0.06, 0.45 + i * 0.88, 0, 0, 0, -0.04 * i, 6));
  for (let k = 0; k < 7; k++) { const a = (k / 7) * PI * 2; P.push(box(0.5, 0.06, 2.6, k % 2 ? "#3aa84a" : "#2a8a3a", 0.36 + Math.sin(a) * 1.2, 5.4, Math.cos(a) * 1.2, 0.35, a)); }
  P.push(sph(0.2, "#6a4a2a", 0.4, 5.3, 0.1), sph(0.2, "#6a4a2a", 0.2, 5.25, -0.15));
  return merge(P);
});
def("bush", "plant", "leaf", "bush", () => merge([ico(0.7, "@a", 0, 0.55, 0, 1.2, 0.8, 1, 1), ico(0.5, "@b", 0.55, 0.45, 0.2, 1, 0.9, 1, 0), ico(0.5, "@a", -0.5, 0.42, -0.2, 1, 0.9, 1, 0)]));
def("hedge", "plant", "leaf", "hedge", () => merge([box(3.2, 1.2, 0.9, "@a", 0, 0.6, 0), box(3.0, 0.2, 0.8, "@b", 0, 1.25, 0)]));
def("jungletree", "plant", "leaf", "jungle tree", () => merge([cyl(0.35, 0.5, 6, "#5a4028", 0, 3, 0, 0, 0, 0, 7), ico(2.6, "@a", 0, 7, 0, 1.2, 0.55, 1.2, 1), ico(1.6, "@b", 1.5, 6.4, 0.5, 1, 0.7, 1, 0), box(0.1, 3, 0.1, "#3a7a2a", 1.2, 4.6, 0.6)]));
def("bamboo", "plant", "fixed", "bamboo", () => merge([...[[0, 0], [0.4, 0.2], [-0.3, 0.35], [0.1, -0.4], [-0.35, -0.2]].flatMap(([x, z], i) => [cyl(0.08, 0.1, 4 + i * 0.4, "#7ab84a", x, 2 + i * 0.2, z, 0, 0, 0, 6), box(0.5, 0.04, 0.16, "#4a9a3a", x + 0.2, 3.6 + i * 0.3, z, 0, i, 0.4)])]));
def("corn", "plant", "fixed", "corn patch", () => merge([box(2.4, 0.1, 2.4, "#7a5a3a", 0, 0.05, 0), ...[-0.8, 0, 0.8].flatMap((x) => [-0.8, 0, 0.8].map((z) => cone(0.25, 1.6 + ((x + z) % 0.4), "#8ab83a", x, 0.85, z, 0, 0, 0, 5)))]));
// buildings
def("shop", "building", "wall", "shop", () => shop(7, 6, 6));
def("shop_wide", "building", "wall", "store", () => shop(11, 7, 7, "!#ff7ab8"));
def("diner", "building", "wall", "diner", () => merge([box(10, 4.5, 6, "@w", 0, 2.25, 0), at(cyl(3, 3, 6.02, "@b", 0, 0, 0, PI / 2, 0, 0, 10), 0, 4.5, 0, 0, 0, 0, 1.6, 0.35, 1), box(4, 1.2, 0.3, "!#ff3a6a", 0, 6.2, 2.4), box(0.4, 4, 0.4, STEEL, 0, 4.5, 2.4)]));
def("house", "building", "wall", "house", () => house(7, 7, 2));
def("cottage", "building", "wall", "cottage", () => house(6, 6, 1));
def("townhouse", "building", "wall", "town house", () => house(6, 9, 3));
def("apartment", "building", "wall", "apartment block", () => apartment(10, 10, 6));
def("apartment_tall", "building", "wall", "apartment tower", () => apartment(11, 11, 10));
def("office", "building", "wall", "office tower", () => office(12, 12, 12));
def("office_wide", "building", "wall", "glass office", () => office(16, 12, 8));
def("tower", "building", "wall", "skyscraper", () => tower(14, 18));
def("tower_flat", "building", "wall", "skyscraper", () => tower(15, 15, false));
def("warehouse", "building", "wall", "warehouse", () => merge([box(14, 7, 10, "@a", 0, 3.5, 0), roof(10.2, 2.2, 14.2, "@b", 0, 7, 0, PI / 2), box(4, 4.5, 0.2, "#6a6e78", -3, 2.25, 5.05), box(4, 4.5, 0.2, "#6a6e78", 3, 2.25, 5.05)]));
def("garage", "building", "wall", "gas station", () => merge([box(10, 0.6, 7, "@b", 0, 5, 2), ...[[-4, 0], [4, 0], [-4, 4], [4, 4]].map(([x, z]) => box(0.4, 5, 0.4, WHITE, x, 2.5, z)), box(1.0, 1.8, 0.7, "@a", -2, 0.9, 2), box(1.0, 1.8, 0.7, "@a", 2, 0.9, 2), box(9, 4, 4, "@w", 0, 2, -4), box(6, 0.4, 0.1, "!#fff2c0", 0, 4.6, 5.5), box(10.2, 0.2, 7.2, "!#fff8e8", 0, 4.7, 2)]));
def("hall", "building", "wall", "town hall", () => merge([box(16, 8, 12, "@w", 0, 4, 0), box(17, 1, 13, "#e8e2d8", 0, 8.5, 0), roof(17, 3, 4, "#e8e2d8", 0, 9, 6.5), ...[-6, -3, 0, 3, 6].map((x) => cyl(0.5, 0.5, 8, WHITE, x, 4, 6.6, 0, 0, 0, 8)), box(5, 8, 5, "@w", 0, 13, -1), box(3.2, 3.2, 0.2, WHITE, 0, 14, 1.6), cyl(1.3, 1.3, 0.1, "!#fff2c0", 0, 14, 1.72, PI / 2, 0, 0, 12), cone(3.6, 4, "@b", 0, 19, -1, 0, PI / 4, 0, 4)]));
def("adobe", "building", "wall", "adobe house", () => merge([box(8, 5, 7, "@w", 0, 2.5, 0), box(5, 3, 5, "@w", 1.2, 6.5, -0.6), ...[-3, -1, 1, 3].map((x) => cyl(0.12, 0.12, 1.4, WOOD, x, 4.2, 3.6, PI / 2)), box(1.2, 2.2, 0.1, "#4a2a1a", -1.5, 1.1, 3.52)]));
def("chalet", "building", "wall", "chalet", () => merge([box(8, 5, 7, "@w", 0, 2.5, 0), roof(10, 5, 8.6, WHITE, 0, 5, 0), box(8.4, 0.3, 1.4, WOOD, 0, 3.2, 4.1), box(0.8, 2.4, 0.8, "#8a4a3a", 2.4, 8.4, -1.4)]));
def("hut", "building", "wood", "jungle hut", () => merge([...[[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([x, z]) => cyl(0.15, 0.15, 2, WOOD, x, 1, z, 0, 0, 0, 5)), box(5, 0.3, 5, "@a", 0, 2.1, 0), box(4.4, 2.6, 4.4, "@a", 0, 3.5, 0), cone(4.2, 3.4, "#c8a858", 0, 6.4, 0, 0, PI / 4, 0, 4)]));
def("barn", "building", "fixed", "barn", () => merge([box(10, 6, 14, "#c83a2a", 0, 3, 0), roof(10.6, 4.2, 14.4, "#6a2a22", 0, 6, 0), box(4, 5, 0.2, WHITE, 0, 2.5, 7.05), box(3.6, 4.6, 0.25, "#a82a22", 0, 2.4, 7.1), box(1.6, 1.6, 0.2, WHITE, 0, 7.8, 7.15)]));
def("silo", "building", "fixed", "silo", () => merge([cyl(2.6, 2.6, 14, "#c8ccd4", 0, 7, 0, 0, 0, 0, 12), at(paint(new THREE.SphereGeometry(2.6, 12, 6, 0, PI * 2, 0, PI / 2), "#a8acb4"), 0, 14, 0), ...[3, 6, 9, 12].map((y) => cyl(2.65, 2.65, 0.2, "#9aa0a8", 0, y, 0, 0, 0, 0, 12))]));
def("windmill", "building", "fixed", "windmill", () => merge([cyl(1.6, 3, 12, "#f2ece0", 0, 6, 0, 0, 0, 0, 8), cone(2.2, 3, "#8a4a3a", 0, 13.5, 0, 0, 0, 0, 8), sph(0.5, DARK, 0, 12, 2.2), ...[0, 1, 2, 3].map((k) => box(1.2, 7, 0.15, "#e8dcc4", Math.sin((k * PI) / 2 + 0.3) * 3.4, 12 + Math.cos((k * PI) / 2 + 0.3) * 3.4, 2.4, 0, 0, -(k * PI) / 2 - 0.3)), box(1.2, 2.2, 0.2, "#6a4028", 0, 1.1, 2.8)]));
def("terminal", "building", "wall", "terminal", () => merge([box(24, 7, 12, "@g", 0, 3.5, 0), box(25, 1.2, 13, "@b", 0, 7.6, 0), box(26, 0.4, 3, "@b", 0, 4, 7.4), box(8, 1.2, 0.2, "!#bfe8ff", 0, 6.4, 6.1)]));
def("hangar", "building", "fixed", "hangar", () => merge([at(paint(new THREE.CylinderGeometry(8, 8, 18, 14, 1, false, -PI / 2, PI), "#b8bec8"), 0, 0, 0, PI / 2, 0, 0), box(15, 7, 0.3, "#6a7a8a", 0, 3.5, 9.05), box(10, 0.8, 0.1, "!#ffe8a0", 0, 6.2, 9.25)]));
def("factory", "building", "fixed", "factory", () => merge([box(16, 8, 12, "#a87a5a", 0, 4, 0), ...[-6, -2, 2, 6].map((x) => roof(4, 2.5, 12, "#6a6e78", x, 8, 0)), cyl(0.9, 1.1, 14, "#8a5a44", 5, 7, -4, 0, 0, 0, 8), cyl(0.9, 1.1, 11, "#8a5a44", 2, 5.5, -4, 0, 0, 0, 8), cyl(1.0, 1.0, 0.6, "#e8e8e8", 5, 14, -4, 0, 0, 0, 8), box(4, 5, 0.2, "#4a4e58", -4, 2.5, 6.05)]));
def("tank", "building", "fixed", "storage tank", () => merge([cyl(4.5, 4.5, 7, "#e8ecf0", 0, 3.5, 0, 0, 0, 0, 14), cone(4.6, 1.2, "#d0d6dc", 0, 7.6, 0, 0, 0, 0, 14), box(0.3, 7, 0.3, "#e8b82a", 4.6, 3.5, 0)]));
def("dome", "building", "fixed", "moon dome", () => merge([at(paint(new THREE.SphereGeometry(5, 14, 7, 0, PI * 2, 0, PI / 2), "#dfe8f0"), 0, 0, 0), at(paint(new THREE.SphereGeometry(5.05, 14, 7, 0, PI * 2, 0, PI / 2), "!#7ad8ff"), 0, 0, 0, 0, 0, 0, 0.6, 0.98, 0.6), cyl(1.4, 1.4, 4, "#c8d0d8", 0, 1.4, 5.5, PI / 2, 0, 0, 8), box(2.2, 2, 0.2, "#7a8a9a", 0, 1.2, 7.5)]));
def("neontower", "building", "wall", "neon tower", () => merge([box(12, 42, 12, "@w", 0, 21, 0), ...[8, 16, 24, 32, 40].map((y, i) => box(12.3, 0.5, 12.3, i % 2 ? "@e" : "!#ff3ab8", 0, y, 0)), box(6, 8, 0.4, "@e", 0, 28, 6.2), cyl(0.2, 0.4, 8, STEEL, 0, 46, 0), sph(0.6, "!#3affe8", 0, 50, 0)]));
def("pagoda", "building", "wall", "lantern hall", () => merge([...[0, 1, 2].flatMap((i) => [box(9 - i * 2, 4, 9 - i * 2, "@w", 0, 2 + i * 5, 0), cone((11 - i * 2) * 0.72, 1.6, "@b", 0, 4.8 + i * 5, 0, 0, PI / 4, 0, 4)]), ...[0, 1, 2, 3].map((k) => sph(0.4, "!#ff3a3a", Math.cos(k * PI / 2) * 5, 3.6, Math.sin(k * PI / 2) * 5))]));
def("temple", "building", "fixed", "jungle temple", () => merge([...steps(5, 16, 6, 2.4, ["#7a8a6a", "#6a7a5a"]), box(4, 4, 4, "#5a6a4a", 0, 14, 0), box(1.6, 2.4, 0.2, "#1a1a14", 0, 13.2, 2.05), box(16.2, 0.4, 2, "#4a8a3a", 0, 2.4, 6), sph(0.5, "!#3affb0", 0, 16.6, 0)]));
def("pyramid", "landmark", "fixed", "sun temple", () => merge([...steps(8, 34, 8, 3.2, ["#e8c888", "#d8b878"]), box(6, 4, 6, "#c8a868", 0, 27.6, 0), cone(1.2, 3, "!#ffd23a", 0, 31, 0, 0, PI / 4, 0, 4), box(8, 24, 0.4, "#c8a868", 0, 12, 13, -0.62)]));
// landmarks (each city's giant)
def("spire", "landmark", "wall", "sky spire", () => merge([box(20, 30, 20, "@g", 0, 15, 0), box(15, 30, 15, "@g", 0, 45, 0), box(10, 20, 10, "@g", 0, 70, 0), box(21, 1.2, 21, "@b", 0, 30, 0), box(16, 1.2, 16, "@b", 0, 60, 0), cyl(0.3, 1.2, 22, STEEL, 0, 91, 0, 0, 0, 0, 8), sph(1.0, "!#ff3a3a", 0, 102, 0), box(22, 4, 22, "@b", 0, 2, 0)]));
def("lighthouse", "landmark", "fixed", "lighthouse", () => merge([cyl(2.6, 4, 6, WHITE, 0, 3, 0, 0, 0, 0, 12), cyl(2.3, 2.6, 6, "#e82a2a", 0, 9, 0, 0, 0, 0, 12), cyl(2.0, 2.3, 6, WHITE, 0, 15, 0, 0, 0, 0, 12), cyl(1.7, 2.0, 6, "#e82a2a", 0, 21, 0, 0, 0, 0, 12), cyl(2.6, 2.6, 0.5, DARK, 0, 24.2, 0, 0, 0, 0, 12), cyl(1.6, 1.6, 2.6, "!#fff2a0", 0, 25.7, 0, 0, 0, 0, 12), cone(2.2, 2.2, "#e82a2a", 0, 28.1, 0, 0, 0, 0, 12), box(8, 3, 8, "#a8a8a0", 0, 1.5, 0)]));
def("ferris", "landmark", "bright", "ferris wheel", () => {
  const P: G[] = [tor(11, 0.35, "@a", 0, 13, 0, 0, 0, 0, 24), tor(11, 0.35, "@a", 0, 13, 1.6, 0, 0, 0, 24), cyl(0.8, 0.8, 2.4, "#f2d24a", 0, 13, 0.8, PI / 2, 0, 0, 8)];
  for (let k = 0; k < 12; k++) { const a = (k / 12) * PI * 2; P.push(box(0.2, 11, 0.2, "#f2f2ee", Math.cos(a) * 5.5, 13 + Math.sin(a) * 5.5, 0.8, 0, 0, a - PI / 2), box(1.6, 1.6, 1.6, k % 2 ? "@b" : "#ff5a8a", Math.cos(a) * 11, 13 + Math.sin(a) * 11 - 1.4, 0.8), box(1.0, 0.6, 1.65, "!#fff2c0", Math.cos(a) * 11, 13 + Math.sin(a) * 11 - 1.1, 0.8)); }
  P.push(box(0.8, 14, 0.8, "#c8ccd4", -4, 6.5, 3, 0, 0, -0.3), box(0.8, 14, 0.8, "#c8ccd4", 4, 6.5, 3, 0, 0, 0.3), box(0.8, 14, 0.8, "#c8ccd4", -4, 6.5, -1.4, 0, 0, -0.3), box(0.8, 14, 0.8, "#c8ccd4", 4, 6.5, -1.4, 0, 0, 0.3), box(12, 0.6, 6, "#8a8e98", 0, 0.3, 0.8));
  return merge(P);
});
def("bigtop", "landmark", "fixed", "circus tent", () => { const P: G[] = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * PI * 2; P.push(at(paint(new THREE.CylinderGeometry(10, 10, 7, 2, 1, true, a, PI / 6), k % 2 ? "#e82a3a" : WHITE), 0, 3.5, 0), at(paint(new THREE.ConeGeometry(10.6, 9, 2, 1, true, a, PI / 6), k % 2 ? WHITE : "#e82a3a"), 0, 11.5, 0)); } P.push(cyl(0.2, 0.2, 4, "#f2d24a", 0, 17, 0), box(1.6, 1.0, 0.05, "#e82a3a", 0.8, 18.4, 0), box(4, 5, 0.3, "#3a2a2a", 0, 2.5, 9.95)); return merge(P); });
def("palace", "landmark", "fixed", "ice palace", () => merge([box(20, 10, 16, "#cfe8f8", 0, 5, 0), ...[[-10, -8], [10, -8], [-10, 8], [10, 8]].flatMap(([x, z]) => [cyl(2.4, 2.6, 16, "#bfe0f6", x, 8, z, 0, 0, 0, 10), cone(3.0, 7, "#7ab8e8", x, 19.5, z, 0, 0, 0, 10)]), cyl(4, 4.4, 22, "#d8eefa", 0, 11, 0, 0, 0, 0, 12), cone(5, 10, "#5aa0e0", 0, 27, 0, 0, 0, 0, 12), sph(0.8, "!#bff4ff", 0, 32.5, 0), box(5, 7, 0.4, "!#9ad8ff", 0, 3.5, 8.05)]));
def("bigbarn", "landmark", "fixed", "great barn", () => merge([box(18, 10, 26, "#c83a2a", 0, 5, 0), roof(19, 8, 26.4, "#5a2a22", 0, 10, 0), box(7, 8, 0.3, WHITE, 0, 4, 13.1), box(6.4, 7.4, 0.35, "#a82a22", 0, 3.8, 13.2), box(2.4, 2.4, 0.3, WHITE, 0, 13, 13.25), cyl(0.15, 0.15, 3, DARK, 0, 19, 0), cone(0.4, 1.2, "!#ffd23a", 0.6, 20.2, 0, 0, 0, PI / 2, 4)]));
def("ziggurat", "landmark", "fixed", "temple of the canopy", () => merge([...steps(6, 30, 10, 3.6, ["#6a7a5a", "#7a8a6a"]), box(8, 7, 8, "#5a6a4a", 0, 25, 0), box(3, 4, 0.3, "#141410", 0, 23.6, 4.05), ...[[-12, 12], [12, 12]].map(([x, z]) => box(2.4, 6, 2.4, "#4a5a3a", x, 3, z)), sph(1.2, "!#3affb0", 0, 30, 0), box(10, 22, 0.4, "#5a6a4a", 0, 11, 15.2, -0.72)]));
def("ctower", "landmark", "fixed", "control tower", () => merge([cyl(2.4, 3.4, 34, "#d8dee6", 0, 17, 0, 0, 0, 0, 10), cyl(5.6, 4.2, 3, "#c8ced6", 0, 35.5, 0, 0, 0, 0, 10), cyl(5.8, 5.8, 3.6, GLASS, 0, 38.8, 0, 0, 0, 0, 10), cyl(6.2, 5.8, 1.2, "#c8ced6", 0, 41.2, 0, 0, 0, 0, 10), cyl(0.2, 0.2, 6, STEEL, 0, 44.8, 0), sph(0.6, "!#ff3a3a", 0, 48, 0), box(10, 4, 10, "#b8bec8", 0, 2, 0)]));
def("furnace", "landmark", "fixed", "blast furnace", () => merge([cyl(6, 7.5, 26, "#6a5a4e", 0, 13, 0, 0, 0, 0, 12), cyl(4, 6, 8, "#5a4a40", 0, 30, 0, 0, 0, 0, 12), cyl(1.4, 1.4, 12, "#7a6a5e", 0, 40, 0, 0, 0, 0, 8), cyl(1.6, 1.6, 0.6, "!#ff7a1a", 0, 46.2, 0, 0, 0, 0, 8), cyl(1.2, 1.2, 22, "#8a7a6a", 9, 11, 0, 0, 0, 0, 8), box(9, 1.4, 1.4, "#8a7a6a", 4.5, 22, 0), box(5, 4, 0.3, "!#ff8a2a", 0, 2.5, 7.4), box(16, 3, 16, "#4a4440", 0, 1.5, 0)]));
def("rocket", "landmark", "fixed", "moon rocket", () => merge([cyl(3, 3, 40, WHITE, 0, 24, 0, 0, 0, 0, 12), cone(3, 9, "#e82a2a", 0, 48.5, 0, 0, 0, 0, 12), ...[0, 1, 2, 3].map((k) => box(0.4, 8, 5, "#e82a2a", Math.cos(k * PI / 2) * 3.4, 6, Math.sin(k * PI / 2) * 3.4, 0, -k * PI / 2)), cyl(2.2, 3, 3, DARK, 0, 3, 0, 0, 0, 0, 12), box(2, 46, 2, "#8a929c", 8, 23, 0), box(6, 1, 1, "#8a929c", 5, 36, 0), box(16, 2, 16, "#6a6e78", 0, 1, 0), box(4, 0.6, 0.1, "!#7ad8ff", 0, 30, 3.02)]));
def("stadium", "landmark", "bright", "arena", () => { const P: G[] = [cyl(20, 22, 2, "#c8ccd4", 0, 1, 0, 0, 0, 0, 24), cyl(17, 17, 0.4, "#3aa84a", 0, 2.1, 0, 0, 0, 0, 24)]; for (let k = 0; k < 24; k++) { const a = (k / 24) * PI * 2; P.push(box(6.8, 9, 3, k % 2 ? "@a" : "@b", Math.cos(a) * 19, 5.5, Math.sin(a) * 19, -0.5, PI / 2 - a, 0)); } P.push(...[0, 1, 2, 3].map((k) => cyl(0.3, 0.3, 18, STEEL, Math.cos(k * PI / 2 + 0.78) * 23, 9, Math.sin(k * PI / 2 + 0.78) * 23)), ...[0, 1, 2, 3].map((k) => box(3, 2, 0.5, "!#fffbe8", Math.cos(k * PI / 2 + 0.78) * 23, 18.5, Math.sin(k * PI / 2 + 0.78) * 23, 0, -(k * PI / 2 + 0.78) + PI / 2))); return merge(P); });
// pickups and drops
def("coin", "pickup", "fixed", "coin", () => merge([cyl(0.46, 0.46, 0.12, "!#ffcf3a", 0, 0.75, 0, 0.75, 0, 0, 10), cyl(0.3, 0.3, 0.14, "!#fff2a8", 0, 0.75, 0, 0.75, 0, 0, 8)]));
def("cash", "pickup", "fixed", "coin stack", () => merge([...[0, 1, 2, 3, 4].map((i) => cyl(0.42, 0.42, 0.13, i % 2 ? "!#ffcf3a" : "!#f0b82a", (i % 2) * 0.05, 0.08 + i * 0.14, 0, 0, 0, 0, 12)), cyl(0.42, 0.42, 0.13, "!#ffcf3a", 0.7, 0.08, 0.2, 0, 0, 0, 12)]));
def("gem", "pickup", "fixed", "gem", () => merge([at(paint(new THREE.OctahedronGeometry(0.5, 0), "!#5af2ff"), 0, 0.9, 0, 0, 0, 0, 0.9, 1.3, 0.9)]));
def("heart", "pickup", "fixed", "life", () => merge([sph(0.32, "!#ff3a5a", -0.22, 1.05, 0, 1, 1, 0.7, 8), sph(0.32, "!#ff3a5a", 0.22, 1.05, 0, 1, 1, 0.7, 8), cone(0.5, 0.66, "!#ff3a5a", 0, 0.62, 0, PI, PI / 4, 0, 4)]));
def("bombcrate", "pickup", "fixed", "bomb crate", () => merge([box(1.0, 0.8, 1.0, "#5a6a3a", 0, 0.4, 0), box(1.04, 0.14, 1.04, "#3a4a2a", 0, 0.4, 0), sph(0.4, "#2a2a32", 0, 1.15, 0), cyl(0.06, 0.06, 0.3, "#c8a868", 0, 1.6, 0), sph(0.1, "!#ffb02a", 0, 1.78, 0)]));
def("ammo", "pickup", "fixed", "ammo crate", () => merge([box(1.1, 0.7, 0.8, "#3a5a8a", 0, 0.35, 0), box(1.12, 0.12, 0.82, "#2a3a5a", 0, 0.7, 0), box(0.5, 0.3, 0.04, "!#ffd23a", 0, 0.4, 0.41)]));
def("power", "pickup", "fixed", "power-up", () => merge([cyl(0.5, 0.5, 0.9, "@e", 0, 1.0, 0, 0, 0, 0, 8), sph(0.5, "@e", 0, 1.45, 0, 1, 0.6, 1, 8), sph(0.5, "@e", 0, 0.55, 0, 1, 0.6, 1, 8), tor(0.62, 0.07, "#ffffff", 0, 1.0, 0, PI / 2, 0, 0, 12)]));
def("meteor", "drop", "fixed", "meteor", () => merge([ico(1.0, "#4a3a3a", 0, 1.0, 0, 1, 0.9, 1.1, 1), ico(0.5, "!#ff7a1a", 0.5, 1.3, 0.4, 1, 1, 1, 0), ico(0.4, "!#ffb03a", -0.4, 0.8, -0.3, 1, 1, 1, 0)]));
def("gift", "drop", "bright", "sky crate", () => merge([box(1.4, 1.4, 1.4, "@a", 0, 0.7, 0), box(1.44, 1.44, 0.3, "@b", 0, 0.7, 0), box(0.3, 1.44, 1.44, "@b", 0, 0.7, 0), sph(0.3, "@b", -0.25, 1.5, 0, 1, 0.6, 1, 6), sph(0.3, "@b", 0.25, 1.5, 0, 1, 0.6, 1, 6)]));
def("rubble", "rubble", "fixed", "rubble", () => merge([box(1.0, 0.7, 0.9, "@a", 0, 0.35, 0, 0.2, 0.3, 0.1), box(0.6, 0.5, 0.7, "@a", 0.5, 0.25, 0.3, 0.4, 0.6, 0), box(0.5, 0.6, 0.5, "#8a8a92", -0.4, 0.3, -0.3, 0.1, 0.9, 0.3), box(0.3, 0.3, 0.3, GLASS, 0.1, 0.75, 0.1, 0.5, 0.2, 0)]));

export const MODELS = M;
export const modelIds = () => Object.keys(M);
