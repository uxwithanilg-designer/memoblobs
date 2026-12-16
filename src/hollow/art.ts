// Hollowmere Grand — textures drawn on canvases at load time (no image files): each wing's walls (a wooden wainscot and
// chair rail under damask or striped wallpaper, or bare brick, stone blocks, tiles, boards, velvet or greenhouse glass,
// all stained and dusty), its floor (planks, parquet, checker marble, flagstones, a patterned carpet, tiles, moss), the
// beamed ceiling, the panelled doors, the brass lift doors, twelve old paintings, rugs, moonlit rainy windows, the torn
// guest-book pages (a symbol and a number in ink on old paper), and the glows, flames, smoke, dust and cobwebs.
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

// ---------------------------------------------------------------- walls: 256 × 512 px = 1.5 m × 3 m
export function wallTex(W: World, seed: number): THREE.CanvasTexture {
  return tex(`wall:${W.name}:${seed % 3}`, () => {
    const w = 256, h = 512, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(seed, 11));
    const m = (y: number) => h - (y / 3) * h; // metres up the wall → canvas y
    const [a, b] = W.paper;
    const wainscot = W.wall === "damask" || W.wall === "stripes" || W.wall === "velvet";
    // the upper wall
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    if (W.wall === "damask") {
      for (let yy = -40; yy < h; yy += 92) for (let xx = (Math.round(yy / 92) % 2) * 64 - 64; xx < w + 64; xx += 128) {
        g.save(); g.translate(xx + 64, yy + 46); g.fillStyle = b;
        g.beginPath(); g.moveTo(0, -40); g.bezierCurveTo(26, -24, 30, -6, 12, 6); g.bezierCurveTo(30, 18, 22, 36, 0, 44); g.bezierCurveTo(-22, 36, -30, 18, -12, 6); g.bezierCurveTo(-30, -6, -26, -24, 0, -40); g.fill();
        g.fillStyle = a; g.beginPath(); g.ellipse(0, 4, 7, 12, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = b; g.beginPath(); g.arc(0, 4, 3, 0, Math.PI * 2); g.fill();
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, -6); g.quadraticCurveTo(s * 40, -16, s * 46, 6); g.quadraticCurveTo(s * 34, 0, s * 14, 6); g.fill(); }
        g.restore();
      }
    } else if (W.wall === "stripes") {
      for (let xx = 0; xx < w; xx += 64) { g.fillStyle = b; g.fillRect(xx + 8, 0, 28, h); g.fillStyle = shade(W.trim, -0.2); g.globalAlpha = 0.5; g.fillRect(xx + 46, 0, 3, h); g.fillRect(xx + 54, 0, 1.5, h); g.globalAlpha = 1; }
    } else if (W.wall === "velvet") {
      for (let xx = 0; xx < w; xx += 32) { const gr = g.createLinearGradient(xx, 0, xx + 32, 0); gr.addColorStop(0, shade(a, -0.35)); gr.addColorStop(0.5, b === a ? shade(a, 0.15) : shade(a, 0.18)); gr.addColorStop(1, shade(a, -0.35)); g.fillStyle = gr; g.fillRect(xx, 0, 32, h); }
    } else if (W.wall === "brick") {
      g.fillStyle = shade(a, -0.35); g.fillRect(0, 0, w, h);
      for (let row = 0, yy = 0; yy < h; row++, yy += 22) for (let xx = (row % 2) * -28; xx < w; xx += 56) { g.fillStyle = mix(a, b, r.next()); g.fillRect(xx + 2, yy + 2, 52, 18); g.fillStyle = "rgba(0,0,0,0.15)"; g.fillRect(xx + 2, yy + 16, 52, 4); }
    } else if (W.wall === "stone") {
      g.fillStyle = shade(a, -0.4); g.fillRect(0, 0, w, h);
      for (let yy = 0; yy < h; yy += 64) { let xx = -r.range(0, 60); while (xx < w) { const bw = r.range(60, 110); g.fillStyle = mix(a, b, r.next()); g.fillRect(xx + 3, yy + 3, bw - 6, 58); g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(xx + 3, yy + 3, bw - 6, 4); xx += bw; } }
    } else if (W.wall === "tiles") {
      g.fillStyle = shade(a, 0.05); g.fillRect(0, 0, w, h);
      g.fillStyle = shade(a, -0.15);
      for (let yy = m(1.6); yy < h; yy += 32) for (let xx = 0; xx < w; xx += 32) { g.fillStyle = mix(a, b, r.range(0, 0.6)); g.fillRect(xx + 1.5, yy + 1.5, 29, 29); }
      g.fillStyle = shade(b, -0.2); g.fillRect(0, m(1.62), w, 10);
    } else if (W.wall === "planks") {
      for (let xx = 0; xx < w; xx += 32) { woodGrain(g, xx, 0, 30, h, mix(a, b, r.next()), r, true); g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(xx + 30, 0, 2, h); }
    } else if (W.wall === "glass") {
      g.fillStyle = shade(a, -0.3); g.fillRect(0, 0, w, h);
      for (let yy = 0; yy < h; yy += 128) for (let xx = 0; xx < w; xx += 128) {
        const gr = g.createLinearGradient(xx, yy, xx + 128, yy + 128); gr.addColorStop(0, shade(b, 0.1)); gr.addColorStop(1, shade(a, -0.2)); g.fillStyle = gr; g.fillRect(xx + 6, yy + 6, 116, 116);
        g.fillStyle = "rgba(200,255,230,0.06)"; g.beginPath(); g.moveTo(xx + 20, yy + 10); g.lineTo(xx + 50, yy + 10); g.lineTo(xx + 10, yy + 70); g.lineTo(xx + 10, yy + 40); g.fill();
      }
      g.strokeStyle = shade(W.trim, -0.3); g.lineWidth = 7; for (let xx = 0; xx <= w; xx += 128) { g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, h); g.stroke(); } for (let yy = 0; yy <= h; yy += 128) { g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); }
      // vines
      g.strokeStyle = "#1e4a24"; g.lineWidth = 3;
      for (let k = 0; k < 5; k++) { let x = r.range(0, w), y = h; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 14; s++) { x += r.range(-14, 14); y -= r.range(14, 30); g.lineTo(x, y); g.fillStyle = "#2a6a30"; g.fillRect(x - 4, y - 2, 7, 5); } g.stroke(); }
    }
    if (wainscot) {
      // the wooden wainscot, the chair rail and the skirting
      const top = m(1.0);
      woodGrain(g, 0, top, w, h - top, W.panel, r, true);
      for (let xx = 10; xx < w; xx += 128) {
        g.fillStyle = shade(W.panel, -0.3); g.fillRect(xx, top + 18, 108, h - top - 46);
        g.fillStyle = shade(W.panel, 0.08); g.fillRect(xx + 6, top + 24, 96, h - top - 58);
        g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(xx + 6, top + 24, 96, 3);
      }
      g.fillStyle = shade(W.trim, -0.35); g.fillRect(0, top - 8, w, 12);
      g.fillStyle = W.trim; g.globalAlpha = 0.7; g.fillRect(0, top - 8, w, 3); g.globalAlpha = 1;
    }
    // skirting and crown moulding
    g.fillStyle = shade(W.panel, -0.45); g.fillRect(0, m(0.14), w, h - m(0.14));
    g.fillStyle = shade(W.trim, -0.4); g.fillRect(0, m(0.15), w, 3);
    g.fillStyle = shade(W.panel, -0.3); g.fillRect(0, 0, w, h - m(2.86));
    g.fillStyle = shade(W.trim, -0.2); g.fillRect(0, h - m(2.86) - 4, w, 4);
    // age: darker towards the floor and the ceiling, water streaks, peeling
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(0,0,0,0.45)"); gr.addColorStop(0.18, "rgba(0,0,0,0)"); gr.addColorStop(0.75, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,0.35)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 4; k++) { const x = r.range(0, w), l = r.range(60, 220); const sg = g.createLinearGradient(0, 0, 0, l); sg.addColorStop(0, "rgba(30,20,10,0.25)"); sg.addColorStop(1, "rgba(30,20,10,0)"); g.fillStyle = sg; g.fillRect(x, h - m(2.86), r.range(3, 9), l); }
    if (wainscot) for (let k = 0; k < 3; k++) { if (!r.chance(0.6)) continue; const x = r.range(0, w - 30), y = r.range(m(2.6), m(1.3)); g.fillStyle = shade(a, -0.45); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(10, 30), y + r.range(-6, 6)); g.lineTo(x + r.range(5, 25), y + r.range(15, 40)); g.closePath(); g.fill(); }
    grime(g, w, h, r, 1.2);
    return C;
  }, true);
}

