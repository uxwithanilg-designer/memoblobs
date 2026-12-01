// Getaway Gunner's vehicles, built as voxel sculptures with parts that come apart. Each model is split into the hull
// (what's left when everything else is gone), panels (bumpers, hoods, doors, fenders, trunk lids: shoot them and they
// fly off), steel plates on armoured rides (shoot them off first or the hull barely feels it), the fuel tank (a glowing
// weak spot: hit it and the whole thing goes up), glow parts (headlights, tail lights, neon, exhaust flames, hover
// pads, rotors' tips) and seats for the riders (drivers, gunners, pillion riders, hostages). Wheels are drawn apart, by
// one instanced mesh for every wheel in the road, so tyres can be shot out, squash flat and bounce away.
//
// The gang's rides: dirt bikes, choppers with a pillion gunner, quads, dune buggies with a gunner on the roll cage,
// muscle cars that ram, pickups with a bed gun, armoured jeeps with plates and a turret, monster trucks on giant wheels,
// bomb karts loaded with TNT, eighteen-wheel rigs (gunners on the trailer, loot crates, or caged hostages), snowmobiles
// and hover bikes; in the air, gun drones and gyrocopters that drop bombs. Bosses: the War Rig, the Tank, the Gunship,
// the Mega Truck and the Dozer, each with weak points to destroy first.
//
// Every kind of vehicle is drawn as one instanced mesh per part (all the buggies on the road cost a handful of draw
// calls), and the same meshes draw the loose parts flying off.
import * as THREE from "three";
import { Vox } from "./vox";
import { mix, shade } from "./util";
import { bent } from "./bend";

export type VehicleKind = "dirtbike" | "chopper" | "quad" | "buggy" | "muscle" | "pickup" | "jeep" | "monster" | "bomber" | "rig" | "snowmobile" | "hoverbike";
export type AirKind = "drone" | "gyro";
export type BossKind = "warrig" | "tank" | "gunship" | "megatruck" | "dozer";
export type ModelKind = VehicleKind | AirKind | BossKind | "player";
export type RideId = "pickup" | "van" | "monster" | "rally" | "halftrack" | "hover";
export type RigVariant = "gunners" | "loot" | "cage";

export interface PartDef {
  name: string; geo: THREE.BufferGeometry; glow: boolean;
  /** pivot in vehicle space (the geometry is centred on it) */
  at: [number, number, number];
  /** a panel or plate: hits it takes before it flies off (0 = part of the hull, never comes off) */
  hp: number; plate: boolean;
  /** half size (for hit tests) */
  half: [number, number, number];
  /** spinning parts */
  spin?: "rotor" | "tail" | "turret" | "gun";
  /** a boss's weak point */
  weak?: boolean;
}
export interface WheelDef { x: number; y: number; z: number; r: number; w: number; steer: boolean; track?: boolean }
export interface SeatDef { x: number; y: number; z: number; role: "driver" | "gunner" | "pillion" | "hostage"; pose: "bike" | "car" | "stand" | "kart"; yaw: number }
export interface VDef {
  kind: ModelKind; parts: PartDef[]; wheels: WheelDef[]; seats: SeatDef[];
  /** hull hit box: centre and half size */
  hull: { c: [number, number, number]; h: [number, number, number] };
  tank: { at: [number, number, number]; r: number } | null;
  hp: number; len: number; wid: number; air: boolean;
}

// ------------------------------------------------------------------ paint
export interface Paint { body: string; a: string; b: string; metal: string; glass: string; rubber: string; chrome: string }
export function paintFor(kind: ModelKind, gangA: string, gangB: string, seed: number): Paint {
  const bodies: Record<string, string[]> = {
    dirtbike: ["#E8402E", "#F0D23A", "#3A8AE8", "#FF8A3A"], chopper: ["#2A2A30", "#6A1A1A", "#3A3A44"], quad: ["#E8783A", "#4E8E48", "#C8402E"],
    buggy: ["#E8A83A", "#C86A3A", "#6A8A3A"], muscle: ["#C82A2A", "#2A4AA8", "#F0C83A", "#2A2A2E"], pickup: ["#8A5A3A", "#5A6A4A", "#A8A8A0"],
    jeep: ["#5A6A3A", "#7A6A4A", "#4A5A5A"], monster: ["#7A3AA8", "#E8402E", "#3A9A4A"], bomber: ["#C8402E", "#E8C83A"], rig: ["#C84A2A", "#3A5A8A", "#E8E0D0"],
    snowmobile: ["#3EC8F0", "#E8402E", "#F0F0F8"], hoverbike: ["#B85AFF", "#3AE8F0", "#FF4AD8"],
    drone: ["#4A4E5A"], gyro: ["#C8A83A", "#8A5A3A"], warrig: ["#5A4A3A"], tank: ["#5A6A3A"], gunship: ["#3A4A5A"], megatruck: ["#2A2A30"], dozer: ["#E8B83A"], player: ["#2E8AE8"],
  };
  const list = bodies[kind] ?? ["#888888"];
  const base = list[seed % list.length];
  return { body: mix(base, gangA, 0.22), a: gangA, b: gangB, metal: "#8A8E98", glass: "#5AA8D8", rubber: "#26262A", chrome: "#D8DCE4" };
}

// ------------------------------------------------------------------ model helpers
type Build = { v: Vox; g: Vox; parts: PartDef[]; P: Paint };
/** start a part: boxes go into `v` (lit) and `g` (glow) in vehicle space; end() centres it on its pivot */
function partStart(): { v: Vox; g: Vox } { return { v: new Vox(), g: new Vox() }; }
function partEnd(B: Build, name: string, v: Vox, at: [number, number, number], o: { hp?: number; plate?: boolean; spin?: PartDef["spin"]; weak?: boolean; glow?: boolean } = {}) {
  if (v.empty) return;
  const geo = v.geometry();
  geo.translate(-at[0], -at[1], -at[2]);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const half: [number, number, number] = [Math.max(0.08, (bb.max.x - bb.min.x) / 2), Math.max(0.08, (bb.max.y - bb.min.y) / 2), Math.max(0.08, (bb.max.z - bb.min.z) / 2)];
  // re-centre the box so hit tests use the part's real middle
  const mid: [number, number, number] = [(bb.max.x + bb.min.x) / 2, (bb.max.y + bb.min.y) / 2, (bb.max.z + bb.min.z) / 2];
  geo.translate(-mid[0], -mid[1], -mid[2]);
  B.parts.push({ name, geo, glow: !!o.glow, at: [at[0] + mid[0], at[1] + mid[1], at[2] + mid[2]], hp: o.hp ?? 0, plate: !!o.plate, half, spin: o.spin, weak: o.weak });
}
/** headlights on the nose (glow), a pair */
function headlights(g: Vox, xs: number, y: number, z: number, s = 0.16, col = "#FFF4C0") { g.cube(-xs, y, z, s, s, 0.06, col); g.cube(xs, y, z, s, s, 0.06, col); }
function taillights(g: Vox, xs: number, y: number, z: number, s = 0.14) { g.cube(-xs, y, z, s, s * 0.7, 0.05, "#FF3A2A"); g.cube(xs, y, z, s, s * 0.7, 0.05, "#FF3A2A"); }
/** a car cabin: pillars, roof and glass (front windshield faces +z) */
function cabin(v: Vox, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, body: string, glass: string, rake = 0.18) {
  const t = 0.07;
  // pillars
  v.box(x0, y0, z1 - rake - t, x0 + t, y1, z1 - rake, body); v.box(x1 - t, y0, z1 - rake - t, x1, y1, z1 - rake, body);
  v.box(x0, y0, z0, x0 + t, y1, z0 + t, body); v.box(x1 - t, y0, z0, x1, y1, z0 + t, body);
  // roof
  v.box(x0, y1, z0, x1, y1 + 0.06, z1 - rake, body, { top: shade(body, 0.12) });
  // glass: windshield (a stepped slope), sides, back
  const steps = 3;
  for (let i = 0; i < steps; i++) { const a = i / steps, b = (i + 1) / steps; v.box(x0 + t, y0 + (y1 - y0) * a, z1 - rake * a - 0.04, x1 - t, y0 + (y1 - y0) * b, z1 - rake * b, glass, { ao: 0 }); }
  v.box(x0, y0 + 0.02, z0 + t, x0 + 0.03, y1 - 0.02, z1 - rake - t, glass, { ao: 0 }); v.box(x1 - 0.03, y0 + 0.02, z0 + t, x1, y1 - 0.02, z1 - rake - t, glass, { ao: 0 });
  v.box(x0 + t, y0 + 0.04, z0, x1 - t, y1 - 0.02, z0 + 0.03, glass, { ao: 0 });
}
function grille(v: Vox, w: number, y0: number, y1: number, z: number, col: string, chrome: string) {
  v.box(-w / 2, y0, z - 0.05, w / 2, y1, z, chrome);
  const n = Math.max(3, Math.round(w / 0.12));
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.05 + (i * (w - 0.1)) / (n - 1); v.box(x - 0.02, y0 + 0.04, z, x + 0.02, y1 - 0.04, z + 0.02, col); }
}
function mirror(v: Vox, x: number, y: number, z: number, body: string) { v.cube(x, y, z, 0.05, 0.05, 0.05, body); v.cube(x + Math.sign(x) * 0.08, y + 0.04, z, 0.08, 0.1, 0.04, body); }
function exhaust(v: Vox, g: Vox, x: number, y: number, z: number, up: boolean, chrome: string) {
  if (up) { v.box(x - 0.05, y, z - 0.05, x + 0.05, y + 0.6, z + 0.05, chrome); g.cube(x, y + 0.64, z, 0.06, 0.06, 0.06, "#FF8A3A"); }
  else { v.box(x - 0.05, y - 0.05, z - 0.4, x + 0.05, y + 0.05, z, chrome); }
}
/** a bike frame shared by dirt bikes and choppers */
function bikeBody(B: Build, len: number, rake: number, tall: number, chopper: boolean) {
  const P = B.P;
  const h = partStart();
  // frame spine, engine block, tank, seat, swing arm
  h.v.box(-0.06, tall * 0.42, -len * 0.3, 0.06, tall * 0.5, len * 0.28, P.metal);
  h.v.box(-0.17, tall * 0.18, -0.2, 0.17, tall * 0.44, 0.2, "#3A3A40", { top: "#5A5A62" });
  for (let i = 0; i < 3; i++) h.v.box(-0.19, tall * (0.22 + i * 0.07), -0.16, 0.19, tall * (0.22 + i * 0.07) + 0.03, 0.14, P.metal);
  h.v.box(-0.16, tall * 0.5, 0.0, 0.16, tall * 0.66, 0.38, P.body, { top: shade(P.body, 0.15) });
  h.v.box(-0.17, tall * 0.62, 0.12, 0.17, tall * 0.64, 0.3, P.a);
  h.v.box(-0.15, tall * 0.52, -0.5, 0.15, tall * 0.6, 0.02, "#2A2226", { top: "#3A3036" });
  if (chopper) { h.v.box(-0.18, tall * 0.48, -0.8, 0.18, tall * 0.56, -0.48, "#2A2226"); h.v.box(-0.04, tall * 0.56, -0.86, 0.04, tall * 1.25, -0.8, P.chrome); h.v.box(-0.16, tall * 1.18, -0.86, 0.16, tall * 1.26, -0.8, P.chrome); }
  h.v.box(-0.05, tall * 0.2, -len * 0.42, 0.05, tall * 0.3, -0.1, P.metal);
  // fork, handlebar, front fender, number plate
  h.v.rotated(0, tall * 0.7, len * 0.36, 0, -rake, 0, () => {
    h.v.box(-0.12, tall * 0.08, len * 0.36 - 0.04, -0.07, tall * 0.74, len * 0.36 + 0.04, P.chrome);
    h.v.box(0.07, tall * 0.08, len * 0.36 - 0.04, 0.12, tall * 0.74, len * 0.36 + 0.04, P.chrome);
  });
  h.v.box(-0.36, tall * 0.86, len * 0.28, 0.36, tall * 0.9, len * 0.32, "#2A2A30");
  h.v.box(-0.38, tall * 0.82, len * 0.28, -0.3, tall * 0.9, len * 0.32, "#1A1A1E"); h.v.box(0.3, tall * 0.82, len * 0.28, 0.38, tall * 0.9, len * 0.32, "#1A1A1E");
  if (!chopper) { h.v.box(-0.14, tall * 0.62, len * 0.38, 0.14, tall * 0.68, len * 0.52, P.body); h.v.box(-0.15, tall * 0.68, len * 0.34, 0.15, tall * 0.86, len * 0.38, "#F0F0F0"); h.v.box(-0.08, tall * 0.74, len * 0.38, 0.08, tall * 0.8, len * 0.385, "#1A1A1E"); }
  // exhaust
  h.v.box(0.17, tall * 0.22, -len * 0.4, 0.25, tall * 0.3, 0.1, P.chrome);
  h.g.cube(0, tall * 0.8, len * 0.385 + 0.02, 0.14, 0.1, 0.04, "#FFF4C0");
  h.g.cube(0, tall * 0.6, -len * 0.42, 0.12, 0.05, 0.04, "#FF3A2A");
  partEnd(B, "hull", h.v, [0, tall * 0.45, 0]);
  partEnd(B, "lights", h.g, [0, tall * 0.7, 0], { glow: true });
  // the side panels come off
  const sp = partStart();
  sp.v.box(-0.2, tall * 0.4, -0.45, -0.16, tall * 0.56, -0.05, P.a); sp.v.box(0.16, tall * 0.4, -0.45, 0.2, tall * 0.56, -0.05, P.a);
  partEnd(B, "panels", sp.v, [0, tall * 0.48, -0.25], { hp: 3 });
}

