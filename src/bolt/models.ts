// Featherbolt Wars: the cast and the things they fight over, all modelled in code from soft rounded parts with baked
// colours — the ten Featherbolt birds (each with its own beak, crest, tail and face), the seven kinds of Snatcher
// weasels (caps, goggles, horned helmets, tricornes, aviator caps, crowns), the ten launchers (forked slings, bows and
// barrels), the twelve boss machines, the Sky Eggs, the golden crown, airships, balloons, bombs and pickups — and the
// fort blocks: one instanced mesh per material whose shader tiles the texture by the block's real size, wears its
// edges, and draws cracks as it takes damage (plus a white flash on a hit and a frosty coat when frozen).
import * as THREE from "three";
import { at, merge, tint, woodTex, stoneTex, metalTex, glassTex, iceTex, tntTex, goldTex, crateTex } from "./kit";
import type { BirdDef, BombDef, BossDef, FoeDef, GunDef, Mat } from "./data";

type G = THREE.BufferGeometry;
export const sph = (r: number, col: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 14): G => tint(at(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), x, y, z, 0, 0, 0, sx, sy, sz), col);
export const cyl = (r0: number, r1: number, h: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 12): G => tint(at(new THREE.CylinderGeometry(r1, r0, h, seg), x, y, z, rx, ry, rz), col);
export const cone = (r: number, h: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 10): G => tint(at(new THREE.ConeGeometry(r, h, seg), x, y, z, rx, ry, rz), col);
export const box = (w: number, h: number, d: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): G => tint(at(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), col);
export const tor = (r: number, t: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 16): G => tint(at(new THREE.TorusGeometry(r, t, 6, seg, arc), x, y, z, rx, ry, rz), col);
export const cap = (r: number, len: number, col: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): G => tint(at(new THREE.CapsuleGeometry(r, len, 4, 10), x, y, z, rx, ry, rz), col);
/** a geometry turned to face direction d (its +z goes to d) and moved to p */
export function face(g: G, d: THREE.Vector3, p: THREE.Vector3, roll = 0): G {
  if (roll) g.rotateZ(roll);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()));
  g.translate(p.x, p.y, p.z); return g;
}
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** a round rod from a to b */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, col: string, seg = 6): G {
  const d = b.clone().sub(a), len = d.length(), g = new THREE.CylinderGeometry(r, r, len, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return tint(g, col);
}
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const INK = "#1A1626", WHITE = "#FFFFFF";

// ---------------------------------------------------------------- materials
export interface Mats { toon: THREE.Material; gloss: THREE.Material; glow: THREE.MeshBasicMaterial; metal: THREE.Material }
export function makeMats(lite: boolean): Mats {
  const toon = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.02 });
  const gloss = lite ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x666666 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.05 });
  const metal = lite ? new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x888888 }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.7 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  return { toon, gloss, metal, glow };
}

