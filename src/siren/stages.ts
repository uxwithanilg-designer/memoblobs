// Siren Strike's stage planner. Every stage is a named operation in one of the twelve cities: a run of missions
// (phases) in different districts and, last, a showdown with the city gang's boss vehicle. 12 cities x 100 stages =
// 1200 designed stages; after that, remix operations mix the cities, times of day, weather and gangs and never end.
// Everything grows slowly: more phases, bigger goals, more gang cars at once, tougher bosses.
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, type City, type Mood, type Weather } from "./cities";
import { hash2, pick, rng, shuffle } from "./rng";

export type PhaseKind = "sweep" | "pursuit" | "convoy" | "rescue" | "response" | "defend" | "raid" | "evidence" | "defuse" | "air" | "boss";
export const KIND_TITLE: Record<PhaseKind, string> = {
  sweep: "Gang Sweep", pursuit: "Hot Pursuit", convoy: "Armored Convoy", rescue: "Hostage Run", response: "Code Three", defend: "Hold the Line",
  raid: "Hideout Raid", evidence: "Evidence Sweep", defuse: "Bomb Squad", air: "Air Raid", boss: "Showdown",
};
export const KIND_HINT: Record<PhaseKind, string> = {
  sweep: "Wreck the gang cars roaming the district",
  pursuit: "Chase the getaway car and wreck it",
  convoy: "Stop every armored truck in the convoy",
  rescue: "Pick up the hostages and drive them to the safe zone",
  response: "Race through the call-out rings before time runs out",
  defend: "Keep the gang off the vault until the alarm stops",
  raid: "Blow up the gang's hideouts, guns and stashes",
  evidence: "Grab the evidence cases before the gang does",
  defuse: "Park on each bomb to defuse it before it blows",
  air: "Shoot the gang's choppers and drones out of the sky",
  boss: "Take down the gang boss",
};
export interface PhasePlan {
  kind: PhaseKind; title: string; hint: string; district: number; districtName: string; goal: number; seed: number;
  /** most gang cars on the streets at once, seconds between them, how hard they hit */
  gang: number; every: number; heat: number; hp: number; target: string; time: number; lieutenant: boolean; air: number;
}
export interface StagePlan {
  n: number; city: City; cityIndex: number; remix: boolean; name: string; code: string; mood: Mood; weather: Weather;
  phases: PhasePlan[]; boss: { name: string; hp: number }; seed: number; k: number; gangName: string;
  /** whose gang runs the streets: the city's own, or in remixes another city's */
  gangCity: City;
}

const ADJ = ["Iron", "Midnight", "Silver", "Thunder", "Crimson", "Velvet", "Steel", "Neon", "Shadow", "Golden", "Rapid", "Silent", "Burning", "Frozen", "Copper", "Cobalt", "Savage", "Electric", "Phantom", "Stone", "Blue", "Scarlet", "Night", "Wild", "Black", "Diamond", "Storm", "Royal", "Rogue", "Lucky"];
const NOUN = ["Hound", "Viper", "Falcon", "Hammer", "Lantern", "Anchor", "Comet", "Tiger", "Siren", "Compass", "Fortress", "Jackal", "Arrow", "Bulldog", "Mirage", "Raven", "Rattler", "Sentinel", "Cobra", "Engine", "Vault", "Harpoon", "Wolf", "Blade", "Trident", "Badger", "Whistle", "Spark", "Mustang", "Kraken"];
export const SUSPECT = ["Red Fang", "Slick Rico", "Two-Tone Tess", "Gearbox", "Lucky Lou", "The Weasel", "Nitro Nina", "Fast Eddie", "Big Biscuit", "Smoky Joe", "Quick Kit", "Velvet Vince", "Turbo Tara", "Mad Max Mallow", "Sly Sal", "Crash Carter", "Diesel Dee", "Rocket Ray", "Snake Eyes", "Wheels Walsh"];
const LIEUT = ["Brick", "Rusty", "Boomer", "Ox", "Tank", "Spike", "Dozer", "Bruno", "Hatchet", "Crank"];

