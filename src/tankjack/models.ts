// Tankjack City's models, all built here from the kit's rounded parts (cars face +z, sit on y = 0, metres): the
// city's traffic (hatchbacks, sedans, taxis, vans, buses, convertibles, ice-cream vans, pickups, SUVs, box trucks,
// hover pods), the rival crews' cars (street racers, muscle cars, gun pickups, armored rams, monster trucks, getaway
// coupés, cash trucks, brutes), the police and army (cruisers, SWAT trucks, jeeps, battle tanks and heavy tanks with
// turning turrets), choppers and drones, the armored train, the five boss war machines, hideout targets, pickups,
// people (you and the crowds, with arms and legs that swing as they walk), the army depot, the chop shop, the paint
// shop, and the street furniture and trees of every city. Any vehicle can be stolen: rideModel() gives it without its
// wheels so they can spin and steer.
import * as THREE from "three";
import { T, at, box, cone, cyl, merge, mirrorX, part, rbox, sph, torus, wheel, type G } from "./kit";
import type { BossKind, TreeKind } from "./cities";
export type { BossKind };

interface CarSpec {
  L: number; W: number; H: number; clear: number; cabL: number; cabW: number; cabH: number; cabZ: number; wheelR: number; axle: number;
  nose?: number; spoiler?: number; lightbar?: boolean; bull?: boolean; stripe?: boolean; hoodStripe?: boolean; scoop?: boolean; glow?: boolean; pipes?: boolean; plates?: boolean; wheelW?: number; hub?: string; roofless?: boolean; checker?: boolean; noWheels?: boolean;
}
const DARK = "#1c2028", BLACK = "#0c0e12";
/** wheel spots recorded by the last model built without wheels: x, y (= radius), z, width */
let WH: { x: number; r: number; z: number; w: number }[] = [];

/** a car: a sculpted body (a lower nose and tail), glass cabin, roof, bumpers, lights, wheels and extras */
function car(s: CarSpec, low = false): G[] {
  const P: G[] = [], y0 = s.clear, seg = low ? 1 : 2, nose = s.nose ?? 0.8;
  const mainL = s.L * 0.72, noseL = s.L * 0.3;
  P.push(at(part(rbox(s.W, s.H, mainL, 0.3, seg), "#fff", T.body), 0, y0 + s.H / 2, -s.L * 0.14));
  P.push(at(part(rbox(s.W * 0.98, s.H * nose, noseL + 0.2, 0.26, seg), "#fff", T.body), 0, y0 + (s.H * nose) / 2, s.L / 2 - noseL / 2 - 0.02));
  if (s.roofless) {
    P.push(at(part(rbox(s.cabW, s.cabH * 0.9, 0.12, 0.05, 1), "#0e1622", T.glass), 0, y0 + s.H + s.cabH * 0.4, s.cabZ + s.cabL / 2, -0.35, 0, 0));
    P.push(at(part(rbox(s.cabW * 0.9, 0.5, s.cabL * 0.8, 0.12, 1), "#3a2a24"), 0, y0 + s.H + 0.1, s.cabZ - 0.1));
  } else {
    P.push(at(part(rbox(s.cabW, s.cabH, s.cabL, 0.3, seg), "#0e1622", T.glass), 0, y0 + s.H + s.cabH / 2 - 0.1, s.cabZ));
    P.push(at(part(rbox(s.cabW * 0.95, 0.12, s.cabL * 0.68, 0.05, 1), "#fff", T.body), 0, y0 + s.H + s.cabH - 0.12, s.cabZ - s.cabL * 0.05));
  }
  P.push(at(part(rbox(s.W * 0.98, 0.32, 0.34, 0.12, 1), DARK), 0, y0 + 0.2, s.L / 2 - 0.1));
  P.push(at(part(rbox(s.W * 0.98, 0.32, 0.34, 0.12, 1), DARK), 0, y0 + 0.2, -s.L / 2 + 0.1));
  P.push(at(part(box(s.W * 0.46, 0.2, 0.06), BLACK), 0, y0 + s.H * nose * 0.55, s.L / 2 + 0.02));
  const wr = s.wheelR, ww = s.wheelW ?? 0.38, wx = s.W / 2 - ww / 2 + 0.06;
  // wheel arches
  for (const z of [s.axle, -s.axle]) P.push(...mirrorX([at(part(cyl(wr + 0.08, wr + 0.08, 0.06, 14, ), BLACK), s.W / 2 - 0.01, wr, z, 0, 0, Math.PI / 2)]));
  const side: G[] = [
    at(part(rbox(0.5, 0.15, 0.1, 0.04, 1), "#fff6dc", T.head), s.W / 2 - 0.38, y0 + s.H * nose * 0.72, s.L / 2 + 0.01),
    at(part(rbox(0.5, 0.15, 0.1, 0.04, 1), "#ff1e2e", T.tail), s.W / 2 - 0.36, y0 + s.H * 0.72, -s.L / 2 + 0.03),
    ...(s.noWheels ? [] : [...wheel(wr, ww, s.hub ?? "#c8ccd4", low).map((g) => at(g, wx, wr, s.axle)), ...wheel(wr, ww, s.hub ?? "#c8ccd4", low).map((g) => at(g, wx, wr, -s.axle))]),
    at(part(rbox(0.14, 0.12, 0.24, 0.04, 1), "#fff", T.body), s.cabW / 2 + 0.07, y0 + s.H + 0.14, s.cabZ + s.cabL / 2 - 0.25),
  ];
  if (s.noWheels) WH.push({ x: wx, r: wr, z: s.axle, w: ww }, { x: wx, r: wr, z: -s.axle, w: ww });
  if (s.pipes) side.push(at(part(cyl(0.09, 0.09, 1.6, 8), "#d0d4dc", T.chrome), s.W / 2 + 0.06, y0 + 0.12, -0.2, Math.PI / 2));
  if (s.plates) side.push(at(part(rbox(0.1, s.H * 0.7, s.L * 0.55, 0.04, 1), "#4a5058", T.chrome), s.W / 2 + 0.04, y0 + s.H * 0.5, -0.2));
  P.push(...mirrorX(side));
  if (s.stripe) P.push(at(part(rbox(s.W + 0.03, 0.16, mainL * 0.82, 0.06, 1), "#000", T.trim), 0, y0 + s.H * 0.56, -s.L * 0.12));
  if (s.checker) for (let i = 0; i < 8; i++) P.push(at(part(box(s.W + 0.04, 0.14, 0.34), i % 2 ? "#111" : "#fff"), 0, y0 + s.H * 0.5, -s.L * 0.36 + i * 0.4));
  if (s.hoodStripe) for (const x of [-0.24, 0.24]) P.push(at(part(box(0.26, 0.04, mainL - 0.1), "#000", T.trim), x, y0 + s.H + 0.005, -s.L * 0.14), at(part(box(0.26, 0.04, noseL), "#000", T.trim), x, y0 + s.H * nose + 0.01, s.L / 2 - noseL / 2));
  if (s.scoop) P.push(at(part(rbox(0.8, 0.22, 0.9, 0.08, 1), BLACK), 0, y0 + s.H + 0.08, s.L * 0.24));
  if (s.spoiler) {
    P.push(at(part(rbox(s.W * 0.92, 0.07, 0.42, 0.03, 1), "#000", T.trim), 0, y0 + s.H + s.spoiler, -s.L / 2 + 0.35));
    for (const x of [-0.6, 0.6]) P.push(at(part(box(0.08, s.spoiler, 0.2), BLACK), x * s.W * 0.5, y0 + s.H + s.spoiler / 2, -s.L / 2 + 0.38));
  }
  if (s.bull) {
    P.push(at(part(rbox(s.W * 0.72, 0.5, 0.12, 0.05, 1), "#22262c", T.chrome), 0, y0 + 0.34, s.L / 2 + 0.2));
    for (const x of [-0.45, 0.45]) P.push(at(part(cyl(0.06, 0.06, 0.62, 8), "#2a2e36", T.chrome), x * s.W * 0.6, y0 + 0.35, s.L / 2 + 0.22));
  }
  if (s.glow) P.push(at(part(box(s.W * 0.86, 0.04, s.L * 0.8), "#fff", T.glow), 0, 0.12, 0));
  if (s.lightbar) {
    const y = y0 + s.H + s.cabH - 0.02, z = s.cabZ + s.cabL * 0.18;
    P.push(at(part(rbox(s.cabW * 0.86, 0.1, 0.36, 0.04, 1), "#1a1c22"), 0, y + 0.02, z));
    P.push(at(part(rbox(s.cabW * 0.38, 0.14, 0.3, 0.06, 1), "#ff2a3a", T.red), -s.cabW * 0.22, y + 0.11, z));
    P.push(at(part(rbox(s.cabW * 0.38, 0.14, 0.3, 0.06, 1), "#2a6aff", T.blue), s.cabW * 0.22, y + 0.11, z));
    P.push(at(part(box(0.22, 0.08, 0.05), "#ff2a3a", T.red), -0.3, y0 + s.H * nose * 0.55, s.L / 2 + 0.05));
    P.push(at(part(box(0.22, 0.08, 0.05), "#2a6aff", T.blue), 0.3, y0 + s.H * nose * 0.55, s.L / 2 + 0.05));
  }
  return P;
}
/** a boxy vehicle (vans, buses, trucks): a tall body, a windscreen, a window band and wheels */
function boxy(L: number, W: number, H: number, o: { clear?: number; band?: boolean; wr?: number; axle?: number; low?: boolean; bus?: boolean; nw?: boolean } = {}): G[] {
  const P: G[] = [], c = o.clear ?? 0.38, wr = o.wr ?? 0.48, ax = o.axle ?? L * 0.33, seg = o.low ? 1 : 2;
  P.push(at(part(rbox(W, H, L, 0.3, seg), "#fff", T.body), 0, c + H / 2, 0));
  P.push(at(part(rbox(W * 0.94, H * 0.36, 0.16, 0.06, 1), "#0e1622", T.glass), 0, c + H * 0.7, L / 2 - 0.02, -0.1));
  if (o.band) P.push(at(part(rbox(W + 0.03, H * 0.3, L * (o.bus ? 0.86 : 0.5), 0.06, 1), "#0e1622", T.glass), 0, c + H * 0.7, o.bus ? -0.2 : L * 0.12));
  if (o.bus) P.push(at(part(rbox(W + 0.04, 0.24, L * 0.98, 0.06, 1), "#000", T.trim), 0, c + H * 0.38, 0));
  P.push(at(part(rbox(W * 0.98, 0.34, 0.3, 0.1, 1), DARK), 0, c + 0.18, L / 2));
  P.push(at(part(rbox(W * 0.98, 0.34, 0.3, 0.1, 1), DARK), 0, c + 0.18, -L / 2));
  const side: G[] = [
    at(part(rbox(0.45, 0.2, 0.08, 0.04, 1), "#fff6dc", T.head), W / 2 - 0.36, c + 0.55, L / 2 + 0.02),
    at(part(rbox(0.3, 0.4, 0.08, 0.04, 1), "#ff1e2e", T.tail), W / 2 - 0.25, c + 0.7, -L / 2 - 0.02),
  ];
  if (o.nw) WH.push({ x: W / 2 - 0.16, r: wr, z: ax, w: 0.42 }, { x: W / 2 - 0.16, r: wr, z: -ax, w: 0.42 });
  else side.push(...wheel(wr, 0.42, "#b8bcc4", o.low).map((g) => at(g, W / 2 - 0.16, wr, ax)), ...wheel(wr, 0.42, "#b8bcc4", o.low).map((g) => at(g, W / 2 - 0.16, wr, -ax)));
  P.push(...mirrorX(side));
  return P;
}
/** tank tracks and road wheels along one side (mirrored by the caller) */
function track(L: number, h: number, x: number, w: number, n: number): G[] {
  const P: G[] = [at(part(rbox(w, h, L, Math.min(h, w) * 0.45, 2), "#22262c", T.rubber), x, h / 2, 0)];
  for (let i = 0; i < n; i++) P.push(at(part(cyl(h * 0.36, h * 0.36, w + 0.06, 12), "#4a4e56", T.chrome), x, h * 0.4, -L / 2 + h * 0.5 + (i * (L - h)) / Math.max(1, n - 1), 0, 0, Math.PI / 2));
  for (let i = 0; i < 14; i++) P.push(at(part(box(w + 0.04, 0.06, 0.12), "#16181c"), x, h + 0.01, -L / 2 + 0.3 + (i * (L - 0.6)) / 13));
  P.push(at(part(rbox(w + 0.24, 0.1, L * 0.96, 0.04, 1), "#fff", T.body), x, h + 0.08, 0));
  return P;
}

