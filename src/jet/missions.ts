// Jetstorm Squadron's operations: 1200 designed (twelve theaters × 100), then remix operations that never end. Every
// stage is a named operation ("Operation Iron Kestrel") of 8–15 mission phases — sweep the skies, intercept the
// bombers, escort the transport, strike the ground targets, sink the fleet, bring down the airships, defend the base —
// ending with a boss: a carrier that launches fighters, a battleship, a flying fortress or a titan airship. The war
// grows: more enemies at once, more of them in all, tougher machines; the squadron's guns grow stronger too. A stage
// runs about 25 minutes at the start and past 45 later on; there's no clock on screen. Saved after every phase.
import { DESIGNED_STAGES, STAGES_PER_THEATER, THEATERS, theaterOf, type TheaterId, type TimeOfDay } from "./theaters";

export type PhaseKind = "sweep" | "intercept" | "escort" | "strike" | "naval" | "airship" | "defend" | "boss";
export type BossKind = "carrier" | "battleship" | "fortress" | "titan";
export interface PhasePlan { no: number; kind: PhaseKind; title: string; hint: string; place: string; count: number; seed: number }
export interface StagePlan {
  n: number; codename: string; theater: TheaterId; local: number; remix: boolean; time: TimeOfDay;
  phases: PhasePlan[];
  /** 0 → 1 over the 1200 stages */
  d: number;
  boss: { kind: BossKind; name: string; hp: number };
  /** the most enemy aircraft in the air at once (before the device's cap) */
  crowd: number;
}

export const KIND_TITLE: Record<PhaseKind, string> = {
  sweep: "Clear the skies", intercept: "Intercept the bombers", escort: "Escort the transport", strike: "Strike the ground targets",
  naval: "Sink the fleet", airship: "Bring down the airships", defend: "Defend the base", boss: "Boss",
};
export const KIND_HINT: Record<PhaseKind, string> = {
  sweep: "Shoot down the enemy fighters", intercept: "Stop the bombers before they reach the base",
  escort: "Keep the transport flying — shoot whatever attacks it", strike: "Bomb and rocket the guns, radars and depots",
  naval: "Missiles and bombs sink ships fastest", airship: "Hit the gondolas and engines", defend: "Hold the line until the waves stop",
  boss: "Take out the weak points one by one",
};
const BOSS_NAME: Record<BossKind, string[]> = {
  carrier: ["Carrier Black Tide", "Carrier Iron Gull", "Carrier Stormhold"],
  battleship: ["Battleship Grim Anvil", "Battleship Red Fang", "Battleship Hammerhead"],
  fortress: ["Sky Fortress Talon", "Sky Fortress Nightfall", "Sky Fortress Ironwing"],
  titan: ["Titan Airship Goliath", "Titan Airship Leviathan", "Titan Airship Colossus"],
};

const ADJ = ["Iron", "Silver", "Crimson", "Thunder", "Midnight", "Golden", "Steel", "Storm", "Burning", "Frozen", "Silent", "Scarlet", "Shadow", "Blazing", "Cobalt", "Granite", "Emerald", "Copper", "Phantom", "Rising", "Northern", "Desert", "Ocean", "Black", "White", "Savage", "Swift", "Distant", "Final", "Broken", "Sacred", "Wild", "Hidden", "Fallen", "Blue", "Amber", "Obsidian", "Radiant", "Howling", "Eternal"];
const NOUN = ["Kestrel", "Anvil", "Talon", "Harpoon", "Lance", "Falcon", "Trident", "Sabre", "Comet", "Hammer", "Arrow", "Lion", "Wolf", "Tempest", "Horizon", "Sentinel", "Bastion", "Javelin", "Typhoon", "Raven", "Griffin", "Meteor", "Cyclone", "Dagger", "Shield", "Spear", "Crown", "Avalanche", "Monsoon", "Phoenix", "Hydra", "Glacier", "Vortex", "Halberd", "Bulwark", "Zenith", "Eclipse", "Maelstrom", "Citadel", "Starfall"];

const hash = (n: number) => { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h >>> 0; };
function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return (s >>> 8) / 16777216; }; }