// ---------------------------------------------------------------- birds (unit radius, facing +x)
interface BirdGeo { body: G; eye: G; wing: G; eyeAt: THREE.Vector3[]; wingAt: THREE.Vector3[] }
const birdCache = new Map<string, BirdGeo>();
function eyeGeo(rim: string | null): G {
  const p: G[] = [sph(0.27, WHITE, 0, 0, 0, 1, 1.18, 0.5, 14), sph(0.14, INK, 0.05, -0.01, 0.1, 1, 1.1, 0.55, 10), sph(0.05, WHITE, 0.09, 0.07, 0.17, 1, 1, 0.6, 6), sph(0.025, WHITE, 0.0, -0.06, 0.17, 1, 1, 0.6, 5)];
  if (rim) p.push(tor(0.27, 0.05, rim, 0, 0, 0, 0, 0, 0, Math.PI * 2, 18));
  return merge(p);
}
function birdGeo(d: BirdDef): BirdGeo {
  const hit = birdCache.get(d.id); if (hit) return hit;
  const [BODY, BELLY, ACC, BEAK] = d.col, p: G[] = [];
  const eyeDir = [V(0.62, 0.3, 0.5).normalize(), V(0.62, 0.3, -0.5).normalize()];
  let eyeAt = eyeDir.map((e) => e.clone().multiplyScalar(0.9));
  // body and belly
  p.push(sph(1, BODY, 0, 0, 0, 1.02, 0.96, 0.96, 20));
  p.push(sph(0.74, BELLY, 0.34, -0.26, 0, 0.8, 0.82, 1.0, 16));
  // feet
  for (const z of [0.28, -0.28]) p.push(sph(0.16, "#F2A23A", 0.12, -0.92, z, 1.5, 0.5, 1, 8), sph(0.05, "#F2A23A", 0.02, -0.72, z, 1, 4, 1, 6));
  // tail
  const tail = (n: number, len: number, col: string) => { for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.32; p.push(face(sph(0.22, col, 0, 0, 0, 0.7, 0.35, len, 8), V(-1, 0.55, a).normalize(), V(-0.92, 0.12, a * 0.6))); } };
  // brows (angry and determined), with a per-bird thickness
  const brows = (col: string, thick = 0.09, tilt = 0.38) => eyeAt.forEach((e, i) => p.push(face(box(0.42, thick, 0.1, col), eyeDir[i], e.clone().add(V(0.02, 0.27, 0)), i === 0 ? -tilt : tilt)));
  // beaks
  const beak = (len: number, w: number, col: string, droop = 0, low = true) => {
    p.push(face(cone(w, len, col, 0, 0, 0, Math.PI / 2, 0, 0, 10), V(1, -0.12 - droop, 0).normalize(), V(0.9 + len * 0.35, -0.02, 0)));
    if (low) p.push(face(cone(w * 0.7, len * 0.7, shade(col, -0.18), 0, 0, 0, Math.PI / 2, 0, 0, 8), V(1, -0.32 - droop, 0).normalize(), V(0.86 + len * 0.22, -0.14, 0)));
  };
  let rim: string | null = null;
  switch (d.id) {
    case "pip": {
      // a robin: warm brown back, an orange face and breast, a white tummy
      p.push(sph(0.8, BELLY, 0.4, -0.06, 0, 0.78, 0.95, 1.16, 18));
      p.push(sph(0.46, "#FFF4E8", 0.42, -0.6, 0, 0.85, 0.6, 1.2, 12));
      beak(0.42, 0.2, BEAK); tail(3, 1.5, ACC); brows(ACC, 0.07, 0.22); break;
    }
    case "zing": beak(1.3, 0.08, BEAK, -0.05, false); tail(2, 1.4, ACC); brows(shade(BODY, -0.25), 0.06, 0.2); p.push(sph(0.42, ACC, 0.62, -0.45, 0, 0.6, 0.6, 1.0, 12)); p.push(face(sph(0.18, ACC, 0, 0, 0, 0.45, 0.45, 1.8, 8), V(-0.6, 1, 0).normalize(), V(-0.1, 0.92, 0))); break;
    case "trio": beak(0.38, 0.22, BEAK); tail(2, 1.2, ACC); brows(shade(ACC, -0.15), 0.07, 0.18); p.push(face(sph(0.18, ACC, 0, 0, 0, 0.5, 0.5, 1.4, 8), V(0.1, 1, 0).normalize(), V(0.2, 0.96, 0))); break;
    case "boomba": {
      // puffin: white face disc, huge striped beak, a fuse on top
      p.push(sph(0.7, WHITE, 0.42, 0.18, 0, 0.62, 0.8, 1.05, 14));
      p.push(face(cone(0.36, 0.8, "#FF6A1A", 0, 0, 0, Math.PI / 2, 0, 0, 10), V(1, -0.18, 0).normalize(), V(1.12, -0.06, 0)));
      p.push(face(cyl(0.37, 0.33, 0.12, "#FFD23A", 0, 0, 0, Math.PI / 2, 0, 0, 10), V(1, -0.18, 0).normalize(), V(0.92, -0.03, 0)));
      p.push(face(cyl(0.38, 0.38, 0.1, "#5A5A6A", 0, 0, 0, Math.PI / 2, 0, 0, 10), V(1, -0.18, 0).normalize(), V(0.84, -0.02, 0)));
      for (const z of [0.5, -0.5]) p.push(sph(0.16, "#FF8A5A", 0.62, -0.08, z, 1, 0.8, 0.4, 8));
      tail(3, 1.1, INK); brows("#3A3A4A", 0.07, 0.25); rim = null; break;
    }
    case "frostie": {
      // owl: face disc, ear tufts, icy rimmed eyes, hooked little beak
      p.push(sph(0.8, BELLY, 0.36, 0.12, 0, 0.55, 0.82, 1.08, 16));
      for (const z of [0.42, -0.42]) p.push(face(cone(0.16, 0.5, BODY, 0, 0, 0, Math.PI / 2, 0, 0, 8), V(0.1, 1, z * 0.6).normalize(), V(0.0, 0.92, z)));
      for (const z of [0.4, -0.4]) p.push(face(cone(0.08, 0.32, ACC, 0, 0, 0, Math.PI / 2, 0, 0, 6), V(0.1, 1, z * 0.6).normalize(), V(0.02, 1.02, z * 1.02)));
      beak(0.3, 0.12, BEAK, 0.5); tail(3, 1.0, BODY); brows(ACC, 0.07, 0.25); rim = ACC;
      for (let i = 0; i < 6; i++) p.push(sph(0.06, "#C8E0F0", -0.3 + (i % 3) * 0.24, -0.1 - Math.floor(i / 3) * 0.25, 0.86, 1, 0.6, 0.4, 6));
      break;
    }
    case "drillo": beak(1.05, 0.2, BEAK); tail(2, 1.2, ACC); brows(shade(ACC, -0.1), 0.07, 0.28); p.push(face(sph(0.3, ACC, 0, 0, 0, 0.5, 0.4, 1.6, 8), V(-1, 0.25, 0).normalize(), V(-0.6, 0.82, 0))); break;
    case "rang": {
      beak(0.42, 0.24, BEAK, 0.35); tail(3, 1.3, BODY); brows(shade(ACC, -0.2), 0.07, 0.15);
      for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.32; p.push(face(sph(0.2, ACC, 0, 0, 0, 0.45, 0.45, 2.1, 8), V(Math.sin(a) - 0.3, Math.cos(a) + 0.4, 0).normalize(), V(-0.05 + Math.sin(a) * 0.3, 1.0, (i - 2) * 0.05))); }
      p.push(sph(0.14, "#FF8AB0", 0.55, -0.05, 0.62, 1, 0.8, 0.4, 8), sph(0.14, "#FF8AB0", 0.55, -0.05, -0.62, 1, 0.8, 0.4, 8)); break;
    }
    case "gulp": {
      // pelican: a long beak with a big pouch
      p.push(face(box(1.4, 0.16, 0.34, BEAK), V(0, 0, 1), V(1.3, 0.02, 0)));
      p.push(sph(0.5, shade(BEAK, -0.08), 1.22, -0.3, 0, 1.45, 0.62, 0.62, 12));
      p.push(sph(0.08, "#E8701A", 2.0, 0.0, 0));
      tail(3, 1.1, "#E8E8E0"); brows("#8A8A80", 0.07, 0.12); break;
    }
    case "volt": {
      beak(0.34, 0.16, BEAK); tail(2, 1.8, BODY); brows(ACC, 0.09, 0.5);
      // lightning crest
      p.push(face(box(0.1, 0.5, 0.06, ACC), V(0, 0, 1), V(-0.02, 1.1, 0), 0.5), face(box(0.1, 0.4, 0.06, ACC), V(0, 0, 1), V(-0.2, 1.32, 0), -0.6), face(box(0.1, 0.4, 0.06, ACC), V(0, 0, 1), V(-0.36, 1.5, 0), 0.5));
      p.push(sph(0.55, INK, 0.6, 0.28, 0, 0.45, 0.32, 1.08, 12)); break;
    }
    case "titan": {
      // eagle: white head, hooked gold beak, heavy brows
      p.push(sph(0.82, BELLY, 0.18, 0.32, 0, 0.92, 0.72, 1.02, 16));
      p.push(face(cone(0.28, 0.65, BEAK, 0, 0, 0, Math.PI / 2, 0, 0, 10), V(1, -0.4, 0).normalize(), V(1.08, 0.04, 0)));
      p.push(sph(0.16, BEAK, 1.22, -0.18, 0, 1, 1.4, 1));
      tail(4, 1.5, BODY); brows("#6A3A1A", 0.14, 0.45); break;
    }
  }
  // the squad's flight goggles, pushed up on the forehead: every Featherbolt wears a pair
  {
    const gr = d.id === "titan" ? 1.13 : d.id === "boomba" ? 1.03 : 1.0, ax = V(-0.3, 1, 0).normalize();
    p.push(face(tor(0.9 * gr, 0.06, "#4A3428", 0, 0, 0, 0, 0, 0, Math.PI * 2, 28).scale(1, 1, 2.2), ax, ax.clone().multiplyScalar(0.45 * gr)));
    for (const z of [0.34, -0.34]) {
      const dir = V(0.7, 0.6, z).normalize(), at = dir.clone().multiplyScalar(0.99 * gr);
      p.push(face(tor(0.21, 0.06, "#D8A040", 0, 0, 0, 0, 0, 0, Math.PI * 2, 14), dir, at), face(sph(0.2, "#7AE0FF", 0, 0, 0, 1, 1, 0.38, 10), dir, at), face(sph(0.06, "#FFFFFF", 0.07, 0.07, 0.06, 1, 1, 0.5, 5), dir, at));
    }
    p.push(face(box(0.14, 0.06, 0.06, "#D8A040"), V(0.75, 0.65, 0).normalize(), V(0.75, 0.65, 0).normalize().multiplyScalar(1.0 * gr)));
  }
  eyeAt = eyeAt.map((e) => e.clone());
  const wing = merge([sph(0.5, ACC === BELLY ? BODY : shade(BODY, -0.12), 0.05, 0, 0.22, 0.95, 0.24, 0.62, 12), sph(0.32, shade(BODY, 0.1), -0.05, 0.03, 0.12, 0.9, 0.22, 0.55, 8)]);
  const g: BirdGeo = { body: merge(p), eye: eyeGeo(rim), wing, eyeAt, wingAt: [V(-0.06, 0.08, 0.84), V(-0.06, 0.08, -0.84)] };
  birdCache.set(d.id, g);
  return g;
}
export function shade(hex: string, k: number) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return `#${c.getHexString()}`; }

/** one bird: body, two eyes (that blink), two wings (that flap) */
export class BirdRig {
  readonly root = new THREE.Group(); private body: THREE.Mesh; private eyes: THREE.Group[] = []; private wings: THREE.Mesh[] = [];
  readonly def: BirdDef; blink = 0; private bt = Math.random() * 3;
  constructor(def: BirdDef, m: Mats) {
    this.def = def;
    const g = birdGeo(def);
    this.body = new THREE.Mesh(g.body, m.toon); this.body.castShadow = true; this.root.add(this.body);
    g.eyeAt.forEach((p, i) => { const e = new THREE.Group(); e.position.copy(p); const dir = V(0.62, 0.3, i === 0 ? 0.5 : -0.5).normalize(); e.quaternion.setFromUnitVectors(V(0, 0, 1), dir); const mesh = new THREE.Mesh(g.eye, m.gloss); e.add(mesh); this.root.add(e); this.eyes.push(e); });
    g.wingAt.forEach((p, i) => { const w = new THREE.Mesh(g.wing, m.toon); w.position.copy(p); if (i === 1) w.scale.z = -1; this.root.add(w); this.wings.push(w); });
    this.root.scale.setScalar(def.r);
  }
  /** flap 0..1 (wings up/down), squash (>1 stretches along x), the time for blinking */
  pose(t: number, flap: number, open: number, squash = 1, size = 1) {
    this.bt -= 0.016; if (this.bt < 0) { this.blink = 1; this.bt = 2 + Math.random() * 3; }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - 0.12);
    const lid = Math.max(0.08, (1 - Math.sin(this.blink * Math.PI)) * open);
    for (const e of this.eyes) e.scale.set(1, lid, 1);
    const a = 0.25 + Math.sin(flap * Math.PI * 2) * 0.75;
    this.wings[0].rotation.x = -a; this.wings[1].rotation.x = a;
    const s = this.def.r * size; this.root.scale.set(s * squash, s / Math.sqrt(squash), s / Math.sqrt(squash));
    void t;
  }
  dispose() { /* geometry is cached and shared */ }
}

