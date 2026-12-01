// Bubble Siege stages. 1000 designed stages (20 worlds × 50), then endless remixes; stage n is built from its number.
//
//   • The opening storm is drawn from a PATTERN (rings, spirals, petals, quadrants, diamonds, clumps, waves, a target,
//     checkered patches…) in the world's colours, leaving a clear space round the cannon that shrinks with difficulty.
//   • Goals: POP n bubbles, FREE the stars, or CLEAR the storm (the boss stages: a fixed number of waves, then sweep
//     the board clean). Colours (3 → 6), the shots between waves (7 → 4), the wave size and the specials (stars,
//     bombs, stones) grow gently with the stages.
//   • THE CHECK: a solver bot plays every stage before you do (aiming at the best of 72 directions each shot). If it
//     can't win, the stage is eased (slower waves, smaller waves, a colour fewer) until it can.
import { rngFrom } from "../sudoku/rng";
import { BOMB, COLOURS, DANGER, EMPTY, H, STAR, STONE, W, cloneGrid, cols, dist0, idx, newGrid, posX, posY, valid, type Grid } from "./engine";
import { botShot, newGame, shoot, type Game } from "./play";

export interface World { id: string; name: string; bg: [string, string]; ring: string; colours: string[]; music: string }
// six bubble colours per world (the first 3–6 are used)
export const WORLDS: World[] = [
  { id: "sunny", name: "Sunny Siege", bg: ["#ff9a5a", "#ffd27a"], ring: "#ff5a3a", colours: ["#ff3a3a", "#3a7aff", "#3ad05a", "#ffd23a", "#b05aff", "#ff8ad0"], music: "sunny" },
  { id: "ocean", name: "Ocean Rush", bg: ["#2a8ae0", "#7ad8ff"], ring: "#ff5a7a", colours: ["#ff4a5a", "#ffe45a", "#3ae0a0", "#3a5aff", "#ff9a3a", "#d06aff"], music: "ocean" },
  { id: "candy", name: "Candy Twister", bg: ["#ff7ab8", "#ffc0e0"], ring: "#b03a8a", colours: ["#ff3a8a", "#3ab8ff", "#8ae05a", "#ffc83a", "#9a5aff", "#ff7a3a"], music: "candy" },
  { id: "jungle", name: "Jungle Gale", bg: ["#3aa85a", "#a8e87a"], ring: "#ff5a3a", colours: ["#ff4a3a", "#ffe03a", "#3a8aff", "#c85aff", "#ff8a1a", "#3ae0d0"], music: "jungle" },
  { id: "night", name: "Night Squall", bg: ["#2a1a6a", "#6a4ac8"], ring: "#ff4a8a", colours: ["#ff5a7a", "#5ad8ff", "#ffe45a", "#7aff8a", "#ff9a3a", "#e07aff"], music: "night" },
  { id: "desert", name: "Desert Whirl", bg: ["#e8903a", "#ffd890"], ring: "#c83a1a", colours: ["#e83a3a", "#3a8ae8", "#3ac85a", "#7a3ae8", "#ffe85a", "#3ad8d8"], music: "desert" },
  { id: "frost", name: "Frost Flurry", bg: ["#7ab0e8", "#e0f4ff"], ring: "#ff5a7a", colours: ["#ff5a6a", "#3a6aff", "#5ad08a", "#ffd04a", "#b07aff", "#ff9ad0"], music: "frost" },
  { id: "lava", name: "Lava Burst", bg: ["#6a1a1a", "#e8602a"], ring: "#ffd23a", colours: ["#ffd23a", "#5ad0ff", "#7aff5a", "#ff6aff", "#ffffff", "#ff8a3a"], music: "lava" },
  { id: "garden", name: "Garden Gust", bg: ["#5ac87a", "#d8ffc8"], ring: "#e83a6a", colours: ["#ff4a7a", "#3a7aff", "#ffd23a", "#a84aff", "#ff8a3a", "#3ad8c8"], music: "garden" },
  { id: "galaxy", name: "Galaxy Spin", bg: ["#140a3a", "#4a2a9a"], ring: "#3affd8", colours: ["#ff4a8a", "#4ad8ff", "#ffe45a", "#6aff7a", "#ff9a3a", "#c87aff"], music: "galaxy" },
  { id: "berry", name: "Berry Blizzard", bg: ["#8a2a7a", "#e87ac8"], ring: "#ffe45a", colours: ["#ff3a5a", "#5a8aff", "#7ae05a", "#ffd23a", "#ffffff", "#3ae0e0"], music: "berry" },
  { id: "reef", name: "Coral Reef", bg: ["#1a9ab0", "#8af0e0"], ring: "#ff5a3a", colours: ["#ff6a4a", "#ffd23a", "#4a5aff", "#ff4aa8", "#5ae05a", "#a85aff"], music: "reef" },
  { id: "toy", name: "Toy Tornado", bg: ["#e85a3a", "#ffb05a"], ring: "#3a5aff", colours: ["#3a5aff", "#ffe03a", "#3ad05a", "#ffffff", "#c84aff", "#3ad8ff"], music: "toy" },
  { id: "cloud", name: "Cloud Cyclone", bg: ["#8aa8ff", "#f0f4ff"], ring: "#ff5a8a", colours: ["#ff5a7a", "#3a8aff", "#4ad07a", "#ffc83a", "#9a6aff", "#ff8a4a"], music: "cloud" },
  { id: "neon", name: "Neon Vortex", bg: ["#0a0a2a", "#2a1a5a"], ring: "#ff3aa8", colours: ["#ff3aa8", "#3affe8", "#e8ff3a", "#7a5aff", "#ff8a2a", "#5aff7a"], music: "neon" },
  { id: "autumn", name: "Autumn Swirl", bg: ["#c85a2a", "#ffc87a"], ring: "#6a3aaa", colours: ["#e83a2a", "#3a6ad8", "#5ab83a", "#ffd23a", "#9a3ad8", "#3ac8c8"], music: "autumn" },
  { id: "sakura", name: "Sakura Squall", bg: ["#ff9ac8", "#fff0f8"], ring: "#c83a6a", colours: ["#ff4a8a", "#4a8aff", "#7ad05a", "#ffb03a", "#a87aff", "#3ad0d0"], music: "sakura" },
  { id: "storm", name: "Thunder Front", bg: ["#2a3a5a", "#6a8ab0"], ring: "#ffe45a", colours: ["#ffe45a", "#ff4a5a", "#4ae0ff", "#7aff6a", "#ff9a3a", "#d07aff"], music: "storm" },
  { id: "rainbow", name: "Rainbow Gale", bg: ["#7a5aff", "#ffb0e8"], ring: "#ffffff", colours: ["#ff3a3a", "#ff9a1a", "#ffe03a", "#3ad05a", "#3a7aff", "#b04aff"], music: "rainbow" },
  { id: "crown", name: "Crown Tempest", bg: ["#5a2a8a", "#ffc84a"], ring: "#ff3a6a", colours: ["#ff3a5a", "#3a7aff", "#3ad07a", "#ffd23a", "#c85aff", "#3ae0e0"], music: "crown" },
];
export const STAGES_PER_WORLD = 50, DESIGNED = 1000;
export const passOf = (stage: number) => Math.floor((stage - 1) / DESIGNED);
export const worldIndex = (stage: number) => (Math.floor(((stage - 1) % DESIGNED) / STAGES_PER_WORLD) + passOf(stage) * 7) % WORLDS.length;
export const worldOf = (stage: number) => WORLDS[worldIndex(stage)];

