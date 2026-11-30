// The stages of Runaway Toy Express: 1200 designed runs (twelve regions × 100), then remix runs that never end. Every
// stage is a named run ("The Copper Coyote Flyer") made of legs — one long train each, named after a place on the line
// ("Leg 3 · Buzzard Bluff"), each with its own set piece (open country, a canyon, a trestle over a gorge, a tunnel,
// a town, a crane yard, a stampede, a storm) and the last one a showdown with one of Rustbucket Rex's clockwork
// outlaws. Between legs Rivet rides a zip line to the next train; the light moves from morning towards night as the
// run goes on. A stage runs about 20 minutes at the start and past 35 later on; there is no clock on screen.
import { DESIGNED_STAGES, REGIONS, STAGES_PER_REGION, regionOf, type RegionId, type TimeOfDay } from "./regions";

export type SetKind = "plains" | "canyon" | "bridge" | "tunnel" | "town" | "yard" | "stampede" | "storm" | "showdown";
export interface LegPlan { no: number; name: string; set: SetKind; region: RegionId; cars: number; time: TimeOfDay; seed: number }
export interface BossPlan { name: string; title: string; hp: number; color: string }
export interface StagePlan {
  n: number; codename: string; region: RegionId; local: number; remix: boolean;
  legs: LegPlan[];
  /** 0 → 1 over the 1200 stages */
  d: number;
  /** Rivet's running speed and the train's (m/s) */
  run: number; train: number;
  boss: BossPlan;
}

export const SET_NAME: Record<SetKind, string> = {
  plains: "Open country", canyon: "Canyon run", bridge: "High trestle", tunnel: "Tunnel run", town: "Through town",
  yard: "Crane yard", stampede: "Stampede", storm: "Storm run", showdown: "Showdown",
};
export const SET_HINT: Record<SetKind, string> = {
  plains: "Run for the engine — jump, slide, switch lanes",
  canyon: "Falling rocks — watch for their shadows",
  bridge: "Mind the gaps between the cars!",
  tunnel: "Dark ahead — duck the low beams",
  town: "Water spouts and signals — slide under",
  yard: "Swinging cranes — time your run",
  stampede: "Bouncing cattle cars — dodge the cows",
  storm: "Lightning strikes the glowing lanes",
  showdown: "Catch the outlaw — grab the lassos!",
};

// ---------------------------------------------------------------- names
const ADJ = ["Copper", "Dusty", "Midnight", "Golden", "Rusty", "Thunder", "Silver", "Crimson", "Lucky", "Rattling", "Howling", "Blazing", "Tin", "Velvet", "Wild", "Lonesome", "Jingle", "Iron", "Whistling", "Sunset", "Clockwork", "Dandy", "Rowdy", "Gilded", "Steamy", "Painted", "Prickly", "Moonlit", "Brass", "Candy", "Frosty", "Bayou", "Sapphire", "Calico", "Stormy", "Buttercup", "Rambling", "Rocket", "Peppermint", "Sidewinder"];
const NOUN = ["Coyote", "Comet", "Mustang", "Rattler", "Buzzard", "Bison", "Spur", "Lasso", "Horseshoe", "Cactus", "Nugget", "Lantern", "Firefly", "Tumbleweed", "Starlight", "Jackrabbit", "Gizmo", "Whistle", "Wagon", "Bandana", "Boomerang", "Sparrow", "Thimble", "Banjo", "Kettle", "Marble", "Pinwheel", "Yo-Yo", "Tin Star", "Moonbeam", "Prairie Dog", "Roadrunner", "Gopher", "Mule", "Hummingbird", "Cog", "Teapot", "Rocking Horse", "Jack-in-the-Box", "Pocket Watch"];
const TRAIN = ["Express", "Flyer", "Special", "Limited", "Rattler", "Runner", "Rocket", "Mail", "Zephyr", "Line"];
const BOSSES: BossPlan[] = [
  { name: "Sprocket Sam", title: "the wind-up bandit", hp: 3, color: "#8A6A3A" },
  { name: "Tin Can Tex", title: "the rolling outlaw", hp: 3, color: "#8A98AA" },
  { name: "Gearjaw Gus", title: "the chomping crook", hp: 4, color: "#6A7A4A" },
  { name: "Lady Ratchet", title: "the clockwork queen of the rails", hp: 4, color: "#8A3A6A" },
  { name: "Boilerplate Bill", title: "the steam-belching brute", hp: 4, color: "#5A5A6A" },
  { name: "Cogsworth Kid", title: "the fastest gears in the west", hp: 3, color: "#A85A2A" },
];
const REX: BossPlan = { name: "Rustbucket Rex", title: "boss of the Clockwork Gang", hp: 5, color: "#A84A2A" };

const hash = (n: number) => { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; };
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
const pick = <T,>(r: () => number, a: readonly T[]) => a[Math.floor(r() * a.length)];

