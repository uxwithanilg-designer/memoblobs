// Route Rumble's sounds (sfx_rr_*.mp3, synthesised by scripts/gen_rr_audio.py): the bus — its diesel rev, the air
// brakes' hiss, the folding doors, the stop bell's ding-ding, the ticket machine, the deep air horn, the bus wash's spray
// and brushes — plus tire screeches, crashes, glass, the road pirates' cars and guns, every roof gun you fit, rockets and
// drones, bullet hits and ricochets, every bomb, explosions small and huge, the sky train's horn and rumble, crowds,
// takedowns, the boss arriving, the jobs' rings and drop-offs, thunder, the radio, fanfares and the menu sounds. The game
// places each one left or right and near or far by where it happens around the camera; the big ones are stereo with a
// wide tail.
import { audio, type Sound } from "@/lib/audio";

export const RR_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "coin", "cash", "heart", "repair", "power", "shield", "nitro", "crate",
  "step", "hop", "land_foot", "door", "jack", "ignite", "hurt", "wasted", "paint", "scream", "wanted", "cleared", "track",
  "skid", "crash", "crash_big", "scrape", "horn", "glass", "jump", "land", "siren", "whoop", "rev",
  "pistol", "smg", "shotgun", "rifle", "rocket", "rail", "tesla", "burst", "minigun", "laser", "barrage",
  "enemy_shot", "enemy_mg", "enemy_rocket", "ricochet", "hit", "hit_armor",
  "throw", "drop", "pop", "emp", "shock", "flame", "beep", "jet", "whistle", "boom", "boom_big", "cluster",
  "takedown", "wrecked", "respawn", "checkpoint", "pickup", "deliver", "tick", "alarm", "warn", "radio", "chopper",
  "boss", "cannon", "slam", "thunder", "train", "train_horn", "phase", "phase_clear", "stage_clear", "fail", "combo", "whoosh",
  "bell", "hiss", "ticket", "wash",
] as const;
export type RrSfx = (typeof RR_SFX)[number];
export const sfxName = (k: string): Sound => `a:rr_${k}` as Sound;
export const RR_SOUNDS: Sound[] = RR_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<RrSfx, number>> = {
  tap: 0.4, coin: 0.26, cash: 0.4, step: 0.16, hop: 0.3, land_foot: 0.3, door: 0.5, jack: 0.55, ignite: 0.5, hurt: 0.4, scream: 0.32, wanted: 0.55, cleared: 0.6, track: 0.3, paint: 0.5,
  skid: 0.32, crash: 0.6, crash_big: 0.85, scrape: 0.35, horn: 0.35, glass: 0.4, siren: 0.3, whoop: 0.4,
  pistol: 0.3, smg: 0.24, shotgun: 0.42, rifle: 0.3, rocket: 0.38, rail: 0.45, tesla: 0.36, burst: 0.36, minigun: 0.22, laser: 0.2, barrage: 0.32,
  enemy_shot: 0.24, enemy_mg: 0.24, enemy_rocket: 0.35, ricochet: 0.22, hit: 0.32, hit_armor: 0.36,
  boom: 0.7, boom_big: 1, cluster: 0.7, takedown: 0.7, stage_clear: 0.95, phase_clear: 0.8, warn: 0.5, tick: 0.4, beep: 0.4, chopper: 0.45, thunder: 0.8, radio: 0.4,
  cannon: 0.85, train: 0.6, train_horn: 0.7, bell: 0.45, hiss: 0.42, ticket: 0.28, wash: 0.55,
};
const BIG = new Set<RrSfx>(["boom_big", "stage_clear", "boss", "cannon", "slam", "thunder", "jet", "wrecked", "takedown", "emp", "shock", "train_horn", "wasted"]);
export function sfx(k: RrSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.32 : 0.1, duck: k === "stage_clear" || k === "phase_clear" || k === "boss" });
}
