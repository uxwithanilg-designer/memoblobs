// Sugarfall — the twelve candy lands. Each one has its own sky, its own pixel backdrop (painted by bg.ts from the
// layer list below), its weather, its board frame, its band (three music styles from the site's band engine, a tempo
// and a key), its ambient sounds, the friend who cheers you on there and the boss who rules it.
export type Weather = "petals" | "snow" | "bubbles" | "fireflies" | "embers" | "sparkles" | "rain" | "leaves" | "stars" | "motes" | "ash" | "pollen";
export type LayerKind =
  | "hills" | "gumdrops" | "lollipops" | "mesas" | "canes" | "peaks" | "pines" | "swamp" | "mushrooms" | "skyline" | "neon"
  | "coral" | "kelp" | "castle" | "spires" | "cloudsea" | "isles" | "volcano" | "lavafalls" | "crystals" | "cavern" | "pagodas"
  | "blossoms" | "planets" | "donutring" | "waterfall" | "windmill" | "cottages" | "balloons";
export interface Layer { kind: LayerKind; f: number; h: number; color: string; alt?: string; light?: string; glow?: string }
export type BossId = "baron" | "rattle" | "yeti" | "glop" | "fizz" | "gumbo" | "licorice" | "thunder" | "magmaw" | "geodon" | "oni" | "void";
export type FriendId = "mint" | "dune" | "flake" | "cocoa" | "volt" | "coral" | "nyx" | "mallo" | "ember" | "quartz" | "sakura" | "nova";
export interface World {
  id: string; name: string; short: string; blurb: string;
  /** sky gradient top → horizon, plus a sun / moon colour */
  sky: [string, string, string]; orb: string; orbKind: "sun" | "moon" | "planet" | "none";
  layers: Layer[]; weather: Weather; fog: string;
  /** board frame: wood / biscuit body, trim, and the two checker cell tones */
  frame: [string, string]; cells: [string, string];
  music: { styles: [string, string, string]; bpm: number; root: number; mood: string };
  amb: string[];
  boss: BossId; friend: FriendId;
}

