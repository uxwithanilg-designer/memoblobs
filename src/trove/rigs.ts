// Treasure Smash's pixel characters. Each is a set of box parts wrapped in a 64×64 pixel skin painted here, with a
// second "glow" skin so eyes, headlamps, runes and gems shine in the dark. Characters of one kind are drawn together
// (one instanced mesh per part), so a whole swarm costs a handful of draw calls; parts can be hidden per actor (the
// hero carries only the tool in use). Poses are built every frame from walk cycles, aim, swings and hurt timers.
//
// - Dusty, the treasure hunter: a miner's helmet with a headlamp, goggles, a scarf, a satchel, and in hand the Gem
//   Hammer or one of the guns (pistol, rattler SMG, boomstick shotgun, rock-breaker rocket tube, gem laser).
// - The guardians: scarabs (beetles in shiny shells), cave bats, skeleton diggers with pickaxes, mimics (crates with
//   teeth), rock crabs (a boulder of a shell, big claws), clay golems (terracotta warriors) and the Vault Warden, a
//   carved stone giant with a gold crown who guards the Grand Diamond Chest.
import * as THREE from "three";
import { clamp, makeRng, mix, shade } from "./util";

export type RigKind = "hero" | "scarab" | "bat" | "skelly" | "mimic" | "crab" | "golem" | "warden";
type Role = "body" | "head" | "armL" | "armR" | "legL" | "legR" | "leg" | "wingL" | "wingR" | "pack" | "lamp" | "lid" | "clawL" | "clawR" | "horn"
  | "hammer" | "hammerHead" | "pistol" | "smg" | "shotgun" | "rocket" | "laser" | "pick";
interface PartDef { role: Role; size: [number, number, number]; uv: [number, number]; pivot: [number, number, number]; off: [number, number, number]; parent?: number }
export interface RigDef { px: number; parts: PartDef[]; height: number; radius: number }

