// Horde Breakers' sounds (sfx_horde_*.mp3, synthesised by scripts/gen_horde_audio.py): the rifle, SMG, shotgun,
// minigun, rocket tube, flamer, laser and storm coil; grenades, airstrikes, napalm, the cryo bomb, mortar shells and
// the mini nuke; explosions, splats, zombie groans, growls, screeches and bites, crows, acid spit, bloaters bursting,
// hits, coins, lives, medkits, power-ups, recruits, gates, crates and cages, the warnings, the boss's roar, stomps
// and throws, sector and stage fanfares and the menu sounds — placed left or right by where they happen.
import { audio, type Sound } from "@/lib/audio";

export const HORDE_SFX = [
  "gun_rifle", "gun_smg", "gun_shotgun", "gun_minigun", "gun_rocket", "gun_flamer", "gun_laser", "gun_tesla", "grenade", "airstrike", "napalm", "freeze", "mortar", "nuke",
  "boom", "boom_big", "splat", "groan", "growl", "screech", "crow", "spit", "acid", "hit", "hurt", "bite", "pop", "coin", "life", "medkit", "power", "recruit",
  "gate", "gate_bad", "crate", "cage", "shield", "warn", "stomp", "throw", "roar", "respawn", "sector", "sector_clear", "stage_clear", "fail", "start", "boss",
  "tap", "open", "buy", "upgrade", "equip", "combo", "whoosh",
] as const;
export type HordeSfx = (typeof HORDE_SFX)[number];
export const sfxName = (k: string): Sound => `a:horde_${k}` as Sound;
export const HORDE_SOUNDS: Sound[] = HORDE_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<HordeSfx, number>> = { gun_rifle: 0.3, gun_smg: 0.24, gun_minigun: 0.22, gun_shotgun: 0.42, coin: 0.32, splat: 0.4, groan: 0.35, growl: 0.4, hit: 0.3, boom: 0.75, boom_big: 1, nuke: 1, stage_clear: 0.95, sector_clear: 0.85, tap: 0.4, warn: 0.55, combo: 0.5 };
export function sfx(k: HordeSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "nuke" || k === "stage_clear" || k === "boss" || k === "roar" || k === "airstrike";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.06, duck: k === "stage_clear" || k === "sector_clear" });
}
