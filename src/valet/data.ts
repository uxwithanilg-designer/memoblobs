// Valet Vendetta: everything the game is made of, as data — the twelve districts of Velvet City (each with its own
// sky, streets, buildings, neon, weather, music and boss machine), the cars you take back from the Crusher Syndicate,
// the roof guns, the bombs, the power-ups, the upgrades and the job types. Pure data: no three.js, so the stage
// planner and the tests can use it in Node too.

// ---------------------------------------------------------------- districts
export type Style = "suburb" | "downtown" | "lantern" | "docks" | "motel" | "snow" | "beach" | "rail" | "roof" | "jet" | "casino" | "works";
export type Weather = "none" | "rain" | "snow" | "fog" | "embers" | "leaves" | "petals" | "sparkle" | "dust";
export type Band = "lofi" | "synthwave" | "trap" | "techno" | "surf" | "chill" | "tropical" | "breaks" | "dnb" | "electro" | "swing" | "war";
export type Scale = "major" | "minor" | "dorian" | "mixo" | "phryg" | "penta" | "harm" | "lydian";
export type Far = "skyline" | "hills" | "sea" | "mesas" | "peaks" | "cranes" | "towers" | "pines" | "runway" | "stacks";
export type BossKind = "mower" | "limo" | "dragon" | "tow" | "monster" | "plow" | "bus" | "loco" | "heli" | "tug" | "vault" | "crusher";

export interface Land {
  id: Style; name: string; blurb: string;
  /** sky: zenith, middle, horizon; fog colour and distance; the moon or sun */
  sky: [string, string, string]; fog: string; fogFar: number; disc: "moon" | "sun"; discCol: string; discY: number; stars: number;
  /** light: the key light (moon / low sun), the ambient sky and ground colours and how bright the night is */
  key: string; keyInt: number; hemiSky: string; hemiGround: string; hemiInt: number; night: boolean;
  /** streets: asphalt, lane paint, sidewalks, curbs, lawns */
  road: string; paint: string; walk: string; curb: string; grass: string;
  /** buildings: wall colours, roof colours, lit-window colours and the neon on the signs; the street-lamp light */
  walls: string[]; roofs: string[]; wins: string[]; neon: string[]; lamp: string;
  /** how tall the buildings grow (metres) */
  tall: [number, number];
  far: Far; weather: Weather;
  /** music: band, scale, tempo and root note */
  band: Band; scale: Scale; bpm: number; root: number;
  boss: BossKind;
}

