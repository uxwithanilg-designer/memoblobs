// The Chop Hop stage in 3D (three.js). A long white countertop track runs through a pastel world; the knife flips along
// it (the physics is engine.ts, stepped at a fixed 120 Hz), slicing everything it passes into two real halves (each
// clipped by the blade's plane, with a flesh-coloured cut face) that fall apart with a juice burst. Pink crystal spikes,
// gaps, steps and pillar hops stand in the way; the finale is a row of multiplier pads. The camera is cinematic: a
// fly-over of the whole stage from the pads back to the start, a smooth follow that pulls back on high hops, a slow-
// motion side shot over the pads, a punch-in when the knife lands on one, and a slow close-up when a spike is hit.
// A bot (card clip, QA) plans its taps with the same physics and goes for the big multipliers.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { antialiasFor, autoQuality, FrameGovernor, pixelRatioFor, shadowsFor } from "@/lib/perf";
import { DT, Grid, KNIFE, PLANS, runPlan, startKnife, step, tap, tipX, tipY, cloneKnife, type Box, type Ev, type Knife, type Level } from "../engine";
import type { World, Prop } from "../stage";
import { capTex, KNIVES, makeItem, makeKnife, type Model } from "./models";

export type SceneEvent =
  | { e: "slice"; coins: number; x: number; y: number }
  | { e: "dead"; why: "spike" | "fall" }
  | { e: "finish"; mult: number }
  | { e: "line" }
  | { e: "progress"; f: number };
export type SceneSound = "flip" | "air" | "slice" | "stick" | "clank" | "spike" | "fall" | "pad" | "line" | "cash";
export interface SceneHooks { canPlay: () => boolean; event: (e: SceneEvent) => void; sound: (s: SceneSound, pan: number, n?: number) => void }

interface ItemView { box: Box; m: THREE.Group; md: Model; done: boolean }
interface Half { g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; local: THREE.Plane; world: THREE.Plane; mats: THREE.Material[]; t: number }
const TRAIL = 14;

