// Valet Vendetta: the shared 3D kit — coloured low-poly pieces (boxes, cylinders, blobs, cones, extruded profiles)
// that merge into one mesh per material, and the textures painted in code: building facades with lit and dark
// windows (and their glow maps), shop fronts, wet asphalt with oil stains and reflections, paving, grass, sand and
// snow, neon billboards with words on them, light pools and glow sprites, smoke, sparks and rings.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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
/** a flat polygon profile (in the x-y plane) extruded `depth` along z, centred, with rounded edges */
export function extrude(pts: [number, number][], depth: number, c: string, bevel = 0.06, seg = 2): THREE.BufferGeometry {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 6 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return paint(g, c);
}
/** merge coloured pieces into one geometry (all must be painted) */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = parts.filter(Boolean);
  if (!list.length) return paint(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)), "#000");
  const g = mergeGeometries(list, false)!;
  list.forEach((p) => p.dispose());
  return g;
}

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
export function prng(seed: number) { let s = seed % 2147483647 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/**
 * a facade: 8 windows across × 8 floors (one tile ≈ 12 m × 25 m). Kinds: glass tower grid, office bands, brick with
 * sash windows, siding with shutters (houses). Returns the colour map and the glow map (lit windows only).
 */
export type Facade = "glass" | "office" | "brick" | "siding" | "panel" | "wood" | "stucco";
export function facadeTex(kind: Facade, wall: string, wins: string[], seed: number, night: boolean): { map: THREE.Texture; glow: THREE.Texture } {
  const key = `${kind}-${wall}-${wins.join("")}-${seed}-${night ? 1 : 0}`;
  const W = 256, H = 256, cols = 8, rows = 8, cw = W / cols, rh = H / rows;
  const lit: boolean[] = []; const r = prng(seed + 3);
  for (let i = 0; i < cols * rows; i++) lit.push(r() < (night ? 0.42 : 0.18));
  const tint: string[] = []; for (let i = 0; i < cols * rows; i++) tint.push(wins[Math.floor(r() * wins.length)]);
  const map = canvasTex(key + "m", W, H, (g) => {
    const base = new THREE.Color(wall);
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    const rr = prng(seed + 11);
    if (kind === "brick") {
      for (let y = 0; y < H; y += 6) for (let x = (y / 6) % 2 ? -6 : 0; x < W; x += 12) { const c = base.clone().offsetHSL(0, 0, (rr() - 0.5) * 0.08); g.fillStyle = `#${c.getHexString()}`; g.fillRect(x + 0.5, y + 0.5, 11, 5); }
    } else if (kind === "siding" || kind === "wood") {
      for (let y = 0; y < H; y += 5) { g.fillStyle = `rgba(0,0,0,${kind === "wood" ? 0.16 : 0.08})`; g.fillRect(0, y + 4, W, 1); g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(0, y, W, 1); }
    } else if (kind === "panel" || kind === "office") {
      for (let y = 0; y < H; y += rh) { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(0, y, W, 2); }
    } else if (kind === "stucco") {
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rr() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + rr() * 0.04})`; g.fillRect(rr() * W, rr() * H, 2, 2); }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i, x = i * cw, y = j * rh;
      const on = lit[k], glass = kind === "glass";
      const wx = glass ? x + 1 : x + cw * 0.22, wy = glass ? y + 2 : y + rh * 0.2, ww = glass ? cw - 2 : cw * 0.56, wh = glass ? rh - 4 : rh * 0.58;
      if (kind === "office" && i % 2 === 1) continue;
      // frame
      if (!glass) { g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(wx - 1.5, wy - 1.5, ww + 3, wh + 3); g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(wx - 2, wy + wh + 1, ww + 4, 2); }
      // glass: lit warm, or dark with a reflection
      if (on) { const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, tint[k]); gr.addColorStop(1, `#${new THREE.Color(tint[k]).multiplyScalar(0.7).getHexString()}`); g.fillStyle = gr; }
      else { const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gr.addColorStop(0, glass ? "#3A4A6A" : "#2A3040"); gr.addColorStop(0.5, glass ? "#5A6A8A" : "#3A4258"); gr.addColorStop(1, "#1A2030"); g.fillStyle = gr; }
      g.fillRect(wx, wy, kind === "office" ? cw * 1.56 : ww, wh);
      if (on && rr() < 0.4) { g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(wx + ww * (0.2 + rr() * 0.5), wy + wh * 0.3, ww * 0.2, wh * 0.7); }
      // mullions and a sill
      g.fillStyle = "rgba(0,0,0,.4)"; if (!glass) g.fillRect(wx + ww / 2 - 0.75, wy, 1.5, wh);
      if (kind === "siding" && !on) { g.fillStyle = `#${base.clone().multiplyScalar(0.55).getHexString()}`; g.fillRect(wx - 5, wy, 4, wh); g.fillRect(wx + ww + 1, wy, 4, wh); }
    }
  });
  const glow = canvasTex(key + "g", W, H, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i; if (!lit[k]) continue; if (kind === "office" && i % 2 === 1) continue;
      const x = i * cw, y = j * rh, glass = kind === "glass";
      const wx = glass ? x + 1 : x + cw * 0.22, wy = glass ? y + 2 : y + rh * 0.2, ww = glass ? cw - 2 : cw * 0.56, wh = glass ? rh - 4 : rh * 0.58;
      g.fillStyle = tint[k]; g.globalAlpha = 0.9; g.fillRect(wx, wy, kind === "office" ? cw * 1.56 : ww, wh); g.globalAlpha = 1;
    }
  });
  return { map, glow };
}
/** a shop front strip: big lit windows, a door, an awning colour band; 4 shops across one tile (≈ 16 m) */
export function shopTex(neon: string[], seed: number): { map: THREE.Texture; glow: THREE.Texture } {
  const W = 256, H = 64, r = prng(seed), cols: string[] = [0, 1, 2, 3].map(() => neon[Math.floor(r() * neon.length)]);
  const map = canvasTex(`shop-${neon.join("")}-${seed}`, W, H, (g) => {
    g.fillStyle = "#2A2A30"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) {
      const x = i * 64; g.fillStyle = cols[i]; g.fillRect(x + 2, 2, 60, 10);
      g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(x + 6, 4, 30, 6);
      const gr = g.createLinearGradient(0, 16, 0, 60); gr.addColorStop(0, "#FFF4D8"); gr.addColorStop(1, "#E8B87A"); g.fillStyle = gr; g.fillRect(x + 4, 16, 40, 44);
      g.fillStyle = "rgba(60,40,30,.5)"; for (let k = 0; k < 3; k++) g.fillRect(x + 8 + k * 12, 34 + (k % 2) * 6, 8, 26 - (k % 2) * 6);
      g.fillStyle = "#1A1A20"; g.fillRect(x + 47, 18, 13, 42); g.fillStyle = "#E8C870"; g.fillRect(x + 49, 20, 9, 38);
    }
  });
  const glow = canvasTex(`shopg-${neon.join("")}-${seed}`, W, H, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const x = i * 64; g.fillStyle = cols[i]; g.fillRect(x + 2, 2, 60, 10); g.fillStyle = "#C8A060"; g.fillRect(x + 4, 16, 40, 44); g.fillStyle = "#A07840"; g.fillRect(x + 49, 20, 9, 38); }
  });
  return { map, glow };
}
/** asphalt: grain, cracks, oil stains and (wet) light streaks; one tile ≈ 8 m */
export function asphaltTex(base: string, wet: boolean) {
  return canvasTex(`asph-${base}-${wet ? 1 : 0}`, 256, 256, (g) => {
    const r = prng(5), c = new THREE.Color(base);
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) { const v = (r() - 0.5) * 0.12; g.fillStyle = `#${c.clone().offsetHSL(0, 0, v).getHexString()}`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < 6; i++) { const x = r() * 256, y = r() * 256, rad = 8 + r() * 22, gr = g.createRadialGradient(x, y, 1, x, y, rad); gr.addColorStop(0, "rgba(0,0,0,.28)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { let x = r() * 256, y = r() * 256; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    if (wet) for (let i = 0; i < 14; i++) { const x = r() * 256, y = r() * 256, w = 10 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, w); gr.addColorStop(0, "rgba(160,190,255,.16)"); gr.addColorStop(1, "rgba(160,190,255,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI * 2); g.fill(); }
  });
}
/** ground textures for lawns, sand, snow, paving, dirt yards and rooftop decks */
export function groundTex(kind: "grass" | "sand" | "snow" | "plaza" | "dirt" | "deck" | "court" | "walk", col: string) {
  return canvasTex(`gr-${kind}-${col}`, 256, 256, (g) => {
    const r = prng(kind.length * 31 + 7), c = new THREE.Color(col);
    g.fillStyle = col; g.fillRect(0, 0, 256, 256);
    if (kind === "plaza" || kind === "walk" || kind === "deck" || kind === "court") {
      const s = kind === "walk" ? 32 : kind === "deck" ? 64 : 42;
      for (let y = 0; y < 256; y += s) for (let x = 0; x < 256; x += s) { g.fillStyle = `#${c.clone().offsetHSL(0, 0, (r() - 0.5) * 0.06).getHexString()}`; g.fillRect(x + 1, y + 1, s - 2, s - 2); }
      g.fillStyle = "rgba(0,0,0,.25)"; for (let k = 0; k < 256; k += s) { g.fillRect(k, 0, 1.5, 256); g.fillRect(0, k, 256, 1.5); }
      if (kind === "deck") { g.fillStyle = "rgba(255,210,60,.5)"; for (let k = 0; k < 256; k += 64) g.fillRect(k + 30, 0, 3, 256); }
    }
    const n = kind === "grass" ? 4000 : 2500;
    for (let i = 0; i < n; i++) {
      const v = (r() - 0.5) * (kind === "snow" ? 0.05 : kind === "grass" ? 0.16 : 0.1);
      g.fillStyle = `#${c.clone().offsetHSL(kind === "grass" ? (r() - 0.5) * 0.03 : 0, 0, v).getHexString()}`;
      if (kind === "grass") g.fillRect(r() * 256, r() * 256, 1, 2 + r() * 3); else g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
    if (kind === "snow") for (let i = 0; i < 60; i++) { g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(r() * 256, r() * 256, 1, 1); }
  });
}
/** a soft round glow (light pools under lamps, headlight spots, neon halos) */
export function glowTex() {
  return canvasTex("glow", 128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, false, false);
}
/** a headlight beam on the ground: a long soft wedge */
export function beamTex() {
  return canvasTex("beam", 128, 256, (g) => {
    const gr = g.createLinearGradient(0, 256, 0, 0); gr.addColorStop(0, "rgba(255,255,255,.95)"); gr.addColorStop(0.6, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(54, 256); g.lineTo(74, 256); g.lineTo(128, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    const g2 = g.createLinearGradient(0, 0, 128, 0); g2.addColorStop(0, "rgba(0,0,0,1)"); g2.addColorStop(0.3, "rgba(0,0,0,0)"); g2.addColorStop(0.7, "rgba(0,0,0,0)"); g2.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out"; g.fillStyle = g2; g.fillRect(0, 0, 128, 256);
  }, false, false);
}
/** puff of smoke, a spark star and a ring, for particles */
export function puffTex() {
  return canvasTex("puff", 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(0.5, "rgba(255,255,255,.4)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(32, 32, 32, 0, 7); g.fill(); }, false, false);
}
export function sparkTex() {
  return canvasTex("spark", 64, 64, (g) => { g.translate(32, 32); for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 4); const gr = g.createLinearGradient(-30, 0, 30, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(-30, -1.5, 60, 3); } const c = g.createRadialGradient(0, 0, 0, 0, 0, 12); c.addColorStop(0, "rgba(255,255,255,1)"); c.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = c; g.fillRect(-12, -12, 24, 24); }, false, false);
}
export function ringTex() {
  return canvasTex("ring", 128, 128, (g) => { g.strokeStyle = "rgba(255,255,255,1)"; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 16; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); }, false, false);
}
/** the parking bay's animated outline: a dashed glowing frame with chevrons pointing in */
export function bayTex() {
  return canvasTex("bay", 128, 256, (g) => {
    g.clearRect(0, 0, 128, 256);
    g.strokeStyle = "rgba(255,255,255,1)"; g.lineWidth = 9; g.strokeRect(6, 6, 116, 244);
    g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(6, 6, 116, 244);
    g.fillStyle = "rgba(255,255,255,.95)";
    for (let k = 0; k < 3; k++) { const y = 200 - k * 44; g.beginPath(); g.moveTo(34, y); g.lineTo(64, y - 26); g.lineTo(94, y); g.lineTo(82, y); g.lineTo(64, y - 14); g.lineTo(46, y); g.closePath(); g.fill(); }
  }, false, false);
}
/** a neon billboard with a word, in the district's colours (four signs per texture, picked by uv) */
const WORDS = ["VALET", "OPEN 24/7", "DINER", "MOTEL", "GARAGE", "PARK", "TACOS", "NOODLES", "CINEMA", "HOTEL", "ARCADE", "BURGERS", "COFFEE", "TATTOO", "KARAOKE", "PIZZA", "GAS", "CAR WASH", "BOWLING", "RAMEN", "DONUTS", "JAZZ", "CASINO", "SURF", "SKI", "PIER", "CARGO", "DEPOT", "FORGE", "LUCKY 7"];
export function signTex(neon: string[], seed: number) {
  return canvasTex(`sign-${neon.join("")}-${seed}`, 512, 128, (g) => {
    const r = prng(seed + 1);
    g.fillStyle = "#06060C"; g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 4; i++) {
      const x = i * 128, c = neon[Math.floor(r() * neon.length)], w = WORDS[Math.floor(r() * WORDS.length)];
      g.strokeStyle = c; g.lineWidth = 4; g.shadowColor = c; g.shadowBlur = 10; g.strokeRect(x + 6, 8, 116, 112);
      g.fillStyle = c; g.font = `900 ${w.length > 6 ? 18 : 26}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(w, x + 64, 64); g.shadowBlur = 0;
      g.fillStyle = "rgba(255,255,255,.75)"; g.fillText(w, x + 64, 64);
    }
  }, true, false);
}
/** the sky dome's vertical gradient: zenith → middle → horizon, with a sun or moon glow */
export function skyTex(top: string, mid: string, hor: string) {
  return canvasTex(`sky-${top}${mid}${hor}`, 8, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(0.92, hor); gr.addColorStop(1, hor); g.fillStyle = gr; g.fillRect(0, 0, 8, 256); }, true, false);
}
/** a skyline band for the far city: buildings' silhouettes with lit windows, tiles sideways */
export function skylineTex(col: string, wins: string[], seed: number, tall: number) {
  return canvasTex(`skyl-${col}-${seed}-${tall}`, 1024, 256, (g) => {
    const r = prng(seed);
    g.clearRect(0, 0, 1024, 256);
    let x = 0;
    while (x < 1024) {
      const w = 24 + r() * 60, h = 40 + r() * 200 * tall, y = 256 - h;
      g.fillStyle = col; g.fillRect(x, y, w, h);
      if (r() < 0.3) { g.fillRect(x + w / 2 - 2, y - 18, 4, 18); g.fillStyle = "#FF3A3A"; g.fillRect(x + w / 2 - 2, y - 20, 4, 4); g.fillStyle = col; }
      for (let wy = y + 6; wy < 250; wy += 9) for (let wx = x + 4; wx < x + w - 5; wx += 7) if (r() < 0.32) { g.fillStyle = wins[Math.floor(r() * wins.length)]; g.globalAlpha = 0.55 + r() * 0.45; g.fillRect(wx, wy, 3, 4); g.globalAlpha = 1; }
      x += w + r() * 6;
    }
  }, true, true);
}
/** star field for the night sky (points) */
export function starsGeo(n: number, seed: number): THREE.BufferGeometry {
  const r = prng(seed), p = new Float32Array(n * 3), c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = r() * Math.PI * 2, ph = Math.acos(0.15 + r() * 0.85), R = 900;
    p[i * 3] = Math.cos(th) * Math.sin(ph) * R; p[i * 3 + 1] = Math.cos(ph) * R; p[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * R;
    const b = 0.5 + r() * 0.5; c[i * 3] = b; c[i * 3 + 1] = b; c[i * 3 + 2] = b * (0.9 + r() * 0.2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g;
}
export function hexToColor(h: string) { return new THREE.Color(h); }
