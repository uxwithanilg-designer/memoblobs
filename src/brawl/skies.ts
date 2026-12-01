// Skybrawl Aces' twelve skies: each is a country to fight over (its ground, sea, props and weather), a palette for the
// low-poly world, the light at five times of day, a band for the music and the bosses that live there. 100 stages are
// set in each sky (1200 in all); after that the remix stages mix any sky with any time and any boss.

export type SkyId = "meadow" | "lagoon" | "canyon" | "fjord" | "maple" | "blossom" | "dunes" | "volcano" | "glacier" | "thunder" | "lantern" | "cloud";
export type TimeOfDay = "morning" | "noon" | "golden" | "dusk" | "night";
export type Terrain = "isles" | "atoll" | "mesa" | "fjord" | "hills" | "terraces" | "dunes" | "volcano" | "glacier" | "stormsea" | "city" | "floating";
export type PropKind = "pine" | "oak" | "palm" | "cactus" | "maple" | "blossom" | "birch" | "house" | "barn" | "windmill" | "hut" | "lighthouse" | "tower" | "pagoda" | "dome" | "rock" | "iceberg" | "rig" | "lamp" | "ruin" | "tent";
export type Weather = "clear" | "petals" | "leaves" | "snow" | "rain" | "ash" | "sand" | "fireflies" | "sparkles";
export type Style = "jig" | "surf" | "western" | "nordic" | "anthem" | "koto" | "desert" | "rock" | "crystal" | "storm" | "synth" | "waltz";
export type BossKind = "whale" | "albatross" | "fortress" | "carrier" | "dreadnought";

export interface Look { top: string; mid: string; low: string; sun: string; fog: string; light: number; amb: number }
export interface Sky {
  id: SkyId; name: string; blurb: string;
  terrain: Terrain; height: number; sea: number; rough: number;
  /** ground colours: sand, low grass, high grass, forest, rock, snow */
  ground: [string, string, string, string, string, string];
  /** field / patch colours laid over the flat low ground */
  fields: string[];
  shallow: string; deep: string;
  props: PropKind[]; weather: Weather; cloud: string;
  noon: Look;
  band: { style: Style; bpm: number; root: number };
  bosses: BossKind[];
  /** places in this sky, for the round titles */
  places: string[];
}

const L = (top: string, mid: string, low: string, sun: string, fog: string, light = 2.6, amb = 1.1): Look => ({ top, mid, low, sun, fog, light, amb });

