// Throttle Isles — the twenty sky worlds. Each is a chain of floating islands with its own track (wood planks, sandstone,
// packed ice, neon glass, basalt, candy, mossy temple stone…), island rock and top, things growing on the islands, a
// sea below (clouds, ocean, lava, a city's lights, starfield), a deep backdrop (mountains, mesas, ice peaks, towers,
// a volcano…), one big landmark, its own sky, light and weather, ambience, hazards, a boss that hunts you on every tenth
// stage, and its band. Fifty stages per world (1,000 designed stages), then endless remixes that mix the worlds.

export type WorldId =
  | "meadow" | "mesa" | "frost" | "neon" | "lava" | "candy" | "jungle" | "cove" | "crystal" | "cloud"
  | "dunes" | "cyber" | "autumn" | "haunt" | "blossom" | "storm" | "toys" | "orbit" | "shroom" | "citadel";
export type TimeOfDay = "day" | "golden" | "dusk" | "night";
export type Weather = "clear" | "rain" | "snow" | "ash" | "embers" | "fireflies" | "sand" | "spores" | "petals" | "leaves" | "stars" | "sparkle";
export type Ambient = "wind" | "birds" | "gulls" | "crickets" | "city" | "lava" | "chimes" | "jungle" | "owl" | "thunder" | "hum" | "desert" | "ice" | "music";
export type Sea = "clouds" | "ocean" | "lava" | "city" | "void" | "sand" | "forest";
export type Backdrop = "hills" | "mesas" | "peaks" | "towers" | "volcano" | "candy" | "jungle" | "sea" | "crystals" | "castles" | "pyramids" | "circuit" | "autumn" | "spooky" | "pagodas" | "stormclouds" | "toys" | "planets" | "mushrooms" | "golden";
export type Landmark =
  | "windmill" | "balloons" | "icepeak" | "skytower" | "volcano" | "lollipop" | "templeface" | "galleon" | "geode" | "skycastle"
  | "pyramid" | "ringgate" | "bigtree" | "manor" | "pagoda" | "stormeye" | "robot" | "station" | "megashroom" | "citadel";
export type Deco = "tree" | "pine" | "palm" | "cactus" | "rock" | "crystal" | "lamp" | "mushroom" | "lollipop" | "pumpkin" | "grave" | "cherry" | "flag" | "barrel" | "antenna" | "icicle" | "toyblock" | "torch" | "statue" | "bush";
export type Hazard = "barrel" | "sweeper" | "piston" | "hammer" | "crumble" | "mover" | "fan" | "firebar" | "spikes" | "bomb" | "ice" | "mud" | "laser" | "rocks";
export type BossKind = "dragon" | "airship" | "golem" | "kraken" | "phoenix";

export interface World {
  id: WorldId; name: string; blurb: string; time: TimeOfDay;
  sky: { top: string; mid: string; bot: string; fog: string; sun: string; light: string };
  /** the track: plank colours (2–3 shades), the trim/edge, the underside, glowing lane marks */
  track: { a: string; b: string; c: string; edge: string; under: string; mark: string; slick: number };
  /** islands: rock, top, and what grows on them */
  island: { rock: string; rock2: string; top: string; top2: string };
  deco: Deco[];
  sea: Sea; seaColor: string;
  backdrop: { kind: Backdrop; a: string; b: string; c: string };
  landmark: Landmark; glow: string[];
  weather: Weather; ambient: Ambient[]; gravity: number;
  hazards: Hazard[];
  boss: { name: string; kind: BossKind; color: string; title: string };
  music: { styles: [string, string, string]; bpm: number; root: number };
  accent: string;
}

export const STAGES_PER_WORLD = 50;

