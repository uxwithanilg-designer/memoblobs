// Blockbound — textures drawn on canvases at load time (no image files). Every block style gets an atlas: the top of
// the block (grass with tiny blades, sand ripples, fresh snow, stone tiles, boards, candy swirls, riveted plates,
// crystal facets, cloud puffs, moss, neon grids, coral, basalt with glowing seams, gold) above its side (soil with
// pebbles and a lip of turf dripping over the edge). Then the special blocks — cracked crumble blocks, ice, movers,
// the red and blue blink blocks, bounce pads, conveyor chevrons, lava, the golden goal and the planks you build —
// plus the crate, the flag cloth, the portal swirl, the seas far below, soft clouds, glows and name tags.
import * as THREE from "three";
import { Rng, hash, mix, shade } from "./core";
import type { Turf, World } from "./worlds";

const cache = new Map<string, THREE.Texture>();
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function tex(key: string, make: () => HTMLCanvasElement, repeat = false, mip = true): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit as THREE.CanvasTexture;
  const t = new THREE.CanvasTexture(make());
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
export function disposeArt() { for (const t of cache.values()) t.dispose(); cache.clear(); }

const S = 128; // one face, in pixels

function speckle(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, r: Rng, n: number, dark: number, light: number, size = 3) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r.chance(0.5) ? `rgba(0,0,0,${r.range(0.02, dark)})` : `rgba(255,255,255,${r.range(0.02, light)})`;
    const s = r.range(1, size);
    g.fillRect(x0 + r.range(0, w), y0 + r.range(0, h), s, s);
  }
}
/** a soft light rim round a face (the bevel catches the light) */
function rim(g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, k = 0.22) {
  const gr = (x: number, y: number, x2: number, y2: number) => { const l = g.createLinearGradient(x, y, x2, y2); l.addColorStop(0, `rgba(255,255,255,${k})`); l.addColorStop(1, "rgba(255,255,255,0)"); return l; };
  g.fillStyle = gr(x0, y0, x0, y0 + 9); g.fillRect(x0, y0, w, 9);
  g.fillStyle = gr(x0, y0, x0 + 9, y0); g.fillRect(x0, y0, 9, h);
  const d = (x: number, y: number, x2: number, y2: number) => { const l = g.createLinearGradient(x, y, x2, y2); l.addColorStop(0, `rgba(0,0,0,${k * 0.7})`); l.addColorStop(1, "rgba(0,0,0,0)"); return l; };
  g.fillStyle = d(x0, y0 + h, x0, y0 + h - 9); g.fillRect(x0, y0 + h - 9, w, 9);
  g.fillStyle = d(x0 + w, y0, x0 + w - 9, y0); g.fillRect(x0 + w - 9, y0, 9, h);
}

