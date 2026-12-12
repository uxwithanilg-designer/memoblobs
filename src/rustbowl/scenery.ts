// Rustbowl Derby — the arena and the world round it, built once per stage: the sky dome, the arena floor (each world's
// ground with tyre marks), the outside ground, or for the edge arenas a raised slab over water, lava, a canyon or a
// city far below a rooftop; the walls round the rim (tyre stacks, concrete barriers, shipping containers, hay bales,
// snow banks, steel rails, wooden fences, log piles, boulders), the crash-race track's surface and start line, the
// grandstands packed with a cheering crowd, floodlight towers, an indoor dome for the indoor worlds, ramps, and props
// beyond the stands (cacti, pines, palms, cranes, scrap stacks, barns, a city skyline, rocks, silos, pipes, bunkers,
// dunes, shacks and billboards), far hills, and the world's weather. Everything outside the arena is a dim backdrop.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Quality } from "@/lib/perf";
import { crowdTex, floorTex, glowTex, signTex, stripeTex } from "./art";
import { Rng, clamp, hash, mix, shade } from "./core";
import type { Arena, Seg } from "./arena";
import type { StageDef } from "./stages";
import type { Prop, Weather, WallKind, World } from "./worlds";

// ---------------------------------------------------------------- the sky
const SKY_VS = /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = /* glsl */ `
uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 fogCol; uniform float stars; uniform float flash; uniform float time;
varying vec3 vDir;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(mid, hor, clamp(-y * 3.0, 0.0, 1.0));
  c = mix(c, fogCol, exp(-abs(y) * 7.0) * 0.65);
  float sd = max(dot(d, sunDir), 0.0);
  c += sunCol * (pow(sd, 900.0) * 3.0 + pow(sd, 40.0) * 0.35 + pow(sd, 6.0) * 0.12);
  if (stars > 0.0 && y > -0.05) {
    vec3 g = floor(d * 260.0);
    float s = h3(g);
    float tw = 0.6 + 0.4 * sin(time * 2.0 + s * 40.0);
    c += vec3(step(0.9965, s) * stars * tw * (0.5 + 0.5 * h3(g + 3.1)));
  }
  c += vec3(0.75, 0.8, 1.0) * flash;
  gl_FragColor = vec4(c, 1.0);
}`;
export function buildSky(W: World): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; sunDir: THREE.Vector3 } {
  const lum = (c: string) => { const v = new THREE.Color(c); return v.r * 0.3 + v.g * 0.59 + v.b * 0.11; };
  const r = new Rng(hash(W.name.length, W.sky[0].charCodeAt(2)));
  const sunDir = new THREE.Vector3(Math.cos(r.range(0, 6.28)), W.light === "sunset" ? r.range(0.06, 0.14) : r.range(0.3, 0.6), Math.sin(r.range(0, 6.28))).normalize();
  const dark = W.light === "night" || W.light === "indoor" || W.light === "storm";
  const mat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(W.sky[0]) }, mid: { value: new THREE.Color(W.sky[1]) }, hor: { value: new THREE.Color(W.sky[2]) }, sunDir: { value: sunDir }, sunCol: { value: new THREE.Color(dark ? "#000000" : W.sun) }, fogCol: { value: new THREE.Color(W.fog) }, stars: { value: lum(W.sky[0]) < 0.1 ? 1 : 0 }, flash: { value: 0 }, time: { value: 0 } },
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, mat, sunDir };
}

// ---------------------------------------------------------------- helpers
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
function clean(g: THREE.BufferGeometry) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") n.deleteAttribute(k); return n; }
function merge(gs: THREE.BufferGeometry[]) { const m = mergeGeometries(gs.map(clean)); if (!m) throw new Error("merge"); return m; }
const B = (w: number, h: number, l: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
class Inst {
  mesh: THREE.InstancedMesh; n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, max)); this.mesh.count = 0;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, max) * 3).fill(1), 3);
  }
  add(x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, col?: string, rx = 0, rz = 0) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.n, _m); this.mesh.setColorAt(this.n, _c.set(col ?? "#ffffff")); this.n++;
  }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; this.mesh.computeBoundingSphere(); return this.mesh; }
}
type Lit = (o: THREE.MeshStandardMaterialParameters) => THREE.Material;
type Geo = <T extends THREE.BufferGeometry>(x: T) => T;
type Disp = { dispose: () => void }[];
type Tick = (t: number, cheer: number) => void;

export interface ArenaScene { group: THREE.Group; tick: (t: number, cheer: number) => void; dispose: () => void }

