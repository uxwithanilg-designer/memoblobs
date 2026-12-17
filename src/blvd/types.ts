// Boulevard Blitz: the shapes of everything that moves. The game keeps fixed pools of these (no objects are made while
// playing); "on" says whether a slot is in use.
import type * as THREE from "three";
import type { CarKind, PickKind, RaidKind } from "./models";
import type { Pool } from "./pool";
import type { BombDef, PowerId } from "./gear";

/** traffic, parked cars, the road pirates (gang, their lieutenant, a getaway target, convoy trucks) and the police / army */
export type Role = "traffic" | "gang" | "target" | "convoy" | "lt" | "parked" | "cop";
export type Nav = "toward" | "flee" | "wander" | "cruise";
export interface Car {
  on: boolean; id: number; kind: CarKind; role: Role; pool: Pool | null; slot: number;
  x: number; z: number; y: number; vy: number; yaw: number; speed: number; top: number; acc: number; turn: number; kvx: number; kvz: number; spin: number;
  hp: number; max: number; r: number; mass: number; L: number;
  // road navigation
  ni: number; nj: number; pi: number; pj: number; nav: Nav; lane: number; think: number; stuck: number; back: number; gx: number; gz: number; direct: boolean;
  // combat: gun 0 none, 1 machine gun, 2 rockets, 3 tank cannon (lobbed shells on red rings)
  gunCD: number; gun: 0 | 1 | 2 | 3; dmg: number; stun: number; slow: number; burn: number; flash: number; wreck: number; carry: number; name: string; bonus: number; hitBy: number; airT: number; siren: number;
  /** a car you're asked to steal (Hot Wheels): it wears a marker */
  mark: number; turret: number; turretSlot: number;
  body: THREE.Color; trim: THREE.Color;
}
export interface Air { on: boolean; kind: "chopper" | "drone"; slot: number; rot: number; x: number; y: number; z: number; yaw: number; vx: number; vz: number; hp: number; max: number; t: number; gunCD: number; rocketCD: number; flash: number; orbit: number; dead: number; vy: number; cop: boolean }
export interface Shot {
  on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; dmg: number; mine: boolean; splash: number; home: number; air: number;
  pierce: number; col: THREE.Color; size: number; kind: 0 | 1 | 2 | 3; /** 0 bullet, 1 rocket, 2 energy, 3 shell (lobbed, lands on a warning ring) */ tx: number; tz: number; hitId: number;
}
export interface BombObj { on: boolean; def: BombDef; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; stick: number; mine: boolean; state: 0 | 1 | 2; /** 0 flying, 1 resting (mine, fire), 2 done */ ax: number; az: number; life: number; slot: number; /** 0 none, 1 barrier pool, 2 bomb pool */ pool: 0 | 1 | 2 }
export interface Pick { on: boolean; kind: PickKind; power: PowerId | null; x: number; y: number; z: number; vx: number; vz: number; vy: number; t: number; slot: number; life: number }
export type RingKind = "drop" | "check" | "garage" | "paint" | "depot" | "stop" | "bay" | "rescue" | "station" | "trap";
export interface Ring { on: boolean; kind: RingKind; x: number; z: number; r: number; t: number; hold: number; need: number; slot: number; timer: number; color: string }
export interface Raid { on: boolean; kind: RaidKind; x: number; z: number; ry: number; hp: number; max: number; slot: number; top: number; cd: number; flash: number; aim: number; y: number }
export interface Warn { on: boolean; x: number; z: number; r: number; t: number; max: number; dmg: number; mine: boolean; kind: 0 | 1 }
export interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
/** a person on the sidewalk: walks the block's sidewalk loop, panics and runs, gets knocked over and gets back up */
export interface Ped {
  on: boolean; slot: number; bi: number; bj: number; t: number; dir: number; speed: number; ph: number;
  x: number; z: number; y: number; vx: number; vz: number; vy: number; yaw: number; spin: number;
  state: 0 | 1 | 2 | 3 | 4 | 5 | 6; /** 0 walk, 1 panic, 2 knocked down, 3 getting up, 4 waiting for the bus, 5 boarding, 6 getting off */ st: number; fx: number; fz: number;
  /** waiting: arms up and waving (stranded) or just standing; which stop they wait at */ wave: number; stop: number;
}
