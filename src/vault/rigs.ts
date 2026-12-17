// Vaultstrike characters, all voxel: the eight big-headed Vaultstrikers (cinematics, the home screen, the death cam and
// the hands you see in first person) and the Glitch Legion's bots — Blipbot, Zipper, Longeye, Bulwark, Buzz, Boomcap,
// Sentry, Smasher, Patchbot and Skitter — each with its own build, weapon and way of moving. Rigs are a few merged
// meshes on pivots (hips, body, head, arms, legs) animated by hand: idle breathing, runs with arm swing, jumps, recoil,
// a melee lunge, hit flinches and a victory pose. Bots blink white when hit and burst into voxels when they die.
import * as THREE from "three";
import { box, cone, cyl, merge, shade, sphere, torus } from "@/fang/kit";
import { FOES, type FoeId, type GunDef, type HeroDef } from "./data";

const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
const piv = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };

/** a gun as voxel blocks, pointing along -z, grip at the origin */
export function gunGeo(g: GunDef) {
  const c = g.color, c2 = g.color2, L = g.len, parts: THREE.BufferGeometry[] = [];
  parts.push(box(0.12, 0.2, 0.18, c2, 0, -0.1, 0.02)); // grip
  parts.push(box(0.16, 0.16, L, c, 0, 0.06, -L / 2 + 0.12)); // body
  parts.push(box(0.1, 0.1, L * 0.45, shade(c2, 1.2), 0, 0.08, -L + 0.12 - L * 0.12)); // barrel
  parts.push(box(0.18, 0.05, L * 0.6, c2, 0, 0.16, -L / 2 + 0.1)); // top rail
  switch (g.id) {
    case "pulse": parts.push(box(0.1, 0.26, 0.12, c2, 0, -0.12, -0.28)); break;
    case "scatter": parts.push(box(0.2, 0.1, 0.3, c2, 0, -0.04, -0.4), box(0.08, 0.08, 0.2, c2, 0.05, 0.08, -L - 0.02), box(0.08, 0.08, 0.2, c2, -0.05, 0.08, -L - 0.02)); break;
    case "bolt": parts.push(box(0.1, 0.24, 0.12, c2, 0, -0.12, -0.32), box(0.12, 0.14, 0.28, c2, 0, 0.02, 0.24)); break;
    case "brick": for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; parts.push(box(0.05, 0.05, 0.5, "#8A8A96", Math.cos(a) * 0.09, 0.08 + Math.sin(a) * 0.09, -L + 0.1)); } parts.push(box(0.26, 0.26, 0.3, c2, 0, 0.04, -0.1)); break;
    case "nova": parts.push(box(0.1, 0.1, 0.36, "#14141E", 0, 0.24, -0.2), box(0.12, 0.12, 0.04, "#2CF4FF", 0, 0.24, -0.38), box(0.12, 0.14, 0.3, c2, 0, 0, 0.26)); break;
    case "rail": parts.push(box(0.04, 0.2, L * 0.7, "#2CF4FF", 0.1, 0.06, -L / 2), box(0.04, 0.2, L * 0.7, "#2CF4FF", -0.1, 0.06, -L / 2)); break;
    case "ember": parts.push(cyl(0.12, 0.12, 0.34, 8, "#FF5A1A", 0, -0.12, -0.2, Math.PI / 2, 0, 0), box(0.14, 0.14, 0.1, "#FFB02A", 0, 0.08, -L - 0.04)); break;
    case "volt": parts.push(torus(0.1, 0.03, "#BFD8FF", 0, 0.08, -L + 0.05, 0, 0, 0, 10), torus(0.1, 0.03, "#BFD8FF", 0, 0.08, -L + 0.2, 0, 0, 0, 10)); break;
    case "cube": parts.push(box(0.3, 0.3, 0.5, c, 0, 0.1, -L + 0.3), box(0.22, 0.22, 0.04, "#FFD23A", 0, 0.1, -L + 0.04)); break;
    case "prism": parts.push(cone(0.1, 0.24, 4, "#E85AFF", 0, 0.08, -L - 0.05, -Math.PI / 2, 0, 0)); break;
    case "gloop": parts.push(sphere(0.16, "#B0FF5A", 0, 0.22, -0.2, 1, 1, 1, 8)); break;
    default: break;
  }
  return merge(parts);
}