export type Goal = { k: "pop"; n: number } | { k: "stars"; n: number } | { k: "clear"; waves: number };
export interface StageDef { stage: number; seed: number; grid: Grid; colours: number; goal: Goal; waveEvery: number; waveSize: number; boss: boolean; pattern: string; eased: number; par: number }

const PATTERNS = ["rings", "spiral", "petals", "quadrants", "diamond", "clumps", "waves", "target", "checker", "pinwheel", "stripes", "hearts"] as const;
export function paramsOf(stage: number) {
  const pass = passOf(stage), n = ((stage - 1) % DESIGNED) + 1, inW = (n - 1) % STAGES_PER_WORLD;
  const nd = pass ? Math.max(n, 520 + (n % 480)) : n;
  const boss = inW === STAGES_PER_WORLD - 1 || inW % 10 === 9;
  return {
    n, nd, pass, boss,
    colours: nd < 6 ? 3 : nd < 40 ? 4 : nd < 220 ? 5 : 6,
    open: Math.max(DANGER + 1.25, 4.4 - nd / 220),         // how far the opening storm stays from the cannon (a dense storm)
    waveEvery: Math.max(4, 8 - Math.floor(nd / 90)),
    waveSize: Math.min(16, 5 + Math.floor(nd / 45)),
    stars: nd >= 4 ? Math.min(6, 2 + Math.floor(nd / 120)) : 0,
    bombs: nd >= 12 ? Math.min(5, 1 + Math.floor(nd / 150)) : 0,
    stones: nd >= 30 ? Math.min(8, 2 + Math.floor(nd / 110)) : 0,
  };
}

