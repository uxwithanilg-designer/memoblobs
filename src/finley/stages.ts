// Finley's Reef Rescue — the journey's plan. 1,000 designed stages: the twelve seas take turns five stages at a time
// (each sea comes back every 60 stages at a new hour — day, sunset, night, storm), every fifth stage ends in that sea's
// boss, and the other stages each have a mission that shapes their rooms: rescue the fry (pin tanks), open the pearl
// vaults (treasure must reach the fish), clear the shark tanks (every predator must go), cool the fire vents (every lava
// pool must turn to stone), restore the pipeworks (pipe boards) and solve the riddles (what would you do?). A stage is a
// long dive of 8 to 20 rooms that get harder as you go, and the next stage starts by itself. After stage 1,000 the
// remix stages mix seas, hours and missions for ever.
import { SEAS, BOSS_NAME, type BossId, type Sea } from "./worlds";
import { SCENARIOS } from "./choices";
import type { Goal } from "./pins";
import { clamp, hash2, rng, shuffle } from "./util";

export type Mission = "fry" | "pearls" | "sharks" | "lava" | "pipes" | "wits" | "boss";
export type RoomKind = "pin" | "pipe" | "choice";
export interface RoomPlan { kind: RoomKind; seed: number; d: number; goal: Goal; scenario: number; phase: number }
export interface StagePlan { n: number; sea: Sea; si: number; hour: number; mission: Mission; rooms: RoomPlan[]; d: number; title: string; brief: string; remix: boolean; boss: BossId | null; seed: number }
export const DESIGNED = 1000, PER_VISIT = 5;
export const HOURS = ["Day", "Sunset", "Night", "Storm"];
export const MISSION_LABEL: Record<Mission, string> = { fry: "Fry rescued", pearls: "Pearl vaults", sharks: "Shark tanks", lava: "Fire vents cooled", pipes: "Pipeworks", wits: "Riddles solved", boss: "Boss" };
export const MISSION_ICON: Record<Mission, string> = { fry: "🐟", pearls: "🦪", sharks: "🦈", lava: "🌋", pipes: "🚰", wits: "💡", boss: "👑" };
const CYCLE: Mission[] = ["fry", "pearls", "sharks", "pipes", "lava", "wits"];
const MIX: Record<Mission, [number, number, number]> = { fry: [0.72, 0.18, 0.1], pearls: [0.62, 0.38, 0], sharks: [0.8, 0, 0.2], lava: [0.8, 0.2, 0], pipes: [0.3, 0.7, 0], wits: [0.3, 0.2, 0.5], boss: [0.55, 0.25, 0.2] };
const GOAL: Record<Mission, Goal> = { fry: "save", pearls: "gold", sharks: "sharks", lava: "lava", pipes: "save", wits: "save", boss: "save" };

export const difficulty = (n: number) => (n > DESIGNED ? 1 : Math.pow(clamp((n - 1) / 900, 0, 1), 0.8));

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED;
  const r = rng(n * 6271 + 3);
  const visit = Math.floor((n - 1) / PER_VISIT);
  const si = remix ? Math.floor(hash2(n, 3) * SEAS.length) % SEAS.length : visit % SEAS.length;
  const sea = SEAS[si];
  const hour = remix ? Math.floor(hash2(n, 7) * 4) : Math.floor(visit / SEAS.length) % 4;
  const d = difficulty(n);
  const isBoss = n % PER_VISIT === 0;
  const before = n - 1 - Math.floor((n - 1) / PER_VISIT);
  const mission: Mission = isBoss ? "boss" : n === 1 ? "fry" : remix ? CYCLE[Math.floor(hash2(n, 11) * CYCLE.length) % CYCLE.length] : CYCLE[(before + si) % CYCLE.length];
  const count = isBoss ? 6 + Math.floor(d * 6) : 8 + Math.floor(d * 12);
  const mix = MIX[mission];
  const rooms: RoomPlan[] = [];
  const scen = shuffle([...SCENARIOS.keys()], r);
  let si2 = 0;
  for (let i = 0; i < count; i++) {
    const t = r();
    let kind: RoomKind = t < mix[0] ? "pin" : t < mix[0] + mix[1] ? "pipe" : "choice";
    if (n === 1 && i < 2) kind = "pin";
    if (n === 1 && i === 2) kind = "choice";
    if (n <= 2 && kind === "pipe" && i < 4) kind = "pin";
    const rd = clamp(d + (i / count) * 0.12 - 0.05 + (n === 1 ? -0.05 : 0), 0, 1);
    rooms.push({ kind, seed: n * 7907 + i * 131 + 1, d: GOAL[mission] === "sharks" ? Math.max(rd, 0.15) : rd, goal: GOAL[mission], scenario: kind === "choice" ? scen[si2++ % scen.length] : 0, phase: 0 });
  }
  if (isBoss) for (let p = 1; p <= 3; p++) rooms.push({ kind: "pin", seed: n * 7907 + 9000 + p * 17, d: clamp(Math.max(d, 0.22) + 0.08 * p, 0, 1), goal: "boss", scenario: 0, phase: p });
  const boss = isBoss ? sea.boss : null;
  const where = sea.short + (hour ? ` at ${HOURS[hour].toLowerCase()}` : "");
  const title = isBoss ? `Showdown in the ${sea.short}` : `${({ fry: "Rescue in", pearls: "Pearls of", sharks: "Shark Waters of", lava: "Fire Below", pipes: "The Pipeworks of", wits: "Riddles of", boss: "" } as Record<Mission, string>)[mission]} ${mission === "lava" ? "the " + sea.short : sea.short}`;
  const real = rooms.length;
  const brief = isBoss ? `Dive through ${real - 3} rooms, then beat ${BOSS_NAME[sea.boss][0]}, ${BOSS_NAME[sea.boss][1]}, in three tanks.`
    : mission === "fry" ? `Rescue ${real} baby fish trapped across the ${where}.`
    : mission === "pearls" ? `Open ${real} pearl vaults — every pearl must reach the fish.`
    : mission === "sharks" ? `Clear ${real} shark tanks — no predator may survive.`
    : mission === "lava" ? `Cool every lava pool in ${real} fire-vent tanks.`
    : mission === "pipes" ? `Restore the pipeworks: ${real} rooms of pipes and pins.`
    : `Solve ${real} rooms of riddles, pipes and pins.`;
  return { n, sea, si, hour, mission, rooms, d, title, brief, remix, boss, seed: n * 104729 + 7 };
}
