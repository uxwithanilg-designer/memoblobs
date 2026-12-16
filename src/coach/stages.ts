// Cliffhanger Coach: the stage planner. Stage n runs through region (n-1) mod 12 at its own time of day, as a named
// route of legs — Morning Run, Hairpin Pass, Coin Rally, Rascal Ambush, Bridge Run, Rockslide Road, Storm Pass, Rush
// Hour, Night Shuttle, Party Bus — and always ends with a boss chase into the Grand Terminal. Each leg has its own
// stops; the next leg and the next stage start by themselves on the same road. Stages grow longer and wilder: 4 legs
// of ~1.5 km at the start (about nine minutes), 9 legs of ~3.8 km by stage 750+ (about 45 minutes). Past stage 1200
// the remixes shuffle regions, moods and legs forever, so the road never ends.
import { REGIONS, REGION_COUNT, type BossKind, type Mood, type Region } from "./regions";
import { clamp, hash2, pick, rng, shuffle } from "./rng";

export const DESIGNED_STAGES = 1200;
export type LegKind = "run" | "hairpin" | "rally" | "ambush" | "storm" | "night" | "bridge" | "rockslide" | "rush" | "party" | "boss";
export const LEG_INFO: Record<LegKind, { title: string; hint: string; color: string }> = {
  run: { title: "Morning Run", hint: "Pick riders up, drop them at their stops, and take the bends gently", color: "#38E8FF" },
  hairpin: { title: "Hairpin Pass", hint: "Tight bends ahead: brake before each turn, not in it", color: "#FFB02A" },
  rally: { title: "Coin Rally", hint: "Coins line the road: sweep them up without spilling anyone", color: "#FFD23A" },
  ambush: { title: "Rascal Ambush", hint: "Road Rascals are coming! The roof turret fires by itself; bombs drop behind you", color: "#FF5A6A" },
  storm: { title: "Storm Pass", hint: "Slick road and strong gusts: keep it slow and steady", color: "#8AB8FF" },
  night: { title: "Night Shuttle", hint: "Night falls: follow the reflectors and watch for headlights", color: "#B08AFF" },
  bridge: { title: "Bridge Run", hint: "High bridges and side winds: riders sway in the gusts", color: "#5AE0C8" },
  rockslide: { title: "Rockslide Road", hint: "Rocks tumble down: dodge the red rings or blast them", color: "#FF8A4A" },
  rush: { title: "Rush Hour", hint: "Beat the clock to the terminal: busy traffic both ways", color: "#FF7AC8" },
  party: { title: "Party Bus", hint: "The riders are dancing on their feet: they spill easily but tip double", color: "#FF6AD8" },
  boss: { title: "Boss Chase", hint: "The Rascal boss is after your riders: turret and bombs, then race to the terminal", color: "#FF4A5A" },
};
export const BOSS_NAME: Record<BossKind, string> = { rig: "Rascal Rig", gyro: "Gyro Rascal", dozer: "Boulder Dozer", monster: "Mega Muncher", blimp: "Sky Pirate Blimp", walker: "Stomper Walker" };

export interface LegPlan {
  kind: LegKind; title: string; hint: string; len: number; stops: number; curvy: number; hilly: number; traffic: number; slow: number;
  raiders: number; raidLevel: number; boss: BossKind | null; bossHp: number; bridges: number; rocks: number; animals: number; coins: number; vip: number;
  timer: number; wind: number; mood: Mood | null; party: boolean; bumps: number; ramps: number;
}
export interface StagePlan { n: number; remix: boolean; region: Region; regionI: number; mood: Mood; name: string; legs: LegPlan[]; seed: number; diff: number; totalLen: number; axis: number }