// ------------------------------------------------------------------ the models
const MODELS: Record<ModelKind, (B: Build, opt: { variant?: RigVariant; ride?: RideId }) => { wheels: WheelDef[]; seats: SeatDef[]; hull: VDef["hull"]; tank: VDef["tank"]; hp: number; len: number; wid: number; air?: boolean }> = {
  dirtbike: (B) => {
    bikeBody(B, 1.9, 0.38, 1.0, false);
    return { wheels: [{ x: 0, y: 0.34, z: 0.68, r: 0.34, w: 0.12, steer: true }, { x: 0, y: 0.34, z: -0.66, r: 0.34, w: 0.16, steer: false }], seats: [{ x: 0, y: 0.56, z: -0.15, role: "driver", pose: "bike", yaw: 0 }], hull: { c: [0, 0.55, 0], h: [0.3, 0.45, 0.95] }, tank: { at: [0, 0.6, 0.18], r: 0.2 }, hp: 60, len: 1.9, wid: 0.7 };
  },
  chopper: (B) => {
    bikeBody(B, 2.5, 0.7, 1.0, true);
    return { wheels: [{ x: 0, y: 0.36, z: 1.06, r: 0.34, w: 0.1, steer: true }, { x: 0, y: 0.4, z: -0.82, r: 0.4, w: 0.22, steer: false }], seats: [{ x: 0, y: 0.5, z: -0.2, role: "driver", pose: "bike", yaw: 0 }, { x: 0, y: 0.6, z: -0.62, role: "pillion", pose: "bike", yaw: 0 }], hull: { c: [0, 0.6, 0], h: [0.35, 0.5, 1.2] }, tank: { at: [0, 0.6, 0.18], r: 0.2 }, hp: 110, len: 2.5, wid: 0.8 };
  },
  snowmobile: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.42, 0.22, -0.9, 0.42, 0.5, 0.7, P.body, { top: shade(P.body, 0.15) });
    h.v.box(-0.4, 0.5, 0.1, 0.4, 0.72, 0.75, P.body); h.v.box(-0.32, 0.72, 0.3, 0.32, 0.96, 0.4, P.glass, { ao: 0 });
    h.v.box(-0.2, 0.5, -0.8, 0.2, 0.66, 0.0, "#2A2226"); h.v.box(-0.42, 0.42, 0.2, 0.42, 0.48, 0.7, P.a);
    h.v.box(-0.06, 0.1, -0.9, 0.06, 0.3, -0.1, "#2A2A2E");
    // skis
    for (const s of [-1, 1]) { h.v.box(s * 0.38 - 0.06, 0.02, 0.4, s * 0.38 + 0.06, 0.06, 1.3, P.chrome); h.v.box(s * 0.38 - 0.06, 0.06, 1.22, s * 0.38 + 0.06, 0.16, 1.34, P.chrome); h.v.box(s * 0.38 - 0.03, 0.06, 0.7, s * 0.38 + 0.03, 0.3, 0.78, P.metal); }
    // the track
    h.v.box(-0.3, 0.0, -1.0, 0.3, 0.24, -0.1, "#2A2A2E"); for (let i = 0; i < 6; i++) h.v.box(-0.31, 0.0, -0.98 + i * 0.15, 0.31, 0.04, -0.92 + i * 0.15, "#4A4A50");
    h.v.box(-0.45, 0.72, 0.5, 0.45, 0.76, 0.54, "#1A1A1E");
    h.g.cube(0, 0.6, 0.76, 0.3, 0.1, 0.04, "#FFF4C0"); h.g.cube(0, 0.42, -0.92, 0.3, 0.06, 0.04, "#FF3A2A");
    partEnd(B, "hull", h.v, [0, 0.4, 0]); partEnd(B, "lights", h.g, [0, 0.5, 0], { glow: true });
    const sp = partStart(); sp.v.box(-0.44, 0.24, -0.4, -0.4, 0.46, 0.4, P.a); sp.v.box(0.4, 0.24, -0.4, 0.44, 0.46, 0.4, P.a); partEnd(B, "panels", sp.v, [0, 0.35, 0], { hp: 3 });
    return { wheels: [], seats: [{ x: 0, y: 0.55, z: -0.35, role: "driver", pose: "bike", yaw: 0 }], hull: { c: [0, 0.45, 0.1], h: [0.45, 0.45, 1.1] }, tank: { at: [0, 0.4, -0.5], r: 0.2 }, hp: 80, len: 2.3, wid: 0.9 };
  },
  hoverbike: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.22, 0.4, -0.9, 0.22, 0.66, 0.8, P.body, { top: shade(P.body, 0.2) });
    h.v.box(-0.26, 0.48, 0.5, 0.26, 0.62, 1.05, P.b); h.v.box(-0.12, 0.62, 0.5, 0.12, 0.84, 0.66, P.glass, { ao: 0 });
    h.v.box(-0.16, 0.66, -0.6, 0.16, 0.74, 0.1, "#1A1A22");
    for (const s of [-1, 1]) { h.v.box(s * 0.22, 0.36, -0.7, s * 0.5, 0.48, -0.2, P.b); h.v.box(s * 0.22, 0.36, 0.3, s * 0.5, 0.48, 0.8, P.b); }
    h.v.box(-0.32, 0.8, 0.46, 0.32, 0.84, 0.5, "#1A1A22");
    h.g.box(-0.48, 0.3, -0.68, -0.24, 0.36, -0.22, "#5AF0FF"); h.g.box(0.24, 0.3, -0.68, 0.48, 0.36, -0.22, "#5AF0FF");
    h.g.box(-0.48, 0.3, 0.32, -0.24, 0.36, 0.78, "#5AF0FF"); h.g.box(0.24, 0.3, 0.32, 0.48, 0.36, 0.78, "#5AF0FF");
    h.g.cube(0, 0.56, 1.06, 0.3, 0.06, 0.04, "#FFFFFF"); h.g.box(-0.18, 0.44, -0.96, 0.18, 0.6, -0.9, P.a);
    h.g.box(-0.23, 0.5, -0.4, -0.22, 0.56, 0.6, P.a); h.g.box(0.22, 0.5, -0.4, 0.23, 0.56, 0.6, P.a);
    partEnd(B, "hull", h.v, [0, 0.55, 0]); partEnd(B, "lights", h.g, [0, 0.45, 0], { glow: true });
    const sp = partStart(); sp.v.box(-0.24, 0.42, -0.5, -0.2, 0.6, 0.3, P.a); sp.v.box(0.2, 0.42, -0.5, 0.24, 0.6, 0.3, P.a); partEnd(B, "panels", sp.v, [0, 0.5, 0], { hp: 3 });
    return { wheels: [], seats: [{ x: 0, y: 0.68, z: -0.25, role: "driver", pose: "bike", yaw: 0 }], hull: { c: [0, 0.55, 0.05], h: [0.45, 0.35, 1.05] }, tank: { at: [0, 0.55, -0.6], r: 0.2 }, hp: 90, len: 2.1, wid: 1.0 };
  },
  quad: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.42, 0.42, -0.7, 0.42, 0.62, 0.7, P.body, { top: shade(P.body, 0.15) });
    h.v.box(-0.2, 0.62, -0.45, 0.2, 0.76, 0.15, "#2A2226"); h.v.box(-0.24, 0.6, 0.1, 0.24, 0.8, 0.45, P.body);
    h.v.box(-0.5, 0.88, 0.32, 0.5, 0.92, 0.36, "#1A1A1E"); h.v.box(-0.04, 0.78, 0.3, 0.04, 0.9, 0.36, P.metal);
    h.v.box(-0.55, 0.56, 0.62, 0.55, 0.62, 0.95, P.metal); h.v.box(-0.55, 0.56, -0.95, 0.55, 0.62, -0.62, P.metal);
    for (let i = 0; i < 4; i++) { h.v.box(-0.5 + i * 0.3, 0.62, 0.66, -0.46 + i * 0.3, 0.66, 0.92, "#2A2A2E"); h.v.box(-0.5 + i * 0.3, 0.62, -0.92, -0.46 + i * 0.3, 0.66, -0.66, "#2A2A2E"); }
    h.v.box(-0.26, 0.3, -0.5, 0.26, 0.44, 0.4, "#3A3A40");
    headlights(h.g, 0.18, 0.66, 0.72, 0.14);
    partEnd(B, "hull", h.v, [0, 0.55, 0]); partEnd(B, "lights", h.g, [0, 0.66, 0.7], { glow: true });
    const f = partStart(); f.v.box(-0.6, 0.5, 0.3, -0.36, 0.6, 0.85, P.a); f.v.box(0.36, 0.5, 0.3, 0.6, 0.6, 0.85, P.a); partEnd(B, "fenders", f.v, [0, 0.55, 0.55], { hp: 3 });
    const r = partStart(); r.v.box(-0.6, 0.5, -0.85, -0.36, 0.6, -0.3, P.a); r.v.box(0.36, 0.5, -0.85, 0.6, 0.6, -0.3, P.a); partEnd(B, "rear", r.v, [0, 0.55, -0.55], { hp: 3 });
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 0.52, y: 0.32, z: 0.55, r: 0.32, w: 0.24, steer: true }, { x: s * 0.52, y: 0.34, z: -0.55, r: 0.34, w: 0.28, steer: false }]), seats: [{ x: 0, y: 0.72, z: -0.2, role: "driver", pose: "bike", yaw: 0 }], hull: { c: [0, 0.6, 0], h: [0.62, 0.42, 0.95] }, tank: { at: [0, 0.66, 0.25], r: 0.2 }, hp: 90, len: 1.9, wid: 1.25 };
  },
  buggy: (B) => {
    const P = B.P, h = partStart();
    // the tub, the roll cage, the engine out back
    h.v.box(-0.7, 0.35, -1.2, 0.7, 0.62, 1.1, P.body, { top: shade(P.body, 0.12) });
    h.v.box(-0.55, 0.62, -0.5, 0.55, 0.7, 0.4, "#2A2226");
    for (const s of [-1, 1]) {
      h.v.box(s * 0.62 - 0.05, 0.62, 0.55, s * 0.62 + 0.05, 1.55, 0.65, P.metal); h.v.box(s * 0.62 - 0.05, 0.62, -0.75, s * 0.62 + 0.05, 1.55, -0.65, P.metal);
      h.v.box(s * 0.62 - 0.05, 1.5, -0.75, s * 0.62 + 0.05, 1.58, 0.65, P.metal);
    }
    h.v.box(-0.67, 1.5, 0.55, 0.67, 1.58, 0.65, P.metal); h.v.box(-0.67, 1.5, -0.75, 0.67, 1.58, -0.65, P.metal);
    h.v.box(-0.45, 0.55, -1.5, 0.45, 0.95, -1.05, "#4A4A52", { top: "#6A6A72" }); for (let i = 0; i < 4; i++) h.v.box(-0.47, 0.62 + i * 0.08, -1.48, 0.47, 0.66 + i * 0.08, -1.08, P.metal);
    exhaust(h.v, h.g, 0.3, 0.9, -1.4, true, P.chrome); exhaust(h.v, h.g, -0.3, 0.9, -1.4, true, P.chrome);
    // a mounted gun on the cage for the gunner
    h.v.box(-0.04, 1.58, -0.2, 0.04, 1.72, -0.12, P.metal); h.v.box(-0.06, 1.68, -0.2, 0.06, 1.8, 0.6, "#2A2A30");
    h.v.box(-0.55, 1.0, 0.62, 0.55, 1.12, 0.66, P.glass, { ao: 0 });
    headlights(h.g, 0.4, 0.55, 1.12, 0.16); h.g.cube(-0.3, 1.62, 0.66, 0.12, 0.1, 0.06, "#FFF4C0"); h.g.cube(0.3, 1.62, 0.66, 0.12, 0.1, 0.06, "#FFF4C0");
    partEnd(B, "hull", h.v, [0, 0.8, 0]); partEnd(B, "lights", h.g, [0, 0.9, 0.6], { glow: true });
    const n = partStart(); n.v.box(-0.66, 0.38, 0.75, 0.66, 0.62, 1.35, P.a, { top: shade(P.a, 0.12) }); grille(n.v, 0.9, 0.38, 0.56, 1.35, "#1A1A1E", P.chrome); partEnd(B, "nose", n.v, [0, 0.5, 1.05], { hp: 4 });
    for (const s of [-1, 1]) { const f = partStart(); f.v.box(s * 0.7, 0.55, 0.3, s * 0.95, 0.68, 1.05, P.body); f.v.box(s * 0.7, 0.55, -1.2, s * 0.95, 0.72, -0.4, P.body); partEnd(B, s < 0 ? "fenderL" : "fenderR", f.v, [s * 0.82, 0.62, -0.1], { hp: 3 }); }
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 0.82, y: 0.36, z: 0.75, r: 0.36, w: 0.28, steer: true }, { x: s * 0.84, y: 0.46, z: -0.85, r: 0.46, w: 0.38, steer: false }]), seats: [{ x: -0.25, y: 0.62, z: 0.0, role: "driver", pose: "car", yaw: 0 }, { x: 0.05, y: 0.62, z: -0.55, role: "gunner", pose: "stand", yaw: 0 }], hull: { c: [0, 0.75, -0.1], h: [0.85, 0.6, 1.45] }, tank: { at: [0.0, 0.85, -1.3], r: 0.25 }, hp: 240, len: 3.0, wid: 1.9 };
  },
  muscle: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.85, 0.3, -2.0, 0.85, 0.72, 2.0, P.body, { top: shade(P.body, 0.12) });
    h.v.box(-0.86, 0.48, -2.0, 0.86, 0.56, 2.0, P.a);
    cabin(h.v, -0.76, 0.76, 0.72, 1.18, -0.9, 0.55, P.body, P.glass, 0.25);
    h.v.box(-0.78, 0.25, -2.05, 0.78, 0.35, 2.05, "#2A2A2E");
    for (let i = 0; i < 2; i++) h.v.box(-0.6 + i * 0.25, 0.72, -2.05, -0.5 + i * 0.25, 0.8, -1.7, P.chrome);
    mirror(h.v, -0.8, 0.82, 0.45, P.body); mirror(h.v, 0.8, 0.82, 0.45, P.body);
    exhaust(h.v, h.g, -0.5, 0.32, -2.0, false, P.chrome); exhaust(h.v, h.g, 0.5, 0.32, -2.0, false, P.chrome);
    taillights(h.g, 0.6, 0.62, -2.02, 0.2);
    partEnd(B, "hull", h.v, [0, 0.7, 0]); partEnd(B, "lights", h.g, [0, 0.62, -2.0], { glow: true });
    // the hood with its scoop and stripes, the front bumper with the grille and lights, the trunk with the spoiler
    const hd = partStart(); hd.v.box(-0.8, 0.72, 0.55, 0.8, 0.78, 1.95, P.body, { top: shade(P.body, 0.1) }); hd.v.box(-0.28, 0.78, 0.8, 0.28, 0.96, 1.5, "#2A2A30"); hd.v.box(-0.3, 0.78, 1.5, 0.3, 0.98, 1.56, P.chrome);
    hd.v.box(-0.42, 0.785, 0.55, -0.3, 0.79, 1.95, P.a); hd.v.box(0.3, 0.785, 0.55, 0.42, 0.79, 1.95, P.a); partEnd(B, "hood", hd.v, [0, 0.8, 1.25], { hp: 5 });
    const bp = partStart(); bp.v.box(-0.9, 0.22, 1.95, 0.9, 0.5, 2.2, P.chrome); grille(bp.v, 1.2, 0.34, 0.64, 2.06, "#1A1A1E", P.chrome); partEnd(B, "bumper", bp.v, [0, 0.4, 2.05], { hp: 4 });
    const bl = partStart(); headlights(bl.g, 0.62, 0.56, 2.1, 0.2); bl.g.cube(-0.38, 0.56, 2.1, 0.14, 0.14, 0.05, "#FFF4C0"); bl.g.cube(0.38, 0.56, 2.1, 0.14, 0.14, 0.05, "#FFF4C0"); partEnd(B, "headlights", bl.g, [0, 0.56, 2.1], { glow: true });
    const tk = partStart(); tk.v.box(-0.8, 0.72, -1.95, 0.8, 0.78, -0.9, P.body); tk.v.box(-0.85, 0.95, -2.0, 0.85, 1.0, -1.75, P.b); tk.v.box(-0.7, 0.78, -1.9, -0.62, 0.95, -1.82, P.b); tk.v.box(0.62, 0.78, -1.9, 0.7, 0.95, -1.82, P.b); partEnd(B, "trunk", tk.v, [0, 0.82, -1.45], { hp: 4 });
    for (const s of [-1, 1]) { const d = partStart(); d.v.box(s * 0.84, 0.35, -0.9, s * 0.9, 0.72, 0.5, P.body); d.v.box(s * 0.85, 0.6, -0.5, s * 0.91, 0.64, 0.1, P.chrome); partEnd(B, s < 0 ? "doorL" : "doorR", d.v, [s * 0.87, 0.55, -0.2], { hp: 4 }); }
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 0.82, y: 0.36, z: 1.3, r: 0.36, w: 0.3, steer: true }, { x: s * 0.84, y: 0.4, z: -1.3, r: 0.4, w: 0.38, steer: false }]), seats: [{ x: -0.32, y: 0.62, z: -0.25, role: "driver", pose: "car", yaw: 0 }], hull: { c: [0, 0.68, 0], h: [0.92, 0.5, 2.15] }, tank: { at: [0, 0.6, -1.7], r: 0.25 }, hp: 300, len: 4.3, wid: 1.9 };
  },
  pickup: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.9, 0.42, -2.1, 0.9, 0.86, 2.0, P.body, { top: shade(P.body, 0.12) });
    cabin(h.v, -0.84, 0.84, 0.86, 1.5, -0.2, 0.9, P.body, P.glass, 0.18);
    // the bed: walls, a mounted machine gun on a post
    h.v.box(-0.9, 0.86, -2.1, -0.8, 1.12, -0.25, P.body); h.v.box(0.8, 0.86, -2.1, 0.9, 1.12, -0.25, P.body); h.v.box(-0.9, 0.86, -2.1, 0.9, 1.12, -2.0, P.body);
    h.v.box(-0.8, 0.86, -2.0, 0.8, 0.88, -0.25, "#3A3030");
    h.v.box(-0.06, 0.88, -1.0, 0.06, 1.62, -0.9, P.metal); h.v.box(-0.1, 1.58, -1.05, 0.1, 1.74, -0.6, "#2A2A30"); h.v.box(-0.04, 1.62, -0.6, 0.04, 1.7, 0.2, "#1A1A1E");
    h.v.box(-0.86, 1.5, 0.2, 0.86, 1.58, 0.3, "#1A1A1E"); for (let i = 0; i < 4; i++) h.g.cube(-0.45 + i * 0.3, 1.62, 0.28, 0.14, 0.1, 0.06, "#FFF4C0");
    mirror(h.v, -0.9, 1.0, 0.8, P.body); mirror(h.v, 0.9, 1.0, 0.8, P.body);
    taillights(h.g, 0.75, 0.9, -2.12, 0.16);
    partEnd(B, "hull", h.v, [0, 0.9, 0]); partEnd(B, "lights", h.g, [0, 1.2, 0], { glow: true });
    const hd = partStart(); hd.v.box(-0.86, 0.86, 0.9, 0.86, 0.96, 1.95, P.body, { top: shade(P.body, 0.1) }); partEnd(B, "hood", hd.v, [0, 0.92, 1.4], { hp: 5 });
    const bp = partStart(); bp.v.box(-0.95, 0.3, 1.95, 0.95, 0.56, 2.25, "#3A3A40"); grille(bp.v, 1.3, 0.5, 0.84, 2.04, "#1A1A1E", P.chrome); bp.v.box(-0.9, 0.3, 2.2, 0.9, 0.42, 2.35, P.metal); partEnd(B, "bumper", bp.v, [0, 0.55, 2.1], { hp: 5 });
    const hl = partStart(); headlights(hl.g, 0.7, 0.72, 2.07, 0.2); partEnd(B, "headlights", hl.g, [0, 0.72, 2.07], { glow: true });
    for (const s of [-1, 1]) { const d = partStart(); d.v.box(s * 0.88, 0.5, -0.2, s * 0.94, 0.86, 0.9, P.body); d.v.box(s * 0.89, 0.62, 0.1, s * 0.95, 0.66, 0.5, P.a); partEnd(B, s < 0 ? "doorL" : "doorR", d.v, [s * 0.91, 0.68, 0.35], { hp: 4 }); }
    const tg = partStart(); tg.v.box(-0.9, 0.5, -2.2, 0.9, 1.1, -2.1, P.body); tg.v.box(-0.5, 0.75, -2.22, 0.5, 0.85, -2.2, P.a); partEnd(B, "tailgate", tg.v, [0, 0.8, -2.15], { hp: 4 });
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 0.86, y: 0.42, z: 1.35, r: 0.42, w: 0.32, steer: true }, { x: s * 0.86, y: 0.42, z: -1.35, r: 0.42, w: 0.34, steer: false }]), seats: [{ x: -0.35, y: 0.8, z: 0.25, role: "driver", pose: "car", yaw: 0 }, { x: 0, y: 0.88, z: -1.3, role: "gunner", pose: "stand", yaw: 0 }], hull: { c: [0, 0.9, 0], h: [0.95, 0.65, 2.2] }, tank: { at: [0.7, 0.6, -0.9], r: 0.25 }, hp: 340, len: 4.5, wid: 1.95 };
  },
  jeep: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.92, 0.45, -1.8, 0.92, 1.05, 1.6, P.body, { top: shade(P.body, 0.1) });
    h.v.box(-0.88, 1.05, -1.3, 0.88, 1.65, 0.6, P.body); h.v.box(-0.8, 1.2, 0.6, 0.8, 1.45, 0.64, P.glass, { ao: 0 });
    h.v.box(-0.89, 1.25, -1.0, -0.88, 1.45, 0.3, P.glass, { ao: 0 }); h.v.box(0.88, 1.25, -1.0, 0.89, 1.45, 0.3, P.glass, { ao: 0 });
    // the turret with the gunner
    h.v.box(-0.45, 1.65, -0.9, 0.45, 1.75, 0.0, "#3A3A40"); h.v.box(-0.35, 1.75, -0.6, 0.35, 2.05, -0.5, P.metal); h.v.box(-0.06, 1.85, -0.5, 0.06, 1.95, 0.5, "#1A1A1E");
    h.v.box(-0.95, 1.65, -1.8, 0.95, 1.72, -1.3, "#4A4A52"); h.v.box(-0.4, 1.1, -1.95, 0.4, 1.5, -1.8, "#4A4A40");
    for (const s of [-1, 1]) h.v.box(s * 0.7 - 0.05, 1.65, 0.45, s * 0.7 + 0.05, 2.0, 0.55, P.metal);
    taillights(h.g, 0.75, 0.9, -1.82, 0.16);
    partEnd(B, "hull", h.v, [0, 1.0, 0]); partEnd(B, "lights", h.g, [0, 0.9, -1.8], { glow: true });
    // steel plates: the front ram plate and the side plates
    const fp = partStart(); fp.v.box(-1.0, 0.35, 1.6, 1.0, 1.2, 1.78, "#7A7E88", { top: "#9A9EA8" }); for (const x of [-0.7, -0.25, 0.25, 0.7]) fp.v.cube(x, 1.05, 1.8, 0.1, 0.1, 0.04, "#4A4E58"); for (let i = 0; i < 5; i++) fp.v.box(-0.9 + i * 0.45, 0.3, 1.78, -0.8 + i * 0.45, 0.42, 2.0, "#5A5E68"); partEnd(B, "plateF", fp.v, [0, 0.78, 1.7], { hp: 8, plate: true });
    for (const s of [-1, 1]) { const sp = partStart(); sp.v.box(s * 0.92, 0.5, -1.6, s * 1.02, 1.0, 1.4, "#7A7E88", { top: "#9A9EA8" }); for (const z of [-1.2, -0.4, 0.4, 1.1]) sp.v.cube(s * 1.03, 0.9, z, 0.03, 0.08, 0.08, "#4A4E58"); partEnd(B, s < 0 ? "plateL" : "plateR", sp.v, [s * 0.97, 0.75, -0.1], { hp: 6, plate: true }); }
    const hl = partStart(); headlights(hl.g, 0.65, 1.3, 1.8, 0.16); hl.g.cube(0, 1.68, 0.65, 0.5, 0.08, 0.05, "#FFF4C0"); partEnd(B, "headlights", hl.g, [0, 1.4, 1.5], { glow: true });
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 0.9, y: 0.48, z: 1.15, r: 0.48, w: 0.36, steer: true }, { x: s * 0.9, y: 0.48, z: -1.2, r: 0.48, w: 0.36, steer: false }]), seats: [{ x: -0.38, y: 0.95, z: 0.1, role: "driver", pose: "car", yaw: 0 }, { x: 0, y: 1.2, z: -0.45, role: "gunner", pose: "stand", yaw: 0 }], hull: { c: [0, 1.05, -0.1], h: [1.0, 0.75, 1.9] }, tank: { at: [0, 1.4, -1.85], r: 0.25 }, hp: 420, len: 3.8, wid: 2.05 };
  },
  monster: (B) => {
    const P = B.P, h = partStart();
    // a lifted body over a frame and suspension, giant wheels
    h.v.box(-0.25, 0.95, -1.6, 0.25, 1.15, 1.6, "#2A2A30");
    for (const z of [-1.25, 1.25]) { h.v.box(-1.1, 0.95, z - 0.08, 1.1, 1.05, z + 0.08, P.metal); for (const s of [-1, 1]) h.v.box(s * 0.5, 1.0, z - 0.06, s * 0.6, 1.6, z + 0.06, "#E8C83A"); }
    h.v.box(-1.0, 1.55, -1.9, 1.0, 2.05, 1.9, P.body, { top: shade(P.body, 0.12) });
    cabin(h.v, -0.92, 0.92, 2.05, 2.65, -0.7, 0.5, P.body, P.glass, 0.2);
    h.v.box(-0.92, 2.65, -0.7, 0.92, 2.72, 0.32, P.a); for (let i = 0; i < 5; i++) h.g.cube(-0.6 + i * 0.3, 2.78, 0.25, 0.14, 0.1, 0.06, "#FFF4C0");
    h.v.box(-1.02, 1.72, -1.9, 1.02, 1.8, 1.9, P.a);
    exhaust(h.v, h.g, -0.7, 2.05, -1.0, true, P.chrome); exhaust(h.v, h.g, 0.7, 2.05, -1.0, true, P.chrome);
    taillights(h.g, 0.8, 1.85, -1.92, 0.18);
    partEnd(B, "hull", h.v, [0, 1.8, 0]); partEnd(B, "lights", h.g, [0, 2.2, 0], { glow: true });
    const hd = partStart(); hd.v.box(-0.95, 2.05, 0.5, 0.95, 2.14, 1.85, P.body); hd.v.box(-0.32, 2.14, 0.8, 0.32, 2.45, 1.4, P.chrome); for (let i = 0; i < 4; i++) hd.v.box(-0.28 + i * 0.16, 2.45, 0.85, -0.22 + i * 0.16, 2.5, 1.35, "#3A3A40"); partEnd(B, "hood", hd.v, [0, 2.2, 1.2], { hp: 6 });
    const bp = partStart(); bp.v.box(-1.05, 1.4, 1.85, 1.05, 1.75, 2.15, P.metal); grille(bp.v, 1.4, 1.6, 2.0, 1.95, "#1A1A1E", P.chrome); for (let i = 0; i < 4; i++) bp.v.box(-0.75 + i * 0.5, 1.45, 2.15, -0.65 + i * 0.5, 1.55, 2.5, P.chrome); partEnd(B, "bumper", bp.v, [0, 1.65, 2.05], { hp: 6 });
    const hl = partStart(); headlights(hl.g, 0.72, 1.88, 1.95, 0.22); partEnd(B, "headlights", hl.g, [0, 1.88, 1.95], { glow: true });
    for (const s of [-1, 1]) { const f = partStart(); f.v.box(s * 1.0, 1.55, 0.5, s * 1.25, 1.75, 1.9, P.a); f.v.box(s * 1.0, 1.55, -1.9, s * 1.25, 1.75, -0.6, P.a); partEnd(B, s < 0 ? "flareL" : "flareR", f.v, [s * 1.12, 1.65, 0], { hp: 5 }); }
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 1.2, y: 0.9, z: 1.25, r: 0.9, w: 0.7, steer: true }, { x: s * 1.2, y: 0.9, z: -1.25, r: 0.9, w: 0.7, steer: false }]), seats: [{ x: -0.35, y: 1.95, z: -0.1, role: "driver", pose: "car", yaw: 0 }], hull: { c: [0, 1.7, 0], h: [1.4, 1.1, 2.1] }, tank: { at: [0, 1.15, -1.6], r: 0.3 }, hp: 600, len: 4.2, wid: 2.9 };
  },
  bomber: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.55, 0.15, -0.9, 0.55, 0.32, 0.9, "#3A3A40"); h.v.box(-0.45, 0.32, -0.3, 0.45, 0.42, 0.75, P.body, { top: shade(P.body, 0.12) });
    h.v.box(-0.1, 0.42, 0.3, 0.1, 0.7, 0.4, P.metal); h.v.box(-0.25, 0.68, 0.3, 0.25, 0.72, 0.4, "#1A1A1E");
    h.v.box(-0.6, 0.18, 0.88, 0.6, 0.3, 1.0, P.metal);
    partEnd(B, "hull", h.v, [0, 0.35, 0]);
    // the TNT: a bundle of red sticks with a lit fuse — the fuel tank of this one is the bomb
    const t = partStart();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) t.v.box(-0.42 + i * 0.28, 0.32 + j * 0.26, -0.85, -0.18 + i * 0.28, 0.56 + j * 0.26, -0.3, "#D82A2A", { top: "#F0E0C0" });
    t.v.box(-0.45, 0.4, -0.88, 0.45, 0.46, -0.27, "#2A2A2E"); t.v.box(-0.45, 0.7, -0.88, 0.45, 0.76, -0.27, "#2A2A2E");
    t.g.cube(0, 0.92, -0.58, 0.06, 0.16, 0.06, "#FFE45C"); t.g.cube(0, 1.02, -0.58, 0.1, 0.1, 0.1, "#FF8A3A");
    headlights(t.g, 0.4, 0.3, 0.91, 0.1);
    partEnd(B, "tnt", t.v, [0, 0.55, -0.58], { weak: true }); partEnd(B, "spark", t.g, [0, 0.8, 0], { glow: true });
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 0.55, y: 0.18, z: 0.6, r: 0.18, w: 0.16, steer: true }, { x: s * 0.55, y: 0.2, z: -0.6, r: 0.2, w: 0.2, steer: false }]), seats: [{ x: 0, y: 0.32, z: 0.05, role: "driver", pose: "kart", yaw: 0 }], hull: { c: [0, 0.45, 0], h: [0.6, 0.4, 0.95] }, tank: { at: [0, 0.55, -0.58], r: 0.35 }, hp: 70, len: 1.9, wid: 1.2 };
  },
  rig: (B, o) => {
    const P = B.P, h = partStart();
    // the cab up front, the trailer behind
    h.v.box(-1.15, 0.65, 2.0, 1.15, 2.4, 4.0, P.body, { top: shade(P.body, 0.1) });
    h.v.box(-1.1, 1.6, 3.98, 1.1, 2.25, 4.02, P.glass, { ao: 0 }); h.v.box(-1.15, 2.4, 2.0, 1.15, 2.95, 3.3, P.body);
    h.v.box(-0.95, 2.95, 2.2, 0.95, 3.05, 3.2, P.a);
    for (const s of [-1, 1]) { h.v.box(s * 1.15 - 0.1, 1.0, 1.9, s * 1.15 + 0.1, 3.4, 2.05, P.chrome); h.g.cube(s * 1.15, 3.45, 1.97, 0.12, 0.12, 0.12, "#FF8A3A"); }
    h.v.box(-1.2, 0.6, 1.0, 1.2, 0.8, 2.0, "#2A2A30");
    // the trailer bed
    h.v.box(-1.25, 0.8, -7.8, 1.25, 1.05, 1.0, "#3A3A40", { top: "#5A5A60" });
    h.v.box(-1.25, 0.55, -7.8, 1.25, 0.8, -7.6, P.metal);
    taillights(h.g, 1.0, 0.75, -7.82, 0.2);
    const variant = o.variant ?? "gunners";
    if (variant === "gunners") {
      // a fort on the back: sandbags, a gun nest, steel walls
      for (const s of [-1, 1]) h.v.box(s * 1.25 - 0.06, 1.05, -7.5, s * 1.25 + 0.06, 1.85, 0.6, P.b);
      h.v.box(-1.25, 1.05, -7.8, 1.25, 1.75, -7.65, P.b);
      for (let i = 0; i < 6; i++) h.v.box(-1.2 + (i % 3) * 0.8, 1.05, -7.4 + Math.floor(i / 3) * 0.25, -0.5 + (i % 3) * 0.8, 1.35, -7.15 + Math.floor(i / 3) * 0.25, "#B8A878");
      h.v.box(-0.08, 1.05, -6.0, 0.08, 2.0, -5.85, P.metal); h.v.box(-0.12, 1.95, -6.1, 0.12, 2.12, -5.4, "#2A2A30");
    } else if (variant === "loot") {
      for (let i = 0; i < 4; i++) h.v.box(-0.9, 1.05, -7.2 + i * 1.8, 0.9, 2.2, -5.7 + i * 1.8, "#8A6A3A", { top: "#A88A54" });
      for (let i = 0; i < 4; i++) { h.v.box(-0.92, 1.5, -7.2 + i * 1.8, 0.92, 1.6, -5.7 + i * 1.8, "#5A4A2A"); h.g.cube(0, 1.62, -6.45 + i * 1.8, 0.4, 0.3, 0.6, "#FFD23F"); }
    } else {
      // the cage: bars and a roof, the hostages inside, the locks glowing
      for (let i = 0; i <= 10; i++) { const z = -7.6 + i * 0.8; h.v.box(-1.25, 1.05, z - 0.04, -1.17, 2.6, z + 0.04, P.metal); h.v.box(1.17, 1.05, z - 0.04, 1.25, 2.6, z + 0.04, P.metal); }
      h.v.box(-1.25, 2.6, -7.7, 1.25, 2.7, 0.6, P.metal); h.v.box(-1.25, 1.05, -7.75, 1.25, 2.6, -7.65, P.metal);
      for (let i = 0; i < 6; i++) h.v.box(-1.2, 1.05, -7.6 + i * 1.6 - 0.03, 1.2, 2.6, -7.6 + i * 1.6 + 0.03, P.metal);
    }
    partEnd(B, "hull", h.v, [0, 1.5, -2.0]); partEnd(B, "lights", h.g, [0, 2.0, -2.0], { glow: true });
    const gr = partStart(); gr.v.box(-1.2, 0.45, 4.0, 1.2, 1.6, 4.25, P.chrome); grille(gr.v, 1.6, 0.6, 1.5, 4.25, "#1A1A1E", P.chrome); gr.v.box(-1.3, 0.4, 4.25, 1.3, 0.7, 4.6, P.metal); for (let i = 0; i < 6; i++) gr.v.box(-1.2 + i * 0.45, 0.45, 4.6, -1.1 + i * 0.45, 0.6, 5.1, "#6A6A72");
    partEnd(B, "bumper", gr.v, [0, 1.0, 4.3], { hp: 7 });
    const hl = partStart(); headlights(hl.g, 0.9, 0.95, 4.27, 0.24); for (let i = 0; i < 5; i++) hl.g.cube(-0.6 + i * 0.3, 3.0, 3.31, 0.14, 0.1, 0.05, "#FFB627"); partEnd(B, "headlights", hl.g, [0, 1.5, 4.0], { glow: true });
    for (const s of [-1, 1]) { const d = partStart(); d.v.box(s * 1.15, 0.9, 2.2, s * 1.22, 2.3, 3.6, P.body); d.v.box(s * 1.16, 1.6, 2.4, s * 1.23, 2.1, 3.4, P.glass, { ao: 0 }); partEnd(B, s < 0 ? "doorL" : "doorR", d.v, [s * 1.19, 1.6, 2.9], { hp: 6 }); }
    // the fuel tanks hang under the cab: the weak spot
    const ft = partStart(); for (const s of [-1, 1]) { ft.v.box(s * 1.05, 0.55, 0.8, s * 1.4, 0.95, 1.9, P.chrome); ft.v.box(s * 1.06, 0.7, 0.8, s * 1.41, 0.76, 1.9, "#8A8A90"); } partEnd(B, "fueltanks", ft.v, [0, 0.75, 1.35], { weak: true });
    const seats: SeatDef[] = [{ x: -0.5, y: 1.45, z: 3.1, role: "driver", pose: "car", yaw: 0 }];
    if (variant === "gunners") seats.push({ x: 0, y: 1.05, z: -5.5, role: "gunner", pose: "stand", yaw: 0 }, { x: -0.7, y: 1.05, z: -3.0, role: "gunner", pose: "stand", yaw: 0 }, { x: 0.7, y: 1.05, z: -1.0, role: "gunner", pose: "stand", yaw: 0 });
    if (variant === "cage") for (let i = 0; i < 4; i++) seats.push({ x: (i % 2 ? 0.5 : -0.5), y: 1.05, z: -6.6 + i * 1.6, role: "hostage", pose: "stand", yaw: Math.PI * (i % 2 ? 0.8 : 1.2) });
    if (variant === "loot") seats.push({ x: 0.6, y: 1.05, z: -0.4, role: "gunner", pose: "stand", yaw: 0 });
    const wheels: WheelDef[] = [];
    for (const s of [-1, 1]) { wheels.push({ x: s * 1.05, y: 0.55, z: 3.2, r: 0.55, w: 0.4, steer: true }); for (const z of [0.6, -0.6, -5.4, -6.6]) wheels.push({ x: s * 1.05, y: 0.55, z, r: 0.55, w: 0.55, steer: false }); }
    return { wheels, seats, hull: { c: [0, 1.6, -1.8], h: [1.3, 1.2, 6.2] }, tank: { at: [0, 0.75, 1.35], r: 0.45 }, hp: 1400, len: 13, wid: 2.6 };
  },
  // ---------------------------------------------------------------- in the air
  drone: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.32, -0.16, -0.32, 0.32, 0.16, 0.32, P.body, { top: shade(P.body, 0.15) });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { h.v.box(sx * 0.3, -0.04, sz * 0.3 - 0.04, sx * 0.72, 0.04, sz * 0.3 + 0.04, P.metal); h.v.box(sx * 0.68, 0.0, sz * 0.68 - 0.05, sx * 0.76, 0.12, sz * 0.68 + 0.05, "#2A2A30"); }
    h.v.box(-0.08, -0.32, 0.0, 0.08, -0.16, 0.5, "#2A2A30");
    h.g.cube(0, 0.0, 0.33, 0.2, 0.08, 0.04, "#FF3A2A"); h.g.cube(0, -0.24, 0.5, 0.06, 0.06, 0.04, "#FFB627");
    partEnd(B, "hull", h.v, [0, 0, 0]); partEnd(B, "lights", h.g, [0, 0, 0.3], { glow: true });
    const r = partStart(); for (const sx of [-1, 1]) for (const sz of [-1, 1]) r.v.box(sx * 0.72 - 0.3, 0.12, sz * 0.68 - 0.03, sx * 0.72 + 0.3, 0.14, sz * 0.68 + 0.03, "#C8C8D0"); partEnd(B, "rotors", r.v, [0, 0.13, 0], { spin: "rotor" });
    return { wheels: [], seats: [], hull: { c: [0, 0, 0], h: [0.75, 0.3, 0.75] }, tank: { at: [0, 0, 0], r: 0.2 }, hp: 60, len: 1.5, wid: 1.5, air: true };
  },
  gyro: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.4, -0.35, -0.8, 0.4, 0.35, 0.9, P.body, { top: shade(P.body, 0.12) });
    h.v.box(-0.35, 0.35, -0.2, 0.35, 0.65, 0.5, P.glass, { ao: 0 });
    h.v.box(-0.06, 0.35, -0.3, 0.06, 1.15, -0.2, P.metal);
    h.v.box(-0.12, -0.2, -2.0, 0.12, 0.1, -0.8, P.body); h.v.box(-0.04, 0.1, -2.0, 0.04, 0.6, -1.7, P.a); h.v.box(-0.5, -0.05, -2.0, 0.5, 0.0, -1.7, P.a);
    h.v.box(-0.6, -0.6, 0.2, -0.56, -0.35, 0.3, P.metal); h.v.box(0.56, -0.6, 0.2, 0.6, -0.35, 0.3, P.metal); h.v.box(-0.6, -0.64, -0.4, 0.6, -0.6, 0.5, P.metal);
    // the bomb rack
    for (const s of [-1, 1]) h.v.box(s * 0.25 - 0.1, -0.55, -0.4, s * 0.25 + 0.1, -0.36, 0.1, "#2A2A30");
    h.g.cube(0, 0.0, 0.92, 0.2, 0.12, 0.04, "#FFF4C0");
    partEnd(B, "hull", h.v, [0, 0, -0.2]); partEnd(B, "lights", h.g, [0, 0, 0.9], { glow: true });
    const r = partStart(); r.v.box(-2.2, 1.15, -0.12, 2.2, 1.19, 0.12, "#C8C8D0"); r.v.box(-0.12, 1.15, -2.2, 0.12, 1.19, 2.2, "#C8C8D0"); partEnd(B, "rotor", r.v, [0, 1.17, -0.25], { spin: "rotor" });
    const p = partStart(); p.v.box(-0.05, -0.5, -2.1, 0.05, 0.5, -2.06, "#C8C8D0"); partEnd(B, "prop", p.v, [0, 0, -2.08], { spin: "tail" });
    return { wheels: [], seats: [{ x: 0, y: -0.1, z: 0.15, role: "driver", pose: "car", yaw: 0 }], hull: { c: [0, 0, -0.3], h: [0.6, 0.6, 1.3] }, tank: { at: [0, -0.1, -0.5], r: 0.25 }, hp: 150, len: 3, wid: 1.2, air: true };
  },
  // ---------------------------------------------------------------- bosses
  warrig: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-1.4, 0.8, 2.6, 1.4, 3.0, 5.2, P.body, { top: shade(P.body, 0.1) }); h.v.box(-1.4, 3.0, 2.6, 1.4, 3.6, 4.2, P.body);
    h.v.box(-1.3, 2.0, 5.18, 1.3, 2.7, 5.24, P.glass, { ao: 0 }); for (let i = 0; i < 6; i++) h.v.box(-1.3 + i * 0.5, 2.0, 5.24, -1.24 + i * 0.5, 2.7, 5.3, P.metal);
    h.v.box(-1.5, 0.7, 1.2, 1.5, 1.0, 2.6, "#2A2A30");
    h.v.box(-1.5, 1.0, -10.0, 1.5, 1.3, 1.2, "#3A3A40", { top: "#5A5A60" });
    // spikes along the trailer, steel walls, a skull on the grille
    for (const s of [-1, 1]) { h.v.box(s * 1.5 - 0.08, 1.3, -10, s * 1.5 + 0.08, 2.4, 1.0, P.b); for (let i = 0; i < 9; i++) h.v.box(s * 1.58, 1.6, -9.5 + i * 1.2, s * 1.95, 1.7, -9.4 + i * 1.2, P.chrome); }
    h.v.box(-1.5, 1.3, -10.1, 1.5, 2.4, -9.95, P.b);
    for (const s of [-1, 1]) { h.v.box(s * 1.4 - 0.12, 1.2, 2.5, s * 1.4 + 0.12, 4.4, 2.7, P.chrome); h.g.cube(s * 1.4, 4.5, 2.6, 0.18, 0.18, 0.18, "#FF5A2A"); }
    partEnd(B, "hull", h.v, [0, 1.8, -2.5]);
    const gl = partStart(); headlights(gl.g, 1.05, 1.2, 5.32, 0.3); for (let i = 0; i < 6; i++) gl.g.cube(-1.0 + i * 0.4, 3.7, 4.22, 0.18, 0.14, 0.06, "#FF3A2A"); taillights(gl.g, 1.2, 1.1, -10.12, 0.26); partEnd(B, "lights", gl.g, [0, 2, 0], { glow: true });
    const ram = partStart(); ram.v.box(-1.6, 0.4, 5.3, 1.6, 2.0, 5.6, P.metal, { top: "#9A9EA8" }); for (let i = 0; i < 7; i++) { ram.v.box(-1.5 + i * 0.5, 0.5, 5.6, -1.4 + i * 0.5, 0.7, 6.3, P.chrome); } ram.v.cube(0, 1.35, 5.65, 0.8, 0.7, 0.1, "#E8E4D4"); ram.v.cube(-0.2, 1.45, 5.71, 0.18, 0.18, 0.04, "#1A1A1E"); ram.v.cube(0.2, 1.45, 5.71, 0.18, 0.18, 0.04, "#1A1A1E");
    partEnd(B, "ram", ram.v, [0, 1.2, 5.5], { hp: 30, plate: true });
    // the weak points: two turrets on the trailer and the engine stack
    for (const z of [-7.5, -3.5]) { const t = partStart(); t.v.box(-0.7, 2.4, z - 0.7, 0.7, 3.1, z + 0.7, "#4A4A52", { top: "#6A6A72" }); t.v.box(-0.12, 2.75, z, 0.12, 2.95, z + 1.8, "#1A1A1E"); t.v.box(-0.4, 3.1, z - 0.4, 0.4, 3.3, z + 0.3, P.a); t.g.cube(0, 2.85, z + 1.82, 0.14, 0.14, 0.05, "#FF5A2A"); partEnd(B, `turret${z}`, t.v, [0, 2.75, z], { hp: 40, weak: true, spin: "turret" }); }
    const en = partStart(); en.v.box(-0.8, 3.6, 2.8, 0.8, 4.3, 3.9, P.chrome); for (let i = 0; i < 4; i++) en.v.box(-0.7 + i * 0.4, 4.3, 3.0, -0.55 + i * 0.4, 4.6, 3.7, P.metal); partEnd(B, "engine", en.v, [0, 3.95, 3.35], { hp: 45, weak: true });
    const ft = partStart(); for (const s of [-1, 1]) ft.v.box(s * 1.4, 0.6, 0.0, s * 1.85, 1.1, 1.8, P.chrome); partEnd(B, "fueltanks", ft.v, [0, 0.85, 0.9], { weak: true });
    const seats: SeatDef[] = [{ x: -0.6, y: 1.9, z: 4.2, role: "driver", pose: "car", yaw: 0 }, { x: 0.8, y: 1.3, z: -1.0, role: "gunner", pose: "stand", yaw: 0 }, { x: -0.8, y: 1.3, z: -5.5, role: "gunner", pose: "stand", yaw: 0 }, { x: 0.9, y: 1.3, z: -9.0, role: "gunner", pose: "stand", yaw: 0 }];
    const wheels: WheelDef[] = []; for (const s of [-1, 1]) { wheels.push({ x: s * 1.3, y: 0.7, z: 4.0, r: 0.7, w: 0.5, steer: true }); for (const z of [1.6, 0.0, -7.2, -8.6]) wheels.push({ x: s * 1.3, y: 0.7, z, r: 0.7, w: 0.7, steer: false }); }
    return { wheels, seats, hull: { c: [0, 2.0, -2.4], h: [1.6, 1.6, 8.0] }, tank: { at: [0, 0.85, 0.9], r: 0.55 }, hp: 6000, len: 16, wid: 3.4 };
  },
  tank: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-1.5, 0.5, -2.8, 1.5, 1.3, 2.8, P.body, { top: shade(P.body, 0.1) }); h.v.rotated(0, 1.0, 2.8, 0, -0.5, 0, () => h.v.box(-1.5, 0.6, 2.6, 1.5, 1.3, 3.3, P.body));
    for (const s of [-1, 1]) { h.v.box(s * 1.5, 0.0, -3.0, s * 2.05, 0.9, 3.0, "#2A2A2E"); for (let i = 0; i < 12; i++) h.v.box(s * 1.5, 0.0, -2.95 + i * 0.5, s * 2.07, 0.08, -2.75 + i * 0.5, "#4A4A50"); h.v.box(s * 1.48, 0.9, -3.0, s * 2.1, 0.98, 3.0, P.b); }
    for (let i = 0; i < 5; i++) h.v.box(-1.2 + i * 0.6, 1.3, -2.6, -0.9 + i * 0.6, 1.4, -2.0, "#3A3A40");
    partEnd(B, "hull", h.v, [0, 0.9, 0]);
    const gl = partStart(); headlights(gl.g, 1.1, 1.0, 2.82, 0.2); partEnd(B, "lights", gl.g, [0, 1.0, 2.8], { glow: true });
    const t = partStart(); t.v.box(-1.1, 1.3, -1.4, 1.1, 2.2, 1.0, P.body, { top: shade(P.body, 0.12) }); t.v.box(-0.18, 1.6, 1.0, 0.18, 1.9, 4.2, "#3A3A40"); t.v.box(-0.26, 1.54, 3.9, 0.26, 1.96, 4.4, "#2A2A30"); t.v.box(-0.4, 2.2, -0.6, 0.4, 2.45, 0.1, "#4A4A52"); t.v.box(0.6, 2.2, -0.8, 0.64, 3.2, -0.76, P.metal); t.v.cube(0.62, 3.2, -0.78, 0.5, 0.3, 0.02, P.a);
    partEnd(B, "turret", t.v, [0, 1.75, 0], { hp: 60, weak: true, spin: "turret" });
    for (const s of [-1, 1]) { const sk = partStart(); sk.v.box(s * 2.0, 0.6, -2.8, s * 2.15, 1.0, 2.8, "#6A6E78"); partEnd(B, s < 0 ? "skirtL" : "skirtR", sk.v, [s * 2.07, 0.8, 0], { hp: 25, plate: true }); }
    const ft = partStart(); for (const s of [-1, 1]) ft.v.box(s * 0.5 - 0.35, 1.3, -3.2, s * 0.5 + 0.35, 1.9, -2.6, "#4A5A3A"); partEnd(B, "fueldrums", ft.v, [0, 1.6, -2.9], { weak: true });
    return { wheels: [-1, 1].flatMap((s) => [-2.2, -0.75, 0.75, 2.2].map((z) => ({ x: s * 1.78, y: 0.42, z, r: 0.42, w: 0.45, steer: false, track: true }))), seats: [{ x: 0, y: 2.0, z: -0.3, role: "gunner", pose: "stand", yaw: 0 }], hull: { c: [0, 1.2, 0], h: [2.1, 1.2, 3.3] }, tank: { at: [0, 1.6, -2.9], r: 0.5 }, hp: 7000, len: 6.5, wid: 4.2 };
  },
  gunship: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.9, -0.8, -1.5, 0.9, 0.8, 2.0, P.body, { top: shade(P.body, 0.12) }); h.v.rotated(0, 0, 2.0, 0, 0.35, 0, () => h.v.box(-0.8, -0.7, 2.0, 0.8, 0.6, 3.0, P.body));
    h.v.box(-0.7, 0.0, 2.6, 0.7, 0.6, 3.1, P.glass, { ao: 0 }); h.v.box(-0.4, -0.4, -6.0, 0.4, 0.3, -1.5, P.body); h.v.box(-0.08, 0.3, -6.0, 0.08, 1.6, -5.2, P.a); h.v.box(-1.2, -0.1, -5.8, 1.2, 0.0, -5.2, P.a);
    for (const s of [-1, 1]) { h.v.box(s * 0.9, -0.2, -0.4, s * 2.0, 0.0, 0.6, P.metal); h.v.box(s * 1.6, -0.7, -0.6, s * 2.3, -0.1, 1.2, "#3A3A40"); for (let i = 0; i < 3; i++) h.v.cube(s * 1.95, -0.4 + (i % 2) * 0.2, 1.22, 0.14, 0.14, 0.05, "#1A1A1E"); }
    h.v.box(-0.3, 0.8, -0.3, 0.3, 1.3, 0.3, "#3A3A40");
    h.v.box(-1.0, -1.3, -1.0, -0.94, -0.8, -0.9, P.metal); h.v.box(0.94, -1.3, -1.0, 1.0, -0.8, -0.9, P.metal); h.v.box(-1.0, -1.34, -1.6, -0.94, -1.28, 1.6, P.metal); h.v.box(0.94, -1.34, -1.6, 1.0, -1.28, 1.6, P.metal);
    partEnd(B, "hull", h.v, [0, 0, 0]);
    const gl = partStart(); gl.g.cube(0, -0.6, 3.0, 0.3, 0.14, 0.06, "#FFFFFF"); gl.g.cube(-1.95, 0.1, 0.0, 0.1, 0.1, 0.1, "#FF3A2A"); gl.g.cube(1.95, 0.1, 0.0, 0.1, 0.1, 0.1, "#3AFF5A"); partEnd(B, "lights", gl.g, [0, 0, 0], { glow: true });
    const r = partStart(); r.v.box(-5.0, 1.32, -0.18, 5.0, 1.38, 0.18, "#2A2A30"); r.v.box(-0.18, 1.32, -5.0, 0.18, 1.38, 5.0, "#2A2A30"); partEnd(B, "rotor", r.v, [0, 1.35, 0], { spin: "rotor" });
    const tr = partStart(); tr.v.box(0.12, -0.9, -5.6, 0.16, 1.1, -5.4, "#2A2A30"); partEnd(B, "tail", tr.v, [0.14, 0.1, -5.5], { spin: "tail" });
    for (const s of [-1, 1]) { const pod = partStart(); pod.v.box(s * 1.6, -0.75, -0.6, s * 2.35, -0.05, 1.25, "#5A5E68"); partEnd(B, s < 0 ? "podL" : "podR", pod.v, [s * 1.95, -0.4, 0.3], { hp: 35, weak: true }); }
    const cg = partStart(); cg.v.box(-0.25, -1.2, 1.8, 0.25, -0.8, 2.3, "#2A2A30"); cg.v.box(-0.06, -1.06, 2.3, 0.06, -0.94, 3.3, "#1A1A1E"); partEnd(B, "chingun", cg.v, [0, -1.0, 2.2], { hp: 35, weak: true, spin: "gun" });
    return { wheels: [], seats: [{ x: 0, y: 0.0, z: 2.3, role: "driver", pose: "car", yaw: 0 }], hull: { c: [0, 0, -0.8], h: [1.4, 1.0, 3.6] }, tank: { at: [0, 0.0, -1.0], r: 0.5 }, hp: 5000, len: 9, wid: 4.6, air: true };
  },
  megatruck: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-0.4, 1.6, -2.4, 0.4, 1.9, 2.4, "#2A2A30");
    for (const z of [-1.8, 1.8]) { h.v.box(-1.8, 1.6, z - 0.12, 1.8, 1.75, z + 0.12, P.metal); for (const s of [-1, 1]) h.v.box(s * 0.8, 1.7, z - 0.1, s * 0.95, 2.6, z + 0.1, "#E8402E"); }
    h.v.box(-1.5, 2.5, -2.8, 1.5, 3.3, 2.8, P.body, { top: shade(P.body, 0.12) }); h.v.box(-1.52, 2.8, -2.8, 1.52, 2.9, 2.8, P.a);
    cabin(h.v, -1.4, 1.4, 3.3, 4.2, -1.2, 0.8, P.body, P.glass, 0.3);
    for (const s of [-1, 1]) { h.v.box(s * 1.2 - 0.12, 3.3, -2.4, s * 1.2 + 0.12, 4.6, -2.2, P.chrome); h.g.cube(s * 1.2, 4.7, -2.3, 0.2, 0.2, 0.2, "#FF8A3A"); }
    // flamethrowers on the roof
    for (const s of [-1, 1]) { h.v.box(s * 0.9 - 0.15, 4.2, -0.6, s * 0.9 + 0.15, 4.5, 0.9, "#3A3A40"); h.g.cube(s * 0.9, 4.35, 0.95, 0.14, 0.14, 0.05, "#FF5A2A"); }
    partEnd(B, "hull", h.v, [0, 2.8, 0]);
    const gl = partStart(); headlights(gl.g, 1.1, 2.9, 2.82, 0.3); for (let i = 0; i < 6; i++) gl.g.cube(-1.0 + i * 0.4, 4.28, 0.5, 0.18, 0.14, 0.06, "#FFF4C0"); partEnd(B, "lights", gl.g, [0, 3.2, 1.5], { glow: true });
    const gr = partStart(); gr.v.box(-1.6, 2.2, 2.8, 1.6, 2.9, 3.2, P.chrome); for (let i = 0; i < 9; i++) gr.v.box(-1.5 + i * 0.36, 1.9, 3.2, -1.42 + i * 0.36, 2.4, 3.8, "#E8E4D4"); partEnd(B, "jaw", gr.v, [0, 2.4, 3.1], { hp: 30, plate: true });
    const en = partStart(); en.v.box(-0.7, 3.3, 1.0, 0.7, 4.0, 2.4, P.chrome); for (let i = 0; i < 4; i++) en.v.box(-0.6 + i * 0.35, 4.0, 1.2, -0.45 + i * 0.35, 4.4, 2.2, P.metal); partEnd(B, "blower", en.v, [0, 3.7, 1.7], { hp: 45, weak: true });
    for (const s of [-1, 1]) { const ft = partStart(); ft.v.box(s * 0.9 - 0.25, 4.2, -1.6, s * 0.9 + 0.25, 4.7, -0.6, "#C83A2A"); partEnd(B, s < 0 ? "fuelL" : "fuelR", ft.v, [s * 0.9, 4.45, -1.1], { hp: 35, weak: true }); }
    return { wheels: [-1, 1].flatMap((s) => [{ x: s * 1.75, y: 1.45, z: 1.8, r: 1.45, w: 1.1, steer: true }, { x: s * 1.75, y: 1.45, z: -1.8, r: 1.45, w: 1.1, steer: false }]), seats: [{ x: -0.5, y: 3.1, z: -0.3, role: "driver", pose: "car", yaw: 0 }], hull: { c: [0, 2.8, 0], h: [2.2, 1.7, 3.0] }, tank: { at: [0, 1.75, -2.0], r: 0.5 }, hp: 6000, len: 6.5, wid: 4.6 };
  },
  dozer: (B) => {
    const P = B.P, h = partStart();
    h.v.box(-1.4, 0.6, -2.4, 1.4, 2.0, 1.8, P.body, { top: shade(P.body, 0.1) });
    for (const s of [-1, 1]) { h.v.box(s * 1.4, 0.0, -2.6, s * 2.0, 1.0, 2.0, "#2A2A2E"); for (let i = 0; i < 10; i++) h.v.box(s * 1.4, 0.0, -2.55 + i * 0.46, s * 2.02, 0.08, -2.35 + i * 0.46, "#4A4A50"); }
    h.v.box(-1.1, 2.0, -1.8, 1.1, 3.4, 0.2, P.body); h.v.box(-1.0, 2.3, 0.18, 1.0, 3.1, 0.24, P.glass, { ao: 0 }); h.v.box(-1.12, 2.3, -1.6, -1.1, 3.1, 0.0, P.glass, { ao: 0 }); h.v.box(1.1, 2.3, -1.6, 1.12, 3.1, 0.0, P.glass, { ao: 0 });
    h.v.box(-1.2, 3.4, -1.9, 1.2, 3.5, 0.3, "#2A2A30"); h.g.cube(0, 3.55, 0.25, 0.6, 0.1, 0.06, "#FFB627");
    h.v.box(0.8, 2.0, -2.3, 1.0, 3.9, -2.1, P.chrome); h.g.cube(0.9, 4.0, -2.2, 0.16, 0.16, 0.16, "#FF8A3A");
    for (const s of [-1, 1]) h.v.box(s * 1.1 - 0.1, 0.9, 1.8, s * 1.1 + 0.1, 1.2, 3.2, "#3A3A40");
    partEnd(B, "hull", h.v, [0, 1.6, -0.2]);
    const gl = partStart(); headlights(gl.g, 0.9, 1.7, 1.82, 0.22); partEnd(B, "lights", gl.g, [0, 1.7, 1.8], { glow: true });
    const bl = partStart(); bl.v.box(-2.4, 0.1, 3.2, 2.4, 2.2, 3.6, "#6A6E78", { top: "#8A8E98" }); for (let i = 0; i < 9; i++) bl.v.box(-2.3 + i * 0.55, 0.0, 3.6, -2.15 + i * 0.55, 0.2, 3.9, P.chrome); bl.v.box(-2.4, 2.0, 3.2, 2.4, 2.3, 3.4, P.a); partEnd(B, "blade", bl.v, [0, 1.2, 3.45], { hp: 40, plate: true });
    for (const s of [-1, 1]) { const hy = partStart(); hy.v.box(s * 1.1 - 0.15, 1.5, 0.8, s * 1.1 + 0.15, 1.8, 3.2, P.chrome); partEnd(B, s < 0 ? "hydraulicL" : "hydraulicR", hy.v, [s * 1.1, 1.65, 2.0], { hp: 35, weak: true }); }
    const en = partStart(); en.v.box(-1.0, 2.0, -2.5, 0.6, 2.8, -1.9, "#3A3A40"); for (let i = 0; i < 4; i++) en.v.box(-0.9 + i * 0.4, 2.8, -2.4, -0.75 + i * 0.4, 3.0, -2.0, P.metal); partEnd(B, "engine", en.v, [-0.2, 2.4, -2.2], { hp: 45, weak: true });
    return { wheels: [-1, 1].flatMap((s) => [-1.8, -0.6, 0.6, 1.6].map((z) => ({ x: s * 1.7, y: 0.45, z, r: 0.45, w: 0.5, steer: false, track: true }))), seats: [{ x: 0, y: 2.0, z: -0.8, role: "driver", pose: "car", yaw: 0 }], hull: { c: [0, 1.6, 0.4], h: [2.1, 1.5, 3.2] }, tank: { at: [-0.2, 2.4, -2.2], r: 0.5 }, hp: 6500, len: 7, wid: 4.8 };
  },
  // ---------------------------------------------------------------- the Getaway Crew's own rides
  player: (B, o) => playerRide(B, o.ride ?? "pickup"),
};

