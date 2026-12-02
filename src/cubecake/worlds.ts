// Cubecake Merge — the twelve voxel candy shops. Each has its own walls, floor, counter and trim colours, a view through
// the window (a seaside, a snowy street, a neon market, clouds, a reef of taffy ships, space), its props, its light,
// its band (three music styles from the site's band engine, a tempo and a key), its ambient sounds and its sour boss.
export type View = "street" | "beach" | "factory" | "market" | "neon" | "snow" | "clouds" | "lab" | "sea" | "desert" | "garden" | "space";
export interface Shop {
  id: string; name: string; short: string; blurb: string;
  wall: string; wall2: string; floor: string; floor2: string; counter: string; counterTop: string; trim: string; awning: [string, string];
  sky: [string, string]; view: View; light: string; ambient: string; fog: string; night: boolean;
  music: { styles: [string, string, string]; bpm: number; root: number; mood: string };
  amb: string[];
  boss: { name: string; title: string; body: string; accent: string };
}

export const SHOPS: Shop[] = [
  {
    id: "pink", name: "Pinkberry Pâtisserie", short: "the Pâtisserie", blurb: "A pastel corner bakery with striped awnings and jars of everything.",
    wall: "#ffd6e6", wall2: "#ffb8d2", floor: "#f4e6ff", floor2: "#e6d2f8", counter: "#ff8fb8", counterTop: "#fff4f8", trim: "#ffffff", awning: ["#ff5d8f", "#ffffff"],
    sky: ["#8fd8ff", "#ffe8f4"], view: "street", light: "#fff4e8", ambient: "#ffe0ee", fog: "#ffe8f2", night: false,
    music: { styles: ["M01", "M18", "M20"], bpm: 114, root: 60, mood: "meadow" }, amb: ["chatter", "doorbell", "birds"],
    boss: { name: "Grumpkin", title: "the Sour Gremlin", body: "#c8e83a", accent: "#7aa81a" },
  },
  {
    id: "mint", name: "Mint Breeze Parlor", short: "the Ice Cream Parlor", blurb: "Sea-glass tiles, waffle cones and the beach right outside.",
    wall: "#c8f4e8", wall2: "#a4e8d4", floor: "#fff4dc", floor2: "#f4e4c0", counter: "#5ec8b0", counterTop: "#f4fffb", trim: "#ffffff", awning: ["#3fb8a0", "#ffffff"],
    sky: ["#4ac8ff", "#d8f8ff"], view: "beach", light: "#fffbe8", ambient: "#d8fff4", fog: "#dcfff8", night: false,
    music: { styles: ["M16", "M01", "M03"], bpm: 108, root: 62, mood: "meadow" }, amb: ["waves", "gulls", "chatter"],
    boss: { name: "Captain Tartfin", title: "the Lime Pirate", body: "#9ae83a", accent: "#4a8a1a" },
  },
  {
    id: "choco", name: "Cocoa Works", short: "the Cocoa Works", blurb: "Copper pipes, a chocolate river and conveyor belts of truffles.",
    wall: "#8a5a3e", wall2: "#6e432c", floor: "#5a3826", floor2: "#4a2c1e", counter: "#c88a5a", counterTop: "#f4e0c8", trim: "#ffd36f", awning: ["#a0522d", "#ffd36f"],
    sky: ["#ffb36b", "#ffe0b0"], view: "factory", light: "#ffe0b0", ambient: "#a07050", fog: "#6e4a34", night: false,
    music: { styles: ["M14", "M03", "M10"], bpm: 98, root: 55, mood: "sunset" }, amb: ["steam", "machines", "bubble"],
    boss: { name: "Bitterbean", title: "the Burnt Gremlin", body: "#7a5a3a", accent: "#ff7a3a" },
  },
  {
    id: "lane", name: "Lollipop Lane Market", short: "Lollipop Lane", blurb: "An open-air stall under bunting, lollipop trees all down the lane.",
    wall: "#fff0c8", wall2: "#ffe0a0", floor: "#c8e8a0", floor2: "#b0d888", counter: "#ffb347", counterTop: "#fff8e8", trim: "#ff5d73", awning: ["#ffd21f", "#ff5d73"],
    sky: ["#5ec8ff", "#fff4c8"], view: "market", light: "#fff8e0", ambient: "#fff0d0", fog: "#fff4dc", night: false,
    music: { styles: ["M07", "M06", "M01"], bpm: 118, root: 57, mood: "meadow" }, amb: ["birds", "chatter", "doorbell"],
    boss: { name: "Pucker", title: "the Lemon Bandit", body: "#ffe24a", accent: "#c8a81a" },
  },
  {
    id: "neon", name: "Neon Night Market", short: "the Night Market", blurb: "Paper lanterns, glowing signs and rain on the stall roof.",
    wall: "#2a1a4a", wall2: "#1e1238", floor: "#1a1030", floor2: "#140c26", counter: "#7a3aff", counterTop: "#e8dcff", trim: "#ff5fb0", awning: ["#ff5fb0", "#3a1a6a"],
    sky: ["#0d0a2e", "#5a2a88"], view: "neon", light: "#ffd0f0", ambient: "#5a3a8a", fog: "#2a1a4a", night: true,
    music: { styles: ["M10", "M05", "M04"], bpm: 124, root: 58, mood: "night" }, amb: ["rain", "city", "chatter"],
    boss: { name: "Glitchgum", title: "the Neon Sourling", body: "#4ad8ff", accent: "#ff5fb0" },
  },
  {
    id: "ginger", name: "Gingerbread Lodge", short: "the Gingerbread Lodge", blurb: "Snow on the sills, a crackling fire and icing on every beam.",
    wall: "#c87a4a", wall2: "#a8603a", floor: "#8a5a3a", floor2: "#7a4a2e", counter: "#e8455d", counterTop: "#ffffff", trim: "#ffffff", awning: ["#e8455d", "#ffffff"],
    sky: ["#3d63b8", "#d7f0ff"], view: "snow", light: "#ffe8c8", ambient: "#c8d8ff", fog: "#e8f4ff", night: false,
    music: { styles: ["M18", "M13", "M14"], bpm: 100, root: 62, mood: "night" }, amb: ["fire", "bells", "wind"],
    boss: { name: "Frostgrump", title: "the Icy Sourling", body: "#bfe8ff", accent: "#4a8ad0" },
  },
  {
    id: "cloud", name: "Cotton Cloud Café", short: "the Cloud Café", blurb: "A café on a cloud: pastel balloons drift past the windows.",
    wall: "#f4f0ff", wall2: "#e4dcff", floor: "#ffffff", floor2: "#f0ecff", counter: "#a8c8ff", counterTop: "#ffffff", trim: "#ffd36f", awning: ["#a8c8ff", "#ffffff"],
    sky: ["#ff9ac8", "#fff3cc"], view: "clouds", light: "#fff8f0", ambient: "#f0e8ff", fog: "#fff0f6", night: false,
    music: { styles: ["M01", "M18", "M20"], bpm: 112, root: 64, mood: "meadow" }, amb: ["wind", "chimes", "birds"],
    boss: { name: "Drizzlepuff", title: "the Storm Sourling", body: "#8a9ac8", accent: "#ffe45f" },
  },
  {
    id: "lab", name: "Jelly Lab", short: "the Jelly Lab", blurb: "Bubbling flasks, glowing jelly tanks and a candy computer.",
    wall: "#2a3a4a", wall2: "#1e2c3a", floor: "#3a4a5a", floor2: "#2e3c4a", counter: "#4ad8a0", counterTop: "#e8fff4", trim: "#7af0ff", awning: ["#4ad8a0", "#2a3a4a"],
    sky: ["#0a1a2a", "#1a5a6a"], view: "lab", light: "#d8fff4", ambient: "#4a8a8a", fog: "#1e3a4a", night: true,
    music: { styles: ["M09", "M05", "M02"], bpm: 126, root: 55, mood: "night" }, amb: ["bubble", "beeps", "machines"],
    boss: { name: "Dr. Sourpuss", title: "the Mad Gremlin", body: "#a0ff4a", accent: "#ff4a8a" },
  },
  {
    id: "galley", name: "Taffy Galley", short: "the Taffy Galley", blurb: "A candy shop on a pirate ship: rope, lanterns and the open sea.",
    wall: "#a0603a", wall2: "#80482a", floor: "#c8904a", floor2: "#b07a3a", counter: "#5a3a2a", counterTop: "#f4dcb0", trim: "#ffd36f", awning: ["#e8455d", "#fff4dc"],
    sky: ["#3a8ad8", "#c8f0ff"], view: "sea", light: "#fff0d0", ambient: "#c8b090", fog: "#b8e0f0", night: false,
    music: { styles: ["M17", "M15", "M13"], bpm: 116, root: 57, mood: "sunset" }, amb: ["waves", "creak", "gulls"],
    boss: { name: "Barnacle Bitters", title: "the Sour Buccaneer", body: "#7ac87a", accent: "#e8455d" },
  },
  {
    id: "oasis", name: "Caramel Oasis Bazaar", short: "the Oasis Bazaar", blurb: "Silk canopies, brass lamps and caramel dunes at sunset.",
    wall: "#ffd8a0", wall2: "#f4c080", floor: "#e8b070", floor2: "#d89a5a", counter: "#c8503a", counterTop: "#fff0d8", trim: "#3aa8a0", awning: ["#c8503a", "#ffd36f"],
    sky: ["#ff7a59", "#ffe1a0"], view: "desert", light: "#ffe0b0", ambient: "#ffc890", fog: "#ffd8a0", night: false,
    music: { styles: ["M07", "M08", "M16"], bpm: 104, root: 57, mood: "sunset" }, amb: ["wind", "chimes", "chatter"],
    boss: { name: "Sultan Sourdune", title: "the Tamarind Tyrant", body: "#c8a03a", accent: "#7a3a1a" },
  },
  {
    id: "sakura", name: "Sakura Teahouse", short: "the Sakura Teahouse", blurb: "Paper screens, mochi trays and blossoms falling past the window.",
    wall: "#fff0f4", wall2: "#ffe0e8", floor: "#c8a070", floor2: "#b08a5e", counter: "#b8506a", counterTop: "#fff8f0", trim: "#3a2a2a", awning: ["#b8506a", "#fff0f4"],
    sky: ["#ffc8b8", "#fff0d8"], view: "garden", light: "#fff0e8", ambient: "#ffe0e8", fog: "#ffe8ee", night: false,
    music: { styles: ["M08", "M03", "M18"], bpm: 96, root: 57, mood: "sunset" }, amb: ["stream", "birds", "chimes"],
    boss: { name: "Umebosshi", title: "the Pickled Plum Oni", body: "#d83a6a", accent: "#3a1a2a" },
  },
  {
    id: "moon", name: "Moonbeam Bakery", short: "the Moonbeam Bakery", blurb: "A bakery on the moon: donut planets turn slowly past the dome.",
    wall: "#3a2a6a", wall2: "#2a1e50", floor: "#4a3a7a", floor2: "#3a2c66", counter: "#ffd36f", counterTop: "#fff8e0", trim: "#7ad0ff", awning: ["#ffd36f", "#3a2a6a"],
    sky: ["#04020f", "#3a1a6a"], view: "space", light: "#e8e0ff", ambient: "#6a5aa0", fog: "#2a1e50", night: true,
    music: { styles: ["M10", "M02", "M13"], bpm: 126, root: 60, mood: "night" }, amb: ["cosmic", "beeps", "chimes"],
    boss: { name: "Sourvoid Jr.", title: "the Cosmic Sourling", body: "#9a5aff", accent: "#ffe45f" },
  },
];
