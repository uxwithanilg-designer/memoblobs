// Blockshot Rivals — the match nights. Every stage is one named event in the Blockshot League ("Neon Rumble
// Invitational", "Frozen Gauntlet Cup"…) at one of the twenty arenas against one rival crew, played as eight or nine
// rounds, each a different game with its own target: Free-for-All, Team Deathmatch, Gun Game, King of the Hill,
// Domination, Capture the Flag, Bomb Strike, Elimination, Bounty Hunt, VIP Escort, Blades Only, Sniper Showdown — and on
// every tenth night a Champion round against the crew's champion. Targets, crowds of rivals, their aim and their guns
// all climb with the stage number, so a night takes half an hour and more and keeps getting harder. Fifty nights per
// arena make 1,000 designed stages; after that the remix nights never end: any arena, any crew, a twist or two, and a
// new mix of rounds every time. Everything is seeded by the stage number, so a night is the same for everyone.
import { ARENAS, DESIGNED_STAGES, STAGES_PER_ARENA, arenaIndexOf, type ArenaId, type TimeOfDay, type Weather } from "./arenas";
import { CREW_IDS, CREWS, type CrewId } from "./crews";
import { GUNS, type GunId } from "./gear";
import { makeRng, pick, type Rng } from "./util";

export type RoundKind = "ffa" | "tdm" | "gungame" | "koth" | "dom" | "ctf" | "bomb" | "elim" | "hunt" | "vip" | "blades" | "snipers" | "champion";
export type Concept = "opening" | "teamcup" | "control" | "flags" | "demolition" | "survivor" | "bounty" | "escort" | "showcase" | "precision" | "mayhem" | "showdown" | "finale";
export type Mod = "lowgrav" | "fast" | "vampire" | "bighead" | "headshot" | "night";

export interface Round {
  kind: RoundKind; name: string; goal: string;
  /** kills / seconds / points / captures / round wins / bounties / escorts to win */
  target: number;
  /** fighters on your side (you included; 1 = free-for-all) and how many rivals */
  team: number; foes: number;
  /** the rivals' crews (free-for-all mixes guest crews in) */
  crews: CrewId[];
  /** forced weapons for everyone (blades / snipers rounds) */
  only?: "blades" | "snipers";
}
export interface StagePlan {
  n: number; local: number; arena: ArenaId; crew: CrewId; remix: boolean;
  title: string; target: string; brief: string; concept: Concept;
  time: TimeOfDay; weather: Weather; seed: number;
  /** difficulty 0..1 */
  d: number; skill: number; hpK: number; dmgK: number;
  rounds: Round[]; mods: Mod[]; guns: GunId[];
}

