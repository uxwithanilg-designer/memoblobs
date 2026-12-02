// Throttle Isles — everything you see up close, built from voxels. Riders are six-part rigs (helmet head, jacket torso,
// gloved arms, booted legs) so they can tuck, stand, lean, wave and tumble; helmets come in full-face, open-face with
// goggles, cat ears, a bubble, flames, a cyber visor, horns and a crest. Ten bikes with spinning wheels (and a hoverbike
// with glowing pods). The bosses that hunt the road (a dragon, an airship, a stone golem, a kraken, a phoenix), the
// hazards, the pickups, and floating islands with rock roots, grassy tops, trees, crystals, lamps and waterfalls.
import * as THREE from "three";
import { Vox, sprite } from "./vox";
import { makeRng, mix, shade } from "./util";
import type { BikeId, RiderLook } from "./gear";
import type { BossKind, Deco, Hazard, World } from "./worlds";

export interface Joints { hipY: number; hipX: number; torsoH: number; shX: number; shY: number; armL: number; legL: number; headS: number }
export interface Parts { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; armL: THREE.BufferGeometry; armR: THREE.BufferGeometry; legL: THREE.BufferGeometry; legR: THREE.BufferGeometry; j: Joints }
export const PART_KEYS = ["head", "torso", "armL", "armR", "legL", "legR"] as const;
export type PartKey = (typeof PART_KEYS)[number];
export interface Model { lit: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const done = (v: Vox, g: Vox): Model => ({ lit: v.empty ? v.box(0, 0, 0, 0.001, 0.001, 0.001, "#000").geometry() : v.geometry(), glow: g.empty ? g.box(0, 0, 0, 0.001, 0.001, 0.001, "#000").geometry() : g.geometry() });

// ------------------------------------------------------------------ riders
export function riderParts(L: RiderLook): Parts {
  const big = L.big ?? 1;
  const j: Joints = { hipY: 0.78, hipX: 0.16 * big, torsoH: 0.7, shX: 0.44 * big, shY: 0.64, armL: 0.68, legL: 0.78, headS: 0.6 };
  // head: the helmet IS the head
  const v = new Vox(), s = 0.62, h = s / 2, Hc = L.helmet, H2 = L.helmet2;
  v.box(-h, 0, -h, h, s, h, Hc, { ao: 0.08 });
  v.box(-h - 0.02, s * 0.88, -h + 0.06, h + 0.02, s + 0.02, h - 0.04, shade(Hc, 0.08));
  v.box(-0.06, s - 0.02, -h - 0.02, 0.06, s + 0.04, h + 0.02, H2, { ao: 0 }); // the stripe over the top
  v.box(-h - 0.01, s * 0.3, -h - 0.01, -h + 0.03, s * 0.7, h * 0.5, H2, { ao: 0 }); v.box(h - 0.03, s * 0.3, -h - 0.01, h + 0.01, s * 0.7, h * 0.5, H2, { ao: 0 });
  if (L.style === "open") {
    v.box(-h + 0.05, s * 0.12, h - 0.02, h - 0.05, s * 0.62, h + 0.01, L.skin);
    v.box(-0.2, s * 0.34, h, -0.06, s * 0.44, h + 0.03, "#1E1E2A", { ao: 0 }); v.box(0.06, s * 0.34, h, 0.2, s * 0.44, h + 0.03, "#1E1E2A", { ao: 0 });
    v.box(-0.12, s * 0.2, h, 0.12, s * 0.24, h + 0.03, "#7A2A2A", { ao: 0 });
    v.box(-h - 0.02, s * 0.64, h - 0.04, h + 0.02, s * 0.84, h + 0.06, "#3A3A44"); for (const sx of [-1, 1]) v.box(sx * 0.14 - 0.11, s * 0.66, h + 0.05, sx * 0.14 + 0.11, s * 0.82, h + 0.09, L.visor, { ao: 0 });
    if (L.big) v.box(-h + 0.04, s * 0.02, h - 0.04, h - 0.04, s * 0.22, h + 0.06, L.hair); // a beard
  } else {
    v.box(-h + 0.05, s * 0.3, h - 0.01, h - 0.05, s * 0.72, h + 0.04, L.visor, { ao: 0 });
    v.box(-h + 0.12, s * 0.58, h + 0.03, -h + 0.24, s * 0.68, h + 0.05, "#FFFFFF", { ao: 0 });
    v.box(-h + 0.06, s * 0.06, h - 0.01, h - 0.06, s * 0.26, h + 0.05, shade(Hc, -0.2)); // chin guard
    for (let i = 0; i < 3; i++) v.box(-0.16 + i * 0.12, s * 0.12, h + 0.04, -0.1 + i * 0.12, s * 0.2, h + 0.07, "#2A2A30", { ao: 0 });
  }
  if (L.style === "cat") for (const sx of [-1, 1]) { v.box(sx * h * 0.62 - 0.1, s, -0.1, sx * h * 0.62 + 0.1, s + 0.2, 0.06, Hc); v.box(sx * h * 0.62 - 0.05, s + 0.02, 0.06, sx * h * 0.62 + 0.05, s + 0.14, 0.08, "#FFB0D0", { ao: 0 }); }
  if (L.style === "bubble") { v.box(-h - 0.06, s * 0.2, -h - 0.06, -h, s + 0.06, h + 0.06, "#E8ECF4"); v.box(h, s * 0.2, -h - 0.06, h + 0.06, s + 0.06, h + 0.06, "#E8ECF4"); v.box(-0.03, s + 0.06, -0.03, 0.03, s + 0.24, 0.03, "#8A8A96"); v.box(-0.06, s + 0.24, -0.06, 0.06, s + 0.3, 0.06, L.visor, { ao: 0 }); }
  if (L.style === "flame") for (let i = 0; i < 5; i++) v.box(-h - 0.01, s * 0.2 + i * 0.07, -h + i * 0.1, -h + 0.02, s * 0.3 + i * 0.07, -h + 0.18 + i * 0.1, i % 2 ? "#FFD23F" : "#FF6A2A", { ao: 0 });
  if (L.style === "cyber") { v.box(-h - 0.02, s * 0.44, h - 0.02, h + 0.02, s * 0.52, h + 0.06, L.visor, { ao: 0 }); v.box(-0.04, s * 0.9, -h - 0.2, 0.04, s * 1.0, -h, H2); }
  if (L.style === "horns") for (const sx of [-1, 1]) { v.box(sx * h - 0.06, s * 0.6, -0.08, sx * h + sx * 0.14, s * 0.72, 0.08, H2); v.box(sx * h + sx * 0.1 - 0.04, s * 0.72, -0.05, sx * h + sx * 0.14 + 0.04, s * 0.92, 0.05, H2); }
  if (L.style === "crest") for (let i = 0; i < 5; i++) v.box(-0.05, s + 0.02, -h + 0.06 + i * 0.1, 0.05, s + 0.08 + (2 - Math.abs(i - 2)) * 0.06, -h + 0.14 + i * 0.1, H2);
  v.box(-0.1, -0.06, -0.1, 0.1, 0.02, 0.1, L.jacket);
  const head = v.geometry();
  // torso: a jacket with stripes, a number on the back, the collar
  const t = new Vox(), w = j.shX - 0.12, Ht = j.torsoH, dz = 0.19 * big;
  t.box(-w, 0, -dz, w, Ht, dz, L.jacket, { ao: 0.12 });
  t.box(-w - 0.01, Ht * 0.45, -dz - 0.01, w + 0.01, Ht * 0.55, dz + 0.01, L.jacket2, { ao: 0 });
  t.box(-0.06, 0.08, dz - 0.01, 0.06, Ht - 0.06, dz + 0.02, L.jacket2, { ao: 0 });
  t.box(-w * 0.55, Ht * 0.12, -dz - 0.02, w * 0.55, Ht * 0.42, -dz + 0.01, "#F4F4F4", { ao: 0 });
  sprite(["xxx", "..x", ".x.", ".x.", ".x."], { x: L.jacket2 }, 1, 0.045, t, [0, Ht * 0.16, -dz - 0.03]);
  t.box(-w - 0.01, 0, -dz - 0.01, w + 0.01, 0.07, dz + 0.01, "#2A2A30");
  t.box(-0.14, Ht - 0.07, -dz - 0.01, 0.14, Ht, dz + 0.01, shade(L.jacket, -0.15));
  const torso = t.geometry();
  const arm = (side: number) => {
    const a = new Vox(), r = 0.12 * big, len = j.armL;
    a.box(-r, -len * 0.58, -r, r, 0.04, r, L.jacket, { ao: 0.08 });
    a.box(-r - 0.01, -len * 0.3, -r - 0.01, r + 0.01, -len * 0.24, r + 0.01, L.jacket2, { ao: 0 });
    a.box(-r + 0.01, -len * 0.86, -r + 0.01, r - 0.01, -len * 0.58, r - 0.01, L.jacket);
    a.box(-r - 0.01, -len, -r - 0.01, r + 0.01, -len * 0.84, r + 0.01, L.gloves);
    a.box(-r - 0.02, -0.06, -r - 0.02, r + 0.02, 0.08, r + 0.02, side > 0 ? L.jacket2 : shade(L.jacket, -0.1));
    return a.geometry();
  };
  const leg = () => {
    const l = new Vox(), r = 0.14 * big, len = j.legL;
    l.box(-r, -len + 0.18, -r, r, 0, r, L.pants, { ao: 0.12 });
    l.box(-r - 0.01, -len * 0.5, r - 0.02, r + 0.01, -len * 0.4, r + 0.03, shade(L.pants, -0.2), { ao: 0 });
    l.box(-r - 0.02, -len, -r - 0.03, r + 0.02, -len + 0.3, r + 0.08, L.boots);
    l.box(-r - 0.03, -len, r, r + 0.03, -len + 0.06, r + 0.1, shade(L.boots, -0.3));
    return l.geometry();
  };
  return { head, torso, armL: arm(-1), armR: arm(1), legL: leg(), legR: leg(), j };
}

// ------------------------------------------------------------------ bikes (nose along +z, ground at y = 0)
export interface BikeModel { body: Model; wheel: THREE.BufferGeometry; wheelF: [number, number]; wheelR: [number, number]; seat: [number, number]; bars: [number, number]; pegs: [number, number] }
function wheelGeo(r: number, wdt: number, hub: string, tyre = "#1E1E24") {
  const v = new Vox();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; v.rotated(0, 0, 0, 0, a, 0, () => v.box(-wdt / 2, r - 0.12, -r * 0.34, wdt / 2, r, r * 0.34, tyre, { ao: 0 })); }
  v.box(-wdt / 2 - 0.01, -r * 0.3, -r * 0.3, wdt / 2 + 0.01, r * 0.3, r * 0.3, hub);
  for (let k = 0; k < 4; k++) v.rotated(0, 0, 0, 0, (k / 4) * Math.PI, 0, () => v.box(-0.02, -r + 0.12, -0.03, 0.02, r - 0.12, 0.03, "#B8B8C0"));
  return v.geometry();
}
export function bikeModel(id: BikeId, c: string, c2: string): BikeModel {
  const v = new Vox(), g = new Vox();
  const metal = "#8A8A96", dark = "#24242C";
  let R = 0.38, wf: [number, number] = [0.38, 0.78], wr: [number, number] = [0.38, -0.72], seat: [number, number] = [0.98, -0.12], bars: [number, number] = [1.28, 0.5], pegs: [number, number] = [0.5, -0.05];
  if (id === "scooter") { R = 0.26; wf = [0.26, 0.7]; wr = [0.26, -0.6]; seat = [0.78, -0.25]; bars = [1.18, 0.55]; pegs = [0.36, 0.1];
    v.box(-0.24, 0.3, -0.8, 0.24, 0.72, 0.1, c, { ao: 0.15 }); v.box(-0.2, 0.3, 0.1, 0.2, 0.5, 0.55, c); v.box(-0.18, 0.5, 0.45, 0.18, 1.12, 0.62, c); v.box(-0.22, 0.72, -0.62, 0.22, 0.82, 0.08, c2);
    v.box(-0.06, 0.6, 0.62, 0.06, 1.22, 0.7, metal); v.box(-0.4, 1.12, 0.55, 0.4, 1.18, 0.62, dark); g.box(-0.1, 0.96, 0.62, 0.1, 1.08, 0.68, "#FFF4C0");
  } else if (id === "chopper") { wf = [0.4, 1.25]; wr = [0.42, -0.85]; seat = [0.82, -0.25]; bars = [1.42, 0.62]; pegs = [0.42, 0.55];
    v.box(-0.18, 0.42, -0.7, 0.18, 0.7, 0.6, dark, { ao: 0.15 }); v.box(-0.22, 0.7, 0.05, 0.22, 1.0, 0.62, c); v.box(-0.24, 0.72, -0.65, 0.24, 0.84, -0.05, shade(c2, -0.2));
    for (const sx of [-1, 1]) v.rotated(0, 0.9, 0.7, 0, -0.55, 0, () => v.box(sx * 0.12 - 0.035, 0.4, 0.7, sx * 0.12 + 0.035, 1.6, 0.78, metal));
    v.box(-0.45, 1.36, 0.6, 0.45, 1.42, 0.66, metal); for (const sx of [-1, 1]) v.box(sx * 0.42 - 0.03, 1.42, 0.6, sx * 0.42 + 0.03, 1.7, 0.66, metal);
    v.box(0.22, 0.32, -0.9, 0.34, 0.44, 0.2, "#C8C8D0"); g.box(-0.14, 1.0, 0.9, 0.14, 1.2, 0.98, "#FFF4C0"); v.box(-0.08, 0.8, -0.85, 0.08, 1.3, -0.75, c2);
  } else if (id === "hover") { R = 0.32; wf = [0.36, 0.8]; wr = [0.36, -0.75]; seat = [0.95, -0.15]; bars = [1.22, 0.45]; pegs = [0.55, 0.0];
    v.box(-0.3, 0.5, -0.9, 0.3, 0.85, 0.9, c, { ao: 0.12 }); v.box(-0.24, 0.85, 0.2, 0.24, 1.05, 0.8, c2); v.box(-0.26, 0.85, -0.7, 0.26, 0.95, 0.1, dark);
    v.box(-0.42, 1.18, 0.4, 0.42, 1.24, 0.46, metal); g.box(-0.31, 0.6, 0.9, 0.31, 0.72, 0.95, c2); g.box(-0.31, 0.55, -0.95, 0.31, 0.7, -0.9, "#FF8A2A");
  } else {
    // the dirt-bike family: dirt, enduro, moto, trials, rally, sport, cafe
    const sport = id === "sport" || id === "cafe";
    if (id === "trials") { wf = [0.4, 0.82]; wr = [0.4, -0.7]; seat = [0.9, -0.3]; }
    v.box(-0.12, 0.42, -0.5, 0.12, 0.62, 0.5, metal); // the frame spine
    v.rotated(0, 0.6, 0.5, 0, -0.42, 0, () => { v.box(-0.12, 0.35, 0.45, -0.07, 1.25, 0.52, metal); v.box(0.07, 0.35, 0.45, 0.12, 1.25, 0.52, metal); });
    v.box(-0.2, 0.5, -0.2, 0.2, 0.82, 0.36, dark); // engine
    v.box(-0.2, 0.52, -0.16, 0.2, 0.56, 0.32, "#5A5A66");
    if (sport) { v.box(-0.26, 0.62, -0.45, 0.26, 1.02, 0.7, c, { ao: 0.12 }); v.box(-0.22, 1.0, -0.6, 0.22, 1.08, 0.0, c2); v.box(-0.24, 0.95, 0.55, 0.24, 1.28, 0.78, c); g.box(-0.16, 0.82, 0.78, 0.16, 0.98, 0.82, "#FFF4C0"); v.box(-0.18, 1.24, 0.6, 0.18, 1.4, 0.7, "#5AB8E8"); }
    else { v.box(-0.24, 0.82, 0.0, 0.24, 1.04, 0.5, c, { ao: 0.12 }); v.box(-0.18, 0.92, -0.75, 0.18, 1.02, 0.05, dark); v.box(-0.2, 0.78, -0.95, 0.2, 0.9, -0.55, c); v.box(-0.18, 0.95, 0.65, 0.18, 1.15, 0.85, c2);
      v.box(-0.2, 0.72, 0.62, 0.2, 0.8, 1.05, c); g.box(-0.1, 1.0, 0.85, 0.1, 1.1, 0.89, "#FFF4C0"); sprite(["x.x", "xxx", ".x."], { x: c2 }, 1, 0.05, v, [0.25, 0.95, 0.25]); }
    if (id === "rally") { v.box(-0.3, 0.82, 0.05, 0.3, 1.12, 0.55, c); v.box(-0.32, 1.12, 0.3, 0.32, 1.38, 0.5, "#5AB8E8"); v.box(-0.32, 0.62, -0.7, -0.22, 0.98, -0.3, dark); v.box(0.22, 0.62, -0.7, 0.32, 0.98, -0.3, dark); }
    v.box(0.18, 0.4, -0.75, 0.3, 0.52, 0.05, "#C8C8D0"); v.box(0.19, 0.42, -0.82, 0.29, 0.5, -0.75, "#2A2A30");
    v.box(-0.42, bars[0] - 0.03, bars[1] - 0.03, 0.42, bars[0] + 0.03, bars[1] + 0.03, dark); for (const sx of [-1, 1]) v.box(sx * 0.42 - 0.04, bars[0] - 0.04, bars[1] - 0.04, sx * 0.42 + (sx > 0 ? 0.04 : 0.04), bars[0] + 0.04, bars[1] + 0.04, "#3A3A44");
    v.rotated(0, 0.3, -0.4, 0, 0.45, 0, () => { v.box(-0.1, 0.3, -0.75, -0.06, 0.38, -0.05, metal); v.box(0.06, 0.3, -0.75, 0.1, 0.38, -0.05, metal); });
    v.box(-0.32, 0.38, -0.05, 0.32, 0.42, 0.05, metal);
  }
  const body = done(v, g);
  const wheel = id === "hover" ? (() => { const w2 = new Vox(); w2.box(-0.34, -0.12, -0.3, 0.34, 0.12, 0.3, "#3A3A44"); w2.box(-0.3, -0.16, -0.26, 0.3, -0.12, 0.26, c2); return w2.geometry(); })() : wheelGeo(R, id === "chopper" ? 0.26 : id === "scooter" ? 0.18 : 0.2, id === "sport" ? c2 : "#9A9AA6");
  return { body, wheel, wheelF: wf, wheelR: wr, seat, bars, pegs };
}