// ---------------------------------------------------------------- every vehicle in the city
export type CarKind =
  | "hatch" | "sedan" | "taxi" | "van" | "bus" | "convert" | "icecream" | "pickup" | "suv" | "truck" | "pod"
  | "racer" | "muscle" | "gunner" | "ram" | "monster" | "getaway" | "cash" | "brute"
  | "cop" | "swat" | "jeep" | "tank" | "heavy";
export interface CarInfo { L: number; W: number; H: number; mass: number; r: number }
export const CAR_INFO: Record<CarKind, CarInfo> = {
  hatch: { L: 4.0, W: 2.0, H: 1.6, mass: 0.8, r: 2.0 }, sedan: { L: 4.7, W: 2.05, H: 1.5, mass: 1, r: 2.3 }, taxi: { L: 4.7, W: 2.05, H: 1.7, mass: 1, r: 2.3 },
  van: { L: 5.2, W: 2.2, H: 2.4, mass: 1.4, r: 2.6 }, bus: { L: 11, W: 2.6, H: 3.2, mass: 3.2, r: 5.4 }, convert: { L: 4.6, W: 2.05, H: 1.3, mass: 0.9, r: 2.3 },
  icecream: { L: 5.0, W: 2.2, H: 3.0, mass: 1.4, r: 2.5 }, pickup: { L: 5.2, W: 2.2, H: 1.8, mass: 1.3, r: 2.6 }, suv: { L: 4.9, W: 2.2, H: 1.9, mass: 1.3, r: 2.45 },
  truck: { L: 7.5, W: 2.5, H: 3.2, mass: 2.6, r: 3.7 }, pod: { L: 4.2, W: 2.1, H: 1.5, mass: 0.9, r: 2.1 },
  racer: { L: 4.7, W: 2.1, H: 1.35, mass: 1, r: 2.3 }, muscle: { L: 5.0, W: 2.2, H: 1.45, mass: 1.15, r: 2.45 }, gunner: { L: 5.3, W: 2.25, H: 2.2, mass: 1.3, r: 2.6 },
  ram: { L: 5.6, W: 2.5, H: 2.6, mass: 2.0, r: 2.8 }, monster: { L: 5.6, W: 3.4, H: 3.6, mass: 2.2, r: 3.0 }, getaway: { L: 4.9, W: 2.3, H: 1.25, mass: 1, r: 2.4 },
  cash: { L: 6.2, W: 2.5, H: 2.9, mass: 2.4, r: 3.1 }, brute: { L: 5.8, W: 2.6, H: 2.3, mass: 2.0, r: 2.9 },
  cop: { L: 4.9, W: 2.15, H: 1.75, mass: 1.1, r: 2.4 }, swat: { L: 6.0, W: 2.5, H: 2.8, mass: 2.1, r: 3.0 }, jeep: { L: 4.5, W: 2.2, H: 2.0, mass: 1.3, r: 2.3 },
  tank: { L: 7.2, W: 3.6, H: 2.9, mass: 6, r: 3.6 }, heavy: { L: 8.6, W: 4.2, H: 3.3, mass: 8, r: 4.2 },
};
export const TANKS = new Set<CarKind>(["tank", "heavy"]);

