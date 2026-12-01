// Neon Ace Hold'em sounds and music (scripts/gen_holdem_audio.py), played only through @/lib/audio. The table music
// rotates: every few hands it moves on to the next track of a shuffled set (starting with the casino's own), and the
// heads-up finish of a tournament gets the tense track, so a long tournament never sounds like one loop.
import { audio, type MusicName, type Sound } from "@/lib/audio";

export const HOLDEM_SFX = [
  "shuffle", "deal", "flip", "fold", "check", "chip", "bet", "allin", "collect", "win", "bigwin", "lose", "turn", "blinds", "bust",
  "champion", "out", "click", "coin", "deny", "hint", "select", "slide",
] as const;
export type HoldemSfx = (typeof HOLDEM_SFX)[number];
export const sfxName = (k: HoldemSfx) => `a:holdem_${k}` as Sound;
export const TABLE_TRACKS = ["exotica", "chacha", "mambo", "synth", "bigband", "spy", "disco"] as const;
export const TENSION = "tension";
export const LOBBY: MusicName = "a:holdem_lobby_calm";
export const trackName = (k: string) => `a:holdem_${k}_action` as MusicName;
/** the sounds the lobby needs at once (the rest come with the first table) */
export const UI_SOUNDS: HoldemSfx[] = ["click", "coin", "deny", "select"];

const DUCK = new Set<HoldemSfx>(["bigwin", "champion", "allin", "bust"]);
export function play(k: HoldemSfx, o: { gain?: number; pan?: number; rate?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: o.gain ?? 0.6, pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: 0.06, duck: DUCK.has(k) });
}

/** a rotating playlist of the table tracks */
export class Playlist {
  private order: string[] = [];
  private i = -1;
  private started = 0;
  private tense = false;
  constructor(first: string) {
    const all = TABLE_TRACKS as readonly string[];
    const head = all.includes(first) ? first : all[0];
    const rest = all.filter((t) => t !== head);
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
    this.order = [head, ...rest];
  }
  private start(name: string) {
    this.started = performance.now();
    void audio.playMusic(trackName(name), 1.4);
  }
  /** move on to the next track */
  next() {
    if (this.tense) return;
    this.i = (this.i + 1) % this.order.length;
    this.start(this.order[this.i]);
    audio.prepareMusic(trackName(this.order[(this.i + 1) % this.order.length]));
  }
  /** the final duel: the tense track (once) */
  final() { if (this.tense) return; this.tense = true; this.start(TENSION); }
  /** call now and then: a long stretch moves on after ~3 minutes */
  tick() { if (this.i >= 0 && !this.tense && performance.now() - this.started > 185000) this.next(); }
}
