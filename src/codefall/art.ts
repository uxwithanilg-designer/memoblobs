// Codefall Racer — textures drawn on canvases at load time (no image files): each world's glyph atlas (its kind of
// code, drawn procedurally where a font might not have the symbol, so it shows on every phone), soft glow strips for
// neon tubes and trails, the road's grid, the boost pad chevrons, the firewall's hex mesh, round glows, the finish
// banner and floating text.
import * as THREE from "three";
import { Rng } from "./core";
import type { GlyphStyle } from "./worlds";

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

// ---------------------------------------------------------------- glyphs
const KATA = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ";
const LAT = "ABCDEFGHJKLMNPQRSTUVWXYZ";
/** a stroke glyph on a 4×6 grid (looks like an alien alphabet, the same on every device) */
function strokes(g: CanvasRenderingContext2D, r: Rng, x: number, y: number, s: number, n: number, mirror: boolean) {
  const P = (i: number, j: number): [number, number] => [x + s * (0.2 + (mirror ? 3 - i : i) * 0.2), y + s * (0.14 + j * 0.144)];
  g.beginPath();
  for (let k = 0; k < n; k++) {
    const kind = r.int(0, 4);
    if (kind === 0) { const j = r.int(0, 5); g.moveTo(...P(0, j)); g.lineTo(...P(3, j)); }
    else if (kind === 1) { const i = r.int(0, 3), a = r.int(0, 2); g.moveTo(...P(i, a)); g.lineTo(...P(i, a + r.int(2, 3))); }
    else if (kind === 2) { const i = r.int(0, 1), j = r.int(0, 3); g.moveTo(...P(i, j)); g.lineTo(...P(i + 2, j + 2)); }
    else if (kind === 3) { const i = r.int(1, 3), j = r.int(0, 3); g.moveTo(...P(i, j)); g.lineTo(...P(i - 1, j + 2)); }
    else { const i = r.int(0, 2), j = r.int(0, 4); g.moveTo(...P(i, j)); g.lineTo(...P(i + 1, j)); g.lineTo(...P(i + 1, j + 1)); }
  }
  g.stroke();
}
function pixelSprite(g: CanvasRenderingContext2D, r: Rng, x: number, y: number, s: number) {
  const n = 5, c = s / 7;
  for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) if (r.chance(0.5)) { g.fillRect(x + c * (1 + i), y + c * (1 + j), c, c); g.fillRect(x + c * (1 + 4 - i), y + c * (1 + j), c, c); }
}
function shape(g: CanvasRenderingContext2D, r: Rng, x: number, y: number, s: number, kind: number) {
  const cx = x + s / 2, cy = y + s / 2, R = s * 0.3;
  g.beginPath();
  switch (kind % 6) {
    case 0: g.moveTo(cx, cy - R); g.lineTo(cx + R, cy + R * 0.8); g.lineTo(cx - R, cy + R * 0.8); g.closePath(); break;
    case 1: g.arc(cx, cy, R, 0, Math.PI * 2); break;
    case 2: g.rect(cx - R * 0.85, cy - R * 0.85, R * 1.7, R * 1.7); break;
    case 3: g.moveTo(cx, cy - R); g.lineTo(cx + R, cy); g.lineTo(cx, cy + R); g.lineTo(cx - R, cy); g.closePath(); break;
    case 4: for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; if (k) g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); else g.moveTo(cx + R, cy); } g.closePath(); break;
    case 5: g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); break;
  }
  if (r.chance(0.35) && kind % 6 !== 5) g.fill(); else g.stroke();
}
function special(g: CanvasRenderingContext2D, r: Rng, style: GlyphStyle, x: number, y: number, s: number): boolean {
  const cx = x + s / 2, cy = y + s / 2;
  switch (style) {
    case "circuit": {
      g.beginPath(); const a = r.int(0, 3);
      g.moveTo(x + s * 0.2, cy); g.lineTo(cx, cy); g.lineTo(cx, a % 2 ? y + s * 0.2 : y + s * 0.8);
      if (a > 1) { g.moveTo(cx, cy); g.lineTo(x + s * 0.8, cy + (a === 2 ? -s * 0.2 : s * 0.2)); }
      g.stroke(); g.beginPath(); g.arc(cx, cy, s * 0.07, 0, Math.PI * 2); g.fill(); return true;
    }
    case "wave": { g.beginPath(); const f = r.int(1, 3), A = s * r.range(0.08, 0.2); for (let k = 0; k <= 20; k++) { const px = x + s * (0.15 + 0.7 * k / 20), py = cy + Math.sin(k / 20 * Math.PI * 2 * f) * A + (r.chance(0.5) ? 0 : 0); if (k) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); return true; }
    case "leaf": { g.beginPath(); g.moveTo(cx, y + s * 0.85); g.quadraticCurveTo(x + s * 0.1, cy, cx, y + s * 0.15); g.quadraticCurveTo(x + s * 0.9, cy, cx, y + s * 0.85); g.moveTo(cx, y + s * 0.8); g.lineTo(cx, y + s * 0.25); g.stroke(); return true; }
    case "petal": { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + r.next(); g.beginPath(); g.ellipse(cx + Math.cos(a) * s * 0.15, cy + Math.sin(a) * s * 0.15, s * 0.14, s * 0.07, a, 0, Math.PI * 2); g.fill(); } return true; }
    case "bolt": { g.beginPath(); g.moveTo(cx + s * 0.15, y + s * 0.12); g.lineTo(cx - s * 0.12, cy + s * 0.02); g.lineTo(cx + s * 0.08, cy + s * 0.02); g.lineTo(cx - s * 0.15, y + s * 0.88); g.stroke(); return true; }
    case "solar": { g.beginPath(); g.arc(cx, cy, s * 0.14, 0, Math.PI * 2); g.fill(); g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.moveTo(cx + Math.cos(a) * s * 0.22, cy + Math.sin(a) * s * 0.22); g.lineTo(cx + Math.cos(a) * s * 0.36, cy + Math.sin(a) * s * 0.36); } g.stroke(); return true; }
    case "hazard": { if (r.chance(0.5)) { g.beginPath(); g.moveTo(cx, y + s * 0.15); g.lineTo(x + s * 0.85, y + s * 0.82); g.lineTo(x + s * 0.15, y + s * 0.82); g.closePath(); g.stroke(); g.fillRect(cx - s * 0.03, cy - s * 0.08, s * 0.06, s * 0.22); g.fillRect(cx - s * 0.03, cy + s * 0.2, s * 0.06, s * 0.06); } else { for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, s * 0.34, a - 0.5, a + 0.5); g.closePath(); g.fill(); } } return true; }
    case "void": { g.beginPath(); if (r.chance(0.5)) { g.arc(cx, cy, s * r.range(0.12, 0.3), 0, Math.PI * 2); g.stroke(); if (r.chance(0.5)) { g.moveTo(x + s * 0.25, y + s * 0.75); g.lineTo(x + s * 0.75, y + s * 0.25); g.stroke(); } } else { g.arc(cx, cy, s * 0.07, 0, Math.PI * 2); g.fill(); } return true; }
  }
  return false;
}
/** an 8×8 atlas of white glyphs on black for a world's code */
export function glyphAtlas(style: GlyphStyle): THREE.CanvasTexture {
  return tex(`glyph:${style}`, () => {
    const C = canvas(512, 512), g = C.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512);
    g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = 6;
    g.textAlign = "center"; g.textBaseline = "middle";
    const r = new Rng(style.length * 977 + style.charCodeAt(0) * 31);
    const font = (px: number, w = 700) => { g.font = `${w} ${px}px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace`; };
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) * 64, y = Math.floor(i / 8) * 64, cx = x + 32, cy = y + 33;
      g.save();
      g.beginPath(); g.rect(x, y, 64, 64); g.clip();
      const txt = (s: string, px = 46, mirror = false) => { font(px); if (mirror) { g.translate(cx, cy); g.scale(-1, 1); g.fillText(s, 0, 0); } else g.fillText(s, cx, cy); };
      switch (style) {
        case "rain": case "root":
          if (i % 3 === 0) txt(r.pick([..."0123456789"]), 44, r.chance(0.5));
          else if (i % 3 === 1 && style === "root") txt(r.pick([..."#$%&ROOT01"]), 44);
          else strokes(g, r, x, y, 64, r.int(2, 4), r.chance(0.5));
          break;
        case "hex": txt("0123456789ABCDEF"[i % 16], 46); break;
        case "binary": txt(i % 2 ? "1" : "0", r.chance(0.3) ? 38 : 48); break;
        case "ascii": txt(r.pick([..."<>_$#@%&*+=;:/\\|~^[]{}"]), 44); break;
        case "shapes": case "prism": if (style === "prism" && i % 3 === 0) txt(r.pick([..."0123456789"]), 42); else { g.lineWidth = 5; shape(g, r, x, y, 64, i); } break;
        case "error": if (i % 4 === 0) txt("!", 50); else if (i % 4 === 1) txt("X", 46); else if (i % 4 === 2) { font(22); g.fillText("ERR", cx, cy); } else strokes(g, r, x, y, 64, 3, false); break;
        case "math": txt(r.pick([..."∑∫∂∞ψπλΩ√≈±∇θφΔ"]), 44, false); break;
        case "pixel": case "glyph": if (style === "glyph" && r.chance(0.5)) strokes(g, r, x, y, 64, r.int(3, 5), false); else pixelSprite(g, r, x, y, 64); break;
        case "mirror": txt(LAT[i % LAT.length], 46, true); break;
        default: if (i % 2 === 0) txt(r.pick([..."0123456789"]), 42); else if (!special(g, r, style, x, y, 64)) strokes(g, r, x, y, 64, 3, false); break;
      }
      g.restore();
    }
    void KATA;
    return C;
  }, false, true);
}

