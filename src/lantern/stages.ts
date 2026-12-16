// Lanternlost — the stages. 20 worlds × 50 designed stages, then endless remix stages that mix two worlds (one's look
// and music with the other's floor plan and what walks it) with new seeds, so stage 1001 and on never feel like a
// replay. Every stage is a new floor of the halls, built from its seed, with one of eight ways out; they come in one by
// one over the first stages and then rotate so two stages in a row are never the same. Every world has a Warden in its
// middle (stage 25) and at its end (50): its keeper hunts you while you throw three breakers.
// Difficulty climbs with the stage number (stage 1 is a gentle first walk), reaches its full design level around stage
// 850 and keeps creeping up through 1000 and the remix: bigger floors, more to find, darker halls, fewer places to
// hide, a hungrier lantern, quicker things that see and hear further, and more of them.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, PER_WORLD, WORLDS, type MonKind } from "./worlds";

export type StageType = "glimmer" | "keys" | "blackout" | "chase" | "holdout" | "echo" | "shift" | "signal" | "boss";

export interface MonDef { kind: MonKind; count: number }

export interface StageDef {
  n: number;
  /** the world (look, light, music); w2: the remix partner (floor plan and what walks it) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty: 0.05 at stage 1 → 1 at stage 850 → 1.03+ in the remix */
  d: number;
  seed: number;
  remix: boolean;
  /** the floor plan: cells across and down, tiles per cell */
  cols: number; rows: number; cell: number;
  /** what you need: glimmers, keycards, fuses, seconds to hold out, radio beacons, breakers (boss) */
  glimmers: number; keys: number; fuses: number; hold: number; beacons: number; breakers: number;
  /** echo: how far behind you it walks (s); shift: seconds between the halls rearranging */
  echoDelay: number; shiftT: number;
  mons: MonDef[];
  /** the things: walk and chase speed (tiles/s), how far they see / hear (×), how much the floor steers them to you */
  walk: number; rush: number; sight: number; hear: number; director: number;
  /** seconds before anything starts to roam */
  grace: number;
  /** share of rooms with a lamp burning; share of hiding places kept */
  lit: number; hide: number;
  /** lantern drain (share per second), batteries, flares and hearts on the floor; tokens to collect */
  drain: number; batteries: number; flares: number; hearts: number; tokens: number;
  /** hazards on the floor (0..1) */
  haz: number;
  title: string;
  /** 0 = no boss, 1 = mid-world Warden, 2 = the world's last one */
  boss: 0 | 1 | 2;
  bossName: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  glimmer: "Glimmer Hunt", keys: "Keycards", blackout: "Blackout", chase: "The Chase", holdout: "Hold Out", echo: "Echo Halls", shift: "Shifting Halls", signal: "Lost Signal", boss: "Warden",
};
export const TYPE_ICON: Record<StageType, string> = {
  glimmer: "✨", keys: "💳", blackout: "⚡", chase: "🏃", holdout: "⏳", echo: "👣", shift: "🌀", signal: "📻", boss: "👁️",
};