export const LANDS: Land[] = [
  { id: "suburb", name: "Maple Lane", blurb: "Quiet dusk streets, picket fences and garages full of secrets",
    sky: ["#2A2A6A", "#B85A7A", "#FFB07A"], fog: "#9A6A8A", fogFar: 260, disc: "sun", discCol: "#FFC88A", discY: 0.06, stars: 0.25,
    key: "#FFB88A", keyInt: 1.15, hemiSky: "#8A8AD8", hemiGround: "#4A3A3A", hemiInt: 0.9, night: false,
    road: "#3A3A44", paint: "#F2E8C8", walk: "#A8A0A0", curb: "#C8C0B8", grass: "#4A8A3A",
    walls: ["#E8D8C0", "#C8D8E8", "#E8C8B8", "#D8E8C8", "#F0E8D8", "#C8C0D8"], roofs: ["#5A3A3A", "#3A4A5A", "#6A4A3A", "#4A4A4A"], wins: ["#FFD88A", "#FFC86A", "#FFE8B0"], neon: ["#FF8A5A", "#FFD23A"], lamp: "#FFC878",
    tall: [5, 9], far: "hills", weather: "leaves", band: "lofi", scale: "dorian", bpm: 86, root: 57, boss: "mower" },
  { id: "downtown", name: "Neon Downtown", blurb: "Glass towers, wet streets and neon on every corner",
    sky: ["#0A0A2A", "#2A1A5A", "#7A3A8A"], fog: "#3A2A5A", fogFar: 300, disc: "moon", discCol: "#E8E0FF", discY: 0.32, stars: 0.5,
    key: "#8A9AFF", keyInt: 0.75, hemiSky: "#5A5AAA", hemiGround: "#2A1A3A", hemiInt: 0.8, night: true,
    road: "#26242E", paint: "#E8E8F0", walk: "#5A5868", curb: "#7A7888", grass: "#2A5A3A",
    walls: ["#3A4A6A", "#2A3A5A", "#4A3A6A", "#5A6A8A", "#3A3A4A", "#6A5A7A"], roofs: ["#2A2A3A", "#3A3A4A"], wins: ["#9AE8FF", "#FFE8A0", "#C8B8FF", "#FFFFFF"], neon: ["#FF3AC8", "#3AE8FF", "#B07AFF", "#FFE03A"], lamp: "#C8D8FF",
    tall: [18, 60], far: "skyline", weather: "rain", band: "synthwave", scale: "minor", bpm: 104, root: 52, boss: "limo" },
  { id: "lantern", name: "Lantern Quarter", blurb: "Paper lanterns over narrow streets and night markets",
    sky: ["#1A0A2A", "#4A1A3A", "#A84A3A"], fog: "#5A2A3A", fogFar: 240, disc: "moon", discCol: "#FFE8C8", discY: 0.28, stars: 0.4,
    key: "#FF9A7A", keyInt: 0.7, hemiSky: "#8A4A6A", hemiGround: "#3A1A1A", hemiInt: 0.85, night: true,
    road: "#3A2E2E", paint: "#F2D88A", walk: "#7A5A4A", curb: "#9A7A6A", grass: "#3A6A3A",
    walls: ["#C83A2A", "#E8D8B8", "#8A2A2A", "#D8B88A", "#5A3A2A", "#E8C8A8"], roofs: ["#2A4A3A", "#1A2A2A", "#3A2A2A"], wins: ["#FFB06A", "#FFD88A", "#FF8A5A"], neon: ["#FF3A3A", "#FFD23A", "#3AE8A8", "#FF7A3A"], lamp: "#FFA860",
    tall: [7, 16], far: "towers", weather: "petals", band: "trap", scale: "penta", bpm: 92, root: 55, boss: "dragon" },
  { id: "docks", name: "Dockside", blurb: "Stacked containers, giant cranes and fog off the harbour",
    sky: ["#0A1420", "#1A2A3A", "#3A5A6A"], fog: "#2A3A48", fogFar: 200, disc: "moon", discCol: "#D8E8F0", discY: 0.22, stars: 0.3,
    key: "#7AA8C8", keyInt: 0.7, hemiSky: "#3A5A7A", hemiGround: "#1A2228", hemiInt: 0.85, night: true,
    road: "#2E3236", paint: "#F2D23A", walk: "#5A6068", curb: "#7A8088", grass: "#2A4A3A",
    walls: ["#5A6A7A", "#7A5A4A", "#4A5A5A", "#8A8A7A", "#6A4A3A"], roofs: ["#3A4048", "#4A3A32"], wins: ["#FFD88A", "#C8E8FF"], neon: ["#FFB03A", "#3AE8FF", "#FF5A3A"], lamp: "#FFC060",
    tall: [8, 18], far: "cranes", weather: "fog", band: "techno", scale: "phryg", bpm: 122, root: 50, boss: "tow" },
  { id: "motel", name: "Sunset Strip", blurb: "Desert motels, cactus lots and a sky on fire",
    sky: ["#2A1A5A", "#E85A5A", "#FFC86A"], fog: "#D88A6A", fogFar: 300, disc: "sun", discCol: "#FFE08A", discY: 0.04, stars: 0.1,
    key: "#FFB06A", keyInt: 1.3, hemiSky: "#FF9A8A", hemiGround: "#6A3A2A", hemiInt: 0.95, night: false,
    road: "#4A4040", paint: "#FFF0C8", walk: "#C8A888", curb: "#D8B898", grass: "#C89A5A",
    walls: ["#F2C8A0", "#E8A88A", "#F2E0C0", "#C8E0D8", "#F2B8B8"], roofs: ["#C85A3A", "#8A5A3A", "#3A8A8A"], wins: ["#FFE8A8", "#FFC88A"], neon: ["#FF3A8A", "#3AE8D8", "#FFE03A", "#FF7A3A"], lamp: "#FFD08A",
    tall: [4, 8], far: "mesas", weather: "dust", band: "surf", scale: "mixo", bpm: 112, root: 59, boss: "monster" },
  { id: "snow", name: "Frostpeak Village", blurb: "Ski chalets, snowbanks and pines under the northern lights",
    sky: ["#0A1A3A", "#1A3A6A", "#3A8A9A"], fog: "#5A7A9A", fogFar: 230, disc: "moon", discCol: "#F0F8FF", discY: 0.3, stars: 0.8,
    key: "#A8C8FF", keyInt: 0.85, hemiSky: "#7A9AD8", hemiGround: "#8A9AB0", hemiInt: 1.0, night: true,
    road: "#4A5058", paint: "#F2F2F2", walk: "#D8E0EA", curb: "#E8F0F8", grass: "#E8F0FA",
    walls: ["#8A5A3A", "#A86A4A", "#6A4A3A", "#C8B8A8", "#5A3A2A"], roofs: ["#F0F6FF", "#E0EAF6"], wins: ["#FFC86A", "#FFD88A", "#FFB04A"], neon: ["#3AE8FF", "#FF5A8A", "#7AFF9A"], lamp: "#FFD8A0",
    tall: [5, 11], far: "peaks", weather: "snow", band: "chill", scale: "lydian", bpm: 100, root: 60, boss: "plow" },
  { id: "beach", name: "Boardwalk Bay", blurb: "Palm boulevards, a glowing pier and a big wheel by the sea",
    sky: ["#1A2A6A", "#C85AAA", "#FFB08A"], fog: "#B87A9A", fogFar: 280, disc: "sun", discCol: "#FFD0A0", discY: 0.03, stars: 0.2,
    key: "#FFB0A0", keyInt: 1.1, hemiSky: "#C89AD8", hemiGround: "#6A4A4A", hemiInt: 0.95, night: false,
    road: "#3E3A44", paint: "#FFFFFF", walk: "#E8D8B8", curb: "#F2E8D0", grass: "#E8D098",
    walls: ["#F2F2E8", "#A8E8E0", "#F2C8D8", "#FFE8A8", "#C8D8FF"], roofs: ["#E87A5A", "#3AA8C8", "#F2F2F2"], wins: ["#FFE8C8", "#C8F2FF"], neon: ["#FF5AC8", "#3AF2E8", "#FFE03A"], lamp: "#FFE0B0",
    tall: [5, 14], far: "sea", weather: "sparkle", band: "tropical", scale: "major", bpm: 104, root: 62, boss: "bus" },
  { id: "rail", name: "Railyard Row", blurb: "Freight wagons, brick warehouses and smoking stacks at dawn",
    sky: ["#3A3A5A", "#8A6A7A", "#E8A87A"], fog: "#8A7070", fogFar: 240, disc: "sun", discCol: "#FFD8B0", discY: 0.08, stars: 0.05,
    key: "#FFC8A0", keyInt: 1.0, hemiSky: "#9A8AA8", hemiGround: "#4A3A32", hemiInt: 0.9, night: false,
    road: "#3A3634", paint: "#F2E0A0", walk: "#7A6A60", curb: "#9A8A80", grass: "#5A6A3A",
    walls: ["#8A3A2A", "#A84A32", "#6A3A2A", "#7A6A5A", "#5A4A3A"], roofs: ["#3A3A3A", "#4A3A32", "#5A5A5A"], wins: ["#FFD88A", "#FFE8B0"], neon: ["#FFB03A", "#FF5A3A"], lamp: "#FFC070",
    tall: [8, 16], far: "stacks", weather: "dust", band: "breaks", scale: "dorian", bpm: 128, root: 53, boss: "loco" },
  { id: "roof", name: "Skyline Decks", blurb: "Rooftop parking decks high above the city lights",
    sky: ["#050818", "#101A40", "#2A3A7A"], fog: "#1A2450", fogFar: 360, disc: "moon", discCol: "#FFFFFF", discY: 0.4, stars: 1,
    key: "#8AA8FF", keyInt: 0.7, hemiSky: "#4A5AA8", hemiGround: "#1A1A2A", hemiInt: 0.8, night: true,
    road: "#2A2C36", paint: "#3AE8FF", walk: "#4A4C5A", curb: "#6A6C7A", grass: "#2A4A3A",
    walls: ["#3A4A5A", "#5A6A7A", "#2A3A4A", "#7A8A9A"], roofs: ["#2A2A34", "#3A3A44"], wins: ["#C8E8FF", "#FFE8A0", "#FFFFFF"], neon: ["#3AE8FF", "#FF3AC8", "#7AFF7A", "#FFE03A"], lamp: "#C0E0FF",
    tall: [4, 10], far: "skyline", weather: "none", band: "dnb", scale: "minor", bpm: 172, root: 54, boss: "heli" },
  { id: "jet", name: "Jetport Cargo", blurb: "Hangars, cargo jets and runway lights to the horizon",
    sky: ["#0A0A20", "#1A2448", "#4A5A8A"], fog: "#2A3458", fogFar: 320, disc: "moon", discCol: "#F0F0FF", discY: 0.25, stars: 0.7,
    key: "#9AB0FF", keyInt: 0.75, hemiSky: "#4A5A9A", hemiGround: "#1A1A24", hemiInt: 0.85, night: true,
    road: "#30323A", paint: "#F2D23A", walk: "#5A5C66", curb: "#7A7C86", grass: "#2A4A32",
    walls: ["#C8CCD8", "#8A9AB0", "#5A6A80", "#E8E8F0"], roofs: ["#5A6070", "#8A90A0"], wins: ["#C8E8FF", "#FFE8A0"], neon: ["#3AA8FF", "#FF3A3A", "#3AFF8A", "#FFE03A"], lamp: "#E0E8FF",
    tall: [9, 16], far: "runway", weather: "none", band: "electro", scale: "harm", bpm: 126, root: 51, boss: "tug" },
  { id: "casino", name: "Lucky Strip", blurb: "Gold neon, dancing fountains and high-roller valet lanes",
    sky: ["#1A0A2A", "#3A1A4A", "#8A3A6A"], fog: "#4A2A4A", fogFar: 280, disc: "moon", discCol: "#FFF0D0", discY: 0.35, stars: 0.4,
    key: "#FFB88A", keyInt: 0.75, hemiSky: "#8A5A9A", hemiGround: "#3A2228", hemiInt: 0.9, night: true,
    road: "#2E2830", paint: "#FFD23A", walk: "#6A5A60", curb: "#C8A858", grass: "#2A5A3A",
    walls: ["#E8D8A8", "#8A2A4A", "#2A2A3A", "#C8A858", "#5A2A6A", "#F2E8D8"], roofs: ["#3A2A2A", "#C8A858"], wins: ["#FFE8A0", "#FFC86A", "#FFFFFF"], neon: ["#FFD23A", "#FF3A6A", "#B03AFF", "#3AE8FF"], lamp: "#FFD890",
    tall: [12, 36], far: "towers", weather: "sparkle", band: "swing", scale: "mixo", bpm: 118, root: 58, boss: "vault" },
  { id: "works", name: "Crusher Works", blurb: "The Syndicate's foundry: furnaces, crushers and red alarms",
    sky: ["#1A0505", "#4A1010", "#A83A1A"], fog: "#4A1A10", fogFar: 220, disc: "moon", discCol: "#FFB08A", discY: 0.2, stars: 0.15,
    key: "#FF7A4A", keyInt: 0.85, hemiSky: "#8A3A2A", hemiGround: "#2A1008", hemiInt: 0.85, night: true,
    road: "#2E2624", paint: "#FFB03A", walk: "#4A3A34", curb: "#6A5048", grass: "#3A2A1A",
    walls: ["#4A3A34", "#6A4A3A", "#3A3A3A", "#5A3A2A"], roofs: ["#2A2220", "#3A2A24"], wins: ["#FF8A3A", "#FFB04A"], neon: ["#FF3A1A", "#FFB03A", "#FF5A3A"], lamp: "#FF9A50",
    tall: [10, 24], far: "stacks", weather: "embers", band: "war", scale: "harm", bpm: 132, root: 48, boss: "crusher" },
];
export const DESIGNED_STAGES = 1200;
export const STAGES_PER_LAND = DESIGNED_STAGES / LANDS.length;

