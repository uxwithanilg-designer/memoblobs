// Skydart — the land a stage flies through, built once per stage from its course: the sky dome (a gradient with the
// sun's glow, stars at night), the terrain along the flight path in the world's style — an open valley of rolling hills,
// a deep canyon with banded rock walls, an ice or crystal cave with a ceiling, a channel of sea between cliffs, a canyon
// of city walls — low-poly and flat shaded with a paper grain over it, cut into chunks so the camera only draws what's
// near; water where the world has it; far mountains on the horizon; props along the rims (trees, palms, windmills,
// houses, mesas, crystals, towers, kites in the sky...), drifting clouds and the world's weather around the camera.
import * as THREE from "three";
import type { Quality } from "@/lib/perf";
import { cloudTex, glowTex, grainTex, puffTex } from "./art";
import { Rng, clamp, hash, lerp, mix, shade } from "./core";
import { DS, type Course } from "./course";
import { propGeo } from "./models";
import type { Prop, Weather, World } from "./worlds";

// ---------------------------------------------------------------- the path frame (also before the start and past the end)
export interface Frame { x: number; y: number; z: number; yaw: number; W: number; F: number; C: number }
export function frameAt(c: Course, s: number, o: Frame): Frame {
  const max = (c.n - 1) * DS;
  if (s < 0) {
    o.yaw = c.yaw[0]; o.x = c.x[0] + Math.sin(o.yaw) * s; o.z = c.z[0] + Math.cos(o.yaw) * s; o.y = c.y[0] - s * 0.04;
    o.W = c.W[0]; o.F = c.F[0]; o.C = c.C[0]; return o;
  }
  if (s > max) {
    const i = c.n - 1, e = s - max;
    o.yaw = c.yaw[i]; o.x = c.x[i] + Math.sin(o.yaw) * e; o.z = c.z[i] + Math.cos(o.yaw) * e; o.y = c.y[i] - e * 0.03;
    o.W = c.W[i]; o.F = c.F[i]; o.C = c.C[i]; return o;
  }
  const f = s / DS, i = Math.min(c.n - 2, Math.floor(f)), t = f - i;
  o.x = c.x[i] + (c.x[i + 1] - c.x[i]) * t; o.y = c.y[i] + (c.y[i + 1] - c.y[i]) * t; o.z = c.z[i] + (c.z[i + 1] - c.z[i]) * t;
  o.yaw = c.yaw[i] + (c.yaw[i + 1] - c.yaw[i]) * t;
  o.W = c.W[i] + (c.W[i + 1] - c.W[i]) * t; o.F = c.F[i] + (c.F[i + 1] - c.F[i]) * t; o.C = c.C[i] + (c.C[i + 1] - c.C[i]) * t;
  return o;
}
/** the world position of (s, u, h) */
export function worldAt(c: Course, s: number, u: number, h: number, out: THREE.Vector3, f: Frame = _f): THREE.Vector3 {
  frameAt(c, s, f);
  return out.set(f.x - Math.cos(f.yaw) * u, f.y + h, f.z + Math.sin(f.yaw) * u);
}
const _f: Frame = { x: 0, y: 0, z: 0, yaw: 0, W: 0, F: 0, C: 0 };

