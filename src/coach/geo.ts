// Cliffhanger Coach: a small kit for building painted low-poly models — rounded boxes, cylinders, cones, spheres,
// capsules, tori and lathes, each placed, turned, scaled and painted with a vertex colour (and, for the riders, the
// body part and colour slot it belongs to), then merged into one geometry per model.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export interface Place { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; s?: number; part?: number; slot?: number }
const tM = new THREE.Matrix4(), tQ = new THREE.Quaternion(), tE = new THREE.Euler(), tP = new THREE.Vector3(), tS = new THREE.Vector3(), tC = new THREE.Color();

export class Builder {
  private parts: THREE.BufferGeometry[] = [];
  /** extra: write the rider part / slot ids; k scales every curved part's segment count (riders are many and small) */
  constructor(private extra = false, private k = 1) {}
  private n(seg: number, min = 3) { return Math.max(min, Math.round(seg * this.k)); }
  add(src: THREE.BufferGeometry, color: string | number, o: Place = {}) {
    let g = src.index ? src.toNonIndexed() : src.clone();
    src.dispose();
    g.deleteAttribute("uv");
    const s = o.s ?? 1;
    tQ.setFromEuler(tE.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, "YXZ"));
    tM.compose(tP.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), tQ, tS.set((o.sx ?? 1) * s, (o.sy ?? 1) * s, (o.sz ?? 1) * s));
    g.applyMatrix4(tM);
    const n = g.attributes.position.count;
    tC.set(color as THREE.ColorRepresentation);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = tC.r; col[i * 3 + 1] = tC.g; col[i * 3 + 2] = tC.b; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (this.extra) {
      g.setAttribute("aPart", new THREE.BufferAttribute(new Float32Array(n).fill(o.part ?? 0), 1));
      g.setAttribute("aSlot", new THREE.BufferAttribute(new Float32Array(n).fill(o.slot ?? 0), 1));
    }
    if (g.index) g = g.toNonIndexed();
    this.parts.push(g);
    return this;
  }
  box(w: number, h: number, d: number, color: string | number, o: Place = {}, r = 0) {
    // a bevel under 5 cm can't be seen but costs ~300 triangles: plain box; small bevels get one rounding step, big ones two
    return this.add(r >= 0.05 ? new RoundedBoxGeometry(w, h, d, r >= 0.15 ? 2 : 1, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)) : new THREE.BoxGeometry(w, h, d), color, o);
  }
  cyl(rt: number, rb: number, h: number, color: string | number, o: Place = {}, seg = 12, open = false) { return this.add(new THREE.CylinderGeometry(rt, rb, h, this.n(seg), 1, open), color, o); }
  cone(r: number, h: number, color: string | number, o: Place = {}, seg = 10) { return this.add(new THREE.ConeGeometry(r, h, this.n(seg)), color, o); }
  sphere(r: number, color: string | number, o: Place = {}, ws = 12, hs = 8) { return this.add(new THREE.SphereGeometry(r, this.n(ws, 5), this.n(hs, 4)), color, o); }
  ico(r: number, color: string | number, o: Place = {}, detail = 0) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, o); }
  capsule(r: number, len: number, color: string | number, o: Place = {}, seg = 8) { return this.add(new THREE.CapsuleGeometry(r, len, this.k < 1 ? 2 : 3, this.n(seg, 5)), color, o); }
  torus(r: number, tube: number, color: string | number, o: Place = {}, arc = Math.PI * 2, seg = 16) { return this.add(new THREE.TorusGeometry(r, tube, this.k < 1 ? 4 : 6, this.n(seg, 5), arc), color, o); }
  lathe(pts: [number, number][], color: string | number, o: Place = {}, seg = 12) { return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), color, o); }
  /** an extruded flat shape (x, y) pushed `depth` along z, centred */
  extrude(pts: [number, number][], depth: number, color: string | number, o: Place = {}, bevel = 0) {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -depth / 2);
    return this.add(g, color, o);
  }
  get empty() { return this.parts.length === 0; }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!;
    for (const p of this.parts) p.dispose();
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}