// a chibi humanoid (pixels): legs 6, body 7, head 9 → 22 px tall
const human = (o: { head?: [number, number, number]; body?: [number, number, number]; arm?: [number, number, number]; leg?: [number, number, number] } = {}): PartDef[] => {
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
const HEAD = 3, ARM_R = 4;
/** lay every part's skin out on the 64×64 sheet, row by row */
function packed(parts: PartDef[]): PartDef[] {
  let x = 0, y = 0, row = 0;
  return parts.map((p) => {
    const [w, h, d] = p.size, pw = Math.ceil(2 * (w + d)), ph = Math.ceil(d + h);
    if (x + pw > 64) { x = 0; y += row; row = 0; }
    const out = { ...p, uv: [x, y] as [number, number] };
    x += pw; row = Math.max(row, ph);
    return out;
  });
}
const rig = (px: number, height: number, radius: number, parts: PartDef[]): RigDef => ({ px, height, radius, parts: packed(parts) });

// the hero's tools hang from the right hand along the arm, so they point wherever the arm points
const TOOLS: PartDef[] = [
  { role: "hammer", size: [1.4, 11, 1.4], uv: [0, 0], pivot: [0, -6, 0.5], off: [-0.7, -6, -0.7], parent: ARM_R },
  { role: "hammerHead", size: [3.5, 3, 6], uv: [0, 0], pivot: [0, -6, 0.5], off: [-1.75, -8.5, -3], parent: ARM_R },
  { role: "pistol", size: [2, 5, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -4.5, -1.5], parent: ARM_R },
  { role: "smg", size: [2, 8, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -7, -1.5], parent: ARM_R },
  { role: "shotgun", size: [2, 11, 2.5], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -10, -1.25], parent: ARM_R },
  { role: "rocket", size: [3.2, 12, 3.2], uv: [0, 0], pivot: [0, -5, 0.5], off: [-1.6, -9.5, -1.6], parent: ARM_R },
  { role: "laser", size: [2.4, 9, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1.2, -8, -1.5], parent: ARM_R },
];
export const RIGS: Record<RigKind, RigDef> = {
  hero: rig(0.08, 1.76, 0.36, [
    ...human(),
    { role: "pack", size: [6, 6, 3], uv: [0, 0], pivot: [0, 7, -2.5], off: [-3, 0, -3] },
    { role: "lamp", size: [3, 2, 1.5], uv: [0, 0], pivot: [0, 7, 4.5], off: [-1.5, 0, 0], parent: HEAD },
    ...TOOLS,
  ]),
  skelly: rig(0.076, 1.68, 0.34, [...human({ body: [7, 7, 4], arm: [2, 7, 2], leg: [2, 6, 2] }), { role: "lamp", size: [2.5, 2, 1.5], uv: [0, 0], pivot: [0, 7, 4.5], off: [-1.25, 0, 0], parent: HEAD },
    { role: "pick", size: [1.2, 10, 1.2], uv: [0, 0], pivot: [0, -6, 0.3], off: [-0.6, -6, -0.6], parent: ARM_R }, { role: "hammerHead", size: [1.6, 2, 8], uv: [0, 0], pivot: [0, -6, 0.3], off: [-0.8, -8, -4], parent: ARM_R }]),
  golem: rig(0.11, 2.4, 0.62, human({ head: [9, 8, 8], body: [11, 9, 7], arm: [4, 9, 4], leg: [4, 7, 4] })),
  warden: rig(0.2, 5.6, 1.5, [...human({ head: [10, 9, 9], body: [14, 11, 9], arm: [5, 12, 5], leg: [5, 8, 5] }), { role: "horn", size: [12, 3, 10], uv: [0, 0], pivot: [0, 9, 0], off: [-6, 0, -5], parent: HEAD }]),
  bat: rig(0.075, 0.5, 0.4, [
    { role: "body", size: [6, 6, 6], uv: [0, 0], pivot: [0, 0, 0], off: [-3, -3, -3] },
    { role: "wingL", size: [9, 1, 6], uv: [0, 0], pivot: [3, 1, 0], off: [0, 0, -3] },
    { role: "wingR", size: [9, 1, 6], uv: [0, 0], pivot: [-3, 1, 0], off: [-9, 0, -3] },
    { role: "horn", size: [6, 3, 1], uv: [0, 0], pivot: [0, 3, 0], off: [-3, 0, -0.5] },
  ]),
  scarab: rig(0.075, 0.6, 0.42, [
    { role: "body", size: [8, 5, 10], uv: [0, 0], pivot: [0, 2, -1], off: [-4, 0, -5] },
    { role: "head", size: [5, 3, 3], uv: [0, 0], pivot: [0, 3, 4], off: [-2.5, -1, 0] },
    { role: "horn", size: [1, 4, 1], uv: [0, 0], pivot: [0, 4, 6.5], off: [-0.5, 0, -0.5] },
    { role: "leg", size: [1, 3, 1], uv: [0, 0], pivot: [-4, 3, 3], off: [-1, -3, -0.5] },
    { role: "leg", size: [1, 3, 1], uv: [0, 0], pivot: [4, 3, 3], off: [0, -3, -0.5] },
    { role: "leg", size: [1, 3, 1], uv: [0, 0], pivot: [-4, 3, -1], off: [-1, -3, -0.5] },
    { role: "leg", size: [1, 3, 1], uv: [0, 0], pivot: [4, 3, -1], off: [0, -3, -0.5] },
    { role: "leg", size: [1, 3, 1], uv: [0, 0], pivot: [-4, 3, -5], off: [-1, -3, -0.5] },
    { role: "leg", size: [1, 3, 1], uv: [0, 0], pivot: [4, 3, -5], off: [0, -3, -0.5] },
  ]),
  mimic: rig(0.08, 1.0, 0.5, [
    { role: "body", size: [12, 7, 12], uv: [0, 0], pivot: [0, 2, 0], off: [-6, 0, -6] },
    { role: "lid", size: [12, 4, 12], uv: [0, 0], pivot: [0, 9, -6], off: [-6, 0, 0] },
    { role: "leg", size: [2, 2, 2], uv: [0, 0], pivot: [-4, 2, 4], off: [-1, -2, -1] },
    { role: "leg", size: [2, 2, 2], uv: [0, 0], pivot: [4, 2, 4], off: [-1, -2, -1] },
    { role: "leg", size: [2, 2, 2], uv: [0, 0], pivot: [-4, 2, -4], off: [-1, -2, -1] },
    { role: "leg", size: [2, 2, 2], uv: [0, 0], pivot: [4, 2, -4], off: [-1, -2, -1] },
  ]),
  crab: rig(0.085, 0.85, 0.6, [
    { role: "body", size: [12, 6, 10], uv: [0, 0], pivot: [0, 3, 0], off: [-6, 0, -5] },
    { role: "clawL", size: [4, 3, 6], uv: [0, 0], pivot: [5, 5, 5], off: [-1, -1.5, 0] },
    { role: "clawR", size: [4, 3, 6], uv: [0, 0], pivot: [-5, 5, 5], off: [-3, -1.5, 0] },
    { role: "leg", size: [1, 4, 1], uv: [0, 0], pivot: [-6, 4, 2], off: [-1, -4, -0.5] },
    { role: "leg", size: [1, 4, 1], uv: [0, 0], pivot: [6, 4, 2], off: [0, -4, -0.5] },
    { role: "leg", size: [1, 4, 1], uv: [0, 0], pivot: [-6, 4, -2], off: [-1, -4, -0.5] },
    { role: "leg", size: [1, 4, 1], uv: [0, 0], pivot: [6, 4, -2], off: [0, -4, -0.5] },
  ]),
};
export type ToolPart = "hammer" | "pistol" | "smg" | "shotgun" | "rocket" | "laser";

