// Stormblade Royale's battlefield: the ground, the scenery, the hazard pools, the giant landmarks on the horizon, the
// storm wall and the sky. The ground is one big plane that follows the camera, painted in its shader from world
// position with the realm's paving (hex tiles, slabs, cobbles, rune squares, packed dirt, rippled sand, snow, planks),
// patches of grass / moss / ash, glowing cracks, and the rune circle that marks the current battle ring. Scenery is
// scattered on a hashed grid (the same spot always holds the same thing), kept clear of the battle rings and the road
// between them, drawn as one instanced mesh per kind around the camera, and is solid: champions and monsters walk
// around it. Pools of lava, water, poison, ice or void lie between the rings. Landmarks stand far out in the fog.
import * as THREE from "three";
import { landmarkModel, propModel, scatterModel } from "./models";
import { propMaterial } from "./rig";
import { rng } from "./stages";
import { mix, moodLook, type MoodLook, type Mood, type Realm } from "./realms";
import { glowTex, petalTex, puffTex } from "./art/kit";

const PAVE_ID: Record<Realm["pave"], number> = { hex: 0, slab: 1, cobble: 2, rune: 3, dirt: 4, sand: 5, snow: 6, planks: 7 };
const HAZ_ID: Record<Realm["hazard"], number> = { lava: 0, water: 1, poison: 2, void: 3, ice: 4 };
const PROP_R: Record<string, number> = { deadtree: 0.35, pine: 0.45, oak: 0.5, palm: 0.35, sakura: 0.45, mushroom: 0.4, rock: 1, ruin: 1.2, pillar: 0.45, statue: 0.6, crystal: 0.6, bones: 0, brazier: 0.35, banner: 0.15, tomb: 0.4, anvil: 0.5, cactus: 0.4, icespike: 0.6, thorn: 0.6, lantern: 0.15, gear: 0.9 };
const CELL = 7;
const GRASSY: Record<string, string> = { wild: "#4a9a32", blossom: "#5aa04a", sky: "#6ac050", coast: "#7a9a4a", bog: "#4a6a2a", grave: "#4a5a3a", frost: "#c8d8e8" };

