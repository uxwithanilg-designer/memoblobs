// Stickman Neonstrike's twelve worlds. Each has its own sky (three bands of colour and a glow on the horizon), its own
// skyline built from 3D blocks with lit windows, the neon colour of the ground's edge and the holo panels, its weather,
// the colours of its enemy stickmen, its band (the music style, tempo and key), its bosses and its named places.
// 100 designed stages per world (1,200 in all); after that every remix stage picks a world, a mood and a boss by its
// own number.

export type RegionId = "grid" | "core" | "rain" | "dojo" | "dunes" | "frost" | "forge" | "sky" | "sewer" | "jungle" | "void" | "citadel";
export type Style = "synthwave" | "chip" | "darksynth" | "koto" | "desert" | "crystal" | "forge" | "dnb" | "dub" | "tribal" | "void" | "epic";
export type BossKind = "titan" | "warlord" | "twins" | "mech" | "wyrm";
export type Weather = "none" | "rain" | "snow" | "ash" | "petals" | "embers" | "spores" | "sand" | "glitch" | "data";
export type Skyline = "towers" | "server" | "rooftops" | "pagoda" | "refinery" | "lab" | "volcano" | "clouds" | "pipes" | "canopy" | "shards" | "spires";
export type Mood = "dusk" | "night" | "storm" | "dawn";

export interface Region {
  id: RegionId; name: string; blurb: string;
  /** sky top, middle and horizon, and the horizon glow */
  sky: [string, string, string, string];
  fog: string; ground: string; face: string; edge: string; accent: string;
  /** far skyline, near skyline, the lit windows */
  city: [string, string, string];
  skyline: Skyline; weather: Weather; stars: number;
  /** enemy stickmen: body and glow */
  foe: [string, string];
  band: { style: Style; bpm: number; root: number };
  bosses: BossKind[]; places: string[];
}