function carParts(kind: CarKind, low: boolean, nw: boolean): G[] {
  let P: G[];
  switch (kind) {
    case "hatch": P = car({ L: 4.0, W: 2.0, H: 0.8, clear: 0.3, cabL: 2.2, cabW: 1.76, cabH: 0.74, cabZ: -0.5, wheelR: 0.38, axle: 1.25, nose: 0.82, noWheels: nw }, low); break;
    case "sedan": P = car({ L: 4.7, W: 2.05, H: 0.74, clear: 0.3, cabL: 2.2, cabW: 1.8, cabH: 0.68, cabZ: -0.2, wheelR: 0.4, axle: 1.45, noWheels: nw }, low); break;
    case "taxi": P = car({ L: 4.7, W: 2.05, H: 0.74, clear: 0.3, cabL: 2.2, cabW: 1.8, cabH: 0.68, cabZ: -0.2, wheelR: 0.4, axle: 1.45, checker: true, noWheels: nw }, low); P.push(at(part(rbox(0.8, 0.26, 0.36, 0.06, 1), "#fff4c0", T.head), 0, 0.3 + 0.74 + 0.68 + 0.08, -0.25)); break;
    case "van": P = boxy(5.2, 2.2, 1.95, { band: true, low, nw }); break;
    case "bus": P = boxy(11, 2.6, 2.75, { band: true, bus: true, axle: 3.6, wr: 0.56, low, nw }); break;
    case "convert": P = car({ L: 4.6, W: 2.05, H: 0.72, clear: 0.28, cabL: 1.8, cabW: 1.78, cabH: 0.6, cabZ: -0.3, wheelR: 0.4, axle: 1.45, roofless: true, nose: 0.8, noWheels: nw }, low); break;
    case "icecream": P = boxy(5.0, 2.2, 2.0, { band: true, low, nw }); P.push(at(part(cone(0.42, 1.0, 10), "#e8b070"), 0, 2.88, 0.6, Math.PI), at(part(sph(0.5, 10, 8), "#ffc8e0"), 0, 3.45, 0.6), at(part(box(2.24, 0.3, 3.0), "#ff8ab8"), 0, 1.0, -0.6)); break;
    case "pickup": P = car({ L: 5.2, W: 2.2, H: 0.9, clear: 0.42, cabL: 1.7, cabW: 1.96, cabH: 0.76, cabZ: 0.35, wheelR: 0.48, axle: 1.7, nose: 0.86, noWheels: nw }, low); P.push(at(part(rbox(2.0, 0.5, 2.1, 0.06, 1), "#1a1c22"), 0, 0.42 + 0.9 + 0.05, -1.3)); break;
    case "suv": P = car({ L: 4.9, W: 2.2, H: 1.0, clear: 0.42, cabL: 2.8, cabW: 2.0, cabH: 0.82, cabZ: -0.4, wheelR: 0.48, axle: 1.55, nose: 0.86, noWheels: nw }, low); break;
    case "truck": {
      P = boxy(2.4, 2.5, 1.9, { low, wr: 0.52, axle: 0.0001, nw }).map((g) => at(g, 0, 0, 2.5));
      if (nw) { WH = WH.slice(0, -2); WH.push({ x: 1.09, r: 0.52, z: 2.5, w: 0.42 }, { x: 1.05, r: 0.52, z: -2.6, w: 0.44 }); }
      P.push(at(part(rbox(2.5, 2.6, 5.0, 0.14, 1), "#f2f2ee"), 0, 0.5 + 1.3, -1.2), at(part(box(2.54, 0.3, 4.6), "#000", T.trim), 0, 1.0, -1.2));
      if (!nw) P.push(...mirrorX(wheel(0.52, 0.44, "#b8bcc4", low).map((g) => at(g, 1.05, 0.52, -2.6))));
      break;
    }
    case "pod": P = [at(part(sph(1, low ? 12 : 20, low ? 8 : 14), "#fff", T.body), 0, 0.95, 0, 0, 0, 0, 1.05, 0.55, 2.05), at(part(sph(1, low ? 12 : 18, low ? 8 : 12), "#0e1622", T.glass), 0, 1.25, -0.1, 0, 0, 0, 0.85, 0.48, 1.2), at(part(torus(0.9, 0.08, 6, 20), "#7af0ff", T.neon), 0, 0.42, 0, Math.PI / 2, 0, 0, 1.1, 2.0, 1), at(part(box(0.6, 0.1, 0.05), "#fff6dc", T.head), 0, 0.95, 2.05), at(part(box(0.9, 0.1, 0.05), "#ff1e2e", T.tail), 0, 1.0, -2.05)]; break;
    case "racer": P = car({ L: 4.7, W: 2.12, H: 0.62, clear: 0.24, cabL: 1.9, cabW: 1.7, cabH: 0.56, cabZ: -0.35, wheelR: 0.42, axle: 1.5, spoiler: 0.34, stripe: true, glow: true, nose: 0.66, hub: "#ffd23a", noWheels: nw }, low); break;
    case "muscle": P = car({ L: 5.0, W: 2.22, H: 0.74, clear: 0.3, cabL: 1.9, cabW: 1.78, cabH: 0.58, cabZ: -0.6, wheelR: 0.46, axle: 1.6, scoop: true, hoodStripe: true, pipes: true, glow: true, nose: 0.86, noWheels: nw }, low); break;
    case "gunner": {
      P = car({ L: 5.3, W: 2.25, H: 0.92, clear: 0.44, cabL: 1.7, cabW: 2.0, cabH: 0.74, cabZ: 0.4, wheelR: 0.5, axle: 1.75, glow: true, nose: 0.86, stripe: true, noWheels: nw }, low);
      P.push(at(part(rbox(2.04, 0.4, 2.1, 0.06, 1), "#1a1c22"), 0, 1.45, -1.3), at(part(cyl(0.3, 0.38, 0.5, 10), "#2a2e36", T.chrome), 0, 1.85, -1.3), at(part(rbox(0.5, 0.36, 0.8, 0.08, 1), "#000", T.trim), 0, 2.2, -1.2), at(part(cyl(0.07, 0.07, 1.2, 8), BLACK, T.chrome), 0, 2.22, -0.5, Math.PI / 2));
      break;
    }
    case "ram": P = boxy(5.6, 2.5, 2.1, { band: false, low, wr: 0.54, nw }); P.push(at(part(rbox(2.9, 0.9, 0.5, 0.1, 1), "#3a3e46", T.chrome), 0, 0.85, 3.0), at(part(box(2.54, 0.3, 5.2), "#000", T.glow), 0, 1.35, 0), ...mirrorX([at(part(rbox(0.12, 1.3, 4.4, 0.04, 1), "#4a4e56", T.chrome), 1.28, 1.4, -0.2)])); for (let i = 0; i < 5; i++) P.push(at(part(cone(0.12, 0.5, 6), "#d8dce4", T.chrome), -1.1 + i * 0.55, 0.85, 3.4, Math.PI / 2)); break;
    case "monster": {
      P = car({ L: 4.8, W: 2.4, H: 0.95, clear: 1.45, cabL: 2.0, cabW: 2.0, cabH: 0.78, cabZ: -0.3, wheelR: 1, axle: 1.6, glow: false, stripe: true, nose: 0.85, noWheels: true }, low);
      WH = WH.slice(0, -2);
      if (nw) WH.push({ x: 1.45, r: 1.05, z: 1.7, w: 0.9 }, { x: 1.45, r: 1.05, z: -1.7, w: 0.9 });
      else P.push(...mirrorX([...wheel(1.05, 0.9, "#ffd23a", low).map((g) => at(g, 1.45, 1.05, 1.7)), ...wheel(1.05, 0.9, "#ffd23a", low).map((g) => at(g, 1.45, 1.05, -1.7))]));
      P.push(at(part(box(2.0, 0.24, 3.8), "#2a2e36", T.chrome), 0, 1.25, 0), at(part(box(2.6, 0.08, 4.2), "#000", T.glow), 0, 1.4, 0));
      break;
    }
    case "getaway": P = car({ L: 4.9, W: 2.3, H: 0.6, clear: 0.22, cabL: 1.8, cabW: 1.7, cabH: 0.54, cabZ: -0.3, wheelR: 0.42, axle: 1.55, spoiler: 0.4, hoodStripe: true, glow: true, nose: 0.62, wheelW: 0.44, hub: "#ffd23a", noWheels: nw }, low); break;
    case "cash": P = boxy(6.2, 2.5, 2.4, { band: false, low, wr: 0.54, axle: 2.0, nw }); P.push(at(part(box(2.54, 0.36, 5.8), "#000", T.trim), 0, 1.6, 0), at(part(rbox(1.2, 0.2, 1.2, 0.05, 1), "#d8b030", T.chrome), 0, 2.86, -1)); break;
    case "brute": P = car({ L: 5.8, W: 2.6, H: 1.15, clear: 0.55, cabL: 2.8, cabW: 2.3, cabH: 0.8, cabZ: -0.5, wheelR: 0.6, axle: 1.9, bull: true, plates: true, glow: true, stripe: true, nose: 0.85, wheelW: 0.56, noWheels: nw }, low); for (let i = 0; i < 4; i++) P.push(at(part(cone(0.14, 0.6, 6), "#d8dce4", T.chrome), -0.9 + i * 0.6, 1.1, 3.2, Math.PI / 2)); break;
    case "cop": P = car({ L: 4.9, W: 2.15, H: 0.78, clear: 0.32, cabL: 2.3, cabW: 1.82, cabH: 0.72, cabZ: -0.3, wheelR: 0.42, axle: 1.5, lightbar: true, bull: true, stripe: true, noWheels: nw }, low); P.push(...mirrorX([at(part(box(0.04, 0.5, 1.6), "#fff", T.trim), 1.085, 0.75, -0.25)])); break;
    case "swat": {
      P = boxy(6.0, 2.5, 2.3, { band: false, low, wr: 0.56, axle: 2.0, nw });
      P.push(at(part(rbox(2.5, 0.5, 0.4, 0.08, 1), "#2a2e36", T.chrome), 0, 0.75, 3.15), at(part(box(2.54, 0.34, 5.6), "#000", T.trim), 0, 1.5, 0), at(part(box(2.0, 0.42, 0.1), "#0e1622", T.glass), 0, 2.15, 3.02));
      P.push(at(part(rbox(1.6, 0.12, 0.36, 0.04, 1), "#1a1c22"), 0, 2.76, 1.6), at(part(rbox(0.7, 0.16, 0.3, 0.06, 1), "#ff2a3a", T.red), -0.4, 2.86, 1.6), at(part(rbox(0.7, 0.16, 0.3, 0.06, 1), "#2a6aff", T.blue), 0.4, 2.86, 1.6));
      P.push(at(part(cyl(0.3, 0.36, 0.4, 10), "#2a2e36", T.chrome), 0, 2.9, -1.2), at(part(cyl(0.07, 0.07, 1.2, 8), BLACK, T.chrome), 0, 3.05, -0.5, Math.PI / 2));
      break;
    }
    case "jeep": {
      P = car({ L: 4.5, W: 2.2, H: 0.95, clear: 0.5, cabL: 1.2, cabW: 2.0, cabH: 0.5, cabZ: 0.4, wheelR: 0.52, axle: 1.45, roofless: true, nose: 0.92, bull: true, wheelW: 0.46, noWheels: nw }, low);
      P.push(...mirrorX([at(part(cyl(0.05, 0.05, 1.3, 6), "#2a2e36"), 0.95, 2.0, -0.6), at(part(rbox(0.3, 0.3, 0.6, 0.06, 1), "#3a3e2a"), 1.0, 1.65, -1.6)]));
      P.push(at(part(box(2.0, 0.06, 2.4), "#2a2e36"), 0, 2.65, -0.6), at(part(cyl(0.22, 0.28, 0.4, 10), "#2a2e36", T.chrome), 0, 2.0, -1.4), at(part(cyl(0.06, 0.06, 1.1, 8), BLACK, T.chrome), 0, 2.25, -0.85, Math.PI / 2), at(part(cyl(0.48, 0.48, 0.3, 12), "#22262c", T.rubber), 0, 1.4, -2.35, Math.PI / 2));
      break;
    }
    case "tank": {
      P = [...mirrorX(track(7.0, 1.15, 1.45, 0.8, 6)), at(part(rbox(2.4, 0.9, 6.6, 0.2, 2), "#fff", T.body), 0, 1.5, 0), at(part(rbox(2.6, 0.5, 1.4, 0.15, 1), "#fff", T.body), 0, 1.55, 3.0, 0.3, 0, 0), at(part(box(2.44, 0.12, 6.0), "#000", T.trim), 0, 1.9, -0.2)];
      P.push(at(part(rbox(0.5, 0.2, 0.1, 0.04, 1), "#fff6dc", T.head), -0.9, 1.6, 3.62), at(part(rbox(0.5, 0.2, 0.1, 0.04, 1), "#fff6dc", T.head), 0.9, 1.6, 3.62), at(part(cyl(0.22, 0.22, 0.8, 10), "#2a2e36"), 0.8, 2.0, -3.0, Math.PI / 2), at(part(rbox(1.2, 0.4, 0.8, 0.1, 1), "#3a3e2a"), -0.5, 2.1, -2.8));
      break;
    }
    case "heavy": {
      P = [...mirrorX(track(8.4, 1.35, 1.7, 0.95, 7)), at(part(rbox(2.9, 1.1, 8.0, 0.25, 2), "#fff", T.body), 0, 1.8, 0), at(part(rbox(3.1, 0.6, 1.6, 0.15, 1), "#fff", T.body), 0, 1.85, 3.7, 0.3, 0, 0), at(part(box(2.94, 0.14, 7.4), "#000", T.trim), 0, 2.3, -0.2)];
      P.push(...mirrorX([at(part(rbox(0.5, 0.9, 7.6, 0.08, 1), "#4a4e56", T.chrome), 2.25, 1.6, 0)]), at(part(rbox(0.5, 0.2, 0.1, 0.04, 1), "#fff6dc", T.head), -1.1, 1.9, 4.42), at(part(rbox(0.5, 0.2, 0.1, 0.04, 1), "#fff6dc", T.head), 1.1, 1.9, 4.42));
      break;
    }
  }
  return P;
}
export function carModel(kind: CarKind, low: boolean): G { WH = []; return merge(carParts(kind, low, false)); }
/** a tank's turret, cannon pointing +z, sitting on y = 0 (placed on the hull at turretY) */
export function turretModel(kind: CarKind): G {
  if (kind === "heavy") return merge([part(cyl(1.7, 1.9, 0.5, 18), "#fff", T.body), at(part(rbox(3.0, 1.1, 3.2, 0.35, 2), "#fff", T.body), 0, 0.75, -0.1), at(part(box(3.04, 0.14, 2.6), "#000", T.trim), 0, 0.9, -0.2), ...[-0.32, 0.32].map((x) => at(part(cyl(0.16, 0.2, 4.6, 10), "#2a2e36", T.chrome), x, 0.8, 3.6, Math.PI / 2)), ...[-0.32, 0.32].map((x) => at(part(cyl(0.24, 0.24, 0.5, 10), "#1a1c20"), x, 0.8, 5.8, Math.PI / 2)), at(part(cyl(0.38, 0.38, 0.3, 12), "#2a2e36"), 0.9, 1.45, -0.6), at(part(cyl(0.05, 0.05, 2.4, 6), "#2a2e36"), -1.1, 2.2, -1.2)]);
  return merge([part(cyl(1.35, 1.5, 0.4, 16), "#fff", T.body), at(part(rbox(2.4, 0.9, 2.6, 0.32, 2), "#fff", T.body), 0, 0.6, -0.1), at(part(box(2.44, 0.12, 2.0), "#000", T.trim), 0, 0.7, -0.2), at(part(cyl(0.15, 0.19, 4.0, 10), "#2a2e36", T.chrome), 0, 0.65, 3.0, Math.PI / 2), at(part(cyl(0.22, 0.22, 0.45, 10), "#1a1c20"), 0, 0.65, 4.9, Math.PI / 2), at(part(cyl(0.2, 0.2, 0.7, 10), "#fff", T.body), 0, 0.65, 1.55, Math.PI / 2), at(part(cyl(0.32, 0.32, 0.3, 12), "#2a2e36"), 0.6, 1.2, -0.5), at(part(cyl(0.05, 0.05, 2.0, 6), "#2a2e36"), -0.9, 1.9, -1.0)]);
}
export function turretY(kind: CarKind) { return kind === "heavy" ? 2.4 : 1.98; }
/** a stolen vehicle for you to drive: its body without wheels, where the wheels go, and (tanks) the turret */
export interface RideModel { body: G; wheels: { x: number; r: number; z: number; w: number }[]; L: number; W: number; turret: G | null; turretY: number; seatY: number }
export function rideModel(kind: CarKind): RideModel {
  WH = [];
  const tank = TANKS.has(kind), body = merge(carParts(kind, false, !tank)), info = CAR_INFO[kind];
  return { body, wheels: tank ? [] : WH.slice(), L: info.L, W: info.W, turret: tank ? turretModel(kind) : null, turretY: turretY(kind), seatY: Math.min(1.1, info.H * 0.45) };
}
/** a spinning wheel */
export function rideWheel(r: number, w = 0.4): G { return merge(wheel(r, w, "#d8dce4")); }

