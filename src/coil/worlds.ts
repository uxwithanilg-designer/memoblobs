// Coilfeast — the 20 food worlds. Every world is a giant table set for a feast: its own floor (tablecloth, tiles,
// bamboo mat, banana leaf …), its own foods to eat, a golden dish for feast stages, giant foods and cutlery standing
// round the plate, its sky and light, floating bits in the air, its music, its table hazards and two Glutton bosses.

export type FoodKind =
  | "pizza" | "cheese" | "pepper" | "mushroom" | "donut" | "cupcake" | "cookie" | "macaron" | "candy" | "sushi"
  | "onigiri" | "dumpling" | "egg" | "samosa" | "laddu" | "jalebi" | "idli" | "banana" | "lollipop" | "cherry"
  | "apple" | "strawberry" | "watermelon" | "grapes" | "burger" | "taco" | "icecream" | "cake" | "croissant" | "carrot"
  | "popcorn" | "pancake" | "boba" | "pretzel" | "noodles" | "corn";
export const FOOD_KINDS: FoodKind[] = [
  "pizza", "cheese", "pepper", "mushroom", "donut", "cupcake", "cookie", "macaron", "candy", "sushi",
  "onigiri", "dumpling", "egg", "samosa", "laddu", "jalebi", "idli", "banana", "lollipop", "cherry",
  "apple", "strawberry", "watermelon", "grapes", "burger", "taco", "icecream", "cake", "croissant", "carrot",
  "popcorn", "pancake", "boba", "pretzel", "noodles", "corn",
];

export type Floor = "checker" | "tiles" | "bamboo" | "leaf" | "stripes" | "gingham" | "planks" | "terracotta" | "pastel" | "flour"
  | "lantern" | "choco" | "soil" | "carpet" | "lace" | "steamer" | "stone" | "kitchen" | "neon" | "stars";
export type Prop = "fork" | "spoon" | "knife" | "cup" | "plate" | "candle" | "lantern" | "glass" | "teapot" | "bowl";
export type Air = "steam" | "sprinkles" | "petals" | "spice" | "confetti" | "leaves" | "sparks" | "snow" | "flour" | "fireflies" | "embers" | "pollen" | "popcorn" | "bubbles" | "stars";
/** table hazards: syrup slows, pads speed you up, grills burn, forks stab down, butter makes you slide, the fan blows,
 *  night dims the table (food glows), pepper clouds make you sneeze (a short wobble) */
export type Mod = "syrup" | "pads" | "grill" | "forks" | "butter" | "breeze" | "night" | "pepper";
export type Mode = "maj" | "min" | "dor" | "mix" | "lyd" | "phr" | "hmin" | "pent";
export type Band = "tarantella" | "funk" | "koto" | "filmi" | "carnival" | "reggae" | "rock" | "mariachi" | "lofi" | "swing" | "citypop"
  | "darkwave" | "folk" | "chamber" | "tavern" | "country" | "edm" | "cosmic";

export interface World {
  id: string; name: string; tagline: string;
  foods: FoodKind[];
  /** the dish of feast stages (big, golden, glowing) */
  golden: FoodKind;
  floor: Floor;
  /** floor colours: base, second, line / detail */
  floorCols: [string, string, string];
  /** the plate's rim: main, inner band */
  rim: [string, string];
  /** the table round the plate */
  table: string;
  sky: [string, string];
  fog: string;
  sun: string;
  /** 0..1: how dim the light is (night adds more) */
  dim: number;
  air: Air; airCol: string;
  /** the giant food that stands over the table, and the props set round the plate */
  landmark: FoodKind;
  props: Prop[];
  propCol: string;
  music: { band: Band; root: number; mode: Mode; bpm: number };
  bosses: [string, string];
  /** boss skins (index into SKINS) */
  bossSkin: [number, number];
  mods: Mod[];
}

