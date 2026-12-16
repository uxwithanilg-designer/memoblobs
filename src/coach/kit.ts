// Cliffhanger Coach's small textures, painted once on canvases: a soft glow, a smoke puff, a four-point spark, a shock
// ring, a confetti chip and a raindrop streak.
import * as THREE from "three";

function canvasTex(size: number, paint: (c: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  paint(cv.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const cache: Record<string, THREE.Texture> = {};
const once = (k: string, size: number, paint: (c: CanvasRenderingContext2D, s: number) => void) => (cache[k] ??= canvasTex(size, paint));

export const glowTex = () => once("glow", 64, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.7)"); g.addColorStop(0.6, "rgba(255,255,255,.18)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});
export const puffTex = () => once("puff", 64, (c, s) => {
  for (let i = 0; i < 9; i++) {
    const x = s / 2 + Math.cos(i * 2.4) * s * 0.14, y = s / 2 + Math.sin(i * 2.4) * s * 0.14, r = s * (0.2 + (i % 3) * 0.06);
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  }
});
export const sparkTex = () => once("spark", 64, (c, s) => {
  c.translate(s / 2, s / 2);
  for (let k = 0; k < 4; k++) {
    c.rotate(Math.PI / 4);
    const g = c.createLinearGradient(-s / 2, 0, s / 2, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(-s / 2, -s * (k % 2 ? 0.02 : 0.045), s, s * (k % 2 ? 0.04 : 0.09));
  }
  const r = c.createRadialGradient(0, 0, 0, 0, 0, s * 0.22); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = r; c.fillRect(-s / 2, -s / 2, s, s);
});
export const ringTex = () => once("ring", 128, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.72, "rgba(255,255,255,.15)"); g.addColorStop(0.9, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});
export const chipTex = () => once("chip", 32, (c, s) => { c.fillStyle = "#fff"; c.beginPath(); c.roundRect(s * 0.18, s * 0.3, s * 0.64, s * 0.4, s * 0.08); c.fill(); });
export const dropTex = () => once("drop", 32, (c, s) => {
  const g = c.createLinearGradient(0, 0, 0, s); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,.9)");
  c.fillStyle = g; c.fillRect(s * 0.44, 0, s * 0.12, s);
});