// ---------------------------------------------------------------- Snatchers (unit radius, facing +x)
interface FoeGeo { body: G; head: G; eyes: G; eyeY: number }
const foeCache = new Map<string, FoeGeo>();
function foeGeo(f: FoeDef): FoeGeo {
  const hit = foeCache.get(f.id); if (hit) return hit;
  const FUR = f.fur, BELLY = f.belly, GEAR = f.gear, MASK = "#3A2A2E";
  const b: G[] = [], h: G[] = [], big = f.id === "brute" || f.id === "chief" ? 1.12 : 1;
  // body: a long weasel body, pale belly, little arms, dark feet and a bushy tail with a dark tip
  b.push(sph(0.62, FUR, 0, -0.36, 0, 0.86 * big, 1.04, 0.8 * big, 16));
  b.push(sph(0.5, BELLY, 0.24, -0.4, 0, 0.58, 0.86, 0.72, 12));
  for (const z of [0.36, -0.36]) b.push(cap(0.1, 0.26, FUR, 0.22, -0.32, z * big, 0, 0, 0.9), sph(0.11, shade(FUR, -0.15), 0.42, -0.42, z * big, 1, 1, 1, 8));
  for (const z of [0.2, -0.2]) b.push(sph(0.18, "#2A2024", 0.08, -0.94, z, 1.5, 0.55, 1, 8));
  const tail = [[-0.5, -0.66, 0.2], [-0.78, -0.5, 0.21], [-0.98, -0.22, 0.2], [-1.06, 0.1, 0.17], [-1.04, 0.38, 0.14]];
  tail.forEach(([x, y, r], i) => b.push(sph(r, i === tail.length - 1 ? "#3A2A2A" : FUR, x, y, -0.05, 1, 1, 1, 10)));
  // gear on the body
  if (f.id === "gunner") b.push(tor(0.5, 0.05, "#6A4A2A", 0.05, -0.32, 0, 0, Math.PI / 2, 0.7, Math.PI * 2, 18), ...[0, 1, 2, 3].map((i) => cyl(0.04, 0.04, 0.14, "#E8C04A", 0.42 - i * 0.12, -0.05 - i * 0.12, 0.24, 0, 0, 0.7, 6)));
  if (f.id === "chief") b.push(sph(0.7, "#C83A3A", -0.3, -0.25, 0, 0.35, 1.1, 0.95, 12), tor(0.22, 0.05, "#FFC83A", 0.15, 0.02, 0, Math.PI / 2, 0, 0));
  if (f.id === "pilot") b.push(tor(0.3, 0.09, WHITE, 0.05, 0.02, 0, Math.PI / 2, 0, 0), cap(0.08, 0.5, WHITE, -0.3, -0.05, 0.2, 0, 0, 1.2));
  if (f.id === "brute") b.push(sph(0.24, "#7A7A8A", 0.0, -0.05, 0.5, 1, 0.7, 0.6, 8), sph(0.24, "#7A7A8A", 0.0, -0.05, -0.5, 1, 0.7, 0.6, 8));
  // head (centre 0.05, 0.42): fur, pale muzzle, nose, bandit mask, ears, teeth, whiskers
  const H = V(0.05, 0.42, 0);
  h.push(sph(0.52, FUR, H.x, H.y, H.z, 1.04, 0.96, 0.98, 16));
  h.push(sph(0.3, BELLY, H.x + 0.4, H.y - 0.12, 0, 1.15, 0.72, 0.86, 12));
  h.push(sph(0.09, "#1A1416", H.x + 0.73, H.y - 0.05, 0, 1.2, 0.9, 1, 8));
  h.push(sph(0.536, MASK, H.x + 0.02, H.y + 0.07, 0, 1.0, 0.3, 1.02, 16));
  for (const z of [0.3, -0.3]) h.push(sph(0.17, FUR, H.x - 0.12, H.y + 0.44, z, 1, 1, 0.45, 10), sph(0.1, "#E8A0A0", H.x - 0.09, H.y + 0.44, z * 1.03, 1, 1, 0.4, 8));
  h.push(box(0.06, 0.09, 0.05, WHITE, H.x + 0.62, H.y - 0.28, 0.05), box(0.06, 0.09, 0.05, WHITE, H.x + 0.62, H.y - 0.28, -0.05));
  for (const z of [1, -1]) for (let k = 0; k < 2; k++) h.push(cyl(0.008, 0.008, 0.42, "#2A2024", H.x + 0.55, H.y - 0.12 + k * 0.06, z * 0.22, 0.2 * z, 0, Math.PI / 2 + (k - 0.5) * 0.3, 4));
  // sly brows over the eyes
  for (const z of [0.21, -0.21]) h.push(face(box(0.24, 0.06, 0.06, "#2A1A1A"), V(0.7, 0.2, z * 2).normalize(), V(H.x + 0.36, H.y + 0.24, z * 1.25), z > 0 ? 0.42 : -0.42));
  // what they wear on their heads
  switch (f.id) {
    case "grunt": h.push(sph(0.52, GEAR, H.x - 0.02, H.y + 0.16, 0, 1.0, 0.62, 1.0, 14), cyl(0.3, 0.3, 0.05, GEAR, H.x + 0.36, H.y + 0.24, 0, 0, 0, 0.25, 12)); break;
    case "scout": h.push(tor(0.5, 0.04, "#4A3A2A", H.x, H.y + 0.3, 0, Math.PI / 2 + 0.2, 0, 0, Math.PI * 2, 18)); for (const z of [0.17, -0.17]) h.push(face(tor(0.1, 0.035, "#8A6A3A", 0, 0, 0), V(1, 0.5, 0).normalize(), V(H.x + 0.36, H.y + 0.36, z)), face(sph(0.09, GEAR, 0, 0, 0, 1, 1, 0.4, 8), V(1, 0.5, 0).normalize(), V(H.x + 0.37, H.y + 0.36, z))); h.push(tor(0.36, 0.07, "#E85A3A", H.x + 0.02, H.y - 0.42, 0, Math.PI / 2, 0, 0)); break;
    case "brute": h.push(sph(0.56, GEAR, H.x - 0.02, H.y + 0.14, 0, 1.02, 0.7, 1.02, 14), cyl(0.57, 0.57, 0.07, shade(GEAR, -0.15), H.x - 0.02, H.y + 0.08, 0, 0, 0, 0, 16)); for (const z of [0.42, -0.42]) h.push(face(cone(0.1, 0.42, "#F2EAD8", 0, 0, 0, Math.PI / 2, 0, 0, 8), V(0.2, 0.8, z * 1.6).normalize(), V(H.x, H.y + 0.42, z))); break;
    case "captain": h.push(cyl(0.62, 0.62, 0.06, GEAR, H.x - 0.02, H.y + 0.42, 0, 0, 0, 0, 3), cyl(0.36, 0.4, 0.3, GEAR, H.x - 0.02, H.y + 0.56, 0, 0, 0, 0, 12), tor(0.4, 0.03, "#FFC83A", H.x - 0.02, H.y + 0.45, 0, Math.PI / 2, 0, 0, Math.PI * 2, 18), sph(0.08, WHITE, H.x + 0.28, H.y + 0.6, 0.1)); h.push(face(sph(0.11, INK, 0, 0, 0, 1, 1, 0.3, 8), V(0.7, 0.2, -0.45).normalize(), V(H.x + 0.38, H.y + 0.1, -0.24))); break;
    case "gunner": h.push(sph(0.55, GEAR, H.x - 0.02, H.y + 0.15, 0, 1.03, 0.66, 1.03, 14), cyl(0.6, 0.6, 0.05, shade(GEAR, -0.1), H.x - 0.02, H.y + 0.1, 0, 0, 0, 0, 16)); break;
    case "pilot": h.push(sph(0.54, GEAR, H.x - 0.02, H.y + 0.13, 0, 1.03, 0.72, 1.03, 14)); for (const z of [0.4, -0.4]) h.push(sph(0.16, GEAR, H.x - 0.05, H.y - 0.12, z, 0.8, 1.3, 0.5, 8)); for (const z of [0.17, -0.17]) h.push(face(tor(0.1, 0.04, "#C8A85A", 0, 0, 0), V(0.6, 0.8, 0).normalize(), V(H.x + 0.26, H.y + 0.46, z)), face(sph(0.09, "#8AE8FF", 0, 0, 0, 1, 1, 0.4, 8), V(0.6, 0.8, 0).normalize(), V(H.x + 0.27, H.y + 0.46, z))); break;
    case "chief": h.push(cyl(0.36, 0.4, 0.26, GEAR, H.x - 0.03, H.y + 0.5, 0, 0, 0, 0, 14)); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; h.push(cone(0.08, 0.24, GEAR, H.x - 0.03 + Math.cos(a) * 0.34, H.y + 0.72, Math.sin(a) * 0.34, 0, 0, 0, 6), sph(0.05, i % 2 ? "#E83A5A" : "#3AC8FF", H.x - 0.03 + Math.cos(a) * 0.38, H.y + 0.5, Math.sin(a) * 0.38, 1, 1, 1, 6)); } break;
  }
  // eyes: half-lidded and sly
  const e: G[] = [];
  for (const z of [0.21, -0.21]) {
    const d = V(0.72, 0.15, z * 2).normalize(), p = V(H.x + 0.38, H.y + 0.09, z * 1.2);
    e.push(face(sph(0.12, WHITE, 0, 0, 0, 1.05, 0.8, 0.5, 10), d, p), face(sph(0.065, "#2A1A0A", 0.03, -0.01, 0.05, 1, 1, 0.5, 8), d, p), face(sph(0.022, WHITE, 0.05, 0.03, 0.08, 1, 1, 1, 5), d, p));
  }
  const g: FoeGeo = { body: merge(b), head: merge(h), eyes: merge(e), eyeY: H.y + 0.09 };
  foeCache.set(f.id, g); return g;
}
/** one Snatcher: body, head (bobs, looks, laughs) and eyes (blink, squeeze shut when hurt) */
export class FoeRig {
  readonly root = new THREE.Group(); readonly inner = new THREE.Group(); private head: THREE.Group; private eyes: THREE.Group;
  readonly def: FoeDef; private bt = Math.random() * 4; private blink = 0;
  constructor(def: FoeDef, m: Mats) {
    this.def = def; const g = foeGeo(def);
    const body = new THREE.Mesh(g.body, m.toon); body.castShadow = true; this.inner.add(body);
    this.head = new THREE.Group(); this.head.position.set(0.05, 0.2, 0);
    const hm = new THREE.Mesh(g.head, m.toon); hm.position.set(-0.05, -0.2, 0); hm.castShadow = true; this.head.add(hm);
    this.eyes = new THREE.Group(); this.eyes.position.set(0, g.eyeY - 0.2, 0);
    const em = new THREE.Mesh(g.eyes, m.gloss); em.position.set(-0.05, -g.eyeY, 0); this.eyes.add(em); this.head.add(this.eyes);
    this.inner.add(this.head);
    // face the nest (−x) and turn three-quarters toward the camera
    this.inner.rotation.y = Math.PI + 0.62;
    this.root.add(this.inner); this.root.scale.setScalar(def.r);
  }
  /** t: time; hurt 0..1; laugh 0..1; look −1..1; squash; tilt (radians, from the physics spin) */
  pose(t: number, hurt: number, laugh: number, look: number, squash: number, tilt: number, ph: number) {
    this.bt -= 0.016; if (this.bt < 0) { this.blink = 1; this.bt = 2.5 + Math.random() * 4; }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - 0.1);
    const lid = hurt > 0.05 ? 0.12 : Math.max(0.1, 1 - Math.sin(this.blink * Math.PI));
    this.eyes.scale.set(1, lid, 1);
    const breathe = Math.sin(t * 2.2 + ph) * 0.035;
    this.head.rotation.z = Math.sin(t * 1.3 + ph) * 0.06 + laugh * Math.sin(t * 22) * 0.12 + laugh * 0.25;
    this.head.rotation.y = look * 0.5;
    this.head.position.y = 0.2 + breathe * 1.5 + laugh * Math.abs(Math.sin(t * 22)) * 0.06;
    this.inner.scale.set(1 + (1 - squash) * 0.6 - breathe * 0.4, squash + breathe, 1 + (1 - squash) * 0.6);
    this.inner.rotation.z = tilt;
  }
}