/** the top of a block of this turf, painted into a square */
function paintTop(g: CanvasRenderingContext2D, turf: Turf, a: string, b: string, r: Rng, x0 = 0, y0 = 0) {
  const w = S, h = S;
  g.fillStyle = a; g.fillRect(x0, y0, w, h);
  switch (turf) {
    case "grass": case "moss": {
      // soft patches of the second tone, then little blades
      for (let i = 0; i < 9; i++) { const x = x0 + r.range(0, w), y = y0 + r.range(0, h), rr = r.range(12, 30); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, b); gr.addColorStop(1, `${b}00`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 70; i++) {
        const x = x0 + r.range(4, w - 4), y = y0 + r.range(6, h - 4);
        g.strokeStyle = r.chance(0.5) ? shade(a, 0.22) : shade(a, -0.16); g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-2, 2), y - r.range(3, 6)); g.stroke();
      }
      if (turf === "moss") speckle(g, x0, y0, w, h, r, 120, 0.12, 0.08, 4);
      if (turf === "grass" && r.chance(0.8)) for (let i = 0; i < 3; i++) { g.fillStyle = r.pick(["#ffffff", "#ffe14a", "#ff8ab8"]); const x = x0 + r.range(10, w - 10), y = y0 + r.range(10, h - 10); g.beginPath(); g.arc(x, y, 2.2, 0, 6.28); g.fill(); }
      break;
    }
    case "sand": case "coral": {
      for (let i = 0; i < 7; i++) { g.strokeStyle = `rgba(0,0,0,0.06)`; g.lineWidth = 3; g.beginPath(); const y = y0 + (i + 0.5) * (h / 7) + r.range(-4, 4); g.moveTo(x0, y); g.bezierCurveTo(x0 + w * 0.3, y - 5, x0 + w * 0.7, y + 5, x0 + w, y); g.stroke(); }
      speckle(g, x0, y0, w, h, r, 360, 0.08, 0.12, 2);
      if (turf === "coral") for (let i = 0; i < 6; i++) { g.fillStyle = r.pick(["#ff7a9a", "#ffb07a", "#ffffff"]); g.beginPath(); g.arc(x0 + r.range(8, w - 8), y0 + r.range(8, h - 8), r.range(2, 4), 0, 6.28); g.fill(); }
      break;
    }
    case "snow": case "cloud": {
      for (let i = 0; i < 10; i++) { const x = x0 + r.range(0, w), y = y0 + r.range(0, h), rr = r.range(14, 34); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, b); gr.addColorStop(1, `${b}00`); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 26; i++) { g.fillStyle = "rgba(255,255,255,0.9)"; g.fillRect(x0 + r.range(0, w), y0 + r.range(0, h), 1.5, 1.5); }
      break;
    }
    case "stone": case "basalt": {
      // four slabs with mortar, cracks
      g.fillStyle = b;
      g.fillRect(x0 + 3, y0 + 3, w / 2 - 5, h / 2 - 5); g.fillRect(x0 + w / 2 + 2, y0 + h / 2 + 2, w / 2 - 5, h / 2 - 5);
      g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 2; g.strokeRect(x0 + 2, y0 + 2, w / 2 - 3, h / 2 - 3); g.strokeRect(x0 + w / 2 + 1, y0 + 2, w / 2 - 3, h / 2 - 3); g.strokeRect(x0 + 2, y0 + h / 2 + 1, w / 2 - 3, h / 2 - 3); g.strokeRect(x0 + w / 2 + 1, y0 + h / 2 + 1, w / 2 - 3, h / 2 - 3);
      speckle(g, x0, y0, w, h, r, 260, 0.1, 0.08, 3);
      if (turf === "basalt") { g.strokeStyle = "rgba(255,120,40,0.75)"; g.lineWidth = 1.6; for (let i = 0; i < 3; i++) { g.beginPath(); let x = x0 + r.range(10, w - 10), y = y0 + r.range(10, h - 10); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += r.range(-14, 14); y += r.range(-14, 14); g.lineTo(x, y); } g.stroke(); } }
      break;
    }
    case "boards": {
      for (let i = 0; i < 4; i++) {
        const y = y0 + i * (h / 4);
        g.fillStyle = i % 2 ? a : b; g.fillRect(x0, y, w, h / 4);
        for (let k = 0; k < 8; k++) { g.strokeStyle = `rgba(0,0,0,${r.range(0.04, 0.1)})`; g.lineWidth = 1; g.beginPath(); const yy = y + r.range(3, h / 4 - 3); g.moveTo(x0, yy); g.bezierCurveTo(x0 + w * 0.3, yy + r.range(-2, 2), x0 + w * 0.7, yy + r.range(-2, 2), x0 + w, yy); g.stroke(); }
        g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(x0, y + h / 4 - 2, w, 2);
        g.fillStyle = "#6a5a48"; g.beginPath(); g.arc(x0 + 10, y + h / 8, 2, 0, 6.28); g.arc(x0 + w - 10, y + h / 8, 2, 0, 6.28); g.fill();
      }
      break;
    }
    case "candy": {
      g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
      for (let i = -4; i < 8; i++) { g.fillStyle = i % 2 ? b : "#ffffff"; g.beginPath(); const x = x0 + i * 26; g.moveTo(x, y0); g.lineTo(x + 13, y0); g.lineTo(x + 13 + h, y0 + h); g.lineTo(x + h, y0 + h); g.fill(); }
      g.restore();
      g.fillStyle = "rgba(255,255,255,0.35)"; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(x0 + r.range(6, w - 6), y0 + r.range(6, h - 6), r.range(1.5, 3), 0, 6.28); g.fill(); }
      break;
    }
    case "metal": case "gold": {
      const gr = g.createLinearGradient(x0, y0, x0 + w, y0 + h); gr.addColorStop(0, shade(a, 0.18)); gr.addColorStop(0.5, a); gr.addColorStop(1, shade(b, -0.08)); g.fillStyle = gr; g.fillRect(x0, y0, w, h);
      g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 2; g.strokeRect(x0 + 8, y0 + 8, w - 16, h - 16);
      for (const [cx, cy] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { g.fillStyle = shade(a, -0.25); g.beginPath(); g.arc(x0 + cx, y0 + cy, 4, 0, 6.28); g.fill(); g.fillStyle = shade(a, 0.4); g.beginPath(); g.arc(x0 + cx - 1, y0 + cy - 1, 1.6, 0, 6.28); g.fill(); }
      if (turf === "gold") { g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.moveTo(x0 + w * 0.2, y0); g.lineTo(x0 + w * 0.42, y0); g.lineTo(x0, y0 + h * 0.42); g.lineTo(x0, y0 + h * 0.2); g.fill(); }
      break;
    }
    case "crystal": {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = i % 2 ? shade(a, 0.16) : shade(b, -0.06);
        g.beginPath(); g.moveTo(x0 + w / 2, y0 + h / 2);
        const a0 = (i / 7) * 6.283 + r.range(-0.2, 0.2), a1 = ((i + 1) / 7) * 6.283;
        g.lineTo(x0 + w / 2 + Math.cos(a0) * w, y0 + h / 2 + Math.sin(a0) * h); g.lineTo(x0 + w / 2 + Math.cos(a1) * w, y0 + h / 2 + Math.sin(a1) * h); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.5)"; for (let i = 0; i < 10; i++) { const x = x0 + r.range(8, w - 8), y = y0 + r.range(8, h - 8); g.fillRect(x - 0.5, y - 3, 1, 6); g.fillRect(x - 3, y - 0.5, 6, 1); }
      break;
    }
    case "neon": {
      g.strokeStyle = b; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x0 + (i * w) / 4, y0); g.lineTo(x0 + (i * w) / 4, y0 + h); g.moveTo(x0, y0 + (i * h) / 4); g.lineTo(x0 + w, y0 + (i * h) / 4); g.stroke(); }
      g.strokeStyle = "#7a7aff"; g.lineWidth = 3; g.shadowColor = "#7a7aff"; g.shadowBlur = 8; g.strokeRect(x0 + 5, y0 + 5, w - 10, h - 10); g.shadowBlur = 0;
      break;
    }
  }
  rim(g, x0, y0, w, h, 0.2);
}
/** a block's side: soil (or stone, or wood) with pebbles, and a lip of turf over the top edge */
function paintSide(g: CanvasRenderingContext2D, side: string, lip: string | null, r: Rng, x0 = 0, y0 = 0, layered = true, drip = true) {
  const w = S, h = S;
  const gr = g.createLinearGradient(x0, y0, x0, y0 + h); gr.addColorStop(0, shade(side, 0.06)); gr.addColorStop(1, shade(side, -0.14));
  g.fillStyle = gr; g.fillRect(x0, y0, w, h);
  if (layered) for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(0,0,0,${0.04 + i * 0.02})`; g.fillRect(x0, y0 + h * (0.42 + i * 0.2), w, 3); }
  for (let i = 0; i < 16; i++) { g.fillStyle = r.chance(0.5) ? shade(side, -0.22) : shade(side, 0.14); g.beginPath(); g.ellipse(x0 + r.range(6, w - 6), y0 + r.range(h * 0.3, h - 6), r.range(2, 5), r.range(1.5, 3.5), 0, 0, 6.28); g.fill(); }
  speckle(g, x0, y0, w, h, r, 200, 0.08, 0.06, 2);
  if (lip) {
    // the turf hangs over the edge in little drips
    g.fillStyle = lip;
    g.fillRect(x0, y0, w, h * 0.16);
    if (drip) for (let x = 0; x < w; x += 10) { const d = r.range(4, 16); g.beginPath(); g.moveTo(x0 + x, y0 + h * 0.15); g.lineTo(x0 + x + 10, y0 + h * 0.15); g.lineTo(x0 + x + 5, y0 + h * 0.15 + d); g.fill(); }
    g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(x0, y0, w, 4);
    g.fillStyle = "rgba(0,0,0,0.08)"; g.fillRect(x0, y0 + h * 0.16 + 14, w, 2);
  }
  rim(g, x0, y0, w, h, 0.14);
}

/** an atlas for a block: the top over the side (the block geometry maps its faces to the halves) */
function atlas(key: string, top: (g: CanvasRenderingContext2D, r: Rng) => void, side: (g: CanvasRenderingContext2D, r: Rng) => void) {
  return tex(key, () => {
    const C = canvas(S, S * 2), g = C.getContext("2d")!, r = new Rng(hash(key.length, key.charCodeAt(2) || 7, key.charCodeAt(key.length - 1) || 3));
    top(g, r);
    g.save(); g.translate(0, S); side(g, r); g.restore();
    return C;
  });
}

export type BlockStyle = "ground" | "path" | "goal" | "root" | "crumble" | "ice" | "mover" | "blinkA" | "blinkB" | "bounce" | "bridge" | "check";
export function blockTex(style: BlockStyle, W: World): THREE.CanvasTexture {
  const k = `blk:${style}:${W.name}`;
  switch (style) {
    case "ground": return atlas(k, (g, r) => paintTop(g, W.turf, W.top[0], W.top[1], r), (g, r) => paintSide(g, W.side, W.lip, r, 0, 0, W.turf !== "boards" && W.turf !== "metal", W.turf !== "metal" && W.turf !== "neon"));
    case "root": return atlas(k, (g, r) => paintSide(g, W.root, null, r), (g, r) => paintSide(g, W.root, null, r));
    case "path": case "check": return atlas(k, (g, r) => {
      paintTop(g, "stone", W.path, shade(W.path, -0.06), r);
      if (style === "check") { g.fillStyle = shade(W.accent, 0.1); g.fillRect(0, S / 2 - 6, S, 12); g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(0, S / 2 - 6, S, 3); }
    }, (g, r) => paintSide(g, shade(W.path, -0.22), null, r, 0, 0, false));
    case "goal": return atlas(k, (g, r) => {
      paintTop(g, "gold", "#ffd84a", "#f0b830", r);
      g.fillStyle = "rgba(255,255,255,0.55)"; star(g, S / 2, S / 2, 30, 13);
    }, (g, r) => paintSide(g, "#e0a030", "#ffd84a", r, 0, 0, false, false));
    case "crumble": return atlas(k, (g, r) => {
      const a = mix(W.top[0], "#d8b070", 0.65);
      paintTop(g, "sand", a, shade(a, -0.08), r);
      g.strokeStyle = "rgba(60,30,10,0.5)"; g.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) { g.beginPath(); let x = S / 2 + r.range(-10, 10), y = S / 2 + r.range(-10, 10); g.moveTo(x, y); for (let q = 0; q < 4; q++) { x += r.range(-22, 22); y += r.range(-22, 22); g.lineTo(x, y); } g.stroke(); }
    }, (g, r) => {
      paintSide(g, mix(W.side, "#c8925a", 0.5), null, r);
      g.strokeStyle = "rgba(60,30,10,0.45)"; g.lineWidth = 2;
      for (let i = 0; i < 3; i++) { g.beginPath(); let x = r.range(10, S - 10), y = 4; g.moveTo(x, y); for (let q = 0; q < 4; q++) { x += r.range(-14, 14); y += r.range(14, 30); g.lineTo(x, y); } g.stroke(); }
    });
    case "ice": return atlas(k, (g, r) => {
      const gr = g.createLinearGradient(0, 0, S, S); gr.addColorStop(0, "#e8fbff"); gr.addColorStop(0.5, "#a8e4fa"); gr.addColorStop(1, "#c8f0ff"); g.fillStyle = gr; g.fillRect(0, 0, S, S);
      g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); const x = r.range(10, S - 30); g.moveTo(x, r.range(10, 40)); g.lineTo(x + 30, r.range(60, 110)); g.stroke(); }
      rim(g, 0, 0, S, S, 0.35);
    }, (g) => { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, "#c8f0ff"); gr.addColorStop(1, "#5ab8e8"); g.fillStyle = gr; g.fillRect(0, 0, S, S); g.fillStyle = "rgba(255,255,255,0.4)"; g.fillRect(0, 0, S, 10); rim(g, 0, 0, S, S, 0.3); });
    case "mover": return atlas(k, (g, r) => {
      paintTop(g, "boards", "#e8b060", "#d8a050", r);
      g.fillStyle = "#3ac8ff"; g.fillRect(0, 0, S, 8); g.fillRect(0, S - 8, S, 8); g.fillRect(0, 0, 8, S); g.fillRect(S - 8, 0, 8, S);
    }, (g, r) => { paintSide(g, "#3a9ad8", null, r, 0, 0, false); g.fillStyle = "#ffe14a"; for (let i = -2; i < 8; i++) { g.beginPath(); g.moveTo(i * 24, S); g.lineTo(i * 24 + 12, S); g.lineTo(i * 24 + 30, S - 18); g.lineTo(i * 24 + 18, S - 18); g.fill(); } });
    case "blinkA": case "blinkB": {
      const c = style === "blinkA" ? "#ff4a6a" : "#3a8aff";
      return atlas(k, (g) => {
        const gr = g.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S * 0.75); gr.addColorStop(0, shade(c, 0.45)); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(0, 0, S, S);
        g.fillStyle = "rgba(255,255,255,0.55)";
        if (style === "blinkA") { g.beginPath(); g.arc(S / 2, S / 2, 18, 0, 6.28); g.fill(); } else g.fillRect(S / 2 - 16, S / 2 - 16, 32, 32);
        rim(g, 0, 0, S, S, 0.4);
      }, (g) => { const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, shade(c, 0.2)); gr.addColorStop(1, shade(c, -0.3)); g.fillStyle = gr; g.fillRect(0, 0, S, S); rim(g, 0, 0, S, S, 0.35); });
    }
    case "bounce": return atlas(k, (g, r) => { paintTop(g, W.turf, W.top[0], W.top[1], r); }, (g, r) => { paintSide(g, "#ff6ab0", null, r, 0, 0, false); g.fillStyle = "rgba(255,255,255,0.6)"; for (let i = 0; i < 4; i++) g.fillRect(0, 30 + i * 24, S, 5); });
    case "bridge": return atlas(k, (g, r) => paintTop(g, "boards", "#f0c070", "#e0ac58", r), (g, r) => paintSide(g, "#c88a48", null, r, 0, 0, false));
  }
}
/** conveyor tops: dark rubber with yellow chevrons pointing +v (repeats, so it can scroll) */
export function beltTex(): THREE.CanvasTexture {
  return tex("belt", () => {
    const C = canvas(S, S), g = C.getContext("2d")!;
    g.fillStyle = "#3a3a44"; g.fillRect(0, 0, S, S);
    g.fillStyle = "#ffd23a";
    for (let k = 0; k < 2; k++) { const y = k * 64 + 16; g.beginPath(); g.moveTo(24, y + 30); g.lineTo(64, y); g.lineTo(104, y + 30); g.lineTo(88, y + 38); g.lineTo(64, y + 20); g.lineTo(40, y + 38); g.fill(); }
    g.fillStyle = "rgba(255,255,255,0.1)"; g.fillRect(0, 0, 6, S); g.fillRect(S - 6, 0, 6, S);
    return C;
  }, true);
}
export function lavaTex(): THREE.CanvasTexture {
  return tex("lava", () => {
    const C = canvas(S, S), g = C.getContext("2d")!, r = new Rng(77);
    g.fillStyle = "#ff5a10"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) { const x = r.range(0, S), y = r.range(0, S), rr = r.range(8, 26); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, r.chance(0.5) ? "#ffe060" : "#ff9a20"); gr.addColorStop(1, "rgba(255,90,16,0)"); g.fillStyle = gr; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) g.fillRect(x - rr + ox, y - rr + oy, rr * 2, rr * 2); }
    for (let i = 0; i < 10; i++) { g.fillStyle = "rgba(120,20,0,0.35)"; g.beginPath(); g.ellipse(r.range(0, S), r.range(0, S), r.range(6, 16), r.range(3, 7), r.range(0, 3), 0, 6.28); g.fill(); }
    return C;
  }, true);
}
function star(g: CanvasRenderingContext2D, cx: number, cy: number, R: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
export function crateTex(): THREE.CanvasTexture {
  return tex("crate", () => {
    const C = canvas(S, S), g = C.getContext("2d")!, r = new Rng(5);
    g.fillStyle = "#d89a50"; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? "#cf9048" : "#e0a45a"; g.fillRect(0, i * 26, S, 26); g.fillStyle = "rgba(0,0,0,0.15)"; g.fillRect(0, i * 26 + 24, S, 2); }
    g.fillStyle = "#8a5a2a"; g.fillRect(0, 0, S, 12); g.fillRect(0, S - 12, S, 12); g.fillRect(0, 0, 12, S); g.fillRect(S - 12, 0, 12, S);
    g.save(); g.translate(S / 2, S / 2); g.rotate(Math.PI / 4); g.fillRect(-6, -78, 12, 156); g.restore();
    // a little block icon
    g.fillStyle = "#ffffff"; g.fillRect(S / 2 - 18, S / 2 - 18, 36, 36); g.fillStyle = "#5ad04a"; g.fillRect(S / 2 - 18, S / 2 - 18, 36, 11); g.fillStyle = "#a8703e"; g.fillRect(S / 2 - 18, S / 2 - 7, 36, 25);
    g.strokeStyle = "#3a2a1a"; g.lineWidth = 3; g.strokeRect(S / 2 - 18, S / 2 - 18, 36, 36);
    speckle(g, 0, 0, S, S, r, 120, 0.1, 0.06, 2);
    return C;
  });
}
/** the flag cloth: white with a star (tinted per world by the material) */
export function flagTex(): THREE.CanvasTexture {
  return tex("flag", () => {
    const C = canvas(64, 48), g = C.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 64, 48);
    g.fillStyle = "rgba(0,0,0,0.12)"; g.fillRect(0, 40, 64, 8);
    g.fillStyle = "#ffffff"; g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2; star(g, 32, 22, 14, 6); g.stroke();
    return C;
  });
}
/** the portal's swirl (additive, rotates) */
export function swirlTex(): THREE.CanvasTexture {
  return tex("swirl", () => {
    const C = canvas(256, 256), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(128, 128, 4, 128, 128, 128); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,230,140,0.85)"); gr.addColorStop(1, "rgba(255,170,40,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.35 - i * 0.03})`; g.lineWidth = 7 - i * 0.6;
      g.beginPath();
      for (let k = 0; k < 60; k++) { const t = k / 60, a = t * 5 + (i * Math.PI) / 3, rr = 12 + t * 110; g.lineTo(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr); }
      g.stroke();
    }
    return C;
  }, false, false);
}
export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** a soft round shadow */
export function blobTex(): THREE.CanvasTexture {
  return tex("blob", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(0.6, "rgba(0,0,0,0.3)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** a soft cloud puff (sprites in the sky, and the cloud sea) */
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
/** what lies far below: a sea of clouds, water, lava, snow, sand or the dark */
export function seaTex(kind: string, col: string): THREE.CanvasTexture {
  return tex(`sea:${kind}:${col}`, () => {
    const C = canvas(256, 256), g = C.getContext("2d")!, r = new Rng(hash(kind.length, 31));
    g.fillStyle = col; g.fillRect(0, 0, 256, 256);
    const blobs = (n: number, c1: string, c2: string, r0: number, r1: number) => {
      for (let i = 0; i < n; i++) { const x = r.range(0, 256), y = r.range(0, 256), rr = r.range(r0, r1); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) g.fillRect(x - rr + ox, y - rr + oy, rr * 2, rr * 2); }
    };
    if (kind === "clouds") { blobs(40, "rgba(255,255,255,0.9)", "rgba(255,255,255,0)", 20, 60); blobs(20, "rgba(200,215,240,0.35)", "rgba(200,215,240,0)", 20, 50); }
    else if (kind === "water") { blobs(30, `${shade(col, 0.25)}aa`, `${col}00`, 20, 50); g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 2; for (let i = 0; i < 40; i++) { const x = r.range(0, 256), y = r.range(0, 256); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 3, x + 12, y); g.stroke(); } }
    else if (kind === "lava") { blobs(30, "rgba(255,220,80,0.8)", "rgba(255,90,16,0)", 14, 40); blobs(14, "rgba(90,10,0,0.45)", "rgba(90,10,0,0)", 14, 30); }
    else if (kind === "snow") { blobs(30, "rgba(255,255,255,0.9)", "rgba(255,255,255,0)", 20, 50); blobs(16, "rgba(160,190,230,0.3)", "rgba(160,190,230,0)", 20, 50); }
    else if (kind === "sand") { blobs(26, `${shade(col, 0.2)}cc`, `${col}00`, 20, 50); g.strokeStyle = "rgba(0,0,0,0.08)"; g.lineWidth = 3; for (let i = 0; i < 12; i++) { const y = r.range(0, 256); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y - 10, 170, y + 10, 256, y); g.stroke(); } }
    else { for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.2, 0.9)})`; const s = r.range(0.6, 1.8); g.fillRect(r.range(0, 256), r.range(0, 256), s, s); } }
    return C;
  }, true);
}
/** a name tag over a rival */
export function labelTex(text: string, col: string): THREE.CanvasTexture {
  return tex(`lbl:${text}:${col}`, () => {
    const C = canvas(256, 64), g = C.getContext("2d")!;
    g.font = "bold 34px system-ui, Segoe UI, Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    const w = Math.min(240, g.measureText(text).width + 34);
    g.fillStyle = "rgba(20,20,40,0.6)"; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 48, 22); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(128 - w / 2 + 20, 32, 7, 0, 6.28); g.fill();
    g.fillStyle = "#ffffff"; g.fillText(text, 128 + 8, 33);
    return C;
  }, false, false);
}
/** the beacon's and the core's glowing rune */
export function runeTex(): THREE.CanvasTexture {
  return tex("rune", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.strokeStyle = "#ffffff"; g.lineWidth = 6; g.shadowColor = "#ffffff"; g.shadowBlur = 10;
    g.beginPath(); g.arc(64, 64, 44, 0, 6.28); g.stroke();
    g.beginPath(); g.moveTo(64, 26); g.lineTo(96, 84); g.lineTo(32, 84); g.closePath(); g.stroke();
    return C;
  }, false, false);
}
