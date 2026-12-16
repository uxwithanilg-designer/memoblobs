// Ashkeep — the 3D renderer. A stretch of the dungeon is built once per stage from its plan: the walls (each depth's
// stone, brick, rock, panelling or hangings), the flagstones and the vault overhead as three meshes; every piece of
// furniture in one coloured mesh; stone jambs and pointed arches round the doorways, plank doors that swing, planks
// nailed over the ones you can't use; tapestries, shield crests, arrow slits, chains from the vault, cobwebs; wall
// torches, iron candle rings, hearths and braziers (each flame flickers on its own, the nearest few cast real light,
// the rest glow); the traps (spikes that rise from their plates, blades that swing from the vault, pressure plates
// and their darts, iron gates that slam down in the arches); the things you pick up (gently turning, each with a
// glow); the creatures and their eyes; dust, ash, snow or embers in the air; the lantern in your hand and its beam;
// the flare when you burn one; the winch, the rune seal and the relic altar; the portcullis over the Great Gate with
// the crown above it (red while it's shut, gold once it's open), and the moat, the drawbridge and the night beyond.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, shadowsFor, type Quality } from "@/lib/perf";
import { PAINT_COLS, PAINT_ROWS, ceilTex, disposeArt, doorTex, flameTex, floorTex, glowTex, noteTex, paintingTex, rugTex, shieldTex, sigilTex, smokeTex, wallTex, webTex, windowTex } from "./art";
import type { AkCam, Shot } from "./camera";
import { Rng, clamp, hash, mix, shade } from "./core";
import { DOOR, WALL, type House, type Trap } from "./house";
import { Kit, furnish, gaolerRig, gnawerRig, itemGeo, knightRig, type Pal, type Rig } from "./models";
import { DIRS } from "./path";
import type { Creature, Sim } from "./sim";
import { WORLDS, type World } from "./worlds";

export const CEIL = 3, DH = 2.25, EYE = 1.62;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _c = new THREE.Color();
const IRON = "#2e2b28";

/** a growing mesh of textured quads (walls, floors, tapestries...) */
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
/** an iron portcullis w wide and h tall, centred on x, standing from y 0, its spikes pointing down */
function portcullisGeo(w: number, h: number) {
  const k = new Kit(), n = 7;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * (w - 0.08); k.box(0.04, h, 0.04, x, h / 2, 0, IRON); k.cone(0.03, 0.12, x, -0.05, 0, IRON, 4, Math.PI); }
  for (let j = 1; j <= 6; j++) k.box(w, 0.04, 0.03, 0, (j / 6.4) * h, 0.0, shade(IRON, 0.08));
  return k.build();
}

interface DoorView { pivot: THREE.Group; d: House["doors"][number]; base: number; lift: boolean }
interface ItemView { o: THREE.Object3D; glow: THREE.Sprite | null; id: number; y: number; spin: boolean }
interface CView { rig: Rig; glow: THREE.Sprite; c: Creature; head: number }
interface TrapView { tr: Trap; part: THREE.Object3D; darts: THREE.Group | null; amp: number }
type LampView = { x: number; y: number; z: number; col: THREE.Color; k: number; kind: string; vis: number; ph: number };

