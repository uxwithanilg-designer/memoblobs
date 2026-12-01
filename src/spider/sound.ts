// Silkweb Spider Solitaire sounds and music (scripts/gen_spider_audio.py), played only through @/lib/audio. The table
// music rotates: every new deal moves on to the next track of a shuffled set (starting with the room's own), and a
// long game moves on too, so it never sounds like one loop.
import { audio, type MusicName, type Sound } from "@/lib/audio";

export const SPIDER_SFX = ["pick", "place", "flip", "deal", "run", "win", "undo", "hint", "deny", "click", "coin", "shuffle", "select", "stock"] as const;
export type SpiderSfx = (typeof SPIDER_SFX)[number];
export const sfxName = (k: SpiderSfx) => `a:spider_${k}` as Sound;
export const TABLE_TRACKS = ["nocturne", "harp", "strings", "guitar", "celesta", "cello", "drift"] as const;
export const LOBBY: MusicName = "a:spider_lobby_calm";
export const trackName = (k: string) => `a:spider_${k}_action` as MusicName;
export const UI_SOUNDS: SpiderSfx[] = ["click", "select", "coin", "deny"];

export function play(k: SpiderSfx, o: { gain?: number; pan?: number; rate?: number; delay?: number } = {}) {
  audio.play(sfxName(k), { gain: o.gain ?? 0.6, pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: 0.06, duck: k === "win" || k === "run" });
}

export class Playlist {
  private order: string[] = [];
  private i = -1;
  private started = 0;
  constructor(first: string) {
    const rest = TABLE_TRACKS.filter((t) => t !== first);
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
    this.order = [first, ...rest];
  }
  next() {
    this.i = (this.i + 1) % this.order.length;
    this.started = performance.now();
    void audio.playMusic(trackName(this.order[this.i]), 1.2);
    audio.prepareMusic(trackName(this.order[(this.i + 1) % this.order.length]));
  }
  tick() { if (this.i >= 0 && performance.now() - this.started > 190000) this.next(); }
}
