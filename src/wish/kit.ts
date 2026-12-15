// Wishwater Isles' model kit: every model in the game is built here from soft rounded primitives (rounded boxes,
// capsules, smooth spheres, lathes, tori, extruded plates) with colours painted into the vertices and merged into one
// geometry per model, so a whole village, a raccoon gang or a palm grove draws as a few instanced meshes. A vertex can be
// painted a fixed colour or "@a" / "@b" / "@c": the instance's own colours (a villager's body, shirt and hat; a hut's walls,
// roof and trim), filled per instance by the material. "!#rrggbb" parts glow (lamps, crystals, lava, neon) and "@e" glows
// in the instance's main colour. Limbs are tagged so the material can swing arms and legs of walking characters. The
// textures (puffs, glows, sparkles, petals, stars) are small canvases painted once.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type G = THREE.BufferGeometry;
const col = new THREE.Color();
const CH: Record<string, number> = { a: 1, b: 2, c: 3, e: 7 };

/** a geometry ready for merging: non-indexed, with smooth (or flat) normals, uvs, vertex colours and a paint channel */
export function paint(g: G, color: string, shade = 1, flat = false): G {
  if (!flat) g.computeVertexNormals();
  const out = g.index ? g.toNonIndexed() : g;
  if (flat) out.computeVertexNormals();
  if (!out.attributes.uv) out.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  if (!out.attributes.normal) out.computeVertexNormals();
  const n = out.attributes.position.count, c = new Float32Array(n * 3), p = new Float32Array(n);
  let ch = 0;
  if (color.startsWith("@")) { ch = CH[color[1]] ?? 1; col.setRGB(1, 1, 1); } else if (color.startsWith("!")) { ch = 6; col.set(color.slice(1)); } else col.set(color);
  col.multiplyScalar(shade);
  for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; p[i] = ch; }
  out.setAttribute("color", new THREE.BufferAttribute(c, 3));
  out.setAttribute("paint", new THREE.BufferAttribute(p, 1));
  // limb: which limb a vertex belongs to (0 none, 1/2 legs, 3/4 arms, 5 tail, 6 head) and the joint it swings about (y, x)
  out.setAttribute("limb", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  for (const k of Object.keys(out.attributes)) if (!["position", "normal", "uv", "color", "paint", "limb"].includes(k)) out.deleteAttribute(k);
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
/** mark parts as a limb that swings about the joint at height y (and x, for arms raised sideways) */
export function limb(parts: G | G[], k: number, y: number, x = 0): G[] {
  const list = Array.isArray(parts) ? parts : [parts];
  for (const g of list) { const a = g.attributes.limb as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setXYZ(i, k, y, x); }
  return list;
}
export function merge(parts: G[]): G {
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
/** mirror a list of parts across x (left and right arms, ears, wheels); limb ids 1<->2 and 3<->4 swap sides */
export function mirror(parts: G[]): G[] {
  return parts.flatMap((p) => {
    const m = p.clone(); m.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); flipWinding(m);
    const a = m.attributes.limb as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { const k = a.getX(i); if (k === 1 || k === 3) a.setX(i, k + 1); else if (k === 2 || k === 4) a.setX(i, k - 1); a.setZ(i, -a.getZ(i)); }
    return [p, m];
  });
}
function flipWinding(g: G) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const arr = a.array as Float32Array, s = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = arr[(i + 1) * s + k]; arr[(i + 1) * s + k] = arr[(i + 2) * s + k]; arr[(i + 2) * s + k] = t; }
  }
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setX(i, -n.getX(i));
}
/** darken a geometry's colours toward its bottom (a baked contact shadow / ambient occlusion) */
export function shadeY(g: G, y0: number, y1: number, k = 0.6): G {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))), f = k + (1 - k) * t;
    c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
  }
  return g;
}
/** wobble the vertices a little (organic rocks, bushes, clouds) */
export function jitter(g: G, amt: number, seed = 1): G {
  const R = rnd(seed), p = g.attributes.position, map = new Map<string, [number, number, number]>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let d = map.get(key); if (!d) { d = [(R() - 0.5) * amt, (R() - 0.5) * amt, (R() - 0.5) * amt]; map.set(key, d); }
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  return g;
}

// ---------------------------------------------------------------- primitives (each returns a painted geometry)
export const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => at(paint(new THREE.BoxGeometry(w, h, d), c, 1, true), x, y, z, rx, ry, rz);
/** a soft rounded box: the house style for walls, crates, bodies */
export const rbox = (w: number, h: number, d: number, r: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 2) =>
  at(paint(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), c), x, y, z, rx, ry, rz);