export class AK3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(75, 1, 0.05, 70);
  private composer: EffectComposer | null = null;
  private gov: FrameGovernor; private basePr = 1;
  private w = 1; private h = 1;
  private q: Quality;
  private hemi = new THREE.HemisphereLight("#ffffff", "#202020", 0.3);
  readonly flash: THREE.SpotLight;
  private flareLight: THREE.PointLight; private flareGlow: THREE.Sprite;
  /** a warm light the director hangs over something it wants you to see (a new trap), and the trap it's showing */
  private revealLight: THREE.PointLight; private revealT = 0; private revealDur = 0; private revealTrap = -1;
  private pool: THREE.PointLight[] = [];
  private slot: number[] = [];
  private stage = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private doors: DoorView[] = [];
  private items: ItemView[] = [];
  private cvs: CView[] = [];
  private traps: TrapView[] = [];
  private lamps: LampView[] = [];
  private glowPts: THREE.Points | null = null; private flamePts: THREE.Points | null = null; private torchPts: THREE.Points | null = null; private firePts: THREE.Points | null = null;
  private glowIdx: number[] = []; private flameIdx: number[] = []; private torchIdx: number[] = []; private fireIdx: number[] = [];
  private windowMat: THREE.MeshBasicMaterial | null = null;
  private motes: THREE.Points; private motePos: Float32Array; private moteVel: Float32Array; private moteMat: THREE.PointsMaterial;
  private sense: THREE.Points; private sensePos: Float32Array; private senseCol: Float32Array;
  private sigil: THREE.Sprite; private exitGlow: THREE.Mesh | null = null; private exitLight: THREE.PointLight;
  private fuseLights: THREE.Mesh[] = []; private altarMasks: THREE.Mesh[] = []; private keypadLed: THREE.Mesh | null = null;
  private outside = new THREE.Group();
  readonly player: THREE.Group;
  private playerArm: THREE.Group; private playerGlow: THREE.Sprite;
  /** the lantern in your hand (first person) */
  private lantern: THREE.Group; private lanternGlass: THREE.MeshBasicMaterial;
  private sky = 0;
  private W: World = WORLDS[0];
  private time = 0;
  private smoke: THREE.Points | null = null;
  /** the beam's base strength (the lantern you carry) */
  beamK = 1; beamCol = new THREE.Color("#ffd090");
  private flashK = 1;
  /** the opening shots: eyes in the dark light up even before it wakes */
  introEyes = false;
  private lampOutAt = -1;
  private shared: { dispose(): void }[] = [];
  private spikeGeo: THREE.BufferGeometry; private dartGeo: THREE.BufferGeometry; private ironMat: THREE.MeshLambertMaterial; private bladeMat: THREE.MeshLambertMaterial; private edgeMat: THREE.MeshBasicMaterial;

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
    this.flash = new THREE.SpotLight("#ffd090", 30, 15, 0.52, 0.6, 1.6);
    this.flash.castShadow = shadows;
    this.flash.shadow.mapSize.set(512, 512); this.flash.shadow.camera.near = 0.2; this.flash.shadow.camera.far = 16; this.flash.shadow.bias = -0.002;
    this.scene.add(this.flash, this.flash.target);
    // the flare: a burst of red fire from your hand
    this.flareLight = new THREE.PointLight("#ff7a3a", 0, 11, 1.3); this.scene.add(this.flareLight);
    this.revealLight = new THREE.PointLight("#ffd2a0", 0, 5.5, 1.4); this.scene.add(this.revealLight);
    this.flareGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ff9a5a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.flareGlow.visible = false; this.scene.add(this.flareGlow);
    // the nearest lamps cast real light
    const n = quality === "low" ? 3 : isPhone() ? 4 : 6;
    for (let i = 0; i < n; i++) { const p = new THREE.PointLight("#ffb060", 0, 8, 1.6); this.pool.push(p); this.slot.push(-1); this.scene.add(p); }
    this.exitLight = new THREE.PointLight("#bcd0ff", 0, 12, 1.4); this.scene.add(this.exitLight);
    // dust in the air
    const M = 260;
    this.motePos = new Float32Array(M * 3); this.moteVel = new Float32Array(M * 3);
    const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({ map: glowTex(), size: 0.035, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55, color: "#c8b8a0" });
    this.motes = new THREE.Points(mg, this.moteMat); this.motes.frustumCulled = false; this.scene.add(this.motes);
    // the Sense: what you need (and what hunts you) shows through the walls
    this.sensePos = new Float32Array(48 * 3); this.senseCol = new Float32Array(48 * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(this.sensePos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(this.senseCol, 3));
    this.sense = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTex(), size: 1.1, sizeAttenuation: true, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexColors: true }));
    this.sense.frustumCulled = false; this.sense.renderOrder = 10; this.scene.add(this.sense);
    this.sigil = new THREE.Sprite(new THREE.SpriteMaterial({ map: sigilTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ff3a2a" }));
    this.sigil.scale.set(0.7, 0.7, 1); this.scene.add(this.sigil);
    // you, for the cinematic shots: a hooded travelling cloak, boots, a lantern held out
    this.player = new THREE.Group();
    const pk = new Kit();
    pk.cyl(0.15, 0.34, 1.2, 0, 0.78, 0, "#3a3026", 12);
    pk.cyl(0.19, 0.16, 0.26, 0, 1.48, 0, "#4a3e30", 10);
    pk.box(0.36, 0.06, 0.2, 0, 1.12, 0.02, "#2a2018");
    for (const sx of [-0.09, 0.09]) pk.box(0.11, 0.18, 0.22, sx, 0.09, 0.03, "#221a14");
    pk.ball(0.11, 0, 1.73, 0.02, "#d8b498");
    pk.ball(0.15, 0, 1.76, -0.03, "#2e261e", 1.0, 1.08, 1.12);
    pk.cone(0.09, 0.2, 0, 1.86, -0.15, "#2e261e", 6, -1.1);
    pk.cyl(0.05, 0.045, 0.55, -0.22, 1.25, 0, "#3a3026", 6, 0, 0.12);
    this.player.add(new THREE.Mesh(pk.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.playerArm = new THREE.Group(); this.playerArm.position.set(0.22, 1.5, 0); this.player.add(this.playerArm);
    const ak = new Kit();
    ak.cyl(0.05, 0.045, 0.55, 0, -0.27, 0, "#3a3026", 6);
    ak.torus(0.03, 0.005, 0, -0.56, 0.02, IRON);
    ak.cyl(0.04, 0.05, 0.02, 0, -0.6, 0.02, IRON, 8); ak.cyl(0.05, 0.045, 0.02, 0, -0.76, 0.02, IRON, 8);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; ak.box(0.008, 0.15, 0.008, Math.cos(a) * 0.04, -0.68, 0.02 + Math.sin(a) * 0.04, IRON); }
    this.playerArm.add(new THREE.Mesh(ak.build(), new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.playerArm.rotation.x = -0.5;
    this.playerGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffd8a0", opacity: 0.85 }));
    this.playerGlow.scale.set(0.55, 0.55, 1); this.playerGlow.position.set(0, -0.68, 0.02); this.playerArm.add(this.playerGlow);
    this.player.visible = false; this.scene.add(this.player);
    // the lantern you carry, low on the left of your view: an iron frame round a glass chimney with the flame in it
    this.lantern = new THREE.Group();
    {
      const lk = new Kit();
      lk.cyl(0.04, 0.052, 0.025, 0, 0.075, 0, IRON, 10); lk.cone(0.04, 0.045, 0, 0.11, 0, IRON, 10);
      lk.torus(0.022, 0.004, 0, 0.15, 0, IRON);
      lk.cyl(0.055, 0.05, 0.022, 0, -0.072, 0, IRON, 10); lk.cyl(0.045, 0.055, 0.012, 0, -0.088, 0, shade(IRON, 0.1), 10);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; lk.box(0.007, 0.13, 0.007, Math.cos(a) * 0.046, 0, Math.sin(a) * 0.046, "#4a4036"); }
      this.lantern.add(new THREE.Mesh(lk.build(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#140c06" })));
      this.lanternGlass = new THREE.MeshBasicMaterial({ color: "#ffd090", transparent: true, opacity: 0.85, toneMapped: false });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.12, 12), this.lanternGlass); this.lantern.add(glass);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ffb868", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
      halo.scale.set(0.3, 0.3, 1); halo.name = "halo"; this.lantern.add(halo);
    }
    this.lantern.position.set(-0.07, -0.1, -0.2); this.lantern.visible = false;
    this.camera.add(this.lantern);
    // shared trap pieces
    this.ironMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.bladeMat = new THREE.MeshLambertMaterial({ color: "#9aa0a8", emissive: "#16181c", side: THREE.DoubleSide });
    this.edgeMat = new THREE.MeshBasicMaterial({ color: "#d8dee6" });
    { const sk = new Kit(); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) sk.cone(0.045, 0.42, -0.3 + i * 0.2, 0.21, -0.3 + j * 0.2, "#a8aca8", 5); this.spikeGeo = sk.build(); }
    { const dk = new Kit(); for (const [y, z] of [[0.78, 0.05], [1.05, -0.04], [1.32, 0.02]]) { dk.cyl(0.011, 0.011, 0.24, 0, y, z, "#3a2a1a", 5, Math.PI / 2); dk.cone(0.018, 0.06, 0, y, z + 0.14, "#b8b8b8", 5, Math.PI / 2); dk.box(0.002, 0.03, 0.06, 0, y, z - 0.1, "#c8c0b0"); } this.dartGeo = dk.build(); }
    this.shared.push(this.ironMat, this.bladeMat, this.edgeMat, this.spikeGeo, this.dartGeo);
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

  // ---------------------------------------------------------------- building a stage
  private clear() {
    const keep = new Set<unknown>([this.spikeGeo, this.dartGeo, this.ironMat, this.bladeMat, this.edgeMat]);
    const drop = (o: THREE.Object3D) => o.traverse((x) => {
      const me = x as THREE.Mesh;
      if (me.geometry && !keep.has(me.geometry)) me.geometry.dispose();
      const mt = me.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mt)) mt.forEach((y) => { if (!keep.has(y)) y.dispose(); }); else if (mt && !keep.has(mt)) mt.dispose();
    });
    for (const o of [...this.stage.children]) { this.stage.remove(o); drop(o); }
    for (const o of [...this.outside.children]) { this.outside.remove(o); drop(o); }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.doors = []; this.items = []; this.cvs = []; this.lamps = []; this.traps = [];
    this.glowPts = this.flamePts = this.torchPts = this.firePts = this.smoke = null;
    this.fuseLights = []; this.altarMasks = []; this.keypadLed = null; this.exitGlow = null; this.windowMat = null;
    for (let i = 0; i < this.slot.length; i++) { this.slot[i] = -1; this.pool[i].intensity = 0; }
    this.lampOutAt = -1;
  }
  setSim(s: Sim) {
    this.clear();
    const h = s.h, d = s.def, W = WORLDS[d.w];
    this.W = W;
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
    const pal: Pal = { wood: W.panel, dark: shade(W.panel, -0.4), cloth: shade(W.paper[1], 0.05), metal: "#5a5650", stone: mix(W.paper[0], "#8a8478", 0.55), trim: W.trim };
    const stone = shade(pal.stone, -0.06);
    // ---- walls, floor, vault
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
        // the wall over the doorway on both faces, and its underside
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
    // ---- furniture, door jambs and arches, planks, torches, candle rings, chains: one coloured mesh
    const k = new Kit();
    const altar = h.props.find((p) => p.kind === "altar");
    for (const p of h.props) {
      const [fx, fy] = DIRS[p.face];
      const ax = p.face % 2 === 0 ? 1 : 0, ay = 1 - ax;
      const cx = p.x + 0.5 + ax * (p.len - 1) * 0.5, cz = p.y + 0.5 + ay * (p.len - 1) * 0.5;
      const ry = Math.atan2(fx, fy);
      const cs = Math.cos(ry), sn = Math.sin(ry);
      furnish(k, p.kind, p.len, pal, p.v + p.id, (lx, ly, lz) => [cx + lx * cs + lz * sn, ly, cz - lx * sn + lz * cs], ry);
      // a candle in its holder on the tables that have a light
      if (p.lamp >= 0 && p.kind !== "altar" && h.lamps[p.lamp].kind === "candle") {
        const L = h.lamps[p.lamp], top = L.z - 0.24;
        k.cyl(0.05, 0.06, 0.02, L.x, top + 0.01, L.y, "#5a4a30", 8);
        k.cyl(0.026, 0.028, 0.15, L.x, top + 0.095, L.y, "#e8dcc0", 8);
      }
    }
    for (const dr of h.doors) {
      const cx = dr.x + 0.5, cz = dr.y + 0.5, along = dr.ax === 0 ? [0, 1] : [1, 0], thru = dr.ax === 0 ? [1, 0] : [0, 1];
      // a box in the doorway's own frame: w across it, dep through it, a across and t through from its centre, rolled in its plane
      const B = (w: number, hh: number, dep: number, a: number, y: number, t: number, col: string, roll = 0) => {
        const X = cx + along[0] * a + thru[0] * t, Z = cz + along[1] * a + thru[1] * t;
        if (dr.ax === 0) k.box(dep, hh, w, X, y, Z, col, 0, roll, 0); else k.box(w, hh, dep, X, y, Z, col, 0, 0, -roll);
      };
      const out = dr.exit ? DIRS[h.exitIn.dir] : [0, 0];
      const faces = dr.exit ? [-(out[0] * thru[0] + out[1] * thru[1]) * 0.5] : [-0.5, 0.5];
      for (const t of faces) {
        for (const s of [-1, 1]) B(0.14, DH, 0.12, s * 0.48, DH / 2, t, stone);
        B(1.1, 0.18, 0.13, 0, DH + 0.07, t, stone);
        B(0.16, 0.24, 0.15, 0, DH + 0.05, t, shade(stone, 0.12));
      }
      // an arch: the top corners filled with stone so the opening comes to a point (the whole way through the wall)
      if (dr.arch || dr.exit) for (const s of [-1, 1]) B(0.42, 0.16, dr.exit ? 0.5 : 1.0, s * 0.36, DH - 0.13, dr.exit ? faces[0] * 0.5 : 0, stone, s * 0.62);
      if (dr.barred) for (let b = 0; b < 3; b++) {
        const y = 0.6 + b * 0.6, tilt = (b - 1) * 0.35;
        for (const sd of [-0.42, 0.42]) {
          if (dr.ax === 0) k.box(0.05, 0.16, 1.1, cx + sd, y, cz, "#4a3420", 0, tilt);
          else k.box(1.1, 0.16, 0.05, cx, y, cz + sd, "#4a3420", 0, 0, tilt);
        }
      }
    }
    // ---- the doors themselves: plank doors that swing; the Great Gate's portcullis rises
    const dmat = new THREE.MeshLambertMaterial({ map: doorTex(W) });
    const dgeo = new THREE.BoxGeometry(0.9, DH - 0.06, 0.07); dgeo.translate(0.45, (DH - 0.06) / 2, 0);
    const pgeo = portcullisGeo(1.0, DH), pmat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.disposables.push(dmat, dgeo, pgeo, pmat);
    for (const dr of h.doors) {
      if (dr.arch) continue;
      const pivot = new THREE.Group();
      if (dr.exit) {
        // the portcullis sits just inside the outer face of the wall
        const [ox, oy] = DIRS[h.exitIn.dir];
        pivot.position.set(dr.x + 0.5 + ox * 0.3, 0, dr.y + 0.5 + oy * 0.3);
        pivot.rotation.y = dr.ax === 0 ? Math.PI / 2 : 0;
        const m = new THREE.Mesh(pgeo, pmat); m.castShadow = true; pivot.add(m);
        this.stage.add(pivot);
        this.doors.push({ pivot, d: dr, base: 0, lift: true });
        continue;
      }
      // hinged at one end of the doorway, in the middle of the wall
      if (dr.ax === 0) { pivot.position.set(dr.x + 0.5, 0, dr.y + 0.05); pivot.rotation.y = -Math.PI / 2; }
      else { pivot.position.set(dr.x + 0.05, 0, dr.y + 0.5); pivot.rotation.y = 0; }
      const m = new THREE.Mesh(dgeo, dmat); m.castShadow = true; m.receiveShadow = true;
      pivot.add(m);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 14), new THREE.MeshLambertMaterial({ color: "#3a3430" }));
      ring.position.set(0.76, 1.0, 0.05); pivot.add(ring);
      const ring2 = ring.clone(); ring2.position.z = -0.05; pivot.add(ring2);
      if (dr.lock >= 0) {
        // an iron padlock on a locked door
        const lk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.05), new THREE.MeshLambertMaterial({ color: "#8a6a2a", emissive: "#2a1a00" }));
        lk.position.set(0.76, 1.22, 0.07); lk.name = "lock"; pivot.add(lk);
        const lk2 = lk.clone(); lk2.position.z = -0.07; lk2.name = "lock"; pivot.add(lk2);
      }
      this.stage.add(pivot);
      this.doors.push({ pivot, d: dr, base: pivot.rotation.y, lift: false });
    }
    if (h.exitDoor >= 0) {
      const dr = h.doors[h.exitDoor], [ox, oy] = DIRS[h.exitIn.dir];
      this.sigil.position.set(dr.x + 0.5 - ox * 0.45, DH + 0.45, dr.y + 0.5 - oy * 0.45);
      this.exitLight.position.set(dr.x + 0.5 + ox * 1.4, 1.6, dr.y + 0.5 + oy * 1.4);
      this.exitGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, DH), new THREE.MeshBasicMaterial({ color: "#c8d8ff", fog: false, transparent: true, opacity: 0 }));
      this.exitGlow.position.set(dr.x + 0.5 + ox * 0.75, DH / 2, dr.y + 0.5 + oy * 0.75);
      this.exitGlow.rotation.y = Math.atan2(-ox, -oy);
      this.stage.add(this.exitGlow);
      this.buildOutside(h, W, k);
    }
    // ---- the traps
    this.buildTraps(h, k, pal);
    // ---- what hangs on the walls and lies on the floor
    const paints = new Quads(), wins = new Quads(), rugs = new Quads(), puddles = new Quads(), webs = new Quads(), shields = new Quads();
    for (const dc of h.decos) {
      const [dx, dy] = DIRS[dc.face % 4];
      const wx = dc.x + 0.5 + dx * 0.5, wz = dc.y + 0.5 + dy * 0.5, rx = -dy, rz = dx;
      const X = dx !== 0;
      switch (dc.kind) {
        case "painting": {
          // a tapestry on a rod
          const col = dc.v % PAINT_COLS, row = Math.floor(dc.v / PAINT_COLS) % PAINT_ROWS;
          wallQuad(paints, dc.x, dc.y, dc.face, 1.62, 0.72, 1.44, 0.035, col / PAINT_COLS, 1 - (row + 1) / PAINT_ROWS, (col + 1) / PAINT_COLS, 1 - row / PAINT_ROWS);
          k.box(X ? 0.035 : 0.84, 0.035, X ? 0.84 : 0.035, wx - dx * 0.05, 2.33, wz - dy * 0.05, "#3a2a1a");
          for (const s of [-1, 1]) k.box(X ? 0.06 : 0.03, 0.03, X ? 0.03 : 0.06, wx - dx * 0.025 + rx * s * 0.36, 2.33, wz - dy * 0.025 + rz * s * 0.36, IRON);
          break;
        }
        case "window": {
          // an arrow slit: a deep narrow opening in a dressed-stone surround
          wallQuad(wins, dc.x, dc.y, dc.face, 1.62, 0.2, 0.96, 0.012);
          const sc = shade(stone, 0.05);
          for (const s of [-1, 1]) k.box(X ? 0.08 : 0.14, 1.2, X ? 0.14 : 0.08, wx - dx * 0.04 + rx * s * 0.17, 1.62, wz - dy * 0.04 + rz * s * 0.17, sc);
          k.box(X ? 0.12 : 0.5, 0.1, X ? 0.5 : 0.12, wx - dx * 0.05, 1.1, wz - dy * 0.05, sc);
          k.box(X ? 0.1 : 0.48, 0.12, X ? 0.48 : 0.1, wx - dx * 0.045, 2.16, wz - dy * 0.045, sc);
          break;
        }
        case "mirror": {
          // a shield crest over two crossed swords
          const col = dc.v % 3, row = Math.floor(dc.v / 3) % 2;
          wallQuad(shields, dc.x, dc.y, dc.face, 1.72, 0.52, 0.65, 0.05, col / 3, 1 - (row + 1) / 2, (col + 1) / 3, 1 - row / 2);
          for (const s of [-1, 1]) {
            k.box(X ? 0.015 : 0.05, 1.15, X ? 0.05 : 0.015, wx - dx * 0.025, 1.72, wz - dy * 0.025, "#b8bcc0", 0, X ? s * 0.7 : 0, X ? 0 : s * 0.7);
            const hx = wx - dx * 0.03 + rx * s * 0.42, hz = wz - dy * 0.03 + rz * s * 0.42;
            k.box(X ? 0.03 : 0.06, 0.18, X ? 0.06 : 0.03, hx, 1.3, hz, "#4a3420", 0, X ? s * 0.7 : 0, X ? 0 : s * 0.7);
          }
          break;
        }
        case "sconce": {
          // a wall torch: an iron bracket and a pitch-headed torch leaning out from the wall
          const lean = 0.35;
          k.box(X ? 0.03 : 0.12, 0.26, X ? 0.12 : 0.03, wx - dx * 0.015, 1.72, wz - dy * 0.015, IRON);
          k.box(X ? 0.12 : 0.025, 0.025, X ? 0.025 : 0.12, wx - dx * 0.07, 1.66, wz - dy * 0.07, IRON);
          k.torus(0.04, 0.008, wx - dx * 0.12, 1.8, wz - dy * 0.12, IRON, Math.PI / 2);
          k.cyl(0.026, 0.02, 0.48, wx - dx * 0.1, 1.78, wz - dy * 0.1, "#5a3a22", 6, X ? 0 : -dy * lean, X ? dx * lean : 0);
          k.cyl(0.045, 0.034, 0.12, wx - dx * 0.17, 2.0, wz - dy * 0.17, "#231710", 7, X ? 0 : -dy * lean, X ? dx * lean : 0);
          break;
        }
        case "chandelier": {
          // an iron candle ring on a chain from the vault
          const x = dc.x, z = dc.y;
          k.cyl(0.012, 0.012, CEIL - 2.5, x, (CEIL + 2.5) / 2, z, IRON, 4);
          k.torus(0.42, 0.022, x, 2.38, z, IRON, Math.PI / 2);
          for (let i = 0; i < 3; i++) k.box(0.86, 0.02, 0.02, x, 2.38, z, IRON, (i / 3) * Math.PI);
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.cyl(0.024, 0.026, 0.12, x + Math.cos(a) * 0.42, 2.45, z + Math.sin(a) * 0.42, "#e8dcc0", 6); }
          break;
        }
        case "rug": {
          const col = dc.v % 3, row = Math.floor(dc.v / 3) % 2;
          const hw = (dc.face === 1 ? dc.w : dc.h) / 2, hh = (dc.face === 1 ? dc.h : dc.w) / 2;
          const x0 = dc.x - (dc.face === 1 ? hw : hh), x1 = dc.x + (dc.face === 1 ? hw : hh), z0 = dc.y - (dc.face === 1 ? hh : hw), z1 = dc.y + (dc.face === 1 ? hh : hw);
          const u0 = col / 3, u1 = (col + 1) / 3, v0 = 1 - (row + 1) / 2, v1 = 1 - row / 2;
          (dc.v === 5 ? puddles : rugs).quad([x0, 0.012, z1], [x1, 0.012, z1], [x1, 0.012, z0], [x0, 0.012, z0], [0, 1, 0], [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
          break;
        }
        case "web": {
          // across a top corner of the room, from the corner down to the two walls
          const sx = dc.face === 0 || dc.face === 3 ? 1 : -1, sz = dc.face < 2 ? 1 : -1, cx = dc.x, cz = dc.y;
          webs.tri([cx + sx * 0.02, 2.2, cz + sz * 0.02], [cx + sx * 0.9, CEIL - 0.02, cz + sz * 0.02], [cx + sx * 0.02, CEIL - 0.02, cz + sz * 0.9], [-sx * 0.7, -0.4, -sz * 0.7], [0, 1], [1, 1], [0, 0]);
          break;
        }
        case "chain": {
          // a chain hanging from the vault, a shackle at its end
          const n = 9 + dc.v * 3;
          for (let i = 0; i < n; i++) k.torus(0.04, 0.009, dc.x, CEIL - 0.04 - i * 0.075, dc.y, IRON, 0, i % 2 ? Math.PI / 2 + dc.face : dc.face);
          k.torus(0.08, 0.014, dc.x, CEIL - 0.1 - n * 0.075, dc.y, shade(IRON, 0.1), 0, dc.face);
          break;
        }
        case "fusebox": {
          // the winch: a timber frame, a rope drum and its crank, and the sockets the cogs go in
          const px = dc.x + 0.5 + dx * 0.4, pz = dc.y + 0.5 + dy * 0.4;
          k.box(X ? 0.1 : 0.95, 0.95, X ? 0.95 : 0.1, px, 1.3, pz, shade(W.panel, -0.25));
          for (const s of [-1, 1]) k.box(X ? 0.3 : 0.08, 1.5, X ? 0.08 : 0.3, px - dx * 0.12 + rx * s * 0.42, 0.75, pz - dy * 0.12 + rz * s * 0.42, shade(W.panel, -0.1));
          k.cyl(0.16, 0.16, 0.72, px - dx * 0.2, 1.62, pz - dy * 0.2, "#6a4a2a", 12, X ? Math.PI / 2 : 0, X ? 0 : Math.PI / 2);
          for (let r2 = 0; r2 < 5; r2++) k.torus(0.165, 0.012, px - dx * 0.2 + rx * (r2 - 2) * 0.1, 1.62, pz - dy * 0.2 + rz * (r2 - 2) * 0.1, "#b0986a", 0, X ? 0 : Math.PI / 2);
          k.cyl(0.012, 0.012, 1.2, px - dx * 0.34, 2.38, pz - dy * 0.34, "#a8906a", 5);
          k.box(X ? 0.04 : 0.24, 0.04, X ? 0.24 : 0.04, px - dx * 0.2 + rx * 0.5, 1.5, pz - dy * 0.2 + rz * 0.5, IRON);
          const n = d.fuses;
          for (let i = 0; i < n; i++) {
            const a = (i - (n - 1) / 2) * 0.2;
            k.cyl(0.07, 0.07, 0.03, px - dx * 0.06 + rx * a, 1.05, pz - dy * 0.06 + rz * a, IRON, 10, X ? 0 : Math.PI / 2, X ? Math.PI / 2 : 0);
            const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), new THREE.MeshBasicMaterial({ color: "#2a1a0a" }));
            m.rotation.set(X ? 0 : Math.PI / 2, 0, X ? Math.PI / 2 : 0);
            m.position.set(px - dx * 0.08 + rx * a, 1.05, pz - dy * 0.08 + rz * a);
            this.stage.add(m); this.fuseLights.push(m);
          }
          break;
        }
        case "keypad": {
          // the rune seal: a stone tablet, eight rune stones, a gem that turns from red to green
          const px = dc.x + 0.5 + dx * 0.44, pz = dc.y + 0.5 + dy * 0.44;
          k.box(X ? 0.1 : 0.62, 0.86, X ? 0.62 : 0.1, px, 1.35, pz, shade(stone, -0.1));
          k.box(X ? 0.12 : 0.7, 0.08, X ? 0.7 : 0.12, px, 1.8, pz, shade(stone, 0.05));
          for (let i = 0; i < 8; i++) { const cx2 = (i % 4 - 1.5) * 0.13, cy2 = 1.48 - Math.floor(i / 4) * 0.17; k.box(X ? 0.04 : 0.1, 0.12, X ? 0.1 : 0.04, px - dx * 0.06 + rx * cx2, cy2, pz - dy * 0.06 + rz * cx2, "#c8b890"); }
          this.keypadLed = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: "#ff2a1a" }));
          this.keypadLed.position.set(px - dx * 0.07, 1.68, pz - dy * 0.07); this.stage.add(this.keypadLed);
          break;
        }
      }
    }
    // relics on the altar as you bring them
    if (altar) for (let i = 0; i < d.masks; i++) {
      const m = new THREE.Mesh(itemGeo("mask", ["#e8c860", "#d8d8e0", "#c88a3a", "#8ac8e8", "#e8a0c0", "#a8e88a", "#f0ece4"][i % 7]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#201810" }));
      const a = (i - (d.masks - 1) / 2) * 0.16, [fx, fy] = DIRS[altar.face];
      m.position.set(altar.x + 0.5 + fy * a - fx * 0.05, 1.12, altar.y + 0.5 - fx * a - fy * 0.05); m.rotation.y = Math.atan2(fx, fy); m.visible = false;
      this.stage.add(m); this.altarMasks.push(m);
    }
    const pm = new THREE.MeshLambertMaterial({ vertexColors: true });
    add(k.build(), pm, true);
    if (paints.idx.length) add(paints.build(), new THREE.MeshLambertMaterial({ map: paintingTex(), alphaTest: 0.5 }));
    if (shields.idx.length) add(shields.build(), new THREE.MeshLambertMaterial({ map: shieldTex(), alphaTest: 0.5 }));
    if (wins.idx.length) { this.windowMat = new THREE.MeshBasicMaterial({ map: windowTex(W.weather === "storm"), color: "#8a96aa" }); add(wins.build(), this.windowMat, false, false); }
    if (rugs.idx.length) add(rugs.build(), new THREE.MeshLambertMaterial({ map: rugTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    if (puddles.idx.length) add(puddles.build(), new THREE.MeshPhongMaterial({ map: rugTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, shininess: 90, specular: "#6a7a8a" }));
    if (webs.idx.length) add(webs.build(), new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6, color: "#a8a8a8" }), false, false);
    // ---- the lamps: flames, torches, fires and their glows
    const lampCol = new THREE.Color(W.lamp);
    const altarLamp = altar ? altar.lamp : -1;
    h.lamps.forEach((l, i) => this.lamps.push({ x: l.x, y: l.y, z: l.z, col: lampCol.clone(), k: l.k, kind: l.kind, vis: l.on ? 1 : 0, ph: hash(seed, i) % 1000 / 100 }));
    const pts = (list: number[], size: number, map: THREE.Texture, op: number, y: (L: LampView, n: number) => [number, number, number]) => {
      const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3);
      const seen = new Map<number, number>();
      list.forEach((li, j) => { const L = this.lamps[li], n = seen.get(li) ?? 0; seen.set(li, n + 1); const [x, yy, z] = y(L, n); pos[j * 3] = x; pos[j * 3 + 1] = yy; pos[j * 3 + 2] = z; });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ map, size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, opacity: op }));
      p.frustumCulled = false; this.stage.add(p); return p;
    };
    this.glowIdx = []; this.flameIdx = []; this.torchIdx = []; this.fireIdx = [];
    this.lamps.forEach((L, i) => {
      this.glowIdx.push(i);
      if (L.kind === "fire") this.fireIdx.push(i);
      else if (L.kind === "torch" || L.kind === "brazier") this.torchIdx.push(i);
      else if (L.kind === "ring") for (let j = 0; j < 6; j++) this.flameIdx.push(i);
      else if (i !== altarLamp) this.flameIdx.push(i);
    });
    this.glowPts = pts(this.glowIdx, 1.5, glowTex(), 0.55, (L) => [L.x, L.kind === "torch" ? L.z + 0.12 : L.z, L.y]);
    this.flamePts = pts(this.flameIdx, 0.16, flameTex(), 1, (L, n) => {
      if (L.kind === "ring") { const a = (n / 6) * Math.PI * 2; return [L.x + Math.cos(a) * 0.42, 2.56, L.y + Math.sin(a) * 0.42]; }
      return [L.x, L.z - 0.03, L.y];
    });
    this.torchPts = pts(this.torchIdx, 0.42, flameTex(), 1, (L) => [L.x, L.kind === "torch" ? L.z + 0.13 : L.z + 0.14, L.y]);
    this.firePts = pts(this.fireIdx, 0.9, flameTex(), 1, (L) => [L.x, L.z, L.y]);
    const smokers = [...this.fireIdx, ...this.torchIdx];
    if (smokers.length) {
      const sp = new Float32Array(smokers.length * 6 * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(sp, 3));
      this.smoke = new THREE.Points(g, new THREE.PointsMaterial({ map: smokeTex(), size: 0.6, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.16, color: "#3a3430" }));
      this.smoke.frustumCulled = false; this.stage.add(this.smoke);
    }
    // ---- the things you pick up
    const icol: Record<string, string> = { key: "#ffd23a", fuse: "#e0b860", mask: "#f0d070", musicbox: "#e0e8ff", battery: "#ffb040", heart: "#ff4a6a", shard: "#ffd84a", note: "#fff0c0" };
    for (const it of h.items) {
      let o: THREE.Object3D;
      if (it.kind === "note") {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.32), new THREE.MeshLambertMaterial({ map: noteTex(h.code.sym[it.idx] ?? 0, h.code.dig[it.idx] ?? 0), emissive: "#2a2418", side: THREE.DoubleSide, alphaTest: 0.4 }));
        if (it.face >= 0) { const [fx, fy] = DIRS[it.face]; m.position.set(it.x - fx * 0.005, it.z, it.y - fy * 0.005); m.rotation.y = Math.atan2(-fx, -fy); }
        else { m.position.set(it.x, it.z, it.y); m.rotation.x = -Math.PI / 2; m.rotation.z = (hash(it.id, seed) % 100) / 30; m.position.y = it.z; }
        o = m;
      } else {
        const m = new THREE.Mesh(itemGeo(it.kind, icol[it.kind]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(icol[it.kind]).multiplyScalar(it.kind === "shard" || it.kind === "heart" || it.kind === "fuse" ? 0.45 : 0.2) }));
        m.position.set(it.x, it.z, it.y);
        if (it.kind === "key") m.scale.setScalar(1.6);
        o = m;
      }
      o.visible = it.prop < 0;
      this.stage.add(o);
      let glow: THREE.Sprite | null = null;
      if (it.kind !== "note" || it.face < 0) {
        glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: icol[it.kind], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: it.kind === "shard" ? 0.35 : 0.6 }));
        const sz = it.kind === "key" ? 0.75 : it.kind === "shard" ? 0.45 : 0.6; glow.scale.set(sz, sz, 1); glow.position.copy(o.position); glow.visible = o.visible;
        this.stage.add(glow);
      }
      this.items.push({ o, glow, id: it.id, y: o.position.y, spin: it.kind !== "note" });
    }
    // ---- the creatures
    const metal = W.stalker === "knight" ? W.mask : "#8a9098";
    for (const c of s.cs) {
      const rig = c.kind === "knight" ? knightRig(metal, W.eyes, c.i) : c.kind === "gnawer" ? gnawerRig("#b8ac9a") : gaolerRig(W.eyes, c.elder ? "#2a1a1a" : W.stalker === "gaoler" ? W.mask : "#2a2420", c.elder);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c.kind === "knight" ? "#ff6a3a" : c.kind === "gnawer" ? "#ff5a3a" : W.eyes, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
      glow.scale.set(c.kind === "gnawer" ? 0.4 : 0.26, c.kind === "gnawer" ? 0.2 : 0.1, 1);
      this.stage.add(rig.root, glow);
      this.cvs.push({ rig, glow, c, head: 0 });
    }
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.compile(this.scene, this.camera);
  }
  /** spikes in their plates, blades on the vault, pressure plates with their dart holes, gates in the arches */
  private buildTraps(h: House, k: Kit, pal: Pal) {
    const pass = (x: number, y: number) => x >= 0 && y >= 0 && x < h.W && y < h.H && h.t[y * h.W + x] !== WALL;
    for (const tr of h.traps) {
      const cx = tr.x + 0.5, cz = tr.y + 0.5;
      switch (tr.kind) {
        case "spike": {
          // an iron grate in the floor; the spikes wait under it
          k.box(0.9, 0.02, 0.9, cx, 0.008, cz, "#2a2826");
          for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.box(0.07, 0.022, 0.07, cx - 0.3 + i * 0.2, 0.009, cz - 0.3 + j * 0.2, "#0a0a0a");
          const m = new THREE.Mesh(this.spikeGeo, this.ironMat); m.position.set(cx, -0.46, cz); m.castShadow = true;
          this.stage.add(m); this.traps.push({ tr, part: m, darts: null, amp: 1 });
          break;
        }
        case "blade": {
          // a crescent blade on an iron rod, swinging across the way from a bracket in the vault
          const o = new THREE.Group(); o.position.set(cx, 0, cz); o.rotation.y = tr.ax === 1 ? Math.PI / 2 : 0;
          const mount = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.16), new THREE.MeshLambertMaterial({ color: IRON })); mount.position.y = CEIL - 0.04; o.add(mount);
          const piv = new THREE.Group(); piv.position.y = CEIL - 0.07; o.add(piv);
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 6), new THREE.MeshLambertMaterial({ color: IRON })); rod.position.y = -0.72; piv.add(rod);
          // the crescent: thick at the bottom, thin at the horns, a polished edge and a hub where it meets the rod
          const cr = new THREE.Shape();
          for (let i = 0; i <= 20; i++) { const a = Math.PI + (i / 20) * Math.PI; const px = Math.cos(a) * 0.44, py = Math.sin(a) * 0.44; if (i === 0) cr.moveTo(px, py); else cr.lineTo(px, py); }
          for (let i = 20; i >= 0; i--) { const a = Math.PI + (i / 20) * Math.PI; cr.lineTo(Math.cos(a) * 0.4, Math.sin(a) * 0.2 + 0.02); }
          const bg = new THREE.ExtrudeGeometry(cr, { depth: 0.024, bevelEnabled: false, curveSegments: 4 }); bg.translate(0, 0, -0.012); bg.rotateY(Math.PI / 2); bg.translate(0, -1.42, 0);
          const blade = new THREE.Mesh(bg, this.bladeMat); blade.castShadow = true; piv.add(blade);
          const eg = new THREE.TorusGeometry(0.44, 0.011, 4, 24, Math.PI); eg.rotateZ(Math.PI); eg.rotateY(Math.PI / 2); eg.translate(0, -1.42, 0);
          piv.add(new THREE.Mesh(eg, this.edgeMat));
          const hub = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.12), this.ironMat); hub.position.y = -1.4; piv.add(hub);
          this.stage.add(o);
          // in a narrow passage the blade swings less (so it doesn't cut through the walls)
          const side = tr.ax === 0 ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
          const open = side.filter(([sx, sy]) => pass(tr.x + sx, tr.y + sy)).length;
          this.traps.push({ tr, part: piv, darts: null, amp: 0.36 + open * 0.14 });
          break;
        }
        case "plate": {
          // a stone slab that sinks when you tread on it; the holes the darts come from, in the wall at one end
          const slab = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.74), new THREE.MeshLambertMaterial({ color: shade(pal.stone, 0.12), emissive: "#0a0604" }));
          slab.position.set(cx, 0.02, cz); slab.receiveShadow = true; this.stage.add(slab);
          const dir = Math.sign(tr.b - tr.a) || 1;
          const ex = tr.ax === 0 ? cx : tr.a + dir * 0.02, ez = tr.ax === 0 ? tr.a + dir * 0.02 : cz;
          k.box(tr.ax === 0 ? 0.36 : 0.05, 0.78, tr.ax === 0 ? 0.05 : 0.36, ex, 1.06, ez, shade(pal.stone, -0.1));
          for (const y of [0.78, 1.05, 1.32]) k.box(tr.ax === 0 ? 0.06 : 0.055, 0.06, tr.ax === 0 ? 0.055 : 0.06, ex, y, ez, "#050505");
          const darts = new THREE.Group(); darts.add(new THREE.Mesh(this.dartGeo, this.ironMat)); darts.visible = false;
          this.stage.add(darts);
          this.traps.push({ tr, part: slab, darts, amp: 1 });
          break;
        }
        case "gate": {
          // an iron gate in an arch: it waits up in the wall and slams down
          const dr = h.doors[tr.door];
          const o = new THREE.Group(); o.position.set(dr ? dr.x + 0.5 : cx, 0, dr ? dr.y + 0.5 : cz); o.rotation.y = (dr ? dr.ax : tr.ax) === 0 ? Math.PI / 2 : 0;
          const m = new THREE.Mesh(portcullisGeo(0.96, DH), new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; m.position.y = DH - 0.14;
          o.add(m); this.stage.add(o);
          this.traps.push({ tr, part: m, darts: null, amp: 1 });
          break;
        }
      }
    }
  }
  /** one side of a wall tile next to (x, y): f is the side (DIRS), from y0 to y1 up */
  private wallSide(q: Quads, x: number, y: number, f: number, y0: number, y1: number, inward = false) {
    // inward: the face over a doorway, seen from the room on that side
    let L: number[], R: number[], u: number, n: number[];
    if (!inward) {
      if (f === 0) { L = [x, y]; R = [x + 1, y]; u = x; n = [0, 0, 1]; }
      else if (f === 2) { L = [x + 1, y + 1]; R = [x, y + 1]; u = -(x + 1); n = [0, 0, -1]; }
      else if (f === 1) { L = [x + 1, y]; R = [x + 1, y + 1]; u = y; n = [-1, 0, 0]; }
      else { L = [x, y + 1]; R = [x, y]; u = -(y + 1); n = [1, 0, 0]; }
    } else {
      // the face on side f of the door tile looks out of the doorway (towards side f)
      if (f === 0) { L = [x + 1, y]; R = [x, y]; u = -(x + 1); n = [0, 0, -1]; }
      else if (f === 2) { L = [x, y + 1]; R = [x + 1, y + 1]; u = x; n = [0, 0, 1]; }
      else if (f === 1) { L = [x + 1, y + 1]; R = [x + 1, y]; u = -(y + 1); n = [1, 0, 0]; }
      else { L = [x, y]; R = [x, y + 1]; u = y; n = [-1, 0, 0]; }
    }
    const u0 = u / 1.5, u1 = (u + 1) / 1.5, v0 = y0 / CEIL, v1 = y1 / CEIL;
    q.quad([L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], y1, R[1]], [L[0], y1, L[1]], n, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
  }
  /** what lies beyond the Great Gate (seen in the escape): the keep's outer wall and battlements, the drawbridge over
   *  the moat, the far bank with its pines, torches by the gate, the moon */
  private buildOutside(h: House, W: World, k: Kit) {
    const dr = h.doors[h.exitDoor], dir = h.exitIn.dir, [ox, oy] = DIRS[dir];
    // the line of the outer wall's outside face
    const fx = dir === 1 ? h.W : 0, fz = dir === 2 ? h.H : 0;
    const along = dir % 2 === 0 ? [1, 0] : [0, 1];
    const len = dir % 2 === 0 ? h.W : h.H, d0 = dir % 2 === 0 ? dr.x : dr.y;
    const q = new Quads();
    const P = (a: number, y: number) => (dir % 2 === 0 ? [a, y, fz] : [fx, y, a]);
    const n = [ox, 0, oy];
    const face = (a0: number, a1: number, y0: number, y1: number) => {
      const flip = dir === 0 || dir === 1;
      const A = flip ? a1 : a0, B = flip ? a0 : a1;
      q.quad(P(A, y0), P(B, y0), P(B, y1), P(A, y1), n, [A / 1.5, y0 / 3], [B / 1.5, y0 / 3], [B / 1.5, y1 / 3], [A / 1.5, y1 / 3]);
    };
    face(-4, d0, -1.2, 7); face(d0 + 1, len + 4, -1.2, 7); face(d0, d0 + 1, DH, 7);
    const wall = new THREE.Mesh(q.build(), new THREE.MeshLambertMaterial({ map: wallTex({ ...W, name: W.name + ":out", wall: "ashlar", paper: ["#55524c", "#403d38"] } as World, 99) }));
    this.outside.add(wall);
    const r = new Rng(h.def.seed);
    const at = (a: number, out: number): [number, number] => [dr.x + 0.5 + along[0] * a + ox * out, dr.y + 0.5 + along[1] * a + oy * out];
    // battlements along the top of the wall
    for (let a = -4; a < len + 4; a += 1.2) { const [x, z] = at(a - d0, 0.25); k.box(dir % 2 === 0 ? 0.7 : 0.5, 0.8, dir % 2 === 0 ? 0.5 : 0.7, x, 7.4, z, "#4a4740"); }
    // the moat: dark water under the bridge, the far bank beyond it
    const water = new THREE.Mesh(new THREE.PlaneGeometry(dir % 2 === 0 ? 70 : 7, dir % 2 === 0 ? 7 : 70), new THREE.MeshPhongMaterial({ color: "#0c1418", shininess: 120, specular: "#5a6a7a" }));
    water.rotation.x = -Math.PI / 2; { const [x, z] = at(0, 3.5); water.position.set(x, -0.7, z); } this.outside.add(water);
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshLambertMaterial({ color: "#1a2018" }));
    bank.rotation.x = -Math.PI / 2; { const [x, z] = at(0, 47); bank.position.set(x, -0.01, z); } this.outside.add(bank);
    { const [x, z] = at(0, 7); k.box(dir % 2 === 0 ? 70 : 0.3, 0.8, dir % 2 === 0 ? 0.3 : 70, x, -0.4, z, "#2a241c"); }
    // the drawbridge, lowered, its chains up to the wall
    for (let i = 0; i < 7; i++) { const [x, z] = at(0, 0.5 + i + 0.5); k.box(dir % 2 === 0 ? 1.5 : 0.96, 0.12, dir % 2 === 0 ? 0.96 : 1.5, x, -0.06, z, mix("#4a3420", "#3a2818", r.next())); }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) { const [x, z] = at(s * 0.68, 1 + i * 5.5); k.box(dir % 2 === 0 ? 0.06 : 7, 0.04, dir % 2 === 0 ? 7 : 0.06, x + ox * 2.5, 0.02, z + oy * 2.5, IRON); }
      const [x0, z0] = at(s * 0.7, 0.1), [x1, z1] = at(s * 0.7, 7);
      const steps = 16;
      for (let i = 0; i < steps; i++) { const t = i / (steps - 1); k.torus(0.05, 0.012, mix2(x0, x1, t), 3.4 - t * 3.4, mix2(z0, z1, t), IRON, 0, i % 2 ? 0 : Math.PI / 2); }
      // a torch by the gate
      const [tx, tz] = at(s * 1.1, 0.12);
      k.box(0.08, 0.25, 0.08, tx, 2.3, tz, IRON); k.cyl(0.05, 0.035, 0.14, tx + ox * 0.08, 2.5, tz + oy * 0.08, "#231710", 7);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: "#ffb060", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      fl.scale.set(0.35, 0.45, 1); fl.position.set(tx + ox * 0.1, 2.68, tz + oy * 0.1); this.outside.add(fl);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ff9a40", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
      gl.scale.set(1.6, 1.6, 1); gl.position.copy(fl.position); this.outside.add(gl);
    }
    // pines on the far bank
    for (let i = 0; i < 22; i++) {
      const a = r.range(-18, 18), dist = r.range(9, 30);
      if (Math.abs(a) < 2.2) continue;
      const [tx, tz] = at(a, dist), hgt = r.range(4, 8);
      k.cyl(0.1, 0.16, hgt * 0.3, tx, hgt * 0.15, tz, "#1a120c", 5);
      for (let j = 0; j < 3; j++) k.cone(hgt * (0.3 - j * 0.07), hgt * 0.42, tx, hgt * (0.38 + j * 0.2), tz, mix("#0e1a12", "#16241a", r.next()), 7);
    }
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#dfe8ff", fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    moon.scale.set(9, 9, 1); { const [x, z] = at(10, 40); moon.position.set(x, 18, z); } this.outside.add(moon);
    const moonLight = new THREE.DirectionalLight("#9ab0ff", 0.7); moonLight.position.copy(moon.position); moonLight.target.position.set(dr.x + 0.5, 0, dr.y + 0.5);
    this.outside.add(moonLight, moonLight.target);
    this.outside.visible = false;
  }
  private resetMote(i: number, anywhere: boolean) {
    const c = this.camera.position, j = i * 3, drips = this.W.motes === "drips" || this.W.motes === "snow";
    this.motePos[j] = c.x + (Math.random() - 0.5) * 12;
    this.motePos[j + 1] = anywhere ? Math.random() * CEIL : drips ? CEIL - 0.1 : this.W.motes === "embers" ? 0.05 : Math.random() * CEIL;
    this.motePos[j + 2] = c.z + (Math.random() - 0.5) * 12;
    const up = this.W.motes === "embers" ? 0.25 : this.W.motes === "drips" ? -2.4 : this.W.motes === "snow" ? -0.35 : this.W.motes === "ash" ? -0.12 : 0;
    this.moteVel[j] = (Math.random() - 0.5) * 0.08; this.moteVel[j + 1] = up + (Math.random() - 0.5) * 0.04; this.moteVel[j + 2] = (Math.random() - 0.5) * 0.08;
  }

  // ---------------------------------------------------------------- per frame
  /** lightning at the arrow slits */
  flashSky() { this.sky = 1; }
  /** the torches go out one after another, towards you */
  blowOut() { this.lampOutAt = this.time; }
  /** where a creature's face is (for the camera) */
  facePos(i: number, out: THREE.Vector3) {
    const v = this.cvs[i]; if (!v) return out.set(0, 1.6, 0);
    return v.rig.head.getWorldPosition(out);
  }
  /** the escape: the night beyond the gate shows, the gateway pours moonlight */
  showOutside(on: boolean) { this.outside.visible = on; }

  /** light up a spot for a few seconds (the new-trap shot); a spike trap shown this way works its spikes up and down */
  reveal(x: number, y: number, z: number, sec: number, trap = -1) { this.revealLight.position.set(x, y, z); this.revealT = 0; this.revealDur = sec; this.revealTrap = trap; }
  render(s: Sim, cam: AkCam, dt: number, eyes: Shot, firstPerson: boolean) {
    const h = s.h, p = s.p, W = this.W;
    this.time += dt;
    const t = this.time;
    cam.aspect = this.aspect;
    cam.update(dt, eyes, this.camera);
    const cp = this.camera.position;
    // doors: the plank doors swing away from whoever opened them; the portcullis rises
    for (const v of this.doors) {
      const dr = v.d;
      if (v.lift) { v.pivot.position.y = dr.open * (DH - 0.16) + (dr.open > 0 && dr.open < 1 ? Math.sin(t * 40) * 0.006 : 0); continue; }
      const sg = dr.swing * (dr.ax === 0 ? 1 : -1);
      v.pivot.rotation.y = v.base + sg * dr.open * 1.75;
      if (dr.lock < 0) v.pivot.children.forEach((ch) => { if (ch.name === "lock") ch.visible = false; });
    }
    // the traps
    for (const tv of this.traps) {
      const tr = tv.tr;
      switch (tr.kind) {
        case "spike": {
          const demo = this.revealTrap === tr.id && this.revealT < this.revealDur ? Math.max(0, Math.sin(this.revealT * 3.4 - 0.6)) : -1;
          tv.part.position.y = demo >= 0 ? -0.46 + demo * 0.46 : -0.46 + tr.v * 0.46 + (tr.st === 1 ? Math.sin(t * 60) * 0.008 : 0);
          break;
        }
        case "blade": tv.part.rotation.x = (tr.v / 1.05) * tv.amp; break;
        case "plate": {
          tv.part.position.y = tr.st === 1 || tr.st === 2 ? 0.004 : 0.02;
          if (tv.darts) {
            tv.darts.visible = tr.st === 2;
            const dir = Math.sign(tr.b - tr.a) || 1;
            if (tr.ax === 0) { tv.darts.position.set(tr.x + 0.5, 0, tr.v); tv.darts.rotation.y = dir > 0 ? 0 : Math.PI; }
            else { tv.darts.position.set(tr.v, 0, tr.y + 0.5); tv.darts.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
          }
          break;
        }
        case "gate": {
          // shown off by the director: it slams down, waits, and winds back up
          let gv = tr.v, rattle = tr.st === 1;
          if (this.revealTrap === tr.id && this.revealT < this.revealDur) { const ph = ((this.revealT + 0.35) * 0.75) % 1; gv = ph < 0.25 ? 0 : ph < 0.33 ? (ph - 0.25) / 0.08 : ph < 0.7 ? 1 : 1 - (ph - 0.7) / 0.3; rattle = ph < 0.25; }
          tv.part.position.y = (1 - gv) * (DH - 0.14) + (rattle ? Math.sin(t * 55) * 0.012 : 0);
          break;
        }
      }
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
    const flick = (L: LampView, sp = 1) => 0.82 + Math.sin(t * 9 * sp + L.ph) * 0.07 + Math.sin(t * 23 * sp + L.ph * 2) * 0.05 + (Math.sin(t * 2.7 + L.ph * 3) > 0.96 ? -0.22 : 0);
    const setCols = (pts: THREE.Points | null, idx: number[], k: number, sp = 1) => {
      if (!pts) return;
      const col = pts.geometry.attributes.color as THREE.BufferAttribute;
      idx.forEach((li, j) => { const L = this.lamps[li], f = L.vis * flick(L, sp) * k; col.setXYZ(j, L.col.r * f, L.col.g * f, L.col.b * f); });
      col.needsUpdate = true;
    };
    setCols(this.glowPts, this.glowIdx, 0.5);
    setCols(this.flamePts, this.flameIdx, 1.4, 1.3);
    setCols(this.torchPts, this.torchIdx, 1.35, 1.1);
    setCols(this.firePts, this.fireIdx, 1.3, 0.8);
    if (this.smoke) {
      const sp = this.smoke.geometry.attributes.position as THREE.BufferAttribute;
      const list = [...this.fireIdx, ...this.torchIdx];
      list.forEach((li, j) => {
        const L = this.lamps[li], fire = L.kind === "fire", y0 = fire ? 0.5 : L.z + 0.25;
        for (let k = 0; k < 6; k++) { const ph = (t * 0.35 + k / 6) % 1; sp.setXYZ(j * 6 + k, L.x + Math.sin(t + k) * 0.1 * ph, L.vis > 0.3 ? y0 + ph * (fire ? 1.2 : 0.6) : -20, L.y + Math.cos(t * 0.8 + k) * 0.1 * ph); }
      });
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
        P.position.set(L.x, L.kind === "fire" ? 0.7 : L.kind === "candle" ? L.z : L.z + 0.15, L.y);
        const base = L.kind === "fire" ? 9 : L.kind === "ring" ? 9.5 : L.kind === "torch" ? 5.4 : L.kind === "brazier" ? 6.5 : 2.6;
        P.distance = L.kind === "ring" || L.kind === "fire" ? 9 : L.kind === "candle" ? 5 : 8;
        P.color.copy(L.col);
        P.intensity += (base * L.k * L.vis * flick(L) - P.intensity) * Math.min(1, dt * 10);
      }
    }
    // your light: from the lantern in your hand, guttering when the oil runs low
    const on = p.light && p.hidden < 0 && s.caughtT <= 0 && p.battery > 0;
    const low = p.battery < 0.15 ? (Math.sin(t * 31) > 0.3 || Math.sin(t * 7) > 0.8 ? 0.35 : 1) : 1;
    {
      const ey = s.p.mode === "sneak" ? 1.3 : EYE;
      if (firstPerson) {
        _v.set(-0.12, -0.15, -0.3).applyQuaternion(this.camera.quaternion).add(cp);
        this.flash.position.copy(_v);
        _v2.set(0, 0, -1).applyQuaternion(this.camera.quaternion).multiplyScalar(6).add(cp);
        this.flash.target.position.copy(_v2);
      } else {
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        this.flash.position.set(p.x + fx * 0.3, ey - 0.2, p.y + fz * 0.3);
        this.flash.target.position.set(p.x + fx * 6, ey - 0.2 + Math.sin(p.pitch) * 6, p.y + fz * 6);
      }
      this.flash.color.copy(this.beamCol);
      this.flash.angle = 0.52 * this.beamK;
      this.flash.distance = 15 * Math.sqrt(this.beamK);
      // a wall right in front of you would burn white: dim the beam as the nearest surface ahead comes close
      _v3.copy(this.flash.target.position).sub(this.flash.position).normalize();
      const near = this.aheadDist(s, this.flash.position, _v3);
      this.flashK += (Math.min(1, Math.pow(Math.max(0.3, near) / 2.3, 1.45)) - this.flashK) * Math.min(1, dt * 10);
      const fl = 0.93 + Math.sin(t * 13) * 0.04 + Math.sin(t * 29) * 0.03;
      this.flash.intensity += ((on ? 32 * low * fl * this.flashK : 0) - this.flash.intensity) * Math.min(1, dt * 25);
    }
    // the lantern in your hand: it sways as you walk; its glass glows while it burns
    {
      const show = firstPerson && p.hidden < 0 && s.caughtT <= 0;
      this.lantern.visible = show;
      if (show) {
        const mv = Math.min(1, Math.hypot(p.vx, p.vy) / 3);
        // held low in the corner of the view whatever the screen's shape: on a tall phone screen it sits smaller and nearer the middle
        // in the left hand, clear of the buttons on the right, and close in (0.2 m) so a wall you stand against can't swallow it
        const dz = 0.2, hh = dz * Math.tan((this.camera.fov * Math.PI) / 360), hw = hh * this.camera.aspect;
        const lk = Math.max(0.17, Math.min(0.3, hw / 0.38));
        this.lantern.scale.setScalar(lk);
        this.lantern.position.set(-Math.min(0.08, hw * 0.6) + Math.sin(t * 4.2) * 0.03 * mv * lk, -hh * 0.64 + Math.abs(Math.sin(t * 8.4)) * 0.03 * mv * lk, -dz);
        this.lantern.rotation.z = Math.sin(t * 4.2) * 0.09 * mv;
        this.lantern.rotation.x = Math.sin(t * 2.1 + 1) * 0.04 * mv;
        const k = on ? low * (0.9 + Math.sin(t * 17) * 0.06) : 0.08;
        this.lanternGlass.color.copy(this.beamCol).multiplyScalar(0.35 + k * 0.9);
        const halo = this.lantern.getObjectByName("halo") as THREE.Sprite | undefined;
        if (halo) { (halo.material as THREE.SpriteMaterial).opacity = 0.55 * k; halo.visible = k > 0.05; }
      }
    }
    // the flare: a red burst from your hand that dies away
    {
      const ft = s.flareT, fk = ft > 0 ? Math.min(1, (1.1 - ft) / 0.08) * Math.min(1, ft / 0.6) : 0;
      if (fk > 0.01) {
        if (firstPerson) _v.set(0.12, -0.08, -0.7).applyQuaternion(this.camera.quaternion).add(cp);
        else _v.set(p.x - Math.sin(p.yaw) * 0.6, 1.3, p.y - Math.cos(p.yaw) * 0.6);
        this.flareLight.position.copy(_v);
        this.flareLight.intensity = 34 * fk * (0.85 + Math.sin(t * 37) * 0.15);
        this.flareGlow.position.copy(_v); this.flareGlow.scale.setScalar(0.5 + fk * 0.9);
        (this.flareGlow.material as THREE.SpriteMaterial).opacity = 0.75 * fk;
        this.flareGlow.visible = true;
      } else { this.flareLight.intensity = 0; this.flareGlow.visible = false; }
    }
    // the director's light over a new trap: up quickly, down at the end
    if (this.revealT < this.revealDur) {
      this.revealT += dt;
      const rk = Math.min(1, this.revealT / 0.25) * Math.min(1, (this.revealDur - this.revealT) / 0.5);
      this.revealLight.intensity = 9 * Math.max(0, rk);
    } else this.revealLight.intensity = 0;
    // the creatures
    for (const v of this.cvs) this.animate(v, s, dt, t);
    // the way out: the crown, the winch, the rune seal's gem, the relics on the altar, the moonlight beyond the gate
    {
      const open = s.sealOpen && (h.doors[h.exitDoor].lock < 0 || p.keys[h.doors[h.exitDoor].lock]);
      const sm = this.sigil.material as THREE.SpriteMaterial;
      sm.color.set(open ? "#ffd23a" : "#ff2a1a");
      sm.opacity = open ? 0.75 + Math.sin(t * 4) * 0.25 : 0.35 + Math.sin(t * 1.5) * 0.1;
      this.sigil.scale.setScalar(open ? 0.85 + Math.sin(t * 4) * 0.06 : 0.6);
      this.fuseLights.forEach((m, i) => (m.material as THREE.MeshBasicMaterial).color.set(i < p.fusesIn ? "#ffc84a" : "#2a1a0a"));
      this.altarMasks.forEach((m, i) => (m.visible = i < p.masksIn));
      if (this.keypadLed) { (this.keypadLed.material as THREE.MeshBasicMaterial).color.set(s.codeDone ? "#3aff6a" : "#ff2a1a"); this.keypadLed.rotation.y = t * 0.8; }
      const ed = h.doors[h.exitDoor];
      const k = ed ? ed.open : 0;
      if (this.exitGlow) { (this.exitGlow.material as THREE.MeshBasicMaterial).opacity = k * 0.85; this.exitGlow.visible = k > 0.01; }
      this.exitLight.intensity = k * 14;
    }
    // the Sense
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
        for (const tv of this.traps) if (Math.hypot(tv.tr.x + 0.5 - p.x, tv.tr.y + 0.5 - p.y) < 9) put(tv.tr.x + 0.5, 0.25, tv.tr.y + 0.5, "#ff8a2a", 0.55);
        for (const c of s.cs) put(c.x, c.kind === "gnawer" ? 0.5 : c.kind === "knight" ? 1.2 : 1.6, c.y, "#ff2a1a", 1.2);
      }
      for (let i = n; i < 48; i++) { pos.setXYZ(i, 0, -50, 0); col.setXYZ(i, 0, 0, 0); }
      pos.needsUpdate = true; col.needsUpdate = true;
    }
    // dust, ash, snow, embers, drips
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
        this.playerArm.rotation.x = -0.5 + Math.sin(t * 8) * 0.08 * Math.min(1, mv);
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
    if (c.kind === "gaoler") {
      const run = c.state === "chase", flee = c.state === "flee";
      r.body.position.y = moving ? Math.abs(Math.sin(ph)) * 0.05 : Math.sin(t * 1.3) * 0.015;
      r.body.rotation.x = run ? 0.22 : flee ? -0.12 : 0.04;
      r.body.rotation.z = moving ? Math.sin(ph) * 0.05 : 0;
      // fleeing the flare it shields its eyes
      r.armL.rotation.x = flee ? -2.2 : run ? -1.15 + Math.sin(ph * 2) * 0.2 : Math.sin(ph) * 0.3;
      r.armR.rotation.x = flee ? -2.0 : run ? -1.15 - Math.sin(ph * 2) * 0.2 : -Math.sin(ph) * 0.3;
      r.armL.rotation.z = -0.08; r.armR.rotation.z = 0.08;
      // the head: it looks for you, then right at you
      v.head += ((c.sees || c.state === "chase" || c.state === "grab" ? clamp(look, -1.1, 1.1) : Math.sin(t * 0.7 + c.i) * 0.6) - v.head) * Math.min(1, dt * 4);
      r.head.rotation.y = v.head;
      r.head.rotation.z = Math.sin(t * 0.9 + c.i) * 0.12;
    } else if (c.kind === "knight") {
      // frozen while you look; when it moves, it lurches, armour grinding
      if (!c.frozen && moving) {
        r.body.rotation.z = Math.sin(t * 31 + c.i) * 0.07;
        r.body.position.y = Math.abs(Math.sin(ph * 1.6)) * 0.04;
        r.armL.rotation.x = -0.5 + Math.sin(t * 17) * 0.15; r.armR.rotation.x = -1.2 + Math.cos(t * 19) * 0.15;
        v.head = clamp(look, -1.3, 1.3);
      }
      r.head.rotation.y = v.head; r.head.rotation.z = 0.22;
    } else {
      const run = c.state === "chase" || c.state === "hunt" || c.state === "flee";
      const sp = moving ? (run ? 2.2 : 1.2) : 0.2;
      r.legs.forEach((g, i) => { g.rotation.x = Math.sin(ph * sp + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45; g.rotation.y = Math.sin(ph * sp + i) * 0.15; });
      r.body.position.y = 0.55 + Math.sin(ph * sp * 2) * 0.03;
      r.head.rotation.y = Math.sin(t * 3 + c.i) * 0.4; r.head.rotation.x = run ? -0.25 : 0.1;
      // the tail lashes behind it
      r.tail.forEach((g, i) => { g.rotation.y = Math.sin(t * (run ? 9 : 3.2) - i * 0.7 + c.i) * (0.18 + i * 0.03); g.rotation.x = 0.06 + Math.sin(t * 2 + i) * 0.04; });
    }
    // the eyes
    const hunting = c.state === "chase" || c.state === "grab", wary = c.state === "hunt" || c.state === "search" || (this.introEyes && c.state === "wait");
    r.eyeMat.color.set(c.kind === "knight" ? "#ff4a1a" : c.kind === "gnawer" ? "#000000" : this.W.eyes).multiplyScalar(hunting ? 2.2 : wary ? 1.4 : c.kind === "knight" ? (c.frozen ? 0.5 : 1.2) : 0.9);
    r.head.getWorldPosition(_v);
    v.glow.position.copy(_v).add(_v2.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)).multiplyScalar(0.18)).setY(_v.y + (c.kind === "gaoler" ? 0.15 : 0.08));
    const gm = v.glow.material as THREE.SpriteMaterial;
    gm.opacity = c.kind === "knight" ? (c.frozen ? 0.15 : 0.5) : c.kind === "gnawer" ? (hunting ? 0.25 : 0) : hunting ? 0.95 : wary ? 0.6 : 0.35;
    v.glow.visible = gm.opacity > 0.01 && (c.state !== "wait" || this.introEyes);
  }

  /** how far the beam goes before it meets a wall, a shut door, the floor or the vault */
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
    for (const d of this.shared) d.dispose();
    this.sense.geometry.dispose(); (this.sense.material as THREE.Material).dispose();
    this.motes.geometry.dispose(); this.moteMat.dispose();
    (this.sigil.material as THREE.Material).dispose(); (this.flareGlow.material as THREE.Material).dispose();
    for (const g of [this.player, this.lantern]) g.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    disposeArt();
  }
}
const mix2 = (a: number, b: number, t: number) => a + (b - a) * t;
