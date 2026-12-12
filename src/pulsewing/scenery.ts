// Pulsewing GP — the land around the circuit, built once per world: the sky dome (a gradient with the sun's glow and
// stars in the dark skies), the ground (gentle under the track, rising into slopes at the edges, tinted by height,
// with each world's floor: lava cracks, ice, sand, a neon city grid, a sea, a cloud sea far below, the moon's dust or
// nothing at all out in space), a ring of far mountains, hundreds of props (rocks, trees, crystals, towers, icebergs,
// asteroids...) kept clear of the track, the world's landmark (an erupting volcano, ice spires, a sky whale, a storm's
// eye, a ringed planet, a rift portal...) and its weather. Everything here is a dim backdrop for the race: lit low,
// fogged, and drawn with few draw calls.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Quality } from "@/lib/perf";
import { glowTex, smokeTex, sprayTex } from "./art";
import { Rng, clamp, hash, lerp, mix, shade } from "./core";
import type { Track } from "./track";
import type { Landmark, Weather, World } from "./worlds";

export type Floor = "rock" | "lava" | "ice" | "sand" | "grass" | "city" | "water" | "clouds" | "void" | "moon" | "deck";
export const FLOOR: Record<Landmark, Floor> = {
  volcano: "lava", icespire: "ice", whale: "water", mesa: "sand", towers: "city", stormeye: "clouds", temple: "grass", asteroids: "void",
  crystals: "rock", station: "deck", aurora: "ice", peak: "grass", swamp: "water", dome: "moon", ringplanet: "void", tesla: "grass",
  core: "lava", iceberg: "water", pyramid: "sand", rift: "void",
};

// ---------------------------------------------------------------- noise
function vnoise(x: number, z: number, seed: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const h = (a: number, b: number) => (hash(a, b, seed) & 0xffff) / 0xffff;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(h(xi, zi), h(xi + 1, zi), u), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
}
function fbm(x: number, z: number, seed: number, oct = 3) { let a = 0, k = 1, s = 0; for (let o = 0; o < oct; o++) { a += vnoise(x * k, z * k, seed + o * 17) / k; s += 1 / k; k *= 2; } return a / s; }

/** the ground height at (x, z): low and gentle round the circuit, rising outside it */
export function groundY(T: Track, x: number, z: number, seed: number): number {
  const B = T.box, m = 260;
  const dx = Math.max(0, B.x0 - m - x, x - B.x1 - m), dz = Math.max(0, B.z0 - m - z, z - B.z1 - m);
  const out = Math.hypot(dx, dz);
  const n = fbm(x / 340, z / 340, seed);
  return -2 + n * 9 + out * 0.32 + (out > 0 ? fbm(x / 160, z / 160, seed + 5) * Math.min(1, out / 400) * 160 : 0);
}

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
  c = mix(c, mid * 1.1, exp(-abs(y) * 9.0) * 0.5);
  c = mix(c, fogCol, exp(-abs(y) * 7.0) * 0.7);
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
  const sunDir = new THREE.Vector3(Math.cos(r.range(0, 6.28)), r.range(0.12, 0.3), Math.sin(r.range(0, 6.28))).normalize();
  const mat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(W.sky[0]) }, mid: { value: new THREE.Color(W.sky[1]) }, hor: { value: new THREE.Color(W.sky[2]) }, sunDir: { value: sunDir }, sunCol: { value: new THREE.Color(W.sun) }, fogCol: { value: new THREE.Color(W.fog) }, stars: { value: lum(W.sky[0]) < 0.1 ? 1 : 0 }, flash: { value: 0 }, time: { value: 0 } },
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, mat, sunDir };
}

// ---------------------------------------------------------------- floor textures
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function floorTex(kind: Floor, a: string, b: string, glow: string): { map: THREE.CanvasTexture; emit: THREE.CanvasTexture | null } {
  const C = canvas(256, 256), g = C.getContext("2d")!;
  const r = new Rng(hash(kind.length, a.charCodeAt(3)));
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
  let E: HTMLCanvasElement | null = null;
  const speck = (n: number, alpha: number, sz: number) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${r.next() * alpha})`; g.fillRect(r.next() * 256, r.next() * 256, sz, sz); } };
  switch (kind) {
    case "lava": {
      speck(1800, 0.35, 3);
      E = canvas(256, 256); const e = E.getContext("2d")!; e.fillStyle = "#000"; e.fillRect(0, 0, 256, 256);
      e.strokeStyle = glow; e.lineCap = "round";
      // a few long, smooth rivers of lava with soft glowing banks (tiled: drawn three times across each edge)
      e.lineJoin = "round";
      for (let k = 0; k < 6; k++) {
        const pts: [number, number][] = [];
        let x = r.next() * 256, y = r.next() * 256, a = r.range(0, 6.28);
        for (let s = 0; s < 14; s++) { pts.push([x, y]); a += r.range(-0.5, 0.5); x += Math.cos(a) * 16; y += Math.sin(a) * 16; }
        const w = r.range(2, 4.5);
        for (const [lw, al] of [[w * 5, 0.12], [w * 2.4, 0.35], [w, 1]] as [number, number][]) {
          e.lineWidth = lw; e.globalAlpha = al;
          for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { e.beginPath(); pts.forEach(([px, py], i) => (i ? e.lineTo(px + ox, py + oy) : e.moveTo(px + ox, py + oy))); e.stroke(); }
        }
      }
      e.globalAlpha = 1;
      g.drawImage(E, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = "#555"; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = "source-over";
      break;
    }
    case "city": case "deck": {
      g.fillStyle = "#1a1a22"; g.fillRect(0, 0, 256, 256);
      E = canvas(256, 256); const e = E.getContext("2d")!; e.fillStyle = "#000"; e.fillRect(0, 0, 256, 256);
      e.strokeStyle = glow; e.globalAlpha = kind === "city" ? 0.8 : 0.35; e.lineWidth = 2;
      for (let k = 0; k <= 256; k += 64) { e.beginPath(); e.moveTo(k, 0); e.lineTo(k, 256); e.stroke(); e.beginPath(); e.moveTo(0, k); e.lineTo(256, k); e.stroke(); }
      e.globalAlpha = 0.25; e.lineWidth = 1;
      for (let k = 0; k <= 256; k += 16) { e.beginPath(); e.moveTo(k, 0); e.lineTo(k, 256); e.stroke(); e.beginPath(); e.moveTo(0, k); e.lineTo(256, k); e.stroke(); }
      g.globalAlpha = 0.5; g.drawImage(E, 0, 0); g.globalAlpha = 1;
      break;
    }
    case "ice": speck(500, 0.08, 4); g.strokeStyle = "rgba(80,140,200,0.25)"; for (let k = 0; k < 30; k++) { g.lineWidth = r.range(0.5, 2); g.beginPath(); g.moveTo(r.next() * 256, r.next() * 256); g.lineTo(r.next() * 256, r.next() * 256); g.stroke(); } break;
    case "sand": for (let y = 0; y < 256; y += 6) { g.strokeStyle = `rgba(0,0,0,${0.05 + r.next() * 0.06})`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 3); g.stroke(); } speck(600, 0.1, 2); break;
    case "grass": speck(5000, 0.18, 2); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${r.next() * 0.08})`; g.fillRect(r.next() * 256, r.next() * 256, 2, 5); } break;
    case "moon": speck(1500, 0.2, 2); for (let k = 0; k < 26; k++) { const x = r.next() * 256, y = r.next() * 256, rr = r.range(4, 22); g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rr, 0, 6.28); g.stroke(); g.fillStyle = "rgba(0,0,0,0.08)"; g.fill(); } break;
    default: speck(2500, 0.25, 3); break;
  }
  const map = new THREE.CanvasTexture(C); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  let emit: THREE.CanvasTexture | null = null;
  if (E) { emit = new THREE.CanvasTexture(E); emit.colorSpace = THREE.SRGBColorSpace; emit.wrapS = emit.wrapT = THREE.RepeatWrapping; }
  void b;
  return { map, emit };
}

