// Sinkhole Havoc's sounds (sfx_sink_*.mp3, synthesised by scripts/gen_sink_audio.py): gulps from a pop to a
// building-sized rumble, crunches, glass, little screams, car horns, moos, barks and clucks, splashes, coins, gems,
// power-ups, size-ups, every gun (spitter, twin, scatter, rail, rocket, tesla, mortar), hits, bombs and blasts, freeze,
// magnet and nova, swallowing a rival hole, being swallowed, the shield and turbo, warnings, the titan's stomp, roar and
// laser, sirens, the train horn, sky drops whistling down and landing, phase and stage fanfares and the menu sounds —
// placed left or right by where they happen.
import { audio, type Sound } from "@/lib/audio";

export const SINK_SFX = [
  "gulp", "gulp_mid", "gulp_big", "gulp_huge", "crunch", "glass", "scream", "honk", "moo", "bark", "cluck", "splash", "crumble", "rumble",
  "coin", "gem", "power", "heart", "sizeup", "sizeup_big", "combo", "frenzy",
  "shot", "twin", "scatter", "rail", "rocket", "tesla", "mortar", "hit", "hit_bld",
  "throw", "boom", "boom_big", "freeze", "magnet", "nova",
  "eat_rival", "eaten", "respawn", "shield", "turbo", "warn", "stomp", "roar", "laser", "siren", "train", "drop", "land",
  "phase", "phase_clear", "stage_clear", "fail", "start", "boss", "tap", "open", "buy", "upgrade", "equip", "whoosh",
] as const;
export type SinkSfx = (typeof SINK_SFX)[number];
export const sfxName = (k: string): Sound => `a:sink_${k}` as Sound;
export const SINK_SOUNDS: Sound[] = SINK_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<SinkSfx, number>> = {
  gulp: 0.5, gulp_mid: 0.6, gulp_big: 0.8, gulp_huge: 1, crunch: 0.5, glass: 0.4, scream: 0.32, honk: 0.35, moo: 0.4, bark: 0.35, cluck: 0.35, coin: 0.28, gem: 0.35,
  shot: 0.35, twin: 0.35, scatter: 0.4, rail: 0.4, rocket: 0.4, tesla: 0.38, mortar: 0.45, hit: 0.45, hit_bld: 0.35, boom: 0.75, boom_big: 1,
  stage_clear: 0.95, phase_clear: 0.85, tap: 0.4, warn: 0.55, combo: 0.45, train: 0.5, siren: 0.35, drop: 0.4, land: 0.6,
};
export function sfx(k: SinkSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "roar" || k === "stomp" || k === "gulp_huge" || k === "eat_rival" || k === "nova" || k === "crumble";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.08, duck: k === "stage_clear" || k === "phase_clear" });
}
