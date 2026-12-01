// Skybrawl Aces' stage plans. Every stage is a long air-show war in one sky: a run of rounds (free-for-all brawls,
// ace hunts, bomber waves, balloon fields, ground raids, squad clashes, ring rallies, convoys) that roll straight into
// each other, then a boss. 1200 stages are designed (100 per sky, getting harder all the way); after that the remix
// stages never end, each mixing a sky, a time of day, a run of rounds and a boss by its own number, so no two feel the
// same. The rival pilots, the aces and the bosses are named here too.
import { DESIGNED_STAGES, SKIES, STAGES_PER_SKY, type BossKind, type SkyId, type TimeOfDay } from "./skies";

export type RoundKind = "brawl" | "ace" | "bombers" | "balloons" | "raid" | "squad" | "rings" | "convoy" | "boss";
export interface RoundPlan { kind: RoundKind; title: string; place: string; hint: string; goal: number; time: TimeOfDay; pilots: number }
export interface StagePlan { n: number; sky: SkyId; remix: boolean; d: number; name: string; rounds: RoundPlan[]; boss: { kind: BossKind; name: string }; ace: string; seed: number }

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

export const PILOTS = [
  "Pepper", "Moxie", "Biscuit", "Comet", "Tango", "Rook", "Sable", "Juniper", "Nacho", "Pickles", "Dynamo", "Ziggy", "Marigold", "Noodle", "Fizz", "Bramble",
  "Cosmo", "Waffles", "Hex", "Jinx", "Lulu", "Maverick", "Nimbus", "Okra", "Pumpkin", "Quill", "Rascal", "Sprocket", "Toffee", "Umbra", "Vesper", "Wren",
  "Yeti", "Zest", "Ace-Kid", "Blitz", "Cricket", "Dodger", "Echo", "Ferret", "Gumbo", "Hopper", "Inky", "Jolt", "Kipper", "Lark", "Mango", "Nugget",
  "Otter", "Peanut", "Quasar", "Ripley", "Scout", "Turbo", "Viper", "Whisk", "Yonder", "Zipper", "Basil", "Clover", "Domino", "Ember", "Frost", "Gizmo",
];
const ACE_T = ["Captain", "Duchess", "Major", "Madame", "Count", "Lady", "Baron", "Admiral", "Doctor", "Sergeant", "Professor", "Colonel"];
const ACE_N = ["Goldtooth", "Marmalade", "Quickfeather", "Vulture", "Moustache", "Thunderpants", "Sunflower", "Brass Monocle", "Hurricane", "Silverwing", "Gravy", "Nightjar", "Firecracker", "Teacup", "Cobblestone", "Kingfisher"];
const BOSS: Record<BossKind, string[]> = {
  whale: ["the Sky Whale", "Old Blubberbelly", "the Cloud Leviathan", "the Grand Gasbag", "Mother Whale"],
  albatross: ["the Iron Albatross", "the Six-Prop Goliath", "the Flying Boat Brute", "the Albatross Royal"],
  fortress: ["the Thunder Fortress", "the Black Wing", "the Flying Castle", "the Storm Wedge"],
  carrier: ["the Cloud Carrier", "the Hive Ship", "the Nest of Hornets", "the Floating Hangar"],
  dreadnought: ["the Sea Dreadnought", "the Iron Duchess", "the Flak Mountain", "the Steel Leviathan"],
};
const CUP = ["Cup", "Brawl", "Showdown", "Derby", "Classic", "Rumble", "Shootout", "Gauntlet", "Air Show", "Grand Prix", "Melee", "Scramble"];

export const KIND_TITLE: Record<RoundKind, string> = {
  brawl: "Free-for-all", ace: "Ace hunt", bombers: "Bomber wave", balloons: "Balloon pop", raid: "Ground raid", squad: "Squad clash", rings: "Ring rally", convoy: "Convoy sink", boss: "Boss",
};
const HINT: Record<RoundKind, string> = {
  brawl: "Every pilot for themselves — top the standings!",
  ace: "A famous ace is in the sky. Shoot them down!",
  bombers: "Bombers in formation — mind the tail gunners",
  balloons: "Pop the barrage balloons and the blimps",
  raid: "Bomb and strafe the guns, hangars and fuel tanks",
  squad: "Your squad against theirs — fly with your wingmen",
  rings: "Fly through the rings for coins, rivals on your tail",
  convoy: "Sink the ships — bombs and rockets work best",
  boss: "Knock out its engines and guns one by one",
};