// ---------------------------------------------------------------- air units
export function chopperModel(low: boolean): G {
  return merge([
    at(part(sph(1, low ? 12 : 20, low ? 8 : 14), "#fff", T.body), 0, 0, 0, 0, 0, 0, 1.3, 1.1, 2.4),
    at(part(sph(1, 14, 10), "#0e1622", T.glass), 0, 0.25, 1.3, 0, 0, 0, 1.0, 0.8, 1.2),
    at(part(cyl(0.18, 0.4, 4.4, 8), "#fff", T.body), 0, 0.2, -3.6, Math.PI / 2),
    at(part(rbox(0.1, 1.3, 0.8, 0.04, 1), "#000", T.trim), 0, 0.8, -5.6),
    at(part(box(2.6, 0.1, 0.7), "#2a2e36"), 0, -0.2, 0.2),
    ...mirrorX([at(part(cyl(0.18, 0.18, 1.6, 8), "#000", T.trim), 1.5, -0.3, 0.3, Math.PI / 2), at(part(cyl(0.06, 0.06, 3.2, 6), "#2a2e36"), 0.75, -1.25, 0, Math.PI / 2)]),
    at(part(cyl(0.16, 0.2, 0.5, 8), "#2a2e36"), 0, 1.2, 0),
    at(part(rbox(0.6, 0.1, 0.2, 0.04, 1), "#ff2a3a", T.red), -0.3, 1.0, 0.9), at(part(rbox(0.6, 0.1, 0.2, 0.04, 1), "#2a6aff", T.blue), 0.3, 1.0, 0.9),
    at(part(box(0.9, 0.06, 0.06), "#000", T.glow), 0, -0.9, 1.4),
  ]);
}
export function rotorModel(r: number): G {
  return merge([at(part(box(r * 2, 0.05, 0.32), "#1c1e22"), 0, 0, 0), at(part(box(0.32, 0.05, r * 2), "#1c1e22"), 0, 0, 0), part(cyl(0.22, 0.22, 0.2, 8), "#2a2e36")]);
}
export function droneModel(low: boolean): G {
  const arms: G[] = [];
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2, x = Math.cos(a) * 1.1, z = Math.sin(a) * 1.1; arms.push(at(part(box(1.5, 0.12, 0.16), "#2a2e36"), x / 2, 0, z / 2, 0, -a, 0), at(part(cyl(0.55, 0.55, 0.04, low ? 10 : 16), "#fff", T.glow), x, 0.15, z), at(part(cyl(0.1, 0.1, 0.2, 8), "#1a1c22"), x, 0.05, z)); }
  return merge([at(part(sph(0.55, 12, 10), "#fff", T.body), 0, 0, 0, 0, 0, 0, 1, 0.55, 1.2), at(part(sph(0.18, 8, 6), "#ff2a3a", T.neon), 0, -0.15, 0.62), ...arms]);
}

// ---------------------------------------------------------------- the armored train
/** the locomotive, 14 m long, facing +z */
export function locoModel(low: boolean): G {
  const s = low ? 1 : 2;
  return merge([
    at(part(rbox(3.0, 0.5, 14, 0.1, 1), "#2a2e36"), 0, 1.05, 0),
    at(part(rbox(2.9, 2.6, 10.5, 0.4, s), "#fff", T.body), 0, 2.6, -1.4), at(part(rbox(2.9, 3.2, 3.6, 0.4, s), "#fff", T.body), 0, 2.9, 5.2),
    at(part(rbox(2.7, 0.9, 0.12, 0.08, 1), "#0e1622", T.glass), 0, 3.7, 7.02), ...mirrorX([at(part(rbox(0.1, 0.8, 2.2, 0.06, 1), "#0e1622", T.glass), 1.46, 3.6, 5.2)]),
    at(part(box(2.94, 0.4, 13.6), "#000", T.trim), 0, 1.9, -0.2), at(part(box(2.94, 0.14, 13.6), "#ffd23a", T.neon), 0, 2.25, -0.2),
    at(part(rbox(2.4, 0.6, 1.4, 0.2, 1), "#3a3e46", T.chrome), 0, 1.0, 7.4, 0.5, 0, 0),
    at(part(rbox(0.7, 0.3, 0.1, 0.06, 1), "#fff6dc", T.head), 0, 4.2, 7.0), ...mirrorX([at(part(rbox(0.4, 0.3, 0.1, 0.06, 1), "#fff6dc", T.head), 1.0, 1.7, 7.05)]),
    at(part(cyl(0.35, 0.45, 1.2, 10), "#2a2e36"), 0.6, 4.4, 1.5), at(part(cyl(0.35, 0.35, 0.8, 10), "#4a4e56", T.chrome), -0.6, 4.2, -2.5),
    ...mirrorX([0, 1, 2, 3, 4, 5].map((i) => at(part(cyl(0.55, 0.55, 0.3, 12), "#4a4e56", T.chrome), 1.2, 0.55, -5.4 + i * 2.2, 0, 0, Math.PI / 2))),
  ]);
}
/** an armored wagon, 12 m long: plated sides, gold strip, a gun turret on top */
export function wagonModel(low: boolean): G {
  const s = low ? 1 : 2;
  return merge([
    at(part(rbox(3.0, 0.5, 12, 0.1, 1), "#2a2e36"), 0, 1.05, 0),
    at(part(rbox(2.9, 2.8, 11.2, 0.3, s), "#fff", T.body), 0, 2.7, 0),
    ...mirrorX([...[0, 1, 2, 3].map((i) => at(part(rbox(0.12, 2.0, 2.4, 0.05, 1), "#4a4e56", T.chrome), 1.48, 2.6, -4.2 + i * 2.8)), ...[0, 1, 2, 3].map((i) => at(part(cyl(0.5, 0.5, 0.3, 12), "#4a4e56", T.chrome), 1.2, 0.55, -4.6 + i * (i < 2 ? 1.6 : 1.6) + (i >= 2 ? 6.0 : 0), 0, 0, Math.PI / 2))]),
    at(part(box(2.94, 0.3, 11.0), "#000", T.trim), 0, 1.6, 0), at(part(box(2.94, 0.14, 11.0), "#ffd23a", T.neon), 0, 4.0, 0),
    at(part(cyl(0.7, 0.8, 0.4, 14), "#2a2e36", T.chrome), 0, 4.3, 2.5), at(part(rbox(1.0, 0.5, 1.2, 0.12, 1), "#fff", T.trim), 0, 4.7, 2.5), at(part(cyl(0.08, 0.08, 1.4, 8), BLACK, T.chrome), 0, 4.75, 3.6, Math.PI / 2),
    at(part(rbox(1.6, 0.4, 2.2, 0.1, 1), "#d8b030", T.chrome), 0, 4.2, -2.6),
  ]);
}

