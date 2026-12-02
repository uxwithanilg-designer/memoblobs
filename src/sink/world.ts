// Sinkhole Havoc's things: every object in a district (people, animals, vehicles, street things, trees, buildings,
// landmarks, pickups, sky drops and rubble) lives here — drawn as one instanced mesh per model with its own colours
// per instance, kept in a spatial grid so a hole only looks at what's near it, and moved every frame when it moves:
// people walk the pavements or stroll and run screaming with their arms up when a hole comes close, animals wander,
// cars drive their loops on the right-hand lane, trains run round the rail loop, boats drift and pickups spin. When an
// object tips over a rim it slides in, tilts over the edge and drops down the hole (riding along with it as it moves),
// darkening as it goes; bombs throw things through the air and buildings crumble into rubble. Geometry is built once
// per model and shared; nothing is allocated while a district plays except new objects.
import * as THREE from "three";
import { MODELS, type ModelDef } from "./models";
import { worldMat, type WorldUniforms } from "./mat";
import { loopAt, type Move, type Spawn } from "./city";
import type { Realm } from "./realms";

export interface Obj {
  i: number; on: boolean; id: string; def: ModelDef; b: Batch; slot: number;
  x: number; y: number; z: number; ry: number; sc: number; s: number; h: number; mass: number;
  /** 0 standing, 1 falling into a hole, 2 thrown through the air, 3 dropping from the sky */
  st: 0 | 1 | 2 | 3; mv: Move; rect: [number, number, number, number] | null; dir: number; t: number; speed: number; group: number;
  tx: number; tz: number; wt: number; panic: number; px: number; pz: number; ph: number; amp: number;
  hole: number; hx: number; hz: number; ox: number; oz: number; vy: number; vx: number; vz: number; tilt: number; tax: number; taz: number; ft: number; spin: number;
  wob: number; hp: number; maxHp: number; tag: number; value: number; kind: number; cell: number; col: THREE.Color; dirty: boolean; hit: number; gy: number;
}

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), qY = new THREE.Quaternion(), qT = new THREE.Quaternion(), vP = new THREE.Vector3(), vS = new THREE.Vector3(), vA = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const tc = new THREE.Color(), loopOut = { x: 0, z: 0, a: 0 };

interface Shape { geo: THREE.BufferGeometry; s: number; h: number; w: number; d: number }
const SHAPES = new Map<string, Shape>();
/** a model's shared geometry and size (footprint radius s, height h) */
export function shapeOf(id: string): Shape {
  let sh = SHAPES.get(id);
  if (!sh) {
    const geo = MODELS[id].build(); geo.computeBoundingBox();
    const bb = geo.boundingBox!, w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z, h = bb.max.y;
    const def = MODELS[id], k = def.cat === "person" || def.cat === "animal" ? 0.62 : def.cat === "pickup" ? 0.4 : def.cat === "plant" ? 0.42 : def.cat === "train" || def.cat === "vehicle" || def.cat === "boat" ? 0.36 : 0.4;
    sh = { geo, w, d, h, s: Math.max(0.22, Math.hypot(w, d) * k) };
    SHAPES.set(id, sh);
  }
  return sh;
}
export const massOf = (s: number, h: number) => s * s * Math.min(2.6, Math.max(0.6, h / (2 * s)));

export class Batch {
  mesh: THREE.InstancedMesh; free: number[] = []; used = 0; cap: number;
  iA: THREE.InstancedBufferAttribute; iB: THREE.InstancedBufferAttribute; iC: THREE.InstancedBufferAttribute; iAnim: THREE.InstancedBufferAttribute | null = null;
  dirtyM = false; dirtyC = false; dirtyA = false;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, anim: boolean, shadow: boolean) {
    this.cap = cap;
    const g = new THREE.InstancedBufferGeometry(); // share the model's attributes, own the instance ones
    for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.iA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.iC = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    g.setAttribute("iA", this.iA); g.setAttribute("iB", this.iB); g.setAttribute("iC", this.iC);
    if (anim) { this.iAnim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.iAnim.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iAnim", this.iAnim); }
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = shadow; this.mesh.receiveShadow = false;
    for (let i = cap - 1; i >= 0; i--) { this.free.push(i); this.mesh.setMatrixAt(i, HIDE); }
  }
  take(): number { const s = this.free.pop(); if (s === undefined) return -1; if (s + 1 > this.mesh.count) this.mesh.count = s + 1; this.used++; return s; }
  give(s: number) { this.mesh.setMatrixAt(s, HIDE); this.free.push(s); this.used--; this.dirtyM = true; }
  flush() {
    if (this.dirtyM) { this.mesh.instanceMatrix.needsUpdate = true; this.dirtyM = false; }
    if (this.dirtyC) { this.iA.needsUpdate = true; this.iB.needsUpdate = true; this.iC.needsUpdate = true; this.dirtyC = false; }
    if (this.dirtyA && this.iAnim) { this.iAnim.needsUpdate = true; this.dirtyA = false; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); this.mesh.dispose(); }
}

