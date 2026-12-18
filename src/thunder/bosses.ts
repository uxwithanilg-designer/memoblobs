// Thunderback titans: the twelve giant Vexcorp machines that end each stage, built from coloured low-poly parts with
// moving pieces — walking legs, swinging arms and claws, a head that tracks you, spinning rotors, wheels and propellers,
// a glowing core that flashes when hit — plus how each one moves: the walk cycle, the wind-up before an attack, the hit
// flinch and the slow topple when it goes down.
import * as THREE from "three";
import { blob, box, capsule, cone, cyl, merge, rbox, shade, sphere, torus } from "@/fang/kit";
import type { BossDef } from "./data";

const piv = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export interface TitanState { walk: number; atk: number; hurt: number; dead: number; t: number; look: number }
export class TitanRig {
  root = new THREE.Group(); body = piv(); head = piv(); legs: THREE.Group[] = []; arms: THREE.Group[] = []; spins: { o: THREE.Object3D; axis: "x" | "y" | "z"; k: number }[] = [];
  /** where its shots come from, in the body's space */
  muzzles: THREE.Vector3[] = []; height = 18; radius = 9; flyH = 0; legStyle: "biped" | "multi" | "none" | "wheels" = "biped";
  private mat: THREE.MeshLambertMaterial; private glow: THREE.MeshBasicMaterial; private glowBase = new THREE.Color();
  constructor(b: BossDef) {
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.glow = new THREE.MeshBasicMaterial({ color: b.glow, toneMapped: false }); this.glowBase.set(b.glow);
    const m = this.mat, G = this.glow, c = b.color, c2 = b.color2, d = shade(c, 0.6), dk = "#2A2C34";
    const A = (p: THREE.Object3D, g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, m); o.castShadow = true; p.add(o); return o; };
    const L = (p: THREE.Object3D, g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, G); p.add(o); return o; };
    this.root.add(this.body);
    const biped = (h: number, w: number, chest: THREE.BufferGeometry, headG: THREE.BufferGeometry, eye: THREE.BufferGeometry, armG: (s: number) => THREE.BufferGeometry, legG: () => THREE.BufferGeometry) => {
      const hip = h * 0.42;
      this.body.position.y = hip; A(this.body, chest);
      this.head.position.set(0, h * 0.5, -w * 0.05); this.body.add(this.head); A(this.head, headG); L(this.head, eye);
      for (const s of [-1, 1]) { const a = piv(s * w * 0.62, h * 0.42, 0); this.body.add(a); A(a, armG(s)); this.arms.push(a); }
      for (const s of [-1, 1]) { const l = piv(s * w * 0.28, 0, 0); this.body.add(l); A(l, legG()); this.legs.push(l); }
      this.height = h + h * 0.2; this.radius = w * 0.75;
    };
    switch (b.id) {
      case "colossus": case "overlord": case "frostgolem": {
        const h = b.id === "overlord" ? 22 : 18, w = b.id === "frostgolem" ? 14 : 12, ice = b.id === "frostgolem";
        biped(h, w,
          merge([rbox(w, h * 0.42, w * 0.6, 1.2, c, 0, h * 0.24, 0), rbox(w * 0.7, h * 0.12, w * 0.5, 0.8, c2, 0, h * 0.02, 0), rbox(w * 0.36, w * 0.36, 0.6, 0.4, dk, 0, h * 0.26, -w * 0.3), ...(ice ? [cone(1.4, 5, 5, "#F4FAFF", -w * 0.3, h * 0.48, 1, 0.3, 0, 0.3), cone(1.2, 4, 5, "#F4FAFF", w * 0.3, h * 0.5, 1, 0.3, 0, -0.3), cone(1, 3.6, 5, "#C8E8FF", 0, h * 0.5, 2, 0.6, 0, 0)] : [box(w * 1.1, 1, w * 0.4, c2, 0, h * 0.44, 0)])]),
          merge([rbox(w * 0.4, w * 0.34, w * 0.4, 0.6, c, 0, 1.8, 0), ...(b.id === "overlord" ? Array.from({ length: 5 }, (_, k) => cone(0.6, 2.6, 4, "#FFD23A", -2 + k, 5.2, 0)) : [box(0.5, 2.4, 0.5, c2, 0, 4.4, 0)])]),
          merge([box(w * 0.3, 0.7, 0.3, "#FFFFFF", 0, 2.1, -w * 0.21)]),
          (s) => merge([sphere(2, c2, 0, 0, 0, 1, 1, 1, 10), rbox(2.6, h * 0.3, 2.6, 0.6, c, 0, -h * 0.16, 0), rbox(3.4, 4, 3.4, 0.8, ice ? "#C8E8FF" : d, 0, -h * 0.34, 0), ...(b.id === "colossus" ? [rbox(3, 3, 3.6, 0.4, c2, s * 1.4, 1.6, 0), ...[-0.7, 0.7].flatMap((x) => [-0.7, 0.7].map((y) => cyl(0.4, 0.4, 0.3, 6, dk, s * 1.4 + x, 1.6 + y, -1.85, Math.PI / 2, 0, 0)))] : [])]),
          () => merge([rbox(3.4, h * 0.26, 3.4, 0.6, d, 0, -h * 0.13, 0), rbox(3.8, h * 0.2, 3.8, 0.6, c, 0, -h * 0.32, 0), rbox(4.6, 1.6, 6, 0.4, dk, 0, -h * 0.42 + 0.8, -0.6)]));
        if (b.id === "overlord") { const cape = new THREE.Mesh(box(w * 0.9, h * 0.5, 0.4, "#5A0A14", 0, h * 0.06, w * 0.34), m); this.body.add(cape); }
        this.muzzles = [new THREE.Vector3(-w * 0.62 - 1.4, h * 0.42 + 1.6, -2), new THREE.Vector3(w * 0.62 + 1.4, h * 0.42 + 1.6, -2), new THREE.Vector3(0, h * 0.5 + 2, -w * 0.25)];
        break;
      }
      case "dragon": {
        this.legStyle = "none"; this.flyH = 26;
        A(this.body, merge([capsule(3.2, 12, c, 0, 0, 0, Math.PI / 2, 0, 0, 10), ...Array.from({ length: 6 }, (_, k) => cone(0.8, 2.6, 4, c2, 0, 3.2, -6 + k * 2.4, 0, 0, 0)), cone(2.4, 12, 8, c, 0, 0, 13, Math.PI / 2, 0, 0), cone(1.6, 3, 3, c2, 0, 0, 19.5, Math.PI / 2, 0, 0)]));
        L(this.body, merge(Array.from({ length: 5 }, (_, k) => box(6.6, 0.3, 0.3, "#FFFFFF", 0, -1 + k * 0.5, -3 + k * 1.5))));
        this.head.position.set(0, 1.5, -9); this.body.add(this.head);
        A(this.head, merge([rbox(4, 3.2, 6, 0.8, c, 0, 0, -2), cone(0.5, 3, 4, c2, -1.2, 2, 0, -0.6, 0, 0), cone(0.5, 3, 4, c2, 1.2, 2, 0, -0.6, 0, 0), rbox(3.4, 1.0, 5, 0.4, d, 0, -1.6, -2.6)]));
        L(this.head, merge([box(1, 0.4, 0.3, "#FFFFFF", -1.2, 0.6, -5.05), box(1, 0.4, 0.3, "#FFFFFF", 1.2, 0.6, -5.05)]));
        for (const s of [-1, 1]) { const w = piv(s * 2.4, 1.6, -2); this.body.add(w); A(w, merge([box(18, 0.5, 4, c, s * 9, 0, 0), box(14, 0.4, 7, c2, s * 10, -0.2, 3), ...[0, 1, 2].map((k) => box(0.4, 0.4, 9, d, s * (5 + k * 5), 0.3, 2))])); this.arms.push(w); }
        this.muzzles = [new THREE.Vector3(0, 0.5, -14)]; this.height = 8; this.radius = 9;
        break;
      }
      case "gunship": case "fortress": {
        this.legStyle = "none"; this.flyH = b.id === "gunship" ? 24 : 32;
        if (b.id === "gunship") {
          A(this.body, merge([rbox(7, 6, 26, 2.4, c, 0, 0, 0), rbox(6, 3.4, 5, 1.4, "#2A3A4A", 0, 1, -12), box(14, 0.6, 3, d, 0, -1.6, -2), ...[-1, 1].flatMap((s) => [cyl(1, 1, 3, 8, dk, s * 6.6, -2.4, -2, Math.PI / 2, 0, 0), box(1.6, 1.6, 4, c2, s * 7.2, -1, 2)]), box(1.6, 6, 1.6, d, 0, 4, -10), box(1.6, 6, 1.6, d, 0, 4, 10)]));
          for (const z of [-10, 10]) { const r = piv(0, 7.2, z); this.body.add(r); A(r, merge([box(24, 0.3, 1.2, dk), box(1.2, 0.3, 24, dk), cyl(1, 1, 0.8, 8, d)])); this.spins.push({ o: r, axis: "y", k: z > 0 ? 16 : -16 }); }
          L(this.body, box(5, 0.4, 0.3, "#FFFFFF", 0, 1.8, -14.5));
          this.muzzles = [new THREE.Vector3(-6.6, -2.4, -4), new THREE.Vector3(6.6, -2.4, -4), new THREE.Vector3(0, -2.4, -12)];
        } else {
          A(this.body, merge([sphere(9, c, 0, 4, 0, 1, 0.7, 2.6, 16), rbox(10, 5, 24, 1.4, c2, 0, -4, 0), ...[-1, 1].flatMap((s) => [-8, 0, 8].map((z) => rbox(2.4, 2, 3, 0.4, dk, s * 5.6, -4, z))), box(0.8, 9, 7, c2, 0, 9, 21), box(14, 0.8, 5, c2, 0, 4, 21)]));
          for (const s of [-1, 1]) { const r = piv(s * 11, 2, 10); this.body.add(r); A(r, merge([box(0.5, 9, 1.2, dk), box(9, 0.5, 1.2, dk), cyl(1, 1, 2, 8, d, 0, 0, 0, Math.PI / 2, 0, 0)])); this.spins.push({ o: r, axis: "z", k: s * 12 }); }
          L(this.body, merge([box(10.4, 0.5, 0.3, "#FFFFFF", 0, -3, -12.2), box(0.3, 0.5, 20, "#FFFFFF", -5.2, -3, 0), box(0.3, 0.5, 20, "#FFFFFF", 5.2, -3, 0)]));
          this.muzzles = [-8, 0, 8].flatMap((z) => [new THREE.Vector3(-6.8, -4, z), new THREE.Vector3(6.8, -4, z)]);
        }
        this.height = 10; this.radius = 13;
        break;
      }
      case "excavator": case "railtitan": {
        this.legStyle = "wheels";
        if (b.id === "excavator") {
          A(this.body, merge([box(14, 3, 18, dk, 0, 1.6, 0), rbox(12, 5, 12, 1, c, 0, 5.6, 2), rbox(6, 5, 5, 0.8, "#3A4A5A", -3, 9.4, -2), box(14, 1, 2, c2, 0, 3.4, -9), ...[-6, 6].map((x) => box(3, 4, 19, "#1E1E22", x, 2, 0))]));
          const arm = piv(2.6, 8, -3); this.body.add(arm); A(arm, merge([box(2.4, 2.4, 18, c, 0, 4, -8, -0.5, 0, 0), box(2, 2, 14, c, 0, 2, -20, 0.6, 0, 0), ...[-1.4, 0, 1.4].map((x) => cone(0.6, 3, 4, "#C8C8CC", x, -4, -26, Math.PI, 0, 0)), rbox(5, 4, 4, 0.6, c2, 0, -1.6, -26)])); this.arms.push(arm);
          L(this.body, box(4, 0.6, 0.3, "#FFFFFF", -3, 10, -4.6));
          this.muzzles = [new THREE.Vector3(2.6, 6, -24), new THREE.Vector3(-3, 9, -5)];
        } else {
          A(this.body, merge([rbox(10, 9, 30, 1.6, c, 0, 7, 0), cyl(4.6, 4.6, 26, 14, d, 0, 8, -2, Math.PI / 2, 0, 0), cyl(1.6, 2.2, 6, 10, dk, 0, 14, -10), rbox(10, 8, 7, 1, c2, 0, 9, 11), box(11, 2.4, 2, c2, 0, 3, -15.6), cone(5, 4, 4, "#C8C8CC", 0, 3, -18, -Math.PI / 2, Math.PI / 4, 0), rbox(5, 3, 5, 0.6, dk, 0, 13, 2), cyl(0.8, 0.8, 8, 8, dk, 0, 13.6, -4, Math.PI / 2, 0, 0)]));
          L(this.body, merge([sphere(1.2, "#FFFFFF", 0, 9, -16.4, 1, 1, 0.4, 10)]));
          this.muzzles = [new THREE.Vector3(0, 13.6, -8.5), new THREE.Vector3(0, 15, -10)];
        }
        const n = 3;
        for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const wv = piv(s * 5.4, 2.4, -9 + k * 9); this.body.add(wv); A(wv, merge([cyl(2.4, 2.4, 1.2, 12, dk, 0, 0, 0, 0, 0, Math.PI / 2), cyl(1, 1, 1.4, 8, c2, 0, 0, 0, 0, 0, Math.PI / 2), box(0.4, 4.2, 0.4, "#5A606A", s * 0.75, 0, 0)])); this.spins.push({ o: wv, axis: "x", k: -1 }); }
        this.height = 15; this.radius = 12;
        break;
      }
      case "scorpion": case "crab": case "magma": case "hydra": {
        this.legStyle = "multi";
        const crab = b.id === "crab", mag = b.id === "magma", hyd = b.id === "hydra";
        const by = mag ? 12 : 8;
        this.body.position.y = by;
        A(this.body, merge([blob(7, c, 0, 0, 0, crab ? 1.5 : 1.1, 0.55, crab ? 1.05 : 1.6, 1), rbox(crab ? 16 : 10, 2, crab ? 10 : 16, 1, c2, 0, 2.6, 0), ...(mag ? [sphere(3.4, "#2A1A14", 0, -2, 0, 1, 1, 1, 10)] : [])]));
        L(this.body, mag ? sphere(3, "#FFFFFF", 0, -2.2, 0, 1.05, 1.05, 1.05, 10) : merge([box(3, 0.6, 0.4, "#FFFFFF", 0, 1.4, crab ? -7.4 : -10.6)]));
        const nl = mag ? 4 : 6;
        for (let k = 0; k < nl; k++) {
          const s = k % 2 ? 1 : -1, row = Math.floor(k / 2), z = mag ? (row === 0 ? -5 : 5) : -6 + row * 6, x = s * (crab ? 9 : 6);
          const l = piv(x, 0, z); this.body.add(l); this.legs.push(l);
          const reach = mag ? 10 : 8;
          A(l, merge([box(reach, 1.4, 1.4, d, s * reach * 0.45, 2, 0, 0, 0, s * 0.4), box(1.4, by + 2, 1.4, c, s * reach * 0.9, -by * 0.42, 0, 0, 0, -s * 0.12), cone(1, 2, 5, dk, s * reach * 0.95, -by + 0.8, 0, Math.PI, 0, 0)]));
        }
        if (crab) for (const s of [-1, 1]) { const a = piv(s * 8, 1, -9); this.body.add(a); A(a, merge([box(2, 2, 8, c, 0, 0, -4), rbox(5, 4, 6, 1, c2, 0, 0, -10), box(1.6, 1.4, 5, c2, 0, -2.2, -12, 0.3, 0, 0)])); this.arms.push(a); }
        if (b.id === "scorpion") { const tail = piv(0, 3, 10); this.body.add(tail); A(tail, merge([...Array.from({ length: 5 }, (_, k) => rbox(3.4 - k * 0.3, 3, 3.4, 0.8, k % 2 ? c : c2, 0, 2 + k * 3.4, 2 - k * 1.2)), cone(1.4, 4, 6, dk, 0, 19, -6, -2.2, 0, 0)])); this.arms.push(tail); for (const s of [-1, 1]) { const a = piv(s * 6, 0, -9); this.body.add(a); A(a, merge([box(1.6, 1.6, 6, d, 0, 0, -3), rbox(3.6, 2.6, 4, 0.6, c, 0, 0, -7)])); this.arms.push(a); } }
        if (hyd) for (let k = 0; k < 3; k++) { const x = (k - 1) * 5.4; const n = piv(x, 3, -4); this.body.add(n); A(n, merge([cyl(1.2, 1.6, 10, 8, d, 0, 5, -2, -0.35, 0, 0), rbox(3.6, 3, 5, 1, c, 0, 10, -5), cyl(0.6, 0.6, 4, 8, dk, 0, 10, -8.8, Math.PI / 2, 0, 0)])); L(n, box(2.4, 0.5, 0.3, "#FFFFFF", 0, 10.8, -7.56)); this.arms.push(n); }
        this.muzzles = hyd ? [-5.4, 0, 5.4].map((x) => new THREE.Vector3(x, 13, -12)) : crab ? [new THREE.Vector3(-8, 1, -20), new THREE.Vector3(8, 1, -20)] : b.id === "scorpion" ? [new THREE.Vector3(0, 22, 0)] : [new THREE.Vector3(0, -2, -2)];
        this.height = by + 6; this.radius = crab ? 13 : 11;
        break;
      }
    }
    // a glowing core ring under every titan (where it's weak)
    const core = new THREE.Mesh(torus(2.4, 0.35, "#FFFFFF", 0, 0, 0, Math.PI / 2, 0, 0, 20), G); core.position.y = this.legStyle === "biped" ? 0 : -1; this.body.add(core); this.spins.push({ o: core, axis: "y", k: 2 });
    this.root.scale.setScalar(b.size);
  }
  /** pose for this frame */
  animate(s: TitanState, dt: number) {
    const w = s.walk, t = s.t, a = s.atk;
    for (const sp of this.spins) sp.o.rotation[sp.axis] += sp.k * dt * (sp.axis === "x" ? w * 2 : 1);
    if (this.legStyle === "biped") {
      const ph = t * 3.2;
      this.legs.forEach((l, i) => { l.rotation.x = damp(l.rotation.x, Math.sin(ph + i * Math.PI) * 0.55 * w, 10, dt); });
      this.arms.forEach((ar, i) => { const sw = Math.sin(ph + i * Math.PI) * 0.35 * w; ar.rotation.x = damp(ar.rotation.x, a > 0 ? -1.6 * a - (i === 0 ? 0.4 : 0) : -sw, 8, dt); ar.rotation.z = damp(ar.rotation.z, (i === 0 ? -1 : 1) * (0.08 + a * 0.3), 6, dt); });
      this.body.rotation.x = damp(this.body.rotation.x, s.dead * 0.2 + a * -0.15, 4, dt);
      this.body.position.y = damp(this.body.position.y, this.body.position.y, 1, dt);
    } else if (this.legStyle === "multi") {
      const ph = t * 5;
      this.legs.forEach((l, i) => { const k = i % 2 ? 1 : -1; l.rotation.y = damp(l.rotation.y, Math.sin(ph + i * 1.7) * 0.35 * w, 10, dt); l.rotation.z = damp(l.rotation.z, k * Math.max(0, Math.sin(ph + i * 1.7)) * 0.25 * w, 10, dt); });
      this.arms.forEach((ar, i) => { ar.rotation.x = damp(ar.rotation.x, a > 0 ? -0.8 * a + Math.sin(t * 8 + i) * 0.1 : Math.sin(t * 1.5 + i) * 0.1, 8, dt); });
    } else if (this.legStyle === "none") {
      this.arms.forEach((ar, i) => { ar.rotation.z = Math.sin(t * 4) * 0.35 * (i === 0 ? 1 : -1); });
      this.body.rotation.z = damp(this.body.rotation.z, Math.sin(t * 0.9) * 0.08 + s.dead * 0.6, 3, dt);
    } else {
      this.arms.forEach((ar) => { ar.rotation.x = damp(ar.rotation.x, a > 0 ? 0.5 * a : Math.sin(t * 0.8) * 0.06, 6, dt); });
    }
    this.head.rotation.y = damp(this.head.rotation.y, s.look, 4, dt);
    // hurt flash on the glow, topple when dead
    const f = Math.min(1, s.hurt * 3);
    this.glow.color.copy(this.glowBase).lerp(WHITE, f);
    this.root.rotation.z = damp(this.root.rotation.z, s.dead * 0.5, 1.4, dt);
  }
  dispose() { this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.mat.dispose(); this.glow.dispose(); }
}
const WHITE = new THREE.Color("#FFFFFF");
