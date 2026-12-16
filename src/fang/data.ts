// Sunfang Run: everything the game is made of, as data. Twelve worlds (each with its own sky, sun, fog, light, path
// stone, what lies far below the cliff path, the silhouettes on the horizon, the props along the way, its weather, its
// band, its foes and its boss), the runners you can play, the wrist guns, the bombs, the powers and the upgrades.
export type WorldId = "summit" | "jungle" | "frost" | "dunes" | "caldera" | "lagoon" | "necro" | "crystal" | "storm" | "blossom" | "atlantis" | "sun";
export type Weather = "none" | "snow" | "petals" | "embers" | "leaves" | "dust" | "rain" | "fireflies" | "bubbles" | "sparkle" | "mist" | "motes";
export type Band = "epic" | "tribal" | "nordic" | "desert" | "forge" | "island" | "spooky" | "ethereal" | "action" | "festival" | "dream" | "finale";
export type Scale = "major" | "minor" | "dorian" | "mixo" | "lydian" | "penta" | "phryg" | "harm";
export type PathKind = "stone" | "jungle" | "ice" | "sand" | "obsidian" | "marble" | "slate" | "crystal" | "granite" | "lacquer" | "coral" | "gold";
export type Below = "clouds" | "canopy" | "chasm" | "dunes" | "lava" | "water" | "mist" | "glow" | "storm" | "valley" | "ocean" | "light";
export type Far = "peaks" | "jungle" | "icepeaks" | "pyramids" | "volcano" | "pagodas" | "spires" | "crystals" | "citadel" | "sakura" | "ruins" | "ziggurat";
export type Decor = "pillar" | "statue" | "brazier" | "banner" | "arch" | "pine" | "palm" | "fern" | "totem" | "falls" | "icespike" | "obelisk" | "urn" | "lavafall" | "spike" | "lantern" | "lotus" | "tomb" | "deadtree" | "crystal" | "mushroom" | "rod" | "gargoyle" | "sakura" | "gate" | "coral" | "kelp" | "shell" | "sundisc" | "cactus" | "island" | "bamboo";
export type BossId = "skytalon" | "vinemaw" | "rimehorn" | "scarabus" | "magmaul" | "tidecoil" | "lich" | "prismback" | "thunderjaw" | "dragon" | "kraken" | "sunfang";
export type BossKind = "flyer" | "serpent" | "walker";
export type Attack = "rocks" | "slam" | "beam" | "fire" | "summon" | "wave" | "bolts";

export interface WorldDef {
  id: WorldId; name: string; blurb: string;
  sky: [string, string, string]; sun: { col: string; size: number; elev: number; moon?: boolean }; stars: boolean; aurora?: boolean; bolts?: boolean;
  fog: string; fogNear: number; fogFar: number;
  hemi: [string, string, number]; key: [string, number]; exposure: number;
  path: { kind: PathKind; base: string; trim: string; accent: string; moss: string; glow?: boolean };
  below: { kind: Below; a: string; b: string };
  far: { kind: Far; a: string; b: string };
  decor: Decor[]; weather: Weather;
  band: Band; scale: Scale; bpm: number; root: number;
  foes: { guardian: string; totem: string; flyer: string; roller: string; raider: string; body: string; trim: string; eye: string };
  boss: BossId;
}