/** the crew's rides, sculpted: a chassis with wheel arches and flared fenders, a muscular hood with a power bulge, a
 * raked cab with a roof light bar, a deep lined bed (the gunner stands in it, looking back at the chase) behind a roll
 * cage, and each ride's own touches: the Raptor's bull bar and winch, the Raider's rally lights and
 * scoops, the Van's armour plates and ram, Big Foot's lift kit, the Fortress's plates, jerry cans and tracks, and the
 * Hauler's hover pods and glow lines */
function playerRide(B: Build, ride: RideId) {
  const P = B.P, h = partStart(), v = h.v, g = h.g;
  const tall = ride === "monster" ? 1.3 : ride === "hover" ? 0.3 : 0;
  const y0 = 0.45 + tall, Y = (n: number) => y0 + n;
  const body = P.body, top = shade(body, 0.14), dark = "#25252B", steel = "#3C3F48", bedC = "#2F2C35", acc = P.a;
  const armour = ride === "van" || ride === "halftrack";
  const flareC = armour ? steel : dark;
  const arch = ride === "rally" ? 0.56 : 0.5;
  const cuts: [number, number][] = ride === "monster" || ride === "hover" ? [] : ride === "halftrack" ? [[0.9, 2.0]] : [[-2.0, -0.9], [0.9, 2.0]];
  // the sides, in stretches: [from z, to z, bottom]; cut out over the wheels (and the Fortress's tracks)
  const spans: [number, number, number][] = [];
  { let z = -2.42; const ends = ride === "halftrack" ? [[-2.42, -0.45, 0.34]] as [number, number, number][] : [];
    for (const e of ends) { spans.push(e); z = e[1]; }
    for (const [a, b] of cuts) { if (a > z) spans.push([z, a, 0.1]); spans.push([a, b, arch]); z = b; }
    spans.push([z, 2.28, 0.1]); }
  // ---- chassis: frame rails, axles, the fuel tank, the exhaust
  for (const s of [-1, 1]) v.box(s * 0.45, Y(-0.14), -2.3, s * 0.6, Y(0.1), 2.2, dark);
  if (ride !== "hover") for (const z of ride === "halftrack" ? [1.45] : [-1.45, 1.45]) v.box(-0.8, Y(-0.06) - (ride === "monster" ? 0.8 : 0), z - 0.08, 0.8, Y(0.04) - (ride === "monster" ? 0.8 : 0), z + 0.08, "#1E1E22");
  v.box(-0.42, Y(-0.08), -1.2, -0.05, Y(0.1), -0.5, "#2A2A30");
  v.box(0.48, Y(-0.04), -2.62, 0.6, Y(0.06), -2.3, P.chrome);
  // ---- the body: a core, then the side panels round the wheel arches
  v.box(-0.7, Y(0.1), -0.22, 0.7, Y(0.8), 2.28, body, { top });
  v.box(-0.7, Y(0.1), -2.42, 0.7, Y(0.44), -0.22, body);
  for (const s of [-1, 1]) {
    const x0 = s * 0.7, x1 = s * 1.0;
    for (const [a, b, bot] of spans) {
      const bed = b <= -0.22 + 1e-6, mixed = a < -0.22 && b > -0.22;
      if (mixed) { v.box(x0, Y(bot), a, x1, Y(0.98), -0.22, body, { top }); v.box(x0, Y(bot), -0.22, x1, Y(0.8), b, body, { top }); }
      else v.box(x0, Y(bot), a, x1, Y(bed ? 0.98 : 0.8), b, body, { top });
      if (bot === arch) {
        // round the arch's corners, line the wheel well, and the flare over it
        v.box(x0, Y(0.3), a, x1, Y(arch), a + 0.14, body); v.box(x0, Y(0.3), b - 0.14, x1, Y(arch), b, body);
        v.box(s * 0.7, Y(0.0), a + 0.14, s * 0.72, Y(arch), b - 0.14, "#18181C");
        if (ride !== "hover") {
          v.box(s * 0.98, Y(arch - 0.03), a - 0.1, s * 1.13, Y(arch + 0.09), b + 0.1, flareC, { top: shade(flareC, 0.1) });
          v.box(s * 0.98, Y(0.18), a - 0.1, s * 1.13, Y(arch - 0.03), a + 0.06, flareC); v.box(s * 0.98, Y(0.18), b - 0.06, s * 1.13, Y(arch - 0.03), b + 0.1, flareC);
          v.box(s * 0.98, Y(arch - 0.13), a + 0.06, s * 1.1, Y(arch - 0.03), a + 0.18, flareC); v.box(s * 0.98, Y(arch - 0.13), b - 0.18, s * 1.1, Y(arch - 0.03), b - 0.06, flareC);
        }
      }
    }
    // the belt stripe (a glow line on the Hauler), door seams, handles, the side step
    if (ride === "hover") g.box(s * 1.0, Y(0.62), -2.42, s * 1.012, Y(0.68), 2.28, acc);
    else v.box(s * 1.0, Y(0.62), -2.42, s * 1.012, Y(0.7), 2.28, acc);
    for (const z of [-0.16, 1.04]) v.box(s * 1.0, Y(0.16), z - 0.012, s * 1.008, Y(0.79), z + 0.012, shade(body, -0.35));
    v.box(s * 1.0, Y(0.52), -0.02, s * 1.022, Y(0.57), 0.18, P.chrome);
    if (ride !== "hover" && ride !== "monster") { v.box(s * 0.98, Y(0.06), -0.8, s * 1.17, Y(0.13), 0.8, steel, { top: shade(steel, 0.15) }); for (const z of [-0.6, 0.6]) v.box(s * 0.9, Y(0.0), z - 0.04, s * 1.0, Y(0.08), z + 0.04, dark); }
    // the rocker trim between the wheels
    v.box(s * 1.0, Y(0.14), -0.9, s * 1.01, Y(0.22), 0.9, dark);
    // a decal on the door
    const dx = s * 1.012, dx1 = s * 1.016;
    if (ride === "halftrack") { v.box(dx, Y(0.3), 0.36, dx1, Y(0.36), 0.62, "#F0F0E8"); v.box(dx, Y(0.2), 0.46, dx1, Y(0.46), 0.52, "#F0F0E8"); v.box(dx, Y(0.24), 0.4, dx1, Y(0.3), 0.44, "#F0F0E8"); v.box(dx, Y(0.24), 0.54, dx1, Y(0.3), 0.58, "#F0F0E8"); }
    else if (ride === "rally") { v.box(dx, Y(0.2), 0.28, dx1, Y(0.52), 0.66, "#F4F0E8"); v.box(s * 1.016, Y(0.44), 0.38, s * 1.02, Y(0.48), 0.56, dark); v.box(s * 1.016, Y(0.24), 0.44, s * 1.02, Y(0.44), 0.5, dark); }
    else if (ride !== "van") { v.box(dx, Y(0.22), 0.3, dx1, Y(0.5), 0.62, "#F4F0E8"); v.box(s * 1.016, Y(0.27), 0.36, s * 1.02, Y(0.45), 0.56, acc); v.box(s * 1.02, Y(0.3), 0.44, s * 1.024, Y(0.42), 0.48, dark); }
    // mirrors
    mirror(v, s * 0.96, Y(0.98), 0.92, dark);
  }
  // ---- the hood: a power bulge, vents and twin stripes
  if (ride !== "van") v.box(-0.42, Y(0.8), 1.22, 0.42, Y(0.88), 2.18, body, { top: shade(body, 0.22) });
  if (ride !== "van") for (const s of [-1, 1]) { v.box(s * 0.5, Y(0.8), 1.5, s * 0.76, Y(0.815), 1.58, dark); v.box(s * 0.5, Y(0.8), 1.66, s * 0.76, Y(0.815), 1.74, dark); }
  if (ride !== "hover" && ride !== "van") for (const s of [-1, 1]) v.box(s * 0.1, Y(0.88), 1.22, s * 0.2, Y(0.895), 2.18, acc);
  // ---- the nose: grille, headlights, bumper
  if (ride === "hover") {
    v.box(-0.9, Y(0.1), 2.28, 0.9, Y(0.6), 2.48, body, { top }); v.box(-0.8, Y(0.1), 2.48, 0.8, Y(0.36), 2.66, body, { top });
    g.box(-0.86, Y(0.5), 2.48, 0.86, Y(0.55), 2.5, "#C8FAFF"); g.box(-0.6, Y(0.2), 2.66, 0.6, Y(0.24), 2.68, acc);
  } else {
    v.box(-0.6, Y(0.3), 2.28, 0.6, Y(0.72), 2.31, "#1A1A1E");
    for (let i = 0; i < 3; i++) v.box(-0.56, Y(0.37 + i * 0.12), 2.31, 0.56, Y(0.41 + i * 0.12), 2.33, ride === "van" ? steel : P.chrome);
    v.box(-0.64, Y(0.72), 2.28, 0.64, Y(0.76), 2.33, acc); v.box(-0.64, Y(0.26), 2.28, 0.64, Y(0.3), 2.33, acc);
    for (const s of [-1, 1]) { g.box(s * 0.64, Y(0.55), 2.28, s * 0.92, Y(0.7), 2.32, "#FFF4C0"); g.box(s * 0.64, Y(0.48), 2.28, s * 0.92, Y(0.51), 2.32, "#FFB627"); }
    v.box(-1.04, Y(0.08), 2.26, 1.04, Y(0.34), 2.52, steel, { top: shade(steel, 0.12) });
    v.box(-0.6, Y(-0.06), 2.1, 0.6, Y(0.08), 2.46, P.metal);
    for (const s of [-1, 1]) v.box(s * 0.56, Y(0.1), 2.52, s * 0.66, Y(0.18), 2.6, "#E8402E");
    if (ride === "rally") {
      v.box(-1.04, Y(0.02), 2.3, 1.04, Y(0.08), 2.62, dark);
      for (const x of [-0.66, -0.22, 0.22, 0.66]) { v.cube(x, Y(0.5), 2.58, 0.22, 0.22, 0.08, dark); g.cube(x, Y(0.5), 2.625, 0.16, 0.16, 0.02, "#FFF8D0"); }
    } else if (ride === "van") {
      // a ram plow
      v.box(-1.08, Y(0.04), 2.5, 1.08, Y(0.62), 2.6, steel, { top: shade(steel, 0.15) });
      for (let i = 0; i < 5; i++) v.box(-0.9 + i * 0.45 - 0.04, Y(0.06), 2.6, -0.9 + i * 0.45 + 0.04, Y(0.6), 2.66, dark);
      v.box(-1.0, Y(0.04), 2.66, 1.0, Y(0.12), 2.78, steel);
    } else {
      // a bull bar with a winch and fog lights
      for (const s of [-1, 1]) {
        v.box(s * 0.4, Y(0.34), 2.46, s * 0.48, Y(0.86), 2.54, dark);
        v.box(s * 0.48, Y(0.62), 2.46, s * 0.64, Y(0.7), 2.54, dark); v.box(s * 0.64, Y(0.48), 2.46, s * 0.78, Y(0.62), 2.54, dark); v.box(s * 0.78, Y(0.34), 2.46, s * 0.9, Y(0.48), 2.54, dark);
        v.cube(s * 0.76, Y(0.22), 2.53, 0.2, 0.13, 0.05, dark); g.cube(s * 0.76, Y(0.22), 2.56, 0.15, 0.09, 0.02, "#FFE8A0");
      }
      v.box(-0.48, Y(0.78), 2.46, 0.48, Y(0.86), 2.54, dark); v.box(-0.4, Y(0.56), 2.46, 0.4, Y(0.62), 2.54, dark);
      v.box(-0.2, Y(0.14), 2.5, 0.2, Y(0.3), 2.64, "#1A1A1E"); v.box(-0.06, Y(0.18), 2.64, 0.06, Y(0.24), 2.7, P.chrome);
    }
  }
  // ---- the cab
  if (ride === "van") {
    v.box(-0.96, Y(0.8), -0.2, 0.96, Y(1.62), 1.3, body, { top });
    v.box(-0.96, Y(0.8), 1.3, 0.96, Y(1.2), 1.62, body, { top }); v.box(-0.96, Y(0.8), 1.62, 0.96, Y(0.98), 1.9, body, { top });
    v.box(-0.8, Y(1.3), 1.3, 0.8, Y(1.48), 1.32, "#203040", { ao: 0 }); for (let i = 0; i < 5; i++) v.box(-0.7 + i * 0.35 - 0.03, Y(1.28), 1.32, -0.7 + i * 0.35 + 0.03, Y(1.5), 1.35, steel);
    for (const s of [-1, 1]) {
      v.box(s * 0.96, Y(1.26), 0.2, s * 0.98, Y(1.42), 1.1, "#203040", { ao: 0 }); for (let i = 0; i < 4; i++) v.box(s * 0.98, Y(1.24), 0.3 + i * 0.24, s * 1.0, Y(1.44), 0.34 + i * 0.24, steel);
      v.box(s * 1.0, Y(0.2), -0.1, s * 1.06, Y(0.6), 1.0, steel, { top: shade(steel, 0.12) }); for (const z of [-0.04, 0.94]) for (const yy of [0.26, 0.54]) v.cube(s * 1.07, Y(yy), z, 0.04, 0.05, 0.05, P.metal);
    }
    v.box(-0.3, Y(1.62), 0.2, 0.3, Y(1.68), 0.8, dark); v.cube(0.55, Y(1.66), 0.7, 0.16, 0.08, 0.16, dark); g.cube(0.55, Y(1.76), 0.7, 0.14, 0.12, 0.14, "#FFB627");
  } else {
    cabin(v, -0.9, 0.9, Y(0.8), Y(1.4), -0.14, 1.06, body, ride === "hover" ? "#2A4A6A" : P.glass, 0.32);
    v.box(-0.92, Y(1.4), -0.16, 0.92, Y(1.44), 0.76, shade(body, -0.2));
    if (ride !== "hover") for (const s of [-1, 1]) v.box(s * 0.1, Y(1.46), -0.14, s * 0.2, Y(1.475), 0.72, acc);
    // the roof light bar
    v.box(-0.7, Y(1.46), 0.5, 0.7, Y(1.56), 0.66, dark);
    for (let i = 0; i < 6; i++) g.cube(-0.58 + i * 0.232, Y(1.51), 0.67, 0.18, 0.07, 0.02, ride === "hover" ? "#C8FAFF" : "#FFF4C0");
    if (ride === "rally") { v.box(-0.18, Y(1.46), 0.05, 0.18, Y(1.56), 0.48, body, { top }); v.box(-0.14, Y(1.47), 0.48, 0.14, Y(1.54), 0.5, dark); v.box(-0.26, Y(0.88), 1.36, 0.26, Y(1.0), 1.8, body, { top }); v.box(-0.2, Y(0.9), 1.8, 0.2, Y(0.98), 1.82, dark); }
    if (ride === "halftrack") {
      // armour: a plate on the hood, a visor over the windshield, plates on the doors
      v.box(-0.86, Y(0.88), 1.16, 0.86, Y(0.93), 2.22, steel, { top: shade(steel, 0.15) }); for (const x of [-0.78, 0.78]) for (const z of [1.24, 2.14]) v.cube(x, Y(0.95), z, 0.05, 0.04, 0.05, P.metal);
      v.box(-0.86, Y(0.8), 1.06, 0.86, Y(1.0), 1.1, steel); v.box(-0.86, Y(1.22), 0.85, 0.86, Y(1.28), 0.9, steel);
      for (const s of [-1, 1]) v.box(s * 1.0, Y(0.2), -0.1, s * 1.05, Y(0.6), 1.0, steel, { top: shade(steel, 0.12) });
    }
  }
  // ---- the bed: floor, liner, ribs, the front wall, rail caps, an open tailgate with chains
  v.box(-0.7, Y(0.44), -2.42, 0.7, Y(0.5), -0.24, bedC);
  for (let i = 0; i < 5; i++) v.box(-0.58 + i * 0.29 - 0.025, Y(0.5), -2.38, -0.58 + i * 0.29 + 0.025, Y(0.52), -0.28, "#3E3A44");
  for (const s of [-1, 1]) { v.box(s * 0.68, Y(0.5), -2.42, s * 0.7, Y(0.98), -0.24, bedC); v.box(s * 0.66, Y(0.98), -2.44, s * 1.02, Y(1.03), -0.18, dark); for (const z of [-2.1, -1.2, -0.5]) v.box(s * 0.78, Y(1.03), z - 0.05, s * 0.9, Y(1.035), z + 0.05, "#111114"); }
  v.box(-0.7, Y(0.5), -0.24, 0.7, Y(0.98), -0.12, bedC); v.box(-0.72, Y(0.98), -0.26, 0.72, Y(1.03), -0.12, dark);
  v.box(-0.68, Y(0.44), -2.8, 0.68, Y(0.5), -2.42, body, { top: bedC }); v.box(-0.68, Y(0.42), -2.82, 0.68, Y(0.5), -2.78, acc);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) v.cube(s * 0.69, Y(0.94 - k * 0.12), -2.48 - k * 0.08, 0.025, 0.06, 0.06, "#8A8E98");
  // the gear in the bed: a spare tyre, the ammo crate, a crate of bombs (sandbags on the Fortress)
  v.box(-0.66, Y(0.5), -0.72, -0.2, Y(0.64), -0.26, P.rubber); v.box(-0.53, Y(0.64), -0.6, -0.33, Y(0.66), -0.38, P.metal);
  if (ride === "halftrack") { for (let i = 0; i < 3; i++) v.box(0.22, Y(0.5 + i * 0.1), -0.74 + (i % 2) * 0.06, 0.66, Y(0.6 + i * 0.1), -0.3 + (i % 2) * 0.06, "#B8A878", { top: "#C8B888" }); }
  else { v.box(0.24, Y(0.5), -0.66, 0.66, Y(0.84), -0.28, "#5A6A3A", { top: "#7A8A54" }); v.box(0.24, Y(0.66), -0.67, 0.66, Y(0.7), -0.27, "#FFD23F"); }
  v.box(0.3, Y(0.5), -1.08, 0.64, Y(0.72), -0.76, "#B8342A", { top: "#D8483A" }); v.box(0.3, Y(0.58), -1.09, 0.64, Y(0.62), -0.75, "#1A1A1E");
  // ---- the roll cage (kept low and thin: the gunner's view runs over it)
  for (const s of [-1, 1]) {
    v.box(s * 0.82, Y(1.03), -0.34, s * 0.92, Y(1.6), -0.24, dark);
    v.box(s * 0.82, Y(1.38), -0.5, s * 0.92, Y(1.5), -0.34, dark); v.box(s * 0.82, Y(1.22), -0.66, s * 0.92, Y(1.38), -0.5, dark); v.box(s * 0.82, Y(1.03), -0.84, s * 0.92, Y(1.22), -0.66, dark);
  }
  v.box(-0.92, Y(1.52), -0.34, 0.92, Y(1.6), -0.24, dark);
  // ---- the back: tail lights, reverse lights, bumper, plate, mud flaps
  for (const s of [-1, 1]) { g.box(s * 0.74, Y(0.6), -2.45, s * 0.98, Y(0.92), -2.42, "#FF3A2A"); g.box(s * 0.74, Y(0.52), -2.45, s * 0.98, Y(0.58), -2.42, "#FFF4E0"); }
  if (ride !== "hover") { v.box(-1.02, Y(0.06), -2.62, 1.02, Y(0.3), -2.38, steel, { top: shade(steel, 0.12) }); v.box(-0.2, Y(0.1), -2.63, 0.2, Y(0.26), -2.62, "#F0F0E8"); v.box(-0.08, Y(-0.04), -2.72, 0.08, Y(0.08), -2.6, dark); }
  if (ride === "pickup" || ride === "rally") for (const s of [-1, 1]) v.box(s * 0.74, Y(-0.32), -2.08, s * 1.04, Y(0.12), -2.04, "#1A1A1E");
  // ---- each ride's own running gear
  if (ride === "monster") {
    // the lift kit: frame, springs, shocks, the driveshaft, mud guards over the giant wheels
    for (const s of [-1, 1]) v.box(s * 0.35, Y(-0.82), -2.0, s * 0.5, Y(-0.5), 2.0, dark);
    v.box(-0.06, Y(-0.82), -1.4, 0.06, Y(-0.7), 1.4, P.metal);
    for (const z of [-1.45, 1.45]) for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) v.box(s * 0.62 - (k % 2 ? 0.1 : 0.13), Y(-0.72 + k * 0.14), z - (k % 2 ? 0.1 : 0.13), s * 0.62 + (k % 2 ? 0.1 : 0.13), Y(-0.64 + k * 0.14), z + (k % 2 ? 0.1 : 0.13), acc);
      v.box(s * 0.3 - 0.04, Y(-0.8), z - 0.04, s * 0.3 + 0.04, Y(0.1), z + 0.04, P.chrome);
      v.box(s * 0.96, Y(0.22), z - 0.62, s * 1.62, Y(0.3), z + 0.62, dark, { top: "#34343C" }); v.box(s * 1.56, Y(0.0), z - 0.62, s * 1.62, Y(0.22), z + 0.62, dark);
    }
  }
  if (ride === "halftrack") for (const s of [-1, 1]) {
    v.box(s * 0.75, 0.0, -2.3, s * 1.15, 0.75, -0.5, "#2A2A2E"); for (let i = 0; i < 8; i++) v.box(s * 0.75, 0.0, -2.25 + i * 0.22, s * 1.16, 0.06, -2.15 + i * 0.22, "#4A4A50");
    for (const z of [-2.0, -1.4, -0.8]) v.cube(s * 1.16, 0.32, z, 0.03, 0.4, 0.4, P.metal);
    v.box(s * 0.72, 0.75, -2.36, s * 1.2, 0.8, -0.44, steel, { top: shade(steel, 0.15) });
    if (s < 0) for (const z of [-0.84, -0.56]) { v.box(-1.14, Y(0.5), z - 0.12, -1.0, Y(0.92), z + 0.12, "#4A5A2A", { top: "#5A6A34" }); v.box(-1.15, Y(0.86), z - 0.04, -1.13, Y(0.96), z + 0.04, dark); }
  }
  if (ride === "hover") for (const z of [-1.65, 1.45]) for (const s of [-1, 1]) {
    v.box(s * 0.62, Y(-0.36), z - 0.4, s * 1.12, Y(0.1), z + 0.4, dark, { top: "#34343C" });
    g.box(s * 0.66, Y(-0.4), z - 0.34, s * 1.08, Y(-0.36), z + 0.34, "#5AF0FF");
    v.box(s * 1.0, Y(0.4), z - 0.3, s * 1.26, Y(0.46), z + 0.3, body, { top });
  }
  partEnd(B, "hull", v, [0, Y(0.6), 0]);
  partEnd(B, "lights", g, [0, Y(0.8), 0], { glow: true });
  const wheels: WheelDef[] = [];
  const wr = ride === "monster" ? 0.95 : ride === "rally" ? 0.48 : 0.45;
  if (ride !== "hover") for (const s of [-1, 1]) {
    wheels.push({ x: s * (ride === "monster" ? 1.2 : 0.92), y: wr, z: 1.45, r: wr, w: ride === "monster" ? 0.7 : 0.34, steer: true });
    if (ride !== "halftrack") wheels.push({ x: s * (ride === "monster" ? 1.2 : 0.92), y: wr, z: -1.45, r: wr, w: ride === "monster" ? 0.7 : 0.36, steer: false });
  }
  return { wheels, seats: [{ x: -0.35, y: Y(0.55), z: 0.42, role: "driver" as const, pose: "car" as const, yaw: 0 }], hull: { c: [0, Y(0.6), 0], h: [1.05, 0.9, 2.5] } as VDef["hull"], tank: null, hp: 1000, len: 5.2, wid: 2.1 };
}

