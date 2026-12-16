// Ashkeep — the stages. 20 depths × 50 designed stages, then endless remix stages that mix two depths (one's look
// and music with the other's rooms and creatures) with new seeds and new floor plans, so stage 1001 and on never feel
// like a replay. Every stage is a new stretch of the castle, built from its seed, with one of eight ways out; they come
// in one by one over the first stages and then rotate so two stages in a row are never the same. Each depth has a
// Warden in its middle (stage 25) and at its end (50): an elder Gaoler and a floor that asks for everything.
// The traps come in one by one too — spike floors from stage 3, swinging blades from 7, dart plates from 11, falling
// gates from 16 — every one of them clicks, rattles or glows before it bites. Difficulty climbs with the stage number
// (stage 1 is a gentle first walk), reaches its full design level late and keeps creeping up to stage 1000 and
// through the remix: bigger floors, more to find, more traps and quicker ones, fewer torches, fewer places to hide, a
// hungrier lantern, sharper creatures that hear and see further and move faster, and more of them.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, PER_WORLD, WORLDS, type Stalker } from "./worlds";

export type StageType = "keys" | "code" | "fuses" | "candles" | "survive" | "chase" | "masks" | "echo" | "boss";
export type TrapKind = "spike" | "blade" | "plate" | "gate";

export interface StalkerDef {
  kind: Stalker;
  /** an elder: bigger, faster, sharper (the Warden) */
  elder: boolean;
  /** how many of them (knights come in groups) */
  count: number;
}

export interface StageDef {
  n: number;
  /** the depth (look, light, music); w2: the remix partner (its rooms and creatures) */
  w: number; w2: number;
  local: number;
  type: StageType;
  /** difficulty: 0.05 at stage 1 → 1 at stage 850 → 1.03 at 1000 → 1.1 */
  d: number;
  seed: number;
  remix: boolean;
  /** the floor's size in tiles (1 tile = 1 m) */
  W: number; H: number;
  /** what you need: keys (the last one opens the Great Gate), rune scrolls, cogs, braziers, relics, seconds to the bell */
  keys: number; digits: number; fuses: number; candles: number; masks: number; dawn: number;
  /** chase: rooms in the run */
  run: number;
  stalkers: StalkerDef[];
  /** creature tuning: walk speed, chase speed (m/s), how far they see / hear (×), seconds to open a closed door */
  walk: number; rush: number; sight: number; hear: number; doorT: number;
  /** how much the castle steers a creature towards you when it hasn't found you for a while (0..1) */
  director: number;
  /** seconds before the creature starts to roam (stage 1: until you pick up the key) */
  grace: number;
  /** share of rooms with a torch burning; share of cupboards, bunks and tombs you can hide in */
  lit: number; hide: number;
  /** lantern oil burnt (share per second with the shutter open), oil flasks, potions and gold coins on the floor */
  drain: number; batteries: number; hearts: number; shards: number;
  /** chance that something you need is hidden inside a chest or a crate (search it) */
  inside: number;
  /** the Omen's cooldown (s): it shows what you need, and the creatures, through the walls */
  senseCd: number;
  /** the lantern's FLARE: seconds between flares, and the oil one burns */
  flareCd: number; flareCost: number;
  /** the traps: how many of each, and how quick they are (0 gentle → 1 sharp) */
  traps: Record<TrapKind, number>; trapK: number;
  title: string;
  /** 0 = no boss, 1 = mid-depth Warden, 2 = the depth's last one */
  boss: 0 | 1 | 2;
  bossName: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  keys: "Iron Keys", code: "Rune Seal", fuses: "Broken Winch", candles: "Braziers", survive: "Until the Bell", chase: "The Chase", masks: "Lost Relics", echo: "Silver Bell", boss: "The Warden",
};
export const TYPE_ICON: Record<StageType, string> = {
  keys: "🗝️", code: "📜", fuses: "⚙️", candles: "🔥", survive: "⏳", chase: "🏃", masks: "🏺", echo: "🔔", boss: "👑",
};
export const KIND_NAME: Record<Stalker, string> = { gaoler: "the Gaoler", knight: "the Hollow Knights", gnawer: "the Gnawer" };
export const TRAP_NAME: Record<TrapKind, string> = { spike: "spike floors", blade: "swinging blades", plate: "dart plates", gate: "falling gates" };