export const KIND_LABEL: Record<RoundKind, string> = {
  ffa: "Free-for-All", tdm: "Team Deathmatch", gungame: "Gun Game", koth: "King of the Hill", dom: "Domination", ctf: "Capture the Flag",
  bomb: "Bomb Strike", elim: "Elimination", hunt: "Bounty Hunt", vip: "VIP Escort", blades: "Blades Only", snipers: "Sniper Showdown", champion: "Champion Duel",
};
export const CONCEPT_LABEL: Record<Concept, string> = {
  opening: "Opening Night", teamcup: "Team Cup", control: "Control Night", flags: "Flag Fest", demolition: "Demolition Night", survivor: "Survivor Series",
  bounty: "Bounty Night", escort: "Escort Duty", showcase: "Skills Showcase", precision: "Precision Night", mayhem: "Mayhem Night", showdown: "Showdown", finale: "Arena Finale",
};
const BRIEF: Record<Concept, string> = {
  opening: "A bit of everything to open the night — warm up fast, the crowd wants a show.",
  teamcup: "Squad nights: stick with your team, trade kills, hold the line.",
  control: "Ground is everything tonight — take the zones and don't give them back.",
  flags: "Flags, flags, flags. Grab theirs, run it home, protect your own.",
  demolition: "Plant the bomb or stop theirs. Rounds are short and sharp.",
  survivor: "No respawns in the elimination rounds. Every life counts.",
  bounty: "Bounties on the board — hunt the marked rivals before they hunt you.",
  escort: "Walk the VIP through the arena alive. Every rival wants them.",
  showcase: "Gun Game, blades and scopes — the League's skills night.",
  precision: "Scopes up. Long lanes, quick heads, patient fingers.",
  mayhem: "Everybody against everybody, all night long.",
  showdown: "The crew's champion is waiting at the end of the night.",
  finale: "The arena's last night. Win every game and beat the champion for the trophy.",
};
const PLANS: Record<Concept, RoundKind[]> = {
  opening: ["ffa", "tdm", "koth", "gungame", "dom", "tdm", "hunt", "ffa"],
  teamcup: ["tdm", "dom", "ctf", "tdm", "koth", "elim", "dom", "tdm"],
  control: ["koth", "dom", "tdm", "koth", "ctf", "dom", "koth", "tdm"],
  flags: ["ctf", "tdm", "ctf", "dom", "vip", "ctf", "koth", "tdm"],
  demolition: ["bomb", "tdm", "bomb", "elim", "dom", "bomb", "koth", "tdm"],
  survivor: ["elim", "ffa", "tdm", "elim", "hunt", "elim", "dom", "ffa"],
  bounty: ["hunt", "ffa", "tdm", "hunt", "gungame", "koth", "hunt", "ffa"],
  escort: ["vip", "tdm", "koth", "vip", "dom", "ctf", "vip", "tdm"],
  showcase: ["gungame", "blades", "tdm", "snipers", "ffa", "gungame", "koth", "blades"],
  precision: ["snipers", "tdm", "elim", "snipers", "dom", "hunt", "snipers", "ffa"],
  mayhem: ["ffa", "gungame", "blades", "ffa", "snipers", "hunt", "gungame", "ffa"],
  showdown: ["tdm", "koth", "ctf", "elim", "dom", "bomb", "hunt", "champion"],
  finale: ["ffa", "tdm", "dom", "ctf", "bomb", "elim", "vip", "hunt", "champion"],
};
const ORDER: Concept[] = ["opening", "teamcup", "control", "bounty", "flags", "showcase", "demolition", "survivor", "escort", "precision", "mayhem"];

const NAMES: Record<RoundKind, string[]> = {
  ffa: ["Every Rival for Themselves", "Free-for-All Frenzy", "Pixel Brawl", "Open Season", "Last Block Standing", "The Scramble", "Chaos in the Plaza", "No Friends Tonight"],
  tdm: ["Squad Up", "Blue vs Red", "Team Clash", "Crew Battle", "Push the Line", "Hold Together", "Trade Fire", "Squad Goals"],
  gungame: ["Gun Ladder", "Climb the Rack", "One of Each", "Arsenal Run", "Weapon Roulette", "The Full Locker"],
  koth: ["King of the Hill", "Hold the Crown", "Hill Wars", "Stand Your Ground", "The Moving Throne", "Top of the Block"],
  dom: ["Take A, B and C", "Three Flags Down", "Zone Control", "Paint the Map Blue", "Hold Two, Win", "Flag Triangle"],
  ctf: ["Capture the Flag", "Grab and Go", "Flag Runner", "Steal the Banner", "Home Run", "Bring It Back"],
  bomb: ["Bomb Strike", "Plant and Hold", "Tick Tock", "Defuse or Die", "Site Control", "The Last Second"],
  elim: ["Elimination", "One Life Each", "Wipe Their Squad", "Clutch Time", "No Second Chances", "Last Squad Standing"],
  hunt: ["Bounty Hunt", "Wanted Posters", "Marked Rivals", "Collect the Bounties", "The Hit List", "Big Game"],
  vip: ["VIP Escort", "Walk Them Home", "Bodyguard Duty", "Protect the Star", "Red Carpet Run", "Safe Passage"],
  blades: ["Blades Only", "Steel Night", "Knife Fight", "Cut and Run", "Edge of the Arena", "No Guns Allowed"],
  snipers: ["Sniper Showdown", "Scopes Only", "Long Shots", "Eagle Eyes", "One Shot, One Kill", "Rooftop Duel"],
  champion: ["Champion Duel", "The Main Event", "Title Fight", "Face the Champion", "Belt on the Line", "The Final Bell"],
};
const ADJ = ["Neon", "Midnight", "Thunder", "Golden", "Crimson", "Frozen", "Blazing", "Sky", "Iron", "Pixel", "Turbo", "Hyper", "Royal", "Shadow", "Lucky", "Wild", "Cosmic", "Electric", "Savage", "Prime", "Rocket", "Chrome", "Velvet", "Atomic"];
const NOUN = ["Clash", "Rumble", "Showdown", "Brawl", "Blitz", "Siege", "Gauntlet", "Rampage", "Derby", "Frenzy", "Uprising", "Gambit", "Fury", "Takedown", "Shootout", "Smackdown", "Scramble", "Riot"];
const EVENT = ["Invitational", "Cup", "Open", "Classic", "Series", "Bash", "Night", "Trophy", "Masters", "Royale", "Grand Prix", "Jam"];