// ---------------------------------------------------------------- launchers (the pouch is at 0, 2, 0)
export const POUCH_Y = 2.0;
export class GunRig {
  readonly root = new THREE.Group(); readonly def: GunDef; private bands: THREE.Mesh[] = []; private tips: THREE.Vector3[] = []; private pouch: THREE.Mesh;
  private turret: THREE.Group | null = null; private spin: THREE.Group | null = null; readonly kind: "fork" | "bow" | "barrel";
  constructor(def: GunDef, m: Mats) {
    this.def = def;
    this.kind = def.id === "crossbow" || def.id === "ballista" ? "bow" : def.id === "bamboo" || def.id === "fan" || def.id === "gatling" ? "barrel" : "fork";
    const W = def.col, D = shade(def.col, -0.18), base: G[] = [];
    // a rocky nest mound with straw
    base.push(sph(1.3, "#8A7A6A", -0.1, -0.5, 0, 1.4, 0.7, 1.1, 12), sph(0.9, "#C8A85A", -0.2, 0.05, 0, 1.3, 0.25, 1.0, 12));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; base.push(cyl(0.03, 0.03, 0.9, i % 2 ? "#D8B86A" : "#B8984A", -0.2 + Math.cos(a) * 0.9, 0.12, Math.sin(a) * 0.7, 0, a, Math.PI / 2 - 0.15, 4)); }
    if (this.kind === "fork") {
      base.push(cyl(0.2, 0.15, 1.5, W, 0, 0.75, 0, 0, 0, 0, 10));
      for (const z of [0.42, -0.42]) base.push(cyl(0.13, 0.1, 1.2, W, 0, 1.75, z * 0.55, z > 0 ? -0.55 : 0.55, 0, 0, 8), sph(0.13, D, 0, 2.28, z, 1, 1, 1, 8));
      base.push(tor(0.17, 0.05, D, 0, 1.45, 0, Math.PI / 2, 0, 0)); // a binding
      if (def.id === "rocket") for (const z of [0.5, -0.5]) base.push(cyl(0.1, 0.1, 0.6, "#E8E8F0", -0.15, 1.9, z, 0, 0, 0, 8), cone(0.1, 0.25, "#E8503A", -0.15, 2.32, z, 0, 0, 0, 8), cone(0.16, 0.2, "#E8503A", -0.15, 1.6, z, 0, 0, 0, 3));
      if (def.id === "storm") for (const z of [0.42, -0.42]) for (let k = 0; k < 3; k++) base.push(tor(0.15, 0.03, "#C8D8FF", 0, 1.55 + k * 0.18, z * 0.4, Math.PI / 2, 0, 0, Math.PI * 2, 12));
      if (def.id === "comet") base.push(sph(0.2, "#FFB03A", 0, 1.45, 0.16, 1, 1, 0.5, 10), cone(0.14, 0.36, "#FF5A1A", 0, 1.75, 0.16, 0, 0, 0, 8));
      if (def.id === "twin") for (const z of [0.42, -0.42]) base.push(sph(0.1, "#FFE0A8", 0, 2.14, z, 1, 1, 1, 6));
      this.tips = def.id === "twin" ? [V(0, 2.28, 0.42), V(0, 2.28, -0.42), V(0, 2.12, 0.42), V(0, 2.12, -0.42)] : [V(0, 2.28, 0.42), V(0, 2.28, -0.42)];
    } else {
      base.push(cyl(0.22, 0.32, 1.2, D, 0, 0.6, 0, 0, 0, 0, 10), box(0.9, 0.18, 0.9, W, 0, 1.25, 0));
      if (def.id === "ballista" || def.id === "gatling") for (const z of [0.45, -0.45]) base.push(box(0.12, 0.8, 0.12, D, 0, 1.6, z));
    }
    const baseMesh = new THREE.Mesh(merge(base), m.toon); baseMesh.castShadow = true; this.root.add(baseMesh);
    if (this.kind !== "fork") {
      this.turret = new THREE.Group(); this.turret.position.set(0, POUCH_Y, 0); this.root.add(this.turret);
      const t: G[] = [];
      if (this.kind === "bow") {
        // a bow across the shot, its string meets at the bird (the bow faces +x; the turret turns it)
        const big = def.id === "ballista" ? 1.25 : 1;
        t.push(box(1.6 * big, 0.16, 0.22, W, -0.5, 0, 0));
        for (const z of [1, -1]) t.push(rod(V(0.12, 0, 0), V(0.04, 0, 0.5 * z * big), 0.07, D), rod(V(0.04, 0, 0.5 * z * big), V(0.2, 0, 0.95 * z * big), 0.06, D), sph(0.08, W, 0.2, 0, 0.95 * z * big, 1, 1, 1, 6));
        if (def.id === "ballista") t.push(sph(0.18, "#E8D8FF", 0.3, 0.2, 0, 1, 1, 1, 8), box(0.3, 0.3, 0.3, "#FFC83A", -1.2, 0, 0));
        this.tips = [V(0.2, 0, 0.95 * big), V(0.2, 0, -0.95 * big)];
      } else {
        const L = 2.1;
        if (def.id === "bamboo") { t.push(cyl(0.34, 0.34, L, W, -L / 2 + 0.3, 0, 0, 0, 0, Math.PI / 2, 12)); for (let i = 0; i < 3; i++) t.push(tor(0.35, 0.05, shade(W, -0.2), -L + 0.6 + i * 0.7, 0, 0, 0, Math.PI / 2, 0)); }
        else if (def.id === "fan") { for (const a of [-0.22, 0, 0.22]) t.push(cyl(a ? 0.17 : 0.3, a ? 0.17 : 0.3, L, a ? D : W, -L / 2 + 0.3, a * 2.4, 0, 0, 0, Math.PI / 2 + a, 10)); }
        else { t.push(cyl(0.12, 0.12, L, D, -L / 2, 0, 0, 0, 0, Math.PI / 2, 8)); }
        t.push(tor(0.36, 0.06, "#FFD23A", 0.3, 0, 0, 0, Math.PI / 2, 0));
        if (def.id === "gatling") {
          this.spin = new THREE.Group(); this.spin.position.set(-L / 2 + 0.3, 0, 0);
          const s: G[] = []; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; s.push(cyl(0.12, 0.12, L, "#4A4A5A", 0, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0, 0, Math.PI / 2, 8)); }
          s.push(cyl(0.3, 0.3, 0.2, W, 0.8, 0, 0, 0, 0, Math.PI / 2, 12));
          this.spin.add(new THREE.Mesh(merge(s), m.metal)); this.turret.add(this.spin);
        }
      }
      const tm = new THREE.Mesh(merge(t), this.kind === "barrel" && def.id === "gatling" ? m.metal : m.toon); tm.castShadow = true; this.turret.add(tm);
    }
    // bands (or the bow string)
    const bandMat = new THREE.MeshStandardMaterial({ color: def.id === "storm" ? 0x8a9aff : this.kind === "bow" ? 0xf2e8d0 : 0x6a3a2a, roughness: 0.6, emissive: def.id === "storm" ? 0x3a4aff : 0x000000, emissiveIntensity: 0.6 });
    for (let i = 0; i < this.tips.length; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(this.kind === "bow" ? 0.025 : 0.06, this.kind === "bow" ? 0.025 : 0.06, 1, 6), bandMat); b.geometry.translate(0, 0.5, 0); this.root.add(b); this.bands.push(b); }
    this.pouch = new THREE.Mesh(merge([sph(0.3, "#5A3A2A", 0, 0, 0, 0.5, 1, 1.2, 10)]), m.toon); this.root.add(this.pouch);
    if (this.kind !== "fork") this.pouch.visible = false;
  }
  private tv = new THREE.Vector3(); private tq = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0); private tw = new THREE.Vector3();
  /** px, py: where the bird sits (local to the launcher); aim: the shot's angle; t for idle motion */
  pose(px: number, py: number, aim: number, t: number, fire: number) {
    this.pouch.position.set(px - 0.1, py, 0);
    if (this.turret) { this.turret.rotation.z = aim; this.turret.position.y = POUCH_Y - fire * 0.12; }
    if (this.spin) this.spin.rotation.x = t * (2 + fire * 30);
    for (let i = 0; i < this.bands.length; i++) {
      const b = this.bands[i];
      let tip = this.tips[i];
      if (this.turret) { tip = this.tw.copy(tip).applyAxisAngle(Z_AXIS, aim).add(this.turret.position); }
      const dx = px - 0.12 - tip.x, dy = py - tip.y, dz = (i % 2 ? -0.12 : 0.12) - tip.z, len = Math.hypot(dx, dy, dz);
      b.position.copy(tip); b.scale.set(1, Math.max(0.01, len), 1);
      this.tv.set(dx / len, dy / len, dz / len); this.tq.setFromUnitVectors(this.up, this.tv); b.quaternion.copy(this.tq);
    }
  }
}