/** what you have to do, as one short line */
export function goalText(d: StageDef): string {
  switch (d.type) {
    case "keys": return d.keys === 1 ? "Find the old key and open the Great Gate" : `Find ${d.keys} old keys. The last one opens the Great Gate`;
    case "code": return `Find the ${d.digits} rune scrolls, then turn the rune lock`;
    case "fuses": return `The torches are out. Bring ${d.fuses} cogs to the gate winch`;
    case "candles": return `Light all ${d.candles} braziers to raise the gate`;
    case "survive": return `Stay alive until the bell tolls (${Math.round(d.dawn)} s), then get out`;
    case "chase": return "It's right behind you. RUN to the Great Gate!";
    case "masks": return `Find ${d.masks} lost relics and lay them on the altar`;
    case "echo": return "Follow the chime. Find the silver bell";
    case "boss": return `Escape ${d.bossName}: find the keys and the runes`;
  }
}
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  keys: { icon: "🗝️", text: "Locked doors open by themselves when you carry their key. Search chests and crates: things hide inside." },
  code: { icon: "📜", text: "Every rune scroll shows a rune and a number. The rune lock by the gate asks for the runes in order." },
  fuses: { icon: "⚙️", text: "The torches are out: only your lantern burns. Bring every cog to the winch by the Great Gate." },
  candles: { icon: "🔥", text: "Braziers: walk up to one to light it. The roar of the fire carries — something will come to look." },
  survive: { icon: "⏳", text: "Until the Bell: the gate opens when the bell tolls. Keep moving, shut doors behind you, hide when it hunts." },
  chase: { icon: "🏃", text: "The Chase: don't stop, don't look back. Shut doors behind you, FLARE your lantern if it gets close." },
  masks: { icon: "🏺", text: "Lost Relics: bring them to the altar by the gate. Every relic you lay down makes the castle angrier." },
  echo: { icon: "🔔", text: "Silver Bell: listen. Its chime gets louder as you get close — headphones help!" },
  boss: { icon: "👑", text: "The Warden: an elder Gaoler rules this floor, and you get one extra heart. Find the keys, read the runes, keep out of its sight." },
};

const FULL = 850;
const ADJ = ["Weeping", "Silent", "Sunken", "Forgotten", "Iron", "Cold", "Crumbling", "Black", "Ashen", "Hollow", "Winding", "Damp", "Moonless", "Old", "Bleak", "Shadowed", "Rusted", "Whispering", "Lonely", "Grim", "Bitter", "Dreaming", "Lost", "Ancient", "Burning", "Bone-White", "Frozen", "Endless", "Nameless", "Last"];
const NOUN = ["Halls", "Cells", "Passages", "Vaults", "Stairs", "Corridors", "Chambers", "Crypts", "Galleries", "Cloisters", "Undercrofts", "Walks", "Tunnels", "Dungeons", "Keeps", "Towers", "Gates", "Arches", "Wards", "Depths", "Catacombs", "Courts", "Barrows", "Sanctums", "Warrens", "Bastions", "Hollows", "Ramparts", "Chapels", "Pits"];
const BOSSES = [
  "THE HEAD GAOLER", "THE RAT KING", "THE IRON MARSHAL", "THE DROWNED BISHOP", "THE BONE PRIOR", "THE BUTCHER COOK", "THE LIBRARIAN", "THE GRAVE ABBOT", "THE MOSS WARDEN", "THE ALCHEMIST",
  "THE FROST JAILER", "THE FORGE MASTER", "THE SERGEANT", "THE SLEEPLESS QUEEN", "THE COIN KEEPER", "THE SPINNER", "THE SUNKEN KING", "THE CLOCKMAKER", "THE HOLLOW KING", "THE ABYSS WARDEN",
];
const ORDER: StageType[] = ["keys", "code", "candles", "fuses", "masks", "survive", "keys", "echo", "chase", "code", "fuses", "masks", "candles", "survive", "keys", "chase", "echo", "code"];
/** the first stages bring the ways out in one by one */
const EARLY: StageType[] = ["keys", "keys", "code", "keys", "candles", "fuses", "code", "survive", "keys", "chase", "masks", "candles", "echo", "code", "fuses", "keys", "survive", "masks", "chase", "candles", "echo", "code", "fuses", "keys"];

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

