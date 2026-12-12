// Rustbowl Derby — the cars: ten derby cars you can buy in the garage (each with its own size, weight, speed, grip,
// toughness and armour) and the six Juggernaut monsters that guard the middle and the end of every arena.
// Heavier cars hit harder and get pushed around less; armour scales the damage a car takes.

export type Body = "sedan" | "hatch" | "muscle" | "wagon" | "taxi" | "pickup" | "cruiser" | "van" | "suv" | "armored";
export type BossBody = "bus" | "garbage" | "dozer" | "monster" | "mixer" | "plow";

export interface CarModel {
  id: string; name: string; body: Body | BossBody;
  /** length and width (m) */
  len: number; wid: number;
  mass: number; top: number; accel: number; grip: number; hp: number;
  /** damage taken × armour */
  armor: number;
  /** seconds of nitro in a full tank */
  boost: number;
  cost: number;
  /** paint and trim */
  col: string; col2: string;
  blurb: string;
}

export const CARS: CarModel[] = [
  { id: "rustbucket", name: "Rustbucket", body: "sedan", len: 4.5, wid: 1.9, mass: 1, top: 29, accel: 14, grip: 1, hp: 100, armor: 1, boost: 3, cost: 0, col: "#d8562a", col2: "#f2e6c8", blurb: "Old, rusty, stubborn. Your first derby car." },
  { id: "boxer", name: "Boxer", body: "hatch", len: 3.9, wid: 1.75, mass: 0.82, top: 31, accel: 16.5, grip: 1.1, hp: 88, armor: 1.02, boost: 3.4, cost: 600, col: "#2a9ae8", col2: "#ffe14a", blurb: "Small, quick and twitchy. Hit and run." },
  { id: "bruiser", name: "Bruiser", body: "muscle", len: 4.8, wid: 1.95, mass: 1.12, top: 33, accel: 16, grip: 0.96, hp: 100, armor: 0.95, boost: 3.2, cost: 1500, col: "#c81e2e", col2: "#111114", blurb: "A V8 muscle car. Fast and mean up front." },
  { id: "undertaker", name: "Undertaker", body: "wagon", len: 5.2, wid: 1.95, mass: 1.22, top: 28, accel: 13, grip: 0.95, hp: 122, armor: 0.9, boost: 3, cost: 2500, col: "#2a2a30", col2: "#c8a030", blurb: "The classic derby wagon. Long, heavy, hard to kill." },
  { id: "cabbie", name: "Cabbie", body: "taxi", len: 4.7, wid: 1.9, mass: 1.06, top: 30.5, accel: 14.5, grip: 1.03, hp: 110, armor: 0.94, boost: 3.2, cost: 3500, col: "#f2c21a", col2: "#141414", blurb: "Off duty and looking for trouble." },
  { id: "mule", name: "Mule", body: "pickup", len: 5.1, wid: 2.02, mass: 1.32, top: 28.5, accel: 13.5, grip: 0.95, hp: 126, armor: 0.86, boost: 3, cost: 5000, col: "#3a7a3a", col2: "#d8d0b0", blurb: "A farm pickup with a bull bar. Pushes like a tractor." },
  { id: "sheriff", name: "Sheriff", body: "cruiser", len: 4.95, wid: 1.96, mass: 1.16, top: 34, accel: 16.5, grip: 1.06, hp: 116, armor: 0.88, boost: 3.6, cost: 7000, col: "#f4f4f4", col2: "#14181f", blurb: "A retired police cruiser. Fast, tough, loud." },
  { id: "brick", name: "Brick", body: "van", len: 4.95, wid: 2.08, mass: 1.48, top: 26.5, accel: 12.5, grip: 0.9, hp: 142, armor: 0.8, boost: 3, cost: 9000, col: "#8a6a4a", col2: "#e8e0d0", blurb: "A delivery van built like a wall." },
  { id: "bulldog", name: "Bulldog", body: "suv", len: 4.85, wid: 2.06, mass: 1.42, top: 30.5, accel: 14.5, grip: 1.02, hp: 136, armor: 0.78, boost: 3.4, cost: 12000, col: "#5a3aa8", col2: "#ffb02e", blurb: "A lifted SUV with steel bumpers." },
  { id: "hammer", name: "Hammer", body: "armored", len: 5.35, wid: 2.16, mass: 1.72, top: 29.5, accel: 13.5, grip: 1.02, hp: 162, armor: 0.7, boost: 3.6, cost: 18000, col: "#4a5a3a", col2: "#d8d8c8", blurb: "An armoured truck. The king of the bowl." },
];

