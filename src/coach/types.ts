// Cliffhanger Coach: the shapes of everything that moves in a stage. The game keeps fixed pools of these (no objects
// are made while playing); "on" says whether a slot is in use. Things on the road live in road coordinates: s, the
// distance along the road, and u, metres right of the centre line.
import type * as THREE from "three";
import type { CarKind, BossKind } from "./regions";
import type { BombId, PowerId } from "./gear";
import type { RaiderKind, PickKind } from "./models";
import type { StopInfo } from "./road";

export type RState = "wait" | "board" | "seat" | "alight" | "fly" | "down" | "away";
export interface Rider {
  on: boolean; id: number; type: number; st: RState; seat: number; dest: number; vip: boolean; fare: number; worst: number; grip: number; slot: number;
  ox: number; oz: number; oy: number; vx: number; vz: number; vy: number; stress: number;
  x: number; y: number; z: number; wx: number; wy: number; wz: number; yaw: number; spin: number; roll: number; t: number; delay: number;
  sx: number; sy: number; sz: number; ex: number; ey: number; ez: number; stop: number; road: boolean; face: number; mood: number; whoaT: number;
  skin: THREE.Color; top: THREE.Color; bot: THREE.Color; hat: THREE.Color; acc: THREE.Color; style: [number, number, number, number];
}
export interface Stop { on: boolean; info: StopInfo; waiting: number[]; slot: number; sign: number; state: "ahead" | "dock" | "done" | "missed"; t: number; spawned: boolean; boardN: number; offN: number; coins: number }
export interface Car {
  on: boolean; kind: CarKind; slot: number; s: number; u: number; v: number; lane: number; L: number; W: number; tu: number; honkT: number;
  wreck: number; x: number; y: number; z: number; wx: number; wz: number; wy: number; yaw: number; spin: number; body: string; flash: number; hitT: number;
}
export interface Animal { on: boolean; kind: number; slot: number; s: number; u: number; du: number; t: number; hop: number; flee: number; yaw: number; bonk: number; x: number; y: number; z: number; vy: number; vx: number; vz: number }
export type ObstKind = "rock" | "bump" | "ramp" | "goo" | "peel" | "glue" | "crate";
export interface Obst { on: boolean; kind: ObstKind; slot: number; s: number; u: number; w: number; t: number; life: number; y: number; vy: number; hp: number; fall: boolean; owner: number }
export interface Pick { on: boolean; kind: PickKind; power: PowerId | null; slot: number; s: number; u: number; y: number; t: number; fly: number; x: number; z: number }
export interface Raider {
  on: boolean; kind: RaiderKind; slot: number; s: number; u: number; v: number; y: number; hp: number; max: number; tu: number; cd: number; flash: number; stun: number; slow: number; spin: number;
  wreck: number; x: number; z: number; wy: number; yaw: number; grab: number; target: number; side: number; name: string; minion: boolean;
}
export interface Shot { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; dmg: number; mine: boolean; splash: number; home: number; col: THREE.Color; size: number; lob: boolean; tgt: number; stun: number; slow: number }
export interface Warn { on: boolean; s: number; u: number; r: number; t: number; max: number; dmg: number; kind: 0 | 1 | 2 }
export interface Pop { on: boolean; x: number; y: number; z: number; t: number; text: string; color: string; big: boolean }
export interface Beam { on: boolean; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; c: THREE.Color; w: number }
export interface BossState { on: boolean; kind: BossKind; name: string; s: number; u: number; v: number; y: number; hp: number; max: number; phase: number; t: number; cd: number; flash: number; dead: number; x: number; z: number; yaw: number; spin: number; tu: number; ramT: number; hook: number; intro: boolean; wy: number }
export interface BombObj { id: BombId }
