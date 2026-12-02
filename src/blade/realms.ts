// Stormblade Royale's twelve realms. Each is a whole look for the battlefield: the ground (two stone or soil tones,
// the paving pattern, the grass or moss or ash or snow patches and the cracks), the hazard pools (lava, water, poison,
// void), the scenery that fills the field (trees, rocks, ruins, statues, crystals, bones, braziers, banners) and the
// giant landmarks on the horizon, the sky, fog and light, the weather, which monsters live there, the realm's two
// bosses, its own music band and the places rounds are named after. Every stage also picks a time of day, so the same
// realm looks different from one stage to the next.

export type RealmId = "ember" | "grave" | "frost" | "wild" | "tomb" | "sky" | "coast" | "crystal" | "bog" | "blossom" | "forge" | "void";
export type MobKind = "skeleton" | "imp" | "wolf" | "cultist" | "golem" | "bat" | "spider" | "slime";
export type BossKind = "behemoth" | "lich" | "treant" | "wyrm" | "colossus" | "kraken";
export type Pave = "hex" | "slab" | "cobble" | "rune" | "dirt" | "sand" | "snow" | "planks";
export type PropKind = "deadtree" | "pine" | "oak" | "palm" | "sakura" | "mushroom" | "rock" | "ruin" | "pillar" | "statue" | "crystal" | "bones" | "brazier" | "banner" | "tomb" | "anvil" | "cactus" | "icespike" | "thorn" | "lantern" | "gear";
export type Landmark = "volcano" | "castle" | "spire" | "mountain" | "pyramid" | "floatisle" | "lighthouse" | "geode" | "willow" | "pagoda" | "foundry" | "portal";
export type Weather = "embers" | "ash" | "snow" | "leaves" | "sand" | "spores" | "rain" | "sparks" | "fireflies" | "petals" | "motes";
export type Mood = "dusk" | "night" | "day" | "storm";
export type Band = "warhorn" | "requiem" | "glacier" | "druid" | "sands" | "aether" | "shanty" | "chime" | "swamp" | "shrine" | "anvil" | "abyss";

export interface Realm {
  id: RealmId; name: string; blurb: string;
  /** ground: base, second tone, patch (grass / moss / ash / snow), crack glow, the paving pattern */
  ground: [string, string]; patch: string; crack: string; crackGlow: number; pave: Pave;
  hazard: "lava" | "water" | "poison" | "void" | "ice";
  hazardColor: string;
  sky: [string, string, string]; fog: string; fogNear: number; fogFar: number; sun: string; light: number;
  props: PropKind[]; landmarks: Landmark[]; weather: Weather;
  mobs: MobKind[]; bosses: [BossKind, BossKind];
  accent: string;
  band: { style: Band; bpm: number; root: number };
  places: string[];
}