const ROUTE_NAMES: Record<string, readonly string[]> = {
  coast: ["Lighthouse Loop", "Seagull Strait", "Coral Corniche", "Harbour High Road", "Sea Stack Swerve", "Pelican Point", "Turquoise Turns", "Saltwind Drive", "Shell Bay Climb", "Sunny Cove Run"],
  pines: ["Chalet Climb", "Pinecone Pass", "Avalanche Alley", "Edelweiss Edge", "Summit Switchbacks", "Cowbell Corner", "Waterfall Way", "Glacier Gate", "Frosty Fir Road", "Eagle Ridge Run"],
  canyon: ["Mesa Mile", "Rattlesnake Ridge", "Red Arch Road", "Dusty Devil Drive", "Balloon Bluff", "Cactus Crossing", "Coyote Curves", "Sandstone Spiral", "Sunburn Straight", "Canyon Rim Run"],
  maple: ["Harvest Highway", "Red Barn Bend", "Pumpkin Pass", "Millstream Meander", "Acorn Avenue", "Hayride Hill", "Orchard Loop", "Woodsmoke Way", "Covered Bridge Climb", "Amber Leaf Lane"],
  sakura: ["Blossom Boulevard", "Lantern Lane", "Tea Terrace Turns", "Koi Pond Path", "Pagoda Peak", "Petal Pass", "Moonlight Steps", "Bamboo Bend", "Shrine Gate Road", "Willow Walk"],
  jungle: ["Waterfall Wiggle", "Monkey Bridge Mile", "Ruins Ramble", "Parrot Pass", "Vine Valley", "Thunderfall Drive", "Orchid Climb", "Jaguar Junction", "Misty Gorge Run", "Canopy Curves"],
  fjord: ["Iceberg Inlet", "Aurora Arc", "Fishing Hut Haul", "Whale Watch Way", "Frozen Fall Pass", "Puffin Point", "Glacier Tongue Road", "Red Cabin Row", "Northern Light Loop", "Seal Rock Swerve"],
  metro: ["Neon Ramp Rally", "Skyline Spiral", "Billboard Boulevard", "Tunnel Vision Turns", "Tower Hop", "Midnight Mile", "Chrome Canyon", "Rooftop Run", "Metro Loop", "Glow Street Glide"],
  lava: ["Ember Edge", "Magma Mile", "Obsidian Overpass", "Ashfall Alley", "Crater Climb", "Brimstone Bend", "Smoke Stack Swerve", "Cinder Switchbacks", "Lava Lake Loop", "Volcano Vista"],
  lavender: ["Lavender Lane", "Olive Grove Glide", "Villa View Drive", "Windmill Wiggle", "Sunflower Straight", "Cypress Curves", "Perfume Pass", "Vineyard Valley", "Golden Hour Hill", "Stone Bridge Bend"],
  clouds: ["Sky Bridge Skip", "Airship Arc", "Rainbow Ramp", "Crystal Cliff Climb", "Puffball Pass", "Starlight Span", "Floating Isle Loop", "Cotton Cloud Curves", "Moonbeam Mile", "Halo Heights"],
  dunes: ["Launch Pad Loop", "Radar Ridge", "Dune Buggy Bends", "Crystal Crater Run", "Rocket Row", "Solar Sail Straight", "Dome Town Drive", "Meteor Mile", "Satellite Swerve", "Starport Spiral"],
};
const WEIGHT: [LegKind, number, number][] = [ // kind, first stage it appears, weight
  ["rally", 1, 3], ["hairpin", 1, 3], ["run", 1, 2], ["ambush", 2, 3], ["bridge", 3, 2], ["rockslide", 4, 2], ["storm", 5, 2], ["rush", 6, 2], ["night", 7, 1.5], ["party", 8, 1.5],
];
const r50 = (v: number) => Math.round(v / 50) * 50;

