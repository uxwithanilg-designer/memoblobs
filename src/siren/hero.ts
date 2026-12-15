// Your pursuit car on screen: the body (with its light bar flashing red and blue), four wheels that spin and steer,
// the swivelling roof gun, headlight beams at night, a siren glow and a nitro flame. The body leans into turns, dips
// under braking and squats when you floor it.
import * as THREE from "three";
import { heroModel, heroWheel, roofGun, type HeroShape } from "./models";
import { vehicleMat, type Shared } from "./mat";
import type { Ride } from "./gear";

export class HeroCar {
  readonly group = new THREE.Group(); private tilt = new THREE.Group(); private bodyMesh: THREE.Mesh; private wheels: THREE.Mesh[] = []; private wheelPiv: THREE.Group[] = [];
  readonly gunPiv = new THREE.Group(); private gunMesh: THREE.Mesh; private beams: THREE.Mesh; private glow: THREE.PointLight | null;
  private mat: ReturnType<typeof vehicleMat>; private gunMat: ReturnType<typeof vehicleMat>; private wheelGeo: THREE.BufferGeometry | null = null;
  info!: ReturnType<typeof heroModel>; private spinA = 0; private pitch = 0; private roll = 0;
  constructor(scene: THREE.Scene, private S: Shared, ride: Ride, light: boolean, private shadows: boolean) {
    this.mat = vehicleMat(S, false, ride.body, ride.trim);
    this.gunMat = vehicleMat(S, false, ride.trim, "#2a2e36");
    this.group.add(this.tilt);
    this.bodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.mat); this.bodyMesh.castShadow = shadows; this.tilt.add(this.bodyMesh);
    this.gunMesh = new THREE.Mesh(roofGun(), this.gunMat.mat); this.gunMesh.castShadow = shadows; this.gunPiv.add(this.gunMesh); this.tilt.add(this.gunPiv);
    const bg = new THREE.ConeGeometry(2.6, 16, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 8);
    this.beams = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: "#fff2c8", transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true }));
    this.tilt.add(this.beams);
    this.glow = light ? new THREE.PointLight("#ff2a3a", 0, 18, 1.6) : null;
    if (this.glow) this.tilt.add(this.glow);
    scene.add(this.group);
    this.setRide(ride);
  }
  setRide(ride: Ride) {
    this.mat.own.uBody.value.set(ride.body); this.mat.own.uTrim.value.set(ride.trim);
    this.gunMat.own.uBody.value.set(ride.trim); this.gunMat.own.uTrim.value.set(ride.body);
    const m = heroModel(ride.shape as HeroShape); this.info = m;
    this.bodyMesh.geometry.dispose(); this.bodyMesh.geometry = m.body;
    for (const p of this.wheelPiv) p.removeFromParent();
    this.wheelPiv = []; this.wheels = [];
    this.wheelGeo?.dispose(); this.wheelGeo = heroWheel(m.wheelR, 0.42);
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const piv = new THREE.Group(); piv.position.set(sx * m.wheelX, m.wheelR, sz * m.axle);
      const w = new THREE.Mesh(this.wheelGeo, this.mat.mat); w.castShadow = this.shadows; piv.add(w);
      this.tilt.add(piv); this.wheelPiv.push(piv); this.wheels.push(w);
    }
    this.gunPiv.position.set(0, m.roofY, m.roofZ);
    this.beams.position.set(0, 0.75, m.L / 2);
    if (this.glow) this.glow.position.set(0, m.roofY + 0.6, 0);
  }
  /** place the car: steer (-1..1), how fast the wheels roll (m/s), lean from braking and cornering, the gun's aim */
  pose(dt: number, x: number, y: number, z: number, yaw: number, steer: number, speed: number, accel: number, lat: number, gunYaw: number, night: number, t: number, flash: number, siren: number, burnt = 0) {
    this.group.position.set(x, y, z); this.group.rotation.y = yaw;
    this.pitch += ((Math.max(-1, Math.min(1, -accel / 30)) * 0.05) - this.pitch) * Math.min(1, dt * 6);
    this.roll += ((Math.max(-1, Math.min(1, lat / 18)) * 0.07) - this.roll) * Math.min(1, dt * 6);
    this.tilt.rotation.set(this.pitch, 0, this.roll);
    this.spinA += (speed / Math.max(0.2, this.info.wheelR)) * dt;
    for (let k = 0; k < 4; k++) { this.wheels[k].rotation.x = this.spinA; this.wheelPiv[k].rotation.y = k < 2 ? steer * 0.45 : 0; }
    this.gunPiv.rotation.y = gunYaw - yaw;
    this.mat.own.uFx.value.set(flash, siren, 0, burnt); this.gunMat.own.uFx.value.set(flash, 0, 0, burnt);
    (this.beams.material as THREE.MeshBasicMaterial).opacity = 0.03 + night * 0.16;
    this.beams.visible = night > 0.15 && burnt < 0.5;
    if (this.glow) { const red = Math.sin(t * 13) > 0; this.glow.color.set(red ? "#ff2a3a" : "#2a6aff"); this.glow.intensity = siren * (0.6 + night * 3.2) * (Math.sin(t * 3.1) > -0.2 ? 1 : 0.3); }
  }
  dispose() { this.bodyMesh.geometry.dispose(); this.gunMesh.geometry.dispose(); this.wheelGeo?.dispose(); this.beams.geometry.dispose(); (this.beams.material as THREE.Material).dispose(); this.mat.mat.dispose(); this.gunMat.mat.dispose(); this.group.removeFromParent(); void this.S; }
}