function skyTex(top: string, bottom: string) {
  const c = document.createElement("canvas"); c.width = 4; c.height = 256;
  const g = c.getContext("2d")!; const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTex(text: string, bg: string, fg = "#ffffff") {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const g = c.getContext("2d")!; g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
  g.font = "900 78px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 10; g.strokeStyle = "rgba(0,0,0,.25)"; g.strokeText(text, 128, 70); g.fillStyle = fg; g.fillText(text, 128, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const PAD_COLS = ["#5ad0ff", "#5ae08a", "#ffd23a", "#ff9a3a", "#ff5a8a", "#b05aff", "#ff3a3a"];

export class ChopScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 260);
  private world = new THREE.Group();   // the stage's meshes (rebuilt per stage)
  private level: Level | null = null; private grid: Grid | null = null;
  private k: Knife | null = null; private cut = new Set<number>();
  private saved: { k: Knife; cut: Set<number> } | null = null;  // the last place the knife stuck (revive)
  private knife = new THREE.Group(); private skinId = "";
  private items = new Map<number, ItemView>();
  private halves: Half[] = [];
  private drops: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  private dropPool: THREE.Mesh[] = [];
  private confetti: THREE.InstancedMesh; private conf: { p: THREE.Vector3; v: THREE.Vector3; r: number; life: number }[] = [];
  private trailPts: THREE.Vector3[] = []; private trailN = 0;
  private trailGeo = new THREE.BufferGeometry(); private trailPos = new Float32Array(TRAIL * 2 * 3); private trailCol = new Float32Array(TRAIL * 2 * 3);
  private sun: THREE.DirectionalLight;
  private shadows: boolean;
  // play state
  private running = false; private acc = 0; private speed = 1; private slowTo = 1; private slowUntil = 0;
  private passedLine = false; private ended = false; private lastProg = 0; private lastClank = 0;
  // camera
  private camLook = new THREE.Vector3(); private camPos = new THREE.Vector3(); private followY = 0; private lastTop = 0;
  private introT = 99; private introLen = 2.6; private shake = 0; private punch = 0; private deadAt: THREE.Vector3 | null = null;
  bot = false; private botPlan: number[] | null = null; private botI = 0; private botT0 = 0; private botWait = 0;
  private w = 1; private h = 1;
  private raf = 0; private last = 0; private disposed = false; private visible = true;
  private ro: ResizeObserver; private io: IntersectionObserver; private gov: FrameGovernor;
  private v3 = new THREE.Vector3(); private v3b = new THREE.Vector3(); private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private col = new THREE.Color();
  private onEv = (e: Ev) => this.handle(e);

  constructor(private el: HTMLElement, private hooks: SceneHooks) {
    const q = autoQuality();
    this.shadows = shadowsFor(q);
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(q), powerPreference: "high-performance", stencil: false });
    const pr = pixelRatioFor(q);
    this.renderer.setPixelRatio(pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = this.shadows; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { display: "block", touchAction: "none", width: "100%", height: "100%" });
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9aaa, 1.25));
    this.sun = new THREE.DirectionalLight(0xfff4e0, 1.7); this.sun.position.set(-6, 14, 10);
    if (this.shadows) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); const c = this.sun.shadow.camera; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; c.near = 1; c.far = 40; this.sun.shadow.bias = -0.0015; }
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.world);
    // the knife trail: a ribbon from the tip's recent positions
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    this.trailGeo.setAttribute("color", new THREE.BufferAttribute(this.trailCol, 3));
    const idx: number[] = []; for (let k = 0; k < TRAIL - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.trailGeo.setIndex(idx);
    const trail = new THREE.Mesh(this.trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    trail.frustumCulled = false; trail.renderOrder = 10; this.scene.add(trail);
    for (let k = 0; k < TRAIL; k++) this.trailPts.push(new THREE.Vector3());
    for (let k = 0; k < 90; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 4), new THREE.MeshBasicMaterial({ color: "#fff" })); m.visible = false; this.scene.add(m); this.dropPool.push(m); }
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 120);
    this.confetti.count = 0; this.confetti.frustumCulled = false; this.scene.add(this.confetti);
    this.scene.add(this.knife);
    this.gov = new FrameGovernor((k) => { this.renderer.setPixelRatio(pr * k); this.resize(); });
    const cv = this.renderer.domElement;
    cv.addEventListener("pointerdown", (e) => { e.preventDefault(); this.press(); });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.kick(); }); this.io.observe(el);
    document.addEventListener("visibilitychange", this.kick);
    this.resize();
  }

  private resize() {
    this.w = this.el.clientWidth || 360; this.h = this.el.clientHeight || 640;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.fov = this.camera.aspect < 0.8 ? 56 : this.camera.aspect < 1.2 ? 48 : 40;
    this.camera.updateProjectionMatrix();
    this.kick();
  }

  // ------------------------------------------------------------ building a stage
  /** build the stage's world, track, spikes, pads and things to slice; the knife waits at the start */
  load(level: Level, w: World, skin: string) {
    this.clearWorld();
    this.level = level; this.grid = new Grid(level);
    this.scene.background = skyTex(w.sky[0], w.sky[1]);
    this.scene.fog = new THREE.Fog(new THREE.Color(w.sky[1]), 45, 140);
    this.sun.color.set(w.night ? "#c8c8ff" : "#fff4e0"); this.sun.intensity = w.night ? 1.0 : 1.7;
    const W = this.world;
    // the ground far below and rolling hills
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(level.end + 300, 300), new THREE.MeshStandardMaterial({ color: w.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(level.end / 2, -7.5, -60); ground.receiveShadow = false; W.add(ground);
    const hillM = new THREE.MeshStandardMaterial({ color: this.col.set(w.ground).offsetHSL(0, -0.05, -0.08).getStyle(), roughness: 1, flatShading: true });
    const hillG = new THREE.SphereGeometry(1, 10, 6);
    const hills = new THREE.InstancedMesh(hillG, hillM, 40);
    for (let i = 0; i < 40; i++) {
      const x = -40 + (i / 40) * (level.end + 100) + Math.sin(i * 7.3) * 8, z = -70 - (i % 3) * 22, s = 14 + (i % 5) * 4;
      this.m4.compose(this.v3.set(x, -11, z), this.q.identity(), this.v3b.set(s * 1.8, s * 0.55, s)); hills.setMatrixAt(i, this.m4);
    }
    W.add(hills);
    this.props(w.prop, level, w);
    // the track: white blocks, a coloured edge along the front, pads and the end wall
    const trackM = new THREE.MeshStandardMaterial({ color: w.track, roughness: 0.55 });
    const edgeM = new THREE.MeshStandardMaterial({ color: w.accent, roughness: 0.5 });
    let pad = 0;
    for (const b of level.boxes) {
      if (b.k === "solid" || b.k === "pad" || b.k === "wall") {
        const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
        const isPad = b.k === "pad", isWall = b.k === "wall";
        const colr = isPad ? ((b.mult ?? 1) < 1 ? "#4a3a6a" : PAD_COLS[pad % PAD_COLS.length]) : isWall ? w.accent : "";
        const m = new THREE.Mesh(new RoundedBoxGeometry(bw - (isPad ? 0.02 : 0), bh, 1.8, 2, 0.07), colr ? new THREE.MeshStandardMaterial({ color: colr, roughness: 0.45 }) : trackM);
        m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0); m.receiveShadow = true; W.add(m);
        if (!isPad && !isWall) { const e = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.1, 0.12, 0.06), edgeM); e.position.set((b.x0 + b.x1) / 2, b.y1 - 0.14, 0.91); W.add(e); }
        if (isPad) {
          const mult = b.mult ?? 1, t = mult < 1 ? `÷${Math.round(1 / mult)}` : `×${mult}`;
          const top = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(bw - 0.1, 1.9), 0.95), new THREE.MeshBasicMaterial({ map: labelTex(t, colr), transparent: false }));
          top.rotation.x = -Math.PI / 2; top.position.set((b.x0 + b.x1) / 2, b.y1 + 0.01, 0); W.add(top);
          const front = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(bw - 0.1, 1.6), 0.8), new THREE.MeshBasicMaterial({ map: labelTex(t, colr) }));
          front.position.set((b.x0 + b.x1) / 2, b.y1 - 0.55, 0.91); W.add(front);
          pad++;
        }
      }
    }
    // the finish line: a chequered strip and an arch
    const chk = document.createElement("canvas"); chk.width = 64; chk.height = 16; const cg = chk.getContext("2d")!;
    for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) { cg.fillStyle = (x + y) % 2 ? "#1a1a2a" : "#ffffff"; cg.fillRect(x * 8, y * 8, 8, 8); }
    const ct = new THREE.CanvasTexture(chk); ct.magFilter = THREE.NearestFilter; ct.colorSpace = THREE.SRGBColorSpace;
    const topY = this.topAt(level.finish);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.8), new THREE.MeshBasicMaterial({ map: ct })); line.rotation.x = -Math.PI / 2; line.rotation.z = Math.PI / 2; line.position.set(level.finish, topY + 0.012, 0); W.add(line);
    const postM = new THREE.MeshStandardMaterial({ color: w.accent, roughness: 0.4 });
    for (const z of [-1.05, 1.05]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.4, 10), postM); p.position.set(level.finish, topY + 2.2, z); W.add(p); }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 2.3), [postM, postM, postM, postM, new THREE.MeshBasicMaterial({ map: labelTex("FINISH", w.accent) }), postM]);
    banner.position.set(level.finish, topY + 4.4, 0); banner.rotation.y = Math.PI / 2; W.add(banner);
    // pink crystal spikes (one instanced mesh for the whole stage)
    const spikes = level.boxes.filter((b) => b.k === "spike");
    let n = 0; const plan: { x: number; y: number; z: number; r: number; h: number; down: boolean }[] = [];
    for (const s of spikes) {
      const sw = s.x1 - s.x0, sh = s.y1 - s.y0, ceiling = s.y0 > this.topAt((s.x0 + s.x1) / 2) + 1.5;
      const cols = Math.max(1, Math.round(sw / 0.42)), r = (sw / cols) * 0.62;
      for (let i = 0; i < cols; i++) for (const z of [-0.55, 0, 0.55]) {
        const hh = (ceiling ? sh - 0.45 : sh) * (z === 0 ? 1 : 0.82);
        plan.push({ x: s.x0 + (i + 0.5) * (sw / cols), y: ceiling ? s.y1 - 0.45 : s.y0, z, r, h: hh, down: ceiling });
      }
      if (ceiling) { const slab = new THREE.Mesh(new RoundedBoxGeometry(sw + 0.3, 0.5, 2, 2, 0.08), new THREE.MeshStandardMaterial({ color: "#c83a8a", roughness: 0.4 })); slab.position.set((s.x0 + s.x1) / 2, s.y1 - 0.2, 0); W.add(slab); }
    }
    const spikeM = new THREE.MeshStandardMaterial({ color: "#ff4aa8", emissive: "#a8105a", emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.2, flatShading: true });
    const cone = new THREE.ConeGeometry(1, 1, 4); cone.translate(0, 0.5, 0);
    const sp = new THREE.InstancedMesh(cone, spikeM, Math.max(1, plan.length));
    for (const s of plan) { this.q.setFromAxisAngle(this.v3.set(1, 0, 0), s.down ? Math.PI : 0); this.m4.compose(this.v3.set(s.x, s.y, s.z), this.q, this.v3b.set(s.r, s.h, s.r)); sp.setMatrixAt(n++, this.m4); }
    sp.count = plan.length; sp.castShadow = this.shadows; W.add(sp);
    // the things to slice
    for (const b of level.boxes) {
      if (b.k !== "item" || !b.item) continue;
      const md = makeItem(b.item);
      md.g.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0);
      md.g.rotation.y = (b.id % 7) * 0.4 - 1.2;
      md.g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = this.shadows; });
      W.add(md.g);
      this.items.set(b.id, { box: b, m: md.g, md, done: false });
    }
    this.setSkin(skin);
    this.reset();
    this.renderer.compile(this.scene, this.camera);
    this.introT = 0;   // the fly-over plays while the goal card shows
    this.kick();
  }
  setSkin(id: string) {
    if (id === this.skinId) return;
    this.skinId = id;
    this.knife.clear();
    this.knife.add(makeKnife(KNIVES.find((k) => k.id === id) ?? KNIVES[0]));
  }
  private topAt(x: number) {
    if (!this.level) return 0;
    for (const b of this.level.boxes) if ((b.k === "solid" || b.k === "pad") && x >= b.x0 && x <= b.x1) return b.y1;
    return 0;
  }
  private props(kind: Prop, level: Level, w: World) {
    // scenery along both sides, in instanced parts
    const parts: { geo: THREE.BufferGeometry; color: string; emissive?: string; at: (i: number, r: number) => [number, number, number, number, number, number] }[] = [];
    const leaf = this.col.set(w.ground).offsetHSL(0, 0.1, -0.12).getStyle();
    const trunk = "#8a5a3a";
    const sphere = new THREE.SphereGeometry(1, 12, 8), cyl = new THREE.CylinderGeometry(0.5, 0.6, 1, 8), cone = new THREE.ConeGeometry(1, 1, 8), icos = new THREE.IcosahedronGeometry(1, 0);
    cyl.translate(0, 0.5, 0); cone.translate(0, 0.5, 0);
    const T = (h: number) => (i: number, r: number): [number, number, number, number, number, number] => [0, 0, 0, 0.35 + r * 0.15, h + r * 1.5, 0.35 + r * 0.15];
    switch (kind) {
      case "pine": case "snow":
        parts.push({ geo: cyl, color: trunk, at: T(1.2) }, { geo: cone, color: kind === "snow" ? "#f4f8ff" : leaf, at: (i, r) => [0, 1, 0, 1.4 + r, 3.5 + r * 2, 1.4 + r] }); break;
      case "palm":
        parts.push({ geo: cyl, color: "#c8925a", at: (i, r) => [0, 0, 0, 0.25, 4 + r * 2, 0.25] }, { geo: sphere, color: "#3ab84a", at: (i, r) => [0, 4.2 + r * 2, 0, 2.2, 0.35, 2.2] }); break;
      case "cactus":
        parts.push({ geo: cyl, color: "#4aa85a", at: (i, r) => [0, 0, 0, 0.5, 2.5 + r * 2, 0.5] }, { geo: sphere, color: "#ff7ab0", at: (i, r) => [0, 2.6 + r * 2, 0, 0.3, 0.3, 0.3] }); break;
      case "candy":
        parts.push({ geo: cyl, color: "#ffffff", at: (i, r) => [0, 0, 0, 0.12, 3 + r * 2, 0.12] }, { geo: sphere, color: ["#ff5aa0", "#5ad0ff", "#ffd23a", "#9a7aff"][0], at: (i, r) => [0, 3.2 + r * 2, 0, 1.1, 1.1, 0.35] }); break;
      case "mushroom":
        parts.push({ geo: cyl, color: "#fff4e0", at: (i, r) => [0, 0, 0, 0.5, 1.6 + r, 0.5] }, { geo: sphere, color: "#e8402a", at: (i, r) => [0, 1.7 + r, 0, 1.6 + r * 0.6, 0.9, 1.6 + r * 0.6] }); break;
      case "crystal": case "gold":
        parts.push({ geo: cone, color: kind === "gold" ? "#ffd23a" : "#7ae8ff", emissive: kind === "gold" ? "#6a4a00" : "#2a6aaa", at: (i, r) => [0, 0, 0, 0.7 + r * 0.4, 3 + r * 3, 0.7 + r * 0.4] }, { geo: icos, color: kind === "gold" ? "#fff0a0" : "#c8a8ff", emissive: "#5a3a9a", at: () => [1.2, 0.5, 0.5, 0.6, 0.6, 0.6] }); break;
      case "lantern":
        parts.push({ geo: cyl, color: "#3a3a5a", at: () => [0, 0, 0, 0.08, 3.4, 0.08] }, { geo: sphere, color: "#ffd23a", emissive: "#ff8a1a", at: () => [0, 3.5, 0, 0.45, 0.55, 0.45] }); break;
      case "cloud":
        parts.push({ geo: sphere, color: "#ffffff", at: (i, r) => [0, 3 + r * 4, 0, 2 + r, 1.1, 1.4] }, { geo: sphere, color: "#f4f8ff", at: (i, r) => [1.6, 3.2 + r * 4, 0.2, 1.4, 0.9, 1.1] }); break;
      case "rock":
        parts.push({ geo: icos, color: "#4a3a3a", at: (i, r) => [0, 0.5, 0, 1.4 + r, 1.2 + r * 2, 1.4 + r] }, { geo: sphere, color: "#ff6a2a", emissive: "#ff3a0a", at: () => [0, 0.1, 1.2, 0.5, 0.15, 0.5] }); break;
      case "sakura":
        parts.push({ geo: cyl, color: "#6a3a3a", at: T(1.4) }, { geo: sphere, color: "#ffb8d8", at: (i, r) => [0, 2.4 + r, 0, 1.6 + r * 0.6, 1.3, 1.6 + r * 0.6] }); break;
      case "autumn":
        parts.push({ geo: cyl, color: trunk, at: T(1.3) }, { geo: sphere, color: "#ff8a2a", at: (i, r) => [0, 2.3 + r, 0, 1.5 + r * 0.5, 1.6, 1.5 + r * 0.5] }); break;
      case "round": default:
        parts.push({ geo: cyl, color: trunk, at: T(1.3) }, { geo: sphere, color: leaf, at: (i, r) => [0, 2.3 + r, 0, 1.5 + r * 0.5, 1.6, 1.5 + r * 0.5] }); break;
    }
    const N = Math.min(160, Math.round(level.end / 1.6));
    const spots: { x: number; z: number; y: number; s: number; r: number }[] = [];
    for (let i = 0; i < N; i++) {
      const r = (Math.sin(i * 12.9898) * 43758.5453) % 1, rr = Math.abs(r);
      // all behind the track (the camera looks from the front), nearer ones a little lower
      const z = -8 - rr * 30, x = -10 + (i / N) * (level.end + 20) + (rr - 0.5) * 3;
      spots.push({ x, z, y: -7.4 + Math.max(0, -z - 8) * 0.06, s: 1 + rr * 0.8, r: rr });
    }
    for (const p of parts) {
      const im = new THREE.InstancedMesh(p.geo, new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.75, emissive: p.emissive ?? "#000000", emissiveIntensity: p.emissive ? 0.6 : 0, flatShading: true }), spots.length);
      spots.forEach((s, i) => {
        const [ox, oy, oz, sx, sy, sz] = p.at(i, s.r);
        this.m4.compose(this.v3.set(s.x + ox * s.s, s.y + oy * s.s, s.z + oz * s.s), this.q.setFromAxisAngle(this.v3b.set(0, 1, 0), s.r * 6), this.v3b.set(sx * s.s, sy * s.s, sz * s.s));
        im.setMatrixAt(i, this.m4);
      });
      this.world.add(im);
    }
  }
  private clearWorld() {
    for (const h of this.halves) { this.scene.remove(h.g); for (const m of h.mats) m.dispose(); }
    this.halves = [];
    this.world.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); } } });
    this.world.clear(); this.items.clear();
    for (const d of this.drops) d.m.visible = false; this.drops = [];
    this.conf = []; this.confetti.count = 0;
  }
  /** the knife back at the start */
  private reset() {
    if (!this.level) return;
    this.k = startKnife(this.level); this.cut = new Set(); this.saved = { k: cloneKnife(this.k), cut: new Set() };
    this.passedLine = false; this.ended = false; this.deadAt = null; this.acc = 0; this.speed = 1; this.slowUntil = 0;
    this.followY = 0; this.lastTop = 0; this.trailN = 0; this.botPlan = null;
    for (const it of this.items.values()) { it.done = false; it.m.visible = true; }
    this.placeKnife();
  }

  // ------------------------------------------------------------ play
  start() { this.running = true; this.introT = Math.max(this.introT, this.introLen); this.kick(); }
  stop() { this.running = false; }
  /** back to the last place the knife stuck (a second chance) */
  revive() {
    if (!this.saved) return;
    this.k = cloneKnife(this.saved.k); this.cut = new Set(this.saved.cut); this.deadAt = null; this.speed = 1; this.slowUntil = 0; this.running = true; this.botPlan = null;
    this.placeKnife(); this.kick();
  }
  get progress() { return this.level && this.k ? Math.max(0, Math.min(1, (tipX(this.k) - this.level.start) / (this.level.finish - this.level.start))) : 0; }
  private press() {
    if (this.introT < this.introLen && !this.running) { this.introT = this.introLen; this.kick(); return; }
    if (!this.running || !this.hooks.canPlay() || !this.k || this.bot) return;
    this.doTap();
  }
  /** keyboard / app tap */
  tapNow() { this.press(); }
  private doTap() {
    const k = this.k!; const was = k.stuck;
    if (tap(k, this.onEv)) { this.hooks.sound(was ? "flip" : "air", 0); this.kick(); }
  }
  private handle(e: Ev) {
    const k = this.k!;
    if (e.e === "slice") {
      const it = this.items.get(e.box.id); if (!it || it.done) return;
      it.done = true;
      this.split(it);
      const cx = (e.box.x0 + e.box.x1) / 2, cy = (e.box.y0 + e.box.y1) / 2;
      this.juice(cx, cy, it.md.juice, 14);
      this.hooks.sound(e.box.item === "cash" || e.box.item === "goldbar" ? "cash" : "slice", 0);
      this.hooks.event({ e: "slice", coins: e.box.coins ?? 0, x: cx, y: e.box.y1 + 0.3 });
      this.shake = Math.max(this.shake, 0.12);
    } else if (e.e === "stick") {
      this.hooks.sound(e.pad ? "pad" : "stick", 0, e.pad);
      this.juice(tipX(k), tipY(k) + 0.25, "#ffffff", 6);
      this.botPlan = null;
      if (!e.pad) { this.saved = { k: cloneKnife(k), cut: new Set(this.cut) }; this.lastTop = tipY(k) + 0.26; }
    } else if (e.e === "bounce") {
      const now = performance.now(); if (now - this.lastClank > 90) { this.lastClank = now; this.hooks.sound("clank", 0); }
    } else if (e.e === "dead" && e.why === "fall" && this.passedLine) {
      // past the finish line and off the end: the run counts, without a multiplier
      this.running = false; this.ended = true; this.botPlan = null; this.hooks.sound("pad", 0, 1);
      this.hooks.event({ e: "finish", mult: 1 });
    } else if (e.e === "dead") {
      this.running = false; this.botPlan = null;
      this.hooks.sound(e.why === "spike" ? "spike" : "fall", 0);
      if (e.why === "spike") { this.deadAt = new THREE.Vector3(k.x, k.y, 0); this.slow(0.15, 900); this.shake = 0.8; this.juice(k.x, k.y, "#ff4aa8", 22); }
      else this.deadAt = new THREE.Vector3(k.x, this.followY - 1, 0);
      this.hooks.event({ e: "dead", why: e.why });
    } else if (e.e === "finish") {
      this.running = false; this.ended = true; this.punch = 1; this.slow(0.3, 600);
      this.burst(tipX(k), tipY(k) + 0.5);
      this.hooks.event({ e: "finish", mult: k.pad || 1 });
    }
  }
  private split(it: ItemView) {
    const md = it.md; it.m.updateMatrixWorld(true);
    // the blade's plane is the x-y plane: the halves fall apart toward and away from the camera
    this.q.copy(it.m.quaternion).invert();
    const nLocal = new THREE.Vector3(0, 0, 1).applyQuaternion(this.q).normalize();
    const capM = new THREE.MeshStandardMaterial({ map: capTex(md.flesh, md.round, md.seeds), roughness: 0.55, transparent: true });
    for (const side of [1, -1]) {
      const g = it.m.clone(true);
      const local = new THREE.Plane(nLocal.clone().multiplyScalar(-side), 0), world = new THREE.Plane();
      const mats: THREE.Material[] = [];
      g.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const src = o.material; const one = (m: THREE.Material) => { const c = m.clone(); c.clippingPlanes = [world]; c.side = THREE.DoubleSide; mats.push(c); return c; }; o.material = Array.isArray(src) ? src.map(one) : one(src); });
      const face = new THREE.Mesh(md.round ? new THREE.CircleGeometry(md.capW / 2, 26) : new THREE.PlaneGeometry(md.capW, md.capH), side === 1 ? capM : capM.clone());
      if (side !== 1) mats.push(face.material as THREE.Material);
      face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nLocal.clone().multiplyScalar(side));
      g.add(face);
      g.position.copy(it.m.position); g.quaternion.copy(it.m.quaternion);
      this.scene.add(g);
      this.halves.push({ g, v: new THREE.Vector3(0.6 + Math.random(), 2.2 + Math.random() * 1.5, side * (2.2 + Math.random())), w: new THREE.Vector3(side * (2 + Math.random() * 2), (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), local, world, mats, t: 0 });
    }
    this.halves[this.halves.length - 2].mats.push(capM);   // the first half's cut face material
    it.m.visible = false;
  }
  private juice(x: number, y: number, col: string, n: number) {
    for (let k = 0; k < n; k++) {
      let m: THREE.Mesh | null = null; for (const d of this.dropPool) if (!d.visible) { m = d; break; }
      if (!m) return;
      (m.material as THREE.MeshBasicMaterial).color.set(col); m.visible = true; m.position.set(x, y, 0); m.scale.setScalar(0.6 + Math.random() * 1.3);
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 4;
      this.drops.push({ m, v: new THREE.Vector3(Math.cos(a) * s * 0.7, Math.abs(Math.sin(a)) * s + 1.5, (Math.random() - 0.5) * 5), life: 0.45 + Math.random() * 0.4 });
    }
  }
  private burst(x: number, y: number) {
    this.conf = [];
    for (let i = 0; i < 120; i++) this.conf.push({ p: new THREE.Vector3(x, y, 0), v: new THREE.Vector3((Math.random() - 0.3) * 6, 5 + Math.random() * 7, (Math.random() - 0.5) * 6), r: Math.random() * 6, life: 1.6 + Math.random() * 0.8 });
    for (let i = 0; i < 120; i++) this.confetti.setColorAt(i, this.col.set(PAD_COLS[i % PAD_COLS.length]));
    if (this.confetti.instanceColor) this.confetti.instanceColor.needsUpdate = true;
    this.confetti.count = 120;
  }
  private slow(to: number, ms: number) { this.slowTo = to; this.slowUntil = performance.now() + ms; }
  private placeKnife() {
    const k = this.k; if (!k) return;
    this.knife.position.set(k.x, k.y, 0); this.knife.rotation.set(0, 0, k.a);
  }

  // ------------------------------------------------------------ bot (card clip, QA)
  private botThink() {
    const k = this.k!, grid = this.grid!;
    let best = -1, bestS = -Infinity;
    for (let p = 0; p < PLANS.length; p++) {
      const r = runPlan(k, grid, new Set(this.cut), PLANS[p]);
      if (!r.ok) continue;
      let s = (tipX(r.k) - tipX(k)) * 0.35 + r.sliced * 3 + r.coins * 0.03;
      if (r.k.done) s = 1000 + r.k.pad * 10;
      else {
        // it must not lead into a dead end
        let safe = false;
        for (let p2 = 0; p2 < PLANS.length && !safe; p2++) { const r2 = runPlan(r.k, grid, new Set(this.cut), PLANS[p2]); if (r2.ok && (r2.k.done || tipX(r2.k) > tipX(r.k) + 0.3)) safe = true; }
        if (!safe) continue;
      }
      s += Math.random() * 0.4;
      if (s > bestS) { bestS = s; best = p; }
    }
    this.botPlan = best >= 0 ? PLANS[best] : PLANS[0]; this.botI = 0; this.botT0 = k.t;
  }
  private botStep() {
    const k = this.k!;
    if (k.stuck && !this.botPlan) { this.botWait += DT; if (this.botWait < 0.32) return; this.botWait = 0; this.botThink(); }
    const plan = this.botPlan; if (!plan) return;
    if (this.botI < plan.length && k.t - this.botT0 >= plan[this.botI] - 1e-9) { const was = k.stuck; if (tap(k, this.onEv)) this.hooks.sound(was ? "flip" : "air", 0); this.botI++; }
  }

  // ------------------------------------------------------------ loop
  private inFrame = false; private again = false;
  private kick = () => { if (this.inFrame) { this.again = true; return; } if (!this.raf && !this.disposed && this.visible && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } };
  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed) return;
    this.inFrame = true; this.again = false;
    const rdt = Math.max(0, Math.min(0.05, (now - this.last) / 1000)); this.last = now;
    let target = now < this.slowUntil ? this.slowTo : 1;
    if (this.passedLine && !this.ended && this.running) target = Math.min(target, 0.55);
    this.speed += (target - this.speed) * Math.min(1, rdt * 12);
    const dt = rdt * this.speed;
    const k = this.k;
    if (k && this.level && this.running && this.hooks.canPlay()) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= DT && steps < 12) {
        this.acc -= DT; steps++;
        if (this.bot) this.botStep();
        step(k, this.grid!, this.cut, this.onEv);
        if (!this.running) break;
      }
      if (!this.passedLine && tipX(k) > this.level.finish) { this.passedLine = true; this.hooks.event({ e: "line" }); this.hooks.sound("line", 0); }
      if (now - this.lastProg > 120) { this.lastProg = now; this.hooks.event({ e: "progress", f: this.progress }); }
    } else if (k && this.deadAt && this.k?.dead === "fall") {
      // a fall: keep it falling out of view
      k.vy -= 32 * dt; k.y += k.vy * dt; k.x += k.vx * dt; k.a += k.w * dt;
    }
    if (k) { this.placeKnife(); this.updateTrail(k); }
    // the halves fall apart, clipped by their moving planes
    for (let i = this.halves.length - 1; i >= 0; i--) {
      const h = this.halves[i];
      h.t += dt; h.v.y -= 18 * dt; h.g.position.addScaledVector(h.v, dt);
      h.g.rotation.x += h.w.x * dt; h.g.rotation.y += h.w.y * dt; h.g.rotation.z += h.w.z * dt;
      h.g.updateMatrixWorld(true); h.world.copy(h.local).applyMatrix4(h.g.matrixWorld);
      if (h.t > 2.6) { this.scene.remove(h.g); for (const m of h.mats) m.dispose(); this.halves.splice(i, 1); }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) { const d = this.drops[i]; d.v.y -= 16 * dt; d.m.position.addScaledVector(d.v, dt); d.life -= dt; if (d.life <= 0) { d.m.visible = false; this.drops.splice(i, 1); } }
    if (this.conf.length) {
      let n = 0;
      for (const c of this.conf) {
        c.life -= dt; if (c.life <= 0) continue;
        c.v.y -= 9 * dt; c.v.multiplyScalar(1 - dt * 0.8); c.p.addScaledVector(c.v, dt); c.r += dt * 8;
        this.m4.compose(c.p, this.q.setFromAxisAngle(this.v3.set(0.6, 1, 0.3).normalize(), c.r), this.v3b.set(1, 1, 1)); this.confetti.setMatrixAt(n++, this.m4);
      }
      this.confetti.count = n; this.confetti.instanceMatrix.needsUpdate = true;
      if (!n) this.conf = [];
    }
    // idle things to slice turn slowly
    if (k) for (const it of this.items.values()) if (!it.done && Math.abs(it.m.position.x - k.x) < 14) it.m.rotation.y += rdt * 0.5;
    this.updateCamera(now, rdt);
    this.renderer.render(this.scene, this.camera);
    const moving = this.running || this.halves.length > 0 || this.drops.length > 0 || this.conf.length > 0 || this.introT < this.introLen + 0.1 || !!this.deadAt || this.punch > 0 || this.trailN > 0;
    this.inFrame = false;
    if ((moving || this.again) && !this.raf) this.raf = requestAnimationFrame(this.frame);
  };
  private updateTrail(k: Knife) {
    // the tip's recent positions: a glowing ribbon while the knife is in the air
    const air = !k.stuck && !k.dead;
    if (air) {
      const last = this.trailPts[TRAIL - 1];
      for (let i = 0; i < TRAIL - 1; i++) this.trailPts[i].copy(this.trailPts[i + 1]);
      last.set(tipX(k), tipY(k), 0);
      if (this.trailN < TRAIL) { if (this.trailN === 0) for (const p of this.trailPts) p.copy(last); this.trailN++; }
    } else if (this.trailN > 0) this.trailN = Math.max(0, this.trailN - 2);
    const hx = k.x, hy = k.y;
    for (let i = 0; i < TRAIL; i++) {
      const p = this.trailPts[i], j = i * 6;
      const age = i / (TRAIL - 1), on = i >= TRAIL - this.trailN ? 1 : 0;
      // a band between the tip path and a point a little toward the knife's middle
      const dx = hx - p.x, dy = hy - p.y, L = Math.hypot(dx, dy) || 1, wdt = (0.05 + age * 0.38) * on;
      this.trailPos[j] = p.x; this.trailPos[j + 1] = p.y; this.trailPos[j + 2] = 0;
      this.trailPos[j + 3] = p.x + (dx / L) * wdt; this.trailPos[j + 4] = p.y + (dy / L) * wdt; this.trailPos[j + 5] = 0;
      const c = age * age * 0.9 * on;
      this.trailCol[j] = c; this.trailCol[j + 1] = c; this.trailCol[j + 2] = c; this.trailCol[j + 3] = c * 0.3; this.trailCol[j + 4] = c * 0.3; this.trailCol[j + 5] = c * 0.35;
    }
    this.trailGeo.attributes.position.needsUpdate = true; this.trailGeo.attributes.color.needsUpdate = true;
  }
  private updateCamera(now: number, dt: number) {
    const cam = this.camera, k = this.k, L = this.level;
    if (!k || !L) { this.renderer.render(this.scene, cam); return; }
    const portrait = cam.aspect < 0.85;
    // follow: the height settles on where the knife last stuck, rising with high hops
    const air = Math.max(0, k.y - this.lastTop - 2.5);
    const ty = this.deadAt && k.dead === "fall" ? this.followY : this.lastTop + air * 0.5;
    this.followY += (ty - this.followY) * Math.min(1, dt * 3);
    const ahead = portrait ? 1.6 : 3.6;
    const pull = 1 + Math.min(0.35, air * 0.08);
    // phones: the camera swings behind the knife so the track runs away into the distance (more of it ahead in view)
    let lx = k.x + ahead, ly = this.followY + (portrait ? 0.9 : 1.5);
    let ox = portrait ? -9.5 : -4.4, oy = portrait ? 5 : 2.6, oz = portrait ? 6.5 : 13;
    // over the pads: a slow side shot
    if (this.passedLine || this.ended) { ox *= 0.2; oy *= 0.75; oz *= 0.95; }
    ox *= pull; oy *= pull; oz *= pull;
    // the fly-over: from the pads back to the start
    if (this.introT < this.introLen) {
      this.introT += dt;
      const u = Math.min(1, this.introT / this.introLen), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const fx = L.end - 4, sx = lx;
      lx = fx + (sx - fx) * e; ly = ly + (1 - e) * 1.5;
      oy += (1 - e) * 5; oz += (1 - e) * 6; ox += (1 - e) * 4;
    }
    this.camLook.set(lx, ly, 0);
    this.camPos.set(lx + ox, ly + oy, oz);
    if (this.punch > 0) { this.punch = Math.max(0, this.punch - dt * 0.7); const p = Math.sin(Math.min(1, (1 - this.punch) * 2.2) * Math.PI * 0.5) * 0.35; this.camPos.lerp(this.v3.set(tipX(k), tipY(k) + 1, 5), p); this.camLook.lerp(this.v3.set(tipX(k), tipY(k), 0), p); }
    if (this.deadAt && k.dead === "spike") { this.camPos.lerp(this.v3.set(this.deadAt.x - 1.5, this.deadAt.y + 1.5, 6), 0.45); this.camLook.lerp(this.deadAt, 0.5); }
    cam.position.lerp(this.camPos, this.introT < this.introLen ? 1 : Math.min(1, dt * 6));
    cam.position.x += Math.sin(now / 2700) * 0.12; cam.position.y += Math.sin(now / 2100) * 0.08;
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.2); cam.position.x += (Math.random() - 0.5) * this.shake * 0.6; cam.position.y += (Math.random() - 0.5) * this.shake * 0.6; }
    cam.lookAt(this.camLook);
    // the sun's shadow box follows the knife
    if (this.shadows) { this.sun.position.set(k.x - 6, this.followY + 14, 10); this.sun.target.position.set(k.x, this.followY, 0); }
  }

  /** screen position of a world point */
  screenOf(x: number, y: number) { this.v3.set(x, y, 0).project(this.camera); return { x: (this.v3.x * 0.5 + 0.5) * this.w, y: (-this.v3.y * 0.5 + 0.5) * this.h }; }
  knifeState() { return this.k ? { x: tipX(this.k), y: tipY(this.k), stuck: this.k.stuck, dead: this.k.dead, done: this.k.done } : null; }
  get length() { return KNIFE; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.gov.dispose();
    this.ro.disconnect(); this.io.disconnect();
    document.removeEventListener("visibilitychange", this.kick);
    this.clearWorld();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
