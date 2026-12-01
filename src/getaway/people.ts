// Getaway Gunner's pixel people. Each is a set of box parts wrapped in a pixel skin painted here (64 pixels wide, as
// tall as the parts need) with a second "glow" skin for visors, goggles and gun lights. All the people of one kind
// are drawn together (one instanced mesh per part); a person's whole body can tip and tumble (thrown off a bike, blown
// out of a buggy), and each part bends for the pose.
//
// The Getaway Crew: Ace (red leather jacket, aviators, the assault rifle), Juno (pink buns, goggles on her forehead,
// twin SMGs), Moose (a big bearded trucker in a cap and vest, the heavy machine gun), Vee (welding mask flipped up,
// overalls, the grenade launcher), Hawk (cowboy hat, poncho and scarf, the marksman rifle) and Sparks (headphones,
// lab coat, the tesla gun with its coils). Rosa drives. The gangs' riders and gunners wear their world's colours and
// gear — bandanas, helmets, skull masks, mohawks, hats, hoods, gas masks, horned helmets, visors or goggles — and
// carry pistols or machine guns. Hostages wave from the cages.
import * as THREE from "three";
import { makeRng, shade } from "./util";
import { bent } from "./bend";
import type { Gang } from "./worlds";

export type CrewId = "ace" | "juno" | "moose" | "vee" | "hawk" | "sparks";
export type PersonKind = CrewId | "driver" | "thug" | "gunman" | "hostage";
type Role = "body" | "head" | "armL" | "armR" | "legL" | "legR" | "hat" | "brim" | "visor" | "pack" | "beard" | "buns" | "cape" | "mask" | "horns" | "mohawk"
  | "rifle" | "smg" | "smg2" | "hmg" | "launcher" | "marksman" | "tesla" | "rocket" | "minigun" | "rail" | "flak" | "pistol" | "mg"
  | "scatter" | "cannon" | "carbine" | "autoshot" | "repeater" | "lance" | "rotary" | "inferno" | "thunder" | "laser" | "mortar" | "gatling" | "doom";
export type GunPart = "rifle" | "smg" | "hmg" | "launcher" | "marksman" | "tesla" | "rocket" | "minigun" | "rail" | "flak" | "pistol" | "mg"
  | "scatter" | "cannon" | "carbine" | "autoshot" | "repeater" | "lance" | "rotary" | "inferno" | "thunder" | "laser" | "mortar" | "gatling" | "doom";
const GUN_ROLES: Role[] = ["rifle", "smg", "smg2", "hmg", "launcher", "marksman", "tesla", "rocket", "minigun", "rail", "flak", "pistol", "mg",
  "scatter", "cannon", "carbine", "autoshot", "repeater", "lance", "rotary", "inferno", "thunder", "laser", "mortar", "gatling", "doom"];
interface PartDef { role: Role; size: [number, number, number]; uv: [number, number]; pivot: [number, number, number]; off: [number, number, number]; parent?: number }
interface PersonDef { px: number; parts: PartDef[]; th: number }

// a chibi humanoid in pixels: legs 6, body 7, head 9 → 22 px tall
type Dims = { head?: [number, number, number]; body?: [number, number, number]; arm?: [number, number, number]; leg?: [number, number, number] };
const human = (o: Dims = {}): PartDef[] => {
  const head = o.head ?? [10, 9, 9], body = o.body ?? [8, 7, 5], arm = o.arm ?? [3, 7, 3], leg = o.leg ?? [3, 6, 3];
  const hip = leg[1], neck = leg[1] + body[1], sh = neck - 0.5;
  return [
    { role: "legR", size: leg, uv: [0, 0], pivot: [-body[0] / 4, hip, 0], off: [-leg[0] / 2, -leg[1], -leg[2] / 2] },
    { role: "legL", size: leg, uv: [0, 0], pivot: [body[0] / 4, hip, 0], off: [-leg[0] / 2, -leg[1], -leg[2] / 2] },
    { role: "body", size: body, uv: [0, 0], pivot: [0, hip, 0], off: [-body[0] / 2, 0, -body[2] / 2] },
    { role: "head", size: head, uv: [0, 0], pivot: [0, neck, 0], off: [-head[0] / 2, 0, -head[2] / 2] },
    { role: "armR", size: arm, uv: [0, 0], pivot: [-body[0] / 2 - arm[0] / 2, sh, 0], off: [-arm[0] / 2, -arm[1], -arm[2] / 2] },
    { role: "armL", size: arm, uv: [0, 0], pivot: [body[0] / 2 + arm[0] / 2, sh, 0], off: [-arm[0] / 2, -arm[1], -arm[2] / 2] },
  ];
};
const LEG_R = 0, LEG_L = 1, BODY = 2, HEAD = 3, ARM_R = 4, ARM_L = 5;
function packed(parts: PartDef[]): { parts: PartDef[]; th: number } {
  let x = 0, y = 0, row = 0;
  const out = parts.map((p) => {
    const [w, h, d] = p.size, pw = Math.ceil(2 * (Math.ceil(w) + Math.ceil(d))), ph = Math.ceil(d) + Math.ceil(h);
    if (x + pw > 64) { x = 0; y += row; row = 0; }
    const o = { ...p, uv: [x, y] as [number, number] };
    x += pw; row = Math.max(row, ph);
    return o;
  });
  const need = y + row;
  return { parts: out, th: need <= 64 ? 64 : need <= 96 ? 96 : need <= 128 ? 128 : need <= 192 ? 192 : 256 };
}
const def = (px: number, parts: PartDef[]): PersonDef => { const p = packed(parts); return { px, parts: p.parts, th: p.th }; };
const gun = (role: Role, size: [number, number, number], parent = ARM_R): PartDef => ({ role, size, uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-size[0] / 2, -size[1] + 1, -size[2] / 2], parent });
const CREW_GUNS: PartDef[] = [
  gun("rifle", [2, 11, 3]), gun("smg", [2, 7, 3]), gun("smg2", [2, 7, 3], ARM_L), gun("hmg", [3.6, 12, 4]), gun("launcher", [4, 10, 4]),
  gun("marksman", [1.6, 15, 2.6]), gun("tesla", [3.4, 10, 3.4]), gun("rocket", [3.2, 13, 3.2]), gun("minigun", [4.2, 12, 4.2]), gun("rail", [2.4, 14, 3]), gun("flak", [3, 11, 3]),
  gun("scatter", [2.6, 12, 3]), gun("cannon", [2.4, 7, 3.6]), gun("carbine", [2, 12, 3]), gun("autoshot", [3.2, 11, 3.6]), gun("repeater", [3, 11, 3.6]),
  gun("lance", [2.2, 16, 2.8]), gun("rotary", [4.6, 12, 4.6]), gun("inferno", [3.6, 11, 3.6]), gun("thunder", [3.8, 12, 3.8]), gun("laser", [2.6, 14, 3]),
  gun("mortar", [4.6, 9, 4.6]), gun("gatling", [5.2, 12, 5.2]), gun("doom", [4.8, 14, 4.8]),
];
const top = (role: Role, size: [number, number, number], y: number, z = 0, parent = HEAD): PartDef => ({ role, size, uv: [0, 0], pivot: [0, y, z], off: [-size[0] / 2, 0, -size[2] / 2], parent });

