// Sinkhole Havoc's stages: 1,200 designed stages (100 in each of the twelve cities), then remix stages that never
// end. Every stage is a named operation — a run of phases, each in a fresh district of the city with its own goal —
// and the day goes by as you play it (morning, sunset, night, dawn). Phases: Feast (grow to a size), Hit List (swallow
// the marked things), Hole Brawl (swallow rival holes), Coin Rush, Demolition (topple the marked towers with your gun and
// bombs), Train Heist (swallow a running train car by car), Sky Drop (catch what falls from the sky) and, last, the
// city's titan boss. The next phase and the next stage start by themselves; progress is saved at every phase.
import { DESIGNED_STAGES, REALMS, realmOf, type BossKind, type Mood, type Realm } from "./realms";

export type PhaseKind = "grow" | "hunt" | "brawl" | "rush" | "demolish" | "heist" | "catch" | "boss";
export interface PhasePlan {
  kind: PhaseKind; title: string; hint: string; goal: number; target: string[]; targetName: string;
  rivals: number; startLv: number; mood: Mood; seed: number; size: number; trains: boolean; rivalGuns: boolean; district: string;
}
export interface StagePlan { n: number; name: string; realm: Realm; mix: Realm | null; remix: boolean; phases: PhasePlan[]; boss: { kind: BossKind; name: string }; d: number }

export const KIND_TITLE: Record<PhaseKind, string> = { grow: "Feast", hunt: "Hit List", brawl: "Hole Brawl", rush: "Coin Rush", demolish: "Demolition", heist: "Train Heist", catch: "Sky Drop", boss: "Titan Fight" };
export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }
const pick = <T,>(R: () => number, a: T[]): T => a[Math.floor(R() * a.length) % a.length];

const W1 = ["Midnight", "Rush Hour", "Skyline", "Thunder", "Golden", "Hungry", "Bottomless", "Crunchy", "Mega", "Turbo", "Wild", "Silent", "Rumbling", "Endless", "Sugar", "Iron", "Lucky", "Grand", "Jumbo", "Velvet", "Cosmic", "Rocket", "Crimson", "Big City"];
const W2 = ["Gulp", "Feast", "Munch", "Snack", "Swallow", "Buffet", "Crunch", "Banquet", "Slurp", "Gobble", "Chomp", "Rumble", "Vortex", "Nibble", "Plunge", "Dive", "Supper", "Picnic", "Drop", "Sinkhole"];
const MOODS: Mood[] = ["day", "day", "sunset", "night", "night", "dawn"];

export function stageLabel(n: number) { return n > DESIGNED_STAGES ? `Remix ${n - DESIGNED_STAGES}` : `Stage ${n}`; }

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES;
  const R = rng(n * 7919 + 13);
  const realm = remix ? REALMS[Math.floor(R() * REALMS.length)] : realmOf(n);
  const mix = remix ? REALMS[(REALMS.indexOf(realm) + 1 + Math.floor(R() * (REALMS.length - 1))) % REALMS.length] : null;
  const inRealm = remix ? 99 : (n - 1) % 100;
  const d = remix ? 1 : Math.min(1, (n - 1) / 1100 * 0.75 + inRealm / 100 * 0.25);
  const name = `Operation ${pick(R, W1)} ${pick(R, W2)}`;
  const count = 10 + Math.round(d * 3) + (R() < 0.5 ? 1 : 0) + (remix ? 1 : 0);
  // a shuffled run with no kind twice in a row: always at least one brawl; trains and demolition once the city's bigger
  const pool: Exclude<PhaseKind, "boss">[] = ["hunt", "brawl", "rush", "catch", "grow", "demolish", "heist", "brawl", "hunt", "catch", "rush", "heist"];
  const kinds: PhaseKind[] = ["grow"];
  while (kinds.length < count - 1) {
    let k = pick(R, pool), tries = 0;
    while ((k === kinds[kinds.length - 1] || (n <= 2 && (k === "demolish" || k === "heist"))) && tries++ < 12) k = pick(R, pool);
    kinds.push(k);
  }
  if (!kinds.includes("brawl")) kinds[1 + Math.floor(R() * (kinds.length - 1))] = "brawl";
  kinds.push("boss");
  const districts = [...realm.districts].sort(() => R() - 0.5);
  const moodShift = Math.floor(R() * 2) + (realm.nightBias > 0.6 ? 3 : 0);
  const phases: PhasePlan[] = kinds.map((kind, i) => {
    const mood = MOODS[(Math.floor((i * MOODS.length) / count) + moodShift) % MOODS.length];
    const size = kind === "boss" ? 7 : 5 + (d > 0.3 ? 1 : 0) + (R() < 0.4 ? 1 : 0);
    const p: PhasePlan = {
      kind, title: KIND_TITLE[kind], hint: "", goal: 0, target: [], targetName: "", rivals: 3 + Math.round(d * 3) + (R() < 0.5 ? 1 : 0), startLv: kind === "boss" ? 5 : 1, mood,
      seed: n * 131 + i * 977 + 7, size, trains: kind === "heist" || R() < 0.3, rivalGuns: n > 30 && R() < Math.min(0.85, 0.25 + d), district: districts[i % districts.length],
    };
    switch (kind) {
      case "grow": p.goal = Math.min(24, 16 + Math.round(d * 6) + Math.floor(R() * 3)); p.hint = `Swallow everything and grow to size ${p.goal}`; break;
      case "hunt": {
        const opts: [string[], string, number][] = [
          [realm.cars.filter((c) => c !== "scooter"), "vehicles", 1.3], [realm.people, "people", 2.0], [[...realm.street.slice(0, 4)], "street things", 2.0],
          [realm.park.filter((x) => x.includes("tree") || x.includes("oak") || x.includes("pine") || x.includes("palm")), "trees", 1.4], [realm.mid, "buildings", 0.6], [realm.big, "big buildings", 0.35],
        ];
        const [t, nm, k] = pick(R, opts.filter((o) => o[0].length > 0));
        p.target = t; p.targetName = nm; p.goal = Math.max(4, Math.round((14 + d * 16 + Math.floor(R() * 5)) * k)); p.hint = `Swallow ${p.goal} marked ${nm}`; break;
      }
      case "brawl": p.goal = 5 + Math.round(d * 4); p.rivals = 6 + Math.round(d * 5); p.hint = `Swallow ${p.goal} rival holes — and don't get swallowed!`; break;
      case "rush": p.goal = 140 + Math.round(d * 110) + Math.floor(R() * 20) * 2; p.hint = `Grab ${p.goal} coins before the rivals do`; break;
      case "demolish": p.goal = 4 + Math.round(d * 3); p.hint = `Shoot and bomb ${p.goal} marked towers down, then swallow the rubble`; break;
      case "heist": p.goal = 7 + Math.round(d * 6); p.trains = true; p.hint = `Grow, then swallow ${p.goal} cars off the running trains`; break;
      case "catch": p.goal = 16 + Math.round(d * 16); p.hint = `Catch ${p.goal} sky drops in your hole before they land`; break;
      case "boss": p.goal = 1; p.rivals = Math.round(d * 2); p.hint = "Shoot it, bomb it, grow — then swallow the titan!"; break;
    }
    return p;
  });
  const boss = remix ? pick(R, REALMS) : realm;
  return { n, name, realm, mix, remix, phases, boss: { kind: boss.boss, name: boss.bossName }, d };
}
