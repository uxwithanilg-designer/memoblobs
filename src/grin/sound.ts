// Grinjack's sounds (sfx_grin_*.mp3, synthesised by scripts/gen_grin_audio.py): footsteps on carpet, concrete and
// water, breathing, hurt and heal; every pickup and power-up; fragments, fuses, the power coming back, cages, the
// checkpoints, the exit and the elevator; every light gun with its hits and pops; every bomb; the hounds, moths,
// balloons, smilers, crawlers and mannequins; Grinjack's spring hops, crank, laugh and the stinger when he spots you;
// the boss; the floor, stage and level fanfares and the menu sounds. The hum of the lamps and the music are made live
// in the game. Each sound is placed left or right and near or far by where it happens around you.
import { audio, type Sound } from "@/lib/audio";

export const GRIN_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "whoosh", "coin",
  "step", "step_hard", "step_water", "breath", "hurt", "heal", "battery", "heart", "power", "shield", "magnet", "ghost", "radar", "double", "stop", "crate",
  "fragment", "fragment_all", "fuse", "power_on", "cage_open", "rescued", "checkpoint", "exit_open", "exit_enter", "elevator", "ding", "caught", "respawn", "low_battery", "empty",
  "flash", "strobe", "beam", "prism", "arc", "flare", "laser", "sun", "hit", "pop", "boom", "boom_big",
  "throw", "flashbang", "glow", "decoy", "freeze", "ward", "nova",
  "hound", "bite", "moth", "balloon", "balloon_pop", "smiler", "crawler", "mannequin",
  "boing", "crank", "laugh", "spot", "jingle", "stun", "roar", "heartbeat",
  "boss_intro", "boss_slam", "boss_throw", "boss_hit", "boss_phase", "boss_down",
  "floor_start", "floor_clear", "stage_clear", "level", "warn", "tick", "combo", "hint",
] as const;
export type GrinSfx = (typeof GRIN_SFX)[number];
export const sfxName = (k: string): Sound => `a:grin_${k}` as Sound;
export const GRIN_SOUNDS: Sound[] = GRIN_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<GrinSfx, number>> = {
  tap: 0.4, coin: 0.24, step: 0.22, step_hard: 0.24, step_water: 0.3, breath: 0.3, hurt: 0.55, heal: 0.45, battery: 0.45,
  fragment: 0.7, fragment_all: 0.85, fuse: 0.6, power_on: 0.85, cage_open: 0.6, rescued: 0.6, checkpoint: 0.55, exit_open: 0.8, exit_enter: 0.7, elevator: 0.6, ding: 0.6, caught: 0.95, respawn: 0.55, low_battery: 0.4, empty: 0.35,
  flash: 0.26, strobe: 0.16, beam: 0.4, prism: 0.36, arc: 0.34, flare: 0.42, laser: 0.14, sun: 0.6, hit: 0.24, pop: 0.42, boom: 0.65, boom_big: 0.95,
  throw: 0.4, flashbang: 0.8, glow: 0.6, decoy: 0.55, freeze: 0.6, ward: 0.55, nova: 1,
  hound: 0.45, bite: 0.5, moth: 0.3, balloon: 0.3, balloon_pop: 0.45, smiler: 0.5, crawler: 0.4, mannequin: 0.45,
  boing: 0.5, crank: 0.5, laugh: 0.75, spot: 0.85, jingle: 0.45, stun: 0.6, roar: 0.85, heartbeat: 0.5,
  boss_intro: 1, boss_slam: 0.9, boss_throw: 0.5, boss_hit: 0.35, boss_phase: 0.85, boss_down: 1,
  floor_start: 0.75, floor_clear: 0.85, stage_clear: 0.95, level: 0.75, warn: 0.45, tick: 0.4, combo: 0.45, hint: 0.45,
};
const BIG = new Set<GrinSfx>(["boom_big", "stage_clear", "boss_intro", "boss_down", "boss_slam", "nova", "flashbang", "roar", "laugh", "spot", "floor_clear", "level", "power_on", "exit_open", "caught"]);
const DUCK = new Set<GrinSfx>(["stage_clear", "floor_clear", "boss_intro", "boss_down", "level", "caught", "spot"]);
export function sfx(k: GrinSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.35 : 0.14, duck: DUCK.has(k) });
}
