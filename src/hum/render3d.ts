// Afterhum — the 3D renderer. A stretch of the halls is built once per stage from its plan: the walls (each level's
// wallpaper, office partitions, concrete, pool tiles, brick and the rest), the floor and the drop ceiling as three
// meshes; every piece of furniture in one coloured mesh; the doors (they swing), the frames, boards over the doors you
// can't use; posters, damp stains; the fluorescent panels (each tube flickers and stutters on its own, the nearest few
// cast real light, the rest glow), vending machines and floor lamps; the things you pick up (gently turning, each with
// a glow); the creatures and their eyes; dust in the air; your flashlight (a spot that follows your eyes, flickering
// when the battery is low); the breaker box, the keypad and the TV cart; the sign over the way out (red while it's
// shut, green once it's open) and the light beyond it for the escape.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { PAINT_COLS, ceilTex, disposeArt, doorTex, flameTex, floorTex, glowTex, noteTex, paintingTex, rugTex, sigilTex, smokeTex, wallTex, webTex, windowTex } from "./art";
import type { AfCam, Shot } from "./camera";
import { Rng, clamp, hash, mix, shade } from "./core";
import { DOOR, WALL, type House } from "./house";
import { Kit, crawlerRig, humRig, furnish, striderRig, itemGeo, type Pal, type Rig } from "./models";
import { DIRS } from "./path";
import type { Creature, Sim } from "./sim";
import { WORLDS, type World } from "./worlds";

export const CEIL = 3, DH = 2.25, EYE = 1.62;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();

/** a growing mesh of textured quads (walls, floors, paintings...) */
class Quads {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = [];
  /** four corners counter-clockwise as seen from the front, with their uvs */
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], ua: number[], ub: number[], uc: number[], ud: number[]) {
    const i = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) this.nor.push(...n);
    this.uv.push(...ua, ...ub, ...uc, ...ud);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  tri(a: number[], b: number[], c: number[], n: number[], ua: number[], ub: number[], uc: number[]) {
    const i = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) this.nor.push(...n);
    this.uv.push(...ua, ...ub, ...uc);
    this.idx.push(i, i + 1, i + 2);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
