// The Rummage Gang's twelve junk machines, one guarding each island, each piloted by a raccoon captain: the Clatterclaw
// Digger (a scrap crab), the Petal Shredder (a mower with a spinning blade), the Bongo Totem (three hopping drum faces),
// Sub-Rummage (a land submarine), the Scarecrow Thresher, the Plow Yeti, the Magma Wagon, the Gumball Crusher, the Wheel
// of Woe, Zeppelin Rummage (a bomber blimp), the Geode Golem and Baron Rummage's Mega Mech. Each is a rig of animated
// parts — legs that stride, claws and arms that rise and slam, blades, wheels, reels and propellers that spin, a
// glowing core that pulses faster as it breaks — and smokes and sparks as its health drops.
import * as THREE from "three";
import { box, cap, cone, cyl, dode, hemi, lathe, merge, mirror, plate, rbox, sph, star, tor, type G } from "./kit";
import { rigMat, type WorldUniforms } from "./mat";
import { MODELS } from "./models";
import type { BossKind } from "./islands";

/** bake instance colours into a model's "@a / @b / @c" parts (for single, non-instanced meshes) */
export function bake(g: G, a: string, b: string, c = "#FFFFFF"): G {
  const col = g.attributes.color, p = g.attributes.paint, A = new THREE.Color(a), B = new THREE.Color(b), C = new THREE.Color(c);
  for (let i = 0; i < col.count; i++) {
    const k = p.getX(i); if (k < 0.5 || (k > 3.5 && k < 6.5)) continue;
    const L = k < 1.5 || k > 6.5 ? A : k < 2.5 ? B : C;
    col.setXYZ(i, col.getX(i) * L.r, col.getY(i) * L.g, col.getZ(i) * L.b);
    if (k > 6.5) p.setX(i, 6);
  }
  col.needsUpdate = true;
  return g;
}

export interface BossRig { root: THREE.Group; body: THREE.Group; legs: THREE.Group[]; spin: { o: THREE.Object3D; ax: "x" | "y" | "z"; sp: number }[]; armL: THREE.Group | null; armR: THREE.Group | null; core: THREE.Mesh; hitR: number; height: number; fly: number; hop: boolean }
const DK = "#3A3A46", RIV = "#C8CCD4";

