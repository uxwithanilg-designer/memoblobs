// Blockfire Raiders' pixel characters. Each is a set of box parts wrapped in a pixel skin painted here (64 pixels wide,
// as tall as the parts need), with a second "glow" skin so eyes, visors, runes and muzzles shine in the dark. Characters
// of one kind are drawn together (one instanced mesh per part), so a whole horde costs a handful of draw calls; parts
// can be hidden per actor (a raider shows only the gun in hand). Poses are built every frame.
//
// The raiders: Rook (rifleman: helmet with a crest, webbing, a backpack), Pip (scout: a cap with goggles, twin SMGs),
// Brick (heavy: big armour, an ammo drum on the back, the minigun), Nova (engineer: a glowing visor, a tool pack, the
// plasma caster), Fang (hunter: a hood and a cape, the long rifle) and Blaze (pyro: a fire helmet, fuel tanks, the
// flamer). Each can hold any of the power weapons too (scattergun, boomtube, arc gun, railgun).
// The monsters: ghouls (shambling, arms out), bonebow skeletons with bows, slimes (that split), spiders, boomcaps
// (walking mushrooms that explode), hexers in hoods with glowing staffs, brutes (huge, they charge), bats, wisps
// (floating ghosts), stone golems and armoured crabs. Bosses are giant crowned versions with their own paint.
// Plus Nova's sentry turret and the captives you set free.
import * as THREE from "three";
import { clamp, makeRng, mix, shade } from "./util";
import type { Look } from "./gear";

export type HeroRig = "rook" | "pip" | "brick" | "nova" | "fang" | "blaze";
export type FoeRig = "ghoul" | "bonebow" | "slime" | "spider" | "boomcap" | "hexer" | "brute" | "bat" | "wisp" | "golem" | "crab";
export type BossRig = "bossSlime" | "bossBrute" | "bossHexer" | "bossSpider" | "bossGolem" | "bossBat";
export type RigKind = HeroRig | FoeRig | BossRig | "turret" | "captive";
type Role = "body" | "head" | "armL" | "armR" | "legL" | "legR" | "leg" | "wingL" | "wingR" | "pack" | "crest" | "visor" | "hood" | "cape" | "tank"
  | "cap" | "eye" | "bow" | "staff" | "orb" | "tail" | "clawL" | "clawR" | "horn" | "crown" | "barrel" | "stand"
  | "rifle" | "smg" | "smg2" | "minigun" | "plasma" | "sniper" | "flamer" | "shotgun" | "rocket" | "arc" | "rail";
export type GunPart = "rifle" | "smg" | "minigun" | "plasma" | "sniper" | "flamer" | "shotgun" | "rocket" | "arc" | "rail";
const GUN_ROLES: Role[] = ["rifle", "smg", "smg2", "minigun", "plasma", "sniper", "flamer", "shotgun", "rocket", "arc", "rail"];
interface PartDef { role: Role; size: [number, number, number]; uv: [number, number]; pivot: [number, number, number]; off: [number, number, number]; parent?: number }
export interface RigDef { px: number; parts: PartDef[]; height: number; radius: number; th: number }

// a chibi humanoid (pixels): legs 6, body 7, head 9 → 22 px tall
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
const HEAD = 3, ARM_R = 4, ARM_L = 5;
/** lay every part's skin out on a sheet 64 wide, row by row; the sheet is as tall as it needs to be */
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
  return { parts: out, th: need <= 64 ? 64 : need <= 96 ? 96 : 128 };
}
const rig = (px: number, height: number, radius: number, parts: PartDef[]): RigDef => { const p = packed(parts); return { px, height, radius, parts: p.parts, th: p.th }; };

// every gun hangs from the right hand along the arm (the second SMG from the left), so it points wherever the arm points
const GUNS: PartDef[] = [
  { role: "rifle", size: [2, 10, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -9, -1.5], parent: ARM_R },
  { role: "smg", size: [2, 7, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -6, -1.5], parent: ARM_R },
  { role: "smg2", size: [2, 7, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -6, -1.5], parent: ARM_L },
  { role: "minigun", size: [4, 11, 4], uv: [0, 0], pivot: [0, -5, 0.5], off: [-2, -10, -2], parent: ARM_R },
  { role: "plasma", size: [3, 9, 3.5], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1.5, -8, -1.75], parent: ARM_R },
  { role: "sniper", size: [1.6, 14, 2.6], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-0.8, -13, -1.3], parent: ARM_R },
  { role: "flamer", size: [3, 10, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1.5, -9, -1.5], parent: ARM_R },
  { role: "shotgun", size: [2, 11, 2.5], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1, -10, -1.25], parent: ARM_R },
  { role: "rocket", size: [3.2, 12, 3.2], uv: [0, 0], pivot: [0, -5, 0.5], off: [-1.6, -9.5, -1.6], parent: ARM_R },
  { role: "arc", size: [2.6, 9, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1.3, -8, -1.5], parent: ARM_R },
  { role: "rail", size: [2.2, 13, 3], uv: [0, 0], pivot: [0, -5.5, 0.5], off: [-1.1, -12, -1.5], parent: ARM_R },
];
const heroRig = (dims: Dims, extra: PartDef[], px = 0.08, height = 1.76, radius = 0.36) => rig(px, height, radius, [...human(dims), ...extra, ...GUNS]);
const crown = (y: number, w = 10, parent = HEAD): PartDef => ({ role: "crown", size: [w, 4, w], uv: [0, 0], pivot: [0, y, 0], off: [-w / 2, 0, -w / 2], parent });

