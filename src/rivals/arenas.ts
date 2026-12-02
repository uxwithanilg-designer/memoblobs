// Blockshot Rivals — the twenty arenas of the Blockshot League. Every arena is a real venue: a walled block battlefield
// 84 m across (streets and plazas, a boardwalk, a blueprint lab, a desert outpost, a snow fort, a container harbour,
// jungle ruins, a cherry-blossom dojo, a lava forge, a neon downtown at night, a pirate cove, islands in the sky, a
// spooky hollow, crystal mines, a clockwork factory, a moonbase, a castle courtyard, a canyon speedway, an aurora peak
// and the Void Colosseum), built in its own style with buildings you can climb, ringed by stands packed with a pixel
// crowd, floodlights and giant screens, and beyond that the arena's own landscape: a city skyline, the sea, dunes,
// mountains, jungle, mesas or the Moon — under its own sky, weather and music. Each arena hosts fifty match nights and
// is the home ground of one rival crew. After 1,000 stages the remix nights never end.
import type { CrewId } from "./crews";

export type ArenaId =
  | "plaza" | "boardwalk" | "lab" | "dunes" | "frostfort" | "harbor" | "jungle" | "dojo" | "forge" | "downtown"
  | "cove" | "skyisles" | "hollow" | "mines" | "factory" | "moonbase" | "castle" | "canyon" | "aurora" | "colosseum";
export type TimeOfDay = "day" | "golden" | "dusk" | "night";
export type Weather = "clear" | "rain" | "snow" | "ash" | "embers" | "fireflies" | "sand" | "spores" | "petals" | "mist" | "leaves" | "sparkles" | "confetti";
export type Ambient = "crowd" | "city" | "wind" | "gulls" | "waves" | "birds" | "jungle" | "lava" | "drip" | "hum" | "owl" | "ice" | "desert" | "space" | "gears" | "chimes";
export type Shape = "hills" | "mountains" | "dunes" | "canyon" | "cave" | "islands" | "cliffs" | "spikes" | "city";
export type Landmark =
  | "clocktower" | "ferris" | "antenna" | "pyramid" | "icecastle" | "lighthouse" | "ziggurat" | "pagoda" | "fortress" | "neontower"
  | "ship" | "skytemple" | "manor" | "geode" | "gearworks" | "rocket" | "keep" | "arch" | "icetree" | "riftgate";
export type FloorStyle = "grass" | "concrete" | "sand" | "snow" | "plate" | "wood" | "grid" | "stone" | "tile" | "moon";
export type Layout = "city" | "yard" | "ruins" | "fort" | "lab" | "temple" | "deck" | "station" | "village";
export type PropKind =
  | "oak" | "birch" | "pine" | "palm" | "jungle" | "cactus" | "mushroom" | "cherry" | "deadtree" | "rock" | "crate" | "barrel" | "pumpkin"
  | "tomb" | "crystal" | "coral" | "anchor" | "gears" | "icespike" | "lavarock" | "bush" | "lamp" | "lantern" | "statue" | "cannon";

export interface Arena {
  id: ArenaId; name: string; blurb: string; time: TimeOfDay;
  sky: { top: string; mid: string; bot: string; fog: string; sun: string; light: string };
  /** the floor blocks (a few shades), their sides, the lane paint / paths, small decorations */
  ground: [string, string, string]; dirt: string; path: string; flowers: string[]; floor: FloorStyle;
  /** the land round the venue */
  land: { shape: Shape; top: [string, string]; side: [string, string]; deep: string; snow?: string; water?: string; lava?: boolean; height: number };
  trees: PropKind[]; decor: PropKind[];
  /** how the arena's buildings are laid out and painted */
  layout: Layout; build: { wall: string; wall2: string; trim: string; roof: string; glass: string; neon: string[] };
  landmark: Landmark; glow: string[]; weather: Weather; ambient: Ambient[]; gravity: number;
  crowd: string[]; crew: CrewId; houses: boolean; islands: number;
  music: { styles: [string, string, string]; bpm: number; root: number };
  accent: string;
}

export const STAGES_PER_ARENA = 50;