/** how many traps of each kind: they arrive one kind at a time and grow with the floor */
function trapsFor(n: number, type: StageType, dk: number, over: number, area: number, r: Rng): Record<TrapKind, number> {
  const t: Record<TrapKind, number> = { spike: 0, blade: 0, plate: 0, gate: 0 };
  if (n < 3) return t;
  const room = area / 520; // a bigger floor holds a few more
  t.spike = n < 5 ? 1 : Math.round(1 + dk * 3 + over * 2 + room * r.range(0, 1.2));
  if (n >= 7) t.blade = Math.max(1, Math.round(dk * 2.6 + over * 2 + room * r.range(0, 1)));
  if (n >= 11) t.plate = Math.max(1, Math.round(dk * 2.4 + over * 1.5 + room * r.range(0, 1)));
  if (n >= 16) t.gate = Math.max(1, Math.round(dk * 1.6 + over));
  // a stage now and then leans on one kind of trap
  if (n > 30 && r.chance(0.3)) { const k = r.pick(["spike", "blade", "plate"] as TrapKind[]); if (t[k] > 0) t[k] += 1 + Math.round(dk); }
  if (type === "chase") { t.spike = Math.min(t.spike, n < 60 ? 1 : 2); t.blade = Math.min(t.blade, n < 120 ? 0 : 1); t.plate = 0; t.gate = 0; }
  if (type === "survive") t.gate = 0;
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
  // the creatures: the depth's own, and from the middle stages a second kind now and then
  const main: Stalker = WORLDS[remix ? w2 : w].stalker;
  const kinds: Stalker[] = ["gaoler", "knight", "gnawer"];
  const knightN = (k: number) => Math.min(4, 2 + Math.round(dk * 1.4 + over * 2) + k);
  const stalkers: StalkerDef[] = [{ kind: main, elder: type === "boss", count: main === "knight" ? knightN(0) : 1 }];
  if (type !== "chase") {
    const second = dk > 0.45 && r.chance(0.25 + dk * 0.4 + over);
    if (second || (type === "boss" && dk > 0.8)) {
      const k2 = r.pick(kinds.filter((k) => k !== main));
      stalkers.push({ kind: k2, elder: false, count: k2 === "knight" ? 2 : 1 });
    }
    if (type !== "boss" && over > 0.08 && r.chance(0.3 + over)) {
      const left = kinds.filter((k) => !stalkers.some((s) => s.kind === k));
      if (left.length) { const k3 = r.pick(left); stalkers.push({ kind: k3, elder: false, count: k3 === "knight" ? 2 : 1 }); }
    }
  } else if (main === "knight") stalkers[0] = { kind: "gaoler", elder: false, count: 1 };
  // the Warden is always an elder Gaoler
  if (type === "boss") stalkers[0] = { kind: "gaoler", elder: true, count: 1 };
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
    flareCd: Math.round(12 + dk * 8 + over * 6), flareCost: 0.12 + dk * 0.06,
    traps: trapsFor(n, type, dk, over, area, r), trapK: clamp(dk * 0.9 + over * 0.6, 0, 1),
    title: type === "boss" ? bossName : `The ${r.pick(ADJ)} ${r.pick(NOUN)}`, boss, bossName,
  };
}

export function worldLabel(d: StageDef) {
  return d.remix ? `${WORLDS[d.w].name} × ${WORLDS[d.w2].name}` : WORLDS[d.w].name;
}
