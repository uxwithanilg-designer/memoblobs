// Valet Vendetta: the models. Sixteen car bodies built from their side profiles (rounded, with wheel arches, a glass
// cabin with a painted roof, bumpers, grille, mirrors, head and tail lights and each body's own extras: a hood scoop
// and stripes, a taxi sign, a pickup bed, roof rails, a sliding door, a roll cage, a rear wing, chrome fins, a spare
// wheel, wood panels and a surfboard, a serving hatch with an awning, an EV light bar), split into the painted part
// and the trim so parked cars can be drawn in batches with their own paint. Rook and the guards on foot, the Crusher
// rides, the Crusher Watch patrol cars and the twelve boss machines.
import * as THREE from "three";
import { box, cyl, blob, cone, extrude, merge, place, paint, sphere, torus } from "./kit";
import { BOSSES, carOf, type Body, type BossKind } from "./data";

export interface CarGeo { paint: THREE.BufferGeometry; trim: THREE.BufferGeometry; wheels: [number, number, number][]; wr: number; head: [number, number, number][]; tail: [number, number, number][]; len: number; wid: number; hgt: number; roof: number }

interface Prof { hb: number; cab: [number, number, number, number]; wr: number; nose: number; tail: number; drop: number; clear: number }
const PROF: Record<Body, Prof> = {
  hatch: { hb: 0.86, cab: [-0.47, -0.4, 0.12, 0.3], wr: 0.31, nose: 0.18, tail: 0.06, drop: 0.08, clear: 0.22 },
  sedan: { hb: 0.86, cab: [-0.36, -0.22, 0.13, 0.3], wr: 0.32, nose: 0.16, tail: 0.1, drop: 0.08, clear: 0.22 },
  muscle: { hb: 0.8, cab: [-0.3, -0.16, 0.1, 0.27], wr: 0.35, nose: 0.1, tail: 0.08, drop: 0.04, clear: 0.2 },
  taxi: { hb: 0.88, cab: [-0.36, -0.22, 0.13, 0.3], wr: 0.32, nose: 0.16, tail: 0.1, drop: 0.08, clear: 0.22 },
  pickup: { hb: 1.0, cab: [-0.1, -0.06, 0.16, 0.3], wr: 0.38, nose: 0.1, tail: 0.02, drop: 0.04, clear: 0.32 },
  coupe: { hb: 0.76, cab: [-0.3, -0.1, 0.06, 0.27], wr: 0.33, nose: 0.2, tail: 0.12, drop: 0.1, clear: 0.18 },
  suv: { hb: 1.02, cab: [-0.48, -0.45, 0.2, 0.32], wr: 0.38, nose: 0.12, tail: 0.04, drop: 0.05, clear: 0.3 },
  van: { hb: 1.05, cab: [-0.5, -0.5, 0.32, 0.45], wr: 0.36, nose: 0.1, tail: 0.02, drop: 0.02, clear: 0.28 },
  buggy: { hb: 0.72, cab: [-0.2, -0.14, 0.14, 0.24], wr: 0.42, nose: 0.2, tail: 0.1, drop: 0.12, clear: 0.36 },
  retro: { hb: 0.86, cab: [-0.2, -0.08, 0.1, 0.22], wr: 0.34, nose: 0.08, tail: 0.04, drop: 0.03, clear: 0.2 },
  jeep: { hb: 1.06, cab: [-0.4, -0.38, 0.12, 0.16], wr: 0.42, nose: 0.06, tail: 0.02, drop: 0.03, clear: 0.38 },
  wagon: { hb: 0.86, cab: [-0.48, -0.46, 0.14, 0.3], wr: 0.32, nose: 0.14, tail: 0.04, drop: 0.07, clear: 0.22 },
  ev: { hb: 0.8, cab: [-0.42, -0.18, 0.18, 0.34], wr: 0.34, nose: 0.22, tail: 0.1, drop: 0.12, clear: 0.18 },
  food: { hb: 1.15, cab: [-0.5, -0.5, 0.3, 0.42], wr: 0.4, nose: 0.06, tail: 0.02, drop: 0.02, clear: 0.32 },
  limo: { hb: 0.86, cab: [-0.4, -0.32, 0.24, 0.32], wr: 0.33, nose: 0.12, tail: 0.08, drop: 0.06, clear: 0.2 },
  super: { hb: 0.66, cab: [-0.24, -0.04, 0.1, 0.3], wr: 0.35, nose: 0.3, tail: 0.14, drop: 0.2, clear: 0.14 },
};

const GLASS = "#18202E", TIRE = "#1A1A1E", RIM = "#B8BEC8", DARK = "#24242A", CHROME = "#D8DEE6";
const cache = new Map<string, CarGeo>();