// ---------------------------------------------------------------- the sky
const SKY_VS = /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = /* glsl */ `
uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 fogCol; uniform float stars; uniform float flash; uniform float time; uniform float aurora;
varying vec3 vDir;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 c = y > 0.0 ? mix(mid, top, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(mid, hor, clamp(-y * 3.0, 0.0, 1.0));
  c = mix(c, fogCol, exp(-abs(y) * 8.0) * 0.6);
  float sd = max(dot(d, sunDir), 0.0);
  c += sunCol * (pow(sd, 900.0) * 2.2 + pow(sd, 40.0) * 0.3 + pow(sd, 6.0) * 0.1);
  if (stars > 0.0 && y > -0.05) {
    vec3 g = floor(d * 260.0);
    float s = h3(g);
    float tw = 0.6 + 0.4 * sin(time * 2.0 + s * 40.0);
    c += vec3(step(0.9965, s) * stars * tw * (0.5 + 0.5 * h3(g + 3.1)));
  }
  if (aurora > 0.0 && y > 0.05) {
    float w = sin(d.x * 6.0 + time * 0.3) * 0.5 + sin(d.z * 9.0 - time * 0.2) * 0.5;
    float band = exp(-pow((y - 0.35 - w * 0.08) * 9.0, 2.0));
    c += mix(vec3(0.2, 1.0, 0.6), vec3(0.6, 0.3, 1.0), clamp(d.x * 0.5 + 0.5, 0.0, 1.0)) * band * aurora * 0.55;
  }
  c += vec3(0.75, 0.8, 1.0) * flash;
  gl_FragColor = vec4(c, 1.0);
}`;
export interface Sky { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; sunDir: THREE.Vector3 }
export function buildSky(W: World): Sky {
  const lum = (c: string) => { const v = new THREE.Color(c); return v.r * 0.3 + v.g * 0.59 + v.b * 0.11; };
  const r = new Rng(hash(W.name.length, W.sky[0].charCodeAt(2)));
  const a = r.range(-0.7, 0.7);
  const elev = W.light === "sunset" ? 0.08 : W.light === "dawn" ? 0.14 : W.light === "night" ? 0.35 : 0.42;
  const sunDir = new THREE.Vector3(Math.sin(a), elev, Math.cos(a)).normalize();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(W.sky[0]) }, mid: { value: new THREE.Color(W.sky[1]) }, hor: { value: new THREE.Color(W.sky[2]) }, sunDir: { value: sunDir.clone() },
      sunCol: { value: new THREE.Color(W.sun).multiplyScalar(W.light === "night" ? 0.5 : 1) }, fogCol: { value: new THREE.Color(W.fog) },
      stars: { value: lum(W.sky[0]) < 0.12 ? 1 : 0 }, flash: { value: 0 }, time: { value: 0 }, aurora: { value: W.name.includes("Aurora") ? 1 : 0 },
    },
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, mat, sunDir };
}

// ---------------------------------------------------------------- noise
function vnoise(x: number, seed: number) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); const h = (k: number) => (hash(k, seed) & 0xffff) / 0xffff; return lerp(h(i), h(i + 1), u); }
function fbm(x: number, seed: number) { return vnoise(x, seed) * 0.6 + vnoise(x * 2.3, seed + 7) * 0.3 + vnoise(x * 5.1, seed + 13) * 0.1; }

