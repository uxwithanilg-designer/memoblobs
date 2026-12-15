// Skydart — the stages. 20 worlds × 50 designed stages, then endless remix stages that mix two worlds (one's sky and
// music with another's land and obstacles) with new seeds and courses, so stage 1001 and on never feel like a replay.
// Every stage is one of eight flight types; they come in one by one over the first stages and then rotate so two
// stages in a row are never the same. Each world has an Origami Dragon in its middle (stage 25) and at its end (50).
// Difficulty climbs with the stage number (stage 1 is a warm-up), reaches its full design level at stage 300 and keeps
// creeping up to stage 1000 and through the remix: faster flight, longer courses, narrower canyons, smaller holes to
// thread, more and quicker obstacles, fewer clocks and hearts, tighter goals, smarter rivals and a faster storm.
import { Rng, clamp, hash } from "./core";
import { RIVAL_NAMES } from "./planes";
import { DESIGNED, PER_WORLD, WORLDS } from "./worlds";

export type StageType = "glide" | "rings" | "glints" | "race" | "storm" | "slalom" | "needle" | "boss";

export interface StageDef {
  n: number;
  /** the world (sky, light, music); w2: the remix partner (its land, obstacles and hazards) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty: 0.06 at stage 1 → 1 at stage 300 → 1.15 at 1000 → 1.3 */
  d: number;
  seed: number;
  /** the course's length (m) and the cruise speed (m/s) */
  len: number; v0: number;
  /** rings: rings on the course and how many you need; glints: glints you need; race: the place you need; boss: rune hits */
  total: number; goal: number;
  /** rival planes (race) */
  rivals: number; rivalNames: string[];
  /** a clock you race against */
  timed: boolean;
  /** storm: its speed as a share of the cruise speed */
  stormK: number;
  mirror: boolean;
  remix: boolean;
  title: string;
  /** 0 = no boss, 1 = mid-world dragon, 2 = the world's last one */
  boss: 0 | 1 | 2;
  bossName: string; bossCol: [string, string];
}

