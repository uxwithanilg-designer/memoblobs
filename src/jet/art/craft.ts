// Every machine in Jetstorm Squadron, built from smooth parts: the squadron's eight jets (lathed fuselages, extruded
// wings, canted fins, glass canopies, intakes, nozzles, roundels and the missiles under the wings), the Black Talon
// Armada's fighters, bombers, gunship helicopters, airships, gunboats, destroyers, AA guns, missile launchers, radars
// and depots, its bosses (a carrier, a battleship, a flying fortress, a titan airship), and on our side the cargo
// transport, the airbase and the wingmen. Each model is one merged geometry (nose along +z, up +y); rotors, flames
// and boss parts are their own pieces so they can move or be shot off.
import * as THREE from "three";
import { at, box, cap, cone, cyl, lathe, merge, paint, plate, rbox, sph, tor, type G } from "./kit";

export interface JetSpec { id: string; name: string; tagline: string; price: number; body: string; accent: string; trim: string; wing: "delta" | "swept" | "canard" | "forward" | "cranked"; tails: "twin" | "single" | "v"; len: number; span: number; speed: number; armor: number; agility: number }
export const JETS: JetSpec[] = [
  { id: "kestrel", name: "Kestrel", tagline: "Quick, light and forgiving — every ace starts here", price: 0, body: "#B8C0CC", accent: "#2AA8E0", trim: "#2A3040", wing: "swept", tails: "twin", len: 14, span: 10, speed: 1, armor: 1, agility: 1 },
  { id: "stormcrow", name: "Stormcrow", tagline: "A dark interceptor with a long reach", price: 4000, body: "#3A4048", accent: "#E8C040", trim: "#14161C", wing: "delta", tails: "single", len: 15, span: 10, speed: 1.08, armor: 1.05, agility: 1 },
  { id: "nightjar", name: "Nightjar", tagline: "Canard wings: turns tighter than anything", price: 9000, body: "#5A6478", accent: "#FF5A5A", trim: "#1E222E", wing: "canard", tails: "single", len: 14.5, span: 9.5, speed: 1.05, armor: 1.05, agility: 1.18 },
  { id: "peregrine", name: "Peregrine", tagline: "Built for speed — the boost lasts longer", price: 16000, body: "#E8ECF0", accent: "#E85A2A", trim: "#2A2E38", wing: "cranked", tails: "twin", len: 16, span: 10.5, speed: 1.18, armor: 1.05, agility: 1.05 },
  { id: "wyvern", name: "Wyvern", tagline: "Forward-swept wings and twin heavy cannons", price: 26000, body: "#2E5A4A", accent: "#9AE85A", trim: "#14241E", wing: "forward", tails: "v", len: 16, span: 11, speed: 1.1, armor: 1.2, agility: 1.1 },
  { id: "sabrewing", name: "Sabrewing", tagline: "A heavy striker that shrugs off flak", price: 40000, body: "#6A5A4A", accent: "#E8A040", trim: "#2A221C", wing: "swept", tails: "twin", len: 18, span: 13, speed: 1.08, armor: 1.45, agility: 1 },
  { id: "halcyon", name: "Halcyon", tagline: "A stealth ghost — enemy missiles struggle to lock", price: 60000, body: "#2A2E3A", accent: "#5AE8E0", trim: "#0E1016", wing: "delta", tails: "v", len: 17, span: 12, speed: 1.15, armor: 1.3, agility: 1.15 },
  { id: "valkyrie", name: "Valkyrie", tagline: "The squadron's legend: fastest, toughest, deadliest", price: 90000, body: "#E8E4DA", accent: "#E8B830", trim: "#3A2A1A", wing: "cranked", tails: "twin", len: 18, span: 12.5, speed: 1.25, armor: 1.6, agility: 1.2 },
];
export const jetOf = (id: string) => JETS.find((j) => j.id === id) ?? JETS[0];

const GLASS = "#1A2A44", METAL = "#5A606A", DARK = "#23262E", WHITE = "#F2F2EE", RED = "#D83A3A";

