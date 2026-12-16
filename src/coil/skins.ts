// Coilfeast — snake skins. A skin is a few glossy colours laid along the body in a pattern (stripes, bands, spots,
// a gradient, a rainbow …), eye colours and a little hat. The first 24 are for you (coins unlock them); rivals wear
// them too. The last ones are worn only by the Glutton bosses.

export type Pattern = "stripes" | "bands" | "spots" | "gradient" | "rainbow" | "zigzag" | "solid" | "tips";
export type Hat = "none" | "crown" | "chef" | "horns" | "bow" | "shades" | "leaf" | "antenna" | "halo";

export interface Skin {
  id: string; name: string;
  cols: string[];
  pattern: Pattern;
  eye: string; pupil: string;
  hat: Hat; hatCol: string;
  /** coins to unlock (0 = free) */
  price: number;
}

const S = (s: Skin) => s;
export const SKINS: Skin[] = [
  S({ id: "mint", name: "Minty", cols: ["#3fe08a", "#1fb86a"], pattern: "stripes", eye: "#ffffff", pupil: "#102a1a", hat: "none", hatCol: "#ffffff", price: 0 }),
  S({ id: "berry", name: "Berry Pop", cols: ["#ff5a8a", "#ffd0e0"], pattern: "bands", eye: "#ffffff", pupil: "#3a0a1a", hat: "bow", hatCol: "#ffe04a", price: 0 }),
  S({ id: "lemon", name: "Lemon Zest", cols: ["#ffe04a", "#ffb02a"], pattern: "stripes", eye: "#ffffff", pupil: "#3a2a00", hat: "leaf", hatCol: "#4ac05a", price: 0 }),
  S({ id: "ocean", name: "Blue Lagoon", cols: ["#3ab8ff", "#1a6ad8", "#bff0ff"], pattern: "gradient", eye: "#ffffff", pupil: "#0a1a3a", hat: "none", hatCol: "#ffffff", price: 150 }),
  S({ id: "grape", name: "Grape Soda", cols: ["#9a5aff", "#d8b8ff"], pattern: "spots", eye: "#ffffff", pupil: "#1a0a3a", hat: "antenna", hatCol: "#ffd84a", price: 200 }),
  S({ id: "tiger", name: "Tiger Bite", cols: ["#ff8a1a", "#2a1a10"], pattern: "zigzag", eye: "#fff6c0", pupil: "#1a0a00", hat: "none", hatCol: "#ffffff", price: 250 }),
  S({ id: "melon", name: "Melon Slice", cols: ["#ff4a5a", "#3fd06a", "#ffffff"], pattern: "tips", eye: "#ffffff", pupil: "#1a1a1a", hat: "leaf", hatCol: "#2a9a4a", price: 300 }),
  S({ id: "cocoa", name: "Choco Chip", cols: ["#8a5a3a", "#f0dcc0", "#3a2010"], pattern: "spots", eye: "#ffffff", pupil: "#1a0a00", hat: "chef", hatCol: "#ffffff", price: 350 }),
  S({ id: "rainbow", name: "Rainbow Sherbet", cols: ["#ff5a5a", "#ffb03a", "#ffe84a", "#5ae06a", "#3ab8ff", "#a85aff"], pattern: "rainbow", eye: "#ffffff", pupil: "#1a1a2a", hat: "none", hatCol: "#ffffff", price: 400 }),
  S({ id: "neon", name: "Neon Noodle", cols: ["#3ff0e0", "#ff4ad8"], pattern: "bands", eye: "#ffffff", pupil: "#2a0a3a", hat: "shades", hatCol: "#1a1a2a", price: 450 }),
  S({ id: "frost", name: "Frost Bite", cols: ["#e0f6ff", "#8ad0ff"], pattern: "gradient", eye: "#ffffff", pupil: "#0a2a4a", hat: "horns", hatCol: "#bfe8ff", price: 500 }),
  S({ id: "lava", name: "Hot Sauce", cols: ["#ff3a1a", "#ffb02a", "#5a0a00"], pattern: "zigzag", eye: "#fff6c0", pupil: "#3a0a00", hat: "horns", hatCol: "#2a0a04", price: 550 }),
  S({ id: "pepperoni", name: "Pepperoni", cols: ["#ffcf6a", "#d0302a"], pattern: "spots", eye: "#ffffff", pupil: "#3a1a00", hat: "chef", hatCol: "#ffffff", price: 600 }),
  S({ id: "jelly", name: "Jelly Bean", cols: ["#ff6ab8", "#ffd84a", "#6ae0ff"], pattern: "bands", eye: "#ffffff", pupil: "#1a1a2a", hat: "bow", hatCol: "#ff4a8a", price: 650 }),
  S({ id: "sprinkle", name: "Sprinkle Swirl", cols: ["#ffb8d8", "#ffffff", "#ff5a9a"], pattern: "spots", eye: "#ffffff", pupil: "#3a0a2a", hat: "none", hatCol: "#ffffff", price: 700 }),
  S({ id: "mocha", name: "Mocha Latte", cols: ["#c08a5a", "#f4e4cc"], pattern: "gradient", eye: "#ffffff", pupil: "#2a1408", hat: "none", hatCol: "#ffffff", price: 750 }),
  S({ id: "nori", name: "Nori Roll", cols: ["#1a2a24", "#f4f4ec", "#ff7a5a"], pattern: "tips", eye: "#ffffff", pupil: "#0a0a0a", hat: "none", hatCol: "#ffffff", price: 800 }),
  S({ id: "wasabi", name: "Wasabi", cols: ["#9ae04a", "#5aa82a"], pattern: "stripes", eye: "#ffffff", pupil: "#102a00", hat: "horns", hatCol: "#f4f4ec", price: 850 }),
  S({ id: "saffron", name: "Saffron", cols: ["#ffb02a", "#ff6a1a", "#fff0c0"], pattern: "bands", eye: "#ffffff", pupil: "#3a1a00", hat: "crown", hatCol: "#ffd84a", price: 900 }),
  S({ id: "peacock", name: "Peacock", cols: ["#1ab8a8", "#2a5ad8", "#ffd84a"], pattern: "spots", eye: "#ffffff", pupil: "#0a1a2a", hat: "halo", hatCol: "#ffe86a", price: 1000 }),
  S({ id: "bubblegum", name: "Bubblegum", cols: ["#ff8ad0", "#b48aff"], pattern: "gradient", eye: "#ffffff", pupil: "#2a0a3a", hat: "bow", hatCol: "#ffffff", price: 1100 }),
  S({ id: "galaxy", name: "Galaxy", cols: ["#2a1a6a", "#a85aff", "#ffe86a"], pattern: "spots", eye: "#ffffff", pupil: "#0a0a2a", hat: "antenna", hatCol: "#ffe86a", price: 1250 }),
  S({ id: "gold", name: "Golden Feast", cols: ["#ffd84a", "#ffa81a", "#fff4c0"], pattern: "bands", eye: "#ffffff", pupil: "#3a2a00", hat: "crown", hatCol: "#ffd84a", price: 1500 }),
  S({ id: "shadow", name: "Midnight", cols: ["#2a2a3a", "#5a5a7a", "#ff4a6a"], pattern: "tips", eye: "#ff6a7a", pupil: "#1a0008", hat: "shades", hatCol: "#0a0a14", price: 1800 }),
  // the bosses' own skins
  S({ id: "b_bun", name: "Bun", cols: ["#e0a050", "#8a4a1a", "#ffd84a"], pattern: "bands", eye: "#fff6c0", pupil: "#3a0a00", hat: "crown", hatCol: "#ffd84a", price: -1 }),
  S({ id: "b_chili", name: "Chili", cols: ["#e8301a", "#3a9a2a"], pattern: "tips", eye: "#fff6c0", pupil: "#3a0000", hat: "crown", hatCol: "#ffd84a", price: -1 }),
  S({ id: "b_sundae", name: "Sundae", cols: ["#fff4f0", "#ff8ab8", "#8a5a3a"], pattern: "bands", eye: "#ffffff", pupil: "#2a0a1a", hat: "crown", hatCol: "#ffd84a", price: -1 }),
  S({ id: "b_dough", name: "Dough", cols: ["#f0dcb0", "#c89a5a"], pattern: "gradient", eye: "#ffffff", pupil: "#3a2a1a", hat: "chef", hatCol: "#ffffff", price: -1 }),
  S({ id: "b_dragon", name: "Dragon", cols: ["#c8202a", "#ffd04a", "#3a0a0a"], pattern: "zigzag", eye: "#ffe86a", pupil: "#3a0000", hat: "horns", hatCol: "#ffd04a", price: -1 }),
  S({ id: "b_fudge", name: "Fudge", cols: ["#4a2410", "#a8602a", "#ffb03a"], pattern: "zigzag", eye: "#ffb03a", pupil: "#2a0a00", hat: "crown", hatCol: "#ffd84a", price: -1 }),
  S({ id: "b_pumpkin", name: "Pumpkin", cols: ["#ff8a1a", "#c85a0a", "#3a8a2a"], pattern: "stripes", eye: "#fff6a0", pupil: "#2a1000", hat: "leaf", hatCol: "#3a8a2a", price: -1 }),
  S({ id: "b_neon", name: "Neon", cols: ["#ff3ad8", "#3a1a6a", "#3ff0e0"], pattern: "bands", eye: "#3ff0e0", pupil: "#0a0a2a", hat: "crown", hatCol: "#3ff0e0", price: -1 }),
  S({ id: "b_final", name: "Final Feast", cols: ["#ffd84a", "#8a2aff", "#ff4a8a", "#ffffff"], pattern: "rainbow", eye: "#ffffff", pupil: "#2a0a3a", hat: "crown", hatCol: "#ffe86a", price: -1 }),
];
export const PLAYER_SKINS = SKINS.filter((s) => s.price >= 0).length; // 24

export const RIVAL_NAMES = [
  "Noodle", "Slurpy", "Gobbles", "Wiggles", "Chompy", "Zest", "Biscuit", "Nacho", "Pickle", "Waffle", "Sprout", "Mango", "Pesto", "Kiwi",
  "Tofu", "Ramen", "Cocoa", "Peanut", "Mochi", "Toffee", "Jelly", "Basil", "Chai", "Paneer", "Dosa", "Lassi", "Churro", "Gumbo",
  "Pudding", "Crumble", "Nugget", "Sushi", "Tango", "Zigzag", "Sizzle", "Crunch", "Fizz", "Saucy", "Tikka", "Masala", "Bao", "Udon",
  "Popper", "Sundae", "Truffle", "Kebab", "Halwa", "Jalebi", "Kulfi", "Biryani", "Kofta", "Pakora", "Vada", "Chutney", "Muffin", "Scone",
];
