// Hushwater — textures painted on canvases at load time (no image files). The walls of each world (pool tiles with
// grout and the odd stain, a mosaic, cedar boards, the dark glass of the tanks, brick, poured concrete, veined marble,
// cave rock, ice, shelves of books, dead shop fronts, subway tiles with a coloured band), the pool floors (tiles with
// the dark lane lines, mosaic, flagstones, sand, concrete, ice), the tops of the stepping tiles (non-slip tiles,
// planks, concrete, marble, chequer plate, flagstones, ice, moss), the ceilings, the lamps, signs, and the small
// things: glows, rings, drops, bubbles, cracks and the caustic light.
import * as THREE from "three";
import { Rng, mix, shade } from "./core";
import type { DeckKind, FloorKind, WallKind } from "./worlds";

const cache = new Map<string, THREE.Texture>();
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function tex(key: string, make: () => HTMLCanvasElement, repeat = true, mip = true, srgb = true): THREE.CanvasTexture {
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

function hexA(c: string, a: number) { const v = parseInt(c.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; }
function speckle(g: CanvasRenderingContext2D, w: number, h: number, r: Rng, n: number, dark: number, light: number, size = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r.chance(0.5) ? `rgba(0,0,0,${r.range(0.02, dark)})` : `rgba(255,255,255,${r.range(0.02, light)})`;
    const s = r.range(1, size); g.fillRect(r.range(0, w), r.range(0, h), s, s);
  }
}
/** soft blobs, wrapped round the edges so the tile repeats cleanly */
function blobs(g: CanvasRenderingContext2D, W: number, H: number, r: Rng, n: number, c: string, r0: number, r1: number, a = 0.5) {
  for (let i = 0; i < n; i++) {
    const x = r.range(0, W), y = r.range(0, H), rr = r.range(r0, r1);
    for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      gr.addColorStop(0, hexA(c, a)); gr.addColorStop(1, hexA(c, 0));
      g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
    }
  }
}
/** a grid of tiles with grout; each tile a touch different, a few stained */
function tileGrid(g: CanvasRenderingContext2D, W: number, H: number, nx: number, ny: number, a: string, b: string, grout: string, r: Rng, gw = 3, bevel = true) {
  g.fillStyle = grout; g.fillRect(0, 0, W, H);
  const tw = W / nx, th = H / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = mix(a, b, r.range(0, 1) * (r.chance(0.12) ? 1 : 0.35));
    const x = i * tw + gw / 2, y = j * th + gw / 2, w = tw - gw, h = th - gw;
    g.fillStyle = shade(c, r.range(-0.04, 0.04)); g.fillRect(x, y, w, h);
    if (bevel) {
      g.fillStyle = "rgba(255,255,255,0.22)"; g.fillRect(x, y, w, Math.max(1, h * 0.06)); g.fillRect(x, y, Math.max(1, w * 0.06), h);
      g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(x, y + h - Math.max(1, h * 0.06), w, Math.max(1, h * 0.06)); g.fillRect(x + w - Math.max(1, w * 0.06), y, Math.max(1, w * 0.06), h);
    }
    // a gloss streak
    if (r.chance(0.3)) { const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(x, y, w, h); }
  }
}
function planks(g: CanvasRenderingContext2D, W: number, H: number, n: number, a: string, b: string, r: Rng, vertical: boolean) {
  const pw = (vertical ? W : H) / n;
  for (let i = 0; i < n; i++) {
    const c = mix(a, b, r.range(0, 1));
    if (vertical) { g.fillStyle = c; g.fillRect(i * pw, 0, pw, H); } else { g.fillStyle = c; g.fillRect(0, i * pw, W, pw); }
    // grain
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = `rgba(0,0,0,${r.range(0.04, 0.12)})`; g.lineWidth = r.range(0.6, 1.6);
      g.beginPath();
      if (vertical) { const x = i * pw + r.range(2, pw - 2); g.moveTo(x, 0); g.bezierCurveTo(x + r.range(-4, 4), H * 0.3, x + r.range(-4, 4), H * 0.7, x, H); }
      else { const y = i * pw + r.range(2, pw - 2); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + r.range(-4, 4), W * 0.7, y + r.range(-4, 4), W, y); }
      g.stroke();
    }
    if (r.chance(0.5)) { g.fillStyle = "rgba(40,20,10,0.35)"; const kx = vertical ? i * pw + pw / 2 : r.range(0, W), ky = vertical ? r.range(0, H) : i * pw + pw / 2; g.beginPath(); g.ellipse(kx, ky, 4, 7, 0, 0, 6.28); g.fill(); }
    g.fillStyle = "rgba(0,0,0,0.4)";
    if (vertical) g.fillRect(i * pw, 0, 2, H); else g.fillRect(0, i * pw, W, 2);
  }
}

