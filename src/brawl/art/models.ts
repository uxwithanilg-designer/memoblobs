// Every model in Skybrawl Aces, built from the faceted kit: the twelve airframes (biplane, triplane, parasol, gull
// wing, racer, low-wing fighter, seaplane, twin-boom, heavy twin, canard pusher, swept jet, rocket plane), each with
// its pilot in goggles, roundels, struts, wheels or floats; bombers, barrage balloons and blimps; the things on the
// ground and the sea (flak guns, hangars, fuel tanks, radar dishes, gunboats, freighters, destroyers); the five
// bosses (a sky whale, a six-engine flying boat, a flying-wing fortress, an airship carrier, a battleship) and their
// weak points; the pickups and rings; and the scenery (trees, farms, windmills, lighthouses, towers, icebergs, rigs).
// Planes paint their main parts "@a" and trim "@b", so each pilot flies their own colours.
import * as THREE from "three";
import { box, cone, cyl, hull, ico, merge, mirror, paint, plate, sph, tor, wing, at, shadeY, type G } from "./kit";
import type { FrameId } from "../gear";
import type { BossKind, PropKind, Sky } from "../skies";

const P2 = Math.PI / 2;
const WOOD = "#6A4A32", METAL = "#5A6068", DARK = "#2A2C32", TIRE = "#1E1E22", GLASS = "#5AB8E8", SKIN = "#E8B48C", LEATHER = "#6A4428";

// ---------------------------------------------------------------- shared plane parts
function pilot(y: number, z: number): G[] {
  return [
    sph(0.36, SKIN, 0, y, z, 1, 1, 1, 6),
    sph(0.41, LEATHER, 0, y + 0.07, z - 0.05, 1, 0.9, 1.08, 6),
    box(0.74, 0.12, 0.16, DARK, 0, y + 0.06, z + 0.27),
    cyl(0.12, 0.12, 0.1, "#9AE0FF", 0.15, y + 0.06, z + 0.34, P2), cyl(0.12, 0.12, 0.1, "#9AE0FF", -0.15, y + 0.06, z + 0.34, P2),
    box(0.16, 0.08, 1.1, "#F4F0E8", 0.22, y - 0.32, z - 0.62, 0.25, 0.2, 0),
    box(0.62, 0.42, 0.5, LEATHER, 0, y - 0.48, z - 0.05),
  ];
}
function roundel(x: number, y: number, z: number, r: number): G[] {
  return [cyl(r, r, 0.04, "@b", x, y, z, 0, 0, 0, 10), cyl(r * 0.66, r * 0.66, 0.05, "#F4F4F4", x, y + 0.01, z, 0, 0, 0, 10), cyl(r * 0.32, r * 0.32, 0.06, "@a", x, y + 0.02, z, 0, 0, 0, 10)];
}
function wheels(x: number, y: number, z: number, r: number, strut = 1.0): G[] {
  return mirror([box(0.09, strut, 0.09, METAL, x * 0.7, y + strut / 2 + r * 0.3, z, 0, 0, 0.35), cyl(r, r, r * 0.55, TIRE, x, y, z, 0, 0, P2, 8), cyl(r * 0.45, r * 0.45, r * 0.6, "@b", x, y, z, 0, 0, P2, 6)]);
}
/** a vertical fin with a rudder in the trim colour */
function fin(h: number, root: number, tip: number, sweep: number, x: number, y: number, z: number): G[] {
  const pts: [number, number][] = [[0, root / 2], [h, root / 2 - sweep], [h, root / 2 - sweep - tip], [0, -root / 2]];
  const rud: [number, number][] = [[h * 0.15, -root / 2 + root * 0.35], [h * 0.95, root / 2 - sweep - tip + tip * 0.3], [h, root / 2 - sweep - tip], [0, -root / 2]];
  return [plate(pts, 0.14, "@a", x, y, z, 0, 0, P2), plate(rud, 0.16, "@b", x, y, z - 0.02, 0, 0, P2)];
}
function tailplane(span: number, root: number, tip: number, sweep: number, y: number, z: number, c = "@a"): G[] { return mirror([wing(0, span, root, tip, sweep, 0.12, c, y, z)]); }
function exhaust(x: number, y: number, z: number): G { return cyl(0.1, 0.13, 0.5, DARK, x, y, z, P2 * 0.7, 0, 0, 5); }

export interface Airframe { geo: G; props: { x: number; y: number; z: number; r: number }[]; jets: { x: number; y: number; z: number; r: number }[]; guns: [number, number, number][] }