export const PEOPLE: Record<PersonKind, PersonDef> = {
  ace: def(0.08, [...human(), top("hat", [10.4, 2, 9.4], 7.2, -0.2), ...CREW_GUNS]),
  juno: def(0.078, [...human({ body: [7, 6, 5], arm: [3, 6, 3] }), top("buns", [12, 3, 3], 8, -2), top("visor", [10.6, 2, 2], 6.5, 3.6), ...CREW_GUNS]),
  moose: def(0.09, [...human({ head: [10, 9, 9], body: [11, 8, 7], arm: [4, 8, 4], leg: [4, 6, 4] }), top("hat", [10.6, 3, 9.6], 7, -0.2), top("brim", [10, 1, 4], 7, 5), top("beard", [10.2, 4, 2], 0, 3.6), ...CREW_GUNS]),
  vee: def(0.08, [...human(), top("mask", [10.6, 3, 10.6], 7.5, -0.6), top("pack", [7, 6, 3], -6, -4), ...CREW_GUNS]),
  hawk: def(0.08, [...human(), top("hat", [14, 2, 14], 7.4), top("brim", [8, 3, 8], 9.2), { role: "cape", size: [10, 8, 1], uv: [0, 0], pivot: [0, 13, -2.6], off: [-5, -8, -1] }, ...CREW_GUNS]),
  sparks: def(0.08, [...human(), top("visor", [11, 3, 2.5], 4.5, 3.6), top("hat", [12, 4, 4], 5, 0), { role: "cape", size: [9, 10, 1], uv: [0, 0], pivot: [0, 13, -2.6], off: [-4.5, -10, -1] }, ...CREW_GUNS]),
  driver: def(0.08, [...human(), top("hat", [10.4, 2, 9.4], 7.2), top("brim", [10, 1, 4], 7.2, 5)]),
  thug: def(0.078, [...human({ body: [8, 7, 5] }), top("mask", [10.4, 4, 9.6], 0.5, 0.2), top("hat", [10.6, 3, 9.8], 7, -0.2), top("horns", [14, 3, 2], 7.5, 0), top("mohawk", [2, 4, 9], 8.4), gun("pistol", [2, 5, 3])]),
  gunman: def(0.08, [...human({ body: [9, 7, 6], arm: [3.4, 7, 3.4] }), top("mask", [10.4, 4, 9.6], 0.5, 0.2), top("hat", [10.6, 3, 9.8], 7, -0.2), top("horns", [14, 3, 2], 7.5, 0), top("mohawk", [2, 4, 9], 8.4), gun("mg", [3, 12, 3.4])]),
  hostage: def(0.074, human()),
};
export const isCrew = (k: PersonKind): k is CrewId => k === "ace" || k === "juno" || k === "moose" || k === "vee" || k === "hawk" || k === "sparks";

