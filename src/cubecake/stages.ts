// Cubecake Merge — the journey's plan. 1,000 designed stages, then remix stages for ever. The twelve shops take turns
// five stages at a time (each comes back later at a new hour), and every fifth stage the shop's sour gremlin moves in
// (a boss). Each stage has its own concept and one target: serve the customers, bake a masterpiece of a given tier,
// unwrap every gift box, find the gold stars hidden in boxes, thaw the frozen candies, survive rush hour (impatient
// customers; lose too many and the stage starts over) or beat the boss. Each stage is harder than the one before:
// bigger targets, higher tiers, thicker boxes, more ice, more customers at once, fewer free tier-2 drops and a
// tighter sugar budget (the planner replays the stage with the auto-player and gives you its sugar times a margin
// that shrinks as you go). After stage 1,000 the remix stages mix two concepts and add twists.
import { SHOPS, type Shop } from "./worlds";
import { BOX, CANDY, ICE, EMPTY, type Goal, type GoalKind, type OrderDef, type StageDef } from "./logic";

export const DESIGNED = 1000;
export const PER_VISIT = 5;
export type Concept = "orders" | "make" | "unwrap" | "stars" | "thaw" | "rush" | "mixed" | "boss";
export type Mod = "tiny" | "stingy" | "frosty" | "wrapped" | "hurry";
export interface StagePlan {
  n: number; shop: Shop; si: number; hour: number; d: number; remix: boolean; concept: Concept; concept2: Concept | null; mods: Mod[];
  title: string; brief: string; seed: number; def: StageDef; margin: number;
}
export const CONCEPT_LABEL: Record<Concept, string> = {
  orders: "Busy Counter", make: "Masterpiece", unwrap: "Gift Wrap", stars: "Star Hunt", thaw: "Big Freeze", rush: "Rush Hour", mixed: "Sweet Mix", boss: "Sour Showdown",
};
export const CONCEPT_ICON: Record<Concept, string> = { orders: "🧾", make: "🎂", unwrap: "🎁", stars: "⭐", thaw: "🧊", rush: "⏱️", mixed: "🍬", boss: "👹" };
export const MOD_LABEL: Record<Mod, string> = { tiny: "Tiny tray", stingy: "No free doubles", frosty: "Extra frost", wrapped: "Extra gifts", hurry: "Everyone's in a hurry" };
export const HOURS = ["Morning", "Sunset", "Night", "Dawn"];
export const TIER_NAME = ["", "Peppermint", "Jelly Bean", "Gummy Bear", "Lollipop", "Cupcake", "Donut", "Ice Cream", "Candy Apple", "Macaron Tower", "Cake Slice", "Rainbow Cake", "Crown Cake"];

const CYCLE: Concept[] = ["orders", "make", "unwrap", "stars", "thaw", "rush", "mixed"];
const TITLES: Record<Concept, string[]> = {
  orders: ["Busy Morning at", "Full House at", "The Queue at"], make: ["Masterpiece at", "The Big Bake at", "Showpiece at"],
  unwrap: ["Gift Wrap at", "Parcel Day at", "Unboxing at"], stars: ["Star Hunt at", "Golden Stars of", "Hidden Treasure at"],
  thaw: ["Big Freeze at", "Cold Snap at", "Thaw Out at"], rush: ["Rush Hour at", "Lunch Rush at", "No Time at"],
  mixed: ["Sweet Mix at", "Double Trouble at", "Everything at"], boss: ["Sour Showdown at", "Gremlin Trouble at", "Sour Siege of"],
};

export function difficulty(n: number) { return n > DESIGNED ? 1 : Math.pow(Math.min(1, Math.max(0, (n - 1) / 900)), 0.85); }
function hash2(a: number, b: number) {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + 0x3c6ef372, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}
function rng(seed: number) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const visit = Math.floor((n - 1) / PER_VISIT);
  const si = remix ? Math.floor(hash2(n, 3) * SHOPS.length) % SHOPS.length : visit % SHOPS.length;
  const shop = SHOPS[si];
  const hour = remix ? Math.floor(hash2(n, 5) * 4) % 4 : Math.floor(visit / SHOPS.length) % 4;
  const d = difficulty(n);
  const isBoss = n % PER_VISIT === 0;
  const before = (n - 1) - Math.floor((n - 1) / PER_VISIT);
  let concept: Concept = isBoss ? "boss" : n <= 4 ? (["orders", "make", "unwrap", "thaw"] as Concept[])[n - 1] : CYCLE[(before * 3 + si) % CYCLE.length];
  let concept2: Concept | null = null;
  const mods: Mod[] = [];
  if (remix) {
    if (!isBoss) concept = CYCLE[Math.floor(hash2(n, 9) * CYCLE.length) % CYCLE.length];
    concept2 = CYCLE[Math.floor(hash2(n, 10) * CYCLE.length) % CYCLE.length];
    if (concept2 === concept || concept2 === "mixed") concept2 = concept === "orders" ? "unwrap" : "orders";
    const all: Mod[] = ["tiny", "stingy", "frosty", "wrapped", "hurry"];
    const k = 1 + (hash2(n, 11) < 0.45 ? 1 : 0);
    for (let i = 0; i < k; i++) { const m = all[Math.floor(hash2(n, 13 + i) * all.length) % all.length]; if (!mods.includes(m)) mods.push(m); }
  }
  const seed = n * 104729 + 7;
  const r = rng(seed);
  const title = `${TITLES[concept][Math.floor(r() * 3) % 3]} ${shop.name}`;
  const def = buildDef(n, d, concept, concept2, mods, seed, r);
  const margin = (1.75 - d * 0.55) * (mods.includes("stingy") ? 0.95 : 1) + (n <= 8 ? 0.4 : n <= 30 ? 0.15 : 0);
  return { n, shop, si, hour, d, remix, concept, concept2, mods, title, brief: briefFor(def, shop), seed, def, margin };
}

