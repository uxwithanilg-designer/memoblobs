// Vaultstrike's twelve vault bosses, built from voxel blocks: Mega Blip (a giant Blipbot with shoulder cannons), the
// Neon Hydra (three neon heads on a hovering hull), the Sugar Golem (stacked candy with a lollipop club), the Frost
// Titan (ice shoulders and boulder fists), the Magma Crusher (a lava-cored tank with hammer arms), the Data Sphinx
// (a sandstone lion with glyph eyes), the Vine Colossus (a living tree), the Abyss Angler (a deep-sea fish with a
// lure), the Orbit Sentinel (an armoured eye in spinning rings), the Hollow King (a crowned pumpkin knight), the Prism
// Wyrm (a flying serpent of crystal) and the Overclock (a four-armed clockwork titan with a clock-face core). Each has a
// glowing weak point (double damage), hit spheres for the guns, muzzles for its attacks and its own idle motion.
import * as THREE from "three";
import { box, cone, cyl, merge, shade, sphere, torus } from "@/fang/kit";
import { BOSSES, type BossId } from "./data";

export interface BossRig {
  root: THREE.Group; body: THREE.Group; weak: THREE.Object3D; parts: THREE.Object3D[]; spin: THREE.Object3D[];
  hits: { o: THREE.Object3D; r: number; weak: boolean }[]; muzzles: THREE.Object3D[]; height: number; mat: THREE.MeshLambertMaterial;
  segs: THREE.Object3D[];
}

