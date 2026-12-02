// Burrow Worms — the stages. 1000 designed stages (20 lands × 50), each built from its number: its goal (one of
// twelve), the target, the size of the world (wider and much deeper as you go), how many rival worms dig in it,
// the land's hazards and a boss halfway through and at the end of every land. After 1000 the game goes on forever
// with remix stages: one land's earth under another land's sky, their hazards mixed, goals shuffled, ever harder.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, LANDS, STAGES_PER_LAND, type Mod } from "./lands";

export type Goal = "grow" | "feast" | "deep" | "gems" | "breach" | "hunt" | "rescue" | "beacons" | "treasure" | "crown" | "flood" | "boss";

export interface StageDef {
  n: number;
  /** the land of the earth, back wall and music */
  land: number;
  /** the land of the sky above (the same, except in remix stages) */
  land2: number;
  /** 1..50 inside the land */
  local: number;
  goal: Goal; target: number;
  /** difficulty, 0 (first stage) .. ~1.25 (deep into the endless remix) */
  d: number;
  /** world width and the depth of the earth, in pixels */
  W: number; H: number;
  rivals: number;
  mods: Mod[];
  title: string;
  boss: { name: string; tier: 1 | 2; hp: number } | null;
  remix: boolean;
  /** beacons: seconds to reach each one */
  timeEach: number;
  /** flood: how fast the lava climbs (px / s) */
  flood: number;
}

export const GOAL_INFO: Record<Goal, { icon: string; label: string; tip: string }> = {
  grow: { icon: "📏", label: "Grow", tip: "Eat glowing crumbs and munch through soil to grow longer." },
  feast: { icon: "🍬", label: "Feast", tip: "Crumbs glow in tunnels and caves. Munch them before the rivals do!" },
  deep: { icon: "⬇️", label: "Dig deep", tip: "Dig down to the Glow Stone. The arrow and the depth bar show the way." },
  gems: { icon: "💎", label: "Gems", tip: "Gems are buried in the soil. Dig to them — the arrow points to the nearest." },
  breach: { icon: "🦋", label: "Sky snatch", tip: "Dig up fast (hold BOOST) to leap out of the ground and snatch flying critters!" },
  hunt: { icon: "⚔️", label: "Knock-outs", tip: "Cut in front of rival worms so their heads crash into your body." },
  rescue: { icon: "🐛", label: "Rescue", tip: "Dig to the trapped wormlings, then lead them up to the nest on the surface." },
  beacons: { icon: "🔦", label: "Beacons", tip: "Light the beacons in order before each timer runs out." },
  treasure: { icon: "🧰", label: "Treasure", tip: "Chests are buried deep inside rock. Find the soft way in and dig to them." },
  crown: { icon: "👑", label: "Crown", tip: "Be the longest worm to wear the crown. Hold it until the timer fills." },
  flood: { icon: "🌋", label: "Escape", tip: "Lava is rising from below! Dig up to the surface before it catches you." },
  boss: { icon: "💀", label: "Boss", tip: "Make the boss crash its head into your body. Keep away from its jaws!" },
};

const TITLES: Record<Goal, string[]> = {
  grow: ["Growing Pains", "Long Noodle", "Stretch It Out", "Bigger and Wigglier", "Tunnel Feast", "Grow Big"],
  feast: ["Crumb Rush", "Snack Attack", "Munch Hour", "Glow Buffet", "Crumb Hunt", "Midnight Snack"],
  deep: ["Into the Deep", "The Long Way Down", "Core Run", "Down We Go", "Deep Dive", "Bottom of the World"],
  gems: ["Gem Vein", "Sparkle Seam", "Shiny Dig", "Crystal Hunt", "Gem Rush", "Glitter Mine"],
  breach: ["Sky Snatch", "Leap of Faith", "Pop Up!", "Breach Party", "Air Worms", "Jump for It"],
  hunt: ["Worm Wars", "Cut Them Off", "Tunnel Clash", "Knock-Out Rumble", "Burrow Brawl", "Head to Head"],
  rescue: ["Lost Wormlings", "Little Wigglers", "Home Sweet Burrow", "Rescue Run", "Bring Them Home"],
  beacons: ["Light the Way", "Beacon Dash", "Glow Trail", "Spark Path", "Lamp Lighter"],
  treasure: ["Buried Treasure", "X Marks the Spot", "Chest Quest", "Hidden Hoard", "Vault Diggers"],
  crown: ["King of the Burrow", "Top Worm", "Hold the Crown", "Longest Wins", "Royal Rumble"],
  flood: ["Lava Rising!", "Climb or Cook", "Escape the Depths", "Up, Up, Up!", "Hot Seat"],
  boss: ["Boss"],
};

