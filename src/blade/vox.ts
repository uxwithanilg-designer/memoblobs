// Stickman Cube Hunter's voxel modelling kit (grown from Last Block Standing's). Every hero, zombie, prop, wall, landmark and skyline in the game is built
// here from boxes: each box gets its faces shaded the way light falls on a block (bright top, two side tones, a dark
// underside) and a soft darkening toward the bottom of every side (cheap ambient occlusion), so the models read as
// solid, deep pixel sculptures without any textures. Geometry is merged per model, with vertex colours, and drawn
// with one material — one draw call per model kind (most are instanced).
// extrudes a pixel-art picture into voxels (signs, logos, flags).
import * as THREE from "three";

const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();

export interface BoxOpt {
  /** darken the bottom of the sides by this much (0..1) */
  ao?: number;
  /** a different colour for the top face */
  top?: string;
  /** faces to leave out: "px nx py ny pz nz" letters */
  skip?: string;
  /** brightness of the whole box (1 = as given) */
  lum?: number;
  /** how much the box glows by itself (0 = lit like everything else) */
  glow?: number;
}

/** face table: normal, the four corners as unit-box coordinates (counter-clockwise from outside) */
const FACES: { key: string; n: [number, number, number]; v: [number, number, number][]; tone: number }[] = [
  { key: "px", n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], tone: 0.86 },
  { key: "nx", n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], tone: 0.86 },
  { key: "py", n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], tone: 1.06 },
  { key: "ny", n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], tone: 0.55 },
  { key: "pz", n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tone: 0.94 },
  { key: "nz", n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], tone: 0.78 },
];

export class Vox {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private e: number[] = [];
  /** a transform for the boxes that follow (null = none) */
  m: THREE.Matrix4 | null = null;

  /** an axis-aligned box from (x0, y0, z0) to (x1, y1, z1) */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: string, o: BoxOpt = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    if (z1 < z0) [z0, z1] = [z1, z0];
    const ao = o.ao ?? 0.2, lum = o.lum ?? 1, glow = o.glow ?? 0;
    const base = _c.set(color); const br = base.r, bg = base.g, bb = base.b;
    let tr = br, tg = bg, tb = bb;
    if (o.top) { _c.set(o.top); tr = _c.r; tg = _c.g; tb = _c.b; }
    if (this.m) _nm.getNormalMatrix(this.m);
    for (const f of FACES) {
      if (o.skip && o.skip.includes(f.key)) continue;
      const isTop = f.key === "py";
      const r0 = isTop ? tr : br, g0 = isTop ? tg : bg, b0 = isTop ? tb : bb;
      const corners = f.v;
      const quad = [0, 1, 2, 0, 2, 3];
      _n.set(f.n[0], f.n[1], f.n[2]);
      if (this.m) _n.applyMatrix3(_nm).normalize();
      for (const qi of quad) {
        const v = corners[qi];
        _v.set(x0 + (x1 - x0) * v[0], y0 + (y1 - y0) * v[1], z0 + (z1 - z0) * v[2]);
        if (this.m) _v.applyMatrix4(this.m);
        this.p.push(_v.x, _v.y, _v.z);
        this.n.push(_n.x, _n.y, _n.z);
        // sides darken toward their foot (a block sitting on something), tops stay even
        const k = f.tone * lum * (f.n[1] === 0 && v[1] === 0 ? 1 - ao : 1);
        this.c.push(r0 * k, g0 * k, b0 * k);
        this.e.push(glow);
      }
    }
    return this;
  }
  /** a box by centre and size */
  cube(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, color: string, o: BoxOpt = {}) {
    return this.box(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, color, o);
  }
  /** run `fn` with boxes rotated about the Y (then X, then Z) axis through (px, py, pz) */
  rotated(px: number, py: number, pz: number, ry: number, rx: number, rz: number, fn: () => void) {
    const prev = this.m;
    const m = new THREE.Matrix4().makeTranslation(px, py, pz)
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")))
      .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
    this.m = prev ? prev.clone().multiply(m) : m;
    fn();
    this.m = prev;
    return this;
  }
  get empty() { return this.p.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("emit", new THREE.Float32BufferAttribute(this.e, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** a vertex-coloured material where boxes made with `glow` shine by themselves */
export function voxMaterial(opts: THREE.MeshLambertMaterialParameters = {}, key = "hunt-vox") {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float emit; varying float vEmit;").replace("#include <begin_vertex>", "#include <begin_vertex>\n  vEmit = emit;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vEmit;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vEmit * 1.4;");
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/**
 * a terraced landform from a height grid: `h(i, j)` in cells (0 = nothing), cell size `s`, coloured by `color(i, j, y)`
 * per layer; only faces that can be seen are made. Centred on x and z.
 */
export function columns(w: number, d: number, s: number, h: (i: number, j: number) => number, color: (i: number, j: number, y: number, top: boolean) => string, layer = 1) {
  const v = new Vox();
  const H = (i: number, j: number) => (i < 0 || j < 0 || i >= w || j >= d ? 0 : Math.max(0, Math.round(h(i, j))));
  const ox = -(w * s) / 2, oz = -(d * s) / 2;
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
    const hh = H(i, j);
    if (!hh) continue;
    // stack in layers of `layer` cells so each band can have its own colour (strata)
    for (let y = 0; y < hh; y += layer) {
      const y1 = Math.min(hh, y + layer), top = y1 === hh;
      let skip = top ? "ny" : "ny py";
      if (H(i + 1, j) >= y1) skip += " px";
      if (H(i - 1, j) >= y1) skip += " nx";
      if (H(i, j + 1) >= y1) skip += " pz";
      if (H(i, j - 1) >= y1) skip += " nz";
      if (skip.split(" ").length >= 6) continue;
      v.box(ox + i * s, y * s, oz + j * s, ox + (i + 1) * s, y1 * s, oz + (j + 1) * s, color(i, j, y, top), { skip, ao: top ? 0.08 : 0.12 });
    }
  }
  return v.geometry();
}

/** a pixel picture ("." is empty) extruded `depth` pixels deep, `px` metres per pixel, centred, facing +z */
export function sprite(rows: string[], pal: Record<string, string>, depth: number, px: number, v = new Vox(), at: [number, number, number] = [0, 0, 0]) {
  const H = rows.length, W = rows[0].length;
  const filled = (x: number, y: number) => y >= 0 && y < H && x >= 0 && x < W && rows[y][x] !== ".";
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = rows[y][x];
    if (ch === ".") continue;
    let skip = "";
    if (filled(x + 1, y)) skip += " px";
    if (filled(x - 1, y)) skip += " nx";
    if (filled(x, y - 1)) skip += " py";
    if (filled(x, y + 1)) skip += " ny";
    const X0 = at[0] + (x - W / 2) * px, Y1 = at[1] + (H - y) * px, Z = at[2];
    v.box(X0, Y1 - px, Z - (depth * px) / 2, X0 + px, Y1, Z + (depth * px) / 2, pal[ch], { skip, ao: 0 });
  }
  return v;
}

/** merge several vertex-coloured geometries into one */
export function merge(geos: THREE.BufferGeometry[]) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    P.set(g.attributes.position.array as Float32Array, o * 3);
    N.set(g.attributes.normal.array as Float32Array, o * 3);
    C.set(g.attributes.color.array as Float32Array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(P, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  out.setAttribute("color", new THREE.BufferAttribute(C, 3));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
