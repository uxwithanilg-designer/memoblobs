// Route Rumble's stage planner. Every stage is a named run in one of the twelve cities: a run of jobs (phases) in
// different districts — routes with stops, express lines, parking, rush hour, rescues, luggage and fights with the
// road pirates — and, last, a showdown with the pirate boss's war machine. 12 cities x 100 stages = 1200 designed
// stages; after that, remix runs mix the cities, times of day, weather and crews and never end. Everything grows
// slowly: more jobs, more stops, bigger goals, more pirates at once, tougher bosses.
import { CITIES, DESIGNED_STAGES, STAGES_PER_CITY, type City, type Mood, type Weather } from "./cities";
import { hash2, pick, rng, shuffle } from "./rng";

export type PhaseKind = "route" | "express" | "park" | "rush" | "pirates" | "chase" | "convoy" | "terminal" | "luggage" | "drones" | "train" | "rescue" | "boss";
export const KIND_TITLE: Record<PhaseKind, string> = {
  route: "City Route", express: "Express Line", park: "Precision Parking", rush: "Rush Hour", pirates: "Road Pirates", chase: "Catch the Thief",
  convoy: "Pirate Convoy", terminal: "Hold the Terminal", luggage: "Lost Luggage", drones: "Drone Swarm", train: "Runaway Train", rescue: "Breakdown Rescue", boss: "Showdown",
};
export const KIND_HINT: Record<PhaseKind, string> = {
  route: "Stop at every glowing bus stop and wait while the passengers climb aboard",
  express: "Race the express line through the gates before the timetable runs out",
  park: "Back the bus into the marked bay, straight and slow",
  rush: "Weave through rush-hour traffic: near misses earn points, crashes cost them",
  pirates: "Road pirates are raiding the route: wreck their cars",
  chase: "A pirate stole the day's fares: run their getaway car down",
  convoy: "Blow up every armored truck in the pirate convoy",
  terminal: "Keep the pirates away from the bus terminal",
  luggage: "Pick up the suitcases that fell off the airport shuttle",
  drones: "Shoot the pirate drones and choppers out of the sky",
  train: "Pirates hijacked the sky train: blow its wagons off the rails",
  rescue: "Pick up stranded passengers from broken-down buses and bring them to the station",
  boss: "Take down the pirate boss's war machine",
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

const ADJ = ["Morning", "Sunrise", "Golden", "Silver", "Crosstown", "Express", "Harbor", "Downtown", "Uptown", "Riverside", "Midnight", "Rainy", "Lucky", "Rapid", "Scenic", "Grand", "Rolling", "Breezy", "Coastal", "Thunder", "Velvet", "Electric", "Sunset", "Frosty", "Blue", "Crimson", "Jade", "Copper", "Royal", "Wild"];
const NOUN = ["Loop", "Line", "Shuttle", "Commute", "Run", "Route", "Detour", "Transfer", "Crossing", "Circuit", "Express", "Ride", "Rush", "Journey", "Getaway", "Highway", "Connection", "Timetable", "Terminus", "Junction", "Roundabout", "Turnpike", "Boulevard", "Parade", "Rally", "Rumble", "Showdown", "Breakout", "Marathon", "Voyage"];
export const RIVAL = ["Fare Dodger Finn", "Slippery Sal", "Captain Cog", "Ticket Tess", "The Weasel", "Nitro Nell", "Fast Freddie", "Big Biscuit", "Smoky Joe", "Quick Kit", "Velvet Vic", "Turbo Tara", "Sly Simon", "Crash Carter", "Diesel Dot", "Rocket Rae", "Snake Eyes", "Wheels Walsh", "Jumpin' Jo", "Ace Malone"];
const LIEUT = ["Brick", "Rusty", "Boomer", "Ox", "Dozer", "Spike", "Bruno", "Hatchet", "Crank", "Moose"];

export const stageLabel = (n: number) => (n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`);

/** how far through the game a stage is, 0 → 1 over the designed stages, then still growing slowly in remixes */
export function stageK(n: number) { return n <= DESIGNED_STAGES ? (n - 1) / (DESIGNED_STAGES - 1) : 1 + (n - DESIGNED_STAGES) / 600; }

const KINDS: PhaseKind[] = ["route", "express", "park", "rush", "pirates", "chase", "convoy", "terminal", "luggage", "drones", "train", "rescue"];
/** kinds that unlock as the game goes on (the first stages teach the basics) */
function kindsFor(n: number): PhaseKind[] {
  if (n <= 1) return ["route", "rush", "pirates", "luggage", "park"];
  if (n <= 3) return ["route", "rush", "pirates", "luggage", "park", "express", "chase", "rescue"];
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
    if (!deck.length) deck = shuffle(R, [...pool, "route", "pirates"]);
    const kd = deck.pop()!;
    if (list.length && list[list.length - 1] === kd) { deck.unshift(kd); if (deck.length === 1) deck = []; continue; }
    list.push(kd);
  }
  if (n === 1) { list[0] = "route"; list[1] = "rush"; list[2] = "pirates"; }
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
      case "route": goal = 6 + Math.round(gangK * 6); break;
      case "express": goal = 22 + Math.round(gangK * 22); time = 46; break;
      case "park": goal = 3 + Math.round(gangK * 2.5); break;
      case "rush": goal = Math.round(26 + gangK * 40 + late * 6); break;
      case "pirates": goal = Math.round(36 + gangK * 56 + late * 10); break;
      case "chase": goal = 3 + Math.round(gangK * 2.5); hp = Math.round(1100 * (1 + gangK * 3.2) * (0.9 + late * 0.3)); target = rival; break;
      case "convoy": goal = 6 + Math.round(gangK * 6); hp = Math.round(520 * (1 + gangK * 2.4)); target = `${gangCity.gang} convoy`; break;
      case "terminal": goal = Math.round(200 + gangK * 200); hp = Math.round(2200 * (1 + gangK * 1.5)); break;
      case "luggage": goal = 26 + Math.round(gangK * 30); break;
      case "drones": goal = 16 + Math.round(gangK * 22); air = 2 + Math.round(gangK * 4); break;
      case "train": goal = 5 + Math.round(gangK * 5); hp = Math.round(900 * (1 + gangK * 2.6)); target = `${gangCity.gang} sky train`; break;
      case "rescue": goal = 4 + Math.round(gangK * 3); break;
      case "boss": goal = 1; hp = Math.round(22000 * (1 + gangK * 4) * (remix ? 1.2 : 1)); target = gangCity.bossName; break;
    }
    const lieutenant = kind !== "boss" && kind !== "express" && kind !== "park" && kind !== "rush" && kind !== "train" && kind !== "route" && kind !== "rescue" && (i % 3 === 2 || pr() < 0.25 + gangK * 0.2);
    const title = kind === "chase" ? `${KIND_TITLE[kind]}: ${rival}` : kind === "boss" ? `${KIND_TITLE[kind]}: ${gangCity.bossName}` : lieutenant ? `${KIND_TITLE[kind]} · ${lt}` : KIND_TITLE[kind];
    phases.push({
      kind, title, hint: KIND_HINT[kind], district, districtName: city.districts[district], goal, seed: seed + i * 7919, hp, time, air, target, stars,
      gang: Math.min(22, Math.round(5 + gangK * 11 + late * 2)), every: Math.max(0.9, 3.4 - gangK * 1.6 - late * 0.4), heat, lieutenant: lieutenant ? (true as boolean) : false,
    });
    if (lieutenant) phases[phases.length - 1].target = lt;
  });
  return { n, city, cityIndex, remix, name, code, mood, weather, phases, boss: { name: gangCity.bossName, hp: phases[phases.length - 1].hp }, seed, k, gangName: gangCity.gang, gangCity };
}