/** a car's geometry in its own frame: x across, y up, z forward; the painted part is white (tinted per car) */
export function carGeo(id: Body, detail = 1): CarGeo {
  const key = `${id}-${detail}`, hit = cache.get(key); if (hit) return hit;
  const d = carOf(id), p = PROF[id], L = d.len, W = d.wid, H = d.hgt, hb = p.hb * (H > 2 ? 1 : 1), wr = p.wr;
  const fa = L / 2 - wr - (id === "super" ? 0.5 : 0.42), ra = -L / 2 + wr + (id === "limo" ? 0.6 : 0.45);
  const P: THREE.BufferGeometry[] = [], T: THREE.BufferGeometry[] = [];
  const side = (pts: [number, number][], w: number, c: string, bev = 0.06) => place(extrude(pts, w, c, bev, detail ? 2 : 1), 0, 0, 0, 0, -Math.PI / 2, 0);
  // the lower body: rear, deck, hood, nose and the sill with the two wheel arches
  const y0 = p.clear, ar = wr + 0.07, pts: [number, number][] = [];
  pts.push([-L / 2 + 0.06, y0 + 0.08], [-L / 2, hb - p.tail - 0.06], [-L / 2 + 0.12, hb - p.tail * 0.3], [L / 2 * p.cab[3] * 2 - 0.1 > 0 ? p.cab[3] * L : 0, hb], [L / 2 - 0.22, hb - p.drop], [L / 2, hb - p.drop - p.nose], [L / 2 - 0.04, y0 + 0.1]);
  const arch = (cx: number) => { for (let k = 0; k <= 8; k++) { const t = (k / 8) * Math.PI; pts.push([cx + Math.cos(t) * ar, wr + Math.sin(t) * ar * 0.92]); } };
  pts.push([fa + ar, y0]); arch(fa); pts.push([ra + ar, y0]); arch(ra); pts.push([-L / 2 + 0.2, y0]);
  if (id === "buggy") {
    // an open tub and a tube cage instead of a body
    P.push(side([[-L / 2 + 0.3, y0 + 0.1], [-L / 2 + 0.2, 0.62], [L / 2 - 0.5, 0.58], [L / 2, 0.42], [L / 2 - 0.1, y0 + 0.1]], W * 0.7, "#FFFFFF"));
    for (const sx of [-1, 1]) {
      T.push(cyl(0.05, 0.05, 1.1, 6, DARK, sx * W * 0.32, 1.05, -0.2, 0.35, 0, 0), cyl(0.05, 0.05, 1.0, 6, DARK, sx * W * 0.32, 1.0, 0.45, -0.55, 0, 0));
      T.push(cyl(0.05, 0.05, 1.3, 6, DARK, sx * W * 0.32, 0.8, -0.85, 0.1, 0, 0));
    }
    T.push(cyl(0.05, 0.05, W * 0.64, 6, DARK, 0, 1.52, 0.05, 0, 0, Math.PI / 2), cyl(0.05, 0.05, W * 0.64, 6, DARK, 0, 1.45, -0.55, 0, 0, Math.PI / 2));
    T.push(box(0.8, 0.5, 0.7, "#5A5A62", 0, 0.75, -L / 2 + 0.55), cyl(0.07, 0.07, 0.5, 6, CHROME, 0.25, 0.9, -L / 2 + 0.1, Math.PI / 2, 0, 0));
    T.push(box(W * 0.5, 0.06, 0.5, DARK, 0, 0.66, -0.05), box(0.36, 0.5, 0.08, DARK, 0.25, 0.9, -0.35), box(0.36, 0.5, 0.08, DARK, -0.25, 0.9, -0.35));
  } else {
    P.push(side(pts, W - 0.04, "#FFFFFF", 0.07));
    // the glass cabin, a painted roof on top of it
    const [rb, rr, fr, fb] = p.cab.map((q) => q * L) as [number, number, number, number];
    const top = H - 0.02;
    if (id === "jeep") {
      T.push(place(box(W * 0.86, 0.48, 0.06, GLASS), 0, hb + 0.26, fb - 0.04, -0.3, 0, 0), box(W * 0.9, 0.06, 0.08, DARK, 0, hb + 0.5, fb - 0.12));
      for (const sx of [-1, 1]) T.push(cyl(0.05, 0.05, 0.85, 6, DARK, sx * W * 0.42, hb + 0.42, rb * 0.6, 0, 0, 0));
      T.push(cyl(0.05, 0.05, W * 0.84, 6, DARK, 0, hb + 0.85, rb * 0.6, 0, 0, Math.PI / 2), box(W * 0.84, 0.3, 0.9, DARK, 0, hb + 0.18, rb * 0.6 + 0.4));
    } else {
      const roofC = id === "pickup" || id === "van" || id === "food" || id === "suv" ? 0 : 0.04;
      T.push(side([[rb, hb - 0.03], [rr, top - roofC], [(rr + fr) / 2, top], [fr, top - roofC], [fb, hb - 0.03]], W * 0.86, GLASS, 0.05));
      P.push(side([[rr + 0.02, top - 0.07], [rr + 0.01, top + 0.01], [(rr + fr) / 2, top + 0.03], [fr - 0.01, top + 0.01], [fr - 0.02, top - 0.07]], W * 0.88, "#FFFFFF", 0.04));
      // B pillar
      const bm = (rr + fr) / 2 + (fr - rr) * 0.05;
      T.push(box(W * 0.88, top - hb - 0.05, 0.1, DARK, 0, (top + hb) / 2, bm));
      if (id === "limo") { T.push(box(W * 0.88, top - hb - 0.05, 0.1, DARK, 0, (top + hb) / 2, bm - 1.1), box(W * 0.88, top - hb - 0.05, 0.1, DARK, 0, (top + hb) / 2, bm - 2.1)); }
      // mirrors
      for (const sx of [-1, 1]) T.push(box(0.16, 0.1, 0.18, DARK, sx * (W / 2 + 0.04), hb + 0.12, fb - 0.12));
    }
    // bumpers, grille, plate
    T.push(box(W - 0.06, 0.18, 0.16, id === "retro" ? CHROME : DARK, 0, y0 + 0.16, L / 2 - 0.02), box(W - 0.06, 0.18, 0.16, id === "retro" ? CHROME : DARK, 0, y0 + 0.16, -L / 2 + 0.02));
    T.push(box(W * 0.46, 0.14, 0.06, id === "ev" ? "#3A3A44" : "#0E0E12", 0, hb - p.drop - p.nose * 0.5 - 0.08, L / 2 + 0.01), box(0.36, 0.1, 0.03, "#E8E8E8", 0, y0 + 0.3, -L / 2 - 0.02));
  }
  // lights
  const hy = id === "buggy" ? 0.75 : hb - p.drop - p.nose * 0.35 - 0.04, ty = id === "buggy" ? 0.6 : hb - p.tail - 0.12;
  const head: [number, number, number][] = [[-(W / 2 - 0.3), hy, L / 2 - 0.02], [W / 2 - 0.3, hy, L / 2 - 0.02]];
  const tail: [number, number, number][] = [[-(W / 2 - 0.26), ty, -L / 2 + 0.02], [W / 2 - 0.26, ty, -L / 2 + 0.02]];
  // the body's own extras
  const [rb2, rr2, fr2] = p.cab.map((q) => q * L);
  switch (id) {
    case "muscle":
      P.push(box(0.5, 0.12, 0.7, "#FFFFFF", 0, hb + 0.04, L * 0.3));
      T.push(box(0.5, 0.05, 0.62, "#0E0E12", 0, hb + 0.1, L * 0.3 + 0.04));
      for (const sx of [-0.18, 0.18]) T.push(box(0.16, 0.01, L * 0.42, "#F2F2F2", sx, hb + 0.005, L * 0.26), box(0.16, 0.01, (fr2 - rr2) * 0.9, "#F2F2F2", sx, H + 0.01, (rr2 + fr2) / 2));
      T.push(box(W * 0.84, 0.06, 0.26, DARK, 0, hb + 0.08, -L / 2 + 0.14));
      break;
    case "taxi":
      T.push(box(0.8, 0.22, 0.36, "#FFE03A", 0, H + 0.12, (rr2 + fr2) / 2), box(0.66, 0.12, 0.38, "#1A1A1A", 0, H + 0.12, (rr2 + fr2) / 2));
      for (let k = 0; k < 8; k++) for (const sx of [-1, 1]) T.push(box(0.02, 0.1, 0.22, k % 2 ? "#1A1A1A" : "#F2F2F2", sx * (W / 2 + 0.005), hb - 0.2, -1.4 + k * 0.26));
      break;
    case "pickup":
      T.push(box(W - 0.3, 0.36, (rb2 + L / 2) - 0.35, "#141418", 0, hb - 0.14, (rb2 - L / 2) / 2 - 0.08));
      T.push(cyl(0.04, 0.04, W * 0.8, 6, DARK, 0, H + 0.08, (rr2 + fr2) / 2 - 0.1, 0, 0, Math.PI / 2));
      break;
    case "suv": case "wagon":
      for (const sx of [-1, 1]) T.push(box(0.06, 0.06, (fr2 - rr2) * 0.95, DARK, sx * W * 0.38, H + 0.05, (rr2 + fr2) / 2));
      if (id === "wagon") {
        for (const sx of [-1, 1]) T.push(box(0.02, hb - p.clear - 0.36, L * 0.62, "#8A5A32", sx * (W / 2 + 0.005), (hb + p.clear) / 2 + 0.02, -0.15));
        T.push(place(sphere(0.5, "#FFE8B0", 0, 0, 0, 0.55, 0.08, 4.2, 10), 0, H + 0.15, (rr2 + fr2) / 2), box(0.06, 0.02, 3.6, "#E85A3A", 0, H + 0.2, (rr2 + fr2) / 2));
      }
      break;
    case "van":
      for (const sx of [-1, 1]) T.push(box(0.02, H - p.clear - 0.5, 0.02, DARK, sx * (W / 2 + 0.005), (H + p.clear) / 2, -0.2));
      T.push(box(0.02, 0.5, L * 0.5, GLASS, -(W / 2 + 0.005), hb + 0.45, -0.5));
      break;
    case "food":
      T.push(box(0.03, 0.8, 2.2, "#FFF0C0", -(W / 2 + 0.01), hb + 0.55, -0.5), box(0.5, 0.05, 2.4, "#E8443A", -(W / 2 + 0.24), hb + 1.02, -0.5, 0, 0, -0.3));
      T.push(box(W * 0.8, 0.5, 1.6, "#FFD23A", 0, H + 0.25, -0.4), box(W * 0.82, 0.3, 1.5, "#E8443A", 0, H + 0.25, -0.4));
      break;
    case "super":
      T.push(box(W * 0.9, 0.05, 0.4, DARK, 0, hb + 0.38, -L / 2 + 0.25), box(0.06, 0.36, 0.2, DARK, -0.55, hb + 0.2, -L / 2 + 0.3), box(0.06, 0.36, 0.2, DARK, 0.55, hb + 0.2, -L / 2 + 0.3));
      for (const sx of [-1, 1]) T.push(box(0.04, 0.22, 0.7, "#0E0E12", sx * (W / 2 + 0.005), hb - 0.22, -0.3));
      break;
    case "retro":
      for (const sx of [-1, 1]) P.push(place(extrude([[0, 0], [0.9, 0], [0, 0.32]], 0.08, "#FFFFFF", 0.02, 1), sx * (W / 2 - 0.12), hb - 0.04, -L / 2 + 0.05, 0, -Math.PI / 2, 0));
      for (const sx of [-1, 1]) T.push(box(0.02, 0.05, L * 0.8, CHROME, sx * (W / 2 + 0.005), hb - 0.12, 0));
      break;
    case "jeep":
      T.push(cyl(0.36, 0.36, 0.22, 12, TIRE, 0, hb - 0.05, -L / 2 - 0.15, Math.PI / 2, 0, 0), cyl(0.2, 0.2, 0.24, 8, RIM, 0, hb - 0.05, -L / 2 - 0.15, Math.PI / 2, 0, 0));
      for (const sx of [-1, 1]) T.push(box(0.3, 0.06, 1.3, DARK, sx * (W / 2 + 0.05), wr + ar * 0.95, fa), box(0.3, 0.06, 1.3, DARK, sx * (W / 2 + 0.05), wr + ar * 0.95, ra));
      break;
    case "ev":
      T.push(box(W * 0.84, 0.04, 0.03, "#C8F2FF", 0, hy + 0.05, L / 2 + 0.01), box(W * 0.84, 0.04, 0.03, "#FF3A4A", 0, ty, -L / 2 - 0.01));
      break;
    case "coupe": case "sedan": case "hatch": case "limo":
      T.push(box(W * 0.6, 0.04, 0.12, DARK, 0, hb + 0.02 - p.tail * 0.3, -L / 2 + 0.1));
      break;
  }
  // the parked version gets its lights (dim) and wheels merged into the trim
  const roof = id === "buggy" ? 1.55 : id === "jeep" ? hb + 0.9 : H;
  const g: CarGeo = { paint: merge(P), trim: merge(T), wheels: [[-(W / 2 - 0.16), wr, fa], [W / 2 - 0.16, wr, fa], [-(W / 2 - 0.16), wr, ra], [W / 2 - 0.16, wr, ra]], wr, head, tail, len: L, wid: W, hgt: H, roof };
  cache.set(key, g);
  return g;
}
/** a wheel (tyre, rim, hub) with its axle along x, centred */
export function wheelGeo(r: number, w = 0.26, detail = 1, white = false): THREE.BufferGeometry {
  const seg = detail ? 16 : 10;
  const parts = [cyl(r, r, w, seg, TIRE, 0, 0, 0, 0, 0, Math.PI / 2), cyl(r * 0.62, r * 0.62, w + 0.02, seg, RIM, 0, 0, 0, 0, 0, Math.PI / 2), cyl(r * 0.2, r * 0.2, w + 0.05, 6, DARK, 0, 0, 0, 0, 0, Math.PI / 2)];
  if (detail) for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; parts.push(box(w + 0.03, 0.06, r * 0.5, "#8A9098", 0, Math.sin(a) * r * 0.32, Math.cos(a) * r * 0.32, a, 0, 0)); }
  if (white) parts.push(cyl(r * 0.8, r * 0.8, w + 0.01, seg, "#F2F2F2", 0, 0, 0, 0, 0, Math.PI / 2));
  return merge(parts);
}
/** the whole parked car as one geometry pair (paint, trim + wheels + dim lights), for batches */
export function parkedGeo(id: Body, detail: number): { paint: THREE.BufferGeometry; trim: THREE.BufferGeometry } {
  const key = `pk-${id}-${detail}`, hit = cache.get(key); if (hit) return { paint: hit.paint, trim: hit.trim };
  const g = carGeo(id, detail), parts = [g.trim.clone()];
  for (const [x, y, z] of g.wheels) parts.push(place(wheelGeo(g.wr, 0.26, 0, id === "retro"), x, y, z));
  for (const [x, y, z] of g.head) parts.push(box(0.34, 0.12, 0.04, "#C8C0A8", x, y, z + 0.02));
  for (const [x, y, z] of g.tail) parts.push(box(0.3, 0.1, 0.04, "#8A1A22", x, y, z - 0.02));
  const out = { paint: g.paint, trim: merge(parts), wheels: [], wr: g.wr, head: [], tail: [], len: g.len, wid: g.wid, hgt: g.hgt, roof: g.roof } as CarGeo;
  cache.set(key, out);
  return { paint: out.paint, trim: out.trim };
}

