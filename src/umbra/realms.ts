// The twelve realms of Umbra Legion. Every stage marches through one of them: its sky, ground, trees and ruins, the
// faction that holds it, the boss at the end and the music band that plays. Stage n is realm (n - 1) % 12 for the
// designed stages; the endless remix stages past 1200 pick any realm and mix factions.

export type UnitKind = "grunt" | "spear" | "brute" | "archer" | "rider" | "mage" | "giant" | "knight";
export type BossKind = "dragon" | "lich" | "golem" | "serpent" | "warlord" | "spider";
export type TreeKind = "pine" | "oak" | "palm" | "dead" | "crystal" | "mushroom" | "blossom" | "cactus";
export type PropKind = "rock" | "ruin" | "tent" | "banner" | "crate" | "statue" | "spike" | "bones" | "torch" | "crystal" | "pillar" | "fence";

export interface Faction { name: string; body: string; trim: string; eye: string; units: readonly UnitKind[] }
export interface Realm {
  id: string; name: string; blurb: string;
  skyTop: string; skyMid: string; skyLow: string; sun: string; sunDir: [number, number, number]; fog: string; fogNear: number; fogFar: number;
  ground: string; ground2: string; path: string; cliff: string; water: string | null; grass: string;
  trees: readonly TreeKind[]; props: readonly PropKind[]; treeDensity: number; hills: number;
  far: string; farKind: "peaks" | "dunes" | "spires" | "volcano" | "castle" | "cliffs";
  weather: "none" | "snow" | "ash" | "petals" | "rain" | "embers" | "motes" | "sand";
  faction: Faction; boss: BossKind; bossName: string; band: string; root: number; ambient: number;
}

