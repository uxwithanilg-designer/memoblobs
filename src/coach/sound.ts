// Cliffhanger Coach's sounds (sfx_coach_*.mp3, synthesised by scripts/gen_coach_audio.py): the coach's horn, air brakes,
// bumps, rumble strips, crashes and guard-rail scrapes, jumps and landings; the riders' whoas, yelps and cheers, their
// hops on and off, splashes and bonks; the stop bell, the fare register and the stars; every roof turret (pop, bubble,
// pie, paint, rocket, zap, snow, laser) with hits and splats; the Rascals' buzzing engines, honks, hooks and goo; every
// bomb (banana peels, boom crate, glue, fireworks, thunder drum, the air drop's plane and whistles); explosions, rock
// falls, gusts, thunder, animals; the boss and the stage fanfares and the menu sounds. The engine hum and the wind are
// made live in the game. Each sound is placed left or right and near or far by where it happens around the camera.
import { audio, type Sound } from "@/lib/audio";

export const COACH_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "whoosh",
  "coin", "cash", "heart", "power", "belt", "shield", "magnet", "slowmo", "crate",
  "horn", "horn_car", "brake", "skid", "bump", "thud", "rumble", "crash", "crash_big", "scrape", "rail", "jump", "land", "hiss", "bell",
  "whoa", "yelp", "wee", "cheer", "grumble", "hop", "splash", "bonk", "yay",
  "stop_near", "boarded", "fare", "star", "missed",
  "pop", "bubble", "pie", "paint", "rocket", "zap", "snow", "laser", "hit", "splat", "boom", "boom_big",
  "raider", "rascal", "hook", "goo", "takedown", "banana", "glue", "drop", "firework", "drum", "plane", "whistle",
  "rocks", "warn", "gust", "storm", "moo", "baa",
  "leg", "leg_clear", "stage_clear", "boss", "slam", "fail", "tick", "combo", "region",
] as const;
export type CoachSfx = (typeof COACH_SFX)[number];
export const sfxName = (k: string): Sound => `a:coach_${k}` as Sound;
export const COACH_SOUNDS: Sound[] = COACH_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<CoachSfx, number>> = {
  tap: 0.4, coin: 0.24, cash: 0.4, horn: 0.5, horn_car: 0.3, brake: 0.3, skid: 0.32, bump: 0.45, rumble: 0.3, crash: 0.6, crash_big: 0.85, scrape: 0.35, rail: 0.5, hiss: 0.35, bell: 0.4,
  whoa: 0.55, yelp: 0.55, wee: 0.5, cheer: 0.5, grumble: 0.45, hop: 0.3, splash: 0.6, bonk: 0.55, yay: 0.45,
  pop: 0.24, bubble: 0.3, pie: 0.36, paint: 0.2, rocket: 0.36, zap: 0.34, snow: 0.3, laser: 0.22, hit: 0.3, splat: 0.36,
  boom: 0.7, boom_big: 1, raider: 0.34, rascal: 0.4, hook: 0.45, goo: 0.4, takedown: 0.62, firework: 0.6, drum: 0.85, plane: 0.6, whistle: 0.4,
  rocks: 0.7, warn: 0.45, gust: 0.45, storm: 0.8, moo: 0.45, baa: 0.45, stage_clear: 0.95, leg_clear: 0.8, tick: 0.4, region: 0.7,
};
const BIG = new Set<CoachSfx>(["boom_big", "stage_clear", "boss", "slam", "storm", "plane", "takedown", "drum", "crash_big", "region", "cheer"]);
export function sfx(k: CoachSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.3 : 0.1, duck: k === "stage_clear" || k === "leg_clear" || k === "boss" || k === "region" });
}