// ---------------------------------------------------------------- bosses
export interface BossModel { body: G; top: G; topY: number; topZ: number; L: number; W: number; air: boolean; r: number; rotor?: number }
export function bossModel(kind: BossKind): BossModel {
  switch (kind) {
    case "juggernaut": {
      const P: G[] = [
        at(part(rbox(3.4, 2.6, 3.6, 0.3, 2), "#fff", T.body), 0, 2.2, 5.4), at(part(rbox(3.0, 1.2, 0.2, 0.08, 1), "#0e1622", T.glass), 0, 3.0, 7.2, -0.15),
        at(part(rbox(4.6, 1.4, 0.7, 0.15, 1), "#3a3e46", T.chrome), 0, 1.2, 7.6), at(part(rbox(3.6, 3.2, 9.5, 0.3, 2), "#fff", T.body), 0, 2.6, -2.2),
        at(part(box(3.66, 0.5, 9.0), "#000", T.glow), 0, 1.6, -2.2), at(part(box(3.0, 0.2, 2.6), "#ffd23a", T.neon), 0, 3.85, 5.4),
        ...mirrorX([...wheel(0.85, 0.7, "#ffd23a").map((g) => at(g, 1.55, 0.85, 5.6)), ...wheel(0.85, 0.7, "#ffd23a").map((g) => at(g, 1.65, 0.85, -0.5)), ...wheel(0.85, 0.7, "#ffd23a").map((g) => at(g, 1.65, 0.85, -4.6)),
          at(part(cyl(0.22, 0.22, 2.4, 10), "#d0d4dc", T.chrome), 1.75, 4.4, 4.2), at(part(rbox(0.2, 2.4, 8.4, 0.06, 1), "#4a4e56", T.chrome), 1.84, 2.8, -2.2),
          at(part(rbox(0.5, 0.2, 0.1, 0.04, 1), "#fff6dc", T.head), 1.2, 2.0, 7.25), at(part(rbox(0.4, 0.5, 0.1, 0.04, 1), "#ff1e2e", T.tail), 1.4, 1.6, -7.0)]),
      ];
      for (let i = 0; i < 7; i++) P.push(at(part(cone(0.2, 0.9, 6), "#d8dce4", T.chrome), -2.0 + i * 0.66, 1.2, 8.2, Math.PI / 2));
      const top = merge([part(cyl(1.1, 1.3, 0.6, 16), "#2a2e36", T.chrome), at(part(rbox(1.9, 1.0, 2.2, 0.2, 2), "#000", T.trim), 0, 0.7, 0), at(part(cyl(0.2, 0.24, 2.6, 10), "#1a1c20", T.chrome), -0.45, 0.75, 2.0, Math.PI / 2), at(part(cyl(0.2, 0.24, 2.6, 10), "#1a1c20", T.chrome), 0.45, 0.75, 2.0, Math.PI / 2)]);
      return { body: merge(P), top, topY: 4.2, topZ: -3.5, L: 16, W: 4.6, air: false, r: 6.5 };
    }
    case "gunship": {
      const P: G[] = [
        at(part(sph(1, 24, 16), "#fff", T.body), 0, 0, 0, 0, 0, 0, 2.2, 1.7, 4.4), at(part(sph(1, 18, 12), "#0e1622", T.glass), 0, 0.5, 2.6, 0, 0, 0, 1.6, 1.1, 1.9),
        at(part(cyl(0.35, 0.8, 8, 10), "#fff", T.body), 0, 0.4, -6.4, Math.PI / 2), at(part(rbox(0.2, 2.6, 1.6, 0.06, 1), "#000", T.trim), 0, 1.6, -10.2), at(part(rbox(3.2, 0.14, 1.0, 0.05, 1), "#000", T.trim), 0, 0.5, -10.0),
        at(part(box(7.4, 0.2, 1.6), "#2a2e36"), 0, -0.3, 0.2), at(part(box(4.6, 0.12, 0.12), "#000", T.glow), 0, -1.6, 1.0),
        ...mirrorX([at(part(cyl(0.45, 0.45, 2.6, 10), "#000", T.trim), 3.4, -0.6, 0.3, Math.PI / 2), at(part(cyl(0.45, 0.45, 2.6, 10), "#1a1c22"), 2.5, -0.6, 0.3, Math.PI / 2), at(part(cyl(0.1, 0.1, 6, 6), "#2a2e36"), 1.4, -2.1, 0, Math.PI / 2), at(part(sph(0.2, 8, 6), "#ff1e2e", T.tail), 3.7, -0.3, -0.6)]),
        at(part(cyl(0.3, 0.4, 0.9, 10), "#2a2e36"), 0, 2.0, 0),
      ];
      const top = rotorModel(9);
      return { body: merge(P), top, topY: 2.5, topZ: 0, L: 20, W: 8, air: true, r: 6, rotor: 9 };
    }
    case "ironclad": {
      const P: G[] = [
        at(part(rbox(5.0, 1.6, 9.0, 0.3, 2), "#fff", T.body), 0, 1.5, 0), at(part(rbox(4.2, 0.4, 8.2, 0.1, 1), "#000", T.glow), 0, 0.6, 0),
        ...mirrorX([at(part(rbox(1.3, 1.4, 9.6, 0.5, 2), "#22262c", T.rubber), 2.4, 0.75, 0), ...[-3.6, -1.8, 0, 1.8, 3.6].map((z) => at(part(cyl(0.5, 0.5, 1.36, 12), "#4a4e56", T.chrome), 2.4, 0.6, z, 0, 0, Math.PI / 2)), at(part(rbox(0.3, 0.6, 9.2, 0.1, 1), "#000", T.trim), 2.7, 1.9, 0)]),
        at(part(rbox(4.4, 0.6, 1.0, 0.1, 1), "#3a3e46", T.chrome), 0, 0.9, 4.7),
      ];
      const top = merge([at(part(rbox(3.6, 1.3, 3.8, 0.4, 2), "#fff", T.body), 0, 0.65, 0), at(part(cyl(0.3, 0.38, 5.2, 12), "#2a2e36", T.chrome), 0, 0.75, 3.8, Math.PI / 2), at(part(cyl(0.48, 0.48, 0.8, 12), "#1a1c20"), 0, 0.75, 6.4, Math.PI / 2), at(part(box(3.66, 0.3, 3.0), "#000", T.trim), 0, 0.7, -0.2), at(part(cyl(0.3, 0.3, 0.6, 10), "#2a2e36"), 1.0, 1.5, -0.8)]);
      return { body: merge(P), top, topY: 2.3, topZ: -0.4, L: 10, W: 5.2, air: false, r: 5.2 };
    }
    case "monster": {
      const P: G[] = [
        ...car({ L: 6.4, W: 3.4, H: 1.3, clear: 2.4, cabL: 2.6, cabW: 2.8, cabH: 1.1, cabZ: -0.5, wheelR: 1, axle: 1, stripe: true, nose: 0.85, noWheels: true }),
        ...mirrorX([...wheel(1.75, 1.4, "#ffd23a").map((g) => at(g, 2.3, 1.75, 2.4)), ...wheel(1.75, 1.4, "#ffd23a").map((g) => at(g, 2.3, 1.75, -2.4)), at(part(cyl(0.25, 0.25, 2.2, 10), "#d0d4dc", T.chrome), 1.3, 4.6, -1.8)]),
        at(part(box(3.0, 0.3, 5.6), "#2a2e36", T.chrome), 0, 2.1, 0), at(part(box(3.6, 0.1, 6.4), "#000", T.glow), 0, 2.3, 0),
      ];
      for (let i = 0; i < 6; i++) P.push(at(part(cone(0.22, 0.9, 6), "#d8dce4", T.chrome), -1.4 + i * 0.56, 2.9, 3.6, Math.PI / 2));
      const top = merge([part(cyl(0.6, 0.7, 0.4, 12), "#2a2e36", T.chrome), at(part(rbox(1.3, 0.7, 1.4, 0.15, 2), "#000", T.trim), 0, 0.5, 0), at(part(cyl(0.18, 0.18, 1.8, 8), "#1a1c20", T.chrome), 0, 0.55, 1.3, Math.PI / 2)]);
      return { body: merge(P), top, topY: 5.1, topZ: -1.6, L: 8, W: 6, air: false, r: 4.4 };
    }
    case "megatank": {
      const P: G[] = [...mirrorX(track(12, 2.0, 2.9, 1.5, 8)), at(part(rbox(4.4, 1.8, 11.4, 0.35, 2), "#fff", T.body), 0, 2.6, 0), at(part(rbox(4.6, 1.0, 2.2, 0.2, 1), "#fff", T.body), 0, 2.6, 5.4, 0.35, 0, 0), at(part(box(4.44, 0.3, 10.6), "#000", T.glow), 0, 1.9, 0), at(part(box(4.44, 0.18, 10.6), "#000", T.trim), 0, 3.4, -0.3)];
      P.push(...mirrorX([at(part(rbox(0.6, 1.4, 10.8, 0.1, 1), "#4a4e56", T.chrome), 3.7, 2.4, 0), at(part(rbox(1.1, 0.8, 1.6, 0.15, 1), "#2a2e36"), 1.6, 3.9, -4.4), at(part(cyl(0.12, 0.12, 1.6, 8), BLACK, T.chrome), 1.6, 4.0, -3.4, Math.PI / 2), at(part(rbox(0.6, 0.24, 0.1, 0.05, 1), "#fff6dc", T.head), 1.4, 2.8, 6.3)]));
      const top = merge([part(cyl(2.6, 2.9, 0.6, 20), "#fff", T.body), at(part(rbox(4.6, 1.8, 5.0, 0.5, 2), "#fff", T.body), 0, 1.2, -0.3), at(part(box(4.64, 0.2, 4.0), "#000", T.trim), 0, 1.5, -0.4), ...[-0.55, 0.55].map((x) => at(part(cyl(0.26, 0.32, 7.0, 12), "#2a2e36", T.chrome), x, 1.25, 5.5, Math.PI / 2)), ...[-0.55, 0.55].map((x) => at(part(cyl(0.38, 0.38, 0.8, 12), "#1a1c20"), x, 1.25, 9.0, Math.PI / 2)), at(part(cyl(0.5, 0.5, 0.5, 12), "#2a2e36"), 1.4, 2.3, -1.2), at(part(sph(0.4, 10, 8), "#ff2a3a", T.neon), -1.4, 2.4, -1.6)]);
      return { body: merge(P), top, topY: 3.7, topZ: -0.8, L: 13, W: 7.4, air: false, r: 6.2 };
    }
  }
}

