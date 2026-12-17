// Ribbon Rush's sounds (sfx_ribbon_*.mp3, synthesised by scripts/gen_ribbon_audio.py): the start lights and the GO
// horn, checkpoint chimes, the finish, medals and new records; boost pads, nitro, jumps and landings, wall scrapes,
// tyre squeals, crashes, falls and the respawn warp; every pickup; every roof gun (pulse blaster, twin repeater,
// scatter cannon, rail lance, seeker darts, arc zapper, frost ray, plasma cannon) with hits and blasts; drones,
// turrets, mines, laser gates and pop-up blocks; every bomb (spike mine, oil slick, EMP, cluster, shock ring, the air
// strike's jets and whistles); the four bosses; the heat, stage and world fanfares, the crowd and the menu sounds.
// The engine, the wind and the tyre roar are made live in the game. Each sound is placed left or right and near or far
// by where it happens around the camera.
import { audio, type Sound } from "@/lib/audio";

export const RIBBON_SFX = [
  "tap", "open", "buy", "equip", "upgrade", "start", "whoosh",
  "light", "go", "checkpoint", "split_good", "finish", "medal_gold", "medal_silver", "medal_bronze", "record", "pass",
  "boost", "nitro", "jump", "land", "land_big", "scrape", "bump", "skid", "crash", "fall", "respawn", "loop",
  "coin", "heart", "power", "shield", "magnet", "slowmo", "ghost", "double", "overdrive", "repair", "ammo", "crate",
  "blaster", "twin", "scatter", "rail", "homing", "arc", "frost", "plasma", "hit", "hit_metal", "boom", "boom_big", "shield_hit",
  "drone", "zap_enemy", "turret", "mine", "laser_gate", "block", "missile", "alarm",
  "spike", "oil", "emp", "cluster", "shock", "jet", "whistle",
  "boss", "boss_hit", "boss_down", "stomp", "cannon", "rotor", "laser_big",
  "heat_start", "heat_clear", "stage_clear", "world", "eliminated", "out", "warn", "tick", "combo", "stunt", "crowd",
] as const;
export type RibbonSfx = (typeof RIBBON_SFX)[number];
export const sfxName = (k: string): Sound => `a:ribbon_${k}` as Sound;
export const RIBBON_SOUNDS: Sound[] = RIBBON_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "equip", "upgrade", "start", "coin", "whoosh"] as const).map(sfxName);

const GAIN: Partial<Record<RibbonSfx, number>> = {
  tap: 0.4, coin: 0.22, light: 0.5, go: 0.7, checkpoint: 0.5, split_good: 0.45, finish: 0.8, pass: 0.4,
  boost: 0.5, nitro: 0.55, jump: 0.45, land: 0.5, land_big: 0.7, scrape: 0.32, bump: 0.42, skid: 0.3, crash: 0.6, fall: 0.5, respawn: 0.5, loop: 0.4,
  blaster: 0.2, twin: 0.16, scatter: 0.3, rail: 0.36, homing: 0.3, arc: 0.32, frost: 0.26, plasma: 0.4, hit: 0.26, hit_metal: 0.3, boom: 0.7, boom_big: 1, shield_hit: 0.4,
  drone: 0.3, zap_enemy: 0.3, turret: 0.34, mine: 0.4, laser_gate: 0.32, block: 0.45, missile: 0.45, alarm: 0.4,
  spike: 0.45, oil: 0.5, emp: 0.7, cluster: 0.6, shock: 0.8, jet: 0.65, whistle: 0.4,
  boss: 0.9, boss_hit: 0.4, boss_down: 1, stomp: 0.85, cannon: 0.8, rotor: 0.5, laser_big: 0.6,
  heat_start: 0.8, heat_clear: 0.85, stage_clear: 0.95, world: 0.75, eliminated: 0.6, out: 0.6, warn: 0.45, tick: 0.4, combo: 0.45, stunt: 0.6, crowd: 0.55,
};
const BIG = new Set<RibbonSfx>(["boom_big", "stage_clear", "boss", "boss_down", "stomp", "cannon", "jet", "heat_clear", "world", "crowd", "finish", "go", "land_big", "shock"]);
export function sfx(k: RibbonSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.3 : 0.1, duck: k === "stage_clear" || k === "heat_clear" || k === "boss" || k === "world" || k === "boss_down" });
}