export function buildBoss(id: BossId, shared: { lit: THREE.MeshLambertMaterial; glow: THREE.MeshBasicMaterial }): BossRig {
  const d = BOSSES[id], c = d.color, c2 = d.color2, gl = d.glow;
  const mat = shared.lit.clone(), gm = shared.glow;
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const parts: THREE.Object3D[] = [], spin: THREE.Object3D[] = [], muzzles: THREE.Object3D[] = [], hits: BossRig["hits"] = [], segs: THREE.Object3D[] = [];
  const M = (g: THREE.BufferGeometry, glow = false) => { const o = new THREE.Mesh(g, glow ? gm : mat); o.castShadow = !glow; return o; };
  const node = (p: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
  const hit = (o: THREE.Object3D, r: number, weak = false) => hits.push({ o, r, weak });
  const muz = (p: THREE.Object3D, x: number, y: number, z: number) => { const m = node(p, x, y, z); muzzles.push(m); return m; };
  let weak: THREE.Object3D = body, height = 6;

  switch (id) {
    case "megablip": case "titan": case "golem": case "king": case "colossus": {
      // a giant biped
      const W = id === "titan" ? 3.6 : id === "golem" ? 3.4 : id === "king" ? 2.6 : 3.2, hipY = id === "king" ? 3.4 : 2.8;
      const legL = node(body, -W * 0.28, hipY, 0), legR = node(body, W * 0.28, hipY, 0); parts.push(legL, legR);
      const legC = id === "colossus" ? "#6A4A2A" : c2;
      for (const l of [legL, legR]) { l.add(M(merge([box(1.1, hipY, 1.2, legC, 0, -hipY / 2, 0), box(1.3, 0.6, 1.6, c, 0, -hipY + 0.3, -0.15)]))); hit(node(l, 0, -hipY / 2, 0), 1.2); }
      const torso = node(body, 0, hipY, 0); parts.push(torso);
      const TH = id === "king" ? 3.2 : 2.8;
      const chest: THREE.BufferGeometry[] = [box(W, TH, 2, c, 0, TH / 2, 0), box(W + 0.1, 0.4, 2.1, c2, 0, TH * 0.75, 0)];
      if (id === "golem") chest.push(box(W * 0.9, 0.5, 2.05, "#FFFFFF", 0, TH * 0.3, 0), box(W * 0.9, 0.35, 2.05, "#7CF0E0", 0, TH * 0.55, 0));
      if (id === "titan") chest.push(cone(0.9, 1.8, 5, "#CFF8FF", -W / 2 - 0.2, TH + 0.5, 0, 0, 0, 0.4), cone(0.9, 1.8, 5, "#CFF8FF", W / 2 + 0.2, TH + 0.5, 0, 0, 0, -0.4));
      if (id === "colossus") for (let k = 0; k < 6; k++) chest.push(box(0.2, TH * 0.8, 0.2, "#3A7A2A", -W / 2 + k * (W / 5), TH * 0.5, -1.05));
      if (id === "king") chest.push(box(W + 0.4, TH * 1.1, 0.2, "#4A1A5A", 0, TH * 0.45, 1.1));
      torso.add(M(merge(chest))); hit(node(torso, 0, TH / 2, 0), W * 0.62);
      const core = node(torso, 0, TH * 0.45, -1.05); core.add(M(merge([box(1, 1, 0.3, gl)]), true)); weak = core; hit(core, 0.8, true);
      const head = node(torso, 0, TH, 0); parts.push(head);
      const HS = id === "megablip" ? 2.4 : id === "golem" ? 2 : 1.6;
      if (id === "king") { head.add(M(merge([box(HS * 1.2, HS, HS * 1.2, "#FF7A1A", 0, HS / 2, 0), box(0.3, 0.5, 0.3, "#3A6A2A", 0, HS + 0.2, 0), box(HS * 1.3, 0.3, HS * 1.3, "#FFD23A", 0, HS + 0.05, 0), ...[-1, 0, 1].map((k) => box(0.3, 0.6, 0.3, "#FFD23A", k * HS * 0.45, HS + 0.45, -HS * 0.55))]))); head.add(M(merge([box(HS * 0.8, 0.2, 0.05, gl, 0, HS * 0.3, -HS * 0.61), box(0.3, 0.3, 0.05, gl, -0.4, HS * 0.62, -HS * 0.61), box(0.3, 0.3, 0.05, gl, 0.4, HS * 0.62, -HS * 0.61)]), true)); }
      else if (id === "golem") { head.add(M(merge([sphere(HS * 0.6, "#FF5AA8", 0, HS * 0.5, 0, 1, 0.8, 1, 8), box(0.3, 0.3, 0.3, "#E83A3A", 0, HS * 1, 0)]))); head.add(M(merge([box(0.35, 0.35, 0.05, gl, -0.4, HS * 0.55, -HS * 0.56), box(0.35, 0.35, 0.05, gl, 0.4, HS * 0.55, -HS * 0.56)]), true)); }
      else if (id === "colossus") { head.add(M(merge([box(HS, HS, HS, "#6A4A2A", 0, HS / 2, 0), ...[0, 1, 2, 3, 4].map((k) => box(1, 0.2, 0.6, "#FF5AA8", Math.cos(k * 1.256) * 0.9, HS + 0.1, Math.sin(k * 1.256) * 0.9, 0, -k * 1.256, 0.3)), box(0.7, 0.4, 0.7, "#FFD23A", 0, HS + 0.15, 0)]))); head.add(M(merge([box(0.3, 0.3, 0.05, gl, -0.35, HS * 0.6, -HS / 2 - 0.03), box(0.3, 0.3, 0.05, gl, 0.35, HS * 0.6, -HS / 2 - 0.03)]), true)); }
      else { head.add(M(merge([box(HS, HS, HS, c, 0, HS / 2, 0), box(HS + 0.1, 0.25, HS + 0.1, c2, 0, HS * 0.9, 0), ...(id === "megablip" ? [box(0.2, 1.2, 0.2, c2, HS * 0.3, HS + 0.6, 0), box(0.4, 0.4, 0.4, gl, HS * 0.3, HS + 1.3, 0)] : [cone(0.4, 1.2, 4, "#CFF8FF", -0.5, HS + 0.5, 0), cone(0.5, 1.6, 4, "#CFF8FF", 0, HS + 0.7, 0), cone(0.4, 1.2, 4, "#CFF8FF", 0.5, HS + 0.5, 0)])]))); head.add(M(merge([box(HS * 0.75, 0.35, 0.05, gl, 0, HS * 0.55, -HS / 2 - 0.03)]), true)); }
      hit(node(head, 0, HS / 2, 0), HS * 0.62, false);
      const armL = node(torso, -W / 2 - 0.5, TH * 0.85, 0), armR = node(torso, W / 2 + 0.5, TH * 0.85, 0); parts.push(armL, armR);
      for (const [a, side] of [[armL, -1], [armR, 1]] as const) {
        const fist = id === "titan" ? box(1.6, 1.6, 1.6, "#CFF8FF", 0, -3.2, 0) : id === "golem" && side === 1 ? merge([box(0.3, 2.6, 0.3, "#FFFFFF", 0, -3.4, -0.4), cyl(1.1, 1.1, 0.5, 12, "#FF5AA8", 0, -4.8, -0.4, Math.PI / 2, 0, 0)]) : box(1.2, 1.1, 1.2, c, 0, -3, 0);
        a.add(M(merge([box(0.9, 2.6, 1, c2, 0, -1.3, 0), box(1, 0.4, 1.1, c, 0, -0.1, 0), fist])));
        if (id === "megablip") a.add(M(merge([box(0.9, 0.9, 1.6, "#2A2A30", side * 0.2, 0.9, -0.2), box(0.5, 0.5, 0.1, gl, side * 0.2, 0.9, -1.05)])));
        if (id === "king" && side === -1) a.add(M(merge([box(0.15, 1.2, 0.15, "#3A3A44", 0, -3.4, -0.4)])), M(merge([box(0.8, 0.9, 0.8, gl, 0, -4.4, -0.4)]), true));
        muz(a, 0, id === "megablip" ? 0.9 : -3, id === "megablip" ? -1.2 : -0.8); hit(node(a, 0, -1.6, 0), 1.2);
      }
      height = hipY + TH + HS;
      break;
    }
    case "crusher": {
      const hull = node(body, 0, 1.6, 0); parts.push(hull);
      hull.add(M(merge([box(5.5, 2.2, 6.5, c, 0, 0, 0), box(5.7, 0.4, 6.7, c2, 0, 0.9, 0), box(6.2, 1.2, 1.8, "#2A2226", 0, -0.9, -2.2), box(6.2, 1.2, 1.8, "#2A2226", 0, -0.9, 2.2), box(3.6, 1.6, 3.6, shade(c, 1.2), 0, 1.8, 0.4)])));
      const core = node(hull, 0, 0.3, -3.3); core.add(M(merge([box(2.6, 1.2, 0.3, gl)]), true)); weak = core; hit(core, 1, true); hit(hull, 3.2);
      for (const side of [-1, 1]) { const arm = node(hull, side * 3.2, 1.2, -1); parts.push(arm); arm.add(M(merge([box(1, 1, 3.4, c2, 0, 0, -1.6), box(2.2, 2.2, 1.8, "#3A3A44", 0, -0.2, -3.8), box(2.3, 0.4, 1.9, gl, 0, 0.6, -3.8)]))); muz(arm, 0, 0, -4.8); hit(arm, 1.4); }
      const turret = node(hull, 0, 2.8, 0.4); parts.push(turret); turret.add(M(merge([box(1.8, 1, 1.8, c), box(0.5, 0.5, 2.6, "#2A2A30", 0, 0.1, -1.8)]))); muz(turret, 0, 0.1, -3.2);
      height = 5;
      break;
    }
    case "sphinx": {
      const torso = node(body, 0, 2.2, 0); parts.push(torso);
      torso.add(M(merge([box(4.4, 2.6, 8, c, 0, 0, 1), box(4.5, 0.3, 8.1, c2, 0, 0.8, 1), ...[-1, 1].flatMap((s) => [box(1.2, 2.4, 3.2, shade(c, 0.9), s * 1.7, -1.2, -3.4), box(1.2, 2.4, 1.6, shade(c, 0.9), s * 1.7, -1.2, 4)])])));
      const head = node(torso, 0, 2.2, -3.6); parts.push(head);
      head.add(M(merge([box(3, 3, 2.6, c, 0, 0.6, 0), box(4.6, 2.2, 0.6, c2, 0, 0.3, 0.9), box(3.2, 0.5, 2.8, "#FFD23A", 0, 2.2, 0), box(0.8, 1.2, 0.6, shade(c, 0.85), 0, -0.2, -1.4)])));
      head.add(M(merge([box(0.6, 0.35, 0.05, gl, -0.7, 1, -1.33), box(0.6, 0.35, 0.05, gl, 0.7, 1, -1.33), box(1.6, 0.12, 0.05, gl, 0, 1.6, -1.33)]), true));
      weak = node(head, 0, 1.6, -1.4); hit(weak, 0.8, true); hit(head, 1.8); hit(torso, 3);
      muz(head, -0.7, 1, -1.6); muz(head, 0.7, 1, -1.6);
      for (let k = 0; k < 2; k++) { const r = node(body, 0, 7 + k * 0.6, 0); r.add(M(merge([torus(3 + k, 0.1, gl, 0, 0, 0, Math.PI / 2, 0, 0, 24)]), true)); spin.push(r); }
      height = 6.5;
      break;
    }
    case "hydra": case "angler": case "sentinel": {
      // hovering hulls
      const hull = node(body, 0, 0, 0); parts.push(hull);
      if (id === "hydra") {
        hull.add(M(merge([box(4, 2, 5, c, 0, 0, 0), box(4.2, 0.4, 5.2, c2, 0, 1, 0), box(5.5, 0.3, 2, c, 0, -0.6, 1.5)])));
        hull.add(M(merge([box(4.22, 0.12, 5.22, gl, 0, -0.3, 0)]), true));
        const core = node(hull, 0, -1.1, 0); core.add(M(merge([box(1.4, 0.6, 1.4, gl)]), true)); weak = core; hit(core, 0.9, true); hit(hull, 2.6);
        for (let k = -1; k <= 1; k++) {
          const neck = node(hull, k * 1.5, 0.8, -2.2); parts.push(neck); segs.push(neck);
          const g: THREE.BufferGeometry[] = []; for (let s = 0; s < 4; s++) g.push(box(0.8 - s * 0.08, 0.8 - s * 0.08, 0.8, s % 2 ? c2 : c, 0, s * 0.7, -s * 0.5));
          g.push(box(1.4, 1.1, 1.6, c, 0, 3, -2.4), box(1.2, 0.3, 0.8, c2, 0, 2.6, -3.3));
          neck.add(M(merge(g))); neck.add(M(merge([box(0.3, 0.2, 0.05, gl, -0.35, 3.2, -3.22), box(0.3, 0.2, 0.05, gl, 0.35, 3.2, -3.22)]), true));
          muz(neck, 0, 2.8, -3.4); const hh = node(neck, 0, 3, -2.4); hit(hh, 1);
        }
        height = 5;
      } else if (id === "angler") {
        hull.add(M(merge([box(4.6, 3.6, 6, c, 0, 0, 0), box(4.7, 1.2, 6.1, shade(c, 1.4), 0, -1.3, 0), box(0.4, 2.4, 3, c2, 0, 2.6, 1), box(3, 2, 0.4, c2, 0, 0, 3.4, 0.3, 0, 0), ...[-1, 1].map((s) => box(0.3, 1.6, 2, c2, s * 2.4, -0.3, 0.5, 0, 0, s * 0.4))])));
        const jaw = node(hull, 0, -1.4, -2.6); parts.push(jaw); jaw.add(M(merge([box(4.4, 0.8, 2.6, c, 0, 0, -0.6), ...[-1.5, -0.5, 0.5, 1.5].map((x) => cone(0.18, 0.6, 4, "#FFFFFF", x, 0.6, -1.6))])));
        hull.add(M(merge([box(0.7, 0.7, 0.05, "#FFE04A", -1.6, 0.6, -3.02), box(0.7, 0.7, 0.05, "#FFE04A", 1.6, 0.6, -3.02)]), true));
        const lure = node(hull, 0, 2.4, -2.2); parts.push(lure); lure.add(M(merge([box(0.15, 2.4, 0.15, c2, 0, 1, -0.6, 0.5, 0, 0)]))); const bulb = node(lure, 0, 2.3, -1.4); bulb.add(M(merge([sphere(0.6, gl, 0, 0, 0, 1, 1, 1, 8)]), true));
        weak = bulb; hit(bulb, 0.8, true); hit(hull, 3); muz(hull, 0, -0.8, -3.4); muz(bulb, 0, 0, -0.4);
        height = 5;
      } else {
        hull.add(M(merge([box(3.6, 3.6, 3.6, c), box(3.7, 0.4, 3.7, c2, 0, 1.4, 0), box(3.7, 0.4, 3.7, c2, 0, -1.4, 0), ...[-1, 1].map((s) => box(5, 0.15, 2.4, "#2A4A8A", s * 4.5, 0, 0))])));
        hull.add(M(merge([cyl(1.2, 1.2, 0.3, 16, "#FFFFFF", 0, 0, -1.85, Math.PI / 2, 0, 0)])));
        const eye = node(hull, 0, 0, -2.02); eye.add(M(merge([cyl(0.7, 0.7, 0.1, 16, gl, 0, 0, 0, Math.PI / 2, 0, 0)]), true)); weak = eye; hit(eye, 0.9, true); hit(hull, 2.3);
        for (let k = 0; k < 2; k++) { const r = node(body, 0, 0, 0); r.add(M(merge([torus(3.4 + k * 0.8, 0.18, k ? c2 : "#8A94A4", 0, 0, 0, Math.PI / 2 + k * 0.5, 0, 0, 28)]))); spin.push(r); }
        muz(hull, 0, 0, -2.3); muz(hull, -4.5, 0, -1); muz(hull, 4.5, 0, -1);
        height = 4;
      }
      break;
    }
    case "wyrm": {
      const head = node(body, 0, 0, 0); parts.push(head);
      head.add(M(merge([box(2.4, 1.8, 3, c), box(2.5, 0.4, 3.1, c2, 0, 0.8, 0), cone(0.4, 1.6, 4, c2, -0.8, 1.4, 0.8, -0.5, 0, 0), cone(0.4, 1.6, 4, c2, 0.8, 1.4, 0.8, -0.5, 0, 0), box(2, 0.5, 1.6, shade(c, 0.8), 0, -0.8, -1.4)])));
      head.add(M(merge([box(0.45, 0.3, 0.05, gl, -0.6, 0.3, -1.53), box(0.45, 0.3, 0.05, gl, 0.6, 0.3, -1.53)]), true));
      weak = node(head, 0, 0.3, -1.6); hit(weak, 0.7, true); hit(head, 1.6); muz(head, 0, -0.4, -1.8);
      for (let s = 0; s < 12; s++) {
        const seg = new THREE.Group(); root.add(seg); segs.push(seg);
        const sz = 2 - s * 0.1;
        seg.add(M(merge([box(sz, sz * 0.8, sz * 1.1, s % 2 ? c : shade(c, 1.15)), cone(0.25, 0.9, 4, s % 3 ? c2 : gl, 0, sz * 0.5, 0)]))); seg.add(M(merge([box(sz * 0.5, 0.12, sz * 1.12, gl, 0, -sz * 0.3, 0)]), true));
        hit(seg, sz * 0.6);
      }
      height = 2;
      break;
    }
    case "overclock": {
      const legs: THREE.Object3D[] = [];
      for (const side of [-1, 1]) { const l = node(body, side * 1.6, 3.2, 0); legs.push(l); parts.push(l); l.add(M(merge([box(1.3, 3.2, 1.4, c2, 0, -1.6, 0), box(1.6, 0.7, 2, c, 0, -2.9, -0.2), box(1.35, 0.3, 1.45, d.glow, 0, -1, 0)]))); hit(node(l, 0, -1.6, 0), 1.2); }
      const torso = node(body, 0, 3.2, 0); parts.push(torso);
      torso.add(M(merge([box(4.6, 3.6, 2.6, c, 0, 1.8, 0), box(4.8, 0.4, 2.7, c2, 0, 3.4, 0), box(1.6, 1, 1.6, shade(c, 1.2), 0, 4.1, 0)])));
      const face = node(torso, 0, 1.8, -1.32); face.add(M(merge([cyl(1.4, 1.4, 0.2, 24, "#E8E0C8", 0, 0, 0, Math.PI / 2, 0, 0), torus(1.45, 0.12, "#FFD23A", 0, 0, -0.05, 0, 0, 0, 24)])));
      const hand1 = node(face, 0, 0, -0.12), hand2 = node(face, 0, 0, -0.14); hand1.add(M(merge([box(0.12, 1.1, 0.05, "#2A2A30", 0, 0.5, 0)]))); hand2.add(M(merge([box(0.1, 0.8, 0.05, "#FF2E3A", 0, 0.35, 0)]))); spin.push(hand1, hand2);
      const core = node(face, 0, 0, -0.18); core.add(M(merge([box(0.5, 0.5, 0.1, d.glow)]), true)); weak = core; hit(core, 0.8, true); hit(node(torso, 0, 1.8, 0), 2.6);
      const head = node(torso, 0, 4.6, 0); parts.push(head); head.add(M(merge([box(1.8, 1.4, 1.6, c, 0, 0.7, 0), box(0.2, 1.2, 0.2, c2, -0.6, 1.8, 0), box(0.2, 1.2, 0.2, c2, 0.6, 1.8, 0)]))); head.add(M(merge([box(1.4, 0.3, 0.05, d.color2, 0, 0.8, -0.83)]), true));
      for (let k = 0; k < 4; k++) {
        const side = k % 2 ? 1 : -1, up = k < 2 ? 3 : 1.6;
        const a = node(torso, side * 2.6, up, 0); parts.push(a);
        a.add(M(merge([box(0.8, 0.8, 0.8, c2), box(0.6, 2.4, 0.6, c, 0, -1.4, 0), box(1, 1, 1.4, "#2A2A30", 0, -2.8, -0.3), box(0.5, 0.5, 0.1, d.glow, 0, -2.8, -1.02)])));
        muz(a, 0, -2.8, -1.2); hit(node(a, 0, -1.6, 0), 1.1);
      }
      const gear = node(body, 0, 6.5, 1.6); gear.add(M(merge([cyl(2.6, 2.6, 0.3, 12, "#4A4E58", 0, 0, 0, Math.PI / 2, 0, 0), ...Array.from({ length: 12 }, (_, k) => box(0.5, 0.6, 0.3, "#4A4E58", Math.cos((k / 12) * Math.PI * 2) * 2.8, Math.sin((k / 12) * Math.PI * 2) * 2.8, 0, 0, 0, (k / 12) * Math.PI * 2))]))); spin.push(gear);
      height = 9;
      break;
    }
  }
  const s = d.size; root.scale.setScalar(s); height *= s;
  return { root, body, weak, parts, spin, hits, muzzles, height, mat, segs };
}

/** idle motion: breathing, swaying heads, spinning rings, wings; `walk` 0..1, `atk` 0..1 (wind-up) */
export function animateBoss(id: BossId, b: BossRig, t: number, walk: number, atk: number) {
  const p = b.parts, s = Math.sin(t * 5.5 * (0.6 + walk));
  for (let i = 0; i < b.spin.length; i++) b.spin[i].rotation[i % 2 ? "x" : "y"] = t * (0.6 + i * 0.4) * (id === "overclock" && i < 2 ? (i ? 6 : 0.5) : 1);
  if (id === "overclock" && b.spin.length >= 2) { b.spin[0].rotation.set(0, 0, -t * 0.4); b.spin[1].rotation.set(0, 0, -t * 4.8); }
  switch (id) {
    case "megablip": case "titan": case "golem": case "king": case "colossus": {
      const [legL, legR, torso, head, armL, armR] = p;
      legL.rotation.x = s * 0.45 * walk; legR.rotation.x = -s * 0.45 * walk;
      torso.position.y = (legL.position.y) + Math.abs(Math.cos(t * 5.5)) * 0.2 * walk + Math.sin(t * 1.5) * 0.06;
      torso.rotation.x = -atk * 0.3;
      armL.rotation.x = -s * 0.4 * walk - atk * 1.6; armR.rotation.x = s * 0.4 * walk - atk * 2.2;
      head.rotation.y = Math.sin(t * 0.8) * 0.25; head.rotation.x = -atk * 0.2;
      break;
    }
    case "crusher": { const [hull, armL, armR, turret] = p; hull.position.y = 1.6 + Math.sin(t * 12) * 0.03 * walk; armL.rotation.x = -atk * 1.1 + Math.sin(t * 2) * 0.05; armR.rotation.x = -atk * 1.1 - Math.sin(t * 2) * 0.05; turret.rotation.y = Math.sin(t * 0.7) * 0.4; break; }
    case "sphinx": { const [torso, head] = p; torso.position.y = 2.2 + Math.sin(t * 1.2) * 0.1; head.rotation.x = -atk * 0.3 + Math.sin(t * 0.9) * 0.05; head.rotation.y = Math.sin(t * 0.6) * 0.2; break; }
    case "hydra": { const [hull, ...necks] = p; hull.rotation.z = Math.sin(t * 0.9) * 0.06; necks.forEach((n, k) => { n.rotation.x = Math.sin(t * 1.6 + k * 2) * 0.15 - atk * 0.4; n.rotation.y = Math.sin(t * 1.1 + k) * 0.25; }); break; }
    case "angler": { const [hull, jaw, lure] = p; hull.rotation.z = Math.sin(t * 1.2) * 0.08; jaw.rotation.x = 0.15 + Math.max(0, Math.sin(t * 2)) * 0.2 + atk * 0.6; lure.rotation.x = Math.sin(t * 2.4) * 0.25; break; }
    case "sentinel": { const [hull] = p; hull.rotation.y = Math.sin(t * 0.5) * 0.3; break; }
    case "wyrm": { const [head] = p; head.rotation.z = Math.sin(t * 2) * 0.15; break; }
    case "overclock": { const [legL, legR, torso, head, ...arms] = p; legL.rotation.x = s * 0.35 * walk; legR.rotation.x = -s * 0.35 * walk; torso.position.y = 3.2 + Math.sin(t * 1.4) * 0.08; head.rotation.y = Math.sin(t * 0.7) * 0.3; arms.forEach((a, k) => { a.rotation.x = Math.sin(t * 1.8 + k) * 0.3 - atk * (k % 2 ? 1.6 : 1.2); }); break; }
  }
}