const SHIRTS = ["#e83a3a", "#3a7ae8", "#3ac86a", "#f2c62a", "#e86ab8", "#8a5ae8", "#2ac8c8", "#ff8a2a", "#f2f2ee", "#2a2a36", "#c83a6a", "#5ad8ff", "#a8e83a"];
const PANTS = ["#2a3a6a", "#3a3a44", "#6a4a2a", "#1e2a3a", "#8a8a92", "#4a5a3a", "#c8b89a", "#2a2228"];
const SKINS = ["#f6d2b0", "#e8b890", "#c8906a", "#a86c48", "#7a4e34", "#f0c8a0", "#d8a07a"];
const CARS = ["#e83a3a", "#3a6ae8", "#f2f2ee", "#2a2a32", "#8a929c", "#3aa86a", "#f2b82a", "#e86a2a", "#6a3ae8", "#3ac8e8", "#c8c8d0", "#a82a3a"];
const BRIGHT = ["#ff4a6a", "#3a8aff", "#3ad86a", "#ffc83a", "#b05aff", "#3ae8e8", "#ff8a2a", "#ff6ad8"];
const PASTEL = ["#ffd0e0", "#d0e8ff", "#d8ffd0", "#fff0c0", "#e8d8ff", "#ffe0c8"];
const WOODS = ["#a8743e", "#8a5a34", "#c89a5a", "#6a4428"];

