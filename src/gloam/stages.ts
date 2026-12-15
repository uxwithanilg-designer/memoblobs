// Gloamwick Manor — the stages. 20 wings × 50 designed stages, then endless remix stages that mix two wings (one's
// look and music with the other's rooms and creatures) with new seeds and new floor plans, so stage 1001 and on never
// feel like a replay. Every stage is a new floor of the house, built from its seed, with one of eight ways out; they
// come in one by one over the first stages and then rotate so two stages in a row are never the same. Each wing has a
// Masquerade in its middle (stage 25) and at its end (50): an elder creature and a floor that asks for everything.
// Difficulty climbs with the stage number (stage 1 is a gentle first night), reaches its full design level at stage 300
// and keeps creeping up to stage 1000 and through the remix: bigger floors, more to find, darker rooms, fewer places to
// hide, a hungrier battery, sharper creatures that hear and see further and move faster, and more of them.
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
  /** how much the house steers a creature towards you when it hasn't found you for a while (0..1) */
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
  keys: "Key Hunt", code: "Cipher Lock", fuses: "Blackout", candles: "Candle Rite", survive: "Until Dawn", chase: "The Chase", masks: "Mask Hunt", echo: "Lost Melody", boss: "Masquerade",
};
export const TYPE_ICON: Record<StageType, string> = {
  keys: "🗝️", code: "🔢", fuses: "⚡", candles: "🕯️", survive: "🌅", chase: "🏃", masks: "🎭", echo: "🎶", boss: "👁️",
};
export const KIND_NAME: Record<Stalker, string> = { gloam: "the Gloam", doll: "the porcelain dolls", crawler: "the Crawler" };

/** what you have to do, as one short line */
export function goalText(d: StageDef): string {
  switch (d.type) {
    case "keys": return d.keys === 1 ? "Find the old key and unlock the way out" : `Find ${d.keys} keys. The last one opens the way out`;
    case "code": return `Find the ${d.digits} code notes, then open the cipher lock`;
    case "fuses": return `The power is out. Find ${d.fuses} fuses for the fuse box`;
    case "candles": return `Light all ${d.candles} candelabras to break the seal`;
    case "survive": return `Stay alive until dawn (${Math.round(d.dawn)} s), then get out`;
    case "chase": return "It's right behind you. RUN to the way out!";
    case "masks": return `Find ${d.masks} masks and lay them on the altar`;
    case "echo": return "Follow the music. Find the lost music box";
    case "boss": return `Escape ${d.bossName}: find the keys and the code`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  keys: { icon: "🗝️", text: "Locked doors open by themselves when you have their key. Search drawers and chests: things hide inside." },
  code: { icon: "🔢", text: "Every code note shows a symbol and a number. The lock by the way out asks for the symbols in order." },
  fuses: { icon: "⚡", text: "Blackout: only your light works now. Bring every fuse to the fuse box by the way out." },
  candles: { icon: "🕯️", text: "Candle Rite: walk up to a candelabra to light it. The flames are loud — it will come to look." },
  survive: { icon: "🌅", text: "Until Dawn: the way out opens at sunrise. Keep moving, close doors behind you, hide when it hunts." },
  chase: { icon: "🏃", text: "The Chase: don't stop, don't look back. Close doors behind you to slow it down." },
  masks: { icon: "🎭", text: "Mask Hunt: bring the masks to the altar by the way out. Each one makes it angrier." },
  echo: { icon: "🎶", text: "Lost Melody: listen. The music box gets louder as you get close — headphones help!" },
  boss: { icon: "👁️", text: "Masquerade: an elder creature rules this floor, and the house lends you one extra heart. Find the keys, read the code, and keep out of its sight." },
};

const FULL = 850;
const ADJ = ["Whispering", "Silent", "Crooked", "Forgotten", "Hollow", "Weeping", "Creaking", "Moonless", "Dusty", "Shuttered", "Restless", "Midnight", "Faded", "Sunken", "Endless", "Gilded", "Withered", "Cold", "Locked", "Sleepless", "Velvet", "Flickering", "Rusted", "Breathing", "Wandering", "Drowned", "Ashen", "Lonely", "Watching", "Last"];
const NOUN = ["Halls", "Rooms", "Stairs", "Doors", "Corridors", "Chambers", "Lanterns", "Portraits", "Curtains", "Keys", "Echoes", "Shadows", "Candles", "Mirrors", "Steps", "Floors", "Footsteps", "Clocks", "Whispers", "Masks", "Hallways", "Wardrobes", "Galleries", "Cellars", "Lullabies", "Hours", "Locks", "Windows", "Passages", "Dreams"];
const BOSSES = [
  "THE HOLLOW BUTLER", "THE INK LIBRARIAN", "THE PORCELAIN QUEEN", "THE PALE COOK", "THE MOON PAINTER", "THE CELLAR KEEPER", "THE CLOCKMAKER", "THE ASH WIDOW", "THE THORN GARDENER", "THE CANDLE ABBESS",
  "THE FROST BRIDE", "THE MARIONETTE", "THE NIGHT NURSE", "THE MASKED HOST", "THE ATTIC WATCHER", "THE DROWNED BARON", "THE PHANTOM PIANIST", "THE PUPPET MASTER", "THE BONE CANTOR", "THE GLOAM ITSELF",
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
  const kinds: Stalker[] = ["gloam", "doll", "crawler"];
  const dollN = (k: number) => Math.min(4, 2 + Math.round(dk * 1.4 + over * 2) + k);
  const stalkers: StalkerDef[] = [{ kind: main, elder: type === "boss", count: main === "doll" ? dollN(0) : 1 }];
  if (type !== "chase") {
    const second = dk > 0.45 && r.chance(0.25 + dk * 0.4 + over);
    if (second || (type === "boss" && dk > 0.8)) {
      const k2 = r.pick(kinds.filter((k) => k !== main));
      stalkers.push({ kind: k2, elder: false, count: k2 === "doll" ? 2 : 1 });
    }
    if (type !== "boss" && over > 0.08 && r.chance(0.3 + over)) {
      const left = kinds.filter((k) => !stalkers.some((s) => s.kind === k));
      if (left.length) { const k3 = r.pick(left); stalkers.push({ kind: k3, elder: false, count: k3 === "doll" ? 2 : 1 }); }
    }
  } else if (main === "doll") stalkers[0] = { kind: "gloam", elder: false, count: 1 };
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
