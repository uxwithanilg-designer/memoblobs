// Chomp Reef — who swims here. Twelve heroes you can play (each a different sea creature with its own voxel look and
// one special move on the big button), and the reef's other fish: from tiny schooling sardines to sharks, each with
// a size range. Anything bigger than you can eat you; anything smaller is lunch.
import type { Look } from "./voxel";

export type Ability = "dash" | "puff" | "ink" | "zap" | "lure" | "shell" | "sonar" | "charge" | "whirl" | "golden" | "freeze" | "frenzy";
export type Body = "fish" | "squid" | "turtle" | "manta";

export interface Hero {
  id: string; name: string; title: string; body: Body; look: Look;
  /** squid / turtle / manta colours */
  col?: [string, string];
  ability: Ability; abilityName: string; abilityText: string; cooldown: number;
  unlock: number;
}

const F = (shape: Look["shape"], len: number, body: string, belly: string, fin: string, accent: string, pattern: Look["pattern"], tail: Look["tail"], dorsal: Look["dorsal"], extra: Partial<Look> = {}): Look =>
  ({ shape, len, body, belly, fin, accent, pattern, tail, dorsal, ...extra });

export const HEROES: Hero[] = [
  { id: "coral", name: "Coral", title: "Reef Rookie", body: "fish", look: F("round", 18, "#ff7a1a", "#ffb46a", "#ff9a3a", "#1a1420", "clown", "round", "small", { eye: 1 }), ability: "dash", abilityName: "Dash", abilityText: "A burst of speed", cooldown: 5, unlock: 1 },
  { id: "puffy", name: "Puffy", title: "Prickly Puffer", body: "fish", look: F("puffer", 16, "#ffd23f", "#fff2c0", "#e0a020", "#8a5a1a", "spots", "fan", "small", { eye: 1, spikes: true }), ability: "puff", abilityName: "Puff up", abilityText: "Spiky for 4 s: nothing can eat you", cooldown: 11, unlock: 8 },
  { id: "inka", name: "Inka", title: "Ink Squid", body: "squid", look: F("dart", 18, "#b45aff", "#e0c0ff", "#8a3ae0", "#ff7af0", "none", "none", "none"), col: ["#b45aff", "#ff7af0"], ability: "ink", abilityName: "Ink", abilityText: "Hunters lose you for 4 s", cooldown: 10, unlock: 20 },
  { id: "volt", name: "Volt", title: "Spark Eel", body: "fish", look: F("long", 34, "#3a8aff", "#9ad8ff", "#2a5ad0", "#ffe04a", "glow", "fan", "small", { eye: 1 }), ability: "zap", abilityName: "Zap", abilityText: "Stuns every fish close by", cooldown: 12, unlock: 35 },
  { id: "lumi", name: "Lumi", title: "Lantern Angler", body: "fish", look: F("round", 18, "#2a5a6a", "#4a8a8a", "#1a3a4a", "#7affe0", "glow", "round", "spiky", { teeth: true, lure: "#7affe0", eye: 1 }), ability: "lure", abilityName: "Lure", abilityText: "Pulls small fish to your jaws", cooldown: 10, unlock: 55 },
  { id: "shelby", name: "Shelby", title: "Shell Turtle", body: "turtle", look: F("round", 18, "#4ab04a", "#a0e07a", "#3a8a3a", "#7a5a2a", "none", "none", "none"), col: ["#5a8a3a", "#9ae07a"], ability: "shell", abilityName: "Shell", abilityText: "Safe inside your shell for 4 s", cooldown: 12, unlock: 80 },
  { id: "echo", name: "Echo", title: "Sonar Dolphin", body: "fish", look: F("shark", 26, "#6a9ad0", "#e0f0ff", "#4a7ab0", "#ffffff", "fade", "lunate", "small", { beak: true, eye: 1 }), ability: "sonar", abilityName: "Sonar", abilityText: "Hunters slow down and the goal glows", cooldown: 10, unlock: 110 },
  { id: "blade", name: "Blade", title: "Swift Swordfish", body: "fish", look: F("dart", 22, "#2a3a8a", "#c8d8ff", "#1a2a6a", "#5af0ff", "band", "lunate", "sail", { bill: true, eye: 1 }), ability: "charge", abilityName: "Charge", abilityText: "A lunge that gulps everything in the way", cooldown: 9, unlock: 150 },
  { id: "ray", name: "Ray", title: "Glide Manta", body: "manta", look: F("flat", 20, "#2a3a5a", "#e8f0ff", "#1a2a4a", "#ffffff", "none", "none", "none"), col: ["#2a3a5a", "#e8f0ff"], ability: "whirl", abilityName: "Whirl", abilityText: "A whirlpool sucks in the small fry", cooldown: 11, unlock: 200 },
  { id: "goldie", name: "Goldie", title: "Lucky Koi", body: "fish", look: F("dart", 20, "#ffffff", "#fff4e0", "#ffb43a", "#ff4a2a", "patches", "fan", "small", { whiskers: true, eye: 1 }), ability: "golden", abilityName: "Golden", abilityText: "Double growth and coins for 6 s", cooldown: 14, unlock: 260 },
  { id: "frost", name: "Frost", title: "Ice Fin", body: "fish", look: F("dart", 20, "#bfe8ff", "#ffffff", "#7ac0f0", "#ffffff", "fade", "fork", "spiky", { spikes: true, eye: 1 }), ability: "freeze", abilityName: "Freeze", abilityText: "Freezes the fish around you", cooldown: 12, unlock: 330 },
  { id: "rex", name: "Rex", title: "Reef Shark", body: "fish", look: F("shark", 28, "#5a6a8a", "#e8ecf4", "#3a4a6a", "#ffffff", "fade", "lunate", "tall", { teeth: true, eye: 1 }), ability: "frenzy", abilityName: "Frenzy", abilityText: "For 5 s you can eat bigger fish", cooldown: 14, unlock: 420 },
];