/** a codename no other stage in the first 16 000 shares */
export function codenameOf(n: number) {
  const i = (n * 7919 + 13) % (ADJ.length * NOUN.length * TRAIN.length);
  const a = ADJ[i % ADJ.length], b = NOUN[Math.floor(i / ADJ.length) % NOUN.length], c = TRAIN[Math.floor(i / (ADJ.length * NOUN.length)) % TRAIN.length];
  return `The ${a} ${b} ${c}`;
}

const TIMES: TimeOfDay[] = ["morning", "noon", "golden", "dusk", "night"];
const MID_SETS: SetKind[] = ["canyon", "bridge", "tunnel", "town", "yard", "stampede", "storm", "plains"];
// which set pieces a region leans on (repeats = more often)
const LEAN: Partial<Record<RegionId, SetKind[]>> = {
  mesa: ["canyon", "canyon", "bridge", "town"], saguaro: ["town", "stampede", "plains"], gulch: ["tunnel", "bridge", "yard", "yard"],
  frost: ["tunnel", "bridge", "storm"], bayou: ["bridge", "storm", "town"], prairie: ["storm", "stampede", "stampede"],
  playroom: ["yard", "town", "bridge"], ember: ["canyon", "tunnel", "bridge"], crystal: ["tunnel", "tunnel", "canyon"],
  moon: ["canyon", "stampede", "town"], candy: ["town", "bridge", "yard"], clockwork: ["yard", "yard", "tunnel", "storm"],
};

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED_STAGES;
  const r = rng(hash(n) ^ 0x5eed);
  const ri = remix ? hash(n * 31) % REGIONS.length : Math.floor((n - 1) / STAGES_PER_REGION);
  const region = REGIONS[ri].id;
  // a remix borrows a second region for every other leg, so it never looks like a stage you've run
  const blend = remix ? REGIONS[(ri + 1 + (hash(n * 17) % (REGIONS.length - 1))) % REGIONS.length].id : null;
  const local = remix ? ((n - DESIGNED_STAGES - 1) % STAGES_PER_REGION) + 1 : ((n - 1) % STAGES_PER_REGION) + 1;
  const d = remix ? Math.min(1, 0.92 + ((n - DESIGNED_STAGES) % 40) * 0.002) : Math.min(1, (n - 1) / (DESIGNED_STAGES - 1));
  const legsN = 8 + Math.round(d * 7) + (r() < 0.3 ? 1 : 0);
  const sets: SetKind[] = ["plains"];
  const lean = LEAN[region] ?? [];
  // every run gets a bridge and a tunnel somewhere in the middle; the rest from the region's favourites and the bag
  const must: SetKind[] = ["bridge", "tunnel"];
  for (let i = 1; i < legsN - 1; i++) {
    let s: SetKind;
    let tries = 0;
    do { s = must.length && r() < 0.4 ? must.shift()! : r() < 0.45 && lean.length ? pick(r, lean) : pick(r, MID_SETS); tries++; } while ((s === sets[i - 1] || (i < 2 && s === "storm")) && tries < 12);
    sets.push(s);
  }
  for (const m of must) sets.splice(Math.max(1, Math.min(sets.length - 1, 2 + Math.floor(r() * (sets.length - 2)))), 0, m);
  while (sets.length > legsN - 1) sets.splice(1 + Math.floor(r() * (sets.length - 2)), 1);
  sets.push("showdown");
  // the light: a run starts in the morning (or at noon) and runs towards dusk or night
  const t0 = r() < 0.7 ? 0 : 1, t1 = Math.min(4, t0 + 2 + Math.floor(r() * 2.6));
  const places = [...regionOf(region).places];
  const off = Math.floor(r() * places.length);
  const legs: LegPlan[] = sets.map((set, i) => {
    const reg = blend && i % 2 === 1 ? blend : region;
    const pl = regionOf(reg).places;
    const name = set === "showdown" ? "The Locomotive" : reg === region ? places[(off + i) % places.length] : pl[(off + i * 3) % pl.length];
    const time = TIMES[Math.round(t0 + (t1 - t0) * (i / Math.max(1, sets.length - 1)))];
    const cars = set === "showdown" ? Math.round(60 + d * 30) : Math.round(92 + d * 45 + (r() - 0.5) * 14);
    return { no: i + 1, name, set, region: reg, cars, time, seed: hash(n * 101 + i * 7 + 3) };
  });
  const boss = n % 10 === 0 || (!remix && local === STAGES_PER_REGION) ? { ...REX, hp: REX.hp + Math.round(d * 3) } : (() => { const b = BOSSES[hash(n * 13) % BOSSES.length]; return { ...b, hp: b.hp + Math.round(d * 3) }; })();
  return { n, codename: codenameOf(n), region, local, remix, legs, d, run: 10.5 + d * 4.5, train: 15 + d * 8, boss };
}

/** where the stage runs, for cards and banners */
export const whereOf = (p: StagePlan) => p.remix ? `Remix run · ${regionOf(p.region).name}` : `${regionOf(p.region).name} · stage ${p.local} of ${STAGES_PER_REGION}`;
