// The model kit for Jetstorm Squadron: every model in the game is built here from smooth primitives (rounded boxes,
// capsules, lathed fuselages, extruded wings, tori, displaced spheres) with colours painted into the vertices, merged
// into one geometry per model so whole squadrons, fleets and the scenery draw as a few instanced meshes. The textures
// are small canvases painted once: panel lines, rock strata, the ground, a soft puff, a spark.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type G = THREE.BufferGeometry;
const col = new THREE.Color();

/** a geometry ready for merging: non-indexed, with normals, uvs and vertex colours of one colour */
export function paint(g: G, color: string | number, shade = 1): G {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.attributes.uv) out.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  if (!out.attributes.normal) out.computeVertexNormals();
  col.set(color as THREE.ColorRepresentation).multiplyScalar(shade);
  const n = out.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  out.setAttribute("color", new THREE.BufferAttribute(c, 3));
  if (g !== out) g.dispose();
  return out;
}
/** shade the bottom of a geometry darker (a baked ambient-occlusion look) */
export function shadeY(g: G, y0: number, y1: number, k = 0.55): G {
  const p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))), f = k + (1 - k) * t;
    c.setXYZ(i, c.getX(i) * f, c.getY(i) * f, c.getZ(i) * f);
  }
  return g;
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
  g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------- primitives (each returns a painted geometry)
export const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, ry = 0) => at(paint(boxUV(w, h, d), c), x, y, z, 0, ry);
export const rbox = (w: number, h: number, d: number, r: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  at(paint(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), c), x, y, z, rx, ry, rz);
export const cyl = (rt: number, rb: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 16) =>
  at(paint(new THREE.CylinderGeometry(rt, rb, h, seg, 1), c), x, y, z, rx, ry, rz);
export const sph = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14) =>
  at(paint(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), c), x, y, z, 0, 0, 0, sx, sy, sz);
