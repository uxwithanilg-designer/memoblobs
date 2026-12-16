// Tankjack City's stage planner. Every stage is a named heist in one of the twelve cities: a run of jobs (phases) in
// different districts and, last, a showdown with the rival crew's boss war machine. 12 cities x 100 stages = 1200
// designed stages; after that, remix heists mix the cities, times of day, weather and crews and never end.
// Everything grows slowly: more jobs, bigger goals, more rivals and police at once, tougher bosses.
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, type City, type Mood, type Weather } from "./cities";
import { hash2, pick, rng, shuffle } from "./rng";

export type PhaseKind = "boost" | "street" | "chase" | "convoy" | "rings" | "defend" | "tankraid" | "cash" | "air" | "heat" | "rail" | "smash" | "boss";
export const KIND_TITLE: Record<PhaseKind, string> = {
  boost: "Hot Wheels", street: "Street War", chase: "Payback Chase", convoy: "Armored Convoy", rings: "Joyride", defend: "Hold the Garage",
  tankraid: "Tank Raid", cash: "Cash Grab", air: "Chopper Hunt", heat: "Heat Wave", rail: "Rail Heist", smash: "Wrecking Spree", boss: "Showdown",
};
export const KIND_HINT: Record<PhaseKind, string> = {
  boost: "Steal the marked cars and drive them to the chop shop",
  street: "Wreck the rival crew's cars roaming the district",
  chase: "Run down the rival's getaway car and wreck it",
  convoy: "Blow up every armored truck in the convoy",
  rings: "Race through the rings before the clock runs out",
  defend: "Keep the rival crew away from your garage",
  tankraid: "Steal a tank from the army depot and flatten the hideouts",
  cash: "Grab the cash bags before the rival crew does",
  air: "Shoot the police choppers and drones out of the sky",
  heat: "The whole city is after you: survive the heat",
  rail: "Catch the armored train and blow up its wagons",
  smash: "Cause havoc: smash cars, lamps, signs and anything in your way",
  boss: "Take down the rival boss's war machine",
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

const ADJ = ["Velvet", "Midnight", "Chrome", "Thunder", "Crimson", "Golden", "Steel", "Neon", "Shadow", "Diamond", "Rapid", "Silent", "Burning", "Frozen", "Copper", "Cobalt", "Savage", "Electric", "Phantom", "Rolling", "Blue", "Scarlet", "Wild", "Lucky", "Iron", "Royal", "Rogue", "Turbo", "Smoking", "Jade"];
const NOUN = ["Jackpot", "Getaway", "Payday", "Heist", "Hustle", "Joyride", "Score", "Takeover", "Breakout", "Shakedown", "Switcheroo", "Rumble", "Showdown", "Blitz", "Stampede", "Riot", "Caper", "Gambit", "Grab", "Run", "Bash", "Racket", "Stunt", "Swindle", "Burnout", "Crash", "Rampage", "Ruckus", "Mayhem", "Spree"];
export const RIVAL = ["Slick Rico", "Two-Tone Tess", "Gearbox", "Lucky Lou", "The Weasel", "Nitro Nina", "Fast Eddie", "Big Biscuit", "Smoky Joe", "Quick Kit", "Velvet Vince", "Turbo Tara", "Sly Sal", "Crash Carter", "Diesel Dee", "Rocket Ray", "Snake Eyes", "Wheels Walsh", "Jumpin' Jo", "Ace Malone"];
const LIEUT = ["Brick", "Rusty", "Boomer", "Ox", "Dozer", "Spike", "Bruno", "Hatchet", "Crank", "Moose"];

export const stageLabel = (n: number) => (n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`);

/** how far through the game a stage is, 0 → 1 over the designed stages, then still growing slowly in remixes */
export function stageK(n: number) { return n <= DESIGNED_STAGES ? (n - 1) / (DESIGNED_STAGES - 1) : 1 + (n - DESIGNED_STAGES) / 600; }

const KINDS: PhaseKind[] = ["boost", "street", "chase", "convoy", "rings", "defend", "tankraid", "cash", "air", "heat", "rail", "smash"];
/** kinds that unlock as the game goes on (the first stages teach the basics) */
function kindsFor(n: number): PhaseKind[] {
  if (n <= 1) return ["boost", "street", "smash", "cash", "tankraid"];
  if (n <= 3) return ["boost", "street", "smash", "cash", "tankraid", "chase", "rings", "heat"];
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
  // the time of day: the city's own moods in turn, remixes take any
  const moods = remix ? (["day", "sunset", "night", "dawn", "storm"] as Mood[]) : city.moods;
  const mood = n === 1 ? "day" : moods[(local + Math.floor(R() * 2)) % moods.length];
  const weather: Weather = mood === "storm" ? "rain" : city.weather === "clear" || R() < 0.35 ? (remix && R() < 0.3 ? pick(R, ["rain", "snow", "dust"] as Weather[]) : "clear") : city.weather;
  const name = `The ${pick(R, ADJ)} ${pick(R, NOUN)}`;
  const code = `${city.id.slice(0, 3).toUpperCase()}-${String(n).padStart(4, "0")}`;
  // jobs: 7 at the start, 13 late, and a showdown
  const count = Math.min(13, 6 + Math.round(k * 7) + (local % 10 === 9 ? 1 : 0) + (n === 1 ? 0 : 1));
  const pool = kindsFor(n);
  const list: PhaseKind[] = [];
  let deck: PhaseKind[] = [];
  while (list.length < count) {
    if (!deck.length) deck = shuffle(R, [...pool, "boost", "street"]);
    const kd = deck.pop()!;
    if (list.length && list[list.length - 1] === kd) { deck.unshift(kd); if (deck.length === 1) deck = []; continue; }
    list.push(kd);
  }
  if (n === 1) { list[0] = "boost"; list[1] = "smash"; list[2] = "tankraid"; }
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
    let goal = 1, hp = 0, time = 0, air = 0, target = "", stars = 0;
    switch (kind) {
      // big jobs: three to five minutes each at the start, longer later on
      case "boost": goal = 4 + Math.round(gangK * 4); stars = 1; break;
      case "street": goal = Math.round(44 + gangK * 66 + late * 12); break;
      case "chase": goal = 3 + Math.round(gangK * 2.5); hp = Math.round(1100 * (1 + gangK * 3.2) * (0.9 + late * 0.3)); target = rival; break;
      case "convoy": goal = 7 + Math.round(gangK * 6); hp = Math.round(520 * (1 + gangK * 2.4)); target = `${gangCity.gang} convoy`; break;
      case "rings": goal = 26 + Math.round(gangK * 24); time = 44; break;
      case "defend": goal = Math.round(240 + gangK * 220); hp = Math.round(1800 * (1 + gangK * 1.5)); break;
      case "tankraid": goal = 14 + Math.round(gangK * 16); hp = Math.round(1000 * (1 + gangK * 2.2)); stars = 1; break;
      case "cash": goal = 30 + Math.round(gangK * 34); break;
      case "air": goal = 18 + Math.round(gangK * 24); air = 2 + Math.round(gangK * 4); stars = 2; break;
      case "heat": goal = Math.round(200 + gangK * 160); stars = Math.min(5, 3 + Math.round(gangK * 1.4)); break;
      case "rail": goal = 5 + Math.round(gangK * 5); hp = Math.round(900 * (1 + gangK * 2.6)); target = `${gangCity.gang} armored train`; break;
      case "smash": goal = Math.round(380 + gangK * 440 + late * 50); break;
      case "boss": goal = 1; hp = Math.round(25000 * (1 + gangK * 4) * (remix ? 1.2 : 1)); target = gangCity.bossName; break;
    }
    const lieutenant = kind !== "boss" && kind !== "rings" && kind !== "heat" && kind !== "rail" && (i % 3 === 2 || pr() < 0.25 + gangK * 0.2);
    const title = kind === "chase" ? `${KIND_TITLE[kind]}: ${rival}` : kind === "boss" ? `${KIND_TITLE[kind]}: ${gangCity.bossName}` : lieutenant ? `${KIND_TITLE[kind]} · ${lt}` : KIND_TITLE[kind];
    phases.push({
      kind, title, hint: KIND_HINT[kind], district, districtName: city.districts[district], goal, seed: seed + i * 7919, hp, time, air, target, stars,
      gang: Math.min(22, Math.round(5 + gangK * 11 + late * 2)), every: Math.max(0.9, 3.4 - gangK * 1.6 - late * 0.4), heat, lieutenant: lieutenant ? (true as boolean) : false,
    });
    if (lieutenant) phases[phases.length - 1].target = lt;
  });
  return { n, city, cityIndex, remix, name, code, mood, weather, phases, boss: { name: gangCity.bossName, hp: phases[phases.length - 1].hp }, seed, k, gangName: gangCity.gang, gangCity };
}