// ---------------------------------------------------------------- hideout targets
export type RaidKind = "turret" | "shack" | "stash" | "mast";
export function raidModel(kind: RaidKind, low: boolean): G {
  switch (kind) {
    case "turret": return merge([part(cyl(1.6, 2.0, 1.4, low ? 10 : 18), "#3a3e46", T.chrome), at(part(cyl(1.3, 1.3, 0.3, low ? 10 : 18), "#000", T.glow), 0, 0.8, 0), at(part(rbox(1.8, 1.0, 2.2, 0.2, 2), "#fff", T.body), 0, 1.5, 0), at(part(cyl(0.16, 0.18, 2.4, 8), "#1a1c20", T.chrome), -0.35, 1.6, 1.8, Math.PI / 2), at(part(cyl(0.16, 0.18, 2.4, 8), "#1a1c20", T.chrome), 0.35, 1.6, 1.8, Math.PI / 2)]);
    case "shack": return merge([at(part(rbox(7, 4, 6, 0.2, 1), "#fff", T.body), 0, 2, 0), at(part(box(7.4, 0.5, 6.4), "#2a2e36"), 0, 4.2, 0), at(part(box(4.2, 3, 0.1), "#4a4e56", T.chrome), 0, 1.6, 3.02), at(part(box(4.6, 0.4, 0.12), "#000", T.glow), 0, 3.5, 3.06), at(part(cyl(0.5, 0.5, 1.0, 10), "#2a2e36"), 2.4, 4.9, 1.2)]);
    case "stash": {
      const P: G[] = [];
      for (let i = 0; i < 6; i++) P.push(at(part(rbox(1.6, 1.6, 1.6, 0.1, 1), i % 2 ? "#8a6a3a" : "#6a5a3a"), (i % 3) * 1.7 - 1.7, 0.8 + Math.floor(i / 3) * 1.6, Math.floor(i / 3) * 0.4));
      for (let i = 0; i < 3; i++) P.push(at(part(cyl(0.5, 0.5, 1.3, 10), "#fff", T.body), -2.4 + i * 0.4, 0.65, -1.6 - (i % 2) * 0.9), at(part(cyl(0.52, 0.52, 0.12, 10), "#000", T.glow), -2.4 + i * 0.4, 0.9, -1.6 - (i % 2) * 0.9));
      return merge(P);
    }
    case "mast": {
      const P: G[] = [part(rbox(2.4, 0.6, 2.4, 0.1, 1), "#3a3e46", T.chrome)];
      for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) P.push(at(part(cyl(0.08, 0.12, 12, 6), "#fff", T.body), x * 0.6, 6.2, z * 0.6, x * -0.02, 0, z * 0.02));
      for (let i = 0; i < 5; i++) P.push(at(part(torus(0.55 - i * 0.05, 0.05, 4, 10), "#000", T.trim), 0, 1.5 + i * 2.3, 0, Math.PI / 2));
      P.push(at(part(sph(0.35, 8, 6), "#ff2a3a", T.neon), 0, 12.4, 0), at(part(cyl(1.1, 0.2, 0.5, 10), "#fff", T.body), 0.6, 9.5, 0.6, 0.7, 0.3, 0));
      return merge(P);
    }
  }
}

// ---------------------------------------------------------------- pickups and job things
export type PickKind = "coin" | "cash" | "heart" | "wrench" | "power" | "crate" | "bag";
export function pickModel(kind: PickKind): G {
  switch (kind) {
    case "coin": return merge([at(part(cyl(0.62, 0.62, 0.16, 18), "#ffc42a", T.neon), 0, 0, 0, Math.PI / 2), at(part(cyl(0.44, 0.44, 0.2, 18), "#ffe27a", T.neon), 0, 0, 0, Math.PI / 2)]);
    case "cash": return merge([at(part(rbox(1.3, 0.5, 0.7, 0.08, 1), "#4ab86a"), 0, 0, 0), at(part(box(0.3, 0.52, 0.72), "#e8f4e0"), 0, 0, 0), at(part(rbox(1.3, 0.5, 0.7, 0.08, 1), "#3aa85a"), 0.1, 0.5, 0.05, 0, 0.3, 0), at(part(box(0.3, 0.52, 0.72), "#e8f4e0"), 0.1, 0.5, 0.05, 0, 0.3, 0)]);
    case "heart": return merge([at(part(sph(0.45, 14, 10), "#ff3a6a", T.neon), -0.3, 0.15, 0), at(part(sph(0.45, 14, 10), "#ff3a6a", T.neon), 0.3, 0.15, 0), at(part(cone(0.68, 0.9, 14), "#ff3a6a", T.neon), 0, -0.35, 0, Math.PI)]);
    case "wrench": return merge([at(part(rbox(0.26, 1.4, 0.16, 0.06, 1), "#d8dce4", T.chrome), 0, 0, 0, 0, 0, 0.6), at(part(torus(0.3, 0.1, 6, 12), "#d8dce4", T.chrome), -0.42, 0.62, 0, 0, 0, 0.6), at(part(sph(0.95, 12, 10), "#3affb0", T.glow), 0, 0, 0, 0, 0, 0, 1, 1, 0.08)]);
    case "power": return merge([part(rbox(1.1, 1.1, 1.1, 0.2, 2), "#fff", T.glow), at(part(rbox(1.18, 0.3, 1.18, 0.1, 1), "#1a1c22"), 0, 0, 0)]);
    case "crate": return merge([part(rbox(1.3, 1.0, 1.3, 0.12, 2), "#3a4a2a"), at(part(box(1.34, 0.22, 1.34), "#ff3a3a", T.neon), 0, 0.1, 0), at(part(sph(0.22, 8, 6), "#ffd23a", T.neon), 0, 0.6, 0)]);
    case "bag": return merge([at(part(sph(0.8, 14, 10), "#e8d6a8"), 0, 0, 0, 0, 0, 0, 1, 0.9, 1), at(part(cyl(0.25, 0.4, 0.4, 10), "#d8c498"), 0, 0.75, 0), at(part(torus(0.3, 0.07, 6, 12), "#8a6a3a"), 0, 0.68, 0, Math.PI / 2), at(part(cyl(0.36, 0.36, 0.04, 16), "#3aa85a", T.neon), 0, 0, 0.78, Math.PI / 2), at(part(box(0.08, 0.4, 0.06), "#e8f4e0", T.neon), 0, 0, 0.8)]);
  }
}
/** a glowing ring on the ground: drop-offs, the garage, rings, the paint shop */
export function ringModel(): G { return merge([at(part(torus(1, 0.06, 6, 48), "#fff", T.glow), 0, 0.1, 0, Math.PI / 2), at(part(cyl(1, 1, 0.04, 48), "#fff", T.glow), 0, 0.02, 0, 0, 0, 0, 1, 1, 1)]); }
/** the beacon arrow over a goal */
export function chevronModel(): G {
  const s = new THREE.Shape(); s.moveTo(0, 1.2); s.lineTo(1.0, 0); s.lineTo(0.45, 0); s.lineTo(0.45, -1.0); s.lineTo(-0.45, -1.0); s.lineTo(-0.45, 0); s.lineTo(-1.0, 0); s.closePath();
  return merge([at(part(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 }), "#fff", T.glow), 0, 0, -0.15)]);
}
export function bombModel(): G { return merge([at(part(rbox(1.6, 1.0, 1.1, 0.15, 2), "#3a3e46"), 0, 0.5, 0), at(part(box(0.9, 0.36, 0.05), "#ff2a3a", T.neon), 0, 0.7, 0.56), ...[-0.5, 0, 0.5].map((x) => at(part(cyl(0.16, 0.16, 1.0, 8), "#c8a040"), x, 1.05, 0, 0, 0, Math.PI / 2))]); }

// ---------------------------------------------------------------- people: you and the crowds
/** parts of a person carry a "limb" attribute: x = 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm; y = the
 *  height of the hip or shoulder it swings from. Paint: body = jacket / shirt, trim = trousers, 12 cap, 13 accent,
 *  14 skin, 15 hair (filled by the person material) */
