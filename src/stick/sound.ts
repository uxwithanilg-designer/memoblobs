// Stickman Neonstrike's sounds (sfx_stick_*.mp3, synthesised by scripts/gen_stick_audio.py): blade swings and hits
// for every blade, the guns, rockets, beams and arcs, the special bombs, bullet deflects, footsteps, jumps, dashes and
// landings, enemy shots, sniper locks, drone hums, punches, ragdoll thuds, glitch-outs, cages, pylons, the core alarm,
// gems, lives, power-ups, the boss's roar and stomps, zone and stage fanfares and the menu sounds — placed left or
// right by where they happen.
import { audio, type Sound } from "@/lib/audio";

export const STICK_SFX = [
  "swing", "swing_heavy", "slash_hit", "slash_crit", "clang", "deflect", "gun_blaster", "gun_smg", "gun_shotgun", "gun_rail", "gun_minigun", "gun_rocket", "gun_laser", "gun_tesla",
  "grenade", "cluster", "emp", "orbital", "blackhole", "clones", "boom", "boom_big", "jump", "land", "dash", "step", "hurt", "punch", "kick", "thud", "glitch",
  "enemy_shot", "sniper_lock", "sniper_shot", "drone", "jet", "throw", "slam", "roar", "laser_wall", "cage", "pylon", "core_alarm", "gem", "life", "medkit", "power",
  "zone", "zone_clear", "stage_clear", "portal", "fail", "start", "boss", "warn", "combo", "tap", "open", "buy", "upgrade", "equip", "whoosh",
] as const;
export type StickSfx = (typeof STICK_SFX)[number];
export const sfxName = (k: string): Sound => `a:stick_${k}` as Sound;
export const STICK_SOUNDS: Sound[] = STICK_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "gem"] as const).map(sfxName);

const GAIN: Partial<Record<StickSfx, number>> = {
  gun_blaster: 0.26, gun_smg: 0.2, gun_minigun: 0.18, gun_shotgun: 0.38, gun_rail: 0.42, gem: 0.28, step: 0.18, swing: 0.5, slash_hit: 0.55, punch: 0.45, thud: 0.4,
  boom: 0.75, boom_big: 1, orbital: 1, blackhole: 0.95, stage_clear: 0.95, zone_clear: 0.85, tap: 0.4, warn: 0.55, combo: 0.5, enemy_shot: 0.3, drone: 0.3, glitch: 0.35,
};
export function sfx(k: StickSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "orbital" || k === "blackhole" || k === "stage_clear" || k === "boss" || k === "roar" || k === "slam";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.07, duck: k === "stage_clear" || k === "zone_clear" });
}