export const stageLabel = (n: number) => (n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`);

/** how far through the game a stage is, 0 → 1 over the designed stages, then still growing slowly in remixes */
export function stageK(n: number) { return n <= DESIGNED_STAGES ? (n - 1) / (DESIGNED_STAGES - 1) : 1 + (n - DESIGNED_STAGES) / 600; }

const KINDS: PhaseKind[] = ["sweep", "pursuit", "convoy", "rescue", "response", "defend", "raid", "evidence", "defuse", "air"];
/** kinds that unlock as the game goes on (the first stages teach the basics) */
function kindsFor(n: number): PhaseKind[] {
  if (n <= 1) return ["sweep", "pursuit", "evidence", "rescue", "raid"];
  if (n <= 3) return ["sweep", "pursuit", "evidence", "rescue", "raid", "response", "convoy"];
  return KINDS;
}

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED_STAGES;
  const seed = Math.floor(hash2(n, 7771) * 1e9);
  const R = rng(seed);
  const cityIndex = remix ? Math.floor(hash2(n, 31) * CITIES.length) : Math.floor((n - 1) / STAGES_PER_CITY);
  const city = CITIES[cityIndex];
  const gangCity = remix && hash2(n, 77) < 0.6 ? CITIES[Math.floor(hash2(n, 78) * CITIES.length)] : city;
  const local = remix ? 50 + Math.floor(hash2(n, 5) * 50) : (n - 1) % STAGES_PER_CITY;
  const k = stageK(n);
  // the time of day: the city's own moods in turn, remixes take any
  const moods = remix ? (["day", "sunset", "night", "dawn", "storm"] as Mood[]) : city.moods;
  const mood = n === 1 ? "day" : moods[(local + Math.floor(R() * 2)) % moods.length];
  const weather: Weather = mood === "storm" ? "rain" : city.weather === "clear" || R() < 0.35 ? (remix && R() < 0.3 ? pick(R, ["rain", "snow", "dust"] as Weather[]) : "clear") : city.weather;
  const name = `Operation ${pick(R, ADJ)} ${pick(R, NOUN)}`;
  const code = `${city.id.slice(0, 3).toUpperCase()}-${String(n).padStart(4, "0")}`;
  // phases: 7 at the start, 13 late, and a showdown
  const count = Math.min(13, 6 + Math.round(k * 7) + (local % 10 === 9 ? 1 : 0) + (n === 1 ? 0 : 1));
  const pool = kindsFor(n);
  const list: PhaseKind[] = [];
  let deck: PhaseKind[] = [];
  while (list.length < count) {
    if (!deck.length) deck = shuffle(R, [...pool, "sweep", "pursuit"]);
    const kd = deck.pop()!;
    if (list.length && list[list.length - 1] === kd) { deck.unshift(kd); if (deck.length === 1) deck = []; continue; }
    list.push(kd);
  }
  if (n === 1) { list[0] = "sweep"; list[1] = "pursuit"; }
  const phases: PhasePlan[] = [];
  const gangK = Math.min(1.6, k);
  const dOrder = shuffle(R, [0, 1, 2, 3, 4, 5]);
  list.push("boss");
  list.forEach((kind, i) => {
    const pr = rng(seed + i * 977 + 13);
    const late = i / list.length; // later phases of a stage are a little harder
    const heat = 1 + gangK * 2.2 + late * 0.35 + (remix ? 0.4 : 0);
    const district = dOrder[i % 6];
    const suspect = pick(pr, SUSPECT);
    const lt = pick(pr, LIEUT);
    let goal = 1, hp = 0, time = 0, air = 0, target = "";
    switch (kind) {
      // big missions: three to five minutes each at the start, longer later on
      case "sweep": goal = Math.round(48 + gangK * 70 + late * 12); break;
      case "pursuit": goal = 3 + Math.round(gangK * 2.5); hp = Math.round(1100 * (1 + gangK * 3.2) * (0.9 + late * 0.3)); target = suspect; break;
      case "convoy": goal = 7 + Math.round(gangK * 6); hp = Math.round(520 * (1 + gangK * 2.4)); target = `${gangCity.gang} convoy`; break;
      case "rescue": goal = 12 + Math.round(gangK * 14); break;
      case "response": goal = 26 + Math.round(gangK * 24); time = 42; break;
      case "defend": goal = Math.round(260 + gangK * 230); hp = Math.round(1800 * (1 + gangK * 1.5)); break;
      case "raid": goal = 16 + Math.round(gangK * 18); hp = Math.round(360 * (1 + gangK * 2.2)); break;
      case "evidence": goal = 32 + Math.round(gangK * 36); break;
      case "defuse": goal = 9 + Math.round(gangK * 10); time = 70; break;
      case "air": goal = 20 + Math.round(gangK * 26); air = 2 + Math.round(gangK * 4); break;
      case "boss": goal = 1; hp = Math.round(16000 * (1 + gangK * 4) * (remix ? 1.2 : 1)); target = gangCity.bossName; break;
    }
    const lieutenant = kind !== "boss" && kind !== "response" && (i % 3 === 2 || pr() < 0.25 + gangK * 0.2);
    const title = kind === "pursuit" ? `${KIND_TITLE[kind]}: ${suspect}` : kind === "boss" ? `${KIND_TITLE[kind]}: ${gangCity.bossName}` : lieutenant ? `${KIND_TITLE[kind]} · ${lt}` : KIND_TITLE[kind];
    phases.push({
      kind, title, hint: KIND_HINT[kind], district, districtName: city.districts[district], goal, seed: seed + i * 7919, hp, time, air, target,
      gang: Math.min(22, Math.round(5 + gangK * 11 + late * 2)), every: Math.max(0.9, 3.4 - gangK * 1.6 - late * 0.4), heat, lieutenant: lieutenant ? (true as boolean) : false,
    });
    if (lieutenant) phases[phases.length - 1].target = lt;
  });
  return { n, city, cityIndex, remix, name, code, mood, weather, phases, boss: { name: gangCity.bossName, hp: phases[phases.length - 1].hp }, seed, k, gangName: gangCity.gang, gangCity };
}
