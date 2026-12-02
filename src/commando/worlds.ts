// Cubeland Commando — the twenty regions of Cubeland. Each is a valley you fight in (a field of grass, sand, snow or
// stone blocks with its own cover) ringed by a deep voxel landscape: hills, mountains with snowcaps, dunes, mesas,
// cliffs with waterfalls, cave walls, floating islands, ice spikes or lava fields — each with its own trees and
// buildings on the slopes, a big living landmark, its own sky, light, fog and weather, ambience, mob tint, boss and
// band. And over every region, the Rift: a glowing crack in the sky that the Mob Legion pours out of. Fifty stages per
// region (1,000 designed stages), then endless remixes that mix the regions.

export type WorldId =
  | "meadow" | "birch" | "desert" | "jungle" | "frostpeak" | "mushroom" | "mesa" | "blossom" | "caverns" | "swamp"
  | "coast" | "ember" | "crystal" | "skyisles" | "pumpkin" | "cove" | "ruins" | "clockwork" | "aurora" | "rift";
export type TimeOfDay = "day" | "golden" | "dusk" | "night";
export type Weather = "clear" | "rain" | "snow" | "ash" | "embers" | "fireflies" | "sand" | "spores" | "petals" | "mist" | "stars" | "leaves" | "sparkles";
export type Ambient = "wind" | "rain" | "gulls" | "crickets" | "birds" | "owl" | "desert" | "ice" | "chimes" | "frogs" | "crows" | "lava" | "drip" | "hum" | "waves" | "jungle" | "gears" | "bells";
export type Shape = "hills" | "mountains" | "dunes" | "canyon" | "cave" | "islands" | "cliffs" | "spikes";
export type Landmark =
  | "bigoak" | "waterfall" | "pyramid" | "ziggurat" | "icecastle" | "mushtower" | "arch" | "pagoda" | "geode" | "witchtower"
  | "lighthouse" | "fortress" | "spire" | "skytemple" | "manor" | "ship" | "colossus" | "clocktower" | "icetree" | "riftgate";
export type PropKind =
  | "oak" | "birch" | "pine" | "palm" | "jungle" | "cactus" | "mushroom" | "cherry" | "deadtree" | "rock" | "ore" | "crate" | "hay" | "barrel"
  | "ruin" | "well" | "lamp" | "pumpkin" | "tomb" | "crystal" | "coral" | "anchor" | "gears" | "icespike" | "lavarock" | "stump" | "bush"
  | "tent" | "cart" | "obelisk" | "statue" | "bones" | "cannon" | "lantern";
export type BossKind = "golem" | "queen" | "colossus" | "monarch" | "herald";

export interface World {
  id: WorldId; name: string; blurb: string; time: TimeOfDay;
  sky: { top: string; mid: string; bot: string; fog: string; sun: string; light: string };
  /** the field's top blocks (a few shades), the side / dirt, the paths */
  ground: [string, string, string]; dirt: string; path: string; flowers: string[];
  /** the land round the valley */
  land: { shape: Shape; top: [string, string]; side: [string, string]; deep: string; snow?: string; water?: string; lava?: boolean; height: number };
  props: PropKind[]; cover: number; trees: PropKind[];
  landmark: Landmark; glow: string[];
  weather: Weather; ambient: Ambient[]; gravity: number;
  /** how the Legion looks here: a tint on the mobs and the eye glow */
  mob: { tint: string; k: number; eye: string };
  boss: { name: string; kind: BossKind; color: string; title: string };
  music: { styles: [string, string, string]; bpm: number; root: number };
  accent: string; rift: string;
}

export const STAGES_PER_WORLD = 50;

