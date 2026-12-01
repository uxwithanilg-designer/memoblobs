// Jetstorm Squadron's twelve theaters of war — each a stretch of country (or sea) the squadron fights over, with its
// own terrain (how high, how rough, how much water), colours by height, sky at every time of day, weather, what stands
// on the ground, the enemy's favourite machines there, and the band that plays.

export type TheaterId = "fjords" | "canyons" | "archipelago" | "volcano" | "highlands" | "ocean" | "metro" | "delta" | "storm" | "aurora" | "mesa" | "citadel";
export type TimeOfDay = "dawn" | "day" | "golden" | "dusk" | "night";
export type Weather = "clear" | "snow" | "ash" | "rain" | "storm" | "sand" | "aurora" | "sparks";
export type Ground = "pines" | "palms" | "cacti" | "broadleaf" | "city" | "none" | "rocks";

export interface Sky { top: string; mid: string; low: string; sun: string; fog: string; light: number; amb: number }
export interface Theater {
  id: TheaterId; name: string; blurb: string;
  /** terrain: peak height (m), roughness, water level as a share of the height, ridges, a flat sea */
  height: number; rough: number; water: number; ridge: number; sea: boolean;
  /** colours by height: sea bed, shore, low, mid, high, peaks */
  colors: [string, string, string, string, string, string];
  waterColor: string; ground: Ground[]; weather: Weather[];
  skies: Record<TimeOfDay, Sky>;
  /** what the enemy likes to send here (more of these) */
  lean: ("fighter" | "bomber" | "heli" | "airship" | "ship" | "aa")[];
  places: string[];
  band: { bpm: number; root: number; mood: "epic" | "drive" | "dark" | "heroic" | "tense" | "bright" };
}

const sky = (top: string, mid: string, low: string, sun: string, fog: string, light: number, amb: number): Sky => ({ top, mid, low, sun, fog, light, amb });
const BASE: Record<TimeOfDay, Sky> = {
  dawn: sky("#3A5A9A", "#E89A7A", "#FFD0A0", "#FFE0B8", "#D8B8B0", 2.0, 0.8),
  day: sky("#2E6AD0", "#7AB0EA", "#D0E4F4", "#FFFFFF", "#B8CCE0", 2.8, 0.95),
  golden: sky("#3A5AB8", "#E8A070", "#FFC070", "#FFD49A", "#D8A888", 2.4, 0.82),
  dusk: sky("#1E2458", "#8A4A7A", "#FF7A4A", "#FF9A6A", "#6A4A6A", 1.6, 0.6),
  night: sky("#04081E", "#0E1A44", "#1E2E5E", "#C8D8FF", "#101A38", 0.8, 0.42),
};