export const WORLDS: World[] = [
  {
    id: "meadow", name: "Gumdrop Meadows", short: "the Meadows", blurb: "Rolling mint hills, lollipop orchards and gumdrop cottages under a cotton-candy sky.",
    sky: ["#5ec8ff", "#a9e6ff", "#ffe6f4"], orb: "#fff4b0", orbKind: "sun", weather: "petals", fog: "#ffe6f4",
    layers: [
      { kind: "hills", f: 0.1, h: 0.42, color: "#9be7c4", alt: "#c3f5dc", light: "#e8fff3" },
      { kind: "windmill", f: 0.18, h: 0.4, color: "#ffb3d1", alt: "#ffffff", light: "#ffe0ee" },
      { kind: "lollipops", f: 0.3, h: 0.46, color: "#57c98a", alt: "#ff6fa8", light: "#fff" },
      { kind: "gumdrops", f: 0.5, h: 0.3, color: "#3fb06f", alt: "#ff8fc0", light: "#d8ffe9" },
    ],
    frame: ["#ffb3d1", "#ffffff"], cells: ["#fff3fa", "#ffe1ef"],
    music: { styles: ["M01", "M18", "M16"], bpm: 112, root: 60, mood: "meadow" }, amb: ["birds", "breeze", "chimes"],
    boss: "baron", friend: "mint",
  },
  {
    id: "canyon", name: "Caramel Canyon", short: "Caramel Canyon", blurb: "Butterscotch mesas, candy-cane cacti and caramel falls glowing in a desert sunset.",
    sky: ["#ff7a59", "#ffb36b", "#ffe1a0"], orb: "#fff0b8", orbKind: "sun", weather: "motes", fog: "#ffd79a",
    layers: [
      { kind: "mesas", f: 0.08, h: 0.5, color: "#e08a4f", alt: "#f3aa66", light: "#ffd59a" },
      { kind: "waterfall", f: 0.18, h: 0.56, color: "#c86a34", alt: "#ffc06a", light: "#fff0c0" },
      { kind: "canes", f: 0.32, h: 0.36, color: "#b5552b", alt: "#ff4d6d", light: "#fff" },
      { kind: "mesas", f: 0.52, h: 0.24, color: "#8f3f22", alt: "#b5552b", light: "#e0884f" },
    ],
    frame: ["#c8803e", "#ffe3a8"], cells: ["#fff4dc", "#ffe4b5"],
    music: { styles: ["M16", "M14", "M07"], bpm: 104, root: 57, mood: "sunset" }, amb: ["wind", "rattle", "hawk"],
    boss: "rattle", friend: "dune",
  },
  {
    id: "peaks", name: "Peppermint Peaks", short: "Peppermint Peaks", blurb: "Snowy summits striped like candy canes, peppermint pines and an aurora overhead.",
    sky: ["#20306e", "#3d63b8", "#a7d8ff"], orb: "#e9f6ff", orbKind: "moon", weather: "snow", fog: "#d7f0ff",
    layers: [
      { kind: "peaks", f: 0.08, h: 0.62, color: "#8fb7e8", alt: "#ffffff", light: "#ffffff" },
      { kind: "peaks", f: 0.18, h: 0.46, color: "#5d86c7", alt: "#ff5d73", light: "#e8f4ff" },
      { kind: "pines", f: 0.32, h: 0.4, color: "#2f8f6b", alt: "#ffffff", light: "#bff5dd" },
      { kind: "canes", f: 0.52, h: 0.26, color: "#ffffff", alt: "#ff3e5e", light: "#fff" },
    ],
    frame: ["#e8455d", "#ffffff"], cells: ["#f2fbff", "#dcefff"],
    music: { styles: ["M18", "M13", "M10"], bpm: 100, root: 62, mood: "night" }, amb: ["snowWind", "bells", "chimes"],
    boss: "yeti", friend: "flake",
  },
  {
    id: "bayou", name: "Cocoa Bayou", short: "Cocoa Bayou", blurb: "A warm dusk swamp of cocoa rivers, toadstool huts, hanging moss and fireflies.",
    sky: ["#2b1640", "#7a3b5e", "#ff9a6b"], orb: "#ffd6a0", orbKind: "sun", weather: "fireflies", fog: "#c06a5e",
    layers: [
      { kind: "swamp", f: 0.08, h: 0.4, color: "#4a2a3e", alt: "#6b3d4f", light: "#ff9a6b" },
      { kind: "mushrooms", f: 0.2, h: 0.42, color: "#5a3326", alt: "#ff7a59", light: "#ffd0a0", glow: "#ffe08a" },
      { kind: "swamp", f: 0.34, h: 0.3, color: "#3a1e1a", alt: "#5e3326", light: "#c06a5e" },
      { kind: "mushrooms", f: 0.55, h: 0.22, color: "#2a1410", alt: "#d9534f", light: "#ff9a6b", glow: "#ffe08a" },
    ],
    frame: ["#6b3d2a", "#d9a06b"], cells: ["#fbe9dc", "#f1d3bd"],
    music: { styles: ["M03", "M14", "M16"], bpm: 92, root: 55, mood: "sunset" }, amb: ["frogs", "crickets", "bubbleGlug"],
    boss: "glop", friend: "cocoa",
  },
  {
    id: "neon", name: "Soda Pop City", short: "Soda Pop City", blurb: "A rainy neon skyline of fizzing towers, soda fountains and glowing signs.",
    sky: ["#0d0a2e", "#2a1660", "#ff4fa3"], orb: "#ffd1f0", orbKind: "moon", weather: "rain", fog: "#5a2a88",
    layers: [
      { kind: "skyline", f: 0.08, h: 0.6, color: "#24164f", alt: "#3a2470", light: "#ff7ad0", glow: "#7af6ff" },
      { kind: "neon", f: 0.2, h: 0.5, color: "#1a0f3a", alt: "#2c1a5c", light: "#ff5fb0", glow: "#ffe45f" },
      { kind: "skyline", f: 0.36, h: 0.36, color: "#120a28", alt: "#1f1244", light: "#7af6ff", glow: "#ff5fb0" },
      { kind: "balloons", f: 0.55, h: 0.2, color: "#0b0620", alt: "#ff5fb0", light: "#7af6ff" },
    ],
    frame: ["#3a1f7a", "#7af6ff"], cells: ["#efe9ff", "#dcd2ff"],
    music: { styles: ["M10", "M05", "M02"], bpm: 124, root: 58, mood: "night" }, amb: ["cityHum", "rain", "fizz"],
    boss: "fizz", friend: "volt",
  },
  {
    id: "reef", name: "Jelly Reef", short: "Jelly Reef", blurb: "Deep under the sea: gummy coral, swaying kelp, jellyfish lanterns and sunbeams.",
    sky: ["#04315a", "#0a6aa0", "#3fd0d8"], orb: "#c8fff8", orbKind: "none", weather: "bubbles", fog: "#1aa3b8",
    layers: [
      { kind: "coral", f: 0.08, h: 0.36, color: "#0f4f7a", alt: "#1a6f9a", light: "#5fe0e0" },
      { kind: "kelp", f: 0.2, h: 0.6, color: "#0f7a64", alt: "#1fae86", light: "#8ff5d0" },
      { kind: "coral", f: 0.34, h: 0.34, color: "#ff6f91", alt: "#ffa94d", light: "#ffe0ea", glow: "#fff1a8" },
      { kind: "kelp", f: 0.55, h: 0.32, color: "#064a3f", alt: "#0f7a64", light: "#3fd0a8" },
    ],
    frame: ["#ff7aa8", "#bff8ff"], cells: ["#eafcff", "#d0f3fb"],
    music: { styles: ["M03", "M18", "M09"], bpm: 96, root: 57, mood: "meadow" }, amb: ["bubbleGlug", "whale", "waves"],
    boss: "gumbo", friend: "coral",
  },
  {
    id: "keep", name: "Licorice Keep", short: "Licorice Keep", blurb: "A gothic castle of black licorice under a huge violet moon, with bats on the wing.",
    sky: ["#0e0718", "#2a1240", "#6b3a8f"], orb: "#ffe9c8", orbKind: "moon", weather: "leaves", fog: "#3d1f5a",
    layers: [
      { kind: "spires", f: 0.08, h: 0.6, color: "#24113a", alt: "#3a1d55", light: "#9c6ad0", glow: "#ffcf6b" },
      { kind: "castle", f: 0.2, h: 0.56, color: "#180a28", alt: "#2a1440", light: "#7c4fb0", glow: "#ffcf6b" },
      { kind: "pines", f: 0.34, h: 0.36, color: "#120720", alt: "#1e0d33", light: "#5a3a80" },
      { kind: "spires", f: 0.55, h: 0.22, color: "#08030f", alt: "#140a22", light: "#4a2a70" },
    ],
    frame: ["#2a1440", "#ff5d8f"], cells: ["#f4eaff", "#e2d2f7"],
    music: { styles: ["M13", "M04", "M12"], bpm: 110, root: 53, mood: "kranky" }, amb: ["owl", "bats", "bell"],
    boss: "licorice", friend: "nyx",
  },
  {
    id: "clouds", name: "Marshmallow Heights", short: "Marshmallow Heights", blurb: "Sunrise above a sea of marshmallow clouds, floating islands and hot-air balloons.",
    sky: ["#ff8fb3", "#ffc4a3", "#fff3cc"], orb: "#fffbe0", orbKind: "sun", weather: "sparkles", fog: "#fff0f4",
    layers: [
      { kind: "cloudsea", f: 0.06, h: 0.3, color: "#ffe6f0", alt: "#ffffff", light: "#ffffff" },
      { kind: "isles", f: 0.18, h: 0.56, color: "#7fd18a", alt: "#ffb38a", light: "#e8ffd8" },
      { kind: "balloons", f: 0.3, h: 0.5, color: "#ff6f91", alt: "#ffd36f", light: "#ffffff" },
      { kind: "cloudsea", f: 0.52, h: 0.22, color: "#ffffff", alt: "#ffe6f0", light: "#ffffff" },
    ],
    frame: ["#ff9fbf", "#fff6d6"], cells: ["#fff8fb", "#ffeaf2"],
    music: { styles: ["M01", "M06", "M20"], bpm: 118, root: 62, mood: "meadow" }, amb: ["breeze", "birds", "chimes"],
    boss: "thunder", friend: "mallo",
  },
  {
    id: "volcano", name: "Toffee Volcano", short: "Toffee Volcano", blurb: "Molten toffee rivers, obsidian brittle cliffs and a volcano throwing sparks.",
    sky: ["#3a0c1a", "#b8341c", "#ffb35a"], orb: "#ffd38a", orbKind: "sun", weather: "embers", fog: "#d8582a",
    layers: [
      { kind: "volcano", f: 0.06, h: 0.7, color: "#6a2418", alt: "#8a3020", light: "#ffb36b", glow: "#ffd36b" },
      { kind: "lavafalls", f: 0.2, h: 0.52, color: "#4a1612", alt: "#6a2018", light: "#ff8a3a", glow: "#ffe08a" },
      { kind: "mesas", f: 0.34, h: 0.36, color: "#3a100c", alt: "#5a1a12", light: "#ff7a3a" },
      { kind: "crystals", f: 0.55, h: 0.24, color: "#260806", alt: "#ff6a2a", light: "#ffd36b", glow: "#ffb347" },
    ],
    frame: ["#3a120c", "#ffb347"], cells: ["#fff0e6", "#ffdccb"],
    music: { styles: ["M19", "M12", "M13"], bpm: 128, root: 50, mood: "kranky" }, amb: ["lava", "rumble", "fire"],
    boss: "magmaw", friend: "ember",
  },
  {
    id: "caverns", name: "Rock Candy Caverns", short: "Rock Candy Caverns", blurb: "Glowing crystal caves of rock candy, mine-cart rails and underground lakes.",
    sky: ["#08061a", "#1a1440", "#2f2a6e"], orb: "#a8f0ff", orbKind: "none", weather: "motes", fog: "#2a2a70",
    layers: [
      { kind: "cavern", f: 0.06, h: 0.7, color: "#1a1638", alt: "#262050", light: "#6a5ad0" },
      { kind: "crystals", f: 0.18, h: 0.5, color: "#2a2268", alt: "#7af0ff", light: "#d8fbff", glow: "#7af0ff" },
      { kind: "crystals", f: 0.32, h: 0.4, color: "#3a1d6b", alt: "#ff7af0", light: "#ffe0fb", glow: "#ff7af0" },
      { kind: "cavern", f: 0.55, h: 0.24, color: "#0a0818", alt: "#14102c", light: "#3a3080" },
    ],
    frame: ["#3a2f8a", "#a8f0ff"], cells: ["#eef0ff", "#dcdfff"],
    music: { styles: ["M09", "M18", "M11"], bpm: 120, root: 55, mood: "night" }, amb: ["drip", "cave", "crystal"],
    boss: "geodon", friend: "quartz",
  },
  {
    id: "garden", name: "Mochi Blossom Garden", short: "the Blossom Garden", blurb: "Cherry blossoms, mochi pagodas, paper lanterns and a calm river at golden hour.",
    sky: ["#ff9ab8", "#ffc8b8", "#fff0d8"], orb: "#fff4d8", orbKind: "sun", weather: "petals", fog: "#ffe0e8",
    layers: [
      { kind: "peaks", f: 0.06, h: 0.5, color: "#e8a8c8", alt: "#ffffff", light: "#ffe8f2" },
      { kind: "pagodas", f: 0.18, h: 0.56, color: "#b8506a", alt: "#ffd0a8", light: "#ffe8e0", glow: "#ffd36b" },
      { kind: "blossoms", f: 0.32, h: 0.46, color: "#7a3a4a", alt: "#ffb3c8", light: "#fff0f5" },
      { kind: "blossoms", f: 0.55, h: 0.26, color: "#4a2030", alt: "#ff8fb0", light: "#ffe0ea" },
    ],
    frame: ["#c8506a", "#ffe8c8"], cells: ["#fff6f8", "#ffe6ee"],
    music: { styles: ["M08", "M03", "M07"], bpm: 98, root: 57, mood: "sunset" }, amb: ["birds", "chimes", "stream"],
    boss: "oni", friend: "sakura",
  },
  {
    id: "cosmos", name: "Starlight Bakery", short: "the Starlight Bakery", blurb: "Out among donut planets and sprinkle nebulas, where the sweetest stars are baked.",
    sky: ["#04020f", "#1a0c3a", "#5a2a8a"], orb: "#ffd0f0", orbKind: "planet", weather: "stars", fog: "#3a1a6a",
    layers: [
      { kind: "planets", f: 0.04, h: 0.8, color: "#ff8fd0", alt: "#7ad0ff", light: "#ffffff" },
      { kind: "donutring", f: 0.14, h: 0.6, color: "#c87a4a", alt: "#ff7ad0", light: "#ffe0f0" },
      { kind: "isles", f: 0.3, h: 0.38, color: "#3a2a6a", alt: "#5a3a9a", light: "#a88aff" },
      { kind: "crystals", f: 0.52, h: 0.22, color: "#140a30", alt: "#ffd36f", light: "#fff4c8", glow: "#ffd36f" },
    ],
    frame: ["#2a1660", "#ffd36f"], cells: ["#f4eeff", "#e4d8ff"],
    music: { styles: ["M10", "M02", "M13"], bpm: 126, root: 60, mood: "night" }, amb: ["cosmic", "chimes", "crystal"],
    boss: "void", friend: "nova",
  },
];