// ==================================================================== walls (one texture = 2 m)
export const WALL_TILE = 2;
export function wallTex(kind: WallKind, a: string, b: string, trim: string): THREE.CanvasTexture {
  return tex(`wall:${kind}:${a}:${b}:${trim}`, () => {
    const W = 512, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(kind.length * 977 + a.charCodeAt(2));
    switch (kind) {
      case "tiles": tileGrid(g, W, W, 10, 10, a, b, shade(b, -0.12), r, 4); blobs(g, W, W, r, 3, "#6a7a60", 20, 60, 0.12); break;
      case "subway": {
        // bevelled white bricks with a coloured band across the middle
        g.fillStyle = shade(b, -0.15); g.fillRect(0, 0, W, W);
        const rows = 16, h = W / rows, w = W / 4;
        for (let j = 0; j < rows; j++) for (let i = -1; i < 5; i++) {
          const band = j === 7 || j === 8;
          const c = band ? trim : mix(a, b, r.range(0, 0.4));
          const x = i * w + (j % 2 ? w / 2 : 0);
          g.fillStyle = c; g.beginPath(); g.roundRect(x + 2, j * h + 2, w - 4, h - 4, 6); g.fill();
          g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x + 6, j * h + 4, w - 12, 3);
        }
        break;
      }
      case "mosaic": {
        const n = 48, s = W / n;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = r.chance(0.05) ? trim : mix(a, b, r.range(0, 1)); g.fillRect(i * s + 0.6, j * s + 0.6, s - 1.2, s - 1.2); }
        break;
      }
      case "wood": planks(g, W, W, 7, a, b, r, true); break;
      case "glass": {
        // dark aquarium glass in frames, lit from below, a few bubbles
        const gr = g.createLinearGradient(0, W, 0, 0); gr.addColorStop(0, shade(a, 0.35)); gr.addColorStop(1, shade(b, -0.35));
        g.fillStyle = gr; g.fillRect(0, 0, W, W);
        blobs(g, W, W, r, 6, "#7af0ff", 30, 80, 0.12);
        for (let k = 0; k < 40; k++) { g.strokeStyle = "rgba(200,250,255,0.35)"; g.lineWidth = 1.2; g.beginPath(); g.arc(r.range(0, W), r.range(0, W), r.range(1.5, 5), 0, 6.28); g.stroke(); }
        g.fillStyle = shade(trim, -0.55); g.fillRect(0, 0, W, 14); g.fillRect(0, W - 14, W, 14); g.fillRect(0, 0, 14, W); g.fillRect(W / 2 - 7, 0, 14, W);
        break;
      }
      case "brick": {
        g.fillStyle = shade(b, -0.35); g.fillRect(0, 0, W, W);
        const rows = 12, h = W / rows, w = W / 4;
        for (let j = 0; j < rows; j++) for (let i = -1; i < 5; i++) {
          const x = i * w + (j % 2 ? w / 2 : 0);
          g.fillStyle = mix(a, b, r.range(0, 1)); g.fillRect(x + 3, j * h + 3, w - 6, h - 6);
          speckle(g, 0, 0, r, 0, 0, 0);
        }
        speckle(g, W, W, r, 900, 0.18, 0.06, 3);
        blobs(g, W, W, r, 4, "#3a4a2a", 30, 90, 0.25);
        break;
      }
      case "concrete": {
        g.fillStyle = a; g.fillRect(0, 0, W, W);
        blobs(g, W, W, r, 14, b, 30, 110, 0.6); speckle(g, W, W, r, 2200, 0.12, 0.08, 2);
        g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, W - 2);
        for (const [x, y] of [[40, 40], [W - 40, 40], [40, W - 40], [W - 40, W - 40]]) { g.fillStyle = "rgba(0,0,0,0.25)"; g.beginPath(); g.arc(x, y, 6, 0, 6.28); g.fill(); }
        // water stains running down
        for (let k = 0; k < 6; k++) { const x = r.range(0, W), gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, "rgba(40,50,40,0)"); gr.addColorStop(1, "rgba(40,50,40,0.25)"); g.fillStyle = gr; g.fillRect(x, r.range(0, W / 2), r.range(6, 22), W); }
        break;
      }
      case "marble": {
        g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 8, b, 60, 160, 0.5);
        for (let k = 0; k < 9; k++) {
          g.strokeStyle = `rgba(90,80,70,${r.range(0.12, 0.3)})`; g.lineWidth = r.range(0.8, 2.4);
          g.beginPath(); let x = r.range(0, W), y = 0; g.moveTo(x, y);
          while (y < W) { x += r.range(-26, 26); y += r.range(14, 40); g.lineTo(x, y); }
          g.stroke();
        }
        g.strokeStyle = shade(trim, 0.1); g.lineWidth = 3; g.strokeRect(1.5, 1.5, W - 3, W - 3);
        break;
      }
      case "rock": {
        g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 22, b, 30, 90, 0.7); blobs(g, W, W, r, 10, shade(a, 0.25), 20, 60, 0.35);
        for (let k = 0; k < 14; k++) { g.strokeStyle = "rgba(0,0,0,0.3)"; g.lineWidth = r.range(1, 2.5); g.beginPath(); let x = r.range(0, W), y = r.range(0, W); g.moveTo(x, y); for (let s = 0; s < 5; s++) { x += r.range(-30, 30); y += r.range(-30, 30); g.lineTo(x, y); } g.stroke(); }
        speckle(g, W, W, r, 1600, 0.2, 0.1, 3);
        break;
      }
      case "ice": {
        const gr = g.createLinearGradient(0, 0, W, W); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, W);
        blobs(g, W, W, r, 10, "#ffffff", 30, 100, 0.35);
        for (let k = 0; k < 18; k++) { g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = r.range(0.6, 1.8); g.beginPath(); let x = r.range(0, W), y = r.range(0, W); g.moveTo(x, y); for (let s = 0; s < 4; s++) { x += r.range(-40, 40); y += r.range(-40, 40); g.lineTo(x, y); } g.stroke(); }
        break;
      }
      case "books": {
        // shelves of book spines
        g.fillStyle = shade(a, -0.4); g.fillRect(0, 0, W, W);
        const rows = 4, h = W / rows;
        const spines = ["#7a2a24", "#2a4a6a", "#3a5a2a", "#6a5a2a", "#4a2a4a", "#8a6a3a", "#2a2a2a", "#a8885a"];
        for (let j = 0; j < rows; j++) {
          let x = 4;
          while (x < W - 4) {
            const w = r.range(9, 22), bh = h * r.range(0.62, 0.86);
            if (r.chance(0.05)) { x += w; continue; }
            const c = r.pick(spines);
            g.fillStyle = c; g.fillRect(x, j * h + h - 12 - bh, w - 1.5, bh);
            g.fillStyle = "rgba(255,230,160,0.35)"; g.fillRect(x + 2, j * h + h - 12 - bh * 0.75, w - 5, 2); g.fillRect(x + 2, j * h + h - 12 - bh * 0.3, w - 5, 2);
            x += w;
          }
          g.fillStyle = a; g.fillRect(0, j * h + h - 12, W, 12);
          g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, j * h + h - 12, W, 2);
        }
        g.fillStyle = a; g.fillRect(0, 0, 10, W); g.fillRect(W - 10, 0, 10, W);
        break;
      }
      case "shops": {
        // a dead shop front: a dark window, a frame, a sign band (no words)
        g.fillStyle = a; g.fillRect(0, 0, W, W);
        g.fillStyle = shade(b, -0.5); g.fillRect(30, 140, W - 60, W - 160);
        const gr = g.createLinearGradient(30, 140, W - 30, W); gr.addColorStop(0, "rgba(255,255,255,0.12)"); gr.addColorStop(0.5, "rgba(255,255,255,0.02)"); gr.addColorStop(1, "rgba(255,255,255,0.08)"); g.fillStyle = gr; g.fillRect(30, 140, W - 60, W - 160);
        g.fillStyle = "#3a3a40"; g.fillRect(W / 2 - 4, 140, 8, W - 160);
        g.fillStyle = trim; g.fillRect(20, 40, W - 40, 70);
        g.fillStyle = "rgba(255,255,255,0.4)"; for (let k = 0; k < 5; k++) g.fillRect(60 + k * 80, 62, 50, 26);
        g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(20, 40, W - 40, 6);
        break;
      }
    }
    return C;
  });
}

