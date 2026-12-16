// Valet Vendetta: the plan of every stage. 1200 designed stages, 100 per district, each an "operation" with a codename
// and a chain of jobs (park, tight squeeze, night sneak, car heist, getaway, rush hour, valet run) ending in a boss
// showdown; stages grow longer and harder through each district and across the city. After stage 1200 the remix
// stages never end: a seeded mix of district, weather, job chain and twists, so no two feel the same. Pure data, so
// the tests can run it in Node.
import { BOSSES, CARS, DESIGNED_STAGES, LANDS, STAGES_PER_LAND, type BossDef, type Body, type Land, type Mission, type Weather } from "./data";

export interface JobPlan {
  mission: Mission; name: string; car: Body; paint: number;
  /** how far (straight line, metres) the bay should be from where the car waits */
  far: number;
  patrols: number; guards: number; chasers: number; timer: number; cars: number;
  /** squeeze jobs: the spare room around the car in the bay (metres), reverse-in, parallel at the curb */
  room: number; reverse: boolean; parallel: boolean;
  coins: number; boss: BossDef | null; tough: number;
}
export interface StagePlan {
  n: number; label: string; name: string; land: Land; landI: number; seed: number; remix: boolean;
  weather: Weather; twist: string; nx: number; nz: number; d: number; jobs: JobPlan[];
}

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; }; }
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length) % a.length];