export const TYPE_NAME: Record<StageType, string> = {
  glide: "Glide Run", rings: "Ring Chase", glints: "Glint Rush", race: "Sky Race", storm: "Storm Escape", slalom: "Gate Slalom", needle: "Needle Run", boss: "Origami Dragon",
};
export const TYPE_ICON: Record<StageType, string> = {
  glide: "🕊️", rings: "⭕", glints: "💎", race: "🏁", storm: "🌪️", slalom: "🚩", needle: "🪡", boss: "🐉",
};
/** what you have to do, as one short line */
export function goalText(d: StageDef): string {
  const W = WORLDS[d.remix ? d.w2 : d.w];
  switch (d.type) {
    case "glide": return "Glide to the finish before the clock runs out";
    case "rings": return `Fly through ${d.goal} of the ${d.total} rings`;
    case "glints": return `Collect ${d.goal} glints on the way to the finish`;
    case "race": return d.goal === 1 ? `Win the sky race against ${d.rivals} planes` : `Finish the sky race in the top ${d.goal}`;
    case "storm": return `Outfly the ${W.storm.toLowerCase()} to the finish!`;
    case "slalom": return "Fly through the gates. Each one you miss costs 3 seconds";
    case "needle": return "Thread every gap. Don't crumple your plane!";
    case "boss": return `Fly through ${d.bossName}'s glowing runes ${d.goal} times!`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  glide: { icon: "🕊️", text: "Dive to speed up, climb to slow down. Grab the clocks for extra time and ride the wind streams!" },
  rings: { icon: "⭕", text: "Ring Chase: every ring gives a burst of speed. Miss too many and the stage is over." },
  glints: { icon: "💎", text: "Glint Rush: the best glints hide near the obstacles. Dare to fly close!" },
  race: { icon: "🏁", text: "Sky Race: rivals ride the wind streams too. Dive and boost to pass them." },
  storm: { icon: "🌪️", text: "Storm Escape: it's right behind you! Keep your speed up — climbing slows you down." },
  slalom: { icon: "🚩", text: "Gate Slalom: fly between the two flags. A missed gate costs 3 seconds." },
  needle: { icon: "🪡", text: "Needle Run: no clock, just tight gaps. Small moves, and keep an eye on your hearts." },
  boss: { icon: "🐉", text: "Origami Dragon: it drops glowing runes from its tail — fly through them to tear its paper. Dodge the fireballs!" },
};

const FULL = 300;
const ADJ = ["Breezy", "Gusty", "Soaring", "Swift", "Lofty", "Drifting", "Golden", "Silver", "Whirling", "Floating", "Daring", "Rushing", "Sunny", "Misty", "Starry", "Wild", "Gentle", "Racing", "Diving", "Wandering", "Feather", "Paper", "Tumbling", "Bright", "Sky-high", "Restless", "Dancing", "Rolling", "Hidden", "Final"];
const NOUN = ["Glide", "Flight", "Drift", "Dash", "Run", "Soar", "Breeze", "Current", "Loop", "Swoop", "Rush", "Trail", "Wind", "Voyage", "Journey", "Updraft", "Dive", "Sprint", "Skyway", "Passage", "Crossing", "Escape", "Chase", "Ride", "Draft", "Gust", "Arc", "Lift", "Weave", "Getaway"];
const BOSSES: { name: string; col: [string, string] }[] = [
  { name: "MEADOW WYRM", col: ["#3aa84a", "#ffd23a"] }, { name: "SANDSTONE DRAKE", col: ["#c8582a", "#ffe0a0"] }, { name: "CORAL SERPENT", col: ["#ff6a8a", "#3ae8ff"] },
  { name: "JADE DRAGON", col: ["#1a9a6a", "#ffd23a"] }, { name: "FROST DRAKE", col: ["#5ab8ff", "#ffffff"] }, { name: "AMBER WYRM", col: ["#e8781a", "#3a1a0a"] },
  { name: "LANTERN DRAGON", col: ["#e83a2a", "#ffd23a"] }, { name: "EMBER WYRM", col: ["#2a1a1a", "#ff5a1a"] }, { name: "SKY SERPENT", col: ["#f4f8ff", "#4aa8ff"] },
  { name: "NEON DRAKE", col: ["#ff3ad8", "#3affe8"] }, { name: "SPORE DRAGON", col: ["#5a3ab8", "#5aff8a"] }, { name: "CRYSTAL WYRM", col: ["#8a4ad8", "#5afff0"] },
  { name: "REEF SERPENT", col: ["#1ab8c8", "#ff8a5a"] }, { name: "STORM DRAGON", col: ["#3a4a6a", "#ffe14a"] }, { name: "BLOSSOM DRAGON", col: ["#ff8ac8", "#ffffff"] },
  { name: "AURORA WYRM", col: ["#1a3a5a", "#8affd8"] }, { name: "RIVER DRAKE", col: ["#2a7aa8", "#e8f8ff"] }, { name: "ORIGAMI KING", col: ["#ff3a6a", "#fff4d8"] },
  { name: "MOON DRAKE", col: ["#c8c8d8", "#5aff8a"] }, { name: "GOLDEN WYRM", col: ["#e8a81a", "#8a2a0a"] },
];
const ORDER: StageType[] = ["glide", "rings", "race", "glints", "slalom", "storm", "glide", "needle", "race", "rings", "glints", "storm", "slalom", "race", "needle", "glide"];
/** the first stages bring the flight types in one by one */
const EARLY: StageType[] = ["glide", "glide", "rings", "glide", "glints", "slalom", "race", "glide", "storm", "rings", "needle", "race", "glints", "slalom", "glide", "storm", "rings", "race", "needle", "glints", "glide", "slalom", "race", "storm"];

function baseD(n: number) {
  if (n > DESIGNED) return 1.15 + Math.min(0.15, (n - DESIGNED) / 3000);
  const k = n / FULL;
  return k <= 1 ? 0.06 + 0.94 * Math.pow(k, 0.6) : 1 + 0.15 * Math.min(1, (n - FULL) / (DESIGNED - FULL));
}

function typeFor(n: number, w: number, local: number, r: Rng): StageType {
  if (n <= DESIGNED && (local === 25 || local === 50)) return "boss";
  if (n > DESIGNED && n % 25 === 0) return "boss";
  if (n <= EARLY.length) return EARLY[n - 1];
  if (n > DESIGNED) return r.pick(ORDER);
  const at = (k: number) => ORDER[((k + w * 5) % ORDER.length + ORDER.length) % ORDER.length];
  let t = at(n);
  const prev = local === 26 || local === 1 ? null : at(n - 1);
  if (t === prev) t = at(n + 1);
  return t;
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0x5d47, 11));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD); local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    const R = n - DESIGNED - 1;
    local = (R % PER_WORLD) + 1;
    w = hash(Math.floor(R / 7), 47) % WORLDS.length;
    w2 = (w + 1 + (hash(R, 97) % (WORLDS.length - 1))) % WORLDS.length;
  }
  const type = typeFor(n, w, local, r);
  let d = baseD(n);
  if (!remix) d += (local / PER_WORLD - 0.5) * 0.05;
  if (n <= 3) d = 0.04 + n * 0.02;
  d = clamp(d, 0.04, 1.3);
  const dk = Math.min(1, d), over = Math.max(0, d - 1);
  const boss: 0 | 1 | 2 = type !== "boss" ? 0 : remix ? (n % 50 === 0 ? 2 : 1) : local === 50 ? 2 : 1;
  const v0 = Math.round((30 + dk * 18 + over * 8) * 10) / 10;
  let len = type === "boss" ? 3400 + dk * 1400 : type === "needle" ? 1800 + dk * 1300 : type === "storm" ? 2500 + dk * 1700 : 2200 + dk * 1900;
  len += over * 600;
  if (n <= 3) len = 1500 + n * 150;
  len = Math.round(len / 50) * 50;
  const rivals = type === "race" ? Math.min(7, 3 + Math.round(dk * 2 + over * 3)) : 0;
  const total = type === "rings" ? Math.round(10 + dk * 6 + over * 4) : 0;
  const goal = type === "rings" ? Math.ceil(total * (0.55 + 0.25 * dk + over * 0.2))
    : type === "glints" ? Math.round(30 + dk * 40 + over * 20)
    : type === "race" ? (dk < 0.3 ? 3 : dk < 0.65 ? 2 : 1)
    : type === "boss" ? Math.round(5 + dk * 3 + over * 3 + (boss === 2 ? 1 : 0))
    : 0;
  const bw = remix ? w2 : w, B = BOSSES[bw % BOSSES.length];
  const bossName = boss === 2 ? `ELDER ${B.name}` : B.name;
  const names = r.shuffle([...RIVAL_NAMES]).slice(0, rivals);
  return {
    n, w, w2, local, type, d, seed: hash(n, 0x5eed, remix ? 5 : 2), len, v0, total, goal, rivals, rivalNames: names,
    timed: type === "glide" || type === "slalom",
    stormK: 1.02 + dk * 0.22 + over * 0.08,
    mirror: remix ? r.chance(0.5) : r.chance(0.3), remix,
    title: type === "boss" ? bossName : `${r.pick(ADJ)} ${r.pick(NOUN)}`, boss, bossName, bossCol: B.col,
  };
}

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name.split(" ")[0]} × ${WORLDS[d.w2].name.split(" ").slice(-1)[0]}` : WORLDS[d.w].name;
}
