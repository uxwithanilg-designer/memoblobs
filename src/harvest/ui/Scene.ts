// The Blade Harvest stage in 3D (three.js). Produce is tossed up in front of a sunset orchard backdrop; swipe to cut.
// A cut splits the model into two real halves (each clipped by the cut plane, with a flesh-coloured cut face) that
// tumble apart, with a juice burst and a splat on the wall behind. A glowing blade trail follows the finger. The camera
// is cinematic: a sweeping intro, a slow drift while playing, a slow-motion punch-in on big combos, a close-up on a
// thorn bomb, and a pull-back when the stage is won. The game clock lives here (sliced / missed / bomb events go to the
// app); a bot mode (for the card clip and QA) slices like a good player and steers clear of bombs.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { antialiasFor, autoQuality, FrameGovernor, pixelRatioFor } from "@/lib/perf";
import { fallTime, isFood, posAt, radiusOf, segDist, SCALE, type Kind, type Throw, type Wave } from "../engine";
import { capTexture, makeModel, type Model } from "./produce";

export type SceneEvent =
  | { e: "slice"; kind: Kind; x: number; y: number; combo: number; hits?: number }
  | { e: "miss"; kind: Kind }
  | { e: "bomb" }
  | { e: "frost" } | { e: "frenzy" }
  | { e: "combo"; n: number; x: number; y: number }
  | { e: "end" };
export type SceneSound = "whoosh" | "slice" | "splat" | "toss" | "bomb" | "fuse" | "frost" | "frenzy" | "gold" | "combo";
export interface SceneHooks { canPlay: () => boolean; event: (e: SceneEvent) => void; sound: (s: SceneSound, pan: number, n?: number) => void; shield: () => boolean }

interface Live { th: Throw; m: THREE.Group; r: number; flesh: string; juice: string; seeds?: string; hits: number; done: boolean; spin: THREE.Vector3; idx: number }
interface Half { g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; local: THREE.Plane; world: THREE.Plane; mats: THREE.Material[]; t: number }
const TRAIL = 18, HALF_W = 4.6, TOP = 7.2;

function blobTex() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.beginPath(); g.arc(64, 64, 34, 0, Math.PI * 2); g.fill();
  for (let k = 0; k < 14; k++) { const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 26; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 4 + Math.random() * 9, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); return t;
}

