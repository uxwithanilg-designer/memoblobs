// Cubecake Merge's music, composed live (no music files): the site's band engine (src/roll/music.ts) plays each shop
// in its own three styles, and every stage gets a song of its own — its own mix of those styles, key, tempo and
// seeded melody — so the soundtrack changes from stage to stage and never loops one tune. Rush-hour stages run
// faster, boss stages hotter and in a darker style, the night hours slow and soften the band, remix stages (past
// stage 1000) trade verses with another shop's band, a low sugar jar turns on the fever layer, and the home screen
// plays a theme of the shop you're in.
import { RollMusic } from "@/roll/music";
import type { SongPlan, SongZone, SectionKind } from "@/roll/types";
import type { StagePlan } from "./stages";
import { SHOPS, type Shop } from "./worlds";

const SECTIONS: [SectionKind, number][] = [["intro", 1], ["verse", 1], ["build", 2], ["chorus", 2], ["verse", 2], ["break", 1], ["chorus", 3], ["drop", 3], ["verse", 2], ["build", 2], ["chorus", 3], ["drop", 3]];
const BOSS_STYLES = ["M13", "M10", "M14", "M08"];

function songFor(p: StagePlan, kind: "stage" | "rush" | "boss"): SongPlan {
  const a = p.shop.music, b = p.remix ? SHOPS[(p.n * 5 + 3) % SHOPS.length].music : null;
  const k = p.n * 7;
  const lead = a.styles[k % 3], second = (b ?? a).styles[(k + 1) % 3], third = a.styles[(k + 2) % 3];
  const hot = kind === "boss" ? 1 : 0, night = p.hour === 2 ? 1 : 0;
  const mood = kind === "boss" ? "boss" : night ? "night" : a.mood;
  const zones: SongZone[] = SECTIONS.map(([s, intensity], i) => ({
    beat0: i * 32, beats: 32, mood, section: s,
    intensity: Math.max(0, Math.min(3, intensity + (hot && i >= 1 ? 1 : 0) + (kind === "rush" && i >= 2 ? 1 : 0) - (night && i < 3 ? 1 : 0))),
    style: kind === "boss" ? (i % 2 ? BOSS_STYLES[(p.n / 5) % BOSS_STYLES.length | 0] : lead) : i % 4 === 1 ? second : i % 4 === 3 ? third : lead,
  }));
  const bpm = a.bpm + ((k * 7) % 13) - 6 + (kind === "rush" ? 14 : 0) + hot * 10 - night * 8;
  return { bpm, root: a.root + ((k * 5) % 9) - 4, seed: p.seed + (kind === "boss" ? 999 : 0), zones, beats: zones.length * 32 };
}
function titleFor(s: Shop, n: number): SongPlan {
  const st = s.music.styles;
  return {
    bpm: s.music.bpm - 6, root: s.music.root, seed: 9100 + n * 13, beats: 160,
    zones: [0, 1, 2, 3, 4].map((i) => ({ beat0: i * 32, beats: 32, mood: s.music.mood, section: (["intro", "verse", "chorus", "verse", "chorus"] as SectionKind[])[i], intensity: [1, 1, 2, 2, 3][i], style: st[i % 3] })),
  };
}

export class CubeMusic {
  private band: RollMusic | null = null;
  private key = "";
  title(s: Shop, n: number) { this.play(`t:${s.id}:${n}`, titleFor(s, n)); }
  stage(p: StagePlan, kind: "stage" | "rush" | "boss") { this.play(`s${p.n}:${kind}`, songFor(p, kind)); }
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
