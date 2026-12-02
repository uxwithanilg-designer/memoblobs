// Stickman Cube Hunter's backgrounds — the deep 3D world behind the path. A shader sky (three colour bands, a sun or
// moon with its glow, stars, an aurora on frosty nights, lightning in storms); three layers of blocky land going back
// into the haze, each shaped for the world (rolling hills, jagged snowy peaks, dunes, striped mesas, rock spires,
// floating islands, volcanoes, sea cliffs) with forests and big landmarks on them; flat blocky clouds drifting by; a
// sea, a swamp or a sea of clouds below; trees on the back rows and little things along the path (grass, flowers,
// rocks, mushrooms, torches, fences, bones, crystals); and the weather. The far layers are built in segments as the
// camera travels, each from its own seed, so the skyline never repeats.
import * as THREE from "three";
import { Vox } from "./vox";
import { bit, cloud, landmark, tree, type Model } from "./scenery";
import { rng } from "./stages";
import type { Land } from "./terrain";
import { mix, moodLook, type Mood, type MoodLook, type World } from "./worlds";
import { glowTex, petalTex, puffTex } from "./art/kit";

const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), qq = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eul = new THREE.Euler();

// ------------------------------------------------------------------ sky
const SKY_VS = `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`;
const SKY_FS = `uniform vec3 uTop, uMid, uBot, uSun, uSunCol; uniform float uStars, uT, uAurora, uFlash, uMoon;
varying vec3 vD;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
void main(){
  vec3 d = normalize(vD); float y = d.y;
  vec3 c = y > 0.18 ? mix(uMid, uTop, smoothstep(0.18, 0.85, y)) : mix(uBot, uMid, smoothstep(-0.05, 0.18, y));
  float s = max(0.0, dot(d, normalize(uSun)));
  c += uSunCol * (pow(s, 6.0) * 0.28 + pow(s, 64.0) * 0.6);
  // the disc (a soft square, it's a blocky world)
  vec3 sd = normalize(uSun); vec3 r = normalize(cross(sd, vec3(0.0,1.0,0.0))); vec3 u = cross(r, sd);
  vec2 q = vec2(dot(d, r), dot(d, u)) / max(0.001, dot(d, sd));
  float disc = step(max(abs(q.x), abs(q.y)), uMoon > 0.5 ? 0.05 : 0.07) * step(0.0, dot(d, sd));
  c = mix(c, uSunCol * (uMoon > 0.5 ? 1.05 : 1.35), disc);
  if (uMoon > 0.5) c -= disc * step(0.0, q.x - 0.02) * step(q.y, 0.035) * 0.25;
  if (uStars > 0.0 && y > 0.05) { vec3 g = floor(d * 220.0); float st = step(0.9975, h(g)); c += vec3(st) * uStars * smoothstep(0.05, 0.4, y) * (0.6 + 0.4 * sin(uT * 2.0 + h(g + 1.0) * 30.0)); }
  if (uAurora > 0.0 && y > 0.12) { float a = sin(d.x * 9.0 + uT * 0.3 + sin(d.z * 5.0 + uT * 0.2) * 2.0) * 0.5 + 0.5; float band = smoothstep(0.15, 0.35, y) * smoothstep(0.75, 0.45, y);
    c += mix(vec3(0.1, 1.0, 0.6), vec3(0.6, 0.3, 1.0), a) * pow(a, 3.0) * band * uAurora * 0.55; }
  c += uFlash * vec3(0.8, 0.85, 1.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ land layers
interface LayerDef { z0: number; z1: number; cell: number; segW: number; base: number; amp: number; color: number }
const LAYERS: LayerDef[] = [
  { z0: -26, z1: -8, cell: 2, segW: 64, base: -5, amp: 1, color: 0 },
  { z0: -72, z1: -38, cell: 4, segW: 128, base: -4, amp: 2.2, color: 1 },
  { z0: -170, z1: -100, cell: 8, segW: 256, base: -6, amp: 4.2, color: 2 },
];
function landShape(style: World["land"], x: number, z: number, R: number): number {
  const s1 = Math.sin(x * 0.11 + R) * 0.5 + 0.5, s2 = Math.sin(x * 0.043 + z * 0.3 + R * 2) * 0.5 + 0.5, s3 = Math.sin(x * 0.27 + z * 0.9 + R * 3) * 0.5 + 0.5;
  switch (style) {
    case "hills": return 1 + s1 * 3 + s2 * 3 + s3 * 0.8;
    case "peaks": { const p = 1 - Math.abs(((x * 0.07 + R) % 2 + 2) % 2 - 1); return 1 + Math.pow(p, 1.6) * 11 * (0.6 + s2 * 0.6) + s3; }
    case "dunes": return 1 + Math.pow(s1, 2) * 3 + s2 * 2;
    case "mesas": return s2 > 0.55 ? 7 + s3 * 1.5 : s2 > 0.4 ? 3 : 1 + s3;
    case "spires": {
      // low rolling rock with tall separate pillars here and there
      const hx = Math.floor(x / 3), hz = Math.floor(z / 3), hsh = Math.abs(Math.sin(hx * 12.9898 + hz * 78.233 + R) * 43758.5453) % 1;
      const inPillar = ((x % 3) + 3) % 3 < 2 && ((z % 3) + 3) % 3 < 2;
      return 1 + s1 * 1.8 + (hsh > 0.82 && inPillar ? 5 + hsh * 14 * (0.6 + s2 * 0.6) : 0);
    }
    case "isles": return 0;
    case "volcano": { const p = 1 - Math.abs(((x * 0.05 + R) % 2 + 2) % 2 - 1); return 1 + Math.pow(p, 1.3) * 10 + s3 * 0.8; }
    case "cliffs": return s2 > 0.45 ? 6 + s1 * 3 : 1 + s3;
  }
}

class Layers {
  readonly group = new THREE.Group();
  private segs = new Map<string, THREE.Group>();
  private solidMat: THREE.MeshLambertMaterial; private glowMat: THREE.MeshBasicMaterial;
  private lmCache = new Map<string, Model>();
  /** mid-layer tree placements: model index, x, y, z, scale, yaw */
  treeSpots = new Map<string, number[]>();
  constructor(private w: World, private seed: number, private colors: [string, string, string]) {
    this.solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  }
  update(camX: number): boolean {
    let changed = false;
    LAYERS.forEach((L, li) => {
      const k0 = Math.floor((camX - L.segW * 1.2) / L.segW), k1 = Math.floor((camX + L.segW * 1.2) / L.segW);
      for (const [key, g] of this.segs) {
        const [lj, kk] = key.split(":").map(Number);
        if (lj === li && (kk < k0 - 1 || kk > k1 + 1)) { g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.own) (o as THREE.Mesh).geometry.dispose(); }); g.removeFromParent(); this.segs.delete(key); this.treeSpots.delete(key); changed = true; }
      }
      for (let k = k0; k <= k1; k++) { const key = `${li}:${k}`; if (!this.segs.has(key)) { this.build(li, k); changed = true; } }
    });
    return changed;
  }
  private build(li: number, k: number) {
    const L = LAYERS[li], R = rng(this.seed * 31 + k * 977 + li * 7), rs = R() * 100;
    const g = new THREE.Group(); g.position.x = k * L.segW;
    const v = new Vox(), gl = new Vox();
    const cols = L.segW / L.cell, rows = Math.round((L.z1 - L.z0) / L.cell);
    const style = this.w.land, col = this.colors[L.color];
    const top = li === 0 ? mix(this.w.top, col, 0.35) : col, side = mix(col, "#000000", 0.25);
    if (style === "isles") {
      // floating islands: a grassy top on an upside-down stepped cone
      const n = li === 0 ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const cx = (i + 0.2 + R() * 0.6) / n * L.segW, cz = L.z0 + (0.2 + R() * 0.6) * (L.z1 - L.z0), y = L.base + 4 + R() * 10 * L.amp, r = (2 + R() * 3) * L.cell;
        for (let s = 0; s < 4; s++) { const rr = r * (1 - s * 0.22); v.box(cx - rr, y - s * L.cell * 0.8 - L.cell * 0.8, cz - rr * 0.7, cx + rr, y - s * L.cell * 0.8, cz + rr * 0.7, s === 0 ? top : mix(this.w.dirt, "#ffffff", 0.15 * li), { top: s === 0 ? top : undefined, ao: 0.25 }); }
      }
    } else {
      const H = (i: number, j: number) => {
        const x = k * L.segW + i * L.cell, z = L.z0 + j * L.cell;
        const back = 1 + (1 - j / rows) * 0.6;
        return Math.max(0, Math.round(landShape(style, x / L.cell, z / L.cell, rs * 0 + this.seed % 97) * back * (li === 0 ? 0.45 : 1)));
      };
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const hh = H(i, j); if (hh <= 0) continue;
        const x0 = i * L.cell, z0 = L.z0 + j * L.cell, yb = L.base * L.cell * 0.5, yt = yb + hh * L.cell * (li === 0 ? 0.5 : 0.65);
        let skip = "ny";
        if (H(i + 1, j) >= hh && i + 1 < cols) skip += " px"; if (H(i - 1, j) >= hh && i > 0) skip += " nx"; if (j + 1 < rows && H(i, j + 1) >= hh) skip += " pz"; skip += " nz";
        const snow = (style === "peaks" && hh > 7) || this.w.id === "frost";
        const strata = style === "mesas" || style === "cliffs";
        const sc = strata ? mix(side, "#ffffff", ((hh + i) % 3) * 0.06) : side;
        v.box(x0, yb, z0, x0 + L.cell, yt, z0 + L.cell, sc, { top: snow ? "#f4f9ff" : top, skip, ao: 0.3 });
        if (style === "volcano" && hh > 9 && (i + j) % 3 === 0) gl.box(x0 + L.cell * 0.3, yt, z0 + L.cell * 0.3, x0 + L.cell * 0.7, yt + 0.2, z0 + L.cell * 0.7, "#ff6a12");
      }
    }
    const mesh = new THREE.Mesh(v.geometry(), this.solidMat); mesh.userData.own = true; mesh.matrixAutoUpdate = true; g.add(mesh);
    if (!gl.empty) { const gm = new THREE.Mesh(gl.geometry(), this.glowMat); gm.userData.own = true; g.add(gm); }
    // a landmark now and then
    if (li < 2 && R() < (li === 0 ? 0.5 : 0.7)) {
      const lk = this.w.landmarks[Math.floor(R() * this.w.landmarks.length)];
      const key = lk; let md = this.lmCache.get(key);
      if (!md) { md = landmark(lk, this.w); this.lmCache.set(key, md); }
      const lx = (0.2 + R() * 0.6) * L.segW, lz = li === 0 ? -20 : -55, sc = li === 0 ? 0.9 : 1.6;
      const ly = this.surface(li, k, lx, lz);
      const sm = new THREE.Mesh(md.solid, this.solidMat); sm.position.set(lx, ly, lz); sm.scale.setScalar(sc); sm.rotation.y = (R() - 0.5) * 0.5; g.add(sm);
      if (md.glow) { const gm = new THREE.Mesh(md.glow, this.glowMat); gm.position.copy(sm.position); gm.scale.copy(sm.scale); gm.rotation.copy(sm.rotation); g.add(gm); }
      if (lk === "airship") { sm.position.y += 14; sm.userData.float = true; }
    }
    // trees on the mid layer
    if (li === 0 && this.w.land !== "isles") {
      const spots: number[] = [];
      const n = 10 + Math.floor(R() * 10);
      for (let i = 0; i < n; i++) { const tx = R() * L.segW, tz = L.z0 + 2 + R() * (L.z1 - L.z0 - 4); spots.push(Math.floor(R() * 3), k * L.segW + tx, this.surface(0, k, tx, tz), tz, 1.2 + R() * 0.7, R() * 6.28); }
      this.treeSpots.set(`${li}:${k}`, spots);
    }
    this.group.add(g); this.segs.set(`${li}:${k}`, g);
  }
  /** the top of a layer at (x local to the segment, z) */
  surface(li: number, k: number, x: number, z: number) {
    const L = LAYERS[li];
    if (this.w.land === "isles") return L.base * L.cell * 0.5 + 6;
    const i = Math.floor(x / L.cell), j = Math.floor((z - L.z0) / L.cell), rows = Math.round((L.z1 - L.z0) / L.cell);
    const back = 1 + (1 - j / rows) * 0.6, xx = k * L.segW + i * L.cell, zz = L.z0 + j * L.cell;
    const hh = Math.max(0, Math.round(landShape(this.w.land, xx / L.cell, zz / L.cell, this.seed % 97) * back * (li === 0 ? 0.45 : 1)));
    return L.base * L.cell * 0.5 + hh * L.cell * (li === 0 ? 0.5 : 0.65);
  }
  tick(t: number) { for (const g of this.segs.values()) for (const o of g.children) if (o.userData.float) o.position.y += Math.sin(t * 0.6 + g.position.x) * 0.004; }
  dispose() {
    for (const g of this.segs.values()) g.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.own) (o as THREE.Mesh).geometry.dispose(); });
    for (const m of this.lmCache.values()) { m.solid.dispose(); m.glow?.dispose(); }
    this.solidMat.dispose(); this.glowMat.dispose(); this.group.removeFromParent();
  }
}

// ------------------------------------------------------------------ instanced model sets (trees, bits, clouds)
class ModelSet {
  readonly solid: THREE.InstancedMesh; readonly glow: THREE.InstancedMesh | null; n = 0;
  constructor(md: Model, cap: number, solidMat: THREE.Material, glowMat: THREE.Material, parent: THREE.Object3D, cast = false) {
    this.solid = new THREE.InstancedMesh(md.solid, solidMat, cap); this.solid.frustumCulled = false; this.solid.castShadow = cast; this.solid.count = 0; this.solid.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.solid);
    this.glow = md.glow ? new THREE.InstancedMesh(md.glow, glowMat, cap) : null;
    if (this.glow) { this.glow.frustumCulled = false; this.glow.count = 0; this.glow.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(this.glow); }
  }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, s: number, yaw: number, sy = s) {
    if (this.n >= this.solid.instanceMatrix.count) return;
    qq.setFromAxisAngle(v3.set(0, 1, 0), yaw); m4.compose(v3.set(x, y, z), qq, s3.set(s, sy, s));
    this.solid.setMatrixAt(this.n, m4); this.glow?.setMatrixAt(this.n, m4); this.n++;
  }
  end() { this.solid.count = this.n; this.solid.instanceMatrix.needsUpdate = true; if (this.glow) { this.glow.count = this.n; this.glow.instanceMatrix.needsUpdate = true; } }
  dispose() { this.solid.geometry.dispose(); this.solid.dispose(); this.solid.removeFromParent(); if (this.glow) { this.glow.geometry.dispose(); this.glow.dispose(); this.glow.removeFromParent(); } }
}

// ------------------------------------------------------------------ weather
class Weather {
  readonly points: THREE.Points; private pos: Float32Array; private vel: Float32Array; private n: number; private kind: string;
  constructor(kind: string, n: number, parent: THREE.Object3D) {
    this.kind = kind; this.n = n;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
    const col = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n);
    const c = new THREE.Color(kind === "snow" ? "#ffffff" : kind === "rain" ? "#a8c8ff" : kind === "embers" ? "#ff8a2a" : kind === "spores" ? "#7affd8" : kind === "fireflies" ? "#e8ff7a" : kind === "petals" ? "#ffb0d0" : kind === "leaves" ? "#8ad050" : kind === "sand" ? "#f0d090" : "#a8a0b0");
    for (let i = 0; i < n; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * 70; this.pos[i * 3 + 1] = Math.random() * 30 - 6; this.pos[i * 3 + 2] = -22 + Math.random() * 28;
      const s = kind === "rain" ? 1 : kind === "embers" || kind === "fireflies" || kind === "spores" ? 0.5 + Math.random() * 0.6 : 0.6 + Math.random() * 0.8;
      size[i] = (kind === "rain" ? 0.07 : kind === "snow" ? 0.16 : kind === "petals" || kind === "leaves" ? 0.3 : kind === "sand" ? 0.1 : 0.2) * s;
      alpha[i] = kind === "rain" ? 0.5 : 0.85;
      const cc = kind === "leaves" && Math.random() < 0.4 ? new THREE.Color("#e8a83a") : c;
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
      this.vel[i * 3] = kind === "sand" ? 6 + Math.random() * 4 : kind === "rain" ? -1.5 : (Math.random() - 0.5) * 1.2;
      this.vel[i * 3 + 1] = kind === "rain" ? -22 - Math.random() * 6 : kind === "snow" ? -1.2 - Math.random() : kind === "embers" ? 1.4 + Math.random() * 1.6 : kind === "spores" || kind === "fireflies" ? (Math.random() - 0.5) * 0.4 : kind === "sand" ? (Math.random() - 0.5) * 0.6 : -0.9 - Math.random() * 0.8;
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("size", new THREE.BufferAttribute(size, 1)); g.setAttribute("alpha", new THREE.BufferAttribute(alpha, 1));
    const glowy = kind === "embers" || kind === "fireflies" || kind === "spores";
    const tex = kind === "petals" || kind === "leaves" ? petalTex() : glowy ? glowTex() : puffTex();
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 1 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: glowy ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale; uniform float uT;
        void main(){ vC = color; vA = alpha * ${kind === "fireflies" ? "(0.5 + 0.5 * sin(uT * 3.0 + position.x * 1.7 + position.z))" : "1.0"}; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * ${kind === "rain" ? "1.0" : "t.rgb"}, t.a * vA); if (gl_FragColor.a < 0.02) discard; }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 6; parent.add(this.points);
  }
  update(dt: number, cx: number, cy: number, t: number, scale: number) {
    const P = this.pos, V = this.vel, k = this.kind;
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      P[o] += V[o] * dt + (k === "leaves" || k === "petals" || k === "snow" ? Math.sin(t * 1.3 + i) * 0.6 * dt : 0);
      P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
      if (P[o] < cx - 36) P[o] += 72; else if (P[o] > cx + 36) P[o] -= 72;
      if (P[o + 1] < cy - 8) P[o + 1] += 34; else if (P[o + 1] > cy + 26) P[o + 1] -= 34;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    const u = (this.points.material as THREE.ShaderMaterial).uniforms; u.uT.value = t; u.scale.value = scale;
  }
  dispose() { this.points.geometry.dispose(); const m = this.points.material as THREE.ShaderMaterial; m.uniforms.map.value.dispose(); m.dispose(); this.points.removeFromParent(); }
}

// ------------------------------------------------------------------ the whole backdrop
export class Backdrop {
  readonly group = new THREE.Group();
  readonly sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private layers: Layers;
  private sea: THREE.Mesh | null = null;
  private trees: ModelSet[] = []; private midTrees: ModelSet[] = []; private bits: ModelSet[] = []; private clouds: ModelSet[] = [];
  private weather: Weather | null = null; private rain: Weather | null = null;
  private solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.92, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.25 });
  private lastCol = -9999; private flashK = 0; private cloudX: Float32Array; private cloudY: Float32Array; private cloudZ: Float32Array; private cloudS: Float32Array;
  readonly look: MoodLook;
  constructor(readonly w: World, mood: Mood, seed: number, private land: Land, quality: number, readonly sun: THREE.Vector3) {
    this.look = moodLook(w, mood);
    const L = this.look;
    this.skyU = {
      uTop: { value: new THREE.Color(L.sky[0]) }, uMid: { value: new THREE.Color(L.sky[1]) }, uBot: { value: new THREE.Color(L.sky[2]) },
      uSun: { value: sun.clone() }, uSunCol: { value: new THREE.Color(L.sun) }, uStars: { value: L.stars ? 1 : 0 }, uT: { value: 0 },
      uAurora: { value: w.id === "frost" && L.stars ? 1 : w.id === "citadel" ? 0.6 : 0 }, uFlash: { value: 0 }, uMoon: { value: mood === "night" || w.id === "bayou" ? 1 : 0 },
    };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.group.add(this.sky);
    const landCols: [string, string, string] = [mix(w.landColors[0], L.fog, 0.15), mix(w.landColors[1], L.fog, 0.35), mix(w.landColors[2], L.fog, 0.55)];
    this.layers = new Layers(w, seed, landCols); this.group.add(this.layers.group);
    // the sea / swamp / cloud sea
    if (w.id === "coast" || w.id === "bayou" || w.id === "blossom" || w.id === "sky" || w.id === "frost" || w.id === "cinder") {
      const col = w.id === "sky" ? "#ffffff" : w.id === "cinder" ? "#ff5a12" : w.id === "frost" ? "#cfe8f6" : w.liquidColor;
      const sm = new THREE.ShaderMaterial({
        uniforms: { uC: { value: new THREE.Color(col) }, uFog: { value: new THREE.Color(L.fog) }, uT: { value: 0 }, uCloud: { value: w.id === "sky" ? 1 : 0 }, uGlow: { value: w.id === "cinder" ? 1 : 0 } },
        vertexShader: "varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0); }",
        fragmentShader: `uniform vec3 uC, uFog; uniform float uT, uCloud, uGlow; varying vec3 vP;
          void main(){ float d = clamp((-vP.z - 10.0) / 260.0, 0.0, 1.0);
            float w = sin(vP.x * 0.35 + uT * 0.8 + sin(vP.z * 0.2) * 2.0) * sin(vP.z * 0.5 - uT * 0.6) * 0.5 + 0.5;
            float spark = step(0.985, fract(sin(dot(floor(vP.xz * 1.5), vec2(12.9, 78.2))) * 43758.5 + uT * 0.05)) * (1.0 - d) * (1.0 - uCloud);
            vec3 c = uC * (0.78 + w * 0.28) + spark * 0.6;
            if (uCloud > 0.5) c = mix(vec3(0.86, 0.9, 1.0), vec3(1.0), w);
            c += uGlow * uC * w * 0.5;
            gl_FragColor = vec4(mix(c, uFog, d * 0.85), 1.0); }`,
        depthWrite: true,
      });
      const plane = new THREE.PlaneGeometry(900, 420, 1, 1); plane.rotateX(-Math.PI / 2); plane.translate(0, 0, -215);
      this.sea = new THREE.Mesh(plane, sm); this.sea.position.y = w.id === "sky" ? -16 : w.id === "frost" ? -4.5 : -3.4; this.sea.renderOrder = -2; this.group.add(this.sea);
    }
    // trees: three variants of each kind for the back rows, three for the mid layer
    const kinds = w.trees;
    for (let i = 0; i < 3; i++) {
      const md = tree(kinds[i % kinds.length], i + 1, w);
      this.trees.push(new ModelSet(md, 48, this.solidMat, this.glowMat, this.group, quality >= 2));
      const md2 = tree(kinds[(i + 1) % kinds.length], i + 11, w);
      this.midTrees.push(new ModelSet(md2, 90, this.solidMat, this.glowMat, this.group));
    }
    for (let k = 0; k < 8; k++) this.bits.push(new ModelSet(bit(k, w, k + 3), 64, this.solidMat, this.glowMat, this.group));
    // clouds
    if (w.clouds || w.id === "sky") {
      const cc = mix("#ffffff", L.fog, 0.25);
      for (let i = 0; i < 3; i++) this.clouds.push(new ModelSet(cloud(i + 1, cc), 16, this.cloudMat, this.glowMat, this.group));
    }
    const nc = 30; this.cloudX = new Float32Array(nc); this.cloudY = new Float32Array(nc); this.cloudZ = new Float32Array(nc); this.cloudS = new Float32Array(nc);
    for (let i = 0; i < nc; i++) { this.cloudX[i] = (Math.random() - 0.5) * 400; this.cloudZ[i] = -30 - Math.random() * 170; this.cloudY[i] = 16 + Math.random() * 22 + (-this.cloudZ[i]) * 0.1; this.cloudS[i] = 0.8 + Math.random() * 1.8; }
    // weather
    const n = quality >= 2 ? 520 : quality === 1 ? 320 : 180;
    if (w.weather !== "none") this.weather = new Weather(w.weather, n, this.group);
    if (L.rain) this.rain = new Weather("rain", Math.round(n * 1.2), this.group);
  }
  flash(k = 1) { this.flashK = Math.max(this.flashK, k); }
  update(dt: number, t: number, camX: number, camY: number, cam: THREE.PerspectiveCamera, pxScale: number) {
    this.sky.position.set(cam.position.x, cam.position.y, cam.position.z);
    this.skyU.uT.value = t;
    if (this.flashK > 0) this.flashK = Math.max(0, this.flashK - dt * 3.5);
    if (this.rain && Math.random() < dt * 0.06) this.flashK = 1;
    this.skyU.uFlash.value = this.flashK * 0.6;
    if (this.sea) { this.sea.position.x = camX; ((this.sea.material as THREE.ShaderMaterial).uniforms.uT.value = t); }
    const changed = this.layers.update(camX);
    this.layers.tick(t);
    if (changed) this.placeMidTrees();
    const col = Math.floor(camX);
    if (col !== this.lastCol) { this.lastCol = col; this.placeNear(col); }
    // clouds drift and wrap
    if (this.clouds.length) {
      for (const s of this.clouds) s.begin();
      for (let i = 0; i < this.cloudX.length; i++) {
        this.cloudX[i] += dt * 0.6 * (1 + (i % 3) * 0.3);
        let x = this.cloudX[i]; const span = 400; x = camX + ((((x - camX) % span) + span * 1.5) % span) - span / 2;
        const s = this.cloudS[i] * (1 + -this.cloudZ[i] / 120);
        this.clouds[i % this.clouds.length].add(x, this.cloudY[i] + (this.w.id === "sky" && i % 4 === 0 ? -30 : 0), this.cloudZ[i], s, 0, s * 0.8);
      }
      for (const s of this.clouds) s.end();
    }
    this.weather?.update(dt, camX, camY, t, pxScale);
    this.rain?.update(dt, camX, camY, t, pxScale);
  }
  private placeMidTrees() {
    for (const s of this.midTrees) s.begin();
    for (const spots of this.layers.treeSpots.values()) for (let i = 0; i < spots.length; i += 6) this.midTrees[spots[i]].add(spots[i + 1], spots[i + 2], spots[i + 3], spots[i + 4], spots[i + 5]);
    for (const s of this.midTrees) s.end();
  }
  /** trees on the back rows and bits along the path around the camera */
  private placeNear(col: number) {
    const L = this.land;
    for (const s of this.trees) s.begin(); for (const s of this.bits) s.begin();
    const w = this.w, night = this.look.stars || w.id === "mines" || w.id === "citadel";
    for (let i = col - 34; i <= col + 34; i++) {
      if (i < 0 || i >= L.len) continue;
      const d = L.deco[i];
      // back-row trees
      if (d % 5 === 0) { const z = -4 - (d >> 2) % 3; this.trees[(d >> 3) % 3].add(i + 0.5, L.backH(i, z), z, 0.7 + ((d >> 5) % 4) * 0.1, (d % 7) * 0.4); }
      if (L.liquidAt(i) > -90) continue;
      const g = L.ground(i);
      // the path's rear row and the front lip get little things; the middle row stays clear to run on
      const k = d % 13;
      const zf = (d >> 4) % 2 ? -1.15 : 1.35, yf = zf > 0 ? L.frontH(i) : g;
      if (k < 4) this.bits[0].add(i + 0.3 + (d % 5) * 0.1, yf, zf, 1, d);
      else if (k < 6 && w.id !== "cinder" && w.id !== "citadel" && w.id !== "mines") this.bits[1].add(i + 0.5, yf, zf, 1, d);
      else if (k === 6) this.bits[2].add(i + 0.5, yf, zf, 0.8 + (d % 3) * 0.2, d);
      else if (k === 7 && (w.id === "glowcap" || w.id === "bayou" || w.id === "jungle" || w.id === "meadow")) this.bits[3].add(i + 0.5, yf, zf, 1, d);
      else if (k === 8 && (night || d % 3 === 0)) this.bits[4].add(i + 0.5, L.backH(i, -2), -2, 1, 0);
      else if (k === 9 && (w.id === "meadow" || w.id === "coast" || w.id === "sky" || w.id === "frost")) this.bits[5].add(i + 0.5, L.backH(i, -2), -2, 1, 0);
      else if (k === 10 && (w.id === "dunes" || w.id === "citadel" || w.id === "bayou" || w.id === "cinder")) this.bits[6].add(i + 0.5, yf, zf, 1, d);
      else if (k === 11 && (w.id === "mines" || w.id === "glowcap" || w.id === "citadel" || w.id === "frost")) this.bits[7].add(i + 0.5, L.backH(i, -2), -2, 1, d);
    }
    for (const s of this.trees) s.end(); for (const s of this.bits) s.end();
  }
  dispose() {
    this.sky.geometry.dispose(); (this.sky.material as THREE.Material).dispose();
    this.layers.dispose();
    if (this.sea) { this.sea.geometry.dispose(); (this.sea.material as THREE.Material).dispose(); }
    for (const s of [...this.trees, ...this.midTrees, ...this.bits, ...this.clouds]) s.dispose();
    this.weather?.dispose(); this.rain?.dispose();
    this.solidMat.dispose(); this.glowMat.dispose(); this.cloudMat.dispose();
    this.group.removeFromParent();
  }
}
void q0; void eul;
