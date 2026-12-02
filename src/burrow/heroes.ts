// Burrow Worms — the worms. Twelve heroes you can play (each with its own colours, body pattern, a hat and one
// small perk; they join as you go deeper into the game) and sixteen more skins the rival worms wear.
export type Hat = "helmet" | "bow" | "goggles" | "hardhat" | "sprout" | "cap" | "drill" | "bubble" | "bandana" | "beanie" | "mask" | "crown" | "horns" | "none";
export type Pattern = "plain" | "stripes" | "dots" | "zigzag" | "rainbow" | "galaxy" | "flame" | "checker";
export type Perk = "lamp" | "lucky" | "spark" | "tough" | "magnet" | "feast" | "digger" | "sight" | "dash" | "chill" | "agile" | "royal" | "none";

export interface Hero {
  id: string; name: string; title: string;
  /** main colour, pattern colour, the saddle band, outline, eye white, pupil, hat colour */
  body: string; body2: string; band: string; outline: string; eye: string; pupil: string; hatCol: string;
  hat: Hat; pattern: Pattern; perk: Perk; perkText: string;
  /** the stage that brings this worm into the team */
  unlock: number;
}

export const HEROES: Hero[] = [
  { id: "wiggo", name: "Wiggo", title: "Burrow Rookie", body: "#ff8aa0", body2: "#ff6a88", band: "#e8486a", outline: "#5a1a2a", eye: "#ffffff", pupil: "#1a1020", hatCol: "#ffd23f", hat: "helmet", pattern: "plain", perk: "lamp", perkText: "A brighter lamp in the dark", unlock: 1 },
  { id: "dotty", name: "Dotty", title: "Ladybug Wriggler", body: "#ff4a4a", body2: "#1a1a2a", band: "#c02a3a", outline: "#3a0a12", eye: "#ffffff", pupil: "#1a1020", hatCol: "#ff8ad0", hat: "bow", pattern: "dots", perk: "lucky", perkText: "Finds more coins", unlock: 6 },
  { id: "zap", name: "Zap", title: "Spark Noodle", body: "#3ad0ff", body2: "#ffe04a", band: "#2a8ae0", outline: "#0e2a4a", eye: "#ffffff", pupil: "#0e1a3a", hatCol: "#ff8a3a", hat: "goggles", pattern: "zigzag", perk: "spark", perkText: "Boosting costs less length", unlock: 15 },
  { id: "rocco", name: "Rocco", title: "Rock Crusher", body: "#a4aab8", body2: "#7a8090", band: "#5a6070", outline: "#1e2230", eye: "#ffffff", pupil: "#1a1a24", hatCol: "#ff9a2a", hat: "hardhat", pattern: "checker", perk: "tough", perkText: "One extra heart", unlock: 30 },
  { id: "mango", name: "Mango", title: "Sprout Sprite", body: "#ffb43a", body2: "#7ae05a", band: "#ff7a2a", outline: "#4a2a0a", eye: "#ffffff", pupil: "#2a1a0a", hatCol: "#5ad04a", hat: "sprout", pattern: "rainbow", perk: "magnet", perkText: "Pulls food from further away", unlock: 45 },
  { id: "taffy", name: "Taffy", title: "Candy Cane", body: "#ffffff", body2: "#ff4a6a", band: "#ff8aa8", outline: "#5a0e24", eye: "#ffffff", pupil: "#2a0a1a", hatCol: "#ff4a6a", hat: "cap", pattern: "stripes", perk: "feast", perkText: "Food grows you more", unlock: 65 },
  { id: "drillo", name: "Drillo", title: "Robo Digger", body: "#b4bcc8", body2: "#6a7890", band: "#4ad6ff", outline: "#1e2430", eye: "#1e2430", pupil: "#4ad6ff", hatCol: "#ffd23f", hat: "drill", pattern: "checker", perk: "digger", perkText: "Digs through soil faster", unlock: 90 },
  { id: "nova", name: "Nova", title: "Star Wiggler", body: "#5a3ab4", body2: "#2a1a6a", band: "#ff7af0", outline: "#0e0626", eye: "#ffffff", pupil: "#14082e", hatCol: "#bfe8ff", hat: "bubble", pattern: "galaxy", perk: "sight", perkText: "Sees further around", unlock: 120 },
  { id: "blaze", name: "Blaze", title: "Ember Tail", body: "#ff6a2a", body2: "#ffd04a", band: "#e2341a", outline: "#4a1008", eye: "#fff6d0", pupil: "#3a0a04", hatCol: "#e2341a", hat: "bandana", pattern: "flame", perk: "dash", perkText: "Boost is faster", unlock: 160 },
  { id: "frosty", name: "Frosty", title: "Snow Noodle", body: "#bfe8ff", body2: "#ffffff", band: "#7ac0f0", outline: "#1a3a5a", eye: "#ffffff", pupil: "#14284a", hatCol: "#5a8aff", hat: "beanie", pattern: "stripes", perk: "chill", perkText: "Rivals near you slow down", unlock: 210 },
  { id: "jinx", name: "Jinx", title: "Shadow Ninja", body: "#34344a", body2: "#3ad07a", band: "#2a2a3a", outline: "#0a0a14", eye: "#ffffff", pupil: "#0a0a14", hatCol: "#3ad07a", hat: "mask", pattern: "zigzag", perk: "agile", perkText: "Turns faster", unlock: 270 },
  { id: "king", name: "King Grub", title: "Royal Wiggler", body: "#ffd24a", body2: "#ffb43a", band: "#c0302a", outline: "#4a2a04", eye: "#fff6d0", pupil: "#2a1a04", hatCol: "#ffe86a", hat: "crown", pattern: "plain", perk: "royal", perkText: "A little bit of everything", unlock: 350 },
];

