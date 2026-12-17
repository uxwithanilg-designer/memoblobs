// Ribbon Rush's stages: 1200 designed cups, then remix cups forever. A cup runs on one of twelve worlds and is a string
// of heats on freshly laid tracks — time trials against the gold ghost, rival races, coin rushes, stunt shows,
// gauntlets of drones, turrets, mines and laser gates, eliminations — and always ends in a boss duel. Later stages lay
// longer, tighter, hillier tracks with wider gaps, more loops, wall rides and helixes, and more enemies. Remix cups
// shuffle worlds, moods and heat mixes with fresh seeds, so the road never repeats.
import { THEMES, themeOf, type Mood, type Theme, type BossKind } from "./themes";
import type { TrackSpec } from "./track";
import { hash2, rng } from "./rng";

export const DESIGNED_STAGES = 1200;
export type HeatKind = "trial" | "race" | "coins" | "stunt" | "gauntlet" | "elim" | "boss";
export interface Foes { drones: number; turrets: number; mines: number; gates: number; blocks: number }
export interface HeatPlan { kind: HeatKind; name: string; spec: TrackSpec; mood: Mood; rivals: number; foes: Foes; coinLines: number; crates: number; seed: number }
export interface StagePlan { n: number; theme: Theme; themeIdx: number; name: string; cup: string; heats: HeatPlan[]; remix: boolean; boss: BossKind; bossName: string; diff: number }

export const HEAT_INFO: Record<HeatKind, { title: string; hint: string; color: string }> = {
  trial: { title: "Time Trial", hint: "Beat the gold ghost to the line", color: "#ffd23a" },
  race: { title: "Rival Race", hint: "Finish ahead of the rival crew", color: "#2af0ff" },
  coins: { title: "Coin Rush", hint: "Sweep up every coin line you can", color: "#ffb02a" },
  stunt: { title: "Stunt Show", hint: "Big air, loops and wall rides score points", color: "#ff3ab0" },
  gauntlet: { title: "Gauntlet", hint: "Blast through drones, turrets and mines", color: "#ff5a3a" },
  elim: { title: "Elimination", hint: "Last car at each checkpoint is out", color: "#b06aff" },
  boss: { title: "Boss Duel", hint: "Destroy the boss to open the finish", color: "#ff3a5a" },
};
const WORDS: Record<string, [string[], string[]]> = {
  meadow: [["Clover", "Windmill", "Daisy", "Mirror Lake", "Hayfield", "Sunbeam", "Buttercup", "Green Mile"], ["Sprint", "Loop", "Dash", "Circuit", "Ribbon", "Spiral", "Rush", "Run"]],
  alpine: [["Frostbite", "Summit", "Glacier", "Avalanche", "Icicle", "Snowcap", "Pinecrest", "Whiteout"], ["Pass", "Descent", "Switchback", "Run", "Spiral", "Drop", "Ridge", "Loop"]],
  canyon: [["Redrock", "Mesa", "Rattler", "Sunburn", "Dust Devil", "Coyote", "Arches", "Butte"], ["Canyon Run", "Gulch", "Drop", "Dash", "Gorge", "Spiral", "Jump", "Rush"]],
  coast: [["Azure", "Seabreeze", "Lighthouse", "Coral", "Riptide", "Lagoon", "Palm", "Sunset Bay"], ["Bridge", "Causeway", "Loop", "Sprint", "Cliffs", "Run", "Ribbon", "Dash"]],
  neon: [["Neon", "Hologram", "Gridlock", "Voltage", "Midnight", "Chrome", "Pixel", "Laser"], ["Skyway", "Boulevard", "Loop", "Overpass", "Spiral", "Rush", "Run", "Circuit"]],
  volcano: [["Magma", "Ember", "Obsidian", "Inferno", "Cinder", "Ashfall", "Caldera", "Blaze"], ["Run", "Crossing", "Drop", "Loop", "Spiral", "Leap", "Rush", "Gauntlet"]],
  sakura: [["Blossom", "Lantern", "Petal", "Shrine", "Moonlit", "Koi", "Bamboo", "Torii"], ["Path", "Loop", "Dash", "Spiral", "Bridge", "Run", "Ribbon", "Rush"]],
  jungle: [["Emerald", "Vine", "Temple", "Monsoon", "Canopy", "Jaguar", "Lost Idol", "Waterfall"], ["Run", "Leap", "Loop", "Trail", "Spiral", "Rush", "Drop", "Dash"]],
  skyland: [["Cloud", "Zephyr", "Skyhook", "Feather", "Halo", "Rainbow", "Updraft", "Stratos"], ["Bridge", "Leap", "Loop", "Spiral", "Run", "Glide", "Ribbon", "Rush"]],
  autumn: [["Amber", "Maple", "Harvest", "Acorn", "Copper", "Barnyard", "Hollow", "Bonfire"], ["Lane", "Loop", "Dash", "Run", "Spiral", "Rush", "Ribbon", "Sprint"]],
  dunes: [["Golden", "Mirage", "Oasis", "Pharaoh", "Scarab", "Sandstorm", "Sphinx", "Dune"], ["Run", "Leap", "Loop", "Dash", "Spiral", "Rush", "Drift", "Sprint"]],
  cosmic: [["Nova", "Orbit", "Nebula", "Comet", "Pulsar", "Quasar", "Meteor", "Stardust"], ["Ring", "Loop", "Run", "Spiral", "Rush", "Leap", "Ribbon", "Warp"]],
};
const CUPS = ["Bronze Bolt", "Silver Streak", "Rookie", "Velocity", "Thunder", "Apex", "Turbo", "Diamond", "Phoenix", "Comet", "Titan", "Inferno", "Starlight", "Vortex", "Legend", "Hyper"];