export class World {
  objs: Obj[] = []; private freeIds: number[] = [];
  batches = new Map<string, Batch>();
  readonly matStatic: THREE.MeshLambertMaterial; readonly matAnim: THREE.MeshLambertMaterial;
  private cells: number[][] = []; private cs = 8; private gw = 1; private gOff = 0;
  movers: number[] = []; active: number[] = []; rising: number[] = []; // movers: walking/driving; active: falling / thrown / dropping; rising: new buildings growing up
  realm!: Realm;
  private R = Math.random;
  /** soft contact shadows under everything (one instanced mesh, cut out inside the holes) */
  private blob: THREE.InstancedMesh; private blobCap = 3000;
  constructor(private scene: THREE.Scene, u: WorldUniforms, private shadows: boolean, holes: { value: THREE.Vector4[] }) {
    this.matStatic = worldMat(u, false); this.matAnim = worldMat(u, true);
    const cv = document.createElement("canvas"); cv.width = cv.height = 64; const cx = cv.getContext("2d")!;
    const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(0,0,0,0.85)"); gr.addColorStop(0.55, "rgba(0,0,0,0.45)"); gr.addColorStop(1, "rgba(0,0,0,0)"); cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
    const bm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: shadows ? 0.32 : 0.5, color: 0x000000 });
    bm.onBeforeCompile = (sh) => {
      sh.uniforms.uHoles = holes;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vBW;").replace("#include <project_vertex>", "#include <project_vertex>\nvBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vBW; uniform vec4 uHoles[16];").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nfor (int i = 0; i < 16; i++) { vec4 h = uHoles[i]; if (h.w > 0.5 && length(vBW - h.xy) < h.z * 1.02) discard; }");
    };
    bm.customProgramCacheKey = () => "sink-blob";
    const bg = new THREE.PlaneGeometry(2, 2); bg.rotateX(-Math.PI / 2);
    this.blob = new THREE.InstancedMesh(bg, bm, this.blobCap); this.blob.frustumCulled = false; this.blob.renderOrder = 1; this.blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.blobCap; i++) this.blob.setMatrixAt(i, HIDE);
    scene.add(this.blob);
  }
  private blobDirty = false;
  private shadowOf(o: Obj) {
    if (o.i >= this.blobCap) return;
    if (!o.on || o.st === 1 || o.y > 2.5) { this.blob.setMatrixAt(o.i, HIDE); this.blobDirty = true; return; }
    const c = o.def.cat, k = c === "building" || c === "landmark" ? 0.95 : c === "person" || c === "animal" ? 0.75 : c === "pickup" ? 0.6 : 1.05;
    const r = o.s * k * (1 - Math.min(0.6, o.y * 0.2));
    m4.makeScale(r, 1, r); m4.setPosition(o.x, 0.025, o.z); this.blob.setMatrixAt(o.i, m4); this.blobDirty = true;
  }

  /** clear everything and get ready for a district whose edge is at ±edge */
  reset(edge: number, realm: Realm, spawns: Spawn[]) {
    for (const b of this.batches.values()) b.dispose();
    for (let i = 0; i < this.blobCap; i++) this.blob.setMatrixAt(i, HIDE); this.blob.count = this.blobCap; this.blobDirty = true;
    this.batches.clear(); this.objs.length = 0; this.freeIds.length = 0; this.movers.length = 0; this.active.length = 0; this.rising.length = 0;
    this.realm = realm;
    const ext = edge + 30; this.gOff = ext; this.gw = Math.ceil((ext * 2) / this.cs) + 1;
    this.cells = Array.from({ length: this.gw * this.gw }, () => []);
    // batch sizes: what the district holds, plus room for what may appear while it plays
    const counts = new Map<string, number>();
    for (const s of spawns) counts.set(s.id, (counts.get(s.id) ?? 0) + 1);
    for (const [id, c] of counts) this.batch(id, c + Math.max(8, Math.round(c * 0.3)));
    for (const s of spawns) this.spawn(s.id, s.x, s.z, s.ry, s.sc, s.mv, s);
  }
  batch(id: string, cap = 64): Batch {
    let b = this.batches.get(id);
    if (!b) {
      const def = MODELS[id], sh = shapeOf(id);
      const shadow = this.shadows && (def.cat === "building" || def.cat === "landmark" || def.cat === "plant" || def.cat === "vehicle" || def.cat === "train" || (def.cat === "prop" && sh.h > 2.5));
      b = new Batch(sh.geo, def.anim ? this.matAnim : this.matStatic, cap, !!def.anim, shadow);
      this.batches.set(id, b); this.scene.add(b.mesh);
    }
    return b;
  }

  private colors(o: Obj, b: Batch) {
    const R = this.R, p = o.def.pal, re = this.realm, j = o.slot * 3;
    const set = (attr: THREE.InstancedBufferAttribute, hex: string, vary = 0.06) => { tc.set(hex); if (vary) tc.offsetHSL((R() - 0.5) * vary * 0.4, (R() - 0.5) * vary, (R() - 0.5) * vary); (attr.array as Float32Array)[j] = tc.r; (attr.array as Float32Array)[j + 1] = tc.g; (attr.array as Float32Array)[j + 2] = tc.b; };
    const pk = (a: string[]) => a[Math.floor(R() * a.length) % a.length];
    switch (p) {
      case "person": set(b.iA, pk(SHIRTS)); set(b.iB, pk(PANTS)); set(b.iC, pk(SKINS), 0.02); break;
      case "car": set(b.iA, pk(CARS)); set(b.iB, R() < 0.5 ? "#3a3a42" : "#c8ccd4", 0); break;
      case "wall": set(b.iA, pk(re.walls), 0.1); set(b.iB, pk(re.roofs), 0.08); break;
      case "leaf": { const a = pk(re.leaves); set(b.iA, a, 0.1); set(b.iB, pk(re.leaves), 0.12); break; }
      case "bright": { const a = Math.floor(R() * BRIGHT.length); set(b.iA, BRIGHT[a], 0.04); set(b.iB, BRIGHT[(a + 3) % BRIGHT.length], 0.04); break; }
      case "pastel": set(b.iA, pk(PASTEL)); set(b.iB, pk(BRIGHT)); break;
      case "wood": set(b.iA, pk(WOODS), 0.05); set(b.iB, pk(WOODS)); break;
      default: set(b.iA, "#ffffff", 0); set(b.iB, "#ffffff", 0); set(b.iC, "#ffffff", 0);
    }
    o.col.setRGB((b.iA.array as Float32Array)[j], (b.iA.array as Float32Array)[j + 1], (b.iA.array as Float32Array)[j + 2]);
    if (p === "fixed" || p === "metal") o.col.set(o.def.cat === "building" || o.def.cat === "landmark" ? "#c8c0b4" : "#d8d8d8");
    b.dirtyC = true;
  }
  /** paint an object's main colour (power-ups by kind, rubble like the building it came from) */
  tint(o: Obj, hex: number | THREE.Color, which: "a" | "b" = "a") {
    const b = o.b, j = o.slot * 3, at = which === "a" ? b.iA : b.iB;
    if (typeof hex === "number") tc.setHex(hex); else tc.copy(hex);
    (at.array as Float32Array)[j] = tc.r; (at.array as Float32Array)[j + 1] = tc.g; (at.array as Float32Array)[j + 2] = tc.b; b.dirtyC = true;
    if (which === "a") o.col.copy(tc);
  }

  spawn(id: string, x: number, z: number, ry = 0, sc = 1, mv: Move = "none", s?: Partial<Spawn>): Obj | null {
    const def = MODELS[id]; if (!def) return null;
    const b = this.batch(id), slot = b.take(); if (slot < 0) return null;
    const sh = shapeOf(id);
    const i = this.freeIds.length ? this.freeIds.pop()! : this.objs.length;
    let o = this.objs[i];
    if (!o) { o = { col: new THREE.Color() } as Obj; this.objs[i] = o; }
    Object.assign(o, {
      i, on: true, id, def, b, slot, x, y: 0, z, ry, sc, s: sh.s * sc, h: sh.h * sc, mass: massOf(sh.s * sc, sh.h * sc),
      st: 0, mv, rect: s?.rect ?? null, dir: s?.dir ?? 1, t: s?.t ?? 0, speed: s?.speed ?? 1, group: s?.group ?? 0,
      tx: x, tz: z, wt: 0, panic: 0, px: 0, pz: 0, ph: this.R() * 6, amp: 0,
      hole: -1, hx: 0, hz: 0, ox: 0, oz: 0, vy: 0, vx: 0, vz: 0, tilt: 0, tax: 0, taz: 0, ft: 0, spin: 0,
      wob: 0, hp: 0, maxHp: 0, tag: 0, value: 0, kind: 0, cell: -1, dirty: true, hit: 0, gy: 1,
    });
    if (def.cat === "building" || def.cat === "landmark") { o.maxHp = o.hp = 40 + o.s * o.s * 3.2; }
    this.colors(o, b);
    if (mv !== "none") { this.movers.push(i); this.moveStep(o, 0); }
    this.place(o);
    this.write(o);
    return o;
  }
  kill(o: Obj) {
    if (!o.on) return;
    o.on = false; o.b.give(o.slot); this.unplace(o); this.freeIds.push(o.i); this.shadowOf(o);
  }

  // ---------------------------------------------------------------- the grid
  private cellOf(x: number, z: number) { const cx = Math.min(this.gw - 1, Math.max(0, Math.floor((x + this.gOff) / this.cs))), cz = Math.min(this.gw - 1, Math.max(0, Math.floor((z + this.gOff) / this.cs))); return cz * this.gw + cx; }
  place(o: Obj) { const c = this.cellOf(o.x, o.z); if (c === o.cell) return; this.unplace(o); this.cells[c].push(o.i); o.cell = c; }
  unplace(o: Obj) { if (o.cell < 0) return; const a = this.cells[o.cell], k = a.indexOf(o.i); if (k >= 0) { a[k] = a[a.length - 1]; a.pop(); } o.cell = -1; }
  /** every standing object whose centre is within r of (x, z) (plus the grid's slack) */
  near(x: number, z: number, r: number, fn: (o: Obj) => void) {
    const cs = this.cs, gw = this.gw;
    const x0 = Math.max(0, Math.floor((x - r + this.gOff) / cs)), x1 = Math.min(gw - 1, Math.floor((x + r + this.gOff) / cs));
    const z0 = Math.max(0, Math.floor((z - r + this.gOff) / cs)), z1 = Math.min(gw - 1, Math.floor((z + r + this.gOff) / cs));
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) { const a = this.cells[cz * gw + cx]; for (let k = a.length - 1; k >= 0; k--) { const o = this.objs[a[k]]; if (o && o.on && o.st === 0) fn(o); } }
  }

  // ---------------------------------------------------------------- motion
  /** push an object's matrix (and limb pose) to its batch */
  write(o: Obj) {
    qY.setFromAxisAngle(UP, o.ry);
    if (o.tilt !== 0) { vA.set(o.tax, 0, o.taz).normalize(); qT.setFromAxisAngle(vA, o.tilt); qY.premultiply(qT); }
    m4.compose(vP.set(o.x, o.y, o.z), qY, vS.set(o.sc, o.sc * o.gy, o.sc));
    o.b.mesh.setMatrixAt(o.slot, m4); o.b.dirtyM = true;
    this.shadowOf(o);
    if (o.b.iAnim) { const a = o.b.iAnim.array as Float32Array, j = o.slot * 3; a[j] = o.ph; a[j + 1] = o.amp; a[j + 2] = o.panic > 0 ? Math.min(1, o.panic) : o.st === 1 ? 1 : 0; o.b.dirtyA = true; }
    o.dirty = false;
  }
  private moveStep(o: Obj, dt: number) {
    switch (o.mv) {
      case "walk": case "wander": {
        if (o.panic > 0) {
          o.panic -= dt * 0.5;
          const dx = o.x - o.px, dz = o.z - o.pz, d = Math.hypot(dx, dz) || 1, sp = 3.6 * o.speed;
          o.x += (dx / d) * sp * dt; o.z += (dz / d) * sp * dt; o.ry = Math.atan2(dx, dz); o.amp = 1; o.ph += dt * 13;
          if (o.rect) { const [x1, z1, x2, z2] = o.rect; o.x = Math.max(x1 - 3, Math.min(x2 + 3, o.x)); o.z = Math.max(z1 - 3, Math.min(z2 + 3, o.z)); }
          if (o.panic <= 0) { o.panic = 0; o.mv = "wander"; o.wt = 0; }
          break;
        }
        if (o.mv === "walk" && o.rect) {
          const [x1, z1, x2, z2] = o.rect, P = 2 * (x2 - x1 + z2 - z1);
          o.t += (o.speed * dt) / P; loopAt(o.rect, o.t, o.dir, loopOut); o.x = loopOut.x; o.z = loopOut.z; o.ry = loopOut.a; o.amp = 1; o.ph += dt * o.speed * 5.2;
        } else {
          o.wt -= dt;
          const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz);
          if (o.wt <= 0 || d < 0.5) {
            if (this.R() < 0.35) { o.wt = 1 + this.R() * 2.5; o.tx = o.x; o.tz = o.z; o.amp = 0; }
            else if (o.rect) { const [x1, z1, x2, z2] = o.rect; o.tx = x1 + this.R() * (x2 - x1); o.tz = z1 + this.R() * (z2 - z1); o.wt = 8; }
          } else { const sp = o.speed; o.x += (dx / d) * sp * dt; o.z += (dz / d) * sp * dt; const a = Math.atan2(dx, dz); o.ry += Math.atan2(Math.sin(a - o.ry), Math.cos(a - o.ry)) * Math.min(1, dt * 8); o.amp = 1; o.ph += dt * sp * 5.2; }
          if (d < 0.5 || o.wt > 0 && o.tx === o.x) o.amp = Math.max(0, o.amp - dt * 4);
        }
        break;
      }
      case "car": case "train": {
        if (!o.rect) break;
        const [x1, z1, x2, z2] = o.rect, P = 2 * (x2 - x1 + z2 - z1);
        o.t += (o.speed * dt) / P; loopAt(o.rect, o.t, o.dir, loopOut);
        o.x = loopOut.x; o.z = loopOut.z; const a = loopOut.a;
        o.ry += Math.atan2(Math.sin(a - o.ry), Math.cos(a - o.ry)) * Math.min(1, dt * (o.mv === "train" ? 5 : 7) + (dt === 0 ? 1 : 0));
        break;
      }
      case "boat": {
        if (!o.rect) break;
        const [x1, z1, x2, z2] = o.rect, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, r = Math.min(x2 - x1, z2 - z1) * 0.38;
        o.t += (o.speed * dt) / r; const a = o.t;
        o.x = cx + Math.cos(a) * r; o.z = cz + Math.sin(a) * r; o.ry = -a; o.y = Math.sin(a * 3.1) * 0.08 - 0.15;
        break;
      }
      case "spin": o.ry += dt * 2.2; o.y = 0.15 + Math.sin(o.ph += dt * 3) * 0.15; break;
    }
  }
  /** start an object falling into a hole at (hx, hz) */
  fall(o: Obj, hole: number, hx: number, hz: number) {
    o.st = 1; o.hole = hole; o.hx = hx; o.hz = hz; o.ox = o.x - hx; o.oz = o.z - hz; o.vy = 0; o.ft = 0;
    const d = Math.hypot(o.ox, o.oz) || 1; const vx = -o.ox / d, vz = -o.oz / d; o.tax = vz; o.taz = -vx; if (d < 0.05) { o.tax = 1; o.taz = 0; }
    this.unplace(o); this.active.push(o.i);
    if (o.def.anim) { o.panic = 1.2; o.amp = 1; }
  }
  throwIt(o: Obj, vx: number, vy: number, vz: number) {
    if (o.st !== 0) return;
    o.st = 2; o.vx = vx; o.vy = vy; o.vz = vz; o.spin = (Math.random() - 0.5) * 8; o.tax = Math.random() - 0.5; o.taz = Math.random() - 0.5;
    this.unplace(o); this.active.push(o.i);
  }
  drop(o: Obj, y: number, vy: number) { o.st = 3; o.y = y; o.vy = vy; this.unplace(o); this.active.push(o.i); }

  /** move everything; holePos gives a hole's live centre (or null when it's gone) for things falling in it.
   * onLand: a thrown or dropped object touched the ground (it may tip into a hole there). Returns nothing. */
  update(dt: number, holePos: (h: number) => { x: number; z: number } | null, onFallen: (o: Obj) => void, onLand: (o: Obj) => void) {
    for (let k = this.movers.length - 1; k >= 0; k--) {
      const o = this.objs[this.movers[k]];
      if (!o || !o.on || o.mv === "none") { this.movers[k] = this.movers[this.movers.length - 1]; this.movers.pop(); continue; }
      if (o.st !== 0) continue;
      this.moveStep(o, dt); this.place(o); this.write(o);
    }
    for (let k = this.active.length - 1; k >= 0; k--) {
      const o = this.objs[this.active[k]];
      if (!o || !o.on || o.st === 0) { this.active[k] = this.active[this.active.length - 1]; this.active.pop(); continue; }
      if (o.st === 1) {
        const hp = holePos(o.hole); if (hp) { o.hx = hp.x; o.hz = hp.z; }
        o.ft += dt;
        const pull = Math.min(1, dt * (2.2 + o.ft * 2));
        o.ox -= o.ox * pull; o.oz -= o.oz * pull;
        o.vy -= 30 * dt * Math.min(1, 0.35 + o.ft * 1.6); o.y += o.vy * dt;
        o.tilt = Math.min(1.35, o.tilt + dt * (2.4 - Math.min(1.6, o.s * 0.08)));
        o.x = o.hx + o.ox; o.z = o.hz + o.oz;
        if (o.def.anim) { o.ph += dt * 18; o.amp = 1; }
        this.write(o);
        if (o.y < -(o.h + o.s * 1.5 + 3)) { this.kill(o); onFallen(o); }
      } else if (o.st === 2 || o.st === 3) {
        o.vy -= (o.st === 3 ? 14 : 26) * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        if (o.st === 2) { o.tilt += o.spin * dt; } else o.ry += dt * 1.5;
        if (o.y <= 0) { o.y = 0; o.vx = o.vz = o.vy = 0; o.tilt = 0; o.st = 0; this.place(o); onLand(o); }
        if (o.on) this.write(o);
      }
    }
    for (let k = this.rising.length - 1; k >= 0; k--) {
      const o = this.objs[this.rising[k]];
      if (!o || !o.on || o.st !== 0) { this.rising.splice(k, 1); continue; }
      o.gy = Math.min(1, o.gy + dt * 0.7); this.write(o);
      if (o.gy >= 1) this.rising.splice(k, 1);
    }
    for (const b of this.batches.values()) b.flush();
    if (this.blobDirty) { this.blob.instanceMatrix.needsUpdate = true; this.blobDirty = false; }
  }
  /** a new building rises out of the ground */
  rise(o: Obj) { o.gy = 0.02; this.write(o); this.rising.push(o.i); }
  dispose() { for (const b of this.batches.values()) b.dispose(); this.batches.clear(); this.matStatic.dispose(); this.matAnim.dispose(); this.blob.geometry.dispose(); (this.blob.material as THREE.MeshBasicMaterial).map?.dispose(); (this.blob.material as THREE.Material).dispose(); this.blob.removeFromParent(); this.blob.dispose(); }
}