// ---------------------------------------------------------------- the ground
export interface Land { group: THREE.Group; tick: (t: number, cam: THREE.Vector3) => void; dispose: () => void }
export function buildLand(T: Track, W: World, q: Quality, seed: number): Land {
  const group = new THREE.Group();
  const kind = FLOOR[W.landmark];
  const B = T.box, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
  const size = Math.max(B.x1 - B.x0, B.z1 - B.z0) + 5200;
  const disposables: { dispose: () => void }[] = [];
  const ticks: ((t: number, cam: THREE.Vector3) => void)[] = [];
  const lit = (o: THREE.MeshStandardMaterialParameters) => (q === "low" ? new THREE.MeshLambertMaterial(o as THREE.MeshLambertMaterialParameters) : new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02, ...o }));
  if (kind !== "void" && kind !== "clouds") {
    const seg = q === "low" ? 110 : 170;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const c0 = new THREE.Color(W.ground[0]), c1 = new THREE.Color(W.ground[1]), ch = new THREE.Color(W.hills), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
      const y = groundY(T, x, z, seed);
      pos.setXYZ(i, x, kind === "water" ? Math.min(y, 1) - 26 : y, z);
      const k = clamp((y + 2) / 12, 0, 1), m = clamp((y - 20) / 160, 0, 1);
      tmp.copy(c0).lerp(c1, k).lerp(ch, m);
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    const rep = size / (kind === "lava" || kind === "city" || kind === "deck" ? 260 : 120);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * rep);
    const ft = floorTex(kind === "water" ? "sand" : kind, W.ground[0], W.ground[1], W.spray);
    const mat = lit({ vertexColors: true, map: ft.map });
    if (ft.emit) { (mat as THREE.MeshStandardMaterial).emissive = new THREE.Color(kind === "lava" ? W.spray : W.edge); (mat as THREE.MeshStandardMaterial).emissiveMap = ft.emit; (mat as THREE.MeshStandardMaterial).emissiveIntensity = kind === "lava" ? 1.1 : 0.9; }
    const ground = new THREE.Mesh(geo, mat);
    group.add(ground);
    disposables.push(geo, mat, ft.map); if (ft.emit) disposables.push(ft.emit);
    if (kind === "lava" && ft.emit) ticks.push((t) => { (mat as THREE.MeshStandardMaterial).emissiveIntensity = 1.0 + Math.sin(t * 1.3) * 0.25; });
  }
  if (kind === "water") {
    // a sea (or a toxic marsh, or icy water) over the sunken ground
    const wc = W.landmark === "swamp" ? "#3a5a10" : W.landmark === "iceberg" ? "#3a7ab0" : "#0a5a7a";
    const wm = q === "low" ? new THREE.MeshLambertMaterial({ color: wc, transparent: true, opacity: 0.9 }) : new THREE.MeshStandardMaterial({ color: wc, roughness: 0.15, metalness: 0.5, transparent: true, opacity: 0.88 });
    const wg = new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(wg, wm); water.position.set(cx, 2, cz);
    group.add(water); disposables.push(wg, wm);
  }
  if (kind === "clouds") {
    // a sea of clouds far below
    const C = canvas(256, 256), g = C.getContext("2d")!;
    g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256);
    const r = new Rng(seed);
    for (let i = 0; i < 160; i++) { const x = r.next() * 256, y = r.next() * 256, rr = r.range(10, 40); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) g.fillRect(x - rr + ox, y - rr + oy, rr * 2, rr * 2); }
    const tx = new THREE.CanvasTexture(C); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(size / 600, size / 600);
    const cm = new THREE.MeshBasicMaterial({ map: tx, color: mix(W.sky[1], "#ffffff", 0.3), transparent: true, depthWrite: false });
    const cg = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(cg, cm); m.position.set(cx, -60 - k * 40, cz); group.add(m); }
    ticks.push((t) => { tx.offset.set(t * 0.004, t * 0.002); });
    disposables.push(tx, cm, cg);
  }
  // the far mountains (not in space)
  if (kind !== "void") {
    const R = Math.max(B.x1 - B.x0, B.z1 - B.z0) * 0.5 + 2400, n = 160;
    const r = new Rng(seed + 9);
    const p: number[] = [], idx: number[] = [], cl: number[] = [];
    const base = new THREE.Color(W.hills), topc = new THREE.Color(kind === "ice" || W.weather === "snow" ? "#e8f4ff" : shade(W.hills, 0.25));
    let ph = 0;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      ph += r.range(-0.3, 0.3);
      const hgt = 180 + fbm(i / 9, 3, seed) * 520 + Math.abs(Math.sin(i * 0.37 + ph)) * 160;
      const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
      p.push(x, -40, z, x, hgt, z);
      cl.push(base.r * 0.6, base.g * 0.6, base.b * 0.6, topc.r, topc.g, topc.b);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); mg.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); mg.setIndex(idx);
    const mm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
    const mtn = new THREE.Mesh(mg, mm); mtn.frustumCulled = false;
    group.add(mtn); disposables.push(mg, mm);
  }
  // props
  const props = buildProps(T, W, q, seed, kind);
  group.add(props.group); disposables.push(props);
  // the landmark
  const lm = buildLandmark(T, W, q, seed);
  group.add(lm.group); ticks.push(lm.tick); disposables.push(lm);
  return {
    group,
    tick: (t, cam) => { for (const f of ticks) f(t, cam); },
    dispose: () => { for (const d of disposables) d.dispose(); },
  };
}

