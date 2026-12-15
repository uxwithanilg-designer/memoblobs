// Skydart — the hangar: ten folded paper planes, bought with the glints you collect. Each folds differently (a dart, a
// broad glider, a stubby stunt plane, a manta, a swallow with a split tail...) and flies differently: cruise speed,
// glide (how little speed it loses climbing), turn (how fast it answers the stick) and boost (how much gust it holds).
// The rivals' planes in Sky Races and their names live here too.

export type Fold = "dart" | "glider" | "swift" | "stunt" | "kite" | "comet" | "falcon" | "manta" | "swallow" | "phoenix";

export interface PlaneModel {
  id: string; name: string; fold: Fold;
  /** cruise speed ×, glide (climbing costs less speed), turn ×, boost seconds in a full meter */
  speed: number; glide: number; turn: number; boost: number;
  cost: number;
  /** paper colour, stripe colour, trail colour */
  col: string; col2: string; trail: string;
  blurb: string;
}

export const PLANES: PlaneModel[] = [
  { id: "dart", name: "Classic Dart", fold: "dart", speed: 1, glide: 1, turn: 1, boost: 2.6, cost: 0, col: "#f6f2e8", col2: "#3a8ee8", trail: "#bfe6ff", blurb: "The plane everyone folds first. Honest and steady." },
  { id: "glider", name: "Long Glider", fold: "glider", speed: 0.96, glide: 1.22, turn: 0.95, boost: 2.8, cost: 400, col: "#fff0c8", col2: "#ff8a3a", trail: "#ffd8a0", blurb: "Wide wings that hold their speed when you climb." },
  { id: "swift", name: "Swift", fold: "swift", speed: 1.06, glide: 0.96, turn: 1.02, boost: 2.8, cost: 900, col: "#e8f4ff", col2: "#e8402a", trail: "#ff9a8a", blurb: "A narrow dart built for speed." },
  { id: "stunt", name: "Stunt Flyer", fold: "stunt", speed: 1.0, glide: 0.98, turn: 1.22, boost: 3.0, cost: 1600, col: "#fff4f8", col2: "#ff3a9a", trail: "#ff9ad0", blurb: "Stubby and twitchy. Threads any needle." },
  { id: "kite", name: "Sky Kite", fold: "kite", speed: 0.98, glide: 1.16, turn: 1.1, boost: 3.2, cost: 2600, col: "#f0fff0", col2: "#2ab84a", trail: "#a8ffb8", blurb: "Floats on the wind like a leaf." },
  { id: "comet", name: "Comet", fold: "comet", speed: 1.1, glide: 1.0, turn: 1.02, boost: 3.0, cost: 4000, col: "#fff8e0", col2: "#ffb01a", trail: "#ffe08a", blurb: "Leaves a golden streak across the sky." },
  { id: "falcon", name: "Falcon", fold: "falcon", speed: 1.1, glide: 1.06, turn: 1.14, boost: 3.2, cost: 6000, col: "#eef0f4", col2: "#4a5a7a", trail: "#c8d8ff", blurb: "A hunter's fold. Dives like a falcon." },
  { id: "manta", name: "Manta", fold: "manta", speed: 1.05, glide: 1.2, turn: 1.1, boost: 3.4, cost: 8500, col: "#e8f8ff", col2: "#1ab8d8", trail: "#8af0ff", blurb: "A wide, flat ray. Glides forever." },
  { id: "swallow", name: "Swallow", fold: "swallow", speed: 1.12, glide: 1.08, turn: 1.2, boost: 3.4, cost: 12000, col: "#f4f0ff", col2: "#7a3ae8", trail: "#c8a8ff", blurb: "Split tail, sharp turns, high speed." },
  { id: "phoenix", name: "Phoenix", fold: "phoenix", speed: 1.15, glide: 1.15, turn: 1.18, boost: 3.8, cost: 18000, col: "#fff0e0", col2: "#ff3a1a", trail: "#ffb05a", blurb: "Folded from flame-red paper. The best there is." },
];

/** rivals' paper colours (paper, stripe, trail) */
export const RIVAL_PAINTS: [string, string, string][] = [
  ["#ffe8e8", "#e83a3a", "#ff8a8a"], ["#e8fff0", "#1aa84a", "#7aff9a"], ["#fff8d8", "#e8a81a", "#ffe07a"], ["#f0e8ff", "#8a3ae8", "#c8a0ff"],
  ["#e0f8ff", "#1a8ad8", "#8ad8ff"], ["#fff0e0", "#e86a1a", "#ffb07a"], ["#f8e8ff", "#d81aa8", "#ff8ae0"], ["#f0f0f0", "#2a2a3a", "#c8c8d8"],
];
export const RIVAL_NAMES = ["ZEPHYR", "SKY", "BREEZE", "GALE", "NIMBUS", "SWOOP", "FLICK", "DRIFT", "COMET", "WREN", "ROBIN", "KESTREL", "LARK", "PIP", "ORBIT", "SAIL", "FINCH", "JUNO", "NOVA", "TWIRL", "HAWK", "SPARK", "GLIDE", "MOTH", "WISP"];
