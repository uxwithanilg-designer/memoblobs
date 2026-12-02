// Stickman Cube Hunter's land. A stage is one long strip of blocks: a three-block-deep path you run along, a lower
// front lip, and terraced back rows climbing behind it. The shape is made per zone from the stage's seed — steps up
// and down, hills, cliffs to jump, pools of water (or lava, slime, or a drop into the void), floating block ledges to
// jetpack up to — with a flat landing at every zone gate. Blocks are textured from a small pixel-art atlas painted in
// code for each world (grass tops with dripping edges, dirt, stone, deep rock, ores, planks, bricks, leaves, bark,
// crates, hazard blocks, glow blocks, cobbles, runes). The land is built as 16-block chunks of merged faces (only the
// faces you can see), with soft shading at the foot of every wall, as the camera reaches them and thrown away behind.
// The game asks it for the ground under a point, walls, ledges and the liquid in the pits.
import * as THREE from "three";
import { rng, type StagePlan } from "./stages";
import type { World } from "./worlds";

export const BOTTOM = -9;
export const CHUNK = 16;
/** tiles in the atlas */
export const T = { top: 0, side: 1, dirt: 2, stone: 3, deep: 4, back: 5, ore: 6, plank: 7, brick: 8, leaves: 9, log: 10, crate: 11, hazard: 12, glow: 13, cobble: 14, rune: 15 } as const;
export interface Ledge { x0: number; x1: number; y: number }
export interface ZoneSpan { x0: number; x1: number; gate: number }