export class Arena {
  readonly group = new THREE.Group();
  readonly ground: THREE.Mesh; private gU: Record<string, THREE.IUniform>;
  private propMat = propMaterial(); private lmMat: THREE.Material | null = null;
  private props: { kind: string; mesh: THREE.InstancedMesh; r: number }[] = [];
  private edgeKinds: number[] = [0];
  private scatter: THREE.InstancedMesh[] = [];
  /** spots kept free of scenery (chests, obelisks …): x, z pairs */
  private spots: number[] = [];
  private pools: { x: number; z: number; r: number }[] = [];
  private poolMesh: THREE.InstancedMesh | null = null; private poolMat: THREE.ShaderMaterial;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private landmarks: THREE.Mesh[] = [];
  readonly storm: THREE.Mesh; private stormU: Record<string, THREE.IUniform>;
  private weather: THREE.Points | null = null; private wPos: Float32Array | null = null; private wVel: Float32Array | null = null;
  private lastCx = 1e9; private lastCz = 1e9;
  /** the solid scenery near the camera (x, z, r) for collisions */
  solids: number[] = [];
  readonly look: MoodLook;
  private seed: number;
  constructor(readonly realm: Realm, mood: Mood, seed: number, private keep: { x: number; z: number; r: number }[], private road: number[], quality: number) {
    this.seed = seed;
    const L = this.look = moodLook(realm, mood);
    // ---- ground
    this.gU = {
      uA: { value: new THREE.Color(realm.ground[0]) }, uB: { value: new THREE.Color(realm.ground[1]) }, uPatch: { value: new THREE.Color(realm.patch) },
      uCrack: { value: new THREE.Color(realm.crack) }, uGlow: { value: realm.crackGlow }, uPave: { value: PAVE_ID[realm.pave] },
      uRing: { value: new THREE.Vector4(0, 0, 20, 0) }, uRingCol: { value: new THREE.Color(realm.accent) }, uT: { value: 0 },
      uSeed: { value: (seed % 1000) * 0.37 },
    };
    const gm = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02 });
    gm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.gU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n  vW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vW; uniform vec3 uA, uB, uPatch, uCrack, uRingCol; uniform float uGlow, uPave, uT, uSeed; uniform vec4 uRing;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
        vec2 vor(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h2(i+g), h2(i+g+17.0)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return vec2(d1, d2 - d1); }
        vec3 paveCol(vec2 p, out float mortar, out float cellId){
          mortar = 0.0; cellId = 0.0; int k = int(uPave + 0.5);
          if (k == 0) { vec2 q = p / 1.6; vec2 r = vec2(1.0, 1.732); vec2 h = r * 0.5; vec2 a = mod(q, r) - h, b = mod(q - h, r) - h; vec2 g = dot(a,a) < dot(b,b) ? a : b; vec2 id = q - g;
            float e = max(abs(g.x), abs(g.x) * 0.5 + abs(g.y) * 0.866); mortar = smoothstep(0.455, 0.49, e); cellId = h2(floor(id * 2.0 + 0.5) * 0.731 + 0.17); }
          else if (k == 1 || k == 3) { float sz = k == 1 ? 2.2 : 3.0; vec2 q = p / sz; q.x += k == 1 ? floor(q.y) * 0.5 : 0.0; vec2 f = fract(q); mortar = 1.0 - smoothstep(0.02, 0.05, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))); cellId = h2(floor(q));
            if (k == 3) { vec2 c = abs(f - 0.5); float inset = step(abs(max(c.x, c.y) - 0.32), 0.015); mortar = max(mortar, inset * 0.7); } }
          else if (k == 2) { vec2 v = vor(p / 0.9); mortar = 1.0 - smoothstep(0.04, 0.12, v.y); cellId = h2(floor(p / 0.9)); }
          else if (k == 7) { vec2 q = vec2(p.x / 3.2 + floor(p.y / 0.5) * 0.37, p.y / 0.5); vec2 f = fract(q); mortar = 1.0 - smoothstep(0.02, 0.08, min(f.y, 1.0 - f.y)) ; mortar = max(mortar, 1.0 - smoothstep(0.004, 0.02, min(f.x, 1.0 - f.x))); cellId = h2(floor(q)); }
          else { cellId = n2(p * 0.7); }
          float big = fbm(p * 0.045 + 2.0);
          float v = clamp(mix(big * 1.3 - 0.15, cellId, 0.32), 0.0, 1.0);
          vec3 c = mix(uA, uB, v);
          // bevelled tile tops: a light rim just inside the mortar, worn centres
          if (k <= 3 || k == 7) c *= 1.0 + 0.16 * smoothstep(0.15, 0.85, mortar) * (1.0 - smoothstep(0.85, 1.0, mortar));
          if (k == 4) c = mix(uA, uB, fbm(p * 0.6)) * (0.85 + 0.3 * n2(p * 6.0));
          if (k == 5) { float rip = sin(p.x * 2.2 + p.y * 0.8 + fbm(p * 0.3) * 6.0) * 0.5 + 0.5; c = mix(uB, uA, rip * 0.6 + 0.4 * fbm(p * 0.5)); }
          if (k == 6) { c = mix(uB, uA, fbm(p * 0.4)) + vec3(step(0.995, h2(floor(p * 9.0)))) * 0.4; }
          if (k == 7) c *= 0.85 + 0.3 * n2(vec2(p.x * 0.4, floor(p.y / 0.5)));
          c *= 0.9 + 0.2 * n2(p * 3.0);
          return c;
        }`).replace("#include <color_fragment>", `#include <color_fragment>
        { vec2 p = vW.xz + uSeed; float mortar, cid; vec3 c = paveCol(p, mortar, cid);
          // patches of grass / moss / ash / snow
          float pn = fbm(p * 0.18 + 7.0); float patchK = smoothstep(0.56, 0.68, pn); c = mix(c, uPatch * (0.85 + 0.3 * n2(p * 4.0)), patchK * 0.9);
          c *= 1.0 - mortar * 0.55 * (1.0 - patchK);
          // cracks
          float cr = abs(fbm(p * 0.22 + 3.0) - 0.5); float crack = 1.0 - smoothstep(0.0, 0.011, cr); crack *= smoothstep(0.55, 0.62, fbm(p * 0.05 + 11.0));
          c = mix(c, uCrack * 0.35, crack * 0.8);
          // the battle ring's rune circle
          float d = length(vW.xz - uRing.xy); float ring = 1.0 - smoothstep(0.0, 0.16, abs(d - uRing.z)); float ring2 = 1.0 - smoothstep(0.0, 0.08, abs(d - uRing.z + 0.9));
          float ang = atan(vW.z - uRing.y, vW.x - uRing.x); float ticks = 0.0; ring2 *= step(0.45, fract(ang * 9.549 * 3.0));
          c = mix(c, uRingCol, (ring + ring2 * 0.7 + ticks * 0.8) * uRing.w);
          float lum = dot(c, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = c * (1.0 + 0.4 * (1.0 - smoothstep(0.08, 0.45, lum)) - 0.12 * smoothstep(0.55, 0.85, lum));
          vCrackGlow = crack * uGlow * 0.7 + (ring + ring2 * 0.6 + ticks * 0.7) * uRing.w * 0.9; vRingCol = mix(uCrack, uRingCol, step(0.001, uRing.w) * clamp((ring + ring2 + ticks) * 2.0, 0.0, 1.0)); }`)
        .replace("#include <common>", "#include <common>\nfloat vCrackGlow; vec3 vRingCol;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vRingCol * vCrackGlow * (0.8 + 0.2 * sin(uT * 2.0));");
    };
    gm.customProgramCacheKey = () => "blade-ground";
    const gg = new THREE.PlaneGeometry(260, 260, 1, 1); gg.rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(gg, gm); this.ground.receiveShadow = quality >= 1; this.group.add(this.ground);
    // ---- props on the hashed grid
    const R = rng(seed ^ 0x2f1);
    for (const k of realm.props) {
      const geo = propModel(k, realm.accent);
      const im = new THREE.InstancedMesh(geo, this.propMat, 160); im.frustumCulled = false; im.count = 0; im.castShadow = quality >= 2 && PROP_R[k] > 0.2; im.receiveShadow = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im);
      this.props.push({ kind: k, mesh: im, r: PROP_R[k] });
    }
    // the ring border uses the tall, thin kinds of this realm (two of them, alternating)
    const tall = ["brazier", "banner", "pillar", "lantern", "statue", "tomb", "icespike", "crystal", "pine", "sakura", "palm", "cactus"];
    const ek = this.props.map((p, i) => ({ i, o: tall.indexOf(p.kind) })).filter((x) => x.o >= 0).sort((a, b) => a.o - b.o).map((x) => x.i);
    this.edgeKinds = ek.length ? ek.slice(0, 2) : [0];
    // small loose stones everywhere, and grass / reed tufts in the green realms (not solid, cheap)
    const grassy = GRASSY[realm.id];
    for (let k = 0; k < (grassy && quality >= 1 ? 2 : 1); k++) {
      const im = new THREE.InstancedMesh(scatterModel(k, k === 0 ? mix(realm.ground[0], "#c8c0b8", 0.35) : grassy), this.propMat, 900);
      im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); this.scatter.push(im);
    }
    // ---- hazard pools between the rings
    this.poolMat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(realm.hazardColor) }, uT: { value: 0 }, uK: { value: HAZ_ID[realm.hazard] } }, transparent: true, depthWrite: false,
      vertexShader: "varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform vec3 uC; uniform float uT, uK; varying vec3 vW; varying vec2 vUv;
        void main(){ float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard; float edge = smoothstep(1.0, 0.82, r);
          float w = sin(vW.x * 1.7 + uT * 1.6 + sin(vW.z * 1.3 + uT) * 1.5) * 0.5 + 0.5; vec3 c = uC * (0.75 + 0.35 * w);
          if (uK < 0.5) c = mix(uC * 0.6, vec3(1.0, 0.85, 0.4), pow(w, 6.0)) * 1.6;
          if (uK > 2.5 && uK < 3.5) c = mix(vec3(0.02, 0.0, 0.05), uC * 1.4, pow(1.0 - r, 2.0) * w);
          if (uK > 3.5) c = mix(uC, vec3(1.0), pow(w, 8.0) * 0.6);
          gl_FragColor = vec4(c, edge * (uK > 3.5 ? 0.9 : 0.95)); }`,
    });
    const ng = 40 + Math.floor(R() * 10);
    for (let i = 0; i < ng; i++) {
      const a = road.length / 2 > 1 ? Math.floor(R() * (road.length / 2 - 1)) : 0;
      const x0 = road[a * 2], z0 = road[a * 2 + 1], x1 = road[a * 2 + 2] ?? x0, z1 = road[a * 2 + 3] ?? z0, t = R();
      const side = R() < 0.5 ? -1 : 1, off = 12 + R() * 26;
      const dx = x1 - x0, dz = z1 - z0, dl = Math.hypot(dx, dz) || 1;
      const px = x0 + dx * t + (-dz / dl) * off * side, pz = z0 + dz * t + (dx / dl) * off * side, pr = 2 + R() * 3.5;
      if (this.keep.some((k) => Math.hypot(k.x - px, k.z - pz) < k.r + pr + 2)) continue;
      this.pools.push({ x: px, z: pz, r: pr });
    }
    if (this.pools.length) {
      const pg = new THREE.PlaneGeometry(2, 2); pg.rotateX(-Math.PI / 2);
      this.poolMesh = new THREE.InstancedMesh(pg, this.poolMat, this.pools.length); this.poolMesh.frustumCulled = false; this.poolMesh.renderOrder = 1;
      const m = new THREE.Matrix4();
      this.pools.forEach((p, i) => { m.makeScale(p.r, 1, p.r); m.setPosition(p.x, 0.03, p.z); this.poolMesh!.setMatrixAt(i, m); });
      this.group.add(this.poolMesh);
    }
    // ---- sky
    this.skyU = { uTop: { value: new THREE.Color(L.sky[0]) }, uMid: { value: new THREE.Color(L.sky[1]) }, uBot: { value: new THREE.Color(L.sky[2]) }, uStars: { value: L.stars ? 1 : 0 }, uT: { value: 0 }, uFlash: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 12), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }",
      fragmentShader: `uniform vec3 uTop, uMid, uBot; uniform float uStars, uT, uFlash; varying vec3 vD;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        void main(){ float y = vD.y; vec3 c = y > 0.15 ? mix(uMid, uTop, smoothstep(0.15, 0.8, y)) : mix(uBot, uMid, smoothstep(-0.1, 0.15, y));
          // drifting cloud banks, thickest just above the horizon
          if (y > -0.02) { vec2 q = vD.xz / (y + 0.22) * 1.6 + vec2(uT * 0.012, 0.0); float f = n2(q) * 0.5 + n2(q * 2.1 + 3.0) * 0.3 + n2(q * 4.3 + 7.0) * 0.2;
            float cl = smoothstep(0.5, 0.78, f) * smoothstep(-0.02, 0.12, y) * (1.0 - smoothstep(0.35, 0.75, y));
            vec3 cc = mix(uBot, uMid, 0.4) * 1.18 + vec3(0.02); c = mix(c, cc, cl * 0.65); c += uBot * smoothstep(0.62, 0.8, f) * cl * 0.25; }
          if (uStars > 0.0 && y > 0.05) { vec3 g = floor(vD * 200.0); c += vec3(step(0.9975, h(g))) * smoothstep(0.05, 0.4, y) * (0.6 + 0.4 * sin(uT * 2.0 + h(g + 1.0) * 30.0)); }
          c += uFlash * vec3(0.7, 0.75, 0.9);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.group.add(this.sky);
    // ---- landmarks far out around the campaign
    const lmMat = this.lmMat = landmarkMaterial(L.fog);
    let cx = 0, cz = 0; for (let i = 0; i < road.length; i += 2) { cx += road[i]; cz += road[i + 1]; } cx /= Math.max(1, road.length / 2); cz /= Math.max(1, road.length / 2);
    const nL = 9;
    for (let i = 0; i < nL; i++) {
      const k = realm.landmarks[i % realm.landmarks.length];
      // far from every battle ring and the road between them
      let lx = 0, lz = 0, ok = false;
      for (let tries = 0; tries < 30 && !ok; tries++) { const a = R() * Math.PI * 2, d = 160 + R() * 160; lx = cx + Math.cos(a) * d; lz = cz + Math.sin(a) * d; ok = !nearRoad(road, lx, lz, 105); }
      if (!ok) continue;
      const m = new THREE.Mesh(landmarkModel(k, realm.accent), lmMat); m.position.set(lx, -2, lz); m.rotation.y = R() * 6; m.scale.setScalar(1.4 + R() * 0.8);
      this.group.add(m); this.landmarks.push(m);
    }
    // ---- the storm wall (a swirling cylinder, both sides)
    this.stormU = { uT: { value: 0 }, uC: { value: new THREE.Color(mix(realm.accent, "#7a2aff", 0.5)) } };
    this.storm = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 14, 64, 1, true), new THREE.ShaderMaterial({
      uniforms: this.stormU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vUv;
        void main(){ float s = sin(vUv.x * 120.0 + uT * 3.0 + sin(vUv.y * 8.0 - uT * 2.0) * 2.0) * 0.5 + 0.5; float f = (1.0 - vUv.y) * (0.35 + 0.65 * s);
          gl_FragColor = vec4(uC * f * 1.4, f * 0.7); }`,
    }));
    this.storm.position.y = 7; this.storm.visible = false; this.storm.renderOrder = 3; this.group.add(this.storm);
    // ---- weather
    if (quality >= 0) this.makeWeather(L.rain ? "rain" : realm.weather, quality >= 2 ? 420 : quality === 1 ? 260 : 150);
  }
  /** keep these spots clear of solid scenery (re-places it on the next update) */
  setSpots(xz: number[]) { this.spots = xz; this.lastCx = 1e9; }
  setRing(x: number, z: number, r: number, on: number) { this.gU.uRing.value.set(x, z, r, on); }
  setStorm(x: number, z: number, r: number) { if (r <= 0) { this.storm.visible = false; return; } this.storm.visible = true; this.storm.position.x = x; this.storm.position.z = z; this.storm.scale.set(r, 1, r); }
  flash(k: number) { this.skyU.uFlash.value = Math.max(this.skyU.uFlash.value, k); }
  /** is (x, z) in a pool? returns the pool radius margin (> 0 inside) */
  inPool(x: number, z: number) { for (const p of this.pools) { const d = Math.hypot(p.x - x, p.z - z); if (d < p.r - 0.3) return p.r - d; } return 0; }
  update(dt: number, t: number, cam: THREE.PerspectiveCamera, tx: number, tz: number) {
    this.gU.uT.value = t; this.poolMat.uniforms.uT.value = t; this.skyU.uT.value = t; this.stormU.uT.value = t;
    if (this.skyU.uFlash.value > 0) this.skyU.uFlash.value = Math.max(0, this.skyU.uFlash.value - dt * 3);
    this.sky.position.copy(cam.position);
    this.ground.position.set(Math.round(tx / 4) * 4, 0, Math.round(tz / 4) * 4);
    const cx = Math.floor(tx / CELL), cz = Math.floor(tz / CELL);
    if (cx !== this.lastCx || cz !== this.lastCz) { this.lastCx = cx; this.lastCz = cz; this.placeProps(cx, cz); }
    if (this.weather && this.wPos && this.wVel) {
      const P = this.wPos, V = this.wVel, n = P.length / 3;
      for (let i = 0; i < n; i++) {
        const o = i * 3; P[o] += V[o] * dt; P[o + 1] += V[o + 1] * dt; P[o + 2] += V[o + 2] * dt;
        if (P[o + 1] < 0) P[o + 1] += 16; else if (P[o + 1] > 16) P[o + 1] -= 16;
        if (P[o] < tx - 30) P[o] += 60; else if (P[o] > tx + 30) P[o] -= 60;
        if (P[o + 2] < tz - 30) P[o + 2] += 60; else if (P[o + 2] > tz + 30) P[o + 2] -= 60;
      }
      (this.weather.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.weather.material as THREE.ShaderMaterial).uniforms.uT.value = t;
    }
  }
  private placeProps(cx: number, cz: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const counts = this.props.map(() => 0);
    this.solids.length = 0;
    const span = 7;
    for (let gz = cz - span; gz <= cz + span; gz++) for (let gx = cx - span; gx <= cx + span; gx++) {
      const h = hash(gx, gz, this.seed);
      if (h > 0.62) continue;
      const k = Math.floor(hash(gx + 31, gz - 17, this.seed) * this.props.length), P = this.props[k];
      const x = (gx + 0.2 + hash(gx, gz + 5, this.seed) * 0.6) * CELL, z = (gz + 0.2 + hash(gx + 9, gz, this.seed) * 0.6) * CELL;
      // inside a battle ring only low cover, thinly, and never near its middle
      const inK = this.keep.find((kk) => Math.hypot(kk.x - x, kk.z - z) < kk.r + 1.5);
      if (inK && (h > 0.3 || P.r > 1.05 || Math.hypot(inK.x - x, inK.z - z) < 6 || Math.abs(Math.hypot(inK.x - x, inK.z - z) - inK.r) < 3)) continue;
      if (nearRoad(this.road, x, z, 4.5)) continue;
      if (P.r > 0 && this.nearSpot(x, z, P.r + 2.2)) continue;
      if (this.pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1.5)) continue;
      if (counts[k] >= P.mesh.instanceMatrix.count) continue;
      const sc = 0.85 + hash(gx - 3, gz + 3, this.seed) * 0.6;
      e.set(0, hash(gx + 2, gz + 7, this.seed) * 6.28, 0); q.setFromEuler(e); m.compose(v.set(x, 0, z), q, s.set(sc, sc, sc));
      P.mesh.setMatrixAt(counts[k]++, m);
      if (P.r > 0) this.solids.push(x, z, P.r * sc);
    }
    // every battle ring is framed by a border of tall scenery (braziers, banners, pillars, lanterns …)
    const ox = (cx + 0.5) * CELL, oz = (cz + 0.5) * CELL, reach = span * CELL + 10;
    for (const kk of this.keep) {
      if (Math.abs(kk.x - ox) > reach + kk.r || Math.abs(kk.z - oz) > reach + kk.r) continue;
      const n = Math.max(12, Math.round((kk.r + 2.2) * 6.283 / 5.5));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + kk.x * 0.01, x = kk.x + Math.cos(a) * (kk.r + 2.2), z = kk.z + Math.sin(a) * (kk.r + 2.2);
        if (Math.abs(x - ox) > reach || Math.abs(z - oz) > reach) continue;
        if (nearRoad(this.road, x, z, 6.5) || this.pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 1)) continue;
        const k = this.edgeKinds[i % this.edgeKinds.length], P = this.props[k];
        if (counts[k] >= P.mesh.instanceMatrix.count) continue;
        e.set(0, -a + Math.PI / 2, 0); q.setFromEuler(e); m.compose(v.set(x, 0, z), q, s.set(1.1, 1.1, 1.1));
        P.mesh.setMatrixAt(counts[k]++, m);
        if (P.r > 0) this.solids.push(x, z, P.r * 1.1);
      }
    }
    this.props.forEach((P, i) => { P.mesh.count = counts[i]; P.mesh.instanceMatrix.needsUpdate = true; });
    for (let si = 0; si < this.scatter.length; si++) {
      const im = this.scatter[si], per = si === 0 ? 3 : 4; let c = 0;
      for (let gz = cz - span; gz <= cz + span; gz++) for (let gx = cx - span; gx <= cx + span; gx++) for (let j = 0; j < per && c < 900; j++) {
        const x = (gx + hash(gx * 3 + j, gz + si * 7, this.seed)) * CELL, z = (gz + hash(gx - j, gz * 5 + si, this.seed)) * CELL;
        if (this.pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.r)) continue;
        const sc = 0.7 + hash(gx + j, gz - j, this.seed) * 0.9;
        e.set(0, hash(gz, gx + j, this.seed) * 6.28, 0); q.setFromEuler(e); m.compose(v.set(x, 0, z), q, s.set(sc, sc, sc));
        im.setMatrixAt(c++, m);
      }
      im.count = c; im.instanceMatrix.needsUpdate = true;
    }
  }
  private nearSpot(x: number, z: number, r: number) { const S = this.spots; for (let i = 0; i < S.length; i += 2) if ((S[i] - x) ** 2 + (S[i + 1] - z) ** 2 < r * r) return true; return false; }
  /** push a body of radius r out of the scenery */
  collide(x: number, z: number, r: number, out: { x: number; z: number }) {
    out.x = x; out.z = z;
    const S = this.solids;
    for (let i = 0; i < S.length; i += 3) {
      const dx = out.x - S[i], dz = out.z - S[i + 1], rr = S[i + 2] + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; out.x += dx * k; out.z += dz * k; }
    }
    return out;
  }
  private makeWeather(kind: string, n: number) {
    const P = new Float32Array(n * 3), V = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n);
    const c = new THREE.Color(kind === "snow" ? "#ffffff" : kind === "rain" ? "#a8c8ff" : kind === "embers" || kind === "sparks" ? "#ff8a2a" : kind === "spores" || kind === "motes" ? this.realm.accent : kind === "fireflies" ? "#e8ff7a" : kind === "petals" ? "#ffb0d0" : kind === "leaves" ? "#8ad050" : kind === "sand" ? "#f0d090" : "#a8a0b0");
    for (let i = 0; i < n; i++) {
      P[i * 3] = (Math.random() - 0.5) * 60; P[i * 3 + 1] = Math.random() * 16; P[i * 3 + 2] = (Math.random() - 0.5) * 60;
      V[i * 3] = kind === "sand" ? 5 : (Math.random() - 0.5) * 1.2; V[i * 3 + 1] = kind === "rain" ? -20 : kind === "snow" ? -1.4 : kind === "embers" || kind === "sparks" || kind === "motes" ? 1 + Math.random() * 1.4 : kind === "fireflies" ? (Math.random() - 0.5) * 0.5 : -1.1; V[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
      size[i] = (kind === "rain" ? 0.08 : kind === "snow" ? 0.18 : kind === "petals" || kind === "leaves" ? 0.3 : 0.2) * (0.6 + Math.random() * 0.8); alpha[i] = kind === "rain" ? 0.5 : 0.85;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("size", new THREE.BufferAttribute(size, 1)); g.setAttribute("alpha", new THREE.BufferAttribute(alpha, 1));
    const glowy = kind === "embers" || kind === "sparks" || kind === "fireflies" || kind === "motes" || kind === "spores";
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: kind === "petals" || kind === "leaves" ? petalTex() : glowy ? glowTex() : puffTex() }, scale: { value: 600 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: glowy ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale; uniform float uT;
        void main(){ vC = color; vA = alpha * ${kind === "fireflies" ? "(0.5 + 0.5 * sin(uT * 3.0 + position.x * 1.7 + position.z))" : "1.0"}; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: "uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA); if (gl_FragColor.a < 0.02) discard; }",
    });
    this.weather = new THREE.Points(g, m); this.weather.frustumCulled = false; this.weather.renderOrder = 6; this.group.add(this.weather);
    this.wPos = P; this.wVel = V;
  }
  setPxScale(s: number) { if (this.weather) (this.weather.material as THREE.ShaderMaterial).uniforms.scale.value = s; }
  dispose() {
    this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose();
    for (const p of this.props) { p.mesh.geometry.dispose(); p.mesh.dispose(); }
    for (const m of this.scatter) { m.geometry.dispose(); m.dispose(); }
    if (this.poolMesh) { this.poolMesh.geometry.dispose(); this.poolMesh.dispose(); }
    this.poolMat.dispose(); this.propMat.dispose(); this.lmMat?.dispose();
    this.sky.geometry.dispose(); (this.sky.material as THREE.Material).dispose();
    for (const m of this.landmarks) m.geometry.dispose();
    this.storm.geometry.dispose(); (this.storm.material as THREE.Material).dispose();
    if (this.weather) { this.weather.geometry.dispose(); const m = this.weather.material as THREE.ShaderMaterial; m.uniforms.map.value.dispose(); m.dispose(); }
    this.group.removeFromParent();
  }
}
/** far landmarks: never fogged away, but hazed toward the fog colour so they read as big silhouettes */
function landmarkMaterial(fog: string) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  const haze = new THREE.Color(fog);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHaze = { value: haze };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint;").replace("#include <color_vertex>", "#include <color_vertex>\n  vPaint = paint;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vPaint; uniform vec3 uHaze;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (vPaint > 2.5) totalEmissiveRadiance += diffuseColor.rgb * 1.6;")
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze * 1.1, vPaint > 2.5 ? 0.2 : 0.5);");
  };
  m.customProgramCacheKey = () => "blade-landmark";
  return m;
}
function hash(x: number, z: number, s: number) { const h = Math.sin(x * 127.1 + z * 311.7 + s * 0.0137) * 43758.5453; return h - Math.floor(h); }
function nearRoad(road: number[], x: number, z: number, w: number) {
  for (let i = 0; i + 3 < road.length; i += 2) {
    const ax = road[i], az = road[i + 1], bx = road[i + 2], bz = road[i + 3], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t - x, pz = az + dz * t - z;
    if (px * px + pz * pz < w * w) return true;
  }
  return false;
}