// ------------------------------------------------------------------ bosses (about 12 m long, facing +z)
export interface BossModel { body: Model; wingL: Model; wingR: Model }
export function bossModel(kind: BossKind, c: string, acc: string): BossModel {
  const v = new Vox(), g = new Vox(), wl = new Vox(), wlg = new Vox(), wr = new Vox(), wrg = new Vox();
  const d = shade(c, -0.25), l = shade(c, 0.18);
  if (kind === "dragon" || kind === "phoenix") {
    const fire = kind === "phoenix";
    for (let i = 0; i < 7; i++) { const s = 1.5 - Math.abs(i - 2) * 0.2; v.box(-s, -s * 0.8, -6 + i * 1.6, s, s * 0.8, -4.4 + i * 1.6, i % 2 ? c : l, { ao: 0.15 }); v.box(-0.2, s * 0.8, -5.8 + i * 1.6, 0.2, s * 0.8 + 0.5, -5 + i * 1.6, acc); }
    v.box(-1.1, -0.6, 5.2, 1.1, 1.0, 7.6, c); v.box(-0.9, -0.9, 7.2, 0.9, 0.1, 8.6, d); g.box(-0.9, 0.3, 7.0, -0.4, 0.7, 7.62, fire ? "#FFF4A0" : "#FFD23F"); g.box(0.4, 0.3, 7.0, 0.9, 0.7, 7.62, fire ? "#FFF4A0" : "#FFD23F");
    for (const sx of [-1, 1]) v.box(sx * 0.6 - 0.15, 1.0, 5.6, sx * 0.6 + 0.15, 2.0, 6.0, "#E8DCC0");
    for (let i = 0; i < 5; i++) v.box(-0.5 + i * 0.25, -0.95, 8.5, -0.4 + i * 0.25, -0.7, 8.62, "#F4ECDC");
    for (let i = 0; i < 6; i++) v.box(-0.4 + i * 0.05, -0.4 + i * 0.05, -6 - i * 1.2, 0.4 - i * 0.05, 0.4 - i * 0.05, -5 - i * 1.2, i % 2 ? c : d);
    for (const [vv, gg, sx] of [[wl, wlg, -1], [wr, wrg, 1]] as [Vox, Vox, number][]) { for (let k = 0; k < 4; k++) { vv.box(sx * (0.5 + k * 1.6), -0.1, -1.5 + k * 0.2, sx * (2.1 + k * 1.6), 0.15, 2.4 - k * 0.6, k % 2 ? d : c); gg.box(sx * (0.5 + k * 1.6), -0.15, 2.2 - k * 0.6, sx * (2.1 + k * 1.6), -0.1, 2.5 - k * 0.6, fire ? (k % 2 ? "#FF8A2A" : "#FFD23F") : acc); } }
  } else if (kind === "airship") {
    for (let i = 0; i < 6; i++) { const s = 2.6 - Math.abs(i - 2.5) * 0.45; v.box(-s, -s * 0.7, -6 + i * 2, s, s * 0.7, -4 + i * 2, i % 2 ? c : l, { ao: 0.12 }); }
    v.box(-1.4, -3.4, -2.5, 1.4, -1.6, 2.5, d); for (let k = 0; k < 4; k++) g.box(-1.42, -2.8, -2 + k * 1.2, 1.42, -2.3, -1.4 + k * 1.2, "#FFE8A8");
    v.box(-0.2, -0.2, -7.5, 0.2, 2.6, -5.8, d); v.box(-2.4, -0.2, -7.3, 2.4, 0.2, -6.2, d);
    for (const [vv, gg, sx] of [[wl, wlg, -1], [wr, wrg, 1]] as [Vox, Vox, number][]) { vv.box(sx * 2.4, -0.6, -1, sx * 5.0, -0.3, 1.2, d); gg.box(sx * 4.6, -1.2, 0, sx * 5.4, 0.3, 0.3, acc); for (let k = 0; k < 4; k++) vv.box(sx * 5.0, -1.5 + k * 0.1, -0.1 + k * 0.08, sx * 5.4, -0.2, 0.1, "#3A3A44"); }
    g.box(-0.6, -1.0, 6.0, 0.6, -0.4, 6.4, "#FF3A3A");
  } else if (kind === "golem") {
    v.box(-2.6, -1.0, -1.4, 2.6, 3.2, 1.4, c, { ao: 0.15 }); v.box(-1.4, 3.2, -1.1, 1.4, 5.0, 1.2, l); g.box(-0.9, 4.0, 1.18, -0.3, 4.5, 1.25, acc); g.box(0.3, 4.0, 1.18, 0.9, 4.5, 1.25, acc);
    for (let i = 0; i < 5; i++) v.box(-2.2 + i * 1.0, 0.2, 1.38, -1.8 + i * 1.0, 2.8, 1.5, d);
    for (const sx of [-1, 1]) { v.box(sx * 1.0 - 0.7, -4.2, -0.7, sx * 1.0 + 0.7, -1.0, 0.7, d); }
    for (const [vv, gg, sx] of [[wl, wlg, -1], [wr, wrg, 1]] as [Vox, Vox, number][]) { vv.box(sx * 2.6, -2.5, -0.8, sx * 4.2, 3.0, 0.8, d); vv.box(sx * 2.5, -3.6, -1.1, sx * 4.5, -2.3, 1.1, c); gg.box(sx * 2.62, 1.5, 0.8, sx * 4.18, 1.8, 0.85, acc); }
  } else { // kraken
    v.box(-2.2, -1.2, -2.0, 2.2, 3.4, 2.0, c, { ao: 0.12 }); v.box(-1.8, 3.4, -1.6, 1.8, 4.6, 1.6, l);
    g.box(-1.5, 1.6, 1.98, -0.5, 2.6, 2.05, acc); g.box(0.5, 1.6, 1.98, 1.5, 2.6, 2.05, acc); v.box(-1.2, 1.9, 2.04, -0.8, 2.3, 2.08, "#1A1A20"); v.box(0.8, 1.9, 2.04, 1.2, 2.3, 2.08, "#1A1A20");
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; for (let s2 = 0; s2 < 5; s2++) v.box(Math.cos(a) * (1.4 + s2 * 0.5) - 0.35 + s2 * 0.05, -1.2 - s2 * 0.8, Math.sin(a) * (1.2 + s2 * 0.3) - 0.35 + s2 * 0.05, Math.cos(a) * (1.4 + s2 * 0.5) + 0.35 - s2 * 0.05, -0.4 - s2 * 0.8, Math.sin(a) * (1.2 + s2 * 0.3) + 0.35 - s2 * 0.05, s2 % 2 ? c : d); }
    for (const [vv, gg, sx] of [[wl, wlg, -1], [wr, wrg, 1]] as [Vox, Vox, number][]) { for (let s2 = 0; s2 < 7; s2++) vv.box(sx * (2.2 + s2 * 0.7) - 0.3, 1.0 - s2 * 0.3, -0.3, sx * (2.2 + s2 * 0.7) + 0.3, 1.6 - s2 * 0.3, 0.3, s2 % 2 ? c : d); gg.box(sx * 6.4, -1.0, -0.2, sx * 6.9, -0.6, 0.2, acc); }
  }
  return { body: done(v, g), wingL: done(wl, wlg), wingR: done(wr, wrg) };
}

