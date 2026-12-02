// Moonblade Ninja — the twelve lands of the journey. Each is a full art direction: a sky (moon, blood moon, sun,
// eclipse, aurora, lightning), four or five parallax layers painted at load (mountains, bamboo, pagodas, sakura,
// cliffs and waterfalls, a neon skyline, torii paths, caverns, a harbour, floating spirit islands, the shogun's castle,
// a fortress in the clouds), a foreground that passes in front of the camera, weather, the ground and platforms the
// ninja runs on, the clan's soldiers and yokai that live there, its boss, its band (three music styles) and its sounds.
export type Painter = "mountains" | "hills" | "bamboo" | "pines" | "blossom" | "pagodas" | "village" | "castle" | "cliffs" | "skyline" | "roofs" | "torii" | "stalactites" | "crystals" | "sea" | "islands" | "clouds" | "smoke" | "fortress" | "scaffold";
export interface Layer { kind: Painter; color: string; f: number; y: number; h: number; fog: number; detail?: string; alt?: string; snow?: string }
export type Weather = "fireflies" | "petals" | "embers" | "rain" | "snow" | "leaves" | "spirits" | "ash" | "mist" | "sparks";
export type FoeId = "grunt" | "archer" | "gunner" | "shield" | "kunoichi" | "brute" | "monk" | "crow" | "wisp" | "hound" | "spider" | "ninja";
export type BossId = "rival" | "tengu" | "oni" | "serpent" | "frost" | "mech" | "kitsune" | "queen" | "storm" | "crowking" | "shogun" | "eclipse";
export type Ground = "grass" | "stone" | "snow" | "wood" | "tiles" | "metal" | "rock" | "moss" | "crystal" | "sand";
export type Prop = "lantern" | "torii" | "shrine" | "statue" | "bush" | "bamboo" | "rock" | "banner" | "house" | "fence" | "barrel" | "pine" | "sakura" | "maple" | "crystal" | "cart" | "sign" | "grave" | "bell" | "chain";
export interface World {
  id: string; name: string; short: string; time: string;
  sky: [string, string, string]; orb: "moon" | "blood" | "sun" | "eclipse" | "none"; orbX: number; orbY: number; stars: boolean; aurora?: string; lightning?: boolean;
  dark: number; ambient: string; fog: string; light: string;
  layers: Layer[]; fore: "grass" | "bamboo" | "branches" | "icicles" | "rocks" | "chains" | "reeds";
  weather: Weather[];
  ground: Ground; top: string; body: string; body2: string; edge: string;
  plat: "bamboo" | "wood" | "tile" | "metal" | "rope" | "stone" | "crystal" | "ice";
  spike: "bamboo" | "iron" | "crystal" | "ice" | "bone";
  liquid: "water" | "poison" | "lava" | "void";
  liquidC: string;
  props: Prop[];
  foes: FoeId[];
  boss: BossId;
  music: { styles: [string, string, string]; bpm: number; root: number; mood: string };
  amb: string[];
}