export const PT = { cap: 12, acc: 13, skin: 14, hair: 15 } as const;
function limb(g: G, k: number, py: number): G {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k; a[i * 3 + 1] = py; a[i * 3 + 2] = 0; }
  g.setAttribute("limb", new THREE.BufferAttribute(a, 3));
  return g;
}
/** variant 0: you (cap, bomber jacket with a trim, sneakers, a gun in hand); 1: a passer-by; 2: a passer-by with a hat */
export function personModel(variant: 0 | 1 | 2): G {
  const P: G[] = [], hip = 0.94, sh = 1.56, seg = variant === 0 ? 2 : 1;
  const B = (g: G, color: string, tint: number, k = 0, py = 0) => P.push(limb(part(g, color, tint), k, py));
  // legs and shoes
  for (const [s, k] of [[-1, 1], [1, 2]] as [number, number][]) {
    B(at(rbox(0.24, 0.86, 0.26, 0.09, seg), 0.15 * s, 0.5, 0), "#fff", T.trim, k, hip);
    B(at(rbox(0.26, 0.14, 0.38, 0.06, 1), 0.15 * s, 0.07, 0.05), variant === 0 ? "#f4f4f4" : "#2a2a30", variant === 0 ? PT.acc : 0, k, hip);
  }
  // torso, belt, collar
  B(at(rbox(0.62, 0.66, 0.36, 0.14, seg), 0, 1.26, 0), "#fff", T.body);
  B(at(rbox(0.6, 0.1, 0.34, 0.04, 1), 0, 0.95, 0), "#1a1a1e", 0);
  if (variant === 0) { B(at(rbox(0.64, 0.12, 0.38, 0.05, 1), 0, 1.6, 0), "#fff", PT.acc); B(at(box(0.05, 0.56, 0.02), 0, 1.28, 0.19), "#d8d8d8", T.chrome); B(at(rbox(0.36, 0.42, 0.18, 0.08, 1), 0, 1.3, -0.26), "#2a2a30", 0); }
  // arms and hands (the right one holds a gun for you)
  for (const [s, k] of [[-1, 3], [1, 4]] as [number, number][]) {
    B(at(rbox(0.18, 0.62, 0.2, 0.08, seg), 0.42 * s, 1.22, 0), "#fff", T.body, k, sh);
    B(at(sph(0.1, 8, 6), 0.42 * s, 0.86, 0.02), "#fff", PT.skin, k, sh);
    if (variant === 0) B(at(rbox(0.2, 0.08, 0.2, 0.03, 1), 0.42 * s, 1.5, 0), "#fff", PT.acc, k, sh);
  }
  if (variant === 0) { B(at(rbox(0.1, 0.18, 0.4, 0.03, 1), 0.42, 0.82, 0.16), "#22242a", 0, 4, sh); B(at(box(0.06, 0.06, 0.2), 0.42, 0.88, 0.42), "#3a3e46", T.chrome, 4, sh); }
  // neck, head, hair, cap / hat
  B(at(cyl(0.09, 0.1, 0.12, 8), 0, 1.64, 0), "#fff", PT.skin);
  B(at(sph(0.24, variant === 0 ? 16 : 10, variant === 0 ? 12 : 8), 0, 1.86, 0, 0, 0, 0, 1, 1.08, 1), "#fff", PT.skin);
  B(at(sph(0.25, 10, 8), 0, 1.92, -0.04, 0, 0, 0, 1, 0.7, 1.02), "#fff", PT.hair);
  if (variant === 0) {
    B(at(sph(0.255, 14, 8, ), 0, 1.97, 0, 0, 0, 0, 1, 0.62, 1), "#fff", PT.cap);
    B(at(rbox(0.36, 0.04, 0.24, 0.02, 1), 0, 1.96, 0.24), "#fff", PT.cap);
    B(at(box(0.36, 0.04, 0.04), 0, 1.86, 0.235), "#0e1218", 0);
  } else if (variant === 2) {
    B(at(cyl(0.28, 0.28, 0.04, 14), 0, 2.0, 0), "#fff", T.trim);
    B(at(cyl(0.2, 0.22, 0.2, 12), 0, 2.1, 0), "#fff", T.trim);
  } else B(at(sph(0.13, 8, 6), 0, 1.98, -0.24), "#fff", PT.hair);
  return merge(P);
}

// ---------------------------------------------------------------- the army depot, chop shop and paint shop
/** an arched army hangar (open at +z) */
export function hangarModel(): G {
  const P: G[] = [];
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI; P.push(at(part(box(1.0, 0.25, 22), "#fff", T.body), Math.cos(a) * 9, Math.sin(a) * 7.5, 0, 0, 0, a - Math.PI / 2 + (i === 0 || i === 8 ? 0 : 0))); }
  P.push(at(part(cyl(9, 9, 22, 20, ), "#fff", T.body), 0, 0, 0, Math.PI / 2, 0, 0, 1, 1, 0.83));
  P.push(at(part(box(18.4, 7.6, 0.4), "#2a2e36"), 0, 3.8, -11));
  P.push(at(part(box(18.2, 0.3, 0.3), "#000", T.glow), 0, 0.15, 11.05), at(part(box(4, 1.2, 0.2), "#000", T.trim), 0, 6.6, 11.1), at(part(box(11, 5.6, 0.2), "#3a3e46", T.chrome), 0, 2.8, 11.12));
  for (let i = 0; i < 8; i++) P.push(at(part(box(11, 0.08, 0.26), "#2a2e36"), 0, 0.4 + i * 0.7, 11.2));
  return merge(P);
}
export function sandbagModel(): G { const P: G[] = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) P.push(at(part(rbox(0.9, 0.4, 0.55, 0.18, 1), r % 2 ? "#b89a6a" : "#a88a5a"), -2.4 + i * 0.95 + r * 0.48, 0.2 + r * 0.38, 0)); return merge(P); }
export function watchtowerModel(): G {
  const P: G[] = [];
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) P.push(at(part(cyl(0.12, 0.16, 9, 6), "#6a5a42"), x, 4.5, z));
  P.push(at(part(box(4, 0.3, 4), "#7a6a52"), 0, 9, 0), at(part(box(4, 1.2, 0.12), "#7a6a52"), 0, 9.7, 2), at(part(box(4, 1.2, 0.12), "#7a6a52"), 0, 9.7, -2), at(part(box(0.12, 1.2, 4), "#7a6a52"), 2, 9.7, 0), at(part(box(0.12, 1.2, 4), "#7a6a52"), -2, 9.7, 0));
  P.push(at(part(cone(3.2, 1.6, 4), "#4a5a32"), 0, 11.6, 0, 0, Math.PI / 4), at(part(cyl(0.3, 0.3, 0.5, 10), "#2a2e36"), 1.2, 10.4, 1.2), at(part(sph(0.22, 8, 6), "#fff6c0", T.neon), 1.2, 10.4, 1.5));
  return merge(P);
}
export function fenceModel(): G { return merge([at(part(box(8, 2.4, 0.06), "#9aa0a8", T.chrome), 0, 1.4, 0), ...[-4, 0, 4].map((x) => at(part(cyl(0.08, 0.08, 2.8, 6), "#6a6e76"), x, 1.4, 0)), at(part(box(8, 0.06, 0.3), "#6a6e76"), 0, 2.8, 0.1)]); }
export function flagModel(): G { return merge([at(part(cyl(0.08, 0.1, 10, 8), "#d8dce4", T.chrome), 0, 5, 0), at(part(box(0.06, 1.6, 2.6), "#fff", T.body), 0, 9, 1.35), at(part(box(0.07, 0.4, 2.6), "#000", T.trim), 0, 9.2, 1.35)]); }
/** the chop shop: a garage with a roll-up door, a glowing sign and tyres stacked by the door */
export function garageModel(): G {
  return merge([
    at(part(rbox(14, 6, 10, 0.2, 1), "#fff", T.body), 0, 3, 0), at(part(box(14.4, 0.6, 10.4), "#2a2e36"), 0, 6.2, 0),
    at(part(box(7, 4.4, 0.1), "#5a5e66", T.chrome), 0, 2.3, 5.02), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => at(part(box(7, 0.06, 0.12), "#3a3e46"), 0, 0.5 + i * 0.52, 5.06)),
    at(part(box(8, 1.2, 0.2), "#000", T.glow), 0, 5.2, 5.1), at(part(box(7.4, 0.12, 0.22), "#fff", T.neon), 0, 5.2, 5.2),
    ...[0, 1, 2].map((i) => at(part(torus(0.4, 0.18, 8, 14), "#1a1a1e"), 5.4, 0.2 + i * 0.36, 6, Math.PI / 2)),
  ]);
}
/** the paint shop: a spray booth with a glowing spray-can sign */
export function paintModel(): G {
  return merge([
    at(part(rbox(12, 5.6, 9, 0.2, 1), "#fff", T.body), 0, 2.8, 0), at(part(box(12.4, 0.5, 9.4), "#2a2e36"), 0, 5.8, 0),
    at(part(box(6.4, 4.2, 0.1), "#1a1c22"), 0, 2.2, 4.52), at(part(box(6.8, 0.2, 0.14), "#fff", T.glow), 0, 4.45, 4.55),
    at(part(cyl(0.7, 0.7, 2.4, 14), "#fff", T.glow), 4.3, 7.4, 3.6), at(part(cyl(0.3, 0.4, 0.4, 10), "#d8dce4", T.chrome), 4.3, 8.8, 3.6), at(part(box(0.3, 0.2, 0.2), "#d8dce4", T.chrome), 4.3, 9.0, 3.9),
    ...[0, 1, 2, 3, 4].map((i) => at(part(sph(0.22, 8, 6), ["#ff3a6a", "#ffd23a", "#3affb0", "#3a8aff", "#c07aff"][i], T.neon), 2.2 + i * 0.5, 7.6 + Math.sin(i) * 0.6, 3.6)),
  ]);
}