/** one airframe: nose toward +z, wings along x, about 7-15 m across */
export function frameGeo(id: FrameId): Airframe {
  const p: G[] = [];
  let props: Airframe["props"] = [], jets: Airframe["jets"] = [], guns: Airframe["guns"] = [];
  switch (id) {
    case "sparrow": {
      p.push(hull([[0.12, -3.7], [0.42, -2.8], [0.74, -1.0], [0.84, 0.6], [0.84, 2.2], [0.7, 2.9], [0.52, 3.1]], "@a"));
      p.push(cyl(0.8, 0.84, 0.6, "@b", 0, 0, 2.75, P2), cyl(0.62, 0.62, 0.1, DARK, 0, 0, 3.08, P2), cone(0.28, 0.6, "@b", 0, 0, 3.4, P2));
      p.push(...mirror([wing(0, 4.6, 1.6, 1.3, 0.1, 0.16, "@a", 1.55, 0.6), wing(0.5, 4.2, 1.45, 1.2, 0.05, 0.16, "@a", -0.55, 0.3)]));
      p.push(...mirror([box(0.1, 2.0, 0.1, WOOD, 3.4, 0.5, 0.9), box(0.1, 2.0, 0.1, WOOD, 3.4, 0.5, -0.2), box(0.08, 1.0, 0.08, WOOD, 0.5, 1.05, 1.0, 0, 0, -0.3), box(0.08, 1.0, 0.08, WOOD, 0.5, 1.05, 0.1, 0, 0, -0.3), box(0.03, 2.5, 0.03, "#D8D8D8", 2.0, 0.5, 0.35, 0, 0, 0.95)]));
      p.push(...roundel(3.0, 1.66, 0.55, 0.62), ...roundel(-3.0, 1.66, 0.55, 0.62));
      p.push(...tailplane(1.9, 1.3, 0.8, 0.2, 0.15, -3.2), ...fin(1.5, 1.4, 0.7, 0.5, 0, 0.3, -3.1));
      p.push(...wheels(0.9, -1.5, 1.3, 0.38), box(0.08, 0.5, 0.08, METAL, 0, -0.5, -3.3, 0.6));
      p.push(box(1.0, 0.18, 1.3, DARK, 0, 0.74, -0.5), box(0.9, 0.42, 0.06, GLASS, 0, 0.98, 0.25, -0.35), ...pilot(1.1, -0.5));
      p.push(exhaust(0.65, 0.3, 2.2), exhaust(-0.65, 0.3, 2.2));
      props = [{ x: 0, y: 0, z: 3.6, r: 1.6 }]; guns = [[0.3, 0.75, 2.4], [-0.3, 0.75, 2.4]];
      break;
    }
    case "finch": {
      p.push(hull([[0.1, -3.2], [0.4, -2.4], [0.7, -0.8], [0.8, 0.6], [0.8, 2.0], [0.62, 2.6], [0.45, 2.75]], "@a"));
      p.push(cyl(0.76, 0.8, 0.5, "@b", 0, 0, 2.45, P2), cone(0.26, 0.5, "@b", 0, 0, 3.0, P2));
      p.push(...mirror([wing(0, 4.0, 1.1, 0.9, 0, 0.14, "@a", 1.75, 0.5), wing(0.4, 3.9, 1.1, 0.9, 0, 0.14, "@a", 0.6, 0.45), wing(0.6, 3.7, 1.05, 0.85, 0, 0.14, "@a", -0.6, 0.4)]));
      p.push(...mirror([box(0.09, 2.5, 0.09, WOOD, 3.0, 0.55, 0.6), box(0.08, 1.1, 0.08, WOOD, 0.45, 1.2, 0.7, 0, 0, -0.25)]));
      p.push(...roundel(2.7, 1.85, 0.45, 0.5), ...roundel(-2.7, 1.85, 0.45, 0.5));
      p.push(...tailplane(1.6, 1.1, 0.7, 0.15, 0.1, -2.8), ...fin(1.4, 1.2, 0.6, 0.5, 0, 0.3, -2.7));
      p.push(...wheels(0.85, -1.45, 1.2, 0.34), box(1.0, 0.16, 1.1, DARK, 0, 0.72, -0.4), ...pilot(1.05, -0.45));
      props = [{ x: 0, y: 0, z: 3.15, r: 1.4 }]; guns = [[0.28, 0.7, 2.0], [-0.28, 0.7, 2.0]];
      break;
    }
    case "swift": {
      p.push(hull([[0.12, -3.9], [0.45, -2.8], [0.78, -0.8], [0.85, 0.8], [0.82, 2.4], [0.6, 3.2]], "@a"));
      p.push(cyl(0.82, 0.86, 0.7, DARK, 0, 0, 2.9, P2), cone(0.3, 0.6, "@b", 0, 0, 3.5, P2));
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; p.push(cyl(0.16, 0.2, 0.5, METAL, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 3.05, P2, 0, 0, 5)); }
      p.push(...mirror([wing(0, 5.0, 1.7, 1.3, 0.25, 0.18, "@a", 1.9, 0.4), box(0.08, 1.4, 0.08, METAL, 0.7, 1.25, 0.8, 0, 0, -0.45), box(0.08, 2.6, 0.08, METAL, 1.8, 0.7, 0.4, 0, 0, -0.95)]));
      p.push(...roundel(3.4, 2.02, 0.2, 0.62), ...roundel(-3.4, 2.02, 0.2, 0.62), box(1.2, 0.14, 1.7, "@b", 0, 1.98, 0.4));
      p.push(...tailplane(2.0, 1.3, 0.8, 0.3, 0.2, -3.4), ...fin(1.6, 1.5, 0.7, 0.6, 0, 0.35, -3.3));
      p.push(...wheels(0.95, -1.5, 1.3, 0.4), box(1.0, 0.16, 1.2, DARK, 0, 0.78, -0.6), ...pilot(1.1, -0.6));
      props = [{ x: 0, y: 0, z: 3.7, r: 1.7 }]; guns = [[0.3, 0.8, 2.6], [-0.3, 0.8, 2.6]];
      break;
    }
    case "gull": {
      p.push(hull([[0.12, -4.2], [0.5, -3.0], [0.82, -1.0], [0.92, 1.0], [0.88, 2.6], [0.62, 3.5]], "@a"));
      p.push(cyl(0.88, 0.92, 0.8, "@b", 0, 0, 3.1, P2), cone(0.32, 0.7, "@b", 0, 0, 3.75, P2));
      // the gull wing: a short root bent up, the outer panel bent down
      p.push(...mirror([wing(0, 1.8, 2.0, 1.8, 0.05, 0.2, "@a", -0.2, 0.4, 0.42), wing(1.65, 5.4, 1.8, 1.1, 0.35, 0.18, "@a", 0.25, 0.4, -0.08)]));
      p.push(...roundel(3.8, 0.32, 0.1, 0.58), ...roundel(-3.8, 0.32, 0.1, 0.58));
      p.push(...tailplane(2.1, 1.4, 0.8, 0.3, 0.25, -3.7), ...fin(1.7, 1.6, 0.7, 0.6, 0, 0.4, -3.6));
      p.push(...wheels(1.6, -1.25, 1.0, 0.42, 0.8), sph(0.72, GLASS, 0, 0.82, -0.3, 0.9, 0.7, 1.8, 7), ...pilot(0.92, -0.3));
      p.push(exhaust(0.7, 0.2, 2.4), exhaust(-0.7, 0.2, 2.4));
      props = [{ x: 0, y: 0, z: 3.95, r: 1.75 }]; guns = [[2.4, 0.1, 1.4], [-2.4, 0.1, 1.4]];
      break;
    }
    case "hornet": {
      p.push(hull([[0.1, -3.8], [0.45, -2.8], [0.75, -1.0], [0.95, 0.6], [1.0, 2.0], [0.88, 3.0], [0.5, 3.5]], "@a"));
      p.push(box(0.12, 0.12, 6.4, "@b", 0, 0.95, -0.4), box(0.12, 0.12, 6.4, "@b", 0, -0.95, -0.2));
      p.push(cone(0.42, 0.9, "@b", 0, 0, 3.85, P2));
      p.push(...mirror([wing(0.3, 4.0, 1.9, 1.0, 0.3, 0.16, "@a", -0.5, 0.6, 0.06), wing(3.6, 4.05, 1.0, 0.6, 0, 0.18, "@b", -0.28, 0.25, 0.06)]));
      p.push(...tailplane(1.7, 1.2, 0.7, 0.3, 0.15, -3.3), ...fin(1.9, 1.7, 0.6, 0.9, 0, 0.4, -3.2));
      p.push(...mirror([box(0.3, 0.5, 1.2, "#C8C8D0", 0.3, -1.15, 1.0), cyl(0.36, 0.36, 0.25, TIRE, 0.45, -1.5, 1.0, 0, 0, P2)]));
      p.push(sph(0.6, GLASS, 0, 0.85, -0.9, 0.85, 0.65, 1.6, 7), ...pilot(0.95, -0.9));
      for (let k = 0; k < 4; k++) p.push(exhaust(0.8, 0.35 - k * 0.22, 2.2 - k * 0.3), exhaust(-0.8, 0.35 - k * 0.22, 2.2 - k * 0.3));
      props = [{ x: 0, y: 0, z: 4.1, r: 1.55 }]; guns = [[0.3, 0.6, 2.8], [-0.3, 0.6, 2.8]];
      break;
    }
    case "falcon": {
      p.push(hull([[0.12, -4.6], [0.5, -3.3], [0.85, -1.0], [0.95, 1.0], [0.9, 3.0], [0.62, 4.1]], "@a"));
      p.push(cyl(0.68, 0.9, 1.1, "@a", 0, 0, 3.9, P2), cone(0.34, 0.75, "@b", 0, 0, 4.7, P2), box(0.5, 0.36, 1.3, DARK, 0, -0.75, 2.4));
      p.push(...mirror([wing(0.3, 5.5, 2.4, 1.0, 0.6, 0.2, "@a", -0.45, 0.6, 0.1), wing(4.6, 5.55, 1.1, 0.7, 0.1, 0.21, "@b", -0.05, 0.05, 0.1)]));
      p.push(...roundel(3.4, -0.08, 0.2, 0.55), ...roundel(-3.4, -0.08, 0.2, 0.55));
      p.push(...tailplane(2.3, 1.5, 0.8, 0.4, 0.15, -4.1), ...fin(1.9, 1.8, 0.8, 0.8, 0, 0.35, -4.0));
      p.push(...wheels(1.9, -1.4, 1.0, 0.42, 0.9), sph(0.7, GLASS, 0, 0.82, -0.4, 0.88, 0.7, 2.0, 7), box(0.1, 0.5, 2.4, "@b", 0, 0.95, 0.9), ...pilot(0.92, -0.4));
      for (let k = 0; k < 3; k++) p.push(exhaust(0.82, 0.25 - k * 0.2, 3.0 - k * 0.35), exhaust(-0.82, 0.25 - k * 0.2, 3.0 - k * 0.35));
      props = [{ x: 0, y: 0, z: 5.0, r: 1.8 }]; guns = [[2.6, -0.4, 1.6], [-2.6, -0.4, 1.6], [3.0, -0.35, 1.5], [-3.0, -0.35, 1.5]];
      break;
    }
    case "pelican": {
      p.push(hull([[0.14, -4.4], [0.55, -3.2], [0.95, -1.0], [1.05, 1.0], [1.0, 2.6], [0.7, 3.6]], "@a"));
      p.push(cyl(0.96, 1.0, 0.8, "@b", 0, 0.05, 3.3, P2), cone(0.34, 0.6, "@b", 0, 0.05, 3.95, P2));
      p.push(...mirror([wing(0, 6.0, 2.0, 1.4, 0.2, 0.2, "@a", 1.3, 0.4)]));
      p.push(...roundel(4.2, 1.42, 0.2, 0.7), ...roundel(-4.2, 1.42, 0.2, 0.7));
      // floats on struts
      p.push(...mirror([hull([[0.05, -2.6], [0.36, -1.8], [0.44, 0.2], [0.36, 1.8], [0.1, 2.6]], "#F4F2EC", 1.55, -2.1, 0.6, 6, 0.8), box(0.09, 1.4, 0.09, METAL, 1.4, -1.2, 1.4, 0, 0, 0.1), box(0.09, 1.4, 0.09, METAL, 1.4, -1.2, -0.2, 0, 0, 0.1), box(0.08, 2.4, 0.08, METAL, 2.4, 0.0, 0.5, 0, 0, -0.7)]));
      p.push(...tailplane(2.4, 1.5, 0.9, 0.3, 0.6, -3.9), ...fin(2.0, 1.8, 0.8, 0.7, 0, 0.6, -3.8));
      p.push(box(1.3, 0.8, 1.6, GLASS, 0, 0.9, 0.9, 0.12), box(1.2, 0.18, 2.6, DARK, 0, 0.98, -1.0), ...pilot(1.18, -0.9), sph(0.5, METAL, 0, 1.2, -2.6, 1, 0.6, 1, 6));
      props = [{ x: 0, y: 0.05, z: 4.15, r: 1.8 }]; guns = [[0.4, 0.8, 3.0], [-0.4, 0.8, 3.0]];
      break;
    }
    case "mantis": {
      p.push(hull([[0.3, -1.6], [0.8, -0.8], [0.95, 0.8], [0.85, 2.4], [0.5, 3.4]], "@a"));
      p.push(cone(0.36, 0.7, "@b", 0, 0, 3.75, P2), sph(0.7, GLASS, 0, 0.72, 0.6, 0.85, 0.7, 1.7, 7), ...pilot(0.85, 0.5));
      p.push(...mirror([wing(0, 6.0, 2.3, 1.1, 0.4, 0.2, "@a", -0.1, 0.2, 0.04), hull([[0.1, -5.6], [0.32, -4.4], [0.46, -1.0], [0.5, 1.0], [0.3, 2.2]], "@a", 2.0, -0.05, -0.4, 6), ...fin(1.5, 1.6, 0.8, 0.5, 2.0, 0.2, -5.0)]));
      p.push(box(4.2, 0.12, 1.4, "@a", 0, 0.9, -5.3), box(4.2, 0.14, 0.5, "@b", 0, 0.92, -5.75));
      p.push(...roundel(4.4, 0.06, 0.1, 0.55), ...roundel(-4.4, 0.06, 0.1, 0.55));
      p.push(...wheels(2.0, -1.3, 0.4, 0.4, 0.8), cyl(0.5, 0.6, 0.6, DARK, 0, 0, -1.9, P2, 0, 0, 8));
      props = [{ x: 0, y: 0, z: -2.3, r: 1.9 }]; guns = [[0.3, 0.3, 3.3], [-0.3, 0.3, 3.3], [0.0, -0.3, 3.3]];
      break;
    }
    case "bison": {
      p.push(hull([[0.16, -5.6], [0.55, -4.2], [0.95, -1.4], [1.05, 1.0], [1.0, 3.0], [0.7, 4.4]], "@a"));
      p.push(sph(0.78, GLASS, 0, 0.1, 4.2, 0.9, 0.85, 1.0, 7), sph(0.7, GLASS, 0, 0.82, 1.4, 0.95, 0.7, 2.0, 7), ...pilot(0.92, 1.3));
      p.push(...mirror([wing(0, 7.6, 3.0, 1.2, 0.7, 0.24, "@a", -0.2, 0.6, 0.05), hull([[0.1, -2.4], [0.62, -1.2], [0.74, 0.8], [0.7, 2.2], [0.5, 2.6]], "@a", 2.8, 0.05, 0.6, 8), cyl(0.7, 0.74, 0.5, "@b", 2.8, 0.05, 2.9, P2), cone(0.28, 0.55, "@b", 2.8, 0.05, 3.35, P2)]));
      p.push(...roundel(5.2, 0.05, 0.3, 0.6), ...roundel(-5.2, 0.05, 0.3, 0.6));
      p.push(...tailplane(3.2, 1.8, 1.0, 0.4, 0.4, -5.0), ...mirror([...fin(1.9, 1.6, 0.8, 0.6, 3.0, 0.4, -5.1)]));
      p.push(...wheels(2.8, -1.5, 0.9, 0.48, 1.0));
      props = [{ x: 2.8, y: 0.05, z: 3.55, r: 1.9 }, { x: -2.8, y: 0.05, z: 3.55, r: 1.9 }]; guns = [[0.3, -0.3, 4.4], [-0.3, -0.3, 4.4], [0, 0.5, 4.3]];
      break;
    }
    case "dart": {
      p.push(hull([[0.4, -3.6], [0.85, -2.4], [0.95, 0.0], [0.82, 2.4], [0.4, 4.4]], "@a"));
      p.push(sph(0.7, GLASS, 0, 0.7, 1.0, 0.82, 0.7, 1.9, 7), ...pilot(0.82, 0.9));
      p.push(...mirror([wing(0.5, 5.4, 3.2, 1.3, 2.0, 0.2, "@a", 0, -2.0, 0.04), ...fin(1.6, 1.4, 0.7, 0.8, 5.2, 0.1, -3.4), wing(0.4, 2.0, 1.0, 0.6, 0.2, 0.12, "@b", 0.2, 3.6)]));
      p.push(...roundel(3.6, 0.15, -2.6, 0.55), ...roundel(-3.6, 0.15, -2.6, 0.55));
      p.push(cyl(0.62, 0.7, 0.6, DARK, 0, 0, -3.8, P2), ...mirror([box(0.08, 1.0, 0.08, METAL, 0.8, -1.0, -0.4, 0, 0, 0.3), cyl(0.36, 0.36, 0.25, TIRE, 1.0, -1.5, -0.4, 0, 0, P2)]), box(0.08, 1.0, 0.08, METAL, 0, -0.95, 3.2), cyl(0.3, 0.3, 0.22, TIRE, 0, -1.45, 3.2, 0, 0, P2));
      props = [{ x: 0, y: 0, z: -4.2, r: 1.8 }]; guns = [[0.3, 0, 4.0], [-0.3, 0, 4.0], [0.5, 0.2, 3.8], [-0.5, 0.2, 3.8]];
      break;
    }
    case "arrow": {
      p.push(hull([[0.55, -5.4], [0.9, -3.4], [1.0, 0.0], [0.9, 2.6], [0.6, 4.4], [0.1, 5.6]], "@a"));
      p.push(cyl(0.6, 0.6, 0.4, DARK, 0, 0, -5.4, P2), sph(0.62, GLASS, 0, 0.78, 2.2, 0.8, 0.65, 1.9, 7), ...pilot(0.86, 2.1));
      p.push(...mirror([wing(0.6, 5.0, 3.6, 1.0, 3.2, 0.2, "@a", -0.1, 0.2, -0.03), wing(3.9, 5.05, 1.4, 0.9, 0.6, 0.22, "@b", -0.06, -1.9, -0.03), tailplane(2.2, 1.6, 0.6, 1.2, 0.25, -4.6)[0], box(0.5, 0.5, 1.6, DARK, 0.85, -0.2, 2.0)]));
      p.push(...fin(2.4, 2.6, 0.9, 1.8, 0, 0.5, -4.2));
      p.push(...roundel(3.0, 0.05, -0.6, 0.5), ...roundel(-3.0, 0.05, -0.6, 0.5));
      jets = [{ x: 0, y: 0, z: -5.7, r: 0.55 }]; guns = [[0.5, -0.2, 3.6], [-0.5, -0.2, 3.6]];
      break;
    }
    case "comet": {
      p.push(hull([[0.6, -4.6], [0.9, -3.0], [1.0, 0.0], [0.85, 2.6], [0.45, 4.2], [0.05, 5.2]], "@a"));
      p.push(cyl(0.65, 0.5, 0.6, DARK, 0, 0, -4.8, P2), sph(0.62, GLASS, 0, 0.75, 1.6, 0.8, 0.62, 1.8, 7), ...pilot(0.84, 1.5));
      // a stubby delta and a tall swept fin
      p.push(...mirror([plate([[0.6, 2.2], [4.6, -3.0], [4.6, -3.8], [0.6, -4.2]], 0.22, "@a", 0, -0.15, 0), plate([[3.6, -1.6], [4.6, -3.0], [4.6, -3.8], [3.6, -3.6]], 0.24, "@b", 0, -0.14, 0)]));
      p.push(...fin(2.6, 3.4, 1.1, 2.4, 0, 0.5, -3.0), box(0.2, 0.2, 4.0, "@b", 0, 1.02, 0.0));
      p.push(...roundel(2.4, 0.0, -1.6, 0.48), ...roundel(-2.4, 0.0, -1.6, 0.48));
      jets = [{ x: 0, y: 0, z: -5.1, r: 0.6 }]; guns = [[0.6, -0.1, 3.0], [-0.6, -0.1, 3.0]];
      break;
    }
  }
  const geo = merge(p);
  shadeY(geo, -1.6, 1.2, 0.72);
  return { geo, props, jets, guns };
}
/** two (or three) wooden blades and a hub, spinning about z */
export function propGeo(blades = 2): G {
  const p: G[] = [cone(0.18, 0.4, DARK, 0, 0, 0.12, P2, 0, 0, 6)];
  for (let i = 0; i < blades; i++) { const a = (i / blades) * Math.PI * 2; p.push(at(merge([box(0.2, 1, 0.06, WOOD, 0, 0.5, 0), box(0.21, 0.14, 0.07, "#F2C230", 0, 0.94, 0)]), 0, 0, 0, 0, 0.25, a)); }
  return merge(p);
}
/** the blur of a spinning propeller (unit radius, faces +z) */
export function discGeo(): G { return paint(new THREE.CircleGeometry(1, 16), "#FFFFFF"); }

