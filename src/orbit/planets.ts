// Orbit Up — painted planet surfaces (canvas textures wrapped round spheres): cratered rock, gas bands, oceans with
// continents and clouds, cracked ice, lava, candy swirls, spots and crystal facets for the rivals, and the eight looks
// your own planet grows through (pebble, moon, rocky planet, ocean planet, ringed planet, gas giant, star, nova).
// Also the level tags ("L.120" pills, green or red), the tower numbers and the gate signs.
import { Rng, clamp, mix, shade } from "./core";

const W = 256, H = 128;
function canvas(w = W, h = H) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

/** smooth value noise that wraps round horizontally */
function noise2(seed: number, cells: number) {
  const r = new Rng(seed), g: number[] = [];
  for (let i = 0; i < cells * cells; i++) g.push(r.next());
  return (x: number, y: number) => {
    const fx = x * cells, fy = y * cells * 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const at = (a: number, b: number) => g[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
}
function fbm(seed: number) {
  const a = noise2(seed, 6), b = noise2(seed + 1, 13), c = noise2(seed + 2, 29);
  return (x: number, y: number) => a(x, y) * 0.55 + b(x, y) * 0.3 + c(x, y) * 0.15;
}
function px(img: ImageData, x: number, y: number, col: [number, number, number]) { const i = (y * img.width + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255; }
const rgb = (c: string): [number, number, number] => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lerp3 = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export type Surface = "rock" | "bands" | "ocean" | "ice" | "lava" | "swirl" | "spots" | "crystal" | "star" | "storm";
export const RIVAL_SURF: Surface[] = ["rock", "bands", "ocean", "ice", "lava", "swirl", "spots", "crystal"];

/** paint a planet surface into a canvas */
export function paintSurface(kind: Surface, base: string, seed: number): HTMLCanvasElement {
  const c = canvas(), g = c.getContext("2d")!;
  const img = g.createImageData(W, H);
  const n = fbm(seed), n2 = fbm(seed + 17);
  const B = rgb(base), D = rgb(shade(base, -0.35)), Lt = rgb(shade(base, 0.35)), Wt = rgb("#ffffff");
  const r = new Rng(seed);
  const bandK = r.range(5, 11), warp = r.range(0.04, 0.12);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    const k = n(u, v), k2 = n2(u, v);
    let col: [number, number, number];
    switch (kind) {
      case "rock": col = lerp3(D, Lt, clamp(k * 1.5 - 0.2, 0, 1)); break;
      case "bands": { const b = Math.sin((v + (k - 0.5) * warp * 3) * Math.PI * bandK); col = lerp3(D, Lt, b * 0.5 + 0.5); if (k2 > 0.7) col = lerp3(col, Wt, 0.25); break; }
      case "ocean": { const land = k > 0.52; col = land ? lerp3(rgb("#5ac06a"), rgb("#c8a86a"), clamp((k - 0.52) * 5, 0, 1)) : lerp3(rgb(shade(base, -0.3)), B, k * 1.6); if (k2 > 0.62) col = lerp3(col, Wt, clamp((k2 - 0.62) * 4, 0, 0.85)); const pole = Math.abs(v - 0.5) * 2; if (pole > 0.86) col = lerp3(col, Wt, 0.85); break; }
      case "ice": { col = lerp3(Lt, Wt, k); const crack = Math.abs(k2 - 0.5) < 0.012; if (crack) col = lerp3(col, D, 0.8); break; }
      case "lava": { const hot = Math.abs(k - 0.5) < 0.045 || Math.abs(k2 - 0.55) < 0.025; col = hot ? lerp3(rgb("#ffd23f"), rgb("#ff5a1a"), Math.abs(k - 0.5) * 10) : lerp3(rgb("#2a1a1a"), rgb(shade(base, -0.55)), k); break; }
      case "swirl": { const sw = Math.sin((u * 6 + v * 4 + k * 0.8) * Math.PI * 2); col = sw > 0.2 ? Lt : sw < -0.2 ? B : Wt; break; }
      case "spots": { col = lerp3(B, Lt, k * 0.6); break; }
      case "crystal": { const f = Math.floor(u * 10) + Math.floor(v * 6) * 3; const t = ((f * 37) % 11) / 11; col = lerp3(D, Lt, t * 0.7 + k * 0.3); break; }
      case "star": { const gr = n2(u * 3 % 1, v); col = lerp3(rgb(base), Wt, clamp(gr * 1.4 - 0.2 + k * 0.3, 0, 1)); break; }
      case "storm": { const b = Math.sin((v + (k - 0.5) * 0.25) * Math.PI * 9); col = lerp3(D, Lt, b * 0.5 + 0.5); const dx = (u - 0.3) * 2, dy = (v - 0.62) * 4; const e = dx * dx + dy * dy; if (e < 0.06) col = lerp3(rgb("#ff7a4a"), rgb("#ffd0a0"), e * 14); break; }
    }
    px(img, x, y, col);
  }
  g.putImageData(img, 0, 0);
  // craters and spots on top
  if (kind === "rock" || kind === "spots" || kind === "ice") {
    const m = kind === "spots" ? 18 : 26;
    for (let i = 0; i < m; i++) {
      const x = r.range(0, W), y = r.range(H * 0.15, H * 0.85), rad = r.range(3, kind === "spots" ? 14 : 10);
      g.fillStyle = kind === "spots" ? (i % 2 ? shade(base, 0.45) : shade(base, -0.3)) : shade(base, -0.22);
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.8, 0, 0, Math.PI * 2); g.fill();
      if (kind !== "spots") { g.strokeStyle = shade(base, 0.28); g.lineWidth = 1.2; g.beginPath(); g.ellipse(x + 0.6, y + 0.6, rad, rad * 0.8, 0, Math.PI * 0.9, Math.PI * 1.9); g.stroke(); }
    }
  }
  return c;
}

/** your planet's look at each tier: surface, colour, glow, ring */
export const PLAYER_LOOK: { surf: Surface; col: string; glow: string; ring: string | null; emissive: number }[] = [
  { surf: "rock", col: "#9aa3b8", glow: "#7ad8ff", ring: null, emissive: 0 },
  { surf: "rock", col: "#e8ecf4", glow: "#a8e8ff", ring: null, emissive: 0 },
  { surf: "rock", col: "#e8784a", glow: "#ffb07a", ring: null, emissive: 0 },
  { surf: "ocean", col: "#2a7ad8", glow: "#7ae0ff", ring: null, emissive: 0 },
  { surf: "bands", col: "#e0c08a", glow: "#ffe0a8", ring: "#f0b860", emissive: 0 },
  { surf: "storm", col: "#a87ae0", glow: "#d8a8ff", ring: "#b08aff", emissive: 0 },
  { surf: "star", col: "#ffb83a", glow: "#ffe07a", ring: null, emissive: 1 },
  { surf: "star", col: "#7ab8ff", glow: "#c8f0ff", ring: null, emissive: 1 },
];

/** a level tag: a rounded pill, green (you can swallow it) or red (bigger than you) */
export function tagCanvas(text: string, good: boolean, big = false): HTMLCanvasElement {
  const px = big ? 46 : 38;
  const c = canvas(10, 10), g = c.getContext("2d")!;
  const font = `800 ${px}px ${fontFamily()}`;
  g.font = font;
  const tw = Math.ceil(g.measureText(text).width);
  c.width = tw + px * 1.1; c.height = px * 1.55;
  g.font = font;
  const bg = good ? "#2fbf4f" : "#e0284a", rim = good ? "#13702a" : "#7a0a20";
  const h = c.height - 6, w = c.width - 6;
  g.fillStyle = rim; round(g, 3, 6, w, h - 3, h / 2); g.fill();
  g.fillStyle = bg; round(g, 3, 3, w, h - 3, h / 2); g.fill();
  g.fillStyle = "rgba(255,255,255,0.25)"; round(g, 3 + h * 0.25, 6, w - h * 0.5, h * 0.25, h * 0.12); g.fill();
  g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, c.width / 2, c.height / 2);
  return c;
}
/** a sign: big outlined text on a coloured panel (gates, ice walls, tower blocks) */
export function signCanvas(text: string, bg: string, fg = "#ffffff", w = 256, h = 160, size = 84): HTMLCanvasElement {
  const c = canvas(w, h), g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, shade(bg, 0.25)); grad.addColorStop(1, shade(bg, -0.15));
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  let fs = size; g.font = `900 ${fs}px ${fontFamily()}`;
  while (g.measureText(text).width > w - 30 && fs > 20) { fs -= 4; g.font = `900 ${fs}px ${fontFamily()}`; }
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  g.lineWidth = Math.max(6, fs * 0.14); g.strokeStyle = "rgba(20,10,40,0.85)"; g.strokeText(text, w / 2, h / 2 + 3);
  g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 3);
  return c;
}
/** the road paint: white with soft chevrons and a coloured stripe along each edge */
export function roadCanvas(top: string, chev: string, edge: string): HTMLCanvasElement {
  const c = canvas(256, 256), g = c.getContext("2d")!;
  g.fillStyle = top; g.fillRect(0, 0, 256, 256);
  g.fillStyle = chev;
  for (const y0 of [40, 168]) {
    g.beginPath(); g.moveTo(60, y0 + 46); g.lineTo(128, y0); g.lineTo(196, y0 + 46); g.lineTo(196, y0 + 70); g.lineTo(128, y0 + 24); g.lineTo(60, y0 + 70); g.closePath(); g.fill();
  }
  g.fillStyle = edge; g.fillRect(0, 0, 10, 256); g.fillRect(246, 0, 10, 256);
  g.fillStyle = mix(top, edge, 0.25); g.fillRect(10, 0, 4, 256); g.fillRect(242, 0, 4, 256);
  return c;
}
/** the warp pad's arrows */
export function padCanvas(col: string): HTMLCanvasElement {
  const c = canvas(128, 256), g = c.getContext("2d")!;
  g.fillStyle = shade(col, -0.25); g.fillRect(0, 0, 128, 256);
  g.fillStyle = "#ffffff";
  for (const y0 of [30, 110, 190]) { g.beginPath(); g.moveTo(14, y0 + 44); g.lineTo(64, y0); g.lineTo(114, y0 + 44); g.lineTo(114, y0 + 62); g.lineTo(64, y0 + 20); g.lineTo(14, y0 + 62); g.closePath(); g.fill(); }
  return c;
}
/** a hole in the road (tiles along it): hazard stripes down both sides, lit walls, a deep starry dark inside */
export function pitCanvas(wall: string): HTMLCanvasElement {
  const c = canvas(128, 64), g = c.getContext("2d")!;
  const gr = g.createLinearGradient(12, 0, 116, 0);
  gr.addColorStop(0, shade(wall, -0.1)); gr.addColorStop(0.2, "#0c0822"); gr.addColorStop(0.5, "#04030e"); gr.addColorStop(0.8, "#0c0822"); gr.addColorStop(1, shade(wall, -0.1));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
  const r = new Rng(5);
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(255,255,255,${r.range(0.3, 0.8)})`; g.fillRect(r.range(26, 100), r.range(0, 62), 2, 2); }
  for (const x0 of [0, 114]) {
    g.save(); g.beginPath(); g.rect(x0, 0, 14, 64); g.clip();
    g.fillStyle = "#ffd23f"; g.fillRect(x0, 0, 14, 64);
    g.strokeStyle = "#1a1430"; g.lineWidth = 6;
    for (let y = -16; y <= 80; y += 16) { g.beginPath(); g.moveTo(x0 - 2, y + 14); g.lineTo(x0 + 16, y - 4); g.stroke(); }
    g.restore();
  }
  return c;
}
/** hazard stripes across (a pit's front and back edge) */
export function stripeCanvas(): HTMLCanvasElement {
  const c = canvas(128, 16), g = c.getContext("2d")!;
  g.fillStyle = "#ffd23f"; g.fillRect(0, 0, 128, 16);
  g.strokeStyle = "#1a1430"; g.lineWidth = 6;
  for (let x = -16; x <= 144; x += 16) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x + 16, -2); g.stroke(); }
  return c;
}
/** solar wind arrows (they scroll across the road the way it blows) */
export function windCanvas(dir: number): HTMLCanvasElement {
  const c = canvas(128, 128), g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = "rgba(255,255,255,0.9)";
  for (const [x0, y0] of [[20, 14], [84, 46], [20, 78], [84, 110]]) {
    g.save(); g.translate(x0 + 12, y0); if (dir < 0) g.scale(-1, 1);
    g.beginPath(); g.moveTo(-14, -12); g.lineTo(2, 0); g.lineTo(-14, 12); g.lineTo(-6, 12); g.lineTo(10, 0); g.lineTo(-6, -12); g.closePath(); g.fill();
    g.restore();
  }
  return c;
}
/** where an asteroid will land: a red target ring */
export function warnCanvas(): HTMLCanvasElement {
  const c = canvas(128, 128), g = c.getContext("2d")!;
  const rg = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  rg.addColorStop(0, "rgba(255,40,70,0.55)"); rg.addColorStop(0.75, "rgba(255,40,70,0.25)"); rg.addColorStop(0.86, "rgba(255,60,90,0.95)"); rg.addColorStop(0.95, "rgba(255,60,90,0.95)"); rg.addColorStop(1, "rgba(255,60,90,0)");
  g.fillStyle = rg; g.beginPath(); g.arc(64, 64, 63, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 4;
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; g.beginPath(); g.moveTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30); g.lineTo(64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48); g.stroke(); }
  return c;
}
/** soft round glow */
export function glowCanvas(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)"): HTMLCanvasElement {
  const c = canvas(128, 128), g = c.getContext("2d")!;
  const rg = g.createRadialGradient(64, 64, 4, 64, 64, 64); rg.addColorStop(0, inner); rg.addColorStop(1, outer);
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  return c;
}
/** a black hole's swirl */
export function swirlCanvas(col: string): HTMLCanvasElement {
  const c = canvas(256, 256), g = c.getContext("2d")!;
  const rg = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, "rgba(0,0,0,1)"); rg.addColorStop(0.35, "rgba(10,0,20,1)"); rg.addColorStop(0.6, col); rg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 3;
  for (let k = 0; k < 5; k++) { g.beginPath(); for (let a = 0; a < 5; a += 0.05) { const rr = 30 + a * 18; const x = 128 + Math.cos(a + k * 1.256) * rr, y = 128 + Math.sin(a + k * 1.256) * rr; if (a === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
  return c;
}
/** the sky: a vertical gradient with nebula clouds painted in */
export function skyCanvas(top: string, mid: string, low: string, neb: [string, string], seed: number, night: number): HTMLCanvasElement {
  const c = canvas(512, 256), g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(0.62, low); gr.addColorStop(1, shade(low, -0.25));
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  const r = new Rng(seed);
  for (let i = 0; i < 22; i++) {
    const x = r.range(0, 512), y = r.range(30, 170), rad = r.range(30, 110), col = i % 2 ? neb[0] : neb[1];
    const rg = g.createRadialGradient(x, y, 2, x, y, rad);
    const [R, G, B] = rgb(col);
    rg.addColorStop(0, `rgba(${R},${G},${B},${0.22 + night * 0.15})`); rg.addColorStop(1, `rgba(${R},${G},${B},0)`);
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    if (x < rad) { g.save(); g.translate(512, 0); g.fillRect(x - rad, y - rad, rad * 2, rad * 2); g.restore(); }
  }
  return c;
}

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function fontFamily() {
  const v = typeof document !== "undefined" ? getComputedStyle(document.body).getPropertyValue("--font-fredoka").trim() : "";
  return v ? `${v}, system-ui, sans-serif` : "system-ui, sans-serif";
}
/** 1234567 → "1.2M" style for tags */
export function short(n: number): string {
  if (n < 10000) return String(n);
  if (n < 1e6) return `${(n / 1000).toFixed(n < 1e5 ? 1 : 0).replace(/\.0$/, "")}K`;
  if (n < 1e9) return `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace(/\.0$/, "")}M`;
  return `${(n / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
}