function paint(stage: number, p: ReturnType<typeof paramsOf>, pattern: string): Grid {
  const rng = rngFrom(`siege:${stage}:fill`);
  const g = newGrid(), k = p.colours;
  const phase = rng.int(k), twist = 0.5 + rng.next() * 1.5, centres: [number, number, number][] = [];
  for (let i = 0; i < 9; i++) centres.push([(rng.next() - 0.5) * 12, (rng.next() - 0.5) * 12, rng.int(k)]);
  for (let i = 0; i < g.length; i++) {
    if (!valid(i)) continue;
    const r = Math.floor(i / W), c = i % W, x = posX(r, c), y = posY(r), d = dist0(i), a = Math.atan2(y, x);
    if (d < p.open) continue;
    let v = 0;
    switch (pattern) {
      case "rings": v = Math.floor(d / 1.6); break;
      case "spiral": v = Math.floor((a / (Math.PI * 2)) * k * 2 + d * 0.45 * twist); break;
      case "petals": v = Math.floor(((a + Math.PI) / (Math.PI * 2)) * k * 2 + Math.sin(d * 0.8)); break;
      case "quadrants": v = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0); break;
      case "diamond": v = Math.floor((Math.abs(x) + Math.abs(y)) / 1.8); break;
      case "waves": v = Math.floor((y + Math.sin(x * 0.9) * 1.6) / 1.7 + 50); break;
      case "target": v = Math.floor(Math.max(Math.abs(x), Math.abs(y) * 1.1) / 1.4); break;
      case "checker": v = Math.floor(x / 2.2 + 50) + Math.floor(y / 1.9 + 50); break;
      case "pinwheel": v = Math.floor(((a + Math.PI) / (Math.PI * 2)) * k * 3 + d * 0.15); break;
      case "stripes": v = Math.floor((x + y * 0.6) / 1.5 + 50); break;
      case "hearts": v = Math.floor(Math.abs(Math.sin(a * 2)) * k + d / 2.5); break;
      default: { // clumps: nearest seed
        let bd = Infinity; for (const [cx, cy, cc] of centres) { const dd = Math.hypot(cx - x, cy - y); if (dd < bd) { bd = dd; v = cc; } }
      }
    }
    // a little noise so patterns never look stamped
    if (rng.next() < 0.12) v += 1 + rng.int(k - 1);
    g[i] = (((v + phase) % k) + k) % k;
  }
  // specials, placed in the storm (stars and bombs toward its inner edge, stones anywhere)
  const cells = [...Array(g.length).keys()].filter((i) => valid(i) && g[i] !== EMPTY);
  const inner = cells.filter((i) => dist0(i) < p.open + 2.6);
  const deep = cells.filter((i) => dist0(i) > p.open + 1.8);
  const put = (from: number[], n: number, v: number) => { for (let t = 0; t < n && from.length; t++) { const j = rng.int(from.length); const i = from.splice(j, 1)[0]; g[i] = v; } };
  put(deep.slice(), p.stars, STAR); put(inner.filter((i) => isFill(g[i])), p.bombs, BOMB);
  put(cells.filter((i) => isFill(g[i]) && dist0(i) > p.open + 1.5), p.stones, STONE);
  return g;
}
const isFill = (v: number) => v >= 0 && v < COLOURS;

export function buildStage(stage: number): StageDef {
  const p0 = paramsOf(stage);
  const rng = rngFrom(`siege:${stage}`);
  const pattern = p0.n <= 2 && !p0.pass ? "rings" : PATTERNS[rng.int(PATTERNS.length)];
  const seed = (stage * 2654435761) >>> 0;
  let p = { ...p0 }, eased = 0;
  for (;;) {
    const grid = paint(stage, p, pattern);
    let goal: Goal;
    const filled = grid.filter((v) => v !== EMPTY).length;
    if (p.boss) goal = { k: "clear", waves: 3 + Math.min(6, Math.floor(p.nd / 80)) };
    else if (p.stars && rng.next() < 0.45) goal = { k: "stars", n: p.stars };
    else goal = { k: "pop", n: Math.round(Math.min(160 + filled, 70 + p.nd * 0.45 + rng.int(25))) };
    const def: StageDef = { stage, seed, grid, colours: p.colours, goal, waveEvery: p.waveEvery, waveSize: p.waveSize, boss: p.boss, pattern, eased, par: 0 };
    if (goal.k === "stars" && def.grid.filter((v) => v === STAR).length < goal.n) def.goal = { k: "stars", n: def.grid.filter((v) => v === STAR).length };
    const r = playBot(def);
    if (r.win || eased >= 6) { def.par = r.shots; return def; }
    eased++;
    p = { ...p, waveEvery: p.waveEvery + 1, waveSize: Math.max(3, p.waveSize - 2), colours: Math.max(3, p.colours - (eased % 2 ? 0 : 1)), open: p.open + 0.4, stones: Math.max(0, p.stones - 2) };
  }
}

/** the solver bot plays a stage: did it win, in how many shots */
export function playBot(def: StageDef, maxShots = 260): { win: boolean; shots: number } {
  let g: Game = newGame(def);
  for (let s = 0; s < maxShots; s++) {
    const a = botShot(g);
    const r = shoot(g, a);
    g = r.game;
    if (r.res.win) return { win: true, shots: s + 1 };
    if (r.res.lose) return { win: false, shots: s + 1 };
  }
  return { win: false, shots: maxShots };
}
export const cloneDef = (d: StageDef): StageDef => ({ ...d, grid: cloneGrid(d.grid) });
export { STAR, STONE, BOMB, H, W, idx, cols };