/** the whole arena: W is the look (sky, crowd, props), P the floor plan's world (ground, walls) */
export function buildArenaScene(def: StageDef, A: Arena, W: World, P: World, q: Quality): ArenaScene {
  const g = new THREE.Group();
  const disp: Disp = [];
  const ticks: Tick[] = [];
  const r = new Rng(hash(def.seed, 0x5ce7));
  const low = q === "low";
  const lit: Lit = (o) => {
    const m = low
      ? new THREE.MeshLambertMaterial({ color: o.color, map: o.map ?? null, emissive: o.emissive ?? "#000000", emissiveMap: o.emissiveMap ?? null, emissiveIntensity: o.emissiveIntensity ?? 1, transparent: o.transparent ?? false, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, polygonOffset: o.polygonOffset ?? false, polygonOffsetFactor: o.polygonOffsetFactor ?? 0, polygonOffsetUnits: o.polygonOffsetUnits ?? 0 })
      : new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05, ...o });
    disp.push(m);
    return m;
  };
  const geo: Geo = (x) => { disp.push(x); return x; };
  const ext = A.ext;
  const night = W.light === "night" || W.light === "indoor";
  // ---- the floor
  const ft = floorTex(P.ground, P.floor[0], P.floor[1], P.marks, def.seed).clone(); ft.needsUpdate = true; disp.push(ft);
  if (A.track) buildTrackFloor(g, A, W, P, ft, lit, geo, disp);
  else {
    const shp = new THREE.Shape(A.poly.map((p) => new THREE.Vector2(p.x, -p.z)));
    const sg = geo(new THREE.ShapeGeometry(shp, 2).rotateX(-Math.PI / 2));
    worldUV(sg, 16);
    const floor = new THREE.Mesh(sg, lit({ map: ft, color: "#ffffff", roughness: P.ground === "ice" ? 0.25 : 0.95, metalness: P.ground === "metal" ? 0.4 : 0 }));
    g.add(floor);
    // painted markings: a centre ring
    const soft = P.ground === "dirt" || P.ground === "mud" || P.ground === "grass" || P.ground === "sand";
    const mk = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: soft ? 0.12 : 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    disp.push(mk);
    const ring = new THREE.Mesh(geo(new THREE.RingGeometry(5.6, 6.2, 48).rotateX(-Math.PI / 2)), mk); ring.position.y = 0.02; g.add(ring);
    if (A.edge === "none") {
      // the ground outside, a shade darker
      const og = geo(new THREE.RingGeometry(ext * 0.6, ext * 9, 64, 1).rotateX(-Math.PI / 2));
      worldUV(og, 16);
      const outer = new THREE.Mesh(og, lit({ map: ft, color: mix("#ffffff", shade(W.floor[0], -0.2), 0.45), roughness: 1 }));
      outer.position.y = -0.03; g.add(outer);
    } else buildEdge(g, A, W, P, lit, geo, r, ticks, disp);
  }
  // ---- walls
  buildWalls(g, A.segs, P.wall, P.wallCol, lit, geo, r);
  // ---- ramps (striped wedges)
  if (A.ramps.length) {
    const st = stripeTex("#ffc21a", "#1a1a1a").clone(); st.needsUpdate = true; st.repeat.set(2, 1); disp.push(st);
    const rm = lit({ map: st, color: "#ffffff", metalness: 0.3, roughness: 0.6 });
    for (const rp of A.ramps) {
      const w = new THREE.BufferGeometry();
      const hw = rp.hw, hl = rp.hl, h = rp.h;
      w.setAttribute("position", new THREE.Float32BufferAttribute([-hw, 0, -hl, hw, 0, -hl, hw, h, hl, -hw, h, hl, -hw, 0, hl, hw, 0, hl], 3));
      w.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1], 2));
      w.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 0, 4, 3, 3, 4, 5, 3, 5, 2]);
      const nw = geo(w.toNonIndexed()); nw.computeVertexNormals(); w.dispose();
      const m = new THREE.Mesh(nw, rm); m.position.set(rp.x, 0, rp.z); m.rotation.y = rp.rot; g.add(m);
    }
  }
  // ---- grandstands with the crowd
  const stands = W.crowd.length > 0 && W.props.includes("stands");
  if (stands) buildStands(g, A, W, night, lit, geo, ticks, disp);
  // ---- floodlights
  if (W.props.includes("lights") || night) buildLights(g, A, W, stands, night, lit, geo, disp);
  // ---- the indoor dome
  if (W.light === "indoor") buildDome(g, A, W, stands, lit, geo, disp);
  // ---- props beyond the stands, far hills
  if (W.light !== "indoor") {
    buildProps(g, W, A, stands, lit, geo, r, ext, disp);
    if (A.edge !== "roof") {
      const hills = geo(new THREE.CylinderGeometry(ext * 7, ext * 7, 1, 64, 1, true));
      const hp = hills.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < hp.count; i++) {
        if (hp.getY(i) > 0) { const a = Math.atan2(hp.getZ(i), hp.getX(i)); hp.setY(i, ext * (0.3 + 0.35 * Math.abs(Math.sin(a * 3 + def.seed)) + 0.2 * Math.abs(Math.sin(a * 7.3 + def.seed * 2)))); }
        else hp.setY(i, -5);
      }
      hills.computeVertexNormals();
      const hm = new THREE.MeshBasicMaterial({ color: mix(W.fog, W.sky[2], 0.5), side: THREE.DoubleSide, fog: false }); disp.push(hm);
      g.add(new THREE.Mesh(hills, hm));
    }
  }
  return {
    group: g,
    tick: (t, cheer) => { for (const f of ticks) f(t, cheer); },
    dispose: () => { for (const d of disp) d.dispose(); },
  };
}
/** set a flat geometry's uv to its world x / z (1 repeat every `m` metres) */
function worldUV(gm: THREE.BufferGeometry, m: number) {
  const pa = gm.getAttribute("position") as THREE.BufferAttribute;
  const uvs = new Float32Array(pa.count * 2);
  for (let i = 0; i < pa.count; i++) { uvs[i * 2] = pa.getX(i) / m; uvs[i * 2 + 1] = pa.getZ(i) / m; }
  gm.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
}

