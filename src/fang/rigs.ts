// Sunfang Run: the animated characters. The runner is a jointed rig (hips, torso, neck, head, upper and lower arms
// and legs, boots, a scarf whose tails trail in the wind, hair and hats per runner) posed procedurally every frame: a
// real run cycle (thighs swing, knees fold on the swing, boots roll, arms counter-swing, the chest twists and leans,
// the head stays steady), a jump that crouches, tucks and reaches for the landing, a knee slide, a stumble with flailing
// arms, a fall, hanging from a zip-line handle, crouching in a mine cart, surfing a river, gliding with wings out, and
// a gun arm that snaps forward to shoot and a throwing arm for bombs. The Sunfang colossus gallops behind you with a
// real bounding gait, its jaw roaring open; foes have their own walk, flap and swing.
import * as THREE from "three";
import { box, capsule, cone, cyl, merge, rbox, sphere, torus, blob, shade } from "./kit";
import type { RunnerDef, WorldDef } from "./data";

const J = (x = 0, y = 0, z = 0, parent?: THREE.Object3D) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent?.add(o); return o; };
const damp = (a: number, b: number, k: number) => a + (b - a) * k;

export type Move = "idle" | "run" | "jump" | "slide" | "stumble" | "fall" | "zip" | "cart" | "surf" | "glide" | "cheer" | "caught";
export interface Pose { move: Move; phase: number; air: number; lean: number; shoot: number; throwT: number; speed: number; t: number }

interface Joints { [k: string]: { x: number; y: number; z: number } }
const JOINTS = ["root", "hips", "torso", "head", "armL", "armR", "foreL", "foreR", "thighL", "thighR", "shinL", "shinR", "footL", "footR"] as const;
type JN = (typeof JOINTS)[number];