// ------------------------------------------------------------------ geometry with skin UVs
function partGeometry(p: PartDef, px: number, th: number) {
  const [w, h, d] = p.size, [u, v] = p.uv, TW = 64;
  const W = Math.ceil(w), H = Math.ceil(h), D = Math.ceil(d);
  const regions: Record<string, [number, number, number, number]> = {
    top: [u + D, v, W, D], bottom: [u + D + W, v, W, D], right: [u, v + D, D, H], front: [u + D, v + D, W, H], left: [u + D + W, v + D, D, H], back: [u + D + W + D, v + D, W, H],
  };
  const faces: [string, number[], number[], number[], number[]][] = [
    ["left", [1, 0, 0], [1, 0, 1], [0, 0, -1], [0, 1, 0]],
    ["right", [-1, 0, 0], [0, 0, 0], [0, 0, 1], [0, 1, 0]],
    ["top", [0, 1, 0], [0, 1, 1], [1, 0, 0], [0, 0, -1]],
    ["bottom", [0, -1, 0], [0, 0, 0], [1, 0, 0], [0, 0, 1]],
    ["front", [0, 0, 1], [0, 0, 1], [1, 0, 0], [0, 1, 0]],
    ["back", [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0]],
  ];
  const pos: number[] = [], nrm: number[] = [], uvs: number[] = [], idx: number[] = [];
  const e = 0.02;
  for (const [name, n, o, uu, vv] of faces) {
    const [rx, ry, rw, rh] = regions[name];
    const base = pos.length / 3;
    for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const lx = o[0] + uu[0] * a + vv[0] * c, ly = o[1] + uu[1] * a + vv[1] * c, lz = o[2] + uu[2] * a + vv[2] * c;
      pos.push((p.off[0] + lx * w) * px, (p.off[1] + ly * h) * px, (p.off[2] + lz * d) * px);
      nrm.push(n[0], n[1], n[2]);
      uvs.push((rx + (a ? rw - e : e)) / TW, 1 - (ry + (c ? e : rh - e)) / th);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// ------------------------------------------------------------------ skins
type Paint = (x: number, y: number, w: number, h: number) => string;
class Skin {
  cv = document.createElement("canvas"); ctx: CanvasRenderingContext2D;
  gv = document.createElement("canvas"); gtx: CanvasRenderingContext2D;
  r: () => number;
  constructor(seed: number, th: number) {
    this.cv.width = 64; this.cv.height = th; this.gv.width = 64; this.gv.height = th;
    this.ctx = this.cv.getContext("2d")!; this.gtx = this.gv.getContext("2d")!;
    this.gtx.fillStyle = "#000"; this.gtx.fillRect(0, 0, 64, th);
    this.r = makeRng(seed);
  }
  px(x: number, y: number, c: string, glow = false) { this.ctx.fillStyle = c; this.ctx.fillRect(x, y, 1, 1); if (glow) { this.gtx.fillStyle = c; this.gtx.fillRect(x, y, 1, 1); } }
  rect(x: number, y: number, w: number, h: number, f: Paint | string, glow = false) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, typeof f === "string" ? f : f(i, j, w, h), glow); }
  part(p: PartDef, base: string, o: { grain?: number; rim?: number; top?: string; bottom?: string; glow?: boolean } = {}) {
    const [w, h, d] = p.size.map(Math.ceil) as [number, number, number], [u, v] = p.uv;
    const grain = o.grain ?? 0.07, rim = o.rim ?? 0.16;
    const face = (x0: number, y0: number, fw: number, fh: number, c: string, light: number) =>
      this.rect(x0, y0, fw, fh, (i, j) => { const edge = i === 0 || j === 0 || i === fw - 1 || j === fh - 1; return shade(c, light - (j / Math.max(1, fh)) * 0.14 + (this.r() - 0.5) * grain - (edge ? rim : 0)); }, o.glow);
    face(u + d, v, w, d, o.top ?? base, 0.12); face(u + d + w, v, w, d, o.bottom ?? base, -0.2);
    face(u, v + d, d, h, base, -0.04); face(u + d, v + d, w, h, base, 0.04); face(u + d + w, v + d, d, h, base, -0.04); face(u + d + w + d, v + d, w, h, base, -0.08);
  }
  band(p: PartDef, fromTop: number, rows: number, c: string | Paint, glow = false) { const [w, , d] = p.size.map(Math.ceil), [u, v] = p.uv; this.rect(u, v + d + fromTop, 2 * (w + d), rows, c, glow); }
  front(p: PartDef) { const [w, h, d] = p.size.map(Math.ceil), [u, v] = p.uv; return { x: u + d, y: v + d, w, h }; }
  back(p: PartDef) { const [w, h, d] = p.size.map(Math.ceil), [u, v] = p.uv; return { x: u + d + w + d, y: v + d, w, h }; }
  topFace(p: PartDef) { const [w, , d] = p.size.map(Math.ceil), [u, v] = p.uv; return { x: u + d, y: v, w, h: d }; }
  bottomFace(p: PartDef) { const [w, , d] = p.size.map(Math.ceil), [u, v] = p.uv; return { x: u + d + w, y: v, w, h: d }; }
  textures() {
    const t = new THREE.CanvasTexture(this.cv), g = new THREE.CanvasTexture(this.gv);
    for (const x of [t, g]) { x.magFilter = THREE.NearestFilter; x.minFilter = THREE.NearestFilter; x.generateMipmaps = false; x.colorSpace = THREE.SRGBColorSpace; }
    return { map: t, glow: g };
  }
}

const CREW_LOOK: Record<CrewId | "driver", { skin: string; hair: string; a: string; b: string; c: string; glow: string }> = {
  ace: { skin: "#E8B48E", hair: "#2A1A14", a: "#D8342E", b: "#3A2A2A", c: "#2E3A5A", glow: "#FFD23F" },
  juno: { skin: "#F0C8A8", hair: "#FF6FB8", a: "#3AE0F0", b: "#2A2A3A", c: "#5A3A7A", glow: "#7CF5FF" },
  moose: { skin: "#C88A62", hair: "#5A3A22", a: "#4E8E48", b: "#6A4A2E", c: "#3A4A6A", glow: "#FFB627" },
  vee: { skin: "#8A5A3E", hair: "#1A1A1A", a: "#F0A83A", b: "#3A5A8A", c: "#3A3A44", glow: "#FF8A3D" },
  hawk: { skin: "#E0A882", hair: "#8A5A2E", a: "#A8542E", b: "#E8D8B0", c: "#4A3A2E", glow: "#7CF5FF" },
  sparks: { skin: "#F0D0B0", hair: "#E8E8F0", a: "#B85AFF", b: "#F0F0F8", c: "#3A3A4A", glow: "#B6FF5C" },
  driver: { skin: "#C89070", hair: "#2A1A14", a: "#2E8AE8", b: "#F0F0F0", c: "#2E3A4A", glow: "#FFD23F" },
};

