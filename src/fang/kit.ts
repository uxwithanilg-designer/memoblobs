// Sunfang Run: the shared 3D kit — coloured low-poly pieces (boxes, cylinders, blobs, cones, extruded profiles) that
// merge into one mesh per material, and the textures painted in code: the path's stone for every world (sandstone
// slabs, mossy jade blocks, cracked ice, obsidian with glowing cracks, ghost-rune slate, crystal veins, granite,
// lacquered planks, coral marble, gold), rope-bridge planks, water, lava, the sea of clouds and everything else that
// lies far below, the sky's gradient, glows, smoke, sparks and rings.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Below, PathKind, WorldDef } from "./data";

const tmpC = new THREE.Color();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();

/** give a geometry one flat colour (as vertex colours), non-indexed, without uvs (so everything merges) */
export function paint(g: THREE.BufferGeometry, color: string | THREE.Color, keepUv = false): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  if (!keepUv) ng.deleteAttribute("uv");
  const c = typeof color === "string" ? tmpC.set(color) : color, n = ng.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  ng.setAttribute("color", new THREE.BufferAttribute(a, 3));
  if (!ng.attributes.normal) ng.computeVertexNormals();
  return ng;
}
/** move / turn / scale a geometry in place */
export function place(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  E.set(rx, ry, rz); Q.setFromEuler(E); S.set(sx, sy, sz); V.set(x, y, z); M.compose(V, Q, S); g.applyMatrix4(M); return g;
}
export const box = (w: number, h: number, d: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(paint(new THREE.BoxGeometry(w, h, d), c), x, y, z, rx, ry, rz);
export const cyl = (rt: number, rb: number, h: number, seg: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(paint(new THREE.CylinderGeometry(rt, rb, h, seg), c), x, y, z, rx, ry, rz);
export const blob = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, detail = 1) => place(paint(new THREE.IcosahedronGeometry(r, detail), c), x, y, z, 0, 0, 0, sx, sy, sz);
export const cone = (r: number, h: number, seg: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(paint(new THREE.ConeGeometry(r, h, seg), c), x, y, z, rx, ry, rz);
export const torus = (r: number, t: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 16) => place(paint(new THREE.TorusGeometry(r, t, 6, seg), c), x, y, z, rx, ry, rz);
export const sphere = (r: number, c: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 10) => place(paint(new THREE.SphereGeometry(r, seg, Math.max(4, seg * 0.6 | 0)), c), x, y, z, 0, 0, 0, sx, sy, sz);
/** a capsule (limbs, bodies) */
export const capsule = (r: number, len: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 8) => place(paint(new THREE.CapsuleGeometry(r, len, 3, seg), c), x, y, z, rx, ry, rz);
/** a rounded box (bodies, heads) */
export function rbox(w: number, h: number, d: number, r: number, c: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position as THREE.BufferAttribute, hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const cx = Math.max(-hw, Math.min(hw, v.x)), cy = Math.max(-hh, Math.min(hh, v.y)), cz = Math.max(-hd, Math.min(hd, v.z));
    const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz, l = Math.hypot(dx, dy, dz) || 1;
    p.setXYZ(i, cx + (dx / l) * r, cy + (dy / l) * r, cz + (dz / l) * r);
  }
  g.computeVertexNormals();
  return place(paint(g, c), x, y, z, rx, ry, rz);
}
/** a flat polygon profile (in the x-y plane) extruded `depth` along z, centred, with rounded edges */
export function extrude(pts: [number, number][], depth: number, c: string, bevel = 0.06, seg = 2): THREE.BufferGeometry {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 6 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return paint(g, c);
}
/** a lathe (vases, urns, domes, columns' bases) from a profile of [radius, height] points */
export function lathe(pts: [number, number][], seg: number, c: string, x = 0, y = 0, z = 0) {
  return place(paint(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), c), x, y, z);
}
/** merge coloured pieces into one geometry (all must be painted the same way: all with uvs or all without) */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = parts.filter(Boolean);
  if (!list.length) return paint(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)), "#000");
  const g = mergeGeometries(list, false)!;
  list.forEach((p) => p.dispose());
  return g;
}
export function prng(seed: number) { let s = seed % 2147483647 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const shade = (hex: string, k: number) => { tmpC.set(hex); const h = { h: 0, s: 0, l: 0 }; tmpC.getHSL(h); tmpC.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l * k))); return `#${tmpC.getHexString()}`; };
export { shade };