export class RunnerRig {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private j: Record<JN, THREE.Object3D>;
  private cur: Joints = {}; private hipY = 0.98;
  private scarf: THREE.Object3D[] = []; private tail: THREE.Object3D | null = null; private tailV = 0; private scarfA = 0;
  private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = [];
  private glowMat: THREE.MeshBasicMaterial;
  readonly wings: THREE.Group; readonly board: THREE.Group; readonly handle: THREE.Group; readonly cart: THREE.Group;
  readonly muzzle: THREE.Object3D; readonly hand: THREE.Object3D;
  constructor(def: RunnerDef, lite: boolean) {
    const mat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
    this.glowMat = new THREE.MeshBasicMaterial({ color: "#7AF2FF", toneMapped: false });
    this.mats.push(mat, this.glowMat);
    const mesh = (g: THREE.BufferGeometry, parent: THREE.Object3D, m: THREE.Material = mat) => { const o = new THREE.Mesh(g, m); o.castShadow = true; parent.add(o); this.geos.push(g); return o; };
    const b = def.build, S = def.skin, D = shade(def.pants, 0.8);
    this.group.add(this.body);
    const root = J(0, 0, 0, this.body);
    const hips = J(0, this.hipY, 0, root);
    const torso = J(0, 0.06, 0, hips);
    const head = J(0, 0.56, 0.01, torso);
    const armL = J(-0.235 * b, 0.47, 0, torso), armR = J(0.235 * b, 0.47, 0, torso);
    const foreL = J(0, -0.29, 0, armL), foreR = J(0, -0.29, 0, armR);
    const thighL = J(-0.11 * b, -0.02, 0, hips), thighR = J(0.11 * b, -0.02, 0, hips);
    const shinL = J(0, -0.45, 0, thighL), shinR = J(0, -0.45, 0, thighR);
    const footL = J(0, -0.44, 0, shinL), footR = J(0, -0.44, 0, shinR);
    this.j = { root, hips, torso, head, armL, armR, foreL, foreR, thighL, thighR, shinL, shinR, footL, footR };
    for (const k of JOINTS) this.cur[k] = { x: 0, y: 0, z: 0 };
    // pelvis and belt with a satchel on the hip
    mesh(merge([rbox(0.34 * b, 0.2, 0.22, 0.07, def.pants, 0, -0.02, 0), box(0.36 * b, 0.06, 0.24, shade(def.boots, 0.9), 0, 0.07, 0), box(0.08, 0.06, 0.03, "#E8C24A", 0, 0.07, 0.125), rbox(0.14, 0.16, 0.1, 0.03, shade(def.top, 0.75), -0.2 * b, -0.03, -0.02)]), hips);
    // torso: jacket, shirt panel, collar, strap across the chest, a small backpack
    mesh(merge([
      rbox(0.4 * b, 0.5, 0.25, 0.09, def.top, 0, 0.27, 0),
      rbox(0.2 * b, 0.36, 0.04, 0.02, def.top2, 0, 0.3, 0.115),
      box(0.05, 0.56, 0.03, shade(def.boots, 1.1), 0, 0.27, 0.13, 0, 0, 0.62),
      rbox(0.3 * b, 0.3, 0.13, 0.05, shade(def.top, 0.7), 0, 0.3, -0.17),
      rbox(0.26 * b, 0.08, 0.1, 0.03, shade(def.top, 0.6), 0, 0.46, -0.17),
      cyl(0.075, 0.09, 0.09, 8, S, 0, 0.52, 0),
    ]), torso);
    // scarf: wrap and two trailing tails (springy, see pose)
    mesh(torus(0.11, 0.05, def.scarf, 0, 0.5, 0, Math.PI / 2, 0, 0, 12), torso);
    for (let k = 0; k < 2; k++) {
      const p = J(0.04 - k * 0.08, 0.49, -0.12, torso); this.scarf.push(p);
      mesh(merge([box(0.09, 0.03, 0.26, def.scarf, 0, 0, -0.13), box(0.1, 0.031, 0.04, shade(def.scarf, 0.75), 0, 0, -0.24)]), p);
    }
    // head: face, eyes, brows, nose, ears, hair and hat
    const hp: THREE.BufferGeometry[] = [rbox(0.24, 0.27, 0.25, 0.1, S, 0, 0.13, 0), sphere(0.03, S, -0.125, 0.12, 0, 0.6, 1, 1, 6), sphere(0.03, S, 0.125, 0.12, 0, 0.6, 1, 1, 6), box(0.04, 0.05, 0.04, shade(S, 0.92), 0, 0.1, 0.13)];
    for (const sx of [-1, 1]) { hp.push(sphere(0.026, "#1A1420", sx * 0.055, 0.15, 0.118, 1, 1.2, 0.6, 6), sphere(0.009, "#FFFFFF", sx * 0.05, 0.162, 0.13, 1, 1, 1, 4), box(0.06, 0.014, 0.02, shade(def.hair, 0.9), sx * 0.055, 0.195, 0.122, 0, 0, sx * -0.12)); }
    hp.push(box(0.06, 0.012, 0.012, "#8A3A3A", 0, 0.058, 0.124));
    const H = def.hair, hs = def.hairStyle;
    if (hs !== "bald") hp.push(rbox(0.26, 0.12, 0.27, 0.06, H, 0, 0.25, -0.01));
    if (hs === "short" || hs === "pony" || hs === "bun" || hs === "braid" || hs === "long") hp.push(rbox(0.26, 0.18, 0.08, 0.04, H, 0, 0.17, -0.11));
    if (hs === "bun") hp.push(sphere(0.07, H, 0, 0.3, -0.1));
    if (hs === "long") hp.push(rbox(0.25, 0.32, 0.06, 0.03, H, 0, 0.03, -0.12));
    if (hs === "spiky") for (let k = 0; k < 7; k++) hp.push(cone(0.04, 0.12, 5, H, -0.09 + (k % 4) * 0.06, 0.32, -0.06 + Math.floor(k / 4) * 0.08, -0.4 + (k % 2) * 0.2, 0, -0.3 + (k % 4) * 0.2));
    if (hs === "mohawk") hp.push(box(0.04, 0.12, 0.26, H, 0, 0.33, -0.02));
    if (hs === "braid") for (let k = 0; k < 5; k++) hp.push(sphere(0.035 - k * 0.003, H, 0, 0.12 - k * 0.06, -0.15 - k * 0.012));
    const hat = def.hat;
    if (hat === "goggles") { hp.push(box(0.27, 0.035, 0.27, "#3A2A1E", 0, 0.24, 0)); for (const sx of [-1, 1]) hp.push(cyl(0.045, 0.045, 0.04, 10, "#C8A86A", sx * 0.055, 0.25, 0.125, Math.PI / 2, 0, 0), cyl(0.034, 0.034, 0.042, 10, "#5AD2E8", sx * 0.055, 0.25, 0.13, Math.PI / 2, 0, 0)); }
    if (hat === "helmet") { hp.push(sphere(0.165, def.top2, 0, 0.24, 0, 1, 0.75, 1.05, 12), cyl(0.2, 0.2, 0.02, 14, def.top2, 0, 0.2, 0.02), cyl(0.035, 0.035, 0.04, 8, "#FFF2A2", 0, 0.29, 0.15, Math.PI / 2, 0, 0)); }
    if (hat === "hood") hp.push(sphere(0.175, def.top, 0, 0.18, -0.03, 1, 1.1, 1.1, 12), torus(0.15, 0.03, "#FFFFFF", 0, 0.16, 0.08, 0, 0, 0, 14));
    if (hat === "wide") hp.push(cyl(0.3, 0.3, 0.02, 18, shade(def.top, 0.8), 0, 0.27, 0), cyl(0.13, 0.15, 0.13, 14, shade(def.top, 0.8), 0, 0.34, 0), cyl(0.155, 0.155, 0.03, 14, def.top2, 0, 0.3, 0));
    if (hat === "visor") hp.push(box(0.27, 0.06, 0.04, "#1A1A2A", 0, 0.16, 0.12));
    if (hat === "band") hp.push(box(0.27, 0.04, 0.27, def.scarf, 0, 0.22, 0), box(0.04, 0.03, 0.14, def.scarf, 0.04, 0.2, -0.18, 0.4, 0, 0));
    if (hat === "captain") hp.push(cyl(0.16, 0.18, 0.12, 14, def.top, 0, 0.32, 0), cyl(0.26, 0.26, 0.02, 18, def.top, 0, 0.26, 0), torus(0.17, 0.012, def.top2, 0, 0.3, 0, Math.PI / 2, 0, 0, 18), box(0.08, 0.06, 0.01, def.top2, 0, 0.33, 0.18));
    mesh(merge(hp), head);
    if (hat === "visor") mesh(box(0.25, 0.04, 0.02, "#FFFFFF", 0, 0.16, 0.142), head, this.glowMat);
    if (hs === "pony") { const t = J(0, 0.24, -0.13, head); this.tail = t; mesh(merge([capsule(0.045, 0.16, H, 0, -0.12, -0.02), sphere(0.04, H, 0, -0.24, -0.03)]), t); }
    // arms: sleeves, forearms, hands; the right wrist wears the blaster gauntlet
    for (const [arm, fore, sx] of [[armL, foreL, -1], [armR, foreR, 1]] as const) {
      mesh(merge([sphere(0.075 * b, def.top, 0, 0, 0), capsule(0.062 * b, 0.18, def.top, 0, -0.15, 0)]), arm);
      const fp: THREE.BufferGeometry[] = [capsule(0.054, 0.15, S, 0, -0.12, 0), sphere(0.058, S, 0, -0.27, 0.01, 0.9, 1, 1.1)];
      if (sx === 1) fp.push(cyl(0.078, 0.07, 0.15, 10, "#3A3A4A", 0, -0.15, 0), box(0.05, 0.05, 0.12, "#C8A86A", 0.05, -0.15, 0.04));
      else fp.push(cyl(0.064, 0.064, 0.05, 10, def.top2, 0, -0.2, 0));
      mesh(merge(fp), fore);
    }
    mesh(torus(0.078, 0.014, "#FFFFFF", 0, -0.1, 0, Math.PI / 2, 0, 0, 12), foreR, this.glowMat);
    this.muzzle = J(0.02, -0.18, 0.1, foreR);
    this.hand = J(0, -0.27, 0.02, foreL);
    // legs: trousers, knee pads, boots with a sole
    for (const [th, sh, ft] of [[thighL, shinL, footL], [thighR, shinR, footR]] as const) {
      mesh(capsule(0.088 * b, 0.32, def.pants, 0, -0.22, 0), th);
      mesh(merge([capsule(0.072 * b, 0.3, def.pants, 0, -0.21, 0), rbox(0.11, 0.1, 0.08, 0.03, D, 0, -0.02, 0.05)]), sh);
      mesh(merge([rbox(0.13, 0.13, 0.25, 0.04, def.boots, 0, -0.03, 0.05), box(0.135, 0.035, 0.27, shade(def.boots, 0.5), 0, -0.095, 0.05), box(0.13, 0.04, 0.05, shade(def.boots, 1.3), 0, 0.02, 0.15)]), ft);
    }
    // the set-piece props the runner carries: glide wings, a river board, a zip-line handle, a mine cart
    this.wings = new THREE.Group(); torso.add(this.wings); this.wings.position.set(0, 0.36, -0.2); this.wings.visible = false;
    for (const sx of [-1, 1]) {
      const w = new THREE.Group(); w.position.x = sx * 0.1; this.wings.add(w);
      const pts: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 5; k++) pts.push(box(0.75 - k * 0.1, 0.02, 0.22, k % 2 ? "#E8DCF8" : "#B07AFF", sx * (0.4 + k * 0.02), -k * 0.03, -0.05 - k * 0.12, 0, sx * (0.1 + k * 0.12), sx * -0.12));
      pts.push(cyl(0.02, 0.02, 0.9, 6, "#5A3A2A", sx * 0.45, 0.02, 0, 0, 0, Math.PI / 2));
      mesh(merge(pts), w);
    }
    this.board = new THREE.Group(); this.body.add(this.board); this.board.visible = false;
    mesh(merge([rbox(0.7, 0.08, 1.7, 0.04, "#C87A3A", 0, 0.04, 0.1), box(0.5, 0.085, 0.12, "#2EC8C0", 0, 0.045, 0.6)]), this.board);
    this.handle = new THREE.Group(); this.body.add(this.handle); this.handle.visible = false;
    mesh(merge([cyl(0.025, 0.025, 0.6, 8, "#3A3A4A", 0, 2.12, 0, 0, 0, Math.PI / 2), cyl(0.04, 0.04, 0.24, 8, "#C8A86A", 0, 2.28, 0), torus(0.07, 0.025, "#C8A86A", 0, 2.42, 0, 0, Math.PI / 2, 0, 10)]), this.handle);
    this.cart = new THREE.Group(); this.group.add(this.cart); this.cart.visible = false;
    const cartGeo = merge([
      rbox(1.15, 0.12, 1.7, 0.04, "#5A3A22", 0, 0.42, 0),
      rbox(1.15, 0.62, 0.1, 0.04, "#7A4A2A", 0, 0.75, 0.8), rbox(1.15, 0.62, 0.1, 0.04, "#7A4A2A", 0, 0.75, -0.8),
      rbox(0.1, 0.62, 1.7, 0.04, "#7A4A2A", 0.58, 0.75, 0), rbox(0.1, 0.62, 1.7, 0.04, "#7A4A2A", -0.58, 0.75, 0),
      box(1.22, 0.08, 1.78, "#3A3A44", 0, 1.08, 0), box(1.22, 0.08, 1.78, "#3A3A44", 0, 0.5, 0),
      ...[[-0.45, 0.6], [0.45, 0.6], [-0.45, -0.6], [0.45, -0.6]].map(([x, z]) => cyl(0.2, 0.2, 0.12, 12, "#2A2A30", x, 0.26, z, 0, 0, Math.PI / 2)),
    ]);
    mesh(cartGeo, this.cart);
    this.setGlow("#7AF2FF");
  }
  setGlow(col: string) { this.glowMat.color.set(col); }
  /** pose the rig for this frame (dt for smoothing) */
  pose(p: Pose, dt: number) {
    const k = Math.min(1, dt * 16), kk = Math.min(1, dt * 9);
    const T = this.cur, j = this.j, ph = p.phase, s = Math.sin(ph), c = Math.cos(ph), sp = Math.min(1.3, p.speed / 14);
    // target angles (x: forward/back swing, z: side)
    const tg: Joints = {};
    for (const n of JOINTS) tg[n] = { x: 0, y: 0, z: 0 };
    let hipY = this.hipY, rootRx = 0; const rootRz = -p.lean * 0.3;
    const run = () => {
      tg.thighL.x = -0.95 * s * sp; tg.thighR.x = 0.95 * s * sp;
      tg.shinL.x = 0.25 + 1.35 * Math.pow(Math.max(0, c), 1.4) * sp; tg.shinR.x = 0.25 + 1.35 * Math.pow(Math.max(0, -c), 1.4) * sp;
      tg.footL.x = -0.2 + 0.5 * Math.max(0, -s); tg.footR.x = -0.2 + 0.5 * Math.max(0, s);
      tg.armL.x = 0.85 * s * sp; tg.armR.x = -0.85 * s * sp; tg.armL.z = -0.12; tg.armR.z = 0.12;
      tg.foreL.x = -1.25 - 0.3 * Math.max(0, -s); tg.foreR.x = -1.25 - 0.3 * Math.max(0, s);
      tg.torso.x = 0.2 + sp * 0.08; tg.torso.y = 0.16 * s; tg.head.x = -0.16; tg.head.y = -0.1 * s;
      hipY = this.hipY - 0.03 + 0.06 * Math.abs(c);
    };
    switch (p.move) {
      case "idle": tg.armL.z = -0.1; tg.armR.z = 0.1; tg.foreL.x = -0.3; tg.foreR.x = -0.3; tg.torso.x = 0.04 + Math.sin(p.t * 1.6) * 0.02; hipY = this.hipY - 0.01 + Math.sin(p.t * 1.6) * 0.008; tg.head.y = Math.sin(p.t * 0.7) * 0.3; break;
      case "run": run(); break;
      case "jump": {
        const a = p.air;
        // take-off stretch, tuck at the top, reach for the ground
        const tuck = Math.sin(Math.min(1, a) * Math.PI);
        tg.thighL.x = -0.5 - 0.9 * tuck; tg.thighR.x = 0.1 - 1.1 * tuck; tg.shinL.x = 0.3 + 1.5 * tuck; tg.shinR.x = 0.5 + 1.6 * tuck;
        tg.armL.x = -2.2 * tuck - 0.3; tg.armR.x = -1.6 * tuck; tg.armL.z = -0.5; tg.armR.z = 0.5; tg.foreL.x = -0.6; tg.foreR.x = -0.6;
        tg.torso.x = 0.3 - 0.25 * tuck; hipY = this.hipY + 0.05; rootRx = 0.05;
        break;
      }
      case "slide": {
        hipY = 0.42; rootRx = -0.12;
        tg.thighL.x = -1.45; tg.shinL.x = 0.1; tg.footL.x = 0.4; tg.thighR.x = 0.25; tg.shinR.x = 1.9; tg.footR.x = 0.3;
        tg.torso.x = -0.45; tg.head.x = 0.35; tg.armL.x = 0.6; tg.armL.z = -0.9; tg.armR.x = -0.5; tg.armR.z = 0.6; tg.foreL.x = -0.4; tg.foreR.x = -0.8;
        break;
      }
      case "stumble": run(); tg.torso.x = 0.7; tg.armL.x = -2.4 + Math.sin(p.t * 22) * 0.6; tg.armR.x = -2.2 + Math.cos(p.t * 20) * 0.6; tg.armL.z = -0.8; tg.armR.z = 0.8; tg.head.x = 0.2; break;
      case "fall": case "caught": tg.armL.x = -2.8; tg.armR.x = -2.6; tg.armL.z = -0.6 + Math.sin(p.t * 9) * 0.4; tg.armR.z = 0.6 - Math.sin(p.t * 9) * 0.4; tg.thighL.x = -0.6 + Math.sin(p.t * 8) * 0.5; tg.thighR.x = 0.3 - Math.sin(p.t * 8) * 0.5; tg.shinL.x = 0.8; tg.shinR.x = 0.8; tg.torso.x = -0.3; rootRx = p.move === "fall" ? -0.4 : 0.6; break;
      case "zip": {
        hipY = this.hipY - 0.12; tg.armL.x = -3.05; tg.armR.x = -3.05; tg.armL.z = 0.18; tg.armR.z = -0.18; tg.foreL.x = -0.15; tg.foreR.x = -0.15;
        tg.thighL.x = -0.5 + Math.sin(p.t * 2.2) * 0.25; tg.thighR.x = -0.3 - Math.sin(p.t * 2.2) * 0.25; tg.shinL.x = 0.9; tg.shinR.x = 0.6; tg.torso.x = 0.08; rootRx = Math.sin(p.t * 2.2) * 0.08;
        break;
      }
      case "cart": hipY = 0.86; tg.thighL.x = -1.5; tg.thighR.x = -1.5; tg.shinL.x = 1.9; tg.shinR.x = 1.9; tg.footL.x = -0.3; tg.footR.x = -0.3; tg.torso.x = 0.45; tg.armL.x = -1.3; tg.armR.x = -1.3; tg.armL.z = -0.35; tg.armR.z = 0.35; tg.foreL.x = -0.4; tg.foreR.x = -0.4; tg.head.x = -0.35; break;
      case "surf": hipY = this.hipY - 0.2; tg.thighL.x = -0.7; tg.shinL.x = 0.9; tg.thighR.x = 0.45; tg.shinR.x = 0.9; tg.torso.x = 0.25; tg.torso.y = -0.5; tg.head.y = 0.5; tg.armL.z = -1.2; tg.armR.z = 1.2; tg.armL.x = -0.3 + Math.sin(p.t * 2) * 0.1; tg.foreL.x = -0.3; tg.foreR.x = -0.3; break;
      case "glide": rootRx = 1.15; tg.armL.z = -1.45; tg.armR.z = 1.45; tg.armL.x = -0.2; tg.armR.x = -0.2; tg.thighL.x = 0.15 + Math.sin(p.t * 3) * 0.1; tg.thighR.x = 0.1 - Math.sin(p.t * 3) * 0.1; tg.shinL.x = 0.3; tg.shinR.x = 0.3; tg.head.x = -1.0; break;
      case "cheer": tg.armL.x = -2.9; tg.armR.x = -2.9; tg.armL.z = -0.4 + Math.sin(p.t * 8) * 0.15; tg.armR.z = 0.4 - Math.sin(p.t * 8) * 0.15; tg.foreL.x = -0.3; tg.foreR.x = -0.3; hipY = this.hipY + Math.abs(Math.sin(p.t * 6)) * 0.1; tg.torso.x = -0.1; break;
    }
    // the gun arm snaps forward to shoot; the other arm throws bombs
    if (p.shoot > 0 && (p.move === "run" || p.move === "jump" || p.move === "surf" || p.move === "cart" || p.move === "zip" || p.move === "glide")) {
      const w = Math.min(1, p.shoot);
      tg.armR.x = tg.armR.x * (1 - w) + (p.move === "zip" ? -3.0 : p.move === "glide" ? -2.4 : -1.45) * w; tg.armR.z = tg.armR.z * (1 - w) + 0.05 * w; tg.foreR.x = tg.foreR.x * (1 - w) + -0.12 * w;
      tg.torso.y = tg.torso.y * (1 - w) - 0.18 * w;
    }
    if (p.throwT > 0) { const a = 1 - p.throwT; tg.armL.x = a < 0.4 ? -2.8 * (a / 0.4) : -2.8 + (a - 0.4) * 4.2; tg.foreL.x = -0.6; tg.armL.z = -0.3; }
    // smooth into the targets
    for (const n of JOINTS) { const a = T[n], b = tg[n], q = n === "torso" || n === "head" ? kk : k; a.x = damp(a.x, b.x, q); a.y = damp(a.y, b.y, q); a.z = damp(a.z, b.z, q); j[n].rotation.set(a.x, a.y, a.z); }
    j.hips.position.y = damp(j.hips.position.y, hipY, k);
    j.root.rotation.x = damp(j.root.rotation.x, rootRx, kk); j.root.rotation.z = damp(j.root.rotation.z, rootRz, kk);
    if (p.move === "fall") j.root.rotation.y += dt * 4;
    else j.root.rotation.y = damp(j.root.rotation.y, 0, kk);
    // scarf tails and ponytail: trail behind and flap with speed
    this.scarfA = damp(this.scarfA, 0.35 + sp * 0.9, Math.min(1, dt * 4));
    for (let i = 0; i < this.scarf.length; i++) { const sc = this.scarf[i]; sc.rotation.x = this.scarfA * -0.9 + Math.sin(p.t * 14 + i * 1.7) * 0.18 * sp; sc.rotation.y = Math.sin(p.t * 9 + i) * 0.25 * sp; }
    if (this.tail) { this.tailV = damp(this.tailV, -0.4 - sp * 0.6 + (p.move === "jump" ? 0.6 : 0), Math.min(1, dt * 6)); this.tail.rotation.x = this.tailV + Math.sin(p.t * 12) * 0.12 * sp; this.tail.rotation.z = Math.sin(p.t * 7) * 0.15 * sp; }
    // props
    this.wings.visible = p.move === "glide"; this.board.visible = p.move === "surf"; this.handle.visible = p.move === "zip"; this.cart.visible = p.move === "cart";
    if (this.wings.visible) for (let i = 0; i < 2; i++) this.wings.children[i].rotation.z = (i ? 1 : -1) * (0.05 + Math.sin(p.t * 3.2) * 0.06);
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}

