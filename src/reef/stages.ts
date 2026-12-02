// Chomp Reef — the stages. 1000 designed stages (20 seas × 50), each built from its number: its goal (one of
// twelve), the target, the size of the sea (much wider and deeper as you go), the hunters, the sea's hazards, and a
// boss fish halfway through and at the end of every sea. After 1000 the game goes on forever with remix stages: one
// sea's floor under another sea's water, their hazards mixed, goals shuffled, ever harder.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, LANDS, STAGES_PER_LAND, type Mod } from "./lands";
import { SPECIES } from "./species";

export type Goal = "grow" | "feast" | "hunt" | "pearls" | "combo" | "survive" | "rescue" | "rings" | "deep" | "treasure" | "frenzy" | "boss";
/** fish size by growth tier (body length in world units) */
export const TIERS = [1, 1.35, 1.8, 2.35, 3.0, 3.8, 4.8, 6.0];

export interface StageDef {
  n: number; land: number; land2: number; local: number;
  goal: Goal; target: number; d: number;
  /** the sea's width and depth (world units) */
  W: number; H: number;
  mods: Mod[]; title: string;
  boss: { name: string; tier: 1 | 2; hp: number; species: string } | null;
  remix: boolean;
  /** hunt: the species to catch */
  prey: string;
  /** rings / frenzy: seconds */
  time: number;
  /** how many hunters roam at once */
  hunters: number;
}

export const GOAL_INFO: Record<Goal, { icon: string; label: string; tip: string }> = {
  grow: { icon: "📈", label: "Grow", tip: "Eat fish smaller than you to grow. Stay away from the big ones!" },
  feast: { icon: "🍽️", label: "Feast", tip: "Eat as many small fish as you can — the bar shows how many are left." },
  hunt: { icon: "🎯", label: "Hunt", tip: "Only one kind of fish counts. Its picture is on the goal bar." },
  pearls: { icon: "🦪", label: "Pearls", tip: "Bump into the clams on the sea floor to open them, then grab the pearls." },
  combo: { icon: "🔥", label: "Combo", tip: "Eat fish one right after another to build a combo chain." },
  survive: { icon: "🛡️", label: "Survive", tip: "Hunters come in waves. Keep moving and stay alive until the timer fills." },
  rescue: { icon: "🐟", label: "Rescue", tip: "Find the lost baby fish and lead them home to the glowing anemone." },
  rings: { icon: "⭕", label: "Rings", tip: "Swim through the current rings in order before each timer runs out." },
  deep: { icon: "⬇️", label: "Dive", tip: "Dive down to the glowing beacon at the bottom of the trench." },
  treasure: { icon: "🧰", label: "Treasure", tip: "Treasure chests lie on the sea floor. Bump them open!" },
  frenzy: { icon: "⚡", label: "Frenzy", tip: "Eat the target number of fish before the frenzy timer runs out." },
  boss: { icon: "💀", label: "Boss", tip: "Dodge the boss's charge: when it crashes into rock it's stunned — bite its glowing tail!" },
};

const TITLES: Record<Goal, string[]> = {
  grow: ["Little Fish, Big Dreams", "Size Matters", "Growing Up Fast", "Top of the Chain", "Grow Big"],
  feast: ["All You Can Eat", "Snack Attack", "Buffet Bay", "Feeding Time", "Lunch Rush"],
  hunt: ["The Hunt Is On", "Wanted!", "One Kind Only", "Picky Eater", "Target Practice"],
  pearls: ["Pearl Diver", "Clam Bake", "Shiny Shells", "Pearl Rush", "Oyster Party"],
  combo: ["Chain Chomp", "Combo King", "Nonstop Nibbles", "Streak Snacking", "Gobble Chain"],
  survive: ["Hold Your Breath", "Hunted", "Shark Week", "Keep Swimming", "Last Fish Swimming"],
  rescue: ["Lost Fry", "Little Ones", "Home Sweet Anemone", "Rescue Run", "Follow Me!"],
  rings: ["Current Race", "Ring Run", "Bubble Hoops", "Slipstream", "Hoop Dreams"],
  deep: ["Into the Blue", "Deep Dive", "Down to the Trench", "Pressure Drop", "Where Light Ends"],
  treasure: ["Sunken Loot", "X Marks the Spot", "Chest Hunt", "Treasure Trove", "Gold Below"],
  frenzy: ["Feeding Frenzy", "Gulp Fest", "Hungry Hungry Fish", "Speed Snack", "Frenzy Hour"],
  boss: ["Boss"],
};

const INTRO: Goal[] = ["grow", "feast", "hunt", "combo", "pearls", "deep", "rescue", "rings", "treasure", "survive", "frenzy"];
const CYCLE: Goal[] = ["grow", "feast", "hunt", "pearls", "combo", "deep", "survive", "rescue", "rings", "treasure", "frenzy", "grow", "hunt", "combo"];

