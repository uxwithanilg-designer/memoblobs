// Emberwood Nights — the camp. A campfire in the middle of every clearing: a ring of stones, a cone of logs and a
// living fire of glowing cubes that grows and shrinks with its fuel, throwing warm light that flickers on everything
// near it. The fire burns down all the time (faster at night); every log you bring feeds it. Its light is the safe ring:
// at night the dark outside it hurts, and the creatures of the night come for the fire itself — every claw at it puts
// some of it out. If it ever goes out at night, the night is lost. A few tents, a lantern and a woodpile sit round it.
import * as THREE from "three";
import { Vox } from "./vox";
import { sfxAt } from "./sound";

const FLAMES = 34;
const FIRE_COLS = ["#FFE27A", "#FFB03A", "#FF7A1A", "#FF4A10", "#FFF4C0"];

export class Camp {
  readonly group = new THREE.Group();
  readonly x = 0; readonly z = 0;
  fuel = 60; max = 100;
  /** what the horde aims for at night (hp mirrors the fuel) */
  readonly target = { x: 0, z: 0, r: 2.3, hp: 60 };
  private flames: THREE.InstancedMesh; private fd = new Float32Array(FLAMES * 5);
  private light: THREE.PointLight; private ring: THREE.Mesh; private ringM: THREE.MeshBasicMaterial; private glowDisc: THREE.Mesh; private glowM: THREE.MeshBasicMaterial;
  private o = new THREE.Object3D(); private c = new THREE.Color();
  private lowT = 0; private crackT = 0; private hitT = 0;
  private disposables: { dispose(): void }[] = [];

