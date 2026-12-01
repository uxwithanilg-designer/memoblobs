// Getaway Gunner's twenty worlds: the roads the Getaway Crew tears down, each with its own country streaming past
// (roadside things, big landforms, a far backdrop, set pieces like bridges, tunnels and towns), its own sky and
// weather, its own gang chasing you (their colours and headgear, the vehicles they ride, the boss at the end of every
// fifth run) and its own band. Every world has 60 designed runs; after all 1200, remix runs blend two worlds forever.
import type { BossKind, VehicleKind } from "./cars";

export type WorldId =
  | "mesa" | "pines" | "frost" | "neon" | "coast" | "bayou" | "harvest" | "jungle" | "dunes" | "volcano"
  | "rust" | "blossom" | "salt" | "toxic" | "ghost" | "autumn" | "glacier" | "space" | "savanna" | "scrap";
export type TimeOfDay = "day" | "golden" | "dusk" | "night";
export type Weather = "clear" | "dust" | "snow" | "rain" | "leaves" | "petals" | "embers" | "ash" | "fireflies" | "spores" | "sparks" | "stars";
export type Ambient = "wind" | "birds" | "crows" | "gulls" | "waves" | "frogs" | "crickets" | "owl" | "city" | "lava" | "machines" | "chimes" | "drums" | "howl" | "insects" | "hum";
/** small things by the road */
export type PropKind =
  | "cactus" | "cactus2" | "rock" | "boulder" | "pole" | "sign" | "fence" | "deadtree" | "pine" | "snowpine" | "birch"
  | "palm" | "bush" | "flowers" | "lamp" | "neonsign" | "hydrant" | "barrels" | "cones" | "hay" | "scarecrow" | "mailbox"
  | "reeds" | "mangrove" | "fern" | "bamboo" | "lantern" | "blossomtree" | "crystal" | "skullpole" | "tombstone" | "crates"
  | "tires" | "acacia" | "termite" | "dish" | "icespike" | "snowman" | "wreck" | "billboard" | "totem" | "mushroom" | "orangetree"
  | "antenna" | "pylon" | "junk" | "sunflower" | "lavarock" | "statue";
/** the big things a little way off */
export type LandKind =
  | "mesa" | "butte" | "hill" | "forest" | "peak" | "cliff" | "dune" | "pyramid" | "block" | "tower" | "factory" | "silo" | "barn"
  | "turbine" | "volcano" | "temple" | "pagoda" | "castle" | "iceberg" | "rocket" | "lighthouse" | "ship" | "ruin" | "cabin"
  | "windmill" | "tank" | "crane" | "junkpile" | "dome" | "arch" | "baobab";
/** the far ring around the world */
export type FarKind =
  | "mesas" | "mountains" | "snowpeaks" | "skyline" | "neonline" | "sea" | "junglehills" | "dunes" | "volcanoes" | "stacks"
  | "pagodahills" | "saltpeaks" | "ruins" | "ghosthills" | "castlehills" | "glaciers" | "spires" | "kopjes" | "junkhills";
/** what a stretch of road runs through */
export type SetKind = "open" | "canyon" | "bridge" | "tunnel" | "town" | "forest" | "city" | "coast" | "farm" | "camp";

export interface Sky { top: string; mid: string; bot: string; fog: string; sun: string; light: string; ground: string }
export interface Gang { name: string; a: string; b: string; skin: string; gear: "bandana" | "helmet" | "skull" | "mohawk" | "hat" | "hood" | "gasmask" | "horns" | "visor" | "goggles" }

export interface World {
  id: WorldId; name: string; blurb: string;
  sky: Sky; times: TimeOfDay[];
  road: { asphalt: string; line: string; edge: string; shoulder: string; dashes: "white" | "yellow" | "none" };
  ground: [string, string, string];
  near: PropKind[]; land: LandKind[]; far: FarKind; farColor: [string, string];
  sets: SetKind[];
  weather: Weather[]; ambient: Ambient[];
  gang: Gang; foes: VehicleKind[]; air: ("drone" | "gyro")[]; boss: { kind: BossKind; name: string; color: string };
  music: { styles: [string, string, string]; bpm: number; root: number };
  /** water on one side (the coast) or under the bridges */
  water: string;
}

export const STAGES_PER_WORLD = 60;
export const DESIGNED_STAGES = 1200;

