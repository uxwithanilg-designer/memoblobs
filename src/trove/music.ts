// Treasure Smash's music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each world
// in its own three styles, and every stage picks its own mix of them, its own key, tempo and seeded melody, so the
// soundtrack changes from stage to stage instead of looping one song. The band steps up a gear when the Vault Warden
// wakes or the last treasures are close, and remixes trade verses between their two worlds' bands.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind } from "@/roll/types";
import type { StagePlan } from "./stages";
import { WORLDS } from "./worlds";

const SECTIONS: [SectionKind, number][] = [["intro", 1], ["verse", 1], ["build", 2], ["chorus", 2], ["verse", 1], ["break", 1], ["chorus", 3], ["drop", 2], ["verse", 2], ["chorus", 3]];

function songFor(p: StagePlan): SongPlan {
  const a = WORLDS.find((w) => w.id === p.world)!.music, b = p.blend ? WORLDS.find((w) => w.id === p.blend)!.music : null;
  const mood = p.time === "night" ? "night" : p.time === "golden" || p.time === "dusk" ? "sunset" : p.world === "volcano" || p.world === "haunt" ? "kranky" : "meadow";
  // three styles per world; each stage leads with a different one and borrows from the next
  const lead = a.styles[p.n % 3], second = (b ?? a).styles[(p.n + 1) % 3], third = a.styles[(p.n + 2) % 3];
  const zones: SongZone[] = SECTIONS.map(([section, intensity], i) => ({
    beat0: i * 32, beats: 32, mood, section,
    intensity: Math.min(3, intensity + (p.warden && i >= 6 ? 1 : 0)),
    style: i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  return { bpm: a.bpm + ((p.n * 7) % 13) - 6 + (p.warden ? 4 : 0), root: a.root + ((p.n * 5) % 9) - 4, seed: p.seed, zones, beats: zones.length * 32 };
}
const TITLE: SongPlan = {
  bpm: 104, root: 58, seed: 7771, beats: 128,
  zones: [0, 1, 2, 3].map((i) => ({ beat0: i * 32, beats: 32, mood: "sunset", section: i % 2 ? "chorus" : "verse", intensity: i % 2 ? 2 : 1, style: i % 2 ? "M15" : "M13" })),
};

export class TroveMusic {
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