export interface Species { id: string; look: Look; size: [number, number]; school?: boolean; body?: Body; col?: [string, string] }
export const SPECIES: Record<string, Species> = {
  sardine: { id: "sardine", look: F("tiny", 10, "#9ab8d0", "#e8f0f8", "#6a8aa8", "#3a5a8a", "band", "fork", "small"), size: [0.38, 0.6], school: true },
  tetra: { id: "tetra", look: F("tiny", 9, "#3a4a6a", "#c8d0e0", "#2a3a5a", "#3af0ff", "band", "fork", "small"), size: [0.35, 0.55], school: true },
  guppy: { id: "guppy", look: F("tiny", 9, "#ff8ac4", "#ffe0f0", "#ff5a9a", "#ffb43a", "fade", "fan", "small"), size: [0.4, 0.6], school: true },
  glimmer: { id: "glimmer", look: F("tiny", 10, "#1a2a3a", "#3a4a5a", "#0e1a2a", "#7affe0", "glow", "fork", "small"), size: [0.4, 0.65], school: true },
  krill: { id: "krill", look: F("tiny", 8, "#ff9a7a", "#ffd0c0", "#ff7a5a", "#ffffff", "none", "fan", "none"), size: [0.3, 0.45], school: true },
  damsel: { id: "damsel", look: F("round", 12, "#3a6aff", "#ffe04a", "#2a4ae0", "#ffe04a", "fade", "fork", "small"), size: [0.7, 1.1] },
  butterfly: { id: "butterfly", look: F("disc", 12, "#ffe04a", "#fff4c0", "#ffc43a", "#1a1420", "stripes", "round", "small"), size: [0.8, 1.2] },
  tang: { id: "tang", look: F("disc", 13, "#2a6aff", "#5a9aff", "#ffd23f", "#1a2a6a", "band", "fork", "small"), size: [0.9, 1.4] },
  wrasse: { id: "wrasse", look: F("dart", 13, "#3ad07a", "#c0ffd8", "#2a9a5a", "#ff7ab0", "stripes", "round", "small"), size: [0.8, 1.3] },
  goby: { id: "goby", look: F("long", 16, "#c8a87a", "#f0e0c0", "#a8885a", "#5a3a1a", "spots", "round", "small"), size: [0.7, 1.1] },
  puffer: { id: "puffer", look: F("puffer", 13, "#c8b07a", "#fff4d8", "#a8905a", "#5a3a1a", "spots", "fan", "small", { spikes: true }), size: [1.1, 1.7] },
  angel: { id: "angel", look: F("disc", 14, "#3a5aff", "#ffe04a", "#ffd23f", "#ffd23f", "stripes", "round", "tall"), size: [1.2, 1.9] },
  snapper: { id: "snapper", look: F("dart", 15, "#ff5a6a", "#ffd0c8", "#e03a4a", "#ffb4a8", "fade", "fork", "spiky"), size: [1.4, 2.2] },
  parrot: { id: "parrot", look: F("round", 15, "#3ad0c0", "#a0f0e0", "#ff7ab0", "#ffd23f", "patches", "lunate", "small", { beak: true }), size: [1.6, 2.4] },
  trigger: { id: "trigger", look: F("disc", 14, "#3a3a4a", "#ffe04a", "#ffd23f", "#ffffff", "spots", "lunate", "spiky"), size: [1.4, 2.1] },
  cod: { id: "cod", look: F("dart", 16, "#8a9a7a", "#e8ecd8", "#6a7a5a", "#5a6a4a", "spots", "fork", "small"), size: [1.6, 2.5] },
  lion: { id: "lion", look: F("dart", 14, "#ff6a4a", "#ffe0d0", "#ffffff", "#ffffff", "stripes", "fan", "spiky", { spikes: true }), size: [1.6, 2.4] },
  grouper: { id: "grouper", look: F("round", 18, "#8a6a4a", "#d8c0a0", "#6a4a2a", "#4a3a2a", "spots", "round", "spiky", { teeth: true, eye: 1 }), size: [2.6, 3.8] },
  barracuda: { id: "barracuda", look: F("long", 26, "#a8b8c8", "#e8f0f8", "#7a8a9a", "#3a4a5a", "stripes", "fork", "small", { teeth: true, eye: 1 }), size: [2.6, 3.8] },
  tuna: { id: "tuna", look: F("dart", 20, "#2a4a8a", "#e0e8f0", "#ffd23f", "#9ab8d8", "fade", "lunate", "small", { eye: 1 }), size: [2.6, 3.6] },
  moray: { id: "moray", look: F("long", 30, "#4a8a3a", "#a8d080", "#3a6a2a", "#ffe04a", "spots", "fan", "small", { teeth: true, eye: 1 }), size: [3, 4.4] },
  shark: { id: "shark", look: F("shark", 28, "#6a7a8a", "#e8ecf0", "#4a5a6a", "#ffffff", "fade", "lunate", "tall", { teeth: true, eye: 1 }), size: [4.4, 6.5] },
  sword: { id: "sword", look: F("dart", 22, "#3a4a8a", "#d0d8f0", "#2a3a6a", "#5ad0ff", "band", "lunate", "sail", { bill: true, eye: 1 }), size: [3.4, 4.8] },
  angler: { id: "angler", look: F("round", 18, "#3a3a4a", "#5a5a6a", "#2a2a3a", "#7affe0", "glow", "round", "spiky", { teeth: true, lure: "#7affe0", eye: 1 }), size: [2.4, 3.6] },
  viper: { id: "viper", look: F("long", 22, "#1a1a2a", "#3a3a5a", "#0e0e1a", "#ff3a7a", "glow", "fork", "small", { teeth: true, eye: 1 }), size: [2.2, 3.2] },
  icefish: { id: "icefish", look: F("dart", 14, "#d8f4ff", "#ffffff", "#9ad8ff", "#ffffff", "fade", "fork", "spiky"), size: [1.0, 1.6] },
  salmon: { id: "salmon", look: F("dart", 16, "#e08a7a", "#fff0e8", "#c86a5a", "#9aa8b8", "spots", "fork", "small"), size: [1.6, 2.4] },
  orca: { id: "orca", look: F("shark", 30, "#14141e", "#ffffff", "#0a0a12", "#ffffff", "band", "lunate", "tall", { eye: 1, teeth: true }), size: [5, 7] },
  bream: { id: "bream", look: F("disc", 13, "#c8d0d8", "#f0f4f8", "#a8b0b8", "#ffd23f", "none", "fork", "spiky"), size: [1.0, 1.6] },
  candy: { id: "candy", look: F("round", 13, "#ff9ad8", "#fff0fa", "#ff6ab0", "#7af0ff", "spots", "fan", "small"), size: [0.8, 1.5] },
  gummy: { id: "gummy", look: F("dart", 16, "#9a5aff", "#e0c8ff", "#7a3ae0", "#ffe04a", "stripes", "fan", "spiky"), size: [1.8, 2.8] },
  lava: { id: "lava", look: F("round", 15, "#2a1a1a", "#4a2a2a", "#1a0e0e", "#ff7a2a", "patches", "fork", "spiky", { teeth: true }), size: [1.8, 2.8] },
  ghost: { id: "ghost", look: F("dart", 14, "#d8e0f0", "#ffffff", "#a8b4d0", "#7affe0", "glow", "fan", "small"), size: [1.0, 1.7] },
  koi: { id: "koi", look: F("dart", 18, "#ffffff", "#fff4e0", "#ffb43a", "#ff4a2a", "patches", "fan", "small", { whiskers: true }), size: [1.6, 2.6] },
  squid: { id: "squid", look: F("dart", 18, "#ff7a6a", "#ffd0c0", "#e05a4a", "#ffffff", "none", "none", "none"), size: [1.6, 2.6], body: "squid", col: ["#ff7a6a", "#ffe0d8"] },
  manta: { id: "manta", look: F("flat", 20, "#2a2a3a", "#ffffff", "#1a1a2a", "#ffffff", "none", "none", "none"), size: [5, 7], body: "manta", col: ["#2a2a3a", "#ffffff"] },
  turtle: { id: "turtle", look: F("round", 18, "#4a8a3a", "#9ad07a", "#3a6a2a", "#6a4a2a", "none", "none", "none"), size: [3, 4], body: "turtle", col: ["#7a5a2a", "#9ad07a"] },
};