// ---------------------------------------------------------------- glows and strips
/** a horizontal glow profile: hot white core, coloured falloff (for trails and tubes; tinted by vertex colour) */
export function stripTex(): THREE.CanvasTexture {
  return tex("strip", () => {
    const C = canvas(64, 8), g = C.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 64, 0);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.3, "rgba(255,255,255,0.18)"); gr.addColorStop(0.44, "rgba(255,255,255,0.75)"); gr.addColorStop(0.5, "rgba(255,255,255,1)");
    gr.addColorStop(0.56, "rgba(255,255,255,0.75)"); gr.addColorStop(0.7, "rgba(255,255,255,0.18)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 8);
    return C;
  }, false, false);
}
/** a soft round glow */
export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(0.6, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** the road top: near-black with a faint metre grid and brighter 4 m lines */
export function roadTex(grid: string): THREE.CanvasTexture {
  return tex(`road:${grid}`, () => {
    const C = canvas(256, 256), g = C.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = grid; g.globalAlpha = 0.16; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
    g.globalAlpha = 0.55; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, 1); g.lineTo(256, 1); g.stroke();
    g.globalAlpha = 1;
    return C;
  }, true, true);
}
/** boost pad chevrons (scrolled forward) */
export function padTex(): THREE.CanvasTexture {
  return tex("pad", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#fff"; g.lineWidth = 14; g.lineCap = "round"; g.lineJoin = "round";
    for (const y0 of [20, 84]) { g.beginPath(); g.moveTo(18, y0 + 34); g.lineTo(64, y0); g.lineTo(110, y0 + 34); g.stroke(); }
    return C;
  }, true, true);
}
/** the firewall's hex mesh */
export function hexTex(): THREE.CanvasTexture {
  return tex("hex", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 3;
    const R = 16, h = R * Math.sqrt(3);
    for (let j = -1; j < 6; j++) for (let i = -1; i < 6; i++) {
      const cx = i * R * 3 + (j % 2 ? R * 1.5 : 0), cy = j * h / 2 * 1.0;
      g.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R; if (k) g.lineTo(px, py); else g.moveTo(px, py); }
      g.closePath(); g.stroke();
    }
    return C;
  }, true, true);
}
/** red target rings painted where a block will land */
export function targetTex(): THREE.CanvasTexture {
  return tex("target", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.strokeStyle = "#fff"; g.lineWidth = 8;
    g.strokeRect(10, 10, 108, 108);
    g.lineWidth = 4; g.strokeRect(30, 30, 68, 68);
    g.beginPath(); g.moveTo(10, 10); g.lineTo(118, 118); g.moveTo(118, 10); g.lineTo(10, 118); g.globalAlpha = 0.5; g.stroke();
    return C;
  }, false, true);
}
/** warning chevrons along an edge with no rail */
export function warnTex(): THREE.CanvasTexture {
  return tex("warn", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#fff";
    g.beginPath(); g.moveTo(0, 0); g.lineTo(24, 0); g.lineTo(64, 40); g.lineTo(64, 64); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, 40); g.lineTo(24, 64); g.lineTo(0, 64); g.closePath(); g.fill();
    return C;
  }, true, true);
}
/** a word painted on a banner (FINISH, UPLINK...) */
export function bannerTex(text: string, color: string): THREE.CanvasTexture {
  return tex(`banner:${text}:${color}`, () => {
    const C = canvas(512, 96), g = C.getContext("2d")!;
    g.clearRect(0, 0, 512, 96);
    g.font = `800 64px ui-monospace, Menlo, Consolas, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = "#ffffff";
    g.fillText(text, 256, 50);
    return C;
  }, false, true);
}
/** floating text (TAKEDOWN!, +12s...) */
export function textCanvas(text: string, color: string, big: boolean): HTMLCanvasElement {
  const font = `800 ${big ? 78 : 60}px ui-monospace, Menlo, Consolas, monospace`;
  const probe = canvas(8, 8).getContext("2d")!; probe.font = font;
  const w = Math.min(1400, Math.ceil(probe.measureText(text).width + 60));
  const C = canvas(w, 128), g = C.getContext("2d")!;
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "rgba(0,0,0,0.75)"; g.strokeText(text, w / 2, 66);
  g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.fillText(text, w / 2, 66);
  g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,0.55)"; g.fillText(text, w / 2, 64);
  return C;
}