// ------------------------------------------------------------------ pickups
export function itemModel(kind: "coin" | "star" | "fuel" | "nitro" | "shield" | "magnet" | "cannon"): Model {
  const v = new Vox(), g = new Vox();
  switch (kind) {
    case "coin": sprite(["..xxxx..", ".xyyyyx.", "xyyzzyyx", "xyzyyyyx", "xyzyyyyx", "xyyzzyyx", ".xyyyyx.", "..xxxx.."], { x: "#C86A17", y: "#FFB627", z: "#FFF0B0" }, 2, 0.07, g); break;
    case "star": sprite(["....x....", "...xyx...", "xxxyyyxxx", ".xyyyyyx.", "..xyyyx..", ".xyyxyyx.", "xyx...xyx"], { x: "#C88A17", y: "#FFE14A" }, 3, 0.11, g); break;
    case "fuel": v.box(-0.32, 0, -0.18, 0.32, 0.8, 0.18, "#E8343A", { ao: 0.2 }); v.box(-0.1, 0.8, -0.06, 0.12, 0.96, 0.06, "#2A2A30"); v.box(-0.22, 0.62, -0.19, 0.06, 0.74, 0.19, "#FFD23F"); g.box(-0.2, 0.2, 0.18, 0.2, 0.5, 0.2, "#FFE8A8"); break;
    case "nitro": v.box(-0.18, 0, -0.18, 0.18, 0.9, 0.18, "#3A6FD0", { ao: 0.2 }); v.box(-0.12, 0.9, -0.12, 0.12, 1.05, 0.12, "#B8B8C0"); g.box(-0.19, 0.3, -0.19, 0.19, 0.42, 0.19, "#3AF0FF"); g.box(-0.19, 0.55, -0.19, 0.19, 0.6, 0.19, "#FFFFFF"); break;
    case "shield": g.box(-0.45, 0, -0.1, 0.45, 0.9, 0.1, "#3AF0FF"); v.box(-0.3, 0.2, 0.1, 0.3, 0.7, 0.15, "#1E3A5A"); g.box(-0.08, 0.3, 0.15, 0.08, 0.6, 0.18, "#FFFFFF"); break;
    case "magnet": v.box(-0.4, 0, -0.12, -0.2, 0.7, 0.12, "#E8343A"); v.box(0.2, 0, -0.12, 0.4, 0.7, 0.12, "#3A6FD0"); v.box(-0.4, 0.6, -0.12, 0.4, 0.9, 0.12, "#8A8A96"); g.box(-0.4, 0, 0.12, -0.2, 0.15, 0.14, "#FFFFFF"); g.box(0.2, 0, 0.12, 0.4, 0.15, 0.14, "#FFFFFF"); break;
    case "cannon": g.box(-1.6, 0, -1.6, 1.6, 0.06, 1.6, "#FF3A3A"); v.box(-1.7, -0.02, -1.7, 1.7, 0.02, 1.7, "#2A2A30"); g.box(-0.8, 0.07, -0.2, 0.8, 0.1, 0.2, "#FFFFFF"); g.box(-0.2, 0.07, -0.8, 0.2, 0.1, 0.8, "#FFFFFF"); break;
  }
  return done(v, g);
}