// ---------------------------------------------------------------- bombers, balloons, blimps
export function bomberGeo(): G {
  const p: G[] = [hull([[0.3, -11], [1.2, -8], [1.9, -3], [2.0, 2], [1.8, 6], [1.2, 8.6], [0.3, 9.4]], "@a", 0, 0, 0, 8)];
  p.push(sph(1.2, GLASS, 0, 0.1, 8.6, 1, 0.9, 1.1, 7), sph(0.9, GLASS, 0, 1.6, 4.4, 1, 0.8, 1.4, 7), sph(0.8, GLASS, 0, 1.8, -2, 1, 1, 1, 7), sph(0.7, GLASS, 0, 0, -11, 1, 1, 1.2, 6));
  p.push(...mirror([wing(0, 17, 5.0, 2.2, 1.2, 0.36, "@a", 0.9, 1.4, 0.03), roundel(11, 1.4, 0.4, 1.1)[0], roundel(11, 1.4, 0.4, 1.1)[1]]));
  for (const x of [4.6, 9.2]) p.push(...mirror([hull([[0.2, -2.6], [0.9, -1.2], [1.0, 1.4], [0.85, 2.6]], "@b", x, 0.6, 2.4, 8)]));
  p.push(...tailplane(6.0, 3.0, 1.8, 0.8, 1.0, -9.6), ...mirror(fin(4.0, 3.0, 1.6, 1.2, 5.6, 1.2, -9.8)));
  return shadeY(merge(p), -2, 2, 0.7);
}
export const BOMBER_PROPS = [4.6, 9.2].flatMap((x) => [{ x, y: 0.6, z: 5.2, r: 2.0 }, { x: -x, y: 0.6, z: 5.2, r: 2.0 }]);
export function balloonGeo(): G {
  const p: G[] = [sph(4.0, "#C8CCD4", 0, 0, 0, 1, 1, 2.1, 10), sph(4.05, "#E84A3A", 0, 0, 1.2, 1.01, 1.01, 0.18, 10)];
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + P2; p.push(at(plate([[0, 2.2], [3.2, -0.6], [3.2, -2.2], [0, -2.2]], 0.2, "#C8CCD4"), Math.cos(a) * 1.6, Math.sin(a) * 1.6, -7.2, 0, 0, a)); }
  p.push(cyl(0.06, 0.06, 40, "#4A4A50", 0, -22, 0, 0, 0, 0, 4));
  return shadeY(merge(p), -4, 4, 0.75);
}
export function blimpGeo(): G {
  const p: G[] = [hull([[0.2, -16], [3.6, -11], [5.4, -3], [5.6, 4], [4.4, 10], [1.6, 14.4], [0.2, 15]], "@a", 0, 0, 0, 10)];
  p.push(box(2.2, 1.6, 7, "@b", 0, -6.2, 1), box(2.24, 0.6, 6, GLASS, 0, -6.0, 1.4));
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; p.push(at(plate([[0, 3], [4.2, -1], [4.2, -3.6], [0, -3.6]], 0.3, "@b"), Math.cos(a) * 2.2, Math.sin(a) * 2.2, -12.4, 0, 0, a)); }
  p.push(...mirror([box(0.3, 0.3, 3.4, METAL, 2.2, -5.4, 0.2, 0, 0, 0.4), hull([[0.1, -1.2], [0.6, -0.6], [0.6, 0.8], [0.4, 1.2]], DARK, 3.4, -4.6, 0.6, 6)]));
  return shadeY(merge(p), -6, 5, 0.72);
}

