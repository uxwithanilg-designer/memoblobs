// Blade Harvest produce, built from code: every fruit and vegetable is a small group of shaded meshes (skin textures are
// drawn on canvases), with the colour of its flesh (for the cut faces) and of its juice (for the splashes).
import * as THREE from "three";
import type { Kind } from "../engine";

export interface Model { g: THREE.Group; flesh: string; juice: string; seeds?: string; r: number }

const texCache = new Map<string, THREE.CanvasTexture>();
function tex(key: string, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w = 128, h = 128) {
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d")!, w, h);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texCache.set(key, t);
  }
  return t;
}
const speckle = (base: string, dot: string, n: number, size: number) => (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let k = 0; k < n; k++) { g.fillStyle = dot; g.globalAlpha = 0.25 + Math.random() * 0.5; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, size * (0.5 + Math.random()), 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
};
const stripes = (a: string, b: string, n: number) => (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.fillStyle = b; for (let k = 0; k < n; k++) { const x = (k / n) * w; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 8) g.lineTo(x + Math.sin(y / 12 + k) * 4 + w / n / 3, y); for (let y = h; y >= 0; y -= 8) g.lineTo(x + Math.sin(y / 12 + k) * 4, y); g.fill(); }
};
const diamonds = (a: string, b: string) => (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 4;
  for (let k = -8; k < 16; k++) { g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + h, h); g.stroke(); g.beginPath(); g.moveTo(k * 16 + h, 0); g.lineTo(k * 16, h); g.stroke(); }
};
const kernels = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = "#e8b81a"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 10) for (let x = (y / 10) % 2 ? 5 : 0; x < w; x += 10) { g.fillStyle = "#ffe050"; g.beginPath(); g.ellipse(x + 4, y + 4, 4, 4.5, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(x + 2, y + 2, 2, 2); }
};
const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.45, ...o });
const sphere = (r: number, m: THREE.Material, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 24, 18); g.scale(sx, sy, sz); return new THREE.Mesh(g, m); };
const lathe = (pts: [number, number][], m: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28), m);
const leaf = (m: THREE.Material, s = 1) => { const g = new THREE.SphereGeometry(0.12 * s, 10, 6); g.scale(1.8, 0.35, 0.8); return new THREE.Mesh(g, m); };
const STEM = () => mat({ color: "#6a4020", roughness: 0.9 });
const LEAF = () => mat({ color: "#3aa848", roughness: 0.6 });