// ---------------------------------------------------------------- the Sunfang colossus
/** a giant stone-and-gold jaguar: carved plates, a gold sun crest, glowing eyes and veins, a jaw that roars open */
export class ColossusRig {
  readonly group = new THREE.Group();
  private body: THREE.Object3D; private head: THREE.Object3D; private jaw: THREE.Object3D;
  private legs: { up: THREE.Object3D; low: THREE.Object3D; ph: number; front: boolean }[] = [];
  private tail: THREE.Object3D[] = [];
  private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = [];
  readonly eyes: THREE.MeshBasicMaterial;
  constructor(lite: boolean, col = "#B8A27A", col2 = "#5A4A36", gold = "#E8B83A", glow = "#FFD23A") {
    const mat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.08 });
    const goldM = lite ? new THREE.MeshLambertMaterial({ color: gold, emissive: shade(gold, 0.35) }) : new THREE.MeshStandardMaterial({ color: gold, metalness: 0.75, roughness: 0.3, emissive: shade(gold, 0.25) });
    this.eyes = new THREE.MeshBasicMaterial({ color: glow, toneMapped: false });
    this.mats.push(mat, goldM, this.eyes);
    const add = (g: THREE.BufferGeometry, p: THREE.Object3D, m: THREE.Material = mat) => { const o = new THREE.Mesh(g, m); o.castShadow = true; p.add(o); this.geos.push(g); return o; };
    const dark = shade(col, 0.72);
    this.body = J(0, 2.3, 0, this.group);
    add(merge([
      rbox(2.3, 1.9, 3.4, 0.5, col, 0, 0, 0), rbox(2.1, 1.7, 1.6, 0.45, shade(col, 1.06), 0, 0.15, 1.3), rbox(1.9, 1.5, 1.4, 0.4, dark, 0, -0.05, -1.5),
      ...[-1, 0, 1].map((k) => rbox(0.9, 0.3, 0.7, 0.12, col2, 0, 1.0, k * 1.0)),
      ...[-1.2, -0.4, 0.4, 1.2].flatMap((z) => [box(0.12, 0.9, 0.5, dark, -1.16, -0.1, z), box(0.12, 0.9, 0.5, dark, 1.16, -0.1, z)]),
    ]), this.body);
    add(merge([...[-1, 0, 1].map((k) => cone(0.28, 0.55, 4, gold, 0, 1.35, k * 1.0, 0, Math.PI / 4, 0)), torus(1.0, 0.12, gold, 0, 0.3, 1.95, 0, 0, 0, 18)]), this.body, goldM);
    // head with a gold sun crest, ears, brow and snout; the jaw is its own joint
    this.head = J(0, 0.6, 2.2, this.body);
    add(merge([
      rbox(1.7, 1.35, 1.6, 0.4, col, 0, 0.3, 0.3), rbox(1.1, 0.7, 1.0, 0.25, shade(col, 1.1), 0, 0.05, 1.2), rbox(1.8, 0.28, 0.5, 0.1, dark, 0, 0.78, 0.85),
      cone(0.3, 0.6, 4, dark, -0.62, 1.15, 0.0, 0, 0, 0.3), cone(0.3, 0.6, 4, dark, 0.62, 1.15, 0.0, 0, 0, -0.3),
      box(0.3, 0.2, 0.2, "#1A1414", 0, 0.12, 1.72),
    ]), this.head);
    const crest: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) { const a = -1.2 + k * 0.3; crest.push(box(0.22, 1.1, 0.12, gold, Math.sin(a) * 0.9, 1.0 + Math.cos(a) * 0.9, -0.35, 0, 0, -a)); }
    crest.push(cyl(0.5, 0.5, 0.16, 16, gold, 0, 1.0, -0.3, Math.PI / 2, 0, 0));
    add(merge(crest), this.head, goldM);
    add(merge([sphere(0.16, "#FFFFFF", -0.42, 0.5, 1.1, 1.3, 0.8, 0.6), sphere(0.16, "#FFFFFF", 0.42, 0.5, 1.1, 1.3, 0.8, 0.6)]), this.head, this.eyes);
    this.jaw = J(0, -0.25, 0.5, this.head);
    add(merge([rbox(1.1, 0.35, 1.2, 0.15, dark, 0, -0.1, 0.55)]), this.jaw);
    add(merge([cone(0.09, 0.4, 5, gold, -0.35, 0.18, 1.05, Math.PI, 0, 0), cone(0.09, 0.4, 5, gold, 0.35, 0.18, 1.05, Math.PI, 0, 0), cone(0.1, 0.45, 5, gold, -0.35, -0.75, 1.55, 0, 0, 0), cone(0.1, 0.45, 5, gold, 0.35, -0.75, 1.55, 0, 0, 0)]), this.jaw, goldM);
    // legs (rotary gallop) and a tail of carved rings
    const legDef: [number, number, boolean, number][] = [[-0.85, 1.25, true, 0], [0.85, 1.25, true, 0.35], [-0.85, -1.3, false, 1.6], [0.85, -1.3, false, 1.95]];
    for (const [x, z, front, ph] of legDef) {
      const up = J(x, -0.2, z, this.body);
      add(rbox(0.7, 1.5, 0.8, 0.22, front ? col : dark, 0, -0.7, 0), up);
      const low = J(0, -1.4, 0, up);
      add(merge([rbox(0.55, 1.1, 0.6, 0.18, shade(col, 0.9), 0, -0.5, 0), rbox(0.75, 0.32, 0.95, 0.12, col2, 0, -1.05, 0.15)]), low);
      add(merge([0, 1, 2].map((k) => cone(0.07, 0.25, 4, gold, -0.22 + k * 0.22, -1.1, 0.68, Math.PI / 2, 0, 0))), low, goldM);
      this.legs.push({ up, low, ph, front });
    }
    let parent: THREE.Object3D = J(0, 0.5, -2.0, this.body);
    for (let k = 0; k < 6; k++) {
      const seg = J(0, 0, k === 0 ? 0 : -0.62, parent); this.tail.push(seg);
      add(merge([rbox(0.42 - k * 0.04, 0.42 - k * 0.04, 0.66, 0.15, k % 2 ? dark : col, 0, 0, -0.3)]), seg);
      parent = seg;
    }
    this.group.scale.setScalar(1.05);
  }
  /** gallop: speed in m/s; roar 0..1 opens the jaw */
  animate(t: number, gait: number, roar: number) {
    const ph = gait;
    this.body.position.y = 2.3 + Math.abs(Math.sin(ph)) * 0.35; this.body.rotation.x = Math.sin(ph) * 0.12;
    for (const l of this.legs) { const a = ph + l.ph * Math.PI; l.up.rotation.x = Math.sin(a) * (l.front ? 0.75 : 0.85); l.low.rotation.x = (l.front ? -0.1 : 0.35) + Math.max(0, Math.cos(a)) * (l.front ? -0.9 : 0.9); }
    this.head.rotation.x = -Math.sin(ph) * 0.1 - roar * 0.35; this.head.rotation.y = Math.sin(t * 0.7) * 0.08;
    this.jaw.rotation.x = 0.06 + roar * 0.75 + Math.max(0, Math.sin(t * 2.3)) * 0.04;
    for (let k = 0; k < this.tail.length; k++) { this.tail[k].rotation.y = Math.sin(t * 3 - k * 0.6) * 0.22; this.tail[k].rotation.x = 0.12 + Math.sin(ph - k * 0.4) * 0.08; }
  }
  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}