// ---------------------------------------------------------------- people on foot
export interface Person { group: THREE.Group; legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; body: THREE.Object3D; light?: THREE.Object3D }
/** Rook: red bomber jacket, dark jeans, white sneakers, a backwards cap and a key ring; guards: navy, helmet, torch */
export function person(kind: "rook" | "guard"): Person {
  const rook = kind === "rook", mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const g = new THREE.Group();
  const jacket = rook ? "#E8343A" : "#2A3450", pants = rook ? "#2A3048" : "#1A1E2A", skin = rook ? "#C88A5A" : "#E8B890", shoe = rook ? "#F2F2F2" : "#141414";
  const torso = new THREE.Mesh(merge([
    box(0.5, 0.56, 0.3, jacket, 0, 1.18, 0), box(0.52, 0.08, 0.32, rook ? "#F2F2F2" : "#C8A858", 0, 0.92, 0),
    box(0.2, 0.3, 0.02, rook ? "#1A1A22" : "#C8A858", 0, 1.2, 0.16), box(0.44, 0.14, 0.3, jacket, 0, 1.48, -0.01),
    sphere(0.2, skin, 0, 1.72, 0, 1, 1.08, 1, 10),
    rook ? merge([sphere(0.215, "#1A1A22", 0, 1.79, 0, 1, 0.7, 1, 10), box(0.24, 0.04, 0.22, "#1A1A22", 0, 1.78, -0.24)]) : merge([sphere(0.23, "#1A1E2A", 0, 1.8, 0, 1, 0.8, 1, 10), box(0.4, 0.04, 0.12, "#1A1E2A", 0, 1.76, 0.2)]),
    box(0.06, 0.05, 0.02, "#141414", -0.07, 1.74, 0.19), box(0.06, 0.05, 0.02, "#141414", 0.07, 1.74, 0.19),
  ]), mat);
  g.add(torso);
  const limb = (x: number, y: number, len: number, w: number, c: string, end: string) => {
    const o = new THREE.Object3D(); o.position.set(x, y, 0);
    o.add(new THREE.Mesh(merge([box(w, len, w, c, 0, -len / 2, 0), box(w * 1.05, 0.12, w * 1.5, end, 0, -len + 0.04, 0.04)]), mat));
    g.add(o); return o;
  };
  const legL = limb(-0.13, 0.9, 0.86, 0.18, pants, shoe), legR = limb(0.13, 0.9, 0.86, 0.18, pants, shoe);
  const armL = limb(-0.32, 1.42, 0.6, 0.14, jacket, skin), armR = limb(0.32, 1.42, 0.6, 0.14, jacket, skin);
  let light: THREE.Object3D | undefined;
  if (!rook) { armR.add(new THREE.Mesh(merge([cyl(0.05, 0.06, 0.26, 8, "#2A2A2A", 0, -0.62, 0.1, Math.PI / 2, 0, 0)]), mat)); light = armR; }
  else armR.add(new THREE.Mesh(merge([torus(0.05, 0.012, "#E8C048", 0, -0.66, 0.05, 0, 0, 0, 10), box(0.03, 0.08, 0.02, "#C8C8D0", 0, -0.74, 0.05)]), mat));
  return { group: g, legL, legR, armL, armR, body: torso, light };
}

