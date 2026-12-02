// Chomp Reef — the 3D renderer. The sea is drawn in real 3D, then shown at a low resolution and scaled up with no
// smoothing, so every cube stays a crisp pixel ("3D pixel art"). Layers: the water (its colour and fog change with
// depth), the wavy surface seen from below with light shafts through it, the voxel sea floor and two rock walls far
// behind (with moving caustic light), what grows on the floor and hangs from the surface (kelp and grass sway),
// every fish as one instanced mesh per species (tails wag in the vertex shader, they turn round in 3D), your fish,
// the boss, the goal's things, hazards, bubbles, bits, drifting marine snow and floating pixel text.
import * as THREE from "three";
import { FrameGovernor, pixelRatioFor, type Quality } from "@/lib/perf";
import type { Cam3 } from "./camera";
import { Rng, clamp, h3, mix, shade } from "./core";
import { textCanvas } from "./font";
import { LANDS, type Land } from "./lands";
import { HEROES, SPECIES, type Body, type Hero } from "./species";
import { Grid, fishGrid, geometryOf, jellyGrid, mantaGrid, pickupGrid, propGrid, squidGrid, turtleGrid, type Look, type PropKind } from "./voxel";
import type { World } from "./world";

const FISH_CAP = 36;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YZX"), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const U = { uTime: { value: 0 }, uCaus: { value: 0.35 }, uGlow: { value: 0 }, uFishGlow: { value: 0 } };