/** a codename no other stage in the first 1600 shares */
export function codenameOf(n: number) {
  const i = (n * 613 + 7) % (ADJ.length * NOUN.length);
  return `Operation ${ADJ[i % ADJ.length]} ${NOUN[Math.floor(i / ADJ.length) % NOUN.length]}`;
}

const TIMES: TimeOfDay[] = ["dawn", "day", "golden", "dusk", "night"];
const MID: PhaseKind[] = ["sweep", "intercept", "escort", "strike", "naval", "airship", "defend"];

export function stagePlan(n: number): StagePlan {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED_STAGES;
  const R = rng(hash(n) ^ 0xa1e5);
  const ti = remix ? hash(n * 29) % THEATERS.length : Math.floor((n - 1) / STAGES_PER_THEATER);
  const th = THEATERS[ti];
  const local = remix ? ((n - DESIGNED_STAGES - 1) % STAGES_PER_THEATER) + 1 : ((n - 1) % STAGES_PER_THEATER) + 1;
  const d = remix ? Math.min(1, 0.9 + ((n - DESIGNED_STAGES) % 50) * 0.002) : Math.min(1, (n - 1) / (DESIGNED_STAGES - 1));
  const count = 8 + Math.round(d * 6) + (R() < 0.3 ? 1 : 0);
  // the phases: a sweep to open, then the theater's kind of fighting, never the same kind twice running; the boss last
  const kinds: PhaseKind[] = ["sweep"];
  const lean: PhaseKind[] = [];
  for (const l of th.lean) lean.push(l === "fighter" ? "sweep" : l === "bomber" ? "intercept" : l === "heli" ? "defend" : l === "airship" ? "airship" : l === "ship" ? "naval" : "strike");
  if (!th.sea) { /* no fleets inland */ }
  while (kinds.length < count - 1) {
    let k: PhaseKind, tries = 0;
    do { k = R() < 0.45 ? lean[Math.floor(R() * lean.length)] : MID[Math.floor(R() * MID.length)]; tries++; }
    while ((k === kinds[kinds.length - 1] || (k === "naval" && !th.sea)) && tries < 20);
    if (k === "naval" && !th.sea) k = "strike";
    kinds.push(k);
  }
  kinds.push("boss");
  const bossKind: BossKind = th.sea && R() < 0.5 ? (R() < 0.5 ? "carrier" : "battleship") : R() < 0.5 ? "fortress" : "titan";
  const names = BOSS_NAME[bossKind];
  const off = Math.floor(R() * th.places.length);
  const phases: PhasePlan[] = kinds.map((kind, i) => {
    const c =
      kind === "sweep" ? Math.round(18 + d * 50 + R() * 6) :
      kind === "intercept" ? Math.round(8 + d * 20) :
      kind === "escort" ? Math.round(16 + d * 34) :
      kind === "strike" ? Math.round(9 + d * 10) :
      kind === "naval" ? Math.round(4 + d * 6) :
      kind === "airship" ? Math.round(2 + d * 3) :
      kind === "defend" ? Math.round(20 + d * 44) : 1;
    return { no: i + 1, kind, title: KIND_TITLE[kind], hint: KIND_HINT[kind], place: th.places[(off + i) % th.places.length], count: c, seed: hash(n * 97 + i * 13 + 5) };
  });
  const t0 = R() < 0.65 ? 1 : Math.floor(R() * 5);
  return {
    n, codename: codenameOf(n), theater: th.id, local, remix, time: TIMES[t0], phases, d,
    boss: { kind: bossKind, name: names[hash(n * 7) % names.length], hp: 1 + d * 2.5 },
    crowd: Math.round(6 + d * 8),
  };
}

export const whereOf = (p: StagePlan) => p.remix ? `Remix · ${theaterOf(p.theater).name}` : `${theaterOf(p.theater).name} · stage ${p.local} of ${STAGES_PER_THEATER}`;
/** the light at phase i: the operation moves on through the day */
export function timeAt(p: StagePlan, i: number): TimeOfDay {
  const t0 = TIMES.indexOf(p.time), span = Math.min(4 - t0, Math.floor(p.phases.length / 4));
  return TIMES[Math.min(4, t0 + Math.floor((i / Math.max(1, p.phases.length - 1)) * span + 0.0001))];
}