export const cap = (r: number, len: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  at(paint(new THREE.CapsuleGeometry(r, len, 4, 12), c), x, y, z, rx, ry, rz);
export const tor = (r: number, t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2) =>
  at(paint(new THREE.TorusGeometry(r, t, 8, 20, arc), c), x, y, z, rx, ry, rz);
export const cone = (r: number, h: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 14) =>
  at(paint(new THREE.ConeGeometry(r, h, seg, 1), c), x, y, z, rx, ry, rz);
export function lathe(profile: [number, number][], c: string, x = 0, y = 0, z = 0, seg = 18): G {
  return at(paint(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg), c), x, y, z);
}
/** a box whose uvs are in metres (so tiled textures keep their size on every face) */
export function boxUV(w: number, h: number, d: number): G {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const [a, b] = ax > 0.5 ? [d, h] : ay > 0.5 ? [w, d] : [w, h];
    uv.setXY(i, uv.getX(i) * a * 0.5, uv.getY(i) * b * 0.5);
  }
  return g;
}
/** a lumpy rock: a sphere pushed about by smooth noise, flattened at the base */
export function rock(r: number, c: string, c2: string, seed: number, sy = 0.8, detail = 2): G {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  const R = rnd(seed);
  const ph = [R() * 6, R() * 6, R() * 6, R() * 6];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.18 * Math.sin(x * 2.1 / r + ph[0]) * Math.cos(z * 1.7 / r + ph[1]) + 0.1 * Math.sin(y * 3.3 / r + ph[2]) + 0.06 * Math.sin((x + z) * 5.1 / r + ph[3]);
    x *= k; z *= k; y *= k * sy;
    if (y < -r * 0.25) y = -r * 0.25 + (y + r * 0.25) * 0.15;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const out = paint(g, c);
  // the lower part takes the second colour, banded like strata
  const pp = out.attributes.position, cc = out.attributes.color, a = new THREE.Color(c), b = new THREE.Color(c2), t = new THREE.Color();
  for (let i = 0; i < pp.count; i++) {
    const y = pp.getY(i) / (r * sy);
    const band = 0.5 + 0.5 * Math.sin(y * 9 + ph[0]);
    t.copy(a).lerp(b, Math.min(1, Math.max(0, 0.55 - y * 0.6 + band * 0.25)));
    cc.setXYZ(i, t.r, t.g, t.b);
  }
  return out;
}
export function rnd(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

// ---------------------------------------------------------------- textures (painted once)
function canvas(w: number, h: number) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!] as const; }
function tex(c: HTMLCanvasElement, rep = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
/** warm deck planks, 1 m wide tile, with grain, gaps and nail heads */
export function planksTex() {
  const [c, x] = canvas(256, 256), R = rnd(77);
  for (let i = 0; i < 4; i++) {
    const y = i * 64, l = 0.82 + R() * 0.3;
    x.fillStyle = `rgb(${Math.round(196 * l)},${Math.round(120 * l)},${Math.round(70 * l)})`; x.fillRect(0, y, 256, 64);
    for (let k = 0; k < 26; k++) { x.strokeStyle = `rgba(90,45,20,${0.08 + R() * 0.12})`; x.lineWidth = 1 + R() * 2; x.beginPath(); const yy = y + R() * 64; x.moveTo(0, yy); x.bezierCurveTo(80, yy + R() * 8 - 4, 170, yy + R() * 8 - 4, 256, yy + R() * 6 - 3); x.stroke(); }
    x.fillStyle = "rgba(40,20,10,.55)"; x.fillRect(0, y, 256, 3);
    const seam = 40 + R() * 170; x.fillRect(seam, y, 3, 64);
    x.fillStyle = "rgba(60,40,30,.8)"; for (const nx of [seam - 10, seam + 12]) for (const ny of [y + 14, y + 50]) { x.beginPath(); x.arc(nx, ny, 3, 0, 7); x.fill(); }
    x.fillStyle = "rgba(255,220,170,.12)"; x.fillRect(0, y + 4, 256, 6);
  }
  return tex(c);
}
/** the iron roof grate: a diamond lattice over a dark hold, with straw showing through */
export function grateTex() {
  const [c, x] = canvas(256, 256), R = rnd(11);
  x.fillStyle = "#3A2A1C"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(${200 + R() * 40},${160 + R() * 40},${70 + R() * 30},${0.35 + R() * 0.4})`; x.lineWidth = 1.5; x.beginPath(); const a = R() * 256, b = R() * 256, an = R() * 3; x.moveTo(a, b); x.lineTo(a + Math.cos(an) * 18, b + Math.sin(an) * 18); x.stroke(); }
  x.lineWidth = 9; x.strokeStyle = "#B8B4AC";
  for (let k = -256; k < 512; k += 42) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 256, 256); x.stroke(); x.beginPath(); x.moveTo(k + 256, 0); x.lineTo(k, 256); x.stroke(); }
  x.lineWidth = 3; x.strokeStyle = "rgba(255,255,255,.45)";
  for (let k = -256; k < 512; k += 42) { x.beginPath(); x.moveTo(k - 3, 0); x.lineTo(k + 253, 256); x.stroke(); }
  x.lineWidth = 3; x.strokeStyle = "rgba(30,24,20,.5)";
  for (let k = -256; k < 512; k += 42) { x.beginPath(); x.moveTo(k + 259, 0); x.lineTo(k + 3, 256); x.stroke(); }
  return tex(c);
}
/** a soft grain for painted wood and metal (grey, multiplies the vertex colours) */
export function grainTex() {
  const [c, x] = canvas(128, 128), R = rnd(5);
  x.fillStyle = "#E8E8E8"; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const g = 190 + R() * 60; x.fillStyle = `rgba(${g},${g},${g},.5)`; x.fillRect(R() * 128, R() * 128, 1 + R() * 3, 1); }
  for (let i = 0; i < 18; i++) { x.strokeStyle = `rgba(150,150,150,${0.1 + R() * 0.15})`; x.beginPath(); const y = R() * 128; x.moveTo(0, y); x.lineTo(128, y + R() * 6 - 3); x.stroke(); }
  return tex(c, true, true);
}
/** rock strata: soft horizontal bands with cracks (grey, multiplies the vertex colours) */
export function strataTex() {
  const [c, x] = canvas(64, 256), R = rnd(9);
  for (let y = 0; y < 256; y += 2) { const g = 200 + Math.sin(y * 0.11) * 22 + Math.sin(y * 0.37) * 12 + R() * 10; x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(0, y, 64, 2); }
  for (let i = 0; i < 40; i++) { x.strokeStyle = "rgba(90,90,90,.3)"; x.beginPath(); let px = R() * 64, py = R() * 256; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += R() * 10 - 5; py += R() * 14; x.lineTo(px, py); } x.stroke(); }
  return tex(c);
}
/** the ground: speckles, pebbles and tufts (grey-white, tinted by the material colour) */
export function groundTex() {
  const [c, x] = canvas(256, 256), R = rnd(3);
  x.fillStyle = "#E4E4E4"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) { const g = 170 + R() * 80; x.fillStyle = `rgba(${g},${g},${g},.6)`; const s = 1 + R() * 3; x.fillRect(R() * 256, R() * 256, s, s); }
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(120,120,120,${0.2 + R() * 0.2})`; x.beginPath(); x.ellipse(R() * 256, R() * 256, 2 + R() * 5, 1 + R() * 3, R() * 3, 0, 7); x.fill(); }
  for (let i = 0; i < 9; i++) { x.fillStyle = "rgba(255,255,255,.12)"; x.beginPath(); x.ellipse(R() * 256, R() * 256, 20 + R() * 40, 8 + R() * 20, R() * 3, 0, 7); x.fill(); }
  return tex(c);
}
/** a soft round puff (smoke, dust, steam, clouds) with alpha */
export function puffTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c, false, false);
}
/** a lumpy cumulus puff: soft overlapping lobes, lit on top and greyer underneath */
export function cloudTex() {
  const [c, x] = canvas(128, 128);
  const lobes = [[64, 70, 40], [40, 76, 28], [88, 76, 30], [54, 52, 30], [78, 50, 26], [64, 86, 34], [26, 84, 18], [104, 84, 18]];
  for (const [cx, cy, r] of lobes) {
    const g = x.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    g.addColorStop(0, "rgba(255,255,255,.5)"); g.addColorStop(0.6, "rgba(255,255,255,.3)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  // shade the underside
  x.globalCompositeOperation = "source-atop";
  const s = x.createLinearGradient(0, 40, 0, 120); s.addColorStop(0, "rgba(255,255,255,0)"); s.addColorStop(1, "rgba(120,130,150,.55)");
  x.fillStyle = s; x.fillRect(0, 0, 128, 128);
  return tex(c, false, false);
}
/** a soft round glow: flashes, fire, muzzle flare */
export function glowTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.22, "rgba(255,255,255,.75)"); g.addColorStop(0.55, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return tex(c, false, false);
}
/** a bright star / sparkle with alpha */
export function sparkTex() {
  const [c, x] = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = "rgba(255,255,255,.9)"; x.fillRect(30, 4, 4, 56); x.fillRect(4, 30, 56, 4);
  return tex(c, false, false);
}
/** hazard stripes (yellow and black), for barriers */
export function stripesTex() {
  const [c, x] = canvas(128, 32);
  x.fillStyle = "#F2C230"; x.fillRect(0, 0, 128, 32);
  x.fillStyle = "#1E1E22";
  for (let k = -32; k < 160; k += 32) { x.beginPath(); x.moveTo(k, 32); x.lineTo(k + 16, 32); x.lineTo(k + 32, 0); x.lineTo(k + 16, 0); x.fill(); }
  x.fillStyle = "rgba(255,255,255,.25)"; x.fillRect(0, 3, 128, 3);
  return tex(c);
}

/** map a material's texture by world position (top faces by x/z, sides by z/y or x/y), so scaled instances keep
 *  their planks and grain the same size everywhere */
export function worldUV<M extends THREE.Material>(mat: M, scale: number): M {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_MAP
  #ifdef USE_INSTANCING
    vec4 wuvP = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
    vec3 wuvN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  #else
    vec4 wuvP = modelMatrix * vec4(transformed, 1.0);
    vec3 wuvN = normalize(mat3(modelMatrix) * objectNormal);
  #endif
  vec3 wuvA = abs(wuvN);
  vMapUv = (wuvA.y > 0.6 ? wuvP.xz : (wuvA.x > wuvA.z ? wuvP.zy : wuvP.xy)) * ${scale.toFixed(4)};
#endif`);
  };
  mat.customProgramCacheKey = () => `wuv${scale}`;
  return mat;
}
/** turn a geometry's faces inside out (for walls seen from within, like a tunnel) */
export function flip(g: G): G {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
  for (const a of [p, n, u, c]) {
    if (!a) continue;
    const arr = a.array as Float32Array, s = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = arr[(i + 1) * s + k]; arr[(i + 1) * s + k] = arr[(i + 2) * s + k]; arr[(i + 2) * s + k] = t; }
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** a flat shape (a wing, a fin) from a 2-D outline (x, z in metres), extruded `t` thick along y, bevelled */
export function plate(pts: [number, number][], t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): G {
  const sh = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: t * 0.35, bevelSize: t * 0.35, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -t / 2);
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return at(paint(g, c), x, y, z, rx, ry, rz);
}
/** aircraft panel lines (grey, multiplies the vertex colours) */
export function panelTex() {
  const [c, x] = canvas(256, 256), R = rnd(21);
  x.fillStyle = "#EDEDED"; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = "rgba(90,90,100,.45)"; x.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) { const y = R() * 256; x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); }
  for (let i = 0; i < 14; i++) { const X = R() * 256, y0 = R() * 256; x.beginPath(); x.moveTo(X, y0); x.lineTo(X, y0 + 30 + R() * 90); x.stroke(); }
  x.fillStyle = "rgba(80,80,90,.45)"; for (let i = 0; i < 70; i++) { x.beginPath(); x.arc(R() * 256, R() * 256, 0.9, 0, 7); x.fill(); }
  for (let i = 0; i < 300; i++) { const g = 200 + R() * 50; x.fillStyle = `rgba(${g},${g},${g},.35)`; x.fillRect(R() * 256, R() * 256, 2, 1); }
  return tex(c);
}