// ------------------------------------------------------------------ hazards (unit sizes; the game scales and moves them)
export function hazardModel(kind: Hazard, w: World): Model {
  const v = new Vox(), g = new Vox(), acc = w.accent;
  switch (kind) {
    case "barrel": for (let k = 0; k < 8; k++) v.rotated(0, 0, 0, 0, (k / 8) * Math.PI * 2, 0, () => v.box(-0.7, 0.42, -0.24, 0.7, 0.62, 0.24, k % 2 ? "#8A5A32" : "#7A4E2A")); v.box(-0.72, -0.12, -0.12, 0.72, 0.12, 0.12, "#3A3A40"); for (const x of [-0.5, 0.5]) for (let k = 0; k < 8; k++) v.rotated(0, 0, 0, 0, (k / 8) * Math.PI * 2, 0, () => v.box(x - 0.05, 0.6, -0.25, x + 0.05, 0.66, 0.25, "#3A3A40")); break;
    case "sweeper": v.box(-0.5, 0, -0.06, 0.5, 0.36, 0.06, "#C8342E"); for (let k = 0; k < 5; k++) v.box(-0.5 + k * 0.2, 0, -0.065, -0.4 + k * 0.2, 0.36, 0.065, "#F4F4F4"); break;
    case "piston": v.box(-0.5, 0, -0.5, 0.5, 1.4, 0.5, "#6A6A76", { ao: 0.2 }); v.box(-0.52, 0.5, -0.52, 0.52, 0.7, 0.52, "#FFD23F"); g.box(0.5, 0.6, -0.1, 0.52, 0.8, 0.1, "#FF3A3A"); break;
    case "hammer": v.box(-0.08, 0, -0.08, 0.08, 5, 0.08, "#5A4A3A"); v.box(-0.7, -0.6, -0.9, 0.7, 0.6, 0.9, "#7A7A84", { ao: 0.2 }); v.box(-0.72, -0.2, -0.92, 0.72, 0.2, 0.92, acc); break;
    case "mover": v.box(-1, -0.5, -1, 1, 0, 1, "#8A6A4A", { ao: 0.2 }); g.box(-1.02, -0.2, -1.02, 1.02, -0.12, 1.02, acc); break;
    case "fan": v.box(-0.7, 0, -0.3, 0.7, 2.2, 0.3, "#5A5E66", { ao: 0.2 }); for (let k = 0; k < 4; k++) v.rotated(0, 1.3, 0.32, 0, 0, (k / 4) * Math.PI * 2, () => v.box(-0.1, 1.3, 0.3, 0.1, 2.0, 0.36, "#B8B8C0")); g.box(-0.12, 1.18, 0.36, 0.12, 1.42, 0.4, "#9AE8FF"); break;
    case "firebar": g.box(-0.3, -0.3, -0.3, 0.3, 0.3, 0.3, "#FF8A2A"); g.box(-0.18, -0.18, -0.36, 0.18, 0.18, 0.36, "#FFD23F"); break;
    case "spikes": for (let k = 0; k < 5; k++) { v.box(-0.5 + k * 0.2, 0, -0.08, -0.38 + k * 0.2, 0.18, 0.08, "#8A8A96"); v.box(-0.47 + k * 0.2, 0.18, -0.04, -0.41 + k * 0.2, 0.5, 0.04, "#C8CCD8"); } break;
    case "laser": v.box(-0.18, 0, -0.18, 0.18, 1.6, 0.18, "#3A3A44"); g.box(-0.12, 1.4, -0.12, 0.12, 1.6, 0.12, "#FF3A3A"); break;
    case "rocks": v.box(-0.6, -0.5, -0.55, 0.6, 0.55, 0.6, "#7A7470", { ao: 0.2 }); v.box(-0.4, 0.55, -0.35, 0.45, 0.8, 0.4, "#8A847E"); break;
    case "bomb": v.box(-0.4, -0.4, -0.4, 0.4, 0.4, 0.4, "#2A2A30"); g.box(-0.06, 0.4, -0.06, 0.06, 0.6, 0.06, "#FF8A2A"); g.box(-0.42, -0.06, -0.42, 0.42, 0.06, 0.42, "#FF3A3A"); break;
    default: v.box(-0.4, 0, -0.4, 0.4, 0.8, 0.4, "#8A8A96");
  }
  return done(v, g);
}