function paintGuns(s: Skin, P: PartDef[], acc: string) {
  const has = (r: Role) => P.some((p) => p.role === r), by = (r: Role) => P.find((p) => p.role === r)!;
  const g = (role: Role, base: string, trim: string, muzzle: string, band?: [number, number, string, boolean]) => {
    if (!has(role)) return;
    const p = by(role); s.part(p, base, { rim: 0.2 }); s.band(p, 1, 1, trim); s.band(p, Math.max(2, Math.floor(p.size[1]) - 3), 1, trim);
    const bf = s.bottomFace(p); s.rect(bf.x, bf.y, bf.w, bf.h, muzzle, true);
    if (band) s.band(p, band[0], band[1], band[2], band[3]);
  };
  g("rifle", "#3A3E46", acc, "#FFE45C", [4, 1, "#7A5436", false]);
  g("smg", "#2E3240", acc, "#FFB627"); g("smg2", "#2E3240", acc, "#FFB627");
  g("hmg", "#4A4E3A", "#2A2A30", "#FF8A3D", [3, 1, "#C8A83A", false]);
  g("launcher", "#5A6A3A", "#E8402E", "#FF5A2A", [2, 2, "#3A3A40", false]);
  g("marksman", "#3A3A44", "#7A5436", "#7CF5FF", [2, 1, "#7CF5FF", true]);
  g("tesla", "#E8ECF5", "#B98AFF", "#B6FF5C", [3, 4, "#B6FF5C", true]);
  g("rocket", "#4E6A3A", "#E23B3B", "#FF5A2A");
  g("minigun", "#5A5E6A", "#E8402E", "#FF8A3D", [4, 1, "#2A2A33", false]);
  g("rail", "#E8ECF5", "#3DF5FF", "#3DF5FF", [4, 2, "#3DF5FF", true]);
  g("flak", "#7A4E2E", "#3A3A44", "#FF8A3D");
  g("scatter", "#6A4A2E", "#2A2A30", "#FF8A3D", [6, 3, "#3A2A1E", false]);
  g("cannon", "#C8CCD4", "#3A3A44", "#FFE45C", [2, 2, "#6A4A2E", false]);
  g("carbine", "#2E3A44", "#5AF0FF", "#5AF0FF", [3, 1, "#5AF0FF", true]);
  g("autoshot", "#3A3A44", "#FF6A3A", "#FF8A3D", [5, 3, "#26262A", false]);
  g("repeater", "#E8E0F8", "#C88AFF", "#C88AFF", [3, 4, "#C88AFF", true]);
  g("lance", "#F0F4FF", "#3DF5FF", "#3DF5FF", [5, 6, "#3DF5FF", true]);
  g("rotary", "#4A4E58", "#FFB627", "#FFB627", [4, 1, "#26262A", false]);
  g("inferno", "#C83A2A", "#FFB627", "#FF6A2A", [2, 4, "#FFB627", false]);
  g("thunder", "#2E3A2E", "#B6FF5C", "#B6FF5C", [3, 5, "#B6FF5C", true]);
  g("laser", "#2A2A36", "#FF4AD8", "#FF4AD8", [4, 5, "#FF4AD8", true]);
  g("mortar", "#5A6A3A", "#FFD23F", "#FFD23F", [3, 2, "#3A3A30", false]);
  g("gatling", "#3A3E48", "#FFD23F", "#FFE45C", [5, 2, "#E8402E", false]);
  g("doom", "#1A1A22", "#FF3A5A", "#FF3A5A", [4, 4, "#FF3A5A", true]);
  g("pistol", "#3A3A44", "#5A5A66", "#FFB627");
  g("mg", "#3A3E34", "#2A2A30", "#FF8A3D", [3, 1, "#B8A878", false]);
}

