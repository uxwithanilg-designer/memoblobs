// The model kit for Sinkhole Havoc (shared with Horde Breakers): every model is built here from faceted low-poly primitives (boxes, octagonal
// lathes, tapered cylinders, extruded wing plates, icosahedra) with colours painted into the vertices, merged into one
// geometry per model so whole squadrons and the scenery draw as a few instanced meshes. A vertex can be painted a
// fixed colour or "@a" / "@b": the plane's main and trim colours, filled per plane by the livery material (so one
// instanced mesh draws a whole sky of differently painted planes). The textures are small canvases painted once.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type G = THREE.BufferGeometry;
const col = new THREE.Color();

/** a geometry ready for merging: non-indexed, with normals, uvs, vertex colours and a livery channel */
export function paint(g: G, color: string, shade = 1): G {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.attributes.uv) out.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  out.computeVertexNormals();
  const n = out.attributes.position.count, c = new Float32Array(n * 3), p = new Float32Array(n);
  let ch = 0;
  // "@a" / "@b" / "@c": the instance's colours (body, trim, skin); "@w": a wall with windows and "@g": a glass curtain wall (both tinted by @a)
  // "!#rrggbb": a part that glows (lamps, neon, screens), brighter at night; "@e": glows in the instance's main colour
  if (color.startsWith("@")) { ch = ({ a: 1, b: 2, c: 3, w: 4, g: 5, e: 7 } as Record<string, number>)[color[1]] ?? 1; col.setRGB(1, 1, 1); } else if (color.startsWith("!")) { ch = 6; col.set(color.slice(1)); } else col.set(color);
  col.multiplyScalar(shade);
  for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; p[i] = ch; }
  out.setAttribute("color", new THREE.BufferAttribute(c, 3));
  out.setAttribute("paint", new THREE.BufferAttribute(p, 1));
  // limb: which limb a vertex belongs to (0 none, 1/2 legs, 3/4 arms) and the joint it swings about (y, x)
  out.setAttribute("limb", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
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
/** mark a part as a limb that swings about the joint at height y (and x, for arms raised sideways) */
export function limb(g: G, k: number, y: number, x = 0): G {
  const a = g.attributes.limb as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) a.setXYZ(i, k, y, x);
  return g;
}
export function merge(parts: G[]): G {
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  g.computeBoundingSphere();
  return g;
}
/** mirror a list of parts across x (left and right wings, struts, wheels) */
export function mirror(parts: G[]): G[] { return parts.flatMap((p) => { const m = p.clone(); m.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); flipWinding(m); return [p, m]; }); }
function flipWinding(g: G) {
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const arr = a.array as Float32Array, s = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = arr[(i + 1) * s + k]; arr[(i + 1) * s + k] = arr[(i + 2) * s + k]; arr[(i + 2) * s + k] = t; }
  }
  g.computeVertexNormals();
}
/** darken a geometry's colours toward its bottom (a baked shadow under wings and hulls) */
export function shadeY(g: G, y0: number, y1: number, k = 0.6): G {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))), f = k + (1 - k) * t;
    c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
  }
  return g;
}

// ---------------------------------------------------------------- primitives (each returns a painted geometry)
export const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => at(paint(new THREE.BoxGeometry(w, h, d), c), x, y, z, rx, ry, rz);
export const cyl = (rt: number, rb: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) =>
  at(paint(new THREE.CylinderGeometry(rt, rb, h, seg, 1), c), x, y, z, rx, ry, rz);
export const cone = (r: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) =>
  at(paint(new THREE.ConeGeometry(r, h, seg, 1), c), x, y, z, rx, ry, rz);
export const sph = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 8) =>
  at(paint(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6))), c), x, y, z, 0, 0, 0, sx, sy, sz);
export const ico = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 0) =>
  at(paint(new THREE.IcosahedronGeometry(r, detail), c), x, y, z, 0, 0, 0, sx, sy, sz);
