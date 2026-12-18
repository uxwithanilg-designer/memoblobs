// Brinefire Corsairs' sounds (sfx_brine_*.mp3, synthesised by scripts/gen_brine_audio.py): the ship (sails filling,
// timbers creaking, the bow cutting the waves, the boost, hull hits and repairs), every shot your cannons can load,
// enemy guns, mortar whistles and splashes, the specials (powder kegs, fire barrels, mortars, chain storm, thunder
// call, maelstrom), ships sinking and exploding, forts, treasure, the storm, the sea bosses, the fanfares and the menu.
// The music is made live in the game. Each sound is placed left or right and near or far by where it happens.
import { audio, type Sound } from "@/lib/audio";

export const BRINE_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "whoosh", "coin",
  "sail", "creak", "bow", "boost", "hurt", "heal", "heart", "power", "shield", "chest", "barrel", "bottle", "crew_up",
  "cannon", "cannon_chain", "cannon_grape", "cannon_fire", "cannon_frost", "cannon_bomb", "cannon_thunder", "cannon_star",
  "foe_cannon", "mortar_fire", "whistle", "splash", "big_splash", "hit_wood", "hit_big", "burn", "freeze", "zap",
  "keg", "keg_boom", "barrels", "mortar", "chainstorm", "thunder", "whirl",
  "sink", "explode", "ram", "foe_horn", "bell", "fort_fire", "tower_hit", "tower_fall",
  "haul", "mark_tick", "merchant_hit", "merchant_saved", "storm_wind", "thunder_clap", "gull",
  "boss_intro", "boss_roar", "boss_hit", "boss_burst", "boss_spit", "boss_frost", "boss_lava", "boss_phase", "boss_down", "ghost_fade", "tentacle",
  "leg_start", "leg_clear", "stage_clear", "level", "warn", "tick", "combo", "hint", "fail", "checkpoint",
] as const;
export type BrineSfx = (typeof BRINE_SFX)[number];
export const sfxName = (k: string): Sound => `a:brine_${k}` as Sound;
export const BRINE_SOUNDS: Sound[] = BRINE_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<BrineSfx, number>> = {
  tap: 0.4, coin: 0.2, sail: 0.4, creak: 0.3, bow: 0.25, boost: 0.6, hurt: 0.5, heal: 0.45, heart: 0.6, power: 0.6, shield: 0.55, chest: 0.65, barrel: 0.45, bottle: 0.5, crew_up: 0.75,
  cannon: 0.5, cannon_chain: 0.5, cannon_grape: 0.45, cannon_fire: 0.5, cannon_frost: 0.5, cannon_bomb: 0.55, cannon_thunder: 0.55, cannon_star: 0.55,
  foe_cannon: 0.4, mortar_fire: 0.5, whistle: 0.35, splash: 0.28, big_splash: 0.6, hit_wood: 0.42, hit_big: 0.6, burn: 0.3, freeze: 0.45, zap: 0.4,
  keg: 0.5, keg_boom: 0.85, barrels: 0.6, mortar: 0.7, chainstorm: 0.8, thunder: 0.95, whirl: 0.85,
  sink: 0.6, explode: 0.85, ram: 0.7, foe_horn: 0.6, bell: 0.55, fort_fire: 0.5, tower_hit: 0.4, tower_fall: 0.85,
  haul: 0.75, mark_tick: 0.3, merchant_hit: 0.45, merchant_saved: 0.8, storm_wind: 0.6, thunder_clap: 0.8, gull: 0.3,
  boss_intro: 1, boss_roar: 0.95, boss_hit: 0.3, boss_burst: 0.9, boss_spit: 0.6, boss_frost: 0.65, boss_lava: 0.7, boss_phase: 0.85, boss_down: 1, ghost_fade: 0.7, tentacle: 0.7,
  leg_start: 0.75, leg_clear: 0.85, stage_clear: 0.95, level: 0.75, warn: 0.45, tick: 0.4, combo: 0.45, hint: 0.45, fail: 0.7, checkpoint: 0.55,
};
const BIG = new Set<BrineSfx>(["keg_boom", "thunder", "whirl", "explode", "stage_clear", "boss_intro", "boss_roar", "boss_down", "boss_burst", "tower_fall", "thunder_clap", "leg_clear", "level", "mortar", "big_splash", "sink"]);
const DUCK = new Set<BrineSfx>(["stage_clear", "leg_clear", "boss_intro", "boss_down", "level"]);
export function sfx(k: BrineSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.35 : 0.12, duck: DUCK.has(k) });
}