function paintPerson(kind: PersonKind, gang: Gang | null, seed: number) {
  const D = PEOPLE[kind], s = new Skin(seed, D.th), P = D.parts;
  const has = (r: Role) => P.some((p) => p.role === r), by = (r: Role) => P.find((p) => p.role === r)!;
  const head = by("head"), body = by("body");
  const legs = [by("legL"), by("legR")], arms = [by("armL"), by("armR")];
  const face = (skin: string, hair: string, o: { eyes?: string; mouth?: string; glasses?: string; beard?: string } = {}) => {
    s.part(head, skin);
    const f = s.front(head);
    s.band(head, 0, 2, (i) => (i % 5 === 0 ? shade(hair, 0.15) : hair));
    { const bk = s.back(head); s.rect(bk.x, bk.y, bk.w, bk.h - 2, (i, j) => shade(hair, (i + j) % 4 === 0 ? 0.12 : -0.05)); }
    { const t = s.topFace(head); s.rect(t.x, t.y, t.w, t.h, (i, j) => shade(hair, (i + j) % 3 === 0 ? 0.1 : 0)); }
    if (o.glasses) { s.rect(f.x + 1, f.y + 3, f.w - 2, 1, "#1A1A1E"); s.rect(f.x + 1, f.y + 4, 3, 2, o.glasses, true); s.rect(f.x + f.w - 4, f.y + 4, 3, 2, o.glasses, true); }
    else { s.rect(f.x + 2, f.y + 4, 2, 2, o.eyes ?? "#1A1420"); s.rect(f.x + f.w - 4, f.y + 4, 2, 2, o.eyes ?? "#1A1420"); s.px(f.x + 2, f.y + 4, "#FFFFFF"); s.px(f.x + f.w - 4, f.y + 4, "#FFFFFF"); }
    s.rect(f.x + 4, f.y + 7, f.w - 8, 1, o.mouth ?? shade(skin, -0.45));
    if (o.beard) { s.rect(f.x + 1, f.y + 6, f.w - 2, 3, (i, j) => shade(o.beard!, (i + j) % 3 === 0 ? 0.1 : 0)); s.rect(f.x + 4, f.y + 7, f.w - 8, 1, "#3A1A14"); }
  };
  if (isCrew(kind) || kind === "driver") {
    const L = CREW_LOOK[kind];
    face(L.skin, L.hair, { glasses: kind === "ace" ? "#3A3A44" : undefined, beard: kind === "moose" ? L.hair : undefined });
    s.part(body, L.b, { grain: 0.09 });
    const bf = s.front(body);
    if (kind === "ace") { s.part(body, L.a, { grain: 0.1 }); s.rect(bf.x + 3, bf.y, 2, bf.h, "#F0E8E0"); s.rect(bf.x + 1, bf.y + 1, 1, bf.h - 2, shade(L.a, -0.25)); s.rect(bf.x + bf.w - 2, bf.y + 1, 1, bf.h - 2, shade(L.a, -0.25)); s.band(body, bf.h - 2, 1, "#2A1A14"); s.px(bf.x + 4, bf.y + bf.h - 2, "#FFD23F"); }
    else if (kind === "juno") { s.rect(bf.x, bf.y, bf.w, bf.h, (i, j) => (j < 2 ? L.skin : (i + j) % 6 === 0 ? shade(L.a, 0.2) : L.a)); s.band(body, bf.h - 1, 1, "#2A2A3A"); }
    else if (kind === "moose") { s.rect(bf.x, bf.y, bf.w, bf.h, (i, j) => ((i + Math.floor(j / 2)) % 4 < 2 ? "#C83A2A" : "#8A2A22")); s.rect(bf.x, bf.y, 3, bf.h, L.b); s.rect(bf.x + bf.w - 3, bf.y, 3, bf.h, L.b); s.band(body, bf.h - 2, 1, "#2A1A14"); s.rect(bf.x + 4, bf.y + bf.h - 2, 3, 1, "#C8C8C8"); }
    else if (kind === "vee") { s.part(body, L.b); s.rect(bf.x + 2, bf.y, 1, 4, L.a); s.rect(bf.x + bf.w - 3, bf.y, 1, 4, L.a); s.rect(bf.x + 2, bf.y + 3, bf.w - 4, 3, shade(L.b, -0.1)); s.rect(bf.x + 3, bf.y + 4, 2, 1, L.a); }
    else if (kind === "hawk") { s.rect(bf.x, bf.y, bf.w, bf.h, (i, j) => ((i + j) % 4 === 0 ? shade(L.a, -0.15) : L.a)); s.rect(bf.x, bf.y, bf.w, 2, "#C83A2A"); s.band(body, bf.h - 2, 1, "#3A2A1E"); }
    else if (kind === "sparks") { s.part(body, L.b); s.rect(bf.x + 3, bf.y + 1, 2, bf.h - 1, L.a); s.rect(bf.x + 1, bf.y + 3, 1, 2, L.glow, true); }
    else { s.part(body, L.a); s.rect(bf.x + 3, bf.y, 2, bf.h, L.b); s.band(body, bf.h - 2, 1, "#2A2A30"); }
    for (const a of arms) { s.part(a, kind === "juno" ? L.skin : kind === "vee" ? L.b : kind === "moose" ? "#C83A2A" : L.a); s.band(a, Math.floor(a.size[1]) - 2, 2, kind === "vee" ? "#3A3A3A" : L.skin); if (kind === "juno") s.band(a, 0, 2, L.a); }
    for (const l of legs) { s.part(l, L.c); s.band(l, Math.floor(l.size[1]) - 2, 2, kind === "hawk" ? "#6A4A2E" : "#2A2226"); }
    if (has("hat")) {
      const h = by("hat");
      if (kind === "hawk") { s.part(h, "#8A5A2E", { rim: 0.2 }); s.band(h, 0, 1, "#3A2A1E"); } else if (kind === "sparks") { s.part(h, "#3A3A4A"); s.band(h, 1, 1, L.a); }
      else if (kind === "moose") { s.part(h, L.a); s.band(h, 0, 1, "#F0F0F0"); const ff = s.front(h); s.rect(ff.x + 3, ff.y + 1, 4, 1, "#F0F0F0"); }
      else s.part(h, kind === "driver" ? L.a : L.hair);
    }
    if (has("brim")) s.part(by("brim"), kind === "hawk" ? "#8A5A2E" : kind === "moose" ? L.a : L.a);
    if (has("beard")) { const b = by("beard"); s.part(b, L.hair, { grain: 0.14 }); }
    if (has("buns")) { const b = by("buns"); s.part(b, L.hair); }
    if (has("visor")) { const v = by("visor"); s.part(v, kind === "juno" ? "#3A3A44" : "#2A2A30"); const vf = s.front(v); if (kind === "juno") { s.rect(vf.x + 1, vf.y, 4, vf.h, "#7CC8E8", true); s.rect(vf.x + vf.w - 5, vf.y, 4, vf.h, "#7CC8E8", true); } else s.rect(vf.x, vf.y, vf.w, vf.h, (i) => (i % 3 === 0 ? "#FFFFFF" : L.glow), true); }
    if (has("mask")) { const m = by("mask"); s.part(m, "#5A5E68", { rim: 0.2 }); const mf = s.front(m); s.rect(mf.x + 2, mf.y + 1, mf.w - 4, 1, "#1A1A1E"); s.rect(mf.x + 3, mf.y + 1, mf.w - 6, 1, "#3AE0A0", true); }
    if (has("pack")) { const p = by("pack"); s.part(p, "#5A6A3A"); const pf = s.back(p); for (let i = 0; i < 3; i++) s.rect(pf.x + 1 + i * 2, pf.y + 1, 1, 3, "#E8402E"); }
    if (has("cape")) s.part(by("cape"), kind === "hawk" ? shade(L.a, -0.1) : "#F0F0F8", { grain: 0.1 });
    paintGuns(s, P, L.a);
    return s.textures();
  }
  if (kind === "hostage") {
    const shirts = ["#3E8EF0", "#F0D23A", "#E8783A", "#7AC83A", "#E85AA8"];
    const shirt = shirts[seed % shirts.length], skins = ["#E8B48E", "#C88A62", "#8A5A3E", "#F0C8A8"];
    face(skins[seed % skins.length], ["#3A2A1A", "#8A5A2E", "#1A1A1A", "#E8C870"][seed % 4]);
    { const f = s.front(head); s.rect(f.x + 4, f.y + 6, f.w - 8, 2, "#3A1A14"); }
    s.part(body, shirt); for (const a of arms) { s.part(a, shirt); s.band(a, Math.floor(a.size[1]) - 2, 2, skins[seed % skins.length]); }
    for (const l of legs) s.part(l, "#3A4A6A");
    return s.textures();
  }
  // the gangs
  const G = gang ?? { name: "", a: "#E8402E", b: "#3A2A2A", skin: "#7EC850", gear: "bandana" as const };
  const skin = G.skin, a = G.a, b = G.b;
  face(skin, shade(b, -0.2), { eyes: G.gear === "skull" ? "#7CF5FF" : "#FF3A2A", mouth: "#2A1A14" });
  { const f = s.front(head); s.px(f.x + 2, f.y + 4, G.gear === "skull" ? "#7CF5FF" : "#FFD23F", true); s.px(f.x + f.w - 3, f.y + 4, G.gear === "skull" ? "#7CF5FF" : "#FFD23F", true); s.rect(f.x + 3, f.y + 7, f.w - 6, 1, "#F0E8D8"); }
  if (G.gear === "skull") { s.part(head, "#E8E4D4", { grain: 0.1 }); const f = s.front(head); s.rect(f.x + 1, f.y + 3, 3, 3, "#1A1A22"); s.rect(f.x + f.w - 4, f.y + 3, 3, 3, "#1A1A22"); s.px(f.x + 2, f.y + 4, "#7CF5FF", true); s.px(f.x + f.w - 3, f.y + 4, "#7CF5FF", true); for (let i = 2; i < f.w - 2; i++) s.px(f.x + i, f.y + 7, i % 2 ? "#1A1A1A" : "#E8E4D4"); }
  s.part(body, kind === "gunman" ? shade(b, 0.1) : b, { grain: 0.12 });
  { const bf = s.front(body); s.rect(bf.x + 1, bf.y + 1, bf.w - 2, 2, a); s.rect(bf.x + Math.floor(bf.w / 2) - 1, bf.y + 3, 2, 2, shade(a, 0.2)); if (kind === "gunman") { s.rect(bf.x, bf.y + 4, bf.w, 1, "#C8A83A"); for (let i = 0; i < bf.w; i += 2) s.px(bf.x + i, bf.y + 4, "#E8D86A"); } }
  for (const ar of arms) { s.part(ar, b); s.band(ar, 0, 2, a); s.band(ar, Math.floor(ar.size[1]) - 2, 2, "#2A2A2A"); }
  for (const l of legs) { s.part(l, shade(b, -0.15)); s.band(l, Math.floor(l.size[1]) - 2, 2, "#1A1A1E"); }
  // the gear of this gang: everything else is hidden by the pose
  if (has("mask")) { const m = by("mask"); s.part(m, G.gear === "gasmask" ? "#4A4E44" : a, { rim: 0.12 }); const mf = s.front(m); if (G.gear === "gasmask") { s.rect(mf.x + 4, mf.y + 1, 3, 3, "#2A2A2A"); s.rect(mf.x + 1, mf.y, 3, 2, "#9AFF3A", true); s.rect(mf.x + mf.w - 4, mf.y, 3, 2, "#9AFF3A", true); } else for (let i = 0; i < mf.w; i++) if ((i * 7) % 5 === 0) s.px(mf.x + i, mf.y + 1, "#F0F0F0"); }
  if (has("hat")) { const h = by("hat"); const col = G.gear === "helmet" ? a : G.gear === "visor" ? "#2A2A3A" : G.gear === "goggles" ? b : G.gear === "hood" ? b : G.gear === "horns" ? "#8A8E98" : "#6A4A2E"; s.part(h, col, { rim: 0.18 }); if (G.gear === "helmet") s.band(h, 1, 1, "#F0F0F0"); if (G.gear === "visor" || G.gear === "goggles") { const hf = s.front(h); s.rect(hf.x + 1, hf.y + 1, hf.w - 2, 2, G.gear === "visor" ? a : "#7CC8E8", true); } }
  if (has("horns")) s.part(by("horns"), "#F0E6D0", { rim: 0.2 });
  if (has("mohawk")) s.part(by("mohawk"), a, { top: shade(a, 0.3) });
  paintGuns(s, P, a);
  return s.textures();
}

