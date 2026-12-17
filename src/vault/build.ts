// Vaultstrike: the course turned into meshes. Blocks become voxel faces one metre square — each cell its own shade of
// the world's palette over a crisp pixel block texture, grass bands along the top of every side, tapered rocky
// undersides — merged into one mesh. Moving, crumbling and pushing blocks get their own meshes. Then the props of each
// world (oak trees, neon lamps, lollipops, snowy pines, braziers, palms, jungle giants, coral, antennas, pumpkins,
// crystal clusters, tech pylons...), jump pads, boost rings, laser gates, spinning bars, conveyor arrows, force-field
// gates, glitch portals, checkpoint beacons and waterfalls.
import * as THREE from "three";
import { box, cone, cyl, merge, paint, place, prng, shade, sphere, torus } from "@/fang/kit";
import type { Block, BlockStyle, Box, Course, Decor } from "./course";
import type { WorldDef } from "./data";

const tmp = new THREE.Color(), tmp2 = new THREE.Color();
const texCache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, nearest = false, srgb = true): THREE.Texture {
  const hit = texCache.get(key); if (hit) return hit;
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
  t.anisotropy = 4; t.needsUpdate = true; texCache.set(key, t); return t;
}
/** the pixel block texture: one block a metre, grey so the cell colours show through, with bevelled edges */
export function blockTex() {
  return canvasTex("vblock", 32, 32, (g) => {
    const r = prng(77);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const px = x >> 1, py = y >> 1, n = 0.86 + ((px * 7 + py * 13) % 5) * 0.012 + r() * 0.06;
      let v = n;
      if (px === 0 || py === 0) v = Math.min(1, n + 0.1);
      if (px === 15 || py === 15) v = n * 0.72;
      const k = Math.round(v * 255); g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, y, 1, 1);
    }
  }, true);
}
/** stripes for force fields, conveyor arrows, waterfalls */
export function fieldTex() {
  return canvasTex("vfield", 64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) { g.fillStyle = `rgba(255,255,255,${y % 16 ? 0.25 : 0.6})`; g.fillRect(0, y, 64, 3); }
    for (let x = 0; x < 64; x += 16) { g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x, 0, 2, 64); }
  });
}
export function arrowTex() {
  return canvasTex("varrow", 64, 64, (g) => {
    g.clearRect(0, 0, 64, 64); g.fillStyle = "rgba(255,255,255,.9)";
    for (const y0 of [6, 38]) { g.beginPath(); g.moveTo(10, y0 + 18); g.lineTo(32, y0); g.lineTo(54, y0 + 18); g.lineTo(46, y0 + 24); g.lineTo(32, y0 + 12); g.lineTo(18, y0 + 24); g.closePath(); g.fill(); }
  });
}
export function fallTex() {
  return canvasTex("vfall", 32, 128, (g) => {
    const r = prng(5);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x += 2) { const v = 0.55 + r() * 0.45 + (x % 8 === 0 ? 0.15 : 0); g.fillStyle = `rgba(255,255,255,${Math.min(1, v)})`; g.fillRect(x, y, 2, 1 + Math.floor(r() * 3)); }
  });
}

