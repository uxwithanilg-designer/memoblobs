// Sunfang Run: the stage plan. Stage n is a named expedition through one world (100 stages per world, 12 worlds, then
// endless remix stages that mix worlds, twists and weather so a run never feels repeated). An expedition is a chain of
// legs — cliff runs, trap gauntlets, mine-cart descents, zip-line crossings, river rapids, rope bridges, guardian
// ambushes, crumbling halls and glide canyons — that always ends in a boss chase. Legs grow longer and faster as you go;
// each one has a place name, and the game saves at the start of every leg.
import { BOSSES, DESIGNED_STAGES, LEG, STAGES_PER_WORLD, WORLDS, type BossDef, type LegKind, type Weather, type WorldDef } from "./data";

export type Twist = "" | "night" | "gold" | "horde" | "surge" | "crumble" | "fog" | "storm";
export const TWIST_NAME: Record<Twist, string> = { "": "", night: "Night Run", gold: "Gold Rush", horde: "Guardian Horde", surge: "Speed Surge", crumble: "Crumbling World", fog: "Thick Fog", storm: "Storm Front" };
export interface LegPlan { kind: LegKind; len: number; name: string; seed: number }
export interface StagePlan {
  n: number; label: string; remix: boolean; world: WorldDef; codename: string; twist: Twist; weather: Weather;
  legs: LegPlan[]; boss: BossDef; seed: number; speed0: number; speedMax: number; foes: number; traps: number; night: boolean;
}

const A = ["Gold", "Sun", "Sky", "Storm", "Jade", "Ember", "Frost", "Moon", "Star", "Dawn", "Ash", "Iron", "Cloud", "Lotus", "Thunder", "Shadow", "Crystal", "Coral", "Silver", "Wild", "Amber", "Ruby", "Copper", "Night"];
const B = ["fang", "spire", "fall", "crown", "heart", "run", "break", "path", "gate", "song", "claw", "wing", "step", "rise", "veil", "drift", "forge", "blade", "tide", "peak", "mark", "flight", "hollow", "watch"];
const PLACE_A: Record<string, string[]> = {
  summit: ["Sun", "Cloud", "Idol", "Sky", "Eagle", "Golden", "Dawn", "Wind"], jungle: ["Vine", "Jade", "Monkey", "Orchid", "Serpent", "Mossy", "Parrot", "Root"],
  frost: ["Rime", "Glacier", "Aurora", "Wolf", "Frozen", "Snowcap", "Icefall", "Pine"], dunes: ["Scarab", "Mirage", "Sandstone", "Pharaoh", "Oasis", "Sunscorch", "Cobra", "Falcon"],
  caldera: ["Ember", "Obsidian", "Cinder", "Molten", "Ash", "Forge", "Smoke", "Basalt"], lagoon: ["Lotus", "Coral", "Moonpool", "Pearl", "Lily", "Sunset", "Heron", "Koi"],
  necro: ["Crypt", "Lantern", "Raven", "Bone", "Gloom", "Ghost", "Wraith", "Candle"], crystal: ["Prism", "Geode", "Glimmer", "Amethyst", "Echo", "Glow", "Quartz", "Opal"],
  storm: ["Thunder", "Gale", "Iron", "Lightning", "Rain", "Storm", "Chain", "Bell"], blossom: ["Sakura", "Lantern", "Festival", "Koi", "Petal", "Bamboo", "Crane", "Drum"],
  atlantis: ["Trident", "Kelp", "Abyss", "Nautilus", "Siren", "Tide", "Pearl", "Reef"], sun: ["Solar", "Gilded", "Radiant", "Dawnfire", "Halo", "Sunfang", "Zenith", "Blaze"],
};
const PLACE_B = ["Steps", "Gate", "Bridge", "Shrine", "Ledge", "Stair", "Pass", "Hall", "Causeway", "Gardens", "Falls", "Terrace", "Run", "Walk", "Crossing", "Heights", "Sanctum", "Mines"];
/** which set pieces suit which world */
const SET: Record<string, LegKind[]> = {
  summit: ["cart", "zip", "bridges", "glide"], jungle: ["river", "bridges", "zip", "cart"], frost: ["zip", "cart", "river", "crumble"], dunes: ["cart", "crumble", "glide", "bridges"],
  caldera: ["cart", "crumble", "bridges", "zip"], lagoon: ["river", "bridges", "glide", "zip"], necro: ["bridges", "crumble", "cart", "zip"], crystal: ["cart", "zip", "crumble", "river"],
  storm: ["zip", "glide", "bridges", "cart"], blossom: ["bridges", "river", "glide", "zip"], atlantis: ["river", "crumble", "cart", "glide"], sun: ["glide", "cart", "zip", "crumble"],
};
const SHORT: Partial<Record<LegKind, number>> = { cart: 0.5, zip: 0.32, river: 0.48, glide: 0.38, bridges: 0.7, crumble: 0.8 };

