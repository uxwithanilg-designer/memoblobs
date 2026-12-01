// Getaway Gunner's road traffic: the gang's vehicles (and the convoy you escort, and the bosses), their riders, and
// everything that happens to them. Each vehicle drives in the truck's frame (the truck sits at z = 0 doing V m/s;
// a vehicle at z < 0 is behind it): it picks a slot behind you or alongside, closes in, weaves, its gunners shoot, the
// rammers come in for a hit, bomb karts try to reach your bumper. Shoot the driver and it swerves off the road; blow a
// tyre and it flips; strip its panels and plates; hit the fuel tank and it goes up. Wrecks stop dead on the road and
// burn as you leave them behind, and anything spinning or tumbling takes out whatever it hits.
import * as THREE from "three";
import { BEHAVIOUR, isBike, model, newCarPose, paintFor, type CarBatch, type CarPose, type ModelKind, type RigVariant, type VDef, type VehicleKind } from "./cars";
import { gearVis, newPersonPose, showGun, type PersonKind, type PersonPose } from "./people";
import { clamp } from "./util";
import type { World } from "./worlds";

export type EState = "chase" | "swerve" | "spin" | "flip" | "blown" | "wreck";
export interface Wheel { hp: number; flat: number; gone: boolean; spin: number }
export interface Fly { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; t: number; ph: number; rest: number }
export interface Rider {
  seat: number; kind: PersonKind; key: string; hp: number; max: number; alive: boolean; pose: PersonPose;
  shootCd: number; gun: boolean; fly: Fly | null; flash: number; locked: boolean; lockHp: number;
}
export interface Enemy {
  id: number; kind: ModelKind; variant: RigVariant | null; def: VDef; batchKey: string; pose: CarPose;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  yaw: number; pitch: number; roll: number; wy: number; wp: number; wr: number;
  hp: number; maxHp: number; partHp: Float32Array; wheels: Wheel[]; riders: Rider[];
  state: EState; t: number; stateT: number;
  slotX: number; slotZ: number; slotT: number; shootCd: number; ramT: number; ramCd: number;
  flash: number; burn: number; smokeT: number; stall: number; bounces: number;
  /** set on fire while still driving (napalm, the Inferno): seconds left, damage per second */
  fire: number; fireDps: number; fireT: number;
  air: boolean; alt: number; boss: boolean; elite: string | null; convoy: boolean; lieutenant: boolean;
  plates: number; weakLeft: number; weakMax: number; crates: number; lootDmg: number; tankDmg: number;
  counted: boolean; world: World; side: number; speed: number; agile: number;
  ram: boolean; shoots: boolean; range: number; coins: number; score: number;
  revT: number; attackT: number; phase: number; jumpT: number; bombT: number;
}

let nextId = 1;
const BIG_KINDS = new Set<ModelKind>(["rig", "warrig", "tank", "gunship", "megatruck", "dozer"]);
export const isBig = (k: ModelKind) => BIG_KINDS.has(k);

