// Emberwood Nights — the twenty forests. Each is one big clearing with its own ground, cover, gates the horde
// pours through and a deep backdrop behind the walls (a skyline, a coast, a forest, a volcano…) with a landmark set
// piece, its own sky, light, fog and weather, ambience, zombie skin (what the dead were wearing when it happened),
// boss and band. Fifty stages per world (1,000 designed stages), then endless remixes that mix the worlds.

import type { TreeKind } from "./forest";

export type WorldId =
  | "suburbs" | "neon" | "docks" | "carnival" | "pines" | "motel" | "frost" | "mall" | "refinery" | "rooftops"
  | "temple" | "bayou" | "base" | "graveyard" | "volcano" | "metro" | "pyramid" | "castle" | "moon" | "hive";
export type TimeOfDay = "day" | "golden" | "dusk" | "night";
export type Weather = "clear" | "rain" | "snow" | "ash" | "embers" | "fireflies" | "sand" | "spores" | "petals" | "mist" | "stars" | "leaves";
export type Ambient = "wind" | "rain" | "gulls" | "crickets" | "city" | "organ" | "owl" | "desert" | "ice" | "machines" | "chimes" | "frogs" | "alarm" | "crows" | "lava" | "drip" | "hum" | "radio";
export type Landmark =
  | "watertower" | "tvtower" | "lighthouse" | "ferris" | "firetower" | "motelsign" | "radar" | "malldome" | "stacks" | "helicopter"
  | "pagoda" | "steamer" | "dish" | "mansion" | "volcano" | "trainbridge" | "pyramid" | "castle" | "earth" | "spire";
export type Backdrop = "houses" | "city" | "sea" | "fair" | "forest" | "mesa" | "ice" | "mall" | "plant" | "towers" | "mountains" | "swamp" | "hangars" | "hills" | "lava" | "elevated" | "dunes" | "kingdom" | "craters" | "ruins";
export type WallKind = "picket" | "barrier" | "containers" | "striped" | "logs" | "ranch" | "iceblocks" | "planters" | "hazard" | "parapet" | "shrine" | "driftwood" | "concrete" | "ironfence" | "lavarock" | "tiles" | "sandstone" | "battlement" | "metalfence" | "flesh";
export type PropKind =
  | "car" | "van" | "bus" | "hedge" | "tree" | "pine" | "palm" | "deadtree" | "cypress" | "bamboo" | "cherry" | "cactus" | "rock" | "crate" | "barrel" | "toxic"
  | "sandbags" | "container" | "dumpster" | "bench" | "kiosk" | "booth" | "tent" | "cabin" | "campfire" | "pump" | "snowmobile" | "hut" | "antenna" | "fountain"
  | "cart" | "pipe" | "tank" | "acunit" | "watertank" | "lantern" | "shrine" | "lion" | "shack" | "boat" | "jeep" | "tower" | "tomb" | "crypt" | "pumpkin"
  | "vent" | "labcrate" | "train" | "pillar" | "turnstile" | "obelisk" | "digtent" | "hay" | "well" | "banner" | "rover" | "dome" | "pod" | "tendril" | "wreck" | "taxi" | "vending" | "forklift" | "mailbox" | "slide";
export type ZHat = "none" | "cap" | "beanie" | "hardhat" | "helmet" | "hood" | "clown" | "cowboy" | "chef" | "bandana" | "crown" | "wrap" | "fishbowl" | "tophat" | "hazmat" | "straw" | "horns";
export type BossKind = "brute" | "queen" | "colossus" | "abom" | "titan";

export interface World {
  id: WorldId; name: string; blurb: string; time: TimeOfDay;
  sky: { top: string; mid: string; bot: string; fog: string; sun: string; light: string };
  ground: [string, string, string]; path: string; line: string;
  wall: { kind: WallKind; a: string; b: string };
  props: PropKind[]; cover: number;
  backdrop: { kind: Backdrop; a: string; b: string; c: string };
  landmark: Landmark; glow: string[];
  weather: Weather; ambient: Ambient[]; gravity: number;
  zombie: { skin: string[]; cloth: string[]; pants: string[]; hat: ZHat[]; eye: string };
  boss: { name: string; kind: BossKind; color: string; title: string };
  /** the kinds of tree you can chop here, and their leaf colours */
  trees: TreeKind[]; leaf: [string, string];
  music: { styles: [string, string, string]; bpm: number; root: number };
  accent: string;
}

export const STAGES_PER_WORLD = 50;