export const WORLDS: World[] = [
  {
    id: "bamboo", name: "Moonlit Bamboo Grove", short: "Bamboo Grove", time: "night",
    sky: ["#0b1a2e", "#1c4a5e", "#5fa8a0"], orb: "moon", orbX: 0.72, orbY: 0.24, stars: true,
    dark: 0.42, ambient: "#7a9ec8", fog: "#5c9c98", light: "#ffd27a",
    layers: [
      { kind: "mountains", color: "#2c5a68", f: 0.08, y: 0.62, h: 0.42, fog: 0.5 },
      { kind: "bamboo", color: "#1f4a50", f: 0.22, y: 1, h: 1, fog: 0.55, alt: "#2a5c5e" },
      { kind: "bamboo", color: "#163a3e", f: 0.42, y: 1, h: 1, fog: 0.4, alt: "#1f4c4c" },
      { kind: "bamboo", color: "#0e2a2c", f: 0.68, y: 1, h: 1, fog: 0.25, alt: "#163a38" },
    ],
    fore: "bamboo", weather: ["fireflies", "leaves"],
    ground: "grass", top: "#4a9a5a", body: "#243026", body2: "#1a221c", edge: "#121a14",
    plat: "bamboo", spike: "bamboo", liquid: "water", liquidC: "#2a6a8a",
    props: ["lantern", "torii", "bamboo", "rock", "statue", "shrine", "bush"],
    foes: ["grunt", "archer", "hound", "spider", "kunoichi", "ninja", "monk"], boss: "rival",
    music: { styles: ["M08", "M03", "M13"], bpm: 104, root: 50, mood: "night" }, amb: ["crickets", "bambooWind", "owl"],
  },
  {
    id: "sakura", name: "Sakura Temple Valley", short: "Sakura Valley", time: "dusk",
    sky: ["#2a1a4a", "#a8508a", "#ffb08a"], orb: "sun", orbX: 0.3, orbY: 0.55, stars: false,
    dark: 0.12, ambient: "#f0b0c8", fog: "#e8a0b0", light: "#ffe0a0",
    layers: [
      { kind: "mountains", color: "#8a5a8e", f: 0.06, y: 0.6, h: 0.45, fog: 0.55, snow: "#f4d8e8" },
      { kind: "pagodas", color: "#6a3e6e", f: 0.2, y: 0.74, h: 0.5, fog: 0.5, detail: "#ffd08a" },
      { kind: "blossom", color: "#4a2a4a", f: 0.4, y: 0.92, h: 0.7, fog: 0.4, alt: "#e88ab8" },
      { kind: "blossom", color: "#2e1a30", f: 0.66, y: 1, h: 0.85, fog: 0.2, alt: "#c86a9e" },
    ],
    fore: "branches", weather: ["petals"],
    ground: "grass", top: "#7ab85a", body: "#3a2a30", body2: "#2a1e24", edge: "#1a1218",
    plat: "wood", spike: "iron", liquid: "water", liquidC: "#5a8ab8",
    props: ["lantern", "torii", "sakura", "shrine", "bell", "statue", "fence"],
    foes: ["grunt", "archer", "crow", "kunoichi", "monk", "shield", "ninja"], boss: "tengu",
    music: { styles: ["M03", "M18", "M08"], bpm: 96, root: 55, mood: "sunset" }, amb: ["birds", "templeBell", "wind"],
  },
  {
    id: "ember", name: "Ember Village", short: "Ember Village", time: "fire",
    sky: ["#1a0610", "#6a1a1a", "#ff7a3a"], orb: "blood", orbX: 0.66, orbY: 0.26, stars: false,
    dark: 0.38, ambient: "#ff9a7a", fog: "#c8503a", light: "#ff9a3a",
    layers: [
      { kind: "smoke", color: "#3a1a1e", f: 0.05, y: 0.5, h: 0.5, fog: 0.4, detail: "#ff6a2a" },
      { kind: "castle", color: "#2a1216", f: 0.14, y: 0.66, h: 0.5, fog: 0.5, detail: "#ffa04a" },
      { kind: "village", color: "#22100f", f: 0.34, y: 0.84, h: 0.5, fog: 0.42, detail: "#ffb04a" },
      { kind: "village", color: "#160a0a", f: 0.6, y: 0.98, h: 0.55, fog: 0.25, detail: "#ff8a2a" },
    ],
    fore: "rocks", weather: ["embers", "ash"],
    ground: "stone", top: "#6a4a3a", body: "#2e2220", body2: "#221816", edge: "#140c0c",
    plat: "wood", spike: "iron", liquid: "lava", liquidC: "#ff5a1a",
    props: ["lantern", "house", "barrel", "banner", "fence", "sign", "rock"],
    foes: ["grunt", "gunner", "brute", "monk", "wisp", "shield", "archer"], boss: "oni",
    music: { styles: ["M13", "M04", "M12"], bpm: 122, root: 45, mood: "kranky" }, amb: ["fire", "wind", "bell"],
  },
  {
    id: "falls", name: "Misty Falls Gorge", short: "Misty Falls", time: "dawn",
    sky: ["#1a3a5a", "#5a9ab8", "#c8e8d8"], orb: "sun", orbX: 0.82, orbY: 0.3, stars: false,
    dark: 0.08, ambient: "#c8e8e8", fog: "#a8d8d0", light: "#fff0b0",
    layers: [
      { kind: "cliffs", color: "#4a7a8a", f: 0.08, y: 0.68, h: 0.6, fog: 0.6, detail: "#e8f8ff" },
      { kind: "cliffs", color: "#2e5a64", f: 0.24, y: 0.82, h: 0.75, fog: 0.5, detail: "#d8f0ff" },
      { kind: "pines", color: "#1e4440", f: 0.44, y: 0.94, h: 0.6, fog: 0.4 },
      { kind: "pines", color: "#0e2a28", f: 0.7, y: 1, h: 0.75, fog: 0.2 },
    ],
    fore: "reeds", weather: ["mist", "leaves"],
    ground: "moss", top: "#5aa86a", body: "#2e3e3a", body2: "#222e2c", edge: "#141c1a",
    plat: "rope", spike: "bamboo", liquid: "water", liquidC: "#3a8ab0",
    props: ["rock", "pine", "statue", "torii", "lantern", "bush", "grave"],
    foes: ["archer", "hound", "crow", "spider", "grunt", "kunoichi", "gunner"], boss: "serpent",
    music: { styles: ["M08", "M11", "M03"], bpm: 112, root: 52, mood: "meadow" }, amb: ["waterfall", "birds", "frogs"],
  },
  {
    id: "snow", name: "Frostpeak Monastery", short: "Frostpeak", time: "night",
    sky: ["#060e24", "#1a2e5a", "#4a6a9a"], orb: "moon", orbX: 0.22, orbY: 0.2, stars: true, aurora: "#3affb0",
    dark: 0.4, ambient: "#9ab8e8", fog: "#7a98c8", light: "#ffd890",
    layers: [
      { kind: "mountains", color: "#3a5288", f: 0.06, y: 0.58, h: 0.5, fog: 0.5, snow: "#e8f0ff" },
      { kind: "pagodas", color: "#24345e", f: 0.2, y: 0.72, h: 0.45, fog: 0.5, detail: "#ffd890", snow: "#d8e4ff" },
      { kind: "pines", color: "#1a2848", f: 0.42, y: 0.92, h: 0.65, fog: 0.35, snow: "#c8d8f8" },
      { kind: "pines", color: "#0e182e", f: 0.68, y: 1, h: 0.8, fog: 0.2, snow: "#b8c8e8" },
    ],
    fore: "icicles", weather: ["snow"],
    ground: "snow", top: "#e8f0ff", body: "#3a4a6a", body2: "#2a3654", edge: "#141a2a",
    plat: "ice", spike: "ice", liquid: "water", liquidC: "#5a8ac8",
    props: ["lantern", "pine", "statue", "shrine", "bell", "rock", "grave"],
    foes: ["grunt", "archer", "hound", "brute", "crow", "shield", "ninja"], boss: "frost",
    music: { styles: ["M18", "M13", "M10"], bpm: 100, root: 48, mood: "night" }, amb: ["snowWind", "templeBell", "wind"],
  },
  {
    id: "neon", name: "Neon Edo Rooftops", short: "Neon Edo", time: "rain",
    sky: ["#0a0618", "#3a0e5a", "#ff3aa8"], orb: "moon", orbX: 0.8, orbY: 0.18, stars: false,
    dark: 0.48, ambient: "#b08ae8", fog: "#8a3ab8", light: "#ff5ac8",
    layers: [
      { kind: "skyline", color: "#2a1248", f: 0.08, y: 0.7, h: 0.7, fog: 0.5, detail: "#3af0ff", alt: "#ff4ad8" },
      { kind: "skyline", color: "#1c0c34", f: 0.24, y: 0.82, h: 0.75, fog: 0.4, detail: "#ffd23f", alt: "#3af0ff" },
      { kind: "roofs", color: "#140826", f: 0.46, y: 0.92, h: 0.6, fog: 0.3, detail: "#ff4ad8" },
      { kind: "roofs", color: "#0c0418", f: 0.7, y: 1, h: 0.6, fog: 0.15, detail: "#3af0ff" },
    ],
    fore: "chains", weather: ["rain"],
    ground: "tiles", top: "#5a3a8a", body: "#221634", body2: "#1a1028", edge: "#0c0814",
    plat: "metal", spike: "iron", liquid: "void", liquidC: "#3af0ff",
    props: ["sign", "lantern", "banner", "barrel", "fence", "chain", "bell"],
    foes: ["gunner", "kunoichi", "ninja", "shield", "wisp", "grunt", "crow"], boss: "mech",
    music: { styles: ["M10", "M02", "M11"], bpm: 128, root: 46, mood: "night" }, amb: ["rain", "cityHum", "thunder"],
  },
  {
    id: "maple", name: "Autumn Torii Path", short: "Torii Path", time: "golden",
    sky: ["#3a1a2a", "#c8604a", "#ffd08a"], orb: "sun", orbX: 0.18, orbY: 0.5, stars: false,
    dark: 0.1, ambient: "#ffc890", fog: "#e8905a", light: "#ffe0a0",
    layers: [
      { kind: "hills", color: "#a8604e", f: 0.06, y: 0.66, h: 0.35, fog: 0.55 },
      { kind: "torii", color: "#7a2a22", f: 0.2, y: 0.8, h: 0.5, fog: 0.5, detail: "#ffcf6a" },
      { kind: "blossom", color: "#4a1e18", f: 0.42, y: 0.94, h: 0.7, fog: 0.4, alt: "#e86a2a" },
      { kind: "blossom", color: "#2a120e", f: 0.68, y: 1, h: 0.85, fog: 0.2, alt: "#c8401e" },
    ],
    fore: "branches", weather: ["leaves"],
    ground: "grass", top: "#c89a3a", body: "#3e2a22", body2: "#2e1e18", edge: "#1a100c",
    plat: "stone", spike: "iron", liquid: "water", liquidC: "#5a7ab8",
    props: ["torii", "lantern", "maple", "statue", "shrine", "bell", "fence"],
    foes: ["grunt", "monk", "wisp", "crow", "archer", "kunoichi", "brute"], boss: "kitsune",
    music: { styles: ["M01", "M08", "M13"], bpm: 108, root: 53, mood: "sunset" }, amb: ["wind", "birds", "templeBell"],
  },
  {
    id: "mines", name: "Crystal Ember Mines", short: "Ember Mines", time: "cave",
    sky: ["#0e0a16", "#2a1a34", "#5a2a2a"], orb: "none", orbX: 0, orbY: 0, stars: false,
    dark: 0.36, ambient: "#b8a0d0", fog: "#4a2a40", light: "#ff8a3a",
    layers: [
      { kind: "stalactites", color: "#3a2a48", f: 0.1, y: 1, h: 1, fog: 0.4, detail: "#5af0e0" },
      { kind: "crystals", color: "#2c2038", f: 0.28, y: 0.9, h: 0.5, fog: 0.4, detail: "#3ae8d8", alt: "#c84aff" },
      { kind: "scaffold", color: "#160e14", f: 0.5, y: 1, h: 0.7, fog: 0.3, detail: "#ffa04a" },
      { kind: "stalactites", color: "#0c080e", f: 0.72, y: 1, h: 1, fog: 0.15, detail: "#ff7a3a" },
    ],
    fore: "rocks", weather: ["sparks"],
    ground: "rock", top: "#5a4a5e", body: "#241c28", body2: "#1a141e", edge: "#0a080c",
    plat: "wood", spike: "crystal", liquid: "lava", liquidC: "#ff6a1a",
    props: ["crystal", "cart", "lantern", "barrel", "rock", "sign", "chain"],
    foes: ["spider", "brute", "grunt", "gunner", "wisp", "monk", "hound"], boss: "queen",
    music: { styles: ["M04", "M19", "M12"], bpm: 132, root: 44, mood: "kranky" }, amb: ["drip", "fire", "cave"],
  },
  {
    id: "storm", name: "Stormbreak Harbor", short: "Storm Harbor", time: "storm",
    sky: ["#0a1418", "#28404a", "#6a8a88"], orb: "none", orbX: 0, orbY: 0, stars: false, lightning: true,
    dark: 0.35, ambient: "#9ab8c0", fog: "#5a7a7e", light: "#ffd27a",
    layers: [
      { kind: "clouds", color: "#3a5058", f: 0.05, y: 0.4, h: 0.4, fog: 0.4 },
      { kind: "sea", color: "#1e3a44", f: 0.16, y: 0.78, h: 0.5, fog: 0.5, detail: "#ffcf6a", alt: "#8ab8c0" },
      { kind: "village", color: "#14262c", f: 0.38, y: 0.9, h: 0.55, fog: 0.35, detail: "#ffcf6a" },
      { kind: "scaffold", color: "#0c181c", f: 0.66, y: 1, h: 0.6, fog: 0.2, detail: "#ffb04a" },
    ],
    fore: "chains", weather: ["rain"],
    ground: "wood", top: "#7a5a3a", body: "#2e2420", body2: "#221a18", edge: "#120e0c",
    plat: "rope", spike: "iron", liquid: "water", liquidC: "#1e4a5a",
    props: ["barrel", "lantern", "banner", "chain", "sign", "fence", "bell"],
    foes: ["grunt", "gunner", "archer", "crow", "shield", "brute", "kunoichi"], boss: "storm",
    music: { styles: ["M11", "M13", "M04"], bpm: 126, root: 47, mood: "kranky" }, amb: ["rain", "waves", "thunder"],
  },
  {
    id: "spirit", name: "Spirit Lantern Realm", short: "Spirit Realm", time: "spirit",
    sky: ["#0e0624", "#3a1a6a", "#3ac8b8"], orb: "eclipse", orbX: 0.5, orbY: 0.22, stars: true, aurora: "#c84aff",
    dark: 0.4, ambient: "#a89ae8", fog: "#5a4a9a", light: "#5af0ff",
    layers: [
      { kind: "islands", color: "#3a2a6a", f: 0.08, y: 0.55, h: 0.5, fog: 0.5, detail: "#5af0ff" },
      { kind: "torii", color: "#4a1a4a", f: 0.22, y: 0.78, h: 0.55, fog: 0.5, detail: "#ff8ae8" },
      { kind: "islands", color: "#1e1440", f: 0.44, y: 0.7, h: 0.6, fog: 0.35, detail: "#ffd27a" },
      { kind: "crystals", color: "#120a28", f: 0.7, y: 1, h: 0.5, fog: 0.2, detail: "#5af0ff", alt: "#ff8ae8" },
    ],
    fore: "grass", weather: ["spirits"],
    ground: "crystal", top: "#7a5ac8", body: "#24183e", body2: "#1a1230", edge: "#0c0818",
    plat: "crystal", spike: "crystal", liquid: "void", liquidC: "#5af0ff",
    props: ["lantern", "torii", "crystal", "statue", "grave", "bell", "shrine"],
    foes: ["wisp", "crow", "spider", "hound", "kunoichi", "ninja", "monk"], boss: "crowking",
    music: { styles: ["M18", "M10", "M08"], bpm: 98, root: 49, mood: "night" }, amb: ["chimes", "spirit", "wind"],
  },
  {
    id: "castle", name: "Shogun's Jade Castle", short: "Jade Castle", time: "night",
    sky: ["#0a0c1a", "#1a2a3a", "#3a5a4a"], orb: "moon", orbX: 0.62, orbY: 0.2, stars: true,
    dark: 0.42, ambient: "#a8c0b0", fog: "#3a5a4a", light: "#ffd04a",
    layers: [
      { kind: "mountains", color: "#24384a", f: 0.05, y: 0.62, h: 0.4, fog: 0.5 },
      { kind: "castle", color: "#1a2a30", f: 0.18, y: 0.78, h: 0.65, fog: 0.45, detail: "#ffd04a" },
      { kind: "pines", color: "#12202a", f: 0.4, y: 0.94, h: 0.6, fog: 0.35 },
      { kind: "roofs", color: "#0a1218", f: 0.68, y: 1, h: 0.55, fog: 0.2, detail: "#ffcf4a" },
    ],
    fore: "branches", weather: ["leaves", "fireflies"],
    ground: "stone", top: "#6a7a6a", body: "#2a3030", body2: "#1e2424", edge: "#0e1212",
    plat: "tile", spike: "iron", liquid: "water", liquidC: "#2a5a5a",
    props: ["lantern", "banner", "statue", "pine", "bell", "fence", "torii"],
    foes: ["shield", "grunt", "archer", "gunner", "ninja", "brute", "kunoichi"], boss: "shogun",
    music: { styles: ["M13", "M12", "M04"], bpm: 118, root: 43, mood: "kranky" }, amb: ["wind", "templeBell", "crickets"],
  },
  {
    id: "sky", name: "Thunderclap Sky Fortress", short: "Sky Fortress", time: "storm",
    sky: ["#100a2a", "#4a2a6a", "#e8a05a"], orb: "sun", orbX: 0.5, orbY: 0.7, stars: false, lightning: true,
    dark: 0.22, ambient: "#d0b8e8", fog: "#b88ab8", light: "#ffe07a",
    layers: [
      { kind: "clouds", color: "#8a6aa8", f: 0.05, y: 0.75, h: 0.4, fog: 0.4 },
      { kind: "fortress", color: "#4a3a6a", f: 0.16, y: 0.62, h: 0.6, fog: 0.45, detail: "#ffd27a" },
      { kind: "clouds", color: "#5a4a7a", f: 0.36, y: 0.92, h: 0.5, fog: 0.3 },
      { kind: "islands", color: "#2a1e40", f: 0.62, y: 0.8, h: 0.6, fog: 0.2, detail: "#ffd27a" },
    ],
    fore: "chains", weather: ["mist", "sparks"],
    ground: "metal", top: "#8a7ab0", body: "#2e2840", body2: "#221e30", edge: "#100c18",
    plat: "metal", spike: "iron", liquid: "void", liquidC: "#ffd27a",
    props: ["banner", "chain", "lantern", "bell", "statue", "barrel", "sign"],
    foes: ["crow", "gunner", "ninja", "shield", "brute", "wisp", "kunoichi"], boss: "eclipse",
    music: { styles: ["M13", "M10", "M02"], bpm: 130, root: 51, mood: "kranky" }, amb: ["wind", "thunder", "chimes"],
  },
];
export const worldOf = (id: string) => WORLDS.find((w) => w.id === id) ?? WORLDS[0];