function makeLeg(kind: LegKind, n: number, d: number, R: () => number, region: Region, boss: BossKind): LegPlan {
  const info = LEG_INFO[kind];
  let len = r50((2200 + Math.min(2800, (n - 1) * 3)) * (0.88 + R() * 0.24));
  if (kind === "boss") len = r50(len * 1.1);
  const stops = Math.min(6, 3 + Math.floor(R() * 2) + (len > 3200 ? 1 : 0));
  const L: LegPlan = {
    kind, title: info.title, hint: info.hint, len, stops, curvy: 0.35 + d * 0.35 + R() * 0.15, hilly: 0.4 + R() * 0.4, traffic: 5 + d * 9, slow: 0.4 + d * 0.8,
    raiders: 0, raidLevel: d, boss: null, bossHp: 0, bridges: 0.06 + d * 0.06, rocks: 0, animals: region.animals.length ? 0.4 + d * 0.4 : 0, coins: 1, vip: 0.04 + d * 0.06,
    timer: 0, wind: 0, mood: null, party: false, bumps: 0.4 + d * 0.8, ramps: n >= 3 ? 0.15 + d * 0.3 : 0,
  };
  switch (kind) {
    case "hairpin": L.curvy = Math.min(1, L.curvy + 0.35); L.vip += 0.12; L.traffic *= 0.7; break;
    case "rally": L.coins = 2.6; L.curvy *= 0.9; break;
    case "ambush": L.raiders = Math.round(3 + d * 6 + R() * 2); L.traffic *= 0.6; break;
    case "storm": L.mood = region.snowLine < 200 && R() < 0.6 ? "snow" : "rain"; L.wind = 0.6 + d * 0.4; L.curvy *= 0.85; break;
    case "night": L.mood = "night"; L.traffic *= 0.75; break;
    case "bridge": L.bridges = 0.4 + d * 0.2; L.wind = 0.35 + d * 0.35; break;
    case "rockslide": L.rocks = 1.2 + d * 2.2; break;
    case "rush": L.traffic *= 1.7; L.slow *= 1.6; L.timer = Math.round(len / (13.5 + d * 2.5) + stops * 11 + 25); break;
    case "party": L.party = true; L.coins = 1.4; break;
    case "boss": L.boss = boss; L.bossHp = Math.round(2600 + d * 9000 + n * 4); L.raiders = Math.round(1 + d * 3); L.traffic *= 0.5; break;
  }
  if (kind !== "ambush" && kind !== "boss" && n >= 6 && R() < 0.15 + d * 0.3) L.raiders = 1 + Math.floor(R() * (1 + d * 2));
  L.curvy = clamp(L.curvy, 0, 1);
  return L;
}

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED_STAGES, seed = n * 7919 + 13, R = rng(seed);
  const regionI = remix ? Math.floor(hash2(n, 77) * REGION_COUNT) : (n - 1) % REGION_COUNT;
  const region = REGIONS[regionI];
  const d = remix ? 0.82 + hash2(n, 5) * 0.18 : clamp((n - 1) / 900, 0, 1);
  const mood: Mood = n === 1 ? "day" : pick(R, region.moods);
  // long routes: five legs at first (about a quarter of an hour), up to eleven (an hour and more)
  const legsN = remix ? 8 + Math.floor(R() * 4) : Math.min(11, 5 + Math.floor((n + 99) / 100));
  const kinds: LegKind[] = [];
  if (n === 1) kinds.push("run", "rally", "hairpin", "run");
  else {
    const pool = WEIGHT.filter(([, at]) => remix || n >= at);
    kinds.push(remix ? pick(R, pool)[0] : "run");
    while (kinds.length < legsN - 1) {
      let sum = 0; for (const [, , w] of pool) sum += w;
      let r = R() * sum, k: LegKind = "run";
      for (const [kk, , w] of pool) { r -= w; if (r <= 0) { k = kk; break; } }
      if (k === kinds[kinds.length - 1] && R() < 0.75) continue;
      kinds.push(k);
    }
    if (remix) shuffle(R, kinds);
  }
  kinds.push("boss");
  const legs = kinds.map((k) => makeLeg(k, n, d, R, region, region.boss));
  const names = ROUTE_NAMES[region.id];
  const tier = Math.floor((n - 1) / REGION_COUNT);
  const name = names[(tier + Math.floor(hash2(n, 3) * 3)) % names.length];
  return { n, remix, region, regionI, mood, name, legs, seed, diff: d, totalLen: legs.reduce((a, l) => a + l.len, 0), axis: hash2(n, 11) * Math.PI * 2 };
}
export const stageLabel = (n: number) => (n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`);
/** rough minutes a stage takes (for the cards) */
export const stageMinutes = (p: StagePlan) => Math.round(p.totalLen / 13 / 60 + p.legs.reduce((a, l) => a + l.stops, 0) * 0.17);
