// Effects for Stickman Cube Hunter (grown from Stickman Neonstrike's). Fx: one point cloud for glowing things (muzzle flashes, sparks, fire, coin glitter, the
// jet flame) and one for soft things (smoke trails behind burning planes and rockets, flak puffs, spray). Blasts: the
// low-poly explosion — faceted fireballs that swell white-hot, burn orange and roll away as dark smoke — and the
// tumbling debris, as two instanced meshes. Sizes, colours and fading are per particle; nothing is allocated after
// start-up.
import * as THREE from "three";

const VS = `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
const FS = `uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`;

export class Fx {
  points: THREE.Points;
  private n: number; private next = 0;
  private pos: Float32Array; private vel: Float32Array; private col: Float32Array; private size: Float32Array; private alpha: Float32Array;
  private life: Float32Array; private max: Float32Array; private a0: Float32Array; private grav: Float32Array; private grow: Float32Array; private size0: Float32Array; private drag: Float32Array;
  private mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, map: THREE.Texture, n: number, additive: boolean) {
    this.n = n;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.a0 = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n); this.grow = new Float32Array(n); this.size0 = new Float32Array(n); this.drag = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    g.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    g.setAttribute("alpha", new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: map }, scale: { value: 600 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
    scene.add(this.points);
  }
  setScale(h: number, fov: number) { this.mat.uniforms.scale.value = h / (2 * Math.tan((fov * Math.PI) / 360)); }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, hex: number, grav = 0, grow = 0, drag = 0, alpha = 1) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    const j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = ((hex >> 16) & 255) / 255; this.col[j + 1] = ((hex >> 8) & 255) / 255; this.col[j + 2] = (hex & 255) / 255;
    this.life[i] = life; this.max[i] = life; this.a0[i] = alpha; this.size0[i] = size; this.size[i] = size; this.alpha[i] = 1; this.grav[i] = grav; this.grow[i] = grow; this.drag[i] = drag;
  }
  burst(x: number, y: number, z: number, count: number, speed: number, life: number, size: number, hex: number, grav = 0, up = 0) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, s = speed * (0.4 + Math.random() * 0.6);
      this.spawn(x, y, z, Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s + up, Math.sin(a) * Math.cos(b) * s, life * (0.6 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6), hex, grav);
    }
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
  update(dt: number) {
    const P = this.pos, V = this.vel;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3, k = 1 - this.drag[i] * dt;
      V[j] *= k; V[j + 1] = V[j + 1] * k - this.grav[i] * dt; V[j + 2] *= k;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      const u = Math.max(0, this.life[i] / this.max[i]);
      this.alpha[i] = Math.min(1, u * 2.5) * this.a0[i];
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - u));
    }
    const g = this.points.geometry;
    (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.size as THREE.BufferAttribute).needsUpdate = true;
    (g.attributes.alpha as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() { this.points.geometry.dispose(); this.mat.dispose(); this.points.removeFromParent(); }
}

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), vv = new THREE.Vector3(), ss = new THREE.Vector3(), cc = new THREE.Color();
/** faceted fireballs and smoke (an instanced icosahedron each) and tumbling debris */
export class Blasts {
  /** the glow layer: every explosion flashes and throws sparks */
  glow: Fx | null = null;
  private ball: THREE.InstancedMesh; private chunk: THREE.InstancedMesh;
  private n: number; private next = 0; private dn: number; private dnext = 0;
  private P: Float32Array; private V: Float32Array; private life: Float32Array; private max: Float32Array; private size: Float32Array; private kind: Uint8Array; private spin: Float32Array;
  private DP: Float32Array; private DV: Float32Array; private Dlife: Float32Array; private Dsize: Float32Array; private Drot: Float32Array; private Dcol: Uint32Array;
  constructor(scene: THREE.Scene, n: number) {
    this.n = n; this.dn = Math.round(n * 0.6);
    const mat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9, metalness: 0 });
    // hot balls glow by their own colour (colours above 1 are white-hot fire)
    // and thin out (dithered) right in front of the camera, so a blast never fills the screen
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vCamD;").replace("#include <project_vertex>", "#include <project_vertex>\nvCamD = -mvPosition.z;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vCamD;")
        .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n{ float fa = smoothstep(2.0, 6.0, vCamD); float dz = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (dz > fa) discard; }")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\n totalEmissiveRadiance += max(vColor.rgb - 0.45, 0.0) * 1.3;\n#endif");
    };
    mat.customProgramCacheKey = () => "hunt-blast";
    // voxel fire and smoke: the puffs are cubes, to match the blocky world
    this.ball = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), mat, n);
    this.chunk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), this.dn);
    for (const m of [this.ball, this.chunk]) { m.frustumCulled = false; for (let i = 0; i < m.count; i++) { m.setMatrixAt(i, HIDE); m.setColorAt(i, cc.setRGB(1, 1, 1)); } scene.add(m); }
    this.P = new Float32Array(n * 3); this.V = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.size = new Float32Array(n); this.kind = new Uint8Array(n); this.spin = new Float32Array(n);
    this.DP = new Float32Array(this.dn * 3); this.DV = new Float32Array(this.dn * 3); this.Dlife = new Float32Array(this.dn); this.Dsize = new Float32Array(this.dn); this.Drot = new Float32Array(this.dn * 3); this.Dcol = new Uint32Array(this.dn);
  }
  /** kind 0: fire that turns to smoke; 1: white spray / steam; 2: dark smoke only */
  ball1(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, kind = 0) {
    const i = this.next; this.next = (this.next + 1) % this.n; const j = i * 3;
    this.P[j] = x; this.P[j + 1] = y; this.P[j + 2] = z; this.V[j] = vx; this.V[j + 1] = vy; this.V[j + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.kind[i] = kind; this.spin[i] = Math.random() * 6;
  }
  /** an explosion of radius r */
  boom(x: number, y: number, z: number, r: number, vx = 0, vy = 0, vz = 0, kind = 0) {
    const n = Math.min(12, 4 + Math.round(r / 3));
    const g = this.glow;
    if (g && kind === 0) { g.spawn(x, y, z, vx * 0.2, vy * 0.2, vz * 0.2, 0.32, r * 4.2, 0xffc060); g.spawn(x, y, z, 0, 0, 0, 0.6, r * 2.4, 0xff7a20); g.burst(x, y, z, Math.min(16, 5 + Math.round(r)), r * 3, 0.7, 1.6, 0xffd080, 14); }
    else if (g && kind === 1) g.burst(x, y, z, 8, r * 2, 0.6, 2, 0xe8f4ff, 20, r);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 1.6 - 0.5, s = r * (0.6 + Math.random() * 1.1);
      this.ball1(x + Math.cos(a) * r * 0.3, y + Math.sin(b) * r * 0.3, z + Math.sin(a) * r * 0.3, vx * 0.3 + Math.cos(a) * Math.cos(b) * s, vy * 0.3 + Math.sin(b) * s + r * 0.4, vz * 0.3 + Math.sin(a) * Math.cos(b) * s, r * (0.35 + Math.random() * 0.4), 0.7 + Math.random() * 0.9, kind);
    }
  }
  /** a piece of a plane flying off */
  debris(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, hex: number) {
    const i = this.dnext; this.dnext = (this.dnext + 1) % this.dn; const j = i * 3;
    this.DP[j] = x; this.DP[j + 1] = y; this.DP[j + 2] = z; this.DV[j] = vx; this.DV[j + 1] = vy; this.DV[j + 2] = vz;
    this.Dlife[i] = 1.4 + Math.random() * 1.2; this.Dsize[i] = size; this.Drot[j] = Math.random() * 6; this.Drot[j + 1] = Math.random() * 6; this.Drot[j + 2] = Math.random() * 6; this.Dcol[i] = hex;
    this.chunk.setColorAt(i, cc.setHex(hex)); if (this.chunk.instanceColor) this.chunk.instanceColor.needsUpdate = true;
  }
  update(dt: number, floor: (x: number, z: number) => number) {
    const P = this.P, V = this.V;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.ball.setMatrixAt(i, HIDE); continue; }
      const j = i * 3, k = 1 - Math.min(0.9, dt * 2.6);
      V[j] *= k; V[j + 1] = V[j + 1] * k + dt * (this.kind[i] === 1 ? -6 : 5); V[j + 2] *= k;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      const u = 1 - this.life[i] / this.max[i];
      // swell fast, then shrink away
      const s = 0.72 * this.size[i] * (u < 0.18 ? 0.4 + (u / 0.18) * 0.9 : u < 0.5 ? 1.3 - (u - 0.18) * 0.6 : 1.11 - (u - 0.5) * 2.0) * (this.kind[i] === 2 ? 1.2 : 1);
      this.spin[i] += dt * 1.5;
      qq.setFromEuler(ee.set(this.spin[i], this.spin[i] * 0.7, 0));
      m4.compose(vv.set(P[j], P[j + 1], P[j + 2]), qq, ss.set(s, s, s));
      this.ball.setMatrixAt(i, m4);
      if (this.kind[i] === 1) cc.setRGB(1.1 - u * 0.2, 1.1 - u * 0.2, 1.15 - u * 0.2);
      else if (this.kind[i] === 2) cc.setRGB(0.34 + u * 0.2, 0.34 + u * 0.2, 0.36 + u * 0.2);
      else if (u < 0.14) cc.setRGB(2.6, 2.2, 1.3);
      else if (u < 0.46) { const t = (u - 0.14) / 0.32; cc.setRGB(2.5 - t * 0.5, 1.5 - t * 0.85, 0.35 - t * 0.25); }
      else { const t = Math.min(1, (u - 0.46) / 0.16); cc.setRGB(2.0 - t * 1.58, 0.65 - t * 0.23, 0.1 + t * 0.34); }
      this.ball.setColorAt(i, cc);
    }
    this.ball.instanceMatrix.needsUpdate = true; if (this.ball.instanceColor) this.ball.instanceColor.needsUpdate = true;
    const D = this.DP, DV = this.DV;
    for (let i = 0; i < this.dn; i++) {
      if (this.Dlife[i] <= 0) continue;
      this.Dlife[i] -= dt;
      const j = i * 3;
      DV[j + 1] -= 22 * dt; D[j] += DV[j] * dt; D[j + 1] += DV[j + 1] * dt; D[j + 2] += DV[j + 2] * dt;
      if (this.Dlife[i] <= 0) { this.Dlife[i] = 0; this.chunk.setMatrixAt(i, HIDE); continue; }
      // little cubes bounce on the blocks, then settle and shrink away
      const fl = floor(D[j], D[j + 2]) + this.Dsize[i] * 0.5;
      let spin = 1;
      if (D[j + 1] < fl) { D[j + 1] = fl; if (DV[j + 1] < 0) DV[j + 1] = -DV[j + 1] * 0.32; DV[j] *= 0.55; DV[j + 2] *= 0.55; if (Math.abs(DV[j + 1]) < 1) { DV[j + 1] = 0; spin = 0; } }
      this.Drot[j] += dt * 5 * spin; this.Drot[j + 1] += dt * 3.3 * spin;
      const sh = this.Dlife[i] < 0.45 ? this.Dlife[i] / 0.45 : 1;
      qq.setFromEuler(ee.set(this.Drot[j], this.Drot[j + 1], this.Drot[j + 2]));
      m4.compose(vv.set(D[j], D[j + 1], D[j + 2]), qq, ss.set(this.Dsize[i] * sh, this.Dsize[i] * sh, this.Dsize[i] * sh));
      this.chunk.setMatrixAt(i, m4);
    }
    this.chunk.instanceMatrix.needsUpdate = true;
  }
  clear() { this.life.fill(0); this.Dlife.fill(0); for (let i = 0; i < this.n; i++) this.ball.setMatrixAt(i, HIDE); for (let i = 0; i < this.dn; i++) this.chunk.setMatrixAt(i, HIDE); this.ball.instanceMatrix.needsUpdate = true; this.chunk.instanceMatrix.needsUpdate = true; }
  dispose() { for (const m of [this.ball, this.chunk]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); m.removeFromParent(); } }
}