function buildDef(n: number, d: number, concept: Concept, concept2: Concept | null, mods: Mod[], seed: number, r: () => number): StageDef {
  const tiny = mods.includes("tiny");
  const w = Math.max(5, Math.min(7, (d < 0.12 ? 5 : d < 0.45 ? 6 : 7) - (tiny ? 1 : 0)));
  const h = Math.max(6, Math.min(8, (d < 0.12 ? 6 : d < 0.45 ? 7 : 8) - (tiny ? 1 : 0)));
  const N = w * h;
  const kind = new Array(N).fill(EMPTY), tier = new Array(N).fill(0), hp = new Array(N).fill(0), hide = new Array(N).fill(0);
  const free = () => { const out: number[] = []; for (let i = 0; i < N; i++) if (kind[i] === EMPTY) out.push(i); return out; };
  const take = (list: number[]) => list.splice(Math.floor(r() * list.length), 1)[0];
  // boxes and ice prefer the far half of the tray (toward the counter) so there's room to work at the front
  const backFirst = () => free().sort((a, b) => (a / w) - (b / w) + (r() - 0.5) * 2.5);
  const goals: Goal[] = [];
  const orders: OrderDef[] = [];
  let slots = d < 0.08 ? 1 : d < 0.45 ? 2 : 3;
  let boss: StageDef["boss"] = null;
  let lostAllowed = 99;
  const maxT = Math.min(8, 3 + Math.floor(d * 5.5));
  const minT = Math.max(1, 2 + Math.floor(d * 3));
  const order = (patience: number): OrderDef => {
    const k = 1 + Math.floor(r() * Math.min(3, 1.6 + d * 3));
    const items: number[] = [];
    for (let i = 0; i < k; i++) items.push(minT + Math.floor(r() * (maxT - minT + 1)));
    items.sort((a, b) => b - a);
    return { items, patience: patience ? patience + Math.round(items.reduce((s, t) => s + (1 << Math.max(0, t - 2)), 0) * 1.25) : 0, who: Math.floor(r() * 1000) };
  };
  // how much candy (in tier-1 drops) the orders may ask for in all: grows with the journey
  const work = 70 + d * 520;
  const cost = (o: OrderDef) => o.items.reduce((s, t) => s + (1 << (t - 1)), 0);
  const customers = (patience: number, weight: number, min: number, max: number) => {
    const list: OrderDef[] = []; let c = 0;
    while ((c < work * weight || list.length < min) && list.length < max) { const o = order(patience); list.push(o); c += cost(o); }
    return list;
  };
  const add = (c: Concept, weight = 1) => {
    switch (c) {
      case "orders": { const list = customers(mods.includes("hurry") ? 10 : 0, weight, Math.round(7 * weight), 26); orders.push(...list); goals.push({ kind: "orders", need: list.length, tier: 0 }); break; }
      case "rush": {
        const list = customers(Math.max(6, Math.round(12 - d * 5)), weight * 0.8, Math.round(7 * weight), 20);
        orders.push(...list);
        goals.push({ kind: "rush", need: list.length, tier: 0 }); lostAllowed = d < 0.3 ? 3 : 2; break;
      }
      case "make": goals.push({ kind: "make", need: 1, tier: Math.min(9, 6 + Math.round(d * 3.4 * weight)) }); break;
      case "unwrap": {
        const k = Math.min(Math.floor(N * 0.42), Math.round((7 + Math.floor(d * 12)) * weight) + (mods.includes("wrapped") ? 4 : 0));
        const cells = backFirst();
        for (let i = 0; i < k && cells.length; i++) { const c0 = cells.shift()!; kind[c0] = BOX; hp[c0] = 1 + (r() < 0.4 + d * 0.6 ? 1 : 0) + (r() < 0.12 + d * 0.45 ? 1 : 0); hide[c0] = r() < 0.3 ? 1 + Math.floor(r() * Math.max(1, maxT - 2)) : 0; }
        goals.push({ kind: "unwrap", need: k, tier: 0 }); break;
      }
      case "stars": {
        const k = Math.round((4 + Math.floor(d * 6)) * weight);
        const extra = 2 + Math.floor(d * 6) + (mods.includes("wrapped") ? 3 : 0);
        const cells = backFirst();
        for (let i = 0; i < k + extra && cells.length; i++) { const c0 = cells.shift()!; kind[c0] = BOX; hp[c0] = 1 + (r() < 0.4 + d * 0.55 ? 1 : 0) + (r() < 0.12 + d * 0.4 ? 1 : 0); hide[c0] = i < k ? -1 : 0; }
        goals.push({ kind: "stars", need: k, tier: 0 }); break;
      }
      case "thaw": {
        const k = Math.min(Math.floor(N * 0.38), Math.round((7 + Math.floor(d * 10)) * weight) + (mods.includes("frosty") ? 4 : 0));
        const cells = backFirst();
        for (let i = 0; i < k && cells.length; i++) { const c0 = cells.shift()!; kind[c0] = ICE; tier[c0] = 1 + Math.floor(r() * Math.min(4, 1 + d * 4)); hp[c0] = 1 + (r() < 0.6 + d * 0.4 ? 1 : 0); }
        goals.push({ kind: "thaw", need: k, tier: 0 }); break;
      }
      case "boss": {
        const hpB = Math.round(320 + d * 1300);
        boss = { hp: hpB, every: Math.max(3, 6 - Math.floor(d * 3)), count: 1 + Math.floor(d * 2) };
        goals.push({ kind: "boss", need: hpB, tier: 0 });
        // a few gift boxes too
        const cells = backFirst();
        for (let i = 0; i < 2 + Math.floor(d * 4) && cells.length; i++) { const c0 = cells.shift()!; kind[c0] = BOX; hp[c0] = 1 + (r() < d ? 1 : 0); hide[c0] = r() < 0.5 ? 2 + Math.floor(r() * 3) : 0; }
        break;
      }
      case "mixed": {
        const pool: Concept[] = ["orders", "unwrap", "thaw", "stars", "make"];
        const a = pool[Math.floor(r() * pool.length)];
        let b = pool[Math.floor(r() * pool.length)]; if (b === a) b = a === "orders" ? "unwrap" : "orders";
        add(a, 0.65); add(b, 0.65); break;
      }
    }
  };
  add(concept);
  if (concept2) add(concept2, 0.6);
  if (mods.includes("frosty") && !goals.some((g) => g.kind === "thaw")) { const cells = backFirst(); for (let i = 0; i < 3 && cells.length; i++) { const c0 = cells.shift()!; kind[c0] = ICE; tier[c0] = 1; hp[c0] = 1; } }
  // customers who tip sugar: every stage has a few even when orders aren't the target
  if (!goals.some((g) => g.kind === "orders" || g.kind === "rush")) { orders.push(...customers(0, 0.35, 3, 10)); slots = Math.min(slots, 2); }
  // a few candies to start with
  const f = free();
  for (let i = 0; i < Math.min(f.length - 2, 3 + Math.floor(r() * 3)); i++) { const c0 = take(f); kind[c0] = CANDY; tier[c0] = 1 + (r() < 0.3 ? 1 : 0); }
  const p2 = mods.includes("stingy") ? 0.04 : Math.max(0.06, 0.24 - d * 0.16);
  return { w, h, seed: seed * 31 + 5, sugar: 999, p2, slots, kind, tier, hp, hide, orders, goals, boss, lostAllowed };
}

function briefFor(def: StageDef, shop: Shop) {
  const parts = def.goals.map((g) => goalText(g.kind, g.need, g.tier));
  return `${parts.join(" and ")} at ${shop.short}.`;
}
export function goalText(k: GoalKind, need: number, tier: number) {
  switch (k) {
    case "orders": return `Serve ${need} customers`;
    case "rush": return `Serve ${need} rush-hour customers before they walk out`;
    case "make": return `Bake a ${TIER_NAME[tier]} (tier ${tier})`;
    case "unwrap": return `Unwrap all ${need} gift boxes`;
    case "stars": return `Find ${need} gold stars hidden in the gift boxes`;
    case "thaw": return `Thaw all ${need} frozen candies`;
    case "boss": return "Beat the sour gremlin with your merges";
  }
}