const SPIDER = (): PartDef[] => [
  { role: "body", size: [10, 6, 12], uv: [0, 0], pivot: [0, 4, -2], off: [-5, 0, -6] },
  { role: "head", size: [7, 5, 6], uv: [0, 0], pivot: [0, 5, 4], off: [-3.5, -1, 0] },
  ...[-1, 1].flatMap((s) => [3, 0.5, -2, -4.5].map((z): PartDef => ({ role: "leg", size: [1.2, 7, 1.2], uv: [0, 0], pivot: [s * 5, 7, z], off: [-0.6, -7, -0.6] }))),
];
const SLIME = (): PartDef[] => [
  { role: "body", size: [12, 10, 12], uv: [0, 0], pivot: [0, 0, 0], off: [-6, 0, -6] },
  { role: "eye", size: [8, 3, 1], uv: [0, 0], pivot: [0, 5, 6], off: [-4, 0, 0] },
];
const BAT = (): PartDef[] => [
  { role: "body", size: [6, 6, 6], uv: [0, 0], pivot: [0, 0, 0], off: [-3, -3, -3] },
  { role: "wingL", size: [9, 1, 6], uv: [0, 0], pivot: [3, 1, 0], off: [0, 0, -3] },
  { role: "wingR", size: [9, 1, 6], uv: [0, 0], pivot: [-3, 1, 0], off: [-9, 0, -3] },
  { role: "horn", size: [6, 3, 1], uv: [0, 0], pivot: [0, 3, 0], off: [-3, 0, -0.5] },
];
const GOLEM = (): PartDef[] => human({ head: [9, 8, 8], body: [11, 9, 7], arm: [4, 9, 4], leg: [4, 7, 4] });
const BRUTE = (): PartDef[] => [...human({ head: [9, 8, 8], body: [13, 10, 8], arm: [5, 10, 5], leg: [5, 7, 5] }), { role: "horn", size: [11, 3, 3], uv: [0, 0], pivot: [0, 7, 3], off: [-5.5, 0, 0], parent: HEAD }];
const HEXER = (): PartDef[] => [...human({ head: [9, 9, 9], body: [9, 9, 6], arm: [3, 8, 3], leg: [3, 4, 3] }),
  { role: "hood", size: [10, 7, 10], uv: [0, 0], pivot: [0, 3, -0.5], off: [-5, 0, -5], parent: HEAD },
  { role: "staff", size: [1.4, 14, 1.4], uv: [0, 0], pivot: [0, -6, 0.5], off: [-0.7, -8, -0.7], parent: ARM_R },
  { role: "orb", size: [3, 3, 3], uv: [0, 0], pivot: [0, -6, 0.5], off: [-1.5, -11, -1.5], parent: ARM_R }];

