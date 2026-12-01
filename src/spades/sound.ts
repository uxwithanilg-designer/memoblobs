// Spades Night sounds and music (scripts/gen_spades_audio.py), played only through @/lib/audio. The table music
// rotates: every new hand moves on to the next track of a shuffled set (starting with the club's own), and a long
// hand moves on too, so the room never sounds like one loop.
import { audio, type MusicName, type Sound } from "@/lib/audio";

export const SPADES_SFX = [
  "shuffle", "deal", "pick", "play", "trump", "broken", "collect", "bid", "nil", "nilmade", "nilfail", "made", "set", "bagpen",
  "win", "lose", "match", "matchlose", "click", "coin", "deny", "hint", "select", "turn", "swap",
] as const;
export type SpadesSfx = (typeof SPADES_SFX)[number];
export const sfxName = (k: SpadesSfx) => `a:spades_${k}` as Sound;
export const TABLE_TRACKS = ["soul", "porch", "groove", "motown", "highlife", "organ", "acid"] as const;
export const LOBBY: MusicName = "a:spades_lobby_calm";
export const trackName = (k: string) => `a:spades_${k}_action` as MusicName;
/** the sounds the lobby needs at once (the rest come with the first table) */
export const UI_SOUNDS: SpadesSfx[] = ["click", "coin", "deny", "select"];

const DUCK = new Set<SpadesSfx>(["match", "nilmade", "set", "bagpen", "broken"]);
export function play(k: SpadesSfx, o: { gain?: number; pan?: number; rate?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: o.gain ?? 0.6, pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: 0.07, duck: DUCK.has(k) });
}

/** a rotating playlist of the table tracks */
export class Playlist {
  private order: string[] = [];
  private i = -1;
  private started = 0;
  constructor(first: string) {
    const rest = TABLE_TRACKS.filter((t) => t !== first);
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
    this.order = [TABLE_TRACKS.includes(first as (typeof TABLE_TRACKS)[number]) ? first : TABLE_TRACKS[0], ...rest.filter((t) => t !== first)];
  }
  /** move on to the next track (call at each new hand) */
  next() {
    this.i = (this.i + 1) % this.order.length;
    this.started = performance.now();
    void audio.playMusic(trackName(this.order[this.i]), 1.2);
    audio.prepareMusic(trackName(this.order[(this.i + 1) % this.order.length]));
  }
  /** call now and then: a long hand moves on after ~3 minutes */
  tick() { if (this.i >= 0 && performance.now() - this.started > 185000) this.next(); }
}
