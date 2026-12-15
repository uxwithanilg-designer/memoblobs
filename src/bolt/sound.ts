// Featherbolt Wars sounds (sfx_bolt_*.mp3, made by scripts/gen_bolt_audio.py): the launcher's stretch and twang, bird
// cries and whooshes, every material hitting and breaking (wood, glass, ice, stone, metal), thuds, bombs from a pop to
// the mega melon, fuses, fire, frost, lightning, drills, dashes, splits and boomerangs, the Snatchers' squeaks, knockouts
// and laughs, splashes, coins, hearts, power-ups, crates and balloons, freed eggs and the falling crown, cannons and
// shells, the nest shield, boss roars and hits, fort and stage fanfares and the menu — each placed left or right by
// where it happens on screen.
import { audio, type Sound } from "@/lib/audio";

export const BOLT_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start",
  "stretch", "launch", "whoosh", "cry", "cry2",
  "wood_hit", "wood_break", "glass_break", "ice_break", "stone_hit", "stone_break", "metal_hit", "metal_break", "thud",
  "boom", "boom_big", "fuse", "fire", "freeze", "zap", "drill", "dash", "split", "boomerang", "drop", "grow",
  "foe_hurt", "foe_ko", "laugh", "taunt", "splash",
  "coin", "coins", "heart", "power", "crate", "pop", "egg_free", "crown",
  "cannon", "shell", "shield",
  "boss", "boss_hit", "boss_down",
  "fort_start", "fort_clear", "fail", "stage_clear", "new_bird", "travel", "star", "tick", "bonus",
] as const;
export type BoltSfx = (typeof BOLT_SFX)[number];
export const sfxName = (k: string): Sound => `a:bolt_${k}` as Sound;
export const BOLT_SOUNDS: Sound[] = BOLT_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<BoltSfx, number>> = {
  tap: 0.45, coin: 0.28, coins: 0.42, tick: 0.35, stretch: 0.35, launch: 0.55, whoosh: 0.4, cry: 0.5, cry2: 0.5,
  wood_hit: 0.45, wood_break: 0.55, glass_break: 0.5, ice_break: 0.5, stone_hit: 0.5, stone_break: 0.6, metal_hit: 0.45, metal_break: 0.55, thud: 0.4,
  boom: 0.85, boom_big: 1, fuse: 0.3, fire: 0.45, foe_hurt: 0.45, foe_ko: 0.55, laugh: 0.5, taunt: 0.45, pop: 0.45, splash: 0.5,
  fort_clear: 0.9, stage_clear: 0.95, bonus: 0.5, star: 0.5,
};
let lastAt: Record<string, number> = {};
/** play a sound; the same sound at most every `gap` seconds (so 30 planks breaking don't make 30 sounds at once) */
export function sfx(k: BoltSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number; gap?: number } = {}) {
  const now = performance.now() / 1000, gap = o.gap ?? 0.03;
  if (now - (lastAt[k] ?? -9) < gap) return;
  lastAt[k] = now;
  const big = k === "boom_big" || k === "stage_clear" || k === "boss" || k === "boss_down" || k === "fort_clear" || k === "boom";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: Math.max(-1, Math.min(1, o.pan ?? 0)), rate: o.rate, delay: o.delay, reverb: big ? 0.28 : 0.08, duck: k === "stage_clear" || k === "fort_clear" || k === "boss_down" });
}
export function resetSfx() { lastAt = {}; }
