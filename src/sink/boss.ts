// Sinkhole Havoc's titans: the giant at the end of every stage, one for each city — Mega Mecha, the Iron Crab, the
// Hedge Golem, Jack-in-the-Titan, the Sand Scarab, the Frost Yeti, the Neon Dragon, the Robo Rooster, the Stone Ape,
// the Jet Titan, the Steam Golem and the Moon Walker. Each is built from parts on joints (legs, arms, claws, wings, a
// tail of segments) that walk, swing, stomp and rear up; this file only builds and poses them — what they do is in
// game.ts. Glowing parts glow brighter as a titan gets angry.
import * as THREE from "three";
import { box, cone, cyl, ico, merge, sph, tor, type G } from "./kit";
import type { BossKind } from "./realms";

type Body = "mech" | "beast" | "crawler" | "bird" | "serpent" | "tripod";
interface Look { body: Body; a: string; b: string; c: string; glow: string; size: number }
const LOOKS: Record<BossKind, Look> = {
  mecha: { body: "mech", a: "#e8ecf0", b: "#3a6ae8", c: "#2a2e38", glow: "#3ad8ff", size: 1 },
  jetmech: { body: "mech", a: "#d8dee6", b: "#e8b82a", c: "#3a4250", glow: "#ff8a2a", size: 1.05 },
  steamer: { body: "mech", a: "#8a5a3a", b: "#c8a05a", c: "#3a2e28", glow: "#ff7a1a", size: 1.05 },
  jester: { body: "mech", a: "#ff5a8a", b: "#ffd23a", c: "#3a8ae8", glow: "#7affb0", size: 0.95 },
  ape: { body: "beast", a: "#7a8070", b: "#4a8a3a", c: "#5a5e54", glow: "#3affb0", size: 1.05 },
  yeti: { body: "beast", a: "#eef4fa", b: "#a8c8e8", c: "#5a7aa8", glow: "#7ad8ff", size: 1 },
  golem: { body: "beast", a: "#3a8a3a", b: "#5ab84a", c: "#6a4a2a", glow: "#ffd23a", size: 1 },
  crab: { body: "crawler", a: "#d84a2a", b: "#8a929c", c: "#3a2a2a", glow: "#ffd23a", size: 1 },
  scarab: { body: "crawler", a: "#2a6a8a", b: "#e8c060", c: "#1a2a3a", glow: "#3affe8", size: 1 },
  rooster: { body: "bird", a: "#e8e4dc", b: "#e83a2a", c: "#ffb020", glow: "#ff3a3a", size: 1 },
  dragon: { body: "serpent", a: "#ff3ab8", b: "#3affe8", c: "#2a1a3a", glow: "#ff3ab8", size: 1 },
  walker: { body: "tripod", a: "#dfe6ee", b: "#7a8a9a", c: "#2a3040", glow: "#7affb0", size: 1.1 },
};