// ---------------------------------------------------------------- job types
export type Mission = "park" | "squeeze" | "sneak" | "heist" | "getaway" | "rush" | "convoy" | "boss";
export const MISSION: Record<Mission, { title: string; hint: string; col: string }> = {
  park: { title: "Park It", hint: "Drive to the glowing bay and stop inside the lines", col: "#3AE8C8" },
  squeeze: { title: "Tight Squeeze", hint: "A narrow bay: line the car up straight and ease in", col: "#7AA8FF" },
  sneak: { title: "Night Sneak", hint: "Keep out of the Crusher Watch searchlights", col: "#B07AFF" },
  heist: { title: "Car Heist", hint: "Sneak past the guards on foot, take the car and park it", col: "#FF7AB0" },
  getaway: { title: "Getaway", hint: "Wreck every Crusher ride on your tail, then park", col: "#FF6A3A" },
  rush: { title: "Rush Hour", hint: "Park before the clock runs out", col: "#FFC83A" },
  convoy: { title: "Valet Run", hint: "Deliver every car in the lot, one after another", col: "#5AE87A" },
  boss: { title: "Boss Showdown", hint: "Wreck the boss machine, then park in its bay", col: "#FF3A5A" },
};

// ---------------------------------------------------------------- bosses
export type Attack = "ram" | "spray" | "mortar" | "flame" | "mines" | "rockets" | "minions" | "hook";
export interface BossDef { kind: BossKind; name: string; title: string; hp: number; speed: number; len: number; wid: number; attacks: Attack[]; col: [string, string, string] }
export const BOSSES: Record<BossKind, BossDef> = {
  mower: { kind: "mower", name: "Hedgecutter", title: "an armoured lawn-mower truck with spinning blades", hp: 900, speed: 9, len: 6.2, wid: 3.2, attacks: ["ram", "spray"], col: ["#3AA84A", "#F2D23A", "#2A2A2A"] },
  limo: { kind: "limo", name: "Gridlock", title: "a stretch limo with roof turrets", hp: 1200, speed: 12, len: 8.6, wid: 2.6, attacks: ["spray", "rockets", "minions"], col: ["#1A1A24", "#C8A858", "#FF3AC8"] },
  dragon: { kind: "dragon", name: "Dragon Float", title: "a parade dragon on wheels that breathes fire", hp: 1400, speed: 10, len: 9, wid: 3, attacks: ["flame", "ram", "spray"], col: ["#C82A2A", "#FFD23A", "#2A8A5A"] },
  tow: { kind: "tow", name: "Big Hook", title: "a crane tow truck with a swinging wrecking hook", hp: 1600, speed: 9, len: 7.6, wid: 3, attacks: ["hook", "mines", "spray"], col: ["#FFB03A", "#2A2A2A", "#E8E8E8"] },
  monster: { kind: "monster", name: "Dust Devil", title: "a monster truck on giant tyres", hp: 1800, speed: 13, len: 6.4, wid: 3.6, attacks: ["ram", "mortar", "spray"], col: ["#E85A2A", "#2A2A2A", "#FFE03A"] },
  plow: { kind: "plow", name: "Snowcrusher", title: "a snowplough tank that throws ice bombs", hp: 2000, speed: 9, len: 7.4, wid: 3.6, attacks: ["ram", "mortar", "mines"], col: ["#E8F0FF", "#3A8AE8", "#FF5A3A"] },
  bus: { kind: "bus", name: "Shark Bus", title: "an armoured party bus with a shark grin", hp: 2200, speed: 11, len: 10, wid: 3, attacks: ["spray", "minions", "rockets"], col: ["#3AA8C8", "#F2F2F2", "#FF5A5A"] },
  loco: { kind: "loco", name: "Rail Ram", title: "a locomotive cab on tank tracks", hp: 2400, speed: 10, len: 9.4, wid: 3.2, attacks: ["ram", "mortar", "flame"], col: ["#2A2A2A", "#C83A2A", "#FFC83A"] },
  heli: { kind: "heli", name: "Nightbird", title: "a gunship helicopter with a searchlight", hp: 2500, speed: 14, len: 8, wid: 8, attacks: ["spray", "rockets", "mines"], col: ["#2A3040", "#3AE8FF", "#FF3A3A"] },
  tug: { kind: "tug", name: "Runway Rhino", title: "an airport tug turned into a tank", hp: 2700, speed: 11, len: 7, wid: 3.6, attacks: ["ram", "rockets", "mortar"], col: ["#FFD23A", "#2A2A2A", "#3AA8FF"] },
  vault: { kind: "vault", name: "Jackpot", title: "a golden armoured cash truck that fires coin cannons", hp: 2900, speed: 11, len: 7.8, wid: 3.2, attacks: ["spray", "mines", "minions", "rockets"], col: ["#E8C048", "#5A2A6A", "#FFFFFF"] },
  crusher: { kind: "crusher", name: "Baron Crankshaw's Crusher", title: "the Syndicate's giant crushing tank", hp: 3400, speed: 10, len: 11, wid: 4.4, attacks: ["ram", "flame", "mortar", "rockets", "minions"], col: ["#3A3A3A", "#FF3A1A", "#FFB03A"] },
};

