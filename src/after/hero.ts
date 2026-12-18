// Afterglow Drive: you on screen — your bus, in its own livery: wheels that spin and steer (the front ones), a long body
// that leans into turns, dips its nose under braking and squats when you floor it, doors whose glass leaves slide open
// at every stop while the bus kneels for the passengers, the roof gun that swings to its target, headlight beams at
// night. (A person model is kept for the art scripts.)
import * as THREE from "three";
import { rideModel, rideWheel, personModel, type CarKind, type RideModel } from "./models";
import { T, box, part } from "./kit";
import { personMat, vehicleMat, type Shared } from "./mat";

const SIREN = new Set<CarKind>(["cop", "swat"]);

export class HeroCar {
  readonly group = new THREE.Group(); private tilt = new THREE.Group(); private bodyMesh: THREE.Mesh; private wheels: THREE.Mesh[] = []; private wheelPiv: THREE.Group[] = [];
  private turPiv = new THREE.Group(); private turMesh: THREE.Mesh; private beams: THREE.Mesh; private glow: THREE.PointLight | null;
  private mat: ReturnType<typeof vehicleMat>; private cache = new Map<CarKind, RideModel>(); private wheelGeo = new Map<number, THREE.BufferGeometry>();
  private spots: { x: number; r: number; z: number; w: number }[] = [];
  info!: RideModel; kind: CarKind = "sedan"; recoil = 0; /** a barrel roll's angle (radians), turned about the car's middle */ flip = 0; private spinA = 0; private pitch = 0; private roll = 0; private kick = 0;
  /** the door leaves (two per door, sliding apart), how open they are (0..1), how far the bus kneels */
  private leaves: THREE.Mesh[] = []; private leafGeo = new Map<number, THREE.BufferGeometry>(); private leafZ: number[] = []; private leafS: number[] = []; door = 0; doorWant = 0; private kneel = 0;
  constructor(scene: THREE.Scene, private S: Shared, light: boolean, private shadows: boolean) {
    this.mat = vehicleMat(S, false, "#e8303a", "#202428");
    this.group.add(this.tilt);
    this.bodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.mat); this.bodyMesh.castShadow = shadows; this.tilt.add(this.bodyMesh);
    this.turMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.mat); this.turMesh.castShadow = shadows; this.turPiv.add(this.turMesh); this.tilt.add(this.turPiv);
    const bg = new THREE.ConeGeometry(2.6, 16, 16, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 8);
    this.beams = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: "#fff2c8", transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true }));
    this.tilt.add(this.beams);
    this.glow = light ? new THREE.PointLight("#ff2a3a", 0, 18, 1.6) : null;
    if (this.glow) this.tilt.add(this.glow);
    scene.add(this.group);
  }
  /** jump into another vehicle: its shape and its paint */
  setRide(kind: CarKind, body: THREE.Color | string, trim: THREE.Color | string) {
    this.kind = kind;
    let m = this.cache.get(kind); if (!m) { m = rideModel(kind); this.cache.set(kind, m); }
    this.info = m;
    this.mat.own.uBody.value.set(body); this.mat.own.uTrim.value.set(trim);
    this.bodyMesh.geometry = m.body;
    for (const p of this.wheelPiv) p.removeFromParent();
    this.wheelPiv = []; this.wheels = [];
    this.spots.length = 0;
    for (const w of m.wheels) for (const sx of [1, -1]) {
      const key = Math.round(w.r * 100) * 100 + Math.round(w.w * 100);
      let geo = this.wheelGeo.get(key); if (!geo) { geo = rideWheel(w.r, w.w); this.wheelGeo.set(key, geo); }
      const piv = new THREE.Group(); piv.position.set(w.x * sx, w.r, w.z);
      const mesh = new THREE.Mesh(geo, this.mat.mat); mesh.castShadow = this.shadows; if (sx < 0) mesh.rotation.y = Math.PI; piv.add(mesh);
      this.tilt.add(piv); this.wheelPiv.push(piv); this.wheels.push(mesh); this.spots.push(w);
    }
    this.turMesh.visible = !!m.turret; if (m.turret) { this.turMesh.geometry = m.turret; this.turPiv.position.set(0, m.turretY, m.turretZ); }
    for (const l of this.leaves) l.removeFromParent();
    this.leaves = []; this.leafZ = []; this.leafS = [];
    for (const d of m.doors) for (const half of [-1, 1]) {
      const key = Math.round(d.h * 100);
      let geo = this.leafGeo.get(key); if (!geo) { geo = part(box(0.05, d.h - 0.06, 0.6), "#0e1622", T.glass); this.leafGeo.set(key, geo); }
      const leaf = new THREE.Mesh(geo, this.mat.mat); leaf.position.set(d.x, d.y, d.z + half * 0.3);
      this.tilt.add(leaf); this.leaves.push(leaf); this.leafZ.push(d.z + half * 0.3); this.leafS.push(half);
    }
    this.beams.position.set(0, 0.75, m.L / 2);
    if (this.glow) this.glow.position.set(0, 2.2, 0);
  }
  /** place the ride: steer (-1..1), how fast the wheels roll (m/s), lean from braking and cornering, the turret's aim */
  pose(dt: number, x: number, y: number, z: number, yaw: number, steer: number, speed: number, accel: number, lat: number, gunYaw: number, night: number, t: number, flash: number, burnt = 0) {
    this.group.position.set(x, y, z); this.group.rotation.y = yaw;
    const tank = !!this.info.turret;
    this.pitch += ((Math.max(-1, Math.min(1, -accel / 30)) * (tank ? 0.025 : 0.05)) - this.pitch) * Math.min(1, dt * 6);
    this.roll += ((Math.max(-1, Math.min(1, lat / 18)) * 0.07) - this.roll) * Math.min(1, dt * 6);
    // the cannon's kick rocks the whole tank back
    if (this.recoil > 0) { this.kick = this.recoil; this.recoil = 0; }
    this.kick = Math.max(0, this.kick - dt * 3.2);
    // tall buses lean more; the bus kneels a little while its doors are open
    const tall = this.info.L > 9 ? 1.5 : 1;
    this.door += (this.doorWant - this.door) * Math.min(1, dt * 5);
    this.kneel += (this.doorWant * 0.13 - this.kneel) * Math.min(1, dt * 4);
    for (let k = 0; k < this.leaves.length; k++) { const l = this.leaves[k], o = this.door; l.position.z = this.leafZ[k] + this.leafS[k] * o * 0.52; l.position.x = Math.sign(l.position.x) * (Math.abs(this.info.W / 2) + 0.035 + o * 0.06); }
    this.tilt.rotation.set(this.pitch - this.kick * 0.06, 0, this.roll * tall + this.door * 0.02 + this.flip);
    // roll about the body's middle, not the road
    const cy = 0.75;
    this.tilt.position.set(cy * Math.sin(this.flip), -this.kneel + cy * (1 - Math.cos(this.flip)), 0);
    this.spinA += speed * dt;
    for (let k = 0; k < this.wheels.length; k++) {
      const w = this.spots[k];
      this.wheels[k].rotation.x = this.spinA / Math.max(0.2, w.r);
      this.wheelPiv[k].rotation.y = w.z > Math.max(0.5, this.info.L * 0.22) ? steer * 0.45 : 0;
    }
    if (tank) { this.turPiv.rotation.y = gunYaw - yaw; this.turMesh.position.z = -this.kick * 0.7; }
    const siren = SIREN.has(this.kind) ? 1 : 0;
    this.mat.own.uFx.value.set(flash * 0.4, siren, 0, burnt);
    (this.beams.material as THREE.MeshBasicMaterial).opacity = 0.03 + night * 0.16;
    this.beams.visible = night > 0.15 && burnt < 0.5;
    if (this.glow) { const red = Math.sin(t * 13) > 0; this.glow.color.set(red ? "#ff2a3a" : "#2a6aff"); this.glow.intensity = siren * (0.6 + night * 3.2) * (Math.sin(t * 3.1) > -0.2 ? 1 : 0.3); }
  }
  dispose() {
    for (const m of this.cache.values()) { m.body.dispose(); m.turret?.dispose(); }
    for (const g of this.wheelGeo.values()) g.dispose();
    for (const g of this.leafGeo.values()) g.dispose();
    this.beams.geometry.dispose(); (this.beams.material as THREE.Material).dispose(); this.mat.mat.dispose(); this.group.removeFromParent(); void this.S;
  }
}

