// Skydart — textures drawn on canvases at load time (no image files): the paper of each plane (fibres, fold creases
// and its stripes), a paper grain for the land, soft glows and rings, cloud puffs, wind streaks, the dragon's runes,
// city windows, slalom flags, the finish banner, icons for the pickups and the floating name tags.
import * as THREE from "three";
import { Rng, hash, mix, shade } from "./core";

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

export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(0.6, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
export function puffTex(): THREE.CanvasTexture {
  return tex("puff", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const r = new Rng(7);
    for (let i = 0; i < 16; i++) {
      const x = 32 + r.range(-11, 11), y = 32 + r.range(-11, 11), rr = r.range(10, 22);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(255,255,255,0.38)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    return C;
  }, false, false);
}
/** a big soft cloud for the sky and the cloud wipe */
export function cloudTex(): THREE.CanvasTexture {
  return tex("cloud", () => {
    const C = canvas(256, 128), g = C.getContext("2d")!;
    const r = new Rng(31);
    for (let i = 0; i < 70; i++) {
      const x = 128 + r.range(-90, 90) * (1 - Math.abs(r.next() - 0.5)), y = 72 + r.range(-26, 22), rr = r.range(16, 40);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(255,255,255,0.32)"); gr.addColorStop(0.6, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    }
    // a flatter, shaded bottom
    const sh = g.createLinearGradient(0, 60, 0, 128); sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(60,80,120,0.18)");
    g.globalCompositeOperation = "source-atop"; g.fillStyle = sh; g.fillRect(0, 0, 256, 128);
    return C;
  }, false, true);
}
export function ringTex(): THREE.CanvasTexture {
  return tex("ring", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 14, 32, 32, 31);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.55, "rgba(255,255,255,1)"); gr.addColorStop(0.75, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
export function shadowTex(): THREE.CanvasTexture {
  return tex("shadow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** streaks for the wind streams and speed lines (scroll along u) */
export function streakTex(): THREE.CanvasTexture {
  return tex("streak", () => {
    const C = canvas(256, 32), g = C.getContext("2d")!;
    const r = new Rng(5);
    for (let i = 0; i < 14; i++) {
      const x = r.next() * 256, w = r.range(30, 110), y = r.range(4, 28);
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.8, `rgba(255,255,255,${r.range(0.5, 1)})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      for (const ox of [-256, 0, 256]) g.fillRect(x + ox, y - 1.5, w, 3);
    }
    return C;
  }, true, true);
}
/** the paper grain laid over the land */
export function grainTex(): THREE.CanvasTexture {
  return tex("grain", () => {
    const C = canvas(256, 256), g = C.getContext("2d")!;
    const r = new Rng(11);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${r.next() * 0.07})`; g.fillRect(r.next() * 256, r.next() * 256, r.range(1, 3), 1); }
    for (let i = 0; i < 140; i++) {
      g.strokeStyle = `rgba(0,0,0,${r.range(0.02, 0.06)})`; g.lineWidth = 1;
      const x = r.next() * 256, y = r.next() * 256, a = r.range(0, 6.28), l = r.range(6, 24);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    return C;
  }, true, true);
}
/** a plane's paper: fibres, fold creases down the middle and across the wings, and its two stripes */
export function paperTex(col: string, col2: string, key: string): THREE.CanvasTexture {
  return tex(`paper:${col}:${col2}:${key}`, () => {
    const C = canvas(256, 256), g = C.getContext("2d")!;
    const r = new Rng(hash(col.charCodeAt(1), col2.charCodeAt(2), key.length));
    g.fillStyle = col; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r.chance(0.5) ? "0,0,0" : "255,255,255"},${r.next() * 0.06})`; g.fillRect(r.next() * 256, r.next() * 256, r.range(1, 4), 1); }
    // stripes along the wings (u: across the span, v: nose → tail)
    g.fillStyle = col2;
    g.globalAlpha = 0.95;
    for (const s of [1, -1]) { g.save(); g.translate(128, 0); g.scale(s, 1); g.beginPath(); g.moveTo(26, 256); g.lineTo(46, 256); g.lineTo(14, 40); g.lineTo(6, 60); g.closePath(); g.fill(); g.fillRect(84, 150, 30, 106); g.restore(); }
    g.globalAlpha = 1;
    // the nose dipped in colour
    const ng = g.createLinearGradient(0, 0, 0, 70); ng.addColorStop(0, col2); ng.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = ng; g.globalAlpha = 0.55; g.fillRect(96, 0, 64, 70); g.globalAlpha = 1;
    // creases
    g.strokeStyle = "rgba(0,0,0,0.22)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(131, 0); g.lineTo(131, 256); g.stroke();
    g.strokeStyle = "rgba(0,0,0,0.12)"; g.lineWidth = 1.5;
    for (const s of [1, -1]) { g.beginPath(); g.moveTo(128 + s * 6, 20); g.lineTo(128 + s * 70, 256); g.stroke(); }
    // a tiny emblem on each wing
    g.fillStyle = shade(col2, -0.2);
    for (const s of [1, -1]) { g.beginPath(); g.arc(128 + s * 64, 200, 9, 0, 6.28); g.fill(); g.fillStyle = mix(col, "#ffffff", 0.5); g.beginPath(); g.arc(128 + s * 64, 200, 4, 0, 6.28); g.fill(); g.fillStyle = shade(col2, -0.2); }
    return C;
  }, false, true);
}
/** the dragon's paper: folded scales */
export function scaleTex(a: string, b: string): THREE.CanvasTexture {
  return tex(`scale:${a}:${b}`, () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.fillStyle = a; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
      const cx = x * 16 + (y % 2) * 8, cy = y * 16;
      g.fillStyle = (x + y) % 3 === 0 ? b : shade(a, (x * 7 + y * 3) % 2 ? -0.08 : 0.06);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 8, cy + 14); g.lineTo(cx - 8, cy + 14); g.closePath(); g.fill();
      g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 1; g.stroke();
    }
    return C;
  }, true, true);
}
/** a glowing rune circle (the dragon drops these) */
export function runeTex(): THREE.CanvasTexture {
  return tex("rune", () => {
    const C = canvas(256, 256), g = C.getContext("2d")!;
    g.translate(128, 128);
    g.strokeStyle = "#ffffff"; g.shadowColor = "#ffffff"; g.shadowBlur = 10;
    g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 112, 0, 6.28); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 96, 0, 6.28); g.stroke();
    const r = new Rng(3);
    g.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      g.save(); g.rotate((i / 12) * 6.283);
      g.beginPath(); g.moveTo(-6, -104); g.lineTo(0, -98 + r.range(-3, 3)); g.lineTo(6, -104); g.stroke();
      if (i % 3 === 0) { g.beginPath(); g.arc(0, -104, 4, 0, 6.28); g.fill(); }
      g.restore();
    }
    g.lineWidth = 2; g.globalAlpha = 0.6;
    for (let i = 0; i < 6; i++) { g.save(); g.rotate((i / 6) * 6.283); g.beginPath(); g.moveTo(0, -90); g.lineTo(78, -45); g.stroke(); g.restore(); }
    return C;
  }, false, true);
}
/** lit windows for the city walls (tiles across and up) */
export function windowTex(night: boolean): THREE.CanvasTexture {
  return tex(`win:${night}`, () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    const r = new Rng(night ? 9 : 4);
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const lit = r.chance(night ? 0.55 : 0.2);
      g.fillStyle = lit ? (night ? mix("#ffd88a", "#8ad8ff", r.next() * 0.5) : "#e8f4ff") : night ? "#1a1a2a" : "#5a6a7a";
      g.fillRect(x * 16 + 3, y * 16 + 4, 10, 9);
    }
    return C;
  }, true, true);
}
/** the slalom flag (a pennant on a pole) */
export function flagTex(col: string): THREE.CanvasTexture {
  return tex(`flag:${col}`, () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    g.fillStyle = col; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "rgba(255,255,255,0.85)"; for (let i = 0; i < 4; i++) g.fillRect(0, i * 16 + 6, 64, 4);
    return C;
  }, false, false);
}
/** checks for the finish banner */
export function checkerTex(): THREE.CanvasTexture {
  return tex("checker", () => {
    const C = canvas(128, 32), g = C.getContext("2d")!;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? "#141414" : "#ffffff"; g.fillRect(x * 16, y * 16, 16, 16); }
    return C;
  }, true, true);
}
/** an emoji or a glyph as a sprite texture (the pickups' icons) */
export function iconTex(icon: string, ring: string): THREE.CanvasTexture {
  return tex(`icon:${icon}:${ring}`, () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(64, 64, 20, 64, 64, 62);
    gr.addColorStop(0, "rgba(255,255,255,0.0)"); gr.addColorStop(0.7, ring); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.globalAlpha = 0.55; g.fillRect(0, 0, 128, 128); g.globalAlpha = 1;
    g.font = "76px system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(icon, 64, 70);
    return C;
  }, false, true);
}
/** a rival's name tag */
export function tagTex(name: string, col: string): THREE.CanvasTexture {
  return tex(`tag:${name}:${col}`, () => {
    const C = canvas(256, 64), g = C.getContext("2d")!;
    g.font = "italic 900 30px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 7; g.lineJoin = "round"; g.strokeStyle = "rgba(0,0,0,0.75)"; g.strokeText(name, 128, 32);
    g.fillStyle = col; g.fillText(name, 128, 32);
    return C;
  }, false, true);
}
