// Rivet, the wind-up tin cowpoke who chases the runaway train, and the Clockwork Gang's outlaws. Both are jointed toys
// built from smooth parts (capsule limbs on brass ball joints, a round painted face, a lathed hat, a wind-up key that
// spins while they run) and animated by hand: the run cycle with its bob and arm swing, the lean into a lane change,
// the tucked jump, the knee slide, the stumble, the zip-line hang, the lasso throw and the cheer at the brake lever.
import * as THREE from "three";
import { box, cap, cone, cyl, lathe, merge, rbox, sph, tor, type G } from "./kit";

export interface Outfit { id: string; name: string; hat: string; band: string; shirt: string; vest: string; scarf: string; jeans: string; boots: string; price: number }
export const OUTFITS: Outfit[] = [
  { id: "classic", name: "Trail Rider", hat: "#2AA8A0", band: "#D8303A", shirt: "#F2E8D2", vest: "#E8A030", scarf: "#D8303A", jeans: "#3A5A9A", boots: "#7A4A2A", price: 0 },
  { id: "sunset", name: "Sundown", hat: "#E86A3A", band: "#2A2A3A", shirt: "#FFF4E0", vest: "#8A3A6A", scarf: "#F2C230", jeans: "#2A3A5A", boots: "#4A2E1E", price: 900 },
  { id: "midnight", name: "Midnight Marshal", hat: "#2A2A3A", band: "#C8C8D8", shirt: "#C8D8F0", vest: "#3A4A8A", scarf: "#5AB8F0", jeans: "#1E2A44", boots: "#1E1E24", price: 1600 },
  { id: "cactus", name: "Prickly Pete", hat: "#5AA84A", band: "#F0D040", shirt: "#FFFFFF", vest: "#2E6A3A", scarf: "#FF7AA8", jeans: "#5A4A3A", boots: "#8A5A2A", price: 2400 },
  { id: "candy", name: "Sugar Spur", hat: "#FF7AB8", band: "#FFFFFF", shirt: "#FFF0F8", vest: "#7A5AE8", scarf: "#5AE8C8", jeans: "#E85A8A", boots: "#FFFFFF", price: 3600 },
  { id: "gold", name: "Golden Spike", hat: "#E8B830", band: "#8A2A2A", shirt: "#FFF8E0", vest: "#2A2A30", scarf: "#E8B830", jeans: "#2A2A30", boots: "#E8B830", price: 8000 },
];
export const outfitOf = (id: string) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];

export interface Rig {
  root: THREE.Group; body: THREE.Group; torso: THREE.Group; head: THREE.Group; key: THREE.Object3D; hat: THREE.Object3D;
  armL: THREE.Group; armR: THREE.Group; elbowL: THREE.Group; elbowR: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; kneeL: THREE.Group; kneeR: THREE.Group;
  mat: THREE.MeshStandardMaterial; meshes: THREE.Mesh[];
}

const SKIN = "#F2C8A0", BRASS = "#E8C060", DARK = "#2A2024";
function part(g: G, mat: THREE.Material, list: THREE.Mesh[]) { const m = new THREE.Mesh(g, mat); m.castShadow = true; list.push(m); return m; }
function pivot(x: number, y: number, z: number) { const g = new THREE.Group(); g.position.set(x, y, z); return g; }

