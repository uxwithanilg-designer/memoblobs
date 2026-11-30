// Chop Hop models, built from code: the things to slice (the Blade Harvest fruit and vegetables plus kitchen foods, cash
// and gold), and the knives. Every slice-able model is centred on its box (w × h from the stage) and says what colour its
// cut face is (flesh), what colour its juice is, and the shape of the cut face (round or square).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { makeModel as makeProduce } from "../../harvest/ui/produce";
import type { ItemId } from "../../harvest/engine";
import { FOODS, PRODUCE_SCALE, type FoodId, type Kind } from "../engine";

export interface Model { g: THREE.Group; flesh: string; juice: string; seeds?: string; capW: number; capH: number; round: boolean }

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
const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.5, ...o });
const FOOD_SET = new Set<string>(FOODS.map((f) => f.id));
export const isFoodKind = (k: Kind): k is FoodId => FOOD_SET.has(k);
const dots = (base: string, dot: string, n: number, r: number) => (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let k = 0; k < n; k++) { g.fillStyle = dot; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, r * (0.5 + Math.random()), 0, Math.PI * 2); g.fill(); }
};

export function makeItem(kind: Kind): Model {
  if (!isFoodKind(kind)) {
    const m = makeProduce(kind as ItemId);
    m.g.scale.setScalar(PRODUCE_SCALE);
    const holder = new THREE.Group(); holder.add(m.g);
    const r = m.r * PRODUCE_SCALE;
    return { g: holder, flesh: m.flesh, juice: m.juice, seeds: m.seeds, capW: r * 1.8, capH: r * 1.8, round: true };
  }
  const f = FOODS.find((x) => x.id === kind)!;
  const g = new THREE.Group();
  const add = (o: THREE.Object3D, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); g.add(o); return o; };
  const W = f.w, H = f.h;
  switch (kind) {
    case "cheese": {
      const s = new THREE.Shape(); s.moveTo(-W / 2, -H / 2); s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(-W / 2, -H / 2 + 0.12); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.75, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); geo.translate(0, 0, -0.375);
      add(new THREE.Mesh(geo, mat({ map: tex("cheese", dots("#ffd23a", "#e8a81a", 26, 7)), roughness: 0.45 })));
      return { g, flesh: "#ffe680", juice: "#ffe060", capW: W * 0.9, capH: H * 0.9, round: false };
    }
    case "burger": {
      const bun = mat({ color: "#e8a04a", roughness: 0.55 });
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.16, 24), bun), 0, -H / 2 + 0.08);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.16, 24), mat({ color: "#6a3a1a", roughness: 0.9 })), 0, -H / 2 + 0.24);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.8), mat({ color: "#ffc81a" })), 0, -H / 2 + 0.34).rotation.y = 0.6;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 14), mat({ color: "#5ac83a" })), 0, -H / 2 + 0.38);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 20), mat({ color: "#e8302a", roughness: 0.3 })), 0, -H / 2 + 0.43);
      const top = new THREE.SphereGeometry(0.44, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(1, 0.75, 1);
      add(new THREE.Mesh(top, mat({ map: tex("sesame", dots("#e8a04a", "#fff4d0", 40, 2.5)), roughness: 0.5 })), 0, -H / 2 + 0.46);
      return { g, flesh: "#c88a4a", juice: "#ffb84a", capW: W * 0.9, capH: H * 0.85, round: false };
    }
    case "donut": {
      const t = new THREE.TorusGeometry(0.3, 0.16, 14, 28); t.rotateX(Math.PI / 2);
      add(new THREE.Mesh(t, mat({ color: "#e8a860", roughness: 0.7 })));
      const ic = new THREE.TorusGeometry(0.3, 0.165, 10, 28); ic.rotateX(Math.PI / 2); ic.scale(1.02, 0.55, 1.02);
      add(new THREE.Mesh(ic, mat({ map: tex("icing", dots("#ff7ab8", "#ffffff", 30, 2.2)), roughness: 0.3 })), 0, 0.07);
      return { g, flesh: "#f8d8a0", juice: "#ff9ac8", capW: W * 0.9, capH: H * 0.8, round: false };
    }
    case "cake": {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, H * 0.78, 28), mat({ map: tex("cakeside", (c, w, h) => { c.fillStyle = "#fff4e8"; c.fillRect(0, 0, w, h); c.fillStyle = "#ff8ab8"; c.fillRect(0, h * 0.45, w, h * 0.12); c.fillRect(0, 0, w, h * 0.12); }), roughness: 0.6 })), 0, -H * 0.1);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 28), mat({ color: "#ff8ab8", roughness: 0.35 })), 0, H * 0.32);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mat({ color: "#e8102a", roughness: 0.2 })), 0, H * 0.43);
      return { g, flesh: "#fff0d8", juice: "#ff8ac0", capW: W * 0.92, capH: H * 0.82, round: false };
    }
    case "bread": {
      const geo = new THREE.CapsuleGeometry(0.28, W - 0.6, 8, 18); geo.rotateZ(Math.PI / 2); geo.scale(1, 1.05, 1.15);
      add(new THREE.Mesh(geo, mat({ map: tex("crust", (c, w, h) => { c.fillStyle = "#c87a32"; c.fillRect(0, 0, w, h); c.strokeStyle = "#f0c080"; c.lineWidth = 5; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(k * 26 + 10, 20); c.lineTo(k * 26 + 24, 60); c.stroke(); } }), roughness: 0.8 })));
      return { g, flesh: "#fff4d8", juice: "#f4e0b0", capW: 0.56, capH: H * 0.92, round: true };
    }
    case "sushi": {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, H * 0.9, 24), [mat({ color: "#1a2a1a", roughness: 0.6 }), mat({ map: tex("maki", (c, w, h) => { c.fillStyle = "#1a2a1a"; c.fillRect(0, 0, w, h); c.fillStyle = "#fafaf4"; c.beginPath(); c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2); c.fill(); c.fillStyle = "#ff7a4a"; c.beginPath(); c.arc(w / 2, h / 2, w * 0.18, 0, Math.PI * 2); c.fill(); c.fillStyle = "#5ac85a"; c.fillRect(w * 0.42, h * 0.3, w * 0.08, h * 0.15); }) }), mat({ color: "#1a2a1a" })]));
      return { g, flesh: "#fafaf4", juice: "#ffffff", seeds: "#ff7a4a", capW: 0.56, capH: H * 0.85, round: false };
    }
    case "soap": {
      add(new THREE.Mesh(new RoundedBoxGeometry(W, H, 0.55, 3, 0.14), mat({ color: "#8ad8ff", roughness: 0.15 })));
      for (let k = 0; k < 4; k++) add(new THREE.Mesh(new THREE.SphereGeometry(0.06 + k * 0.02, 10, 8), mat({ color: "#ffffff", transparent: true, opacity: 0.8 })), -0.2 + k * 0.14, H / 2 + 0.05, 0.1);
      return { g, flesh: "#bfe8ff", juice: "#e8f8ff", capW: W * 0.9, capH: H * 0.85, round: false };
    }
    case "cash": {
      add(new THREE.Mesh(new RoundedBoxGeometry(W, H, 0.5, 2, 0.04), mat({ map: tex("bills", (c, w, h) => { c.fillStyle = "#5ab85a"; c.fillRect(0, 0, w, h); c.strokeStyle = "#e8ffe8"; c.lineWidth = 2; for (let y = 4; y < h; y += 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } }), roughness: 0.7 })));
      add(new THREE.Mesh(new THREE.BoxGeometry(0.22, H + 0.02, 0.52), mat({ color: "#fff0b0", roughness: 0.6 })));
      return { g, flesh: "#8ad88a", juice: "#9ae89a", capW: W * 0.9, capH: H * 0.85, round: false };
    }
    case "goldbar": {
      const geo = new THREE.CylinderGeometry(0.42, 0.55, H, 4, 1); geo.rotateY(Math.PI / 4); geo.scale(1.25, 1, 0.75);
      add(new THREE.Mesh(geo, mat({ color: "#ffc83a", metalness: 0.85, roughness: 0.22, emissive: "#8a5a00", emissiveIntensity: 0.25 })));
      return { g, flesh: "#ffe07a", juice: "#ffd23a", capW: W * 0.85, capH: H * 0.85, round: false };
    }
    case "pizza": {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, H * 0.6, 28), mat({ color: "#e8b060", roughness: 0.8 })), 0, -H * 0.15);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, H * 0.3, 28), mat({ map: tex("pizza", dots("#ffd23a", "#e8402a", 9, 9)), roughness: 0.5 })), 0, H * 0.25);
      return { g, flesh: "#ffd88a", juice: "#ff8a3a", capW: W * 0.92, capH: H * 0.85, round: false };
    }
    case "melonslice": {
      const geo = new THREE.CylinderGeometry(0.55, 0.55, 0.5, 24, 1, false, Math.PI / 2, Math.PI); geo.rotateX(Math.PI / 2); geo.translate(0, -H / 2 + 0.02, 0);
      add(new THREE.Mesh(geo, [mat({ color: "#2a9a3a", roughness: 0.5 }), mat({ map: tex("melonface", (c, w, h) => { c.fillStyle = "#ff3a4a"; c.fillRect(0, 0, w, h); c.fillStyle = "#1a1a1a"; for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse(20 + Math.random() * 88, 30 + Math.random() * 70, 3, 5, 0, 0, Math.PI * 2); c.fill(); } }) }), mat({ color: "#ff3a4a" })]));
      return { g, flesh: "#ff4a5a", juice: "#ff3a4a", seeds: "#1a1a1a", capW: W * 0.9, capH: H * 0.85, round: false };
    }
    case "cupcake": default: {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.38, 16), mat({ map: tex("wrap", (c, w, h) => { c.fillStyle = "#ff9ac8"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffffff"; for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 6, h); }) })), 0, -H / 2 + 0.19);
      for (let k = 0; k < 3; k++) add(new THREE.Mesh(new THREE.TorusGeometry(0.24 - k * 0.07, 0.09, 10, 20), mat({ color: "#fff4fa", roughness: 0.35 })), 0, -H / 2 + 0.42 + k * 0.1).rotation.x = Math.PI / 2;
      add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat({ color: "#e8102a", roughness: 0.2 })), 0, H / 2 - 0.04);
      return { g, flesh: "#f8d8a0", juice: "#ffb8d8", capW: W * 0.85, capH: H * 0.85, round: false };
    }
  }
}