// ---------------------------------------------------------------- props
type PropKind = "rock" | "spire" | "crystal" | "tree" | "pine" | "blossom" | "mushroom" | "building" | "mesa" | "berg" | "asteroid" | "tower" | "coral" | "module" | "palm" | "shard";
const PROPS: Record<Landmark, [PropKind, string, PropKind, string]> = {
  volcano: ["rock", "#2a1610", "spire", "#ff5a1a"], icespire: ["crystal", "#bfe8ff", "rock", "#cfe4f4"], whale: ["coral", "#ff7a9a", "spire", "#2aaa7a"],
  mesa: ["mesa", "#b8582a", "rock", "#8a4a2a"], towers: ["building", "#14102a", "building", "#1a1438"], stormeye: ["asteroid", "#4a5470", "asteroid", "#5a6488"],
  temple: ["tree", "#2a7a2a", "rock", "#5a6a4a"], asteroids: ["asteroid", "#3a3640", "asteroid", "#4a4250"], crystals: ["crystal", "#b06aff", "crystal", "#5af0ff"],
  station: ["module", "#5a5a64", "tower", "#ffb02e"], aurora: ["pine", "#1a4a3a", "rock", "#9ab0c0"], peak: ["blossom", "#ff8ac0", "pine", "#2a4a2a"],
  swamp: ["mushroom", "#b8ff3a", "tree", "#2a3a14"], dome: ["rock", "#8a8e96", "module", "#c8ccd4"], ringplanet: ["asteroid", "#4a3a4a", "shard", "#c86aff"],
  tesla: ["tower", "#4ad8ff", "rock", "#2a2a3a"], core: ["spire", "#ff3a1a", "rock", "#1a0806"], iceberg: ["berg", "#e8f6ff", "berg", "#bfe0f8"],
  pyramid: ["tower", "#ffd23a", "palm", "#3a7a2a"], rift: ["shard", "#ff2a6a", "shard", "#2affff"],
};
function propGeo(k: PropKind): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, s = 1, sy = s, col = 1) => {
    const c = (g.index ? g.toNonIndexed() : g.clone()); c.scale(s, sy, s); c.translate(x, y, z); c.deleteAttribute("uv");
    const n = c.getAttribute("position").count, cc = new Float32Array(n * 3).fill(col); c.setAttribute("color", new THREE.BufferAttribute(cc, 3)); parts.push(c);
  };
  switch (k) {
    case "rock": put(new THREE.DodecahedronGeometry(1, 0), 0, 0.4, 0, 1, 0.7); break;
    case "spire": put(new THREE.ConeGeometry(1, 6, 5), 0, 3, 0); put(new THREE.ConeGeometry(0.6, 3.5, 5), 0.9, 1.75, 0.3, 1, 1, 0.8); break;
    case "crystal": put(new THREE.CylinderGeometry(0.5, 0.6, 4, 6), 0, 2, 0); put(new THREE.ConeGeometry(0.5, 1.4, 6), 0, 4.7, 0); put(new THREE.CylinderGeometry(0.3, 0.35, 2.2, 6), 0.7, 1.1, 0.2, 1, 1, 0.85); break;
    case "tree": put(new THREE.CylinderGeometry(0.25, 0.35, 3, 6), 0, 1.5, 0, 1, 1, 0.35); put(new THREE.IcosahedronGeometry(1.8, 0), 0, 4.2, 0, 1, 0.85); put(new THREE.IcosahedronGeometry(1.2, 0), 1.1, 3.6, 0.4, 1, 1, 0.85); break;
    case "pine": put(new THREE.CylinderGeometry(0.2, 0.3, 2, 5), 0, 1, 0, 1, 1, 0.35); put(new THREE.ConeGeometry(1.6, 3.4, 7), 0, 3.4, 0); put(new THREE.ConeGeometry(1.1, 2.6, 7), 0, 5.2, 0); break;
    case "blossom": put(new THREE.CylinderGeometry(0.25, 0.4, 3, 6), 0, 1.5, 0, 1, 1, 0.3); put(new THREE.IcosahedronGeometry(2, 1), 0, 4.3, 0, 1, 0.7); put(new THREE.IcosahedronGeometry(1.3, 1), 1.4, 3.8, 0.3, 1, 0.7, 0.9); break;
    case "mushroom": put(new THREE.CylinderGeometry(0.35, 0.5, 3.4, 7), 0, 1.7, 0, 1, 1, 0.45); put(new THREE.SphereGeometry(1.8, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, 3.3, 0, 1, 0.7); break;
    case "building": put(new THREE.BoxGeometry(1, 1, 1), 0, 0.5, 0); break;
    case "mesa": put(new THREE.CylinderGeometry(1, 1.25, 1, 9), 0, 0.5, 0); put(new THREE.CylinderGeometry(0.85, 1, 0.2, 9), 0, 1.08, 0, 1, 1, 1.15); break;
    case "berg": put(new THREE.IcosahedronGeometry(1, 0), 0, 0.2, 0, 1, 0.75); break;
    case "asteroid": put(new THREE.IcosahedronGeometry(1, 1), 0, 0, 0); break;
    case "tower": put(new THREE.CylinderGeometry(0.25, 0.6, 9, 6), 0, 4.5, 0, 1, 1, 0.5); put(new THREE.SphereGeometry(0.7, 8, 6), 0, 9.3, 0, 1, 1, 1.4); put(new THREE.TorusGeometry(0.8, 0.12, 4, 12).rotateX(Math.PI / 2), 0, 7.4, 0, 1, 1, 1.4); break;
    case "coral": put(new THREE.SphereGeometry(1, 8, 6), 0, 0.6, 0, 1, 0.8); put(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 5), 0.6, 1.6, 0, 1, 1, 0.8); put(new THREE.SphereGeometry(0.6, 8, 6), 0.6, 2.8, 0); break;
    case "module": put(new THREE.BoxGeometry(2, 1.2, 3), 0, 0.6, 0, 1, 1, 0.8); put(new THREE.CylinderGeometry(0.6, 0.6, 3, 10).rotateZ(Math.PI / 2), 0, 1.6, 0); put(new THREE.BoxGeometry(3.2, 0.06, 1.4), 0, 2.4, 0, 1, 1, 1.4); break;
    case "palm": put(new THREE.CylinderGeometry(0.18, 0.3, 5, 6), 0, 2.5, 0, 1, 1, 0.4); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const g = new THREE.BoxGeometry(0.4, 0.08, 2.4); g.translate(0, 0, 1.2); g.rotateX(0.5); g.rotateY(a); put(g, 0, 5, 0); } break;
    case "shard": put(new THREE.OctahedronGeometry(1, 0), 0, 0, 0, 1, 2.6); break;
  }
  const g = mergeGeometries(parts, false)!;
  g.computeVertexNormals();
  return g;
}
const GLOWY = new Set<PropKind>(["crystal", "spire", "mushroom", "shard", "tower"]);

