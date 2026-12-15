// Wishwater Isles' stages: 1,200 designed island days (100 on each of the twelve isles), then remix days that never end.
// Every stage is a named day of 10–14 phases spread over the island's zones while the sun crosses the sky — Raider
// Rumble, Junk Camp, Cage Rescue, Sky Obby, Fishing Frenzy, Snack Shack, Treasure Dig, Spy Hunt, Rebuild, Wish Tree
// Defence, Thief Chase — and the island's Rummage Gang machine to finish. New phase kinds and new raccoons arrive over
// the first stages; everything grows tougher, longer and busier as the islands go on. The next phase and the next stage
// begin by themselves, and progress is saved at every phase.
import { DESIGNED_STAGES, ISLANDS, islandOf, type Island, type Mood } from "./islands";
import type { ZoneTag } from "./terrain";

export type PhaseKind = "raid" | "camp" | "rescue" | "obby" | "fish" | "cafe" | "dig" | "spy" | "build" | "defend" | "chase" | "boss";
export type FoeKind = "scamp" | "slinger" | "bruiser" | "bomber" | "kart" | "glider" | "digger" | "thief" | "patcher" | "tank" | "balloon";
export interface PhasePlan {
  kind: PhaseKind; title: string; hint: string; goal: number; zone: ZoneTag; foes: FoeKind[]; alive: number; rate: number; hp: number; dmg: number;
  mood: Mood; seed: number; d: number; tank: boolean;
}
export interface StagePlan { n: number; name: string; island: Island; remix: boolean; phases: PhasePlan[]; d: number; boss: { kind: Island["boss"]; name: string } }

export const KIND_TITLE: Record<PhaseKind, string> = {
  raid: "Raider Rumble", camp: "Junk Camp", rescue: "Cage Rescue", obby: "Sky Obby", fish: "Fishing Frenzy", cafe: "Snack Shack", dig: "Treasure Dig",
  spy: "Spy Hunt", build: "Rebuild", defend: "Wish Tree Defence", chase: "Thief Chase", boss: "Boss Battle",
};
const UNLOCK: Record<Exclude<PhaseKind, "boss">, number> = { raid: 1, rescue: 1, fish: 1, obby: 1, camp: 2, cafe: 2, dig: 3, build: 4, spy: 5, defend: 6, chase: 8 };
const FOE_AT: Record<FoeKind, number> = { scamp: 1, slinger: 1, bruiser: 4, bomber: 8, kart: 14, glider: 26, digger: 36, thief: 20, patcher: 50, tank: 70, balloon: 110 };
const ZONES: Record<Exclude<PhaseKind, "boss">, ZoneTag[]> = {
  raid: ["grove", "farm", "ruins", "village", "beach", "hill"], camp: ["ruins", "farm", "grove", "hill", "cove"], rescue: ["grove", "ruins", "farm", "cove", "hill"],
  obby: ["beach", "cove", "pier"], fish: ["pier"], cafe: ["village"], dig: ["beach", "cove", "ruins"], spy: ["village", "farm", "grove"], build: ["village", "farm", "beach"],
  defend: ["village"], chase: ["village", "grove", "farm"],
};
export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
const pick = <T,>(R: () => number, a: T[]): T => a[Math.floor(R() * a.length) % a.length];

const A1 = ["Coconut", "Mango", "Pineapple", "Seashell", "Sunny", "Breezy", "Bubbly", "Starfish", "Tide", "Lagoon", "Pebble", "Palm", "Rainbow", "Moonlit", "Treasure", "Lucky", "Wobbly", "Jolly", "Sparkle", "Wish"];
const A2 = ["Commotion", "Mayhem", "Ruckus", "Rumpus", "Hullabaloo", "Kerfuffle", "Showdown", "Scramble", "Uproar", "Shenanigans", "Stampede", "Hoopla", "Rescue", "Rumble", "Caper", "Fiesta", "Fracas", "Escapade", "Mischief", "Muddle"];
const MOODS: Mood[] = ["dawn", "day", "day", "day", "sunset", "night", "night", "dawn"];