// ==================================================================== pool floors (one texture = 4 m)
export const FLOOR_TILE = 4;
export function floorTex(kind: FloorKind, a: string, b: string): THREE.CanvasTexture {
  return tex(`floor:${kind}:${a}:${b}`, () => {
    const W = 512, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(kind.length * 31 + 5);
    switch (kind) {
      case "tiles": {
        tileGrid(g, W, W, 16, 16, a, b, shade(b, -0.2), r, 3, false);
        // the dark lane line down the middle, with its T at the end
        g.fillStyle = shade(b, -0.55); g.fillRect(W / 2 - 18, 0, 36, W);
        break;
      }
      case "mosaic": { const n = 64, s = W / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = mix(a, b, r.range(0, 1)); g.fillRect(i * s + 0.5, j * s + 0.5, s - 1, s - 1); } break; }
      case "stone": {
        g.fillStyle = shade(b, -0.4); g.fillRect(0, 0, W, W);
        const n = 4, s = W / n;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = mix(a, b, r.range(0, 1)); g.beginPath(); g.roundRect(i * s + 4, j * s + 4, s - 8, s - 8, 10); g.fill(); }
        speckle(g, W, W, r, 1800, 0.18, 0.08, 3);
        break;
      }
      case "sand": {
        g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 16, b, 30, 100, 0.6);
        for (let k = 0; k < 30; k++) { g.strokeStyle = `rgba(255,255,255,${r.range(0.04, 0.1)})`; g.lineWidth = 2; g.beginPath(); const y = r.range(0, W); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y - 10, W * 0.6, y + 10, W, y); g.stroke(); }
        speckle(g, W, W, r, 2600, 0.16, 0.12, 2);
        break;
      }
      case "concrete": { g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 14, b, 30, 120, 0.6); speckle(g, W, W, r, 2400, 0.14, 0.08, 2); g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 3; g.strokeRect(0, 0, W, W); break; }
      case "ice": { g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 12, b, 40, 120, 0.6); for (let k = 0; k < 20; k++) { g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1; g.beginPath(); let x = r.range(0, W), y = r.range(0, W); g.moveTo(x, y); for (let s = 0; s < 4; s++) { x += r.range(-50, 50); y += r.range(-50, 50); g.lineTo(x, y); } g.stroke(); } break; }
    }
    return C;
  });
}