export function heroRig(o: Outfit): Rig {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.04 });
  const meshes: THREE.Mesh[] = [];
  const root = new THREE.Group(), body = pivot(0, 0.8, 0);
  root.add(body);
  // hips: belt with a brass buckle, the seat of the jeans
  body.add(part(merge([rbox(0.4, 0.2, 0.26, 0.08, o.jeans, 0, -0.02, 0), cyl(0.205, 0.205, 0.07, "#5A3A24", 0, 0.08, 0, 0, 0, 0, 20), rbox(0.1, 0.08, 0.03, 0.015, BRASS, 0, 0.08, 0.135)]), mat, meshes));
  // torso: shirt, the vest panels with studs, the bandana, a brass gear badge
  const torso = pivot(0, 0.12, 0); body.add(torso);
  torso.add(part(merge([
    rbox(0.42, 0.42, 0.26, 0.11, o.shirt, 0, 0.22, 0),
    rbox(0.2, 0.36, 0.05, 0.03, o.vest, 0.12, 0.2, 0.115), rbox(0.2, 0.36, 0.05, 0.03, o.vest, -0.12, 0.2, 0.115),
    rbox(0.44, 0.36, 0.08, 0.04, o.vest, 0, 0.21, -0.11),
    sph(0.016, BRASS, 0.04, 0.3, 0.14), sph(0.016, BRASS, 0.04, 0.2, 0.14), sph(0.016, BRASS, 0.04, 0.1, 0.14),
    cyl(0.04, 0.04, 0.012, BRASS, -0.12, 0.3, 0.14, Math.PI / 2, 0, 0, 10), cyl(0.022, 0.022, 0.016, "#B8902A", -0.12, 0.3, 0.145, Math.PI / 2, 0, 0, 8),
    tor(0.13, 0.045, o.scarf, 0, 0.43, 0, Math.PI / 2), cone(0.11, 0.16, o.scarf, 0, 0.33, 0.1, -0.35, 0, Math.PI, 4),
    sph(0.045, BRASS, 0.24, 0.39, 0), sph(0.045, BRASS, -0.24, 0.39, 0),
  ]), mat, meshes));
  // the wind-up key on his back (spins while he runs)
  const key = part(merge([cyl(0.025, 0.025, 0.14, BRASS, 0, 0, -0.07, Math.PI / 2), tor(0.07, 0.024, BRASS, 0.07, 0, -0.15, 0, Math.PI / 2), tor(0.07, 0.024, BRASS, -0.07, 0, -0.15, 0, Math.PI / 2)]), mat, meshes);
  key.position.set(0, 0.25, -0.14); torso.add(key);
  // head: painted face, nose, eyes, brows, smile, ears, hair under the hat
  const head = pivot(0, 0.52, 0.01); torso.add(head);
  head.add(part(merge([
    cyl(0.06, 0.07, 0.08, SKIN, 0, 0.02, 0),
    sph(0.2, SKIN, 0, 0.2, 0, 1, 1.05, 0.95, 20),
    sph(0.045, "#E8A888", 0, 0.17, 0.19),
    sph(0.05, "#FFFFFF", 0.075, 0.24, 0.16, 1, 1.15, 0.6), sph(0.05, "#FFFFFF", -0.075, 0.24, 0.16, 1, 1.15, 0.6),
    sph(0.028, "#4A6A3A", 0.075, 0.24, 0.188, 1, 1.1, 0.5), sph(0.028, "#4A6A3A", -0.075, 0.24, 0.188, 1, 1.1, 0.5),
    sph(0.013, DARK, 0.077, 0.243, 0.2), sph(0.013, DARK, -0.073, 0.243, 0.2),
    sph(0.007, "#FFFFFF", 0.083, 0.253, 0.205), sph(0.007, "#FFFFFF", -0.067, 0.253, 0.205),
    cap(0.012, 0.06, "#6A3A1E", 0.075, 0.31, 0.165, 0, 0, Math.PI / 2 - 0.25), cap(0.012, 0.06, "#6A3A1E", -0.075, 0.31, 0.165, 0, 0, Math.PI / 2 + 0.25),
    tor(0.06, 0.014, "#8A3A2A", 0, 0.13, 0.17, -0.2, 0, Math.PI + 0.25, Math.PI * 0.5),
    sph(0.045, SKIN, 0.2, 0.2, 0, 0.5, 1, 0.8), sph(0.045, SKIN, -0.2, 0.2, 0, 0.5, 1, 0.8),
    sph(0.19, "#7A4A24", 0, 0.29, -0.04, 1.03, 0.6, 1),
  ]), mat, meshes));
  // the hat: a curled brim and a creased crown with a band
  const hat = part(merge([
    lathe([[0.001, 0], [0.34, 0], [0.36, 0.035], [0.33, 0.02], [0.001, 0.02]], o.hat, 0, 0, 0, 28),
    lathe([[0.001, 0.0], [0.2, 0.0], [0.21, 0.1], [0.19, 0.2], [0.12, 0.23], [0.06, 0.2], [0.001, 0.21]], o.hat, 0, 0.01, 0, 24),
    cyl(0.212, 0.212, 0.05, o.band, 0, 0.04, 0, 0, 0, 0, 24),
  ]), mat, meshes);
  hat.position.set(0, 0.36, -0.01); hat.rotation.x = -0.12; head.add(hat);
  // arms: shirt sleeves on brass shoulder joints, gloves
  const arm = (side: number) => {
    const sh = pivot(side * 0.27, 0.37, 0); torso.add(sh);
    sh.add(part(merge([sph(0.06, BRASS, 0, 0, 0), cap(0.06, 0.14, o.shirt, 0, -0.12, 0)]), mat, meshes));
    const el = pivot(0, -0.24, 0); sh.add(el);
    el.add(part(merge([cap(0.052, 0.12, o.shirt, 0, -0.08, 0), sph(0.065, "#F2F2EA", 0, -0.2, 0.01, 1, 1.05, 0.85), cap(0.022, 0.03, "#F2F2EA", side * -0.05, -0.17, 0.04, 0.4, 0, side * 0.6)]), mat, meshes));
    return [sh, el] as const;
  };
  const [armL, elbowL] = arm(1), [armR, elbowR] = arm(-1);
  // legs: jeans on brass hip joints, boots with heels and spurs
  const leg = (side: number) => {
    const hip = pivot(side * 0.11, -0.04, 0); body.add(hip);
    hip.add(part(merge([sph(0.07, BRASS, 0, 0, 0), cap(0.075, 0.16, o.jeans, 0, -0.15, 0)]), mat, meshes));
    const kn = pivot(0, -0.31, 0); hip.add(kn);
    kn.add(part(merge([
      cap(0.07, 0.14, o.jeans, 0, -0.1, 0),
      rbox(0.15, 0.22, 0.17, 0.05, o.boots, 0, -0.27, 0.0), rbox(0.15, 0.1, 0.3, 0.045, o.boots, 0, -0.37, 0.05),
      box(0.16, 0.03, 0.31, DARK, 0, -0.42, 0.05), box(0.12, 0.06, 0.07, DARK, 0, -0.4, -0.08),
      tor(0.03, 0.009, "#B8BCC8", 0, -0.37, -0.12, 0, Math.PI / 2), cyl(0.082, 0.082, 0.04, "#C8A060", 0, -0.16, 0, 0, 0, 0, 14),
    ]), mat, meshes));
    return [hip, kn] as const;
  };
  const [legL, kneeL] = leg(1), [legR, kneeR] = leg(-1);
  return { root, body, torso, head, key, hat, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR, mat, meshes };
}

