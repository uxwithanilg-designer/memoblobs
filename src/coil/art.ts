// Coilfeast — textures painted on canvases at load: the 20 table floors (tablecloths, diner tiles, bamboo mats, a
// banana leaf, candy stripes, planks, chocolate squares, a neon grid, a starry cloth …), the sky gradient, soft glow
// and shadow dots, warning rings, the zone wall stripes, the pad arrows, the grill grate and the text sprites.
import * as THREE from "three";
import type { Floor } from "./worlds";

const cache = new Map<string, THREE.Texture>();
function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  return [c, c.getContext("2d")!];
}
function tex(key: string, make: () => HTMLCanvasElement, repeat = false, srgb = true): THREE.Texture {
  let t = cache.get(key);
  if (t) return t;
  t = new THREE.CanvasTexture(make());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
export function disposeArt() { for (const t of cache.values()) t.dispose(); cache.clear(); }

function rnd(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const shade = (hex: string, k: number) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return `#${c.getHexString()}`; };

/** a 512 px floor tile that repeats seamlessly */
export function floorTex(f: Floor, cols: [string, string, string]): THREE.Texture {
  return tex(`floor:${f}:${cols.join()}`, () => {
    const S = 512;
    const [c, x] = canvas(S, S);
    const [a, b, d] = cols;
    const r = rnd(f.length * 977 + a.charCodeAt(1));
    x.fillStyle = a; x.fillRect(0, 0, S, S);
    switch (f) {
      case "checker": case "kitchen": {
        const n = f === "kitchen" ? 4 : 4, q = S / n;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) { x.fillStyle = b; x.fillRect(i * q, j * q, q, q); }
        // the weave of the cloth
        x.globalAlpha = 0.07; x.strokeStyle = d;
        for (let i = 0; i < S; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, S); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(S, i); x.stroke(); }
        x.globalAlpha = 1;
        break;
      }
      case "gingham": {
        const q = S / 8;
        x.fillStyle = b; x.fillRect(0, 0, S, S);
        x.globalAlpha = 0.55; x.fillStyle = a;
        for (let i = 0; i < 8; i += 2) { x.fillRect(i * q, 0, q, S); x.fillRect(0, i * q, S, q); }
        x.globalAlpha = 1;
        break;
      }
      case "tiles": case "terracotta": case "pastel": case "stone": {
        const n = f === "stone" ? 3 : 4, q = S / n, g = f === "stone" ? 10 : 6;
        x.fillStyle = d; x.fillRect(0, 0, S, S);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const base = f === "tiles" ? ((i + j) % 2 ? b : a) : a;
          x.fillStyle = f === "tiles" ? base : shade(base, 0.88 + r() * 0.24);
          const ox = f === "stone" && j % 2 ? q / 2 : 0;
          roundRect(x, i * q + g / 2 + ox, j * q + g / 2, q - g, q - g, f === "pastel" ? 22 : 10);
          if (ox) roundRect(x, i * q + g / 2 + ox - S, j * q + g / 2, q - g, q - g, 10);
          x.fill();
          x.fillStyle = "rgba(255,255,255,0.12)"; roundRect(x, i * q + g / 2 + ox + 6, j * q + g / 2 + 6, q - g - 12, (q - g) * 0.35, 8); x.fill();
        }
        if (f === "pastel") { x.fillStyle = b; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { x.save(); x.translate(i * q, j * q); x.rotate(Math.PI / 4); x.fillRect(-12, -12, 24, 24); x.restore(); } }
        break;
      }
      case "bamboo": case "steamer": {
        const n = 16, q = S / n;
        for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(0, i * q, S, q - 2); x.fillStyle = d; x.fillRect(0, i * q + q - 2, S, 2); }
        if (f === "steamer") { x.globalAlpha = 0.5; for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * q, 0, q - 3, S); } x.globalAlpha = 1; }
        // knots
        x.fillStyle = shade(d, 0.9);
        for (let i = 0; i < 40; i++) x.fillRect(Math.floor(r() * S), Math.floor(r() * n) * q + 2, 3, q - 6);
        break;
      }
      case "leaf": {
        // a banana leaf: a midrib and fine parallel veins
        const g = x.createLinearGradient(0, 0, S, 0); g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, a);
        x.fillStyle = g; x.fillRect(0, 0, S, S);
        x.strokeStyle = shade(d, 1.1); x.globalAlpha = 0.35; x.lineWidth = 2;
        for (let i = 0; i < S; i += 10) { x.beginPath(); x.moveTo(0, i); x.bezierCurveTo(S * 0.3, i - 6, S * 0.7, i + 6, S, i); x.stroke(); }
        x.globalAlpha = 0.6; x.lineWidth = 10; x.strokeStyle = shade(b, 1.15);
        x.beginPath(); x.moveTo(S / 2, 0); x.lineTo(S / 2, S); x.stroke();
        x.globalAlpha = 1; x.lineWidth = 1;
        break;
      }
      case "stripes": {
        x.fillStyle = b;
        for (let i = -S; i < S * 2; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 32, 0); x.lineTo(i + 32 + S, S); x.lineTo(i + S, S); x.closePath(); x.fill(); }
        x.globalAlpha = 0.25; x.fillStyle = d; for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(r() * S, r() * S, 2 + r() * 3, 0, 7); x.fill(); } x.globalAlpha = 1;
        break;
      }
      case "planks": case "flour": {
        const n = 6, q = S / n;
        for (let i = 0; i < n; i++) {
          x.fillStyle = shade(i % 2 ? a : b, 0.92 + r() * 0.16); x.fillRect(0, i * q, S, q);
          x.strokeStyle = shade(d, 1); x.globalAlpha = 0.25;
          for (let k = 0; k < 6; k++) { x.beginPath(); const y = i * q + r() * q; x.moveTo(0, y); x.bezierCurveTo(S * 0.3, y + (r() - 0.5) * 10, S * 0.6, y + (r() - 0.5) * 10, S, y); x.stroke(); }
          x.globalAlpha = 1; x.fillStyle = d; x.fillRect(0, i * q, S, 3);
          const cut = r() * S; x.fillRect(cut, i * q, 3, q);
        }
        if (f === "flour") { x.fillStyle = "rgba(255,255,255,0.55)"; for (let i = 0; i < 26; i++) { const cx = r() * S, cy = r() * S, rr = 10 + r() * 40; const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); } }
        break;
      }
      case "choco": {
        const n = 4, q = S / n;
        x.fillStyle = d; x.fillRect(0, 0, S, S);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          x.fillStyle = a; x.fillRect(i * q + 6, j * q + 6, q - 12, q - 12);
          x.fillStyle = b; x.fillRect(i * q + 18, j * q + 18, q - 36, q - 36);
          x.fillStyle = "rgba(255,255,255,0.08)"; x.fillRect(i * q + 6, j * q + 6, q - 12, 8);
        }
        break;
      }
      case "lantern": case "neon": {
        const q = S / 8;
        x.strokeStyle = d; x.lineWidth = f === "neon" ? 3 : 2; x.globalAlpha = f === "neon" ? 0.55 : 0.18;
        for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * q, 0); x.lineTo(i * q, S); x.stroke(); x.beginPath(); x.moveTo(0, i * q); x.lineTo(S, i * q); x.stroke(); }
        x.globalAlpha = 1;
        if (f === "lantern") for (let i = 0; i < 12; i++) { const cx = r() * S, cy = r() * S, rr = 30 + r() * 50; const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); const cc = ["255,90,122", "255,216,74", "122,216,255"][i % 3]; g.addColorStop(0, `rgba(${cc},0.22)`); g.addColorStop(1, `rgba(${cc},0)`); x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }
        else { x.fillStyle = b; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i * 3 + j * 5) % 7 === 0) x.fillRect(i * q + 4, j * q + 4, q - 8, q - 8); }
        break;
      }
      case "soil": {
        const n = 6, q = S / n;
        for (let i = 0; i < n; i++) { const g = x.createLinearGradient(0, i * q, 0, i * q + q); g.addColorStop(0, d); g.addColorStop(0.5, b); g.addColorStop(1, d); x.fillStyle = g; x.fillRect(0, i * q, S, q); }
        for (let i = 0; i < 300; i++) { x.fillStyle = r() < 0.5 ? shade(a, 0.8) : shade(b, 1.2); x.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 3); }
        break;
      }
      case "carpet": {
        x.strokeStyle = b; x.lineWidth = 6;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.save(); x.translate(i * 128 + 64, j * 128 + 64); x.rotate(Math.PI / 4); x.strokeRect(-30, -30, 60, 60); x.restore(); }
        x.fillStyle = "#ffd03a"; x.globalAlpha = 0.25; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(i * 128 + 64, j * 128 + 64, 6, 0, 7); x.fill(); } x.globalAlpha = 1;
        for (let i = 0; i < 2000; i++) { x.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.03)"; x.fillRect(r() * S, r() * S, 2, 2); }
        break;
      }
      case "lace": {
        x.fillStyle = b;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
          const cx = i * 128 + 64, cy = j * 128 + 64;
          for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(an) * 30, cy + Math.sin(an) * 30, 12, 0, 7); x.fill(); }
          x.fillStyle = d; x.beginPath(); x.arc(cx, cy, 10, 0, 7); x.fill(); x.fillStyle = b;
        }
        x.fillStyle = shade(b, 0.96); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.beginPath(); x.arc(i * 128, j * 128, 6, 0, 7); x.fill(); }
        break;
      }
      case "stars": {
        const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.7); g.addColorStop(0, b); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(0, 0, S, S);
        for (let i = 0; i < 160; i++) { x.fillStyle = r() < 0.15 ? d : "#ffffff"; x.globalAlpha = 0.3 + r() * 0.7; const s = r() < 0.1 ? 3 : 1.4; x.beginPath(); x.arc(r() * S, r() * S, s, 0, 7); x.fill(); }
        x.globalAlpha = 1;
        break;
      }
    }
    return c;
  }, true);
}
function roundRect(x: CanvasRenderingContext2D, px: number, py: number, w: number, h: number, rr: number) {
  x.beginPath(); x.moveTo(px + rr, py); x.arcTo(px + w, py, px + w, py + h, rr); x.arcTo(px + w, py + h, px, py + h, rr); x.arcTo(px, py + h, px, py, rr); x.arcTo(px, py, px + w, py, rr); x.closePath();
}