function roundel(x: number, y: number, z: number, r: number, c1: string, c2: string, out: G[], under = false) {
  const t = under ? -1 : 1;
  out.push(cyl(r, r, 0.02, WHITE, x, y + 0.075 * t, z, 0, 0, 0, 18), cyl(r * 0.7, r * 0.7, 0.025, c1, x, y + 0.08 * t, z, 0, 0, 0, 18), cyl(r * 0.32, r * 0.32, 0.03, c2, x, y + 0.085 * t, z, 0, 0, 0, 14));
}
function missileGeo(c: string, tip: string): G {
  return merge([cap(0.12, 2.4, c, 0, 0, 0, Math.PI / 2), cone(0.12, 0.4, tip, 0, 0, 1.45, Math.PI / 2), plate([[0, -1.1], [0.3, -1.3], [0.3, -0.9], [0, -0.7]], 0.03, c, 0, 0, 0), plate([[0, -1.1], [-0.3, -1.3], [-0.3, -0.9], [0, -0.7]], 0.03, c, 0, 0, 0)]);
}

/** a jet of the squadron (also the Armada's fighters, in their colours) */
export function jetGeo(s: JetSpec, missiles = true): G {
  const L = s.len, S = s.span / 2, parts: G[] = [];
  // the fuselage: a lathed body turned to point along +z, flattened a little
  const fus = lathe([[0.001, 0], [0.62, 0.15], [0.78, 1.2], [0.9, L * 0.3], [0.88, L * 0.55], [0.72, L * 0.72], [0.48, L * 0.84], [0.2, L * 0.95], [0.001, L]], s.body, 0, 0, 0, 20);
  fus.rotateX(Math.PI / 2); fus.scale(1.05, 0.82, 1); fus.translate(0, 0, -L / 2);
  parts.push(fus);
  // nose tip, radar line, canopy, cockpit frame
  parts.push(cone(0.2, L * 0.08, s.trim, 0, 0, L / 2 - L * 0.04, Math.PI / 2, 0, 0, 14));
  parts.push(sph(0.5, GLASS, 0, 0.55, L * 0.22, 0.85, 0.7, 2.6, 18), box(0.08, 0.1, 0.5, s.trim, 0, 0.95, L * 0.15));
  // intakes and the spine
  for (const k of [-1, 1]) parts.push(rbox(0.5, 0.75, L * 0.22, 0.12, s.trim, k * 0.98, -0.12, L * 0.06), box(0.42, 0.62, 0.05, DARK, k * 0.98, -0.12, L * 0.17));
  parts.push(rbox(0.7, 0.45, L * 0.45, 0.2, s.body, 0, 0.55, -L * 0.08));
  // wings by type (outlines in x, z; mirrored)
  const wing: [number, number][] =
    s.wing === "delta" ? [[0.7, L * 0.12], [S, -L * 0.28], [S, -L * 0.36], [0.7, -L * 0.36]] :
    s.wing === "forward" ? [[0.7, L * 0.02], [S, L * 0.1], [S, -L * 0.02], [0.7, -L * 0.26]] :
    s.wing === "cranked" ? [[0.7, L * 0.15], [S * 0.5, -L * 0.08], [S, -L * 0.2], [S, -L * 0.28], [0.7, -L * 0.3]] :
    [[0.7, L * 0.05], [S, -L * 0.22], [S, -L * 0.3], [0.7, -L * 0.25]];
  for (const k of [-1, 1]) {
    parts.push(plate(wing.map(([x, z]) => [k * x, z]), 0.16, s.body, 0, -0.08, 0));
    // an accent stripe along the leading edge, a roundel, a missile under each wing
    parts.push(plate([[k * 0.8, wing[0][1] - 0.1], [k * S * 0.98, wing[1][1] - 0.15], [k * S * 0.98, wing[1][1] - 0.9], [k * 0.8, wing[0][1] - 0.9]], 0.05, s.accent, 0, 0.02, 0));
    roundel(k * S * 0.62, -0.08, -L * 0.16, 0.6, s.accent, s.trim, parts);
    if (missiles) { const m = missileGeo(WHITE, RED); at(m, k * S * 0.55, -0.45, -L * 0.1); parts.push(m, box(0.06, 0.3, 0.6, s.trim, k * S * 0.55, -0.27, -L * 0.1)); }
  }
  if (s.wing === "canard") for (const k of [-1, 1]) parts.push(plate([[k * 0.6, L * 0.3], [k * 2.2, L * 0.2], [k * 2.2, L * 0.14], [k * 0.6, L * 0.16]], 0.1, s.body, 0, 0.1, 0));
  // tailplanes
  for (const k of [-1, 1]) parts.push(plate([[k * 0.6, -L * 0.34], [k * S * 0.55, -L * 0.46], [k * S * 0.55, -L * 0.5], [k * 0.6, -L * 0.5]], 0.1, s.body, 0, 0, 0));
  // fins: twin canted, single, or a V
  const fin: [number, number][] = [[0, -L * 0.28], [0, -L * 0.5], [2.4, -L * 0.5], [2.4, -L * 0.42]];
  const fins = s.tails === "single" ? [[0, 0]] : s.tails === "twin" ? [[-0.75, -0.22], [0.75, 0.22]] : [[-0.5, -0.65], [0.5, 0.65]];
  for (const [x, cant] of fins) {
    const f = plate(fin, 0.12, s.body, 0, 0, 0);
    f.rotateZ(Math.PI / 2 - cant); f.translate(x, 0.4, 0);
    parts.push(f);
    const st = plate([[0, -L * 0.44], [0, -L * 0.5], [1.0, -L * 0.5], [1.0, -L * 0.47]], 0.13, s.accent, 0, 0, 0);
    st.rotateZ(Math.PI / 2 - cant); st.translate(x * 1.3, 0.4 + 1.3, 0);
    parts.push(st);
  }
  // the engine nozzle
  parts.push(cyl(0.62, 0.55, 1.0, METAL, 0, 0, -L / 2 - 0.2, Math.PI / 2, 0, 0, 18), cyl(0.45, 0.45, 0.05, "#FF8A3A", 0, 0, -L / 2 - 0.72, Math.PI / 2, 0, 0, 16));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; parts.push(box(0.12, 0.05, 0.7, DARK, Math.cos(a) * 0.6, Math.sin(a) * 0.6, -L / 2 - 0.3)); }
  // lights at the wing tips
  parts.push(sph(0.12, "#FF3A3A", -S, -0.05, -L * 0.28), sph(0.12, "#3AFF6A", S, -0.05, -L * 0.28));
  return merge(parts);
}
/** the afterburner flame (scaled along z by the throttle), pointing back */
export function flameGeo(): G { return merge([cone(0.5, 3.2, "#FFB050", 0, 0, -1.6, -Math.PI / 2, 0, 0, 14), cone(0.3, 2.0, "#FFF0C0", 0, 0, -1.0, -Math.PI / 2, 0, 0, 12)]); }
export const missileModel = () => missileGeo(WHITE, RED);
export const enemyMissileModel = () => missileGeo("#3A3A42", "#FF8A2A");
export function bombGeo(): G { return merge([cap(0.28, 1.4, "#4A5A3A", 0, 0, 0, Math.PI / 2), cone(0.28, 0.5, "#4A5A3A", 0, 0, 0.95, Math.PI / 2), plate([[0, -0.8], [0.4, -1.1], [0.4, -0.7], [0, -0.5]], 0.03, "#3A4A2A", 0, 0, 0), plate([[0, -0.8], [-0.4, -1.1], [-0.4, -0.7], [0, -0.5]], 0.03, "#3A4A2A", 0, 0, 0), tor(0.28, 0.04, "#E8C040", 0, 0, 0.3, 0, 0, 0)]); }