// ---------------------------------------------------------------- block meshing
class Faces {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = [];
  quad(ax: number, ay: number, az: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, nx: number, ny: number, nz: number, u0: number, v0: number, u1: number, v1: number, c: THREE.Color) {
    const P = this.pos;
    const bx = ax + ux, by = ay + uy, bz = az + uz, cx = bx + vx, cy = by + vy, cz = bz + vz, dx = ax + vx, dy = ay + vy, dz = az + vz;
    P.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
    for (let i = 0; i < 6; i++) { this.nor.push(nx, ny, nz); this.col.push(c.r, c.g, c.b); }
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere(); return g;
  }
}
interface Pal { top: string[]; band: string; side: string[]; deep: string; }
function palette(w: WorldDef, style: BlockStyle): Pal {
  const tech = w.id === "neon" || w.id === "orbit" || w.id === "citadel";
  switch (style) {
    case "ground": return { top: w.top, band: shade(w.top[0], 0.85), side: w.side, deep: w.deep };
    case "stone": case "pillar": return { top: [shade(w.deep, 1.25), shade(w.deep, 1.12), shade(w.deep, 1.35)], band: shade(w.deep, 1.1), side: [shade(w.deep, 1.15), shade(w.deep, 1.02)], deep: w.deep };
    case "metal": return { top: ["#8A94A4", "#7E8898", "#96A0B0"], band: "#6A7484", side: ["#5A6474", "#525C6C"], deep: "#3A4250" };
    case "crate": return { top: ["#C8945A", "#B8844A", "#D4A066"], band: "#8A5A30", side: ["#B07A44", "#A06A38"], deep: "#7A5028" };
    case "cover": return { top: [shade(w.side[0], 1.2), shade(w.side[0], 1.1), shade(w.side[0], 1.3)], band: w.trim, side: [shade(w.side[0], 1.05), shade(w.side[1], 1.05)], deep: w.deep };
    case "bridge": return tech ? { top: ["#6A7484", "#606A7A", "#74808E"], band: w.trim, side: ["#3A4250", "#343C48"], deep: "#2A3038" } : { top: ["#B08050", "#A07040", "#BC8C5C"], band: "#7A5030", side: ["#8A5A34", "#7A4C2C"], deep: "#5A3A20" };
    default: return { top: [w.trim], band: w.trim, side: [w.trim], deep: w.trim };
  }
}
function cellColor(p: Pal, kind: "top" | "band" | "side" | "deep", r: () => number) {
  if (kind === "top") tmp.set(p.top[Math.floor(r() * p.top.length) % p.top.length]);
  else if (kind === "band") tmp.set(p.band);
  else if (kind === "side") tmp.set(p.side[r() < 0.7 ? 0 : 1]);
  else tmp.set(p.deep);
  const j = 0.94 + r() * 0.1; tmp.multiplyScalar(j); return tmp;
}
/** add the faces of one block, split into cells; `hide` says which faces are covered by neighbours */
function addBlock(f: Faces, b: Box & { style: BlockStyle; under?: boolean }, w: WorldDef, r: () => number, hide = 0, ox = 0, oy = 0, oz = 0) {
  const p = palette(w, b.under ? "stone" : b.style);
  const x0 = b.x0 - ox, y0 = b.y0 - oy, z0 = b.z0 - oz, x1 = b.x1 - ox, y1 = b.y1 - oy, z1 = b.z1 - oz;
  const W = x1 - x0, H = y1 - y0, D = z1 - z0;
  const cell = (len: number) => (len > 48 ? 2 : 1);
  // top
  if (!(hide & 1)) {
    const cs = cell(Math.max(W, D)), nx = Math.max(1, Math.round(W / cs)), nz = Math.max(1, Math.round(D / cs)), sx = W / nx, sz = D / nz;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const c = cellColor(p, b.under ? "deep" : "top", r);
      const ax = x0 + i * sx, az = z0 + k * sz;
      f.quad(ax, y1, az + sz, sx, 0, 0, 0, 0, -sz, 0, 1, 0, b.x0 + i * sx, b.z0 + k * sz + sz, b.x0 + i * sx + sx, b.z0 + k * sz, c);
    }
  }
  // bottom (one dark quad)
  if (!(hide & 2)) { tmp2.set(p.deep).multiplyScalar(0.7); f.quad(x0, y0, z0, W, 0, 0, 0, 0, D, 0, -1, 0, 0, 0, W, D, tmp2); }
  // sides: rows of cells from the top down; the first row is split into a top-colour band and side colour
  const sides: [number, number, number, number, number, number, number, number, number, number][] = [
    // ax, az, ux, uz, nx, nz, len, bit, u0base, normal axis flag
    [x0, z1, W, 0, 0, 1, W, 4, b.x0, 0], [x1, z0, -W, 0, 0, -1, W, 8, b.x1, 0], [x0, z0, 0, D, -1, 0, D, 16, b.z0, 1], [x1, z1, 0, -D, 1, 0, D, 32, b.z1, 1],
  ];
  for (const [ax, az, ux, uz, nx, nz, len, bit] of sides) {
    if (hide & bit) continue;
    const cs = cell(len), nu = Math.max(1, Math.round(len / cs)), du = 1 / nu;
    const rows: [number, number, "band" | "side" | "deep" | "top"][] = [];
    let yy = y1;
    if (b.style === "ground" && !b.under && H > 0.6) { rows.push([yy - 0.3, yy, "band"]); yy -= 0.3; }
    while (yy > y0 + 1e-3) { const h = Math.min(yy - y0, cs); const depth = y1 - (yy - h / 2); rows.push([yy - h, yy, b.under ? "deep" : depth > 3 ? "deep" : b.style === "trim" ? "top" : "side"]); yy -= h; }
    for (const [ya, yb, kind] of rows) {
      for (let i = 0; i < nu; i++) {
        const c = cellColor(p, kind, r);
        const sx = ax + ux * i * du, sz = az + uz * i * du;
        const u0 = i * du * len;
        f.quad(sx, ya, sz, ux * du, 0, uz * du, 0, yb - ya, 0, nx, 0, nz, u0, ya, u0 + du * len, yb, c);
      }
    }
  }
}
/** the static blocks of a course in one mesh */
export function buildBlocks(c: Course, w: WorldDef, mat: THREE.Material): THREE.Mesh {
  const f = new Faces(), r = prng(c.blocks.length * 31 + 7);
  // index blocks on a 4 m grid to find covered faces quickly
  const grid = new Map<string, Block[]>();
  const key = (x: number, z: number) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  for (const b of c.blocks) if (b.style !== "trim") for (let x = Math.floor(b.x0 / 4); x <= Math.floor((b.x1 - 0.01) / 4); x++) for (let z = Math.floor(b.z0 / 4); z <= Math.floor((b.z1 - 0.01) / 4); z++) { const k = `${x},${z}`; let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(b); }
  const covered = (b: Block, face: number) => {
    const cx = face === 4 ? (b.x0 + b.x1) / 2 : face === 8 ? (b.x0 + b.x1) / 2 : face === 16 ? b.x0 - 0.01 : b.x1 + 0.01;
    const cz = face === 4 ? b.z1 + 0.01 : face === 8 ? b.z0 - 0.01 : (b.z0 + b.z1) / 2;
    const list = grid.get(key(cx, cz)); if (!list) return false;
    for (const o of list) {
      if (o === b || o.under !== b.under) continue;
      if (face === 4 && Math.abs(o.z0 - b.z1) < 0.01 && o.x0 <= b.x0 + 0.01 && o.x1 >= b.x1 - 0.01 && o.y0 <= b.y0 + 0.01 && o.y1 >= b.y1 - 0.01) return true;
      if (face === 8 && Math.abs(o.z1 - b.z0) < 0.01 && o.x0 <= b.x0 + 0.01 && o.x1 >= b.x1 - 0.01 && o.y0 <= b.y0 + 0.01 && o.y1 >= b.y1 - 0.01) return true;
      if (face === 16 && Math.abs(o.x1 - b.x0) < 0.01 && o.z0 <= b.z0 + 0.01 && o.z1 >= b.z1 - 0.01 && o.y0 <= b.y0 + 0.01 && o.y1 >= b.y1 - 0.01) return true;
      if (face === 32 && Math.abs(o.x0 - b.x1) < 0.01 && o.z0 <= b.z0 + 0.01 && o.z1 >= b.z1 - 0.01 && o.y0 <= b.y0 + 0.01 && o.y1 >= b.y1 - 0.01) return true;
    }
    return false;
  };
  for (const b of c.blocks) {
    if (b.style === "trim") continue; // gates are force fields, drawn on their own
    let hide = b.under ? 1 : 0;
    for (const face of [4, 8, 16, 32]) if (covered(b, face)) hide |= face;
    addBlock(f, b, w, r, hide);
  }
  const mesh = new THREE.Mesh(f.geometry(), mat);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  return mesh;
}
/** one block on its own (movers, crumbles, pushers), centred on its own origin */
export function blockGeo(b: Box, style: BlockStyle, w: WorldDef, seed: number) {
  const f = new Faces(), r = prng(seed), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2;
  addBlock(f, { ...b, style }, w, r, 0, cx, cy, cz);
  return f.geometry();
}