/** the cut face: the flesh colour with a paler rim (and seeds where it has them); round or square */
export function capTex(flesh: string, round: boolean, seeds?: string) {
  return tex(`cap:${flesh}:${round}:${seeds ?? ""}`, (g, w, h) => {
    g.fillStyle = "rgba(255,255,255,.6)";
    if (round) { g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2); g.fill(); g.fillStyle = flesh; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 7, 0, Math.PI * 2); g.fill(); }
    else { g.fillRect(0, 0, w, h); g.fillStyle = flesh; g.fillRect(6, 6, w - 12, h - 12); }
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr;
    if (round) { g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 7, 0, Math.PI * 2); g.fill(); } else g.fillRect(6, 6, w - 12, h - 12);
    if (seeds) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, r = w * 0.22 + (k % 2) * 6; g.fillStyle = seeds; g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 3, 5, a, 0, Math.PI * 2); g.fill(); }
  });
}

// ---------------------------------------------------------------- knives
export interface KnifeSkin { id: string; name: string; price: number; blade: string; edge: string; handle: string; metal: number; glow?: string; shape: "chef" | "cleaver" | "santoku" | "bread" | "fillet" | "katana" | "machete" | "candy" | "crystal" | "laser" | "gold" | "kitchen" }
export const KNIVES: KnifeSkin[] = [
  { id: "kitchen", name: "Kitchen Knife", price: 0, blade: "#d8e0e8", edge: "#ffffff", handle: "#2a2a3a", metal: 0.85, shape: "kitchen" },
  { id: "chef", name: "Chef's Knife", price: 2500, blade: "#e0e8f0", edge: "#ffffff", handle: "#8a4a2a", metal: 0.9, shape: "chef" },
  { id: "santoku", name: "Santoku", price: 5000, blade: "#c8d4e0", edge: "#f4f8ff", handle: "#3a2a1a", metal: 0.9, shape: "santoku" },
  { id: "cleaver", name: "Big Cleaver", price: 8000, blade: "#b8c4d0", edge: "#eef4fa", handle: "#5a3a2a", metal: 0.8, shape: "cleaver" },
  { id: "bread", name: "Bread Saw", price: 12000, blade: "#d0d8e0", edge: "#ffffff", handle: "#e8c890", metal: 0.85, shape: "bread" },
  { id: "fillet", name: "Fish Fillet", price: 16000, blade: "#e8f0f8", edge: "#ffffff", handle: "#2a6aaa", metal: 0.9, shape: "fillet" },
  { id: "machete", name: "Jungle Machete", price: 22000, blade: "#a8b4a0", edge: "#e8f0e0", handle: "#3a5a2a", metal: 0.7, shape: "machete" },
  { id: "candy", name: "Candy Blade", price: 30000, blade: "#ff8ac8", edge: "#ffffff", handle: "#7a5aff", metal: 0.2, shape: "candy" },
  { id: "katana", name: "Sky Katana", price: 40000, blade: "#e8f0ff", edge: "#ffffff", handle: "#c82a3a", metal: 0.95, shape: "katana" },
  { id: "crystal", name: "Crystal Edge", price: 55000, blade: "#8ae8ff", edge: "#e8ffff", handle: "#5a3aaa", metal: 0.3, glow: "#3ac8ff", shape: "crystal" },
  { id: "gold", name: "Golden Chef", price: 75000, blade: "#ffd23a", edge: "#fff4c0", handle: "#2a1a0a", metal: 1, glow: "#8a5a00", shape: "gold" },
  { id: "laser", name: "Laser Slicer", price: 100000, blade: "#ff3a8a", edge: "#ffffff", handle: "#1a1a2a", metal: 0.1, glow: "#ff3a8a", shape: "laser" },
];