export const cyl = (rt: number, rb: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 12) =>
  at(paint(new THREE.CylinderGeometry(rt, rb, h, seg, 1), c), x, y, z, rx, ry, rz);
export const cone = (r: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 12) =>
  at(paint(new THREE.ConeGeometry(r, h, seg, 1), c), x, y, z, rx, ry, rz);
export const sph = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) =>
  at(paint(new THREE.SphereGeometry(r, seg, Math.max(5, Math.round(seg * 0.7))), c), x, y, z, 0, 0, 0, sx, sy, sz);
export const hemi = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) =>
  at(paint(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.4)), 0, Math.PI * 2, 0, Math.PI / 2), c), x, y, z, 0, 0, 0, sx, sy, sz);
export const cap = (r: number, len: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 10) =>
  at(paint(new THREE.CapsuleGeometry(r, len, 4, seg), c), x, y, z, rx, ry, rz);
export const ico = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 0) =>
  at(paint(new THREE.IcosahedronGeometry(r, detail), c, 1, true), x, y, z, 0, 0, 0, sx, sy, sz);
export const dode = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) =>
  at(paint(new THREE.DodecahedronGeometry(r, 0), c, 1, true), x, y, z, 0, 0, 0, sx, sy, sz);
export const tor = (r: number, t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 20, tube = 8) =>
  at(paint(new THREE.TorusGeometry(r, t, tube, seg), c), x, y, z, rx, ry, rz);
/** a body of revolution around y: profile [radius, y] from bottom to top */
export function lathe(profile: [number, number][], c: string, x = 0, y = 0, z = 0, seg = 14, sx = 1, sz = sx): G {
  const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(0.001, r), h)), seg);
  return at(paint(g, c), x, y, z, 0, 0, 0, sx, 1, sz);
}
/** a flat shape from an outline (x right, y up), `t` thick along z, bevelled */
export function plate(pts: [number, number][], t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): G {
  const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: t * 0.35, bevelSize: t * 0.35, bevelSegments: 2, steps: 1, curveSegments: 6 });
  g.translate(0, 0, -t / 2);
  return at(paint(g, c), x, y, z, rx, ry, rz);
}
/** a star shape (badges, starfish, sparkles) */
export function star(r: number, t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, points = 5, inner = 0.45): G {
  const pts: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) { const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, rr = i % 2 === 0 ? r : r * inner; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  return plate(pts, t, c, x, y, z, rx, ry, rz);
}
/** a heart shape */
export function heart(r: number, t: number, c: string, x = 0, y = 0, z = 0, ry = 0): G {
  const sh = new THREE.Shape();
  sh.moveTo(0, -r); sh.bezierCurveTo(-r * 0.2, -r * 0.6, -r * 1.1, -r * 0.2, -r * 1.05, r * 0.35); sh.bezierCurveTo(-r, r * 0.95, -r * 0.25, r * 1.05, 0, r * 0.55);
  sh.bezierCurveTo(r * 0.25, r * 1.05, r, r * 0.95, r * 1.05, r * 0.35); sh.bezierCurveTo(r * 1.1, -r * 0.2, r * 0.2, -r * 0.6, 0, -r);
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: t * 0.4, bevelSize: t * 0.35, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -t / 2);
  return at(paint(g, c), x, y, z, 0, ry, 0);
}
export function rnd(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

// ---------------------------------------------------------------- textures (painted once)
function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; }
function tex(c: HTMLCanvasElement, srgb = false) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** a soft round puff (smoke, dust, steam, clouds of gloom) */
export function puffTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c);
}
/** a soft round glow: flashes, muzzle flare, magic */
export function glowTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.22, "rgba(255,255,255,.75)"); g.addColorStop(0.55, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c);
}
/** a bright four-point sparkle */
export function sparkTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = "rgba(255,255,255,.95)"; x.beginPath(); x.moveTo(32, 2); x.lineTo(35, 29); x.lineTo(62, 32); x.lineTo(35, 35); x.lineTo(32, 62); x.lineTo(29, 35); x.lineTo(2, 32); x.lineTo(29, 29); x.fill();
  return tex(c);
}
/** a falling petal / leaf / confetti shape */
export function petalTex() {
  const [c, x] = canvas(32, 32);
  x.fillStyle = "#fff"; x.beginPath(); x.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2); x.fill();
  return tex(c);
}
/** a soft ring (shockwaves, ripples) */
export function ringTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 18, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.55, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c);
}