export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES, R = rng(n * 7919 + 31);
  const island = remix ? ISLANDS[Math.floor(R() * ISLANDS.length)] : islandOf(n);
  const inIsle = remix ? 99 : (n - 1) % 100;
  const d = remix ? 1 : Math.min(1, ((n - 1) / (DESIGNED_STAGES - 1)) * 0.78 + (inIsle / 100) * 0.22);
  const name = `The ${pick(R, A1)} ${pick(R, A2)}`;
  const count = Math.min(14, 10 + Math.round(d * 3) + (R() < 0.45 ? 1 : 0));
  const open = (Object.keys(UNLOCK) as Exclude<PhaseKind, "boss">[]).filter((k) => remix || n >= UNLOCK[k]);
  // a fighting phase first, then a shuffle of everything open: no kind twice in a row, mini-games spread through the day
  const kinds: PhaseKind[] = [n === 1 ? "raid" : pick(R, ["raid", "camp", "rescue"].filter((k) => open.includes(k as Exclude<PhaseKind, "boss">)) as PhaseKind[])];
  const fresh = open.filter((k) => UNLOCK[k] === n && !remix);
  const bag: PhaseKind[] = [];
  while (kinds.length + bag.length < count - 1) bag.push(...[...open].sort(() => R() - 0.5));
  for (const f of fresh) if (!bag.slice(0, count - 2).includes(f)) bag.unshift(f);
  for (let i = 0; kinds.length < count - 1 && i < bag.length * 3; i++) {
    const k = bag[i % bag.length]; if (k === kinds[kinds.length - 1] || (kinds.filter((x) => x === k).length >= 2 && open.length > 4)) continue;
    kinds.push(k);
  }
  while (kinds.length < count - 1) kinds.push("raid");
  kinds.push("boss");
  const foes = (Object.keys(FOE_AT) as FoeKind[]).filter((f) => remix || n >= FOE_AT[f]);
  // the first island eases you in: raccoons hit softer for the first 30 or so stages
  const ease = remix ? 1 : Math.min(1, 0.5 + (n - 1) / 60);
  const moodShift = Math.floor(R() * 2) + (island.nightBias > 0.6 ? 4 : 0);
  let lastZone: ZoneTag | null = null;
  const phases: PhasePlan[] = kinds.map((kind, i) => {
    const mood = MOODS[(Math.floor((i * 6) / count) + moodShift) % MOODS.length];
    const zoneOpts = kind === "boss" ? ["beach", "village"] as ZoneTag[] : ZONES[kind];
    let zone = pick(R, zoneOpts); if (zone === lastZone && zoneOpts.length > 1) zone = zoneOpts[(zoneOpts.indexOf(zone) + 1) % zoneOpts.length];
    lastZone = zone;
    const p: PhasePlan = {
      kind, title: KIND_TITLE[kind], hint: "", goal: 0, zone, foes: foes.filter((f) => f !== "tank" && f !== "balloon" && f !== "thief"), alive: Math.round(9 + d * 14), rate: 1.3 + d * 1.6,
      hp: 1 + d * 4.2, dmg: (0.85 + d * 1.6) * ease, mood, seed: n * 131 + i * 977 + 7, d, tank: foes.includes("tank") && R() < 0.35 + d * 0.4,
    };
    if (foes.includes("balloon") && R() < 0.5) p.foes.push("balloon");
    switch (kind) {
      case "raid": p.goal = Math.round(105 + d * 260 + R() * 14); p.hint = `Splat ${p.goal} raccoon raiders`; break;
      case "camp": p.goal = Math.round(6 + d * 7 + R()); p.hint = `Smash ${p.goal} junk towers`; break;
      case "rescue": p.goal = Math.round(12 + d * 12 + R() * 2); p.hint = `Free ${p.goal} caged villagers`; p.alive = Math.round(p.alive * 0.6); p.rate *= 0.75; break;
      case "obby": p.goal = Math.round(42 + d * 60 + R() * 6); p.hint = "Hop the floating course to the flag"; p.alive = 0; break;
      case "fish": p.goal = Math.round(9 + d * 9 + R() * 2); p.hint = `Catch ${p.goal} fish off the pier`; p.alive = Math.round(2 + d * 5); p.rate *= 0.4; break;
      case "cafe": p.goal = Math.round(18 + d * 22 + R() * 3); p.hint = `Serve ${p.goal} snack orders`; p.alive = Math.round(3 + d * 7); p.rate *= 0.5; break;
      case "dig": p.goal = Math.round(7 + d * 6 + R() * 2); p.hint = `Dig up ${p.goal} treasure chests`; p.alive = Math.round(4 + d * 8); p.rate *= 0.6; break;
      case "spy": p.goal = Math.round(14 + d * 12 + R() * 2); p.hint = `Unmask ${p.goal} raccoon spies`; p.alive = Math.round(3 + d * 6); p.rate *= 0.5; break;
      case "build": p.goal = Math.round(5 + d * 5 + R()); p.hint = `Rebuild ${p.goal} houses`; p.alive = Math.round(4 + d * 8); p.rate *= 0.6; break;
      case "defend": p.goal = Math.round(140 + d * 130); p.hint = `Guard the Wish Tree for ${Math.round(p.goal / 60 * 10) / 10} minutes`; p.alive = Math.min(Math.round(p.alive * 0.85), 6 + Math.round(d * 6)); p.rate *= 0.5; break;
      case "chase": p.goal = 3 + Math.round(d * 3 + R()); p.hint = `Win back ${p.goal} Wish Pearls from the thieves`; p.alive = Math.round(4 + d * 6); break;
      case "boss": p.goal = 1; p.hint = "Blast the machine apart"; p.alive = Math.round(3 + d * 6); p.rate *= 0.7; break;
    }
    return p;
  });
  const bossIsle = remix ? pick(R, ISLANDS) : island;
  return { n, name, island, remix, phases, d, boss: { kind: bossIsle.boss, name: bossIsle.bossName } };
}