// ---------------------------------------------------------------- the Vaultstrikers
export class HeroRig {
  root = new THREE.Group(); hips = piv(0, 0.78, 0); body = piv(); head = piv(0, 0.72, 0);
  armL = piv(-0.36, 0.6, 0); armR = piv(0.36, 0.6, 0); legL = piv(-0.15, 0, 0); legR = piv(0.15, 0, 0); gun = piv(0, -0.52, -0.08);
  private mat: THREE.MeshLambertMaterial; private gunMesh: THREE.Mesh | null = null;
  constructor(h: HeroDef, gun: GunDef | null, mat?: THREE.MeshLambertMaterial) {
    this.mat = mat ?? new THREE.MeshLambertMaterial({ vertexColors: true });
    const m = this.mat;
    this.root.add(this.hips); this.hips.add(this.body, this.legL, this.legR); this.body.add(this.head, this.armL, this.armR); this.armR.add(this.gun);
    this.body.add(mk(merge([box(0.56, 0.66, 0.34, h.shirt, 0, 0.33, 0), box(0.58, 0.14, 0.36, h.shirt2, 0, 0.5, 0), box(0.58, 0.08, 0.36, h.pants, 0, 0.02, 0), box(0.2, 0.2, 0.06, h.shirt2, 0, 0.3, 0.18)]), m));
    const leg = () => merge([box(0.24, 0.6, 0.26, h.pants, 0, -0.3, 0), box(0.26, 0.18, 0.34, h.boots, 0, -0.69, -0.04)]);
    this.legL.add(mk(leg(), m)); this.legR.add(mk(leg(), m));
    const arm = (side: number) => merge([box(0.2, 0.36, 0.22, h.shirt, 0, -0.16, 0), box(0.19, 0.3, 0.2, h.skin, 0, -0.46, 0), box(0.04, 0.12, 0.22, h.shirt2, side * 0.1, -0.08, 0)]);
    this.armL.add(mk(arm(-1), m)); this.armR.add(mk(arm(1), m));
    this.head.add(mk(headGeo(h), m));
    if (gun) this.setGun(gun);
  }
  setGun(g: GunDef) {
    if (this.gunMesh) { this.gun.remove(this.gunMesh); this.gunMesh.geometry.dispose(); }
    this.gunMesh = mk(gunGeo(g), this.mat); this.gunMesh.scale.setScalar(0.9); this.gunMesh.rotation.x = Math.PI / 2; this.gun.add(this.gunMesh);
  }
  /** pose: run phase, speed 0..1, air, aim (arm up), victory, t */
  pose(phase: number, run: number, air: number, aim: number, victory: number, t: number) {
    const s = Math.sin(phase), c = Math.cos(phase);
    this.legL.rotation.x = s * 0.9 * run - air * 0.5; this.legR.rotation.x = -s * 0.9 * run + air * 0.2;
    this.hips.position.y = 0.78 + Math.abs(c) * 0.08 * run + Math.sin(t * 2) * 0.01 * (1 - run);
    this.body.rotation.x = -0.12 * run; this.body.rotation.y = s * 0.12 * run;
    this.armL.rotation.x = -s * 0.8 * run * (1 - aim) - aim * 1.2; this.armL.rotation.z = -0.1 - air * 0.4;
    this.armR.rotation.x = s * 0.8 * run * (1 - aim) - aim * 1.45; this.armR.rotation.z = 0.1 + air * 0.3;
    this.head.rotation.x = 0.05 * run; this.head.rotation.y = 0;
    if (victory > 0) {
      const v = victory;
      this.armR.rotation.x = -2.9 * v + Math.sin(t * 6) * 0.1 * v; this.armR.rotation.z = 0.2;
      this.armL.rotation.x = -0.4 * v; this.armL.rotation.z = -0.6 * v - Math.sin(t * 6) * 0.15 * v;
      this.hips.position.y = 0.78 + Math.abs(Math.sin(t * 3)) * 0.15 * v; this.head.rotation.y = Math.sin(t * 1.5) * 0.3 * v;
    }
  }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); }
}
function headGeo(h: HeroDef) {
  const S = 0.62, y = S / 2 + 0.02, parts: THREE.BufferGeometry[] = [];
  parts.push(box(S, S, S, h.skin, 0, y, 0));
  // eyes, brows, mouth on the front (-z faces forward)
  parts.push(box(0.12, 0.14, 0.03, "#FFFFFF", -0.13, y + 0.02, -S / 2 - 0.01), box(0.12, 0.14, 0.03, "#FFFFFF", 0.13, y + 0.02, -S / 2 - 0.01));
  parts.push(box(0.07, 0.1, 0.035, h.eye, -0.11, y + 0.01, -S / 2 - 0.02), box(0.07, 0.1, 0.035, h.eye, 0.15, y + 0.01, -S / 2 - 0.02));
  parts.push(box(0.14, 0.035, 0.03, shade(h.hair, 0.9), -0.13, y + 0.13, -S / 2 - 0.01), box(0.14, 0.035, 0.03, shade(h.hair, 0.9), 0.13, y + 0.13, -S / 2 - 0.01));
  parts.push(box(0.16, 0.04, 0.03, "#B05A4A", 0, y - 0.15, -S / 2 - 0.01));
  // hair cap
  parts.push(box(S + 0.04, 0.14, S + 0.04, h.hair, 0, y + S / 2 - 0.02, 0), box(S + 0.04, 0.3, 0.12, h.hair, 0, y + 0.1, S / 2 - 0.02));
  switch (h.hat) {
    case "cap": parts.push(box(S + 0.08, 0.14, S + 0.08, h.hatC, 0, y + S / 2 + 0.08, 0), box(S * 0.8, 0.05, 0.3, h.hatC, 0, y + S / 2 + 0.02, -S / 2 - 0.12), box(0.14, 0.12, 0.02, h.hatC2, 0, y + S / 2 + 0.08, -S / 2 - 0.05)); break;
    case "helmet": parts.push(box(S + 0.1, 0.24, S + 0.1, h.hatC, 0, y + S / 2 + 0.06, 0), box(S + 0.12, 0.06, S + 0.12, h.hatC2, 0, y + S / 2 - 0.04, 0), box(0.1, 0.12, 0.05, "#FFFFFF", 0, y + S / 2 + 0.08, -S / 2 - 0.06)); break;
    case "hood": parts.push(box(S + 0.12, S * 0.8, S + 0.1, h.hatC, 0, y + 0.14, 0.04), box(S + 0.14, 0.05, 0.05, h.hatC2, 0, y + 0.32, -S / 2 - 0.02)); break;
    case "bun": parts.push(box(0.28, 0.28, 0.28, h.hatC, 0, y + S / 2 + 0.18, 0.08), box(0.3, 0.06, 0.3, h.hatC2, 0, y + S / 2 + 0.06, 0.08)); break;
    case "ears": parts.push(box(0.16, 0.22, 0.08, h.hatC, -0.2, y + S / 2 + 0.1, 0), box(0.16, 0.22, 0.08, h.hatC, 0.2, y + S / 2 + 0.1, 0), box(0.08, 0.12, 0.09, h.hatC2, -0.2, y + S / 2 + 0.08, -0.01), box(0.08, 0.12, 0.09, h.hatC2, 0.2, y + S / 2 + 0.08, -0.01)); break;
    case "mohawk": for (let k = 0; k < 4; k++) parts.push(box(0.1, 0.22 - k * 0.03, 0.14, k % 2 ? h.hatC : h.hatC2, 0, y + S / 2 + 0.1, -0.2 + k * 0.14)); break;
    case "beanie": parts.push(box(S + 0.08, 0.24, S + 0.08, h.hatC, 0, y + S / 2 + 0.04, 0), box(S + 0.1, 0.07, S + 0.1, h.hatC2, 0, y + S / 2 - 0.08, 0), box(0.12, 0.12, 0.12, h.hatC2, 0, y + S / 2 + 0.2, 0)); break;
    case "visor": parts.push(box(S + 0.06, 0.12, 0.08, h.hatC, 0, y + 0.03, -S / 2 - 0.04), box(S + 0.08, 0.05, S + 0.08, h.hatC2, 0, y + 0.03, 0)); break;
  }
  return merge(parts);
}

