// Pixel Snake Saga — the twelve snake heroes. Each has its own pixel look (two body colours, belly, outline, eyes and
// a crest / horns / fins / crown …) and one small perk. Heroes join as the saga goes on.
export type Accessory = "none" | "crest" | "horns" | "fins" | "leaf" | "visor" | "hood" | "crown" | "antenna" | "whiskers" | "sprinkles" | "runes" | "flame";
export type Perk = "none" | "magnet" | "dash" | "tough" | "lucky" | "swift" | "chill" | "glow" | "feast" | "shield" | "spark" | "royal";

export interface Hero {
  id: string; name: string; title: string;
  /** body stripe A, stripe B, belly highlight, outline, eye white, pupil, accessory */
  body: string; body2: string; belly: string; outline: string; eye: string; pupil: string; acc: string;
  accessory: Accessory; perk: Perk; perkText: string;
  /** the stage that brings this hero into the team */
  unlock: number;
}

export const HEROES: Hero[] = [
  { id: "zippa", name: "Zippa", title: "The Green Streak", body: "#4cd05a", body2: "#2fa848", belly: "#d8ff8a", outline: "#14401e", eye: "#ffffff", pupil: "#1a1a2e", acc: "#ffd84a", accessory: "crest", perk: "swift", perkText: "Turns faster", unlock: 1 },
  { id: "mochi", name: "Mochi", title: "Sugar Sprinter", body: "#ff8ac4", body2: "#ff6aa8", belly: "#fff0f8", outline: "#6a1f44", eye: "#ffffff", pupil: "#2a1030", acc: "#5fd3ff", accessory: "sprinkles", perk: "feast", perkText: "Food grows you more", unlock: 8 },
  { id: "blaze", name: "Blaze", title: "Ember Fang", body: "#ff6a2a", body2: "#e2341a", belly: "#ffd04a", outline: "#4a1008", eye: "#fff6d0", pupil: "#3a0a04", acc: "#ffe07a", accessory: "flame", perk: "dash", perkText: "Boost lasts longer", unlock: 20 },
  { id: "frost", name: "Frost", title: "Crystal Coil", body: "#8ad8ff", body2: "#5ab4f0", belly: "#ffffff", outline: "#1a3a5a", eye: "#ffffff", pupil: "#14284a", acc: "#e6f8ff", accessory: "horns", perk: "chill", perkText: "Rivals near you slow down", unlock: 35 },
  { id: "bolt", name: "Bolt", title: "Neon Eel", body: "#3ff0e0", body2: "#7a5aff", belly: "#e8ffff", outline: "#14103a", eye: "#ffffff", pupil: "#ff3fd0", acc: "#ffe23f", accessory: "antenna", perk: "spark", perkText: "Boost recharges fast", unlock: 55 },
  { id: "jade", name: "Jade", title: "Temple Dragon", body: "#2fbf8a", body2: "#1f9a6e", belly: "#ffe08a", outline: "#0e3a2a", eye: "#fff6d0", pupil: "#3a1a0a", acc: "#ffd04a", accessory: "whiskers", perk: "tough", perkText: "One extra heart", unlock: 80 },
  { id: "rex", name: "Pixel Rex", title: "Robo Serpent", body: "#a8b4c8", body2: "#6a7890", belly: "#e8eef6", outline: "#1e2430", eye: "#1e2430", pupil: "#ff3a3a", acc: "#4ad6ff", accessory: "visor", perk: "shield", perkText: "Starts every life with a shield", unlock: 110 },
  { id: "coral", name: "Coral", title: "Reef Racer", body: "#ff8a6a", body2: "#ffb47a", belly: "#fff0e0", outline: "#6a2a1a", eye: "#ffffff", pupil: "#1a2a4a", acc: "#3fc0e6", accessory: "fins", perk: "magnet", perkText: "Pulls food from further away", unlock: 150 },
  { id: "sunny", name: "Sunny", title: "Dune Dancer", body: "#ffd84a", body2: "#f0a82a", belly: "#fff6c4", outline: "#5a3a0a", eye: "#ffffff", pupil: "#2a1a0a", acc: "#ff6a2a", accessory: "none", perk: "lucky", perkText: "More coins", unlock: 200 },
  { id: "nyx", name: "Nyx", title: "Shadow Rune", body: "#5a4a8a", body2: "#3a2e66", belly: "#b4a8ff", outline: "#0e0a1e", eye: "#7affc9", pupil: "#0e0a1e", acc: "#7affc9", accessory: "runes", perk: "glow", perkText: "Sees further in the dark", unlock: 260 },
  { id: "petal", name: "Petal", title: "Vine Weaver", body: "#7ad65a", body2: "#ff9ec4", belly: "#f0ffd8", outline: "#1e4a1a", eye: "#ffffff", pupil: "#1a2a10", acc: "#ff6aa8", accessory: "leaf", perk: "magnet", perkText: "Pulls food from further away", unlock: 330 },
  { id: "gilda", name: "Gilda", title: "Crown Cobra", body: "#ffd04a", body2: "#7a2ed6", belly: "#fff4c4", outline: "#2a0e4a", eye: "#fff6d0", pupil: "#2a0e4a", acc: "#ff3a5a", accessory: "hood", perk: "royal", perkText: "A little bit of everything", unlock: 420 },
];

/** rival names (the AI snakes you meet) */
export const RIVAL_NAMES = [
  "Hissy", "Noodle", "Sizzle", "Wiggles", "Slinky", "Fang", "Pip", "Zuzu", "Ribbon", "Scales", "Twist", "Ziggy", "Sprout", "Ruby", "Comet", "Dash",
  "Pebble", "Kiwi", "Bubbles", "Coil", "Viper", "Mango", "Taro", "Echo", "Loopy", "Sly", "Nova", "Mint", "Rascal", "Biscuit", "Quill", "Zest",
];