export const REALMS: Realm[] = [
  {
    id: "ember", name: "Emberfall Wastes", blurb: "Scorched stone, rivers of lava and the burning gates of the war realm.",
    ground: ["#3a2a26", "#2a1e1c"], patch: "#4a2a1a", crack: "#ff6a1a", crackGlow: 1, pave: "hex",
    hazard: "lava", hazardColor: "#ff5a12",
    sky: ["#14060a", "#4a1410", "#c8481a"], fog: "#3a1410", fogNear: 34, fogFar: 120, sun: "#ffb070", light: 1.05,
    props: ["deadtree", "rock", "brazier", "bones", "thorn", "pillar"], landmarks: ["volcano", "castle"], weather: "embers",
    mobs: ["imp", "skeleton", "golem", "bat"], bosses: ["behemoth", "colossus"], accent: "#ff7a2a",
    band: { style: "warhorn", bpm: 128, root: 50 }, places: ["Ash Gate", "Cinder Ring", "Molten Steps", "Burnt Throne", "Slag Pit", "Ember Court"],
  },
  {
    id: "grave", name: "Gravemourn Fields", blurb: "Leaning tombstones, bone heaps and green ghost-lanterns under a pale moon.",
    ground: ["#2e3230", "#242826"], patch: "#3a4a2e", crack: "#7affb0", crackGlow: 0.6, pave: "slab",
    hazard: "poison", hazardColor: "#5ae08a",
    sky: ["#060a10", "#1a2a2e", "#5a7a6a"], fog: "#1a2a26", fogNear: 28, fogFar: 100, sun: "#cfe8ff", light: 0.8,
    props: ["tomb", "deadtree", "bones", "lantern", "statue", "ruin"], landmarks: ["castle", "spire"], weather: "fireflies",
    mobs: ["skeleton", "bat", "cultist", "spider"], bosses: ["lich", "wyrm"], accent: "#7affb0",
    band: { style: "requiem", bpm: 96, root: 52 }, places: ["Crypt Row", "Widow Hill", "Bone Yard", "Moon Chapel", "Silent Cross", "Ghoul Gate"],
  },
  {
    id: "frost", name: "Frosthold Peaks", blurb: "Snow over old stone, ice spikes and a frozen fortress in the clouds.",
    ground: ["#c8d4e0", "#a8b8c8"], patch: "#f4f8ff", crack: "#7ae8ff", crackGlow: 0.5, pave: "snow",
    hazard: "ice", hazardColor: "#9ad8ff",
    sky: ["#2a4a7a", "#7aa0d0", "#dfeaf6"], fog: "#c8d8ea", fogNear: 30, fogFar: 110, sun: "#e8f4ff", light: 1.15,
    props: ["pine", "icespike", "rock", "ruin", "banner", "statue"], landmarks: ["mountain", "castle"], weather: "snow",
    mobs: ["wolf", "skeleton", "golem", "bat"], bosses: ["colossus", "wyrm"], accent: "#7ae8ff",
    band: { style: "glacier", bpm: 100, root: 57 }, places: ["Rime Gate", "Wolf Pass", "Ice Hall", "Hoarfrost Ring", "Glacier Steps", "Snowcrown"],
  },
  {
    id: "wild", name: "Wildthorn Grove", blurb: "Mossy stones under giant oaks, druid circles and roots as thick as walls.",
    ground: ["#4a5a32", "#3a4a28"], patch: "#5a8a3a", crack: "#b6ff5a", crackGlow: 0.4, pave: "cobble",
    hazard: "water", hazardColor: "#3a9ac8",
    sky: ["#2a5a4a", "#7ab08a", "#e4f0c8"], fog: "#8ab08a", fogNear: 30, fogFar: 110, sun: "#fff2c0", light: 1.2,
    props: ["oak", "mushroom", "rock", "ruin", "thorn", "statue"], landmarks: ["willow", "mountain"], weather: "leaves",
    mobs: ["wolf", "spider", "slime", "imp"], bosses: ["treant", "behemoth"], accent: "#b6ff5a",
    band: { style: "druid", bpm: 112, root: 55 }, places: ["Oak Circle", "Bramble Way", "Stag Hollow", "Druid Stones", "Moss Court", "Thorn Gate"],
  },
  {
    id: "tomb", name: "Sunscar Tombs", blurb: "Golden sand on carved tiles, obelisks and the shadow of a great pyramid.",
    ground: ["#d8a85a", "#c8944a"], patch: "#e8c07a", crack: "#59e0ff", crackGlow: 0.4, pave: "sand",
    hazard: "void", hazardColor: "#2a1a0a",
    sky: ["#2f86e0", "#8cc8f2", "#ffe2a8"], fog: "#f0d0a0", fogNear: 36, fogFar: 130, sun: "#fff0b0", light: 1.3,
    props: ["cactus", "pillar", "statue", "ruin", "rock", "bones"], landmarks: ["pyramid", "spire"], weather: "sand",
    mobs: ["skeleton", "spider", "cultist", "golem"], bosses: ["colossus", "lich"], accent: "#59e0ff",
    band: { style: "sands", bpm: 104, root: 59 }, places: ["Scarab Court", "Sun Gate", "Pharaoh Steps", "Dune Ring", "Oasis Hall", "Sphinx Way"],
  },
  {
    id: "sky", name: "Aetherspire Isles", blurb: "Marble terraces floating above the clouds, with wind-shrines and sky bridges.",
    ground: ["#e8e4ee", "#cfcadc"], patch: "#9ad87a", crack: "#ffd84a", crackGlow: 0.5, pave: "rune",
    hazard: "void", hazardColor: "#e8f4ff",
    sky: ["#3c7cf0", "#9ccaff", "#ffffff"], fog: "#e8f2ff", fogNear: 40, fogFar: 150, sun: "#fffbe0", light: 1.3,
    props: ["pillar", "statue", "banner", "oak", "ruin", "lantern"], landmarks: ["floatisle", "spire"], weather: "motes",
    mobs: ["bat", "golem", "cultist", "imp"], bosses: ["wyrm", "colossus"], accent: "#ffd84a",
    band: { style: "aether", bpm: 120, root: 64 }, places: ["Wind Shrine", "Cloud Bridge", "Sun Terrace", "Halo Ring", "Gale Court", "Star Steps"],
  },
  {
    id: "coast", name: "Wreckers' Coast", blurb: "Wet planks and rocks, shipwrecks, a lighthouse and tentacles in the surf.",
    ground: ["#7a6a52", "#5a5040"], patch: "#d8c898", crack: "#5af0ff", crackGlow: 0.3, pave: "planks",
    hazard: "water", hazardColor: "#2a8ab8",
    sky: ["#1a3a6a", "#5a8ab8", "#c8dcea"], fog: "#9ab8c8", fogNear: 32, fogFar: 120, sun: "#e8f0ff", light: 1.1,
    props: ["palm", "rock", "banner", "bones", "lantern", "ruin"], landmarks: ["lighthouse", "mountain"], weather: "rain",
    mobs: ["skeleton", "slime", "spider", "imp"], bosses: ["kraken", "lich"], accent: "#5af0ff",
    band: { style: "shanty", bpm: 116, root: 57 }, places: ["Wreck Point", "Gull Pier", "Salt Ring", "Kraken Bay", "Tide Steps", "Skull Rock"],
  },
  {
    id: "crystal", name: "Crystalheart Deep", blurb: "A cavern of glowing geodes, gem pillars and violet light underground.",
    ground: ["#3a3452", "#2c2842"], patch: "#4a3a6a", crack: "#ff4fd8", crackGlow: 1, pave: "hex",
    hazard: "void", hazardColor: "#1a0a2a",
    sky: ["#08060e", "#1c1430", "#3a2a5a"], fog: "#1c1430", fogNear: 26, fogFar: 90, sun: "#c8a0ff", light: 0.8,
    props: ["crystal", "rock", "mushroom", "pillar", "lantern", "bones"], landmarks: ["geode", "spire"], weather: "motes",
    mobs: ["spider", "golem", "bat", "slime"], bosses: ["wyrm", "colossus"], accent: "#ff4fd8",
    band: { style: "chime", bpm: 108, root: 56 }, places: ["Geode Hall", "Amethyst Ring", "Shard Way", "Prism Court", "Deep Vein", "Gem Throne"],
  },
  {
    id: "bog", name: "Witchmire Bog", blurb: "Sunken boardwalks, crooked trees, witch huts and bubbling green pools.",
    ground: ["#3a4232", "#2e3428"], patch: "#4a6a32", crack: "#c8ff5a", crackGlow: 0.6, pave: "dirt",
    hazard: "poison", hazardColor: "#6ab83a",
    sky: ["#0e1a1a", "#25403a", "#7a9a6a"], fog: "#3a5244", fogNear: 24, fogFar: 95, sun: "#d8ffc0", light: 0.85,
    props: ["deadtree", "mushroom", "lantern", "bones", "thorn", "tomb"], landmarks: ["willow", "castle"], weather: "fireflies",
    mobs: ["slime", "cultist", "spider", "bat"], bosses: ["treant", "lich"], accent: "#c8ff5a",
    band: { style: "swamp", bpm: 92, root: 53 }, places: ["Croak Ring", "Hex Hollow", "Toad Court", "Witch Steps", "Gloom Pool", "Rot Gate"],
  },
  {
    id: "blossom", name: "Sakura Warcourt", blurb: "Pink blossoms over red shrine gates, stone lanterns and koi ponds.",
    ground: ["#a89aa0", "#8a7e86"], patch: "#f2a8c8", crack: "#ff7ab0", crackGlow: 0.4, pave: "slab",
    hazard: "water", hazardColor: "#5ab8d8",
    sky: ["#5a7ae0", "#c8a8f0", "#ffe0ea"], fog: "#f4d8e8", fogNear: 36, fogFar: 130, sun: "#fff0f4", light: 1.2,
    props: ["sakura", "lantern", "statue", "rock", "banner", "pillar"], landmarks: ["pagoda", "mountain"], weather: "petals",
    mobs: ["imp", "wolf", "cultist", "skeleton"], bosses: ["wyrm", "behemoth"], accent: "#ff7ab0",
    band: { style: "shrine", bpm: 98, root: 61 }, places: ["Torii Court", "Koi Ring", "Moon Gate", "Plum Steps", "Bell Hall", "Fox Shrine"],
  },
  {
    id: "forge", name: "Ironclad Foundry", blurb: "Iron floors, giant gears, anvils and furnaces in the war-smiths' city.",
    ground: ["#4a4a52", "#3a3a42"], patch: "#5a4a3a", crack: "#ffb04a", crackGlow: 0.8, pave: "rune",
    hazard: "lava", hazardColor: "#ff7a1a",
    sky: ["#1a1418", "#4a3428", "#a8683a"], fog: "#4a3430", fogNear: 30, fogFar: 110, sun: "#ffc890", light: 1,
    props: ["anvil", "gear", "pillar", "brazier", "banner", "rock"], landmarks: ["foundry", "castle"], weather: "sparks",
    mobs: ["golem", "skeleton", "imp", "cultist"], bosses: ["colossus", "behemoth"], accent: "#ffb04a",
    band: { style: "anvil", bpm: 132, root: 52 }, places: ["Gear Hall", "Anvil Ring", "Smelter Way", "Iron Court", "Bellows Gate", "Forge Throne"],
  },
  {
    id: "void", name: "Voidcrown Abyss", blurb: "Black stone floating over the void, purple rifts and the Stormblade throne.",
    ground: ["#2a2238", "#1e182a"], patch: "#3a2a52", crack: "#b04aff", crackGlow: 1, pave: "rune",
    hazard: "void", hazardColor: "#2a0a4a",
    sky: ["#08040e", "#2a0e4a", "#7a3ac0"], fog: "#24123a", fogNear: 26, fogFar: 100, sun: "#e0b0ff", light: 0.85,
    props: ["crystal", "pillar", "statue", "ruin", "brazier", "thorn"], landmarks: ["portal", "spire"], weather: "motes",
    mobs: ["cultist", "bat", "golem", "skeleton"], bosses: ["lich", "behemoth"], accent: "#b04aff",
    band: { style: "abyss", bpm: 124, root: 49 }, places: ["Rift Gate", "Shadow Ring", "Void Bridge", "Throne Steps", "Star Hall", "Crown Court"],
  },
];

