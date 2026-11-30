// Runaway Toy Express's twelve regions — each a toy-diorama frontier the runaway train rattles through, with its own
// sky at every time of day, ground, rock and plant colours, the shapes on its horizon, its weather and its band.
// Region 1 is the red-rock canyon; the others take the same toy train through new country, and the last is Rustbucket
// Rex's clockwork frontier.

export type RegionId = "mesa" | "saguaro" | "gulch" | "frost" | "bayou" | "prairie" | "playroom" | "ember" | "crystal" | "moon" | "candy" | "clockwork";
export type TimeOfDay = "morning" | "noon" | "golden" | "dusk" | "night";
/** what rises on the horizon and beside the line */
export type Landform = "mesas" | "arches" | "buttes" | "hills" | "peaks" | "cypress" | "wheat" | "blocks" | "cones" | "caves" | "craters" | "candy" | "gears";
export type Weather = "clear" | "dust" | "snow" | "rain" | "storm" | "fireflies" | "embers" | "sparkle" | "stars";

export interface Sky { top: string; mid: string; low: string; sun: string; fog: string; light: number; amb: number }
export interface Region {
  id: RegionId; name: string; blurb: string;
  /** ground, ground detail, near rocks, far rocks, plants, plant accent, the track bed */
  ground: string; ground2: string; rock: string; rock2: string; far: string; plant: string; plant2: string; bed: string;
  landform: Landform; landform2: Landform;
  /** plants and small props by the line */
  props: ("cactus" | "pine" | "cypress" | "palm" | "crystal" | "lolly" | "gear" | "bush" | "rock" | "crayon" | "post" | "skull" | "cone" | "windmill")[];
  weather: Weather[];
  /** the train's paint for this region: body colours to choose from, trim */
  paint: string[]; trim: string;
  skies: Record<TimeOfDay, Sky>;
  /** places the legs of a run are named after */
  places: string[];
  /** the band: tempo, key (MIDI root), feel */
  band: { bpm: number; root: number; feel: "shuffle" | "gallop" | "polka" | "waltz" | "boogie" | "march" | "swamp" | "spaghetti" | "music-box" | "steam" | "space" | "candy" };
}

const sky = (top: string, mid: string, low: string, sun: string, fog: string, light: number, amb: number): Sky => ({ top, mid, low, sun, fog, light, amb });
// the shared light-time cycle (regions tweak hues)
const DAY = {
  morning: sky("#5C8FE0", "#9CC4F2", "#F8D8B8", "#FFF2D8", "#E8D4C0", 2.2, 0.85),
  noon: sky("#3F7BE0", "#86B8F2", "#D8E8F8", "#FFFFFF", "#C8D8E8", 2.6, 0.95),
  golden: sky("#4A6AC8", "#E8A070", "#FFC878", "#FFD49A", "#E8B088", 2.3, 0.8),
  dusk: sky("#2A2A6A", "#A0507A", "#FF8A5A", "#FF9A6A", "#8A5A7A", 1.6, 0.6),
  night: sky("#080C2A", "#16205A", "#2A3A7A", "#C8D8FF", "#1A2048", 0.9, 0.42),
};

