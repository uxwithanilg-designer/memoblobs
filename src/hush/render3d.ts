// Hushwater — the 3D view (three.js). One flooded room per stage: walls and ceiling with its lamps, the pool floor far
// below, the stepping tiles on their pillars, columns, props, the waterslide, and the water itself — a shader that
// reflects the room's own lamps (the same grid that hangs on the ceiling), ripples where things touch it, darkens
// where the Murk swims under it and lets you see down to the floor. Everything under the surface is tinted by how
// deep it is and lit by moving caustics (one shader patch shared by every material). The Murk and the runners are
// rigs that swim, reach, run and climb; your own arms hold the glowstick (a real light, which is all you have in a
// blackout). Splashes, drips, rain, snow, steam, bubbles and fireflies; warning rings; flares; pearls and boosts.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { FrameGovernor, antialiasFor, isPhone, pixelRatioFor, type Quality } from "@/lib/perf";
import { DECK_TILE, FLOOR_TILE, WALL_TILE, bubbleTex, ceilTex, crackTex, deckTex, disposeArt, dropTex, floorTex, glowTex, lampTex, ringTex, signTex, slideTex, smokeTex, wallTex, warnTex, waterNoiseTex } from "./art";
import type { HwCam, Shot } from "./camera";
import { Rng, clamp, mix, shade } from "./core";
import { type Plat, pcx, pcz, ptop } from "./course";
import { Kit, disposeModels, handsGeo, makeMurk, makeRunner, pickupGeo, poseMurk, poseRunner, propGeo, valveWheelGeo, type MurkRig, type RunnerRig } from "./models";
import { FLOOR } from "./physics";
import type { Body, Murk, Sim } from "./sim";
import { SKINS, type Skin } from "./skins";
import { WORLDS, type World } from "./worlds";

const TONE = "#e8b896";
const V3 = new THREE.Vector3(), V3b = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), C3 = new THREE.Color();

// ==================================================================== the water
const WATER_VS = /* glsl */ `
varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const WATER_FS = /* glsl */ `
uniform float uTime; uniform float uClear; uniform float uLampK; uniform float uCeil;
uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uSky; uniform vec3 uLamp; uniform vec3 uGlint;
uniform vec4 uGrid; uniform vec3 uLampSize;
uniform vec4 uRip[10];
uniform vec4 uMurk[3];
uniform sampler2D uNoise;
varying vec3 vW;
#include <fog_pars_fragment>
float hN(vec2 q) { return texture2D(uNoise, q).r; }
vec2 gradN(vec2 q, float s) { float e = 0.015; float a = hN(q); return vec2(hN(q + vec2(e, 0.0)) - a, hN(q + vec2(0.0, e)) - a) / e * s; }
void main() {
  vec2 p = vW.xz;
  float t = uTime;
  vec2 g = gradN(p * 0.085 + vec2(t * 0.011, t * 0.007), 0.016) + gradN(p * 0.21 - vec2(t * 0.019, -t * 0.012), 0.008);
  for (int i = 0; i < 10; i++) {
    vec4 r = uRip[i];
    if (r.w <= 0.0) continue;
    vec2 dv = p - r.xy; float d = length(dv) + 1e-4;
    float x = d - r.z * 1.5;
    float env = exp(-x * x * 7.0) * r.w * exp(-r.z * 1.3);
    g += dv / d * cos(x * 13.0) * env * 0.4;
  }
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 v = normalize(cameraPosition - vW);
  bool under = cameraPosition.y < vW.y;
  if (under) n = -n;
  float ndv = max(dot(n, v), 0.0);
  float fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
  vec3 rd = reflect(-v, n);
  float lampHit = 0.0;
  if (!under && rd.y > 0.04) {
    vec2 q = vW.xz + rd.xz * ((uCeil - vW.y) / rd.y);
    if (uLampSize.z > 0.5) lampHit = smoothstep(uLampSize.x * 1.6, uLampSize.x * 0.6, length(q - uGrid.xy));
    else {
      vec2 f = (fract((q - uGrid.xy) / uGrid.zw + 0.5) - 0.5) * uGrid.zw;
      vec2 e = abs(f) - uLampSize.xy * 0.5;
      lampHit = smoothstep(0.3, 0.0, length(max(e, 0.0)));
    }
  }
  vec3 refl = mix(uSky, uLamp * 2.4, lampHit * uLampK);
  vec3 body = mix(uShallow, uDeep, clamp(0.22 + (1.0 - ndv) * 0.95, 0.0, 1.0));
  float shadow = 0.0, eye = 0.0;
  for (int i = 0; i < 3; i++) {
    vec4 m = uMurk[i];
    if (m.w <= 0.0) continue;
    float d = length(p - m.xy);
    shadow = max(shadow, smoothstep(m.w, m.w * 0.25, d) * m.z);
  }
  body *= 1.0 - shadow * 0.7;
  vec3 col = mix(body, refl, fres);
  float spec = pow(max(dot(rd, normalize(vec3(0.25, 1.0, 0.3))), 0.0), 260.0);
  col += uGlint * spec * 0.7 * uLampK;
  float alpha = mix(1.0 - uClear, 1.0, fres);
  alpha = clamp(alpha + shadow * 0.35, 0.0, 1.0);
  if (under) { col = mix(uDeep * 1.6, uShallow, 0.35 + 0.4 * fres); alpha = 0.82; }
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; kind: 0 | 1 | 2; c: THREE.Color; g: number }
interface Ring { x: number; z: number; t: number; s: number; c: THREE.Color }

