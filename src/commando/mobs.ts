// Cubeland Commando — the Mob Legion that pours out of the Rift. Twelve kinds join stage by stage: mossy Mosslings
// first, then Bonepicker archers, Skitterlings that pounce, Boomcap mushrooms that run at you and blow up (and blow
// holes in the ground), Gloopcubes that split when you pop them, stone Cragbacks, Emberwings that fly and spit fire,
// Hexers that shield their friends and spread the Blight, Burrowmoles that tunnel up under your feet, Shellbacks you
// have to hit in the head, Blinkwraiths that teleport and swarms of tiny Riftmites. Every world tints them its own way,
// and named champions with glowing auras lead them. Each world ends its stages with its own boss.
import type { BossKind } from "./worlds";

export type MobType = "moss" | "bone" | "skitter" | "boomcap" | "gloop" | "crag" | "ember" | "hexer" | "mole" | "shell" | "blink" | "mite";
/** body plan: which rig it uses and how it moves */
export type Body = "biped" | "tall" | "short" | "big" | "spider" | "cube" | "flyer" | "mole" | "beetle" | "small";
export interface MobDef {
  id: MobType; name: string; hp: number; speed: number; dmg: number; atk: number; reach: number; radius: number; scale: number; gems: number;
  body: Body; unlockAt: number; weight: number;
  /** shoots from range (m), every `cd` s: arrows or fireballs */
  shoot?: { range: number; dmg: number; cd: number; kind: "arrow" | "fireball" };
  /** blows up when it dies (and when it reaches you) */
  boom?: { r: number; dmg: number };
  /** body shots do this fraction of damage (headshots do full) */
  armor?: number;
  /** pounces from this far */
  leap?: number;
  /** shields the mobs around it and spreads the Blight fast */
  hex?: boolean;
  /** teleports next to you */
  blink?: boolean;
  /** tunnels under the ground */
  burrow?: boolean;
  /** splits in two when it dies */
  split?: boolean;
  /** flies at this height */
  fly?: number;
  /** how much Blight it leaves where it walks (cells per second) */
  blight: number;
}
export const MOBS: Record<MobType, MobDef> = {
  moss: { id: "moss", name: "Mossling", hp: 100, speed: 1.75, dmg: 9, atk: 1.1, reach: 1.25, radius: 0.42, scale: 1, gems: 1, body: "biped", unlockAt: 1, weight: 10, blight: 0.4 },
  bone: { id: "bone", name: "Bonepicker", hp: 90, speed: 1.6, dmg: 7, atk: 1, reach: 1.2, radius: 0.4, scale: 1, gems: 2, body: "biped", unlockAt: 2, weight: 4, shoot: { range: 26, dmg: 10, cd: 2.8, kind: "arrow" }, blight: 0.2 },
  skitter: { id: "skitter", name: "Skitterling", hp: 70, speed: 4.4, dmg: 8, atk: 1.4, reach: 1.25, radius: 0.55, scale: 1, gems: 1, body: "spider", unlockAt: 4, weight: 4, leap: 9, blight: 0.3 },
  boomcap: { id: "boomcap", name: "Boomcap", hp: 150, speed: 2.4, dmg: 10, atk: 1, reach: 1.4, radius: 0.5, scale: 1, gems: 3, body: "short", unlockAt: 7, weight: 2, boom: { r: 4.4, dmg: 46 }, blight: 0.6 },
  gloop: { id: "gloop", name: "Gloopcube", hp: 220, speed: 2.1, dmg: 11, atk: 1, reach: 1.3, radius: 0.62, scale: 1.25, gems: 2, body: "cube", unlockAt: 10, weight: 2, split: true, blight: 0.5 },
  crag: { id: "crag", name: "Cragback", hp: 760, speed: 1.5, dmg: 26, atk: 0.75, reach: 1.9, radius: 0.78, scale: 1.6, gems: 6, body: "big", unlockAt: 14, weight: 1.3, blight: 0.4 },
  ember: { id: "ember", name: "Emberwing", hp: 110, speed: 3.2, dmg: 8, atk: 1, reach: 1.4, radius: 0.5, scale: 1, gems: 3, body: "flyer", unlockAt: 19, weight: 1.8, shoot: { range: 22, dmg: 12, cd: 3.2, kind: "fireball" }, fly: 3.4, blight: 0 },
  hexer: { id: "hexer", name: "Hexer", hp: 180, speed: 1.6, dmg: 8, atk: 1, reach: 1.25, radius: 0.42, scale: 1.05, gems: 4, body: "tall", unlockAt: 25, weight: 1, hex: true, blight: 2.4 },
  mole: { id: "mole", name: "Burrowmole", hp: 160, speed: 3.6, dmg: 13, atk: 1.2, reach: 1.3, radius: 0.5, scale: 1.05, gems: 3, body: "mole", unlockAt: 32, weight: 1.4, burrow: true, blight: 0.2 },
  shell: { id: "shell", name: "Shellback", hp: 300, speed: 1.9, dmg: 13, atk: 1, reach: 1.4, radius: 0.6, scale: 1.1, gems: 4, body: "beetle", unlockAt: 40, weight: 1.6, armor: 0.35, blight: 0.3 },
  blink: { id: "blink", name: "Blinkwraith", hp: 200, speed: 2.6, dmg: 18, atk: 1.1, reach: 1.5, radius: 0.45, scale: 1.25, gems: 5, body: "tall", unlockAt: 48, weight: 0.9, blink: true, blight: 0.5 },
  mite: { id: "mite", name: "Riftmite", hp: 36, speed: 5, dmg: 5, atk: 1.6, reach: 1, radius: 0.32, scale: 0.6, gems: 1, body: "small", unlockAt: 56, weight: 3, blight: 0.15 },
};
export const MOB_TYPES = Object.keys(MOBS) as MobType[];

