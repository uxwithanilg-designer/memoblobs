// Pulsewing GP — textures drawn on canvases at load time (no image files): the track surface (dark panels with fine
// seams and a racing line), the yellow boost chevrons, the energy strip, the start grid's checkers, soft glows and
// glow strips for the neon edges and trails, the geyser spray, smoke puffs, the hazard stripes of the open edges and
// the floating text.
import * as THREE from "three";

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

/** a round soft glow */
export function glowTex(): THREE.CanvasTexture {
  return tex("glow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(0.6, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** a soft band across v (bright in the middle): neon halos, trails */
export function stripTex(): THREE.CanvasTexture {
  return tex("strip", () => {
    const C = canvas(4, 64), g = C.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.4, "rgba(255,255,255,0.7)"); gr.addColorStop(0.5, "rgba(255,255,255,1)"); gr.addColorStop(0.6, "rgba(255,255,255,0.7)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    return C;
  }, false, false);
}
/** a trail fading along u (bright at u = 0) and soft across v */
export function trailTex(): THREE.CanvasTexture {
  return tex("trail", () => {
    const C = canvas(64, 32), g = C.getContext("2d")!;
    for (let x = 0; x < 64; x++) {
      const k = 1 - x / 63;
      const gr = g.createLinearGradient(0, 0, 0, 32);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, `rgba(255,255,255,${k * k})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(x, 0, 1, 32);
    }
    return C;
  }, false, false);
}
/** fade an additive material out close to the camera (between d0 and d1 metres), so glowing strips the camera brushes
 *  past don't flood the screen */
export function nearFade<M extends THREE.Material>(mat: M, d0: number, d1: number, floor = 0): M {
  // additive glow fades right out; an opaque strip only dims (to `floor`), or it would turn black
  const apply = floor > 0 ? `gl_FragColor.rgb *= mix(${floor.toFixed(2)}, 1.0, nf);` : "gl_FragColor *= nf;";
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("void main() {", "varying float vNearZ;\nvoid main() {").replace("#include <project_vertex>", "#include <project_vertex>\n  vNearZ = -mvPosition.z;");
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", "varying float vNearZ;\nvoid main() {").replace("#include <dithering_fragment>", `#include <dithering_fragment>\n  float nf = smoothstep(${d0.toFixed(1)}, ${d1.toFixed(1)}, vNearZ);\n  ${apply}`);
  };
  mat.customProgramCacheKey = () => `nf${d0}:${d1}:${floor}`;
  return mat;
}
/** the track: dark metal panels with seams and rivets, fine grit, a hex weave, chevron markings and a racing line in the
 *  middle (u across, v along; 1 v = 16 m). The same texture is the emissive map, so the markings glow a little. */
export function trackTex(base: string, mark: string): THREE.CanvasTexture {
  return tex(`track:${base}:${mark}`, () => {
    const C = canvas(256, 512), g = C.getContext("2d")!;
    const b = new THREE.Color(base).lerp(new THREE.Color("#2a2c36"), 0.4);
    g.fillStyle = `#${b.getHexString()}`; g.fillRect(0, 0, 256, 512);
    // panels: each a slightly different shade
    for (let y = 0; y < 512; y += 128) for (let x = 0; x < 256; x += 64) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${0.02 + Math.random() * 0.05})`; g.fillRect(x, y, 64, 128); }
    // grit
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2); }
    // a faint hex weave
    g.strokeStyle = "rgba(255,255,255,0.035)"; g.lineWidth = 1;
    for (let y = 0; y < 512 + 16; y += 14) for (let x = (y / 14) % 2 ? 8 : 0; x < 256; x += 16) { g.beginPath(); for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI * 2; const px = x + Math.cos(a) * 6, py = y + Math.sin(a) * 6; if (k) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); }
    // seams and rivets
    g.strokeStyle = "rgba(0,0,0,0.6)"; g.lineWidth = 3;
    for (let y = 0; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    for (const x of [64, 128, 192]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,0.1)"; g.lineWidth = 1;
    for (let y = 2; y <= 512; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,0.16)";
    for (let y = 6; y < 512; y += 128) for (const x of [6, 58, 70, 122, 134, 186, 198, 250]) { g.fillRect(x - 1, y - 1, 3, 3); g.fillRect(x - 1, y + 115, 3, 3); }
    // chevrons pointing forward on the outer lanes, once per 32 m
    g.strokeStyle = mark; g.globalAlpha = 0.22; g.lineWidth = 5; g.lineJoin = "miter";
    for (let y = 60; y < 512; y += 256) for (const x of [40, 216]) { g.beginPath(); g.moveTo(x - 14, y + 14); g.lineTo(x, y); g.lineTo(x + 14, y + 14); g.stroke(); g.beginPath(); g.moveTo(x - 14, y + 30); g.lineTo(x, y + 16); g.lineTo(x + 14, y + 30); g.stroke(); }
    // centre dashes
    g.fillStyle = mark; g.globalAlpha = 0.75;
    for (let y = 16; y < 512; y += 128) g.fillRect(125, y, 6, 64);
    // edge lines (the inside of the neon)
    g.globalAlpha = 0.9; g.fillRect(5, 0, 4, 512); g.fillRect(247, 0, 4, 512);
    g.globalAlpha = 0.35; g.fillRect(14, 0, 2, 512); g.fillRect(240, 0, 2, 512);
    g.globalAlpha = 1;
    return C;
  }, true);
}
/** the glowing part of the track (its emissive map): only the racing marks, on black */
export function trackGlowTex(mark: string): THREE.CanvasTexture {
  return tex(`trackglow:${mark}`, () => {
    const C = canvas(256, 512), g = C.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 256, 512);
    g.strokeStyle = mark; g.fillStyle = mark;
    g.globalAlpha = 0.35; g.lineWidth = 5; g.lineJoin = "miter";
    for (let y = 60; y < 512; y += 256) for (const x of [40, 216]) { g.beginPath(); g.moveTo(x - 14, y + 14); g.lineTo(x, y); g.lineTo(x + 14, y + 14); g.stroke(); g.beginPath(); g.moveTo(x - 14, y + 30); g.lineTo(x, y + 16); g.lineTo(x + 14, y + 30); g.stroke(); }
    g.globalAlpha = 0.8; for (let y = 16; y < 512; y += 128) g.fillRect(125, y, 6, 64);
    g.globalAlpha = 1; g.fillRect(5, 0, 4, 512); g.fillRect(247, 0, 4, 512);
    g.globalAlpha = 0.4; g.fillRect(14, 0, 2, 512); g.fillRect(240, 0, 2, 512);
    g.globalAlpha = 1;
    return C;
  }, true);
}
/** kerb blocks: red and white, 4 m each (v runs 1 per 8 m), with a darker inner lip */
export function kerbTex(): THREE.CanvasTexture {
  return tex("kerb", () => {
    const C = canvas(32, 64), g = C.getContext("2d")!;
    g.fillStyle = "#c42a2e"; g.fillRect(0, 0, 32, 32);
    g.fillStyle = "#d8d8de"; g.fillRect(0, 32, 32, 32);
    g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(26, 0, 6, 64);
    return C;
  }, true);
}
/** boost pad chevrons (pointing along -v, i.e. forward) */
export function chevronTex(): THREE.CanvasTexture {
  return tex("chev", () => {
    const C = canvas(128, 256), g = C.getContext("2d")!;
    g.fillStyle = "rgba(0,0,0,0)"; g.fillRect(0, 0, 128, 256);
    for (let k = 0; k < 3; k++) {
      const y = 30 + k * 72;
      g.beginPath(); g.moveTo(10, y + 46); g.lineTo(64, y); g.lineTo(118, y + 46); g.lineTo(118, y + 70); g.lineTo(64, y + 26); g.lineTo(10, y + 70); g.closePath();
      g.fillStyle = "#ffffff"; g.globalAlpha = 1 - k * 0.22; g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 6; g.strokeRect(3, 3, 122, 250);
    return C;
  });
}
/** the energy strip: diagonal bars */
export function energyTex(): THREE.CanvasTexture {
  return tex("energy", () => {
    const C = canvas(128, 128), g = C.getContext("2d")!;
    g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, 0, 128, 128);
    g.fillStyle = "rgba(255,255,255,0.9)";
    for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(k * 48, 128); g.lineTo(k * 48 + 24, 128); g.lineTo(k * 48 + 24 + 64, 0); g.lineTo(k * 48 + 64, 0); g.closePath(); g.fill(); }
    g.fillRect(0, 0, 8, 128); g.fillRect(120, 0, 8, 128);
    return C;
  }, true);
}
/** start line checkers */
export function checkerTex(): THREE.CanvasTexture {
  return tex("checker", () => {
    const C = canvas(128, 32), g = C.getContext("2d")!;
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f4"; g.fillRect(x * 8, y * 8, 8, 8); }
    return C;
  }, true, false);
}
/** red/white hazard stripes (open edges, crushers) */
export function stripeTex(): THREE.CanvasTexture {
  return tex("stripe", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#ff2a3a";
    for (let k = -1; k < 3; k++) { g.beginPath(); g.moveTo(k * 32, 64); g.lineTo(k * 32 + 16, 64); g.lineTo(k * 32 + 48, 0); g.lineTo(k * 32 + 32, 0); g.closePath(); g.fill(); }
    return C;
  }, true);
}
/** a soft vertical column (geyser spray, light beams) */
export function sprayTex(): THREE.CanvasTexture {
  return tex("spray", () => {
    const C = canvas(64, 128), g = C.getContext("2d")!;
    for (let i = 0; i < 90; i++) {
      const y = Math.random() * 128, x = 32 + (Math.random() - 0.5) * (14 + (128 - y) * 0.32), r = 4 + Math.random() * 10;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const fade = g.createLinearGradient(0, 0, 0, 128);
    fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(0.3, "rgba(0,0,0,0)");
    g.globalCompositeOperation = "destination-out"; g.fillStyle = fade; g.fillRect(0, 0, 64, 128);
    return C;
  }, false, false);
}
/** a puff of smoke */
export function smokeTex(): THREE.CanvasTexture {
  return tex("smoke", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    for (let i = 0; i < 14; i++) {
      const x = 32 + (Math.random() - 0.5) * 22, y = 32 + (Math.random() - 0.5) * 22, r = 10 + Math.random() * 12;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    return C;
  }, false, false);
}
/** a ring decal (geyser vents, mine warnings, rock shadows) */
export function ringTex(): THREE.CanvasTexture {
  return tex("ring", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 14, 32, 32, 31);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.55, "rgba(255,255,255,1)"); gr.addColorStop(0.75, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** a dark round shadow */
export function shadowTex(): THREE.CanvasTexture {
  return tex("shadow", () => {
    const C = canvas(64, 64), g = C.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,0.75)"); gr.addColorStop(0.6, "rgba(0,0,0,0.45)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return C;
  }, false, false);
}
/** floating text: heavy rounded letters with a glow in the given colour */
export function textCanvas(text: string, color: string, big: boolean): HTMLCanvasElement {
  const font = `italic 900 ${big ? 80 : 60}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const probe = canvas(8, 8).getContext("2d")!; probe.font = font;
  const w = Math.min(1400, Math.ceil(probe.measureText(text).width + 70));
  const C = canvas(w, 128), g = C.getContext("2d")!;
  g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 12; g.lineJoin = "round"; g.strokeStyle = "rgba(0,0,0,0.8)"; g.strokeText(text, w / 2, 66);
  g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = color; g.fillText(text, w / 2, 66);
  g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,0.5)"; g.fillText(text, w / 2, 63);
  return C;
}
/** a banner over the start line (text on a dark board with a glowing frame) */
export function bannerTex(text: string, color: string): THREE.CanvasTexture {
  return tex(`banner:${text}:${color}`, () => {
    const C = canvas(1024, 128), g = C.getContext("2d")!;
    g.fillStyle = "#0a0a10"; g.fillRect(0, 0, 1024, 128);
    g.strokeStyle = color; g.lineWidth = 8; g.strokeRect(6, 6, 1012, 116);
    g.font = "italic 900 78px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = color; g.shadowBlur = 20; g.fillStyle = "#ffffff"; g.fillText(text, 512, 68);
    return C;
  }, false);
}