function buildProps(T: Track, W: World, q: Quality, seed: number, kind: Floor): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const r = new Rng(seed + 31);
  const spec = PROPS[W.landmark];
  const n = q === "low" ? 220 : q === "medium" ? 420 : 620;
  // cells (40 m) the track passes over: keep props out of them
  const C = 40, occ = new Set<number>();
  const key = (x: number, z: number) => (Math.floor(x / C) + 5000) * 10007 + Math.floor(z / C) + 5000;
  for (let i = 0; i < T.M; i += 4) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) occ.add(key(T.px[i] + dx * C * 0.8, T.pz[i] + dz * C * 0.8));
  const disp: { dispose: () => void }[] = [];
  const floating = kind === "void" || kind === "clouds";
  for (let pk = 0; pk < 2; pk++) {
    const pkind = spec[pk * 2] as PropKind, pcol = spec[pk * 2 + 1] as string;
    const geo = propGeo(pkind);
    const glow = GLOWY.has(pkind);
    const mat = q === "low" || glow
      ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: glow ? new THREE.Color(pcol) : new THREE.Color(0), emissiveIntensity: glow ? 0.55 : 0 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
    const count = Math.round(n * (pk === 0 ? 0.62 : 0.38));
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    let k = 0;
    for (let tries = 0; tries < count * 6 && k < count; tries++) {
      const i = r.int(0, T.M - 1);
      const side = r.chance(0.5) ? 1 : -1;
      const off = r.next() < 0.7 ? r.range(55, 420) : r.range(420, 1400);
      // sideways from the track, flattened onto the ground
      let hx = T.rx[i], hz = T.rz[i]; const hn = Math.hypot(hx, hz) || 1; hx /= hn; hz /= hn;
      const x = T.px[i] + hx * side * off, z = T.pz[i] + hz * side * off;
      if (occ.has(key(x, z))) continue;
      const big = pkind === "building" ? r.range(14, 60) : pkind === "mesa" ? r.range(40, 160) : pkind === "berg" ? r.range(14, 50) : pkind === "asteroid" || pkind === "shard" ? r.range(4, 26) : r.range(2.2, 6.5) * (off > 420 ? 2.2 : 1);
      let y = floating ? r.range(-80, 140) : groundY(T, x, z, seed);
      if (kind === "water") y = 1.5;
      if (pkind === "building") { s.set(r.range(12, 30), big * r.range(1.5, 4.5), r.range(12, 30)); }
      else if (pkind === "mesa") s.set(big, big * r.range(0.3, 0.7), big);
      else s.setScalar(big);
      if (!floating && T.py[i] - 6 < y + s.y * 1.2 && off < 120) continue;
      p.set(x, y, z);
      e.set(floating ? r.range(0, 6) : r.range(-0.08, 0.08), r.range(0, 6.28), floating ? r.range(0, 6) : r.range(-0.08, 0.08)); qq.setFromEuler(e);
      m.compose(p, qq, s); im.setMatrixAt(k, m);
      c.set(pcol).offsetHSL(r.range(-0.02, 0.02), 0, r.range(-0.08, 0.06)); im.setColorAt(k, c);
      k++;
    }
    im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im); disp.push(geo, mat);
    if (pkind === "building") {
      // lit windows: a second, slightly bigger box with an emissive window texture
      const Cv = canvas(64, 128), g = Cv.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 64, 128);
      for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) if (r.chance(0.42)) { g.fillStyle = r.chance(0.7) ? W.edge : W.edge2; g.globalAlpha = r.range(0.4, 1); g.fillRect(x, y, 4, 4); }
      const wt = new THREE.CanvasTexture(Cv); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(2, 6); wt.colorSpace = THREE.SRGBColorSpace;
      const wm = new THREE.MeshBasicMaterial({ map: wt, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const wg = new THREE.BoxGeometry(1.02, 0.98, 1.02); wg.translate(0, 0.5, 0);
      const wi = new THREE.InstancedMesh(wg, wm, k);
      for (let j = 0; j < k; j++) { im.getMatrixAt(j, m); wi.setMatrixAt(j, m); }
      wi.count = k; wi.instanceMatrix.needsUpdate = true; wi.computeBoundingSphere();
      group.add(wi); disp.push(wt, wm, wg);
    }
  }
  return { group, dispose: () => { for (const d of disp) d.dispose(); } };
}