export const WORLDS: WorldDef[] = [
  {
    id: "summit", name: "Cloudspire Ruins", blurb: "Golden temple ruins on cliff paths above a sea of sunrise clouds",
    sky: ["#3A6FD8", "#9CC2F2", "#FFD6A2"], sun: { col: "#FFE3A0", size: 1.2, elev: 0.16 }, stars: false,
    fog: "#F6D8B8", fogNear: 70, fogFar: 360, hemi: ["#D8E8FF", "#9A7A5A", 1.05], key: ["#FFE6C2", 2.1], exposure: 1.02,
    path: { kind: "stone", base: "#CDAE80", trim: "#8E6C4A", accent: "#F2BE3A", moss: "#6E8E3E" },
    below: { kind: "clouds", a: "#FFFFFF", b: "#F4CDB4" }, far: { kind: "peaks", a: "#8E9CC8", b: "#D2BCD8" },
    decor: ["pillar", "statue", "brazier", "banner", "arch", "pine", "island", "falls"], weather: "motes",
    band: "epic", scale: "dorian", bpm: 118, root: 50,
    foes: { guardian: "Stone Sentinel", totem: "Sun Totem", flyer: "Cliff Bat", roller: "Boulder", raider: "Idol Raider", body: "#B8A07A", trim: "#6A5238", eye: "#FFD23A" },
    boss: "skytalon",
  },
  {
    id: "jungle", name: "Emerald Wilds", blurb: "Mossy jade ruins, vine arches and waterfalls over a deep green canopy",
    sky: ["#2E7E78", "#8EDCB4", "#EAF6C8"], sun: { col: "#F6FFC8", size: 1, elev: 0.42 }, stars: false,
    fog: "#AEDCB2", fogNear: 50, fogFar: 300, hemi: ["#D2FFE2", "#3A5A2A", 1.05], key: ["#FFF6D2", 1.8], exposure: 1.02,
    path: { kind: "jungle", base: "#8E9C7C", trim: "#4A5A3C", accent: "#3EEA9C", moss: "#4E8E2C" },
    below: { kind: "canopy", a: "#2E6E2E", b: "#62AE3E" }, far: { kind: "jungle", a: "#2E5E3E", b: "#5E8E5E" },
    decor: ["palm", "fern", "totem", "falls", "arch", "statue", "bamboo", "pillar"], weather: "fireflies",
    band: "tribal", scale: "mixo", bpm: 112, root: 52,
    foes: { guardian: "Jade Warden", totem: "Dart Totem", flyer: "Parrot Swarm", roller: "Mossy Boulder", raider: "Vine Poacher", body: "#5E8E6E", trim: "#2E4E3A", eye: "#3EEA9C" },
    boss: "vinemaw",
  },
  {
    id: "frost", name: "Frostfang Peaks", blurb: "Ice temples under a dancing aurora, snow pines and frozen chasms",
    sky: ["#0A1C40", "#3C5E9E", "#AECCF2"], sun: { col: "#E8F2FF", size: 0.8, elev: 0.08 }, stars: true, aurora: true,
    fog: "#B6CEF0", fogNear: 50, fogFar: 300, hemi: ["#DCEBFF", "#5A6A8A", 1.15], key: ["#DCE8FF", 1.7], exposure: 1.06,
    path: { kind: "ice", base: "#AECAE2", trim: "#5C7C9C", accent: "#7AF2FF", moss: "#E8F4FF" },
    below: { kind: "chasm", a: "#DCEEFF", b: "#5C8CCA" }, far: { kind: "icepeaks", a: "#C8DAF2", b: "#8AA8D8" },
    decor: ["icespike", "pine", "statue", "lantern", "pillar", "arch", "brazier", "falls"], weather: "snow",
    band: "nordic", scale: "minor", bpm: 104, root: 49,
    foes: { guardian: "Frost Golem", totem: "Icicle Totem", flyer: "Snow Owl", roller: "Snowball", raider: "Fur Raider", body: "#C8DCF2", trim: "#5A7A9A", eye: "#7AF2FF" },
    boss: "rimehorn",
  },
  {
    id: "dunes", name: "Sunscorch Dunes", blurb: "Sandstone causeways, turquoise inlays and pyramids on a sea of dunes",
    sky: ["#2A88D8", "#9CD2F2", "#FFE0A2"], sun: { col: "#FFF6D2", size: 1.4, elev: 0.5 }, stars: false,
    fog: "#F2D2A2", fogNear: 70, fogFar: 380, hemi: ["#FFF2D8", "#B8864A", 1.1], key: ["#FFF2D2", 2.2], exposure: 1,
    path: { kind: "sand", base: "#E2BA7A", trim: "#AA7C4A", accent: "#3CBACA", moss: "#C89A5A" },
    below: { kind: "dunes", a: "#EABA6A", b: "#C88A4A" }, far: { kind: "pyramids", a: "#D8A86A", b: "#F2D2A2" },
    decor: ["obelisk", "statue", "palm", "urn", "banner", "cactus", "pillar", "arch"], weather: "dust",
    band: "desert", scale: "harm", bpm: 116, root: 50,
    foes: { guardian: "Sand Sentinel", totem: "Scorpion Totem", flyer: "Desert Hawk", roller: "Scarab Roller", raider: "Dune Raider", body: "#D8B07A", trim: "#7A5232", eye: "#3CBACA" },
    boss: "scarabus",
  },
  {
    id: "caldera", name: "Ember Caldera", blurb: "Obsidian bridges over rivers of lava, ember rain and volcano peaks",
    sky: ["#1A0808", "#6E1E0E", "#FF7E3A"], sun: { col: "#FF9A4A", size: 1.6, elev: 0.06 }, stars: false,
    fog: "#6E2C1C", fogNear: 40, fogFar: 260, hemi: ["#FFB89A", "#3A1A1A", 1.0], key: ["#FFAA7A", 1.9], exposure: 1.12,
    path: { kind: "obsidian", base: "#4A3E44", trim: "#1E181C", accent: "#FF6E1A", moss: "#7A3A2A", glow: true },
    below: { kind: "lava", a: "#FF5A0A", b: "#FFC23A" }, far: { kind: "volcano", a: "#2A1414", b: "#5A2A1E" },
    decor: ["lavafall", "spike", "brazier", "statue", "pillar", "arch", "banner", "urn"], weather: "embers",
    band: "forge", scale: "phryg", bpm: 132, root: 45,
    foes: { guardian: "Magma Brute", totem: "Flame Totem", flyer: "Ember Imp", roller: "Lava Ball", raider: "Ash Raider", body: "#4A3A3A", trim: "#1E1414", eye: "#FF6E1A" },
    boss: "magmaul",
  },
  {
    id: "lagoon", name: "Lotus Lagoon", blurb: "White marble water temples, lotus lanterns and a pink sunset lagoon",
    sky: ["#4A3C8C", "#EC8EBA", "#FFCA9C"], sun: { col: "#FFD8B0", size: 1.5, elev: 0.1 }, stars: false,
    fog: "#F2BACA", fogNear: 60, fogFar: 340, hemi: ["#FFE2EE", "#6A5A8A", 1.05], key: ["#FFD6C2", 1.9], exposure: 1.02,
    path: { kind: "marble", base: "#ECE4DC", trim: "#BAAAA2", accent: "#FF8ABA", moss: "#8ACAB2" },
    below: { kind: "water", a: "#3ABACA", b: "#EC9ABA" }, far: { kind: "pagodas", a: "#6A5A9A", b: "#C88AB8" },
    decor: ["lotus", "lantern", "pillar", "statue", "bamboo", "arch", "palm", "banner"], weather: "petals",
    band: "island", scale: "major", bpm: 108, root: 53,
    foes: { guardian: "Marble Guard", totem: "Lotus Totem", flyer: "Dragonfly", roller: "Rolling Shell", raider: "Lagoon Pirate", body: "#E8E0D8", trim: "#8A7A9A", eye: "#FF8ABA" },
    boss: "tidecoil",
  },
  {
    id: "necro", name: "Moonlit Necropolis", blurb: "Crooked crypts, ghost-green lanterns and a giant moon over the mist",
    sky: ["#08081A", "#2C1A4C", "#6C4C8C"], sun: { col: "#EAF2FF", size: 2.2, elev: 0.3, moon: true }, stars: true,
    fog: "#3C2C5C", fogNear: 40, fogFar: 260, hemi: ["#B8A8FF", "#2A2A3A", 1.25], key: ["#C8D2FF", 1.6], exposure: 1.3,
    path: { kind: "slate", base: "#6A6A7C", trim: "#2C2C3C", accent: "#8AFF8A", moss: "#4A6A4A", glow: true },
    below: { kind: "mist", a: "#4C3C6C", b: "#8A6AAA" }, far: { kind: "spires", a: "#1A1430", b: "#3A2C5A" },
    decor: ["tomb", "lantern", "deadtree", "gargoyle", "pillar", "arch", "statue", "brazier"], weather: "fireflies",
    band: "spooky", scale: "harm", bpm: 100, root: 48,
    foes: { guardian: "Grave Knight", totem: "Skull Totem", flyer: "Night Bat", roller: "Rolling Pumpkin", raider: "Lantern Thief", body: "#7A7A8A", trim: "#2A2A3A", eye: "#8AFF8A" },
    boss: "lich",
  },
  {
    id: "crystal", name: "Crystal Deeps", blurb: "A cavern of glowing crystals and mushrooms above a shining abyss",
    sky: ["#05051C", "#1C1C4E", "#3E2C6E"], sun: { col: "#C8AAFF", size: 1, elev: 0.5 }, stars: true,
    fog: "#2C1C5C", fogNear: 35, fogFar: 230, hemi: ["#C8B8FF", "#2A1A4A", 1.3], key: ["#D8C8FF", 1.5], exposure: 1.3,
    path: { kind: "crystal", base: "#5A5A7E", trim: "#2C2C4C", accent: "#FF7AF2", moss: "#7AF2FF", glow: true },
    below: { kind: "glow", a: "#7A3AFF", b: "#3AF2FF" }, far: { kind: "crystals", a: "#3A2A7A", b: "#8A5AE8" },
    decor: ["crystal", "mushroom", "spike", "pillar", "lantern", "arch", "statue", "crystal"], weather: "sparkle",
    band: "ethereal", scale: "lydian", bpm: 122, root: 51,
    foes: { guardian: "Geode Golem", totem: "Prism Totem", flyer: "Glow Moth", roller: "Crystal Ball", raider: "Gem Raider", body: "#6A5A9A", trim: "#2A2A4A", eye: "#FF7AF2" },
    boss: "prismback",
  },
  {
    id: "storm", name: "Storm Citadel", blurb: "A granite fortress in the sky, lightning, rain and chained towers",
    sky: ["#1A2030", "#3E4E64", "#8E9EB2"], sun: { col: "#DCE8FF", size: 0.9, elev: 0.35 }, stars: false, bolts: true,
    fog: "#4E5E6E", fogNear: 40, fogFar: 260, hemi: ["#C8D8F0", "#3A3A44", 1.2], key: ["#E2EAFF", 1.6], exposure: 1.18,
    path: { kind: "granite", base: "#80808A", trim: "#3C3C44", accent: "#FFD23A", moss: "#5A6A5A" },
    below: { kind: "storm", a: "#3C4252", b: "#6E7484" }, far: { kind: "citadel", a: "#2A3040", b: "#4E5A6E" },
    decor: ["rod", "banner", "gargoyle", "pillar", "statue", "arch", "brazier", "lantern"], weather: "rain",
    band: "action", scale: "minor", bpm: 138, root: 47,
    foes: { guardian: "Iron Warden", totem: "Spark Totem", flyer: "Storm Crow", roller: "Iron Ball", raider: "Sky Corsair", body: "#8A8A96", trim: "#3A3A44", eye: "#FFD23A" },
    boss: "thunderjaw",
  },
  {
    id: "blossom", name: "Blossom Kingdom", blurb: "Lacquered bridges, paper lanterns, festival colour and cherry trees",
    sky: ["#6AB8F2", "#CAE8FF", "#FFE8F2"], sun: { col: "#FFF8E2", size: 1.1, elev: 0.45 }, stars: false,
    fog: "#FFE2EC", fogNear: 70, fogFar: 380, hemi: ["#FFF2F8", "#8A6A6A", 1.05], key: ["#FFF2E2", 2], exposure: 1,
    path: { kind: "lacquer", base: "#C84A3A", trim: "#6A2A1A", accent: "#FFD23A", moss: "#E8C8A8" },
    below: { kind: "valley", a: "#9AD87A", b: "#FFB8D2" }, far: { kind: "sakura", a: "#8A9AC8", b: "#F2B8D2" },
    decor: ["sakura", "gate", "lantern", "bamboo", "pillar", "statue", "banner", "brazier"], weather: "petals",
    band: "festival", scale: "penta", bpm: 124, root: 55,
    foes: { guardian: "Oni Guard", totem: "Lantern Totem", flyer: "Paper Crane", roller: "Festival Drum", raider: "Masked Raider", body: "#E85A4A", trim: "#2A1A1A", eye: "#FFD23A" },
    boss: "dragon",
  },
  {
    id: "atlantis", name: "Sunken Atlantis", blurb: "Coral marble causeways in a sunken city, kelp, bubbles and light rays",
    sky: ["#02203C", "#0A5C7C", "#3CAABA"], sun: { col: "#BAF2FF", size: 1.3, elev: 0.6 }, stars: false,
    fog: "#1C6C82", fogNear: 35, fogFar: 230, hemi: ["#AAF2FF", "#0A3A4A", 1.25], key: ["#C8F8FF", 1.5], exposure: 1.2,
    path: { kind: "coral", base: "#DACAB2", trim: "#8A7A6A", accent: "#3CF2CA", moss: "#E87A8A" },
    below: { kind: "ocean", a: "#0A3A5C", b: "#3CBACA" }, far: { kind: "ruins", a: "#0A3A52", b: "#2A7A8A" },
    decor: ["coral", "kelp", "shell", "pillar", "statue", "arch", "urn", "coral"], weather: "bubbles",
    band: "dream", scale: "dorian", bpm: 96, root: 52,
    foes: { guardian: "Coral Knight", totem: "Urchin Totem", flyer: "Jelly Drifter", roller: "Rolling Clam", raider: "Deep Diver", body: "#3AAAB0", trim: "#0A3A4A", eye: "#3CF2CA" },
    boss: "kraken",
  },
  {
    id: "sun", name: "Golden Sun Temple", blurb: "The Sunfang's own temple: gold, light and ziggurats under the sun disc",
    sky: ["#FF9C3C", "#FFD27C", "#FFF4DA"], sun: { col: "#FFF8D2", size: 2.4, elev: 0.22 }, stars: false,
    fog: "#FFE2AA", fogNear: 70, fogFar: 360, hemi: ["#FFF4D8", "#B8863A", 1.05], key: ["#FFF2C8", 2.2], exposure: 0.95,
    path: { kind: "gold", base: "#F2D28A", trim: "#B88A3A", accent: "#FFF6A2", moss: "#E8B85A" },
    below: { kind: "light", a: "#FFEABA", b: "#FFC86A" }, far: { kind: "ziggurat", a: "#E8A84A", b: "#FFD88A" },
    decor: ["sundisc", "statue", "brazier", "banner", "pillar", "obelisk", "arch", "urn"], weather: "motes",
    band: "finale", scale: "mixo", bpm: 126, root: 50,
    foes: { guardian: "Gilded Sentinel", totem: "Sunray Totem", flyer: "Sun Wisp", roller: "Golden Orb", raider: "Temple Robber", body: "#E8C26A", trim: "#7A5A2A", eye: "#FFFFFF" },
    boss: "sunfang",
  },
];
export const STAGES_PER_WORLD = 100;
export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
export const worldOf = (id: WorldId) => WORLDS.find((w) => w.id === id) ?? WORLDS[0];