/** make a vehicle and its riders (`d` = how tough this stretch is, 0..1) */
export function makeEnemy(kind: ModelKind, w: World, d: number, o: { variant?: RigVariant; elite?: string; boss?: { name: string; color: string }; convoy?: boolean; armored?: boolean; seed?: number } = {}, batches: (def: VDef, key: string) => CarBatch): Enemy {
  const seed = o.seed ?? 0;
  const paint = o.convoy ? paintFor("rig", "#FFD23F", "#2A2A30", 1) : o.boss ? { ...paintFor(kind, w.gang.a, w.gang.b, seed), a: o.boss.color } : paintFor(kind, w.gang.a, w.gang.b, seed);
  if (o.convoy) { paint.body = "#2E8AE8"; paint.a = "#FFD23F"; }
  if (o.elite) { paint.a = "#FFD23F"; }
  const variant = o.variant ?? (kind === "rig" ? "gunners" : null);
  const def = model(kind, paint, { variant: variant ?? undefined });
  const key = `${kind}|${variant ?? ""}|${paint.body}|${paint.a}|${paint.b}`;
  batches(def, key);
  const beh = (BEHAVIOUR as Record<string, (typeof BEHAVIOUR)[VehicleKind]>)[kind] ?? { speed: 1, agile: 0.6, ram: false, shoot: true, range: 50, score: 3000, coins: 200 };
  const tough = 1.25 + d * 2.3;
  const hpBase = def.hp * (o.boss ? (1.4 + d * 1.7) * 4 : tough) * (o.elite ? 9 : 1) * (o.armored ? 1.25 : 1);
  const partHp = new Float32Array(def.parts.length);
  let plates = 0, weak = 0;
  def.parts.forEach((p, i) => {
    partHp[i] = p.hp > 0 ? p.hp * (p.plate ? 22 : 14) * (o.boss ? (3 + d * 2) * 4 : tough) * (o.armored && p.plate ? 1.5 : 1) : p.weak ? (o.boss ? 0 : 1) : 0;
    if (p.plate && p.hp > 0) plates++;
    if (p.weak && p.hp > 0) weak++;
  });
  const riders: Rider[] = def.seats.map((s, i) => {
    const rk: PersonKind = s.role === "hostage" ? "hostage" : s.role === "gunner" ? "gunman" : "thug";
    const pose = newPersonPose(rk);
    gearVis(rk, w.gang, pose.vis);
    const gun = s.role === "gunner" || s.role === "pillion" || (isBike(kind) && s.role === "driver");
    showGun(pose, rk, rk === "gunman" ? "mg" : gun ? "pistol" : null);
    const hp = (s.role === "hostage" ? 999 : rk === "gunman" ? 46 : 30) * (1 + d * 0.9) * (o.elite ? 1.5 : 1);
    return { seat: i, kind: rk, key: rk === "hostage" ? `hostage${i % 4}` : `${rk}:${w.id}`, hp, max: hp, alive: true, pose, shootCd: 1.5 + Math.random() * 2, gun, fly: null, flash: 0, locked: s.role === "hostage", lockHp: 140 * (1 + d) };
  });
  const air = def.air;
  return {
    id: nextId++, kind, variant, def, batchKey: key, pose: newCarPose(def),
    x: 0, y: air ? 12 : 0, z: -140, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, roll: 0, wy: 0, wp: 0, wr: 0,
    hp: hpBase, maxHp: hpBase, partHp, wheels: def.wheels.map(() => ({ hp: 34 * (1 + d), flat: 0, gone: false, spin: Math.random() * 6 })), riders,
    state: "chase", t: 0, stateT: 0, slotX: 0, slotZ: -30, slotT: 0, shootCd: 2 + Math.random() * 2, ramT: 0, ramCd: 4 + Math.random() * 5,
    flash: 0, burn: 0, smokeT: 0, stall: 0, bounces: 0, fire: 0, fireDps: 0, fireT: 0,
    air, alt: air ? 9 + Math.random() * 5 : 0, boss: !!o.boss, elite: o.elite ?? null, convoy: !!o.convoy, lieutenant: !!o.elite,
    plates, weakLeft: weak, weakMax: weak, crates: variant === "loot" ? 4 : 0, lootDmg: 0, tankDmg: 0,
    counted: false, world: w, side: Math.random() < 0.5 ? -1 : 1, speed: beh.speed, agile: beh.agile,
    ram: beh.ram, shoots: beh.shoot, range: beh.range, coins: beh.coins * (o.elite ? 4 : 1), score: beh.score * (o.elite ? 4 : 1),
    revT: Math.random() * 3, attackT: 3, phase: 0, jumpT: 4, bombT: 0,
  };
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();
/** a point on a vehicle (vehicle space) → truck space */
export function toWorld(e: Enemy, lx: number, ly: number, lz: number, out: THREE.Vector3) {
  _e.set(e.pitch, e.yaw, e.roll, "YXZ"); _q.setFromEuler(_e);
  return out.set(lx, ly, lz).applyQuaternion(_q).add(_v.set(e.x, e.y, e.z));
}
/** set a vehicle's pose for drawing */
export function poseOf(e: Enemy) {
  const p = e.pose;
  p.x = e.x; p.y = e.y; p.z = e.z; p.yaw = e.yaw; p.pitch = e.pitch; p.roll = e.roll;
  const dark = e.state === "wreck" || e.state === "blown" ? 0.28 : 1;
  const fl = e.flash > 0 ? 1.8 : 1;
  p.r = dark * fl; p.g = dark * fl; p.b = dark * fl * (e.state === "wreck" ? 0.9 : 1);
  if (e.convoy) { p.r *= 1; }
  for (let i = 0; i < p.shake.length; i++) p.shake[i] *= 0.82;
  return p;
}
/** the hit box size of a person on a seat */
export const RIDER_HALF: [number, number, number] = [0.3, 0.62, 0.26];
export const clampLane = (x: number) => clamp(x, -8.5, 8.5);
