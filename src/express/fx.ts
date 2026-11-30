// Particles for Runaway Toy Express: one point cloud for glowing things (coin sparkles, power-up bursts, sparks off
// the wheels, lightning, the lasso's hit) and one for soft things (dust kicked up on landing, steam from the
// locomotive, smoke from its stack, the puff of a smashed crate). Sizes, colours and fading are per particle; nothing
// is allocated after start-up.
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
  /** shift everything (when the train is rebased) */
  shift(dz: number) { for (let i = 0; i < this.n; i++) this.pos[i * 3 + 2] += dz; }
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