export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }
export function stageMinutes(p: StagePlan) { return Math.max(4, Math.round(p.heats.reduce((a, h) => a + h.spec.length / 46 + 14 + (h.kind === "boss" ? 50 : 0), 0) / 60)); }

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES, R = rng(n * 1013 + 7);
  const themeIdx = remix ? Math.floor(hash2(n, 99) * THEMES.length) : (n - 1) % THEMES.length;
  const theme = themeOf(themeIdx);
  const diff = remix ? 1 : Math.min(1, (n - 1) / 420);
  const count = Math.min(9, 6 + Math.floor((n - 1) / 24) + (remix ? 1 : 0));
  // which heat kinds this stage can use
  const pool: HeatKind[] = ["race", "trial", "coins"];
  if (n >= 2) pool.push("stunt");
  if (n >= 3) pool.push("gauntlet", "race");
  if (n >= 5) pool.push("elim");
  if (n >= 8) pool.push("gauntlet", "stunt");
  const kinds: HeatKind[] = [];
  if (n === 1) kinds.push("trial", "race", "coins", "race", "stunt");
  else {
    let last: HeatKind | null = null;
    while (kinds.length < count - 1) { const k = pool[Math.floor(R() * pool.length)]; if (k === last && R() < 0.8) continue; kinds.push(k); last = k; }
  }
  kinds.push("boss");
  const [adj, noun] = WORDS[theme.id] ?? WORDS.meadow;
  const used = new Set<string>();
  const heats: HeatPlan[] = kinds.map((kind, i) => {
    const seed = Math.floor(hash2(n * 31 + i, remix ? 777 : 1) * 1e9);
    const H = rng(seed);
    let name = "";
    for (let t = 0; t < 6 && (!name || used.has(name)); t++) name = `${adj[Math.floor(H() * adj.length)]} ${noun[Math.floor(H() * noun.length)]}`;
    used.add(name);
    const len = Math.round(3400 + diff * 2600 + H() * 700 + (kind === "race" || kind === "elim" ? 400 : 0) + (kind === "boss" ? 900 : 0) + (kind === "coins" ? -200 : 0));
    const stunt = kind === "stunt";
    const spec: TrackSpec = {
      seed, length: len, width: kind === "race" || kind === "elim" ? 18 : diff > 0.6 ? 15 : 16,
      tight: Math.min(0.95, 0.22 + diff * 0.6 + H() * 0.15), hilly: Math.min(1, (theme.hills / 70) * (0.55 + diff * 0.5)), walls: Math.max(0.15, 0.65 - diff * 0.45),
      loops: stunt ? 2 + Math.floor(diff * 2) : n === 1 && i !== 1 ? 1 : Math.floor(H() * (1.4 + diff * 1.4)),
      jumps: stunt ? 2 + Math.floor(diff * 2) : n === 1 ? (i % 2 ? 1 : 0) : Math.floor(H() * (1.6 + diff * 1.6)),
      wallrides: n >= 3 ? (stunt ? 1 + Math.floor(H() * 2) : Math.floor(H() * (0.8 + diff))) : 0,
      helixes: n >= 4 ? (H() < 0.35 + diff * 0.3 ? 1 : 0) : 0,
      tunnels: theme.id === "neon" || theme.id === "cosmic" ? 2 : H() < 0.55 ? 1 : 0,
      boosts: 2 + Math.floor(H() * 3), bumps: 1 + Math.floor(H() * (2 + diff * 2)),
      cps: Math.max(3, Math.min(7, Math.round(len / 750))), gap: 14 + diff * 18 + H() * 4,
    };
    const moodPick = theme.moods[Math.floor(H() * theme.moods.length)];
    const mood: Mood = kind === "boss" && theme.moods.includes("night") ? "night" : kind === "boss" && theme.moods.includes("sunset") ? "sunset" : moodPick;
    const g = kind === "gauntlet", bossK = kind === "boss";
    const foes: Foes = {
      drones: g ? Math.round(4 + diff * 10) : bossK ? Math.round(2 + diff * 4) : kind === "race" || kind === "elim" ? Math.round(diff * 3) : n >= 4 ? Math.round(diff * 2 + H()) : 0,
      turrets: g ? Math.round(4 + diff * 9) : bossK ? Math.round(diff * 4) : n >= 3 ? Math.round(H() * (1 + diff * 3)) : 0,
      mines: g ? Math.round(10 + diff * 28) : kind === "coins" ? Math.round(4 + diff * 12) : n >= 2 ? Math.round(H() * 4 + diff * 10) : 0,
      gates: g ? Math.round(2 + diff * 6) : n >= 6 ? Math.round(H() * (1 + diff * 3)) : 0,
      blocks: g ? Math.round(3 + diff * 9) : n >= 3 ? Math.round(H() * (1 + diff * 5)) : 0,
    };
    return {
      kind, name, spec, mood, rivals: kind === "race" || kind === "elim" ? 5 : kind === "boss" || kind === "coins" ? 0 : kind === "gauntlet" ? 2 : 0,
      foes, coinLines: Math.round((kind === "coins" ? 26 : 10) + diff * 10), crates: Math.round(4 + diff * 5 + (kind === "gauntlet" ? 4 : 0)), seed,
    };
  });
  const cup = `${CUPS[Math.floor(hash2(n, 5) * CUPS.length)]} Cup`;
  return { n, theme, themeIdx, name: `${theme.name} · ${cup}`, cup, heats, remix, boss: theme.boss, bossName: theme.bossName, diff };
}