// ---------------------------------------------------------------- the Black Talon Armada
export const ARMADA = { body: "#3A3E46", accent: "#D83A3A", trim: "#16181E" };
export function enemyFighterGeo(v: number): G {
  const spec: JetSpec = { ...JETS[0], body: v === 1 ? "#4A4A3A" : v === 2 ? "#5A3A3A" : ARMADA.body, accent: ARMADA.accent, trim: ARMADA.trim, wing: v === 1 ? "delta" : v === 2 ? "forward" : "canard", tails: v === 1 ? "single" : "twin", len: 13.5, span: 9.5 };
  const g = jetGeo(spec, false);
  // the Armada's mark: a talon (three red claws) on each wing
  const parts = [g];
  for (const k of [-1, 1]) for (let c = 0; c < 3; c++) parts.push(at(box(0.18, 0.04, 1.2, ARMADA.accent), k * (2.6 + c * 0.35), 0.03, -2.0, 0, k * 0.4, 0));
  return merge(parts);
}
export function bomberGeo(): G {
  const L = 30, parts: G[] = [];
  const fus = lathe([[0.001, 0], [1.4, 0.5], [1.9, 4], [2.0, 18], [1.6, 25], [0.9, 28.5], [0.001, 30]], "#4A5240", 0, 0, 0, 22);
  fus.rotateX(Math.PI / 2); fus.translate(0, 0, -L / 2); parts.push(fus);
  parts.push(sph(1.3, GLASS, 0, 0.9, L / 2 - 4, 0.9, 0.6, 1.6, 16));
  for (const k of [-1, 1]) {
    parts.push(plate([[k * 1.6, 4], [k * 22, -6], [k * 22, -9], [k * 1.6, -5]], 0.6, "#4A5240", 0, -0.3, 0));
    for (const e of [6.5, 13]) parts.push(cyl(0.9, 1.0, 5, "#2E3428", k * e, -0.9, -1.5 - e * 0.3, Math.PI / 2, 0, 0, 14), cyl(0.6, 0.6, 0.1, "#FF8A3A", k * e, -0.9, -4 - e * 0.3, Math.PI / 2, 0, 0, 12));
    parts.push(plate([[k * 1, -10], [k * 8, -14.5], [k * 8, -15.5], [k * 1, -14]], 0.3, "#4A5240", 0, 0.6, 0));
    for (let c = 0; c < 3; c++) parts.push(at(box(0.5, 0.06, 3, ARMADA.accent), k * (12 + c * 1.0), 0.1, -4, 0, k * 0.4, 0));
  }
  const fin = plate([[0, -9], [0, -15], [6.5, -15], [6.5, -12]], 0.3, "#4A5240", 0, 0, 0); fin.rotateZ(Math.PI / 2); fin.translate(0, 1.5, 0); parts.push(fin);
  parts.push(sph(0.8, GLASS, 0, 2.0, -2, 1, 0.8, 1), sph(0.8, GLASS, 0, -1.6, 4, 1, 0.8, 1), cyl(0.07, 0.07, 1.6, DARK, 0.2, 2.3, -1.2, Math.PI / 2 - 0.3), cyl(0.07, 0.07, 1.6, DARK, -0.2, 2.3, -1.2, Math.PI / 2 - 0.3));
  return merge(parts);
}
export function heliGeo(): G {
  const parts: G[] = [rbox(2.2, 2.4, 7, 1.0, "#3E4A36", 0, 0, 1), sph(1.15, GLASS, 0, 0.3, 4.2, 0.95, 0.9, 1.1, 16), cap(0.5, 7, "#3E4A36", 0, 0.3, -5, Math.PI / 2)];
  parts.push(plate([[0, -8.2], [0, -9.4], [1.6, -9.6], [1.6, -8.6]], 0.15, "#3E4A36", 0, 0, 0)); const f = parts[parts.length - 1]; f.rotateZ(Math.PI / 2); f.translate(0, 0.7, 0);
  for (const k of [-1, 1]) {
    parts.push(plate([[k * 1, 1.6], [k * 3.2, 1.2], [k * 3.2, 0.2], [k * 1, 0.2]], 0.15, "#3E4A36", 0, -0.2, 0));
    parts.push(cyl(0.35, 0.35, 1.8, DARK, k * 2.6, -0.55, 0.9, Math.PI / 2, 0, 0, 10), box(0.15, 0.15, 3.6, DARK, k * 0.9, -1.7, 0.8), box(0.1, 0.6, 0.1, DARK, k * 0.9, -1.3, 2), box(0.1, 0.6, 0.1, DARK, k * 0.9, -1.3, -0.4));
    for (let c = 0; c < 3; c++) parts.push(at(box(0.15, 0.04, 0.8, ARMADA.accent), k * (1.3 + c * 0.3), 0.75, -0.5, 0, k * 0.4, 0));
  }
  parts.push(cyl(0.3, 0.4, 0.9, DARK, 0, 1.5, 0.6, 0, 0, 0, 12), cyl(0.12, 0.12, 1.4, DARK, 0, -1.1, 4.6, Math.PI / 2, 0, 0, 8));
  return merge(parts);
}
export function rotorGeo(r: number): G { const p: G[] = [cyl(0.25, 0.25, 0.3, DARK, 0, 0, 0, 0, 0, 0, 10)]; for (let k = 0; k < 2; k++) p.push(at(box(0.5, 0.06, r * 2, "#2A2E2A"), 0, 0, 0, 0, (k / 2) * Math.PI, 0)); return merge(p); }
export function airshipGeo(scale: number, titan = false): G {
  const R = 9 * scale, L = R * 5, parts: G[] = [];
  const env = sph(R, titan ? "#5A5048" : "#8A8270", 0, 0, 0, 1, 1, 2.5, 28); parts.push(env);
  for (let k = -3; k <= 3; k++) parts.push(tor(R * Math.sqrt(1 - (k / 4) ** 2) * 1.005, 0.12 * scale, "#4A4238", 0, 0, (k / 4) * L * 0.5, 0, 0, 0));
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const f = plate([[0, -L * 0.36], [0, -L * 0.5], [R * 0.9, -L * 0.52], [R * 0.9, -L * 0.42]], 0.4 * scale, ARMADA.accent, 0, 0, 0); f.rotateZ(a); parts.push(f); }
  parts.push(rbox(R * 0.5, R * 0.35, L * 0.28, R * 0.12, "#3A3A42", 0, -R * 1.05, R * 0.2), box(R * 0.52, R * 0.08, L * 0.24, GLASS, 0, -R * 0.98, R * 0.2));
  for (const k of [-1, 1]) for (const z of [-L * 0.15, L * 0.15]) parts.push(cyl(R * 0.12, R * 0.12, R * 0.6, DARK, k * R * 0.95, -R * 0.4, z, Math.PI / 2, 0, 0, 12), box(R * 0.5, R * 0.05, R * 0.05, METAL, k * R * 0.95, -R * 0.4, z - R * 0.32));
  // a talon painted on each side
  for (const k of [-1, 1]) for (let c = 0; c < 3; c++) parts.push(at(box(0.1, R * 0.7, R * 0.12, ARMADA.accent), k * R * 1.0, R * 0.05, -R * 0.4 + c * R * 0.3, 0, 0, k * 0.2));
  if (titan) for (const z of [-L * 0.3, 0, L * 0.3]) parts.push(cyl(R * 0.3, R * 0.3, R * 0.3, METAL, 0, R * 0.98, z, 0, 0, 0, 14));
  return merge(parts);
}
/** a gun turret (AA on the ground, on ships, on airships and bosses): base, turret, two barrels along +z */
export function turretGeo(s = 1): G {
  return merge([cyl(1.4 * s, 1.7 * s, 0.6 * s, METAL, 0, 0.3 * s, 0, 0, 0, 0, 16), rbox(2 * s, 1.1 * s, 2.2 * s, 0.3 * s, "#4A4E44", 0, 1.1 * s, 0), cyl(0.14 * s, 0.14 * s, 3 * s, DARK, 0.4 * s, 1.3 * s, 1.8 * s, Math.PI / 2, 0, 0, 8), cyl(0.14 * s, 0.14 * s, 3 * s, DARK, -0.4 * s, 1.3 * s, 1.8 * s, Math.PI / 2, 0, 0, 8), box(0.5 * s, 0.3 * s, 0.3 * s, ARMADA.accent, 0, 1.75 * s, -0.4 * s)]);
}
export function samGeo(): G { return merge([rbox(4, 1.2, 6, 0.3, "#4A4E3A", 0, 0.6, 0), cyl(0.5, 0.5, 0.4, DARK, -1.2, 0.2, 2, 0, 0, Math.PI / 2, 10), cyl(0.5, 0.5, 0.4, DARK, 1.2, 0.2, 2, 0, 0, Math.PI / 2, 10), cyl(0.5, 0.5, 0.4, DARK, -1.2, 0.2, -2, 0, 0, Math.PI / 2, 10), cyl(0.5, 0.5, 0.4, DARK, 1.2, 0.2, -2, 0, 0, Math.PI / 2, 10), at(merge([box(2.6, 1.4, 4.4, "#5A5E4A", 0, 0, 0), cyl(0.3, 0.3, 0.1, RED, -0.6, 0.3, 2.25, Math.PI / 2, 0, 0, 10), cyl(0.3, 0.3, 0.1, RED, 0.6, 0.3, 2.25, Math.PI / 2, 0, 0, 10), cyl(0.3, 0.3, 0.1, RED, -0.6, -0.35, 2.25, Math.PI / 2, 0, 0, 10), cyl(0.3, 0.3, 0.1, RED, 0.6, -0.35, 2.25, Math.PI / 2, 0, 0, 10)]), 0, 2.2, 0, -0.6, 0, 0)]); }
export function radarGeo(): G { return merge([box(0.5, 6, 0.5, METAL, 0, 3, 0), box(3, 0.3, 3, DARK, 0, 0.15, 0), at(merge([sph(3, "#D8DCE0", 0, 0, 0, 1, 1, 0.3, 18), cyl(0.15, 0.15, 2.2, METAL, 0, 0, 1, Math.PI / 2, 0, 0, 8), sph(0.3, RED, 0, 0, 2.2)]), 0, 6.8, 0, -0.5, 0, 0)]); }
export function depotGeo(): G { return merge([cyl(4, 4, 6, "#C8C0A8", -5, 3, 0, 0, 0, 0, 20), cyl(4, 4, 6, "#C8C0A8", 5, 3, 0, 0, 0, 0, 20), sph(4, "#C8C0A8", -5, 6, 0, 1, 0.3, 1, 16), sph(4, "#C8C0A8", 5, 6, 0, 1, 0.3, 1, 16), tor(4.05, 0.15, ARMADA.accent, -5, 4, 0, Math.PI / 2), tor(4.05, 0.15, ARMADA.accent, 5, 4, 0, Math.PI / 2), box(14, 0.4, 0.4, METAL, 0, 5, 0)]); }
export function bunkerGeo(): G { return merge([rbox(10, 4, 8, 1.2, "#6A6E5A", 0, 2, 0), box(6, 1.2, 0.3, DARK, 0, 2.5, 4), box(2, 3, 2, "#5A5E4A", 3, 4.5, -2), cyl(0.2, 0.2, 4, METAL, -3, 5, -2)]); }

