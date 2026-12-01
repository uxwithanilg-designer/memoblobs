// Twinkle Tap economy. Tap the stars for stardust; spend it on four upgrades:
//   • TAP POWER   — stardust per tap (doubles every 25 levels)
//   • MORE STARS  — more stars on screen (more to tap: a tapped star zips away for a moment)
//   • ALIEN CREW  — little alien saucers that zap stars with lasers on their own (stardust per second, scales with tap)
//   • PLANETS     — bouncing planets that pay stardust every second and burst with a big bonus when tapped
// Plus COSMIC CRYSTALS: every galaxy cleared adds +15% to all stardust forever (the upgrades start over in each new
// galaxy — a fresh climb, a little faster every time).
// Costs grow geometrically, income roughly in step, so every sector takes about the same half-minute to a minute.

export type UpId = "tap" | "stars" | "crew" | "planets";
export interface Ups { tap: number; stars: number; crew: number; planets: number }
export const START: Ups = { tap: 1, stars: 2, crew: 0, planets: 0 };
export const MAX: Ups = { tap: 100000, stars: 12, crew: 100000, planets: 6 };

export const crystalMult = (crystals: number) => 1 + crystals * 0.15;
export const tapValue = (u: Ups, crystals: number) => Math.round(Math.pow(1.1, u.tap - 1) * (1 + (u.tap - 1) * 0.2) * crystalMult(crystals) * 10) / 10;
/** alien laser stardust per second (its own stream: about +10% a level) */
export const crewRate = (u: Ups, crystals: number) => (u.crew ? 0.8 * u.crew * Math.pow(1.1, u.crew - 1) * crystalMult(crystals) : 0);
/** planets' passive stardust per second */
export const planetRate = (u: Ups, crystals: number) => (u.planets ? 3 * Math.pow(u.planets, 1.35) * tapValue(u, crystals) : 0);
export const planetBurst = (u: Ups, crystals: number) => 30 * tapValue(u, crystals);
export const passiveRate = (u: Ups, crystals: number) => crewRate(u, crystals) + planetRate(u, crystals);
export const ships = (crew: number) => Math.min(8, Math.ceil(crew / 4));

export function costOf(id: UpId, level: number) {
  switch (id) {
    case "tap": return Math.ceil(12 * Math.pow(1.2, level - 1));
    case "stars": return Math.ceil(40 * Math.pow(3.1, level - 2));
    case "crew": return Math.ceil(50 * Math.pow(1.2, level));
    case "planets": return Math.ceil(350 * Math.pow(5.5, level));
  }
}
export const maxed = (id: UpId, u: Ups) => u[id] >= MAX[id];

// ---------------------------------------------------------------- numbers
const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
export function fmt(n: number): string {
  if (!isFinite(n)) return "∞";
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
  let k = 0; while (n >= 1000 && k < SUF.length - 1) { n /= 1000; k++; }
  if (n >= 1000) { // past Dc: aa, ab, …
    let j = 0; while (n >= 1000) { n /= 1000; j++; }
    return `${n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0)}${String.fromCharCode(97 + Math.floor((j - 1) / 26))}${String.fromCharCode(97 + ((j - 1) % 26))}`;
  }
  return `${n.toFixed(n < 10 ? 2 : n < 100 ? 1 : 0)}${SUF[k]}`;
}