export const WORLDS: World[] = [
  {
    id: "meadow", name: "Meadow Isles", blurb: "Grassy islands with windmills and waterfalls, plank roads strung between them at golden hour.", time: "golden",
    sky: { top: "#3C6FD0", mid: "#8CC4F0", bot: "#FFE0A8", fog: "#CFE4F0", sun: "#FFF0C0", light: "#FFF0D0" },
    track: { a: "#B07A44", b: "#C08A52", c: "#9A6A3A", edge: "#6A4A2A", under: "#5A3E24", mark: "#FFE08A", slick: 0 },
    island: { rock: "#7A6A5A", rock2: "#6A5A4A", top: "#5FB040", top2: "#4E9A36" },
    deco: ["tree", "bush", "flag", "rock", "tree", "barrel"], sea: "clouds", seaColor: "#F4F8FF",
    backdrop: { kind: "hills", a: "#6AA86A", b: "#4A7AB0", c: "#F4F8FF" }, landmark: "windmill", glow: ["#FFE08A"],
    weather: "leaves", ambient: ["birds", "wind"], gravity: 1, hazards: ["barrel", "sweeper", "crumble", "mover"],
    boss: { name: "Gale the Sky Dragon", kind: "dragon", color: "#4AA84A", title: "It nests in the windmill and hates engines" },
    music: { styles: ["M01", "M02", "M20"], bpm: 124, root: 60 }, accent: "#FFB627",
  },
  {
    id: "mesa", name: "Canyon Skyway", blurb: "Sandstone bridges over a red canyon, hot-air balloons drifting past the mesas.", time: "day",
    sky: { top: "#2A7AE0", mid: "#8AC8F0", bot: "#F4DCB0", fog: "#F0D4A8", sun: "#FFF8D8", light: "#FFF2D8" },
    track: { a: "#D8A06A", b: "#C88E5A", c: "#E0B07A", edge: "#8A4E2E", under: "#7A3E22", mark: "#FFF0C0", slick: 0 },
    island: { rock: "#C8603A", rock2: "#A84A2E", top: "#E8B07A", top2: "#D8A06A" },
    deco: ["cactus", "rock", "barrel", "cactus", "flag", "rock"], sea: "sand", seaColor: "#D8905A",
    backdrop: { kind: "mesas", a: "#C8603A", b: "#A84A2E", c: "#E8905A" }, landmark: "balloons", glow: ["#FF6A3A"],
    weather: "sand", ambient: ["desert", "wind"], gravity: 1, hazards: ["rocks", "barrel", "piston", "sweeper"],
    boss: { name: "Rustwing Airship", kind: "airship", color: "#8A5A3A", title: "Bandits of the canyon, bombs away" },
    music: { styles: ["M04", "M15", "M16"], bpm: 120, root: 57 }, accent: "#FF6A3A",
  },
  {
    id: "frost", name: "Frostpeak Pass", blurb: "Packed-ice roads between glacier islands under the aurora. Slippery.", time: "dusk",
    sky: { top: "#1A2A5A", mid: "#6A6AB0", bot: "#E8A0C0", fog: "#B8C0E0", sun: "#FFE0F0", light: "#D0DCFF" },
    track: { a: "#C8E4F4", b: "#B0D4EC", c: "#D8ECF8", edge: "#7AA8D0", under: "#5A88B0", mark: "#5AF0FF", slick: 0.6 },
    island: { rock: "#8AA8C8", rock2: "#6A88A8", top: "#F4F8FC", top2: "#E0ECF8" },
    deco: ["pine", "icicle", "rock", "pine", "flag", "crystal"], sea: "clouds", seaColor: "#D8E4F4",
    backdrop: { kind: "peaks", a: "#C8E0F4", b: "#8AB0D8", c: "#F4F8FC" }, landmark: "icepeak", glow: ["#5AF0FF", "#B08AFF"],
    weather: "snow", ambient: ["ice", "wind"], gravity: 1, hazards: ["ice", "crumble", "hammer", "rocks"],
    boss: { name: "Hailmaw", kind: "golem", color: "#7AC8E8", title: "A walking glacier that throws icebergs" },
    music: { styles: ["M13", "M10", "M18"], bpm: 116, root: 62 }, accent: "#5AF0FF",
  },
  {
    id: "neon", name: "Neon Overdrive", blurb: "Glass roads glowing over a city of a million lights. Midnight, always.", time: "night",
    sky: { top: "#0A0A26", mid: "#3A1A6A", bot: "#B0306A", fog: "#2A1446", sun: "#FFB0E0", light: "#B0A0FF" },
    track: { a: "#2A2A44", b: "#33334E", c: "#24243A", edge: "#FF3AD8", under: "#16162A", mark: "#3AF0FF", slick: 0 },
    island: { rock: "#2A2440", rock2: "#1E1A30", top: "#3A3456", top2: "#443E66" },
    deco: ["lamp", "antenna", "lamp", "flag", "barrel", "lamp"], sea: "city", seaColor: "#14102A",
    backdrop: { kind: "towers", a: "#1A1A3A", b: "#2A2050", c: "#FF3AD8" }, landmark: "skytower", glow: ["#FF3AD8", "#3AF0FF", "#FFD23F", "#7CFF4F"],
    weather: "rain", ambient: ["city", "hum"], gravity: 1, hazards: ["laser", "sweeper", "mover", "piston"],
    boss: { name: "Hexdrone Prime", kind: "airship", color: "#3A2A6A", title: "The city's security AI wants you off its roads" },
    music: { styles: ["M10", "M19", "M05"], bpm: 132, root: 58 }, accent: "#FF3AD8",
  },
  {
    id: "lava", name: "Lava Forge", blurb: "Basalt causeways over a sea of lava, the volcano roaring right behind you.", time: "dusk",
    sky: { top: "#1A0A0A", mid: "#6A1E14", bot: "#E8602A", fog: "#5A2A1E", sun: "#FFB06A", light: "#FFA070" },
    track: { a: "#3A2E2E", b: "#463838", c: "#2E2424", edge: "#FF6A1E", under: "#1E1414", mark: "#FF8A2A", slick: 0 },
    island: { rock: "#2E2424", rock2: "#3E2E2A", top: "#4A3A34", top2: "#5A4440" },
    deco: ["rock", "torch", "rock", "crystal", "barrel", "torch"], sea: "lava", seaColor: "#FF5A1E",
    backdrop: { kind: "volcano", a: "#2A1A1A", b: "#4A2A22", c: "#FF6A1E" }, landmark: "volcano", glow: ["#FF6A1E", "#FFD23F"],
    weather: "embers", ambient: ["lava", "thunder"], gravity: 1, hazards: ["firebar", "crumble", "rocks", "piston"],
    boss: { name: "Cinderwyrm", kind: "phoenix", color: "#E84A1E", title: "Born in the volcano, angry ever since" },
    music: { styles: ["M19", "M12", "M02"], bpm: 138, root: 55 }, accent: "#FF6A1E",
  },
  {
    id: "candy", name: "Candy Clouds", blurb: "Wafer roads and gumdrop islands in a cotton-candy sky. Sticky in places.", time: "day",
    sky: { top: "#7A9AFF", mid: "#FFB0E0", bot: "#FFE8F4", fog: "#FFD8EC", sun: "#FFFFF0", light: "#FFF0F8" },
    track: { a: "#F4C8A0", b: "#E8B888", c: "#FFD8B0", edge: "#FF6AA8", under: "#C8885A", mark: "#FFFFFF", slick: 0 },
    island: { rock: "#FF9AC8", rock2: "#E87AB0", top: "#FFF4FA", top2: "#B0F0E0" },
    deco: ["lollipop", "bush", "lollipop", "toyblock", "flag", "lollipop"], sea: "clouds", seaColor: "#FFE8F8",
    backdrop: { kind: "candy", a: "#FF9AC8", b: "#9AD8FF", c: "#FFE14A" }, landmark: "lollipop", glow: ["#FF6AA8", "#6AE8FF", "#FFE14A"],
    weather: "sparkle", ambient: ["chimes", "music"], gravity: 1, hazards: ["mud", "barrel", "mover", "hammer"],
    boss: { name: "Count Sugarfang", kind: "dragon", color: "#E86AA8", title: "Sweet tooth, sweeter breath, flaming sprinkles" },
    music: { styles: ["M18", "M05", "M06"], bpm: 128, root: 62 }, accent: "#FF6AA8",
  },
  {
    id: "jungle", name: "Temple Canopy", blurb: "Mossy temple stones high in a rainforest canopy, vines and ruins all around.", time: "golden",
    sky: { top: "#3A7AB0", mid: "#9AC8A0", bot: "#F0E0A0", fog: "#B8D0A8", sun: "#FFF0B0", light: "#FFF4C8" },
    track: { a: "#7A8A6A", b: "#6A7A5A", c: "#8A9A76", edge: "#4A6A3A", under: "#3A4A2E", mark: "#C8FF6A", slick: 0 },
    island: { rock: "#6A6A5A", rock2: "#5A5A4A", top: "#3E8A36", top2: "#2E7A2E" },
    deco: ["palm", "statue", "bush", "torch", "palm", "tree"], sea: "forest", seaColor: "#2E5A2A",
    backdrop: { kind: "jungle", a: "#2E5A2A", b: "#4A7A3A", c: "#8AC86A" }, landmark: "templeface", glow: ["#C8FF6A", "#FFB04A"],
    weather: "fireflies", ambient: ["jungle", "birds"], gravity: 1, hazards: ["rocks", "hammer", "crumble", "spikes"],
    boss: { name: "The Stone Idol", kind: "golem", color: "#7A8A6A", title: "The temple woke up. It wants its road back." },
    music: { styles: ["M16", "M14", "M08"], bpm: 118, root: 57 }, accent: "#C8FF6A",
  },
  {
    id: "cove", name: "Pirate Cove", blurb: "Rope bridges and dock planks between sea stacks, a galleon at anchor below.", time: "golden",
    sky: { top: "#2A5AB0", mid: "#F2A86E", bot: "#FFD9A0", fog: "#F0C8A0", sun: "#FFE6A8", light: "#FFD8A8" },
    track: { a: "#8A6A4A", b: "#7A5A3E", c: "#9A7A56", edge: "#4A3A2A", under: "#3A2E22", mark: "#FFD23F", slick: 0 },
    island: { rock: "#8A8478", rock2: "#6A6458", top: "#E8D8A0", top2: "#4EA040" },
    deco: ["palm", "barrel", "flag", "rock", "palm", "barrel"], sea: "ocean", seaColor: "#2A7AC8",
    backdrop: { kind: "sea", a: "#3A6A8A", b: "#2A4A6A", c: "#E8D8A0" }, landmark: "galleon", glow: ["#FFD23F", "#FF8A3A"],
    weather: "clear", ambient: ["gulls", "wind"], gravity: 1, hazards: ["barrel", "bomb", "sweeper", "mover"],
    boss: { name: "Captain Kraken", kind: "kraken", color: "#7A3A8A", title: "Eight arms, all of them grabbing your road" },
    music: { styles: ["M15", "M13", "M17"], bpm: 122, root: 60 }, accent: "#FFD23F",
  },
  {
    id: "crystal", name: "Crystal Caverns", blurb: "A world inside a giant geode: amethyst islands and roads of glowing crystal.", time: "night",
    sky: { top: "#140A2A", mid: "#3A1A5A", bot: "#7A3A9A", fog: "#2A1440", sun: "#E0B0FF", light: "#C8A8FF" },
    track: { a: "#5A3A8A", b: "#6A4A9A", c: "#4A2E7A", edge: "#C84AFF", under: "#2A1A4A", mark: "#3AF0FF", slick: 0.2 },
    island: { rock: "#3A2A5A", rock2: "#2E2048", top: "#6A4A9A", top2: "#8A5AB8" },
    deco: ["crystal", "crystal", "rock", "lamp", "crystal", "mushroom"], sea: "void", seaColor: "#100820",
    backdrop: { kind: "crystals", a: "#3A2A5A", b: "#5A3A8A", c: "#C84AFF" }, landmark: "geode", glow: ["#C84AFF", "#3AF0FF", "#FF6AD8"],
    weather: "sparkle", ambient: ["chimes", "hum"], gravity: 1, hazards: ["laser", "crumble", "piston", "spikes"],
    boss: { name: "The Shard Queen", kind: "phoenix", color: "#C84AFF", title: "Every crystal here is one of her children" },
    music: { styles: ["M09", "M20", "M10"], bpm: 120, root: 62 }, accent: "#C84AFF",
  },
  {
    id: "cloud", name: "Cloud Kingdom", blurb: "White marble roads between castles on the clouds, banners snapping in the wind.", time: "day",
    sky: { top: "#3A86E8", mid: "#A0D0F8", bot: "#F4F8FF", fog: "#E0EEF8", sun: "#FFFFF0", light: "#FFFFFF" },
    track: { a: "#E8E4DC", b: "#D8D4CC", c: "#F4F0E8", edge: "#D8A83A", under: "#A8A498", mark: "#FFD23F", slick: 0 },
    island: { rock: "#B8B4AC", rock2: "#A8A49C", top: "#F4F8FF", top2: "#E0ECF8" },
    deco: ["statue", "flag", "bush", "lamp", "flag", "tree"], sea: "clouds", seaColor: "#FFFFFF",
    backdrop: { kind: "castles", a: "#E8E4DC", b: "#8AA8D8", c: "#D8A83A" }, landmark: "skycastle", glow: ["#FFD23F", "#FFFFFF"],
    weather: "clear", ambient: ["wind", "chimes"], gravity: 1, hazards: ["hammer", "sweeper", "fan", "mover"],
    boss: { name: "Sir Thundercloud", kind: "golem", color: "#8A9AB8", title: "The kingdom's knight. Mistook you for an invader." },
    music: { styles: ["M13", "M17", "M01"], bpm: 120, root: 60 }, accent: "#D8A83A",
  },
  {
    id: "dunes", name: "Sandsea Pyramids", blurb: "Stone ramps over a sea of dunes, pyramids and obelisks on the horizon.", time: "golden",
    sky: { top: "#3A6AC8", mid: "#F0B07A", bot: "#FFE0A8", fog: "#F0D0A0", sun: "#FFE8B0", light: "#FFE0B0" },
    track: { a: "#E0BC80", b: "#D8B47A", c: "#E8C88A", edge: "#A8884E", under: "#8A6A3A", mark: "#3AE8FF", slick: 0 },
    island: { rock: "#C8A060", rock2: "#B8904E", top: "#F0D4A0", top2: "#E8C888" },
    deco: ["palm", "statue", "rock", "cactus", "torch", "palm"], sea: "sand", seaColor: "#E8C080",
    backdrop: { kind: "pyramids", a: "#E8C080", b: "#D8A860", c: "#C8904A" }, landmark: "pyramid", glow: ["#3AE8FF", "#FFD23F"],
    weather: "sand", ambient: ["desert", "wind"], gravity: 1, hazards: ["rocks", "spikes", "piston", "crumble"],
    boss: { name: "Pharaoh Scarabus", kind: "dragon", color: "#D8A83A", title: "A golden beetle the size of a pyramid" },
    music: { styles: ["M07", "M08", "M13"], bpm: 120, root: 62 }, accent: "#3AE8FF",
  },
  {
    id: "cyber", name: "Cyber Circuit", blurb: "Chrome rails and data highways looping round a ring gate in a digital sky.", time: "night",
    sky: { top: "#04101E", mid: "#0A2A4A", bot: "#1A6A8A", fog: "#0A1E30", sun: "#A0F8FF", light: "#A0D8FF" },
    track: { a: "#3A4A5A", b: "#46586A", c: "#2E3E4E", edge: "#3AF0FF", under: "#1A2430", mark: "#7CFF4F", slick: 0 },
    island: { rock: "#24303C", rock2: "#1A2430", top: "#3A4A5A", top2: "#4A5A6A" },
    deco: ["antenna", "lamp", "antenna", "toyblock", "lamp", "flag"], sea: "city", seaColor: "#061420",
    backdrop: { kind: "circuit", a: "#0A2A3A", b: "#1A3A4A", c: "#3AF0FF" }, landmark: "ringgate", glow: ["#3AF0FF", "#7CFF4F", "#FF3A8A"],
    weather: "stars", ambient: ["hum", "city"], gravity: 1, hazards: ["laser", "piston", "fan", "mover"],
    boss: { name: "Overclock", kind: "airship", color: "#2A4A6A", title: "The circuit's firewall, with missiles" },
    music: { styles: ["M11", "M10", "M19"], bpm: 140, root: 57 }, accent: "#3AF0FF",
  },
  {
    id: "autumn", name: "Maple Heights", blurb: "Leaf-strewn log roads through orange maples on islands above a misty valley.", time: "golden",
    sky: { top: "#3A5AB0", mid: "#E89A6A", bot: "#FFD8A0", fog: "#E8B88A", sun: "#FFE8B0", light: "#FFD8A8" },
    track: { a: "#8A5A32", b: "#9A6A3E", c: "#7A4E2A", edge: "#C8602A", under: "#4A3020", mark: "#FFD23F", slick: 0 },
    island: { rock: "#7A6A5A", rock2: "#6A5A4A", top: "#C8902A", top2: "#A87A2A" },
    deco: ["tree", "pumpkin", "bush", "tree", "barrel", "flag"], sea: "forest", seaColor: "#8A5A2A",
    backdrop: { kind: "autumn", a: "#C8602A", b: "#8A5A3A", c: "#E8A33A" }, landmark: "bigtree", glow: ["#FFB04A", "#FFD23F"],
    weather: "leaves", ambient: ["birds", "wind"], gravity: 1, hazards: ["barrel", "rocks", "hammer", "mud"],
    boss: { name: "Old Oakhorn", kind: "golem", color: "#8A5A32", title: "The oldest tree in the valley. Very grumpy." },
    music: { styles: ["M16", "M03", "M14"], bpm: 112, root: 60 }, accent: "#FFB04A",
  },
  {
    id: "haunt", name: "Hollow Hills", blurb: "Crooked roads past graves and a haunted manor under a giant moon.", time: "night",
    sky: { top: "#0A0A1E", mid: "#2A1E4A", bot: "#5A4A7A", fog: "#2A2240", sun: "#F4F0FF", light: "#B8A8FF" },
    track: { a: "#4A4256", b: "#3E3848", c: "#56506A", edge: "#8AFF6A", under: "#2A2432", mark: "#FFB04A", slick: 0 },
    island: { rock: "#3A3444", rock2: "#2E2A38", top: "#3A4A2E", top2: "#2E3E26" },
    deco: ["grave", "pumpkin", "grave", "lamp", "rock", "grave"], sea: "void", seaColor: "#14101E",
    backdrop: { kind: "spooky", a: "#1A1A30", b: "#2A2A44", c: "#FFB04A" }, landmark: "manor", glow: ["#FFB04A", "#8AFF6A"],
    weather: "fireflies", ambient: ["owl", "wind"], gravity: 1, hazards: ["hammer", "crumble", "sweeper", "spikes"],
    boss: { name: "The Headless Rider", kind: "phoenix", color: "#3A2A4A", title: "Wants a race. Doesn't play fair." },
    music: { styles: ["M18", "M13", "M04"], bpm: 114, root: 58 }, accent: "#8AFF6A",
  },
  {
    id: "blossom", name: "Blossom Peaks", blurb: "Red bridges and stone paths among cherry trees and pagodas on mountain tops.", time: "day",
    sky: { top: "#5A8AE8", mid: "#F0C8E0", bot: "#FFF0F4", fog: "#F4DCE8", sun: "#FFFFF0", light: "#FFF4F8" },
    track: { a: "#C8342E", b: "#B82E28", c: "#D8443A", edge: "#2A2A30", under: "#7A1E1A", mark: "#FFD23F", slick: 0 },
    island: { rock: "#8A867A", rock2: "#76726A", top: "#6AB04A", top2: "#FFB0C8" },
    deco: ["cherry", "torch", "statue", "cherry", "bush", "lamp"], sea: "clouds", seaColor: "#FFF0F4",
    backdrop: { kind: "pagodas", a: "#8A7A9A", b: "#6A5A7A", c: "#FFB0C8" }, landmark: "pagoda", glow: ["#FF5A3A", "#FFD27A"],
    weather: "petals", ambient: ["chimes", "wind"], gravity: 1, hazards: ["hammer", "sweeper", "crumble", "fan"],
    boss: { name: "Jade Serpent", kind: "dragon", color: "#3AA87A", title: "Guardian of the peaks, coiled round the pagoda" },
    music: { styles: ["M08", "M13", "M06"], bpm: 120, root: 62 }, accent: "#FF5A3A",
  },
  {
    id: "storm", name: "Storm Fortress", blurb: "Iron roads through a thunderstorm, lightning striking the fortress spires.", time: "dusk",
    sky: { top: "#141A2A", mid: "#3A4A6A", bot: "#6A7A9A", fog: "#3A4458", sun: "#C8D8FF", light: "#A8B8E8" },
    track: { a: "#5A5E66", b: "#4E5258", c: "#666A72", edge: "#FFD23F", under: "#2E3238", mark: "#9AE8FF", slick: 0.15 },
    island: { rock: "#4A4E58", rock2: "#3A3E48", top: "#5A6A5A", top2: "#4A5A4A" },
    deco: ["antenna", "rock", "flag", "torch", "antenna", "rock"], sea: "void", seaColor: "#1A1E2A",
    backdrop: { kind: "stormclouds", a: "#2A3040", b: "#3A4458", c: "#9AE8FF" }, landmark: "stormeye", glow: ["#9AE8FF", "#FFD23F"],
    weather: "rain", ambient: ["thunder", "wind"], gravity: 1, hazards: ["fan", "laser", "hammer", "bomb"],
    boss: { name: "Voltrex", kind: "phoenix", color: "#4A6AA8", title: "A storm with wings and a grudge" },
    music: { styles: ["M12", "M11", "M13"], bpm: 136, root: 55 }, accent: "#9AE8FF",
  },
  {
    id: "toys", name: "Toybox Towers", blurb: "Building-block roads through a giant playroom: toy trains, rubber ducks, a wind-up robot.", time: "day",
    sky: { top: "#4A8AE8", mid: "#A0D0F8", bot: "#FFF4E0", fog: "#E8F0F8", sun: "#FFFFF0", light: "#FFFFFF" },
    track: { a: "#E8343A", b: "#3A6FD0", c: "#FFD23F", edge: "#3E9A3A", under: "#2A2A30", mark: "#FFFFFF", slick: 0 },
    island: { rock: "#3A6FD0", rock2: "#2E5AB0", top: "#7CC84A", top2: "#FFD23F" },
    deco: ["toyblock", "toyblock", "lollipop", "flag", "barrel", "toyblock"], sea: "clouds", seaColor: "#F4F8FF",
    backdrop: { kind: "toys", a: "#E8343A", b: "#3A6FD0", c: "#FFD23F" }, landmark: "robot", glow: ["#FFD23F", "#FF3A8A", "#3AF0FF"],
    weather: "clear", ambient: ["music", "chimes"], gravity: 1, hazards: ["mover", "piston", "barrel", "hammer"],
    boss: { name: "Major Windup", kind: "golem", color: "#C8CCD8", title: "The playroom's tin general, fully wound" },
    music: { styles: ["M09", "M18", "M01"], bpm: 130, root: 60 }, accent: "#FFD23F",
  },
  {
    id: "orbit", name: "Orbit Station", blurb: "Metal gantries around a space station, the Earth turning below. Low gravity — huge jumps.", time: "night",
    sky: { top: "#02020A", mid: "#0A0A1E", bot: "#1E1E3A", fog: "#0E0E22", sun: "#FFFFFF", light: "#D8E0FF" },
    track: { a: "#B8BCC8", b: "#A8ACB8", c: "#C8CCD8", edge: "#3AF0FF", under: "#5A5E6A", mark: "#FF3A8A", slick: 0 },
    island: { rock: "#7A7A84", rock2: "#5A5A66", top: "#9A9AA4", top2: "#8A8A94" },
    deco: ["antenna", "lamp", "toyblock", "antenna", "crystal", "lamp"], sea: "void", seaColor: "#04040E",
    backdrop: { kind: "planets", a: "#7A7A84", b: "#5A5A66", c: "#3AF0FF" }, landmark: "station", glow: ["#3AF0FF", "#B08AFF", "#FF3A8A"],
    weather: "stars", ambient: ["hum"], gravity: 0.55, hazards: ["laser", "mover", "rocks", "fan"],
    boss: { name: "The Void Leviathan", kind: "kraken", color: "#5A4AA8", title: "It swims between the stars. It found your road." },
    music: { styles: ["M10", "M05", "M09"], bpm: 128, root: 58 }, accent: "#3AF0FF",
  },
  {
    id: "shroom", name: "Glowshroom Wilds", blurb: "Roads over giant glowing mushrooms in a twilight forest full of spores.", time: "dusk",
    sky: { top: "#1A1440", mid: "#4A2A6A", bot: "#8A5A9A", fog: "#3A2A50", sun: "#FFD0FF", light: "#D8C0FF" },
    track: { a: "#6A4A3A", b: "#7A5A44", c: "#5A3E30", edge: "#7CFF4F", under: "#3A2A22", mark: "#FF6AD8", slick: 0 },
    island: { rock: "#4A3A3A", rock2: "#3A2E2E", top: "#4A7A4A", top2: "#3A6A3A" },
    deco: ["mushroom", "mushroom", "bush", "lamp", "mushroom", "crystal"], sea: "forest", seaColor: "#1E2A1E",
    backdrop: { kind: "mushrooms", a: "#4A2A5A", b: "#2E5A3A", c: "#7CFF4F" }, landmark: "megashroom", glow: ["#7CFF4F", "#FF6AD8", "#3AF0FF"],
    weather: "spores", ambient: ["crickets", "hum"], gravity: 1, hazards: ["mud", "bomb", "crumble", "fan"],
    boss: { name: "Mother Morel", kind: "kraken", color: "#8A3A8A", title: "The forest's heart, and it bites" },
    music: { styles: ["M14", "M20", "M03"], bpm: 116, root: 57 }, accent: "#7CFF4F",
  },
  {
    id: "citadel", name: "Sky Citadel", blurb: "Golden roads to the highest city in the sky, where the sun never quite sets.", time: "golden",
    sky: { top: "#2A3A9A", mid: "#E8906A", bot: "#FFD8A0", fog: "#E8B890", sun: "#FFE8B0", light: "#FFD8A8" },
    track: { a: "#D8A83A", b: "#C8982E", c: "#E8B84A", edge: "#F4F0E6", under: "#8A6A2A", mark: "#FFFFFF", slick: 0 },
    island: { rock: "#C8C0B0", rock2: "#B0A898", top: "#F4F0E6", top2: "#D8D0C0" },
    deco: ["statue", "flag", "torch", "lamp", "statue", "flag"], sea: "clouds", seaColor: "#FFE8C8",
    backdrop: { kind: "golden", a: "#E8D8B0", b: "#C8A870", c: "#FFD23F" }, landmark: "citadel", glow: ["#FFD23F", "#FFFFFF"],
    weather: "sparkle", ambient: ["chimes", "wind"], gravity: 1, hazards: ["laser", "hammer", "sweeper", "piston", "crumble", "fan"],
    boss: { name: "Auric the Sun Drake", kind: "dragon", color: "#E8B84A", title: "Keeper of the citadel. The last ride." },
    music: { styles: ["M13", "M02", "M17"], bpm: 126, root: 60 }, accent: "#FFD23F",
  },
];

export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
const BY_ID = new Map(WORLDS.map((w) => [w.id, w] as const));
export const worldOf = (id: WorldId) => BY_ID.get(id) ?? WORLDS[0];
export const worldIndexOf = (stage: number) => Math.min(WORLDS.length - 1, Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
