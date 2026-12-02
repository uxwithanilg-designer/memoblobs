// Emberwood Nights — the creatures of the night (Last Block Standing's horde, re-dressed). Eleven kinds join stage by stage (shamblers first, then runners,
// crawlers, brutes, spitters, boomers, riot-armoured ones, screamers, leapers, tanks and the little swarmers), every
// world dresses them in what its people were wearing, and every so often a named elite with a glowing aura leads them.
// Each world ends its stages with its own boss. Numbers here are the base; stages scale them up (see stages.ts).
import type { BossKind } from "./worlds";

export type ZType = "walker" | "runner" | "crawler" | "brute" | "spitter" | "boomer" | "armored" | "screamer" | "leaper" | "tank" | "mini";
export type Build = "normal" | "thin" | "fat" | "big" | "small" | "low";
export interface ZDef {
  id: ZType; name: string; hp: number; speed: number; dmg: number; atk: number; reach: number; radius: number; scale: number; coins: number;
  build: Build; unlockAt: number; weight: number;
  /** spits acid from range (m), every `cd` s */
  spit?: { range: number; dmg: number; cd: number };
  /** blows up when it dies (and when it reaches you) */
  boom?: { r: number; dmg: number };
  /** body shots do this fraction of damage (headshots do full) */
  armor?: number;
  /** jumps at you from this far */
  leap?: number;
  /** speeds up the zombies around it */
  scream?: boolean;
}
export const ZOMBIES: Record<ZType, ZDef> = {
  walker: { id: "walker", name: "Ashen Hood", hp: 100, speed: 1.7, dmg: 9, atk: 1.1, reach: 1.25, radius: 0.42, scale: 1, coins: 1, build: "normal", unlockAt: 1, weight: 10 },
  runner: { id: "runner", name: "Shadow Stalker", hp: 64, speed: 4.6, dmg: 7, atk: 1.4, reach: 1.2, radius: 0.38, scale: 0.97, coins: 1, build: "thin", unlockAt: 2, weight: 5 },
  crawler: { id: "crawler", name: "Mire Crawler", hp: 80, speed: 2.8, dmg: 8, atk: 1.2, reach: 1.15, radius: 0.42, scale: 1, coins: 1, build: "low", unlockAt: 5, weight: 3 },
  brute: { id: "brute", name: "Barkhide", hp: 700, speed: 1.55, dmg: 24, atk: 0.75, reach: 1.9, radius: 0.75, scale: 1.55, coins: 6, build: "fat", unlockAt: 8, weight: 1.4 },
  spitter: { id: "spitter", name: "Ember Witch", hp: 120, speed: 1.6, dmg: 7, atk: 1, reach: 1.25, radius: 0.42, scale: 1.02, coins: 3, build: "thin", unlockAt: 12, weight: 2, spit: { range: 19, dmg: 11, cd: 3.2 } },
  boomer: { id: "boomer", name: "Pyre Monk", hp: 180, speed: 1.9, dmg: 10, atk: 1, reach: 1.4, radius: 0.62, scale: 1.25, coins: 3, build: "fat", unlockAt: 16, weight: 1.6, boom: { r: 4.2, dmg: 42 } },
  armored: { id: "armored", name: "Antler Guard", hp: 260, speed: 1.8, dmg: 12, atk: 1, reach: 1.3, radius: 0.48, scale: 1.08, coins: 4, build: "normal", unlockAt: 22, weight: 1.8, armor: 0.4 },
  screamer: { id: "screamer", name: "Howler", hp: 150, speed: 2.1, dmg: 8, atk: 1, reach: 1.25, radius: 0.42, scale: 1, coins: 4, build: "thin", unlockAt: 30, weight: 0.9, scream: true },
  leaper: { id: "leaper", name: "Night Leaper", hp: 130, speed: 3.4, dmg: 14, atk: 1.2, reach: 1.3, radius: 0.4, scale: 0.98, coins: 3, build: "thin", unlockAt: 38, weight: 1.6, leap: 10 },
  tank: { id: "tank", name: "Stumpgiant", hp: 2600, speed: 1.35, dmg: 38, atk: 0.6, reach: 2.6, radius: 1.05, scale: 2.2, coins: 25, build: "big", unlockAt: 45, weight: 0.35 },
  mini: { id: "mini", name: "Wisp", hp: 34, speed: 5, dmg: 5, atk: 1.6, reach: 1, radius: 0.3, scale: 0.62, coins: 1, build: "small", unlockAt: 52, weight: 3 },
};
export const ZTYPES = Object.keys(ZOMBIES) as ZType[];

/** the names elites go by: "<first> the <second>" */
const ELITE_A = ["Grimtusk", "Ashfang", "Hollowjaw", "Mossback", "Briar", "Thornmaw", "Cinder", "Gloam", "Rook", "Bramble", "Mirefang", "Soot", "Nettle", "Howlgrim", "Wick", "Barrow", "Sable", "Fenwick", "Knot", "Ravel"];
const ELITE_B = ["Hungry", "Unkillable", "Swift", "Burning", "Howling", "Huge", "Grinning", "Furious", "Glowing", "Hollow", "Tireless", "Moonstruck", "Stubborn", "Ancient", "Toothy", "Wild"];
export const eliteName = (seed: number) => `${ELITE_A[seed % ELITE_A.length]} the ${ELITE_B[Math.floor(seed / ELITE_A.length) % ELITE_B.length]}`;

export interface BossDef { kind: BossKind; hp: number; speed: number; dmg: number; scale: number; moves: string[] }
export const BOSSES: Record<BossKind, BossDef> = {
  brute: { kind: "brute", hp: 16000, speed: 2.1, dmg: 34, scale: 3.4, moves: ["charge", "slam", "summon"] },
  queen: { kind: "queen", hp: 14000, speed: 1.7, dmg: 26, scale: 3.2, moves: ["brood", "acid", "summon"] },
  colossus: { kind: "colossus", hp: 20000, speed: 1.5, dmg: 40, scale: 4.2, moves: ["stomp", "boulder", "charge"] },
  abom: { kind: "abom", hp: 18000, speed: 1.8, dmg: 30, scale: 3.6, moves: ["pools", "sweep", "acid"] },
  titan: { kind: "titan", hp: 22000, speed: 1.9, dmg: 36, scale: 3.8, moves: ["charge", "stomp", "summon", "boulder"] },
};