  constructor(private scene: THREE.Scene, mats: { lit: THREE.Material; glow: THREE.Material }) {
    const v = new Vox(), g = new Vox();
    // the stone ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, r = 1.25, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.26 + ((i * 7) % 3) * 0.04;
      v.box(x - s, 0, z - s, x + s, s * 1.5, z + s, i % 3 ? "#7A7A86" : "#5E5E6A", { ao: 0.2 });
    }
    // the cone of logs, charred at the tips
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, m = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ(0.62));
      m.setPosition(Math.cos(a) * 0.45, 0.1, -Math.sin(a) * 0.45);
      v.m = m; v.box(-0.12, 0, -0.12, 0.12, 1.05, 0.12, "#6A4428"); v.box(-0.13, 0.85, -0.13, 0.13, 1.06, 0.13, "#2A1A12"); v.m = null;
    }
    g.box(-0.5, 0, -0.5, 0.5, 0.12, 0.5, "#FF8A2A");
    // a woodpile, two tents and a lantern post round the fire
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4 - k; j++) { v.box(4.0 + j * 0.3 + k * 0.15, k * 0.26, -0.5, 4.26 + j * 0.3 + k * 0.15, 0.26 + k * 0.26, 0.5, j % 2 ? "#7A5232" : "#8A5E3A"); v.box(4.0 + j * 0.3 + k * 0.15, k * 0.26 + 0.03, 0.5, 4.26 + j * 0.3 + k * 0.15, 0.23 + k * 0.26, 0.53, "#C8A070"); }
    const tent = (cx: number, cz: number, ry: number, col: string, col2: string) => {
      const m = new THREE.Matrix4().makeRotationY(ry); m.setPosition(cx, 0, cz); v.m = m;
      for (let k = 0; k < 8; k++) { const w = 1.5 - k * 0.18; v.box(-w, k * 0.22, -1.2, w, k * 0.22 + 0.22, 1.2, k % 2 ? col : col2); }
      v.box(-0.35, 0, 1.18, 0.35, 0.9, 1.24, "#2A1E18");
      v.m = null;
    };
    tent(-4.6, -2.6, 0.5, "#3A7A5A", "#2E6A4C"); tent(-3.2, 4.4, -0.9, "#C8643A", "#B4542E");
    v.box(2.6, 0, 3.2, 2.75, 2.6, 3.35, "#4A3A2E"); v.box(2.4, 2.45, 3.0, 2.95, 2.55, 3.55, "#3A2E24"); g.box(2.48, 2.0, 3.08, 2.87, 2.45, 3.47, "#FFD27A");
    const lit = new THREE.Mesh(v.geometry(), mats.lit); lit.castShadow = true; lit.receiveShadow = true;
    const glow = new THREE.Mesh(g.geometry(), mats.glow);
    this.group.add(lit, glow); this.disposables.push(lit.geometry, glow.geometry);
    // the flames: glowing cubes that rise, shrink and are reborn
    const fm = new THREE.MeshBasicMaterial({ color: "#FFFFFF", toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flames = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), fm, FLAMES); this.flames.frustumCulled = false; this.flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < FLAMES; i++) { this.fd[i * 5 + 3] = Math.random(); this.flames.setColorAt(i, this.c.set(FIRE_COLS[i % FIRE_COLS.length])); }
    this.group.add(this.flames); this.disposables.push(this.flames.geometry, fm, this.flames);
    // warm light
    this.light = new THREE.PointLight("#FF9A40", 0, 34, 1.3); this.light.position.set(0, 2.2, 0); this.group.add(this.light);
    // the safe ring and the warm glow on the ground
    this.ringM = new THREE.MeshBasicMaterial({ color: "#FFB04A", transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 72, 1).rotateX(-Math.PI / 2), this.ringM); this.ring.position.y = 0.05;
    this.glowM = new THREE.MeshBasicMaterial({ color: "#FF8A2A", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.glowDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), this.glowM); this.glowDisc.position.y = 0.03;
    this.group.add(this.ring, this.glowDisc); this.disposables.push(this.ring.geometry, this.ringM, this.glowDisc.geometry, this.glowM);
    scene.add(this.group);
  }
  get k() { return Math.max(0, Math.min(1, this.fuel / this.max)); }
  /** how far the fire's light keeps you safe */
  get safeR() { return this.fuel <= 0 ? 0 : 5 + 11 * this.k; }
  reset(fuel: number, max: number) { this.max = max; this.fuel = Math.min(fuel, max); this.target.hp = this.fuel; }
  feed(fuel: number) {
    this.fuel = Math.min(this.max, this.fuel + fuel); this.target.hp = this.fuel;
    sfxAt("fireFeed", this.x, 1, this.z, { gain: 0.9 });
  }
  /** the creatures claw at the fire */
  douse(dmg: number) {
    if (this.fuel <= 0) return;
    this.fuel = Math.max(0, this.fuel - dmg / 90); this.target.hp = this.fuel;
    if (this.hitT <= 0) { sfxAt("fireHit", this.x, 1, this.z, { gain: 0.8 }); this.hitT = 0.6; }
  }
  /** burn down; returns true the moment the fire goes out */
  update(dt: number, t: number, night: number, burn: number): boolean {
    const was = this.fuel;
    this.fuel = Math.max(0, this.fuel - burn * dt); this.target.hp = this.fuel;
    this.hitT -= dt;
    const k = this.k, alive = this.fuel > 0;
    // flames
    const o = this.o, D = this.fd, size = alive ? 0.35 + k * 1.05 : 0;
    for (let i = 0; i < FLAMES; i++) {
      const j = i * 5;
      D[j + 3] += dt * (0.9 + (i % 5) * 0.12) * (0.6 + k * 0.6);
      if (D[j + 3] >= 1) { D[j + 3] -= 1; D[j] = (Math.random() - 0.5) * 0.8 * (0.5 + k); D[j + 2] = (Math.random() - 0.5) * 0.8 * (0.5 + k); D[j + 4] = 0.18 + Math.random() * 0.22; }
      const l = D[j + 3], s = (1 - l) * D[j + 4] * size * 1.6;
      o.position.set(D[j] * (1 - l * 0.7) + Math.sin(t * 7 + i) * 0.05, 0.25 + l * (0.9 + k * 2.2), D[j + 2] * (1 - l * 0.7));
      o.rotation.set(t * 2 + i, t * 1.4 + i * 0.5, 0); o.scale.setScalar(Math.max(0.001, s));
      o.updateMatrix(); this.flames.setMatrixAt(i, o.matrix);
    }
    this.flames.instanceMatrix.needsUpdate = true;
    // light and rings
    const flick = 0.82 + Math.sin(t * 13.3) * 0.08 + Math.sin(t * 7.1) * 0.06 + Math.random() * 0.05;
    this.light.intensity = alive ? (18 + 60 * night) * (0.3 + 0.7 * k) * flick : 0;
    this.light.distance = 14 + 26 * k;
    const R = Math.max(0.01, this.safeR);
    this.ring.scale.set(R, 1, R); this.ringM.opacity = alive ? (0.12 + 0.5 * night) * (0.75 + Math.sin(t * 2.2) * 0.25) : 0;
    this.ringM.color.set(k < 0.25 ? "#FF5A3A" : "#FFB04A");
    this.glowDisc.scale.set(R * 0.8, 1, R * 0.8); this.glowM.opacity = alive ? (0.05 + 0.22 * night) * flick : 0;
    // crackles and the low-fire warning
    this.crackT -= dt; if (alive && this.crackT <= 0) { this.crackT = 1.4 + Math.random() * 2.2; sfxAt("fireCrackle", this.x, 1, this.z, { gain: 0.35 + k * 0.4 }); }
    this.lowT -= dt; if (alive && k < 0.2 && this.lowT <= 0) { this.lowT = 4; sfxAt("fireLow", this.x, 1, this.z, { gain: 0.8 }); }
    return was > 0 && this.fuel <= 0;
  }
  dispose() { for (const d of this.disposables) d.dispose(); this.group.removeFromParent(); void this.scene; }
}