// ---------------------------------------------------------------- ground and sea targets
export function flakGeo(): G {
  return merge([cyl(3.4, 3.8, 1.2, "#7A7A6A", 0, 0.6, 0, 0, 0, 0, 8), cyl(2.0, 2.2, 1.2, "#5A6048", 0, 1.8, 0, 0, 0, 0, 8), box(1.6, 1.4, 2.0, "#4A5038", 0, 2.6, 0.2),
    box(0.3, 0.3, 5.2, DARK, 0.4, 4.0, 1.8, -0.6), box(0.3, 0.3, 5.2, DARK, -0.4, 4.0, 1.8, -0.6), box(2.6, 0.3, 0.3, "#E8C040", 0, 1.25, 2.1)]);
}
export function hangarGeo(): G {
  const roof = at(paint(new THREE.CylinderGeometry(9, 9, 22, 8, 1, false, 0, Math.PI), "#8A9098"), 0, 0, 0, 0, P2, P2);
  return merge([roof, box(17, 0.6, 22, "#6A6A6A", 0, 0.2, 0), box(10, 7, 0.4, "#3A3A40", 0, 3.5, 11.05), box(1, 7.5, 0.5, "#E8C040", 5.3, 3.6, 11.1), box(1, 7.5, 0.5, "#E8C040", -5.3, 3.6, 11.1), box(18, 0.5, 0.5, "#E84A3A", 0, 8.8, 11.1)]);
}
export function tankGeo(): G {
  return merge([cyl(5, 5, 9, "#E8E4DC", 0, 4.5, 0, 0, 0, 0, 10), cyl(5.05, 5.05, 1.2, "#E84A3A", 0, 6.2, 0, 0, 0, 0, 10), cone(5.1, 1.8, "#C8C4BC", 0, 9.9, 0, 0, 0, 0, 10), box(0.4, 9, 0.4, METAL, 5.1, 4.5, 0), cyl(5.6, 5.8, 0.5, "#7A7A70", 0, 0.25, 0, 0, 0, 0, 10)]);
}
export function radarGeo(): G {
  const dish = at(paint(new THREE.SphereGeometry(4.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2.4), "#E8ECF0"), 0, 9, 0.6, -1.1);
  return merge([box(3, 6, 3, "#6A7080", 0, 3, 0), cyl(0.5, 0.5, 3, METAL, 0, 7, 0, 0, 0, 0, 6), dish, cyl(0.2, 0.2, 3.4, DARK, 0, 9.8, 2.2, -0.5, 0, 0, 5), box(3.2, 0.4, 3.2, "#E84A3A", 0, 6.1, 0)]);
}
export function bunkerGeo(): G {
  return merge([box(10, 3.2, 8, "#8A8676", 0, 1.6, 0), box(10.6, 0.6, 8.6, "#6A6658", 0, 3.4, 0), box(5, 0.8, 0.3, DARK, 0, 2.2, 4.05), box(1.8, 1.4, 1.8, "#6A6658", 2.6, 4.4, -1.4), box(0.3, 0.3, 3.6, DARK, 2.6, 4.6, 0.6)]);
}
export function gunboatGeo(): G {
  const h = hull([[0.4, -9], [2.4, -6], [3.0, 0], [2.6, 6], [0.4, 10]], "#5A6878", 0, 0.4, 0, 8, 0.5);
  return merge([h, box(4.2, 0.4, 16, "#8A8478", 0, 1.6, 0), box(3, 2.8, 4, "#D8D8D0", 0, 3.2, -2), box(3.2, 0.5, 4.2, "#5A6878", 0, 4.8, -2), box(1, 3, 1, DARK, 0, 6.2, -3),
    cyl(1.2, 1.4, 1.0, "#5A6878", 0, 2.3, 5, 0, 0, 0, 8), box(0.3, 0.3, 3.4, DARK, 0, 2.8, 6.6), box(5.2, 0.6, 18, "#E84A3A", 0, 0.1, 0)]);
}
export function freighterGeo(): G {
  const h = hull([[0.6, -15], [3.8, -11], [4.6, 0], [4.2, 10], [0.6, 16]], "#3A4A6A", 0, 0.6, 0, 8, 0.55);
  const p: G[] = [h, box(7.6, 0.5, 26, "#8A7A6A", 0, 2.4, 0), box(6, 5, 5, "#F2F0E8", 0, 5, -10), box(6.4, 0.6, 5.4, "#E84A3A", 0, 7.8, -10), cyl(1, 1.2, 4, "#E8C040", 0, 9.6, -12, 0, 0, 0, 8), box(8.8, 0.8, 30, "#C83A2A", 0, 0, 0)];
  const cols = ["#E8603A", "#3A8AD8", "#4AB86A", "#E8C040", "#C84A8A"];
  for (let i = 0; i < 6; i++) p.push(box(3, 2.4, 6, cols[i % 5], i % 2 ? 1.6 : -1.6, 3.9 + (i % 3 === 0 ? 2.4 : 0), -2 + Math.floor(i / 2) * 6.5));
  return merge(p);
}
export function destroyerGeo(): G {
  const h = hull([[0.4, -20], [3.4, -15], [4.4, 0], [3.8, 14], [0.3, 22]], "#5A6070", 0, 0.5, 0, 8, 0.5);
  return merge([h, box(7, 0.5, 34, "#7A7870", 0, 2.4, 0), box(5, 5, 8, "#8A909A", 0, 5, -2), box(4, 3, 4, "#8A909A", 0, 9, -1), box(0.6, 6, 0.6, DARK, 0, 13, -1), cyl(1.2, 1.4, 5, "#4A505A", 0, 7, -8, 0, 0, 0, 8),
    cyl(1.9, 2.1, 1.4, "#5A6070", 0, 3.4, 10, 0, 0, 0, 8), box(0.4, 0.4, 5, DARK, 0.4, 3.8, 12.6), box(0.4, 0.4, 5, DARK, -0.4, 3.8, 12.6), cyl(1.9, 2.1, 1.4, "#5A6070", 0, 3.4, -13, 0, 0, 0, 8), box(9, 0.8, 40, "#B83A2A", 0, 0, 0)]);
}