/** the names champions go by: "<first> the <second>" */
const CHAMP_A = ["Grumble", "Mosswart", "Crackjaw", "Glimmer", "Rattlebones", "Gloopus", "Ashwing", "Hexley", "Dirtnose", "Shellshock", "Flicker", "Snapper", "Boulderbelly", "Vinegrip", "Sporeling", "Grimtooth", "Pebblefist", "Gnarlroot", "Cinders", "Murk"];
const CHAMP_B = ["Mighty", "Unbreakable", "Swift", "Rotten", "Loud", "Enormous", "Grinning", "Furious", "Glowing", "Hollow", "Tireless", "Stinky", "Stubborn", "Ancient", "Toothy", "Wild"];
export const champName = (seed: number) => `${CHAMP_A[seed % CHAMP_A.length]} the ${CHAMP_B[Math.floor(seed / CHAMP_A.length) % CHAMP_B.length]}`;

export interface BossDef { kind: BossKind; hp: number; speed: number; dmg: number; scale: number; moves: string[] }
export const BOSSES: Record<BossKind, BossDef> = {
  golem: { kind: "golem", hp: 17000, speed: 2.0, dmg: 34, scale: 3.4, moves: ["charge", "slam", "summon", "boulder"] },
  queen: { kind: "queen", hp: 14500, speed: 2.4, dmg: 26, scale: 3.0, moves: ["brood", "web", "charge"] },
  colossus: { kind: "colossus", hp: 20000, speed: 1.5, dmg: 40, scale: 4.2, moves: ["stomp", "fireballs", "boulder"] },
  monarch: { kind: "monarch", hp: 18000, speed: 1.8, dmg: 30, scale: 3.6, moves: ["pools", "hop", "brood"] },
  herald: { kind: "herald", hp: 22000, speed: 2.0, dmg: 36, scale: 3.8, moves: ["blinkstrike", "fireballs", "summon", "stomp"] },
};