export interface BossDef { id: BossId; name: string; title: string; kind: BossKind; hp: number; col: string; col2: string; glow: string; attacks: Attack[] }
export const BOSSES: Record<BossId, BossDef> = {
  skytalon: { id: "skytalon", name: "Skytalon", title: "the stone roc of the summit", kind: "flyer", hp: 900, col: "#B8A27A", col2: "#6A5238", glow: "#FFD23A", attacks: ["rocks", "wave"] },
  vinemaw: { id: "vinemaw", name: "Vinemaw", title: "the jade serpent of the wilds", kind: "serpent", hp: 1100, col: "#3E8E4E", col2: "#1E4E2A", glow: "#3EEA9C", attacks: ["summon", "rocks", "wave"] },
  rimehorn: { id: "rimehorn", name: "Rimehorn", title: "the ice mammoth golem", kind: "walker", hp: 1300, col: "#C8DCF2", col2: "#5A7A9A", glow: "#7AF2FF", attacks: ["slam", "rocks", "beam"] },
  scarabus: { id: "scarabus", name: "Scarabus", title: "king of the golden scarabs", kind: "walker", hp: 1500, col: "#E8B83A", col2: "#2A6A7A", glow: "#3CBACA", attacks: ["summon", "slam", "wave"] },
  magmaul: { id: "magmaul", name: "Magmaul", title: "the molten golem", kind: "walker", hp: 1700, col: "#3A2E30", col2: "#1A1214", glow: "#FF6E1A", attacks: ["fire", "slam", "rocks"] },
  tidecoil: { id: "tidecoil", name: "Tidecoil", title: "the lagoon dragon", kind: "serpent", hp: 1900, col: "#3ABACA", col2: "#E8E0D8", glow: "#FF8ABA", attacks: ["wave", "beam", "summon"] },
  lich: { id: "lich", name: "The Lantern Lich", title: "keeper of the necropolis", kind: "flyer", hp: 2100, col: "#E8E4D8", col2: "#3A2A5A", glow: "#8AFF8A", attacks: ["bolts", "summon", "beam"] },
  prismback: { id: "prismback", name: "Prismback", title: "the crystal tortoise", kind: "walker", hp: 2300, col: "#5A4A8A", col2: "#2A2A4A", glow: "#FF7AF2", attacks: ["beam", "rocks", "slam"] },
  thunderjaw: { id: "thunderjaw", name: "Thunderjaw", title: "the storm wyvern", kind: "flyer", hp: 2500, col: "#4E5A6E", col2: "#1A2030", glow: "#FFD23A", attacks: ["bolts", "fire", "wave"] },
  dragon: { id: "dragon", name: "The Paper Dragon", title: "spirit of the festival", kind: "serpent", hp: 2700, col: "#E83A3A", col2: "#FFD23A", glow: "#FFF2A2", attacks: ["fire", "summon", "wave"] },
  kraken: { id: "kraken", name: "The Abyss Kraken", title: "terror of the sunken city", kind: "serpent", hp: 2900, col: "#6A3A8A", col2: "#E87A9A", glow: "#3CF2CA", attacks: ["slam", "rocks", "beam"] },
  sunfang: { id: "sunfang", name: "The Sunfang", title: "the colossus wakes for the last time", kind: "walker", hp: 3400, col: "#C8A86A", col2: "#4A3A2A", glow: "#FFF6A2", attacks: ["slam", "beam", "fire", "rocks"] },
};

