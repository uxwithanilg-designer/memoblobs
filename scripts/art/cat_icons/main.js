// 3D category icons for the MOMOBLOBS site (public/brand/cats/<id>.webp; render.py runs this page): one glossy toy-like model per category, rendered on a transparent
// background with studio light and a soft contact shadow. window.renderIcon(id) -> PNG data URL.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";

const S = 768;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(S, S);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setClearColor(0x000000, 0);
document.body.appendChild(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const font = await new FontLoader().loadAsync("/node_modules/three/examples/fonts/helvetiker_bold.typeface.json");

// ---------------------------------------------------------------- materials and helpers
const plastic = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.75, ...o });
const metal = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.22, metalness: 1, ...o });
const glow = (c, e = 0.9) => new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.25, clearcoat: 1 });
const mesh = (g, m) => new THREE.Mesh(g, m);
function ext(shape, depth, bevel, mat, segs = 8) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: 48 });
  g.center();
  return mesh(g, mat);
}
const rbox = (w, h, d, r, mat) => mesh(new RoundedBoxGeometry(w, h, d, 6, r), mat);
const cyl = (rt, rb, h, mat, seg = 64) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
function star(R, r, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? r : R;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  s.closePath();
  return s;
}
function heart(k = 1) {
  const s = new THREE.Shape(), x = 0, y = 0;
  s.moveTo(x, y + 0.5 * k);
  s.bezierCurveTo(x, y + 0.5 * k, x - 0.1 * k, y + 1 * k, x - 0.6 * k, y + 1 * k);
  s.bezierCurveTo(x - 1.25 * k, y + 1 * k, x - 1.25 * k, y + 0.25 * k, x - 1.25 * k, y + 0.25 * k);
  s.bezierCurveTo(x - 1.25 * k, y - 0.15 * k, x - 0.8 * k, y - 0.6 * k, x, y - 1 * k);
  s.bezierCurveTo(x + 0.8 * k, y - 0.6 * k, x + 1.25 * k, y - 0.15 * k, x + 1.25 * k, y + 0.25 * k);
  s.bezierCurveTo(x + 1.25 * k, y + 0.25 * k, x + 1.25 * k, y + 1 * k, x + 0.6 * k, y + 1 * k);
  s.bezierCurveTo(x + 0.1 * k, y + 1 * k, x, y + 0.5 * k, x, y + 0.5 * k);
  return s;
}
function text(str, size, mat, depth = 0.12) {
  const g = new TextGeometry(str, { font, size, height: depth, curveSegments: 12, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 4 });
  g.center();
  return mesh(g, mat);
}