// ---------------------------------------------------------------- foes
export type FoeKind = "guardian" | "raider" | "flyer" | "totem" | "roller";
/** shared geometry per world for every foe kind, built once; each foe is a small group of meshes using it */
export class FoeKit {
  private geos: THREE.BufferGeometry[] = []; readonly mat: THREE.Material; readonly glow: THREE.MeshBasicMaterial;
  readonly g: Record<string, THREE.BufferGeometry> = {};
  constructor(w: WorldDef, lite: boolean) {
    const F = w.foes, b = F.body, t = F.trim, P = w.path;
    this.mat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.08 });
    this.glow = new THREE.MeshBasicMaterial({ color: F.eye, toneMapped: false });
    const G = (k: string, g: THREE.BufferGeometry) => { this.g[k] = g; this.geos.push(g); };
    // guardian: a carved warrior of stone with a shield and a club
    G("gBody", merge([rbox(0.9, 1.0, 0.6, 0.18, b, 0, 1.45, 0), rbox(0.7, 0.45, 0.5, 0.12, shade(b, 0.85), 0, 0.85, 0), rbox(1.05, 0.22, 0.55, 0.08, t, 0, 1.95, 0), rbox(0.55, 0.55, 0.55, 0.16, b, 0, 2.3, 0.02), box(0.6, 0.1, 0.3, t, 0, 2.55, 0.12), cone(0.12, 0.35, 4, t, 0, 2.75, 0)]));
    G("gEye", merge([box(0.12, 0.06, 0.04, "#fff", -0.12, 2.33, 0.29), box(0.12, 0.06, 0.04, "#fff", 0.12, 2.33, 0.29), box(0.22, 0.06, 0.04, "#fff", 0, 1.5, 0.31)]));
    G("gLeg", merge([rbox(0.3, 0.75, 0.32, 0.1, shade(b, 0.8), 0, -0.38, 0), rbox(0.36, 0.18, 0.46, 0.06, t, 0, -0.78, 0.06)]));
    G("gArm", merge([rbox(0.28, 0.7, 0.28, 0.1, shade(b, 0.9), 0, -0.3, 0), sphere(0.2, t, 0, -0.7, 0)]));
    G("gClub", merge([cyl(0.06, 0.08, 1.0, 6, "#6A4A2A", 0, -0.6, 0.25, 0.4, 0, 0), blob(0.22, t, 0, -1.05, 0.45, 1, 1.4, 1)]));
    G("gShield", merge([cyl(0.42, 0.42, 0.1, 12, t, 0, -0.35, 0.18, Math.PI / 2, 0, 0), cyl(0.18, 0.18, 0.12, 10, P.accent, 0, -0.35, 0.2, Math.PI / 2, 0, 0)]));
    // raider: a masked thief with a sack of bombs
    G("rBody", merge([rbox(0.5, 0.65, 0.32, 0.12, shade(t, 1.4), 0, 1.15, 0), rbox(0.36, 0.38, 0.36, 0.12, "#C8906A", 0, 1.68, 0), box(0.4, 0.14, 0.38, "#1A1A1A", 0, 1.72, 0.01), box(0.44, 0.08, 0.42, shade(b, 0.7), 0, 1.88, 0), rbox(0.36, 0.4, 0.3, 0.12, "#8A6A3A", 0.05, 1.2, -0.28)]));
    G("rLeg", merge([capsule(0.08, 0.5, "#3A3A4A", 0, -0.3, 0), box(0.14, 0.1, 0.24, "#2A1A1A", 0, -0.6, 0.05)]));
    // flyer: body and a pair of flapping wings (each wing is its own mesh)
    G("fBody", merge([sphere(0.32, b, 0, 0, 0, 0.9, 0.85, 1.2), sphere(0.2, shade(b, 1.1), 0, 0.1, 0.32), cone(0.07, 0.22, 4, t, 0, 0.06, 0.55, Math.PI / 2, 0, 0), cone(0.06, 0.2, 4, t, -0.1, 0.32, 0.25, -0.3, 0, 0.3), cone(0.06, 0.2, 4, t, 0.1, 0.32, 0.25, -0.3, 0, -0.3)]));
    for (const [nm, sx] of [["fWingR", 1], ["fWingL", -1]] as const) G(nm, merge([box(0.85, 0.03, 0.42, shade(b, 0.8), sx * 0.45, 0, 0), box(0.5, 0.03, 0.26, t, sx * 0.95, -0.02, -0.06, 0, sx * 0.3, 0)]));
    G("fEye", merge([sphere(0.05, "#fff", -0.08, 0.16, 0.48), sphere(0.05, "#fff", 0.08, 0.16, 0.48)]));
    // totem: stacked carved faces on a pedestal that spits darts
    G("tBody", merge([rbox(1.3, 0.5, 1.3, 0.1, t, 0, 0.25, 0), rbox(0.9, 0.9, 0.9, 0.12, b, 0, 0.95, 0), rbox(0.95, 0.85, 0.95, 0.12, shade(b, 0.88), 0, 1.85, 0), rbox(1.0, 0.3, 1.0, 0.08, t, 0, 2.4, 0), cone(0.35, 0.6, 4, t, 0, 2.85, 0, 0, Math.PI / 4, 0), box(0.5, 0.18, 0.1, "#1A1414", 0, 1.65, 0.48), box(0.5, 0.18, 0.1, "#1A1414", 0, 0.75, 0.46)]));
    G("tEye", merge([box(0.18, 0.12, 0.05, "#fff", -0.2, 2.05, 0.49), box(0.18, 0.12, 0.05, "#fff", 0.2, 2.05, 0.49), box(0.18, 0.12, 0.05, "#fff", -0.2, 1.1, 0.47), box(0.18, 0.12, 0.05, "#fff", 0.2, 1.1, 0.47)]));
    G("dart", merge([cone(0.07, 0.5, 5, t, 0, 0, 0.25, Math.PI / 2, 0, 0), cyl(0.03, 0.03, 0.5, 5, "#6A4A2A", 0, 0, -0.1, Math.PI / 2, 0, 0)]));
    // roller: a boulder (snowball, lava ball, scarab ...) with carved bands
    const rc = w.id === "frost" ? "#F2F6FF" : w.id === "caldera" ? "#3A2A2A" : w.id === "blossom" ? "#E83A3A" : w.id === "necro" ? "#E8742A" : shade(P.trim, 1.2);
    G("roll", merge([blob(1.05, rc, 0, 0, 0, 1, 1, 1, 1), torus(1.0, 0.1, t, 0, 0, 0, 0, Math.PI / 2, 0, 14), torus(1.0, 0.1, t, 0, 0, 0, Math.PI / 2, 0, 0, 14)]));
    G("bomb", merge([sphere(0.22, "#2A2A30", 0, 0, 0), cyl(0.04, 0.05, 0.12, 6, "#8A6A3A", 0, 0.22, 0)]));
  }
  dispose() { for (const g of this.geos) g.dispose(); this.mat.dispose(); this.glow.dispose(); }
}
export class FoeRig {
  readonly group = new THREE.Group(); readonly kind: FoeKind;
  private parts: THREE.Object3D[] = []; private eye: THREE.Mesh | null = null;
  constructor(kind: FoeKind, kit: FoeKit) {
    this.kind = kind;
    const m = (k: string, parent: THREE.Object3D = this.group, mat: THREE.Material = kit.mat) => { const o = new THREE.Mesh(kit.g[k], mat); o.castShadow = kind !== "flyer"; parent.add(o); return o; };
    if (kind === "guardian") {
      m("gBody"); this.eye = m("gEye", this.group, kit.glow);
      for (const sx of [-1, 1]) { const leg = J(sx * 0.2, 0.8, 0, this.group); m("gLeg", leg); this.parts.push(leg); }
      for (const sx of [-1, 1]) { const arm = J(sx * 0.6, 1.85, 0, this.group); m("gArm", arm); m(sx > 0 ? "gClub" : "gShield", arm); this.parts.push(arm); }
    } else if (kind === "raider") {
      m("rBody");
      for (const sx of [-1, 1]) { const leg = J(sx * 0.13, 0.82, 0, this.group); m("rLeg", leg); this.parts.push(leg); }
      const arm = J(0.32, 1.42, 0, this.group); const a = new THREE.Mesh(kit.g.rLeg, kit.mat); a.rotation.x = Math.PI; a.position.y = 0.05; arm.add(a); m("bomb", arm).position.set(0, -0.62, 0); this.parts.push(arm);
    } else if (kind === "flyer") {
      m("fBody"); this.eye = m("fEye", this.group, kit.glow);
      for (const sx of [-1, 1]) { const w = J(sx * 0.2, 0.05, 0, this.group); m(sx > 0 ? "fWingR" : "fWingL", w); this.parts.push(w); }
    } else if (kind === "totem") { m("tBody"); this.eye = m("tEye", this.group, kit.glow); }
    else m("roll");
  }
  animate(t: number, phase: number, attack: number) {
    const p = this.parts;
    if (this.kind === "guardian") { const s = Math.sin(t * 5 + phase); p[0].rotation.x = s * 0.5; p[1].rotation.x = -s * 0.5; p[2].rotation.x = -0.3 - attack * 1.4; p[3].rotation.x = -0.6 - attack * 2.4 + Math.sin(t * 3) * 0.1; this.group.position.y += Math.abs(s) * 0.05; }
    else if (this.kind === "raider") { const s = Math.sin(t * 6 + phase); p[0].rotation.x = s * 0.4; p[1].rotation.x = -s * 0.4; p[2].rotation.x = -0.4 - attack * 2.6; }
    else if (this.kind === "flyer") { const f = Math.sin(t * 16 + phase) * 0.7; p[0].rotation.z = f; p[1].rotation.z = -f; }
    else if (this.kind === "totem" && this.eye) { this.eye.scale.setScalar(1 + attack * 0.3); }
  }
  dispose() { this.group.removeFromParent(); }
}