// ---------------------------------------------------------------- runners
export type RunnerId = "nova" | "bram" | "lumi" | "tiko" | "rhea" | "jax" | "mara" | "finn";
export type Hair = "pony" | "short" | "bun" | "spiky" | "long" | "mohawk" | "braid" | "bald";
export type Hat = "none" | "helmet" | "hood" | "goggles" | "wide" | "visor" | "band" | "captain";
export interface RunnerDef {
  id: RunnerId; name: string; title: string; blurb: string; perk: string; price: number; gems: number;
  skin: string; hair: string; hairStyle: Hair; hat: Hat; top: string; top2: string; pants: string; boots: string; scarf: string; build: number;
}
export const RUNNERS: RunnerDef[] = [
  { id: "nova", name: "Nova Reyes", title: "Sky-ruin explorer", blurb: "Took the Sunfang Idol and never looked back", perk: "Balanced: a little of everything", price: 0, gems: 0, skin: "#C8906A", hair: "#3A2418", hairStyle: "pony", hat: "goggles", top: "#7A4A2A", top2: "#E8D8B8", pants: "#3E4A5A", boots: "#4A2E1E", scarf: "#2EC8C0", build: 1 },
  { id: "bram", name: "Bram Stonehart", title: "Old mine foreman", blurb: "Built like a wall, runs like a landslide", perk: "+1 heart", price: 2500, gems: 0, skin: "#E2B08A", hair: "#8A4A2A", hairStyle: "short", hat: "helmet", top: "#3A5A8A", top2: "#E8A83A", pants: "#4A3A2A", boots: "#2A1E14", scarf: "#C83A2A", build: 1.18 },
  { id: "lumi", name: "Lumi Frost", title: "Peak scout", blurb: "Grew up on the Frostfang ridges", perk: "Magnet and wings last longer", price: 5000, gems: 0, skin: "#F2D2BA", hair: "#F2F2FA", hairStyle: "braid", hat: "hood", top: "#E8EEF8", top2: "#5AA8E8", pants: "#5A6A8A", boots: "#E8EEF8", scarf: "#7AF2FF", build: 0.95 },
  { id: "tiko", name: "Tiko Swift", title: "Rooftop acrobat", blurb: "Small, quick and impossible to catch", perk: "Higher jumps, faster lane moves", price: 0, gems: 25, skin: "#8A5A3A", hair: "#1A1A1A", hairStyle: "spiky", hat: "band", top: "#F2C23A", top2: "#E83A5A", pants: "#2A3A6A", boots: "#E8E8E8", scarf: "#E83A5A", build: 0.86 },
  { id: "rhea", name: "Rhea Sandor", title: "Desert ranger", blurb: "Knows every dune and every trick of the sun", perk: "Coins are worth 25% more", price: 9000, gems: 0, skin: "#B07A52", hair: "#2A1A12", hairStyle: "long", hat: "wide", top: "#C87A3A", top2: "#3CBACA", pants: "#8A6A4A", boots: "#5A3A22", scarf: "#3CBACA", build: 1 },
  { id: "jax", name: "Jax Volt", title: "Neon courier", blurb: "Delivers anything, anywhere, at full speed", perk: "Wrist gun fires 25% faster", price: 0, gems: 60, skin: "#6A4230", hair: "#3AF2FF", hairStyle: "mohawk", hat: "visor", top: "#1E1E2E", top2: "#3AF2FF", pants: "#2A2A3A", boots: "#E83AF2", scarf: "#E83AF2", build: 1.02 },
  { id: "mara", name: "Mara Thorn", title: "Jungle tracker", blurb: "Hunts poachers in the Emerald Wilds", perk: "Bombs blast 30% wider", price: 15000, gems: 0, skin: "#9A6A4A", hair: "#5A2A1A", hairStyle: "bun", hat: "none", top: "#3E6E3E", top2: "#C8A86A", pants: "#4A3A2A", boots: "#3A2A1A", scarf: "#C83A3A", build: 0.98 },
  { id: "finn", name: "Captain Finn", title: "Retired sky pirate", blurb: "Sailed every cloud sea there is", perk: "Shield and boost last longer", price: 0, gems: 120, skin: "#E8B89A", hair: "#E8E8E8", hairStyle: "bald", hat: "captain", top: "#2A3A6A", top2: "#F2C23A", pants: "#E8E0D2", boots: "#1A1A1A", scarf: "#E83A3A", build: 1.08 },
];
export const runnerOf = (id: RunnerId) => RUNNERS.find((r) => r.id === id) ?? RUNNERS[0];

