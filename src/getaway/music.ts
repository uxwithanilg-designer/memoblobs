// Getaway Gunner's music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each
// world in its own three styles, and every run picks its own mix of them, its own key, tempo and seeded melody, so the
// soundtrack changes from run to run and section to section instead of looping one song. Boss runs run hotter and
// faster; the band steps up a gear for a boss, a lieutenant or a big pile-up, and remix runs trade verses between their
// two worlds' bands.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind as SongSection } from "@/roll/types";
import type { StagePlan } from "./stages";
import { worldOf } from "./worlds";

const SECTIONS: [SongSection, number][] = [["intro", 1], ["verse", 2], ["build", 2], ["chorus", 3], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["chorus", 3]];

function songFor(p: StagePlan, section: number): SongPlan {
  const s = p.sections[Math.min(section, p.sections.length - 1)];
  const w = worldOf(s.world), a = w.music, b = p.blend ? worldOf(p.blend).music : null;
  const mood = s.time === "night" ? "night" : s.time === "golden" || s.time === "dusk" ? "sunset" : ["volcano", "ghost", "toxic", "scrap"].includes(s.world) ? "kranky" : "meadow";
  const k = p.n + section * 3;
  const lead = a.styles[k % 3], second = (b ?? a).styles[(k + 1) % 3], third = a.styles[(k + 2) % 3];
  const boss = s.kind === "boss" ? 1 : 0;
  const zones: SongZone[] = SECTIONS.map(([sec, intensity], i) => ({
    beat0: i * 32, beats: 32, mood, section: sec,
    intensity: Math.min(3, intensity + (boss && i >= 2 ? 1 : 0)),
    style: i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  return { bpm: a.bpm + ((k * 7) % 13) - 6 + boss * 8, root: a.root + ((k * 5) % 9) - 4, seed: p.seed + section * 101, zones, beats: zones.length * 32 };
}
const TITLE: SongPlan = {
  bpm: 126, root: 57, seed: 4402, beats: 128,
  zones: [0, 1, 2, 3].map((i) => ({ beat0: i * 32, beats: 32, mood: "sunset", section: i % 2 ? "chorus" : "verse", intensity: i % 2 ? 3 : 2, style: i % 2 ? "M04" : "M02" })),
};

export class GgMusic {
  private band: RollMusic | null = null;
  private key = "";
  title() { this.play("title", TITLE); }
  /** a new song every couple of sections */
  section(p: StagePlan, i: number) { this.play(`s${p.n}:${Math.floor(i / 2)}${p.sections[i]?.kind === "boss" ? "b" : ""}`, songFor(p, i)); }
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