// ---------------------------------------------------------------- the cars you deliver
export type Body = "muscle" | "sedan" | "hatch" | "coupe" | "pickup" | "suv" | "van" | "taxi" | "limo" | "buggy" | "super" | "retro" | "jeep" | "wagon" | "food" | "ev";
export interface CarDef { id: Body; name: string; blurb: string; len: number; wid: number; hgt: number; top: number; accel: number; grip: number; hp: number; unlock: number }
export const CARS: CarDef[] = [
  { id: "hatch", name: "Pocket Hatch", blurb: "Small, nimble and easy to park", len: 3.9, wid: 1.8, hgt: 1.5, top: 22, accel: 11, grip: 9.5, hp: 90, unlock: 1 },
  { id: "sedan", name: "Cruiser LX", blurb: "A comfy four-door that does everything well", len: 4.6, wid: 1.9, hgt: 1.45, top: 25, accel: 11, grip: 9, hp: 100, unlock: 1 },
  { id: "muscle", name: "Brawler V8", blurb: "Loud, fast and a little wild at the back", len: 4.8, wid: 2.0, hgt: 1.35, top: 31, accel: 14, grip: 7.5, hp: 110, unlock: 1 },
  { id: "taxi", name: "Yellow Cab", blurb: "Knows every street in the city", len: 4.7, wid: 1.9, hgt: 1.5, top: 25, accel: 11, grip: 9, hp: 105, unlock: 3 },
  { id: "pickup", name: "Haul Pickup", blurb: "Long bed, tough bumpers", len: 5.3, wid: 2.1, hgt: 1.75, top: 24, accel: 10, grip: 8.5, hp: 140, unlock: 5 },
  { id: "coupe", name: "Velvet Coupe", blurb: "A sleek two-door with sharp steering", len: 4.4, wid: 1.9, hgt: 1.3, top: 30, accel: 14, grip: 10, hp: 95, unlock: 8 },
  { id: "suv", name: "Trail SUV", blurb: "Big, heavy and hard to scratch", len: 4.9, wid: 2.1, hgt: 1.85, top: 25, accel: 10, grip: 8.5, hp: 150, unlock: 12 },
  { id: "van", name: "Courier Van", blurb: "A box on wheels: take the corners slow", len: 5.4, wid: 2.1, hgt: 2.3, top: 21, accel: 8.5, grip: 8, hp: 160, unlock: 16 },
  { id: "buggy", name: "Dune Buggy", blurb: "Open frame, big tyres, pure fun", len: 3.6, wid: 1.9, hgt: 1.5, top: 28, accel: 15, grip: 8, hp: 80, unlock: 22 },
  { id: "retro", name: "Retro Roadster", blurb: "Chrome, fins and whitewall tyres", len: 5.0, wid: 2.0, hgt: 1.35, top: 26, accel: 11, grip: 8, hp: 110, unlock: 30 },
  { id: "jeep", name: "Rock Crawler", blurb: "Roll bars and a winch: goes anywhere", len: 4.3, wid: 2.0, hgt: 1.9, top: 24, accel: 12, grip: 9, hp: 145, unlock: 40 },
  { id: "wagon", name: "Woodie Wagon", blurb: "Wood panels and a surfboard on the roof", len: 5.0, wid: 1.95, hgt: 1.55, top: 24, accel: 10, grip: 8.5, hp: 120, unlock: 55 },
  { id: "ev", name: "Ion EV", blurb: "Silent, smooth and instant power", len: 4.7, wid: 1.95, hgt: 1.4, top: 30, accel: 17, grip: 10, hp: 105, unlock: 70 },
  { id: "food", name: "Taco Truck", blurb: "Smells great, turns like a ship", len: 5.8, wid: 2.2, hgt: 2.6, top: 20, accel: 8, grip: 7.5, hp: 170, unlock: 90 },
  { id: "limo", name: "Grand Limo", blurb: "So long it needs two bays", len: 7.2, wid: 2.0, hgt: 1.45, top: 24, accel: 9, grip: 8, hp: 150, unlock: 120 },
  { id: "super", name: "Razor GT", blurb: "Low, wide and wickedly quick", len: 4.5, wid: 2.0, hgt: 1.15, top: 36, accel: 18, grip: 11, hp: 100, unlock: 160 },
];
export const carOf = (id: Body) => CARS.find((c) => c.id === id) ?? CARS[1];
/** paint colours for the cars, 2026 colours: chalk pastels, deep metallics and a few loud ones */
export const PAINTS = ["#E8443A", "#3A8AE8", "#F2D23A", "#2AB89A", "#F2F2F2", "#1A1A22", "#8A5AE8", "#FF7A3A", "#C8D8E8", "#3A4A3A", "#E87AA8", "#5AC8E8", "#A83A5A", "#C8A858", "#7AC85A", "#2A3A6A", "#E8B8A0", "#9AA0A8"];

// ---------------------------------------------------------------- roof guns
export type GunId = "smg" | "twin" | "scatter" | "rocket" | "tesla" | "laser" | "minigun" | "plasma";
export interface GunDef { id: GunId; name: string; blurb: string; price: number; dmg: number; rate: number; range: number; speed: number; spread: number; pellets: number; splash: number; chain: number; beam: boolean; col: string }
export const GUNS: GunDef[] = [
  { id: "smg", name: "Pocket SMG", blurb: "A clip-on roof gun that aims by itself", price: 0, dmg: 9, rate: 7, range: 24, speed: 60, spread: 0.05, pellets: 1, splash: 0, chain: 0, beam: false, col: "#FFD23A" },
  { id: "twin", name: "Twin Uzis", blurb: "Two barrels, twice the noise", price: 900, dmg: 8, rate: 13, range: 24, speed: 62, spread: 0.07, pellets: 1, splash: 0, chain: 0, beam: false, col: "#FFB03A" },
  { id: "scatter", name: "Scatter Gun", blurb: "Six pellets at once: brutal up close", price: 2200, dmg: 8, rate: 1.8, range: 17, speed: 55, spread: 0.22, pellets: 6, splash: 0, chain: 0, beam: false, col: "#FF7A3A" },
  { id: "rocket", name: "Rocket Pod", blurb: "Rockets that blow up in a ring", price: 4500, dmg: 60, rate: 1.3, range: 32, speed: 34, spread: 0.02, pellets: 1, splash: 3.6, chain: 0, beam: false, col: "#FF5A3A" },
  { id: "tesla", name: "Arc Coil", blurb: "Lightning that jumps to three cars", price: 7500, dmg: 22, rate: 2.6, range: 20, speed: 0, spread: 0, pellets: 1, splash: 0, chain: 3, beam: true, col: "#7AE8FF" },
  { id: "laser", name: "Laser Lance", blurb: "A beam that cuts through everything in a line", price: 11000, dmg: 34, rate: 3, range: 38, speed: 0, spread: 0, pellets: 1, splash: 0, chain: 0, beam: true, col: "#FF3AC8" },
  { id: "minigun", name: "Buzzsaw Minigun", blurb: "A storm of bullets", price: 16000, dmg: 7, rate: 24, range: 28, speed: 70, spread: 0.08, pellets: 1, splash: 0, chain: 0, beam: false, col: "#E8E8E8" },
  { id: "plasma", name: "Plasma Cannon", blurb: "Slow, huge, blue balls of doom", price: 24000, dmg: 130, rate: 0.9, range: 34, speed: 26, spread: 0, pellets: 1, splash: 5.2, chain: 0, beam: false, col: "#5A7AFF" },
];
export const gunOf = (id: GunId) => GUNS.find((g) => g.id === id) ?? GUNS[0];

// ---------------------------------------------------------------- bombs (dropped from the boot, or thrown)
export type BombId = "oil" | "spikes" | "mine" | "sticky" | "emp" | "cluster" | "smoke";
export interface BombDef { id: BombId; name: string; blurb: string; price: number; pack: number; dmg: number; radius: number; col: string }
export const BOMBS: BombDef[] = [
  { id: "mine", name: "Road Mine", blurb: "Drops behind you and blows up whatever drives over it", price: 200, pack: 3, dmg: 95, radius: 4.2, col: "#FF5A3A" },
  { id: "oil", name: "Oil Slick", blurb: "Cars that hit the puddle spin out of control", price: 120, pack: 3, dmg: 0, radius: 3.4, col: "#3A3A5A" },
  { id: "spikes", name: "Spike Strip", blurb: "Pops the tyres of anything chasing you", price: 160, pack: 3, dmg: 30, radius: 3, col: "#C8C8D8" },
  { id: "sticky", name: "Sticky Bomb", blurb: "Thrown ahead, sticks to the first car it hits", price: 260, pack: 3, dmg: 150, radius: 4.6, col: "#5AE85A" },
  { id: "emp", name: "EMP Pulse", blurb: "Stops every car nearby and blinds the searchlights", price: 320, pack: 2, dmg: 10, radius: 15, col: "#3AE8FF" },
  { id: "smoke", name: "Smoke Screen", blurb: "A cloud the patrols can't see through", price: 150, pack: 3, dmg: 0, radius: 7, col: "#A8A8B8" },
  { id: "cluster", name: "Cluster Pack", blurb: "Five mines in a fan behind the car", price: 420, pack: 2, dmg: 80, radius: 3.6, col: "#FFB03A" },
];
export const bombOf = (id: BombId) => BOMBS.find((b) => b.id === id) ?? BOMBS[0];

// ---------------------------------------------------------------- power-ups
export type PowerId = "shield" | "ghost" | "slowmo" | "magnet" | "repair" | "radar" | "double" | "wave";
export interface PowerDef { id: PowerId; name: string; blurb: string; price: number; col: string; secs: number }
export const POWERS: PowerDef[] = [
  { id: "repair", name: "Repair Kit", blurb: "Fixes every scratch on the car", price: 160, col: "#3AE87A", secs: 0 },
  { id: "shield", name: "Bumper Shield", blurb: "Bumps and bullets don't scratch you for 10 seconds", price: 220, col: "#3AA8FF", secs: 10 },
  { id: "ghost", name: "Ghost Mode", blurb: "Searchlights and guards can't see you for 10 seconds", price: 260, col: "#B07AFF", secs: 10 },
  { id: "slowmo", name: "Slow-Mo", blurb: "Time slows down for 6 seconds: perfect for tight bays", price: 200, col: "#FFD23A", secs: 6 },
  { id: "wave", name: "Green Wave", blurb: "Traffic pulls over and waits for 12 seconds", price: 180, col: "#5AE85A", secs: 12 },
  { id: "radar", name: "Radar", blurb: "Shows every patrol, guard and chaser on the map for 15 seconds", price: 150, col: "#3AE8E8", secs: 15 },
  { id: "magnet", name: "Coin Magnet", blurb: "Pulls in every coin nearby for 15 seconds", price: 180, col: "#FF5A8A", secs: 15 },
  { id: "double", name: "Double Coins", blurb: "Twice the coins for 20 seconds", price: 240, col: "#FFB03A", secs: 20 },
];
export const powerOf = (id: PowerId) => POWERS.find((p) => p.id === id) ?? POWERS[0];