type Wag = "none" | "fish" | "manta" | "turtle" | "squid" | "sway";
/** a Lambert material with vertex colours plus our shader bits: caustic light, swaying plants, wagging tails */
function voxMat(o: { caustic?: boolean; wag?: Wag; sway?: number; player?: boolean; inst?: boolean; glow?: boolean }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  const uPhase = { value: 0 }, uChomp = { value: 0 }, uFlash = { value: 0 };
  m.userData = { uPhase, uChomp, uFlash };
  const wag = o.wag ?? "none";
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uCaus = U.uCaus; sh.uniforms.uGlow = o.glow ? U.uGlow : U.uFishGlow; sh.uniforms.uPhase = uPhase; sh.uniforms.uChomp = uChomp; sh.uniforms.uFlash = uFlash;
    sh.uniforms.uSway = { value: o.sway ?? 0 };
    let v = sh.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime; uniform float uPhase; uniform float uChomp; uniform float uSway;
      varying vec3 vWPos; varying float vNy;
      ${o.inst && wag !== "sway" && wag !== "none" ? "attribute float aPhase;" : ""}`);
    const ph = o.inst ? "aPhase" : "uPhase";
    let body = "";
    if (wag === "fish") body = `{ float k = clamp((0.32 - position.x) / 0.95, 0.0, 1.0); transformed.z += sin(${ph} - position.x * 6.0) * 0.09 * k * k; }`;
    if (wag === "squid") body = `{ float k = clamp((0.1 - position.x) / 0.7, 0.0, 1.0); transformed.y += sin(${ph} * 1.4 - position.x * 9.0) * 0.06 * k; transformed.z += cos(${ph} - position.x * 7.0) * 0.04 * k; }`;
    if (wag === "manta") body = `{ transformed.y += sin(${ph} * 0.8 - abs(position.z) * 2.0) * abs(position.z) * 0.35; }`;
    if (wag === "turtle") body = `{ float a = smoothstep(0.25, 0.45, abs(position.z)); transformed.x += sin(${ph}) * 0.12 * a; transformed.y += cos(${ph}) * 0.06 * a; }`;
    if (wag === "sway") body = `{ vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
      #endif
      float h = max(position.y, 0.0); transformed.x += sin(uTime * 1.2 + ip.x * 0.37 + position.y * 0.3) * uSway * h * h; transformed.z += cos(uTime * 0.9 + ip.x * 0.21) * uSway * 0.5 * h * h; }`;
    if (o.player) body += `{ if (position.x > 0.2 && position.y < 0.02) transformed.y -= uChomp * (position.x - 0.2) * 0.7; }`;
    v = v.replace("#include <begin_vertex>", `#include <begin_vertex>
      ${body}`);
    v = v.replace("#include <project_vertex>", `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
      #endif
      vWPos = (modelMatrix * wp).xyz; vNy = normal.y; }`);
    sh.vertexShader = v;
    let f = sh.fragmentShader.replace("#include <common>", `#include <common>
      uniform float uTime; uniform float uCaus; uniform float uFlash; uniform float uGlow; varying vec3 vWPos; varying float vNy;`);
    // night seas: corals and fish give off a little of their own colour
    f = f.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * uGlow;`);
    const caus = o.caustic ? `{ float ck = clamp(1.0 + vWPos.y / 50.0, 0.0, 1.0) * uCaus;
        vec2 cp = vWPos.xz * 0.6 + vec2(uTime * 0.22, uTime * 0.17);
        float cv = abs(sin(cp.x * 1.9 + sin(cp.y * 1.3 + uTime * 0.6)) * sin(cp.y * 2.2 + sin(cp.x * 1.1 - uTime * 0.5)));
        gl_FragColor.rgb += vec3(0.7, 0.95, 1.0) * smoothstep(0.6, 0.97, cv) * ck * max(vNy, 0.2); }` : "";
    f = f.replace("#include <fog_fragment>", `${caus}
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.95, 0.7), uFlash);
      #include <fog_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `reef-${o.caustic ? 1 : 0}-${wag}-${o.player ? 1 : 0}-${o.inst ? 1 : 0}-${o.glow ? 1 : 0}`;
  return m;
}

/** the model of a fish/creature: unit body length, centred on its body, facing +x */
function creatureGeo(body: Body, look: Look, col?: [string, string], seed = 1): THREE.BufferGeometry {
  let g: Grid, len: number, centre: [number, number, number];
  if (body === "squid") { g = squidGrid(col?.[0] ?? look.body, col?.[1] ?? look.accent); len = 22; centre = [12, 6, 4.5]; }
  else if (body === "turtle") { g = turtleGrid(col?.[0] ?? look.body, col?.[1] ?? look.belly); len = 22; centre = [11, 6, 8.5]; }
  else if (body === "manta") { g = mantaGrid(col?.[0] ?? look.body, col?.[1] ?? look.belly); len = 20; centre = [11, 3, 15.5]; }
  else {
    g = fishGrid(look, seed); len = look.len;
    const tail = look.tail === "none" ? 0 : Math.max(2, Math.round(look.len * (look.shape === "long" ? 0.08 : 0.2)));
    centre = [tail + look.len / 2, g.sy / 2, g.sz / 2];
  }
  return geometryOf(g, 1 / len, centre, 0.05);
}
const wagOf = (b: Body | undefined): Wag => (b === "squid" ? "squid" : b === "manta" ? "manta" : b === "turtle" ? "turtle" : "fish");

interface FishMesh { mesh: THREE.InstancedMesh; phase: THREE.InstancedBufferAttribute }
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; col: THREE.Color; s: number; on: boolean }
interface Txt { s: THREE.Sprite; x: number; y: number; t: number; on: boolean; big: boolean }

export class Reef3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.5, 260);
  private gov: FrameGovernor;
  private fullPr = 1;
  private w = 1; private h = 1;
  private stage = new THREE.Group();
  private hemi = new THREE.HemisphereLight("#ffffff", "#40586a", 1.6);
  private amb = new THREE.AmbientLight("#ffffff", 0.8);
  private sun = new THREE.DirectionalLight("#ffffff", 2.0);
  private lamp = new THREE.PointLight("#bff8ff", 0, 18, 1.4);
  private beaconLight = new THREE.PointLight("#7affe0", 0, 26, 1.2);
  private fog = new THREE.Fog("#1a6a9a", 10, 70);
  private land: Land = LANDS[0]; private sea: Land = LANDS[0];
  private fishMeshes = new Map<string, FishMesh>();
  private player: THREE.Mesh | null = null; private playerMat: THREE.MeshLambertMaterial | null = null; private playerHero = -1; private puffMesh: THREE.Mesh | null = null;
  private boss: THREE.Mesh | null = null; private bossMat: THREE.MeshLambertMaterial | null = null;
  private inst: Record<string, THREE.InstancedMesh> = {};
  private surfaceTex: THREE.CanvasTexture | null = null;
  private rays: THREE.Mesh[] = [];
  private snow: THREE.Points | null = null; private snowPos: Float32Array | null = null;
  private parts: Part[] = []; private partMesh: THREE.InstancedMesh;
  private bubs: Part[] = []; private bubMesh: THREE.InstancedMesh;
  private texts: Txt[] = []; private texCache = new Map<string, THREE.CanvasTexture>();
  private time = 0;
  private hookLine: THREE.InstancedMesh | null = null;
  private netMesh: THREE.Mesh | null = null;
  private streaks: { x: number; y: number; z: number; c: number; t: number }[] = [];
  private bgFish: THREE.InstancedMesh | null = null;
  private bgSchools: { x: number; y: number; z: number; v: number; n: number; seed: number }[] = [];
  private whale: THREE.Mesh | null = null; private whaleT = 10; private whaleX = 0; private whaleDir = 1;
  readonly q: Quality;

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    // pixel art: no anti-aliasing — the low-resolution buffer scaled up with crisp pixels is the look
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
    this.renderer.setPixelRatio(pixelRatioFor(quality));
    this.fullPr = this.renderer.getPixelRatio();
    this.gov = new FrameGovernor((k) => { this.applySize(k); });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none", imageRendering: "pixelated" });
    const sc = this.scene;
    sc.fog = this.fog;
    sc.add(this.hemi, this.amb, this.sun, this.sun.target, this.lamp, this.beaconLight, this.stage);
    this.sun.position.set(8, 30, 14);
    // particle pools
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.partMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#ffffff" }), 180);
    this.partMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(180 * 3), 3);
    this.partMesh.frustumCulled = false; this.partMesh.count = 0;
    for (let i = 0; i < 180; i++) this.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, on: false });
    this.bubMesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: "#e8fbff", transparent: true, opacity: 0.75 }), 140);
    this.bubMesh.frustumCulled = false; this.bubMesh.count = 0;
    for (let i = 0; i < 140; i++) this.bubs.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, col: new THREE.Color(), s: 0.1, on: false });
    sc.add(this.partMesh, this.bubMesh);
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 10; sc.add(s); this.texts.push({ s, x: 0, y: 0, t: 0, on: false, big: false }); }
  }

  // ---------------------------------------------------------------- size: a small buffer, scaled up crisp
  private applySize(k: number) {
    // about 330 px of height whatever the screen: that's the pixel size of the art
    const target = this.q === "low" ? 330 : this.q === "medium" ? 400 : 450;
    const pr = clamp(target / Math.max(1, this.h), 0.12, this.fullPr) * k;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.w, this.h, false);
  }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }

  // ---------------------------------------------------------------- building a stage
  setWorld(w: World, heroI: number) {
    this.clearStage();
    this.land = w.land; this.sea = w.sea;
    const L = this.land, S = this.sea, r = new Rng(w.def.n * 97 + 3);
    const lite = this.q === "low" ? 0.45 : this.q === "medium" ? 0.75 : 1;
    // the floor (voxel columns, chunks of 64)
    const floorMat = voxMat({ caustic: true });
    for (let x0 = 0; x0 < w.W; x0 += 64) this.stage.add(new THREE.Mesh(this.floorGeo(w, x0, Math.min(w.W, x0 + 64)), floorMat));
    // the rock walls far behind
    const wallMat = voxMat({ caustic: true });
    this.stage.add(new THREE.Mesh(this.wallGeo(w, -15, 1.5, S.wall[0], 0.95, r.int(0, 1e6)), wallMat));
    this.stage.add(new THREE.Mesh(this.wallGeo(w, -30, 3, mix(S.wall[1], S.water[1], 0.25), 1.05, r.int(0, 1e6)), wallMat));
    // the water's own depth gradient, far behind everything
    const bg = document.createElement("canvas"); bg.width = 1; bg.height = 128;
    const bx = bg.getContext("2d")!; const bgr = bx.createLinearGradient(0, 0, 0, 128);
    const darkSea = w.def.mods.includes("dark") || S.night;
    const at = (k: number) => { const c = k < 0.5 ? mix(S.water[0], S.water[1], k * 2) : mix(S.water[1], S.water[2], (k - 0.5) * 2); return darkSea ? shade(c, -0.35) : c; };
    const span = Math.max(30, w.H);
    for (const k of [0, 0.25, 0.5, 0.75, 1]) bgr.addColorStop(k, at(clamp((k * (w.H + 60)) / span, 0, 1)));
    bx.fillStyle = bgr; bx.fillRect(0, 0, 1, 128);
    const bgTex = new THREE.CanvasTexture(bg); bgTex.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w.W + 400, w.H + 60), new THREE.MeshBasicMaterial({ map: bgTex, fog: false, depthWrite: false }));
    back.position.set(w.W / 2, -(w.H + 60) / 2 + 2, -75); back.renderOrder = -10;
    this.stage.add(back);
    // life far away: schools drifting behind the reef, and now and then a whale
    const sil = creatureGeo("fish", { shape: "dart", len: 10, body: "#ffffff", belly: "#ffffff", fin: "#ffffff", accent: "#ffffff", pattern: "none", tail: "fork", dorsal: "small" }, undefined, 2);
    const silMat = new THREE.MeshBasicMaterial({ color: shade(S.water[1], -0.25), fog: false });
    this.bgFish = new THREE.InstancedMesh(sil, silMat, 72); this.bgFish.frustumCulled = false; this.stage.add(this.bgFish);
    this.bgSchools = [];
    for (let i = 0; i < 6; i++) this.bgSchools.push({ x: r.range(0, w.W), y: r.range(-w.H * 0.8, -6), z: r.range(-40, -24), v: r.range(1.2, 2.6) * (r.chance(0.5) ? 1 : -1), n: r.int(8, 12), seed: r.next() * 100 });
    this.whale = new THREE.Mesh(creatureGeo("fish", { shape: "shark", len: 30, body: "#ffffff", belly: "#ffffff", fin: "#ffffff", accent: "#ffffff", pattern: "none", tail: "lunate", dorsal: "small" }, undefined, 3), new THREE.MeshBasicMaterial({ color: shade(S.water[2], -0.1), fog: false, transparent: true, opacity: 0.55 }));
    this.whaleT = r.range(4, 14); this.whale.visible = false; this.stage.add(this.whale);
    // the surface from below
    const st = document.createElement("canvas"); st.width = st.height = 32;
    const sx = st.getContext("2d")!; sx.fillStyle = mix(S.water[0], S.surface, 0.5); sx.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 40; i++) { sx.fillStyle = i % 3 ? S.surface : shade(S.water[0], 0.2); sx.fillRect((i * 7) % 32, (i * 13) % 32, 4 + (i % 4), 1); }
    this.surfaceTex = new THREE.CanvasTexture(st); this.surfaceTex.magFilter = THREE.NearestFilter; this.surfaceTex.wrapS = this.surfaceTex.wrapT = THREE.RepeatWrapping; this.surfaceTex.repeat.set((w.W + 200) / 8, 30); this.surfaceTex.colorSpace = THREE.SRGBColorSpace;
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(w.W + 200, 240), new THREE.MeshBasicMaterial({ map: this.surfaceTex, side: THREE.DoubleSide }));
    surf.rotation.x = Math.PI / 2; surf.position.set(w.W / 2, 0.02, -60);
    this.stage.add(surf);
    // light shafts
    const rg = document.createElement("canvas"); rg.width = 1; rg.height = 64;
    const rx = rg.getContext("2d")!; const gr = rx.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); rx.fillStyle = gr; rx.fillRect(0, 0, 1, 64);
    const rayTex = new THREE.CanvasTexture(rg);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4 + (i % 3) * 1.4, 46), new THREE.MeshBasicMaterial({ color: S.surface, map: rayTex, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.position.set(0, -23, -6 - (i % 4) * 4); m.rotation.z = -0.32; m.userData.k = i * 9.7;
      this.rays.push(m); this.stage.add(m);
    }
    // plants, corals and rocks on the floor; things hanging from the surface
    this.props(w, L, r, lite);
    // fish models for this sea (+ the boss)
    for (const id of new Set([...L.species, ...(w.def.goal === "hunt" ? [w.def.prey] : [])])) this.fishMesh(id);
    if (w.def.boss) {
      const b = SPECIES[w.def.boss.species];
      const look: Look = { ...b.look, body: L.bossCol[0], belly: shade(L.bossCol[0], 0.25), fin: L.bossCol[2], accent: L.bossCol[1], teeth: true, eye: 1, len: Math.max(b.look.len, 24) };
      this.bossMat = voxMat({ wag: wagOf(b.body), player: true });
      this.boss = new THREE.Mesh(creatureGeo(b.body ?? "fish", look, [L.bossCol[0], L.bossCol[1]], 7), this.bossMat);
      this.stage.add(this.boss);
    }
    this.setHero(heroI);
    // goal things and hazards
    this.goalMeshes(w);
    // marine snow
    const n = Math.round(260 * lite);
    this.snowPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.snowPos[i * 3] = r.range(-24, 24); this.snowPos[i * 3 + 1] = r.range(-18, 18); this.snowPos[i * 3 + 2] = r.range(-14, 8); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(this.snowPos, 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: mix(L.glow, "#ffffff", 0.5), size: 0.09, transparent: true, opacity: 0.7 }));
    this.snow.frustumCulled = false;
    this.stage.add(this.snow);
    // the light
    const dark = w.def.mods.includes("dark") || S.night;
    this.hemi.color.set(mix("#ffffff", S.water[0], 0.18)); this.hemi.groundColor.set(mix("#8a9aa8", S.water[1], 0.35));
    this.sun.color.set(mix("#ffffff", S.surface, 0.4));
    this.lamp.intensity = dark ? 9 : 0; this.lamp.color.set(HEROES[heroI].ability === "lure" ? "#7affe0" : "#d8f4ff");
  }
  private clearStage() {
    const kill = (o: THREE.Object3D) => { o.traverse((c) => { const m = c as THREE.Mesh; if (m.geometry) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { const mm = x as THREE.MeshBasicMaterial; mm.map?.dispose(); mm.alphaMap?.dispose(); x.dispose(); }); }); };
    for (const c of [...this.stage.children]) { this.stage.remove(c); kill(c); }
    this.fishMeshes.clear(); this.inst = {}; this.rays = []; this.boss = null; this.bgFish = null; this.whale = null; this.bgSchools = []; this.player = null; this.puffMesh = null; this.playerHero = -1; this.snow = null; this.hookLine = null; this.netMesh = null; this.streaks = [];
  }
  setHero(i: number) {
    if (this.player) { this.stage.remove(this.player); this.player.geometry.dispose(); this.playerMat?.dispose(); }
    if (this.puffMesh) { this.stage.remove(this.puffMesh); this.puffMesh.geometry.dispose(); }
    const H: Hero = HEROES[i];
    this.playerMat = voxMat({ wag: wagOf(H.body), player: true });
    this.player = new THREE.Mesh(creatureGeo(H.body, H.look, H.col, 3), this.playerMat);
    this.stage.add(this.player);
    if (H.ability === "puff") { this.puffMesh = new THREE.Mesh(creatureGeo("fish", { ...H.look, shape: "puffer", len: 14, spikes: true, tail: "fan" }, undefined, 4), this.playerMat); this.puffMesh.visible = false; this.stage.add(this.puffMesh); }
    this.playerHero = i;
    this.lamp.color.set(H.ability === "lure" ? "#7affe0" : "#d8f4ff");
  }
  get hero() { return this.playerHero; }
  private fishMesh(id: string): FishMesh | null {
    let fm = this.fishMeshes.get(id);
    if (fm) return fm;
    const sp = SPECIES[id]; if (!sp) return null;
    const geo = creatureGeo(sp.body ?? "fish", sp.look, sp.col, id.length * 7);
    const phase = new THREE.InstancedBufferAttribute(new Float32Array(FISH_CAP), 1);
    geo.setAttribute("aPhase", phase);
    const mesh = new THREE.InstancedMesh(geo, voxMat({ wag: wagOf(sp.body), inst: true }), FISH_CAP);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FISH_CAP * 3).fill(1), 3);
    mesh.count = 0; mesh.frustumCulled = false;
    this.stage.add(mesh);
    fm = { mesh, phase };
    this.fishMeshes.set(id, fm);
    return fm;
  }

  private floorGeo(w: World, x0: number, x1: number): THREE.BufferGeometry {
    const L = this.land, Z0 = -13, Z1 = 9;
    const hgt = (x: number, z: number) => {
      let y = w.floor(x + 0.5);
      if (z < -5) y += (-5 - z) * 0.9 + h3(x, z, 3) * 1.2;
      if (z > 4) y -= (z - 4) * 0.35;
      y += (h3(x, z, 1) - 0.5) * 0.7;
      return Math.round(y * 2) / 2;
    };
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    const lin = (c: string, k: number) => { _c.set(c); return [_c.r * k, _c.g * k, _c.b * k]; };
    const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], cl: number[]) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { nor.push(...n); col.push(...cl); } idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    for (let x = x0; x < x1; x++) for (let z = Z0; z < Z1; z++) {
      const y = hgt(x, z), n = h3(x, z, 9);
      const back = z < -5;
      const base = back ? (n > 0.82 ? mix(L.sand[1], L.wall[0], 0.45) : shade(L.sand[1], -0.12 - (h3(x, z, 6) > 0.5 ? 0.08 : 0))) : n > 0.88 ? L.sand[2] : n < 0.12 ? L.sand[1] : L.sand[0];
      const c = lin(base, 0.94 + (h3(x, z, 4) - 0.5) * 0.12);
      quad([x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], [x, y, z], [0, 1, 0], c);
      const side = lin(shade(base, -0.25), 0.9);
      const yx = hgt(x + 1, z), yz = hgt(x, z + 1), ymx = hgt(x - 1, z);
      if (yx < y) quad([x + 1, yx, z], [x + 1, y, z], [x + 1, y, z + 1], [x + 1, yx, z + 1], [1, 0, 0], side);
      if (ymx < y) quad([x, ymx, z + 1], [x, y, z + 1], [x, y, z], [x, ymx, z], [-1, 0, 0], side);
      if (yz < y || z === Z1 - 1) { const yb = z === Z1 - 1 ? y - 12 : yz; quad([x, yb, z + 1], [x + 1, yb, z + 1], [x + 1, y, z + 1], [x, y, z + 1], [0, 0, 1], side); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  private wallGeo(w: World, z: number, s: number, colr: string, rise: number, seed: number): THREE.BufferGeometry {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    const a = (seed % 1000) / 100, b = (seed % 777) / 77;
    // rock towers and ridges: low ground with tall pinnacles every few dozen units (some reach the surface)
    const freq = z > -20 ? 0.085 : 0.05;
    const top = (x: number) => {
      const tower = Math.pow(Math.max(0, Math.sin(x * freq + a)), 2.2) * (0.65 + 0.35 * Math.sin(x * 0.21 + b));
      const k = 0.18 + 0.12 * Math.sin(x * 0.03 + b) + tower * 0.85;
      return Math.round((-w.H + w.H * rise * k + (h3(x, 0, seed) - 0.5) * s * 2) / s) * s;
    };
    const bot = -w.H - 16;
    const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], cl: number[]) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { nor.push(...n); col.push(...cl); } idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    for (let x = -60; x < w.W + 60; x += s) {
      const y = top(x), yn = top(x + s);
      _c.set(shade(colr, (h3(x, 5, seed) - 0.5) * 0.25));
      const c = [_c.r, _c.g, _c.b], ct = [_c.r * 1.12, _c.g * 1.12, _c.b * 1.12];
      quad([x, bot, z], [x + s, bot, z], [x + s, y, z], [x, y, z], [0, 0, 1], c);
      quad([x, y, z], [x + s, y, z], [x + s, y, z - s], [x, y, z - s], [0, 1, 0], ct);
      if (yn < y) quad([x + s, yn, z], [x + s, yn, z - s], [x + s, y, z - s], [x + s, y, z], [1, 0, 0], c);
      if (yn > y) quad([x + s, y, z - s], [x + s, y, z], [x + s, yn, z], [x + s, yn, z - s], [-1, 0, 0], c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  private props(w: World, L: Land, r: Rng, lite: number) {
    const tot = L.props.reduce((s, p) => s + p.w, 0);
    const kinds: { k: PropKind; cols: string[]; geo: THREE.BufferGeometry[]; mats: THREE.Matrix4[][]; sway: number }[] = L.props.map((p, i) => ({
      k: p.k, cols: p.cols, sway: p.k === "kelp" ? 0.0016 : p.k === "grass" ? 0.012 : p.k === "anemone" ? 0.006 : p.k === "fan" ? 0.002 : 0,
      geo: [0, 1].map((v) => geometryOf(propGrid(p.k, p.cols, (i + 1) * 101 + v * 37), p.k === "wreck" ? 0.32 : 0.24, undefined, 0.06)),
      mats: [[], []],
    }));
    const pick = () => { let t = r.next() * tot; for (const k of kinds) { const pw = L.props.find((p) => p.k === k.k && p.cols === k.cols)!.w; if ((t -= pw) <= 0) return k; } return kinds[0]; };
    const place = (x: number, z: number, scale: number) => {
      const k = pick(); if (k.k === "wreck" && r.next() > 0.12) return;
      const y = w.floor(x) + (z < -5 ? (-5 - z) * 0.9 : 0) - 0.3;
      _e.set(0, r.range(0, Math.PI * 2), 0); _q.setFromEuler(_e);
      const s = scale * (k.k === "kelp" ? r.range(0.9, 1.3) : r.range(0.7, 1.25));
      _m.compose(_p.set(x, y, z), _q, _s.set(s, s, s));
      k.mats[r.int(0, 1)].push(_m.clone());
    };
    // the floor in front and in the middle, then bigger things further back
    const step = 3.2 / lite;
    for (let x = 2; x < w.W - 2; x += r.range(step * 0.6, step * 1.4)) place(x, r.range(-4, 5), 1);
    for (let x = 2; x < w.W - 2; x += r.range(step, step * 2)) place(x, r.range(-11, -6), 1.6);
    for (const k of kinds) k.geo.forEach((geo, v) => {
      const mats = k.mats[v];
      if (!mats.length) { geo.dispose(); return; }
      // bottom-centred: move the geometry so its base sits at y = 0
      geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox!.min.y, 0);
      const mesh = new THREE.InstancedMesh(geo, voxMat({ caustic: true, wag: k.sway ? "sway" : "none", sway: k.sway, inst: true, glow: true }), mats.length);
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();
      this.stage.add(mesh);
    });
    // things hanging from the surface
    if (L.hang) {
      const geo = geometryOf(propGrid(L.hang.k, L.hang.cols, 5), 0.3, undefined, 0.06);
      geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox!.max.y, 0);
      const mats: THREE.Matrix4[] = [];
      for (let x = 4; x < w.W; x += r.range(7, 16)) { _e.set(0, r.range(0, 6.28), 0); _q.setFromEuler(_e); const s = r.range(0.8, 1.5); mats.push(new THREE.Matrix4().compose(_p.set(x, 0.3, r.range(-8, 3)), _q, _s.set(s, s, s))); }
      const mesh = new THREE.InstancedMesh(geo, voxMat({ caustic: false }), mats.length);
      mats.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.computeBoundingSphere();
      this.stage.add(mesh);
    }
  }
  private instMesh(key: string, grid: Grid, scale: number, cap: number, mat?: THREE.Material): THREE.InstancedMesh {
    const geo = geometryOf(grid, scale, undefined, 0.05);
    const m = new THREE.InstancedMesh(geo, mat ?? voxMat({ caustic: false }), cap);
    m.count = 0; m.frustumCulled = false;
    this.inst[key] = m; this.stage.add(m);
    return m;
  }
  private goalMeshes(w: World) {
    const L = this.land;
    this.instMesh("coin", pickupGrid("coin", "#ffd23f"), 0.1, 40);
    if (w.def.goal === "pearls") { this.instMesh("pearl", pickupGrid("pearl", "#fff4fa"), 0.11, 24); this.instMesh("clam", propGrid("clam", ["#b8a8d8", "#8a78b8"], 3), 0.18, 32); const og = new Grid(12, 10, 10); og.blob(6, 0, 5, 5.5, 3, 4.5, (x, y) => ((x + y) % 3 ? "#b8a8d8" : "#8a78b8")); for (let z = 0; z < 10; z++) for (let x = 1; x < 11; x++) for (let y = 3; y < 9; y++) if (((x - 6) / 5) ** 2 + ((y - 3) / 6) ** 2 < 1 && z < 2) og.set(x, y, z, (x + y) % 3 ? "#b8a8d8" : "#8a78b8"); og.set(6, 2, 5, "#fff4fa"); this.instMesh("clamOpen", og, 0.18, 32); }
    if (w.def.goal === "treasure") { this.instMesh("chest", propGrid("chest", ["#8a5a2a", "#6a3e1a"], 1), 0.2, 8); const og = new Grid(12, 14, 8); og.box(0, 0, 0, 11, 5, 7, "#8a5a2a"); og.box(0, 5, 0, 11, 5, 7, "#ffd23f"); og.box(1, 4, 1, 10, 5, 6, "#ffe86a"); og.box(0, 6, 0, 11, 13, 1, "#6a3e1a"); this.instMesh("chestOpen", og, 0.2, 8); }
    if (w.def.goal === "rings") this.instMesh("ring", pickupGrid("ring", "#7afff0"), 0.24, 20, new THREE.MeshBasicMaterial({ vertexColors: true }));
    if (w.def.goal === "rescue") {
      const baby = creatureGeo("fish", { shape: "round", len: 12, body: "#ffd23f", belly: "#fff4c0", fin: "#ffb43a", accent: "#ffffff", pattern: "none", tail: "fan", dorsal: "small", eye: 1 }, undefined, 9);
      baby.setAttribute("aPhase", new THREE.InstancedBufferAttribute(new Float32Array(10), 1));
      const m = new THREE.InstancedMesh(baby, voxMat({ wag: "fish", inst: true }), 10); m.count = 0; m.frustumCulled = false; this.inst.baby = m; this.stage.add(m);
      const home = new THREE.Mesh(geometryOf(propGrid("anemone", ["#ff9ad8", "#ff5ab4", "#ffffff"], 11), 0.5, undefined, 0.05), voxMat({ caustic: true }));
      home.geometry.computeBoundingBox(); home.geometry.translate(0, -home.geometry.boundingBox!.min.y, 0);
      home.position.set(w.home.x, w.floor(w.home.x) - 0.3, 0); this.stage.add(home);
    }
    if (w.def.goal === "deep") { const g = propGrid("crystal", ["#7affe0", "#3ac0a0", "#ffffff"], 21); const m = new THREE.Mesh(geometryOf(g, 0.45, [6, 0, 6], 0.05), new THREE.MeshBasicMaterial({ vertexColors: true })); m.position.set(w.beacon.x, w.floor(w.beacon.x) - 0.2, 0); this.stage.add(m); }
    if (w.jellies.length) this.instMesh("jelly", jellyGrid(L.glow === "#ffffff" ? "#ff9ad8" : mix(L.glow, "#ff9ad8", 0.5)), 0.12, 40, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.85, emissive: "#401030" }));
    if (w.urchins.length) this.instMesh("urchin", propGrid("urchin", ["#3a1a4a", "#1a0a2a"], 2), 0.12, 60);
    if (w.mines.length) { this.instMesh("mine", pickupGrid("mine"), 0.16, 24); const g = new Grid(1, 1, 1); g.set(0, 0, 0, "#5a5a6a"); this.instMesh("chain", g, 1, 24); }
    if (w.hooks.length) { this.instMesh("hook", pickupGrid("hook"), 0.13, 8); const g = new Grid(1, 1, 1); g.set(0, 0, 0, "#e8ecf4"); this.hookLine = this.instMesh("line", g, 1, 8); const wm = new Grid(5, 2, 2); wm.box(0, 0, 0, 4, 1, 1, "#ff8aa0"); this.instMesh("bait", wm, 0.12, 8); }
    if (w.net.on) { const g = new Grid(2, 56, 24); for (let y = 0; y < 56; y++) for (let z = 0; z < 24; z++) if (y % 4 === 0 || z % 4 === 0) g.set(0, y, z, y === 55 ? "#ffd23f" : "#d8d0b8"); this.netMesh = new THREE.Mesh(geometryOf(g, 0.25, [1, 0, 12], 0.05), new THREE.MeshLambertMaterial({ vertexColors: true })); this.netMesh.visible = false; this.stage.add(this.netMesh); }
    if (w.currents.length) { const g = new Grid(1, 1, 1); g.set(0, 0, 0, "#e0fbff"); this.instMesh("streak", g, 1, 80, new THREE.MeshBasicMaterial({ color: "#e0fbff", transparent: true, opacity: 0.35 })); for (let i = 0; i < 80; i++) this.streaks.push({ x: 0, y: 0, z: 0, c: i % w.currents.length, t: Math.random() }); }
  }

  // ---------------------------------------------------------------- effects
  burst(x: number, y: number, col: string, n: number, speed = 4, size = 0.12) {
    _c.set(col);
    for (let i = 0; i < n; i++) {
      const p = this.parts.find((q) => !q.on) ?? this.parts[(Math.random() * this.parts.length) | 0];
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * 1.6, v = speed * (0.4 + Math.random() * 0.8);
      p.x = x; p.y = y; p.z = 0; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.vz = b * v * 0.5; p.life = p.max = 0.4 + Math.random() * 0.5; p.col.copy(_c); p.s = size * (0.6 + Math.random() * 0.8); p.on = true;
    }
  }
  bubbles(x: number, y: number, n: number, spread = 0.4) {
    for (let i = 0; i < n; i++) {
      const p = this.bubs.find((q) => !q.on); if (!p) return;
      p.x = x + (Math.random() - 0.5) * spread; p.y = y + (Math.random() - 0.5) * spread; p.z = (Math.random() - 0.5) * spread; p.vx = (Math.random() - 0.5) * 0.6; p.vy = 1.5 + Math.random() * 2; p.vz = 0; p.life = p.max = 1.2 + Math.random() * 1.6; p.s = 0.06 + Math.random() * 0.12; p.on = true;
    }
  }
  text(x: number, y: number, text: string, col: string, big = false) {
    const t = this.texts.find((q) => !q.on) ?? this.texts[0];
    const key = `${text}|${col}`;
    let tex = this.texCache.get(key);
    if (!tex) { const c = textCanvas(text, col, 2); tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace; if (this.texCache.size > 80) { this.texCache.forEach((v) => v.dispose()); this.texCache.clear(); } this.texCache.set(key, tex); }
    const mat = t.s.material as THREE.SpriteMaterial; mat.map = tex; mat.needsUpdate = true;
    const img = tex.image as HTMLCanvasElement;
    t.x = x; t.y = y; t.t = 0; t.on = true; t.big = big;
    t.s.userData.aspect = img.width / img.height; t.s.visible = true;
  }

  // ---------------------------------------------------------------- the frame
  render(w: World, cam: Cam3, dt: number, title: boolean) {
    this.time += dt;
    const t = this.time, P = w.player, S = this.sea;
    U.uTime.value = t;
    cam.apply(this.camera);
    const cx = cam.x, cy = cam.y;
    // water colour and fog by depth
    const depth = clamp(-cy / Math.max(30, w.H), 0, 1);
    const dark = w.def.mods.includes("dark") || S.night;
    const wc = depth < 0.5 ? mix(S.water[0], S.water[1], depth * 2) : mix(S.water[1], S.water[2], (depth - 0.5) * 2);
    this.fog.color.set(dark ? shade(wc, -0.35) : wc);
    this.scene.background = this.fog.color;
    this.fog.near = cam.dist * 0.95; this.fog.far = cam.dist + (dark ? 34 : 78);
    this.amb.intensity = dark ? 0.35 : 0.8 * (1 - depth * 0.4);
    this.hemi.intensity = (dark ? 0.9 : 2.1) * (1 - depth * 0.45);
    this.sun.intensity = (dark ? 0.35 : 1.6) * (1 - depth * 0.6);
    this.sun.position.set(cx + 8, 30, 14); this.sun.target.position.set(cx, cy - 10, 0);
    U.uCaus.value = dark ? 0.1 : 0.4;
    U.uGlow.value = dark ? 0.55 : 0; U.uFishGlow.value = dark ? 0.18 : 0;
    this.lamp.position.set(P.x, P.y + 1, 3);
    this.lamp.intensity = dark ? 9 + (P.ability === "lure" ? 8 : 0) : P.ability === "lure" && P.active > 0 ? 6 : 0;
    if (this.surfaceTex) this.surfaceTex.offset.set((t * 0.02) % 1, (t * 0.013) % 1);
    for (const ry of this.rays) { const k = ry.userData.k as number; ry.position.x = cx - 22 + ((k * 7 + t * 0.6) % 44); ry.position.y = -23; (ry.material as THREE.MeshBasicMaterial).opacity = (0.06 + Math.sin(t * 0.7 + k) * 0.03) * clamp(1 - (-cy) / 40, 0, 1) * (dark ? 0.2 : 1); }
    // fish
    for (const fm of this.fishMeshes.values()) fm.mesh.count = 0;
    for (const f of w.fish) {
      if (!f.alive || (w.boss && f === w.boss.f)) continue;
      if (Math.abs(f.x - cx) > 30 + f.size) continue;
      const fm = this.fishMeshes.get(f.sp) ?? this.fishMesh(f.sp);
      if (!fm || fm.mesh.count >= FISH_CAP) continue;
      const i = fm.mesh.count++;
      const sq = 1 + f.chomp * 0.15;
      _e.set(0, f.yaw, f.pitch); _q.setFromEuler(_e);
      _m.compose(_p.set(f.x, f.y, 0), _q, _s.set(f.size * sq, f.size / sq, f.size));
      fm.mesh.setMatrixAt(i, _m);
      fm.phase.setX(i, f.phase);
      _c.setRGB(1, 1, 1);
      if (f.frozen > 0) _c.setRGB(0.6, 0.85, 1.4); else if (f.stun > 0 && Math.floor(t * 10) % 2) _c.setRGB(1.5, 1.4, 0.7);
      fm.mesh.setColorAt(i, _c);
    }
    for (const fm of this.fishMeshes.values()) { fm.mesh.instanceMatrix.needsUpdate = true; fm.phase.needsUpdate = true; if (fm.mesh.instanceColor) fm.mesh.instanceColor.needsUpdate = true; }
    // you
    if (this.player && this.playerMat) {
      const puffed = P.ability === "puff" && P.active > 0;
      const shellOn = P.ability === "shell" && P.active > 0;
      const mesh = puffed && this.puffMesh ? this.puffMesh : this.player;
      this.player.visible = P.alive && !puffed; if (this.puffMesh) this.puffMesh.visible = P.alive && puffed;
      const flash = P.invuln > 0 && !w.done && Math.floor(t * 12) % 2 === 0;
      if (flash) mesh.visible = false;
      const sq = 1 + P.chomp * 0.12;
      mesh.position.set(P.x, P.y, 0.05);
      mesh.rotation.set(0, P.yaw, P.pitch, "YZX");
      const s = P.size * (puffed ? 1.5 : 1);
      mesh.scale.set(s * sq, s / sq, s);
      const u = this.playerMat.userData as { uPhase: { value: number }; uChomp: { value: number }; uFlash: { value: number } };
      u.uPhase.value = P.phase; u.uChomp.value = P.chomp; u.uFlash.value = shellOn ? 0.25 + Math.sin(t * 10) * 0.1 : P.ability === "golden" && P.active > 0 ? 0.3 : P.ability === "frenzy" && P.active > 0 ? 0.15 + Math.sin(t * 14) * 0.1 : 0;
    }
    // the boss
    if (this.boss && this.bossMat && w.boss) {
      const B = w.boss, f = B.f;
      this.boss.visible = f.alive;
      this.boss.position.set(f.x, f.y, 0);
      this.boss.rotation.set(0, f.yaw, f.pitch + (B.state === "stunned" ? Math.sin(t * 6) * 0.15 : 0), "YZX");
      const sq = 1 + f.chomp * 0.1 + (B.state === "aim" ? Math.sin(t * 30) * 0.03 : 0);
      this.boss.scale.set(f.size * sq, f.size / sq, f.size);
      const u = this.bossMat.userData as { uPhase: { value: number }; uChomp: { value: number }; uFlash: { value: number } };
      u.uPhase.value = f.phase; u.uChomp.value = f.chomp; u.uFlash.value = B.hurt > 0 ? 0.6 : B.state === "aim" ? 0.25 + Math.sin(t * 20) * 0.15 : B.state === "stunned" ? 0.15 + Math.sin(t * 8) * 0.12 : 0;
    }
    // pickups, goal things, hazards
    const put = (key: string, i: number, x: number, y: number, z: number, s: number, ry = 0, rz = 0, sy = s) => { const m = this.inst[key]; if (!m) return; _e.set(0, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(s, sy, s)); m.setMatrixAt(i, _m); };
    const done = (key: string, n: number) => { const m = this.inst[key]; if (!m) return; m.count = Math.min(n, m.instanceMatrix.count); m.instanceMatrix.needsUpdate = true; };
    let n = 0;
    for (const c of w.coins) if (Math.abs(c.x - cx) < 30) put("coin", n++, c.x, c.y + Math.sin(c.t * 3) * 0.15, 0, 1, c.t * 3);
    done("coin", n);
    if (this.inst.pearl) { n = 0; for (const p of w.pearls) put("pearl", n++, p.x, p.y + Math.sin(p.t * 2) * 0.1, 0, 1); done("pearl", n); let a = 0, b = 0; for (const c of w.clams) { if (c.open) put("clamOpen", b++, c.x, c.y - 0.4, 0.5, 1); else put("clam", a++, c.x, c.y - 0.4, 0.5, 1); } done("clam", a); done("clamOpen", b); }
    if (this.inst.chest) { let a = 0, b = 0; for (const c of w.chests) { if (c.open) put("chestOpen", b++, c.x, c.y - 0.6, 0.6, 1); else put("chest", a++, c.x, c.y - 0.6, 0.6, 1, 0, 0, 1 + Math.sin(t * 3) * 0.03); } done("chest", a); done("chestOpen", b); }
    if (this.inst.ring) { n = 0; w.rings.forEach((rg, i) => { if (rg.done) return; const cur = i === w.ringI; put("ring", n++, rg.x, rg.y, 0, cur ? 1 + Math.sin(t * 6) * 0.08 : 0.7, 0, t * (cur ? 0.8 : 0.2)); }); done("ring", n); }
    if (this.inst.baby) { n = 0; const bm = this.inst.baby; const ph = bm.geometry.getAttribute("aPhase") as THREE.InstancedBufferAttribute; for (const b of w.babies) { if (b.saved) continue; put("baby", n, b.x, b.y + (b.following ? 0 : Math.sin(b.t * 2) * 0.3), 0, 0.55, b.following ? (P.face > 0 ? 0 : Math.PI) : Math.sin(b.t) > 0 ? 0 : Math.PI); ph.setX(n, b.t * 9); n++; } ph.needsUpdate = true; done("baby", n); }
    if (this.inst.jelly) { n = 0; for (const j of w.jellies) { if (Math.abs(j.x - cx) > 30) continue; const p = 1 + Math.sin(j.t * 3) * 0.12; put("jelly", n++, j.x, j.y, 0, 1.2 * p, j.t * 0.3, 0, 1.2 / p); } done("jelly", n); }
    if (this.inst.urchin) { n = 0; for (const u of w.urchins) if (Math.abs(u.x - cx) < 30) put("urchin", n++, u.x, u.y, 0, 1, u.x); done("urchin", n); }
    if (this.inst.mine) { n = 0; let c = 0; for (const m of w.mines) { if (m.gone > 0 || Math.abs(m.x - cx) > 30) continue; const y = m.y + Math.sin(m.t) * 0.3; put("mine", n++, m.x, y, 0, 1, m.t * 0.2); const len = y - m.ay; put("chain", c++, m.x, m.ay + len / 2, 0, 0.06, 0, 0, len); } done("mine", n); done("chain", c); }
    if (this.inst.hook) { n = 0; for (const h of w.hooks) { if (h.state === 0) continue; put("hook", n, h.x, h.y - 0.4, 0, 1); put("line", n, h.x, h.y / 2, 0, 0.03, 0, 0, -h.y); put("bait", n, h.x + 0.1, h.y - 0.9, 0, 1, t * 2); n++; } done("hook", n); done("line", n); done("bait", n); }
    if (this.netMesh) { const N = w.net; this.netMesh.visible = N.x > -50; this.netMesh.position.set(N.x, N.y0, 0); this.netMesh.scale.set(1, (N.y1 - N.y0) / 14, 1); }
    if (this.inst.streak && w.currents.length) {
      n = 0;
      for (const s of this.streaks) {
        const c = w.currents[s.c]; s.t += dt * 0.25 * Math.abs(c.v) / 6;
        if (s.t > 1) { s.t = 0; s.y = c.y0 + Math.random() * (c.y1 - c.y0); s.z = (Math.random() - 0.5) * 6; }
        const x = c.v > 0 ? c.x0 + s.t * (c.x1 - c.x0) : c.x1 - s.t * (c.x1 - c.x0);
        if (Math.abs(x - cx) < 30) this.inst.streak.setMatrixAt(n++, _m.compose(_p.set(x, s.y || (c.y0 + c.y1) / 2, s.z), _q.identity(), _s.set(1.4, 0.05, 0.05)));
      }
      done("streak", n);
    }
    // far-away life
    if (this.bgFish) {
      let k = 0;
      for (const sc of this.bgSchools) {
        sc.x += sc.v * dt; if (sc.x > cx + 90) sc.x = cx - 90; else if (sc.x < cx - 90) sc.x = cx + 90;
        for (let i = 0; i < sc.n && k < 72; i++) {
          const a = i * 2.39 + sc.seed, rr = 1 + (i % 4) * 0.7;
          _e.set(0, sc.v > 0 ? 0 : Math.PI, 0); _q.setFromEuler(_e);
          _m.compose(_p.set(sc.x + Math.cos(a + t * 0.3) * rr * 1.6, sc.y + Math.sin(a * 1.3 + t * 0.4) * rr * 0.7, sc.z + Math.sin(a) * 1.5), _q, _s.set(0.9, 0.9, 0.9));
          this.bgFish.setMatrixAt(k++, _m);
        }
      }
      this.bgFish.count = k; this.bgFish.instanceMatrix.needsUpdate = true;
    }
    if (this.whale) {
      this.whaleT -= dt;
      if (this.whaleT <= 0 && !this.whale.visible) { this.whale.visible = true; this.whaleDir = Math.random() < 0.5 ? 1 : -1; this.whaleX = cx - this.whaleDir * 70; this.whale.position.set(this.whaleX, Math.min(-8, cy + 4), -58); this.whale.rotation.set(0, this.whaleDir > 0 ? 0 : Math.PI, 0); this.whale.scale.setScalar(24); }
      if (this.whale.visible) { this.whaleX += this.whaleDir * dt * 4; this.whale.position.x = this.whaleX; this.whale.position.y += Math.sin(t * 0.3) * dt * 0.3; if (Math.abs(this.whaleX - cx) > 75 && Math.sign(this.whaleX - cx) === this.whaleDir) { this.whale.visible = false; this.whaleT = 20 + Math.random() * 25; } }
    }
    // the beacon light (deep goal)
    this.beaconLight.intensity = w.def.goal === "deep" ? 14 : 0; this.beaconLight.position.set(w.beacon.x, w.beacon.y + 3, 2);
    // particles
    let pc = 0;
    for (const p of this.parts) {
      if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
      p.vx *= 0.94; p.vy = p.vy * 0.94 - 1.2 * dt; p.vz *= 0.94;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = p.s * Math.min(1, (p.life / p.max) * 2);
      _m.compose(_p.set(p.x, p.y, p.z), _q.identity(), _s.set(s, s, s));
      this.partMesh.setMatrixAt(pc, _m); this.partMesh.setColorAt(pc, p.col); pc++;
    }
    this.partMesh.count = pc; this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
    let bc = 0;
    for (const b of this.bubs) {
      if (!b.on) continue;
      b.life -= dt; if (b.life <= 0 || b.y > -0.2) { b.on = false; continue; }
      b.x += (b.vx + Math.sin(b.life * 7 + b.max) * 0.4) * dt; b.y += b.vy * dt;
      _m.compose(_p.set(b.x, b.y, b.z), _q.identity(), _s.set(b.s, b.s, b.s));
      this.bubMesh.setMatrixAt(bc++, _m);
    }
    this.bubMesh.count = bc; this.bubMesh.instanceMatrix.needsUpdate = true;
    // vents breathe bubbles
    if (Math.random() < dt * 6) for (const v of w.vents) if (Math.abs(v.x - cx) < 24) this.bubbles(v.x, v.y + 1, 1, 0.6);
    // marine snow drifts with the camera
    if (this.snow && this.snowPos) {
      const sp = this.snowPos;
      for (let i = 0; i < sp.length; i += 3) {
        sp[i + 1] -= dt * 0.25; sp[i] += Math.sin(t * 0.3 + i) * dt * 0.1;
        let dx = sp[i] - cx; if (dx > 24) sp[i] -= 48; else if (dx < -24) sp[i] += 48;
        dx = sp[i + 1] - cy; if (dx > 18) sp[i + 1] -= 36; else if (dx < -18) sp[i + 1] += 36;
        if (sp[i + 1] > -0.3) sp[i + 1] -= 30;
      }
      (this.snow.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    }
    // floating text
    for (const x of this.texts) {
      if (!x.on) continue;
      x.t += dt; x.y += dt * (x.big ? 0.7 : 1.1);
      const life = x.big ? 1.5 : 0.9;
      if (x.t > life) { x.on = false; x.s.visible = false; continue; }
      const visH = 2 * cam.dist * Math.tan((cam.fov * Math.PI) / 360);
      const h = visH * (x.big ? 0.042 : 0.028) * (x.t < 0.15 ? 0.6 + x.t * 2.6 : 1);
      x.s.position.set(x.x, x.y, 1.5); x.s.scale.set(h * (x.s.userData.aspect as number), h, 1);
      (x.s.material as THREE.SpriteMaterial).opacity = x.t > life - 0.3 ? (life - x.t) / 0.3 : 1;
    }
    void title;
    this.renderer.render(this.scene, this.camera);
  }

  /** a world point to CSS pixels (for the edge arrow) */
  project(x: number, y: number): { x: number; y: number; behind: boolean } {
    _p.set(x, y, 0).project(this.camera);
    return { x: (_p.x * 0.5 + 0.5) * this.w, y: (-_p.y * 0.5 + 0.5) * this.h, behind: _p.z > 1 };
  }

  /** a hero's portrait for the menus: the model alone, turned three-quarters, on a transparent canvas */
  static portrait(i: number, size = 220): string {
    const r = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
    // perf-ok: a one-off offscreen thumbnail at a fixed small size
    r.setPixelRatio(1); r.setSize(Math.round(size / 3), Math.round(size / 3), false);
    r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight("#ffffff", "#3a5a7a", 2.2));
    const d = new THREE.DirectionalLight("#ffffff", 1.6); d.position.set(3, 5, 6); sc.add(d);
    const H = HEROES[i];
    const geo = creatureGeo(H.body, H.look, H.col, 3);
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.rotation.set(0.12, -0.55, 0.05);
    sc.add(mesh);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 0.1, 2.6); cam.lookAt(0, 0, 0);
    r.render(sc, cam);
    const url = r.domElement.toDataURL("image/png");
    geo.dispose(); (mesh.material as THREE.Material).dispose(); r.dispose();
    return url;
  }

  dispose() {
    this.clearStage();
    this.gov.dispose();
    this.partMesh.geometry.dispose(); (this.partMesh.material as THREE.Material).dispose();
    (this.bubMesh.material as THREE.Material).dispose();
    for (const x of this.texts) (x.s.material as THREE.SpriteMaterial).dispose();
    this.texCache.forEach((t) => t.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
