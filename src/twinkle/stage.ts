// Twinkle Tap stages. 20 galaxies × 50 sectors = 1000 designed sectors, then endless remixes (the galaxies come round
// again in a new order with new challenge mixes; the sector number keeps counting).
//
//   • Each sector has ONE challenge, picked from its number (same for everyone):
//       dust   — collect N stardust in this sector            (the goal grows with the sector, in step with income)
//       taps   — tap N stars
//       gold   — catch N golden stars (they show up every few seconds and zip away fast)
//       combo  — reach a combo of N (taps less than 0.7 s apart)
//       meteor — smash N meteors as they streak across
//       boss   — every 10th sector: break a giant star before the timer runs out (your alien crew helps)
//   • Sectors 1–3 of the first galaxy teach the basics; challenges unlock and get bigger as the sectors go on.
//   • Clearing sector 50 of a galaxy warps to the next galaxy: upgrades start over, +1 cosmic crystal (+15% forever).
import { rngFrom } from "../sudoku/rng";
import { costOf, MAX, passiveRate, START, tapValue, type UpId, type Ups } from "./economy";

export interface Galaxy { id: string; name: string; sky: [string, string, string]; star: string; star2: string; planet: string; ring: string; music: string }
export const GALAXIES: Galaxy[] = [
  { id: "candy", name: "Candy Nebula", sky: ["#2a0a4a", "#7a2a8a", "#ff7ab8"], star: "#ffe45a", star2: "#ff9ad0", planet: "#c87a4a", ring: "#ffd0e0", music: "candy" },
  { id: "aqua", name: "Aqua Drift", sky: ["#04142e", "#0a4a7a", "#3ae0e8"], star: "#bff8ff", star2: "#5ad8ff", planet: "#3a8ac8", ring: "#c8f8ff", music: "aqua" },
  { id: "ember", name: "Ember Reach", sky: ["#1a0408", "#6a1a1a", "#ff8a3a"], star: "#ffd23a", star2: "#ff6a3a", planet: "#8a3a2a", ring: "#ffb07a", music: "ember" },
  { id: "mint", name: "Mint Cloud", sky: ["#021a14", "#0a5a4a", "#6af0b8"], star: "#e8ffb0", star2: "#7af0a8", planet: "#4aa87a", ring: "#d0ffe8", music: "mint" },
  { id: "violet", name: "Violet Veil", sky: ["#0a0420", "#3a1a7a", "#b07aff"], star: "#fff0a0", star2: "#c8a8ff", planet: "#6a4ab8", ring: "#e0d0ff", music: "violet" },
  { id: "sunset", name: "Sunset Rift", sky: ["#1a0a2a", "#8a2a4a", "#ffb05a"], star: "#fff07a", star2: "#ff8a6a", planet: "#c86a3a", ring: "#ffe0a0", music: "sunset" },
  { id: "frost", name: "Frost Halo", sky: ["#040a1e", "#1a3a7a", "#a8d8ff"], star: "#ffffff", star2: "#a8e8ff", planet: "#7aa8d8", ring: "#eaf6ff", music: "frost" },
  { id: "jungle", name: "Jungle Spiral", sky: ["#020e04", "#1a4a1a", "#a8e85a"], star: "#ffe86a", star2: "#c8ff6a", planet: "#5a8a3a", ring: "#e8ffb0", music: "jungle" },
  { id: "rose", name: "Rose Quasar", sky: ["#1a0410", "#7a1a4a", "#ff8ac8"], star: "#fff4c0", star2: "#ffb0d8", planet: "#b84a7a", ring: "#ffd8ec", music: "rose" },
  { id: "gold", name: "Golden Core", sky: ["#140a02", "#5a3a0a", "#ffd04a"], star: "#ffe880", star2: "#ffc83a", planet: "#a8782a", ring: "#fff0b0", music: "gold" },
  { id: "deep", name: "Deep Abyss", sky: ["#010208", "#0a1440", "#4a6aff"], star: "#e8f0ff", star2: "#7a9aff", planet: "#3a4a8a", ring: "#c8d4ff", music: "deep" },
  { id: "lemon", name: "Lemon Comet", sky: ["#0e0e02", "#4a4a0a", "#f0f06a"], star: "#fffad0", star2: "#e8f05a", planet: "#a8a83a", ring: "#fffcd8", music: "lemon" },
  { id: "coral", name: "Coral Orbit", sky: ["#140408", "#6a2a3a", "#ff9a7a"], star: "#ffe8a0", star2: "#ff9a8a", planet: "#c85a4a", ring: "#ffe0d0", music: "coral" },
  { id: "storm", name: "Storm Belt", sky: ["#04060e", "#2a3a5a", "#8ab0d8"], star: "#f0f8ff", star2: "#b8d0f0", planet: "#5a6a8a", ring: "#dce8f8", music: "storm" },
  { id: "berry", name: "Berry Swirl", sky: ["#10021a", "#5a0a5a", "#e05ae8"], star: "#ffe0f8", star2: "#e87ae8", planet: "#8a3a8a", ring: "#f8d0f8", music: "berry" },
  { id: "lava", name: "Lava Ring", sky: ["#0e0202", "#5a0a0a", "#ff4a2a"], star: "#ffd84a", star2: "#ff7a3a", planet: "#6a2a1a", ring: "#ff9a5a", music: "lava" },
  { id: "pearl", name: "Pearl Bay", sky: ["#0a0a14", "#3a3a5a", "#e8e0ff"], star: "#ffffff", star2: "#f0e8ff", planet: "#a8a0c8", ring: "#ffffff", music: "pearl" },
  { id: "neon", name: "Neon Nexus", sky: ["#02020e", "#1a0a4a", "#3affd8"], star: "#e8ff5a", star2: "#3affd8", planet: "#2a2a8a", ring: "#a8ffe8", music: "neon" },
  { id: "dream", name: "Dream Drift", sky: ["#0a0a2a", "#4a3a8a", "#ffc8f0"], star: "#fff8e0", star2: "#ffd0f0", planet: "#8a7ac8", ring: "#ffe8f8", music: "dream" },
  { id: "crown", name: "Crown Galaxy", sky: ["#0a0414", "#3a1a4a", "#ffd86a"], star: "#ffe45a", star2: "#ffb0ff", planet: "#b88a3a", ring: "#fff0c0", music: "crown" },
];
export const SECTORS = 50;
export const DESIGNED = 1000;
export const passOf = (sector: number) => Math.floor((sector - 1) / DESIGNED);
export const galaxyIndex = (sector: number) => { const g = Math.floor(((sector - 1) % DESIGNED) / SECTORS); return (g + passOf(sector) * 7) % GALAXIES.length; };
export const galaxyOf = (sector: number) => GALAXIES[galaxyIndex(sector)];
/** the sector within its galaxy, 1…50 */
export const inGalaxy = (sector: number) => ((sector - 1) % SECTORS) + 1;
/** galaxies cleared before this sector (the cosmic crystals you hold here) */
export const crystalsAt = (sector: number) => Math.floor((sector - 1) / SECTORS);