// ---------------------------------------------------------------- the models (each faces the camera, +z)
const MODELS = {
  // 3D games: a chunky game controller
  "3d"() {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-1.1, 0.75); s.lineTo(1.1, 0.75);
    s.bezierCurveTo(1.75, 0.75, 2.0, 0.35, 2.1, -0.2);
    s.bezierCurveTo(2.25, -0.95, 1.95, -1.3, 1.55, -1.25);
    s.bezierCurveTo(1.2, -1.2, 1.0, -0.8, 0.78, -0.5);
    s.lineTo(-0.78, -0.5);
    s.bezierCurveTo(-1.0, -0.8, -1.2, -1.2, -1.55, -1.25);
    s.bezierCurveTo(-1.95, -1.3, -2.25, -0.95, -2.1, -0.2);
    s.bezierCurveTo(-2.0, 0.35, -1.75, 0.75, -1.1, 0.75);
    g.add(ext(s, 0.55, 0.2, plastic("#6a52ff")));
    const z = 0.48;
    const dark = plastic("#1b1d3a", { roughness: 0.45 });
    const a = rbox(0.68, 0.22, 0.2, 0.07, dark); a.position.set(-1.2, 0.05, z); g.add(a);
    const b = rbox(0.22, 0.68, 0.2, 0.07, dark); b.position.set(-1.2, 0.05, z); g.add(b);
    [["#ff4d6d", 0, 0.27], ["#3ee08f", 0.27, 0], ["#2fb2ff", -0.27, 0], ["#ffc21a", 0, -0.27]].forEach(([c, dx, dy]) => {
      const k = cyl(0.13, 0.13, 0.2, plastic(c)); k.rotation.x = Math.PI / 2; k.position.set(1.2 + dx, 0.05 + dy, z); g.add(k);
    });
    [-0.45, 0.45].forEach((x) => {
      const st = cyl(0.22, 0.24, 0.22, dark); st.rotation.x = Math.PI / 2; st.position.set(x, -0.3, z); g.add(st);
      const cap = cyl(0.17, 0.17, 0.06, plastic("#3a3f6e")); cap.rotation.x = Math.PI / 2; cap.position.set(x, -0.3, z + 0.13); g.add(cap);
    });
    const led = cyl(0.07, 0.07, 0.1, glow("#4ff0d6", 1.4)); led.rotation.x = Math.PI / 2; led.position.set(0, 0.42, z); g.add(led);
    g.rotation.set(-0.5, 0.35, 0.12);
    return g;
  },
  // New: a puffy gold star with sparkles
  new() {
    const g = new THREE.Group();
    g.add(ext(star(1.55, 0.72), 0.45, 0.26, plastic("#ffc21a", { metalness: 0.15 })));
    [[1.55, 1.15, 0.42], [-1.5, -0.95, 0.32], [1.35, -1.25, 0.24]].forEach(([x, y, k]) => {
      const sp = ext(star(k, k * 0.32, 4), 0.08, 0.05, glow("#fff1b8", 1.2)); sp.position.set(x, y, 0.2); g.add(sp);
    });
    g.rotation.set(-0.12, -0.38, 0.08);
    return g;
  },
  // Runner: a chunky sneaker with speed lines
  runner() {
    const g = new THREE.Group();
    const up = new THREE.Shape();
    up.moveTo(-1.5, -0.3);
    up.bezierCurveTo(-1.72, 0.3, -1.62, 1.05, -1.12, 1.12);
    up.lineTo(-0.62, 1.12);
    up.bezierCurveTo(-0.45, 0.82, -0.2, 0.72, 0.15, 0.64);
    up.bezierCurveTo(0.75, 0.5, 1.3, 0.26, 1.55, 0.02);
    up.bezierCurveTo(1.72, -0.12, 1.66, -0.3, 1.45, -0.3);
    up.lineTo(-1.5, -0.3);
    const upper = ext(up, 1.0, 0.16, plastic("#ff5a3c"));
    g.add(upper);
    const so = new THREE.Shape();
    so.moveTo(-1.55, -0.62); so.lineTo(1.5, -0.62);
    so.bezierCurveTo(1.78, -0.62, 1.82, -0.34, 1.6, -0.3);
    so.lineTo(-1.55, -0.3);
    so.bezierCurveTo(-1.78, -0.3, -1.78, -0.62, -1.55, -0.62);
    const sole = ext(so, 1.12, 0.1, plastic("#f4f6ff", { roughness: 0.4 }));
    sole.position.set(0.02, -0.46, 0); g.add(sole);
    const sw = new THREE.Shape();
    sw.moveTo(-1.25, -0.05); sw.quadraticCurveTo(0, -0.12, 0.95, 0.34); sw.lineTo(1.0, 0.2); sw.quadraticCurveTo(0, -0.34, -1.3, -0.2); sw.closePath();
    const stripe = ext(sw, 1.38, 0.03, plastic("#ffd43b"));
    stripe.position.set(-0.05, 0.08, 0); stripe.scale.set(1, 1.25, 1); g.add(stripe);
    const collar = rbox(0.62, 0.16, 0.9, 0.07, plastic("#2a2f55")); collar.position.set(-0.88, 1.12, 0); g.add(collar);
    [[-0.4, 0.86, -0.6], [-0.02, 0.72, -0.4], [0.38, 0.6, -0.3]].forEach(([x, y, r]) => {
      const l = rbox(0.12, 0.08, 0.9, 0.035, plastic("#ffffff")); l.position.set(x, y + 0.05, 0); l.rotation.z = r; g.add(l);
    });
    [[-2.3, 0.55, 0.9], [-2.5, 0.15, 0.7], [-2.25, -0.25, 0.8]].forEach(([x, y, len]) => {
      const sl = rbox(len, 0.1, 0.1, 0.045, glow("#7fd8ff", 0.8)); sl.position.set(x, y, 0.3); g.add(sl);
    });
    g.rotation.set(0.25, -0.55, 0.06);
    return g;
  },
  // Adventure: a treasure chest with gold trims and coins
  adventure() {
    const g = new THREE.Group();
    const wood = plastic("#a0582a", { roughness: 0.55, clearcoat: 0.4 });
    const gold = metal("#ffb320", { roughness: 0.2 });
    const base = rbox(2.5, 1.25, 1.55, 0.12, wood); base.position.y = -0.3; g.add(base);
    const lid = mesh(new THREE.CylinderGeometry(0.78, 0.78, 2.5, 64, 1, false, 0, Math.PI), wood);
    lid.rotation.z = Math.PI / 2; lid.position.y = 0.33; g.add(lid);
    [-0.85, 0.85].forEach((x) => {
      const band = rbox(0.18, 1.32, 1.62, 0.05, gold); band.position.set(x, -0.3, 0); g.add(band);
      const arc = mesh(new THREE.CylinderGeometry(0.83, 0.83, 0.2, 64, 1, false, 0, Math.PI), gold);
      arc.rotation.z = Math.PI / 2; arc.position.set(x, 0.33, 0); g.add(arc);
    });
    const rim = rbox(2.58, 0.14, 1.62, 0.05, gold); rim.position.y = 0.33; g.add(rim);
    const lock = rbox(0.5, 0.6, 0.18, 0.08, gold); lock.position.set(0, 0.15, 0.82); g.add(lock);
    const hole = cyl(0.07, 0.07, 0.1, plastic("#2a1a0c")); hole.rotation.x = Math.PI / 2; hole.position.set(0, 0.18, 0.92); g.add(hole);
    [[1.05, -0.9, 1.15, 0.12], [1.55, -0.9, 0.85, -0.1], [1.32, -0.74, 1.05, 0.25], [-1.2, -0.9, 1.1, 0.08]].forEach(([x, y, z, r]) => {
      const c = cyl(0.26, 0.26, 0.08, gold); c.position.set(x, y, z); c.rotation.set(r, 0, r * 0.6); g.add(c);
    });
    const gem = mesh(new THREE.OctahedronGeometry(0.28), plastic("#2fe1ff", { metalness: 0.1, roughness: 0.1 }));
    gem.position.set(-1.55, -0.7, 0.9); gem.rotation.set(0.4, 0.5, 0); g.add(gem);
    g.rotation.set(0.32, -0.55, 0);
    return g;
  },
  // Racing: a little race car
  racing() {
    const g = new THREE.Group();
    const p = new THREE.Shape();
    p.moveTo(-1.7, 0.15); p.lineTo(-1.72, 0.6); p.lineTo(-1.2, 0.72); p.lineTo(-0.5, 0.74);
    p.bezierCurveTo(0.2, 0.74, 0.9, 0.56, 1.65, 0.32);
    p.bezierCurveTo(1.82, 0.27, 1.82, 0.1, 1.65, 0.08);
    p.lineTo(-1.6, 0.06); p.closePath();
    const body = ext(p, 1.3, 0.14, plastic("#ff3b4f"));
    g.add(body);
    const c = new THREE.Shape();
    c.moveTo(-0.95, 0.0); c.lineTo(-0.72, 0.42); c.lineTo(0.18, 0.42); c.lineTo(0.7, 0.0); c.closePath();
    const cab = ext(c, 1.0, 0.08, plastic("#16203d", { roughness: 0.08 }));
    cab.position.set(-0.22, 0.55, 0); g.add(cab);
    const stripe = rbox(3.2, 0.06, 0.32, 0.03, plastic("#ffffff")); stripe.position.set(0.05, 0.23, 0); stripe.rotation.z = -0.07; g.add(stripe);
    const wing = rbox(0.55, 0.1, 1.55, 0.04, plastic("#1b1d3a")); wing.position.set(-1.55, 0.62, 0); g.add(wing);
    [-0.45, 0.45].forEach((z) => { const post = rbox(0.12, 0.3, 0.1, 0.03, plastic("#1b1d3a")); post.position.set(-1.5, 0.45, z); g.add(post); });
    const rubber = plastic("#1a1a22", { roughness: 0.75, clearcoat: 0.2 }), rimM = metal("#e6ebf5");
    [[-1.05, 0.72], [-1.05, -0.72], [1.05, 0.72], [1.05, -0.72]].forEach(([x, z]) => {
      const w = cyl(0.4, 0.4, 0.34, rubber); w.rotation.x = Math.PI / 2; w.position.set(x, -0.25, z); g.add(w);
      const r = cyl(0.23, 0.23, 0.36, rimM); r.rotation.x = Math.PI / 2; r.position.set(x, -0.25, z); g.add(r);
    });
    const num = cyl(0.26, 0.26, 0.02, plastic("#ffffff")); num.rotation.x = Math.PI / 2; num.position.set(0.25, 0.0, 0.8); g.add(num);
    const one = text("1", 0.3, plastic("#ff3b4f"), 0.03); one.position.set(0.25, 0.0, 0.82); g.add(one);
    const lamp = rbox(0.12, 0.12, 0.3, 0.04, glow("#fff3b0", 1.2)); lamp.position.set(1.72, 0.2, 0.4); g.add(lamp);
    const lamp2 = lamp.clone(); lamp2.position.z = -0.4; g.add(lamp2);
    g.rotation.set(0.28, -0.62, 0);
    return g;
  },
  // Shooting: a bullseye target with a dart in the middle
  // Snake: a glossy striped toy snake in an S coil, eyes on the camera, a forked tongue and a red apple
  snake() {
    const g = new THREE.Group();
    const green = "#34d27a", yellow = "#ffd23f";
    const pts = [[1.45, 0.95, 0.1], [0.7, 1.15, 0.15], [-0.15, 0.85, 0.2], [-0.35, 0.15, 0.25], [0.35, -0.3, 0.25], [0.75, -0.95, 0.2], [0.05, -1.4, 0.1], [-0.85, -1.25, 0.0], [-1.35, -0.75, -0.05]].map((q) => new THREE.Vector3(...q));
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.5);
    const N = 16;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, r = 0.4 - 0.27 * Math.pow(i / (N - 1), 1.3);
      const sub = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, k) => curve.getPoint(t0 + ((t1 - t0) * k) / 5)));
      const mat = plastic(i % 2 ? yellow : green);
      g.add(mesh(new THREE.TubeGeometry(sub, 10, r, 32, false), mat));
      const cap = mesh(new THREE.SphereGeometry(r, 32, 20), mat); cap.position.copy(curve.getPoint(t1)); g.add(cap);
    }
    // the head: a rounded snout at the top of the coil, looking right
    const hp = curve.getPoint(0);
    const head = mesh(new THREE.SphereGeometry(0.5, 48, 32), plastic(green)); head.scale.set(1.3, 0.92, 1.0); head.position.set(hp.x + 0.28, hp.y + 0.05, hp.z + 0.05); g.add(head);
    for (const [dx, dz] of [[-0.02, 0.4], [0.36, 0.34]]) {
      const e = mesh(new THREE.SphereGeometry(0.17, 32, 20), plastic("#ffffff")); e.position.set(head.position.x + dx, head.position.y + 0.2, head.position.z + dz); g.add(e);
      const pu = mesh(new THREE.SphereGeometry(0.095, 24, 16), plastic("#14142a")); pu.position.set(e.position.x + 0.06, e.position.y + 0.01, e.position.z + 0.11); g.add(pu);
      const hi = mesh(new THREE.SphereGeometry(0.035, 12, 8), plastic("#ffffff")); hi.position.set(pu.position.x - 0.03, pu.position.y + 0.04, pu.position.z + 0.07); g.add(hi);
    }
    // a forked tongue
    const tongue = plastic("#ff3a5a");
    const t1 = rbox(0.34, 0.06, 0.06, 0.02, tongue); t1.position.set(head.position.x + 0.78, head.position.y - 0.12, head.position.z + 0.1); g.add(t1);
    for (const sgn of [-1, 1]) { const f = rbox(0.18, 0.05, 0.05, 0.02, tongue); f.position.set(t1.position.x + 0.22, t1.position.y + sgn * 0.05, t1.position.z); f.rotation.z = sgn * 0.5; g.add(f); }
    // an apple in front of the coil
    const ap = mesh(new THREE.SphereGeometry(0.34, 48, 32), plastic("#ff4d4d")); ap.scale.set(1, 0.92, 1); ap.position.set(1.45, -1.2, 0.35); g.add(ap);
    const st = cyl(0.03, 0.03, 0.18, plastic("#6b3a1f")); st.position.set(1.45, -0.84, 0.35); g.add(st);
    const leaf = mesh(new THREE.SphereGeometry(0.11, 24, 16), plastic("#3ee08f")); leaf.scale.set(1.6, 0.5, 0.8); leaf.position.set(1.58, -0.8, 0.35); leaf.rotation.z = 0.5; g.add(leaf);
    g.rotation.set(0.12, -0.32, 0);
    return g;
  },
  shoot() {
    const g = new THREE.Group();
    const disc = new THREE.Group();
    [[1.5, "#ff3b4f", 0.3], [1.2, "#f6f8ff", 0.36], [0.9, "#ff3b4f", 0.42], [0.6, "#f6f8ff", 0.48], [0.3, "#ff3b4f", 0.54]].forEach(([r, c, h]) => {
      const d = cyl(r, r, h, plastic(c)); d.position.y = h / 2; disc.add(d);
    });
    disc.rotation.x = Math.PI / 2; g.add(disc);
    const dart = new THREE.Group();
    const shaft = cyl(0.06, 0.06, 1.7, plastic("#2a2f55")); shaft.position.y = 0.85; dart.add(shaft);
    const tip = mesh(new THREE.ConeGeometry(0.1, 0.3, 32), metal("#dfe6f5")); tip.position.y = -0.1; tip.rotation.x = Math.PI; dart.add(tip);
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0.38, 0.1); f.lineTo(0.3, 0.55); f.lineTo(0, 0.5); f.closePath();
      const fin = ext(f, 0.03, 0.02, plastic("#ffc21a"), 3);
      const holder = new THREE.Group(); fin.position.set(0.2, 0, 0); holder.add(fin); holder.position.y = 1.5; holder.rotation.y = (k * Math.PI * 2) / 3; dart.add(holder);
    }
    dart.position.set(0, 0, 0.55); dart.rotation.set(1.05, 0, -0.55); g.add(dart);
    g.rotation.set(-0.15, -0.45, 0);
    return g;
  },
  // Puzzle: two jigsaw pieces
  puzzle() {
    const g = new THREE.Group();
    const piece = () => {
      const s = new THREE.Shape();
      s.moveTo(-0.8, -0.8); s.lineTo(0.8, -0.8); s.lineTo(0.8, -0.2);
      s.absarc(1.08, 0, 0.344, -2.52, 2.52, false);
      s.lineTo(0.8, 0.8); s.lineTo(0.2, 0.8);
      s.absarc(0, 1.08, 0.344, -0.95, -2.19, false);
      s.lineTo(-0.8, 0.8); s.lineTo(-0.8, 0.2);
      s.absarc(-0.52, 0, 0.344, 2.52, -2.52, true);
      s.lineTo(-0.8, -0.8);
      return s;
    };
    const a = ext(piece(), 0.42, 0.15, plastic("#3ee08f")); a.position.set(-0.55, -0.25, 0.25); a.rotation.z = 0.08; g.add(a);
    const b = ext(piece(), 0.42, 0.15, plastic("#2fb2ff")); b.position.set(0.95, 0.75, -0.35); b.rotation.set(0.1, -0.2, -0.35); g.add(b);
    g.rotation.set(-0.42, 0.42, 0);
    return g;
  },
  // Brain: a glowing light bulb (the bright idea)
  brain() {
    const g = new THREE.Group();
    const pts = [[0.42, 0], [0.46, 0.15], [0.62, 0.45], [0.95, 0.85], [1.06, 1.25], [0.98, 1.66], [0.75, 1.96], [0.4, 2.13], [0, 2.18]].map(([x, y]) => new THREE.Vector2(x, y));
    const bulb = mesh(new THREE.LatheGeometry(pts, 96), glow("#ffd43b", 0.75)); g.add(bulb);
    const fil = mesh(new THREE.TorusGeometry(0.22, 0.05, 16, 48, Math.PI * 1.4), glow("#fff7d0", 2)); fil.position.y = 1.15; fil.rotation.z = -0.7; g.add(fil);
    const silver = metal("#cfd6e6", { roughness: 0.3 });
    [0, -0.18, -0.36].forEach((y) => { const r = mesh(new THREE.TorusGeometry(0.43, 0.08, 24, 64), silver); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); });
    const neck = cyl(0.42, 0.42, 0.5, silver); neck.position.y = -0.18; g.add(neck);
    const cap = cyl(0.36, 0.2, 0.25, plastic("#2a2f55")); cap.position.y = -0.55; g.add(cap);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#ffcf3a", transparent: true, opacity: 0.55, depthWrite: false }));
    halo.scale.set(3.6, 3.6, 1); halo.position.set(0, 1.2, -0.6); g.add(halo);
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.15 + k * 0.175);
      const ray = rbox(0.5, 0.13, 0.13, 0.06, glow("#ffc21a", 1)); ray.position.set(Math.cos(a) * 1.85, 1.2 + Math.sin(a) * 1.85, 0); ray.rotation.z = a; g.add(ray);
    }
    g.rotation.set(0.1, -0.3, -0.12);
    return g;
  },
  // Card games: a fan of playing cards — a card back, a red King and the Ace of spades in front
  cards() {
    const g = new THREE.Group();
    const ink = plastic("#1b2033"), red = plastic("#e0263f"), ivory = plastic("#fbf6ea", { roughness: 0.28 });
    const spade = (k) => {
      const s = new THREE.Group();
      const h = ext(heart(k), 0.09, 0.05, ink); h.rotation.z = Math.PI; h.position.y = 0.28 * k; s.add(h); // ext() centres each shape
      const st = new THREE.Shape(); st.moveTo(-0.1 * k, -0.4 * k); st.lineTo(0.1 * k, -0.4 * k); st.quadraticCurveTo(0.12 * k, -1.2 * k, 0.42 * k, -1.45 * k); st.lineTo(-0.42 * k, -1.45 * k); st.quadraticCurveTo(-0.12 * k, -1.2 * k, -0.1 * k, -0.4 * k); st.closePath();
      const stem = ext(st, 0.09, 0.04, ink); stem.position.set(0, -0.92 * k, 0.012); s.add(stem);
      return s;
    };
    const face = (sym, letter, col, x, y, z, r) => {
      const c = new THREE.Group();
      c.add(rbox(1.36, 1.9, 0.1, 0.09, ivory));
      const t = text(letter, 0.34, col, 0.06); t.position.set(-0.43, 0.62, 0.08); c.add(t);
      const t2 = text(letter, 0.34, col, 0.06); t2.position.set(0.43, -0.62, 0.08); t2.rotation.z = Math.PI; c.add(t2);
      sym.position.z = 0.08; c.add(sym);
      c.position.set(x, y, z); c.rotation.z = r; g.add(c);
    };
    // the back: deep green with a gold frame
    const back = new THREE.Group();
    back.add(rbox(1.36, 1.9, 0.1, 0.09, plastic("#13704a")));
    const frame = rbox(1.1, 1.62, 0.04, 0.07, metal("#e9c46a")); frame.position.z = 0.04; back.add(frame);
    const inner = rbox(1.0, 1.52, 0.05, 0.06, plastic("#0e5a3b")); inner.position.z = 0.06; back.add(inner);
    const gem = ext(star(0.3, 0.14, 4), 0.06, 0.03, metal("#f3d98b")); gem.position.z = 0.09; back.add(gem);
    back.position.set(-0.9, 0.18, -0.36); back.rotation.z = 0.36; g.add(back);
    const hk = ext(heart(0.34), 0.09, 0.05, red);
    face(hk, "K", red, 0.02, 0.1, -0.16, 0.08);
    face(spade(0.33), "A", ink, 0.92, -0.08, 0.06, -0.26);
    g.rotation.set(-0.28, -0.32, 0.02);
    return g;
  },
  // Memory: a matching pair of cards and one face down
  memory() {
    const g = new THREE.Group();
    const card = (face, sym, symColor) => {
      const c = new THREE.Group();
      c.add(rbox(1.3, 1.8, 0.12, 0.08, plastic(face)));
      const s = sym === "heart" ? ext(heart(0.42), 0.08, 0.05, plastic(symColor)) : ext(star(0.5, 0.22), 0.08, 0.05, plastic(symColor));
      s.position.z = 0.1; c.add(s);
      return c;
    };
    const back = card("#5b4bff", "star", "#ffd43b"); back.position.set(-0.75, 0.15, -0.3); back.rotation.z = 0.32; g.add(back);
    const m1 = card("#f6f8ff", "heart", "#ff2d55"); m1.position.set(0.0, 0.0, 0); m1.rotation.z = 0.02; g.add(m1);
    const m2 = card("#f6f8ff", "heart", "#ff2d55"); m2.position.set(0.78, -0.1, 0.3); m2.rotation.z = -0.3; g.add(m2);
    g.rotation.set(-0.3, -0.35, 0);
    return g;
  },
  // Focus: a magnifying glass
  focus() {
    const g = new THREE.Group();
    const rim = mesh(new THREE.TorusGeometry(0.95, 0.17, 32, 96), plastic("#ff7a2a")); g.add(rim);
    const lens = cyl(0.92, 0.92, 0.08, new THREE.MeshPhysicalMaterial({ color: "#bfefff", emissive: "#5fc8ff", emissiveIntensity: 0.35, roughness: 0.05, transparent: true, opacity: 0.82, clearcoat: 1 }));
    lens.rotation.x = Math.PI / 2; g.add(lens);
    const shine = mesh(new THREE.TorusGeometry(0.62, 0.05, 16, 48, Math.PI * 0.45), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }));
    shine.position.z = 0.06; shine.rotation.z = Math.PI * 0.55; g.add(shine);
    const eye = ext(star(0.32, 0.14), 0.06, 0.04, glow("#ffd43b", 0.6)); eye.position.z = -0.1; g.add(eye);
    const handle = new THREE.Group();
    const neck = cyl(0.13, 0.13, 0.35, metal("#cfd6e6")); neck.position.y = -0.17; handle.add(neck);
    const grip = cyl(0.2, 0.17, 1.15, plastic("#2a2f55", { roughness: 0.45 })); grip.position.y = -0.9; handle.add(grip);
    const end = mesh(new THREE.SphereGeometry(0.2, 32, 16), plastic("#2a2f55")); end.position.y = -1.47; handle.add(end);
    handle.position.set(0.82, -0.82, 0); handle.rotation.z = Math.PI / 4; g.add(handle);
    g.rotation.set(-0.15, -0.4, 0.05);
    return g;
  },
  // Reflex: a lightning bolt with sparks
  reflex() {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(0.35, 1.7); s.lineTo(-0.95, -0.05); s.lineTo(-0.15, -0.05); s.lineTo(-0.5, -1.7); s.lineTo(0.95, 0.25); s.lineTo(0.15, 0.25); s.lineTo(0.6, 1.7); s.closePath();
    g.add(ext(s, 0.42, 0.16, plastic("#ffc21a", { emissive: "#ff8a1f", emissiveIntensity: 0.25 })));
    [[-1.05, 1.05, 0.12], [1.15, -0.95, 0.1], [1.25, 1.15, 0.08], [-1.2, -1.1, 0.09]].forEach(([x, y, r]) => {
      const sp = mesh(new THREE.SphereGeometry(r, 24, 16), glow("#fff1b8", 1.3)); sp.position.set(x, y, 0.2); g.add(sp);
    });
    g.rotation.set(-0.1, -0.42, 0.05);
    return g;
  },
  // Numbers: three number blocks
  numbers() {
    const g = new THREE.Group();
    const block = (n, c, x, y, z, r) => {
      const b = new THREE.Group();
      b.add(rbox(1.05, 1.05, 1.05, 0.16, plastic(c)));
      const t = text(String(n), 0.62, plastic("#ffffff"), 0.1); t.position.z = 0.55; b.add(t);
      b.position.set(x, y, z); b.rotation.y = r; g.add(b);
    };
    block(1, "#ff4d6d", -0.62, -0.55, 0.1, 0.12);
    block(2, "#2fb2ff", 0.6, -0.55, -0.05, -0.15);
    block(3, "#3ee08f", 0.0, 0.52, 0.0, 0.05);
    g.rotation.set(0.22, -0.4, 0);
    return g;
  },
};