// ---------------------------------------------------------------- the crash-race track
function buildTrackFloor(g: THREE.Group, A: Arena, W: World, P: World, ft: THREE.Texture, lit: Lit, geo: Geo, disp: Disp) {
  const T = A.track!, n = T.pts.length, ext = A.ext;
  const size = ext * 2 + 160;
  const fg = geo(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2));
  worldUV(fg, 16);
  const outer = new THREE.Mesh(fg, lit({ map: ft, color: mix("#ffffff", P.floor[0], 0.35), roughness: 0.95 }));
  outer.position.y = -0.02; g.add(outer);
  // the track surface: a ribbon along the centre line, darker and packed
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const hw = T.W + 0.8;
  for (let i = 0; i <= n; i++) {
    const p = T.pts[i % n], a = T.pts[(i - 1 + n) % n], b = T.pts[(i + 1) % n];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l;
    pos.push(p.x + nx * hw, 0, p.z + nz * hw, p.x - nx * hw, 0, p.z - nz * hw);
    const v = T.cum[Math.min(i, n)] / 16; uv.push(0, v, (hw * 2) / 16, v);
    if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const tg = geo(new THREE.BufferGeometry());
  tg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); tg.setIndex(idx); tg.computeVertexNormals();
  const tm = lit({ map: ft, color: mix("#ffffff", P.marks, 0.4), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const track = new THREE.Mesh(tg, tm); track.position.y = 0.01; g.add(track);
  // the start line (checkers) across the track at s = 0, under a gantry
  const ck = document.createElement("canvas"); ck.width = 128; ck.height = 16; const cg = ck.getContext("2d")!;
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { cg.fillStyle = (x + y) % 2 ? "#111" : "#f4f4f4"; cg.fillRect(x * 8, y * 8, 8, 8); }
  const ckt = new THREE.CanvasTexture(ck); ckt.colorSpace = THREE.SRGBColorSpace; disp.push(ckt);
  const p0 = T.pts[0], p1 = T.pts[1];
  const lm = new THREE.MeshBasicMaterial({ map: ckt, polygonOffset: true, polygonOffsetFactor: -4 }); disp.push(lm);
  const line = new THREE.Mesh(geo(new THREE.PlaneGeometry(hw * 2, 2).rotateX(-Math.PI / 2)), lm);
  line.position.set(p0.x, 0.03, p0.z); line.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z) + Math.PI / 2; g.add(line);
  const gan = new THREE.Group(); gan.position.set(p0.x, 0, p0.z); gan.rotation.y = line.rotation.y;
  const gm = lit({ color: "#2a2a30", metalness: 0.6, roughness: 0.4 });
  for (const sx of [-1, 1]) { const post = new THREE.Mesh(geo(B(0.5, 7, 0.5)), gm); post.position.set(sx * (hw + 0.6), 3.5, 0); gan.add(post); }
  const bm = lit({ map: signTex(0, W.accent), color: "#ffffff" });
  const beam = new THREE.Mesh(geo(B(hw * 2 + 1.8, 1.4, 0.6)), bm); beam.position.y = 7; gan.add(beam);
  g.add(gan);
}

// ---------------------------------------------------------------- the edge arenas
function buildEdge(g: THREE.Group, A: Arena, W: World, P: World, lit: Lit, geo: Geo, r: Rng, ticks: Tick[], disp: Disp) {
  const ext = A.ext;
  const depth = A.edge === "water" ? 3 : A.edge === "lava" ? 3.2 : A.edge === "roof" ? 70 : 46;
  // the slab's sides
  const side: number[] = [], suv: number[] = [];
  let u = 0;
  for (let i = 0; i < A.poly.length; i++) {
    const a = A.poly[i], b = A.poly[(i + 1) % A.poly.length], l = Math.hypot(b.x - a.x, b.z - a.z);
    side.push(a.x, 0, a.z, b.x, 0, b.z, b.x, -depth, b.z, a.x, 0, a.z, b.x, -depth, b.z, a.x, -depth, a.z);
    suv.push(u, 0, u + l / 8, 0, u + l / 8, depth / 8, u, 0, u + l / 8, depth / 8, u, depth / 8);
    u += l / 8;
  }
  const sg = geo(new THREE.BufferGeometry()); sg.setAttribute("position", new THREE.Float32BufferAttribute(side, 3)); sg.setAttribute("uv", new THREE.Float32BufferAttribute(suv, 2)); sg.computeVertexNormals();
  const winC = document.createElement("canvas"); winC.width = 64; winC.height = 64; const wg = winC.getContext("2d")!;
  const rr = new Rng(11);
  if (A.edge === "roof") {
    wg.fillStyle = "#2a2a34"; wg.fillRect(0, 0, 64, 64);
    for (let y = 4; y < 64; y += 16) for (let x = 4; x < 64; x += 16) { wg.fillStyle = rr.chance(0.45) ? "#ffe0a0" : "#141420"; wg.fillRect(x, y, 9, 10); }
  } else {
    wg.fillStyle = A.edge === "cliff" ? shade(P.floor[0], -0.25) : "#4a4a4c"; wg.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 300; i++) { wg.fillStyle = `rgba(0,0,0,${rr.next() * 0.3})`; wg.fillRect(rr.next() * 64, rr.next() * 64, 3, 2 + rr.next() * 6); }
  }
  const wt = new THREE.CanvasTexture(winC); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; disp.push(wt);
  const roof = A.edge === "roof";
  g.add(new THREE.Mesh(sg, lit({ map: wt, color: "#ffffff", side: THREE.DoubleSide, emissive: roof ? "#ffffff" : "#000000", emissiveMap: roof ? wt : null, emissiveIntensity: roof ? 0.5 : 0 })));
  // hazard stripes along the open lips
  const st = stripeTex().clone(); st.needsUpdate = true; st.repeat.set(4, 1); disp.push(st);
  const sm = new THREE.MeshBasicMaterial({ map: st, polygonOffset: true, polygonOffsetFactor: -3 }); disp.push(sm);
  for (const s of A.segs) if (s.open) {
    const m = new THREE.Mesh(geo(new THREE.PlaneGeometry(s.len, 0.5).rotateX(-Math.PI / 2)), sm);
    m.position.set((s.ax + s.bx) / 2 + s.nx * 0.25, 0.025, (s.az + s.bz) / 2 + s.nz * 0.25); m.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2;
    g.add(m);
  }
  const big = ext * 12;
  if (A.edge === "water" || A.edge === "lava") {
    const lava = A.edge === "lava";
    const C = document.createElement("canvas"); C.width = 128; C.height = 128; const c = C.getContext("2d")!;
    c.fillStyle = lava ? "#3a0a02" : "#1a4a6a"; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = lava ? `rgba(255,${120 + rr.next() * 100},20,${0.3 + rr.next() * 0.5})` : `rgba(200,240,255,${0.08 + rr.next() * 0.2})`;
      c.lineWidth = lava ? 2 + rr.next() * 3 : 1 + rr.next() * 2;
      c.beginPath(); const x = rr.next() * 128, y = rr.next() * 128; c.moveTo(x, y); c.bezierCurveTo(x + 10, y + 6, x + 20, y - 6, x + 32, y); c.stroke();
    }
    const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(big / 14, big / 14); disp.push(t);
    const m = lava ? new THREE.MeshBasicMaterial({ map: t, color: "#ffffff" }) : lit({ map: t, color: "#ffffff", roughness: 0.15, metalness: 0.3 });
    disp.push(m);
    const sea = new THREE.Mesh(geo(new THREE.PlaneGeometry(big, big).rotateX(-Math.PI / 2)), m); sea.position.y = lava ? -1.9 : -1.6; g.add(sea);
    ticks.push((tt) => { t.offset.set(tt * (lava ? 0.004 : 0.012), tt * (lava ? 0.002 : 0.007)); });
    if (lava) {
      const gm = new THREE.MeshBasicMaterial({ map: glowTex(), color: "#ff6a1a", transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }); disp.push(gm);
      const glow = new THREE.Mesh(geo(new THREE.RingGeometry(ext * 0.98, ext * 1.6, 48).rotateX(-Math.PI / 2)), gm); glow.position.y = -1.8; g.add(glow);
    } else {
      const pi = new Inst(geo(new THREE.CylinderGeometry(0.3, 0.35, 5, 6)), lit({ color: "#4a3a2a" }), 40);
      for (let i = 0; i < 40; i++) { const a = r.range(0, 6.28), d = ext * r.range(1.15, 1.6); pi.add(Math.cos(a) * d, -1, Math.sin(a) * d, 0, 1, 1, 1); }
      g.add(pi.done());
    }
  } else if (A.edge === "cliff") {
    const bt = floorTex(P.ground, shade(P.floor[0], -0.3), shade(P.floor[1], -0.3), P.marks, 3).clone(); bt.needsUpdate = true; bt.repeat.set(big / 30, big / 30); disp.push(bt);
    const bottom = new THREE.Mesh(geo(new THREE.PlaneGeometry(big, big).rotateX(-Math.PI / 2)), lit({ map: bt, color: "#ffffff" })); bottom.position.y = -depth; g.add(bottom);
    const ri = new Inst(geo(new THREE.DodecahedronGeometry(1, 0)), lit({ color: shade(P.floor[0], -0.15), roughness: 1 }), 30);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.28, d = ext * r.range(1.8, 2.6); ri.add(Math.cos(a) * d, -depth + 10, Math.sin(a) * d, r.range(0, 6), r.range(12, 22), r.range(25, 55), r.range(12, 22)); }
    g.add(ri.done());
  } else if (roof) {
    // a city far below and other rooftops round about
    const street = new THREE.Mesh(geo(new THREE.PlaneGeometry(big, big).rotateX(-Math.PI / 2)), lit({ color: "#1a1a22" })); street.position.y = -depth; g.add(street);
    const bt = wt.clone(); bt.needsUpdate = true; bt.repeat.set(3, 6); disp.push(bt);
    const bi = new Inst(geo(B(1, 1, 1, 0, 0.5, 0)), lit({ map: bt, color: "#ffffff", emissive: "#ffffff", emissiveMap: bt, emissiveIntensity: 0.6 }), 90);
    for (let i = 0; i < 90; i++) {
      const a = r.range(0, 6.28), d = ext * r.range(1.5, 6);
      const h = r.range(40, 140), w = r.range(14, 30);
      bi.add(Math.cos(a) * d, -depth, Math.sin(a) * d, r.range(0, 1.5), w, h, w, mix("#ffffff", W.sky[1], r.range(0, 0.4)));
    }
    g.add(bi.done());
  }
}