// ------------------------------------------------------------------ geometry with skin UVs
function partGeometry(p: PartDef, px: number) {
  const [w, h, d] = p.size, [u, v] = p.uv, T = 64;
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
      uvs.push((rx + (a ? rw - e : e)) / T, 1 - (ry + (c ? e : rh - e)) / T);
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
export interface SkinLook { a: string; b: string; c: string; skin: string; glow: string; dark: string; hair: string }
export const HERO_SKINS: { id: string; name: string; price: number; look: SkinLook }[] = [
  { id: "dusty", name: "Dusty", price: 0, look: { a: "#F2B33D", b: "#B8673A", c: "#3E4A6A", skin: "#F2C29B", glow: "#FFF3B0", dark: "#2A2230", hair: "#6A3A22" } },
  { id: "coral", name: "Coral", price: 1500, look: { a: "#FF6F91", b: "#3FC8D8", c: "#2E3A5A", skin: "#E8B48E", glow: "#7CF5FF", dark: "#1D1630", hair: "#2A1A14" } },
  { id: "jade", name: "Jade", price: 3000, look: { a: "#2FBF71", b: "#F5C542", c: "#24402E", skin: "#C98E6A", glow: "#B6FF5C", dark: "#12241A", hair: "#1A1A1A" } },
  { id: "frost", name: "Frost", price: 5000, look: { a: "#E8F2FF", b: "#3E8CF0", c: "#2E4A7A", skin: "#F5D0B5", glow: "#9FF0FF", dark: "#1A2A44", hair: "#E8E8F0" } },
  { id: "ember", name: "Ember", price: 8000, look: { a: "#E8402E", b: "#2B2B33", c: "#3A2A2A", skin: "#D9A07A", glow: "#FFB627", dark: "#151519", hair: "#E8702A" } },
  { id: "royal", name: "Royal", price: 15000, look: { a: "#FFD23F", b: "#7A3AB8", c: "#2A1A3A", skin: "#E8B48E", glow: "#FF5CE1", dark: "#121216", hair: "#3A2A1A" } },
];

type Paint = (x: number, y: number, w: number, h: number) => string;
class Skin {
  cv = document.createElement("canvas"); ctx: CanvasRenderingContext2D;
  gv = document.createElement("canvas"); gtx: CanvasRenderingContext2D;
  r = makeRng(7);
  constructor(seed: number) {
    this.cv.width = this.cv.height = 64; this.gv.width = this.gv.height = 64;
    this.ctx = this.cv.getContext("2d")!; this.gtx = this.gv.getContext("2d")!;
    this.gtx.fillStyle = "#000"; this.gtx.fillRect(0, 0, 64, 64);
    this.r = makeRng(seed);
  }
  px(x: number, y: number, c: string, glow = false) {
    this.ctx.fillStyle = c; this.ctx.fillRect(x, y, 1, 1);
    if (glow) { this.gtx.fillStyle = c; this.gtx.fillRect(x, y, 1, 1); }
  }
  rect(x: number, y: number, w: number, h: number, f: Paint | string, glow = false) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, typeof f === "string" ? f : f(i, j, w, h), glow);
  }
  /** a whole part: every face shaded (lighter on top, darker below), a darker pixel rim and a little grain */
  part(p: PartDef, base: string, o: { grain?: number; rim?: number; bottom?: string; top?: string; glow?: boolean } = {}) {
    const [w, h, d] = p.size.map(Math.ceil) as [number, number, number], [u, v] = p.uv;
    const grain = o.grain ?? 0.07, rim = o.rim ?? 0.16;
    const face = (x0: number, y0: number, fw: number, fh: number, c: string, light: number) =>
      this.rect(x0, y0, fw, fh, (i, j) => {
        const edge = i === 0 || j === 0 || i === fw - 1 || j === fh - 1;
        return shade(c, light - (j / Math.max(1, fh)) * 0.14 + (this.r() - 0.5) * grain - (edge ? rim : 0));
      }, o.glow);
    face(u + d, v, w, d, o.top ?? base, 0.12);
    face(u + d + w, v, w, d, o.bottom ?? base, -0.2);
    face(u, v + d, d, h, base, -0.04);
    face(u + d, v + d, w, h, base, 0.04);
    face(u + d + w, v + d, d, h, base, -0.04);
    face(u + d + w + d, v + d, w, h, base, -0.08);
  }
  band(p: PartDef, fromTop: number, rows: number, c: string | Paint, glow = false) {
    const [w, , d] = p.size.map(Math.ceil), [u, v] = p.uv;
    this.rect(u, v + d + fromTop, 2 * (w + d), rows, c, glow);
  }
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