export class Titan {
  readonly group = new THREE.Group();
  readonly look: Look; readonly kind: BossKind;
  private root = new THREE.Group(); private legs: THREE.Object3D[] = []; private arms: THREE.Object3D[] = []; private head: THREE.Object3D | null = null;
  private segs: THREE.Object3D[] = []; private trail: THREE.Vector3[] = [];
  private mats: THREE.Material[] = [];
  /** footprint radius (for swallowing) and height */
  s = 9; h = 26;
  private ph = 0; private primed = false;
  constructor(kind: BossKind, mat: THREE.Material) {
    this.kind = kind; this.look = LOOKS[kind];
    const L = this.look, add = (g: G, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    this.group.add(this.root);
    const glow = "!" + L.glow;
    switch (L.body) {
      case "mech": {
        for (const sx of [-1, 1]) { const j = joint(this.root, sx * 3.2, 11, 0); add(merge([box(2.6, 6, 2.8, L.c, 0, -3, 0), box(3, 6, 3.2, L.a, 0, -8.2, 0.2), box(3.6, 1.4, 5, L.c, 0, -10.6, 0.8), box(1.6, 1.6, 1.6, glow, 0, -6, 1.5)]), j); this.legs.push(j); }
        add(merge([box(8, 3, 5, L.c, 0, 12, 0), box(10, 7, 6.5, L.a, 0, 17, 0), box(7, 2.5, 6.8, L.b, 0, 15, 0), box(3, 3, 0.4, glow, 0, 17.5, 3.3), box(11.5, 2.4, 4, L.b, 0, 20.4, 0)]), this.root);
        for (const sx of [-1, 1]) { const j = joint(this.root, sx * 6.6, 19.5, 0); add(merge([box(3.4, 3.4, 3.4, L.b, 0, 0.6, 0), box(2.4, 6, 2.4, L.c, 0, -3.5, 0), box(3, 5, 3, L.a, 0, -8.4, 0.3), box(3.2, 2.4, 3.2, L.c, 0, -11.6, 0.3)]), j); this.arms.push(j); }
        const hd = joint(this.root, 0, 22, 0); this.head = hd;
        if (this.kind === "jester") add(merge([cyl(0.6, 0.6, 3, "#c8c8c8", 0, 1.5, 0), sph(3, L.a, 0, 4.6, 0), cone(2.6, 4, L.b, 0, 8.6, 0, 0, 0, 0.3), sph(0.8, glow, 0.8, 11, 0), sph(0.8, "#e82a2a", 0, 4.6, 2.9), box(3, 0.6, 0.3, glow, 0, 5.4, 2.8)]), hd);
        else add(merge([box(4.6, 3.6, 4.4, L.a, 0, 1.8, 0), box(3.8, 1.0, 0.4, glow, 0, 2.2, 2.25), box(0.3, 3, 0.3, L.c, 1.6, 4.6, 0), sph(0.4, glow, 1.6, 6.2, 0)]), hd);
        if (this.kind === "jetmech") add(merge([box(16, 0.6, 4, L.b, 0, 19, -3.8, 0, 0, 0), box(1.4, 4, 1.4, L.c, -2.5, 15, -3.8), box(1.4, 4, 1.4, L.c, 2.5, 15, -3.8), cone(0.9, 2, glow, -2.5, 12.4, -3.8, Math.PI), cone(0.9, 2, glow, 2.5, 12.4, -3.8, Math.PI)]), this.root);
        if (this.kind === "steamer") add(merge([cyl(1.2, 1.4, 8, L.c, -2.5, 24, -2.4), cyl(1.2, 1.4, 6, L.c, 2.5, 23, -2.4), tor(1.3, 0.25, L.b, -2.5, 28, -2.4, Math.PI / 2), cyl(2, 2, 6, L.b, 0, 16, -3.6, Math.PI / 2)]), this.root);
        this.s = 8.5; this.h = 27; break;
      }
      case "beast": {
        for (const sx of [-1, 1]) { const j = joint(this.root, sx * 3.6, 7, -1); add(merge([box(3.4, 5, 3.6, L.a, 0, -2.4, 0), box(4, 2, 5, L.c, 0, -5.8, 0.6)]), j); this.legs.push(j); }
        add(merge([ico(7, L.a, 0, 12, 0, 1.15, 1, 0.9, 1), ico(5, L.b, 0, 10, 3.2, 1, 0.9, 0.6, 0), box(8, 3, 6, L.c, 0, 7.4, -0.5)]), this.root);
        for (const sx of [-1, 1]) { const j = joint(this.root, sx * 7.5, 16, 1); add(merge([ico(2.8, L.a, 0, 0, 0, 1, 1, 1, 0), box(3, 8, 3, L.a, 0, -5, 0.5), box(3.6, 6, 3.6, L.a, 0, -11, 1), box(4.4, 2.4, 4.4, L.c, 0, -14.4, 1.4)]), j); this.arms.push(j); }
        const hd = joint(this.root, 0, 18, 3); this.head = hd;
        add(merge([ico(3.6, L.a, 0, 1.8, 0.6, 1, 0.95, 1, 0), box(4.6, 1.6, 2.6, L.c, 0, 0.6, 2.8), sph(0.6, glow, -1.3, 2.6, 3.4), sph(0.6, glow, 1.3, 2.6, 3.4), ...(this.kind === "golem" ? [ico(1.6, "#e84a6a", 2, 4.4, 0, 1, 1, 1, 0), ico(1.4, "#ffd23a", -2.2, 4.2, -0.4, 1, 1, 1, 0)] : this.kind === "yeti" ? [cone(0.8, 3, "#e8eef4", -2.6, 4, 0, 0, 0, 0.5), cone(0.8, 3, "#e8eef4", 2.6, 4, 0, 0, 0, -0.5)] : [box(5, 1, 4, L.b, 0, 4, 0)])]), hd);
        this.s = 9; this.h = 24; break;
      }
      case "crawler": {
        add(merge([ico(8, L.a, 0, 6, 0, 1.2, 0.5, 1, 1), ico(6, L.b, 0, 7.2, -1, 1, 0.45, 1, 0), sph(1, glow, -2.2, 8.4, 6.6), sph(1, glow, 2.2, 8.4, 6.6), box(0.4, 3, 0.4, L.c, -2.2, 9.6, 6), box(0.4, 3, 0.4, L.c, 2.2, 9.6, 6)]), this.root);
        for (let k = 0; k < 6; k++) { const sx = k < 3 ? -1 : 1, z = ((k % 3) - 1) * 4.2; const j = joint(this.root, sx * 7, 6, z); add(merge([box(7, 1.4, 1.4, L.c, sx * 3.4, 1.2, 0, 0, 0, sx * 0.5), box(1.4, 7, 1.4, L.a, sx * 7, -2.4, 0, 0, 0, -sx * 0.2)]), j); this.legs.push(j); }
        for (const sx of [-1, 1]) {
          const j = joint(this.root, sx * 5, 6, 7);
          if (this.kind === "crab") add(merge([box(1.8, 1.8, 6, L.a, 0, 0, 2.6), ico(3, L.a, 0, 0.6, 6.4, 1, 0.7, 1.3, 0), box(1.2, 1, 4.4, L.c, sx * 1.4, 0.4, 8.6)]), j);
          else add(merge([cone(1.2, 7, L.b, 0, 1.6, 4.6, Math.PI / 2 - 0.4, 0, 0)]), j);
          this.arms.push(j);
        }
        this.s = 10; this.h = 14; break;
      }
      case "bird": {
        for (const sx of [-1, 1]) { const j = joint(this.root, sx * 2.6, 9, 0); add(merge([cyl(0.7, 0.7, 9, L.c, 0, -4.5, 0), box(4, 0.8, 4, L.c, 0, -9, 1)]), j); this.legs.push(j); }
        add(merge([sph(7, L.a, 0, 14, 0, 1, 0.95, 1.2, 10), sph(4, L.a, 0, 21, 5, 1, 1, 1, 9), cone(1.2, 3, L.c, 0, 21, 9.4, Math.PI / 2), box(1.2, 3, 0.6, L.b, 0, 18.4, 8.4), sph(0.8, glow, -2, 22, 7.8), sph(0.8, glow, 2, 22, 7.8), box(0.6, 4, 5, glow, 0, 26, 4)]), this.root);
        for (let k = 0; k < 5; k++) add(merge([box(0.5, 10, 3.4, k % 2 ? L.b : "#2a6a3a", 0, 5, 0, 0, 0, (k - 2) * 0.3)]), this.root, 0, 14, -7).rotation.x = -0.6;
        for (const sx of [-1, 1]) { const j = joint(this.root, sx * 6.6, 16, 0); add(merge([box(1.2, 8, 9, L.a, 0, -3, -1)]), j); this.arms.push(j); }
        this.s = 8.5; this.h = 26; break;
      }
      case "serpent": {
        const hd = joint(this.group, 0, 5, 0); this.head = hd;
        add(merge([box(6, 4.4, 8, L.a, 0, 0, 1), box(5, 1.6, 4.4, L.c, 0, -1.8, 4.6), cone(0.9, 5, L.b, -2.2, 3.6, -1.8, -0.7), cone(0.9, 5, L.b, 2.2, 3.6, -1.8, -0.7), sph(0.9, glow, -2, 1.4, 4.6), sph(0.9, glow, 2, 1.4, 4.6), box(0.6, 0.6, 5, "#ffffff", -2, -2.6, 5.4), box(0.6, 0.6, 5, "#ffffff", 2, -2.6, 5.4)]), hd);
        for (let k = 0; k < 14; k++) { const sg = new THREE.Object3D(); this.group.add(sg); const r = 3.2 - k * 0.15; add(merge([sph(r, k % 2 ? L.a : L.c, 0, 0, 0, 1, 1, 1, 8), cone(r * 0.4, r * 1.2, L.b, 0, r * 0.9, 0, 0, 0, 0, 5), tor(r * 0.9, 0.2, L.glow === L.a ? "!#3affe8" : glow, 0, 0, 0, 0, 0, 0, 10)]), sg); this.segs.push(sg); }
        for (let k = 0; k < 400; k++) this.trail.push(new THREE.Vector3());
        this.s = 9; this.h = 10; break;
      }
      case "tripod": {
        add(merge([sph(7, L.a, 0, 22, 0, 1, 0.55, 1, 12), tor(6.4, 0.5, glow, 0, 21, 0, Math.PI / 2, 0, 0, 20), sph(2, glow, 0, 19, 5.6), cyl(3, 4, 3, L.b, 0, 18, 0, 0, 0, 0, 10), box(0.4, 5, 0.4, L.b, 0, 27, 0), sph(0.6, glow, 0, 29.8, 0)]), this.root);
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; const j = joint(this.root, Math.sin(a) * 3, 18, Math.cos(a) * 3); j.rotation.y = a; add(merge([box(1.4, 1.4, 9, L.b, 0, 0, 4.2, 0.5), box(1.2, 16, 1.2, L.c, 0, -8, 8.4), box(3, 1, 3, L.b, 0, -16.6, 8.4)]), j); this.legs.push(j); }
        this.s = 9; this.h = 30; break;
      }
    }
    const k = L.size; this.group.scale.setScalar(k); this.s *= k; this.h *= k;
    this.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !this.mats.includes(m)) this.mats.push(m); });
  }
  /** pose for this frame: x, z, facing, walking speed (0..1), the time, an attack wind-up (0..1), down (0..1 collapse), stomp (0..1) */
  pose(x: number, z: number, face: number, walk: number, dt: number, windup: number, down: number, stomp: number) {
    this.ph += dt * (1.2 + walk * 2.2);
    const s = Math.sin(this.ph), c = Math.cos(this.ph);
    const g = this.group; g.position.set(x, 0, z);
    const L = this.look;
    if (L.body === "serpent") {
      // the head weaves; the body follows the head's trail
      const hd = this.head!; hd.position.set(Math.sin(this.ph * 0.8) * 2, 5 + Math.sin(this.ph * 1.3) * 1.5 + windup * 4 - down * 4, 0); hd.rotation.set(-windup * 0.5 + down * 0.4, Math.sin(this.ph * 0.8) * 0.3, 0);
      g.rotation.y = face;
      const tr = this.trail;
      if (!this.primed) { this.primed = true; for (let k = 0; k < tr.length; k++) tr[k].set(x - Math.sin(face) * k * 0.12, 5, z - Math.cos(face) * k * 0.12); }
      const v = tr.pop()!; v.set(x + Math.sin(face) * 3 + Math.cos(face) * hd.position.x, hd.position.y, z + Math.cos(face) * 3 - Math.sin(face) * hd.position.x); tr.unshift(v);
      const inv = 1 / g.scale.x;
      for (let k = 0; k < this.segs.length; k++) {
        const p = tr[Math.min(tr.length - 1, 8 + k * 8)];
        const lx = p.x - x, lz = p.z - z, ca = Math.cos(-face), sa = Math.sin(-face);
        this.segs[k].position.set((lx * ca + lz * sa) * inv, Math.max(2.4 - down * 1.5, p.y - k * 0.12 - down * 2) * inv, (-lx * sa + lz * ca) * inv);
      }
      return;
    }
    g.rotation.y = face;
    this.root.position.y = Math.abs(s) * 0.6 * walk - down * (this.h * 0.18) - stomp * 1.5 + windup * 0.8;
    this.root.rotation.x = down * 0.35 + windup * -0.12 + stomp * 0.12;
    this.root.rotation.z = down * 0.15;
    if (L.body === "crawler") {
      for (let k = 0; k < this.legs.length; k++) { const side = k < 3 ? -1 : 1, p = (k % 2 ? s : -s) * walk; this.legs[k].rotation.set(0, p * 0.4, side * (0.15 + Math.max(0, -p) * 0.4) - down * side * 0.5); }
      for (let k = 0; k < this.arms.length; k++) this.arms[k].rotation.set(-windup * 0.9 + Math.sin(this.ph * 0.7 + k) * 0.15 + stomp * 0.8, (k ? -1 : 1) * (0.3 + windup * 0.4), 0);
    } else if (L.body === "tripod") {
      for (let k = 0; k < 3; k++) this.legs[k].rotation.x = Math.sin(this.ph + k * 2.1) * 0.18 * walk + down * 0.5;
    } else {
      this.legs.forEach((l, k) => { l.rotation.x = (k ? s : -s) * 0.45 * walk + down * 0.6; });
      this.arms.forEach((a, k) => { a.rotation.x = (k ? -s : s) * 0.35 * walk - windup * 2.2 + stomp * 1.4 + down * 0.4; a.rotation.z = (k ? -1 : 1) * (0.12 + windup * 0.3); });
      if (L.body === "bird") this.arms.forEach((a, k) => { a.rotation.z = (k ? -1 : 1) * (0.2 + Math.max(0, Math.sin(this.ph * 3)) * 0.5 * windup); });
    }
    if (this.head) this.head.rotation.set(-windup * 0.4 + down * 0.5, Math.sin(this.ph * 0.5) * 0.25, 0);
    void c;
  }
  /** sink into a hole: progress 0..1 */
  sink(k: number) { this.group.position.y = -k * (this.h + 10); this.group.rotation.z = k * 0.8; }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); }
}