// ---------------------------------------------------------------- wrist guns (fire by themselves at what's ahead)
export type GunId = "spark" | "twin" | "scatter" | "rifle" | "arc" | "rocket" | "flame" | "storm";
export type GunKind = "bullet" | "spread" | "chain" | "rocket" | "flame";
export interface GunDef { id: GunId; name: string; blurb: string; price: number; rate: number; dmg: number; range: number; col: string; kind: GunKind; splash: number }
export const GUNS: GunDef[] = [
  { id: "spark", name: "Spark Pistol", blurb: "A trusty wrist blaster", price: 0, rate: 3.2, dmg: 18, range: 34, col: "#FFD23A", kind: "bullet", splash: 0 },
  { id: "twin", name: "Twin Darts", blurb: "Two quick darts at once", price: 1800, rate: 5, dmg: 15, range: 36, col: "#7AF2E6", kind: "bullet", splash: 0 },
  { id: "scatter", name: "Scatter Bow", blurb: "A fan of five bolts, close range", price: 4200, rate: 1.6, dmg: 14, range: 24, col: "#FF9A3A", kind: "spread", splash: 0 },
  { id: "rifle", name: "Sun Rifle", blurb: "Long range, hard hitting", price: 7500, rate: 1.8, dmg: 62, range: 54, col: "#FFF2A2", kind: "bullet", splash: 0 },
  { id: "arc", name: "Arc Gauntlet", blurb: "Lightning that jumps between foes", price: 11000, rate: 2.2, dmg: 30, range: 30, col: "#8AB8FF", kind: "chain", splash: 0 },
  { id: "rocket", name: "Rocket Sling", blurb: "Little rockets that blow up crowds", price: 16000, rate: 1.2, dmg: 70, range: 46, col: "#FF6A3A", kind: "rocket", splash: 4 },
  { id: "flame", name: "Dragon Torch", blurb: "A cone of fire right in front", price: 22000, rate: 9, dmg: 9, range: 15, col: "#FF8A2A", kind: "flame", splash: 0 },
  { id: "storm", name: "Storm Minigun", blurb: "A rain of bullets that never stops", price: 32000, rate: 12, dmg: 11, range: 42, col: "#FFE27A", kind: "bullet", splash: 0 },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

// ---------------------------------------------------------------- bombs (thrown ahead: they blow up foes AND traps)
export type BombId = "clay" | "fire" | "frost" | "thunder" | "cluster" | "smoke";
export interface BombDef { id: BombId; name: string; blurb: string; price: number; pack: number; radius: number; dmg: number; col: string }
export const BOMBS: BombDef[] = [
  { id: "clay", name: "Clay Grenade", blurb: "Blasts traps and foes out of the path", price: 300, pack: 3, radius: 7, dmg: 140, col: "#E8A85A" },
  { id: "fire", name: "Fire Pot", blurb: "A big burning blast", price: 600, pack: 3, radius: 9, dmg: 200, col: "#FF6A2A" },
  { id: "frost", name: "Frost Orb", blurb: "Freezes everything ahead, then shatters it", price: 650, pack: 3, radius: 10, dmg: 160, col: "#7AE2FF" },
  { id: "thunder", name: "Thunder Egg", blurb: "Lightning strikes every foe in sight", price: 900, pack: 2, radius: 12, dmg: 260, col: "#8AB8FF" },
  { id: "cluster", name: "Cluster Seeds", blurb: "Five blasts down the whole path", price: 1100, pack: 2, radius: 16, dmg: 180, col: "#FFD23A" },
  { id: "smoke", name: "Smoke Bomb", blurb: "The colossus loses your trail", price: 500, pack: 2, radius: 0, dmg: 0, col: "#B8B8C8" },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

// ---------------------------------------------------------------- powers (orbs on the path turn them on; stored ones on the POWER button)
export type PowerId = "magnet" | "shield" | "boost" | "wings" | "double" | "slowmo";
export interface PowerDef { id: PowerId; name: string; blurb: string; price: number; dur: number; col: string }
export const POWERS: PowerDef[] = [
  { id: "magnet", name: "Coin Magnet", blurb: "Pulls every coin to you", price: 400, dur: 12, col: "#FF5A7A" },
  { id: "shield", name: "Sun Shield", blurb: "Shrugs off hits and the colossus", price: 500, dur: 14, col: "#5AB8FF" },
  { id: "boost", name: "Sprint Boost", blurb: "Run flat out through everything", price: 700, dur: 6, col: "#FFB03A" },
  { id: "wings", name: "Glide Wings", blurb: "Fly over the path, coins in the sky", price: 900, dur: 8, col: "#B07AFF" },
  { id: "double", name: "Double Coins", blurb: "Every coin counts twice", price: 600, dur: 16, col: "#FFD23A" },
  { id: "slowmo", name: "Slow Time", blurb: "The world slows, you don't", price: 650, dur: 7, col: "#5AF2C8" },
];
export const powerOf = (id: PowerId) => POWERS.find((p) => p.id === id) ?? POWERS[0];

// ---------------------------------------------------------------- upgrades
export type UpgradeId = "magnet" | "shield" | "boost" | "wings" | "hearts" | "gun" | "coins" | "bombs" | "chase";
export interface UpgradeDef { id: UpgradeId; name: string; blurb: string; col: string }
export const UPGRADES: UpgradeDef[] = [
  { id: "hearts", name: "Brave Heart", blurb: "+1 heart you can carry", col: "#FF4A6A" },
  { id: "gun", name: "Gunsmith", blurb: "+12% wrist gun damage", col: "#FFD23A" },
  { id: "magnet", name: "Strong Magnet", blurb: "Magnet lasts longer and pulls wider", col: "#FF5A7A" },
  { id: "shield", name: "Thick Shield", blurb: "Shield lasts longer", col: "#5AB8FF" },
  { id: "boost", name: "Long Sprint", blurb: "Boost lasts longer", col: "#FFB03A" },
  { id: "wings", name: "Wide Wings", blurb: "Wings last longer", col: "#B07AFF" },
  { id: "coins", name: "Lucky Coins", blurb: "+10% coin value", col: "#FFE27A" },
  { id: "bombs", name: "Big Blasts", blurb: "+15% bomb radius and damage", col: "#FF8A3A" },
  { id: "chase", name: "Head Start", blurb: "The colossus falls back faster", col: "#7AF2E6" },
];
export const MAX_UP = 6;
export const upCost = (lv: number) => [400, 1100, 2400, 4800, 9000, 16000][lv] ?? 99999;
export const START_HEARTS = 3;
export const heartsMax = (lv: number, runner: RunnerId = "nova") => START_HEARTS + lv + (runner === "bram" ? 1 : 0);

// ---------------------------------------------------------------- legs (the parts of an expedition)
export type LegKind = "run" | "gauntlet" | "cart" | "zip" | "river" | "bridges" | "ambush" | "crumble" | "glide" | "boss";
export const LEG: Record<LegKind, { title: string; hint: string; col: string }> = {
  run: { title: "Cliff Run", hint: "Turn at the corners, jump the gaps", col: "#FFC93A" },
  gauntlet: { title: "Trap Gauntlet", hint: "Blades, fire jets and falling gates", col: "#FF8A3A" },
  cart: { title: "Mine Cart Descent", hint: "Lean at the forks, duck the beams", col: "#C8A86A" },
  zip: { title: "Zip-line Crossing", hint: "Lean for the coins in the sky", col: "#7AE2FF" },
  river: { title: "River Rapids", hint: "Slide down the falls, dodge the rocks", col: "#5AB8FF" },
  bridges: { title: "Rope Bridges", hint: "Narrow planks over the drop", col: "#E8B87A" },
  ambush: { title: "Guardian Ambush", hint: "Your gun fires by itself · bomb the crowds", col: "#FF5A7A" },
  crumble: { title: "Crumbling Halls", hint: "Keep moving, the floor is falling", col: "#B8A8FF" },
  glide: { title: "Glide Canyon", hint: "Wings on: fly through the coin rings", col: "#B07AFF" },
  boss: { title: "Boss Chase", hint: "Shoot it, bomb it, dodge what it throws", col: "#FF4A6A" },
};
