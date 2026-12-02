// Finley's Reef Rescue's music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each
// sea in its own three styles, and every room of every stage gets its own song — its own mix of styles, key, tempo and
// seeded melody — so the music changes as Finley swims on and never loops one tune. Boss tanks run hotter and the
// menu plays the theme of the sea you're in.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind as SongSection } from "@/roll/types";
import type { StagePlan } from "./stages";
import { SEAS, type Sea } from "./worlds";

const SECTIONS: [SongSection, number][] = [["intro", 1], ["verse", 2], ["build", 2], ["chorus", 3], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["build", 2], ["chorus", 3], ["drop", 3]];
function songFor(p: StagePlan, room: number, boss: boolean): SongPlan {
  const a = p.sea.music, b = p.remix ? SEAS[(p.n * 5) % SEAS.length].music : null;
  const k = p.n * 7 + room * 5;
  const lead = a.styles[k % 3], second = (b ?? a).styles[(k + 1) % 3], third = a.styles[(k + 2) % 3];
  const zones: SongZone[] = SECTIONS.map(([s, intensity], i) => ({ beat0: i * 32, beats: 32, mood: a.mood, section: s, intensity: Math.min(3, intensity + (boss && i ? 1 : 0)), style: boss ? (i % 2 ? "M13" : lead) : i % 4 === 1 ? second : i % 4 === 3 ? third : lead }));
  return { bpm: a.bpm + ((k * 7) % 11) - 5 + (boss ? 12 : 0), root: a.root + ((k * 5) % 9) - 4, seed: p.seed + room * 131 + (boss ? 999 : 0), zones, beats: zones.length * 32 };
}
function titleFor(s: Sea, n: number): SongPlan {
  return { bpm: s.music.bpm - 8, root: s.music.root, seed: 6100 + n * 13, beats: 160, zones: [0, 1, 2, 3, 4].map((i) => ({ beat0: i * 32, beats: 32, mood: s.music.mood, section: (["intro", "verse", "chorus", "verse", "chorus"] as SongSection[])[i], intensity: [1, 2, 2, 2, 3][i], style: s.music.styles[i % 3] })) };
}
export class ReefMusic {
  private band: RollMusic | null = null; private key = "";
  title(s: Sea, n: number) { this.play(`t:${s.id}:${n}`, titleFor(s, n)); }
  room(p: StagePlan, i: number, boss: boolean) { this.play(`r${p.n}:${boss ? "b" : i}`, songFor(p, i, boss)); }
  private play(key: string, plan: SongPlan) {
    if (key === this.key && this.band?.playing) return;
    this.band?.dispose(); this.key = key;
    this.band = new RollMusic(plan); this.band.loop = true; this.band.start(0, 0.15);
  }
  fever(on: boolean) { this.band?.fever(on); }
  pause() { this.band?.stop(0.2); }
  resume() { if (this.band && !this.band.playing) this.band.start(0, 0.1); }
  dispose() { this.band?.dispose(); this.band = null; this.key = ""; }
}
