// Featherbolt Wars: everything the game is made of, as data — the twelve lands of the journey to the Snatcher Citadel,
// the Featherbolt flock (ten birds, each with its own trick), the launchers ("guns"), the bombs, the power-ups, the fort
// materials, the Snatchers (weasels who stole the Sky Eggs) and their machines, and the upgrades. Pure data: no three.js,
// so the fort builder and the tests can use it in Node too.

// ---------------------------------------------------------------- lands
export type LandId = "meadow" | "canyon" | "jungle" | "frost" | "cove" | "crater" | "autumn" | "bog" | "blossom" | "crystal" | "cloud" | "citadel";
export type Weather = "none" | "pollen" | "dust" | "fireflies" | "snow" | "spray" | "embers" | "leaves" | "mist" | "petals" | "sparkle" | "wind" | "ash";
export interface Land {
  id: LandId; name: string; blurb: string;
  /** sky: top, horizon, sun glow; fog; light */
  skyTop: string; skyHor: string; sunCol: string; fog: string; sun: string; hemiSky: string; hemiGround: string;
  /** ground layers and far ridges (near → far) */
  grass: string; soil: string; rock: string; ridges: [string, string, string]; water: string | null;
  /** props scattered on the valley floor and the far scenery kind */
  props: string[]; far: "hills" | "mesas" | "peaks" | "spires" | "volcano" | "cliffs" | "terraces" | "crystals" | "clouds" | "towers";
  weather: Weather; night: boolean; sunAngle: number;
  /** what the forts are mostly built of here */
  mats: Mat[];
  /** music: scale, root note, tempo, band */
  root: number; scale: "major" | "dorian" | "mixo" | "minor" | "phryg" | "lydian" | "penta" | "harm"; bpm: number; band: "folk" | "desert" | "tribal" | "ice" | "sea" | "fire" | "harvest" | "swamp" | "zen" | "glass" | "sky" | "war";
  boss: BossId;
}
export const LANDS: Land[] = [
  { id: "meadow", name: "Clover Meadows", blurb: "Rolling green hills where the first eggs were taken", skyTop: "#5AA8F0", skyHor: "#CDEBFF", sunCol: "#FFF3C8", fog: "#BFE2F6", sun: "#FFF4DC", hemiSky: "#DDF0FF", hemiGround: "#6A8A4A",
    grass: "#6CC24A", soil: "#8A6A3A", rock: "#9A9A8A", ridges: ["#5AAA5A", "#7ABA9A", "#A8D0DA"], water: "#4AA8E0", props: ["oak", "bush", "flower", "fence", "mushroom", "rock"], far: "hills",
    weather: "pollen", night: false, sunAngle: 0.9, mats: ["wood", "glass", "wood", "stone"], root: 62, scale: "major", bpm: 112, band: "folk", boss: "digger" },
  { id: "canyon", name: "Sunbaked Canyon", blurb: "Red rock arches and dusty mesas under a blazing sun", skyTop: "#3A8AE0", skyHor: "#FFE0B0", sunCol: "#FFD48A", fog: "#F2C89A", sun: "#FFE2B0", hemiSky: "#FFE8C8", hemiGround: "#9A5A3A",
    grass: "#D89A5A", soil: "#B8683A", rock: "#C8784A", ridges: ["#C8683A", "#D88A5A", "#E8B88A"], water: null, props: ["cactus", "rock", "skull", "arch", "tumble", "bush"], far: "mesas",
    weather: "dust", night: false, sunAngle: 1.1, mats: ["wood", "stone", "glass", "wood"], root: 64, scale: "phryg", bpm: 104, band: "desert", boss: "dune" },
  { id: "jungle", name: "Mistwood Jungle", blurb: "Giant leaves, vines and old temple stones in the mist", skyTop: "#3A8A7A", skyHor: "#BFE8C8", sunCol: "#E8FFC8", fog: "#9AD0A8", sun: "#F0FFD8", hemiSky: "#CFF0D8", hemiGround: "#2A5A2A",
    grass: "#3AA84A", soil: "#5A4A2A", rock: "#6A8A6A", ridges: ["#2A7A4A", "#4A9A6A", "#8AC0A0"], water: "#3A9A8A", props: ["palm", "fern", "vine", "temple", "flower", "rock"], far: "peaks",
    weather: "fireflies", night: false, sunAngle: 0.8, mats: ["wood", "stone", "wood", "glass"], root: 57, scale: "dorian", bpm: 118, band: "tribal", boss: "totem" },
  { id: "frost", name: "Frostpeak Pass", blurb: "Snowy pines and frozen forts high in the mountains", skyTop: "#6A9AD8", skyHor: "#E8F4FF", sunCol: "#FFFFFF", fog: "#D8E8F8", sun: "#F4F8FF", hemiSky: "#F0F6FF", hemiGround: "#8A9AB0",
    grass: "#EEF6FF", soil: "#B8C8D8", rock: "#8A9AB0", ridges: ["#C8D8EA", "#A8BCD8", "#E0EAF6"], water: "#8AC8E8", props: ["pine", "snowrock", "snowman", "crystal", "log", "fence"], far: "peaks",
    weather: "snow", night: false, sunAngle: 0.6, mats: ["ice", "wood", "stone", "ice"], root: 60, scale: "lydian", bpm: 96, band: "ice", boss: "yeti" },
  { id: "cove", name: "Tidecrest Cove", blurb: "Sandy beaches, shipwrecks and pirate weasel docks", skyTop: "#2A9AE8", skyHor: "#C8F2FF", sunCol: "#FFF6D0", fog: "#B8E8F8", sun: "#FFF8E0", hemiSky: "#D8F4FF", hemiGround: "#C8A86A",
    grass: "#F2DA9A", soil: "#D8B878", rock: "#8A8A7A", ridges: ["#4AB8C8", "#7ACAD8", "#B8E8F0"], water: "#2AB0D8", props: ["palm", "shell", "barrel", "anchor", "rock", "crate"], far: "cliffs",
    weather: "spray", night: false, sunAngle: 1.0, mats: ["wood", "wood", "stone", "metal"], root: 65, scale: "mixo", bpm: 122, band: "sea", boss: "kraken" },
  { id: "crater", name: "Ember Crater", blurb: "Lava rivers and smoking forges inside a sleeping volcano", skyTop: "#3A1A2A", skyHor: "#FF8A4A", sunCol: "#FFB06A", fog: "#8A3A2A", sun: "#FFB88A", hemiSky: "#FFB89A", hemiGround: "#3A1A1A",
    grass: "#4A3A3A", soil: "#2A1A1A", rock: "#5A4A4A", ridges: ["#4A2A2A", "#6A3A2A", "#A85A3A"], water: "#FF6A1A", props: ["basalt", "vent", "deadtree", "rock", "skull", "crystal"], far: "volcano",
    weather: "embers", night: true, sunAngle: 0.4, mats: ["stone", "metal", "stone", "wood"], root: 52, scale: "harm", bpm: 132, band: "fire", boss: "magma" },
  { id: "autumn", name: "Autumn Hollow", blurb: "Golden woods, pumpkin patches and windmills", skyTop: "#E8884A", skyHor: "#FFE0A8", sunCol: "#FFC27A", fog: "#F2C890", sun: "#FFD8A0", hemiSky: "#FFE8C8", hemiGround: "#8A4A2A",
    grass: "#C8902A", soil: "#7A4A2A", rock: "#9A7A5A", ridges: ["#C8682A", "#D88A3A", "#E8B87A"], water: "#5A8AB8", props: ["autumntree", "pumpkin", "hay", "windmill", "fence", "mushroom"], far: "hills",
    weather: "leaves", night: false, sunAngle: 0.35, mats: ["wood", "wood", "stone", "glass"], root: 59, scale: "minor", bpm: 100, band: "harvest", boss: "scarecrow" },
  { id: "bog", name: "Moonlit Bogtown", blurb: "Crooked shacks on stilts over a glowing swamp", skyTop: "#1A1A4A", skyHor: "#4A5A8A", sunCol: "#C8D8FF", fog: "#3A4A6A", sun: "#B8C8FF", hemiSky: "#8A9AD8", hemiGround: "#1A2A2A",
    grass: "#3A5A3A", soil: "#2A3A2A", rock: "#4A5A5A", ridges: ["#2A3A4A", "#3A4A6A", "#5A6A8A"], water: "#2A6A5A", props: ["willow", "reed", "lantern", "shack", "mushroom", "log"], far: "hills",
    weather: "mist", night: true, sunAngle: 0.5, mats: ["wood", "metal", "wood", "glass"], root: 55, scale: "phryg", bpm: 94, band: "swamp", boss: "croc" },
  { id: "blossom", name: "Blossom Terraces", blurb: "Cherry blossoms, rice terraces and paper lanterns", skyTop: "#E89AC8", skyHor: "#FFE8F2", sunCol: "#FFF0F6", fog: "#F6D0E0", sun: "#FFF2F6", hemiSky: "#FFF0F8", hemiGround: "#6A8A5A",
    grass: "#8AC86A", soil: "#8A6A4A", rock: "#A89A9A", ridges: ["#C88AB8", "#D8A8C8", "#F0D0E0"], water: "#7AC8E8", props: ["sakura", "lantern", "bamboo", "gate", "rock", "bush"], far: "terraces",
    weather: "petals", night: false, sunAngle: 0.7, mats: ["wood", "glass", "stone", "wood"], root: 63, scale: "penta", bpm: 108, band: "zen", boss: "dragon" },
  { id: "crystal", name: "Crystal Caverns", blurb: "Glowing gem caves deep under the mountains", skyTop: "#1A0A3A", skyHor: "#4A2A8A", sunCol: "#C8A8FF", fog: "#2A1A5A", sun: "#D8C8FF", hemiSky: "#A88AFF", hemiGround: "#1A0A2A",
    grass: "#3A2A5A", soil: "#2A1A3A", rock: "#4A3A6A", ridges: ["#2A1A4A", "#3A2A6A", "#5A3A8A"], water: "#4AC8FF", props: ["crystal", "geode", "mushroom", "stalag", "rock", "lantern"], far: "crystals",
    weather: "sparkle", night: true, sunAngle: 0.5, mats: ["glass", "stone", "metal", "glass"], root: 61, scale: "lydian", bpm: 116, band: "glass", boss: "golem" },
  { id: "cloud", name: "Cloudspire Heights", blurb: "Floating islands, sky bridges and weasel airships", skyTop: "#3A7AE8", skyHor: "#E8F4FF", sunCol: "#FFFFF0", fog: "#D8E8FF", sun: "#FFFFF4", hemiSky: "#F4FAFF", hemiGround: "#8AA8D8",
    grass: "#9AE07A", soil: "#B8A88A", rock: "#C8C8D8", ridges: ["#FFFFFF", "#E8F0FF", "#D0E0FF"], water: null, props: ["cloudtree", "balloon", "windmill", "flower", "rock", "kite"], far: "clouds",
    weather: "wind", night: false, sunAngle: 1.2, mats: ["wood", "metal", "glass", "stone"], root: 67, scale: "lydian", bpm: 124, band: "sky", boss: "zeppelin" },
  { id: "citadel", name: "Snatcher Citadel", blurb: "The iron fortress where General Snatchwhisker hoards the Sky Eggs", skyTop: "#2A1A2A", skyHor: "#8A3A3A", sunCol: "#FF8A5A", fog: "#4A2A2A", sun: "#FF9A7A", hemiSky: "#C88A8A", hemiGround: "#2A1A1A",
    grass: "#4A3A3A", soil: "#3A2A2A", rock: "#6A5A5A", ridges: ["#3A2A2A", "#5A3A3A", "#8A4A3A"], water: "#8A2A1A", props: ["spikes", "banner", "barrel", "chain", "rock", "deadtree"], far: "towers",
    weather: "ash", night: true, sunAngle: 0.3, mats: ["metal", "stone", "metal", "wood"], root: 50, scale: "minor", bpm: 138, band: "war", boss: "general" },
];
export const STAGES_PER_LAND = 100;
export const DESIGNED_STAGES = LANDS.length * STAGES_PER_LAND; // 1200, then endless remixes

