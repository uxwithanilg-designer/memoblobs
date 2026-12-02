// Blockshot Rivals — the twenty rival crews of the Blockshot League. Every crew has its own colours, its own gear (a
// helmet, a hood, a mask, a hat…), its favourite guns, a roster of gamer tags, and a champion who steps into the arena
// on showdown nights with a fighting style of their own: a jetpack ace raining rockets, a shield wall, a blinker who
// teleports behind you, a minigun titan, a clone trickster, a smoke-and-scope sniper, a katana berserker, a bomber, a
// field medic who keeps the crew alive, and a giant who shakes the floor. Your own squad is the Blockshot Rookies.
import type { GunId, HairStyle, HeadGear, Look, Top, BackGear } from "./gear";

export type CrewId =
  | "vipers" | "wolves" | "ronin" | "rats" | "knights" | "pirates" | "lords" | "ghosts" | "candy" | "scorpions"
  | "astro" | "jaguars" | "bolts" | "ninjas" | "royals" | "kings" | "mecha" | "sharks" | "pumpkins" | "void";
export type ChampKit = "jetpack" | "shield" | "blink" | "minigun" | "clones" | "sniper" | "berserk" | "bomber" | "medic" | "titan";
export interface Crew {
  id: CrewId; name: string; tag: string; motto: string;
  color: string; color2: string; accent: string;
  head: HeadGear; top: Top; back: BackGear; hair: HairStyle[];
  guns: GunId[]; names: string[];
  champ: { name: string; title: string; kit: ChampKit; gun: GunId; head?: HeadGear; back?: BackGear };
}