// ---------------------------------------------------------------- bosses (big; their guns and engines are separate units)
export function bossGeo(k: BossKind): G {
  switch (k) {
    case "whale": {
      const p: G[] = [hull([[1, -62], [10, -48], [22, -24], [27, 0], [26, 22], [20, 40], [10, 52], [1, 56]], "#6A8AB8", 0, 0, 0, 12, 0.92)];
      p.push(hull([[1, -58], [9, -44], [19, -20], [23, 0], [22, 20], [16, 38], [6, 50], [1, 53]], "#E8E4D8", 0, -6, 0, 12, 0.7));
      // tail flukes, flippers, the big friendly eyes, a gondola under the belly
      p.push(...mirror([plate([[0, 6], [26, -4], [30, -12], [0, -8]], 1.6, "#5A7AA8", 0, 0, -62), plate([[0, 8], [16, -4], [18, -10], [0, -6]], 1.4, "#5A7AA8", 20, -10, 14, 0, 0, -0.5),
        sph(4.2, "#FFFFFF", 15, 6, 38, 0.5, 1, 1, 8), sph(2.4, "#1A1A22", 17.2, 6.4, 39.4, 0.4, 1, 1, 8)]));
      p.push(box(10, 7, 40, "#8A6A4A", 0, -25, 4), box(10.4, 2.4, 38, GLASS, 0, -24, 5), box(12, 1.2, 42, "#5A4A3A", 0, -28.5, 4), cyl(1.2, 1.2, 20, METAL, 0, -14, 4, 0, 0, 0, 6));
      return shadeY(merge(p), -28, 20, 0.7);
    }
    case "albatross": {
      const p: G[] = [hull([[1, -40], [5, -30], [8, -8], [8.6, 10], [7, 24], [3, 34], [0.5, 36]], "#D8D4C8", 0, 0, 0, 10, 1.1)];
      p.push(box(16, 2, 60, "#4A5A6A", 0, -7, -2), sph(5, GLASS, 0, 3, 30, 1, 0.8, 1.2, 8));
      p.push(...mirror([wing(0, 52, 14, 6, 4, 1.4, "#C8C4B8", 8, 4, 0.02), hull([[0.2, -5], [2, -2], [2.4, 4], [1.2, 6.4]], "#C8C4B8", 48, 4, 2, 6, 1), box(0.5, 6, 0.5, METAL, 48, 6.5, 2)]));
      p.push(...tailplane(18, 9, 5, 2, 6, -36, "#C8C4B8"), ...fin(16, 12, 6, 6, 0, 6, -36));
      return shadeY(merge(p), -8, 8, 0.72);
    }
    case "fortress": {
      const p: G[] = [plate([[0, 30], [60, -14], [60, -22], [20, -16], [0, -22]], 6, "#3A3E48", 0, 0, 0), plate([[0, 30], [-60, -14], [-60, -22], [-20, -16], [0, -22]], 6, "#3A3E48", 0, 0, 0)];
      p.push(hull([[1, -24], [8, -16], [10, 4], [8, 20], [2, 30]], "#4A4E58", 0, 0, 0, 10, 0.6), sph(5, GLASS, 0, 3, 18, 1.2, 0.6, 1.4, 8), box(120, 1.4, 3, "#E8C040", 0, 3.2, -14));
      p.push(...mirror([...fin(14, 10, 5, 5, 44, 2, -16)]));
      return shadeY(merge(p), -4, 4, 0.7);
    }
    case "carrier": {
      const p: G[] = [hull([[1, -76], [12, -60], [24, -30], [26, 0], [25, 30], [18, 54], [6, 70], [1, 74]], "#B8B0A0", 0, 0, 0, 12, 0.9)];
      p.push(box(28, 2, 110, "#5A5A62", 0, 24, -4), box(28.4, 0.4, 110, "#E8E4DC", 0, 25.2, -4), box(1.2, 0.5, 100, "#E8C040", 0, 25.5, -4), box(8, 12, 22, "#7A7A82", 12, 31, -10), box(8.4, 2, 22.4, GLASS, 12, 34, -10));
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; p.push(at(plate([[0, 14], [20, -4], [20, -16], [0, -16]], 1.2, "#8A8070"), Math.cos(a) * 10, Math.sin(a) * 10, -66, 0, 0, a)); }
      p.push(box(9, 6, 30, "#6A5A4A", 0, -24, 10), box(9.4, 2, 28, GLASS, 0, -23, 10));
      return shadeY(merge(p), -24, 24, 0.72);
    }
    case "dreadnought": {
      const h = hull([[1, -70], [12, -56], [15, -10], [15, 20], [11, 50], [1, 74]], "#5A6270", 0, 4, 0, 10, 0.55);
      const p: G[] = [h, box(26, 1.2, 120, "#8A847A", 0, 8.4, 0), box(32, 3, 134, "#B83A2A", 0, -1, 0)];
      p.push(box(16, 12, 30, "#8A909A", 0, 15, -6), box(12, 10, 14, "#8A909A", 0, 26, -4), box(14, 2, 15, GLASS, 0, 28, -4), box(2, 16, 2, DARK, 0, 38, -4), cyl(4, 4.6, 14, "#4A505A", 0, 22, -24, 0, 0, 0, 8), cyl(4, 4.6, 14, "#4A505A", 0, 22, -34, 0, 0, 0, 8));
      return merge(p);
    }
  }
}
/** a boss's gun turret (a weak point) */
export function turretGeo(): G { return merge([cyl(3.2, 3.6, 2.4, "#4A505A", 0, 1.2, 0, 0, 0, 0, 8), box(3, 2.4, 3.6, "#5A606A", 0, 2.8, 0.6), box(0.5, 0.5, 6, DARK, 0.7, 3.0, 3.6), box(0.5, 0.5, 6, DARK, -0.7, 3.0, 3.6), box(3.4, 0.5, 0.5, "#E84A3A", 0, 4.1, 0.6)]); }
/** a boss's engine pod (a weak point, with its own propeller) */
export function podGeo(): G { return merge([hull([[0.4, -4.4], [2.0, -2.6], [2.4, 1.4], [2.0, 3.2], [1.2, 3.8]], "#6A6A72", 0, 0, 0, 8), cyl(2.1, 2.1, 0.6, "#E8C040", 0, 0, 3.0, P2, 0, 0, 8), cone(0.8, 1.6, DARK, 0, 0, 4.6, P2, 0, 0, 8)]); }