export const RIGS: Record<RigKind, RigDef> = {
  rook: heroRig({}, [
    { role: "pack", size: [6, 6, 3], uv: [0, 0], pivot: [0, 7, -2.5], off: [-3, 0, -3] },
    { role: "crest", size: [11, 3, 10], uv: [0, 0], pivot: [0, 6, 0], off: [-5.5, 0, -5], parent: HEAD },
  ]),
  pip: heroRig({ body: [7, 6, 5], arm: [3, 6, 3] }, [
    { role: "crest", size: [11, 2, 11], uv: [0, 0], pivot: [0, 7, 1], off: [-5.5, 0, -5], parent: HEAD },
    { role: "visor", size: [10, 2, 1], uv: [0, 0], pivot: [0, 4.5, 4.5], off: [-5, 0, 0], parent: HEAD },
  ], 0.08, 1.66),
  brick: heroRig({ head: [10, 9, 9], body: [11, 8, 7], arm: [4, 8, 4], leg: [4, 6, 4] }, [
    { role: "tank", size: [8, 8, 4], uv: [0, 0], pivot: [0, 6, -3.5], off: [-4, 0, -4] },
    { role: "crest", size: [11, 3, 10], uv: [0, 0], pivot: [0, 6, 0], off: [-5.5, 0, -5], parent: HEAD },
  ], 0.088, 1.98, 0.44),
  nova: heroRig({}, [
    { role: "visor", size: [10.5, 3, 1.5], uv: [0, 0], pivot: [0, 3.5, 4.5], off: [-5.25, 0, 0], parent: HEAD },
    { role: "pack", size: [6, 6, 3], uv: [0, 0], pivot: [0, 7, -2.5], off: [-3, 0, -3] },
  ]),
  fang: heroRig({}, [
    { role: "hood", size: [11, 7, 10.5], uv: [0, 0], pivot: [0, 3, -0.5], off: [-5.5, 0, -5.25], parent: HEAD },
    { role: "cape", size: [8, 10, 1], uv: [0, 0], pivot: [0, 13, -2.5], off: [-4, -10, -1] },
  ]),
  blaze: heroRig({}, [
    { role: "tank", size: [6, 7, 3], uv: [0, 0], pivot: [0, 7, -2.5], off: [-3, 0, -3] },
    { role: "crest", size: [11, 3, 11], uv: [0, 0], pivot: [0, 6, 0.5], off: [-5.5, 0, -5.5], parent: HEAD },
  ]),
  ghoul: rig(0.078, 1.7, 0.34, human({ head: [9, 9, 9], body: [8, 7, 4], arm: [3, 8, 3], leg: [3, 6, 3] })),
  bonebow: rig(0.076, 1.68, 0.32, [...human({ body: [7, 7, 4], arm: [2, 7, 2], leg: [2, 6, 2] }), { role: "bow", size: [1.2, 12, 4], uv: [0, 0], pivot: [0, -6, 0.5], off: [-0.6, -6, -2], parent: ARM_L }]),
  slime: rig(0.085, 0.85, 0.52, SLIME()),
  spider: rig(0.075, 0.75, 0.62, SPIDER()),
  boomcap: rig(0.075, 1.15, 0.42, [
    { role: "body", size: [6, 7, 6], uv: [0, 0], pivot: [0, 3, 0], off: [-3, 0, -3] },
    { role: "cap", size: [14, 6, 14], uv: [0, 0], pivot: [0, 10, 0], off: [-7, 0, -7] },
    { role: "legL", size: [2, 3, 2], uv: [0, 0], pivot: [1.6, 3, 0], off: [-1, -3, -1] },
    { role: "legR", size: [2, 3, 2], uv: [0, 0], pivot: [-1.6, 3, 0], off: [-1, -3, -1] },
  ]),
  hexer: rig(0.08, 1.75, 0.36, HEXER()),
  brute: rig(0.105, 2.6, 0.7, BRUTE()),
  bat: rig(0.075, 0.5, 0.4, BAT()),
  wisp: rig(0.08, 1.4, 0.38, [
    { role: "body", size: [9, 10, 8], uv: [0, 0], pivot: [0, 6, 0], off: [-4.5, 0, -4] },
    { role: "tail", size: [6, 6, 5], uv: [0, 0], pivot: [0, 6, -0.5], off: [-3, -6, -2.5] },
    { role: "armL", size: [2, 6, 2], uv: [0, 0], pivot: [5.5, 14, 0], off: [-1, -6, -1] },
    { role: "armR", size: [2, 6, 2], uv: [0, 0], pivot: [-5.5, 14, 0], off: [-1, -6, -1] },
  ]),
  golem: rig(0.11, 2.4, 0.62, GOLEM()),
  crab: rig(0.085, 0.85, 0.6, [
    { role: "body", size: [12, 6, 10], uv: [0, 0], pivot: [0, 3, 0], off: [-6, 0, -5] },
    { role: "clawL", size: [4, 3, 6], uv: [0, 0], pivot: [5, 5, 5], off: [-1, -1.5, 0] },
    { role: "clawR", size: [4, 3, 6], uv: [0, 0], pivot: [-5, 5, 5], off: [-3, -1.5, 0] },
    ...[-1, 1].flatMap((s) => [2, -2].map((z): PartDef => ({ role: "leg", size: [1, 4, 1], uv: [0, 0], pivot: [s * 6, 4, z], off: [s < 0 ? -1 : 0, -4, -0.5] }))),
  ]),
  bossSlime: rig(0.26, 2.6, 1.55, [...SLIME(), crown(10, 8, 0)]),
  bossBrute: rig(0.2, 5, 1.35, [...BRUTE(), crown(9)]),
  bossHexer: rig(0.18, 4, 0.9, [...HEXER(), crown(10, 10, HEAD)]),
  bossSpider: rig(0.2, 2.1, 1.6, [...SPIDER(), crown(5, 6, 1)]),
  bossGolem: rig(0.22, 4.8, 1.3, [...GOLEM(), crown(8)]),
  bossBat: rig(0.26, 1.6, 1.6, [...BAT(), crown(3, 5, 0)]),
  turret: rig(0.08, 1.1, 0.4, [
    { role: "stand", size: [6, 6, 6], uv: [0, 0], pivot: [0, 0, 0], off: [-3, 0, -3] },
    { role: "head", size: [6, 5, 6], uv: [0, 0], pivot: [0, 6, 0], off: [-3, 0, -3] },
    { role: "barrel", size: [2, 2, 8], uv: [0, 0], pivot: [0, 8.5, 2], off: [-1, -1, 0], parent: 1 },
  ]),
  captive: rig(0.07, 1.55, 0.3, human({ head: [9, 9, 9], body: [7, 7, 4], arm: [3, 7, 3], leg: [3, 6, 3] })),
};
export const isHeroRig = (k: RigKind): k is HeroRig => k === "rook" || k === "pip" || k === "brick" || k === "nova" || k === "fang" || k === "blaze";
export const BOSS_RIG: Record<"slime" | "brute" | "hexer" | "spider" | "golem" | "bat", BossRig> = { slime: "bossSlime", brute: "bossBrute", hexer: "bossHexer", spider: "bossSpider", golem: "bossGolem", bat: "bossBat" };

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
  r = makeRng(7);
  constructor(seed: number, th: number) {
    this.cv.width = 64; this.cv.height = th; this.gv.width = 64; this.gv.height = th;
    this.ctx = this.cv.getContext("2d")!; this.gtx = this.gv.getContext("2d")!;
    this.gtx.fillStyle = "#000"; this.gtx.fillRect(0, 0, 64, th);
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

const DEFAULT_LOOK: Look = { a: "#4E8E48", b: "#3A5A3A", c: "#2E3A4A", skin: "#E8B48E", glow: "#B6FF5C", dark: "#1A2418", hair: "#3A2A1A" };
/** paint a character's skin: `look` dresses a raider; `tint` recolours the monsters for their world; `boss` is a boss's own colour */
function paintSkin(kind: RigKind, look: Look, tint: string, seed: number, boss: string) {
  const def = RIGS[kind];
  const s = new Skin(seed, def.th);
  const P = def.parts;
  const by = (role: Role) => P.find((p) => p.role === role)!;
  const has = (role: Role) => P.some((p) => p.role === role);
  const all = (role: Role) => P.filter((p) => p.role === role);
  const eyes = (p: PartDef, y: number, col: string, gap = 2, sz = 2, pupil?: string, glow = true) => {
    const f = s.front(p), cx = f.x + f.w / 2;
    const lx = Math.round(cx - gap / 2 - sz), rx = Math.round(cx + gap / 2);
    s.rect(lx, f.y + y, sz, sz, col, glow); s.rect(rx, f.y + y, sz, sz, col, glow);
    if (pupil) { s.px(lx + sz - 1, f.y + y + sz - 1, pupil); s.px(rx, f.y + y + sz - 1, pupil); }
  };
  const guns = () => {
    const gun = (role: Role, base: string, trim: string, muzzle: string) => {
      if (!has(role)) return;
      const g = by(role); s.part(g, base, { rim: 0.2 }); s.band(g, 1, 1, trim); s.band(g, Math.max(2, Math.floor(g.size[1]) - 3), 1, trim);
      const bf = s.bottomFace(g); s.rect(bf.x, bf.y, bf.w, bf.h, muzzle, true);
    };
    gun("rifle", "#3E4A3A", "#FFD23F", "#FFE45C");
    gun("smg", "#3A3F4E", look.a, "#FFB627"); gun("smg2", "#3A3F4E", look.a, "#FFB627");
    gun("minigun", "#5A5E6A", "#E8402E", "#FF8A3D");
    { if (has("minigun")) { const m = by("minigun"); s.band(m, 3, 1, "#2A2A33"); s.band(m, 6, 1, "#2A2A33"); } }
    gun("plasma", "#E8ECF5", "#B98AFF", "#B98AFF"); { if (has("plasma")) s.band(by("plasma"), 3, 2, "#B98AFF", true); }
    gun("sniper", "#3A3A44", "#7A5436", "#7CF5FF"); { if (has("sniper")) s.band(by("sniper"), 2, 1, "#7CF5FF", true); }
    gun("flamer", "#8A2A1E", "#FFB627", "#FF6A2B"); { if (has("flamer")) s.band(by("flamer"), 4, 1, "#FF6A2B", true); }
    gun("shotgun", "#7A4E2E", "#3A3A44", "#FF8A3D");
    gun("rocket", "#4E6A3A", "#E23B3B", "#FF5A2A");
    gun("arc", "#3A4A6A", "#5AD8FF", "#5AD8FF"); { if (has("arc")) s.band(by("arc"), 2, 3, (i) => (i % 3 ? "#5AD8FF" : "#E8FFFF"), true); }
    gun("rail", "#E8ECF5", "#3DF5FF", "#3DF5FF"); { if (has("rail")) s.band(by("rail"), 4, 2, "#3DF5FF", true); }
  };
  switch (kind) {
    case "rook": case "pip": case "brick": case "nova": case "fang": case "blaze": {
      const L = look, head = by("head"), body = by("body");
      // the face: skin, eyes, a grin; hair at the back and sides
      s.part(head, L.skin);
      const f = s.front(head);
      s.band(head, 0, 2, (i) => (i % 5 === 0 ? shade(L.hair, 0.15) : L.hair));
      { const bk = s.back(head); s.rect(bk.x, bk.y, bk.w, bk.h - 1, (i, j) => shade(L.hair, (i + j) % 4 === 0 ? 0.12 : -0.05)); }
      { const t = s.topFace(head); s.rect(t.x, t.y, t.w, t.h, (i, j) => shade(L.hair, (i + j) % 3 === 0 ? 0.1 : 0)); }
      s.rect(f.x + 2, f.y + 4, 2, 2, "#1A1420"); s.rect(f.x + f.w - 4, f.y + 4, 2, 2, "#1A1420");
      s.px(f.x + 2, f.y + 4, "#FFFFFF"); s.px(f.x + f.w - 4, f.y + 4, "#FFFFFF");
      s.rect(f.x + 4, f.y + 7, f.w - 8, 1, shade(L.skin, -0.45));
      if (kind === "brick") { s.rect(f.x + 3, f.y + 6, f.w - 6, 1, shade(L.hair, 0.05)); }
      // body armour / jacket by role
      s.part(body, L.b, { grain: 0.09 });
      const bf = s.front(body);
      if (kind === "rook") { s.rect(bf.x + 1, bf.y + 1, 2, bf.h - 2, L.a); s.rect(bf.x + bf.w - 3, bf.y + 1, 2, bf.h - 2, L.a); s.band(body, bf.h - 2, 1, L.dark); s.rect(bf.x + 3, bf.y + 2, bf.w - 6, 2, shade(L.a, -0.2)); }
      else if (kind === "pip") { s.band(body, 0, 2, L.a); s.rect(bf.x + Math.floor(bf.w / 2), bf.y + 2, 1, bf.h - 2, "#E8E8E8"); s.rect(bf.x + 1, bf.y + 3, 2, 2, shade(L.a, -0.15)); }
      else if (kind === "brick") { s.rect(bf.x + 1, bf.y + 1, bf.w - 2, 4, (i, j) => shade(L.a, 0.05 - j * 0.04 + (i % 4 === 0 ? -0.15 : 0))); s.band(body, 6, 1, "#2A2A33"); s.rect(bf.x + 4, bf.y + 2, 3, 2, "#FFD23F"); }
      else if (kind === "nova") { s.rect(bf.x + 1, bf.y + 1, bf.w - 2, bf.h - 2, (i, j) => (i === Math.floor(bf.w / 2) - 1 || j === 3 ? L.a : L.b)); s.rect(bf.x + 3, bf.y + 2, 2, 2, L.glow, true); }
      else if (kind === "fang") { s.part(body, L.b, { grain: 0.12 }); s.rect(bf.x, bf.y, bf.w, bf.h, (i, j) => ((i + j) % 5 === 0 ? shade(L.b, -0.15) : (i === 2 || i === bf.w - 3) && j < 4 ? "#6A4A2E" : L.b)); s.band(body, 4, 1, "#3A2A1A"); }
      else { s.rect(bf.x + 1, bf.y + 1, bf.w - 2, bf.h - 2, (i, j) => (j === 2 || j === 5 ? "#E8E8E8" : shade(L.a, -0.05))); }
      for (const role of ["armL", "armR"] as Role[]) { const a = by(role); s.part(a, L.b); s.band(a, 0, 2, kind === "pip" ? L.a : shade(L.b, 0.1)); s.band(a, Math.floor(a.size[1]) - 2, 2, kind === "blaze" ? "#3A3A3A" : L.skin); }
      for (const role of ["legL", "legR"] as Role[]) { const l = by(role); s.part(l, L.c); s.band(l, Math.floor(l.size[1]) - 2, 2, "#2A2226"); }
      // the gear that makes each one look like themself
      if (has("pack")) { const pack = by("pack"); s.part(pack, kind === "nova" ? "#5A5E7A" : "#5A6A3E"); const pf = s.back(pack); s.rect(pf.x + 1, pf.y + 1, 4, 2, shade(L.a, -0.25)); if (kind === "nova") s.px(pf.x + 2, pf.y + 4, L.glow, true); }
      if (has("tank")) { const t = by("tank"); s.part(t, kind === "blaze" ? "#C8402E" : "#4A4E5A", { rim: 0.22 }); s.band(t, 1, 1, "#2A2A33"); s.band(t, Math.floor(t.size[1]) - 2, 1, "#2A2A33"); if (kind === "blaze") { const tf = s.back(t); s.rect(tf.x + 2, tf.y + 3, 2, 2, "#FFB627", true); } }
      if (has("crest")) {
        const c = by("crest");
        const col = kind === "pip" ? L.a : kind === "blaze" ? "#FFB627" : kind === "brick" ? shade(L.a, -0.1) : L.a;
        s.part(c, col, { rim: 0.18 }); s.band(c, 0, 1, shade(col, 0.2));
        if (kind === "blaze") { const tf = s.topFace(c); s.rect(tf.x + 4, tf.y, 3, tf.h, "#E8402E"); }
        if (kind === "rook") { const tf = s.topFace(c); s.rect(tf.x + 4, tf.y + 1, 3, tf.h - 2, shade(col, -0.25)); }
      }
      if (has("visor")) { const v = by("visor"); s.part(v, kind === "pip" ? "#3A3A44" : L.glow, { glow: kind === "nova" }); const vf = s.front(v); if (kind === "pip") { s.rect(vf.x + 1, vf.y, 3, vf.h, "#7CC8E8", true); s.rect(vf.x + vf.w - 4, vf.y, 3, vf.h, "#7CC8E8", true); } else s.rect(vf.x, vf.y, vf.w, vf.h, (i) => (i % 3 === 0 ? "#FFFFFF" : L.glow), true); }
      if (has("hood")) { const h = by("hood"); s.part(h, L.a, { grain: 0.12 }); const hf = s.front(h); s.rect(hf.x + 2, hf.y + 2, hf.w - 4, hf.h - 2, "#1A1420"); s.rect(hf.x + 3, hf.y + 4, 2, 1, L.glow, true); s.rect(hf.x + hf.w - 5, hf.y + 4, 2, 1, L.glow, true); }
      if (has("cape")) { const c = by("cape"); s.part(c, shade(L.a, -0.12), { grain: 0.1 }); }
      guns();
      break;
    }
    case "ghoul": case "captive": {
      const isG = kind === "ghoul";
      const skin = isG ? mix("#7EA05A", tint, 0.25) : "#E8B48E", cloth = isG ? mix("#4A5A7A", tint, 0.3) : "#3E8EF0", pants = isG ? mix("#3A3A4A", tint, 0.2) : "#6A4A3A";
      const head = by("head"), body = by("body");
      s.part(head, skin, { grain: 0.14 });
      const f = s.front(head);
      if (isG) {
        s.rect(f.x + 1, f.y + 3, 3, 2, "#1A1A14"); s.rect(f.x + f.w - 4, f.y + 3, 3, 2, "#1A1A14");
        s.px(f.x + 2, f.y + 3, "#FF5A3A", true); s.px(f.x + f.w - 3, f.y + 3, "#FF5A3A", true);
        s.rect(f.x + 2, f.y + 6, f.w - 4, 2, "#2A1A14"); for (let i = 2; i < f.w - 2; i += 2) s.px(f.x + i, f.y + 6, "#E8E0C8");
        for (let k = 0; k < 6; k++) s.px(f.x + Math.floor(s.r() * f.w), f.y + Math.floor(s.r() * f.h), shade(skin, -0.25));
      } else {
        s.band(head, 0, 2, "#6A3A22"); eyes(head, 4, "#1A1420", 2, 1, undefined, false); s.rect(f.x + 3, f.y + 7, f.w - 6, 1, "#8A4A3A");
      }
      s.part(body, cloth, { grain: 0.12 });
      if (isG) { const bf = s.front(body); s.rect(bf.x + 2, bf.y + 3, 3, 2, skin); s.rect(bf.x + bf.w - 3, bf.y + 1, 2, 2, shade(cloth, -0.3)); }
      for (const role of ["armL", "armR"] as Role[]) { const a = by(role); s.part(a, isG ? skin : cloth); if (isG) s.band(a, 0, 3, cloth); }
      for (const role of ["legL", "legR"] as Role[]) s.part(by(role), pants);
      break;
    }
    case "bonebow": {
      const bone = mix("#E8E2CC", tint, 0.12), cloth = mix("#5A4A3A", tint, 0.25);
      const head = by("head"), body = by("body");
      s.part(head, bone, { grain: 0.12 });
      const f = s.front(head);
      s.rect(f.x + 1, f.y + 3, 3, 3, "#1A1A22"); s.rect(f.x + f.w - 4, f.y + 3, 3, 3, "#1A1A22");
      s.px(f.x + 2, f.y + 4, "#7CF5FF", true); s.px(f.x + f.w - 3, f.y + 4, "#7CF5FF", true);
      for (let i = 2; i < f.w - 2; i++) s.px(f.x + i, f.y + 7, i % 2 ? "#2A2A2A" : bone);
      s.band(head, 0, 2, mix("#8A3A2A", tint, 0.3));
      s.part(body, cloth); { const bf = s.front(body); for (let k = 1; k < bf.h - 1; k += 2) s.rect(bf.x + 1, bf.y + k, bf.w - 2, 1, bone); }
      for (const role of ["armL", "armR", "legL", "legR"] as Role[]) s.part(by(role), bone, { grain: 0.12 });
      { const b = by("bow"); s.part(b, "#7A5436", { rim: 0.2 }); const bf = s.front(b); s.rect(bf.x, bf.y, 1, bf.h, "#E8E0C8"); }
      break;
    }
    case "slime": case "bossSlime": {
      const c = kind === "bossSlime" ? boss : mix("#5FD84A", tint, 0.35);
      const body = P[0];
      s.part(body, c, { grain: 0.05, rim: 0.1, top: shade(c, 0.2), glow: false });
      { const fr = s.front(body); s.rect(fr.x + 2, fr.y + 1, 3, 2, mix(c, "#ffffff", 0.6)); s.rect(fr.x + 3, fr.y + fr.h - 3, fr.w - 6, 1, shade(c, -0.4)); }
      { const e = by("eye"); s.part(e, "#FFFFFF"); const ef = s.front(e); s.rect(ef.x + 1, ef.y, 2, ef.h, "#1A1420"); s.rect(ef.x + ef.w - 3, ef.y, 2, ef.h, "#1A1420"); s.px(ef.x + 1, ef.y, "#FFFFFF"); }
      break;
    }
    case "spider": case "bossSpider": {
      const c = kind === "bossSpider" ? shade(boss, -0.35) : mix("#3A2E3A", tint, 0.3), mark = kind === "bossSpider" ? boss : "#E8402E";
      s.part(P[0], c, { grain: 0.1, top: shade(c, 0.12) });
      { const t = s.topFace(P[0]); s.rect(t.x + Math.floor(t.w / 2) - 1, t.y + 2, 2, t.h - 4, mark); s.rect(t.x + 2, t.y + Math.floor(t.h / 2), t.w - 4, 1, mark); }
      s.part(P[1], shade(c, -0.1)); { const f = s.front(P[1]); for (let k = 0; k < 4; k++) s.px(f.x + 1 + k + (k > 1 ? 1 : 0), f.y + 1 + (k % 2), "#FF3B4E", true); s.rect(f.x + 2, f.y + f.h - 1, f.w - 4, 1, "#E8E0C8"); }
      for (const l of all("leg")) s.part(l, shade(c, -0.2));
      break;
    }
    case "boomcap": {
      const cap = mix("#E8402E", tint, 0.15), stem = "#F0E6D0";
      s.part(by("body"), stem); { const f = s.front(by("body")); s.rect(f.x + 1, f.y + 2, 1, 2, "#1A1420"); s.rect(f.x + f.w - 2, f.y + 2, 1, 2, "#1A1420"); s.rect(f.x + 2, f.y + 5, f.w - 4, 1, "#8A3A2A"); }
      s.part(by("cap"), cap, { top: shade(cap, 0.08) });
      { const t = s.topFace(by("cap")); for (let k = 0; k < 9; k++) s.rect(t.x + 1 + Math.floor(s.r() * (t.w - 3)), t.y + 1 + Math.floor(s.r() * (t.h - 3)), 2, 2, "#FFF6E8"); }
      s.band(by("cap"), 4, 2, "#FFB627", true);
      s.part(by("legL"), shade(stem, -0.2)); s.part(by("legR"), shade(stem, -0.2));
      break;
    }
    case "hexer": case "bossHexer": {
      const robe = kind === "bossHexer" ? shade(boss, -0.45) : mix("#3A2A5A", tint, 0.3), glow = kind === "bossHexer" ? boss : "#B66BFF";
      const head = by("head"), body = by("body");
      s.part(head, "#2A2030"); eyes(head, 4, glow, 2, 2);
      s.part(by("hood"), robe, { grain: 0.1 }); { const hf = s.front(by("hood")); s.rect(hf.x + 2, hf.y + 2, hf.w - 4, hf.h - 2, "#120C18"); s.rect(hf.x + 3, hf.y + 4, 2, 1, glow, true); s.rect(hf.x + hf.w - 5, hf.y + 4, 2, 1, glow, true); }
      s.part(body, robe, { grain: 0.1 }); s.band(body, 3, 1, "#FFD23F"); { const bf = s.front(body); s.rect(bf.x + Math.floor(bf.w / 2) - 1, bf.y + 4, 2, 3, glow, true); }
      for (const role of ["armL", "armR", "legL", "legR"] as Role[]) s.part(by(role), shade(robe, -0.1));
      s.part(by("staff"), "#5A3A22"); s.part(by("orb"), glow, { glow: true });
      break;
    }
    case "brute": case "bossBrute": case "golem": case "bossGolem": {
      const isB = kind === "brute" || kind === "bossBrute", big = kind === "bossBrute" || kind === "bossGolem";
      const skin = big ? mix(boss, "#5A5A66", 0.35) : isB ? mix("#8A6A9A", tint, 0.35) : mix("#8A8078", tint, 0.3);
      const cloth = isB ? shade(skin, -0.35) : shade(skin, -0.2), eye = big ? boss : isB ? "#FFE45C" : "#FF8A3D";
      const head = by("head"), body = by("body");
      s.part(head, skin, { grain: 0.14 });
      eyes(head, 3, eye, 2, 2);
      { const f = s.front(head); s.rect(f.x + 2, f.y + 6, f.w - 4, 1, shade(skin, -0.5)); if (isB) { s.px(f.x + 2, f.y + 5, "#F5F0E0"); s.px(f.x + f.w - 3, f.y + 5, "#F5F0E0"); } }
      s.part(body, cloth, { grain: 0.12 });
      if (!isB) for (const part of P) { const [w, h, dd] = part.size.map(Math.ceil), [u, v] = part.uv, W2 = 2 * (w + dd); for (let j = 0; j < h; j++) for (let i = 0; i < W2; i++) if ((j + (i % 6 < 3 ? 1 : 0)) % 4 === 0) s.px(u + i, v + dd + j, shade(skin, -0.28)); }
      for (const role of ["armL", "armR"] as Role[]) { const a = by(role); s.part(a, skin, { grain: 0.12 }); if (isB) s.band(a, Math.floor(a.size[1]) - 3, 3, "#3A3A44"); }
      for (const role of ["legL", "legR"] as Role[]) s.part(by(role), shade(cloth, -0.15));
      if (has("horn")) s.part(by("horn"), "#F0E6D0", { rim: 0.2 });
      if (!isB) for (let k = 0; k < 10; k++) s.px(Math.floor(s.r() * 60), 16 + Math.floor(s.r() * 30), eye, true);
      break;
    }
    case "bat": case "bossBat": {
      const c = kind === "bossBat" ? shade(boss, -0.2) : mix("#4A3A5A", tint, 0.3);
      s.part(P[0], c, { grain: 0.1 });
      const f = s.front(P[0]);
      s.px(f.x + 1, f.y + 2, "#FFE45C", true); s.px(f.x + 4, f.y + 2, "#FFE45C", true);
      s.px(f.x + 2, f.y + 4, "#ffffff"); s.px(f.x + 3, f.y + 4, "#ffffff");
      s.part(P[1], shade(c, -0.15), { rim: 0.25 }); s.part(P[2], shade(c, -0.15), { rim: 0.25 });
      if (kind === "bossBat") { for (const wing of [P[1], P[2]]) { const t = s.topFace(wing); s.rect(t.x, t.y + 1, t.w, 1, boss, true); } }
      s.part(P[3], shade(c, -0.05));
      break;
    }
    case "wisp": {
      const c = mix("#C8E8FF", tint, 0.2);
      s.part(by("body"), c, { glow: true, rim: 0.08 });
      { const f = s.front(by("body")); s.rect(f.x + 2, f.y + 3, 2, 3, "#1A1A2A"); s.rect(f.x + f.w - 4, f.y + 3, 2, 3, "#1A1A2A"); s.rect(f.x + 3, f.y + 7, f.w - 6, 2, "#1A1A2A"); }
      s.part(by("tail"), shade(c, -0.1), { glow: true }); s.part(by("armL"), c, { glow: true }); s.part(by("armR"), c, { glow: true });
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
    case "turret": {
      s.part(by("stand"), "#4A4E5A", { rim: 0.22 }); s.band(by("stand"), 2, 1, look.a);
      s.part(by("head"), "#E8ECF5", { rim: 0.2 }); { const f = s.front(by("head")); s.rect(f.x + 1, f.y + 1, f.w - 2, 2, look.glow, true); }
      s.part(by("barrel"), "#3A3A44"); { const bf = s.bottomFace(by("barrel")); s.rect(bf.x, bf.y, bf.w, bf.h, "#FFE45C", true); }
      break;
    }
  }
  // a boss's crown: gold with gems that glow
  if (has("crown")) { const c = by("crown"); s.part(c, "#F5C53A", { rim: 0.22 }); const f = s.front(c); for (let i = 1; i < f.w; i += 3) s.px(f.x + i, f.y + 1, boss, true); s.band(c, 0, 1, "#FFF1A8"); }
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
const _locals: THREE.Matrix4[] = Array.from({ length: 32 }, () => new THREE.Matrix4());
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const _c = new THREE.Color();

export class RigBatch {
  readonly meshes: THREE.InstancedMesh[] = [];
  private n = 0;
  private mat: THREE.MeshLambertMaterial;
  private tex: { map: THREE.Texture; glow: THREE.Texture };
  constructor(readonly kind: RigKind, look: Look | null, tint: string, readonly cap: number, seed = 1, boss = "#FFD23F") {
    const def = RIGS[kind];
    this.tex = paintSkin(kind, look ?? DEFAULT_LOOK, tint, seed, boss);
    this.mat = new THREE.MeshLambertMaterial({ map: this.tex.map, emissiveMap: this.tex.glow, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 1 });
    for (const p of def.parts) {
      const m = new THREE.InstancedMesh(partGeometry(p, def.px, def.th), this.mat, cap);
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
/** show only the gun in a raider's hands (twin SMGs show both) */
export function showGun(p: Pose, kind: RigKind, gun: GunPart) {
  const parts = RIGS[kind].parts;
  for (let i = 0; i < parts.length; i++) {
    const r = parts[i].role;
    if (GUN_ROLES.includes(r)) p.vis[i] = r === gun || (gun === "smg" && r === "smg2") ? 1 : 0;
  }
}
/** a humanoid: walking (phase, amount 0..1), aiming (pitch; both hands on the gun), a swing or throw (0..1), cheering;
 *  `zombie` holds the arms straight out in front */
export function poseHuman(p: Pose, kind: RigKind, walk: number, amt: number, aim: number | null, swing: number, cheer = 0, t = 0, zombie = false, twin = false) {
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
    else if (role === "cape") R[i * 3] = 0.15 + amt * 0.35 + Math.sin(t * 6) * 0.05;
  }
  const iR = idx(kind, "armR")[0], iL = idx(kind, "armL")[0], iH = idx(kind, "head")[0];
  if (zombie && iR !== undefined) {
    R[iR * 3] = -Math.PI / 2 + Math.sin(t * 2 + walk) * 0.15; R[iL * 3] = -Math.PI / 2 + Math.cos(t * 2 + walk) * 0.15;
    if (iH !== undefined) R[iH * 3 + 2] = Math.sin(t * 1.3) * 0.12;
  }
  if (aim !== null && iR !== undefined) {
    R[iR * 3] = -Math.PI / 2 - aim; R[iR * 3 + 1] = 0.12; R[iR * 3 + 2] = 0;
    if (twin) { R[iL * 3] = -Math.PI / 2 - aim; R[iL * 3 + 1] = -0.12; R[iL * 3 + 2] = 0; }
    else { R[iL * 3] = -Math.PI / 2 - aim * 0.9 + 0.2; R[iL * 3 + 1] = -0.6; R[iL * 3 + 2] = 0.2; }
    if (iH !== undefined) R[iH * 3] = -aim * 0.5;
  }
  if (swing > 0 && iR !== undefined) {
    // wind up over the shoulder, then bring it down (a strike, or a throw)
    const k = swing < 0.35 ? swing / 0.35 : 1 - (swing - 0.35) / 0.65;
    const down = swing >= 0.35 ? 1 - k : 0;
    R[iR * 3] = -2.7 * k - 0.9 * down * (1 - k); R[iR * 3 + 1] = 0.1;
    if (!zombie) { R[iL * 3] = -1.2 * k; R[iL * 3 + 1] = -0.35; }
    const iB = idx(kind, "body")[0];
    if (iB !== undefined) R[iB * 3] = 0.25 * down - 0.12 * k;
  }
  if (cheer > 0 && iR !== undefined) {
    R[iR * 3] = Math.PI - 0.3 + Math.sin(t * 10) * 0.2; R[iR * 3 + 2] = -0.3;
    R[iL * 3] = Math.PI - 0.3 + Math.cos(t * 10) * 0.2; R[iL * 3 + 2] = 0.3;
    p.bob += Math.abs(Math.sin(t * 7)) * 0.15;
  }
  p.bob += Math.abs(Math.sin(walk)) * 0.05 * amt;
}
export function poseBat(p: Pose, kind: RigKind, t: number) {
  const R = p.rot; R.fill(0);
  const f = Math.sin(t * (kind === "bossBat" ? 9 : 22)) * 0.9;
  const iL = idx(kind, "wingL")[0], iR = idx(kind, "wingR")[0];
  R[iL * 3 + 2] = f; R[iR * 3 + 2] = -f;
  p.bob = Math.sin(t * 3) * 0.12;
}
/** slimes squash and stretch as they hop */
export function poseSlime(p: Pose, hop: number, t: number) {
  const R = p.rot; R.fill(0);
  const h = clamp(hop, 0, 1);
  p.squash = h <= 0 ? 0.88 + Math.sin(t * 5) * 0.05 : 1 + Math.sin(h * Math.PI) * 0.18;
  p.bob = 0;
}
/** eight-legged scuttle */
export function poseSpider(p: Pose, kind: RigKind, walk: number, amt: number, lunge: number) {
  const R = p.rot; R.fill(0);
  const legs = idx(kind, "leg");
  legs.forEach((li, k) => { const side = k < 4 ? 1 : -1; R[li * 3] = Math.sin(walk * 2 + k * 1.3) * 0.6 * amt; R[li * 3 + 2] = side * (0.7 + Math.cos(walk * 2 + k) * 0.15 * amt); });
  const ih = idx(kind, "head")[0]; if (ih !== undefined) R[ih * 3] = -lunge * 0.4;
  p.bob = Math.abs(Math.sin(walk * 2)) * 0.03 * amt;
}
/** the boomcap waddles, and swells when it's about to blow */
export function poseBoomcap(p: Pose, walk: number, amt: number, fuse: number, t: number) {
  const R = p.rot; R.fill(0);
  R[2 * 3] = Math.sin(walk) * 0.7 * amt; R[3 * 3] = -Math.sin(walk) * 0.7 * amt;
  R[0 * 3 + 2] = Math.sin(walk) * 0.12 * amt;
  const pulse = fuse > 0 ? 1 + Math.abs(Math.sin(t * (10 + fuse * 20))) * 0.18 * fuse : 1;
  p.squash = pulse; p.bob = Math.abs(Math.sin(walk)) * 0.04 * amt;
}
export function poseWisp(p: Pose, t: number, atk: number) {
  const R = p.rot; R.fill(0);
  R[1 * 3] = Math.sin(t * 3) * 0.3;
  R[2 * 3] = -0.4 - atk * 1.2 + Math.sin(t * 2) * 0.2; R[3 * 3] = -0.4 - atk * 1.2 + Math.cos(t * 2) * 0.2;
  p.bob = Math.sin(t * 2.2) * 0.18;
}
/** the crab: sideways skitter, claws snapping */
export function poseCrab(p: Pose, walk: number, amt: number, snap: number, t: number) {
  const R = p.rot; R.fill(0);
  R[1 * 3 + 1] = -0.3 - snap * 0.6 + Math.sin(t * 3) * 0.05; R[2 * 3 + 1] = 0.3 + snap * 0.6 - Math.sin(t * 3) * 0.05;
  R[1 * 3] = -snap * 0.4; R[2 * 3] = -snap * 0.4;
  for (let k = 3; k < 7; k++) R[k * 3 + 2] = Math.sin(walk * 2 + k * 1.7) * 0.6 * amt * (k % 2 ? 1 : -1);
  p.bob = Math.abs(Math.sin(walk * 2)) * 0.03 * amt;
}
/** the sentry: the head turns to its target (relative yaw) and tips (pitch) */
export function poseTurret(p: Pose, yaw: number, pitch: number, kick: number) {
  const R = p.rot; R.fill(0);
  R[1 * 3 + 1] = yaw; R[1 * 3] = -pitch;
  p.bob = 0; p.squash = 1 - kick * 0.04;
}
