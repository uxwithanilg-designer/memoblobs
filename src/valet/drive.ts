// Valet Vendetta: how the cars drive. An arcade car on the flat: engine force along the nose, brakes and reverse,
// rolling and air drag, steering that turns the car around its rear axle (tighter at low speed, gentler at high speed),
// tyres that kill sideways sliding (much less with the handbrake, for drifts), and collisions that push the car out of
// whatever it hit, bounce it a little and report how hard the hit was (the damage). The same car serves the player,
// the Crusher rides and the bosses; the AI only sets the pedals and the wheel.
import { World, boxBox, type Contact } from "./world";

export interface Spec { len: number; wid: number; top: number; accel: number; grip: number; hp: number; mass: number }
export interface Input { gas: number; steer: number; hand: boolean }
export interface Impact { hit: boolean; power: number; nx: number; nz: number; solid: number; x: number; z: number }

const C: Contact = { nx: 0, nz: 0, depth: 0, solid: -1 };

export class Car {
  x = 0; z = 0; a = 0; vx = 0; vz = 0;
  /** the front wheels' angle and the turning rate (for the body roll and the wheels) */
  wheel = 0; yaw = 0; spin = 0;
  hw: number; hl: number; spec: Spec; hp: number; maxHp: number;
  input: Input = { gas: 0, steer: 0, hand: false };
  /** speed and grip multipliers (nitro, upgrades, oil, spikes) */
  boost = 1; gripMul = 1; stunned = 0;
  /** the last frame's acceleration along the nose (for the body pitch) */
  accel = 0;
  impact: Impact = { hit: false, power: 0, nx: 0, nz: 0, solid: -1, x: 0, z: 0 };

  constructor(spec: Spec) { this.spec = spec; this.hw = spec.wid / 2; this.hl = spec.len / 2; this.hp = this.maxHp = spec.hp; }
  setSpec(spec: Spec) { this.spec = spec; this.hw = spec.wid / 2; this.hl = spec.len / 2; this.hp = this.maxHp = spec.hp; }
  place(x: number, z: number, a: number) { this.x = x; this.z = z; this.a = a; this.vx = this.vz = 0; this.wheel = this.yaw = 0; }
  get speed() { return this.vx * Math.sin(this.a) + this.vz * Math.cos(this.a); }
  get speedAbs() { return Math.hypot(this.vx, this.vz); }

  /** one fixed step; returns the hardest hit against the world this step (or none) */
  step(dt: number, world: World | null, skipTag = -1): Impact {
    const sp = this.spec, inp = this.input, im = this.impact; im.hit = false; im.power = 0;
    let c = Math.cos(this.a), s = Math.sin(this.a);
    let vf = this.vx * s + this.vz * c, vs = this.vx * c - this.vz * s;
    const top = sp.top * this.boost, stun = this.stunned > 0;
    const gas = stun ? 0 : inp.gas, before = vf;
    if (gas > 0.02) {
      if (vf < -0.4) vf += 20 * gas * dt;
      else vf += sp.accel * gas * dt * Math.max(0, 1 - vf / top) * (this.boost > 1 ? 1.6 : 1);
    } else if (gas < -0.02) {
      if (vf > 0.4) vf -= 22 * -gas * dt;
      else vf -= sp.accel * 0.7 * -gas * dt * Math.max(0, 1 + vf / (top * 0.38));
    } else {
      const roll = (inp.hand ? 10 : 2.8) * dt; vf = Math.abs(vf) <= roll ? 0 : vf - Math.sign(vf) * roll;
    }
    vf -= vf * 0.1 * dt;
    if (vf > top * 1.02) vf -= (vf - top) * 3 * dt;
    this.accel = (vf - before) / dt;
    // steering: the wheel turns toward the input; gentler at speed
    const maxSteer = 0.62 / (1 + Math.abs(vf) / 16), want = (stun ? Math.sin(this.spin * 3) * 0.6 : inp.steer) * maxSteer;
    this.wheel += (want - this.wheel) * Math.min(1, 10 * dt);
    const wb = sp.len * 0.62;
    let yaw = (vf * Math.tan(this.wheel)) / wb;
    if (inp.hand && Math.abs(vf) > 4) yaw *= 1.45;
    if (stun) yaw += 3.2 * Math.sign(this.spin || 1);
    this.yaw = yaw;
    this.a += yaw * dt;
    if (stun) { this.stunned -= dt; this.spin += dt; }
    // tyres: sideways speed dies away (less on the handbrake, on ice and oil)
    const grip = sp.grip * this.gripMul * (inp.hand ? 0.16 : 1);
    vs *= Math.exp(-grip * dt);
    c = Math.cos(this.a); s = Math.sin(this.a);
    this.vx = s * vf + c * vs; this.vz = c * vf - s * vs;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (world) for (let it = 0; it < 3; it++) {
      if (!world.hitBox(this.x, this.z, c, s, this.hw, this.hl, C, skipTag)) break;
      this.resolve(C.nx, C.nz, C.depth, 0.22, C.solid);
    }
    return im;
  }
  /** push out along the normal, bounce, scrub some speed, remember the hardest hit */
  resolve(nx: number, nz: number, depth: number, bounce: number, solid: number) {
    this.x += nx * (depth + 0.001); this.z += nz * (depth + 0.001);
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      this.vx -= (1 + bounce) * vn * nx; this.vz -= (1 + bounce) * vn * nz;
      // friction along the wall
      const tx = -nz, tz = nx, vt = this.vx * tx + this.vz * tz;
      this.vx -= vt * tx * 0.18; this.vz -= vt * tz * 0.18;
      const im = this.impact;
      if (-vn > im.power) { im.hit = true; im.power = -vn; im.nx = nx; im.nz = nz; im.solid = solid; im.x = this.x - nx * this.hw; im.z = this.z - nz * this.hw; }
    }
  }
  /** the four corners of the car (for the parking check), written into out[8] */
  corners(out: Float32Array, shrink = 0) {
    const c = Math.cos(this.a), s = Math.sin(this.a), hw = this.hw - shrink, hl = this.hl - shrink;
    let k = 0;
    for (const f of [1, -1]) for (const g of [1, -1]) { out[k++] = this.x + s * hl * f + c * hw * g; out[k++] = this.z + c * hl * f - s * hw * g; }
  }
}