/** you on foot */
export class HeroMan {
  readonly mesh: THREE.Mesh; private mat: ReturnType<typeof personMat>; private tilt = new THREE.Group(); readonly group = new THREE.Group();
  constructor(scene: THREE.Scene, S: Shared, shadows: boolean) {
    this.mat = personMat(S, false);
    this.mesh = new THREE.Mesh(personModel(0), this.mat.mat); this.mesh.castShadow = shadows;
    this.tilt.add(this.mesh); this.group.add(this.tilt); scene.add(this.group);
  }
  /** the driver's uniform */
  dress(o: { jacket: string; pants: string; cap: string; skin: string; trim: string; hair: string }) { const u = this.mat.own; u.uBody.value.set(o.jacket); u.uTrim.value.set(o.pants); u.uCap.value.set(o.cap); u.uSkin.value.set(o.skin); u.uAcc.value.set(o.trim); u.uHair.value.set(o.hair); }
  /** place you: the stride phase and amount, the pose (0 walk, 2 aim, 3 air, 5 knocked down), a hit flash, how far you've tipped over */
  pose(x: number, y: number, z: number, yaw: number, ph: number, stride: number, pose: number, flash: number, tip: number) {
    this.group.position.set(x, y, z); this.group.rotation.y = yaw;
    this.tilt.rotation.x = tip; this.tilt.position.y = tip !== 0 ? 0.25 : 0;
    this.mat.own.uFx.value.set(ph, stride, pose, flash);
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.mat.dispose(); this.group.removeFromParent(); }
}
