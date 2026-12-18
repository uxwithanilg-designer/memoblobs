// Afterglow Drive's stage planner. Every stage is a named run in one of the twelve cities: a run of jobs (phases) in
// different districts — drift zones, street sprints, speed traps, traffic weaving, scattered parts and fights with the
// rival street crews — and, last, a showdown with the pirate boss's war machine. 12 cities x 100 stages = 1200 designed
// stages; after that, remix runs mix the cities, times of day, weather and crews and never end. Everything grows
// slowly: more jobs, bigger goals, more crew cars at once, tougher bosses.
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, type City, type Mood, type Weather } from "./cities";
import { hash2, pick, rng, shuffle } from "./rng";

export type PhaseKind = "drift" | "express" | "trap" | "rush" | "pirates" | "chase" | "convoy" | "terminal" | "luggage" | "drones" | "train" | "boss";
export const KIND_TITLE: Record<PhaseKind, string> = {
  drift: "Neon Drift", express: "Neon Race", trap: "Light Speed", rush: "Night Traffic", pirates: "Neon Gangs", chase: "Midnight Chase",
  convoy: "Gang Convoy", terminal: "Stunt Show", luggage: "Diamond Run", drones: "Drone Swarm", train: "Runaway Train", boss: "Showdown",
};
export const KIND_HINT: Record<PhaseKind, string> = {
  drift: "Hold the brake and steer at speed to slide: long drifts stack the multiplier",
  express: "Roll into the pink start ring, then race the clock through every gate",
  trap: "Flash through every light gate flat out: each one wants a top speed",
  rush: "Weave through the night traffic: near misses earn points, crashes cost them",
  pirates: "A neon gang rules these blocks: wreck their cars",
  chase: "A gang racer grabbed the diamond case: run their getaway car down",
  convoy: "Blow up every armored truck in the gang convoy",
  terminal: "Hit the glowing ramps fast: big air and barrel rolls score points",
  luggage: "Collect the glowing diamonds strung along the streets",
  drones: "Shoot the gang's drones and choppers out of the sky",
  train: "The gang hijacked the sky train: blow its wagons off the rails",
  boss: "Take down the gang boss's war machine",
};
export interface PhasePlan {
  kind: PhaseKind; title: string; hint: string; district: number; districtName: string; goal: number; seed: number;
  /** most rival cars on the streets at once, seconds between them, how hard they hit */
  gang: number; every: number; heat: number; hp: number; target: string; time: number; lieutenant: boolean; air: number;
  /** wanted stars this job starts with */
  stars: number;
}
export interface StagePlan {
  n: number; city: City; cityIndex: number; remix: boolean; name: string; code: string; mood: Mood; weather: Weather;
  phases: PhasePlan[]; boss: { name: string; hp: number }; seed: number; k: number; gangName: string;
  /** whose crew runs the streets: the city's own, or in remixes another city's */
  gangCity: City;
}

const ADJ = ["Chrome", "Sunrise", "Golden", "Silver", "Crosstown", "Turbo", "Harbor", "Downtown", "Uptown", "Redline", "Midnight", "Wet", "Lucky", "Rapid", "Neon", "Grand", "Rolling", "Burning", "Coastal", "Thunder", "Velvet", "Electric", "Sunset", "Frosty", "Blue", "Crimson", "Jade", "Copper", "Royal", "Wild"];
const NOUN = ["Loop", "Mile", "Sprint", "Drift", "Run", "Lap", "Detour", "Overtake", "Crossing", "Circuit", "Dash", "Ride", "Rush", "Showdown", "Getaway", "Highway", "Redline", "Slide", "Burnout", "Junction", "Hairpin", "Turnpike", "Boulevard", "Parade", "Rally", "Blitz", "Duel", "Breakout", "Marathon", "Takeover"];
export const RIVAL = ["Fender Finn", "Slippery Sal", "Captain Cog", "Torque Tess", "The Weasel", "Nitro Nell", "Fast Freddie", "Big Biscuit", "Smoky Joe", "Quick Kit", "Velvet Vic", "Turbo Tara", "Sly Simon", "Crash Carter", "Diesel Dot", "Rocket Rae", "Snake Eyes", "Wheels Walsh", "Jumpin' Jo", "Ace Malone"];
const LIEUT = ["Brick", "Rusty", "Boomer", "Ox", "Dozer", "Spike", "Bruno", "Hatchet", "Crank", "Moose"];