// ---------------------------------------------------------------- materials
export type Mat = "wood" | "glass" | "ice" | "stone" | "metal" | "tnt" | "gold";
export interface MatDef { density: number; hp: number; fric: number; rest: number; score: number; coin: number }
/** hp is per square metre of face (plus a little), so a big stone block takes far more than a glass pane */
export const MATS: Record<Mat, MatDef> = {
  wood: { density: 0.7, hp: 9, fric: 0.65, rest: 0.08, score: 500, coin: 1 },
  glass: { density: 0.9, hp: 3.2, fric: 0.35, rest: 0.05, score: 500, coin: 1 },
  ice: { density: 0.85, hp: 4.2, fric: 0.15, rest: 0.05, score: 500, coin: 1 },
  stone: { density: 2.2, hp: 22, fric: 0.75, rest: 0.03, score: 800, coin: 2 },
  metal: { density: 3.0, hp: 42, fric: 0.5, rest: 0.05, score: 1000, coin: 3 },
  tnt: { density: 0.8, hp: 2.2, fric: 0.6, rest: 0.05, score: 1500, coin: 4 },
  gold: { density: 2.6, hp: 12, fric: 0.5, rest: 0.05, score: 3000, coin: 20 },
};

// ---------------------------------------------------------------- the flock
export type BirdId = "pip" | "zing" | "trio" | "boomba" | "frostie" | "drillo" | "rang" | "gulp" | "volt" | "titan";
export interface BirdDef {
  id: BirdId; name: string; kind: string; trick: string; r: number; density: number;
  /** damage dealt to each material, relative */
  vs: Partial<Record<Mat, number>>;
  /** body, belly, accent (crest/wing tips), beak */
  col: [string, string, string, string];
  unlock: number;
}
export const BIRDS: BirdDef[] = [
  { id: "pip", name: "Pip", kind: "Robin", trick: "Brave and steady: hits hard on wood and glass", r: 0.42, density: 2.4, vs: { metal: 0.8 }, col: ["#9A6440", "#FF6A2A", "#5A3A22", "#FFC23A"], unlock: 1 },
  { id: "zing", name: "Zing", kind: "Hummingbird", trick: "Tap to dash: a burst of speed straight ahead. Shatters glass", r: 0.34, density: 2.2, vs: { glass: 2.4, ice: 2.4, wood: 0.8, stone: 0.6, metal: 0.5 }, col: ["#1AC8A8", "#E8FFF4", "#8A3AE8", "#2A2A3A"], unlock: 3 },
  { id: "trio", name: "Triplets", kind: "Finches", trick: "Tap to split into three", r: 0.3, density: 2.4, vs: { glass: 1.8, ice: 1.8, wood: 0.9, stone: 0.7 }, col: ["#FFC81A", "#FFF4C8", "#FF8A1A", "#E8701A"], unlock: 6 },
  { id: "boomba", name: "Boomba", kind: "Puffin", trick: "Tap to explode (or it blows up a moment after it lands)", r: 0.5, density: 2.6, vs: { stone: 1.2 }, col: ["#2A2A3A", "#FFFFFF", "#FF6A1A", "#FF8A2A"], unlock: 10 },
  { id: "frostie", name: "Frostie", kind: "Snowy owl", trick: "Tap to freeze everything nearby: frozen blocks shatter easily", r: 0.46, density: 2.4, vs: {}, col: ["#F4FAFF", "#FFFFFF", "#6AC8FF", "#3A3A4A"], unlock: 16 },
  { id: "drillo", name: "Drillo", kind: "Kingfisher", trick: "Tap to drill: spins faster and bores through blocks. Cracks stone", r: 0.36, density: 3.2, vs: { stone: 2.2, metal: 1.4, wood: 1.1 }, col: ["#2A7AE8", "#FF8A3A", "#1A4AA8", "#1A1A2A"], unlock: 24 },
  { id: "rang", name: "Rang", kind: "Cockatoo", trick: "Tap to boomerang back the other way", r: 0.44, density: 2.4, vs: { wood: 1.3 }, col: ["#FF9AC8", "#FFFFFF", "#FFD23A", "#5A5A6A"], unlock: 34 },
  { id: "gulp", name: "Gulp", kind: "Pelican", trick: "Tap to drop a heavy egg bomb straight down", r: 0.52, density: 2.2, vs: {}, col: ["#F4F4F0", "#FFFFFF", "#FFB82A", "#FFA81A"], unlock: 46 },
  { id: "volt", name: "Volt", kind: "Swift", trick: "Tap for chain lightning that jumps between Snatchers and metal", r: 0.36, density: 2.2, vs: { metal: 2.2 }, col: ["#7A3AE8", "#E8D8FF", "#FFE81A", "#2A1A3A"], unlock: 60 },
  { id: "titan", name: "Titan", kind: "Eagle", trick: "Tap to grow huge and slam down", r: 0.6, density: 3.4, vs: { wood: 1.4, glass: 1.4, ice: 1.4, stone: 1.5, metal: 1.4 }, col: ["#7A4A2A", "#FFF4E0", "#FFD23A", "#FFC21A"], unlock: 80 },
];
export const birdOf = (id: BirdId) => BIRDS.find((b) => b.id === id) ?? BIRDS[0];
export const birdsAt = (stage: number) => BIRDS.filter((b) => b.unlock <= stage);

