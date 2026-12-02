// Cubecake Merge — the people at the counter and the sour gremlins, in voxels. Every customer is made from a seed:
// skin tone, hair colour and style (short, bob, pigtails, bun, spikes, a cap or a beanie), shirt and apron colours,
// a big chibi head with eyes, cheeks and a smile. The arms are separate so they can wave when an order is filled.
// Each shop's boss is a sour gremlin: a lumpy blob with horns, big eyes, a toothy grin and stubby arms, in its colours.
import * as THREE from "three";
import { Vox } from "./vox";

const SKIN = ["#ffdcc0", "#f4c09a", "#d89a6a", "#b07448", "#8a5432", "#ffe8d8"];
const HAIR = ["#3a2418", "#6a3a1e", "#c88a3a", "#ffd36f", "#1a1a2a", "#ff6fa8", "#7a5aff", "#e8455d", "#f4f4f4"];
const SHIRT = ["#ff6fa8", "#5ec8ff", "#7ae08a", "#ffd36f", "#a04bff", "#ff8a3a", "#ffffff", "#3a5aa8"];

export interface Look { skin: string; hair: string; style: number; shirt: string; pants: string; hat: string }
export function lookOf(who: number): Look {
  const r = (k: number) => { const h = Math.sin(who * 91.7 + k * 13.1) * 43758.5; return h - Math.floor(h); };
  return {
    skin: SKIN[Math.floor(r(1) * SKIN.length)], hair: HAIR[Math.floor(r(2) * HAIR.length)], style: Math.floor(r(3) * 7),
    shirt: SHIRT[Math.floor(r(4) * SHIRT.length)], pants: ["#3a4a8a", "#5a3a2a", "#2a2a3a", "#8a5aa8"][Math.floor(r(5) * 4)], hat: SHIRT[Math.floor(r(6) * SHIRT.length)],
  };
}
export interface Person { group: THREE.Group; body: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh; height: number }

function personGeo(l: Look) {
  const v = new Vox();
  // legs, body, belt
  v.box(-0.2, 0, -0.1, -0.03, 0.42, 0.1, l.pants); v.box(0.03, 0, -0.1, 0.2, 0.42, 0.1, l.pants);
  v.box(-0.22, 0, -0.12, -0.02, 0.07, 0.14, "#2a1a1a"); v.box(0.02, 0, -0.12, 0.22, 0.07, 0.14, "#2a1a1a");
  v.box(-0.25, 0.42, -0.14, 0.25, 0.92, 0.14, l.shirt, { ao: 0.12 });
  v.box(-0.18, 0.5, 0.14, 0.18, 0.86, 0.16, "#ffffff"); // an apron
  // the head (chibi: big), slightly rounded by an inset second box
  const hx = 0.31, hy0 = 0.92, hy1 = 1.5;
  v.box(-hx, hy0 + 0.04, -0.27, hx, hy1 - 0.04, 0.27, l.skin);
  v.box(-hx + 0.04, hy0, -0.23, hx - 0.04, hy1, 0.23, l.skin);
  // face (front is +z)
  v.box(-0.17, 1.17, 0.27, -0.09, 1.27, 0.29, "#1a1020"); v.box(0.09, 1.17, 0.27, 0.17, 1.27, 0.29, "#1a1020");
  v.box(-0.15, 1.24, 0.29, -0.12, 1.27, 0.3, "#ffffff"); v.box(0.11, 1.24, 0.29, 0.14, 1.27, 0.3, "#ffffff");
  v.box(-0.26, 1.08, 0.27, -0.17, 1.13, 0.285, "#ff9ab0"); v.box(0.17, 1.08, 0.27, 0.26, 1.13, 0.285, "#ff9ab0");
  v.box(-0.07, 1.04, 0.27, 0.07, 1.07, 0.285, "#a0303a");
  // hair styles
  const H = l.hair;
  v.box(-hx - 0.02, hy1 - 0.12, -0.29, hx + 0.02, hy1 + 0.06, 0.29, H);
  v.box(-hx - 0.02, hy0 + 0.2, -0.29, -hx + 0.04, hy1, 0.2, H); v.box(hx - 0.04, hy0 + 0.2, -0.29, hx + 0.02, hy1, 0.2, H);
  v.box(-hx - 0.02, hy0 + 0.1, -0.29, hx + 0.02, hy1, -0.22, H);
  switch (l.style) {
    case 1: v.box(-hx - 0.04, hy0 - 0.08, -0.29, -hx + 0.06, hy1, 0.18, H); v.box(hx - 0.06, hy0 - 0.08, -0.29, hx + 0.04, hy1, 0.18, H); break; // bob
    case 2: v.box(-hx - 0.16, hy0 + 0.02, -0.08, -hx, hy0 + 0.3, 0.08, H); v.box(hx, hy0 + 0.02, -0.08, hx + 0.16, hy0 + 0.3, 0.08, H); break; // pigtails
    case 3: v.box(-0.12, hy1 + 0.04, -0.12, 0.12, hy1 + 0.24, 0.12, H); break; // bun
    case 4: for (let k = -2; k <= 2; k++) v.box(k * 0.12 - 0.05, hy1 + 0.04, -0.05, k * 0.12 + 0.05, hy1 + 0.16 + (k % 2 ? 0.04 : 0.08), 0.05, H); break; // spikes
    case 5: v.box(-hx - 0.04, hy1 - 0.02, -0.3, hx + 0.04, hy1 + 0.12, 0.3, l.hat); v.box(-hx, hy1 - 0.02, 0.28, hx, hy1 + 0.02, 0.48, l.hat); break; // cap
    case 6: v.box(-hx - 0.04, hy1 - 0.08, -0.3, hx + 0.04, hy1 + 0.16, 0.3, l.hat); v.box(-0.06, hy1 + 0.16, -0.06, 0.06, hy1 + 0.26, 0.06, "#ffffff"); break; // beanie
    default: break;
  }
  return v.geometry();
}
function armGeo(l: Look) {
  const v = new Vox();
  v.box(-0.07, -0.38, -0.07, 0.07, 0, 0.07, l.shirt);
  v.box(-0.06, -0.48, -0.06, 0.06, -0.38, 0.06, l.skin);
  return v.geometry();
}

