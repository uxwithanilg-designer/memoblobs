// Last Block Standing — the twenty worlds. Each is one big walled arena with its own ground, cover, gates the horde
// pours through and a deep backdrop behind the walls (a skyline, a coast, a forest, a volcano…) with a landmark set
// piece, its own sky, light, fog and weather, ambience, zombie skin (what the dead were wearing when it happened),
// boss and band. Fifty stages per world (1,000 designed stages), then endless remixes that mix the worlds.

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
  music: { styles: [string, string, string]; bpm: number; root: number };
  accent: string;
}

export const STAGES_PER_WORLD = 50;

export const WORLDS: World[] = [
  {
    id: "suburbs", name: "Maple Lane", blurb: "A quiet cul-de-sac at golden hour — picket fences, sprinklers and a water tower watching it all go wrong.", time: "golden",
    sky: { top: "#3C6FD0", mid: "#F2A86E", bot: "#FFD9A0", fog: "#F4C493", sun: "#FFE6A8", light: "#FFD6A0" },
    ground: ["#5FA040", "#6DB24A", "#4E8C36"], path: "#8C8C94", line: "#F2F2EA",
    wall: { kind: "picket", a: "#F4F0E6", b: "#C8BFAE" },
    props: ["car", "hedge", "tree", "mailbox", "bench", "slide", "van", "dumpster"], cover: 1,
    backdrop: { kind: "houses", a: "#D77A5C", b: "#6A8AC8", c: "#3E6A3A" }, landmark: "watertower", glow: ["#FFD27A", "#FF8A5C"],
    weather: "leaves", ambient: ["wind", "crows"], gravity: 1,
    zombie: { skin: ["#8FCB6A", "#7CB85A", "#A2D47A"], cloth: ["#D8463C", "#3A6FD0", "#F2F2EA", "#E8A33A"], pants: ["#3A4A7A", "#5A4A3A", "#2E2E38"], hat: ["none", "cap", "none", "beanie"], eye: "#FFE14A" },
    boss: { name: "Big Mower Moe", kind: "brute", color: "#5AA03A", title: "The lawn guy who never stopped mowing" },
    music: { styles: ["M10", "M02", "M04"], bpm: 124, root: 57 }, accent: "#FFB24A",
  },
  {
    id: "neon", name: "Neon Downtown", blurb: "Rain-slick streets under a forest of neon signs, taxis on fire and a TV tower blinking over the city.", time: "night",
    sky: { top: "#0A0A26", mid: "#3A1A6A", bot: "#B0306A", fog: "#3A1E56", sun: "#FFB0E0", light: "#B0A0FF" },
    ground: ["#2E2E3C", "#36364A", "#26263A"], path: "#1E1E2A", line: "#FFD23F",
    wall: { kind: "barrier", a: "#B8B8C0", b: "#E84A3A" },
    props: ["taxi", "vending", "kiosk", "dumpster", "bench", "car", "bus", "barrel"], cover: 1.1,
    backdrop: { kind: "city", a: "#1A1A3A", b: "#2A2050", c: "#FF3AD8" }, landmark: "tvtower", glow: ["#FF3AD8", "#3AF0FF", "#FFD23F", "#7CFF4F"],
    weather: "rain", ambient: ["city", "rain"], gravity: 1,
    zombie: { skin: ["#8AC87A", "#7AB86E", "#9CD48A"], cloth: ["#2E2E3A", "#4A4A5A", "#E8E8EE", "#B0306A"], pants: ["#22222E", "#3A3A48"], hat: ["none", "none", "hood", "cap"], eye: "#FF4AD8" },
    boss: { name: "The Executive", kind: "titan", color: "#3A3A5A", title: "Board meeting's over. Everybody's fired." },
    music: { styles: ["M10", "M04", "M19"], bpm: 132, root: 58 }, accent: "#FF3AD8",
  },
  {
    id: "docks", name: "Rustwater Docks", blurb: "Container mazes, harbour cranes and a lighthouse sweeping the fog while the tide brings in more of them.", time: "dusk",
    sky: { top: "#2A3A6A", mid: "#C86A5A", bot: "#F0A070", fog: "#9A7A86", sun: "#FFC08A", light: "#FFB898" },
    ground: ["#6A6A70", "#76767E", "#5E5E66"], path: "#4A4A52", line: "#FFC23A",
    wall: { kind: "containers", a: "#C8462E", b: "#2E6AB0" },
    props: ["container", "crate", "forklift", "barrel", "pipe", "boat", "dumpster", "crate"], cover: 1.15,
    backdrop: { kind: "sea", a: "#2A5A8A", b: "#3A4A5A", c: "#C8462E" }, landmark: "lighthouse", glow: ["#FFC23A", "#FF6A3A"],
    weather: "mist", ambient: ["gulls", "wind"], gravity: 1,
    zombie: { skin: ["#86BE78", "#78B06A"], cloth: ["#FF7A2A", "#2E4A7A", "#E8E8E8", "#C83A2E"], pants: ["#2E3A5A", "#3A3A3A"], hat: ["beanie", "none", "hardhat", "bandana"], eye: "#FFD23F" },
    boss: { name: "Captain Barnacle", kind: "colossus", color: "#2E6A8A", title: "Sank with his ship. Came back anyway." },
    music: { styles: ["M13", "M11", "M04"], bpm: 120, root: 55 }, accent: "#FF7A2A",
  },
  {
    id: "carnival", name: "Carnival of Rot", blurb: "A fairground at midnight: the ferris wheel still turning, the carousel still singing, the clowns still smiling.", time: "night",
    sky: { top: "#120A2E", mid: "#4A1A5A", bot: "#C84A6A", fog: "#3A1A44", sun: "#FFD0F0", light: "#C8A0FF" },
    ground: ["#7A5A3A", "#86664A", "#6A4E32"], path: "#C8A86A", line: "#FFE0A0",
    wall: { kind: "striped", a: "#E8343A", b: "#F4F0E6" },
    props: ["booth", "kiosk", "cart", "tent", "barrel", "bench", "crate", "hay"], cover: 1,
    backdrop: { kind: "fair", a: "#3A1A4A", b: "#E8343A", c: "#FFD23F" }, landmark: "ferris", glow: ["#FFD23F", "#FF3A8A", "#3AF0FF", "#7CFF4F"],
    weather: "fireflies", ambient: ["organ", "crickets"], gravity: 1,
    zombie: { skin: ["#9AD47E", "#F0E0D0", "#8AC874"], cloth: ["#E8343A", "#FFD23F", "#3A8AE8", "#A04AE8"], pants: ["#3A2A6A", "#E8343A", "#2E2E2E"], hat: ["clown", "none", "clown", "tophat"], eye: "#FF3A3A" },
    boss: { name: "Ringmaster Grin", kind: "queen", color: "#C8263A", title: "The greatest show on earth — and under it" },
    music: { styles: ["M18", "M05", "M02"], bpm: 128, root: 60 }, accent: "#FF3A8A",
  },
  {
    id: "pines", name: "Pine Ridge Camp", blurb: "Summer camp under a huge moon — cabins, canoes, a fire tower over the lake and fireflies in the pines.", time: "night",
    sky: { top: "#0A1430", mid: "#1E3A5A", bot: "#4A6A8A", fog: "#1E2E44", sun: "#EEF4FF", light: "#9DB4FF" },
    ground: ["#2E5A2A", "#386A30", "#264E24"], path: "#8A6A4A", line: "#B08A5A",
    wall: { kind: "logs", a: "#7A4E2E", b: "#5A3A22" },
    props: ["pine", "cabin", "campfire", "tent", "rock", "boat", "pine", "crate"], cover: 1.1,
    backdrop: { kind: "forest", a: "#16301E", b: "#1E4028", c: "#2A4A6A" }, landmark: "firetower", glow: ["#FFB04A", "#C8FF6A"],
    weather: "fireflies", ambient: ["owl", "crickets"], gravity: 1,
    zombie: { skin: ["#8AC474", "#7AB46A"], cloth: ["#C8342E", "#2E7A3A", "#E8C84A", "#4A4A8A"], pants: ["#5A4A3A", "#3A4A6A"], hat: ["cap", "none", "beanie", "bandana"], eye: "#C8FF6A" },
    boss: { name: "Lumber Lou", kind: "brute", color: "#C8342E", title: "Biggest camp counsellor you'll ever meet" },
    music: { styles: ["M16", "M03", "M13"], bpm: 112, root: 62 }, accent: "#FFB04A",
  },
  {
    id: "motel", name: "Route 99 Motel", blurb: "A desert motel and gas stop under red mesas, a giant neon cowboy sign buzzing over the parking lot.", time: "day",
    sky: { top: "#3A8AE8", mid: "#8AC8F0", bot: "#F0DCB0", fog: "#E8D0A0", sun: "#FFF6D0", light: "#FFF0D0" },
    ground: ["#D8A86A", "#E0B47A", "#C89A5E"], path: "#5A5A62", line: "#F2F2EA",
    wall: { kind: "ranch", a: "#A87A4A", b: "#7A5A3A" },
    props: ["car", "pump", "cactus", "barrel", "rock", "van", "crate", "tower"], cover: 0.95,
    backdrop: { kind: "mesa", a: "#C8603A", b: "#A84A2E", c: "#E8905A" }, landmark: "motelsign", glow: ["#FF4A3A", "#3AF0FF"],
    weather: "sand", ambient: ["desert", "wind"], gravity: 1,
    zombie: { skin: ["#9CC478", "#8AB46A"], cloth: ["#C84A2E", "#3A6AA8", "#E8D0A0", "#5A8A3A"], pants: ["#3A4A7A", "#6A4A2E"], hat: ["cowboy", "cap", "cowboy", "bandana"], eye: "#FFE14A" },
    boss: { name: "Trucker King", kind: "titan", color: "#A84A2E", title: "Ten-four, good buddy. You're next." },
    music: { styles: ["M04", "M15", "M12"], bpm: 118, root: 57 }, accent: "#FF6A3A",
  },
  {
    id: "frost", name: "Glacier Outpost 9", blurb: "A polar research base at dusk, radar domes humming under the aurora and ice cliffs all around.", time: "dusk",
    sky: { top: "#1A2A5A", mid: "#6A6AB0", bot: "#E8A0C0", fog: "#B0B8D8", sun: "#FFE0F0", light: "#C8D8FF" },
    ground: ["#E8F0F8", "#D8E4F0", "#F4F8FC"], path: "#A8B8C8", line: "#5AB8FF",
    wall: { kind: "iceblocks", a: "#B0E0F8", b: "#88C8E8" },
    props: ["snowmobile", "hut", "antenna", "crate", "rock", "barrel", "pine", "dome"], cover: 1,
    backdrop: { kind: "ice", a: "#C8E0F4", b: "#8AB0D8", c: "#5A7AB0" }, landmark: "radar", glow: ["#5AF0FF", "#B08AFF"],
    weather: "snow", ambient: ["ice", "wind"], gravity: 1,
    zombie: { skin: ["#A8D8C8", "#98C8BC"], cloth: ["#E8562E", "#2E8AC8", "#F4F4F4", "#E8C82E"], pants: ["#2E3A5A", "#4A4A5A"], hat: ["hood", "beanie", "hood", "hood"], eye: "#5AF0FF" },
    boss: { name: "Frostbite Colossus", kind: "colossus", color: "#7AC8E8", title: "Thawed out after ten thousand years — hungry" },
    music: { styles: ["M13", "M10", "M18"], bpm: 116, root: 62 }, accent: "#5AF0FF",
  },
  {
    id: "mall", name: "Mega Mall Plaza", blurb: "The biggest mall in the state: fountains, kiosks, carts everywhere and a glass dome glittering over the sale.", time: "day",
    sky: { top: "#4A8AE8", mid: "#A0D0F8", bot: "#E8F0F8", fog: "#D8E8F4", sun: "#FFFFF0", light: "#FFFFFF" },
    ground: ["#E8E0D4", "#F0E8DC", "#DCD4C8"], path: "#C8B8A8", line: "#E86A8A",
    wall: { kind: "planters", a: "#E8E0D0", b: "#4AA83A" },
    props: ["kiosk", "fountain", "bench", "cart", "vending", "tree", "kiosk", "crate"], cover: 1,
    backdrop: { kind: "mall", a: "#E8E4DC", b: "#4AA8E8", c: "#E8436A" }, landmark: "malldome", glow: ["#E8436A", "#4AE8C8", "#FFD23F"],
    weather: "clear", ambient: ["chimes", "city"], gravity: 1,
    zombie: { skin: ["#92CC7C", "#86C070"], cloth: ["#E8436A", "#4AA8E8", "#FFD23F", "#7A4AE8"], pants: ["#3A4A7A", "#E8E0D0", "#2E2E2E"], hat: ["none", "cap", "none", "none"], eye: "#FF4A6A" },
    boss: { name: "Big Sale Betty", kind: "queen", color: "#E8436A", title: "Everything must go. Especially you." },
    music: { styles: ["M06", "M20", "M05"], bpm: 126, root: 60 }, accent: "#E8436A",
  },
  {
    id: "refinery", name: "Toxic Refinery", blurb: "Pipes, tanks and green ooze under flaring smokestacks — the leak that started it all.", time: "dusk",
    sky: { top: "#1E2A1E", mid: "#5A6A2E", bot: "#C8A84A", fog: "#5A6A3A", sun: "#E8FF8A", light: "#D8F0A0" },
    ground: ["#4A4A3E", "#55554A", "#3E3E34"], path: "#2E2E28", line: "#FFD23F",
    wall: { kind: "hazard", a: "#FFD23F", b: "#2E2E2E" },
    props: ["toxic", "pipe", "tank", "barrel", "crate", "container", "toxic", "forklift"], cover: 1.1,
    backdrop: { kind: "plant", a: "#3A3A34", b: "#5A5A4A", c: "#9AFF3A" }, landmark: "stacks", glow: ["#9AFF3A", "#FF8A2A"],
    weather: "spores", ambient: ["machines", "alarm"], gravity: 1,
    zombie: { skin: ["#A8E05A", "#98D04E"], cloth: ["#FFD23F", "#E8E8E8", "#FF8A2A", "#4A8A3A"], pants: ["#FFD23F", "#3A3A3A"], hat: ["hazmat", "hardhat", "hazmat", "none"], eye: "#9AFF3A" },
    boss: { name: "Sludge Titan", kind: "abom", color: "#7AC82E", title: "Made of everything they poured down the drain" },
    music: { styles: ["M19", "M04", "M11"], bpm: 136, root: 55 }, accent: "#9AFF3A",
  },
  {
    id: "rooftops", name: "Skyline Rooftops", blurb: "Forty floors up at sunset: AC units, water tanks, a stranded helicopter and the whole city burning below.", time: "golden",
    sky: { top: "#2A4AA8", mid: "#E87A5A", bot: "#FFC88A", fog: "#E8A07A", sun: "#FFE0A0", light: "#FFC890" },
    ground: ["#8A8A90", "#96969C", "#7E7E84"], path: "#6A6A72", line: "#FFD23F",
    wall: { kind: "parapet", a: "#B8B0A8", b: "#8A827A" },
    props: ["acunit", "watertank", "antenna", "vent", "crate", "pipe", "acunit", "barrel"], cover: 1.05,
    backdrop: { kind: "towers", a: "#5A5A7A", b: "#3A3A5A", c: "#FFC23A" }, landmark: "helicopter", glow: ["#FFC23A", "#FF5A3A"],
    weather: "clear", ambient: ["wind", "city"], gravity: 1,
    zombie: { skin: ["#8CC87A", "#7EBA6C"], cloth: ["#2E2E3A", "#FF8A2A", "#E8E8E8", "#3A5A8A"], pants: ["#2E2E3A", "#3A4A6A"], hat: ["helmet", "hardhat", "none", "cap"], eye: "#FFD23F" },
    boss: { name: "Rotor Ripper", kind: "titan", color: "#4A4A5A", title: "Fell out of the last chopper. Didn't stay down." },
    music: { styles: ["M02", "M10", "M12"], bpm: 130, root: 59 }, accent: "#FFC23A",
  },
  {
    id: "temple", name: "Lantern Temple", blurb: "Red lanterns, stone lions and cherry blossoms drifting past a pagoda high on the mountain.", time: "night",
    sky: { top: "#140A2A", mid: "#4A1A3A", bot: "#C84A4A", fog: "#3A1A2E", sun: "#FFE0C8", light: "#FFB8A0" },
    ground: ["#6A6A5A", "#767666", "#5E5E50"], path: "#9A8A7A", line: "#C8342E",
    wall: { kind: "shrine", a: "#C8342E", b: "#3A2A2A" },
    props: ["lantern", "shrine", "lion", "bamboo", "cherry", "rock", "lantern", "bench"], cover: 1,
    backdrop: { kind: "mountains", a: "#2A1A3A", b: "#4A2A4A", c: "#FF8AA8" }, landmark: "pagoda", glow: ["#FF5A3A", "#FFD27A"],
    weather: "petals", ambient: ["chimes", "wind"], gravity: 1,
    zombie: { skin: ["#94CC80", "#86BE72"], cloth: ["#2E2E3A", "#C8342E", "#E8D8C0", "#3A5A8A"], pants: ["#2E2E3A", "#3A2A2A"], hat: ["wrap", "straw", "none", "wrap"], eye: "#FF5A3A" },
    boss: { name: "Oni Shogun", kind: "colossus", color: "#C8342E", title: "Horned, armoured and very, very angry" },
    music: { styles: ["M08", "M13", "M06"], bpm: 120, root: 62 }, accent: "#FF5A3A",
  },
  {
    id: "bayou", name: "Gatormouth Bayou", blurb: "Stilt shacks, cypress knees and a rusting paddle steamer half sunk in the green mist.", time: "dusk",
    sky: { top: "#1E2E3A", mid: "#5A6A4A", bot: "#C8A86A", fog: "#5A6A52", sun: "#FFE0A0", light: "#D8E0A8" },
    ground: ["#4A5A2E", "#56663A", "#3E4E26"], path: "#6A5A3A", line: "#8A7A4A",
    wall: { kind: "driftwood", a: "#6A5A42", b: "#4A3E2E" },
    props: ["shack", "boat", "cypress", "crate", "barrel", "rock", "cypress", "hay"], cover: 1.05,
    backdrop: { kind: "swamp", a: "#1E2E22", b: "#2E3E2A", c: "#5A7A4A" }, landmark: "steamer", glow: ["#C8FF6A", "#FFB04A"],
    weather: "mist", ambient: ["frogs", "crickets"], gravity: 1,
    zombie: { skin: ["#7AA868", "#6E9A5C"], cloth: ["#4A6A3A", "#C8A86A", "#6A4A3A", "#E8E0C8"], pants: ["#3A4A2E", "#4A3A2E"], hat: ["straw", "cap", "none", "bandana"], eye: "#C8FF6A" },
    boss: { name: "Swamp King", kind: "abom", color: "#4A7A3A", title: "Half man, half gator, all bad news" },
    music: { styles: ["M14", "M16", "M03"], bpm: 108, root: 55 }, accent: "#C8FF6A",
  },
  {
    id: "base", name: "Fort Ironclad", blurb: "A locked-down army base: sandbags, tanks, searchlights and a giant radar dish turning on the ridge.", time: "day",
    sky: { top: "#3A7AC8", mid: "#9ABCD8", bot: "#D8D8C8", fog: "#C8CCC0", sun: "#FFF8E0", light: "#FFF4E0" },
    ground: ["#7A7A52", "#86865E", "#6E6E48"], path: "#8A8478", line: "#F2F2EA",
    wall: { kind: "concrete", a: "#A8A498", b: "#7A766A" },
    props: ["sandbags", "jeep", "tank", "crate", "container", "tower", "sandbags", "barrel"], cover: 1.15,
    backdrop: { kind: "hangars", a: "#7A7A6A", b: "#5A6A4A", c: "#8A9A6A" }, landmark: "dish", glow: ["#FF3A3A", "#FFD23F"],
    weather: "clear", ambient: ["radio", "wind"], gravity: 1,
    zombie: { skin: ["#8ABE72", "#7CB066"], cloth: ["#5A6A3A", "#6A7A4A", "#4A5A32", "#8A8A5A"], pants: ["#4A5A32", "#5A6A3A"], hat: ["helmet", "helmet", "cap", "none"], eye: "#FF3A3A" },
    boss: { name: "General Rot", kind: "titan", color: "#4A5A32", title: "Still giving orders. To the dead." },
    music: { styles: ["M17", "M12", "M13"], bpm: 124, root: 57 }, accent: "#FFD23F",
  },
  {
    id: "graveyard", name: "Hollow Hill", blurb: "A cemetery on the hill under a giant moon, crypts open, bats out and a mansion lit up on the ridge.", time: "night",
    sky: { top: "#0A0A1E", mid: "#2A1E4A", bot: "#5A4A7A", fog: "#2A2240", sun: "#F4F0FF", light: "#B8A8FF" },
    ground: ["#3A4A2E", "#445434", "#323E28"], path: "#6A6458", line: "#8A8478",
    wall: { kind: "ironfence", a: "#2E2E36", b: "#5A5A66" },
    props: ["tomb", "crypt", "deadtree", "pumpkin", "tomb", "rock", "lantern", "tomb"], cover: 1.1,
    backdrop: { kind: "hills", a: "#1A1A30", b: "#2A2A44", c: "#FFB04A" }, landmark: "mansion", glow: ["#FFB04A", "#8AFF6A"],
    weather: "mist", ambient: ["owl", "crows"], gravity: 1,
    zombie: { skin: ["#A0B890", "#B0C4A0", "#90A880"], cloth: ["#2E2E3A", "#5A3A5A", "#E8E0D0", "#3A2E2E"], pants: ["#22222A", "#3A2E3A"], hat: ["tophat", "none", "none", "hood"], eye: "#8AFF6A" },
    boss: { name: "The Gravekeeper", kind: "queen", color: "#3A3A4A", title: "He dug every grave here. Now he's filling them." },
    music: { styles: ["M18", "M13", "M04"], bpm: 114, root: 58 }, accent: "#8AFF6A",
  },
  {
    id: "volcano", name: "Magma Labs", blurb: "A secret lab on the slope of an erupting volcano — lava rivers, red skies and ash falling like snow.", time: "dusk",
    sky: { top: "#1A0A0A", mid: "#6A1E14", bot: "#E8602A", fog: "#5A2A1E", sun: "#FFB06A", light: "#FFA070" },
    ground: ["#3A2E2E", "#463838", "#2E2424"], path: "#5A4A44", line: "#FF6A2A",
    wall: { kind: "lavarock", a: "#2E2424", b: "#FF5A1E" },
    props: ["vent", "labcrate", "rock", "pipe", "tank", "crate", "rock", "barrel"], cover: 1.05,
    backdrop: { kind: "lava", a: "#2A1A1A", b: "#4A2A22", c: "#FF6A1E" }, landmark: "volcano", glow: ["#FF6A1E", "#FFD23F"],
    weather: "embers", ambient: ["lava", "machines"], gravity: 1,
    zombie: { skin: ["#C8A07A", "#8AB46A"], cloth: ["#F0F0F0", "#E8E8E8", "#FF6A2A", "#3A3A3A"], pants: ["#3A3A48", "#2E2E2E"], hat: ["none", "hazmat", "none", "none"], eye: "#FF6A1E" },
    boss: { name: "Molten Maw", kind: "abom", color: "#E84A1E", title: "The experiment that ate the lab" },
    music: { styles: ["M19", "M12", "M02"], bpm: 138, root: 55 }, accent: "#FF6A1E",
  },
  {
    id: "metro", name: "Sunken Metro", blurb: "An elevated metro yard in the rain: stopped trains, tiled pillars and the night line rumbling overhead.", time: "night",
    sky: { top: "#0E1424", mid: "#26304A", bot: "#4A5A7A", fog: "#262E44", sun: "#E0E8FF", light: "#A8B8E8" },
    ground: ["#5A5E66", "#646870", "#50545C"], path: "#3A3E46", line: "#FFD23F",
    wall: { kind: "tiles", a: "#D8D0B8", b: "#3A8A6A" },
    props: ["train", "pillar", "bench", "turnstile", "vending", "crate", "pillar", "dumpster"], cover: 1.15,
    backdrop: { kind: "elevated", a: "#2A2E3E", b: "#3A3E52", c: "#FFD23F" }, landmark: "trainbridge", glow: ["#FFD23F", "#3AF0FF", "#FF3A3A"],
    weather: "rain", ambient: ["drip", "city"], gravity: 1,
    zombie: { skin: ["#8CC67C", "#80B870"], cloth: ["#3A3A4A", "#8A2E2E", "#E8E0D0", "#2E5A8A"], pants: ["#2E2E3A", "#3A3A4A"], hat: ["none", "cap", "beanie", "none"], eye: "#FFD23F" },
    boss: { name: "The Conductor", kind: "colossus", color: "#2E3A5A", title: "Last train's leaving. You're on it." },
    music: { styles: ["M11", "M04", "M10"], bpm: 140, root: 57 }, accent: "#FFD23F",
  },
  {
    id: "pyramid", name: "Sandsea Dig", blurb: "An archaeology dig at the foot of the great pyramids — palms, obelisks and the sand blowing in.", time: "day",
    sky: { top: "#3A8AD8", mid: "#A0C8E8", bot: "#F4E0B0", fog: "#F0D8A8", sun: "#FFF8D8", light: "#FFF0C8" },
    ground: ["#E8C890", "#F0D4A0", "#DCBC84"], path: "#C8A870", line: "#A8884E",
    wall: { kind: "sandstone", a: "#D8B47A", b: "#B8945A" },
    props: ["digtent", "obelisk", "palm", "crate", "jeep", "rock", "obelisk", "barrel"], cover: 1,
    backdrop: { kind: "dunes", a: "#E8C080", b: "#D8A860", c: "#C8904A" }, landmark: "pyramid", glow: ["#FFD23F", "#3AE8FF"],
    weather: "sand", ambient: ["desert", "wind"], gravity: 1,
    zombie: { skin: ["#E8DCC0", "#D8CCAE", "#C8BC9E"], cloth: ["#E8DCC0", "#D8C8A0", "#C8B48A", "#3A8AE8"], pants: ["#D8CCAE", "#C8B89A"], hat: ["wrap", "wrap", "none", "wrap"], eye: "#3AE8FF" },
    boss: { name: "Pharaoh Kha-Zom", kind: "queen", color: "#D8A83A", title: "Woke up after four thousand years. Grumpy." },
    music: { styles: ["M07", "M08", "M13"], bpm: 120, root: 62 }, accent: "#FFD23F",
  },
  {
    id: "castle", name: "Old Kingdom", blurb: "A castle courtyard at sunset — hay carts, banners, a wishing well and the king's towers above the gate.", time: "golden",
    sky: { top: "#3A5AB0", mid: "#E89A6A", bot: "#FFD8A0", fog: "#E8B88A", sun: "#FFE8B0", light: "#FFD8A8" },
    ground: ["#7A8A4A", "#869656", "#6E7E40"], path: "#A89A82", line: "#8A7E68",
    wall: { kind: "battlement", a: "#A8A090", b: "#7A7266" },
    props: ["cart", "hay", "well", "banner", "barrel", "crate", "tree", "tent"], cover: 1,
    backdrop: { kind: "kingdom", a: "#8A8478", b: "#5A6A8A", c: "#C8342E" }, landmark: "castle", glow: ["#FFB04A", "#FFD23F"],
    weather: "petals", ambient: ["crows", "wind"], gravity: 1,
    zombie: { skin: ["#92C67C", "#86BA70"], cloth: ["#8A8A96", "#C8342E", "#3A5AB0", "#8A6A3A"], pants: ["#4A3A2E", "#5A5A66"], hat: ["helmet", "none", "crown", "straw"], eye: "#FFB04A" },
    boss: { name: "The Rotten King", kind: "titan", color: "#8A2E8A", title: "Long live the king. Unfortunately." },
    music: { styles: ["M13", "M17", "M16"], bpm: 118, root: 60 }, accent: "#FFB04A",
  },
  {
    id: "moon", name: "Lunar Base Echo", blurb: "A moon base under a black sky with the Earth hanging huge overhead — low gravity, big jumps, bigger trouble.", time: "night",
    sky: { top: "#02020A", mid: "#0A0A1E", bot: "#1E1E3A", fog: "#0E0E22", sun: "#FFFFFF", light: "#D8E0FF" },
    ground: ["#9A9AA4", "#A6A6B0", "#8E8E98"], path: "#6A6A74", line: "#3AF0FF",
    wall: { kind: "metalfence", a: "#C8CCD8", b: "#3AF0FF" },
    props: ["rover", "dome", "antenna", "crate", "rock", "tank", "dome", "labcrate"], cover: 1,
    backdrop: { kind: "craters", a: "#7A7A84", b: "#5A5A66", c: "#3AF0FF" }, landmark: "earth", glow: ["#3AF0FF", "#B08AFF", "#FF3A8A"],
    weather: "stars", ambient: ["hum", "radio"], gravity: 0.55,
    zombie: { skin: ["#9AD4A8", "#8CC49A"], cloth: ["#F0F0F4", "#E8E8EE", "#FF8A2A", "#3A8AE8"], pants: ["#E8E8EE", "#C8CCD8"], hat: ["fishbowl", "fishbowl", "none", "fishbowl"], eye: "#3AF0FF" },
    boss: { name: "The Moon Maw", kind: "abom", color: "#6A5AA8", title: "Something came back on the last shuttle" },
    music: { styles: ["M10", "M05", "M09"], bpm: 128, root: 58 }, accent: "#3AF0FF",
  },
  {
    id: "hive", name: "The Hive Core", blurb: "Ground zero: a ruined city grown over with pulsing hive, spores in the purple air and the Mother Spire above.", time: "dusk",
    sky: { top: "#14061E", mid: "#4A1A5A", bot: "#B04A8A", fog: "#3A1446", sun: "#FF8AE0", light: "#E0A0FF" },
    ground: ["#3A2A3E", "#46344A", "#2E2232"], path: "#5A3A5E", line: "#C84AFF",
    wall: { kind: "flesh", a: "#8A3A6A", b: "#C84AFF" },
    props: ["pod", "tendril", "wreck", "rock", "pod", "car", "tendril", "barrel"], cover: 1.1,
    backdrop: { kind: "ruins", a: "#2A1A2E", b: "#3E2442", c: "#C84AFF" }, landmark: "spire", glow: ["#C84AFF", "#7CFF4F", "#FF3A8A"],
    weather: "spores", ambient: ["hum", "drip"], gravity: 1,
    zombie: { skin: ["#B07AC8", "#9A6AB0", "#7CC86A"], cloth: ["#3A2A3E", "#5A3A5E", "#2E2E2E", "#8A3A6A"], pants: ["#2E222E", "#3A2A3E"], hat: ["horns", "none", "hood", "horns"], eye: "#7CFF4F" },
    boss: { name: "Mother Hive", kind: "queen", color: "#8A2EA8", title: "Every zombie you've met was one of hers" },
    music: { styles: ["M12", "M19", "M02"], bpm: 142, root: 56 }, accent: "#C84AFF",
  },
];

export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
const BY_ID = new Map(WORLDS.map((w) => [w.id, w] as const));
export const worldOf = (id: WorldId) => BY_ID.get(id) ?? WORLDS[0];
/** the world a designed stage is in (remix stages pick their own) */
export const worldIndexOf = (stage: number) => Math.min(WORLDS.length - 1, Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