// ---------------------------------------------------------------- walls
function buildWalls(g: THREE.Group, segs: Seg[], kind: WallKind, cols: [string, string], lit: Lit, geo: Geo, r: Rng) {
  const closed = segs.filter((s) => !s.open);
  const total = closed.reduce((a, s) => a + s.len, 0);
  const place = (step: number, f: (x: number, z: number, ry: number, k: number, s: Seg) => void) => {
    let k = 0;
    for (const s of closed) {
      const n = Math.max(1, Math.round(s.len / step));
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; f(s.ax + (s.bx - s.ax) * t, s.az + (s.bz - s.az) * t, Math.atan2(s.tx, s.tz), k++, s); }
    }
  };
  switch (kind) {
    case "tyres": {
      const ti = new Inst(geo(new THREE.TorusGeometry(0.36, 0.17, 6, 12).rotateX(Math.PI / 2)), lit({ color: "#ffffff", roughness: 0.95 }), Math.ceil(total / 0.95) * 3 + 30);
      place(0.95, (x, z, _ry, k, s) => { for (let j = 0; j < 3; j++) ti.add(x - s.nx * 0.55, 0.17 + j * 0.33, z - s.nz * 0.55, 0, 1, 1, 1, (k + j) % 2 ? cols[1] : cols[0]); });
      g.add(ti.done());
      break;
    }
    case "concrete": {
      // jersey barriers: a tapered profile, painted in alternating colours
      const prof = new THREE.Shape([new THREE.Vector2(-0.35, 0), new THREE.Vector2(0.35, 0), new THREE.Vector2(0.3, 0.3), new THREE.Vector2(0.14, 0.45), new THREE.Vector2(0.12, 1.1), new THREE.Vector2(-0.12, 1.1), new THREE.Vector2(-0.14, 0.45), new THREE.Vector2(-0.3, 0.3)]);
      const bi = new Inst(geo(new THREE.ExtrudeGeometry(prof, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)), lit({ color: "#ffffff", roughness: 0.9 }), Math.ceil(total / 3) + closed.length + 30);
      place(3, (x, z, ry, k, s) => bi.add(x - s.nx * 0.36, 0, z - s.nz * 0.36, ry, 1, 1, Math.min(3.1, s.len + 0.2), k % 2 ? cols[1] : cols[0]));
      g.add(bi.done());
      break;
    }
    case "containers": {
      const C = document.createElement("canvas"); C.width = 64; C.height = 32; const c = C.getContext("2d")!; c.fillStyle = "#ffffff"; c.fillRect(0, 0, 64, 32); for (let x = 0; x < 64; x += 4) { c.fillStyle = "rgba(0,0,0,0.18)"; c.fillRect(x, 0, 2, 32); }
      const t = new THREE.CanvasTexture(C); t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
      const ci = new Inst(geo(B(1, 2.6, 1, 0, 1.3, 0)), lit({ map: t, color: "#ffffff", roughness: 0.7, metalness: 0.3 }), Math.ceil(total / 6) + closed.length + 30);
      place(6, (x, z, ry, k, s) => ci.add(x - s.nx * 1.25, 0, z - s.nz * 1.25, ry, 2.45, 1, Math.min(6.05, s.len + 0.3), [cols[0], cols[1], "#c8c8c0", "#3a3a40"][(k * 7) % 4]));
      g.add(ci.done());
      break;
    }
    case "bales": {
      const bi = new Inst(geo(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 12).rotateX(Math.PI / 2)), lit({ color: "#ffffff", roughness: 1 }), Math.ceil(total / 1.45) * 2 + 30);
      place(1.45, (x, z, ry, k, s) => { bi.add(x - s.nx * 0.75, 0.7, z - s.nz * 0.75, ry, 1, 1, 1, k % 3 ? cols[0] : cols[1]); if (k % 4 === 1) bi.add(x - s.nx * 0.95, 1.95, z - s.nz * 0.95, ry, 0.95, 0.95, 0.95, cols[0]); });
      g.add(bi.done());
      break;
    }
    case "snow": {
      const si = new Inst(geo(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), lit({ color: "#ffffff", roughness: 0.8 }), Math.ceil(total / 2.2) + closed.length + 30);
      place(2.2, (x, z, ry, k, s) => si.add(x - s.nx * 0.9, 0, z - s.nz * 0.9, ry, 1.5, 1.2 + (k % 3) * 0.25, 2.0, k % 9 === 0 ? cols[1] : cols[0]));
      g.add(si.done());
      break;
    }
    case "rails": case "fence": {
      const fence = kind === "fence";
      const pi = new Inst(geo(B(0.18, fence ? 1.5 : 1.0, 0.18, 0, fence ? 0.75 : 0.5, 0)), lit({ color: fence ? cols[0] : "#6a6a72", metalness: fence ? 0 : 0.6, roughness: fence ? 0.95 : 0.4 }), Math.ceil(total / 2) + closed.length + 30);
      const ri = new Inst(geo(B(fence ? 0.06 : 0.1, fence ? 0.22 : 0.32, 1)), lit({ color: "#ffffff", metalness: fence ? 0 : 0.7, roughness: fence ? 0.95 : 0.3 }), closed.length * 3 + 10);
      place(2, (x, z, _ry, _k, s) => pi.add(x - s.nx * 0.2, 0, z - s.nz * 0.2, 0, 1, 1, 1));
      const rows: [number, string][] = fence ? [[0.4, cols[1]], [0.85, cols[0]], [1.3, cols[1]]] : [[0.75, cols[0]], [0.4, cols[1]]];
      for (const s of closed) { const ry = Math.atan2(s.tx, s.tz), mx = (s.ax + s.bx) / 2 - s.nx * 0.1, mz = (s.az + s.bz) / 2 - s.nz * 0.1; for (const [y, c] of rows) ri.add(mx, y, mz, ry, 1, 1, s.len + 0.1, c); }
      g.add(pi.done(), ri.done());
      break;
    }
    case "logs": {
      const li = new Inst(geo(new THREE.CylinderGeometry(0.32, 0.32, 1, 8).rotateX(Math.PI / 2)), lit({ color: "#ffffff", roughness: 1 }), closed.length * 3 + 10);
      for (const s of closed) {
        const ry = Math.atan2(s.tx, s.tz), mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
        for (let j = 0; j < 3; j++) { const o = j === 2 ? 0.66 : 0.35 + j * 0.62; li.add(mx - s.nx * o, j === 2 ? 0.86 : 0.32, mz - s.nz * o, ry, 1, 1, s.len + 0.4, j % 2 ? cols[1] : cols[0]); }
      }
      g.add(li.done());
      break;
    }
    case "rock": {
      const ri = new Inst(geo(new THREE.DodecahedronGeometry(1, 0)), lit({ color: "#ffffff", roughness: 1 }), Math.ceil(total / 1.8) + closed.length + 30);
      place(1.8, (x, z, _ry, k, s) => { const sc = r.range(0.9, 1.6); ri.add(x - s.nx * sc * 0.8, sc * 0.5, z - s.nz * sc * 0.8, r.range(0, 6), sc * 1.1, sc, sc * 1.1, k % 2 ? cols[0] : cols[1], r.range(0, 1)); });
      g.add(ri.done());
      break;
    }
  }
}