/** paint a character's skin: `look` dresses the hero; `tint` recolours the guardians for their world */
function paintSkin(kind: RigKind, look: SkinLook, tint: string, seed: number) {
  const s = new Skin(seed);
  const P = RIGS[kind].parts;
  const by = (role: Role) => P.find((p) => p.role === role)!;
  const all = (role: Role) => P.filter((p) => p.role === role);
  const eyes = (p: PartDef, y: number, col: string, gap = 2, sz = 2, pupil?: string, glow = true) => {
    const f = s.front(p), cx = f.x + f.w / 2;
    const lx = Math.round(cx - gap / 2 - sz), rx = Math.round(cx + gap / 2);
    s.rect(lx, f.y + y, sz, sz, col, glow); s.rect(rx, f.y + y, sz, sz, col, glow);
    if (pupil) { s.px(lx + sz - 1, f.y + y + sz - 1, pupil); s.px(rx, f.y + y + sz - 1, pupil); }
  };
  switch (kind) {
    case "hero": {
      const L = look, head = by("head"), body = by("body");
      // the face: skin, goggles pushed up on the helmet, a grin; the miner's helmet in the suit colour
      s.part(head, L.skin);
      const f = s.front(head);
      s.rect(f.x, f.y, f.w, 3, (i, j) => shade(L.a, 0.06 - j * 0.08 + (i === 0 || i === f.w - 1 ? -0.1 : 0)));
      s.rect(f.x + 1, f.y + 3, 3, 2, (i, j) => (j === 0 && i === 1 ? "#FFFFFF" : "#7CC8E8")); s.rect(f.x + f.w - 4, f.y + 3, 3, 2, (i, j) => (j === 0 && i === 1 ? "#FFFFFF" : "#7CC8E8"));
      s.rect(f.x + 1, f.y + 3, f.w - 2, 1, (i) => (i === 0 || i === f.w - 3 ? "#3A3A44" : i > 2 && i < f.w - 5 ? "#5A4A3A" : "#7CC8E8"));
      s.rect(f.x + 2, f.y + 5, 2, 2, "#2A1E1A"); s.rect(f.x + f.w - 4, f.y + 5, 2, 2, "#2A1E1A");
      s.px(f.x + 2, f.y + 5, "#FFFFFF"); s.px(f.x + f.w - 4, f.y + 5, "#FFFFFF");
      s.rect(f.x + 4, f.y + 7, f.w - 8, 1, shade(L.skin, -0.45)); s.px(f.x + 3, f.y + 6, shade(L.skin, -0.3)); s.px(f.x + f.w - 4, f.y + 6, shade(L.skin, -0.3));
      s.band(head, 0, 3, (i, j) => shade(L.a, 0.04 - j * 0.08 + (i % 7 === 0 ? -0.06 : 0)));
      s.band(head, 3, 2, (i) => (i % 5 === 0 ? shade(L.hair, 0.15) : L.hair));
      const t = s.topFace(head); s.rect(t.x, t.y, t.w, t.h, (i, j) => (i === 4 || i === 5 ? shade(L.a, -0.15) : shade(L.a, 0.12 - j * 0.02)));
      { const bk = s.back(head); s.rect(bk.x, bk.y + 3, bk.w, bk.h - 3, (i, j) => shade(L.hair, (i + j) % 4 === 0 ? 0.12 : -0.05)); }
      // jacket, scarf, belt with a gold buckle
      s.part(body, L.b, { grain: 0.09 });
      const bf = s.front(body);
      s.band(body, 0, 2, (i) => (i % 3 === 0 ? shade("#E23B3B", -0.15) : "#E23B3B"));
      s.rect(bf.x + Math.floor(bf.w / 2) - 1, bf.y + 2, 2, 3, "#E8E0D0");
      s.band(body, 5, 1, L.dark); s.rect(bf.x + 3, bf.y + 5, 2, 1, "#FFD23F");
      for (const role of ["armL", "armR"] as Role[]) { const a = by(role); s.part(a, L.b); s.band(a, 0, 2, shade(L.b, 0.1)); s.band(a, a.size[1] - 2, 2, "#8A5A3A"); }
      for (const role of ["legL", "legR"] as Role[]) { const l = by(role); s.part(l, L.c); s.band(l, l.size[1] - 2, 2, "#4A3226"); }
      const pack = by("pack"); s.part(pack, "#9A6A3E"); { const pf = s.front(pack); s.rect(pf.x + 1, pf.y + 1, 4, 2, "#7A4E2E"); s.px(pf.x + 2, pf.y + 2, "#FFD23F"); }
      s.band(pack, 3, 1, "#5A3A22");
      const lamp = by("lamp"); s.part(lamp, "#5A5A66", { rim: 0.2 }); { const lf = s.front(lamp); s.rect(lf.x, lf.y, lf.w, lf.h, (i, j) => (i === 1 && j === 0 ? "#FFFFFF" : L.glow), true); }
      // the tools
      s.part(by("hammer"), "#8A5A35", { rim: 0.12 }); s.band(by("hammer"), 0, 2, "#3A3A44");
      { const hh = by("hammerHead"); s.part(hh, "#C8CCD8", { rim: 0.2 }); s.band(hh, 1, 1, L.a); const tf = s.topFace(hh); s.rect(tf.x + 1, tf.y + 2, 2, 2, "#7CF5FF", true); }
      const gun = (role: Role, base: string, trim: string, muzzle: string) => {
        const g = by(role); s.part(g, base, { rim: 0.2 }); s.band(g, 1, 1, trim); s.band(g, Math.max(2, Math.floor(g.size[1]) - 3), 1, trim);
        const bf2 = s.bottomFace(g); s.rect(bf2.x, bf2.y, bf2.w, bf2.h, muzzle, true);
      };
      gun("pistol", "#4A4E5E", "#FFD23F", "#FFE45C");
      gun("smg", "#3A3F4E", L.a, "#FFB627");
      gun("shotgun", "#7A4E2E", "#3A3A44", "#FF8A3D");
      gun("rocket", "#4E6A3A", "#E23B3B", "#FF5A2A");
      gun("laser", "#E8ECF5", "#7CF5FF", "#7CF5FF");
      { const lz = by("laser"); s.band(lz, 3, 2, "#7CF5FF", true); }
      break;
    }
    case "skelly": case "golem": case "warden": {
      const isS = kind === "skelly", isW = kind === "warden";
      const bone = isS ? mix("#E8E2CC", tint, 0.12) : isW ? mix("#8C8F98", tint, 0.2) : mix("#C46A3E", tint, 0.25);
      const cloth = isS ? mix("#5A4A3A", tint, 0.25) : isW ? shade(bone, -0.18) : mix("#8A3A2A", tint, 0.3);
      const eye = isS ? "#7CF5FF" : isW ? "#7CF5FF" : "#FFB627";
      const head = by("head"), body = by("body");
      s.part(head, bone, { grain: 0.12 });
      const f = s.front(head);
      if (isS) {
        s.rect(f.x + 1, f.y + 3, 3, 3, "#1A1A22"); s.rect(f.x + f.w - 4, f.y + 3, 3, 3, "#1A1A22");
        s.px(f.x + 2, f.y + 4, eye, true); s.px(f.x + f.w - 3, f.y + 4, eye, true);
        s.px(f.x + Math.floor(f.w / 2), f.y + 6, "#2A2A2A");
        for (let i = 2; i < f.w - 2; i++) s.px(f.x + i, f.y + 7, i % 2 ? "#2A2A2A" : bone);
        s.band(head, 0, 2, "#C8A23A"); const t = s.topFace(head); s.rect(t.x, t.y, t.w, t.h, "#D8B24A");
        const lamp = by("lamp"); s.part(lamp, "#5A5A66"); { const lf = s.front(lamp); s.rect(lf.x, lf.y, lf.w, lf.h, "#B6FF5C", true); }
        s.part(by("pick"), "#6A4A2E"); s.part(by("hammerHead"), "#9AA0AE", { rim: 0.2 });
      } else {
        eyes(head, 3, eye, 2, 2);
        s.rect(f.x + 2, f.y + 2, f.w - 4, 1, shade(bone, -0.4));
        s.rect(f.x + 3, f.y + 6, f.w - 6, 1, isW ? eye : shade(bone, -0.5), isW);
        if (!isW) { s.band(head, 0, 2, shade(bone, 0.12)); s.rect(f.x, f.y + f.h - 2, f.w, 2, shade(bone, -0.2)); }
      }
      s.part(body, cloth, { grain: 0.1 });
      const bf = s.front(body);
      if (isS) { for (let k = 1; k < bf.h - 1; k += 2) s.rect(bf.x + 1, bf.y + k, bf.w - 2, 1, bone); s.rect(bf.x + Math.floor(bf.w / 2), bf.y, 1, bf.h, bone); }
      else if (isW) { s.rect(bf.x + Math.floor(bf.w / 2) - 2, bf.y + 3, 4, 4, (i, j) => (i === 1 && j === 1 ? "#FFFFFF" : eye), true); s.band(body, 0, 1, "#F5C53A"); s.band(body, body.size[1] - 1, 1, "#F5C53A"); }
      else { s.band(body, 2, 1, "#E8C25A"); s.band(body, 5, 1, "#E8C25A"); s.rect(bf.x + 3, bf.y + 3, bf.w - 6, 2, "#3A2A2A"); }
      for (const role of ["armL", "armR"] as Role[]) { const a = by(role); s.part(a, isS ? bone : bone, { grain: 0.12 }); if (!isS) s.band(a, 0, 3, cloth); }
      for (const role of ["legL", "legR"] as Role[]) { const l = by(role); s.part(l, isS ? bone : shade(cloth, -0.15)); }
      if (isW) {
        const horn = by("horn"); s.part(horn, "#F5C53A", { rim: 0.2 });
        { const hf = s.front(horn); for (let i = 0; i < hf.w; i += 3) s.px(hf.x + i + 1, hf.y + 1, "#7CF5FF", true); }
        // carved stone seams and glowing runes
        for (const part of P) {
          const [w, h, dd] = part.size.map(Math.ceil), [u, v] = part.uv, W2 = 2 * (w + dd);
          for (let j = 0; j < h; j++) for (let i = 0; i < W2; i++) { const row = Math.floor(j / 3), seam = j % 3 === 2 || (i + (row % 2) * 3) % 6 === 0; if (seam && part.role !== "horn") s.px(u + i, v + dd + j, shade(bone, -0.32)); }
        }
        for (let k = 0; k < 12; k++) s.px(Math.floor(s.r() * 60), 20 + Math.floor(s.r() * 40), eye, true);
        eyes(head, 3, eye, 2, 2);
      }
      break;
    }
    case "scarab": {
      const shell = mix("#1FA88A", tint, 0.35), gold = "#F5C53A";
      const body = P[0];
      s.part(body, shell, { grain: 0.05, rim: 0.2, top: shade(shell, 0.2) });
      const t = s.topFace(body); s.rect(t.x + Math.floor(t.w / 2), t.y, 1, t.h, shade(shell, -0.4));
      for (let k = 0; k < 6; k++) s.px(t.x + 1 + Math.floor(s.r() * (t.w - 2)), t.y + 1 + Math.floor(s.r() * (t.h - 2)), shade(shell, 0.45));
      s.band(body, 3, 1, gold);
      s.part(P[1], shade(shell, -0.25)); { const f = s.front(P[1]); s.px(f.x + 1, f.y + 1, "#FF5A5A", true); s.px(f.x + 3, f.y + 1, "#FF5A5A", true); }
      s.part(P[2], gold, { rim: 0.2 });
      for (let k = 3; k < 9; k++) s.part(P[k], "#1A2A26");
      break;
    }
    case "bat": {
      const c = mix("#4A3A5A", tint, 0.3);
      s.part(P[0], c, { grain: 0.1 });
      const f = s.front(P[0]);
      s.px(f.x + 1, f.y + 2, "#FFE45C", true); s.px(f.x + 4, f.y + 2, "#FFE45C", true);
      s.px(f.x + 2, f.y + 4, "#ffffff"); s.px(f.x + 3, f.y + 4, "#ffffff");
      s.part(P[1], shade(c, -0.15), { rim: 0.25 }); s.part(P[2], shade(c, -0.15), { rim: 0.25 });
      s.part(P[3], shade(c, -0.05));
      break;
    }
    case "mimic": {
      // a crate that bites: planks and iron corners outside, a red mouth with teeth, one big eye under the lid
      const wood = mix("#A06A3C", tint, 0.15);
      const body = P[0], lid = P[1];
      s.part(body, wood, { grain: 0.1 });
      s.band(body, 0, 1, "#3A3A44"); s.band(body, 3, 1, shade(wood, -0.3));
      { const f = s.front(body); s.rect(f.x + 1, f.y, f.w - 2, 2, "#C83A3A"); for (let i = 1; i < f.w - 1; i += 2) s.px(f.x + i, f.y, "#F5F0E0"); s.rect(f.x + 5, f.y + 3, 2, 2, "#F5B82E"); }
      { const tf = s.topFace(body); s.rect(tf.x + 1, tf.y + 1, tf.w - 2, tf.h - 2, "#7A1A2A"); s.rect(tf.x + 4, tf.y + 4, 4, 2, "#FF6A8A"); }
      s.part(lid, shade(wood, 0.05));
      { const f = s.front(lid); for (let i = 1; i < f.w - 1; i += 2) s.px(f.x + i, f.y + f.h - 1, "#F5F0E0"); s.rect(f.x + 4, f.y + 1, 4, 2, "#FFFFFF"); s.rect(f.x + 5, f.y + 1, 2, 2, "#1A1A22"); s.px(f.x + 5, f.y + 1, "#FF3D5A", true); }
      { const bf = s.bottomFace(lid); s.rect(bf.x, bf.y, bf.w, bf.h, "#7A1A2A"); }
      for (const l of all("leg")) s.part(l, "#3A2A22");
      break;
    }
    case "crab": {
      const rock = mix("#7D7A80", tint, 0.25), moss = mix("#5E9E3A", tint, 0.2);
      const body = P[0];
      s.part(body, rock, { grain: 0.18, rim: 0.2 });
      { const t = s.topFace(body); s.rect(t.x, t.y, t.w, t.h, () => (s.r() < 0.45 ? shade(moss, (s.r() - 0.5) * 0.3) : shade(rock, (s.r() - 0.5) * 0.3))); }
      { const f = s.front(body); s.rect(f.x + 3, f.y + 1, 2, 2, "#FFE45C", true); s.rect(f.x + f.w - 5, f.y + 1, 2, 2, "#FFE45C", true); s.rect(f.x + 4, f.y + 4, f.w - 8, 1, "#3A1A1A"); }
      s.part(by("clawL"), "#E86A3A", { rim: 0.2 }); s.part(by("clawR"), "#E86A3A", { rim: 0.2 });
      for (const l of all("leg")) s.part(l, "#B8502A");
      break;
    }
  }
  return s.textures();
}