export const BOSSES: Record<BossId, { name: string; title: string; attack: ("frost" | "lock" | "choco" | "crate")[]; color: string }> = {
  baron: { name: "Baron Sourbite", title: "the Lemon Tyrant", attack: ["frost", "lock"], color: "#ffe24a" },
  rattle: { name: "Rattlesnap", title: "the Caramel Viper", attack: ["crate", "lock"], color: "#e0883a" },
  yeti: { name: "Frostfang", title: "Yeti of the Peaks", attack: ["frost", "frost"], color: "#e8f6ff" },
  glop: { name: "Grumbleglop", title: "the Cocoa Bog", attack: ["choco", "choco"], color: "#7a4a2a" },
  fizz: { name: "DJ Fizzbang", title: "the Soda Riot", attack: ["lock", "crate"], color: "#4ad8ff" },
  gumbo: { name: "Gumbo", title: "the Gumball Kraken", attack: ["lock", "frost"], color: "#ff5fa0" },
  licorice: { name: "Lady Licorice", title: "Witch of the Keep", attack: ["lock", "choco"], color: "#3a1d55" },
  thunder: { name: "Thundermallow", title: "the Storm Puff", attack: ["frost", "crate"], color: "#b8c8e8" },
  magmaw: { name: "Magmaw", title: "the Toffee Drake", attack: ["crate", "choco"], color: "#ff6a2a" },
  geodon: { name: "Geodon", title: "the Crystal Golem", attack: ["frost", "crate"], color: "#8a7ad0" },
  oni: { name: "Wasabi Oni", title: "Guardian Gone Sour", attack: ["lock", "frost"], color: "#5ac85a" },
  void: { name: "Sourvoid", title: "Emperor of the Sour Dark", attack: ["choco", "lock", "frost", "crate"], color: "#7a3aff" },
};