export const CREWS: Record<CrewId, Crew> = {
  vipers: { id: "vipers", name: "Neon Vipers", tag: "VPR", motto: "Strike fast, glow bright.", color: "#2EE86A", color2: "#14161C", accent: "#B8FF3A", head: "visor", top: "jacket", back: "pack", hair: ["short", "spiky"], guns: ["ar", "zip", "burst"], names: ["Kobra", "Mamba", "Fangs", "Venom", "Hiss", "Adder", "Krait", "Rattler", "Coil", "Slither"], champ: { name: "Vexa", title: "Queen of the Neon Vipers", kit: "blink", gun: "burst" } },
  wolves: { id: "wolves", name: "Frost Wolves", tag: "FWL", motto: "The pack never sleeps.", color: "#E8F4FF", color2: "#3A7AC8", accent: "#8AD8FF", head: "wolf", top: "coat", back: "pack", hair: ["mop", "short"], guns: ["kilo", "dmr", "ar"], names: ["Howl", "Tundra", "Fang", "Sleet", "Blizz", "Lupa", "Frostbite", "Hail", "Ghostpaw", "Icefur"], champ: { name: "Alpha Kodiak", title: "Leader of the Frost Wolves", kit: "titan", gun: "hammer" } },
  ronin: { id: "ronin", name: "Sunset Ronin", tag: "RON", motto: "One cut. One win.", color: "#FF7A2A", color2: "#5A2A6A", accent: "#FFD23F", head: "samurai", top: "jacket", back: "katana", hair: ["ponytail", "short"], guns: ["burst", "dmr", "stars"], names: ["Kaze", "Hoshi", "Ren", "Akira", "Sora", "Yuki", "Kenji", "Hana", "Taka", "Rai"], champ: { name: "Master Hikari", title: "Blade of the Sunset Ronin", kit: "berserk", gun: "dmr" } },
  rats: { id: "rats", name: "Junkyard Rats", tag: "RAT", motto: "Built from scrap. Hits like a truck.", color: "#8A6A3A", color2: "#5A6A2A", accent: "#FF8A2A", head: "goggles", top: "vest", back: "tank", hair: ["mop", "spiky", "buzz"], guns: ["boom", "drum", "zip"], names: ["Scrap", "Rusty", "Bolts", "Grease", "Sprocket", "Tinker", "Dent", "Chomp", "Patches", "Nuts"], champ: { name: "Big Wrench", title: "Boss of the Junkyard Rats", kit: "bomber", gun: "drum" } },
  knights: { id: "knights", name: "Chrome Knights", tag: "CHK", motto: "Polished. Armoured. Undefeated.", color: "#C8D0DC", color2: "#2A4AA8", accent: "#3AF0FF", head: "knight", top: "armor", back: "cape", hair: ["none"], guns: ["ar", "kilo", "cannon"], names: ["Sir Pixel", "Lance", "Gallant", "Steelix", "Arthur", "Percy", "Galahad", "Tristan", "Mordin", "Bors"], champ: { name: "Sir Aegis", title: "Champion of the Chrome Knights", kit: "shield", gun: "kilo" } },
  pirates: { id: "pirates", name: "Pixel Pirates", tag: "PXP", motto: "Yarr. Also: duck.", color: "#E8343A", color2: "#1E1E28", accent: "#FFD23F", head: "tricorn", top: "coat", back: "none", hair: ["curly", "braids", "short"], guns: ["boom", "cannon", "splat"], names: ["Barnacle", "Squawk", "Plank", "Anchor", "Bilge", "Cutlass", "Doubloon", "Kraken", "Gully", "Patch"], champ: { name: "Captain Redbeard", title: "Terror of the Pixel Seas", kit: "bomber", gun: "splat" } },
  lords: { id: "lords", name: "Lava Lords", tag: "LVL", motto: "Feel the heat.", color: "#2A1E1E", color2: "#FF5A1E", accent: "#FFB03A", head: "horns", top: "armor", back: "cape", hair: ["none", "buzz"], guns: ["hammer", "kilo", "boom"], names: ["Magma", "Cinder", "Scorch", "Blaze", "Ember", "Ash", "Inferno", "Flint", "Pyre", "Smolder"], champ: { name: "Lord Obsidian", title: "Ruler of the Lava Lords", kit: "minigun", gun: "minigun" } },
  ghosts: { id: "ghosts", name: "Glitch Ghosts", tag: "GLT", motto: "404: you not found.", color: "#F4F8FF", color2: "#3AF0FF", accent: "#FF4AD8", head: "gasmask", top: "hoodie", back: "antenna", hair: ["none", "mop"], guns: ["pulse", "zip", "twins"], names: ["Null", "Byte", "Lag", "Static", "Ping", "Packet", "Hex", "Pixel", "Bug", "Ctrl"], champ: { name: "ERR0R", title: "The Ghost in the Machine", kit: "clones", gun: "pulse" } },
  candy: { id: "candy", name: "Candy Crew", tag: "CDY", motto: "Sweet on the outside.", color: "#FF8AC8", color2: "#8AF0D0", accent: "#FFE84A", head: "beanie", top: "hoodie", back: "pack", hair: ["bob", "ponytail", "curly"], guns: ["splat", "zip", "boom"], names: ["Gumdrop", "Sprinkle", "Taffy", "Jelly", "Bonbon", "Fizz", "Lolli", "Mochi", "Truffle", "Sherbet"], champ: { name: "Sugar Rush", title: "Captain of the Candy Crew", kit: "blink", gun: "splat" } },
  scorpions: { id: "scorpions", name: "Desert Scorpions", tag: "SCP", motto: "We sting first.", color: "#D8B470", color2: "#6A4A2A", accent: "#FF4A3A", head: "bandana", top: "vest", back: "pack", hair: ["short", "buzz"], guns: ["dmr", "kilo", "bolt"], names: ["Stinger", "Dune", "Mirage", "Sirocco", "Sandstorm", "Oasis", "Viper", "Cactus", "Khamsin", "Raptor"], champ: { name: "Queen Scarab", title: "Sting of the Desert", kit: "sniper", gun: "bolt" } },
  astro: { id: "astro", name: "Astro Ops", tag: "AOP", motto: "Fight beyond the sky.", color: "#F4F4F8", color2: "#FF8A2A", accent: "#3A8AE8", head: "astro", top: "suit", back: "jetpack", hair: ["short", "mop"], guns: ["pulse", "ar", "dmr"], names: ["Orbit", "Comet", "Nova", "Quasar", "Apollo", "Luna", "Rocket", "Nebula", "Vega", "Zenith"], champ: { name: "Commander Starfall", title: "Leader of Astro Ops", kit: "jetpack", gun: "rocket" } },
  jaguars: { id: "jaguars", name: "Jungle Jaguars", tag: "JAG", motto: "Silent. Spotted. Swift.", color: "#5A8A2A", color2: "#E8C040", accent: "#FF8A2A", head: "boonie", top: "vest", back: "pack", hair: ["braids", "short"], guns: ["zip", "bow", "burst"], names: ["Prowl", "Pounce", "Vine", "Canopy", "Mango", "Tiki", "Roar", "Spots", "Liana", "Claw"], champ: { name: "Onca", title: "Hunter of the Jungle Jaguars", kit: "berserk", gun: "bow" } },
  bolts: { id: "bolts", name: "Thunder Bolts", tag: "TBT", motto: "Loud and lightning fast.", color: "#FFD23F", color2: "#1E2A5A", accent: "#9AE8FF", head: "headset", top: "jersey", back: "antenna", hair: ["spiky", "mohawk"], guns: ["zip", "ar", "twins"], names: ["Volt", "Spark", "Amp", "Static", "Surge", "Watt", "Zap", "Ohm", "Flash", "Tesla"], champ: { name: "Stormcaller", title: "The Thunder Bolts' Ace", kit: "blink", gun: "pulse" } },
  ninjas: { id: "ninjas", name: "Shadow Ninjas", tag: "SHN", motto: "You didn't see us.", color: "#1E1E28", color2: "#E8343A", accent: "#E8343A", head: "ninja", top: "suit", back: "katana", hair: ["none"], guns: ["stars", "zip", "bow"], names: ["Kage", "Mist", "Silence", "Hush", "Shuri", "Kuro", "Yami", "Ink", "Dusk", "Shade"], champ: { name: "Grandmaster Kage", title: "The Shadow That Wins", kit: "clones", gun: "stars" } },
  royals: { id: "royals", name: "Royal Guard", tag: "RYL", motto: "For the crown.", color: "#C8242A", color2: "#FFD23F", accent: "#F4F4F4", head: "crown", top: "jacket", back: "cape", hair: ["curly", "bob", "short"], guns: ["kilo", "dmr", "cannon"], names: ["Duke", "Baron", "Countess", "Squire", "Regent", "Marquis", "Viscount", "Dame", "Earl", "Herald"], champ: { name: "King Regis", title: "Crowned Champion of the League", kit: "shield", gun: "kilo" } },
  kings: { id: "kings", name: "Street Kings", tag: "STK", motto: "Our block. Our rules.", color: "#8A3AD8", color2: "#FFD23F", accent: "#3AF0FF", head: "cap", top: "hoodie", back: "pack", hair: ["braids", "curly", "short"], guns: ["ar", "boom", "twins"], names: ["Kingpin", "Ace", "Blitz", "Cruz", "Dre", "Flex", "Jazz", "Moxie", "Rico", "Vibe"], champ: { name: "Crown Jay", title: "Ruler of the Street Kings", kit: "minigun", gun: "minigun" } },
  mecha: { id: "mecha", name: "Mecha Unit", tag: "MCH", motto: "BEEP. Target acquired.", color: "#5A6A7A", color2: "#3AE8D8", accent: "#FF4A3A", head: "robot", top: "armor", back: "antenna", hair: ["none"], guns: ["pulse", "hammer", "dmr"], names: ["Unit-7", "Gear", "Servo", "Piston", "Rivet", "Torque", "Axle", "Cog", "Diode", "Chassis"], champ: { name: "OVERLORD-X", title: "Prime Unit of the Mecha", kit: "titan", gun: "laser" } },
  sharks: { id: "sharks", name: "Coral Sharks", tag: "SHK", motto: "Smell the fear.", color: "#2AB8C8", color2: "#FF6A5A", accent: "#F4F4F4", head: "shark", top: "suit", back: "fins", hair: ["none", "short"], guns: ["boom", "kilo", "splat"], names: ["Finn", "Reef", "Chomp", "Tide", "Marlin", "Riptide", "Coral", "Bubbles", "Hammerhead", "Bait"], champ: { name: "Great White", title: "Apex of the Coral Sharks", kit: "berserk", gun: "drum" } },
  pumpkins: { id: "pumpkins", name: "Pumpkin Patch", tag: "PMK", motto: "Trick, then treat.", color: "#E8742A", color2: "#3A2A4A", accent: "#7CFF4F", head: "pumpkin", top: "coat", back: "cape", hair: ["none"], guns: ["splat", "boom", "cannon"], names: ["Jack", "Gourd", "Squash", "Hollow", "Candle", "Spooks", "Crow", "Hex", "Raven", "Moonbeam"], champ: { name: "The Headless Rider", title: "King of Spooky Hollow", kit: "medic", gun: "drum" } },
  void: { id: "void", name: "Void Legion", tag: "VOID", motto: "The last crew you'll face.", color: "#2A1A4A", color2: "#C84AFF", accent: "#7CF5FF", head: "void", top: "armor", back: "cape", hair: ["none"], guns: ["pulse", "laser", "bolt"], names: ["Umbra", "Rift", "Eclipse", "Abyss", "Nether", "Oblivion", "Wraith", "Zero", "Vortex", "Echo"], champ: { name: "The Nullking", title: "The Final Boss of the League", kit: "clones", gun: "pulse" } },
};
export const CREW_IDS = Object.keys(CREWS) as CrewId[];
export const crewOf = (id: CrewId) => CREWS[id];

