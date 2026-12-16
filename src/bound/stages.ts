// Blockbound — what every stage is. Stages 1–1000 walk through the 20 worlds 50 at a time; after that the remix stages
// pair two worlds (one's look, the other's favourite obstacles) and never end. Each stage has a kind — Parkour Run,
// Star Hunt, Block Race, Lava Rise, Gloom Night, Beacon Bridge, Core Guard — and the 25th and 50th of every world are a
// Golem fight. A difficulty `d` (0 at stage 1, 1 by about stage 650) sets everything else: how long the course is, how
// wide the gaps, how small the blocks, which obstacles may appear, how fast the lava climbs and the rivals run. It
// starts very gentle, climbs a little through every world (each new world starts a touch easier than the last one
// ended) and stays hard in the remix.
import { Rng, clamp, hash } from "./core";
import { DESIGNED, PER_WORLD, WORLDS, type Mech } from "./worlds";

export type StageType = "run" | "stars" | "race" | "tower" | "night" | "bridge" | "guard" | "boss";
export type Twist = "" | "sunset" | "night" | "fog" | "storm";

export interface StageDef {
  n: number; w: number; w2: number; remix: boolean; local: number;
  type: StageType; d: number; seed: number; title: string; twist: Twist;
  /** obstacles allowed on this stage, with weights */
  mechs: Partial<Record<Mech, number>>;
  pieces: number;
  stars: number;
  racers: number; place: number; pace: number;
  lavaSpeed: number;
  lanterns: number; islands: number; gloomEvery: number; gloomMax: number;
  gaps: number; rivals: number;
  lanes: number; waves: number; raiders: number; brutes: number;
  switches: number; bossEvery: number; waveSpeed: number; bossName: string;
}

export const TYPE_NAME: Record<StageType, string> = {
  run: "Parkour Run", stars: "Star Hunt", race: "Block Race", tower: "Lava Rise", night: "Gloom Night", bridge: "Beacon Bridge", guard: "Core Guard", boss: "Golem Fight",
};
export const TYPE_ICON: Record<StageType, string> = { run: "🏃", stars: "⭐", race: "🏁", tower: "🌋", night: "🌙", bridge: "🌉", guard: "💎", boss: "🗿" };
export const TYPE_TIP: Record<StageType, { icon: string; text: string }> = {
  run: { icon: "🏃", text: "Reach the golden portal. Flags are checkpoints — fall off and you're back at the last one." },
  stars: { icon: "⭐", text: "Grab every star — some sit on side paths off the course. Then the portal opens." },
  race: { icon: "🏁", text: "Race three rivals to the portal. Finish in the places shown at the top to win." },
  tower: { icon: "🌋", text: "The lava is rising! Climb fast and don't look down. Checkpoints push the lava back." },
  night: { icon: "🌙", text: "Collect the lanterns while Glooms hop after you. BONK them away — a touch costs a heart." },
  bridge: { icon: "🌉", text: "Hold BUILD and walk to lay a bridge. Bonk the crates for blocks, then smash the rival beacon!" },
  guard: { icon: "💎", text: "Raiders are coming for your crystal core. BONK them off the bridges before they reach it!" },
  boss: { icon: "🗿", text: "Jump the shockwaves, dodge the boulders and touch every glowing switch to bring the Golem down." },
};
const BOSS_NAMES = ["Mossjaw", "Petalgrind", "Dunecrag", "Frostmaw", "Sporeback", "Reefhammer", "Cindergut", "Prismhulk", "Nimbus Rex", "Vinewarden",
  "Gumdrop Titan", "Oakthorn", "Neonox", "Cogfather", "Glacierheart", "Bogstomp", "Anchorjaw", "Stormcrag", "Voidstone", "Sunforge"];
const ADJ = ["Wobbly", "Breezy", "Sunny", "Tricky", "Hoppy", "Zigzag", "Giddy", "Lofty", "Bouncy", "Daring", "Windy", "Merry", "Plucky", "Dizzy", "Swift", "Brave", "Sly", "Grand", "Twisty", "Sneaky", "Jolly", "Nimble", "Rumbly", "Shiny"];
const NOUN: Record<StageType, string[]> = {
  run: ["Steps", "Hop", "Trail", "Run", "Path", "Leap", "Dash", "Skyway", "Ledges", "Ramble", "Crossing", "Stairway"],
  stars: ["Star Trail", "Twinkle Hunt", "Star Field", "Shine Hop", "Glitter Path", "Star Chase"],
  race: ["Sprint", "Derby", "Rally", "Dash Cup", "Race", "Relay"],
  tower: ["Lava Climb", "Magma Stair", "Hot Spire", "Fire Ladder", "Ember Tower", "Lava Rush"],
  night: ["Gloom Night", "Lantern Night", "Moon Hop", "Dark Isles", "Night Watch", "Gloom Hollow"],
  bridge: ["Bridgeworks", "Beacon Raid", "Sky Bridge", "Span Clash", "Beacon Run", "Plank Raid"],
  guard: ["Core Guard", "Crystal Watch", "Last Stand", "Core Siege", "Shield Wall", "Gem Keep"],
  boss: ["Golem Fight"],
};
/** when each kind of stage first appears */
const UNLOCK: Record<StageType, number> = { run: 1, stars: 4, race: 6, tower: 9, night: 12, bridge: 15, guard: 20, boss: 25 };
const FIRST: StageType[] = ["run", "run", "run", "stars", "run", "race", "run", "stars", "tower", "run", "race", "night", "run", "stars", "bridge", "run", "tower", "race", "run", "guard", "night", "run", "stars", "run"];
const CYCLE: StageType[] = ["run", "stars", "race", "run", "tower", "night", "run", "bridge", "stars", "run", "guard", "race", "run", "tower", "stars", "night", "run", "bridge", "race", "guard", "run", "stars"];
/** when each obstacle first appears */
const MECH_AT: Record<Mech, number> = { steps: 1, zig: 2, beam: 3, mover: 3, crumble: 6, bounce: 8, lift: 30, blink: 14, ice: 18, conveyor: 26, lava: 34, spinner: 44 };