// ---------------------------------------------------------------- props: sky eggs, the crown, balloons, airships, bombs, pickups
export function eggGeo(): G {
  const pts: THREE.Vector2[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * (0.82 + 0.18 * Math.cos(a)) * 0.78, -Math.cos(a))); }
  const g = new THREE.LatheGeometry(pts, 16); const p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color("#E8F6FF"), b = new THREE.Color("#FFD23A"), s = new THREE.Color("#8AD8FF");
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), ang = Math.atan2(p.getZ(i), p.getX(i)); const band = Math.abs(y - 0.08 * Math.sin(ang * 3)) < 0.1; const dot = Math.sin(ang * 5 + y * 9) > 0.86; const col = band ? b : dot ? s : a; c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return merge([g]);
}
export function crownGeo(): G {
  const p: G[] = [cyl(0.42, 0.38, 0.28, "#F2B82A", 0, -0.1, 0, 0, 0, 0, 16), tor(0.4, 0.04, "#FFE07A", 0, -0.22, 0, Math.PI / 2, 0, 0, Math.PI * 2, 20)];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; p.push(cone(0.1, 0.32, "#F2B82A", Math.cos(a) * 0.36, 0.18, Math.sin(a) * 0.36, 0, 0, 0, 6), sph(0.055, "#FFF4C8", Math.cos(a) * 0.36, 0.36, Math.sin(a) * 0.36, 1, 1, 1, 6), sph(0.07, i % 2 ? "#E83A5A" : "#3AA8FF", Math.cos(a) * 0.41, -0.08, Math.sin(a) * 0.41, 1, 1, 0.6, 8)); }
  return merge(p);
}
export function balloonGeo(col: string, stripe: string): G {
  const g = new THREE.SphereGeometry(1, 18, 14); const p = g.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color(col), b = new THREE.Color(stripe);
  for (let i = 0; i < p.count; i++) { const ang = Math.atan2(p.getZ(i), p.getX(i)); const s = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 10) % 2 === 0; const k = 0.85 + 0.15 * (p.getY(i) + 1) / 2; const cc = s ? a : b; c[i * 3] = cc.r * k; c[i * 3 + 1] = cc.g * k; c[i * 3 + 2] = cc.b * k; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.scale(0.95, 1.08, 0.95);
  return merge([g, cyl(0.25, 0.32, 0.18, "#8A5A3A", 0, -1.1, 0, 0, 0, 0, 10)]);
}
export function gondolaGeo(metal: boolean): { hull: G; ropes: G; prop: G } {
  const hullCol = metal ? "#7A8090" : "#A8743A", trim = metal ? "#C83A3A" : "#6A3A1A";
  const hull: G[] = [box(2, 0.36, 1.0, hullCol, 0, 0, 0), box(2.1, 0.08, 1.06, trim, 0, 0.18, 0), sph(0.5, hullCol, 1.0, 0, 0, 0.5, 0.36, 1.0, 10), sph(0.5, hullCol, -1.0, 0, 0, 0.5, 0.36, 1.0, 10), cyl(0.04, 0.04, 0.9, "#5A3A2A", -0.9, 0.55, 0.3, 0, 0, 0, 6), box(0.4, 0.24, 0.02, "#E83A3A", -0.68, 0.86, 0.3)];
  const ropes: G[] = []; for (const [x, z] of [[0.8, 0.4], [-0.8, 0.4], [0.8, -0.4], [-0.8, -0.4]]) ropes.push(rod(V(x, 0.18, z), V(x * 0.28, 0.95, z * 0.5), 0.02, "#3A2A1A", 4));
  const prop: G[] = [box(0.06, 0.9, 0.12, "#5A5A6A", 0, 0, 0), sph(0.08, "#FFC83A", 0, 0, 0, 1, 1, 1, 6)];
  return { hull: merge(hull), ropes: merge(ropes), prop: merge(prop) };
}
export function coinBalloonGeo(heart: boolean): G {
  if (heart) return merge([sph(0.36, "#FF4A6A", -0.18, 0.12, 0, 1, 1, 0.8, 12), sph(0.36, "#FF4A6A", 0.18, 0.12, 0, 1, 1, 0.8, 12), cone(0.5, 0.62, "#FF4A6A", 0, -0.28, 0, Math.PI, 0, 0, 14), sph(0.1, "#FFFFFF", -0.25, 0.28, 0.24, 1, 1, 0.5, 6), cyl(0.012, 0.012, 1.2, "#FFFFFF", 0, -1.1, 0, 0, 0, 0, 4)]);
  return merge([sph(1, "#FFC83A", 0, 0, 0, 0.42, 0.48, 0.42, 14), cyl(0.24, 0.24, 0.05, "#FFE07A", 0, 0, 0.4, Math.PI / 2, 0, 0, 16), box(0.07, 0.24, 0.02, "#C88A1A", 0, 0, 0.44), cyl(0.012, 0.012, 1.1, "#FFFFFF", 0, -1.0, 0, 0, 0, 0, 4)]);
}
export function bombGeo(b: BombDef): G {
  const p: G[] = [];
  switch (b.id) {
    case "egg": p.push(sph(1, b.col, 0, 0, 0, 0.82, 1, 0.82, 14), cyl(0.08, 0.08, 0.4, "#5A4A3A", 0, 1.1, 0)); break;
    case "pepper": p.push(sph(1, b.col, 0, -0.1, 0, 0.75, 1.1, 0.75, 12), cyl(0.1, 0.16, 0.4, "#3AA83A", 0, 1.05, 0, 0, 0, 0.4)); break;
    case "frost": p.push(sph(1, b.col, 0, 0, 0, 1, 1, 1, 12)); for (let i = 0; i < 6; i++) p.push(cone(0.18, 0.6, "#FFFFFF", Math.cos(i) * 0.9, Math.sin(i * 1.7) * 0.9, Math.sin(i) * 0.9, i, i * 2, 0, 5)); break;
    case "thunder": p.push(sph(1, b.col, 0, 0, 0, 0.85, 1, 0.85, 14), box(0.2, 1.2, 0.1, b.glow, 0.1, 0, 0.82, 0, 0, 0.5)); break;
    case "cluster": p.push(sph(1, b.col, 0, -0.1, 0, 0.9, 0.9, 0.9, 12), sph(1, "#6A4A2A", 0, 0.45, 0, 0.95, 0.5, 0.95, 12), cyl(0.06, 0.06, 0.3, "#5A3A1A", 0, 1.0, 0)); break;
    case "gust": p.push(sph(1, b.col, 0, 0, 0, 1, 1, 1, 12), tor(0.8, 0.12, "#FFFFFF", 0, 0, 0, 0.5, 0, 0.3), tor(0.6, 0.1, "#FFFFFF", 0, 0, 0, -0.6, 0.5, 0)); break;
    case "melon": { const g = new THREE.SphereGeometry(1, 16, 12); const q = g.attributes.position, c = new Float32Array(q.count * 3), a = new THREE.Color("#2A8A3A"), d = new THREE.Color("#6AD85A"); for (let i = 0; i < q.count; i++) { const ang = Math.atan2(q.getZ(i), q.getX(i)); const cc = Math.sin(ang * 8) > 0.2 ? a : d; c[i * 3] = cc.r; c[i * 3 + 1] = cc.g; c[i * 3 + 2] = cc.b; } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.scale(1, 0.92, 1); p.push(g, cyl(0.06, 0.08, 0.3, "#6A4A2A", 0, 0.98, 0)); break; }
    case "star": { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 1.05; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }); g.translate(0, 0, -0.25); p.push(tint(g, b.col)); break; }
  }
  return merge(p);
}
export const shellGeo = () => merge([sph(0.22, "#2A2A34", 0, 0, 0, 1, 1, 1, 10), cyl(0.04, 0.04, 0.16, "#8A6A3A", 0, 0.24, 0, 0, 0, 0, 5)]);
export const seedGeo = () => merge([sph(0.16, "#C8A05A", 0, 0, 0, 1.3, 0.9, 0.9, 8)]);
export const coinGeo = () => merge([cyl(0.3, 0.3, 0.08, "#F2B82A", 0, 0, 0, Math.PI / 2, 0, 0, 14), cyl(0.22, 0.22, 0.1, "#FFE07A", 0, 0, 0, Math.PI / 2, 0, 0, 14)]);

