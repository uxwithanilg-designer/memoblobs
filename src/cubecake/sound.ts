// Cubecake Merge — sound (sfx_cubecake_*.mp3 from scripts/gen_cubecake_audio.py): taps, picking a candy up and
// setting it down, the gumball machine's crank and the candy's drop, merges that climb in pitch with every tier, combo
// stingers, the fanfare for a brand-new tier and the royal feast, every obstacle (ribbons, gift boxes, ice, sour
// blobs), stars and coins, the doorbell, happy and grumpy customers, the stage stingers, the low-sugar warning, the
// gremlins' entrance, laugh, throws, hits and fall, and each shop's ambience. Sounds on the tray are panned to where
// they happen, so a merge on the left is heard on the left; the shop's own sounds come from a random side.
import { audio, type Sound } from "@/lib/audio";

export const CUBE_SFX = [
  "tap", "open", "close", "buy", "coin", "nope", "pick", "place", "crank", "drop",
  "merge", "combo1", "combo2", "combo3", "combo4", "newTier", "royal", "whisk", "spoon",
  "ribbon", "unwrap", "ice", "thaw", "splat", "sourPop", "sourThrow", "star", "starIn",
  "serve", "pay", "cheer", "huff", "doorbell",
  "stageStart", "nextStage", "stageClear", "fail", "sugarLow", "goal",
  "bossIntro", "bossLaugh", "bossHit", "bossDown",
] as const;
export type CubeSfx = (typeof CUBE_SFX)[number];
export const AMBIENT = ["chatter", "birds", "waves", "gulls", "steam", "machines", "bubble", "rain", "city", "fire", "bells", "wind", "chimes", "beeps", "creak", "stream", "cosmic"] as const;

export const sfxName = (k: string): Sound => `a:cubecake_${k}` as Sound;
export const CUBE_SOUNDS: Sound[] = [...CUBE_SFX, ...AMBIENT].map(sfxName);
export const FIRST_SOUNDS: Sound[] = (["tap", "pick", "place", "crank", "drop", "merge", "nope", "serve", "pay", "doorbell", "stageStart", "ribbon", "unwrap", "coin"] as CubeSfx[]).map(sfxName);

const GAIN: Partial<Record<string, number>> = {
  tap: 0.4, open: 0.4, close: 0.35, pick: 0.35, place: 0.35, nope: 0.4, crank: 0.4, drop: 0.45, merge: 0.55, coin: 0.28, starIn: 0.35,
  ribbon: 0.45, unwrap: 0.6, ice: 0.45, thaw: 0.55, splat: 0.45, serve: 0.45, pay: 0.4, cheer: 0.45, huff: 0.45, doorbell: 0.35,
  stageStart: 0.85, nextStage: 0.85, stageClear: 0.95, bossIntro: 1, bossLaugh: 0.8, royal: 0.95, newTier: 0.8,
};
const BIG = new Set(["royal", "newTier", "stageClear", "stageStart", "nextStage", "bossIntro", "bossDown", "unwrap", "combo3", "combo4"]);
const DUCK = new Set(["stageClear", "bossIntro", "bossDown", "royal", "fail"]);

export function sfx(k: string, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.3 : 0.1, duck: DUCK.has(k) });
}

/** the shop's own sounds, now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: string[]) { this.list = a.filter((x) => x !== "doorbell"); this.next = 1.5 + Math.random() * 2; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 5 + Math.random() * 7;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    audio.play(sfxName(k), { gain: 0.15 + Math.random() * 0.1, pan: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.6), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