export interface PoseState { run: number; phase: number; air: number; vy: number; slide: number; lean: number; stumble: number; cheer: number; zip: number; throwT: number; idle: number }

/** pose Rivet for this frame (no allocations) */
export function poseHero(r: Rig, s: PoseState, t: number) {
  const ph = s.phase, run = s.run * (1 - s.air) * (1 - s.slide) * (1 - s.zip) * (1 - s.cheer);
  const sw = Math.sin(ph), sw2 = Math.sin(ph * 2);
  // the run cycle
  r.body.position.y = 0.8 + Math.abs(Math.sin(ph)) * 0.07 * run - s.slide * 0.36 + Math.sin(t * 2) * 0.008 * s.idle;
  r.body.rotation.x = 0.16 * run - 0.75 * s.slide + 0.25 * s.air * Math.min(1, Math.max(-1, -s.vy * 0.1)) - s.stumble * 0.5;
  r.body.rotation.z = -s.lean * 0.22 + sw * 0.04 * run;
  r.body.rotation.y = sw * 0.12 * run;
  r.torso.rotation.y = -sw * 0.2 * run;
  r.torso.rotation.x = 0.05 * run + s.slide * 0.2 - s.cheer * 0.15;
  r.head.rotation.x = -0.1 * run + s.slide * 0.45 + Math.sin(t * 1.3) * 0.04 * s.idle;
  r.head.rotation.y = -r.torso.rotation.y * 0.7 + Math.sin(t * 0.7) * 0.25 * s.idle;
  r.head.rotation.z = s.lean * 0.12;
  // legs: stride, tuck in the air, kneel in the slide
  const lt = s.air, sl = s.slide;
  r.legL.rotation.x = sw * 0.95 * run - lt * 0.9 - sl * 1.35 + s.zip * 0.3 - s.stumble * 0.6;
  r.legR.rotation.x = -sw * 0.95 * run - lt * 0.3 - sl * 0.2 + s.zip * 0.5 + s.stumble * 0.4;
  r.kneeL.rotation.x = (0.25 + Math.max(0, -Math.cos(ph)) * 1.25) * run + lt * 1.4 + sl * 1.9 + s.zip * 0.4;
  r.kneeR.rotation.x = (0.25 + Math.max(0, Math.cos(ph)) * 1.25) * run + lt * 0.7 + sl * 0.4 + s.zip * 0.6;
  r.legL.rotation.z = 0.04 + s.cheer * 0.1; r.legR.rotation.z = -0.04 - s.cheer * 0.1;
  // arms: swing, fling up in the air, reach up on the zip line, throw the lasso, cheer
  const th = s.throwT;
  r.armL.rotation.x = -sw * 0.9 * run - lt * 1.7 + sl * 0.4 - s.zip * 2.9 - s.cheer * 2.6 * (0.8 + 0.2 * Math.sin(t * 9));
  r.armR.rotation.x = sw * 0.9 * run - lt * 1.2 + sl * 0.6 - s.zip * 2.9 - s.cheer * 2.6 * (0.8 + 0.2 * Math.cos(t * 9)) - th * 2.6;
  r.armL.rotation.z = 0.12 + lt * 0.6 + s.stumble * 0.8 + sl * 0.5 + s.cheer * 0.3;
  r.armR.rotation.z = -0.12 - lt * 0.6 - s.stumble * 0.8 - sl * 0.5 - s.cheer * 0.3 - th * 0.4;
  r.elbowL.rotation.x = -(0.9 * run + lt * 0.4 + s.zip * 0.1);
  r.elbowR.rotation.x = -(0.9 * run + lt * 0.4 + s.zip * 0.1) + th * 0.6;
  // the wind-up key turns with every stride
  r.key.rotation.z += (0.02 + run * 0.25 + s.idle * 0.02) * (1 + sw2 * 0.2);
  r.hat.rotation.z = Math.sin(ph) * 0.05 * run;
  r.hat.position.y = 0.36 + Math.max(0, s.air * -s.vy * 0.004);
}

