// Stormblade Royale's sounds (sfx_blade_*.mp3, synthesised by scripts/gen_blade_audio.py): sword, axe, hammer, spear,
// scythe and dagger swings and their hits, metal clangs, the charge-up and the dash strike, every gun, bow and spell,
// each champion's special power, bombs and blasts, footsteps, hurts and knock-outs, monster growls and death cries,
// rival champions falling, the storm, chests, gold, gems, potions, power-ups, level-ups, the crown circle, obelisks,
// the boss's roar and slams, round and stage fanfares and the menu sounds — placed left or right by where they happen.
import { audio, type Sound } from "@/lib/audio";

export const BLADE_SFX = [
  "swing", "swing_heavy", "swing_fast", "hit", "hit_heavy", "crit", "clang", "charge", "dash", "block",
  "shot", "bolt", "blunder", "magic", "fireball", "cannon", "arc",
  "nova", "blink", "slam", "javelin", "storm", "barrage", "whirl", "aegis", "clones", "grenade", "freeze", "rift",
  "throw", "boom", "boom_big", "frost", "thunder", "poison", "holy",
  "step", "hurt", "down", "revive", "levelup", "growl", "screech", "bones", "squish", "howl", "rival_down", "crowd",
  "storm_wind", "chest", "coin", "gem", "potion", "power", "life", "crown", "obelisk", "obelisk_fall", "spawn",
  "roar", "boss_slam", "warn", "round", "round_clear", "stage_clear", "victory", "portal", "start", "fail", "boss",
  "tap", "open", "buy", "upgrade", "equip", "whoosh", "combo",
] as const;
export type BladeSfx = (typeof BLADE_SFX)[number];
export const sfxName = (k: string): Sound => `a:blade_${k}` as Sound;
export const BLADE_SOUNDS: Sound[] = BLADE_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<BladeSfx, number>> = {
  swing: 0.45, swing_fast: 0.35, swing_heavy: 0.6, hit: 0.45, step: 0.15, coin: 0.25, gem: 0.3, shot: 0.3, bolt: 0.32, magic: 0.3, blunder: 0.45, arc: 0.32,
  boom: 0.75, boom_big: 1, stage_clear: 0.95, round_clear: 0.85, victory: 0.95, tap: 0.4, warn: 0.55, combo: 0.5, growl: 0.35, screech: 0.35, bones: 0.4, squish: 0.4, howl: 0.4,
  storm_wind: 0.4, crowd: 0.5,
};
export function sfx(k: BladeSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "roar" || k === "boss_slam" || k === "victory" || k === "thunder" || k === "slam" || k === "nova";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.08, duck: k === "stage_clear" || k === "round_clear" || k === "victory" });
}
