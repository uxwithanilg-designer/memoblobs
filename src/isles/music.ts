// Throttle Isles' music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each world in
// its own three styles, and every stage — and every section inside it — picks its own mix of them, its own key, tempo
// and seeded melody, so the soundtrack never loops one song: it changes at every gate and with every stage. Boss
// sections run hotter and faster, collapse and fuel sections push the tempo, trick sections lean on the drops; remix
// stages trade verses between two worlds' bands; the band steps up a gear on nitro; and the menu plays the theme of
// the world you're up to.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind as SongSection } from "@/roll/types";
import type { StagePlan } from "./stages";
import { worldOf, type World } from "./worlds";

const SECTIONS: [SongSection, number][] = [["intro", 1], ["verse", 2], ["build", 2], ["chorus", 3], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["build", 2], ["chorus", 3], ["drop", 3]];
const MOODS = ["meadow", "sunflower", "mushroom", "sunset", "night"];

function moodOf(p: StagePlan, i: number) {
  if (p.time === "night") return "night";
  if (p.time === "golden" || p.time === "dusk") return i % 2 ? "sunset" : "sunflower";
  return MOODS[(p.n + i) % 3];
}
function songFor(p: StagePlan, sec: number): SongPlan {
  const s = p.sections[Math.min(sec, p.sections.length - 1)];
  const w = worldOf(p.world), a = w.music, b = p.remix ? worldOf(p.look).music : null;
  const k = p.n * 3 + sec * 5;
  const lead = a.styles[k % 3], second = (b ?? a).styles[(k + 1) % 3], third = a.styles[(k + 2) % 3];
  const boss = s.kind === "boss" ? 1 : 0, hot = s.kind === "collapse" || s.kind === "fuel" ? 1 : 0, air = s.kind === "tricks" ? 1 : 0;
  const mood = moodOf(p, sec);
  const zones: SongZone[] = SECTIONS.map(([part, intensity], i) => ({
    beat0: i * 32, beats: 32, mood, section: air && part === "verse" && i > 3 ? "drop" : part,
    intensity: Math.min(3, intensity + (boss && i >= 1 ? 1 : 0) + (hot && i >= 2 ? 1 : 0)),
    style: i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  return { bpm: a.bpm + ((k * 7) % 15) - 7 + boss * 12 + hot * 6 + Math.round(p.d * 8), root: a.root + ((k * 5) % 9) - 4, seed: p.seed + sec * 101, zones, beats: zones.length * 32 };
}
function titleFor(w: World, n: number): SongPlan {
  const s = w.music.styles;
  return {
    bpm: w.music.bpm - 6, root: w.music.root, seed: 9100 + n * 13, beats: 160,
    zones: [0, 1, 2, 3, 4].map((i) => ({ beat0: i * 32, beats: 32, mood: w.time === "night" ? "night" : "sunset", section: (["intro", "verse", "chorus", "verse", "chorus"] as SongSection[])[i], intensity: [1, 2, 3, 2, 3][i], style: s[i % 3] })),
  };
}

export class IslesMusic {
  private band: RollMusic | null = null;
  private key = "";
  title(w: World, n: number) { this.play(`t:${w.id}:${n}`, titleFor(w, n)); }
  /** a new song for every section */
  section(p: StagePlan, i: number) { this.play(`s${p.n}:${i}`, songFor(p, i)); }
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