export const REALMS: readonly Realm[] = [
  {
    id: "vale", name: "Emberleaf Vale", blurb: "Golden fields, red maples and the goblin war camps.",
    skyTop: "#3a6fd8", skyMid: "#8fc4ff", skyLow: "#ffd9a8", sun: "#fff1d0", sunDir: [0.6, 0.75, 0.3], fog: "#cfe3ff", fogNear: 60, fogFar: 230,
    ground: "#7fb24a", ground2: "#a7c95a", path: "#c9a26a", cliff: "#8a7a62", water: "#3aa0d8", grass: "#9ccf55",
    trees: ["oak", "oak", "pine"], props: ["rock", "tent", "banner", "crate", "fence", "torch"], treeDensity: 1, hills: 1,
    far: "#7a98c8", farKind: "peaks", weather: "motes",
    faction: { name: "Mudfang Goblins", body: "#6aa03a", trim: "#8a5a2a", eye: "#ffe14a", units: ["grunt", "spear", "archer", "brute"] },
    boss: "warlord", bossName: "Gorrak the Mud King", band: "march", root: 50, ambient: 1,
  },
  {
    id: "frost", name: "Frostspire Reach", blurb: "Snow, ice cliffs and the skeleton legions of the north.",
    skyTop: "#2a4a8a", skyMid: "#9ab8e8", skyLow: "#e8f2ff", sun: "#eaf4ff", sunDir: [-0.4, 0.6, 0.5], fog: "#dce8f8", fogNear: 40, fogFar: 200,
    ground: "#e8f0fa", ground2: "#c8d8ec", path: "#a8b8cc", cliff: "#7a90b0", water: "#6ac8f0", grass: "#d8e6f6",
    trees: ["pine", "pine", "dead"], props: ["rock", "ruin", "bones", "pillar", "spike"], treeDensity: 0.8, hills: 1.3,
    far: "#8aa0c8", farKind: "peaks", weather: "snow",
    faction: { name: "Rimebone Legion", body: "#e8e4d8", trim: "#4a7ac8", eye: "#7ae8ff", units: ["grunt", "spear", "archer", "knight"] },
    boss: "lich", bossName: "Vharos the Frost Lich", band: "frost", root: 45, ambient: 1.05,
  },
  {
    id: "dunes", name: "Sunscar Dunes", blurb: "Red dunes, buried temples and the scorpion riders.",
    skyTop: "#e87a3a", skyMid: "#ffc27a", skyLow: "#fff0c8", sun: "#fff4d8", sunDir: [0.3, 0.55, -0.6], fog: "#ffd8a0", fogNear: 50, fogFar: 220,
    ground: "#e0a85a", ground2: "#f0c27a", path: "#c8884a", cliff: "#b8683a", water: null, grass: "#d8a858",
    trees: ["palm", "cactus", "dead"], props: ["ruin", "pillar", "statue", "bones", "rock", "banner"], treeDensity: 0.5, hills: 0.8,
    far: "#c87a4a", farKind: "dunes", weather: "sand",
    faction: { name: "Scorchtail Raiders", body: "#c8683a", trim: "#f0d27a", eye: "#ff7a3a", units: ["grunt", "rider", "archer", "mage"] },
    boss: "spider", bossName: "Sekkra the Sand Widow", band: "desert", root: 49, ambient: 1,
  },
  {
    id: "marsh", name: "Moonmire Marsh", blurb: "Glowing fungus, black water and the bog witches.",
    skyTop: "#1a1a4a", skyMid: "#4a4a8a", skyLow: "#8a7ab8", sun: "#c8d8ff", sunDir: [0.5, 0.5, 0.5], fog: "#4a5a7a", fogNear: 25, fogFar: 150,
    ground: "#3a5a3a", ground2: "#4a6a42", path: "#5a5040", cliff: "#3a4a3a", water: "#2a4a5a", grass: "#4a7a4a",
    trees: ["mushroom", "dead", "oak"], props: ["rock", "bones", "torch", "crystal", "ruin"], treeDensity: 1.1, hills: 0.6,
    far: "#3a3a6a", farKind: "cliffs", weather: "motes",
    faction: { name: "Bogwitch Coven", body: "#5a8a5a", trim: "#8a4ac8", eye: "#c8ff4a", units: ["grunt", "mage", "brute", "archer"] },
    boss: "serpent", bossName: "Mirewyrm the Drowned", band: "marsh", root: 43, ambient: 0.85,
  },
  {
    id: "bloom", name: "Petalfall Heights", blurb: "Cherry blossoms, shrines and the masked blade order.",
    skyTop: "#7a8ae8", skyMid: "#f0b8e0", skyLow: "#fff0f4", sun: "#fff0f4", sunDir: [-0.5, 0.7, -0.3], fog: "#f8d8ea", fogNear: 55, fogFar: 230,
    ground: "#8ac86a", ground2: "#b8de7a", path: "#e8d0b0", cliff: "#a88a7a", water: "#7ad0e8", grass: "#a8d878",
    trees: ["blossom", "blossom", "pine"], props: ["statue", "pillar", "banner", "torch", "rock", "fence"], treeDensity: 1, hills: 1.2,
    far: "#c8a0d8", farKind: "spires", weather: "petals",
    faction: { name: "Crimson Mask Order", body: "#c83a4a", trim: "#2a2a3a", eye: "#ffffff", units: ["spear", "knight", "archer", "rider"] },
    boss: "warlord", bossName: "Shogun Akaren", band: "bloom", root: 52, ambient: 1,
  },
  {
    id: "forge", name: "Cinderforge Depths", blurb: "Lava rivers, iron towers and the golem foundries.",
    skyTop: "#1a0a0a", skyMid: "#5a1a0a", skyLow: "#c8481a", sun: "#ffb87a", sunDir: [0.2, 0.6, 0.7], fog: "#5a2a1a", fogNear: 30, fogFar: 170,
    ground: "#3a2a26", ground2: "#4a322a", path: "#5a3a2a", cliff: "#2a1a18", water: "#ff6a1a", grass: "#4a2a22",
    trees: ["dead", "crystal"], props: ["spike", "pillar", "rock", "torch", "bones", "crate"], treeDensity: 0.5, hills: 1.1,
    far: "#4a1a10", farKind: "volcano", weather: "embers",
    faction: { name: "Slagborn Foundry", body: "#5a5a62", trim: "#ff7a2a", eye: "#ffd23a", units: ["brute", "giant", "grunt", "mage"] },
    boss: "golem", bossName: "Magmaw the Forge Titan", band: "forge", root: 40, ambient: 0.9,
  },
  {
    id: "coast", name: "Stormbreak Coast", blurb: "Sea cliffs, lighthouses and the drowned pirates.",
    skyTop: "#3a5a8a", skyMid: "#8aaac8", skyLow: "#d8e4ee", sun: "#f0f4ff", sunDir: [0.7, 0.5, -0.2], fog: "#b8c8d8", fogNear: 40, fogFar: 200,
    ground: "#6a9a5a", ground2: "#8ab06a", path: "#d8c8a0", cliff: "#7a7a72", water: "#2a7ab8", grass: "#7aaa5a",
    trees: ["pine", "palm", "oak"], props: ["crate", "rock", "banner", "ruin", "torch", "fence"], treeDensity: 0.7, hills: 1,
    far: "#6a82a0", farKind: "cliffs", weather: "rain",
    faction: { name: "Brinegrave Crew", body: "#4a8a8a", trim: "#c8a24a", eye: "#4affd8", units: ["grunt", "spear", "archer", "brute"] },
    boss: "serpent", bossName: "Krakenmaw", band: "storm", root: 47, ambient: 0.95,
  },
  {
    id: "crystal", name: "Prism Hollows", blurb: "Giant crystals, glowing caves and the gem golems.",
    skyTop: "#1a2a5a", skyMid: "#3a6aa8", skyLow: "#8ad8e8", sun: "#d8f8ff", sunDir: [-0.3, 0.7, 0.4], fog: "#5a8ab8", fogNear: 35, fogFar: 180,
    ground: "#4a5a8a", ground2: "#5a6a9a", path: "#8a9ab8", cliff: "#3a4a7a", water: "#4ae8ff", grass: "#5a7aa8",
    trees: ["crystal", "crystal", "mushroom"], props: ["crystal", "rock", "pillar", "ruin", "statue"], treeDensity: 0.9, hills: 1.2,
    far: "#3a5a9a", farKind: "spires", weather: "motes",
    faction: { name: "Shardkin", body: "#7ab8e8", trim: "#e84aff", eye: "#ffffff", units: ["grunt", "brute", "mage", "giant"] },
    boss: "golem", bossName: "Quartzheart", band: "crystal", root: 48, ambient: 1,
  },
  {
    id: "jungle", name: "Thornwild Jungle", blurb: "Vines, stepped pyramids and the beast tribes.",
    skyTop: "#2a8aa8", skyMid: "#8ad8c8", skyLow: "#e8f8d0", sun: "#fff8d0", sunDir: [0.4, 0.8, 0.2], fog: "#a8d8a8", fogNear: 35, fogFar: 180,
    ground: "#3a8a3a", ground2: "#5aa84a", path: "#a88a5a", cliff: "#6a7a4a", water: "#3ab8a8", grass: "#4aa84a",
    trees: ["palm", "oak", "mushroom"], props: ["ruin", "statue", "pillar", "torch", "bones", "rock"], treeDensity: 1.3, hills: 1,
    far: "#4a8a6a", farKind: "spires", weather: "motes",
    faction: { name: "Fangclaw Tribe", body: "#a87a3a", trim: "#3ab84a", eye: "#ffe14a", units: ["grunt", "rider", "brute", "spear"] },
    boss: "dragon", bossName: "Verdanth the Jade Drake", band: "jungle", root: 46, ambient: 1,
  },
  {
    id: "storm", name: "Skyreach Isles", blurb: "Floating islands, wind bridges and the storm knights.",
    skyTop: "#3a5ae8", skyMid: "#8ab8ff", skyLow: "#e8f4ff", sun: "#ffffff", sunDir: [0.5, 0.8, 0.4], fog: "#c8dcff", fogNear: 70, fogFar: 260,
    ground: "#7ac86a", ground2: "#9ad87a", path: "#e8e0c8", cliff: "#a8a090", water: null, grass: "#8ad86a",
    trees: ["pine", "blossom", "oak"], props: ["pillar", "ruin", "banner", "statue", "rock", "crystal"], treeDensity: 0.7, hills: 0.9,
    far: "#a8c0e8", farKind: "spires", weather: "none",
    faction: { name: "Tempest Guard", body: "#e8e8f0", trim: "#3a8aff", eye: "#7ad8ff", units: ["knight", "spear", "archer", "mage"] },
    boss: "dragon", bossName: "Zephyrax the Storm Drake", band: "sky", root: 53, ambient: 1.05,
  },
  {
    id: "bone", name: "Gravewind Barrens", blurb: "Bone fields, dead forests and the undead horde.",
    skyTop: "#2a1a3a", skyMid: "#6a4a6a", skyLow: "#b8987a", sun: "#ffd8b0", sunDir: [-0.6, 0.4, 0.4], fog: "#7a6a6a", fogNear: 30, fogFar: 170,
    ground: "#7a6a52", ground2: "#8a7a5a", path: "#5a4a3a", cliff: "#4a3a32", water: null, grass: "#8a7a5a",
    trees: ["dead", "dead", "pine"], props: ["bones", "spike", "ruin", "statue", "torch", "fence"], treeDensity: 0.8, hills: 1,
    far: "#4a3a4a", farKind: "castle", weather: "ash",
    faction: { name: "Hollow Horde", body: "#b8b098", trim: "#6a3a8a", eye: "#ff3a5a", units: ["grunt", "spear", "brute", "knight"] },
    boss: "spider", bossName: "Mother of Marrow", band: "grave", root: 42, ambient: 0.85,
  },
  {
    id: "citadel", name: "Eclipse Citadel", blurb: "The sun king's black fortress. The last war.",
    skyTop: "#0a0a2a", skyMid: "#3a1a5a", skyLow: "#e86a3a", sun: "#ffb84a", sunDir: [0.0, 0.35, -0.9], fog: "#3a2a4a", fogNear: 35, fogFar: 190,
    ground: "#4a4a5a", ground2: "#5a5a6a", path: "#7a6a5a", cliff: "#2a2a3a", water: "#8a4aff", grass: "#4a4a5a",
    trees: ["dead", "crystal"], props: ["pillar", "statue", "banner", "torch", "spike", "ruin"], treeDensity: 0.4, hills: 1.2,
    far: "#2a1a3a", farKind: "castle", weather: "embers",
    faction: { name: "Sunfall Paladins", body: "#e8d8a8", trim: "#e8a83a", eye: "#fff0a8", units: ["knight", "giant", "mage", "rider"] },
    boss: "warlord", bossName: "Solmar the Eclipse King", band: "citadel", root: 44, ambient: 0.95,
  },
];

