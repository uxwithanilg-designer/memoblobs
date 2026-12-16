// Afterhum — the stages. 20 levels × 50 designed stages, then endless remix stages that mix two levels (one's look
// and music with the other's rooms and creatures) with new seeds and new floor plans, so stage 1001 and on never feel
// like a replay. Every stage is a new stretch of the halls, built from its seed, with one of eight ways out; they come
// in one by one over the first stages and then rotate so two stages in a row are never the same. Each level has a
// Lights Out in its middle (stage 25) and at its end (50): an elder Faceless and a floor that asks for everything.
// Difficulty climbs with the stage number (stage 1 is a gentle first walk), reaches its full design level late and
// keeps creeping up to stage 1000 and through the remix: bigger floors, more to find, more dead lights, fewer places
// to hide, a hungrier flashlight, sharper creatures that hear and see further and move faster, and more of them.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, PER_WORLD, WORLDS, type Stalker } from "./worlds";

export type StageType = "keys" | "code" | "fuses" | "candles" | "survive" | "chase" | "masks" | "echo" | "boss";

export interface StalkerDef {
  kind: Stalker;
  /** an elder: bigger, faster, sharper (the Masquerade) */
  elder: boolean;
  /** how many of them (dolls come in groups) */
  count: number;
}

export interface StageDef {
  n: number;
  /** the wing (look, light, music); w2: the remix partner (its rooms and creatures) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty: 0.05 at stage 1 → 1 at stage 300 → 1.15 at 1000 → 1.3 */
  d: number;
  seed: number;
  remix: boolean;
  /** the floor's size in tiles (1 tile = 1 m) */
  W: number; H: number;
  /** what you need: keys (the last one opens the way out), code digits, fuses, candles, masks, seconds to dawn */
  keys: number; digits: number; fuses: number; candles: number; masks: number; dawn: number;
  /** chase: rooms in the run */
  run: number;
  stalkers: StalkerDef[];
  /** creature tuning: walk speed, chase speed (m/s), how far they see / hear (×), seconds to open a closed door */
  walk: number; rush: number; sight: number; hear: number; doorT: number;
  /** how much the halls steers a creature towards you when it hasn't found you for a while (0..1) */
  director: number;
  /** seconds before the creature starts to roam (stage 1: until you pick up the key) */
  grace: number;
  /** share of rooms with a lamp burning; share of wardrobes and beds you can hide in */
  lit: number; hide: number;
  /** battery drain (share per second with the light on), batteries, heart lanterns and moon shards on the floor */
  drain: number; batteries: number; hearts: number; shards: number;
  /** chance that something you need is hidden inside a drawer or a chest (search it) */
  inside: number;
  /** the Whisper's cooldown (s): it shows what you need, and the creatures, through the walls */
  senseCd: number;
  title: string;
  /** 0 = no boss, 1 = mid-wing Masquerade, 2 = the wing's last one */
  boss: 0 | 1 | 2;
  bossName: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  keys: "Keycards", code: "Door Code", fuses: "Blackout", candles: "Lights On", survive: "Until 6 AM", chase: "The Chase", masks: "Lost Tapes", echo: "Lost Signal", boss: "Lights Out",
};
export const TYPE_ICON: Record<StageType, string> = {
  keys: "💳", code: "🔢", fuses: "⚡", candles: "💡", survive: "⏰", chase: "🏃", masks: "📼", echo: "📻", boss: "👁️",
};
export const KIND_NAME: Record<Stalker, string> = { strider: "the Faceless", hum: "the Statics", crawler: "the Skitter" };

