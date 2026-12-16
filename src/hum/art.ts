// Afterhum — textures drawn on canvases at load time (no image files): each level's walls (yellow mono-yellow
// wallpaper with damp blooms, office partitions, poured concrete, pool tiles, damask, brick, stone, boards and more,
// all stained and dusty), its floor (damp carpet, concrete with painted lines, lino, tiles, planks and more), the drop
// ceiling, the office doors with wired glass (the way out is green and says EXIT), twelve posters and notices, damp
// stains, the code notes (a symbol and a number on a yellow sticky note), and the glows, flames, smoke, dust and webs.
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
    const wainscot = W.wall === "damask" || W.wall === "velvet";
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
    } else if (W.wall === "mono") {
      // the halls' wallpaper: one tired colour, a faint repeating chevron-and-dot print, seams every 64 px, water stains
      for (let xx = 0; xx < w; xx += 32) {
        g.fillStyle = mix(a, b, 0.5 + 0.08 * Math.sin(xx));
        g.fillRect(xx, 0, 32, h);
      }
      g.globalAlpha = 0.16; g.strokeStyle = shade(b, 0.25); g.lineWidth = 2;
      for (let yy = 8; yy < h; yy += 24) for (let xx = (Math.floor(yy / 24) % 2) * 16; xx < w; xx += 32) { g.beginPath(); g.moveTo(xx + 4, yy + 6); g.lineTo(xx + 12, yy); g.lineTo(xx + 20, yy + 6); g.stroke(); }
      g.fillStyle = shade(a, -0.2);
      for (let yy = 20; yy < h; yy += 24) for (let xx = (Math.floor(yy / 24) % 2) * 16 + 12; xx < w; xx += 32) g.fillRect(xx, yy, 2, 2);
      g.globalAlpha = 1;
      for (let xx = 0; xx < w; xx += 64) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(xx, 0, 1.5, h); g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(xx + 1.5, 0, 1, h); }
      // damp: brown blooms climbing from the floor and seeping from the ceiling
      for (let k = 0; k < 3; k++) { const x = r.range(0, w), y = r.chance(0.5) ? h : h - m(2.86), rr = r.range(30, 90); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(70,50,10,0.32)"); gr.addColorStop(1, "rgba(70,50,10,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    } else if (W.wall === "office") {
      // fabric partition panels: a woven texture, aluminium rails between the panels and along the top
      g.fillStyle = a; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = r.chance(0.5) ? shade(a, 0.1) : shade(b, -0.08); g.fillRect(r.range(0, w), r.range(0, h), 2, 1); }
      for (let yy = 0; yy < h; yy += 3) { g.fillStyle = "rgba(0,0,0,0.04)"; g.fillRect(0, yy, w, 1); }
      g.fillStyle = shade(W.trim, -0.1); for (let xx = 0; xx < w; xx += 128) { g.fillRect(xx, 0, 6, h); g.fillStyle = "rgba(255,255,255,0.15)"; g.fillRect(xx + 1, 0, 1.5, h); g.fillStyle = shade(W.trim, -0.1); }
      g.fillRect(0, m(1.75), w, 7); g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, m(1.75), w, 2);
    } else if (W.wall === "concrete") {
      // raw concrete: formwork panels, tie holes, a painted band, a pipe or two along the top
      g.fillStyle = a; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const x = r.range(0, w), y = r.range(0, h), rr = r.range(4, 24); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, r.chance(0.5) ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 1.5; for (let yy = 0; yy < h; yy += 128) { g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); } g.beginPath(); g.moveTo(128, 0); g.lineTo(128, h); g.stroke();
      g.fillStyle = "rgba(0,0,0,0.45)"; for (let yy = 32; yy < h; yy += 64) for (let xx = 32; xx < w; xx += 64) { g.beginPath(); g.arc(xx, yy, 3, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = shade(W.trim, -0.1); g.fillRect(0, m(1.05), w, 16); g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, m(1.05) + 14, w, 2);
      for (const py of [m(2.62), m(2.48)]) { const pg = g.createLinearGradient(0, py - 9, 0, py + 9); pg.addColorStop(0, "#2a2a28"); pg.addColorStop(0.4, "#7a7a74"); pg.addColorStop(1, "#1a1a18"); g.fillStyle = pg; g.fillRect(0, py - 9, w, 18); for (let xx = 40; xx < w; xx += 120) { g.fillStyle = "#3a3a36"; g.fillRect(xx, py - 11, 10, 22); } }
    } else if (W.wall === "pool") {
      // small white pool tiles all the way up, grout lines, a soft caustic shimmer near the floor
      const u = 16;
      g.fillStyle = shade(b, -0.25); g.fillRect(0, 0, w, h);
      for (let yy = 0; yy < h; yy += u) for (let xx = 0; xx < w; xx += u) { g.fillStyle = mix(a, b, r.range(0, 1)); g.fillRect(xx + 1, yy + 1, u - 2, u - 2); g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(xx + 1, yy + 1, u - 2, 2); }
      g.fillStyle = W.trim; g.globalAlpha = 0.65; for (let xx = 0; xx < w; xx += u) g.fillRect(xx + 1, m(0.42), u - 2, u - 2); g.globalAlpha = 1;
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
    if (W.wall === "mono" || W.wall === "office") { g.fillStyle = shade(W.panel, -0.2); g.fillRect(0, m(0.12), w, h - m(0.12)); }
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
    } else if (W.floor === "damp") {
      // the halls' carpet: a short flat pile in one colour, darker wet patches, old stains
      g.fillStyle = mix(a, b, 0.4); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 16000; i++) { g.fillStyle = r.chance(0.5) ? shade(a, 0.08) : shade(b, -0.1); g.fillRect(r.range(0, s), r.range(0, s), 1.5, 1.5); }
      for (let i = 0; i < 12; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(25, 90); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(30,20,0,0.35)"); gr.addColorStop(0.7, "rgba(30,20,0,0.15)"); gr.addColorStop(1, "rgba(30,20,0,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rr, rr * r.range(0.5, 1), r.range(0, 3), 0, Math.PI * 2); g.fill(); }
    } else if (W.floor === "concrete") {
      // a concrete slab: mottled, saw cuts every 2 m, a painted line now and then, oil stains
      g.fillStyle = mix(a, b, 0.5); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 400; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(4, 30); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, r.chance(0.5) ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      g.strokeStyle = "rgba(0,0,0,0.4)"; g.lineWidth = 2; for (const k of [0, 256]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, s); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(s, k); g.stroke(); }
      if (W.trim) { g.fillStyle = W.trim; g.globalAlpha = 0.55; g.fillRect(120, 0, 10, s); g.globalAlpha = 1; }
      for (let i = 0; i < 3; i++) { const x = r.range(0, s), y = r.range(0, s), rr = r.range(15, 40); g.fillStyle = "rgba(10,8,6,0.25)"; g.beginPath(); g.ellipse(x, y, rr, rr * 0.6, r.range(0, 3), 0, Math.PI * 2); g.fill(); }
    } else if (W.floor === "lino") {
      // speckled linoleum tiles, a darker one here and there
      const u = 64;
      for (let yy = 0; yy < s; yy += u) for (let xx = 0; xx < s; xx += u) {
        g.fillStyle = r.chance(0.15) ? b : a; g.fillRect(xx, yy, u, u);
        for (let i = 0; i < 90; i++) { g.fillStyle = r.pick(["rgba(0,0,0,0.18)", "rgba(255,255,255,0.18)", "rgba(80,60,40,0.2)"]); g.fillRect(xx + r.range(0, u), yy + r.range(0, u), r.range(1, 3), r.range(1, 3)); }
        g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 1; g.strokeRect(xx + 0.5, yy + 0.5, u - 1, u - 1);
      }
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
    // a suspended ceiling: 4 × 4 fissured tiles in a metal grid per 2 m, a few stained
    const sz = 256, C = canvas(sz, sz), g = C.getContext("2d")!, r = new Rng(hash(W.root, 5));
    const u = sz / 4;
    g.fillStyle = shade(W.ceil, -0.35); g.fillRect(0, 0, sz, sz);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const x0 = x * u, y0 = y * u;
      g.fillStyle = shade(W.ceil, r.range(-0.08, 0.04)); g.fillRect(x0 + 2, y0 + 2, u - 4, u - 4);
      for (let i = 0; i < 60; i++) { g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(x0 + r.range(3, u - 6), y0 + r.range(3, u - 6), r.range(1, 4), 1); }
      if (r.chance(0.12)) { const gr = g.createRadialGradient(x0 + u / 2, y0 + u / 2, 2, x0 + u / 2, y0 + u / 2, u * 0.55); gr.addColorStop(0, "rgba(90,60,10,0.45)"); gr.addColorStop(1, "rgba(90,60,10,0)"); g.fillStyle = gr; g.fillRect(x0, y0, u, u); }
    }
    g.fillStyle = shade(W.ceil, -0.5); for (let k = 0; k <= 4; k++) { g.fillRect(k * u - 1.5, 0, 3, sz); g.fillRect(0, k * u - 1.5, sz, 3); }
    return C;
  }, true);
}
export function doorTex(W: World, exit = false): THREE.CanvasTexture {
  return tex(`door:${W.name}:${exit}`, () => {
    // a plain office door: a flat painted slab, a narrow wired-glass window, a push plate; the way out is a green fire door
    const w = 128, h = 256, C = canvas(w, h), g = C.getContext("2d")!, r = new Rng(hash(W.root, exit ? 9 : 3));
    const base = exit ? "#4a6a52" : mix(W.panel, "#8a8478", 0.5);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2000; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? "255,255,255" : "0,0,0"},0.04)`; g.fillRect(r.range(0, w), r.range(0, h), 2, 1); }
    g.fillStyle = shade(base, -0.3); g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h);
    g.fillStyle = "#1a1e20"; g.fillRect(w / 2 - 14, 34, 28, 70); g.fillStyle = "#3a4448"; g.fillRect(w / 2 - 12, 36, 24, 66);
    g.strokeStyle = "rgba(200,200,200,0.25)"; g.lineWidth = 0.8; for (let k = 0; k < 10; k++) { g.beginPath(); g.moveTo(w / 2 - 12, 36 + k * 7); g.lineTo(w / 2 + 12, 36 + k * 7 + 7); g.stroke(); }
    g.fillStyle = "#b8b8b0"; g.fillRect(w - 30, 120, 10, 34);
    g.fillStyle = shade(base, -0.4); g.fillRect(0, h - 24, w, 24);
    if (exit) { g.fillStyle = "#1a8a3a"; g.fillRect(16, 168, w - 32, 22); g.fillStyle = "#e8ffe8"; g.font = "bold 16px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("EXIT", w / 2, 179); }
    grime(g, w, h, r, 0.6);
    return C;
  });
}

// ---------------------------------------------------------------- paintings: 4 × 3 in one atlas (128 × 170 each)
export const PAINT_COLS = 4, PAINT_ROWS = 3;
export function paintingTex(): THREE.CanvasTexture {
  return tex("paintings", () => {
    // the things pinned to the walls: signs, notices, a faded landscape print, a missing poster, a photo of the park
    const cw = 128, ch = 170, C = canvas(cw * PAINT_COLS, 512), g = C.getContext("2d")!, r = new Rng(404);
    const T = (txt: string, x: number, y: number, size: number, col: string, font = "bold") => { g.fillStyle = col; g.font = `${font} ${size}px Arial, Helvetica, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, x, y); };
    for (let k = 0; k < 12; k++) {
      const x0 = (k % PAINT_COLS) * cw, y0 = Math.floor(k / PAINT_COLS) * ch, cx = x0 + cw / 2;
      g.save(); g.beginPath(); g.rect(x0, y0, cw, ch); g.clip();
      g.fillStyle = "#e8e4d8"; g.fillRect(x0, y0, cw, ch);
      switch (k) {
        case 0: { g.fillStyle = "#1a7a3a"; g.fillRect(x0, y0 + 50, cw, 64); T("EXIT", cx - 8, y0 + 82, 34, "#f0fff0"); g.fillStyle = "#f0fff0"; g.beginPath(); g.moveTo(x0 + 100, y0 + 70); g.lineTo(x0 + 118, y0 + 82); g.lineTo(x0 + 100, y0 + 94); g.fill(); break; }
        case 1: { g.fillStyle = "#f0c81a"; g.fillRect(x0, y0, cw, ch); g.fillStyle = "#1a1a1a"; g.beginPath(); g.moveTo(cx, y0 + 22); g.lineTo(cx + 40, y0 + 92); g.lineTo(cx - 40, y0 + 92); g.closePath(); g.fill(); T("!", cx, y0 + 70, 40, "#f0c81a"); T("CAUTION", cx, y0 + 118, 20, "#1a1a1a"); T("WET FLOOR", cx, y0 + 142, 16, "#1a1a1a"); break; }
        case 2: { T("PLEASE", cx, y0 + 46, 22, "#2a2a2a"); T("REMAIN", cx, y0 + 76, 22, "#2a2a2a"); T("CALM", cx, y0 + 112, 34, "#a81a1a"); g.fillStyle = "#2a2a2a"; g.fillRect(x0 + 14, y0 + 140, cw - 28, 3); break; }
        case 3: { g.fillStyle = "#c82a2a"; g.fillRect(x0, y0, cw, 40); T("STAFF", cx, y0 + 20, 22, "#fff"); T("ONLY", cx, y0 + 70, 30, "#2a2a2a"); T("Authorised personnel", cx, y0 + 110, 11, "#4a4a4a", "normal"); T("beyond this point", cx, y0 + 126, 11, "#4a4a4a", "normal"); break; }
        case 4: { const sky = g.createLinearGradient(0, y0, 0, y0 + ch); sky.addColorStop(0, "#f0a860"); sky.addColorStop(1, "#5a3a6a"); g.fillStyle = sky; g.fillRect(x0 + 8, y0 + 8, cw - 16, ch - 40); g.fillStyle = "#2a2a3a"; for (let q = 0; q < 4; q++) { g.beginPath(); g.arc(x0 + 20 + q * 30, y0 + ch - 34, 22, Math.PI, 0); g.fill(); } T("LINDEN PARK", cx, y0 + ch - 16, 13, "#4a3a2a"); break; }
        case 5: { T("MISSING", cx, y0 + 24, 24, "#1a1a1a"); g.fillStyle = "#8a8478"; g.fillRect(cx - 32, y0 + 40, 64, 72); g.fillStyle = "#5a5448"; g.beginPath(); g.arc(cx, y0 + 66, 16, 0, Math.PI * 2); g.fill(); g.fillRect(cx - 24, y0 + 86, 48, 26); T("HAVE YOU SEEN", cx, y0 + 126, 12, "#1a1a1a"); T("THIS PERSON?", cx, y0 + 142, 12, "#1a1a1a"); break; }
        case 6: { g.fillStyle = "#3a6ac8"; g.fillRect(x0, y0, cw, ch); g.strokeStyle = "#e8eef8"; g.lineWidth = 3; g.strokeRect(x0 + 12, y0 + 12, cw - 24, ch - 24); T("YOU ARE", cx, y0 + 50, 18, "#fff"); T("HERE", cx, y0 + 76, 26, "#fff"); g.fillStyle = "#ff3a2a"; g.beginPath(); g.arc(cx, y0 + 114, 9, 0, Math.PI * 2); g.fill(); g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 1.5; for (let q = 0; q < 5; q++) { g.beginPath(); g.moveTo(x0 + 20, y0 + 96 + q * 10); g.lineTo(x0 + cw - 20, y0 + 92 + q * 11); g.stroke(); } break; }
        case 7: { g.fillStyle = "#f4f2ea"; g.fillRect(x0 + 14, y0 + 14, cw - 28, ch - 50); const sky = g.createLinearGradient(0, y0 + 20, 0, y0 + 110); sky.addColorStop(0, "#8ab8e8"); sky.addColorStop(1, "#e8d8a0"); g.fillStyle = sky; g.fillRect(x0 + 20, y0 + 20, cw - 40, ch - 70); g.fillStyle = "#4a7a3a"; g.fillRect(x0 + 20, y0 + 90, cw - 40, 30); g.fillStyle = "#c82a2a"; g.fillRect(cx - 4, y0 + 70, 8, 22); T("summer, 2009", cx, y0 + ch - 20, 12, "#4a4a4a", "italic"); break; }
        case 8: { T("NOTICE", cx, y0 + 28, 22, "#1a1a1a"); for (let q = 0; q < 8; q++) { g.fillStyle = "#6a6a6a"; g.fillRect(x0 + 16, y0 + 52 + q * 12, cw - 32 - r.range(0, 30), 3); } T("Do not leave", cx, y0 + 152, 11, "#a81a1a", "normal"); break; }
        case 9: { g.fillStyle = "#1a1a1a"; g.beginPath(); g.arc(cx, y0 + 80, 50, 0, Math.PI * 2); g.fill(); g.fillStyle = "#f4f2ea"; g.beginPath(); g.arc(cx, y0 + 80, 44, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#1a1a1a"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, y0 + 80); g.lineTo(cx, y0 + 48); g.moveTo(cx, y0 + 80); g.lineTo(cx + 24, y0 + 88); g.stroke(); for (let q = 0; q < 12; q++) { const an = (q / 12) * Math.PI * 2; g.fillRect(cx + Math.cos(an) * 38 - 1, y0 + 80 + Math.sin(an) * 38 - 1, 3, 3); } T("3:33", cx, y0 + 148, 16, "#4a4a4a"); break; }
        case 10: { g.fillStyle = "#e8c83a"; g.fillRect(x0, y0, cw, ch); T("KEEP", cx, y0 + 52, 30, "#1a1a1a"); T("WALKING", cx, y0 + 88, 24, "#1a1a1a"); g.fillStyle = "#1a1a1a"; g.beginPath(); g.moveTo(cx - 22, y0 + 112); g.lineTo(cx + 22, y0 + 112); g.lineTo(cx + 22, y0 + 104); g.lineTo(cx + 40, y0 + 122); g.lineTo(cx + 22, y0 + 140); g.lineTo(cx + 22, y0 + 132); g.lineTo(cx - 22, y0 + 132); g.fill(); break; }
        default: { g.fillStyle = "#c8d8e8"; g.fillRect(x0, y0, cw, ch); g.fillStyle = "#3a5a8a"; g.beginPath(); g.moveTo(x0, y0 + ch); g.lineTo(x0 + 50, y0 + 60); g.lineTo(x0 + 80, y0 + 100); g.lineTo(x0 + 100, y0 + 80); g.lineTo(x0 + cw, y0 + ch); g.fill(); T("TEAMWORK", cx, y0 + 30, 18, "#1a2a4a"); }
      }
      // faded, curling, taped corners
      const vg = g.createRadialGradient(cx, y0 + ch / 2, ch * 0.2, cx, y0 + ch / 2, ch * 0.75); vg.addColorStop(0, "rgba(120,100,40,0.06)"); vg.addColorStop(1, "rgba(60,40,10,0.4)"); g.fillStyle = vg; g.fillRect(x0, y0, cw, ch);
      g.fillStyle = "rgba(240,236,210,0.7)"; g.fillRect(x0 + 2, y0 + 2, 18, 8); g.fillRect(x0 + cw - 20, y0 + 2, 18, 8);
      grime(g, cw, ch, r, 0.15);
      g.restore();
    }
    return C;
  });
}
export function rugTex(): THREE.CanvasTexture {
  return tex("rugs", () => {
    // wet patches and old stains (four in one atlas), soft edges, a darker rim where the water dried
    const sz = 256, C = canvas(sz * 2, sz * 2), g = C.getContext("2d")!, r = new Rng(77);
    for (let k = 0; k < 4; k++) {
      const x0 = (k % 2) * sz, y0 = Math.floor(k / 2) * sz;
      for (let q = 0; q < 7; q++) {
        const x = x0 + sz / 2 + r.range(-50, 50), y = y0 + sz / 2 + r.range(-50, 50), rr = r.range(40, 95);
        const gr = g.createRadialGradient(x, y, rr * 0.2, x, y, rr);
        gr.addColorStop(0, `rgba(${k === 3 ? "40,10,8" : "20,14,4"},0.28)`); gr.addColorStop(0.85, `rgba(${k === 3 ? "50,12,8" : "30,20,6"},0.36)`); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rr, rr * r.range(0.55, 1), r.range(0, 3), 0, Math.PI * 2); g.fill();
      }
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
    g.fillStyle = "#f4e05a"; g.beginPath(); g.moveTo(4, 6); g.lineTo(w - 6, 3); g.lineTo(w - 3, h - 8); g.lineTo(8, h - 4); g.closePath(); g.fill();
    const vg = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 90); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(120,90,10,0.35)"); g.fillStyle = vg; g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(4, 6, w - 10, 18);
    g.save(); g.translate(w / 2 - 30, 14); g.scale(0.6, 0.6); g.fillStyle = "#1a1a3a"; g.fill(new Path2D(SYMBOLS[sym].d), SYMBOLS[sym].evenodd ? "evenodd" : "nonzero"); g.restore();
    g.fillStyle = "#14142a"; g.font = "bold 66px 'Comic Sans MS', 'Segoe Print', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(digit), w / 2, 112);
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
