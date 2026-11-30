// Gin Rummy Lounge sounds and music (scripts/gen_gin_audio.py), played only through @/lib/audio. The table music
// rotates: every new hand moves on to the next track of a shuffled set (starting with the lounge's own), and a long
// hand moves on too, so the room never sounds like one loop.
import { audio, type MusicName, type Sound } from "@/lib/audio";

export const GIN_SFX = ["shuffle", "deal", "flip", "pick", "slide", "drop", "snap", "knock", "gin", "biggin", "undercut", "win", "lose", "match", "matchlose", "click", "coin", "deny", "hint", "select", "turn", "dead", "layoff"] as const;
export type GinSfx = (typeof GIN_SFX)[number];
export const sfxName = (k: GinSfx) => `a:gin_${k}` as Sound;
export const TABLE_TRACKS = ["smoky", "bossa", "ballad", "waltz", "shuffle", "velvet", "rain"] as const;
export const LOBBY: MusicName = "a:gin_lobby_calm";
export const trackName = (k: string) => `a:gin_${k}_action` as MusicName;
/** the sounds the lobby needs at once (the rest come with the first table) */
export const UI_SOUNDS: GinSfx[] = ["click", "coin", "deny", "select"];

export function play(k: GinSfx, o: { gain?: number; pan?: number; rate?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: o.gain ?? 0.6, pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: 0.08, duck: k === "gin" || k === "biggin" || k === "match" || k === "undercut" });
}

/** a rotating playlist of the table tracks */
export class Playlist {
  private order: string[] = [];
  private i = -1;
  private started = 0;
  constructor(first: string) { this.reset(first); }
  reset(first: string) {
    const rest = TABLE_TRACKS.filter((t) => t !== first);
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
    this.order = [first, ...rest];
    this.i = -1;
  }
  /** move on to the next track (call at each new hand) */
  next() {
    this.i = (this.i + 1) % this.order.length;
    this.started = performance.now();
    const now = trackName(this.order[this.i]);
    void audio.playMusic(now, 1.2);
    audio.prepareMusic(trackName(this.order[(this.i + 1) % this.order.length]));
  }
  /** call now and then: a long hand moves on after ~3 minutes */
  tick() { if (this.i >= 0 && performance.now() - this.started > 185000) this.next(); }
  get current() { return this.order[Math.max(0, this.i)]; }
}