export const stageLabel = (n: number) => (n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`);

/** how far through the game a stage is, 0 → 1 over the designed stages, then still growing slowly in remixes */
export function stageK(n: number) { return n <= DESIGNED_STAGES ? (n - 1) / (DESIGNED_STAGES - 1) : 1 + (n - DESIGNED_STAGES) / 600; }

const KINDS: PhaseKind[] = ["drift", "express", "trap", "rush", "pirates", "chase", "convoy", "terminal", "luggage", "drones", "train"];
/** kinds that unlock as the game goes on (the first stages teach the basics) */
function kindsFor(n: number): PhaseKind[] {
  if (n <= 1) return ["luggage", "terminal", "pirates", "express", "drift"];
  if (n <= 3) return ["luggage", "terminal", "pirates", "express", "drift", "rush", "chase"];
  return KINDS;
}

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED_STAGES;
  const seed = Math.floor(hash2(n, 9133) * 1e9);
  const R = rng(seed);
  const cityIndex = remix ? Math.floor(hash2(n, 37) * CITIES.length) : Math.floor((n - 1) / STAGES_PER_CITY);
  const city = CITIES[cityIndex];
  const gangCity = remix && hash2(n, 71) < 0.6 ? CITIES[Math.floor(hash2(n, 73) * CITIES.length)] : city;
  const local = remix ? 50 + Math.floor(hash2(n, 5) * 50) : (n - 1) % STAGES_PER_CITY;
  const k = stageK(n);
  // always after dark: deep night, and now and then the last glow of the sunset
  const moods = remix ? (["night", "night", "night", "night", "night", "sunset"] as Mood[]) : city.moods;
  const mood = n === 1 ? "night" : moods[(local + Math.floor(R() * 2)) % moods.length];
  const weather: Weather = mood === "storm" ? "rain" : city.weather === "clear" || R() < 0.35 ? (remix && R() < 0.3 ? pick(R, ["rain", "snow", "dust"] as Weather[]) : "clear") : city.weather;
  const name = `The ${pick(R, ADJ)} ${pick(R, NOUN)}`;
  const code = `${city.id.slice(0, 3).toUpperCase()}-${String(n).padStart(4, "0")}`;
  // jobs: 7 at the start, 13 late, and a showdown
  const count = Math.min(13, 6 + Math.round(k * 7) + (local % 10 === 9 ? 1 : 0) + (n === 1 ? 0 : 1));
  const pool = kindsFor(n);
  const list: PhaseKind[] = [];
  let deck: PhaseKind[] = [];
  while (list.length < count) {
    if (!deck.length) deck = shuffle(R, [...pool, "luggage", "terminal", "pirates"]);
    const kd = deck.pop()!;
    if (list.length && list[list.length - 1] === kd) { deck.unshift(kd); if (deck.length === 1) deck = []; continue; }
    list.push(kd);
  }
  if (n === 1) { list[0] = "luggage"; list[1] = "terminal"; list[2] = "pirates"; list[3] = "express"; }
  const phases: PhasePlan[] = [];
  const gangK = Math.min(1.6, k);
  const dOrder = shuffle(R, [0, 1, 2, 3, 4, 5]);
  list.push("boss");
  list.forEach((kind, i) => {
    const pr = rng(seed + i * 977 + 13);
    const late = i / list.length; // later jobs of a stage are a little harder
    const heat = 1 + gangK * 2.2 + late * 0.35 + (remix ? 0.4 : 0);
    const district = dOrder[i % 6];
    const rival = pick(pr, RIVAL);
    const lt = pick(pr, LIEUT);
    let goal = 1, hp = 0, time = 0, air = 0, target = "";
    const stars = 0;
    switch (kind) {
      // big jobs: three to five minutes each at the start, longer later on
      case "drift": goal = Math.round((2400 + gangK * 3600 + late * 500) / 50) * 50; break;
      case "express": goal = 22 + Math.round(gangK * 22); time = 46; break;
      case "trap": goal = 9 + Math.round(gangK * 8); break;
      case "rush": goal = Math.round(26 + gangK * 40 + late * 6); break;
      case "pirates": goal = Math.round(36 + gangK * 56 + late * 10); break;
      case "chase": goal = 3 + Math.round(gangK * 2.5); hp = Math.round(1100 * (1 + gangK * 3.2) * (0.9 + late * 0.3)); target = rival; break;
      case "convoy": goal = 6 + Math.round(gangK * 6); hp = Math.round(520 * (1 + gangK * 2.4)); target = `${gangCity.gang} convoy`; break;
      case "terminal": goal = Math.round((10000 + gangK * 12000 + late * 1500) / 100) * 100; break;
      case "luggage": goal = 40 + Math.round(gangK * 40); break;
      case "drones": goal = 16 + Math.round(gangK * 22); air = 2 + Math.round(gangK * 4); break;
      case "train": goal = 5 + Math.round(gangK * 5); hp = Math.round(900 * (1 + gangK * 2.6)); target = `${gangCity.gang} sky train`; break;
      case "boss": goal = 1; hp = Math.round(22000 * (1 + gangK * 4) * (remix ? 1.2 : 1)); target = gangCity.bossName; break;
    }
    const lieutenant = kind !== "boss" && kind !== "express" && kind !== "trap" && kind !== "rush" && kind !== "train" && kind !== "drift" && (i % 3 === 2 || pr() < 0.25 + gangK * 0.2);
    const title = kind === "chase" ? `${KIND_TITLE[kind]}: ${rival}` : kind === "boss" ? `${KIND_TITLE[kind]}: ${gangCity.bossName}` : lieutenant ? `${KIND_TITLE[kind]} · ${lt}` : KIND_TITLE[kind];
    phases.push({
      kind, title, hint: KIND_HINT[kind], district, districtName: city.districts[district], goal, seed: seed + i * 7919, hp, time, air, target, stars,
      gang: Math.min(22, Math.round(5 + gangK * 11 + late * 2)), every: Math.max(0.9, 3.4 - gangK * 1.6 - late * 0.4), heat, lieutenant: lieutenant ? (true as boolean) : false,
    });
    if (lieutenant) phases[phases.length - 1].target = lt;
  });
  return { n, city, cityIndex, remix, name, code, mood, weather, phases, boss: { name: gangCity.bossName, hp: phases[phases.length - 1].hp }, seed, k, gangName: gangCity.gang, gangCity };
}