/** how hard a stage is, 0 (stage 1) to 1 (the last designed stages and every remix) */
export function difficulty(n: number) { return n >= DESIGNED_STAGES ? 1 : Math.pow((n - 1) / (DESIGNED_STAGES - 1), 0.85); }
/** gun power: bullets hit harder as the stages go on, so the toughening enemies stay fair */
export function gunPower(n: number) { return 1 + Math.min(n, DESIGNED_STAGES) / 400 + Math.max(0, n - DESIGNED_STAGES) / 2000; }

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const seed = n * 7919 + 17;
  const R = rng(seed);
  const si = remix ? Math.floor(R() * SKIES.length) : Math.floor((n - 1) / STAGES_PER_SKY);
  const sky = SKIES[si];
  const d = difficulty(n);
  const local = remix ? 99 : (n - 1) % STAGES_PER_SKY;
  // the rounds: a free-for-all first, then a shuffled run where no kind comes twice in a row, then the boss
  const count = 7 + Math.round(d * 4) + (n % 3 === 0 ? 1 : 0) + (remix ? 1 : 0);
  const pool: RoundKind[] = ["brawl", "ace", "bombers", "balloons", "raid", "squad", "convoy", "brawl", "squad", "bombers", "raid", "balloons"];
  const kinds: RoundKind[] = ["brawl"];
  if (n <= 2) kinds.push("rings", "bombers", "brawl", "balloons", "raid", "ace");
  let rings = n <= 2 ? 1 : 0;
  while (kinds.length < count) {
    let k = pool[Math.floor(R() * pool.length)];
    if (!rings && kinds.length >= 3 && R() < 0.35) { k = "rings"; rings = 1; }
    if (k === kinds[kinds.length - 1]) continue;
    if (k === "convoy" && (sky.terrain === "dunes" || sky.terrain === "mesa")) k = "raid";
    kinds.push(k);
  }
  if (kinds.length > count) kinds.length = count;
  // the day wears on through the stage
  const times: TimeOfDay[] = sky.id === "lantern" ? ["dusk", "night", "night", "night"] : (["morning", "noon", "golden", "dusk", "night"] as TimeOfDay[]);
  const t0 = sky.id === "lantern" ? 0 : Math.floor(R() * 2);
  const places = sky.places.slice().sort(() => R() - 0.5);
  const rounds: RoundPlan[] = kinds.map((kind, i) => {
    const ti = Math.min(times.length - 1, t0 + Math.floor((i / Math.max(1, count)) * (times.length - t0 - (sky.id === "lantern" ? 0 : 1.2))));
    return roundOf(kind, d, places[i % places.length], times[ti], R);
  });
  const bk = sky.bosses[Math.floor(R() * sky.bosses.length)];
  const bossName = BOSS[bk][Math.floor(R() * BOSS[bk].length)];
  rounds.push({ kind: "boss", title: cap(bossName), place: places[count % places.length], hint: HINT.boss, goal: 1, time: sky.id === "lantern" ? "night" : R() < 0.5 ? "golden" : "dusk", pilots: 4 + Math.round(d * 6) });
  const ace = `${ACE_T[Math.floor(R() * ACE_T.length)]} ${ACE_N[Math.floor(R() * ACE_N.length)]}`;
  const name = `${places[0]} ${CUP[(n * 7 + local) % CUP.length]}`;
  const plan: StagePlan = { n, sky: sky.id, remix, d, name, rounds, boss: { kind: bk, name: bossName }, ace, seed };
  cache.set(n, plan);
  if (cache.size > 64) cache.delete(cache.keys().next().value as number);
  return plan;
}
function cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
function roundOf(kind: RoundKind, d: number, place: string, time: TimeOfDay, R: () => number): RoundPlan {
  const j = R() * 0.2 - 0.1;
  const g = (a: number, b: number) => Math.max(1, Math.round((a + b * d) * (1 + j)));
  const goal = kind === "brawl" ? g(9, 12) : kind === "squad" ? g(12, 14) : kind === "ace" ? 1 : kind === "bombers" ? g(6, 8) : kind === "balloons" ? g(10, 14) : kind === "raid" ? g(8, 10) : kind === "rings" ? g(14, 10) : kind === "convoy" ? g(4, 5) : 1;
  const pilots = kind === "brawl" ? Math.round(12 + d * 12) : kind === "squad" ? Math.round(10 + d * 10) : kind === "rings" ? Math.round(5 + d * 5) : Math.round(5 + d * 8);
  return { kind, title: `${KIND_TITLE[kind]}${kind === "brawl" || kind === "squad" || kind === "rings" ? " over" : kind === "convoy" || kind === "raid" ? " at" : " above"} ${place}`, place, hint: HINT[kind], goal, time, pilots };
}
export function whereOf(p: StagePlan) { const s = SKIES.find((x) => x.id === p.sky)!; return p.remix ? `Remix · ${s.name}` : s.name; }
export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }
