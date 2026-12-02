// Sinkhole Havoc's twelve cities. Each has its own ground colours (roads, pavements, grass, plazas, water, sand or
// snow), sky and light for every time of day, the backdrop beyond the city edge (a skyline, the sea, dunes, peaks,
// jungle, farmland, the Moon's horizon), weather, the people who live there, the vehicles on its roads, its block
// types and what fills them, its giant landmark, its titan boss and its own music style.
export type Band = "funk" | "surf" | "pop" | "calliope" | "desert" | "bells" | "synthwave" | "bluegrass" | "tropical" | "house" | "industrial" | "space";
export type Mood = "day" | "sunset" | "night" | "dawn" | "storm";
export type Backdrop = "skyline" | "sea" | "hills" | "dunes" | "peaks" | "jungle" | "farm" | "moon";
export type Weather = "none" | "leaves" | "snow" | "rain" | "sand" | "fireflies" | "stars" | "petals";
export type BlockKind = "down" | "shops" | "res" | "park" | "plaza" | "parking" | "water" | "special" | "landmark";
export type BossKind = "mecha" | "crab" | "golem" | "jester" | "scarab" | "yeti" | "dragon" | "rooster" | "ape" | "jetmech" | "steamer" | "walker";

export interface Realm {
  id: string; name: string; blurb: string; band: Band; bpm: number; root: number;
  sky: [string, string, string]; ground: { road: string; line: string; walk: string; grass: string; plaza: string; lot: string; water: string; out: string };
  backdrop: Backdrop; weather: Weather; nightBias: number;
  walls: string[]; roofs: string[]; leaves: string[];
  people: string[]; animals: string[]; cars: string[]; trains: [string, string];
  blocks: Partial<Record<BlockKind, number>>;
  big: string[]; mid: string[]; small: string[]; street: string[]; park: string[]; plaza: string[]; special: string[]; water: string[];
  landmark: string; boss: BossKind; bossName: string; districts: string[];
}

export const REALMS: Realm[] = [
  {
    id: "brightport", name: "Brightport City", blurb: "Glass towers, yellow cabs and busy plazas", band: "funk", bpm: 112, root: 50,
    sky: ["#3a8ae8", "#8ac4f2", "#e8f2f6"], ground: { road: "#3a3e48", line: "#f2f2ea", walk: "#c8c4bc", grass: "#6ab84a", plaza: "#d8cab0", lot: "#a8a49c", water: "#3a9ad8", out: "#7ab85a" },
    backdrop: "skyline", weather: "none", nightBias: 0,
    walls: ["#e8dcc8", "#c8d4e0", "#d8b89a", "#e8e2d6", "#b8c8d8", "#c8a888"], roofs: ["#3a4a5a", "#8a3a2a", "#4a5a6a"], leaves: ["#4aa83a", "#3a9a3a", "#6ac84a"],
    people: ["man", "woman", "blonde", "redhead", "capper", "hatter", "chef"], animals: ["dog"], cars: ["car", "car", "taxi", "taxi", "police", "van", "citybus", "truck", "icecream"], trains: ["loco", "wagon"],
    blocks: { down: 5, shops: 4, res: 1, park: 2, plaza: 2, parking: 1, landmark: 1 },
    big: ["office", "tower", "tower_flat", "office_wide", "apartment_tall"], mid: ["apartment", "shop_wide", "diner", "townhouse", "garage"], small: ["shop", "kiosk"],
    street: ["lamp", "hydrant", "bin", "bench", "lights", "stopsign", "mailbox", "phonebox", "bike", "scooter", "vending", "busstop", "cone"],
    park: ["tree", "oak", "bush", "bench", "fountain", "flowers", "statue", "hedge"], plaza: ["stall", "parasol", "statue", "kiosk", "flowers", "billboard", "balloons"], special: [], water: ["boat", "sailboat"],
    landmark: "spire", boss: "mecha", bossName: "Mega Mecha", districts: ["Financial Row", "Cab Corner", "Market Square", "Glass Heights", "Central Plaza", "Midtown Loop", "Harbor Gate", "Union Station"],
  },
  {
    id: "gullwater", name: "Gullwater Harbor", blurb: "Docks, cargo ships, cranes and a lighthouse", band: "surf", bpm: 124, root: 52,
    sky: ["#2a7ad8", "#7ac8f2", "#f2ece0"], ground: { road: "#4a4a52", line: "#f2e8c8", walk: "#c8bca8", grass: "#7ab85a", plaza: "#c8b494", lot: "#9a948a", water: "#2a8ac8", out: "#2a7ab8" },
    backdrop: "sea", weather: "none", nightBias: 0,
    walls: ["#e8d8c0", "#c8e0e8", "#f2c8a8", "#d8e8d8", "#e8b8a0"], roofs: ["#3a5a7a", "#a84a3a", "#5a7a8a"], leaves: ["#4a9a4a", "#5ab84a"],
    people: ["man", "woman", "capper", "worker", "hatter", "blonde"], animals: ["dog"], cars: ["car", "van", "truck", "forklift", "pickup", "truck"], trains: ["loco", "freight"],
    blocks: { water: 4, parking: 2, shops: 3, res: 2, plaza: 2, special: 3, landmark: 1 },
    big: ["warehouse", "apartment", "tank"], mid: ["shop_wide", "diner", "house", "townhouse"], small: ["shop", "kiosk"],
    street: ["lamp", "bin", "bench", "crate", "barrel", "cone", "hydrant", "bike", "drum"], park: ["tree", "bush", "bench", "flowers", "umbrella"], plaza: ["stall", "parasol", "kiosk", "balloons", "flag"],
    special: ["container", "container", "crate", "barrel", "forklift", "pipes"], water: ["boat", "sailboat", "boat"],
    landmark: "lighthouse", boss: "crab", bossName: "Iron Crab", districts: ["Pier Nine", "Container Yard", "Fish Market", "Lighthouse Point", "Ferry Dock", "Saltwater Row", "Dry Dock", "Gull Rock"],
  },
  {
    id: "maplegrove", name: "Maple Grove", blurb: "Quiet suburbs, gardens, school buses and parks", band: "pop", bpm: 118, root: 55,
    sky: ["#4a9ae8", "#9ad0f2", "#f2f0e2"], ground: { road: "#45474e", line: "#f2f2ea", walk: "#d0ccc2", grass: "#78c050", plaza: "#d8c8a8", lot: "#a8a49a", water: "#4aa8d8", out: "#6ab048" },
    backdrop: "hills", weather: "leaves", nightBias: 0,
    walls: ["#f2e6d0", "#d8e8f2", "#f2d8d0", "#e2f0d8", "#f2ecc8", "#e0d4f0"], roofs: ["#8a3a2a", "#3a4a6a", "#5a5a5a", "#6a4a3a"], leaves: ["#e8902a", "#d85a2a", "#e8c03a", "#6ab84a"],
    people: ["man", "woman", "blonde", "redhead", "capper", "hatter"], animals: ["dog", "dog"], cars: ["car", "car", "pickup", "van", "bus", "icecream", "police"], trains: ["loco", "wagon"],
    blocks: { res: 7, park: 3, shops: 2, plaza: 1, water: 1, landmark: 1 },
    big: ["apartment", "hall"], mid: ["house", "townhouse", "house", "diner"], small: ["cottage", "shop", "kiosk"],
    street: ["lamp", "mailbox", "hydrant", "bin", "bike", "bench", "stopsign", "cone"], park: ["oak", "tree", "bush", "slide", "bench", "flowers", "fountain", "hedge"], plaza: ["stall", "parasol", "balloons", "flowers", "statue"], special: [], water: ["sailboat"],
    landmark: "hall", boss: "golem", bossName: "Hedge Golem", districts: ["Maple Lane", "Oak Park", "Picket Row", "School Hill", "Garden Court", "Elm Circle", "Lakeside", "Cul-de-Sac"],
  },
  {
    id: "funfair", name: "Funfair Bay", blurb: "Rides, carousels, candy stalls and a big top", band: "calliope", bpm: 132, root: 53,
    sky: ["#4a8ae8", "#a8c8f8", "#ffe8d8"], ground: { road: "#5a4e62", line: "#ffd84a", walk: "#e8d0d8", grass: "#7ad05a", plaza: "#f2d8b0", lot: "#c8b8c8", water: "#3ab8e8", out: "#e8d8a8" },
    backdrop: "sea", weather: "petals", nightBias: 0.15,
    walls: ["#ffd8e8", "#d8f0ff", "#fff0c0", "#e0ffd8", "#f0d8ff"], roofs: ["#e83a5a", "#3a8ae8", "#f2b82a", "#8a3ae8"], leaves: ["#5ac84a", "#3ab83a"],
    people: ["man", "woman", "blonde", "redhead", "capper", "hatter", "chef"], animals: ["dog"], cars: ["icecream", "car", "van", "bus"], trains: ["loco", "wagon"],
    blocks: { special: 6, plaza: 3, park: 2, shops: 2, water: 1, landmark: 1 },
    big: ["apartment", "neontower"], mid: ["diner", "shop_wide", "kiosk"], small: ["shop", "kiosk"],
    street: ["lamp", "bin", "balloons", "bench", "lantern", "flag", "vending", "cone"], park: ["tree", "bush", "flowers", "slide", "bench"], plaza: ["stall", "parasol", "balloons", "kiosk", "flowers"],
    special: ["carousel", "stall", "balloons", "tent", "kiosk", "flag", "slide"], water: ["boat", "sailboat"],
    landmark: "ferris", boss: "jester", bossName: "Jack-in-the-Titan", districts: ["Candy Lane", "Ride Row", "Carousel Court", "Big Top Field", "Boardwalk", "Prize Alley", "Coaster Hill", "Ticket Gate"],
  },
  {
    id: "dune", name: "Dune Oasis", blurb: "Adobe towns, palms, camels and a sun temple", band: "desert", bpm: 104, root: 50,
    sky: ["#3a8ad8", "#a8d0e8", "#f8e8c8"], ground: { road: "#7a6a5a", line: "#f8e8c0", walk: "#e8d0a0", grass: "#a8b85a", plaza: "#e8c890", lot: "#d8b880", water: "#3ab8c8", out: "#e8c888" },
    backdrop: "dunes", weather: "sand", nightBias: 0,
    walls: ["#e8c898", "#d8b080", "#f0d8b0", "#c89a6a", "#e0b888"], roofs: ["#a86a3a", "#c8884a"], leaves: ["#5a9a3a", "#7ab84a"],
    people: ["man", "woman", "hatter", "capper", "redhead"], animals: ["camel", "camel", "dog"], cars: ["jeep", "pickup", "jeep", "truck", "van"], trains: ["loco", "freight"],
    blocks: { res: 3, shops: 3, plaza: 3, park: 2, water: 1, special: 2, landmark: 1 },
    big: ["adobe", "apartment"], mid: ["adobe", "diner", "shop_wide"], small: ["shop", "kiosk", "tent"],
    street: ["palm", "barrel", "crate", "cactus", "lamp", "drum", "rock", "lantern"], park: ["palm", "palm", "cactus", "bush", "fountain", "rock"], plaza: ["stall", "tent", "parasol", "statue", "balloons"],
    special: ["tent", "tent", "camel", "stall", "barrel", "crate"], water: ["boat"],
    landmark: "pyramid", boss: "scarab", bossName: "Sand Scarab", districts: ["Oasis Gate", "Spice Bazaar", "Palm Court", "Sun Steps", "Caravan Yard", "Mirage Row", "Dune Edge", "Well Square"],
  },
  {
    id: "frostpeak", name: "Frostpeak Village", blurb: "Snowy chalets, skiers, penguins and an ice palace", band: "bells", bpm: 100, root: 57,
    sky: ["#5a8ac8", "#a8c8e8", "#eef4fa"], ground: { road: "#5a6270", line: "#e8f0f8", walk: "#dfe8f0", grass: "#eef4f8", plaza: "#d8e0ea", lot: "#c8d0da", water: "#8ac8e8", out: "#f2f6fa" },
    backdrop: "peaks", weather: "snow", nightBias: 0.1,
    walls: ["#a86a4a", "#c88a5a", "#8a5a3a", "#d8c8b0", "#e8dcc8"], roofs: ["#f2f6fa"], leaves: ["#2a6a4a", "#3a7a5a"],
    people: ["skier", "skier", "skier", "man", "woman"], animals: ["penguin", "penguin", "reindeer", "dog"], cars: ["snowmobile", "jeep", "car", "van", "pickup"], trains: ["loco", "wagon"],
    blocks: { res: 4, park: 3, shops: 3, plaza: 2, special: 2, landmark: 1 },
    big: ["chalet", "apartment", "hall"], mid: ["chalet", "diner", "cottage"], small: ["cottage", "shop", "igloo"],
    street: ["lamp", "snowman", "bin", "bench", "snowpine", "lantern", "barrel"], park: ["snowpine", "snowpine", "snowman", "igloo", "bench", "rock"], plaza: ["stall", "snowman", "kiosk", "lantern", "flag"],
    special: ["igloo", "snowman", "penguin", "snowpine", "tent"], water: ["boat"],
    landmark: "palace", boss: "yeti", bossName: "Frost Yeti", districts: ["Ski Hill", "Cocoa Corner", "Pine Hollow", "Ice Rink", "Snowball Square", "Glacier Gate", "Lodge Row", "Aurora Point"],
  },
  {
    id: "neon", name: "Neon Nightcity", blurb: "Glowing towers, lanterns and street food all night", band: "synthwave", bpm: 108, root: 49,
    sky: ["#0a0a2a", "#2a1a4a", "#6a2a6a"], ground: { road: "#1e1e2a", line: "#ff3ab8", walk: "#3a3a4a", grass: "#2a5a4a", plaza: "#4a3a52", lot: "#2e2e3a", water: "#1a3a6a", out: "#1a1a2a" },
    backdrop: "skyline", weather: "rain", nightBias: 1,
    walls: ["#5a5a6a", "#4a4a5a", "#6a5a7a", "#3a4a5a", "#7a6a6a"], roofs: ["#2a2a3a"], leaves: ["#3a8a5a", "#2a7a6a"],
    people: ["man", "woman", "capper", "chef", "blonde", "redhead"], animals: ["dog"], cars: ["car", "taxi", "van", "scooter", "citybus", "police"], trains: ["loco", "wagon"],
    blocks: { down: 5, shops: 4, plaza: 3, parking: 1, park: 1, landmark: 1 },
    big: ["neontower", "office", "tower", "apartment_tall"], mid: ["pagoda", "apartment", "shop_wide", "diner"], small: ["shop", "kiosk"],
    street: ["lantern", "neon", "vending", "bin", "lamp", "scooter", "bike", "phonebox"], park: ["tree", "bamboo", "bush", "lantern", "bench"], plaza: ["stall", "lantern", "neon", "billboard", "parasol"], special: [], water: ["boat"],
    landmark: "neontower", boss: "dragon", bossName: "Neon Dragon", districts: ["Lantern Alley", "Arcade Row", "Noodle Street", "Pixel Plaza", "Skyline Loop", "Rain Market", "Laser Gate", "Midnight Hub"],
  },
  {
    id: "haystack", name: "Haystack Valley", blurb: "Barns, tractors, cows and windmills", band: "bluegrass", bpm: 120, root: 55,
    sky: ["#4a9ae8", "#a8d8f2", "#f8f2d8"], ground: { road: "#7a6a54", line: "#f2e8c0", walk: "#c8b48a", grass: "#8ac84a", plaza: "#d8c088", lot: "#b8a070", water: "#4ab0d8", out: "#9ac850" },
    backdrop: "farm", weather: "leaves", nightBias: 0,
    walls: ["#c83a2a", "#f2e8d8", "#e8d0a8", "#d8a878"], roofs: ["#6a2a22", "#4a4a4a"], leaves: ["#5ab83a", "#7ac84a", "#e8a83a"],
    people: ["man", "woman", "hatter", "capper", "redhead"], animals: ["cow", "cow", "sheep", "sheep", "pig", "chicken", "chicken", "dog"], cars: ["tractor", "pickup", "tractor", "truck", "car"], trains: ["loco", "freight"],
    blocks: { special: 6, res: 3, park: 2, shops: 1, water: 1, landmark: 1 },
    big: ["barn", "silo", "windmill"], mid: ["house", "cottage", "barn"], small: ["cottage", "shop", "kiosk"],
    street: ["hay", "barrel", "crate", "mailbox", "pumpkin", "bench", "lamp"], park: ["oak", "tree", "bush", "flowers", "hay"], plaza: ["stall", "hay", "pumpkin", "flag", "balloons"],
    special: ["corn", "hay", "cow", "sheep", "pig", "chicken", "pumpkin", "tractor"], water: ["boat"],
    landmark: "bigbarn", boss: "rooster", bossName: "Robo Rooster", districts: ["Hay Fields", "Corn Rows", "Barnyard", "Mill Creek", "Pumpkin Patch", "Orchard Lane", "Silo Hill", "Market Green"],
  },
  {
    id: "emerald", name: "Emerald Ruins", blurb: "Jungle temples, totems, huts and giant trees", band: "tropical", bpm: 110, root: 52,
    sky: ["#3a8ac8", "#8ad0d8", "#e8f2d8"], ground: { road: "#6a5a42", line: "#e8d8a8", walk: "#a89a72", grass: "#4a9a3a", plaza: "#b8a878", lot: "#8a7a5a", water: "#2aa8a8", out: "#3a8a3a" },
    backdrop: "jungle", weather: "fireflies", nightBias: 0.1,
    walls: ["#a8987a", "#8a9a7a", "#c8b48a", "#9a8a6a"], roofs: ["#c8a858"], leaves: ["#2a8a3a", "#3aa84a", "#1e7a3a"],
    people: ["man", "woman", "hatter", "capper", "worker"], animals: ["dog", "pig"], cars: ["jeep", "jeep", "pickup", "truck"], trains: ["loco", "freight"],
    blocks: { park: 4, special: 4, res: 2, plaza: 2, water: 2, landmark: 1 },
    big: ["temple", "hut"], mid: ["hut", "temple"], small: ["hut", "tent", "kiosk"],
    street: ["tiki", "lantern", "barrel", "crate", "rock", "bamboo", "palm"], park: ["jungletree", "palm", "bamboo", "bush", "rock", "tiki"], plaza: ["stall", "tiki", "tent", "lantern", "statue"],
    special: ["jungletree", "tiki", "bamboo", "rock", "palm", "tent"], water: ["boat"],
    landmark: "ziggurat", boss: "ape", bossName: "Stone Ape", districts: ["Vine Gate", "Totem Row", "Canopy Court", "River Bend", "Lost Steps", "Parrot Plaza", "Moss Hollow", "Jade Pool"],
  },
  {
    id: "skyport", name: "Skyport Terminal", blurb: "Jets, hangars, luggage tugs and a control tower", band: "house", bpm: 124, root: 51,
    sky: ["#3a7ae0", "#8ac0f0", "#eef2f6"], ground: { road: "#3e424a", line: "#ffd23a", walk: "#b8bcc4", grass: "#7ab85a", plaza: "#c8ccd4", lot: "#8a8e96", water: "#3a8ad0", out: "#8ac06a" },
    backdrop: "hills", weather: "none", nightBias: 0.1,
    walls: ["#d8dee6", "#c8d0da", "#e8ecf0", "#b8c4d0"], roofs: ["#5a6a7a", "#3a4a5a"], leaves: ["#4aa83a", "#5ab84a"],
    people: ["man", "woman", "worker", "capper", "blonde", "hatter"], animals: ["dog"], cars: ["tug", "tug", "car", "van", "citybus", "truck", "taxi"], trains: ["loco", "wagon"],
    blocks: { special: 5, parking: 3, down: 2, plaza: 2, park: 1, landmark: 1 },
    big: ["terminal", "hangar", "office_wide"], mid: ["hangar", "garage", "shop_wide"], small: ["kiosk", "shop"],
    street: ["lamp", "cone", "lights", "bin", "vending", "busstop", "bench", "crate"], park: ["tree", "bush", "flowers", "bench"], plaza: ["kiosk", "parasol", "vending", "billboard", "flag"],
    special: ["plane_small", "tug", "cone", "crate", "container", "dish"], water: ["boat"],
    landmark: "ctower", boss: "jetmech", bossName: "Jet Titan", districts: ["Gate A", "Runway One", "Cargo Apron", "Hangar Row", "Arrivals", "Departures", "Fuel Farm", "Sky Lounge"],
  },
  {
    id: "ironworks", name: "Ironworks Yard", blurb: "Factories, chimneys, rail yards and steel", band: "industrial", bpm: 116, root: 47,
    sky: ["#5a7a9a", "#a8b8c8", "#e8dcc8"], ground: { road: "#3a3a40", line: "#f2c84a", walk: "#8a8a8a", grass: "#7a9a5a", plaza: "#9a9088", lot: "#6a6a6e", water: "#4a6a7a", out: "#7a7a6a" },
    backdrop: "skyline", weather: "none", nightBias: 0.2,
    walls: ["#a87a5a", "#8a6a5a", "#9a8a7a", "#b89a7a", "#7a6a6a"], roofs: ["#4a4e58", "#5a5e68"], leaves: ["#6a8a4a", "#5a7a3a"],
    people: ["worker", "worker", "worker", "man", "capper"], animals: ["dog"], cars: ["truck", "truck", "forklift", "pickup", "van", "car"], trains: ["loco", "freight"],
    blocks: { special: 5, down: 3, parking: 3, shops: 1, plaza: 1, landmark: 1 },
    big: ["factory", "tank", "warehouse"], mid: ["warehouse", "garage", "silo"], small: ["shop", "kiosk"],
    street: ["drum", "barrel", "pipes", "cone", "crate", "lamp", "dumpster", "lights"], park: ["tree", "bush", "bench", "rock"], plaza: ["stall", "vending", "flag", "billboard"],
    special: ["container", "pipes", "drum", "crate", "forklift", "dumpster"], water: ["boat"],
    landmark: "furnace", boss: "steamer", bossName: "Steam Golem", districts: ["Foundry Row", "Rail Yard", "Smokestack Lane", "Steel Mill", "Gear Works", "Coal Dock", "Rivet Square", "Boiler House"],
  },
  {
    id: "lunar", name: "Lunar Colony", blurb: "Moon domes, rovers, astronauts and a launch rocket", band: "space", bpm: 96, root: 49,
    sky: ["#02020a", "#0a0a1e", "#1e1e3a"], ground: { road: "#4a4a52", line: "#7ad8ff", walk: "#8a8a92", grass: "#6a6a74", plaza: "#a0a0a8", lot: "#7a7a82", water: "#3a3a5a", out: "#8e8e96" },
    backdrop: "moon", weather: "stars", nightBias: 0.85,
    walls: ["#dfe6ee", "#c8d2dc", "#eef2f6", "#b8c4d0"], roofs: ["#5a6a7a"], leaves: ["#3ab87a"],
    people: ["astronaut"], animals: [], cars: ["rover", "rover", "tug"], trains: ["loco", "wagon"],
    blocks: { special: 5, res: 3, plaza: 2, parking: 2, down: 1, landmark: 1 },
    big: ["dome", "hangar", "tank"], mid: ["dome", "garage"], small: ["kiosk", "dish"],
    street: ["solar", "dish", "moonrock", "lamp", "crate", "drum", "flag"], park: ["moonrock", "dish", "solar", "rock"], plaza: ["flag", "kiosk", "dish", "vending"],
    special: ["moonrock", "solar", "dish", "rover", "crate"], water: [],
    landmark: "rocket", boss: "walker", bossName: "Moon Walker", districts: ["Crater Base", "Dome Ring", "Launch Pad", "Rover Bay", "Solar Field", "Lab Row", "Dark Side", "Earthrise Point"],
  },
];

export const STAGES_PER_REALM = 100;
export const DESIGNED_STAGES = REALMS.length * STAGES_PER_REALM;
export function realmOf(stage: number): Realm { return REALMS[Math.floor((Math.max(1, stage) - 1) / STAGES_PER_REALM) % REALMS.length]; }

export interface MoodLight { sky: [string, string, string]; sun: string; sunI: number; hemi: [string, string]; hemiI: number; amb: number; fog: string; night: number; exposure: number }
/** the light for a city at a time of day */
export function lightFor(r: Realm, mood: Mood): MoodLight {
  const moon = r.id === "lunar";
  if (moon) return { sky: r.sky, sun: "#f2f6ff", sunI: 2.4, hemi: ["#8a9ac8", "#3a3a48"], hemiI: 0.7, amb: 0.25, fog: "#14142a", night: 0.7, exposure: 1.1 };
  if (r.id === "neon" || mood === "night") return { sky: r.id === "neon" ? r.sky : ["#060a1e", "#14204a", "#3a3a6a"], sun: "#8aa8ff", sunI: 0.9, hemi: ["#5a6ac8", "#2a2238"], hemiI: 0.8, amb: 0.35, fog: r.id === "neon" ? "#2a1a40" : "#1a2240", night: 1, exposure: 1.25 };
  if (mood === "sunset") return { sky: ["#3a4a9a", "#e88a6a", "#ffc87a"], sun: "#ffb070", sunI: 2.2, hemi: ["#f8b890", "#5a4a5a"], hemiI: 0.85, amb: 0.25, fog: "#e8a888", night: 0.45, exposure: 1.15 };
  if (mood === "dawn") return { sky: ["#5a7ac8", "#f2b8c8", "#ffe8d0"], sun: "#ffd8b0", sunI: 2.0, hemi: ["#f2d0e0", "#6a6a78"], hemiI: 0.9, amb: 0.28, fog: "#f0d0d0", night: 0.2, exposure: 1.15 };
  if (mood === "storm") return { sky: ["#3a4452", "#6a7482", "#9aa2aa"], sun: "#d8e0ea", sunI: 1.3, hemi: ["#a8b4c4", "#4a4e58"], hemiI: 1.0, amb: 0.35, fog: "#8a929c", night: 0.35, exposure: 1.15 };
  return { sky: r.sky, sun: "#fff4e0", sunI: 2.6, hemi: [r.sky[1], "#6a6458"], hemiI: 1.0, amb: 0.3, fog: r.sky[2], night: 0, exposure: 1.1 };
}
