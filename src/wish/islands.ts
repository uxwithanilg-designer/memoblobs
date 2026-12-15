// The twelve Wishwater Isles: each with its own ground and sea colours, plants, houses, weather, sky, music style and
// the Rummage Gang machine that guards it. 100 designed stages per island (1,200 in all), then remix stages that mix
// islands, moods and bosses forever. lightFor() turns an island and a time of day into the sky, sun, fog and exposure.
export type Mood = "dawn" | "day" | "sunset" | "night";
export type Band = "uke" | "koto" | "jungle" | "calypso" | "fiddle" | "musicbox" | "taiko" | "chip" | "neonfunk" | "harp" | "crystal" | "shanty";
export type BossKind = "crab" | "shredder" | "totem" | "sub" | "thresher" | "yeti" | "magma" | "gumball" | "wheel" | "zeppelin" | "golem" | "baron";
export type Weather = "none" | "petals" | "leaves" | "bubbles" | "autumn" | "snow" | "embers" | "sprinkles" | "neon" | "feathers" | "motes" | "smog";
export type HouseStyle = "hut" | "pagoda" | "treehut" | "stilt" | "barn" | "igloo" | "forge" | "candy" | "booth" | "cloud" | "crystal" | "shack";

export interface Island {
  id: string; name: string; blurb: string;
  sand: string; grass: string; grass2: string; rock: string; path: string; cliff: string; peak: string;
  shallow: string; deep: string; foam: string;
  plants: string[]; big: string[]; props: string[]; house: HouseStyle; houseA: string[]; houseB: string[];
  villagers: string[]; weather: Weather; band: Band; bpm: number; root: number; boss: BossKind; bossName: string;
  sky: Record<Mood, [string, string, string]>; nightBias: number; tint: string; lava?: boolean; snow?: boolean; glowPlants?: boolean;
}

export const STAGES_PER_ISLAND = 100;
const SKY = (day: [string, string, string], sunset: [string, string, string], night: [string, string, string], dawn: [string, string, string]) => ({ day, sunset, night, dawn });