// ---------------------------------------------------------------- the land
type Band = "floor" | "w0" | "w1" | "w2" | "rim" | "far" | "ceil" | "bed";
interface PP { u: number; h: number; b: Band }
/** the cross-section of the land (left → right) at a point: W/F/C from the path, n0..n2 slow noise */
function profile(W: World, w: number, F: number, C: number, n0: number, n1: number, n2: number): PP[] {
  const L: PP[] = [];
  switch (W.terrain) {
    case "valley":
      L.push({ u: w + 220, h: 70 + n2 * 50, b: "far" }, { u: w + 90, h: 36 + n1 * 26, b: "rim" }, { u: w + 34, h: 15 + n0 * 10, b: "w2" }, { u: w + 12, h: 4 + n1 * 3, b: "w1" }, { u: w + 2, h: -F + 2.2, b: "w0" });
      break;
    case "canyon":
      L.push({ u: w + 240, h: 74 + n2 * 40, b: "far" }, { u: w + 70, h: 50 + n1 * 12, b: "rim" }, { u: w + 9, h: 44 + n0 * 8, b: "rim" }, { u: w + 4.5, h: 30 + n1 * 6, b: "w2" }, { u: w + 2.6, h: 14 + n2 * 4, b: "w1" }, { u: w + 1.6, h: 1, b: "w1" }, { u: w + 0.9, h: -F + 2, b: "w0" });
      break;
    case "cave":
      L.push({ u: 0, h: C + 2 + n0, b: "ceil" }, { u: w * 0.6, h: C + 0.8 + n1 * 0.8, b: "ceil" }, { u: w + 1.2, h: C - 2.5, b: "w2" }, { u: w + 1.8, h: (C - F) / 2, b: "w1" }, { u: w + 0.9, h: -F + 2, b: "w0" });
      break;
    case "sea":
      L.push({ u: w + 260, h: 4 + n2 * 20, b: "far" }, { u: w + 70, h: 16 + n1 * 10, b: "rim" }, { u: w + 9, h: 12 + n0 * 5, b: "rim" }, { u: w + 3.5, h: 7 + n1 * 3, b: "w2" }, { u: w + 1.6, h: -1, b: "w1" }, { u: w + 1, h: -F - 2, b: "w0" });
      break;
    case "city":
      L.push({ u: w + 200, h: 46 + n2 * 30, b: "far" }, { u: w + 18, h: 26 + n1 * 12, b: "rim" }, { u: w + 1.2, h: 24 + n0 * 10, b: "w2" }, { u: w + 1, h: 8, b: "w1" }, { u: w + 0.8, h: -F + 1.5, b: "w0" });
      break;
  }
  const out: PP[] = L.map((p) => ({ u: -p.u, h: p.h, b: p.b }));
  if (W.terrain === "cave") {
    // a closed tube: left wall → floor → right wall → ceiling back to the top centre
    const fl: PP[] = [{ u: -(w - 2), h: -F, b: "floor" }, { u: 0, h: -F - 0.4, b: "floor" }, { u: w - 2, h: -F, b: "floor" }];
    const right = [...L].reverse().map((p) => ({ u: p.u, h: p.h, b: p.b }));
    return [...out, ...fl, ...right];
  }
  const fl: PP[] = W.terrain === "sea" ? [{ u: -w, h: -F - 4, b: "bed" }, { u: w, h: -F - 4, b: "bed" }] : [{ u: -(w - 3), h: -F, b: "floor" }, { u: -(w * 0.35), h: -F - 0.3, b: "floor" }, { u: w * 0.35, h: -F - 0.3, b: "floor" }, { u: w - 3, h: -F, b: "floor" }];
  return [...out, ...fl, ...[...L].reverse()];
}

