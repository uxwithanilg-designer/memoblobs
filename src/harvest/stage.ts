// Blade Harvest stages. 1000 designed stages, then the remix: stage n is built from its number (same for everyone).
//
//   • 20 orchard-and-market worlds × 50 stages, each with its own produce, sunset colours and music.
//   • A stage is a wave script stitched from patterns — single tosses, pairs, volleys, fans, staircases, cross-fire from
//     the sides, rapid streams, bombs tucked into volleys, frost and gold specials, frenzy baskets — with gaps that
//     shrink, faster throws (stronger gravity) and more bombs as the stages go on.
//   • The goal is set from what is actually thrown: slice N of everything (60% → 92%), N of one kind, or a score.
//   • The fairness check (engine.crowded) removes any bomb that leaves a fruit no clean moment to be sliced.
//   • Two gentle tutorial stages; after 1000 the stages keep coming as remixes that stay hard.
import { rngFrom } from "../sudoku/rng";
import { crowded, isFood, ITEMS, pointsOf, type Goal, type ItemId, type Kind, type Throw, type Wave } from "./engine";

export interface World { id: string; name: string; sky: [string, string, string]; produce: ItemId[]; music: string }
const F = (...ids: ItemId[]) => ids;
export const WORLDS: World[] = [
  { id: "sunrise", name: "Sunrise Orchard", sky: ["#ffd9a0", "#ff9a6a", "#6a3a8a"], produce: F("apple", "orange", "lemon", "peach", "plum"), music: "sunrise" },
  { id: "patch", name: "Veggie Patch", sky: ["#c8f0a8", "#6ac87a", "#2a5a4a"], produce: F("carrot", "tomato", "cucumber", "onion", "beet"), music: "patch" },
  { id: "melon", name: "Melon Fields", sky: ["#fff0b0", "#f8c060", "#a04a3a"], produce: F("watermelon", "apple", "lemon", "kiwi", "peach"), music: "melon" },
  { id: "berry", name: "Berry Hollow", sky: ["#ffd0e8", "#e07ab0", "#4a2a6a"], produce: F("strawberry", "plum", "apple", "kiwi", "tomato"), music: "berry" },
  { id: "tropic", name: "Tropic Cove", sky: ["#b8f4ff", "#4ac8d8", "#1a4a7a"], produce: F("pineapple", "banana", "mango", "coconut", "kiwi"), music: "tropic" },
  { id: "market", name: "Lantern Market", sky: ["#ffc890", "#e8604a", "#3a1a3a"], produce: F("tomato", "pepper", "eggplant", "corn", "onion"), music: "market" },
  { id: "citrus", name: "Citrus Grove", sky: ["#fff8c0", "#ffc83a", "#6a8a3a"], produce: F("orange", "lemon", "mango", "peach", "apple"), music: "citrus" },
  { id: "pumpkin", name: "Pumpkin Hill", sky: ["#ffd8a8", "#e8804a", "#4a2a1a"], produce: F("pumpkin", "corn", "carrot", "apple", "beet"), music: "pumpkin" },
  { id: "garden", name: "Greenhouse", sky: ["#e0fff0", "#7ad8a8", "#1a5a4a"], produce: F("broccoli", "cucumber", "pepper", "tomato", "eggplant"), music: "garden" },
  { id: "moon", name: "Moonlit Market", sky: ["#8a8ac8", "#3a3a7a", "#0c0c2a"], produce: F("plum", "eggplant", "beet", "kiwi", "watermelon"), music: "moon" },
  { id: "festival", name: "Harvest Festival", sky: ["#ffe0a0", "#ff8a4a", "#7a2a4a"], produce: F("pumpkin", "corn", "apple", "pepper", "carrot", "orange"), music: "festival" },
  { id: "jungle", name: "Jungle Stall", sky: ["#d8ffb8", "#5ab86a", "#0e3a2a"], produce: F("banana", "mango", "pineapple", "coconut", "pepper"), music: "jungle" },
  { id: "frost", name: "Frost Farm", sky: ["#eef8ff", "#9ac8f0", "#3a5a8a"], produce: F("apple", "beet", "onion", "carrot", "plum"), music: "frost" },
  { id: "desert", name: "Oasis Bazaar", sky: ["#fff0c8", "#f0b060", "#8a4a2a"], produce: F("watermelon", "mango", "lemon", "pepper", "tomato"), music: "desert" },
  { id: "cherry", name: "Blossom Lane", sky: ["#ffe8f4", "#f8a8cc", "#7a4a8a"], produce: F("strawberry", "peach", "plum", "apple", "kiwi"), music: "cherry" },
  { id: "storm", name: "Stormy Fields", sky: ["#c8d0e0", "#6a7a98", "#1a2030"], produce: F("eggplant", "broccoli", "cucumber", "corn", "onion"), music: "storm" },
  { id: "rainbow", name: "Rainbow Stand", sky: ["#fff0ff", "#c8a8ff", "#3a3aa0"], produce: F("strawberry", "orange", "lemon", "cucumber", "plum", "pepper"), music: "rainbow" },
  { id: "volcano", name: "Ember Ranch", sky: ["#ffc8a0", "#e04a2a", "#2a0a0a"], produce: F("pepper", "tomato", "pumpkin", "mango", "beet"), music: "volcano" },
  { id: "isle", name: "Coconut Isle", sky: ["#c8fff4", "#3ad8c0", "#0a4a6a"], produce: F("coconut", "pineapple", "banana", "watermelon", "kiwi"), music: "isle" },
  { id: "grand", name: "Grand Harvest", sky: ["#fff4c8", "#ffb03a", "#5a1a6a"], produce: F("watermelon", "pineapple", "pumpkin", "corn", "strawberry", "eggplant", "orange"), music: "grand" },
];
export const STAGES_PER_WORLD = 50;
export const DESIGNED = 1000;
export const worldOf = (stage: number) => WORLDS[Math.floor((stage - 1) / STAGES_PER_WORLD) % WORLDS.length];
export const passOf = (stage: number) => Math.floor((stage - 1) / DESIGNED);
export const NAMES: Record<string, string> = Object.fromEntries(ITEMS.map((i) => [i.id, i.id === "strawberry" ? "strawberries" : i.id === "tomato" ? "tomatoes" : i.id === "mango" ? "mangoes" : i.id === "peach" ? "peaches" : i.id + "s"]));

