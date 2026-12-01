// Twinkle Tap models, built from code: puffy smiling stars (with blinking eyes and a happy squint), the giant boss
// star (with cross eyebrows), little alien saucers, cute banded planets with rings and sleepy faces, flaming meteors,
// the home moon with a tiny astronaut, and a soft glow sprite.
import * as THREE from "three";

const cache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  let t = cache.get(key);
  if (!t) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!); t = new THREE.CanvasTexture(c); (t as THREE.CanvasTexture).colorSpace = THREE.SRGBColorSpace; cache.set(key, t); }
  return t;
}
export const glowTex = () => canvasTex("glow", 128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
export const sparkTex = () => canvasTex("spark", 64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,.6)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); g.fillStyle = "rgba(255,255,255,.9)"; g.fillRect(30, 4, 4, 56); g.fillRect(4, 30, 56, 4); });

let starGeo: THREE.ExtrudeGeometry | null = null;
/** a puffy five-point star, ~1 across, facing +z */
export function starGeometry() {
  if (starGeo) return starGeo;
  const s = new THREE.Shape(), R = 0.5, r = 0.24;
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  s.closePath();
  starGeo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.09, bevelSegments: 4, curveSegments: 2 });
  starGeo.translate(0, 0, -0.06); starGeo.computeVertexNormals();
  return starGeo;
}

export interface StarModel { g: THREE.Group; body: THREE.Mesh; eyes: THREE.Group; glow: THREE.Sprite; mat: THREE.MeshStandardMaterial }
const eyeGeo = new THREE.SphereGeometry(0.055, 12, 10), shineGeo = new THREE.SphereGeometry(0.02, 8, 6), mouthGeo = new THREE.TorusGeometry(0.05, 0.014, 6, 12, Math.PI);
const black = new THREE.MeshBasicMaterial({ color: "#2a1a3a" }), white = new THREE.MeshBasicMaterial({ color: "#ffffff" }), blush = new THREE.MeshBasicMaterial({ color: "#ff8ab0", transparent: true, opacity: 0.6 });
export function makeStar(color: string, gold = false): StarModel {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: gold ? 0.35 : 0.45, roughness: gold ? 0.25 : 0.45, metalness: gold ? 0.65 : 0.05 });
  const body = new THREE.Mesh(starGeometry(), mat); g.add(body);
  const eyes = new THREE.Group(); eyes.position.set(0, 0.02, 0.2); g.add(eyes);
  for (const x of [-0.1, 0.1]) {
    const e = new THREE.Mesh(eyeGeo, black); e.scale.set(1, 1.25, 0.5); e.position.x = x; eyes.add(e);
    const sh = new THREE.Mesh(shineGeo, white); sh.position.set(x + 0.018, 0.03, 0.03); eyes.add(sh);
  }
  const mouth = new THREE.Mesh(mouthGeo, black); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.1, 0.2); g.add(mouth);
  for (const x of [-0.19, 0.19]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), blush); b.position.set(x, -0.06, 0.205); g.add(b); }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: gold ? 0.85 : 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(gold ? 2.6 : 2.1); glow.position.z = -0.2; g.add(glow);
  return { g, body, eyes, glow, mat };
}
/** the boss: a giant star with cross eyebrows */
export function makeBoss(color: string): StarModel & { brows: THREE.Group } {
  const m = makeStar(color);
  const brows = new THREE.Group(); brows.position.set(0, 0.13, 0.21);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.02), black); b.position.x = s * 0.1; b.rotation.z = s * -0.45; brows.add(b); }
  m.g.add(brows);
  return { ...m, brows };
}

export function makeSaucer(tint: string) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 12), new THREE.MeshStandardMaterial({ color: "#c8d4e8", metalness: 0.7, roughness: 0.25 })); hull.scale.set(1, 0.32, 1); g.add(hull);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 8, 28), new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.6 })); rim.rotation.x = Math.PI / 2; g.add(rim);
  const alien = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshStandardMaterial({ color: "#6ae05a", roughness: 0.5 })); alien.position.y = 0.17; g.add(alien);
  for (const x of [-0.06, 0.06]) { const e = new THREE.Mesh(eyeGeo, black); e.scale.setScalar(0.7); e.position.set(x, 0.2, 0.14); g.add(e); }
  for (const x of [-0.07, 0.07]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14), new THREE.MeshStandardMaterial({ color: "#6ae05a" })); a.position.set(x, 0.36, 0); a.rotation.z = -x * 4; g.add(a); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffe45a" })); tip.position.set(x * 1.6, 0.43, 0); g.add(tip); }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#bfefff", transparent: true, opacity: 0.35, roughness: 0.05 })); dome.position.y = 0.06; g.add(dome);
  return g;
}

