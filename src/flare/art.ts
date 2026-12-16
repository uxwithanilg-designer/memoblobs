// Flarepoint Heroes — textures painted on canvases at load time (no image files). The ground of each arena (sand with
// ripples and pebbles, grass with blades and flowers, snow, cobbles, boards, tiles, riveted plates, flagstones,
// crystal rock, moon dust, gold-inlaid marble), the walls of its buildings (adobe, cut stone, brick, plaster, planks,
// ribbed metal, ice, carved jade, glass) painted light so each house can be tinted its own colour, the roofs (clay
// tiles, slate, standing-seam metal, gravel), windows (with shutters by day, lit by night), doors, crates, shipping
// containers, sandbags, cut stone, the jump-pad arrows, the Flare Point ring, the Warden's red warning rings, and the
// small things: glows, soft shadows, sparks, smoke puffs, muzzle flashes, shockwave rings, clouds and name tags.
import * as THREE from "three";
import type { Ground, Roof, Wall } from "./arenas";
import { Rng, hash, shade } from "./core";

const cache = new Map<string, THREE.Texture>();
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function tex(key: string, make: () => HTMLCanvasElement, repeat = false, mip = true, srgb = true): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit as THREE.CanvasTexture;
  const t = new THREE.CanvasTexture(make());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}
export function disposeArt() { for (const t of cache.values()) t.dispose(); cache.clear(); }

function speckle(g: CanvasRenderingContext2D, w: number, h: number, r: Rng, n: number, dark: number, light: number, size = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r.chance(0.5) ? `rgba(0,0,0,${r.range(0.02, dark)})` : `rgba(255,255,255,${r.range(0.02, light)})`;
    const s = r.range(1, size);
    g.fillRect(r.range(0, w), r.range(0, h), s, s);
  }
}
/** soft blobs of a colour, wrapped round the edges so the tile repeats cleanly */
function blobs(g: CanvasRenderingContext2D, W: number, r: Rng, n: number, c: string, r0: number, r1: number, a = 0.5) {
  for (let i = 0; i < n; i++) {
    const x = r.range(0, W), y = r.range(0, W), rr = r.range(r0, r1);
    for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      gr.addColorStop(0, hexA(c, a)); gr.addColorStop(1, hexA(c, 0));
      g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
    }
  }
}
function hexA(c: string, a: number) {
  const v = parseInt(c.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}
/** a rounded stone/cobble with a light top edge and a dark bottom edge */
function stone(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, r: Rng, rad = 6) {
  g.fillStyle = shade(col, -0.32); g.beginPath(); g.roundRect(x, y + 1.5, w, h, rad); g.fill();
  const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, shade(col, 0.16)); gr.addColorStop(1, shade(col, -0.1));
  g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h - 1.5, rad); g.fill();
  speckle2(g, x, y, w, h, r, Math.round((w * h) / 40));
}
function speckle2(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, r: Rng, n: number) {
  for (let i = 0; i < n; i++) { g.fillStyle = r.chance(0.5) ? `rgba(0,0,0,${r.range(0.03, 0.1)})` : `rgba(255,255,255,${r.range(0.03, 0.1)})`; g.fillRect(x0 + r.range(1, w - 2), y0 + r.range(1, h - 2), 1.6, 1.6); }
}

