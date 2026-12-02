// Moonblade Ninja — sound (sfx_moon_*.mp3 from scripts/gen_moon_audio.py): the ninja's feet, jumps, wall slides,
// dashes and every cut of the blade, hits, clangs off shields and parried shots, shuriken, coins, scrolls and the gate;
// each special move; every foe's voice and weapon; the bosses' roars, slams, beams and summons; traps; the stage's
// stings (a taiko-and-shakuhachi start, the cleared fanfare); and each land's ambience. Sounds out in the level are
// panned to their side of the screen and fade with distance, so a fight off to the left is heard on the left.
import { audio, type Sound } from "@/lib/audio";

export const MOON_SFX = [
  "tap", "open", "buy", "upgrade", "equip",
  "step", "jump", "djump", "land", "wallslide", "walljump", "dash", "slash1", "slash2", "slash3", "airslash", "dstab", "hit", "hitHeavy", "kill", "clank", "parry",
  "throw", "starHit", "hurt", "down", "respawn", "heal", "coin", "orb", "scroll", "mooncoin", "heart", "starsPick", "cage", "thanks", "lanternLit", "checkpoint",
  "gateOpen", "gateSealed", "stageStart", "stageClear", "nextStage", "missionDone", "spring", "hook", "swing", "crumble", "splash", "fall",
  "crescent", "whirl", "quake", "inferno", "frost", "clone", "skillReady",
  "alert", "growl", "thrust", "foeSlash", "dashFoe", "bark", "bite", "slam", "bow", "arrowHit", "cock", "gun", "throwFoe", "fuse", "boom", "caw", "fireball", "spiderDrop", "foeHurt", "foeDie", "alarm", "takedown",
  "bossIntro", "roar", "bossDash", "bossLeap", "bossSlash", "bossFan", "bossCall", "spikeUp", "charge", "beam", "vanish", "gust", "bubble", "splashUp", "bossDown", "bossPhase",
  "saw", "flame", "pendulum", "barrier",
] as const;
export type MoonSfx = (typeof MOON_SFX)[number];
export const AMBIENT = ["crickets", "bambooWind", "owl", "birds", "templeBell", "wind", "fire", "bell", "waterfall", "frogs", "snowWind", "rain", "cityHum", "thunder", "drip", "cave", "waves", "chimes", "spirit"] as const;

export const sfxName = (k: string): Sound => `a:moon_${k}` as Sound;
export const MOON_SOUNDS: Sound[] = [...MOON_SFX, ...AMBIENT].map(sfxName);
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "step", "jump", "djump", "land", "slash1", "slash2", "slash3", "hit", "kill", "throw", "coin", "dash", "stageStart", "checkpoint", "foeDie"] as MoonSfx[]).map(sfxName);

const GAIN: Partial<Record<string, number>> = {
  step: 0.16, land: 0.3, jump: 0.32, djump: 0.36, wallslide: 0.22, coin: 0.32, orb: 0.3, slash1: 0.5, slash2: 0.5, slash3: 0.6, airslash: 0.5, hit: 0.5, kill: 0.55, throw: 0.4, starHit: 0.4,
  foeSlash: 0.42, thrust: 0.42, bow: 0.4, gun: 0.6, boom: 0.85, slam: 0.8, bossIntro: 1, stageStart: 0.9, stageClear: 0.95, gateOpen: 0.9, roar: 0.85, beam: 0.7, saw: 0.3, flame: 0.4, pendulum: 0.3,
  tap: 0.4, open: 0.42, alert: 0.4, caw: 0.4, growl: 0.4, foeDie: 0.45, clank: 0.5, parry: 0.55,
};
const BIG = new Set(["boom", "slam", "bossIntro", "stageStart", "stageClear", "gateOpen", "roar", "bossDown", "bossPhase", "crescent", "quake", "nextStage", "missionDone", "templeBell", "bell", "alarm"]);
const DUCK = new Set(["stageClear", "bossIntro", "bossDown", "gateOpen", "down", "missionDone"]);

export function sfx(k: string, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.34 : 0.12, duck: DUCK.has(k) });
}
/** where the camera is (set every frame), for sounds placed in the level */
export const ear = { x: 0, y: 0, w: 480 };
export function sfxAt(k: string, x: number, y: number, o: { gain?: number; rate?: number } = {}) {
  const dx = x - ear.x, dy = y - ear.y, d = Math.hypot(dx, dy * 1.3), far = ear.w * 0.9;
  if (d > far * 1.8) return;
  const fall = 1 / (1 + (d / (far * 0.45)) ** 2);
  sfx(k, { pan: Math.max(-0.9, Math.min(0.9, dx / (ear.w * 0.55))), gain: (o.gain ?? 1) * fall, rate: o.rate ?? 0.94 + Math.random() * 0.12 });
}

/** the land's own sounds, now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: string[]) { this.list = a; this.next = 1.5 + Math.random() * 2; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 4 + Math.random() * 6;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    audio.play(sfxName(k), { gain: 0.2 + Math.random() * 0.12, pan: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.6), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