export function difficulty(n: number): number {
  if (n > DESIGNED) {
    const k = ((n - DESIGNED - 1) % 25) / 24;
    return clamp(0.9 + 0.12 * k + Math.min(0.03, (n - DESIGNED) / 60000), 0, 1.05);
  }
  const base = Math.pow((n - 1) / 650, 0.85);
  const i = ((n - 1) % PER_WORLD) + 1;
  // a gentle sawtooth through each world; the first world rises slowest of all
  const saw = n <= PER_WORLD ? 0 : -0.05 + 0.1 * (i / PER_WORLD);
  return clamp(base + saw, 0, 1.03);
}

export function stageDef(n: number): StageDef {
  n = Math.max(1, Math.floor(n));
  const remix = n > DESIGNED;
  const r = new Rng(hash(n, 0xb10c));
  let w: number, w2: number, local: number;
  if (!remix) { w = Math.floor((n - 1) / PER_WORLD) % WORLDS.length; local = ((n - 1) % PER_WORLD) + 1; w2 = w; }
  else {
    local = ((n - DESIGNED - 1) % PER_WORLD) + 1;
    const blk = Math.floor((n - DESIGNED - 1) / PER_WORLD);
    const rb = new Rng(hash(blk, 0x5eed));
    w = rb.int(0, WORLDS.length - 1);
    w2 = (w + rb.int(1, WORLDS.length - 1)) % WORLDS.length;
  }
  const d = difficulty(n);
  let type: StageType;
  if (local === 25 || local === 50) type = "boss";
  else if (n <= FIRST.length) type = FIRST[n - 1];
  else {
    const off = remix ? hash(n, 7) % CYCLE.length : (w * 5) % CYCLE.length;
    type = CYCLE[(local + off) % CYCLE.length];
    if (n < UNLOCK[type]) type = "run";
  }
  // obstacles: everything unlocked so far, the world's favourites weighted up (in a remix, the partner world's)
  const likes = WORLDS[remix ? w2 : w].likes;
  const mechs: Partial<Record<Mech, number>> = {};
  for (const m of Object.keys(MECH_AT) as Mech[]) {
    if (n < MECH_AT[m]) continue;
    // a newly unlocked obstacle shows up softly for a while
    const fresh = clamp((n - MECH_AT[m]) / 30, 0.35, 1);
    mechs[m] = (likes.includes(m) ? 3 : 1) * fresh;
  }
  const dd = Math.min(1, d);
  const long = remix ? Math.min(6, (n - DESIGNED) / 400) : 0;
  const twist: StageDef["twist"] = remix ? r.pick(["", "", "sunset", "night", "fog", "storm"] as const) : "";
  const title = type === "boss" ? `${BOSS_NAMES[w]}'s Arena` : `${r.pick(ADJ)} ${r.pick(NOUN[type])}`;
  return {
    n, w, w2, remix, local, type, d, seed: hash(n, 0x51a9e), title, twist, mechs,
    pieces: Math.round((n <= 3 ? 7 + n : 9 + 22 * dd) + r.int(0, 3) + long),
    stars: 3 + Math.round(2.4 * dd) + (r.chance(0.25) ? 1 : 0),
    racers: 3, place: dd < 0.28 ? 3 : dd < 0.62 ? 2 : 1, pace: 0.8 + 0.14 * dd + r.range(-0.015, 0.015),
    lavaSpeed: 0.34 + 0.42 * dd,
    lanterns: 3 + Math.round(4 * dd), islands: 7 + Math.round(6 * dd), gloomEvery: 4.6 - 2.4 * dd, gloomMax: 3 + Math.round(5 * dd),
    gaps: 3 + Math.round(3 * dd), rivals: 1 + Math.round(2 * dd),
    lanes: 2 + Math.round(2 * dd), waves: 3 + Math.round(3 * dd), raiders: 3 + Math.round(4 * dd), brutes: dd < 0.3 ? 0 : 1 + Math.round(2 * dd),
    switches: 3 + (dd > 0.45 ? 1 : 0) + (dd > 0.8 ? 1 : 0), bossEvery: 3.4 - 1.5 * dd, waveSpeed: 5.6 + 3.2 * dd, bossName: BOSS_NAMES[w],
  };
}
export function worldLabel(d: StageDef) { return d.remix ? `${WORLDS[d.w].name} × ${WORLDS[d.w2].name}` : WORLDS[d.w].name; }
export function goalText(d: StageDef): string {
  switch (d.type) {
    case "run": return "Reach the golden portal";
    case "stars": return `Collect all ${d.stars} stars, then reach the portal`;
    case "race": return d.place === 1 ? "Win the race — finish 1st!" : `Finish in the top ${d.place}`;
    case "tower": return "Climb to the top before the lava catches you";
    case "night": return `Light all ${d.lanterns} lanterns, then get home`;
    case "bridge": return "Bridge across and smash the rival beacon";
    case "guard": return `Guard the core through ${d.waves} waves`;
    case "boss": return `Touch all ${d.switches} switches to topple ${d.bossName}`;
  }
}
