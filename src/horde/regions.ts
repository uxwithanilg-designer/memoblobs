// Horde Breakers' twelve regions: each is a stretch of road to fight your way along (its ground, roadside, props and
// weather), the light at five times of day, a band for the music and the bosses that live there. 100 stages are set
// in each region (1200 in all); after that the remix stages mix any region with any time and any boss.

export type RegionId = "suburb" | "downtown" | "farm" | "desert" | "snow" | "harbor" | "bayou" | "carnival" | "woods" | "lab" | "wasteland" | "cemetery";
export type TimeOfDay = "morning" | "noon" | "golden" | "dusk" | "night";
export type Prop = "house" | "tower" | "barn" | "silo" | "corn" | "cactus" | "mesa" | "station" | "pine" | "cabin" | "container" | "crane" | "cypress" | "shack" | "tent" | "wheel" | "maple" | "lab" | "tank" | "ruin" | "grave" | "crypt" | "deadtree" | "car" | "lamp" | "fence" | "billboard" | "rock" | "hedge" | "bus";
export type Weather = "clear" | "leaves" | "snow" | "ash" | "rain" | "fireflies" | "fog" | "dust" | "spores";
export type Style = "punk" | "synth" | "banjo" | "twang" | "frost" | "industrial" | "blues" | "carnival" | "folk" | "tension" | "metal" | "organ";
export type BossKind = "brute" | "queen" | "colossus" | "worm" | "dozer";

export interface Look { top: string; mid: string; low: string; sun: string; fog: string; light: number; amb: number }
export interface Region {
  id: RegionId; name: string; blurb: string;
  /** road, its edge line, sidewalk / verge, ground, ground 2, far hills */
  colors: [string, string, string, string, string, string];
  props: Prop[]; weather: Weather; water: boolean;
  noon: Look;
  band: { style: Style; bpm: number; root: number };
  bosses: BossKind[];
  places: string[];
}
const L = (top: string, mid: string, low: string, sun: string, fog: string, light = 2.5, amb = 1.1): Look => ({ top, mid, low, sun, fog, light, amb });