export const tor = (r: number, t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 16) =>
  at(paint(new THREE.TorusGeometry(r, t, 5, seg), c), x, y, z, rx, ry, rz);
/** a body of revolution along z (nose toward +z): profile [radius, z] from tail to nose */
export function hull(profile: [number, number][], c: string, x = 0, y = 0, z = 0, seg = 8, sy = 1): G {
  const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(0.001, r), h)), seg);
  g.rotateX(Math.PI / 2);
  // lathe winds around +y; after the turn the nose points to +z: put a flat top up
  g.rotateZ(Math.PI / seg);
  return at(paint(g, c), x, y, z, 0, 0, 0, 1, sy, 1);
}
/** a flat shape (a wing, a fin) from an outline (x right, z forward, in metres), `t` thick, faceted edge */
export function plate(pts: [number, number][], t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): G {
  const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: t * 0.4, bevelSize: t * 0.4, bevelSegments: 1, steps: 1, curveSegments: 3 });
  g.translate(0, 0, -t / 2);
  // the outline's y becomes +z (forward), its thickness becomes y
  g.rotateX(Math.PI / 2);
  return at(paint(g, c), x, y, z, rx, ry, rz);
}
/** a wing: span from x0 to x1 (x1 > x0), chord at root and tip, rounded tip, swept back by `sweep` metres */
export function wing(x0: number, x1: number, root: number, tip: number, sweep: number, t: number, c: string, y = 0, z = 0, dihedral = 0): G {
  const pts: [number, number][] = [[x0, root / 2], [x1 - tip * 0.2, root / 2 - sweep], [x1, root / 2 - sweep - tip * 0.25], [x1, root / 2 - sweep - tip * 0.75], [x1 - tip * 0.2, root / 2 - sweep - tip], [x0, -root / 2]];
  return plate(pts, t, c, 0, y, z, 0, 0, dihedral);
}
export function rnd(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

// ---------------------------------------------------------------- the livery material (main + trim colour per instance)
/** a flat-shaded material whose "@a" / "@b" vertices take each instance's colours (attributes iA / iB) */
export function liveryMat(opts: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.1, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float paint;\n#ifdef USE_INSTANCING\nattribute vec3 iA;\nattribute vec3 iB;\n#endif")
      .replace("#include <color_vertex>", "#include <color_vertex>\n#ifdef USE_INSTANCING\n  vColor.rgb *= paint < 0.5 ? vec3(1.0) : (paint < 1.5 ? iA : iB);\n#endif");
  };
  m.customProgramCacheKey = () => "livery";
  return m;
}
/** bake a livery into a (non-instanced) geometry's colours: the player's own plane */
export function bakeLivery(g: G, a: string, b: string): G {
  const c = g.attributes.color, p = g.attributes.paint, A = new THREE.Color(a), B = new THREE.Color(b);
  for (let i = 0; i < c.count; i++) { const k = p.getX(i); if (k < 0.5) continue; const L = k < 1.5 ? A : B; c.setXYZ(i, c.getX(i) * L.r, c.getY(i) * L.g, c.getZ(i) * L.b); }
  c.needsUpdate = true;
  return g;
}

// ---------------------------------------------------------------- textures (painted once)
function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; }
function tex(c: HTMLCanvasElement, srgb = false) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** a soft round puff (smoke, dust, steam) */
export function puffTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c);
}
/** a soft round glow: flashes, fire, muzzle flare */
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
  x.fillStyle = "rgba(255,255,255,.9)"; x.beginPath(); x.moveTo(32, 2); x.lineTo(35, 29); x.lineTo(62, 32); x.lineTo(35, 35); x.lineTo(32, 62); x.lineTo(29, 35); x.lineTo(2, 32); x.lineTo(29, 29); x.fill();
  return tex(c);
}
/** a falling petal / leaf shape */
export function petalTex() {
  const [c, x] = canvas(32, 32);
  x.fillStyle = "#fff"; x.beginPath(); x.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2); x.fill();
  return tex(c);
}