export const realmAt = (i: number) => REALMS[((i % REALMS.length) + REALMS.length) % REALMS.length];

/** each unit type: health, speed, damage, reach, size, how it attacks, coins it drops */
export interface UnitInfo { name: string; hp: number; speed: number; dmg: number; reach: number; r: number; scale: number; ranged: boolean; rate: number; coins: number }
export const UNIT: Record<UnitKind, UnitInfo> = {
  grunt: { name: "Grunt", hp: 40, speed: 3.3, dmg: 6, reach: 1.3, r: 0.45, scale: 0.9, ranged: false, rate: 1.0, coins: 2 },
  spear: { name: "Spearman", hp: 55, speed: 3.0, dmg: 8, reach: 2.0, r: 0.45, scale: 1.0, ranged: false, rate: 1.2, coins: 3 },
  brute: { name: "Brute", hp: 140, speed: 2.5, dmg: 16, reach: 1.7, r: 0.75, scale: 1.35, ranged: false, rate: 1.6, coins: 6 },
  archer: { name: "Archer", hp: 35, speed: 3.0, dmg: 7, reach: 13, r: 0.45, scale: 0.95, ranged: true, rate: 1.8, coins: 3 },
  rider: { name: "Wolf Rider", hp: 80, speed: 5.4, dmg: 10, reach: 1.6, r: 0.8, scale: 1.1, ranged: false, rate: 1.1, coins: 5 },
  mage: { name: "Hexer", hp: 45, speed: 2.7, dmg: 12, reach: 11, r: 0.45, scale: 1.0, ranged: true, rate: 2.4, coins: 5 },
  giant: { name: "Giant", hp: 420, speed: 2.0, dmg: 30, reach: 2.6, r: 1.3, scale: 2.1, ranged: false, rate: 2.4, coins: 16 },
  knight: { name: "Knight", hp: 110, speed: 3.1, dmg: 13, reach: 1.7, r: 0.55, scale: 1.1, ranged: false, rate: 1.3, coins: 6 },
};

export const BOSS: Record<BossKind, { hp: number; scale: number; speed: number; dmg: number }> = {
  dragon: { hp: 5200, scale: 3.2, speed: 4.2, dmg: 32 },
  lich: { hp: 4200, scale: 2.4, speed: 2.6, dmg: 26 },
  golem: { hp: 6000, scale: 3.0, speed: 2.2, dmg: 38 },
  serpent: { hp: 4800, scale: 3.0, speed: 3.4, dmg: 30 },
  warlord: { hp: 4500, scale: 2.4, speed: 3.2, dmg: 30 },
  spider: { hp: 4600, scale: 2.6, speed: 4.0, dmg: 26 },
};