// ---------------------------------------------------------------- stands, lights, the dome
function buildStands(g: THREE.Group, A: Arena, W: World, night: boolean, lit: Lit, geo: Geo, ticks: Tick[], disp: Disp) {
  const ext = A.ext;
  const ct = crowdTex(W.crowd, night).clone(); ct.needsUpdate = true; disp.push(ct);
  const crowdMat = new THREE.MeshBasicMaterial({ map: ct, color: night ? "#a8a8c0" : "#e0e0e0" }); disp.push(crowdMat);
  const standMat = lit({ color: night ? "#1a1a22" : "#6a6a70", roughness: 0.9 });
  const roofMat = lit({ color: shade(W.accent, -0.35), roughness: 0.7, metalness: 0.3 });
  const R0 = (A.edge === "none" ? ext + 5 : ext + 18) + (A.track ? 14 : 0);
  const nSec = Math.max(8, Math.round((Math.PI * 2 * R0) / 17));
  const depth = 10, hFront = 1.6, hBack = 9;
  const slope = Math.atan2(hBack - hFront, depth), sl = Math.hypot(depth, hBack - hFront);
  const secW = ((Math.PI * 2 * R0) / nSec) * 0.94;
  // each section faces the middle (its local -z points inward, the seats rise outward along +z)
  const standG = geo(merge([B(secW, hFront, depth, 0, hFront / 2, depth / 2), new THREE.BoxGeometry(secW, 0.6, sl).rotateX(-slope).translate(0, (hFront + hBack) / 2 - 0.35, depth / 2), B(secW, hBack, 1, 0, hBack / 2, depth + 0.5)]));
  const crowdG = geo(new THREE.PlaneGeometry(secW, sl * 0.96).rotateZ(Math.PI).rotateX(-Math.PI / 2 - slope).translate(0, (hFront + hBack) / 2 + 0.02, depth / 2));
  ct.repeat.set(secW / 9, 1);
  const roofG = geo(new THREE.BoxGeometry(secW, 0.3, depth * 0.8).rotateX(-0.12).translate(0, hBack + 4, depth * 0.55));
  const postG = geo(B(0.3, 4, 0.3, 0, hBack + 2, depth));
  const sI = new Inst(standG, standMat, nSec), cI = new Inst(crowdG, crowdMat, nSec), rI = new Inst(roofG, roofMat, nSec), pI = new Inst(postG, standMat, nSec);
  const gap = Math.max(4, Math.round(nSec / 4));
  for (let i = 0; i < nSec; i++) {
    if (i % gap === 0) continue;
    const t = (i / nSec) * Math.PI * 2;
    const x = Math.cos(t) * R0, z = Math.sin(t) * R0;
    const ry = Math.atan2(x, z);
    sI.add(x, 0, z, ry, 1, 1, 1); cI.add(x, 0, z, ry, 1, 1, 1);
    if (W.light !== "indoor") { rI.add(x, 0, z, ry, 1, 1, 1); pI.add(x, 0, z, ry, 1, 1, 1); }
  }
  g.add(sI.done(), cI.done(), rI.done(), pI.done());
  // the crowd bobs, harder after a big hit
  let bob = 0;
  ticks.push((t, cheer) => { bob += (cheer - bob) * 0.08; ct.offset.y = Math.abs(Math.sin(t * (5 + bob * 6))) * (0.006 + bob * 0.02); ct.offset.x = Math.sin(t * 1.3) * 0.002; });
}
function buildLights(g: THREE.Group, A: Arena, W: World, stands: boolean, night: boolean, lit: Lit, geo: Geo, disp: Disp) {
  const ext = A.ext;
  const n = A.track ? 6 : 4 + (ext > 40 ? 2 : 0);
  const R1 = (stands ? ext + 19 : ext + 8) + (A.track ? 14 : 0) + (A.edge !== "none" ? 10 : 0);
  const pm = lit({ color: "#3a3a40", metalness: 0.6, roughness: 0.4 });
  const lampM = new THREE.MeshBasicMaterial({ color: "#fffbe8" }); disp.push(lampM);
  const glowM = new THREE.SpriteMaterial({ map: glowTex(), color: night ? "#fff2c8" : "#ffffff", transparent: true, opacity: night ? 0.95 : 0.4, depthWrite: false, blending: THREE.AdditiveBlending }); disp.push(glowM);
  const poleG = geo(new THREE.CylinderGeometry(0.35, 0.6, 26, 8).translate(0, 13, 0)), panelG = geo(B(6, 3, 0.5, 0, 26.5, 0)), lampG = geo(B(1.3, 1, 0.2));
  const base = A.edge === "cliff" ? -46 : A.edge === "roof" ? 0 : A.edge !== "none" ? -1.5 : 0;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * Math.PI * 2;
    const x = Math.cos(t) * R1, z = Math.sin(t) * R1;
    if (A.edge === "roof") continue;
    const tw = new THREE.Group(); tw.position.set(x, base, z); tw.rotation.y = Math.atan2(-x, -z);
    tw.add(new THREE.Mesh(poleG, pm), new THREE.Mesh(panelG, pm));
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const lamp = new THREE.Mesh(lampG, lampM); lamp.position.set(-2 + a * 2, 25.9 + b * 1.2, 0.3); tw.add(lamp); }
    const gl = new THREE.Sprite(glowM); gl.position.set(0, 26.5, 1.4); gl.scale.setScalar(night ? 18 : 9); tw.add(gl);
    g.add(tw);
  }
}
function buildDome(g: THREE.Group, A: Arena, W: World, stands: boolean, lit: Lit, geo: Geo, disp: Disp) {
  const Rd = A.ext + (stands ? 34 : 16) + (A.track ? 14 : 0);
  const wall = new THREE.Mesh(geo(new THREE.CylinderGeometry(Rd, Rd, 36, 48, 1, true)), lit({ color: shade(W.sky[1], 0.15), side: THREE.BackSide, roughness: 0.9 }));
  wall.position.y = 18; g.add(wall);
  const roof = new THREE.Mesh(geo(new THREE.SphereGeometry(Rd, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2.6)), lit({ color: shade(W.sky[0], 0.12), side: THREE.BackSide }));
  roof.position.y = 36 - Math.cos(Math.PI / 2.6) * Rd; g.add(roof);
  // trusses with hanging lamps
  const tm = lit({ color: "#2a2a30", metalness: 0.5 });
  const lampM = new THREE.MeshBasicMaterial({ color: "#fff4d8" }); disp.push(lampM);
  const glowM = new THREE.SpriteMaterial({ map: glowTex(), color: W.accent, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }); disp.push(glowM);
  const trussG = geo(B(Rd * 2, 0.8, 0.8)), lampG = geo(B(1.2, 0.5, 1.2));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    const tr = new THREE.Mesh(trussG, tm); tr.position.y = 30; tr.rotation.y = a; g.add(tr);
    for (let j = -2; j <= 2; j++) {
      if (!j) continue;
      const l = new THREE.Mesh(lampG, lampM); l.position.set(Math.cos(a) * j * Rd * 0.3, 29, -Math.sin(a) * j * Rd * 0.3); g.add(l);
      const sp = new THREE.Sprite(glowM); sp.position.copy(l.position); sp.position.y -= 0.6; sp.scale.setScalar(10); g.add(sp);
    }
  }
  // a ring of coloured light round the dome wall
  const sm = new THREE.MeshBasicMaterial({ color: W.accent, side: THREE.BackSide }); disp.push(sm);
  const strip = new THREE.Mesh(geo(new THREE.CylinderGeometry(Rd - 0.3, Rd - 0.3, 0.6, 48, 1, true)), sm); strip.position.y = 14; g.add(strip);
}