// ---------------------------------------------------------------- props
type Push = (g: THREE.BufferGeometry, glow?: boolean) => void;
const P = (g: THREE.BufferGeometry, d: Decor, s = d.s) => place(g, 0, 0, 0, 0, 0, 0, s, s, s);
function prop(kind: string, d: Decor, w: WorldDef, add: Push) {
  const v = d.v, t = w.trim, gl = w.glow;
  const A = (g: THREE.BufferGeometry, glow = false) => add(P(g, d), glow);
  switch (kind) {
    // ---------- shared
    case "checkpoint": { A(cyl(1.4, 1.6, 0.25, 8, "#3A3E48", 0, 0.12, 0)); A(torus(1.1, 0.12, gl, 0, 0.3, 0, Math.PI / 2, 0, 0, 24), true); A(box(0.2, 3.6, 0.2, "#5A6070", 1.5, 1.8, 0)); A(box(1.4, 0.9, 0.06, gl, 2.2, 3.0, 0), true); break; }
    case "post": A(box(0.3, 1.2, 0.3, shade(w.side[0], 0.9), 0, 0.6, 0)); A(box(0.36, 0.2, 0.36, t, 0, 1.25, 0), true); break;
    case "laserpost": A(box(0.3, 2.6, 0.3, "#3A3E48", 0, 1.3, 0)); A(box(0.34, 0.24, 0.34, "#FF3A4A", 0, 2.65, 0), true); break;
    case "gatepost": A(box(0.6, 5.6, 0.6, "#3A3E48", 0, 2.8, 0)); A(box(0.7, 0.3, 0.7, gl, 0, 5.7, 0), true); A(box(0.66, 0.2, 0.66, gl, 0, 2.8, 0), true); break;
    case "hub": A(cyl(0.6, 0.7, 0.9, 8, "#3A3E48", 0, 0.45, 0)); A(cyl(0.5, 0.5, 0.12, 8, "#FFD23A", 0, 0.95, 0), true); break;
    case "flag": A(box(0.15, 4.5, 0.15, "#8A8A96", 0, 2.25, 0)); A(box(1.6, 1, 0.06, gl, 0.85, 3.9, 0), true); break;
    case "antenna": A(box(0.2, 3, 0.2, "#5A6070", 0, 1.5, 0)); A(box(1, 0.1, 0.1, "#5A6070", 0, 2.6, 0)); A(box(0.25, 0.25, 0.25, "#FF3A3A", 0, 3.1, 0), true); break;
    case "brazier": A(cyl(0.5, 0.35, 0.8, 6, "#2A2A30", 0, 0.4, 0)); A(cone(0.42, 0.9, 6, gl, 0, 1.2, 0), true); break;
    case "portal": A(torus(1.6, 0.25, "#2A2A34", 0, 2.1, 0, 0, 0, 0, 16)); A(box(0.6, 0.5, 0.6, "#2A2A34", -1.6, 0.25, 0)); A(box(0.6, 0.5, 0.6, "#2A2A34", 1.6, 0.25, 0)); break;
    case "prop": case "tree": case "lamp": worldProp(kind, w, v, A); break;
    default: break;
  }
  void t;
}
function worldProp(kind: string, w: WorldDef, v: number, A: (g: THREE.BufferGeometry, glow?: boolean) => void) {
  const leaf = shade(w.top[0], 0.85), leaf2 = shade(w.top[0], 1.05), trunk = "#7A4E2C";
  const pick = (n: number) => Math.floor(v * 997) % n;
  switch (w.id) {
    case "meadow":
      if (kind === "tree") { A(box(0.7, 3, 0.7, trunk, 0, 1.5, 0)); A(box(3, 1.6, 3, leaf, 0, 3.4, 0)); A(box(2, 1.2, 2, leaf2, 0, 4.6, 0)); A(box(1, 0.6, 1, leaf2, 0.9, 3, 1.1)); }
      else if (kind === "lamp") { A(box(0.2, 2.4, 0.2, "#3A3A40", 0, 1.2, 0)); A(box(0.5, 0.5, 0.5, "#FFE8A0", 0, 2.6, 0), true); }
      else [() => { for (let k = 0; k < 5; k++) { A(box(0.08, 0.5, 0.08, "#4A8A2A", (k - 2) * 0.3, 0.25, (k % 2) * 0.3)); A(box(0.22, 0.22, 0.22, ["#FF5A7A", "#FFD23A", "#FFFFFF", "#7A9AFF"][k % 4], (k - 2) * 0.3, 0.55, (k % 2) * 0.3)); } },
        () => { A(box(0.25, 0.5, 0.25, "#F4E8D8", 0, 0.25, 0)); A(box(0.8, 0.35, 0.8, "#E83A3A", 0, 0.6, 0)); A(box(0.15, 0.1, 0.15, "#FFFFFF", 0.2, 0.8, 0.1)); },
        () => { A(box(1.2, 0.9, 1.2, leaf, 0, 0.45, 0)); A(box(0.8, 0.5, 0.8, leaf2, 0.2, 1, 0)); },
        () => { A(box(1.4, 1.1, 1.4, "#E8C86A", 0, 0.55, 0)); A(box(1.45, 0.1, 1.45, "#C89A3A", 0, 0.7, 0)); }][pick(4)]();
      break;
    case "neon":
      if (kind === "tree") { A(box(0.3, 5, 0.3, "#2A2A3A", 0, 2.5, 0)); for (let k = 0; k < 3; k++) A(torus(0.6 - k * 0.12, 0.06, k % 2 ? w.trim : w.glow, 0, 2.5 + k * 1, 0, Math.PI / 2, 0, 0, 12), true); }
      else if (kind === "lamp") { A(box(0.2, 3.4, 0.2, "#2A2A3A", 0, 1.7, 0)); A(box(1.2, 0.15, 0.2, "#2A2A3A", 0.5, 3.4, 0)); A(box(0.8, 0.1, 0.3, w.trim, 0.7, 3.3, 0), true); }
      else [() => { A(box(1, 1.8, 0.8, "#1E1E30", 0, 0.9, 0)); A(box(0.8, 1, 0.05, w.glow, 0, 1.1, 0.41), true); },
        () => { A(box(1.2, 1, 1.2, "#2A2A40", 0, 0.5, 0)); A(box(1.22, 0.08, 1.22, w.trim, 0, 0.75, 0), true); },
        () => { A(cone(0.3, 0.8, 4, "#FF7A1A", 0, 0.4, 0)); A(box(0.32, 0.08, 0.32, "#FFFFFF", 0, 0.45, 0)); }][pick(3)]();
      break;
    case "candy":
      if (kind === "tree") { A(box(0.25, 3, 0.25, "#FFFFFF", 0, 1.5, 0)); A(cyl(1.2, 1.2, 0.4, 12, ["#FF5AA8", "#7CF0E0", "#FFE04A"][pick(3)], 0, 3.6, 0, Math.PI / 2, 0, 0)); A(cyl(0.7, 0.7, 0.42, 12, "#FFFFFF", 0, 3.6, 0, Math.PI / 2, 0, 0)); }
      else if (kind === "lamp") { for (let k = 0; k < 6; k++) A(box(0.25, 0.5, 0.25, k % 2 ? "#FFFFFF" : "#FF3A5A", 0, 0.25 + k * 0.5, 0)); A(box(0.25, 0.25, 0.8, "#FF3A5A", 0, 3.1, 0.3)); }
      else [() => { A(box(0.9, 0.7, 0.9, ["#FF5AA8", "#7CF0E0", "#B07AFF"][pick(3)], 0, 0.35, 0)); A(box(0.6, 0.3, 0.6, "#FFFFFF", 0, 0.8, 0)); },
        () => { A(cyl(0.5, 0.4, 0.6, 8, "#F6D8B8", 0, 0.3, 0)); A(sphere(0.55, "#FF9AD0", 0, 0.75, 0, 1, 0.7, 1, 8)); A(box(0.15, 0.15, 0.15, "#E83A3A", 0, 1.15, 0)); }][pick(2)]();
      break;
    case "frost":
      if (kind === "tree") { A(box(0.5, 1.2, 0.5, "#5A3A24", 0, 0.6, 0)); for (let k = 0; k < 4; k++) { const s = 2.6 - k * 0.6; A(box(s, 0.8, s, "#2A6A4A", 0, 1.4 + k * 0.85, 0)); A(box(s * 0.9, 0.2, s * 0.9, "#FFFFFF", 0, 1.85 + k * 0.85, 0)); } }
      else if (kind === "lamp") { A(box(0.2, 2.2, 0.2, "#9ACCEA", 0, 1.1, 0)); A(box(0.5, 0.6, 0.5, "#CFF8FF", 0, 2.5, 0), true); }
      else [() => { A(box(1, 1, 1, "#FFFFFF", 0, 0.5, 0)); A(box(0.7, 0.7, 0.7, "#FFFFFF", 0, 1.35, 0)); A(box(0.12, 0.12, 0.4, "#FF8A1A", 0, 1.35, 0.45)); },
        () => { A(cone(0.35, 1.6, 5, "#9AE8FF", 0, 0.8, 0), true); A(cone(0.25, 1, 5, "#CFF8FF", 0.4, 0.5, 0.2, 0, 0, -0.4), true); }][pick(2)]();
      break;
    case "forge":
      if (kind === "tree") { A(cone(0.8, 3.5, 5, "#1A1216", 0, 1.75, 0)); A(cone(0.5, 2, 5, "#2A1A1E", 0.8, 1, 0.3, 0, 0, -0.3)); A(box(0.15, 1.2, 0.15, w.trim, 0, 1.2, 0.5), true); }
      else if (kind === "lamp") { A(cyl(0.5, 0.35, 0.9, 6, "#2A2A30", 0, 0.45, 0)); A(cone(0.42, 1, 6, w.glow, 0, 1.4, 0), true); }
      else [() => { A(box(1.2, 0.5, 0.6, "#3A3A44", 0, 0.75, 0)); A(box(0.6, 0.5, 0.5, "#2A2A30", 0, 0.25, 0)); },
        () => { A(cyl(0.6, 0.5, 0.8, 8, "#2A2226", 0, 0.4, 0)); A(cyl(0.5, 0.5, 0.05, 8, "#FF6A1A", 0, 0.81, 0), true); },
        () => { A(box(1, 0.8, 1, "#3A2A2E", 0, 0.4, 0)); A(box(0.3, 0.3, 0.3, "#FFB02A", 0.35, 0.65, 0.35), true); }][pick(3)]();
      break;
    case "dunes":
      if (kind === "tree") { for (let k = 0; k < 6; k++) A(box(0.4, 0.7, 0.4, "#9A7A4A", k * 0.08, 0.35 + k * 0.7, 0)); for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; A(box(1.8, 0.15, 0.5, "#4A9A3A", Math.cos(a) * 0.9 + 0.4, 4.2, Math.sin(a) * 0.9, 0, -a, -0.35)); } }
      else if (kind === "lamp") { A(box(0.25, 2, 0.25, "#8A6A3A", 0, 1, 0)); A(cone(0.25, 0.6, 5, "#FFB02A", 0, 2.3, 0), true); }
      else [() => { A(box(0.6, 2, 0.6, "#4A9A4A", 0, 1, 0)); A(box(0.4, 0.8, 0.4, "#4A9A4A", 0.6, 1.2, 0)); A(box(0.4, 0.6, 0.4, "#4A9A4A", -0.6, 0.9, 0)); },
        () => { A(cyl(0.35, 0.5, 0.9, 8, "#C8884A", 0, 0.45, 0)); A(cyl(0.25, 0.3, 0.2, 8, "#A86A3A", 0, 1, 0)); },
        () => { A(box(0.7, 2.6, 0.7, "#D8B880", 0, 1.3, 0)); A(cone(0.5, 0.6, 4, "#FFD23A", 0, 2.9, 0, 0, Math.PI / 4, 0)); }][pick(3)]();
      break;
    case "jungle":
      if (kind === "tree") { A(box(1, 6, 1, "#6A4A2A", 0, 3, 0)); A(box(4, 1.4, 4, leaf, 0, 6.3, 0)); A(box(2.6, 1, 2.6, leaf2, 0, 7.4, 0)); for (let k = 0; k < 3; k++) A(box(0.12, 2.5, 0.12, "#3A7A2A", -1.6 + k * 1.5, 4.6, 1.8)); }
      else if (kind === "lamp") { A(box(0.25, 2, 0.25, "#6A4A2A", 0, 1, 0)); A(cone(0.25, 0.6, 5, "#FFB02A", 0, 2.3, 0), true); }
      else [() => { for (let k = 0; k < 5; k++) A(box(0.25, 0.08, 1.2, leaf2, 0, 0.3 + k * 0.05, 0, 0.3, (k / 5) * Math.PI * 2, 0)); },
        () => { A(box(1, 1.6, 1, "#8A8A72", 0, 0.8, 0)); A(box(0.25, 0.25, 0.1, "#FFB02A", -0.25, 1.1, 0.5), true); A(box(0.25, 0.25, 0.1, "#FFB02A", 0.25, 1.1, 0.5), true); },
        () => { A(box(1.3, 0.8, 1.1, "#7A7A62", 0, 0.4, 0)); A(box(1.32, 0.2, 1.12, leaf, 0, 0.85, 0)); }][pick(3)]();
      break;
    case "coral":
      if (kind === "tree") { const c = ["#FF7A6A", "#FF5AA8", "#FFB02A", "#7A5AFF"][pick(4)]; for (let k = 0; k < 4; k++) A(cyl(0.25, 0.3, 1.6 + k * 0.5, 6, c, (k - 1.5) * 0.5, 0.8 + k * 0.25, (k % 2) * 0.4)); A(box(0.1, 2.4, 1.6, c, 0.9, 1.2, 0)); }
      else if (kind === "lamp") { A(box(0.12, 1.8, 0.12, "#3A8A6A", 0, 0.9, 0)); A(sphere(0.35, "#5AF2FF", 0, 1.9, 0, 1, 1, 1, 8), true); }
      else [() => { for (let k = 0; k < 6; k++) A(box(0.1, 0.6, 0.1, "#FF9AC8", Math.cos(k) * 0.3, 0.3, Math.sin(k) * 0.3)); A(box(0.4, 0.3, 0.4, "#E85A8A", 0, 0.15, 0)); },
        () => { A(sphere(0.5, "#F2E0C8", 0, 0.3, 0, 1, 0.6, 1, 8)); },
        () => { for (let k = 0; k < 3; k++) A(box(0.15, 2.4, 0.15, "#3A8A4A", k * 0.3, 1.2, 0, 0, 0, (k - 1) * 0.15)); }][pick(3)]();
      break;
    case "orbit":
      if (kind === "tree") { A(box(0.3, 4, 0.3, "#8A94A4", 0, 2, 0)); A(cyl(1.2, 0.2, 0.4, 10, "#C8D0DA", 0, 4.2, 0, 0.6, 0, 0)); A(box(0.2, 0.2, 0.2, w.trim, 0, 4.6, 0.4), true); }
      else if (kind === "lamp") { A(box(0.3, 1.6, 0.3, "#5A6474", 0, 0.8, 0)); A(box(0.4, 0.3, 0.4, w.glow, 0, 1.75, 0), true); }
      else [() => { A(box(1.4, 1.2, 1.2, "#C8D0DA", 0, 0.6, 0)); A(box(1.42, 0.12, 1.22, w.trim, 0, 0.9, 0)); },
        () => { A(box(0.15, 1, 0.15, "#5A6474", 0, 0.5, 0)); A(box(1.8, 0.08, 1, "#2A4A8A", 0, 1.1, 0, 0.4, 0, 0)); A(box(1.82, 0.02, 0.06, "#8AB0FF", 0, 1.15, 0, 0.4, 0, 0), true); }][pick(2)]();
      break;
    case "hollow":
      if (kind === "tree") { A(box(0.5, 3.5, 0.5, "#2A1E2E", 0, 1.75, 0, 0, 0, 0.1)); A(box(1.6, 0.25, 0.25, "#2A1E2E", 0.6, 3, 0, 0, 0, 0.5)); A(box(1.2, 0.2, 0.2, "#2A1E2E", -0.5, 2.5, 0.2, 0, 0.5, -0.6)); }
      else if (kind === "lamp") { A(box(0.15, 2.2, 0.15, "#2A1E2E", 0, 1.1, 0)); A(box(0.45, 0.55, 0.45, w.glow, 0, 2.4, 0), true); }
      else [() => { A(box(1, 0.8, 1, "#FF7A1A", 0, 0.4, 0)); A(box(0.15, 0.3, 0.15, "#3A6A2A", 0, 0.95, 0)); A(box(0.6, 0.15, 0.05, "#FFE04A", 0, 0.35, 0.51), true); A(box(0.14, 0.14, 0.05, "#FFE04A", -0.22, 0.6, 0.51), true); A(box(0.14, 0.14, 0.05, "#FFE04A", 0.22, 0.6, 0.51), true); },
        () => { A(box(0.8, 1.1, 0.25, "#7A7A86", 0, 0.55, 0)); A(box(0.5, 0.08, 0.27, "#5A5A66", 0, 0.8, 0)); }][pick(2)]();
      break;
    case "crystal":
      if (kind === "tree") { const c = [w.glow, w.trim, "#7A9AFF"][pick(3)]; A(cone(0.6, 3.6, 5, c, 0, 1.8, 0), true); A(cone(0.4, 2.2, 5, c, 0.7, 1, 0.2, 0, 0, -0.35), true); A(cone(0.35, 1.8, 5, c, -0.6, 0.8, -0.2, 0, 0, 0.4), true); }
      else if (kind === "lamp") { A(box(0.2, 1.8, 0.2, "#3E3A5A", 0, 0.9, 0)); A(cone(0.25, 0.7, 5, w.glow, 0, 2.1, 0), true); }
      else [() => { A(box(0.18, 0.6, 0.18, "#E8E0FF", 0, 0.3, 0)); A(cyl(0.45, 0.2, 0.3, 8, w.trim, 0, 0.7, 0), true); },
        () => { A(cone(0.25, 0.9, 5, w.glow, 0, 0.45, 0), true); A(cone(0.2, 0.6, 5, w.glow, 0.3, 0.3, 0.1), true); }][pick(2)]();
      break;
    case "citadel":
      if (kind === "tree") { A(box(0.8, 5, 0.8, "#2A2C34", 0, 2.5, 0)); A(box(0.9, 0.2, 0.9, w.trim, 0, 3, 0), true); A(box(0.9, 0.2, 0.9, w.trim, 0, 4.2, 0), true); A(box(0.3, 0.3, 0.3, "#FF2E3A", 0, 5.2, 0), true); }
      else if (kind === "lamp") { A(box(0.3, 1.6, 0.3, "#2A2C34", 0, 0.8, 0)); A(box(0.4, 0.3, 0.4, "#FF2E3A", 0, 1.75, 0), true); }
      else [() => { A(cyl(0.5, 0.5, 1.1, 8, "#3A3E48", 0, 0.55, 0)); A(cyl(0.52, 0.52, 0.12, 8, "#FFD23A", 0, 0.8, 0)); },
        () => { A(cyl(0.7, 0.7, 0.3, 8, "#4A4E58", 0, 0.15, 0)); A(cyl(0.5, 0.5, 0.3, 8, "#3A3E48", 0, 0.45, 0)); }][pick(2)]();
      break;
  }
}
/** every prop of the course in two meshes (lit, and glowing) */
export function buildDecor(c: Course, w: WorldDef, lit: THREE.Material, glow: THREE.Material) {
  const parts: THREE.BufferGeometry[] = [], glows: THREE.BufferGeometry[] = [];
  for (const d of c.decor) {
    prop(d.kind, d, w, (g, isGlow) => { place(g, d.x, d.y, d.z, 0, d.r, 0); (isGlow ? glows : parts).push(g); });
  }
  const a = new THREE.Mesh(merge(parts), lit); a.castShadow = true; a.receiveShadow = true; a.matrixAutoUpdate = false;
  const b = new THREE.Mesh(merge(glows), glow); b.matrixAutoUpdate = false;
  return [a, b];
}

