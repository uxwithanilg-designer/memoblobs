// Stickman Cube Hunter's sounds (sfx_hunt_*.mp3, synthesised by scripts/gen_hunt_audio.py): every gun, reloads,
// bombs and blasts, the jetpack, jumps and landings, monster hits, squishes and the crunch of a cube monster bursting
// apart, the bosses' roars and slams, spawners, cages, coins, relics, lives, power-ups, the beacon, gates, towers
// toppling, splashes and lava sizzles, zone and stage fanfares and the menu sounds — placed left or right by where
// they happen.
import { audio, type Sound } from "@/lib/audio";

export const HUNT_SFX = [
  "gun_pistol", "gun_smg", "gun_shotgun", "gun_rifle", "gun_minigun", "gun_sniper", "gun_rocket", "gun_laser", "gun_flamer", "gun_tesla", "gun_plasma", "reload", "empty",
  "throw", "boom", "boom_big", "freeze", "meteor", "turret", "fuse", "jump", "jet", "land", "step", "hurt", "down", "revive",
  "hit", "squish", "crunch", "pop", "growl", "bat", "hiss", "bolt", "fireball", "roar", "slam", "stomp", "spawn", "shatter", "teleport", "web", "clack",
  "coin", "coin_big", "relic", "life", "medkit", "power", "chest", "cage", "cheer", "beacon", "beacon_done", "gate", "tower", "splash", "sizzle",
  "zone", "zone_clear", "stage_clear", "portal", "start", "fail", "boss", "warn", "combo", "tap", "open", "buy", "upgrade", "equip", "whoosh",
] as const;
export type HuntSfx = (typeof HUNT_SFX)[number];
export const sfxName = (k: string): Sound => `a:hunt_${k}` as Sound;
export const HUNT_SOUNDS: Sound[] = HUNT_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<HuntSfx, number>> = {
  gun_pistol: 0.3, gun_smg: 0.2, gun_minigun: 0.17, gun_rifle: 0.24, gun_shotgun: 0.42, gun_sniper: 0.45, gun_laser: 0.22, gun_flamer: 0.24, gun_tesla: 0.32, gun_plasma: 0.36,
  coin: 0.26, step: 0.16, hit: 0.3, squish: 0.4, crunch: 0.45, pop: 0.4, jet: 0.3, reload: 0.4, empty: 0.3,
  boom: 0.75, boom_big: 1, meteor: 0.9, stage_clear: 0.95, zone_clear: 0.85, tap: 0.4, warn: 0.55, combo: 0.5, bolt: 0.3, bat: 0.3, growl: 0.32, fireball: 0.4,
};
export function sfx(k: HuntSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "meteor" || k === "stage_clear" || k === "boss" || k === "roar" || k === "slam" || k === "tower";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.07, duck: k === "stage_clear" || k === "zone_clear" });
}