// ---------------------------------------------------------------- textures
const cache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true, repeat = true): THREE.Texture {
  const hit = cache.get(key); if (hit) return hit;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; t.needsUpdate = true; cache.set(key, t); return t;
}
/** drop the cached textures of a world when it is left (they are rebuilt if you come back) */
export function forgetWorldTextures(id: string) { for (const [k, t] of cache) if (k.includes(`|${id}|`)) { t.dispose(); cache.delete(k); } }

/**
 * the path's surface for a world, one 6 m tile across (u 0..1 = the path's width, v 0..1 = 6 m along it): slabs or planks
 * with grout, chips and cracks, moss or snow at the edges, inlays, and for some worlds a glow map (lava cracks, ghost
 * runes, crystal veins).
 */
export function pathTex(w: WorldDef): { map: THREE.Texture; glow: THREE.Texture | null } {
  const P = w.path, kind: PathKind = P.kind, seed = w.id.length * 97 + 11;
  const map = canvasTex(`path|${w.id}|`, 256, 256, (g) => {
    const r = prng(seed);
    g.fillStyle = P.trim; g.fillRect(0, 0, 256, 256);
    const plank = kind === "lacquer";
    if (plank) {
      for (let i = 0; i < 8; i++) {
        const y = i * 32; g.fillStyle = shade(P.base, 0.88 + r() * 0.24); g.fillRect(2, y + 2, 252, 28);
        for (let k = 0; k < 6; k++) { g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 1; g.beginPath(); const yy = y + 6 + r() * 20; g.moveTo(4, yy); g.bezierCurveTo(80, yy + r() * 4 - 2, 160, yy + r() * 4 - 2, 252, yy); g.stroke(); }
        g.fillStyle = P.accent; for (const x of [10, 128, 246]) { g.beginPath(); g.arc(x, y + 16, 3.2, 0, 7); g.fill(); }
      }
      return;
    }
    // slabs in staggered rows (two rows per tile for big stones, three for small)
    const rows = kind === "ice" || kind === "crystal" ? 3 : kind === "obsidian" ? 3 : 4;
    const rh = 256 / rows;
    for (let i = 0; i < rows; i++) {
      const y = i * rh, cols = 2 + (i % 2), cw = 256 / cols, off = i % 2 ? cw / 2 : 0;
      for (let j = -1; j <= cols; j++) {
        const x = j * cw + off, k = 0.82 + r() * 0.3;
        g.fillStyle = shade(P.base, k); g.fillRect(x + 3, y + 3, cw - 6, rh - 6);
        // bevel: light top edge, dark bottom edge
        g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x + 3, y + 3, cw - 6, 3);
        g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(x + 3, y + rh - 6, cw - 6, 3);
        // speckle and chips
        for (let q = 0; q < 26; q++) { g.fillStyle = r() < 0.5 ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.07)"; g.fillRect(x + 4 + r() * (cw - 10), y + 4 + r() * (rh - 10), 2 + r() * 3, 2 + r() * 3); }
        if (r() < 0.35) { g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1.4; g.beginPath(); let cx = x + 8 + r() * (cw - 16), cy = y + 6; g.moveTo(cx, cy); for (let q = 0; q < 4; q++) { cx += (r() - 0.5) * 18; cy += rh / 5; g.lineTo(cx, cy); } g.stroke(); }
      }
    }
    // world touches
    if (kind === "jungle" || kind === "coral") {
      for (let q = 0; q < 18; q++) { g.fillStyle = shade(P.moss, 0.8 + r() * 0.4); g.globalAlpha = 0.55; const x = r() < 0.5 ? r() * 40 : 216 + r() * 40; g.beginPath(); g.ellipse(x, r() * 256, 6 + r() * 14, 4 + r() * 10, r() * 3, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    if (kind === "ice") { g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2; for (let q = 0; q < 6; q++) { g.beginPath(); const x = r() * 256, y = r() * 256; g.moveTo(x, y); g.lineTo(x + 20 + r() * 30, y + 6 + r() * 10); g.stroke(); } }
    if (kind === "sand" || kind === "gold" || kind === "marble") {
      // an inlaid band down the middle lane edges
      g.fillStyle = P.accent; g.globalAlpha = 0.75; g.fillRect(84, 0, 4, 256); g.fillRect(168, 0, 4, 256); g.globalAlpha = 1;
    }
    if (kind === "stone") { g.fillStyle = P.accent; g.globalAlpha = 0.6; for (let q = 0; q < 2; q++) { const y = 64 + q * 128; g.beginPath(); g.moveTo(128, y - 10); g.lineTo(138, y); g.lineTo(128, y + 10); g.lineTo(118, y); g.closePath(); g.fill(); } g.globalAlpha = 1; }
  });
  map.repeat.set(1, 1);
  let glow: THREE.Texture | null = null;
  if (P.glow) {
    glow = canvasTex(`pathglow|${w.id}|`, 256, 256, (g) => {
      const r = prng(seed + 5);
      g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = P.accent; g.shadowColor = P.accent; g.shadowBlur = 8; g.lineCap = "round";
      if (kind === "slate") {
        // ghost runes in the middle of some slabs
        g.lineWidth = 2.4;
        for (let q = 0; q < 4; q++) { const x = 40 + r() * 176, y = 30 + q * 60; g.beginPath(); g.arc(x, y, 9, 0, 7); g.moveTo(x - 12, y); g.lineTo(x + 12, y); g.moveTo(x, y - 12); g.lineTo(x, y + 12); g.stroke(); }
      } else {
        g.lineWidth = kind === "crystal" ? 2 : 3;
        for (let q = 0; q < (kind === "crystal" ? 7 : 5); q++) { g.beginPath(); let x = r() * 256, y = 0; g.moveTo(x, y); while (y < 256) { x += (r() - 0.5) * 40; y += 14 + r() * 26; g.lineTo(x, y); } g.stroke(); }
      }
    }, true, true);
  }
  return { map, glow };
}
/** the sides of the path's slab (the stone you see on the edges and the supports below) */
export function sideTex(w: WorldDef) {
  const P = w.path, seed = w.id.length * 31 + 3;
  return canvasTex(`side|${w.id}|`, 128, 128, (g) => {
    const r = prng(seed);
    g.fillStyle = shade(P.trim, 1.1); g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = j * 44 + (i % 2) * 22 - 22, y = i * 32; g.fillStyle = shade(P.trim, 0.8 + r() * 0.5); g.fillRect(x + 2, y + 2, 40, 28); }
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 120, 128, 8);
  });
}
/** rope-bridge planks */
export function plankTex() {
  return canvasTex("plank", 128, 128, (g) => {
    const r = prng(77);
    g.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) { const y = i * 32 + 2; g.fillStyle = shade("#9A6A3A", 0.8 + r() * 0.35); g.fillRect(2, y, 124, 26); g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(2, y + 22, 124, 4); for (let k = 0; k < 4; k++) { g.strokeStyle = "rgba(0,0,0,.15)"; g.beginPath(); g.moveTo(4, y + 4 + r() * 18); g.lineTo(124, y + 4 + r() * 18); g.stroke(); } }
  });
}
/** a river's water: streaks and foam that scroll down the channel */
export function waterTex(a: string, b: string) {
  return canvasTex(`water-${a}-${b}`, 128, 256, (g) => {
    const r = prng(5);
    const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, b); gr.addColorStop(0.5, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(255,255,255,${0.15 + r() * 0.35})`; g.lineWidth = 1 + r() * 2; const x = r() * 128, y = r() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 10 + r() * 24); g.stroke(); }
  });
}
/** what lies far below the cliff path, seen from above: a tile that repeats across a huge plane */
export function belowTex(kind: Below, a: string, b: string) {
  return canvasTex(`below-${kind}-${a}-${b}`, 512, 512, (g) => {
    const r = prng(kind.length * 13 + 1);
    g.fillStyle = b; g.fillRect(0, 0, 512, 512);
    const blobs = (n: number, col: () => string, rad: () => number, alpha = 1) => { g.globalAlpha = alpha; for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512, rr = rad(); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, col()); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.save(); g.translate(ox, oy); g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); g.restore(); } } g.globalAlpha = 1; };
    switch (kind) {
      case "clouds": case "light": case "storm": case "mist":
        blobs(140, () => (r() < 0.6 ? a : shade(b, 1.15)), () => 30 + r() * 70, 0.7); blobs(60, () => "rgba(255,255,255,.9)", () => 16 + r() * 30, kind === "storm" ? 0.25 : 0.6); break;
      case "canopy": case "valley":
        blobs(260, () => shade(r() < 0.5 ? a : b, 0.75 + r() * 0.5), () => 14 + r() * 26, 0.95);
        if (kind === "valley") blobs(80, () => b, () => 8 + r() * 14, 0.9);
        break;
      case "dunes":
        for (let i = 0; i < 26; i++) { g.strokeStyle = shade(a, 1.1 + r() * 0.2); g.globalAlpha = 0.6; g.lineWidth = 10 + r() * 20; g.beginPath(); const y = r() * 512; g.moveTo(-20, y); g.bezierCurveTo(150, y - 40, 350, y + 40, 532, y); g.stroke(); }
        g.globalAlpha = 1; break;
      case "lava":
        blobs(120, () => a, () => 30 + r() * 60, 0.9);
        g.strokeStyle = "rgba(30,10,10,.85)"; g.lineWidth = 6; for (let i = 0; i < 40; i++) { g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
        break;
      case "water": case "ocean":
        blobs(90, () => a, () => 40 + r() * 80, 0.6);
        g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 2; for (let i = 0; i < 90; i++) { const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 4, x + 20, y); g.stroke(); }
        break;
      case "chasm":
        blobs(120, () => a, () => 20 + r() * 60, 0.65);
        g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 3; for (let i = 0; i < 20; i++) { g.beginPath(); const x = r() * 512, y = r() * 512; g.moveTo(x, y); g.lineTo(x + 30 + r() * 40, y + r() * 20); g.stroke(); }
        break;
      case "glow":
        blobs(70, () => a, () => 30 + r() * 70, 0.8); blobs(60, () => b, () => 10 + r() * 30, 0.9); break;
    }
  });
}
/** a cloud puff for the cloud sea's billboards */
export function cloudTex() {
  return canvasTex("cloud", 256, 128, (g) => {
    const r = prng(9);
    for (let i = 0; i < 26; i++) { const x = 40 + r() * 176, y = 60 + r() * 34, rr = 18 + r() * 34; const gr = g.createRadialGradient(x, y - rr * 0.3, 0, x, y, rr); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.7, "rgba(240,240,250,.75)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); }
  }, false, false);
}
/** a soft round glow (sun, moon halo, light pools, magic) */
export function glowTex() {
  return canvasTex("glow", 128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, false, false);
}
export function puffTex() {
  return canvasTex("puff", 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(0.5, "rgba(255,255,255,.4)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 32, 0, 7); g.fill(); }, false, false);
}
export function sparkTex() {
  return canvasTex("spark", 64, 64, (g) => { g.translate(32, 32); for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 4); const gr = g.createLinearGradient(-30, 0, 30, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(-30, -1.5, 60, 3); } const c = g.createRadialGradient(0, 0, 0, 0, 0, 12); c.addColorStop(0, "rgba(255,255,255,1)"); c.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = c; g.fillRect(-12, -12, 24, 24); }, false, false);
}
export function ringTex() {
  return canvasTex("ring", 128, 128, (g) => { g.strokeStyle = "rgba(255,255,255,1)"; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 16; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); }, false, false);
}
/** a warning circle painted on the path where a bomb or a boss's rock will land */
export function markTex() {
  return canvasTex("mark", 128, 128, (g) => {
    g.strokeStyle = "rgba(255,255,255,1)"; g.lineWidth = 8; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
    g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.fill();
    g.fillStyle = "rgba(255,255,255,1)"; g.font = "900 64px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("!", 64, 68);
  }, false, false);
}
/** the sky dome's vertical gradient: zenith → middle → horizon */
export function skyTex(top: string, mid: string, hor: string) {
  return canvasTex(`sky-${top}${mid}${hor}`, 8, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(0.86, hor); gr.addColorStop(1, hor); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); }, true, false);
}
/** a silhouette band for the far horizon (peaks, jungle hills, pyramids, spires...) that wraps around the sky */
export function horizonTex(kind: string, a: string, b: string, seed: number) {
  return canvasTex(`hor-${kind}-${a}-${b}-${seed}`, 2048, 256, (g) => {
    const r = prng(seed);
    g.clearRect(0, 0, 2048, 256);
    const grad = g.createLinearGradient(0, 40, 0, 256); grad.addColorStop(0, a); grad.addColorStop(1, b);
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(0, 256);
    let x = 0;
    while (x <= 2048) {
      const w = 60 + r() * 160;
      if (kind === "pyramids" || kind === "ziggurat") { const h = 60 + r() * 120; g.lineTo(x, 236); if (kind === "ziggurat") { for (let s = 0; s < 4; s++) { g.lineTo(x + (w * s) / 8, 236 - (h * s) / 4); g.lineTo(x + (w * (s + 0.4)) / 8, 236 - (h * (s + 1)) / 4); } g.lineTo(x + w - (w * 1.6) / 8, 236 - h); for (let s = 3; s >= 0; s--) { g.lineTo(x + w - (w * (s + 0.4)) / 8, 236 - (h * (s + 1)) / 4 + h / 4); } } else { g.lineTo(x + w / 2, 236 - h); } g.lineTo(x + w, 236); }
      else if (kind === "spires" || kind === "citadel" || kind === "pagodas") {
        const h = 50 + r() * 150; g.lineTo(x, 220); g.lineTo(x + w * 0.3, 220); g.lineTo(x + w * 0.3, 220 - h);
        if (kind === "pagodas") { for (let s = 0; s < 4; s++) { const yy = 220 - h + s * (h / 4); g.lineTo(x + w * 0.1, yy + 8); g.lineTo(x + w * 0.3, yy); } }
        g.lineTo(x + w * 0.4, 220 - h - 30 - r() * 30); g.lineTo(x + w * 0.5, 220 - h); g.lineTo(x + w * 0.5, 220); g.lineTo(x + w, 220);
      }
      else if (kind === "jungle" || kind === "sakura") { const h = 40 + r() * 70; for (let k = 0; k < 5; k++) g.quadraticCurveTo(x + (k + 0.5) * w / 5, 210 - h - r() * 30, x + (k + 1) * w / 5, 210 - h * 0.7); }
      else if (kind === "crystals") { const h = 60 + r() * 170; g.lineTo(x + w * 0.2, 230); g.lineTo(x + w * 0.35, 230 - h); g.lineTo(x + w * 0.5, 230 - h * 0.6); g.lineTo(x + w * 0.62, 230 - h * 0.9); g.lineTo(x + w * 0.8, 230); }
      else { const h = 60 + r() * 160; g.lineTo(x + w * 0.45, 236 - h); g.lineTo(x + w * 0.55, 236 - h + 14); g.lineTo(x + w * 0.62, 236 - h + 4); g.lineTo(x + w, 236 - r() * 40); }
      x += w;
    }
    g.lineTo(2048, 256); g.closePath(); g.fill();
    // snow caps / glowing bits
    if (kind === "icepeaks" || kind === "peaks") { g.globalCompositeOperation = "source-atop"; const sg = g.createLinearGradient(0, 40, 0, 140); sg.addColorStop(0, "rgba(255,255,255,.95)"); sg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = sg; g.fillRect(0, 0, 2048, 150); g.globalCompositeOperation = "source-over"; }
    if (kind === "volcano") { g.globalCompositeOperation = "source-atop"; const sg = g.createLinearGradient(0, 30, 0, 120); sg.addColorStop(0, "rgba(255,110,30,.9)"); sg.addColorStop(1, "rgba(255,110,30,0)"); g.fillStyle = sg; g.fillRect(0, 0, 2048, 120); g.globalCompositeOperation = "source-over"; }
  }, true, true);
}
/** star field for night skies (points) */
export function starsGeo(n: number, seed: number): THREE.BufferGeometry {
  const r = prng(seed), p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = r() * Math.PI * 2, ph = Math.acos(0.12 + r() * 0.88), R = 1400;
    p[i * 3] = Math.cos(th) * Math.sin(ph) * R; p[i * 3 + 1] = Math.cos(ph) * R; p[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * R;
    const b = 0.5 + r() * 0.5; c[i * 3] = b; c[i * 3 + 1] = b; c[i * 3 + 2] = b * (0.9 + r() * 0.2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g;
}