/** the first-person hands: two forearms and the gun, parented to the camera */
export class ViewModel {
  root = new THREE.Group(); gun = new THREE.Group(); private mesh: THREE.Mesh | null = null; private mat: THREE.MeshLambertMaterial;
  constructor(h: HeroDef) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const m = this.mat;
    this.root.add(this.gun);
    const fore = (x: number, rz: number) => { const o = new THREE.Mesh(merge([box(0.16, 0.16, 0.5, h.shirt, 0, 0, 0.2), box(0.15, 0.15, 0.2, h.skin, 0, 0, -0.12)]), m); o.position.set(x, -0.05, 0.12); o.rotation.z = rz; return o; };
    this.gun.add(fore(0.06, 0), fore(-0.2, 0.3));
    this.gun.children[1].position.set(-0.16, -0.02, -0.18); this.gun.children[1].rotation.set(0.2, 0.5, 0.3);
  }
  setGun(g: GunDef) {
    if (this.mesh) { this.gun.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.mesh = new THREE.Mesh(gunGeo(g), this.mat); this.mesh.position.set(0.06, 0.02, -0.05); this.gun.add(this.mesh);
  }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.mat.dispose(); }
}

// ---------------------------------------------------------------- the Glitch Legion
export class BotRig {
  root = new THREE.Group(); body = piv(); head = piv(); armL = piv(); armR = piv(); legL = piv(); legR = piv(); extra = piv();
  mat: THREE.MeshLambertMaterial; glowMat: THREE.MeshBasicMaterial; shield: THREE.Mesh | null = null; muzzle = new THREE.Vector3(); headY = 1.6; height = 1.8;
  readonly id: FoeId;
  constructor(id: FoeId, tint: string, elite: boolean, shared: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial }) {
    this.id = id;
    this.mat = shared.lit.clone(); this.glowMat = shared.glow;
    const f = FOES[id], c = f.color, c2 = f.color2, eye = elite ? "#FFD23A" : f.eye, m = this.mat, gm = this.glowMat;
    const s = f.size * (elite ? 1.12 : 1);
    this.root.scale.setScalar(s);
    this.root.add(this.body, this.legL, this.legR, this.extra);
    this.body.add(this.head, this.armL, this.armR);
    const add = (p: THREE.Object3D, g: THREE.BufferGeometry, glow = false) => p.add(glow ? new THREE.Mesh(g, gm) : mk(g, m));
    const band = elite ? "#FFD23A" : tint;
    switch (id) {
      case "drone": {
        this.body.position.y = 0; this.headY = 0; this.height = 0.9;
        add(this.body, merge([box(0.8, 0.5, 0.8, c), box(0.84, 0.1, 0.84, c2, 0, -0.2, 0), box(0.5, 0.2, 0.5, band, 0, 0.32, 0)]));
        add(this.body, merge([box(0.36, 0.2, 0.06, eye, 0, 0, -0.42)]), true);
        for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; add(this.extra, merge([box(0.7, 0.08, 0.08, c2, Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55, 0, -a, 0), cyl(0.3, 0.3, 0.03, 8, "#FFFFFF", Math.cos(a) * 0.85, 0.2, Math.sin(a) * 0.85)])); }
        add(this.body, box(0.12, 0.12, 0.3, c2, 0, -0.32, -0.25)); this.muzzle.set(0, -0.32, -0.45);
        break;
      }
      case "turret": {
        this.headY = 1.3; this.height = 1.6;
        add(this.root, merge([cyl(0.7, 0.9, 0.5, 8, c2, 0, 0.25, 0), cyl(0.4, 0.5, 0.6, 8, c, 0, 0.8, 0)]));
        this.body.position.y = 1.2;
        add(this.body, merge([box(0.9, 0.6, 0.9, c), box(0.92, 0.12, 0.92, band, 0, 0.2, 0), box(0.1, 0.1, 0.8, "#2A2A30", 0.2, -0.05, -0.6), box(0.1, 0.1, 0.8, "#2A2A30", -0.2, -0.05, -0.6)]));
        add(this.body, box(0.5, 0.14, 0.05, eye, 0, 0.12, -0.46), true);
        this.muzzle.set(0, 1.15, -1.0);
        break;
      }
      case "spider": {
        this.headY = 0.5; this.height = 0.8;
        this.body.position.y = 0.5;
        add(this.body, merge([box(0.9, 0.45, 1.1, c), box(0.6, 0.2, 0.7, c2, 0, 0.28, 0.1)]));
        add(this.body, merge([box(0.14, 0.14, 0.05, eye, -0.18, 0.05, -0.56), box(0.14, 0.14, 0.05, eye, 0.18, 0.05, -0.56), box(0.1, 0.1, 0.05, eye, 0, 0.18, -0.56)]), true);
        for (let k = 0; k < 6; k++) { const side = k < 3 ? -1 : 1, z = ((k % 3) - 1) * 0.38; const leg = piv(side * 0.45, 0.45, z); leg.add(mk(merge([box(0.6, 0.08, 0.08, c, side * 0.3, 0.1, 0, 0, 0, side * 0.5), box(0.08, 0.5, 0.08, c, side * 0.58, -0.15, 0)]), m)); this.extra.add(leg); }
        this.muzzle.set(0, 0.5, -0.6);
        break;
      }
      default: {
        // a biped: big boxy head, chest, arms, legs
        const big = id === "brute" ? 1.35 : id === "bulwark" ? 1.15 : 1;
        const hipY = 0.7 * (id === "brute" ? 1.1 : 1);
        this.body.position.y = hipY; this.legL.position.set(-0.17 * big, hipY, 0); this.legR.position.set(0.17 * big, hipY, 0);
        const chestW = 0.62 * big, chestH = 0.66 * big;
        add(this.body, merge([box(chestW, chestH, 0.4 * big, c, 0, chestH / 2, 0), box(chestW + 0.02, 0.12, 0.42 * big, band, 0, chestH * 0.7, 0), box(0.24, 0.18, 0.06, c2, 0, chestH * 0.45, -0.21 * big)]));
        if (id === "medic") add(this.body, merge([box(0.08, 0.26, 0.05, "#5AF29A", 0, chestH * 0.45, -0.24), box(0.26, 0.08, 0.05, "#5AF29A", 0, chestH * 0.45, -0.24)]), true);
        if (id === "bomber") add(this.body, merge([box(0.5, 0.6, 0.34, c2, 0, chestH * 0.55, 0.34), sphere(0.16, "#2A2A2A", -0.14, chestH + 0.1, 0.34, 1, 1, 1, 6), sphere(0.16, "#2A2A2A", 0.14, chestH + 0.1, 0.34, 1, 1, 1, 6), box(0.06, 0.14, 0.06, "#FFD23A", 0.14, chestH + 0.3, 0.34)]));
        this.head.position.y = chestH;
        const H = (id === "brute" ? 0.5 : 0.62) * big;
        const headParts = [box(H, H, H, c, 0, H / 2, 0), box(H + 0.02, 0.08, H + 0.02, c2, 0, H * 0.9, 0)];
        if (id === "grunt" || id === "medic") headParts.push(box(0.05, 0.3, 0.05, c2, 0.18, H + 0.15, 0), box(0.1, 0.1, 0.1, band, 0.18, H + 0.32, 0));
        if (id === "rusher") headParts.push(box(0.1, 0.25, 0.1, c2, -0.2, H + 0.08, 0, 0, 0, 0.4), box(0.1, 0.25, 0.1, c2, 0.2, H + 0.08, 0, 0, 0, -0.4));
        if (id === "brute") headParts.push(box(0.2, 0.1, 0.3, "#FFD23A", -0.3, H * 0.8, 0), box(0.2, 0.1, 0.3, "#FFD23A", 0.3, H * 0.8, 0));
        add(this.head, merge(headParts));
        const visor = id === "sniper" ? merge([cyl(0.14, 0.14, 0.08, 10, eye, 0.08, H * 0.55, -H / 2 - 0.03, Math.PI / 2, 0, 0)]) : id === "rusher" ? merge([box(0.14, 0.06, 0.04, eye, -0.12, H * 0.56, -H / 2 - 0.02, 0, 0, -0.3), box(0.14, 0.06, 0.04, eye, 0.12, H * 0.56, -H / 2 - 0.02, 0, 0, 0.3)]) : merge([box(H * 0.72, 0.12, 0.04, eye, 0, H * 0.56, -H / 2 - 0.02)]);
        add(this.head, visor, true);
        this.headY = hipY + chestH + H / 2; this.height = hipY + chestH + H;
        const armW = id === "brute" ? 0.34 : 0.2;
        this.armL.position.set(-(chestW / 2 + armW / 2), chestH * 0.85, 0); this.armR.position.set(chestW / 2 + armW / 2, chestH * 0.85, 0);
        const armG = (side: number) => merge([box(armW, 0.62 * big, armW + 0.02, c2, 0, -0.3 * big, 0), box(armW + 0.04, 0.16, armW + 0.06, band, 0, -0.04, 0), ...(id === "brute" ? [box(0.42, 0.4, 0.42, c, 0, -0.7 * big, 0)] : []), ...(id === "rusher" ? [box(0.04, 0.12, 0.6, "#E8E8F0", side * 0.08, -0.62, -0.25)] : [])]);
        add(this.armL, armG(-1)); add(this.armR, armG(1));
        if (id !== "rusher" && id !== "brute") {
          const gl = id === "sniper" ? 1.1 : id === "bomber" ? 0.6 : 0.55;
          add(this.armR, merge([box(0.14, 0.16, gl, "#2A2A30", 0, -0.55, -gl / 2 + 0.05), box(0.1, 0.1, 0.04, eye, 0, -0.55, -gl + 0.04)]));
          this.armR.rotation.x = -1.3; this.muzzle.set(chestW / 2 + 0.1, hipY + chestH * 0.85 + 0.1, -gl - 0.4);
        } else this.muzzle.set(0, hipY + chestH * 0.6, -0.6);
        if (id === "bulwark") { this.shield = mk(merge([box(1.3, 1.5, 0.14, c2, 0, 0, 0), box(1.1, 0.1, 0.16, band, 0, 0.5, 0), box(0.5, 0.1, 0.16, eye, 0, 0.1, 0)]), m); this.shield.position.set(0, hipY + 0.7, -0.62); this.root.add(this.shield); }
        const legG = () => merge([box(0.24 * big, hipY, 0.28 * big, c2, 0, -hipY / 2, 0), box(0.28 * big, 0.14, 0.36 * big, c, 0, -hipY + 0.07, -0.04)]);
        add(this.legL, legG()); add(this.legR, legG());
        break;
      }
    }
  }
  /** animate: walk phase, speed 0..1, aim 0..1 (arm up), attack 0..1 (lunge / recoil) */
  pose(id: FoeId, phase: number, run: number, aim: number, attack: number, t: number) {
    const s = Math.sin(phase);
    if (id === "drone") { this.extra.rotation.y = t * 18; this.body.position.y = Math.sin(t * 3) * 0.12; this.body.rotation.z = Math.sin(t * 1.7) * 0.08; return; }
    if (id === "turret") { this.body.rotation.z = Math.sin(t * 30) * 0.02 * attack; return; }
    if (id === "spider") { this.extra.children.forEach((l, k) => { l.rotation.x = Math.sin(phase + k * 1.7) * 0.5 * run; }); this.body.position.y = 0.5 + Math.abs(s) * 0.05 * run; return; }
    this.legL.rotation.x = s * 0.8 * run; this.legR.rotation.x = -s * 0.8 * run;
    this.body.position.y = this.legL.position.y + Math.abs(Math.cos(phase)) * 0.06 * run;
    this.body.rotation.x = -0.08 * run - attack * 0.25;
    this.armL.rotation.x = -s * 0.7 * run - attack * 1.2;
    if (id === "rusher" || id === "brute") this.armR.rotation.x = s * 0.7 * run - attack * 2.2;
    else this.armR.rotation.x = -1.3 * aim + s * 0.4 * run * (1 - aim) + attack * 0.25;
    this.head.rotation.y = Math.sin(t * 0.9) * 0.15 * (1 - run);
  }
  flash(k: number) { this.mat.emissive.setRGB(k, k, k); }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.mat.dispose(); }
}