/** what you have to do, as one short line */
export function goalText(d: StageDef): string {
  switch (d.type) {
    case "keys": return d.keys === 1 ? "Find the keycard and open the way out" : `Find ${d.keys} keycards. The last one opens the way out`;
    case "code": return `Find the ${d.digits} sticky notes, then punch in the door code`;
    case "fuses": return `The power is out. Find ${d.fuses} fuses for the breaker box`;
    case "candles": return `Switch on all ${d.candles} floor lamps to open the way out`;
    case "survive": return `Stay alive until 6 AM (${Math.round(d.dawn)} s), then get out`;
    case "chase": return "It's right behind you. RUN to the way out!";
    case "masks": return `Find ${d.masks} lost tapes and play them on the old TV`;
    case "echo": return "Follow the static. Find the lost radio";
    case "boss": return `Escape ${d.bossName}: find the keycards and the code`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  keys: { icon: "💳", text: "Locked doors open by themselves when you carry their keycard. Search filing cabinets and boxes: things hide inside." },
  code: { icon: "🔢", text: "Every sticky note shows a symbol and a number. The keypad by the way out asks for the symbols in order." },
  fuses: { icon: "⚡", text: "Blackout: only your flashlight works now. Bring every fuse to the breaker box by the way out." },
  candles: { icon: "💡", text: "Lights On: walk up to a floor lamp to switch it on. The click carries — something will come to look." },
  survive: { icon: "⏰", text: "Until 6 AM: the way out unlocks when the clock hits six. Keep moving, shut doors behind you, hide when it hunts." },
  chase: { icon: "🏃", text: "The Chase: don't stop, don't look back. Shut doors behind you to slow it down." },
  masks: { icon: "📼", text: "Lost Tapes: bring the tapes to the TV cart by the way out. Every tape you play makes the halls angrier." },
  echo: { icon: "📻", text: "Lost Signal: listen. The radio's static gets louder as you get close — headphones help!" },
  boss: { icon: "👁️", text: "Lights Out: an elder Faceless rules this floor, and you get one extra heart. Find the keycards, read the code, keep out of its sight." },
};

const FULL = 850;
const ADJ = ["Humming", "Silent", "Endless", "Empty", "Flickering", "Damp", "Buzzing", "Yellow", "Forgotten", "Hollow", "Looping", "Stale", "Late-Night", "Abandoned", "Quiet", "Wrong", "Familiar", "Dim", "Lonely", "Static", "Faded", "Sleepless", "Leftover", "Lost", "Waiting", "After-Hours", "Fluorescent", "Repeating", "Unlit", "Last"];
const NOUN = ["Halls", "Rooms", "Corridors", "Offices", "Hallways", "Corners", "Doors", "Lights", "Floors", "Partitions", "Stairwells", "Annexes", "Lobbies", "Archives", "Wings", "Turns", "Passages", "Blocks", "Shifts", "Hours", "Echoes", "Signals", "Exits", "Spaces", "Rows", "Aisles", "Levels", "Loops", "Minutes", "Dreams"];
const BOSSES = [
  "THE NIGHT MANAGER", "THE WET ONE", "THE LAST CLERK", "THE PIPE WARDEN", "THE LIFEGUARD", "THE VALET", "THE CLOSING STAFF", "THE HALL MONITOR", "THE ON-CALL DOCTOR", "THE ADMIN",
  "THE NIGHT PORTER", "THE HIGH SCORE", "THE FOREMAN", "THE RED USHER", "THE ARCHIVIST", "THE DROWNED JANITOR", "THE STAGE HAND", "THE SUNSET GUEST", "THE OUTAGE", "THE ONE WHO HUMS",
];
const ORDER: StageType[] = ["keys", "code", "candles", "fuses", "masks", "survive", "keys", "echo", "chase", "code", "fuses", "masks", "candles", "survive", "keys", "chase", "echo", "code"];
/** the first stages bring the ways out in one by one */
const EARLY: StageType[] = ["keys", "keys", "code", "keys", "fuses", "candles", "code", "survive", "keys", "chase", "masks", "fuses", "echo", "code", "candles", "keys", "survive", "masks", "chase", "fuses", "echo", "code", "candles", "keys"];

function baseD(n: number) {
  if (n > DESIGNED) return 1.03 + Math.min(0.07, (n - DESIGNED) / 5000);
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
  const r = new Rng(hash(n, 0x91a7, 13));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD); local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    const R = n - DESIGNED - 1;
    local = (R % PER_WORLD) + 1;
    w = hash(Math.floor(R / 7), 53) % WORLDS.length;
    w2 = (w + 1 + (hash(R, 101) % (WORLDS.length - 1))) % WORLDS.length;
  }
  const type = typeFor(n, w, local, r);
  let d = baseD(n);
  if (!remix) d += (local / PER_WORLD - 0.5) * 0.05;
  if (n <= 3) d = 0.03 + n * 0.02;
  d = clamp(d, 0.03, 1.12);
  const dk = Math.min(1, d), over = Math.max(0, d - 1);
  const boss: 0 | 1 | 2 = type !== "boss" ? 0 : remix ? (n % 50 === 0 ? 2 : 1) : local === 50 ? 2 : 1;
  const big = type === "boss" ? 1.2 : type === "survive" ? 0.9 : 1;
  let W = Math.round((20 + dk * 18 + over * 8) * big), H = Math.round((18 + dk * 14 + over * 6) * big);
  if (type === "chase") { W = Math.round(30 + dk * 16 + over * 6); H = Math.round(21 + dk * 9 + over * 3); }
  if (n <= 2) { W = 17 + n * 2; H = 15 + n; }
  // the creatures: the wing's own, and from the middle stages a second kind now and then
  const main: Stalker = WORLDS[remix ? w2 : w].stalker;
  const kinds: Stalker[] = ["strider", "hum", "crawler"];
  const dollN = (k: number) => Math.min(4, 2 + Math.round(dk * 1.4 + over * 2) + k);
  const stalkers: StalkerDef[] = [{ kind: main, elder: type === "boss", count: main === "hum" ? dollN(0) : 1 }];
  if (type !== "chase") {
    const second = dk > 0.45 && r.chance(0.25 + dk * 0.4 + over);
    if (second || (type === "boss" && dk > 0.8)) {
      const k2 = r.pick(kinds.filter((k) => k !== main));
      stalkers.push({ kind: k2, elder: false, count: k2 === "hum" ? 2 : 1 });
    }
    if (type !== "boss" && over > 0.08 && r.chance(0.3 + over)) {
      const left = kinds.filter((k) => !stalkers.some((s) => s.kind === k));
      if (left.length) { const k3 = r.pick(left); stalkers.push({ kind: k3, elder: false, count: k3 === "hum" ? 2 : 1 }); }
    }
  } else if (main === "hum") stalkers[0] = { kind: "strider", elder: false, count: 1 };
  const bw = remix ? w2 : w;
  const bossName = boss === 2 ? `THE ELDER ${BOSSES[bw % BOSSES.length].replace(/^THE /, "")}` : BOSSES[bw % BOSSES.length];
  const area = W * H;
  return {
    n, w, w2, local, type, d, seed: hash(n, 0x5eed, remix ? 7 : 3), remix, W, H,
    keys: type === "keys" ? Math.min(4, 1 + Math.round(dk * 2) + (over > 0.1 ? 1 : 0)) : type === "boss" ? 2 : 0,
    digits: type === "code" || type === "boss" ? (dk < 0.35 ? 3 : over > 0.1 ? 5 : 4) : 0,
    fuses: type === "fuses" ? Math.min(6, 2 + Math.round(dk * 3 + over * 3)) : 0,
    candles: type === "candles" ? Math.min(7, 3 + Math.round(dk * 3 + over * 2)) : 0,
    masks: type === "masks" ? Math.min(7, 3 + Math.round(dk * 3 + over * 2)) : 0,
    dawn: type === "survive" ? Math.round(45 + dk * 55 + over * 30) : 0,
    run: type === "chase" ? Math.round(7 + dk * 7 + over * 4) : 0,
    stalkers,
    walk: 1.15 + dk * 0.85 + over * 0.3,
    rush: type === "chase" ? 3.6 + dk * 0.4 + over * 0.1 : 2.55 + dk * 1.0 + over * 0.2,
    sight: 0.62 + dk * 0.45 + over * 0.25,
    hear: 0.6 + dk * 0.45 + over * 0.3,
    doorT: Math.max(0.45, 1.5 - dk * 0.85 - over * 0.3),
    director: clamp(type === "survive" ? 0.42 + dk * 0.38 : 0.08 + dk * 0.4 + over * 0.2, 0, 1),
    grace: n === 1 ? 999 : n <= 3 ? 14 : type === "chase" ? 2.4 : type === "survive" ? 0 : Math.max(2, 10 - dk * 8),
    lit: type === "fuses" ? 0 : clamp(WORLDS[w].litK * (1.05 - dk * 0.45 - over * 0.3), 0.15, 0.95),
    hide: clamp(1 - dk * 0.45 - over * 0.3, 0.35, 1),
    drain: 0.004 + dk * 0.0055 + over * 0.003,
    batteries: Math.max(1, Math.round(area / 260 - dk * 1.2)),
    hearts: dk < 0.4 ? 1 : r.chance(0.75) ? 1 : 0,
    shards: 3 + Math.round(dk * 2),
    inside: clamp(0.08 + dk * 0.45 + over * 0.2, 0, 0.7),
    senseCd: Math.round(16 + dk * 10 + over * 8),
    title: type === "boss" ? bossName : `The ${r.pick(ADJ)} ${r.pick(NOUN)}`, boss, bossName,
  };
}

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name} × ${WORLDS[d.w2].name}` : WORLDS[d.w].name;
}