// ---------------------------------------------------------------- pickups and rings
export type PickKind = "coin" | "life" | "repair" | "rockets" | "bombs" | "rapid" | "fire" | "shield" | "turbo" | "magnet" | "wingmen";
export const PICK_COLOR: Record<PickKind, string> = { coin: "#FFC930", life: "#FF4A6A", repair: "#4AE07A", rockets: "#FF9A3A", bombs: "#8ACB4A", rapid: "#FFE04A", fire: "#FF6A2A", shield: "#5AB8FF", turbo: "#4AF0E0", magnet: "#FF5A8A", wingmen: "#B88AFF" };
export function pickGeo(k: PickKind): G {
  if (k === "coin") return merge([cyl(1.7, 1.7, 0.42, "#E8A818", 0, 0, 0, P2, 0, 0, 12), cyl(1.32, 1.32, 0.5, "#FFD44A", 0, 0, 0, P2, 0, 0, 12), box(0.5, 1.4, 0.56, "#FFF0A0", 0, 0, 0), box(1.2, 0.4, 0.56, "#FFF0A0", 0, 0.25, 0)]);
  if (k === "life") return merge([sph(1.05, "#FF3A5A", -0.7, 0.4, 0, 1, 1, 0.7, 8), sph(1.05, "#FF3A5A", 0.7, 0.4, 0, 1, 1, 0.7, 8), cone(1.5, 2.0, "#FF3A5A", 0, -0.9, 0, Math.PI, 0, 0, 8), sph(0.35, "#FFC0C8", -0.8, 0.8, 0.55, 1, 1, 0.5, 6)]);
  const c = PICK_COLOR[k];
  // a power-up capsule: a glowing core in a metal cage
  const core = k === "rockets" ? [cyl(0.35, 0.35, 2.4, "#FFFFFF", -0.5, 0, 0), cone(0.35, 0.6, "#E84A3A", -0.5, 1.5, 0), cyl(0.35, 0.35, 2.4, "#FFFFFF", 0.5, 0, 0), cone(0.35, 0.6, "#E84A3A", 0.5, 1.5, 0)]
    : k === "bombs" ? [sph(0.9, DARK, 0, 0, 0, 1, 1.3, 1, 8), box(1.4, 0.2, 0.2, METAL, 0, -1.2, 0), box(0.2, 0.2, 1.4, METAL, 0, -1.2, 0)]
      : k === "repair" ? [box(2.0, 0.6, 0.6, "#FFFFFF"), box(0.6, 2.0, 0.6, "#FFFFFF")]
        : [ico(1.1, c, 0, 0, 0, 1, 1, 1, 0)];
  return merge([...core, tor(1.8, 0.16, c, 0, 0, 0, 0, 0, 0, 12), tor(1.8, 0.16, c, 0, 0, 0, P2, 0, 0, 12), sph(0.25, METAL, 0, 1.8, 0, 1, 1, 1, 5), sph(0.25, METAL, 0, -1.8, 0, 1, 1, 1, 5)]);
}
export function ringGeo(): G { return merge([tor(14, 1.1, "#FFC930", 0, 0, 0, 0, 0, 0, 20), tor(14, 0.5, "#FFF4B0", 0, 0, 0.9, 0, 0, 0, 20)]); }