// ---------------------------------------------------------------- boss machines (built about the hull's centre, w × h)
export class BossRig {
  readonly root = new THREE.Group(); private wheels: THREE.Object3D[] = []; private props: THREE.Object3D[] = []; private legs: THREE.Object3D[] = []; private arms: THREE.Object3D[] = [];
  readonly weak: THREE.Mesh; readonly def: BossDef; private weakMat: THREE.MeshStandardMaterial; readonly pilot: FoeRig;
  constructor(def: BossDef, m: Mats, pilotDef: FoeDef) {
    this.def = def;
    const { w, h, col, trim } = def, p: G[] = [], hw = w / 2, hh = h / 2, D = shade(col, -0.16);
    // the hull
    p.push(box(w * 0.92, h * 0.62, 2.0, col, 0, -h * 0.05, 0), box(w * 0.96, 0.14, 2.06, trim, 0, h * 0.26, 0), box(w * 0.96, 0.14, 2.06, trim, 0, -h * 0.36, 0));
    for (let i = 0; i < 6; i++) p.push(sph(0.07, "#E8E8F0", -hw * 0.8 + (i * hw * 1.6) / 5, h * 0.18, 1.02, 1, 1, 0.5, 6), sph(0.07, "#E8E8F0", -hw * 0.8 + (i * hw * 1.6) / 5, -h * 0.28, 1.02, 1, 1, 0.5, 6));
    // the cockpit dome (the pilot sits in it) and a cannon facing the nest
    p.push(cyl(0.7, 0.75, 0.3, D, -w * 0.18, h * 0.32, 0, 0, 0, 0, 14));
    p.push(cyl(0.22, 0.26, 1.4, "#3A3A44", -hw - 0.3, h * 0.05, 0.3, 0, 0, Math.PI / 2 + 0.2, 10), tor(0.27, 0.06, trim, -hw - 0.95, h * 0.18, 0.3, 0, Math.PI / 2, 0.2));
    // the land's own touches
    switch (def.id) {
      case "digger": p.push(cone(0.75, 1.6, "#C8C8D0", -hw - 0.6, -h * 0.2, 0, 0, 0, Math.PI / 2, 10)); for (let i = 0; i < 4; i++) p.push(tor(0.6 - i * 0.12, 0.05, "#8A8A9A", -hw - 0.2 - i * 0.35, -h * 0.2, 0, 0, Math.PI / 2, 0)); break;
      case "dune": for (let i = 0; i < 3; i++) p.push(box(0.5, 0.6, 2.2, trim, -hw * 0.6 + i * hw * 0.6, h * 0.45, 0)); break;
      case "totem": for (let i = 0; i < 3; i++) p.push(box(w * 0.5, 0.7, 1.4, i % 2 ? trim : D, w * 0.15, h * 0.42 + i * 0.7, 0), sph(0.12, "#FFFFFF", w * 0.05, h * 0.48 + i * 0.7, 0.72, 1, 1, 0.5, 6), sph(0.12, "#FFFFFF", w * 0.28, h * 0.48 + i * 0.7, 0.72, 1, 1, 0.5, 6)); break;
      case "yeti": p.push(sph(1.1, "#F4F8FF", 0, h * 0.12, 0, w * 0.5, h * 0.4, 1.1, 12)); for (const z of [0.7, -0.7]) p.push(cone(0.25, 0.6, "#C8D8EA", w * 0.2, h * 0.5, z, 0, 0, -0.3, 8)); break;
      case "kraken": for (let i = 0; i < 5; i++) p.push(cap(0.15, 1.0, col, -hw * 0.7 + i * hw * 0.35, -h * 0.55, 0.6, 0, 0, 0.3 * (i - 2))); p.push(sph(0.35, "#FFE07A", hw * 0.5, h * 0.1, 1.0, 1, 1, 0.4, 10)); break;
      case "magma": p.push(cyl(0.4, 0.5, 1.4, "#3A2A2A", hw * 0.4, h * 0.6, 0, 0, 0, 0, 10), cyl(0.5, 0.5, 0.15, trim, hw * 0.4, h * 0.6 + 0.7, 0, 0, 0, 0, 10)); break;
      case "scarecrow": p.push(cone(1.1, 1.2, "#C8902A", 0, h * 0.62, 0, 0, 0, 0, 12), cyl(1.4, 1.4, 0.08, "#A8702A", 0, h * 0.34, 0, 0, 0, 0, 14)); for (let i = 0; i < 8; i++) p.push(cyl(0.02, 0.02, 0.6, "#FFD27A", -hw + i * w / 7, -h * 0.5, 0.9, 0, 0, 0.3 - i * 0.08, 4)); break;
      case "croc": p.push(box(1.6, 0.4, 1.6, col, -hw - 0.6, -h * 0.25, 0), box(1.6, 0.3, 1.5, D, -hw - 0.6, h * 0.05, 0, 0, 0, 0.3)); for (let i = 0; i < 5; i++) p.push(cone(0.08, 0.2, "#FFFFFF", -hw - 1.2 + i * 0.3, -h * 0.05, 0.6, Math.PI, 0, 0, 5)); break;
      case "dragon": p.push(sph(0.9, col, -hw - 0.4, h * 0.25, 0, 1.2, 0.9, 0.9, 12), cone(0.25, 0.6, trim, -hw - 0.2, h * 0.75, 0.4, 0, 0, 0.5, 6), cone(0.25, 0.6, trim, -hw - 0.2, h * 0.75, -0.4, 0, 0, 0.5, 6)); for (let i = 0; i < 4; i++) p.push(box(0.6, 0.5 - i * 0.08, 1.4, i % 2 ? trim : col, hw + 0.4 + i * 0.6, -0.1 * i, 0)); break;
      case "golem": for (let i = 0; i < 5; i++) p.push(cone(0.25, 1.0 + (i % 2) * 0.5, trim, -hw * 0.6 + i * hw * 0.3, h * 0.45, 0, 0, 0, (i - 2) * 0.2, 5)); break;
      case "zeppelin": p.push(sph(1, col, 0, h * 0.65, 0, w * 0.62, h * 0.42, 1.3, 16), cone(0.5, 0.8, trim, hw * 1.15, h * 0.65, 0, 0, 0, -Math.PI / 2, 4)); break;
      case "general": p.push(box(w * 0.5, 0.6, 1.6, trim, w * 0.1, h * 0.48, 0)); for (let i = 0; i < 4; i++) p.push(cyl(0.12, 0.12, 0.05, i % 2 ? "#FFC83A" : "#C83A3A", -hw * 0.2 + i * 0.32, h * 0.08, 1.03, Math.PI / 2, 0, 0, 10)); p.push(box(0.12, 1.4, 0.06, "#5A5A6A", hw * 0.6, h * 0.95, 0), box(0.8, 0.5, 0.03, "#C83A3A", hw * 0.6 + 0.4, h * 1.3, 0)); break;
    }
    const hull = new THREE.Mesh(merge(p), m.toon); hull.castShadow = true; this.root.add(hull);
    // how it moves
    if (def.move === "walk") {
      const isLegs = def.id === "yeti" || def.id === "scarecrow" || def.id === "golem" || def.id === "general" || def.id === "totem";
      if (isLegs) for (const x of [-hw * 0.55, hw * 0.55]) { const leg = new THREE.Group(); leg.position.set(x, -hh * 0.38, 0); leg.add(new THREE.Mesh(merge([box(0.5, hh * 0.9, 0.7, D, 0, -hh * 0.42, 0), box(0.9, 0.25, 1.0, trim, 0.1, -hh * 0.85, 0)]), m.toon)); this.root.add(leg); this.legs.push(leg); }
      else for (let i = 0; i < 3; i++) { const wh = new THREE.Group(); wh.position.set(-hw * 0.6 + i * hw * 0.6, -hh + 0.42, 0.9); wh.add(new THREE.Mesh(merge([cyl(0.42, 0.42, 0.3, "#2A2A30", 0, 0, 0, Math.PI / 2, 0, 0, 14), cyl(0.2, 0.2, 0.34, trim, 0, 0, 0, Math.PI / 2, 0, 0, 10), box(0.08, 0.6, 0.36, "#5A5A6A", 0, 0, 0)]), m.toon)); this.root.add(wh); this.wheels.push(wh); }
    } else if (def.move === "hover") {
      for (const x of [-hw * 0.6, hw * 0.6]) { const pr = new THREE.Group(); pr.position.set(x, hh + 0.3, 0); pr.add(new THREE.Mesh(merge([cyl(0.05, 0.05, 0.4, "#3A3A44", 0, -0.2, 0), box(1.6, 0.05, 0.18, "#5A5A6A", 0, 0, 0)]), m.metal)); this.root.add(pr); this.props.push(pr); }
    } else {
      const wave = new THREE.Group(); wave.add(new THREE.Mesh(merge([tor(hw * 0.9, 0.08, "#FFFFFF", 0, -hh * 0.4, 0, Math.PI / 2, 0, 0, Math.PI * 2, 24)]), m.toon)); this.root.add(wave); this.props.push(wave);
    }
    // a grabbing arm
    const arm = new THREE.Group(); arm.position.set(hw * 0.2, -h * 0.05, 1.05); arm.add(new THREE.Mesh(merge([cyl(0.12, 0.12, 1.2, "#5A5A6A", 0, -0.6, 0, 0, 0, 0, 8), sph(0.25, trim, 0, -1.25, 0, 1, 1, 1, 8)]), m.metal)); this.root.add(arm); this.arms.push(arm);
    // the glowing weak spot (where the physics puts it), with the pilot behind the glass
    this.weakMat = new THREE.MeshStandardMaterial({ color: 0xbff6ff, emissive: new THREE.Color(trim), emissiveIntensity: 0.9, transparent: true, opacity: 0.55, roughness: 0.1 });
    this.weak = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), this.weakMat); this.weak.position.set(-w / 2 + 0.35, h / 2 - 0.1, 0); this.root.add(this.weak);
    this.pilot = new FoeRig(pilotDef, m); this.pilot.root.position.copy(this.weak.position).add(V(0, -0.15, 0)); this.pilot.root.scale.setScalar(0.42); this.root.add(this.pilot.root);
  }
  pose(t: number, speed: number, hurt: number, rage: number) {
    for (const w of this.wheels) w.rotation.z -= speed * 0.05;
    for (const p of this.props) p.rotation.y = t * 18;
    this.legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 5 + i * Math.PI) * 0.25 * Math.min(1, Math.abs(speed) + 0.2); });
    for (const a of this.arms) a.rotation.z = Math.sin(t * 2.2) * 0.5 + rage * Math.sin(t * 12) * 0.3;
    this.weakMat.emissiveIntensity = 0.7 + Math.sin(t * 6) * 0.35 + hurt * 2;
    this.weak.scale.setScalar(1 + Math.sin(t * 6) * 0.05 + hurt * 0.25);
    this.pilot.pose(t, hurt, rage, 0, 1, 0, 0);
  }
  dispose() { this.weakMat.dispose(); this.weak.geometry.dispose(); }
}