/** the table cloth / wood round the plate: a soft noise in the table colour */
export function tableTex(col: string): THREE.Texture {
  return tex(`table:${col}`, () => {
    const S = 256; const [c, x] = canvas(S, S); const r = rnd(7);
    x.fillStyle = col; x.fillRect(0, 0, S, S);
    x.globalAlpha = 0.08;
    for (let i = 0; i < 40; i++) { x.strokeStyle = r() < 0.5 ? "#000000" : "#ffffff"; x.beginPath(); const y = r() * S; x.moveTo(0, y); x.bezierCurveTo(S * 0.3, y + (r() - 0.5) * 20, S * 0.6, y + (r() - 0.5) * 20, S, y); x.stroke(); }
    x.globalAlpha = 1;
    return c;
  }, true);
}

export function skyTex(top: string, bottom: string): THREE.Texture {
  return tex(`sky:${top}:${bottom}`, () => {
    const [c, x] = canvas(4, 256);
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, top); g.addColorStop(0.55, bottom); g.addColorStop(1, bottom);
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    return c;
  });
}

export function glowTex(): THREE.Texture {
  return tex("glow", () => {
    const [c, x] = canvas(64, 64);
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return c;
  }, false, false);
}
export function shadowTex(): THREE.Texture {
  return tex("shadow", () => {
    const [c, x] = canvas(64, 64);
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.55)"); g.addColorStop(0.6, "rgba(0,0,0,0.25)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return c;
  }, false, false);
}
export function ringTex(): THREE.Texture {
  return tex("ring", () => {
    const [c, x] = canvas(128, 128);
    x.strokeStyle = "#ffffff"; x.lineWidth = 9; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.stroke();
    x.globalAlpha = 0.25; x.fillStyle = "#ffffff"; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill();
    return c;
  }, false, false);
}
/** the royale zone wall: soft vertical stripes fading upward */
export function zoneTex(): THREE.Texture {
  return tex("zone", () => {
    const [c, x] = canvas(256, 128);
    for (let i = 0; i < 256; i += 16) { x.fillStyle = i % 32 ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.9)"; x.fillRect(i, 0, 8, 128); }
    const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.globalCompositeOperation = "destination-out"; x.fillStyle = g; x.fillRect(0, 0, 256, 128);
    return c;
  }, true, false);
}
/** speed pad: three chevrons */
export function padTex(): THREE.Texture {
  return tex("pad", () => {
    const [c, x] = canvas(128, 128);
    const g = x.createRadialGradient(64, 64, 10, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.fillStyle = "#ffffff";
    for (let k = 0; k < 3; k++) { const y = 92 - k * 28; x.beginPath(); x.moveTo(30, y); x.lineTo(64, y - 22); x.lineTo(98, y); x.lineTo(98, y + 12); x.lineTo(64, y - 10); x.lineTo(30, y + 12); x.closePath(); x.fill(); }
    return c;
  }, false, false);
}
/** grill grate: dark bars in a ring */
export function grillTex(): THREE.Texture {
  return tex("grill", () => {
    const [c, x] = canvas(128, 128);
    x.fillStyle = "#1a1a1e"; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
    x.fillStyle = "#4a4a52"; for (let i = 14; i < 118; i += 14) x.fillRect(i, 8, 6, 112);
    x.strokeStyle = "#5a5a62"; x.lineWidth = 6; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.stroke();
    return c;
  });
}
/** a cloud of ground pepper */
export function pepperTex(): THREE.Texture {
  return tex("pepper", () => {
    const [c, x] = canvas(128, 128); const r = rnd(3);
    for (let i = 0; i < 260; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 58; x.fillStyle = r() < 0.6 ? "rgba(60,30,20,0.6)" : "rgba(200,60,30,0.55)"; x.fillRect(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + r() * 2, 2 + r() * 2); }
    return c;
  }, false, false);
}
export function syrupTex(col: string): THREE.Texture {
  return tex(`syrup:${col}`, () => {
    const [c, x] = canvas(128, 128);
    const g = x.createRadialGradient(54, 50, 4, 64, 64, 64); g.addColorStop(0, shade(col, 1.6)); g.addColorStop(0.35, col); g.addColorStop(0.92, shade(col, 0.8)); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 64, 0, 7); x.fill();
    return c;
  }, false);
}

/** text on a canvas (sprites: name tags and pop texts) */
export function textCanvas(text: string, color: string, size = 48, stroke = "#1a1030"): HTMLCanvasElement {
  const [c0, m] = canvas(8, 8);
  void c0;
  const font = `900 ${size}px "Fredoka", "Baloo 2", "Trebuchet MS", system-ui, sans-serif`;
  m.font = font;
  const w = Math.ceil(m.measureText(text).width + size * 0.6), h = Math.ceil(size * 1.45);
  const [c, x] = canvas(w, h);
  x.font = font; x.textAlign = "center"; x.textBaseline = "middle";
  x.lineJoin = "round"; x.lineWidth = size * 0.2; x.strokeStyle = stroke; x.strokeText(text, w / 2, h / 2);
  x.fillStyle = color; x.fillText(text, w / 2, h / 2);
  return c;
}