// ------------------------------------------------------------------ the pixel-art atlas
const CELL = 32, TILE = 16, PAD = 8;
function shade(hex: string, k: number) {
  // straight sRGB maths on the hex (THREE.Color would hand back linear values)
  const n = parseInt(hex.slice(1), 16), c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
export function paintAtlas(w: World, seed = 7) {
  const cv = document.createElement("canvas"); cv.width = cv.height = CELL * 4;
  const x = cv.getContext("2d")!;
  const R = rng(seed);
  const px = (ox: number, oy: number, i: number, j: number, col: string) => { x.fillStyle = col; x.fillRect(ox + i, oy + j, 1, 1); };
  const noise = (ox: number, oy: number, base: string, spread: number, dots = 0, dotCol = "") => {
    for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) px(ox, oy, i, j, shade(base, 1 + (R() - 0.5) * spread));
    for (let k = 0; k < dots; k++) { const i = Math.floor(R() * 15), j = Math.floor(R() * 15); px(ox, oy, i, j, dotCol); if (R() < 0.5) px(ox, oy, i + 1, j, dotCol); }
  };
  const tiles: ((ox: number, oy: number) => void)[] = [
    (ox, oy) => { noise(ox, oy, w.top, 0.18, 14, shade(w.top, 1.18)); for (let k = 0; k < 8; k++) px(ox, oy, Math.floor(R() * 16), Math.floor(R() * 16), shade(w.top, 0.82)); },
    (ox, oy) => {
      noise(ox, oy, w.dirt, 0.2, 8, shade(w.dirt, 0.7));
      for (let i = 0; i < TILE; i++) { const d = 3 + Math.floor(R() * 3) + (R() < 0.25 ? 2 : 0); for (let j = 0; j < d; j++) px(ox, oy, i, j, shade(j === d - 1 ? w.side : w.top, 0.92 + R() * 0.16)); }
    },
    (ox, oy) => noise(ox, oy, w.dirt, 0.22, 12, shade(w.dirt, 0.68)),
    (ox, oy) => {
      noise(ox, oy, w.stone, 0.16, 10, shade(w.stone, 0.75));
      for (let k = 0; k < 3; k++) { let i = Math.floor(R() * 14), j = Math.floor(R() * 14); for (let s = 0; s < 4; s++) { px(ox, oy, i, j, shade(w.stone, 0.66)); i += R() < 0.5 ? 1 : 0; j += 1; if (j > 15) break; } }
    },
    (ox, oy) => noise(ox, oy, w.deep, 0.2, 10, shade(w.deep, 0.7)),
    (ox, oy) => noise(ox, oy, w.back, 0.16, 12, shade(w.back, 1.14)),
    (ox, oy) => { noise(ox, oy, w.stone, 0.16, 6, shade(w.stone, 0.75)); for (let k = 0; k < 5; k++) { const i = 1 + Math.floor(R() * 12), j = 1 + Math.floor(R() * 12); x.fillStyle = w.ore; x.fillRect(ox + i, oy + j, 2, 2); px(ox, oy, i, j, shade(w.ore, 1.35)); px(ox, oy, i + 1, j + 1, shade(w.ore, 0.7)); } },
    (ox, oy) => { for (let b = 0; b < 4; b++) { const k0 = 0.9 + R() * 0.18; for (let j = 0; j < 4; j++) for (let i = 0; i < TILE; i++) px(ox, oy, i, b * 4 + j, j === 3 ? shade(w.plank, 0.62) : shade(w.plank, k0 * (0.95 + R() * 0.1))); const s = (b * 7) % 16; for (let j = 0; j < 3; j++) px(ox, oy, s, b * 4 + j, shade(w.plank, 0.62)); } },
    (ox, oy) => { for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const row = Math.floor(j / 4), off = row % 2 ? 4 : 0, mortar = j % 4 === 3 || (i + off) % 8 === 7; px(ox, oy, i, j, mortar ? shade(w.stone, 0.58) : shade(w.stone, 0.95 + (R() - 0.5) * 0.18)); } },
    (ox, oy) => { const leaf = w.id === "blossom" ? "#ff9cc8" : w.id === "frost" ? "#5f8a6a" : w.id === "glowcap" ? "#b06ad8" : "#3f9a3a"; noise(ox, oy, leaf, 0.3, 18, shade(leaf, 1.3)); for (let k = 0; k < 10; k++) px(ox, oy, Math.floor(R() * 16), Math.floor(R() * 16), shade(leaf, 0.55)); },
    (ox, oy) => { for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) px(ox, oy, i, j, shade("#7a5434", (i % 4 === 0 ? 0.7 : 1) * (0.92 + R() * 0.16))); },
    (ox, oy) => { noise(ox, oy, "#b5824a", 0.12); x.fillStyle = shade("#b5824a", 0.6); x.fillRect(ox, oy, 16, 2); x.fillRect(ox, oy + 14, 16, 2); x.fillRect(ox, oy, 2, 16); x.fillRect(ox + 14, oy, 2, 16); for (let k = 0; k < 12; k++) px(ox, oy, 2 + k, 2 + k, shade("#b5824a", 0.62)); },
    (ox, oy) => { for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) px(ox, oy, i, j, ((i + j) >> 2) % 2 ? "#1c1c22" : shade("#ffb21e", 0.95 + R() * 0.1)); x.fillStyle = "#e8402a"; x.fillRect(ox + 4, oy + 4, 8, 8); x.fillStyle = "#fff3d0"; x.fillRect(ox + 6, oy + 6, 4, 4); },
    (ox, oy) => { noise(ox, oy, w.accent, 0.1); x.fillStyle = shade(w.accent, 0.55); x.fillRect(ox, oy, 16, 2); x.fillRect(ox, oy + 14, 16, 2); x.fillRect(ox, oy, 2, 16); x.fillRect(ox + 14, oy, 2, 16); x.fillStyle = "#ffffff"; x.fillRect(ox + 6, oy + 6, 4, 4); },
    (ox, oy) => { noise(ox, oy, w.stone, 0.1); for (let k = 0; k < 9; k++) { const i = (k % 3) * 5 + Math.floor(R() * 2), j = Math.floor(k / 3) * 5 + Math.floor(R() * 2); x.fillStyle = shade(w.stone, 0.88 + R() * 0.3); x.fillRect(ox + i, oy + j, 5, 5); x.fillStyle = shade(w.stone, 0.6); x.fillRect(ox + i, oy + j + 4, 5, 1); } },
    (ox, oy) => { noise(ox, oy, w.deep, 0.12); x.fillStyle = shade(w.accent, 1); for (const [a, b, c, d] of [[3, 2, 2, 10], [3, 2, 9, 2], [10, 5, 2, 9], [6, 12, 6, 2], [7, 7, 2, 2]]) x.fillRect(ox + a, oy + b, c, d); },
  ];
  for (let t = 0; t < 16; t++) {
    const cx = (t % 4) * CELL + PAD, cy = Math.floor(t / 4) * CELL + PAD;
    tiles[t](cx, cy);
    // extrude the edges into the padding so far-away (mipmapped) blocks don't bleed
    const img = x.getImageData(cx, cy, TILE, TILE);
    for (let j = -PAD; j < TILE + PAD; j++) for (let i = -PAD; i < TILE + PAD; i++) {
      if (i >= 0 && i < TILE && j >= 0 && j < TILE) continue;
      const si = Math.max(0, Math.min(TILE - 1, i)), sj = Math.max(0, Math.min(TILE - 1, j)), o = (sj * TILE + si) * 4, d = img.data;
      x.fillStyle = `rgb(${d[o]},${d[o + 1]},${d[o + 2]})`; x.fillRect(cx + i, cy + j, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 2;
  return tex;
}
/** atlas UV rectangle for a tile: u0, v0, u1, v1 (texture v = 0 at the bottom) */
function tileUV(t: number, out: number[]) {
  const S = CELL * 4, cx = (t % 4) * CELL + PAD, cy = Math.floor(t / 4) * CELL + PAD;
  out[0] = (cx + 0.02) / S; out[2] = (cx + TILE - 0.02) / S; out[3] = 1 - (cy + 0.02) / S; out[1] = 1 - (cy + TILE - 0.02) / S;
  return out;
}

// ------------------------------------------------------------------ the stage map
export class Land {
  len = 0;
  /** path height (top surface y) per column */
  h = new Int16Array(1);
  /** liquid level in a pit (or -99) */
  liq = new Float32Array(1);
  /** decoration seed per column */
  deco = new Uint8Array(1);
  ledges: Ledge[] = [];
  zones: ZoneSpan[] = [];
  /** things the zones want placed (filled by the generator): x positions for spawners, cages, relics, towers, beacon */
  spots: { kind: string; x: number; y: number; zone: number }[] = [];
  liquid: World["liquid"] = "water";
  private seed = 1;

  gen(plan: StagePlan, w: World) {
    this.liquid = w.liquid;
    this.seed = plan.seed;
    const R = rng(plan.seed ^ 0x5bd1);
    const total = plan.zones.reduce((a, z) => a + z.len + 14, 0) + 40;
    this.len = total;
    this.h = new Int16Array(total); this.liq = new Float32Array(total).fill(-99); this.deco = new Uint8Array(total);
    this.ledges = []; this.zones = []; this.spots = [];
    for (let i = 0; i < total; i++) this.deco[i] = Math.floor(R() * 256);
    let x = 0, y = 0;
    const flat = (n: number) => { for (let k = 0; k < n && x < total; k++) this.h[x++] = y; };
    flat(14);
    plan.zones.forEach((z, zi) => {
      const x0 = x;
      flat(6);
      const end = x0 + z.len;
      const rough = z.kind === "beacon" || z.kind === "boss" || z.kind === "ambush" ? 0.35 : 1;
      while (x < end - 10) {
        const r = R();
        if (r < 0.32 * rough) { y += R() < 0.5 ? 1 : -1; flat(3 + Math.floor(R() * 5)); }
        else if (r < 0.42 * rough) { const up = 1 + Math.floor(R() * 2); y += up; flat(4 + Math.floor(R() * 6)); y -= up; flat(2); } // a mound
        else if (r < 0.5 * rough) { y += 2; flat(5 + Math.floor(R() * 6)); } // a cliff to jump
        else if (r < 0.57 * rough) { y -= 2; flat(4); }
        else if (r < 0.66 * rough && x > x0 + 12) { // a pool
          const wd = 2 + Math.floor(R() * 3), deep = this.liquid === "void" ? y - BOTTOM : 2;
          for (let k = 0; k < wd && x < total; k++) { this.h[x] = y - deep; this.liq[x] = this.liquid === "void" ? -99 : y - 0.8; x++; }
          // a ledge over a wide gap
          if (wd >= 3 || this.liquid === "void") this.ledges.push({ x0: x - wd - 1, x1: x + 1, y: y + 3 });
          flat(2);
        } else flat(2 + Math.floor(R() * 4));
        y = Math.max(-3, Math.min(9, y));
        // floating ledges here and there (lots in relic runs)
        if (R() < (z.kind === "relics" ? 0.45 : 0.12)) {
          const lw = 3 + Math.floor(R() * 4), ly = y + 3 + Math.floor(R() * (z.kind === "relics" ? 6 : 3));
          const lx = x - Math.floor(R() * 6);
          if (!this.ledges.some((l) => l.x1 > lx - 2 && l.x0 < lx + lw + 2)) this.ledges.push({ x0: lx, x1: lx + lw, y: ly });
        }
      }
      while (x < end) this.h[x++] = y;
      // the gate's landing
      const gate = x + 6;
      flat(12);
      this.zones.push({ x0, x1: x, gate });
      // spots for the zone's job
      const want = z.kind === "spawners" ? z.extra : z.kind === "rescue" ? z.extra : z.kind === "towers" ? z.extra : z.kind === "relics" ? z.extra : z.kind === "beacon" ? 1 : 0;
      for (let k = 0; k < want; k++) {
        let sx = Math.round(x0 + 14 + ((k + 0.5) / want) * (end - x0 - 26) + (R() - 0.5) * 6);
        sx = Math.max(x0 + 10, Math.min(end - 8, sx));
        if (z.kind === "beacon") sx = Math.round((x0 + end) / 2);
        if (z.kind === "relics") {
          const l = this.ledges.filter((q) => q.x0 > x0 + 6 && q.x1 < end).sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - sx) - Math.abs((b.x0 + b.x1) / 2 - sx))[0];
          if (l) { this.spots.push({ kind: "relic", x: (l.x0 + l.x1) / 2, y: l.y + 1, zone: zi }); continue; }
          this.spots.push({ kind: "relic", x: sx, y: this.h[sx] + 4, zone: zi }); continue;
        }
        // flatten a little pad (and drain any pool) under the thing
        const pad = z.kind === "beacon" ? 7 : z.kind === "towers" ? 4 : 2, py = this.h[sx] > -90 ? Math.max(...Array.from(this.h.slice(sx - pad, sx + pad + 1))) : 0;
        for (let k2 = sx - pad; k2 <= sx + pad; k2++) { this.h[k2] = py; this.liq[k2] = -99; }
        this.spots.push({ kind: z.kind === "spawners" ? "spawner" : z.kind === "rescue" ? "cage" : z.kind === "towers" ? "tower" : "beacon", x: sx + 0.5, y: py, zone: zi });
      }
    });
    while (x < total) this.h[x++] = y;
    // ledges never sit inside the ground
    this.ledges = this.ledges.filter((l) => { for (let i = Math.max(0, l.x0 - 1); i <= Math.min(total - 1, l.x1 + 1); i++) if (this.h[i] > l.y - 2.5) return false; return true; });
  }

  /** the path's top surface at x */
  ground(x: number) { const i = Math.floor(x); return i < 0 ? this.h[0] : i >= this.len ? this.h[this.len - 1] : this.h[i]; }
  /** the highest surface under a body of half-width hw, at or below `y + step` (path or a ledge it's above) */
  floor(x: number, y: number, hw: number, step: number) {
    let f = -99;
    const a = Math.floor(x - hw), b = Math.floor(x + hw);
    for (let i = a; i <= b; i++) { const g = this.ground(i); if (g <= y + step && g > f) f = g; }
    for (const l of this.ledges) if (x + hw > l.x0 && x - hw < l.x1 && l.y <= y + 0.05 && l.y > f) f = l.y;
    return f;
  }
  /** is column i a wall for a body standing at y (too high to step onto)? */
  wall(i: number, y: number, step: number) { return this.ground(i) > y + step; }
  liquidAt(x: number) { const i = Math.floor(x); return i < 0 || i >= this.len ? -99 : this.liq[i]; }
  /** the height of the back rows (for scenery) */
  backH(i: number, z: number) {
    // behind a pool the back rows stay up (the pool sits in a basin); over the void they drop away too.
    // The rows climb gently, low enough that the far land and the sky stay in view
    let g = this.ground(i);
    if (this.liquid !== "void") for (let k = -2; k <= 2; k++) g = Math.max(g, this.ground(i + k));
    if (z === -2) return g;
    const n = Math.sin(i * 0.13 + z * 1.7 + this.seed) * 0.5 + Math.sin(i * 0.041 - z * 0.9) * 0.5;
    const up = z === -3 ? (n > 0.35 ? 1 : 0) : Math.round(Math.max(0, n * 1.6 + (-z - 4) * 0.5));
    return g + up;
  }
  frontH(i: number) { return this.ground(i); }
}