// ---------------------------------------------------------------- upgrades
export type UpgradeId = "engine" | "grip" | "armor" | "gunner" | "nitro" | "stealth" | "coins" | "hearts";
export const UPGRADES: { id: UpgradeId; name: string; blurb: string }[] = [
  { id: "engine", name: "Engine Tune", blurb: "Every car is faster and quicker off the line" },
  { id: "grip", name: "Sport Tyres", blurb: "Sharper steering and less sliding" },
  { id: "armor", name: "Body Armour", blurb: "Bumps and bullets do less damage" },
  { id: "gunner", name: "Gunsmith", blurb: "Roof guns hit harder and fire faster" },
  { id: "nitro", name: "Nitro Tank", blurb: "More nitro, and it fills up faster" },
  { id: "stealth", name: "Shadow Paint", blurb: "Searchlights take longer to spot you" },
  { id: "coins", name: "Lucky Keys", blurb: "More coins from everything" },
  { id: "hearts", name: "Extra Heart", blurb: "One more heart to play with" },
];
export const MAX_UP = 10;
export const upCost = (lv: number) => Math.round(300 * Math.pow(1.55, lv) / 50) * 50;
export const START_HEARTS = 5;
export const heartsMax = (lv: number) => START_HEARTS + lv;

// ---------------------------------------------------------------- crew and villains (names used in banners and help)
export const HERO = "Rook";
export const BOSS_OF_ALL = "Baron Crankshaw";
export const GANG = "the Crusher Syndicate";