export const REGIONS: Region[] = [
  {
    id: "suburb", name: "Maple Street", blurb: "Picket fences, lawns and a very bad day", colors: ["#4A4E58", "#F2D24A", "#C8C4BC", "#7CC45A", "#5AA848", "#8AB878"],
    props: ["house", "house", "hedge", "car", "lamp", "fence", "maple"], weather: "leaves", water: false,
    noon: L("#4A8EE0", "#9ACCF4", "#E4F2FA", "#FFF2D8", "#CFE4F4"), band: { style: "punk", bpm: 168, root: 64 }, bosses: ["brute", "queen"],
    places: ["Elm Court", "Maple Street", "Oak Lane", "Cul-de-sac 9", "Willow Drive", "Birch Row", "Juniper Way", "Sycamore Loop"],
  },
  {
    id: "downtown", name: "Neon Downtown", blurb: "Skyscrapers, taxis and glowing signs", colors: ["#3A3E48", "#F2F2F2", "#8A8E96", "#5A5E68", "#4A4E58", "#2A3048"],
    props: ["tower", "tower", "billboard", "car", "bus", "lamp"], weather: "rain", water: false,
    noon: L("#2A3A6A", "#5A6A9A", "#9A8AB8", "#C8D4FF", "#4A5478", 1.7, 1.0), band: { style: "synth", bpm: 124, root: 57 }, bosses: ["dozer", "brute"],
    places: ["5th Avenue", "Union Square", "Market Street", "Harbor Boulevard", "Times Plaza", "Central Station", "Broad Street", "Neon Alley"],
  },
  {
    id: "farm", name: "Harvest Farmland", blurb: "Red barns, silos and tall corn", colors: ["#8A6A4A", "#C8A878", "#A88A5A", "#9AC85A", "#C8B050", "#7AA858"],
    props: ["barn", "silo", "corn", "corn", "fence", "deadtree"], weather: "dust", water: false,
    noon: L("#4A90DA", "#A8D0F0", "#F4EAD0", "#FFE8C0", "#E8E0C8", 2.7, 1.05), band: { style: "banjo", bpm: 150, root: 62 }, bosses: ["colossus", "queen"],
    places: ["Hollow Creek Farm", "Cornrow Lane", "Old Mill Road", "Scarecrow Hill", "Pumpkin Patch", "Haybale Junction", "Tractor Trail", "Grain Elevator"],
  },
  {
    id: "desert", name: "Route 66 Desert", blurb: "Gas stations, cacti and red mesas", colors: ["#5A5050", "#F2C24A", "#D8B080", "#E8B878", "#D49860", "#C27048"],
    props: ["cactus", "cactus", "mesa", "station", "billboard", "rock"], weather: "dust", water: false,
    noon: L("#3A86D8", "#9CC8EC", "#F4E0C8", "#FFE8C0", "#EAD4BC", 2.9, 1.05), band: { style: "twang", bpm: 112, root: 57 }, bosses: ["worm", "dozer"],
    places: ["Dusty Junction", "Rattlesnake Motel", "Mile 66", "Buzzard Gas", "Sunset Diner", "Red Mesa Pass", "Tumbleweed Strip", "Coyote Bend"],
  },
  {
    id: "snow", name: "Frostbite Pass", blurb: "Snowy pines, cabins and a frozen lake", colors: ["#6A7080", "#F2F6FC", "#E8EEF4", "#F2F6FA", "#DCE6EE", "#B8C8D8"],
    props: ["pine", "pine", "cabin", "rock", "lamp", "car"], weather: "snow", water: false,
    noon: L("#4A80C8", "#A0C4E8", "#EEF6FC", "#FFFFFF", "#DCE8F4", 2.6, 1.2), band: { style: "frost", bpm: 104, root: 62 }, bosses: ["colossus", "brute"],
    places: ["Frostbite Lodge", "Pinecone Ridge", "Avalanche Bend", "Ice Lake Road", "Cabin Row", "Snowplow Pass", "Summit Station", "Glacier Gate"],
  },
  {
    id: "harbor", name: "Rusty Harbor", blurb: "Containers, cranes and fog off the sea", colors: ["#4A4E52", "#F2C24A", "#7A7E80", "#6A7078", "#5A6068", "#4A5A6A"],
    props: ["container", "container", "crane", "lamp", "car", "tank"], weather: "fog", water: true,
    noon: L("#4A6A90", "#8AA8C4", "#C8D4DC", "#F4F0E8", "#A8B4C0", 2.1, 1.05), band: { style: "industrial", bpm: 118, root: 55 }, bosses: ["dozer", "worm"],
    places: ["Pier 13", "Container Yard", "Dry Dock", "Fish Market", "Lighthouse Quay", "Crane Row", "Rust Bay", "Ferry Terminal"],
  },
  {
    id: "bayou", name: "Bayou Swamp", blurb: "Mossy cypress, stilt shacks and fireflies", colors: ["#5A5040", "#B8A878", "#6A6A48", "#4A6A3A", "#3A5A3A", "#3A4A3A"],
    props: ["cypress", "cypress", "shack", "deadtree", "rock"], weather: "fireflies", water: true,
    noon: L("#4A6A78", "#8AA090", "#C8C8A8", "#FFE8B0", "#8A9A80", 2.0, 1.0), band: { style: "blues", bpm: 92, root: 52 }, bosses: ["queen", "worm"],
    places: ["Gator Point", "Mossy Hollow", "Crawdad Shack", "Voodoo Bend", "Cypress Landing", "Black Water", "Heron Marsh", "Lantern Dock"],
  },
  {
    id: "carnival", name: "Dead Carnival", blurb: "Tents, a big wheel and string lights", colors: ["#4A3E48", "#F2C24A", "#8A6A7A", "#6A4A5A", "#5A3E4E", "#3A2A48"],
    props: ["tent", "tent", "wheel", "lamp", "fence"], weather: "fog", water: false,
    noon: L("#2A1E48", "#6A3A6A", "#C86A6A", "#FFB088", "#5A3A5A", 1.6, 1.0), band: { style: "carnival", bpm: 138, root: 60 }, bosses: ["queen", "colossus"],
    places: ["Big Top", "Ferris Wheel", "Funhouse", "Ring Toss Row", "Carousel", "Haunted Ride", "Popcorn Stand", "Midway"],
  },
  {
    id: "woods", name: "Autumn Campwoods", blurb: "Orange forests, cabins and campfires", colors: ["#6A5A48", "#D8C8A8", "#9A7A58", "#C8883A", "#B86A30", "#8A6A3A"],
    props: ["maple", "maple", "pine", "cabin", "tent", "rock"], weather: "leaves", water: false,
    noon: L("#4A8AD8", "#9AC4EC", "#F4E8D8", "#FFE4B8", "#E4D8C8", 2.5, 1.1), band: { style: "folk", bpm: 108, root: 59 }, bosses: ["brute", "colossus"],
    places: ["Camp Pinecone", "Lakeside Cabins", "Ranger Station", "Hollow Log", "Firepit Clearing", "Owl Creek", "Trailhead", "Old Bridge"],
  },
  {
    id: "lab", name: "Helix Research", blurb: "Glass labs, fences and glowing goo", colors: ["#4A5058", "#5AE8D8", "#B8C0C8", "#8AA0A8", "#7A9098", "#5A7080"],
    props: ["lab", "lab", "tank", "fence", "lamp", "car"], weather: "spores", water: false,
    noon: L("#3A6A90", "#8AC0D8", "#D8F0F4", "#E8FFFF", "#B8D4DC", 2.2, 1.1), band: { style: "tension", bpm: 128, root: 56 }, bosses: ["worm", "queen"],
    places: ["Gate A", "Bio Wing", "Reactor Yard", "Cryo Vault", "Test Track", "Helipad", "Quarantine Zone", "Sector 7"],
  },
  {
    id: "wasteland", name: "Ash Wasteland", blurb: "Ruins, burnt cars and a red sky", colors: ["#3A3434", "#E8602A", "#5A4A44", "#6A5248", "#4A3A34", "#5A3A30"],
    props: ["ruin", "ruin", "car", "rock", "deadtree", "billboard"], weather: "ash", water: false,
    noon: L("#5A3A3A", "#B0604A", "#E8A070", "#FFB070", "#A8705A", 2.0, 1.0), band: { style: "metal", bpm: 150, root: 52 }, bosses: ["colossus", "dozer"],
    places: ["Cinder Row", "Burnt Mall", "Crater Road", "Ash Plaza", "Ember Bridge", "Scrap Yard", "Ghost Town", "Smoke Stack"],
  },
  {
    id: "cemetery", name: "Moonlit Necropolis", blurb: "Graves, crypts and a full moon", colors: ["#3A3E48", "#A8A8B8", "#5A5E68", "#3A4A3E", "#2E3E34", "#2A3040"],
    props: ["grave", "grave", "crypt", "deadtree", "fence", "lamp"], weather: "fog", water: false,
    noon: L("#141C3A", "#2E3A60", "#5A6A8A", "#C8D8FF", "#2A3450", 1.4, 1.0), band: { style: "organ", bpm: 96, root: 50 }, bosses: ["colossus", "worm", "queen", "brute", "dozer"],
    places: ["Raven Gate", "Crypt Row", "Mausoleum Hill", "Willow Graves", "Bell Tower", "Ossuary", "Lantern Path", "Old Chapel"],
  },
];
export const STAGES_PER_REGION = 100;
export const DESIGNED_STAGES = REGIONS.length * STAGES_PER_REGION;
export const regionOf = (id: RegionId) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];