function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; }; }
const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length) % a.length];

const cache = new Map<number, StagePlan>();
export function stagePlan(n: number): StagePlan {
  const hit = cache.get(n); if (hit) return hit;
  const remix = n > DESIGNED_STAGES;
  const r = rng(n * 7919 + 13);
  const wi = remix ? Math.floor(r() * WORLDS.length) : Math.floor((n - 1) / STAGES_PER_WORLD);
  const world = WORLDS[wi], k = remix ? 60 + Math.floor(r() * 40) : (n - 1) % STAGES_PER_WORLD;
  const tier = remix ? 12 + Math.min(10, Math.floor((n - DESIGNED_STAGES) / 60)) : wi;
  // twists: none on the first stages of a world; more often later and in remixes
  const twists: Twist[] = ["night", "gold", "horde", "surge", "crumble", "fog", "storm"];
  let twist: Twist = "";
  if (remix ? r() < 0.75 : k >= 6 && r() < 0.18 + k * 0.003) twist = pick(r, twists);
  if (twist === "night" && (world.id === "necro" || world.id === "crystal")) twist = "fog";
  const weather: Weather = twist === "storm" ? "rain" : twist === "fog" ? "mist" : world.weather;
  // legs: 5 at the start, more as the world goes on and in later worlds (up to 11)
  const nLegs = Math.min(11, (remix ? 8 + Math.floor(r() * 4) : 5 + Math.floor(k / 20) + Math.floor(wi / 4)));
  const base = Math.min(3600, 1300 + k * 12 + tier * 90);
  const set = SET[world.id];
  const legs: LegPlan[] = [];
  let last: LegKind = "run";
  for (let i = 0; i < nLegs; i++) {
    let kind: LegKind;
    if (i === 0) kind = "run";
    else if (i === nLegs - 1) kind = "boss";
    else {
      const pool: LegKind[] = ["run", "gauntlet", "ambush", ...set, set[0], set[1]];
      if (twist === "crumble") pool.push("crumble", "crumble");
      if (twist === "horde") pool.push("ambush", "ambush");
      do kind = pick(r, pool); while (kind === last || (kind === "glide" && i < 2));
      // the first stage of every world shows its signature set piece
      if (k === 0 && i === 2) kind = set[0];
    }
    last = kind;
    const len = kind === "boss" ? 900 : Math.round(base * (SHORT[kind] ?? 1) * (0.85 + r() * 0.3) / 6) * 6;
    const pa = PLACE_A[world.id] ?? PLACE_A.summit;
    legs.push({ kind, len, name: `${LEG[kind].title} · ${pick(r, pa)} ${pick(r, PLACE_B)}`, seed: Math.floor(r() * 1e9) });
  }
  const speed0 = Math.min(19, 11 + k * 0.035 + tier * 0.55 + (twist === "surge" ? 2 : 0));
  const plan: StagePlan = {
    n, remix, world, twist, weather, legs, boss: BOSSES[world.boss], seed: Math.floor(r() * 1e9),
    label: remix ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`,
    codename: `Expedition ${pick(r, A)}${pick(r, B)}`,
    speed0, speedMax: Math.min(30, speed0 + 7 + tier * 0.3),
    foes: Math.min(3, 0.6 + k * 0.012 + tier * 0.12 + (twist === "horde" ? 0.8 : 0)),
    traps: Math.min(1, 0.35 + k * 0.004 + tier * 0.04),
    night: twist === "night",
  };
  cache.set(n, plan);
  if (cache.size > 64) cache.delete(cache.keys().next().value as number);
  return plan;
}
/** the total length of a stage's legs in metres (boss legs count their minimum) */
export const stageLength = (p: StagePlan) => p.legs.reduce((a, l) => a + l.len, 0);
