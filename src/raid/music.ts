// Blockfire Raiders' music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each world
// in its own three styles, and every stage picks its own mix of them, its own key, tempo and seeded melody, so the
// soundtrack changes from stage to stage instead of looping one song. Boss raids run hotter and faster; the band
// steps up a gear during big waves, a boss fight, a champion or the rift, and remixes trade verses between their two
// worlds' bands.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind } from "@/roll/types";
import type { StagePlan } from "./stages";
import { WORLDS } from "./worlds";

const SECTIONS: [SectionKind, number][] = [["intro", 1], ["verse", 2], ["build", 2], ["chorus", 3], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["chorus", 3]];

function songFor(p: StagePlan): SongPlan {
  const a = WORLDS.find((w) => w.id === p.world)!.music, b = p.blend ? WORLDS.find((w) => w.id === p.blend)!.music : null;
  const mood = p.time === "night" ? "night" : p.time === "golden" || p.time === "dusk" ? "sunset" : p.world === "magma" || p.world === "nightfall" || p.world === "throne" ? "kranky" : "meadow";
  // three styles per world; each stage leads with a different one and borrows from the next (or the remix's other world)
  const lead = a.styles[p.n % 3], second = (b ?? a).styles[(p.n + 1) % 3], third = a.styles[(p.n + 2) % 3];
  const boss = p.boss ? 1 : 0;
  const zones: SongZone[] = SECTIONS.map(([section, intensity], i) => ({
    beat0: i * 32, beats: 32, mood, section,
    intensity: Math.min(3, intensity + (boss && i >= 3 ? 1 : 0)),
    style: i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  return { bpm: a.bpm + ((p.n * 7) % 13) - 6 + boss * 6, root: a.root + ((p.n * 5) % 9) - 4, seed: p.seed, zones, beats: zones.length * 32 };
}
const TITLE: SongPlan = {
  bpm: 118, root: 57, seed: 9101, beats: 128,
  zones: [0, 1, 2, 3].map((i) => ({ beat0: i * 32, beats: 32, mood: "sunset", section: i % 2 ? "chorus" : "verse", intensity: i % 2 ? 3 : 2, style: i % 2 ? "M02" : "M13" })),
};

export class RaidMusic {
  private band: RollMusic | null = null;
  private key = "";
  title() { this.play("title", TITLE); }
  stage(p: StagePlan) { this.play(`s${p.n}`, songFor(p)); }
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