export type Kind = "dust" | "taps" | "gold" | "combo" | "meteor" | "boss";
export interface Sector { sector: number; kind: Kind; n: number; time: number; label: string; boss: boolean }

/** PAR: a good player (about 4 taps a second on the stars there are, buying the best-value upgrade each time) is played
 *  through each galaxy once; a dust sector asks for ~20 s of that player's income at that point, a boss has ~15 s of it
 *  in hit points (with 30+ s on the clock). So every sector paces the same, however the numbers grow. */
export const tapRate = (u: Ups) => Math.min(5, 1.5 * Math.pow(u.stars, 0.7));
export const incomeOf = (u: Ups, crystals: number) => tapRate(u) * tapValue(u, crystals) + passiveRate(u, crystals);
const DUST_S = 20, BOSS_S = 15;
const parCache = new Map<number, { dust: number[]; boss: number[]; ups: Ups[] }>();
function nice(n: number) { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1)); return Math.max(10, Math.round(n / p) * p); }
export function parOf(galaxyNo: number) {
  let par = parCache.get(galaxyNo);
  if (par) return par;
  const dust: number[] = [0], boss: number[] = [0], ups: Ups[] = [{ ...START }];
  let u: Ups = { ...START }, bank = 0;
  for (let s = 1; s <= SECTORS; s++) {
    const sector = galaxyNo * SECTORS + s, kind = kindOf(sector);
    const inc0 = incomeOf(u, galaxyNo);
    ups[s] = { ...u };
    dust[s] = nice(Math.max(60 * Math.pow(1.15, s - 1), inc0 * DUST_S));
    boss[s] = nice(Math.max(80 * Math.pow(1.15, s - 1), inc0 * BOSS_S));
    // play the sector out: as long as it would take the par player
    const dur = kind === "dust" ? DUST_S : kind === "boss" ? BOSS_S : kind === "taps" ? 15 : kind === "gold" ? 30 : kind === "combo" ? 18 : 25;
    for (let t = 0; t < dur; t += 0.25) {
      bank += incomeOf(u, galaxyNo) * 0.25;
      for (let k = 0; k < 6; k++) {
        let best: UpId | null = null, bv = 0;
        for (const id of ["tap", "stars", "crew", "planets"] as UpId[]) {
          if (u[id] >= MAX[id]) continue;
          const c = costOf(id, u[id]); if (c > bank) continue;
          const v = (incomeOf({ ...u, [id]: u[id] + 1 }, galaxyNo) - incomeOf(u, galaxyNo)) / c;
          if (v > bv) { bv = v; best = id; }
        }
        if (!best) break;
        bank -= costOf(best, u[best]); u = { ...u, [best]: u[best] + 1 };
      }
    }
  }
  par = { dust, boss, ups }; parCache.set(galaxyNo, par);
  return par;
}
const galaxyNo = (sector: number) => Math.floor((sector - 1) / SECTORS);
export const dustGoal = (sector: number) => parOf(galaxyNo(sector)).dust[inGalaxy(sector)];
export const bossHp = (sector: number) => parOf(galaxyNo(sector)).boss[inGalaxy(sector)];
/** the upgrades a par player has at the start of a sector (QA, the card clip) */
export const parUps = (sector: number) => ({ ...parOf(galaxyNo(sector)).ups[inGalaxy(sector)] });