export function difficulty(n: number): number {
  if (n > DESIGNED) return Math.min(1.25, 0.92 + (n - DESIGNED) / 4000);
  const li = Math.floor((n - 1) / STAGES_PER_LAND), s = ((n - 1) % STAGES_PER_LAND) + 1;
  return clamp(0.04 + li * 0.034 + s * 0.006, 0, 1);
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0xf15b));
  const d = difficulty(n);
  let land: number, land2: number;
  const local = ((n - 1) % STAGES_PER_LAND) + 1;
  let mods: Mod[];
  if (!remix) { land = Math.floor((n - 1) / STAGES_PER_LAND) % LANDS.length; land2 = land; mods = [...LANDS[land].mods]; }
  else {
    land = r.int(0, LANDS.length - 1);
    land2 = r.chance(0.7) ? (land + r.int(1, LANDS.length - 1)) % LANDS.length : land;
    const pool = [...new Set([...LANDS[land].mods, ...LANDS[land2].mods])];
    if (r.chance(0.5)) pool.push(r.pick<Mod>(["jelly", "urchin", "hooks", "current", "mines"]));
    mods = r.shuffle([...new Set(pool)]).slice(0, 3);
  }
  let goal: Goal;
  let boss: StageDef["boss"] = null;
  if (local === 25 || local === 50) {
    goal = "boss";
    const tier = local === 50 ? 2 : 1;
    boss = { name: LANDS[land].bosses[tier - 1], tier, hp: tier === 2 ? 4 + Math.round(d * 3) : 3 + Math.round(d * 2), species: LANDS[land].boss[tier - 1] };
  } else if (!remix && n <= INTRO.length) goal = INTRO[n - 1];
  else if (!remix) goal = CYCLE[(local + Math.floor((n - 1) / STAGES_PER_LAND) * 3) % CYCLE.length];
  else goal = r.pick(CYCLE);
  // the sea: wider and deeper as you go (long stages)
  const W = Math.round(170 + d * 210 + (local % 5) * 8);
  // the reef is usually in sight: shallow seas, wide stages (the dive stages go much deeper)
  let H = Math.round(30 + d * 42 + (local % 7) * 1.5);
  if (goal === "deep") H = Math.round(H * 1.9 + 24);
  // the prey for a hunt: a small or middle-sized fish of this sea
  const sp = LANDS[land].species.filter((s) => SPECIES[s] && SPECIES[s].size[1] < 2.6 && !SPECIES[s].school);
  const prey = r.pick(sp.length ? sp : LANDS[land].species);
  let target = 1, time = 0;
  switch (goal) {
    case "grow": target = clamp(3 + Math.round(d * 4), 3, 7); break;
    case "feast": target = Math.round(28 + d * 90); break;
    case "hunt": target = 5 + Math.round(d * 10); break;
    case "pearls": target = 4 + Math.round(d * 8); break;
    case "combo": target = 6 + Math.round(d * 14); break;
    case "survive": target = 40 + Math.round(d * 60); break;
    case "rescue": target = 2 + Math.round(d * 4); break;
    case "rings": target = 5 + Math.round(d * 8); time = Math.round(15 - d * 6); break;
    case "deep": target = Math.round((H - 6) * 0.94); break;
    case "treasure": target = 2 + Math.round(d * 3); break;
    case "frenzy": target = 14 + Math.round(d * 28); time = 40; break;
    case "boss": target = boss!.hp; break;
  }
  const title = goal === "boss" ? boss!.name : r.pick(TITLES[goal]);
  return { n, land, land2, local, goal, target, d, W, H, mods, title, boss, remix, prey, time, hunters: 1 + Math.round(d * 5) };
}

const NAMES: Record<string, string> = { sardine: "sardines", tetra: "neon tetras", guppy: "guppies", glimmer: "lanternfish", krill: "krill", damsel: "damselfish", butterfly: "butterflyfish", tang: "blue tangs", wrasse: "wrasses", goby: "gobies", puffer: "puffers", angel: "angelfish", snapper: "snappers", parrot: "parrotfish", trigger: "triggerfish", cod: "cod", lion: "lionfish", grouper: "groupers", barracuda: "barracudas", tuna: "tuna", moray: "moray eels", shark: "sharks", sword: "swordfish", angler: "anglerfish", viper: "viperfish", icefish: "icefish", salmon: "salmon", orca: "orcas", bream: "bream", candy: "candyfish", gummy: "gummy fish", lava: "lava fish", ghost: "ghostfish", koi: "koi", squid: "squid", manta: "mantas", turtle: "turtles" };
export const speciesName = (id: string) => NAMES[id] ?? id;

/** the goal as one short line */
export function goalLine(def: StageDef): string {
  const t = def.target;
  switch (def.goal) {
    case "grow": return `Grow to size ${t}`;
    case "feast": return `Eat ${t} fish`;
    case "hunt": return `Catch ${t} ${speciesName(def.prey)}`;
    case "pearls": return `Collect ${t} pearls from the clams`;
    case "combo": return `Make a ${t}-fish combo`;
    case "survive": return `Survive the hunters for ${t}s`;
    case "rescue": return `Lead ${t} baby fish home`;
    case "rings": return `Swim through ${t} current rings`;
    case "deep": return `Dive ${t} m down to the beacon`;
    case "treasure": return `Open ${t} treasure chests`;
    case "frenzy": return `Eat ${t} fish in ${def.time}s`;
    case "boss": return `Defeat ${def.boss!.name}`;
  }
}