// ---------------------------------------------------------------- the fort blocks
const BLOCK_VS_HEAD = `attribute vec4 aFx; varying vec4 vFx; varying vec3 vBoxP; varying vec3 vBoxN; varying vec3 vBoxS;`;
const BLOCK_VS_MAIN = `vFx = aFx; vec3 bsc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBoxS = bsc; vBoxP = position * bsc; vBoxN = normal;`;
const BLOCK_FS_HEAD = `varying vec4 vFx; varying vec3 vBoxP; varying vec3 vBoxN; varying vec3 vBoxS; uniform float uCrackLight;
vec2 bh2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float crackEdge(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + bh2(i + g) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1); }
vec2 boxUV() { vec3 n = abs(vBoxN); if (n.x > 0.5) return vBoxP.zy; if (n.y > 0.5) return vBoxP.xz; return vBoxP.xy; }
float boxEdge() { vec3 n = abs(vBoxN); vec3 e = vBoxS * 0.5 - abs(vBoxP); if (n.x > 0.5) return min(e.y, e.z); if (n.y > 0.5) return min(e.x, e.z); return min(e.x, e.y); }`;
const BLOCK_FS_MAP = `
  vec2 buv = boxUV();
  vec4 sampledDiffuseColor = texture2D(map, buv * 0.9 + vFx.w * 7.31);
  diffuseColor *= sampledDiffuseColor;
  float edge = boxEdge();
  diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.07, edge));
  diffuseColor.rgb += 0.12 * (1.0 - smoothstep(0.012, 0.035, abs(edge - 0.03)));
  // cracks spread as the block loses hit points
  if (vFx.x > 0.02) {
    float ce = crackEdge(buv * 2.2 + vFx.w * 13.0), w = 0.015 + vFx.x * 0.07;
    float spread = smoothstep(1.0 - vFx.x * 1.3, 1.0, bh2(floor(buv * 2.2 + vFx.w * 13.0)).x + 0.25);
    float line = (1.0 - smoothstep(w * 0.5, w, ce)) * spread;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(uCrackLight), line * 0.85);
  }
  // frozen: an icy coat
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.9, 1.0) + 0.15 * smoothstep(0.3, 0.0, edge), vFx.z * 0.7);
`;
const BLOCK_FS_EMIT = `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * vFx.y * 0.9;`;