// ---------------------------------------------------------------- ships
function hull(L: number, B: number, H: number, c: string): G {
  const sh = new THREE.Shape();
  sh.moveTo(-B / 2, -L / 2); sh.lineTo(B / 2, -L / 2); sh.lineTo(B / 2, L * 0.22); sh.quadraticCurveTo(B / 2, L * 0.42, 0, L / 2); sh.quadraticCurveTo(-B / 2, L * 0.42, -B / 2, L * 0.22); sh.lineTo(-B / 2, -L / 2);
  const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: true, bevelThickness: H * 0.08, bevelSize: B * 0.04, bevelSegments: 2, steps: 1 });
  g.rotateX(-Math.PI / 2); g.translate(0, -H * 0.55, 0); g.computeVertexNormals();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -H * 0.3) p.setX(i, p.getX(i) * 0.7);
  g.computeVertexNormals();
  return paint(g, c);
}
export function gunboatGeo(): G { return merge([hull(36, 7, 5, "#4A5058"), box(6, 0.2, 30, "#7A6A5A", 0, 2.3, -1), rbox(4.5, 4, 8, 0.4, "#5A6068", 0, 4.4, -2), box(3, 1, 0.3, GLASS, 0, 5.4, 2.1), cyl(0.6, 0.8, 3, DARK, 0, 7, -4, 0, 0, 0, 12), box(0.2, 5, 0.2, METAL, 0, 9, -1)]); }
export function destroyerGeo(): G { return merge([hull(80, 11, 7, "#4A5058"), box(9, 0.2, 70, "#6A5E52", 0, 3.3, -2), rbox(7, 6, 16, 0.5, "#5A6068", 0, 6.2, -4), rbox(5, 4, 8, 0.4, "#5A6068", 0, 10.5, -2), box(4, 1.2, 0.3, GLASS, 0, 11.5, 2.2), cyl(1.2, 1.5, 6, DARK, 0, 12, -12, 0, 0, 0, 14), box(0.3, 10, 0.3, METAL, 0, 15, -4), box(4, 0.3, 0.3, METAL, 0, 18, -4)]); }
export function battleshipGeo(): G { return merge([hull(190, 30, 14, "#3E444C"), box(26, 0.3, 170, "#6A5E52", 0, 6.4, -6), rbox(18, 14, 40, 1.2, "#4E545C", 0, 13, -10), rbox(12, 12, 16, 1, "#4E545C", 0, 25, -6), box(10, 2, 0.4, GLASS, 0, 28, 2.2), cyl(3, 3.6, 14, DARK, 0, 30, -28, 0, 0, 0, 16), box(0.6, 26, 0.6, METAL, 0, 38, -4), box(14, 0.6, 0.6, METAL, 0, 46, -4)]); }
export function carrierGeo(): G {
  const parts = [hull(220, 34, 14, "#3E444C"), box(44, 1.2, 230, "#4A4E56", 0, 7, 0)];
  for (let z = -100; z <= 100; z += 20) parts.push(box(1, 0.05, 10, "#E8E0C0", 0, 7.62, z));
  parts.push(box(0.6, 0.05, 220, "#E8C040", -10, 7.62, 0), box(0.6, 0.05, 220, "#E8C040", 10, 7.62, 0));
  parts.push(rbox(10, 22, 34, 1, "#4E545C", 16, 18, -20), box(10.2, 2, 20, GLASS, 16, 26, -20), box(0.6, 18, 0.6, METAL, 16, 38, -24), sph(2.4, "#D8DCE0", 16, 46, -24, 1, 0.3, 1));
  return merge(parts);
}
export function fortressGeo(): G {
  // a huge flying wing with engines along the back
  const parts: G[] = [];
  for (const k of [-1, 1]) parts.push(plate([[0, 40], [k * 90, -20], [k * 90, -32], [k * 20, -26], [0, -36]], 5, "#3A3E46", 0, 0, 0));
  parts.push(rbox(28, 12, 70, 5, "#30343C", 0, 2, 0), box(26, 2, 10, GLASS, 0, 6, 26));
  for (const x of [-60, -40, -20, 20, 40, 60]) parts.push(cyl(3.5, 4, 14, DARK, x, 0, -30 + Math.abs(x) * 0.18, Math.PI / 2, 0, 0, 14), cyl(2.6, 2.6, 0.4, "#FF8A3A", x, 0, -37.2 + Math.abs(x) * 0.18, Math.PI / 2, 0, 0, 12));
  for (const k of [-1, 1]) for (let c = 0; c < 3; c++) parts.push(at(box(2, 0.3, 18, ARMADA.accent), k * (40 + c * 6), 2.8, -6, 0, k * 0.4, 0));
  return merge(parts);
}