export const ISLANDS: Island[] = [
  {
    id: "sunpetal", name: "Sunpetal Shore", blurb: "Palm beaches, a thatched village and a little lighthouse",
    sand: "#F6DFA8", grass: "#7ED35C", grass2: "#55B447", rock: "#B3A595", path: "#E8CF95", cliff: "#C9A97A", peak: "#8FCB6A",
    shallow: "#5FE8DC", deep: "#1B86C2", foam: "#FFFFFF",
    plants: ["palm", "palm", "palmbent", "bush", "flowers", "fern", "rock", "grass"], big: ["palm", "palmbent", "bigtree"], props: ["umbrella", "barrel", "crate", "rowboat", "lamp", "bench"],
    house: "hut", houseA: ["#F2C98A", "#E9B97A", "#F6D9A6"], houseB: ["#E8703A", "#3FA7A0", "#E85A6A", "#F2A93B"],
    villagers: ["#FFB27A", "#7ADFFF", "#FF8AB8", "#B6F27A", "#FFD95A"], weather: "none", band: "uke", bpm: 96, root: 55, boss: "crab", bossName: "Clatterclaw Digger",
    sky: SKY(["#4FB4FF", "#9ED9FF", "#E9F7FF"], ["#3A4F9A", "#FF8A6A", "#FFD08A"], ["#0A1235", "#1C2A5E", "#3A3F78"], ["#5A7ACF", "#FFB0C0", "#FFE6B8"]), nightBias: 0.2, tint: "#FFF4D8",
  },
  {
    id: "blossom", name: "Blossom Bay", blurb: "Pink blossom groves, pagodas and paper lanterns",
    sand: "#F7E3C8", grass: "#A2DB78", grass2: "#86C766", rock: "#B8AAB6", path: "#E9D2B8", cliff: "#C7A79A", peak: "#B4E08A",
    shallow: "#7BE6E0", deep: "#2A8FC4", foam: "#FFF4FA",
    plants: ["blossom", "blossom", "bush", "flowers", "flowers", "lantern", "rock", "grass"], big: ["blossom", "blossom", "bigtree"], props: ["lantern", "bench", "barrel", "lamp", "crate", "torii"],
    house: "pagoda", houseA: ["#FFF2E6", "#F7E0D0", "#FBEBDC"], houseB: ["#D9485A", "#3A3A5A", "#E86A8A", "#2A7A6A"],
    villagers: ["#FFC2D6", "#C2E6FF", "#FFE6A8", "#D6C2FF", "#B8F2D2"], weather: "petals", band: "koto", bpm: 88, root: 57, boss: "shredder", bossName: "Petal Shredder",
    sky: SKY(["#78BFFF", "#C2E2FF", "#FFF0F6"], ["#5A4A9A", "#FF8AA8", "#FFD2A8"], ["#120E33", "#2A1F55", "#4A3A78"], ["#8A8AD8", "#FFC2D6", "#FFF0D8"]), nightBias: 0.2, tint: "#FFE8F0",
  },
  {
    id: "mango", name: "Mango Jungle", blurb: "Giant jungle trees, bamboo, waterfalls and old stone ruins",
    sand: "#EED79A", grass: "#4FB84A", grass2: "#2F9A3E", rock: "#8F9A86", path: "#C9B27A", cliff: "#8A7A5A", peak: "#3E9E44",
    shallow: "#4FD8C0", deep: "#137A9A", foam: "#F2FFF6",
    plants: ["jungletree", "bamboo", "fern", "fern", "bush", "flowers", "rock", "mushroom"], big: ["jungletree", "jungletree", "bamboo"], props: ["ruin", "torch", "crate", "barrel", "totem", "canoe"],
    house: "treehut", houseA: ["#C99A5A", "#B98A4A", "#D6AA6A"], houseB: ["#5A8A3A", "#E8A23A", "#C2502A", "#3A7A5A"],
    villagers: ["#FFB04A", "#7AE07A", "#FF7A6A", "#7AC8FF", "#F2E05A"], weather: "leaves", band: "jungle", bpm: 104, root: 52, boss: "totem", bossName: "Bongo Totem",
    sky: SKY(["#4AB0F0", "#A8E0F0", "#E8FFF0"], ["#3A5A7A", "#FF9A5A", "#FFD88A"], ["#06161E", "#12303A", "#26484A"], ["#5A8AAA", "#FFC09A", "#FFF0C0"]), nightBias: 0.25, tint: "#F0FFE0",
  },
  {
    id: "coral", name: "Coral Lagoon", blurb: "Stilt huts over a glowing reef and a turquoise lagoon",
    sand: "#FBEBC6", grass: "#8ADB6A", grass2: "#62C25A", rock: "#C8B8A6", path: "#F2DDB0", cliff: "#D8BC92", peak: "#9ADB7A",
    shallow: "#3FF2E0", deep: "#0E8AD0", foam: "#FFFFFF",
    plants: ["palm", "palmbent", "coral", "coral", "shellpile", "bush", "flowers", "rock"], big: ["palm", "palmbent", "palm"], props: ["umbrella", "rowboat", "canoe", "barrel", "buoy", "lamp"],
    house: "stilt", houseA: ["#E8C890", "#F2D8A8", "#DDB880"], houseB: ["#2AB8C8", "#FF7A5A", "#FFC23A", "#8A6AE0"],
    villagers: ["#7AF2E0", "#FF9AB0", "#FFE07A", "#A8B8FF", "#B8FF9A"], weather: "bubbles", band: "calypso", bpm: 108, root: 53, boss: "sub", bossName: "Sub-Rummage",
    sky: SKY(["#3AB8FF", "#90E0FF", "#E0FFFF"], ["#3A4A8A", "#FF7A8A", "#FFC890"], ["#04142E", "#0A2A55", "#1A4A7A"], ["#4A8ADA", "#FFA8B8", "#FFF0C8"]), nightBias: 0.25, tint: "#E8FFFF", glowPlants: true,
  },
  {
    id: "harvest", name: "Harvest Hollow", blurb: "Golden fields, pumpkin patches, barns and windmills",
    sand: "#EFD8A0", grass: "#B8C85A", grass2: "#94AC44", rock: "#A8968A", path: "#D6B87A", cliff: "#B08A5A", peak: "#C8B85A",
    shallow: "#6ADAD0", deep: "#2A7AAA", foam: "#FFF8EC",
    plants: ["autumntree", "autumntree", "pumpkin", "wheat", "wheat", "bush", "sunflower", "rock"], big: ["autumntree", "autumntree", "bigtree"], props: ["haybale", "windmill", "barrel", "crate", "scarecrow", "fence"],
    house: "barn", houseA: ["#C8483A", "#F2E2C2", "#B8503A"], houseB: ["#F2F0E8", "#5A3A2A", "#E8C25A", "#3A5A3A"],
    villagers: ["#FFB05A", "#F2D27A", "#C8E07A", "#FF8A7A", "#A8D8FF"], weather: "autumn", band: "fiddle", bpm: 112, root: 55, boss: "thresher", bossName: "Scarecrow Thresher",
    sky: SKY(["#5AB0F0", "#B0D8F0", "#FFF4D8"], ["#4A3A7A", "#FF7A3A", "#FFC86A"], ["#100E28", "#28204A", "#4A3A5A"], ["#7A8ACA", "#FFB88A", "#FFEAB8"]), nightBias: 0.2, tint: "#FFEFD0",
  },
  {
    id: "frost", name: "Frostfloe Isle", blurb: "Snowy pines, ice cliffs, igloos and a frozen harbour",
    sand: "#E8EEF4", grass: "#F4F8FF", grass2: "#DCE6F2", rock: "#9AA8BA", path: "#C8D4E2", cliff: "#B8C8DA", peak: "#FFFFFF",
    shallow: "#7ADCF0", deep: "#2A6AA8", foam: "#FFFFFF",
    plants: ["snowpine", "snowpine", "snowpine", "iceblock", "snowrock", "bush", "rock", "crystal"], big: ["snowpine", "snowpine", "iceblock"], props: ["sled", "lamp", "barrel", "snowman", "crate", "iceblock"],
    house: "igloo", houseA: ["#F4F8FF", "#E8F0FA", "#FFFFFF"], houseB: ["#7AC8FF", "#5A7AC8", "#FF7A8A", "#8AE0D8"],
    villagers: ["#9AD8FF", "#FFB8C8", "#C8F2FF", "#FFE0A8", "#D2C2FF"], weather: "snow", band: "musicbox", bpm: 92, root: 57, boss: "yeti", bossName: "Plow Yeti",
    sky: SKY(["#7AC0F0", "#C8E4F8", "#F4FAFF"], ["#4A5A9A", "#FF9AAA", "#FFD8C8"], ["#060E28", "#142450", "#2A4A7A"], ["#7A9AD8", "#FFC8D8", "#F8F0E8"]), nightBias: 0.3, tint: "#E8F4FF", snow: true,
  },
  {
    id: "ember", name: "Ember Peak", blurb: "A grumbling volcano, lava streams and black-glass rocks",
    sand: "#4A3E3E", grass: "#5A4A44", grass2: "#3E3434", rock: "#2E2830", path: "#6A5048", cliff: "#3A2E2E", peak: "#2A2226",
    shallow: "#3AC8C0", deep: "#105A7A", foam: "#FFE8D8",
    plants: ["lavarock", "lavarock", "deadtree", "obsidian", "obsidian", "ashbush", "rock", "crystalred"], big: ["deadtree", "obsidian", "lavarock"], props: ["brazier", "minecart", "barrel", "crate", "torch", "anvil"],
    house: "forge", houseA: ["#5A4A4A", "#6A5A52", "#4A3E3E"], houseB: ["#FF6A2A", "#FFB03A", "#E83A3A", "#8A3A2A"],
    villagers: ["#FF8A5A", "#FFC85A", "#FF6A8A", "#C8A8FF", "#7AE0C8"], weather: "embers", band: "taiko", bpm: 118, root: 50, boss: "magma", bossName: "Magma Wagon",
    sky: SKY(["#E87A4A", "#F2B07A", "#FFE0B8"], ["#5A1A3A", "#E8502A", "#FFA05A"], ["#14060A", "#3A0E14", "#6A1A1A"], ["#7A3A5A", "#FF8A5A", "#FFD0A0"]), nightBias: 0.45, tint: "#FFD8C0", lava: true, glowPlants: true,
  },
  {
    id: "candy", name: "Candy Cay", blurb: "Pink sugar sand, lollipop trees and gumdrop houses",
    sand: "#FFD6E6", grass: "#B8F2C2", grass2: "#8EE0B0", rock: "#F2A8D0", path: "#FFE8B8", cliff: "#E890C0", peak: "#C8F8D0",
    shallow: "#9AF2F2", deep: "#5A9AF0", foam: "#FFF2FA",
    plants: ["lollipop", "lollipop", "candycane", "gumdrop", "cottontree", "flowers", "gumdrop", "grass"], big: ["cottontree", "lollipop", "candycane"], props: ["cupcake", "donut", "barrel", "lamp", "bench", "candycane"],
    house: "candy", houseA: ["#FFE2C2", "#F2C29A", "#FFF0E0"], houseB: ["#FF6AB0", "#6AD8FF", "#FFD23A", "#A87AFF"],
    villagers: ["#FF9AD0", "#9AE8FF", "#FFE68A", "#C8A8FF", "#A8FFC8"], weather: "sprinkles", band: "chip", bpm: 124, root: 60, boss: "gumball", bossName: "Gumball Crusher",
    sky: SKY(["#8AC8FF", "#D8E8FF", "#FFE8F6"], ["#7A5AC8", "#FF8AC8", "#FFD2A8"], ["#1A0E3A", "#3A1F66", "#6A3A8A"], ["#A88AE8", "#FFC2E0", "#FFF2D8"]), nightBias: 0.2, tint: "#FFE8F8",
  },
  {
    id: "neon", name: "Neon Pier", blurb: "A boardwalk funfair that never sleeps, all lights and arcades",
    sand: "#D8C8A8", grass: "#5AA87A", grass2: "#3E8A62", rock: "#6A6A88", path: "#A88A6A", cliff: "#5A5A72", peak: "#4A8A6A",
    shallow: "#3AD8E8", deep: "#1A3A8A", foam: "#E8F8FF",
    plants: ["palm", "neonpalm", "bush", "lamp", "rock", "flowers", "neonpalm", "grass"], big: ["neonpalm", "palm", "neonpalm"], props: ["neonsign", "ferris", "lamp", "bench", "barrel", "balloons"],
    house: "booth", houseA: ["#2A2A4A", "#3A2A5A", "#2A3A5A"], houseB: ["#FF3AC8", "#3AF2FF", "#FFE03A", "#7AFF5A"],
    villagers: ["#FF7AE0", "#7AF2FF", "#FFF07A", "#B07AFF", "#7AFFB0"], weather: "neon", band: "neonfunk", bpm: 116, root: 52, boss: "wheel", bossName: "Wheel of Woe",
    sky: SKY(["#4A70D0", "#9AA8F0", "#F0D8FF"], ["#3A1A6A", "#E84AA8", "#FFB07A"], ["#06041A", "#14103A", "#2A1A5A"], ["#4A4AA8", "#E88AC8", "#FFD8C8"]), nightBias: 0.8, tint: "#F0E0FF", glowPlants: true,
  },
  {
    id: "cloud", name: "Cloud Atoll", blurb: "Floating islets, cloud puffs, rainbows and sky gardens",
    sand: "#FFF4E0", grass: "#C2F2B0", grass2: "#A0E098", rock: "#D8D0F0", path: "#FFF0D0", cliff: "#E0D8F8", peak: "#E8FFE0",
    shallow: "#B0E8FF", deep: "#7AA8F0", foam: "#FFFFFF",
    plants: ["cloudpuff", "cloudpuff", "blossom", "flowers", "sunflower", "bush", "rainbow", "grass"], big: ["cloudpuff", "blossom", "bigtree"], props: ["balloons", "windvane", "lamp", "bench", "kite", "crate"],
    house: "cloud", houseA: ["#FFFFFF", "#F4F0FF", "#FFF8F0"], houseB: ["#8AB8FF", "#FFB0D0", "#FFE07A", "#B0F0C8"],
    villagers: ["#C8E0FF", "#FFD0E8", "#FFF0B0", "#D8C8FF", "#C8FFE0"], weather: "feathers", band: "harp", bpm: 90, root: 58, boss: "zeppelin", bossName: "Zeppelin Rummage",
    sky: SKY(["#8ACBFF", "#CFE8FF", "#FFF6FF"], ["#6A6AC8", "#FFA0C0", "#FFE0B8"], ["#0E1238", "#22285E", "#40428A"], ["#9AA0E8", "#FFC8E0", "#FFF4E0"]), nightBias: 0.15, tint: "#F4F4FF",
  },
  {
    id: "crystal", name: "Crystal Grotto", blurb: "Glowing crystal caves, violet moss and starlit pools",
    sand: "#C8B8E0", grass: "#7A6AC8", grass2: "#5E4EAA", rock: "#4A3E6A", path: "#9A8AC0", cliff: "#3E3460", peak: "#6A5AB8",
    shallow: "#7AE8F8", deep: "#3A3AA8", foam: "#F0E8FF",
    plants: ["crystal", "crystal", "crystalpink", "glowshroom", "glowshroom", "ashbush", "rock", "crystal"], big: ["crystal", "crystalpink", "glowshroom"], props: ["lamp", "crate", "barrel", "geode", "minecart", "brazier"],
    house: "crystal", houseA: ["#5A4A8A", "#6A5A9A", "#4A3E7A"], houseB: ["#7AF2FF", "#FF7AE8", "#B08AFF", "#7AFFC8"],
    villagers: ["#B0A0FF", "#7AE8FF", "#FF9AE8", "#FFE08A", "#9AFFD0"], weather: "motes", band: "crystal", bpm: 86, root: 54, boss: "golem", bossName: "Geode Golem",
    sky: SKY(["#6A60C8", "#A898E8", "#E8D8FF"], ["#3A2A7A", "#C86AC8", "#FFB0C8"], ["#08061E", "#18124A", "#2E2470"], ["#5A5AB0", "#D8A0D8", "#F8E0F0"]), nightBias: 0.6, tint: "#E8E0FF", glowPlants: true,
  },
  {
    id: "keep", name: "Rummage Keep", blurb: "The Gang's junkyard fortress: scrap towers, cranes and smoke",
    sand: "#C8B08A", grass: "#8A9A5A", grass2: "#6A7A44", rock: "#6A625A", path: "#9A8A6A", cliff: "#5A524A", peak: "#7A7A5A",
    shallow: "#5AC8B8", deep: "#1A5A7A", foam: "#F2EEE0",
    plants: ["deadtree", "junkpile", "tirestack", "bush", "rock", "junkpile", "palmbent", "grass"], big: ["junkpile", "deadtree", "crane"], props: ["tirestack", "barrel", "crate", "junkpile", "crane", "lamp"],
    house: "shack", houseA: ["#8A7A6A", "#9A8A72", "#7A6A5A"], houseB: ["#5A6A7A", "#C86A3A", "#7A8A5A", "#B8A040"],
    villagers: ["#FFB27A", "#7ADFFF", "#FF8AB8", "#B6F27A", "#FFD95A"], weather: "smog", band: "shanty", bpm: 110, root: 50, boss: "baron", bossName: "Baron Rummage's Mega Mech",
    sky: SKY(["#6A9AC8", "#B8C8D0", "#E8E0C8"], ["#4A3A5A", "#D86A4A", "#F2B87A"], ["#0A0A18", "#1E1A2E", "#3A2E3A"], ["#5A6A8A", "#E8A08A", "#F2E0C0"]), nightBias: 0.35, tint: "#F0E8D8",
  },
];
export const DESIGNED_STAGES = ISLANDS.length * STAGES_PER_ISLAND;
export const islandOf = (n: number) => ISLANDS[Math.min(ISLANDS.length - 1, Math.floor((Math.min(n, DESIGNED_STAGES) - 1) / STAGES_PER_ISLAND))];

