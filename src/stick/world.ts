// Stickman Neonstrike's world: a side-on 3D street that never ends. The fight happens on a ground strip whose hills
// are shaped on the graphics card (the same curve the game walks on), with a glowing hex grid on top and a neon edge
// along the front with pulses running through it. Behind it, in depth: holo panels, pillars and lamps close by; each
// world's landmarks in the middle distance (towers and billboards, server racks, water tanks and signs, pagodas and
// blossom trees, refinery tanks and flare stacks, lab domes and ice crystals, volcanoes and forges, clouds and
// airships, giant pipes, jungle trees and ruins, floating shards, red spires); a far skyline of 3D blocks with lit
// windows and neon crowns; searchlight beams; and a sky with three colour bands, a glowing horizon, stars, a planet
// with a ring and lightning in storms. Dark pillars pass in front of the camera. Every layer recycles around the
// camera, so the street goes on forever; nothing is allocated per frame.
import * as THREE from "three";
import { box, cyl, cone, sph, ico, merge, glowTex, petalTex, type G } from "./art/kit";
import { REGIONS, moodSky, type Region, type Skyline, type Weather } from "./regions";
import type { StagePlan } from "./stages";

const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), pp = new THREE.Vector3(), ss = new THREE.Vector3(), tc = new THREE.Color();
export interface Plat { x: number; y: number; w: number; on: boolean; slot: number; k: number }
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const TERRAIN_GLSL = `
uniform vec3 uA; uniform vec3 uP;
float th(float x){ return uA.x*sin(x*0.045+uP.x) + uA.y*sin(x*0.11+uP.y) + uA.z*sin(x*0.013+uP.z); }
float td(float x){ return uA.x*0.045*cos(x*0.045+uP.x) + uA.y*0.11*cos(x*0.11+uP.y) + uA.z*0.013*cos(x*0.013+uP.z); }`;
const HEX_GLSL = `
float hexDist(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
float hexEdge(vec2 p){ vec2 r = vec2(1.0, 1.7320508); vec2 h = r * 0.5; vec2 a = mod(p, r) - h; vec2 b = mod(p - h, r) - h; vec2 gv = dot(a, a) < dot(b, b) ? a : b; return 0.5 - hexDist(gv); }`;