// ---------------------------------------------------------------- props
function propGeo(k: Prop): { geo: THREE.BufferGeometry; col: string[]; s: [number, number]; n: number } | null {
  switch (k) {
    case "cacti": return { geo: merge([new THREE.CylinderGeometry(0.5, 0.6, 6, 8).translate(0, 3, 0), new THREE.CylinderGeometry(0.35, 0.35, 2.4, 8).translate(1.2, 3.6, 0), B(1, 0.6, 0.6, 0.6, 2.6, 0), new THREE.CylinderGeometry(0.3, 0.3, 2, 8).translate(-1.1, 3, 0), B(0.9, 0.5, 0.5, -0.55, 2.2, 0)]), col: ["#3a6a2a", "#4a7a34"], s: [0.7, 1.4], n: 40 };
    case "pines": return { geo: merge([new THREE.CylinderGeometry(0.3, 0.4, 3, 6).translate(0, 1.5, 0), new THREE.ConeGeometry(2.6, 5, 8).translate(0, 4.5, 0), new THREE.ConeGeometry(2.0, 4, 8).translate(0, 7, 0), new THREE.ConeGeometry(1.3, 3, 8).translate(0, 9.2, 0)]), col: ["#1e4a2a", "#2a5a34", "#24402a"], s: [0.8, 1.6], n: 70 };
    case "palms": {
      const leaves: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 7; i++) leaves.push(new THREE.ConeGeometry(0.5, 4.5, 4).rotateZ(Math.PI / 2 - 0.3).translate(2.1, 9.3, 0).rotateY((i / 7) * 6.28));
      return { geo: merge([new THREE.CylinderGeometry(0.25, 0.4, 10, 6).translate(0, 5, 0), ...leaves]), col: ["#3a7a2a", "#4a8a34"], s: [0.8, 1.3], n: 34 };
    }
    case "cranes": return { geo: merge([B(1.6, 34, 1.6, 0, 17, 0), B(30, 1.2, 1.2, 8, 34, 0), B(4, 3, 3, -6, 33, 0), B(2.2, 2.2, 2.2, 1.5, 35.5, 0), B(0.1, 14, 0.1, 18, 27, 0)]), col: ["#e8b020", "#d84a2a"], s: [0.8, 1.1], n: 4 };
    case "stacks": return { geo: merge([B(4.4, 1.3, 2, 0, 0.65, 0), B(4.2, 1.2, 2, 0.2, 1.95, 0.1), B(4.3, 1.2, 1.9, -0.1, 3.15, -0.1), B(4.1, 1.1, 2, 0.1, 4.3, 0)]), col: ["#8a4a2a", "#5a6a7a", "#7a7a5a", "#9a3a2a", "#3a5a8a"], s: [0.9, 1.3], n: 40 };
    case "barns": return { geo: merge([B(10, 6, 14, 0, 3, 0), new THREE.CylinderGeometry(0.01, 7.4, 3.5, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.35).translate(0, 7.75, 0)]), col: ["#a82a22", "#8a2a1e"], s: [0.9, 1.2], n: 6 };
    case "rocks": return { geo: new THREE.DodecahedronGeometry(3, 0), col: ["#8a6a4a", "#7a5a3a", "#9a7a5a"], s: [1, 3.5], n: 40 };
    case "silos": return { geo: merge([new THREE.CylinderGeometry(3, 3, 16, 14).translate(0, 8, 0), new THREE.SphereGeometry(3, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 16, 0)]), col: ["#c8c8c0", "#a8a8a0"], s: [0.9, 1.2], n: 8 };
    case "pipes": return { geo: merge([new THREE.CylinderGeometry(1.2, 1.2, 30, 10).rotateZ(Math.PI / 2).translate(0, 5, 0), B(0.6, 5, 0.6, -10, 2.5, 0), B(0.6, 5, 0.6, 10, 2.5, 0), new THREE.CylinderGeometry(4, 4, 12, 14).translate(18, 6, 0)]), col: ["#6a6a70", "#8a5a3a", "#4a5a6a"], s: [0.8, 1.1], n: 10 };
    case "bunkers": return { geo: new THREE.CylinderGeometry(4, 4, 10, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), col: ["#7a7a6a", "#6a6a5a"], s: [0.8, 1.3], n: 12 };
    case "dunes": return { geo: new THREE.SphereGeometry(10, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.6, 0.35, 1), col: ["#d8b07a", "#c8a06a"], s: [1, 2.5], n: 26 };
    case "shacks": return { geo: merge([B(5, 3.4, 4, 0, 1.7, 0), new THREE.BoxGeometry(5.8, 0.2, 5).rotateX(0.18).translate(0, 3.7, 0)]), col: ["#7a5a3a", "#6a4a2a", "#8a6a4a"], s: [0.9, 1.2], n: 14 };
    default: return null;
  }
}
function buildProps(g: THREE.Group, W: World, A: Arena, stands: boolean, lit: Lit, geo: Geo, r: Rng, ext: number, disp: Disp) {
  const R0 = (A.edge === "none" ? (stands ? ext + 34 : ext + 12) : ext * 1.4) + (A.track ? 16 : 0);
  const baseY = A.edge === "cliff" ? -46 : A.edge === "water" || A.edge === "lava" ? -1.5 : 0;
  for (const k of W.props) {
    if (k === "stands" || k === "lights") continue;
    if (k === "billboards") {
      const pm = lit({ color: "#2a2a30", metalness: 0.5 });
      const postG = geo(B(0.4, 9, 0.4)), backG = geo(B(13.4, 3.6, 0.3)), faceG = geo(new THREE.PlaneGeometry(13, 3.25));
      for (let i = 0; i < 6; i++) {
        const t = ((i + 0.25) / 6) * Math.PI * 2 + r.range(-0.1, 0.1), d = R0 + r.range(4, 14);
        const bb = new THREE.Group(); bb.position.set(Math.cos(t) * d, A.edge === "roof" ? 0 : baseY, Math.sin(t) * d); bb.rotation.y = Math.atan2(-bb.position.x, -bb.position.z);
        for (const sx of [-1, 1]) { const p = new THREE.Mesh(postG, pm); p.position.set(sx * 5, 4.5, 0); bb.add(p); }
        const sm = new THREE.MeshBasicMaterial({ map: signTex(i + 1, W.accent), color: W.light === "night" ? "#ffffff" : "#d8d8d8" }); disp.push(sm);
        const s = new THREE.Mesh(faceG, sm); s.position.set(0, 8.5, 0.2); bb.add(s);
        const back = new THREE.Mesh(backG, pm); back.position.set(0, 8.5, 0); bb.add(back);
        g.add(bb);
      }
      continue;
    }
    if (k === "skyline") {
      const C = document.createElement("canvas"); C.width = 32; C.height = 64; const c = C.getContext("2d")!; c.fillStyle = "#1a1a24"; c.fillRect(0, 0, 32, 64);
      for (let y = 2; y < 64; y += 6) for (let x = 2; x < 32; x += 6) { c.fillStyle = r.chance(0.5) ? "#ffd890" : "#20202c"; c.fillRect(x, y, 3, 3); }
      const t = new THREE.CanvasTexture(C); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 4); disp.push(t);
      const bi = new Inst(geo(B(1, 1, 1, 0, 0.5, 0)), lit({ map: t, color: "#9a9ab0", emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.55 }), 70);
      for (let i = 0; i < 70; i++) { const a = r.range(0, 6.28), d = ext * r.range(2.2, 7); bi.add(Math.cos(a) * d, -70, Math.sin(a) * d, r.range(0, 1.5), r.range(16, 34), r.range(60, 190), r.range(16, 34)); }
      g.add(bi.done());
      continue;
    }
    if (A.edge === "roof") continue;
    const pg = propGeo(k); if (!pg) continue;
    const ii = new Inst(geo(pg.geo), lit({ color: "#ffffff", roughness: 0.9 }), pg.n);
    const far = k === "cranes" || k === "silos" || k === "barns" ? 1.2 : 2.6;
    for (let i = 0; i < pg.n; i++) {
      const a = r.range(0, 6.28), d = R0 + r.range(0, ext * far);
      const x = Math.cos(a) * d, z = Math.sin(a) * d, sc = r.range(pg.s[0], pg.s[1]);
      ii.add(x, baseY, z, k === "cranes" ? r.range(0, 6.28) : Math.atan2(-x, -z) + r.range(-0.4, 0.4), sc, sc, sc, r.pick(pg.col));
    }
    g.add(ii.done());
  }
}

