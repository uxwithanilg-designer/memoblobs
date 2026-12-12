// Rustbowl Derby — textures drawn on canvases at load time (no image files): each world's arena floor (dirt, mud, sand,
// snow, ice, asphalt, concrete, steel plate, grass) with tyre-mark swirls and painted markings, the outer ground, the
// hazard stripes, soft glows, smoke, flames, oil and mud puddles, spike strips, conveyor arrows, the crowd in the
// stands, billboards, car liveries (racing numbers and stripes) and the floating text.
import * as THREE from "three";
import { Rng, hash, mix, shade } from "./core";
import type { Ground } from "./worlds";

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
export function smokeTex(): THREE.CanvasTexture {
  return tex("smoke", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    for (let i = 0; i < 16; i++) {
      const x = 32 + (Math.random() - 0.5) * 22, y = 32 + (Math.random() - 0.5) * 22, r = 10 + Math.random() * 12;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255,0.38)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    return C;
  }, false, false);
}
/** a flame tongue (bright at the bottom) */
export function flameTex(): THREE.CanvasTexture {
  return tex("flame", () => {
    const C = canvas(64, 128), g = C.getContext("2d")!;
    for (let i = 0; i < 60; i++) {
      const y = 40 + Math.random() * 84, x = 32 + (Math.random() - 0.5) * (y / 128) * 36, r = 6 + (y / 128) * 14;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const k = y / 128;
      gr.addColorStop(0, `rgba(255,${Math.round(150 + k * 100)},${Math.round(40 + k * 120)},0.5)`); gr.addColorStop(1, "rgba(255,80,10,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    }
    return C;
  }, false, false);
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
/** a soft dark rectangle under each car */
export function shadowTex(): THREE.CanvasTexture {
  return tex("shadow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    g.filter = "blur(6px)"; g.fillStyle = "rgba(0,0,0,0.7)"; g.fillRect(12, 8, 40, 48);
    return C;
  }, false, false);
}
/** yellow-and-black hazard stripes */
export function stripeTex(a = "#ffc21a", b = "#141414"): THREE.CanvasTexture {
  return tex(`stripe:${a}:${b}`, () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    g.fillStyle = a; g.fillRect(0, 0, 64, 64);
    g.fillStyle = b;
    for (let k = -1; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 64); g.lineTo(k * 32 + 16, 64); g.lineTo(k * 32 + 48, 0); g.lineTo(k * 32 + 32, 0); g.closePath(); g.fill(); }
    return C;
  }, true);
}
/** an oil slick: dark with a rainbow sheen */
export function oilTex(): THREE.CanvasTexture {
  return tex("oil", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    const r = new Rng(5);
    for (let i = 0; i < 9; i++) {
      const x = 64 + r.range(-26, 26), y = 64 + r.range(-26, 26), rr = r.range(22, 40);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(8,8,12,0.95)"); gr.addColorStop(0.8, "rgba(10,10,16,0.85)"); gr.addColorStop(1, "rgba(10,10,16,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    g.globalCompositeOperation = "lighter";
    for (const [c, o] of [["#7a2aff", 0], ["#2affc8", 6], ["#ffd23a", 12]] as [string, number][]) {
      g.strokeStyle = c; g.globalAlpha = 0.18; g.lineWidth = 3;
      g.beginPath(); g.ellipse(60 + o * 0.4, 62, 30 - o, 22 - o * 0.6, 0.4, 0, Math.PI * 2); g.stroke();
    }
    return C;
  }, false);
}
export function mudTex(): THREE.CanvasTexture {
  return tex("mud", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    const r = new Rng(9);
    for (let i = 0; i < 14; i++) {
      const x = 64 + r.range(-30, 30), y = 64 + r.range(-30, 30), rr = r.range(18, 36);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(58,38,18,0.95)"); gr.addColorStop(0.75, "rgba(70,46,22,0.85)"); gr.addColorStop(1, "rgba(70,46,22,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,240,200,${r.range(0.04, 0.14)})`; g.beginPath(); g.arc(64 + r.range(-36, 36), 64 + r.range(-36, 36), r.range(1, 4), 0, 6.3); g.fill(); }
    return C;
  }, false);
}
/** a spike strip: steel bar with rows of teeth (u along) */
export function spikeTex(): THREE.CanvasTexture {
  return tex("spikes", () => {
    const C = canvas(256, 64), g = C.getContext("2d")!;
    g.fillStyle = "#2a2a2e"; g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#ffc21a"; g.fillRect(0, 0, 256, 6); g.fillRect(0, 58, 256, 6);
    for (let x = 4; x < 256; x += 12) for (const y of [16, 32, 48]) {
      g.fillStyle = "#c8ccd4"; g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x + 5, y - 6); g.lineTo(x + 10, y + 6); g.closePath(); g.fill();
      g.fillStyle = "#ffffff"; g.fillRect(x + 4, y - 4, 2, 4);
    }
    return C;
  }, true);
}
/** a conveyor belt: dark rubber with bright arrows (v along) */
export function conveyorTex(): THREE.CanvasTexture {
  return tex("conveyor", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.fillStyle = "#1c1c20"; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) { g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(0, y, 128, 2); }
    g.fillStyle = "#ffc21a";
    for (const y of [10, 74]) { g.beginPath(); g.moveTo(24, y + 40); g.lineTo(64, y); g.lineTo(104, y + 40); g.lineTo(88, y + 40); g.lineTo(64, y + 16); g.lineTo(40, y + 40); g.closePath(); g.fill(); }
    return C;
  }, true);
}

// ---------------------------------------------------------------- the floor
/** the arena floor: 1 repeat = 16 m; tyre marks, ruts and grit by ground type */
export function floorTex(ground: Ground, a: string, b: string, marks: string, seed: number): THREE.CanvasTexture {
  return tex(`floor:${ground}:${a}:${b}:${seed % 7}`, () => {
    const S = 512, C = canvas(S, S), g = C.getContext("2d")!;
    const r = new Rng(hash(seed % 7, ground.length, 0xf1));
    g.fillStyle = a; g.fillRect(0, 0, S, S);
    // patches of the second tone
    for (let i = 0; i < 60; i++) {
      const x = r.next() * S, y = r.next() * S, rr = r.range(30, 110);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
        gr.addColorStop(0, b); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = r.range(0.2, 0.55); g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
      }
    }
    g.globalAlpha = 1;
    const speck = (n: number, col: string, amax: number, s0: number, s1: number) => {
      for (let i = 0; i < n; i++) { g.globalAlpha = r.next() * amax; g.fillStyle = col; const s = r.range(s0, s1); g.fillRect(r.next() * S, r.next() * S, s, s); }
      g.globalAlpha = 1;
    };
    switch (ground) {
      case "dirt": case "sand": speck(9000, "#000", 0.16, 1, 3); speck(4000, "#fff", 0.1, 1, 2); speck(160, shade(a, -0.35), 0.5, 3, 7); break;
      case "mud": speck(6000, "#000", 0.2, 1, 4); for (let i = 0; i < 40; i++) { g.globalAlpha = 0.25; g.fillStyle = "#1a1208"; g.beginPath(); g.ellipse(r.next() * S, r.next() * S, r.range(10, 40), r.range(6, 20), r.range(0, 3), 0, 6.3); g.fill(); } g.globalAlpha = 0.18; for (let i = 0; i < 60; i++) { g.fillStyle = "#c8d8e8"; g.beginPath(); g.ellipse(r.next() * S, r.next() * S, r.range(4, 14), r.range(2, 6), 0, 0, 6.3); g.fill(); } g.globalAlpha = 1; break;
      case "snow": speck(5000, "#8aa0b8", 0.12, 1, 3); speck(3000, "#fff", 0.4, 1, 2); break;
      case "ice": g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1; for (let i = 0; i < 70; i++) { let x = r.next() * S, y = r.next() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += r.range(-30, 30); y += r.range(-30, 30); g.lineTo(x, y); } g.stroke(); } speck(2000, "#fff", 0.25, 1, 2); break;
      case "asphalt": speck(14000, "#000", 0.25, 1, 2); speck(9000, "#fff", 0.09, 1, 2); for (let i = 0; i < 10; i++) { g.globalAlpha = 0.2; g.strokeStyle = "#000"; g.lineWidth = 2; g.beginPath(); let x = r.next() * S, y = r.next() * S; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += r.range(-25, 25); y += r.range(-25, 25); g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; break;
      case "concrete": speck(9000, "#000", 0.12, 1, 2); speck(4000, "#fff", 0.1, 1, 2); g.strokeStyle = "rgba(0,0,0,0.28)"; g.lineWidth = 2; for (let k = 0; k <= S; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, S); g.moveTo(0, k); g.lineTo(S, k); g.stroke(); } for (let i = 0; i < 8; i++) { g.globalAlpha = 0.2; g.fillStyle = "#1a1a1a"; g.beginPath(); g.ellipse(r.next() * S, r.next() * S, r.range(12, 40), r.range(8, 24), r.next() * 3, 0, 6.3); g.fill(); } g.globalAlpha = 1; break;
      case "metal": for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) { g.fillStyle = `rgba(${r.chance(0.5) ? "255,255,255" : "0,0,0"},${r.range(0.02, 0.07)})`; g.fillRect(x, y, 64, 64); g.strokeStyle = "rgba(0,0,0,0.4)"; g.strokeRect(x + 0.5, y + 0.5, 63, 63); g.fillStyle = "rgba(255,255,255,0.25)"; for (const [cx, cy] of [[5, 5], [59, 5], [5, 59], [59, 59]]) g.fillRect(x + cx - 1, y + cy - 1, 2, 2); } g.strokeStyle = "rgba(255,255,255,0.05)"; for (let y = 0; y < S; y += 6) for (let x = (y / 6) % 2 ? 6 : 0; x < S; x += 12) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + 3); g.stroke(); } break;
      case "grass": speck(12000, "#2a3a10", 0.25, 1, 3); speck(6000, "#c8e070", 0.12, 1, 2); for (let i = 0; i < 30; i++) { g.globalAlpha = 0.35; g.fillStyle = "#6a4a28"; g.beginPath(); g.ellipse(r.next() * S, r.next() * S, r.range(14, 50), r.range(8, 26), r.next() * 3, 0, 6.3); g.fill(); } g.globalAlpha = 1; break;
    }
    // tyre marks: long dark arcs and donuts
    g.strokeStyle = marks; g.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const cx = r.next() * S, cy = r.next() * S, rr = r.range(30, 160), a0 = r.range(0, 6.28), a1 = a0 + r.range(0.8, 3.6);
      g.globalAlpha = r.range(0.12, 0.32);
      for (const off of [-5, 5]) { g.lineWidth = r.range(3, 5); g.beginPath(); g.arc(cx, cy, rr + off, a0, a1); g.stroke(); }
    }
    for (let i = 0; i < 5; i++) { const cx = r.next() * S, cy = r.next() * S; g.globalAlpha = 0.2; g.lineWidth = 4; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(cx + r.range(-6, 6), cy + r.range(-6, 6), r.range(14, 22), 0, 6.3); g.stroke(); } }
    g.globalAlpha = 1;
    return C;
  }, true);
}

// ---------------------------------------------------------------- the stands and signs
/** the crowd: rows of heads and shirts in the world's colours (u across, v up the stand); dark between rows */
export function crowdTex(cols: string[], night: boolean): THREE.CanvasTexture {
  return tex(`crowd:${cols.join(",")}:${night}`, () => {
    const C = canvas(256, 128), g = C.getContext("2d")!;
    const r = new Rng(hash(cols.length, 0xc0));
    g.fillStyle = night ? "#0c0c14" : "#2a2a30"; g.fillRect(0, 0, 256, 128);
    for (let row = 0; row < 8; row++) {
      const y = 128 - row * 16 - 4;
      g.fillStyle = night ? "#1a1a24" : "#55555c"; g.fillRect(0, y + 1, 256, 3);
      for (let x = 2; x < 256; x += 7 + r.next() * 3) {
        if (r.chance(0.12)) continue;
        const c = r.pick(cols.length ? cols : ["#888"]);
        g.fillStyle = c; g.fillRect(x, y - 8, 5, 8);
        g.fillStyle = r.pick(["#f0c8a0", "#c8946a", "#8a5a3a", "#e8b890", "#5a3a24"]); g.beginPath(); g.arc(x + 2.5, y - 10.5, 2.4, 0, 6.3); g.fill();
        if (r.chance(0.18)) { g.fillStyle = c; g.fillRect(x - 1, y - 16, 2, 7); g.fillRect(x + 4, y - 16, 2, 7); }
      }
    }
    return C;
  }, true);
}
const SIGNS = ["RUSTBOWL", "SMASH!", "CRASH TV", "DENT CITY", "MOMO MOTORS", "SCRAP KINGS", "LUGNUT OIL", "WRECK IT", "BIG BANG TYRES", "DERBY NIGHT", "HIT HARD", "RUST & DUST"];
export function signTex(i: number, accent: string): THREE.CanvasTexture {
  return tex(`sign:${i % SIGNS.length}:${accent}`, () => {
    const C = canvas(512, 128), g = C.getContext("2d")!;
    const r = new Rng(i * 31 + 7);
    const bg = r.pick(["#141418", accent, "#f2f2f2", "#c81e2e", "#1a4ab8"]);
    g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
    g.fillStyle = bg === "#f2f2f2" ? "#141418" : "#ffffff"; g.fillRect(0, 0, 512, 8); g.fillRect(0, 120, 512, 8);
    g.font = "italic 900 72px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = bg === "#f2f2f2" ? "#c81e2e" : bg === accent ? "#141418" : accent;
    g.fillText(SIGNS[i % SIGNS.length], 256, 68, 480);
    return C;
  }, false);
}

// ---------------------------------------------------------------- cars
/** a livery overlay for a car body: a racing number on the doors and roof, a stripe, rust and dirt (grey-scale ×
 *  the car's paint colour; u round the car, v up). Drawn per paint + number. */
export function liveryTex(col: string, col2: string, num: number, rust: number): THREE.CanvasTexture {
  return tex(`liv:${col}:${col2}:${num}:${rust.toFixed(1)}`, () => {
    const C = canvas(256, 256), g = C.getContext("2d")!;
    const r = new Rng(num * 13 + 1);
    g.fillStyle = col; g.fillRect(0, 0, 256, 256);
    // a stripe and a two-tone lower half
    g.fillStyle = col2; g.fillRect(0, 104, 256, 14);
    g.fillStyle = shade(col, -0.25); g.fillRect(0, 0, 256, 40);
    // the number in a roundel
    for (const cx of [64, 192]) {
      g.fillStyle = "#f4f4f0"; g.beginPath(); g.arc(cx, 170, 44, 0, 6.3); g.fill();
      g.lineWidth = 6; g.strokeStyle = col2; g.stroke();
      g.fillStyle = "#121214"; g.font = "900 58px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(num), cx, 172);
    }
    // rust, scratches and dirt
    for (let i = 0; i < 40 * rust; i++) {
      const x = r.next() * 256, y = r.next() * 256, rr = r.range(3, 14);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(120,58,20,0.75)"); gr.addColorStop(1, "rgba(120,58,20,0)");
      g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1;
    for (let i = 0; i < 18; i++) { const x = r.next() * 256, y = r.next() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-30, 30), y + r.range(-6, 6)); g.stroke(); }
    const dirt = g.createLinearGradient(0, 256, 0, 150);
    dirt.addColorStop(0, "rgba(60,40,20,0.55)"); dirt.addColorStop(1, "rgba(60,40,20,0)");
    g.fillStyle = dirt; g.fillRect(0, 150, 256, 106);
    return C;
  }, false);
}
/** the roof number (a big number on a white square) */
export function roofTex(num: number, col2: string): THREE.CanvasTexture {
  return tex(`roof:${num}:${col2}`, () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.fillStyle = "#f4f4f0"; g.fillRect(0, 0, 128, 128);
    g.lineWidth = 10; g.strokeStyle = col2; g.strokeRect(5, 5, 118, 118);
    g.fillStyle = "#121214"; g.font = "900 86px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(num), 64, 70);
    return C;
  }, false);
}
/** the glass: dark tinted with a sheen */
export function glassTex(): THREE.CanvasTexture {
  return tex("glass", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 64, 64);
    gr.addColorStop(0, "#3a4a5a"); gr.addColorStop(0.45, "#141a22"); gr.addColorStop(0.5, "#5a6a7a"); gr.addColorStop(0.56, "#141a22"); gr.addColorStop(1, "#0a0e14");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false);
}
/** a tyre's tread and sidewall (u round, v across) */
export function tyreTex(): THREE.CanvasTexture {
  return tex("tyre", () => {
    const C = canvas(128, 32), g = C.getContext("2d")!;
    g.fillStyle = "#18181a"; g.fillRect(0, 0, 128, 32);
    g.fillStyle = "#2a2a2e"; for (let x = 0; x < 128; x += 8) { g.fillRect(x, 4, 4, 10); g.fillRect(x + 4, 18, 4, 10); }
    return C;
  }, true);
}

/** floating text: heavy italic letters with an outline and a glow in the given colour */
export function textCanvas(text: string, color: string, big: boolean): HTMLCanvasElement {
  const font = `italic 900 ${big ? 84 : 60}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const probe = canvas(8, 8).getContext("2d")!; probe.font = font;
  const w = Math.min(1400, Math.ceil(probe.measureText(text).width + 70));
  const C = canvas(w, 128), g = C.getContext("2d")!;
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 14; g.lineJoin = "round"; g.strokeStyle = "rgba(0,0,0,0.85)"; g.strokeText(text, w / 2, 66);
  g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.fillText(text, w / 2, 66);
  g.shadowBlur = 0; g.fillStyle = mix(color, "#ffffff", 0.5); g.globalAlpha = 0.45; g.fillText(text, w / 2, 62);
  return C;
}
/** a rival's name tag with its health bar (drawn into a canvas the renderer updates) */
export function tagCanvas(): HTMLCanvasElement { return canvas(256, 64); }
export function drawTag(C: HTMLCanvasElement, name: string, hp: number, col: string, target: boolean) {
  const g = C.getContext("2d")!;
  g.clearRect(0, 0, 256, 64);
  g.font = "italic 900 26px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 6; g.lineJoin = "round"; g.strokeStyle = "rgba(0,0,0,0.85)"; g.strokeText(name, 128, 18);
  g.fillStyle = target ? "#ffd23a" : "#ffffff"; g.fillText(name, 128, 18);
  g.fillStyle = "rgba(0,0,0,0.7)"; g.fillRect(48, 38, 160, 14);
  g.fillStyle = hp > 0.5 ? col : hp > 0.25 ? "#ffb02e" : "#ff3a3a"; g.fillRect(51, 41, 154 * Math.max(0, Math.min(1, hp)), 8);
}
