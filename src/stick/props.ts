// Stickman Neonstrike's things on the street, drawn as instanced meshes that are refilled every frame: bullets, rockets,
// beams and laser sights (one stretched glowing box each), gems, hearts, medkits, power orbs and bomb packs, the red
// warning marks on the ground, the laser walls of a lockdown, hostage cages, reactor pylons, the data core, the exit
// portal, crates and explosive barrels, attack drones, and the two machine bosses — the walking mech and the segmented
// wyrm. Nothing is allocated per frame.
import * as THREE from "three";
import { box, cyl, sph, ico, tor, merge, type G } from "./art/kit";

const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), pp = new THREE.Vector3(), ss = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), tc = new THREE.Color();

class Pool {
  mesh: THREE.InstancedMesh; n = 0;
  constructor(scene: THREE.Scene, g: G, mat: THREE.Material, cap: number, color = false, shadow = false) {
    this.mesh = new THREE.InstancedMesh(g, mat, cap); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = shadow;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (color) { this.mesh.setColorAt(0, tc.setRGB(1, 1, 1)); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage); }
    scene.add(this.mesh);
  }
  put(m: THREE.Matrix4, c?: THREE.Color) { if (this.n >= this.mesh.instanceMatrix.count) return; this.mesh.setMatrixAt(this.n, m); if (c && this.mesh.instanceColor) this.mesh.setColorAt(this.n, c); this.n++; }
  end() { this.mesh.count = this.n; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; } this.n = 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}

export class Props {
  private beams: Pool; private gems: Pool; private hearts: Pool; private kits: Pool; private orbs: Pool; private packs: Pool; private warns: Pool;
  private walls: Pool; private cagesS: Pool; private cagesG: Pool; private pylS: Pool; private pylG: Pool; private cores: Pool; private rings: Pool; private portals: Pool; private discs: Pool;
  private crates: Pool; private crateG: Pool; private barrels: Pool; private droneS: Pool; private droneG: Pool; private segS: Pool; private segG: Pool;
  mech: THREE.Group; private mechParts: Record<string, THREE.Object3D> = {};
  private add: THREE.MeshBasicMaterial; private flat: THREE.MeshBasicMaterial; private solid: THREE.MeshStandardMaterial; private plain: THREE.MeshStandardMaterial; private mechMat: THREE.MeshStandardMaterial;
  private wallMat: THREE.ShaderMaterial; private discMat: THREE.ShaderMaterial; private warnMat: THREE.MeshBasicMaterial;
  edge = new THREE.Color(0x5af0ff); accent = new THREE.Color(0xff4ad8);