/** the Juggernauts: a monster per arena, built on one of six bodies */
export const BOSS_BODIES: Record<BossBody, { len: number; wid: number; mass: number; top: number; col: string; col2: string }> = {
  bus: { len: 10.5, wid: 2.7, mass: 4.2, top: 24, col: "#f2b01a", col2: "#141414" },
  garbage: { len: 9, wid: 2.7, mass: 4.6, top: 22, col: "#3a8a3a", col2: "#d8d8d0" },
  dozer: { len: 8, wid: 3.4, mass: 5.4, top: 19, col: "#f2c21a", col2: "#2a2a2a" },
  monster: { len: 6.6, wid: 3.6, mass: 3.6, top: 27, col: "#c81e2e", col2: "#1a1a1a" },
  mixer: { len: 9.5, wid: 2.7, mass: 5, top: 21, col: "#e8e8e8", col2: "#e86a1a" },
  plow: { len: 8.6, wid: 3.2, mass: 4.8, top: 22, col: "#2a5ab8", col2: "#f2f2f2" },
};
export const BOSSES: { name: string; body: BossBody }[] = [
  { name: "BIG TEX", body: "monster" }, { name: "SWAMP HOG", body: "dozer" }, { name: "THE COMPACTOR", body: "garbage" }, { name: "FROST GIANT", body: "plow" },
  { name: "DOCK BOSS", body: "mixer" }, { name: "NEON NIGHTMARE", body: "bus" }, { name: "SKYSCRAPER", body: "monster" }, { name: "ROCKCRUSHER", body: "dozer" },
  { name: "MAGMA MIXER", body: "mixer" }, { name: "OLD MACDOZER", body: "dozer" }, { name: "PIT BUS", body: "bus" }, { name: "GATOR KING", body: "monster" },
  { name: "DEAD MAN'S BUS", body: "bus" }, { name: "IRON PRESS", body: "garbage" }, { name: "SAND SHARK", body: "monster" }, { name: "MEGASAURUS", body: "monster" },
  { name: "AVALANCHE", body: "plow" }, { name: "WAR RIG", body: "garbage" }, { name: "NIGHT HAULER", body: "mixer" }, { name: "THE WARDEN", body: "bus" },
];

export const RIVAL_NAMES = ["DUKE", "RUSTY", "TANK", "BUBBA", "ROXY", "MAD MAX", "JOLENE", "GRIT", "DOZER", "PATCH", "SLAMMER", "BONES", "RHINO", "TRIXIE", "BRUTUS", "SKIDS", "HOLLY", "CRANK", "VIPER", "DENT", "LUGNUT", "MAGNUM", "BETTY", "RAZOR", "SPIKE", "TOOTS", "GUNNER", "DIXIE", "CHOPS", "BLITZ"];
/** rivals' paint: loud derby colours */
export const PAINTS: [string, string][] = [
  ["#e8402a", "#f4f4f4"], ["#2a7ae8", "#ffe14a"], ["#3aa83a", "#111111"], ["#f2c21a", "#1a1a1a"], ["#a83ac8", "#f4f4f4"], ["#ff7a1a", "#1a1a1a"],
  ["#f4f4f4", "#e8402a"], ["#1a1a1e", "#ff3a6a"], ["#3ad8c8", "#1a1a1a"], ["#c8a07a", "#3a2a1a"], ["#ff4a8a", "#1a1a1a"], ["#8ac83a", "#2a2a2a"],
  ["#5a6ad8", "#f4f4f4"], ["#d83a3a", "#ffe14a"], ["#6a4a2a", "#e8c040"], ["#2a5a4a", "#f2f2f2"],
];
