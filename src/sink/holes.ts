// Sinkhole Havoc's holes as you see them: a deep well under the ground (its walls swirl with the hole's colour,
// spiralling down into the dark), a neon rim on the ground that pulses, a soft glow round it, and the hole's own skin
// pattern (stripes, stars, flames, scales…) turning in the well. One instanced mesh of each for every hole on the
// map, so a dozen rival holes cost three draw calls.
import * as THREE from "three";

export const SKIN_PATTERNS = 8;
const WELL_VS = `attribute vec3 iCol; attribute vec3 iCol2; attribute vec2 iP; varying vec3 vC; varying vec3 vC2; varying vec2 vP; varying vec2 vUv; varying float vY; varying float vBottom;
void main(){ vC = iCol; vC2 = iCol2; vP = iP; vUv = uv; vY = position.y; vBottom = normal.y < -0.5 ? 1.0 : 0.0;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const WELL_FS = `uniform float time; varying vec3 vC; varying vec3 vC2; varying vec2 vP; varying vec2 vUv; varying float vY; varying float vBottom;
void main(){
  float pat = vP.x, spin = vP.y;
  vec3 c;
  if (vBottom > 0.5) {
    vec2 q = vUv - 0.5; float r = length(q) * 2.0, a = atan(q.y, q.x);
    float sw = fract(a / 6.2832 * 3.0 + r * 1.5 - time * 0.6 * spin);
    c = mix(vC * 0.12, vec3(0.0), smoothstep(0.0, 1.0, r)) + vC2 * smoothstep(0.1, 0.0, abs(sw - 0.5) - 0.32) * (1.0 - r) * 0.35;
  } else {
    float d = 1.0 + vY;               // 1 at the top, 0 at the bottom
    float a = vUv.x * 6.2832;
    float s = fract(vUv.x * 6.0 + d * 2.2 - time * 0.55 * spin);
    float line = smoothstep(0.0, 0.05, s) * smoothstep(0.22, 0.08, s);
    float p2 = 0.0;
    if (pat < 0.5) p2 = line;
    else if (pat < 1.5) p2 = step(0.5, fract(vUv.x * 10.0 - d * 3.0 + time * 0.3 * spin));               // candy stripes
    else if (pat < 2.5) p2 = step(0.985, fract(sin(dot(floor(vec2(vUv.x * 60.0, d * 30.0 + time * 2.0 * spin)), vec2(12.9898, 78.233))) * 43758.5453)) * 3.0 + line * 0.5; // stars
    else if (pat < 3.5) p2 = smoothstep(0.4, 1.0, sin(a * 7.0 + d * 9.0 - time * 3.0 * spin) * 0.5 + 0.5 + d * 0.35);  // flames
    else if (pat < 4.5) p2 = smoothstep(0.08, 0.0, abs(fract(d * 6.0 - time * 0.7 * spin) - 0.5) - 0.38);  // rings
    else if (pat < 5.5) { vec2 g = fract(vec2(vUv.x * 18.0, d * 6.0 - time * 0.4 * spin)) - 0.5; p2 = smoothstep(0.32, 0.26, length(g)); } // dots
    else if (pat < 6.5) p2 = step(0.5, fract(vUv.x * 7.0 + d * 4.0 - time * 0.8 * spin)) * 0.8;          // spiral bands
    else p2 = smoothstep(0.6, 1.0, sin(a * 3.0 + time * spin) * sin(d * 12.0 - time * 2.0)) + line * 0.4; // electric
    float depth = pow(d, 1.6);
    c = mix(vC * 0.05, vC * 0.35, depth) + mix(vC, vC2, 0.5 + 0.5 * sin(a + time)) * p2 * (0.15 + depth * 0.85);
    c += vC * smoothstep(0.92, 1.0, d) * 0.6;
  }
  gl_FragColor = vec4(c, 1.0);
}`;
const RIM_VS = `attribute vec3 iCol; attribute vec2 iP; varying vec3 vC; varying vec2 vP; varying vec2 vUv; void main(){ vC = iCol; vP = iP; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const RIM_FS = `uniform float time; uniform float halo; varying vec3 vC; varying vec2 vP; varying vec2 vUv;
void main(){
  float r = length(vUv - 0.5) * 2.0;  // 0 centre … 1 outer edge of the ring's square
  float pulse = 0.75 + 0.25 * sin(time * 4.0 + vP.x * 3.0);
  if (halo > 0.5) { float k = smoothstep(1.0, 0.68, r) * smoothstep(0.62, 0.68, r); gl_FragColor = vec4(vC * 1.4 * pulse, k * 0.55 * vP.y); }
  else { float core = smoothstep(0.06, 0.0, abs(r - 0.955)); gl_FragColor = vec4(mix(vC * 1.8, vec3(1.0), core * 0.6) * pulse, smoothstep(0.91, 0.925, r) * smoothstep(1.0, 0.985, r)); }
}`;

export class HoleFx {
  private well: THREE.InstancedMesh; private rim: THREE.InstancedMesh; private halo: THREE.InstancedMesh;
  private col: THREE.InstancedBufferAttribute; private col2: THREE.InstancedBufferAttribute; private par: THREE.InstancedBufferAttribute;
  private rcol: THREE.InstancedBufferAttribute; private rpar: THREE.InstancedBufferAttribute;
  private u = { time: { value: 0 } };
  private n: number;
  constructor(scene: THREE.Scene, n = 16) {
    this.n = n;
    const wg = new THREE.CylinderGeometry(1, 1, 1, 40, 1, false).translate(0, -0.5, 0);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.col2 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.par = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    wg.setAttribute("iCol", this.col); wg.setAttribute("iCol2", this.col2); wg.setAttribute("iP", this.par);
    this.well = new THREE.InstancedMesh(wg, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: WELL_VS, fragmentShader: WELL_FS, side: THREE.BackSide }), n);
    // rim and glow: flat squares on the ground with the ring drawn in the shader
    const rg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.rcol = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.rpar = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    rg.setAttribute("iCol", this.rcol); rg.setAttribute("iP", this.rpar);
    this.rim = new THREE.InstancedMesh(rg, new THREE.ShaderMaterial({ uniforms: { ...this.u, halo: { value: 0 } }, vertexShader: RIM_VS, fragmentShader: RIM_FS, transparent: true, depthWrite: false, toneMapped: false }), n);
    this.halo = new THREE.InstancedMesh(rg, new THREE.ShaderMaterial({ uniforms: { ...this.u, halo: { value: 1 } }, vertexShader: RIM_VS, fragmentShader: RIM_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), n);
    for (const m of [this.well, this.rim, this.halo]) { m.frustumCulled = false; m.count = n; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) m.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); scene.add(m); }
    this.well.renderOrder = -2; this.rim.renderOrder = 3; this.halo.renderOrder = 4;
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3();
  /** show hole i at (x, z) with radius r; colours a (rim) and b (pattern), pattern index, spin, glow strength */
  set(i: number, x: number, z: number, r: number, a: THREE.Color, b: THREE.Color, pattern: number, spin: number, glow = 1) {
    if (r <= 0.01) { this.hide(i); return; }
    const depth = r * 2.6 + 4;
    this.m.compose(this.v.set(x, 0, z), this.q.identity(), this.s.set(r, depth, r)); this.well.setMatrixAt(i, this.m);
    this.m.compose(this.v.set(x, 0.04, z), this.q, this.s.set(r * 1.09, 1, r * 1.09)); this.rim.setMatrixAt(i, this.m);
    this.m.compose(this.v.set(x, 0.05, z), this.q, this.s.set(r * 1.6, 1, r * 1.6)); this.halo.setMatrixAt(i, this.m);
    this.col.setXYZ(i, a.r, a.g, a.b); this.col2.setXYZ(i, b.r, b.g, b.b); this.par.setXY(i, pattern, spin);
    this.rcol.setXYZ(i, a.r, a.g, a.b); this.rpar.setXY(i, i, glow);
  }
  hide(i: number) { this.m.makeScale(0, 0, 0); this.well.setMatrixAt(i, this.m); this.rim.setMatrixAt(i, this.m); this.halo.setMatrixAt(i, this.m); }
  update(t: number) {
    this.u.time.value = t;
    for (const m of [this.well, this.rim, this.halo]) m.instanceMatrix.needsUpdate = true;
    this.col.needsUpdate = true; this.col2.needsUpdate = true; this.par.needsUpdate = true; this.rcol.needsUpdate = true; this.rpar.needsUpdate = true;
  }
  dispose() { for (const m of [this.well, this.rim, this.halo]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); m.dispose(); } }
}