// ------------------------------------------------------------------ the mesher
const ROWS = [-6, -5, -4, -3, -2, -1, 0, 1, 2];
const uv = [0, 0, 0, 0];
export class LandMesh {
  readonly group = new THREE.Group();
  private chunks = new Map<number, THREE.Mesh>();
  private liquids = new Map<number, THREE.Mesh>();
  readonly mat: THREE.MeshLambertMaterial;
  readonly liqMat: THREE.ShaderMaterial;
  constructor(private land: Land, atlas: THREE.Texture, private shadows: boolean) {
    this.mat = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
    this.liqMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color() }, uGlow: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: "varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0); }",
      fragmentShader: `uniform float uT; uniform vec3 uC; uniform float uGlow; varying vec3 vP;
        void main(){ float w = sin(vP.x*2.1 + uT*2.0) * sin(vP.z*3.0 - uT*1.4) * 0.5 + 0.5; float px = step(0.5, fract(floor(vP.x*8.0)/2.0 + floor(vP.z*8.0)/2.0));
        vec3 c = uC * (0.82 + w * 0.3 + px * 0.04) + uGlow * uC * 0.6; gl_FragColor = vec4(c, mix(0.78, 0.95, uGlow)); }`,
    });
    this.group.add(new THREE.Object3D());
  }
  setLiquid(color: string, glow: boolean) { this.liqMat.uniforms.uC.value.set(color); this.liqMat.uniforms.uGlow.value = glow ? 1 : 0; }
  clear() { for (const m of this.chunks.values()) { m.geometry.dispose(); m.removeFromParent(); } this.chunks.clear(); for (const m of this.liquids.values()) { m.geometry.dispose(); m.removeFromParent(); } this.liquids.clear(); }
  /** build the chunks around x0..x1 and drop the far ones */
  update(x0: number, x1: number, t: number) {
    this.liqMat.uniforms.uT.value = t;
    const c0 = Math.floor(x0 / CHUNK), c1 = Math.floor(x1 / CHUNK);
    for (const [k, m] of this.chunks) if (k < c0 - 1 || k > c1 + 1) { m.geometry.dispose(); m.removeFromParent(); this.chunks.delete(k); }
    for (const [k, m] of this.liquids) if (k < c0 - 1 || k > c1 + 1) { m.geometry.dispose(); m.removeFromParent(); this.liquids.delete(k); }
    let built = 0;
    for (let c = c0; c <= c1; c++) {
      if (this.chunks.has(c) || c < -1 || c * CHUNK > this.land.len + 16) continue;
      if (built++ > 1) break; // spread the work over frames
      this.build(c);
    }
  }
  private build(c: number) {
    const L = this.land, P: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = [];
    const lp: number[] = [], li: number[] = [];
    const quad = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, n: [number, number, number], t: number, k0: number, k1: number, scaleV = 1) => {
      const o = P.length / 3;
      P.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
      for (let i = 0; i < 4; i++) N.push(n[0], n[1], n[2]);
      tileUV(t, uv);
      const vh = uv[1] + (uv[3] - uv[1]) * Math.min(1, scaleV);
      U.push(uv[0], uv[1], uv[2], uv[1], uv[2], vh, uv[0], vh);
      C.push(k0, k0, k0, k0, k0, k0, k1, k1, k1, k1, k1, k1);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const colTop = (i: number, z: number) => (z >= -1 && z <= 1 ? L.ground(i) : z === 2 ? L.frontH(i) : L.backH(i, z));
    const tileFor = (i: number, z: number, y: number, top: number, face: "top" | "side") => {
      const d = L.deco[((i % L.len) + L.len) % L.len];
      if (face === "top") return z < -1 ? T.back : z === 2 && d % 11 === 0 ? T.cobble : T.top;
      const depth = top - 1 - y;
      if (depth === 0) return T.side;
      if (depth < 3 + (d % 2)) return T.dirt;
      if (depth < 7 + (d % 3)) return (d + y * 7 + z * 13) % 23 === 0 ? T.ore : T.stone;
      return (d + y * 5) % 19 === 0 ? T.ore : T.deep;
    };
    for (let i = c * CHUNK; i < (c + 1) * CHUNK; i++) {
      for (const z of ROWS) {
        const top = colTop(i, z), z0 = z - 0.5, z1 = z + 0.5, x0 = i, x1 = i + 1;
        const bot = z < -2 ? Math.max(BOTTOM, top - 6) : BOTTOM;
        // top face
        const lum = z < -1 ? 0.88 - (-z - 2) * 0.03 : 1;
        quad(x0, top, z1, x1, top, z1, x1, top, z0, x0, top, z0, [0, 1, 0], tileFor(i, z, top - 1, top, "top"), lum, lum * (z < -1 ? 0.96 : 1));
        // front face (towards the camera): where the row in front is lower
        const front = z === 2 ? bot : z === 1 ? colTop(i, 2) : z < -1 ? colTop(i, z + 1) : colTop(i, z + 1);
        for (let y = Math.max(front, bot); y < top; y++) {
          const k = 0.86 * lum, ao = y === front && front > bot ? 0.62 : 1;
          quad(x0, y, z1, x1, y, z1, x1, y + 1, z1, x0, y + 1, z1, [0, 0, 1], tileFor(i, z, y, top, "side"), k * ao, k);
        }
        // side faces where the neighbour column is lower
        for (const sgn of [-1, 1]) {
          const nb = colTop(i + sgn, z), xs = sgn < 0 ? x0 : x1;
          for (let y = Math.max(nb, bot); y < top; y++) {
            const k = 0.72 * lum, ao = y === nb ? 0.66 : 1;
            if (sgn < 0) quad(xs, y, z0, xs, y, z1, xs, y + 1, z1, xs, y + 1, z0, [-1, 0, 0], tileFor(i, z, y, top, "side"), k * ao, k);
            else quad(xs, y, z1, xs, y, z0, xs, y + 1, z0, xs, y + 1, z1, [1, 0, 0], tileFor(i, z, y, top, "side"), k * ao, k);
          }
        }
      }
      // liquid in a pit, filling the path rows
      const lq = L.liquidAt(i);
      if (lq > -90) {
        const o = lp.length / 3, top = lq;
        lp.push(i, top, 2.5, i + 1, top, 2.5, i + 1, top, -1.5, i, top, -1.5, i, top, 2.5, i + 1, top, 2.5, i + 1, BOTTOM + 3, 2.5, i, BOTTOM + 3, 2.5);
        li.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 4, o + 6, o + 5, o + 4, o + 7, o + 6);
      }
    }
    // ledges in this chunk: floating plank / brick rows
    for (const l of L.ledges) {
      if (l.x1 <= c * CHUNK || l.x0 >= (c + 1) * CHUNK) continue;
      for (let i = Math.max(l.x0, c * CHUNK); i < Math.min(l.x1, (c + 1) * CHUNK); i++) {
        const y0 = l.y - 1, y1 = l.y, t = (L.deco[i] % 3 === 0) ? T.brick : T.plank, tt = T.top;
        quad(i, y1, 1.5, i + 1, y1, 1.5, i + 1, y1, -1.5, i, y1, -1.5, [0, 1, 0], tt, 1, 1);
        quad(i, y0, 1.5, i + 1, y0, 1.5, i + 1, y1, 1.5, i, y1, 1.5, [0, 0, 1], t, 0.86, 0.86);
        quad(i, y0, -1.5, i + 1, y0, -1.5, i + 1, y0, 1.5, i, y0, 1.5, [0, -1, 0], t, 0.5, 0.5);
        if (i === l.x0) quad(i, y0, -1.5, i, y0, 1.5, i, y1, 1.5, i, y1, -1.5, [-1, 0, 0], t, 0.72, 0.72);
        if (i === l.x1 - 1) quad(i + 1, y0, 1.5, i + 1, y0, -1.5, i + 1, y1, -1.5, i + 1, y1, 1.5, [1, 0, 0], t, 0.72, 0.72);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = this.shadows; m.matrixAutoUpdate = false;
    this.group.add(m); this.chunks.set(c, m);
    if (lp.length) {
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setIndex(li); lg.computeBoundingSphere();
      const lm = new THREE.Mesh(lg, this.liqMat); lm.renderOrder = 2; lm.matrixAutoUpdate = false; this.group.add(lm); this.liquids.set(c, lm);
    }
  }
  dispose() { this.clear(); this.mat.map?.dispose(); this.mat.dispose(); this.liqMat.dispose(); this.group.removeFromParent(); }
}