const W = (w: World) => w;
export const WORLDS: World[] = [
  W({
    id: "mesa", name: "Sunset Mesa", blurb: "Red rock mesas, cactus flats and power lines to the horizon.",
    sky: { top: "#3D6FD6", mid: "#8FB8F0", bot: "#FFD9A8", fog: "#F0C8A0", sun: "#FFF1C8", light: "#FFE8C0", ground: "#C8784A" }, times: ["day", "golden", "dusk", "golden"],
    road: { asphalt: "#3A3438", line: "#F5D33A", edge: "#E8E2D8", shoulder: "#B8784E", dashes: "yellow" },
    ground: ["#D8925A", "#C47A48", "#E8A86A"],
    near: ["cactus", "cactus2", "rock", "pole", "sign", "deadtree", "boulder", "fence", "billboard", "wreck"], land: ["mesa", "butte", "arch", "mesa"], far: "mesas", farColor: ["#B4553A", "#E89A6A"],
    sets: ["open", "canyon", "bridge", "town", "open", "canyon"], weather: ["clear", "dust"], ambient: ["wind", "crows"],
    gang: { name: "Dust Devils", a: "#E8402E", b: "#5A3A2A", skin: "#7EC850", gear: "bandana" },
    foes: ["dirtbike", "buggy", "chopper", "muscle", "pickup", "bomber", "jeep", "monster", "rig"], air: ["gyro"],
    boss: { kind: "warrig", name: "Big Mama", color: "#E8402E" }, music: { styles: ["M04", "M02", "M12"], bpm: 128, root: 57 }, water: "#3A8AC8",
  }),
  W({
    id: "pines", name: "Pine Ridge Highway", blurb: "Mountain pines, blue lakes and log cabins.",
    sky: { top: "#2E6ED8", mid: "#86BEF2", bot: "#D8F0FF", fog: "#B8D8E8", sun: "#FFFBE8", light: "#FFF6E0", ground: "#4E8E48" }, times: ["day", "day", "golden", "dusk"],
    road: { asphalt: "#383A40", line: "#F5F5F0", edge: "#F5F5F0", shoulder: "#6A6A5A", dashes: "white" },
    ground: ["#5A9A48", "#4A8A3E", "#6AAA52"],
    near: ["pine", "pine", "birch", "rock", "sign", "fence", "bush", "mailbox", "pole"], land: ["forest", "peak", "cabin", "hill", "forest"], far: "mountains", farColor: ["#3A5A7A", "#7A9AB8"],
    sets: ["forest", "open", "bridge", "tunnel", "forest", "town"], weather: ["clear", "leaves"], ambient: ["birds", "wind"],
    gang: { name: "Timber Wolves", a: "#C8402E", b: "#2E3A4A", skin: "#9AB8C8", gear: "hat" },
    foes: ["dirtbike", "quad", "pickup", "muscle", "jeep", "chopper", "monster", "bomber", "rig"], air: ["drone"],
    boss: { kind: "megatruck", name: "Lumberjaw", color: "#C8402E" }, music: { styles: ["M16", "M11", "M01"], bpm: 122, root: 60 }, water: "#2E78C0",
  }),
  W({
    id: "frost", name: "Frostbite Pass", blurb: "Snowed-in switchbacks, frozen falls and ice cliffs.",
    sky: { top: "#4A78C8", mid: "#A8C8E8", bot: "#EEF6FF", fog: "#DCE8F4", sun: "#FFFFFF", light: "#EAF2FF", ground: "#E8F0F8" }, times: ["day", "day", "golden", "night"],
    road: { asphalt: "#4A4E58", line: "#F0F4FF", edge: "#F0F4FF", shoulder: "#D8E2EE", dashes: "white" },
    ground: ["#EEF4FA", "#DCE6F2", "#F8FBFF"],
    near: ["snowpine", "snowpine", "icespike", "rock", "snowman", "sign", "fence", "pole"], land: ["peak", "forest", "cliff", "iceberg", "cabin"], far: "snowpeaks", farColor: ["#7A92B8", "#C8D8EE"],
    sets: ["open", "tunnel", "bridge", "forest", "canyon", "camp"], weather: ["snow"], ambient: ["wind", "howl"],
    gang: { name: "Frost Fangs", a: "#3EC8F0", b: "#2A3448", skin: "#C8D8E8", gear: "goggles" },
    foes: ["snowmobile", "quad", "jeep", "pickup", "snowmobile", "monster", "bomber", "rig", "buggy"], air: ["drone", "gyro"],
    boss: { kind: "tank", name: "The Avalanche", color: "#3EC8F0" }, music: { styles: ["M13", "M10", "M18"], bpm: 116, root: 62 }, water: "#5AA8D8",
  }),
  W({
    id: "neon", name: "Neon Boulevard", blurb: "A rain-slick night city of neon towers and billboards.",
    sky: { top: "#0A0A2A", mid: "#2A1450", bot: "#6A2A7A", fog: "#2A1A48", sun: "#FF8AE6", light: "#B8A8FF", ground: "#2A2A38" }, times: ["night", "night", "dusk", "night"],
    road: { asphalt: "#26262E", line: "#4AF0FF", edge: "#FF4AD8", shoulder: "#34343E", dashes: "white" },
    ground: ["#2E2E3A", "#26262E", "#363646"],
    near: ["lamp", "neonsign", "hydrant", "cones", "billboard", "lamp", "barrels"], land: ["tower", "block", "tower", "block"], far: "neonline", farColor: ["#1A1238", "#3A2468"],
    sets: ["city", "city", "tunnel", "bridge", "city", "town"], weather: ["rain", "clear"], ambient: ["city", "hum"],
    gang: { name: "Neon Vipers", a: "#FF3AD8", b: "#1A1A2E", skin: "#9AE8FF", gear: "visor" },
    foes: ["hoverbike", "muscle", "dirtbike", "jeep", "hoverbike", "pickup", "bomber", "rig", "monster"], air: ["drone"],
    boss: { kind: "gunship", name: "Night Viper", color: "#FF3AD8" }, music: { styles: ["M10", "M20", "M05"], bpm: 132, root: 58 }, water: "#3A2A6A",
  }),
  W({
    id: "coast", name: "Coastline Highway", blurb: "Sea cliffs, palm bays, a lighthouse and the open ocean.",
    sky: { top: "#2A86E8", mid: "#7CC8F8", bot: "#E0F6FF", fog: "#B8E2F4", sun: "#FFFCE0", light: "#FFF6E0", ground: "#E8D49A" }, times: ["day", "golden", "day", "dusk"],
    road: { asphalt: "#3C3E44", line: "#F5F5F0", edge: "#F5F5F0", shoulder: "#D8C08A", dashes: "white" },
    ground: ["#E8D49A", "#D8C080", "#7AB84E"],
    near: ["palm", "palm", "rock", "bush", "sign", "lamp", "fence", "flowers"], land: ["cliff", "lighthouse", "ship", "hill", "cliff"], far: "sea", farColor: ["#5A8A7A", "#9AC8B8"],
    sets: ["coast", "open", "bridge", "tunnel", "town", "coast"], weather: ["clear"], ambient: ["gulls", "waves"],
    gang: { name: "Shark Bite Crew", a: "#2EC8B8", b: "#1E3A5A", skin: "#E8B48E", gear: "bandana" },
    foes: ["dirtbike", "buggy", "muscle", "jeep", "pickup", "chopper", "bomber", "monster", "rig"], air: ["gyro"],
    boss: { kind: "gunship", name: "Hammerhead", color: "#2EC8B8" }, music: { styles: ["M15", "M06", "M14"], bpm: 124, root: 62 }, water: "#2A9AD8",
  }),
  W({
    id: "bayou", name: "Bayou Run", blurb: "Swamp roads on stilts through mangroves, fog and fireflies.",
    sky: { top: "#3A6A5A", mid: "#8AB89A", bot: "#D8E8C0", fog: "#A8C0A0", sun: "#FFF4C8", light: "#F0F0D0", ground: "#4A6A3A" }, times: ["golden", "dusk", "night", "day"],
    road: { asphalt: "#3A3A34", line: "#E8D84A", edge: "#C8C8B0", shoulder: "#5A5A3A", dashes: "yellow" },
    ground: ["#4E6E3A", "#3E5A30", "#5E7E44"],
    near: ["mangrove", "reeds", "deadtree", "mangrove", "mailbox", "barrels", "sign"], land: ["forest", "cabin", "ruin", "forest"], far: "junglehills", farColor: ["#3A5A44", "#7A9A7A"],
    sets: ["bridge", "forest", "open", "bridge", "camp", "town"], weather: ["fireflies", "clear"], ambient: ["frogs", "insects"],
    gang: { name: "Gator Gang", a: "#7AC83A", b: "#3A4A2A", skin: "#5A9A4A", gear: "hat" },
    foes: ["quad", "buggy", "pickup", "chopper", "monster", "jeep", "bomber", "dirtbike", "rig"], air: ["gyro"],
    boss: { kind: "megatruck", name: "Old Snapjaw", color: "#7AC83A" }, music: { styles: ["M14", "M03", "M16"], bpm: 112, root: 55 }, water: "#4A6A4A",
  }),
  W({
    id: "harvest", name: "Harvest Valley", blurb: "Golden wheat, red barns, windmills and sunflower fields.",
    sky: { top: "#3A7CE0", mid: "#9AC8F4", bot: "#FFF0C8", fog: "#F0E0B8", sun: "#FFF6D8", light: "#FFF0D0", ground: "#C8B048" }, times: ["day", "golden", "golden", "dusk"],
    road: { asphalt: "#40403E", line: "#F5F5F0", edge: "#F5F5F0", shoulder: "#A89058", dashes: "white" },
    ground: ["#D8C050", "#C8A83E", "#8AB848"],
    near: ["hay", "scarecrow", "fence", "sunflower", "mailbox", "pole", "bush", "orangetree"], land: ["barn", "silo", "windmill", "turbine", "hill"], far: "mountains", farColor: ["#6A8AA8", "#A8C0D8"],
    sets: ["farm", "farm", "open", "bridge", "town", "farm"], weather: ["clear", "leaves"], ambient: ["birds", "crickets"],
    gang: { name: "Scarecrow Crew", a: "#E8A83A", b: "#5A4A3A", skin: "#E8D8A8", gear: "hat" },
    foes: ["quad", "pickup", "dirtbike", "buggy", "monster", "muscle", "bomber", "jeep", "rig"], air: ["drone"],
    boss: { kind: "dozer", name: "The Reaper", color: "#E8A83A" }, music: { styles: ["M14", "M01", "M17"], bpm: 120, root: 60 }, water: "#3A8AC8",
  }),
  W({
    id: "jungle", name: "Temple Jungle Road", blurb: "Lost temples, waterfalls and vines over a jungle road.",
    sky: { top: "#2A8A9A", mid: "#8AD0C0", bot: "#E8F8D8", fog: "#A8D8B8", sun: "#FFF8D0", light: "#F0FFE0", ground: "#3A8A3A" }, times: ["day", "golden", "day", "dusk"],
    road: { asphalt: "#5A4A3A", line: "#E8D8A8", edge: "#8A7A5A", shoulder: "#6A5A3A", dashes: "none" },
    ground: ["#3E8E3A", "#2E7A30", "#4E9E44"],
    near: ["fern", "palm", "bamboo", "totem", "rock", "fern", "statue", "mushroom"], land: ["temple", "forest", "ruin", "hill", "forest"], far: "junglehills", farColor: ["#2A6A4A", "#6AA88A"],
    sets: ["forest", "bridge", "tunnel", "forest", "camp", "canyon"], weather: ["clear", "fireflies"], ambient: ["birds", "insects"],
    gang: { name: "Jungle Kings", a: "#F0D23A", b: "#3A5A2A", skin: "#A8784A", gear: "mohawk" },
    foes: ["quad", "dirtbike", "buggy", "jeep", "pickup", "monster", "bomber", "chopper", "rig"], air: ["gyro"],
    boss: { kind: "tank", name: "Stone Idol", color: "#F0D23A" }, music: { styles: ["M15", "M08", "M02"], bpm: 126, root: 59 }, water: "#3AA8A0",
  }),
  W({
    id: "dunes", name: "Endless Dunes", blurb: "Golden dunes, pyramids and sandstorms on the horizon.",
    sky: { top: "#3A8AE8", mid: "#A8D0F0", bot: "#FFE8B8", fog: "#F4D8A8", sun: "#FFFAE0", light: "#FFF0D0", ground: "#E8C078" }, times: ["day", "golden", "dusk", "night"],
    road: { asphalt: "#4A4440", line: "#F5D33A", edge: "#F0E0C0", shoulder: "#E0B870", dashes: "yellow" },
    ground: ["#EAC27A", "#DCAE64", "#F2D08C"],
    near: ["cactus2", "rock", "skullpole", "barrels", "sign", "boulder", "palm", "wreck"], land: ["dune", "pyramid", "dune", "ruin", "dune"], far: "dunes", farColor: ["#C8904A", "#F0C890"],
    sets: ["open", "open", "camp", "canyon", "town", "open"], weather: ["dust", "clear"], ambient: ["wind", "drums"],
    gang: { name: "Scorpion Clan", a: "#E8783A", b: "#3A2A2A", skin: "#C8A878", gear: "hood" },
    foes: ["buggy", "dirtbike", "buggy", "jeep", "monster", "pickup", "bomber", "chopper", "rig"], air: ["gyro"],
    boss: { kind: "warrig", name: "Sand Emperor", color: "#E8783A" }, music: { styles: ["M07", "M08", "M04"], bpm: 118, root: 57 }, water: "#3AA0C0",
  }),
  W({
    id: "volcano", name: "Volcano Highway", blurb: "Black rock, rivers of lava and ash falling like snow.",
    sky: { top: "#2A1A2A", mid: "#6A2A2A", bot: "#E8603A", fog: "#7A3A2A", sun: "#FFB060", light: "#FFB890", ground: "#2A2228" }, times: ["dusk", "night", "dusk", "golden"],
    road: { asphalt: "#2A2428", line: "#FF8A3A", edge: "#FF5A2A", shoulder: "#3A2E30", dashes: "yellow" },
    ground: ["#342A2E", "#2A2226", "#3E3236"],
    near: ["lavarock", "rock", "deadtree", "skullpole", "lavarock", "pylon", "barrels"], land: ["volcano", "cliff", "butte", "volcano"], far: "volcanoes", farColor: ["#2A1A22", "#6A3A3A"],
    sets: ["canyon", "bridge", "open", "tunnel", "canyon", "camp"], weather: ["ash", "embers"], ambient: ["lava", "drums"],
    gang: { name: "Magma Mob", a: "#FF5A2A", b: "#2A1A1A", skin: "#8A4A3A", gear: "horns" },
    foes: ["buggy", "monster", "jeep", "muscle", "chopper", "bomber", "pickup", "rig", "dirtbike"], air: ["gyro", "drone"],
    boss: { kind: "tank", name: "Molten Maw", color: "#FF5A2A" }, music: { styles: ["M04", "M19", "M12"], bpm: 134, root: 55 }, water: "#FF5A1A",
  }),
  W({
    id: "rust", name: "Rust Belt Docks", blurb: "Factories, shipping containers, cranes and smokestacks.",
    sky: { top: "#5A6A80", mid: "#A8B0B8", bot: "#E8D8C0", fog: "#B8B0A8", sun: "#FFF0D8", light: "#F0E8D8", ground: "#6A6460" }, times: ["day", "golden", "dusk", "night"],
    road: { asphalt: "#3A3A3C", line: "#F5D33A", edge: "#E8E8E8", shoulder: "#5A5654", dashes: "yellow" },
    ground: ["#6A6662", "#5A5654", "#7A7470"],
    near: ["crates", "barrels", "tires", "pylon", "lamp", "cones", "junk", "sign"], land: ["factory", "crane", "tank", "factory", "silo"], far: "stacks", farColor: ["#4A4A54", "#8A8A90"],
    sets: ["town", "bridge", "city", "tunnel", "open", "town"], weather: ["clear", "rain"], ambient: ["machines", "gulls"],
    gang: { name: "Rust Rats", a: "#C86A3A", b: "#3A3A3A", skin: "#A8A8A8", gear: "gasmask" },
    foes: ["pickup", "jeep", "muscle", "dirtbike", "monster", "bomber", "rig", "buggy", "chopper"], air: ["drone"],
    boss: { kind: "dozer", name: "Crusher", color: "#C86A3A" }, music: { styles: ["M11", "M12", "M17"], bpm: 128, root: 56 }, water: "#3A5A6A",
  }),
  W({
    id: "blossom", name: "Blossom Expressway", blurb: "Cherry blossoms, pagodas, red gates and paper lanterns.",
    sky: { top: "#5A8AE8", mid: "#C8D8F8", bot: "#FFE8F0", fog: "#F4DCE8", sun: "#FFF4F0", light: "#FFF0F4", ground: "#8AC870" }, times: ["day", "golden", "dusk", "night"],
    road: { asphalt: "#3E3A40", line: "#F5F5F0", edge: "#F5F5F0", shoulder: "#8A7A6A", dashes: "white" },
    ground: ["#8ACA6A", "#7ABA5E", "#F0C8D8"],
    near: ["blossomtree", "lantern", "bamboo", "rock", "blossomtree", "fence", "statue"], land: ["pagoda", "temple", "hill", "pagoda", "forest"], far: "pagodahills", farColor: ["#7A7AA8", "#B8B8D8"],
    sets: ["forest", "town", "bridge", "open", "tunnel", "forest"], weather: ["petals"], ambient: ["chimes", "birds"],
    gang: { name: "Ronin Riders", a: "#E83A5A", b: "#1A1A2A", skin: "#F0D8C0", gear: "hood" },
    foes: ["dirtbike", "chopper", "muscle", "buggy", "hoverbike", "jeep", "bomber", "monster", "rig"], air: ["drone", "gyro"],
    boss: { kind: "gunship", name: "Crimson Dragon", color: "#E83A5A" }, music: { styles: ["M13", "M18", "M20"], bpm: 120, root: 61 }, water: "#5A9AD8",
  }),
  W({
    id: "salt", name: "Mirage Salt Flats", blurb: "Blinding white flats, mirages and rocket test towers.",
    sky: { top: "#3A7AE8", mid: "#A8D4F8", bot: "#F8FAFF", fog: "#E8F0F8", sun: "#FFFFFF", light: "#FFFFFF", ground: "#F0F0EC" }, times: ["day", "day", "golden", "dusk"],
    road: { asphalt: "#4A4A50", line: "#E84A3A", edge: "#F8F8F8", shoulder: "#E0E0DA", dashes: "white" },
    ground: ["#F2F2EE", "#E4E4DE", "#FAFAF6"],
    near: ["sign", "cones", "pole", "dish", "rock", "antenna", "barrels"], land: ["rocket", "dome", "butte", "tower", "rocket"], far: "saltpeaks", farColor: ["#9AA0B8", "#D0D4E4"],
    sets: ["open", "open", "camp", "bridge", "town", "open"], weather: ["clear", "dust"], ambient: ["wind", "hum"],
    gang: { name: "Mirage Racers", a: "#3A8AE8", b: "#E8E8F0", skin: "#E8B48E", gear: "helmet" },
    foes: ["muscle", "dirtbike", "buggy", "muscle", "jeep", "hoverbike", "bomber", "monster", "rig"], air: ["drone"],
    boss: { kind: "megatruck", name: "Salt Shaker", color: "#3A8AE8" }, music: { styles: ["M05", "M02", "M10"], bpm: 136, root: 59 }, water: "#8AC8E8",
  }),
  W({
    id: "toxic", name: "Toxic Wasteland", blurb: "Glowing sludge pools, rusted barrels and dead cities.",
    sky: { top: "#3A4A2A", mid: "#8A9A4A", bot: "#D8E08A", fog: "#A8B060", sun: "#E8FF8A", light: "#E0F0B0", ground: "#5A5A3A" }, times: ["day", "dusk", "night", "golden"],
    road: { asphalt: "#36362E", line: "#B8FF3A", edge: "#8A8A6A", shoulder: "#4A4A34", dashes: "yellow" },
    ground: ["#5E5E3A", "#4E4E30", "#6A6A44"],
    near: ["barrels", "junk", "deadtree", "tires", "skullpole", "wreck", "mushroom", "sign"], land: ["ruin", "tank", "factory", "ruin", "block"], far: "ruins", farColor: ["#3A4030", "#6A7050"],
    sets: ["open", "camp", "city", "bridge", "tunnel", "open"], weather: ["spores", "ash"], ambient: ["hum", "crows"],
    gang: { name: "Mutant Muck", a: "#9AFF3A", b: "#3A3A2A", skin: "#8AC85A", gear: "gasmask" },
    foes: ["buggy", "monster", "quad", "pickup", "bomber", "jeep", "dirtbike", "rig", "chopper"], air: ["gyro", "drone"],
    boss: { kind: "dozer", name: "The Sludge Lord", color: "#9AFF3A" }, music: { styles: ["M19", "M04", "M09"], bpm: 130, root: 54 }, water: "#8AFF3A",
  }),
  W({
    id: "ghost", name: "Ghost Town Midnight", blurb: "A haunted old west at midnight: tombstones, a full moon, bone riders.",
    sky: { top: "#0A0E22", mid: "#1E2A4A", bot: "#4A5A7A", fog: "#2A3450", sun: "#E8F0FF", light: "#A8B8E8", ground: "#3A3A44" }, times: ["night", "night", "dusk", "night"],
    road: { asphalt: "#2E2E34", line: "#C8D8FF", edge: "#8A9AC8", shoulder: "#3A3A40", dashes: "white" },
    ground: ["#3E3E48", "#34343E", "#4A4A54"],
    near: ["tombstone", "deadtree", "skullpole", "fence", "lantern", "cactus", "pole"], land: ["ruin", "barn", "butte", "windmill", "mesa"], far: "ghosthills", farColor: ["#141A30", "#2A3454"],
    sets: ["town", "open", "canyon", "bridge", "town", "camp"], weather: ["clear", "fireflies"], ambient: ["owl", "howl"],
    gang: { name: "Bone Riders", a: "#E8E8F0", b: "#1A1A22", skin: "#E8E4D4", gear: "skull" },
    foes: ["chopper", "dirtbike", "muscle", "buggy", "chopper", "monster", "bomber", "jeep", "rig"], air: ["gyro"],
    boss: { kind: "warrig", name: "The Hearse", color: "#7CF5FF" }, music: { styles: ["M13", "M19", "M04"], bpm: 122, root: 53 }, water: "#2A3A5A",
  }),
  W({
    id: "autumn", name: "Autumn Highlands", blurb: "Orange forests, stone bridges and a castle on the hill.",
    sky: { top: "#4A7AD0", mid: "#A8C4E8", bot: "#FFE0C0", fog: "#E8D0B8", sun: "#FFF0D8", light: "#FFE8D0", ground: "#A87A3A" }, times: ["golden", "day", "dusk", "golden"],
    road: { asphalt: "#3A3836", line: "#F5F5F0", edge: "#F0F0E8", shoulder: "#8A6A4A", dashes: "white" },
    ground: ["#B8843E", "#9A6E34", "#C89A4E"],
    near: ["orangetree", "birch", "rock", "fence", "bush", "pole", "sign", "orangetree"], land: ["castle", "forest", "hill", "windmill", "forest"], far: "castlehills", farColor: ["#5A5A7A", "#9A98B0"],
    sets: ["forest", "bridge", "open", "town", "tunnel", "forest"], weather: ["leaves"], ambient: ["crows", "wind"],
    gang: { name: "Iron Kilts", a: "#3A8A4E", b: "#3A2A2A", skin: "#E8B48E", gear: "horns" },
    foes: ["chopper", "pickup", "jeep", "quad", "monster", "muscle", "bomber", "rig", "dirtbike"], air: ["gyro"],
    boss: { kind: "tank", name: "Iron Laird", color: "#3A8A4E" }, music: { styles: ["M17", "M13", "M16"], bpm: 118, root: 62 }, water: "#3A7AB8",
  }),
  W({
    id: "glacier", name: "Aurora Glacier", blurb: "Blue ice walls, frozen seas and the northern lights.",
    sky: { top: "#0A1A3A", mid: "#1A4A6A", bot: "#5AA8B8", fog: "#3A6A80", sun: "#E8FFFF", light: "#B8E8FF", ground: "#C8E0F0" }, times: ["night", "dusk", "night", "day"],
    road: { asphalt: "#44505E", line: "#A8F8FF", edge: "#E8F8FF", shoulder: "#B8D0E0", dashes: "white" },
    ground: ["#D8EAF6", "#C0D8EA", "#E8F4FC"],
    near: ["icespike", "snowpine", "rock", "icespike", "snowman", "pylon", "crystal"], land: ["iceberg", "peak", "cliff", "iceberg", "dome"], far: "glaciers", farColor: ["#4A7A9A", "#9AC8DA"],
    sets: ["open", "canyon", "tunnel", "bridge", "camp", "open"], weather: ["snow", "stars"], ambient: ["wind", "howl"],
    gang: { name: "Polar Pack", a: "#E8F8FF", b: "#2A4A6A", skin: "#C8E0F0", gear: "goggles" },
    foes: ["snowmobile", "jeep", "monster", "snowmobile", "quad", "bomber", "pickup", "rig", "buggy"], air: ["drone"],
    boss: { kind: "megatruck", name: "The Yeti", color: "#7CF5FF" }, music: { styles: ["M18", "M10", "M13"], bpm: 114, root: 63 }, water: "#2A6A9A",
  }),
  W({
    id: "space", name: "Starport Freeway", blurb: "A future freeway past launch towers, domes and rings in the sky.",
    sky: { top: "#0A0A30", mid: "#2A2A6A", bot: "#8A6AC8", fog: "#3A3A7A", sun: "#FFE8FF", light: "#D0C8FF", ground: "#5A5A7A" }, times: ["night", "dusk", "night", "day"],
    road: { asphalt: "#2A2A3A", line: "#5AF0FF", edge: "#FF8AF0", shoulder: "#4A4A60", dashes: "white" },
    ground: ["#5E5E7E", "#4E4E6A", "#6E6E8E"],
    near: ["antenna", "dish", "pylon", "lamp", "crystal", "cones", "neonsign"], land: ["rocket", "dome", "tower", "rocket", "crane"], far: "spires", farColor: ["#2A2A5A", "#5A5A9A"],
    sets: ["city", "open", "tunnel", "bridge", "camp", "city"], weather: ["stars", "sparks"], ambient: ["hum", "machines"],
    gang: { name: "Star Raiders", a: "#B85AFF", b: "#E8E8F8", skin: "#7AE8C8", gear: "visor" },
    foes: ["hoverbike", "jeep", "hoverbike", "muscle", "monster", "bomber", "pickup", "rig", "buggy"], air: ["drone", "drone"],
    boss: { kind: "gunship", name: "Starbreaker", color: "#B85AFF" }, music: { styles: ["M09", "M05", "M10"], bpm: 138, root: 60 }, water: "#5A3AC8",
  }),
  W({
    id: "savanna", name: "Savanna Safari", blurb: "Acacia plains, baobabs, termite towers and a red sun.",
    sky: { top: "#3A80E0", mid: "#A0CCF0", bot: "#FFDCA0", fog: "#F0D0A0", sun: "#FFF0C8", light: "#FFECC8", ground: "#C8A050" }, times: ["golden", "day", "dusk", "golden"],
    road: { asphalt: "#6A4E3A", line: "#F0E0B0", edge: "#C8A878", shoulder: "#A87A4A", dashes: "none" },
    ground: ["#C8A450", "#B89444", "#D8B460"],
    near: ["acacia", "termite", "rock", "bush", "acacia", "boulder", "fence", "totem"], land: ["baobab", "hill", "butte", "baobab", "forest"], far: "kopjes", farColor: ["#8A6A4A", "#C8A47A"],
    sets: ["open", "open", "camp", "bridge", "canyon", "town"], weather: ["dust", "clear"], ambient: ["drums", "birds"],
    gang: { name: "Rhino Riders", a: "#8A5A3A", b: "#3A2A1A", skin: "#6A4A3A", gear: "horns" },
    foes: ["quad", "jeep", "buggy", "monster", "pickup", "dirtbike", "bomber", "rig", "chopper"], air: ["gyro"],
    boss: { kind: "dozer", name: "The Rhino", color: "#E8A83A" }, music: { styles: ["M08", "M15", "M07"], bpm: 124, root: 58 }, water: "#3A9AB8",
  }),
  W({
    id: "scrap", name: "Scrap King's Fortress", blurb: "Mountains of junk, crane gates and the Scrap King's walls.",
    sky: { top: "#2A2A3A", mid: "#6A5A5A", bot: "#E8A06A", fog: "#8A6A5A", sun: "#FFC890", light: "#F0C8A8", ground: "#4A4440" }, times: ["dusk", "golden", "night", "dusk"],
    road: { asphalt: "#30302E", line: "#FFD23A", edge: "#E84A2A", shoulder: "#4A4440", dashes: "yellow" },
    ground: ["#4E4844", "#403A36", "#5A5450"],
    near: ["junk", "tires", "wreck", "barrels", "skullpole", "crates", "pylon", "junk"], land: ["junkpile", "crane", "factory", "junkpile", "tower"], far: "junkhills", farColor: ["#3A3234", "#6A5A54"],
    sets: ["camp", "canyon", "bridge", "town", "tunnel", "camp"], weather: ["sparks", "ash"], ambient: ["machines", "drums"],
    gang: { name: "Scrap King's Army", a: "#FFD23A", b: "#2A2A2A", skin: "#9A9A9A", gear: "helmet" },
    foes: ["monster", "rig", "jeep", "muscle", "bomber", "chopper", "buggy", "pickup", "dirtbike"], air: ["gyro", "drone"],
    boss: { kind: "warrig", name: "The Scrap King", color: "#FFD23A" }, music: { styles: ["M04", "M12", "M17"], bpm: 136, root: 55 }, water: "#5A4A3A",
  }),
];

export const worldOf = (id: WorldId) => WORLDS.find((w) => w.id === id)!;
export const worldIndex = (id: WorldId) => WORLDS.findIndex((w) => w.id === id);