export const SKIES: Sky[] = [
  {
    id: "meadow", name: "Meadow Isles", blurb: "Patchwork farms, windmills and green islands", terrain: "isles", height: 260, sea: 0.34, rough: 0.5,
    ground: ["#E8D7A0", "#7CC45A", "#5AA848", "#2F7A3C", "#8A8478", "#F4F6F8"], fields: ["#9BD05E", "#C8D865", "#E6C860", "#7DBE4E", "#B0CF5A", "#D8A850"],
    shallow: "#5FD6D0", deep: "#1E6FA8", props: ["oak", "pine", "house", "barn", "windmill", "lighthouse"], weather: "clear", cloud: "#FFFFFF",
    noon: L("#3E8EE0", "#8CC8F4", "#DCEFFA", "#FFF4D8", "#BFE0F4"), band: { style: "jig", bpm: 128, root: 62 }, bosses: ["whale", "albatross"],
    places: ["Windmill Bay", "Clover Point", "Haystack Hills", "Butter Cove", "Puddle Isle", "Sheepfold Reach", "Kettle Ridge", "Barley Sound"],
  },
  {
    id: "lagoon", name: "Coral Lagoon", blurb: "Turquoise shallows, sandbars and palm atolls", terrain: "atoll", height: 120, sea: 0.5, rough: 0.45,
    ground: ["#F4E2AE", "#9AD66A", "#62B64E", "#2E8A4A", "#B8A890", "#FFFFFF"], fields: ["#F4E2AE", "#EED79A", "#8ED062"],
    shallow: "#4FEADB", deep: "#1488C0", props: ["palm", "palm", "hut", "lighthouse", "rock"], weather: "clear", cloud: "#FFFFFF",
    noon: L("#2A9AE8", "#7AD4F8", "#E4F8FC", "#FFF8E0", "#C4ECF8", 2.8, 1.15), band: { style: "surf", bpm: 150, root: 64 }, bosses: ["carrier", "dreadnought"],
    places: ["Coconut Key", "Mango Shoals", "Pearl Atoll", "Starfish Reef", "Turtle Cay", "Hammock Isle", "Conch Pass", "Sunburn Spit"],
  },
  {
    id: "canyon", name: "Red Canyon", blurb: "Mesas, gorges and dusty frontier towns", terrain: "mesa", height: 420, sea: 0.05, rough: 0.55,
    ground: ["#E8B878", "#D8935A", "#C2703E", "#8A9A4A", "#9A4A30", "#F0D8B0"], fields: ["#E2A866", "#D4884E", "#C9A060"],
    shallow: "#4AB0C0", deep: "#2A6A88", props: ["cactus", "cactus", "rock", "tent", "tower"], weather: "sand", cloud: "#FFF6EC",
    noon: L("#3A86D8", "#9CC8EC", "#F4E0C8", "#FFE8C0", "#EAD4BC", 2.9, 1.05), band: { style: "western", bpm: 112, root: 57 }, bosses: ["fortress", "albatross"],
    places: ["Rattlesnake Gulch", "Buzzard Mesa", "Dustpan Flats", "Copper Gorge", "Horseshoe Bend", "Tumbleweed Pass", "Red Fang Butte", "Saddle Rock"],
  },
  {
    id: "fjord", name: "Pine Fjords", blurb: "Deep blue fjords, pine forests and snowy peaks", terrain: "fjord", height: 520, sea: 0.3, rough: 0.52,
    ground: ["#C8C0A8", "#6E9A5A", "#4A7A48", "#2A5A3A", "#7A8088", "#F6F8FC"], fields: ["#7FA862", "#6C9A56", "#A0B070"],
    shallow: "#3A9AB0", deep: "#12456E", props: ["pine", "pine", "birch", "house", "lighthouse", "rock"], weather: "clear", cloud: "#F8FAFF",
    noon: L("#3A78C8", "#8AB4E0", "#DCE8F4", "#FFF4E4", "#C8D8E8", 2.4, 1.1), band: { style: "nordic", bpm: 104, root: 55 }, bosses: ["dreadnought", "whale"],
    places: ["Wolfhorn Fjord", "Elk Water", "Saga Point", "Frostbeard Sound", "Raven Ness", "Lingon Bay", "Troll Steps", "Silverfoss"],
  },
  {
    id: "maple", name: "Maple Highlands", blurb: "Autumn forests, lakes and hilltop castles", terrain: "hills", height: 340, sea: 0.22, rough: 0.5,
    ground: ["#D8C898", "#C8A048", "#D07A30", "#B04A28", "#8A7A6A", "#F4EEE8"], fields: ["#E0A040", "#D88838", "#C8B050", "#B86A30", "#E8C060"],
    shallow: "#5AB8C8", deep: "#2A6898", props: ["maple", "maple", "birch", "house", "ruin", "windmill"], weather: "leaves", cloud: "#FFF8F0",
    noon: L("#4A8AD8", "#9AC4EC", "#F4E8D8", "#FFE4B8", "#E4D8C8", 2.6, 1.1), band: { style: "anthem", bpm: 118, root: 60 }, bosses: ["fortress", "whale"],
    places: ["Amber Loch", "Acorn Crag", "Ember Wood", "Thistle Keep", "Rustvale", "Cider Hill", "Lantern Glen", "Bramble Moor"],
  },
  {
    id: "blossom", name: "Blossom Valley", blurb: "Pink trees, terraced hills and tiered towers", terrain: "terraces", height: 360, sea: 0.25, rough: 0.48,
    ground: ["#E8D8B8", "#8ACB6A", "#6AB060", "#E890B0", "#8A8090", "#FAF4F8"], fields: ["#9AD872", "#B8E07A", "#7CC868", "#A8D070"],
    shallow: "#6AD0D8", deep: "#2A70A8", props: ["blossom", "blossom", "pine", "pagoda", "house", "rock"], weather: "petals", cloud: "#FFF4F8",
    noon: L("#5A8EE0", "#A8C8F4", "#FCE8F0", "#FFF0E8", "#F0DCE8", 2.6, 1.15), band: { style: "koto", bpm: 116, root: 62 }, bosses: ["carrier", "whale"],
    places: ["Petal Falls", "Crane Terrace", "Jade Steps", "Moonbridge", "Lotus Bay", "Plum Ridge", "Silk Hollow", "Bell Peak"],
  },
  {
    id: "dunes", name: "Dune Sea", blurb: "Golden dunes, oases and sandstone towers", terrain: "dunes", height: 200, sea: 0.08, rough: 0.4,
    ground: ["#F2D498", "#E8C07A", "#DDAA62", "#6AA050", "#C08850", "#F8E8C8"], fields: ["#EED090", "#E4BC78", "#F0C888"],
    shallow: "#4AD0C8", deep: "#2A88A8", props: ["palm", "dome", "tower", "tent", "rock"], weather: "sand", cloud: "#FFF8EC",
    noon: L("#4A90D8", "#A8D0F0", "#FCEAD0", "#FFEED0", "#F4E0C4", 3.0, 1.05), band: { style: "desert", bpm: 120, root: 57 }, bosses: ["fortress", "albatross"],
    places: ["Mirage Wells", "Scorpion Ridge", "Saffron Gate", "Camelback Dunes", "Date Palm Oasis", "Sunstone Spire", "Djinn Hollow", "Brass Wind"],
  },
  {
    id: "volcano", name: "Volcano Reef", blurb: "Black rock, glowing lava and ash skies", terrain: "volcano", height: 480, sea: 0.28, rough: 0.55,
    ground: ["#4A4040", "#5A6A3A", "#3A4A2A", "#2A3A22", "#3A3030", "#8A7A70"], fields: ["#5A6A3A", "#4A5A34", "#6A6A40"],
    shallow: "#3AA0A0", deep: "#163A58", props: ["rock", "rock", "palm", "hut", "ruin"], weather: "ash", cloud: "#D8D0CC",
    noon: L("#5A6A8A", "#B08A78", "#E8A070", "#FFC090", "#B89488", 2.3, 1.0), band: { style: "rock", bpm: 140, root: 52 }, bosses: ["dreadnought", "fortress"],
    places: ["Cinder Cone", "Magma Bay", "Obsidian Reef", "Smoke Isle", "Ember Atoll", "Basalt Stair", "Scorch Point", "Lava Lagoon"],
  },
  {
    id: "glacier", name: "Frost Glacier", blurb: "Ice shelves, icebergs and the northern lights", terrain: "glacier", height: 300, sea: 0.32, rough: 0.5,
    ground: ["#D8E4EC", "#C8DCE8", "#E8F0F6", "#9AB4C8", "#8A9AAA", "#FFFFFF"], fields: ["#E4EEF4", "#D4E4EE", "#F2F6FA"],
    shallow: "#5ACCE0", deep: "#14507A", props: ["iceberg", "iceberg", "pine", "hut", "rock"], weather: "snow", cloud: "#FFFFFF",
    noon: L("#4A80C8", "#A0C4E8", "#EEF6FC", "#FFFFFF", "#D8E8F4", 2.6, 1.2), band: { style: "crystal", bpm: 100, root: 64 }, bosses: ["whale", "carrier"],
    places: ["Snowcap Shelf", "Walrus Point", "Aurora Inlet", "Polar Gate", "Icicle Sound", "Frostfall", "Seal Rock", "Crystal Berg"],
  },
  {
    id: "thunder", name: "Thunder Front", blurb: "Storm seas, lightning and lonely sea rigs", terrain: "stormsea", height: 220, sea: 0.45, rough: 0.55,
    ground: ["#9A9888", "#5A7A58", "#4A6A4A", "#2E4A3A", "#5A5E66", "#D8DCE0"], fields: ["#5A7A58", "#4E6E50", "#6A7E5A"],
    shallow: "#3A7A88", deep: "#142E48", props: ["rig", "lighthouse", "rock", "pine", "house"], weather: "rain", cloud: "#9AA2AE",
    noon: L("#3A4A62", "#6A7A90", "#9AA6B4", "#D8E0EC", "#7A8696", 1.8, 1.0), band: { style: "storm", bpm: 132, root: 50 }, bosses: ["dreadnought", "fortress"],
    places: ["Gale Rock", "Thunderhead Rig", "Squall Point", "Bolt Shoal", "Tempest Light", "Rainwall Reach", "Storm Anvil", "Gloom Harbor"],
  },
  {
    id: "lantern", name: "Lantern Night", blurb: "Glittering harbour towns under the moon", terrain: "city", height: 200, sea: 0.4, rough: 0.45,
    ground: ["#8A8478", "#4A6A50", "#3A5A44", "#2A4A3A", "#5A5660", "#C8C8D0"], fields: ["#4A6A50", "#56705A", "#3E5E48"],
    shallow: "#2A6A88", deep: "#0E2440", props: ["lamp", "house", "tower", "pagoda", "lighthouse", "oak"], weather: "fireflies", cloud: "#C8D0E8",
    noon: L("#1A2A58", "#3A4A80", "#7A6A9A", "#C8D4FF", "#3A4A70", 1.5, 1.0), band: { style: "synth", bpm: 124, root: 57 }, bosses: ["carrier", "whale"],
    places: ["Neon Wharf", "Lamplight Quay", "Moonharbor", "Paper Lantern Row", "Glimmer Isle", "Night Market Bay", "Starlit Pier", "Midnight Sound"],
  },
  {
    id: "cloud", name: "Cloud Kingdom", blurb: "Floating islands and waterfalls above the clouds", terrain: "floating", height: 300, sea: 0.0, rough: 0.5,
    ground: ["#E8E0C8", "#8ADA7A", "#6AC86A", "#3A9A5A", "#A89AB8", "#FFFFFF"], fields: ["#9AE07A", "#B8E888", "#88D070", "#C8EC90"],
    shallow: "#F4F8FF", deep: "#C8D8F0", props: ["oak", "blossom", "dome", "windmill", "tower", "pagoda"], weather: "sparkles", cloud: "#FFFFFF",
    noon: L("#4A8AF0", "#A8D0FF", "#F8FCFF", "#FFF8E8", "#E4F0FC", 2.8, 1.25), band: { style: "waltz", bpm: 138, root: 65 }, bosses: ["whale", "carrier", "fortress", "albatross", "dreadnought"],
    places: ["Skyfall Gardens", "Nimbus Steps", "Halo Isle", "Rainbow Span", "Zephyr Keep", "Cirrus Falls", "Feather Reach", "Sunspire"],
  },
];