const W = (w: World) => w;
export const WORLDS: World[] = [
  W({ id: "pizza", name: "Pizza Plaza", tagline: "Where every feast begins", foods: ["pizza", "cheese", "pepper", "mushroom", "cherry"], golden: "pizza",
    floor: "checker", floorCols: ["#e8473f", "#fff4e6", "#c22f2a"], rim: ["#fffaf2", "#d9c7b0"], table: "#8a5a3a", sky: ["#ffc98a", "#ffe9c8"], fog: "#ffd9a8", sun: "#fff0d0", dim: 0,
    air: "steam", airCol: "#ffffff", landmark: "pizza", props: ["fork", "knife", "glass", "candle"], propCol: "#d8dce4",
    music: { band: "tarantella", root: 62, mode: "maj", bpm: 128 }, bosses: ["Pepperoni Rex", "Don Calzone"], bossSkin: [12, 13], mods: [] }),
  W({ id: "donut", name: "Donut Diner", tagline: "Glazed, sprinkled and sticky", foods: ["donut", "cupcake", "cookie", "macaron", "cherry"], golden: "donut",
    floor: "tiles", floorCols: ["#9ff0d8", "#ffd1e4", "#ffffff"], rim: ["#ffffff", "#ff9ec6"], table: "#e05a8a", sky: ["#7ad8ff", "#d8f6ff"], fog: "#c8f0ff", sun: "#ffffff", dim: 0,
    air: "sprinkles", airCol: "#ff7ab8", landmark: "donut", props: ["cup", "spoon", "glass", "plate"], propCol: "#f2f4f8",
    music: { band: "funk", root: 60, mode: "dor", bpm: 112 }, bosses: ["Glazer", "Sir Sprinkle"], bossSkin: [14, 15], mods: ["syrup"] }),
  W({ id: "sushi", name: "Sushi Bay", tagline: "Rolls, rice and the tide", foods: ["sushi", "onigiri", "dumpling", "egg", "cherry"], golden: "sushi",
    floor: "bamboo", floorCols: ["#d8c08a", "#c4a86c", "#9a7e48"], rim: ["#2a2a32", "#c23a3a"], table: "#4a3426", sky: ["#5ab4e8", "#e8f6ff"], fog: "#bfe2f6", sun: "#fff8ec", dim: 0,
    air: "petals", airCol: "#ffc8dc", landmark: "sushi", props: ["bowl", "teapot", "cup", "lantern"], propCol: "#e8e2d6",
    music: { band: "koto", root: 62, mode: "pent", bpm: 104 }, bosses: ["Maki Maw", "Wasabi Oni"], bossSkin: [16, 17], mods: ["pads"] }),
  W({ id: "biryani", name: "Biryani Bazaar", tagline: "Spice, sweets and a banana leaf", foods: ["samosa", "laddu", "jalebi", "idli", "banana"], golden: "laddu",
    floor: "leaf", floorCols: ["#3fa848", "#5cc462", "#2a7a34"], rim: ["#d8a83a", "#8a5a1a"], table: "#7a3a1a", sky: ["#ff9a4a", "#ffe0a8"], fog: "#ffc890", sun: "#ffe8b8", dim: 0.05,
    air: "spice", airCol: "#ffb03a", landmark: "laddu", props: ["bowl", "cup", "lantern", "spoon"], propCol: "#e0b050",
    music: { band: "filmi", root: 62, mode: "hmin", bpm: 116 }, bosses: ["Masala Mahout", "Raja Biryani"], bossSkin: [18, 19], mods: ["pepper", "syrup"] }),
  W({ id: "candy", name: "Candy Carnival", tagline: "Sugar rush on the midway", foods: ["candy", "lollipop", "macaron", "donut", "cherry"], golden: "lollipop",
    floor: "stripes", floorCols: ["#ff8ac4", "#fff2f8", "#ff5aa8"], rim: ["#ffffff", "#7ad8ff"], table: "#a85aff", sky: ["#b48aff", "#ffd8f4"], fog: "#f0c8ff", sun: "#fff0ff", dim: 0,
    air: "confetti", airCol: "#ffffff", landmark: "lollipop", props: ["candle", "glass", "spoon", "cup"], propCol: "#ffe0f0",
    music: { band: "carnival", root: 65, mode: "maj", bpm: 132 }, bosses: ["Taffy Twister", "Gumdrop Grand"], bossSkin: [20, 21], mods: ["pads", "butter"] }),
  W({ id: "fruit", name: "Fruit Grove", tagline: "A picnic in the orchard", foods: ["apple", "cherry", "strawberry", "banana", "grapes"], golden: "watermelon",
    floor: "gingham", floorCols: ["#4ab868", "#ffffff", "#3a9a54"], rim: ["#c8a070", "#8a6a40"], table: "#6ab84a", sky: ["#8ad0ff", "#f2ffe0"], fog: "#d8f4d0", sun: "#fffbe0", dim: 0,
    air: "leaves", airCol: "#9ad85a", landmark: "watermelon", props: ["bowl", "knife", "glass", "plate"], propCol: "#e8e0d0",
    music: { band: "reggae", root: 64, mode: "mix", bpm: 96 }, bosses: ["Bramble Boa", "Orchard Ogre"], bossSkin: [22, 23], mods: ["breeze"] }),
  W({ id: "burger", name: "Burger Boardwalk", tagline: "Grill smoke and seaside planks", foods: ["burger", "cheese", "corn", "pepper", "egg"], golden: "burger",
    floor: "planks", floorCols: ["#c4884a", "#b07438", "#7a4a22"], rim: ["#e83a3a", "#ffd83a"], table: "#3a6ab8", sky: ["#4ab0ff", "#fff2c8"], fog: "#d8ecff", sun: "#fff4d8", dim: 0,
    air: "steam", airCol: "#f0f0f0", landmark: "burger", props: ["glass", "fork", "knife", "plate"], propCol: "#e8e8ec",
    music: { band: "rock", root: 64, mode: "mix", bpm: 138 }, bosses: ["Patty Python", "Big Bun Boss"], bossSkin: [12, 24], mods: ["grill"] }),
  W({ id: "taco", name: "Taco Fiesta", tagline: "Hot sauce and a mariachi beat", foods: ["taco", "pepper", "corn", "cheese", "apple"], golden: "taco",
    floor: "terracotta", floorCols: ["#e07a4a", "#f0a060", "#b4542a"], rim: ["#3ab8a8", "#ffd03a"], table: "#d0603a", sky: ["#ff8a3a", "#ffe8b0"], fog: "#ffcc98", sun: "#ffe6c0", dim: 0.04,
    air: "confetti", airCol: "#ffd03a", landmark: "taco", props: ["bowl", "glass", "candle", "cup"], propCol: "#f0e0c0",
    music: { band: "mariachi", root: 62, mode: "maj", bpm: 124 }, bosses: ["Señor Salsa", "Jalapeño Jefe"], bossSkin: [25, 13], mods: ["pepper", "grill"] }),
  W({ id: "frosty", name: "Frosty Parlor", tagline: "Scoops, sundaes and a cold floor", foods: ["icecream", "cake", "macaron", "cherry", "cookie"], golden: "icecream",
    floor: "pastel", floorCols: ["#bfe6ff", "#ffffff", "#8ac8f0"], rim: ["#ffffff", "#ffb8d0"], table: "#7ab8e8", sky: ["#a8d8ff", "#ffffff"], fog: "#e0f2ff", sun: "#f4fbff", dim: 0,
    air: "snow", airCol: "#ffffff", landmark: "icecream", props: ["spoon", "glass", "cup", "bowl"], propCol: "#ffffff",
    music: { band: "lofi", root: 63, mode: "lyd", bpm: 88 }, bosses: ["Brain Freeze", "Sundae Serpent"], bossSkin: [26, 15], mods: ["butter", "syrup"] }),
  W({ id: "bakery", name: "Bakery Hills", tagline: "Warm bread and a floury table", foods: ["croissant", "cookie", "cake", "cupcake", "pretzel"], golden: "croissant",
    floor: "flour", floorCols: ["#d8b07a", "#e8c896", "#b08a58"], rim: ["#f4ece0", "#c09870"], table: "#8a5a3a", sky: ["#ffc890", "#fff2dc"], fog: "#f6dcb8", sun: "#ffefd0", dim: 0.02,
    air: "flour", airCol: "#ffffff", landmark: "croissant", props: ["knife", "plate", "cup", "candle"], propCol: "#e8e0d4",
    music: { band: "swing", root: 60, mode: "maj", bpm: 120 }, bosses: ["Doughzilla", "The Rolling Pin"], bossSkin: [27, 14], mods: ["pads", "forks"] }),
  W({ id: "market", name: "Noodle Night Market", tagline: "Lanterns, steam and slurps", foods: ["noodles", "dumpling", "egg", "mushroom", "sushi"], golden: "noodles",
    floor: "lantern", floorCols: ["#2a2440", "#3a3058", "#ff5a7a"], rim: ["#e83a4a", "#ffd04a"], table: "#1a1426", sky: ["#1a1438", "#5a2a6a"], fog: "#3a2450", sun: "#ffd8b0", dim: 0.35,
    air: "fireflies", airCol: "#ffd86a", landmark: "noodles", props: ["lantern", "bowl", "teapot", "cup"], propCol: "#ff6a5a",
    music: { band: "citypop", root: 61, mode: "dor", bpm: 108 }, bosses: ["Lo Mein Long", "Dragon Wok"], bossSkin: [16, 28], mods: ["night", "grill"] }),
  W({ id: "choco", name: "Choco Volcano", tagline: "Molten chocolate, mind the heat", foods: ["cookie", "donut", "laddu", "cake", "cherry"], golden: "cake",
    floor: "choco", floorCols: ["#5a3420", "#6e4430", "#3a2014"], rim: ["#8a5a3a", "#ffb03a"], table: "#2a140a", sky: ["#3a1a14", "#a8502a"], fog: "#6a3420", sun: "#ffc890", dim: 0.25,
    air: "embers", airCol: "#ffa03a", landmark: "cake", props: ["candle", "spoon", "knife", "bowl"], propCol: "#c09060",
    music: { band: "darkwave", root: 57, mode: "phr", bpm: 126 }, bosses: ["Cocoa Cobra", "Molten Fudge"], bossSkin: [29, 28], mods: ["grill", "syrup"] }),
  W({ id: "veggie", name: "Veggie Patch", tagline: "Crunchy rows in the garden", foods: ["carrot", "mushroom", "pepper", "corn", "apple"], golden: "carrot",
    floor: "soil", floorCols: ["#7a5a3a", "#8a6a44", "#5a4028"], rim: ["#6ab84a", "#3a8a3a"], table: "#4a8a3a", sky: ["#7ac8ff", "#e8ffe0"], fog: "#cfeccc", sun: "#fff8dc", dim: 0,
    air: "pollen", airCol: "#fff07a", landmark: "carrot", props: ["bowl", "cup", "fork", "plate"], propCol: "#d8d0c0",
    music: { band: "folk", root: 62, mode: "mix", bpm: 110 }, bosses: ["Root Rattler", "Pumpkin Python"], bossSkin: [22, 30], mods: ["breeze", "syrup"] }),
  W({ id: "cinema", name: "Popcorn Cinema", tagline: "Lights down, snacks up", foods: ["popcorn", "candy", "pretzel", "cookie", "boba"], golden: "popcorn",
    floor: "carpet", floorCols: ["#b4202a", "#c42e36", "#7a1018"], rim: ["#ffd03a", "#b48a2a"], table: "#3a0a10", sky: ["#14081a", "#3a1430"], fog: "#2a0c1c", sun: "#ffe8c8", dim: 0.4,
    air: "popcorn", airCol: "#fff8d8", landmark: "popcorn", props: ["glass", "cup", "candle", "plate"], propCol: "#ffd86a",
    music: { band: "swing", root: 58, mode: "min", bpm: 132 }, bosses: ["Kernel Kraken", "The Projectionist"], bossSkin: [31, 13], mods: ["night", "pads"] }),
  W({ id: "tea", name: "Tea Party Garden", tagline: "Lace, roses and tiny cakes", foods: ["macaron", "cake", "cookie", "strawberry", "cupcake"], golden: "macaron",
    floor: "lace", floorCols: ["#fff0f4", "#ffd8e4", "#e8a8bc"], rim: ["#ffffff", "#e8c060"], table: "#a8d89a", sky: ["#bfe8ff", "#fff8f0"], fog: "#f4ecf0", sun: "#fffaf0", dim: 0,
    air: "petals", airCol: "#ffb8cc", landmark: "cake", props: ["teapot", "cup", "spoon", "plate"], propCol: "#f8f4f0",
    music: { band: "chamber", root: 65, mode: "maj", bpm: 100 }, bosses: ["Lady Earl Grey", "The Mad Teapot"], bossSkin: [20, 26], mods: ["butter", "breeze"] }),
  W({ id: "dimsum", name: "Dim Sum Harbor", tagline: "Bamboo baskets by the water", foods: ["dumpling", "onigiri", "egg", "sushi", "mushroom"], golden: "dumpling",
    floor: "steamer", floorCols: ["#e0c890", "#ccb078", "#a08850"], rim: ["#c8302a", "#ffd04a"], table: "#24506a", sky: ["#6ab0d8", "#f0f8ff"], fog: "#cce4f0", sun: "#fff4e0", dim: 0.05,
    air: "steam", airCol: "#ffffff", landmark: "dumpling", props: ["teapot", "bowl", "cup", "lantern"], propCol: "#f0ece4",
    music: { band: "koto", root: 60, mode: "pent", bpm: 112 }, bosses: ["Har Gow Hydra", "Bao Bandit"], bossSkin: [17, 18], mods: ["forks", "pads"] }),
  W({ id: "cheese", name: "Cheese Caves", tagline: "Holes, wheels and candlelight", foods: ["cheese", "grapes", "apple", "pretzel", "croissant"], golden: "cheese",
    floor: "stone", floorCols: ["#8a8070", "#9a907e", "#5a5246"], rim: ["#c8a050", "#6a5030"], table: "#3a3026", sky: ["#2a2418", "#6a5a3a"], fog: "#4a4030", sun: "#ffdca0", dim: 0.3,
    air: "fireflies", airCol: "#ffe08a", landmark: "cheese", props: ["candle", "glass", "knife", "plate"], propCol: "#c8b890",
    music: { band: "tavern", root: 62, mode: "dor", bpm: 118 }, bosses: ["Gouda Goliath", "Old Roquefort"], bossSkin: [24, 29], mods: ["night", "forks"] }),
  W({ id: "breakfast", name: "Breakfast Ranch", tagline: "Pancakes, eggs and sunrise", foods: ["pancake", "egg", "banana", "strawberry", "croissant"], golden: "pancake",
    floor: "kitchen", floorCols: ["#ffd84a", "#ffffff", "#e8b830"], rim: ["#ffffff", "#5ab8e8"], table: "#c87a3a", sky: ["#ffb07a", "#fff4d8"], fog: "#ffe0c0", sun: "#fff0d0", dim: 0,
    air: "steam", airCol: "#ffffff", landmark: "pancake", props: ["cup", "fork", "glass", "plate"], propCol: "#f4f4f4",
    music: { band: "country", root: 64, mode: "maj", bpm: 126 }, bosses: ["Syrup Slither", "Rancher Waffles"], bossSkin: [27, 25], mods: ["syrup", "butter"] }),
  W({ id: "boba", name: "Bubble Tea City", tagline: "Neon signs and tapioca pearls", foods: ["boba", "macaron", "laddu", "donut", "candy"], golden: "boba",
    floor: "neon", floorCols: ["#1a1a3a", "#242454", "#3ff0e0"], rim: ["#ff4ad8", "#3ff0e0"], table: "#0e0e24", sky: ["#0a0a2a", "#3a1a6a"], fog: "#20144a", sun: "#e0d8ff", dim: 0.35,
    air: "bubbles", airCol: "#7af0ff", landmark: "boba", props: ["glass", "cup", "lantern", "spoon"], propCol: "#7af0ff",
    music: { band: "edm", root: 61, mode: "min", bpm: 128 }, bosses: ["Tapioca Titan", "Neon Naga"], bossSkin: [31, 21], mods: ["pads", "night", "breeze"] }),
  W({ id: "cosmic", name: "Cosmic Cake Galaxy", tagline: "Dessert among the stars", foods: ["cake", "cupcake", "cherry", "macaron", "candy"], golden: "cake",
    floor: "stars", floorCols: ["#1a1040", "#2a1860", "#ffd86a"], rim: ["#b48aff", "#ffd86a"], table: "#0a0620", sky: ["#05031a", "#2a1460"], fog: "#120a34", sun: "#e8d8ff", dim: 0.3,
    air: "stars", airCol: "#fff0b0", landmark: "cake", props: ["candle", "glass", "plate", "spoon"], propCol: "#d8c8ff",
    music: { band: "cosmic", root: 60, mode: "lyd", bpm: 120 }, bosses: ["Nebula Noodle", "The Final Feast"], bossSkin: [28, 32], mods: ["forks", "grill", "butter"] }),
];

export const STAGES_PER_WORLD = 50;
export const DESIGNED = WORLDS.length * STAGES_PER_WORLD; // 1000