// ------------------------------------------------------------------ instanced drawing
export interface Pose {
  x: number; y: number; z: number; yaw: number; scale: number;
  /** per part [rx, ry, rz] */
  rot: Float32Array;
  /** per part: 1 shown, 0 hidden */
  vis: Uint8Array;
  bob: number; squash: number;
  /** tint multiplier (1,1,1 = normal; >1 flashes white) */
  r: number; g: number; b: number;
}
export function newPose(kind: RigKind): Pose { const n = RIGS[kind].parts.length; return { x: 0, y: 0, z: 0, yaw: 0, scale: 1, rot: new Float32Array(n * 3), vis: new Uint8Array(n).fill(1), bob: 0, squash: 1, r: 1, g: 1, b: 1 }; }

const _m = new THREE.Matrix4(), _root = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _locals: THREE.Matrix4[] = Array.from({ length: 16 }, () => new THREE.Matrix4());
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const _c = new THREE.Color();

export class RigBatch {
  readonly meshes: THREE.InstancedMesh[] = [];
  private n = 0;
  private mat: THREE.MeshLambertMaterial;
  private tex: { map: THREE.Texture; glow: THREE.Texture };
  constructor(readonly kind: RigKind, look: SkinLook, tint: string, readonly cap: number, seed = 1) {
    const def = RIGS[kind];
    this.tex = paintSkin(kind, look, tint, seed);
    this.mat = new THREE.MeshLambertMaterial({ map: this.tex.map, emissiveMap: this.tex.glow, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 1 });
    for (const p of def.parts) {
      const m = new THREE.InstancedMesh(partGeometry(p, def.px), this.mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.count = 0; m.castShadow = true;
      m.setColorAt(0, _c.setRGB(1, 1, 1));
      this.meshes.push(m);
    }
  }
  addTo(o: THREE.Object3D) { for (const m of this.meshes) o.add(m); }
  begin() { this.n = 0; }
  push(p: Pose) {
    if (this.n >= this.cap) return;
    const def = RIGS[this.kind];
    _p.set(p.x, p.y + p.bob, p.z); _q.setFromAxisAngle(_s.set(0, 1, 0), p.yaw); _s.set(p.scale, p.scale * p.squash, p.scale);
    _root.compose(_p, _q, _s);
    for (let i = 0; i < def.parts.length; i++) {
      const part = def.parts[i];
      _p.set(part.pivot[0] * def.px, part.pivot[1] * def.px, part.pivot[2] * def.px);
      _e.set(p.rot[i * 3], p.rot[i * 3 + 1], p.rot[i * 3 + 2], "YXZ"); _q.setFromEuler(_e);
      _locals[i].compose(_p, _q, _s.set(1, 1, 1));
      if (part.parent !== undefined) _locals[i].premultiply(_locals[part.parent]);
    }
    for (let i = 0; i < def.parts.length; i++) {
      if (!p.vis[i]) this.meshes[i].setMatrixAt(this.n, _zero);
      else { _m.multiplyMatrices(_root, _locals[i]); this.meshes[i].setMatrixAt(this.n, _m); }
      this.meshes[i].setColorAt(this.n, _c.setRGB(p.r, p.g, p.b));
    }
    this.n++;
  }
  end() {
    for (const m of this.meshes) { m.count = this.n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); m.removeFromParent(); m.dispose(); }
    this.mat.dispose(); this.tex.map.dispose(); this.tex.glow.dispose();
  }
}