export const THEATERS: Theater[] = [
  {
    id: "fjords", name: "Frostfang Fjords", blurb: "Snowy peaks, glacier lakes and deep blue fjords",
    height: 620, rough: 0.55, water: 0.18, ridge: 0.6, sea: true,
    colors: ["#16324E", "#6A7270", "#2E4A36", "#4C5E50", "#7C868C", "#F2F6FC"], waterColor: "#22507E", ground: ["pines", "rocks"], weather: ["snow", "clear"],
    skies: { ...BASE, day: sky("#3A6AC0", "#8AB2E0", "#E0EAF4", "#FFFFFF", "#C8D4E4", 2.7, 1.0) },
    lean: ["fighter", "heli", "airship"],
    places: ["Ice Gate", "Wolf Fjord", "Glacier Run", "Snowcap Ridge", "Frozen Harbour", "Whiteout Pass", "Polar Dam", "Northwind Station"],
    band: { bpm: 132, root: 50, mood: "epic" },
  },
  {
    id: "canyons", name: "Sandstorm Canyons", blurb: "Red canyons, mesas and dust devils",
    height: 380, rough: 0.7, water: 0.02, ridge: 0.85, sea: false,
    colors: ["#8A5A3A", "#C88A5A", "#D89A62", "#C0703F", "#A85A38", "#E8B888"], waterColor: "#4A8AA8", ground: ["cacti", "rocks"], weather: ["sand", "clear"],
    skies: { ...BASE, day: sky("#3A6AD0", "#8AB0E8", "#F0D8B8", "#FFFFFF", "#E0C8A8", 2.9, 0.95) },
    lean: ["fighter", "heli", "aa"],
    places: ["Dust Bowl", "Mesa Flats", "Scorpion Gulch", "Sunburn Ridge", "Dry Lake", "Red Gate", "Oasis Base", "Viper Canyon"],
    band: { bpm: 140, root: 52, mood: "drive" },
  },
  {
    id: "archipelago", name: "Coral Archipelago", blurb: "Turquoise seas, palm islands and coral reefs",
    height: 260, rough: 0.5, water: 0.45, ridge: 0.2, sea: true,
    colors: ["#1A6A8A", "#F0E0B0", "#5AAA4A", "#3A8A3A", "#6A8A5A", "#9AA88A"], waterColor: "#1AA8C8", ground: ["palms", "rocks"], weather: ["clear", "rain"],
    skies: BASE, lean: ["ship", "fighter", "heli"],
    places: ["Turtle Bay", "Coral Sound", "Palm Key", "Lagoon Strait", "Sunken Reef", "Pearl Atoll", "Shark Point", "Seagull Cape"],
    band: { bpm: 128, root: 55, mood: "bright" },
  },
  {
    id: "volcano", name: "Emberpeak Isles", blurb: "Smoking volcanoes, lava rivers and ash skies",
    height: 700, rough: 0.6, water: 0.12, ridge: 0.5, sea: true,
    colors: ["#2A1A1A", "#3A2E2A", "#4A3A34", "#3A2A28", "#5A3A30", "#FF7A3A"], waterColor: "#3A4A5A", ground: ["rocks", "none"], weather: ["ash", "sparks"],
    skies: { ...BASE, day: sky("#4A3A3A", "#9A6A50", "#E8A060", "#FFD08A", "#7A5A4A", 2.1, 0.75), night: sky("#100404", "#3A100A", "#7A2A0A", "#FFB070", "#3A1408", 1.0, 0.5) },
    lean: ["airship", "fighter", "aa"],
    places: ["Ash Crown", "Magma Bay", "Cinder Isle", "Obsidian Reach", "Fire Lake", "Smoke Column", "Brimstone Cove", "Lava Gate"],
    band: { bpm: 146, root: 48, mood: "dark" },
  },
  {
    id: "highlands", name: "Verdant Highlands", blurb: "Green valleys, rivers, villages and castles",
    height: 480, rough: 0.5, water: 0.08, ridge: 0.4, sea: false,
    colors: ["#2A4A3A", "#6A8A4A", "#5AA040", "#4A8A3A", "#7A7A6A", "#E8ECE8"], waterColor: "#3A7AA8", ground: ["broadleaf", "pines"], weather: ["clear", "rain"],
    skies: BASE, lean: ["fighter", "bomber", "heli"],
    places: ["Green Vale", "Castle Hill", "River Bend", "Shepherd's Pass", "Windmill Ridge", "Oak Hollow", "High Meadow", "Bridgetown"],
    band: { bpm: 126, root: 53, mood: "heroic" },
  },
  {
    id: "ocean", name: "Iron Ocean", blurb: "Open sea, enemy fleets and carrier groups",
    height: 120, rough: 0.4, water: 0.85, ridge: 0.1, sea: true,
    colors: ["#0E2A4A", "#D8C89A", "#6A8A5A", "#5A7A4A", "#7A7A72", "#9A9A92"], waterColor: "#1E4A78", ground: ["rocks", "none"], weather: ["clear", "rain"],
    skies: { ...BASE, day: sky("#2A5AB8", "#7AA8E0", "#C8D8E8", "#FFFFFF", "#A8BCD0", 2.7, 0.95) },
    lean: ["ship", "bomber", "fighter"],
    places: ["Grey Strait", "Convoy Lane", "Storm Shelf", "Carrier Point", "Deep Trench", "Whale Road", "Iron Reef", "Anchor Bank"],
    band: { bpm: 134, root: 50, mood: "epic" },
  },
  {
    id: "metro", name: "Neon Metropolis", blurb: "A glittering city at night, searchlights and towers",
    height: 160, rough: 0.3, water: 0.15, ridge: 0.1, sea: true,
    colors: ["#0A1A2A", "#3A3A4A", "#2A2E3A", "#34384A", "#4A4E5E", "#6A6E7E"], waterColor: "#0E1E3A", ground: ["city"], weather: ["clear", "rain"],
    skies: { dawn: BASE.dusk, day: sky("#0A1030", "#1E2A6A", "#4A3A8A", "#F0F0FF", "#1E2450", 1.3, 0.55), golden: BASE.dusk, dusk: BASE.night, night: sky("#04061A", "#101848", "#2A1A5A", "#E8F0FF", "#14183A", 1.0, 0.5) },
    lean: ["heli", "fighter", "aa"],
    places: ["Neon Row", "Harbour Lights", "Skyline Avenue", "Tower Square", "Old Town", "Rail Yards", "Bayfront", "Downtown Core"],
    band: { bpm: 142, root: 49, mood: "tense" },
  },
  {
    id: "delta", name: "Monsoon Delta", blurb: "Jungle rivers, rice terraces and pouring rain",
    height: 260, rough: 0.55, water: 0.3, ridge: 0.3, sea: true,
    colors: ["#2A3A2A", "#6A7A4A", "#3A7A2A", "#2E6A2A", "#4A6A3A", "#6A7A5A"], waterColor: "#5A6A4A", ground: ["palms", "broadleaf"], weather: ["rain", "storm"],
    skies: { ...BASE, day: sky("#4A5A6A", "#8A9AA0", "#C8C8B8", "#F8F0D8", "#8A9898", 2.1, 0.85) },
    lean: ["heli", "ship", "fighter"],
    places: ["Mudflat Bend", "Tiger River", "Rain Temple", "Paddy Steps", "Mangrove Maze", "Fisher's Wharf", "Monkey Bluff", "Lotus Lake"],
    band: { bpm: 124, root: 51, mood: "tense" },
  },
  {
    id: "storm", name: "Thunderhead Front", blurb: "A wall of storm clouds and lightning over the plains",
    height: 300, rough: 0.45, water: 0.1, ridge: 0.3, sea: false,
    colors: ["#2A3A3A", "#6A6A5A", "#5A6A4A", "#4A5A3E", "#6A6A62", "#8A8A84"], waterColor: "#3A4A5A", ground: ["broadleaf", "rocks"], weather: ["storm", "rain"],
    skies: { ...BASE, day: sky("#2A323E", "#5A6472", "#8A929A", "#E8E8F0", "#6A727A", 1.8, 0.8), golden: sky("#2A2A3A", "#6A5A5A", "#A88A6A", "#FFD8A0", "#6A6060", 1.7, 0.75) },
    lean: ["bomber", "airship", "fighter"],
    places: ["Thunder Plain", "Lightning Rod", "Black Cloud", "Hail Valley", "Gale Point", "Rainwall", "Static Ridge", "Eye of the Storm"],
    band: { bpm: 150, root: 47, mood: "dark" },
  },
  {
    id: "aurora", name: "Aurora Tundra", blurb: "A frozen night lit by green and violet lights",
    height: 420, rough: 0.45, water: 0.2, ridge: 0.5, sea: true,
    colors: ["#0E1E3A", "#6A7A8A", "#5A6A7A", "#7A8A9A", "#C8D8E8", "#F4F8FF"], waterColor: "#0E2A4A", ground: ["pines", "rocks"], weather: ["aurora", "snow"],
    skies: { dawn: BASE.night, day: sky("#06102E", "#14245A", "#2A4A6A", "#E8F0FF", "#142040", 1.1, 0.55), golden: sky("#081230", "#1A2A5A", "#3A4A7A", "#E8F0FF", "#18244A", 1.05, 0.52), dusk: BASE.night, night: sky("#030818", "#0A1640", "#14305A", "#E8F0FF", "#0E1838", 0.95, 0.5) },
    lean: ["fighter", "airship", "heli"],
    places: ["Star Lake", "Polar Night", "Silent Ice", "Wolf Moon", "Frost Crown", "Snow Owl", "Glimmer Bay", "Long Dark"],
    band: { bpm: 118, root: 53, mood: "epic" },
  },
  {
    id: "mesa", name: "Crimson Mesa", blurb: "Sunset-red buttes, arches and long shadows",
    height: 420, rough: 0.6, water: 0.03, ridge: 0.9, sea: false,
    colors: ["#6A3A2A", "#B86A4A", "#C8784A", "#A84A2E", "#8A3A28", "#E8A878"], waterColor: "#4A7A9A", ground: ["cacti", "rocks"], weather: ["clear", "sand"],
    skies: { ...BASE, day: sky("#3A5AB8", "#E8A070", "#FFC078", "#FFD49A", "#D8A080", 2.4, 0.82) },
    lean: ["fighter", "bomber", "aa"],
    places: ["Sunset Butte", "Red Arch", "Eagle Spire", "Dry Fork", "Painted Wall", "Cactus Flat", "Dusk Canyon", "Iron Mesa"],
    band: { bpm: 136, root: 52, mood: "heroic" },
  },
  {
    id: "citadel", name: "Skyhold Citadel", blurb: "The enemy's floating fortress above a sea of clouds",
    height: 520, rough: 0.5, water: 0.6, ridge: 0.5, sea: true,
    colors: ["#E8ECF4", "#C8D0E0", "#8A92A8", "#6A7290", "#5A6078", "#E8C060"], waterColor: "#E8EEF8", ground: ["rocks", "none"], weather: ["sparks", "clear"],
    skies: { ...BASE, day: sky("#1E3A8A", "#5A7AD0", "#C8D8F4", "#FFFFFF", "#D0DCF0", 2.6, 1.0) },
    lean: ["airship", "fighter", "bomber"],
    places: ["Cloud Sea", "Sky Gate", "Iron Halo", "The Spires", "Storm Engine", "High Dock", "Crown Deck", "The Keep"],
    band: { bpm: 148, root: 50, mood: "epic" },
  },
];
export const theaterOf = (id: TheaterId) => THEATERS.find((t) => t.id === id) ?? THEATERS[0];
export const STAGES_PER_THEATER = 100;
export const DESIGNED_STAGES = THEATERS.length * STAGES_PER_THEATER;