/** a fresh model of one kind (meshes share their geometry per call; materials are its own so the halves can clip) */
export function makeModel(kind: Kind): Model {
  const g = new THREE.Group();
  const add = (m: THREE.Object3D, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  switch (kind) {
    case "apple": { add(sphere(0.4, mat({ color: "#d8282a", roughness: 0.3 }), 1, 0.92, 1)); add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2), STEM()), 0, 0.42); const l = add(leaf(LEAF()), 0.1, 0.45); l.rotation.z = -0.5; return { g, flesh: "#fff2c0", juice: "#ffe89a", seeds: "#4a2a10", r: 0.42 }; }
    case "orange": add(sphere(0.42, mat({ map: tex("orange", speckle("#ff8a1a", "#e86a0a", 500, 1.5)), roughness: 0.6 }))); add(leaf(LEAF(), 0.7), 0.05, 0.42); return { g, flesh: "#ffa632", juice: "#ffb84a", r: 0.44 };
    case "lemon": { add(sphere(0.34, mat({ map: tex("lemon", speckle("#ffe23a", "#e8c81a", 400, 1.5)), roughness: 0.5 }), 1.3, 0.92, 0.92)); for (const s of [-1, 1]) add(sphere(0.07, mat({ color: "#ffd81a" })), s * 0.45, 0); return { g, flesh: "#fff28a", juice: "#fff47a", r: 0.38 }; }
    case "watermelon": add(sphere(0.55, mat({ map: tex("melon", stripes("#3aa83a", "#1a6a2a", 9)), roughness: 0.4 }), 1.15, 1, 1)); return { g, flesh: "#ff3a4a", juice: "#ff4a5a", seeds: "#1a1a1a", r: 0.62 };
    case "banana": {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.45, 0.1, 0), new THREE.Vector3(0, -0.35, 0), new THREE.Vector3(0.45, 0.12, 0));
      add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.13, 10), mat({ color: "#ffd83a", roughness: 0.5 })));
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14), STEM()), -0.5, 0.14).rotation.z = 0.6;
      return { g, flesh: "#fff4c0", juice: "#fff0b0", r: 0.46 };
    }
    case "strawberry": { add(lathe([[0, -0.38], [0.18, -0.26], [0.3, -0.02], [0.3, 0.14], [0.2, 0.26], [0, 0.28]], mat({ map: tex("straw", speckle("#e8283a", "#ffe880", 120, 1.6)), roughness: 0.4 }))); for (let k = 0; k < 6; k++) { const l = add(leaf(LEAF(), 0.8), Math.cos(k) * 0.12, 0.28, Math.sin(k) * 0.12); l.rotation.y = k; } return { g, flesh: "#ff6a7a", juice: "#ff3a5a", r: 0.36 }; }
    case "pineapple": { add(sphere(0.42, mat({ map: tex("pine", diamonds("#e8a83a", "#8a5a1a")), roughness: 0.7 }), 0.95, 1.2, 0.95)); for (let k = 0; k < 7; k++) { const c = add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.45, 5), LEAF()), Math.cos(k) * 0.06, 0.65, Math.sin(k) * 0.06); c.rotation.z = Math.cos(k * 1.7) * 0.5; c.rotation.x = Math.sin(k * 1.7) * 0.5; } return { g, flesh: "#ffe24a", juice: "#fff06a", r: 0.55 }; }
    case "kiwi": add(sphere(0.33, mat({ map: tex("kiwi", speckle("#8a6a3a", "#5a3a1a", 900, 1)), roughness: 0.95 }), 1.15, 0.95, 0.95)); return { g, flesh: "#8ad83a", juice: "#a8e84a", seeds: "#1a1a0a", r: 0.36 };
    case "peach": { add(sphere(0.4, mat({ map: tex("peach", (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#ffd08a"); gr.addColorStop(1, "#ff6a5a"); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), roughness: 0.75 }))); add(leaf(LEAF()), 0.1, 0.4); return { g, flesh: "#ffc890", juice: "#ffd8a0", r: 0.42 }; }
    case "plum": add(sphere(0.34, mat({ color: "#6a2a7a", roughness: 0.25 }), 1, 1.05, 1)); add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.14), STEM()), 0, 0.38); return { g, flesh: "#ffc84a", juice: "#c83a8a", r: 0.36 };
    case "mango": add(sphere(0.4, mat({ map: tex("mango", (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, "#5ac83a"); gr.addColorStop(0.5, "#ffc81a"); gr.addColorStop(1, "#ff6a2a"); c.fillStyle = gr; c.fillRect(0, 0, w, h); }), roughness: 0.4 }), 1.2, 0.95, 0.9)); return { g, flesh: "#ffb81a", juice: "#ffc83a", r: 0.44 };
    case "coconut": add(sphere(0.44, mat({ map: tex("coco", speckle("#6a4020", "#3a2010", 1400, 1.2)), roughness: 1 }))); return { g, flesh: "#fffaf0", juice: "#f4f8ff", r: 0.48 };
    case "carrot": { const c = add(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.85, 14), mat({ map: tex("carrot", stripes("#ff8a1a", "#e86a0a", 10)), roughness: 0.6 }))); c.rotation.z = Math.PI; for (let k = 0; k < 4; k++) { const l = add(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.35, 5), LEAF()), Math.cos(k * 1.6) * 0.05, 0.55, Math.sin(k * 1.6) * 0.05); l.rotation.z = (k - 1.5) * 0.3; } return { g, flesh: "#ff8a2a", juice: "#ff9a3a", r: 0.42 }; }
    case "tomato": { add(sphere(0.38, mat({ color: "#e8302a", roughness: 0.2 }), 1.05, 0.88, 1.05)); for (let k = 0; k < 5; k++) { const l = add(leaf(LEAF(), 0.7), Math.cos(k * 1.26) * 0.09, 0.32, Math.sin(k * 1.26) * 0.09); l.rotation.y = -k * 1.26; } return { g, flesh: "#ff4a3a", juice: "#ff3a2a", seeds: "#ffe08a", r: 0.4 }; }
    case "eggplant": { add(lathe([[0, -0.5], [0.24, -0.4], [0.3, -0.15], [0.22, 0.15], [0.14, 0.32], [0, 0.36]], mat({ color: "#5a2a7a", roughness: 0.2 }))); add(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 6), LEAF()), 0, 0.38); return { g, flesh: "#f4eac8", juice: "#e8e0c0", r: 0.48 }; }
    case "cucumber": { const m = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.62, 6, 14), mat({ map: tex("cuke", speckle("#3a9a3a", "#c8f0a0", 160, 1.2)), roughness: 0.5 }))); m.rotation.z = Math.PI / 2; return { g, flesh: "#c8f0a0", juice: "#d8f8b8", seeds: "#f4ffe0", r: 0.46 }; }
    case "corn": { add(new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.55, 6, 14), mat({ map: tex("corn", kernels), roughness: 0.6 }))); for (const s of [-1, 1]) { const l = add(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.8, 6, 1, true), mat({ color: "#7ac85a", side: THREE.DoubleSide })), s * 0.12, -0.1); l.rotation.z = s * 0.35; } return { g, flesh: "#ffe680", juice: "#fff0a0", r: 0.48 }; }
    case "pepper": { add(lathe([[0, -0.32], [0.22, -0.3], [0.32, -0.08], [0.3, 0.18], [0.16, 0.3], [0, 0.3]], mat({ color: "#e8202a", roughness: 0.15 }))); add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.18), LEAF()), 0, 0.38); return { g, flesh: "#ff6a4a", juice: "#ff4a3a", seeds: "#ffe8b0", r: 0.42 }; }
    case "broccoli": { add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.4), mat({ color: "#8ac86a" })), 0, -0.22); const head = mat({ color: "#2a8a3a", roughness: 0.9 }); for (let k = 0; k < 7; k++) add(sphere(0.17, head), Math.cos(k) * 0.18 * (k ? 1 : 0), 0.12 + (k ? 0 : 0.1), Math.sin(k) * 0.18 * (k ? 1 : 0)); return { g, flesh: "#b8e08a", juice: "#c8f0a0", r: 0.46 }; }
    case "onion": add(lathe([[0, -0.34], [0.26, -0.24], [0.34, 0], [0.24, 0.2], [0.06, 0.34], [0, 0.42]], mat({ color: "#a83a8a", roughness: 0.35 }))); return { g, flesh: "#f4e0f0", juice: "#f8f0ff", r: 0.4 };
    case "pumpkin": case "gold": {
      const gold = kind === "gold";
      const m = mat({ color: gold ? "#ffcc33" : "#ff8a1a", roughness: gold ? 0.25 : 0.55, metalness: gold ? 0.6 : 0, emissive: gold ? "#aa7a00" : "#000000", emissiveIntensity: gold ? 0.4 : 0 });
      for (let k = 0; k < 8; k++) { const s = sphere(0.36, m, 0.55, 0.85, 1); s.rotation.y = (k / 8) * Math.PI; add(s); }
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22), STEM()), 0, 0.36);
      return { g, flesh: gold ? "#fff0a0" : "#ffb04a", juice: gold ? "#ffe060" : "#ffb04a", seeds: "#fff4d0", r: gold ? 0.66 : 0.6 };
    }
    case "beet": { add(sphere(0.36, mat({ color: "#8a1a3a", roughness: 0.45 }), 1, 1.05, 1)); for (let k = 0; k < 3; k++) { const l = add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.4, 5), LEAF()), (k - 1) * 0.06, 0.48); l.rotation.z = (k - 1) * 0.4; } return { g, flesh: "#c0204a", juice: "#b01a4a", r: 0.4 }; }
    case "frost": add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), mat({ color: "#bfefff", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, emissive: "#3ab0ff", emissiveIntensity: 0.35 }))); return { g, flesh: "#e8f8ff", juice: "#bfe8ff", r: 0.42 };
    case "frenzy": { add(sphere(0.48, mat({ map: tex("basket", diamonds("#c8904a", "#8a5a2a")), roughness: 0.9 }), 1.1, 0.75, 1.1)); add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 8, 24, Math.PI), STEM()), 0, 0.3); for (let k = 0; k < 4; k++) add(sphere(0.13, mat({ color: ["#d8282a", "#ff8a1a", "#ffd83a", "#3aa83a"][k] })), Math.cos(k * 1.6) * 0.22, 0.32, Math.sin(k * 1.6) * 0.22); return { g, flesh: "#ffd8a0", juice: "#ffb84a", r: 0.55 }; }
    case "bomb": default: {
      // a thorn bomb: a dark spiky seed pod with a glowing fuse
      add(sphere(0.36, mat({ color: "#2a2230", roughness: 0.35, metalness: 0.3 })));
      const spike = mat({ color: "#4a3a50", roughness: 0.5 });
      const dirs = new THREE.IcosahedronGeometry(1, 0).attributes.position;
      for (let k = 0; k < dirs.count; k += 3) { const d = new THREE.Vector3().fromBufferAttribute(dirs, k).normalize(); const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), spike); c.position.copy(d).multiplyScalar(0.38); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); g.add(c); }
      add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: "#ff4a2a" })), 0, 0.46);
      return { g, flesh: "#2a2230", juice: "#ff6a2a", r: 0.42 };
    }
  }
}

/** the round cut face: flesh colour, a paler rim, and seeds for the kinds that have them */
export function capTexture(flesh: string, seeds?: string) {
  return tex(`cap:${flesh}:${seeds ?? ""}`, (g, w, h) => {
    g.fillStyle = "#ffffff"; g.globalAlpha = 0.55; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    g.fillStyle = flesh; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 7, 0, Math.PI * 2); g.fill();
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fill();
    if (seeds) for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, r = w * 0.24 + (k % 2) * 6; g.fillStyle = seeds; g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 3, 5, a, 0, Math.PI * 2); g.fill(); }
  });
}