export const WORLDS: World[] = [
  {
    id: "meadow", name: "Greenhollow Meadows", blurb: "Rolling green hills, windmills and the oldest oak in Cubeland — the first valley the Rift cracked open over.", time: "day",
    sky: { top: "#3E86E8", mid: "#8CC8F4", bot: "#DDF0FA", fog: "#C4E2F4", sun: "#FFF8D8", light: "#FFF6E4" },
    ground: ["#5DB83A", "#69C444", "#52A834"], dirt: "#8A5A36", path: "#B08A58", flowers: ["#FF5A6A", "#FFD23F", "#F4F4FF", "#5A8AFF"],
    land: { shape: "hills", top: ["#5DB83A", "#4FA632"], side: ["#8A5A36", "#7A4E2E"], deep: "#7A7A80", height: 16 },
    props: ["oak", "rock", "hay", "crate", "bush", "well", "oak", "cart"], cover: 1, trees: ["oak", "oak", "birch"],
    landmark: "bigoak", glow: ["#FFD27A", "#FFF0B0"], weather: "leaves", ambient: ["birds", "wind"], gravity: 1,
    mob: { tint: "#6AC84A", k: 0.0, eye: "#FFE14A" },
    boss: { name: "Old Rootjaw", kind: "golem", color: "#6A8A4A", title: "The hill that got up and walked" },
    music: { styles: ["M10", "M02", "M16"], bpm: 122, root: 60 }, accent: "#7CE84A", rift: "#C84AFF",
  },
  {
    id: "birch", name: "Birchwater Lakes", blurb: "White birch woods round still blue lakes at golden hour, a waterfall pouring off the cliffs.", time: "golden",
    sky: { top: "#3A5AC8", mid: "#F2A86E", bot: "#FFDCA0", fog: "#F4C89A", sun: "#FFE6A8", light: "#FFD8A4" },
    ground: ["#7CC048", "#88CC52", "#6EB03E"], dirt: "#8A6040", path: "#C8A070", flowers: ["#FFFFFF", "#FFD23F", "#FF8AC8"],
    land: { shape: "cliffs", top: ["#7CC048", "#6AAE3C"], side: ["#9A9AA0", "#86868C"], deep: "#6E6E74", water: "#3A7AC8", height: 26 },
    props: ["birch", "rock", "stump", "bush", "crate", "birch", "lamp", "tent"], cover: 1.05, trees: ["birch", "birch", "oak"],
    landmark: "waterfall", glow: ["#FFD27A", "#FFB04A"], weather: "fireflies", ambient: ["birds", "frogs"], gravity: 1,
    mob: { tint: "#9ACF6A", k: 0.2, eye: "#FFB04A" },
    boss: { name: "Pike Mother", kind: "queen", color: "#3A7AA8", title: "Something big lives at the bottom of the lake" },
    music: { styles: ["M16", "M03", "M13"], bpm: 112, root: 62 }, accent: "#FFB04A", rift: "#B04AFF",
  },
  {
    id: "desert", name: "Sunscorch Dunes", blurb: "Golden dunes under a white-hot sun, cactus gardens and a sandstone pyramid buried to its shoulders.", time: "day",
    sky: { top: "#3A8AD8", mid: "#A0CCE8", bot: "#F4E2B4", fog: "#F0DCA8", sun: "#FFFBE0", light: "#FFF2CC" },
    ground: ["#E8CC8A", "#F0D49A", "#DCBE7E"], dirt: "#D0A860", path: "#C89A58", flowers: ["#E8434A", "#FFD23F"],
    land: { shape: "dunes", top: ["#E8CC8A", "#DCBC78"], side: ["#D8B470", "#C8A060"], deep: "#C09048", height: 12 },
    props: ["cactus", "rock", "obelisk", "barrel", "bones", "cactus", "ruin", "tent"], cover: 0.95, trees: ["cactus", "palm"],
    landmark: "pyramid", glow: ["#FFD23F", "#3AE8FF"], weather: "sand", ambient: ["desert", "wind"], gravity: 1,
    mob: { tint: "#D8C090", k: 0.35, eye: "#3AE8FF" },
    boss: { name: "Pharaoh Sandmaw", kind: "monarch", color: "#D8A83A", title: "Asleep under the dunes for a thousand years" },
    music: { styles: ["M07", "M08", "M15"], bpm: 120, root: 62 }, accent: "#FFC23A", rift: "#FF4AD8",
  },
  {
    id: "jungle", name: "Jade Jungle", blurb: "A steaming jungle at dusk, vines hanging off giant trees round a stepped temple of mossy stone.", time: "dusk",
    sky: { top: "#1E3A5A", mid: "#C86A5A", bot: "#F0A070", fog: "#5A7A5A", sun: "#FFC08A", light: "#FFC0A0" },
    ground: ["#3E9A2E", "#48A836", "#368A28"], dirt: "#6A4A2E", path: "#8A7A5A", flowers: ["#FF3A8A", "#FFD23F", "#FF8A2A"],
    land: { shape: "hills", top: ["#2E8A2A", "#3A9A30"], side: ["#6A4A2E", "#5A3E26"], deep: "#5A6A5A", water: "#2A6A5A", height: 22 },
    props: ["jungle", "bush", "ruin", "rock", "statue", "jungle", "crate", "lantern"], cover: 1.15, trees: ["jungle", "jungle", "palm"],
    landmark: "ziggurat", glow: ["#7CFF4F", "#FFB04A"], weather: "mist", ambient: ["jungle", "frogs"], gravity: 1,
    mob: { tint: "#4ACF7A", k: 0.3, eye: "#FF5A3A" },
    boss: { name: "Vinecrown", kind: "queen", color: "#3E8A3A", title: "The jungle's own idea of a guard dog" },
    music: { styles: ["M14", "M08", "M03"], bpm: 116, root: 57 }, accent: "#3EE88A", rift: "#FF3AD8",
  },
  {
    id: "frostpeak", name: "Frostpeak Summit", blurb: "Snow fields high in the mountains, ice spikes and a frozen castle glittering on the peak.", time: "day",
    sky: { top: "#2E6AD0", mid: "#9AC8F4", bot: "#E8F4FC", fog: "#D8E8F8", sun: "#FFFFF4", light: "#F4F8FF" },
    ground: ["#F2F6FA", "#E4ECF4", "#FAFCFF"], dirt: "#8A9AAC", path: "#B8C8D8", flowers: ["#5AB8FF", "#B08AFF"],
    land: { shape: "mountains", top: ["#F4F8FC", "#E4ECF4"], side: ["#8A96A8", "#7A8698"], deep: "#6A7688", snow: "#FFFFFF", height: 44 },
    props: ["pine", "icespike", "rock", "crate", "tent", "pine", "lamp", "icespike"], cover: 1, trees: ["pine", "pine", "icespike"],
    landmark: "icecastle", glow: ["#5AF0FF", "#B08AFF"], weather: "snow", ambient: ["ice", "wind"], gravity: 1,
    mob: { tint: "#A8D8F0", k: 0.45, eye: "#5AF0FF" },
    boss: { name: "Frostbite Colossus", kind: "colossus", color: "#7AC8E8", title: "Thawed out after ten thousand winters — hungry" },
    music: { styles: ["M13", "M10", "M18"], bpm: 116, root: 62 }, accent: "#5AF0FF", rift: "#9A4AFF",
  },
  {
    id: "mushroom", name: "Mushroom Isles", blurb: "Spongy purple ground and mushrooms the size of houses, glowing caps lighting a tower of toadstools.", time: "golden",
    sky: { top: "#4A3AA8", mid: "#E88AA8", bot: "#FFD0B0", fog: "#E8A8B8", sun: "#FFE0C0", light: "#FFD0C8" },
    ground: ["#8A6AA8", "#9A78B8", "#7A5A98"], dirt: "#5A4A5A", path: "#B8A8C8", flowers: ["#FF5A6A", "#FFF0F0", "#7CFF4F"],
    land: { shape: "islands", top: ["#8A6AA8", "#7A5A98"], side: ["#5A4A5A", "#4E3E4E"], deep: "#3E323E", water: "#4A6AC8", height: 12 },
    props: ["mushroom", "mushroom", "rock", "bush", "crate", "stump", "lantern", "mushroom"], cover: 1.1, trees: ["mushroom", "mushroom"],
    landmark: "mushtower", glow: ["#FF5A6A", "#7CFF4F", "#FFD23F"], weather: "spores", ambient: ["chimes", "frogs"], gravity: 1,
    mob: { tint: "#C88AE8", k: 0.4, eye: "#7CFF4F" },
    boss: { name: "King Fungo", kind: "monarch", color: "#C84A6A", title: "A crown of spores and a very bad temper" },
    music: { styles: ["M18", "M05", "M06"], bpm: 126, root: 60 }, accent: "#FF6A9A", rift: "#3AF0FF",
  },
  {
    id: "mesa", name: "Redrock Mesa", blurb: "Striped red and orange mesas, a stone arch over the canyon and the sun going down behind it.", time: "golden",
    sky: { top: "#3A5AB0", mid: "#F09A6A", bot: "#FFD2A0", fog: "#F0B888", sun: "#FFE0A0", light: "#FFCC98" },
    ground: ["#D8905A", "#E09C66", "#C8824E"], dirt: "#B86A3E", path: "#E8B888", flowers: ["#FFD23F", "#F4F4F4"],
    land: { shape: "canyon", top: ["#C8824E", "#B8744A"], side: ["#C8603A", "#E8A060"], deep: "#8A4A2E", height: 34 },
    props: ["cactus", "rock", "deadtree", "barrel", "cart", "bones", "rock", "tent"], cover: 1, trees: ["deadtree", "cactus"],
    landmark: "arch", glow: ["#FF8A3A", "#FFD23F"], weather: "sand", ambient: ["desert", "crows"], gravity: 1,
    mob: { tint: "#E8A070", k: 0.35, eye: "#FFD23F" },
    boss: { name: "Canyon Crusher", kind: "golem", color: "#B85A3A", title: "Carved out of the mesa itself" },
    music: { styles: ["M04", "M15", "M12"], bpm: 118, root: 57 }, accent: "#FF8A3A", rift: "#C84AFF",
  },
  {
    id: "blossom", name: "Blossom Valley", blurb: "Pink cherry trees, lantern bridges and petals drifting past a pagoda on the hill.", time: "day",
    sky: { top: "#4A8AE8", mid: "#B8DAF4", bot: "#FCEAF2", fog: "#F4DCE8", sun: "#FFF8F0", light: "#FFF4F4" },
    ground: ["#78C850", "#84D45A", "#6CB846"], dirt: "#7A5A42", path: "#D8C8B0", flowers: ["#FFB0C8", "#FFFFFF", "#FF7AA8"],
    land: { shape: "hills", top: ["#78C850", "#6AB844"], side: ["#7A5A42", "#6A4E38"], deep: "#7A7480", water: "#5AA8E8", height: 20 },
    props: ["cherry", "lantern", "rock", "bush", "statue", "cherry", "well", "crate"], cover: 1, trees: ["cherry", "cherry", "pine"],
    landmark: "pagoda", glow: ["#FF5A3A", "#FFD27A"], weather: "petals", ambient: ["chimes", "birds"], gravity: 1,
    mob: { tint: "#E8A0C0", k: 0.25, eye: "#FF5A6A" },
    boss: { name: "Oni Blossomfang", kind: "herald", color: "#C8342E", title: "Horned, armoured and very, very angry" },
    music: { styles: ["M08", "M13", "M06"], bpm: 120, root: 62 }, accent: "#FF7AB0", rift: "#7A3CFF",
  },
  {
    id: "caverns", name: "Glowstone Caverns", blurb: "Deep underground: walls of stone, rivers of light, crystals and a giant glowing geode in the dark.", time: "night",
    sky: { top: "#0A0A16", mid: "#161628", bot: "#24243C", fog: "#1A1A2E", sun: "#BFD8FF", light: "#9AB4FF" },
    ground: ["#6A6A74", "#76767E", "#5E5E68"], dirt: "#4A4A54", path: "#8A8A94", flowers: ["#3AF0FF", "#7CFF4F"],
    land: { shape: "cave", top: ["#5E5E68", "#54545E"], side: ["#4A4A54", "#5A5A64"], deep: "#2E2E38", water: "#2A4A8A", height: 30 },
    props: ["ore", "crystal", "rock", "cart", "lamp", "crate", "ore", "barrel"], cover: 1.15, trees: ["crystal", "rock"],
    landmark: "geode", glow: ["#3AF0FF", "#FFD23F", "#7CFF4F"], weather: "sparkles", ambient: ["drip", "hum"], gravity: 1,
    mob: { tint: "#8AA8C8", k: 0.4, eye: "#3AF0FF" },
    boss: { name: "The Deepdigger", kind: "golem", color: "#5A6A8A", title: "It dug all these caves. With its face." },
    music: { styles: ["M11", "M19", "M04"], bpm: 128, root: 55 }, accent: "#3AF0FF", rift: "#FF4AD8",
  },
  {
    id: "swamp", name: "Murkfen Swamp", blurb: "Green mist over black water, crooked trees and a witch's tower leaning out of the bog.", time: "dusk",
    sky: { top: "#1E2E3A", mid: "#5A6A4A", bot: "#C8A86A", fog: "#5A6A52", sun: "#FFE0A0", light: "#D8E0A8" },
    ground: ["#4E6A32", "#58763A", "#44602C"], dirt: "#3E3A2A", path: "#6A5A3A", flowers: ["#C8FF6A", "#B08AFF"],
    land: { shape: "hills", top: ["#4E6A32", "#425A2A"], side: ["#3E3A2A", "#4A4432"], deep: "#3A3A34", water: "#2E3E2A", height: 10 },
    props: ["deadtree", "bush", "stump", "rock", "lantern", "barrel", "deadtree", "bones"], cover: 1.05, trees: ["deadtree", "oak"],
    landmark: "witchtower", glow: ["#C8FF6A", "#B08AFF"], weather: "mist", ambient: ["frogs", "crickets"], gravity: 1,
    mob: { tint: "#7AA868", k: 0.5, eye: "#C8FF6A" },
    boss: { name: "Bogmother", kind: "monarch", color: "#4A7A3A", title: "Half swamp, half slime, all bad news" },
    music: { styles: ["M14", "M16", "M03"], bpm: 108, root: 55 }, accent: "#C8FF6A", rift: "#C84AFF",
  },
  {
    id: "coast", name: "Coral Coast", blurb: "White sand, turquoise sea, coral reefs in the shallows and a striped lighthouse on the point.", time: "day",
    sky: { top: "#2E8AE8", mid: "#8AD0F4", bot: "#E0F4FC", fog: "#C8ECF8", sun: "#FFFCE8", light: "#FFF8EC" },
    ground: ["#F2E2B0", "#F8EAC0", "#E8D8A4"], dirt: "#D8C090", path: "#C8B080", flowers: ["#FF6A8A", "#FFD23F"],
    land: { shape: "islands", top: ["#F2E2B0", "#E8D8A4"], side: ["#D8C090", "#C8B080"], deep: "#A89870", water: "#2AB8D8", height: 9 },
    props: ["palm", "coral", "rock", "crate", "barrel", "anchor", "palm", "tent"], cover: 0.95, trees: ["palm", "palm"],
    landmark: "lighthouse", glow: ["#FFF4C0", "#FF6A3A"], weather: "clear", ambient: ["gulls", "waves"], gravity: 1,
    mob: { tint: "#6AD0C8", k: 0.4, eye: "#FFD23F" },
    boss: { name: "Captain Crabclaw", kind: "queen", color: "#E8563A", title: "Pinches first, asks questions never" },
    music: { styles: ["M05", "M20", "M02"], bpm: 124, root: 60 }, accent: "#2AD8E8", rift: "#FF4AD8",
  },
  {
    id: "ember", name: "Emberforge Wastes", blurb: "Red rock and rivers of lava under a burning sky, a black fortress smoking on the far ridge.", time: "night",
    sky: { top: "#1A0808", mid: "#5A1A12", bot: "#C84A22", fog: "#4A1E16", sun: "#FFB06A", light: "#FF9A6A" },
    ground: ["#6A2E28", "#782E2A", "#5E2622"], dirt: "#3A1E1A", path: "#8A4A3A", flowers: ["#FF6A1E", "#FFD23F"],
    land: { shape: "mountains", top: ["#5A2622", "#4A1E1A"], side: ["#3A1E1A", "#2E1814"], deep: "#2A1612", lava: true, height: 36 },
    props: ["lavarock", "rock", "bones", "barrel", "ruin", "lavarock", "crate", "obelisk"], cover: 1.05, trees: ["lavarock", "deadtree"],
    landmark: "fortress", glow: ["#FF6A1E", "#FFD23F"], weather: "embers", ambient: ["lava", "hum"], gravity: 1,
    mob: { tint: "#E86A4A", k: 0.5, eye: "#FFD23F" },
    boss: { name: "Molten Maw", kind: "colossus", color: "#E84A1E", title: "The forge that learned to walk" },
    music: { styles: ["M19", "M12", "M02"], bpm: 138, root: 55 }, accent: "#FF6A1E", rift: "#FFD23F",
  },
  {
    id: "crystal", name: "Amethyst Spires", blurb: "Violet crystal forests humming under the stars, a spire of amethyst splitting the sky.", time: "night",
    sky: { top: "#0E0A24", mid: "#2A1A5A", bot: "#6A4AA8", fog: "#241A48", sun: "#E8D8FF", light: "#C8B0FF" },
    ground: ["#4A3A6A", "#56447A", "#40325E"], dirt: "#2E2444", path: "#7A6A9A", flowers: ["#D89AFF", "#3AF0FF"],
    land: { shape: "spikes", top: ["#4A3A6A", "#40325E"], side: ["#2E2444", "#3A2E54"], deep: "#221A34", height: 30 },
    props: ["crystal", "crystal", "rock", "obelisk", "lamp", "crate", "statue", "crystal"], cover: 1.1, trees: ["crystal", "crystal"],
    landmark: "spire", glow: ["#D89AFF", "#3AF0FF", "#FF8AE0"], weather: "sparkles", ambient: ["chimes", "hum"], gravity: 1,
    mob: { tint: "#B08AE8", k: 0.45, eye: "#3AF0FF" },
    boss: { name: "The Prism Queen", kind: "queen", color: "#9A6AE8", title: "Every crystal here is one of her eyes" },
    music: { styles: ["M10", "M05", "M09"], bpm: 128, root: 58 }, accent: "#D89AFF", rift: "#3AF0FF",
  },
  {
    id: "skyisles", name: "Skyreach Isles", blurb: "Islands floating in the clouds, waterfalls spilling into the sky and a temple drifting overhead.", time: "day",
    sky: { top: "#2E7AE8", mid: "#9AD4FA", bot: "#F4FAFF", fog: "#DCEEFC", sun: "#FFFFF4", light: "#FFFAF0" },
    ground: ["#6ACB48", "#76D652", "#5EBA3E"], dirt: "#8A6A48", path: "#D8C8A0", flowers: ["#FFD23F", "#FFFFFF", "#FF8AC8"],
    land: { shape: "islands", top: ["#6ACB48", "#5EBA3E"], side: ["#8A6A48", "#7A5E40"], deep: "#7A7A86", height: 8 },
    props: ["oak", "rock", "ruin", "statue", "crate", "bush", "oak", "lamp"], cover: 1, trees: ["oak", "birch"],
    landmark: "skytemple", glow: ["#FFD23F", "#7CF5FF"], weather: "clear", ambient: ["wind", "birds"], gravity: 0.8,
    mob: { tint: "#8ADCE8", k: 0.35, eye: "#FFD23F" },
    boss: { name: "Stormwing", kind: "herald", color: "#5A8AC8", title: "It nests in the thunderclouds" },
    music: { styles: ["M02", "M10", "M17"], bpm: 130, root: 59 }, accent: "#7CD8FF", rift: "#FF3AD8",
  },
  {
    id: "pumpkin", name: "Pumpkin Hollow", blurb: "An autumn valley at midnight: pumpkin patches, scarecrows, bare trees and a lit-up manor on the hill.", time: "night",
    sky: { top: "#0A0A1E", mid: "#2A1E4A", bot: "#6A3A4A", fog: "#2A2036", sun: "#FFE8C8", light: "#C8A8FF" },
    ground: ["#6A6A2E", "#767636", "#5E5E28"], dirt: "#4A3A26", path: "#8A6A4A", flowers: ["#FF8A1E", "#FFD23F"],
    land: { shape: "hills", top: ["#5E5E28", "#C8742A"], side: ["#4A3A26", "#5A4630"], deep: "#3A3430", height: 18 },
    props: ["pumpkin", "deadtree", "hay", "tomb", "lantern", "pumpkin", "cart", "tomb"], cover: 1.05, trees: ["deadtree", "oak"],
    landmark: "manor", glow: ["#FF8A1E", "#8AFF6A"], weather: "leaves", ambient: ["owl", "crows"], gravity: 1,
    mob: { tint: "#A8B890", k: 0.45, eye: "#FF8A1E" },
    boss: { name: "The Headless Harvester", kind: "herald", color: "#4A3A5A", title: "It's looking for a new head. Yours will do." },
    music: { styles: ["M18", "M13", "M04"], bpm: 114, root: 58 }, accent: "#FF8A1E", rift: "#8AFF6A",
  },
  {
    id: "cove", name: "Skull Cove", blurb: "A pirate cove at sunset: a wrecked galleon in the bay, cannons on the sand and treasure everywhere.", time: "golden",
    sky: { top: "#2A4AA8", mid: "#E87A5A", bot: "#FFC88A", fog: "#E8A07A", sun: "#FFE0A0", light: "#FFC890" },
    ground: ["#E8D098", "#F0D8A4", "#DCC48A"], dirt: "#C8A870", path: "#8A6A4A", flowers: ["#E8343A", "#FFD23F"],
    land: { shape: "cliffs", top: ["#5AA83A", "#4E9A32"], side: ["#9A8A78", "#8A7A68"], deep: "#6A5E50", water: "#2A7AA8", height: 24 },
    props: ["palm", "barrel", "cannon", "crate", "anchor", "rock", "palm", "bones"], cover: 1.05, trees: ["palm", "palm"],
    landmark: "ship", glow: ["#FFC23A", "#FF6A3A"], weather: "clear", ambient: ["gulls", "waves"], gravity: 1,
    mob: { tint: "#88B8A8", k: 0.4, eye: "#FFD23F" },
    boss: { name: "Captain Barnacle", kind: "golem", color: "#2E6A8A", title: "Sank with his ship. Came back anyway." },
    music: { styles: ["M13", "M11", "M04"], bpm: 120, root: 55 }, accent: "#FFC23A", rift: "#FF4AD8",
  },
  {
    id: "ruins", name: "Sunken Ruins", blurb: "An ancient city half swallowed by the earth, a colossal statue watching the dusk.", time: "dusk",
    sky: { top: "#1A2A4A", mid: "#6A5A8A", bot: "#E89A8A", fog: "#6A5A7A", sun: "#FFC8B0", light: "#E8C0C8" },
    ground: ["#7A8A6A", "#869676", "#6E7E5E"], dirt: "#5A5A4A", path: "#A8A090", flowers: ["#3AF0FF", "#FFD23F"],
    land: { shape: "canyon", top: ["#6E7E5E", "#62724E"], side: ["#8A8478", "#7A7468"], deep: "#5A5650", height: 26 },
    props: ["ruin", "statue", "obelisk", "rock", "ruin", "lantern", "bush", "crate"], cover: 1.15, trees: ["ruin", "oak"],
    landmark: "colossus", glow: ["#3AF0FF", "#FFD23F"], weather: "mist", ambient: ["wind", "chimes"], gravity: 1,
    mob: { tint: "#8AC8B8", k: 0.45, eye: "#3AF0FF" },
    boss: { name: "The Warden of Stone", kind: "colossus", color: "#7A8A8A", title: "It guarded this city when it was alive" },
    music: { styles: ["M08", "M07", "M13"], bpm: 118, root: 62 }, accent: "#3AE8D8", rift: "#C84AFF",
  },
  {
    id: "clockwork", name: "Clockwork Citadel", blurb: "Brass towers and copper roofs, steam pipes and gears, a giant clock ticking over the square.", time: "dusk",
    sky: { top: "#2A2A4A", mid: "#A86A4A", bot: "#F0B070", fog: "#8A6A5A", sun: "#FFD0A0", light: "#FFC8A0" },
    ground: ["#8A7A68", "#968674", "#7E6E5C"], dirt: "#5A4A3A", path: "#C8A060", flowers: ["#FFD23F", "#3AF0FF"],
    land: { shape: "canyon", top: ["#7E6E5C", "#B87A3A"], side: ["#8A5A3A", "#6A4A3A"], deep: "#4A3A30", height: 30 },
    props: ["gears", "barrel", "crate", "lamp", "cart", "gears", "statue", "rock"], cover: 1.15, trees: ["gears", "lamp"],
    landmark: "clocktower", glow: ["#FFD23F", "#3AF0FF", "#FF6A3A"], weather: "ash", ambient: ["gears", "bells"], gravity: 1,
    mob: { tint: "#C8A070", k: 0.4, eye: "#3AF0FF" },
    boss: { name: "The Brass Tyrant", kind: "golem", color: "#B8843A", title: "Wound up and ready to stomp" },
    music: { styles: ["M17", "M12", "M11"], bpm: 132, root: 57 }, accent: "#FFC23A", rift: "#3AF0FF",
  },
  {
    id: "aurora", name: "Aurora Taiga", blurb: "Snowy pine forest under a sky of green and violet light, a great frozen tree glowing at its heart.", time: "night",
    sky: { top: "#050816", mid: "#121A46", bot: "#2A3A6A", fog: "#141A38", sun: "#E8EEFF", light: "#9DB4FF" },
    ground: ["#E4ECF4", "#F0F4FA", "#D8E2EC"], dirt: "#5A6A7A", path: "#A8B8C8", flowers: ["#7CFF4F", "#B08AFF"],
    land: { shape: "mountains", top: ["#E4ECF4", "#D8E2EC"], side: ["#5A6A7A", "#4E5E6E"], deep: "#3E4A5A", snow: "#FFFFFF", height: 34 },
    props: ["pine", "rock", "tent", "lamp", "crate", "pine", "icespike", "stump"], cover: 1.05, trees: ["pine", "pine"],
    landmark: "icetree", glow: ["#7CFF4F", "#B08AFF", "#3AF0FF"], weather: "snow", ambient: ["owl", "ice"], gravity: 1,
    mob: { tint: "#A8C8E8", k: 0.5, eye: "#7CFF4F" },
    boss: { name: "The Northwind", kind: "herald", color: "#6A8AC8", title: "Winter itself, and it's furious" },
    music: { styles: ["M13", "M18", "M16"], bpm: 112, root: 62 }, accent: "#7CFF8A", rift: "#FF4AD8",
  },
  {
    id: "rift", name: "The Hollow Rift", blurb: "Ground zero: black islands hanging in a violet void, the Rift Gate blazing open — where the Legion comes from.", time: "dusk",
    sky: { top: "#0C0418", mid: "#3A1A5A", bot: "#9A4A9A", fog: "#2A1440", sun: "#FF8AE0", light: "#E0A0FF" },
    ground: ["#2E2440", "#3A2E4E", "#262038"], dirt: "#1A1428", path: "#5A4A7A", flowers: ["#C84AFF", "#7CFF4F"],
    land: { shape: "islands", top: ["#2E2440", "#3A2E4E"], side: ["#1A1428", "#241C34"], deep: "#120E1C", height: 10 },
    props: ["crystal", "obelisk", "ruin", "rock", "crystal", "statue", "bones", "rock"], cover: 1.1, trees: ["crystal", "obelisk"],
    landmark: "riftgate", glow: ["#C84AFF", "#7CFF4F", "#FF3A8A"], weather: "spores", ambient: ["hum", "drip"], gravity: 1,
    mob: { tint: "#B07AC8", k: 0.55, eye: "#7CFF4F" },
    boss: { name: "The Rift Herald", kind: "herald", color: "#8A2EA8", title: "Every mob you've met answered to it" },
    music: { styles: ["M12", "M19", "M02"], bpm: 142, root: 56 }, accent: "#C84AFF", rift: "#7CFF4F",
  },
];

export const DESIGNED_STAGES = WORLDS.length * STAGES_PER_WORLD;
const BY_ID = new Map(WORLDS.map((w) => [w.id, w] as const));
export const worldOf = (id: WorldId) => BY_ID.get(id) ?? WORLDS[0];
/** the region a designed stage is in (remix stages pick their own) */
export const worldIndexOf = (stage: number) => Math.min(WORLDS.length - 1, Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_WORLD));