// ---------------------------------------------------------------- the Clockwork Gang
export interface Outlaw { root: THREE.Group; body: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; key: THREE.Object3D; mat: THREE.MeshStandardMaterial }
export function outlawRig(color: string, big: boolean): Outlaw {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 });
  const list: THREE.Mesh[] = [];
  const S = big ? 1.45 : 1.15;
  const root = new THREE.Group(), body = pivot(0, 0.75, 0); root.add(body); root.scale.setScalar(S);
  body.add(part(merge([
    lathe([[0.001, -0.05], [0.24, -0.05], [0.3, 0.12], [0.3, 0.3], [0.25, 0.48], [0.001, 0.5]], color, 0, 0, 0, 20),
    tor(0.3, 0.025, "#3A3A42", 0, 0.12, 0, Math.PI / 2), tor(0.3, 0.025, "#3A3A42", 0, 0.32, 0, Math.PI / 2),
    sph(0.03, "#E8C060", 0, 0.25, 0.3), sph(0.03, "#E8C060", 0, 0.14, 0.3),
    rbox(0.2, 0.14, 0.04, 0.02, "#2A2A30", 0, 0.04, 0.27),
  ]), mat, list));
  const key = part(merge([cyl(0.03, 0.03, 0.16, "#E8C060", 0, 0, -0.08, Math.PI / 2), tor(0.09, 0.03, "#E8C060", 0.09, 0, -0.18, 0, Math.PI / 2), tor(0.09, 0.03, "#E8C060", -0.09, 0, -0.18, 0, Math.PI / 2)]), mat, list);
  key.position.set(0, 0.25, -0.28); body.add(key);
  const head = pivot(0, 0.56, 0); body.add(head);
  head.add(part(merge([
    sph(0.22, "#B8BCC8", 0, 0.16, 0, 1, 0.95, 1, 18),
    sph(0.06, "#FFF0B0", 0.08, 0.2, 0.18, 1, 1, 0.5), sph(0.06, "#FFF0B0", -0.08, 0.2, 0.18, 1, 1, 0.5),
    sph(0.026, "#1E1E22", 0.08, 0.2, 0.21), sph(0.026, "#1E1E22", -0.08, 0.2, 0.21),
    rbox(0.42, 0.13, 0.2, 0.06, "#C83A3A", 0, 0.07, 0.08),
    cap(0.02, 0.1, "#3A2A24", 0.07, 0.28, 0.18, 0, 0, Math.PI / 2 + 0.4), cap(0.02, 0.1, "#3A2A24", -0.07, 0.28, 0.18, 0, 0, Math.PI / 2 - 0.4),
    ...(big ? [cap(0.03, 0.18, "#3A2A24", 0.09, 0.14, 0.2, 0, 0, Math.PI / 2 - 0.3), cap(0.03, 0.18, "#3A2A24", -0.09, 0.14, 0.2, 0, 0, Math.PI / 2 + 0.3)] : []),
    lathe([[0.001, 0], [0.38, 0], [0.4, 0.03], [0.001, 0.02]], "#1E1E26", 0, 0.32, 0, 24),
    lathe(big ? [[0.001, 0], [0.2, 0], [0.21, 0.36], [0.001, 0.37]] : [[0.001, 0], [0.19, 0], [0.18, 0.18], [0.1, 0.22], [0.001, 0.2]], "#1E1E26", 0, 0.33, 0, 20),
    cyl(0.205, 0.205, 0.05, big ? "#C83A3A" : "#E8C060", 0, 0.37, 0, 0, 0, 0, 20),
  ]), mat, list));
  const limb = (x: number, y: number, len: number, r: number) => { const p = pivot(x, y, 0); body.add(p); p.add(part(merge([sph(r * 1.2, "#E8C060", 0, 0, 0), cap(r, len, "#8A8E9A", 0, -len * 0.6, 0), sph(r * 1.5, "#3A3A42", 0, -len * 1.2, 0.03)]), mat, list)); return p; };
  const armL = limb(0.33, 0.36, 0.26, 0.055), armR = limb(-0.33, 0.36, 0.26, 0.055);
  const legL = limb(0.13, -0.04, 0.3, 0.07), legR = limb(-0.13, -0.04, 0.3, 0.07);
  return { root, body, head, armL, armR, legL, legR, key, mat };
}
export function poseOutlaw(o: Outlaw, ph: number, throwT: number, hurt: number, t: number) {
  const sw = Math.sin(ph);
  o.body.position.y = 0.75 + Math.abs(sw) * 0.08;
  o.body.rotation.z = sw * 0.08 + Math.sin(t * 30) * 0.08 * hurt;
  o.body.rotation.x = 0.12 - hurt * 0.4;
  o.legL.rotation.x = sw * 0.9; o.legR.rotation.x = -sw * 0.9;
  o.armL.rotation.x = -sw * 0.8; o.armR.rotation.x = sw * 0.8 - throwT * 2.8;
  o.head.rotation.y = Math.PI * Math.min(1, throwT * 1.6) * 0.8;
  o.key.rotation.z += 0.3;
  o.mat.emissive.setRGB(hurt * 0.8, hurt * 0.2, hurt * 0.1);
}
