// Boulevard Blitz's model kit: every car, boss, prop and pickup is built from clean rounded primitives with its colours
// painted into the vertices and merged into one geometry per model, so a whole street of traffic or a gang wave draws
// as a handful of instanced meshes. A part is painted a fixed colour or a channel ("tint"): the car's own body or trim
// colour (filled per instance), headlights, tail lights, the red and blue siren lamps (flashing), dark glass, chrome and
// glowing neon. The textures (soft glows, smoke puffs, sparks) are small canvases painted once.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type G = THREE.BufferGeometry;
/** paint channels: 0 fixed, 1 body, 2 trim, 3 headlight, 4 siren red, 5 siren blue, 6 tail light, 7 glass, 8 chrome, 9 neon (fixed colour, glowing), 10 dark rubber, 11 glowing trim colour (gang underglow) */
export const T = { fixed: 0, body: 1, trim: 2, head: 3, red: 4, blue: 5, tail: 6, glass: 7, chrome: 8, neon: 9, rubber: 10, glow: 11 } as const;
const col = new THREE.Color();

/** a part ready for merging: non-indexed, with normals, a vertex colour and a paint channel */
export function part(g: G, color: string, tint = 0, flat = false): G {
  const out = g.index ? g.toNonIndexed() : g;
  if (flat || !out.attributes.normal) out.computeVertexNormals();
  const n = out.attributes.position.count, c = new Float32Array(n * 3), t = new Float32Array(n);
  col.set(color);
  for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; t[i] = tint; }
  out.setAttribute("color", new THREE.BufferAttribute(c, 3));
  out.setAttribute("tint", new THREE.BufferAttribute(t, 1));
  for (const k of Object.keys(out.attributes)) if (!["position", "normal", "color", "tint"].includes(k)) out.deleteAttribute(k);
  if (g !== out) g.dispose();
  return out;
}
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
/** move / turn / scale a geometry in place */
export function at(g: G, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): G {
  q.setFromEuler(e.set(rx, ry, rz));
  m4.compose(v.set(x, y, z), q, s3.set(sx, sy, sz));
  g.applyMatrix4(m4);
  return g;
}
export function merge(parts: G[]): G {
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
/** mirror parts across x (left and right wheels, mirrors, lamps) */
export function mirrorX(parts: G[]): G[] {
  return parts.flatMap((p) => {
    const m = p.clone(); m.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    const pos = m.attributes.position as THREE.BufferAttribute, nor = m.attributes.normal as THREE.BufferAttribute;
    // flip the winding so the mirrored copy faces out
    for (const a of [pos, nor, m.attributes.color as THREE.BufferAttribute, m.attributes.tint as THREE.BufferAttribute]) {
      const arr = a.array as Float32Array, s = a.itemSize;
      for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = arr[(i + 1) * s + k]; arr[(i + 1) * s + k] = arr[(i + 2) * s + k]; arr[(i + 2) * s + k] = t; }
    }
    for (let i = 0; i < nor.count; i++) nor.setX(i, -nor.getX(i));
    return [p, m];
  });
}
export const rbox = (w: number, h: number, d: number, r = 0.12, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const sph = (r: number, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
export const cone = (r: number, h: number, seg = 12) => new THREE.ConeGeometry(r, h, seg);
export const torus = (r: number, t: number, rs = 8, ts = 18) => new THREE.TorusGeometry(r, t, rs, ts);
/** a wheel lying on its side (axle along x), tyre and hub */
export function wheel(r: number, w: number, hub = "#c8ccd4", low = false): G[] {
  const s = low ? 10 : 16;
  return [at(part(cyl(r, r, w, s), "#16181c", T.rubber), 0, 0, 0, 0, 0, Math.PI / 2), at(part(cyl(r * 0.62, r * 0.62, w + 0.04, s), hub, T.chrome), 0, 0, 0, 0, 0, Math.PI / 2)];
}

// ---------------------------------------------------------------- textures
function canvasTex(size: number, paint: (c: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  paint(cv.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let glow: THREE.Texture | null = null, puff: THREE.Texture | null = null, spark: THREE.Texture | null = null, ring: THREE.Texture | null = null;
export function glowTex() {
  return (glow ??= canvasTex(64, (c, s) => { const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.7)"); g.addColorStop(0.6, "rgba(255,255,255,.18)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, s, s); }));
}
export function puffTex() {
  return (puff ??= canvasTex(64, (c, s) => {
    for (let i = 0; i < 9; i++) { const x = s / 2 + Math.cos(i * 2.4) * s * 0.14, y = s / 2 + Math.sin(i * 2.4) * s * 0.14, r = s * (0.2 + (i % 3) * 0.06); const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, s, s); }
  }));
}
export function sparkTex() {
  return (spark ??= canvasTex(64, (c, s) => { c.translate(s / 2, s / 2); for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 4); const g = c.createLinearGradient(-s / 2, 0, s / 2, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-s / 2, -s * (k % 2 ? 0.02 : 0.045), s, s * (k % 2 ? 0.04 : 0.09)); } const r = c.createRadialGradient(0, 0, 0, 0, 0, s * 0.22); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = r; c.fillRect(-s / 2, -s / 2, s, s); }));
}
export function ringTex() {
  return (ring ??= canvasTex(128, (c, s) => { const g = c.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.72, "rgba(255,255,255,.15)"); g.addColorStop(0.9, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, s, s); }));
}