// ---------------------------------------------------------------- landmarks
function buildLandmark(T: Track, W: World, q: Quality, seed: number): { group: THREE.Group; tick: (t: number, cam: THREE.Vector3) => void; dispose: () => void } {
  const g = new THREE.Group();
  const B = T.box, R = Math.max(B.x1 - B.x0, B.z1 - B.z0) * 0.5;
  const r = new Rng(seed + 77);
  // the landmark stands outside the circuit, on the far side (always on the horizon)
  const ang = r.range(0, Math.PI * 2);
  const cx = (B.x0 + B.x1) / 2 + Math.cos(ang) * (R + 900), cz = (B.z0 + B.z1) / 2 + Math.sin(ang) * (R + 900);
  g.position.set(cx, 0, cz);
  const disp: { dispose: () => void }[] = [];
  const ticks: ((t: number, cam: THREE.Vector3) => void)[] = [];
  const lam = (c: string, e = 0, ec?: string) => { const m = new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(ec ?? c), emissiveIntensity: e }); disp.push(m); return m; };
  const basic = (c: string, add = false, op = 1) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: add || op < 1, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !add, fog: false }); disp.push(m); return m; };
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); disp.push(geo); return o; };
  const sprite = (tex: THREE.Texture, c: string, s: number, x: number, y: number, z: number, op = 1) => { const m = new THREE.SpriteMaterial({ map: tex, color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }); disp.push(m); const sp = new THREE.Sprite(m); sp.scale.set(s, s, 1); sp.position.set(x, y, z); g.add(sp); return sp; };
  /** a column of smoke puffs rising (volcano, core) */
  const smoke = (x: number, y: number, z: number, col: string, n: number, sz: number) => {
    const tx = smokeTex(), sps: THREE.Sprite[] = [];
    for (let i = 0; i < n; i++) { const m = new THREE.SpriteMaterial({ map: tx, color: col, transparent: true, opacity: 0.5, depthWrite: false, fog: true }); disp.push(m); const sp = new THREE.Sprite(m); g.add(sp); sps.push(sp); }
    ticks.push((t) => { for (let i = 0; i < n; i++) { const k = ((t * 0.05 + i / n) % 1); const sp = sps[i]; sp.position.set(x + Math.sin(i * 7.1 + t * 0.1) * k * sz * 0.6 + k * sz * 0.8, y + k * sz * 3, z + Math.cos(i * 3.3) * k * sz * 0.4); const s = sz * (0.4 + k * 1.6); sp.scale.set(s, s, 1); sp.material.opacity = 0.55 * (1 - k) * Math.min(1, k * 8); } });
  };
  const S = clamp(R / 1200, 0.7, 1.6);
  switch (W.landmark) {
    case "volcano": case "core": {
      if (W.landmark === "volcano") {
        const cone = new THREE.CylinderGeometry(80 * S, 520 * S, 620 * S, 28, 6, true);
        const p = cone.getAttribute("position") as THREE.BufferAttribute; const cl = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); const n = 1 + (fbm(a * 3, y / 90, seed) - 0.5) * 0.25; p.setX(i, p.getX(i) * n); p.setZ(i, p.getZ(i) * n); const lava = Math.max(0, Math.sin(a * 5 + y * 0.004)) ** 18 * clamp(y / (300 * S) + 0.5, 0, 1); const c = new THREE.Color(W.ground[0]).lerp(new THREE.Color(W.spray), lava); cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b; }
        cone.setAttribute("color", new THREE.BufferAttribute(cl, 3)); cone.computeVertexNormals();
        mesh(cone, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("#ff3a0a"), emissiveIntensity: 0.15 }), 0, 300 * S, 0);
        sprite(glowTex(), W.spray, 520 * S, 0, 640 * S, 0, 0.9);
        smoke(0, 640 * S, 0, "#3a2620", q === "low" ? 10 : 18, 160 * S);
        const lav = sprite(sprayTex(), "#ffb02e", 220 * S, 0, 720 * S, 0, 0.8);
        ticks.push((t) => { const k = Math.max(0, Math.sin(t * 0.7)) ** 6; lav.material.opacity = 0.2 + k * 0.8; lav.scale.set(160 * S, (200 + k * 260) * S, 1); lav.position.y = (700 + k * 100) * S; });
      } else {
        const core = mesh(new THREE.IcosahedronGeometry(260 * S, 3), lam("#ff4a0a", 1.1, "#ff6a1a"), 0, 520 * S, 0);
        sprite(glowTex(), "#ff6a1a", 1200 * S, 0, 520 * S, 0, 0.75);
        const ring = mesh(new THREE.TorusGeometry(420 * S, 14 * S, 6, 64), basic("#ffb02e", true, 0.7), 0, 520 * S, 0);
        const rocks: THREE.Mesh[] = [];
        for (let i = 0; i < 9; i++) rocks.push(mesh(new THREE.DodecahedronGeometry(r.range(20, 50) * S, 0), lam("#1a0806", 0.2, "#ff3a0a")));
        ticks.push((t) => { core.rotation.y = t * 0.05; ring.rotation.set(1.2, t * 0.1, 0.3); rocks.forEach((m, i) => { const a = t * 0.08 + (i / 9) * 6.28; m.position.set(Math.cos(a) * 520 * S, 520 * S + Math.sin(a * 2) * 80 * S, Math.sin(a) * 520 * S); m.rotation.set(t * 0.3, t * 0.2 + i, 0); }); });
        smoke(0, 780 * S, 0, "#2a1008", 10, 120 * S);
      }
      break;
    }
    case "icespire": case "crystals": case "rift": {
      const col = W.landmark === "icespire" ? "#bff0ff" : W.landmark === "crystals" ? "#c86aff" : "#ff2a6a";
      const m = W.landmark === "rift" ? lam("#0a0410", 0.6, col) : lam(col, 0.55);
      for (let i = 0; i < 9; i++) {
        const h = r.range(260, 720) * S, a = (i / 9) * 6.28 + r.range(-0.3, 0.3), d = r.range(0, 180) * S;
        const sp = mesh(new THREE.CylinderGeometry(0, r.range(40, 90) * S, h, 6), m, Math.cos(a) * d, h / 2 - 20, Math.sin(a) * d);
        sp.rotation.set(r.range(-0.25, 0.25), r.range(0, 6), r.range(-0.25, 0.25));
      }
      sprite(glowTex(), col, 1300 * S, 0, 300 * S, 0, 0.35);
      if (W.landmark === "rift") {
        const disc = mesh(new THREE.CircleGeometry(300 * S, 48), basic("#ff2a6a", true, 0.55), 0, 560 * S, 0);
        const ring = mesh(new THREE.TorusGeometry(320 * S, 18 * S, 8, 64), basic("#2affff", true, 0.9), 0, 560 * S, 0);
        ticks.push((t, cam) => { disc.lookAt(cam); ring.lookAt(cam); (disc.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.sin(t * 2) * 0.15; ring.scale.setScalar(1 + Math.sin(t * 1.3) * 0.04); });
      }
      break;
    }
    case "whale": {
      const body = new THREE.Group();
      const bm = lam("#1a4a6a", 0.25, "#2affd0");
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), bm); b.scale.set(60 * S, 46 * S, 200 * S); body.add(b); disp.push(b.geometry);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(70 * S, 90 * S, 4).rotateX(Math.PI / 2), bm); tail.scale.set(1.6, 0.25, 1); tail.position.z = 230 * S; body.add(tail); disp.push(tail.geometry);
      for (const sx of [1, -1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(90 * S, 6 * S, 40 * S), bm); fin.position.set(sx * 80 * S, -20 * S, -40 * S); fin.rotation.z = sx * -0.4; body.add(fin); disp.push(fin.geometry); }
      const spots = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), basic("#7affea", true, 0.5)); spots.scale.set(62 * S, 30 * S, 150 * S); spots.position.y = -14 * S; body.add(spots); disp.push(spots.geometry);
      g.add(body);
      ticks.push((t) => { const a = t * 0.02; body.position.set(Math.cos(a) * 900 * S, 420 * S + Math.sin(t * 0.3) * 40 * S, Math.sin(a) * 900 * S); body.rotation.set(Math.sin(t * 0.3) * 0.08, -a, Math.sin(t * 0.25) * 0.05); tail.rotation.x = Math.sin(t * 0.8) * 0.25; });
      break;
    }
    case "mesa": case "pyramid": case "temple": {
      if (W.landmark === "mesa") {
        for (let i = 0; i < 4; i++) { const h = r.range(160, 340) * S, rr = r.range(140, 320) * S; const a = (i / 4) * 6.28; mesh(new THREE.CylinderGeometry(rr * 0.85, rr, h, 10), lam(i % 2 ? "#a04a22" : "#c06a32"), Math.cos(a) * 420 * S, h / 2, Math.sin(a) * 420 * S); }
      } else if (W.landmark === "pyramid") {
        mesh(new THREE.ConeGeometry(520 * S, 520 * S, 4), lam("#d8a83a", 0.15, "#ffd23a"), 0, 260 * S, 0);
        const beam = mesh(new THREE.CylinderGeometry(14 * S, 40 * S, 2400 * S, 12, 1, true), basic("#fff0a0", true, 0.35), 0, 1700 * S, 0);
        sprite(glowTex(), "#ffe08a", 260 * S, 0, 530 * S, 0, 1);
        ticks.push((t) => { (beam.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(t * 1.5) * 0.08; });
      } else {
        for (let k = 0; k < 6; k++) { const w = (440 - k * 66) * S; mesh(new THREE.BoxGeometry(w, 50 * S, w), lam(k % 2 ? "#5a6a4a" : "#6a7a56"), 0, (25 + k * 50) * S, 0); }
        mesh(new THREE.BoxGeometry(70 * S, 60 * S, 70 * S), lam("#3a4a2a", 0.4, "#7aff3a"), 0, 330 * S, 0);
        sprite(glowTex(), "#7aff3a", 300 * S, 0, 340 * S, 0, 0.9);
      }
      break;
    }
    case "towers": {
      const m = lam("#120c24", 0.05);
      const edge = basic(W.edge, true, 0.9);
      for (let i = 0; i < 14; i++) {
        const h = r.range(300, 900) * S, w = r.range(50, 110) * S, a = r.range(0, 6.28), d = r.range(0, 360) * S;
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        mesh(new THREE.BoxGeometry(w, h, w), m, x, h / 2, z);
        mesh(new THREE.BoxGeometry(w * 1.02, 6 * S, w * 1.02), edge, x, h, z);
        mesh(new THREE.BoxGeometry(3 * S, h, 3 * S), i % 2 ? basic(W.edge2, true, 0.8) : edge, x + w / 2, h / 2, z + w / 2);
      }
      const spire = mesh(new THREE.CylinderGeometry(4 * S, 30 * S, 1400 * S, 8), lam("#1a1030", 0.3, W.edge), 0, 700 * S, 0);
      sprite(glowTex(), W.edge, 160 * S, 0, 1400 * S, 0, 1);
      void spire;
      break;
    }
    case "stormeye": case "tesla": {
      if (W.landmark === "stormeye") {
        const v = mesh(new THREE.CylinderGeometry(900 * S, 120 * S, 1200 * S, 32, 8, true), basic("#7a8aaa", true, 0.18), 0, 700 * S, 0);
        const v2 = mesh(new THREE.TorusGeometry(700 * S, 120 * S, 8, 40), basic("#aab8dd", true, 0.12), 0, 1100 * S, 0); v2.rotation.x = Math.PI / 2;
        ticks.push((t) => { v.rotation.y = t * 0.12; v2.rotation.z = t * 0.08; });
      } else {
        const tw = mesh(new THREE.CylinderGeometry(18 * S, 60 * S, 700 * S, 10), lam("#1a1a2a", 0.1), 0, 350 * S, 0);
        for (let k = 0; k < 4; k++) mesh(new THREE.TorusGeometry((90 - k * 14) * S, 10 * S, 6, 24).rotateX(Math.PI / 2), basic("#4ad8ff", true, 0.9), 0, (420 + k * 70) * S, 0);
        const orb = sprite(glowTex(), "#7ae8ff", 320 * S, 0, 740 * S, 0, 1);
        ticks.push((t) => { const k = Math.random() < 0.04 ? 1.6 : 1; orb.scale.setScalar(320 * S * k * (1 + Math.sin(t * 9) * 0.05)); });
        void tw;
      }
      break;
    }
    case "asteroids": case "ringplanet": case "dome": {
      if (W.landmark === "ringplanet" || W.landmark === "dome") {
        const big = W.landmark === "ringplanet";
        const pl = mesh(new THREE.SphereGeometry((big ? 900 : 380) * S, 40, 24), lam(big ? "#a86a8a" : "#2a6aaa", big ? 0.2 : 0.35, big ? "#ff9a6a" : "#4a9aff"), 0, (big ? 1500 : 1300) * S, 0);
        if (big) { const ring = mesh(new THREE.RingGeometry(1150 * S, 1700 * S, 96, 1), basic("#ffd0a0", true, 0.45), 0, 1500 * S, 0); ring.rotation.set(1.25, 0, 0.3); (ring.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide; }
        ticks.push((t) => { pl.rotation.y = t * 0.01; });
        if (W.landmark === "dome") for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; const rr = r.range(60, 140) * S; mesh(new THREE.SphereGeometry(rr, 20, 10, 0, 6.28, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#bfd8ff", transparent: true, opacity: 0.6, emissive: new THREE.Color("#3a9aff"), emissiveIntensity: 0.4 }), Math.cos(a) * 300 * S, 0, Math.sin(a) * 300 * S); }
      } else {
        const big = mesh(new THREE.IcosahedronGeometry(420 * S, 2), lam("#3a3440", 0.05), 0, 500 * S, 0);
        ticks.push((t) => { big.rotation.set(t * 0.02, t * 0.03, 0); });
      }
      break;
    }
    case "station": {
      const ring = mesh(new THREE.TorusGeometry(520 * S, 40 * S, 10, 64), lam("#5a5a66", 0.1), 0, 900 * S, 0);
      const hub = mesh(new THREE.CylinderGeometry(80 * S, 80 * S, 260 * S, 16), lam("#6a6a74", 0.1), 0, 900 * S, 0);
      const lights = mesh(new THREE.TorusGeometry(520 * S, 44 * S, 4, 64), basic("#ffb02e", true, 0.35), 0, 900 * S, 0);
      for (let k = 0; k < 4; k++) { const sp = mesh(new THREE.BoxGeometry(1040 * S, 10 * S, 10 * S), lam("#4a4a54"), 0, 900 * S, 0); sp.rotation.y = (k / 4) * Math.PI; g.remove(sp); ring.add(sp); sp.position.set(0, 0, 0); sp.rotation.set(Math.PI / 2, 0, (k / 4) * Math.PI); }
      ring.rotation.x = 1.1; lights.rotation.x = 1.1; hub.rotation.x = 1.1 - Math.PI / 2;
      ticks.push((t) => { ring.rotation.z = t * 0.05; lights.rotation.z = t * 0.05; });
      break;
    }
    case "aurora": {
      for (let k = 0; k < 3; k++) {
        const geo = new THREE.PlaneGeometry(3600 * S, 520 * S, 64, 1);
        const m = new THREE.MeshBasicMaterial({ color: k === 1 ? W.edge2 : W.edge, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
        const pl = mesh(geo, m, 0, (1100 + k * 260) * S, k * 300 * S); disp.push(m);
        const p = geo.getAttribute("position") as THREE.BufferAttribute; const base = Float32Array.from(p.array as Float32Array);
        ticks.push((t) => { for (let i = 0; i < p.count; i++) { const x = base[i * 3]; p.setZ(i, Math.sin(x * 0.0016 / S + t * 0.4 + k) * 260 * S); } p.needsUpdate = true; m.opacity = 0.16 + Math.sin(t * 0.5 + k) * 0.06; });
        pl.rotation.x = -0.25;
      }
      break;
    }
    case "peak": {
      const mtn = new THREE.ConeGeometry(700 * S, 1100 * S, 9, 4);
      mesh(mtn, lam("#5a3a4a"), 0, 550 * S, 0);
      mesh(new THREE.ConeGeometry(260 * S, 300 * S, 9), lam("#f4eef4"), 0, 960 * S, 0);
      for (let k = 0; k < 3; k++) { mesh(new THREE.BoxGeometry((90 - k * 20) * S, 20 * S, (90 - k * 20) * S), lam("#2a1a1a"), 0, (1110 + k * 34) * S, 0); mesh(new THREE.ConeGeometry((80 - k * 18) * S, 16 * S, 4), lam("#c8203a", 0.2), 0, (1126 + k * 34) * S, 0); }
      sprite(glowTex(), "#ff8ac0", 400 * S, 0, 1180 * S, 0, 0.6);
      break;
    }
    case "swamp": {
      for (let i = 0; i < 6; i++) {
        const h = r.range(180, 420) * S, cr = r.range(110, 220) * S, a = (i / 6) * 6.28, d = r.range(0, 260) * S;
        mesh(new THREE.CylinderGeometry(18 * S, 30 * S, h, 8), lam("#d8e8c0", 0.1), Math.cos(a) * d, h / 2, Math.sin(a) * d);
        mesh(new THREE.SphereGeometry(cr, 18, 8, 0, 6.28, 0, Math.PI / 2), lam(i % 2 ? "#b8ff3a" : "#ff3ad8", 0.7), Math.cos(a) * d, h, Math.sin(a) * d);
      }
      sprite(glowTex(), "#b8ff3a", 1200 * S, 0, 300 * S, 0, 0.3);
      break;
    }
    case "iceberg": {
      const geo = new THREE.IcosahedronGeometry(1, 1); const p = geo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + fbm(p.getX(i) * 2 + 5, p.getZ(i) * 2 + p.getY(i), seed) * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
      geo.computeVertexNormals();
      const b = mesh(geo, lam("#e8f6ff", 0.15, "#7ad8ff"), 0, 60 * S, 0); b.scale.set(520 * S, 420 * S, 380 * S);
      break;
    }
  }
  g.traverse((o) => { o.frustumCulled = false; });
  return { group: g, tick: (t, cam) => { for (const f of ticks) f(t, cam); }, dispose: () => { for (const d of disp) d.dispose(); } };
}

// ---------------------------------------------------------------- weather
const WEATHER_COL: Record<Weather, string> = { embers: "#ff7a2a", snow: "#ffffff", bubbles: "#bff8ff", sand: "#ffd9a0", rain: "#a8c8ff", stars: "#ffffff", petals: "#ffb0d8", ash: "#b0a8a0", spores: "#d0ff6a", sparks: "#ffe08a", leaves: "#9aff6a", none: "#ffffff" };
export interface WeatherFx { points: THREE.Points; tick: (dt: number, cam: THREE.Vector3, fwd: THREE.Vector3, speed: number) => void; dispose: () => void }
export function buildWeather(W: World, q: Quality): WeatherFx | null {
  if (W.weather === "none" || W.weather === "stars") return null;
  const n = q === "low" ? 260 : 520, box = 70;
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const r = new Rng(7);
  for (let i = 0; i < n; i++) { pos[i * 3] = r.range(-box, box); pos[i * 3 + 1] = r.range(-box * 0.5, box * 0.5); pos[i * 3 + 2] = r.range(-box, box); }
  const w = W.weather;
  for (let i = 0; i < n; i++) {
    const vy = w === "embers" || w === "bubbles" || w === "spores" || w === "sparks" ? r.range(2, 6) : w === "rain" ? -38 : w === "snow" || w === "ash" || w === "petals" || w === "leaves" ? r.range(-4, -1.5) : r.range(-0.5, 0.5);
    vel[i * 3] = w === "sand" ? r.range(12, 22) : r.range(-1.5, 1.5); vel[i * 3 + 1] = vy; vel[i * 3 + 2] = r.range(-1.5, 1.5);
  }
  const geo = new THREE.BufferGeometry();
  const wp = new Float32Array(n * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(wp, 3));
  const mat = new THREE.PointsMaterial({ map: glowTex(), color: WEATHER_COL[w], size: w === "rain" ? 0.35 : w === "bubbles" || w === "petals" || w === "leaves" ? 0.9 : 0.6, transparent: true, opacity: 0.85, depthWrite: false, blending: w === "ash" || w === "sand" ? THREE.NormalBlending : THREE.AdditiveBlending, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false;
  const center = new THREE.Vector3();
  return {
    points,
    tick: (dt, cam, fwd, speed) => {
      // the box of weather rides with the camera; flakes rush past as you fly
      center.copy(cam);
      for (let i = 0; i < n; i++) {
        let x = pos[i * 3] + vel[i * 3] * dt - fwd.x * speed * dt * 0.0, y = pos[i * 3 + 1] + vel[i * 3 + 1] * dt, z = pos[i * 3 + 2] + vel[i * 3 + 2] * dt;
        if (x > box) x -= box * 2; else if (x < -box) x += box * 2;
        if (y > box * 0.5) y -= box; else if (y < -box * 0.5) y += box;
        if (z > box) z -= box * 2; else if (z < -box) z += box * 2;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
        // world-fixed flakes wrapped round the camera
        const wx = ((x - center.x) % (box * 2) + box * 3) % (box * 2) - box, wy = ((y - center.y) % box + box * 1.5) % box - box * 0.5, wz = ((z - center.z) % (box * 2) + box * 3) % (box * 2) - box;
        wp[i * 3] = center.x + wx; wp[i * 3 + 1] = center.y + wy; wp[i * 3 + 2] = center.z + wz;
      }
      (geo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      void speed; void fwd;
    },
    dispose: () => { geo.dispose(); mat.dispose(); },
  };
}
