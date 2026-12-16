// Sunfang Run: turns the course's data into meshes. Each world has a kit (its path stone, its props, its traps and its
// foes, built once). Each segment becomes one group: the path's slabs (with real gaps where the holes are), their stone
// ledges and curbs, balusters in the temple worlds, the colonnade of pillars that holds the path over the void, the
// corner platform with glowing turn arrows and a carved wall (with braziers) where the path doesn't go, the shrine arch
// at the end of a leg or the golden sun gate at the end of a stage; set pieces swap the slabs for mine-cart rails under
// timber frames, zip-line cables between towers, a river channel with flowing water, rope bridges with planks, or a
// glide canyon between cliff walls. Traps and foes are their own objects so they can move, swing, burn and break.
// Coins and gems live in two instanced pools that spin on the GPU.
import * as THREE from "three";
import { POWERS, type Decor, type PowerId, type WorldDef } from "./data";
import { HALF, LANE, TILE, segY, tilesOf, yawOf, type Item, type Seg } from "./track";
import { blob, box, cone, cyl, merge, paint, pathTex, plankTex, prng, rbox, shade, sphere, torus, waterTex, extrude } from "./kit";
import { buildProto, outcrop, type Proto } from "./decor";
import { FoeKit, FoeRig, type FoeKind } from "./rigs";

/** height the runner rides above the path line on a zip-line or in a glide */
export const rideOff = (s: Seg) => (s.kind === "zip" ? 3.3 : s.kind === "glide" ? 4 : 0);