/** two cars bumping: both pushed apart by their masses, both told how hard it was */
const CC: Contact = { nx: 0, nz: 0, depth: 0, solid: -1 };
export function carCar(a: Car, b: Car, bounce = 0.3): number {
  const dx = a.x - b.x, dz = a.z - b.z, reach = a.hl + a.hw + b.hl + b.hw;
  if (dx * dx + dz * dz > reach * reach) return 0;
  if (!boxBox(a.x, a.z, Math.cos(a.a), Math.sin(a.a), a.hw, a.hl, b.x, b.z, Math.cos(b.a), Math.sin(b.a), b.hw, b.hl, CC)) return 0;
  const ma = a.spec.mass, mb = b.spec.mass, ta = mb / (ma + mb), tb = ma / (ma + mb);
  a.x += CC.nx * CC.depth * ta; a.z += CC.nz * CC.depth * ta; b.x -= CC.nx * CC.depth * tb; b.z -= CC.nz * CC.depth * tb;
  const rv = (a.vx - b.vx) * CC.nx + (a.vz - b.vz) * CC.nz;
  if (rv >= 0) return 0;
  const j = -(1 + bounce) * rv / (1 / ma + 1 / mb);
  a.vx += (j / ma) * CC.nx; a.vz += (j / ma) * CC.nz; b.vx -= (j / mb) * CC.nx; b.vz -= (j / mb) * CC.nz;
  return -rv;
}

/**
 * the AI's hands on the wheel: steer toward a point, slow for sharp turns, and lean away from walls the feelers touch
 * (three rays: ahead, ahead-left, ahead-right). Writes car.input.
 */
export function aiDrive(car: Car, tx: number, tz: number, world: World, want: number, reverseOk = true) {
  const dx = tx - car.x, dz = tz - car.z, dist = Math.hypot(dx, dz);
  const s = Math.sin(car.a), c = Math.cos(car.a);
  // angle to the target in the car's frame (positive = to the right side, r = (c, -s))
  const fwd = dx * s + dz * c, side = dx * c - dz * s;
  let ang = Math.atan2(side, fwd);
  const sp = car.speed, look = 4 + Math.abs(sp) * 0.5;
  const f0 = world.ray(car.x + s * car.hl, car.z + c * car.hl, s, c, look, 1);
  const la = car.a - 0.5, ra = car.a + 0.5;
  const fl = world.ray(car.x + s * car.hl, car.z + c * car.hl, Math.sin(la), Math.cos(la), look * 0.8, 1);
  const fr = world.ray(car.x + s * car.hl, car.z + c * car.hl, Math.sin(ra), Math.cos(ra), look * 0.8, 1);
  // the steer sign: +1 turns toward the car's right axis (c, -s)
  if (fl < look * 0.8 || fr < look * 0.8) ang += (fl < fr ? 1 : -1) * 0.6 * (1 - Math.min(fl, fr) / (look * 0.8));
  let steer = Math.max(-1, Math.min(1, ang * 1.8));
  let gas = Math.min(1, dist / 8) * want;
  // stuck against something ahead: back up turning the other way
  if (reverseOk && f0 < 1.6 && Math.abs(sp) < 1.5) { gas = -0.8; steer = -steer; }
  else if (Math.abs(ang) > 1.6 && dist < 14 && reverseOk) { gas = -0.6; steer = -Math.sign(ang); }
  else if (Math.abs(ang) > 0.7 && Math.abs(sp) > 9) gas *= 0.35;
  car.input.gas = gas; car.input.steer = steer; car.input.hand = Math.abs(ang) > 1.1 && Math.abs(sp) > 10;
}
