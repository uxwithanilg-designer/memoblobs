// Wishwater Isles' sounds (sfx_wish_*.mp3, synthesised by scripts/gen_wish_audio.py): every blaster, splats and hits,
// bombs from a coconut bang to the wish nova, raccoon chitters, squeaks, slingshots and firecracker fuses, junk karts,
// tanks and gliders, jumps, landings and splashes, coins, gems, hearts and power-ups, fishing (cast, bite, reel, catch),
// the snack shack bell and till, hammering and the house-built fanfare, chests, spades and cages, villager cheers, the
// colour wave, boss horns, slams and lasers, phase and stage fanfares and the menu — placed left or right by where they
// happen.
import { audio, type Sound } from "@/lib/audio";

export const WISH_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start",
  "coin", "coins", "gem", "heart", "power", "star", "pearl", "item", "serve", "bell", "build", "built", "chest", "dig", "cage", "cheer",
  "jump", "jump2", "land", "splash", "hurt", "ko", "respawn", "whoosh", "bounce",
  "pop", "bubble", "seed", "scatter", "cannon", "rocket", "zap", "beam", "mortar", "comet",
  "hit", "splat", "clank", "shield",
  "throw", "boom", "boom_big", "jelly", "freeze", "thunder", "nova",
  "chitter", "squeak", "sling", "fuse", "kart", "tank", "glide", "burrow", "laugh",
  "cast", "bite", "reel", "catch", "snap",
  "phase", "phase_clear", "stage_clear", "wave", "fail", "warn", "boss", "boss_hit", "boss_down", "slam", "laser", "crash", "tick",
] as const;
export type WishSfx = (typeof WISH_SFX)[number];
export const sfxName = (k: string): Sound => `a:wish_${k}` as Sound;
export const WISH_SOUNDS: Sound[] = WISH_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<WishSfx, number>> = {
  coin: 0.3, coins: 0.45, gem: 0.4, item: 0.45, tap: 0.45, pop: 0.32, bubble: 0.3, seed: 0.22, scatter: 0.4, cannon: 0.5, rocket: 0.4, zap: 0.38, beam: 0.42, mortar: 0.5, comet: 0.36,
  hit: 0.35, splat: 0.55, clank: 0.4, chitter: 0.35, squeak: 0.35, sling: 0.3, fuse: 0.3, kart: 0.35, tank: 0.5, glide: 0.35, laugh: 0.4,
  boom: 0.8, boom_big: 1, stage_clear: 0.95, phase_clear: 0.85, wave: 0.7, warn: 0.55, jump: 0.35, jump2: 0.4, land: 0.3, reel: 0.3, tick: 0.4, bell: 0.55,
};
export function sfx(k: WishSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "boss_down" || k === "slam" || k === "nova" || k === "wave" || k === "crash" || k === "thunder";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.08, duck: k === "stage_clear" || k === "phase_clear" });
}