// ------------------------------------------------------------------ poses
const roleIndex = new Map<RigKind, Map<Role, number[]>>();
function idx(kind: RigKind, role: Role) {
  let m = roleIndex.get(kind);
  if (!m) { m = new Map(); RIGS[kind].parts.forEach((p, i) => { const l = m!.get(p.role) ?? []; l.push(i); m!.set(p.role, l); }); roleIndex.set(kind, m); }
  return m.get(role) ?? [];
}
/** show only the hero's tool in use */
export function showTool(p: Pose, tool: ToolPart) {
  const parts = RIGS.hero.parts;
  for (let i = 0; i < parts.length; i++) {
    const r = parts[i].role;
    if (r === "hammer" || r === "hammerHead") p.vis[i] = tool === "hammer" ? 1 : 0;
    else if (r === "pistol" || r === "smg" || r === "shotgun" || r === "rocket" || r === "laser") p.vis[i] = r === tool ? 1 : 0;
  }
}
/** a humanoid: walking (phase, amount 0..1), aiming (pitch, guns), a swing (0..1 through a hammer or pickaxe blow), cheering */
export function poseHuman(p: Pose, kind: RigKind, walk: number, amt: number, aim: number | null, swing: number, cheer = 0, t = 0) {
  const parts = RIGS[kind].parts, R = p.rot;
  R.fill(0);
  const sw = Math.sin(walk) * 0.9 * amt;
  for (let i = 0; i < parts.length; i++) {
    const role = parts[i].role;
    if (role === "legL") R[i * 3] = sw;
    else if (role === "legR") R[i * 3] = -sw;
    else if (role === "armL") { R[i * 3] = -sw * 0.8; R[i * 3 + 2] = 0.08; }
    else if (role === "armR") { R[i * 3] = sw * 0.8; R[i * 3 + 2] = -0.08; }
    else if (role === "head") R[i * 3] = Math.sin(walk * 2) * 0.04 * amt;
  }
  const iR = idx(kind, "armR")[0], iL = idx(kind, "armL")[0], iH = idx(kind, "head")[0];
  if (aim !== null) {
    R[iR * 3] = -Math.PI / 2 - aim; R[iR * 3 + 1] = 0.12; R[iR * 3 + 2] = 0;
    R[iL * 3] = -Math.PI / 2 - aim * 0.9 + 0.2; R[iL * 3 + 1] = -0.6; R[iL * 3 + 2] = 0.2;
    R[iH * 3] = -aim * 0.5;
  }
  if (swing > 0) {
    // wind up over the shoulder, then bring it down hard in front
    const k = swing < 0.35 ? swing / 0.35 : 1 - (swing - 0.35) / 0.65;
    const down = swing >= 0.35 ? 1 - k : 0;
    R[iR * 3] = -2.7 * k - 0.9 * down * (1 - k) - (aim !== null ? aim * 0.4 : 0); R[iR * 3 + 1] = 0.1;
    R[iL * 3] = -2.2 * k - 0.7 * down; R[iL * 3 + 1] = -0.35;
    // the body leans into it
    const iB = idx(kind, "body")[0];
    R[iB * 3] = 0.25 * down - 0.12 * k;
  }
  if (cheer > 0) {
    R[iR * 3] = Math.PI - 0.3 + Math.sin(t * 10) * 0.2; R[iR * 3 + 2] = -0.3;
    R[iL * 3] = Math.PI - 0.3 + Math.cos(t * 10) * 0.2; R[iL * 3 + 2] = 0.3;
    p.bob += Math.abs(Math.sin(t * 7)) * 0.15;
  }
  p.bob += Math.abs(Math.sin(walk)) * 0.05 * amt;
}
export function poseBat(p: Pose, t: number) {
  const R = p.rot; R.fill(0);
  const f = Math.sin(t * 22) * 0.9;
  R[1 * 3 + 2] = f; R[2 * 3 + 2] = -f;
  p.bob = Math.sin(t * 3) * 0.12;
}
/** six-legged scuttle (scarabs) */
export function poseScarab(p: Pose, walk: number, amt: number) {
  const R = p.rot; R.fill(0);
  for (let k = 0; k < 6; k++) R[(3 + k) * 3] = Math.sin(walk * 1.6 + (k % 2 ? Math.PI : 0) + Math.floor(k / 2) * 2.1) * 0.8 * amt;
  R[1 * 3] = Math.sin(walk * 0.7) * 0.1;
  p.bob = Math.abs(Math.sin(walk * 1.6)) * 0.03 * amt;
}
/** the mimic: hops, and its lid gapes open to bite */
export function poseMimic(p: Pose, hop: number, bite: number, awake: number, t: number) {
  const R = p.rot; R.fill(0);
  R[1 * 3] = -(0.15 + Math.sin(t * 6) * 0.08) * awake - bite * 1.1;
  const h = clamp(hop, 0, 1);
  p.squash = h < 0.15 ? 1 - (0.15 - h) * 2 : h > 0.85 ? 1 - (h - 0.85) * 2 : 1 + Math.sin(h * Math.PI) * 0.1;
  for (let k = 2; k < 6; k++) R[k * 3] = Math.sin(t * 14 + k) * 0.4 * awake;
}
/** the crab: sideways skitter, claws snapping */
export function poseCrab(p: Pose, walk: number, amt: number, snap: number, t: number) {
  const R = p.rot; R.fill(0);
  R[1 * 3 + 1] = -0.3 - snap * 0.6 + Math.sin(t * 3) * 0.05; R[2 * 3 + 1] = 0.3 + snap * 0.6 - Math.sin(t * 3) * 0.05;
  R[1 * 3] = -snap * 0.4; R[2 * 3] = -snap * 0.4;
  for (let k = 3; k < 7; k++) R[k * 3 + 2] = Math.sin(walk * 2 + k * 1.7) * 0.6 * amt * (k % 2 ? 1 : -1);
  p.bob = Math.abs(Math.sin(walk * 2)) * 0.03 * amt;
}