export class Boss {
  rig: BossRig; private mat: THREE.MeshPhongMaterial; private meshes: THREE.Mesh[] = [];
  constructor(private scene: THREE.Scene, u: WorldUniforms, readonly kind: BossKind) {
    this.mat = rigMat(u, true);
    this.rig = this.build(kind);
    scene.add(this.rig.root);
  }
  private mesh(parent: THREE.Object3D, g: G) { const m = new THREE.Mesh(g, this.mat); m.castShadow = true; parent.add(m); this.meshes.push(m); return m; }
  private grp(parent: THREE.Object3D, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  private pilot(parent: THREE.Object3D, x: number, y: number, z: number, s = 1, crown = false) {
    const g = bake(MODELS.scamp.build(), crown ? "#7A3AC8" : "#3A6AC8", crown ? "#FFD23A" : "#E83A4A");
    g.scale(s, s, s); g.translate(x, y, z); this.mesh(parent, g);
    if (crown) this.mesh(parent, merge([cyl(0.36 * s, 0.32 * s, 0.24 * s, "#FFD23A", x, y + 2.05 * s, z, 0, 0, 0, 12), ...Array.from({ length: 5 }, (_, i) => cone(0.08 * s, 0.24 * s, "#FFD23A", x + Math.cos(i * 1.26) * 0.3 * s, y + 2.28 * s, z + Math.sin(i * 1.26) * 0.3 * s, 0, 0, 0, 5))]));
  }
  private build(kind: BossKind): BossRig {
    const root = new THREE.Group(), body = this.grp(root);
    const rig: BossRig = { root, body, legs: [], spin: [], armL: null, armR: null, core: null as unknown as THREE.Mesh, hitR: 3.6, height: 7, fly: 0, hop: false };
    const core = (x: number, y: number, z: number, r = 0.6, c = "!#FF4A6A") => { rig.core = this.mesh(body, merge([sph(r, c, x, y, z, 1, 1, 1, 14), tor(r * 1.15, r * 0.15, DK, x, y, z, 0, 0, 0, 16, 5)])); };
    const legPair = (n: number, sx: number, y: number, zs: number[], len: number, c: string) => {
      for (const s of [1, -1]) for (const zz of zs.slice(0, n)) { const L = this.grp(body, sx * s, y, zz); this.mesh(L, merge([cap(0.32, len * 0.5, c, s * 0.5, -len * 0.25, 0, 0, 0, -s * 0.7), cap(0.26, len * 0.6, DK, s * 1.05, -len * 0.7, 0, 0, 0, s * 0.15), sph(0.4, c, s * 1.1, -len * 1.05, 0, 1, 0.6, 1.2)])); rig.legs.push(L); }
    };
    switch (kind) {
      case "crab": {
        this.mesh(body, merge([rbox(6, 2.2, 4.6, 0.8, "#E86A3A", 0, 3.2, 0, 0, 0, 0, 3), hemi(2.6, "#E86A3A", 0, 4.2, 0, 1.15, 0.5, 0.9), ...Array.from({ length: 8 }, (_, i) => sph(0.14, RIV, -2.6 + i * 0.74, 3.2, 2.32, 1, 1, 0.5, 6)), box(5.6, 0.3, 4.2, "#FFB03A", 0, 2.1, 0), ...mirror([cyl(0.12, 0.12, 1.4, "#E86A3A", 0.9, 5.1, 1.6, 0.3), sph(0.42, "#FFFFFF", 0.9, 5.9, 1.85), sph(0.2, "#1E1A28", 0.9, 5.95, 2.2)])]));
        this.mesh(body, merge([hemi(1.2, "#9AD8FF", 0, 4.9, -0.6, 1, 1, 1, 14)]));
        this.pilot(body, 0, 4.5, -0.6, 0.7);
        legPair(3, 2.6, 2.6, [1.4, 0, -1.4], 2.8, "#E86A3A");
        for (const s of [1, -1]) { const A = this.grp(body, s * 3.4, 3.4, 2.0); this.mesh(A, merge([cap(0.45, 1.6, "#E86A3A", s * 0.6, 0.2, 1.0, 1.2, 0, 0), sph(1.2, "#FF8A4A", s * 0.9, 0.5, 2.6, 1, 0.9, 1.3, 14), cone(0.5, 1.6, "#FFB03A", s * 1.2, 0.9, 3.9, Math.PI / 2 + 0.2, 0, 0, 10), cone(0.42, 1.4, "#FFB03A", s * 0.6, 0.0, 3.8, Math.PI / 2 - 0.2, 0, 0, 10)])); if (s > 0) rig.armL = A; else rig.armR = A; }
        core(0, 3.2, -2.3, 0.7); rig.hitR = 4; rig.height = 7; break;
      }
      case "shredder": {
        this.mesh(body, merge([rbox(4.6, 2.6, 6, 0.5, "#7AC85A", 0, 2.2, 0), rbox(3.6, 1.8, 2.2, 0.4, "#5AA84A", 0, 4.0, -1.2), cyl(0.4, 0.5, 2.6, DK, 1.2, 5.4, -2.2), box(4.8, 0.3, 0.4, "#FFD23A", 0, 3.5, 3.0)]));
        this.pilot(body, 0, 4.9, -1.2, 0.8);
        for (const [x, z] of [[2.5, 2], [-2.5, 2], [2.5, -2], [-2.5, -2]]) { const w = this.mesh(body, merge([cyl(1.1, 1.1, 0.7, DK, 0, 0, 0, 0, 0, Math.PI / 2, 16), cyl(0.5, 0.5, 0.75, "#FFD23A", 0, 0, 0, 0, 0, Math.PI / 2, 10)])); w.position.set(x, 1.1, z); rig.spin.push({ o: w, ax: "x", sp: 4 }); }
        const blade = this.mesh(body, merge([cyl(2.4, 2.4, 0.15, RIV, 0, 0, 0, Math.PI / 2, 0, 0, 24), ...Array.from({ length: 8 }, (_, i) => plate([[0, 0], [1.2, 0.5], [1.6, 0], [1.2, -0.5]], 0.1, "#FF8AB8", 0, 0, 0, 0, 0, i * 0.785).translate(Math.cos(i * 0.785) * 2, Math.sin(i * 0.785) * 2, 0.1))]));
        blade.position.set(0, 2.6, 3.4); rig.spin.push({ o: blade, ax: "z", sp: 9 });
        core(0, 2.4, -3.0); rig.hitR = 4; rig.height = 6; break;
      }
      case "totem": {
        const faces = ["#C8783A", "#3A9A8A", "#E8A83A"];
        faces.forEach((c, i) => this.mesh(body, merge([cyl(1.9 - i * 0.15, 2.0 - i * 0.15, 2.1, c, 0, 1.4 + i * 2.2, 0, 0, 0, 0, 18), ...mirror([sph(0.42, "#FFFFFF", 0.7, 1.7 + i * 2.2, 1.6, 1, 1, 0.5, 10), sph(0.2, "#1E1A28", 0.7, 1.7 + i * 2.2, 1.85, 1, 1, 0.5, 8)]), rbox(1.6, 0.4, 0.3, 0.15, "#1E1A28", 0, 0.95 + i * 2.2, 1.8), tor(1.95 - i * 0.15, 0.12, "#5A3A2A", 0, 0.4 + i * 2.2, 0, Math.PI / 2, 0, 0, 20, 5)])));
        this.mesh(body, merge([plate([[0, 0], [1.4, 1.6], [0, 2.4], [-1.4, 1.6]], 0.2, "#4AA83A", 0, 7.6, 0), ...mirror([plate([[0, 0], [1.0, 1.4], [0, 2.0]], 0.15, "#5AC84A", 1.0, 7.3, 0, 0, 0, -0.5)])]));
        this.pilot(body, 0, 7.5, 0.8, 0.6);
        for (const s of [1, -1]) { const A = this.grp(body, s * 2.0, 4.0, 0); this.mesh(A, merge([cap(0.3, 1.8, "#8A5A3A", s * 0.9, -0.4, 0, 0, 0, s * 1.1), plate([[0, 0], [0.8, 1.2], [0, 2.2], [-0.8, 1.2]], 0.2, "#E8A83A", s * 2.0, -1.4, 0, 0, Math.PI / 2, 0)])); if (s > 0) rig.armL = A; else rig.armR = A; }
        legPair(1, 1.0, 0.6, [0], 1.2, "#8A5A3A");
        core(0, 3.6, -1.9); rig.hitR = 3.2; rig.height = 9.5; rig.hop = true; break;
      }
      case "sub": {
        this.mesh(body, merge([lathe([[0.01, -4.2], [1.6, -3.4], [2.2, -1.5], [2.2, 1.5], [1.8, 3.4], [0.01, 4.4]], "#FFC23A", 0, 0, 0, 18).rotateX(Math.PI / 2).translate(0, 2.6, 0), rbox(1.8, 1.6, 2.4, 0.5, "#FFC23A", 0, 4.8, -0.2), cyl(0.18, 0.18, 2.2, DK, 0, 6.4, 0.6), box(0.8, 0.3, 0.3, DK, 0, 7.5, 0.9), ...[-1.8, -0.6, 0.6, 1.8].flatMap((z) => mirror([cyl(0.36, 0.36, 0.2, "!#9AE8FF", 2.05, 2.8, z, 0, 0, Math.PI / 2, 12), tor(0.38, 0.08, RIV, 2.1, 2.8, z, 0, Math.PI / 2, 0, 12, 4)])), ...mirror([plate([[0, 0], [1.6, -0.6], [1.6, -1.6], [0, -1.2]], 0.15, "#E8A23A", 2.0, 2.2, -2.8, Math.PI / 2, 0, 0)]), ...mirror([rbox(0.9, 1.0, 7, 0.4, DK, 1.6, 0.6, 0)])]));
        this.pilot(body, 0, 4.3, 0.5, 0.65);
        const prop = this.mesh(body, merge([...[0, 1, 2, 3].map((i) => plate([[0, 0], [0.5, 0.2], [1.2, 0], [0.5, -0.2]], 0.08, RIV, 0, 0, 0, 0, 0, i * 1.57)), sph(0.3, DK)])); prop.position.set(0, 2.6, -4.5); rig.spin.push({ o: prop, ax: "z", sp: 12 });
        core(0, 2.6, 4.4, 0.55); rig.hitR = 3.6; rig.height = 7.5; break;
      }
      case "thresher": {
        this.mesh(body, merge([rbox(4.4, 3.0, 5.4, 0.5, "#D8382A", 0, 2.6, -0.4), rbox(2.6, 2.0, 2.4, 0.4, "#F2E2C2", 0, 5.0, -1.4), cyl(0.35, 0.45, 2.8, DK, 1.4, 5.6, -2.6), ...mirror([cyl(1.5, 1.5, 0.8, DK, 2.3, 1.5, -1.8, 0, 0, Math.PI / 2, 16)])]));
        this.mesh(body, merge([cyl(0.08, 0.08, 2.6, "#6A4A2A", 0, 7.0, -1.4), rbox(1.1, 1.0, 0.5, 0.2, "#7A5AC8", 0, 6.6, -1.4), sph(0.5, "#F2D27A", 0, 7.5, -1.4), cone(0.9, 0.7, "#8A6A3A", 0, 8.0, -1.4, 0, 0, 0, 12), cyl(0.04, 0.04, 2.2, "#6A4A2A", 0, 6.9, -1.4, 0, 0, Math.PI / 2)]));
        const reel = this.mesh(body, merge([cyl(1.2, 1.2, 4.8, "#FFD23A", 0, 0, 0, 0, 0, Math.PI / 2, 8), ...Array.from({ length: 6 }, (_, i) => box(5.0, 0.2, 0.3, "#E8B83A", 0, Math.cos(i * 1.05) * 1.4, Math.sin(i * 1.05) * 1.4))])); reel.position.set(0, 1.6, 3.2); rig.spin.push({ o: reel, ax: "x", sp: 6 });
        this.pilot(body, 0.9, 4.2, -0.2, 0.6);
        core(0, 2.6, -3.2); rig.hitR = 4; rig.height = 8; break;
      }
      case "yeti": {
        this.mesh(body, merge([sph(2.6, "#F4F8FF", 0, 4.6, 0, 1, 1.1, 0.9, 18), sph(1.6, "#F4F8FF", 0, 7.4, 0.4, 1, 1, 1, 16), sph(1.1, "#8AB8D8", 0, 7.3, 1.3, 1.1, 0.9, 0.6, 14), ...mirror([sph(0.28, "#FFFFFF", 0.42, 7.6, 1.85, 1, 1, 0.5, 8), sph(0.13, "#1E1A28", 0.42, 7.6, 2.0, 1, 1, 0.5, 6), cone(0.25, 0.6, "#FFFFFF", 0.5, 6.7, 1.9, Math.PI / 2 + 0.6, 0, 0, 6)]), box(5.4, 2.6, 0.4, "#E8B83A", 0, 2.0, 3.2, -0.3), ...mirror([box(0.3, 2.0, 0.3, DK, 1.6, 2.4, 2.4, 0.6)])]));
        this.pilot(body, 0, 8.6, 0, 0.55);
        legPair(1, 1.4, 2.4, [0], 2.2, "#F4F8FF");
        for (const s of [1, -1]) { const A = this.grp(body, s * 2.6, 5.6, 0); this.mesh(A, merge([cap(0.7, 2.0, "#F4F8FF", s * 0.6, -1.2, 0.3, 0, 0, s * 0.3), sph(0.9, "#DCE8F4", s * 1.0, -2.6, 0.5)])); if (s > 0) rig.armL = A; else rig.armR = A; }
        core(0, 4.6, -2.3, 0.6, "!#7AE8FF"); rig.hitR = 3.6; rig.height = 9; break;
      }
      case "magma": {
        this.mesh(body, merge([rbox(5.0, 2.4, 6.4, 0.4, "#3A2E2E", 0, 2.6, 0), lathe([[0.01, 0], [2.0, 0.2], [2.4, 1.6], [2.2, 1.8], [0.01, 1.4]], "#4A3A3A", 0, 3.8, -0.4, 16), cyl(2.0, 2.0, 0.2, "!#FF6A1A", 0, 5.3, -0.4, 0, 0, 0, 16), cyl(0.5, 0.6, 3.0, DK, 0, 4.4, 2.6, 1.2), ...Array.from({ length: 6 }, (_, i) => sph(0.16, "#8A6A5A", -2.3 + i * 0.92, 2.6, 3.22, 1, 1, 0.5, 6))]));
        for (const [x, z] of [[2.7, 2.2], [-2.7, 2.2], [2.7, -2.2], [-2.7, -2.2]]) { const w = this.mesh(body, merge([cyl(1.4, 1.4, 0.8, "#2A2226", 0, 0, 0, 0, 0, Math.PI / 2, 14), ...[0, 1, 2, 3].map((i) => box(0.85, 2.4, 0.3, "#5A4A44", 0, 0, 0, i * 0.785, 0, 0))])); w.position.set(x, 1.4, z); rig.spin.push({ o: w, ax: "x", sp: 3 }); }
        this.pilot(body, 0, 3.8, -2.6, 0.7);
        core(0, 2.8, -3.3, 0.6, "!#FFB03A"); rig.hitR = 4; rig.height = 6.5; break;
      }
      case "gumball": {
        this.mesh(body, merge([sph(3.0, "#E8F8FF", 0, 7.0, 0, 1, 1, 1, 22), ...Array.from({ length: 22 }, (_, i) => sph(0.55, ["#FF5A8A", "#5AC8FF", "#FFE03A", "#7AE07A", "#B07AFF"][i % 5], Math.cos(i * 2.4) * (0.6 + (i % 4) * 0.55), 5.4 + (i % 5) * 0.65, Math.sin(i * 2.4) * (0.6 + (i % 4) * 0.55), 1, 1, 1, 10)),
          lathe([[2.2, 0], [2.8, 1.6], [2.6, 3.4], [2.4, 4.4]], "#E83A4A", 0, 0.6, 0, 18), cyl(1.0, 1.0, 0.4, "#FFD23A", 0, 3.2, 2.5, Math.PI / 2, 0, 0, 14), cyl(2.2, 2.4, 0.4, "#FFD23A", 0, 9.9, 0, 0, 0, 0, 18)]));
        const crank = this.mesh(body, merge([cyl(0.15, 0.15, 1.6, RIV, 0, 0, 0.6, Math.PI / 2), box(1.6, 0.3, 0.3, RIV, 0.6, 0, 1.3), sph(0.3, "#FF5A8A", 1.3, 0, 1.3)])); crank.position.set(0, 3.2, 2.6); rig.spin.push({ o: crank, ax: "z", sp: 3 });
        legPair(2, 1.8, 1.2, [1.2, -1.2], 1.4, "#E83A4A");
        this.pilot(body, 0, 10.0, 0, 0.6);
        core(0, 2.4, -2.6, 0.6); rig.hitR = 3.6; rig.height = 11; break;
      }
      case "wheel": {
        this.mesh(body, merge([rbox(5.0, 1.4, 4.0, 0.4, "#2A2A4A", 0, 1.2, 0), ...mirror([cyl(0.25, 0.3, 7.2, "#5A5A72", 1.8, 4.8, 0, 0, 0, 0.25)])]));
        const wh = this.mesh(body, merge([tor(4.2, 0.25, "!#FF3AC8", 0, 0, 0, 0, Math.PI / 2, 0, 32, 6), tor(2.6, 0.16, "!#3AF2FF", 0, 0, 0, 0, Math.PI / 2, 0, 28, 5), ...Array.from({ length: 8 }, (_, i) => [cyl(0.08, 0.08, 4.2, "#E8E8F0", 0, Math.cos(i * 0.785) * 2.1, Math.sin(i * 0.785) * 2.1, i * 0.785 + Math.PI / 2, 0, 0), rbox(1.0, 0.9, 0.9, 0.15, i % 2 ? "#FF5AC8" : "#FFE03A", 0, Math.cos(i * 0.785) * 4.2, Math.sin(i * 0.785) * 4.2)]).flat()]));
        wh.position.set(0, 7.6, 0); rig.spin.push({ o: wh, ax: "x", sp: 1.2 });
        for (const [x, z] of [[2.2, 1.6], [-2.2, 1.6], [2.2, -1.6], [-2.2, -1.6]]) { const w = this.mesh(body, merge([cyl(0.7, 0.7, 0.5, DK, 0, 0, 0, 0, 0, Math.PI / 2, 12)])); w.position.set(x, 0.7, z); rig.spin.push({ o: w, ax: "x", sp: 4 }); }
        this.pilot(body, 0, 1.9, 1.4, 0.7);
        core(0, 7.6, 0, 0.8, "!#FFE03A"); rig.hitR = 4.5; rig.height = 12; break;
      }
      case "zeppelin": {
        this.mesh(body, merge([lathe([[0.01, -6], [2.2, -4.6], [3.0, -1.5], [3.0, 1.5], [2.4, 4.4], [0.01, 6.2]], "#8A6AC8", 0, 0, 0, 20).rotateX(Math.PI / 2), ...Array.from({ length: 5 }, (_, i) => tor(3.0 - Math.abs(i - 2) * 0.35, 0.08, "#FFD23A", 0, 0, -3 + i * 1.5, 0, 0, 0, 24, 4)), ...mirror([plate([[0, 0], [1.8, -0.6], [1.8, -1.8], [0, -1.6]], 0.12, "#5A4A9A", 0, 0, -4.4, 0, 0, Math.PI / 2).translate(1.2, 0, 0)]), plate([[0, 0], [1.8, -0.6], [1.8, -1.8], [0, -1.6]], 0.12, "#5A4A9A", 0, 1.2, -4.4, 0, Math.PI / 2, 0), rbox(2.4, 1.2, 3.2, 0.4, "#5A4A3A", 0, -3.4, 0.4), ...[-1, 0, 1].map((x) => cyl(0.04, 0.04, 1.4, DK, x * 0.9, -2.6, 0.4))]));
        this.pilot(body, 0, -4.0, 0.8, 0.6);
        for (const s of [1, -1]) { const p = this.mesh(body, merge([...[0, 1, 2].map((i) => plate([[0, 0], [0.4, 0.15], [1.0, 0], [0.4, -0.15]], 0.06, RIV, 0, 0, 0, 0, 0, i * 2.09)), sph(0.2, DK)])); p.position.set(s * 1.6, -3.4, -1.4); rig.spin.push({ o: p, ax: "z", sp: 14 }); }
        core(0, -1.0, 2.9, 0.7); rig.hitR = 4.5; rig.height = 4; rig.fly = 9; break;
      }
      case "golem": {
        this.mesh(body, merge([dode(2.4, "#5A4A8A", 0, 5.2, 0, 1.2, 1.1, 0.9), dode(1.4, "#6A5AA0", 0, 7.8, 0.3, 1, 0.9, 1), ...mirror([sph(0.3, "!#7AF2FF", 0.5, 8.0, 1.35, 1, 1, 0.5, 8), cone(0.5, 2.0, "!#FF7AE8", 1.8, 7.0, -0.4, 0, 0, -0.5, 6), cone(0.35, 1.4, "!#B08AFF", 2.2, 6.4, 0.4, 0, 0, -0.9, 6)])]));
        this.pilot(body, 0, 8.5, -0.4, 0.5);
        legPair(1, 1.4, 3.2, [0], 2.8, "#4A3E6A");
        for (const s of [1, -1]) { const A = this.grp(body, s * 2.8, 6.2, 0); this.mesh(A, merge([dode(0.9, "#4A3E6A", s * 0.4, -1.0, 0), dode(1.2, "#5A4A8A", s * 0.6, -2.6, 0.3), cone(0.4, 1.4, "!#7AF2FF", s * 0.6, -3.8, 0.3, Math.PI, 0, 0, 6)])); if (s > 0) rig.armL = A; else rig.armR = A; }
        core(0, 5.2, 2.1, 0.7, "!#7AF2FF"); rig.hitR = 3.6; rig.height = 9; break;
      }
      case "baron": {
        this.mesh(body, merge([rbox(4.6, 4.0, 3.6, 0.8, "#6A6A7A", 0, 5.6, 0, 0, 0, 0, 3), rbox(3.0, 1.0, 3.8, 0.3, "#C86A3A", 0, 4.0, 0), sph(1.9, "#8E8C9A", 0, 8.6, 0.3, 1.15, 0.95, 1, 18), sph(1.7, "#24222C", 0, 8.8, 0.7, 1.2, 0.4, 0.9, 16), ...mirror([sph(0.4, "!#FFE07A", 0.7, 8.9, 1.85, 1, 1, 0.5, 10), cone(0.6, 1.2, "#8E8C9A", 1.2, 10.4, 0.2, 0, 0, -0.35, 8)]), sph(0.5, "#E8E2DA", 0, 8.2, 1.9, 1.3, 0.8, 0.8, 10), sph(0.25, "#1A1820", 0, 8.4, 2.3), cyl(1.3, 1.2, 0.6, "#FFD23A", 0, 10.6, 0.3, 0, 0, 0, 16), ...Array.from({ length: 7 }, (_, i) => cone(0.25, 0.7, "#FFD23A", Math.cos(i * 0.9) * 1.1, 11.2, 0.3 + Math.sin(i * 0.9) * 1.1, 0, 0, 0, 6)), star(0.5, 0.15, "#FFD23A", 0, 5.8, 1.85)]));
        this.pilot(body, 0, 4.4, 1.6, 0.8, true);
        legPair(1, 1.6, 3.6, [0], 3.2, "#5A5A6A");
        for (const s of [1, -1]) { const A = this.grp(body, s * 3.0, 6.8, 0); this.mesh(A, merge([cap(0.6, 2.0, "#5A5A6A", s * 0.4, -1.2, 0, 0, 0, s * 0.2), s > 0 ? rbox(1.6, 1.6, 1.6, 0.3, "#C86A3A", s * 0.7, -3.0, 0.2) : sph(1.0, "#8A8E9A", s * 0.7, -3.0, 0.2)])); if (s > 0) rig.armL = A; else rig.armR = A; }
        core(0, 5.6, -1.9, 0.75); rig.hitR = 4.2; rig.height = 11.5; break;
      }
    }
    return rig;
  }
  /** animate: walk = 0..1 stride, slam = 0..1 arm raise, rage 0..1 (more shaking, faster spins), hurt flash */
  animate(dt: number, t: number, walk: number, slam: number, rage: number, hurt: number) {
    const r = this.rig;
    r.legs.forEach((L, i) => { L.rotation.x = Math.sin(t * 6 + i * Math.PI * 0.5 + (i % 2) * Math.PI) * 0.4 * walk; });
    for (const s of r.spin) s.o.rotation[s.ax] += s.sp * dt * (1 + rage * 0.8 + walk * 0.5);
    const lift = Math.min(1, slam) * 1.6;
    if (r.armL) r.armL.rotation.x = -lift + Math.sin(t * 3) * 0.08;
    if (r.armR) r.armR.rotation.x = -lift + Math.sin(t * 3 + 1) * 0.08;
    r.body.position.y = r.fly + (r.hop ? Math.abs(Math.sin(t * 4)) * 1.2 * walk : Math.sin(t * 2) * 0.12 + Math.abs(Math.sin(t * 6)) * 0.15 * walk) + (r.fly ? Math.sin(t * 1.3) * 0.6 : 0);
    r.body.rotation.z = Math.sin(t * 17) * 0.015 * (rage + hurt * 2);
    const pulse = 1 + Math.sin(t * (4 + rage * 8)) * 0.12;
    r.core.scale.setScalar(pulse);
    this.mat.userData.flash.value = hurt;
  }
  dispose() { this.scene.remove(this.rig.root); for (const m of this.meshes) m.geometry.dispose(); this.mat.dispose(); }
}
