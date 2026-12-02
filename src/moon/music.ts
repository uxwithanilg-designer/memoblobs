// Moonblade Ninja's music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each land
// in its own three styles, and every section of every stage gets its own song — its own mix of those styles, key, tempo
// and seeded melody — so the soundtrack changes as you push on and never loops one tune. Boss arenas and escapes run
// hotter and faster, remix stages trade verses between two lands' bands, and the menu plays the theme of the land
// you're in.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind as SongSection } from "@/roll/types";
import type { StagePlan } from "./stages";
import { WORLDS, type World } from "./worlds";

const SECTIONS: [SongSection, number][] = [["intro", 1], ["verse", 2], ["build", 2], ["chorus", 3], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["build", 2], ["chorus", 3], ["drop", 3]];

function songFor(p: StagePlan, sec: number, boss: boolean): SongPlan {
  const a = p.world.music, b = p.remix ? WORLDS[(p.n * 5) % WORLDS.length].music : null;
  const k = p.n * 7 + sec * 5;
  const lead = a.styles[k % 3], second = (b ?? a).styles[(k + 1) % 3], third = a.styles[(k + 2) % 3];
  const hot = boss ? 1 : p.mission === "escape" || p.mission === "duel" ? 1 : 0;
  const zones: SongZone[] = SECTIONS.map(([s, intensity], i) => ({
    beat0: i * 32, beats: 32, mood: a.mood, section: s,
    intensity: Math.min(3, intensity + (hot && i >= 1 ? 1 : 0)),
    style: boss ? (i % 2 ? "M13" : lead) : i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  return { bpm: a.bpm + ((k * 7) % 13) - 6 + hot * 12, root: a.root + ((k * 5) % 9) - 4, seed: p.seed + sec * 131 + (boss ? 999 : 0), zones, beats: zones.length * 32 };
}
function titleFor(w: World, n: number): SongPlan {
  const s = w.music.styles;
  return {
    bpm: w.music.bpm - 8, root: w.music.root, seed: 5100 + n * 13, beats: 160,
    zones: [0, 1, 2, 3, 4].map((i) => ({ beat0: i * 32, beats: 32, mood: w.music.mood, section: (["intro", "verse", "chorus", "verse", "chorus"] as SongSection[])[i], intensity: [1, 2, 2, 2, 3][i], style: s[i % 3] })),
  };
}

export class MoonMusic {
  private band: RollMusic | null = null;
  private key = "";
  title(w: World, n: number) { this.play(`t:${w.id}:${n}`, titleFor(w, n)); }
  section(p: StagePlan, sec: number) { this.play(`s${p.n}:${sec}`, songFor(p, sec, false)); }
  boss(p: StagePlan) { this.play(`b${p.n}`, songFor(p, 99, true)); }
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