/** a knife model: the tip at +x 0.75, the handle end at −0.75, the blade in the x-y plane */
export function makeKnife(skin: KnifeSkin): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const sh = skin.shape;
  const wide = sh === "cleaver" ? 0.42 : sh === "santoku" ? 0.26 : sh === "chef" || sh === "gold" ? 0.24 : sh === "machete" ? 0.22 : sh === "katana" || sh === "laser" ? 0.1 : sh === "fillet" ? 0.12 : 0.18;
  const heel = -0.06, tip = sh === "katana" ? 0.8 : 0.75;
  // spine on top (+y), edge below: the edge curves up to the tip
  if (sh === "cleaver") { s.moveTo(heel, 0.06); s.lineTo(tip, 0.06); s.lineTo(tip, -wide + 0.06); s.lineTo(heel, -wide + 0.06); s.closePath(); }
  else if (sh === "santoku") { s.moveTo(heel, 0.05); s.lineTo(tip - 0.2, 0.05); s.quadraticCurveTo(tip, 0.02, tip, -0.04); s.quadraticCurveTo(tip - 0.1, -wide + 0.1, tip - 0.35, -wide + 0.06); s.lineTo(heel, -wide + 0.06); s.closePath(); }
  else if (sh === "katana") { s.moveTo(heel, 0.03); s.quadraticCurveTo(tip * 0.5, 0.1, tip, 0.06); s.lineTo(tip - 0.1, -0.02); s.quadraticCurveTo(tip * 0.5, 0.02, heel, -wide + 0.03); s.closePath(); }
  else { s.moveTo(heel, 0.05); s.lineTo(tip - 0.12, 0.05); s.quadraticCurveTo(tip, 0.04, tip, 0.02); s.quadraticCurveTo(tip - 0.15, -wide * 0.6, tip * 0.45, -wide + 0.05); s.lineTo(heel, -wide + 0.05); s.closePath(); }
  const bladeGeo = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 }); bladeGeo.translate(0, 0, -0.0175);
  const bladeMat = new THREE.MeshStandardMaterial({ color: skin.blade, metalness: skin.metal, roughness: 0.18, emissive: skin.glow ?? "#000000", emissiveIntensity: skin.glow ? 0.55 : 0, transparent: sh === "crystal" || sh === "laser", opacity: sh === "crystal" ? 0.85 : 1 });
  g.add(new THREE.Mesh(bladeGeo, bladeMat));
  if (sh === "bread") for (let k = 0; k < 9; k++) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.05, 3), bladeMat); t.position.set(0.02 + k * 0.075, -wide + 0.03, 0); t.rotation.z = Math.PI; g.add(t); }
  if (sh === "candy") for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, wide + 0.02, 0.05), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.3 })); st.position.set(0.08 + k * 0.17, -wide / 2 + 0.05, 0); st.rotation.z = 0.5; g.add(st); }
  // bolster, handle and rivets
  const bolster = new THREE.Mesh(new RoundedBoxGeometry(0.06, Math.max(0.16, wide * 0.7), 0.08, 2, 0.02), new THREE.MeshStandardMaterial({ color: sh === "gold" ? "#ffd23a" : "#c8d0d8", metalness: 0.9, roughness: 0.25 }));
  bolster.position.set(heel - 0.02, sh === "cleaver" ? -0.12 : -0.03, 0); g.add(bolster);
  const hMat = new THREE.MeshStandardMaterial({ color: skin.handle, roughness: 0.45, metalness: sh === "laser" ? 0.6 : 0.05 });
  const handle = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.15, 0.11, 3, 0.05), hMat); handle.position.set(-0.42, sh === "cleaver" ? -0.12 : -0.03, 0); g.add(handle);
  if (sh === "katana") { const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 16), new THREE.MeshStandardMaterial({ color: "#2a2a2a", metalness: 0.7 })); guard.rotation.z = Math.PI / 2; guard.position.set(heel - 0.05, -0.02, 0); g.add(guard); }
  for (const x of [-0.25, -0.45, -0.62]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.125, 8), new THREE.MeshStandardMaterial({ color: "#e0e4e8", metalness: 0.9, roughness: 0.2 })); r.rotation.x = Math.PI / 2; r.position.set(x, handle.position.y, 0); g.add(r); }
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
  return g;
}