export const REGIONS: Region[] = [
  { id: "grid", name: "Neon Grid City", blurb: "Cyan towers and holo streets", sky: ["#06122E", "#0E3C78", "#2AA8E0", "#7AF4FF"], fog: "#1A5C9A", ground: "#16304E", face: "#0C1A30", edge: "#5AF0FF", accent: "#FF4AD8", city: ["#0E2A52", "#14406E", "#7AF4FF"], skyline: "towers", weather: "none", stars: 0.5, foe: ["#1A2A6A", "#5AF0FF"], band: { style: "synthwave", bpm: 112, root: 57 }, bosses: ["titan", "twins", "mech"], places: ["Holo Plaza", "Grid Avenue", "Skybridge 9", "Pulse Station", "Arc Tower", "Neon Market", "Byte Boulevard", "the Glass Atrium"] },
  { id: "core", name: "Data Core", blurb: "Server canyons and falling code", sky: ["#020E0A", "#063A2A", "#0E7A52", "#5AFFB0"], fog: "#0A4A34", ground: "#0E2E22", face: "#061A12", edge: "#4AFFB0", accent: "#E8FF5A", city: ["#062A1E", "#0A3E2C", "#6AFFC0"], skyline: "server", weather: "data", stars: 0.2, foe: ["#0E3A2A", "#E8FF5A"], band: { style: "chip", bpm: 138, root: 55 }, bosses: ["mech", "wyrm", "twins"], places: ["Rack Row 7", "the Cooling Halls", "Packet Bridge", "Kernel Gate", "Cache Vault", "Firewall Ridge", "the Root Node", "Fiber Falls"] },
  { id: "rain", name: "Rooftop Rain", blurb: "Wet rooftops under pink neon", sky: ["#0A0618", "#2A0E3E", "#6A1E6A", "#FF6AD8"], fog: "#3A1648", ground: "#2A1E36", face: "#140E1E", edge: "#FF4AD8", accent: "#4AE8FF", city: ["#1E1030", "#301848", "#FF8AE8"], skyline: "rooftops", weather: "rain", stars: 0, foe: ["#2A1440", "#FF4AD8"], band: { style: "darksynth", bpm: 100, root: 52 }, bosses: ["twins", "warlord", "titan"], places: ["Antenna Row", "the Water Towers", "Billboard Ledge", "Crane Top", "the Noodle Stalls", "Vent Alley", "Helipad 3", "Signal Spire"] },
  { id: "dojo", name: "Sakura Dojo", blurb: "Blossoms, pagodas and lanterns", sky: ["#1A0A2A", "#6A2A5A", "#E87A7A", "#FFD08A"], fog: "#8A4A6A", ground: "#3A2430", face: "#22141C", edge: "#FF8AB0", accent: "#FFD06A", city: ["#4A2440", "#6A2E4A", "#FFC07A"], skyline: "pagoda", weather: "petals", stars: 0.15, foe: ["#3A1A2A", "#FF8AB0"], band: { style: "koto", bpm: 96, root: 57 }, bosses: ["twins", "titan", "warlord"], places: ["the Lantern Steps", "Blossom Court", "Koi Bridge", "the Bell Tower", "Moon Gate", "Bamboo Yard", "the Shrine Path", "Crane Pavilion"] },
  { id: "dunes", name: "Solar Dunes", blurb: "A refinery in the golden sands", sky: ["#2A1206", "#8A3A10", "#E89A3A", "#FFE08A"], fog: "#A8642A", ground: "#5A3A1E", face: "#2E1E10", edge: "#FFC04A", accent: "#4AD8FF", city: ["#5A2E14", "#7A4420", "#FFD07A"], skyline: "refinery", weather: "sand", stars: 0, foe: ["#4A2A12", "#FFC04A"], band: { style: "desert", bpm: 104, root: 50 }, bosses: ["mech", "wyrm", "warlord"], places: ["Mirror Fields", "the Pipeline", "Dune Sea", "Pump Station 4", "the Sun Array", "Glass Canyon", "Oasis Gate", "the Drill Yards"] },
  { id: "frost", name: "Frost Lab", blurb: "Ice crystals and cryo tanks", sky: ["#06142A", "#1A4A7A", "#7AB8E8", "#E8FAFF"], fog: "#5A8AB8", ground: "#2A4058", face: "#16243A", edge: "#9AE8FF", accent: "#FFFFFF", city: ["#1A3456", "#284A70", "#C8F4FF"], skyline: "lab", weather: "snow", stars: 0.6, foe: ["#1A3050", "#9AE8FF"], band: { style: "crystal", bpm: 90, root: 54 }, bosses: ["titan", "mech", "wyrm"], places: ["Cryo Bay", "the Crystal Hall", "Glacier Wing", "Tank Row", "Polar Dome", "the Ice Bridge", "Aurora Deck", "Frost Vault"] },
  { id: "forge", name: "Magma Forge", blurb: "Lava rivers and roaring furnaces", sky: ["#140404", "#4A0E06", "#B83A10", "#FF9A3A"], fog: "#6A1E0A", ground: "#3A1A12", face: "#1E0C08", edge: "#FF6A2A", accent: "#FFD04A", city: ["#3A0E08", "#541A0E", "#FFA04A"], skyline: "volcano", weather: "embers", stars: 0, foe: ["#3A120A", "#FF8A3A"], band: { style: "forge", bpm: 148, root: 52 }, bosses: ["warlord", "titan", "mech"], places: ["the Slag Pits", "Anvil Bridge", "Furnace 6", "Cinder Walk", "the Smelter", "Obsidian Steps", "Magma Gate", "the Crucible"] },
  { id: "sky", name: "Sky Port", blurb: "Airships above a sea of clouds", sky: ["#0E2A6A", "#3A7AD8", "#9AD0FF", "#FFF0C0"], fog: "#8AB8E8", ground: "#3A4A6A", face: "#1E2840", edge: "#FFE07A", accent: "#5AF0FF", city: ["#5A7AAE", "#7A9AC8", "#FFF0B0"], skyline: "clouds", weather: "none", stars: 0, foe: ["#2A3A6A", "#FFE07A"], band: { style: "dnb", bpm: 172, root: 57 }, bosses: ["wyrm", "twins", "mech"], places: ["Dock 12", "the Zeppelin Pier", "Cloud Runway", "Gale Bridge", "the Hangar Rings", "Sunrise Deck", "Mast Point", "the Wind Gate"] },
  { id: "sewer", name: "Toxic Sewer", blurb: "Glowing sludge and rusty pipes", sky: ["#040A04", "#0E2A0E", "#2A5A14", "#9AFF3A"], fog: "#1E3A10", ground: "#22301A", face: "#10180C", edge: "#8AFF3A", accent: "#FF5ADA", city: ["#0E200C", "#183214", "#B0FF5A"], skyline: "pipes", weather: "spores", stars: 0, foe: ["#1A2A10", "#8AFF3A"], band: { style: "dub", bpm: 140, root: 49 }, bosses: ["wyrm", "warlord", "titan"], places: ["Sludge Falls", "the Valve Room", "Rust Tunnel", "Outflow 9", "the Grate Bridge", "Spore Hollow", "Pump Heart", "the Overflow"] },
  { id: "jungle", name: "Circuit Jungle", blurb: "Vines over buried machines", sky: ["#04140C", "#0E3A26", "#2A7A4A", "#B8FF8A"], fog: "#1E5A3A", ground: "#1E3A24", face: "#0E1E12", edge: "#5AFF8A", accent: "#FFB03A", city: ["#0E2E1A", "#164226", "#9AFFB0"], skyline: "canopy", weather: "spores", stars: 0.3, foe: ["#123A1E", "#FFB03A"], band: { style: "tribal", bpm: 118, root: 55 }, bosses: ["mech", "titan", "wyrm"], places: ["Vine Gate", "the Root Servers", "Firefly Glade", "Moss Relay", "Canopy Walk", "the Old Antenna", "Fern Crossing", "Temple Drive"] },
  { id: "void", name: "Void Rift", blurb: "Floating shards in a broken sky", sky: ["#06020E", "#1E0A3A", "#4A1A7A", "#D08AFF"], fog: "#2A1048", ground: "#24183A", face: "#120C1E", edge: "#B06AFF", accent: "#5AF0FF", city: ["#1A0E34", "#2A164A", "#E0A8FF"], skyline: "shards", weather: "glitch", stars: 0.9, foe: ["#1E1036", "#E0A8FF"], band: { style: "void", bpm: 84, root: 50 }, bosses: ["twins", "wyrm", "warlord"], places: ["the Fracture", "Echo Isle", "Null Bridge", "Shard Steps", "the Static Sea", "Rift Gate", "Mirror Drift", "the Last Light"] },
  { id: "citadel", name: "Crimson Citadel", blurb: "The warlords' red fortress", sky: ["#0E0204", "#3A060E", "#8A1220", "#FF5A4A"], fog: "#4A0A14", ground: "#2E1418", face: "#16080A", edge: "#FF3A4A", accent: "#FFD04A", city: ["#2A0A10", "#3E0E16", "#FF7A6A"], skyline: "spires", weather: "ash", stars: 0.2, foe: ["#2E0A10", "#FF3A4A"], band: { style: "epic", bpm: 128, root: 50 }, bosses: ["warlord", "titan", "twins"], places: ["the Iron Gate", "Banner Hall", "the War Room", "Throne Stairs", "Red Rampart", "the Armory", "Siege Court", "the Crown Spire"] },
];

export const STAGES_PER_REGION = 100;
export const DESIGNED_STAGES = REGIONS.length * STAGES_PER_REGION;
export function regionOf(id: RegionId) { return REGIONS.find((r) => r.id === id) ?? REGIONS[0]; }

/** a mood shifts the sky: dusk is warmer, night darker, a storm greyer with flashes, dawn paler */
export function moodSky(r: Region, m: Mood): [string, string, string, string] {
  const [a, b, c, d] = r.sky;
  if (m === "night") return [mix(a, "#000000", 0.4), mix(b, "#000000", 0.45), mix(c, "#000000", 0.35), d];
  if (m === "storm") return [mix(a, "#101418", 0.4), mix(b, "#2A3038", 0.45), mix(c, "#4A5058", 0.4), mix(d, "#B8C0D0", 0.3)];
  if (m === "dawn") return [mix(a, "#2A3A6A", 0.3), mix(b, "#8A7AB0", 0.25), mix(c, "#F0B8A0", 0.25), mix(d, "#FFF0D0", 0.3)];
  return r.sky;
}
export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