  constructor(scene: THREE.Scene) {
    this.add = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.solid = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.5, metalness: 0.3 });
    this.plain = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35 });
    this.mechMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.45, metalness: 0.45 });
    this.warnMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const cube = () => new THREE.BoxGeometry(1, 1, 1);
    this.beams = new Pool(scene, cube(), this.add, 420, true);
    this.beams.mesh.renderOrder = 6;
    this.gems = new Pool(scene, new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 180, true);
    this.hearts = new Pool(scene, merge([sph(0.2, "#FF3A5A", -0.13, 0.08, 0), sph(0.2, "#FF3A5A", 0.13, 0.08, 0), cyl(0.0, 0.3, 0.34, "#FF3A5A", 0, -0.13, 0, Math.PI, 0, 0, 4)]), this.flat, 12);
    this.kits = new Pool(scene, merge([box(0.62, 0.46, 0.3, "#F4F8FF"), box(0.34, 0.1, 0.32, "#FF3A4A"), box(0.1, 0.34, 0.32, "#FF3A4A")]), this.flat, 10);
    this.orbs = new Pool(scene, new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 12, true);
    this.packs = new Pool(scene, merge([ico(0.26, "#2A3040", 0, 0, 0, 1, 1, 1, 1), tor(0.27, 0.05, "#FFD04A", 0, 0, 0, Math.PI / 2, 0, 0, 12), box(0.06, 0.16, 0.06, "#FFD04A", 0, 0.3, 0)]), this.flat, 8);
    this.warns = new Pool(scene, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.warnMat, 24, true);
    this.warns.mesh.renderOrder = 2;
    this.wallMat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(0xff3a6a) }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uC; uniform float uT; varying vec2 vU; void main(){ float bars = pow(0.5 + 0.5 * sin(vU.x * 40.0 + uT * 3.0), 6.0); float scan = 0.5 + 0.5 * sin(vU.y * 60.0 - uT * 9.0); float edge = 1.0 - smoothstep(0.0, 0.1, min(vU.x, 1.0 - vU.x)); float a = (0.18 + bars * 0.35 + scan * 0.08 + edge * 0.6) * (1.0 - vU.y * 0.55); gl_FragColor = vec4(uC * a, a); }",
    });
    this.walls = new Pool(scene, new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0, 0.5, 0), this.wallMat, 4);
    this.walls.mesh.renderOrder = 4;
    // the hostage cage: a frame of bars, and glowing bars
    const bars: G[] = [box(2.2, 0.18, 1.6, "#3A4250", 0, 0.09, 0), box(2.2, 0.18, 1.6, "#3A4250", 0, 2.6, 0)];
    const glowBars: G[] = [];
    for (let i = 0; i < 6; i++) glowBars.push(box(0.07, 2.4, 0.07, "#ffffff", -0.95 + i * 0.38, 1.35, 0.75));
    for (const x of [-1.05, 1.05]) for (const z of [-0.75, 0.75]) bars.push(box(0.16, 2.6, 0.16, "#4A5262", x, 1.3, z));
    this.cagesS = new Pool(scene, merge(bars), this.solid, 8, false, true);
    this.cagesG = new Pool(scene, merge(glowBars), this.add, 8, true);
    // the reactor pylon
    this.pylS = new Pool(scene, merge([cyl(0.9, 1.2, 0.8, "#2A3040", 0, 0.4, 0, 0, 0, 0, 8), cyl(0.35, 0.45, 4.2, "#3A4252", 0, 2.6, 0, 0, 0, 0, 8), cyl(0.9, 0.7, 0.5, "#2A3040", 0, 4.9, 0, 0, 0, 0, 8)]), this.solid, 8, false, true);
    this.pylG = new Pool(scene, merge([sph(0.55, "#ffffff", 0, 3.0, 0, 1, 1.4, 1, 12), tor(0.75, 0.06, "#ffffff", 0, 1.6, 0, Math.PI / 2, 0, 0, 14), tor(0.75, 0.06, "#ffffff", 0, 4.4, 0, Math.PI / 2, 0, 0, 14)]), this.add, 8, true);
    // the data core
    const oct: G = new THREE.OctahedronGeometry(1.1, 0).scale(1, 1.6, 1).translate(0, 3.4, 0);
    const on = oct.attributes.position.count;
    oct.setAttribute("color", new THREE.BufferAttribute(new Float32Array(on * 3).fill(1), 3)); oct.setAttribute("paint", new THREE.BufferAttribute(new Float32Array(on), 1)); oct.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(on * 2), 2));
    this.cores = new Pool(scene, merge([oct, cyl(1.6, 2, 0.8, "#3A4252", 0, 0.4, 0, 0, 0, 0, 10)]), this.flat, 2, true);
    this.rings = new Pool(scene, new THREE.TorusGeometry(1.8, 0.07, 6, 32), this.add, 6, true);
    // the exit portal: a ring and a swirling disc
    this.portals = new Pool(scene, new THREE.TorusGeometry(2.2, 0.22, 8, 40), this.add, 2, true);
    this.discMat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color() }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: "varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uC; uniform float uT; varying vec2 vU; void main(){ float r = length(vU); float a = atan(vU.y, vU.x); float sw = 0.5 + 0.5 * sin(a * 5.0 + r * 12.0 - uT * 6.0); float k = (1.0 - smoothstep(0.7, 1.0, r)) * (0.35 + sw * 0.5) + (1.0 - smoothstep(0.0, 0.5, r)) * 0.6; gl_FragColor = vec4(uC * k, k); }",
    });
    this.discs = new Pool(scene, new THREE.PlaneGeometry(4.2, 4.2), this.discMat, 2);
    // crates and barrels
    this.crates = new Pool(scene, merge([box(1.3, 1.3, 1.3, "#3A4458", 0, 0.65, 0), box(1.36, 0.14, 1.36, "#262E3E", 0, 1.26, 0), box(1.36, 0.14, 1.36, "#262E3E", 0, 0.06, 0)]), this.solid, 10, false, true);
    this.crateG = new Pool(scene, merge([box(1.0, 0.08, 0.04, "#ffffff", 0, 0.65, 0.67), box(0.08, 1.0, 0.04, "#ffffff", 0, 0.65, 0.67)]), this.add, 10, true);
    this.barrels = new Pool(scene, merge([cyl(0.5, 0.5, 1.3, "#C8283A", 0, 0.65, 0, 0, 0, 0, 12), cyl(0.52, 0.52, 0.14, "#FFD04A", 0, 0.9, 0, 0, 0, 0, 12), cyl(0.52, 0.52, 0.14, "#FFD04A", 0, 0.35, 0, 0, 0, 0, 12), cyl(0.2, 0.2, 0.12, "#2A2A2A", 0, 1.34, 0)]), this.solid, 8, false, true);
    // attack drones
    this.droneS = new Pool(scene, merge([ico(0.45, "#2A3040", 0, 0, 0, 1.2, 0.8, 1.2, 1), box(1.5, 0.08, 0.16, "#3A4252", 0, 0.2, 0), cyl(0.28, 0.28, 0.05, "#5A6272", 0.75, 0.26, 0, 0, 0, 0, 10), cyl(0.28, 0.28, 0.05, "#5A6272", -0.75, 0.26, 0, 0, 0, 0, 10)]), this.solid, 16, false, true);
    this.droneG = new Pool(scene, merge([tor(0.38, 0.05, "#ffffff", 0, 0, 0.1, 0, 0, 0, 12), sph(0.12, "#ffffff", 0.42, -0.05, 0)]), this.add, 16, true);
    // wyrm segments
    this.segS = new Pool(scene, merge([ico(1, "#2A2238", 0, 0, 0, 1, 1, 1, 1), box(0.2, 0.9, 0.2, "#4A3A62", 0, 1.0, 0)]), this.solid, 24, true, true);
    this.segG = new Pool(scene, merge([tor(1.02, 0.08, "#ffffff", 0, 0, 0, 0, Math.PI / 2, 0, 16), sph(0.16, "#ffffff", 0.75, 0.35, 0.55), sph(0.16, "#ffffff", 0.75, 0.35, -0.55)]), this.add, 24, true);
    // the mech walker
    this.mech = new THREE.Group(); this.mech.visible = false; scene.add(this.mech);
    const part = (name: string, g: G, mat: THREE.Material, parent: THREE.Object3D = this.mech) => { const m = new THREE.Mesh(g, mat === this.solid ? this.mechMat : mat); m.castShadow = mat === this.solid; parent.add(m); this.mechParts[name] = m; return m; };
    const hipL = new THREE.Group(), hipR = new THREE.Group(); this.mech.add(hipL); this.mech.add(hipR); hipL.position.set(0, 4.2, -0.9); hipR.position.set(0, 4.2, 0.9); this.mechParts.hipL = hipL; this.mechParts.hipR = hipR;
    for (const [h, s] of [[hipL, "L"], [hipR, "R"]] as const) {
      part("thigh" + s, merge([box(0.7, 2.4, 0.7, "#3A4252", 0, -1.2, 0)]), this.solid, h);
      const knee = new THREE.Group(); knee.position.set(0, -2.4, 0); h.add(knee); this.mechParts["knee" + s] = knee;
      part("shin" + s, merge([box(0.6, 2.0, 0.6, "#2A3040", 0, -1.0, 0), box(1.5, 0.3, 1.0, "#2A3040", 0.3, -2.0, 0)]), this.solid, knee);
    }
    part("body", merge([box(4.2, 2.4, 3.2, "#3A4252", 0, 5.4, 0), box(2.4, 1.2, 2.6, "#2A3040", -0.6, 7.0, 0), box(3.2, 0.7, 0.7, "#2A3040", 1.9, 5.6, 1.9), box(3.2, 0.7, 0.7, "#2A3040", 1.9, 5.6, -1.9)]), this.solid);
    part("eye", merge([box(1.0, 0.35, 2.7, "#ffffff", 0.2, 7.1, 0), box(0.2, 0.3, 0.3, "#ffffff", 3.55, 5.6, 1.9), box(0.2, 0.3, 0.3, "#ffffff", 3.55, 5.6, -1.9)]), this.add);
  }
  setTheme(edge: string, accent: string) { this.edge.set(edge); this.accent.set(accent); this.wallMat.uniforms.uC.value.set(accent); this.discMat.uniforms.uC.value.set(edge); }
  tick(t: number) { this.wallMat.uniforms.uT.value = t; this.discMat.uniforms.uT.value = t; }

  /** a stretched glowing box from (x0,y0) to (x1,y1) at depth z: bullets, beams, laser sights */
  beam(x0: number, y0: number, x1: number, y1: number, thick: number, c: THREE.Color, z = 0.2) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy) || 0.01;
    qq.setFromAxisAngle(Z, Math.atan2(dy, dx));
    m4.compose(pp.set((x0 + x1) / 2, (y0 + y1) / 2, z), qq, ss.set(len, thick, thick)); this.beams.put(m4, c);
  }
  gem(x: number, y: number, t: number, c: THREE.Color) { qq.setFromEuler(ee.set(0, t * 3, 0)); m4.compose(pp.set(x, y, 0.3), qq, ss.set(1, 1.4, 1)); this.gems.put(m4, c); }
  heart(x: number, y: number, t: number) { qq.setFromEuler(ee.set(0, t * 2.4, 0)); m4.compose(pp.set(x, y, 0.3), qq, ss.set(1.3, 1.3, 1.3)); this.hearts.put(m4); }
  medkit(x: number, y: number, t: number) { qq.setFromEuler(ee.set(0, Math.sin(t * 2) * 0.6, 0)); m4.compose(pp.set(x, y, 0.3), qq, ss.set(1, 1, 1)); this.kits.put(m4); }
  orb(x: number, y: number, t: number, c: THREE.Color) { const s = 1 + Math.sin(t * 6) * 0.12; m4.compose(pp.set(x, y, 0.3), qq.identity(), ss.set(s, s, s)); this.orbs.put(m4, c); }
  pack(x: number, y: number, t: number) { qq.setFromEuler(ee.set(0, t * 2, 0)); m4.compose(pp.set(x, y, 0.3), qq, ss.set(1.2, 1.2, 1.2)); this.packs.put(m4); }
  warn(x: number, y: number, w: number, a: number, c: THREE.Color) { m4.compose(pp.set(x, y + 0.06, 0.2), qq.identity(), ss.set(w, 1, 3.2)); this.warns.put(m4, tc.copy(c).multiplyScalar(a)); }
  wall(x: number, y: number, h: number) { m4.compose(pp.set(x, y - 1, 0), qq.identity(), ss.set(1, h, 7)); this.walls.put(m4); }
  cage(x: number, y: number, hit: number) { m4.compose(pp.set(x, y, 0), qq.identity(), ss.set(1, 1, 1)); this.cagesS.put(m4); this.cagesG.put(m4, tc.copy(this.edge).lerp(WHITE, hit)); }
  pylon(x: number, y: number, t: number, hit: number) {
    m4.compose(pp.set(x, y, -0.8), qq.identity(), ss.set(1, 1, 1)); this.pylS.put(m4);
    qq.setFromEuler(ee.set(0, t * 2, 0)); m4.compose(pp.set(x, y, -0.8), qq, ss.set(1, 1, 1)); this.pylG.put(m4, tc.copy(this.accent).lerp(WHITE, hit).multiplyScalar(0.8 + Math.sin(t * 5) * 0.2));
  }
  core(x: number, y: number, t: number, hp: number) {
    qq.setFromEuler(ee.set(0, t * 1.2, 0)); m4.compose(pp.set(x, y, -0.6), qq, ss.set(1, 1, 1)); this.cores.put(m4, tc.copy(this.edge).lerp(RED, 1 - hp));
    for (let i = 0; i < 2; i++) { qq.setFromEuler(ee.set(Math.PI / 2 + Math.sin(t + i) * 0.4, t * (i ? -1.5 : 1.1), 0)); m4.compose(pp.set(x, y + 3.4, -0.6), qq, ss.set(1 + i * 0.3, 1 + i * 0.3, 1)); this.rings.put(m4, tc.copy(this.edge).multiplyScalar(0.8)); }
  }
  portal(x: number, y: number, t: number, s: number) {
    qq.setFromEuler(ee.set(0, 0, t * 0.8)); m4.compose(pp.set(x, y + 2.4, 0), qq, ss.set(s, s, s)); this.portals.put(m4, tc.copy(this.edge).multiplyScalar(1.3));
    m4.compose(pp.set(x, y + 2.4, -0.05), qq.identity(), ss.set(s, s, s)); this.discs.put(m4);
  }
  crate(x: number, y: number, hit: number) { m4.compose(pp.set(x, y, -0.4), qq.identity(), ss.set(1, 1, 1)); this.crates.put(m4); this.crateG.put(m4, tc.copy(this.edge).lerp(WHITE, hit)); }
  barrel(x: number, y: number, hit: number) { m4.compose(pp.set(x, y, -0.4), qq.identity(), ss.set(1 + hit * 0.1, 1, 1 + hit * 0.1)); this.barrels.put(m4); }
  drone(x: number, y: number, t: number, face: number, c: THREE.Color) {
    qq.setFromEuler(ee.set(Math.sin(t * 3) * 0.15, face > 0 ? 0 : Math.PI, Math.sin(t * 2) * 0.1)); m4.compose(pp.set(x, y, 0), qq, ss.set(1, 1, 1));
    this.droneS.put(m4); this.droneG.put(m4, c);
  }
  seg(x: number, y: number, s: number, ang: number, c: THREE.Color, body: THREE.Color) {
    qq.setFromAxisAngle(Z, ang); m4.compose(pp.set(x, y, 0), qq, ss.set(s, s, s)); this.segS.put(m4, body); this.segG.put(m4, c);
  }
  /** pose the mech: where it stands, which way it faces, the walk phase and a crouch */
  setMech(on: boolean, x = 0, y = 0, face = 1, walk = 0, crouch = 0, flash = 0) {
    this.mech.visible = on; if (!on) return;
    this.mech.position.set(x, y - crouch * 0.8, 0); this.mech.rotation.y = face > 0 ? 0 : Math.PI; this.mech.scale.setScalar(1.15);
    const P = this.mechParts, s = Math.sin(walk), c = Math.cos(walk);
    P.hipL.rotation.z = s * 0.45 - crouch * 0.4; P.hipR.rotation.z = -s * 0.45 - crouch * 0.4;
    P.kneeL.rotation.z = Math.max(0, -c) * 0.8 + crouch * 0.8; P.kneeR.rotation.z = Math.max(0, c) * 0.8 + crouch * 0.8;
    (P.eye as THREE.Mesh).scale.setScalar(1);
    this.mechMat.emissive.setRGB(flash, flash * 0.9, flash * 0.9);
  }
  end() {
    for (const p of [this.beams, this.gems, this.hearts, this.kits, this.orbs, this.packs, this.warns, this.walls, this.cagesS, this.cagesG, this.pylS, this.pylG, this.cores, this.rings, this.portals, this.discs, this.crates, this.crateG, this.barrels, this.droneS, this.droneG, this.segS, this.segG]) p.end();
  }
  dispose() {
    for (const p of [this.beams, this.gems, this.hearts, this.kits, this.orbs, this.packs, this.warns, this.walls, this.cagesS, this.cagesG, this.pylS, this.pylG, this.cores, this.rings, this.portals, this.discs, this.crates, this.crateG, this.barrels, this.droneS, this.droneG, this.segS, this.segG]) p.dispose();
    this.mech.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); this.mech.removeFromParent();
    for (const m of [this.add, this.flat, this.solid, this.plain, this.mechMat, this.wallMat, this.discMat, this.warnMat]) m.dispose();
  }
}
const WHITE = new THREE.Color(1, 1, 1), RED = new THREE.Color(1, 0.1, 0.1);
