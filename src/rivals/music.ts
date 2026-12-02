// Blockshot Rivals' music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each arena
// in its own three styles, and every round of every match night picks its own mix of them, its own key, tempo and seeded
// melody, so the soundtrack never loops one song: it changes from round to round and night to night. Champion rounds
// and match points run hotter and faster; objective rounds lean on the arena's driving style; remix nights trade verses
// between two arenas' bands; and the menu plays the theme of the arena you're on.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind as SongSection } from "@/roll/types";
import type { StagePlan } from "./stages";
import { ARENAS, arenaOf, type Arena } from "./arenas";

const SECTIONS: [SongSection, number][] = [["intro", 1], ["verse", 2], ["build", 2], ["chorus", 3], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["build", 2], ["chorus", 3], ["drop", 3]];

function moodOf(p: StagePlan) {
  return p.time === "night" ? "night" : p.time === "golden" || p.time === "dusk" ? "sunset" : ["forge", "hollow", "mines", "colosseum", "downtown"].includes(p.arena) ? "kranky" : "meadow";
}
function songFor(p: StagePlan, round: number): SongPlan {
  const rd = p.rounds[Math.min(round, p.rounds.length - 1)];
  const a = arenaOf(p.arena).music, b = p.remix ? ARENAS[(p.n * 3) % ARENAS.length].music : null;
  const k = p.n * 3 + round * 5;
  const lead = a.styles[k % 3], second = (b ?? a).styles[(k + 1) % 3], third = a.styles[(k + 2) % 3];
  const champ = rd.kind === "champion" ? 1 : 0, hot = rd.kind === "bomb" || rd.kind === "elim" || rd.kind === "ctf" ? 1 : 0;
  const mood = moodOf(p);
  const zones: SongZone[] = SECTIONS.map(([sec, intensity], i) => ({
    beat0: i * 32, beats: 32, mood, section: sec,
    intensity: Math.min(3, intensity + (champ && i >= 1 ? 1 : 0) + (hot && i >= 3 ? 1 : 0)),
    style: i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  return { bpm: a.bpm + ((k * 7) % 15) - 7 + champ * 10 + hot * 4, root: a.root + ((k * 5) % 9) - 4, seed: p.seed + round * 101, zones, beats: zones.length * 32 };
}
function titleFor(w: Arena, n: number): SongPlan {
  const s = w.music.styles;
  return {
    bpm: w.music.bpm - 6, root: w.music.root, seed: 7300 + n * 17, beats: 160,
    zones: [0, 1, 2, 3, 4].map((i) => ({ beat0: i * 32, beats: 32, mood: w.time === "night" ? "night" : "sunset", section: (["intro", "verse", "chorus", "verse", "chorus"] as SongSection[])[i], intensity: [1, 2, 3, 2, 3][i], style: s[i % 3] })),
  };
}

export class RivalsMusic {
  private band: RollMusic | null = null;
  private key = "";
  title(w: Arena, n: number) { this.play(`t:${w.id}:${n}`, titleFor(w, n)); }
  /** a new song for every round */
  round(p: StagePlan, i: number) { this.play(`s${p.n}:${i}`, songFor(p, i)); }
  private play(key: string, plan: SongPlan) {
    if (key === this.key && this.band?.playing) return;
    this.band?.dispose();
    this.key = key;
    this.band = new RollMusic(plan);
    this.band.loop = true;
    this.band.start(0, 0.15);
  }
  fever(on: boolean) { this.band?.fever(on); }
  stop() { this.band?.stop(0.4); this.key = ""; }
  pause() { this.band?.stop(0.2); }
  resume() { if (this.band && !this.band.playing) this.band.start(0, 0.1); }
  dispose() { this.band?.dispose(); this.band = null; this.key = ""; }
}