/** the deco models of each skyline style: a solid part and a glowing part, built from the kit */
type Model = { solid: G; glow: G; w: number };
function models(style: Skyline): Model[] {
  const W = "#ffffff", D = "#b8b8b8", K = "#808080";
  const M = (solid: G[], glow: G[], w: number): Model => ({ solid: merge(solid), glow: merge(glow.length ? glow : [box(0.01, 0.01, 0.01, W, 0, -500, 0)]), w });
  switch (style) {
    case "towers": return [
      M([box(16, 56, 12, W, 0, 28, 0), box(12, 10, 9, D, 0, 61, 0), cyl(0.4, 0.4, 14, K, 0, 73, 0)], [box(16.4, 0.6, 12.4, W, 0, 56, 0), box(0.5, 50, 0.3, W, -5, 28, 6.1), box(0.5, 50, 0.3, W, 5, 28, 6.1), sph(0.9, W, 0, 80, 0)], 20),
      M([box(3, 30, 3, K, 0, 15, 0), box(22, 12, 1.5, D, 0, 34, 0)], [box(20, 10, 0.4, W, 0, 34, 1)], 24),
      M([box(10, 38, 10, W, 0, 19, 0), box(7, 14, 7, D, 0, 45, 0), cone(3.5, 10, K, 0, 57, 0, 0, Math.PI / 4, 0, 4)], [box(10.4, 0.5, 10.4, W, 0, 38, 0), box(7.4, 0.5, 7.4, W, 0, 52, 0)], 14),
    ];
    case "server": return [
      M([box(20, 26, 10, W, 0, 13, 0), box(20, 2, 11, K, 0, 27, 0)], [box(0.4, 22, 0.3, W, -7, 13, 5.2), box(0.4, 22, 0.3, W, -2, 13, 5.2), box(0.4, 22, 0.3, W, 3, 13, 5.2), box(0.4, 22, 0.3, W, 8, 13, 5.2)], 24),
      M([cyl(6, 6, 18, D, 0, 9, 0, 0, 0, 0, 12), cyl(5, 5, 1.5, K, 0, 18.8, 0, 0, 0, 0, 12)], [cyl(6.2, 6.2, 0.6, W, 0, 12, 0, 0, 0, 0, 12)], 16),
    ];
    case "rooftops": return [
      M([box(18, 16, 12, W, 0, 8, 0), cyl(3, 3, 5, D, -4, 20, 0), box(0.4, 4, 0.4, K, -6, 17, 2), box(0.4, 4, 0.4, K, -2, 17, 2)], [box(18.4, 0.4, 12.4, W, 0, 16, 0)], 22),
      M([box(14, 22, 10, D, 0, 11, 0), box(10, 6, 0.6, K, 0, 26, 0)], [box(9.2, 5, 0.3, W, 0, 26, 0.5), box(0.3, 18, 0.3, W, 6.8, 11, 5.1)], 18),
      M([box(1, 30, 1, K, 0, 15, 0), box(6, 0.4, 0.4, K, 0, 24, 0), box(4, 0.4, 0.4, K, 0, 28, 0)], [sph(0.7, W, 0, 30.5, 0), sph(0.4, W, 3, 24, 0), sph(0.4, W, -3, 24, 0)], 8),
    ];
    case "pagoda": return [
      M([box(12, 6, 10, D, 0, 3, 0), box(18, 1, 15, K, 0, 6.5, 0), box(9, 5, 8, D, 0, 9.5, 0), box(15, 1, 12, K, 0, 12.5, 0), box(7, 4.5, 6, D, 0, 15, 0), box(12, 1, 9, K, 0, 17.8, 0), cone(2, 6, K, 0, 21, 0, 0, Math.PI / 4, 0, 4)],
        [box(0.8, 1.2, 0.8, W, -8, 5.4, 6.5), box(0.8, 1.2, 0.8, W, 8, 5.4, 6.5), box(0.8, 1.2, 0.8, W, -6.5, 11.4, 5.2), box(0.8, 1.2, 0.8, W, 6.5, 11.4, 5.2)], 20),
      M([cyl(0.7, 1, 10, K, 0, 5, 0), ico(5, W, 0, 12, 0, 1.2, 0.8, 1), ico(3.5, W, 3.5, 10, 1, 1, 0.8, 1), ico(3.5, W, -3.5, 10.5, -1, 1, 0.8, 1)], [], 12),
      M([box(1.2, 14, 1.2, K, -6, 7, 0), box(1.2, 14, 1.2, K, 6, 7, 0), box(17, 1.4, 1.6, D, 0, 14, 0), box(14, 0.9, 1.2, D, 0, 11.4, 0)], [box(15, 0.3, 0.3, W, 0, 14.9, 0.9)], 18),
    ];
    case "refinery": return [
      M([cyl(7, 7, 14, W, 0, 7, 0, 0, 0, 0, 14), sph(7, D, 0, 14, 0, 1, 0.35, 1, 14)], [cyl(7.2, 7.2, 0.6, W, 0, 10, 0, 0, 0, 0, 14)], 18),
      M([cyl(1.4, 2, 42, D, 0, 21, 0), box(4, 2, 4, K, 0, 10, 0)], [sph(1.8, W, 0, 43.5, 0), cyl(1.6, 1.6, 0.6, W, 0, 30, 0)], 8),
      M([cyl(1, 1, 30, K, 0, 6, 0, 0, 0, Math.PI / 2), box(1, 6, 1, K, -10, 3, 0), box(1, 6, 1, K, 10, 3, 0)], [], 32),
    ];
    case "lab": return [
      M([sph(12, W, 0, 0, 0, 1, 0.8, 1, 16), box(26, 3, 26, K, 0, 1, 0)], [cyl(12.3, 12.3, 0.6, W, 0, 3.2, 0, 0, 0, 0, 16)], 26),
      M([ico(3, W, 0, 9, 0, 0.8, 3, 0.8), ico(2, W, 3, 6, 1, 0.7, 2.2, 0.7), ico(1.8, D, -2.5, 5, -1, 0.7, 2, 0.7)], [ico(1, W, 0, 9, 0, 0.6, 2.2, 0.6)], 10),
      M([box(14, 20, 12, D, 0, 10, 0), cyl(2.5, 2.5, 8, W, -4, 24, 0), cyl(2.5, 2.5, 8, W, 4, 24, 0)], [box(14.4, 0.5, 12.4, W, 0, 20, 0), box(10, 1, 0.3, W, 0, 14, 6.1)], 16),
    ];
    case "volcano": return [
      M([cone(60, 70, K, 0, 35, 0, 0, 0, 0, 9)], [cone(9, 6, W, 0, 68, 0, Math.PI, 0, 0, 9)], 120),
      M([box(16, 14, 12, D, 0, 7, 0), cyl(2, 2.6, 16, K, 4, 22, 0)], [box(6, 5, 0.4, W, -2, 4, 6.1), sph(2.2, W, 4, 31, 0)], 18),
    ];
    case "clouds": return [
      M([ico(10, W, 0, 0, 0, 1.6, 0.7, 1), ico(8, W, 10, 2, 2, 1.3, 0.7, 1), ico(7, W, -10, 1, -2, 1.3, 0.7, 1), ico(6, D, 4, 5, 3, 1.2, 0.8, 1)], [], 40),
      M([sph(10, W, 0, 0, 0, 2.6, 1, 1, 14), box(8, 3, 4, K, 0, -10, 0), box(1, 7, 1, K, -4, -6, 0), box(1, 7, 1, K, 4, -6, 0)], [box(6, 1, 0.3, W, 0, -10, 2.1), sph(0.8, W, 26, 0, 0)], 56),
    ];
    case "pipes": return [
      M([cyl(4, 4, 70, D, 0, 18, 0, 0, 0, Math.PI / 2, 12), box(3, 18, 3, K, -20, 9, 0), box(3, 18, 3, K, 20, 9, 0)], [cyl(4.2, 4.2, 0.8, W, 0, 18, 0, 0, 0, Math.PI / 2, 12)], 70),
      M([cyl(6, 6, 22, W, 0, 11, 0, 0, 0, 0, 12), cyl(1.2, 1.2, 10, K, 0, 27, 0)], [cyl(6.2, 6.2, 0.7, W, 0, 7, 0, 0, 0, 0, 12), sph(1.2, W, 0, 32.5, 0)], 16),
    ];
    case "canopy": return [
      M([cyl(1.6, 2.6, 28, K, 0, 14, 0), ico(10, W, 0, 32, 0, 1.3, 0.8, 1.2), ico(7, D, 7, 27, 2, 1.1, 0.8, 1), ico(7, D, -7, 28, -2, 1.1, 0.8, 1)], [sph(0.5, W, 3, 22, 4), sph(0.5, W, -4, 25, 4), sph(0.4, W, 6, 30, 5)], 24),
      M([box(12, 26, 10, D, 0, 13, 0), box(8, 6, 8, K, 2, 29, 0, 0, 0, 0.2)], [box(6, 4, 0.3, W, -1, 18, 5.1)], 16),
    ];
    case "shards": return [
      M([ico(6, W, 0, 0, 0, 0.8, 2.2, 0.8)], [ico(2, W, 0, 0, 0, 0.6, 1.8, 0.6)], 14),
      M([box(5, 30, 5, D, 0, 15, 0)], [box(0.3, 28, 0.3, W, 0, 15, 2.6), box(5.4, 0.4, 5.4, W, 0, 30, 0)], 10),
      M([ico(4, W, 0, 0, 0, 1.4, 0.6, 1.2), ico(2.4, D, 3, 1, 1, 1, 0.6, 1)], [], 12),
    ];
    case "spires": return [
      M([box(10, 46, 10, W, 0, 23, 0), cone(7.5, 22, D, 0, 57, 0, 0, Math.PI / 4, 0, 4)], [box(0.5, 40, 0.3, W, 0, 23, 5.1), sph(1, W, 0, 69, 0)], 14),
      M([box(1, 26, 1, K, 0, 13, 0), box(7, 10, 0.3, D, 3.5, 21, 0)], [box(0.3, 9, 0.35, W, 6.8, 21, 0)], 10),
      M([box(24, 12, 12, D, 0, 6, 0), box(4, 6, 4, K, -9, 15, 0), box(4, 6, 4, K, 9, 15, 0), box(4, 6, 4, K, 0, 15, 0)], [box(24.4, 0.5, 12.4, W, 0, 12, 0)], 28),
    ];
  }
}