/** which of a gang member's gear parts are worn */
export function gearVis(kind: PersonKind, gang: Gang | null, vis: Uint8Array) {
  const P = PEOPLE[kind].parts;
  for (let i = 0; i < P.length; i++) {
    const r = P[i].role;
    if (r === "mask") vis[i] = !isCrew(kind) && kind !== "hostage" && (gang?.gear === "bandana" || gang?.gear === "gasmask") ? 1 : isCrew(kind) ? 1 : 0;
    else if (r === "hat") vis[i] = isCrew(kind) || kind === "driver" ? 1 : gang && ["helmet", "hat", "hood", "visor", "goggles", "horns"].includes(gang.gear) ? 1 : 0;
    else if (r === "horns") vis[i] = gang?.gear === "horns" ? 1 : 0;
    else if (r === "mohawk") vis[i] = gang?.gear === "mohawk" ? 1 : 0;
  }
}

// ------------------------------------------------------------------ instanced drawing
export interface PersonPose {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; scale: number;
  rot: Float32Array; vis: Uint8Array; bob: number;
  r: number; g: number; b: number;
}
export function newPersonPose(kind: PersonKind): PersonPose { const n = PEOPLE[kind].parts.length; return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, scale: 1, rot: new Float32Array(n * 3), vis: new Uint8Array(n).fill(1), bob: 0, r: 1, g: 1, b: 1 }; }