export class HwRender {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.04, 160);
  private q: Quality; private gov: FrameGovernor; private basePr: number;
  private w = 1; private h = 1;
  private hemi = new THREE.HemisphereLight("#ffffff", "#334455", 1);
  private dir = new THREE.DirectionalLight("#ffffff", 0.5);
  private stickLight = new THREE.PointLight("#7affc8", 0.8, 7, 1.6);
  private slideLight = new THREE.PointLight("#ffcf3a", 1.2, 9, 1.8);
  private flareLight = new THREE.PointLight("#ff3a2a", 0, 12, 1.5);
  private root = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  /** the shader patch every material shares: the water level, the deep colour, time, caustics */
  private U = { uWater: { value: 0 }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() }, uTime: { value: 0 }, uCaust: { value: 0.6 } };
  private water!: THREE.Mesh; private waterMat!: THREE.ShaderMaterial;
  private lampMat!: THREE.MeshBasicMaterial; private haloMat!: THREE.PointsMaterial;
  private charMat: THREE.Material; private glowMat: THREE.MeshBasicMaterial;
  private dyn = new Map<number, { g: THREE.Group; p: Plat; crack?: THREE.Mesh; wheel?: THREE.Mesh }>();
  private murkRigs: { rig: MurkRig; m: Murk; phase: number; eyeS: THREE.Sprite[] }[] = [];
  private runRigs: { rig: RunnerRig; b: Body; phase: number; glow: THREE.Sprite; mark: THREE.Sprite }[] = [];
  private meRig: RunnerRig | null = null; private meGlow: THREE.Sprite | null = null;
  private hands = new THREE.Group(); private handR!: THREE.Mesh; private handL!: THREE.Mesh; private stick!: THREE.Mesh; private claws = new THREE.Group();
  private handT = 0; private skin: Skin = SKINS[0];
  private items: { m: THREE.Mesh; glow: THREE.Sprite; i: number; y: number }[] = [];
  private checks: { head: THREE.Mesh; mat: THREE.MeshBasicMaterial; id: number; glow: THREE.Sprite }[] = [];
  private valves: { wheel: THREE.Mesh; lamp: THREE.Mesh; mat: THREE.MeshBasicMaterial; id: number }[] = [];
  private gate: THREE.Group | null = null; private gateY = 0;
  private slideMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | null = null;
  private slideCurve: THREE.CatmullRomCurve3 | null = null;
  private parts: Part[] = []; private dropPts!: THREE.Points; private glowPts!: THREE.Points; private bubPts!: THREE.Points; private steamPts!: THREE.Points;
  private dropGeo!: THREE.BufferGeometry; private glowGeo!: THREE.BufferGeometry; private bubGeo!: THREE.BufferGeometry; private steamGeo!: THREE.BufferGeometry;
  private rings: Ring[] = []; private ringMesh!: THREE.InstancedMesh;
  private warns: { mesh: THREE.Mesh; plat: number; murk: number; t: number; max: number }[] = [];
  private flareSpr: THREE.Sprite | null = null;
  private ambient: { x: number; y: number; z: number; vx: number; vy: number; vz: number; ph: number }[] = [];
  private W: World = WORLDS[0];
  private sim: Sim | null = null;
  private time = 0; private dripT = 0;
  private darkK = 0; private flickT = 0;
  private fogNear = 8; private fogFar = 40;
  private fogCol = new THREE.Color(); private deepCol = new THREE.Color();
  /** the eye point the session asks for while you are playing (first person: hide your own body) */
  firstPerson = true;
  /** a hunt's echo and the runners' marks */
  echo = 0;

  constructor(host: HTMLElement, quality: Quality) {
    this.q = quality;
    this.renderer = new THREE.WebGLRenderer({ antialias: antialiasFor(quality), powerPreference: "high-performance", stencil: false });
    this.basePr = pixelRatioFor(quality);
    this.renderer.setPixelRatio(this.basePr);
    this.gov = new FrameGovernor((k) => this.applySize(k));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    host.appendChild(this.renderer.domElement);
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%", touchAction: "none" });
    if (quality !== "low") { const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.scene.add(this.root, this.hemi, this.dir, this.dir.target, this.slideLight, this.flareLight, this.camera);
    this.dir.position.set(3, 20, 6);
    this.camera.add(this.hands);
    this.hands.add(this.claws);
    this.scene.add(this.stickLight);
    this.charMat = this.wet(quality === "low" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, envMapIntensity: 0.55 }));
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    // particles: drops (splashes, rain, drips, snow), glows (fireflies, sparks), bubbles, steam
    const mkPts = (n: number, map: THREE.Texture, size: number, add: boolean, op = 1) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setDrawRange(0, 0);
      const m = new THREE.PointsMaterial({ map, size, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
      const p = new THREE.Points(g, m); p.frustumCulled = false;
      this.scene.add(p);
      return [p, g] as const;
    };
    const np = quality === "low" ? 500 : 900;
    [this.dropPts, this.dropGeo] = mkPts(np, dropTex(), 0.07, false, 0.85);
    [this.glowPts, this.glowGeo] = mkPts(260, glowTex(), 0.16, true);
    [this.bubPts, this.bubGeo] = mkPts(220, bubbleTex(), 0.08, false, 0.7);
    [this.steamPts, this.steamGeo] = mkPts(40, smokeTex(), 3.2, false, 0.22);
    this.glowPts.renderOrder = 6;
    // ripple rings on the water
    const rg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }), 48);
    this.ringMesh.count = 0; this.ringMesh.frustumCulled = false; this.ringMesh.renderOrder = 6;
    this.ringMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3), 3);
    this.scene.add(this.ringMesh);
  }
  private applySize(k: number) { this.renderer.setPixelRatio(this.basePr * k); this.renderer.setSize(this.w, this.h, false); }
  resize(w: number, h: number) {
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
    this.applySize(this.gov.scale);
  }
  get aspect() { return this.w / this.h; }

  /** the patch: tint and caustics under the water, a darker wet line just above it */
  private wet<T extends THREE.Material>(m: T): T {
    const U = this.U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHw;")
        .replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 hwP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nhwP = instanceMatrix * hwP;\n#endif\nvHw = (modelMatrix * hwP).xyz; }");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHw; uniform float uWater; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uTime; uniform float uCaust;")
        .replace("#include <tonemapping_fragment>", `{
  float hwD = uWater - vHw.y;
  if (hwD > 0.0) {
    float k = clamp(0.3 + hwD * 0.33, 0.0, 0.9);
    vec2 cp = vHw.xz * 1.25;
    float c1 = sin(cp.x * 2.1 + uTime * 1.3 + sin(cp.y * 1.7 - uTime * 0.9) * 1.6);
    float c2 = sin(cp.y * 2.3 - uTime * 1.1 + sin(cp.x * 1.9 + uTime * 0.7) * 1.4);
    float ca = pow(max(0.0, c1 * c2), 2.0) * uCaust * (1.0 - k * 0.8);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uDeep, k) + uShallow * ca * 0.45;
  } else if (hwD > -0.14) {
    gl_FragColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.14, -hwD));
  }
}
#include <tonemapping_fragment>`);
    };
    m.customProgramCacheKey = () => "hw-wet";
    return m;
  }
  private std(map: THREE.Texture | null, o: { color?: string; rough?: number; metal?: number; transparent?: boolean; opacity?: number; side?: THREE.Side; emissive?: string; ei?: number } = {}) {
    const m = this.q === "low"
      ? new THREE.MeshLambertMaterial({ map, color: o.color ?? "#ffffff", transparent: o.transparent ?? false, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, emissive: o.emissive ?? "#000000", emissiveIntensity: o.ei ?? 1 })
      : new THREE.MeshStandardMaterial({ map, color: o.color ?? "#ffffff", roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, transparent: o.transparent ?? false, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, envMapIntensity: 0.6, emissive: o.emissive ?? "#000000", emissiveIntensity: o.ei ?? 1 });
    this.disposables.push(m);
    return this.wet(m);
  }

  // ================================================================== building a stage
  load(sim: Sim, skin: Skin) {
    this.clear();
    this.sim = sim; this.skin = skin;
    const c = sim.c, d = sim.def, W = WORLDS[d.w], W2 = WORLDS[d.w2];
    this.W = W;
    const R = c.room, rw = R.x1 - R.x0, rd = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
    // the air
    this.fogCol.set(d.remix ? mix(W.fog, W2.fog, 0.35) : W.fog);
    this.fogNear = W.fogNear * d.fog; this.fogFar = W.fogFar * d.fog;
    this.scene.fog = new THREE.Fog(this.fogCol.clone(), this.fogNear, this.fogFar);
    this.scene.background = this.fogCol.clone();
    this.hemi.color.set(W.hemi[0]); this.hemi.groundColor.set(W.hemi[1]); this.hemi.intensity = W.light * 0.95;
    this.dir.color.set(W.lampCol); this.dir.intensity = W.light * 0.45;
    this.U.uDeep.value.set(d.remix ? mix(W.water[1], W2.water[1], 0.4) : W.water[1]);
    this.U.uShallow.value.set(W.water[0]);
    this.U.uCaust.value = W.dim ? 0.45 : 0.7;
    this.deepCol.set(W.water[1]);
    // walls, floor and ceiling
    const wallT = wallTex(W.wall, W.wallCol[0], W.wallCol[1], W.trim).clone(); wallT.needsUpdate = true; this.disposables.push(wallT);
    const H = R.ceil - FLOOR;
    const wallMat = this.std(wallT, { rough: W.wall === "glass" || W.wall === "tiles" || W.wall === "subway" || W.wall === "marble" ? 0.3 : 0.85 });
    const addWall = (len: number, x: number, z: number, ry: number) => {
      const g = new THREE.PlaneGeometry(len, H);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / WALL_TILE, uv.getY(i) * H / WALL_TILE);
      const m = new THREE.Mesh(g, wallMat); m.position.set(x, FLOOR + H / 2, z); m.rotation.y = ry;
      this.root.add(m); this.disposables.push(g);
    };
    addWall(rw, cx, R.z0, 0); addWall(rw, cx, R.z1, Math.PI); addWall(rd, R.x0, cz, Math.PI / 2); addWall(rd, R.x1, cz, -Math.PI / 2);
    // the coping at the water line round the room
    {
      const k = new Kit(), tc = W.trim;
      k.box(rw, 0.14, 0.12, cx, 0.12, R.z0 + 0.06, tc); k.box(rw, 0.14, 0.12, cx, 0.12, R.z1 - 0.06, tc);
      k.box(0.12, 0.14, rd, R.x0 + 0.06, 0.12, cz, tc); k.box(0.12, 0.14, rd, R.x1 - 0.06, 0.12, cz, tc);
      k.box(rw, 0.1, 0.1, cx, R.ceil - 0.05, R.z0 + 0.05, shade(tc, -0.2)); k.box(rw, 0.1, 0.1, cx, R.ceil - 0.05, R.z1 - 0.05, shade(tc, -0.2));
      this.addVC(k);
    }
    const floorT = floorTex(W.floor, W.floorCol[0], W.floorCol[1]).clone(); floorT.needsUpdate = true; floorT.repeat.set(rw / FLOOR_TILE, rd / FLOOR_TILE); this.disposables.push(floorT);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd).rotateX(-Math.PI / 2), this.std(floorT, { rough: 0.5 }));
    floor.position.set(cx, FLOOR, cz); this.root.add(floor); this.disposables.push(floor.geometry);
    const ceilT = ceilTex(W.ceilCol).clone(); ceilT.needsUpdate = true; ceilT.repeat.set(rw / 2, rd / 2); this.disposables.push(ceilT);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd).rotateX(Math.PI / 2), this.std(ceilT, { rough: 0.95 }));
    ceil.position.set(cx, R.ceil, cz); this.root.add(ceil); this.disposables.push(ceil.geometry);
    // lamps on the ceiling, in the grid the water reflects
    this.lampMat = new THREE.MeshBasicMaterial({ map: lampTex(W.lamp === "strip" ? "strip" : W.lamp === "square" || W.lamp === "skylight" ? "square" : "round"), color: W.lampCol, fog: false });
    this.disposables.push(this.lampMat);
    const L = c.lamps, lk = new Kit(), halos: number[] = [];
    const lampAt: [number, number][] = [];
    if (L.single) lampAt.push([cx, cz]);
    else for (let x = L.x0; x < R.x1 - 0.5; x += L.sx) for (let z = L.z0; z < R.z1 - 0.5; z += L.sz) if (x > R.x0 + 0.5) lampAt.push([x, z]);
    const lampGeo = new THREE.BufferGeometry();
    {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      const lx = L.single ? 3.2 : L.lx, lz = L.single ? 3.2 : L.lz;
      for (const [x, z] of lampAt) {
        const b = pos.length / 3, y = R.ceil - 0.03;
        pos.push(x - lx / 2, y, z - lz / 2, x + lx / 2, y, z - lz / 2, x + lx / 2, y, z + lz / 2, x - lx / 2, y, z + lz / 2);
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
        halos.push(x, y - 0.25, z);
      }
      lampGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); lampGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); lampGeo.setIndex(idx);
      this.root.add(new THREE.Mesh(lampGeo, this.lampMat)); this.disposables.push(lampGeo);
      void lk;
    }
    {
      const hg = new THREE.BufferGeometry();
      hg.setAttribute("position", new THREE.Float32BufferAttribute(halos, 3));
      const cols: number[] = []; C3.set(W.lampCol); for (let i = 0; i < halos.length / 3; i++) cols.push(C3.r * 0.55, C3.g * 0.55, C3.b * 0.55);
      hg.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      this.haloMat = new THREE.PointsMaterial({ map: glowTex(), size: L.single ? 9 : W.lamp === "strip" ? 2.6 : 3.4, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
      const hp = new THREE.Points(hg, this.haloMat); hp.frustumCulled = false; hp.renderOrder = 7;
      this.root.add(hp); this.disposables.push(hg, this.haloMat);
    }
    // the water
    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uClear: { value: W.clear }, uLampK: { value: 1 }, uCeil: { value: R.ceil },
        uShallow: { value: new THREE.Color(W.water[0]) }, uDeep: { value: new THREE.Color(d.remix ? mix(W.water[1], W2.water[1], 0.4) : W.water[1]) },
        uSky: { value: new THREE.Color(mix(W.ceilCol, W.fog, 0.6)) }, uLamp: { value: new THREE.Color(W.lampCol) }, uGlint: { value: new THREE.Color(W.glint) },
        uGrid: { value: new THREE.Vector4(L.single ? cx : L.x0, L.single ? cz : L.z0, L.sx, L.sz) }, uLampSize: { value: new THREE.Vector3(L.single ? 3.2 : L.lx, L.single ? 3.2 : L.lz, L.single ? 1 : 0) },
        uRip: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)) },
        uMurk: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0)) },
        uNoise: { value: waterNoiseTex() },
      }]),
    });
    this.disposables.push(this.waterMat);
    const wg = new THREE.PlaneGeometry(rw, rd, 1, 1).rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, this.waterMat);
    this.water.position.set(cx, 0, cz); this.water.renderOrder = 5;
    this.root.add(this.water); this.disposables.push(wg);
    // the stepping places
    this.buildPlats(sim);
    // columns
    if (c.columns.length) {
      const k = new Kit();
      for (const col of c.columns) {
        if (col.kind === "column") {
          const cc = mix(W.wallCol[0], W.wallCol[1], 0.5);
          k.cyl(col.r, col.r, R.ceil - FLOOR, col.x, (R.ceil + FLOOR) / 2, col.z, cc, 16);
          k.cyl(col.r * 1.25, col.r * 1.3, 0.3, col.x, R.ceil - 0.15, col.z, W.trim, 16);
          k.cyl(col.r * 1.12, col.r * 1.12, 0.12, col.x, 0.1, col.z, W.trim, 16);
        } else if (col.kind === "pile") {
          k.cyl(col.r, col.r * 1.05, col.top - FLOOR, col.x, (col.top + FLOOR) / 2, col.z, "#5a4a3a", 10);
          k.cyl(col.r * 1.05, col.r * 1.05, 0.08, col.x, col.top, col.z, "#3a2e22", 10);
        } else {
          const rr = new Rng(Math.round(col.x * 100 + col.z));
          for (let i = 0; i < 4; i++) k.ball(col.r * rr.range(0.7, 1.05), col.x + rr.range(-0.2, 0.2), FLOOR + (col.top - FLOOR) * (i / 4) + 0.6, col.z + rr.range(-0.2, 0.2), mix(W.wallCol[0], W.wallCol[1], rr.range(0, 1)), 1, 1.6, 1, 8);
          k.cone(col.r * 0.7, 0.9, col.x, col.top - 0.2, col.z, mix(W.wallCol[0], "#ffffff", 0.1), 7);
        }
      }
      this.addVC(k);
    }
    // props
    {
      const k = new Kit();
      for (const p of c.props) {
        if (p.kind === "slide" || p.kind === "gate" || p.kind === "lamp") continue;
        if (p.kind === "column") continue;
        const g = propGeo(p.kind, W, p.seed);
        const y = p.kind === "buoy" || p.kind === "lily" || p.kind === "floe" ? 0 : p.kind === "kelp" || p.kind === "coral" ? FLOOR : p.kind === "shelf" || p.kind === "tank" ? 0.3 : p.kind === "pipe" ? 0 : p.kind === "car" ? -0.5 : p.y;
        const off = p.kind === "shelf" || p.kind === "car" || p.kind === "tank" || p.kind === "pipe" ? (p.kind === "car" ? 1.5 : p.kind === "shelf" ? 0.3 : 0.25) : 0;
        const ox = p.kind === "pipe" || p.kind === "shelf" || p.kind === "car" || p.kind === "tank" ? (p.x < cx ? off : -off) : 0;
        if (p.kind === "pipe") { k.parts.push(g.clone().applyMatrix4(M4.compose(V3.set(p.x + ox, y + 1, p.z), Q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V3b.set(1, 1, 1)))); continue; }
        k.put(g, p.x + ox, y, p.z, p.ry, p.s);
        if (p.kind === "lantern") this.addGlow(p.x, p.y - 0.05, p.z, W.lampCol, 1.6, 0.8);
        if (p.kind === "sign" && p.y > 0) { /* on the deck: a plate on a stand */ }
      }
      // signs on the walls: plain words for a pool
      const sr = new Rng(d.seed);
      for (let i = 0; i < 3; i++) {
        const txt = sr.pick(["DEEP", "NO DIVING", "2.4 M", "SHALLOW", "← →", "LANE 4", "CAUTION"]);
        const side = i % 2 ? -1 : 1, z = R.z0 + 6 + sr.range(0, rd - 10);
        const sm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: signTex(txt, shade(W.trim, -0.35), "#f4f0e8"), color: W.dim ? "#9a9a9a" : "#ffffff" }));
        sm.position.set(side < 0 ? R.x0 + 0.02 : R.x1 - 0.02, 2.3, z); sm.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        this.root.add(sm); this.disposables.push(sm.geometry, sm.material as THREE.Material);
      }
      if (!k.empty) this.addVC(k);
    }
    // the waterslide on the far deck
    this.buildSlide(sim);
    // pickups, checkpoints, valves
    for (let i = 0; i < c.items.length; i++) {
      const it = c.items[i];
      const g = pickupGeo(it.kind); this.disposables.push(g);
      const mat = it.kind === "pearl" ? this.std(null, { color: "#fff4ea", rough: 0.18, metal: 0.2, emissive: "#ffe8d8", ei: 0.25 }) : new THREE.MeshBasicMaterial({ vertexColors: true });
      if (it.kind !== "pearl") { (mat as THREE.MeshBasicMaterial).vertexColors = true; this.disposables.push(mat); }
      const m = new THREE.Mesh(g, mat); m.position.set(it.x, it.y, it.z);
      const glow = this.addGlow(it.x, it.y, it.z, it.kind === "pearl" ? "#ffe8d8" : it.kind === "flare" ? "#ff5a3a" : it.kind === "glow" ? "#5ae8ff" : "#ffcf3a", it.kind === "pearl" ? 0.7 : 0.9, 0.7);
      this.root.add(m);
      this.items.push({ m, glow, i, y: it.y });
    }
    for (const id of c.checks) {
      const p = c.plats[id];
      const hm = new THREE.MeshBasicMaterial({ color: "#5a5a5a" }); this.disposables.push(hm);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 9), hm); this.disposables.push(head.geometry);
      const px = p.x1 - 0.3, pz = p.z1 - 0.3;
      head.position.set(px, p.top + 1.75, pz);
      const post = new THREE.Mesh(propGeo("checkPost", W, 0), this.charMat); post.position.set(px, p.top, pz);
      this.root.add(head, post);
      this.checks.push({ head, mat: hm, id, glow: this.addGlow(px, p.top + 1.75, pz, W.accent, 1.4, 0) });
    }
    for (const id of c.valves) {
      const p = c.plats[id];
      const base = new THREE.Mesh(propGeo("valveBase", W, 0), this.charMat); base.position.set(pcx(p), p.top, pcz(p) + 0.45);
      const wg2 = valveWheelGeo(); this.disposables.push(wg2);
      const wheel = new THREE.Mesh(wg2, this.charMat); wheel.position.set(pcx(p), p.top + 1.0, pcz(p) + 0.45);
      const lm = new THREE.MeshBasicMaterial({ color: "#ff3a2a" }); this.disposables.push(lm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), lm); lamp.position.set(pcx(p), p.top + 1.42, pcz(p) + 0.45); this.disposables.push(lamp.geometry);
      this.root.add(base, wheel, lamp);
      this.valves.push({ wheel, lamp, mat: lm, id });
    }
    // the Murk(s)
    for (const m of sim.murks) {
      const rig = makeMurk(m.big ? shade(W.murk, 0.05) : W.murk, W.eyes, mix(W.eyes, W.accent, 0.5), m.big, this.charMat, this.glowMat);
      this.root.add(rig.root);
      const eyeS: THREE.Sprite[] = [];
      for (let k = 0; k < 2; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: W.eyes, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        s.renderOrder = 4; this.root.add(s); eyeS.push(s); this.disposables.push(s.material);
      }
      this.murkRigs.push({ rig, m, phase: Math.random() * 6, eyeS });
      if (sim.hunt && m.id === 0) rig.root.visible = false;
    }
    // runners (a Hunt) or you (seen in the cinematics and on the title screen)
    if (sim.hunt) {
      const pick = new Rng(d.seed);
      for (const b of sim.bodies) {
        const sk = SKINS[(pick.int(1, SKINS.length - 1) + b.id) % SKINS.length];
        const rig = makeRunner(sk, this.charMat, this.glowMat, pick.pick([TONE, "#c89070", "#8a5a3a", "#f0c8a8"]));
        this.root.add(rig.root);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: sk.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        glow.scale.setScalar(0.9); this.root.add(glow); this.disposables.push(glow.material);
        const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex(), color: "#ff4a3a", transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
        mark.renderOrder = 20; mark.visible = false; this.root.add(mark); this.disposables.push(mark.material);
        this.runRigs.push({ rig, b, phase: 0, glow, mark });
      }
    } else {
      this.meRig = makeRunner(skin, this.charMat, this.glowMat, TONE);
      this.root.add(this.meRig.root);
      this.meGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: skin.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      this.meGlow.scale.setScalar(0.8); this.root.add(this.meGlow); this.disposables.push(this.meGlow.material);
    }
    this.buildHands(skin, sim.hunt);
    this.stickLight.color.set(sim.hunt ? W.eyes : skin.glow);
    this.slideLight.color.set(W.accent);
    // the air: steam, snow, fireflies, dust
    this.ambient = [];
    const ar = new Rng(d.seed + 5);
    const nA = W.air === "steam" ? 26 : W.air === "rain" ? 0 : W.name === "Night Lagoon" || W.name === "Greenhouse Lagoon" || W.name === "Coral Grotto" ? 40 : 30;
    for (let i = 0; i < nA; i++) this.ambient.push({ x: ar.range(R.x0, R.x1), y: ar.range(0.5, R.ceil - 0.5), z: ar.range(R.z0, R.z1), vx: ar.range(-0.1, 0.1), vy: ar.range(-0.05, 0.08), vz: ar.range(-0.1, 0.1), ph: ar.range(0, 6.28) });
    this.time = 0; this.darkK = 0;
  }
  private addVC(k: Kit) {
    const g = k.build(); this.disposables.push(g);
    const m = new THREE.Mesh(g, this.charMat); this.root.add(m);
    return m;
  }
  private addGlow(x: number, y: number, z: number, col: string, size: number, op: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
    s.position.set(x, y, z); s.scale.setScalar(size); s.renderOrder = 6;
    this.root.add(s); this.disposables.push(s.material);
    return s;
  }

  /** a box from y0 to y1 with world-scale UVs: the top in one geometry, the sides in another */
  private boxUV(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, top: number[][], side: number[][], skipTop = false) {
    // top
    if (!skipTop) { const [pos, uv, nrm] = top; const t = DECK_TILE; pos.push(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z0, x1, y1, z1, x0, y1, z1); for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]]) { uv.push(x / t, z / t); nrm.push(0, 1, 0); } }
    const [sp, su, sn] = side, t = DECK_TILE;
    const quad = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
      const L = Math.hypot(bx - ax, bz - az);
      sp.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
      su.push(0, y0 / t, L / t, y0 / t, L / t, y1 / t, 0, y0 / t, L / t, y1 / t, 0, y1 / t);
      for (let i = 0; i < 6; i++) sn.push(nx, 0, nz);
    };
    quad(x0, z1, x1, z1, 0, 1); quad(x1, z0, x0, z0, 0, -1); quad(x1, z1, x1, z0, 1, 0); quad(x0, z0, x0, z1, -1, 0);
  }
  private geoOf(arr: number[][]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(arr[0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(arr[1], 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(arr[2], 3));
    g.computeBoundingSphere(); this.disposables.push(g);
    return g;
  }
  private buildPlats(sim: Sim) {
    const c = sim.c, W = this.W;
    const topT = deckTex(W.deck, W.deckCol[0], W.deckCol[1]), sideT = deckTex(W.deck, shade(W.side, 0.05), shade(W.side, -0.08), true);
    const wet = W.deck === "tiles" || W.deck === "marble" || W.deck === "ice" || W.deck === "metal";
    const topMat = this.std(topT, { rough: wet ? 0.22 : 0.6, metal: W.deck === "metal" ? 0.4 : 0 });
    const sideMat = this.std(sideT, { rough: 0.5 });
    const deckWallT = wallTex(W.wall, W.wallCol[0], W.wallCol[1], W.trim);
    const deckSideMat = this.std(deckWallT, { rough: 0.6 });
    const sinkMat = this.std(topT, { color: "#8ab894", rough: 0.3 });
    const glassMat = this.std(crackTex(), { color: "#cfeeff", rough: 0.08, transparent: true, opacity: 0.62, metal: 0.1 });
    const statTop: number[][] = [[], [], []], statSide: number[][] = [[], [], []], deckSide: number[][] = [[], [], []];
    const trims = new Kit(), vc = new Kit();
    const trimCol = (p: Plat) => (p.kind === "check" ? W.accent : p.kind === "sink" ? "#5a8a5a" : p.kind === "move" ? W.accent : p.kind === "valve" ? "#d83a2a" : W.trim);
    const addTrim = (k: Kit, p: Plat, x0: number, x1: number, z0: number, z1: number, y: number) => {
      const col = trimCol(p), t = 0.07, h = 0.07;
      k.box(x1 - x0 + t, h, t, (x0 + x1) / 2, y - h / 2 + 0.005, z0, col); k.box(x1 - x0 + t, h, t, (x0 + x1) / 2, y - h / 2 + 0.005, z1, col);
      k.box(t, h, z1 - z0, x0, y - h / 2 + 0.005, (z0 + z1) / 2, col); k.box(t, h, z1 - z0, x1, y - h / 2 + 0.005, (z0 + z1) / 2, col);
    };
    for (const p of c.plats) {
      const dynamic = !!p.mv || p.kind === "drift" || p.kind === "float" || p.kind === "sink" || p.kind === "crumble";
      if (!dynamic) {
        if (p.kind === "beam") { this.beamGeo(vc, p, 0, 0); continue; }
        if (p.kind === "board") { this.boardGeo(vc, p); continue; }
        const bot = FLOOR;
        if (p.kind === "deck" || p.kind === "exit") this.boxUV(p.x0, p.x1, bot, p.top, p.z0, p.z1, statTop, deckSide);
        else this.boxUV(p.x0, p.x1, bot, p.top, p.z0, p.z1, statTop, statSide);
        addTrim(trims, p, p.x0, p.x1, p.z0, p.z1, p.top);
        continue;
      }
      // the ones that move live in their own group, built round the rest place (the group moves by the offset)
      const g = new THREE.Group();
      const entry: { g: THREE.Group; p: Plat; crack?: THREE.Mesh } = { g, p };
      if (p.kind === "float" || p.kind === "drift") {
        const k = new Kit();
        this.floatGeo(k, p);
        g.add(new THREE.Mesh(k.build(), this.charMat));
      } else {
        const tp: number[][] = [[], [], []], sd: number[][] = [[], [], []];
        this.boxUV(p.x0, p.x1, FLOOR, p.top, p.z0, p.z1, tp, sd);
        const tm = p.kind === "sink" ? sinkMat : p.kind === "crumble" ? glassMat : topMat;
        g.add(new THREE.Mesh(this.geoOf(tp), tm));
        g.add(new THREE.Mesh(this.geoOf(sd), p.kind === "crumble" ? glassMat : sideMat));
        const tk = new Kit(); addTrim(tk, p, p.x0, p.x1, p.z0, p.z1, p.top);
        if (p.mv) { const ax = p.mv.ax === 0; for (const s of [-1, 1]) tk.box(ax ? 0.08 : p.x1 - p.x0, 0.06, ax ? p.z1 - p.z0 : 0.08, ax ? (s < 0 ? p.x0 : p.x1) : pcx(p), p.top - 0.25, ax ? pcz(p) : (s < 0 ? p.z0 : p.z1), W.accent); }
        const tmesh = new THREE.Mesh(tk.build(), this.charMat); this.disposables.push(tmesh.geometry); g.add(tmesh);
      }
      this.root.add(g);
      this.dyn.set(p.id, entry);
    }
    if (statTop[0].length) this.root.add(new THREE.Mesh(this.geoOf(statTop), topMat));
    if (statSide[0].length) this.root.add(new THREE.Mesh(this.geoOf(statSide), sideMat));
    if (deckSide[0].length) this.root.add(new THREE.Mesh(this.geoOf(deckSide), deckSideMat));
    if (!trims.empty) this.addVC(trims);
    if (!vc.empty) this.addVC(vc);
  }
  /** a float line (lane rope), a pipe or a plank: whatever this world walks across on */
  private beamGeo(k: Kit, p: Plat, ox: number, oz: number) {
    const W = this.W, alongX = p.x1 - p.x0 > p.z1 - p.z0, len = alongX ? p.x1 - p.x0 : p.z1 - p.z0;
    const cx = pcx(p) - p.ox + ox, cz = pcz(p) - p.oz + oz, y = p.top;
    const ry = alongX ? Math.PI / 2 : 0;
    if (W.wall === "tiles" || W.wall === "mosaic" || W.wall === "subway") {
      const n = Math.round(len / 0.2);
      for (let i = 0; i < n; i++) { const t = -len / 2 + (i + 0.5) * (len / n); k.cyl(0.13, 0.13, 0.17, cx + (alongX ? t : 0), y - 0.13, cz + (alongX ? 0 : t), i % 4 < 2 ? W.accent : "#f4f4f0", 10, Math.PI / 2, 0, ry); }
    } else if (W.wall === "brick" || W.wall === "concrete" || W.wall === "shops") {
      k.cyl(0.18, 0.18, len, cx, y - 0.18, cz, shade(W.trim, 0.1), 12, Math.PI / 2, 0, ry);
      for (const s of [-1, 1]) k.cyl(0.21, 0.21, 0.1, cx + (alongX ? s * len * 0.45 : 0), y - 0.18, cz + (alongX ? 0 : s * len * 0.45), shade(W.trim, -0.2), 12, Math.PI / 2, 0, ry);
    } else {
      k.box(alongX ? len : 0.42, 0.1, alongX ? 0.42 : len, cx, y - 0.05, cz, W.deck === "wood" ? W.deckCol[0] : shade(W.side, 0.2));
      for (let i = 0; i < 2; i++) k.cyl(0.09, 0.09, 0.4, cx + (alongX ? (i ? 1 : -1) * len * 0.42 : 0), y - 0.3, cz + (alongX ? 0 : (i ? 1 : -1) * len * 0.42), "#3a3a30", 8);
    }
  }
  private boardGeo(k: Kit, p: Plat) {
    const W = this.W, alongZ = p.z1 - p.z0 > p.x1 - p.x0;
    const cx = pcx(p), cz = pcz(p), len = alongZ ? p.z1 - p.z0 : p.x1 - p.x0;
    k.rbox(alongZ ? 0.7 : len, 0.08, alongZ ? len : 0.7, 0.03, cx, p.top - 0.04, cz, "#f4f2ec");
    k.box(alongZ ? 0.68 : len - 0.1, 0.01, alongZ ? len - 0.1 : 0.68, cx, p.top + 0.001, cz, W.accent);
    // the stand under its back end, down into the water
    const bx = alongZ ? cx : p.x0 + 0.35, bz = alongZ ? p.z0 + 0.35 : cz;
    k.box(0.6, p.top - FLOOR - 0.08, 0.6, bx, (p.top + FLOOR) / 2 - 0.04, bz, shade(W.side, -0.1));
    for (const s of [-1, 1]) k.cyl(0.025, 0.025, 1.0, bx + (alongZ ? s * 0.38 : 0), p.top + 0.45, bz + (alongZ ? 0 : s * 0.38), "#d8dcdc", 8);
  }
  private floatGeo(k: Kit, p: Plat) {
    const W = this.W, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, w = p.x1 - p.x0, d = p.z1 - p.z0, y = p.top;
    if (W.name === "Frozen Pool") { k.cyl(w * 0.58, w * 0.62, 0.3, cx, y - 0.15, cz, "#eaf6fc", 7); k.cyl(w * 0.5, w * 0.5, 0.02, cx, y + 0.005, cz, "#ffffff", 7); }
    else if (W.name === "Greenhouse Lagoon" || W.name === "Night Lagoon") { k.cyl(w * 0.6, w * 0.6, 0.06, cx, y - 0.03, cz, "#4a8a3a", 18); k.cyl(w * 0.45, w * 0.45, 0.02, cx, y + 0.005, cz, "#5a9a4a", 18); k.ball(0.12, cx + w * 0.25, y + 0.08, cz + d * 0.2, "#ffd0e8", 1, 0.7, 1, 8); }
    else if (W.deck === "wood") { for (let i = 0; i < 5; i++) k.box(w, 0.12, d / 5 - 0.03, cx, y - 0.06, p.z0 + (i + 0.5) * (d / 5), i % 2 ? W.deckCol[0] : W.deckCol[1]); for (const s of [-1, 1]) k.cyl(0.14, 0.14, d, cx + s * w * 0.35, y - 0.2, cz, "#3a3a30", 10, Math.PI / 2); }
    else { k.rbox(w, 0.22, d, 0.08, cx, y - 0.11, cz, W.accent); k.box(w * 0.92, 0.012, d * 0.3, cx, y + 0.001, cz, "#ffffff"); }
  }
  private buildSlide(sim: Sim) {
    const c = sim.c, W = this.W, s = c.slide, R = c.room;
    const mouth = new THREE.Mesh(propGeo("slideMouth", W, 0), this.charMat); mouth.position.set(s.x, s.y, s.z); this.root.add(mouth);
    const pts = [
      new THREE.Vector3(s.x, s.y + 0.55, s.z - 0.55), new THREE.Vector3(s.x, s.y + 0.5, s.z + 0.4), new THREE.Vector3(s.x + 0.9, s.y + 0.1, Math.min(s.z + 1.5, R.z1 - 0.9)),
      new THREE.Vector3(s.x + 0.4, s.y - 0.7, R.z1 - 0.6), new THREE.Vector3(s.x - 0.4, -0.9, R.z1 + 0.4), new THREE.Vector3(s.x - 0.6, -1.4, R.z1 + 3),
    ];
    this.slideCurve = new THREE.CatmullRomCurve3(pts);
    const tg = new THREE.TubeGeometry(this.slideCurve, 48, 0.72, 14, false);
    // keep the top of the tube open near the mouth: a half-pipe you can see into
    const t = slideTex(W.accent, mix(W.accent, "#ffffff", 0.55)).clone(); t.needsUpdate = true; t.repeat.set(1, 6); this.disposables.push(t, tg);
    this.slideMat = this.std(t, { rough: 0.2, side: THREE.DoubleSide }) as THREE.MeshStandardMaterial;
    this.root.add(new THREE.Mesh(tg, this.slideMat));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.08, 8, 24), this.std(null, { color: mix(W.accent, "#ffffff", 0.3), rough: 0.3 }));
    ring.position.copy(pts[0]); ring.lookAt(pts[1]); this.root.add(ring); this.disposables.push(ring.geometry);
    this.slideLight.position.set(s.x, s.y + 1.6, s.z - 0.4);
    // the gate (Valve stages): bars across the mouth until the valves are turned
    if (c.valves.length) {
      const g = new THREE.Group(), k = new Kit();
      for (let i = 0; i < 6; i++) k.cyl(0.035, 0.035, 1.7, -0.6 + i * 0.24, 0.85, 0, "#9aa0a4", 8);
      k.box(1.6, 0.08, 0.08, 0, 1.55, 0, "#d83a2a"); k.box(1.6, 0.08, 0.08, 0, 0.3, 0, "#d83a2a");
      g.add(new THREE.Mesh(k.build(), this.charMat)); g.position.set(s.x, s.y, s.z - 0.95);
      this.root.add(g); this.gate = g; this.gateY = 0;
    }
  }
  /** a point and direction on the slide (the ride down it after you clear a stage) */
  slideAt(t: number): { pos: THREE.Vector3; look: THREE.Vector3 } | null {
    if (!this.slideCurve) return null;
    const k = clamp(t, 0, 1);
    const pos = this.slideCurve.getPointAt(k).add(V3.set(0, 0.25, 0));
    const look = this.slideCurve.getPointAt(Math.min(1, k + 0.06)).add(V3b.set(0, 0.15, 0));
    return { pos: pos.clone(), look: look.clone() };
  }
  private buildHands(skin: Skin, hunt: boolean) {
    for (const ch of [...this.hands.children]) if (ch !== this.claws) { this.hands.remove(ch); const m = ch as THREE.Mesh; m.geometry?.dispose(); }
    for (const ch of [...this.claws.children]) { this.claws.remove(ch); (ch as THREE.Mesh).geometry?.dispose(); }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }); this.disposables.push(mat);
    if (hunt) {
      // your claws (the Murk's), for the lunge
      const W = this.W;
      for (const sx of [-1, 1]) {
        const k = new Kit();
        k.cyl(0.05, 0.07, 0.6, 0, 0, 0.2, W.murk, 8, Math.PI / 2);
        for (let f = 0; f < 3; f++) { const a = (f - 1) * 0.3; k.cyl(0.015, 0.025, 0.3, Math.sin(a) * 0.1, 0, -0.2, "#d8d4c4", 6, Math.PI / 2 + 0.2, 0, a); k.cone(0.017, 0.09, Math.sin(a) * 0.16, -0.05, -0.37, "#f0ece0", 5, Math.PI / 2 + 0.8, 0, a); }
        const m = new THREE.Mesh(k.build(), mat); m.position.set(sx * 0.3, -0.35, -0.5); m.rotation.z = sx * 0.2;
        this.claws.add(m);
      }
      this.claws.visible = false;
      this.handR = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.handL = this.handR; this.stick = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      return;
    }
    const g = handsGeo(skin, TONE);
    this.handR = new THREE.Mesh(g.right, mat); this.handL = new THREE.Mesh(g.left, mat);
    this.handR.scale.setScalar(0.85); this.handL.scale.setScalar(0.85);
    this.stick = new THREE.Mesh(g.stick, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.disposables.push(this.stick.material as THREE.Material);
    this.handL.add(this.stick); this.stick.position.set(0, 0.06, -0.1); this.stick.rotation.x = -0.25;
    for (const m of [this.handR, this.handL]) { m.renderOrder = 30; (m.material as THREE.Material).depthTest = true; }
    this.hands.add(this.handR, this.handL);
  }
  setSkin(skin: Skin) {
    this.skin = skin;
    if (!this.sim || this.sim.hunt) return;
    this.buildHands(skin, false);
    this.stickLight.color.set(skin.glow);
    if (this.meRig) { this.root.remove(this.meRig.root); }
    this.meRig = makeRunner(skin, this.charMat, this.glowMat, TONE);
    this.root.add(this.meRig.root);
    if (this.meGlow) (this.meGlow.material as THREE.SpriteMaterial).color.set(skin.glow);
  }

  clear() {
    // every geometry built for this stage (rigs, kits, pickups) lives under root
    this.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) g.dispose(); });
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.scene.remove(this.root);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.dyn.clear(); this.murkRigs = []; this.runRigs = []; this.meRig = null; this.meGlow = null;
    this.items = []; this.checks = []; this.valves = []; this.gate = null; this.slideMat = null; this.slideCurve = null;
    this.parts = []; this.rings = []; this.warns = []; this.flareSpr = null;
    disposeModels();
  }

  // ================================================================== effects the session asks for
  splash(x: number, z: number, big: boolean, y?: number) {
    const W = this.W, wy = y ?? (this.sim?.water ?? 0);
    const n = big ? 34 : 14;
    C3.set(mix(W.water[0], "#ffffff", 0.6));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, sp = (big ? 1.6 : 1) * (0.6 + Math.random() * 1.6);
      this.part(x + Math.cos(a) * 0.2, wy + 0.05, z + Math.sin(a) * 0.2, Math.cos(a) * sp, (big ? 3.4 : 2.2) * (0.5 + Math.random()), Math.sin(a) * sp, 0.7 + Math.random() * 0.5, 0, C3, 1);
    }
    this.ring(x, z, big ? 1.6 : 1); if (big) this.ring(x, z, 1.1, 0.35);
  }
  ring(x: number, z: number, s = 1, delay = 0) {
    const C = new THREE.Color(mix(this.W.glint, this.W.water[0], 0.3));
    this.rings.push({ x, z, t: -delay, s, c: C });
    if (this.rings.length > 40) this.rings.shift();
  }
  bubbles(x: number, z: number, n = 8, spread = 0.5) {
    const wy = this.sim?.water ?? 0;
    for (let i = 0; i < n; i++) this.part(x + (Math.random() - 0.5) * spread, wy - 0.3 - Math.random() * 1.2, z + (Math.random() - 0.5) * spread, 0, 0.5 + Math.random() * 0.5, 0, 1.2 + Math.random(), 2, C3.set("#ffffff"), 1);
  }
  sparkle(x: number, y: number, z: number, col: string, n = 14) {
    C3.set(col);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, e = Math.random() * 2 - 0.5; this.part(x, y, z, Math.cos(a) * 1.6, e * 1.6 + 1, Math.sin(a) * 1.6, 0.5 + Math.random() * 0.4, 1, C3, 0.3); }
  }
  warn(plat: number, murk: number, x: number, z: number, big: boolean) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: warnTex(), color: "#ff2a1a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    mesh.position.set(x, (this.sim?.water ?? 0) + 0.03, z); mesh.renderOrder = 8;
    this.root.add(mesh); this.disposables.push(mesh.geometry, mesh.material as THREE.Material);
    this.warns.push({ mesh, plat, murk, t: 0, max: big ? 1.5 : 0.85 });
  }
  flare(x: number, z: number) {
    if (!this.flareSpr) {
      this.flareSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#ff4a2a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      this.root.add(this.flareSpr); this.disposables.push(this.flareSpr.material);
    }
    this.flareSpr.position.set(x, (this.sim?.water ?? 0) + 0.15, z); this.flareSpr.scale.setScalar(1.4); this.flareSpr.visible = true;
    this.flareLight.position.set(x, (this.sim?.water ?? 0) + 0.6, z);
    this.splash(x, z, false);
  }
  private part(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, kind: 0 | 1 | 2, c: THREE.Color, g: number) {
    if (this.parts.length > 1100) return;
    this.parts.push({ x, y, z, vx, vy, vz, life, max: life, kind, c: c.clone(), g });
  }

  // ================================================================== a frame
  render(sim: Sim, cam: HwCam, eyes: Shot, dt: number, view: { phase: string; swim: number; sprint: boolean; speed: number; ground: boolean; climb: number; caught: number; hunt: boolean; grab: number; dash: boolean }) {
    this.time += dt;
    const W = this.W, t = this.time, wy = sim.water;
    this.U.uTime.value = t; this.U.uWater.value = wy;
    cam.update(dt, eyes, this.camera);
    const camUnder = this.camera.position.y < wy - 0.02;
    // the lights: blackouts and flickers
    const darkTo = sim.dark ? 1 : 0;
    this.darkK += (darkTo - this.darkK) * Math.min(1, dt * (sim.dark ? 9 : 4));
    if (this.flickT > 0) this.flickT -= dt;
    const flick = this.flickT > 0 && Math.sin(t * 70) > 0 ? 0.75 : 0;
    const lit = clamp(1 - this.darkK - flick, 0, 1);
    this.lampMat.color.set(W.lampCol).multiplyScalar(0.06 + 0.94 * lit);
    this.haloMat.opacity = lit;
    this.hemi.intensity = W.light * (0.12 + 0.83 * lit);
    this.dir.intensity = W.light * 0.45 * lit;
    this.waterMat.uniforms.uLampK.value = lit;
    const fog = this.scene.fog as THREE.Fog;
    if (camUnder) {
      fog.color.copy(this.deepCol).multiplyScalar(0.8); fog.near = 0.2; fog.far = 7;
    } else {
      fog.color.copy(this.fogCol).multiplyScalar(0.25 + 0.75 * lit);
      fog.near = this.fogNear * (0.4 + 0.6 * lit); fog.far = this.fogFar * (0.35 + 0.65 * lit);
    }
    (this.scene.background as THREE.Color).copy(fog.color);
    this.waterMat.uniforms.fogColor.value.copy(fog.color); this.waterMat.uniforms.fogNear.value = fog.near; this.waterMat.uniforms.fogFar.value = fog.far;
    this.waterMat.uniforms.uTime.value = t;
    this.water.position.y = wy;
    this.U.uCaust.value = (W.dim ? 0.45 : 0.7) * (0.3 + 0.7 * lit);
    // the moving tiles
    for (const e of this.dyn.values()) {
      const p = e.p;
      e.g.position.set(p.ox, p.oy + (p.st === 1 ? Math.sin(t * 60) * 0.01 : 0), p.oz);
      e.g.visible = p.solid || p.kind !== "crumble";
      if (p.kind === "drift") e.g.visible = p.solid || Math.abs(p.oy) < 5;
      if (p.kind === "sink" && p.st === 2 && Math.random() < dt * 6) this.bubbles(pcx(p), pcz(p), 2, 1.2);
    }
    // the slide's water runs; the gate lifts when the valves are done
    if (this.slideMat?.map) this.slideMat.map.offset.y = -t * 1.6;
    this.slideLight.intensity = (sim.gateOpen ? 1.4 : 0.6) * (0.5 + 0.5 * lit) + Math.sin(t * 3) * 0.15;
    if (this.gate) { this.gateY += ((sim.gateOpen ? 2.2 : 0) - this.gateY) * Math.min(1, dt * 2); this.gate.position.y = sim.c.slide.y + this.gateY; }
    // pickups bob and spin
    for (const it of this.items) {
      const item = sim.c.items[it.i];
      if (item.got) { if (it.m.visible) { it.m.visible = false; it.glow.visible = false; } continue; }
      it.m.position.y = it.y + Math.sin(t * 2 + it.i) * 0.08; it.m.rotation.y = t * 1.8;
      it.glow.position.y = it.m.position.y;
    }
    for (const ck of this.checks) { const on = sim.c.plats[ck.id].lit; ck.mat.color.set(on ? W.accent : "#4a4a4a"); ck.glow.material.opacity = on ? 0.9 : 0; }
    for (const v of this.valves) {
      const p = sim.c.plats[v.id];
      if (!p.lit && sim.bodies[0]?.ground === v.id && !sim.hunt) v.wheel.rotation.z -= dt * 5;
      v.mat.color.set(p.lit ? "#3aff6a" : "#ff3a2a");
    }
    // the Murk
    const mu = this.waterMat.uniforms.uMurk.value as THREE.Vector4[];
    for (let i = 0; i < 3; i++) mu[i].set(0, 0, 0, 0);
    for (let i = 0; i < this.murkRigs.length; i++) {
      const mr = this.murkRigs[i], m = mr.m, rig = mr.rig;
      const sp = Math.hypot(m.vx, m.vz);
      mr.phase += dt * (2.2 + sp * 1.7);
      const reach = m.st === "lunge" || m.st === "grab" ? 1 : m.st === "warn" ? 0.45 : m.st === "slam" ? 1 : m.st === "slamWarn" ? 0.3 : 0;
      const jaw = m.st === "warn" || m.st === "lunge" || m.st === "grab" || m.st === "slam" ? 0.6 + Math.sin(t * 20) * 0.2 : 0.05;
      rig.root.position.set(m.x, wy + m.y * (m.big ? 1 : 1) - (m.big ? 0.6 : 0.15), m.z);
      rig.root.rotation.y = m.yaw;
      poseMurk(rig, mr.phase, sp, reach, jaw);
      // its eyes over (or under) the water
      rig.head.getWorldPosition(V3);
      const fw = V3b.set(-Math.sin(m.yaw), 0, -Math.cos(m.yaw));
      const glowBoost = sim.glowT > 0 ? 1 : 0;
      for (let k = 0; k < 2; k++) {
        const e = mr.eyeS[k], s = (k ? 1 : -1) * 0.13 * rig.scale;
        e.position.set(V3.x + fw.x * 0.42 * rig.scale + Math.cos(m.yaw) * s, V3.y + 0.1 * rig.scale, V3.z + fw.z * 0.42 * rig.scale - Math.sin(m.yaw) * s);
        const near = m.y > -0.35 ? 1 : 0.35;
        e.scale.setScalar((0.3 + 0.25 * near) * rig.scale * (glowBoost ? 1.8 : 1));
        (e.material as THREE.SpriteMaterial).opacity = (0.35 + 0.65 * near) * (sim.hunt && m.id === 0 ? 0 : 1);
        (e.material as THREE.SpriteMaterial).depthTest = !glowBoost;
        e.renderOrder = glowBoost ? 25 : 4;
      }
      if (i < 3) mu[i].set(m.x, m.z, clamp(1 + m.y / 1.6, 0.2, 1) * (sim.hunt && m.id === 0 ? 0 : 1), (m.big ? 3.2 : 1.5));
      rig.root.visible = !(sim.hunt && m.id === 0) || !this.firstPerson;
    }
    // the runners (a Hunt) and you (when the camera is outside you)
    for (const rr of this.runRigs) {
      const b = rr.b, rig = rr.rig;
      const show = b.out !== "escaped" && !(b.out === "caught");
      rig.root.visible = show; rr.glow.visible = show;
      if (!show) { rr.mark.visible = false; continue; }
      this.placeRunner(rig, b, rr, dt, wy);
      rig.armL.getWorldPosition(V3); rr.glow.position.set(V3.x, V3.y - 0.5, V3.z);
      rr.mark.visible = this.echo > 0 && b.start <= 0;
      if (rr.mark.visible) { rr.mark.position.set(b.x, b.y + 2.3, b.z); rr.mark.scale.setScalar(0.7 + Math.sin(t * 8) * 0.1); (rr.mark.material as THREE.SpriteMaterial).opacity = Math.min(1, this.echo * 1.5); }
    }
    if (this.meRig && sim.bodies[0]) {
      const b = sim.bodies[0];
      const show = !this.firstPerson && b.out !== "caught";
      this.meRig.root.visible = show || (!this.firstPerson && view.caught > 0);
      if (this.meRig.root.visible) {
        const st = { phase: this.handT };
        this.placeRunner(this.meRig, b, st, dt, wy);
        this.handT = st.phase;
        if (view.caught > 0) this.meRig.root.position.y = b.y - Math.min(2.2, view.caught * 1.4);
      }
      if (this.meGlow) { this.meGlow.visible = this.meRig.root.visible; this.meRig.armL.getWorldPosition(V3); this.meGlow.position.set(V3.x, V3.y - 0.5, V3.z); }
    }
    // your arms and the glowstick (a real light)
    this.poseHands(view, dt);
    this.stick?.getWorldPosition(V3);
    if (view.hunt) this.stickLight.position.copy(this.camera.position).add(V3b.set(0, 0.4, 0));
    else if (this.firstPerson) this.stickLight.position.copy(V3);
    else if (this.meRig) { this.meRig.armL.getWorldPosition(V3); this.stickLight.position.copy(V3); }
    this.stickLight.intensity = (view.hunt ? 0.35 : 0.65) + this.darkK * (view.hunt ? 0.9 : 2.0) + (sim.glowT > 0 ? 1.2 : 0);
    this.stickLight.distance = 6 + this.darkK * 5 + (sim.glowT > 0 ? 5 : 0);
    // the flare
    if (sim.flareAt) { this.flareLight.intensity = 2.2 + Math.sin(t * 40) * 0.5; if (this.flareSpr) { this.flareSpr.scale.setScalar(1.3 + Math.sin(t * 30) * 0.2); this.flareSpr.position.y = wy + 0.15; } if (Math.random() < dt * 30) this.part(sim.flareAt.x, wy + 0.2, sim.flareAt.z, (Math.random() - 0.5) * 0.6, 1 + Math.random(), (Math.random() - 0.5) * 0.6, 0.6, 1, C3.set("#ff6a3a"), -0.5); }
    else { this.flareLight.intensity = 0; if (this.flareSpr) this.flareSpr.visible = false; }
    // warnings
    for (let i = this.warns.length - 1; i >= 0; i--) {
      const w = this.warns[i];
      w.t += dt;
      const k = w.t / w.max;
      if (k >= 1) { this.root.remove(w.mesh); this.warns.splice(i, 1); continue; }
      let x = w.mesh.position.x, z = w.mesh.position.z, s = 2.6;
      if (w.plat >= 0) { const p = sim.c.plats[w.plat]; x = pcx(p); z = pcz(p); s = Math.max(p.x1 - p.x0, p.z1 - p.z0) + 1.6; }
      else if (w.murk >= 0) { const m = sim.murks[w.murk]; if (m) { x = m.x; z = m.z; } }
      w.mesh.position.set(x, wy + 0.03, z);
      w.mesh.scale.setScalar(s * (1.15 - 0.2 * k)); w.mesh.rotation.y = t * 1.5;
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = (0.55 + 0.45 * Math.sin(t * 22)) * (k < 0.85 ? 1 : (1 - k) / 0.15);
    }
    this.weather(sim, dt, lit);
    this.updateParts(dt, wy);
    // ripples: rings on the water and in its shader
    const ru = this.waterMat.uniforms.uRip.value as THREE.Vector4[];
    let ri = 0, n = 0;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t > 2.4) { this.rings.splice(i, 1); continue; }
      if (r.t < 0) continue;
      if (ri < 10) ru[ri++].set(r.x, r.z, r.t, r.s);
      if (n < 48) {
        const sc = (0.4 + r.t * 1.5 * 2) * r.s, a = Math.max(0, 1 - r.t / 2.4) * 0.45 * (0.3 + 0.7 * lit);
        M4.compose(V3.set(r.x, wy + 0.012, r.z), Q.identity(), V3b.set(sc, 1, sc));
        this.ringMesh.setMatrixAt(n, M4);
        this.ringMesh.setColorAt(n, C3.copy(r.c).multiplyScalar(a));
        n++;
      }
    }
    for (; ri < 10; ri++) ru[ri].set(0, 0, 0, 0);
    this.ringMesh.count = n;
    this.ringMesh.instanceMatrix.needsUpdate = true;
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
  flicker() { this.flickT = 0.22; }

  private placeRunner(rig: RunnerRig, b: Body, st: { phase: number }, dt: number, wy: number) {
    const sp = Math.hypot(b.vx, b.vz);
    st.phase += dt * (b.mode === "swim" ? 3 : 4 + sp * 1.7);
    const swim = b.mode === "swim" ? 1 : 0, climb = b.mode === "climb" ? 1 : 0, air = b.ground < 0 && b.mode === "dry" ? 1 : 0;
    poseRunner(rig, Math.min(1, sp / 4.4), st.phase, air, swim, climb);
    rig.root.position.set(b.x, swim ? wy - 1.2 : b.y, b.z);
    let yaw = b.yaw;
    if (sp > 0.4) yaw = Math.atan2(-b.vx, -b.vz);
    rig.root.rotation.y = yaw + Math.PI;
  }
  private poseHands(v: { phase: string; swim: number; sprint: boolean; speed: number; ground: boolean; climb: number; caught: number; hunt: boolean; grab: number; dash: boolean }, dt: number) {
    this.hands.visible = this.firstPerson && (v.phase === "play" || v.phase === "fail");
    if (!this.hands.visible) return;
    if (v.hunt) {
      this.claws.visible = v.grab > 0 || v.dash;
      const k = v.grab > 0 ? Math.sin(Math.min(1, v.grab) * Math.PI) : v.dash ? 0.5 : 0;
      this.claws.position.set(0, -0.05 + k * 0.1, 0.3 - k * 0.5);
      return;
    }
    this.handT += dt * (v.swim > 0.5 ? 2.6 : v.ground ? 4 + v.speed * 1.6 : 1);
    const s = Math.sin(this.handT), c = Math.cos(this.handT);
    const run = v.ground ? Math.min(1, v.speed / 4.4) : 0;
    const air = !v.ground && v.swim < 0.5 && v.climb <= 0 ? 1 : 0;
    const narrow = this.aspect < 1 ? 1 : 0;
    // right hand
    // the arms come up from below the screen, the hands out in front
    let rx = 0.23 + narrow * -0.05, ry = -0.29 + narrow * 0.02, rz = -0.52, rrx = 0.5, rry = 0;
    let lx = -0.22 + narrow * 0.05, ly = -0.28 + narrow * 0.02, lz = -0.5, lrx = 0.5;
    if (v.swim > 0.5) {
      // breaststroke: both hands sweep forward and out
      const k = (Math.sin(this.handT) + 1) / 2;
      rx = 0.1 + k * 0.2; ry = -0.24 + Math.cos(this.handT) * 0.04; rz = -0.52 + k * 0.12; rry = -k * 0.6; rrx = 0.35;
      lx = -rx; ly = ry; lz = rz; lrx = 0.35;
    } else if (v.climb > 0) {
      rx = 0.2; ry = -0.12 + v.climb * 0.1; rz = -0.5; rrx = -0.2; lx = -0.2; ly = ry; lz = -0.5; lrx = -0.2;
    } else if (v.caught > 0) {
      rx = 0.26 + s * 0.08; ry = -0.16 + c * 0.08; rz = -0.48; lx = -0.26 - s * 0.08; ly = -0.18; lz = -0.48;
    } else {
      const sw = run * (v.sprint ? 0.09 : 0.05);
      rz += s * sw; ry += Math.abs(c) * sw * 0.5 + air * 0.08; rrx = 0.5 + s * run * 0.25 - air * 0.4;
      lz += -s * sw; ly += Math.abs(c) * sw * 0.5 + air * 0.08; lrx = 0.5 - s * run * 0.2 - air * 0.3;
    }
    this.handR.position.lerp(V3.set(rx, ry, rz), Math.min(1, dt * 14));
    this.handR.rotation.set(rrx, rry, 0);
    this.handL.position.lerp(V3.set(lx, ly, lz), Math.min(1, dt * 14));
    this.handL.rotation.set(lrx + 0.1, 0.12, 0.1);
  }
  private weather(sim: Sim, dt: number, lit: number) {
    const W = this.W, R = sim.c.room, wy = sim.water, cam = this.camera.position;
    // drips from the ceiling, each making a ring where it lands
    this.dripT -= dt;
    if (this.dripT <= 0) {
      this.dripT = W.air === "drip" ? 0.25 + Math.random() * 0.5 : 1 + Math.random() * 1.5;
      const x = cam.x + (Math.random() - 0.5) * 16, z = cam.z + (Math.random() - 0.5) * 16;
      if (x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1) this.part(x, R.ceil - 0.1, z, 0, -1, 0, 3, 0, C3.set(mix(W.glint, "#ffffff", 0.5)), 9);
    }
    if (W.air === "rain") for (let k = 0; k < 6; k++) this.part(cam.x + (Math.random() - 0.5) * 18, R.ceil - 0.2, cam.z + (Math.random() - 0.5) * 18, 0, -9, 0, 1.2, 0, C3.set("#c8d8e8"), 0);
    if (W.name === "Frozen Pool" && Math.random() < dt * 20) this.part(cam.x + (Math.random() - 0.5) * 14, R.ceil - 0.3, cam.z + (Math.random() - 0.5) * 14, 0.2, -0.6, 0.1, 8, 0, C3.set("#ffffff"), 0);
    // the ambient motes / fireflies / steam
    const steam = W.air === "steam";
    const glows = this.glowGeo.attributes.position as THREE.BufferAttribute, gcol = this.glowGeo.attributes.color as THREE.BufferAttribute;
    const sp = this.steamGeo.attributes.position as THREE.BufferAttribute, scol = this.steamGeo.attributes.color as THREE.BufferAttribute;
    let gi = 0, si = 0;
    const fire = W.name === "Night Lagoon" || W.name === "Greenhouse Lagoon" || W.name === "Coral Grotto";
    for (const a of this.ambient) {
      a.ph += dt;
      a.x += (a.vx + Math.sin(a.ph * 0.7) * 0.08) * dt; a.y += (a.vy + Math.sin(a.ph) * 0.05) * dt; a.z += (a.vz + Math.cos(a.ph * 0.6) * 0.08) * dt;
      if (a.x < R.x0) a.x = R.x1; if (a.x > R.x1) a.x = R.x0; if (a.z < R.z0) a.z = R.z1; if (a.z > R.z1) a.z = R.z0;
      if (a.y < wy + 0.3) a.y = R.ceil - 0.5; if (a.y > R.ceil - 0.3) a.y = wy + 0.4;
      if (steam && si < 40) { sp.setXYZ(si, a.x, wy + 0.4 + (a.y - wy) * 0.25, a.z); C3.set(W.fog).multiplyScalar(0.6 + 0.4 * lit); scol.setXYZ(si, C3.r, C3.g, C3.b); si++; }
      else if (gi < 120) {
        glows.setXYZ(gi, a.x, a.y, a.z);
        const tw = fire ? 0.5 + 0.5 * Math.sin(a.ph * 3) : 0.25;
        C3.set(fire ? "#c8ff7a" : mix(W.lampCol, "#ffffff", 0.5)).multiplyScalar(tw * (fire ? 1 : 0.4 * lit));
        gcol.setXYZ(gi, C3.r, C3.g, C3.b); gi++;
      }
    }
    this.glowStart = gi; this.steamGeo.setDrawRange(0, si);
    sp.needsUpdate = true; scol.needsUpdate = true;
  }
  private glowStart = 0;
  private updateParts(dt: number, wy: number) {
    const dp = this.dropGeo.attributes.position as THREE.BufferAttribute, dc = this.dropGeo.attributes.color as THREE.BufferAttribute;
    const gp = this.glowGeo.attributes.position as THREE.BufferAttribute, gc = this.glowGeo.attributes.color as THREE.BufferAttribute;
    const bp = this.bubGeo.attributes.position as THREE.BufferAttribute, bc = this.bubGeo.attributes.color as THREE.BufferAttribute;
    let di = 0, gi = this.glowStart, bi = 0;
    const dMax = dp.count, gMax = gp.count, bMax = bp.count;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.kind === 2) {
        // bubbles rise to the surface and pop
        p.y += p.vy * dt; p.x += Math.sin(p.life * 9) * 0.004;
        if (p.y >= wy - 0.02) { p.life = 0; if (Math.random() < 0.3) this.ring(p.x, p.z, 0.25); }
      } else {
        p.vy -= (p.g === 9 ? 9.8 : p.g * 9.8) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.kind === 0 && p.y < wy && p.vy < 0) {
          p.life = 0;
          if (p.g === 9) { this.ring(p.x, p.z, 0.45); this.dropHit?.(p.x, p.z); }
          else if (Math.random() < 0.15) this.ring(p.x, p.z, 0.3);
        }
      }
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      const a = Math.min(1, p.life / p.max * 2);
      if (p.kind === 0 && di < dMax) { dp.setXYZ(di, p.x, p.y, p.z); dc.setXYZ(di, p.c.r * a, p.c.g * a, p.c.b * a); di++; }
      else if (p.kind === 1 && gi < gMax) { gp.setXYZ(gi, p.x, p.y, p.z); gc.setXYZ(gi, p.c.r * a, p.c.g * a, p.c.b * a); gi++; }
      else if (p.kind === 2 && bi < bMax) { bp.setXYZ(bi, p.x, p.y, p.z); bc.setXYZ(bi, a, a, a); bi++; }
    }
    this.dropGeo.setDrawRange(0, di); this.glowGeo.setDrawRange(0, gi); this.bubGeo.setDrawRange(0, bi);
    dp.needsUpdate = true; dc.needsUpdate = true; gp.needsUpdate = true; gc.needsUpdate = true; bp.needsUpdate = true; bc.needsUpdate = true;
  }
  /** a drip landed (the session plays a plink) */
  dropHit: ((x: number, z: number) => void) | null = null;

  dispose() {
    this.gov.dispose();
    this.clear();
    disposeArt();
    for (const g of [this.dropGeo, this.glowGeo, this.bubGeo, this.steamGeo]) g.dispose();
    for (const p of [this.dropPts, this.glowPts, this.bubPts, this.steamPts]) (p.material as THREE.Material).dispose();
    this.ringMesh.geometry.dispose(); (this.ringMesh.material as THREE.Material).dispose();
    this.charMat.dispose(); this.glowMat.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
void isPhone; void ptop;