export interface StageDef { stage: number; seed: string; wave: Wave; boss: boolean; showcase: boolean; foods: number; best: number }

export function paramsOf(stage: number) {
  const pass = passOf(stage), n = ((stage - 1) % DESIGNED) + 1;
  const inG = (n - 1) % STAGES_PER_WORLD;
  const boss = inG === STAGES_PER_WORLD - 1, showcase = !boss && inG === 24;
  const tutorial = n <= 2 && !pass;
  const nd = pass ? Math.max(n, 500 + (n % 500)) : n;
  const big = boss || showcase ? 1 : 0;
  return {
    n, nd, pass, boss, showcase, tutorial, big,
    length: tutorial ? 22 : Math.min(60, 26 + nd / 30 + big * 12),            // seconds of throws
    gap: tutorial ? 1.6 : Math.max(0.55, 1.25 - nd / 1100),                  // seconds between patterns (before variety)
    g: tutorial ? 9 : Math.min(15, 9.5 + nd / 160),                           // gravity: higher = faster throws
    bombs: tutorial ? 0 : Math.min(0.32, 0.06 + nd / 2600),                   // share of throws that are bombs
    ratio: tutorial ? 0.55 : Math.min(0.92, 0.66 + nd / 2200),                // share of the food you must slice
    specials: !tutorial && nd >= 6,
    sides: !tutorial && nd >= 25,
  };
}