/** a quad on a wall: centre (x, z), the side it hangs on (DIRS index, from the tile), height, size, an inset */
function wallQuad(q: Quads, tx: number, ty: number, f: number, cy: number, w: number, h: number, off: number, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  const [dx, dy] = DIRS[f];
  const cx = tx + 0.5 + dx * (0.5 - off), cz = ty + 0.5 + dy * (0.5 - off);
  // looking at the wall from the room: right-hand direction
  const rx = -dy, rz = dx;
  const n = [-dx, 0, -dy];
  const L = [cx - rx * w / 2, cz - rz * w / 2], R = [cx + rx * w / 2, cz + rz * w / 2];
  q.quad([L[0], cy - h / 2, L[1]], [R[0], cy - h / 2, R[1]], [R[0], cy + h / 2, R[1]], [L[0], cy + h / 2, L[1]], n, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
}

interface DoorView { pivot: THREE.Group; d: House["doors"][number]; base: number }
interface ItemView { o: THREE.Object3D; glow: THREE.Sprite | null; id: number; y: number; spin: boolean }
interface CView { rig: Rig; glow: THREE.Sprite; c: Creature; head: number }
type LampView = { x: number; y: number; z: number; col: THREE.Color; k: number; kind: string; vis: number; ph: number };

export class AF3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(75, 1, 0.05, 70);
  private composer: EffectComposer | null = null;
  private gov: FrameGovernor; private basePr = 1;
  private w = 1; private h = 1;
  private q: Quality;
  private hemi = new THREE.HemisphereLight("#ffffff", "#202020", 0.3);
  readonly flash: THREE.SpotLight;
  private pool: THREE.PointLight[] = [];
  private slot: number[] = [];
  private stage = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private doors: DoorView[] = [];
  private items: ItemView[] = [];
  private cvs: CView[] = [];
  private lamps: LampView[] = [];
  private glowPts: THREE.Points | null = null; private flamePts: THREE.Points | null = null; private firePts: THREE.Points | null = null;
  /** the fluorescent panels in the ceiling (one instance per panel lamp) and their lamps */
  private panels: THREE.InstancedMesh | null = null; private panelIdx: number[] = [];
  private glowIdx: number[] = []; private flameIdx: number[] = []; private fireIdx: number[] = [];
  private windowMat: THREE.MeshBasicMaterial | null = null;
  private motes: THREE.Points; private motePos: Float32Array; private moteVel: Float32Array; private moteMat: THREE.PointsMaterial;
  private sense: THREE.Points; private sensePos: Float32Array; private senseCol: Float32Array;
  private sigil: THREE.Sprite; private exitGlow: THREE.Mesh | null = null; private exitLight: THREE.PointLight;
  private fuseLights: THREE.Mesh[] = []; private altarMasks: THREE.Mesh[] = []; private keypadLed: THREE.Mesh | null = null;
  private outside = new THREE.Group();
  readonly player: THREE.Group;
  private playerArm: THREE.Group; private playerGlow: THREE.Sprite;
  private sky = 0;
  private h_: House | null = null;
  private W: World = WORLDS[0];
  private time = 0;
  private smoke: THREE.Points | null = null;
  /** the beam's base strength (the lantern you carry) */
  beamK = 1; beamCol = new THREE.Color("#ffd9a0");
  private flashK = 1;
  /** the opening shots: eyes in the dark light up even before it wakes */
  introEyes = false;
  private lampOutAt = -1;

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    const shadows = shadowsFor(quality);
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    this.scene.add(this.hemi, this.stage, this.outside, this.camera);
    // your light
    this.flash = new THREE.SpotLight("#ffd9a0", 30, 15, 0.52, 0.55, 1.6);
    this.flash.castShadow = shadows;
    this.flash.shadow.mapSize.set(512, 512); this.flash.shadow.camera.near = 0.2; this.flash.shadow.camera.far = 16; this.flash.shadow.bias = -0.002;
    this.scene.add(this.flash, this.flash.target);
    // the nearest lamps cast real light
    const n = quality === "low" ? 3 : isPhone() ? 4 : 6;
    for (let i = 0; i < n; i++) { const p = new THREE.PointLight("#ffb060", 0, 8, 1.6); this.pool.push(p); this.slot.push(-1); this.scene.add(p); }
    this.exitLight = new THREE.PointLight("#dfe8ff", 0, 12, 1.4); this.scene.add(this.exitLight);
    // dust in the air
    const M = 260;
    this.motePos = new Float32Array(M * 3); this.moteVel = new Float32Array(M * 3);
    const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({ map: glowTex(), size: 0.035, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, color: "#c8b8a0" });
    this.motes = new THREE.Points(mg, this.moteMat); this.motes.frustumCulled = false; this.scene.add(this.motes);
    // the Whisper: what you need (and what hunts you) shows through the walls
    this.sensePos = new Float32Array(48 * 3); this.senseCol = new Float32Array(48 * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(this.sensePos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(this.senseCol, 3));
    this.sense = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTex(), size: 1.1, sizeAttenuation: true, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.sense.frustumCulled = false; this.sense.renderOrder = 10; this.scene.add(this.sense);
    this.sigil = new THREE.Sprite(new THREE.SpriteMaterial({ map: sigilTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ff3a2a" }));
    this.sigil.scale.set(0.7, 0.7, 1); this.scene.add(this.sigil);
    // you, for the cinematic shots: a long coat, a lantern held out
    this.player = new THREE.Group();
    // you, for the cinematic shots: a grey hoodie and jeans, a backpack, a flashlight held out
    const pk = new Kit();
    pk.cyl(0.17, 0.2, 0.62, 0, 1.2, 0, "#5a5e66", 10); pk.cyl(0.19, 0.17, 0.22, 0, 1.5, 0, "#5a5e66", 10);
    for (const sx of [-0.09, 0.09]) { pk.cyl(0.07, 0.06, 0.85, sx, 0.45, 0, "#2a3a5a", 7); pk.box(0.11, 0.07, 0.24, sx, 0.04, 0.03, "#e8e4dc"); }
    pk.box(0.3, 0.38, 0.16, 0, 1.25, -0.2, "#8a3a2a");
    pk.ball(0.11, 0, 1.74, 0.0, "#d8b498"); pk.ball(0.135, 0, 1.77, -0.02, "#4a4e56", 1.05, 1.0, 1.1);
    pk.cyl(0.05, 0.045, 0.55, -0.22, 1.25, 0, "#5a5e66", 6, 0, 0.12);
    this.player.add(new THREE.Mesh(pk.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.playerArm = new THREE.Group(); this.playerArm.position.set(0.22, 1.5, 0); this.player.add(this.playerArm);
    const ak = new Kit(); ak.cyl(0.05, 0.045, 0.55, 0, -0.27, 0, "#5a5e66", 6); ak.cyl(0.03, 0.03, 0.2, 0, -0.6, 0.05, "#2a2a2e", 8, Math.PI / 2); ak.cyl(0.042, 0.03, 0.06, 0, -0.6, 0.17, "#3a3a3e", 10, Math.PI / 2);
    this.playerArm.add(new THREE.Mesh(ak.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.playerArm.rotation.x = -0.9;
    this.playerGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#fff0c8", opacity: 0.7 }));
    this.playerGlow.scale.set(0.5, 0.5, 1); this.playerGlow.position.set(0, -0.6, 0.22); this.playerArm.add(this.playerGlow);
    this.player.visible = false; this.scene.add(this.player);
    if (quality === "high") {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.78));
      this.composer.addPass(new OutputPass());
    }
  }
  get aspect() { return this.w / Math.max(1, this.h); }
  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); this.composer?.setSize(this.w, this.h); }
  resize(w: number, h: number) {
    this.w = Math.max(1, Math.floor(w)); this.h = Math.max(1, Math.floor(h));
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }

  // ---------------------------------------------------------------- building a floor
  private clear() {
    const drop = (o: THREE.Object3D) => o.traverse((x) => {
      const me = x as THREE.Mesh;
      if (me.geometry) me.geometry.dispose();
      const mt = me.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mt)) mt.forEach((y) => y.dispose()); else mt?.dispose();
    });
    for (const o of [...this.stage.children]) { this.stage.remove(o); drop(o); }
    for (const o of [...this.outside.children]) { this.outside.remove(o); drop(o); }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.doors = []; this.items = []; this.cvs = []; this.lamps = [];
    this.glowPts = this.flamePts = this.firePts = this.smoke = null;
    this.panels = null; this.panelIdx = [];
    this.fuseLights = []; this.altarMasks = []; this.keypadLed = null; this.exitGlow = null; this.windowMat = null;
    for (let i = 0; i < this.slot.length; i++) { this.slot[i] = -1; this.pool[i].intensity = 0; }
    this.lampOutAt = -1;
  }
  setSim(s: Sim) {
    this.clear();
    const h = s.h, d = s.def, W = WORLDS[d.w], RW = WORLDS[d.remix ? d.w2 : d.w];
    this.h_ = h; this.W = W;
    const seed = d.seed;
    // the light and the air
    this.scene.fog = new THREE.FogExp2(W.fog, 0.075 * W.fogK);
    this.scene.background = new THREE.Color(W.fog);
    this.hemi.color.set(W.amb); this.hemi.groundColor.set(shade(W.fog, 0.2));
    this.hemi.intensity = 0.2 * W.ambK;
    for (const p of this.pool) p.color.set(W.lamp);
    const motes: Record<World["motes"], string> = { dust: "#c8b8a0", ash: "#8a8480", snow: "#e8f0ff", spores: "#9aff8a", embers: "#ff8a3a", drips: "#8ab8ff" };
    this.moteMat.color.set(motes[W.motes]); this.moteMat.size = W.motes === "snow" ? 0.05 : W.motes === "embers" ? 0.045 : 0.035;
    for (let i = 0; i < this.motePos.length / 3; i++) this.resetMote(i, true);
    const pal: Pal = { wood: W.panel, dark: shade(W.panel, -0.4), cloth: shade(W.paper[1], 0.05), metal: "#b8964a", stone: mix(W.paper[0], "#8a8478", 0.6), trim: W.trim };
    void RW;
    // ---- walls, floor, ceiling
    const walls = new Quads(), floor = new Quads(), ceil = new Quads();
    const solid = (x: number, y: number) => x < 0 || y < 0 || x >= h.W || y >= h.H || h.t[y * h.W + x] === WALL;
    const exitD = h.doors[h.exitDoor];
    for (let y = 0; y < h.H; y++) for (let x = 0; x < h.W; x++) {
      const i = y * h.W + x, t = h.t[i];
      if (t === WALL) continue;
      const door = t === DOOR ? h.doors[h.doorAt[i] - 1] : null;
      floor.quad([x, 0, y + 1], [x + 1, 0, y + 1], [x + 1, 0, y], [x, 0, y], [0, 1, 0], [x / 4, -(y + 1) / 4], [(x + 1) / 4, -(y + 1) / 4], [(x + 1) / 4, -y / 4], [x / 4, -y / 4]);
      if (!door) ceil.quad([x + 1, CEIL, y + 1], [x, CEIL, y + 1], [x, CEIL, y], [x + 1, CEIL, y], [0, -1, 0], [(x + 1) / 2, (y + 1) / 2], [x / 2, (y + 1) / 2], [x / 2, y / 2], [(x + 1) / 2, y / 2]);
      for (let f = 0; f < 4; f++) {
        const [dx, dy] = DIRS[f];
        const out = door && door.exit && door === exitD && (x + dx < 0 || y + dy < 0 || x + dx >= h.W || y + dy >= h.H);
        if (!solid(x + dx, y + dy) || out) continue;
        this.wallSide(walls, x, y, f, 0, CEIL);
      }
      if (door) {
        // the lintel over the doorway on both faces, and its underside
        const fa = door.exit ? [(h.exitIn.dir + 2) % 4] : door.ax === 0 ? [1, 3] : [0, 2];
        for (const f of fa) this.wallSide(walls, x, y, f, DH, CEIL, true);
        walls.quad([x + 1, DH, y + 1], [x, DH, y + 1], [x, DH, y], [x + 1, DH, y], [0, -1, 0], [0, 0.75], [0.66, 0.75], [0.66, 1], [0, 1]);
      }
    }
    const wmat = new THREE.MeshLambertMaterial({ map: wallTex(W, seed) });
    const fmat = new THREE.MeshLambertMaterial({ map: floorTex(W, seed) });
    const cmat = new THREE.MeshLambertMaterial({ map: ceilTex(W) });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = false, recv = true) => { const me = new THREE.Mesh(g, m); me.castShadow = cast; me.receiveShadow = recv; me.matrixAutoUpdate = false; me.updateMatrix(); this.stage.add(me); return me; };
    add(walls.build(), wmat, true); add(floor.build(), fmat); add(ceil.build(), cmat);
    // ---- furniture, door frames, boards, sconces, chandeliers, wall fittings: one coloured mesh
    const k = new Kit();
    for (const p of h.props) {
      const [fx, fy] = DIRS[p.face];
      const ax = p.face % 2 === 0 ? 1 : 0, ay = 1 - ax;
      const cx = p.x + 0.5 + ax * (p.len - 1) * 0.5, cz = p.y + 0.5 + ay * (p.len - 1) * 0.5;
      const ry = Math.atan2(fx, fy);
      const cs = Math.cos(ry), sn = Math.sin(ry);
      furnish(k, p.kind, p.len, pal, p.v + p.id, (lx, ly, lz) => [cx + lx * cs + lz * sn, ly, cz - lx * sn + lz * cs], ry);
      // a desk lamp on the desks and tables that have a light
      if (p.lamp >= 0 && p.kind !== "altar" && h.lamps[p.lamp].kind === "candle") {
        const L = h.lamps[p.lamp], top = L.z - 0.24;
        k.cyl(0.06, 0.07, 0.02, L.x, top + 0.01, L.y, "#2a2a2c", 10);
        k.cyl(0.01, 0.01, 0.2, L.x, top + 0.11, L.y, "#9a9a9c", 6);
        k.cyl(0.045, 0.1, 0.12, L.x, top + 0.24, L.y, "#3a6a4a", 10);
      }
    }
    for (const dr of h.doors) {
      // frames: two posts and a header on each face
      const cx = dr.x + 0.5, cz = dr.y + 0.5, along = dr.ax === 0 ? [0, 1] : [1, 0], thru = dr.ax === 0 ? [1, 0] : [0, 1];
      for (const sd of [-1, 1]) {
        if (dr.exit && sd === 1) continue;
        const fz = sd * 0.5;
        for (const s of [-1, 1]) k.box(dr.ax === 0 ? 0.08 : 0.1, DH, dr.ax === 0 ? 0.1 : 0.08, cx + along[0] * s * 0.47 + thru[0] * fz * (dr.exit ? -1 : 1), DH / 2, cz + along[1] * s * 0.47 + thru[1] * fz * (dr.exit ? -1 : 1), shade(W.panel, -0.1));
        k.box(dr.ax === 0 ? 0.1 : 1.04, 0.12, dr.ax === 0 ? 1.04 : 0.1, cx + thru[0] * fz * (dr.exit ? -1 : 1), DH + 0.04, cz + thru[1] * fz * (dr.exit ? -1 : 1), shade(W.panel, -0.1));
      }
      if (dr.barred) for (let b = 0; b < 3; b++) {
        const y = 0.6 + b * 0.6, tilt = (b - 1) * 0.35;
        for (const sd of [-0.42, 0.42]) {
          if (dr.ax === 0) k.box(0.05, 0.16, 1.1, cx + sd, y, cz, "#4a3420", 0, tilt);
          else k.box(1.1, 0.16, 0.05, cx, y, cz + sd, "#4a3420", 0, 0, tilt);
        }
      }
    }
    // ---- the doors themselves
    const dmat = new THREE.MeshLambertMaterial({ map: doorTex(W) }), emat = new THREE.MeshLambertMaterial({ map: doorTex(W, true), emissive: new THREE.Color("#000000") });
    const dgeo = new THREE.BoxGeometry(0.9, DH - 0.06, 0.06); dgeo.translate(0.45, (DH - 0.06) / 2, 0);
    this.disposables.push(dmat, emat, dgeo);
    for (const dr of h.doors) {
      const pivot = new THREE.Group();
      // hinged at one end of the doorway, in the middle of the wall
      if (dr.ax === 0) { pivot.position.set(dr.x + 0.5, 0, dr.y + 0.05); pivot.rotation.y = -Math.PI / 2; }
      else { pivot.position.set(dr.x + 0.05, 0, dr.y + 0.5); pivot.rotation.y = 0; }
      if (dr.exit) {
        // the way out sits flush with the outer wall
        const [ox, oy] = DIRS[h.exitIn.dir];
        pivot.position.x += ox * 0.42; pivot.position.z += oy * 0.42;
      }
      const m = new THREE.Mesh(dgeo, dr.exit ? emat : dmat); m.castShadow = true; m.receiveShadow = true;
      pivot.add(m);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshLambertMaterial({ color: dr.lock >= 0 ? "#d8b040" : "#8a7040" }));
      knob.position.set(0.8, 1.0, 0.05); pivot.add(knob);
      const knob2 = knob.clone(); knob2.position.z = -0.05; pivot.add(knob2);
      if (dr.lock >= 0 && !dr.exit) {
        // a padlock on a locked door
        const lk = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.05), new THREE.MeshLambertMaterial({ color: "#c8a040", emissive: "#3a2a00" }));
        lk.position.set(0.8, 1.2, 0.07); lk.name = "lock"; pivot.add(lk);
        const lk2 = lk.clone(); lk2.position.z = -0.07; lk2.name = "lock"; pivot.add(lk2);
      }
      this.stage.add(pivot);
      this.doors.push({ pivot, d: dr, base: pivot.rotation.y });
    }
    if (h.exitDoor >= 0) {
      const dr = h.doors[h.exitDoor], [ox, oy] = DIRS[h.exitIn.dir];
      this.sigil.position.set(dr.x + 0.5 - ox * 0.4, DH + 0.42, dr.y + 0.5 - oy * 0.4);
      this.exitLight.position.set(dr.x + 0.5 + ox * 1.4, 1.6, dr.y + 0.5 + oy * 1.4);
      this.exitGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, DH), new THREE.MeshBasicMaterial({ color: "#e8f0ff", fog: false, transparent: true, opacity: 0 }));
      this.exitGlow.position.set(dr.x + 0.5 + ox * 0.75, DH / 2, dr.y + 0.5 + oy * 0.75);
      this.exitGlow.rotation.y = Math.atan2(-ox, -oy);
      this.stage.add(this.exitGlow);
      this.buildOutside(h, W, k);
    }
    // ---- wall decorations
    const paints = new Quads(), wins = new Quads(), rugs = new Quads(), webs = new Quads(), mirrors = new Quads();
    for (const dc of h.decos) {
      const [dx, dy] = DIRS[dc.face % 4];
      const wx = dc.x + 0.5 + dx * 0.5, wz = dc.y + 0.5 + dy * 0.5, rx = -dy, rz = dx;
      switch (dc.kind) {
        case "painting": {
          const col = dc.v % PAINT_COLS, row = Math.floor(dc.v / PAINT_COLS);
          const u0 = col / PAINT_COLS, u1 = (col + 1) / PAINT_COLS, v1 = 1 - (row * 170) / 512, v0 = 1 - ((row + 1) * 170) / 512;
          wallQuad(paints, dc.x, dc.y, dc.face, 1.65, 0.64, 0.86, 0.045, u0, v0, u1, v1);
          // a thin backing board behind the poster (the poster sits in front of it)
          k.box(dx !== 0 ? 0.03 : 0.72, 0.94, dx !== 0 ? 0.72 : 0.03, wx - dx * 0.016, 1.65, wz - dy * 0.016, "#3a3a36");
          break;
        }
        case "window": {
          wallQuad(wins, dc.x, dc.y, dc.face, 1.55, 0.86, 1.36, 0.02);
          k.box(dx !== 0 ? 0.12 : 1.06, 0.08, dx !== 0 ? 1.06 : 0.12, wx - dx * 0.05, 0.84, wz - dy * 0.05, shade(W.panel, 0.1));
          for (const s of [-1, 1]) k.box(dx !== 0 ? 0.06 : 0.32, 2.1, dx !== 0 ? 0.32 : 0.06, wx - dx * 0.07 + rx * s * 0.62, 1.55, wz - dy * 0.07 + rz * s * 0.62, shade(W.paper[1], -0.25));
          k.box(dx !== 0 ? 0.06 : 1.6, 0.08, dx !== 0 ? 1.6 : 0.06, wx - dx * 0.07, 2.62, wz - dy * 0.07, "#3a2a1a");
          break;
        }
        case "mirror": {
          wallQuad(mirrors, dc.x, dc.y, dc.face, 1.5, 0.55, 0.9, 0.04);
          k.box(dx !== 0 ? 0.04 : 0.68, 1.04, dx !== 0 ? 0.68 : 0.04, wx - dx * 0.025, 1.5, wz - dy * 0.025, "#9a7a3a");
          break;
        }
        case "sconce": {
          k.box(dx !== 0 ? 0.06 : 0.14, 0.22, dx !== 0 ? 0.14 : 0.06, wx - dx * 0.03, 1.9, wz - dy * 0.03, "#8a7040");
          k.box(dx !== 0 ? 0.35 : 0.03, 0.03, dx !== 0 ? 0.03 : 0.35, wx - dx * 0.2, 1.88, wz - dy * 0.2, "#8a7040");
          k.cyl(0.035, 0.035, 0.16, wx - dx * 0.4, 1.96, wz - dy * 0.4, "#efe8d8", 8);
          k.cyl(0.07, 0.05, 0.03, wx - dx * 0.4, 1.87, wz - dy * 0.4, "#8a7040", 10);
          break;
        }
        case "chandelier": {
          const x = dc.x, z = dc.y;
          k.cyl(0.012, 0.012, CEIL - 2.6, x, (CEIL + 2.6) / 2, z, "#3a3020", 4);
          k.torus(0.42, 0.02, x, 2.38, z, "#9a7a3a", Math.PI / 2);
          k.cyl(0.06, 0.12, 0.3, x, 2.45, z, "#9a7a3a", 8);
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl(0.025, 0.025, 0.12, x + Math.cos(a) * 0.42, 2.45, z + Math.sin(a) * 0.42, "#efe8d8", 6); }
          break;
        }
        case "panel": {
          // a 1.2 × 0.6 m recessed troffer: a grey frame; the lit diffuser is an instance (below)
          const lw = dc.face === 1 ? 1.24 : 0.64, ld = dc.face === 1 ? 0.64 : 1.24;
          k.box(lw, 0.03, ld, dc.x, CEIL - 0.012, dc.y, "#8a8a84");
          break;
        }
        case "rug": {
          const col = dc.v % 2, row = Math.floor(dc.v / 2) % 2;
          const hw = (dc.face === 1 ? dc.w : dc.h) / 2, hh = (dc.face === 1 ? dc.h : dc.w) / 2;
          const x0 = dc.x - (dc.face === 1 ? hw : hh), x1 = dc.x + (dc.face === 1 ? hw : hh), z0 = dc.y - (dc.face === 1 ? hh : hw), z1 = dc.y + (dc.face === 1 ? hh : hw);
          const u0 = col / 2, u1 = (col + 1) / 2, v0 = 1 - (row + 1) / 2, v1 = 1 - row / 2;
          rugs.quad([x0, 0.012, z1], [x1, 0.012, z1], [x1, 0.012, z0], [x0, 0.012, z0], [0, 1, 0], [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
          break;
        }
        case "web": {
          // across a top corner of the room, from the corner down to the two walls
          const sx = dc.face === 0 || dc.face === 3 ? 1 : -1, sz = dc.face < 2 ? 1 : -1, cx = dc.x, cz = dc.y;
          webs.tri([cx + sx * 0.02, 2.2, cz + sz * 0.02], [cx + sx * 0.9, CEIL - 0.02, cz + sz * 0.02], [cx + sx * 0.02, CEIL - 0.02, cz + sz * 0.9], [-sx * 0.7, -0.4, -sz * 0.7], [0, 1], [1, 1], [0, 0]);
          break;
        }
        case "fusebox": {
          const px = dc.x + 0.5 + dx * 0.44, pz = dc.y + 0.5 + dy * 0.44;
          k.box(dx !== 0 ? 0.12 : 0.6, 0.75, dx !== 0 ? 0.6 : 0.12, px, 1.35, pz, "#3a3a3c");
          k.box(dx !== 0 ? 0.02 : 0.5, 0.62, dx !== 0 ? 0.5 : 0.02, px - dx * 0.065, 1.35, pz - dy * 0.065, "#2a2a2c");
          k.cyl(0.03, 0.03, 0.6, px - dx * 0.06, 2.0, pz - dy * 0.06, "#2a2a2a", 6);
          const n = d.fuses;
          for (let i = 0; i < n; i++) {
            const a = (i - (n - 1) / 2) * 0.09;
            const m = new THREE.Mesh(new THREE.BoxGeometry(dx !== 0 ? 0.03 : 0.05, 0.12, dx !== 0 ? 0.05 : 0.03), new THREE.MeshBasicMaterial({ color: "#3a0a0a" }));
            m.position.set(px - dx * 0.08 + rx * a, 1.4, pz - dy * 0.08 + rz * a);
            this.stage.add(m); this.fuseLights.push(m);
          }
          break;
        }
        case "keypad": {
          const px = dc.x + 0.5 + dx * 0.45, pz = dc.y + 0.5 + dy * 0.45;
          k.box(dx !== 0 ? 0.08 : 0.5, 0.62, dx !== 0 ? 0.5 : 0.08, px, 1.35, pz, "#7a5a24");
          for (let i = 0; i < 8; i++) { const cx2 = (i % 4 - 1.5) * 0.1, cy2 = 1.45 - Math.floor(i / 4) * 0.12; k.box(dx !== 0 ? 0.03 : 0.07, 0.07, dx !== 0 ? 0.07 : 0.03, px - dx * 0.05 + rx * cx2, cy2, pz - dy * 0.05 + rz * cx2, "#c8a860"); }
          this.keypadLed = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff2a1a" }));
          this.keypadLed.position.set(px - dx * 0.05, 1.16, pz - dy * 0.05); this.stage.add(this.keypadLed);
          break;
        }
      }
    }
    // the lit diffusers of the ceiling panels
    {
      const list = h.decos.filter((dc) => dc.kind === "panel");
      if (list.length) {
        const g = new THREE.PlaneGeometry(1.12, 0.52); g.rotateX(Math.PI / 2);
        const im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false, toneMapped: false }), list.length);
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
        list.forEach((dc, j) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), dc.face === 1 ? 0 : Math.PI / 2);
          m4.compose(new THREE.Vector3(dc.x, CEIL - 0.03, dc.y), q, sc);
          im.setMatrixAt(j, m4); im.setColorAt(j, new THREE.Color(0, 0, 0));
          this.panelIdx.push(dc.lamp);
        });
        im.frustumCulled = false;
        this.stage.add(im); this.panels = im;
      }
    }
    // masks on the altar as you bring them
    const altar = h.props.find((p) => p.kind === "altar");
    if (altar) for (let i = 0; i < d.masks; i++) {
      const m = new THREE.Mesh(itemGeo("mask", ["#f0ece4", "#c8a040", "#c83a3a", "#3a6ac8", "#3aa86a", "#a83ac8", "#e8e8e8"][i % 7]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#201810" }));
      const a = (i - (d.masks - 1) / 2) * 0.16, [fx, fy] = DIRS[altar.face];
      m.position.set(altar.x + 0.5 + fy * a - fx * 0.05, 1.12, altar.y + 0.5 - fx * a - fy * 0.05); m.rotation.y = Math.atan2(fx, fy); m.visible = false;
      this.stage.add(m); this.altarMasks.push(m);
    }
    const pm = new THREE.MeshLambertMaterial({ vertexColors: true });
    const props = add(k.build(), pm, true); void props;
    if (paints.idx.length) add(paints.build(), new THREE.MeshLambertMaterial({ map: paintingTex() }));
    if (wins.idx.length) { this.windowMat = new THREE.MeshBasicMaterial({ map: windowTex(W.weather === "storm"), color: "#8a96aa" }); add(wins.build(), this.windowMat, false, false); }
    if (mirrors.idx.length) add(mirrors.build(), new THREE.MeshLambertMaterial({ color: "#3a4048", emissive: "#0a0c10" }));
    if (rugs.idx.length) add(rugs.build(), new THREE.MeshLambertMaterial({ map: rugTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    if (webs.idx.length) add(webs.build(), new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6, color: "#a8a8a8" }), false, false);
    // ---- the lamps: flames, fires and their glows
    const lampCol = new THREE.Color(W.lamp);
    h.lamps.forEach((l, i) => this.lamps.push({ x: l.x, y: l.y, z: l.z, col: lampCol.clone(), k: l.k, kind: l.kind, vis: l.on ? 1 : 0, ph: hash(seed, i) % 1000 / 100 }));
    const pts = (list: number[], size: number, map: THREE.Texture, op: number) => {
      const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3);
      list.forEach((li, j) => { const L = this.lamps[li]; pos[j * 3] = L.x; pos[j * 3 + 1] = L.kind === "panel" ? CEIL - 0.12 : L.z; pos[j * 3 + 2] = L.y; });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ map, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, opacity: op }));
      p.frustumCulled = false; this.stage.add(p); return p;
    };
    this.glowIdx = this.lamps.map((_, i) => i);
    this.flameIdx = []; this.fireIdx = [];
    const flamePos: number[] = [];
    this.lamps.forEach((L, i) => {
      if (L.kind === "fire") this.fireIdx.push(i);
      else if (L.kind === "chandelier") for (let j = 0; j < 6; j++) this.flameIdx.push(i);
      else if (L.kind === "panel" || L.kind === "vend" || L.kind === "candle") { /* lit surfaces and bulbs, no flame */ }
      else this.flameIdx.push(i);
    });
    this.glowPts = pts(this.glowIdx, 1.5, glowTex(), 0.55);
    this.flamePts = pts(this.flameIdx, 0.16, flameTex(), 1);
    this.firePts = pts(this.fireIdx, 0.9, flameTex(), 1);
    // spread the flames of a chandelier and a candelabra over their candles
    {
      const pos = this.flamePts.geometry.attributes.position as THREE.BufferAttribute;
      const seen = new Map<number, number>();
      this.flameIdx.forEach((li, j) => {
        const L = this.lamps[li], n = seen.get(li) ?? 0; seen.set(li, n + 1);
        if (L.kind === "chandelier") { const a = (n / 6) * Math.PI * 2; pos.setXYZ(j, L.x + Math.cos(a) * 0.42, 2.56, L.y + Math.sin(a) * 0.42); }
        else if (L.kind === "candelabra") pos.setXYZ(j, L.x, 1.5, L.y);
        else if (L.kind === "sconce") pos.setXYZ(j, L.x, 2.08, L.y);
        else if (L.kind === "candle") pos.setXYZ(j, L.x, L.z + 0.1, L.y);
        flamePos.push(j);
      });
      pos.needsUpdate = true;
    }
    if (this.fireIdx.length) {
      const sp = new Float32Array(this.fireIdx.length * 6 * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(sp, 3));
      this.smoke = new THREE.Points(g, new THREE.PointsMaterial({ map: smokeTex(), size: 0.7, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.18, color: "#3a3430" }));
      this.smoke.frustumCulled = false; this.stage.add(this.smoke);
    }
    // ---- the things you pick up
    const icol: Record<string, string> = { key: "#ffd23a", fuse: "#8ad8ff", mask: "#f0ece4", musicbox: "#ffc8e8", battery: "#7affc8", heart: "#ff4a6a", shard: "#c8d8ff", note: "#fff0c0" };
    for (const it of h.items) {
      let o: THREE.Object3D;
      if (it.kind === "note") {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.32), new THREE.MeshLambertMaterial({ map: noteTex(h.code.sym[it.idx] ?? 0, h.code.dig[it.idx] ?? 0), emissive: "#2a2418", side: THREE.DoubleSide }));
        if (it.face >= 0) { const [fx, fy] = DIRS[it.face]; m.position.set(it.x - fx * 0.005, it.z, it.y - fy * 0.005); m.rotation.y = Math.atan2(-fx, -fy); }
        else { m.position.set(it.x, it.z, it.y); m.rotation.x = -Math.PI / 2; m.rotation.z = (hash(it.id, seed) % 100) / 30; m.position.y = it.z; }
        o = m;
      } else {
        const m = new THREE.Mesh(itemGeo(it.kind, icol[it.kind]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(icol[it.kind]).multiplyScalar(it.kind === "shard" || it.kind === "heart" || it.kind === "fuse" ? 0.5 : 0.18) }));
        m.position.set(it.x, it.z, it.y);
        if (it.kind === "key") m.scale.setScalar(1.5);
        o = m;
      }
      o.visible = it.prop < 0;
      this.stage.add(o);
      let glow: THREE.Sprite | null = null;
      if (it.kind !== "note" || it.face < 0) {
        glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: icol[it.kind], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: it.kind === "shard" ? 0.35 : 0.6 }));
        const s = it.kind === "key" ? 0.75 : it.kind === "shard" ? 0.45 : 0.6; glow.scale.set(s, s, 1); glow.position.copy(o.position); glow.visible = o.visible;
        this.stage.add(glow);
      }
      this.items.push({ o, glow, id: it.id, y: o.position.y, spin: it.kind !== "note" });
    }
    // ---- the creatures
    for (const c of s.cs) {
      const rig = c.kind === "hum" ? humRig("#9aa4a0", W.eyes, c.i) : c.kind === "crawler" ? crawlerRig("#b8b2a2") : striderRig(W.eyes, W.mask, c.elder);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c.kind === "hum" ? "#a8c8ff" : c.kind === "crawler" ? "#ff5a3a" : W.eyes, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
      glow.scale.set(c.kind === "crawler" ? 0.4 : 0.26, c.kind === "crawler" ? 0.2 : 0.1, 1);
      this.stage.add(rig.root, glow);
      this.cvs.push({ rig, glow, c, head: 0 });
    }
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.compile(this.scene, this.camera);
  }
  /** one side of a wall tile next to (x, y): f is the side (DIRS), from y0 to y1 up */
  private wallSide(q: Quads, x: number, y: number, f: number, y0: number, y1: number, inward = false) {
    // inward: the face of the doorway's lintel, seen from the room on that side
    let L: number[], R: number[], u: number, n: number[];
    const fa = inward ? (f + 2) % 4 : f;
    if (!inward) {
      if (f === 0) { L = [x, y]; R = [x + 1, y]; u = x; n = [0, 0, 1]; }
      else if (f === 2) { L = [x + 1, y + 1]; R = [x, y + 1]; u = -(x + 1); n = [0, 0, -1]; }
      else if (f === 1) { L = [x + 1, y]; R = [x + 1, y + 1]; u = y; n = [-1, 0, 0]; }
      else { L = [x, y + 1]; R = [x, y]; u = -(y + 1); n = [1, 0, 0]; }
    } else {
      // the lintel face on side f of the door tile looks out of the doorway (towards side f)
      if (f === 0) { L = [x + 1, y]; R = [x, y]; u = -(x + 1); n = [0, 0, -1]; }
      else if (f === 2) { L = [x, y + 1]; R = [x + 1, y + 1]; u = x; n = [0, 0, 1]; }
      else if (f === 1) { L = [x + 1, y + 1]; R = [x + 1, y]; u = -(y + 1); n = [1, 0, 0]; }
      else { L = [x, y]; R = [x, y + 1]; u = y; n = [-1, 0, 0]; }
    }
    void fa;
    const u0 = u / 1.5, u1 = (u + 1) / 1.5, v0 = y0 / CEIL, v1 = y1 / CEIL;
    q.quad([L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], y1, R[1]], [L[0], y1, L[1]], n, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
  }
  /** the garden beyond the way out (seen in the escape): the halls front, a lawn in the mist, bare trees, the moon */
  private buildOutside(h: House, W: World, k: Kit) {
    const dr = h.doors[h.exitDoor], dir = h.exitIn.dir, [ox, oy] = DIRS[dir];
    // the line of the outer wall's outside face
    const fx = dir === 1 ? h.W : dir === 3 ? 0 : 0, fz = dir === 2 ? h.H : dir === 0 ? 0 : 0;
    const along = dir % 2 === 0 ? [1, 0] : [0, 1];
    const len = dir % 2 === 0 ? h.W : h.H, d0 = dir % 2 === 0 ? dr.x : dr.y;
    const q = new Quads();
    const P = (a: number, y: number) => (dir % 2 === 0 ? [a, y, fz] : [fx, y, a]);
    const n = [ox, 0, oy];
    const face = (a0: number, a1: number, y0: number, y1: number) => {
      // seen from outside: the right hand points along -along for dirs 0/1 ... keep winding facing outward
      const flip = dir === 0 || dir === 1;
      const A = flip ? a1 : a0, B = flip ? a0 : a1;
      q.quad(P(A, y0), P(B, y0), P(B, y1), P(A, y1), n, [A / 1.5, y0 / 3], [B / 1.5, y0 / 3], [B / 1.5, y1 / 3], [A / 1.5, y1 / 3]);
    };
    face(-2, d0, 0, 7); face(d0 + 1, len + 2, 0, 7); face(d0, d0 + 1, DH, 7);
    const wall = new THREE.Mesh(q.build(), new THREE.MeshLambertMaterial({ map: wallTex({ ...W, wall: "stone", paper: ["#3a3a40", "#2a2a30"] } as World, 99) }));
    this.outside.add(wall);
    // the lawn and the path
    const g = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: "#1a2418" }));
    g.rotation.x = -Math.PI / 2; g.position.set(dr.x + 0.5 + ox * 40, -0.01, dr.y + 0.5 + oy * 40); this.outside.add(g);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(dir % 2 === 0 ? 1.4 : 30, dir % 2 === 0 ? 30 : 1.4), new THREE.MeshLambertMaterial({ color: "#4a4438" }));
    path.rotation.x = -Math.PI / 2; path.position.set(dr.x + 0.5 + ox * 15, 0.0, dr.y + 0.5 + oy * 15); this.outside.add(path);
    // steps, lanterns by the door, bare trees, a fence
    const r = new Rng(h.def.seed);
    for (const s of [-1, 1]) {
      const lx = dr.x + 0.5 + ox * 0.6 + along[0] * s * 0.9, lz = dr.y + 0.5 + oy * 0.6 + along[1] * s * 0.9;
      k.box(0.12, 0.3, 0.12, lx, 2.4, lz, "#1a1a1a");
    }
    for (let i = 0; i < 14; i++) {
      const a = r.range(-14, 14), dist = r.range(5, 26);
      const tx = dr.x + 0.5 + ox * dist + along[0] * a, tz = dr.y + 0.5 + oy * dist + along[1] * a;
      if (Math.abs(a) < 2) continue;
      const hgt = r.range(3, 6);
      k.cyl(0.08, 0.2, hgt, tx, hgt / 2, tz, "#141210", 6);
      for (let b = 0; b < 4; b++) { const ang = r.range(0, Math.PI * 2); k.cyl(0.02, 0.06, hgt * 0.45, tx + Math.cos(ang) * 0.4, hgt * r.range(0.55, 0.85), tz + Math.sin(ang) * 0.4, "#141210", 4, Math.cos(ang) * 0.8, Math.sin(ang) * 0.8); }
    }
    for (let a = -12; a <= 12; a += 0.5) if (Math.abs(a) > 1.2) { const x = dr.x + 0.5 + ox * 9 + along[0] * a, z = dr.y + 0.5 + oy * 9 + along[1] * a; k.box(0.05, 1.1, 0.05, x, 0.55, z, "#101010"); k.cone(0.04, 0.12, x, 1.15, z, "#101010", 4); }
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#dfe8ff", fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    moon.scale.set(9, 9, 1); moon.position.set(dr.x + 0.5 + ox * 40 + along[0] * 10, 18, dr.y + 0.5 + oy * 40 + along[1] * 10); this.outside.add(moon);
    const moonLight = new THREE.DirectionalLight("#9ab0ff", 0.6); moonLight.position.copy(moon.position); moonLight.target.position.set(dr.x + 0.5, 0, dr.y + 0.5);
    this.outside.add(moonLight, moonLight.target);
    this.outside.visible = false;
  }
  private resetMote(i: number, anywhere: boolean) {
    const c = this.camera.position, j = i * 3, drips = this.W.motes === "drips" || this.W.motes === "snow";
    this.motePos[j] = c.x + (Math.random() - 0.5) * 12;
    this.motePos[j + 1] = anywhere ? Math.random() * CEIL : drips ? CEIL - 0.1 : Math.random() * CEIL;
    this.motePos[j + 2] = c.z + (Math.random() - 0.5) * 12;
    const up = this.W.motes === "embers" ? 0.25 : this.W.motes === "drips" ? -2.4 : this.W.motes === "snow" ? -0.35 : this.W.motes === "ash" ? -0.12 : 0;
    this.moteVel[j] = (Math.random() - 0.5) * 0.08; this.moteVel[j + 1] = up + (Math.random() - 0.5) * 0.04; this.moteVel[j + 2] = (Math.random() - 0.5) * 0.08;
  }

  // ---------------------------------------------------------------- per frame
  /** lightning at the windows */
  flashSky() { this.sky = 1; }
  /** the lamps go out one after another, towards you */
  blowOut() { this.lampOutAt = this.time; }
  /** where a creature's face is (for the camera) */
  facePos(i: number, out: THREE.Vector3) {
    const v = this.cvs[i]; if (!v) return out.set(0, 1.6, 0);
    return v.rig.head.getWorldPosition(out);
  }
  /** the escape: the garden shows, the doorway pours light */
  showOutside(on: boolean) { this.outside.visible = on; }

  render(s: Sim, cam: AfCam, dt: number, eyes: Shot, firstPerson: boolean) {
    const h = s.h, p = s.p, W = this.W;
    this.time += dt;
    const t = this.time;
    cam.aspect = this.aspect;
    cam.update(dt, eyes, this.camera);
    const cp = this.camera.position;
    // doors
    for (const v of this.doors) {
      const dr = v.d;
      // a door swings away from whoever opened it; the way out swings outwards
      const sg = dr.exit ? (h.exitIn.dir === 1 || h.exitIn.dir === 2 ? 1 : -1) * (dr.ax === 0 ? 1 : -1) : dr.swing * (dr.ax === 0 ? 1 : -1);
      v.pivot.rotation.y = v.base + sg * dr.open * (dr.exit ? 1.9 : 1.75);
      if (dr.lock < 0) v.pivot.children.forEach((ch) => { if (ch.name === "lock") ch.visible = false; });
    }
    // the things you pick up
    for (const iv of this.items) {
      const it = h.items[iv.id];
      const show = !it.taken && (it.prop < 0 || h.props[it.prop].searched);
      iv.o.visible = show && it.prop < 0;
      if (iv.glow) iv.glow.visible = iv.o.visible;
      if (!iv.o.visible) continue;
      if (iv.spin) { iv.o.rotation.y = t * 1.4 + iv.id; iv.o.position.y = iv.y + Math.sin(t * 2 + iv.id) * 0.04; }
      if (iv.glow) { iv.glow.position.copy(iv.o.position); (iv.glow.material as THREE.SpriteMaterial).opacity = 0.45 + Math.sin(t * 3 + iv.id) * 0.15; }
    }
    // the lamps: flicker, go out (the boss's lights-out, one after another towards you) and come back
    const lampCol = _c.set(W.lamp);
    h.lamps.forEach((l, i) => {
      const L = this.lamps[i];
      let want = l.on ? 1 : 0;
      if (this.lampOutAt >= 0 && !l.on) { const delay = Math.max(0, 10 - Math.hypot(L.x - cp.x, L.y - cp.z)) * 0.08; if (t - this.lampOutAt < delay) want = L.vis; }
      L.vis += (want - L.vis) * Math.min(1, dt * (want > L.vis ? 2.5 : 9));
      L.col.copy(lampCol);
    });
    const flick = (L: LampView, sp = 1) => {
      if (L.kind === "panel" || L.kind === "vend") {
        // a fluorescent tube: steady, a faint mains shimmer, and now and then a stutter (fast on-off for a moment)
        const st = Math.sin(t * 0.7 + L.ph * 5.3) > 0.975 || Math.sin(t * 0.23 + L.ph * 2.1) > 0.992;
        return st ? (Math.sin(t * 47 + L.ph) > 0.1 ? 0.15 : 0.95) : 0.96 + Math.sin(t * 31 + L.ph) * 0.02;
      }
      return 0.82 + Math.sin(t * 9 * sp + L.ph) * 0.07 + Math.sin(t * 23 * sp + L.ph * 2) * 0.05 + (Math.sin(t * 2.7 + L.ph * 3) > 0.96 ? -0.25 : 0);
    };
    if (this.panels) {
      const im = this.panels, c3 = _c2;
      this.panelIdx.forEach((li, j) => {
        const L = this.lamps[li], f = L.vis * flick(L);
        // an off tube is a dull grey diffuser, a lit one is near white tinted by the level's tubes
        c3.setRGB(0.09 + (0.55 + L.col.r * 0.6) * f, 0.09 + (0.55 + L.col.g * 0.6) * f, 0.085 + (0.5 + L.col.b * 0.6) * f);
        im.setColorAt(j, c3);
      });
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
    const setCols = (pts: THREE.Points | null, idx: number[], k: number, sp = 1) => {
      if (!pts) return;
      const col = pts.geometry.attributes.color as THREE.BufferAttribute;
      idx.forEach((li, j) => { const L = this.lamps[li], f = L.vis * flick(L, sp) * k; col.setXYZ(j, L.col.r * f, L.col.g * f, L.col.b * f); });
      col.needsUpdate = true;
    };
    setCols(this.glowPts, this.glowIdx, 0.5);
    setCols(this.flamePts, this.flameIdx, 1.4, 1.3);
    setCols(this.firePts, this.fireIdx, 1.3, 0.8);
    if (this.smoke) {
      const sp = this.smoke.geometry.attributes.position as THREE.BufferAttribute;
      this.fireIdx.forEach((li, j) => { const L = this.lamps[li]; for (let k = 0; k < 6; k++) { const ph = (t * 0.35 + k / 6) % 1; sp.setXYZ(j * 6 + k, L.x + Math.sin(t + k) * 0.1 * ph, 0.5 + ph * 1.2, L.y + Math.cos(t * 0.8 + k) * 0.1 * ph); } });
      sp.needsUpdate = true;
    }
    // the nearest lit lamps get the real lights (a lamp keeps its light while it stays among the nearest)
    {
      const near: { i: number; d: number }[] = [];
      this.lamps.forEach((L, i) => { if (L.vis < 0.02) return; const d = Math.hypot(L.x - cp.x, L.y - cp.z, L.z - cp.y); if (d < 16) near.push({ i, d: d / (0.6 + L.k * 0.4) }); });
      near.sort((a, b) => a.d - b.d);
      const want = near.slice(0, this.pool.length).map((x) => x.i);
      for (let si = 0; si < this.pool.length; si++) if (this.slot[si] >= 0 && !want.includes(this.slot[si])) this.slot[si] = -1;
      for (const li of want) if (!this.slot.includes(li)) { const free = this.slot.indexOf(-1); if (free >= 0) this.slot[free] = li; }
      for (let si = 0; si < this.pool.length; si++) {
        const li = this.slot[si], P = this.pool[si];
        if (li < 0) { P.intensity *= 0.8; continue; }
        const L = this.lamps[li];
        P.position.set(L.x, L.kind === "fire" ? 0.7 : L.kind === "panel" ? CEIL - 0.3 : L.z + 0.15, L.y);
        const base = L.kind === "fire" ? 9 : L.kind === "chandelier" ? 10 : L.kind === "panel" ? 6.5 : L.kind === "vend" ? 3.2 : L.kind === "sconce" ? 4.2 : 3.4;
        P.distance = L.kind === "chandelier" || L.kind === "fire" || L.kind === "panel" ? 9 : 7;
        P.color.copy(L.col);
        P.intensity += (base * L.k * L.vis * flick(L) - P.intensity) * Math.min(1, dt * 10);
      }
    }
    // your light: from your eyes (or your lantern in a cinematic shot), flickering when the battery runs low
    {
      const on = p.light && p.hidden < 0 && s.caughtT <= 0 && p.battery > 0;
      const low = p.battery < 0.15 ? (Math.sin(t * 31) > 0.3 || Math.sin(t * 7) > 0.8 ? 0.35 : 1) : 1;
      const ey = s.p.mode === "sneak" ? 1.3 : EYE;
      if (firstPerson) {
        _v.set(0.14, -0.16, -0.1).applyQuaternion(this.camera.quaternion).add(cp);
        this.flash.position.copy(_v);
        _v2.set(0, 0, -1).applyQuaternion(this.camera.quaternion).multiplyScalar(6).add(cp);
        this.flash.target.position.copy(_v2);
      } else {
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        this.flash.position.set(p.x + fx * 0.3, ey - 0.2, p.y + fz * 0.3);
        this.flash.target.position.set(p.x + fx * 6, ey - 0.2 + Math.sin(p.pitch) * 6, p.y + fz * 6);
      }
      this.flash.color.copy(this.beamCol);
      this.flash.angle = 0.5 * this.beamK;
      this.flash.distance = 15 * Math.sqrt(this.beamK);
      // a wall right in front of you would burn white: dim the beam as the nearest surface ahead comes close
      _v3.copy(this.flash.target.position).sub(this.flash.position).normalize();
      const near = this.aheadDist(s, this.flash.position, _v3);
      this.flashK += (Math.min(1, Math.pow(Math.max(0.3, near) / 2.3, 1.45)) - this.flashK) * Math.min(1, dt * 10);
      this.flash.intensity += ((on ? 34 * low * this.flashK : 0) - this.flash.intensity) * Math.min(1, dt * 25);
    }
    // the creatures
    for (const v of this.cvs) this.animate(v, s, dt, t);
    // the way out: the sigil, the fuse box, the cipher lock's light, the masks on the altar, the light beyond the door
    {
      const open = s.sealOpen && (h.doors[h.exitDoor].lock < 0 || p.keys[h.doors[h.exitDoor].lock]);
      const sm = this.sigil.material as THREE.SpriteMaterial;
      sm.color.set(open ? "#ffd23a" : "#ff2a1a");
      sm.opacity = open ? 0.75 + Math.sin(t * 4) * 0.25 : 0.35 + Math.sin(t * 1.5) * 0.1;
      this.sigil.scale.setScalar(open ? 0.85 + Math.sin(t * 4) * 0.06 : 0.6);
      this.fuseLights.forEach((m, i) => (m.material as THREE.MeshBasicMaterial).color.set(i < p.fusesIn ? "#8ad8ff" : "#2a0a0a"));
      this.altarMasks.forEach((m, i) => (m.visible = i < p.masksIn));
      if (this.keypadLed) (this.keypadLed.material as THREE.MeshBasicMaterial).color.set(s.codeDone ? "#3aff6a" : "#ff2a1a");
      const ed = h.doors[h.exitDoor];
      const k = ed ? ed.open : 0;
      if (this.exitGlow) { (this.exitGlow.material as THREE.MeshBasicMaterial).opacity = k; this.exitGlow.visible = k > 0.01; }
      this.exitLight.intensity = k * 14;
    }
    // the Whisper
    {
      const k = clamp(s.senseT / 0.6, 0, 1) * clamp((3.6 - s.senseT) / 0.3 + 0.2, 0, 1);
      const pos = this.sense.geometry.attributes.position as THREE.BufferAttribute, col = this.sense.geometry.attributes.color as THREE.BufferAttribute;
      let n = 0;
      if (k > 0.01) {
        const put = (x: number, y: number, z: number, c: string, m = 1) => { if (n >= 48) return; pos.setXYZ(n, x, y, z); _c.set(c).multiplyScalar(k * m); col.setXYZ(n, _c.r, _c.g, _c.b); n++; };
        for (const id of s.wanted()) { const it = h.items[id]; put(it.x, it.prop >= 0 ? 0.8 : it.z, it.y, "#ffd23a"); }
        if (s.def.candles > 0) for (const pr of h.props) if (pr.kind === "candelabra" && pr.lamp >= 0 && h.lamps[pr.lamp].ritual && !h.lamps[pr.lamp].on) put(pr.x + 0.5, 1.5, pr.y + 0.5, "#ffb060");
        if (h.seal.kind !== "none" && !s.sealOpen) put(h.seal.x + 0.5, 1.3, h.seal.y + 0.5, "#8ad8ff", 0.8);
        if (s.sealOpen) { const ed = h.doors[h.exitDoor]; put(ed.x + 0.5, 1.2, ed.y + 0.5, "#7aff9a", 1.2); }
        for (const c of s.cs) put(c.x, c.kind === "crawler" ? 0.5 : c.kind === "hum" ? 0.8 : 1.6, c.y, "#ff2a1a", 1.2);
      }
      for (let i = n; i < 48; i++) { pos.setXYZ(i, 0, -50, 0); col.setXYZ(i, 0, 0, 0); }
      pos.needsUpdate = true; col.needsUpdate = true;
    }
    // dust
    {
      for (let i = 0; i < this.motePos.length / 3; i++) {
        const j = i * 3;
        this.motePos[j] += (this.moteVel[j] + Math.sin(t * 0.3 + i) * 0.03) * dt; this.motePos[j + 1] += this.moteVel[j + 1] * dt; this.motePos[j + 2] += (this.moteVel[j + 2] + Math.cos(t * 0.27 + i) * 0.03) * dt;
        const dx = this.motePos[j] - cp.x, dz = this.motePos[j + 2] - cp.z;
        if (Math.abs(dx) > 6 || Math.abs(dz) > 6 || this.motePos[j + 1] < 0 || this.motePos[j + 1] > CEIL) this.resetMote(i, false);
      }
      (this.motes.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    // lightning
    this.sky = Math.max(0, this.sky - dt * 2.2);
    const bolt = this.sky > 0.75 || (this.sky > 0.35 && this.sky < 0.5) ? this.sky : this.sky * 0.3;
    this.hemi.intensity = 0.16 * W.ambK + bolt * 0.9;
    if (this.windowMat) this.windowMat.color.setScalar(0.55 + bolt * 2.2);
    // you, in the cinematic shots
    {
      const d = Math.hypot(cp.x - p.x, cp.z - p.y);
      this.player.visible = !firstPerson && d > 0.5 && p.hidden < 0;
      if (this.player.visible) {
        this.player.position.set(p.x, 0, p.y);
        this.player.rotation.y = p.yaw + Math.PI;
        const mv = Math.hypot(p.vx, p.vy);
        this.player.position.y = Math.abs(Math.sin(t * 8)) * 0.03 * Math.min(1, mv);
        this.playerArm.rotation.x = -0.9 + Math.sin(t * 8) * 0.08 * Math.min(1, mv);
        this.playerGlow.visible = p.light;
      }
    }
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
  private animate(v: CView, s: Sim, dt: number, t: number) {
    const c = v.c, r = v.rig, p = s.p;
    r.root.position.set(c.x, 0, c.y);
    r.root.rotation.y = c.yaw + Math.PI;
    const ph = c.walkPh * 3.2;
    const moving = c.v > 0.1 && c.state !== "wait";
    const toP = Math.atan2(p.x - c.x, p.y - c.y) - (c.yaw + Math.PI);
    const look = Math.atan2(Math.sin(toP), Math.cos(toP));
    if (c.kind === "strider") {
      const run = c.state === "chase";
      r.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.05 : Math.sin(t * 1.3) * 0.015;
      r.body.rotation.x = run ? 0.22 : 0.04;
      r.body.rotation.z = moving ? Math.sin(ph) * 0.05 : 0;
      r.armL.rotation.x = run ? -1.15 + Math.sin(ph * 2) * 0.2 : Math.sin(ph) * 0.3;
      r.armR.rotation.x = run ? -1.15 - Math.sin(ph * 2) * 0.2 : -Math.sin(ph) * 0.3;
      r.armL.rotation.z = -0.08; r.armR.rotation.z = 0.08;
      // the head: it looks for you, then right at you
      v.head += ((c.sees || c.state === "chase" || c.state === "grab" ? clamp(look, -1.1, 1.1) : Math.sin(t * 0.7 + c.i) * 0.6) - v.head) * Math.min(1, dt * 4);
      r.head.rotation.y = v.head;
      r.head.rotation.z = Math.sin(t * 0.9 + c.i) * 0.12;
    } else if (c.kind === "hum") {
      // frozen while you look; when it moves, it jerks
      if (!c.frozen && moving) {
        r.body.rotation.z = Math.sin(t * 31 + c.i) * 0.08;
        r.body.position.y = Math.abs(Math.sin(ph * 1.6)) * 0.04;
        r.armL.rotation.x = -0.9 + Math.sin(t * 17) * 0.2; r.armR.rotation.x = -0.9 + Math.cos(t * 19) * 0.2;
        v.head = clamp(look, -1.4, 1.4);
      }
      r.head.rotation.y = v.head; r.head.rotation.z = 0.35;
    } else {
      const run = c.state === "chase" || c.state === "hunt";
      const sp = moving ? (run ? 2.2 : 1.2) : 0.2;
      r.legs.forEach((g, i) => { g.rotation.x = Math.sin(ph * sp + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45; g.rotation.y = Math.sin(ph * sp + i) * 0.15; });
      r.body.position.y = 0.55 + Math.sin(ph * sp * 2) * 0.03;
      r.head.rotation.y = Math.sin(t * 3 + c.i) * 0.4; r.head.rotation.x = run ? -0.25 : 0.1;
    }
    // the eyes
    const hunting = c.state === "chase" || c.state === "grab", wary = c.state === "hunt" || c.state === "search" || (this.introEyes && c.state === "wait");
    r.eyeMat.color.set(c.kind === "hum" ? "#1a1a3a" : c.kind === "crawler" ? "#000000" : this.W.eyes).multiplyScalar(hunting ? 2.2 : wary ? 1.4 : 0.9);
    r.head.getWorldPosition(_v);
    v.glow.position.copy(_v).add(_v2.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)).multiplyScalar(0.18)).setY(_v.y + (c.kind === "strider" ? 0.15 : 0.12));
    const gm = v.glow.material as THREE.SpriteMaterial;
    gm.opacity = c.kind === "hum" ? 0 : c.kind === "crawler" ? (hunting ? 0.25 : 0) : hunting ? 0.95 : wary ? 0.6 : 0.35;
    v.glow.visible = gm.opacity > 0.01 && (c.state !== "wait" || this.introEyes);
  }

  /** how far the beam goes before it meets a wall, a shut door, the floor or the ceiling */
  private aheadDist(s: Sim, o: THREE.Vector3, d: THREE.Vector3) {
    let best = 6;
    if (d.y < -0.04) best = Math.min(best, o.y / -d.y);
    if (d.y > 0.04) best = Math.min(best, (CEIL - o.y) / d.y);
    const W = s.h.W, H = s.h.H;
    for (let k = 0.08; k < best; k += 0.08) {
      const tx = Math.floor(o.x + d.x * k), ty = Math.floor(o.z + d.z * k);
      if (tx < 0 || ty < 0 || tx >= W || ty >= H || s.sightSolid(tx, ty)) { best = k; break; }
    }
    return best;
  }
  dispose() {
    this.gov.dispose();
    this.clear();
    this.sense.geometry.dispose(); (this.sense.material as THREE.Material).dispose();
    this.motes.geometry.dispose(); this.moteMat.dispose();
    (this.sigil.material as THREE.Material).dispose();
    this.player.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    disposeArt();
  }
}