export class HarvestScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  private root = new THREE.Group();
  private wave: Wave | null = null;
  /** one built model per kind: live items are clones (shared geometry and materials) */
  private templates = new Map<Kind, Model>();
  private next = 0;                     // next throw to launch
  private live: Live[] = [];
  private halves: Half[] = [];
  private drops: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  private dropPool: THREE.Mesh[] = [];
  private splats: { m: THREE.Mesh; t: number }[] = [];
  private splatPool: THREE.Mesh[] = [];
  private blob = blobTex();
  private t = 0; private speed = 1; private slowUntil = 0; private slowTo = 1;
  private frostUntil = 0;
  private running = false; private ended = false;
  // the blade
  private trailPts: { x: number; y: number; t: number }[] = [];
  private trailGeo = new THREE.BufferGeometry(); private trailPos = new Float32Array(TRAIL * 2 * 3); private trailCol = new Float32Array(TRAIL * 2 * 3);
  private trail: THREE.Mesh;
  private pointer: { x: number; y: number } | null = null;
  private comboN = 0; private comboT = 0; private comboAt = { x: 0, y: 0 };
  // camera
  private camBase = new THREE.Vector3(0, 0.4, 16); private camLook = new THREE.Vector3(0, 0.2, 0);
  private punch = 0; private punchAt = new THREE.Vector3(); private introT = 0; private outroT = -1; private shake = 0;
  private bombAt: THREE.Vector3 | null = null;
  bot = false; private botP = { x: 0, y: -2 }; private botTarget: Live | null = null; private botWait = 0;
  private w = 1; private h = 1;
  private raf = 0; private last = 0; private disposed = false; private visible = true;
  private ro: ResizeObserver; private io: IntersectionObserver; private gov: FrameGovernor;
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); private hit = new THREE.Vector3();
  private tmp = { x: 0, y: 0 }; private tmp2 = { x: 0, y: 0 }; private botFrom = { x: 0, y: 0 }; private v3 = new THREE.Vector3(); private q = new THREE.Quaternion();

  constructor(private el: HTMLElement, private hooks: SceneHooks) {
    const q = autoQuality();
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(q), alpha: true, powerPreference: "high-performance", stencil: false });
    const pr = pixelRatioFor(q);
    this.renderer.setPixelRatio(pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.localClippingEnabled = true;
    el.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { display: "block", touchAction: "none", width: "100%", height: "100%" });
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6a4a6a, 1.3));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.6); key.position.set(-4, 6, 9); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffa86a, 0.9); rim.position.set(5, 2, -4); this.scene.add(rim);
    this.scene.add(this.root);
    // a wooden market counter along the bottom, with crates, for depth (the produce is tossed up from behind it)
    const wood = new THREE.MeshStandardMaterial({ color: "#8a5a32", roughness: 0.8 });
    const counter = new THREE.Mesh(new RoundedBoxGeometry(HALF_W * 2 + 4, 1.4, 2.2, 3, 0.18), wood); counter.position.set(0, -TOP - 0.2, 0.6); this.root.add(counter);
    const top = new THREE.Mesh(new RoundedBoxGeometry(HALF_W * 2 + 4.4, 0.24, 2.6, 2, 0.1), new THREE.MeshStandardMaterial({ color: "#c8925a", roughness: 0.6 })); top.position.set(0, -TOP + 0.55, 0.7); this.root.add(top);
    for (const x of [-HALF_W - 0.4, HALF_W + 0.4]) { const crate = new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.2, 1.2, 2, 0.08), new THREE.MeshStandardMaterial({ color: "#b07a42", roughness: 0.9 })); crate.position.set(x, -TOP + 1.25, -0.6); crate.rotation.y = x < 0 ? 0.3 : -0.25; this.root.add(crate); }
    // the blade trail: a ribbon strip updated in place
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    this.trailGeo.setAttribute("color", new THREE.BufferAttribute(this.trailCol, 3));
    const idx: number[] = []; for (let k = 0; k < TRAIL - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.trailGeo.setIndex(idx);
    this.trail = new THREE.Mesh(this.trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.trail.frustumCulled = false; this.trail.renderOrder = 10; this.root.add(this.trail);
    for (let k = 0; k < 80; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: "#fff" })); m.visible = false; this.root.add(m); this.dropPool.push(m); }
    for (let k = 0; k < 24; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false, opacity: 0.7 })); m.visible = false; m.position.z = -3.5; this.root.add(m); this.splatPool.push(m); }
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(pr * k); this.resize(); });
    const cv = this.renderer.domElement;
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); this.pointer = this.toWorld(e.clientX, e.clientY); this.trailPts.length = 0; });
    cv.addEventListener("pointermove", (e) => { if (!this.pointer) return; const p = this.toWorld(e.clientX, e.clientY); if (p) this.swipe(this.pointer, p); this.pointer = p; });
    const up = () => { this.pointer = null; };
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); }); this.io.observe(el);
    document.addEventListener("visibilitychange", this.kick);
    this.resize();
  }

  // ------------------------------------------------------------ layout
  private resize() {
    this.w = this.el.clientWidth || 360; this.h = this.el.clientHeight || 640;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    // fit the play area (−HALF_W…HALF_W across, −TOP…TOP up) in view
    const vf = (this.camera.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * this.camera.aspect);
    // tosses peak at most 0.8·TOP, so the view only needs ~−5.6…6.4 up: closer camera, bigger produce on wide screens
    const dist = Math.max((HALF_W + 0.3) / Math.tan(hf / 2), 6.0 / Math.tan(vf / 2));
    this.camBase.set(0, 0.4, dist);
    this.camera.updateProjectionMatrix();
    this.kick();
  }
  private toWorld(cx: number, cy: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return null;
    return { x: this.hit.x, y: this.hit.y };
  }
  private panOf(x: number) { return Math.max(-0.85, Math.min(0.85, x / HALF_W)); }

  // ------------------------------------------------------------ a stage
  start(wave: Wave) {
    this.clear();
    this.prepare(wave);   // (normally done already by load())
    this.wave = wave; this.next = 0; this.t = -1.4; this.running = true; this.ended = false;
    this.speed = 1; this.slowUntil = 0; this.frostUntil = 0; this.comboN = 0; this.introT = 0; this.outroT = -1; this.bombAt = null; this.punch = 0;
    this.kick();
  }
  stop() { this.running = false; }
  /** build every kind this wave throws once, and compile all its shaders (whole and clipped) up front: no hitch the
   *  first time a kind flies or is cut */
  /** get a stage ready while its goal card shows */
  load(wave: Wave) { this.prepare(wave); }
  private prepare(wave: Wave) {
    const warm = new THREE.Group();
    const dummy = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
    for (const th of wave.throws) {
      if (this.templates.has(th.kind)) continue;
      const md = makeModel(th.kind); md.g.scale.setScalar(SCALE); this.templates.set(th.kind, md);
      const a = md.g.clone(true), b = md.g.clone(true);
      b.traverse((o) => { if (o instanceof THREE.Mesh) { const m = (o.material as THREE.Material).clone(); m.clippingPlanes = [dummy]; m.side = THREE.DoubleSide; o.material = m; } });
      const cap = new THREE.Mesh(new THREE.CircleGeometry(0.3, 8), new THREE.MeshStandardMaterial({ map: capTexture(md.flesh, md.seeds), transparent: true }));
      warm.add(a, b, cap);
    }
    if (!warm.children.length) return;
    warm.position.set(0, -60, 0);
    this.root.add(warm);
    this.renderer.compile(this.scene, this.camera);
    this.root.remove(warm);
  }
  private clear() {
    for (const l of this.live) this.root.remove(l.m);
    for (const h of this.halves) { this.root.remove(h.g); for (const m of h.mats) m.dispose(); }
    for (const d of this.drops) d.m.visible = false;
    for (const s of this.splats) s.m.visible = false;
    this.live = []; this.halves = []; this.drops = []; this.splats = [];
  }
  /** the stage was won: a slow pull-back */
  outro() { this.outroT = 0; this.running = false; this.kick(); }
  get time() { return this.t; }
  /** the frost booster: time runs at half speed for a while */
  frostNow(ms = 5000) { this.frostUntil = performance.now() + ms; this.hooks.sound("frost", 0); this.kick(); }

  // ------------------------------------------------------------ slicing
  private swipe(a: { x: number; y: number }, b: { x: number; y: number }) {
    const now = performance.now();
    const tp = this.trailPts.length >= TRAIL ? this.trailPts.shift()! : { x: 0, y: 0, t: 0 }; tp.x = b.x; tp.y = b.y; tp.t = now; this.trailPts.push(tp);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 0.5 && Math.random() < 0.25) this.hooks.sound("whoosh", this.panOf(b.x));
    if (!this.running || !this.hooks.canPlay() || len < 0.04) { this.kick(); return; }
    for (const l of this.live) {
      if (l.done) continue;
      posAt(l.th, this.wave!.g, this.t, this.tmp);
      if (segDist(this.tmp.x, this.tmp.y, a.x, a.y, b.x, b.y) > l.r + 0.08) continue;
      this.cut(l, a, b);
    }
    this.kick();
  }
  private cut(l: Live, a: { x: number; y: number }, b: { x: number; y: number }) {
    const k = l.th.kind;
    const p = posAt(l.th, this.wave!.g, this.t, { x: 0, y: 0 });
    if (k === "bomb" && this.hooks.shield()) {
      // a shield takes the hit: the bomb pops harmlessly
      l.done = true; this.root.remove(l.m); this.juice(p.x, p.y, "#8ad8ff", 20); this.shake = 0.4; this.hooks.sound("frost", this.panOf(p.x)); return;
    }
    if (k === "bomb") { l.done = true; this.bombAt = new THREE.Vector3(p.x, p.y, 0); this.slow(0.12, 1300); this.shake = 1; this.hooks.sound("bomb", this.panOf(p.x)); this.hooks.event({ e: "bomb" }); this.running = false; return; }
    if (k === "gold") {
      // the gold pumpkin takes five slices before it splits
      l.hits++; this.juice(p.x, p.y, l.juice, 8); this.hooks.sound("gold", this.panOf(p.x), l.hits);
      this.hooks.event({ e: "slice", kind: k, x: p.x, y: p.y, combo: 1, hits: l.hits });
      l.m.scale.setScalar(SCALE * 1.15); l.th.vy *= 0.6;
      if (l.hits < 5) return;
    }
    l.done = true;
    // the cut direction (the swipe), split the model into two clipped halves
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
    const n = new THREE.Vector3(-dy / L, dx / L, 0); // the plane's normal: across the swipe
    this.split(l, n);
    this.juice(p.x, p.y, l.juice, 16);
    this.splat(p.x, p.y, l.juice);
    this.hooks.sound("slice", this.panOf(p.x));
    if (k === "frost") { this.frostUntil = performance.now() + 4500; this.hooks.sound("frost", 0); this.hooks.event({ e: "frost" }); }
    if (k === "frenzy") { this.hooks.sound("frenzy", 0); this.hooks.event({ e: "frenzy" }); }
    // combos: everything cut within a short moment of the same swipe
    const now = performance.now();
    if (now - this.comboT < 230) this.comboN++; else this.comboN = 1;
    this.comboT = now; this.comboAt.x = p.x; this.comboAt.y = p.y;
    this.hooks.event({ e: "slice", kind: k, x: p.x, y: p.y, combo: this.comboN });
  }
  private split(l: Live, nWorld: THREE.Vector3) {
    l.m.updateMatrixWorld(true);
    // the cut plane in the item's own frame (through its centre)
    this.q.copy(l.m.quaternion).invert();
    const nLocal = nWorld.clone().applyQuaternion(this.q).normalize();
    const cap = capTexture(l.flesh, l.seeds);
    for (const side of [1, -1]) {
      const g = l.m.clone(true);
      const local = new THREE.Plane(nLocal.clone().multiplyScalar(-side), 0);
      const world = new THREE.Plane();
      const mats: THREE.Material[] = [];
      g.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = (o.material as THREE.Material).clone(); m.clippingPlanes = [world]; m.side = THREE.DoubleSide; o.material = m; mats.push(m);
      });
      // the cut face: a flesh disc on the plane, facing out of this half
      const capM = new THREE.MeshStandardMaterial({ map: cap, roughness: 0.55, transparent: true });
      const disc = new THREE.Mesh(new THREE.CircleGeometry((l.r / SCALE) * 0.92, 28), capM);
      disc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nLocal.clone().multiplyScalar(side));
      g.add(disc); mats.push(capM);
      g.position.copy(l.m.position); g.quaternion.copy(l.m.quaternion);
      this.root.add(g);
      const d = posAt(l.th, this.wave!.g, this.t + 0.02, { x: 0, y: 0 }), p0 = posAt(l.th, this.wave!.g, this.t, { x: 0, y: 0 });
      const v = new THREE.Vector3((d.x - p0.x) / 0.02, (d.y - p0.y) / 0.02, 0).multiplyScalar(0.5).addScaledVector(nWorld, side * 2.2);
      this.halves.push({ g, v, w: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, side * 5), local, world, mats, t: 0 });
    }
    this.root.remove(l.m);
  }
  private juice(x: number, y: number, col: string, n: number) {
    for (let k = 0; k < n; k++) {
      const m = this.dropPool.find((d) => !d.visible); if (!m) return;
      (m.material as THREE.MeshBasicMaterial).color.set(col); m.visible = true; m.position.set(x, y, 0.3); m.scale.setScalar(0.6 + Math.random() * 1.2);
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
      this.drops.push({ m, v: new THREE.Vector3(Math.cos(a) * s, Math.sin(a) * s + 2, (Math.random() - 0.2) * 2), life: 0.5 + Math.random() * 0.4 });
    }
  }
  private splat(x: number, y: number, col: string) {
    const m = this.splatPool.find((s) => !s.visible) ?? this.splats.shift()?.m; if (!m) return;
    (m.material as THREE.MeshBasicMaterial).color.set(col); (m.material as THREE.MeshBasicMaterial).opacity = 0.75;
    m.visible = true; m.position.set(x * 1.15, y * 1.15, -3.5); m.rotation.z = Math.random() * 6; m.scale.setScalar(0.8 + Math.random() * 0.8);
    this.splats.push({ m, t: performance.now() });
    this.hooks.sound("splat", this.panOf(x));
  }
  private slow(to: number, ms: number) { this.slowTo = to; this.slowUntil = performance.now() + ms; }

  // ------------------------------------------------------------ bot (card clip, QA)
  private botStep(dt: number) {
    const w = this.wave; if (!w || !this.running) return;
    const g = w.g;
    // the best target: a food item high enough, not near a bomb, closest to the blade
    if (!this.botTarget || this.botTarget.done) {
      this.botTarget = null; let bd = Infinity;
      for (const l of this.live) {
        if (l.done || !isFood(l.th.kind)) continue;
        const p = posAt(l.th, g, this.t, this.tmp); if (p.y < -TOP * 0.55) continue;
        let safe = true;
        for (const o of this.live) { if (o.done || o.th.kind !== "bomb") continue; const q = posAt(o.th, g, this.t, this.tmp2); if (Math.hypot(q.x - p.x, q.y - p.y) < 1.6) safe = false; }
        if (!safe) continue;
        const d = Math.hypot(p.x - this.botP.x, p.y - this.botP.y);
        if (d < bd) { bd = d; this.botTarget = l; }
      }
    }
    const tgt = this.botTarget; if (!tgt) { this.botWait += dt; if (this.botWait > 0.6) this.trailPts.length = 0; return; }
    this.botWait = 0;
    // aim a little ahead of the item and swing through it
    const p = posAt(tgt.th, g, this.t + 0.08, this.tmp2);
    const from = this.botFrom; from.x = this.botP.x; from.y = this.botP.y;
    const dx = p.x - this.botP.x + (p.x > this.botP.x ? 0.6 : -0.6), dy = p.y - this.botP.y, L = Math.hypot(dx, dy);
    const step = Math.min(L, 26 * dt);
    this.botP.x += (dx / (L || 1)) * step; this.botP.y += (dy / (L || 1)) * step;
    this.swipe(from, this.botP);
  }

  // ------------------------------------------------------------ loop
  // one loop only: a kick from inside a frame (a swipe, a slice) must not start a second one
  private inFrame = false; private again = false;
  private kick = () => { if (this.inFrame) { this.again = true; return; } if (!this.raf && !this.disposed && this.visible && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } };
  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    this.inFrame = true; this.again = false;
    const rdt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
    // time: slow motion (combos, bombs) and frost
    const target = now < this.slowUntil ? this.slowTo : now < this.frostUntil ? 0.5 : 1;
    this.speed += (target - this.speed) * Math.min(1, rdt * 10);
    const dt = rdt * this.speed;
    const w = this.wave;
    if (w && this.running && this.hooks.canPlay()) {
      this.t += dt;
      // launch what's due
      while (this.next < w.throws.length && w.throws[this.next].t <= this.t) {
        const th = w.throws[this.next];
        const md = this.templates.get(th.kind) ?? makeModel(th.kind);
        const m = md.g.clone(true);
        this.root.add(m);
        this.live.push({ th, m, r: radiusOf(th.kind), flesh: md.flesh, juice: md.juice, seeds: md.seeds, hits: 0, done: false, spin: new THREE.Vector3(th.spin * 0.6, th.spin, th.spin * 0.3), idx: this.next });
        this.hooks.sound(th.kind === "bomb" ? "fuse" : "toss", this.panOf(th.x));
        this.next++;
      }
      // move the live items; the ones that fell back down unsliced are misses
      for (let k = this.live.length - 1; k >= 0; k--) {
        const l = this.live[k];
        if (l.done) { this.live.splice(k, 1); continue; }
        posAt(l.th, w.g, this.t, this.tmp);
        l.m.position.set(this.tmp.x, this.tmp.y, 0);
        l.m.rotation.x += l.spin.x * dt; l.m.rotation.y += l.spin.y * dt; l.m.rotation.z += l.spin.z * dt * 0.3;
        if (l.m.scale.x > SCALE) l.m.scale.setScalar(Math.max(SCALE, l.m.scale.x - dt * 2));
        if (this.t > fallTime(l.th, w.g, -TOP - 1.5)) { this.root.remove(l.m); this.live.splice(k, 1); if (isFood(l.th.kind)) this.hooks.event({ e: "miss", kind: l.th.kind }); }
      }
      if (this.comboN >= 3 && now - this.comboT > 240) { this.hooks.event({ e: "combo", n: this.comboN, x: this.comboAt.x, y: this.comboAt.y }); this.hooks.sound("combo", this.panOf(this.comboAt.x), this.comboN); this.punch = 1; this.punchAt.set(this.comboAt.x, this.comboAt.y, 0); this.slow(0.35, 380); this.comboN = 0; }
      if (this.next >= w.throws.length && !this.live.length && !this.ended) { this.ended = true; this.hooks.event({ e: "end" }); }
      if (this.bot) this.botStep(dt);
    }
    // halves tumble apart under gravity, clipped by their moving planes
    const g = w ? w.g : 10;
    for (let k = this.halves.length - 1; k >= 0; k--) {
      const h = this.halves[k];
      h.t += dt; h.v.y -= g * dt; h.g.position.addScaledVector(h.v, dt);
      h.g.rotation.x += h.w.x * dt; h.g.rotation.y += h.w.y * dt; h.g.rotation.z += h.w.z * dt;
      h.g.updateMatrixWorld(true); h.world.copy(h.local).applyMatrix4(h.g.matrixWorld);
      if (h.g.position.y < -TOP - 3 || h.t > 4) { this.root.remove(h.g); for (const m of h.mats) m.dispose(); this.halves.splice(k, 1); }
    }
    for (let k = this.drops.length - 1; k >= 0; k--) { const d = this.drops[k]; d.v.y -= 14 * dt; d.m.position.addScaledVector(d.v, dt); d.life -= dt; if (d.life <= 0) { d.m.visible = false; this.drops.splice(k, 1); } }
    for (let k = this.splats.length - 1; k >= 0; k--) { const s = this.splats[k], age = (now - s.t) / 1000; const mm = s.m.material as THREE.MeshBasicMaterial; mm.opacity = Math.max(0, 0.75 - age * 0.22); s.m.position.y -= rdt * 0.08; if (age > 3.4) { s.m.visible = false; this.splats.splice(k, 1); } }
    this.updateTrail(now);
    this.updateCamera(now, rdt);
    this.renderer.render(this.scene, this.camera);
    const moving = this.running || this.halves.length > 0 || this.drops.length > 0 || this.splats.length > 0 || this.trailPts.length > 0 || this.outroT >= 0 || this.introT < 1.6 || !!this.bombAt;
    this.inFrame = false;
    if ((moving || this.again) && !this.raf) this.raf = requestAnimationFrame(this.frame);
  };
  private updateTrail(now: number) {
    // forget points older than a moment; the ribbon tapers from the newest point back
    while (this.trailPts.length && now - this.trailPts[0].t > 140) this.trailPts.shift();
    const n = this.trailPts.length;
    for (let k = 0; k < TRAIL; k++) {
      const p = this.trailPts[Math.min(n - 1, Math.max(0, n - TRAIL + k))];
      const i = k * 6;
      if (!p || n < 2) { this.trailPos.fill(0, i, i + 6); this.trailCol.fill(0, i, i + 6); continue; }
      const q = this.trailPts[Math.max(0, Math.min(n - 1, n - TRAIL + k - 1))] ?? p;
      const dx = p.x - q.x, dy = p.y - q.y, L = Math.hypot(dx, dy) || 1;
      const age = k / (TRAIL - 1), wdt = 0.02 + age * 0.13;
      const nx = (-dy / L) * wdt, ny = (dx / L) * wdt;
      this.trailPos[i] = p.x + nx; this.trailPos[i + 1] = p.y + ny; this.trailPos[i + 2] = 1;
      this.trailPos[i + 3] = p.x - nx; this.trailPos[i + 4] = p.y - ny; this.trailPos[i + 5] = 1;
      const c = age * age;
      this.trailCol[i] = c * 0.85; this.trailCol[i + 1] = c * 0.95; this.trailCol[i + 2] = c; this.trailCol[i + 3] = c * 0.85; this.trailCol[i + 4] = c * 0.95; this.trailCol[i + 5] = c;
    }
    this.trailGeo.attributes.position.needsUpdate = true; this.trailGeo.attributes.color.needsUpdate = true;
  }
  private updateCamera(now: number, dt: number) {
    const cam = this.camera;
    // the intro: a sweep from high and wide down to the stage
    this.introT += dt;
    const iu = Math.min(1, this.introT / 1.6), ie = 1 - Math.pow(1 - iu, 3);
    cam.position.set(this.camBase.x + (1 - ie) * 5, this.camBase.y + (1 - ie) * 6, this.camBase.z + (1 - ie) * 6);
    // a slow drift while playing
    cam.position.x += Math.sin(now / 3100) * 0.35; cam.position.y += Math.sin(now / 2300) * 0.2;
    this.v3.copy(this.camLook);
    // combo punch-in: a quick dolly toward the combo
    if (this.punch > 0.001) { this.punch = Math.max(0, this.punch - dt * 1.6); const k = Math.sin(this.punch * Math.PI) * 0.22; cam.position.lerp(this.v3.set(this.punchAt.x, this.punchAt.y, cam.position.z * 0.7), k); this.v3.copy(this.camLook).lerp(this.punchAt, k * 0.8); }
    // a thorn bomb: a slow close-up on it
    if (this.bombAt) { cam.position.lerp(this.v3.set(this.bombAt.x, this.bombAt.y, 7), 0.06); this.v3.copy(this.bombAt); }
    // the win: a gentle pull-back
    if (this.outroT >= 0) { this.outroT += dt; cam.position.z += Math.min(1, this.outroT / 1.5) * 3; cam.position.y += Math.min(1, this.outroT / 1.5) * 1.2; if (this.outroT > 2.5) this.outroT = -1; }
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.5); cam.position.x += (Math.random() - 0.5) * this.shake * 0.5; cam.position.y += (Math.random() - 0.5) * this.shake * 0.5; }
    cam.lookAt(this.v3);
  }

  /** screen position of a world point (QA) */
  screenOf(x: number, y: number) { this.v3.set(x, y, 0).project(this.camera); return { x: (this.v3.x * 0.5 + 0.5) * this.w, y: (-this.v3.y * 0.5 + 0.5) * this.h }; }
  liveItems() { return this.live.filter((l) => !l.done).map((l) => ({ kind: l.th.kind, ...posAt(l.th, this.wave!.g, this.t, { x: 0, y: 0 }) })); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.gov.dispose();
    this.ro.disconnect(); this.io.disconnect();
    document.removeEventListener("visibilitychange", this.kick);
    this.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