export interface Land { group: THREE.Group; tick: (t: number, cam: THREE.Vector3) => void; dispose: () => void; flash: (k: number) => void; sky: Sky }
export function buildLand(c: Course, W: World, P: World, q: Quality, seed: number): Land {
  // W: the world's land (obstacles, walls, props); P: the world of the sky and light (the same, except in remixes)
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const ticks: ((t: number, cam: THREE.Vector3) => void)[] = [];
  const low = q === "low";
  const r = new Rng(seed);
  const grain = grainTex();
  const landMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: grain, side: THREE.DoubleSide });
  disposables.push(landMat);
  const COL: Record<Band, THREE.Color> = {
    floor: new THREE.Color(W.floor[0]), w0: new THREE.Color(W.rock[0]), w1: new THREE.Color(W.rock[1]), w2: new THREE.Color(W.rock[2]), rim: new THREE.Color(W.rim),
    far: new THREE.Color(mix(W.rim, P.fog, 0.45)), ceil: new THREE.Color(shade(W.rock[0], -0.35)), bed: new THREE.Color(shade(W.floor[1], -0.3)),
  };
  const floor2 = new THREE.Color(W.floor[1]);
  const step = low ? 8 : 6;
  const s0 = -120, s1 = c.len + 300;
  const nSec = Math.ceil((s1 - s0) / step) + 1;
  const fr: Frame = { x: 0, y: 0, z: 0, yaw: 0, W: 0, F: 0, C: 0 };
  // the sections, in world space
  const secs: { p: Float32Array; b: Band[] }[] = [];
  let prof0: PP[] | null = null;
  for (let i = 0; i < nSec; i++) {
    const s = s0 + i * step;
    frameAt(c, s, fr);
    const n0 = fbm(s / 90, seed), n1 = fbm(s / 160, seed + 3), n2 = fbm(s / 260, seed + 9);
    const pr = profile(W, fr.W, fr.F, fr.C, n0, n1, n2);
    if (!prof0) prof0 = pr;
    const p = new Float32Array(pr.length * 3);
    const cx = -Math.cos(fr.yaw), cz = Math.sin(fr.yaw);
    for (let j = 0; j < pr.length; j++) {
      const pp = pr[j];
      // a little low-poly jitter (not on the floor's middle)
      const jit = pp.b === "floor" || pp.b === "bed" ? 0.3 : pp.b === "far" ? 8 : 1.1;
      const ju = (hash(i, j, seed) % 1000) / 1000 - 0.5, jh = (hash(i, j + 77, seed) % 1000) / 1000 - 0.5;
      const u = pp.u + ju * jit * (Math.abs(pp.u) > fr.W + 1 ? 1 : 0.2), h = pp.h + jh * jit;
      p[j * 3] = fr.x + cx * u; p[j * 3 + 1] = fr.y + h; p[j * 3 + 2] = fr.z + cz * u;
    }
    secs.push({ p, b: pr.map((x) => x.b) });
  }
  // chunks of triangles (flat, one colour per face)
  const CH = low ? 26 : 40;
  for (let a = 0; a < nSec - 1; a += CH) {
    const b = Math.min(nSec - 1, a + CH);
    const pos: number[] = [], col: number[] = [], uv: number[] = [];
    for (let i = a; i < b; i++) {
      const A = secs[i], B = secs[i + 1];
      const m = Math.min(A.b.length, B.b.length);
      for (let j = 0; j < m - 1; j++) {
        const band = A.b[j + 1] === "floor" && A.b[j] === "floor" ? "floor" : A.b[j] === "floor" ? A.b[j + 1] : A.b[j];
        const cc = band === "floor" ? (((i >> 1) + j) % 3 === 0 ? floor2 : COL.floor) : COL[band];
        const k = 1 + (((hash(i, j, 5) % 100) / 100) - 0.5) * 0.12;
        const quad = [[A, j], [B, j], [B, j + 1], [A, j], [B, j + 1], [A, j + 1]] as const;
        for (const [S, jj] of quad) {
          pos.push(S.p[jj * 3], S.p[jj * 3 + 1], S.p[jj * 3 + 2]);
          col.push(cc.r * k, cc.g * k, cc.b * k);
          uv.push(S.p[jj * 3] * 0.05, (S.p[jj * 3 + 1] + S.p[jj * 3 + 2]) * 0.05);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, landMat);
    group.add(mesh); disposables.push(g);
  }
  // water: strips along the path at the floor
  if (W.water || W.terrain === "sea") {
    const wc = W.water ?? "#1a8ac8";
    const wm = new THREE.MeshPhongMaterial({ color: wc, emissive: shade(wc, -0.6), specular: "#ffffff", shininess: 70, flatShading: true, transparent: true, opacity: 0.9 });
    disposables.push(wm);
    const wide = W.terrain === "sea" ? 340 : 2;
    for (let a = 0; a < nSec - 1; a += CH) {
      const b = Math.min(nSec - 1, a + CH);
      const pos: number[] = [];
      for (let i = a; i <= b; i++) {
        const s = s0 + i * step;
        frameAt(c, s, fr);
        const cx = -Math.cos(fr.yaw), cz = Math.sin(fr.yaw), w = fr.W + wide, y = fr.y - fr.F + 0.2;
        const cols = 6;
        for (let k = 0; k <= cols; k++) { const u = -w + (2 * w * k) / cols; pos.push(fr.x + cx * u, y, fr.z + cz * u); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const idx: number[] = [], cols = 7;
      for (let i = 0; i < b - a; i++) for (let k = 0; k < cols - 1; k++) { const p0 = i * cols + k, p1 = p0 + cols; idx.push(p0, p1, p1 + 1, p0, p1 + 1, p0 + 1); }
      g.setIndex(idx);
      // gentle waves
      const base = Float32Array.from(pos);
      g.computeVertexNormals(); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, wm);
      group.add(mesh); disposables.push(g);
      if (!low) ticks.push((t) => {
        const pa = g.getAttribute("position") as THREE.BufferAttribute, arr = pa.array as Float32Array;
        for (let v = 0; v < arr.length; v += 3) arr[v + 1] = base[v + 1] + Math.sin(base[v] * 0.08 + t * 1.4) * 0.35 + Math.cos(base[v + 2] * 0.07 + t) * 0.3;
        pa.needsUpdate = true;
      });
    }
  }
  // the far mountains (a ring round the camera, tinted into the sky)
  if (W.terrain !== "cave") {
    const ring = new THREE.Group();
    const pos: number[] = [], col: number[] = [];
    const R = 1250, nn = 64;
    const cA = new THREE.Color(mix(shade(W.rock[1], -0.1), P.fog, 0.55)), cB = new THREE.Color(mix(W.rock[2], P.fog, 0.7));
    const hs: number[] = [];
    for (let k = 0; k <= nn; k++) hs.push(80 + fbm(k / 5, seed + 21) * 260 + (k % 2 ? 40 : 0));
    hs[nn] = hs[0];
    for (let k = 0; k < nn; k++) {
      const a0 = (k / nn) * 6.283, a1 = ((k + 1) / nn) * 6.283;
      const p0 = [Math.cos(a0) * R, -160, Math.sin(a0) * R], p1 = [Math.cos(a1) * R, -160, Math.sin(a1) * R];
      const t0 = [Math.cos(a0) * R, hs[k], Math.sin(a0) * R], t1 = [Math.cos(a1) * R, hs[k + 1], Math.sin(a1) * R];
      const mid = [(t0[0] + t1[0]) / 2 * 0.98, Math.max(hs[k], hs[k + 1]) * (1.05 + (k % 3) * 0.1), (t0[2] + t1[2]) / 2 * 0.98];
      for (const v of [p0, t0, mid, p0, mid, p1, p1, mid, t1]) pos.push(v[0], v[1], v[2]);
      for (let j = 0; j < 9; j++) { const cc = j >= 3 && j < 6 ? cB : cA; col.push(cc.r, cc.g, cc.b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -5;
    ring.add(mesh); group.add(ring); disposables.push(g, m);
    ticks.push((_t, cam) => { ring.position.set(cam.x, cam.y, cam.z); });
  }
  // props on the rims
  const props = W.props;
  const PCH = 480;
  const byChunk = new Map<string, THREE.Matrix4[]>();
  const tmpM = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler(), tv = new THREE.Vector3(), ts = new THREE.Vector3();
  const density = low ? 0.45 : 1;
  for (let s = -100; s < c.len + 260; s += 9) {
    for (const side of [-1, 1]) {
      if (!r.chance(0.55 * density)) continue;
      const p = r.pick(props);
      frameAt(c, s, fr);
      const pl = placeProp(p, W, fr, r);
      if (!pl) continue;
      const u = side * pl.u;
      const x = fr.x - Math.cos(fr.yaw) * u, z = fr.z + Math.sin(fr.yaw) * u, y = fr.y + pl.h;
      te.set(pl.tilt ? r.range(-0.1, 0.1) : 0, r.range(0, 6.28), pl.flip ? Math.PI : 0); tq.setFromEuler(te);
      const sc = pl.sc * r.range(0.75, 1.3);
      tmpM.compose(tv.set(x, y, z), tq, ts.set(sc, sc, sc));
      const key = `${p}:${Math.floor((s + 100) / PCH)}`;
      if (!byChunk.has(key)) byChunk.set(key, []);
      byChunk.get(key)!.push(tmpM.clone());
    }
  }
  const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  disposables.push(propMat);
  const geos = new Map<Prop, THREE.BufferGeometry>();
  for (const [key, ms] of byChunk) {
    const p = key.split(":")[0] as Prop;
    if (!geos.has(p)) { const g = propGeo(p, W, seed + p.length); geos.set(p, g); disposables.push(g); }
    const im = new THREE.InstancedMesh(geos.get(p)!, propMat, ms.length);
    ms.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  }
  // clouds drifting round the camera (not in caves)
  if (W.terrain !== "cave" && P.light !== "storm") {
    const n = low ? 8 : 16;
    const cm = new THREE.SpriteMaterial({ map: cloudTex(), color: P.light === "night" ? mix(P.sky[1], "#ffffff", 0.2) : P.light === "sunset" ? mix(P.sun, "#ffffff", 0.5) : "#ffffff", transparent: true, opacity: P.light === "night" ? 0.35 : 0.85, depthWrite: false, fog: false });
    disposables.push(cm);
    const cl: { sp: THREE.Sprite; a: number; d: number; y: number }[] = [];
    for (let k = 0; k < n; k++) {
      const sp = new THREE.Sprite(cm);
      const sc = r.range(160, 340);
      sp.scale.set(sc, sc * 0.5, 1);
      cl.push({ sp, a: r.range(0, 6.28), d: r.range(500, 950), y: r.range(70, 240) });
      group.add(sp);
    }
    ticks.push((t, cam) => { for (const k of cl) { const a = k.a + t * 0.004; k.sp.position.set(cam.x + Math.cos(a) * k.d, cam.y + k.y, cam.z + Math.sin(a) * k.d); } });
  }
  // the weather
  const wx = buildWeather(P.weather, low, P);
  if (wx) { group.add(wx.points); disposables.push(wx); ticks.push((t, cam) => wx.tick(t, cam)); }
  // the sky
  const sky = buildSky(P);
  group.add(sky.mesh); disposables.push(sky.mesh.geometry, sky.mat);
  ticks.push((t, cam) => { sky.mesh.position.copy(cam); sky.mat.uniforms.time.value = t; });
  let flashK = 0;
  return {
    group, sky,
    tick: (t, cam) => { for (const f of ticks) f(t, cam); if (flashK > 0) { flashK = Math.max(0, flashK - 0.05); sky.mat.uniforms.flash.value = flashK; } },
    flash: (k) => { flashK = Math.max(flashK, k); sky.mat.uniforms.flash.value = flashK; },
    dispose: () => { for (const d of disposables) d.dispose(); group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); }); },
  };
}

/** where a prop of the kind sits (lateral distance from the path's centre, height over the path), its scale */
function placeProp(p: Prop, W: World, f: Frame, r: Rng): { u: number; h: number; sc: number; tilt?: boolean; flip?: boolean } | null {
  const w = f.W, F = f.F;
  const t = W.terrain;
  // the rim's height for open terrains (a rough match to profile())
  const rimH = (u: number) => {
    const d = u - w;
    if (t === "valley") return d < 12 ? lerp(-F + 2.2, 4, d / 12) : d < 34 ? lerp(4, 15, (d - 12) / 22) : lerp(15, 36, clamp((d - 34) / 56, 0, 1));
    if (t === "canyon") return d < 9 ? 44 : 46;
    if (t === "sea") return d < 9 ? 12 : 14;
    if (t === "city") return d < 18 ? 24 : 26;
    return -F;
  };
  switch (p) {
    case "kites": return { u: w + r.range(6, 60), h: r.range(26, 60), sc: 1.2 };
    case "mesas": return t === "canyon" || t === "valley" ? { u: w + r.range(160, 420), h: rimH(w + 100) - 20, sc: r.range(0.8, 1.6) } : null;
    case "spires": return { u: w + r.range(30, 160), h: t === "cave" ? -F : rimH(w + 30) - 6, sc: r.range(0.6, 1.2) };
    case "islands": return t === "sea" ? { u: w + r.range(40, 260), h: -F - 1, sc: r.range(0.8, 1.8) } : null;
    case "towers": return { u: w + r.range(t === "city" ? 6 : 20, 120), h: rimH(w + 20) - 6, sc: 1 };
    case "crystals": case "icespikes":
      if (t === "cave") return r.chance(0.6) ? { u: w + r.range(1.6, 3), h: -F - 1, sc: r.range(0.35, 0.6) } : { u: w + r.range(1.4, 2.5), h: f.C + 2.4, sc: r.range(0.18, 0.3), flip: true };
      return { u: w + r.range(8, 90), h: rimH(w + 8) - 1, sc: r.range(0.8, 1.5) };
    case "mushrooms": return t === "cave" ? { u: w + r.range(1.8, 3), h: -F - 0.5, sc: r.range(0.4, 0.7) } : { u: w + r.range(6, 70), h: rimH(w + 6) - 0.5, sc: r.range(0.6, 1.4) };
    default: {
      if (t === "cave") return null;
      const u = w + (t === "valley" ? r.range(3, 80) : t === "city" ? r.range(20, 80) : r.range(8, 90));
      return { u, h: rimH(u) - 0.5, sc: 1, tilt: true };
    }
  }
}

// ---------------------------------------------------------------- the weather round the camera
export interface WeatherFx { points: THREE.Points; tick: (t: number, cam: THREE.Vector3) => void; dispose: () => void }
export function buildWeather(kind: Weather, low: boolean, P: World): WeatherFx | null {
  if (kind === "none") return null;
  const n = low ? 160 : 360;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const r = new Rng(91);
  const B = 70;
  const palette: Record<Weather, string[]> = {
    leaves: ["#7ac83a", "#e8a83a", "#c8582a"], sand: ["#e8c890", "#d8a870"], spray: ["#ffffff", "#c8f0ff"], petals: ["#ffb8d8", "#ffffff", "#ff98c8"], snow: ["#ffffff"],
    embers: ["#ff8a2a", "#ffd23a", "#ff4a1a"], fireflies: ["#d8ff6a", "#ffe86a"], sparkle: ["#ffffff", P.glint], rain: ["#a8c8ff"], confetti: ["#ff4a6a", "#ffd23a", "#4ac8ff", "#7ae86a"], none: ["#ffffff"],
  };
  const pal = palette[kind].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    pos[i * 3] = r.range(-B, B); pos[i * 3 + 1] = r.range(-B / 2, B / 2); pos[i * 3 + 2] = r.range(-B, B);
    const cc = pal[i % pal.length]; col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    const fall = kind === "rain" ? -38 : kind === "snow" ? -2.5 : kind === "embers" || kind === "fireflies" ? r.range(0.5, 2) : kind === "sand" ? -0.5 : -1.4;
    vel[i * 3] = kind === "sand" ? r.range(14, 22) : r.range(-1.5, 1.5); vel[i * 3 + 1] = fall * r.range(0.7, 1.3); vel[i * 3 + 2] = r.range(-1.5, 1.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const glow = kind === "embers" || kind === "fireflies" || kind === "sparkle";
  const m = new THREE.PointsMaterial({ map: glow ? glowTex() : puffTex(), size: kind === "rain" ? 0.35 : kind === "sand" ? 0.25 : glow ? 0.9 : 0.55, sizeAttenuation: true, transparent: true, depthWrite: false, vertexColors: true, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: kind === "sand" ? 0.6 : 0.9 });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  let last = 0, init = false;
  const center = new THREE.Vector3();
  return {
    points,
    tick: (t, cam) => {
      const dt = Math.min(0.05, Math.max(0, t - last)); last = t;
      center.copy(cam);
      if (!init) { init = true; for (let i = 0; i < n; i++) { pos[i * 3] += cam.x; pos[i * 3 + 1] += cam.y; pos[i * 3 + 2] += cam.z; } }
      for (let i = 0; i < n; i++) {
        let x = pos[i * 3] + vel[i * 3] * dt, y = pos[i * 3 + 1] + vel[i * 3 + 1] * dt, z = pos[i * 3 + 2] + vel[i * 3 + 2] * dt;
        if (kind === "fireflies" || kind === "leaves" || kind === "petals") { x += Math.sin(t * 1.3 + i) * dt * 1.2; z += Math.cos(t * 1.1 + i * 0.7) * dt * 1.2; }
        // keep them in a box round the camera
        const dx = x - center.x, dy = y - center.y, dz = z - center.z;
        if (dx > B) x -= 2 * B; else if (dx < -B) x += 2 * B;
        if (dy > B / 2) y -= B; else if (dy < -B / 2) y += B;
        if (dz > B) z -= 2 * B; else if (dz < -B) z += 2 * B;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      }
      (g.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    },
    dispose: () => { g.dispose(); m.dispose(); },
  };
}