export interface Light {
  sky: [string, string, string]; fog: string; sun: string; sunI: number; hemi: [string, string]; hemiI: number; amb: number; exposure: number; night: number;
  sunEl: number; sunAz: number; rim: string; stars: number; water: number;
}
export function lightFor(isl: Island, mood: Mood): Light {
  const sky = isl.sky[mood];
  switch (mood) {
    case "day": return { sky, fog: sky[2], sun: "#FFF4E0", sunI: 2.5, hemi: [sky[1], isl.grass2], hemiI: 1.05, amb: 0.32, exposure: 1.05, night: 0, sunEl: 0.95, sunAz: 0.6, rim: "#FFF2D8", stars: 0, water: 1 };
    case "sunset": return { sky, fog: sky[2], sun: "#FFB070", sunI: 2.3, hemi: [sky[1], "#5A3A4A"], hemiI: 0.9, amb: 0.28, exposure: 1.08, night: 0.2, sunEl: 0.28, sunAz: 2.2, rim: "#FFB890", stars: 0.15, water: 0.9 };
    case "night": return { sky, fog: sky[1], sun: "#9AB8FF", sunI: 0.95, hemi: ["#4A5A9A", "#1A1A2A"], hemiI: 0.8, amb: 0.3, exposure: 1.18, night: 1, sunEl: 0.8, sunAz: -0.6, rim: "#8AB0FF", stars: 1, water: 0.55 };
    case "dawn": return { sky, fog: sky[2], sun: "#FFD0A8", sunI: 2.0, hemi: [sky[1], "#4A4A6A"], hemiI: 0.95, amb: 0.3, exposure: 1.06, night: 0.1, sunEl: 0.35, sunAz: -2.0, rim: "#FFD8C0", stars: 0.3, water: 0.85 };
  }
}
