// Jetstorm Squadron's sound effects (sfx_jet_*.mp3, synthesised by scripts/gen_jet_audio.py): the jet's engine and
// afterburner, cannons, the gatling, heavy shells, plasma and the rail lance, missile launches and locks, bomb drops,
// explosions big and small, flak, hits on armour, the warning tones, flares, pickups (coins, repairs, power-ups),
// wingmen on the radio, ships and airships going down, fanfares and the menu sounds — placed left or right by where
// they happen.
import { audio, type Sound } from "@/lib/audio";

export const JET_SFX = [
  "gun_twin", "gun_gatling", "gun_heavy", "gun_plasma", "gun_rail", "missile", "swarm", "hammer", "lock", "locked", "bomb", "boom", "boom_big", "flak",
  "hit", "hurt", "warn", "pullup", "flare", "boost", "coin", "repair", "life", "power", "ammo", "radio", "down", "sink", "crash", "respawn",
  "phase", "phase_clear", "stage_clear", "fail", "start", "boss", "tap", "open", "buy", "upgrade", "equip",
] as const;
export type JetSfx = (typeof JET_SFX)[number];
export const sfxName = (k: string): Sound => `a:jet_${k}` as Sound;
export const JET_SOUNDS: Sound[] = JET_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<JetSfx, number>> = { gun_twin: 0.28, gun_gatling: 0.24, gun_heavy: 0.4, gun_plasma: 0.32, coin: 0.38, flak: 0.5, hit: 0.4, boom: 0.8, boom_big: 1, stage_clear: 0.95, phase_clear: 0.85, tap: 0.4, lock: 0.35, warn: 0.6 };
export function sfx(k: JetSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "boom_big" || k === "stage_clear" || k === "sink" || k === "boss";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.06, duck: k === "stage_clear" || k === "phase_clear" });
}