// ---------------------------------------------------------------- shared (every world)
export class Shared {
  readonly coinGeo: THREE.BufferGeometry; readonly gemGeo: THREE.BufferGeometry;
  readonly coinMat: THREE.Material; readonly gemMat: THREE.Material;
  readonly power: Record<PowerId, THREE.MeshBasicMaterial>; readonly orbGeo: THREE.BufferGeometry; readonly orbRing: THREE.BufferGeometry;
  readonly heartGeo: THREE.BufferGeometry; readonly heartMat: THREE.MeshBasicMaterial;
  readonly crateGeo: THREE.BufferGeometry; readonly crateMat: THREE.Material;
  readonly ringGeo: THREE.BufferGeometry; readonly ringMat: THREE.MeshBasicMaterial;
  readonly portalMat: THREE.MeshBasicMaterial; readonly portalGeo: THREE.BufferGeometry;
  readonly uTime = { value: 0 };
  constructor(lite: boolean) {
    // a coin: gold rim, bright face with a sun emboss, facing +z (it spins about y in the shader)
    this.coinGeo = merge([cyl(0.36, 0.36, 0.09, lite ? 14 : 22, "#D89A1A", 0, 0, 0, Math.PI / 2, 0, 0), cyl(0.29, 0.29, 0.11, lite ? 12 : 18, "#FFD23A", 0, 0, 0, Math.PI / 2, 0, 0), cyl(0.12, 0.12, 0.125, 8, "#FFE98A", 0, 0, 0, Math.PI / 2, 0, 0)]);
    this.gemGeo = paint(new THREE.OctahedronGeometry(0.42, 0), "#5AF2FF"); this.gemGeo.scale(0.8, 1.25, 0.8);
    const spin = (m: THREE.Material, speed: number) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.uTime;
        sh.vertexShader = "uniform float uTime;\n" + sh.vertexShader
          .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\nfloat fa = uTime * ${speed.toFixed(2)} + float(gl_InstanceID) * 0.61; mat2 fr = mat2(cos(fa), -sin(fa), sin(fa), cos(fa));\nobjectNormal.xz = fr * objectNormal.xz;`)
          .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.xz = fr * transformed.xz;");
      };
      return m;
    };
    this.coinMat = spin(lite ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#5A3A00" }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.28, emissive: "#6A4600", emissiveIntensity: 0.9 }), 3.4);
    this.gemMat = spin(lite ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#0A5A6A" }) : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.08, emissive: "#1A7A8A", emissiveIntensity: 1.2 }), 2.2);
    this.power = Object.fromEntries(POWERS.map((p) => [p.id, new THREE.MeshBasicMaterial({ color: p.col, toneMapped: false })])) as Record<PowerId, THREE.MeshBasicMaterial>;
    this.orbGeo = new THREE.IcosahedronGeometry(0.42, 2); this.orbRing = new THREE.TorusGeometry(0.62, 0.05, 6, 28);
    const hs = new THREE.Shape(); hs.moveTo(0, -0.5); hs.bezierCurveTo(-0.15, -0.3, -0.6, -0.1, -0.6, 0.18); hs.bezierCurveTo(-0.6, 0.48, -0.25, 0.6, 0, 0.36); hs.bezierCurveTo(0.25, 0.6, 0.6, 0.48, 0.6, 0.18); hs.bezierCurveTo(0.6, -0.1, 0.15, -0.3, 0, -0.5);
    this.heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 }); this.heartGeo.translate(0, 0, -0.11);
    this.heartMat = new THREE.MeshBasicMaterial({ color: "#FF3A5A", toneMapped: false });
    this.crateGeo = merge([rbox(1.0, 0.8, 0.8, 0.06, "#9A6A3A", 0, 0.4, 0), box(1.04, 0.1, 0.84, "#5A3A22", 0, 0.12, 0), box(1.04, 0.1, 0.84, "#5A3A22", 0, 0.68, 0), sphere(0.24, "#2A2A30", 0, 1.02, 0), cyl(0.04, 0.05, 0.16, 6, "#C8A86A", 0, 1.28, 0), box(0.45, 0.45, 0.02, "#FF5A3A", 0, 0.42, 0.41)]);
    this.crateMat = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    this.ringGeo = new THREE.TorusGeometry(1.45, 0.11, 8, 36); this.ringMat = new THREE.MeshBasicMaterial({ color: "#FFD23A", toneMapped: false });
    this.portalMat = new THREE.MeshBasicMaterial({ color: "#FFF2C0", transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.portalGeo = new THREE.CircleGeometry(4.2, 40);
  }
  dispose() {
    for (const g of [this.coinGeo, this.gemGeo, this.orbGeo, this.orbRing, this.heartGeo, this.crateGeo, this.ringGeo, this.portalGeo]) g.dispose();
    for (const m of [this.coinMat, this.gemMat, this.heartMat, this.crateMat, this.ringMat, this.portalMat, ...Object.values(this.power)]) m.dispose();
  }
}

/** an instanced pool (coins, gems): slots are handed out to segments and hidden again when taken */
export class Pool {
  readonly mesh: THREE.InstancedMesh; private free: number[] = [];
  private m = new THREE.Matrix4(); private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = n - 1; i >= 0; i--) { this.mesh.setMatrixAt(i, this.zero); this.free.push(i); }
  }
  add(x: number, y: number, z: number, s = 1): number { const i = this.free.pop(); if (i === undefined) return -1; this.set(i, x, y, z, s); return i; }
  set(i: number, x: number, y: number, z: number, s = 1) { if (i < 0) return; this.m.makeScale(s, s, s); this.m.setPosition(x, y, z); this.mesh.setMatrixAt(i, this.m); this.mesh.instanceMatrix.needsUpdate = true; }
  hide(i: number) { if (i < 0) return; this.mesh.setMatrixAt(i, this.zero); this.mesh.instanceMatrix.needsUpdate = true; }
  release(i: number) { if (i < 0) return; this.hide(i); this.free.push(i); }
  dispose() { this.mesh.removeFromParent(); this.mesh.dispose(); }
}

// ---------------------------------------------------------------- per world
export class WorldKit {
  readonly w: WorldDef; readonly lite: boolean; users = 0;
  readonly top: THREE.Material; readonly solid: THREE.Material; readonly glow: THREE.MeshBasicMaterial; readonly water: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial; readonly plank: THREE.Material;
  readonly foes: FoeKit; readonly g: Record<string, THREE.BufferGeometry> = {};
  private protos = new Map<string, Proto>();
  constructor(w: WorldDef, lite: boolean) {
    this.w = w; this.lite = lite;
    const pt = pathTex(w), P = w.path;
    this.top = lite ? new THREE.MeshLambertMaterial({ map: pt.map, emissiveMap: pt.glow ?? null, emissive: pt.glow ? P.accent : "#000000" })
      : new THREE.MeshStandardMaterial({ map: pt.map, roughness: P.kind === "ice" || P.kind === "crystal" || P.kind === "marble" || P.kind === "gold" ? 0.35 : 0.85, metalness: P.kind === "gold" ? 0.45 : 0.04, emissiveMap: pt.glow ?? null, emissive: pt.glow ? P.accent : "#000000", emissiveIntensity: pt.glow ? 1.6 : 0 });
    this.solid = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
    this.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const wt = waterTex(w.below.kind === "lava" ? "#FF8A2A" : "#5AD2E8", w.below.kind === "lava" ? "#C83A0A" : "#1A7A9A");
    wt.repeat.set(1, 1);
    this.water = lite ? new THREE.MeshLambertMaterial({ map: wt, emissive: "#0A3A4A", emissiveMap: wt }) : new THREE.MeshStandardMaterial({ map: wt, roughness: 0.15, metalness: 0.1, emissive: w.below.kind === "lava" ? "#FF5A0A" : "#0A4A5A", emissiveMap: wt, emissiveIntensity: w.below.kind === "lava" ? 1.4 : 0.5 });
    this.plank = lite ? new THREE.MeshLambertMaterial({ map: plankTex(), alphaTest: 0.5, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: plankTex(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
    this.foes = new FoeKit(w, lite);
    this.buildTraps();
  }
  proto(kind: Decor, variant: number) {
    const k = `${kind}${variant}`; let p = this.protos.get(k);
    if (!p) { p = buildProto(kind, this.w, variant, this.lite); this.protos.set(k, p); }
    return p;
  }
  private buildTraps() {
    const w = this.w, P = w.path, T = P.trim, B = P.base, A = P.accent, G = (k: string, g: THREE.BufferGeometry) => { this.g[k] = g; };
    const ice = w.id === "frost", lava = w.id === "caldera", wood = w.id === "jungle" || w.id === "blossom" || w.id === "lagoon";
    // low bars to jump: a carved beam / a log; high gates to slide under
    G("bar0", merge([rbox(6.4, 0.62, 0.8, 0.12, ice ? "#CFE6FA" : T, 0, 0.36, 0), ...[-2, 0, 2].map((x) => rbox(0.5, 0.66, 0.84, 0.08, ice ? "#9AC8EA" : shade(T, 1.25), x, 0.36, 0)), box(6.0, 0.08, 0.05, A, 0, 0.5, 0.42)]));
    G("bar1", merge([cyl(0.36, 0.4, 6.4, 10, wood ? "#7A5232" : ice ? "#BFE0F8" : lava ? "#2A2024" : "#8A6A4A", 0, 0.38, 0, 0, 0, Math.PI / 2), cyl(0.3, 0.3, 0.05, 10, "#C8A070", -3.22, 0.38, 0, 0, 0, Math.PI / 2), cyl(0.3, 0.3, 0.05, 10, "#C8A070", 3.22, 0.38, 0, 0, 0, Math.PI / 2), blob(0.3, P.moss, 1.2, 0.7, 0.1, 1.4, 0.4, 1, 0), blob(0.25, P.moss, -1.8, 0.66, -0.1, 1.2, 0.4, 1, 0)]));
    G("gate", merge([
      ...[-1, 1].map((sx) => rbox(0.7, 2.9, 0.7, 0.1, B, sx * 3.55, 1.45, 0)),
      rbox(7.8, 0.75, 0.85, 0.14, T, 0, 2.0, 0), rbox(7.2, 0.24, 0.9, 0.06, shade(T, 1.25), 0, 1.6, 0),
      ...[-2.4, -0.8, 0.8, 2.4].map((x) => box(0.08, 0.5 + (Math.abs(x) % 1) * 0.4, 0.08, wood ? P.moss : "#5A5A66", x, 1.3, 0.3)),
      rbox(1.0, 1.0, 0.95, 0.12, B, 0, 2.55, 0),
    ]));
    G("gateGlow", merge([torus(0.3, 0.06, A, 0, 2.55, 0.5, 0, 0, 0, 14), box(6.6, 0.06, 0.04, A, 0, 1.75, 0.46)]));
    // a spinning floor saw (low) and a swinging axe (high)
    G("saw", merge([cyl(0.78, 0.78, 0.06, lite(this) ? 14 : 24, "#C8CCD8", 0, 0, 0, 0, 0, Math.PI / 2), ...Array.from({ length: 12 }, (_, k) => cone(0.12, 0.26, 3, "#E8ECF2", 0, Math.cos(k * 0.5236) * 0.86, Math.sin(k * 0.5236) * 0.86, k * 0.5236, 0, 0)), cyl(0.18, 0.18, 0.12, 8, "#3A3A44", 0, 0, 0, 0, 0, Math.PI / 2)]));
    G("sawSlot", merge([box(0.3, 0.06, 2.2, "#141418", 0, 0.03, 0)]));
    G("axeFrame", merge([...[-1, 1].map((sx) => rbox(0.6, 5.0, 0.6, 0.1, T, sx * 3.7, 2.5, 0)), rbox(8.0, 0.6, 0.7, 0.1, shade(T, 0.9), 0, 4.8, 0)]));
    const blade = extrude([[-0.9, -0.2], [0.9, -0.2], [0.75, -0.9], [0, -1.25], [-0.75, -0.9]], 0.12, "#D8DCE6", 0.03, 1);
    G("axe", merge([cyl(0.07, 0.07, 3.4, 6, "#4A3A2A", 0, -1.7, 0), (blade.translate(0, -3.25, 0), blade), cyl(0.2, 0.2, 0.3, 8, "#3A3A44", 0, 0, 0, 0, 0, Math.PI / 2)]));
    // fire grate + flames
    G("grate", merge([box(1.9, 0.12, 2.3, "#1A1418", 0, 0.06, 0), ...[-0.6, -0.2, 0.2, 0.6].map((x) => box(0.08, 0.14, 2.2, "#4A3A3A", x, 0.08, 0))]));
    G("fire", merge([cone(0.9, 2.6, 8, "#FF5A1A", 0, 1.3, 0), cone(0.6, 2.0, 8, "#FFA02A", 0, 1.05, 0.05), cone(0.3, 1.3, 7, "#FFF2A2", 0, 0.7, 0.1)]));
    // blocks: tall (switch lanes) and short (jump)
    G("tall0", merge([rbox(1.7, 2.4, 1.6, 0.35, B, 0, 1.2, 0), box(1.4, 0.3, 0.3, shade(T, 0.8), 0, 1.5, 0.8), box(0.4, 0.4, 0.3, shade(B, 0.8), 0, 1.1, 0.8), rbox(1.9, 0.5, 1.8, 0.1, A, 0, 2.55, 0)]));
    G("tall1", merge([cyl(0.85, 0.9, 2.2, lite(this) ? 8 : 12, B, 0, 1.1, 0), blob(0.7, B, 0.1, 2.3, 0, 1, 0.5, 1, 0), rbox(1.9, 0.3, 1.9, 0.06, T, 0, 0.15, 0)]));
    G("tall2", merge([rbox(1.6, 1.5, 1.4, 0.1, wood ? "#8A5A32" : "#7A6A5A", 0, 0.75, 0), rbox(1.4, 1.2, 1.2, 0.1, wood ? "#9A6A3A" : "#8A7A6A", 0.1, 2.1, 0), box(1.62, 0.1, 1.42, "#3A2A1A", 0, 0.5, 0), box(1.62, 0.1, 1.42, "#3A2A1A", 0, 1.1, 0)]));
    G("short0", merge([rbox(1.8, 0.95, 1.4, 0.18, shade(B, 0.92), 0, 0.48, 0), box(1.82, 0.12, 0.3, A, 0, 0.8, 0)]));
    G("short1", merge([blob(0.6, shade(T, 1.1), -0.4, 0.4, 0, 1, 0.75, 1, 0), blob(0.55, shade(T, 1.25), 0.45, 0.35, 0.2, 1, 0.7, 1, 0), blob(0.45, B, 0, 0.7, -0.1, 1, 0.8, 1, 0)]));
    G("crack", merge([box(0.05, 0.03, 4.2, "#1A1414", 0.2, 0.26, 0, 0, 0.3, 0), box(0.05, 0.03, 2.4, "#1A1414", -0.4, 0.26, 1.2, 0, -0.6, 0), box(0.05, 0.03, 2.0, "#1A1414", 0.5, 0.26, -1.6, 0, 0.8, 0)]));
    const cg = new THREE.BoxGeometry(1.96, 0.5, 5.96); G("crumble", cg);
    G("totemBase", outcrop(w, this.lite, 0, 1.5));
    G("chev", merge([box(0.18, 0.04, 1.2, "#FFFFFF", -0.32, 0, 0, 0, 0.7, 0), box(0.18, 0.04, 1.2, "#FFFFFF", 0.32, 0, 0, 0, -0.7, 0)]));
  }
  dispose() {
    for (const g of Object.values(this.g)) g.dispose();
    for (const p of this.protos.values()) { p.solid.dispose(); p.glow?.dispose(); }
    this.protos.clear();
    for (const m of [this.top, this.solid, this.glow, this.water, this.plank]) m.dispose();
    this.foes.dispose();
  }
}
const lite = (k: WorldKit) => k.lite;

// ---------------------------------------------------------------- segment views
export interface ItemView { item: Item; obj: THREE.Object3D; rig: FoeRig | null; parts: THREE.Object3D[]; lanes: THREE.Object3D[] }
export interface SegView {
  seg: Seg; kit: WorldKit; group: THREE.Group; items: ItemView[]; coinSlot: Int32Array; gemSlot: Int32Array;
  geos: THREE.BufferGeometry[]; water: THREE.Mesh | null;
}

/** quads on the path's surface (segment-local: x = −v, z = u, y = slope) with uvs; one 6 m texture tile along */
class Quads {
  p: number[] = []; uv: number[] = [];
  add(u0: number, u1: number, va: number, vb: number, y: (u: number) => number, dy = 0, tile = true) {
    const ya = y(u0) + dy, yb = y(u1) + dy, ta = (va + HALF) / 6, tb = (vb + HALF) / 6, s0 = 0, s1 = tile ? (u1 - u0) / 6 : 1;
    // A(u0,va) B(u0,vb) C(u1,vb) D(u1,va): (A,B,C) (A,C,D) face up
    this.p.push(-va, ya, u0, -vb, ya, u0, -vb, yb, u1, -va, ya, u0, -vb, yb, u1, -va, yb, u1);
    this.uv.push(ta, s0, tb, s0, tb, s1, ta, s0, tb, s1, ta, s1);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); return g; }
  get empty() { return this.p.length === 0; }
}

export function buildSeg(s: Seg, kit: WorldKit, sh: Shared, coins: Pool, gems: Pool): SegView {
  const w = kit.w, P = w.path, L = kit.lite, n = tilesOf(s), group = new THREE.Group();
  group.position.set(s.x, s.y, s.z); group.rotation.y = yawOf(s.dir);
  const yAt = (u: number) => segY(s, u) - s.y;
  const slopeA = Math.atan(s.slope);
  const top = new Quads(), planks = new Quads(), water = new Quads();
  const body: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const r = prng(s.id * 7919 + 3);
  const rock = shade(P.trim, 0.95), ledge = shade(P.trim, 0.7);
  const temple = P.kind === "marble" || P.kind === "gold" || P.kind === "stone" || P.kind === "sand" || P.kind === "lacquer";
  const air = s.kind === "zip" || s.kind === "glide";
  // lanes under crumbling tiles are drawn by the trap itself
  const crumbleMask = new Uint8Array(Math.max(1, n));
  for (const it of s.items) if (it.kind === "crumble") { const t = Math.floor((it.u - HALF) / TILE); if (t >= 0 && t < n) crumbleMask[t] |= it.lanes; }
  /** a box under/along the sloped path, centred at (u, v) */
  const slab = (u: number, v: number, wd: number, hh: number, dd: number, yOff: number, col: string) => {
    const g = box(wd, hh, dd / Math.cos(slopeA), col); g.rotateX(-slopeA); g.translate(-v, yAt(u) + yOff, u); body.push(g);
  };
  const pillar = (u: number, v: number, r0: number, r1: number, hh: number, y0: number, col: string, seg = 4) => {
    const g = cyl(r0, r1, hh, seg, col); if (seg === 4) g.rotateY(Math.PI / 4); g.translate(-v, y0 - hh / 2, u); body.push(g);
  };
  const solidTile = (u0: number, u1: number, m: number) => {
    const um = (u0 + u1) / 2, len = u1 - u0;
    if (s.kind === "bridge") {
      for (let i = 0; i < 3; i++) if (m & (1 << i)) planks.add(u0, u1, -HALF + i * 2, -HALF + i * 2 + 2, yAt);
      for (const sx of [-1, 1]) if (m & (sx < 0 ? 1 : 4)) slab(um, sx * 2.85, 0.22, 0.3, len, -0.2, "#5A3A22");
      if (m & 2) slab(um, 0, 0.22, 0.3, len, -0.2, "#5A3A22");
      return;
    }
    if (s.kind === "river") { water.add(u0, u1, -HALF, HALF, yAt, -0.3); }
    else if (m === 7) top.add(u0, u1, -HALF, HALF, yAt);
    else for (let i = 0; i < 3; i++) if (m & (1 << i)) top.add(u0, u1, -HALF + i * 2, -HALF + i * 2 + 2, yAt);
    // the stone under the slabs: a ledge in two bands, and curbs on the outside
    const runs: [number, number][] = [];
    if (m === 7 || s.kind === "river") runs.push([-HALF, HALF]); else for (let i = 0; i < 3; i++) if (m & (1 << i)) runs.push([-HALF + i * 2, -HALF + i * 2 + 2]);
    for (const [va, vb] of runs) { const vc = (va + vb) / 2, wd = vb - va; slab(um, vc, wd, 1.1, len, -0.6, rock); slab(um, vc, wd - 0.3, 0.8, len - 0.3, -1.55, ledge); }
    if (s.kind === "river") {
      for (const sx of [-1, 1]) { slab(um, sx * 3.35, 0.7, 1.4, len, 0.05, shade(P.base, 0.9)); if (r() < 0.4) body.push(blob(0.35, P.moss, -sx * 3.35, yAt(um) + 0.75, um + (r() - 0.5) * 3, 1.2, 0.5, 1, 0)); }
      return;
    }
    for (const sx of [-1, 1]) if (m & (sx < 0 ? 1 : 4)) {
      slab(um, sx * 3.17, 0.34, 0.3, len, 0.15, shade(P.trim, 1.15));
      if (temple && !L) { const g = rbox(0.4, 0.72, 0.4, 0.06, shade(P.base, 0.95), -sx * 3.17, yAt(u0 + 0.6) + 0.36, u0 + 0.6); body.push(g); }
      if (P.kind === "ice" && r() < 0.5) body.push(cone(0.16, 0.9 + r() * 0.8, 5, "#DCEFFF", -sx * 3.05, yAt(um) - 1.6, um + (r() - 0.5) * 4, Math.PI, 0, 0));
      if ((P.kind === "jungle" || P.kind === "coral") && r() < 0.35) body.push(blob(0.3 + r() * 0.2, P.moss, -sx * 3.1, yAt(um) + 0.3, um + (r() - 0.5) * 4, 1.3, 0.5, 1, 0));
    }
    if (s.kind === "cart") {
      for (let i = 0; i < 3; i++) if (m & (1 << i)) {
        const lc = -2 + i * 2;
        for (const o of [-0.56, 0.56]) slab(um, lc + o, 0.1, 0.12, len, 0.07, "#8A8A96");
        for (let k = 0; k < 4; k++) { const uu = u0 + 0.75 + k * 1.5; const g = box(1.6, 0.1, 0.26, "#5A3A22"); g.translate(-lc, yAt(uu) + 0.04, uu); body.push(g); }
      }
    }
  };
  // ---- tiles
  if (!air) {
    for (let t = 0; t < n; t++) {
      const u0 = HALF + t * TILE, m = 7 & ~s.holes[t] & ~crumbleMask[t];
      if (m) solidTile(u0, u0 + TILE, m);
      // the colonnade under the path (every other tile), timber posts under bridges
      if (s.kind === "bridge") { if (t % 3 === 1 && (m & 2)) for (const sx of [-1, 1]) pillar(u0 + 3, sx * 2.6, 0.12, 0.14, 7, yAt(u0 + 3) - 0.2, "#5A3A22", 6); }
      else if (t % 2 === 0 && (m & 2 || m === 7)) { pillar(u0 + 3, 0, 2.5, 1.6, 34, yAt(u0 + 3) - 1.9, rock); if (!L) pillar(u0 + 3, 0, 2.8, 2.8, 0.5, yAt(u0 + 3) - 2.0, shade(rock, 1.15)); }
    }
  }
  // ---- corner platforms (a stone square, a big pillar under it)
  const corner = (u: number, y: number) => {
    const flat = () => y;
    if (s.kind === "river") water.add(u - HALF, u + HALF, -HALF, HALF, flat, -0.3); else top.add(u - HALF, u + HALF, -HALF, HALF, flat);
    const g = box(6.6, 1.2, 6.6, rock); g.translate(0, y - 0.65, u); body.push(g);
    const g2 = box(6.2, 0.9, 6.2, ledge); g2.translate(0, y - 1.6, u); body.push(g2);
    pillar(u, 0, 3.4, 2.2, 38, y - 2.0, rock);
    if (!L) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) body.push(rbox(0.5, 0.8, 0.5, 0.06, shade(P.base, 0.95), a * 3.05, y + 0.4, u + b * 3.05));
  };
  if (s.start) corner(0, yAt(0));
  corner(s.len, yAt(s.len));
  // ---- the end of the segment: turn arrows, the wall where the path doesn't go, shrine or sun gate
  const ye = yAt(s.len), ue = s.len;
  if (s.end !== "S") {
    const exits = s.end === "T" ? [-1, 1] : [s.turn];
    for (const e of exits) for (let k = 0; k < 2; k++) { const g = kit.g.chev.clone(); paintGeo(g, P.accent); g.rotateY(e > 0 ? -Math.PI / 2 : Math.PI / 2); g.translate(-e * (0.6 + k * 1.1), ye + 0.03, ue); glow.push(g); }
    // the wall ahead (and on the side with no exit), braziers on its ends
    body.push(rbox(7.0, 2.6, 0.9, 0.12, P.base, 0, ye + 1.3, ue + 3.45), rbox(7.4, 0.45, 1.1, 0.08, P.trim, 0, ye + 2.75, ue + 3.45), rbox(1.6, 1.6, 0.4, 0.2, shade(P.base, 0.85), 0, ye + 1.4, ue + 2.95));
    glow.push(torus(0.42, 0.08, P.accent, 0, ye + 1.4, ue + 2.72, 0, 0, 0, 16));
    pillar(ue + 3.45, 0, 1.2, 0.9, 30, ye - 0.2, rock);
    for (const sx of [-1, 1]) { const p = kit.proto("brazier" as Decor, 0); const g = p.solid.clone(); g.translate(-sx * 3.0, ye + 2.95, ue + 3.45); body.push(g); if (p.glow) { const gg = p.glow.clone(); gg.translate(-sx * 3.0, ye + 2.95, ue + 3.45); glow.push(gg); } }
    if (s.end !== "T") { const sx = -s.turn; body.push(rbox(0.9, 1.4, 6.0, 0.12, P.base, -sx * 3.45, ye + 0.7, ue)); }
  }
  if (s.shrine === 1) {
    // the shrine: an arch with a glowing rune, on pillars from the void
    const ua = ue - HALF - 0.2;
    for (const sx of [-1, 1]) { pillar(ua, sx * 4.0, 0.6, 0.75, 40, ye + 6.4, P.base, 8); body.push(rbox(1.5, 0.5, 1.5, 0.08, P.trim, -sx * 4.0, ye + 6.5, ua)); }
    body.push(rbox(9.6, 1.0, 1.2, 0.14, P.trim, 0, ye + 7.1, ua), rbox(2.2, 2.2, 1.3, 0.2, P.base, 0, ye + 7.6, ua));
    glow.push(torus(0.75, 0.13, P.accent, 0, ye + 7.6, ua - 0.68, 0, 0, 0, 22), sphere(0.32, "#FFFFFF", 0, ye + 7.6, ua - 0.7));
    for (const sx of [-1, 1]) { const g = box(1.3, 3.2, 0.05, P.accent); g.translate(-sx * 4.0, ye + 4.6, ua - 0.8); body.push(g); }
  }
  let portal: THREE.Mesh | null = null;
  if (s.shrine === 2) {
    // the sun gate: a giant golden ring the runner passes through into the next stage
    const ua = ue - HALF - 0.2;
    body.push(torus(4.6, 0.5, "#E8B83A", 0, ye + 4.3, ua, 0, 0, 0, L ? 28 : 44), torus(5.3, 0.16, "#FFE27A", 0, ye + 4.3, ua, 0, 0, 0, L ? 28 : 44));
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; if (Math.sin(a) < -0.55) continue; const g = cone(0.32, 1.4, 4, "#FFD23A"); g.rotateZ(a - Math.PI / 2); g.translate(Math.cos(a) * 5.9, ye + 4.3 + Math.sin(a) * 5.9, ua); body.push(g); }
    for (const sx of [-1, 1]) pillar(ua, sx * 4.4, 0.7, 0.9, 40, ye + 0.3, P.base, 8);
    portal = new THREE.Mesh(sh.portalGeo, sh.portalMat); portal.position.set(0, ye + 4.3, ua); group.add(portal);
  }
  // ---- set-piece structures
  if (s.kind === "zip") {
    const cab = 5.6;
    for (const lc of [-LANE, 0, LANE]) {
      const pts: [number, number][] = [[0, cab], [HALF, cab], [s.len - HALF, yAt(s.len) + cab], [s.len, yAt(s.len) + cab]];
      for (let k = 0; k < 3; k++) { const [u0, y0] = pts[k], [u1, y1] = pts[k + 1], l = Math.hypot(u1 - u0, y1 - y0); if (l < 0.01) continue; const g = box(0.06, 0.06, l, "#2A2A30"); g.rotateX(-Math.atan2(y1 - y0, u1 - u0)); g.translate(-lc, (y0 + y1) / 2, (u0 + u1) / 2); body.push(g); }
    }
    for (const [u, y] of [[0, 0], [s.len, yAt(s.len)]] as const) {
      for (const sx of [-1, 1]) pillar(u, sx * 3.9, 0.3, 0.36, 7.4 + 30, y + 7.0, "#5A3A22", 6);
      body.push(rbox(8.6, 0.5, 0.6, 0.08, "#4A2E1E", 0, y + 5.9, u), rbox(0.7, 0.7, 0.7, 0.1, "#3A3A44", 0, y + 6.4, u));
    }
  }
  if (s.kind === "glide") {
    // the canyon: cliff walls on both sides, some with waterfalls
    for (let u = 0; u < s.len; u += 12) for (const sx of [-1, 1]) {
      const off = 19 + r() * 6, hh = 30 + r() * 26, y = yAt(u) - 26 + hh / 2;
      body.push(rbox(9 + r() * 4, hh, 12.6, 1.5, shade(rock, 0.85 + r() * 0.3), -sx * off, y, u + 6));
      body.push(blob(4 + r() * 2, w.id === "frost" ? "#F4F8FF" : w.id === "dunes" || w.id === "sun" ? P.base : P.moss, -sx * off, y + hh / 2, u + 6, 1.4, 0.4, 1.6, 0));
      if (r() < 0.12 && !L) { glow.push(box(2.4, hh * 0.9, 0.1, w.below.kind === "lava" ? "#FF7A2A" : "#CFF4FF", -sx * (off - 6), y, u + 6, 0, sx * Math.PI / 2, 0)); }
    }
  }
  if (s.kind === "cart") {
    for (let t = 1; t < n; t += 5) {
      const u = HALF + t * TILE + 3, y = yAt(u);
      for (const sx of [-1, 1]) pillar(u, sx * 3.75, 0.24, 0.28, 4.3 + 26, y + 4.3, "#6A4A2A", 6);
      body.push(rbox(8.2, 0.42, 0.5, 0.06, "#5A3A22", 0, y + 4.25, u));
      glow.push(box(0.36, 0.5, 0.36, "#FFC23A", -3.4, y + 3.6, u), box(0.36, 0.5, 0.36, "#FFC23A", 3.4, y + 3.6, u));
    }
  }
  // ---- props along the edges, each on its own rock pillar from the void
  const decorKinds = w.decor;
  for (const d of s.decor) {
    const kind = decorKinds[d.kind % decorKinds.length], p = kit.proto(kind, d.r > 0.5 ? 1 : 0);
    if (p.spans) {
      if (d.side !== 1 || air || s.kind === "bridge" || s.kind === "river" || d.u < 8 || d.u > s.len - 8) continue;
      const g = p.solid.clone(); g.translate(0, yAt(d.u), d.u); body.push(g);
      if (p.glow) { const gg = p.glow.clone(); gg.translate(0, yAt(d.u), d.u); glow.push(gg); }
      for (const sx of [-1, 1]) pillar(d.u, sx * 3.75, 0.5, 0.6, 30, yAt(d.u) + 0.02, P.base, 8);
      continue;
    }
    const far = kind === "falls" || kind === "lavafall" ? 9 : kind === "island" ? 7 : 0;
    const v = d.side * (d.off + far), u = d.u;
    const lift = kind === "island" ? 3 + d.r * 7 : kind === "falls" || kind === "lavafall" ? 1 : -0.25 - d.r * 2.6;
    const y = yAt(Math.max(0, Math.min(s.len, u))) + lift;
    const sc = d.s * (kind === "statue" || kind === "obelisk" ? 1.15 : 1);
    const face = d.side > 0 ? Math.PI / 2 : -Math.PI / 2, yaw = kind === "statue" || kind === "gargoyle" || kind === "sundisc" || kind === "tomb" ? face : face + (d.r - 0.5) * 1.2;
    const g = p.solid.clone(); g.scale(sc, sc, sc); g.rotateY(yaw); g.translate(-v, y, u); body.push(g);
    if (p.glow) { const gg = p.glow.clone(); gg.scale(sc, sc, sc); gg.rotateY(yaw); gg.translate(-v, y, u); glow.push(gg); }
    if (p.base) { const o = outcrop(w, L, 0, kind === "pine" || kind === "palm" || kind === "sakura" || kind === "statue" ? 1.9 : 1.5); o.translate(-v, y, u); body.push(o); }
  }
  // ---- merge into meshes
  const add = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = shadow && !L; group.add(o); geos.push(g); return o; };
  if (!top.empty) add(top.geo(), kit.top, false).castShadow = false;
  if (!planks.empty) add(planks.geo(), kit.plank);
  let waterMesh: THREE.Mesh | null = null;
  if (!water.empty) { waterMesh = add(water.geo(), kit.water, false); }
  if (s.kind === "bridge") {
    // rope rails on posts
    for (const sx of [-1, 1]) {
      for (let u = HALF; u <= s.len - HALF + 0.01; u += 3) { const g = cyl(0.07, 0.08, 1.3, 6, "#6A4A2A"); g.translate(-sx * 3.25, yAt(u) + 0.6, u); body.push(g); }
      for (const hy of [0.62, 1.15]) { const g = box(0.05, 0.05, s.len - HALF * 2, "#C8A870"); g.rotateX(-slopeA); g.translate(-sx * 3.25, yAt(s.len / 2) + hy, s.len / 2); body.push(g); }
    }
  }
  if (body.length) add(merge(body), kit.solid);
  if (glow.length) { const o = add(merge(glow), kit.glow, false); o.receiveShadow = false; }
  // ---- traps, foes and pickups
  const items: ItemView[] = [];
  for (const it of s.items) items.push(buildItem(it, s, kit, sh, yAt, group));
  // ---- coins and gems (world positions in the pools)
  const coinSlot = new Int32Array(s.coins.length).fill(-1), gemSlot = new Int32Array(s.coins.length).fill(-1);
  const wp = { x: 0, y: 0, z: 0 }, ro = rideOff(s);
  for (let i = 0; i < s.coins.length; i++) {
    const c = s.coins[i]; if (c.taken) continue;
    segWorld(s, c.u, c.v, wp); const y = wp.y + ro + c.y;
    if (c.gem) gemSlot[i] = gems.add(wp.x, y + 0.1, wp.z); else coinSlot[i] = coins.add(wp.x, y, wp.z);
  }
  void portal;
  return { seg: s, kit, group, items, coinSlot, gemSlot, geos, water: waterMesh };
}

/** world point at (u, v) on a segment (y is the path's height there) */
export function segWorld(s: Seg, u: number, v: number, out: { x: number; y: number; z: number }) {
  const FXs = [0, -1, 0, 1], FZs = [1, 0, -1, 0], d = s.dir, rr = (d + 1) % 4;
  out.x = s.x + FXs[d] * u + FXs[rr] * v; out.z = s.z + FZs[d] * u + FZs[rr] * v; out.y = segY(s, u);
  return out;
}
function paintGeo(g: THREE.BufferGeometry, col: string) {
  const c = new THREE.Color(col), a = g.attributes.color as THREE.BufferAttribute; if (!a) return;
  for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b);
}

function buildItem(it: Item, s: Seg, kit: WorldKit, sh: Shared, yAt: (u: number) => number, group: THREE.Group): ItemView {
  const obj = new THREE.Group(), parts: THREE.Object3D[] = [], lanes: THREE.Object3D[] = [];
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = obj, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow && !kit.lite; o.receiveShadow = true; parent.add(o); return o; };
  const ro = rideOff(s);
  obj.position.set(-it.v, yAt(it.u), it.u);
  let rig: FoeRig | null = null;
  const laneXs = [-2, 0, 2].filter((_, i) => it.lanes & (1 << i));
  switch (it.kind) {
    case "bar": obj.position.x = 0; mk(kit.g[`bar${it.style % 2}`], kit.solid); break;
    case "gate": obj.position.x = 0; mk(kit.g.gate, kit.solid); mk(kit.g.gateGlow, kit.glow, obj, false); break;
    case "blade": {
      obj.position.x = 0;
      if (it.high) { mk(kit.g.axeFrame, kit.solid); const pv = new THREE.Object3D(); pv.position.y = 4.5; obj.add(pv); mk(kit.g.axe, kit.solid, pv); parts.push(pv); }
      else for (const lv of [-2, 0, 2]) { mk(kit.g.sawSlot, kit.solid).position.set(-lv, 0, 0); const sw = mk(kit.g.saw, kit.solid); sw.position.set(-lv, 0.42, 0); parts.push(sw); }
      break;
    }
    case "fire": obj.position.x = 0; for (const lv of laneXs) { const l = new THREE.Group(); l.position.x = -lv; obj.add(l); mk(kit.g.grate, kit.solid, l); const f = mk(kit.g.fire, kit.glow, l, false); parts.push(f); lanes.push(l); } break;
    case "block": obj.position.x = 0; for (const lv of laneXs) { const l = new THREE.Group(); l.position.x = -lv; l.rotation.y = (it.phase - 3) * 0.15; obj.add(l); mk(it.tall ? kit.g[`tall${it.style % 3}`] : kit.g[`short${it.style % 2}`], kit.solid, l); lanes.push(l); } break;
    case "crumble": obj.position.x = 0; for (const lv of laneXs) { const l = new THREE.Group(); l.position.set(-lv, -0.25, 0); obj.add(l); mk(kit.g.crumble, kit.top, l); mk(kit.g.crack, kit.solid, l); lanes.push(l); } break;
    case "boulder": { const b = mk(kit.foes.g.roll, kit.foes.mat); b.position.y = 1.05; parts.push(b); break; }
    case "guardian": case "raider": case "flyer": case "totem": {
      rig = new FoeRig(it.kind as FoeKind, kit.foes); obj.add(rig.group);
      if (it.kind === "totem") { mk(kit.g.totemBase, kit.solid); obj.position.y -= 0.2; }
      if (it.kind === "flyer") obj.position.y += ro + 1.55;
      if (it.kind === "raider") obj.visible = false;
      rig.group.rotation.y = Math.PI;
      break;
    }
    case "power": { obj.position.y += ro + 1.2; const o = mk(sh.orbGeo, sh.power[it.power ?? "magnet"], obj, false); parts.push(o); const rr = mk(sh.orbRing, sh.power[it.power ?? "magnet"], obj, false); rr.rotation.x = Math.PI / 2; parts.push(rr); break; }
    case "heart": { obj.position.y += ro + 1.2; const o = mk(sh.heartGeo, sh.heartMat, obj, false); parts.push(o); break; }
    case "bombs": mk(sh.crateGeo, sh.crateMat); break;
    case "ring": { obj.position.y += ro + 1.1; mk(sh.ringGeo, sh.ringMat, obj, false); break; }
  }
  group.add(obj);
  return { item: it, obj, rig, parts, lanes };
}

export function disposeSeg(v: SegView, coins: Pool, gems: Pool) {
  v.group.removeFromParent();
  for (const g of v.geos) g.dispose();
  for (const iv of v.items) iv.rig?.dispose();
  for (let i = 0; i < v.coinSlot.length; i++) { coins.release(v.coinSlot[i]); gems.release(v.gemSlot[i]); }
  v.coinSlot.fill(-1); v.gemSlot.fill(-1);
}
