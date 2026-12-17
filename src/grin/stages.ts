// Grinjack's stages: 1200 designed stages (each of the twelve levels leads a run of them in turn), then remix stages
// that never end. A stage is a run of floors — each a named mission (find the fragments, restore the power, clear the
// floor, free the lost explorers, outrun Grinjack) — and ends on the boss floor. Later stages are bigger, darker and
// busier, and their floors "noclip" into other levels on the way down. The next floor and the next stage start by
// themselves after the elevator ride.
import { LEVELS, levelAt, type Level } from "./levels";
import { rng, hash2, pick, shuffle, clamp } from "./rng";
import type { FloorSpec, MissionKind } from "./maze";

export const DESIGNED_STAGES = 1200;
export interface FloorPlan { no: number; kind: MissionKind; name: string; level: Level; spec: FloorSpec; grinDelay: number }
export interface StagePlan { n: number; name: string; level: Level; floors: FloorPlan[]; diff: number; remix: boolean }

export const MISSION_INFO: Record<MissionKind, { title: string; hint: string; color: string; goal: string }> = {
  fragments: { title: "Find the fragments", hint: "Collect every glowing fragment to open the exit", color: "#FFE14A", goal: "Fragments" },
  blackout: { title: "Lights out", hint: "The power is down: find the fuses to bring the lamps back", color: "#7AD8FF", goal: "Fuses" },
  purge: { title: "Clear the floor", hint: "Pop the things that live here to open the exit", color: "#FF5A7A", goal: "Cleared" },
  rescue: { title: "Lost explorers", hint: "Free the explorers trapped in cages", color: "#7CFF8A", goal: "Freed" },
  chase: { title: "Run!", hint: "Grinjack is already awake. Get to the exit", color: "#FF8A3A", goal: "Exit" },
  boss: { title: "The boss floor", hint: "Light him up until he unwinds", color: "#B06AFF", goal: "Boss" },
};

const STAGE_A = ["The Long", "Endless", "Humming", "Quiet", "Flickering", "Damp", "Hollow", "Crooked", "Lost", "Velvet", "Static", "Paper", "Midnight", "Grinning", "Wind-Up", "Last", "Silent", "Neon", "Frozen", "Sunken"];
const STAGE_B = ["Hallways", "Shift", "Party", "Hum", "Maze", "Deep End", "Lights", "Corridors", "Hour", "Spring", "Detour", "Floors", "Echo", "Carpet", "Overtime", "Grin", "Rooms", "Exit", "Lullaby", "Music Box"];
const FLOOR_N: Record<MissionKind, string[]> = {
  fragments: ["Shard Hunt", "Glow Trail", "Pieces of Home", "The Bright Bits", "Fragment Run", "Lost and Found", "Light Shards", "Scatterglow"],
  blackout: ["Power Cut", "Dead Bulbs", "Fuse Box Blues", "Dark Shift", "Lights Out", "Brownout", "No Signal", "Breaker Room"],
  purge: ["Pest Control", "Clean Sweep", "Pop Them All", "Lights On Them", "Hall Cleaner", "Crowd Control", "Bright Purge", "Last Laugh"],
  rescue: ["Lost Explorers", "Open the Cages", "Search Party", "No One Left Behind", "Missing Persons", "Cage Run", "Find the Crew", "Helping Hands"],
  chase: ["Run!", "He's Awake", "Wind-Up Panic", "Don't Look Back", "Spring Loaded", "The Grin Chase", "Full Sprint", "Crank Turning"],
  boss: ["The Big Box", "Showtime", "Final Crank", "Jack's Stage", "Grand Finale", "The Last Spring"],
};

export function stageDiff(n: number) { return clamp(0.6 + Math.log2(1 + (n - 1) / 3) * 1.15 + (n - 1) * 0.004, 0, 10); }
export const stageLabel = (n: number) => `Stage ${n}`;

export function stagePlan(n: number): StagePlan {
  const remix = n > DESIGNED_STAGES, seed = Math.floor(hash2(n, remix ? 991 : 17) * 1e9) + n * 131;
  const R = rng(seed), diff = remix ? clamp(8.5 + R() * 1.5, 0, 10) : stageDiff(n);
  const level = remix ? pick(R, LEVELS) : levelAt(n - 1);
  const nFloors = n === 1 ? 4 : 4 + (n >= 6 ? 1 : 0) + (n >= 30 ? 1 : 0) + (remix && R() < 0.4 ? 1 : 0);
  // the middle floors: a shuffled mix of missions, never the same one twice in a row
  const pool: MissionKind[] = n === 1 ? ["purge", "chase"] : ["fragments", "blackout", "purge", "rescue", "chase", "fragments", "blackout", "rescue"];
  const mids: MissionKind[] = [];
  let bag = shuffle(R, [...pool]);
  while (mids.length < nFloors - 2) { if (!bag.length) bag = shuffle(R, [...pool]); const k = bag.pop()!; if (mids.length && mids[mids.length - 1] === k) { bag.unshift(k); if (bag.length === 1) { mids.push(k); bag.pop(); } continue; } mids.push(k); }
  const kinds: MissionKind[] = ["fragments", ...mids, "boss"];
  const floors: FloorPlan[] = kinds.map((kind, i) => {
    const noclip = !remix ? n >= 13 && i > 0 && kind !== "boss" && R() < 0.32 : kind !== "boss" && R() < 0.55;
    const lv = noclip ? pick(R, LEVELS.filter((l) => l.id !== level.id)) : level;
    const d = clamp(diff + i * 0.25, 0, 10);
    const size = kind === "boss" ? 9 + Math.floor(d / 4) : Math.round(clamp(8 + d * 1.35 + R() * 2.5 + (kind === "chase" ? 2 : 0), 8, 25));
    const w = size, h = kind === "boss" ? size : Math.round(clamp(size + (R() - 0.5) * 4, 8, 25));
    const cells = w * h;
    const enemies = Math.round(clamp((6 + d * 3.2) * (cells / 100) * (kind === "purge" ? 1.7 : kind === "chase" ? 0.6 : kind === "boss" ? 0.5 : 1), 4, 60));
    const need = kind === "fragments" ? clamp(3 + Math.floor(d * 0.45), 3, 8) : kind === "blackout" ? 3 : kind === "rescue" ? clamp(2 + Math.floor(d / 3), 2, 5)
      : kind === "purge" ? Math.max(4, Math.round(enemies * 0.7)) : kind === "chase" ? 4 : 1;
    const spec: FloorSpec = { seed: seed + i * 7919 + 3, w, h, level: lv, kind, diff: d, need, enemies, braid: 0.16 + R() * 0.16, rooms: Math.max(1, Math.round(cells / 45) + Math.floor(R() * 2)) };
    const grinDelay = kind === "chase" ? 4 : kind === "boss" ? 0 : Math.round(clamp(46 - d * 3 + R() * 10, 16, 55));
    return { no: i + 1, kind, name: pick(R, FLOOR_N[kind]), level: lv, spec, grinDelay };
  });
  const name = n === 1 ? "Welcome to the Halls" : `${pick(R, STAGE_A)} ${pick(R, STAGE_B)}`;
  return { n, name, level, floors, diff, remix };
}
/** a rough play time, for the stage card */
export function stageMinutes(p: StagePlan) { let m = 0; for (const f of p.floors) m += f.kind === "boss" ? 4 : 2 + (f.spec.w * f.spec.h) / 55; return Math.round(m); }