// ==================================================================== stepping-tile tops and sides (one texture = 2 m)
export const DECK_TILE = 2;
export function deckTex(kind: DeckKind, a: string, b: string, side = false): THREE.CanvasTexture {
  return tex(`deck:${kind}:${a}:${b}:${side}`, () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(kind.length * 13 + (side ? 7 : 1));
    switch (kind) {
      case "tiles": tileGrid(g, W, W, side ? 8 : 8, side ? 8 : 8, a, b, shade(b, -0.16), r, 3); break;
      case "wood": planks(g, W, W, 5, a, b, r, side); break;
      case "concrete": g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 8, b, 20, 60, 0.6); speckle(g, W, W, r, 900, 0.14, 0.1, 2); break;
      case "marble": g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 5, b, 30, 80, 0.5); for (let k = 0; k < 5; k++) { g.strokeStyle = "rgba(110,100,90,0.25)"; g.lineWidth = 1.2; g.beginPath(); let x = r.range(0, W), y = 0; g.moveTo(x, y); while (y < W) { x += r.range(-14, 14); y += r.range(10, 26); g.lineTo(x, y); } g.stroke(); } break;
      case "metal": {
        g.fillStyle = a; g.fillRect(0, 0, W, W);
        // chequer plate
        for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { g.save(); g.translate(i * 21.3 + 10, j * 21.3 + 10); g.rotate((i + j) % 2 ? 0.7 : -0.7); g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(-7, -2, 14, 4); g.fillStyle = "rgba(0,0,0,0.2)"; g.fillRect(-7, 2, 14, 1.5); g.restore(); }
        blobs(g, W, W, r, 4, "#7a4a2a", 20, 50, 0.25);
        break;
      }
      case "stone": { g.fillStyle = shade(b, -0.35); g.fillRect(0, 0, W, W); const n = 3, s = W / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { g.fillStyle = mix(a, b, r.range(0, 1)); g.beginPath(); g.roundRect(i * s + 3, j * s + 3 + (i % 2 ? s / 3 : 0), s - 6, s - 6, 8); g.fill(); } speckle(g, W, W, r, 700, 0.16, 0.08, 2); break; }
      case "ice": { g.fillStyle = a; g.fillRect(0, 0, W, W); blobs(g, W, W, r, 6, b, 20, 70, 0.6); for (let k = 0; k < 10; k++) { g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 1; g.beginPath(); let x = r.range(0, W), y = r.range(0, W); g.moveTo(x, y); for (let s = 0; s < 3; s++) { x += r.range(-30, 30); y += r.range(-30, 30); g.lineTo(x, y); } g.stroke(); } break; }
      case "moss": { g.fillStyle = shade(b, -0.25); g.fillRect(0, 0, W, W); blobs(g, W, W, r, 18, a, 12, 40, 0.8); blobs(g, W, W, r, 8, "#c8e070", 8, 20, 0.3); speckle(g, W, W, r, 900, 0.2, 0.12, 2); break; }
    }
    if (side) { const gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(20,40,30,0.25)"); g.fillStyle = gr; g.fillRect(0, 0, W, W); }
    return C;
  });
}
/** the ceiling: acoustic panels in a grid (one texture = 2 m) */
export function ceilTex(col: string): THREE.CanvasTexture {
  return tex(`ceil:${col}`, () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(3);
    g.fillStyle = shade(col, -0.25); g.fillRect(0, 0, W, W);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.fillStyle = shade(col, r.range(-0.06, 0.04)); g.fillRect(i * 128 + 3, j * 128 + 3, 122, 122); }
    speckle(g, W, W, r, 1400, 0.12, 0.05, 2);
    blobs(g, W, W, r, 2, "#5a5030", 20, 40, 0.18);
    return C;
  });
}
/** a lamp's face: bright in the middle, soft at the edges */
export function lampTex(kind: "strip" | "square" | "round"): THREE.CanvasTexture {
  return tex(`lamp:${kind}`, () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!;
    g.fillStyle = "#000000"; g.fillRect(0, 0, W, W);
    if (kind === "round") { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.6, "#e8e8e8"); gr.addColorStop(1, "#000000"); g.fillStyle = gr; g.fillRect(0, 0, W, W); }
    else {
      g.fillStyle = "#3a3a3a"; g.fillRect(4, 4, W - 8, W - 8);
      g.fillStyle = "#ffffff"; g.fillRect(12, 12, W - 24, W - 24);
      if (kind === "square") { g.fillStyle = "#c8c8c8"; for (let k = 1; k < 4; k++) { g.fillRect(12, 12 + k * 26, W - 24, 2); g.fillRect(12 + k * 26, 12, 2, W - 24); } }
    }
    return C;
  }, false, true);
}
/** a plain sign plate with a few big letters or a glyph */
export function signTex(text: string, bg: string, fg: string): THREE.CanvasTexture {
  return tex(`sign:${text}:${bg}:${fg}`, () => {
    const C = canvas(256, 128), g = C.getContext("2d")!;
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, 248, 120, 14); g.fill();
    g.strokeStyle = fg; g.lineWidth = 5; g.beginPath(); g.roundRect(12, 12, 232, 104, 10); g.stroke();
    g.fillStyle = fg; g.font = "900 54px Arial Black, Segoe UI, Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 128, 68);
    return C;
  }, false, true);
}