const ADJ = ["Velvet", "Midnight", "Silent", "Chrome", "Neon", "Crimson", "Golden", "Ghost", "Thunder", "Silver", "Iron", "Copper", "Moonlit", "Electric", "Hidden", "Wild", "Lucky", "Rogue", "Shadow", "Turbo", "Glass", "Cobalt", "Amber", "Jade", "Static", "Hollow", "Rapid", "Quiet"];
const NOUN = ["Shift", "Keys", "Curb", "Lot", "Drop", "Switch", "Hook", "Lane", "Swap", "Spark", "Drift", "Crown", "Run", "Haul", "Ticket", "Garage", "Mirror", "Meter", "Stall", "Gear", "Clutch", "Bumper", "Exit", "Ramp", "Signal", "Gauge", "Valve", "Ignition"];
const PLACES: Record<Land["id"], string[]> = {
  suburb: ["Maple", "Birch Court", "Willow", "Cedar Loop", "Elm Row", "Acorn Way", "Oak Hollow", "Fern Close"],
  downtown: ["Grand Ave", "Ninth Street", "Arc Plaza", "Prism Tower", "Union Block", "Metro Lot", "Sky Bridge", "Vault Row"],
  lantern: ["Red Gate", "Lantern Alley", "Tea House", "Jade Market", "Silk Street", "Moon Bridge", "Koi Court", "Plum Lane"],
  docks: ["Pier 9", "Crane Yard", "Salt Wharf", "Bay 14", "Rope Walk", "Fog Basin", "Anchor Lot", "Tide Gate"],
  motel: ["Cactus Inn", "Route 7", "Mirage Motel", "Dune Diner", "Coyote Lot", "Neon Palms", "Sunset Court", "Mesa Gas"],
  snow: ["Chalet Row", "Ski Lodge", "Pine Hollow", "Ice Rink", "Summit Lot", "Frost Lane", "Cabin Court", "Sled Hill"],
  beach: ["Pier Road", "Palm Drive", "Surf Lot", "Wheel Plaza", "Shell Court", "Tiki Bar", "Coral Way", "Dune Lot"],
  rail: ["Platform 3", "Brick Row", "Signal Yard", "Depot Lane", "Coal Shed", "Switch Lot", "Freight Gate", "Boiler Street"],
  roof: ["Deck 12", "Helipad", "Level 40", "Glass Deck", "Sky Ramp", "Tower Lot", "Spire Deck", "Roof 9"],
  jet: ["Hangar 4", "Gate C", "Cargo Bay", "Runway 2", "Tower Lot", "Fuel Depot", "Apron West", "Terminal Lot"],
  casino: ["Royal Lane", "Jackpot Plaza", "Fountain Court", "Ace Lot", "Diamond Drive", "Lucky 7", "Golden Gate", "High Roller"],
  works: ["Furnace 1", "Slag Row", "Press Yard", "Crusher Gate", "Smelter Lot", "Anvil Lane", "Forge Deck", "Rivet Row"],
};
const JOBWORD: Record<Mission, string[]> = {
  park: ["Drop-off", "Curb Call", "Lot Drop", "Easy Park", "Night Drop", "Bay Run"],
  squeeze: ["Squeeze", "Tight Spot", "Needle Bay", "Inch Job", "Close Shave", "Slot Job"],
  sneak: ["Sneak", "Lights Out", "Quiet Run", "Shadow Drive", "Blind Spot", "Low Profile"],
  heist: ["Heist", "Grab", "Lift", "Snatch-back", "Break-in", "Key Swipe"],
  getaway: ["Getaway", "Burnout", "Chase", "Shake-off", "Hot Wheels", "Breakaway"],
  rush: ["Rush", "Countdown", "Beat the Clock", "Express", "Dash", "Sprint"],
  convoy: ["Valet Run", "Fleet Job", "Lot Swap", "Car Shuffle", "Big Delivery", "Triple Drop"],
  boss: ["Showdown", "Last Stand", "Takedown"],
};
/** when each job type first shows up */
const UNLOCK: Record<Mission, number> = { park: 1, squeeze: 1, sneak: 3, rush: 4, getaway: 6, heist: 9, convoy: 12, boss: 1 };
const WEIGHT: Record<Mission, number> = { park: 1, squeeze: 1.1, sneak: 1.1, rush: 0.9, getaway: 1.2, heist: 1, convoy: 0.8, boss: 0 };
const TWISTS = ["Rain night", "Foggy night", "Snow flurries", "Ember storm", "Clear night", "Petal wind", "Dust wind", "Glitter night"];
const TWIST_WEATHER: Weather[] = ["rain", "fog", "snow", "embers", "none", "petals", "dust", "sparkle"];

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES;
  const r = rng(n * 7919 + 13);
  const landI = remix ? Math.floor(r() * LANDS.length) : Math.min(LANDS.length - 1, Math.floor((n - 1) / STAGES_PER_LAND));
  const land = LANDS[landI];
  const inLand = remix ? r() : ((n - 1) % STAGES_PER_LAND) / (STAGES_PER_LAND - 1);
  const all = remix ? 1 : (n - 1) / (DESIGNED_STAGES - 1);
  // difficulty: climbs through the district and across the city; the first stages of a district ease you in
  const d = remix ? Math.min(1, 0.75 + r() * 0.25) : Math.min(1, all * 0.6 + inLand * 0.4);
  const extra = remix ? Math.min(3, Math.floor((n - DESIGNED_STAGES) / 300)) : 0;
  let weather: Weather = land.weather, twist = "";
  if (remix) { const t = Math.floor(r() * TWISTS.length); twist = TWISTS[t]; weather = TWIST_WEATHER[t]; }
  else if (n % 7 === 0 && land.weather !== "snow") { weather = land.night ? "rain" : land.weather; }
  const nx = Math.min(6, 4 + Math.floor(d * 2.4) + (remix && r() < 0.4 ? 1 : 0));
  const nz = Math.min(6, 4 + Math.floor(d * 2 + r() * 0.8));
  const count = Math.min(9, (n <= 2 ? 3 : 4) + Math.round(d * 4) + extra);
  const stageN = remix ? 999 : n;
  const pool = (Object.keys(UNLOCK) as Mission[]).filter((m) => m !== "boss" && UNLOCK[m] <= stageN);
  const unlockedCars = CARS.filter((c) => c.unlock <= Math.max(1, remix ? 999 : n));
  const jobs: JobPlan[] = [];
  let last: Mission | "" = "";
  const places = PLACES[land.id];
  for (let i = 0; i < count; i++) {
    let m: Mission;
    if (i === 0) m = n === 1 ? "park" : pick(r, pool.filter((q) => q !== "heist" && q !== "convoy"));
    else if (n === 1) m = i === 1 ? "squeeze" : "park";
    else {
      // a job type the stage hasn't used last time; newly unlocked ones show up more on their first stages
      const opts = pool.filter((q) => q !== last || q === "park");
      let tot = 0; const w = opts.map((q) => { const fresh = stageN - UNLOCK[q] < 4 ? 2.2 : 1; const v = WEIGHT[q] * fresh; tot += v; return v; });
      let x = r() * tot, k = 0; while (k < opts.length - 1 && x > w[k]) { x -= w[k]; k++; }
      m = opts[k];
    }
    last = m;
    const dj = Math.min(1, d + i * 0.02);
    const car = m === "squeeze" && dj < 0.3 ? pick(r, unlockedCars.filter((c) => c.len < 5)).id : pick(r, unlockedCars).id;
    jobs.push({
      mission: m, name: `${pick(r, places)} ${pick(r, JOBWORD[m])}`, car, paint: Math.floor(r() * 1000),
      far: Math.round(55 + dj * 150 + r() * 40 + (m === "rush" ? 40 : 0)),
      patrols: m === "sneak" ? 2 + Math.round(dj * 4) + extra : m === "heist" ? 1 + Math.round(dj * 2) : dj > 0.45 && r() < 0.35 ? 1 : 0,
      guards: m === "heist" ? 2 + Math.round(dj * 4) + extra : 0,
      chasers: m === "getaway" ? 2 + Math.round(dj * 5) + extra : 0,
      timer: 0, cars: m === "convoy" ? 2 + Math.round(dj * 2) : 1,
      room: m === "squeeze" ? Math.max(0.12, 0.45 - dj * 0.33) : 0.7 - dj * 0.2,
      reverse: m === "squeeze" && dj > 0.25 && r() < 0.45, parallel: m === "squeeze" && r() < 0.4,
      coins: Math.round(25 + dj * 45), boss: null, tough: 1 + dj * 1.6 + extra * 0.4,
    });
  }
  // the showdown at the end of every stage: the district's boss machine, tougher as you go
  const B = BOSSES[land.boss], bt = 0.55 + d * 1.2 + extra * 0.35 + (n <= 2 ? -0.25 : 0);
  jobs.push({
    mission: "boss", name: `${B.name} ${pick(r, JOBWORD.boss)}`, car: pick(r, unlockedCars.filter((c) => c.hp >= 100)).id, paint: Math.floor(r() * 1000),
    far: 0, patrols: 0, guards: 0, chasers: 0, timer: 0, cars: 1, room: 0.6, reverse: false, parallel: false,
    coins: Math.round(80 + d * 120), boss: { ...B, hp: Math.round(B.hp * bt) }, tough: 1 + d * 1.6 + extra * 0.4,
  });
  const name = `Operation ${pick(r, ADJ)} ${pick(r, NOUN)}`;
  return { n, label: remix ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`, name, land, landI, seed: n * 101 + 7, remix, weather, twist, nx, nz, d, jobs };
}