export const REGIONS: Region[] = [
  {
    id: "mesa", name: "Red Mesa Canyon", blurb: "Red-rock arches, mesas and a long dusty line",
    ground: "#D88A55", ground2: "#C0703F", rock: "#C8643C", rock2: "#A84C2E", far: "#D89A80", plant: "#4E8A3A", plant2: "#6AA84A", bed: "#8A6248",
    landform: "arches", landform2: "mesas", props: ["cactus", "rock", "skull", "post", "windmill"], weather: ["clear", "dust"],
    paint: ["#C8642E", "#B85A2A", "#D87A3A", "#9A4A2A"], trim: "#3A2A24",
    skies: { ...DAY, noon: sky("#4A6FD8", "#8AA8F0", "#E8D8E0", "#FFFFFF", "#E0C8B8", 2.6, 0.95) },
    places: ["Rattlesnake Ridge", "Buzzard Bluff", "Copper Arch", "Dry Bones Draw", "Redstone Run", "Sundown Flats", "Coyote Cut", "Lonesome Butte", "Tumbleweed Bend", "Painted Gate", "Mesa Top", "Dusty Junction"],
    band: { bpm: 132, root: 55, feel: "shuffle" },
  },
  {
    id: "saguaro", name: "Saguaro Sunset Flats", blurb: "Giant cacti, windmills and a sun that won't set",
    ground: "#E0A868", ground2: "#C88A50", rock: "#C87A4A", rock2: "#A86040", far: "#B8788A", plant: "#3E8A4A", plant2: "#5CAA5A", bed: "#8A6A4A",
    landform: "buttes", landform2: "hills", props: ["cactus", "cactus", "windmill", "post", "bush"], weather: ["clear", "dust"],
    paint: ["#2E8A8A", "#2A7A9A", "#E0B04A", "#C8503A"], trim: "#2A2A30",
    skies: { ...DAY, golden: sky("#5A5ACB", "#F09060", "#FFC070", "#FFD08A", "#F0A880", 2.4, 0.82) },
    places: ["Windmill Way", "Saguaro Row", "Prickly Pass", "Sunburn Stretch", "Hawk Hollow", "Cactus Crossing", "Long Shadow", "Javelina Junction", "Ocotillo Bend", "Thirsty Wells", "Dune Gate", "Siesta Siding"],
    band: { bpm: 140, root: 57, feel: "gallop" },
  },
  {
    id: "gulch", name: "Goldvein Gulch", blurb: "Mine shafts, ore chutes and roaring falls",
    ground: "#8A7A5A", ground2: "#6A5A42", rock: "#8A7058", rock2: "#6A5444", far: "#7A8A9A", plant: "#3A7A42", plant2: "#58984A", bed: "#5A4A3A",
    landform: "peaks", landform2: "hills", props: ["pine", "rock", "post", "bush", "pine"], weather: ["clear", "rain"],
    paint: ["#8A3A2A", "#2A4A6A", "#4A5A3A", "#A88A3A"], trim: "#2A241E",
    skies: DAY,
    places: ["Nugget Notch", "Pickaxe Pass", "Lantern Shaft", "Ore Chute", "Glitter Falls", "Prospector's Bend", "Timber Trestle", "Dynamite Draw", "Silver Seam", "Rockslide Run", "Panhandle", "Bonanza Bridge"],
    band: { bpm: 126, root: 53, feel: "boogie" },
  },
  {
    id: "frost", name: "Frostpine Pass", blurb: "Snowy peaks, frozen lakes and icicle tunnels",
    ground: "#E8F0F8", ground2: "#C8D8E8", rock: "#8A98AA", rock2: "#6A788A", far: "#A8B8D0", plant: "#2A5A4A", plant2: "#3A7A5A", bed: "#6A6A78",
    landform: "peaks", landform2: "hills", props: ["pine", "pine", "rock", "post", "bush"], weather: ["snow", "clear"],
    paint: ["#C83A3A", "#2A5A9A", "#E8E0D0", "#3A7A5A"], trim: "#22242E",
    skies: { ...DAY, noon: sky("#5A8AD8", "#A8C8F0", "#F0F4FA", "#FFFFFF", "#E0E8F4", 2.5, 1.0), night: sky("#060A22", "#142050", "#2A4080", "#D8E8FF", "#1A2450", 1.0, 0.5) },
    places: ["Icicle Gap", "Snowshoe Slope", "Frostbite Bend", "Pinecone Pass", "Glacier Gate", "Avalanche Alley", "Sleigh Bell Siding", "Polar Plank", "Blizzard Bridge", "Hot Cocoa Halt", "Snowdrift Run", "Northstar Notch"],
    band: { bpm: 120, root: 50, feel: "waltz" },
  },
  {
    id: "bayou", name: "Bayou Lantern", blurb: "Mossy cypress, fireflies and swamp-lantern nights",
    ground: "#4A6A3A", ground2: "#3A5A2E", rock: "#5A5A42", rock2: "#4A4A36", far: "#4A6A5A", plant: "#2E5A2A", plant2: "#7A9A4A", bed: "#3A3A2A",
    landform: "cypress", landform2: "hills", props: ["cypress", "bush", "post", "cypress", "rock"], weather: ["fireflies", "rain"],
    paint: ["#5A3A6A", "#2A5A4A", "#8A5A2A", "#3A4A6A"], trim: "#1E1E22",
    skies: { ...DAY, dusk: sky("#1A2A4A", "#5A6A5A", "#C8A05A", "#FFC87A", "#4A5A4A", 1.5, 0.6), night: sky("#060E18", "#102A2A", "#1E3A30", "#C8F0C8", "#0E2220", 0.85, 0.45) },
    places: ["Gator Gulf", "Mossy Mile", "Firefly Ford", "Croaker Creek", "Lantern Landing", "Cypress Row", "Mudbug Marsh", "Willow Wisp", "Catfish Crossing", "Bullfrog Bend", "Hollow Stump", "Sleepy Slough"],
    band: { bpm: 112, root: 52, feel: "swamp" },
  },
  {
    id: "prairie", name: "Thunder Prairie", blurb: "Golden wheat, wild skies and lightning on the line",
    ground: "#C8A85A", ground2: "#A88A42", rock: "#8A7A5A", rock2: "#6A5A42", far: "#7A8AA8", plant: "#D8B858", plant2: "#B89A3A", bed: "#6A5A42",
    landform: "wheat", landform2: "hills", props: ["windmill", "post", "bush", "rock", "post"], weather: ["storm", "clear"],
    paint: ["#3A5A8A", "#C8A03A", "#8A2A2A", "#4A6A4A"], trim: "#24242A",
    skies: { ...DAY, noon: sky("#3A4A6A", "#7A8AA0", "#C8C8B8", "#F8F0D8", "#9AA0A8", 2.0, 0.85) },
    places: ["Thunderhead", "Haybale Hill", "Twister Turn", "Wheatfield Way", "Barnstorm Bend", "Rainbarrel Run", "Scarecrow Siding", "Lightning Line", "Silo Stretch", "Big Sky Bridge", "Weathervane Way", "Prairie Dog Pass"],
    band: { bpm: 144, root: 55, feel: "march" },
  },
  {
    id: "playroom", name: "Playroom Plains", blurb: "A giant toy room: block towers, crayons and a rug for a prairie",
    ground: "#6AA8C8", ground2: "#4A88B0", rock: "#E85A5A", rock2: "#F0C040", far: "#C8B8E8", plant: "#5AC85A", plant2: "#FF8AC0", bed: "#8A6A4A",
    landform: "blocks", landform2: "cones", props: ["crayon", "cone", "lolly", "rock", "crayon"], weather: ["sparkle", "clear"],
    paint: ["#E84A4A", "#3A8AE8", "#F0C030", "#4AC86A"], trim: "#2A2A3A",
    skies: { ...DAY, noon: sky("#8AB8F0", "#C8E0F8", "#FFF4E8", "#FFFFFF", "#E8E8F0", 2.6, 1.0) },
    places: ["Block Tower Bend", "Crayon Canyon", "Rug Ranch", "Bookshelf Bluff", "Marble Run", "Spinning Top Siding", "Teddy Hill", "Puzzle Piece Pass", "Kite String Crossing", "Toy Chest Tunnel", "Lego-Brick Ledge", "Bedpost Butte"],
    band: { bpm: 136, root: 60, feel: "polka" },
  },
  {
    id: "ember", name: "Ember Ridge", blurb: "Smoking cones, lava rivers and glowing rock",
    ground: "#3A2A2A", ground2: "#2A1E1E", rock: "#4A3030", rock2: "#2E2020", far: "#6A3A3A", plant: "#5A4A3A", plant2: "#FF7A2A", bed: "#2A2222",
    landform: "cones", landform2: "peaks", props: ["rock", "rock", "post", "skull", "rock"], weather: ["embers", "dust"],
    paint: ["#3A3A42", "#6A2A2A", "#C8642E", "#2A2A2E"], trim: "#FF8A3A",
    skies: { ...DAY, noon: sky("#5A3A3A", "#A86A4A", "#E8A060", "#FFD08A", "#8A5A4A", 2.0, 0.75), night: sky("#120606", "#3A1010", "#7A2A10", "#FFB070", "#3A1410", 1.0, 0.5) },
    places: ["Cinder Cut", "Magma Mile", "Smoky Spur", "Ashfall Arch", "Brimstone Bend", "Obsidian Run", "Lava Lip", "Sizzle Siding", "Furnace Flats", "Hotfoot Hill", "Ember Gate", "Scorch Trestle"],
    band: { bpm: 150, root: 50, feel: "spaghetti" },
  },
  {
    id: "crystal", name: "Crystal Hollow", blurb: "Caverns lit by giant glowing crystals",
    ground: "#3A3A5A", ground2: "#2A2A48", rock: "#4A4A6A", rock2: "#34345A", far: "#5A4A8A", plant: "#5AE8E0", plant2: "#E85AE8", bed: "#2A2A3A",
    landform: "caves", landform2: "peaks", props: ["crystal", "crystal", "rock", "post", "crystal"], weather: ["sparkle", "clear"],
    paint: ["#4A3A8A", "#2A6A8A", "#8A3A6A", "#3A3A5A"], trim: "#5AE8E0",
    skies: { ...DAY, noon: sky("#2A2A5A", "#4A4A8A", "#8A7AC8", "#E8E0FF", "#3A3A6A", 1.7, 0.75), night: sky("#06061A", "#12124A", "#2A1A5A", "#C8B8FF", "#14143A", 1.0, 0.5) },
    places: ["Geode Gate", "Amethyst Arch", "Glowworm Grotto", "Quartz Quarry", "Prism Pass", "Echo Hall", "Stalactite Stretch", "Shimmer Shaft", "Opal Overlook", "Dripstone Draw", "Lumen Lane", "Gem Junction"],
    band: { bpm: 118, root: 57, feel: "music-box" },
  },
  {
    id: "moon", name: "Moonlight Mesa", blurb: "A night desert under a giant moon and dancing lights",
    ground: "#4A4A6A", ground2: "#3A3A58", rock: "#5A5070", rock2: "#443C5A", far: "#3A3A6A", plant: "#3A6A5A", plant2: "#8AE8C8", bed: "#2E2E40",
    landform: "mesas", landform2: "craters", props: ["cactus", "rock", "skull", "post", "cactus"], weather: ["stars", "clear"],
    paint: ["#2A3A6A", "#5A3A7A", "#C8C8D8", "#2A5A6A"], trim: "#FFD86A",
    skies: { morning: DAY.dusk, noon: sky("#0A1030", "#1E2A6A", "#4A3A8A", "#F0F0FF", "#1E2450", 1.2, 0.55), golden: sky("#0A0E2A", "#2A2A6A", "#6A3A8A", "#F8E8FF", "#22204A", 1.1, 0.52), dusk: DAY.night, night: sky("#04061A", "#0E1440", "#1E2A6A", "#E8F0FF", "#121840", 1.0, 0.5) },
    places: ["Moonbeam Mile", "Howling Hill", "Silver Sage", "Starfall Siding", "Owl Roost", "Comet Cut", "Lantern Mesa", "Dreamcatcher Draw", "Nightjar Notch", "Milky Way Mile", "Crater Crossing", "Midnight Mesa"],
    band: { bpm: 108, root: 52, feel: "space" },
  },
  {
    id: "candy", name: "Candy Canyon", blurb: "Taffy cliffs, lollipop trees and sugar-sand",
    ground: "#F8C8D8", ground2: "#E8A8C0", rock: "#F08AB0", rock2: "#C86A9A", far: "#C8A8E8", plant: "#5ACA8A", plant2: "#FFD84A", bed: "#A86A8A",
    landform: "candy", landform2: "cones", props: ["lolly", "lolly", "cone", "bush", "lolly"], weather: ["sparkle", "clear"],
    paint: ["#E8508A", "#5AB8E8", "#F8D850", "#8A5AE8"], trim: "#FFFFFF",
    skies: { ...DAY, noon: sky("#7AA8F0", "#C8D8FF", "#FFE8F0", "#FFFFFF", "#F0D8E8", 2.6, 1.0) },
    places: ["Taffy Trestle", "Gumdrop Gulch", "Lollipop Lane", "Fudge Falls", "Peppermint Pass", "Sprinkle Siding", "Caramel Cut", "Bonbon Bend", "Marshmallow Mesa", "Licorice Line", "Sugar Rush", "Cupcake Crossing"],
    band: { bpm: 148, root: 62, feel: "candy" },
  },
  {
    id: "clockwork", name: "Clockwork Frontier", blurb: "Rustbucket Rex's land of gears, brass and steam",
    ground: "#5A4A3A", ground2: "#4A3A2E", rock: "#8A6A3A", rock2: "#6A4E2A", far: "#6A5A4A", plant: "#A88A4A", plant2: "#E8C060", bed: "#3A2E24",
    landform: "gears", landform2: "buttes", props: ["gear", "gear", "post", "rock", "windmill"], weather: ["embers", "dust"],
    paint: ["#8A6A2A", "#5A3A2A", "#2A4A4A", "#A84A2A"], trim: "#E8C060",
    skies: { ...DAY, noon: sky("#5A6A8A", "#A8A098", "#E8C8A0", "#FFE8C0", "#B8A088", 2.2, 0.85) },
    places: ["Cogwheel Crossing", "Brass Bluff", "Steam Vent Valley", "Pendulum Pass", "Spring Coil Spur", "Rivet Ridge", "Tick-Tock Trestle", "Boiler Bend", "Gearbox Gulch", "Mainspring Mile", "Piston Point", "Rex's Roundhouse"],
    band: { bpm: 138, root: 53, feel: "steam" },
  },
];
export const regionOf = (id: RegionId) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
export const STAGES_PER_REGION = 100;
export const DESIGNED_STAGES = REGIONS.length * STAGES_PER_REGION;