export interface BlockSet { mesh: THREE.InstancedMesh; fx: THREE.InstancedBufferAttribute; cap: number; used: number; mat: THREE.Material }
export const BLOCK_KINDS = ["wood", "glass", "ice", "stone", "metal", "tnt", "gold", "crate", "cage"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
const CAGE_TEX = () => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  g.fillStyle = "#BFF0FF"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#4A6A8A"; for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 12, 0, 8, 128); g.fillRect(0, 0, 128, 10); g.fillRect(0, 118, 128, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};
export function makeBlockSet(kind: BlockKind, cap: number, lite: boolean): BlockSet {
  const map = kind === "wood" ? woodTex() : kind === "glass" ? glassTex() : kind === "ice" ? iceTex() : kind === "stone" ? stoneTex() : kind === "metal" ? metalTex() : kind === "tnt" ? tntTex() : kind === "gold" ? goldTex() : kind === "crate" ? crateTex() : CAGE_TEX();
  const see = kind === "glass" || kind === "ice" || kind === "cage";
  const rough = kind === "metal" ? 0.35 : kind === "gold" ? 0.25 : see ? 0.08 : kind === "stone" ? 0.92 : 0.78;
  const metal = kind === "metal" ? 0.75 : kind === "gold" ? 0.85 : 0;
  const mat: THREE.Material = lite
    ? new THREE.MeshLambertMaterial({ map, transparent: see, opacity: see ? 0.78 : 1, emissive: kind === "gold" ? 0x5a3a00 : 0x000000 })
    : new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, transparent: see, opacity: see ? 0.72 : 1, emissive: kind === "gold" ? 0x5a3a00 : 0x000000, envMapIntensity: see ? 1.6 : 1 });
  const crackLight = kind === "glass" || kind === "ice" || kind === "cage" ? 1.0 : 0.08;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrackLight = { value: crackLight };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${BLOCK_VS_HEAD}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${BLOCK_VS_MAIN}`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${BLOCK_FS_HEAD}`).replace("#include <map_fragment>", BLOCK_FS_MAP).replace("#include <emissivemap_fragment>", BLOCK_FS_EMIT);
  };
  mat.customProgramCacheKey = () => `fb-block-${lite ? 1 : 0}`;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); fx.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aFx", fx);
  const mesh = new THREE.InstancedMesh(geo, mat, cap); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.castShadow = !see; mesh.receiveShadow = true; mesh.frustumCulled = false;
  if (see) mesh.renderOrder = 2;
  return { mesh, fx, cap, used: 0, mat };
}
export function blockKindOf(mat: Mat, role: string): BlockKind { return role === "crate" ? "crate" : role === "cage" ? "cage" : (mat as BlockKind); }

// ---------------------------------------------------------------- rock ledges (static, built per piece)
export function ledgeGeo(hw: number, hh: number, depth: number, rock: string, grass: string, seed: number, soil = "#8A6A3A"): G {
  // an earth mound: soil and rock in layers, a grass cap that hangs over the edge, tufts and stones
  const rows: number[] = [];
  for (let y = -hh; y < hh - 1.2; y += 0.8) rows.push(y);
  for (let y = hh - 1.2; y < hh; y += 0.15) rows.push(y);
  rows.push(hh);
  const cols = Math.max(4, Math.round(hw * 3)), W = hw * 2 + 0.3, D = depth;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const rc = new THREE.Color(rock), sc = new THREE.Color(soil), gc = new THREE.Color(grass), tc = new THREE.Color();
  const wob = (x: number, y: number, z: number) => Math.sin(x * 3.1 + seed) * Math.cos(z * 2.3 + y * 1.7 + seed * 1.3) * 0.09 + Math.sin(y * 4.3 + x * 0.7 + seed) * 0.05;
  // the four sides as one strip around the box
  const ring: [number, number][] = [];
  for (let i = 0; i <= cols; i++) ring.push([-W / 2 + (W * i) / cols, D / 2]);
  for (let i = 1; i <= 3; i++) ring.push([W / 2, D / 2 - (D * i) / 3]);
  for (let i = 1; i <= cols; i++) ring.push([W / 2 - (W * i) / cols, -D / 2]);
  for (let i = 1; i <= 3; i++) ring.push([-W / 2, -D / 2 + (D * i) / 3]);
  const nr = ring.length;
  for (let j = 0; j < rows.length; j++) {
    const y = rows[j], fromTop = hh - y;
    for (let i = 0; i < nr; i++) {
      const [x, z] = ring[i], n = wob(x, y, z), bulge = fromTop < 0.25 ? 0.06 : n;
      pos.push(x + Math.sign(x) * bulge * (Math.abs(x) > W / 2 - 0.01 ? 1 : 0.2), y, z + Math.sign(z) * bulge);
      const band = Math.sin(y * 2.6 + Math.sin(x * 0.8 + seed) * 0.8) > 0.55;
      tc.copy(band ? rc : sc).multiplyScalar(0.8 + 0.2 * ((y + hh) / (hh * 2)) + n);
      if (fromTop < 0.32) tc.copy(gc).multiplyScalar(0.92 + n); else if (fromTop < 0.5) tc.lerp(gc, 0.35);
      col.push(tc.r, tc.g, tc.b);
    }
  }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < nr - 1; i++) { const a = j * nr + i, b = a + 1, c = a + nr, d = c + 1; idx.push(a, b, c, b, d, c); }
  const side = new THREE.BufferGeometry();
  side.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); side.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); side.setIndex(idx); side.computeVertexNormals();
  const parts: G[] = [side];
  // the grass cap, a touch wider than the mound
  const cap = new THREE.BoxGeometry(W + 0.24, 0.2, D + 0.24, 2, 1, 2); cap.translate(0, hh - 0.06, 0); parts.push(tint(cap, grass));
  const lip = new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3); lip.translate(0, hh - 0.2, 0); parts.push(tint(lip, shade(grass, -0.08)));
  // tufts along the front edge and stones in the face
  const r = (k: number) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let k = 0; k < Math.round(W * 2.2); k++) { const x = -W / 2 + r(k) * W, h = 0.18 + r(k + 50) * 0.22; parts.push(cone(0.07 + r(k + 9) * 0.05, h, shade(grass, (r(k + 3) - 0.5) * 0.16), x, hh + 0.04 + h / 2, D / 2 + 0.06 - r(k + 7) * 0.3, 0, 0, (r(k + 11) - 0.5) * 0.5, 5)); }
  for (let k = 0; k < Math.round(W * 1.2); k++) { const x = -W / 2 + 0.3 + r(k + 90) * (W - 0.6), y = hh - 0.7 - r(k + 30) * Math.min(3, hh * 1.5); parts.push(sph(0.14 + r(k + 60) * 0.16, shade(rock, (r(k + 70) - 0.5) * 0.2), x, y, D / 2 + 0.02, 1.2, 0.85, 0.55, 6)); }
  return merge(parts);
}