// ---------------------------------------------------------------- launchers ("guns")
export type GunId = "twig" | "twin" | "crossbow" | "bamboo" | "fan" | "rocket" | "storm" | "comet" | "gatling" | "ballista";
export interface GunDef { id: GunId; name: string; blurb: string; power: number; dmg: number; price: number; col: string; trail: string; extra: "none" | "flat" | "blast" | "pellets2" | "boost" | "shock" | "fire" | "volley" | "pierce" }
export const GUNS: GunDef[] = [
  { id: "twig", name: "Twig Sling", blurb: "The trusty forked branch", power: 1, dmg: 1, price: 0, col: "#A8743A", trail: "#FFFFFF", extra: "none" },
  { id: "twin", name: "Twin-Band Sling", blurb: "Double bands: a stronger pull", power: 1.07, dmg: 1.12, price: 600, col: "#C8843A", trail: "#FFF0C8", extra: "none" },
  { id: "crossbow", name: "Crossbow Perch", blurb: "Flatter, faster shots", power: 1.12, dmg: 1.18, price: 1600, col: "#7A5A3A", trail: "#C8F0FF", extra: "flat" },
  { id: "bamboo", name: "Bamboo Cannon", blurb: "A thundering blast from a bamboo barrel", power: 1.18, dmg: 1.3, price: 3200, col: "#8AB83A", trail: "#E8E0C8", extra: "blast" },
  { id: "fan", name: "Triple Fan", blurb: "Two seed pellets fly with every bird", power: 1.1, dmg: 1.2, price: 5200, col: "#3AA8C8", trail: "#BFF6FF", extra: "pellets2" },
  { id: "rocket", name: "Rocket Sling", blurb: "A booster kicks in after launch", power: 1.16, dmg: 1.36, price: 8000, col: "#E8503A", trail: "#FFB06A", extra: "boost" },
  { id: "storm", name: "Storm Sling", blurb: "Every landing zaps the nearest Snatcher", power: 1.15, dmg: 1.42, price: 12000, col: "#5A6AE8", trail: "#C8D8FF", extra: "shock" },
  { id: "comet", name: "Comet Catapult", blurb: "Birds blaze with comet fire that burns wood", power: 1.22, dmg: 1.55, price: 17000, col: "#FF7A2A", trail: "#FFD27A", extra: "fire" },
  { id: "gatling", name: "Gatling Nest", blurb: "A volley of four seed shells follows each bird", power: 1.14, dmg: 1.45, price: 24000, col: "#6A6A7A", trail: "#FFE8A8", extra: "volley" },
  { id: "ballista", name: "Thunder Ballista", blurb: "Birds punch straight through the first block", power: 1.28, dmg: 1.8, price: 32000, col: "#3A3A5A", trail: "#E8D8FF", extra: "pierce" },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

// ---------------------------------------------------------------- bombs (fired from the launcher instead of a bird)
export type BombId = "egg" | "pepper" | "frost" | "thunder" | "cluster" | "gust" | "melon" | "star";
export interface BombDef { id: BombId; name: string; blurb: string; r: number; radius: number; push: number; dmg: number; price: number; pack: number; col: string; glow: string }
export const BOMBS: BombDef[] = [
  { id: "egg", name: "Egg Bomb", blurb: "A classic: tap to blow it up, or it bursts on impact", r: 0.36, radius: 2.8, push: 13, dmg: 22, price: 150, pack: 3, col: "#F4F0E0", glow: "#FFC85A" },
  { id: "pepper", name: "Pepper Bomb", blurb: "Bursts into flames that burn wood away", r: 0.34, radius: 2.6, push: 10, dmg: 18, price: 260, pack: 3, col: "#E8301A", glow: "#FF8A2A" },
  { id: "frost", name: "Frost Bomb", blurb: "Freezes a whole tower solid: it shatters", r: 0.36, radius: 3.6, push: 6, dmg: 10, price: 300, pack: 3, col: "#9AE8FF", glow: "#C8F4FF" },
  { id: "thunder", name: "Thunder Egg", blurb: "Lightning jumps between every Snatcher nearby", r: 0.36, radius: 2.4, push: 9, dmg: 16, price: 420, pack: 3, col: "#7A5AE8", glow: "#FFE81A" },
  { id: "cluster", name: "Cluster Nut", blurb: "Splits into five little bombs", r: 0.38, radius: 1.8, push: 8, dmg: 12, price: 520, pack: 3, col: "#A8743A", glow: "#FFB86A" },
  { id: "gust", name: "Gust Bomb", blurb: "A huge blast of wind that flings towers over", r: 0.36, radius: 5.5, push: 26, dmg: 6, price: 360, pack: 3, col: "#C8F0E8", glow: "#FFFFFF" },
  { id: "melon", name: "Mega Melon", blurb: "The biggest bang in the valley", r: 0.5, radius: 5, push: 22, dmg: 42, price: 800, pack: 2, col: "#3AB84A", glow: "#FF6A3A" },
  { id: "star", name: "Starburst", blurb: "Fireworks shoot out in eight directions", r: 0.36, radius: 2.2, push: 10, dmg: 16, price: 1100, pack: 2, col: "#FF5AC8", glow: "#FFE85A" },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

// ---------------------------------------------------------------- power-ups (used before a shot)
export type PowerId = "aim" | "triple" | "giant" | "fire" | "slowmo" | "shield" | "magnet" | "double";
export interface PowerDef { id: PowerId; name: string; blurb: string; price: number; col: string }
export const POWERS: PowerDef[] = [
  { id: "aim", name: "Eagle Eye", blurb: "Shows the full flight path for your next 3 shots", price: 80, col: "#3AE8C8" },
  { id: "triple", name: "Triple Shot", blurb: "Your next bird flies out as three", price: 150, col: "#FFC81A" },
  { id: "giant", name: "Giant Bird", blurb: "Your next bird is twice the size and weight", price: 180, col: "#FF6A3A" },
  { id: "fire", name: "Fire Feathers", blurb: "Your next bird burns through wood and hits harder", price: 160, col: "#FF3A1A" },
  { id: "slowmo", name: "Slow Motion", blurb: "Time slows while your next bird flies", price: 120, col: "#8A7AFF" },
  { id: "shield", name: "Nest Shield", blurb: "Blocks cannon shells for this whole fort", price: 140, col: "#3AA8FF" },
  { id: "magnet", name: "Coin Magnet", blurb: "Pulls every coin to you for this fort", price: 90, col: "#E83A6A" },
  { id: "double", name: "Double Coins", blurb: "Doubles the coins from this fort", price: 200, col: "#FFD23A" },
];
export const powerOf = (id: PowerId) => POWERS.find((p) => p.id === id) ?? POWERS[0];

// ---------------------------------------------------------------- upgrades
export type UpgradeId = "might" | "pull" | "flock" | "coins" | "hearts" | "luck";
export interface UpgradeDef { id: UpgradeId; name: string; blurb: string }
export const UPGRADES: UpgradeDef[] = [
  { id: "might", name: "Bird Might", blurb: "+8% damage from every bird" },
  { id: "pull", name: "Stronger Pull", blurb: "+3% launch power" },
  { id: "flock", name: "Bigger Flock", blurb: "+1 bird per fort at levels 2, 5 and 8" },
  { id: "coins", name: "Coin Finder", blurb: "+10% coins" },
  { id: "hearts", name: "Brave Hearts", blurb: "+1 heart at levels 3, 6 and 9" },
  { id: "luck", name: "Lucky Crates", blurb: "More power crates and coin balloons in forts" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(220 * Math.pow(1.62, lv));
export const flockBonus = (lv: number) => (lv >= 8 ? 3 : lv >= 5 ? 2 : lv >= 2 ? 1 : 0);
export const START_HEARTS = 3;
export const heartsMax = (lv: number) => START_HEARTS + (lv >= 9 ? 3 : lv >= 6 ? 2 : lv >= 3 ? 1 : 0);

// ---------------------------------------------------------------- the Snatchers
export type FoeId = "grunt" | "scout" | "brute" | "captain" | "gunner" | "pilot" | "chief";
export interface FoeDef { id: FoeId; name: string; r: number; hp: number; coin: number; score: number; fur: string; belly: string; gear: string }
export const FOES: Record<FoeId, FoeDef> = {
  grunt: { id: "grunt", name: "Snatcher", r: 0.4, hp: 2.6, coin: 4, score: 5000, fur: "#B8743A", belly: "#F2D8B0", gear: "#3A3A4A" },
  scout: { id: "scout", name: "Scout", r: 0.34, hp: 2.0, coin: 4, score: 5000, fur: "#C8884A", belly: "#FFE8C8", gear: "#5AC8E8" },
  brute: { id: "brute", name: "Brute", r: 0.52, hp: 7.5, coin: 9, score: 8000, fur: "#8A5A2A", belly: "#E8C89A", gear: "#7A7A8A" },
  captain: { id: "captain", name: "Captain", r: 0.46, hp: 5.5, coin: 8, score: 7000, fur: "#9A5A3A", belly: "#F2D0A8", gear: "#C83A3A" },
  gunner: { id: "gunner", name: "Gunner", r: 0.44, hp: 4.5, coin: 7, score: 6000, fur: "#A86A3A", belly: "#F2D8B0", gear: "#4A5A3A" },
  pilot: { id: "pilot", name: "Pilot", r: 0.38, hp: 2.4, coin: 6, score: 6000, fur: "#C87A4A", belly: "#FFE0C0", gear: "#8A4A2A" },
  chief: { id: "chief", name: "Chief", r: 0.56, hp: 11, coin: 16, score: 12000, fur: "#6A4A2A", belly: "#E0C090", gear: "#FFC83A" },
};

// ---------------------------------------------------------------- boss machines (one per land; the last fort of every stage)
export type BossId = "digger" | "dune" | "totem" | "yeti" | "kraken" | "magma" | "scarecrow" | "croc" | "dragon" | "golem" | "zeppelin" | "general";
export interface BossDef { id: BossId; name: string; hp: number; w: number; h: number; col: string; trim: string; move: "walk" | "hover" | "swim"; attack: "shell" | "rock" | "beam" | "bomb" }
export const BOSSES: Record<BossId, BossDef> = {
  digger: { id: "digger", name: "Mole Digger 3000", hp: 70, w: 3.2, h: 2.4, col: "#D8A83A", trim: "#5A5A6A", move: "walk", attack: "rock" },
  dune: { id: "dune", name: "Dune Crawler", hp: 90, w: 3.6, h: 2.2, col: "#C8683A", trim: "#4A3A2A", move: "walk", attack: "shell" },
  totem: { id: "totem", name: "Tiki Totem Tank", hp: 110, w: 2.6, h: 3.6, col: "#5A8A3A", trim: "#C8A83A", move: "walk", attack: "rock" },
  yeti: { id: "yeti", name: "Yeti Mech", hp: 130, w: 3, h: 3.6, col: "#C8D8EA", trim: "#3A6AC8", move: "walk", attack: "rock" },
  kraken: { id: "kraken", name: "Kraken Sub", hp: 150, w: 4, h: 2.6, col: "#5A3A8A", trim: "#FFC83A", move: "swim", attack: "shell" },
  magma: { id: "magma", name: "Magma Forge", hp: 175, w: 3.4, h: 3.2, col: "#5A3A3A", trim: "#FF6A1A", move: "walk", attack: "bomb" },
  scarecrow: { id: "scarecrow", name: "Scarecrow Stomper", hp: 190, w: 2.8, h: 4, col: "#C8902A", trim: "#6A3A1A", move: "walk", attack: "rock" },
  croc: { id: "croc", name: "Croc Dredger", hp: 210, w: 4.2, h: 2.4, col: "#3A6A3A", trim: "#C8C83A", move: "swim", attack: "shell" },
  dragon: { id: "dragon", name: "Paper Dragon Kite", hp: 230, w: 4, h: 2.6, col: "#E83A4A", trim: "#FFD23A", move: "hover", attack: "beam" },
  golem: { id: "golem", name: "Crystal Golem Rig", hp: 260, w: 3.2, h: 4, col: "#6A4AA8", trim: "#4AC8FF", move: "walk", attack: "beam" },
  zeppelin: { id: "zeppelin", name: "Sky Zeppelin", hp: 280, w: 5, h: 2.6, col: "#8A8A9A", trim: "#E83A3A", move: "hover", attack: "bomb" },
  general: { id: "general", name: "General Snatchwhisker", hp: 340, w: 3.8, h: 4.2, col: "#3A3A4A", trim: "#FFC83A", move: "walk", attack: "shell" },
};

// ---------------------------------------------------------------- the fort missions
export type Mission = "siege" | "topple" | "rescue" | "duel" | "airship" | "vault" | "bridge" | "boss";
export const MISSION: Record<Mission, { title: string; hint: string; col: string }> = {
  siege: { title: "Siege", hint: "Knock out every Snatcher", col: "#FFE27A" },
  topple: { title: "Tower Topple", hint: "Bring the golden crown down to the ground", col: "#FFC83A" },
  rescue: { title: "Egg Rescue", hint: "Break the cages and free the Sky Eggs", col: "#8DF0E4" },
  duel: { title: "Cannon Duel", hint: "Knock out the gunners before they wreck your nest", col: "#FF8A5A" },
  airship: { title: "Airship Raid", hint: "Pop the balloons and bring the airships down", col: "#9AD8FF" },
  vault: { title: "Treasure Vault", hint: "Smash every gold bar or knock it out of the vault (guards pay a bonus)", col: "#FFD23A" },
  bridge: { title: "Bridge Breaker", hint: "Drop the bridge and send the Snatchers into the gorge", col: "#C8A8FF" },
  boss: { title: "Boss Fort", hint: "Wreck the machine: hit its glowing weak spot", col: "#FF5A6A" },
};