// ---------------------------------------------------------------- our side
export function transportGeo(): G {
  const L = 34, parts: G[] = [];
  const fus = lathe([[0.001, 0], [2.0, 1], [2.6, 6], [2.6, 24], [1.8, 30], [0.9, 33.5], [0.001, 34]], "#E8ECF0", 0, 0, 0, 22);
  fus.rotateX(Math.PI / 2); fus.translate(0, 0, -L / 2); parts.push(fus);
  parts.push(sph(1.4, GLASS, 0, 1.2, L / 2 - 3.2, 1, 0.5, 1.2, 14), box(5.3, 0.6, 26, "#2A6AB8", 0, -0.8, -1));
  for (const k of [-1, 1]) {
    parts.push(plate([[k * 2, 4], [k * 24, 0], [k * 24, -3], [k * 2, -3]], 0.7, "#E8ECF0", 0, 1.8, 0));
    for (const e of [7, 14]) parts.push(cyl(1, 1.1, 5, "#C8D0D8", k * e, 0.6, 1.5, Math.PI / 2, 0, 0, 14));
    roundel(k * 18, 1.8, -1, 1.4, "#2A6AB8", "#E8C040", parts);
    parts.push(plate([[k * 1, -12], [k * 9, -16], [k * 9, -17], [k * 1, -16]], 0.4, "#E8ECF0", 0, 2.6, 0));
  }
  const fin = plate([[0, -10], [0, -17], [7, -17], [7, -14]], 0.4, "#2A6AB8", 0, 0, 0); fin.rotateZ(Math.PI / 2); fin.translate(0, 2.4, 0); parts.push(fin);
  return merge(parts);
}
/** our airbase: a runway, hangars, a tower and fuel tanks (what the Armada attacks in a defence) */
export function baseGeo(): G {
  const parts: G[] = [box(40, 0.4, 320, "#3A3E42", 0, 0.2, 0)];
  for (let z = -150; z <= 150; z += 18) parts.push(box(1.2, 0.1, 8, "#F2F2EE", 0, 0.45, z));
  for (const z of [-60, -10, 40]) parts.push(rbox(30, 14, 26, 6, "#6A7A6A", 45, 7, z), box(22, 9, 0.5, "#2A2E32", 45, 4.5, z + 13));
  parts.push(rbox(8, 26, 8, 1, "#C8C8C0", -40, 13, 0), box(10, 5, 10, GLASS, -40, 28, 0), cyl(5, 5, 8, "#D8D8D0", -45, 4, 70, 0, 0, 0, 18), cyl(5, 5, 8, "#D8D8D0", -45, 4, 90, 0, 0, 0, 18));
  parts.push(cyl(0.3, 0.3, 14, METAL, -40, 34, 0), plate([[0, 0], [3, 0.5], [3, 1.5], [0, 2]], 0.05, "#2A6AB8", -40, 39, 0));
  return merge(parts);
}