export const FRIENDS: Record<FriendId, { name: string; color: string; blurb: string }> = {
  mint: { name: "Minty", color: "#5ee0a8", blurb: "a mint drop with a leaf hat" },
  dune: { name: "Butterscotch", color: "#ffb347", blurb: "a desert toffee with a sun hat" },
  flake: { name: "Flurry", color: "#bfe8ff", blurb: "a snowflake sugar cube" },
  cocoa: { name: "Cocoa", color: "#a0603a", blurb: "a cocoa bean with a lantern" },
  volt: { name: "Fizz", color: "#4ad8ff", blurb: "a soda bubble with headphones" },
  coral: { name: "Gummi", color: "#ff7aa8", blurb: "a gummy jellyfish" },
  nyx: { name: "Nyx", color: "#8a5ad0", blurb: "a grape drop with bat wings" },
  mallo: { name: "Mallo", color: "#fff0f5", blurb: "a marshmallow puff" },
  ember: { name: "Ember", color: "#ff6a3a", blurb: "a cinnamon fireball" },
  quartz: { name: "Quartz", color: "#a8f0ff", blurb: "a rock-candy sprite" },
  sakura: { name: "Sakura", color: "#ffb3c8", blurb: "a sakura mochi" },
  nova: { name: "Nova", color: "#ffd36f", blurb: "a star-sprinkle cookie" },
};