function kindOf(sector: number): Kind {
  const s = inGalaxy(sector), g = galaxyNo(sector), first = sector <= SECTORS && passOf(sector) === 0;
  if (s % 10 === 0) return "boss";
  if (first && s <= 3) return s === 1 ? "taps" : "dust";
  const rng = rngFrom(`twinkle:${sector}`);
  const pool: Kind[] = ["dust", "dust", "dust", "taps"];
  if (s >= 4 || g) pool.push("gold");
  if (s >= 6 || g) pool.push("combo");
  if (s >= 12 || g) pool.push("meteor");
  return pool[rng.int(pool.length)];
}

export function sectorOf(sector: number): Sector {
  const s = inGalaxy(sector), g = galaxyNo(sector);
  const kind = kindOf(sector);
  const rng = rngFrom(`twinkle:${sector}:n`);
  const k = Math.min(1, (s + g * 8) / 60);
  switch (kind) {
    case "boss": return { sector, kind, n: bossHp(sector), time: Math.max(26, 38 - Math.min(10, g)), label: s === 50 ? "Galaxy boss: break the Star King" : "Boss: break the giant star", boss: true };
    case "taps": { const n = sector === 1 ? 12 : Math.round(25 + 40 * k + rng.int(10)); return { sector, kind, n, time: 0, label: `Tap ${n} stars`, boss: false }; }
    case "gold": { const n = 3 + Math.round(4 * k) + rng.int(2); return { sector, kind, n, time: 0, label: `Catch ${n} golden stars`, boss: false }; }
    case "combo": { const n = 12 + Math.round(24 * k) + rng.int(5); return { sector, kind, n, time: 0, label: `Reach a ×${n} combo`, boss: false }; }
    case "meteor": { const n = 4 + Math.round(6 * k) + rng.int(3); return { sector, kind, n, time: 0, label: `Smash ${n} meteors`, boss: false }; }
    default: return { sector, kind: "dust", n: dustGoal(sector), time: 0, label: "", boss: false };
  }
}
