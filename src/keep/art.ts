// Ashkeep — textures drawn on canvases at load time (no image files): each depth's walls (dressed ashlar, rough
// cave rock, old brick, rubble stone, oak panelling, red damask and velvet over a wainscot, frosted blocks, mossy
// blocks), its floor (flagstones, cobbles, packed earth, stone, planks, parquet, checkered marble, carpet, terracotta,
// moss), the stone vault overhead, plank doors with iron straps, twelve heraldic tapestries, six shields, the rugs, the
// straw and the puddles, the night through an arrow slit, the rune scrolls (a rune and a number in ink), the crown over
// the Great Gate, and the glows, flames, smoke and webs.
import * as THREE from "three";
import { Rng, hash, mix, shade } from "./core";
import { SYMBOLS } from "./symbols";
import type { World } from "./worlds";

const cache = new Map<string, THREE.Texture>();
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function tex(key: string, make: () => HTMLCanvasElement, repeat = false, mip = true, srgb = true): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit as THREE.CanvasTexture;
  const t = new THREE.CanvasTexture(make());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
export function disposeArt() { for (const t of cache.values()) t.dispose(); cache.clear(); }

/** speckle, stains and dirt over a whole canvas */
function grime(g: CanvasRenderingContext2D, w: number, h: number, r: Rng, k = 1) {
  for (let i = 0; i < 1400 * k; i++) {
    g.fillStyle = r.chance(0.5) ? `rgba(0,0,0,${r.range(0.02, 0.09)})` : `rgba(255,255,255,${r.range(0.01, 0.04)})`;
    g.fillRect(r.range(0, w), r.range(0, h), r.range(1, 3), r.range(1, 3));
  }
  for (let i = 0; i < 7 * k; i++) {
    const x = r.range(0, w), y = r.range(0, h), rr = r.range(10, 50);
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, `rgba(20,14,8,${r.range(0.08, 0.2)})`); gr.addColorStop(1, "rgba(20,14,8,0)");
    g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
}
function woodGrain(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, r: Rng, vertical = false) {
  g.fillStyle = col; g.fillRect(x, y, w, h);
  const n = vertical ? w / 2 : h / 2;
  for (let i = 0; i < n; i++) {
    g.strokeStyle = `rgba(0,0,0,${r.range(0.03, 0.12)})`; g.lineWidth = r.range(0.5, 1.5);
    g.beginPath();
    if (vertical) { const xx = x + r.range(0, w); g.moveTo(xx, y); g.bezierCurveTo(xx + r.range(-3, 3), y + h * 0.3, xx + r.range(-3, 3), y + h * 0.7, xx + r.range(-2, 2), y + h); }
    else { const yy = y + r.range(0, h); g.moveTo(x, yy); g.bezierCurveTo(x + w * 0.3, yy + r.range(-3, 3), x + w * 0.7, yy + r.range(-3, 3), x + w, yy + r.range(-2, 2)); }
    g.stroke();
  }
  if (r.chance(0.35)) { const kx = x + r.range(w * 0.2, w * 0.8), ky = y + r.range(h * 0.2, h * 0.8); g.fillStyle = "rgba(30,15,5,0.35)"; g.beginPath(); g.ellipse(kx, ky, vertical ? 2.5 : 5, vertical ? 5 : 2.5, 0, 0, Math.PI * 2); g.fill(); }
}
/** one dressed stone: a block with a lit top edge, a shadowed bottom edge and chisel marks */
function block(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, r: Rng, bevel = 3) {
  g.fillStyle = col; g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,240,220,0.07)"; g.fillRect(x, y, w, bevel); g.fillRect(x, y, bevel, h);
  g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(x, y + h - bevel, w, bevel); g.fillRect(x + w - bevel, y, bevel, h);
  for (let i = 0; i < (w * h) / 120; i++) { g.fillStyle = `rgba(0,0,0,${r.range(0.04, 0.12)})`; g.fillRect(x + r.range(2, w - 4), y + r.range(2, h - 4), r.range(1, 4), 1); }
  if (r.chance(0.18)) { g.strokeStyle = "rgba(0,0,0,0.3)"; g.lineWidth = 1; g.beginPath(); let cx = x + r.range(4, w - 4), cy = y + 2; g.moveTo(cx, cy); while (cy < y + h - 2) { cx += r.range(-5, 5); cy += r.range(4, 9); g.lineTo(cx, Math.min(cy, y + h - 2)); } g.stroke(); }
}
/** an irregular stone (rubble, cobbles, flags) */
function stoneBlob(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, col: string, r: Rng) {
  const n = 7;
  g.fillStyle = col; g.beginPath();
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, q = r.range(0.78, 1.05); const x = cx + Math.cos(a) * rx * q, y = cy + Math.sin(a) * ry * q; if (k === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.closePath(); g.fill();
  const gr = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.3, 1, cx, cy, Math.max(rx, ry));
  gr.addColorStop(0, "rgba(255,240,220,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0.25)");
  g.fillStyle = gr; g.fill();
}