export const WORLDS: World[] = [
  {
    id: "suburbs", name: "Pinewood Hollow", blurb: "A sunlit pine valley with a lookout tower on the ridge — the first camp, and the first night.", time: "golden",
    sky: { top: "#3C6FD0", mid: "#F2A86E", bot: "#FFD9A0", fog: "#E8C493", sun: "#FFE6A8", light: "#FFD6A0" },
    ground: ["#4E8C36", "#5FA040", "#46802E"], path: "#8A6A44", line: "#8A6A44",
    wall: { kind: "logs", a: "#7A5232", b: "#5A3A22" },
    props: ["pine", "rock", "tent", "lantern", "hay"], cover: 0.8,
    backdrop: { kind: "forest", a: "#2E5A2A", b: "#3E6A32", c: "#6A8A9A" }, landmark: "firetower", glow: ["#FFD27A", "#FF8A5C"],
    weather: "leaves", ambient: ["wind", "owl"], gravity: 1,
    zombie: { skin: ["#8A8A86", "#7A7470", "#9A948C"], cloth: ["#3A2E2A", "#4A3A30", "#2E2624", "#5A3A2A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["hood", "none", "hood", "beanie"], eye: "#FF5A2A" },
    boss: { name: "Old Grizzlemaw", kind: "brute", color: "#6A4A30", title: "The bear that walks like a man" },
    music: { styles: ["M03", "M10", "M13"], bpm: 92, root: 57 }, accent: "#FFB24A",
    trees: ["pine", "pine", "oak"], leaf: ["#2E6A30", "#3A7A3A"],
  },
  {
    id: "neon", name: "Firefly Marsh", blurb: "Warm reeds and black water where a million fireflies drift — and something sings them to sleep.", time: "dusk",
    sky: { top: "#1A2050", mid: "#7A4A7A", bot: "#E08A6A", fog: "#5A4A5A", sun: "#FFB0A0", light: "#C8A0E0" },
    ground: ["#3A5A2E", "#46663A", "#2E4A28"], path: "#6A5A3A", line: "#6A5A3A",
    wall: { kind: "driftwood", a: "#7A6A52", b: "#5A4A3A" },
    props: ["cypress", "rock", "boat", "lantern", "hut"], cover: 0.8,
    backdrop: { kind: "swamp", a: "#2A3A2A", b: "#3A4A32", c: "#5A4A6A" }, landmark: "steamer", glow: ["#C8FF6A", "#FFD27A"],
    weather: "fireflies", ambient: ["frogs", "crickets"], gravity: 1,
    zombie: { skin: ["#7A8A6A", "#6A7A5A", "#8A9A7A"], cloth: ["#3A4A2E", "#2E3A26", "#4A5A3A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["none", "hood", "straw"], eye: "#C8FF4A" },
    boss: { name: "Marsh Mother", kind: "queen", color: "#6A8A5A", title: "She sings the fireflies to sleep" },
    music: { styles: ["M18", "M03", "M16"], bpm: 84, root: 55 }, accent: "#C8FF6A",
    trees: ["willow", "dead", "willow"], leaf: ["#4A7A3A", "#5A8A42"],
  },
  {
    id: "docks", name: "Misty Lakeshore", blurb: "A cold lake under fog, an old lighthouse sweeping the water and pines right down to the shore.", time: "day",
    sky: { top: "#4A6A9A", mid: "#9AB4CC", bot: "#D8E4EC", fog: "#B8C8D4", sun: "#F2F4F8", light: "#DCE6F0" },
    ground: ["#4A7A4A", "#56885A", "#3E6A40"], path: "#9A8A70", line: "#9A8A70",
    wall: { kind: "driftwood", a: "#8A7A62", b: "#6A5A48" },
    props: ["pine", "boat", "rock", "crate", "barrel"], cover: 0.7,
    backdrop: { kind: "sea", a: "#3A5A6A", b: "#5A7A8A", c: "#2E4A3A" }, landmark: "lighthouse", glow: ["#FFF4C0", "#9AD8FF"],
    weather: "mist", ambient: ["gulls", "wind"], gravity: 1,
    zombie: { skin: ["#C8D0D8", "#B0BCC8", "#D8DEE4"], cloth: ["#3A4A5A", "#2E3A48", "#4A5A6A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["none", "hood", "bandana"], eye: "#9AE8FF" },
    boss: { name: "The Drowned Ranger", kind: "brute", color: "#4A6A7A", title: "He went into the lake to save a cub and came back wrong" },
    music: { styles: ["M18", "M10", "M13"], bpm: 88, root: 53 }, accent: "#9AD8FF",
    trees: ["pine", "birch", "pine"], leaf: ["#2E5A3A", "#3A6A44"],
  },
  {
    id: "carnival", name: "Old Summer Camp", blurb: "Cabins, a dock and a rusty Ferris wheel nobody has ridden in years. The campfire songs stopped long ago.", time: "golden",
    sky: { top: "#3A5AA8", mid: "#E8A07A", bot: "#FFD0A0", fog: "#E0B490", sun: "#FFE0A8", light: "#FFD0A0" },
    ground: ["#5A8A3A", "#66984A", "#4E7A34"], path: "#9A7A52", line: "#9A7A52",
    wall: { kind: "ranch", a: "#8A6440", b: "#6A4A2E" },
    props: ["cabin", "tent", "pine", "bench", "hay", "banner"], cover: 0.9,
    backdrop: { kind: "fair", a: "#C84A3A", b: "#3A6AC8", c: "#2E5A2A" }, landmark: "ferris", glow: ["#FFD27A", "#FF6A8A", "#7AE8FF"],
    weather: "leaves", ambient: ["crickets", "owl"], gravity: 1,
    zombie: { skin: ["#9A9AA0", "#8A8A90", "#A8A8AE"], cloth: ["#C84A3A", "#3A6AC8", "#E8C84A", "#5AA05A"], pants: ["#3A4A7A", "#4A3A2E"], hat: ["cap", "beanie", "none", "bandana"], eye: "#FF5A6A" },
    boss: { name: "Counselor Krug", kind: "abom", color: "#8A6A4A", title: "Lights out means lights out" },
    music: { styles: ["M01", "M09", "M17"], bpm: 104, root: 60 }, accent: "#FF8A5C",
    trees: ["oak", "pine", "birch"], leaf: ["#3A7A3A", "#4A8A42"],
  },
  {
    id: "pines", name: "Redwood Giants", blurb: "Trunks as wide as cabins and a canopy so high the sun only gets in as long gold beams.", time: "day",
    sky: { top: "#3A6AB8", mid: "#A8C8D8", bot: "#E0ECD8", fog: "#C8D8B8", sun: "#FFF8E0", light: "#F0E8C8" },
    ground: ["#3A6A2E", "#46783A", "#305A26"], path: "#8A5A3A", line: "#8A5A3A",
    wall: { kind: "logs", a: "#8A4A2E", b: "#6A3A22" },
    props: ["pine", "rock", "deadtree", "tent", "hay"], cover: 0.9,
    backdrop: { kind: "forest", a: "#1E4A22", b: "#2A5A2A", c: "#5A7A6A" }, landmark: "firetower", glow: ["#FFD27A", "#FFB04A"],
    weather: "leaves", ambient: ["wind", "owl"], gravity: 1,
    zombie: { skin: ["#6A5A48", "#5A4A3A", "#7A6650"], cloth: ["#3A2E2A", "#4A3A30", "#2E2624", "#5A3A2A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["horns", "hood", "none"], eye: "#FFB03A" },
    boss: { name: "Old Oakback", kind: "titan", color: "#6A4A2A", title: "The oldest tree in the forest, awake and angry" },
    music: { styles: ["M13", "M03", "M18"], bpm: 80, root: 50 }, accent: "#FFB03A",
    trees: ["pine", "oak", "pine"], leaf: ["#1E5A26", "#2A6A2E"],
  },
  {
    id: "motel", name: "Route 9 Woods", blurb: "A dark highway cutting through the trees, a buzzing motel sign and cars nobody came back for.", time: "dusk",
    sky: { top: "#1E2A5A", mid: "#8A4A6A", bot: "#E87A5A", fog: "#6A4A5A", sun: "#FFA080", light: "#E8A0A0" },
    ground: ["#4A5A36", "#566A40", "#3E4A2E"], path: "#4A4A50", line: "#4A4A50",
    wall: { kind: "ranch", a: "#6A5A4A", b: "#4A3E32" },
    props: ["deadtree", "wreck", "car", "pine", "barrel", "taxi"], cover: 1.0,
    backdrop: { kind: "forest", a: "#2A3A2A", b: "#3A4A3A", c: "#5A4A5A" }, landmark: "motelsign", glow: ["#FF4A8A", "#FFD27A", "#4AE8FF"],
    weather: "clear", ambient: ["crickets", "wind"], gravity: 1,
    zombie: { skin: ["#8A8A86", "#7A7470", "#9A948C"], cloth: ["#4A4A5A", "#5A3A3A", "#3A3A44"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["cap", "cowboy", "none", "hood"], eye: "#FF4A8A" },
    boss: { name: "The Hitchhiker", kind: "brute", color: "#5A5A6A", title: "He only wants a ride to the fire" },
    music: { styles: ["M04", "M10", "M12"], bpm: 118, root: 52 }, accent: "#FF4A8A",
    trees: ["dead", "pine", "oak"], leaf: ["#3A5A30", "#4A6A3A"],
  },
  {
    id: "frost", name: "Frostpine Peaks", blurb: "Snow to your knees, ice on every branch and the aurora rippling over the peaks at night.", time: "day",
    sky: { top: "#4A7AC8", mid: "#A8C8E8", bot: "#EAF2FA", fog: "#D8E4F0", sun: "#FFFFFF", light: "#E8F0FF" },
    ground: ["#E8EEF6", "#F2F6FA", "#D8E2EE"], path: "#B8C4D0", line: "#B8C4D0",
    wall: { kind: "iceblocks", a: "#C8E0F0", b: "#9AB8D0" },
    props: ["pine", "rock", "tent", "snowmobile", "crate"], cover: 0.8,
    backdrop: { kind: "ice", a: "#C8D8E8", b: "#9AB0C8", c: "#6A8AA8" }, landmark: "radar", glow: ["#9AE8FF", "#FFF4C0"],
    weather: "snow", ambient: ["ice", "wind"], gravity: 1,
    zombie: { skin: ["#C8D0D8", "#B0BCC8", "#D8DEE4"], cloth: ["#5A6A8A", "#4A5A7A", "#6A7A9A"], pants: ["#3A4A5A", "#2E3A48"], hat: ["beanie", "hood", "none"], eye: "#5AE8FF" },
    boss: { name: "Frostjaw", kind: "colossus", color: "#C8D8E8", title: "The yeti of the high passes" },
    music: { styles: ["M18", "M13", "M10"], bpm: 86, root: 52 }, accent: "#5AE8FF",
    trees: ["snowpine", "snowpine", "dead"], leaf: ["#2E5A44", "#3A6A50"],
  },
  {
    id: "mall", name: "Birchlight Glade", blurb: "White birches, soft light and wildflowers — too beautiful for what comes out after dark.", time: "day",
    sky: { top: "#4A7AD0", mid: "#B0D4EC", bot: "#F0F4E4", fog: "#DCE8D0", sun: "#FFFBE8", light: "#F8F4E0" },
    ground: ["#6AA04A", "#78AE56", "#5A9040"], path: "#A08A60", line: "#A08A60",
    wall: { kind: "picket", a: "#E8E0D0", b: "#B8AE9A" },
    props: ["cherry", "rock", "bench", "lantern", "hay"], cover: 0.7,
    backdrop: { kind: "hills", a: "#5A9A4A", b: "#7AAA5A", c: "#9AC8E0" }, landmark: "watertower", glow: ["#FFD27A", "#FFA0C8"],
    weather: "petals", ambient: ["wind", "chimes"], gravity: 1,
    zombie: { skin: ["#C8D0D8", "#B0BCC8", "#D8DEE4"], cloth: ["#E8E0D0", "#C8B8A0", "#A89A88"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["none", "straw", "hood"], eye: "#FF6AAA" },
    boss: { name: "The White Stag", kind: "queen", color: "#E8E8E0", title: "Beautiful, silent, and very, very hungry" },
    music: { styles: ["M18", "M01", "M14"], bpm: 96, root: 62 }, accent: "#FFA0C8",
    trees: ["birch", "birch", "oak"], leaf: ["#6A9A3A", "#8AB04A"],
  },
  {
    id: "refinery", name: "Old Logging Mill", blurb: "Sawdust, rusted blades and the mill's smokestacks still smoking — someone kept the furnace lit.", time: "golden",
    sky: { top: "#3A4A7A", mid: "#C88A5A", bot: "#E8B47A", fog: "#B89070", sun: "#FFD8A0", light: "#F0C890" },
    ground: ["#6A6A3A", "#7A7646", "#5A5A30"], path: "#8A7A5A", line: "#8A7A5A",
    wall: { kind: "logs", a: "#6A4A30", b: "#4A3420" },
    props: ["crate", "barrel", "deadtree", "forklift", "container", "hay"], cover: 1.1,
    backdrop: { kind: "plant", a: "#5A4A3A", b: "#7A6A5A", c: "#3A2E28" }, landmark: "stacks", glow: ["#FF8A3A", "#FFD27A"],
    weather: "ash", ambient: ["machines", "crows"], gravity: 1,
    zombie: { skin: ["#6A5A48", "#5A4A3A", "#7A6650"], cloth: ["#7A5A3A", "#5A4A3A", "#8A6A4A"], pants: ["#3A3A4A", "#4A3A2E"], hat: ["hardhat", "cap", "none", "hood"], eye: "#FF8A3A" },
    boss: { name: "Sawtooth", kind: "abom", color: "#7A6A5A", title: "The mill's last worker never clocked out" },
    music: { styles: ["M04", "M11", "M12"], bpm: 132, root: 50 }, accent: "#FF8A3A",
    trees: ["dead", "oak", "pine"], leaf: ["#4A6A2E", "#5A7A36"],
  },
  {
    id: "rooftops", name: "Autumn Ridge", blurb: "A blaze of red and gold maples on a windy ridge, leaves falling like sparks.", time: "golden",
    sky: { top: "#3A5AB0", mid: "#E89A6A", bot: "#FFC890", fog: "#E8B080", sun: "#FFE0A0", light: "#FFC890" },
    ground: ["#8A7A3A", "#9A8846", "#7A6A30"], path: "#9A6A42", line: "#9A6A42",
    wall: { kind: "ranch", a: "#8A5A32", b: "#6A4024" },
    props: ["tree", "rock", "pumpkin", "hay", "tent"], cover: 0.8,
    backdrop: { kind: "mountains", a: "#8A4A2A", b: "#B86A3A", c: "#6A8AB0" }, landmark: "firetower", glow: ["#FFB03A", "#FF6A3A"],
    weather: "leaves", ambient: ["wind", "crows"], gravity: 1,
    zombie: { skin: ["#A08A70", "#8A7460", "#B09A80"], cloth: ["#8A3A2A", "#C8642A", "#6A4A2E"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["straw", "hood", "none"], eye: "#FFB03A" },
    boss: { name: "The Maple Witch", kind: "queen", color: "#C8642A", title: "Every falling leaf is one of her eyes" },
    music: { styles: ["M14", "M03", "M15"], bpm: 98, root: 57 }, accent: "#FF8A3A",
    trees: ["autumn", "autumn", "oak"], leaf: ["#D8642A", "#E8A03A"],
  },
  {
    id: "temple", name: "Bamboo Shrine Woods", blurb: "Green bamboo that creaks in the wind, a pagoda on the hill and paper lanterns along the paths.", time: "day",
    sky: { top: "#4A8AC8", mid: "#A8D0C8", bot: "#E8F0D8", fog: "#D0E0C0", sun: "#FFF8E0", light: "#F0F0D0" },
    ground: ["#5A8A3A", "#66984A", "#4E7A34"], path: "#A89A70", line: "#A89A70",
    wall: { kind: "shrine", a: "#B8443A", b: "#8A3428" },
    props: ["bamboo", "shrine", "lantern", "rock", "cherry"], cover: 0.9,
    backdrop: { kind: "mountains", a: "#3A6A3A", b: "#5A8A4A", c: "#9AB8C8" }, landmark: "pagoda", glow: ["#FF5A3A", "#FFD27A"],
    weather: "petals", ambient: ["chimes", "wind"], gravity: 1,
    zombie: { skin: ["#9AA08A", "#8A907A", "#AAB09A"], cloth: ["#8A3A2A", "#3A3A4A", "#C8A05A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["straw", "wrap", "none"], eye: "#FF5A3A" },
    boss: { name: "Hollow Monk", kind: "brute", color: "#6A5A4A", title: "He keeps the shrine. He keeps everything." },
    music: { styles: ["M08", "M18", "M13"], bpm: 90, root: 57 }, accent: "#FF5A3A",
    trees: ["oak", "pine", "willow"], leaf: ["#4A8A3A", "#5A9A44"],
  },
  {
    id: "bayou", name: "Weeping Bayou", blurb: "Willows trailing in black water, a paddle steamer rotting on the bank and frogs that never stop.", time: "dusk",
    sky: { top: "#1A2A48", mid: "#5A5A6A", bot: "#A88A6A", fog: "#4A4A44", sun: "#FFC08A", light: "#C8B890" },
    ground: ["#3A4A2A", "#465630", "#2E3A22"], path: "#5A4A30", line: "#5A4A30",
    wall: { kind: "driftwood", a: "#6A5A44", b: "#4A3E30" },
    props: ["cypress", "boat", "hut", "rock", "barrel"], cover: 0.9,
    backdrop: { kind: "swamp", a: "#2A3A26", b: "#3A4A2E", c: "#4A4A3A" }, landmark: "steamer", glow: ["#C8FF6A", "#FFB04A"],
    weather: "rain", ambient: ["frogs", "rain"], gravity: 1,
    zombie: { skin: ["#6A7A5A", "#5A6A4A", "#7A8A6A"], cloth: ["#3A4A2E", "#4A3A2E", "#2E3A26"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["straw", "none", "hood"], eye: "#C8FF4A" },
    boss: { name: "Bogg the Gator King", kind: "colossus", color: "#4A6A3A", title: "Half gator, half mud, all teeth" },
    music: { styles: ["M16", "M03", "M15"], bpm: 86, root: 50 }, accent: "#C8FF6A",
    trees: ["willow", "willow", "dead"], leaf: ["#3A5A2E", "#4A6A36"],
  },
  {
    id: "base", name: "Ranger Outpost", blurb: "A ranger station gone quiet: radar dish, jeeps under tarps and sandbags round the helipad.", time: "day",
    sky: { top: "#3A6AB8", mid: "#9AB8D0", bot: "#DCE6E8", fog: "#C0CCC8", sun: "#FFF8E8", light: "#ECECDC" },
    ground: ["#5A7A3A", "#668846", "#4E6A32"], path: "#8A8A70", line: "#8A8A70",
    wall: { kind: "barrier", a: "#7A7A6A", b: "#5A5A4A" },
    props: ["jeep", "sandbags", "crate", "pine", "tent", "barrel"], cover: 1.0,
    backdrop: { kind: "hangars", a: "#5A6A4A", b: "#6A7A5A", c: "#4A5A3A" }, landmark: "radar", glow: ["#FF4A3A", "#FFD27A"],
    weather: "clear", ambient: ["radio", "wind"], gravity: 1,
    zombie: { skin: ["#8A8A86", "#7A7470", "#9A948C"], cloth: ["#4A5A3A", "#5A6A44", "#3A4A2E"], pants: ["#3A4A2E", "#2E3A24"], hat: ["cap", "helmet", "hood", "none"], eye: "#FFD23F" },
    boss: { name: "Rogue Ranger Rex", kind: "brute", color: "#4A5A3A", title: "He swore to protect this forest. From you." },
    music: { styles: ["M17", "M04", "M13"], bpm: 110, root: 55 }, accent: "#FFD23F",
    trees: ["pine", "oak", "pine"], leaf: ["#2E5A30", "#3A6A38"],
  },
  {
    id: "graveyard", name: "Hollow Graves", blurb: "Leaning headstones in the trees, a crooked mansion on the hill and a crow on every branch.", time: "dusk",
    sky: { top: "#1A1A3A", mid: "#5A3A6A", bot: "#A85A6A", fog: "#3A2E44", sun: "#E8A0C8", light: "#B8A0D8" },
    ground: ["#3A4A2E", "#465436", "#2E3A26"], path: "#5A5048", line: "#5A5048",
    wall: { kind: "ironfence", a: "#3A3A44", b: "#26262E" },
    props: ["tomb", "crypt", "deadtree", "pumpkin", "lantern"], cover: 1.0,
    backdrop: { kind: "forest", a: "#1E2A22", b: "#2A3A2A", c: "#4A3A5A" }, landmark: "mansion", glow: ["#C88AFF", "#FFD27A"],
    weather: "mist", ambient: ["crows", "owl"], gravity: 1,
    zombie: { skin: ["#C8D0D8", "#B0BCC8", "#D8DEE4"], cloth: ["#2E2A3A", "#3A2E44", "#4A3A54"], pants: ["#1E1A24", "#2A2430"], hat: ["tophat", "hood", "none", "wrap"], eye: "#C88AFF" },
    boss: { name: "The Gravekeeper", kind: "abom", color: "#4A4A5A", title: "He digs a new grave every night. One is yours." },
    music: { styles: ["M18", "M19", "M13"], bpm: 92, root: 50 }, accent: "#C88AFF",
    trees: ["dead", "dead", "oak"], leaf: ["#3A4A30", "#4A5A3A"],
  },
  {
    id: "volcano", name: "Ashfall Woods", blurb: "Burnt trunks and glowing cracks under a smoking mountain. The ash never stops falling.", time: "dusk",
    sky: { top: "#2A1A2A", mid: "#8A3A2A", bot: "#E8703A", fog: "#5A3A30", sun: "#FFA060", light: "#FF9A60" },
    ground: ["#3A3230", "#46403A", "#2E2826"], path: "#5A4038", line: "#5A4038",
    wall: { kind: "lavarock", a: "#3A2E2A", b: "#FF6A2A" },
    props: ["deadtree", "rock", "obelisk", "barrel"], cover: 0.9,
    backdrop: { kind: "lava", a: "#2A1E1A", b: "#3A2A24", c: "#FF5A1A" }, landmark: "volcano", glow: ["#FF6A2A", "#FFB03A"],
    weather: "embers", ambient: ["lava", "wind"], gravity: 1,
    zombie: { skin: ["#5A4A44", "#4A3A34", "#6A5A54"], cloth: ["#2A1E1A", "#3A2A24", "#5A2A1A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["horns", "hood", "none"], eye: "#FF6A1A" },
    boss: { name: "Cinderhorn", kind: "titan", color: "#3A2A24", title: "A stag of burning coal" },
    music: { styles: ["M19", "M12", "M13"], bpm: 140, root: 49 }, accent: "#FF6A1A",
    trees: ["dead", "dead", "pine"], leaf: ["#3A3A2A", "#4A3A2A"],
  },
  {
    id: "metro", name: "Old Rail Forest", blurb: "A rail line through deep pines, a trestle bridge over the gorge and a ghost train at midnight.", time: "golden",
    sky: { top: "#3A5AA8", mid: "#C8906A", bot: "#F0C090", fog: "#D0A888", sun: "#FFE0A8", light: "#F0D0A0" },
    ground: ["#4A7036", "#567C40", "#40622E"], path: "#6A5A4A", line: "#6A5A4A",
    wall: { kind: "logs", a: "#6A4A30", b: "#4A3420" },
    props: ["pine", "crate", "barrel", "rock", "train"], cover: 1.0,
    backdrop: { kind: "hills", a: "#3A5A30", b: "#4A6A3A", c: "#8AA0C0" }, landmark: "trainbridge", glow: ["#FFD27A", "#FF8A3A"],
    weather: "clear", ambient: ["wind", "owl"], gravity: 1,
    zombie: { skin: ["#8A8A86", "#7A7470", "#9A948C"], cloth: ["#3A3A4A", "#4A4A5A", "#5A4A3A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["cap", "hood", "none"], eye: "#FFD27A" },
    boss: { name: "The Night Conductor", kind: "colossus", color: "#3A3A4A", title: "All aboard. No one gets off." },
    music: { styles: ["M17", "M10", "M04"], bpm: 116, root: 52 }, accent: "#FFD27A",
    trees: ["pine", "pine", "birch"], leaf: ["#2E5A30", "#3A6A38"],
  },
  {
    id: "pyramid", name: "Canyon Pines", blurb: "Red rock canyons with pines clinging to the cliffs and an old observatory dish on the rim.", time: "golden",
    sky: { top: "#3A5AB0", mid: "#E8A06A", bot: "#FFD09A", fog: "#E0B488", sun: "#FFE6B0", light: "#FFD8A0" },
    ground: ["#A86A3A", "#B8784A", "#985E32"], path: "#C89060", line: "#C89060",
    wall: { kind: "sandstone", a: "#C88A5A", b: "#A86A3A" },
    props: ["pine", "rock", "cactus", "tent", "barrel"], cover: 0.9,
    backdrop: { kind: "mesa", a: "#B85A2A", b: "#D87A3A", c: "#8AA8D0" }, landmark: "dish", glow: ["#FFD27A", "#FF8A3A"],
    weather: "sand", ambient: ["desert", "wind"], gravity: 1,
    zombie: { skin: ["#A08A6A", "#8A765A", "#B09A7A"], cloth: ["#8A5A3A", "#6A4A2E", "#A86A3A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["cowboy", "bandana", "hood"], eye: "#FFB03A" },
    boss: { name: "Canyon Howler", kind: "brute", color: "#8A5A3A", title: "You hear him three canyons away" },
    music: { styles: ["M15", "M04", "M13"], bpm: 108, root: 54 }, accent: "#FFB03A",
    trees: ["pine", "dead", "palm"], leaf: ["#4A6A2E", "#5A7A36"],
  },
  {
    id: "castle", name: "Elderwood Keep", blurb: "A ruined keep swallowed by ancient oaks, banners rotting on the walls and something still on the throne.", time: "day",
    sky: { top: "#3A6AB8", mid: "#A8C0D8", bot: "#E0E8E0", fog: "#C8D4C8", sun: "#FFF8E8", light: "#ECE8D8" },
    ground: ["#4E7A36", "#5A8840", "#426A2E"], path: "#8A8070", line: "#8A8070",
    wall: { kind: "battlement", a: "#8A8478", b: "#6A665C" },
    props: ["tree", "rock", "banner", "well", "hay", "pine"], cover: 1.0,
    backdrop: { kind: "kingdom", a: "#7A7468", b: "#5A5A50", c: "#3A5A2A" }, landmark: "castle", glow: ["#FFD27A", "#FF5A3A"],
    weather: "leaves", ambient: ["wind", "crows"], gravity: 1,
    zombie: { skin: ["#8A9070", "#7A8060", "#9AA080"], cloth: ["#5A3A3A", "#3A3A5A", "#6A5A3A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["helmet", "crown", "hood", "none"], eye: "#FFD23F" },
    boss: { name: "The Black Knight", kind: "titan", color: "#2A2A30", title: "Lord of Elderwood, three hundred years dead" },
    music: { styles: ["M13", "M17", "M18"], bpm: 96, root: 55 }, accent: "#FFD23F",
    trees: ["oak", "oak", "pine"], leaf: ["#3A6A2E", "#4A7A36"],
  },
  {
    id: "moon", name: "Mushroom Hollow", blurb: "Glowing giant mushrooms, drifting spores and a sky that never quite gets light.", time: "night",
    sky: { top: "#0A0A26", mid: "#2A1A5A", bot: "#6A3A8A", fog: "#2A1E4A", sun: "#E0C0FF", light: "#B0A0FF" },
    ground: ["#3A3A5A", "#46466A", "#2E2E4A"], path: "#5A4A6A", line: "#5A4A6A",
    wall: { kind: "shrine", a: "#6A4A8A", b: "#4A3A6A" },
    props: ["rock", "lantern", "tent", "obelisk"], cover: 0.8,
    backdrop: { kind: "craters", a: "#3A2A5A", b: "#4A3A6A", c: "#8A5AC8" }, landmark: "spire", glow: ["#C88AFF", "#5AF0FF", "#FF7AD8"],
    weather: "spores", ambient: ["hum", "drip"], gravity: 1,
    zombie: { skin: ["#8A7AAA", "#7A6A9A", "#9A8ABA"], cloth: ["#3A2A5A", "#4A3A6A", "#2E2448"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["none", "wrap", "hood"], eye: "#5AF0FF" },
    boss: { name: "The Sporelord", kind: "abom", color: "#6A4A8A", title: "Breathe in. Breathe in deep." },
    music: { styles: ["M18", "M19", "M09"], bpm: 100, root: 54 }, accent: "#C88AFF",
    trees: ["mushroom", "mushroom", "dead"], leaf: ["#C83A6A", "#FFE0F0"],
  },
  {
    id: "hive", name: "Heart of the Forest", blurb: "The oldest grove of all: an ancient tree pulsing with light, roots like walls and the forest's king waiting.", time: "dusk",
    sky: { top: "#1A1A3A", mid: "#3A5A4A", bot: "#8AB07A", fog: "#2E4A3A", sun: "#E8FFC0", light: "#C8E8B0" },
    ground: ["#2E4A26", "#3A562E", "#263E20"], path: "#4A3A2A", line: "#4A3A2A",
    wall: { kind: "logs", a: "#4A3A28", b: "#2E2418" },
    props: ["deadtree", "rock", "obelisk", "lantern", "tendril"], cover: 1.1,
    backdrop: { kind: "ruins", a: "#2A3A26", b: "#3A4A2E", c: "#8AFF8A" }, landmark: "spire", glow: ["#8AFF8A", "#FFD27A"],
    weather: "fireflies", ambient: ["hum", "owl"], gravity: 1,
    zombie: { skin: ["#6A5A48", "#5A4A3A", "#7A6650"], cloth: ["#2E3A24", "#3A2E24", "#4A3A2A"], pants: ["#2A2420", "#3A2E28", "#1E1A18"], hat: ["horns", "crown", "hood"], eye: "#8AFF8A" },
    boss: { name: "The Antlered King", kind: "titan", color: "#3A4A2A", title: "The forest itself, risen to put out your fire" },
    music: { styles: ["M13", "M19", "M18"], bpm: 128, root: 50 }, accent: "#8AFF8A",
    trees: ["oak", "willow", "dead"], leaf: ["#2E5A2A", "#3A6A30"],
  },
];

export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
const BY_ID = new Map(WORLDS.map((w) => [w.id, w] as const));
export const worldOf = (id: WorldId) => BY_ID.get(id) ?? WORLDS[0];
/** the world a designed stage is in (remix stages pick their own) */
export const worldIndexOf = (stage: number) => Math.min(WORLDS.length - 1, Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