// ---------------------------------------------------------------- weather
const WEATHER_COL: Record<Weather, string> = { dust: "#e8c8a0", rain: "#a8c8ff", snow: "#ffffff", embers: "#ff7a2a", sparks: "#ffe08a", leaves: "#c8a040", confetti: "#ffffff", none: "#ffffff" };
export interface WeatherFx { points: THREE.Points; tick: (dt: number, cam: THREE.Vector3) => void; dispose: () => void }
export function buildWeather(W: World, q: Quality): WeatherFx | null {
  if (W.weather === "none") return null;
  const w = W.weather;
  const n = q === "low" ? 240 : 520, box = 50;
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const r = new Rng(7);
  const conf = ["#ff3a5a", "#ffd23a", "#3ad8ff", "#3aff7a", "#ff7aff", "#ffffff"];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = r.range(-box, box); pos[i * 3 + 1] = r.range(-box * 0.4, box * 0.6); pos[i * 3 + 2] = r.range(-box, box);
    const vy = w === "embers" || w === "sparks" ? r.range(2, 6) : w === "rain" ? -34 : w === "snow" || w === "leaves" || w === "confetti" ? r.range(-4, -1.5) : r.range(-0.4, 0.4);
    vel[i * 3] = w === "dust" ? r.range(4, 9) : r.range(-1.5, 1.5); vel[i * 3 + 1] = vy; vel[i * 3 + 2] = r.range(-1.5, 1.5);
    _c.set(w === "confetti" ? r.pick(conf) : WEATHER_COL[w]); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  const geo = new THREE.BufferGeometry();
  const wp = new Float32Array(n * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(wp, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ map: glowTex(), vertexColors: true, size: w === "rain" ? 0.3 : w === "leaves" || w === "confetti" ? 0.7 : w === "dust" ? 1.4 : 0.55, transparent: true, opacity: w === "dust" ? 0.35 : 0.85, depthWrite: false, blending: w === "dust" || w === "leaves" ? THREE.NormalBlending : THREE.AdditiveBlending, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;
  return {
    points,
    tick: (dt, cam) => {
      for (let i = 0; i < n; i++) {
        let x = pos[i * 3] + vel[i * 3] * dt, y = pos[i * 3 + 1] + vel[i * 3 + 1] * dt, z = pos[i * 3 + 2] + vel[i * 3 + 2] * dt;
        if (x > box) x -= box * 2; else if (x < -box) x += box * 2;
        if (y > box * 0.6) y -= box; else if (y < -box * 0.4) y += box;
        if (z > box) z -= box * 2; else if (z < -box) z += box * 2;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        const wx = ((x - cam.x) % (box * 2) + box * 3) % (box * 2) - box, wz = ((z - cam.z) % (box * 2) + box * 3) % (box * 2) - box;
        wp[i * 3] = cam.x + wx; wp[i * 3 + 1] = clamp(y + 18, 0.2, 60); wp[i * 3 + 2] = cam.z + wz;
      }
      (geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose: () => { geo.dispose(); mat.dispose(); },
  };
}