function hex(c: string) { return parseInt(c.slice(1), 16); }
function mix(a: string, b: string, t: number) {
  const x = hex(a), y = hex(b);
  const r = Math.round(((x >> 16) & 255) * (1 - t) + ((y >> 16) & 255) * t), g = Math.round(((x >> 8) & 255) * (1 - t) + ((y >> 8) & 255) * t), bl = Math.round((x & 255) * (1 - t) + (y & 255) * t);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
const TINT: Record<Exclude<TimeOfDay, "noon">, { top: string; mid: string; low: string; sun: string; fog: string; k: number; light: number; amb: number }> = {
  morning: { top: "#6A9AE0", mid: "#C8DCF4", low: "#FFE8D8", sun: "#FFE4C8", fog: "#E8E4EC", k: 0.4, light: 0.9, amb: 1.0 },
  golden: { top: "#4A6AB8", mid: "#F4B878", low: "#FFD8A0", sun: "#FFB868", fog: "#F0C8A0", k: 0.55, light: 0.95, amb: 0.95 },
  dusk: { top: "#2A2A68", mid: "#C86A8A", low: "#FFA070", sun: "#FF8A60", fog: "#B87888", k: 0.65, light: 0.72, amb: 0.88 },
  night: { top: "#060A20", mid: "#1A2448", low: "#2E3A60", sun: "#9AB0FF", fog: "#1E2A48", k: 0.8, light: 0.5, amb: 0.78 },
};
export function lookAt(r: Region, t: TimeOfDay): Look {
  const n = r.noon;
  if (t === "noon") return { ...n };
  const T = TINT[t], dark = r.id === "cemetery" || r.id === "carnival" || r.id === "downtown", k = dark ? Math.min(0.45, T.k) : T.k;
  return { top: mix(n.top, T.top, k), mid: mix(n.mid, T.mid, k), low: mix(n.low, T.low, k), sun: mix(n.sun, T.sun, k + 0.1), fog: mix(n.fog, T.fog, k), light: n.light * T.light, amb: n.amb * T.amb };
}