const _m = new THREE.Matrix4(), _root = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _locals: THREE.Matrix4[] = Array.from({ length: 48 }, () => new THREE.Matrix4());
const _zero = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color();

export class PeopleBatch {
  readonly meshes: THREE.InstancedMesh[] = [];
  private n = 0; private shown: Uint8Array;
  private mat: THREE.MeshLambertMaterial; private tex: { map: THREE.Texture; glow: THREE.Texture };
  constructor(readonly kind: PersonKind, gang: Gang | null, readonly cap: number, seed = 1) {
    const D = PEOPLE[kind];
    this.tex = paintPerson(kind, gang, seed);
    this.mat = bent(new THREE.MeshLambertMaterial({ map: this.tex.map, emissiveMap: this.tex.glow, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 1 }));
    for (const p of D.parts) {
      const m = new THREE.InstancedMesh(partGeometry(p, D.px, D.th), this.mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = true;
      m.setColorAt(0, _c.setRGB(1, 1, 1));
      this.meshes.push(m);
    }
    this.shown = new Uint8Array(D.parts.length);
  }
  addTo(o: THREE.Object3D) { for (const m of this.meshes) o.add(m); }
  begin() { this.n = 0; this.shown.fill(0); }
  push(p: PersonPose) {
    if (this.n >= this.cap) return;
    const D = PEOPLE[this.kind];
    _e.set(p.pitch, p.yaw, p.roll, "YXZ"); _q.setFromEuler(_e);
    _root.compose(_p.set(p.x, p.y + p.bob, p.z), _q, _s.set(p.scale, p.scale, p.scale));
    for (let i = 0; i < D.parts.length; i++) {
      const part = D.parts[i];
      _p.set(part.pivot[0] * D.px, part.pivot[1] * D.px, part.pivot[2] * D.px);
      _e.set(p.rot[i * 3], p.rot[i * 3 + 1], p.rot[i * 3 + 2], "YXZ"); _q.setFromEuler(_e);
      _locals[i].compose(_p, _q, _s.set(1, 1, 1));
      if (part.parent !== undefined) _locals[i].premultiply(_locals[part.parent]);
    }
    for (let i = 0; i < D.parts.length; i++) {
      this.shown[i] |= p.vis[i];
      if (!p.vis[i]) this.meshes[i].setMatrixAt(this.n, _zero);
      else { _m.multiplyMatrices(_root, _locals[i]); this.meshes[i].setMatrixAt(this.n, _m); }
      this.meshes[i].setColorAt(this.n, _c.setRGB(p.r, p.g, p.b));
    }
    this.n++;
  }
  end() { this.meshes.forEach((m, i) => { m.count = this.n; m.visible = this.n > 0 && !!this.shown[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.removeFromParent(); m.dispose(); } this.mat.dispose(); this.tex.map.dispose(); this.tex.glow.dispose(); }
}

// ------------------------------------------------------------------ poses
const roleIndex = new Map<PersonKind, Map<Role, number[]>>();
function idx(kind: PersonKind, role: Role) {
  let m = roleIndex.get(kind);
  if (!m) { m = new Map(); PEOPLE[kind].parts.forEach((p, i) => { const l = m!.get(p.role) ?? []; l.push(i); m!.set(p.role, l); }); roleIndex.set(kind, m); }
  return m.get(role) ?? [];
}
/** show only one gun (twin SMGs show both) */
export function showGun(p: PersonPose, kind: PersonKind, gun: GunPart | null) {
  const P = PEOPLE[kind].parts;
  for (let i = 0; i < P.length; i++) { const r = P[i].role; if (GUN_ROLES.includes(r)) p.vis[i] = gun && (r === gun || (gun === "smg" && r === "smg2")) ? 1 : 0; }
}
const set = (R: Float32Array, i: number | undefined, x: number, y = 0, z = 0) => { if (i === undefined) return; R[i * 3] = x; R[i * 3 + 1] = y; R[i * 3 + 2] = z; };

/** riding a bike or a quad: knees up, hands on the bars, leaning in; `aim` (pitch, relative yaw) points the pistol */
export function poseRide(p: PersonPose, kind: PersonKind, lean: number, t: number, aim: [number, number] | null) {
  const R = p.rot; R.fill(0);
  set(R, LEG_R, -1.25, 0, -0.15); set(R, LEG_L, -1.25, 0, 0.15);
  set(R, BODY, 0.35 + Math.sin(t * 9) * 0.02, 0, lean * 0.3);
  set(R, HEAD, -0.3, 0, -lean * 0.2);
  set(R, ARM_R, -1.15, 0.15, 0); set(R, ARM_L, -1.15, -0.15, 0);
  if (aim) { set(R, ARM_R, -Math.PI / 2 - aim[0] - 0.35, aim[1] + 0.1, 0); set(R, HEAD, -0.2 - aim[0] * 0.4, aim[1] * 0.6, 0); }
  p.bob = Math.abs(Math.sin(t * 14)) * 0.012;
}
/** sitting in a car: legs forward, hands on the wheel */
export function poseSit(p: PersonPose, kind: PersonKind, t: number, steer: number, panic = 0) {
  const R = p.rot; R.fill(0);
  set(R, LEG_R, -1.5, 0, -0.1); set(R, LEG_L, -1.5, 0, 0.1);
  set(R, BODY, 0.05, 0, 0); set(R, HEAD, Math.sin(t * 3) * 0.04, steer * 0.3, 0);
  set(R, ARM_R, -1.3 + steer * 0.3, 0.2, 0); set(R, ARM_L, -1.3 - steer * 0.3, -0.2, 0);
  if (panic) { set(R, ARM_R, -2.8 + Math.sin(t * 20) * 0.3, 0, -0.3); set(R, ARM_L, -2.8 + Math.cos(t * 20) * 0.3, 0, 0.3); }
}
/** standing and aiming (both hands on the gun), with a kick from the last shot; `twin` aims both arms */
export function poseAim(p: PersonPose, kind: PersonKind, pitch: number, yawRel: number, kick: number, t: number, twin = false, brace = 0) {
  const R = p.rot; R.fill(0);
  set(R, LEG_R, 0.08, 0, -0.12); set(R, LEG_L, -0.12, 0, 0.12);
  set(R, BODY, -kick * 0.15 + brace * 0.1, yawRel * 0.35, 0);
  set(R, HEAD, -pitch * 0.5, yawRel * 0.3, 0);
  const ar = -Math.PI / 2 - pitch + kick * 0.25;
  set(R, ARM_R, ar, yawRel * 0.65 + 0.1, 0);
  if (twin) set(R, ARM_L, ar, yawRel * 0.65 - 0.1, 0); else set(R, ARM_L, ar + 0.25, yawRel * 0.65 - 0.55, 0.2);
  const cape = idx(kind, "cape")[0]; if (cape !== undefined) set(R, cape, 0.35 + Math.sin(t * 7) * 0.12, 0, Math.sin(t * 5) * 0.08);
  p.bob = Math.sin(t * 11) * 0.008;
}
/** reloading: the gun tips down, the free hand goes to it */
export function poseReload(p: PersonPose, kind: PersonKind, k: number) {
  const R = p.rot, s = Math.sin(k * Math.PI);
  set(R, ARM_R, -0.9 - s * 0.3, 0.3, 0); set(R, ARM_L, -1.2 - s * 0.6, -0.4, 0.3 + s * 0.3); set(R, HEAD, 0.35, 0, 0);
}
/** a throw: wind up over the shoulder, then let fly (0..1) */
export function poseThrow(p: PersonPose, k: number) {
  const R = p.rot, w = k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6;
  set(R, ARM_L, -2.8 * w + (k >= 0.4 ? -0.6 * (1 - w) : 0), 0, 0.2); set(R, BODY, -0.2 * w, 0.3 * w, 0);
}
/** arms up, cheering (a hostage set free, the crew at a checkpoint) */
export function poseCheer(p: PersonPose, t: number) {
  const R = p.rot; R.fill(0);
  set(R, ARM_R, Math.PI - 0.3 + Math.sin(t * 10) * 0.2, 0, -0.3); set(R, ARM_L, Math.PI - 0.3 + Math.cos(t * 10) * 0.2, 0, 0.3);
  p.bob = Math.abs(Math.sin(t * 7)) * 0.12;
}
/** waving for help (hostages in the cage) */
export function poseWave(p: PersonPose, t: number, ph: number) {
  const R = p.rot; R.fill(0);
  set(R, ARM_R, Math.PI - 0.2, 0, -0.5 + Math.sin(t * 8 + ph) * 0.4); set(R, ARM_L, -0.2, 0, 0.1); set(R, HEAD, 0, Math.sin(t * 2 + ph) * 0.3, 0);
}
/** thrown loose: limbs flail as the body tumbles */
export function poseFlail(p: PersonPose, t: number, ph: number) {
  const R = p.rot; R.fill(0);
  set(R, ARM_R, Math.sin(t * 13 + ph) * 2, 0, -0.8); set(R, ARM_L, Math.cos(t * 11 + ph) * 2, 0, 0.8);
  set(R, LEG_R, Math.sin(t * 9 + ph) * 1.2, 0, -0.3); set(R, LEG_L, Math.cos(t * 10 + ph) * 1.2, 0, 0.3);
  set(R, HEAD, Math.sin(t * 7 + ph) * 0.4, 0, 0);
}
