// Sugarfall — sound (sfx_sugar_*.mp3 from scripts/gen_sugar_audio.py): taps and swaps, a nope when a swap doesn't
// match, candy pops that climb in pitch with every cascade, a rising stinger for each combo word, the four specials
// being made and going off (rockets, bombs, pixies, prisms) and their combos, every obstacle (jelly, frosting, toffee
// crates, chocolate, licorice locks), the cherries arriving, the round and stage stingers, the sugar-rush finale,
// every boss's entrance, roar, spell, strike and fall, the rival's moves, Pip's cheers and worries, and each land's
// ambience. Sounds on the board are panned to their column, so a rocket on the left is heard on the left.
import { audio, type Sound } from "@/lib/audio";

export const SUGAR_SFX = [
  "tap", "open", "close", "buy", "coin",
  "select", "swap", "nope", "land", "pop", "pop2", "sweet1", "sweet2", "sweet3", "sweet4", "sweet5", "shuffle", "hint",
  "makeRocket", "makeBomb", "makePixie", "makePrism", "rocket", "bomb", "pixie", "pixieHit", "prism", "cross", "megabomb", "wipe", "convert",
  "jelly", "frost", "frostBreak", "crate", "crateBreak", "choco", "chocoSpread", "lockBreak", "treatDrop", "treatLand",
  "goalTick", "goalDone", "movesLow", "outOfMoves", "roundClear", "stageClear", "stageStart", "nextStage", "roundStart", "rushRocket", "star",
  "bossIntro", "bossRoar", "bossHit", "bossHurt", "bossCast", "bossAttack", "bossDown",
  "rivalMove", "rivalTaunt", "duelWin", "duelLose",
  "cheer", "worry", "friendCheer",
] as const;
export type SugarSfx = (typeof SUGAR_SFX)[number];
export const AMBIENT = ["birds", "breeze", "chimes", "wind", "rattle", "hawk", "snowWind", "bells", "frogs", "crickets", "bubbleGlug", "cityHum", "rain", "fizz", "whale", "waves", "owl", "bats", "bell", "lava", "rumble", "fire", "drip", "cave", "crystal", "stream", "cosmic"] as const;

export const sfxName = (k: string): Sound => `a:sugar_${k}` as Sound;
export const SUGAR_SOUNDS: Sound[] = [...SUGAR_SFX, ...AMBIENT].map(sfxName);
export const FIRST_SOUNDS: Sound[] = (["tap", "open", "select", "swap", "nope", "land", "pop", "pop2", "sweet1", "sweet2", "makeRocket", "rocket", "bomb", "goalTick", "roundStart", "stageStart", "jelly", "frost"] as SugarSfx[]).map(sfxName);

const GAIN: Partial<Record<string, number>> = {
  tap: 0.4, open: 0.4, close: 0.35, select: 0.3, swap: 0.4, nope: 0.45, land: 0.16, pop: 0.42, pop2: 0.42, goalTick: 0.3, hint: 0.3,
  rocket: 0.6, bomb: 0.75, pixie: 0.5, prism: 0.7, cross: 0.75, megabomb: 0.9, wipe: 0.9, jelly: 0.35, frost: 0.45, crate: 0.45, choco: 0.45,
  stageStart: 0.9, stageClear: 0.95, roundClear: 0.8, bossIntro: 1, bossRoar: 0.85, coin: 0.3, rushRocket: 0.4, cheer: 0.5, worry: 0.45,
};
const BIG = new Set(["bomb", "megabomb", "wipe", "prism", "cross", "stageClear", "stageStart", "nextStage", "bossIntro", "bossRoar", "bossDown", "roundClear", "goalDone", "duelWin", "convert"]);
const DUCK = new Set(["stageClear", "bossIntro", "bossDown", "outOfMoves", "duelWin", "duelLose"]);

export function sfx(k: string, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.6) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: BIG.has(k) ? 0.3 : 0.1, duck: DUCK.has(k) });
}

/** the land's own sounds, now and then from a random side */
export class Ambience {
  private next = 2; private t = 0; private list: string[] = [];
  set(a: string[]) { this.list = a; this.next = 1.5 + Math.random() * 2; this.t = 0; }
  update(dt: number) {
    if (!this.list.length) return;
    this.t += dt;
    if (this.t < this.next) return;
    this.t = 0; this.next = 5 + Math.random() * 7;
    const k = this.list[Math.floor(Math.random() * this.list.length)];
    audio.play(sfxName(k), { gain: 0.16 + Math.random() * 0.1, pan: (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.6), rate: 0.92 + Math.random() * 0.16, reverb: 0.35, duck: false });
  }
}