// ---------------------------------------------------------------- pickups and gadgets (geometries for instancing)
export function coinGeo() { return merge([box(0.62, 0.62, 0.14, "#FFC81E"), box(0.44, 0.44, 0.17, "#FFE46A"), box(0.12, 0.3, 0.19, "#E8A010")]); }
export function gemGeo() { return merge([cone(0.32, 0.45, 6, "#5AF2FF", 0, 0.12, 0, Math.PI, 0, 0), cone(0.32, 0.18, 6, "#B0FAFF", 0, 0.42, 0)]); }
export function heartGeo() { return merge([box(0.3, 0.3, 0.22, "#FF3A5A", -0.16, 0.12, 0), box(0.3, 0.3, 0.22, "#FF3A5A", 0.16, 0.12, 0), box(0.46, 0.3, 0.22, "#FF3A5A", 0, -0.1, 0), box(0.16, 0.16, 0.22, "#FF3A5A", 0, -0.3, 0), box(0.1, 0.1, 0.24, "#FFFFFF", -0.2, 0.18, 0)]); }
export function crateGeo(kind: "ammo" | "bomb" | "medkit" | "gun") {
  const base = kind === "ammo" ? "#4A6A3A" : kind === "bomb" ? "#3A3A44" : kind === "medkit" ? "#F4F4F8" : "#2A2E48";
  const mark = kind === "ammo" ? "#FFD23A" : kind === "bomb" ? "#FF7A1A" : kind === "medkit" ? "#FF3A4A" : "#2CF4FF";
  const parts = [box(0.8, 0.55, 0.55, base), box(0.82, 0.08, 0.57, shade(base, 0.7), 0, 0.2, 0)];
  if (kind === "medkit") parts.push(box(0.12, 0.34, 0.58, mark), box(0.34, 0.12, 0.58, mark));
  else if (kind === "gun") parts.push(box(0.5, 0.1, 0.58, mark), box(0.1, 0.2, 0.58, mark, -0.15, -0.1, 0));
  else parts.push(box(0.3, 0.3, 0.58, mark));
  return merge(parts);
}
export function orbGeo() { return merge([sphere(0.38, "#FFFFFF", 0, 0, 0, 1, 1, 1, 10)]); }
export function padGeo(glow: string) { return { base: merge([cyl(1.35, 1.5, 0.3, 10, "#2A2E38", 0, 0.15, 0), cyl(1.1, 1.1, 0.06, 10, "#3A3E48", 0, 0.32, 0)]), ring: merge([torus(0.95, 0.12, glow, 0, 0.36, 0, Math.PI / 2, 0, 0, 20), box(0.3, 0.06, 0.8, glow, 0, 0.37, 0)]) }; }
export function ringGeo(glow: string) { return merge([torus(1.8, 0.18, glow, 0, 0, 0, 0, 0, 0, 28)]); }
export function spinnerGeo() { return merge([box(1, 0.7, 0.7, "#FFD23A"), box(0.25, 0.72, 0.72, "#2A2A30", 0.3, 0, 0), box(0.25, 0.72, 0.72, "#2A2A30", -0.3, 0, 0)]); }
export function laserGeo() { return merge([box(1, 0.06, 0.06, "#FFFFFF")]); }
export function coreGeo(glow: string) { return { stand: merge([cyl(1.3, 1.6, 0.6, 8, "#3A3E48", 0, 0.3, 0), cyl(0.7, 0.9, 1.4, 8, "#4A4E58", 0, 1.3, 0)]), gem: merge([cone(0.9, 1.4, 6, glow, 0, 0.7, 0), cone(0.9, 1.1, 6, glow, 0, -0.55, 0, Math.PI, 0, 0)]) }; }
export function portalSwirl(glow: string) { return merge([torus(1.35, 0.08, glow, 0, 0, 0, 0, 0, 0, 20), torus(1.0, 0.06, "#FFFFFF", 0, 0, 0, 0, 0, 0, 20), torus(0.6, 0.06, glow, 0, 0, 0, 0, 0, 0, 16)]); }
export { paint };