// ---------------------------------------------------------------- floors: 512 × 512 px = 4 m × 4 m
export function floorTex(W: World, seed: number): THREE.CanvasTexture {
  return tex(`floor:${W.name}:${seed % 2}`, () => {
    const s = 512, C = canvas(s, s), g = C.getContext("2d")!, r = new Rng(hash(seed, 23));
    const [a, b] = W.floorCol;
    if (W.floor === "planks") {
      for (let yy = 0; yy < s; yy += 26) { let xx = -r.range(0, 200); while (xx < s) { const l = r.range(140, 260); woodGrain(g, xx, yy, l, 25, mix(a, b, r.next()), r); g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(xx + l - 2, yy, 2, 26); xx += l; } g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, yy + 25, s, 1.5); }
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
    } else if (W.floor === "stone") {
      g.fillStyle = shade(b, -0.45); g.fillRect(0, 0, s, s);
      for (let yy = 0; yy < s; yy += 85) { let xx = -r.range(0, 60); while (xx < s) { const bw = r.range(70, 130); g.fillStyle = mix(a, b, r.next()); g.beginPath(); g.moveTo(xx + 4 + r.range(0, 4), yy + 4); g.lineTo(xx + bw - 4, yy + 3 + r.range(0, 4)); g.lineTo(xx + bw - 3 - r.range(0, 4), yy + 81); g.lineTo(xx + 3, yy + 80 - r.range(0, 4)); g.fill(); xx += bw; } }
    } else if (W.floor === "carpet") {
      g.fillStyle = a; g.fillRect(0, 0, s, s);
      for (let yy = 0; yy < s; yy += 64) for (let xx = 0; xx < s; xx += 64) {
        g.save(); g.translate(xx + 32, yy + 32); g.fillStyle = b; g.rotate(Math.PI / 4); g.fillRect(-16, -16, 32, 32); g.restore();
        g.fillStyle = shade(a, 0.25); g.beginPath(); g.arc(xx + 32, yy + 32, 5, 0, Math.PI * 2); g.fill();
        g.fillStyle = shade(b, -0.2); for (const [dx, dy] of [[0, 0], [64, 0], [0, 64], [64, 64]]) { g.beginPath(); g.arc(xx + dx, yy + dy, 4, 0, Math.PI * 2); g.fill(); }
      }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? "0,0,0" : "255,255,255"},${r.range(0.02, 0.06)})`; g.fillRect(r.range(0, s), r.range(0, s), 1, 2); }
    } else if (W.floor === "tiles") {
      g.fillStyle = shade(b, -0.4); g.fillRect(0, 0, s, s);
      const u = 32;
      for (let yy = 0; yy < s; yy += u) for (let xx = 0; xx < s; xx += u) { g.fillStyle = mix(a, b, (xx / u + yy / u) % 2 === 0 ? r.range(0, 0.3) : r.range(0.5, 1)); g.fillRect(xx + 1.5, yy + 1.5, u - 3, u - 3); }
    } else if (W.floor === "moss") {
      g.fillStyle = shade(b, -0.2); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(6, 30); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, mix(a, "#4a7a3a", r.next() * 0.6)); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 40; i++) { g.fillStyle = mix("#5a5a50", "#3a3a34", r.next()); g.beginPath(); g.ellipse(r.range(0, s), r.range(0, s), r.range(6, 18), r.range(4, 12), r.range(0, 3), 0, Math.PI * 2); g.fill(); }
    }
    grime(g, s, s, r, 1.5);
    return C;
  }, true);
}
export function ceilTex(W: World): THREE.CanvasTexture {
  return tex(`ceil:${W.name}`, () => {
    const s = 256, C = canvas(s, s), g = C.getContext("2d")!, r = new Rng(hash(W.root, 5));
    g.fillStyle = W.ceil; g.fillRect(0, 0, s, s);
    grime(g, s, s, r, 1);
    for (let xx = 0; xx < s; xx += 96) woodGrain(g, xx, 0, 22, s, shade(W.ceil, -0.25), r, true);
    return C;
  }, true);
}
export function doorTex(W: World, exit = false): THREE.CanvasTexture {
  return tex(`door:${W.name}:${exit}`, () => {
    const w = 128, h = 256, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(W.root, exit ? 9 : 3));
    const base = exit ? "#2a1408" : shade(W.panel, 0.1);
    woodGrain(g, 0, 0, w, h, base, r, true);
    const panels = [[14, 14, 44, 100], [70, 14, 44, 100], [14, 130, 44, 110], [70, 130, 44, 110]];
    for (const [x, y, pw, ph] of panels) { g.fillStyle = shade(base, -0.35); g.fillRect(x, y, pw, ph); g.fillStyle = shade(base, 0.12); g.fillRect(x + 5, y + 5, pw - 10, ph - 10); g.fillStyle = "rgba(255,255,255,0.07)"; g.fillRect(x + 5, y + 5, pw - 10, 2); }
    if (exit) { g.strokeStyle = "#b8904a"; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); }
    grime(g, w, h, r, 0.5);
    return C;
  });
}

/** a lift door: brushed brass with an engraved art-deco sunburst */
export function liftTex(): THREE.CanvasTexture {
  return tex("lift", () => {
    const w = 64, h = 256, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(77);
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#8a6428"); gr.addColorStop(0.5, "#d8b062"); gr.addColorStop(1, "#9a7232");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? "255,240,200" : "60,40,10"},${r.range(0.03, 0.09)})`; g.fillRect(r.range(0, w), r.range(0, h), r.range(4, 20), 1); }
    g.strokeStyle = "rgba(60,36,8,0.75)"; g.lineWidth = 2;
    g.strokeRect(5, 5, w - 10, h - 10); g.strokeRect(10, 10, w - 20, h - 20);
    for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w / 2, 150); g.lineTo(12 + (i / 6) * (w - 24), 40); g.stroke(); }
    g.beginPath(); g.arc(w / 2, 150, 14, Math.PI, 0); g.stroke();
    for (let y = 175; y < 240; y += 12) { g.beginPath(); g.moveTo(14, y); g.lineTo(w - 14, y); g.stroke(); }
    return C;
  });
}