// ---------------------------------------------------------------- pickups
export type PickKind = "coin" | "repair" | "life" | "missiles" | "bombs" | "rapid" | "damage" | "shield" | "overdrive" | "magnet" | "wingmen";
export function pickGeo(k: PickKind): G {
  const ring = tor(1.6, 0.14, k === "coin" ? "#FFD84A" : k === "life" ? "#FF4A6A" : k === "repair" ? "#5AE07A" : "#5AC8FF", 0, 0, 0, 0, 0, 0);
  switch (k) {
    case "coin": return merge([cyl(0.9, 0.9, 0.2, "#F2B020", 0, 0, 0, Math.PI / 2, 0, 0, 22), tor(0.85, 0.1, "#FFE070", 0, 0, 0)]);
    case "life": return merge([ring, sph(0.6, "#FF3A5A", 0.35, 0.25, 0, 1, 1, 0.7), sph(0.6, "#FF3A5A", -0.35, 0.25, 0, 1, 1, 0.7), at(cone(0.85, 1.1, "#FF3A5A", 0, 0, 0, 0, 0, 0, 16), 0, -0.45, 0, Math.PI, 0, 0, 1, 1, 0.6)]);
    case "repair": return merge([ring, rbox(1.6, 0.5, 0.4, 0.1, "#5AE07A", 0, 0, 0), rbox(0.5, 1.6, 0.4, 0.1, "#5AE07A", 0, 0, 0)]);
    case "missiles": return merge([ring, missileGeo(WHITE, RED).rotateX(-Math.PI / 2).translate(-0.4, 0, 0), missileGeo(WHITE, RED).rotateX(-Math.PI / 2).translate(0.4, 0, 0)]);
    case "bombs": return merge([ring, bombGeo().rotateX(-Math.PI / 2)]);
    case "rapid": return merge([ring, ...[-0.5, 0, 0.5].map((x) => cap(0.16, 0.8, "#FFD84A", x, 0, 0))]);
    case "damage": return merge([ring, cone(0.6, 1.4, "#FF6A2A", 0, 0, 0, 0, 0, 0, 5), cone(0.35, 0.9, "#FFE04A", 0, -0.1, 0.2, 0, 0, 0, 5)]);
    case "shield": return merge([ring, sph(0.8, "#5AB8FF", 0, 0, 0, 1, 1.1, 0.4)]);
    case "overdrive": return merge([ring, at(box(0.35, 1.1, 0.3, "#FFE040"), 0.15, 0.35, 0, 0, 0, -0.45), at(box(0.8, 0.25, 0.3, "#FFE040"), 0, 0, 0, 0, 0, 0.2), at(box(0.35, 1.1, 0.3, "#FFE040"), -0.15, -0.35, 0, 0, 0, -0.45)]);
    case "magnet": return merge([ring, tor(0.5, 0.2, RED, 0, 0.15, 0, 0, 0, 0, Math.PI), cyl(0.2, 0.2, 0.5, RED, 0.5, -0.1, 0, 0, 0, 0, 10), cyl(0.2, 0.2, 0.5, RED, -0.5, -0.1, 0, 0, 0, 0, 10)]);
    case "wingmen": return merge([ring, at(jetGeo(JETS[0], false), -0.5, 0, 0, -Math.PI / 2, 0, 0, 0.07), at(jetGeo(JETS[0], false), 0.5, 0, 0, -Math.PI / 2, 0, 0, 0.07)]);
  }
}