export function makePlanet(color: string, ring: string, seed: number) {
  const g = new THREE.Group();
  const tex = canvasTex(`planet:${color}:${seed % 4}`, 256, 128, (c) => {
    const base = new THREE.Color(color);
    for (let y = 0; y < 128; y += 4) { const k = 0.82 + 0.18 * Math.sin(y * 0.11 + seed) + 0.06 * Math.sin(y * 0.37); c.fillStyle = `#${base.clone().multiplyScalar(k).getHexString()}`; c.fillRect(0, y, 256, 4); }
    c.fillStyle = "rgba(255,255,255,.12)"; for (let k = 0; k < 6; k++) { c.beginPath(); c.ellipse(Math.random() * 256, 20 + Math.random() * 90, 18, 6, 0, 0, Math.PI * 2); c.fill(); }
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 20), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })); g.add(ball);
  const ringM = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.3, 48), new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  ringM.rotation.x = Math.PI / 2.4; ringM.rotation.y = 0.3; g.add(ringM);
  // a sleepy face
  for (const x of [-0.2, 0.2]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI), black); e.position.set(x, 0.08, 0.73); g.add(e); }
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), black); m.position.set(0, -0.12, 0.745); g.add(m);
  return { g, ball, ring: ringM };
}

export function makeMeteor() {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), new THREE.MeshStandardMaterial({ color: "#6a4a3a", roughness: 0.9, flatShading: true, emissive: "#ff5a1a", emissiveIntensity: 0.25 }));
  const p = rock.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + ((i * 7919) % 30) / 100; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  rock.geometry.computeVertexNormals(); g.add(rock);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.6, 12, 1, true), new THREE.MeshBasicMaterial({ color: "#ff8a2a", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  tail.position.y = 0.85; g.add(tail);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ff9a3a", transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.setScalar(1.6); g.add(glow);
  return { g, rock, tail };
}

/** the home moon with a tiny astronaut and a flag */
export function makeHome() {
  const g = new THREE.Group();
  const moonTex = canvasTex("moon", 256, 128, (c) => { c.fillStyle = "#b8b0c8"; c.fillRect(0, 0, 256, 128); for (let k = 0; k < 40; k++) { c.fillStyle = `rgba(80,70,110,${0.15 + Math.random() * 0.2})`; c.beginPath(); c.arc(Math.random() * 256, Math.random() * 128, 3 + Math.random() * 10, 0, Math.PI * 2); c.fill(); } });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 36, 24), new THREE.MeshStandardMaterial({ map: moonTex, roughness: 0.95 })); g.add(moon);
  const bot = new THREE.Group(); bot.position.set(0, 1.25, 0.15); g.add(bot);
  const suit = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.16, 6, 14), suit); bot.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), suit); head.position.y = 0.3; bot.add(head);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14, 0, Math.PI * 2, 0, Math.PI / 1.8), new THREE.MeshStandardMaterial({ color: "#3a7aff", metalness: 0.6, roughness: 0.1, emissive: "#1a3aaa", emissiveIntensity: 0.4 }));
  visor.rotation.x = Math.PI / 2; visor.position.set(0, 0.31, 0.08); bot.add(visor);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.14, 4, 8), suit); arm.position.set(s * 0.22, 0.04, 0); arm.rotation.z = s * 0.5; arm.name = s < 0 ? "armL" : "armR"; bot.add(arm); }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8), new THREE.MeshStandardMaterial({ color: "#d0d0d8", metalness: 0.8 })); pole.position.set(0.55, 1.25, -0.1); pole.rotation.z = -0.25; g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshStandardMaterial({ color: "#ff4a9a", side: THREE.DoubleSide })); flag.position.set(0.72, 1.52, -0.1); flag.rotation.z = -0.25; g.add(flag);
  return { g, moon, bot };
}

/** the nebula backdrop for a galaxy */
export function nebulaTex(sky: [string, string, string], seed: number) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
  const g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, sky[0]); gr.addColorStop(0.55, sky[1]); gr.addColorStop(1, sky[0]); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  let r = seed * 9301 + 49297; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let k = 0; k < 26; k++) {
    const x = rnd() * 1024, y = 120 + rnd() * 280, rr = 60 + rnd() * 160;
    const bg = g.createRadialGradient(x, y, 0, x, y, rr); const col = new THREE.Color(k % 3 ? sky[2] : sky[1]);
    bg.addColorStop(0, `rgba(${(col.r * 255) | 0},${(col.g * 255) | 0},${(col.b * 255) | 0},${0.18 + rnd() * 0.18})`); bg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = bg; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.7})`; const s = rnd() < 0.08 ? 2 : 1; g.fillRect(rnd() * 1024, rnd() * 512, s, s); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