// ---------------------------------------------------------------- boss machines
export interface BossModel { group: THREE.Group; spin: THREE.Object3D[]; swing: THREE.Object3D | null; core: THREE.Mesh; guns: THREE.Object3D[]; fly: boolean }
export function bossModel(kind: BossKind): BossModel {
  const B = BOSSES[kind], [c1, c2, c3] = B.col, L = B.len, W = B.wid;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.5 });
  const g = new THREE.Group(), parts: THREE.BufferGeometry[] = [], spin: THREE.Object3D[] = [], guns: THREE.Object3D[] = [];
  let swing: THREE.Object3D | null = null, fly = false;
  const wheels = (n: number, r: number, inset = 0.1) => { for (let k = 0; k < n; k++) for (const sx of [-1, 1]) { const z = -L / 2 + r + 0.3 + (k * (L - 2 * r - 0.6)) / Math.max(1, n - 1); parts.push(place(wheelGeo(r, 0.5, 1), sx * (W / 2 - inset), r, z)); } };
  const gun = (x: number, y: number, z: number) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.add(new THREE.Mesh(merge([cyl(0.35, 0.4, 0.3, 10, c2, 0, 0, 0), box(0.16, 0.16, 1.2, "#2A2A2A", -0.12, 0.12, 0.6), box(0.16, 0.16, 1.2, "#2A2A2A", 0.12, 0.12, 0.6)]), mat)); g.add(o); guns.push(o); };
  switch (kind) {
    case "heli": {
      fly = true;
      parts.push(sphere(1.4, c1, 0, 0, 0.6, 1, 0.9, 1.6, 14), box(0.5, 0.5, 4.5, c1, 0, 0.2, -3.2), box(0.1, 1.4, 0.8, c1, 0, 0.8, -5.2), sphere(1.0, "#3AE8FF", 0, 0.2, 1.6, 0.9, 0.7, 0.8, 10));
      parts.push(box(0.12, 0.12, 3, "#2A2A2A", -1.1, -1.3, 0.4), box(0.12, 0.12, 3, "#2A2A2A", 1.1, -1.3, 0.4), box(3.4, 0.25, 0.8, c1, 0, -0.3, 0.2));
      const rot = new THREE.Object3D(); rot.position.set(0, 1.45, 0.4); rot.add(new THREE.Mesh(merge([box(8.6, 0.06, 0.4, "#2A2A2A"), box(0.4, 0.06, 8.6, "#2A2A2A"), cyl(0.25, 0.25, 0.4, 8, "#3A3A3A")]), mat)); g.add(rot); spin.push(rot);
      const tr = new THREE.Object3D(); tr.position.set(0.12, 1, -5.2); tr.add(new THREE.Mesh(merge([box(0.05, 1.8, 0.2, "#2A2A2A")]), mat)); g.add(tr); spin.push(tr);
      gun(-1.6, -0.5, 0.6); gun(1.6, -0.5, 0.6);
      break;
    }
    default: {
      const hb = kind === "monster" ? 2.1 : kind === "bus" || kind === "loco" || kind === "crusher" ? 2.6 : 1.5;
      const clear = kind === "monster" ? 1.6 : 0.5;
      if (kind === "loco" || kind === "crusher" || kind === "plow" || kind === "tug") {
        // tank tracks
        for (const sx of [-1, 1]) parts.push(box(0.9, 1.1, L * 0.92, "#2A2A2E", sx * (W / 2 - 0.45), 0.55, 0), box(0.94, 0.2, L * 0.94, "#4A4A52", sx * (W / 2 - 0.45), 1.12, 0));
      } else wheels(kind === "bus" || kind === "limo" ? 3 : 2, kind === "monster" ? 1.25 : 0.62, kind === "monster" ? -0.3 : 0.15);
      parts.push(extrudeBody(L, W, clear, hb, c1));
      parts.push(box(W * 0.98, 0.12, L * 0.98, c3, 0, hb - 0.05, 0));
      if (kind === "limo") { parts.push(box(W * 0.84, 0.6, L * 0.6, "#101018", 0, hb + 0.3, -0.4)); gun(0, hb + 0.65, 1.2); gun(0, hb + 0.65, -2.4); for (const sx of [-1, 1]) parts.push(box(0.04, 0.12, L * 0.9, c3, sx * (W / 2 + 0.01), hb - 0.4, 0)); }
      if (kind === "mower") { const bl = new THREE.Object3D(); bl.position.set(0, 0.5, L / 2 + 0.6); bl.add(new THREE.Mesh(merge([box(W * 1.1, 0.08, 0.5, "#C8C8D0"), cyl(0.3, 0.3, W * 1.05, 10, c2, 0, 0, 0, 0, 0, Math.PI / 2)]), mat)); g.add(bl); spin.push(bl); parts.push(box(1.4, 1.0, 1.6, c2, 0, hb + 0.5, -0.6)); gun(0, hb + 1.1, -0.6); }
      if (kind === "dragon") {
        parts.push(box(1.6, 1.4, 1.8, c1, 0, hb + 0.7, L / 2 - 0.2), box(1.4, 0.3, 1.4, c2, 0, hb + 0.2, L / 2 + 0.6), cone(0.25, 0.8, 6, c2, -0.5, hb + 1.6, L / 2 - 0.4, -0.5, 0, 0), cone(0.25, 0.8, 6, c2, 0.5, hb + 1.6, L / 2 - 0.4, -0.5, 0, 0));
        parts.push(sphere(0.18, "#FFE03A", -0.45, hb + 1.0, L / 2 + 0.72, 1, 1, 1, 8), sphere(0.18, "#FFE03A", 0.45, hb + 1.0, L / 2 + 0.72, 1, 1, 1, 8));
        for (let k = 0; k < 5; k++) parts.push(cone(0.3, 0.7, 4, c2, 0, hb + 0.35, L / 2 - 1.8 - k * 1.3, 0, 0, 0));
        gun(0, hb + 1.5, L / 2 - 0.2);
      }
      if (kind === "tow") {
        parts.push(box(W * 0.9, 1.2, 2, c2, 0, hb + 0.6, L / 2 - 1.2), box(0.5, 0.5, 3.5, c1, 0, hb + 1.2, -1.2, 0.5, 0, 0));
        const arm = new THREE.Object3D(); arm.position.set(0, hb + 2.4, -2.8);
        arm.add(new THREE.Mesh(merge([cyl(0.05, 0.05, 3, 4, "#1A1A1A", 0, -1.5, 0), torus(0.5, 0.14, "#5A5A62", 0, -3.2, 0, 0, 0, 0, 10), sphere(0.5, "#3A3A42", 0, -3.4, 0, 1, 1, 1, 10)]), mat)); g.add(arm); swing = arm;
        gun(0, hb + 1.3, L / 2 - 1.2);
      }
      if (kind === "monster") { parts.push(box(W * 0.8, 1.1, L * 0.45, c1, 0, hb + 0.55, -0.2), box(W * 0.7, 0.8, 0.06, "#18202E", 0, hb + 0.6, L * 0.03 + 0.02)); for (let k = 0; k < 4; k++) parts.push(cyl(0.12, 0.12, 0.8, 6, "#F2F2F2", -0.9 + k * 0.6, hb + 1.3, -L * 0.2)); gun(0, hb + 1.5, -1.2); }
      if (kind === "plow") { parts.push(place(extrude([[0, 0], [1.6, 0.4], [1.6, 1.8], [0, 1.4]], W * 1.25, c2, 0.05, 1), 0, 0.1, L / 2 - 0.2, 0, -Math.PI / 2, 0), box(W * 0.8, 1.4, 2.2, c1, 0, hb + 0.7, 0.4)); gun(0, hb + 1.6, -1.4); gun(0, hb + 1.6, 0.6); }
      if (kind === "bus") { parts.push(box(W, 1.4, L * 0.98, c1, 0, hb + 0.7, 0)); for (let k = 0; k < 7; k++) for (const sx of [-1, 1]) parts.push(box(0.03, 0.7, 0.9, "#18202E", sx * (W / 2 + 0.01), hb + 0.75, -L / 2 + 1 + k * 1.2)); for (let k = 0; k < 9; k++) parts.push(cone(0.14, 0.4, 4, "#F2F2F2", -1.1 + k * 0.28, hb - 0.1, L / 2 + 0.05, Math.PI / 2 * (k % 2 ? 1 : -1) * 0, 0, 0)); gun(0, hb + 1.6, 2); gun(0, hb + 1.6, -2.5); }
      if (kind === "loco") { parts.push(cyl(1.1, 1.1, L * 0.6, 14, c1, 0, hb + 0.5, 0.8, Math.PI / 2, 0, 0), box(W * 0.9, 2, 2.4, c1, 0, hb + 1, -L / 2 + 1.4), cyl(0.4, 0.55, 1.4, 10, "#1A1A1A", 0, hb + 1.9, L / 2 - 1.4), cone(0.9, 1, 4, c2, 0, 0.8, L / 2 + 0.3, Math.PI / 2, Math.PI / 4, 0)); gun(0, hb + 2.1, -L / 2 + 1.4); }
      if (kind === "tug") { parts.push(box(W * 0.6, 1.2, 1.6, c3, 0, hb + 0.6, -1.4), box(W * 1.1, 0.5, 1, c2, 0, 0.7, L / 2 + 0.2)); gun(0, hb + 1.3, -1.4); gun(-1.2, hb + 0.4, 1.4); gun(1.2, hb + 0.4, 1.4); }
      if (kind === "vault") { parts.push(box(W * 0.94, 2, L * 0.6, c1, 0, hb + 1, -0.8)); for (const sx of [-1, 1]) parts.push(cyl(0.6, 0.6, 0.15, 14, c2, sx * (W / 2 + 0.05), hb + 1, -0.8, 0, 0, Math.PI / 2)); gun(-0.8, hb + 2.2, -0.2); gun(0.8, hb + 2.2, -1.6); }
      if (kind === "crusher") {
        parts.push(box(W * 0.9, 2.2, L * 0.55, c1, 0, hb + 1.1, -1.2), cyl(0.5, 0.6, 2, 10, "#2A2A2A", -1, hb + 3, -2.6), cyl(0.5, 0.6, 2, 10, "#2A2A2A", 1, hb + 3, -2.6));
        const jaw = new THREE.Object3D(); jaw.position.set(0, hb, L / 2 - 1); jaw.add(new THREE.Mesh(merge([box(W * 1.1, 0.5, 1.8, "#5A5A62", 0, 1.2, 1), box(W * 1.1, 0.5, 1.8, "#5A5A62", 0, -0.6, 1)].concat(Array.from({ length: 6 }, (_, k) => cone(0.18, 0.5, 4, "#C8C8D0", -1.8 + k * 0.72, 0.85, 1.6, Math.PI, 0, 0)))), mat)); g.add(jaw); swing = jaw;
        gun(-1.4, hb + 2.4, 0); gun(1.4, hb + 2.4, 0); gun(0, hb + 2.4, -2);
      }
      parts.push(box(0.5, 0.25, 0.1, "#FFF8E0", -W / 2 + 0.5, hb - 0.35, L / 2 + 0.02), box(0.5, 0.25, 0.1, "#FFF8E0", W / 2 - 0.5, hb - 0.35, L / 2 + 0.02));
      break;
    }
  }
  g.add(new THREE.Mesh(merge(parts), mat));
  // the glowing weak spot: the engine core at the back
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshBasicMaterial({ color: "#FFE03A" }));
  core.position.set(0, kind === "heli" ? 0.2 : (kind === "monster" ? 2.6 : 2.1), kind === "heli" ? -2 : -L / 2 - 0.1);
  g.add(core);
  return { group: g, spin, swing, core, guns, fly };
}
function extrudeBody(L: number, W: number, y0: number, hb: number, c: string) {
  return place(extrude([[-L / 2, y0], [-L / 2, hb - 0.2], [-L / 2 + 0.3, hb], [L / 2 - 0.4, hb], [L / 2, hb - 0.4], [L / 2, y0]], W, c, 0.12, 2), 0, 0, 0, 0, -Math.PI / 2, 0);
}