export const STAGES_PER_SKY = 100;
export const DESIGNED_STAGES = SKIES.length * STAGES_PER_SKY;
export const skyOf = (id: SkyId) => SKIES.find((s) => s.id === id) ?? SKIES[0];

// ---------------------------------------------------------------- light at each time of day, from the sky's noon
function hex(c: string) { return parseInt(c.slice(1), 16); }
function mix(a: string, b: string, t: number) {
  const x = hex(a), y = hex(b);
  const r = Math.round(((x >> 16) & 255) * (1 - t) + ((y >> 16) & 255) * t), g = Math.round(((x >> 8) & 255) * (1 - t) + ((y >> 8) & 255) * t), bl = Math.round((x & 255) * (1 - t) + (y & 255) * t);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
const TINT: Record<Exclude<TimeOfDay, "noon">, { top: string; mid: string; low: string; sun: string; fog: string; k: number; light: number; amb: number }> = {
  morning: { top: "#6A9AE0", mid: "#C8DCF4", low: "#FFE8D8", sun: "#FFE4C8", fog: "#E8E4EC", k: 0.4, light: 0.9, amb: 1.0 },
  golden: { top: "#4A6AB8", mid: "#F4B878", low: "#FFD8A0", sun: "#FFB868", fog: "#F0C8A0", k: 0.55, light: 0.95, amb: 0.95 },
  dusk: { top: "#2A2A68", mid: "#C86A8A", low: "#FFA070", sun: "#FF8A60", fog: "#B87888", k: 0.65, light: 0.7, amb: 0.85 },
  night: { top: "#060A20", mid: "#1A2448", low: "#2E3A60", sun: "#9AB0FF", fog: "#1E2A48", k: 0.8, light: 0.42, amb: 0.7 },
};
export function lookAt(sky: Sky, t: TimeOfDay): Look {
  const n = sky.noon;
  if (t === "noon") return { ...n };
  const T = TINT[t], k = sky.id === "lantern" ? Math.min(0.45, T.k) : T.k;
  return { top: mix(n.top, T.top, k), mid: mix(n.mid, T.mid, k), low: mix(n.low, T.low, k), sun: mix(n.sun, T.sun, k + 0.1), fog: mix(n.fog, T.fog, k), light: n.light * T.light, amb: n.amb * T.amb };
}