export const ARENAS: Arena[] = [
  {
    id: "plaza", name: "Blockport Plaza", blurb: "A sunny city square of shops, rooftops and alleys, the clock tower watching over the opening night of the League.", time: "day",
    sky: { top: "#3A86E8", mid: "#8CC8F4", bot: "#E4F2FA", fog: "#CCE4F4", sun: "#FFF8D8", light: "#FFF6E4" },
    ground: ["#B8BCC4", "#C4C8D0", "#ACB0B8"], dirt: "#8A8E96", path: "#F4F4F4", flowers: ["#5DB83A", "#FF5A6A"], floor: "concrete",
    land: { shape: "city", top: ["#8A8E96", "#7A7E86"], side: ["#9A9EA6", "#8A8E96"], deep: "#6A6E76", height: 40 },
    trees: ["oak", "birch"], decor: ["crate", "barrel", "lamp", "oak", "crate"],
    layout: "city", build: { wall: "#E8D8C0", wall2: "#C8A880", trim: "#8A5A3A", roof: "#B84A2E", glass: "#9AD0F0", neon: ["#FFD23F", "#3AF0FF"] },
    landmark: "clocktower", glow: ["#FFD27A", "#FFF0B0"], weather: "confetti", ambient: ["crowd", "city", "birds"], gravity: 1,
    crowd: ["#2E8CF0", "#8A3AD8", "#FFD23F", "#F4F4F4"], crew: "kings", houses: false, islands: 0,
    music: { styles: ["M10", "M02", "M16"], bpm: 128, root: 60 }, accent: "#FFD23F",
  },
  {
    id: "boardwalk", name: "Sunny Boardwalk", blurb: "Wooden piers over the sea, beach huts and a Ferris wheel turning in the golden hour.", time: "golden",
    sky: { top: "#3A5AC8", mid: "#F2A86E", bot: "#FFDCA0", fog: "#F4C89A", sun: "#FFE6A8", light: "#FFD8A4" },
    ground: ["#C8A070", "#B8905E", "#D4AC7A"], dirt: "#8A6040", path: "#F4E8D0", flowers: ["#FFFFFF", "#FF8AC8"], floor: "wood",
    land: { shape: "islands", top: ["#F0D8A0", "#E8CC8A"], side: ["#D8B470", "#C8A060"], deep: "#B89050", water: "#3A9AD8", height: 8 },
    trees: ["palm", "palm", "bush"], decor: ["crate", "barrel", "palm", "lamp", "anchor"],
    layout: "deck", build: { wall: "#F4E8D8", wall2: "#FF8AC8", trim: "#3AB8D8", roof: "#FF6A5A", glass: "#BFF4FF", neon: ["#FF8AC8", "#8AF0D0"] },
    landmark: "ferris", glow: ["#FFD27A", "#FF8AC8"], weather: "clear", ambient: ["crowd", "gulls", "waves"], gravity: 1,
    crowd: ["#FF8AC8", "#8AF0D0", "#FFE84A", "#F4F4F4"], crew: "candy", houses: false, islands: 0,
    music: { styles: ["M16", "M03", "M08"], bpm: 124, root: 62 }, accent: "#FF8AC8",
  },
  {
    id: "lab", name: "Gridline Lab", blurb: "A blueprint world inside the League's test lab: blue blocks, white grid lines and buildings drawn in chalk.", time: "day",
    sky: { top: "#1E4A9A", mid: "#5A8AD8", bot: "#BCD8F4", fog: "#8AB0E0", sun: "#FFFFFF", light: "#F0F6FF" },
    ground: ["#2E6AC8", "#3474D0", "#2A62BC"], dirt: "#1E4A9A", path: "#F4F8FF", flowers: ["#F4F8FF"], floor: "grid",
    land: { shape: "city", top: ["#2E6AC8", "#2A62BC"], side: ["#3A7AD8", "#2E6AC8"], deep: "#1E4A9A", height: 46 },
    trees: [], decor: ["crate", "crate", "barrel"],
    layout: "lab", build: { wall: "#3A7AD8", wall2: "#2E6AC8", trim: "#F4F8FF", roof: "#5A9AE8", glass: "#BFE8FF", neon: ["#F4F8FF", "#3AF0FF"] },
    landmark: "antenna", glow: ["#F4F8FF", "#3AF0FF"], weather: "sparkles", ambient: ["crowd", "hum"], gravity: 1,
    crowd: ["#F4F8FF", "#3AF0FF", "#FF4AD8", "#2E6AC8"], crew: "ghosts", houses: false, islands: 0,
    music: { styles: ["M11", "M19", "M04"], bpm: 134, root: 57 }, accent: "#3AF0FF",
  },
  {
    id: "dunes", name: "Dune Outpost", blurb: "A sandstone outpost in the dunes, its walls cracked by a hundred sandstorms, a pyramid on the horizon.", time: "day",
    sky: { top: "#3A8AD8", mid: "#A0CCE8", bot: "#F4E2B4", fog: "#F0DCA8", sun: "#FFFBE0", light: "#FFF2CC" },
    ground: ["#E8CC8A", "#F0D49A", "#DCBE7E"], dirt: "#D0A860", path: "#C89A58", flowers: ["#3E9A3A"], floor: "sand",
    land: { shape: "dunes", top: ["#E8CC8A", "#DCBC78"], side: ["#D8B470", "#C8A060"], deep: "#C09048", height: 12 },
    trees: ["cactus", "palm"], decor: ["cactus", "barrel", "crate", "rock", "statue"],
    layout: "ruins", build: { wall: "#E0C080", wall2: "#C8A060", trim: "#8A6A3A", roof: "#D8B070", glass: "#3A3A44", neon: ["#FFD23F", "#FF4A3A"] },
    landmark: "pyramid", glow: ["#FFD23F", "#3AE8FF"], weather: "sand", ambient: ["crowd", "desert", "wind"], gravity: 1,
    crowd: ["#D8B470", "#FF4A3A", "#F4F4F4", "#6A4A2A"], crew: "scorpions", houses: false, islands: 0,
    music: { styles: ["M07", "M08", "M15"], bpm: 126, root: 62 }, accent: "#FFC23A",
  },
  {
    id: "frostfort", name: "Frostbite Fort", blurb: "An ice fortress high in the mountains: snow walls, frozen towers and a storm rolling over the peaks.", time: "day",
    sky: { top: "#4A7AC8", mid: "#A8C8E8", bot: "#E8F0F8", fog: "#D8E6F4", sun: "#FFFFFF", light: "#EAF2FF" },
    ground: ["#EEF4FA", "#E4ECF4", "#F6FAFE"], dirt: "#A8B8C8", path: "#9AD4F0", flowers: ["#9AD4F0"], floor: "snow",
    land: { shape: "mountains", top: ["#EEF4FA", "#E0E8F0"], side: ["#8A96A4", "#7A8694"], deep: "#6A7684", snow: "#FFFFFF", height: 30 },
    trees: ["pine", "pine", "icespike"], decor: ["crate", "icespike", "pine", "rock", "barrel"],
    layout: "fort", build: { wall: "#DCEAF6", wall2: "#B8D4EC", trim: "#6A8AA8", roof: "#F4F8FC", glass: "#8AD8FF", neon: ["#8AD8FF", "#FFFFFF"] },
    landmark: "icecastle", glow: ["#8AD8FF", "#FFFFFF"], weather: "snow", ambient: ["crowd", "wind", "ice"], gravity: 1,
    crowd: ["#E8F4FF", "#3A7AC8", "#8AD8FF", "#2A2A34"], crew: "wolves", houses: false, islands: 0,
    music: { styles: ["M13", "M10", "M18"], bpm: 122, root: 62 }, accent: "#8AD8FF",
  },
  {
    id: "harbor", name: "Harbor Yard", blurb: "Stacks of shipping containers on a busy dock, cranes swinging overhead and a lighthouse out at sea.", time: "golden",
    sky: { top: "#2A5AB8", mid: "#E8A86A", bot: "#FFD8A0", fog: "#E8C090", sun: "#FFE0A0", light: "#FFD8A4" },
    ground: ["#8A8E96", "#7E828A", "#969AA2"], dirt: "#5A5E66", path: "#FFD23F", flowers: ["#5A5E66"], floor: "concrete",
    land: { shape: "cliffs", top: ["#7A7E86", "#6A6E76"], side: ["#8A8E96", "#7A7E86"], deep: "#5A5E66", water: "#2A7AB8", height: 10 },
    trees: ["rock"], decor: ["crate", "barrel", "anchor", "crate", "lamp"],
    layout: "yard", build: { wall: "#C84A3A", wall2: "#2A7AB8", trim: "#F4F4F4", roof: "#5A5E66", glass: "#9AD0F0", neon: ["#FFD23F", "#FF6A5A"] },
    landmark: "lighthouse", glow: ["#FFF0B0", "#FF6A5A"], weather: "clear", ambient: ["crowd", "gulls", "waves"], gravity: 1,
    crowd: ["#2AB8C8", "#FF6A5A", "#F4F4F4", "#FFD23F"], crew: "sharks", houses: false, islands: 0,
    music: { styles: ["M05", "M20", "M02"], bpm: 128, root: 60 }, accent: "#2AD8E8",
  },
  {
    id: "jungle", name: "Jungle Ruins", blurb: "Mossy temple steps and broken pillars in a steaming jungle at dusk, a ziggurat rising out of the trees.", time: "dusk",
    sky: { top: "#1E3A5A", mid: "#C86A5A", bot: "#F0A070", fog: "#5A7A5A", sun: "#FFC08A", light: "#FFC0A0" },
    ground: ["#3E9A2E", "#48A836", "#368A28"], dirt: "#6A4A2E", path: "#8A7A5A", flowers: ["#FF3A8A", "#FFD23F"], floor: "grass",
    land: { shape: "hills", top: ["#2E8A26", "#3A9A2E"], side: ["#6A4A2E", "#5A3E26"], deep: "#5A5A50", height: 22 },
    trees: ["jungle", "jungle", "palm"], decor: ["jungle", "rock", "statue", "bush", "lantern"],
    layout: "temple", build: { wall: "#8A9A7A", wall2: "#6A7A5A", trim: "#4A5A3A", roof: "#5A8A3A", glass: "#2A3A2A", neon: ["#FFD23F", "#3EE88A"] },
    landmark: "ziggurat", glow: ["#FFD23F", "#3EE88A"], weather: "fireflies", ambient: ["crowd", "jungle", "birds"], gravity: 1,
    crowd: ["#5A8A2A", "#E8C040", "#FF8A2A", "#F4F4F4"], crew: "jaguars", houses: false, islands: 0,
    music: { styles: ["M14", "M08", "M03"], bpm: 122, root: 57 }, accent: "#3EE88A",
  },
  {
    id: "dojo", name: "Cherry Dojo", blurb: "A courtyard of dojos and paper lanterns under falling cherry petals, a pagoda on the hill.", time: "golden",
    sky: { top: "#5A6AD0", mid: "#F2B0B8", bot: "#FFE0D8", fog: "#F4CCD0", sun: "#FFF0D8", light: "#FFE8E0" },
    ground: ["#7AC048", "#88CC52", "#6EB03E"], dirt: "#8A6040", path: "#E8D8B8", flowers: ["#FFB0C8", "#FFFFFF"], floor: "stone",
    land: { shape: "hills", top: ["#7AC048", "#6AAE3C"], side: ["#8A6040", "#7A5436"], deep: "#7A7A80", height: 18 },
    trees: ["cherry", "cherry", "pine"], decor: ["cherry", "lantern", "rock", "statue", "bush"],
    layout: "village", build: { wall: "#F4ECD8", wall2: "#C8342E", trim: "#3A2A22", roof: "#3A3A48", glass: "#FFE8C8", neon: ["#FF6A5A", "#FFD27A"] },
    landmark: "pagoda", glow: ["#FF6A5A", "#FFD27A"], weather: "petals", ambient: ["crowd", "chimes", "birds"], gravity: 1,
    crowd: ["#FF7A2A", "#5A2A6A", "#FFD23F", "#F4F4F4"], crew: "ronin", houses: true, islands: 0,
    music: { styles: ["M08", "M13", "M06"], bpm: 124, root: 62 }, accent: "#FF7AB0",
  },
  {
    id: "forge", name: "Lava Forge", blurb: "A foundry of black stone over rivers of lava, chains, crucibles and a fortress glowing on the ridge.", time: "night",
    sky: { top: "#1A0A0A", mid: "#5A1A12", bot: "#C84A1E", fog: "#3A1A14", sun: "#FF8A3A", light: "#FFB08A" },
    ground: ["#3A2A28", "#463230", "#2E2220"], dirt: "#1E1414", path: "#FF6A1E", flowers: ["#FF6A1E"], floor: "stone",
    land: { shape: "canyon", top: ["#2E2220", "#3A2A28"], side: ["#2A1E1C", "#1E1414"], deep: "#140E0E", lava: true, height: 24 },
    trees: ["lavarock", "deadtree"], decor: ["lavarock", "barrel", "crate", "gears", "lavarock"],
    layout: "fort", build: { wall: "#3A2E2C", wall2: "#2A201E", trim: "#FF6A1E", roof: "#4A3A36", glass: "#FF8A2A", neon: ["#FF6A1E", "#FFB03A"] },
    landmark: "fortress", glow: ["#FF6A1E", "#FFB03A"], weather: "embers", ambient: ["crowd", "lava", "hum"], gravity: 1,
    crowd: ["#FF5A1E", "#2A1E1E", "#FFB03A", "#8A3A2A"], crew: "lords", houses: false, islands: 0,
    music: { styles: ["M19", "M12", "M02"], bpm: 140, root: 55 }, accent: "#FF6A1E",
  },
  {
    id: "downtown", name: "Neon Downtown", blurb: "Rain-slick streets under a forest of neon signs and glass towers, the League's biggest night game.", time: "night",
    sky: { top: "#0A0A22", mid: "#2A1A4A", bot: "#6A2A6A", fog: "#2A1A3A", sun: "#E8EEFF", light: "#C8B8FF" },
    ground: ["#3A3A48", "#44444F", "#34343F"], dirt: "#22222A", path: "#FF4AD8", flowers: ["#3AF0FF"], floor: "tile",
    land: { shape: "city", top: ["#2A2A34", "#22222A"], side: ["#34343F", "#2A2A34"], deep: "#1A1A22", height: 70 },
    trees: [], decor: ["crate", "barrel", "lamp", "crate"],
    layout: "city", build: { wall: "#3A3A4A", wall2: "#2A2A3A", trim: "#FF4AD8", roof: "#22222C", glass: "#3AF0FF", neon: ["#FF4AD8", "#3AF0FF", "#B8FF3A", "#FFD23F"] },
    landmark: "neontower", glow: ["#FF4AD8", "#3AF0FF"], weather: "rain", ambient: ["crowd", "city"], gravity: 1,
    crowd: ["#2EE86A", "#B8FF3A", "#FF4AD8", "#3AF0FF"], crew: "vipers", houses: false, islands: 0,
    music: { styles: ["M11", "M12", "M19"], bpm: 132, root: 56 }, accent: "#FF4AD8",
  },
  {
    id: "cove", name: "Pirate Cove", blurb: "A smugglers' cove of docks and shacks, a pirate galleon at anchor and treasure in the sand.", time: "dusk",
    sky: { top: "#2A2A5A", mid: "#C86A5A", bot: "#FFB07A", fog: "#7A5A6A", sun: "#FFC08A", light: "#FFC8A0" },
    ground: ["#E8D4A0", "#DCC890", "#F0DCAA"], dirt: "#B89A60", path: "#8A6A42", flowers: ["#3E9A3A"], floor: "sand",
    land: { shape: "islands", top: ["#E8D4A0", "#DCC890"], side: ["#C8A870", "#B89A60"], deep: "#8A7A5A", water: "#2A6AA8", height: 10 },
    trees: ["palm", "palm"], decor: ["barrel", "crate", "cannon", "palm", "anchor"],
    layout: "deck", build: { wall: "#8A5A32", wall2: "#6A4426", trim: "#C8A070", roof: "#5A3A22", glass: "#FFD88A", neon: ["#FFD23F", "#FF8A2A"] },
    landmark: "ship", glow: ["#FFD88A", "#FFB04A"], weather: "clear", ambient: ["crowd", "waves", "gulls"], gravity: 1,
    crowd: ["#E8343A", "#1E1E28", "#FFD23F", "#F4F4F4"], crew: "pirates", houses: false, islands: 0,
    music: { styles: ["M04", "M15", "M05"], bpm: 126, root: 57 }, accent: "#FFB04A",
  },
  {
    id: "skyisles", name: "Sky Islands", blurb: "An arena bolted to a floating island above the clouds, waterfalls pouring off the edges and a temple in the sky.", time: "day",
    sky: { top: "#2A7AE8", mid: "#7AC0F4", bot: "#E0F2FF", fog: "#CDE8FA", sun: "#FFFFFF", light: "#F4FAFF" },
    ground: ["#6AC84A", "#78D454", "#5EB83E"], dirt: "#8A6040", path: "#F4F4F4", flowers: ["#FFD23F", "#F4F4FF"], floor: "grass",
    land: { shape: "islands", top: ["#6AC84A", "#5EB83E"], side: ["#8A6040", "#7A5436"], deep: "#6A6A70", height: 14 },
    trees: ["oak", "birch"], decor: ["crate", "oak", "rock", "lamp", "statue"],
    layout: "station", build: { wall: "#F4F4F8", wall2: "#FFD23F", trim: "#1E2A5A", roof: "#3A6AC8", glass: "#BFE8FF", neon: ["#FFD23F", "#9AE8FF"] },
    landmark: "skytemple", glow: ["#FFD23F", "#9AE8FF"], weather: "clear", ambient: ["crowd", "wind", "birds"], gravity: 0.85,
    crowd: ["#FFD23F", "#1E2A5A", "#9AE8FF", "#F4F4F4"], crew: "bolts", houses: false, islands: 9,
    music: { styles: ["M02", "M10", "M17"], bpm: 130, root: 59 }, accent: "#FFD23F",
  },
  {
    id: "hollow", name: "Spooky Hollow", blurb: "A graveyard town of crooked houses and jack-o'-lanterns under a huge moon, the haunted manor up on the hill.", time: "night",
    sky: { top: "#0A0A1E", mid: "#2A1A3A", bot: "#5A3A4A", fog: "#2A1E2E", sun: "#FFF0C8", light: "#C8B8E8" },
    ground: ["#3A4A2A", "#44542E", "#323F24"], dirt: "#2A2018", path: "#6A5A4A", flowers: ["#E8742A", "#7CFF4F"], floor: "grass",
    land: { shape: "hills", top: ["#2E3A22", "#3A4A2A"], side: ["#2A2018", "#221A14"], deep: "#2A2A30", height: 18 },
    trees: ["deadtree", "deadtree", "pine"], decor: ["pumpkin", "tomb", "deadtree", "lantern", "pumpkin"],
    layout: "village", build: { wall: "#5A4A5A", wall2: "#3A2E3A", trim: "#E8742A", roof: "#2A2230", glass: "#FFB04A", neon: ["#E8742A", "#7CFF4F"] },
    landmark: "manor", glow: ["#FFB04A", "#7CFF4F"], weather: "mist", ambient: ["crowd", "owl", "wind"], gravity: 1,
    crowd: ["#E8742A", "#3A2A4A", "#7CFF4F", "#F4F4F4"], crew: "pumpkins", houses: true, islands: 0,
    music: { styles: ["M18", "M13", "M04"], bpm: 120, root: 58 }, accent: "#E8742A",
  },
  {
    id: "mines", name: "Crystal Mines", blurb: "A cavern of glowing crystal, mine carts and timber scaffolds under a ceiling of stone and stalactites.", time: "night",
    sky: { top: "#0E0E18", mid: "#1A1A2E", bot: "#2A2A44", fog: "#1A1A2A", sun: "#9AF4FF", light: "#B8D8FF" },
    ground: ["#5A5A66", "#646470", "#50505C"], dirt: "#3A3A44", path: "#8A6A42", flowers: ["#3AF0FF", "#D89AFF"], floor: "stone",
    land: { shape: "cave", top: ["#4A4A56", "#40404C"], side: ["#3A3A46", "#30303C"], deep: "#22222C", height: 30 },
    trees: ["crystal", "rock"], decor: ["crystal", "crate", "barrel", "rock", "lantern"],
    layout: "yard", build: { wall: "#8A6A42", wall2: "#6A4A2E", trim: "#3AF0FF", roof: "#5A4A3A", glass: "#3AF0FF", neon: ["#3AF0FF", "#D89AFF"] },
    landmark: "geode", glow: ["#3AF0FF", "#D89AFF"], weather: "sparkles", ambient: ["crowd", "drip", "hum"], gravity: 1,
    crowd: ["#8A6A3A", "#FF8A2A", "#5A6A2A", "#3AF0FF"], crew: "rats", houses: false, islands: 0,
    music: { styles: ["M10", "M05", "M09"], bpm: 128, root: 58 }, accent: "#3AF0FF",
  },
  {
    id: "factory", name: "Clockwork Factory", blurb: "A brass-and-steel factory floor of conveyor walls and pipes, giant gears turning in the smokestacks behind.", time: "dusk",
    sky: { top: "#2A2A4A", mid: "#8A6A5A", bot: "#D8A878", fog: "#6A5A5A", sun: "#FFC890", light: "#FFD0A8" },
    ground: ["#7A7A84", "#86868F", "#6E6E78"], dirt: "#4A4A54", path: "#FFD23F", flowers: ["#B8843A"], floor: "plate",
    land: { shape: "city", top: ["#5A5A64", "#4A4A54"], side: ["#6A6A74", "#5A5A64"], deep: "#3A3A44", height: 34 },
    trees: [], decor: ["gears", "barrel", "crate", "gears", "lamp"],
    layout: "station", build: { wall: "#8A7A6A", wall2: "#5A6A7A", trim: "#B8843A", roof: "#4A4A54", glass: "#FFD88A", neon: ["#3AE8D8", "#FF4A3A"] },
    landmark: "gearworks", glow: ["#FFD88A", "#3AE8D8"], weather: "ash", ambient: ["crowd", "gears", "hum"], gravity: 1,
    crowd: ["#5A6A7A", "#3AE8D8", "#FF4A3A", "#F4F4F4"], crew: "mecha", houses: false, islands: 0,
    music: { styles: ["M17", "M12", "M11"], bpm: 136, root: 57 }, accent: "#3AE8D8",
  },
  {
    id: "moonbase", name: "Moonbase Zero", blurb: "A domed base on the grey Moon, the Earth hanging huge in a black sky and a rocket on the launch pad.", time: "night",
    sky: { top: "#02030A", mid: "#060A1A", bot: "#121A2E", fog: "#0A0E1A", sun: "#FFFFFF", light: "#E8EEFF" },
    ground: ["#9A9AA2", "#A6A6AE", "#8E8E96"], dirt: "#6A6A72", path: "#FF8A2A", flowers: ["#6A6A72"], floor: "moon",
    land: { shape: "hills", top: ["#8A8A92", "#7E7E86"], side: ["#6A6A72", "#5E5E66"], deep: "#4A4A52", height: 14 },
    trees: ["rock"], decor: ["crate", "rock", "barrel", "crate", "lamp"],
    layout: "station", build: { wall: "#E8ECF0", wall2: "#9AA4B4", trim: "#FF8A2A", roof: "#C8CCD4", glass: "#3A8AE8", neon: ["#FF8A2A", "#3A8AE8"] },
    landmark: "rocket", glow: ["#FF8A2A", "#3A8AE8"], weather: "clear", ambient: ["crowd", "space", "hum"], gravity: 0.62,
    crowd: ["#F4F4F8", "#FF8A2A", "#3A8AE8", "#9AA4B4"], crew: "astro", houses: false, islands: 0,
    music: { styles: ["M02", "M11", "M19"], bpm: 132, root: 55 }, accent: "#FF8A2A",
  },
  {
    id: "castle", name: "Castle Courtyard", blurb: "A royal courtyard of stone keeps, banners and battlements, trumpets on the walls and a crowd in the towers.", time: "day",
    sky: { top: "#3A7AD8", mid: "#9AC4EC", bot: "#E8F0F8", fog: "#D0E0F0", sun: "#FFF8E0", light: "#FFF4E0" },
    ground: ["#5DB83A", "#69C444", "#52A834"], dirt: "#8A5A36", path: "#A8A49A", flowers: ["#FFD23F", "#C8242A"], floor: "stone",
    land: { shape: "hills", top: ["#5DB83A", "#4FA632"], side: ["#8A5A36", "#7A4E2E"], deep: "#7A7A80", height: 16 },
    trees: ["oak", "pine"], decor: ["statue", "barrel", "crate", "lantern", "oak"],
    layout: "fort", build: { wall: "#A8A49A", wall2: "#8A867C", trim: "#C8242A", roof: "#3A4A8A", glass: "#FFD88A", neon: ["#FFD23F", "#C8242A"] },
    landmark: "keep", glow: ["#FFD23F", "#FFD88A"], weather: "confetti", ambient: ["crowd", "birds", "wind"], gravity: 1,
    crowd: ["#C8242A", "#FFD23F", "#F4F4F4", "#3A4A8A"], crew: "royals", houses: true, islands: 2,
    music: { styles: ["M16", "M10", "M03"], bpm: 126, root: 60 }, accent: "#FFD23F",
  },
  {
    id: "canyon", name: "Chrome Canyon", blurb: "A speedway pit stop in a red-rock canyon, chrome garages and tyre walls under a stone arch.", time: "golden",
    sky: { top: "#3A5AB8", mid: "#F0A06A", bot: "#FFD0A0", fog: "#E8B088", sun: "#FFE0A8", light: "#FFD0A0" },
    ground: ["#C86A3A", "#D47644", "#BC6234"], dirt: "#8A4A2A", path: "#F4F4F4", flowers: ["#3E9A3A"], floor: "concrete",
    land: { shape: "canyon", top: ["#C86A3A", "#B85E34"], side: ["#A85A32", "#8A4A2A"], deep: "#6A3A22", height: 26 },
    trees: ["cactus", "rock"], decor: ["barrel", "crate", "rock", "cactus", "lamp"],
    layout: "yard", build: { wall: "#C8D0DC", wall2: "#2A4AA8", trim: "#3AF0FF", roof: "#8A94A4", glass: "#9AD0F0", neon: ["#3AF0FF", "#FF4A3A"] },
    landmark: "arch", glow: ["#3AF0FF", "#FFD27A"], weather: "sand", ambient: ["crowd", "desert", "wind"], gravity: 1,
    crowd: ["#C8D0DC", "#2A4AA8", "#3AF0FF", "#F4F4F4"], crew: "knights", houses: false, islands: 0,
    music: { styles: ["M07", "M17", "M02"], bpm: 134, root: 58 }, accent: "#3AF0FF",
  },
  {
    id: "aurora", name: "Aurora Peak", blurb: "A shrine on a frozen mountaintop, the northern lights rippling overhead and a crystal tree glowing in the snow.", time: "night",
    sky: { top: "#06101E", mid: "#0E2A3A", bot: "#2A4A5A", fog: "#142A36", sun: "#E8F4FF", light: "#B8E8FF" },
    ground: ["#E4EEF6", "#DAE6F0", "#EEF4FA"], dirt: "#8A9AAA", path: "#7CF5FF", flowers: ["#7CF5FF"], floor: "snow",
    land: { shape: "mountains", top: ["#E4EEF6", "#D4E0EC"], side: ["#5A6A7A", "#4A5A6A"], deep: "#3A4A5A", snow: "#FFFFFF", height: 32 },
    trees: ["pine", "pine"], decor: ["pine", "lantern", "rock", "icespike", "statue"],
    layout: "temple", build: { wall: "#2A2A3A", wall2: "#E8343A", trim: "#7CF5FF", roof: "#1E1E28", glass: "#7CF5FF", neon: ["#7CF5FF", "#E8343A"] },
    landmark: "icetree", glow: ["#7CF5FF", "#B8FFE8"], weather: "snow", ambient: ["crowd", "wind", "chimes"], gravity: 1,
    crowd: ["#1E1E28", "#E8343A", "#7CF5FF", "#F4F4F4"], crew: "ninjas", houses: false, islands: 0,
    music: { styles: ["M13", "M18", "M16"], bpm: 124, root: 62 }, accent: "#7CF5FF",
  },
  {
    id: "colosseum", name: "Void Colosseum", blurb: "The League's last arena, a colosseum floating in the void under a cracked purple sky. Only champions get this far.", time: "night",
    sky: { top: "#0A0418", mid: "#2A0E4A", bot: "#5A1A7A", fog: "#1A0A2E", sun: "#E8C8FF", light: "#D8B8FF" },
    ground: ["#4A3A5A", "#544366", "#40324E"], dirt: "#2A1E36", path: "#C84AFF", flowers: ["#C84AFF", "#7CF5FF"], floor: "tile",
    land: { shape: "spikes", top: ["#3A2A4A", "#2E2240"], side: ["#2A1E36", "#22182E"], deep: "#140E1E", height: 30 },
    trees: ["crystal", "deadtree"], decor: ["crystal", "statue", "crate", "lantern", "crystal"],
    layout: "temple", build: { wall: "#5A4A6A", wall2: "#3A2E4A", trim: "#C84AFF", roof: "#2A1E36", glass: "#C84AFF", neon: ["#C84AFF", "#7CF5FF"] },
    landmark: "riftgate", glow: ["#C84AFF", "#7CF5FF"], weather: "sparkles", ambient: ["crowd", "hum", "wind"], gravity: 0.9,
    crowd: ["#2A1A4A", "#C84AFF", "#7CF5FF", "#F4F4F4"], crew: "void", houses: false, islands: 8,
    music: { styles: ["M12", "M19", "M02"], bpm: 144, root: 56 }, accent: "#C84AFF",
  },
];
const BY = new Map(ARENAS.map((a) => [a.id, a]));
export const arenaOf = (id: ArenaId) => BY.get(id) ?? ARENAS[0];
export const DESIGNED_STAGES = ARENAS.length * STAGES_PER_ARENA;
/** which arena a stage number belongs to (remix stages cycle through all of them) */
export const arenaIndexOf = (n: number) => (n <= DESIGNED_STAGES ? Math.floor((n - 1) / STAGES_PER_ARENA) : ((n - 1) * 7) % ARENAS.length);