export const STAGES_PER_REALM = 100;
export const DESIGNED_STAGES = REALMS.length * STAGES_PER_REALM;
export function realmOf(stage: number): Realm {
  if (stage <= DESIGNED_STAGES) return REALMS[Math.floor((stage - 1) / STAGES_PER_REALM)];
  const k = stage - DESIGNED_STAGES - 1;
  return REALMS[(Math.floor(k / 9) * 7 + (k % 9) * 5 + 3) % REALMS.length];
}

export interface MoodLook { sky: [string, string, string]; fog: string; sun: string; light: number; hemi: number; stars: boolean; rain: boolean }
export function moodLook(r: Realm, m: Mood): MoodLook {
  const dark = r.id === "crystal" || r.id === "void" || r.id === "grave" || r.id === "bog";
  switch (m) {
    case "dusk": return { sky: [mix(r.sky[0], "#2a1a4a", 0.4), mix(r.sky[1], "#ff7a5a", 0.45), mix(r.sky[2], "#ffb878", 0.55)], fog: mix(r.fog, "#c87a6a", 0.35), sun: "#ffc890", light: r.light * 0.95, hemi: 0.85, stars: false, rain: false };
    case "night": return { sky: [mix(r.sky[0], "#02040a", 0.7), mix(r.sky[1], "#0e1630", 0.7), mix(r.sky[2], "#24345a", 0.6)], fog: mix(r.fog, "#101830", 0.65), sun: "#bcd0ff", light: r.light * 0.7, hemi: 0.7, stars: true, rain: false };
    case "storm": return { sky: [mix(r.sky[0], "#141a24", 0.6), mix(r.sky[1], "#2a3242", 0.6), mix(r.sky[2], "#5a6476", 0.55)], fog: mix(r.fog, "#3a4250", 0.5), sun: "#d0d8e8", light: r.light * 0.8, hemi: 0.8, stars: false, rain: !dark };
    default: return { sky: r.sky, fog: r.fog, sun: r.sun, light: r.light, hemi: 1, stars: dark, rain: r.weather === "rain" };
  }
}
export function mix(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k), g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k), bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
