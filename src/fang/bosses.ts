// Sunfang Run: the twelve bosses, each a big animated model that runs, flies or slithers ahead of you on the path
// facing back at you. Flyers: Skytalon the stone roc (two-jointed feathered wings, a gold beak and talons), the Lantern
// Lich (a floating robed skeleton king with a lantern and a staff) and Thunderjaw the storm wyvern. Serpents: Vinemaw
// (a flytrap serpent), Tidecoil (the lagoon dragon), the Paper Dragon of the festival and the Abyss Kraken — a head
// and a chain of body rings that wave through the air. Walkers: Rimehorn the ice mammoth golem, Scarabus the scarab
// king, Magmaul the lava golem, Prismback the crystal tortoise and, at the very end, the Sunfang colossus itself.
import * as THREE from "three";
import { blob, box, capsule, cone, cyl, merge, rbox, shade, sphere, torus } from "./kit";
import { ColossusRig } from "./rigs";
import type { BossDef } from "./data";

const J = (x = 0, y = 0, z = 0, parent?: THREE.Object3D) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent?.add(o); return o; };

export class BossRig {
  readonly group = new THREE.Group(); readonly def: BossDef;
  /** the weak point the gun aims at (world position read from it) */
  readonly core: THREE.Object3D;
  /** how high above the path it moves */
  readonly hover: number;
  private geos: THREE.BufferGeometry[] = []; private mats: THREE.Material[] = [];
  private mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; private glow: THREE.MeshBasicMaterial;
  private wings: THREE.Object3D[] = []; private tips: THREE.Object3D[] = []; private segs: THREE.Object3D[] = []; private arms: THREE.Object3D[] = []; private legs: THREE.Object3D[] = [];
  private head: THREE.Object3D; private jaw: THREE.Object3D | null = null; private tentacles: THREE.Object3D[][] = [];
  private colossus: ColossusRig | null = null; private hurtT = 0;
  constructor(def: BossDef, lite: boolean) {
    this.def = def;
    this.mat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 });
    this.glow = new THREE.MeshBasicMaterial({ color: def.glow, toneMapped: false });
    this.mats.push(this.mat, this.glow);
    const add = (g: THREE.BufferGeometry, p: THREE.Object3D, m: THREE.Material = this.mat) => { const o = new THREE.Mesh(g, m); o.castShadow = true; p.add(o); this.geos.push(g); return o; };
    const A = def.col, B = def.col2, G = def.glow, dk = shade(A, 0.7);
    const root = J(0, 0, 0, this.group);
    this.head = J(0, 0, 0, root);
    this.hover = def.kind === "flyer" ? 6.5 : def.kind === "serpent" ? 3.2 : 0;
    switch (def.id) {
      case "skytalon": {
        this.head = J(0, 0.6, 1.6, root);
        add(merge([sphere(1.6, A, 0, 0, 0, 1, 0.9, 1.5, 12), ...[0, 1, 2, 3].map((k) => rbox(1.4 - k * 0.2, 0.2, 0.7, 0.08, k % 2 ? dk : B, 0, 0.9 - k * 0.15, 0.8 - k * 0.7))]), root);
        add(merge([sphere(0.95, A, 0, 0.3, 0, 1, 1, 1.1, 12), rbox(1.3, 0.3, 0.9, 0.1, B, 0, 0.9, -0.2)]), this.head);
        add(merge([cone(0.45, 1.1, 6, "#E8B83A", 0, 0.05, 1.2, Math.PI / 2, 0, 0), cone(0.3, 0.5, 6, "#E8B83A", 0, -0.3, 1.45, Math.PI * 0.75, 0, 0)]), this.head);
        add(merge([sphere(0.15, "#fff", -0.42, 0.45, 0.7), sphere(0.15, "#fff", 0.42, 0.45, 0.7)]), this.head, this.glow);
        for (const sx of [-1, 1]) {
          const w = J(sx * 1.2, 0.5, 0.2, root); this.wings.push(w);
          add(merge([0, 1, 2, 3].map((k) => rbox(1.6, 0.14, 1.1 - k * 0.12, 0.05, k % 2 ? A : dk, sx * 1.0, -k * 0.05, -0.3 - k * 0.32, 0, sx * k * 0.05, 0))), w);
          const tip = J(sx * 1.9, 0, 0, w); this.tips.push(tip);
          add(merge([0, 1, 2, 3, 4].map((k) => rbox(2.0, 0.1, 0.5, 0.04, k % 2 ? B : A, sx * 1.1, -k * 0.03, -0.2 - k * 0.38, 0, sx * (0.1 + k * 0.1), 0))), tip);
        }
        add(merge([0, 1, 2, 3, 4].map((k) => rbox(0.5, 0.1, 1.8, 0.04, k % 2 ? B : A, (k - 2) * 0.4, 0, -2.4, 0, (k - 2) * 0.2, 0))), root);
        for (const sx of [-1, 1]) { const l = J(sx * 0.6, -1.2, 0.4, root); this.legs.push(l); add(merge([capsule(0.2, 0.8, B, 0, -0.5, 0), ...[0, 1, 2].map((k) => cone(0.08, 0.45, 4, "#E8B83A", (k - 1) * 0.18, -1.1, 0.25, Math.PI * 0.65, 0, 0))]), l); }
        break;
      }
      case "thunderjaw": {
        add(merge([sphere(1.4, A, 0, 0, 0, 1, 0.85, 1.6, 12), sphere(1.0, shade(A, 1.25), 0, -0.4, 0.4, 1, 0.6, 1.4, 10), ...[0, 1, 2, 3, 4].map((k) => cone(0.18, 0.6, 4, G, 0, 1.0, 1.2 - k * 0.6))]), root, this.mat);
        let p: THREE.Object3D = J(0, 0.5, 1.9, root);
        for (let k = 0; k < 3; k++) { const n = J(0, 0.25, k === 0 ? 0 : 0.6, p); this.segs.push(n); add(sphere(0.55 - k * 0.05, A, 0, 0, 0.3, 1, 1, 1.2, 10), n); p = n; }
        this.head = J(0, 0.2, 0.7, p);
        add(merge([rbox(1.1, 0.8, 1.4, 0.25, A, 0, 0, 0.3), cone(0.18, 0.9, 5, B, -0.4, 0.55, -0.2, -0.9, 0, 0.3), cone(0.18, 0.9, 5, B, 0.4, 0.55, -0.2, -0.9, 0, -0.3)]), this.head);
        add(merge([sphere(0.12, "#fff", -0.36, 0.2, 0.85), sphere(0.12, "#fff", 0.36, 0.2, 0.85)]), this.head, this.glow);
        this.jaw = J(0, -0.3, 0.2, this.head); add(merge([rbox(0.9, 0.25, 1.1, 0.1, dk, 0, -0.1, 0.45), ...[-0.3, 0, 0.3].map((x) => cone(0.06, 0.2, 4, "#fff", x, 0.06, 0.9, Math.PI, 0, 0))]), this.jaw);
        for (const sx of [-1, 1]) {
          const w = J(sx * 1.1, 0.6, 0.3, root); this.wings.push(w);
          add(merge([cyl(0.1, 0.07, 2.4, 6, B, sx * 1.2, 0, 0, 0, 0, Math.PI / 2), box(2.4, 0.05, 1.6, shade(A, 0.85), sx * 1.2, -0.05, -0.75)]), w);
          const tip = J(sx * 2.4, 0, 0, w); this.tips.push(tip);
          add(merge([cyl(0.07, 0.04, 2.6, 6, B, sx * 1.3, 0, 0, 0, 0, Math.PI / 2), box(2.6, 0.04, 1.3, shade(A, 0.75), sx * 1.25, -0.05, -0.6, 0, sx * 0.15, 0), cone(0.1, 0.4, 4, G, sx * 2.6, 0, 0, 0, 0, -sx * Math.PI / 2)]), tip);
        }
        p = J(0, 0, -2.0, root);
        for (let k = 0; k < 6; k++) { const s = J(0, 0, k === 0 ? 0 : -0.7, p); this.segs.push(s); add(merge([sphere(0.5 - k * 0.06, A, 0, 0, -0.35, 1, 1, 1.3, 8), cone(0.1, 0.35, 4, G, 0, 0.45 - k * 0.05, -0.35)]), s); p = s; }
        break;
      }
      case "lich": {
        add(merge([cone(1.6, 3.6, 10, B, 0, -1.6, 0, Math.PI, 0, 0), rbox(1.5, 1.2, 0.9, 0.3, A, 0, 0.6, 0), ...[0, 1, 2].map((k) => box(1.2, 0.08, 0.2, shade(A, 0.75), 0, 0.85 - k * 0.25, 0.45)), torus(0.9, 0.12, "#C8A86A", 0, 0.1, 0, Math.PI / 2, 0, 0, 16)]), root);
        this.head = J(0, 1.6, 0.1, root);
        add(merge([sphere(0.6, A, 0, 0, 0, 1, 1.1, 1, 12), box(0.5, 0.25, 0.4, A, 0, -0.5, 0.15), ...[0, 1, 2, 3, 4].map((k) => cone(0.1, 0.45, 4, "#E8C24A", -0.4 + k * 0.2, 0.7, 0)), torus(0.55, 0.08, "#E8C24A", 0, 0.48, 0, Math.PI / 2, 0, 0, 14), box(0.5, 0.15, 0.15, "#1A1420", 0, -0.2, 0.5)]), this.head);
        add(merge([sphere(0.14, "#fff", -0.22, 0.05, 0.5), sphere(0.14, "#fff", 0.22, 0.05, 0.5)]), this.head, this.glow);
        for (const sx of [-1, 1]) {
          const a = J(sx * 0.9, 0.9, 0, root); this.arms.push(a);
          add(merge([capsule(0.16, 1.0, B, 0, -0.6, 0), capsule(0.1, 0.8, A, 0, -1.5, 0.3, 0.5, 0, 0)]), a);
          if (sx > 0) { add(merge([cyl(0.06, 0.06, 3.2, 6, "#5A3A2A", 0.1, -1.6, 0.7)]), a); add(sphere(0.3, "#fff", 0.1, 0.0, 0.7), a, this.glow); }
          else { add(merge([cyl(0.04, 0.04, 0.6, 6, "#3A3A3A", 0, -2.1, 0.6), box(0.5, 0.06, 0.5, "#3A3A3A", 0, -2.4, 0.6)]), a); add(merge([cyl(0.2, 0.2, 0.5, 8, "#fff", 0, -2.7, 0.6)]), a, this.glow); }
        }
        for (let k = 0; k < 6; k++) { const s = J(Math.cos(k) * 1.1, -2.8, Math.sin(k) * 1.1, root); this.segs.push(s); add(box(0.5, 1.6, 0.06, shade(B, 0.85), 0, -0.6, 0, 0, k, 0), s); }
        break;
      }
      case "vinemaw": case "tidecoil": case "dragon": {
        this.head = J(0, 0, 0, root);
        if (def.id === "vinemaw") {
          add(merge([sphere(1.2, A, 0, 0, 0, 1.1, 1, 1, 12), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => box(0.9, 0.08, 1.6, k % 2 ? "#5AAE3A" : dk, Math.cos(k * 0.785) * 1.3, Math.sin(k * 0.785) * 1.3, -0.6, Math.sin(k * 0.785) * 0.6, 0, -Math.cos(k * 0.785) * 0.6))]), this.head);
          const top = J(0, 0.25, 0.6, this.head); this.segs.push(top);
          add(merge([sphere(1.3, "#C83A5A", 0, 0, 0.6, 1, 0.45, 1.1, 10), ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) => cone(0.1, 0.45, 4, "#FFF6D2", x, -0.3, 1.5, Math.PI, 0, 0))]), top);
          this.jaw = J(0, -0.25, 0.6, this.head);
          add(merge([sphere(1.3, "#A82A4A", 0, 0, 0.6, 1, 0.45, 1.1, 10), ...[-0.8, -0.4, 0, 0.4, 0.8].map((x) => cone(0.1, 0.45, 4, "#FFF6D2", x, 0.3, 1.5))]), this.jaw);
          add(merge([sphere(0.15, "#fff", -0.6, 0.7, 0.9), sphere(0.15, "#fff", 0.6, 0.7, 0.9)]), this.head, this.glow);
        } else if (def.id === "tidecoil") {
          add(merge([rbox(1.6, 1.2, 2.2, 0.4, A, 0, 0, 0.3), rbox(1.0, 0.6, 1.0, 0.25, shade(A, 1.15), 0, -0.2, 1.5), cone(0.16, 1.2, 5, B, -0.5, 0.9, -0.5, -1.0, 0, 0.3), cone(0.16, 1.2, 5, B, 0.5, 0.9, -0.5, -1.0, 0, -0.3), ...[-1, 1].map((sx) => box(0.05, 0.05, 1.6, B, sx * 0.55, -0.35, 2.2, 0, sx * 0.4, 0)), ...[-1, 1].map((sx) => box(0.08, 1.0, 0.9, G, sx * 0.85, 0.2, -0.2, 0, 0, sx * 0.4))]), this.head);
          add(merge([sphere(0.16, "#fff", -0.5, 0.35, 1.25), sphere(0.16, "#fff", 0.5, 0.35, 1.25)]), this.head, this.glow);
          this.jaw = J(0, -0.45, 0.6, this.head); add(merge([rbox(1.0, 0.3, 1.5, 0.12, shade(A, 0.8), 0, -0.1, 0.8)]), this.jaw);
        } else {
          add(merge([rbox(1.8, 1.4, 1.8, 0.45, A, 0, 0, 0.2), rbox(1.2, 0.7, 1.1, 0.3, shade(A, 1.1), 0, -0.25, 1.2), ...[-1, 1].map((sx) => sphere(0.42, "#FFFFFF", sx * 0.55, 0.45, 1.0, 1, 1, 0.7, 10)), ...[-1, 1].map((sx) => cone(0.18, 1.1, 5, B, sx * 0.55, 1.1, -0.3, -0.7, 0, sx * -0.4)), ...[0, 1, 2, 3, 4, 5].map((k) => box(0.12, 0.9, 0.12, B, -0.6 + k * 0.24, -0.9, 0.9)), torus(0.9, 0.1, B, 0, 0, -0.4, 0, 0, 0, 16)]), this.head);
          add(merge([sphere(0.2, "#1A1A1A", -0.55, 0.45, 1.3), sphere(0.2, "#1A1A1A", 0.55, 0.45, 1.3)]), this.head);
          add(merge([sphere(0.1, "#fff", -0.5, 0.52, 1.43), sphere(0.1, "#fff", 0.5, 0.52, 1.43)]), this.head, this.glow);
          this.jaw = J(0, -0.55, 0.6, this.head); add(merge([rbox(1.1, 0.3, 1.0, 0.12, shade(A, 0.8), 0, -0.1, 0.5), box(0.9, 0.06, 0.2, "#fff", 0, 0.08, 0.95)]), this.jaw);
        }
        const n = 13;
        for (let k = 0; k < n; k++) {
          const s = J(0, 0, -1.6 - k * 1.05, root); this.segs.push(s);
          const r = 1.0 - k * 0.045;
          const parts: THREE.BufferGeometry[] = [sphere(r, k % 2 ? A : shade(A, 0.88), 0, 0, 0, 1, 1, 1.15, 10)];
          if (def.id === "vinemaw") parts.push(box(0.8, 0.06, 0.8, "#5AAE3A", r * 0.8, 0.3, 0, 0, 0, -0.6), box(0.8, 0.06, 0.8, "#5AAE3A", -r * 0.8, 0.3, 0, 0, 0, 0.6));
          if (def.id === "tidecoil") parts.push(box(0.08, 0.7, 0.8, G, 0, r * 0.9, 0), sphere(r * 0.7, B, 0, -r * 0.35, 0, 1, 0.6, 1.1, 8));
          if (def.id === "dragon") parts.push(torus(r * 0.95, 0.08, B, 0, 0, 0, 0, 0, 0, 14), ...[0, 1, 2].map((q) => box(0.1, 0.5, 0.5, B, 0, r + 0.15, -0.3 + q * 0.3)));
          add(merge(parts), s);
        }
        break;
      }
      case "kraken": {
        this.head = J(0, 1.2, 0, root);
        add(merge([sphere(1.9, A, 0, 0.8, -0.4, 1, 1.3, 1.1, 14), sphere(1.4, B, 0, -0.3, 0.6, 1, 0.8, 1, 12), ...[0, 1, 2, 3, 4].map((k) => sphere(0.25, shade(B, 1.1), -1 + k * 0.5, 1.6, 1.1, 1, 1, 0.5, 6))]), this.head);
        add(merge([sphere(0.32, "#fff", -0.7, 0.2, 1.35), sphere(0.32, "#fff", 0.7, 0.2, 1.35)]), this.head, this.glow);
        for (let t = 0; t < 6; t++) {
          const a = (t / 6) * Math.PI * 2, chain: THREE.Object3D[] = [];
          let p: THREE.Object3D = J(Math.cos(a) * 1.1, -0.8, Math.sin(a) * 1.1 + 0.4, this.head);
          for (let k = 0; k < 7; k++) { const s = J(0, -0.55, 0, p); chain.push(s); add(merge([sphere(0.36 - k * 0.04, k % 2 ? A : B, 0, -0.25, 0, 1, 1.3, 1, 8)]), s); p = s; }
          this.tentacles.push(chain);
        }
        break;
      }
      case "rimehorn": case "prismback": case "scarabus": {
        const ice = def.id === "rimehorn", tort = def.id === "prismback";
        add(merge(tort ? [sphere(2.6, A, 0, 2.4, 0, 1, 0.65, 1.15, 14), rbox(4.4, 0.6, 5.0, 0.25, B, 0, 1.6, 0)] : ice ? [rbox(3.6, 2.8, 4.6, 0.8, A, 0, 3.0, 0), rbox(3.0, 1.0, 3.6, 0.5, shade(A, 1.1), 0, 4.4, -0.2)] : [sphere(2.0, A, -0.02, 2.4, 0, 1.0, 0.7, 1.4, 14), box(0.06, 1.2, 5.4, "#1A1A1A", 0, 3.4, 0)]), root);
        const spikes: THREE.BufferGeometry[] = [];
        if (tort) for (let k = 0; k < 9; k++) spikes.push(cone(0.35, 1.6, 5, k % 2 ? "#fff" : G, Math.cos(k * 1.3) * 1.4, 3.8 + (k % 3) * 0.2, Math.sin(k * 1.7) * 1.8, Math.sin(k) * 0.3, 0, Math.cos(k) * 0.3));
        if (ice) for (let k = 0; k < 7; k++) spikes.push(cone(0.3, 1.2, 5, "#fff", -1.2 + k * 0.4, 5.0, -1.6 + (k % 3) * 0.8));
        if (!tort && !ice) spikes.push(sphere(0.5, "#fff", 0, 3.9, -1.2, 1, 0.6, 1));
        if (spikes.length) add(merge(spikes), root, this.glow);
        this.head = J(0, ice ? 3.2 : 2.0, ice ? 2.6 : 2.6, root);
        if (ice) {
          add(merge([rbox(2.0, 1.8, 1.8, 0.5, A, 0, 0.4, 0.3), torus(1.2, 0.18, "#FFFFFF", -1.0, -0.6, 1.0, 0, Math.PI / 2, 0, 12), torus(1.2, 0.18, "#FFFFFF", 1.0, -0.6, 1.0, 0, Math.PI / 2, 0, 12)]), this.head);
          let p: THREE.Object3D = J(0, -0.3, 1.2, this.head);
          for (let k = 0; k < 6; k++) { const s = J(0, -0.4, 0.05, p); this.segs.push(s); add(sphere(0.32 - k * 0.03, shade(A, 0.9), 0, -0.2, 0), s); p = s; }
        } else if (tort) add(merge([sphere(0.8, shade(A, 1.2), 0, 0, 0.4, 1, 0.85, 1.2, 10), capsule(0.45, 0.8, shade(A, 1.2), 0, -0.2, -0.5, Math.PI / 2, 0, 0)]), this.head);
        else add(merge([rbox(1.4, 0.8, 1.2, 0.3, B, 0, 0, 0.2), cone(0.3, 1.6, 5, A, 0, 0.8, 0.6, -0.5, 0, 0), ...[-1, 1].map((sx) => cone(0.08, 0.7, 4, B, sx * 0.4, -0.2, 1.0, Math.PI / 2.4, 0, sx * 0.4))]), this.head);
        add(merge([sphere(0.14, "#fff", -0.42, ice ? 0.8 : 0.2, ice ? 1.2 : 0.9), sphere(0.14, "#fff", 0.42, ice ? 0.8 : 0.2, ice ? 1.2 : 0.9)]), this.head, this.glow);
        const legN = def.id === "scarabus" ? 6 : 4;
        for (let k = 0; k < legN; k++) {
          const sx = k % 2 ? 1 : -1, z = legN === 6 ? (Math.floor(k / 2) - 1) * 1.6 : (k < 2 ? 1.5 : -1.5);
          const l = J(sx * (tort ? 2.0 : ice ? 1.5 : 1.6), ice ? 1.8 : 1.8, z, root); this.legs.push(l);
          if (def.id === "scarabus") add(merge([cyl(0.12, 0.1, 1.6, 6, B, sx * 0.6, -0.4, 0, 0, 0, sx * 1.0), cyl(0.1, 0.06, 1.6, 6, B, sx * 1.2, -1.2, 0, 0, 0, sx * -0.3)]), l);
          else add(merge([rbox(1.1, ice ? 2.0 : 1.4, 1.1, 0.3, ice ? shade(A, 0.85) : shade(A, 1.15), 0, ice ? -0.9 : -0.7, 0), rbox(1.3, 0.35, 1.3, 0.12, B, 0, ice ? -1.85 : -1.45, 0)]), l);
        }
        break;
      }
      case "magmaul": {
        add(merge([blob(2.0, A, 0, 4.2, 0, 1.2, 1.1, 0.9, 1), blob(1.4, dk, 0, 2.6, 0, 1, 0.8, 0.8, 1), blob(0.9, B, -1.6, 5.0, 0, 1, 1, 1, 1), blob(0.9, B, 1.6, 5.0, 0, 1, 1, 1, 1)]), root);
        add(merge([0, 1, 2, 3, 4, 5].map((k) => box(0.12, 1.4, 0.12, "#fff", Math.cos(k) * 1.6, 4.0 + Math.sin(k * 2) * 0.6, 1.3, 0, 0, k))), root, this.glow);
        this.head = J(0, 5.9, 0.6, root);
        add(merge([blob(0.8, A, 0, 0, 0, 1, 0.9, 1, 1), cone(0.25, 0.7, 4, B, -0.5, 0.6, -0.1, 0, 0, 0.4), cone(0.25, 0.7, 4, B, 0.5, 0.6, -0.1, 0, 0, -0.4)]), this.head);
        add(merge([box(0.25, 0.12, 0.1, "#fff", -0.28, 0.1, 0.72), box(0.25, 0.12, 0.1, "#fff", 0.28, 0.1, 0.72), box(0.5, 0.1, 0.1, "#fff", 0, -0.35, 0.7)]), this.head, this.glow);
        for (const sx of [-1, 1]) { const a = J(sx * 2.4, 5.0, 0, root); this.arms.push(a); add(merge([blob(0.7, B, 0, -0.9, 0, 1, 1.4, 1, 1), blob(1.1, A, 0, -2.6, 0.3, 1, 1, 1, 1)]), a); }
        for (const sx of [-1, 1]) { const l = J(sx * 1.0, 2.0, 0, root); this.legs.push(l); add(merge([blob(0.75, dk, 0, -0.9, 0, 1, 1.3, 1, 1), rbox(1.3, 0.4, 1.5, 0.15, B, 0, -1.8, 0.2)]), l); }
        break;
      }
      case "sunfang": {
        this.colossus = new ColossusRig(lite, A, B, "#FFD23A", G); this.colossus.group.scale.setScalar(1.35); root.add(this.colossus.group);
        this.head = J(0, 4.6, 3.8, root);
        break;
      }
    }
    this.core = J(0, 0, 0.6, this.head);
  }
  /** t: time, attack 0..1 winding up, speed of its run */
  animate(t: number, attack: number, gait: number, dt: number) {
    this.hurtT = Math.max(0, this.hurtT - dt);
    const hurt = this.hurtT > 0 ? 1 : 0;
    this.glow.color.set(hurt ? "#FFFFFF" : this.def.glow);
    if (this.colossus) { this.colossus.animate(t, gait, attack); return; }
    const fl = Math.sin(t * 3.4);
    for (let i = 0; i < this.wings.length; i++) { const s = i ? -1 : 1; this.wings[i].rotation.z = s * (fl * 0.55 + 0.1); this.tips[i].rotation.z = s * (Math.sin(t * 3.4 - 0.7) * 0.5); }
    if (this.def.kind === "flyer") this.group.children[0].position.y = Math.sin(t * 1.7) * 0.5;
    if (this.def.id === "lich") { for (let i = 0; i < this.segs.length; i++) this.segs[i].rotation.x = Math.sin(t * 2.5 + i) * 0.25; for (let i = 0; i < this.arms.length; i++) this.arms[i].rotation.x = -0.4 - attack * 1.6 + Math.sin(t * 1.4 + i) * 0.15; }
    else if (this.def.kind === "serpent" && this.def.id !== "kraken") {
      for (let i = 0; i < this.segs.length; i++) { const s = this.segs[i]; if (s.parent === this.head) { s.rotation.x = -attack * 0.6; continue; } const k = i; s.position.x = Math.sin(t * 2.6 - k * 0.55) * (0.6 + k * 0.08); s.position.y = Math.sin(t * 1.9 - k * 0.5) * (0.4 + k * 0.05); }
      this.head.rotation.y = Math.sin(t * 2.6) * 0.15; this.head.position.x = Math.sin(t * 2.6) * 0.5;
    } else if (this.def.id === "thunderjaw") { for (let i = 0; i < this.segs.length; i++) this.segs[i].rotation.y = Math.sin(t * 2.2 - i * 0.6) * 0.2; }
    else if (this.def.id === "skytalon") { for (const l of this.legs) l.rotation.x = -0.4 - attack * 0.8; }
    if (this.tentacles.length) for (let a = 0; a < this.tentacles.length; a++) { const ch = this.tentacles[a]; for (let k = 0; k < ch.length; k++) { ch[k].rotation.x = Math.sin(t * 2.4 + a + k * 0.5) * 0.35 - attack * 0.2; ch[k].rotation.z = Math.cos(t * 1.8 + a * 1.3 + k * 0.4) * 0.35; } }
    if (this.def.kind === "walker" && this.def.id !== "sunfang") {
      for (let i = 0; i < this.legs.length; i++) this.legs[i].rotation.x = Math.sin(gait + (i % 2 ? Math.PI : 0) + Math.floor(i / 2) * 1.2) * 0.45;
      for (let i = 0; i < this.arms.length; i++) this.arms[i].rotation.x = Math.sin(gait + i * Math.PI) * 0.4 - attack * 1.8;
      for (let i = 0; i < this.segs.length; i++) this.segs[i].rotation.x = Math.sin(t * 2 - i * 0.5) * 0.25 + attack * 0.3;
      this.group.children[0].position.y = Math.abs(Math.sin(gait)) * 0.25;
    }
    if (this.jaw) this.jaw.rotation.x = 0.1 + attack * 0.7 + Math.max(0, Math.sin(t * 2.1)) * 0.08;
    this.head.rotation.x = -attack * 0.25;
  }
  hurt() { this.hurtT = 0.08; }
  dispose() { this.group.removeFromParent(); this.colossus?.dispose(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}