export class World {
  scene: THREE.Scene;
  region: Region = REGIONS[0];
  plats: Plat[] = [];
  private A = new THREE.Vector3(1, 0.4, 2); private P = new THREE.Vector3();
  private ground: THREE.Mesh; private groundU: Record<string, THREE.IUniform>;
  private floor: THREE.Mesh;
  private sky: THREE.Mesh; private skyU: Record<string, THREE.IUniform>;
  private far: THREE.InstancedMesh; private farU: Record<string, THREE.IUniform>; private farX: Float32Array; private farN: number; private farSpan = 1100;
  private decoS: THREE.InstancedMesh[] = []; private decoG: THREE.InstancedMesh[] = []; private decoX: number[][] = []; private decoSpan = 520; private decoMat: THREE.MeshStandardMaterial; private decoGlow: THREE.MeshBasicMaterial;
  private holo: THREE.InstancedMesh; private holoU: Record<string, THREE.IUniform>; private holoX: Float32Array; private nearSpan = 200;
  private pillars: THREE.InstancedMesh; private strips: THREE.InstancedMesh; private nearX: Float32Array;
  private lamps: THREE.Points; private lampX: Float32Array;
  private front: THREE.InstancedMesh; private frontX: Float32Array;
  private platBody: THREE.InstancedMesh; private platEdge: THREE.InstancedMesh; private platSpan = 264;
  private beams: THREE.Mesh[] = []; private beamMat: THREE.ShaderMaterial;
  private wx: { pts: THREE.Points; lines: THREE.LineSegments; pos: Float32Array; lp: Float32Array; vel: Float32Array; n: number; kind: Weather; mat: THREE.PointsMaterial };
  hemi: THREE.HemisphereLight; key: THREE.DirectionalLight; rim: THREE.DirectionalLight;
  private t = 0; private flashT = 0; private storm = false; private camX = 0; private hemiBase = 1;
  private solidMat: THREE.MeshStandardMaterial; private glowMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, private lite: boolean, shadows: boolean) {
    this.scene = scene;
    scene.fog = new THREE.Fog(0x000000, 60, 560);
    // ---- lights
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x202030, 1.05); scene.add(this.hemi);
    this.key = new THREE.DirectionalLight(0xffffff, 1.5); this.key.position.set(-14, 30, 26); scene.add(this.key); scene.add(this.key.target);
    if (shadows) { this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); const c = this.key.shadow.camera; c.left = -26; c.right = 26; c.top = 20; c.bottom = -12; c.near = 1; c.far = 90; this.key.shadow.bias = -0.0015; }
    this.rim = new THREE.DirectionalLight(0x5af0ff, 1.4); this.rim.position.set(10, 12, -30); scene.add(this.rim); scene.add(this.rim.target);
    // ---- sky
    this.skyU = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0.3, 0.35, -1).normalize() }, uSize: { value: 0.12 }, uStars: { value: 0.5 }, uT: { value: 0 }, uFlash: { value: 0 }, uRing: { value: 1 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 uTop, uMid, uLow, uGlow, uSun, uSunDir; uniform float uSize, uStars, uT, uFlash, uRing; varying vec3 vD;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vD); float y = d.y;
          vec3 col = y > 0.1 ? mix(uMid, uTop, smoothstep(0.1, 0.75, y)) : mix(uLow, uMid, smoothstep(-0.06, 0.1, y));
          col += uGlow * exp(-abs(y - 0.015) * 16.0) * 0.6;
          vec3 sp = floor(d * 340.0); float st = step(0.9968, h3(sp)) * smoothstep(0.08, 0.45, y) * uStars;
          col += vec3(st) * (0.55 + 0.45 * sin(uT * 2.0 + h3(sp) * 60.0));
          float ang = acos(clamp(dot(d, normalize(uSunDir)), -1.0, 1.0));
          float disc = 1.0 - smoothstep(uSize * 0.96, uSize, ang);
          float shade = 0.55 + 0.45 * clamp(dot(normalize(d - uSunDir), vec3(-0.6, 0.6, 0.0)) + 0.5, 0.0, 1.0);
          col = mix(col, uSun * shade, disc);
          col += uSun * exp(-max(0.0, ang - uSize) * 9.0) * 0.35;
          float ring = (1.0 - smoothstep(0.0, uSize * 0.09, abs(ang - uSize * 1.75))) * uRing * step(0.0, d.y - uSunDir.y * 0.98 + (d.x - uSunDir.x) * 0.35);
          col += uSun * ring * 0.55;
          col += uGlow * 0.14 * smoothstep(0.18, 0.6, y) * pow(0.5 + 0.5 * sin(d.x * 7.0 + uT * 0.15 + sin(d.z * 4.0 + uT * 0.1) * 2.0), 8.0);
          col += vec3(0.75, 0.8, 1.0) * uFlash;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);
    // ---- the far skyline: blocks with lit windows
    this.farN = lite ? 46 : 70;
    this.farU = { uBase: { value: new THREE.Color() }, uWin: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uLit: { value: 0.55 }, uT: { value: 0 }, uNear: { value: 180 }, uFar: { value: 900 } };
    const fg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const seeds = new Float32Array(this.farN); for (let i = 0; i < this.farN; i++) seeds[i] = hash(i + 3) * 100;
    fg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    this.far = new THREE.InstancedMesh(fg, new THREE.ShaderMaterial({
      uniforms: this.farU, fog: false,
      vertexShader: `attribute float aSeed; varying vec3 vW; varying vec3 vN; varying float vS; varying float vDist; varying float vTop;
        void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vS = aSeed;
          vTop = (modelMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 1.0)).y; vec4 mv = viewMatrix * wp; vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uBase, uWin, uFog, uEdge; uniform float uLit, uT, uNear, uFar; varying vec3 vW; varying vec3 vN; varying float vS; varying float vDist; varying float vTop;
        float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec3 N = normalize(vN); float dif = 0.45 + 0.55 * max(0.0, dot(N, normalize(vec3(-0.35, 0.55, 0.75))));
          vec3 col = uBase * dif;
          if (abs(N.y) < 0.5) {
            vec2 g = (abs(N.z) > 0.5 ? vW.xy : vW.zy) * vec2(0.42, 0.3);
            vec2 c = floor(g); vec2 f = fract(g);
            float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.24, f.y) * step(f.y, 0.7);
            float lit = step(uLit, hs(c + vS));
            float fl = 0.7 + 0.3 * sin(uT * 0.6 + hs(c * 1.3 + vS) * 40.0);
            col = mix(col, uWin * (0.45 + 0.75 * hs(c * 2.1 + vS)) * fl, win * lit);
            col += uEdge * (1.0 - smoothstep(0.0, 1.6, vTop - vW.y)) * 1.1;
          } else col += uEdge * 0.12;
          float fog = smoothstep(uNear, uFar, vDist);
          gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), this.farN);
    this.far.frustumCulled = false; scene.add(this.far);
    this.farX = new Float32Array(this.farN);
    // ---- the deco (middle distance)
    this.solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.1 });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.decoMat = this.solidMat; this.decoGlow = this.glowMat;
    // ---- the floor far below and behind the strip
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(3000, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x101018, roughness: 1 }));
    this.floor.position.set(0, -9, -440); scene.add(this.floor);
    // ---- the ground strip
    const C = lite ? 150 : 200, WID = 170, pos: number[] = [], kind: number[] = [], idx: number[] = [];
    for (let c = 0; c <= C; c++) {
      const x = -WID / 2 + (c / C) * WID;
      pos.push(x, 0, -9, x, 0, 3, x, 0, 3, x, 0, 3); kind.push(0, 1, 2, 3);
      if (c < C) { const a = c * 4, b = (c + 1) * 4; idx.push(a, a + 1, b, a + 1, b + 1, b, a + 2, a + 3, b + 2, a + 3, b + 3, b + 2); }
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 1));
    gg.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); gg.setIndex(idx);
    this.groundU = { uA: { value: this.A }, uP: { value: this.P }, uEdge: { value: new THREE.Color() }, uT: { value: 0 } };
    const gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.62 });
    gm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.groundU);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float kind; varying float vKind; varying vec3 vW; varying float vH;" + TERRAIN_GLSL)
        .replace("#include <beginnormal_vertex>", "float wx0 = (modelMatrix * vec4(position, 1.0)).x;\nvec3 objectNormal = kind < 1.5 ? normalize(vec3(-td(wx0), 1.0, 0.0)) : vec3(0.0, 0.0, 1.0);")
        .replace("#include <begin_vertex>", "vec3 transformed = vec3(position); float hh = th(wx0); transformed.y = kind > 2.5 ? hh - 30.0 : hh; vKind = kind; vH = hh; vW = vec3(wx0, transformed.y, position.z);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uEdge; uniform float uT; varying float vKind; varying vec3 vW; varying float vH;" + HEX_GLSL)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          if (vKind < 1.5) {
            float e = hexEdge(vW.xz * 0.5);
            float fade = smoothstep(-9.0, 1.0, vW.z);
            totalEmissiveRadiance += uEdge * (1.0 - smoothstep(0.0, 0.045, e)) * 0.32 * fade;
            totalEmissiveRadiance += uEdge * smoothstep(2.5, 3.0, vW.z) * 1.6;
            totalEmissiveRadiance += uEdge * smoothstep(1.6, 3.0, vW.z) * pow(0.5 + 0.5 * sin(vW.x * 0.3 - uT * 3.0), 10.0) * 0.9;
          } else {
            float dy = vW.y - vH;
            totalEmissiveRadiance += uEdge * smoothstep(-0.32, 0.0, dy) * 2.0;
            totalEmissiveRadiance += uEdge * (1.0 - smoothstep(0.0, 0.07, abs(dy + 1.4))) * 0.7;
            totalEmissiveRadiance += uEdge * step(0.965, fract(vW.x / 4.0)) * smoothstep(-14.0, -1.6, dy) * 0.35;
            diffuseColor.rgb *= 0.35 + 0.65 * smoothstep(-16.0, 0.0, dy);
          }`);
    };
    gm.customProgramCacheKey = () => "stick-ground";
    this.ground = new THREE.Mesh(gg, gm); this.ground.receiveShadow = true; this.ground.frustumCulled = false; scene.add(this.ground);
    // ---- near: holo panels, pillars with light strips, lamps
    const nh = lite ? 10 : 14;
    this.holoU = { uC: { value: new THREE.Color() }, uT: { value: 0 } };
    const hg = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const hs = new Float32Array(nh); for (let i = 0; i < nh; i++) hs[i] = hash(i * 7 + 1) * 10; hg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(hs, 1));
    this.holo = new THREE.InstancedMesh(hg, new THREE.ShaderMaterial({
      uniforms: this.holoU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
      vertexShader: "attribute float aSeed; varying vec2 vU; varying vec2 vS; varying float vSeed; void main(){ vU = uv; vSeed = aSeed; vS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 uC; uniform float uT; varying vec2 vU; varying vec2 vS; varying float vSeed;` + HEX_GLSL + `
        void main(){ vec2 p = vU * vS; float bx = min(min(p.x, vS.x - p.x), min(p.y, vS.y - p.y));
          float border = 1.0 - smoothstep(0.0, 0.12, bx); float hx = 1.0 - smoothstep(0.0, 0.05, hexEdge(p * 1.1));
          float scan = 0.5 + 0.5 * sin(p.y * 9.0 - uT * 3.0 + vSeed); float fl = 0.75 + 0.25 * sin(uT * 7.0 + vSeed * 5.0);
          float a = (border * 0.9 + hx * 0.22 + scan * 0.05) * fl * 0.55; gl_FragColor = vec4(uC * a, a); }`,
    }), nh);
    this.holo.frustumCulled = false; this.holo.renderOrder = 3; scene.add(this.holo); this.holoX = new Float32Array(nh);
    const np = lite ? 8 : 12;
    this.solidMat.color.set(0xffffff);
    this.pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x1a1e2a, roughness: 0.5, metalness: 0.5 }), np);
    this.strips = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), np * 2);
    this.pillars.frustumCulled = false; this.strips.frustumCulled = false; scene.add(this.pillars); scene.add(this.strips); this.nearX = new Float32Array(np);
    const nl = 12, lp = new Float32Array(nl * 3);
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(lp, 3));
    this.lamps = new THREE.Points(lg, new THREE.PointsMaterial({ map: glowTex(), size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: 0xffffff }));
    this.lamps.frustumCulled = false; scene.add(this.lamps); this.lampX = new Float32Array(nl);
    // ---- foreground pillars passing the camera
    this.front = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.8 }), 4);
    this.front.frustumCulled = false; scene.add(this.front); this.frontX = new Float32Array(4);
    // ---- platforms
    const npl = 12;
    this.platBody = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x20283a, roughness: 0.45, metalness: 0.5 }), npl);
    this.platEdge = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), npl);
    this.platBody.castShadow = true; this.platBody.receiveShadow = true; this.platBody.frustumCulled = false; this.platEdge.frustumCulled = false; scene.add(this.platBody); scene.add(this.platEdge);
    for (let i = 0; i < npl; i++) this.plats.push({ x: 0, y: 0, w: 4, on: false, slot: i, k: -9999 });
    // ---- searchlights
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false,
      vertexShader: "varying float vA; void main(){ vA = 1.0 - position.y / 220.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uC; varying float vA; void main(){ float a = pow(max(0.0, vA), 1.6) * 0.16; gl_FragColor = vec4(uC * a, a); }",
    });
    const bg = new THREE.ConeGeometry(16, 220, 16, 1, true).rotateX(Math.PI).translate(0, 110, 0);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(bg, this.beamMat); b.frustumCulled = false; b.renderOrder = 1; scene.add(b); this.beams.push(b); }
    // ---- weather
    const n = lite ? 260 : 520, wp = new Float32Array(n * 3), wl = new Float32Array(n * 6), wv = new Float32Array(n * 3);
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(wp, 3));
    const wm = new THREE.PointsMaterial({ map: glowTex(), size: 0.3, transparent: true, depthWrite: false, color: 0xffffff, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(wg, wm); pts.frustumCulled = false; scene.add(pts);
    const lgg = new THREE.BufferGeometry(); lgg.setAttribute("position", new THREE.BufferAttribute(wl, 3));
    const lines = new THREE.LineSegments(lgg, new THREE.LineBasicMaterial({ color: 0xa8c8ff, transparent: true, opacity: 0.4, depthWrite: false })); lines.frustumCulled = false; scene.add(lines);
    this.wx = { pts, lines, pos: wp, lp: wl, vel: wv, n, kind: "none", mat: wm };
  }

  // ---------------------------------------------------------------- terrain
  ground_(x: number) { const A = this.A, P = this.P; return A.x * Math.sin(x * 0.045 + P.x) + A.y * Math.sin(x * 0.11 + P.y) + A.z * Math.sin(x * 0.013 + P.z); }
  /** the height of the street under x */
  h = (x: number) => this.ground_(x);
  /** the platform top under x for something falling from prevY to y (or standing on it), or null */
  landOn(x: number, prevY: number, y: number) {
    for (const p of this.plats) {
      if (!p.on || x < p.x - p.w / 2 || x > p.x + p.w / 2) continue;
      if (prevY >= p.y - 0.02 && y <= p.y + 0.02) return p.y;
    }
    return null;
  }

  // ---------------------------------------------------------------- a stage
  setStage(plan: StagePlan) {
    const r = REGIONS.find((x) => x.id === plan.region) ?? REGIONS[0]; this.region = r;
    const R = rngOf(plan.seed);
    this.A.set(0.6 + R() * 1.0, 0.15 + R() * 0.35, 1 + R() * 2.2); this.P.set(R() * 6.28, R() * 6.28, R() * 6.28);
    const sky = moodSky(r, plan.mood);
    this.skyU.uTop.value.set(sky[0]); this.skyU.uMid.value.set(sky[1]); this.skyU.uLow.value.set(sky[2]); this.skyU.uGlow.value.set(sky[3]);
    this.skyU.uSun.value.set(r.accent).lerp(tc.set(sky[3]), 0.5);
    this.skyU.uSunDir.value.set(-0.5 + R(), 0.22 + R() * 0.25, -1).normalize();
    this.skyU.uSize.value = 0.07 + R() * 0.09; this.skyU.uRing.value = R() < 0.6 ? 1 : 0;
    this.skyU.uStars.value = plan.mood === "night" ? Math.max(0.6, r.stars) : plan.mood === "storm" ? 0 : r.stars;
    this.storm = plan.mood === "storm";
    const fog = tc.set(r.fog); if (plan.mood === "night") fog.multiplyScalar(0.6);
    (this.scene.fog as THREE.Fog).color.copy(fog);
    this.farU.uFog.value.copy(fog).lerp(tc.set(sky[2]), 0.5); this.farU.uBase.value.set(r.city[0]); this.farU.uWin.value.set(r.city[2]); this.farU.uEdge.value.set(r.edge).multiplyScalar(0.7);
    this.farU.uLit.value = plan.mood === "night" ? 0.4 : 0.58;
    this.groundU.uEdge.value.set(r.edge);
    (this.ground.material as THREE.MeshStandardMaterial).color.set(r.ground).multiplyScalar(0.7);
    (this.floor.material as THREE.MeshStandardMaterial).color.set(r.face).multiplyScalar(0.8);
    this.hemi.color.set(sky[1]).lerp(tc.set("#ffffff"), 0.5); this.hemi.groundColor.set(r.face); this.hemiBase = plan.mood === "night" ? 0.55 : 0.78; this.hemi.intensity = this.hemiBase;
    this.key.color.set(sky[3]).lerp(tc.set("#ffffff"), 0.6); this.key.intensity = plan.mood === "night" ? 1.1 : 1.5;
    this.rim.color.set(r.edge);
    this.holoU.uC.value.set(r.edge);
    this.beamMat.uniforms.uC.value.set(r.accent);
    for (const b of this.beams) b.visible = !this.lite && (r.skyline === "towers" || r.skyline === "rooftops" || r.skyline === "spires" || r.skyline === "server" || r.skyline === "clouds" || plan.mood === "night");
    (this.platEdge.material as THREE.MeshBasicMaterial).color.set(r.edge);
    (this.strips.material as THREE.MeshBasicMaterial).color.set(r.edge);
    (this.lamps.material as THREE.PointsMaterial).color.set(r.accent).lerp(tc.set("#ffffff"), 0.3);
    // the middle-distance landmarks for this skyline
    for (const m of [...this.decoS, ...this.decoG]) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.decoS = []; this.decoG = []; this.decoX = [];
    const ms = models(r.skyline), per = this.lite ? 5 : 7;
    for (let k = 0; k < ms.length; k++) {
      const s = new THREE.InstancedMesh(ms[k].solid, this.decoMat, per), g = new THREE.InstancedMesh(ms[k].glow, this.decoGlow, per);
      s.frustumCulled = false; g.frustumCulled = false;
      for (let i = 0; i < per; i++) { s.setColorAt(i, tc.set(r.city[1])); g.setColorAt(i, tc.set(i % 3 === 2 ? r.accent : r.edge)); }
      this.scene.add(s); this.scene.add(g); this.decoS.push(s); this.decoG.push(g); this.decoX.push(new Array(per).fill(NaN));
    }
    if (r.skyline === "clouds" || r.skyline === "pagoda") for (const s of this.decoS) for (let i = 0; i < per; i++) s.setColorAt(i, tc.set(r.skyline === "clouds" ? "#E8F0FF" : i % 2 ? "#FFB8D0" : r.city[1]));
    for (const s of this.decoS) s.instanceColor!.needsUpdate = true;
    for (const g of this.decoG) g.instanceColor!.needsUpdate = true;
    // reset the recycling so everything is placed fresh around the camera
    this.farX.fill(NaN); this.holoX.fill(NaN); this.nearX.fill(NaN); this.lampX.fill(NaN); this.frontX.fill(NaN);
    for (const p of this.plats) p.k = -9999;
    this.setWeather(r.weather, plan.mood);
  }
  private setWeather(kind: Weather, mood: string) {
    const w = this.wx; w.kind = mood === "storm" && kind === "none" ? "rain" : kind;
    w.lines.visible = w.kind === "rain"; w.pts.visible = w.kind !== "rain" && w.kind !== "none";
    const col: Record<Weather, number> = { none: 0xffffff, rain: 0xffffff, snow: 0xf0f8ff, ash: 0x8a8080, petals: 0xffa8c8, embers: 0xff8a3a, spores: 0x9aff8a, sand: 0xe8c08a, glitch: 0xd08aff, data: 0x6affb0 };
    w.mat.color.setHex(col[w.kind]); w.mat.size = w.kind === "petals" ? 0.5 : w.kind === "snow" ? 0.32 : w.kind === "data" || w.kind === "glitch" ? 0.4 : 0.26;
    w.mat.map = w.kind === "petals" ? petalTex() : glowTex(); w.mat.blending = w.kind === "ash" || w.kind === "sand" || w.kind === "petals" ? THREE.NormalBlending : THREE.AdditiveBlending; w.mat.needsUpdate = true;
    for (let i = 0; i < w.n; i++) { w.pos[i * 3] = NaN; w.pos[i * 3 + 1] = NaN; }
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, camX: number, camY: number, cam: THREE.Camera) {
    this.t += dt; this.camX = camX;
    this.skyU.uT.value = this.t; this.farU.uT.value = this.t; this.groundU.uT.value = this.t; this.holoU.uT.value = this.t;
    this.sky.position.copy(cam.position);
    this.ground.position.x = Math.round(camX / 0.85) * 0.85;
    this.floor.position.x = camX;
    this.key.position.set(camX - 14, camY + 30, 26); this.key.target.position.set(camX, camY, 0);
    this.rim.position.set(camX + 10, camY + 12, -30); this.rim.target.position.set(camX, camY, 0);
    // lightning in storms
    if (this.storm) { this.flashT -= dt; if (this.flashT < -4 - Math.random() * 8) this.flashT = 0.35; }
    const fl = this.flashT > 0 ? Math.max(0, Math.sin(this.flashT * 40)) * this.flashT * 1.6 : 0;
    this.skyU.uFlash.value = fl; this.hemi.intensity = this.hemiBase + fl * 0.9;
    this.recycle(camX);
    // searchlights sweep
    for (let i = 0; i < this.beams.length; i++) { const b = this.beams[i]; b.position.set(camX - 120 + i * 120 + Math.sin(this.t * 0.05 + i) * 30, -10, -170 - i * 30); b.rotation.z = Math.sin(this.t * 0.35 + i * 2.1) * 0.5; }
    this.weather(dt, camX, camY);
  }
  private recycle(camX: number) {
    // far blocks
    let dirty = false;
    const r = this.region, sk = r.skyline;
    const dense = sk === "server" ? 1.3 : sk === "clouds" || sk === "volcano" ? 0.55 : sk === "pagoda" || sk === "canopy" ? 0.7 : 1;
    for (let i = 0; i < this.farN; i++) {
      let x = this.farX[i];
      const half = this.farSpan / 2;
      if (Number.isNaN(x)) x = camX - half + (i / this.farN) * this.farSpan;
      else if (x < camX - half) x += this.farSpan; else if (x > camX + half) x -= this.farSpan; else continue;
      this.farX[i] = x; dirty = true;
      const k = Math.floor(x / this.farSpan * 100) + i * 31, h0 = hash(k), h1 = hash(k + 7), h2 = hash(k + 13);
      const tall = sk === "spires" ? 1.3 : sk === "server" ? 0.55 : sk === "rooftops" ? 0.7 : sk === "clouds" ? 0.35 : 1;
      const w = (sk === "server" ? 40 : sk === "spires" ? 16 : 26) * (0.6 + h1 * 0.9), hgt = (40 + h0 * h0 * 190) * tall, z = -300 - h2 * 140;
      const show = hash(k + 21) < dense;
      m4.compose(pp.set(x, -30, z), qq.identity(), ss.set(show ? w : 0, show ? hgt + 30 : 0, w * (0.6 + h2 * 0.6)));
      this.far.setMatrixAt(i, m4);
    }
    if (dirty) this.far.instanceMatrix.needsUpdate = true;
    // middle landmarks
    for (let k = 0; k < this.decoS.length; k++) {
      const S = this.decoS[k], Gm = this.decoG[k], X = this.decoX[k], per = X.length;
      let d = false;
      for (let i = 0; i < per; i++) {
        let x = X[i]; const half = this.decoSpan / 2;
        if (Number.isNaN(x)) x = camX - half + ((i + k / this.decoS.length) / per) * this.decoSpan;
        else if (x < camX - half) x += this.decoSpan; else if (x > camX + half) x -= this.decoSpan; else continue;
        X[i] = x; d = true;
        const hk = Math.floor(x * 0.37) + k * 101 + i * 7, s = 0.8 + hash(hk) * 0.6;
        const zz = sk === "volcano" && k === 0 ? -260 - hash(hk + 3) * 60 : sk === "clouds" ? -100 - hash(hk + 3) * 80 : -80 - hash(hk + 3) * 70;
        const yy = sk === "clouds" ? 4 + hash(hk + 5) * 30 + (k === 1 ? 20 : 0) : sk === "shards" ? 6 + hash(hk + 5) * 34 : -6;
        qq.setFromEuler(ee.set(0, (hash(hk + 9) - 0.5) * 0.6, sk === "shards" ? (hash(hk + 11) - 0.5) * 0.8 : 0));
        m4.compose(pp.set(x + (hash(hk + 2) - 0.5) * 30, yy, zz), qq, ss.set(s, s, s));
        S.setMatrixAt(i, m4); Gm.setMatrixAt(i, m4);
      }
      if (d) { S.instanceMatrix.needsUpdate = true; Gm.instanceMatrix.needsUpdate = true; }
    }
    // near: holo panels, pillars + strips, lamps
    const H = this.h;
    let hd = false;
    for (let i = 0; i < this.holoX.length; i++) {
      let x = this.holoX[i]; const half = this.nearSpan / 2;
      if (Number.isNaN(x)) x = camX - half + (i / this.holoX.length) * this.nearSpan; else if (x < camX - half) x += this.nearSpan; else if (x > camX + half) x -= this.nearSpan; else continue;
      this.holoX[i] = x; hd = true;
      const hk = Math.floor(x) + i * 13, w = 5 + hash(hk) * 7, hh = 3 + hash(hk + 1) * 5, z = -18 - hash(hk + 2) * 8;
      m4.compose(pp.set(x, H(x) + 2.5 + hash(hk + 3) * 8, z), qq.identity(), ss.set(w, hh, 1));
      this.holo.setMatrixAt(i, m4);
    }
    if (hd) this.holo.instanceMatrix.needsUpdate = true;
    let nd = false;
    for (let i = 0; i < this.nearX.length; i++) {
      let x = this.nearX[i]; const half = this.nearSpan / 2;
      if (Number.isNaN(x)) x = camX - half + (i / this.nearX.length) * this.nearSpan + 6; else if (x < camX - half) x += this.nearSpan; else if (x > camX + half) x -= this.nearSpan; else continue;
      this.nearX[i] = x; nd = true;
      const hk = Math.floor(x) + i * 17, w = 0.9 + hash(hk) * 1.2, hh = 9 + hash(hk + 1) * 14, z = -13 - hash(hk + 2) * 6, y = H(x) - 4;
      m4.compose(pp.set(x, y, z), qq.identity(), ss.set(w, hh, w)); this.pillars.setMatrixAt(i, m4);
      m4.compose(pp.set(x - w * 0.5 - 0.05, y, z + w * 0.5), qq.identity(), ss.set(0.12, hh * 0.92, 0.12)); this.strips.setMatrixAt(i * 2, m4);
      m4.compose(pp.set(x + w * 0.5 + 0.05, y, z + w * 0.5), qq.identity(), ss.set(0.12, hh * 0.92, 0.12)); this.strips.setMatrixAt(i * 2 + 1, m4);
    }
    if (nd) { this.pillars.instanceMatrix.needsUpdate = true; this.strips.instanceMatrix.needsUpdate = true; }
    const LP = (this.lamps.geometry.attributes.position as THREE.BufferAttribute);
    let ld = false;
    for (let i = 0; i < this.lampX.length; i++) {
      let x = this.lampX[i]; const half = 120;
      if (Number.isNaN(x)) x = camX - half + (i / this.lampX.length) * 240; else if (x < camX - half) x += 240; else if (x > camX + half) x -= 240; else continue;
      this.lampX[i] = x; ld = true;
      LP.setXYZ(i, x, H(x) + 5.5, -7.5);
    }
    if (ld) LP.needsUpdate = true;
    let fd = false;
    for (let i = 0; i < 4; i++) {
      let x = this.frontX[i]; const half = 90;
      if (Number.isNaN(x)) x = camX - half + i * 45 + 20; else if (x < camX - half) x += 180; else if (x > camX + half) x -= 180; else continue;
      this.frontX[i] = x; fd = true;
      const hk = Math.floor(x) + i * 29, show = hash(hk) < 0.35;
      m4.compose(pp.set(x, H(x) - 10, 10 + hash(hk + 1) * 3), qq.identity(), ss.set(show ? 0.6 + hash(hk + 2) * 0.6 : 0, 40, show ? 0.6 : 0)); this.front.setMatrixAt(i, m4);
    }
    if (fd) this.front.instanceMatrix.needsUpdate = true;
    // platforms: slot k covers [k*22, k*22+22)
    let pd = false;
    const base = Math.floor(camX / 22) - 6;
    for (let j = 0; j < this.plats.length; j++) {
      const k = base + j, slot = ((k % this.plats.length) + this.plats.length) % this.plats.length, p = this.plats[slot];
      if (p.k === k) continue;
      p.k = k; pd = true;
      const hx = hash(k * 3.1 + 0.7);
      p.on = hash(k * 1.7 + 2.2) > 0.42 && k !== 0;
      p.w = 3.4 + hash(k * 5.3) * 3.2; p.x = k * 22 + 5 + hx * 12; p.y = this.h(p.x) + 2.9 + hash(k * 2.9 + 1) * 2.2;
      m4.compose(pp.set(p.x, p.y - 0.3, -0.2), qq.identity(), ss.set(p.on ? p.w : 0, 0.6, p.on ? 2.6 : 0)); this.platBody.setMatrixAt(slot, m4);
      m4.compose(pp.set(p.x, p.y - 0.05, 1.12), qq.identity(), ss.set(p.on ? p.w : 0, 0.1, p.on ? 0.1 : 0)); this.platEdge.setMatrixAt(slot, m4);
    }
    if (pd) { this.platBody.instanceMatrix.needsUpdate = true; this.platEdge.instanceMatrix.needsUpdate = true; }
  }
  private weather(dt: number, camX: number, camY: number) {
    const w = this.wx; if (w.kind === "none") return;
    const P = w.pos, V = w.vel, n = w.n, rain = w.kind === "rain";
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      if (Number.isNaN(P[j]) || P[j] < camX - 34 || P[j] > camX + 34 || P[j + 1] < camY - 8) {
        const fresh = Number.isNaN(P[j]) || Number.isNaN(P[j + 1]);
        P[j] = camX + (Math.random() - 0.5) * 66; P[j + 1] = camY + (fresh ? Math.random() * 30 : 18 + Math.random() * 10) - 4; P[j + 2] = -14 + Math.random() * 22;
        const k = w.kind;
        V[j] = k === "rain" ? -3 : k === "sand" ? 7 + Math.random() * 4 : k === "petals" ? 1.2 + Math.random() : (Math.random() - 0.5) * 1.2;
        V[j + 1] = k === "rain" ? -34 - Math.random() * 8 : k === "embers" || k === "spores" ? 0.6 + Math.random() * 1.4 : k === "snow" ? -1.4 - Math.random() : k === "data" ? -4 - Math.random() * 4 : k === "glitch" ? 0 : -1 - Math.random() * 1.5;
        V[j + 2] = 0;
        if (k === "embers" || k === "spores") P[j + 1] = camY - 6 + Math.random() * 6;
      }
      const sw = w.kind === "snow" || w.kind === "petals" ? Math.sin(this.t * 1.4 + i) * 0.8 : 0;
      P[j] += (V[j] + sw) * dt; P[j + 1] += V[j + 1] * dt;
      if ((w.kind === "embers" || w.kind === "spores") && P[j + 1] > camY + 24) P[j + 1] = camY - 8.5;
      if (w.kind === "glitch" && Math.random() < dt * 0.6) P[j] = NaN;
      if (rain) { const l = i * 6; w.lp[l] = P[j]; w.lp[l + 1] = P[j + 1]; w.lp[l + 2] = P[j + 2]; w.lp[l + 3] = P[j] - V[j] * 0.03; w.lp[l + 4] = P[j + 1] - V[j + 1] * 0.03; w.lp[l + 5] = P[j + 2]; }
    }
    if (rain) (w.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    else (w.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  /** a lightning flash (also used for big blasts) */
  flash(k = 0.35) { this.flashT = Math.max(this.flashT, k); }
  dispose() {
    for (const m of [...this.decoS, ...this.decoG]) { m.geometry.dispose(); m.dispose(); }
    for (const o of [this.ground, this.floor, this.sky]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    for (const m of [this.far, this.holo, this.pillars, this.strips, this.front, this.platBody, this.platEdge]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    this.lamps.geometry.dispose(); (this.lamps.material as THREE.Material).dispose();
    this.beams[0]?.geometry.dispose(); this.beamMat.dispose();
    this.wx.pts.geometry.dispose(); this.wx.mat.dispose(); this.wx.lines.geometry.dispose(); (this.wx.lines.material as THREE.Material).dispose();
    this.solidMat.dispose(); this.glowMat.dispose();
  }
  get x() { return this.camX; }
}
function rngOf(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