function goalOf(k: RoundKind, target: number, champ: string): string {
  switch (k) {
    case "ffa": return `First to ${target} eliminations — beat every rival`;
    case "tdm": return `Your squad to ${target} kills before theirs`;
    case "gungame": return `Get a kill with each of ${target} guns, then one with your blade`;
    case "koth": return `Hold the hill for ${target} seconds — it moves`;
    case "dom": return `Hold A, B and C — first team to ${target} points`;
    case "ctf": return `Bring their flag home ${target} times`;
    case "bomb": return `Win ${target} bomb rounds — plant it, or stop theirs`;
    case "elim": return `Win ${target} rounds — wipe out their squad, no respawns`;
    case "hunt": return `Take down ${target} marked bounties`;
    case "vip": return `Walk the VIP to the exit ${target} times`;
    case "blades": return `${target} blade eliminations — guns are locked`;
    case "snipers": return `${target} eliminations — snipers only`;
    case "champion": return `Defeat ${champ}`;
  }
}

/** how big a round's target is: it grows with the stage */
function targetOf(k: RoundKind, d: number, r: Rng): number {
  const j = 0.9 + r() * 0.2;
  switch (k) {
    case "ffa": return Math.round((25 + d * 24) * j);
    case "tdm": return Math.round((50 + d * 55) * j / 5) * 5;
    case "gungame": return Math.min(16, Math.round(11 + d * 5));
    case "koth": return Math.round((190 + d * 160) * j / 10) * 10;
    case "dom": return Math.round((320 + d * 260) * j / 10) * 10;
    case "ctf": return d > 0.45 ? 5 : 4;
    case "bomb": return d > 0.5 ? 5 : 4;
    case "elim": return d > 0.5 ? 6 : 5;
    case "hunt": return Math.round(5 + d * 4);
    case "vip": return d > 0.5 ? 4 : 3;
    case "blades": return Math.round((18 + d * 14) * j);
    case "snipers": return Math.round((20 + d * 16) * j);
    case "champion": return 1;
  }
}

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES;
  const ai = arenaIndexOf(n), arena = ARENAS[ai];
  const local = remix ? ((n - 1) % STAGES_PER_ARENA) + 1 : n - ai * STAGES_PER_ARENA;
  const seed = (n * 2654435761) >>> 0;
  const r = makeRng(seed ^ 0x9e3779b9);
  // difficulty: climbs through the 1,000 nights (and a little within each arena), then keeps edging up
  const d = remix ? Math.min(1, 0.86 + (n - DESIGNED_STAGES) / 5000) : Math.min(1, (n - 1) / 820 + (local / STAGES_PER_ARENA) * 0.06);
  const concept: Concept = local === STAGES_PER_ARENA ? "finale" : local % 10 === 0 ? "showdown" : local === 1 && !remix ? "opening" : ORDER[(n * 7 + Math.floor(r() * 3)) % ORDER.length];
  // the rival crew: the arena's home crew on big nights; visiting crews on others
  const home = arena.crew;
  const crew: CrewId = concept === "finale" || concept === "showdown" || local % 3 === 1 ? home : CREW_IDS[(ai + 1 + Math.floor(r() * 18)) % CREW_IDS.length];
  const guests = CREW_IDS.filter((c) => c !== crew);
  const time: TimeOfDay = remix ? pick(r, ["day", "golden", "dusk", "night"] as TimeOfDay[]) : local % 7 === 0 && arena.time !== "night" ? "night" : local % 5 === 0 && arena.time === "day" ? "golden" : arena.time;
  const weather: Weather = remix ? pick(r, ["clear", arena.weather, "rain", "snow", "confetti", "sparkles"] as Weather[]) : local % 4 === 0 ? "clear" : arena.weather;
  const mods: Mod[] = [];
  if (remix) { const pool: Mod[] = ["lowgrav", "fast", "vampire", "bighead", "headshot"]; mods.push(pick(r, pool)); const m2 = pick(r, pool); if (r() < 0.4 && !mods.includes(m2)) mods.push(m2); }
  else if (local % 25 === 13) mods.push("bighead");
  else if (local % 25 === 21) mods.push("vampire");
  // the round list: the concept's plan, with a remix shuffle on remix nights
  let kinds = [...PLANS[concept]];
  if (remix) { const pool: RoundKind[] = ["ffa", "tdm", "gungame", "koth", "dom", "ctf", "bomb", "elim", "hunt", "vip", "blades", "snipers"]; kinds = kinds.map((k, i) => (k === "champion" || r() < 0.5 ? k : pool[(i * 5 + Math.floor(r() * pool.length)) % pool.length])); if (n % 10 === 0 && !kinds.includes("champion")) kinds[kinds.length - 1] = "champion"; }
  const champ = CREWS[crew].champ.name;
  const rounds: Round[] = kinds.map((kind, i) => {
    const late = i / kinds.length;
    const dd = Math.min(1, d + late * 0.06);
    const target = targetOf(kind, dd, r);
    const solo = kind === "ffa" || kind === "gungame" || kind === "blades" || kind === "snipers";
    const team = solo ? 1 : kind === "champion" ? 3 + Math.floor(dd * 2) : 4 + Math.floor(dd * 1.6);
    const foes = solo ? 7 + Math.floor(dd * 4) : kind === "champion" ? 3 + Math.floor(dd * 3) : kind === "elim" || kind === "bomb" ? team + Math.floor(dd * 1.5) : team + (dd > 0.35 ? 1 : 0) + (dd > 0.75 ? 1 : 0);
    const crews: CrewId[] = solo ? [crew, guests[(n + i) % guests.length], guests[(n * 3 + i * 7) % guests.length]] : [crew];
    return {
      kind, name: pick(r, NAMES[kind]), goal: goalOf(kind, target, champ), target, team, foes, crews,
      only: kind === "blades" ? "blades" : kind === "snipers" ? "snipers" : undefined,
    };
  });
  // the guns the rivals carry: their crew's favourites, if they're open by now, plus the basics
  const tier = n * 1.2 + 4;
  const guns = [...new Set([...CREWS[crew].guns.filter((g) => GUNS[g].unlockAt <= tier), "ar", "zip", ...(n > 6 ? ["boom"] : []), ...(n > 14 ? ["burst", "bolt"] : [])])] as GunId[];
  const title = `${pick(r, ADJ)} ${pick(r, NOUN)} ${pick(r, EVENT)}`;
  const target = concept === "finale" ? `Win all ${rounds.length} rounds and beat ${champ} for the ${arena.name} trophy` : concept === "showdown" ? `Win ${rounds.length} rounds, then beat ${champ}` : `Win all ${rounds.length} rounds against the ${CREWS[crew].name}`;
  return {
    n, local, arena: arena.id, crew, remix, title, target, brief: BRIEF[concept], concept, time, weather, seed,
    d, skill: Math.min(0.94, 0.28 + d * 0.62), hpK: 1 + d * 0.55, dmgK: 1 + d * 0.5,
    rounds, mods, guns,
  };
}