// ==================================================================== small things
export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
export function ringTex(): THREE.CanvasTexture {
  return tex("ring", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2;
    const gr = g.createRadialGradient(c, c, c * 0.55, c, c, c); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.65, "rgba(255,255,255,0.9)"); gr.addColorStop(0.8, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, W);
    return C;
  }, false, true);
}
/** a warning ring: a dashed red circle (the Deep's slam, the Murk's lunge) */
export function warnTex(): THREE.CanvasTexture {
  return tex("warn", () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, c = W / 2;
    g.strokeStyle = "#ffffff"; g.lineWidth = 12;
    for (let k = 0; k < 18; k++) { g.beginPath(); g.arc(c, c, c - 14, (k / 18) * 6.283, ((k + 0.6) / 18) * 6.283); g.stroke(); }
    const gr = g.createRadialGradient(c, c, 0, c, c, c - 10); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.8, "rgba(255,255,255,0.08)"); gr.addColorStop(1, "rgba(255,255,255,0.3)"); g.fillStyle = gr; g.beginPath(); g.arc(c, c, c - 10, 0, 6.28); g.fill();
    return C;
  }, false, true);
}
export function dropTex(): THREE.CanvasTexture {
  return tex("drop", () => {
    const C = canvas(32, 32), g = C.getContext("2d")!, gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.45, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return C;
  }, false, false);
}
export function bubbleTex(): THREE.CanvasTexture {
  return tex("bubble", () => {
    const C = canvas(32, 32), g = C.getContext("2d")!;
    g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 2.5; g.beginPath(); g.arc(16, 16, 12, 0, 6.28); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.8)"; g.beginPath(); g.arc(11, 11, 3, 0, 6.28); g.fill();
    return C;
  }, false, false);
}
export function smokeTex(): THREE.CanvasTexture {
  return tex("smoke", () => {
    const W = 128, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(12);
    for (let i = 0; i < 14; i++) { const x = r.range(36, 92), y = r.range(36, 92), rr = r.range(18, 34); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 6.28); g.fill(); }
    return C;
  }, false, false);
}
/** cracks for the glass tiles (white lines on transparent) */
export function crackTex(): THREE.CanvasTexture {
  return tex("crack", () => {
    const W = 256, C = canvas(W, W), g = C.getContext("2d")!, r = new Rng(21);
    g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineCap = "round";
    for (let k = 0; k < 9; k++) {
      g.lineWidth = r.range(1, 2.6); g.beginPath();
      let x = W / 2 + r.range(-20, 20), y = W / 2 + r.range(-20, 20); g.moveTo(x, y);
      const a = r.range(0, 6.28);
      for (let s = 0; s < 6; s++) { x += Math.cos(a + r.range(-0.6, 0.6)) * r.range(14, 30); y += Math.sin(a + r.range(-0.6, 0.6)) * r.range(14, 30); g.lineTo(x, y); }
      g.stroke();
    }
    return C;
  }, true, true);
}
/** the slide's inside: bright stripes that scroll as the water runs down it */
export function slideTex(a: string, b: string): THREE.CanvasTexture {
  return tex(`slide:${a}:${b}`, () => {
    const C = canvas(64, 256), g = C.getContext("2d")!;
    g.fillStyle = a; g.fillRect(0, 0, 64, 256);
    g.fillStyle = b; for (let k = 0; k < 4; k++) g.fillRect(0, k * 64, 64, 22);
    g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(0, 0, 8, 256); g.fillRect(56, 0, 8, 256);
    return C;
  });
}
export function waterNoiseTex(): THREE.DataTexture {
  const key = "wnoise";
  const hit = cache.get(key);
  if (hit) return hit as THREE.DataTexture;
  const N = 128, data = new Uint8Array(N * N * 4), r = new Rng(77);
  // a smooth tileable noise: a few octaves of value noise
  const grid = (s: number) => { const g: number[] = []; for (let i = 0; i < s * s; i++) g.push(r.next()); return g; };
  const octs = [[8, 0.5], [16, 0.3], [32, 0.2]].map(([s, a]) => ({ s, a, g: grid(s) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const o of octs) {
      const fx = (x / N) * o.s, fy = (y / N) * o.s, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const at = (i: number, j: number) => o.g[((j + o.s) % o.s) * o.s + ((i + o.s) % o.s)];
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      v += o.a * ((at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy) + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy);
    }
    const k = (y * N + x) * 4; data[k] = data[k + 1] = data[k + 2] = Math.round(v * 255); data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  cache.set(key, t);
  return t;
}