// ---------------------------------------------------------------- scenery (hundreds of each: tens of triangles apiece)
export function sceneryGeo(k: PropKind, sky: Sky, v = 0): G {
  const g = sky.ground, leaf = g[3], leaf2 = g[2];
  switch (k) {
    case "pine": return merge([cyl(0.5, 0.7, 3, "#4A3424", 0, 1.5, 0, 0, 0, 0, 5), cone(4.4, 7, leaf, 0, 5.6, 0, 0, v, 0, 6), cone(3.2, 5.6, sky.id === "fjord" || sky.id === "glacier" ? "#E8F0F4" : leaf2, 0, 9.2, 0, 0, v, 0, 6)]);
    case "oak": return merge([cyl(0.6, 0.9, 4, "#5A3E28", 0, 2, 0, 0, 0, 0, 5), ico(4.2, leaf, 0, 7, 0, 1, 0.85, 1), ico(2.8, leaf2, 2.2, 8.2, 1, 1, 0.85, 1)]);
    case "birch": return merge([cyl(0.35, 0.45, 7, "#F2F0EA", 0, 3.5, 0, 0, 0, 0, 5), ico(2.6, "#E8C850", 0, 8.4, 0, 1, 1.5, 1)]);
    case "maple": return merge([cyl(0.6, 0.85, 4, "#4A3424", 0, 2, 0, 0, 0, 0, 5), ico(4.4, ["#E8602A", "#D83A2A", "#F2A030"][v % 3], 0, 7.2, 0, 1, 0.85, 1), ico(2.6, "#F2B848", 2, 8.8, -1, 1, 0.8, 1)]);
    case "blossom": return merge([cyl(0.5, 0.8, 4, "#5A3A3A", 0, 2, 0, 0, 0, 0.12, 5), ico(4.2, ["#F2A8C8", "#F8C8DC", "#E890B8"][v % 3], 0.6, 6.8, 0, 1, 0.8, 1), ico(2.6, "#FCE0EC", -1.8, 7.6, 1, 1, 0.8, 1)]);
    case "palm": return merge([cyl(0.4, 0.6, 5, "#8A6A4A", 0.3, 2.5, 0, 0, 0, -0.1, 5), cyl(0.35, 0.4, 5, "#8A6A4A", 1.2, 7.2, 0, 0, 0, -0.3, 5), ...[0, 1, 2, 3, 4].map((i) => cone(0.9, 6, i % 2 ? leaf : leaf2, 2.2 + Math.cos(i * 1.26) * 2.6, 9.4, Math.sin(i * 1.26) * 2.6, Math.sin(i * 1.26) * 1.25, 0, -Math.cos(i * 1.26) * 1.25, 4))]);
    case "cactus": return merge([cyl(0.9, 1.0, 9, "#4A8A4A", 0, 4.5, 0, 0, 0, 0, 6), cyl(0.6, 0.6, 3.4, "#4A8A4A", 2.0, 6, 0, 0, 0, 0, 5), cyl(0.6, 0.6, 2.4, "#4A8A4A", 1.2, 4.4, 0, 0, 0, P2, 5), cyl(0.6, 0.6, 3, "#4A8A4A", -1.8, 4.6, 0, 0, 0, 0, 5), cyl(0.6, 0.6, 2, "#4A8A4A", -1.0, 3.4, 0, 0, 0, P2, 5)]);
    case "house": {
      const roof = ["#D84A3A", "#3A6AB8", "#4A8A5A", "#8A5A3A", "#E8A030"][v % 5], wall = sky.id === "lantern" ? "#E8D8B0" : ["#F4EEE0", "#F2E2C8", "#E8E4DC"][v % 3];
      return merge([box(7, 5, 6, wall, 0, 2.5, 0), at(paint(new THREE.CylinderGeometry(4.6, 4.6, 7.4, 3, 1), roof), 0, 6.3, 0, -P2, 0, 0, 1, 1, 0.75), box(1, 2.6, 1, "#8A6A5A", 2, 7.6, 1), box(1.4, 2.6, 0.2, "#6A4A32", 0, 1.3, 3.05), box(1.2, 1.2, 0.2, "#7AC8F0", -2, 3, 3.05)]);
    }
    case "barn": return merge([box(10, 6, 14, "#C83A2A", 0, 3, 0), at(paint(new THREE.CylinderGeometry(6.4, 6.4, 14.4, 4, 1), "#5A5A62"), 0, 7.4, 0, P2, 0, 0, 1, 1, 0.62), box(3.6, 4.4, 0.2, "#F4F0E8", 0, 2.2, 7.05), box(0.4, 4.4, 0.22, "#F4F0E8", 0, 2.2, 7.1), cyl(1.6, 1.6, 9, "#B8C0C8", 7.2, 4.5, -3, 0, 0, 0, 8), cone(1.7, 1.6, "#8A9098", 7.2, 9.8, -3, 0, 0, 0, 8)]);
    case "windmill": return merge([cyl(1.8, 3.2, 12, "#F2EEE4", 0, 6, 0, 0, 0, 0, 8), cone(2.6, 3, "#C83A2A", 0, 13.4, 0, 0, 0, 0, 8), box(1.2, 2.2, 0.3, "#6A4A32", 0, 1.1, 3.0)]);
    case "hut": return merge([cyl(3, 3.2, 3.4, "#C8A878", 0, 1.7, 0, 0, 0, 0, 7), cone(4.4, 4, "#B88A4A", 0, 5.2, 0, 0, 0, 0, 7), box(1.2, 2, 0.3, "#5A3A2A", 0, 1, 3.0)]);
    case "lighthouse": return merge([cyl(2.6, 3.6, 6, "#F4F4F4", 0, 3, 0, 0, 0, 0, 8), cyl(2.2, 2.6, 6, "#D83A3A", 0, 9, 0, 0, 0, 0, 8), cyl(1.9, 2.2, 6, "#F4F4F4", 0, 15, 0, 0, 0, 0, 8), cyl(2.6, 2.6, 0.6, DARK, 0, 18.3, 0, 0, 0, 0, 8), cyl(1.5, 1.5, 2.4, "#FFE89A", 0, 19.8, 0, 0, 0, 0, 8), cone(2.0, 1.8, "#D83A3A", 0, 21.9, 0, 0, 0, 0, 8), cyl(5, 5.6, 1.2, "#8A8478", 0, 0.6, 0, 0, 0, 0, 8)]);
    case "tower": return merge([cyl(3.4, 3.8, 14, sky.id === "canyon" || sky.id === "dunes" ? "#D8A870" : "#A8A49A", 0, 7, 0, 0, 0, 0, 8), cyl(4.2, 4.2, 1.4, sky.id === "canyon" || sky.id === "dunes" ? "#C8985A" : "#8A867C", 0, 14.4, 0, 0, 0, 0, 8), ...[0, 1, 2, 3].map((i) => box(1.4, 1.4, 1.4, "#8A867C", Math.cos(i * P2) * 3.6, 15.8, Math.sin(i * P2) * 3.6))]);
    case "pagoda": {
      const p: G[] = [box(7, 4, 7, "#E8D8B8", 0, 2, 0)];
      for (let i = 0; i < 4; i++) { const w = 7 - i * 1.4, y = 4 + i * 3.6; p.push(at(paint(new THREE.ConeGeometry(w * 0.95, 1.8, 4, 1), "#C83A3A"), 0, y + 0.9, 0, 0, Math.PI / 4), box(w * 0.7, 2.6, w * 0.7, "#F2E8D0", 0, y + 2.4, 0)); }
      p.push(cone(0.4, 3, "#E8C040", 0, 19.6, 0, 0, 0, 0, 5));
      return merge(p);
    }
    case "dome": return merge([box(10, 6, 10, "#F2E4C8", 0, 3, 0), sph(4.4, ["#3A8AD8", "#E8C040", "#4AB8A8"][v % 3], 0, 6.2, 0, 1, 1.1, 1, 8), cone(0.5, 2.4, "#E8C040", 0, 11.6, 0, 0, 0, 0, 5), cyl(1, 1.2, 13, "#F2E4C8", 6.4, 6.5, 6.4, 0, 0, 0, 6), cone(1.3, 2.6, "#3A8AD8", 6.4, 14.2, 6.4, 0, 0, 0, 6)]);
    case "rock": return ico(4, g[4], 0, 1.2, 0, 1 + (v % 3) * 0.3, 0.7, 1.1, 0);
    case "iceberg": return merge([ico(8, "#F2F8FC", 0, 2, 0, 1, 1.6, 1.2, 0), ico(5, "#BEE8F4", 4, 6, -2, 1, 1.4, 1, 0)]);
    case "rig": return merge([box(18, 1.4, 18, "#5A5E66", 0, 14, 0), ...[[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([x, z]) => cyl(0.9, 1.2, 28, "#E8C040", x, 0, z, 0, 0, 0, 6)), box(4, 18, 4, "#C83A2A", -3, 24, -3), box(8, 4, 6, "#E8E4DC", 4, 17, 4), cyl(0.5, 0.5, 8, METAL, 8, 18, -8, 0, 0, 0.4, 5)]);
    case "lamp": return merge([cyl(0.25, 0.3, 8, DARK, 0, 4, 0, 0, 0, 0, 5), box(1.6, 2, 1.6, "#FFD27A", 0, 8.6, 0), cone(1.3, 1, "#C83A3A", 0, 10.1, 0, 0, 0, 0, 4)]);
    case "ruin": return merge([box(8, 7, 1.4, "#A8A090", 0, 3.5, 0), box(1.4, 9, 6, "#A8A090", -3.3, 4.5, 3), box(3, 3, 3, "#8A8478", 3, 1.5, 3, 0.3, 0.4, 0)]);
    case "tent": return merge([cone(4, 4.2, ["#E8D8B8", "#D88A4A", "#F2F0E8"][v % 3], 0, 2.1, 0, 0, Math.PI / 4, 0, 4), cyl(0.12, 0.12, 6, WOOD, 0, 3, 0, 0, 0, 0, 4)]);
  }
}
/** a windmill's four sails (spun by the world) */
export function sailsGeo(): G {
  const p: G[] = [cyl(0.6, 0.6, 1.4, DARK, 0, 0, 0, P2, 0, 0, 6)];
  for (let i = 0; i < 4; i++) p.push(at(merge([box(0.4, 7, 0.2, WOOD, 0, 3.6, 0), box(1.8, 5.6, 0.12, "#F4F0E4", 0.95, 4.2, 0)]), 0, 0, 0.5, 0, 0, i * P2));
  return merge(p);
}
/** a puffy low-poly cloud: overlapping faceted blobs on a flat base, lit on top */
export function cloudGeo(seed: number): G {
  let s = seed * 9301 + 49297; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const p: G[] = [];
  const n = 4 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 22 + (R() - 0.5) * 10, r = 16 + R() * 14 * (1 - Math.abs(x) / (n * 14));
    p.push(ico(r, "#FFFFFF", x, r * 0.35 + R() * 6, (R() - 0.5) * 16, 1.15, 0.8, 1, 1));
  }
  const g = merge(p);
  // flatten the base and shade the underside grey-blue
  const pos = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < pos.count; i++) { if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) * 0.25); const t = Math.min(1, Math.max(0, (pos.getY(i) + 4) / 30)); const f = 0.78 + 0.22 * t; c.setXYZ(i, f * 0.97, f * 0.98, f); }
  g.computeVertexNormals();
  return g;
}
