// Siren Strike's sounds (sfx_siren_*.mp3, synthesised by scripts/gen_siren_audio.py): sirens and whoops, tire
// screeches, crashes, glass, horns, jumps and landings, every roof gun, the gang's guns, rockets and choppers, bullet
// hits and ricochets, every bomb (spikes, sticky, EMP, cluster, mine, shockwave, flame, air strike), explosions small
// and huge, takedowns, the boss arriving, the missions' pick-ups, drop-offs, check rings, defuse beeps and alarms,
// thunder, the radio, fanfares and the menu sounds. The game places each one left or right and near or far by where
// it happens around the camera; the big ones are stereo with a wide tail.
import { audio, type Sound } from "@/lib/audio";

export const SIREN_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "coin", "cash", "heart", "repair", "power", "shield", "nitro", "crate", "evidence",
  "skid", "crash", "crash_big", "scrape", "horn", "glass", "jump", "land", "siren", "whoop", "rev",
  "twin", "hammer", "scatter", "rocket", "rail", "tesla", "flak", "plasma", "gatling", "laser", "barrage",
  "enemy_shot", "enemy_mg", "enemy_rocket", "ricochet", "hit", "hit_armor",
  "throw", "drop", "spikes", "pop", "emp", "shock", "flame", "beep", "jet", "whistle", "boom", "boom_big", "cluster",
  "takedown", "wrecked", "respawn", "checkpoint", "pickup", "deliver", "defused", "tick", "alarm", "warn", "radio", "chopper",
  "boss", "cannon", "slam", "thunder", "phase", "phase_clear", "stage_clear", "fail", "combo", "whoosh",
] as const;
export type SirenSfx = (typeof SIREN_SFX)[number];
export const sfxName = (k: string): Sound => `a:siren_${k}` as Sound;
export const SIREN_SOUNDS: Sound[] = SIREN_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<SirenSfx, number>> = {
  tap: 0.4, coin: 0.26, cash: 0.4, evidence: 0.5, skid: 0.32, crash: 0.6, crash_big: 0.85, scrape: 0.35, horn: 0.35, glass: 0.4, siren: 0.32, whoop: 0.42,
  twin: 0.26, hammer: 0.3, scatter: 0.4, rocket: 0.38, rail: 0.45, tesla: 0.36, flak: 0.36, plasma: 0.38, gatling: 0.22, laser: 0.2, barrage: 0.32,
  enemy_shot: 0.24, enemy_mg: 0.24, enemy_rocket: 0.35, ricochet: 0.22, hit: 0.32, hit_armor: 0.36,
  boom: 0.7, boom_big: 1, cluster: 0.7, takedown: 0.7, stage_clear: 0.95, phase_clear: 0.8, warn: 0.5, tick: 0.4, beep: 0.4, chopper: 0.45, thunder: 0.8, radio: 0.4,
};
const BIG = new Set<SirenSfx>(["boom_big", "stage_clear", "boss", "cannon", "slam", "thunder", "jet", "wrecked", "takedown", "emp", "shock"]);
export function sfx(k: SirenSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.32 : 0.1, duck: k === "stage_clear" || k === "phase_clear" || k === "boss" });
}
