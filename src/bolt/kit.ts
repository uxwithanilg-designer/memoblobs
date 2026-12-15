// Featherbolt Wars: the shared 3D kit — textures painted in code (wood planks with grain and knots, cut stone, riveted
// steel, frosted glass, cracked ice, TNT crates, gold bars), particle sprites (dust, glow, sparks, feathers, leaves,
// petals, snowflakes, rings), and geometry helpers: baked vertex colours, merging, and "world-scale" UVs so a texture
// repeats per metre on any size of block instead of stretching.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const cache = new Map<string, THREE.Texture>();
function canvasTex(key: string, size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = true, repeat = true): THREE.Texture {
  const hit = cache.get(key); if (hit) return hit;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!; draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4; t.needsUpdate = true;
  cache.set(key, t); return t;
}
/** a small seeded random for painting */
function prng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const hex = (c: THREE.Color) => `#${c.getHexString()}`;

// ---------------------------------------------------------------- material textures (one tile ≈ 1 metre)
export function woodTex() {
  return canvasTex("wood", 256, (g, s) => {
    const r = prng(7);
    g.fillStyle = "#B87A42"; g.fillRect(0, 0, s, s);
    const boards = 4, bh = s / boards;
    for (let b = 0; b < boards; b++) {
      const base = new THREE.Color().setHSL(0.075 + r() * 0.015, 0.5 + r() * 0.1, 0.42 + r() * 0.08);
      g.fillStyle = hex(base); g.fillRect(0, b * bh, s, bh);
      // grain
      for (let i = 0; i < 26; i++) {
        const y = b * bh + r() * bh, a = 0.08 + r() * 0.18;
        g.strokeStyle = `rgba(70,35,10,${a})`; g.lineWidth = 0.6 + r() * 1.4; g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 2.2 + (r() - 0.5) * 1.5);
        g.stroke();
      }
      // a knot or two
      if (r() < 0.7) { const kx = r() * s, ky = b * bh + bh * (0.3 + r() * 0.4); for (let k = 5; k > 0; k--) { g.strokeStyle = `rgba(80,40,12,${0.12 + k * 0.05})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(kx, ky, k * 2.6, k * 1.3, 0, 0, Math.PI * 2); g.stroke(); } }
      // board seams with a highlight
      g.fillStyle = "rgba(50,22,6,.55)"; g.fillRect(0, b * bh, s, 2.5); g.fillStyle = "rgba(255,220,170,.18)"; g.fillRect(0, b * bh + 2.5, s, 1.5);
      // nails at the ends
      g.fillStyle = "rgba(60,60,70,.8)"; for (const nx of [8, s - 10]) { g.beginPath(); g.arc(nx, b * bh + bh / 2, 2.2, 0, 7); g.fill(); }
    }
  });
}
export function stoneTex() {
  return canvasTex("stone", 256, (g, s) => {
    const r = prng(11);
    g.fillStyle = "#7A7A80"; g.fillRect(0, 0, s, s);
    const rows = 4, rh = s / rows;
    for (let row = 0; row < rows; row++) {
      let x = row % 2 ? -s / 6 : 0;
      while (x < s) {
        const w = s / 3 + (r() - 0.5) * 30, c = new THREE.Color().setHSL(0.6 + r() * 0.08, 0.04 + r() * 0.05, 0.5 + r() * 0.12);
        const gr = g.createLinearGradient(0, row * rh, 0, row * rh + rh);
        gr.addColorStop(0, hex(c.clone().offsetHSL(0, 0, 0.08))); gr.addColorStop(1, hex(c.clone().offsetHSL(0, 0, -0.08)));
        g.fillStyle = gr; roundRect(g, x + 3, row * rh + 3, w - 6, rh - 6, 7); g.fill();
        // speckles and a chip
        for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${0.05 + r() * 0.08})`; g.fillRect(x + 4 + r() * (w - 8), row * rh + 4 + r() * (rh - 8), 1.5 + r() * 2, 1.5 + r() * 2); }
        x += w;
      }
    }
  });
}
export function metalTex() {
  return canvasTex("metal", 256, (g, s) => {
    const r = prng(5);
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, "#9AA2AE"); gr.addColorStop(1, "#6E7682"); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    // brushed streaks
    for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(255,255,255,${r() * 0.06})`; g.lineWidth = 1; const y = r() * s; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (r() - 0.5) * 4); g.stroke(); }
    // plates and rivets
    g.strokeStyle = "rgba(30,34,40,.55)"; g.lineWidth = 3; g.strokeRect(2, 2, s / 2 - 4, s - 4); g.strokeRect(s / 2 + 2, 2, s / 2 - 4, s - 4);
    for (const px of [10, s / 2 - 10, s / 2 + 10, s - 10]) for (let y = 12; y < s; y += 30) { const rg = g.createRadialGradient(px - 1.5, y - 1.5, 0.5, px, y, 4.5); rg.addColorStop(0, "#E8ECF2"); rg.addColorStop(1, "#4A505A"); g.fillStyle = rg; g.beginPath(); g.arc(px, y, 4, 0, 7); g.fill(); }
    // scratches
    for (let i = 0; i < 10; i++) { g.strokeStyle = `rgba(20,20,26,${0.15 + r() * 0.2})`; g.lineWidth = 0.8; const x = r() * s, y = r() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 50, y + (r() - 0.5) * 20); g.stroke(); }
  });
}
export function glassTex() {
  return canvasTex("glass", 256, (g, s) => {
    g.fillStyle = "#BFE8FF"; g.fillRect(0, 0, s, s);
    const r = prng(3);
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.35})`; g.beginPath(); const x = r() * s * 1.4 - s * 0.2, w = 8 + r() * 26; g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - s * 0.5, s); g.lineTo(x - s * 0.5, s); g.fill(); }
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 5; g.strokeRect(3, 3, s - 6, s - 6);
    g.strokeStyle = "rgba(90,160,210,.5)"; g.lineWidth = 2; g.strokeRect(9, 9, s - 18, s - 18);
  });
}
export function iceTex() {
  return canvasTex("ice", 256, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s); gr.addColorStop(0, "#F2FBFF"); gr.addColorStop(1, "#A8DCF4"); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    const r = prng(9);
    for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(255,255,255,${0.4 + r() * 0.5})`; g.lineWidth = 0.8 + r() * 1.6; let x = r() * s, y = r() * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.6})`; g.fillRect(r() * s, r() * s, 2, 2); }
  });
}
export function tntTex() {
  return canvasTex("tnt", 256, (g, s) => {
    g.fillStyle = "#C8281A"; g.fillRect(0, 0, s, s);
    g.fillStyle = "#8A1A10"; for (let i = 0; i < 4; i++) g.fillRect(0, i * (s / 4), s, 4);
    g.fillStyle = "#F2E8C8"; g.fillRect(s * 0.1, s * 0.34, s * 0.8, s * 0.32);
    g.fillStyle = "#1A1A1A"; g.font = `900 ${Math.round(s * 0.26)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("TNT", s / 2, s / 2 + 2);
    g.strokeStyle = "#5A1008"; g.lineWidth = 8; g.strokeRect(4, 4, s - 8, s - 8);
  });
}
export function goldTex() {
  return canvasTex("gold", 256, (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, "#FFF0A0"); gr.addColorStop(0.45, "#F2B82A"); gr.addColorStop(1, "#B87A0A"); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(255,250,210,.9)"; g.lineWidth = 6; g.strokeRect(10, 10, s - 20, s - 20);
    g.strokeStyle = "rgba(140,80,0,.5)"; g.lineWidth = 3; g.strokeRect(22, 22, s - 44, s - 44);
    g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(0, s * 0.3); g.lineTo(s * 0.3, 0); g.lineTo(s * 0.45, 0); g.lineTo(0, s * 0.45); g.fill();
  });
}
export function crateTex() {
  return canvasTex("crate", 256, (g, s) => {
    g.fillStyle = "#C88A4A"; g.fillRect(0, 0, s, s);
    g.strokeStyle = "#7A4A1A"; g.lineWidth = 16; g.strokeRect(8, 8, s - 16, s - 16);
    g.lineWidth = 14; g.beginPath(); g.moveTo(16, 16); g.lineTo(s - 16, s - 16); g.stroke();
    g.fillStyle = "#3AE8C8"; g.beginPath(); g.arc(s / 2, s / 2, s * 0.17, 0, 7); g.fill();
    g.fillStyle = "#FFFFFF"; g.font = `900 ${Math.round(s * 0.22)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", s / 2, s / 2 + 2);
  });
}
function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---------------------------------------------------------------- sprites
export function puffTex() { return canvasTex("puff", 128, (g, s) => { const rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(0.45, "rgba(255,255,255,.55)"); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, s, s); }, false, false); }
export function glowTex() { return canvasTex("glow", 128, (g, s) => { const rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(0.18, "rgba(255,255,255,.8)"); rg.addColorStop(0.5, "rgba(255,255,255,.18)"); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, s, s); }, false, false); }
export function sparkTex() {
  return canvasTex("spark", 128, (g, s) => {
    const c = s / 2; const rg = g.createRadialGradient(c, c, 0, c, c, c * 0.5); rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? c * 0.18 : c * 0.95; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
    g.fill();
  }, false, false);
}
export function featherTex() {
  return canvasTex("feather", 128, (g, s) => {
    g.translate(s / 2, s / 2); g.rotate(-0.6);
    g.fillStyle = "rgba(255,255,255,1)"; g.beginPath(); g.ellipse(0, 0, s * 0.14, s * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -s * 0.42); g.lineTo(0, s * 0.46); g.stroke();
    g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 1; for (let i = -6; i < 7; i++) { g.beginPath(); g.moveTo(0, i * 7); g.lineTo(s * 0.12, i * 7 - 6); g.moveTo(0, i * 7); g.lineTo(-s * 0.12, i * 7 - 6); g.stroke(); }
  }, false, false);
}
export function leafTex() {
  return canvasTex("leaf", 128, (g, s) => {
    g.translate(s / 2, s / 2); g.rotate(0.5); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -s * 0.42); g.quadraticCurveTo(s * 0.32, -s * 0.05, 0, s * 0.42); g.quadraticCurveTo(-s * 0.32, -s * 0.05, 0, -s * 0.42); g.fill();
    g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -s * 0.38); g.lineTo(0, s * 0.4); g.stroke();
  }, false, false);
}
export function petalTex() { return canvasTex("petal", 64, (g, s) => { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.3, s * 0.45, 0.4, 0, Math.PI * 2); g.fill(); g.fillStyle = "rgba(255,170,200,.5)"; g.beginPath(); g.ellipse(s / 2, s * 0.62, s * 0.12, s * 0.18, 0.4, 0, Math.PI * 2); g.fill(); }, false, false); }
export function flakeTex() {
  return canvasTex("flake", 64, (g, s) => {
    const c = s / 2; g.strokeStyle = "#fff"; g.lineWidth = 3; g.lineCap = "round";
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * c * 0.85, c + Math.sin(a) * c * 0.85); g.stroke(); }
    const rg = g.createRadialGradient(c, c, 0, c, c, c * 0.4); rg.addColorStop(0, "rgba(255,255,255,1)"); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, s, s);
  }, false, false);
}
export function ringTex() { return canvasTex("ring", 128, (g, s) => { const c = s / 2; const rg = g.createRadialGradient(c, c, c * 0.6, c, c, c); rg.addColorStop(0, "rgba(255,255,255,0)"); rg.addColorStop(0.7, "rgba(255,255,255,1)"); rg.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = rg; g.fillRect(0, 0, s, s); }, false, false); }
export function dotTex() { return canvasTex("dot", 64, (g, s) => { const c = s / 2; g.fillStyle = "#fff"; g.beginPath(); g.arc(c, c, c * 0.8, 0, 7); g.fill(); }, false, false); }

// ---------------------------------------------------------------- geometry helpers
/** bake one colour into a geometry's vertex colours (so many parts can merge into one mesh) */
export function tint(geo: THREE.BufferGeometry, color: string | THREE.Color, jitter = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = typeof color === "string" ? new THREE.Color(color) : color, n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = jitter ? 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * jitter : 1; arr[i * 3] = c.r * k; arr[i * 3 + 1] = c.g * k; arr[i * 3 + 2] = c.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
/** merge parts (each already tinted) into one geometry */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ok = parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(q.attributes)) if (k !== "position" && k !== "normal" && k !== "color" && k !== "uv") q.deleteAttribute(k); if (!q.attributes.uv) q.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); return q; });
  const m = mergeGeometries(ok, false)!;
  m.computeBoundingSphere();
  return m;
}
/** place a geometry: translate, rotate (x, y, z), scale */
export function at(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  g.applyMatrix4(m); return g;
}
/** UVs from position by the face's main axis, so textures repeat every `per` metres on any size of box */
export function worldUV(g: THREE.BufferGeometry, per = 1): THREE.BufferGeometry {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u: number, v: number;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / per + 0.5; uv[i * 2 + 1] = v / per + 0.5;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}
export const C = (h: string) => new THREE.Color(h);
