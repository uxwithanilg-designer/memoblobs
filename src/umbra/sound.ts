// Umbra Legion's sounds (sfx_umbra_*.mp3, synthesised by scripts/gen_umbra_audio.py): armoured footsteps, blade
// swings and hits for every blade, every sidearm, every bomb, the ARISE call and the shadows rising, the war horns and
// drums, captives, towers, banners and the relic cart, every unit's grunts and deaths, the bosses, the stage fanfares
// and the menu sounds. The music is made live in the game. Each sound is placed left or right and near or far by
// where it happens around you.
import { audio, type Sound } from "@/lib/audio";

export const UMBRA_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "whoosh", "coin",
  "step", "dash", "hurt", "heal", "heart", "power", "shield", "chest", "gem",
  "swing", "swing_heavy", "slash_hit", "heavy_hit", "spin", "slam", "crit", "burst",
  "xbow", "staff", "rune", "cannon", "storm", "repeat", "dragon", "eclipse", "bolt_hit", "zap",
  "throw", "bomb_soul", "bomb_fire", "bomb_frost", "bomb_thunder", "bomb_hole", "bomb_meteor", "burn", "freeze",
  "arise", "rise", "soul", "shadow_hit", "shadow_die", "army_full",
  "grunt_die", "brute_die", "giant_die", "rider_die", "mage_cast", "arrow", "arrow_hit", "giant_stomp", "wolf", "war_cry",
  "horn", "drums", "banner", "cage_open", "freed", "tower_hit", "tower_fall", "cart", "hold_tick", "checkpoint",
  "boss_intro", "boss_roar", "boss_hit", "boss_slam", "boss_fire", "boss_phase", "boss_down",
  "leg_start", "leg_clear", "stage_clear", "level", "warn", "tick", "combo", "hint", "fail",
] as const;
export type UmbraSfx = (typeof UMBRA_SFX)[number];
export const sfxName = (k: string): Sound => `a:umbra_${k}` as Sound;
export const UMBRA_SOUNDS: Sound[] = UMBRA_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<UmbraSfx, number>> = {
  tap: 0.4, coin: 0.22, step: 0.18, dash: 0.45, hurt: 0.55, heal: 0.45, heart: 0.6, power: 0.6, shield: 0.55, chest: 0.65, gem: 0.5,
  swing: 0.32, swing_heavy: 0.45, slash_hit: 0.3, heavy_hit: 0.5, spin: 0.4, slam: 0.7, crit: 0.5, burst: 0.85,
  xbow: 0.28, staff: 0.3, rune: 0.28, cannon: 0.55, storm: 0.38, repeat: 0.14, dragon: 0.6, eclipse: 0.6, bolt_hit: 0.22, zap: 0.3,
  throw: 0.4, bomb_soul: 0.8, bomb_fire: 0.75, bomb_frost: 0.7, bomb_thunder: 0.9, bomb_hole: 0.9, bomb_meteor: 1, burn: 0.3, freeze: 0.5,
  arise: 0.95, rise: 0.35, soul: 0.3, shadow_hit: 0.18, shadow_die: 0.3, army_full: 0.45,
  grunt_die: 0.3, brute_die: 0.45, giant_die: 0.75, rider_die: 0.4, mage_cast: 0.35, arrow: 0.22, arrow_hit: 0.25, giant_stomp: 0.6, wolf: 0.4, war_cry: 0.6,
  horn: 0.75, drums: 0.6, banner: 0.55, cage_open: 0.55, freed: 0.6, tower_hit: 0.4, tower_fall: 0.85, cart: 0.35, hold_tick: 0.35, checkpoint: 0.55,
  boss_intro: 1, boss_roar: 0.95, boss_hit: 0.35, boss_slam: 0.9, boss_fire: 0.7, boss_phase: 0.85, boss_down: 1,
  leg_start: 0.75, leg_clear: 0.85, stage_clear: 0.95, level: 0.75, warn: 0.45, tick: 0.4, combo: 0.45, hint: 0.45, fail: 0.7,
};
const BIG = new Set<UmbraSfx>(["arise", "bomb_meteor", "bomb_hole", "bomb_thunder", "stage_clear", "boss_intro", "boss_roar", "boss_down", "boss_slam", "horn", "tower_fall", "burst", "leg_clear", "level", "giant_die"]);
const DUCK = new Set<UmbraSfx>(["stage_clear", "leg_clear", "boss_intro", "boss_down", "level", "arise"]);
export function sfx(k: UmbraSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.35 : 0.12, duck: DUCK.has(k) });
}