// ==================================================================== the ground (one tile = 4 m)
export const GROUND_TILE = 4;
export function groundTex(kind: Ground, a: string, b: string): THREE.CanvasTexture {
  return tex(`ground:${kind}:${a}:${b}`, () => {
    const W = 512, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(hash(kind.length * 31, a.length));
    g.fillStyle = a; g.fillRect(0, 0, W, W);
    switch (kind) {
      case "sand": {
        blobs(g, W, r, 22, b, 40, 110, 0.55);
        g.lineWidth = 3;
        for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(120,70,20,${r.range(0.05, 0.1)})`; const y = r.range(0, W); g.beginPath(); g.moveTo(-10, y); g.bezierCurveTo(W * 0.3, y - 14, W * 0.7, y + 14, W + 10, y + r.range(-6, 6)); g.stroke(); }
        speckle(g, W, W, r, 2600, 0.1, 0.14, 2.2);
        for (let i = 0; i < 40; i++) { const x = r.range(0, W), y = r.range(0, W), s = r.range(2, 6); g.fillStyle = shade(b, r.range(-0.3, -0.1)); g.beginPath(); g.ellipse(x, y, s, s * 0.7, r.range(0, 3), 0, 6.28); g.fill(); g.fillStyle = "rgba(255,255,255,0.25)"; g.beginPath(); g.ellipse(x - s * 0.2, y - s * 0.25, s * 0.45, s * 0.3, 0, 0, 6.28); g.fill(); }
        break;
      }
      case "grass": {
        blobs(g, W, r, 26, b, 40, 110, 0.6);
        blobs(g, W, r, 10, shade(a, 0.2), 30, 70, 0.4);
        for (let i = 0; i < 1600; i++) {
          const x = r.range(0, W), y = r.range(0, W);
          g.strokeStyle = r.chance(0.5) ? shade(a, 0.28) : shade(b, -0.2); g.lineWidth = 1.6;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-3, 3), y - r.range(4, 9)); g.stroke();
        }
        for (let i = 0; i < 30; i++) { g.fillStyle = r.pick(["#ffffff", "#ffe14a", "#ff9ac0", "#c8a0ff"]); const x = r.range(0, W), y = r.range(0, W); for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.26) * 3, y + Math.sin(k * 1.26) * 3, 2.2, 0, 6.28); g.fill(); } g.fillStyle = "#ffcc3a"; g.beginPath(); g.arc(x, y, 1.8, 0, 6.28); g.fill(); }
        break;
      }
      case "snow": {
        blobs(g, W, r, 30, b, 40, 120, 0.7);
        blobs(g, W, r, 14, "#b8cce8", 30, 90, 0.25);
        for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.5, 1)})`; g.fillRect(r.range(0, W), r.range(0, W), 1.6, 1.6); }
        for (let i = 0; i < 10; i++) { let x = r.range(0, W), y = r.range(0, W); const a0 = r.range(0, 6.28); for (let k = 0; k < 6; k++) { g.fillStyle = "rgba(120,150,200,0.16)"; g.beginPath(); g.ellipse(x + (k % 2) * 8 * Math.cos(a0 + 1.57), y + (k % 2) * 8 * Math.sin(a0 + 1.57), 5, 8, a0, 0, 6.28); g.fill(); x += Math.cos(a0) * 22; y += Math.sin(a0) * 22; } }
        break;
      }
      case "cobble": {
        g.fillStyle = shade(a, -0.35); g.fillRect(0, 0, W, W);
        const rows = 16, rh = W / rows;
        for (let j = 0; j < rows; j++) {
          let x = (j % 2) * -16;
          while (x < W) { const w = r.range(24, 40); stone(g, x + 2, j * rh + 2, w - 4, rh - 4, r.chance(0.5) ? a : b, r, 9); x += w; }
        }
        speckle(g, W, W, r, 900, 0.08, 0.06, 2);
        break;
      }
      case "planks": {
        const n = 8, ph = W / n;
        for (let j = 0; j < n; j++) {
          let x = r.range(-200, 0);
          while (x < W) {
            const w = r.range(150, 300);
            const col = shade(r.chance(0.5) ? a : b, r.range(-0.08, 0.08));
            g.fillStyle = col; g.fillRect(x, j * ph, w, ph);
            for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(60,30,10,${r.range(0.06, 0.14)})`; g.lineWidth = 1.2; g.beginPath(); const yy = j * ph + r.range(4, ph - 4); g.moveTo(x, yy); g.bezierCurveTo(x + w * 0.3, yy + r.range(-3, 3), x + w * 0.7, yy + r.range(-3, 3), x + w, yy); g.stroke(); }
            g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(x, j * ph, 2, ph);
            g.fillStyle = "#5a4a3a"; for (const yy of [ph * 0.25, ph * 0.75]) { g.beginPath(); g.arc(x + 8, j * ph + yy, 2.2, 0, 6.28); g.fill(); }
            x += w;
          }
          g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0, j * ph + ph - 2, W, 2);
          g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, j * ph, W, 2);
        }
        break;
      }
      case "tiles": {
        const n = 8, s = W / n;
        g.fillStyle = shade(a, -0.3); g.fillRect(0, 0, W, W);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const col = shade((i + j) % 2 ? a : b, r.range(-0.06, 0.06));
          g.fillStyle = col; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
          const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s); gr.addColorStop(0, "rgba(255,255,255,0.14)"); gr.addColorStop(1, "rgba(0,0,0,0.08)");
          g.fillStyle = gr; g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
          if (r.chance(0.12)) { g.strokeStyle = "rgba(0,0,0,0.2)"; g.lineWidth = 1; g.beginPath(); g.moveTo(i * s + r.range(4, s - 4), j * s + 3); g.lineTo(i * s + r.range(4, s - 4), j * s + s - 3); g.stroke(); }
        }
        speckle(g, W, W, r, 900, 0.06, 0.06, 2);
        break;
      }
      case "metal": {
        const n = 4, s = W / n;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s); gr.addColorStop(0, shade(a, 0.1)); gr.addColorStop(1, shade(b, -0.06));
          g.fillStyle = gr; g.fillRect(i * s, j * s, s, s);
          // diamond tread
          g.fillStyle = "rgba(255,255,255,0.12)";
          for (let y = 8; y < s; y += 14) for (let x = 8 + ((y / 14) % 2) * 7; x < s; x += 14) { g.save(); g.translate(i * s + x, j * s + y); g.rotate(((x + y) % 28 < 14 ? 1 : -1) * 0.6); g.fillRect(-4, -1.2, 8, 2.4); g.restore(); }
          g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 2; g.strokeRect(i * s + 1, j * s + 1, s - 2, s - 2);
          for (const [cx, cy] of [[8, 8], [s - 8, 8], [8, s - 8], [s - 8, s - 8]]) { g.fillStyle = shade(a, -0.3); g.beginPath(); g.arc(i * s + cx, j * s + cy, 3.5, 0, 6.28); g.fill(); g.fillStyle = "rgba(255,255,255,0.4)"; g.beginPath(); g.arc(i * s + cx - 1, j * s + cy - 1, 1.3, 0, 6.28); g.fill(); }
        }
        blobs(g, W, r, 10, "#6a4a2a", 20, 60, 0.16);
        break;
      }
      case "rock": case "crystal": {
        g.fillStyle = shade(a, -0.35); g.fillRect(0, 0, W, W);
        // flagstones: irregular polygons on a jittered grid
        const n = 6, s = W / n;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const cx = i * s + s / 2 + r.range(-8, 8), cy = j * s + s / 2 + r.range(-8, 8);
          const col = shade(r.chance(0.5) ? a : b, r.range(-0.1, 0.08));
          g.fillStyle = col; g.beginPath();
          for (let k = 0; k < 7; k++) { const an = (k / 7) * 6.283 + r.range(-0.2, 0.2), rr = s * r.range(0.4, 0.52); const x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr; if (k) g.lineTo(x, y); else g.moveTo(x, y); }
          g.closePath(); g.fill();
          g.strokeStyle = "rgba(255,255,255,0.12)"; g.lineWidth = 2; g.stroke();
        }
        speckle(g, W, W, r, 1400, 0.1, 0.08, 2.5);
        if (kind === "crystal") for (let i = 0; i < 14; i++) { g.strokeStyle = r.pick(["rgba(120,220,255,0.7)", "rgba(200,140,255,0.7)"]); g.lineWidth = 2; g.shadowColor = "#a0e8ff"; g.shadowBlur = 8; g.beginPath(); let x = r.range(0, W), y = r.range(0, W); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += r.range(-20, 20); y += r.range(-20, 20); g.lineTo(x, y); } g.stroke(); g.shadowBlur = 0; }
        else blobs(g, W, r, 8, "#4a6a3a", 20, 50, 0.25);
        break;
      }
      case "moon": {
        blobs(g, W, r, 24, b, 40, 100, 0.6);
        speckle(g, W, W, r, 3000, 0.1, 0.1, 2);
        for (let i = 0; i < 18; i++) {
          const x = r.range(0, W), y = r.range(0, W), rr = r.range(8, 34);
          g.fillStyle = "rgba(0,0,0,0.16)"; g.beginPath(); g.ellipse(x, y, rr, rr * 0.9, 0, 0, 6.28); g.fill();
          g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y + 1, rr, rr * 0.9, 0, 3.4, 6.0); g.stroke();
        }
        break;
      }
      case "gold": {
        const n = 4, s = W / n;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          g.fillStyle = shade((i + j) % 2 ? a : b, r.range(-0.04, 0.04)); g.fillRect(i * s, j * s, s, s);
          for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(160,140,120,${r.range(0.08, 0.18)})`; g.lineWidth = r.range(0.6, 1.6); g.beginPath(); let x = i * s + r.range(0, s), y = j * s + r.range(0, s); g.moveTo(x, y); for (let q = 0; q < 5; q++) { x += r.range(-18, 18); y += r.range(-18, 18); g.lineTo(x, y); } g.stroke(); }
        }
        g.strokeStyle = "#e8b83a"; g.lineWidth = 5; for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, W); g.moveTo(0, k * s); g.lineTo(W, k * s); g.stroke(); }
        g.fillStyle = "#ffd85a"; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { g.save(); g.translate(i * s, j * s); g.rotate(0.785); g.fillRect(-7, -7, 14, 14); g.restore(); }
        break;
      }
    }
    return C;
  }, true);
}