/** your own squad */
export const ROOKIES = { name: "Blockshot Rookies", tag: "YOU", color: "#2E8CF0", color2: "#F4F4F8", accent: "#3AF0FF", names: ["Bix", "Juno", "Tank", "Pip", "Rook", "Skye", "Mika", "Zed", "Lux", "Rio", "Ollie", "Kai"] };

const SKINS = ["#F2C9A0", "#E8B48A", "#C88A5A", "#8A5A3A", "#FFD8B8", "#D89A6A", "#6A4028", "#F4D0B0"];
const HAIRS = ["#2A1A10", "#5A3A1E", "#1A1A1A", "#D8A040", "#8A3A1E", "#F4F4F4", "#3A2418", "#FF5A8A"];

/** a crew member's look: the crew's kit with a little variety per member (skin, hair, which colour leads) */
export function crewLook(c: Crew, i: number): Look {
  const flip = i % 3 === 2;
  const robot = c.head === "robot" || c.head === "astro" || c.head === "knight" || c.head === "void";
  return {
    skin: c.head === "robot" ? "#9AA4B4" : SKINS[(i * 5 + c.name.length) % SKINS.length], eye: c.head === "robot" ? c.color2 : "#2A2A3A",
    hair: HAIRS[(i * 3 + 1) % HAIRS.length], hairStyle: c.hair[i % c.hair.length],
    head: c.head, headC: flip ? c.color2 : c.color, headC2: c.accent,
    top: c.top, topC: flip ? c.color2 : c.color, topC2: flip ? c.color : c.color2, pants: c.color2 === "#14161C" ? "#1E2028" : mixDark(c.color2), shoes: "#22222A", glove: robot ? mixDark(c.color) : "#2A2A30",
    back: c.back, backC: c.color2, accent: c.accent, num: (i * 7 + 3) % 99,
  };
}
/** the rookies wear blue and white */
export function rookieLook(i: number): Look {
  const heads: HeadGear[] = ["headset", "cap", "visor", "beanie", "goggles", "bandana"];
  return {
    skin: SKINS[(i * 3 + 2) % SKINS.length], eye: "#2A2A3A", hair: HAIRS[(i * 5) % HAIRS.length], hairStyle: (["short", "ponytail", "spiky", "curly", "bob", "buzz"] as HairStyle[])[i % 6],
    head: heads[i % heads.length], headC: i % 2 ? "#F4F4F8" : "#2E8CF0", headC2: "#3AF0FF",
    top: (["jersey", "hoodie", "vest"] as Top[])[i % 3], topC: "#2E8CF0", topC2: "#F4F4F8", pants: "#2A3448", shoes: "#22222A", glove: "#2E2E36",
    back: (["pack", "none", "antenna"] as BackGear[])[i % 3], backC: "#2A3448", accent: "#3AF0FF", num: (i * 11 + 4) % 99,
  };
}
/** a champion: the crew's kit, bigger, with a gold trim and their own signature gear */
export function champLook(c: Crew): Look {
  const l = crewLook(c, 0);
  return { ...l, head: c.champ.head ?? c.head, back: c.champ.back ?? (c.champ.kit === "jetpack" ? "jetpack" : c.back), headC2: "#FFD23F", topC2: "#FFD23F", accent: "#FFD23F", big: 1.12, num: 1 };
}
function mixDark(c: string) {
  const n = parseInt(c.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const k = 0.55, h = (v: number) => Math.round(v * k).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}