/** what you have to do, as one short line */
export function goalText(d: StageDef): string {
  switch (d.type) {
    case "glimmer": return `Collect ${d.glimmers} glimmers to wake the lift`;
    case "keys": return d.keys === 1 ? "Find the keycard and open the lift door" : `Find ${d.keys} keycards to open the way to the lift`;
    case "blackout": return `Lights out. Bring ${d.fuses} fuses to the breaker box`;
    case "chase": return "Something is right behind you. RUN to the lift!";
    case "holdout": return `Stay alive for ${Math.round(d.hold)} s until the lift arrives`;
    case "echo": return `Collect ${d.glimmers} glimmers — your echo follows your steps`;
    case "shift": return `Collect ${d.glimmers} glimmers while the halls rearrange`;
    case "signal": return `Follow the radio to ${d.beacons} beacons, in order`;
    case "boss": return `Throw ${d.breakers} breakers while ${d.bossName} hunts you`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  glimmer: { icon: "✨", text: "Glimmers glow through the dark. Grab them all and the lift wakes up — follow the arrow to it." },
  keys: { icon: "💳", text: "Keycards: each coloured door opens for its own card. The last door leads to the lift." },
  blackout: { icon: "⚡", text: "Blackout: only your lantern works. Carry every fuse to the breaker box and the lights come back." },
  chase: { icon: "🏃", text: "The Chase: don't stop. Follow the arrows on the floor, sprint the straights, and use a flare if it gets close." },
  holdout: { icon: "⏳", text: "Hold Out: keep moving, hide when it hunts, and the lift comes when the clock runs out." },
  echo: { icon: "👣", text: "Echo Halls: your echo walks your exact path a few seconds behind. Keep moving — never double back." },
  shift: { icon: "🌀", text: "Shifting Halls: when the floor rumbles, the walls move. Watch for new doorways — and new dead ends." },
  signal: { icon: "📻", text: "Lost Signal: the radio clicks faster as you get close to the next beacon. Find them in order." },
  boss: { icon: "👁️", text: "Warden: throw each breaker (stand on it). The Warden charges in a straight line — step aside and it hits the wall." },
};

const FULL = 850;
const ADJ = ["Humming", "Empty", "Damp", "Flickering", "Endless", "Quiet", "Hollow", "Forgotten", "Yellowed", "Wrong", "Sleepless", "Buzzing", "Drifting", "Faded", "Looping", "Tilted", "Stale", "Blank", "Lonely", "Midnight", "Static", "Sunken", "Crooked", "Familiar", "Unlit", "Leftover", "Silent", "Watching", "Last", "Liminal"];
const NOUN = ["Halls", "Rooms", "Corridors", "Doorways", "Lights", "Floors", "Exits", "Corners", "Stairwells", "Hallways", "Lobbies", "Echoes", "Signs", "Carpets", "Vents", "Shadows", "Tiles", "Turns", "Thresholds", "Passages", "Wings", "Spaces", "Loops", "Landings", "Archways", "Hours", "Footsteps", "Windows", "Mazes", "Dreams"];
const ORDER: StageType[] = ["glimmer", "keys", "signal", "blackout", "echo", "holdout", "glimmer", "shift", "chase", "keys", "blackout", "signal", "glimmer", "holdout", "echo", "chase", "shift", "keys"];
/** the first stages bring the ways out in one by one */
const EARLY: StageType[] = ["glimmer", "glimmer", "keys", "glimmer", "blackout", "chase", "signal", "glimmer", "holdout", "keys", "echo", "shift", "glimmer", "blackout", "signal", "chase", "keys", "holdout", "echo", "shift", "glimmer", "signal", "blackout", "keys"];
/** when each extra thing first joins the main one */
const UNLOCK: Partial<Record<MonKind, number>> = { skitter: 7, grinner: 13, mimic: 19, watcher: 28, howler: 36, drifter: 44, hummer: 1 };

function baseD(n: number) {
  if (n > DESIGNED) return 1.03 + Math.min(0.09, (n - DESIGNED) / 5000);
  const k = n / FULL;
  return k <= 1 ? 0.05 + 0.95 * Math.pow(k, 0.7) : 1 + 0.03 * Math.min(1, (n - FULL) / (DESIGNED - FULL));
}

function typeFor(n: number, w: number, local: number, r: Rng): StageType {
  if (n <= DESIGNED && (local === 25 || local === 50)) return "boss";
  if (n > DESIGNED && n % 25 === 0) return "boss";
  if (n <= EARLY.length) return EARLY[n - 1];
  if (n > DESIGNED) return r.pick(ORDER);
  const at = (k: number) => ORDER[((k + w * 5) % ORDER.length + ORDER.length) % ORDER.length];
  let t = at(n);
  const prev = local === 26 || local === 1 ? null : at(n - 1);
  if (t === prev) t = at(n + 1);
  return t;
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0x1a47, 29));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD); local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    const R = n - DESIGNED - 1;
    local = (R % PER_WORLD) + 1;
    w = hash(Math.floor(R / 7), 59) % WORLDS.length;
    w2 = (w + 1 + (hash(R, 103) % (WORLDS.length - 1))) % WORLDS.length;
  }
  const type = typeFor(n, w, local, r);
  let d = baseD(n);
  if (!remix) d += (local / PER_WORLD - 0.5) * 0.05;
  if (n <= 3) d = 0.03 + n * 0.02;
  d = clamp(d, 0.03, 1.14);
  const dk = Math.min(1, d), over = Math.max(0, d - 1);
  const boss: 0 | 1 | 2 = type !== "boss" ? 0 : remix ? (n % 50 === 0 ? 2 : 1) : local === 50 ? 2 : 1;
  const PW = WORLDS[w2];
  const cell = PW.cell;
  const scale = 6 / cell;
  let cols = Math.round((3 + dk * 3.4 + over * 2) * scale + 0.3), rows = Math.round((3 + dk * 2.6 + over * 1.5) * scale + 0.3);
  if (type === "boss") { cols += 1; rows += 1; }
  if (type === "holdout") { cols = Math.max(3, cols - 1); }
  if (type === "chase") { cols = Math.round((6 + dk * 3 + over) * scale); rows = Math.max(3, Math.round((3 + dk * 1.5) * scale)); }
  if (n <= 2) { cols = 3; rows = 3; }
  cols = clamp(cols, 3, 9); rows = clamp(rows, 3, 7);
  // what walks the floor: the world's own, and from the early stages on, others join it
  const mons: MonDef[] = [];
  const main = PW.main;
  if (type === "chase") mons.push({ kind: main === "mimic" || main === "grinner" || main === "drifter" ? "hummer" : main, count: 1 });
  else {
    mons.push({ kind: main, count: main === "howler" ? 2 : 1 });
    if (main !== "howler" && type !== "boss" && cols * rows >= 30 && r.chance(dk * 0.3 + over)) mons[0].count = 2;
    const pool = PW.extra.filter((k) => n > DESIGNED || n >= (UNLOCK[k] ?? 1));
    const want = type === "boss" ? (dk > 0.6 ? 1 : 0) : dk < 0.12 ? 0 : (r.chance(0.5 + dk * 0.4) ? 1 : 0) + (dk > 0.6 && r.chance(dk * 0.4 + over * 2) ? 1 : 0) + (over > 0.06 && r.chance(over * 2.5) ? 1 : 0);
    const left = pool.slice();
    for (let k = 0; k < want && left.length; k++) {
      const kind = left.splice(r.int(0, left.length - 1), 1)[0];
      if (mons.some((m) => m.kind === kind)) continue;
      mons.push({ kind, count: kind === "howler" ? 2 : kind === "watcher" ? 1 + Math.round(dk * 1.5) : 1 });
    }
    if (type === "echo") mons.push({ kind: "echo", count: 1 });
    if (type === "boss") mons.unshift({ kind: "warden", count: 1 });
  }
  const area = cols * rows * cell * cell;
  const bossName = boss === 2 ? `THE GRAND ${WORLDS[w2].boss.replace(/^THE /, "")}` : WORLDS[w2].boss;
  return {
    n, w, w2, local, type, d, seed: hash(n, 0x7a11, remix ? 11 : 5), remix, cols, rows, cell,
    glimmers: type === "glimmer" || type === "shift" ? Math.min(11, 3 + Math.round(dk * 5 + over * 3)) : type === "echo" ? Math.min(8, 3 + Math.round(dk * 3 + over * 2)) : 0,
    keys: type === "keys" ? Math.min(4, 1 + Math.round(dk * 2) + (over > 0.06 ? 1 : 0)) : 0,
    fuses: type === "blackout" ? Math.min(6, 2 + Math.round(dk * 3 + over * 2)) : 0,
    hold: type === "holdout" ? Math.round(40 + dk * 45 + over * 25) : 0,
    beacons: type === "signal" ? (dk < 0.45 ? 3 : over > 0.06 ? 5 : 4) : 0,
    breakers: type === "boss" ? 3 : 0,
    echoDelay: clamp(7.5 - dk * 3.2 - over * 2, 3.2, 8),
    shiftT: clamp(15 - dk * 6 - over * 3, 7, 16),
    mons,
    walk: 1.3 + dk * 0.9 + over * 0.3,
    rush: type === "chase" ? 3.8 + dk * 0.55 + over * 0.2 : 2.8 + dk * 0.75 + over * 0.15,
    sight: 0.62 + dk * 0.33 + over * 0.15,
    hear: 0.6 + dk * 0.5 + over * 0.3,
    director: clamp(type === "holdout" ? 0.4 + dk * 0.4 : 0.08 + dk * 0.34 + over * 0.15, 0, 1),
    grace: n === 1 ? 999 : n <= 3 ? 12 : type === "chase" ? 1.8 : type === "holdout" ? 2 : Math.max(2.5, 9 - dk * 6),
    lit: type === "blackout" ? 0 : clamp(WORLDS[w].litK * (1.05 - dk * 0.5 - over * 0.3), 0.15, 0.95),
    hide: clamp(1 - dk * 0.45 - over * 0.3, 0.35, 1),
    drain: 0.0035 + dk * 0.005 + over * 0.003,
    batteries: Math.max(1, Math.round(area / 300 - dk * 1.2)),
    flares: dk < 0.5 ? 2 : 1,
    hearts: 1 + (dk > 0.55 && area > 1100 ? 1 : 0),
    tokens: 6 + Math.round(dk * 6),
    haz: PW.hazard === "none" ? 0 : n < 4 ? 0 : clamp(0.25 + dk * 0.6 + over * 0.3, 0, 1),
    title: type === "boss" ? bossName : `The ${r.pick(ADJ)} ${r.pick(NOUN)}`, boss, bossName,
  };
}

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name} × ${WORLDS[d.w2].name}` : WORLDS[d.w].name;
}