// ---------------------------------------------------------------- walls: 256 × 512 px = 1.5 m × 3 m
export function wallTex(W: World, seed: number): THREE.CanvasTexture {
  return tex(`wall:${W.name}:${W.wall}:${seed % 3}`, () => {
    const w = 256, h = 512, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(seed, 11));
    const m = (y: number) => h - (y / 3) * h; // metres up the wall → canvas y
    const [a, b] = W.paper;
    const wainscot = W.wall === "damask" || W.wall === "velvet";
    const stoneWall = W.wall === "ashlar" || W.wall === "rough" || W.wall === "stone" || W.wall === "ice" || W.wall === "mossy" || W.wall === "brick";
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    if (W.wall === "ashlar" || W.wall === "mossy" || W.wall === "ice") {
      // dressed blocks in courses, the joints offset course by course
      g.fillStyle = shade(b, -0.45); g.fillRect(0, 0, w, h);
      const ch = 51.2;
      for (let row = 0; row * ch < h; row++) {
        let xx = (row % 2) * -64 - r.range(0, 20);
        while (xx < w) { const bw = r.chance(0.3) ? 64 : 128; block(g, xx + 2, row * ch + 2, bw - 4, ch - 4, mix(a, b, r.next()), r); xx += bw; }
      }
      if (W.wall === "mossy") {
        // moss climbing from the floor and seeping out of the joints, damp streaks
        for (let i = 0; i < 260; i++) { const x = r.range(0, w), y = h - Math.pow(r.next(), 1.8) * h * 0.85, rr = r.range(3, 16); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${r.int(50, 80)},${r.int(90, 120)},${r.int(30, 50)},${r.range(0.3, 0.6)})`); gr.addColorStop(1, "rgba(40,80,30,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
        for (let row = 1; row * ch < h; row++) { g.fillStyle = "rgba(60,100,40,0.35)"; for (let i = 0; i < 12; i++) g.fillRect(r.range(0, w), row * ch - 2, r.range(4, 18), 3); }
      }
      if (W.wall === "ice") {
        // frost on the faces, icicles hanging from the joints
        for (let i = 0; i < 120; i++) { const x = r.range(0, w), y = r.range(0, h), rr = r.range(6, 30); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(230,245,255,0.28)"); gr.addColorStop(1, "rgba(230,245,255,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
        for (let row = 1; row * ch < h; row++) for (let i = 0; i < 6; i++) { const x = r.range(0, w), l = r.range(6, 22); g.fillStyle = "rgba(220,240,255,0.6)"; g.beginPath(); g.moveTo(x - 3, row * ch); g.lineTo(x + 3, row * ch); g.lineTo(x, row * ch + l); g.fill(); }
      }
    } else if (W.wall === "rough") {
      // raw rock: lumps, fissures, the pick marks of whoever cut it
      g.fillStyle = shade(a, -0.2); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) stoneBlob(g, r.range(0, w), r.range(0, h), r.range(14, 46), r.range(12, 38), mix(a, b, r.next()), r);
      g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) { let x = r.range(0, w), y = r.range(0, h); g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += r.range(-14, 14); y += r.range(6, 20); g.lineTo(x, y); } g.stroke(); }
      for (let i = 0; i < 80; i++) { g.fillStyle = "rgba(0,0,0,0.18)"; const x = r.range(0, w), y = r.range(0, h); g.fillRect(x, y, r.range(4, 10), 1.5); }
    } else if (W.wall === "brick") {
      g.fillStyle = shade(a, -0.4); g.fillRect(0, 0, w, h);
      for (let row = 0, yy = 0; yy < h; row++, yy += 22) for (let xx = (row % 2) * -28; xx < w; xx += 56) { block(g, xx + 2, yy + 2, 52, 18, mix(a, b, r.next()), r, 2); }
    } else if (W.wall === "stone") {
      // rubble stone: rough rounded stones bedded in mortar
      g.fillStyle = shade(b, -0.35); g.fillRect(0, 0, w, h);
      for (let yy = 18; yy < h + 20; yy += 34) for (let xx = (Math.floor(yy / 34) % 2) * 20; xx < w + 30; xx += r.range(36, 56)) stoneBlob(g, xx, yy + r.range(-4, 4), r.range(17, 26), r.range(13, 17), mix(a, b, r.next()), r);
    } else if (W.wall === "planks") {
      // oak panelling: boards with frames
      for (let xx = 0; xx < w; xx += 32) { woodGrain(g, xx, 0, 30, h, mix(a, b, r.next()), r, true); g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(xx + 30, 0, 2, h); }
      for (const y of [m(2.2), m(1.1)]) { g.fillStyle = shade(W.trim, -0.3); g.fillRect(0, y, w, 8); g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(0, y, w, 2); }
    } else if (W.wall === "damask") {
      for (let yy = -40; yy < h; yy += 92) for (let xx = (Math.round(yy / 92) % 2) * 64 - 64; xx < w + 64; xx += 128) {
        g.save(); g.translate(xx + 64, yy + 46); g.fillStyle = b;
        g.beginPath(); g.moveTo(0, -40); g.bezierCurveTo(26, -24, 30, -6, 12, 6); g.bezierCurveTo(30, 18, 22, 36, 0, 44); g.bezierCurveTo(-22, 36, -30, 18, -12, 6); g.bezierCurveTo(-30, -6, -26, -24, 0, -40); g.fill();
        g.fillStyle = a; g.beginPath(); g.ellipse(0, 4, 7, 12, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = b; g.beginPath(); g.arc(0, 4, 3, 0, Math.PI * 2); g.fill();
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, -6); g.quadraticCurveTo(s * 40, -16, s * 46, 6); g.quadraticCurveTo(s * 34, 0, s * 14, 6); g.fill(); }
        g.restore();
      }
    } else if (W.wall === "velvet") {
      for (let xx = 0; xx < w; xx += 32) { const gr = g.createLinearGradient(xx, 0, xx + 32, 0); gr.addColorStop(0, shade(a, -0.35)); gr.addColorStop(0.5, shade(b, 0.18)); gr.addColorStop(1, shade(a, -0.35)); g.fillStyle = gr; g.fillRect(xx, 0, 32, h); }
    }
    if (wainscot) {
      // the oak wainscot, the rail and the skirting
      const top = m(1.0);
      woodGrain(g, 0, top, w, h - top, W.panel, r, true);
      for (let xx = 10; xx < w; xx += 128) {
        g.fillStyle = shade(W.panel, -0.3); g.fillRect(xx, top + 18, 108, h - top - 46);
        g.fillStyle = shade(W.panel, 0.08); g.fillRect(xx + 6, top + 24, 96, h - top - 58);
        g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(xx + 6, top + 24, 96, 3);
      }
      g.fillStyle = shade(W.trim, -0.35); g.fillRect(0, top - 8, w, 12);
      g.fillStyle = W.trim; g.globalAlpha = 0.7; g.fillRect(0, top - 8, w, 3); g.globalAlpha = 1;
      g.fillStyle = shade(W.panel, -0.45); g.fillRect(0, m(0.14), w, h - m(0.14));
    }
    if (stoneWall) {
      // a plinth course of bigger, darker stone along the floor
      g.fillStyle = shade(b, -0.5); g.fillRect(0, m(0.32), w, h - m(0.32));
      for (let xx = -r.range(0, 40); xx < w; xx += 96) block(g, xx + 2, m(0.32) + 2, 92, h - m(0.32) - 4, shade(mix(a, b, r.next()), -0.2), r);
    }
    // age: darker towards the floor and the vault, soot above where torches hang, water streaks
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(0,0,0,0.5)"); gr.addColorStop(0.2, "rgba(0,0,0,0)"); gr.addColorStop(0.78, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.38)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 4; k++) { const x = r.range(0, w), l = r.range(60, 220); const sg = g.createLinearGradient(0, 0, 0, l); sg.addColorStop(0, "rgba(20,14,8,0.28)"); sg.addColorStop(1, "rgba(20,14,8,0)"); g.fillStyle = sg; g.fillRect(x, 0, r.range(3, 9), l); }
    grime(g, w, h, r, 1.2);
    return C;
  }, true);
}

// ---------------------------------------------------------------- floors: 512 × 512 px = 4 m × 4 m
export function floorTex(W: World, seed: number): THREE.CanvasTexture {
  return tex(`floor:${W.name}:${W.floor}:${seed % 2}`, () => {
    const s = 512, C = canvas(s, s), g = C.getContext("2d")!, r = new Rng(hash(seed, 23));
    const [a, b] = W.floorCol;
    if (W.floor === "flag") {
      // big worn flagstones in rows of different widths
      g.fillStyle = shade(b, -0.5); g.fillRect(0, 0, s, s);
      for (let yy = 0; yy < s; yy += 128) {
        const rh = 128; let xx = -r.range(0, 80);
        while (xx < s) { const bw = r.range(90, 170); block(g, xx + 3, yy + 3, bw - 6, rh - 6, mix(a, b, r.next()), r, 4); xx += bw; }
      }
      for (let i = 0; i < 10; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(20, 60); const gg = g.createRadialGradient(x, y, 0, x, y, rr); gg.addColorStop(0, "rgba(255,240,220,0.05)"); gg.addColorStop(1, "rgba(255,240,220,0)"); g.fillStyle = gg; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    } else if (W.floor === "cobble") {
      g.fillStyle = shade(b, -0.5); g.fillRect(0, 0, s, s);
      for (let yy = 10; yy < s + 20; yy += 30) for (let xx = (Math.floor(yy / 30) % 2) * 16; xx < s + 20; xx += r.range(28, 38)) stoneBlob(g, xx, yy + r.range(-3, 3), r.range(12, 17), r.range(10, 13), mix(a, b, r.next()), r);
    } else if (W.floor === "dirt") {
      g.fillStyle = mix(a, b, 0.5); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 300; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(6, 40); const gg = g.createRadialGradient(x, y, 0, x, y, rr); gg.addColorStop(0, r.chance(0.5) ? "rgba(255,230,190,0.06)" : "rgba(0,0,0,0.1)"); gg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gg; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 120; i++) stoneBlob(g, r.range(0, s), r.range(0, s), r.range(2, 6), r.range(2, 5), mix("#6a6258", "#3a3430", r.next()), r);
      g.strokeStyle = "rgba(200,170,90,0.35)"; g.lineWidth = 1;
      for (let i = 0; i < 90; i++) { const x = r.range(0, s), y = r.range(0, s), an = r.range(0, Math.PI), l = r.range(6, 16); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); }
    } else if (W.floor === "stone") {
      g.fillStyle = shade(b, -0.45); g.fillRect(0, 0, s, s);
      for (let yy = 0; yy < s; yy += 85) { let xx = -r.range(0, 60); while (xx < s) { const bw = r.range(70, 130); g.fillStyle = mix(a, b, r.next()); g.beginPath(); g.moveTo(xx + 4 + r.range(0, 4), yy + 4); g.lineTo(xx + bw - 4, yy + 3 + r.range(0, 4)); g.lineTo(xx + bw - 3 - r.range(0, 4), yy + 81); g.lineTo(xx + 3, yy + 80 - r.range(0, 4)); g.fill(); xx += bw; } }
    } else if (W.floor === "planks") {
      for (let yy = 0; yy < s; yy += 32) { let xx = -r.range(0, 200); while (xx < s) { const l = r.range(140, 260); woodGrain(g, xx, yy, l, 31, mix(a, b, r.next()), r); g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(xx + l - 2, yy, 2, 32); g.fillStyle = "#1a1410"; g.fillRect(xx + 6, yy + 6, 3, 3); g.fillRect(xx + 6, yy + 22, 3, 3); xx += l; } g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, yy + 31, s, 1.5); }
    } else if (W.floor === "parquet") {
      const u = 32;
      for (let yy = 0; yy < s; yy += u * 2) for (let xx = 0; xx < s; xx += u * 2) for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
        const vx = xx + k * u, vy = yy + j * u, vert = (k + j) % 2 === 0;
        for (let q = 0; q < 4; q++) { if (vert) woodGrain(g, vx + q * 8, vy, 8, u, mix(a, b, r.next()), r, true); else woodGrain(g, vx, vy + q * 8, u, 8, mix(a, b, r.next()), r); }
        g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 1; g.strokeRect(vx, vy, u, u);
      }
    } else if (W.floor === "checker") {
      const u = 64;
      for (let yy = 0; yy < s; yy += u) for (let xx = 0; xx < s; xx += u) {
        const dark = ((xx + yy) / u) % 2 === 1;
        g.fillStyle = dark ? b : a; g.fillRect(xx, yy, u, u);
        g.strokeStyle = dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.12)"; g.lineWidth = 1;
        for (let v = 0; v < 3; v++) { g.beginPath(); let px = xx + r.range(0, u), py = yy + r.range(0, u); g.moveTo(px, py); for (let q = 0; q < 4; q++) { px += r.range(-18, 18); py += r.range(-18, 18); g.lineTo(px, py); } g.stroke(); }
      }
      g.strokeStyle = "rgba(0,0,0,0.3)"; for (let k = 0; k <= s; k += u) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, s); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(s, k); g.stroke(); }
    } else if (W.floor === "carpet") {
      g.fillStyle = a; g.fillRect(0, 0, s, s);
      for (let yy = 0; yy < s; yy += 64) for (let xx = 0; xx < s; xx += 64) {
        g.save(); g.translate(xx + 32, yy + 32); g.fillStyle = b; g.rotate(Math.PI / 4); g.fillRect(-16, -16, 32, 32); g.restore();
        g.fillStyle = "#c8a040"; g.globalAlpha = 0.5; g.beginPath(); g.arc(xx + 32, yy + 32, 5, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        g.fillStyle = shade(b, -0.2); for (const [dx, dy] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { g.beginPath(); g.arc(xx + dx, yy + dy, 4, 0, Math.PI * 2); g.fill(); }
      }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? "0,0,0" : "255,255,255"},${r.range(0.02, 0.06)})`; g.fillRect(r.range(0, s), r.range(0, s), 1, 2); }
    } else if (W.floor === "tiles") {
      // terracotta tiles, glazed ones here and there
      g.fillStyle = shade(b, -0.45); g.fillRect(0, 0, s, s);
      const u = 64;
      for (let yy = 0; yy < s; yy += u) for (let xx = 0; xx < s; xx += u) { block(g, xx + 2, yy + 2, u - 4, u - 4, r.chance(0.12) ? shade(a, 0.25) : mix(a, b, r.next()), r, 2); }
    } else if (W.floor === "moss") {
      g.fillStyle = shade(b, -0.2); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(6, 30); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, mix(a, "#4a7a3a", r.next() * 0.6)); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 40; i++) stoneBlob(g, r.range(0, s), r.range(0, s), r.range(6, 18), r.range(4, 12), mix("#5a5a50", "#3a3a34", r.next()), r);
    }
    grime(g, s, s, r, 1.5);
    return C;
  }, true);
}
/** the stone vault overhead: rough blocks in courses, soot, a rib every 2 m */
export function ceilTex(W: World): THREE.CanvasTexture {
  return tex(`ceil:${W.name}`, () => {
    const sz = 256, C = canvas(sz, sz), g = C.getContext("2d")!, r = new Rng(hash(W.root, 5));
    g.fillStyle = shade(W.ceil, -0.45); g.fillRect(0, 0, sz, sz);
    for (let row = 0; row < 8; row++) { let xx = (row % 2) * -24; while (xx < sz) { const bw = r.range(36, 64); block(g, xx + 1.5, row * 32 + 1.5, bw - 3, 29, shade(W.ceil, r.range(-0.12, 0.06)), r, 2); xx += bw; } }
    g.fillStyle = shade(W.ceil, -0.55); g.fillRect(0, 0, sz, 10); g.fillRect(0, sz / 2 - 5, sz, 10);
    for (let i = 0; i < 5; i++) { const x = r.range(0, sz), y = r.range(0, sz), rr = r.range(20, 60); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(0,0,0,0.35)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    return C;
  }, true);
}
/** a plank door with iron straps, studs and a ring pull */
export function doorTex(W: World): THREE.CanvasTexture {
  return tex(`door:${W.name}`, () => {
    const w = 128, h = 256, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(W.root, 3));
    const base = mix(W.panel, "#5a3a22", 0.45);
    for (let xx = 0; xx < w; xx += 21.33) { woodGrain(g, xx, 0, 21.33, h, mix(base, shade(base, -0.2), r.next()), r, true); g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(xx + 20, 0, 1.5, h); }
    const strap = (y: number) => {
      g.fillStyle = "#2a2624"; g.fillRect(0, y, w, 14); g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(0, y, w, 2);
      g.beginPath(); g.moveTo(w - 4, y); g.quadraticCurveTo(w - 30, y - 10, w - 40, y + 7); g.quadraticCurveTo(w - 30, y + 24, w - 4, y + 14); g.fill();
      for (let xx = 8; xx < w; xx += 18) { g.fillStyle = "#4a4440"; g.beginPath(); g.arc(xx, y + 7, 2.6, 0, Math.PI * 2); g.fill(); }
    };
    strap(36); strap(h - 60);
    g.strokeStyle = "#3a3430"; g.lineWidth = 4; g.beginPath(); g.arc(22, 130, 10, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#2a2624"; g.fillRect(16, 112, 12, 10);
    g.fillStyle = shade(base, -0.4); g.fillRect(0, h - 10, w, 10);
    grime(g, w, h, r, 0.6);
    return C;
  });
}

// ---------------------------------------------------------------- tapestries: 4 × 3 in one atlas (128 × 256 each)
export const PAINT_COLS = 4, PAINT_ROWS = 3, PAINT_W = 128, PAINT_H = 256;
const HERALD: [string, string, string][] = [
  ["#7a1414", "#d8b040", "#1a1a1a"], ["#14305a", "#e8e0c8", "#d8b040"], ["#1a4a24", "#d8b040", "#e8e0c8"], ["#3a1a4a", "#d8b040", "#e8e0c8"],
  ["#1a1a1a", "#c8c8c8", "#8a1414"], ["#6a3a10", "#f0e0a0", "#1a1a1a"], ["#7a1414", "#e8e0c8", "#14305a"], ["#14305a", "#d8b040", "#7a1414"],
  ["#2a2a2a", "#d8b040", "#7a1414"], ["#1a4a24", "#e8e0c8", "#1a1a1a"], ["#5a1a1a", "#c8c8c8", "#d8b040"], ["#2a1a3a", "#e8c860", "#3a6a8a"],
];
export function paintingTex(): THREE.CanvasTexture {
  return tex("tapestries", () => {
    // long banners: a rod at the top, a field and a charge, a border, a swallowtail or pointed foot, a fringe
    const cw = PAINT_W, ch = PAINT_H, C = canvas(cw * PAINT_COLS, ch * PAINT_ROWS), g = C.getContext("2d")!, r = new Rng(404);
    for (let k = 0; k < 12; k++) {
      const x0 = (k % PAINT_COLS) * cw, y0 = Math.floor(k / PAINT_COLS) * ch, cx = x0 + cw / 2;
      const [field, metal, tinct] = HERALD[k];
      const L = x0 + 10, R = x0 + cw - 10, T = y0 + 8, B = y0 + ch - 34;
      g.save();
      g.beginPath(); g.moveTo(L, T); g.lineTo(R, T); g.lineTo(R, B);
      if (k % 3 === 0) { g.lineTo(cx, B + 26); g.lineTo(L, B); } else if (k % 3 === 1) { g.lineTo(R - 14, B + 26); g.lineTo(cx, B + 4); g.lineTo(L + 14, B + 26); g.lineTo(L, B); } else { g.lineTo(L, B); }
      g.closePath();
      g.fillStyle = field; g.fill(); g.clip();
      // the division
      g.fillStyle = shade(field, -0.25);
      switch (k % 6) {
        case 0: g.fillRect(cx, T, cw, ch); break;
        case 1: g.beginPath(); g.moveTo(L, B - 30); g.lineTo(cx, B - 90); g.lineTo(R, B - 30); g.lineTo(R, B - 10); g.lineTo(cx, B - 70); g.lineTo(L, B - 10); g.fill(); break;
        case 2: g.fillRect(cx - 9, T, 18, ch); g.fillRect(L, y0 + 92, cw, 18); break;
        case 3: g.save(); g.translate(cx, y0 + 110); g.rotate(0.6); g.fillRect(-12, -200, 24, 400); g.restore(); break;
        case 4: g.fillRect(L, T, (R - L) / 2, 100); g.fillRect(cx, T + 100, (R - L) / 2, 120); break;
        default: for (let yy = T; yy < B + 30; yy += 28) g.fillRect(L, yy, cw, 12);
      }
      // the charge
      g.fillStyle = metal; g.strokeStyle = tinct; g.lineWidth = 2;
      const cy = y0 + 104;
      switch (k) {
        case 0: case 7: { // a crown
          g.beginPath(); g.moveTo(cx - 30, cy + 16); g.lineTo(cx - 30, cy - 10); g.lineTo(cx - 15, cy + 2); g.lineTo(cx, cy - 20); g.lineTo(cx + 15, cy + 2); g.lineTo(cx + 30, cy - 10); g.lineTo(cx + 30, cy + 16); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = tinct; for (const dx of [-18, 0, 18]) { g.beginPath(); g.arc(cx + dx, cy + 9, 3, 0, Math.PI * 2); g.fill(); }
          break;
        }
        case 1: case 8: { // a tower
          g.fillRect(cx - 18, cy - 12, 36, 44); for (let i = 0; i < 4; i++) g.fillRect(cx - 22 + i * 13, cy - 24, 8, 14);
          g.fillStyle = tinct; g.beginPath(); g.moveTo(cx - 7, cy + 32); g.lineTo(cx - 7, cy + 14); g.arc(cx, cy + 14, 7, Math.PI, 0); g.lineTo(cx + 7, cy + 32); g.fill();
          break;
        }
        case 2: case 9: { // a key
          g.beginPath(); g.arc(cx, cy - 22, 13, 0, Math.PI * 2); g.fill(); g.fillStyle = field; g.beginPath(); g.arc(cx, cy - 22, 6, 0, Math.PI * 2); g.fill();
          g.fillStyle = metal; g.fillRect(cx - 4, cy - 10, 8, 52); g.fillRect(cx + 4, cy + 26, 14, 7); g.fillRect(cx + 4, cy + 36, 10, 6);
          break;
        }
        case 3: case 10: { // crossed swords
          for (const s of [-1, 1]) { g.save(); g.translate(cx, cy); g.rotate(s * 0.62); g.fillRect(-3, -44, 6, 74); g.fillRect(-12, 22, 24, 5); g.fillStyle = tinct; g.fillRect(-2.5, 27, 5, 12); g.fillStyle = metal; g.restore(); }
          break;
        }
        case 4: case 11: { // a crescent and a star
          g.beginPath(); g.arc(cx, cy, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = shade(field, k === 4 ? 0 : -0.25); g.beginPath(); g.arc(cx + 11, cy - 4, 22, 0, Math.PI * 2); g.fill();
          g.fillStyle = metal; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 4 : 10; const x = cx + 16 + Math.cos(a) * rr, y = cy - 34 + Math.sin(a) * rr; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.fill();
          break;
        }
        default: { // a beast's head: a stag's antlers over a shield-round
          g.beginPath(); g.ellipse(cx, cy + 6, 16, 22, 0, 0, Math.PI * 2); g.fill();
          g.lineWidth = 5; g.strokeStyle = metal;
          for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 8, cy - 12); g.lineTo(cx + s * 26, cy - 40); g.moveTo(cx + s * 18, cy - 26); g.lineTo(cx + s * 34, cy - 26); g.moveTo(cx + s * 22, cy - 33); g.lineTo(cx + s * 16, cy - 46); g.stroke(); }
          g.fillStyle = tinct; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 7, cy, 2.5, 0, Math.PI * 2); g.fill(); }
        }
      }
      // a border, folds, wear
      g.strokeStyle = metal; g.lineWidth = 3; g.globalAlpha = 0.85; g.strokeRect(L + 6, T + 6, R - L - 12, B - T + 8); g.globalAlpha = 1;
      for (let i = 0; i < 4; i++) { const fx = L + ((i + 0.5) / 4) * (R - L); const fg = g.createLinearGradient(fx - 12, 0, fx + 12, 0); fg.addColorStop(0, "rgba(0,0,0,0)"); fg.addColorStop(0.5, "rgba(0,0,0,0.22)"); fg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = fg; g.fillRect(fx - 12, T, 24, ch); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${r.range(0.03, 0.12)})`; g.fillRect(x0 + r.range(0, cw), y0 + r.range(0, ch), r.range(1, 3), r.range(1, 3)); }
      const vg = g.createLinearGradient(0, T, 0, B + 30); vg.addColorStop(0, "rgba(0,0,0,0.25)"); vg.addColorStop(0.3, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.35)"); g.fillStyle = vg; g.fillRect(x0, y0, cw, ch);
      g.restore();
      // the rod and its finials
      g.fillStyle = "#3a2a1a"; g.fillRect(x0 + 2, y0 + 2, cw - 4, 8);
      g.fillStyle = "#c89a3a"; g.beginPath(); g.arc(x0 + 5, y0 + 6, 5, 0, Math.PI * 2); g.arc(x0 + cw - 5, y0 + 6, 5, 0, Math.PI * 2); g.fill();
      // the fringe along a straight foot
      if (k % 3 === 2) { g.fillStyle = metal; for (let xx = L; xx < R; xx += 4) g.fillRect(xx, B, 2, 12 + r.range(0, 4)); }
    }
    return C;
  }, false, true);
}
/** six shields (a 3 × 2 atlas of 128 × 160): heater shields with their arms, rivets round the rim */
export function shieldTex(): THREE.CanvasTexture {
  return tex("shields", () => {
    const cw = 128, ch = 160, C = canvas(cw * 3, ch * 2), g = C.getContext("2d")!, r = new Rng(808);
    for (let k = 0; k < 6; k++) {
      const x0 = (k % 3) * cw, y0 = Math.floor(k / 3) * ch, cx = x0 + cw / 2;
      const [field, metal] = HERALD[(k * 5 + 2) % 12];
      const path = () => { g.beginPath(); g.moveTo(x0 + 10, y0 + 10); g.lineTo(x0 + cw - 10, y0 + 10); g.lineTo(x0 + cw - 10, y0 + 70); g.quadraticCurveTo(x0 + cw - 14, y0 + 128, cx, y0 + ch - 8); g.quadraticCurveTo(x0 + 14, y0 + 128, x0 + 10, y0 + 70); g.closePath(); };
      g.save(); path(); g.fillStyle = field; g.fill(); g.clip();
      g.fillStyle = metal;
      switch (k) {
        case 0: g.fillRect(cx - 10, y0, 20, ch); g.fillRect(x0, y0 + 50, cw, 20); break;
        case 1: g.beginPath(); g.moveTo(x0, y0 + 110); g.lineTo(cx, y0 + 40); g.lineTo(x0 + cw, y0 + 110); g.lineTo(x0 + cw, y0 + 135); g.lineTo(cx, y0 + 65); g.lineTo(x0, y0 + 135); g.fill(); break;
        case 2: g.fillRect(x0, y0, cw / 2, ch / 2); g.fillRect(cx, y0 + ch / 2, cw / 2, ch / 2); break;
        case 3: g.save(); g.translate(cx, y0 + 70); g.rotate(-0.7); g.fillRect(-12, -120, 24, 240); g.restore(); break;
        case 4: for (let i = 0; i < 3; i++) { const yy = y0 + 32 + i * 34; g.beginPath(); g.moveTo(cx - 18, yy); g.lineTo(cx + 18, yy); g.lineTo(cx, yy + 22); g.fill(); } break;
        default: g.beginPath(); g.arc(cx, y0 + 70, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = field; g.beginPath(); g.arc(cx, y0 + 70, 14, 0, Math.PI * 2); g.fill();
      }
      const sh = g.createLinearGradient(x0, y0, x0 + cw, y0 + ch); sh.addColorStop(0, "rgba(255,255,255,0.18)"); sh.addColorStop(0.5, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,0.4)"); g.fillStyle = sh; g.fillRect(x0, y0, cw, ch);
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${r.range(0.05, 0.15)})`; g.fillRect(x0 + r.range(0, cw), y0 + r.range(0, ch), r.range(1, 4), 1); }
      g.restore();
      path(); g.strokeStyle = "#5a5450"; g.lineWidth = 6; g.stroke();
      g.fillStyle = "#8a8480"; for (let i = 0; i < 8; i++) { const t = i / 7; g.beginPath(); g.arc(x0 + 16 + t * (cw - 32), y0 + 16, 2.5, 0, Math.PI * 2); g.fill(); }
    }
    return C;
  }, false, true);
}
/** the floor dressing (a 3 × 2 atlas of 256 × 256): four rugs, a spread of straw, a puddle */
export function rugTex(): THREE.CanvasTexture {
  return tex("rugs", () => {
    const sz = 256, C = canvas(sz * 3, sz * 2), g = C.getContext("2d")!, r = new Rng(77);
    const rugs: [string, string, string][] = [["#6a1a14", "#c89a3a", "#1a1a2a"], ["#1a2a4a", "#c8b070", "#6a1a14"], ["#2a3a1a", "#c89a3a", "#3a1a14"], ["#4a2a14", "#d8c08a", "#1a2a3a"]];
    for (let k = 0; k < 4; k++) {
      const x0 = (k % 3) * sz, y0 = Math.floor(k / 3) * sz, [f, bd, acc] = rugs[k];
      g.fillStyle = f; g.fillRect(x0 + 6, y0 + 6, sz - 12, sz - 12);
      g.strokeStyle = bd; g.lineWidth = 10; g.strokeRect(x0 + 20, y0 + 20, sz - 40, sz - 40);
      g.strokeStyle = acc; g.lineWidth = 4; g.strokeRect(x0 + 34, y0 + 34, sz - 68, sz - 68);
      g.fillStyle = bd; g.save(); g.translate(x0 + sz / 2, y0 + sz / 2); g.rotate(Math.PI / 4); g.fillRect(-40, -40, 80, 80); g.fillStyle = acc; g.fillRect(-22, -22, 44, 44); g.restore();
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? "0,0,0" : "255,255,255"},${r.range(0.03, 0.08)})`; g.fillRect(x0 + r.range(6, sz - 6), y0 + r.range(6, sz - 6), 1, 2); }
      g.fillStyle = bd; for (let xx = x0 + 8; xx < x0 + sz - 8; xx += 5) { g.fillRect(xx, y0, 2, 7); g.fillRect(xx, y0 + sz - 7, 2, 7); }
      const wr = g.createRadialGradient(x0 + sz / 2, y0 + sz / 2, 40, x0 + sz / 2, y0 + sz / 2, sz * 0.7); wr.addColorStop(0, "rgba(0,0,0,0)"); wr.addColorStop(1, "rgba(0,0,0,0.45)"); g.fillStyle = wr; g.fillRect(x0 + 6, y0 + 6, sz - 12, sz - 12);
    }
    // straw strewn across the floor
    { const x0 = sz, y0 = sz; for (let i = 0; i < 900; i++) { const cx = x0 + sz / 2 + r.range(-1, 1) * r.range(0, sz * 0.45), cy = y0 + sz / 2 + r.range(-1, 1) * r.range(0, sz * 0.45), an = r.range(0, Math.PI), l = r.range(8, 22); g.strokeStyle = r.pick(["rgba(200,170,90,0.85)", "rgba(170,140,70,0.85)", "rgba(220,190,110,0.8)"]); g.lineWidth = r.range(1, 2.2); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(an) * l, cy + Math.sin(an) * l); g.stroke(); } }
    // a puddle: dark water with a pale sheen at its edge
    { const x0 = sz * 2, y0 = sz; for (let q = 0; q < 6; q++) { const x = x0 + sz / 2 + r.range(-40, 40), y = y0 + sz / 2 + r.range(-40, 40), rr = r.range(40, 85); const gr = g.createRadialGradient(x, y, rr * 0.2, x, y, rr); gr.addColorStop(0, "rgba(10,14,18,0.75)"); gr.addColorStop(0.85, "rgba(30,40,50,0.6)"); gr.addColorStop(1, "rgba(120,140,160,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rr, rr * r.range(0.55, 1), r.range(0, 3), 0, Math.PI * 2); g.fill(); } }
    return C;
  });
}
/** the night through an arrow slit: a narrow opening in the stone, the sky, the moon or the rain */
export function windowTex(storm: boolean): THREE.CanvasTexture {
  return tex(`slit:${storm}`, () => {
    const w = 64, h = 192, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(storm ? 3 : 5);
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#0a1020"); sky.addColorStop(0.7, "#1e2a40"); sky.addColorStop(1, "#2a3448");
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (!storm) { const mg = g.createRadialGradient(40, 40, 4, 40, 40, 40); mg.addColorStop(0, "rgba(220,230,255,0.9)"); mg.addColorStop(0.25, "rgba(200,220,255,0.35)"); mg.addColorStop(1, "rgba(200,220,255,0)"); g.fillStyle = mg; g.fillRect(0, 0, w, h); }
    g.fillStyle = "#05070c"; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - 40); g.lineTo(20, h - 60); g.lineTo(34, h - 44); g.lineTo(50, h - 70); g.lineTo(w, h - 50); g.lineTo(w, h); g.fill();
    g.strokeStyle = "rgba(180,200,230,0.22)"; g.lineWidth = 1;
    for (let q = 0; q < 30; q++) { const x = r.range(0, w), y = r.range(0, h), l = r.range(6, 18); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.5, y + l); g.stroke(); }
    return C;
  });
}
/** a rune scroll: a rune and a number in ink on old parchment, rolled at both ends */
export function noteTex(sym: number, digit: number): THREE.CanvasTexture {
  return tex(`note:${sym}:${digit}`, () => {
    const w = 128, h = 160, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(sym, digit, 3));
    g.fillStyle = "#e8d8a8"; g.fillRect(10, 14, w - 20, h - 28);
    const vg = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 90); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(110,70,20,0.45)"); g.fillStyle = vg; g.fillRect(10, 14, w - 20, h - 28);
    for (const y of [4, h - 22]) { const rg = g.createLinearGradient(0, y, 0, y + 18); rg.addColorStop(0, "#a8885a"); rg.addColorStop(0.5, "#f0e0b8"); rg.addColorStop(1, "#8a6a40"); g.fillStyle = rg; g.fillRect(4, y, w - 8, 18); g.fillStyle = "#5a3a1a"; g.fillRect(0, y + 5, 6, 8); g.fillRect(w - 6, y + 5, 6, 8); }
    g.save(); g.translate(w / 2 - 27, 24); g.scale(0.54, 0.54); g.fillStyle = "#5a1410"; g.fill(new Path2D(SYMBOLS[sym].d), SYMBOLS[sym].evenodd ? "evenodd" : "nonzero"); g.restore();
    g.fillStyle = "#1a120a"; g.font = "bold 58px Georgia, 'Times New Roman', serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(digit), w / 2, 108);
    g.strokeStyle = "rgba(40,20,10,0.45)"; g.lineWidth = 1.2; for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(22, 128 + k * 5); g.lineTo(w - 24 - r.range(0, 30), 128 + k * 5 + r.range(-1, 1)); g.stroke(); }
    grime(g, w, h, r, 0.15);
    return C;
  });
}
export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.22, "rgba(255,255,255,0.5)"); gr.addColorStop(0.55, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
export function flameTex(): THREE.CanvasTexture {
  return tex("flame", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 40, 0, 32, 40, 26);
    gr.addColorStop(0, "rgba(255,255,240,1)"); gr.addColorStop(0.3, "rgba(255,220,140,0.9)"); gr.addColorStop(0.7, "rgba(255,140,40,0.35)"); gr.addColorStop(1, "rgba(255,80,0,0)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(44, 24, 54, 34, 50, 46); g.bezierCurveTo(46, 60, 18, 60, 14, 46); g.bezierCurveTo(10, 34, 20, 24, 32, 4); g.fill();
    return C;
  }, false, false);
}
export function smokeTex(): THREE.CanvasTexture {
  return tex("smoke", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!, r = new Rng(9);
    for (let i = 0; i < 14; i++) { const x = 32 + r.range(-12, 12), y = 32 + r.range(-12, 12), rr = r.range(8, 20); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(255,255,255,0.3)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    return C;
  }, false, false);
}
export function webTex(): THREE.CanvasTexture {
  return tex("web", () => {
    const s = 128, C = canvas(s, s), g = C.getContext("2d")!, r = new Rng(13);
    g.strokeStyle = "rgba(230,230,230,0.55)"; g.lineWidth = 1;
    const spokes = 7;
    for (let k = 0; k <= spokes; k++) { const a = (k / spokes) * (Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 1.3, Math.sin(a) * s * 1.3); g.stroke(); }
    for (let rr = 12; rr < s * 1.2; rr += r.range(9, 15)) { g.beginPath(); for (let k = 0; k <= spokes; k++) { const a = (k / spokes) * (Math.PI / 2), q = rr * r.range(0.92, 1.05); const x = Math.cos(a) * q, y = Math.sin(a) * q; if (k === 0) g.moveTo(x, y); else g.quadraticCurveTo(Math.cos(a - 0.1) * q * 0.9, Math.sin(a - 0.1) * q * 0.9, x, y); } g.stroke(); }
    return C;
  }, false, true);
}
/** the crown over the Great Gate */
export function sigilTex(): THREE.CanvasTexture {
  return tex("crown", () => {
    const s = 128, C = canvas(s, s), g = C.getContext("2d")!;
    g.strokeStyle = "#ffffff"; g.lineWidth = 5; g.lineJoin = "round"; g.shadowColor = "#ffffff"; g.shadowBlur = 10;
    g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(30, 86); g.lineTo(26, 44); g.lineTo(46, 62); g.lineTo(64, 32); g.lineTo(82, 62); g.lineTo(102, 44); g.lineTo(98, 86); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(32, 96); g.lineTo(96, 96); g.stroke();
    for (const [x, y] of [[26, 40], [64, 27], [102, 40]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke(); }
    return C;
  }, false, true);
}
/** the planks nailed across a door you can't use */
export function boardTex(): THREE.CanvasTexture {
  return tex("boards", () => {
    const w = 128, h = 32, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(21);
    woodGrain(g, 0, 0, w, h, "#4a3420", r);
    g.fillStyle = "#1a1a1a"; for (const x of [8, w - 12]) { g.beginPath(); g.arc(x, h / 2, 2.5, 0, Math.PI * 2); g.fill(); }
    return C;
  });
}