const INTRO: Goal[] = ["grow", "feast", "deep", "gems", "breach", "hunt", "rescue", "beacons", "treasure", "crown", "flood"];
const CYCLE: Goal[] = ["grow", "gems", "deep", "breach", "hunt", "feast", "rescue", "beacons", "treasure", "crown", "flood", "deep", "gems", "breach"];

export function difficulty(n: number): number {
  if (n > DESIGNED) return Math.min(1.25, 0.92 + (n - DESIGNED) / 4000);
  const li = Math.floor((n - 1) / STAGES_PER_LAND), s = ((n - 1) % STAGES_PER_LAND) + 1;
  return clamp(0.04 + li * 0.034 + s * 0.006, 0, 1);
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0xb0770));
  const d = difficulty(n);
  let land: number, land2: number, local: number;
  let mods: Mod[];
  if (!remix) {
    land = Math.floor((n - 1) / STAGES_PER_LAND) % LANDS.length;
    land2 = land;
    local = ((n - 1) % STAGES_PER_LAND) + 1;
    mods = [...LANDS[land].mods];
  } else {
    land = r.int(0, LANDS.length - 1);
    land2 = r.chance(0.7) ? (land + r.int(1, LANDS.length - 1)) % LANDS.length : land;
    local = ((n - 1) % STAGES_PER_LAND) + 1;
    const pool = [...new Set([...LANDS[land].mods, ...LANDS[land2].mods.filter((m) => m !== "night")])];
    if (r.chance(0.5)) pool.push(r.pick<Mod>(["rocks", "drips", "clay", "dark"]));
    mods = r.shuffle([...new Set(pool)]).slice(0, 3);
    if (LANDS[land2].night && !mods.includes("night")) mods.push("night");
  }
  // the goal
  let goal: Goal;
  let boss: StageDef["boss"] = null;
  if (local === 25 || local === 50) {
    goal = "boss";
    const tier = local === 50 ? 2 : 1;
    boss = { name: LANDS[land].bosses[tier - 1], tier, hp: tier === 2 ? 4 + Math.round(d * 3) : 3 + Math.round(d * 2) };
  } else if (!remix && n <= INTRO.length) goal = INTRO[n - 1];
  else if (!remix) goal = CYCLE[(local + Math.floor((n - 1) / STAGES_PER_LAND) * 3) % CYCLE.length];
  else goal = r.pick(CYCLE);
  // the world: wider and far deeper as you go (long stages)
  const W = 2 * Math.round((520 + d * 300 + (local % 5) * 20 + (goal === "hunt" || goal === "crown" || goal === "boss" ? 60 : 0)) / 2);
  let H = Math.round(820 + d * 2200 + local * 14);
  if (goal === "flood") H = Math.round(H * 0.75);
  const rivals = goal === "boss" ? 3 + Math.round(d * 6) : 5 + Math.round(d * 14);
  let target = 1;
  switch (goal) {
    case "grow": target = Math.round(34 + d * 110 + local * 0.5); break;
    case "feast": target = Math.round(45 + d * 200); break;
    case "deep": target = Math.round((H * (0.8 + Math.min(0.12, d * 0.12))) / 8); break;
    case "gems": target = 5 + Math.round(d * 9); break;
    case "breach": target = 4 + Math.round(d * 8); break;
    case "hunt": target = 2 + Math.round(d * 6); break;
    case "rescue": target = 2 + Math.round(d * 4); break;
    case "beacons": target = 4 + Math.round(d * 6); break;
    case "treasure": target = 2 + Math.round(d * 3); break;
    case "crown": target = 20 + Math.round(d * 45); break;
    case "flood": target = 100; break;
    case "boss": target = boss!.hp; break;
  }
  const title = goal === "boss" ? boss!.name : r.pick(TITLES[goal]);
  return {
    n, land, land2, local, goal, target, d, W, H, rivals, mods, title, boss, remix,
    timeEach: Math.round(36 - d * 12), flood: 5 + d * 7,
  };
}

/** the goal as one short line (stage banners and the HUD) */
export function goalLine(def: StageDef): string {
  const t = def.target;
  switch (def.goal) {
    case "grow": return `Grow to length ${t}`;
    case "feast": return `Munch ${t} glowing crumbs`;
    case "deep": return `Dig down ${t} m to the Glow Stone`;
    case "gems": return `Dig up ${t} buried gems`;
    case "breach": return `Leap out and snatch ${t} critters`;
    case "hunt": return `Knock out ${t} rival worms`;
    case "rescue": return `Bring ${t} wormlings home`;
    case "beacons": return `Light ${t} beacons in order`;
    case "treasure": return `Open ${t} buried chests`;
    case "crown": return `Hold the crown for ${t}s`;
    case "flood": return "Escape the lava - reach the surface!";
    case "boss": return `Defeat ${def.boss!.name}`;
  }
}