export function buildStage(stage: number): StageDef {
  const p = paramsOf(stage);
  const seed = `harvest:${stage}`;
  const rng = rngFrom(seed);
  const world = worldOf(stage);
  const halfW = 4.6, top = 7.2, y0 = -top - 0.8;
  const produce = world.produce;
  const pick = (): Kind => produce[rng.int(produce.length)];
  const throws: Throw[] = [];
  // a toss that peaks at height h (in the upper part of the screen), landing back in view
  const toss = (t: number, kind: Kind, x: number, peak: number, drift: number) => {
    const g = p.g, rise = peak - y0, vy = Math.sqrt(2 * g * rise), air = (2 * vy) / g;
    const xe = Math.max(-halfW + 0.6, Math.min(halfW - 0.6, x + drift));
    throws.push({ t, kind, x, vx: (xe - x) / air, vy, spin: (rng.next() - 0.5) * 8, y0 });
  };
  const peak = () => top * (0.35 + rng.next() * 0.45);
  let t = 0.8;
  const patterns = ["single", "pair", "volley", "fan", "stairs", "stream", "cross", "bombVolley", "special"];
  while (t < p.length) {
    const roll = rng.next();
    const pat = p.tutorial ? (roll < 0.5 ? "single" : "pair") : patterns[Math.min(patterns.length - 1, Math.floor(roll * Math.min(patterns.length, 3 + p.nd / 30)))];
    if (pat === "single") { toss(t, pick(), (rng.next() - 0.5) * halfW * 1.4, peak(), (rng.next() - 0.5) * 3); t += p.gap * 0.9; }
    else if (pat === "pair") { const x = (rng.next() - 0.5) * halfW; toss(t, pick(), x - 1.2, peak(), -1); toss(t + 0.08, pick(), x + 1.2, peak(), 1); t += p.gap; }
    else if (pat === "volley") { const k = 3 + rng.int(Math.min(4, 1 + Math.floor(p.nd / 80))); for (let i = 0; i < k; i++) toss(t + i * 0.05, pick(), -halfW * 0.7 + (i / (k - 1)) * halfW * 1.4, peak(), (rng.next() - 0.5) * 1.5); t += p.gap * 1.6; }
    else if (pat === "fan") { const k = 4 + rng.int(3); for (let i = 0; i < k; i++) toss(t, pick(), 0, top * 0.55 + Math.abs(i - (k - 1) / 2) * -0.5 + 1, (i - (k - 1) / 2) * 1.6); t += p.gap * 1.5; }
    else if (pat === "stairs") { const k = 4 + rng.int(4), dir = rng.next() < 0.5 ? -1 : 1; for (let i = 0; i < k; i++) toss(t + i * 0.22, pick(), dir * (-halfW * 0.75 + i * (halfW * 1.5) / (k - 1)), top * (0.4 + i * 0.05), 0); t += p.gap + k * 0.22; }
    else if (pat === "stream") { const k = 5 + rng.int(5), x = (rng.next() - 0.5) * halfW; for (let i = 0; i < k; i++) toss(t + i * 0.16, pick(), x + (rng.next() - 0.5), peak(), (rng.next() - 0.5) * 4); t += p.gap + k * 0.16; }
    else if (pat === "cross" && p.sides) {
      // from both sides, over the middle
      for (let i = 0; i < 3; i++) { toss(t + i * 0.18, pick(), -halfW - 0.4, peak(), halfW * 1.2); toss(t + i * 0.18 + 0.09, pick(), halfW + 0.4, peak(), -halfW * 1.2); }
      t += p.gap * 1.8;
    } else if (pat === "bombVolley" && p.bombs > 0) {
      // a volley with a bomb in the middle: slice the outer ones
      const k = 4; for (let i = 0; i < k; i++) toss(t + i * 0.05, i === 1 || i === 2 ? (rng.next() < 0.5 ? "bomb" : pick()) : pick(), -halfW * 0.75 + (i / (k - 1)) * halfW * 1.5, peak(), 0);
      t += p.gap * 1.5;
    } else if (pat === "special" && p.specials) {
      const s: Kind = (["frost", "gold", "frenzy"] as Kind[])[rng.int(3)];
      toss(t, s, (rng.next() - 0.5) * halfW, top * 0.6, (rng.next() - 0.5) * 2);
      if (s === "frenzy") for (let i = 0; i < 6; i++) toss(t + 0.6 + i * 0.1, pick(), (rng.next() - 0.5) * halfW * 1.4, peak(), (rng.next() - 0.5) * 3);
      t += p.gap * 1.4;
    } else { toss(t, pick(), (rng.next() - 0.5) * halfW * 1.2, peak(), 0); t += p.gap * 0.8; }
    // loose bombs in between, more as the stages go on
    if (!p.tutorial && rng.next() < p.bombs) { toss(t - p.gap * 0.4, "bomb", (rng.next() - 0.5) * halfW * 1.3, peak(), (rng.next() - 0.5) * 2); }
  }
  throws.sort((a, b) => a.t - b.t);
  const wave: Wave = { throws, g: p.g, misses: 0, goal: { k: "slice", n: 0 }, length: p.length, halfW };
  // fairness: drop bombs that leave a fruit no clean moment
  for (let pass = 0; pass < 4; pass++) {
    const bad = crowded(wave, top);
    if (!bad.length) break;
    const drop = new Set(bad.flatMap((b) => b.bombs));
    wave.throws = wave.throws.filter((th, i) => !(th.kind === "bomb" && drop.has(i)));
  }
  // the goal, from what is thrown
  const foods = wave.throws.filter((th) => isFood(th.kind));
  const total = foods.reduce((s, th) => s + pointsOf(th.kind) * (th.kind === "gold" ? 5 : 1), 0);
  const counts = new Map<string, number>(); for (const f of foods) counts.set(f.kind, (counts.get(f.kind) ?? 0) + 1);
  const roll = rng.next();
  let goal: Goal;
  if (p.tutorial || roll < 0.5) goal = { k: "slice", n: Math.max(5, Math.floor(foods.length * p.ratio)) };
  else if (roll < 0.8) {
    const [kind, c] = [...counts].filter(([k]) => produce.includes(k as ItemId)).sort((a, b) => b[1] - a[1])[0];
    goal = { k: "kind", kind: kind as ItemId, n: Math.max(3, Math.floor(c * p.ratio)) };
  } else goal = { k: "score", n: Math.round((total * p.ratio * 1.15) / 10) * 10 };
  wave.goal = goal;
  // how many you may let fall: everything the goal doesn't need (the game ends as soon as the goal is out of reach)
  wave.misses = goal.k === "slice" ? foods.length - goal.n : goal.k === "kind" ? (counts.get(goal.kind) ?? 0) - goal.n : foods.length;
  return { stage, seed, wave, boss: p.boss, showcase: p.showcase, foods: foods.length, best: total };
}
