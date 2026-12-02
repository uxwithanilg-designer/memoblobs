// Finley's Reef Rescue — the sea around the tanks. Each room of a stage sits further along the sea floor, and around
// it the sea is built in voxels: a sea bed of sand and stone, the sea's own props scattered behind and beside the tank
// (corals, fans, kelp towers, a galleon's ribs, ice, lava vents, glowing plants, temple columns, palace towers, mangrove
// roots, pilings, crystals), big shadowy reef walls far behind, swaying kelp and seagrass, schools of little fish
// circling, light shafts from the surface that drift and breathe, and whatever floats in that sea (bubbles, plankton,
// snow, embers, sparkles, glow). The water's colour, the fog, the sun and the hour (day, sunset, night, storm) light it.
import * as THREE from "three";
import { Vox } from "./vox";
import { VoxGrid, prop } from "./models";
import type { Sea } from "./worlds";
import { canvas, ctx2d, mix, rng, shade } from "./util";

export const ROOM_GAP = 34;
const HOUR_TINT = [0, 0.0, -0.45, -0.25];

export class Ocean {
  readonly group = new THREE.Group();
  private segs = new Map<number, THREE.Group>();
  private swayMat: THREE.MeshLambertMaterial;
  private baseMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private rays: THREE.Mesh[] = [];
  private school: THREE.InstancedMesh;
  private schoolState: { cx: number; cy: number; cz: number; r: number; sp: number; ph: number; h: number }[] = [];
  private drift: THREE.InstancedMesh;
  private driftState: Float32Array;
  private sun = new THREE.DirectionalLight("#ffffff", 1.2);
  private hemi = new THREE.HemisphereLight("#ffffff", "#000000", 0.9);
  private time = { value: 0 };
  private dummy = new THREE.Object3D();
  private col = new THREE.Color();
  sea!: Sea; hour = 0; private seed = 1;
  constructor(private scene: THREE.Scene, private lowQ: boolean) {
    this.scene.add(this.group);
    this.swayMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const t = this.time;
    this.swayMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = t;
      sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat sw = max(0.0, position.y) * 0.06;\ntransformed.x += sin(uTime * 1.3 + position.y * 0.4 + modelMatrix[3][0] * 0.3) * sw;\ntransformed.z += cos(uTime * 1.1 + position.y * 0.3) * sw * 0.5;");
    };
    scene.add(this.sun, this.sun.target, this.hemi);
    // light shafts
    const rayTex = new THREE.CanvasTexture(rayCanvas());
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.18, fog: false }));
      m.renderOrder = 2;
      this.rays.push(m); this.group.add(m);
    }
    // a school of little fish
    const fg = new VoxGrid(0.07); fg.blob(0, 0, 0, 3, 1.6, 1, "#ffffff"); fg.box(-5, -1, 0, -4, 1, 0, "#ffffff");
    this.school = new THREE.InstancedMesh(fg.geometry(), new THREE.MeshLambertMaterial({ color: "#ffffff" }), lowQ ? 40 : 90);
    this.school.frustumCulled = false; this.group.add(this.school);
    for (let i = 0; i < this.school.count; i++) this.schoolState.push({ cx: 0, cy: 6, cz: -10, r: 6, sp: 0.4, ph: 0, h: 0 });
    // drifting bits
    const dn = lowQ ? 160 : 320;
    this.drift = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, fog: true }), dn);
    this.drift.frustumCulled = false; this.group.add(this.drift);
    this.driftState = new Float32Array(dn * 4);
  }

  setSea(sea: Sea, hour: number, seed: number) {
    this.sea = sea; this.hour = hour; this.seed = seed;
    for (const g of this.segs.values()) { this.group.remove(g); g.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); }); }
    this.segs.clear();
    const k = HOUR_TINT[hour];
    const water = hour === 1 ? mix(sea.water, "#ff9a6a", 0.25) : hour === 3 ? mix(sea.water, "#4a5a5a", 0.45) : shade(sea.water, k);
    const deep = shade(sea.deep, k * 0.6);
    this.scene.background = gradient(shade(water, 0.18), water, deep);
    this.baseFog = sea.fog * (hour === 2 ? 1.25 : hour === 3 ? 1.35 : 1);
    this.scene.fog = new THREE.FogExp2(new THREE.Color(water).getHex(), this.baseFog);
    this.sun.color.set(hour === 1 ? "#ffb88a" : hour === 2 ? "#a8c0ff" : sea.light);
    this.sun.intensity = sea.sun * (hour === 2 ? 0.55 : hour === 3 ? 0.7 : 1);
    this.sun.position.set(6, 30, 14);
    this.hemi.color.set(shade(water, 0.4)); this.hemi.groundColor.set(shade(sea.sand, -0.5)); this.hemi.intensity = 0.85 * (hour === 2 ? 0.75 : 1);
    for (const m of this.rays) (m.material as THREE.MeshBasicMaterial).color.set(hour === 2 ? "#a8c8ff" : sea.rays);
    this.school.material = new THREE.MeshLambertMaterial({ color: sea.colors[0] ?? "#ffffff" });
    const dc = sea.drift[0];
    (this.drift.material as THREE.MeshBasicMaterial).color.set(dc === "embers" ? "#ff8a3a" : dc === "glow" ? "#7cf0ff" : dc === "sparkles" ? "#ffe8ff" : dc === "leaves" ? "#a8c84a" : dc === "snow" ? "#ffffff" : "#d8f4ff");
    (this.drift.material as THREE.MeshBasicMaterial).blending = dc === "embers" || dc === "glow" || dc === "sparkles" ? THREE.AdditiveBlending : THREE.NormalBlending;
  }

  private baseFog = 0.026;
  /** the fog thins as the camera backs off (a tall phone screen sees the tank from further away) so the tank stays clear */
  view(dist: number) { const f = this.scene.fog as THREE.FogExp2 | null; if (f) f.density = this.baseFog * Math.min(1, Math.max(0.3, 18 / Math.max(1, dist))); }

  /** make sure the sea around room i exists (and drop far ones) */
  around(i: number) {
    for (const j of [i - 1, i, i + 1, i + 2]) if (j >= 0 && !this.segs.has(j)) { const g = this.segment(j); this.segs.set(j, g); this.group.add(g); }
    for (const [j, g] of this.segs) if (j < i - 1 || j > i + 2) { this.group.remove(g); g.traverse((o) => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); }); this.segs.delete(j); }
  }

  /** build the stretch of sea floor after the next room ahead of time (one per call), so swimming on never stutters */
  ahead(i: number) {
    const j = i + 3;
    if (this.segs.has(j)) return false;
    const g = this.segment(j); this.segs.set(j, g); this.group.add(g);
    return true;
  }

  private segment(j: number) {
    const g = new THREE.Group(), sea = this.sea, r = rng(this.seed * 31 + j * 977);
    const x0 = j * ROOM_GAP - ROOM_GAP / 2, cx = j * ROOM_GAP;
    const v = new Vox(), sway = new Vox();
    // the sea bed: a field of sand columns with dunes and stones
    const bed = new VoxGrid(1);
    for (let i = 0; i < ROOM_GAP; i++) for (let k = -34; k <= 8; k++) {
      const wx = x0 + i;
      let h = Math.round(1.2 + Math.sin(wx * 0.21 + k * 0.17) * 0.9 + Math.sin(wx * 0.07 - k * 0.11) * 1.6 + (k < -18 ? (-18 - k) * 0.35 : 0));
      // the room's own floor: level under the tank, sloping away in front so nothing hides it
      const dx = Math.abs(wx - cx);
      if (k > -8) {
        const floor = 2 - (k > 1 ? Math.ceil((k - 1) / 2) : 0);
        if (dx < 9) h = floor; else if (dx < 13) h = Math.min(h, floor + (dx - 9));
      }
      for (let y = -3; y <= h; y++) bed.set(i, y, k, y === h ? ((wx * 7 + k * 3) % 9 === 0 ? sea.sand2 : sea.sand) : y > h - 2 ? sea.sand2 : shade(sea.sand2, -0.2));
    }
    const vb = new Vox(); vb.m = new THREE.Matrix4().makeTranslation(x0, -4.2, 0); bed.build(0, 0, 0, vb); vb.m = null;
    const bm = new THREE.Mesh(vb.geometry(), this.baseMat); bm.receiveShadow = false; g.add(bm);
    // props: behind the tank, beside it, and in the far distance
    const n = this.lowQ ? 26 : 44;
    for (let p = 0; p < n; p++) {
      const kind = sea.props[Math.floor(r() * sea.props.length)];
      const behind = r() < 0.7;
      const x = x0 + r() * ROOM_GAP, z = behind ? -4 - r() * 24 : 2 + r() * 5;
      if (!behind && Math.abs(x - cx) < 8) continue;
      const sc = 0.7 + r() * (behind ? 1.4 : 0.8);
      const target = kind === "kelp" || kind === "seagrass" ? sway : v;
      prop(kind, r, kind === "rock" ? [sea.rockC] : sea.colors, target, x, -1.6 + (z < -18 ? (-18 - z) * 0.35 : 0), z, sc);
    }
    // far reef walls (big, dark, swallowed by the fog)
    const far = new VoxGrid(1.6);
    for (let i = 0; i < ROOM_GAP / 1.6 + 1; i++) { const hh = 4 + Math.round(Math.abs(Math.sin((x0 + i * 1.6) * 0.09 + j) * 7) + r() * 3); for (let y = 0; y < hh; y++) far.set(i, y, 0, y === hh - 1 ? shade(sea.rockC, 0.15) : shade(sea.rockC, -0.15)); }
    const vf = new Vox(); vf.m = new THREE.Matrix4().makeTranslation(x0, -4, -42); far.build(0, 0, 0, vf); vf.m = null;
    g.add(new THREE.Mesh(vf.geometry(), this.baseMat));
    g.add(new THREE.Mesh(v.geometry(), this.baseMat));
    const sm = new THREE.Mesh(sway.geometry(), this.swayMat); g.add(sm);
    return g;
  }

  /** move the fish schools, the drifting bits and the light shafts round the camera's room */
  update(dt: number, t: number, cx: number, cy: number) {
    this.time.value = t;
    const d = this.dummy;
    // light shafts lean in from the surface and breathe
    this.rays.forEach((m, i) => {
      const x = cx - 14 + i * 4.6 + Math.sin(t * 0.13 + i) * 1.2;
      m.position.set(x, 12, -8 - (i % 3) * 5); m.rotation.set(0, 0, 0.28 + Math.sin(t * 0.2 + i) * 0.04); m.scale.set(2.2 + (i % 2) * 1.6, 34, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = (0.1 + 0.08 * Math.sin(t * 0.5 + i * 1.7)) * (this.hour === 2 ? 0.6 : 1);
    });
    // a school circling behind the tank
    for (let i = 0; i < this.school.count; i++) {
      const s = this.schoolState[i];
      if (s.h === 0) { s.cx = cx + (i % 2 ? -8 : 9); s.cy = 4 + (i % 5); s.cz = -10 - (i % 3) * 4; s.r = 4 + (i % 7) * 0.5; s.sp = 0.35 + (i % 5) * 0.04; s.ph = i * 0.37; s.h = 1; }
      if (Math.abs(s.cx - cx) > ROOM_GAP) s.cx += Math.sign(cx - s.cx) * ROOM_GAP;
      const a = t * s.sp + s.ph, k = i % 2 ? 1 : -1;
      d.position.set(s.cx + Math.cos(a) * s.r * k, s.cy + Math.sin(a * 2) * 0.6, s.cz + Math.sin(a) * s.r * 0.5);
      d.rotation.set(0, -Math.atan2(Math.cos(a) * s.r * 0.5, -Math.sin(a) * k * s.r), 0);
      d.scale.setScalar(0.8 + (i % 4) * 0.15);
      d.updateMatrix(); this.school.setMatrixAt(i, d.matrix);
    }
    this.school.instanceMatrix.needsUpdate = true;
    // drifting bits
    const ds = this.driftState, kind = this.sea.drift[0];
    for (let i = 0; i < this.drift.count; i++) {
      const o = i * 4;
      if (ds[o + 3] <= 0 || Math.abs(ds[o] - cx) > 26) { ds[o] = cx + (Math.random() - 0.5) * 44; ds[o + 1] = cy - 12 + Math.random() * 26; ds[o + 2] = -16 + Math.random() * 22; ds[o + 3] = 4 + Math.random() * 6; }
      ds[o + 3] -= dt;
      const up = kind === "snow" || kind === "rain" ? -0.6 : kind === "embers" || kind === "bubbles" || kind === "glow" ? 0.7 : 0.08;
      ds[o + 1] += up * dt * (kind === "bubbles" ? 1.6 : 1);
      ds[o] += Math.sin(t * 0.7 + i) * 0.15 * dt;
      d.position.set(ds[o], ds[o + 1], ds[o + 2]); d.rotation.set(0, 0, 0); d.scale.setScalar(kind === "bubbles" && i % 3 === 0 ? 1.8 : 1);
      d.updateMatrix(); this.drift.setMatrixAt(i, d.matrix);
    }
    this.drift.instanceMatrix.needsUpdate = true;
    void this.col;
  }
  dispose() { this.setSea(this.sea, 0, 0); this.group.removeFromParent(); }
}

function rayCanvas() {
  const c = canvas(32, 128), x = ctx2d(c);
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 32, 128);
  const h = x.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, "rgba(0,0,0,1)"); h.addColorStop(0.5, "rgba(0,0,0,0)"); h.addColorStop(1, "rgba(0,0,0,1)");
  x.globalCompositeOperation = "destination-out"; x.fillStyle = h; x.fillRect(0, 0, 32, 128);
  return c;
}
function gradient(top: string, mid: string, bottom: string) {
  const c = canvas(4, 128), x = ctx2d(c);
  const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, top); g.addColorStop(0.45, mid); g.addColorStop(1, bottom);
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  return t;
}