/** build (and keep) the model of a kind in a paint */
const cache = new Map<string, VDef>();
export function model(kind: ModelKind, P: Paint, o: { variant?: RigVariant; ride?: RideId } = {}): VDef {
  const key = `${kind}|${o.variant ?? ""}|${o.ride ?? ""}|${P.body}|${P.a}|${P.b}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const B: Build = { v: new Vox(), g: new Vox(), parts: [], P };
  const r = MODELS[kind](B, o);
  const def: VDef = { kind, parts: B.parts, wheels: r.wheels, seats: r.seats, hull: r.hull, tank: r.tank, hp: r.hp, len: r.len, wid: r.wid, air: !!r.air };
  cache.set(key, def);
  return def;
}
export function dropModels() { for (const d of cache.values()) for (const p of d.parts) p.geo.dispose(); cache.clear(); }

// ------------------------------------------------------------------ drawing
const _m = new THREE.Matrix4(), _root = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color(), _sc = new THREE.Matrix4();

export interface CarPose {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number;
  /** per part: 0 hidden (blown off), 1 shown */
  vis: Uint8Array;
  /** per part: a small shake offset (a hit rattles it) */
  shake: Float32Array;
  /** colour multiplier (charred wrecks go dark, a hit flashes) */
  r: number; g: number; b: number;
  /** per spinning part: its angle */
  spin: number; turret: number;
}
export function newCarPose(def: VDef): CarPose { const n = def.parts.length; return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vis: new Uint8Array(n).fill(1), shake: new Float32Array(n), r: 1, g: 1, b: 1, spin: 0, turret: 0 }; }

/** a loose part tumbling away (drawn by its kind's batch) */
export interface Loose { part: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; w: THREE.Vector3; life: number; dark: number; bounce: number }

/** every vehicle of one kind (one model) on the road: one instanced mesh per part */
export class CarBatch {
  readonly meshes: THREE.InstancedMesh[] = [];
  private n = 0;
  loose: Loose[] = [];
  constructor(readonly def: VDef, readonly cap: number, lit: THREE.Material, glow: THREE.Material) {
    for (const p of def.parts) {
      const m = new THREE.InstancedMesh(p.geo, p.glow ? glow : lit, cap + 6);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.count = 0; m.castShadow = !p.glow; m.receiveShadow = false;
      m.setColorAt(0, _c.setRGB(1, 1, 1));
      this.meshes.push(m);
    }
  }
  addTo(o: THREE.Object3D) { for (const m of this.meshes) o.add(m); }
  begin() { this.n = 0; }
  /** the root transform of a pose */
  root(p: CarPose, out: THREE.Matrix4) {
    _e.set(p.pitch, p.yaw, p.roll, "YXZ"); _q.setFromEuler(_e);
    return out.compose(_p.set(p.x, p.y, p.z), _q, _s.set(1, 1, 1));
  }
  push(p: CarPose) {
    if (this.n >= this.cap) return;
    this.root(p, _root);
    const parts = this.def.parts;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i], mesh = this.meshes[i];
      if (!p.vis[i]) { mesh.setMatrixAt(this.n, _zero); continue; }
      const sh = p.shake[i];
      let ry = 0, rz = 0;
      if (part.spin === "rotor") ry = p.spin; else if (part.spin === "tail") rz = p.spin * 1.3; else if (part.spin === "turret") ry = p.turret; else if (part.spin === "gun") rz = p.spin * 0.5;
      _e.set(sh * 0.3, ry, rz + sh * 0.2, "YXZ"); _q.setFromEuler(_e);
      _m.compose(_p.set(part.at[0] + sh * 0.05, part.at[1] + Math.abs(sh) * 0.04, part.at[2]), _q, _s.set(1, 1, 1));
      _m.premultiply(_root);
      mesh.setMatrixAt(this.n, _m);
      mesh.setColorAt(this.n, part.glow ? _c.setRGB(Math.min(1, p.r), Math.min(1, p.g), Math.min(1, p.b)) : _c.setRGB(p.r, p.g, p.b));
    }
    this.n++;
  }
  /** throw a part off a vehicle (its world transform now, a kick) */
  throwPart(i: number, p: CarPose, kick: [number, number, number], dark = 0) {
    if (this.loose.length > 24) this.loose.shift();
    const part = this.def.parts[i];
    this.root(p, _root);
    _p.set(part.at[0], part.at[1], part.at[2]).applyMatrix4(_root);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch, p.yaw, p.roll, "YXZ"));
    this.loose.push({ part: i, x: _p.x, y: _p.y, z: _p.z, vx: kick[0], vy: kick[1], vz: kick[2], q, w: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12), life: 4 + Math.random() * 2, dark, bounce: 0 });
  }
  /** the loose parts fly, bounce on the road and slide away behind (the road moves at `roadV`) */
  updateLoose(dt: number, roadV: number) {
    const L = this.loose;
    for (let k = L.length - 1; k >= 0; k--) {
      const o = L[k];
      o.life -= dt;
      o.vy -= 22 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += (o.vz - roadV) * dt;
      if (o.y < 0.12) { o.y = 0.12; if (o.vy < -2) { o.vy *= -0.35; o.vx *= 0.6; o.vz *= 0.6; o.w.multiplyScalar(0.6); o.bounce++; } else { o.vy = 0; o.vx *= 0.9; o.vz *= 0.9; o.w.multiplyScalar(0.9); } }
      _q.setFromAxisAngle(_p.copy(o.w).normalize(), o.w.length() * dt); o.q.premultiply(_q);
      if (o.life <= 0 || o.z < -260) L.splice(k, 1);
    }
  }
  end() {
    const base = this.n;
    const counts = new Array(this.meshes.length).fill(base);
    for (const o of this.loose) {
      const mesh = this.meshes[o.part], i = counts[o.part];
      if (i >= this.cap + 6) continue;
      _m.compose(_p.set(o.x, o.y, o.z), o.q, _s.set(1, 1, 1));
      mesh.setMatrixAt(i, _m);
      const d = 1 - o.dark * 0.7;
      mesh.setColorAt(i, _c.setRGB(d, d * 0.95, d * 0.9));
      counts[o.part] = i + 1;
    }
    for (let i = 0; i < this.meshes.length; i++) { const m = this.meshes[i]; m.count = counts[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  dispose() { for (const m of this.meshes) { m.removeFromParent(); m.dispose(); } }
}

// ------------------------------------------------------------------ wheels: every wheel on the road in one mesh
function wheelGeometry() {
  const v = new Vox();
  // a chunky voxel tyre (an octagon of blocks), a rim with spokes, a hub
  const ring = (r0: number, r1: number, w: number, col: string, n = 12) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      v.rotated(0, 0, 0, 0, a, 0, () => v.box(-w / 2, r0, -Math.tan(Math.PI / n) * r1 - 0.01, w / 2, r1, Math.tan(Math.PI / n) * r1 + 0.01, col, { ao: 0 }));
    }
  };
  ring(0.62, 1.0, 1.0, "#26262A");
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.13; v.rotated(0, 0, 0, 0, a, 0, () => v.box(-0.52, 0.9, -0.1, 0.52, 1.03, 0.1, "#3A3A40", { ao: 0 })); }
  ring(0.5, 0.64, 0.86, "#B8BCC6", 10);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; v.rotated(0, 0, 0, 0, a, 0, () => v.box(-0.32, 0.0, -0.07, 0.32, 0.52, 0.07, "#9A9EA8", { ao: 0 })); }
  v.box(-0.46, -0.16, -0.16, 0.46, 0.16, 0.16, "#5A5E68");
  return v.geometry();
}
export interface WheelPose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; spin: number; r: number; w: number; flat: number; dark: number }
export class WheelBatch {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(cap: number, mat: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(wheelGeometry(), mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0;
    this.mesh.setColorAt(0, _c.setRGB(1, 1, 1));
  }
  begin() { this.n = 0; }
  push(w: WheelPose) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    _e.set(w.pitch, w.yaw, w.roll, "YXZ"); _q.setFromEuler(_e);
    const sq = 1 - w.flat * 0.35;
    _m.compose(_p.set(w.x, w.y - w.flat * w.r * 0.3, w.z), _q, _s.set(1, 1, 1));
    _root.makeRotationX(w.spin);
    _root.premultiply(_sc.makeScale(w.w, w.r * sq, w.r));
    _m.multiply(_root);
    this.mesh.setMatrixAt(this.n, _m);
    const d = 1 - w.dark * 0.6;
    this.mesh.setColorAt(this.n, _c.setRGB(d, d, d));
    this.n++;
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

/** the materials vehicles are drawn with (vertex colours; glow parts unlit), bent with the road */
export function carMaterials() {
  const lit = bent(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const glow = bent(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  return { lit, glow };
}
/** every kind's rough top speed advantage over the truck and how it fights */
export const BEHAVIOUR: Record<VehicleKind, { speed: number; agile: number; ram: boolean; shoot: boolean; range: number; score: number; coins: number }> = {
  dirtbike: { speed: 1.25, agile: 1.6, ram: false, shoot: true, range: 26, score: 100, coins: 6 },
  chopper: { speed: 1.15, agile: 1.2, ram: false, shoot: true, range: 30, score: 160, coins: 9 },
  quad: { speed: 1.15, agile: 1.4, ram: true, shoot: true, range: 22, score: 120, coins: 7 },
  buggy: { speed: 1.12, agile: 1.1, ram: false, shoot: true, range: 34, score: 220, coins: 12 },
  muscle: { speed: 1.22, agile: 1.0, ram: true, shoot: false, range: 0, score: 260, coins: 14 },
  pickup: { speed: 1.05, agile: 0.8, ram: false, shoot: true, range: 40, score: 300, coins: 16 },
  jeep: { speed: 1.0, agile: 0.8, ram: true, shoot: true, range: 40, score: 380, coins: 20 },
  monster: { speed: 1.08, agile: 0.7, ram: true, shoot: false, range: 0, score: 450, coins: 24 },
  bomber: { speed: 1.35, agile: 1.3, ram: true, shoot: false, range: 0, score: 200, coins: 10 },
  rig: { speed: 0.98, agile: 0.4, ram: false, shoot: true, range: 46, score: 900, coins: 45 },
  snowmobile: { speed: 1.25, agile: 1.5, ram: false, shoot: true, range: 26, score: 110, coins: 6 },
  hoverbike: { speed: 1.3, agile: 1.7, ram: false, shoot: true, range: 28, score: 120, coins: 7 },
};
export const BIKES: VehicleKind[] = ["dirtbike", "chopper", "snowmobile", "hoverbike"];
export const isBike = (k: ModelKind) => k === "dirtbike" || k === "chopper" || k === "snowmobile" || k === "hoverbike";