const skin = (id: string, body: string, body2: string, band: string, outline: string, pattern: Pattern, hat: Hat, hatCol: string): Hero =>
  ({ id, name: id, title: "", body, body2, band, outline, eye: "#ffffff", pupil: "#14101e", hatCol, hat, pattern, perk: "none", perkText: "", unlock: 1e9 });
/** the rival worms' extra looks */
export const SKINS: Hero[] = [
  skin("hotdog", "#ff8a4a", "#ffd88a", "#e05a2a", "#4a1a0a", "stripes", "none", "#ffffff"),
  skin("melon", "#5ad04a", "#ff5a6a", "#2a8a2a", "#0e3a12", "checker", "none", "#ffffff"),
  skin("zebra", "#ffffff", "#2a2a3a", "#9a9aaa", "#14141e", "stripes", "none", "#ffffff"),
  skin("bee", "#ffd23f", "#2a2018", "#ffb43a", "#2a1a04", "stripes", "goggles", "#7ad0ff"),
  skin("mint", "#8affd0", "#ffffff", "#3ad0a0", "#0e3a2e", "dots", "bow", "#ff8ac4"),
  skin("grape", "#a05aff", "#6a2ad0", "#7a3ae0", "#1e0a3a", "dots", "none", "#ffffff"),
  skin("lime", "#c4ff4a", "#7ad02a", "#9ae03a", "#2a3a0a", "zigzag", "cap", "#3a8aff"),
  skin("cocoa", "#8a5a3a", "#c48a5a", "#6a3a22", "#2a140a", "dots", "beanie", "#ff6a6a"),
  skin("peach", "#ffb49a", "#ffd8c4", "#ff8a7a", "#5a2a1e", "plain", "bow", "#ff5a8a"),
  skin("ocean", "#3a8aff", "#7ad0ff", "#2a5ad0", "#0a1a4a", "rainbow", "none", "#ffffff"),
  skin("tiger", "#ff9a2a", "#2a1a0e", "#e07a1a", "#3a1a04", "zigzag", "none", "#ffffff"),
  skin("panda", "#ffffff", "#24242e", "#5a5a6a", "#14141e", "checker", "beanie", "#ff6a8a"),
  skin("cherry", "#e02a4a", "#ff8a9a", "#a01a34", "#3a0412", "plain", "sprout", "#5ad04a"),
  skin("sky", "#8ad8ff", "#ffffff", "#5ab4f0", "#14304a", "dots", "cap", "#ffd23f"),
  skin("lava", "#3a2a2a", "#ff6a2a", "#5a3a3a", "#140a0a", "flame", "horns", "#ffd04a"),
  skin("toxic", "#7aff4a", "#2a3a1a", "#4ad02a", "#0e1e06", "galaxy", "mask", "#ff4ad8"),
];

/** rival names */
export const RIVAL_NAMES = [
  "Squiggles", "Noodle", "Slurp", "Digby", "Mudpie", "Gummy", "Twisty", "Spaghetto", "Loopy", "Wiggles", "Burrito", "Pickle",
  "Tater", "Muncher", "Crumbs", "Zigzag", "Pretzel", "Nibbles", "Doodle", "Squirmy", "Bubbles", "Mochi", "Taco", "Rascal",
  "Pebble", "Clay", "Rumble", "Scoop", "Sprinkle", "Fizz", "Bingo", "Cookie", "Dug", "Lumpy", "Ziggy", "Spud", "Waffle", "Turnip",
];