// ---------------------------------------------------------------- street furniture and trees
export function lampModel(neon: boolean): G {
  return merge([part(cyl(0.12, 0.16, 7, 8), "#3a3e46"), at(part(cyl(0.08, 0.08, 2.2, 6), "#3a3e46"), 0.9, 3.5, 0, 0, 0, Math.PI / 2 - 0.25), at(part(rbox(0.9, 0.22, 0.42, 0.08, 1), "#2a2e36"), 1.9, 3.75, 0), at(part(box(0.7, 0.06, 0.3), neon ? "#ff7ad8" : "#fff2c8", T.neon), 1.9, 3.62, 0)].map((g) => at(g, 0, 3.5, 0)));
}
export function signalModel(): G {
  return merge([part(cyl(0.12, 0.14, 5.4, 8), "#2a2e36"), at(part(cyl(0.08, 0.08, 4.6, 6), "#2a2e36"), 2.3, 2.6, 0, 0, 0, Math.PI / 2), at(part(rbox(0.5, 1.5, 0.5, 0.1, 1), "#1a1c22"), 4.2, 2.1, 0), at(part(sph(0.16, 6, 4), "#ff2a2a", T.neon), 4.2, 2.55, 0.26), at(part(sph(0.16, 6, 4), "#ffb02a"), 4.2, 2.1, 0.26), at(part(sph(0.16, 6, 4), "#2aff6a", T.neon), 4.2, 1.65, 0.26)].map((g) => at(g, 0, 2.7, 0)));
}
export function treeModel(kind: TreeKind, low: boolean): G {
  const s = low ? 7 : 10;
  switch (kind) {
    case "round": return merge([at(part(cyl(0.22, 0.32, 3, 7), "#6a4a32"), 0, 1.5, 0), at(part(sph(2.0, s, s - 2), "#4a9a4a"), 0, 4.2, 0), at(part(sph(1.5, s, s - 2), "#5ab05a"), 0.9, 4.9, 0.4), at(part(sph(1.4, s, s - 2), "#3e8a42"), -0.8, 4.6, -0.5)]);
    case "autumn": return merge([at(part(cyl(0.22, 0.32, 3, 7), "#5a3a2a"), 0, 1.5, 0), at(part(sph(2.0, s, s - 2), "#e08a2a"), 0, 4.2, 0), at(part(sph(1.5, s, s - 2), "#d85a2a"), 0.9, 4.9, 0.4), at(part(sph(1.4, s, s - 2), "#f0b03a"), -0.8, 4.6, -0.5)]);
    case "blossom": return merge([at(part(cyl(0.2, 0.3, 3, 7), "#5a3a3a"), 0, 1.5, 0, 0, 0, 0.1), at(part(sph(2.1, s, s - 2), "#ffb0d0"), 0.2, 4.2, 0), at(part(sph(1.5, s, s - 2), "#ff8ab8"), 1.1, 4.7, 0.3), at(part(sph(1.4, s, s - 2), "#ffd0e4"), -0.9, 4.5, -0.4)]);
    case "pine": return merge([at(part(cyl(0.2, 0.3, 2, 7), "#5a3a2a"), 0, 1, 0), at(part(cone(2.2, 3.2, s), "#2a6a4a"), 0, 3.0, 0), at(part(cone(1.7, 2.8, s), "#2f7a52"), 0, 4.6, 0), at(part(cone(1.1, 2.2, s), "#36845a"), 0, 6.0, 0), at(part(cone(1.0, 0.8, s), "#f4f8ff"), 0, 6.8, 0)]);
    case "palm": {
      const P: G[] = [];
      for (let i = 0; i < 6; i++) P.push(at(part(cyl(0.2 - i * 0.012, 0.24 - i * 0.012, 1.3, 7), i % 2 ? "#a8845a" : "#8a6a48"), i * 0.12, 0.65 + i * 1.25, 0, 0, 0, -0.06));
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; P.push(at(part(box(0.7, 0.08, 3.4), "#3aa04a"), 0.7 + Math.cos(a) * 1.5, 7.4, Math.sin(a) * 1.5, 0.35, -a + Math.PI / 2, 0)); }
      P.push(at(part(sph(0.4, 8, 6), "#6a4a2a"), 0.7, 7.5, 0));
      return merge(P);
    }
    case "cactus": return merge([at(part(cyl(0.45, 0.5, 4.2, 10), "#4a9a4a"), 0, 2.1, 0), at(part(sph(0.45, 10, 8), "#4a9a4a"), 0, 4.2, 0), ...mirrorX([at(part(cyl(0.3, 0.3, 1.6, 8), "#4a9a4a"), 0.8, 2.3, 0, 0, 0, Math.PI / 2), at(part(cyl(0.28, 0.28, 1.5, 8), "#4a9a4a"), 1.4, 3.0, 0), at(part(sph(0.28, 8, 6), "#4a9a4a"), 1.4, 3.75, 0)])]);
    case "jungle": return merge([at(part(cyl(0.28, 0.4, 5, 7), "#5a4030"), 0, 2.5, 0), at(part(sph(2.4, s, s - 2), "#2a8a3a"), 0, 6, 0, 0, 0, 0, 1, 0.7, 1), at(part(sph(1.8, s, s - 2), "#3aa04a"), 1.3, 5.4, 0.6, 0, 0, 0, 1, 0.7, 1), at(part(sph(1.6, s, s - 2), "#228032"), -1.2, 5.2, -0.7, 0, 0, 0, 1, 0.7, 1)]);
    case "neon": return merge([at(part(cyl(0.16, 0.24, 3.4, 7), "#2a2e3a"), 0, 1.7, 0), at(part(sph(1.6, s, s - 2), "#ff4ab0", T.neon), 0, 4.4, 0, 0, 0, 0, 1, 1.3, 1), at(part(torus(1.4, 0.06, 6, 20), "#2af0ff", T.neon), 0, 4.4, 0, Math.PI / 2)]);
  }
}
export function benchModel(): G { return merge([at(part(box(2.2, 0.12, 0.6), "#8a5a3a"), 0, 0.55, 0), at(part(box(2.2, 0.5, 0.1), "#8a5a3a"), 0, 0.85, -0.3), ...mirrorX([at(part(box(0.1, 0.55, 0.6), "#2a2e36"), 0.95, 0.27, 0)])]); }
export function hydrantModel(): G { return merge([at(part(cyl(0.22, 0.26, 0.8, 10), "#e83a2a"), 0, 0.4, 0), at(part(sph(0.24, 10, 8), "#e83a2a"), 0, 0.85, 0), at(part(cyl(0.08, 0.08, 0.6, 8), "#c8c8c8", T.chrome), 0, 0.55, 0, 0, 0, Math.PI / 2)]); }
export function binModel(): G { return merge([at(part(cyl(0.38, 0.32, 1.0, 10), "#2a6a4a"), 0, 0.5, 0), at(part(cyl(0.4, 0.4, 0.1, 10), "#1a4a32"), 0, 1.02, 0)]); }
export function coneModel(): G { return merge([at(part(cone(0.32, 0.9, 10), "#ff7a1a"), 0, 0.5, 0), at(part(cyl(0.2, 0.25, 0.14, 10), "#ffffff", T.neon), 0, 0.55, 0), at(part(box(0.8, 0.08, 0.8), "#ff7a1a"), 0, 0.04, 0)]); }
export function barrierModel(): G { return merge([at(part(rbox(4.4, 0.5, 0.3, 0.06, 1), "#fff", T.trim), 0, 1.0, 0), at(part(box(4.42, 0.2, 0.32), "#000", T.glow), 0, 1.05, 0), ...mirrorX([at(part(box(0.2, 1.1, 0.8), "#2a2e36"), 1.9, 0.55, 0)])]); }
export function rampModel(): G {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(7, 0); s.lineTo(7, 1.9); s.lineTo(6.2, 1.9); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 5.4, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(-2.7, 0, -3.5);
  return merge([part(g, "#ffd23a", 0, true), at(part(box(5.5, 0.05, 0.5), "#1a1c22"), 0, 1.92, 3.25)]);
}
export function stopModel(): G { return merge([at(part(box(4, 0.12, 1.6), "#2a2e36"), 0, 2.6, 0), at(part(box(4, 2.4, 0.06), "#a8d8ff", T.glass), 0, 1.3, -0.75), ...mirrorX([at(part(box(0.1, 2.6, 0.1), "#2a2e36"), 1.95, 1.3, 0.7)]), at(part(box(3.6, 0.1, 0.5), "#8a5a3a"), 0, 0.55, -0.4), at(part(box(1.4, 1.8, 0.08), "#fff4c0", T.neon), 1.2, 1.4, -0.7)]); }
export function acModel(): G { return merge([part(rbox(2.4, 1.2, 1.8, 0.1, 1), "#b8bcc4"), at(part(cyl(0.6, 0.6, 0.1, 12), "#3a3e46"), 0, 0.62, 0)]); }
export function waterTankModel(): G { return merge([at(part(cyl(1.4, 1.4, 2.6, 12), "#8a6a4a"), 0, 3.0, 0), at(part(cone(1.6, 0.9, 12), "#6a4a32"), 0, 4.75, 0), ...[0, 1, 2, 3].map((k) => at(part(cyl(0.08, 0.08, 1.8, 6), "#3a3e46"), Math.cos(k * 1.57) * 1.0, 0.9, Math.sin(k * 1.57) * 1.0))]); }
export function antennaModel(): G { return merge([part(cyl(0.08, 0.12, 6, 6), "#c8ccd4", T.chrome), at(part(sph(0.18, 8, 6), "#ff2a2a", T.neon), 0, 3.05, 0)].map((g) => at(g, 0, 3, 0))); }
export function signModel(): G { return merge([part(rbox(1, 1, 0.24, 0.06, 1), "#fff", T.glow), at(part(rbox(1.06, 1.06, 0.16, 0.06, 1), "#16141e"), 0, 0, -0.06)]); }
/** a shipping container: body colour walls with ribs in the trim colour */
export function containerModel(): G { const P: G[] = [part(box(2.5, 2.6, 6.1), "#fff", T.body)]; for (let i = 0; i < 12; i++) P.push(at(part(box(2.56, 2.3, 0.12), "#000", T.trim), 0, 0, -2.8 + i * 0.5)); return merge(P.map((g) => at(g, 0, 1.3, 0))); }
/** a rail sleeper with its two rails (one 2 m piece of track, laid end to end along the loop) */
export function trackModel(): G { return merge([at(part(box(3.4, 0.18, 0.5), "#5a4a3a"), 0, 0.09, 0), ...[-0.75, 0.75].map((x) => at(part(box(0.14, 0.16, 2.02), "#a8acb4", T.chrome), x, 0.26, 0))]); }