// ---------------------------------------------------------------- extras for the Crusher rides and patrols
/** spikes on the bumper and a roof gun for the Crusher rides; a light bar and a searchlight for the Crusher Watch */
export function rideExtras(kind: "gang" | "watch", g: CarGeo): THREE.BufferGeometry {
  const L = g.len, W = g.wid, H = g.roof;
  if (kind === "gang") {
    const parts: THREE.BufferGeometry[] = [box(W * 1.02, 0.28, 0.26, "#2A2A2E", 0, 0.5, L / 2 + 0.12)];
    for (let k = 0; k < 5; k++) parts.push(cone(0.08, 0.32, 4, "#C8C8D0", -W * 0.4 + k * W * 0.2, 0.5, L / 2 + 0.38, Math.PI / 2, 0, 0));
    parts.push(cyl(0.22, 0.26, 0.2, 8, "#3A3A42", 0, H + 0.1, -0.2), box(0.1, 0.1, 0.8, "#1A1A1A", 0, H + 0.2, 0.2), box(W * 0.9, 0.02, 0.3, "#FF3A1A", 0, H + 0.005, (L * 0.1)));
    return merge(parts);
  }
  return merge([box(W * 0.7, 0.14, 0.3, "#2A2A2A", 0, H + 0.08, 0.1), box(W * 0.3, 0.12, 0.26, "#FFB03A", -W * 0.2, H + 0.16, 0.1), box(W * 0.3, 0.12, 0.26, "#FFB03A", W * 0.2, H + 0.16, 0.1), cyl(0.16, 0.2, 0.3, 10, "#D8D8E0", 0, H + 0.32, 0.5, Math.PI / 2, 0, 0), box(W * 1.01, 0.3, L * 0.5, "#1A1A22", 0, 0.75, 0)]);
}
export { paint, blob };