// ------------------------------------------------------------------ floating islands
function deco(v: Vox, g: Vox, kind: Deco, x: number, y: number, z: number, w: World, r: () => number) {
  const s = 0.8 + r() * 0.6;
  switch (kind) {
    case "tree": v.box(x - 0.3, y, z - 0.3, x + 0.3, y + 2.4 * s, z + 0.3, "#6A4A2E"); v.box(x - 1.5 * s, y + 2 * s, z - 1.5 * s, x + 1.5 * s, y + 3.6 * s, z + 1.5 * s, w.island.top, { ao: 0.25 }); v.box(x - 1 * s, y + 3.6 * s, z - 1 * s, x + 1 * s, y + 4.4 * s, z + 1 * s, shade(w.island.top, 0.1)); break;
    case "pine": v.box(x - 0.25, y, z - 0.25, x + 0.25, y + 1.2, z + 0.25, "#4A3020"); for (let k = 0; k < 4; k++) { const ss = (1.6 - k * 0.35) * s; v.box(x - ss, y + 1 + k * 1.1 * s, z - ss, x + ss, y + 2.1 + k * 1.1 * s, z + ss, k % 2 ? "#1E5A2E" : "#246A34", { ao: 0.2 }); if (w.id === "frost") v.box(x - ss + 0.1, y + 2.1 + k * 1.1 * s, z - ss + 0.1, x + ss - 0.1, y + 2.2 + k * 1.1 * s, z + ss - 0.1, "#F4F8FC"); } break;
    case "palm": for (let k = 0; k < 5; k++) v.box(x - 0.2 + k * 0.08, y + k * 0.9, z - 0.2, x + 0.2 + k * 0.08, y + k * 0.9 + 0.95, z + 0.2, "#8A6A3A"); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; v.box(x + 0.4 + Math.cos(a) * 1.2 - 0.6, y + 4.4, z + Math.sin(a) * 1.2 - 0.25, x + 0.4 + Math.cos(a) * 1.2 + 0.6, y + 4.6, z + Math.sin(a) * 1.2 + 0.25, "#3E9A3A"); } break;
    case "cactus": v.box(x - 0.3, y, z - 0.3, x + 0.3, y + 2.6 * s, z + 0.3, "#4E9A4A", { ao: 0.2 }); v.box(x - 0.9, y + 1.2, z - 0.2, x - 0.3, y + 1.5, z + 0.2, "#4E9A4A"); v.box(x - 0.9, y + 1.2, z - 0.2, x - 0.6, y + 2.1, z + 0.2, "#4E9A4A"); break;
    case "rock": v.box(x - 1 * s, y, z - 0.8 * s, x + 1 * s, y + 1.1 * s, z + 0.8 * s, mix(w.island.rock, "#8A8A8A", 0.3), { ao: 0.3 }); break;
    case "crystal": g.box(x - 0.3 * s, y, z - 0.3 * s, x + 0.3 * s, y + 2.4 * s, z + 0.3 * s, w.glow[0]); g.box(x + 0.3 * s, y, z - 0.2, x + 0.7 * s, y + 1.4 * s, z + 0.2, w.glow[(w.glow.length > 1 ? 1 : 0)]); break;
    case "lamp": v.box(x - 0.1, y, z - 0.1, x + 0.1, y + 3, z + 0.1, "#3A3A44"); g.box(x - 0.3, y + 3, z - 0.3, x + 0.3, y + 3.5, z + 0.3, w.glow[Math.floor(r() * w.glow.length)]); break;
    case "mushroom": v.box(x - 0.3, y, z - 0.3, x + 0.3, y + 2.2 * s, z + 0.3, "#E8DCC8"); g.box(x - 1.4 * s, y + 2.2 * s, z - 1.4 * s, x + 1.4 * s, y + 2.9 * s, z + 1.4 * s, w.glow[Math.floor(r() * w.glow.length)]); break;
    case "lollipop": v.box(x - 0.08, y, z - 0.08, x + 0.08, y + 2.6, z + 0.08, "#F4F4F4"); g.box(x - 0.8, y + 2.4, z - 0.25, x + 0.8, y + 4.0, z + 0.25, w.glow[Math.floor(r() * w.glow.length)]); break;
    case "pumpkin": v.box(x - 0.5, y, z - 0.5, x + 0.5, y + 0.8, z + 0.5, "#E8702A", { ao: 0.2 }); g.box(x - 0.3, y + 0.3, z + 0.5, x + 0.3, y + 0.55, z + 0.53, "#FFD23F"); break;
    case "grave": v.box(x - 0.5, y, z - 0.2, x + 0.5, y + 1.3, z + 0.2, "#8A8A90", { ao: 0.2 }); v.box(x - 0.12, y + 1.3, z - 0.2, x + 0.12, y + 1.9, z + 0.2, "#8A8A90"); break;
    case "cherry": v.box(x - 0.25, y, z - 0.25, x + 0.25, y + 2.2, z + 0.25, "#5A3A32"); v.box(x - 1.6 * s, y + 2, z - 1.6 * s, x + 1.6 * s, y + 3.4 * s, z + 1.6 * s, "#FFB0C8", { ao: 0.2 }); break;
    case "flag": v.box(x - 0.06, y, z - 0.06, x + 0.06, y + 3.2, z + 0.06, "#8A8A96"); v.box(x + 0.06, y + 2.3, z - 0.04, x + 1.2, y + 3.1, z + 0.04, w.accent); break;
    case "barrel": v.box(x - 0.4, y, z - 0.4, x + 0.4, y + 1.1, z + 0.4, "#8A5A32", { ao: 0.2 }); break;
    case "antenna": v.box(x - 0.1, y, z - 0.1, x + 0.1, y + 4, z + 0.1, "#8A8A96"); g.box(x - 0.15, y + 4, z - 0.15, x + 0.15, y + 4.25, z + 0.15, "#FF3A3A"); break;
    case "icicle": g.box(x - 0.3, y, z - 0.3, x + 0.3, y + 1.8 * s, z + 0.3, "#BFF4FF"); break;
    case "toyblock": v.box(x - 0.6, y, z - 0.6, x + 0.6, y + 1.2, z + 0.6, w.glow[Math.floor(r() * w.glow.length)] ?? "#E8343A", { ao: 0.2 }); break;
    case "torch": v.box(x - 0.1, y, z - 0.1, x + 0.1, y + 1.8, z + 0.1, "#5A4A3A"); g.box(x - 0.2, y + 1.8, z - 0.2, x + 0.2, y + 2.3, z + 0.2, "#FF8A2A"); break;
    case "statue": v.box(x - 0.6, y, z - 0.6, x + 0.6, y + 0.6, z + 0.6, "#A8A49A"); v.box(x - 0.4, y + 0.6, z - 0.3, x + 0.4, y + 2.4, z + 0.3, "#B8B4AA", { ao: 0.2 }); v.box(x - 0.3, y + 2.4, z - 0.3, x + 0.3, y + 3, z + 0.3, "#C8C4BA"); break;
    case "bush": v.box(x - 0.9 * s, y, z - 0.7 * s, x + 0.9 * s, y + 0.9 * s, z + 0.7 * s, shade(w.island.top, -0.1), { ao: 0.25 }); break;
  }
}
/** a floating island: a rock root tapering down, a top layer, decorations, sometimes a waterfall */
export function islandModel(w: World, variant: number): Model {
  const v = new Vox(), g = new Vox(), r = makeRng(1000 + variant * 77 + w.id.length * 13);
  const R = 5 + variant * 1.3;
  for (let k = 0; k < 6; k++) {
    const s = R * (1 - k * 0.15), y0 = -k * 1.8 - 1.8;
    const jx = (r() - 0.5) * 0.8, jz = (r() - 0.5) * 0.8;
    v.box(-s + jx, y0, -s * 0.85 + jz, s + jx, y0 + 1.8, s * 0.85 + jz, k % 2 ? w.island.rock : w.island.rock2, { ao: 0.12 });
  }
  v.box(-R, -0.1, -R * 0.85, R, 0.5, R * 0.85, w.island.top, { ao: 0.1 });
  v.box(-R - 0.1, -0.6, -R * 0.85 - 0.1, R + 0.1, -0.1, R * 0.85 + 0.1, w.island.top2, { ao: 0.1 });
  for (let k = 0; k < 6; k++) v.box(-R + r() * R * 1.8, 0.5, -R * 0.8 + r() * R * 1.4, -R + r() * R * 1.8 + 0.8, 0.62, -R * 0.8 + r() * R * 1.4 + 0.8, shade(w.island.top, 0.12), { ao: 0 });
  const n = 2 + Math.floor(r() * 4);
  for (let k = 0; k < n; k++) deco(v, g, w.deco[Math.floor(r() * w.deco.length)], (r() - 0.5) * R * 1.4, 0.5, (r() - 0.5) * R * 1.2, w, r);
  if (variant % 3 === 1 && w.sea !== "lava" && w.id !== "orbit") { const wc = w.id === "neon" || w.id === "cyber" ? "#3AF0FF" : "#8ACCF4"; g.box(R * 0.4, -14, R * 0.86, R * 0.4 + 1.2, 0.4, R * 0.86 + 0.25, wc); g.box(R * 0.4 - 0.3, -14.5, R * 0.86, R * 0.4 + 1.5, -13.8, R * 0.86 + 0.6, "#FFFFFF"); }
  if (w.sea === "lava" && variant % 2) g.box(-R * 0.2, -11, -R * 0.2, R * 0.2, -10.4, R * 0.2, "#FF6A1E");
  return done(v, g);
}