// ---------------------------------------------------------------- paintings: 4 × 3 in one atlas (128 × 170 each)
export const PAINT_COLS = 4, PAINT_ROWS = 3;
export function paintingTex(): THREE.CanvasTexture {
  return tex("paintings", () => {
    const cw = 128, ch = 170, C = canvas(cw * PAINT_COLS, 512), g = C.getContext("2d")!, r = new Rng(404);
    for (let k = 0; k < 12; k++) {
      const x0 = (k % PAINT_COLS) * cw, y0 = Math.floor(k / PAINT_COLS) * ch;
      g.save(); g.beginPath(); g.rect(x0, y0, cw, ch); g.clip();
      const bg = ["#1a1410", "#14181e", "#1e1418", "#101814"][k % 4];
      const gr = g.createRadialGradient(x0 + cw / 2, y0 + ch * 0.4, 5, x0 + cw / 2, y0 + ch / 2, ch * 0.7); gr.addColorStop(0, shade(bg, 0.35)); gr.addColorStop(1, bg); g.fillStyle = gr; g.fillRect(x0, y0, cw, ch);
      const cx = x0 + cw / 2;
      if (k < 5) {
        // a portrait: dark clothes, a pale face, eyes that are just shadows
        const coat = ["#1a1a24", "#2a1414", "#14201a", "#24201a", "#1a1420"][k];
        g.fillStyle = coat; g.beginPath(); g.moveTo(cx - 52, y0 + ch); g.quadraticCurveTo(cx - 46, y0 + 104, cx, y0 + 100); g.quadraticCurveTo(cx + 46, y0 + 104, cx + 52, y0 + ch); g.fill();
        g.fillStyle = "#e8dccc"; g.beginPath(); g.moveTo(cx - 8, y0 + 100); g.lineTo(cx, y0 + 122); g.lineTo(cx + 8, y0 + 100); g.fill();
        g.fillStyle = ["#d8c8b0", "#c8b8a8", "#e0d0c0", "#bfb0a0", "#d0c4b8"][k]; g.beginPath(); g.ellipse(cx, y0 + 72, 22, 29, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = k % 2 ? "#2a1a10" : "#3a3028"; g.beginPath(); g.ellipse(cx, y0 + 52, 26, 18, 0, Math.PI, Math.PI * 2); g.fill();
        if (k === 1 || k === 3) { g.fillRect(cx - 26, y0 + 52, 7, 40); g.fillRect(cx + 19, y0 + 52, 7, 40); }
        g.fillStyle = "#0a0806"; g.beginPath(); g.ellipse(cx - 8, y0 + 70, 4.5, 3.5, 0, 0, Math.PI * 2); g.ellipse(cx + 8, y0 + 70, 4.5, 3.5, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(60,30,20,0.6)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - 6, y0 + 86); g.lineTo(cx + 6, y0 + 86); g.stroke();
        if (k === 4) { g.fillStyle = "#f0ece4"; g.beginPath(); g.ellipse(cx, y0 + 72, 23, 30, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "#0a0806"; g.beginPath(); g.ellipse(cx - 8, y0 + 68, 5, 7, 0, 0, Math.PI * 2); g.ellipse(cx + 8, y0 + 68, 5, 7, 0, 0, Math.PI * 2); g.fill(); }
      } else if (k === 5 || k === 6) {
        // the house on the hill under the moon / a stormy sea
        const sky = g.createLinearGradient(0, y0, 0, y0 + ch); sky.addColorStop(0, k === 5 ? "#0e1428" : "#1a2028"); sky.addColorStop(1, k === 5 ? "#2a3048" : "#3a4048"); g.fillStyle = sky; g.fillRect(x0, y0, cw, ch);
        g.fillStyle = "#e8e4c8"; g.beginPath(); g.arc(x0 + 92, y0 + 34, 13, 0, Math.PI * 2); g.fill();
        if (k === 5) { g.fillStyle = "#0a0a10"; g.beginPath(); g.moveTo(x0, y0 + ch); g.quadraticCurveTo(cx, y0 + 96, x0 + cw, y0 + ch); g.fill(); g.fillRect(cx - 20, y0 + 84, 40, 30); g.beginPath(); g.moveTo(cx - 26, y0 + 86); g.lineTo(cx, y0 + 62); g.lineTo(cx + 26, y0 + 86); g.fill(); g.fillRect(cx + 8, y0 + 60, 6, 20); g.fillStyle = "#ffd890"; g.fillRect(cx - 8, y0 + 94, 5, 7); }
        else { for (let q = 0; q < 6; q++) { g.strokeStyle = `rgba(200,220,230,${0.15 + q * 0.05})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0 + 110 + q * 10); for (let xx = 0; xx <= cw; xx += 16) g.quadraticCurveTo(x0 + xx + 8, y0 + 104 + q * 10, x0 + xx + 16, y0 + 110 + q * 10); g.stroke(); } g.fillStyle = "#0a0c10"; g.beginPath(); g.moveTo(x0 + 30, y0 + 112); g.lineTo(x0 + 60, y0 + 112); g.lineTo(x0 + 54, y0 + 120); g.lineTo(x0 + 36, y0 + 120); g.fill(); g.fillRect(x0 + 44, y0 + 84, 2, 28); }
      } else if (k === 7) {
        // an eye
        g.fillStyle = "#e8dcc0"; g.beginPath(); g.moveTo(x0 + 16, y0 + 85); g.quadraticCurveTo(cx, y0 + 40, x0 + cw - 16, y0 + 85); g.quadraticCurveTo(cx, y0 + 130, x0 + 16, y0 + 85); g.fill();
        g.fillStyle = "#3a5a4a"; g.beginPath(); g.arc(cx, y0 + 85, 22, 0, Math.PI * 2); g.fill(); g.fillStyle = "#050505"; g.beginPath(); g.arc(cx, y0 + 85, 10, 0, Math.PI * 2); g.fill();
      } else if (k === 8) {
        // a crow on a branch
        g.strokeStyle = "#2a1a10"; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0 + 120); g.quadraticCurveTo(cx, y0 + 110, x0 + cw, y0 + 128); g.stroke();
        g.fillStyle = "#08080a"; g.beginPath(); g.ellipse(cx, y0 + 96, 18, 13, -0.3, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(cx + 14, y0 + 82, 8, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(cx + 20, y0 + 80); g.lineTo(cx + 32, y0 + 84); g.lineTo(cx + 20, y0 + 86); g.fill();
        g.fillStyle = "#ffd23a"; g.beginPath(); g.arc(cx + 16, y0 + 80, 1.6, 0, Math.PI * 2); g.fill();
      } else if (k === 9) {
        // dead roses in a vase
        g.fillStyle = "#3a3028"; g.beginPath(); g.moveTo(cx - 14, y0 + ch - 20); g.quadraticCurveTo(cx - 24, y0 + 120, cx - 8, y0 + 110); g.lineTo(cx + 8, y0 + 110); g.quadraticCurveTo(cx + 24, y0 + 120, cx + 14, y0 + ch - 20); g.fill();
        for (let q = 0; q < 5; q++) { const fx = cx + r.range(-30, 30), fy = y0 + r.range(40, 80); g.strokeStyle = "#2a2a1a"; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, y0 + 110); g.lineTo(fx, fy); g.stroke(); g.fillStyle = ["#4a1a1e", "#3a1418", "#5a2024"][q % 3]; g.beginPath(); g.arc(fx, fy, 8, 0, Math.PI * 2); g.fill(); }
      } else if (k === 10) {
        // a lady in black, from behind
        g.fillStyle = "#08080a"; g.beginPath(); g.moveTo(cx - 40, y0 + ch); g.quadraticCurveTo(cx - 30, y0 + 90, cx, y0 + 80); g.quadraticCurveTo(cx + 30, y0 + 90, cx + 40, y0 + ch); g.fill();
        g.beginPath(); g.ellipse(cx, y0 + 64, 16, 20, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(cx, y0 + 46, 12, 10, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,240,200,0.12)"; g.fillRect(x0 + 90, y0 + 10, 24, 50);
      } else {
        // the moon behind bare trees
        g.fillStyle = "#e8e0c0"; g.beginPath(); g.arc(cx, y0 + 70, 34, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "#060606"; for (let q = 0; q < 5; q++) { let tx = x0 + 10 + q * 26, ty = y0 + ch; g.lineWidth = 5; g.beginPath(); g.moveTo(tx, ty); for (let s2 = 0; s2 < 6; s2++) { tx += r.range(-10, 10); ty -= r.range(14, 26); g.lineTo(tx, ty); g.lineWidth = Math.max(1, 5 - s2); } g.stroke(); }
      }
      // old varnish and cracks
      const vg = g.createRadialGradient(cx, y0 + ch / 2, ch * 0.2, cx, y0 + ch / 2, ch * 0.75); vg.addColorStop(0, "rgba(120,90,30,0.08)"); vg.addColorStop(1, "rgba(10,6,0,0.55)"); g.fillStyle = vg; g.fillRect(x0, y0, cw, ch);
      grime(g, cw, ch, r, 0.1);
      g.restore();
    }
    return C;
  });
}
export function rugTex(): THREE.CanvasTexture {
  return tex("rugs", () => {
    const s = 256, C = canvas(s * 2, s * 2), g = C.getContext("2d")!, r = new Rng(77);
    const pals = [["#5a1a1e", "#c8a050", "#2a0a0e"], ["#1a2a4a", "#c8b070", "#0a1428"], ["#3a2a14", "#a87a3a", "#1a1008"], ["#1a3a2a", "#c8a860", "#0a1a10"]];
    for (let k = 0; k < 4; k++) {
      const x0 = (k % 2) * s, y0 = Math.floor(k / 2) * s, [a, b, c] = pals[k];
      g.fillStyle = a; g.fillRect(x0, y0, s, s);
      g.strokeStyle = b; g.lineWidth = 6; g.strokeRect(x0 + 14, y0 + 14, s - 28, s - 28);
      g.lineWidth = 2; g.strokeRect(x0 + 26, y0 + 26, s - 52, s - 52);
      g.fillStyle = c; g.fillRect(x0 + 34, y0 + 34, s - 68, s - 68);
      g.save(); g.translate(x0 + s / 2, y0 + s / 2); g.fillStyle = b;
      for (let q = 0; q < 8; q++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, 40, 10, 26, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = a; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill(); g.restore();
      for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${r.range(0.03, 0.1)})`; g.fillRect(x0 + r.range(0, s), y0 + r.range(0, s), 1, 2); }
    }
    return C;
  });
}
export function windowTex(storm: boolean): THREE.CanvasTexture {
  return tex(`window:${storm}`, () => {
    const w = 128, h = 192, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(storm ? 3 : 5);
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#0a1020"); sky.addColorStop(0.7, "#1e2a40"); sky.addColorStop(1, "#2a3448");
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    if (!storm) { g.fillStyle = "#dfe6f0"; g.beginPath(); g.arc(88, 44, 14, 0, Math.PI * 2); g.fill(); const mg = g.createRadialGradient(88, 44, 10, 88, 44, 50); mg.addColorStop(0, "rgba(200,220,255,0.35)"); mg.addColorStop(1, "rgba(200,220,255,0)"); g.fillStyle = mg; g.fillRect(0, 0, w, h); }
    g.fillStyle = "#05070c";
    for (let q = 0; q < 4; q++) { let tx = r.range(0, w), ty = h; g.strokeStyle = "#05070c"; g.lineWidth = 4; g.beginPath(); g.moveTo(tx, ty); for (let s2 = 0; s2 < 6; s2++) { tx += r.range(-12, 12); ty -= r.range(14, 28); g.lineTo(tx, ty); } g.stroke(); }
    g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w / 2, h - 40, w, h - 20); g.lineTo(w, h); g.fill();
    g.strokeStyle = "rgba(180,200,230,0.22)"; g.lineWidth = 1;
    for (let q = 0; q < 70; q++) { const x = r.range(0, w), y = r.range(0, h), l = r.range(6, 18); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.5, y + l); g.stroke(); }
    g.fillStyle = "#1a120c"; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h); g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h * 0.45, w, 6);
    return C;
  });
}
/** a code note: the symbol and the number in ink on old paper */
export function noteTex(sym: number, digit: number): THREE.CanvasTexture {
  return tex(`note:${sym}:${digit}`, () => {
    const w = 128, h = 160, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(sym, digit, 3));
    g.fillStyle = "#e8dcb8"; g.beginPath(); g.moveTo(4, 6); g.lineTo(w - 6, 3); g.lineTo(w - 3, h - 8); g.lineTo(8, h - 4); g.closePath(); g.fill();
    const vg = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 90); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(90,60,20,0.45)"); g.fillStyle = vg; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2 - 30, 14); g.scale(0.6, 0.6); g.fillStyle = "#3a1a10"; g.fill(new Path2D(SYMBOLS[sym].d), SYMBOLS[sym].evenodd ? "evenodd" : "nonzero"); g.restore();
    g.fillStyle = "#2a1008"; g.font = "bold 66px Georgia, 'Times New Roman', serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(digit), w / 2, 112);
    g.strokeStyle = "rgba(40,20,10,0.5)"; g.lineWidth = 1.2; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(16, 140 + k * 5); g.lineTo(w - 20 - r.range(0, 30), 140 + k * 5 + r.range(-1, 1)); g.stroke(); }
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
/** the sigil over the way out */
export function sigilTex(): THREE.CanvasTexture {
  return tex("sigil", () => {
    const s = 128, C = canvas(s, s), g = C.getContext("2d")!;
    g.strokeStyle = "#ffffff"; g.lineWidth = 4; g.shadowColor = "#ffffff"; g.shadowBlur = 8;
    g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(64, 64, 38, 0, Math.PI * 2); g.stroke();
    g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * (Math.PI * 4 / 5); const x = 64 + Math.cos(a) * 38, y = 64 + Math.sin(a) * 38; if (k === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.closePath(); g.stroke();
    g.beginPath(); g.ellipse(64, 64, 10, 6, 0, 0, Math.PI * 2); g.stroke();
    return C;
  }, false, true);
}
/** the board planks nailed over a door you can't use */
export function boardTex(): THREE.CanvasTexture {
  return tex("boards", () => {
    const w = 128, h = 32, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(21);
    woodGrain(g, 0, 0, w, h, "#4a3420", r);
    g.fillStyle = "#1a1a1a"; for (const x of [8, w - 12]) { g.beginPath(); g.arc(x, h / 2, 2.5, 0, Math.PI * 2); g.fill(); }
    return C;
  });
}
