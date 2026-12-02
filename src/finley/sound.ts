// Finley's Reef Rescue — sound (sfx_fin_*.mp3 from scripts/gen_finley_audio.py): pins sliding out, water pouring and
// splashing, lava hissing into stone, ooze bubbling, sharks snapping, piranhas, an eel's zap, bombs, pearls and coins,
// pipe tiles clicking round and water rushing through them, the riddle items whooshing and every outcome (smash, pour,
// pop, snip, lullaby, toot, pinch, cannon boom, plug, zap, chomp, unlock, boing, ice crack, sizzle, glow), Finley's
// happy and scared voices, the room-cleared and stage-cleared fanfares, the boss's roars, menus, and each sea's
// ambience. Sounds in the tank are panned to their side of the screen.
import { audio, type Sound } from "@/lib/audio";

export const REEF_SFX = [
  "tap", "open", "buy", "equip",
  "pin", "pinStuck", "pour", "splash", "fill", "lavaPour", "hiss", "stone", "oozePour", "bubble", "fizz", "spoil",
  "burn", "poison", "boom", "fuse", "chomp", "snap", "bite", "strand", "piranha", "zap", "pearl", "coin", "gold",
  "rotate", "rotateBolt", "flow", "flowDone", "eelWake", "noMoves",
  "whoosh", "smash", "pop", "snip", "lullaby", "toot", "pinch", "cannon", "plug", "drain", "unlock", "boing", "crack", "sizzle", "glow", "feathers", "munch", "stuck",
  "happy", "cheer", "scared", "oops", "fail", "win", "roomClear", "stageClear", "nextStage", "stageStart", "swim", "hint",
  "bossIntro", "bossRoar", "bossHit", "bossDown",
] as const;
export type ReefSfx = (typeof REEF_SFX)[number];
export const AMBIENT = ["bubbles", "whale", "reef", "creak", "bell", "ice", "rumble", "hiss2", "deep", "chime", "frogs", "storm"] as const;
export const sfxName = (k: string): Sound => `a:fin_${k}` as Sound;
export const REEF_SOUNDS: Sound[] = [...REEF_SFX, ...AMBIENT].map(sfxName);
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "pin", "pour", "splash", "fill", "hiss", "stone", "chomp", "happy", "win", "roomClear", "swim", "stageStart", "whoosh", "rotate"] as ReefSfx[]).map(sfxName);
const GAIN: Partial<Record<string, number>> = { tap: 0.4, open: 0.42, pin: 0.6, pour: 0.5, splash: 0.55, fill: 0.45, bubble: 0.35, rotate: 0.5, flow: 0.5, swim: 0.35, coin: 0.4, pearl: 0.45, happy: 0.6, scared: 0.55, whoosh: 0.5, boom: 0.85, cannon: 0.85, stageClear: 0.95, roomClear: 0.8, bossIntro: 1, bossRoar: 0.9 };
const BIG = new Set(["boom", "cannon", "stageClear", "roomClear", "nextStage", "stageStart", "bossIntro", "bossRoar", "bossDown", "win", "fail"]);
const DUCK = new Set(["stageClear", "bossIntro", "bossDown", "fail"]);
export function sfx(k: string, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.32 : 0.16, duck: DUCK.has(k) });
}
/** a sound from a spot in the tank: x from -1 (left) to 1 (right) */
export const sfxX = (k: string, x: number, o: { gain?: number; rate?: number } = {}) => sfx(k, { pan: Math.max(-0.85, Math.min(0.85, x * 0.85)), gain: o.gain, rate: o.rate ?? 0.95 + Math.random() * 0.1 });

export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: string[]) { this.list = a; this.next = 1.5 + Math.random() * 2; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt; if (this.t < this.next) return;
    this.t = 0; this.next = 4 + Math.random() * 6;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    audio.play(sfxName(k === "hiss" ? "hiss2" : k), { gain: 0.2 + Math.random() * 0.12, pan: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.6), rate: 0.92 + Math.random() * 0.16, reverb: 0.4, duck: false });
  }
}