const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true });
/** the town has a cast of 32 regulars; their models are built once and shared (nothing to free when they leave) */
export const CAST = 32;
const castGeo = new Map<number, [THREE.BufferGeometry, THREE.BufferGeometry]>();
export function makePerson(who: number, m = mat()): Person {
  const k = ((Math.floor(who) % CAST) + CAST) % CAST;
  let geo = castGeo.get(k);
  if (!geo) { const l = lookOf(k + 1); geo = [personGeo(l), armGeo(l)]; castGeo.set(k, geo); }
  const group = new THREE.Group();
  const body = new THREE.Mesh(geo[0], m);
  const ag = geo[1];
  const armL = new THREE.Mesh(ag, m), armR = new THREE.Mesh(ag, m);
  armL.position.set(-0.32, 0.9, 0); armR.position.set(0.32, 0.9, 0);
  group.add(body, armL, armR);
  return { group, body, armL, armR, height: 1.6 };
}

/** the shop's sour gremlin */
export function makeGremlin(color: string, accent: string, m = mat()) {
  const v = new Vox();
  const c = new THREE.Color(color), dk = "#" + c.clone().multiplyScalar(0.7).getHexString(), lt = "#" + c.clone().lerp(new THREE.Color("#ffffff"), 0.3).getHexString();
  // a lumpy body of stacked boxes
  v.box(-0.7, 0, -0.5, 0.7, 0.9, 0.5, color, { ao: 0.2 });
  v.box(-0.6, 0.9, -0.45, 0.6, 1.4, 0.45, color);
  v.box(-0.45, 1.4, -0.38, 0.45, 1.62, 0.38, lt);
  v.box(-0.78, 0.1, -0.4, -0.7, 0.75, 0.4, dk); v.box(0.7, 0.1, -0.4, 0.78, 0.75, 0.4, dk);
  // horns
  v.box(-0.5, 1.6, -0.08, -0.36, 1.9, 0.08, accent); v.box(0.36, 1.6, -0.08, 0.5, 1.9, 0.08, accent);
  v.box(-0.56, 1.86, -0.06, -0.44, 1.98, 0.06, accent); v.box(0.44, 1.86, -0.06, 0.56, 1.98, 0.06, accent);
  // eyes, brows, a toothy grin (front is +z)
  v.box(-0.42, 1.0, 0.45, -0.1, 1.32, 0.5, "#ffffff"); v.box(0.1, 1.0, 0.45, 0.42, 1.32, 0.5, "#ffffff");
  v.box(-0.3, 1.04, 0.5, -0.16, 1.2, 0.52, "#1a1020"); v.box(0.16, 1.04, 0.5, 0.3, 1.2, 0.52, "#1a1020");
  v.box(-0.46, 1.34, 0.45, -0.08, 1.42, 0.52, dk); v.box(0.08, 1.34, 0.45, 0.46, 1.42, 0.52, dk);
  v.box(-0.4, 0.5, 0.5, 0.4, 0.72, 0.54, "#3a0a1a");
  for (let k = 0; k < 4; k++) v.box(-0.34 + k * 0.2, 0.6, 0.53, -0.24 + k * 0.2, 0.72, 0.56, "#ffffff");
  // spots
  v.box(-0.66, 0.4, 0.2, -0.5, 0.56, 0.51, dk); v.box(0.45, 0.3, 0.3, 0.62, 0.44, 0.51, dk);
  const group = new THREE.Group();
  const body = new THREE.Mesh(v.geometry(), m);
  const av = new Vox(); av.box(-0.12, -0.5, -0.12, 0.12, 0, 0.12, dk); av.box(-0.15, -0.66, -0.15, 0.15, -0.5, 0.15, accent);
  const ag = av.geometry();
  const armL = new THREE.Mesh(ag, m), armR = new THREE.Mesh(ag, m);
  armL.position.set(-0.8, 0.8, 0); armR.position.set(0.8, 0.8, 0);
  group.add(body, armL, armR);
  return { group, body, armL, armR, height: 2 };
}