// ==================================================================== walls (one tile = 2 m x 2 m), painted light to be tinted
export const WALL_TILE = 2;
export function wallTex(kind: Wall): THREE.CanvasTexture {
  return tex(`wall:${kind}`, () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(hash(kind.length, 77));
    const base = "#f2f0ec";
    g.fillStyle = base; g.fillRect(0, 0, W, W);
    switch (kind) {
      case "adobe": case "plaster": {
        blobs(g, W, r, 16, kind === "adobe" ? "#d8c8b0" : "#e4e0da", 20, 60, 0.5);
        speckle(g, W, W, r, 1600, 0.05, 0.08, 2);
        g.strokeStyle = "rgba(90,60,40,0.18)"; g.lineWidth = 1.2;
        for (let i = 0; i < (kind === "adobe" ? 6 : 3); i++) { g.beginPath(); let x = r.range(0, W), y = r.range(0, W); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += r.range(-14, 14); y += r.range(4, 16); g.lineTo(x, y); } g.stroke(); }
        if (kind === "plaster") { blobs(g, W, r, 4, "#b8b0a4", 10, 30, 0.2); g.fillStyle = "rgba(0,0,0,0.05)"; g.fillRect(0, W - 3, W, 3); }
        else for (let i = 0; i < 4; i++) { const x = r.range(20, W - 40), y = r.range(20, W - 30); g.fillStyle = "rgba(255,255,255,0.3)"; g.fillRect(x, y, r.range(16, 34), r.range(10, 20)); }
        break;
      }
      case "stone": case "jade": {
        g.fillStyle = "#9a968e"; g.fillRect(0, 0, W, W);
        const rows = 6, rh = W / rows;
        for (let j = 0; j < rows; j++) {
          let x = j % 2 ? -32 : 0;
          while (x < W) { const w = r.range(48, 80); stone(g, x + 2, j * rh + 2, w - 4, rh - 4, shade(base, r.range(-0.12, 0.02)), r, 3); x += w; }
        }
        if (kind === "jade") { g.strokeStyle = "rgba(40,90,70,0.35)"; g.lineWidth = 2; for (let i = 0; i < 3; i++) { const x = r.range(30, W - 60), y = r.range(30, W - 60); g.strokeRect(x, y, 26, 26); g.beginPath(); g.moveTo(x + 6, y + 13); g.lineTo(x + 20, y + 13); g.moveTo(x + 13, y + 6); g.lineTo(x + 13, y + 20); g.stroke(); } blobs(g, W, r, 8, "#5a8a5a", 14, 40, 0.3); }
        break;
      }
      case "brick": {
        g.fillStyle = "#b8b2aa"; g.fillRect(0, 0, W, W);
        const rows = 16, rh = W / rows, bw = 42;
        for (let j = 0; j < rows; j++) for (let x = (j % 2) * -bw / 2; x < W; x += bw) {
          const col = shade(base, r.range(-0.16, 0.04));
          g.fillStyle = col; g.fillRect(x + 1.5, j * rh + 1.5, bw - 3, rh - 3);
          g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(x + 1.5, j * rh + 1.5, bw - 3, 2);
          g.fillStyle = "rgba(0,0,0,0.1)"; g.fillRect(x + 1.5, j * rh + rh - 3.5, bw - 3, 2);
        }
        speckle(g, W, W, r, 900, 0.08, 0.05, 2);
        break;
      }
      case "wood": {
        const n = 8, pw = W / n;
        for (let i = 0; i < n; i++) {
          g.fillStyle = shade(base, r.range(-0.1, 0.02)); g.fillRect(i * pw, 0, pw, W);
          for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(80,50,20,${r.range(0.05, 0.12)})`; g.lineWidth = 1; g.beginPath(); const xx = i * pw + r.range(3, pw - 3); g.moveTo(xx, 0); g.bezierCurveTo(xx + r.range(-3, 3), W * 0.3, xx + r.range(-3, 3), W * 0.7, xx, W); g.stroke(); }
          g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(i * pw, 0, 2, W);
          g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(i * pw + 2, 0, 2, W);
        }
        g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, W * 0.5 - 6, W, 12);
        g.fillStyle = "rgba(255,255,255,0.15)"; g.fillRect(0, W * 0.5 - 6, W, 2);
        break;
      }
      case "metal": {
        const n = 4, pw = W / n;
        for (let i = 0; i < n; i++) {
          const gr = g.createLinearGradient(i * pw, 0, i * pw + pw, 0);
          for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, k % 2 ? "#ffffff" : "#c8c8cc");
          g.fillStyle = gr; g.fillRect(i * pw, 0, pw, W);
          g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(i * pw, 0, 2, W);
          for (const y of [10, W / 2, W - 10]) for (const x of [8, pw - 8]) { g.fillStyle = "rgba(0,0,0,0.3)"; g.beginPath(); g.arc(i * pw + x, y, 2.5, 0, 6.28); g.fill(); }
        }
        blobs(g, W, r, 6, "#8a6a4a", 10, 30, 0.15);
        break;
      }
      case "ice": {
        g.fillStyle = "#e8f4ff"; g.fillRect(0, 0, W, W);
        const rows = 4, rh = W / rows;
        for (let j = 0; j < rows; j++) for (let x = (j % 2) * -48; x < W; x += 96) {
          const gr = g.createLinearGradient(x, j * rh, x + 96, j * rh + rh); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.5, "#d4e8ff"); gr.addColorStop(1, "#f4faff");
          g.fillStyle = gr; g.fillRect(x + 2, j * rh + 2, 92, rh - 4);
          g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + r.range(10, 80), j * rh + 4); g.lineTo(x + r.range(10, 80), j * rh + rh - 6); g.stroke();
        }
        break;
      }
      case "glass": {
        const n = 4, pw = W / n;
        for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
          const gr = g.createLinearGradient(i * pw, j * (W / 2), i * pw + pw, j * (W / 2) + W / 2); gr.addColorStop(0, "#d8e8f8"); gr.addColorStop(0.45, "#ffffff"); gr.addColorStop(0.55, "#c0d4ec"); gr.addColorStop(1, "#e4eef8");
          g.fillStyle = gr; g.fillRect(i * pw + 3, j * (W / 2) + 3, pw - 6, W / 2 - 6);
        }
        g.fillStyle = "#8a8e96"; for (let i = 0; i <= n; i++) g.fillRect(i * pw - 3, 0, 6, W); g.fillRect(0, W / 2 - 4, W, 8); g.fillRect(0, 0, W, 4); g.fillRect(0, W - 4, W, 4);
        break;
      }
    }
    return C;
  }, true);
}

// ==================================================================== roofs (one tile = 2 m)
export function roofTex(kind: Roof): THREE.CanvasTexture {
  return tex(`roof:${kind}`, () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(hash(kind.length, 13));
    g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, W, W);
    switch (kind) {
      case "tile": case "dome": {
        const rows = 8, rh = W / rows, tw = 32;
        for (let j = 0; j < rows; j++) for (let x = (j % 2) * -tw / 2; x < W; x += tw) {
          const gr = g.createLinearGradient(x, 0, x + tw, 0); gr.addColorStop(0, "#a8a8a8"); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(1, "#9a9a9a");
          g.fillStyle = gr; g.beginPath(); g.roundRect(x + 1, j * rh, tw - 2, rh + 4, [0, 0, 12, 12]); g.fill();
          g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + 1, j * rh + rh + 1, tw - 2, 3);
        }
        break;
      }
      case "slate": {
        const rows = 10, rh = W / rows;
        for (let j = 0; j < rows; j++) for (let x = (j % 2) * -14; x < W; x += 28) {
          g.fillStyle = shade("#d8d8dc", r.range(-0.1, 0.06)); g.beginPath(); g.roundRect(x + 1, j * rh, 26, rh + 3, [0, 0, 4, 4]); g.fill();
          g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(x + 1, j * rh + rh + 1, 26, 2);
        }
        break;
      }
      case "metal": {
        for (let x = 0; x < W; x += 32) {
          const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, "#c8c8cc"); gr.addColorStop(0.15, "#ffffff"); gr.addColorStop(0.3, "#d8d8dc"); gr.addColorStop(1, "#bcbcc0");
          g.fillStyle = gr; g.fillRect(x, 0, 32, W);
          g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(x + 30, 0, 2, W);
        }
        blobs(g, W, r, 6, "#7a6a5a", 10, 30, 0.15);
        break;
      }
      case "flat": {
        g.fillStyle = "#c8c4bc"; g.fillRect(0, 0, W, W);
        speckle(g, W, W, r, 3000, 0.12, 0.12, 2.4);
        g.strokeStyle = "rgba(40,40,40,0.22)"; g.lineWidth = 3;
        for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(r.range(0, W), 0); g.bezierCurveTo(r.range(0, W), W * 0.3, r.range(0, W), W * 0.6, r.range(0, W), W); g.stroke(); }
        break;
      }
    }
    return C;
  }, true);
}

// ==================================================================== windows, doors
/** a window: frame, glass with a sky reflection, shutters (by day) or a warm light (by night) */
export function windowTex(night: boolean, shutter: string, frame: string): THREE.CanvasTexture {
  return tex(`win:${night}:${shutter}:${frame}`, () => {
    const W = 128, H = 160, C = canvas(W, H), g = C.getContext("2d")!;
    g.clearRect(0, 0, W, H);
    // the shutters either side
    if (!night) for (const x of [0, W - 26]) { g.fillStyle = shutter; g.fillRect(x, 14, 26, H - 34); g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2; for (let y = 22; y < H - 26; y += 8) { g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + 22, y); g.stroke(); } }
    g.fillStyle = frame; g.fillRect(24, 8, W - 48, H - 24);
    const gr = g.createLinearGradient(30, 14, W - 30, H - 22);
    if (night) { gr.addColorStop(0, "#ffe7a0"); gr.addColorStop(1, "#ffb050"); }
    else { gr.addColorStop(0, "#9ad0ff"); gr.addColorStop(0.5, "#5a8ac8"); gr.addColorStop(1, "#2a4a7a"); }
    g.fillStyle = gr; g.fillRect(30, 14, W - 60, H - 36);
    if (!night) { g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.moveTo(34, 60); g.lineTo(60, 14); g.lineTo(74, 14); g.lineTo(40, 76); g.fill(); }
    g.fillStyle = frame; g.fillRect(W / 2 - 3, 14, 6, H - 36); g.fillRect(30, (H - 22) / 2, W - 60, 6);
    // the sill
    g.fillStyle = shade(frame, -0.2); g.fillRect(18, H - 20, W - 36, 10);
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(18, H - 10, W - 36, 3);
    return C;
  }, false, true);
}
export function doorTex(col: string): THREE.CanvasTexture {
  return tex(`door:${col}`, () => {
    const W = 128, H = 224, C = canvas(W, H), g = C.getContext("2d")!;
    g.fillStyle = shade(col, -0.35); g.beginPath(); g.roundRect(0, 0, W, H, [56, 56, 0, 0]); g.fill();
    g.fillStyle = col; g.beginPath(); g.roundRect(10, 10, W - 20, H - 10, [48, 48, 0, 0]); g.fill();
    g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 3;
    for (const [x, y, w, h] of [[22, 40, 36, 70], [70, 40, 36, 70], [22, 126, 36, 80], [70, 126, 36, 80]]) g.strokeRect(x, y, w, h);
    g.fillStyle = "#e8c050"; g.beginPath(); g.arc(W - 26, H * 0.58, 5, 0, 6.28); g.fill();
    return C;
  }, false, true);
}

// ==================================================================== cover and props
export function crateTex(): THREE.CanvasTexture {
  return tex("crate", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(5);
    g.fillStyle = "#c08a50"; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 5; i++) { g.fillStyle = shade("#c08a50", r.range(-0.1, 0.06)); g.fillRect(0, i * (W / 5), W, W / 5 - 2); g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, i * (W / 5) + W / 5 - 2, W, 2); }
    g.fillStyle = "#8a5a2a";
    g.fillRect(0, 0, W, 14); g.fillRect(0, W - 14, W, 14); g.fillRect(0, 0, 14, W); g.fillRect(W - 14, 0, 14, W);
    g.save(); g.translate(W / 2, W / 2); g.rotate(Math.PI / 4); g.fillRect(-W * 0.7, -7, W * 1.4, 14); g.restore();
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(0, 0, W, 3); g.fillRect(0, 0, 3, W);
    g.fillStyle = "#5a5a60"; for (const [x, y] of [[7, 7], [W - 7, 7], [7, W - 7], [W - 7, W - 7]]) { g.beginPath(); g.arc(x, y, 3, 0, 6.28); g.fill(); }
    speckle(g, W, W, r, 300, 0.08, 0.05, 2);
    return C;
  }, false);
}
/** corrugated steel, painted white to be tinted per container */
export function containerTex(): THREE.CanvasTexture {
  return tex("container", () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(8);
    for (let x = 0; x < W; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, "#bcbcbc"); gr.addColorStop(0.3, "#ffffff"); gr.addColorStop(0.7, "#e0e0e0"); gr.addColorStop(1, "#a8a8a8"); g.fillStyle = gr; g.fillRect(x, 0, 16, W); }
    g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(0, 0, W, 8); g.fillRect(0, W - 8, W, 8);
    blobs(g, W, r, 10, "#8a5a3a", 8, 26, 0.22);
    return C;
  }, true);
}
export function sandbagTex(): THREE.CanvasTexture {
  return tex("sandbag", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(3);
    g.fillStyle = "#7a6a4a"; g.fillRect(0, 0, W, W);
    for (let j = 0; j < 4; j++) for (let x = (j % 2) * -24; x < W; x += 48) {
      const y = j * 32;
      const gr = g.createLinearGradient(0, y, 0, y + 32); gr.addColorStop(0, "#d8c898"); gr.addColorStop(1, "#a89868");
      g.fillStyle = gr; g.beginPath(); g.roundRect(x + 2, y + 2, 44, 28, 12); g.fill();
      g.strokeStyle = "rgba(0,0,0,0.15)"; g.lineWidth = 1; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + 8 + k * 12, y + 5); g.lineTo(x + 10 + k * 12, y + 27); g.stroke(); }
    }
    speckle(g, W, W, r, 400, 0.08, 0.06, 2);
    return C;
  }, true);
}
export function stoneTex(): THREE.CanvasTexture {
  return tex("cutstone", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(21);
    g.fillStyle = "#8a8a8a"; g.fillRect(0, 0, W, W);
    for (let j = 0; j < 2; j++) for (let x = (j % 2) * -32; x < W; x += 64) stone(g, x + 2, j * 64 + 2, 60, 60, shade("#e8e8e8", r.range(-0.12, 0.02)), r, 4);
    return C;
  }, true);
}

// ==================================================================== objectives and effects
/** the jump pad's face: a glowing ring with chevrons pointing the way */
export function padTex(): THREE.CanvasTexture {
  return tex("pad", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!;
    g.fillStyle = "#2a2e3a"; g.beginPath(); g.arc(64, 64, 62, 0, 6.28); g.fill();
    g.strokeStyle = "#ffffff"; g.lineWidth = 6; g.shadowColor = "#ffffff"; g.shadowBlur = 10; g.beginPath(); g.arc(64, 64, 54, 0, 6.28); g.stroke();
    g.lineWidth = 9; g.lineCap = "round";
    for (let k = 0; k < 3; k++) { const y = 84 - k * 20; g.globalAlpha = 0.5 + k * 0.25; g.beginPath(); g.moveTo(40, y + 10); g.lineTo(64, y - 8); g.lineTo(88, y + 10); g.stroke(); }
    return C;
  }, false, true);
}
/** the Flare Point: a ring of segments round a honeycomb floor (white, tinted by who holds it) */
export function zoneTex(): THREE.CanvasTexture {
  return tex("zone", () => {
    const W = 512, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2;
    g.clearRect(0, 0, W, W);
    g.save(); g.beginPath(); g.arc(c, c, c - 30, 0, 6.28); g.clip();
    g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(0, 0, W, W);
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 2;
    const s = 26;
    for (let y = -s; y < W + s; y += s * 1.5) for (let x = -s; x < W + s; x += s * Math.sqrt(3)) {
      const ox = (Math.round(y / (s * 1.5)) % 2) * (s * Math.sqrt(3)) / 2;
      g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283 + Math.PI / 6; const px = x + ox + Math.cos(a) * s * 0.9, py = y + Math.sin(a) * s * 0.9; if (k) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); g.stroke();
    }
    g.restore();
    g.strokeStyle = "#ffffff"; g.lineWidth = 16; g.shadowColor = "#ffffff"; g.shadowBlur = 16;
    for (let k = 0; k < 24; k++) { const a0 = (k / 24) * 6.283 + 0.04, a1 = ((k + 1) / 24) * 6.283 - 0.04; g.beginPath(); g.arc(c, c, c - 22, a0, a1); g.stroke(); }
    g.lineWidth = 4; g.beginPath(); g.arc(c, c, c - 46, 0, 6.28); g.stroke();
    return C;
  }, false, true);
}
/** the Warden's warning ring: red stripes round a soft red disc */
export function warnTex(): THREE.CanvasTexture {
  return tex("warn", () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, "rgba(255,60,40,0.25)"); gr.addColorStop(0.85, "rgba(255,60,40,0.45)"); gr.addColorStop(1, "rgba(255,60,40,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, W);
    g.strokeStyle = "#ff3a2a"; g.lineWidth = 10;
    for (let k = 0; k < 16; k++) { g.beginPath(); g.arc(c, c, c - 14, (k / 16) * 6.283, ((k + 0.55) / 16) * 6.283); g.stroke(); }
    g.lineWidth = 4; g.beginPath(); g.moveTo(c - 30, c); g.lineTo(c + 30, c); g.moveTo(c, c - 30); g.lineTo(c, c + 30); g.stroke();
    return C;
  }, false, true);
}
export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
export function blobTex(): THREE.CanvasTexture {
  return tex("blob", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,0.5)"); gr.addColorStop(0.6, "rgba(0,0,0,0.26)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** a muzzle flash: a bright star of spikes */
export function flashTex(): THREE.CanvasTexture {
  return tex("flash", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2, r = new Rng(4);
    const gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, "rgba(255,255,240,1)"); gr.addColorStop(0.25, "rgba(255,220,120,0.9)"); gr.addColorStop(0.6, "rgba(255,140,40,0.25)"); gr.addColorStop(1, "rgba(255,120,20,0)");
    g.fillStyle = gr; g.beginPath();
    for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283, rr = k % 2 ? c * r.range(0.3, 0.45) : c * r.range(0.8, 1); g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); }
    g.closePath(); g.fill();
    return C;
  }, false, false);
}
export function smokeTex(): THREE.CanvasTexture {
  return tex("smoke", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(12);
    for (let i = 0; i < 14; i++) {
      const x = r.range(36, 92), y = r.range(36, 92), rr = r.range(18, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 6.28); g.fill();
    }
    return C;
  }, false, false);
}
/** a ring (shockwaves, blasts) */
export function ringTex(): THREE.CanvasTexture {
  return tex("ring", () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2;
    const gr = g.createRadialGradient(c, c, c * 0.6, c, c, c); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(255,255,255,0.9)"); gr.addColorStop(0.85, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, W);
    return C;
  }, false, true);
}
/** a spark: a small four-pointed star */
export function sparkTex(): THREE.CanvasTexture {
  return tex("spark", () => {
    const W = 64, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.2, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(c, 0); g.lineTo(c + 6, c - 6); g.lineTo(W, c); g.lineTo(c + 6, c + 6); g.lineTo(c, W); g.lineTo(c - 6, c + 6); g.lineTo(0, c); g.lineTo(c - 6, c - 6); g.closePath(); g.fill();
    return C;
  }, false, false);
}
export function cloudTex(): THREE.CanvasTexture {
  return tex("cloud", () => {
    const C = canvas(256, 128), g = C.getContext("2d")!, r = new Rng(9);
    for (let i = 0; i < 16; i++) {
      const x = r.range(50, 206), y = r.range(50, 90), rr = r.range(22, 44);
      const gr = g.createRadialGradient(x, y - rr * 0.2, 0, x, y, rr);
      gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.65, "rgba(250,252,255,0.7)"); gr.addColorStop(1, "rgba(240,246,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 6.28); g.fill();
    }
    return C;
  }, false, true);
}
/** a tracer: a bright core fading along its length */
export function tracerTex(): THREE.CanvasTexture {
  return tex("tracer", () => {
    const C = canvas(128, 16), g = C.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(255,255,255,0.7)"); gr.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = gr; g.fillRect(0, 4, 128, 8);
    const g2 = g.createLinearGradient(0, 0, 0, 16); g2.addColorStop(0, "rgba(0,0,0,1)"); g2.addColorStop(0.5, "rgba(0,0,0,0)"); g2.addColorStop(1, "rgba(0,0,0,1)");
    g.globalCompositeOperation = "destination-out"; g.fillStyle = g2; g.fillRect(0, 0, 128, 16);
    return C;
  }, false, false);
}
/** a name tag (allies blue, rivals red) */
export function labelTex(text: string, col: string): THREE.CanvasTexture {
  return tex(`lbl:${text}:${col}`, () => {
    const C = canvas(256, 64), g = C.getContext("2d")!;
    g.font = "800 32px system-ui, Segoe UI, Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    const w = Math.min(244, g.measureText(text).width + 36);
    g.fillStyle = "rgba(14,16,30,0.62)"; g.beginPath(); g.roundRect(128 - w / 2, 10, w, 44, 20); g.fill();
    g.fillStyle = col; g.beginPath(); g.roundRect(128 - w / 2, 10, 12, 44, [20, 0, 0, 20]); g.fill();
    g.fillStyle = "#ffffff"; g.fillText(text, 128 + 6, 33);
    return C;
  }, false, false);
}
/** a soft vertical beam: bright at the bottom, gone at the top (the Flare Point column, the relic altar, spawn gates) */
export function beamTex(): THREE.CanvasTexture {
  return tex("beam", () => {
    const C = canvas(16, 128), g = C.getContext("2d")!;
    const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, "rgba(255,255,255,0.75)"); gr.addColorStop(0.35, "rgba(255,255,255,0.25)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 16, 128);
    return C;
  }, false, false);
}
/** a plain white square (health bars) */
export function whiteTex(): THREE.CanvasTexture {
  return tex("white", () => { const C = canvas(4, 4), g = C.getContext("2d")!; g.fillStyle = "#ffffff"; g.fillRect(0, 0, 4, 4); return C; }, false, false);
}