// ---------------------------------------------------------------- a soft contact shadow
const shadowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d"), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, "rgba(0,0,0,0.55)"); gr.addColorStop(0.55, "rgba(0,0,0,0.22)"); gr.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();

const glowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d"), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.35, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();

window.renderIcon = (id) => {
  const scene = new THREE.Scene();
  scene.environment = env;
  const key = new THREE.DirectionalLight(0xffffff, 1.35); key.position.set(3, 6, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.2); rim.position.set(-5, 3, -4); scene.add(rim);
  const warm = new THREE.DirectionalLight(0xffc89a, 0.4); warm.position.set(4, -1, 3); scene.add(warm);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a3555, 0.35));
  const model = MODELS[id]();
  const holder = new THREE.Group(); holder.add(model); scene.add(holder);
  // centre the model and put the shadow under it
  const box = new THREE.Box3().setFromObject(holder), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  holder.position.sub(c);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set(size.x * 1.15, Math.max(size.z, size.x * 0.55) * 1.2, 1); sh.position.y = -size.y / 2 - 0.05; scene.add(sh);
  // frame it: a camera a little above, the model filling ~80% of the square
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const r = Math.max(size.x, size.y * 1.05, size.z) * 0.62;
  const dist = r / Math.sin(THREE.MathUtils.degToRad(13)) * 0.95;
  const elev = THREE.MathUtils.degToRad(14);
  cam.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
  cam.lookAt(0, -size.y * 0.04, 0);
  renderer.render(scene, cam);
  return renderer.domElement.toDataURL("image/png");
};
window.ICONS = Object.keys(MODELS);
window.ready = true;
